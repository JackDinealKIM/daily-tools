/* 이미지 세탁기 — 100% 브라우저 로컬 처리 (업로드 없음) */
(function () {
  "use strict";

  var MAX_FILES = 30;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  var state = {
    items: [],
    seq: 0,
    run: 0,
    settings: { width: 0, custom: 1600, format: "webp", quality: 82 }
  };

  var el = {
    drop: $("#drop"),
    input: $("#file-input"),
    list: $("#filelist"),
    summary: $("#summary"),
    notice: $("#notice"),
    stCount: $("#st-count"),
    stBefore: $("#st-before"),
    stAfter: $("#st-after"),
    stSaving: $("#st-saving"),
    zip: $("#zip-btn"),
    clear: $("#clear-btn"),
    quality: $("#quality"),
    qualityVal: $("#quality-val"),
    qualityNote: $("#quality-note"),
    formatNote: $("#format-note"),
    segWidth: $("#seg-width"),
    segFormat: $("#seg-format"),
    customWrap: $("#custom-wrap"),
    customWidth: $("#custom-width")
  };

  /* ---------------------------------------------------------------- utils */
  function fmtSize(b) {
    if (!isFinite(b) || b < 0) return "—";
    if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 1 : 2) + "MB";
    if (b >= 1024) return Math.round(b / 1024) + "KB";
    return b + "B";
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function tick() { return new Promise(function (r) { setTimeout(r, 16); }); }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function keyOf(s) { return s.width + "|" + s.format + "|" + s.quality; }

  /* ------------------------------------------------------- metadata parse */
  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8, 11: 4, 12: 8 };
  var TAGS = {
    0x00FE: "서브파일 형식", 0x0100: "가로 크기", 0x0101: "세로 크기", 0x010E: "이미지 설명",
    0x010F: "제조사", 0x0110: "기기 모델", 0x0112: "회전 정보", 0x011A: "가로 해상도",
    0x011B: "세로 해상도", 0x0128: "해상도 단위", 0x0131: "소프트웨어", 0x0132: "수정 일시",
    0x013B: "작성자", 0x8298: "저작권", 0x829A: "노출 시간", 0x829D: "조리개 값",
    0x8822: "노출 프로그램", 0x8827: "ISO", 0x9000: "EXIF 버전", 0x9003: "촬영 일시",
    0x9004: "디지털화 일시", 0x9010: "시간대", 0x9201: "셔터 속도", 0x9202: "조리개",
    0x9204: "노출 보정", 0x9205: "최대 조리개", 0x9207: "측광 방식", 0x9208: "광원",
    0x9209: "플래시", 0x920A: "초점 거리", 0x927C: "메이커노트", 0x9286: "사용자 주석",
    0x9290: "초 이하(원본)", 0x9291: "초 이하", 0x9292: "초 이하(디지털)", 0xA000: "색 공간",
    0xA002: "가로 픽셀", 0xA003: "세로 픽셀", 0xA217: "센서 방식", 0xA402: "노출 모드",
    0xA403: "화이트밸런스", 0xA405: "35mm 환산", 0xA406: "장면 종류", 0xA430: "촬영자",
    0xA431: "본문 이름", 0xA432: "렌즈 스펙", 0xA433: "렌즈 제조사", 0xA434: "렌즈 모델"
  };
  var GPS_TAGS = {
    0: "GPS 버전", 1: "위도 기준", 2: "위도", 3: "경도 기준", 4: "경도",
    5: "고도 기준", 6: "고도", 7: "GPS 시간", 8: "위성", 29: "촬영일"
  };

  function startsWith(bytes, start, str) {
    if (start + str.length > bytes.length) return false;
    for (var i = 0; i < str.length; i++) if (bytes[start + i] !== str.charCodeAt(i)) return false;
    return true;
  }
  function ascii(bytes, start, len) {
    var s = "";
    var end = Math.min(bytes.length, start + len);
    for (var i = start; i < end; i++) {
      var c = bytes[i];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
  function u32be(bytes, o) {
    return ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  }
  function u32le(bytes, o) {
    return (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  }
  function sniff(bytes) {
    if (bytes.length > 3 && bytes[0] === 0xFF && bytes[1] === 0xD8) return "jpeg";
    if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E) return "png";
    if (bytes.length > 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
    return null;
  }
  function blankMeta(format) {
    return { format: format, tags: [], count: 0, gps: null, camera: "", date: "", hasExif: false };
  }
  function fmtRational(v) {
    if (Array.isArray(v)) return v.map(function (x) { return Math.round(x * 100) / 100; }).join(" / ");
    return String(Math.round(v * 100) / 100);
  }

  function readTiff(bytes, base, out) {
    if (base + 8 > bytes.length) return;
    var le = bytes[base] === 0x49 && bytes[base + 1] === 0x49;
    if (!le && !(bytes[base] === 0x4D && bytes[base + 1] === 0x4D)) return;
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var u16 = function (o) { return dv.getUint16(o, le); };
    var u32 = function (o) { return dv.getUint32(o, le); };
    if (u16(base + 2) !== 0x002A) return;
    var seen = {};
    var push = function (tag, label, value) {
      if (value === null || value === undefined || value === "") return;
      out.tags.push({ k: label, v: String(value).slice(0, 160) });
    };
    function entries(off) {
      if (!off || off + 2 > bytes.length || seen[off]) return [];
      seen[off] = 1;
      var count = u16(base + off);
      if (count > 300) return [];
      var list = [];
      for (var i = 0; i < count; i++) {
        var e = base + off + 2 + i * 12;
        if (e + 12 > bytes.length) break;
        list.push({ tag: u16(e), type: u16(e + 2), num: u32(e + 4), at: e });
      }
      return list;
    }
    function value(en) {
      var size = TYPE_SIZE[en.type];
      if (!size) return null;
      var total = size * en.num;
      var off = en.at + 8;
      if (total > 4) off = base + u32(en.at + 8);
      if (off < 0 || off + Math.min(total, 4) > bytes.length) return null;
      var i, n = Math.min(en.num, 8);
      if (en.type === 2) return ascii(bytes, off, en.num).trim();
      if (en.type === 1 || en.type === 7) {
        if (en.num > 64) return "(" + en.num + "바이트)";
        for (i = 0; i < n; i++) if (bytes[off + i]) return en.num === 1 ? bytes[off] : "0x" + bytes[off].toString(16).padStart(2, "0");
        return null;
      }
      if (en.type === 3) {
        var a = [];
        for (i = 0; i < n && off + i * 2 + 2 <= bytes.length; i++) a.push(u16(off + i * 2));
        return a.length === 1 ? a[0] : a;
      }
      if (en.type === 4 || en.type === 9) {
        var b = [];
        for (i = 0; i < n && off + i * 4 + 4 <= bytes.length; i++) b.push(u32(off + i * 4));
        return b.length === 1 ? b[0] : b;
      }
      if (en.type === 5 || en.type === 10) {
        var r = [];
        for (i = 0; i < n && off + i * 8 + 8 <= bytes.length; i++) {
          var num = u32(off + i * 8), den = u32(off + i * 8 + 4);
          r.push(den ? num / den : 0);
        }
        return r.length === 1 ? r[0] : r;
      }
      return null;
    }

    var ifd0 = u32(base + 4);
    var e0 = entries(ifd0);
    var ptrExif = 0, ptrGps = 0;
    var make = "", model = "", date = "", dateOrig = "";
    e0.forEach(function (en) {
      if (en.tag === 0x8769) { ptrExif = u32(en.at + 8); return; }
      if (en.tag === 0x8825) { ptrGps = u32(en.at + 8); return; }
      var v = value(en);
      if (en.tag === 0x010F) make = v || "";
      if (en.tag === 0x0110) model = v || "";
      if (en.tag === 0x0132) date = v || "";
      if (en.tag === 0x0131) push(en.tag, TAGS[en.tag], v);
      if (en.tag === 0x0112) push(en.tag, TAGS[en.tag], v);
      if (en.tag === 0x010E) push(en.tag, TAGS[en.tag], v);
      if (en.tag === 0x013B) push(en.tag, TAGS[en.tag], v);
      if (en.tag === 0x8298) push(en.tag, TAGS[en.tag], v);
      if (en.tag === 0x0100 || en.tag === 0x0101) push(en.tag, TAGS[en.tag], v);
    });
    if (make || model) out.camera = (make + " " + model).replace(/\s+/g, " ").trim();

    if (ptrExif) {
      entries(ptrExif).forEach(function (en) {
        var v = value(en);
        if (en.tag === 0x9003) dateOrig = v || "";
        if ([0x829A, 0x829D, 0x8827, 0x9003, 0x9004, 0x9204, 0x9209, 0x920A, 0xA002, 0xA003, 0xA434, 0xA431].indexOf(en.tag) >= 0) {
          push(en.tag, TAGS[en.tag], en.tag === 0x829A || en.tag === 0x829D || en.tag === 0x9204 || en.tag === 0x920A ? fmtRational(v) : v);
        } else if (en.tag === 0x927C) {
          push(en.tag, TAGS[en.tag], en.num + "바이트");
        }
      });
    }
    out.date = dateOrig || date;

    if (ptrGps) {
      var g = {};
      entries(ptrGps).forEach(function (en) { g[en.tag] = value(en); });
      var lat = g[2], lng = g[4];
      if (Array.isArray(lat) && lat.length >= 3 && Array.isArray(lng) && lng.length >= 3) {
        var latD = lat[0] + lat[1] / 60 + lat[2] / 3600;
        var lngD = lng[0] + lng[1] / 60 + lng[2] / 3600;
        if (g[1] === "S") latD = -latD;
        if (g[3] === "W") lngD = -lngD;
        out.gps = { lat: latD, lng: lngD };
        push("gps-lat", "GPS 위도", latD.toFixed(6));
        push("gps-lng", "GPS 경도", lngD.toFixed(6));
      }
      Object.keys(g).forEach(function (k) {
        if (k === "2" || k === "4" || k === "1" || k === "3") return;
        if (GPS_TAGS[k]) push("gps" + k, GPS_TAGS[k], Array.isArray(g[k]) ? fmtRational(g[k]) : g[k]);
      });
    }
  }

  function parseJpeg(bytes) {
    var out = blankMeta("JPEG");
    var i = 2, xmp = 0;
    while (i + 4 <= bytes.length) {
      if (bytes[i] !== 0xFF) { i++; continue; }
      var marker = bytes[i + 1];
      if (marker === 0xFF) { i++; continue; }
      if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
      if (marker === 0xD9 || marker === 0xDA) break;
      var len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2) break;
      var seg = i + 4;
      if (marker === 0xE1 && len >= 8 && startsWith(bytes, seg, "Exif")) {
        out.hasExif = true;
        var base = bytes[seg + 4] === 0 && bytes[seg + 5] === 0 ? seg + 6 : seg + 4;
        readTiff(bytes, base, out);
      } else if (marker === 0xE1 && len > 30 && startsWith(bytes, seg, "http://ns.adobe.com/xap")) {
        xmp++;
      }
      i += 2 + len;
    }
    if (xmp) out.tags.push({ k: "XMP", v: "XMP 패킷 " + xmp + "개" });
    out.count = out.tags.length;
    return out;
  }

  function parsePng(bytes) {
    var out = blankMeta("PNG");
    var i = 8;
    while (i + 8 <= bytes.length) {
      var len = u32be(bytes, i);
      var type = ascii(bytes, i + 4, 4);
      var data = i + 8;
      if (len > bytes.length) break;
      if (type === "eXIf") {
        out.hasExif = true;
        readTiff(bytes, data, out);
      } else if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
        var key = ascii(bytes, data, Math.min(len, 80));
        out.tags.push({ k: "PNG " + type, v: key || "(텍스트)" });
      } else if (type === "tIME") {
        out.tags.push({ k: "PNG tIME", v: "수정 시각" });
      } else if (type === "IEND") {
        break;
      }
      i += 12 + len;
    }
    out.count = out.tags.length;
    return out;
  }

  function parseWebp(bytes) {
    var out = blankMeta("WEBP");
    var i = 12;
    while (i + 8 <= bytes.length) {
      var type = ascii(bytes, i, 4);
      var len = u32le(bytes, i + 4);
      var data = i + 8;
      if (type === "EXIF") {
        out.hasExif = true;
        var base = startsWith(bytes, data, "Exif") ? data + 6 : data;
        readTiff(bytes, base, out);
      } else if (type === "XMP ") {
        out.tags.push({ k: "XMP", v: "XMP 패킷" });
      }
      i += 8 + len + (len % 2);
    }
    out.count = out.tags.length;
    return out;
  }

  function parseMetadata(bytes) {
    var fmt = sniff(bytes);
    if (fmt === "jpeg") return parseJpeg(bytes);
    if (fmt === "png") return parsePng(bytes);
    if (fmt === "webp") return parseWebp(bytes);
    var empty = blankMeta(fmt || "알 수 없음");
    return empty;
  }

  /* ----------------------------------------------------------- processing */
  function getWidth() {
    var s = state.settings;
    if (s.width === "custom") return clamp(parseInt(s.custom, 10) || 1600, 120, 8000);
    return s.width;
  }
  function snapshot() {
    return { width: getWidth(), format: state.settings.format, quality: state.settings.quality };
  }

  function outExt(format) {
    return format === "jpeg" ? "jpg" : format;
  }

  function assignNames() {
    var used = {};
    state.items.forEach(function (it) {
      if (!it.out) return;
      var base = (it.file.name || "image").replace(/\.[^.]+$/, "") || "image";
      var ext = outExt(it.out.format);
      var name = base + "-clean." + ext;
      if (used[name]) {
        var n = 2;
        while (used[base + "-clean-" + n + "." + ext]) n++;
        name = base + "-clean-" + n + "." + ext;
      }
      used[name] = 1;
      it.out.name = name;
    });
  }

  async function processItem(item, snap) {
    var bitmap;
    try {
      bitmap = await createImageBitmap(item.file);
    } catch (e) {
      throw new Error("이 브라우저가 이 사진을 읽지 못했습니다 (HEIC·RAW는 지원하지 않습니다)");
    }
    var scale = snap.width > 0 && bitmap.width > snap.width ? snap.width / bitmap.width : 1;
    var w = Math.max(1, Math.round(bitmap.width * scale));
    var h = Math.max(1, Math.round(bitmap.height * scale));
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      if (bitmap.close) bitmap.close();
      throw new Error("이 브라우저에서 캔버스를 만들지 못했습니다");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    var mime = snap.format === "png" ? "image/png" : snap.format === "jpeg" ? "image/jpeg" : "image/webp";
    if (mime === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    if (bitmap.close) bitmap.close();

    var blob = await new Promise(function (res) {
      canvas.toBlob(res, mime, snap.quality / 100);
    });
    if (!blob) throw new Error("이 브라우저에서 " + snap.format.toUpperCase() + " 저장을 지원하지 않습니다");
    var buf = await blob.arrayBuffer();
    var bytes = new Uint8Array(buf);
    var check = parseMetadata(bytes);
    var actual = blob.type === "image/png" ? "png"
      : blob.type === "image/jpeg" ? "jpeg"
      : blob.type === "image/webp" ? "webp" : snap.format;
    item.out = {
      blob: blob,
      bytes: bytes,
      w: w,
      h: h,
      size: blob.size,
      meta: check,
      format: actual,
      wanted: snap.format,
      key: keyOf(snap),
      name: ""
    };
  }

  async function processAll() {
    var run = ++state.run;
    var snap = snapshot();
    var key = keyOf(snap);
    renderSummary();
    for (var i = 0; i < state.items.length; i++) {
      var item = state.items[i];
      if (item.status === "done" && item.out && item.out.key === key) continue;
      item.status = "working";
      item.out = null;
      renderList();
      await tick();
      if (run !== state.run) return;
      try {
        await processItem(item, snap);
        item.status = "done";
        item.error = "";
      } catch (err) {
        item.status = "error";
        item.error = (err && err.message) || "변환하지 못했습니다";
      }
      if (run !== state.run) return;
      renderList();
      renderSummary();
    }
    renderList();
    renderSummary();
  }

  var timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(function () { processAll(); }, 200);
  }

  /* ---------------------------------------------------------------- files */
  function isSupported(file) {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return true;
    return /\.(jpe?g|png|webp)$/i.test(file.name || "");
  }

  function readBefore(item) {
    var file = item.file;
    var dims = new Promise(function (res) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { res({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url); };
      img.onerror = function () { res(null); URL.revokeObjectURL(url); };
      img.src = url;
    });
    return Promise.all([file.arrayBuffer(), dims]).then(function (r) {
      var bytes = new Uint8Array(r[0]);
      var meta = parseMetadata(bytes);
      item.src = { size: file.size, type: file.type, w: r[1] ? r[1].w : 0, h: r[1] ? r[1].h : 0, meta: meta };
      renderList();
    }).catch(function () {
      item.src = { size: file.size, type: file.type, w: 0, h: 0, meta: blankMeta("") };
      renderList();
    });
  }

  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    var rejected = 0, overflow = 0, added = 0;
    files.forEach(function (f) {
      if (!isSupported(f)) { rejected++; return; }
      if (state.items.length >= MAX_FILES) { overflow++; return; }
      state.items.push({
        id: ++state.seq,
        file: f,
        status: "pending",
        out: null,
        src: null,
        metaOpen: false,
        error: ""
      });
      added++;
    });
    var last = state.items[state.items.length - 1];
    state.items.forEach(function (it) { if (!it.src && it.status === "pending") readBefore(it); });

    var msg = [];
    if (rejected) msg.push("JPG·PNG·WebP가 아닌 파일 " + rejected + "개는 제외했습니다.");
    if (overflow) msg.push("한 번에 " + MAX_FILES + "장까지 처리합니다. " + overflow + "개는 제외했습니다.");
    if (msg.length) {
      el.notice.hidden = false;
      el.notice.innerHTML = "<span><b>알림.</b> " + esc(msg.join(" ")) + "</span>";
    } else {
      el.notice.hidden = true;
      el.notice.innerHTML = "";
    }
    if (added) {
      renderList();
      renderSummary();
      schedule();
    }
    return last;
  }

  /* ---------------------------------------------------------------- render */
  function metaSummary(item) {
    var m = item.src && item.src.meta;
    if (!m) return "원본 정보를 읽는 중";
    if (!m.count) return "메타데이터 없음";
    var bits = [];
    if (m.gps) bits.push('<span class="warn">위치 포함</span>');
    bits.push("EXIF " + m.count + "개");
    return bits.join(" · ");
  }
  function metaLine(item) {
    var m = item.src && item.src.meta;
    if (!m) return "";
    var out = [];
    if (m.camera) out.push(esc(m.camera));
    if (m.date) out.push(esc(m.date.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3")));
    if (m.gps) out.push("GPS " + m.gps.lat.toFixed(5) + ", " + m.gps.lng.toFixed(5));
    return out.join(" · ");
  }

  function renderList() {
    assignNames();
    var html = state.items.map(function (it) {
      var src = it.src;
      var beforeSize = src ? fmtSize(src.size) : "—";
      var beforeDims = src && src.w ? src.w + " × " + src.h : "—";
      var metaList = "";
      if (src && src.meta && src.meta.tags.length) {
        metaList = '<div class="meta-list"' + (it.metaOpen ? "" : " hidden") + ">"
          + src.meta.tags.slice(0, 40).map(function (t) {
            return '<div><span class="mk">' + esc(t.k) + '</span><span class="mv">' + esc(t.v) + "</span></div>";
          }).join("")
          + "</div>";
      }
      var toggle = src && src.meta && src.meta.tags.length
        ? '<button type="button" class="meta-toggle" data-act="meta" data-id="' + it.id + '">'
          + (it.metaOpen ? "메타데이터 접기" : "메타데이터 전체 보기 (" + src.meta.count + ")") + "</button>"
        : "";

      var out = it.out;
      var outCell = "";
      if (out) {
        var clean = out.meta.count === 0;
        outCell = '<div class="cell__dims">' + out.w + " × " + out.h + "</div>"
          + '<div class="cell__size">' + fmtSize(out.size) + "</div>"
          + '<div class="cell__meta">'
          + (clean
            ? '<span class="clean">메타데이터 0개</span> · EXIF·GPS·촬영정보 없음 (결과 파일 재검사)'
            : '<span class="warn">메타데이터 ' + out.meta.count + "개 남음</span> · 이 브라우저에서 완전히 지우지 못했습니다")
          + "</div>";
      } else if (it.status === "working") {
        outCell = '<div class="cell__dims">변환 중…</div><div class="cell__meta">브라우저에서 다시 그리는 중입니다</div>';
      } else if (it.status === "error") {
        outCell = '<div class="cell__dims">—</div><div class="cell__meta"><span class="warn">' + esc(it.error) + "</span></div>";
      } else {
        outCell = '<div class="cell__dims">대기 중</div>';
      }

      var saving = "";
      var bar = "";
      if (out && src && src.size > 0) {
        var pct = Math.round((1 - out.size / src.size) * 100);
        saving = pct >= 0
          ? "원본 대비 <b>" + pct + "% 절감</b> · " + fmtSize(src.size) + " → " + fmtSize(out.size)
          : "원본 대비 <b>" + Math.abs(pct) + "% 증가</b> · " + fmtSize(src.size) + " → " + fmtSize(out.size) + " (원본 사용 권장)";
        bar = '<div class="bar-track item__bar"><div class="bar-fill" style="width:' + clamp(Math.abs(pct), 2, 100) + '%"></div></div>';
      }
      var notes = [];
      if (out && out.format !== out.wanted) {
        notes.push("이 브라우저가 " + out.wanted.toUpperCase() + " 저장을 지원하지 않아 " + out.format.toUpperCase() + "로 저장했습니다.");
      }
      var dl = out
        ? '<button type="button" class="btn btn--ghost btn--sm" data-act="download" data-id="' + it.id + '">내려받기 ↓</button>'
        : "";

      return '<article class="item" data-id="' + it.id + '">'
        + '<div class="item__top"><div>'
        + '<div class="item__name">' + esc(it.file.name) + "</div>"
        + '<div class="item__status' + (it.status === "error" ? " is-error" : "") + '">'
        + (it.status === "working" ? "변환 중…"
          : it.status === "error" ? esc(it.error)
          : out ? "완료 · " + out.format.toUpperCase() + " · " + (out.meta.count === 0 ? "메타데이터 0건 확인" : "메타데이터 " + out.meta.count + "건")
          : "대기 중") + "</div>"
        + "</div>"
        + '<button type="button" class="item__x" data-act="remove" data-id="' + it.id + '" aria-label="' + esc(it.file.name) + ' 목록에서 빼기">빼기</button>'
        + "</div>"
        + '<div class="item__grid">'
        + '<div class="cell"><span class="cell__k">원본</span>'
        + '<div class="cell__dims">' + beforeDims + "</div>"
        + '<div class="cell__size">' + beforeSize + "</div>"
        + '<div class="cell__meta">' + metaSummary(it) + (metaLine(it) ? "<br>" + metaLine(it) : "") + "</div>"
        + toggle + metaList
        + "</div>"
        + '<div class="cell cell--out"><span class="cell__k">결과 · ' + (out ? out.format.toUpperCase() : it.status === "working" ? "변환 중" : "대기") + "</span>"
        + outCell + "</div>"
        + "</div>"
        + bar
        + '<div class="item__foot"><span class="saving">' + (saving || "&nbsp;") + "</span>" + dl + "</div>"
        + (notes.length ? '<p class="field__note">' + esc(notes.join(" ")) + "</p>" : "")
        + "</article>";
    }).join("");
    el.list.innerHTML = html;
    el.summary.hidden = state.items.length === 0;
  }

  function renderSummary() {
    assignNames();
    var n = 0, before = 0, after = 0;
    state.items.forEach(function (it) {
      if (it.status === "done" && it.out && it.src) {
        n++;
        before += it.src.size;
        after += it.out.size;
      }
    });
    el.stCount.textContent = n ? n + "장" : state.items.length ? "변환 중" : "0장";
    el.stBefore.textContent = before ? fmtSize(before) : "—";
    el.stAfter.textContent = after ? fmtSize(after) : "—";
    if (before > 0) {
      var pct = Math.round((1 - after / before) * 100);
      el.stSaving.textContent = pct >= 0 ? pct + "%" : Math.abs(pct) + "% 증가";
    } else {
      el.stSaving.textContent = "—";
    }
    el.zip.disabled = n === 0;
  }

  /* ------------------------------------------------------------- downloads */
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
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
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

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }

  /* --------------------------------------------------------------- events */
  el.drop.addEventListener("click", function (e) {
    if (e.target === el.input) return;
    el.input.click();
  });
  el.drop.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      el.input.click();
    }
  });
  el.input.addEventListener("change", function () {
    addFiles(el.input.files);
    el.input.value = "";
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    el.drop.addEventListener(ev, function (e) {
      e.preventDefault();
      e.stopPropagation();
      el.drop.classList.add("is-over");
    });
  });
  ["dragleave", "dragend"].forEach(function (ev) {
    el.drop.addEventListener(ev, function (e) {
      e.preventDefault();
      el.drop.classList.remove("is-over");
    });
  });
  el.drop.addEventListener("drop", function (e) {
    e.preventDefault();
    e.stopPropagation();
    el.drop.classList.remove("is-over");
    if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
  });
  window.addEventListener("dragover", function (e) { e.preventDefault(); });
  window.addEventListener("drop", function (e) { e.preventDefault(); });

  el.segWidth.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-w]");
    if (!btn) return;
    Array.prototype.forEach.call(el.segWidth.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    var w = btn.getAttribute("data-w");
    state.settings.width = w === "custom" ? "custom" : parseInt(w, 10);
    el.customWrap.hidden = w !== "custom";
    if (w === "custom") el.customWidth.focus();
    schedule();
  });
  el.customWidth.addEventListener("input", function () {
    state.settings.custom = el.customWidth.value;
    schedule();
  });

  var FORMAT_NOTE = {
    webp: "WebP: 같은 화질에서 가장 작습니다. 투명 배경 유지.",
    jpeg: "JPEG: 어디서나 열립니다. 투명 배경은 흰색으로 채워집니다.",
    png: "PNG: 무손실. 품질 값이 적용되지 않아 용량이 클 수 있습니다."
  };
  el.segFormat.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-fmt]");
    if (!btn) return;
    Array.prototype.forEach.call(el.segFormat.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    state.settings.format = btn.getAttribute("data-fmt");
    el.formatNote.textContent = FORMAT_NOTE[state.settings.format];
    var isPng = state.settings.format === "png";
    el.quality.disabled = isPng;
    el.qualityNote.textContent = isPng
      ? "PNG는 무손실이라 품질 슬라이더가 적용되지 않습니다."
      : "낮출수록 가벼워집니다. 75~85%가 눈으로 구분하기 어려운 구간입니다.";
    schedule();
  });

  el.quality.addEventListener("input", function () {
    state.settings.quality = parseInt(el.quality.value, 10) || 82;
    el.qualityVal.textContent = state.settings.quality + "%";
    schedule();
  });

  el.list.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var id = parseInt(btn.getAttribute("data-id"), 10);
    var idx = state.items.findIndex(function (it) { return it.id === id; });
    if (idx < 0) return;
    var item = state.items[idx];
    var act = btn.getAttribute("data-act");
    if (act === "remove") {
      state.items.splice(idx, 1);
      renderList();
      renderSummary();
    } else if (act === "meta") {
      item.metaOpen = !item.metaOpen;
      renderList();
    } else if (act === "download" && item.out) {
      assignNames();
      saveBlob(item.out.blob, item.out.name);
    }
  });

  el.clear.addEventListener("click", function () {
    state.run++;
    state.items = [];
    clearTimeout(timer);
    renderList();
    renderSummary();
  });

  el.zip.addEventListener("click", function () {
    assignNames();
    var entries = state.items
      .filter(function (it) { return it.status === "done" && it.out; })
      .map(function (it) { return { name: it.out.name, data: it.out.bytes }; });
    if (!entries.length) return;
    var stamp = new Date();
    var zipName = "image-clean-" + stamp.getFullYear() + pad(stamp.getMonth() + 1) + pad(stamp.getDate()) + ".zip";
    saveBlob(buildZip(entries), zipName);
  });

  renderList();
  renderSummary();
})();
