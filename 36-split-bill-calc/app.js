/* 퀵툴즈 36호 — 모임 더치페이 & 영수증 정산기 (100% 브라우저 · 서버·DB 없음)
   저장 형식: JSON → UTF-8 → CompressionStream('deflate-raw') → Base64url  ⇒  #z=...
              (deflate-raw 미지원 브라우저) UTF-8 → Base64url ⇒  #u=...
   읽기 링크: #r=z=... / #r=u=... (입력 칸 잠금, '편집으로 전환' 가능)
   입력이 멈추면 200ms 뒤 history.replaceState 로 주소만 바꾼다(히스토리 오염 없음).
   주소의 # 뒤(프래그먼트)는 서버로 전송되지 않는다. */
(function () {
  "use strict";

  var LS_KEY = "quicktools.split-bill-calc.v1";
  var LS_SETTINGS = "quicktools.split-bill-calc.settings.v1";
  var DEBOUNCE_MS = 200;
  var MAX_PEOPLE = 30;
  var MAX_ITEMS = 60;
  var MAX_AMOUNT = 99999999;
  var NAME_MAX = 12;
  var ITEM_NAME_MAX = 40;
  var MAX_JSON_BYTES = 100 * 1024;

  var el = {};
  var IDS = [
    "form-fs", "in-title", "in-date", "in-bank", "in-acct", "in-holder",
    "people-chips", "people-bulk", "btn-add-people", "items-list", "btn-add-item", "btn-add-round",
    "sel-residual", "out-total", "out-sub", "c-avg", "c-avg-sub", "c-xfer", "c-xfer-sub",
    "c-res", "c-res-sub", "out-warn", "out-kv", "verify", "xfer-count", "xfer-list", "toast",
    "tbl-people-body", "people-sub", "tbl-items-body", "kakao-preview",
    "btn-copy-kakao", "btn-copy-kakao2", "btn-copy-summary", "btn-dl-txt", "btn-dl-csv", "btn-reset",
    "url-edit", "url-read", "url-len", "sb-state", "btn-copy-edit", "btn-copy-read", "chk-backup",
    "read-banner", "btn-to-edit", "restore-banner", "btn-restore", "btn-discard"
  ];
  IDS.forEach(function (id) { el[id] = document.getElementById(id); });

  var presetBtns = Array.prototype.slice.call(document.querySelectorAll("[data-preset]"));
  var unitBtns = Array.prototype.slice.call(document.querySelectorAll("[data-seg='unit'] button"));
  var rmodeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-seg='rmode'] button"));

  var uid = 0;
  function nid(prefix) { uid += 1; return prefix + uid; }

  var state = {
    title: "", date: "", bank: "", acct: "", holder: "",
    people: [],   // { id, name }
    items: [],    // { id, round, name, amount, payer, mode, parts: { pid: { on, w, f } } }
    unit: 10, roundMode: "round", residual: "",
    readOnly: false, backup: true, share: null, urlLen: 0,
    encodeTimer: 0, encodeSeq: 0, toastTimer: 0, pendingLocal: null
  };
  var lastRes = null;

  /* ------------------------------------------------------------ 프리셋 */
  var PRESETS = {
    p1: {
      title: "송년회 정산", date: "2026-12-23", bank: "국민은행", acct: "123-45-678901", holder: "김총무",
      people: ["민수", "지영", "수진", "도윤", "하은", "지훈"],
      items: [
        { round: "1차", name: "삼겹살", amount: 240000, payer: 0, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 0], 5: [1, 0] } },
        { round: "1차", name: "소주·맥주", amount: 72000, payer: 1, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 3: [1, 0], 5: [1, 0] } },
        { round: "2차", name: "노래방", amount: 150000, payer: 0, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 0] } },
        { round: "3차", name: "택시비", amount: 23400, payer: 1, mode: "fixed",
          parts: { 0: [1, 0], 1: [1, 0], 3: [1, 0], 4: [1, 8000] } }
      ],
      unit: 10, roundMode: "round", residual: 0
    },
    p2: {
      title: "가족 여행 정산", date: "2026-12-20", bank: "", acct: "", holder: "",
      people: ["나", "아내", "민준", "서연"],
      items: [
        { round: "1일차", name: "숙소", amount: 480000, payer: 0, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1, 0], 3: [1, 0] } },
        { round: "1일차", name: "렌트카", amount: 210000, payer: 2, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1, 0], 3: [1, 0] } },
        { round: "2일차", name: "식비", amount: 320000, payer: 1, mode: "weight",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1.5, 0], 3: [0.5, 0] } },
        { round: "2일차", name: "기념품", amount: 40000, payer: 3, mode: "fixed",
          parts: { 0: [1, 5000], 1: [1, 0], 2: [1, 15000], 3: [1, 0] } }
      ],
      unit: 1000, roundMode: "ceil", residual: 0
    },
    p3: {
      title: "팀 회식 정산", date: "2026-12-18", bank: "신한은행", acct: "110-123-456789", holder: "이영수",
      people: ["팀장", "영수", "미영", "성호", "다은", "준호", "혜린", "상우"],
      items: [
        { round: "1차", name: "고기·식사", amount: 400000, payer: 1, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 0], 5: [1, 0], 6: [1, 0], 7: [1, 0] } },
        { round: "1차", name: "주류", amount: 160000, payer: 3, mode: "even",
          parts: { 0: [1, 0], 1: [1, 0], 3: [1, 0], 5: [1, 0], 7: [1, 0] } },
        { round: "2차", name: "카페", amount: 90000, payer: 2, mode: "even",
          parts: { 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 0], 5: [1, 0], 6: [1, 0] } },
        { round: "2차", name: "택시비", amount: 14000, payer: 5, mode: "fixed",
          parts: { 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 4000], 5: [1, 0], 6: [1, 3000] } }
      ],
      unit: 100, roundMode: "round", residual: 1
    }
  };

  /* ------------------------------------------------------------ 유틸 */
  function baseUrl() {
    if (location.origin && location.origin !== "null") return location.origin + location.pathname;
    return location.href.split("#")[0].split("?")[0];
  }
  function fmt(n) { return Number(n || 0).toLocaleString("ko-KR"); }
  function won(n) { return fmt(n) + "원"; }
  function wonSigned(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n)) + "원"; }
  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function parseMoney(v) {
    var d = String(v === undefined || v === null ? "" : v).replace(/[^\d]/g, "");
    if (!d) return 0;
    var n = parseInt(d, 10);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(MAX_AMOUNT, n);
  }
  function parseWeight(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(",", ".").replace(/[^\d.]/g, "");
    var n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.min(100, Math.round(n * 100) / 100);
  }
  function clampAmount(v) {
    var n = Math.round(Number(v) || 0);
    if (!isFinite(n) || n < 0) n = 0;
    return Math.min(MAX_AMOUNT, n);
  }
  function trimNum(v) { return String(Math.round((Number(v) || 0) * 100) / 100); }
  function unitLabel(u) { return u === 1000 ? "1,000원" : u + "원"; }
  function rmodeLabel(m) { return m === "ceil" ? "올림" : m === "floor" ? "내림" : "반올림"; }
  function modeLabel(m) { return m === "weight" ? "비중" : m === "fixed" ? "고정금액" : "균등 1/N"; }
  function personName(pid) {
    for (var i = 0; i < state.people.length; i++) if (state.people[i].id === pid) return state.people[i].name;
    return "";
  }
  function showToast(msg) {
    el["toast"].textContent = msg;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el["toast"].textContent = ""; }, 4600);
  }
  function flash(btn, label) {
    if (!btn) return;
    if (!btn.getAttribute("data-label")) btn.setAttribute("data-label", btn.textContent);
    btn.textContent = label;
    clearTimeout(btn._flashT);
    btn._flashT = setTimeout(function () {
      btn.textContent = btn.getAttribute("data-label");
    }, 1600);
  }

  /* ------------------------------------------------------------ Base64url · 압축 */
  function bytesToB64url(bytes) {
    var bin = "";
    var CHUNK = 0x8000;
    for (var i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlToBytes(s) {
    var t = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    var bin = atob(t);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var DEFLATE_OK = (function () {
    if (typeof CompressionStream !== "function" || typeof DecompressionStream !== "function") return false;
    try { new CompressionStream("deflate-raw"); return true; } catch (e) { return false; }
  })();
  function pipeBytes(bytes, transform) {
    var stream = new Blob([bytes]).stream().pipeThrough(transform);
    return new Response(stream).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  }
  function compressRaw(bytes) { return pipeBytes(bytes, new CompressionStream("deflate-raw")); }
  function decompressRaw(bytes) { return pipeBytes(bytes, new DecompressionStream("deflate-raw")); }

  function encodeRaw(raw) {
    if (DEFLATE_OK) {
      return compressRaw(raw).then(function (comp) {
        return { share: "z=" + bytesToB64url(comp), rawBytes: raw.length, compBytes: comp.length };
      }, function () {
        return { share: "u=" + bytesToB64url(raw), rawBytes: raw.length, compBytes: raw.length };
      });
    }
    return Promise.resolve({ share: "u=" + bytesToB64url(raw), rawBytes: raw.length, compBytes: raw.length });
  }
  function decodeShare(share) {
    return new Promise(function (resolve, reject) {
      try {
        if (typeof share !== "string" || share.length < 4 || share.charAt(1) !== "=") throw new Error("bad");
        var kind = share.charAt(0);
        if (kind !== "z" && kind !== "u") throw new Error("bad");
        var comp = b64urlToBytes(share.slice(2));
        var rawPromise;
        if (kind === "z") {
          if (typeof DecompressionStream !== "function") throw new Error("unsupported");
          rawPromise = decompressRaw(comp);
        } else {
          rawPromise = Promise.resolve(comp);
        }
        rawPromise.then(function (raw) {
          var obj = JSON.parse(new TextDecoder().decode(raw));
          if (!obj || typeof obj !== "object") throw new Error("bad");
          resolve(obj);
        }).catch(reject);
      } catch (e) { reject(e); }
    });
  }
  function readHash() {
    var h = location.hash ? location.hash.slice(1) : "";
    if (!h) return null;
    if (h.slice(0, 2) === "r=") return { readOnly: true, share: h.slice(2) };
    if (h.slice(0, 2) === "z=" || h.slice(0, 2) === "u=") return { readOnly: false, share: h };
    return null;
  }

  /* ------------------------------------------------------------ 계산 모델 */
  function roundUnit(x, unit, mode) {
    if (!(x > 0)) return 0;
    var q = x / unit, k;
    if (mode === "ceil") k = Math.ceil(q - 1e-9);
    else if (mode === "floor") k = Math.floor(q + 1e-9);
    else k = Math.floor(q + 0.5 + 1e-9);
    if (k < 0) k = 0;
    return k * unit;
  }

  function itemCalc(it) {
    var amt = clampAmount(it.amount);
    var shares = {}, warn = null, count = 0;
    if (amt <= 0) return { active: false, shares: shares, warn: null, count: 0, amt: 0 };
    var parts = it.parts || {};
    var pids = Object.keys(parts);
    var fixed = [], rest = [], fsum = 0, rsum = 0, ps = [], wsum = 0;
    if (it.mode === "fixed") {
      pids.forEach(function (pid) {
        var p = parts[pid];
        if (!p || p.on === false) return;
        var w = Number(p.w) || 0, f = Math.round(Number(p.f) || 0);
        if (f > 0) { fixed.push([pid, f]); fsum += f; }
        else if (w > 0) { rest.push([pid, w]); rsum += w; }
      });
      if (!fixed.length && !rest.length) return { active: false, shares: shares, warn: null, count: 0, amt: 0 };
      count = fixed.length + rest.length;
      if (fsum > amt) {
        var k = amt / fsum;
        fixed.forEach(function (x) { shares[x[0]] = x[1] * k; });
        rest.forEach(function (x) { shares[x[0]] = 0; });
        warn = "고정 금액 합계(" + fmt(fsum) + "원)가 항목 금액보다 커서 비율로 줄였습니다.";
      } else {
        var rem = amt - fsum;
        fixed.forEach(function (x) { shares[x[0]] = x[1]; });
        rest.forEach(function (x) { shares[x[0]] = rsum > 0 ? rem * x[1] / rsum : 0; });
      }
      return { active: true, shares: shares, warn: warn, count: count, amt: amt };
    }
    pids.forEach(function (pid) {
      var p = parts[pid];
      if (!p || p.on === false) return;
      var w = Number(p.w) || 0;
      if (w > 0) { ps.push([pid, w]); wsum += w; }
    });
    if (!ps.length || wsum <= 0) return { active: false, shares: shares, warn: null, count: 0, amt: 0 };
    ps.forEach(function (x) { shares[x[0]] = amt * x[1] / wsum; });
    return { active: true, shares: shares, warn: null, count: ps.length, amt: amt };
  }

  function computeFrom(st) {
    var people = st.people, n = people.length;
    var idIndex = {};
    people.forEach(function (p, i) { idIndex[p.id] = i; });
    var paid = [], raw = [], i;
    for (i = 0; i < n; i++) { paid.push(0); raw.push(0); }
    var total = 0, itemRes = [], warnings = [];
    st.items.forEach(function (it, k) {
      var ic = itemCalc(it);
      itemRes.push(ic);
      if (!ic.active) {
        var amt = clampAmount(it.amount);
        if (amt > 0) warnings.push("항목 '" + (it.name || ((k + 1) + "번")) + "'은(는) 참여자가 없어 정산에서 빠졌습니다 (" + fmt(amt) + "원)");
        return;
      }
      if (ic.warn) warnings.push("항목 '" + (it.name || ((k + 1) + "번")) + "': " + ic.warn);
      total += ic.amt;
      var pi = idIndex[it.payer];
      if (pi === undefined) pi = 0;
      paid[pi] += ic.amt;
      Object.keys(ic.shares).forEach(function (pid) {
        var j = idIndex[pid];
        if (j === undefined) return;
        raw[j] += ic.shares[pid];
      });
    });

    var unit = st.unit, rmode = st.roundMode;
    var B = raw.map(function (x) { return roundUnit(x, unit, rmode); });
    var sumB = 0;
    B.forEach(function (x) { sumB += x; });
    var residual = total - sumB;
    var resTo = idIndex[st.residual];
    if (resTo === undefined) resTo = 0;
    var splitNote = "";
    if (n > 0 && residual !== 0) {
      if (B[resTo] + residual < 0) {
        var order = [];
        for (i = 0; i < n; i++) order.push(i);
        order.sort(function (a, b) { return (B[b] - B[a]) || (a - b); });
        var chosen = -1;
        for (i = 0; i < order.length; i++) {
          if (B[order[i]] + residual >= 0) { chosen = order[i]; break; }
        }
        if (chosen >= 0) {
          resTo = chosen;
          splitNote = "자투리 담당을 " + people[chosen].name + "님으로 자동 변경했습니다.";
          B[chosen] += residual;
        } else {
          var remaining = residual;
          for (i = 0; i < order.length && remaining !== 0; i++) {
            var ii = order[i];
            var take = Math.max(-B[ii], remaining);
            B[ii] += take;
            remaining -= take;
          }
          splitNote = "자투리가 커서 부담이 큰 사람 순으로 나눠 차감했습니다.";
        }
      } else {
        B[resTo] += residual;
      }
    }

    var balance = [];
    for (i = 0; i < n; i++) balance.push(paid[i] - B[i]);

    var creditors = [], debtors = [];
    for (i = 0; i < n; i++) {
      if (balance[i] > 0) creditors.push([balance[i], i]);
      else if (balance[i] < 0) debtors.push([-balance[i], i]);
    }
    creditors.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]); });
    debtors.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]); });
    var transfers = [], ci = 0, di = 0;
    while (ci < creditors.length && di < debtors.length) {
      var amt2 = Math.min(creditors[ci][0], debtors[di][0]);
      transfers.push([debtors[di][1], creditors[ci][1], amt2]);
      creditors[ci][0] -= amt2;
      debtors[di][0] -= amt2;
      if (creditors[ci][0] === 0) ci += 1;
      if (debtors[di][0] === 0) di += 1;
    }

    var check1 = (sumB + residual) === total;
    var sumBal = 0;
    balance.forEach(function (x) { sumBal += x; });
    var after = balance.slice();
    transfers.forEach(function (t) { after[t[0]] += t[2]; after[t[1]] -= t[2]; });
    var check2 = after.every(function (x) { return x === 0; });

    return {
      n: n, people: people, total: total, paid: paid, raw: raw, burden: B, sumRounded: sumB,
      residual: residual, residualTo: resTo, splitNote: splitNote, balance: balance,
      transfers: transfers, warnings: warnings, items: itemRes,
      check1: check1, check2: check2, checkBal: sumBal === 0
    };
  }
  function compute() { return computeFrom(state); }

  /* ------------------------------------------------------------ 텍스트 도우미 */
  function fmtShare(x) {
    var r = Math.round(x);
    return (Math.abs(x - r) > 0.005 ? "≈" : "") + fmt(r) + "원";
  }
  function shareListHTML(ic) {
    var out = [];
    state.people.forEach(function (p) {
      if (ic.shares[p.id] === undefined) return;
      out.push('<span class="share-inline"><b>' + esc(p.name) + "</b> " + fmtShare(ic.shares[p.id]) + "</span>");
    });
    return out.join("");
  }
  function shareListText(ic) {
    var out = [];
    state.people.forEach(function (p) {
      if (ic.shares[p.id] === undefined) return;
      out.push(p.name + " " + fmtShare(ic.shares[p.id]));
    });
    return out.join(" · ");
  }
  function itemDesc(it, ic) {
    if (it.mode === "even") {
      return ic.count + "명 " + fmtShare(ic.amt / ic.count) + "씩";
    }
    if (it.mode === "weight") {
      var w = [];
      state.people.forEach(function (p) {
        var pp = it.parts[p.id];
        if (!pp || pp.on === false) return;
        if ((Number(pp.w) || 0) > 0 && ic.shares[p.id] !== undefined) w.push(p.name + " " + trimNum(pp.w));
      });
      return "비중(" + w.join(" · ") + ") → " + shareListText(ic);
    }
    var fx = [], restN = 0, restShare = null;
    state.people.forEach(function (p) {
      var pp = it.parts[p.id];
      if (!pp || pp.on === false) return;
      var f = Math.round(Number(pp.f) || 0);
      if (f > 0) fx.push(p.name + " " + fmt(f) + "원");
      else if ((Number(pp.w) || 0) > 0) {
        restN += 1;
        if (restShare === null && ic.shares[p.id] !== undefined) restShare = ic.shares[p.id];
      }
    });
    if (ic.warn) return "고정 합계 초과 → 비율 축소(" + shareListText(ic) + ")";
    var s = fx.length ? "고정 " + fx.join(" · ") : "";
    if (restN > 0) s += (s ? " / " : "") + "나머지 " + restN + "명 " + fmtShare(restShare || 0) + "씩";
    return s;
  }

  function buildKakao(res) {
    var lines = [];
    var n = res.n;
    var title = (state.title || "").trim() || "모임 정산";
    var head = "[" + title + "]";
    if (state.date) head += " " + state.date;
    if (n) head += " · " + n + "명";
    lines.push(head);
    if (!state.items.length || !n) {
      lines.push("");
      lines.push("아직 정산할 항목이 없습니다.");
      return lines.join("\n");
    }
    var order = [], map = {};
    state.items.forEach(function (it, k) {
      var rd = (it.round || "").trim() || "기타";
      if (!map[rd]) { map[rd] = []; order.push(rd); }
      map[rd].push(k);
    });
    order.forEach(function (rd) {
      var rtotal = 0;
      map[rd].forEach(function (k) { if (res.items[k].active) rtotal += res.items[k].amt; });
      lines.push("");
      lines.push("■ " + rd + " · " + won(rtotal));
      map[rd].forEach(function (k) {
        var it = state.items[k], ic = res.items[k];
        var nm = (it.name || "").trim() || ("항목 " + (k + 1));
        if (!ic.active) {
          lines.push("· " + nm + " " + won(clampAmount(it.amount)) + " — 참여자 없음(제외)");
          return;
        }
        lines.push("· " + nm + " " + won(ic.amt) + " (" + (personName(it.payer) || "결제자 미지정") + " 결제) — " + itemDesc(it, ic));
      });
    });
    lines.push("");
    lines.push("▶ 총 결제 " + won(res.total) + " · 1인 평균 " + won(n ? Math.round(res.total / n) : 0));
    var rName = personName(state.people[res.residualTo] ? state.people[res.residualTo].id : "");
    if (res.residual !== 0) {
      lines.push("  (" + unitLabel(state.unit) + " " + rmodeLabel(state.roundMode) + " · 자투리 " + wonSigned(res.residual) + " " +
        (res.residual > 0 ? "부족 → " + rName + " 추가 부담" : "남음 → " + rName + " 부담 차감") + ")");
    } else {
      lines.push("  (" + unitLabel(state.unit) + " " + rmodeLabel(state.roundMode) + " · 자투리 없음)");
    }
    var bl = [];
    for (var i = 0; i < n; i++) bl.push(state.people[i].name + " " + won(res.burden[i]));
    lines.push("▶ 사람별 부담: " + bl.join(" · "));
    lines.push("");
    if (res.transfers.length) {
      lines.push("▶ 송금할 금액 (" + res.transfers.length + "건)");
      res.transfers.forEach(function (t) {
        lines.push("· " + state.people[t[0]].name + " → " + state.people[t[1]].name + " " + won(t[2]));
      });
    } else {
      lines.push("▶ 송금할 금액 없음");
    }
    var bank = (state.bank || "").trim(), acct = (state.acct || "").trim(), holder = (state.holder || "").trim();
    if (bank || acct) lines.push("입금: " + [bank, acct, holder ? "(" + holder + ")" : ""].filter(Boolean).join(" "));
    lines.push("정산표: " + baseUrl() + (state.share ? "#" + state.share : ""));
    return lines.join("\n");
  }

  function buildTransferSummary(res) {
    var lines = [];
    var title = (state.title || "").trim() || "모임 정산";
    lines.push("[" + title + "]" + (state.date ? " " + state.date : ""));
    if (!res.transfers.length) {
      lines.push("송금할 금액 없음");
    } else {
      res.transfers.forEach(function (t) {
        lines.push(state.people[t[0]].name + " → " + state.people[t[1]].name + " " + won(t[2]));
      });
    }
    var bank = (state.bank || "").trim(), acct = (state.acct || "").trim(), holder = (state.holder || "").trim();
    if (bank || acct) lines.push("입금: " + [bank, acct, holder ? "(" + holder + ")" : ""].filter(Boolean).join(" "));
    return lines.join("\n");
  }

  /* ------------------------------------------------------------ 렌더 — 입력 */
  function renderPeopleChips() {
    var box = el["people-chips"];
    if (!state.people.length) {
      box.innerHTML = '<span class="ppl-empty">참석자가 없습니다. 아래에 이름을 붙여넣고 추가하세요.</span>';
      return;
    }
    box.innerHTML = state.people.map(function (p) {
      return '<span class="pchip"><b>' + esc(p.name) + "</b>" +
        '<button type="button" data-del-person="' + p.id + '" aria-label="' + esc(p.name) + ' 빼기" title="빼기">×</button></span>';
    }).join("");
  }

  function renderResidualSelect() {
    var sel = el["sel-residual"];
    if (!state.people.length) {
      sel.innerHTML = '<option value="">참석자 없음</option>';
      return;
    }
    sel.innerHTML = state.people.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === state.residual ? " selected" : "") + ">" + esc(p.name) + "</option>";
    }).join("");
  }

  function peopleBoxHTML(it) {
    if (!state.people.length) return '<span class="ppl-empty">먼저 참석자를 추가하세요.</span>';
    return state.people.map(function (p) {
      var part = it.parts[p.id];
      var on = !!part && part.on !== false && ((Number(part.w) || 0) > 0 || (Number(part.f) || 0) > 0);
      var cb = '<input type="checkbox" data-pt="' + p.id + '"' + (on ? " checked" : "") + ">";
      if (it.mode === "even") {
        return '<label class="pt' + (on ? " is-on" : "") + '">' + cb + "<span>" + esc(p.name) + "</span></label>";
      }
      if (it.mode === "weight") {
        var w = part && (Number(part.w) || 0) > 0 ? part.w : 1;
        return '<span class="pt' + (on ? " is-on" : "") + '">' + cb + "<span>" + esc(p.name) + "</span>" +
          '<input class="pt__num" type="text" inputmode="decimal" data-ptw="' + p.id + '" value="' + w + '"' + (on ? "" : " disabled") +
          ' aria-label="' + esc(p.name) + ' 비중 배수"><span class="pt__unit">배</span></span>';
      }
      var f = part && (Number(part.f) || 0) > 0 ? part.f : "";
      return '<span class="pt' + (on ? " is-on" : "") + '">' + cb + "<span>" + esc(p.name) + "</span>" +
        '<input class="pt__num" type="text" inputmode="numeric" data-ptf="' + p.id + '" value="' + f + '" placeholder="N빵"' + (on ? "" : " disabled") +
        ' aria-label="' + esc(p.name) + ' 고정 금액 (비우면 나머지 균등)"><span class="pt__unit">원</span></span>';
    }).join("");
  }

  function itemCardHTML(it, idx) {
    var payerOpts = state.people.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === it.payer ? " selected" : "") + ">" + esc(p.name) + "</option>";
    }).join("");
    return '<div class="it" data-item="' + idx + '">' +
      '<div class="it__top">' +
        '<input class="ipt it__round" type="text" data-f="round" value="' + esc(it.round) + '" list="round-list" maxlength="8" aria-label="차수" placeholder="1차">' +
        '<input class="ipt it__name" type="text" data-f="name" value="' + esc(it.name) + '" maxlength="' + ITEM_NAME_MAX + '" aria-label="항목명" placeholder="항목명 (예: 삼겹살)">' +
        '<div class="unit-row"><input class="ipt ipt--num" type="text" inputmode="numeric" data-f="amount" value="' + (clampAmount(it.amount) > 0 ? clampAmount(it.amount) : "") + '" aria-label="금액 (원)" placeholder="0"><span class="suffix">원</span></div>' +
        '<div class="it__payer-wrap"><select class="sel it__payer" data-f="payer" aria-label="결제자">' + (payerOpts || '<option value="">참석자 없음</option>') + "</select></div>" +
        '<button type="button" class="it__x" data-act="del" aria-label="항목 삭제">삭제</button>' +
      "</div>" +
      '<div class="it__mid"><span class="dlabel">분담</span>' +
        '<div class="seg" role="group" aria-label="분담 방식" data-mode-seg="' + idx + '">' +
          '<button type="button" data-mode="even" aria-pressed="' + (it.mode === "even") + '">균등 1/N</button>' +
          '<button type="button" data-mode="weight" aria-pressed="' + (it.mode === "weight") + '">비중</button>' +
          '<button type="button" data-mode="fixed" aria-pressed="' + (it.mode === "fixed") + '">고정금액</button>' +
        "</div>" +
      "</div>" +
      '<div class="it__sum" data-sum="' + idx + '"></div>' +
      '<div class="it__warn" data-warn="' + idx + '" hidden></div>' +
      '<div class="it__people" data-people="' + idx + '">' + peopleBoxHTML(it) + "</div>" +
      '<div class="it__foot">' +
        '<button type="button" class="mini" data-act="all">전체 선택</button>' +
        '<button type="button" class="mini" data-act="none">전체 해제</button>' +
        '<span class="it__split"><span>술·주류 분리</span>' +
          '<input class="ipt" type="text" inputmode="numeric" data-f="split" placeholder="주류값" aria-label="분리할 주류 금액 (원)">' +
          '<button type="button" class="mini" data-act="split">분리</button></span>' +
      "</div>" +
    "</div>";
  }

  function renderItems() {
    if (!state.items.length) {
      el["items-list"].innerHTML = '<p class="ppl-empty" style="padding:10px 0">아직 영수증 항목이 없습니다. 아래 <b>+ 항목 추가</b>로 1차·2차·3차 항목을 넣으세요.</p>';
      return;
    }
    el["items-list"].innerHTML = state.items.map(itemCardHTML).join("");
  }

  function renderItemPeople(idx) {
    var box = el["items-list"].querySelector('[data-people="' + idx + '"]');
    if (box && state.items[idx]) box.innerHTML = peopleBoxHTML(state.items[idx]);
  }

  function syncSegs() {
    unitBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", Number(b.getAttribute("data-unit")) === state.unit ? "true" : "false");
    });
    rmodeBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-rmode") === state.roundMode ? "true" : "false");
    });
  }

  function applyReadOnlyUI() {
    el["form-fs"].disabled = !!state.readOnly;
    presetBtns.forEach(function (b) { b.disabled = !!state.readOnly; });
    el["chk-backup"].disabled = !!state.readOnly;
    el["read-banner"].hidden = !state.readOnly;
  }

  /* ------------------------------------------------------------ 렌더 — 결과 */
  function renderOutputs(res) {
    var n = res.n;
    var activeCount = 0;
    res.items.forEach(function (ic) { if (ic.active) activeCount += 1; });
    el["out-total"].innerHTML = fmt(res.total) + "<small>원</small>";
    el["out-sub"].innerHTML = n
      ? "참석 <b>" + n + "명</b> · 항목 <b>" + state.items.length + "개</b>" + (activeCount !== state.items.length ? " (정산 " + activeCount + "개)" : "") +
        (n ? " · 1인 평균 <b>" + won(Math.round(res.total / n)) + "</b>" : "")
      : "참석자와 영수증 항목을 추가하면 정산이 시작됩니다.";

    el["c-avg"].innerHTML = fmt(n ? Math.round(res.total / n) : 0) + "<small>원</small>";
    el["c-avg-sub"].textContent = n ? "총 결제액 ÷ 참석 " + n + "명" : "참석자 없음";

    el["c-xfer"].innerHTML = res.transfers.length + "<small>건</small>";
    el["c-xfer-sub"].textContent = n ? "참석 " + n + "명 · 최대 " + Math.max(0, n - 1) + "건 (탐욕 매칭)" : "참석자 없음";

    var rv = el["c-res"];
    rv.className = "cmp3__v" + (res.residual > 0 ? " is-plus" : res.residual < 0 ? " is-minus" : "");
    rv.innerHTML = wonSigned(res.residual).replace("원", "") + "<small>원</small>";
    var rName = personName(state.people[res.residualTo] ? state.people[res.residualTo].id : "");
    el["c-res-sub"].textContent = unitLabel(state.unit) + " " + rmodeLabel(state.roundMode) + " · " +
      (res.residual > 0 ? rName + " 추가 부담" : res.residual < 0 ? rName + " 부담 차감" : "자투리 없음");

    // 경고
    var warnBox = el["out-warn"];
    var wl = res.warnings.slice();
    if (res.splitNote) wl.push(res.splitNote);
    if (wl.length) {
      warnBox.innerHTML = "<b>확인해 주세요</b><ul>" + wl.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>";
      warnBox.hidden = false;
    } else {
      warnBox.hidden = true;
      warnBox.innerHTML = "";
    }

    // 요약 kv
    var kv = [];
    kv.push('<div class="kv__row"><span class="kv__k">총 결제액 <small>정산 대상 항목 ' + activeCount + "개</small></span><span class=\"kv__v\">" + won(res.total) + "</span></div>");
    kv.push('<div class="kv__row"><span class="kv__k">반올림 부담 합계 <small>' + unitLabel(state.unit) + " " + rmodeLabel(state.roundMode) + '</small></span><span class="kv__v">' + won(res.sumRounded) + "</span></div>");
    kv.push('<div class="kv__row"><span class="kv__k">자투리 <small>총 결제액 − 부담 합계</small></span><span class="kv__v' + (res.residual !== 0 ? " is-plus" : "") + '">' +
      wonSigned(res.residual) + (res.residual > 0 ? " 부족 · " + esc(rName) + " 추가" : res.residual < 0 ? " 남음 · " + esc(rName) + " 차감" : " 없음") + "</span></div>");
    kv.push('<div class="kv__row kv__row--sum"><span class="kv__k">최종 부담 합계 <small>자투리 반영 후</small></span><span class="kv__v">' + won(res.total) + "</span></div>");
    el["out-kv"].innerHTML = kv.join("");

    // 검산
    var vlines = [];
    if (!n) {
      vlines.push('<div class="verify__bad">참석자를 추가하면 검산이 시작됩니다.</div>');
    } else {
      vlines.push('<div><span class="' + (res.check1 ? "verify__ok" : "verify__bad") + '">' + (res.check1 ? "✓" : "✗") + "</span> 검산 ① 총 결제액 <b>" + won(res.total) +
        "</b> = 부담 합계 <b>" + won(res.sumRounded) + "</b> + 자투리 <b>" + wonSigned(res.residual) + "</b></div>");
      vlines.push('<div><span class="' + (res.check2 && res.checkBal ? "verify__ok" : "verify__bad") + '">' + ((res.check2 && res.checkBal) ? "✓" : "✗") +
        "</span> 검산 ② 차액 합계 <b>" + (res.checkBal ? "0원" : wonSigned(res.checkBal || 0)) + "</b> · 이체 후 모든 참석자 잔액 <b>" +
        (res.check2 ? "0원" : "확인 필요") + "</b></div>");
      if (res.splitNote) vlines.push("<div>· " + esc(res.splitNote) + "</div>");
    }
    el["verify"].innerHTML = vlines.join("");

    // 송금 목록
    el["xfer-count"].textContent = res.transfers.length + "건";
    if (!n) {
      el["xfer-list"].innerHTML = '<li class="xfer-empty">참석자와 항목을 추가하면 송금 안내가 나옵니다.</li>';
    } else if (!res.transfers.length) {
      el["xfer-list"].innerHTML = '<li class="xfer-empty">송금할 금액이 없습니다. 모두 정산된 상태입니다.</li>';
    } else {
      el["xfer-list"].innerHTML = res.transfers.map(function (t, i) {
        return '<li class="xfer"><span class="xfer__no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span>" +
          '<span class="xfer__who">' + esc(state.people[t[0]].name) + "</span>" +
          '<span class="xfer__arw" aria-hidden="true">→</span>' +
          '<span class="xfer__who">' + esc(state.people[t[1]].name) + "</span>" +
          '<span class="xfer__amt">' + won(t[2]) + "</span></li>";
      }).join("");
    }
  }

  function renderTables(res) {
    // 참석자별 정산표
    if (!res.n) {
      el["tbl-people-body"].innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted)">참석자를 추가하세요.</td></tr>';
      el["people-sub"].textContent = "";
    } else {
      var rows = [];
      for (var i = 0; i < res.n; i++) {
        var b = res.balance[i];
        var cls = b > 0 ? "delta--plus" : b < 0 ? "delta--minus" : "delta--zero";
        var st = b > 0 ? '<span class="st-recv">받을 금액</span>' : b < 0 ? '<span class="st-send">보낼 금액</span>' : '<span class="st-done">정산 완료</span>';
        rows.push("<tr><td>" + esc(state.people[i].name) + '</td><td class="num">' + fmt(res.paid[i]) +
          '</td><td class="num">' + fmt(res.burden[i]) + '</td><td class="num"><span class="delta ' + cls + '">' + wonSigned(b) +
          "</span></td><td>" + st + "</td></tr>");
      }
      el["tbl-people-body"].innerHTML = rows.join("");
      var paidSum = 0, t = 0;
      res.paid.forEach(function (x) { paidSum += x; });
      res.transfers.forEach(function (x) { t += x[2]; });
      el["people-sub"].textContent = "결제 합계 " + won(paidSum) + " · 부담 합계 " + won(res.total) + " · 송금 합계 " + won(t);
    }

    // 항목별 부담 내역
    if (!state.items.length) {
      el["tbl-items-body"].innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted)">영수증 항목을 추가하세요.</td></tr>';
      return;
    }
    var order = [], map = {};
    state.items.forEach(function (it, k) {
      var rd = (it.round || "").trim() || "기타";
      if (!map[rd]) { map[rd] = []; order.push(rd); }
      map[rd].push(k);
    });
    var irows = [];
    order.forEach(function (rd) {
      var rtotal = 0, rcount = 0;
      map[rd].forEach(function (k) {
        var it = state.items[k], ic = res.items[k];
        if (ic.active) { rtotal += ic.amt; rcount += 1; }
        var nm = (it.name || "").trim() || "이름 없음";
        var amt = clampAmount(it.amount);
        var payer = personName(it.payer) || "—";
        if (!ic.active) {
          irows.push("<tr><td>" + esc(rd) + "</td><td>" + esc(nm) + '</td><td class="num">' + fmt(amt) + "</td><td>" + esc(payer) +
            '</td><td>' + modeLabel(it.mode) + '</td><td>0명</td><td><span style="color:var(--warn)">' +
            (amt > 0 ? "참여자 없음 — 정산에서 제외" : "금액 없음 — 제외") + "</span></td></tr>");
        } else {
          irows.push("<tr><td>" + esc(rd) + "</td><td>" + esc(nm) + '</td><td class="num">' + fmt(ic.amt) + "</td><td>" + esc(payer) +
            "</td><td>" + modeLabel(it.mode) + "</td><td>" + ic.count + "명</td><td>" + shareListHTML(ic) + "</td></tr>");
        }
      });
      irows.push('<tr class="row-sum"><td>' + esc(rd) + ' 합계</td><td>' + rcount + '개 항목</td><td class="num">' + fmt(rtotal) +
        '</td><td colspan="4"></td></tr>');
    });
    el["tbl-items-body"].innerHTML = irows.join("");
  }

  function renderItemSummaries(res) {
    state.items.forEach(function (it, idx) {
      var sumEl = el["items-list"].querySelector('[data-sum="' + idx + '"]');
      var warnEl = el["items-list"].querySelector('[data-warn="' + idx + '"]');
      var ic = res.items[idx];
      if (!ic || !ic.active) {
        var amt = clampAmount(it.amount);
        if (sumEl) sumEl.innerHTML = amt > 0 ? "<b>참여자가 없어 정산에서 제외됩니다.</b>" : "금액과 참여자를 입력하면 1인 부담이 표시됩니다.";
        if (warnEl) { warnEl.hidden = true; warnEl.textContent = ""; }
        return;
      }
      if (sumEl) sumEl.innerHTML = "1인 부담 · " + shareListHTML(ic);
      if (warnEl) {
        if (ic.warn) { warnEl.hidden = false; warnEl.textContent = ic.warn; }
        else { warnEl.hidden = true; warnEl.textContent = ""; }
      }
    });
  }

  function updateKakao(res) {
    el["kakao-preview"].textContent = buildKakao(res || { n: 0, total: 0, items: [], burden: [], transfers: [], warnings: [], residual: 0, residualTo: 0, paid: [] });
  }

  function renderShareState() {
    var base = baseUrl();
    if (state.share) {
      el["url-edit"].value = base + "#" + state.share;
      el["url-read"].value = base + "#r=" + state.share;
      el["url-len"].textContent = fmt(state.urlLen);
      el["sb-state"].textContent = state.readOnly
        ? "읽기 전용 링크 · 주소 고정"
        : (state.share.charAt(0) === "z" ? "주소에 저장됨 · #z= deflate-raw + Base64url" : "주소에 저장됨 · #u= Base64url (압축 미지원)");
    } else {
      el["url-edit"].value = base;
      el["url-read"].value = base;
      el["url-len"].textContent = "0";
      el["sb-state"].textContent = state.readOnly ? "읽기 전용 링크 · 주소 고정" : "주소 비어 있음";
    }
    if (lastRes) updateKakao(lastRes);
  }

  function recalc() {
    lastRes = compute();
    renderOutputs(lastRes);
    renderTables(lastRes);
    renderItemSummaries(lastRes);
    updateKakao(lastRes);
    return lastRes;
  }

  function renderAll() {
    el["in-title"].value = state.title || "";
    el["in-date"].value = state.date || "";
    el["in-bank"].value = state.bank || "";
    el["in-acct"].value = state.acct || "";
    el["in-holder"].value = state.holder || "";
    renderPeopleChips();
    renderResidualSelect();
    renderItems();
    syncSegs();
    applyReadOnlyUI();
    recalc();
    renderShareState();
  }

  /* ------------------------------------------------------------ 직렬화 */
  function serialize() {
    var idx = {};
    state.people.forEach(function (p, i) { idx[p.id] = i; });
    return {
      v: 1,
      t: state.title || "", d: state.date || "", bk: state.bank || "", ac: state.acct || "", ho: state.holder || "",
      p: state.people.map(function (p) { return p.name; }),
      i: state.items.map(function (it) {
        var parts = [];
        state.people.forEach(function (p, j) {
          var pp = it.parts[p.id];
          if (!pp || pp.on === false) return;
          var w = Number(pp.w) || 0, f = Math.round(Number(pp.f) || 0);
          if (w > 0 || f > 0) parts.push([j, Math.round(w * 100) / 100, f]);
        });
        var pi = idx[it.payer];
        if (pi === undefined) pi = 0;
        var m = it.mode === "weight" ? 1 : it.mode === "fixed" ? 2 : 0;
        return [String(it.round || "").slice(0, 8), String(it.name || "").slice(0, ITEM_NAME_MAX), clampAmount(it.amount), pi, m, parts];
      }),
      s: [state.unit, state.roundMode === "ceil" ? 1 : state.roundMode === "floor" ? 2 : 0,
        idx[state.residual] === undefined ? 0 : idx[state.residual]]
    };
  }

  function deserialize(obj) {
    if (!obj || typeof obj !== "object") return null;
    var names = Array.isArray(obj.p) ? obj.p : [];
    var people = [], seen = {};
    names.slice(0, MAX_PEOPLE).forEach(function (nm0) {
      if (people.length >= MAX_PEOPLE) return;
      var nm = String(nm0 === undefined || nm0 === null ? "" : nm0).trim().slice(0, NAME_MAX);
      if (!nm || seen[nm]) return;
      seen[nm] = true;
      people.push({ id: nid("p"), name: nm });
    });
    var items = [];
    (Array.isArray(obj.i) ? obj.i : []).slice(0, MAX_ITEMS).forEach(function (a) {
      if (!Array.isArray(a)) return;
      var round = String(a[0] || "").slice(0, 8);
      var name = String(a[1] || "").slice(0, ITEM_NAME_MAX);
      var amount = clampAmount(a[2]);
      var payer = people[Number(a[3]) || 0] ? people[Number(a[3]) || 0].id : (people[0] ? people[0].id : "");
      var mi = Number(a[4]);
      var mode = mi === 1 ? "weight" : mi === 2 ? "fixed" : "even";
      var parts = {};
      (Array.isArray(a[5]) ? a[5] : []).forEach(function (t) {
        if (!Array.isArray(t)) return;
        var p = people[Number(t[0])];
        if (!p) return;
        var w = Number(t[1]);
        if (!(w > 0)) w = 0;
        if (w > 100) w = 100;
        w = Math.round(w * 100) / 100;
        var f = Math.max(0, Math.min(MAX_AMOUNT, Math.round(Number(t[2]) || 0)));
        if (mode === "fixed") {
          if (f > 0) parts[p.id] = { on: true, w: w > 0 ? w : 1, f: f };
          else if (w > 0) parts[p.id] = { on: true, w: w, f: 0 };
        } else if (w > 0) {
          parts[p.id] = { on: true, w: mode === "even" ? 1 : w, f: 0 };
        }
      });
      items.push({ id: nid("i"), round: round, name: name, amount: amount, payer: payer, mode: mode, parts: parts });
    });
    var s = Array.isArray(obj.s) ? obj.s : [];
    var unit = [1, 10, 100, 1000].indexOf(Number(s[0])) >= 0 ? Number(s[0]) : 10;
    var rm = Number(s[1]);
    var rmode = rm === 1 ? "ceil" : rm === 2 ? "floor" : "round";
    var rIdx = Number(s[2]) || 0;
    var resId = people[rIdx] ? people[rIdx].id : (people[0] ? people[0].id : "");
    return {
      title: String(obj.t || "").slice(0, 40),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(obj.d || "")) ? String(obj.d) : "",
      bank: String(obj.bk || "").slice(0, 16),
      acct: String(obj.ac || "").slice(0, 30),
      holder: String(obj.ho || "").slice(0, 16),
      people: people, items: items, unit: unit, roundMode: rmode, residual: resId
    };
  }

  function applyState(st) {
    state.title = st.title; state.date = st.date; state.bank = st.bank; state.acct = st.acct; state.holder = st.holder;
    state.people = st.people; state.items = st.items;
    state.unit = st.unit; state.roundMode = st.roundMode; state.residual = st.residual;
    renderAll();
  }

  function loadPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    uid = Math.max(uid, 100);
    state.people = p.people.map(function (n) { return { id: nid("p"), name: n }; });
    state.items = p.items.map(function (it) {
      var parts = {};
      Object.keys(it.parts).forEach(function (idx) {
        var pid = state.people[Number(idx)];
        if (!pid) return;
        parts[pid.id] = { on: true, w: it.parts[idx][0], f: it.parts[idx][1] };
      });
      return {
        id: nid("i"), round: it.round, name: it.name, amount: it.amount,
        payer: state.people[it.payer] ? state.people[it.payer].id : (state.people[0] ? state.people[0].id : ""),
        mode: it.mode, parts: parts
      };
    });
    state.title = p.title; state.date = p.date; state.bank = p.bank; state.acct = p.acct; state.holder = p.holder;
    state.unit = p.unit; state.roundMode = p.roundMode;
    state.residual = state.people[p.residual] ? state.people[p.residual].id : (state.people[0] ? state.people[0].id : "");
    state.share = null; state.urlLen = 0;
    renderAll();
  }

  /* ------------------------------------------------------------ 로컬 백업 */
  function loadSettings() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_SETTINGS) || "null");
      if (s && typeof s.backup === "boolean") state.backup = s.backup;
    } catch (e) { /* 무시 */ }
    el["chk-backup"].checked = state.backup;
  }
  function saveSettings() {
    try { localStorage.setItem(LS_SETTINGS, JSON.stringify({ backup: state.backup })); } catch (e) { /* 무시 */ }
  }
  function loadLocal() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (s && s.d && typeof s.d === "object") return s.d;
    } catch (e) { /* 무시 */ }
    return null;
  }
  function saveLocal() {
    if (!state.backup || state.readOnly) return;
    try {
      var d = serialize();
      if (!d.p.length && !d.i.length && !d.t && !d.ac) { localStorage.removeItem(LS_KEY); return; }
      localStorage.setItem(LS_KEY, JSON.stringify({ d: d, ts: Date.now() }));
    } catch (e) { /* 무시 */ }
  }
  function hideRestore() {
    state.pendingLocal = null;
    el["restore-banner"].hidden = true;
  }
  function offerLocalBackup() {
    var saved = loadLocal();
    if (saved && ((saved.p && saved.p.length) || (saved.i && saved.i.length))) {
      state.pendingLocal = saved;
      el["restore-banner"].hidden = false;
    } else {
      hideRestore();
    }
  }

  /* ------------------------------------------------------------ 주소 저장 */
  function schedulePersist() {
    if (state.readOnly) return;
    clearTimeout(state.encodeTimer);
    state.encodeTimer = setTimeout(function () { persistNow(); }, DEBOUNCE_MS);
  }
  function clearHash() {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* 무시 */ }
  }
  function persistNow() {
    clearTimeout(state.encodeTimer);
    if (state.readOnly) return Promise.resolve();
    var seq = ++state.encodeSeq;
    var plain = serialize();
    var empty = !plain.p.length && !plain.i.length && !plain.t && !plain.bk && !plain.ac && !plain.ho;
    if (empty) {
      state.share = null; state.urlLen = 0;
      clearHash();
      renderShareState();
      saveLocal();
      return Promise.resolve();
    }
    var raw = new TextEncoder().encode(JSON.stringify(plain));
    if (raw.length > MAX_JSON_BYTES) {
      if (seq !== state.encodeSeq) return Promise.resolve();
      state.share = null; state.urlLen = 0;
      clearHash();
      renderShareState();
      saveLocal();
      showToast("정산 내용이 100KB를 넘어 주소에 저장하지 않았습니다. CSV·텍스트로 내려받아 보관하세요.");
      return Promise.resolve();
    }
    return encodeRaw(raw).then(function (res) {
      if (seq !== state.encodeSeq) return;
      state.share = res.share;
      state.urlLen = (baseUrl() + "#" + res.share).length;
      try { history.replaceState(null, "", "#" + res.share); } catch (e) { /* 무시 */ }
      renderShareState();
      saveLocal();
    }, function () {
      if (seq === state.encodeSeq) showToast("주소 저장에 실패했습니다.");
    });
  }

  /* ------------------------------------------------------------ 변경 핸들러 */
  function onChange() {
    recalc();
    schedulePersist();
  }

  function addPeople(text) {
    var raw = String(text || "").split(/[\s,]+/);
    var existing = {};
    state.people.forEach(function (p) { existing[p.name] = true; });
    var added = 0, skipped = 0;
    raw.forEach(function (s) {
      var nm = s.trim().slice(0, NAME_MAX);
      if (!nm) return;
      if (existing[nm] || state.people.length >= MAX_PEOPLE) { skipped += 1; return; }
      existing[nm] = true;
      state.people.push({ id: nid("p"), name: nm });
      added += 1;
    });
    if (!added) {
      showToast(state.people.length >= MAX_PEOPLE ? "참석자는 최대 " + MAX_PEOPLE + "명까지입니다." : "새로 추가된 이름이 없습니다 (이미 있는 이름이거나 빈 입력).");
      return;
    }
    if (!state.residual || !personName(state.residual)) state.residual = state.people[0].id;
    el["people-bulk"].value = "";
    renderPeopleChips();
    renderResidualSelect();
    renderItems();
    onChange();
    showToast(added + "명을 추가했습니다." + (skipped ? " 중복·초과 " + skipped + "건은 건너뛰었습니다." : ""));
  }

  function removePerson(pid) {
    var idx = -1;
    for (var i = 0; i < state.people.length; i++) if (state.people[i].id === pid) { idx = i; break; }
    if (idx < 0) return;
    var name = state.people[idx].name;
    state.people.splice(idx, 1);
    state.items.forEach(function (it) {
      delete it.parts[pid];
      if (it.payer === pid) it.payer = state.people.length ? state.people[0].id : "";
    });
    if (state.residual === pid) state.residual = state.people.length ? state.people[0].id : "";
    renderPeopleChips();
    renderResidualSelect();
    renderItems();
    onChange();
    showToast("'" + name + "'님을 참석자에서 뺐습니다. 항목별 참여자도 함께 빠집니다.");
  }

  function addItem(roundLabel) {
    if (state.items.length >= MAX_ITEMS) { showToast("항목은 최대 " + MAX_ITEMS + "개까지입니다."); return; }
    var last = state.items[state.items.length - 1];
    var rd = roundLabel !== undefined ? roundLabel : (last ? last.round : "1차");
    var parts = {};
    state.people.forEach(function (p) { parts[p.id] = { on: true, w: 1, f: 0 }; });
    state.items.push({
      id: nid("i"), round: rd, name: "", amount: 0,
      payer: state.people.length ? state.people[0].id : "", mode: "even", parts: parts
    });
    renderItems();
    onChange();
    var cards = el["items-list"].querySelectorAll(".it");
    var card = cards[cards.length - 1];
    if (card) {
      var nm = card.querySelector('[data-f="name"]');
      if (nm) nm.focus();
    }
  }

  function nextRoundLabel() {
    var last = state.items[state.items.length - 1];
    if (!last) return "1차";
    var m = String(last.round || "").match(/(\d+)/);
    if (m) return (Number(m[1]) + 1) + "차";
    return (last.round || "") + "2";
  }

  function setItemMode(it, mode) {
    if (mode === it.mode) return;
    it.mode = mode;
    Object.keys(it.parts).forEach(function (pid) {
      var p = it.parts[pid];
      if (mode === "fixed") { if (!(Number(p.w) > 0)) p.w = 1; }
      else if (mode === "weight") { p.f = 0; if (!(Number(p.w) > 0)) p.w = 1; }
      else { p.f = 0; p.w = 1; }
    });
  }

  function doSplit(it, card) {
    var inp = card.querySelector('[data-f="split"]');
    var b = parseMoney(inp ? inp.value : "");
    var amt = clampAmount(it.amount);
    if (!(b > 0)) { showToast("분리할 주류 금액을 먼저 넣어 주세요."); return; }
    if (b >= amt) { showToast("주류 금액은 항목 금액(" + won(amt) + ")보다 작아야 합니다."); return; }
    if (state.items.length >= MAX_ITEMS) { showToast("항목은 최대 " + MAX_ITEMS + "개까지입니다."); return; }
    var idx = state.items.indexOf(it);
    it.amount = amt - b;
    var copyParts = {};
    Object.keys(it.parts).forEach(function (pid) {
      var p = it.parts[pid];
      copyParts[pid] = { on: p.on !== false, w: p.w, f: p.f };
    });
    var baseName = (it.name || "항목").trim() || "항목";
    state.items.splice(idx + 1, 0, {
      id: nid("i"), round: it.round, name: (baseName + " · 주류").slice(0, ITEM_NAME_MAX),
      amount: b, payer: it.payer, mode: it.mode, parts: copyParts
    });
    renderItems();
    onChange();
    showToast("'" + baseName + " " + won(b) + "'를 주류 항목으로 분리했습니다. 안 마신 사람의 체크를 풀어 주세요.");
  }

  /* ------------------------------------------------------------ 복사 · 다운로드 */
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function copyWithFlash(btn, text, okMsg, failMsg) {
    return copyText(text).then(function (ok) {
      if (ok) {
        flash(btn, "복사됨 ✓");
        showToast(okMsg);
      } else {
        showToast(failMsg || "복사가 막혔습니다. 아래 미리보기 상자를 눌러 전체 선택 후 복사해 주세요.");
      }
      return ok;
    });
  }
  function todayStamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function fileStem() {
    var t = String(state.title || "").replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().replace(/\s+/g, "-");
    if (t.length > 40) t = t.slice(0, 40);
    return t || ("모임정산-" + (state.date || todayStamp()));
  }
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }
  function csvCell(v) {
    var s = String(v === undefined || v === null ? "" : v);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCSV(res) {
    var rows = [];
    rows.push("[참석자별 정산]");
    rows.push(["이름", "결제한 금액", "부담할 금액", "차액", "상태"].map(csvCell).join(","));
    for (var i = 0; i < res.n; i++) {
      var b = res.balance[i];
      rows.push([state.people[i].name, res.paid[i], res.burden[i], b,
        b > 0 ? "받을 금액" : b < 0 ? "보낼 금액" : "정산 완료"].map(csvCell).join(","));
    }
    rows.push("");
    rows.push("[송금 안내]");
    rows.push(["보내는 사람", "받는 사람", "금액"].map(csvCell).join(","));
    res.transfers.forEach(function (t) {
      rows.push([state.people[t[0]].name, state.people[t[1]].name, t[2]].map(csvCell).join(","));
    });
    rows.push("");
    rows.push("[항목별 부담]");
    rows.push(["차수", "항목", "금액", "결제자", "방식", "참여", "이름", "부담액(반올림 전)"].map(csvCell).join(","));
    state.items.forEach(function (it, k) {
      var ic = res.items[k];
      var nm = (it.name || "").trim();
      var payer = personName(it.payer);
      if (!ic || !ic.active) {
        rows.push([it.round, nm, clampAmount(it.amount), payer, modeLabel(it.mode), 0, "", "제외"].map(csvCell).join(","));
        return;
      }
      state.people.forEach(function (p) {
        if (ic.shares[p.id] === undefined) return;
        rows.push([it.round, nm, ic.amt, payer, modeLabel(it.mode), ic.count, p.name, Math.round(ic.shares[p.id])].map(csvCell).join(","));
      });
    });
    return "\uFEFF" + rows.join("\r\n") + "\r\n";
  }
  function buildTXT(res) {
    var lines = [];
    lines.push(buildKakao(res));
    lines.push("");
    lines.push("──────────────────────────────");
    lines.push("항목별 부담 내역 (" + unitLabel(state.unit) + " " + rmodeLabel(state.roundMode) + ")");
    state.items.forEach(function (it, k) {
      var ic = res.items[k];
      var nm = (it.name || "").trim() || ("항목 " + (k + 1));
      if (!ic || !ic.active) {
        lines.push("· [" + (it.round || "기타") + "] " + nm + " " + won(clampAmount(it.amount)) + " — 제외(참여자 없음/금액 없음)");
        return;
      }
      lines.push("· [" + (it.round || "기타") + "] " + nm + " " + won(ic.amt) + " (" + (personName(it.payer) || "—") + " 결제 · " + modeLabel(it.mode) + " " + ic.count + "명) — " + itemDesc(it, ic));
    });
    lines.push("");
    lines.push("참석자별: " + state.people.map(function (p, i) {
      return p.name + " 결제 " + won(res.paid[i]) + " / 부담 " + won(res.burden[i]) + " / 차액 " + wonSigned(res.balance[i]);
    }).join(" · "));
    return lines.join("\n") + "\n";
  }

  function resetAll() {
    if (state.readOnly) { showToast("읽기 전용 링크입니다. 편집으로 전환한 뒤 초기화하세요."); return; }
    if (!window.confirm("정산표를 비우고 기본 예시로 되돌립니다.\n주소에 저장된 내용과 이 기기의 자동 백업도 지워집니다.\n\n계속할까요?")) return;
    clearTimeout(state.encodeTimer);
    state.encodeSeq += 1;
    state.share = null; state.urlLen = 0;
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* 무시 */ }
    hideRestore();
    loadPreset("p1");
    clearHash();
    renderShareState();
    showToast("기본 예시로 되돌렸습니다. 주소에 저장된 내용과 이 기기의 자동 백업을 비웠습니다.");
  }

  /* ------------------------------------------------------------ 읽기 전용 */
  function convertToEditable() {
    if (!state.readOnly) return;
    state.readOnly = false;
    applyReadOnlyUI();
    persistNow();
    showToast("편집 모드로 전환했습니다. 주소가 편집 링크(#z=…)로 바뀝니다.");
  }

  /* ------------------------------------------------------------ 이벤트 */
  function bindEvents() {
    ["in-title", "in-date", "in-bank", "in-acct", "in-holder"].forEach(function (id) {
      el[id].addEventListener("input", function () {
        if (state.readOnly) return;
        var v = el[id].value;
        if (id === "in-title") state.title = v.slice(0, 40);
        else if (id === "in-date") state.date = v;
        else if (id === "in-bank") state.bank = v.slice(0, 16);
        else if (id === "in-acct") state.acct = v.slice(0, 30);
        else state.holder = v.slice(0, 16);
        onChange();
      });
    });

    el["btn-add-people"].addEventListener("click", function () {
      if (state.readOnly) return;
      addPeople(el["people-bulk"].value);
    });
    el["people-chips"].addEventListener("click", function (e) {
      if (state.readOnly) return;
      var btn = e.target.closest ? e.target.closest("[data-del-person]") : null;
      if (!btn) return;
      removePerson(btn.getAttribute("data-del-person"));
    });

    el["btn-add-item"].addEventListener("click", function () {
      if (state.readOnly) return;
      addItem();
    });
    el["btn-add-round"].addEventListener("click", function () {
      if (state.readOnly) return;
      addItem(nextRoundLabel());
    });

    el["items-list"].addEventListener("input", function (e) {
      if (state.readOnly) return;
      var t = e.target;
      var card = t.closest ? t.closest(".it") : null;
      if (!card) return;
      var idx = Number(card.getAttribute("data-item"));
      var it = state.items[idx];
      if (!it) return;
      var f = t.getAttribute("data-f");
      if (f === "round") { it.round = t.value.slice(0, 8); onChange(); return; }
      if (f === "name") { it.name = t.value.slice(0, ITEM_NAME_MAX); onChange(); return; }
      if (f === "amount") { it.amount = parseMoney(t.value); onChange(); return; }
      if (f === "split") return;
      if (t.hasAttribute("data-ptw")) {
        var pid = t.getAttribute("data-ptw");
        var w = parseWeight(t.value);
        if (!it.parts[pid]) it.parts[pid] = { on: true, w: w, f: 0 };
        it.parts[pid].w = w;
        onChange();
        return;
      }
      if (t.hasAttribute("data-ptf")) {
        var pid2 = t.getAttribute("data-ptf");
        var fv = parseMoney(t.value);
        if (!it.parts[pid2]) it.parts[pid2] = { on: true, w: 1, f: fv };
        it.parts[pid2].f = fv;
        onChange();
        return;
      }
    });

    el["items-list"].addEventListener("change", function (e) {
      if (state.readOnly) return;
      var t = e.target;
      var card = t.closest ? t.closest(".it") : null;
      if (!card) return;
      var idx = Number(card.getAttribute("data-item"));
      var it = state.items[idx];
      if (!it) return;
      if (t.hasAttribute("data-pt")) {
        var pid = t.getAttribute("data-pt");
        if (t.checked) {
          var cur = it.parts[pid];
          if (it.mode === "even") it.parts[pid] = { on: true, w: 1, f: 0 };
          else if (it.mode === "weight") it.parts[pid] = { on: true, w: cur && (Number(cur.w) || 0) > 0 ? cur.w : 1, f: 0 };
          else it.parts[pid] = { on: true, w: cur && (Number(cur.w) || 0) > 0 ? cur.w : 1, f: cur ? cur.f : 0 };
        } else {
          if (it.parts[pid]) it.parts[pid].on = false;
          else it.parts[pid] = { on: false, w: it.mode === "fixed" ? 1 : 1, f: 0 };
        }
        var tile = t.closest(".pt");
        if (tile) {
          tile.classList.toggle("is-on", t.checked);
          var num = tile.querySelector(".pt__num");
          if (num) num.disabled = !t.checked;
        }
        onChange();
        return;
      }
      var f = t.getAttribute("data-f");
      if (f === "payer") { it.payer = t.value; onChange(); }
    });

    el["items-list"].addEventListener("click", function (e) {
      if (state.readOnly) return;
      var btn = e.target.closest ? e.target.closest("button") : null;
      if (!btn) return;
      var card = btn.closest(".it");
      if (!card) return;
      var idx = Number(card.getAttribute("data-item"));
      var it = state.items[idx];
      if (!it) return;
      var mode = btn.getAttribute("data-mode");
      if (mode) {
        setItemMode(it, mode);
        renderItems();
        onChange();
        return;
      }
      var act = btn.getAttribute("data-act");
      if (act === "del") {
        state.items.splice(idx, 1);
        renderItems();
        onChange();
        showToast("항목을 삭제했습니다.");
        return;
      }
      if (act === "all") {
        state.people.forEach(function (p) {
          var cur = it.parts[p.id];
          it.parts[p.id] = { on: true, w: cur && (Number(cur.w) || 0) > 0 ? cur.w : 1, f: cur ? cur.f : 0 };
        });
        renderItemPeople(idx);
        onChange();
        return;
      }
      if (act === "none") {
        state.people.forEach(function (p) {
          var cur = it.parts[p.id] || { w: 1, f: 0 };
          it.parts[p.id] = { on: false, w: (Number(cur.w) || 0) > 0 ? cur.w : 1, f: cur.f || 0 };
        });
        renderItemPeople(idx);
        onChange();
        return;
      }
      if (act === "split") { doSplit(it, card); }
    });

    el["sel-residual"].addEventListener("change", function () {
      if (state.readOnly) return;
      state.residual = el["sel-residual"].value;
      onChange();
    });

    unitBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.readOnly) return;
        state.unit = Number(b.getAttribute("data-unit"));
        syncSegs();
        onChange();
      });
    });
    rmodeBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.readOnly) return;
        state.roundMode = b.getAttribute("data-rmode");
        syncSegs();
        onChange();
      });
    });

    presetBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.readOnly) return;
        var key = b.getAttribute("data-preset");
        loadPreset(key);
        presetBtns.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        persistNow();
        showToast("예시 " + (key === "p1" ? "① 송년회 6명" : key === "p2" ? "② 가족 여행 4명" : "③ 팀 회식 8명") + "을 불러왔습니다.");
      });
    });

    el["chk-backup"].addEventListener("change", function () {
      state.backup = !!el["chk-backup"].checked;
      saveSettings();
      if (!state.backup) {
        try { localStorage.removeItem(LS_KEY); } catch (e) { /* 무시 */ }
      } else {
        saveLocal();
      }
      showToast(state.backup ? "이 기기에 자동 백업합니다." : "자동 백업을 끄고 이 기기의 저장본을 지웠습니다.");
    });

    el["btn-to-edit"].addEventListener("click", convertToEditable);
    el["btn-restore"].addEventListener("click", function () {
      if (!state.pendingLocal) return;
      var st = deserialize(state.pendingLocal);
      hideRestore();
      if (!st) return;
      applyState(st);
      persistNow();
      showToast("이 브라우저에 저장된 정산표를 불러왔습니다.");
    });
    el["btn-discard"].addEventListener("click", function () {
      hideRestore();
      try { localStorage.removeItem(LS_KEY); } catch (e) { /* 무시 */ }
      showToast("저장된 이전 정산표를 지웠습니다.");
    });

    el["btn-copy-kakao"].addEventListener("click", function () {
      persistNow().then(function () {
        copyWithFlash(el["btn-copy-kakao"], buildKakao(lastRes), "카톡 정산표를 복사했습니다. 단톡방에 붙여넣으세요.");
      });
    });
    el["btn-copy-kakao2"].addEventListener("click", function () {
      persistNow().then(function () {
        copyWithFlash(el["btn-copy-kakao2"], buildKakao(lastRes), "카톡 정산표를 복사했습니다. 단톡방에 붙여넣으세요.");
      });
    });
    el["btn-copy-summary"].addEventListener("click", function () {
      persistNow().then(function () {
        copyWithFlash(el["btn-copy-summary"], buildTransferSummary(lastRes), "송금 목록을 복사했습니다.");
      });
    });
    el["btn-copy-edit"].addEventListener("click", function () {
      persistNow().then(function () {
        copyWithFlash(el["btn-copy-edit"], el["url-edit"].value, "편집 링크(#z=…)를 복사했습니다. 받은 사람도 이어서 고칠 수 있습니다.");
      });
    });
    el["btn-copy-read"].addEventListener("click", function () {
      var done = function () {
        copyWithFlash(el["btn-copy-read"], el["url-read"].value, "읽기 링크(#r=…)를 복사했습니다. 입력 칸이 잠긴 채로 열립니다.");
      };
      if (state.share) done();
      else persistNow().then(done);
    });

    el["btn-dl-csv"].addEventListener("click", function () {
      if (!lastRes) return;
      download(fileStem() + ".csv", buildCSV(lastRes), "text/csv");
      showToast("CSV 파일로 내려받았습니다 (참석자별 정산 · 송금 안내 · 항목별 부담).");
    });
    el["btn-dl-txt"].addEventListener("click", function () {
      if (!lastRes) return;
      download(fileStem() + ".txt", buildTXT(lastRes), "text/plain");
      showToast("텍스트(.txt) 파일로 내려받았습니다.");
    });
    el["btn-reset"].addEventListener("click", resetAll);

    window.addEventListener("hashchange", function () {
      var h = readHash();
      if (!h) return;
      if (state.share && h.share === state.share && h.readOnly === state.readOnly) return;
      decodeShare(h.share).then(function (obj) {
        var st = deserialize(obj);
        if (!st) return;
        state.readOnly = h.readOnly;
        applyState(st);
        state.share = h.share;
        state.urlLen = (baseUrl() + "#" + h.share).length;
        renderShareState();
      }).catch(function () { /* 무시 */ });
    });
  }

  /* ------------------------------------------------------------ 초기화 */
  function init() {
    bindEvents();
    loadSettings();
    var h = readHash();
    if (h) {
      state.readOnly = h.readOnly;
      decodeShare(h.share).then(function (obj) {
        var st = deserialize(obj);
        if (!st) throw new Error("bad");
        state.readOnly = h.readOnly;
        applyState(st);
        state.share = h.share;
        state.urlLen = (baseUrl() + "#" + h.share).length;
        renderShareState();
        hideRestore();
      }).catch(function () {
        state.readOnly = false;
        loadPreset("p1");
        renderShareState();
        clearHash();
        offerLocalBackup();
      });
    } else {
      loadPreset("p1");
      renderShareState();
      offerLocalBackup();
    }
  }

  /* ------------------------------------------------------------ 교차검증용 공개 API */
  function plainToState(pl) {
    var people = (pl.people || []).map(function (nm, i) { return { id: "p" + (i + 1), name: String(nm) }; });
    var items = (pl.items || []).map(function (it, k) {
      var parts = {};
      Object.keys(it.parts || {}).forEach(function (pi) {
        var p = people[Number(pi)];
        if (!p) return;
        var pr = it.parts[pi];
        parts[p.id] = { on: true, w: Number(pr[0]) || 0, f: Math.round(Number(pr[1]) || 0) };
      });
      return {
        id: "i" + (k + 1), round: it.round || "", name: it.name || "", amount: clampAmount(it.amount),
        payer: people[it.payer] ? people[it.payer].id : (people[0] ? people[0].id : ""),
        mode: it.mode || "even", parts: parts
      };
    });
    return {
      title: pl.title || "", date: "", bank: "", acct: "", holder: "",
      people: people, items: items, unit: pl.unit || 10, roundMode: pl.roundMode || "round",
      residual: people[pl.residual || 0] ? people[pl.residual || 0].id : (people[0] ? people[0].id : ""),
      readOnly: false, backup: false, share: null, urlLen: 0
    };
  }
  function resultToPlain(r) {
    return {
      total: r.total, paid: r.paid, burden: r.burden, balance: r.balance, sumRounded: r.sumRounded,
      residual: r.residual, residualTo: r.residualTo, transfers: r.transfers,
      nWarn: r.warnings.length, check1: r.check1, check2: r.check2, checkBal: r.checkBal
    };
  }
  window.__qt36 = {
    compute: function () { return compute(); },
    result: function () { return resultToPlain(compute()); },
    preset: function (k) { loadPreset(k); return resultToPlain(compute()); },
    crosscheck: function (plain) {
      var saved = state;
      var st = plainToState(plain);
      state = st;
      var r = computeFrom(st);
      state = saved;
      return resultToPlain(r);
    },
    state: function () { return state; },
    serialize: serialize,
    deserialize: deserialize,
    kakao: function () { return buildKakao(compute()); },
    csv: function () { return buildCSV(compute()); },
    txt: function () { return buildTXT(compute()); },
    encode: function () {
      return new Promise(function (resolve) {
        var raw = new TextEncoder().encode(JSON.stringify(serialize()));
        encodeRaw(raw).then(function (r) { resolve(r); });
      });
    },
    decode: function (share) { return decodeShare(share); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
