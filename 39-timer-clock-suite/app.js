/* 퀵툴즈 39호 — 타이머 · 스톱워치 · 세계시계 · D-day 통합 시간 도구
   100% 브라우저 처리. 서버·DB·API 키 없음. */
(function () {
  "use strict";

  var KEY_SET = "quicktools.timerclock.set.v1";
  var KEY_TM = "quicktools.timerclock.timers.v1";
  var KEY_WC = "quicktools.timerclock.world.v1";
  var KEY_DD = "quicktools.timerclock.dday.v1";
  var MAX_TIMERS = 12;
  var MAX_DDAYS = 50;

  var CITIES = {
    seoul: { name: "서울", cc: "대한민국", zone: "Asia/Seoul" },
    tokyo: { name: "도쿄", cc: "일본", zone: "Asia/Tokyo" },
    beijing: { name: "베이징", cc: "중국", zone: "Asia/Shanghai" },
    singapore: { name: "싱가포르", cc: "싱가포르", zone: "Asia/Singapore" },
    bangkok: { name: "방콕", cc: "태국", zone: "Asia/Bangkok" },
    dubai: { name: "두바이", cc: "아랍에미리트", zone: "Asia/Dubai" },
    london: { name: "런던", cc: "영국", zone: "Europe/London" },
    paris: { name: "파리", cc: "프랑스", zone: "Europe/Paris" },
    berlin: { name: "베를린", cc: "독일", zone: "Europe/Berlin" },
    newyork: { name: "뉴욕", cc: "미국", zone: "America/New_York" },
    chicago: { name: "시카고", cc: "미국", zone: "America/Chicago" },
    la: { name: "로스앤젤레스", cc: "미국", zone: "America/Los_Angeles" },
    vancouver: { name: "밴쿠버", cc: "캐나다", zone: "America/Vancouver" },
    honolulu: { name: "호놀룰루", cc: "미국", zone: "Pacific/Honolulu" },
    saopaulo: { name: "상파울루", cc: "브라질", zone: "America/Sao_Paulo" },
    sydney: { name: "시드니", cc: "호주", zone: "Australia/Sydney" },
    auckland: { name: "오클랜드", cc: "뉴질랜드", zone: "Pacific/Auckland" },
    moscow: { name: "모스크바", cc: "러시아", zone: "Europe/Moscow" },
    istanbul: { name: "이스탄불", cc: "튀르키예", zone: "Europe/Istanbul" },
    hanoi: { name: "하노이", cc: "베트남", zone: "Asia/Ho_Chi_Minh" },
    jakarta: { name: "자카르타", cc: "인도네시아", zone: "Asia/Jakarta" },
    mumbai: { name: "뭄바이", cc: "인도", zone: "Asia/Kolkata" },
    cairo: { name: "카이로", cc: "이집트", zone: "Africa/Cairo" },
    capetown: { name: "케이프타운", cc: "남아프리카공화국", zone: "Africa/Johannesburg" }
  };
  var CITY_ORDER = ["seoul", "tokyo", "beijing", "singapore", "bangkok", "dubai", "london", "paris", "berlin",
    "newyork", "chicago", "la", "vancouver", "honolulu", "saopaulo", "sydney", "auckland", "moscow",
    "istanbul", "hanoi", "jakarta", "mumbai", "cairo", "capetown"];
  var DEFAULT_WORLD = ["seoul", "tokyo", "beijing", "singapore", "bangkok", "dubai", "london", "paris",
    "newyork", "la", "sydney"];

  var S = { fmt: "24", theme: "light", zone: "seoul", sound: true };
  var timers = [];
  var activeTimerId = null;
  var tmEls = {};
  var worldIds = [];
  var ddays = [];
  var editingDdId = null;
  var currentTab = "clock";
  var wcRefOffset = 0;
  var audioCtx = null;
  var shareTimer = null;
  var clockLastSec = -1;

  var sw = { running: false, startPerf: 0, baseMs: 0, laps: [] };
  var swRaf = 0;

  /* ---------- 기본 유틸 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function toast(sel, msg) {
    var el = typeof sel === "string" ? $(sel) : sel;
    if (!el) return;
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(function () { if (el.textContent === msg) el.textContent = ""; }, 4200);
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    } catch (e) { /* 무시 */ }
  }
  function copyText(text, okMsg, targetSel) {
    var done = function () { if (targetSel) toast(targetSel, okMsg); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }

  /* ---------- 시간대 계산 ---------- */
  var WD_KO = { Sun: "일", Mon: "월", Tue: "화", Wed: "수", Thu: "목", Fri: "금", Sat: "토" };
  var dtfCache = {};
  function dtfFor(tz) {
    if (!dtfCache[tz]) {
      dtfCache[tz] = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        hourCycle: "h23", weekday: "short"
      });
    }
    return dtfCache[tz];
  }
  function tzParts(date, tz) {
    var o = {};
    var parts = dtfFor(tz).formatToParts(date);
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type !== "literal") o[parts[i].type] = parts[i].value;
    }
    return {
      y: +o.year, mo: +o.month, d: +o.day,
      h: (parseInt(o.hour, 10) || 0) % 24, mi: +o.minute, s: +o.second, wd: o.weekday
    };
  }
  function tzOffsetMin(date, tz) {
    var p = tzParts(date, tz);
    var asUTC = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
    return Math.round((asUTC - (date.getTime() - date.getMilliseconds())) / 60000);
  }
  function tzOffsetLabel(min) {
    var sign = min < 0 ? "−" : "+";
    var a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
    return "UTC" + sign + h + (m ? ":" + pad2(m) : "");
  }
  function dstFor(date, tz) {
    var p = tzParts(date, tz);
    var jan = tzOffsetMin(new Date(Date.UTC(p.y, 0, 1, 12)), tz);
    var jul = tzOffsetMin(new Date(Date.UTC(p.y, 6, 1, 12)), tz);
    if (jan === jul) return { has: false, active: false, delta: 0 };
    var cur = tzOffsetMin(date, tz);
    var std = Math.min(jan, jul);
    return { has: true, active: cur > std, delta: cur > std ? (cur - std) / 60 : 0 };
  }
  function kstDateStr(date) {
    var p = tzParts(date || new Date(), "Asia/Seoul");
    return p.y + "-" + pad2(p.mo) + "-" + pad2(p.d);
  }
  function addDaysKst(n) {
    var p = tzParts(new Date(), "Asia/Seoul");
    var d = new Date(Date.UTC(p.y, p.mo - 1, p.d) + n * 86400000);
    return d.toISOString().slice(0, 10);
  }

  /* ---------- 설정·저장 ---------- */
  function loadSettings() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_SET) || "null");
      if (raw && typeof raw === "object") {
        if (raw.fmt === "12" || raw.fmt === "24") S.fmt = raw.fmt;
        if (raw.theme === "dark" || raw.theme === "light") S.theme = raw.theme;
        if (raw.zone && CITIES[raw.zone]) S.zone = raw.zone;
        if (typeof raw.sound === "boolean") S.sound = raw.sound;
      }
    } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function saveSettings() {
    try { localStorage.setItem(KEY_SET, JSON.stringify(S)); } catch (e) { /* 무시 */ }
  }
  function saveTimers() {
    try { localStorage.setItem(KEY_TM, JSON.stringify(timers)); } catch (e) { /* 무시 */ }
  }
  function saveWorld() {
    try { localStorage.setItem(KEY_WC, JSON.stringify(worldIds)); } catch (e) { /* 무시 */ }
  }
  function saveDday() {
    try { localStorage.setItem(KEY_DD, JSON.stringify(ddays)); } catch (e) { /* 무시 */ }
  }

  /* ---------- Web Audio 차임 · 알림 ---------- */
  function audioCtxGet() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") { try { audioCtx.resume(); } catch (e) { /* 무시 */ } }
      return audioCtx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { audioCtx = new AC(); } catch (e) { return null; }
    return audioCtx;
  }
  function playChime() {
    var ctx = audioCtxGet();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + 0.03;
      [[880, 0, 0.3], [1108.73, 0.18, 0.24], [1318.51, 0.36, 0.2]].forEach(function (n) {
        var o = ctx.createOscillator(), v = ctx.createGain();
        o.type = "sine";
        o.frequency.value = n[0];
        v.gain.setValueAtTime(0.0001, t0 + n[1]);
        v.gain.exponentialRampToValueAtTime(n[2], t0 + n[1] + 0.02);
        v.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 1.2);
        o.connect(v);
        v.connect(ctx.destination);
        o.start(t0 + n[1]);
        o.stop(t0 + n[1] + 1.3);
      });
    } catch (e) { /* 차임 실패는 무시 */ }
  }
  function updateNotifyUI() {
    var el = $("#notify-state"), btn = $("#btn-notify");
    if (!el || !btn) return;
    if (!("Notification" in window)) { el.textContent = "이 브라우저는 알림 미지원"; btn.disabled = true; return; }
    var p = Notification.permission;
    el.textContent = p === "granted" ? "알림 허용됨" : (p === "denied" ? "알림 차단됨 (사이트 설정에서 변경)" : "알림 꺼짐");
    btn.textContent = p === "granted" ? "알림 허용됨" : "완료 알림 허용";
    btn.disabled = p === "denied";
  }
  function requestNotify() {
    if (!("Notification" in window)) { toast("#tm-toast", "이 브라우저는 알림을 지원하지 않습니다."); return; }
    try {
      var r = Notification.requestPermission(function () { updateNotifyUI(); });
      if (r && r.then) {
        r.then(function () {
          updateNotifyUI();
          toast("#tm-toast", Notification.permission === "granted" ? "완료 알림을 허용했습니다." : "알림 권한이 허용되지 않았습니다.");
        });
      } else { updateNotifyUI(); }
    } catch (e) { toast("#tm-toast", "알림 권한을 요청하지 못했습니다."); }
  }
  function fireNotify(title, body, tag) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try { new Notification(title, { body: body, tag: tag || "qt-timer-clock" }); } catch (e) { /* 무시 */ }
  }

  /* ---------- 테마 · 표시 형식 ---------- */
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", S.theme === "dark" ? "dark" : "light");
    var b = $("#btn-theme");
    if (!b) return;
    b.textContent = S.theme === "dark" ? "라이트 모드" : "다크 모드";
    b.setAttribute("aria-pressed", S.theme === "dark" ? "true" : "false");
  }
  function syncFmtUI() {
    $$("#fmt-seg button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-fmt") === S.fmt ? "true" : "false");
    });
  }
  function applySoundUI() {
    var c = $("#tm-sound");
    if (c) c.checked = !!S.sound;
  }

  /* ---------- ① 현재 시각 ---------- */
  function buildClockZoneSelect() {
    var sel = $("#clk-zone");
    if (!sel) return;
    sel.innerHTML = CITY_ORDER.map(function (id) {
      var c = CITIES[id];
      return '<option value="' + id + '">' + escHtml(c.name + " · " + c.zone) + "</option>";
    }).join("");
    sel.value = S.zone;
  }
  function renderClock() {
    var now = new Date();
    var p = tzParts(now, CITIES[S.zone].zone);
    var key = p.h * 3600 + p.mi * 60 + p.s;
    if (key === clockLastSec) return;
    clockLastSec = key;
    var h24 = pad2(p.h) + ":" + pad2(p.mi) + ":" + pad2(p.s);
    var ampm = p.h < 12 ? "오전" : "오후";
    var h12 = (p.h % 12) || 12;
    var h12txt = ampm + " " + h12 + ":" + pad2(p.mi) + ":" + pad2(p.s);
    $("#clk-time").textContent = S.fmt === "12" ? h12txt : h24;
    $("#clk-date").textContent = p.y + "년 " + p.mo + "월 " + p.d + "일 " + (WD_KO[p.wd] || "") + "요일";
    var u = tzParts(now, "UTC");
    var utcTxt = "UTC " + pad2(u.h) + ":" + pad2(u.mi) + ":" + pad2(u.s);
    $("#clk-sub").textContent = (S.fmt === "12" ? h24 + " · " : h12txt + " · ") + utcTxt;
    var off = tzOffsetMin(now, CITIES[S.zone].zone);
    $("#clk-zone-label").textContent = CITIES[S.zone].name + " · " + CITIES[S.zone].zone + " · " + tzOffsetLabel(off);
  }
  function isFs() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function onFsChange() {
    var btn = $("#btn-fullscreen"), hint = $("#clk-fs-hint");
    if (btn) btn.textContent = isFs() ? "전체화면 종료 (Esc)" : "전체화면 (F)";
    if (hint) hint.textContent = isFs() ? "Esc 키로 종료" : "F 전체화면 · Esc 종료";
  }
  function toggleFullscreen() {
    var el = $("#clock-stage");
    if (!el) return;
    if (isFs()) {
      try {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (e) { /* 무시 */ }
      return;
    }
    if (currentTab !== "clock") setTab("clock");
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { toast("#clk-toast", "이 브라우저는 전체화면을 지원하지 않습니다."); return; }
    try {
      var r = req.call(el);
      if (r && r.catch) r.catch(function () { toast("#clk-toast", "전체화면을 켤 수 없습니다. 브라우저가 막은 경우입니다."); });
    } catch (e) { toast("#clk-toast", "전체화면을 켤 수 없습니다."); }
  }
  function copyNow() {
    var now = new Date();
    var c = CITIES[S.zone];
    var p = tzParts(now, c.zone);
    var off = tzOffsetMin(now, c.zone);
    var txt = p.y + "-" + pad2(p.mo) + "-" + pad2(p.d) + " " + pad2(p.h) + ":" + pad2(p.mi) + ":" + pad2(p.s)
      + " " + c.name + " (" + tzOffsetLabel(off) + ")";
    copyText(txt, "현재 시각을 복사했습니다: " + txt, "#clk-toast");
  }

  /* ---------- ② 다중 타이머 ---------- */
  function fmtTimer(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
    return pad2(m) + ":" + pad2(s);
  }
  function timerNameOf(ms) {
    var sec = Math.round(ms / 1000);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var parts = [];
    if (h) parts.push(h + "시간");
    if (m) parts.push(m + "분");
    if (s) parts.push(s + "초");
    return parts.join(" ") + " 타이머";
  }
  function mkTimer(name, totalMs) {
    return { id: uid(), name: name, totalMs: totalMs, remainMs: totalMs, running: false, endAt: 0, done: false };
  }
  function findTimer(id) {
    for (var i = 0; i < timers.length; i++) if (timers[i].id === id) return timers[i];
    return null;
  }
  function getActiveTimer() {
    var t = activeTimerId ? findTimer(activeTimerId) : null;
    return t || timers[0] || null;
  }
  function timerStateText(t) {
    if (t.done) return "완료";
    if (t.running) return "진행 중";
    if (t.remainMs > 0 && t.remainMs < t.totalMs) return "일시정지";
    return "대기";
  }
  function loadTimers() {
    var arr = null;
    try { arr = JSON.parse(localStorage.getItem(KEY_TM) || "null"); } catch (e) { arr = null; }
    if (Array.isArray(arr)) {
      timers = arr.slice(0, MAX_TIMERS).filter(function (t) { return t && typeof t === "object"; }).map(function (t) {
        var total = Math.max(1000, Math.round(+t.totalMs || 0) || 60000);
        return {
          id: String(t.id || uid()),
          name: String(t.name || timerNameOf(total)).slice(0, 24),
          totalMs: total,
          remainMs: Math.max(0, Math.min(total, Math.round(+t.remainMs || 0))),
          running: !!t.running,
          endAt: +t.endAt || 0,
          done: !!t.done
        };
      });
    }
    if (!arr) {
      timers = [mkTimer("라면 3분", 180000), mkTimer("오븐 15분", 900000)];
    }
  }
  function timerRowHtml(t) {
    var pct = t.totalMs > 0 ? Math.max(0, Math.min(100, (1 - t.remainMs / t.totalMs) * 100)) : 0;
    var cls = "tm-item" + (t.id === activeTimerId ? " is-active" : "") + (t.done ? " is-done" : "");
    return '<li class="' + cls + '" data-id="' + t.id + '">'
      + '<div class="tm-item__top">'
      + '<input class="ipt tm-item__name" type="text" maxlength="24" value="' + escHtml(t.name) + '" aria-label="타이머 이름">'
      + '<span class="tm-item__state">' + timerStateText(t) + "</span>"
      + "</div>"
      + '<div class="tm-item__mid">'
      + '<span class="tm-item__time" role="timer">' + fmtTimer(t.remainMs) + "</span>"
      + '<div class="tm-item__bar" aria-hidden="true"><i style="width:' + pct.toFixed(1) + '%"></i></div>'
      + "</div>"
      + '<div class="tm-item__acts">'
      + '<button type="button" class="mini mini--go" data-act="toggle" aria-pressed="' + (t.running ? "true" : "false") + '">' + (t.running ? "일시정지" : "시작") + "</button>"
      + '<button type="button" class="mini" data-act="plus">+1분</button>'
      + '<button type="button" class="mini" data-act="reset">리셋</button>'
      + '<button type="button" class="mini mini--del" data-act="del">삭제</button>'
      + "</div></li>";
  }
  function renderTimerList() {
    var list = $("#tm-list");
    if (!list) return;
    list.innerHTML = timers.map(timerRowHtml).join("");
    $("#tm-empty").hidden = timers.length > 0;
    tmEls = {};
    $$("#tm-list .tm-item").forEach(function (row) {
      var id = row.getAttribute("data-id");
      tmEls[id] = {
        row: row,
        time: row.querySelector(".tm-item__time"),
        bar: row.querySelector(".tm-item__bar i"),
        state: row.querySelector(".tm-item__state"),
        btn: row.querySelector('button[data-act="toggle"]')
      };
    });
  }
  function updateTimerRow(t) {
    var el = tmEls[t.id];
    if (!el) return;
    var pct = t.totalMs > 0 ? Math.max(0, Math.min(100, (1 - t.remainMs / t.totalMs) * 100)) : 0;
    if (el.time) el.time.textContent = fmtTimer(t.remainMs);
    if (el.bar) el.bar.style.width = pct.toFixed(1) + "%";
    if (el.state) el.state.textContent = timerStateText(t);
    if (el.row) {
      el.row.classList.toggle("is-active", t.id === activeTimerId);
      el.row.classList.toggle("is-done", !!t.done);
    }
    if (el.btn) {
      el.btn.textContent = t.running ? "일시정지" : "시작";
      el.btn.setAttribute("aria-pressed", t.running ? "true" : "false");
    }
  }
  function completeTimer(t) {
    if (S.sound) playChime();
    if (S.sound) fireNotify("타이머 완료 · " + t.name, fmtTimer(t.totalMs) + " 타이머가 끝났습니다.", "qt-timer-" + t.id);
    toast("#tm-toast", "‘" + t.name + "’ 타이머가 끝났습니다.");
    var el = tmEls[t.id];
    if (el && el.row) {
      el.row.classList.add("is-flash");
      setTimeout(function () { if (el.row) el.row.classList.remove("is-flash"); }, 2200);
    }
  }
  function toggleTimer(t) {
    if (t.running) {
      t.remainMs = Math.max(0, t.endAt - Date.now());
      t.running = false;
    } else {
      if (t.remainMs <= 0) t.remainMs = t.totalMs;
      t.endAt = Date.now() + t.remainMs;
      t.running = true;
      t.done = false;
      audioCtxGet();
    }
    activeTimerId = t.id;
    saveTimers();
    renderTimerList();
    tickTimers();
  }
  function resetTimer(t) {
    t.running = false;
    t.done = false;
    t.endAt = 0;
    t.remainMs = t.totalMs;
    saveTimers();
    renderTimerList();
    tickTimers();
  }
  function addTimer(name, ms) {
    if (timers.length >= MAX_TIMERS) { toast("#tm-toast", "타이머는 최대 " + MAX_TIMERS + "개까지 등록할 수 있습니다."); return null; }
    ms = Math.round(ms);
    if (!(ms >= 1000)) { toast("#tm-toast", "시간은 1초 이상으로 정해 주세요."); return null; }
    var nm = String(name || "").trim().slice(0, 24) || timerNameOf(ms);
    var t = mkTimer(nm, ms);
    timers.push(t);
    activeTimerId = t.id;
    saveTimers();
    renderTimerList();
    tickTimers();
    return t;
  }
  function tickTimers() {
    var now = Date.now();
    var changed = false;
    for (var i = 0; i < timers.length; i++) {
      var t = timers[i];
      if (t.running) {
        var rem = t.endAt - now;
        if (rem <= 0) {
          t.remainMs = 0;
          t.running = false;
          t.done = true;
          completeTimer(t);
          changed = true;
        } else {
          t.remainMs = rem;
        }
      }
      updateTimerRow(t);
    }
    if (changed) { saveTimers(); renderTimerList(); }
  }

  /* ---------- ③ 스톱워치 ---------- */
  function swElapsed() {
    return sw.running ? sw.baseMs + (performance.now() - sw.startPerf) : sw.baseMs;
  }
  function fmtSW(ms) {
    ms = Math.max(0, ms);
    var cs = Math.floor(ms / 10) % 100;
    var totalSec = Math.floor(ms / 1000);
    var h = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s) + "." + pad2(cs);
    return pad2(m) + ":" + pad2(s) + "." + pad2(cs);
  }
  function lapsWithTags() {
    var min = Infinity, max = -Infinity;
    sw.laps.forEach(function (l) { if (l.split < min) min = l.split; if (l.split > max) max = l.split; });
    return sw.laps.map(function (l) {
      var tag = "";
      if (sw.laps.length >= 2 && min < max) {
        if (l.split === min) tag = "fast";
        else if (l.split === max) tag = "slow";
      }
      return { n: l.n, split: l.split, total: l.total, tag: tag };
    });
  }
  function paintStopwatch() {
    var e = swElapsed();
    $("#sw-time").textContent = fmtSW(e);
    var last = sw.laps.length ? sw.laps[sw.laps.length - 1].total : 0;
    var state = sw.running ? "기록 중" : (sw.baseMs > 0 ? "일시정지" : "시작 전");
    $("#sw-sub").textContent = state + " · 랩 " + sw.laps.length + " · 현재 구간 " + fmtSW(Math.max(0, e - last));
    var btn = $("#btn-sw-start");
    btn.textContent = sw.running ? "일시정지" : (sw.baseMs > 0 ? "계속" : "시작");
    btn.setAttribute("aria-pressed", sw.running ? "true" : "false");
  }
  function paintSwStats() {
    var rows = lapsWithTags();
    $("#sw-lap-count").textContent = String(rows.length);
    if (rows.length === 0) {
      $("#sw-fastest").textContent = "—";
      $("#sw-slowest").textContent = "—";
      $("#sw-avg").textContent = "—";
      return;
    }
    var total = sw.laps[sw.laps.length - 1].total;
    $("#sw-avg").textContent = fmtSW(total / rows.length);
    if (rows.length < 2) {
      $("#sw-fastest").textContent = "—";
      $("#sw-slowest").textContent = "—";
    } else {
      var fast = rows.filter(function (r) { return r.tag === "fast"; })[0];
      var slow = rows.filter(function (r) { return r.tag === "slow"; })[0];
      $("#sw-fastest").textContent = fast ? fmtSW(fast.split) : "—";
      $("#sw-slowest").textContent = slow ? fmtSW(slow.split) : "—";
    }
  }
  function paintLaps() {
    var rows = lapsWithTags();
    $("#lap-body").innerHTML = rows.map(function (r) {
      var tagHtml = r.tag === "fast" ? '<span class="lap-tag lap-tag--fast">최빠</span>'
        : (r.tag === "slow" ? '<span class="lap-tag lap-tag--slow">최느림</span>' : "—");
      var cls = r.tag === "fast" ? "is-fast" : (r.tag === "slow" ? "is-slow" : "");
      return '<tr class="' + cls + '"><td>' + r.n + '</td><td class="num">' + fmtSW(r.split)
        + '</td><td class="num">' + fmtSW(r.total) + "</td><td>" + tagHtml + "</td></tr>";
    }).join("");
    $("#lap-empty").hidden = rows.length > 0;
    $("#btn-lap-csv").disabled = rows.length === 0;
    $("#btn-lap-copy").disabled = rows.length === 0;
  }
  function swTick() {
    if (!sw.running) return;
    paintStopwatch();
    swRaf = requestAnimationFrame(swTick);
  }
  function toggleStopwatch() {
    if (sw.running) {
      sw.baseMs = swElapsed();
      sw.running = false;
      cancelAnimationFrame(swRaf);
    } else {
      sw.startPerf = performance.now();
      sw.running = true;
      swRaf = requestAnimationFrame(swTick);
    }
    paintStopwatch();
  }
  function addLap() {
    if (!sw.running) { toast("#sw-toast", "스톱워치를 시작하면 랩을 기록할 수 있습니다."); return; }
    var total = swElapsed();
    if (total < 10) { toast("#sw-toast", "조금 더 지난 뒤 랩을 기록하세요."); return; }
    var prev = sw.laps.length ? sw.laps[sw.laps.length - 1].total : 0;
    sw.laps.push({ n: sw.laps.length + 1, split: total - prev, total: total });
    paintLaps();
    paintSwStats();
    paintStopwatch();
    toast("#sw-toast", sw.laps.length + "랩 기록 — 구간 " + fmtSW(total - prev) + " · 누적 " + fmtSW(total));
  }
  function resetStopwatch() {
    sw.running = false;
    cancelAnimationFrame(swRaf);
    sw.baseMs = 0;
    sw.startPerf = 0;
    sw.laps = [];
    paintLaps();
    paintSwStats();
    paintStopwatch();
    toast("#sw-toast", "스톱워치와 랩 기록을 초기화했습니다.");
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "-" + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }
  function lapCsvText() {
    var rows = lapsWithTags();
    var lines = ["랩,구간 시간(초),누적 시간(초),구간 시간,누적 시간"];
    rows.forEach(function (r) {
      lines.push([r.n, (r.split / 1000).toFixed(2), (r.total / 1000).toFixed(2), fmtSW(r.split), fmtSW(r.total)].join(","));
    });
    return "\ufeff" + lines.join("\r\n") + "\r\n";
  }
  function lapCopyText() {
    var rows = lapsWithTags();
    var lines = ["퀵툴즈 스톱워치 랩타임 (" + stamp() + ")"];
    rows.forEach(function (r) {
      lines.push(r.n + "랩 | 구간 " + fmtSW(r.split) + " | 누적 " + fmtSW(r.total)
        + (r.tag === "fast" ? " (최빠)" : (r.tag === "slow" ? " (최느림)" : "")));
    });
    return lines.join("\n");
  }
  function dlFile(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function downloadLapCsv() {
    if (!sw.laps.length) { toast("#sw-toast", "내려받을 랩 기록이 없습니다."); return; }
    dlFile("quicktools-stopwatch-laps-" + stamp() + ".csv", lapCsvText(), "text/csv;charset=utf-8");
    toast("#sw-toast", "랩타임 CSV 파일을 내려받았습니다. (" + sw.laps.length + "랩)");
  }
  function copyLapText() {
    if (!sw.laps.length) { toast("#sw-toast", "복사할 랩 기록이 없습니다."); return; }
    copyText(lapCopyText(), "랩타임을 텍스트로 복사했습니다.", "#sw-toast");
  }

  /* ---------- ④ 세계시계 ---------- */
  function loadWorld() {
    var arr = null;
    try { arr = JSON.parse(localStorage.getItem(KEY_WC) || "null"); } catch (e) { arr = null; }
    if (Array.isArray(arr)) {
      var seen = {};
      worldIds = arr.filter(function (id) { if (!CITIES[id] || seen[id]) return false; seen[id] = true; return true; });
    } else {
      worldIds = DEFAULT_WORLD.slice();
    }
  }
  function rebuildWcAddSelect() {
    var sel = $("#wc-add-select");
    if (!sel) return;
    var rest = CITY_ORDER.filter(function (id) { return worldIds.indexOf(id) === -1; });
    if (!rest.length) {
      sel.innerHTML = '<option value="">추가할 도시가 없습니다</option>';
      sel.disabled = true;
      $("#btn-wc-add").disabled = true;
      return;
    }
    sel.disabled = false;
    $("#btn-wc-add").disabled = false;
    sel.innerHTML = rest.map(function (id) {
      var c = CITIES[id];
      return '<option value="' + id + '">' + escHtml(c.name + " · " + c.cc + " (" + c.zone + ")") + "</option>";
    }).join("");
  }
  function renderWorldList() {
    var ul = $("#wc-list");
    ul.innerHTML = worldIds.map(function (id) {
      var c = CITIES[id];
      return '<li class="wc-item' + (id === "seoul" ? " is-home" : "") + '" data-city="' + id + '">'
        + '<div><span class="wc-item__name">' + escHtml(c.name) + '</span><span class="wc-item__zone">' + escHtml(c.cc + " · " + c.zone) + "</span></div>"
        + '<span class="wc-item__time" data-wc-time>--:--:--</span>'
        + '<div class="wc-item__meta"><span data-wc-date>—</span><span class="wc-item__diff">—</span><span class="wc-item__dst">—</span></div>'
        + '<button type="button" class="mini mini--del" data-wc-remove="' + id + '" aria-label="' + escHtml(c.name) + ' 삭제">삭제</button>'
        + "</li>";
    }).join("");
    $("#wc-empty").hidden = worldIds.length > 0;
    rebuildWcAddSelect();
    paintWorld();
  }
  function diffLabel(min) {
    if (min === 0) return "서울과 동일";
    var a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
    return "서울 " + (min > 0 ? "+" : "−") + h + "시간" + (m ? " " + m + "분" : "");
  }
  function paintWorld() {
    var sim = new Date(Date.now() + wcRefOffset);
    var seoulOff = tzOffsetMin(sim, "Asia/Seoul");
    var items = $$("#wc-list .wc-item");
    for (var i = 0; i < items.length; i++) {
      var id = items[i].getAttribute("data-city");
      var c = CITIES[id];
      if (!c) continue;
      var p = tzParts(sim, c.zone);
      var off = tzOffsetMin(sim, c.zone);
      var tEl = items[i].querySelector("[data-wc-time]");
      var dEl = items[i].querySelector("[data-wc-date]");
      var fEl = items[i].querySelector(".wc-item__diff");
      var sEl = items[i].querySelector(".wc-item__dst");
      if (tEl) tEl.textContent = pad2(p.h) + ":" + pad2(p.mi) + ":" + pad2(p.s);
      if (dEl) dEl.textContent = p.y + "-" + pad2(p.mo) + "-" + pad2(p.d) + " (" + (WD_KO[p.wd] || "") + ")";
      if (fEl) fEl.textContent = tzOffsetLabel(off) + " · " + diffLabel(off - seoulOff);
      if (sEl) {
        var dst = dstFor(sim, c.zone);
        sEl.textContent = dst.has ? (dst.active ? "서머타임 +" + Math.abs(dst.delta) + "h 적용 중" : "표준시") : "서머타임 없음";
        sEl.className = "wc-item__dst" + (dst.active ? " is-on" : "");
      }
    }
  }
  function updateWcRefState() {
    var el = $("#wc-ref-state");
    if (!el) return;
    if (wcRefOffset === 0) {
      el.innerHTML = "지금 시각 (실시간) — 날짜나 시각을 바꾸면 그 순간을 기준으로 전 도시 시각을 다시 계산합니다.";
    } else {
      var p = tzParts(new Date(Date.now() + wcRefOffset), "Asia/Seoul");
      el.innerHTML = "기준 시각 적용 중 — 서울 <b>" + p.y + "-" + pad2(p.mo) + "-" + pad2(p.d) + " "
        + pad2(p.h) + ":" + pad2(p.mi) + ":" + pad2(p.s) + "</b> (KST) 기준으로 표시합니다. 초가 계속 흐릅니다.";
    }
  }
  function applyWcRef(silent) {
    var d = $("#wc-ref-date").value;
    var t = $("#wc-ref-time").value || "00:00:00";
    if (!d) { wcRefOffset = 0; updateWcRefState(); paintWorld(); return; }
    if (/^\d{2}:\d{2}$/.test(t)) t += ":00";
    var target = Date.parse(d + "T" + t + "+09:00");
    if (isNaN(target)) { toast("#wc-toast", "날짜나 시각 형식이 올바르지 않습니다."); return; }
    wcRefOffset = target - Date.now();
    updateWcRefState();
    paintWorld();
    if (!silent) toast("#wc-toast", "기준 시각을 " + d + " " + t.slice(0, 5) + " (서울)로 적용했습니다.");
  }
  function resetWcNow() {
    wcRefOffset = 0;
    $("#wc-ref-date").value = "";
    $("#wc-ref-time").value = "";
    updateWcRefState();
    paintWorld();
    toast("#wc-toast", "지금 시각(실시간)으로 되돌렸습니다.");
  }
  function addCity(id) {
    if (!CITIES[id] || worldIds.indexOf(id) !== -1) return;
    worldIds.push(id);
    saveWorld();
    renderWorldList();
    scheduleShare();
    toast("#wc-toast", "‘" + CITIES[id].name + "’을(를) 세계시계에 추가했습니다.");
  }
  function removeCity(id) {
    worldIds = worldIds.filter(function (x) { return x !== id; });
    saveWorld();
    renderWorldList();
    scheduleShare();
    toast("#wc-toast", "‘" + CITIES[id].name + "’을(를) 목록에서 뺐습니다.");
  }

  /* ---------- ⑤ D-day ---------- */
  function defaultDdays() {
    var p = tzParts(new Date(), "Asia/Seoul");
    return [
      { id: uid(), name: "100일 뒤 점검일", date: addDaysKst(100), time: "" },
      { id: uid(), name: (p.y + 1) + "년 새해", date: (p.y + 1) + "-01-01", time: "" }
    ];
  }
  function loadDday() {
    var arr = null;
    try { arr = JSON.parse(localStorage.getItem(KEY_DD) || "null"); } catch (e) { arr = null; }
    if (Array.isArray(arr)) {
      ddays = arr.filter(function (x) {
        return x && typeof x === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || ""));
      }).slice(0, MAX_DDAYS).map(function (x) {
        return {
          id: String(x.id || uid()),
          name: String(x.name || "D-day").slice(0, 30),
          date: String(x.date),
          time: /^\d{2}:\d{2}$/.test(String(x.time || "")) ? String(x.time) : ""
        };
      });
    } else {
      ddays = defaultDdays();
    }
  }
  function findDday(id) {
    for (var i = 0; i < ddays.length; i++) if (ddays[i].id === id) return ddays[i];
    return null;
  }
  function fmtDur(ms) {
    ms = Math.max(0, ms);
    var totalSec = Math.floor(ms / 1000);
    var d = Math.floor(totalSec / 86400), h = Math.floor((totalSec % 86400) / 3600);
    var m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
    if (d > 0) return d + "일 " + pad2(h) + ":" + pad2(m) + ":" + pad2(s);
    return pad2(h) + ":" + pad2(m) + ":" + pad2(s);
  }
  function ddCalc(item) {
    var t = item.time ? (item.time.length === 5 ? item.time + ":00" : item.time) : "00:00:00";
    var target = Date.parse(item.date + "T" + t + "+09:00");
    var now = Date.now();
    var today = kstDateStr(new Date(now));
    var a = item.date.split("-").map(Number);
    var b = today.split("-").map(Number);
    var dayDiff = Math.round((Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 86400000);
    var label = dayDiff > 0 ? "D-" + dayDiff : (dayDiff === 0 ? "D-DAY" : "D+" + (-dayDiff));
    var diff = target - now;
    var countdown;
    if (dayDiff > 0) countdown = "남은 시간 " + fmtDur(diff);
    else if (dayDiff === 0) countdown = diff > 0 ? "오늘 · 남은 시간 " + fmtDur(diff) : "오늘 · 목표 시각 지남 (" + fmtDur(-diff) + ")";
    else countdown = "지난 " + (-dayDiff) + "일 · " + fmtDur(-diff) + " 경과";
    return { label: label, countdown: countdown, dayDiff: dayDiff, target: target };
  }
  function ddDateText(item) {
    var a = item.date.split("-").map(Number);
    var wd = new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay();
    var wdKo = ["일", "월", "화", "수", "목", "금", "토"][wd];
    return a[0] + "년 " + a[1] + "월 " + a[2] + "일 (" + wdKo + ") " + (item.time || "00:00") + " · 서울 기준";
  }
  function sortedDdays() {
    return ddays.slice().sort(function (x, y) {
      var cx = ddCalc(x), cy = ddCalc(y);
      var xp = cx.dayDiff < 0, yp = cy.dayDiff < 0;
      if (xp !== yp) return xp ? 1 : -1;
      if (xp) return cy.target - cx.target;
      return cx.target - cy.target;
    });
  }
  function renderDdayList() {
    var list = sortedDdays();
    $("#dd-list").innerHTML = list.map(function (item) {
      var c = ddCalc(item);
      var cls = "dd-item" + (c.dayDiff === 0 ? " is-today" : (c.dayDiff < 0 ? " is-past" : ""));
      return '<li class="' + cls + '" data-id="' + item.id + '">'
        + '<span class="dd-badge">' + c.label + "</span>"
        + '<div><span class="dd-name">' + escHtml(item.name) + '</span><span class="dd-date">' + escHtml(ddDateText(item)) + '</span><span class="dd-count">' + c.countdown + "</span></div>"
        + '<div class="dd-acts"><button type="button" class="mini" data-dd-edit="' + item.id + '">수정</button>'
        + '<button type="button" class="mini mini--del" data-dd-del="' + item.id + '">삭제</button></div>'
        + "</li>";
    }).join("");
    $("#dd-empty").hidden = ddays.length > 0;
  }
  function tickDday() {
    var items = $$("#dd-list .dd-item");
    for (var i = 0; i < items.length; i++) {
      var id = items[i].getAttribute("data-id");
      var item = findDday(id);
      if (!item) continue;
      var c = ddCalc(item);
      var badge = items[i].querySelector(".dd-badge");
      var cnt = items[i].querySelector(".dd-count");
      if (badge) badge.textContent = c.label;
      if (cnt) cnt.textContent = c.countdown;
      items[i].classList.toggle("is-today", c.dayDiff === 0);
      items[i].classList.toggle("is-past", c.dayDiff < 0);
    }
  }
  function resetDdayForm() {
    editingDdId = null;
    $("#dd-name").value = "";
    $("#dd-date").value = "";
    $("#dd-time").value = "";
    $("#dd-form-title").textContent = "새 D-day 추가";
    $("#btn-dd-add").textContent = "D-day 추가";
    $("#btn-dd-cancel").hidden = true;
  }
  function submitDday() {
    var name = $("#dd-name").value.trim();
    var date = $("#dd-date").value;
    var time = $("#dd-time").value || "";
    if (!name) { toast("#dd-toast", "D-day 이름을 입력하세요."); $("#dd-name").focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast("#dd-toast", "목표 날짜를 선택하세요."); $("#dd-date").focus(); return; }
    if (editingDdId) {
      var it = findDday(editingDdId);
      if (it) { it.name = name.slice(0, 30); it.date = date; it.time = time; }
      editingDdId = null;
      $("#dd-form-title").textContent = "새 D-day 추가";
      $("#btn-dd-add").textContent = "D-day 추가";
      $("#btn-dd-cancel").hidden = true;
      toast("#dd-toast", "‘" + name + "’ D-day를 수정했습니다.");
    } else {
      if (ddays.length >= MAX_DDAYS) { toast("#dd-toast", "D-day는 최대 " + MAX_DDAYS + "개까지 등록할 수 있습니다."); return; }
      ddays.push({ id: uid(), name: name.slice(0, 30), date: date, time: time });
      toast("#dd-toast", "‘" + name + "’ D-day를 추가했습니다.");
    }
    $("#dd-name").value = "";
    $("#dd-time").value = "";
    saveDday();
    renderDdayList();
    tickDday();
    scheduleShare();
  }
  function startEditDday(id) {
    var it = findDday(id);
    if (!it) return;
    editingDdId = id;
    $("#dd-name").value = it.name;
    $("#dd-date").value = it.date;
    $("#dd-time").value = it.time || "";
    $("#dd-form-title").textContent = "D-day 수정";
    $("#btn-dd-add").textContent = "수정 저장";
    $("#btn-dd-cancel").hidden = false;
    $("#dd-name").focus();
    toast("#dd-toast", "‘" + it.name + "’을(를) 수정하고 있습니다. 이름·날짜를 고친 뒤 '수정 저장'을 누르세요.");
  }
  function deleteDday(id) {
    var it = findDday(id);
    if (!it) return;
    ddays = ddays.filter(function (x) { return x.id !== id; });
    if (editingDdId === id) resetDdayForm();
    saveDday();
    renderDdayList();
    tickDday();
    scheduleShare();
    toast("#dd-toast", "‘" + it.name + "’ D-day를 삭제했습니다.");
  }

  /* ---------- 해시 공유 (#z= / #u=) ---------- */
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
  function sharePayload() {
    return {
      v: 1,
      f: S.fmt === "12" ? 12 : 24,
      t: S.theme === "dark" ? 1 : 0,
      c: worldIds.slice(),
      d: ddays.map(function (x) { return [x.name, x.date, x.time || ""]; })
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
  function applyShare(p) {
    if (!p || typeof p !== "object" || p.v !== 1) return false;
    if (p.f === 12 || p.f === 24) S.fmt = p.f === 12 ? "12" : "24";
    if (p.t === 0 || p.t === 1) S.theme = p.t === 1 ? "dark" : "light";
    if (Array.isArray(p.c)) {
      var seen = {};
      worldIds = p.c.filter(function (id) { if (!CITIES[id] || seen[id]) return false; seen[id] = true; return true; });
    }
    if (Array.isArray(p.d)) {
      ddays = p.d.filter(function (row) {
        return Array.isArray(row) && row.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(String(row[1] || ""));
      }).slice(0, MAX_DDAYS).map(function (row) {
        return {
          id: uid(),
          name: String(row[0] || "D-day").slice(0, 30),
          date: String(row[1]),
          time: /^\d{2}:\d{2}$/.test(String(row[2] || "")) ? String(row[2]) : ""
        };
      });
    }
    editingDdId = null;
    applyTheme();
    syncFmtUI();
    saveSettings();
    saveWorld();
    saveDday();
    renderWorldList();
    renderDdayList();
    tickDday();
    paintWorld();
    clockLastSec = -1;
    renderClock();
    return true;
  }
  function setShareUrl(hash, note) {
    var el = $("#url-share");
    if (!el) return;
    el.dataset.hash = hash;
    el.value = location.origin + location.pathname + hash;
    $("#url-len").textContent = String(el.value.length);
    try {
      history.replaceState(null, "", location.pathname + location.search + hash);
      $("#share-state").textContent = note || "주소창에 반영됨 — 이 주소를 북마크하거나 링크로 공유하세요.";
    } catch (e) {
      $("#share-state").textContent = "주소를 바꾸지 못했습니다 — 아래 링크를 복사하세요.";
    }
  }
  function scheduleShare() {
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      encodeShare(sharePayload()).then(function (hash) { setShareUrl(hash); });
    }, 180);
  }
  function makeUrlNow() {
    return encodeShare(sharePayload()).then(function (hash) {
      setShareUrl(hash, "주소창에 반영됨 — 이 주소를 북마크하거나 링크로 공유하세요.");
    });
  }

  /* ---------- 탭 · 단축키 ---------- */
  function setTab(name, focus) {
    currentTab = name;
    $$(".seg--tabs button[role=\"tab\"]").forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
      var panel = $("#panel-" + b.getAttribute("data-tab"));
      if (panel) panel.hidden = !on;
    });
    if (name === "stopwatch") paintStopwatch();
    if (name === "world") paintWorld();
    if (name === "clock") { clockLastSec = -1; renderClock(); }
    if (name === "dday") tickDday();
  }
  function spaceAction() {
    if (currentTab === "stopwatch") { toggleStopwatch(); return; }
    if (currentTab === "timers") {
      var t = getActiveTimer();
      if (t) toggleTimer(t);
      return;
    }
    var run = timers.filter(function (x) { return x.running; });
    if (run.length) {
      var at = activeTimerId ? findTimer(activeTimerId) : null;
      toggleTimer(at && at.running ? at : run[0]);
      return;
    }
    if (sw.running) { toggleStopwatch(); return; }
    var t2 = getActiveTimer();
    if (t2) toggleTimer(t2);
  }
  function lapAction() {
    if (sw.running) { addLap(); return; }
    if (currentTab === "stopwatch") { addLap(); return; }
    toast("#sw-toast", "스톱워치를 시작하면 랩을 기록할 수 있습니다. (스톱워치·랩 탭)");
  }
  function resetAction() {
    if (currentTab === "stopwatch") { resetStopwatch(); return; }
    if (currentTab === "timers") {
      var t = getActiveTimer();
      if (t) resetTimer(t);
      return;
    }
    if (sw.running || sw.baseMs > 0) { resetStopwatch(); return; }
    var t2 = getActiveTimer();
    if (t2) resetTimer(t2);
  }
  function onKeydown(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName ? e.target.tagName : "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || (e.target && e.target.isContentEditable)) return;
    if (e.key === " " || e.code === "Space") { e.preventDefault(); spaceAction(); }
    else if (e.key === "l" || e.key === "L") { lapAction(); }
    else if (e.key === "f" || e.key === "F") { toggleFullscreen(); }
    else if (e.key === "r" || e.key === "R") { resetAction(); }
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind() {
    $$(".seg--tabs button[role=\"tab\"]").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
    });
    var tablist = $(".seg--tabs");
    if (tablist) {
      tablist.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        var tabs = $$(".seg--tabs button[role=\"tab\"]");
        var idx = tabs.indexOf(document.activeElement);
        if (idx < 0) return;
        e.preventDefault();
        idx = (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        setTab(tabs[idx].getAttribute("data-tab"), true);
      });
    }

    $("#btn-theme").addEventListener("click", function () {
      S.theme = S.theme === "dark" ? "light" : "dark";
      applyTheme();
      saveSettings();
      scheduleShare();
    });
    $("#btn-fullscreen").addEventListener("click", toggleFullscreen);
    $("#btn-copy-now").addEventListener("click", copyNow);
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    $("#clk-zone").addEventListener("change", function () {
      var v = this.value;
      if (CITIES[v]) { S.zone = v; saveSettings(); clockLastSec = -1; renderClock(); }
    });
    $$("#fmt-seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        S.fmt = b.getAttribute("data-fmt");
        syncFmtUI();
        saveSettings();
        clockLastSec = -1;
        renderClock();
        scheduleShare();
      });
    });

    /* 다중 타이머 */
    $$("#tm-presets .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var m = +chip.getAttribute("data-min");
        var name = $("#tm-name").value.trim();
        var t = addTimer(name, m * 60000);
        if (!t) return;
        $("#tm-name").value = "";
        toast("#tm-toast", "‘" + t.name + "’ 타이머를 추가했습니다. 시작을 누르거나 Space 키를 누르세요.");
      });
    });
    $("#btn-tm-add").addEventListener("click", function () {
      var mn = parseInt($("#tm-min").value, 10);
      var sc = parseInt($("#tm-sec").value, 10);
      if (isNaN(mn) || mn < 0) mn = 0;
      if (isNaN(sc) || sc < 0) sc = 0;
      if (mn > 600) mn = 600;
      if (sc > 59) sc = 59;
      var t = addTimer($("#tm-name").value, (mn * 60 + sc) * 1000);
      if (t) { $("#tm-name").value = ""; toast("#tm-toast", "‘" + t.name + "’ 타이머를 추가했습니다."); }
    });
    $("#tm-name").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); $("#btn-tm-add").click(); }
    });
    $("#tm-list").addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("button[data-act]") : null;
      if (!btn) return;
      var li = btn.closest(".tm-item");
      if (!li) return;
      var t = findTimer(li.getAttribute("data-id"));
      if (!t) return;
      var act = btn.getAttribute("data-act");
      activeTimerId = t.id;
      if (act === "toggle") toggleTimer(t);
      else if (act === "plus") {
        t.totalMs += 60000;
        t.remainMs += 60000;
        if (t.running) t.endAt += 60000;
        if (t.done) { t.done = false; t.remainMs = 60000; }
        saveTimers();
        renderTimerList();
        tickTimers();
      }
      else if (act === "reset") resetTimer(t);
      else if (act === "del") {
        timers = timers.filter(function (x) { return x.id !== t.id; });
        if (activeTimerId === t.id) activeTimerId = timers.length ? timers[0].id : null;
        saveTimers();
        renderTimerList();
        tickTimers();
        toast("#tm-toast", "‘" + t.name + "’ 타이머를 삭제했습니다.");
      }
    });
    $("#tm-list").addEventListener("change", function (e) {
      if (!e.target || !e.target.classList || !e.target.classList.contains("tm-item__name")) return;
      var li = e.target.closest(".tm-item");
      if (!li) return;
      var t = findTimer(li.getAttribute("data-id"));
      if (!t) return;
      var v = e.target.value.trim().slice(0, 24);
      t.name = v || timerNameOf(t.totalMs);
      e.target.value = t.name;
      saveTimers();
    });
    $("#tm-sound").addEventListener("change", function () {
      S.sound = this.checked;
      saveSettings();
    });
    $("#btn-tm-test").addEventListener("click", function () {
      audioCtxGet();
      playChime();
      toast("#tm-toast", "3음 차임을 재생했습니다. (Web Audio 합성, 오디오 파일 0개)");
    });
    $("#btn-notify").addEventListener("click", requestNotify);

    /* 스톱워치 */
    $("#btn-sw-start").addEventListener("click", toggleStopwatch);
    $("#btn-sw-lap").addEventListener("click", addLap);
    $("#btn-sw-reset").addEventListener("click", resetStopwatch);
    $("#btn-lap-csv").addEventListener("click", downloadLapCsv);
    $("#btn-lap-copy").addEventListener("click", copyLapText);

    /* 세계시계 */
    $("#wc-ref-date").addEventListener("change", function () { applyWcRef(true); });
    $("#wc-ref-time").addEventListener("change", function () { applyWcRef(true); });
    $("#btn-wc-now").addEventListener("click", resetWcNow);
    $("#btn-wc-add").addEventListener("click", function () {
      var sel = $("#wc-add-select");
      if (!sel.value) return;
      addCity(sel.value);
    });
    $("#wc-list").addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("button[data-wc-remove]") : null;
      if (!btn) return;
      removeCity(btn.getAttribute("data-wc-remove"));
    });

    /* D-day */
    $("#btn-dd-add").addEventListener("click", submitDday);
    $("#btn-dd-cancel").addEventListener("click", function () { resetDdayForm(); toast("#dd-toast", "수정을 취소했습니다."); });
    $("#dd-name").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); submitDday(); }
    });
    $$(".dd-quick .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        $("#dd-date").value = addDaysKst(+chip.getAttribute("data-days"));
        toast("#dd-toast", "목표 날짜를 " + $("#dd-date").value + "로 채웠습니다.");
      });
    });
    $("#dd-list").addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("button[data-dd-edit],button[data-dd-del]") : null;
      if (!btn) return;
      if (btn.hasAttribute("data-dd-edit")) startEditDday(btn.getAttribute("data-dd-edit"));
      else deleteDday(btn.getAttribute("data-dd-del"));
    });

    /* 공유 */
    $("#btn-make-url").addEventListener("click", makeUrlNow);
    $("#btn-copy-url").addEventListener("click", function () {
      var el = $("#url-share");
      if (!el.value) { toast("#share-state", "공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요."); return; }
      copyText(el.value, "공유 링크를 복사했습니다.", "#share-state");
    });

    document.addEventListener("keydown", onKeydown);

    window.addEventListener("hashchange", function () {
      var h = location.hash || "";
      if (h.indexOf("#z=") === 0 || h.indexOf("#u=") === 0) {
        decodeShare(h).then(function (p) {
          if (applyShare(p)) {
            $("#share-banner").hidden = false;
            $("#share-state").textContent = "공유 링크에서 설정을 불러왔습니다.";
          }
        }).catch(function () { /* 잘못된 링크는 무시 */ });
      }
    });
  }

  /* ---------- 시작 ---------- */
  function init() {
    loadSettings();
    loadTimers();
    loadWorld();
    loadDday();
    buildClockZoneSelect();
    bind();
    applyTheme();
    syncFmtUI();
    applySoundUI();
    updateNotifyUI();
    renderTimerList();
    renderWorldList();
    renderDdayList();
    paintLaps();
    paintSwStats();
    paintStopwatch();
    setTab("clock");
    renderClock();
    tickTimers();
    paintWorld();
    tickDday();
    updateWcRefState();
    onFsChange();

    var hash = location.hash || "";
    if (hash.indexOf("#z=") === 0 || hash.indexOf("#u=") === 0) {
      decodeShare(hash).then(function (p) {
        if (applyShare(p)) {
          $("#share-banner").hidden = false;
          $("#share-state").textContent = "공유 링크에서 설정을 불러왔습니다.";
        }
      }).catch(function () { /* 잘못된 링크는 기본값 유지 */ }).then(function () {
        renderTimerList();
        tickTimers();
        paintWorld();
        tickDday();
        scheduleShare();
      });
    } else {
      scheduleShare();
    }

    setInterval(function () { renderClock(); tickTimers(); }, 120);
    setInterval(function () {
      if (currentTab === "world") paintWorld();
      if (currentTab === "dday") tickDday();
    }, 300);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
