/* 이미지 포맷 변환 · 비율 크롭 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  var MAXSIDE = 4096;          // 처리 안전선
  var MIN_PX = 24;             // 크롭 최소 크기(원본 px)
  var HANDLE_CSS = 13;         // 손잡이 크기(CSS px)

  var src = document.createElement("canvas");   // 원본을 그려 둔 소스 캔버스
  var img = null;
  var crop = { x: 0, y: 0, w: 0, h: 0 };
  var ratio = null;
  var fmt = "image/webp";
  var quality = 0.9;
  var fileName = "image";
  var previewTimer = null;
  var drag = null;

  var cv = $("#im-canvas");
  var ov = $("#im-overlay");
  var wrap = $("#im-wrap");

  function px(n) { return Math.round(n); }
  function kb(n) {
    if (!n) return "—";
    return n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(2) + " MB" : Math.ceil(n / 1024) + " KB";
  }
  function extOf(type) { return type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "webp"; }
  function fmtName(type) { return type === "image/png" ? "PNG" : type === "image/jpeg" ? "JPG" : "WebP"; }

  /* --------------------------------------------------------------- 파일 열기 */
  function loadFile(file) {
    if (!file || !/^image\//.test(file.type)) {
      $("#im-sub").textContent = "이미지 파일을 골라 주세요.";
      return;
    }
    fileName = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
    var url = URL.createObjectURL(file);
    var im = new Image();
    im.onload = function () {
      img = im;
      var sc = Math.min(1, MAXSIDE / Math.max(im.naturalWidth, im.naturalHeight));
      var sw = Math.max(1, Math.round(im.naturalWidth * sc));
      var sh = Math.max(1, Math.round(im.naturalHeight * sc));
      src.width = sw; src.height = sh;
      var sx = src.getContext("2d");
      sx.imageSmoothingQuality = "high";
      sx.drawImage(im, 0, 0, sw, sh);

      cv.width = sw; cv.height = sh;
      ov.width = sw; ov.height = sh;
      var cx = cv.getContext("2d");
      cx.imageSmoothingQuality = "high";
      cx.drawImage(src, 0, 0);

      $("#im-stage").hidden = false;
      $("#im-save").disabled = false;
      $("#im-file-meta").textContent = (file.name || "이미지") + " · " + kb(file.size);

      crop = { x: 0, y: 0, w: sw, h: sh };
      if (ratio) centerCrop(); else render();

      var kv = $("#im-kv");
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">원본 형식 · 용량</span><span class="kv__v">' + (file.type.replace("image/", "").toUpperCase()) + " · " + kb(file.size) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">원본 해상도</span><span class="kv__v">' + im.naturalWidth + " × " + im.naturalHeight + " px</span></div>"
        + '<div class="kv__row"><span class="kv__k">처리 해상도</span><span class="kv__v">' + sw + " × " + sh + " px</span></div>";
      URL.revokeObjectURL(url);
    };
    im.onerror = function () {
      $("#im-sub").textContent = "이 형식은 이 브라우저에서 열 수 없습니다. JPG나 PNG로 바꾼 뒤 다시 시도해 주세요.";
      URL.revokeObjectURL(url);
    };
    im.src = url;
  }

  /* --------------------------------------------------------------- 렌더 */
  function render() {
    crop.w = Math.max(MIN_PX, Math.round(crop.w));
    crop.h = Math.max(MIN_PX, Math.round(crop.h));
    crop.x = Math.round(crop.x);
    crop.y = Math.round(crop.y);
    drawOverlay();
    readout();
    schedulePreview();
  }

  function drawOverlay() {
    var ctx = ov.getContext("2d");
    var sw = ov.width, sh = ov.height;
    ctx.clearRect(0, 0, sw, sh);
    ctx.fillStyle = "rgba(15,23,42,.55)";
    ctx.fillRect(0, 0, sw, sh);
    ctx.clearRect(crop.x, crop.y, crop.w, crop.h);

    var cssW = ov.getBoundingClientRect().width || sw;
    var unit = sw / cssW;                    // 화면 1px = 원본 unit px
    var lw = Math.max(1, unit * 1.6);

    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = lw;
    ctx.strokeRect(crop.x + lw / 2, crop.y + lw / 2, Math.max(0, crop.w - lw), Math.max(0, crop.h - lw));

    // 삼분할 안내선
    ctx.strokeStyle = "rgba(255,255,255,.45)";
    ctx.lineWidth = Math.max(1, unit);
    for (var i = 1; i <= 2; i++) {
      var gx = crop.x + crop.w * i / 3;
      var gy = crop.y + crop.h * i / 3;
      ctx.beginPath(); ctx.moveTo(gx, crop.y); ctx.lineTo(gx, crop.y + crop.h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(crop.x, gy); ctx.lineTo(crop.x + crop.w, gy); ctx.stroke();
    }

    // 손잡이
    var hs = HANDLE_CSS * unit;
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = lw;
    [[crop.x, crop.y], [crop.x + crop.w, crop.y], [crop.x, crop.y + crop.h], [crop.x + crop.w, crop.y + crop.h]]
      .forEach(function (p) {
        ctx.beginPath();
        ctx.rect(p[0] - hs / 2, p[1] - hs / 2, hs, hs);
        ctx.fill(); ctx.stroke();
      });
  }

  function readout() {
    var w = px(crop.w), h = px(crop.h);
    $("#im-out").innerHTML = w + " × " + h + "<small>px</small>";
    $("#im-src").textContent = img ? src.width + " × " + src.height : "—";
    $("#im-crop").textContent = w + " × " + h + " (" + px(crop.x) + ", " + px(crop.y) + ")";
    var q = fmt === "image/png" ? "" : " · 품질 " + Math.round(quality * 100) + "%";
    $("#im-type").textContent = fmtName(fmt) + q;
    var r = h ? (w / h) : 0;
    var ratioText = ratio ? "고정 " + ratioLabel() : "자유 (" + r.toFixed(2) + " : 1)";
    var big = img && Math.max(src.width, src.height) > MAXSIDE;
    $("#im-sub").innerHTML = "원본의 <b>" + Math.round(w / src.width * 100) + "%</b> 폭 · 비율 " + ratioText
      + (big ? " · 원본이 커서 " + MAXSIDE + "px 기준으로 줄여 처리했습니다" : "");
  }

  function ratioLabel() {
    if (!ratio) return "자유";
    if (Math.abs(ratio - 1) < 1e-6) return "1:1";
    if (Math.abs(ratio - 0.8) < 1e-6) return "4:5";
    if (Math.abs(ratio - 16 / 9) < 1e-4) return "16:9";
    if (Math.abs(ratio - 0.75) < 1e-6) return "3:4";
    if (Math.abs(ratio - 3.5 / 4.5) < 1e-4) return "3.5:4.5";
    return ratio.toFixed(2) + ":1";
  }

  /* --------------------------------------------------------------- 인코딩 */
  function encode(cb) {
    var w = Math.max(1, px(crop.w)), h = Math.max(1, px(crop.h));
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var x = c.getContext("2d");
    if (fmt === "image/jpeg") { x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, w, h); }
    x.imageSmoothingQuality = "high";
    x.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    c.toBlob(function (b) { cb(b); }, fmt, fmt === "image/png" ? undefined : quality);
  }

  function schedulePreview() {
    if (!img) return;
    clearTimeout(previewTimer);
    $("#im-size").textContent = "계산 중…";
    previewTimer = setTimeout(function () {
      encode(function (b) {
        $("#im-size").textContent = b ? kb(b.size) : "—";
      });
    }, 260);
  }

  /* --------------------------------------------------------------- 드래그 */
  function toSource(ev) {
    var r = ov.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (ov.width / r.width),
      y: (ev.clientY - r.top) * (ov.height / r.height),
      scale: ov.width / r.width
    };
  }

  function hitTest(p) {
    var tol = (HANDLE_CSS + 6) * p.scale;
    var L = crop.x, R = crop.x + crop.w, T = crop.y, B = crop.y + crop.h;
    var nearL = Math.abs(p.x - L) <= tol, nearR = Math.abs(p.x - R) <= tol;
    var nearT = Math.abs(p.y - T) <= tol, nearB = Math.abs(p.y - B) <= tol;
    if (nearL && nearT) return "nw";
    if (nearR && nearT) return "ne";
    if (nearL && nearB) return "sw";
    if (nearR && nearB) return "se";
    if (p.x > L && p.x < R && p.y > T && p.y < B) return "move";
    return "new";
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function onDown(ev) {
    if (!img) return;
    ev.preventDefault();
    var p = toSource(ev);
    var mode = hitTest(p);
    ov.setPointerCapture(ev.pointerId);
    if (mode === "new") {
      drag = { mode: mode, ox: clamp(p.x, 0, src.width), oy: clamp(p.y, 0, src.height), start: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } };
      crop = { x: drag.ox, y: drag.oy, w: MIN_PX, h: MIN_PX };
    } else {
      drag = { mode: mode, ox: p.x, oy: p.y, start: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } };
    }
    render();
  }

  function onMove(ev) {
    if (!img || !drag) return;
    ev.preventDefault();
    var p = toSource(ev);
    var s = drag.start;
    var dx = p.x - drag.ox, dy = p.y - drag.oy;

    if (drag.mode === "move") {
      crop.x = clamp(s.x + dx, 0, src.width - s.w);
      crop.y = clamp(s.y + dy, 0, src.height - s.h);
      crop.w = s.w; crop.h = s.h;
    } else if (drag.mode === "new") {
      var x0 = drag.ox, y0 = drag.oy;
      var w = Math.abs(p.x - x0), h = Math.abs(p.y - y0);
      var x = Math.min(x0, p.x), y = Math.min(y0, p.y);
      if (ratio) {
        if (w / ratio >= h) { h = w / ratio; } else { w = h * ratio; }
        if (p.x < x0) x = x0 - w; else x = x0;
        if (p.y < y0) y = y0 - h; else y = y0;
      }
      x = clamp(x, 0, src.width - MIN_PX);
      y = clamp(y, 0, src.height - MIN_PX);
      w = clamp(w, MIN_PX, src.width - x);
      h = clamp(h, MIN_PX, src.height - y);
      if (ratio) {
        if (w / h > ratio) h = w / ratio; else w = h * ratio;
        w = Math.min(w, src.width - x);
        h = Math.min(h, src.height - y);
        if (w / h > ratio) w = h * ratio; else h = w / ratio;
      }
      crop = { x: x, y: y, w: w, h: h };
    } else {
      var L = s.x, T = s.y, R = s.x + s.w, B = s.y + s.h;
      if (drag.mode.indexOf("w") >= 0) L = clamp(s.x + dx, 0, R - MIN_PX);
      if (drag.mode.indexOf("e") >= 0) R = clamp(s.x + s.w + dx, L + MIN_PX, src.width);
      if (drag.mode.indexOf("n") >= 0) T = clamp(s.y + dy, 0, B - MIN_PX);
      if (drag.mode.indexOf("s") >= 0) B = clamp(s.y + s.h + dy, T + MIN_PX, src.height);
      if (ratio) {
        var W = R - L, H = B - T;
        if (drag.mode.indexOf("e") >= 0 || drag.mode.indexOf("w") >= 0) {
          H = W / ratio;
          if (drag.mode.indexOf("n") >= 0) T = Math.max(0, B - H); else B = Math.min(src.height, T + H);
          H = B - T; W = H * ratio;
          if (drag.mode.indexOf("w") >= 0) L = Math.max(0, R - W); else R = Math.min(src.width, L + W);
        } else {
          W = H * ratio;
          if (drag.mode.indexOf("w") >= 0) L = Math.max(0, R - W); else R = Math.min(src.width, L + W);
        }
      }
      crop = { x: L, y: T, w: R - L, h: B - T };
    }
    render();
  }

  function onUp(ev) {
    if (!drag) return;
    drag = null;
    try { ov.releasePointerCapture(ev.pointerId); } catch (e) {}
    render();
  }

  ov.addEventListener("pointerdown", onDown);
  ov.addEventListener("pointermove", onMove);
  ov.addEventListener("pointerup", onUp);
  ov.addEventListener("pointercancel", onUp);

  /* --------------------------------------------------------------- 비율 */
  function centerCrop() {
    if (!img) return;
    var sw = src.width, sh = src.height;
    if (!ratio) { crop = { x: 0, y: 0, w: sw, h: sh }; }
    else {
      var w = sw, h = w / ratio;
      if (h > sh) { h = sh; w = h * ratio; }
      crop = { x: Math.round((sw - w) / 2), y: Math.round((sh - h) / 2), w: Math.round(w), h: Math.round(h) };
    }
    render();
  }

  $("#im-ratio").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    var r = b.getAttribute("data-r");
    ratio = r === "free" ? null : parseFloat(r);
    if (img) centerCrop();
  });

  $("#im-full").addEventListener("click", function () {
    if (!img) return;
    ratio = null;
    Array.prototype.forEach.call($("#im-ratio").querySelectorAll(".chip"), function (x) {
      x.setAttribute("aria-pressed", x.getAttribute("data-r") === "free" ? "true" : "false");
    });
    centerCrop();
  });

  $("#im-center").addEventListener("click", function () { if (img) centerCrop(); });

  /* --------------------------------------------------------------- 포맷 */
  $("#im-fmt").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-f]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    fmt = b.getAttribute("data-f");
    var note = { "image/webp": "WebP는 같은 화질에서 JPG보다 20~30% 작습니다. 웹 게시용으로 가장 무난합니다.",
                 "image/png": "PNG는 손실 없이 저장합니다. 투명 배경을 살릴 수 있지만 사진 파일은 커집니다.",
                 "image/jpeg": "JPG는 가장 널리 열리는 형식입니다. 투명 배경은 흰색으로 채워집니다." }[fmt];
    $("#im-fmt-note").textContent = note;
    var png = fmt === "image/png";
    $("#im-q").disabled = png;
    $("#im-q-hint").textContent = png
      ? "PNG는 손실 없는 형식이라 품질 값이 없습니다."
      : "사진은 80~90, 글자가 많은 이미지는 90 이상이 낫습니다.";
    if (img) { readout(); schedulePreview(); }
  });

  $("#im-q").addEventListener("input", function () {
    quality = parseInt(this.value, 10) / 100;
    $("#im-q-label").textContent = this.value + "%";
    if (img) { readout(); schedulePreview(); }
  });

  /* --------------------------------------------------------------- 저장 */
  $("#im-save").addEventListener("click", function () {
    if (!img) return;
    encode(function (b) {
      if (!b) return;
      var name = fileName + "-" + px(crop.w) + "x" + px(crop.h) + "." + extOf(fmt);
      var a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      $("#im-size").textContent = kb(b.size);
      var kv = $("#im-kv");
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">저장한 파일</span><span class="kv__v">' + name + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">저장 해상도</span><span class="kv__v">' + px(crop.w) + " × " + px(crop.h) + " px</span></div>"
        + '<div class="kv__row kv__row--sum"><span class="kv__k">저장 용량</span><span class="kv__v">' + kb(b.size) + "</span></div>";
    });
  });

  /* --------------------------------------------------------------- 파일 입력 */
  function bindFile() {
    var input = $("#im-file");
    var drop = $("#im-drop");
    input.addEventListener("change", function () {
      if (this.files && this.files[0]) loadFile(this.files[0]);
      this.value = "";
    });
    drop.addEventListener("click", function () { input.click(); });
    drop.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
    });
    ["dragenter", "dragover"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
    });
    ["dragleave", "dragend"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("is-over"); });
    });
    drop.addEventListener("drop", function (e) {
      e.preventDefault();
      drop.classList.remove("is-over");
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadFile(f);
    });
  }
  bindFile();
})();
