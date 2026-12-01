/* PDF 합치기 · 분할 · 이미지→PDF — pdf-lib로 브라우저 안에서만 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var PDFLib = window.PDFLib;
  var A4 = [595.28, 841.89];

  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1) + "MB";
    if (b >= 1024) return Math.round(b / 1024) + "KB";
    return b + "B";
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  }
  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  function say(msg, warn) {
    var n = $("#notice");
    if (!msg) { n.hidden = true; n.innerHTML = ""; return; }
    n.hidden = false;
    n.className = "notice" + (warn ? " static-note--warn" : "");
    n.innerHTML = "<span>" + msg + "</span>";
  }
  function busy(btn, on, text) {
    if (on) { btn.dataset.t = btn.textContent; btn.disabled = true; btn.textContent = text || "처리 중…"; }
    else { btn.disabled = false; if (btn.dataset.t) btn.textContent = btn.dataset.t; }
  }

  /* tabs */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
      say("");
    });
  });

  async function loadPdf(file) {
    var buf = await file.arrayBuffer();
    try {
      var doc = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: false, updateMetadata: false });
      return doc;
    } catch (e) {
      var msg = String(e && e.message || e);
      if (/encrypt|password/i.test(msg)) throw new Error("암호가 걸린 PDF는 열 수 없습니다");
      throw new Error("PDF를 읽지 못했습니다 (손상되었거나 PDF가 아닐 수 있습니다)");
    }
  }

  /* --------------------------------------------------------------- merge */
  var mergeItems = [];
  var seq = 0;

  function renderMerge() {
    var q = $("#queue-merge");
    q.innerHTML = mergeItems.map(function (it, i) {
      return '<div class="qitem" data-id="' + it.id + '">'
        + '<span class="qitem__no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span>"
        + '<span><span class="qitem__name">' + esc(it.file.name) + "</span>"
        + '<span class="qitem__meta">' + (it.pages ? it.pages + "쪽 · " : "") + fmtSize(it.file.size)
        + (it.error ? ' · <b style="color:var(--warn)">' + esc(it.error) + "</b>" : "") + "</span></span>"
        + '<span class="qstate ' + (it.pages ? "is-ok" : it.error ? "is-err" : "") + '">'
        + (it.pages ? "준비됨" : it.error ? "오류" : "읽는 중") + "</span>"
        + '<span class="qitem__acts">'
        + '<button type="button" data-act="up" data-id="' + it.id + '" aria-label="위로"' + (i === 0 ? " disabled" : "") + ">↑</button>"
        + '<button type="button" data-act="down" data-id="' + it.id + '" aria-label="아래로"' + (i === mergeItems.length - 1 ? " disabled" : "") + ">↓</button>"
        + '<button type="button" data-act="del" data-id="' + it.id + '" aria-label="빼기">×</button>'
        + "</span></div>";
    }).join("");
    var ready = mergeItems.filter(function (i) { return i.pages; });
    $("#sum-merge").hidden = mergeItems.length === 0;
    $("#m-count").textContent = ready.length + "개";
    $("#m-pages").textContent = ready.reduce(function (a, b) { return a + b.pages; }, 0) + "쪽";
    $("#m-size").textContent = mergeItems.length ? fmtSize(mergeItems.reduce(function (a, b) { return a + b.file.size; }, 0)) : "—";
    $("#m-run").disabled = ready.length < 1;
  }

  function addMerge(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
        say("<b>알림.</b> PDF 파일만 합칠 수 있습니다.", true);
        return;
      }
      var it = { id: ++seq, file: f, pages: 0, doc: null, error: "" };
      mergeItems.push(it);
      loadPdf(f).then(function (doc) {
        it.doc = doc;
        it.pages = doc.getPageCount();
        renderMerge();
      }).catch(function (err) {
        it.error = err.message;
        renderMerge();
      });
    });
    renderMerge();
  }

  $("#drop-merge").addEventListener("click", function () { $("#file-merge").click(); });
  $("#drop-merge").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file-merge").click(); }
  });
  $("#file-merge").addEventListener("change", function () {
    addMerge(this.files); this.value = "";
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    $("#drop-merge").addEventListener(ev, function (e) { e.preventDefault(); this.classList.add("is-over"); });
  });
  ["dragleave", "dragend"].forEach(function (ev) {
    $("#drop-merge").addEventListener(ev, function (e) { e.preventDefault(); this.classList.remove("is-over"); });
  });
  $("#drop-merge").addEventListener("drop", function (e) {
    e.preventDefault(); this.classList.remove("is-over");
    addMerge(e.dataTransfer.files);
  });

  $("#queue-merge").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-act]");
    if (!b) return;
    var id = parseInt(b.getAttribute("data-id"), 10);
    var i = mergeItems.findIndex(function (x) { return x.id === id; });
    if (i < 0) return;
    var act = b.getAttribute("data-act");
    if (act === "del") mergeItems.splice(i, 1);
    else if (act === "up" && i > 0) { var t = mergeItems[i - 1]; mergeItems[i - 1] = mergeItems[i]; mergeItems[i] = t; }
    else if (act === "down" && i < mergeItems.length - 1) { var t2 = mergeItems[i + 1]; mergeItems[i + 1] = mergeItems[i]; mergeItems[i] = t2; }
    renderMerge();
  });
  $("#m-clear").addEventListener("click", function () { mergeItems = []; say(""); renderMerge(); });

  $("#m-run").addEventListener("click", async function () {
    var items = mergeItems.filter(function (i) { return i.doc; });
    if (!items.length) return;
    busy(this, true, "합치는 중…");
    say("");
    try {
      var out = await PDFLib.PDFDocument.create();
      for (var k = 0; k < items.length; k++) {
        var pages = await out.copyPages(items[k].doc, items[k].doc.getPageIndices());
        pages.forEach(function (pg) { out.addPage(pg); });
      }
      var bytes = await out.save();
      save(new Blob([bytes], { type: "application/pdf" }), "merged-" + stamp() + ".pdf");
      say("<b>완료.</b> " + items.length + "개 파일, " + out.getPageCount() + "쪽을 합쳤습니다.");
    } catch (e) {
      say("<b>합치지 못했습니다.</b> " + esc(e.message || e), true);
    }
    busy(this, false);
  });

  /* --------------------------------------------------------------- split */
  var splitDoc = null, splitName = "", selected = new Set();

  function renderChips() {
    var n = splitDoc ? splitDoc.getPageCount() : 0;
    var chips = [];
    for (var i = 1; i <= n; i++) {
      chips.push('<button type="button" class="chip chip--page' + (selected.has(i) ? " is-on" : "")
        + '" data-p="' + i + '" aria-pressed="' + (selected.has(i) ? "true" : "false") + '">' + i + "</button>");
    }
    $("#sp-chips").innerHTML = chips.join("");
    $("#sp-sel").textContent = selected.size;
    $("#sp-total").textContent = n;
    $("#sp-run").disabled = selected.size === 0 || n > 300;
    $("#sp-zip").disabled = !splitDoc || n > 300;
    $("#sp-note").textContent = n > 300
      ? "300쪽을 넘는 PDF는 브라우저 메모리 때문에 나누지 못합니다. 범위를 나눠 여러 번 작업하세요."
      : "페이지를 누르면 파란색으로 선택됩니다. 선택한 페이지만 새 PDF로 뽑습니다.";
  }

  $("#drop-split").addEventListener("click", function () { $("#file-split").click(); });
  $("#drop-split").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file-split").click(); }
  });
  $("#file-split").addEventListener("change", function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (!f) return;
    splitName = (f.name || "document").replace(/\.[^.]+$/, "");
    say("");
    $("#sp-file").textContent = "· " + f.name;
    loadPdf(f).then(function (doc) {
      splitDoc = doc;
      selected = new Set();
      doc.getPageIndices().forEach(function (i) { selected.add(i + 1); });
      $("#split-body").hidden = false;
      $("#pane-split .drop").hidden = true;
      renderChips();
      var q = $("#sp-quick").querySelector('button[data-q="all"]');
      if (q) q.setAttribute("aria-pressed", "true");
    }).catch(function (err) {
      $("#split-body").hidden = true;
      say("<b>열지 못했습니다.</b> " + esc(err.message), true);
    });
  });

  $("#sp-chips").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-p]");
    if (!b) return;
    var n = parseInt(b.getAttribute("data-p"), 10);
    if (selected.has(n)) selected.delete(n); else selected.add(n);
    renderChips();
  });
  $("#sp-quick").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-q]");
    if (!b || !splitDoc) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    var q = b.getAttribute("data-q");
    selected = new Set();
    splitDoc.getPageIndices().forEach(function (i) {
      var p = i + 1;
      if (q === "all" || (q === "odd" && p % 2 === 1) || (q === "even" && p % 2 === 0)) selected.add(p);
    });
    renderChips();
  });
  $("#sp-range").addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || !splitDoc) return;
    var n = splitDoc.getPageCount();
    var set = new Set();
    String(this.value).split(",").forEach(function (part) {
      part = part.trim();
      if (!part) return;
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = Math.max(1, parseInt(m[1], 10)), b = Math.min(n, parseInt(m[2], 10));
        for (var i = a; i <= b; i++) set.add(i);
      } else if (/^\d+$/.test(part)) {
        var p = parseInt(part, 10);
        if (p >= 1 && p <= n) set.add(p);
      }
    });
    selected = set;
    renderChips();
  });

  $("#sp-run").addEventListener("click", async function () {
    if (!splitDoc || !selected.size) return;
    busy(this, true, "뽑는 중…");
    try {
      var idx = Array.from(selected).sort(function (a, b) { return a - b; }).map(function (p) { return p - 1; });
      var out = await PDFLib.PDFDocument.create();
      var pages = await out.copyPages(splitDoc, idx);
      pages.forEach(function (pg) { out.addPage(pg); });
      var bytes = await out.save();
      var name = idx.length === 1 ? splitName + "-p" + (idx[0] + 1) + ".pdf"
        : splitName + "-pages-" + idx.length + ".pdf";
      save(new Blob([bytes], { type: "application/pdf" }), name);
      say("<b>완료.</b> " + idx.length + "쪽을 새 PDF로 뽑았습니다.");
    } catch (e) {
      say("<b>뽑지 못했습니다.</b> " + esc(e.message || e), true);
    }
    busy(this, false);
  });

  $("#sp-zip").addEventListener("click", async function () {
    if (!splitDoc) return;
    var n = splitDoc.getPageCount();
    if (n > 300) { say("<b>300쪽이 넘습니다.</b> 범위를 나눠 작업해 주세요.", true); return; }
    busy(this, true, "나누는 중…");
    try {
      var entries = [];
      for (var i = 0; i < n; i++) {
        var out = await PDFLib.PDFDocument.create();
        var pages = await out.copyPages(splitDoc, [i]);
        pages.forEach(function (pg) { out.addPage(pg); });
        var bytes = await out.save();
        entries.push({ name: splitName + "-p" + String(i + 1).padStart(2, "0") + ".pdf", data: new Uint8Array(bytes) });
      }
      save(buildZip(entries), splitName + "-split-" + stamp() + ".zip");
      say("<b>완료.</b> " + n + "쪽을 각각 PDF로 나눠 ZIP으로 묶었습니다.");
    } catch (e) {
      say("<b>나누지 못했습니다.</b> " + esc(e.message || e), true);
    }
    busy(this, false);
  });

  /* -------------------------------------------------------------- images */
  var imgItems = [], imgSeq = 0;

  function renderImg() {
    $("#queue-img").innerHTML = imgItems.map(function (it, i) {
      return '<div class="qitem">'
        + '<span class="qitem__no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span>"
        + '<span><span class="qitem__name">' + esc(it.file.name) + "</span>"
        + '<span class="qitem__meta">' + (it.w ? it.w + " × " + it.h + " · " : "") + fmtSize(it.file.size) + "</span></span>"
        + '<span class="qstate ' + (it.w ? "is-ok" : "") + '">' + (it.w ? "준비됨" : "읽는 중") + "</span>"
        + '<span class="qitem__acts">'
        + '<button type="button" data-act="up" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ">↑</button>"
        + '<button type="button" data-act="down" data-i="' + i + '"' + (i === imgItems.length - 1 ? " disabled" : "") + ">↓</button>"
        + '<button type="button" data-act="del" data-i="' + i + '">×</button>'
        + "</span></div>";
    }).join("");
    $("#img-settings").hidden = imgItems.length === 0;
    $("#sum-img").hidden = imgItems.length === 0;
    $("#i-count").textContent = imgItems.filter(function (i) { return i.w; }).length + "장";
    $("#i-pages").textContent = imgItems.filter(function (i) { return i.w; }).length + "쪽";
    $("#i-run").disabled = !imgItems.some(function (i) { return i.w; });
  }

  function addImages(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) {
        say("<b>알림.</b> JPG·PNG만 PDF로 만들 수 있습니다. HEIC는 JPG로 변환한 뒤 사용해 주세요.", true);
        return;
      }
      var it = { file: f, w: 0, h: 0, bytes: null };
      imgItems.push(it);
      f.arrayBuffer().then(function (buf) {
        var u8 = new Uint8Array(buf);
        it.bytes = u8;
        var url = URL.createObjectURL(f);
        var img = new Image();
        img.onload = function () {
          it.w = img.naturalWidth; it.h = img.naturalHeight;
          URL.revokeObjectURL(url);
          renderImg();
        };
        img.onerror = function () { URL.revokeObjectURL(url); };
        img.src = url;
      });
    });
    renderImg();
  }

  $("#drop-img").addEventListener("click", function () { $("#file-img").click(); });
  $("#drop-img").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file-img").click(); }
  });
  $("#file-img").addEventListener("change", function () { addImages(this.files); this.value = ""; });
  ["dragenter", "dragover"].forEach(function (ev) {
    $("#drop-img").addEventListener(ev, function (e) { e.preventDefault(); this.classList.add("is-over"); });
  });
  ["dragleave", "dragend"].forEach(function (ev) {
    $("#drop-img").addEventListener(ev, function (e) { e.preventDefault(); this.classList.remove("is-over"); });
  });
  $("#drop-img").addEventListener("drop", function (e) {
    e.preventDefault(); this.classList.remove("is-over");
    addImages(e.dataTransfer.files);
  });
  $("#queue-img").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-act]");
    if (!b) return;
    var i = parseInt(b.getAttribute("data-i"), 10);
    var act = b.getAttribute("data-act");
    if (act === "del") imgItems.splice(i, 1);
    else if (act === "up" && i > 0) { var t = imgItems[i - 1]; imgItems[i - 1] = imgItems[i]; imgItems[i] = t; }
    else if (act === "down" && i < imgItems.length - 1) { var t2 = imgItems[i + 1]; imgItems[i + 1] = imgItems[i]; imgItems[i] = t2; }
    renderImg();
  });
  $("#i-clear").addEventListener("click", function () { imgItems = []; say(""); renderImg(); });

  var paper = "a4", margin = 0;
  $("#seg-paper").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-paper]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    paper = b.getAttribute("data-paper");
  });
  $("#seg-margin").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-margin]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    margin = parseFloat(b.getAttribute("data-margin"));
  });

  $("#i-run").addEventListener("click", async function () {
    var items = imgItems.filter(function (i) { return i.w; });
    if (!items.length) return;
    busy(this, true, "만드는 중…");
    try {
      var doc = await PDFLib.PDFDocument.create();
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        var isPng = /png$/i.test(it.file.type) || /\.png$/i.test(it.file.name);
        var img = isPng ? await doc.embedPng(it.bytes) : await doc.embedJpg(it.bytes);
        var pw, ph;
        if (paper === "fit") {
          if (it.h >= it.w) { ph = 842; pw = 842 * it.w / it.h; }
          else { pw = 842; ph = 842 * it.h / it.w; }
        } else if (paper === "a4l") { pw = A4[1]; ph = A4[0]; }
        else { pw = A4[0]; ph = A4[1]; }
        var page = doc.addPage([pw, ph]);
        var boxW = pw - margin * 2, boxH = ph - margin * 2;
        var scale = Math.min(boxW / img.width, boxH / img.height);
        var w = img.width * scale, h = img.height * scale;
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      }
      var bytes = await doc.save();
      save(new Blob([bytes], { type: "application/pdf" }), "images-" + stamp() + ".pdf");
      say("<b>완료.</b> 사진 " + items.length + "장을 PDF " + items.length + "쪽으로 만들었습니다.");
    } catch (e) {
      say("<b>만들지 못했습니다.</b> " + esc(e.message || e), true);
    }
    busy(this, false);
  });

  /* ---------------------------------------------------------- zip (store) */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function buildZip(entries) {
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var enc = new TextEncoder();
    var parts = [], central = [], offset = 0;
    entries.forEach(function (f) {
      var nameBytes = enc.encode(f.name);
      var crc = crc32(f.data);
      var local = new Uint8Array(30 + nameBytes.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, dosTime, true);
      dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, f.data.length, true);
      dv.setUint32(22, f.data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, f.data);

      var c = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(c.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, f.data.length, true);
      cv.setUint32(24, f.data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      c.set(nameBytes, 46);
      central.push(c);
      offset += local.length + f.data.length;
    });
    var cdSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end]), { type: "application/zip" });
  }

  renderMerge(); renderImg();
})();
