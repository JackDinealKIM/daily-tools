/* 퀵툴즈 35호 — URL 임시 메모장 (100% 브라우저 · 서버·DB 없음)
   저장 형식: JSON { t: 제목, b: 본문, m: 보기모드(edit|preview|split) } → UTF-8
              → CompressionStream('deflate-raw') → Base64url  ⇒  #z=...
              (deflate-raw 미지원 브라우저) UTF-8 → Base64url ⇒  #u=...
   읽기 링크: #r=z=... / #r=u=... (열면 미리보기 우선, '편집으로 전환' 가능)
   입력이 멈추면 200ms 뒤 history.replaceState 로 주소만 바꾼다(히스토리 오염 없음).
   주소의 # 뒤(프래그먼트)는 서버로 전송되지 않는다.
   마크다운 미리보기: HTML을 모두 이스케이프하고 https:// 링크만 연결한다. */
(function () {
  "use strict";

  var LS_KEY = "quicktools.url-notepad.v1";
  var LS_SETTINGS = "quicktools.url-notepad.settings.v1";
  var DEBOUNCE_MS = 200;
  var SAFE_MSG = 2000;       // 메신저·일부 앱 안전 구간
  var SAFE_WEB = 8000;       // 일반 웹 안전 구간
  var GAUGE_MAX = 10000;     // 게이지 100% 기준
  var MAX_TITLE = 120;
  var MAX_JSON_BYTES = 100 * 1024; // JSON 100KB 초과 시 주소에 저장하지 않음

  var el = {};
  [
    "np-title", "np-text", "np-preview", "np-body", "read-banner", "restore-banner",
    "btn-to-edit", "btn-restore", "btn-discard", "chk-backup",
    "st-chars", "st-chars-ns", "st-lines", "st-state",
    "mt-status", "mt-fill", "mt-bar", "mt-raw", "mt-comp", "mt-rate", "mt-url", "mt-note",
    "url-edit", "url-read",
    "btn-copy-edit", "btn-copy-read", "btn-copy-body", "btn-dl-md", "btn-dl-txt", "btn-reset",
    "np-toast"
  ].forEach(function (id) { el[id] = document.getElementById(id); });

  var modeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-mode]"));
  var presetBtns = Array.prototype.slice.call(document.querySelectorAll("[data-preset]"));

  var state = {
    title: "",
    body: "",
    mode: "edit",
    readOnly: false,
    backup: true,
    share: null,      // "z=..." | "u=..." | null
    tooBig: false,
    rawBytes: 0,
    compBytes: 0,
    urlLen: 0,
    encodeSeq: 0,
    encodeTimer: 0,
    toastTimer: 0,
    pendingLocal: null
  };

  /* ------------------------------------------------------------ 유틸 */
  function baseUrl() {
    if (location.origin && location.origin !== "null") return location.origin + location.pathname;
    return location.href.split("#")[0].split("?")[0];
  }
  function fmtNum(n) {
    return Number(n || 0).toLocaleString("ko-KR");
  }
  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function showToast(msg) {
    el["np-toast"].textContent = msg;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el["np-toast"].textContent = ""; }, 4200);
  }
  function flash(btn, label) {
    if (!btn.getAttribute("data-label")) btn.setAttribute("data-label", btn.textContent);
    btn.textContent = label;
    clearTimeout(btn._flashT);
    btn._flashT = setTimeout(function () {
      btn.textContent = btn.getAttribute("data-label");
    }, 1600);
  }

  /* ------------------------------------------------------------ Base64url */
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

  /* ------------------------------------------------------------ 압축·해제 */
  var DEFLATE_OK = (function () {
    if (typeof CompressionStream !== "function" || typeof DecompressionStream !== "function") return false;
    try { new CompressionStream("deflate-raw"); return true; } catch (e) { return false; }
  })();

  function pipeBytes(bytes, transform) {
    var stream = new Blob([bytes]).stream().pipeThrough(transform);
    return new Response(stream).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }
  function compressRaw(bytes) {
    return pipeBytes(bytes, new CompressionStream("deflate-raw"));
  }
  function decompressRaw(bytes) {
    return pipeBytes(bytes, new DecompressionStream("deflate-raw"));
  }

  /* JSON → UTF-8 → deflate-raw → Base64url  (#z=...)  /  실패·미지원 시 #u=... */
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
          var m = obj.m;
          if (m !== "edit" && m !== "preview" && m !== "split") m = "edit";
          resolve({
            t: typeof obj.t === "string" ? obj.t.slice(0, MAX_TITLE) : "",
            b: typeof obj.b === "string" ? obj.b : "",
            m: m,
            rawBytes: kind === "z" ? raw.length : comp.length,
            compBytes: comp.length
          });
        }).catch(reject);
      } catch (e) {
        reject(e);
      }
    });
  }

  function readHash() {
    var h = location.hash ? location.hash.slice(1) : "";
    if (!h) return null;
    if (h.slice(0, 2) === "r=") return { readOnly: true, share: h.slice(2) };
    return { readOnly: false, share: h };
  }

  /* ------------------------------------------------------------ 마크다운 (안전) */
  function safeHttpsUrl(u) {
    if (!/^https:\/\/[^\s"'<>`]+$/i.test(u)) return null;
    return u;
  }

  function mdEmph(s) {
    var hold = [];
    function keep(html) { hold.push(html); return "\u0001" + (hold.length - 1) + "\u0001"; }
    s = s.replace(/\*\*([^\n]+?)\*\*/g, function (m, inner) { return keep("<strong>" + inner + "</strong>"); });
    s = s.replace(/__([^\n_]+?)__/g, function (m, inner) { return keep("<strong>" + inner + "</strong>"); });
    s = s.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, function (m, pre, inner) { return pre + keep("<em>" + inner + "</em>"); });
    s = s.replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, function (m, pre, inner) { return pre + keep("<em>" + inner + "</em>"); });
    s = s.replace(/\u0001(\d+)\u0001/g, function (m, i) { return hold[Number(i)] || ""; });
    return s;
  }

  function mdInline(escaped) {
    var stash = [];
    function put(html) { stash.push(html); return "\u0000" + (stash.length - 1) + "\u0000"; }
    var s = escaped;

    // 1) 인라인 코드
    s = s.replace(/`([^`\n]+)`/g, function (m, c) { return put("<code>" + c + "</code>"); });

    // 2) [이름](https://...) 링크 — https만 허용
    s = s.replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, function (m, label, url) {
      var u = safeHttpsUrl(url);
      if (!u) return m;
      return put('<a href="' + u + '" target="_blank" rel="noopener noreferrer nofollow">' + mdEmph(label) + "</a>");
    });

    // 3) 맨 주소 https://... 도 링크로
    s = s.replace(/(^|[\s(])(https:\/\/[^\s<>()"']+)/g, function (m, pre, url) {
      var u = safeHttpsUrl(url);
      if (!u) return m;
      var trimmed = u.replace(/[.,;:!?]+$/, "");
      var tail = u.slice(trimmed.length);
      return pre + put('<a href="' + trimmed + '" target="_blank" rel="noopener noreferrer nofollow">' + trimmed + "</a>") + tail;
    });

    // 4) 굵게·기울임
    s = mdEmph(s);

    // 5) 임시 보관 복원
    s = s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return stash[Number(i)] || ""; });
    return s;
  }

  function mdBlocks(lines) {
    var out = [];
    var i = 0;
    var para = [];
    function flushPara() {
      if (!para.length) return;
      out.push("<p>" + para.map(function (l) { return mdInline(escHtml(l)); }).join("<br>") + "</p>");
      para = [];
    }
    function restInline(extra) {
      return extra.map(function (x) { return mdInline(escHtml(x)); }).join("<br>");
    }

    while (i < lines.length) {
      var line = lines[i];

      // 코드 블록 ```
      if (/^\s{0,3}```/.test(line)) {
        flushPara();
        var buf = [];
        i++;
        while (i < lines.length && !/^\s{0,3}```/.test(lines[i])) { buf.push(lines[i]); i++; }
        if (i < lines.length) i++;
        out.push('<pre class="md-code"><code>' + escHtml(buf.join("\n")) + "</code></pre>");
        continue;
      }

      // 제목 # ~ ###  (# → h2, ## → h3, ### → h4)
      var hm = line.match(/^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/);
      if (hm) {
        flushPara();
        var lv = hm[1].length + 1;
        out.push("<h" + lv + ">" + mdInline(escHtml(hm[2])) + "</h" + lv + ">");
        i++;
        continue;
      }

      // 구분선 --- / *** / ___
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
        flushPara();
        out.push("<hr>");
        i++;
        continue;
      }

      // 인용 >
      if (/^\s{0,3}>\s?/.test(line)) {
        flushPara();
        var q = [];
        while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
          q.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
          i++;
        }
        out.push("<blockquote>" + mdBlocks(q) + "</blockquote>");
        continue;
      }

      // 목록 (- * + / 1. / 체크박스 - [ ] - [x])
      if (/^\s{0,3}(?:[-*+]\s+|\d+\.\s+)/.test(line)) {
        flushPara();
        var ordered = /^\s{0,3}\d+\.\s+/.test(line);
        var startNo = ordered ? parseInt(line.match(/^\s{0,3}(\d+)\./)[1], 10) : 1;
        var items = [];
        var hasTask = false;
        while (i < lines.length) {
          var l = lines[i];
          var mOrd = l.match(/^\s{0,3}(\d+)\.\s+(.*)$/);
          var mUn = l.match(/^\s{0,3}[-*+]\s+(.*)$/);
          if (ordered && mOrd) { items.push({ text: mOrd[2], extra: [] }); i++; continue; }
          if (!ordered && mUn) { items.push({ text: mUn[1], extra: [] }); i++; continue; }
          // 이어지는 줄(들여쓰기·일반 줄)은 앞 항목에 붙임
          if (items.length && l.trim() !== "" &&
              !/^\s{0,3}(?:#{1,3}\s|>\s?|```|[-*+]\s+|\d+\.\s+)/.test(l)) {
            items[items.length - 1].extra.push(l.trim());
            i++;
            continue;
          }
          break;
        }
        var lis = items.map(function (it) {
          var extraHtml = it.extra.length ? "<br>" + restInline(it.extra) : "";
          var task = it.text.match(/^\[([ xX])\]\s+(.*)$/);
          if (task) {
            hasTask = true;
            var done = task[1].toLowerCase() === "x";
            return '<li class="md-task' + (done ? " is-done" : "") + '">' +
              '<span class="md-box" aria-hidden="true">' + (done ? "✓" : "") + "</span>" +
              "<span>" + mdInline(escHtml(task[2])) + extraHtml + "</span></li>";
          }
          return "<li>" + mdInline(escHtml(it.text)) + extraHtml + "</li>";
        });
        var tag = ordered ? "ol" : "ul";
        var startAttr = (ordered && startNo !== 1) ? ' start="' + startNo + '"' : "";
        var cls = "md-list" + (hasTask ? " md-list--tasks" : "");
        out.push("<" + tag + ' class="' + cls + '"' + startAttr + ">" + lis.join("") + "</" + tag + ">");
        continue;
      }

      // 빈 줄
      if (line.trim() === "") { flushPara(); i++; continue; }

      // 일반 문단
      para.push(line);
      i++;
    }
    flushPara();
    return out.join("\n");
  }

  function renderMarkdown(src) {
    var text = String(src == null ? "" : src).replace(/\r\n?/g, "\n");
    if (!text.trim()) {
      return '<p class="md-empty">미리보기에 보여 줄 내용이 없습니다. 본문을 쓰면 여기에 마크다운으로 그려집니다.</p>';
    }
    return mdBlocks(text.split("\n"));
  }

  function renderPreview() {
    var html = "";
    if (state.title) html += '<div class="np-preview__title">' + escHtml(state.title) + "</div>";
    html += renderMarkdown(state.body);
    el["np-preview"].innerHTML = html;
  }

  /* ------------------------------------------------------------ 상태 표시 */
  function updateStats() {
    var b = state.body;
    var chars = Array.from(b).length;
    var noSpace = Array.from(b.replace(/\s/g, "")).length;
    var lines = b.length === 0 ? 0 : b.replace(/\r\n?/g, "\n").split("\n").length;
    el["st-chars"].textContent = fmtNum(chars);
    el["st-chars-ns"].textContent = fmtNum(noSpace);
    el["st-lines"].textContent = fmtNum(lines);
  }

  function setStateText(t) {
    el["st-state"].textContent = t;
  }

  function updateStateText() {
    if (state.tooBig) { setStateText("본문이 커서 주소에 저장하지 않음"); return; }
    if (state.readOnly) { setStateText("읽기 전용 링크 · 주소 고정"); return; }
    if (!state.share) { setStateText("주소 비어 있음"); return; }
    var kind = state.share.charAt(0);
    setStateText(kind === "z"
      ? "주소에 저장됨 · #z= deflate-raw + Base64url"
      : "주소에 저장됨 · #u= Base64url (압축 미지원)");
  }

  function syncModeButtons() {
    modeBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-mode") === state.mode ? "true" : "false");
    });
  }
  function applyView() {
    el["np-body"].setAttribute("data-view", state.mode);
  }

  function updateLinks() {
    var base = baseUrl();
    if (state.share) {
      el["url-edit"].value = base + "#" + state.share;
      el["url-read"].value = base + "#r=" + state.share;
    } else {
      el["url-edit"].value = base;
      el["url-read"].value = base;
    }
  }

  function renderMeter() {
    var raw = state.rawBytes || 0;
    var comp = state.compBytes || 0;
    var urlLen = state.share ? state.urlLen : 0;
    var rate = raw > 0 ? Math.round((1 - comp / raw) * 100) : null;

    el["mt-raw"].textContent = fmtNum(raw);
    el["mt-comp"].textContent = fmtNum(comp);
    el["mt-rate"].textContent = rate === null ? "—" : fmtNum(rate);
    el["mt-url"].textContent = fmtNum(urlLen);

    var zone = "none";
    if (state.tooBig) zone = "over";
    else if (state.share) zone = urlLen <= SAFE_MSG ? "safe" : (urlLen <= SAFE_WEB ? "mid" : "over");

    var pct = Math.min(100, urlLen / GAUGE_MAX * 100);
    el["mt-fill"].style.width = pct.toFixed(2) + "%";
    el["mt-bar"].setAttribute("data-zone", zone);

    var status, note;
    if (state.tooBig) {
      status = "저장 안 함 · 100KB 초과";
      note = "본문이 너무 커서(JSON 100KB 초과) 주소에 넣지 않았습니다. 주소는 비웠고, 파일로 내려받아 보관하세요.";
    } else if (zone === "none") {
      status = "빈 메모";
      note = "메모를 입력하면 원본·압축 후 바이트와 전체 URL 길이가 여기에 표시됩니다.";
    } else if (zone === "safe") {
      status = "안전 구간 · 2,000자 이하";
      note = "메신저·문자·일부 앱에 붙여도 대체로 그대로 전달되는 길이입니다.";
    } else if (zone === "mid") {
      status = "일반 웹 안전 구간 · 2,000~8,000자";
      note = "브라우저 주소창과 게시글 본문에는 충분하지만, 링크 길이를 줄이는 앱·QR·미리보기에서는 잘릴 수 있습니다.";
    } else {
      status = "주의 · 8,000자 초과";
      note = "일부 앱·브라우저에서 링크가 잘리거나 열리지 않을 수 있습니다. 메모를 나누거나 .md/.txt 파일로 내려받으세요.";
    }
    el["mt-status"].textContent = status;
    el["mt-note"].textContent = note;
  }

  /* ------------------------------------------------------------ 로컬 백업 */
  function loadSettings() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_SETTINGS) || "null");
      if (s && typeof s.backup === "boolean") state.backup = s.backup;
    } catch (e) { /* 무시 */ }
  }
  function saveSettings() {
    try { localStorage.setItem(LS_SETTINGS, JSON.stringify({ backup: state.backup })); } catch (e) { /* 무시 */ }
  }
  function loadLocal() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (s && typeof s === "object") {
        return { t: String(s.t || ""), b: String(s.b || "") };
      }
    } catch (e) { /* 무시 */ }
    return null;
  }
  function saveLocal() {
    if (!state.backup || state.readOnly) return;
    try {
      if (!state.title && !state.body) { localStorage.removeItem(LS_KEY); return; }
      localStorage.setItem(LS_KEY, JSON.stringify({ t: state.title, b: state.body, m: state.mode, ts: Date.now() }));
    } catch (e) { /* 무시 */ }
  }
  function hideRestore() {
    state.pendingLocal = null;
    el["restore-banner"].hidden = true;
  }
  function offerLocalBackup() {
    var saved = loadLocal();
    if (saved && (saved.t || saved.b)) {
      state.pendingLocal = saved;
      el["restore-banner"].hidden = false;
    } else {
      hideRestore();
    }
  }

  /* ------------------------------------------------------------ 주소 저장 */
  function schedulePersist() {
    if (state.readOnly) return;
    setStateText("저장 중…");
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
    var title = state.title, body = state.body, mode = state.mode;

    // 빈 메모 → 주소 비움
    if (!title && !body) {
      state.share = null;
      state.tooBig = false;
      state.rawBytes = 0; state.compBytes = 0; state.urlLen = 0;
      clearHash();
      updateLinks(); renderMeter(); updateStateText(); saveLocal();
      return Promise.resolve();
    }

    var raw = new TextEncoder().encode(JSON.stringify({ t: title, b: body, m: mode }));

    if (raw.length > MAX_JSON_BYTES) {
      if (seq !== state.encodeSeq) return Promise.resolve();
      state.share = null;
      state.tooBig = true;
      state.rawBytes = raw.length; state.compBytes = raw.length; state.urlLen = 0;
      clearHash();
      updateLinks(); renderMeter(); updateStateText(); saveLocal();
      showToast("본문이 100KB를 넘어 주소에 저장하지 않았습니다. .md 또는 .txt로 내려받아 보관하세요.");
      return Promise.resolve();
    }

    return encodeRaw(raw).then(function (res) {
      if (seq !== state.encodeSeq) return;
      state.tooBig = false;
      state.share = res.share;
      state.rawBytes = res.rawBytes;
      state.compBytes = res.compBytes;
      var url = baseUrl() + "#" + res.share;
      state.urlLen = url.length;
      try {
        history.replaceState(null, "", "#" + res.share);
      } catch (e) {
        setStateText("주소창에 저장하지 못했습니다(길이 초과)");
      }
      updateLinks(); renderMeter(); updateStateText(); saveLocal();
    }, function () {
      if (seq !== state.encodeSeq) return;
      setStateText("주소 저장 실패");
    });
  }

  /* ------------------------------------------------------------ 보기 전환 */
  function chooseMode(mode) {
    if (state.readOnly) {
      if (mode === "preview") { state.mode = "preview"; syncModeButtons(); applyView(); return; }
      convertToEditable(mode === "split" ? "split" : "edit");
      return;
    }
    state.mode = mode;
    syncModeButtons(); applyView(); renderPreview();
    schedulePersist();
  }

  function convertToEditable(targetMode) {
    state.readOnly = false;
    el["read-banner"].hidden = true;
    el["np-title"].readOnly = false;
    state.mode = targetMode === "split" ? "split" : "edit";
    syncModeButtons(); applyView(); renderPreview();
    persistNow();
    showToast("편집 모드로 전환했습니다. 주소가 편집 링크(#z=…)로 바뀝니다.");
  }

  /* ------------------------------------------------------------ 복사·다운로드·초기화 */
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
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
  function copyShare(kind, btn) {
    if (state.tooBig) {
      showToast("본문이 100KB를 넘어 주소로 공유할 수 없습니다. .md/.txt로 내려받아 주세요.");
      return;
    }
    var base = baseUrl();
    var url = state.share ? (base + (kind === "read" ? "#r=" : "#") + state.share) : base;
    copyText(url).then(function (ok) {
      if (ok) {
        flash(btn, "복사됨 ✓");
        showToast(kind === "read"
          ? "읽기 링크(#r=…)를 복사했습니다. 열면 미리보기로 먼저 보입니다."
          : "편집 링크(#z=…)를 복사했습니다. 받은 사람도 이어서 고칠 수 있습니다.");
      } else {
        showToast("복사가 막혔습니다. 주소 칸을 눌러 전체를 선택한 뒤 복사해 주세요.");
      }
    });
  }

  function todayStamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function fileStem() {
    var t = state.title.replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().replace(/\s+/g, "-");
    if (t.length > 40) t = t.slice(0, 40);
    return t || ("임시메모-" + todayStamp());
  }
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }
  function downloadMemo(ext) {
    if (!state.title && !state.body) { showToast("내려받을 메모가 없습니다."); return; }
    var head = "";
    if (state.title) head = ext === "md" ? "# " + state.title + "\n\n" : state.title + "\n\n";
    var text = head + state.body + (state.body && !/\n$/.test(state.body) ? "\n" : "");
    download(fileStem() + "." + ext, text, ext === "md" ? "text/markdown" : "text/plain");
    showToast("." + ext + " 파일로 내려받았습니다.");
  }

  function resetMemo() {
    if ((state.title || state.body) &&
        !window.confirm("메모를 비우고 새로 시작합니다.\n주소에 저장된 내용과 이 기기의 자동 백업도 지워집니다.\n\n계속할까요?")) {
      return;
    }
    state.title = ""; state.body = "";
    state.share = null; state.tooBig = false;
    state.rawBytes = 0; state.compBytes = 0; state.urlLen = 0;
    state.readOnly = false; state.mode = "edit";
    el["np-title"].value = ""; el["np-text"].value = "";
    el["np-title"].readOnly = false;
    el["read-banner"].hidden = true;
    hideRestore();
    syncModeButtons(); applyView(); renderPreview(); updateStats();
    clearHash();
    updateLinks(); renderMeter(); updateStateText(); saveLocal();
    clearTimeout(state.encodeTimer);
    state.encodeSeq++;
    showToast("새 메모를 시작합니다. 주소와 자동 백업을 비웠습니다.");
  }

  /* ------------------------------------------------------------ 예시 프리셋 */
  var PRESETS = {
    meeting: {
      t: "12월 22일 주간 회의",
      b: [
        "# 주간 회의 — 12월 22일 (화)",
        "",
        "참석: 나, 디자인, 개발",
        "",
        "## 결정한 것",
        "- 랜딩 페이지 첫 화면 문구는 **짧게** 두 줄로 간다",
        "- 새 도구는 매주 화요일까지 검수하고 목요일에 올린다",
        "",
        "## 할 일",
        "- [x] 회의록 공유 링크 만들기",
        "- [ ] 가격표 수정안 받아서 비교하기",
        "- [ ] 다음 주 일정 확정하기",
        "- [ ] 블로그 예약 발행 점검",
        "",
        "> 다음 회의: 12월 29일 (화) 오전 10시",
        "",
        "참고 링크: https://quicktool.kr/"
      ].join("\n")
    },
    cheatsheet: {
      t: "마크다운 치트시트",
      b: [
        "# 마크다운 치트시트",
        "",
        "이 메모장의 미리보기가 지원하는 문법만 모았습니다.",
        "",
        "## 글자 모양",
        "- **굵게**는 별표 두 개, *기울임*은 별표 하나",
        "- `인라인 코드`는 백틱 하나로 감싸고",
        "- ~~취소선~~은 지원하지 않습니다",
        "",
        "## 목록과 체크박스",
        "- 순서 없는 목록은 `-` 또는 `*`",
        "- [ ] 아직 안 한 일",
        "- [x] 이미 한 일",
        "",
        "1. 순서 있는 목록은 숫자와 점",
        "2. 두 번째 항목",
        "",
        "## 인용과 코드",
        "> 인용은 줄 앞에 `>`를 붙입니다.",
        "",
        "```",
        "코드 블록은 백틱 세 개로 엽니다",
        "줄바꿈과 들여쓰기가 그대로 보입니다",
        "```",
        "",
        "## 링크",
        "- [퀵툴즈](https://quicktool.kr/) — https 링크만 연결됩니다",
        "- http:// 로 시작하는 주소와 javascript: 링크는 글자 그대로 남습니다"
      ].join("\n")
    },
    shopping: {
      t: "금요일 장보기",
      b: [
        "# 금요일 장보기 목록",
        "",
        "## 마트",
        "- [ ] 우유 2개",
        "- [ ] 계란 한 판",
        "- [ ] 바나나",
        "- [ ] 김치",
        "- [x] 라면 (이미 삼)",
        "",
        "## 약국",
        "- [ ] 밴드",
        "- [ ] 종합 감기약",
        "",
        "메모: 마트에서 살 것은 **2층**에서 한 번에 계산"
      ].join("\n")
    }
  };

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    if ((state.title || state.body) &&
        !(state.title === p.t && state.body === p.b) &&
        !window.confirm("지금 쓰고 있는 내용을 예시로 바꿉니다.\n주소와 자동 백업도 예시 내용으로 바뀝니다.\n\n계속할까요?")) {
      return;
    }
    state.readOnly = false;
    el["read-banner"].hidden = true;
    el["np-title"].readOnly = false;
    state.title = p.t; state.body = p.b;
    el["np-title"].value = p.t; el["np-text"].value = p.b;
    hideRestore();
    state.mode = "edit";
    syncModeButtons(); applyView();
    renderPreview(); updateStats();
    persistNow();
    showToast("예시 「" + p.t + "」를 불러왔습니다. 이제 주소에 저장됩니다.");
  }

  /* ------------------------------------------------------------ 초기화 */
  function hydrateFromHash(h) {
    return decodeShare(h.share).then(function (d) {
      state.title = d.t; state.body = d.b;
      state.readOnly = !!h.readOnly;
      state.mode = state.readOnly ? "preview" : d.m;
      state.share = h.share;
      state.tooBig = false;
      state.rawBytes = d.rawBytes;
      state.compBytes = d.compBytes;
      state.urlLen = baseUrl().length + (state.readOnly ? 3 : 1) + h.share.length;

      el["np-title"].value = state.title;
      el["np-text"].value = state.body;
      el["np-title"].readOnly = state.readOnly;
      el["read-banner"].hidden = !state.readOnly;
      hideRestore();
      syncModeButtons(); applyView();
      renderPreview(); updateStats();
      updateLinks(); renderMeter(); updateStateText();
      if (state.readOnly) {
        showToast("읽기 전용 링크로 열었습니다. 고치려면 ‘편집으로 전환’을 누르세요.");
      }
    }, function () {
      clearHash();
      offerLocalBackup();
      updateLinks(); renderMeter(); renderPreview(); updateStats(); updateStateText();
      showToast("주소에 담긴 메모를 읽지 못했습니다. 링크가 잘렸거나 지원하지 않는 형식입니다.");
    });
  }

  function init() {
    loadSettings();
    el["chk-backup"].checked = state.backup;
    updateLinks();
    renderPreview();
    updateStats();
    renderMeter();

    var h = readHash();
    if (h && h.share) {
      hydrateFromHash(h);
    } else {
      offerLocalBackup();
      updateStateText();
    }
  }

  /* ------------------------------------------------------------ 이벤트 */
  el["np-title"].addEventListener("input", function () {
    var v = el["np-title"].value;
    if (v.length > MAX_TITLE) { v = v.slice(0, MAX_TITLE); el["np-title"].value = v; }
    state.title = v;
    renderPreview();
    schedulePersist();
  });

  el["np-text"].addEventListener("input", function () {
    state.body = el["np-text"].value;
    updateStats();
    renderPreview();
    schedulePersist();
  });

  modeBtns.forEach(function (b) {
    b.addEventListener("click", function () { chooseMode(b.getAttribute("data-mode")); });
  });
  presetBtns.forEach(function (b) {
    b.addEventListener("click", function () { applyPreset(b.getAttribute("data-preset")); });
  });

  el["btn-to-edit"].addEventListener("click", function () { convertToEditable("edit"); });

  el["chk-backup"].addEventListener("change", function () {
    state.backup = el["chk-backup"].checked;
    saveSettings();
    if (state.backup) {
      saveLocal();
      showToast("자동 백업을 켰습니다. 이 브라우저에만 저장됩니다.");
    } else {
      try { localStorage.removeItem(LS_KEY); } catch (e) { /* 무시 */ }
      showToast("자동 백업을 껐습니다. 이 브라우저에 저장돼 있던 백업도 지웠습니다.");
    }
  });

  el["btn-restore"].addEventListener("click", function () {
    var saved = state.pendingLocal;
    if (!saved) { hideRestore(); return; }
    state.title = String(saved.t || "").slice(0, MAX_TITLE);
    state.body = String(saved.b || "");
    el["np-title"].value = state.title;
    el["np-text"].value = state.body;
    hideRestore();
    renderPreview(); updateStats();
    persistNow();
    showToast("이전 임시메모를 불러왔습니다. 이제 주소에도 저장됩니다.");
  });

  el["btn-discard"].addEventListener("click", function () {
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* 무시 */ }
    hideRestore();
    showToast("저장된 이전 임시메모를 지웠습니다.");
  });

  el["btn-copy-edit"].addEventListener("click", function () { copyShare("edit", el["btn-copy-edit"]); });
  el["btn-copy-read"].addEventListener("click", function () { copyShare("read", el["btn-copy-read"]); });

  el["btn-copy-body"].addEventListener("click", function () {
    if (!state.body) { showToast("복사할 본문이 없습니다."); return; }
    copyText(state.body).then(function (ok) {
      if (ok) { flash(el["btn-copy-body"], "복사됨 ✓"); showToast("본문을 복사했습니다."); }
      else showToast("복사가 막혔습니다. 본문을 직접 선택해 복사해 주세요.");
    });
  });

  el["btn-dl-md"].addEventListener("click", function () { downloadMemo("md"); });
  el["btn-dl-txt"].addEventListener("click", function () { downloadMemo("txt"); });
  el["btn-reset"].addEventListener("click", resetMemo);

  // 주소 칸을 누르면 전체 선택
  [el["url-edit"], el["url-read"]].forEach(function (inp) {
    inp.addEventListener("focus", function () { inp.select(); });
  });

  // 주소만 바꿔 들어온 경우(주소창에서 해시를 고쳐 Enter, 같은 문서 안 링크 클릭) → 다시 복원
  // (우리 쪽 저장은 history.replaceState라 hashchange 이벤트가 나지 않는다)
  window.addEventListener("hashchange", function () {
    var h = readHash();
    if (!h || !h.share) return;
    if (h.share === state.share && h.readOnly === state.readOnly) return;
    clearTimeout(state.encodeTimer);
    state.encodeSeq++;
    hydrateFromHash(h);
  });

  init();
})();
