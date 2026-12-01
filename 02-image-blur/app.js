/* 사진 모자이크 · 블러 — 100% 브라우저 로컬 처리 (업로드 없음) */
(function () {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $("#view");
  var band = $("#band");
  var ctx = view.getContext("2d");
  var bctx = band.getContext("2d");
  var stage = $("#stage");
  var drop = $("#drop");
  var input = $("#file-input");
  var list = $("#regions");
  var summary = $("#summary");
  var notice = $("#notice");

  var MODE_NOTE = {
    mosaic: "모자이크: 픽셀을 뭉개 글자와 윤곽을 알아볼 수 없게 합니다.",
    blur: "블러: 주변과 섞어 흐립니다. 글자에는 약하니 강도를 크게 잡으세요.",
    solid: "단색 가림: 영역을 고른 색으로 완전히 채웁니다. 글자·숫자에 가장 확실합니다."
  };
  var MODE_LABEL = { mosaic: "모자이크", blur: "블러", solid: "단색 가림" };

  var state = {
    base: null,
    name: "image",
    regions: [],
    mode: "mosaic",
    strength: 12,
    color: "#17140F",
    drag: null
  };

  var tmp = document.createElement("canvas");
  var tmp2 = document.createElement("canvas");

  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1) + "MB";
    if (b >= 1024) return Math.round(b / 1024) + "KB";
    return b + "B";
  }

  /* ------------------------------------------------------------- drawing */
  function applyRegion(r) {
    var x = Math.max(0, Math.floor(r.x));
    var y = Math.max(0, Math.floor(r.y));
    var w = Math.min(view.width - x, Math.ceil(r.w));
    var h = Math.min(view.height - y, Math.ceil(r.h));
    if (w < 1 || h < 1) return;

    if (r.mode === "solid") {
      ctx.fillStyle = r.color;
      ctx.fillRect(x, y, w, h);
      return;
    }

    if (r.mode === "mosaic") {
      var block = clamp(Math.round(Math.min(w, h) * r.strength / 100), 2, 400);
      var tw = Math.max(1, Math.ceil(w / block));
      var th = Math.max(1, Math.ceil(h / block));
      tmp.width = tw;
      tmp.height = th;
      var tc = tmp.getContext("2d");
      tc.imageSmoothingEnabled = true;
      tc.clearRect(0, 0, tw, th);
      tc.drawImage(state.base, x, y, w, h, 0, 0, tw, th);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, tw, th, x, y, w, h);
      ctx.restore();
      return;
    }

    /* blur */
    var rad = clamp(Math.round(Math.min(w, h) * r.strength / 160), 1, 120);
    var pad = rad * 3;
    var sx = Math.max(0, x - pad);
    var sy = Math.max(0, y - pad);
    var ex = Math.min(view.width, x + w + pad);
    var ey = Math.min(view.height, y + h + pad);
    var bw = Math.max(1, ex - sx);
    var bh = Math.max(1, ey - sy);
    tmp2.width = bw;
    tmp2.height = bh;
    var bc = tmp2.getContext("2d");
    bc.clearRect(0, 0, bw, bh);
    if ("filter" in bc) {
      bc.filter = "blur(" + rad + "px)";
      bc.drawImage(state.base, sx, sy, bw, bh, 0, 0, bw, bh);
      bc.filter = "none";
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(tmp2, sx, sy);
      ctx.restore();
    } else {
      /* filter 미지원 브라우저: 축소→확대 방식으로 대체 */
      var f = clamp(rad, 2, 60);
      var sw = Math.max(1, Math.round(bw / f));
      var sh = Math.max(1, Math.round(bh / f));
      tmp2.width = sw;
      tmp2.height = sh;
      var fc = tmp2.getContext("2d");
      fc.drawImage(state.base, sx, sy, bw, bh, 0, 0, sw, sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tmp2, 0, 0, sw, sh, sx, sy, bw, bh);
      ctx.restore();
    }
  }

  function draw() {
    if (!state.base) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(state.base, 0, 0);
    state.regions.forEach(applyRegion);
  }

  function drawBand() {
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, band.width, band.height);
    if (!state.drag) return;
    var d = state.drag;
    var x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1);
    var w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    bctx.fillStyle = "rgba(154, 78, 43, .16)";
    bctx.fillRect(x, y, w, h);
    bctx.setLineDash([6, 4]);
    bctx.lineWidth = Math.max(1, view.width / 700);
    bctx.strokeStyle = "#9A4E2B";
    bctx.strokeRect(x + .5, y + .5, w, h);
    bctx.setLineDash([]);
  }

  /* -------------------------------------------------------------- regions */
  function addRegion(rect) {
    state.regions.push({
      x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      mode: state.mode, strength: state.strength, color: state.color
    });
    draw();
    render();
  }

  function render() {
    var n = state.regions.length;
    summary.hidden = !state.base;
    $("#st-regions").textContent = n + "곳";
    $("#st-size").textContent = state.filesize ? fmtSize(state.filesize) : "—";
    $("#st-dims").textContent = view.width + " × " + view.height;
    $("#undo").disabled = n === 0;
    $("#clear").disabled = n === 0 && !state.base;
    $("#dl-png").disabled = !state.base;
    $("#dl-jpg").disabled = !state.base;

    list.innerHTML = state.regions.map(function (r, i) {
      return '<div class="region">'
        + '<span class="region__no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span>"
        + '<span class="region__what"><b>' + MODE_LABEL[r.mode] + "</b> · "
        + "가로 " + Math.round(r.w) + "px · 세로 " + Math.round(r.h) + "px</span>"
        + '<span class="region__dim">x' + Math.round(r.x) + " y" + Math.round(r.y) + "</span>"
        + '<button type="button" class="region__x" data-i="' + i + '" aria-label="' + (i + 1) + '번 영역 삭제">삭제</button>'
        + "</div>";
    }).join("");
  }

  function say(msg) {
    if (!msg) { notice.hidden = true; notice.innerHTML = ""; return; }
    notice.hidden = false;
    notice.innerHTML = "<span>" + msg + "</span>";
  }

  /* ---------------------------------------------------------------- files */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name || "")) {
      say("<b>알림.</b> JPG·PNG·WebP만 열 수 있습니다. HEIC는 사진 앱에서 JPG로 내보낸 뒤 사용해 주세요.");
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth, h = img.naturalHeight;
      if (w > 8000 || h > 8000) {
        say("<b>알림.</b> 한 변이 8000px를 넘는 사진은 브라우저 메모리 때문에 처리하지 못합니다. 크기를 줄여 주세요.");
        return;
      }
      view.width = w; view.height = h;
      band.width = w; band.height = h;
      var base = document.createElement("canvas");
      base.width = w; base.height = h;
      base.getContext("2d").drawImage(img, 0, 0);
      state.base = base;
      state.name = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
      state.filesize = file.size;
      state.regions = [];
      stage.hidden = false;
      draw();
      render();
      say("");
      $("#hint").hidden = true;
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      say("<b>알림.</b> 이 브라우저가 사진을 읽지 못했습니다. JPG·PNG·WebP로 다시 저장한 뒤 시도해 주세요.");
    };
    img.src = url;
  }

  drop.addEventListener("click", function (e) {
    if (e.target === input) return;
    input.click();
  });
  drop.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
  });
  input.addEventListener("change", function () {
    loadFile(input.files && input.files[0]);
    input.value = "";
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add("is-over"); });
  });
  ["dragleave", "dragend"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove("is-over"); });
  });
  drop.addEventListener("drop", function (e) {
    e.preventDefault(); e.stopPropagation(); drop.classList.remove("is-over");
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    loadFile(f);
  });
  window.addEventListener("dragover", function (e) { e.preventDefault(); });
  window.addEventListener("drop", function (e) { e.preventDefault(); });

  /* -------------------------------------------------------------- pointer */
  function pt(e) {
    var r = band.getBoundingClientRect();
    var sx = band.width / r.width;
    var sy = band.height / r.height;
    return {
      x: clamp((e.clientX - r.left) * sx, 0, band.width),
      y: clamp((e.clientY - r.top) * sy, 0, band.height)
    };
  }
  band.addEventListener("pointerdown", function (e) {
    if (!state.base) return;
    e.preventDefault();
    band.setPointerCapture(e.pointerId);
    var p = pt(e);
    state.drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    drawBand();
  });
  band.addEventListener("pointermove", function (e) {
    if (!state.drag) return;
    e.preventDefault();
    var p = pt(e);
    state.drag.x1 = p.x;
    state.drag.y1 = p.y;
    drawBand();
  });
  function endDrag(e) {
    if (!state.drag) return;
    var d = state.drag;
    state.drag = null;
    var x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1);
    var w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    bctx.clearRect(0, 0, band.width, band.height);
    if (w < 6 || h < 6) return;
    addRegion({ x: x, y: y, w: w, h: h });
  }
  band.addEventListener("pointerup", endDrag);
  band.addEventListener("pointercancel", function () {
    state.drag = null;
    bctx.clearRect(0, 0, band.width, band.height);
  });

  /* ------------------------------------------------------------- controls */
  $("#seg-mode").addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-mode]");
    if (!btn) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    state.mode = btn.getAttribute("data-mode");
    $("#mode-note").textContent = MODE_NOTE[state.mode];
    $("#strength").disabled = state.mode === "solid";
  });
  $("#strength").addEventListener("input", function () {
    state.strength = parseInt(this.value, 10) || 12;
    $("#strength-val").textContent = String(state.strength);
  });
  $("#swatches").addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-color]");
    if (!btn) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    state.color = btn.getAttribute("data-color");
  });

  list.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-i]");
    if (!btn) return;
    state.regions.splice(parseInt(btn.getAttribute("data-i"), 10), 1);
    draw();
    render();
  });

  $("#undo").addEventListener("click", function () {
    state.regions.pop();
    draw();
    render();
  });
  $("#clear").addEventListener("click", function () {
    state.regions = [];
    draw();
    render();
  });

  function save(type, ext) {
    if (!state.base) return;
    var out = view;
    if (type === "image/jpeg") {
      out = document.createElement("canvas");
      out.width = view.width;
      out.height = view.height;
      var c = out.getContext("2d");
      c.fillStyle = "#FFFFFF";
      c.fillRect(0, 0, out.width, out.height);
      c.drawImage(view, 0, 0);
    }
    out.toBlob(function (blob) {
      if (!blob) { say("<b>알림.</b> 이 브라우저에서 저장하지 못했습니다."); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = state.name + "-blur." + ext;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
    }, type, 0.92);
  }
  $("#dl-png").addEventListener("click", function () { save("image/png", "png"); });
  $("#dl-jpg").addEventListener("click", function () { save("image/jpeg", "jpg"); });

  render();
})();
