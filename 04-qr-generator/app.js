/* QR 생성기 — 100% 브라우저 로컬 처리 (입력값 전송 없음) */
(function () {
  "use strict";

  if (typeof qrcode === "function" && qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs["UTF-8"]) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  }

  var $ = function (s) { return document.querySelector(s); };
  var canvas = $("#qr-canvas");
  var ctx = canvas.getContext("2d");
  var state = { kind: "url", ec: "M", size: 512, margin: 4, fg: "#0F172A", trans: false, qr: null, text: "" };

  function escWifi(s) {
    return String(s).replace(/([\\;,":])/g, "\\$1");
  }
  function bytes(s) { return new TextEncoder().encode(s).length; }

  function content() {
    if (state.kind === "url") {
      var u = $("#q-url").value.trim();
      if (!u) return "";
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u) && !/^\/\//.test(u)) u = "https://" + u;
      return u;
    }
    if (state.kind === "text") return $("#q-text").value;
    var ssid = $("#w-ssid").value;
    if (!ssid) return "";
    var enc = $("#w-enc").value;
    var pass = $("#w-pass").value;
    var hid = $("#w-hidden").checked ? "H:true;" : "";
    return "WIFI:T:" + enc + ";S:" + escWifi(ssid) + ";P:" + (enc === "nopass" ? "" : escWifi(pass)) + ";" + hid + ";";
  }

  function draw(qr, total, cell, size) {
    var bg = state.trans ? null : "#FFFFFF";
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size); }
    ctx.fillStyle = state.fg;
    var n = qr.getModuleCount();
    var ox = Math.round((size - cell * total) / 2) + cell * state.margin;
    var oy = ox;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
  }

  function svgString(qr) {
    var n = qr.getModuleCount();
    var m = state.margin;
    var total = n + m * 2;
    var parts = [];
    for (var r = 0; r < n; r++) {
      var c = 0;
      while (c < n) {
        if (!qr.isDark(r, c)) { c++; continue; }
        var start = c;
        while (c < n && qr.isDark(r, c)) c++;
        parts.push("M" + (start + m) + " " + (r + m) + "h" + (c - start) + "v1h-" + (c - start) + "z");
      }
    }
    var bg = state.trans ? "" : '<rect width="' + total + '" height="' + total + '" fill="#FFFFFF"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + state.size + '" height="' + state.size +
      '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img" aria-label="QR 코드">' +
      bg + '<path fill="' + state.fg + '" d="' + parts.join("") + '"/></svg>';
  }

  var timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(render, 160); }

  function render() {
    var text = content();
    state.text = text;
    var why = $("#qr-why");
    var cap = $("#qr-cap");

    if (!text) {
      canvas.width = state.size; canvas.height = state.size;
      ctx.clearRect(0, 0, state.size, state.size);
      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(0, 0, state.size, state.size);
      $("#qr-ver").textContent = "—";
      $("#qr-mod").textContent = "—";
      $("#qr-bytes").textContent = "—";
      $("#qr-content").textContent = "—";
      $("#q-png").disabled = true;
      $("#q-svg").disabled = true;
      $("#q-copy").disabled = true;
      why.textContent = state.kind === "wifi" ? "와이파이 이름을 입력하면 QR이 만들어집니다." : "내용을 입력하면 바로 QR이 만들어집니다.";
      return;
    }

    var qr;
    try {
      qr = qrcode(0, state.ec);
      qr.addData(text);
      qr.make();
    } catch (e) {
      $("#q-png").disabled = true;
      $("#q-svg").disabled = true;
      why.innerHTML = "<b>내용이 너무 깁니다.</b> 이 오류정정 수준(" + state.ec + ")에서 담을 수 있는 길이를 넘었습니다. 내용을 줄이거나 오류정정을 L로 낮춰 보세요.";
      return;
    }

    state.qr = qr;
    var n = qr.getModuleCount();
    var total = n + state.margin * 2;
    var cell = Math.max(1, Math.floor(state.size / total));
    draw(qr, total, cell, state.size);

    $("#qr-ver").textContent = qr.getModuleCount() + " (" + n + "×" + n + ")";
    $("#qr-mod").textContent = n + " × " + n;
    $("#qr-bytes").textContent = bytes(text) + " 바이트";
    $("#qr-content").textContent = text;
    cap.textContent = state.size + "px · " + state.ec + " · 여백 " + state.margin;
    $("#q-png").disabled = false;
    $("#q-svg").disabled = false;
    $("#q-copy").disabled = false;
    why.textContent = n + "×" + n + " 모듈 · " + state.ec + " 수준은 코드 일부가 가려져도 읽힙니다. 인쇄 전에 카메라로 한 번 찍어 확인하세요.";
  }

  /* ---------------------------------------------------------------- events */
  $("#seg-kind").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-kind]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    state.kind = b.getAttribute("data-kind");
    $("#f-url").hidden = state.kind !== "url";
    $("#f-text").hidden = state.kind !== "text";
    $("#f-wifi").hidden = state.kind !== "wifi";
    render();
    var f = state.kind === "url" ? $("#q-url") : state.kind === "text" ? $("#q-text") : $("#w-ssid");
    if (f) f.focus();
  });

  $("#seg-ec").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-ec]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    state.ec = b.getAttribute("data-ec");
    render();
  });

  $("#q-size").addEventListener("change", function () { state.size = parseInt(this.value, 10); render(); });
  $("#q-margin").addEventListener("change", function () { state.margin = parseInt(this.value, 10); render(); });
  $("#sw-fg").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-c]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    state.fg = b.getAttribute("data-c");
    render();
  });
  $("#q-trans").addEventListener("change", function () { state.trans = this.checked; render(); });
  ["q-url", "q-text", "w-ssid", "w-pass"].forEach(function (id) {
    var el = document.getElementById(id);
    el.addEventListener("input", schedule);
  });
  $("#w-enc").addEventListener("change", function () {
    $("#w-pass").disabled = this.value === "nopass";
    render();
  });
  $("#w-hidden").addEventListener("change", render);

  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }
  $("#q-png").addEventListener("click", function () {
    canvas.toBlob(function (b) {
      if (b) save(b, "qr-" + state.size + ".png");
    }, "image/png");
  });
  $("#q-svg").addEventListener("click", function () {
    if (!state.qr) return;
    save(new Blob([svgString(state.qr)], { type: "image/svg+xml" }), "qr-" + state.size + ".svg");
  });
  $("#q-copy").addEventListener("click", function () {
    var t = state.text;
    var btn = this;
    function done() { btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = "내용 복사"; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () {});
    } else {
      var ta = document.createElement("textarea");
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }
  });

  render();
})();
