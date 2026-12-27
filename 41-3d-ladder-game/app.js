/* 3D 사다리타기 게임 · 41호 — app.js (100% 브라우저 로컬, 서버 전송 0) */
(function () {
  "use strict";

  /* ================================================================
     0. 유틸
     ================================================================ */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function dateStr() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function toast(msg) {
    var el = $("#ld-toast");
    if (!el) return;
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(function () { if (el.textContent === msg) el.textContent = ""; }, 4200);
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.left = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* 무시 */ }
    document.body.removeChild(ta);
  }
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  // 암호학적 난수 (crypto.getRandomValues) — 0 이상 max 미만 정수
  function rngInt(max) {
    if (window.crypto && window.crypto.getRandomValues && window.Uint32Array) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  /* ================================================================
     1. 상수 · 상태
     ================================================================ */
  var DX = 1.15;            // 레일 간격(월드 단위)
  var H = 11;               // 레일 높이(0 ~ H)
  var MIN_P = 2, MAX_P = 16, MAX_ROWS = 24, MAX_COL = 32;
  var DURATION = 4.2;       // 1x 기준 전체 경로 소요 시간(초)
  var FOLLOW_RADIUS = 6.8;  // 3D 참가자 추적 클로즈업 거리
  var FOLLOW_ZOOM_2D = 2.1; // 2D 참가자 추적 배율
  var KEY_LS = "qt_ladder_41_v1";
  var COLORS = ["#fb7185", "#fb923c", "#fbbf24", "#4ade80", "#2dd4bf", "#38bdf8", "#60a5fa", "#818cf8",
    "#a78bfa", "#e879f9", "#f472b6", "#f97316", "#a3e635", "#22d3ee", "#c084fc", "#facc15"];

  var PRESETS = {
    lunch: {
      label: "점심 내기 4명",
      names: ["민수", "지영", "도윤", "서아"],
      results: ["한턱쏘기", "꽝", "꽝", "꽝"]
    },
    team: {
      label: "팀 회식 벌칙 6명",
      names: ["김 팀장", "이 대리", "박 주임", "정 사원", "한 인턴", "오 과장"],
      results: ["노래 1곡", "원샷", "안주 사기", "꽝", "꽝", "꽝"]
    },
    prize: {
      label: "경품 추첨 8명",
      names: ["참가자 1", "참가자 2", "참가자 3", "참가자 4", "참가자 5", "참가자 6", "참가자 7", "참가자 8"],
      results: ["1등 경품", "2등 경품", "3등 경품", "꽝", "꽝", "꽝", "꽝", "꽝"]
    },
    custom: {
      label: "커스텀",
      names: ["참가자 1", "참가자 2", "참가자 3", "참가자 4"],
      results: ["당첨", "꽝", "꽝", "꽝"]
    }
  };

  var state = { preset: "lunch", participants: [], rows: 13, rungs: [], speed: 1, muted: false, theme: "light" };
  var cam = { mode: "overview", follow: 0 };
  var view = { theta: 0.42, phi: 0.98, zoom: 1, panPxX: 0, panPxY: 0 };
  var run = { status: "idle", runners: [], confettiFired: 0, soundsFired: 0 };
  var engine = { mode: "none", w: 0, h: 0, dpr: 1 };
  var fx = { ctx: null, canvas: null, parts: [], dpr: 1 };
  var actx = null;
  var labelEls = [], labelTop = [], labelBot = [];
  var saveTimer = null, hashTimer = null, lastTickAt = 0, lastTs = 0;
  var cam2 = { cx: 0, cy: H / 2 };

  /* ================================================================
     2. 사다리 수학 — 생성 · 순열 · 경로
     ================================================================ */
  function n() { return state.participants.length; }
  function railX(c) { return (c - (n() - 1) / 2) * DX; }
  function rowGap() { return H / (state.rows + 1); }
  function rowY(r) { return H - (r + 1) * rowGap(); }

  function rowsFor(count) {
    return Math.max(8, Math.min(MAX_ROWS, Math.round(count * 2.2) + 4));
  }

  // 가로대 무작위 생성 — 같은 행 이웃(교차) 금지 · 윗행 같은 자리(연속) 금지
  function generateRungs(count, rows) {
    var rungs = [], prevCols = {}, used = {};
    for (var r = 0; r < rows; r++) {
      var c = 0, rowCols = {};
      while (c < count - 1) {
        if (prevCols[c]) { c += 1; continue; }   // 윗행 같은 자리(연속) 금지
        if (rngInt(100) < 56) {
          rungs.push([r, c]);
          rowCols[c] = true; used[c] = true; used[c + 1] = true;
          c += 2;                                // 같은 행 이웃(교차) 금지
        } else {
          c += 1;
        }
      }
      prevCols = rowCols;
    }
    // 가로대가 한 번도 닿지 않은 레일 보정
    var set = {};
    for (var i = 0; i < rungs.length; i++) set[rungs[i][0] * MAX_COL + rungs[i][1]] = true;
    function has(r, c) {
      if (r < 0 || r >= rows || c < 0 || c >= count - 1) return false;
      return !!set[r * MAX_COL + c];
    }
    for (var col = 0; col < count; col++) {
      if (used[col]) continue;
      for (var tries = 0; tries < 60; tries++) {
        var rr = rngInt(rows);
        var cc = col < count - 1 ? col : col - 1;
        if (has(rr, cc - 1) || has(rr, cc) || has(rr, cc + 1)) continue;
        if (has(rr - 1, cc) || has(rr + 1, cc)) continue;
        rungs.push([rr, cc]);
        set[rr * MAX_COL + cc] = true;
        used[col] = true;
        if (cc === col) used[col + 1] = true; else used[col - 1] = true;
        break;
      }
    }
    rungs.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return rungs;
  }

  // 가로대 → 도착 칸 순열 (출발 i → 도착 perm[i])
  function permOf(rungs, rows, count) {
    var byRow = {};
    for (var i = 0; i < rungs.length; i++) {
      var r = rungs[i][0], c = rungs[i][1];
      if (!byRow[r]) byRow[r] = {};
      byRow[r][c] = true;
    }
    var perm = new Array(count);
    for (var p = 0; p < count; p++) {
      var col = p;
      for (var rr = 0; rr < rows; rr++) {
        var row = byRow[rr];
        if (!row) continue;
        if (row[col - 1]) col -= 1;
        else if (row[col]) col += 1;
      }
      perm[p] = col;
    }
    return perm;
  }

  function isBijection(perm) {
    var seen = {}, k;
    for (k = 0; k < perm.length; k++) {
      if (perm[k] < 0 || perm[k] >= perm.length || seen[perm[k]]) return false;
      seen[perm[k]] = true;
    }
    return true;
  }
  function isIdentity(perm) {
    for (var k = 0; k < perm.length; k++) if (perm[k] !== k) return false;
    return true;
  }
  function validRungs(rungs, rows, count) {
    var m = {};
    for (var i = 0; i < rungs.length; i++) {
      var r = rungs[i][0], c = rungs[i][1];
      if (r < 0 || r >= rows || c < 0 || c >= count - 1) return false;
      var key = r * MAX_COL + c;
      if (m[key]) return false;
      m[key] = true;
    }
    for (var k in m) {
      var rr = Math.floor(k / MAX_COL), cc = k % MAX_COL;
      if (m[rr * MAX_COL + cc - 1] || m[rr * MAX_COL + cc + 1]) return false;   // 같은 행 이웃
      if (m[(rr - 1) * MAX_COL + cc] || m[(rr + 1) * MAX_COL + cc]) return false; // 연속
    }
    return true;
  }

  function computeNewLadder() {
    var count = n();
    var rows = rowsFor(count);
    var rungs, perm, tries = 0;
    do {
      rungs = generateRungs(count, rows);
      perm = permOf(rungs, rows, count);
      tries++;
    } while (tries < 25 && (isIdentity(perm) || !isBijection(perm)));
    state.rows = rows;
    state.rungs = rungs;
  }

  function pushV(legs, c, y0, y1) {
    if (Math.abs(y1 - y0) < 1e-9) return;
    var last = legs[legs.length - 1];
    if (last && last.t === "v" && last.c === c) {
      last.y1 = y1; last.len = Math.abs(last.y1 - last.y0);
      return;
    }
    legs.push({ t: "v", c: c, y0: y0, y1: y1, len: Math.abs(y1 - y0) });
  }

  // 참가자 p의 구슬 경로 — 세로 구간 + 가로 곡선 구간
  function buildPath(p) {
    var gap = rowGap();
    var byRow = {};
    for (var i = 0; i < state.rungs.length; i++) {
      var r = state.rungs[i][0], c = state.rungs[i][1];
      if (!byRow[r]) byRow[r] = {};
      byRow[r][c] = true;
    }
    var legs = [], col = p, curY = H;
    for (var rr = 0; rr < state.rows; rr++) {
      var y = H - (rr + 1) * gap, row = byRow[rr], move = -1;
      if (row) {
        if (row[col - 1]) move = col - 1;
        else if (row[col]) move = col + 1;
      }
      if (move >= 0) {
        pushV(legs, col, curY, y);
        legs.push({ t: "h", c0: col, c1: move, y: y, len: DX * 1.14 });
        col = move;
      } else {
        pushV(legs, col, curY, y);
      }
      curY = y;
    }
    pushV(legs, col, curY, 0);
    var total = 0;
    for (var k = 0; k < legs.length; k++) {
      legs[k].s0 = total;
      total += legs[k].len;
      legs[k].s1 = total;
    }
    return { legs: legs, total: total, endCol: col };
  }

  // 경로 길이 누적 기준 진행률 u(0~1) → 위치
  function posAt(path, u) {
    var s = clamp(u, 0, 1) * path.total;
    var legs = path.legs;
    for (var i = 0; i < legs.length; i++) {
      var L = legs[i];
      if (s <= L.s1 || i === legs.length - 1) {
        var f = L.len > 0 ? clamp((s - L.s0) / L.len, 0, 1) : 1;
        if (L.t === "v") {
          return { x: railX(L.c), y: L.y0 + (L.y1 - L.y0) * f, z: 0.3, leg: i, kind: "v" };
        }
        var e = f * f * (3 - 2 * f);
        return {
          x: railX(L.c0) + (railX(L.c1) - railX(L.c0)) * e,
          y: L.y + 0.12 * Math.sin(Math.PI * f),
          z: 0.3 + 0.1 * Math.sin(Math.PI * f),
          leg: i, kind: "h"
        };
      }
    }
    return { x: railX(path.endCol), y: 0, z: 0.3, leg: legs.length - 1, kind: "v" };
  }

  function ballWorld(p) {
    var r = run.runners[p];
    if (!r || r.state === "idle") return { x: railX(p), y: H, z: 0.3 };
    var pos = posAt(r.path, r.u);
    return { x: pos.x, y: pos.y, z: pos.z };
  }

  function isSpecial(res) {
    var t = String(res == null ? "" : res).trim();
    return t !== "" && t !== "-" && t.indexOf("꽝") === -1;
  }

  /* ================================================================
     3. 사운드 (Web Audio API — 파일 0개)
     ================================================================ */
  function audioKick() {
    if (state.muted) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!actx) { try { actx = new AC(); } catch (e) { return null; } }
    if (actx.state === "suspended") { try { actx.resume(); } catch (e) { /* 무시 */ } }
    return actx;
  }
  function tone(freq, delay, dur, type, vol) {
    if (state.muted) return;
    var ac = audioKick();
    if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.04);
      run.soundsFired += 1;
    } catch (e) { /* 무시 */ }
  }
  function sfxTick() {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (now - lastTickAt < 90) return;
    lastTickAt = now;
    tone(640, 0, 0.05, "triangle", 0.028);
  }
  function sfxSpecial() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, i * 0.085, 0.22, "sine", 0.14); });
    tone(1318.51, 0.34, 0.42, "sine", 0.1);
  }
  function sfxPlain() {
    tone(392, 0, 0.14, "sine", 0.07);
    tone(329.63, 0.12, 0.2, "sine", 0.06);
  }

  /* ================================================================
     4. 컨페티 (Canvas 2D 오버레이)
     ================================================================ */
  function initFx() {
    fx.canvas = $("#fx");
    fx.ctx = fx.canvas.getContext("2d");
    fx.parts = [];
  }
  function confettiBurst(x, y, colors, count) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2, sp = 110 + Math.random() * 380;
      fx.parts.push({
        x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 260,
        w: 5 + Math.random() * 6, h: 3 + Math.random() * 5,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0, max: 1.4 + Math.random() * 1.2
      });
    }
    if (fx.parts.length > 560) fx.parts.splice(0, fx.parts.length - 560);
    run.confettiFired += 1;
  }
  function stepFx(dt) {
    if (engine.mode === "none" || !fx.ctx) return;
    var ctx = fx.ctx, w = engine.w, h = engine.h, dpr = fx.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!fx.parts.length) return;
    var alive = [];
    for (var i = 0; i < fx.parts.length; i++) {
      var p = fx.parts[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += 780 * dt; p.vx *= (1 - 1.1 * dt); p.vy *= (1 - 0.22 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      var a = 1 - p.life / p.max;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.55 + 0.45 * Math.abs(Math.cos(p.life * 9))));
      ctx.restore();
      alive.push(p);
    }
    fx.parts = alive;
  }

  /* ================================================================
     5. 엔진 — 3D (Three.js r128) / 2D Canvas 폴백
     ================================================================ */
  function webglAvailable() {
    try {
      var c = document.createElement("canvas");
      var g = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
      return !!g;
    } catch (e) { return false; }
  }
  function setBadge(text) {
    var el = $("#render-mode");
    if (el) el.textContent = text;
  }
  function syncViewButtons() {
    $$("#view-seg button").forEach(function (b) {
      var v = b.getAttribute("data-view");
      b.setAttribute("aria-pressed", String(v === engine.mode));
    });
    var b3 = $('#view-seg button[data-view="3d"]');
    if (b3) b3.disabled = !(webglAvailable() && typeof THREE !== "undefined");
  }
  function clearGroup(g) {
    while (g.children.length) {
      var c = g.children.pop();
      if (c.geometry) { try { c.geometry.dispose(); } catch (e) { /* 무시 */ } }
    }
  }
  function dispose3D() {
    if (engine.renderer) { try { engine.renderer.dispose(); } catch (e) { /* 무시 */ } }
    engine.renderer = null; engine.scene = null; engine.camera = null;
    engine.railsGroup = null; engine.ballsGroup = null; engine.glow = null; engine.balls = [];
    engine.mode = "none";
    var glc = $("#gl"); if (glc) glc.hidden = true;
  }

  function start3D() {
    var canvas = $("#gl");
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    renderer.setClearColor(0x0b1220, 1);
    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0b1220, 40, 110);
    var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
    scene.add(new THREE.AmbientLight(0xffffff, 0.68));
    var keyL = new THREE.DirectionalLight(0xffffff, 0.8); keyL.position.set(5, 16, 12); scene.add(keyL);
    var rimL = new THREE.DirectionalLight(0x7fa9ff, 0.42); rimL.position.set(-8, 5, -8); scene.add(rimL);
    var glow = new THREE.PointLight(0xffffff, 0.4, 18); glow.position.set(0, H, 2); scene.add(glow);
    var railsGroup = new THREE.Group(); scene.add(railsGroup);
    var ballsGroup = new THREE.Group(); scene.add(ballsGroup);

    engine.mode = "3d";
    engine.renderer = renderer; engine.scene = scene; engine.camera = camera;
    engine.railsGroup = railsGroup; engine.ballsGroup = ballsGroup; engine.glow = glow;
    engine.balls = [];
    engine.target = new THREE.Vector3(0, H / 2 + 0.1, 0);
    engine.radius = 20;
    engine._tmpV = new THREE.Vector3();

    canvas.hidden = false;
    $("#cv2d").hidden = true;
    canvas.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      try { dispose3D(); } catch (x) { /* 무시 */ }
      start2D("3D 그래픽 오류가 나서 2D 뷰로 자동 전환했습니다.");
    }, false);

    resizeEngine();
    engine.radius = fitRadius();
    buildLadder3D();
    setBadge("3D · WebGL");
    syncViewButtons();
  }

  function buildLadder3D() {
    if (engine.mode !== "3d" || !engine.railsGroup) return;
    clearGroup(engine.railsGroup);
    clearGroup(engine.ballsGroup);
    var count = n();
    var railGeo = new THREE.CylinderGeometry(0.055, 0.055, H, 12);
    var railMat = new THREE.MeshStandardMaterial({ color: 0x9fb2d4, roughness: 0.42, metalness: 0.28 });
    var capGeo = new THREE.SphereGeometry(0.1, 14, 10);
    for (var c = 0; c < count; c++) {
      var x = railX(c);
      var m = new THREE.Mesh(railGeo, railMat); m.position.set(x, H / 2, 0); engine.railsGroup.add(m);
      var cap1 = new THREE.Mesh(capGeo, railMat); cap1.position.set(x, H, 0); engine.railsGroup.add(cap1);
      var cap2 = new THREE.Mesh(capGeo, railMat); cap2.position.set(x, 0, 0); engine.railsGroup.add(cap2);
    }
    var rungGeo = new THREE.CylinderGeometry(0.05, 0.05, DX, 12);
    var rungMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.34, metalness: 0.22, emissive: 0x7c4a03, emissiveIntensity: 0.6 });
    for (var i = 0; i < state.rungs.length; i++) {
      var r = state.rungs[i][0], col = state.rungs[i][1];
      var rm = new THREE.Mesh(rungGeo, rungMat);
      rm.rotation.z = Math.PI / 2;
      rm.position.set((railX(col) + railX(col + 1)) / 2, rowY(r), 0);
      engine.railsGroup.add(rm);
    }
    var ballGeo = new THREE.SphereGeometry(0.2, 24, 16);
    engine.balls = [];
    for (var p = 0; p < count; p++) {
      var colr = new THREE.Color(COLORS[p % COLORS.length]);
      var bm = new THREE.MeshStandardMaterial({ color: colr, roughness: 0.28, metalness: 0.15, emissive: colr, emissiveIntensity: 0.42 });
      var ball = new THREE.Mesh(ballGeo, bm);
      ball.position.set(railX(p), H, 0.3);
      engine.ballsGroup.add(ball);
      engine.balls.push(ball);
    }
    updateBallPositions3D();
  }

  function updateBallPositions3D() {
    if (engine.mode !== "3d" || !engine.balls) return;
    for (var p = 0; p < run.runners.length; p++) {
      var b = engine.balls[p];
      if (!b) continue;
      var w = ballWorld(p);
      b.position.set(w.x, w.y, w.z);
    }
  }

  function fitRadius() {
    var w = Math.max(1, engine.w), h = Math.max(1, engine.h);
    var aspect = w / h;
    var vf = 40 * Math.PI / 180;
    var worldH = H + 2.4, worldW = (n() - 1) * DX + 2.8;
    var rh = (worldH / 2) / Math.tan(vf / 2);
    var rw = (worldW / 2) / (Math.tan(vf / 2) * aspect);
    return Math.max(rh, rw) * 1.06;
  }

  function start2D(note) {
    dispose3D();
    var canvas = $("#cv2d");
    canvas.hidden = false;
    engine.mode = "2d";
    engine.c2dCanvas = canvas;
    engine.c2d = canvas.getContext("2d");
    engine.radius = 20;
    cam2.cx = 0; cam2.cy = H / 2 + 0.1;
    resizeEngine();
    setBadge("2D · Canvas");
    syncViewButtons();
    var el = $("#stage-note");
    if (note) { el.textContent = note; el.hidden = false; } else { el.hidden = true; }
    if (note) toast(note);
  }

  function switchView(mode) {
    if (mode === engine.mode) return;
    if (mode === "2d") { start2D(""); return; }
    if (!webglAvailable() || typeof THREE === "undefined") {
      toast("이 브라우저에서는 3D(WebGL)를 쓸 수 없어 2D 뷰로 표시합니다.");
      return;
    }
    var el = $("#stage-note"); if (el) el.hidden = true;
    try { start3D(); } catch (e) {
      try { dispose3D(); } catch (x) { /* 무시 */ }
      start2D("3D 화면을 초기화하지 못해 2D 뷰로 전환했습니다.");
    }
  }

  function engineInit() {
    var forced2d = /[?&]view=2d(&|$)/.test(location.search);
    if (forced2d) { start2D("주소의 view=2d 설정으로 2D 뷰로 표시합니다."); return; }
    if (!webglAvailable()) { start2D("WebGL을 사용할 수 없어 2D 뷰로 자동 전환했습니다."); return; }
    if (typeof THREE === "undefined") { start2D("3D 라이브러리를 불러오지 못해 2D 뷰로 표시합니다."); return; }
    try {
      start3D();
    } catch (e) {
      try { dispose3D(); } catch (x) { /* 무시 */ }
      start2D("3D 화면을 초기화하지 못해 2D 뷰로 전환했습니다.");
    }
  }

  function resizeEngine() {
    var stage = $("#stage");
    var r = stage.getBoundingClientRect();
    var w = Math.max(240, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
    engine.w = w; engine.h = h;
    engine.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (engine.mode === "3d" && engine.renderer) {
      engine.renderer.setPixelRatio(engine.dpr);
      engine.renderer.setSize(w, h, false);
      engine.camera.aspect = w / h;
      engine.camera.updateProjectionMatrix();
    } else if (engine.mode === "2d" && engine.c2dCanvas) {
      engine.c2dCanvas.width = Math.round(w * engine.dpr);
      engine.c2dCanvas.height = Math.round(h * engine.dpr);
    }
    if (fx.canvas) {
      fx.dpr = engine.dpr;
      fx.canvas.width = Math.round(w * engine.dpr);
      fx.canvas.height = Math.round(h * engine.dpr);
    }
    measureLabels();
  }

  /* ================================================================
     6. 카메라 · 투영
     ================================================================ */
  function updateCamera3D(dt) {
    if (engine.mode !== "3d" || !engine.camera) return;
    var tgt = engine._tmpT || (engine._tmpT = new THREE.Vector3());
    tgt.set(0, H / 2 + 0.1, 0);
    if (cam.mode === "follow") {
      var bp = ballWorld(cam.follow);
      tgt.set(bp.x, clamp(bp.y, 0.45, H - 0.25), 0.3);
    }
    var k = 1 - Math.exp(-dt * 6);
    engine.target.lerp(tgt, k);
    var wantR = (cam.mode === "follow" ? FOLLOW_RADIUS : fitRadius()) * view.zoom;
    engine.radius += (wantR - engine.radius) * (1 - Math.exp(-dt * 7));
    var ph = view.phi, th = view.theta, R = engine.radius, t = engine.target;
    engine.camera.position.set(
      t.x + R * Math.sin(ph) * Math.sin(th),
      t.y + R * Math.cos(ph),
      t.z + R * Math.sin(ph) * Math.cos(th)
    );
    engine.camera.lookAt(t);
    engine.camera.updateMatrixWorld();
    if (engine.glow) {
      var gb = ballWorld(cam.follow);
      engine.glow.position.set(gb.x, gb.y, gb.z + 1.1);
      engine.glow.color.set(COLORS[cam.follow % COLORS.length]);
      engine.glow.intensity = cam.mode === "follow" ? 1.5 : 0.35;
    }
  }

  function render3D() {
    if (engine.mode !== "3d" || !engine.renderer) return;
    updateBallPositions3D();
    engine.renderer.render(engine.scene, engine.camera);
  }

  // 3D/2D 공용: 월드 좌표 → 스테이지 픽셀
  function screenOf(x, y, z) {
    if (engine.mode === "3d" && engine.camera) {
      var v = engine._tmpV.set(x, y, z == null ? 0.3 : z);
      v.project(engine.camera);
      return { x: (v.x * 0.5 + 0.5) * engine.w, y: (-v.y * 0.5 + 0.5) * engine.h, ok: v.z < 1 };
    }
    if (engine.mode === "2d") {
      var s = engine.scale2d || 1;
      return {
        x: engine.w / 2 + view.panPxX + (x - cam2.cx) * s,
        y: engine.h / 2 + view.panPxY - (y - cam2.cy) * s,
        ok: true
      };
    }
    return { x: 0, y: 0, ok: false };
  }

  function draw2D() {
    if (engine.mode !== "2d" || !engine.c2d) return;
    var ctx = engine.c2d, w = engine.w, h = engine.h, dpr = engine.dpr;
    var count = n();
    var worldW = (count - 1) * DX + 2.8, worldH = H + 2.4;
    var sFit = Math.min(w / worldW, h / worldH);
    var scale = sFit / view.zoom * (cam.mode === "follow" ? FOLLOW_ZOOM_2D : 1);

    var wantX = 0, wantY = H / 2 + 0.1;
    if (cam.mode === "follow") {
      var bp = ballWorld(cam.follow);
      wantX = bp.x; wantY = clamp(bp.y, 0.45, H - 0.3);
    }
    cam2.cx += (wantX - cam2.cx) * 0.12;
    cam2.cy += (wantY - cam2.cy) * 0.12;
    engine.scale2d = scale;

    var ox = w / 2 + view.panPxX, oy = h / 2 + view.panPxY;
    function SX(x) { return ox + (x - cam2.cx) * scale; }
    function SY(y) { return oy - (y - cam2.cy) * scale; }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0e1a33"); g.addColorStop(1, "#0a1120");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = "round";
    ctx.strokeStyle = "#93a6c8";
    ctx.lineWidth = Math.max(2.4, Math.min(7, 0.11 * scale));
    for (var c = 0; c < count; c++) {
      ctx.beginPath(); ctx.moveTo(SX(railX(c)), SY(0)); ctx.lineTo(SX(railX(c)), SY(H)); ctx.stroke();
    }
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = Math.max(2.2, Math.min(6, 0.1 * scale));
    for (var i = 0; i < state.rungs.length; i++) {
      var r = state.rungs[i][0], col = state.rungs[i][1], yy = rowY(r);
      ctx.beginPath(); ctx.moveTo(SX(railX(col)), SY(yy)); ctx.lineTo(SX(railX(col + 1)), SY(yy)); ctx.stroke();
    }
    // 구슬
    for (var p = 0; p < run.runners.length; p++) {
      var rr = run.runners[p];
      var bw = rr.state === "idle" ? { x: railX(p), y: H } : posAt(rr.path, rr.u);
      var bx = SX(bw.x), by = SY(bw.y), rad = Math.max(5.5, Math.min(16, 0.2 * scale));
      ctx.save();
      ctx.shadowColor = COLORS[p % COLORS.length]; ctx.shadowBlur = 14;
      ctx.fillStyle = COLORS[p % COLORS.length];
      ctx.beginPath(); ctx.arc(bx, by, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (rr.state === "running") {
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(bx, by, rad + 3.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  /* ================================================================
     7. 이름표 (DOM 오버레이 — 3D/2D 공용 투영)
     ================================================================ */
  function buildLabels() {
    var box = $("#labels");
    box.innerHTML = "";
    labelEls = []; labelTop = []; labelBot = [];
    for (var p = 0; p < n(); p++) {
      var top = document.createElement("div");
      top.className = "ld-lb ld-lb--top"; top.dataset.k = "top"; top.dataset.i = p;
      top.innerHTML = '<i class="ld-lb__dot" style="background:' + COLORS[p % COLORS.length] + '"></i>' +
        '<span>' + escHtml(state.participants[p].name) + '</span>';
      var bot = document.createElement("div");
      bot.className = "ld-lb ld-lb--bot"; bot.dataset.k = "bot"; bot.dataset.i = p;
      bot.textContent = state.participants[p].result || "—";
      box.appendChild(top); box.appendChild(bot);
      labelEls.push(top); labelEls.push(bot);
      labelTop.push(top); labelBot.push(bot);
    }
    measureLabels();
  }
  function syncLabelsText() {
    for (var p = 0; p < n(); p++) {
      if (labelTop[p]) labelTop[p].lastElementChild.textContent = state.participants[p].name || "이름";
      if (labelBot[p]) labelBot[p].textContent = state.participants[p].result || "—";
    }
    measureLabels();
  }
  function measureLabels() {
    for (var i = 0; i < labelEls.length; i++) {
      var el = labelEls[i];
      el._hw = el.offsetWidth / 2 || 30;
      el._hh = el.offsetHeight / 2 || 10;
    }
  }
  function updateLabels() {
    if (!labelEls.length || engine.mode === "none") return;
    var w = engine.w, h = engine.h;
    for (var i = 0; i < labelEls.length; i++) {
      var el = labelEls[i];
      var p = +el.dataset.i, isTop = el.dataset.k === "top";
      var sp = screenOf(railX(p), isTop ? H + 0.45 : -0.45, 0.3);
      var hw = el._hw || 30, hh = el._hh || 10;
      var vis = sp.ok && sp.x > -60 && sp.x < w + 60 && sp.y > -60 && sp.y < h + 60;
      el.style.visibility = vis ? "visible" : "hidden";
      if (!vis) continue;
      var x = clamp(sp.x, hw + 2, w - hw - 2);
      var y = clamp(sp.y, hh + 2, h - hh - 2);
      el.style.transform = "translate3d(" + Math.round(x - hw) + "px," + Math.round(y - hh) + "px,0)";
    }
  }
  function markLabel(p, special) {
    if (labelTop[p]) labelTop[p].classList.add("is-done");
    if (labelBot[p]) { labelBot[p].classList.add("is-hit"); if (special) labelBot[p].classList.add("is-special"); }
  }
  function clearLabelMarks() {
    for (var p = 0; p < labelEls.length; p++) {
      labelEls[p].classList.remove("is-done", "is-hit", "is-special");
    }
  }

  /* ================================================================
     8. 실행(run) 상태
     ================================================================ */
  function resetRun() {
    var paths = [];
    for (var p = 0; p < n(); p++) paths.push(buildPath(p));
    run.runners = paths.map(function (path, p) {
      return { p: p, state: "idle", u: 0, path: path, leg: -1, revealed: false };
    });
    run.status = "idle";
    run.confettiFired = 0;
    run.soundsFired = 0;
    clearLabelMarks();
    updateResultTable(true);
    updateCtrlUI();
    renderStageBadges();
    if (engine.mode === "3d") updateBallPositions3D();
    if (engine.mode === "2d") { cam2.cx = 0; cam2.cy = H / 2 + 0.1; }
  }
  function anyRunning() {
    for (var i = 0; i < run.runners.length; i++) if (run.runners[i].state === "running") return true;
    return false;
  }
  function allDone() {
    for (var i = 0; i < run.runners.length; i++) if (run.runners[i].state !== "done") return false;
    return true;
  }
  function revealedCount() {
    var c = 0;
    for (var i = 0; i < run.runners.length; i++) if (run.runners[i].revealed) c++;
    return c;
  }

  function revealRunner(p, opts) {
    var r = run.runners[p];
    if (!r || r.revealed) return;
    r.revealed = true;
    var part = state.participants[p], dest = r.path.endCol;
    var special = isSpecial(part.result);
    updateResultRow(p, dest, special);
    markLabel(p, special);
    if (!opts || !opts.silent) {
      var sp = screenOf(railX(dest), 0.15, 0.3);
      if (special) {
        var baseCol = COLORS[p % COLORS.length];
        confettiBurst(clamp(sp.x, 20, engine.w - 20), clamp(sp.y, 20, engine.h - 20),
          [baseCol, "#fbbf24", "#ffffff", "#38bdf8", "#f472b6"], 90);
        sfxSpecial();
      } else {
        sfxPlain();
      }
    }
  }

  function stepRun(dt) {
    if (run.status !== "running") return;
    var any = false;
    for (var p = 0; p < run.runners.length; p++) {
      var r = run.runners[p];
      if (r.state !== "running") continue;
      any = true;
      r.u += dt * state.speed / DURATION;
      var pos = posAt(r.path, Math.min(1, r.u));
      if (pos.kind === "h" && pos.leg !== r.leg) sfxTick();
      r.leg = pos.leg;
      if (r.u >= 1) {
        r.u = 1; r.state = "done";
        revealRunner(p, null);
      }
    }
    if (!any) {
      var done = allDone();
      run.status = done ? "done" : "idle";
      if (done) toast("도착! 결과표에서 결과를 확인하고 복사하거나 공유하세요.");
      updateResultTable(false);
      updateCtrlUI();
      renderStageBadges();
    } else {
      renderStageBadges();
    }
  }

  function startAll() {
    if (run.status === "running") {
      run.status = "paused";
      updateCtrlUI(); renderStageBadges();
      toast("일시정지했습니다. Space를 다시 누르면 계속합니다.");
      return;
    }
    if (run.status === "paused") {
      run.status = "running";
      updateCtrlUI(); renderStageBadges();
      return;
    }
    audioKick();
    for (var p = 0; p < run.runners.length; p++) {
      var r = run.runners[p];
      r.state = "running"; r.u = 0; r.leg = -1; r.revealed = false;
    }
    run.status = "running";
    clearLabelMarks();
    updateResultTable(true);
    updateCtrlUI(); renderStageBadges();
    toast("참가자 " + n() + "명이 동시에 출발했습니다.");
  }

  function startOne(idx) {
    audioKick();
    if (run.status === "paused") { run.status = "running"; updateCtrlUI(); renderStageBadges(); return; }
    var target = null, i;
    if (typeof idx === "number" && run.runners[idx] && run.runners[idx].state === "idle") target = run.runners[idx];
    if (!target) {
      for (i = 0; i < run.runners.length; i++) {
        if (run.runners[i].state === "idle") { target = run.runners[i]; break; }
      }
    }
    if (!target) {
      if (allDone()) toast("모두 도착했습니다. 다시 하려면 '전체 출발'이나 '사다리 다시'를 누르세요.");
      else toast("이미 출발한 참가자가 있습니다.");
      return;
    }
    target.state = "running"; target.u = 0; target.leg = -1;
    run.status = "running";
    cam.follow = target.p;
    var sel = $("#cam-follow"); if (sel) sel.value = String(target.p);
    updateCtrlUI(); renderStageBadges();
    toast((target.p + 1) + "번 " + state.participants[target.p].name + " 출발!");
  }

  function skipAll() {
    audioKick();
    var hadSpecial = false;
    for (var p = 0; p < run.runners.length; p++) {
      var r = run.runners[p];
      if (r.state !== "done") { r.state = "done"; r.u = 1; r.leg = r.path.legs.length - 1; }
      if (!r.revealed) revealRunner(p, { silent: true });
      if (isSpecial(state.participants[p].result)) hadSpecial = true;
    }
    run.status = "done";
    updateResultTable(false);
    updateCtrlUI(); renderStageBadges();
    confettiBurst(engine.w / 2, Math.max(40, engine.h * 0.35), ["#fbbf24", "#38bdf8", "#f472b6", "#ffffff"], hadSpecial ? 120 : 60);
    if (hadSpecial) sfxSpecial(); else sfxPlain();
    toast("모든 참가자의 결과를 바로 보여 줍니다.");
  }

  function regenerate(silent) {
    computeNewLadder();
    resetRun();
    if (engine.mode === "3d") buildLadder3D();
    updateCtrlUI(); renderStageBadges();
    scheduleSave(); scheduleHash();
    if (!silent) toast("사다리를 새로 만들었습니다. 가로대 " + state.rungs.length + "개.");
  }

  /* ================================================================
     9. 결과표 · 복사 · CSV
     ================================================================ */
  function renderResultTable() {
    var body = $("#res-body");
    body.innerHTML = "";
    for (var p = 0; p < n(); p++) {
      var tr = document.createElement("tr");
      tr.dataset.i = p;
      tr.innerHTML =
        '<td class="num">' + (p + 1) + '</td>' +
        '<td class="ld-name"><span class="ld-dot" style="background:' + COLORS[p % COLORS.length] + '"></span>' +
        '<span class="ld-nm">' + escHtml(state.participants[p].name) + '</span></td>' +
        '<td class="ld-res">?</td>' +
        '<td class="num ld-dest">—</td>';
      body.appendChild(tr);
    }
  }
  function updateResultRow(p, dest, special) {
    var tr = $('#res-body tr[data-i="' + p + '"]');
    if (!tr) return;
    tr.classList.add("is-done");
    tr.classList.toggle("is-special", !!special);
    $(".ld-res", tr).textContent = state.participants[p].result || "—";
    $(".ld-dest", tr).textContent = (dest + 1) + "번";
  }
  function updateResultTable(reset) {
    for (var p = 0; p < n(); p++) {
      var tr = $('#res-body tr[data-i="' + p + '"]');
      if (!tr) continue;
      var r = run.runners[p];
      if (reset || !r || !r.revealed) {
        tr.classList.remove("is-done", "is-special");
        $(".ld-res", tr).textContent = "?";
        $(".ld-dest", tr).textContent = "—";
      } else {
        var part = state.participants[p];
        tr.classList.add("is-done");
        tr.classList.toggle("is-special", isSpecial(part.result));
        $(".ld-res", tr).textContent = part.result || "—";
        $(".ld-dest", tr).textContent = (r.path.endCol + 1) + "번";
      }
    }
    var rev = revealedCount(), total = n();
    var st = $("#res-status");
    if (st) {
      st.textContent = rev === 0
        ? "도착한 참가자부터 결과가 공개됩니다. (" + total + "명)"
        : (rev >= total ? "전체 " + total + "명 도착 — 아래 버튼으로 복사·저장하세요."
          : rev + " / " + total + "명 도착 — 아직 " + (total - rev) + "명 남았습니다.");
    }
    var c1 = $("#btn-copy-res"), c2 = $("#btn-csv");
    if (c1) c1.disabled = rev === 0;
    if (c2) c2.disabled = rev === 0;
  }

  function resultSummaryText() {
    var lines = ["🎲 3D 사다리타기 결과 · " + dateStr()];
    for (var p = 0; p < n(); p++) {
      var r = run.runners[p];
      if (!r || !r.revealed) continue;
      lines.push((p + 1) + ". " + state.participants[p].name + " → " + (state.participants[p].result || "—"));
    }
    return lines.join("\n");
  }
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCsv() {
    var rows = [["순번", "참가자", "결과", "도착칸"].map(csvCell).join(",")];
    for (var p = 0; p < n(); p++) {
      var r = run.runners[p];
      if (!r || !r.revealed) continue;
      rows.push([p + 1, state.participants[p].name, state.participants[p].result || "", r.path.endCol + 1].map(csvCell).join(","));
    }
    return "\ufeff" + rows.join("\r\n") + "\r\n";
  }
  function downloadCsv() {
    if (revealedCount() === 0) { toast("도착한 결과가 아직 없습니다."); return; }
    var blob = new Blob([buildCsv()], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "사다리타기_결과_" + dateStr().replace(/-/g, "") + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    toast("CSV 파일을 내려받았습니다.");
  }

  /* ================================================================
     10. 편집기
     ================================================================ */
  function renderEditor() {
    var list = $("#plist");
    list.innerHTML = "";
    for (var p = 0; p < n(); p++) {
      var row = document.createElement("div");
      row.className = "ld-prow";
      row.dataset.i = p;
      row.innerHTML =
        '<span class="ld-prow__no">' + (p + 1) + '</span>' +
        '<span class="ld-dot" style="background:' + COLORS[p % COLORS.length] + '"></span>' +
        '<input class="ipt ld-prow__name" type="text" maxlength="16" autocomplete="off" value="' + escHtml(state.participants[p].name) + '" aria-label="' + (p + 1) + '번 참가자 이름" placeholder="이름">' +
        '<span class="ld-prow__arrow" aria-hidden="true">→</span>' +
        '<input class="ipt ld-prow__res" type="text" maxlength="20" autocomplete="off" value="' + escHtml(state.participants[p].result) + '" aria-label="' + (p + 1) + '번 결과" placeholder="당첨 · 벌칙 · 꽝">' +
        '<button type="button" class="mini ld-prow__run" data-act="run" title="이 참가자만 출발" aria-label="' + (p + 1) + '번 참가자만 출발">▶</button>' +
        '<button type="button" class="mini mini--del ld-prow__del" data-act="del" aria-label="' + (p + 1) + '번 참가자 삭제"' + (n() <= MIN_P ? ' disabled' : '') + '>✕</button>';
      list.appendChild(row);
    }
    $("#pcount").textContent = n();
    renderFollowSelect();
  }
  function renderFollowSelect() {
    var sel = $("#cam-follow");
    if (!sel) return;
    sel.innerHTML = "";
    for (var p = 0; p < n(); p++) {
      var o = document.createElement("option");
      o.value = String(p);
      o.textContent = (p + 1) + ". " + (state.participants[p].name || "이름");
      sel.appendChild(o);
    }
    cam.follow = clamp(cam.follow, 0, Math.max(0, n() - 1));
    sel.value = String(cam.follow);
  }
  function syncPresetChips() {
    $$("#preset-chips button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-preset") === state.preset));
    });
  }
  function syncSpeed() {
    $$("#speed-seg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-speed")) === state.speed));
    });
  }
  function syncCamUI() {
    $$("#cam-seg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-cam") === cam.mode));
    });
    var sel = $("#cam-follow");
    if (sel) { sel.value = String(cam.follow); sel.disabled = cam.mode !== "follow"; }
  }
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme === "dark" ? "dark" : "light");
    var b = $("#btn-theme");
    if (b) {
      b.textContent = state.theme === "dark" ? "라이트 모드" : "다크 모드";
      b.setAttribute("aria-pressed", String(state.theme === "dark"));
    }
  }
  function syncMuteUI() {
    var b = $("#btn-mute");
    if (!b) return;
    b.textContent = state.muted ? "소리 꺼짐" : "소리 켜짐";
    b.setAttribute("aria-pressed", String(state.muted));
  }
  function updateCtrlUI() {
    var all = $("#btn-all");
    if (all) {
      all.dataset.state = run.status;
      all.textContent = run.status === "running" ? "일시정지 (Space)"
        : run.status === "paused" ? "계속 출발 (Space)" : "전체 출발 (Space)";
    }
    var anyIdle = false;
    for (var i = 0; i < run.runners.length; i++) if (run.runners[i].state === "idle") anyIdle = true;
    var one = $("#btn-one"); if (one) one.disabled = !anyIdle && run.status !== "paused";
    var sk = $("#btn-skip"); if (sk) sk.disabled = allDone() && run.status === "done";
  }
  function renderStageBadges() {
    var badge = $("#run-badge");
    var rev = revealedCount(), total = n();
    if (badge) {
      badge.dataset.state = run.status;
      badge.textContent = run.status === "idle"
        ? (rev ? "일부 도착 · " + rev + "/" + total : "출발 전")
        : run.status === "running" ? "진행 중 · " + rev + "/" + total
          : run.status === "paused" ? "일시정지 · " + rev + "/" + total
            : "완료 · " + rev + "/" + total;
    }
    var st = $("#run-status");
    if (st) {
      st.textContent = run.status === "idle"
        ? (rev ? rev + "명 도착했습니다. '한 명씩 출발'로 계속할 수 있습니다." : "아직 출발하지 않았습니다.")
        : run.status === "running" ? "구슬이 내려가는 중입니다 · " + rev + " / " + total + " 도착"
          : run.status === "paused" ? "일시정지됨 · Space로 계속"
            : "완료 · " + total + "명 모두 도착";
    }
  }

  function syncAllUI() {
    syncPresetChips();
    syncSpeed();
    syncCamUI();
    syncMuteUI();
    applyTheme();
    updateCtrlUI();
    renderStageBadges();
  }

  function applyPreset(key, initial) {
    var pr = PRESETS[key];
    if (!pr) return;
    state.preset = key;
    state.participants = pr.names.map(function (nm, i) { return { name: nm, result: pr.results[i] || "꽝" }; });
    cam.follow = 0;
    computeNewLadder();
    fullRefresh();
    if (!initial) toast("'" + pr.label + "' 프리셋을 불러왔습니다.");
  }

  // 상태 변경 후 UI 전체 다시 그리기 (참가자·사다리 변경 등)
  function fullRefresh() {
    cam.follow = clamp(cam.follow, 0, Math.max(0, n() - 1));
    renderEditor();
    renderResultTable();
    buildLabels();
    resetRun();
    if (engine.mode === "3d") buildLadder3D();
    if (engine.mode === "2d") { cam2.cx = 0; cam2.cy = H / 2 + 0.1; }
    syncAllUI();
    updateLabels();
    scheduleSave(); scheduleHash();
  }

  function setCount(cnt) {
    cnt = clamp(Math.round(cnt), MIN_P, MAX_P);
    var cur = state.participants.slice(0, cnt).map(function (x) { return { name: x.name, result: x.result }; });
    while (cur.length < cnt) cur.push({ name: "참가자 " + (cur.length + 1), result: "꽝" });
    state.participants = cur;
    state.preset = "custom";
    computeNewLadder();
    fullRefresh();
  }

  function addParticipant() {
    if (n() >= MAX_P) { toast("참가자는 최대 16명까지 넣을 수 있습니다."); return; }
    state.participants.push({ name: "참가자 " + (n() + 1), result: "꽝" });
    state.preset = "custom";
    computeNewLadder();
    fullRefresh();
    var inp = $$("#plist .ld-prow__name").pop();
    if (inp) { inp.focus(); inp.select(); }
    toast("참가자를 추가했습니다. (" + n() + "명)");
  }
  function removeParticipant(i) {
    if (n() <= MIN_P) { toast("참가자는 최소 2명이 필요합니다."); return; }
    state.participants.splice(i, 1);
    state.preset = "custom";
    if (cam.follow >= n()) cam.follow = n() - 1;
    computeNewLadder();
    fullRefresh();
    toast("참가자를 삭제했습니다. (" + n() + "명)");
  }
  function shuffleResults() {
    var arr = state.participants.map(function (x) { return x.result; });
    for (var i = arr.length - 1; i > 0; i--) {
      var j = rngInt(i + 1);
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    state.participants.forEach(function (x, k) { x.result = arr[k]; });
    renderEditor();
    syncLabelsText();
    for (var p = 0; p < n(); p++) {
      var r = run.runners[p];
      if (r && r.revealed) updateResultRow(p, r.path.endCol, isSpecial(state.participants[p].result));
    }
    updateResultTable(false);
    scheduleSave(); scheduleHash();
    toast("결과 순서를 무작위로 섞었습니다.");
  }

  function parseBulk(text) {
    var raw = String(text || "").replace(/\r/g, "\n").trim();
    if (!raw) return null;
    var lines = raw.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var out = [];
    var allPairs = lines.every(function (l) { return /[,\t]/.test(l); });
    if (allPairs) {
      lines.forEach(function (line) {
        var parts = line.split(/[,\t]/).map(function (s) { return s.trim(); });
        var name = parts.shift();
        var result = parts.join(" ").trim();
        if (name) out.push({ name: name.slice(0, 16), result: result.slice(0, 20) });
      });
    } else {
      var tokens = raw.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      tokens.forEach(function (name, i) {
        out.push({ name: name.slice(0, 16), result: "" });
      });
    }
    out = out.slice(0, MAX_P);
    if (out.length < MIN_P) return null;
    return out.map(function (x, i) {
      var res = x.result;
      if (!res) res = (state.participants[i] && state.participants[i].result) || ("결과 " + (i + 1));
      return { name: x.name, result: res };
    });
  }
  function applyBulk() {
    var parsed = parseBulk($("#bulk-text").value);
    if (!parsed) { toast("두 명 이상 붙여넣어 주세요. 한 줄에 '이름, 결과' 또는 이름만 쉼표·줄바꿈으로 이어 붙이세요."); return; }
    state.participants = parsed;
    state.preset = "custom";
    cam.follow = 0;
    computeNewLadder();
    fullRefresh();
    toast("명단 " + parsed.length + "명을 적용했습니다.");
  }

  /* ================================================================
     11. 저장 · 공유 (#z= / #u=)
     ================================================================ */
  function b64urlEncode(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    while (str.length % 4) str += "=";
    var bin = atob(str);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function persistPayload() {
    return {
      v: 1,
      p: state.participants.map(function (x) { return [x.name, x.result]; }),
      r: state.rows,
      g: state.rungs.map(function (x) { return x[0] * MAX_COL + x[1]; }),
      s: state.speed,
      m: state.muted ? 1 : 0,
      f: cam.follow,
      c: cam.mode === "follow" ? 1 : 0,
      t: state.theme === "dark" ? 1 : 0,
      k: state.preset
    };
  }
  function encodeShare(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream !== "undefined") {
      try {
        var cs = new CompressionStream("deflate-raw");
        var stream = new Blob([bytes]).stream().pipeThrough(cs);
        return new Response(stream).arrayBuffer().then(function (buf) {
          return "#z=" + b64urlEncode(new Uint8Array(buf));
        }).catch(function () { return "#u=" + b64urlEncode(bytes); });
      } catch (e) { /* 폴백 */ }
    }
    return Promise.resolve("#u=" + b64urlEncode(bytes));
  }
  function decodeShare(hash) {
    try {
      if (hash.indexOf("#z=") === 0) {
        if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("unsupported"));
        var comp = b64urlDecode(hash.slice(3));
        var ds = new DecompressionStream("deflate-raw");
        var stream = new Blob([comp]).stream().pipeThrough(ds);
        return new Response(stream).arrayBuffer().then(function (buf) {
          return JSON.parse(new TextDecoder().decode(buf));
        });
      }
      if (hash.indexOf("#u=") === 0) {
        return Promise.resolve(JSON.parse(new TextDecoder().decode(b64urlDecode(hash.slice(3)))));
      }
    } catch (e) {
      return Promise.reject(e);
    }
    return Promise.resolve(null);
  }
  function applyPayload(p) {
    if (!p || typeof p !== "object" || p.v !== 1) return false;
    var parts = [];
    if (Array.isArray(p.p)) {
      p.p.slice(0, MAX_P).forEach(function (row, i) {
        var nm = String((row && row[0]) != null ? row[0] : "").trim().slice(0, 16) || ("참가자 " + (i + 1));
        var rs = String((row && row[1]) != null ? row[1] : "").trim().slice(0, 20);
        parts.push({ name: nm, result: rs });
      });
    }
    if (parts.length < MIN_P) return false;
    parts.forEach(function (x, i) { if (!x.result) x.result = "결과 " + (i + 1); });
    var rows = clamp(Math.round(Number(p.r) || 0), 8, MAX_ROWS);
    var rungs = [];
    if (Array.isArray(p.g)) {
      p.g.forEach(function (v) {
        var nv = Number(v);
        if (!isFinite(nv) || nv < 0) return;
        var r = Math.floor(nv / MAX_COL), c = nv % MAX_COL;
        if (r < rows && c < parts.length - 1) rungs.push([r, c]);
      });
      rungs.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    }
    if (!rungs.length || !validRungs(rungs, rows, parts.length) || !isBijection(permOf(rungs, rows, parts.length))) {
      rows = rowsFor(parts.length);
      rungs = generateRungs(parts.length, rows);
      if (!isBijection(permOf(rungs, rows, parts.length))) rungs = generateRungs(parts.length, rows);
    }
    state.participants = parts;
    state.rows = rows;
    state.rungs = rungs;
    state.speed = [1, 2, 3].indexOf(Number(p.s)) >= 0 ? Number(p.s) : 1;
    state.muted = !!p.m;
    state.preset = (p.k && PRESETS[p.k]) ? p.k : "custom";
    cam.follow = clamp(Number(p.f) || 0, 0, parts.length - 1);
    cam.mode = p.c === 1 ? "follow" : "overview";
    if (p.t === 0 || p.t === 1) state.theme = p.t === 1 ? "dark" : "light";
    return true;
  }
  function loadFromLS() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_LS) || "null");
      if (raw && applyPayload(raw)) return true;
    } catch (e) { /* 무시 */ }
    return false;
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY_LS, JSON.stringify(persistPayload())); } catch (e) { /* 무시 */ }
    }, 200);
  }
  function scheduleHash() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(updateHash, 260);
  }
  function updateHash() {
    return encodeShare(persistPayload()).then(function (h) {
      try { history.replaceState(null, "", location.pathname + h); } catch (e) { /* 무시 */ }
      var url = location.origin + location.pathname + h;
      var inp = $("#share-url");
      if (inp) inp.value = url;
      var meta = $("#share-meta");
      if (meta) {
        meta.textContent = "압축 " + h.length + "자 · 참가자 " + n() + "명 · 가로대 " + state.rungs.length + "개 · " +
          (h.indexOf("#z=") === 0 ? "deflate-raw + Base64url (#z=)" : "UTF-8 Base64url (#u=) — 이 브라우저는 압축을 지원하지 않습니다");
      }
      return h;
    });
  }

  /* ================================================================
     12. 이벤트 · 포인터(회전/확대/핀치) · 단축키
     ================================================================ */
  var pointers = {};
  var pinchPrev = null;
  var dragPrev = null;

  function twoInfo() {
    var ids = Object.keys(pointers);
    var a = pointers[ids[0]], b = pointers[ids[1]];
    var dx = a.x - b.x, dy = a.y - b.y;
    return { dist: Math.hypot(dx, dy) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  function applyRotate(dx, dy) {
    if (engine.mode === "3d") {
      view.theta -= dx * 0.0065;
      view.phi = clamp(view.phi - dy * 0.0055, 0.38, 1.52);
    } else {
      view.panPxX += dx;
      view.panPxY += dy;
    }
  }
  function applyZoom(factor) {
    view.zoom = clamp(view.zoom * factor, 0.45, 2.2);
  }
  function resetCamera() {
    view.theta = 0.42; view.phi = 0.98; view.zoom = 1; view.panPxX = 0; view.panPxY = 0;
    toast("시점을 처음 상태로 되돌렸습니다.");
  }

  function bindStage() {
    var stage = $("#stage");
    stage.addEventListener("pointerdown", function (e) {
      if (e.target && e.target.closest && e.target.closest("button, select, input, a")) return;
      try { stage.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 1) {
        dragPrev = { x: e.clientX, y: e.clientY };
        stage.classList.add("is-dragging");
      } else if (ids.length === 2) {
        pinchPrev = twoInfo();
        dragPrev = null;
      }
    });
    stage.addEventListener("pointermove", function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var now = twoInfo();
        if (pinchPrev) {
          applyZoom(now.dist / pinchPrev.dist);
          if (engine.mode === "3d") {
            view.theta -= (now.cx - pinchPrev.cx) * 0.006;
            view.phi = clamp(view.phi - (now.cy - pinchPrev.cy) * 0.004, 0.38, 1.52);
          } else {
            view.panPxX += now.cx - pinchPrev.cx;
            view.panPxY += now.cy - pinchPrev.cy;
          }
        }
        pinchPrev = now;
      } else if (ids.length === 1 && dragPrev) {
        applyRotate(e.clientX - dragPrev.x, e.clientY - dragPrev.y);
        dragPrev = { x: e.clientX, y: e.clientY };
      }
    });
    function up(e) {
      if (pointers[e.pointerId]) delete pointers[e.pointerId];
      var ids = Object.keys(pointers);
      if (ids.length === 0) {
        dragPrev = null; pinchPrev = null;
        stage.classList.remove("is-dragging");
      } else if (ids.length === 1) {
        pinchPrev = null;
        dragPrev = { x: pointers[ids[0]].x, y: pointers[ids[0]].y };
      }
    }
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", function (e) {
      e.preventDefault();
      applyZoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0011));
    }, { passive: false });
    stage.addEventListener("dblclick", function (e) {
      if (e.target && e.target.closest && e.target.closest("button, select, input, a")) return;
      resetCamera();
    });
  }

  function toggleMute() {
    state.muted = !state.muted;
    syncMuteUI();
    scheduleSave(); scheduleHash();
    if (!state.muted) { audioKick(); tone(880, 0, 0.12, "sine", 0.09); }
    toast(state.muted ? "소리를 껐습니다. (M)" : "소리를 켰습니다. (M)");
  }

  function bindEvents() {
    // 프리셋
    $("#preset-chips").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-preset]");
      if (!b) return;
      var key = b.getAttribute("data-preset");
      applyPreset(key, false);
      if (key === "custom") {
        var panel = $("#editor");
        if (panel && panel.hidden) { panel.hidden = false; $("#btn-edit").setAttribute("aria-expanded", "true"); }
        var inp = $("#plist .ld-prow__name");
        if (inp) { inp.focus(); inp.select(); }
      }
    });

    // 편집 패널 토글
    $("#btn-edit").addEventListener("click", function () {
      var panel = $("#editor");
      panel.hidden = !panel.hidden;
      this.setAttribute("aria-expanded", String(!panel.hidden));
      this.textContent = panel.hidden ? "참가자·결과 편집" : "편집 닫기";
    });

    $("#btn-mute").addEventListener("click", toggleMute);
    $("#btn-theme").addEventListener("click", function () {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      scheduleSave(); scheduleHash();
    });

    // 렌더링 뷰
    $("#view-seg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-view]");
      if (!b || b.disabled) return;
      switchView(b.getAttribute("data-view"));
      scheduleSave(); scheduleHash();
    });

    // 카메라
    $("#cam-seg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cam]");
      if (!b) return;
      cam.mode = b.getAttribute("data-cam");
      if (cam.mode === "follow") {
        for (var i = 0; i < run.runners.length; i++) {
          if (run.runners[i].state === "running") { cam.follow = i; break; }
        }
        var sel = $("#cam-follow"); if (sel) sel.value = String(cam.follow);
      }
      syncCamUI();
      scheduleSave(); scheduleHash();
      if (cam.mode === "follow") toast("참가자 추적: " + (cam.follow + 1) + "번 " + state.participants[cam.follow].name + " 구슬을 따라갑니다.");
      else toast("전체 보기로 돌아왔습니다.");
    });
    $("#cam-follow").addEventListener("change", function () {
      cam.follow = clamp(Number(this.value) || 0, 0, n() - 1);
      cam.mode = "follow";
      syncCamUI();
      scheduleSave(); scheduleHash();
    });
    $("#btn-zoom-in").addEventListener("click", function () { applyZoom(0.84); });
    $("#btn-zoom-out").addEventListener("click", function () { applyZoom(1 / 0.84); });
    $("#btn-cam-reset").addEventListener("click", resetCamera);

    // 실행 컨트롤
    $("#btn-all").addEventListener("click", startAll);
    $("#btn-one").addEventListener("click", function () { startOne(); });
    $("#btn-skip").addEventListener("click", skipAll);
    $("#btn-regen").addEventListener("click", function () { regenerate(false); });
    $("#speed-seg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-speed]");
      if (!b) return;
      state.speed = Number(b.getAttribute("data-speed")) || 1;
      syncSpeed();
      scheduleSave(); scheduleHash();
      toast("속도 " + state.speed + "x");
    });

    // 편집기 입력·버튼 (위임)
    var plist = $("#plist");
    plist.addEventListener("input", function (e) {
      var row = e.target.closest(".ld-prow");
      if (!row) return;
      var i = +row.dataset.i;
      if (!state.participants[i]) return;
      if (e.target.classList.contains("ld-prow__name")) {
        state.participants[i].name = e.target.value.slice(0, 16);
        if (labelTop[i]) labelTop[i].lastElementChild.textContent = state.participants[i].name || "이름";
        var tr = $('#res-body tr[data-i="' + i + '"]');
        if (tr) $(".ld-nm", tr).textContent = state.participants[i].name || "이름";
        var opt = $('#cam-follow option[value="' + i + '"]');
        if (opt) opt.textContent = (i + 1) + ". " + (state.participants[i].name || "이름");
      } else if (e.target.classList.contains("ld-prow__res")) {
        state.participants[i].result = e.target.value.slice(0, 20);
        if (labelBot[i]) labelBot[i].textContent = state.participants[i].result || "—";
        var r = run.runners[i];
        if (r && r.revealed) updateResultRow(i, r.path.endCol, isSpecial(state.participants[i].result));
      }
      measureLabels();
      scheduleSave(); scheduleHash();
    });
    plist.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]");
      if (!b) return;
      var row = e.target.closest(".ld-prow");
      var i = +row.dataset.i;
      if (b.getAttribute("data-act") === "run") startOne(i);
      else if (b.getAttribute("data-act") === "del") removeParticipant(i);
    });
    $("#btn-add").addEventListener("click", addParticipant);
    $("#btn-shuffle").addEventListener("click", shuffleResults);
    $("#btn-bulk-apply").addEventListener("click", applyBulk);

    // 결과 · 공유
    $("#btn-copy-res").addEventListener("click", function () {
      var txt = resultSummaryText();
      if (!txt || txt.indexOf("\n") === -1) { toast("도착한 결과가 아직 없습니다."); return; }
      copyText(txt, "결과를 복사했습니다. 카톡·메모에 붙여넣으세요.");
    });
    $("#btn-csv").addEventListener("click", downloadCsv);
    $("#btn-copy-link").addEventListener("click", function () {
      updateHash().then(function () {
        var url = $("#share-url").value;
        copyText(url, "공유 링크를 복사했습니다.");
      });
    });

    // 주소 해시가 바뀌면(붙여넣기 등) 다시 불러오기
    window.addEventListener("hashchange", function () {
      var h = location.hash || "";
      if (h.indexOf("#z=") !== 0 && h.indexOf("#u=") !== 0) return;
      decodeShare(h).then(function (p) {
        if (applyPayload(p)) {
          $("#share-banner").hidden = false;
          fullRefresh();
          toast("공유 링크의 설정을 불러왔습니다.");
        }
      }, function () { /* 무시 */ });
    });

    // 단축키
    document.addEventListener("keydown", function (e) {
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        startAll();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        regenerate(false);
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      }
    });

    // 리사이즈
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { resizeEngine(); });
      ro.observe($("#stage"));
    }
    window.addEventListener("resize", function () { resizeEngine(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureLabels(); });
    window.addEventListener("load", function () { measureLabels(); });
  }

  /* ================================================================
     13. 메인 루프 · 부팅
     ================================================================ */
  function frame(ts) {
    window.requestAnimationFrame(frame);
    var dt = lastTs ? Math.min(0.06, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    if (engine.mode === "none") return;
    stepRun(dt);
    if (engine.mode === "3d") {
      updateCamera3D(dt);
      render3D();
    } else {
      draw2D();
    }
    updateLabels();
    stepFx(dt);
  }

  function boot() {
    initFx();
    bindStage();
    bindEvents();

    var hash = location.hash || "";
    var hasHash = hash.indexOf("#z=") === 0 || hash.indexOf("#u=") === 0;
    var hashReady = hasHash ? decodeShare(hash).then(function (p) { return p; }, function () { return null; }) : Promise.resolve(null);

    hashReady.then(function (payload) {
      var used = false, fromHash = false;
      if (payload && applyPayload(payload)) { used = true; fromHash = true; }
      if (!used && loadFromLS()) used = true;
      if (!used) applyPayload({
        v: 1,
        p: PRESETS.lunch.names.map(function (nm, i) { return [nm, PRESETS.lunch.results[i]]; }),
        r: rowsFor(4), s: 1, m: 0, f: 0, c: 0, t: 0, k: "lunch"
      });
      computeNewLadderIfNeeded();
      applyTheme();
      engineInit();
      fullRefresh();
      if (fromHash) $("#share-banner").hidden = false;
      updateHash();
      window.requestAnimationFrame(frame);
    });
  }

  function computeNewLadderIfNeeded() {
    if (!state.rungs || !state.rungs.length || !isBijection(permOf(state.rungs, state.rows, n()))) {
      computeNewLadder();
    }
  }

  /* 테스트·디버그용 공개 API (읽기 중심) */
  window.QT_LADDER = {
    version: 41,
    getState: function () {
      return {
        n: n(), rows: state.rows,
        rungs: state.rungs.map(function (x) { return [x[0], x[1]]; }),
        perm: permOf(state.rungs, state.rows, n()),
        participants: state.participants.map(function (x) { return { name: x.name, result: x.result }; }),
        speed: state.speed, muted: state.muted, preset: state.preset, theme: state.theme
      };
    },
    getRun: function () {
      return {
        status: run.status, revealed: revealedCount(),
        states: run.runners.map(function (r) { return r.state; }),
        u: run.runners.map(function (r) { return r.u; }),
        confetti: run.confettiFired, sounds: run.soundsFired
      };
    },
    getView: function () {
      return {
        mode: engine.mode, theta: view.theta, phi: view.phi, zoom: view.zoom,
        camMode: cam.mode, follow: cam.follow, w: engine.w, h: engine.h,
        particles: fx.parts.length, radius: engine.radius, scale2d: engine.scale2d || 0,
        panX: view.panPxX, panY: view.panPxY
      };
    },
    setCount: function (cnt) { setCount(cnt); },
    regen: function () { regenerate(true); },
    isBijection: function (perm) { return isBijection(perm); },
    permOf: function (rungs, rows, count) { return permOf(rungs, rows, count); },
    encodeShare: function () { return encodeShare(persistPayload()); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
