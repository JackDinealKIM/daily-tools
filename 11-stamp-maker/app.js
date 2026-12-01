/* 전자도장 · 서명 PNG — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }

  /* ------------------------------------------------------------- 도장 */
  var st = { name: "홍길동", shape: "circle", color: "#C0322B", size: 300, weight: 0.045 };
  var ST_FONT = '"Batang", "바탕", "AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", serif';

  function drawStamp() {
    var cv = $("#st-canvas");
    var c = cv.getContext("2d");
    var s = st.size;
    cv.width = s; cv.height = s;
    c.clearRect(0, 0, s, s);
    c.strokeStyle = st.color;
    c.fillStyle = st.color;
    c.lineJoin = "miter";

    var lw = Math.max(2, s * st.weight);
    var pad = s * 0.075;
    c.lineWidth = lw;

    if (st.shape === "circle") {
      c.beginPath();
      c.arc(s / 2, s / 2, s / 2 - pad - lw / 2, 0, Math.PI * 2);
      c.stroke();
    } else if (st.shape === "square") {
      c.strokeRect(pad + lw / 2, pad + lw / 2, s - (pad + lw / 2) * 2, s - (pad + lw / 2) * 2);
    } else {
      var r = s * 0.16, x0 = pad + lw / 2, y0 = x0, w = s - x0 * 2;
      c.beginPath();
      c.moveTo(x0 + r, y0);
      c.lineTo(x0 + w - r, y0);
      c.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
      c.lineTo(x0 + w, y0 + w - r);
      c.quadraticCurveTo(x0 + w, y0 + w, x0 + w - r, y0 + w);
      c.lineTo(x0 + r, y0 + w);
      c.quadraticCurveTo(x0, y0 + w, x0, y0 + w - r);
      c.lineTo(x0, y0 + r);
      c.quadraticCurveTo(x0, y0, x0 + r, y0);
      c.closePath();
      c.stroke();
    }

    var chars = Array.from((st.name || "").trim());
    if (!chars.length) return;
    c.textAlign = "center";
    c.textBaseline = "middle";

    var inner = s - pad * 2;
    if (chars.length === 1) {
      c.font = "bold " + Math.round(inner * 0.55) + "px " + ST_FONT;
      c.fillText(chars[0], s / 2, s / 2 + s * 0.01);
    } else if (chars.length <= 3) {
      var cellH = inner / chars.length;
      var fs = Math.min(cellH * 0.82, s * 0.34);
      c.font = "bold " + Math.round(fs) + "px " + ST_FONT;
      chars.forEach(function (ch, i) {
        c.fillText(ch, s / 2, pad + cellH * (i + 0.5) + s * 0.008);
      });
    } else {
      var cell = inner / 2;
      var f2 = Math.min(cell * 0.78, s * 0.30);
      c.font = "bold " + Math.round(f2) + "px " + ST_FONT;
      var pos = [
        [s / 2 + cell / 2, pad + cell / 2],
        [s / 2 + cell / 2, pad + cell * 1.5],
        [s / 2 - cell / 2, pad + cell / 2],
        [s / 2 - cell / 2, pad + cell * 1.5]
      ];
      chars.slice(0, 4).forEach(function (ch, i) {
        c.fillText(ch, pos[i][0], pos[i][1] + s * 0.008);
      });
    }
  }

  $("#st-name").addEventListener("input", function () {
    st.name = this.value;
    drawStamp();
  });
  $("#seg-shape").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-shape]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    st.shape = b.getAttribute("data-shape");
    drawStamp();
  });
  $("#seg-ink").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-c]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    st.color = b.getAttribute("data-c");
    drawStamp();
  });
  $("#st-size").addEventListener("change", function () { st.size = parseInt(this.value, 10); drawStamp(); });
  $("#st-weight").addEventListener("change", function () { st.weight = parseFloat(this.value); drawStamp(); });
  $("#st-dl").addEventListener("click", function () {
    var name = (st.name || "stamp").trim() || "stamp";
    $("#st-canvas").toBlob(function (b) {
      if (b) save(b, "도장-" + name + ".png");
    }, "image/png");
  });

  /* ------------------------------------------------------------- 서명 */
  var sg = { strokes: [], cur: null, width: 4, color: "#0F172A" };
  var sc = $("#sg-canvas");
  var sctx = sc.getContext("2d");

  function redrawSign() {
    sctx.clearRect(0, 0, sc.width, sc.height);
    sctx.lineCap = "round";
    sctx.lineJoin = "round";
    sctx.strokeStyle = sg.color;
    sg.strokes.forEach(function (stroke) {
      sctx.lineWidth = stroke.w;
      sctx.beginPath();
      stroke.pts.forEach(function (p, i) {
        if (i === 0) sctx.moveTo(p[0], p[1]);
        else sctx.lineTo(p[0], p[1]);
      });
      if (stroke.pts.length === 1) {
        sctx.lineTo(stroke.pts[0][0] + 0.1, stroke.pts[0][1] + 0.1);
      }
      sctx.stroke();
    });
  }

  function spt(e) {
    var r = sc.getBoundingClientRect();
    return [
      (e.clientX - r.left) * (sc.width / r.width),
      (e.clientY - r.top) * (sc.height / r.height)
    ];
  }
  sc.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    sc.setPointerCapture(e.pointerId);
    sg.cur = { w: sg.width, pts: [spt(e)] };
    sg.strokes.push(sg.cur);
    redrawSign();
  });
  sc.addEventListener("pointermove", function (e) {
    if (!sg.cur) return;
    e.preventDefault();
    var pts = sg.cur.pts;
    var p = spt(e);
    var last = pts[pts.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 1.5) return;
    pts.push(p);
    sctx.lineWidth = sg.cur.w;
    sctx.strokeStyle = sg.color;
    sctx.beginPath();
    sctx.moveTo(last[0], last[1]);
    sctx.lineTo(p[0], p[1]);
    sctx.stroke();
  });
  function endSign() { sg.cur = null; }
  sc.addEventListener("pointerup", endSign);
  sc.addEventListener("pointercancel", endSign);
  sc.addEventListener("pointerleave", endSign);

  $("#sg-width").addEventListener("input", function () {
    sg.width = parseInt(this.value, 10);
    $("#sg-width-val").textContent = String(sg.width);
  });
  $("#sg-ink").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-c]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    sg.color = b.getAttribute("data-c");
    redrawSign();
  });
  $("#sg-undo").addEventListener("click", function () {
    sg.strokes.pop();
    redrawSign();
  });
  $("#sg-clear").addEventListener("click", function () {
    sg.strokes = [];
    redrawSign();
  });
  $("#sg-dl").addEventListener("click", function () {
    var data = sctx.getImageData(0, 0, sc.width, sc.height).data;
    var minX = sc.width, minY = sc.height, maxX = -1, maxY = -1;
    for (var y = 0; y < sc.height; y++) {
      for (var x = 0; x < sc.width; x++) {
        if (data[(y * sc.width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) {
      alert("먼저 서명을 그려 주세요.");
      return;
    }
    var pad = 16;
    var w = Math.min(sc.width - minX, maxX - minX + 1) + pad * 2;
    var h = Math.min(sc.height - minY, maxY - minY + 1) + pad * 2;
    var out = document.createElement("canvas");
    out.width = w; out.height = h;
    out.getContext("2d").drawImage(sc, minX - pad, minY - pad, w, h, 0, 0, w, h);
    out.toBlob(function (b) { if (b) save(b, "서명.png"); }, "image/png");
  });

  drawStamp();
})();
