/* PDF 개인정보 가리기 · 워터마크 · 쪽 번호 — 100% 브라우저 로컬 처리 (업로드 없음)
   pdf.js: PDF 읽기·렌더·텍스트 위치 탐색 / pdf-lib: 새 PDF 만들기·오버레이 */
(function () {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var PDFLib = window.PDFLib;
  var pdfjsLib = window.pdfjsLib;
  if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = "../assets/vendor/pdf.worker.min.js";
  }

  /* ------------------------------------------------------------------ DOM */
  var elDrop = $("#drop"), elFile = $("#file-input"), elDemo = $("#demo-btn"), elNotice = $("#notice");
  var elWork = $("#work"), elFileName = $("#file-name"), elFileMeta = $("#file-meta"), elScanState = $("#scan-state");
  var elReset = $("#reset-btn");
  var elPageCanvas = $("#page-canvas"), elMaskCanvas = $("#mask-canvas"), elCanvasWrap = $("#pj-canvas-wrap");
  var elPrev = $("#prev-page"), elNext = $("#next-page"), elPageCur = $("#page-cur"), elPageTotal = $("#page-total");
  var elThumbs = $("#thumb-list");
  var elCandList = $("#cand-list"), elManualList = $("#manual-list"), elClearMasks = $("#clear-masks");
  var elMaskOn = $("#mask-on"), elAutoOn = $("#auto-on"), elRrn = $("#rrn-mode");
  var elSegKind = $("#seg-kind"), elSegScope = $("#seg-scope"), elSegFlatten = $("#seg-flatten"), elSegDpi = $("#seg-dpi");
  var elDpiField = $("#dpi-field"), elFlattenNote = $("#flatten-note");
  var elWmOn = $("#wm-on"), elWmText = $("#wm-text"), elWmDate = $("#wm-date"), elWmPresets = $("#wm-presets");
  var elSegWmLayout = $("#seg-wm-layout"), elSegWmScope = $("#seg-wm-scope");
  var elWmOpacity = $("#wm-opacity"), elWmSize = $("#wm-size"), elWmAngle = $("#wm-angle"), elWmHue = $("#wm-hue");
  var elPnOn = $("#pn-on"), elSegPnPos = $("#seg-pn-pos"), elPnFmt = $("#pn-fmt"), elPnStart = $("#pn-start"),
      elPnSize = $("#pn-size"), elPnSkip = $("#pn-skip");
  var elSave = $("#save-btn"), elResult = $("#result"), elResultName = $("#result-name"),
      elResultStats = $("#result-stats"), elDlAgain = $("#dl-again");
  var elWmBody = $("#wm-body"), elPnBody = $("#pn-body"), elMaskBody = $("#mask-body");

  /* ---------------------------------------------------------------- state */
  var S = {
    bytes: null, name: "", size: 0, pdfjs: null,
    pages: [], cur: 0,
    maskOn: true, autoOn: true, rrn: "tail", kind: "black", scope: "page",
    flatten: "raster", dpi: 150,
    wm: { on: false, text: "본인 확인용", addDate: true, layout: "diag", opacity: 18, size: 30, angle: 30, hue: 220, scope: "all" },
    pn: { on: false, pos: "bc", fmt: "n/N", start: 1, size: 10, skip: false }
  };
  var loadToken = 0;
  var previewSeq = 0;
  var seq = 0;
  var drag = null;
  var dlUrl = null;

  /* -------------------------------------------------------------- helpers */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1) + "MB";
    if (b >= 1024) return Math.round(b / 1024) + "KB";
    return b + "B";
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function notice(msg, warn) {
    if (!msg) { elNotice.hidden = true; elNotice.innerHTML = ""; return; }
    elNotice.hidden = false;
    elNotice.className = "notice" + (warn ? " static-note--warn" : "");
    elNotice.innerHTML = "<span>" + msg + "</span>";
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || "처리 중…"; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }
  function fontsReady() {
    if (document.fonts && document.fonts.load) {
      return Promise.all([
        document.fonts.load("500 24px Pretendard"),
        document.fonts.load("700 30px Pretendard"),
        document.fonts.load("800 24px Pretendard")
      ]).catch(function () {});
    }
    return Promise.resolve();
  }
  function canvasBytes(c, type, q) {
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (!b) { reject(new Error("이미지를 만들지 못했습니다")); return; }
        b.arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); });
      }, type, q);
    });
  }

  /* ================================================================= LOAD */
  async function handleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      notice("PDF 파일만 열 수 있습니다. (" + esc(file.name) + ")", true);
      return;
    }
    try {
      var buf = await file.arrayBuffer();
      await openPdf(new Uint8Array(buf), file.name, file.size);
    } catch (e) {
      notice("파일을 읽지 못했습니다: " + esc(String((e && e.message) || e)), true);
    }
  }

  async function openPdf(bytes, name, size) {
    var token = ++loadToken;
    if (!pdfjsLib || !PDFLib) {
      notice("PDF 라이브러리를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.", true);
      return;
    }
    clearWork();
    S.bytes = bytes; S.name = name; S.size = size;
    var pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      if (token !== loadToken) return;
    } catch (e) {
      var msg = String((e && e.name) + " " + (e && e.message) || e);
      if (/password/i.test(msg)) {
        notice("비밀번호로 암호화된 PDF는 열 수 없습니다. 잠금을 푼 사본을 준비해 다시 올려 주세요.", true);
      } else {
        notice("PDF를 읽지 못했습니다. 손상되었거나 PDF가 아닌 파일일 수 있습니다.", true);
      }
      S.bytes = null;
      return;
    }
    S.pdfjs = pdf;
    var n = pdf.numPages;
    var pages = [];
    for (var i = 0; i < n; i++) {
      var pg = await pdf.getPage(i + 1);
      var vp = pg.getViewport({ scale: 1 });
      pages.push({
        no: i + 1, vw: vp.width, vh: vp.height, vp1: vp, rot: pg.rotate || 0,
        cands: [], masks: [], sel: true, scanned: false, thumb: null
      });
    }
    if (token !== loadToken) return;
    S.pages = pages;
    S.cur = 0;
    elWork.hidden = false;
    elDrop.hidden = true;
    elDemo.parentNode.hidden = true;
    elFileName.textContent = name;
    elFileMeta.textContent = n + "쪽 · " + fmtSize(size);
    elPageTotal.textContent = String(n);
    elPageCur.textContent = "1";
    elScanState.textContent = "여는 중…";
    elScanState.classList.remove("pj-status-bad");
    elResult.hidden = true;
    elCandList.innerHTML = "";
    elManualList.innerHTML = "";
    notice("");
    buildThumbs();
    updateThumbBadges();
    renderLists();
    await renderPreview(0);
    if (token !== loadToken) return;
    await analyzeAll(token);
  }

  function clearWork() {
    previewSeq++;
    S.pdfjs = null;
    S.pages = [];
    S.cur = 0;
    elThumbs.innerHTML = "";
    elCandList.innerHTML = "";
    elManualList.innerHTML = "";
    elResult.hidden = true;
    elScanState.textContent = "";
    elWork.hidden = true;
    elDrop.hidden = false;
    elDemo.parentNode.hidden = false;
    elFileName.textContent = "—";
    elFileMeta.textContent = "—";
    drag = null;
  }

  /* ============================================================ THUMBNAILS */
  function buildThumbs() {
    elThumbs.innerHTML = "";
    S.pages.forEach(function (p, i) {
      var li = document.createElement("li");
      li.className = "pj-thumb";
      li.setAttribute("data-i", String(i));
      if (i === S.cur) li.setAttribute("aria-current", "true");

      var c = document.createElement("canvas");
      c.width = 60; c.height = 84;
      p.thumb = c;

      var cb = document.createElement("input");
      cb.type = "checkbox"; cb.className = "pj-thumb__cb"; cb.checked = p.sel;
      cb.setAttribute("aria-label", (i + 1) + "쪽 워터마크 포함");
      cb.addEventListener("click", function (ev) {
        ev.stopPropagation();
        p.sel = cb.checked;
        drawOverlay();
      });

      var no = document.createElement("span");
      no.className = "pj-thumb__no";
      no.textContent = (i + 1) + "쪽";

      li.appendChild(c);
      li.appendChild(cb);
      li.appendChild(no);
      li.addEventListener("click", function () { gotoPage(i); });
      elThumbs.appendChild(li);
    });
    var token = loadToken;
    renderThumbs(token);
  }

  async function renderThumbs(token) {
    for (var i = 0; i < S.pages.length; i++) {
      if (token !== loadToken) return;
      var p = S.pages[i];
      try {
        var pg = await S.pdfjs.getPage(i + 1);
        var scale = 92 / p.vw;
        var vp = pg.getViewport({ scale: scale });
        var c = p.thumb;
        if (!c || !c.isConnected) continue;
        c.width = Math.max(1, Math.round(vp.width));
        c.height = Math.max(1, Math.round(vp.height));
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      } catch (e) { /* skip */ }
    }
  }

  function updateThumbBadges() {
    $$(".pj-thumb", elThumbs).forEach(function (li, i) {
      var p = S.pages[i];
      if (!p) return;
      var b = li.querySelector(".pj-thumb__badge");
      if (!b) { b = document.createElement("span"); b.className = "pj-thumb__badge"; li.appendChild(b); }
      var n = (S.maskOn && S.autoOn) ? p.cands.filter(function (c) { return c.included; }).length : 0;
      if (p.scanned && p.cands.length && n > 0) { b.textContent = String(n); b.hidden = false; }
      else b.hidden = true;
    });
  }

  /* ================================================================ PREVIEW */
  function gotoPage(i) {
    if (!S.pages[i] || i === S.cur) return;
    S.cur = i;
    elPageCur.textContent = String(i + 1);
    $$(".pj-thumb", elThumbs).forEach(function (li, k) {
      if (k === i) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
    });
    renderLists();
    renderPreview(i);
  }

  async function renderPreview(i) {
    var p = S.pages[i];
    if (!p || !S.pdfjs) return;
    var my = ++previewSeq;
    var cssW = Math.max(240, Math.min(elCanvasWrap.clientWidth || 640, 660));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var scale = Math.round(cssW * dpr) / p.vw;
    var w = Math.max(1, Math.round(p.vw * scale)), h = Math.max(1, Math.round(p.vh * scale));
    var off = document.createElement("canvas");
    off.width = w; off.height = h;
    var octx = off.getContext("2d");
    octx.fillStyle = "#FFFFFF"; octx.fillRect(0, 0, w, h);
    try {
      var pg = await S.pdfjs.getPage(i + 1);
      if (my !== previewSeq) return;
      var vp = pg.getViewport({ scale: scale });
      await pg.render({ canvasContext: octx, viewport: vp }).promise;
    } catch (e) { return; }
    if (my !== previewSeq) return;
    elPageCanvas.width = w; elPageCanvas.height = h;
    elPageCanvas.getContext("2d").drawImage(off, 0, 0);
    elMaskCanvas.width = w; elMaskCanvas.height = h;
    drawOverlay();
  }

  /* ============================================================== OVERLAY */
  function effRect(c) {
    return (c.type === "rrn" && S.rrn === "tail" && c.rectTail) ? c.rectTail : c.rect;
  }

  function pageMasks(p) {
    if (!S.maskOn) return [];
    var out = [];
    if (S.autoOn) p.cands.forEach(function (c) { if (c.included) out.push({ kind: S.kind, rect: effRect(c) }); });
    p.masks.forEach(function (m) { out.push({ kind: m.kind, rect: m.rect }); });
    return out;
  }

  function drawMaskBox(ctx, r, kind, W, H, included, label, auto) {
    var x = r.x * W, y = r.y * H, w = r.w * W, h = r.h * H;
    if (w < 1 || h < 1) return;
    ctx.save();
    if (included) {
      if (kind === "white") ctx.fillStyle = "rgba(255,255,255,.95)";
      else if (kind === "blur") ctx.fillStyle = "rgba(148,163,184,.62)";
      else ctx.fillStyle = "rgba(15,23,42,.90)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = auto ? "#1D4ED8" : "#0F766E";
      ctx.lineWidth = Math.max(1, W / 520);
      ctx.setLineDash([Math.max(3, W / 190), Math.max(2, W / 300)]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      var fs = Math.max(9, Math.min(11.5, W / 68));
      ctx.font = "600 " + fs + "px Pretendard, sans-serif";
      var tw = ctx.measureText(label).width + 8;
      var lx = Math.min(Math.max(0, x), Math.max(0, W - tw));
      var ly = y - fs - 5;
      if (ly < 1) ly = Math.min(H - fs - 4, y + h + 2);
      ctx.fillStyle = auto ? "#1D4ED8" : "#0F766E";
      ctx.fillRect(lx, ly, tw, fs + 4);
      ctx.fillStyle = "#FFFFFF";
      ctx.textBaseline = "top";
      ctx.fillText(label, lx + 4, ly + 2);
    } else {
      ctx.fillStyle = "rgba(148,163,184,.16)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#94A3B8";
      ctx.lineWidth = Math.max(1, W / 600);
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      var fs2 = Math.max(8, Math.min(10.5, W / 80));
      ctx.font = "600 " + fs2 + "px Pretendard, sans-serif";
      ctx.fillStyle = "#64748B";
      ctx.textBaseline = "top";
      ctx.fillText(label + " 제외", Math.min(x, Math.max(0, W - 70)), Math.max(1, y - fs2 - 4));
    }
    ctx.restore();
  }

  function drawOverlay() {
    var p = S.pages[S.cur];
    if (!p) return;
    var cv = elMaskCanvas, ctx = cv.getContext("2d");
    var W = cv.width, H = cv.height;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    if (S.maskOn) {
      if (S.autoOn) {
        p.cands.forEach(function (c) { drawMaskBox(ctx, effRect(c), S.kind, W, H, c.included, c.tag, true); });
      }
      p.masks.forEach(function (m) {
        var lb = m.kind === "blur" ? "흐림" : (m.kind === "white" ? "흰 박스" : "검은 박스");
        drawMaskBox(ctx, m.rect, m.kind, W, H, true, lb, false);
      });
    }
    if (S.wm.on && (S.wm.scope === "all" || p.sel)) drawWatermark(ctx, W, H, W / p.vw);
    if (S.pn.on && !(S.pn.skip && S.cur === 0)) drawPageNumberCanvas(ctx, W, H, W / p.vw, S.cur);

    if (drag && drag.active) {
      var nx = Math.min(drag.x0, drag.x1), ny = Math.min(drag.y0, drag.y1);
      var nw = Math.abs(drag.x1 - drag.x0), nh = Math.abs(drag.y1 - drag.y0);
      ctx.save();
      ctx.fillStyle = "rgba(29,78,216,.18)";
      ctx.strokeStyle = "#1D4ED8";
      ctx.lineWidth = Math.max(1.5, W / 420);
      ctx.setLineDash([Math.max(4, W / 140), Math.max(3, W / 220)]);
      ctx.fillRect(nx * W, ny * H, nw * W, nh * H);
      ctx.strokeRect(nx * W, ny * H, nw * W, nh * H);
      ctx.restore();
    }
  }

  /* ============================================================ WATERMARK */
  function wmDateStr() {
    var d = new Date();
    return d.getFullYear() + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getDate());
  }
  function wmText() {
    var t = (S.wm.text || "").trim();
    if (S.wm.addDate) t = (t ? t + "  ·  " : "") + wmDateStr();
    return t;
  }
  function wmColor() {
    return "hsla(" + S.wm.hue + ", 62%, 38%, 1)";
  }
  function drawWatermark(ctx, W, H, k) {
    var text = wmText();
    if (!text) return;
    k = k || 1;
    var fontPx = Math.max(6, S.wm.size * k);
    var fam = 'Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.save();
    ctx.globalAlpha = Math.max(0.02, Math.min(1, S.wm.opacity / 100));
    ctx.fillStyle = wmColor();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (S.wm.layout === "bottom") {
      ctx.font = "700 " + fontPx + "px " + fam;
      var mw = ctx.measureText(text).width;
      var maxW = W * 0.88;
      if (mw > maxW) { fontPx = fontPx * maxW / mw; ctx.font = "700 " + fontPx + "px " + fam; }
      ctx.fillText(text, W / 2, H - (24 + S.wm.size * 0.55) * k, maxW);
    } else if (S.wm.layout === "diag") {
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-S.wm.angle * Math.PI / 180);
      ctx.font = "700 " + fontPx + "px " + fam;
      ctx.fillText(text, 0, 0, W * 0.84);
    } else {
      ctx.font = "700 " + fontPx + "px " + fam;
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-S.wm.angle * Math.PI / 180);
      var tw = ctx.measureText(text).width;
      var stepX = tw * 1.25 + fontPx;
      var stepY = Math.max(fontPx * 2.6, fontPx * 1.7 + 20);
      var D = Math.hypot(W, H);
      for (var yy = -D; yy <= D; yy += stepY) {
        for (var xx = -D; xx <= D; xx += stepX) ctx.fillText(text, xx, yy);
      }
    }
    ctx.restore();
  }

  /* ============================================================ PAGE NUMBER */
  function pnNum(i) { return (parseInt(S.pn.start, 10) || 0) + i; }
  function pnText(i) {
    var num = pnNum(i);
    var total = (parseInt(S.pn.start, 10) || 0) + S.pages.length - 1;
    switch (S.pn.fmt) {
      case "n": return String(num);
      case "dash": return "- " + num + " -";
      case "en": return "Page " + num + " of " + total;
      default: return num + " / " + total;
    }
  }
  function drawPageNumberCanvas(ctx, W, H, k, i) {
    var text = pnText(i);
    var fpx = Math.max(6, S.pn.size * k);
    var margin = 28 * k;
    var pos = S.pn.pos;
    var h = pos.charAt(1);
    ctx.save();
    ctx.fillStyle = "#0F172A";
    ctx.font = "500 " + fpx + "px Helvetica, Arial, sans-serif";
    ctx.textBaseline = pos.charAt(0) === "t" ? "top" : "bottom";
    ctx.textAlign = h === "l" ? "left" : h === "r" ? "right" : "center";
    var x = h === "l" ? margin : h === "r" ? W - margin : W / 2;
    var y = pos.charAt(0) === "t" ? margin : H - margin;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function drawPageNumberPdf(pg, font, i) {
    var text = pnText(i);
    var size = S.pn.size;
    var pw = pg.getWidth(), ph = pg.getHeight();
    var tw = font.widthOfTextAtSize(text, size);
    var margin = 28;
    var pos = S.pn.pos, h = pos.charAt(1);
    var x = h === "l" ? margin : h === "r" ? pw - margin - tw : (pw - tw) / 2;
    var y = pos.charAt(0) === "t" ? ph - margin - size : margin;
    pg.drawText(text, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(0.06, 0.09, 0.16) });
  }

  /* ============================================================== RASTER */
  function blurRegion(ctx, W, H, x, y, w, h) {
    x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
    w = Math.ceil(w); h = Math.ceil(h);
    if (w < 1 || h < 1) return;
    var rad = Math.max(3, Math.round(Math.min(w, h) * 0.3));
    var pad = rad * 3;
    var sx = Math.max(0, x - pad), sy = Math.max(0, y - pad);
    var ex = Math.min(W, x + w + pad), ey = Math.min(H, y + h + pad);
    var bw = ex - sx, bh = ey - sy;
    if (bw < 1 || bh < 1) return;
    var tmp = document.createElement("canvas");
    tmp.width = Math.round(bw); tmp.height = Math.round(bh);
    var tc = tmp.getContext("2d");
    var src = ctx.canvas;
    if ("filter" in tc) {
      tc.filter = "blur(" + rad + "px)";
      tc.drawImage(src, sx, sy, bw, bh, 0, 0, bw, bh);
      tc.filter = "none";
    } else {
      var f = Math.max(4, rad);
      var tw = Math.max(1, Math.round(bw / f)), th = Math.max(1, Math.round(bh / f));
      var t2 = document.createElement("canvas"); t2.width = tw; t2.height = th;
      t2.getContext("2d").drawImage(src, sx, sy, bw, bh, 0, 0, tw, th);
      tc.imageSmoothingEnabled = true;
      tc.drawImage(t2, 0, 0, tw, th, 0, 0, bw, bh);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(tmp, sx, sy);
    ctx.restore();
  }

  function drawMasksRaster(ctx, W, H, masks) {
    masks.forEach(function (m) {
      var x = m.rect.x * W, y = m.rect.y * H, w = m.rect.w * W, h = m.rect.h * H;
      if (w < 1 || h < 1) return;
      if (m.kind === "white") { ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x, y, w, h); }
      else if (m.kind === "blur") { blurRegion(ctx, W, H, x, y, w, h); }
      else { ctx.fillStyle = "#111827"; ctx.fillRect(x, y, w, h); }
    });
  }

  /* ============================================================== ANALYSIS */
  var PATTERNS = [
    { key: "rrn", tag: "주민번호", re: /\d{6}[-–— ]?\d{7}/g, digit: true, tail: true },
    { key: "card", tag: "카드번호", re: /\d{4}[-– ]?\d{4}[-– ]?\d{4}[-– ]?\d{4}/g, digit: true },
    { key: "mobile", tag: "휴대폰", re: /01[016789][-. ]?\d{3,4}[-. ]?\d{4}/g, digit: true },
    { key: "tel", tag: "전화", re: /0(?:2|[3-6]\d|[7-9]\d)[-. ]?\d{3,4}[-. ]?\d{4}/g, digit: true },
    { key: "email", tag: "이메일", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, digit: false },
    { key: "account", tag: "계좌번호", re: /\d{2,6}[-–]\d{2,6}[-–]\d{2,8}/g, digit: true, skipDate: true }
  ];

  function analyzePage(idx) {
    var p = S.pages[idx];
    if (!p || p.scanned) return Promise.resolve();
    return S.pdfjs.getPage(idx + 1).then(function (page) {
      var vp = page.getViewport({ scale: 1 });
      return page.getTextContent({ normalizeWhitespace: true }).then(function (tc) {
        var items = [];
        tc.items.forEach(function (it) {
          if (!it.str || !it.str.replace(/\s+/g, "")) return;
          var m = pdfjsLib.Util.transform(vp.transform, it.transform);
          var len = Math.hypot(m[0], m[1]);
          var hUp = Math.hypot(m[2], m[3]) || it.height || 10;
          if (!len || !hUp) return;
          var ux = m[0] / len, uy = m[1] / len;
          var vx = m[2] / hUp, vy = m[3] / hUp;
          if (Math.abs(uy) > 0.25) return; /* 가로쓰기가 아닌 글자는 자동 탐지에서 제외 */
          items.push({
            str: it.str, n: it.str.length, bx: m[4], by: m[5], w: it.width || 0, h: hUp,
            ux: ux, uy: uy, vx: vx, vy: vy, x0: m[4], x1: m[4] + ux * (it.width || 0)
          });
        });

        function charBox(it, j) {
          var a0 = it.w * j / it.n, a1 = it.w * (j + 1) / it.n;
          var top = 0.82 * it.h, bot = -0.22 * it.h;
          var pts = [[a0, top], [a1, top], [a0, bot], [a1, bot]];
          var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
          for (var k = 0; k < 4; k++) {
            var a = pts[k][0], t = pts[k][1];
            var x = it.bx + it.ux * a + it.vx * t;
            var y = it.by + it.uy * a + it.vy * t;
            if (x < minx) minx = x; if (x > maxx) maxx = x;
            if (y < miny) miny = y; if (y > maxy) maxy = y;
          }
          return { x0: minx, x1: maxx, y0: miny, y1: maxy };
        }
        function unionBox(boxes, s, e) {
          var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, any = false;
          for (var k = s; k < e; k++) {
            var b = boxes[k];
            if (!b) continue;
            any = true;
            if (b.x0 < x0) x0 = b.x0; if (b.x1 > x1) x1 = b.x1;
            if (b.y0 < y0) y0 = b.y0; if (b.y1 > y1) y1 = b.y1;
          }
          if (!any) return null;
          return { x0: x0, x1: x1, y0: y0, y1: y1 };
        }
        function toNorm(b) {
          if (!b) return null;
          var px = 1.5, py = 1.0;
          var nx = Math.max(0, (b.x0 - px) / vp.width);
          var ny = Math.max(0, (b.y0 - py) / vp.height);
          var nx2 = Math.min(1, (b.x1 + px) / vp.width);
          var ny2 = Math.min(1, (b.y1 + py) / vp.height);
          if (nx2 - nx < 0.004 || ny2 - ny < 0.003) return null;
          return { x: +nx.toFixed(5), y: +ny.toFixed(5), w: +(nx2 - nx).toFixed(5), h: +(ny2 - ny).toFixed(5) };
        }
        function scanLine(str, boxes, out) {
          var occupied = [];
          for (var z = 0; z < str.length; z++) occupied.push(false);
          PATTERNS.forEach(function (pat) {
            var re = new RegExp(pat.re.source, "g");
            var mm;
            while ((mm = re.exec(str))) {
              var txt = mm[0];
              if (!txt) { re.lastIndex++; continue; }
              var s = mm.index, e = s + txt.length;
              if (pat.digit) {
                if (s > 0 && /[0-9]/.test(str.charAt(s - 1))) continue;
                if (e < str.length && /[0-9]/.test(str.charAt(e))) continue;
              }
              if (pat.skipDate && /^(19|20)\d{2}[-–]\d{1,2}[-–]\d{1,2}$/.test(txt)) continue;
              var ov = false, k;
              for (k = s; k < e; k++) { if (occupied[k]) { ov = true; break; } }
              if (ov) continue;
              for (k = s; k < e; k++) occupied[k] = true;
              var rect = toNorm(unionBox(boxes, s, e));
              if (!rect) continue;
              var cand = { id: "c" + (++seq), type: pat.key, tag: pat.tag, text: txt, rect: rect, included: true };
              if (pat.tail) {
                var sep = txt.search(/[-–— ]/);
                if (sep >= 0) cand.rectTail = toNorm(unionBox(boxes, s + sep + 1, e)) || rect;
                else cand.rectTail = rect;
              }
              out.push(cand);
            }
          });
        }

        /* 줄 묶기: 기준선 y가 가까운 항목끼리 한 줄로 */
        items.sort(function (a, b) { return a.by - b.by; });
        var rows = [];
        items.forEach(function (it) {
          var tol = Math.max(2, it.h * 0.4);
          var row = null;
          for (var r = 0; r < rows.length; r++) {
            if (Math.abs(rows[r].y - it.by) <= tol) { row = rows[r]; break; }
          }
          if (!row) { row = { y: it.by, items: [] }; rows.push(row); }
          row.items.push(it);
        });
        rows.sort(function (a, b) { return a.y - b.y; });

        var found = [];
        rows.forEach(function (row) {
          row.items.sort(function (a, b) { return a.x0 - b.x0; });
          var str = "", boxes = [];
          row.items.forEach(function (it, k) {
            if (k > 0) {
              var prev = row.items[k - 1];
              var gap = it.x0 - prev.x1;
              if (gap > Math.max(it.h, prev.h) * 1.6) { str += "\u241F"; boxes.push(null); }
            }
            for (var j = 0; j < it.n; j++) {
              str += it.str.charAt(j);
              boxes.push(charBox(it, j));
            }
          });
          scanLine(str, boxes, found);
        });

        p.cands = found;
        p.scanned = true;
        p.vp1 = vp;
      });
    }).catch(function () { p.scanned = true; });
  }

  async function analyzeAll(token) {
    var total = S.pages.length, hits = 0;
    for (var i = 0; i < total; i++) {
      if (token !== loadToken) return;
      if (!S.pages[i].scanned) {
        elScanState.textContent = "개인정보 탐지 중… " + (i + 1) + " / " + total + "쪽";
        await analyzePage(i);
        if (token !== loadToken) return;
        hits += S.pages[i].cands.length;
        if (i === S.cur) { renderLists(); drawOverlay(); }
        updateThumbBadges();
      } else {
        hits += S.pages[i].cands.length;
      }
    }
    if (token !== loadToken) return;
    if (hits > 0) {
      elScanState.textContent = "자동 탐지 완료 · 후보 " + hits + "곳";
      elScanState.classList.remove("pj-status-bad");
    } else {
      elScanState.textContent = "자동 탐지 완료 · 후보 없음 — 직접 끌어 가리세요";
      elScanState.classList.add("pj-status-bad");
    }
    renderLists();
    drawOverlay();
    updateThumbBadges();
  }

  /* ================================================================ LISTS */
  function renderLists() {
    var p = S.pages[S.cur];
    if (!p) return;
    if (!p.cands.length) {
      elCandList.innerHTML = '<p class="pj-empty">' + (p.scanned ? "이 쪽에는 자동으로 찾은 개인정보가 없습니다. 아래에서 직접 끌어 영역을 지정하세요." : "이 쪽의 텍스트를 읽는 중입니다…") + "</p>";
    } else {
      elCandList.innerHTML = p.cands.map(function (c) {
        return '<button type="button" class="pj-cand" data-cid="' + c.id + '" aria-pressed="' + (c.included ? "true" : "false") + '">' +
          '<span class="pj-cand__tag">' + esc(c.tag) + '</span>' +
          '<span class="pj-cand__txt">' + esc(c.text) + '</span>' +
          '<span class="pj-cand__state">' + (c.included ? "가림" : "제외") + '</span></button>';
      }).join("");
    }
    if (!p.masks.length) {
      elManualList.innerHTML = '<p class="pj-empty">이 쪽에 직접 그린 박스가 없습니다. 미리보기 위를 끌어 그리세요.</p>';
    } else {
      elManualList.innerHTML = p.masks.map(function (m) {
        var kd = m.kind === "white" ? "흰 박스" : (m.kind === "blur" ? "흐림" : "검은 박스");
        return '<span class="pj-cand pj-cand--static">' +
          '<span class="pj-cand__tag">' + kd + '</span>' +
          '<span class="pj-cand__txt">' + Math.round(m.rect.x * p.vw) + ", " + Math.round(m.rect.y * p.vh) + " · " + Math.round(m.rect.w * p.vw) + "×" + Math.round(m.rect.h * p.vh) + "pt</span>" +
          '<button type="button" class="pj-cand__x" data-mid="' + m.id + '" aria-label="이 박스 삭제">삭제 ×</button></span>';
      }).join("");
    }
  }

  elCandList.addEventListener("click", function (ev) {
    var b = ev.target.closest(".pj-cand");
    if (!b) return;
    var p = S.pages[S.cur]; if (!p) return;
    var cid = b.getAttribute("data-cid");
    var c = p.cands.filter(function (x) { return x.id === cid; })[0];
    if (!c) return;
    c.included = !c.included;
    renderLists(); drawOverlay(); updateThumbBadges();
  });
  elManualList.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-mid]");
    if (!b) return;
    var p = S.pages[S.cur]; if (!p) return;
    var mid = b.getAttribute("data-mid");
    for (var i = p.masks.length - 1; i >= 0; i--) { if (p.masks[i].id === mid) p.masks.splice(i, 1); }
    renderLists(); drawOverlay(); updateThumbBadges();
  });
  elClearMasks.addEventListener("click", function () {
    var p = S.pages[S.cur]; if (!p) return;
    p.masks = [];
    renderLists(); drawOverlay(); updateThumbBadges();
  });

  /* ========================================================= POINTER DRAG */
  function evNorm(ev) {
    var r = elMaskCanvas.getBoundingClientRect();
    var nx = (ev.clientX - r.left) / (r.width || 1);
    var ny = (ev.clientY - r.top) / (r.height || 1);
    return { x: Math.min(1, Math.max(0, nx)), y: Math.min(1, Math.max(0, ny)) };
  }
  function hitTest(nx, ny) {
    var p = S.pages[S.cur];
    if (!p) return null;
    if (S.maskOn) {
      if (S.autoOn) {
        for (var i = p.cands.length - 1; i >= 0; i--) {
          var c = p.cands[i], r = effRect(c);
          if (nx >= r.x && nx <= r.x + r.w && ny >= r.y && ny <= r.y + r.h) return { type: "cand", c: c };
        }
      }
      for (var j = p.masks.length - 1; j >= 0; j--) {
        var m = p.masks[j];
        if (nx >= m.rect.x && nx <= m.rect.x + m.rect.w && ny >= m.rect.y && ny <= m.rect.y + m.rect.h) return { type: "mask", m: m };
      }
    }
    return null;
  }

  elMaskCanvas.addEventListener("pointerdown", function (ev) {
    if (!S.pages[S.cur]) return;
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    var q = evNorm(ev);
    drag = { x0: q.x, y0: q.y, x1: q.x, y1: q.y, active: true, moved: false };
    try { elMaskCanvas.setPointerCapture(ev.pointerId); } catch (e) {}
    ev.preventDefault();
  });
  elMaskCanvas.addEventListener("pointermove", function (ev) {
    if (!drag) return;
    var q = evNorm(ev);
    drag.x1 = q.x; drag.y1 = q.y;
    if (Math.abs(drag.x1 - drag.x0) > 0.004 || Math.abs(drag.y1 - drag.y0) > 0.004) drag.moved = true;
    drawOverlay();
  });
  function endDrag(ev, cancel) {
    if (!drag) return;
    var d = drag;
    drag = null;
    try { elMaskCanvas.releasePointerCapture(ev.pointerId); } catch (e) {}
    if (cancel) { drawOverlay(); return; }
    var nx = Math.min(d.x0, d.x1), ny = Math.min(d.y0, d.y1);
    var nw = Math.abs(d.x1 - d.x0), nh = Math.abs(d.y1 - d.y0);
    if (!d.moved || nw * nh < 0.0002) {
      var hit = hitTest(d.x0, d.y0);
      var p = S.pages[S.cur];
      if (hit && hit.type === "cand") {
        hit.c.included = !hit.c.included;
        renderLists(); drawOverlay(); updateThumbBadges();
      } else if (hit && hit.type === "mask") {
        var idx = p.masks.indexOf(hit.m);
        if (idx >= 0) p.masks.splice(idx, 1);
        renderLists(); drawOverlay();
      } else {
        drawOverlay();
      }
      return;
    }
    var rect = { x: +nx.toFixed(5), y: +ny.toFixed(5), w: +nw.toFixed(5), h: +nh.toFixed(5) };
    if (S.scope === "all") {
      S.pages.forEach(function (pg) { pg.masks.push({ id: "m" + (++seq), kind: S.kind, rect: rect }); });
    } else {
      S.pages[S.cur].masks.push({ id: "m" + (++seq), kind: S.kind, rect: rect });
    }
    renderLists(); drawOverlay();
  }
  elMaskCanvas.addEventListener("pointerup", function (ev) { endDrag(ev, false); });
  elMaskCanvas.addEventListener("pointercancel", function (ev) { endDrag(ev, true); });

  /* ============================================================ CONTROLS */
  function bindSeg(container, attr, cb) {
    if (!container) return;
    container.addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b || !container.contains(b)) return;
      $$("button", container).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      cb(b.getAttribute(attr), b);
    });
  }

  elMaskOn.addEventListener("change", function () {
    S.maskOn = elMaskOn.checked;
    drawOverlay(); updateThumbBadges();
  });
  elAutoOn.addEventListener("change", function () {
    S.autoOn = elAutoOn.checked;
    renderLists(); drawOverlay(); updateThumbBadges();
  });
  elRrn.addEventListener("change", function () {
    S.rrn = elRrn.value;
    drawOverlay();
  });
  bindSeg(elSegKind, "data-kind", function (v) { S.kind = v; drawOverlay(); });
  bindSeg(elSegScope, "data-scope", function (v) { S.scope = v; });
  bindSeg(elSegFlatten, "data-flatten", function (v) {
    S.flatten = v;
    elDpiField.hidden = v !== "raster";
    elFlattenNote.textContent = v === "raster"
      ? "가림 박스가 있는 쪽을 캔버스에 다시 그려 이미지로 굳힙니다. 밑에 숨은 텍스트까지 사라져 복사·검색이 안 됩니다. 가림 박스가 없는 쪽은 원본 텍스트를 그대로 둡니다."
      : "원본 페이지 위에 검정/흰 사각형과 흐림 이미지를 얹기만 합니다. 화면에서는 가려지지만 원본 글자 데이터는 남아 복사·검색될 수 있으니 제출용으로는 권장하지 않습니다.";
    var warn = v !== "raster";
    elFlattenNote.style.color = warn ? "var(--warn)" : "";
  });
  bindSeg(elSegDpi, "data-dpi", function (v) { S.dpi = parseInt(v, 10) || 150; });

  elWmOn.addEventListener("change", function () { S.wm.on = elWmOn.checked; drawOverlay(); });
  elWmText.addEventListener("input", function () { S.wm.text = elWmText.value; markPreset(); drawOverlay(); });
  elWmDate.addEventListener("change", function () { S.wm.addDate = elWmDate.checked; drawOverlay(); });
  elWmPresets.addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-wm]");
    if (!b) return;
    elWmText.value = b.getAttribute("data-wm");
    S.wm.text = elWmText.value;
    markPreset();
    drawOverlay();
  });
  function markPreset() {
    $$("button[data-wm]", elWmPresets).forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-wm") === elWmText.value ? "true" : "false");
    });
  }
  bindSeg(elSegWmLayout, "data-layout", function (v) { S.wm.layout = v; drawOverlay(); });
  bindSeg(elSegWmScope, "data-wmscope", function (v) { S.wm.scope = v; drawOverlay(); });

  function bindRange(input, out, fmt, cb) {
    if (!input) return;
    var upd = function () {
      var v = parseInt(input.value, 10);
      if (out) out.textContent = fmt ? fmt(v) : String(v);
      cb(v);
    };
    input.addEventListener("input", upd);
    upd();
  }
  bindRange(elWmOpacity, $("#wm-opacity-val"), function (v) { return v + "%"; }, function (v) { S.wm.opacity = v; drawOverlay(); });
  bindRange(elWmSize, $("#wm-size-val"), function (v) { return String(v); }, function (v) { S.wm.size = v; drawOverlay(); });
  bindRange(elWmAngle, $("#wm-angle-val"), function (v) { return v + "°"; }, function (v) { S.wm.angle = v; drawOverlay(); });
  var HUE_NAME = function (v) {
    if (v < 20 || v >= 340) return "빨강";
    if (v < 45) return "주황";
    if (v < 70) return "노랑";
    if (v < 160) return "초록";
    if (v < 200) return "청록";
    if (v < 255) return "파랑";
    if (v < 290) return "남색";
    if (v < 330) return "보라";
    return "분홍";
  };
  bindRange(elWmHue, $("#wm-hue-val"), HUE_NAME, function (v) { S.wm.hue = v; drawOverlay(); });

  elPnOn.addEventListener("change", function () { S.pn.on = elPnOn.checked; drawOverlay(); });
  bindSeg(elSegPnPos, "data-pos", function (v) { S.pn.pos = v; drawOverlay(); });
  elPnFmt.addEventListener("change", function () { S.pn.fmt = elPnFmt.value; drawOverlay(); });
  elPnStart.addEventListener("input", function () { S.pn.start = Math.max(0, parseInt(elPnStart.value, 10) || 0); drawOverlay(); });
  elPnSize.addEventListener("input", function () { S.pn.size = Math.min(24, Math.max(6, parseInt(elPnSize.value, 10) || 10)); drawOverlay(); });
  elPnSkip.addEventListener("change", function () { S.pn.skip = elPnSkip.checked; drawOverlay(); });

  /* ------------------------------------------------------ mode body dim */
  function syncModeBodies() {
    elMaskBody.style.opacity = S.maskOn ? "" : ".45";
    elWmBody.style.opacity = S.wm.on ? "" : ".45";
    elPnBody.style.opacity = S.pn.on ? "" : ".45";
  }
  [elMaskOn, elWmOn, elPnOn].forEach(function (el) { el.addEventListener("change", syncModeBodies); });

  /* ============================================================ SAVE / OUT */
  function outName() {
    var base = (S.name || "document.pdf").replace(/\.pdf$/i, "");
    if (!base) base = "document";
    return base + "_보안처리.pdf";
  }

  function rectToPdf(p, r) {
    var a = p.vp1.convertToPdfPoint(r.x * p.vw, r.y * p.vh);
    var b = p.vp1.convertToPdfPoint((r.x + r.w) * p.vw, (r.y + r.h) * p.vh);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
  }

  async function rasterPage(p, i, masks, wmHere, pnHere) {
    var page = await S.pdfjs.getPage(i + 1);
    var scale = S.dpi / 72;
    var vp = page.getViewport({ scale: scale });
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(vp.width));
    c.height = Math.max(1, Math.ceil(vp.height));
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var k = c.width / p.vw;
    drawMasksRaster(ctx, c.width, c.height, masks);
    if (wmHere) drawWatermark(ctx, c.width, c.height, k);
    if (pnHere) drawPageNumberCanvas(ctx, c.width, c.height, k, i);
    var bytes = await canvasBytes(c, "image/jpeg", 0.9);
    c.width = 0; c.height = 0;
    return bytes;
  }

  async function makeBlurImage(out, i, p, rect) {
    var page = await S.pdfjs.getPage(i + 1);
    var scale = 2;
    var vp = page.getViewport({ scale: scale });
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(vp.width));
    c.height = Math.max(1, Math.ceil(vp.height));
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var sx = Math.floor(rect.x * c.width), sy = Math.floor(rect.y * c.height);
    var sw = Math.max(1, Math.ceil(rect.w * c.width)), sh = Math.max(1, Math.ceil(rect.h * c.height));
    var rad = Math.max(4, Math.round(Math.min(sw, sh) * 0.35));
    var pad = rad * 3;
    var bx = Math.max(0, sx - pad), by = Math.max(0, sy - pad);
    var bw = Math.max(1, Math.min(c.width, sx + sw + pad) - bx);
    var bh = Math.max(1, Math.min(c.height, sy + sh + pad) - by);
    var tmp = document.createElement("canvas");
    tmp.width = bw; tmp.height = bh;
    var tc = tmp.getContext("2d");
    if ("filter" in tc) {
      tc.filter = "blur(" + rad + "px)";
      tc.drawImage(c, bx, by, bw, bh, 0, 0, bw, bh);
      tc.filter = "none";
    } else {
      var f = Math.max(6, rad);
      var tw = Math.max(1, Math.round(bw / f)), th = Math.max(1, Math.round(bh / f));
      var t2 = document.createElement("canvas"); t2.width = tw; t2.height = th;
      t2.getContext("2d").drawImage(c, bx, by, bw, bh, 0, 0, tw, th);
      tc.imageSmoothingEnabled = true;
      tc.drawImage(t2, 0, 0, tw, th, 0, 0, bw, bh);
    }
    var fin = document.createElement("canvas");
    fin.width = sw; fin.height = sh;
    fin.getContext("2d").drawImage(tmp, sx - bx, sy - by, sw, sh, 0, 0, sw, sh);
    var png = await canvasBytes(fin, "image/png");
    return await out.embedPng(png);
  }

  async function overlayPage(out, pg, p, i, masks, wmHere, pnHere, helv, wmCache) {
    var pw = pg.getWidth(), ph = pg.getHeight();
    for (var m = 0; m < masks.length; m++) {
      var rp = rectToPdf(p, masks[m].rect);
      if (masks[m].kind === "blur") {
        var bimg = await makeBlurImage(out, i, p, masks[m].rect);
        pg.drawImage(bimg, { x: rp.x, y: rp.y, width: rp.w, height: rp.h });
      } else {
        var col = masks[m].kind === "white" ? PDFLib.rgb(1, 1, 1) : PDFLib.rgb(0.067, 0.086, 0.161);
        pg.drawRectangle({ x: rp.x, y: rp.y, width: rp.w, height: rp.h, color: col, borderWidth: 0 });
      }
    }
    if (wmHere) {
      var key = Math.round(p.vw) + "x" + Math.round(p.vh);
      if (!wmCache[key]) {
        var wc = document.createElement("canvas");
        wc.width = Math.max(8, Math.round(p.vw * 2));
        wc.height = Math.max(8, Math.round(p.vh * 2));
        drawWatermark(wc.getContext("2d"), wc.width, wc.height, 2);
        var png = await canvasBytes(wc, "image/png");
        wmCache[key] = await out.embedPng(png);
      }
      pg.drawImage(wmCache[key], { x: 0, y: 0, width: pw, height: ph });
    }
    if (pnHere && helv) drawPageNumberPdf(pg, helv, i);
  }

  async function buildOutput() {
    var n = S.pages.length;
    var wmActive = S.wm.on && wmText() !== "";
    var pnActive = S.pn.on;
    var src = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false });
    var out = await PDFLib.PDFDocument.create();
    var helv = pnActive ? await out.embedFont(PDFLib.StandardFonts.Helvetica) : null;
    var wmCache = {};
    var stats = { raster: 0, copied: 0, masks: 0, wm: 0, pn: 0 };

    for (var i = 0; i < n; i++) {
      var p = S.pages[i];
      var masks = pageMasks(p);
      var wmHere = wmActive && (S.wm.scope === "all" || p.sel);
      var pnHere = pnActive && !(S.pn.skip && i === 0);
      stats.masks += masks.length;
      if (wmHere) stats.wm++;
      if (pnHere) stats.pn++;

      if (S.flatten === "raster" && masks.length > 0) {
        var jpg = await rasterPage(p, i, masks, wmHere, pnHere);
        var img = await out.embedJpg(jpg);
        var np = out.addPage([p.vw, p.vh]);
        np.drawImage(img, { x: 0, y: 0, width: p.vw, height: p.vh });
        stats.raster++;
      } else {
        var copied = await out.copyPages(src, [i]);
        var pg = out.addPage(copied[0]);
        await overlayPage(out, pg, p, i, masks, wmHere, pnHere, helv, wmCache);
        stats.copied++;
      }
    }
    out.setProducer("퀵툴즈 QuickTools — PDF 개인정보 가리기");
    out.setCreator("퀵툴즈 QuickTools (quicktool.kr)");
    var bytes = await out.save();
    return { bytes: bytes, stats: stats };
  }

  async function savePdf() {
    if (!S.bytes || !S.pages.length) return;
    var totalMasks = 0;
    S.pages.forEach(function (p) { totalMasks += pageMasks(p).length; });
    if (totalMasks === 0 && !S.wm.on && !S.pn.on) {
      notice("적용할 내용이 없습니다. 가림 박스를 그리거나 워터마크·쪽 번호를 켜 주세요.", true);
      return;
    }
    notice("");
    busy(elSave, true, "처리 중…");
    var t0 = Date.now();
    try {
      await fontsReady();
      var out = await buildOutput();
      var name = outName();
      var blob = new Blob([out.bytes], { type: "application/pdf" });
      if (dlUrl) URL.revokeObjectURL(dlUrl);
      dlUrl = URL.createObjectURL(blob);
      elDlAgain.href = dlUrl;
      elDlAgain.download = name;
      var a = document.createElement("a");
      a.href = dlUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();

      var st = out.stats;
      elResult.hidden = false;
      elResultName.textContent = name;
      elResultStats.innerHTML =
        "<span>원본 <b>" + fmtSize(S.size) + "</b></span>" +
        "<span>결과 용량 <b>" + fmtSize(out.bytes.length) + "</b></span>" +
        "<span>이미지로 굳힌 쪽 <b>" + st.raster + "</b>쪽</span>" +
        "<span>가림 박스 <b>" + st.masks + "</b>곳</span>" +
        "<span>워터마크 <b>" + st.wm + "</b>쪽</span>" +
        "<span>쪽 번호 <b>" + st.pn + "</b>쪽</span>" +
        "<span>처리 <b>" + ((Date.now() - t0) / 1000).toFixed(1) + "초</b></span>";
      notice("보안 처리한 PDF를 내려받았습니다 · " + fmtSize(out.bytes.length) + " (" + esc(name) + ")");
      window.__QT43_LAST = { name: name, size: out.bytes.length, stats: st };
    } catch (e) {
      notice("저장하지 못했습니다: " + esc(String((e && e.message) || e)), true);
    } finally {
      busy(elSave, false);
    }
  }
  elSave.addEventListener("click", savePdf);

  /* ============================================================= DEMO PDF */
  var DEMO_P1 = [
    { label: "이름", value: null, cval: "홍길동" },
    { label: "주민등록번호", value: "900101-1234567" },
    { label: "휴대폰", value: "010-1234-5678" },
    { label: "집 전화", value: "02-1234-5678" },
    { label: "계좌번호", value: "110-123-456789" },
    { label: "카드번호", value: "4111-1111-1111-1111" },
    { label: "이메일", value: "hong.gildong@example.com" }
  ];
  var DEMO_P2 = [
    { label: "보호자 연락처", value: "010-9876-5432" },
    { label: "이메일", value: "kim.test@example.com" },
    { label: "환불 계좌번호", value: "3333-01-1234567" },
    { label: "주민등록번호", value: "850505-2345678" }
  ];

  async function addDemoPage(doc, font, W, H, pn) {
    var S2 = 2;
    var c = document.createElement("canvas");
    c.width = Math.round(W * S2);
    c.height = Math.round(H * S2);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, c.width, c.height);
    function txt(str, xPt, yPt, sizePt, weight, color) {
      ctx.font = weight + " " + (sizePt * S2) + "px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillStyle = color || "#111827";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(str, xPt * S2, (H - yPt) * S2);
    }
    /* 머리글 */
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, c.width, 10 * S2);
    txt(pn === 1 ? "개인정보 수집·이용 동의서" : "추가 신청 정보", 56, 782, 22, 800, "#0F172A");
    txt(pn === 1 ? "자동 탐지 테스트용 가짜 샘플 · 1 / 2" : "자동 탐지 테스트용 가짜 샘플 · 2 / 2", 56, 760, 10.5, 500, "#64748B");
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(56 * S2, (H - 748) * S2, (W - 112) * S2, 2);

    var rows = pn === 1 ? DEMO_P1 : DEMO_P2;
    var y0 = 706;
    rows.forEach(function (r, i) {
      var y = y0 - i * 40;
      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(56 * S2, (H - (y + 16)) * S2, (W - 112) * S2, 30 * S2);
      txt(r.label, 64, y, 12, 600, "#334155");
      if (r.cval) txt(r.cval, 212, y, 12, 500, "#111827");
    });

    if (pn === 1) {
      txt("위 정보는 실제와 관계없는 가짜 값입니다. 이 문서는 PDF 개인정보 가리기 도구의", 56, 330, 10.5, 500, "#475569");
      txt("자동 탐지 기능을 확인하려고 이 브라우저 안에서 그 자리에서 만들었습니다.", 56, 314, 10.5, 500, "#475569");
      txt("작성일 2026. 12. 29", 56, 90, 10.5, 500, "#64748B");
      txt("퀵툴즈 · quicktool.kr", 420, 90, 10.5, 700, "#64748B");
    } else {
      txt("2쪽에도 보호자 연락처·이메일·계좌번호·주민등록번호를 넣었습니다.", 56, 500, 10.5, 500, "#475569");
      txt("여러 쪽에 걸친 탐지와 ‘모든 쪽 같은 위치’ 박스를 확인하는 데 쓰세요.", 56, 484, 10.5, 500, "#475569");
      txt("작성일 2026. 12. 29", 56, 90, 10.5, 500, "#64748B");
      txt("퀵툴즈 · quicktool.kr", 420, 90, 10.5, 700, "#64748B");
    }

    var jpg = await canvasBytes(c, "image/jpeg", 0.92);
    var img = await doc.embedJpg(jpg);
    var page = doc.addPage([W, H]);
    page.drawImage(img, { x: 0, y: 0, width: W, height: H });

    rows.forEach(function (r, i) {
      if (!r.value) return;
      var y = y0 - i * 40;
      page.drawText(r.value, { x: 212, y: y, size: 12, font: font, color: PDFLib.rgb(0.067, 0.086, 0.161) });
    });
    c.width = 0; c.height = 0;
  }

  async function makeDemoPdf() {
    await fontsReady();
    var doc = await PDFLib.PDFDocument.create();
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var W = 595.28, H = 841.89;
    await addDemoPage(doc, font, W, H, 1);
    await addDemoPage(doc, font, W, H, 2);
    doc.setTitle("샘플 개인정보 문서 (가짜)");
    doc.setProducer("퀵툴즈 QuickTools");
    return await doc.save();
  }

  elDemo.addEventListener("click", async function () {
    if (elDemo.disabled) return;
    var old = elDemo.textContent;
    elDemo.disabled = true;
    elDemo.textContent = "샘플 PDF 만드는 중…";
    try {
      var bytes = await makeDemoPdf();
      await openPdf(bytes, "샘플_개인정보_문서.pdf", bytes.length);
    } catch (e) {
      notice("샘플 PDF를 만들지 못했습니다: " + esc(String((e && e.message) || e)), true);
    }
    elDemo.disabled = false;
    elDemo.textContent = old;
  });

  /* ============================================================== FILE I/O */
  elDrop.addEventListener("click", function () { elFile.click(); });
  elDrop.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); elFile.click(); }
  });
  elFile.addEventListener("change", function () {
    var f = elFile.files && elFile.files[0];
    elFile.value = "";
    if (f) handleFile(f);
  });
  ["dragenter", "dragover"].forEach(function (t) {
    elDrop.addEventListener(t, function (ev) { ev.preventDefault(); elDrop.classList.add("is-over"); });
  });
  ["dragleave", "dragend"].forEach(function (t) {
    elDrop.addEventListener(t, function () { elDrop.classList.remove("is-over"); });
  });
  elDrop.addEventListener("drop", function (ev) {
    ev.preventDefault();
    elDrop.classList.remove("is-over");
    var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f) handleFile(f);
  });
  /* 페이지 밖으로 파일을 떨어뜨렸을 때 브라우저가 파일을 여는 것 방지 */
  window.addEventListener("dragover", function (ev) { ev.preventDefault(); });
  window.addEventListener("drop", function (ev) { ev.preventDefault(); });

  elReset.addEventListener("click", function () {
    loadToken++;
    S.bytes = null;
    clearWork();
    notice("");
  });

  elPrev.addEventListener("click", function () { gotoPage(S.cur - 1); });
  elNext.addEventListener("click", function () { gotoPage(S.cur + 1); });

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (S.pages.length) renderPreview(S.cur); }, 180);
  });

  /* 초기 상태 */
  if (document.fonts && document.fonts.load) {
    document.fonts.load("700 30px Pretendard").catch(function () {});
  }
  syncModeBodies();
  markPreset();
  elDpiField.hidden = S.flatten !== "raster";

  /* 테스트용 훅(읽기 전용) */
  window.QT43 = {
    state: function () {
      return {
        pages: S.pages.length, cur: S.cur,
        cands: S.pages.map(function (p) { return p.cands.length; }),
        masks: S.pages.map(function (p) { return p.masks.length; }),
        flatten: S.flatten, dpi: S.dpi, wm: S.wm.on, pn: S.pn.on,
        wmText: wmText()
      };
    },
    cands: function () {
      var p = S.pages[S.cur];
      if (!p) return [];
      var full = S.rrn === "full";
      return p.cands.map(function (c) {
        var r = (c.type === "rrn" && !full && c.rectTail) ? c.rectTail : c.rect;
        return { type: c.type, tag: c.tag, text: c.text, included: c.included, rect: r, rectFull: c.rect, rectTail: c.rectTail || c.rect };
      });
    }
  };
})();
