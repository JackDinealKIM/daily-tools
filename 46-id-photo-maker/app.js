/* 퀵툴즈 46호 — 여권·증명사진 규격 맞추기 & 4×6 인화 배치 (100% 브라우저 로컬) */
(function () {
  'use strict';

  var PAPER_DPI = 300;
  var SHEET_LAND = [1800, 1200]; // 6 x 4 in
  var SHEET_PORT = [1200, 1800]; // 4 x 6 in

  // ---- 규격 프리셋 7종 -----------------------------------------------------
  // head: 머리 길이(정수리~턱) 비율 [min, max] of height
  // crown/chin: 밴드 위치(프레임 높이 비율). 생략하면 head를 가운데 둔 대칭 밴드.
  // eye: 눈높이 밴드, width: 머리 너비 밴드(프레임 폭 비율, 중국 비자)
  var PRESETS = {
    'kr-passport': {
      id: 'kr-passport', label: '대한민국 여권·주민등록증·운전면허증',
      mm: [35, 45], px: [413, 531], dpi: 300, maxKB: 500,
      head: [3.2 / 4.5, 3.6 / 4.5], headLabel: '머리 3.2~3.6cm',
      eye: [0.42, 0.52], eyeRef: true,
      note: '외교부 온라인 여권 기준 · 인화 35×45mm · 413×531px 권장(가로 395~431px, 세로 507~550px 이내) · 300DPI · JPG 500KB 이하 · 머리 3.2~3.6cm · 균일한 흰 배경.'
    },
    'kr-half': {
      id: 'kr-half', label: '반명함·이력서',
      mm: [30, 40], px: [354, 472], dpi: 300, maxKB: 500,
      head: [0.70, 0.80], headLabel: '머리 70~80%(참고)',
      eye: [0.40, 0.52], eyeRef: true,
      note: '반명함·이력서용 · 인화 30×40mm · 354×472px(300DPI) · 500KB 이하 · 머리 70~80%는 공식 규정이 아닌 참고 비율입니다.'
    },
    'kr-namecard': {
      id: 'kr-namecard', label: '명함판',
      mm: [50, 70], px: [591, 827], dpi: 300, maxKB: 500,
      head: [0.70, 0.80], headLabel: '머리 70~80%(참고)',
      eye: [0.40, 0.52], eyeRef: true,
      note: '명함판 · 인화 50×70mm · 591×827px(300DPI) · 500KB 이하 · 머리 70~80%는 공식 규정이 아닌 참고 비율입니다.'
    },
    'us-visa': {
      id: 'us-visa', label: '미국 비자',
      mm: [51, 51], px: [600, 600], dpi: 300, maxKB: 240,
      head: [25 / 51, 35 / 51], headLabel: '머리 25~35mm',
      crown: [8 / 51, 13 / 51], chin: [38 / 51, 43 / 51],
      eye: [16 / 51, 23 / 51], eyeRef: false,
      note: '미국 비자·여권 사진 · 2×2인치(51×51mm) · 600×600px(300DPI) · JPEG 240KB 이하(DS-160 온라인 기준) · 머리 25~35mm · 눈높이 아래에서 28~35mm.'
    },
    'jp-visa': {
      id: 'jp-visa', label: '일본 비자',
      mm: [45, 45], px: [531, 531], dpi: 300, maxKB: 500,
      head: [32 / 45, 36 / 45], headLabel: '머리 34±2mm',
      crown: [2 / 45, 6 / 45], chin: [38 / 45, 42 / 45],
      eye: [0.40, 0.52], eyeRef: true,
      note: '일본 비자(일부 일본 공관 기준 45×45mm) · 531×531px · 500KB 이하 · 머리 34±2mm · 위 여백 4±2mm. 주한 일본 공관 안내는 3.5×4.5cm이므로 국내 제출용은 여권 프리셋을 쓰세요.'
    },
    'cn-visa': {
      id: 'cn-visa', label: '중국 비자',
      mm: [33, 48], px: [390, 567], dpi: 300, maxKB: 120,
      head: [28 / 48, 33 / 48], headLabel: '머리 28~33mm',
      crown: [3 / 48, 5 / 48], chin: [33 / 48, 36 / 48],
      eye: [0.40, 0.52], eyeRef: true, width: [21 / 33, 24 / 33],
      note: '중국 비자 · 인화 33×48mm · 390×567px(300DPI) · 120KB 이하 · 머리 높이 28~33mm · 너비 21~24mm · 위 여백 3~5mm. 온라인 포털이 354×472~420×560px를 요구하면 포털 안내를 따르세요.'
    },
    'resume': {
      id: 'resume', label: '온라인 이력서',
      mm: null, px: [150, 200], dpi: 300, maxKB: 100,
      head: [0.70, 0.80], headLabel: '머리 70~80%(참고)',
      eye: [0.40, 0.52], eyeRef: true,
      note: '온라인 이력서·프로필용 · 150×200px · 100KB 이하 · 머리 비율은 참고 가이드입니다.'
    }
  };

  function guideOf(p) {
    var head = p.head || [0.70, 0.80];
    var crown = p.crown || [(1 - head[1]) / 2, (1 - head[0]) / 2];
    var chin = p.chin || [1 - crown[1], 1 - crown[0]];
    return { head: head, crown: crown, chin: chin, eye: p.eye || [0.40, 0.52],
      eyeRef: p.eyeRef !== false, width: p.width || null };
  }

  // ---- DOM ---------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  var drop = $('drop'), fileInput = $('file-input'), demoBtn = $('demo-btn'), notice = $('notice');
  var work = $('work'), fileName = $('file-name'), fileMeta = $('file-meta'), resetBtn = $('reset-btn');
  var presetsBox = $('presets'), presetNote = $('preset-note');
  var frameWrap = $('frame-wrap'), preview = $('preview'), stageSize = $('stage-size');
  var guideToggle = $('guide-toggle'), guideKey = $('guide-key');
  var zoom = $('zoom'), zoomVal = $('zoom-val'), rotate = $('rotate'), rotateVal = $('rotate-val');
  var flipBtn = $('flip-btn'), fitBtn = $('fit-btn');
  var bgColors = $('bg-colors');
  var saveJpg = $('save-jpg'), savePng = $('save-png');
  var stRes = $('st-res'), stDpi = $('st-dpi'), stFmt = $('st-fmt'), stSize = $('st-size'), stQ = $('st-q');
  var verdict = $('verdict');
  var printPanel = $('print-panel'), printInfo = $('print-info'), printStage = $('print-stage');
  var printPreview = $('print-preview'), orientSeg = $('orient-seg');
  var marginToggle = $('margin-toggle'), cutlineToggle = $('cutline-toggle'), printBgColors = $('print-bg-colors');
  var saveSheetJpg = $('save-sheet-jpg'), saveSheetPng = $('save-sheet-png'), sheetNote = $('sheet-note');
  var pipeHint = $('pipe-hint');

  // ---- State -------------------------------------------------------------
  var img = null, imgW = 0, imgH = 0;
  var preset = PRESETS['kr-passport'];
  var state = {
    zoom: 1, rot: 0, ox: 0, oy: 0, flip: false, bg: '#FFFFFF', guide: true,
    orient: 'auto', margin: false, cutline: true, pbg: '#FFFFFF'
  };
  var view = { cssW: 300, cssH: 386, dpr: 1 };

  // ---- Helpers -----------------------------------------------------------
  function fmtKB(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + 'MB';
    return Math.max(1, Math.round(bytes / 1024)) + 'KB';
  }

  function setPressed(box, attr, val) {
    var btns = box.querySelectorAll('[' + attr + ']');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute(attr) === val ? 'true' : 'false');
    }
  }

  function showNotice(msg) {
    notice.textContent = msg;
    notice.hidden = false;
  }

  // JPEG JFIF 헤더에 해상도 단위(DPI)와 밀도를 기록한다.
  function patchJpegDpi(b, dpi) {
    if (!b || b.length < 20 || b[0] !== 0xFF || b[1] !== 0xD8) return b;
    var i = 2;
    while (i + 4 <= b.length) {
      if (b[i] !== 0xFF) break;
      var marker = b[i + 1];
      if (marker === 0xDA || marker === 0xD9) break;
      var len = (b[i + 2] << 8) | b[i + 3];
      if (marker === 0xE0 && b[i + 4] === 0x4A && b[i + 5] === 0x46 && b[i + 6] === 0x49 &&
          b[i + 7] === 0x46 && b[i + 8] === 0x00) {
        var base = i + 11; // FF E0 len(2) "JFIF\0"(5) version(2) → units
        b[base] = 1; // 1 = dots per inch
        b[base + 1] = (dpi >> 8) & 0xFF;
        b[base + 2] = dpi & 0xFF;
        b[base + 3] = (dpi >> 8) & 0xFF;
        b[base + 4] = dpi & 0xFF;
        break;
      }
      i += 2 + len;
    }
    return b;
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { URL.revokeObjectURL(url); } catch (e) {}
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 2500);
  }

  // 품질을 낮춰 가며 maxKB 이하 JPEG 생성. maxKB가 없으면 q=0.92 한 번.
  function encodeJpeg(canvas, maxKB, dpi) {
    var q = maxKB ? 0.95 : 0.92;
    return new Promise(function (resolve, reject) {
      function attempt() {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('toBlob 실패')); return; }
          var fits = !maxKB || blob.size <= maxKB * 1024;
          if (fits || q <= 0.30) {
            blob.arrayBuffer().then(function (buf) {
              var out = patchJpegDpi(new Uint8Array(buf), dpi);
              resolve({
                blob: new Blob([out], { type: 'image/jpeg' }),
                bytes: out.length,
                quality: Math.round(q * 100) / 100,
                ok: !maxKB || out.length <= maxKB * 1024
              });
            }).catch(reject);
            return;
          }
          q = Math.round((q - 0.05) * 100) / 100;
          attempt();
        }, 'image/jpeg', q);
      }
      attempt();
    });
  }

  // ---- 그리기 -------------------------------------------------------------
  // 프레임 (x0,y0,w,h) 안에 현재 사진을 그린다(자르기·회전·반전·여백색 포함).
  function drawPhotoInFrame(ctx, x0, y0, w, h) {
    if (!img) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    ctx.translate(x0, y0);
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, w, h);
    var fit = Math.min(w / imgW, h / imgH) * state.zoom;
    ctx.translate(w / 2 + state.ox * h, h / 2 + state.oy * h);
    ctx.rotate(state.rot * Math.PI / 180);
    ctx.scale(state.flip ? -fit : fit, fit);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -imgW / 2, -imgH / 2, imgW, imgH);
    ctx.restore();
  }

  function tag(ctx, text, x, y, color, align) {
    ctx.save();
    ctx.font = '600 11px Pretendard, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawGuides(ctx, w, h) {
    var g = guideOf(preset);
    var BLUE = 'rgba(29,78,216,', GREEN = 'rgba(21,128,61,';
    var i;

    function band(y0, y1, color, label) {
      ctx.fillStyle = color + '0.13)';
      ctx.fillRect(0, y0 * h, w, (y1 - y0) * h);
      ctx.strokeStyle = color + '0.72)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y0 * h) + 0.5);
      ctx.lineTo(w, Math.round(y0 * h) + 0.5);
      ctx.moveTo(0, Math.round(y1 * h) - 0.5);
      ctx.lineTo(w, Math.round(y1 * h) - 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      if (label) {
        tag(ctx, label, w - 6, (y0 + y1) / 2 * h, color === GREEN ? '#166534' : '#1D4ED8', 'right');
      }
    }

    band(g.crown[0], g.crown[1], BLUE, '정수리');
    band(g.chin[0], g.chin[1], BLUE, '턱');
    band(g.eye[0], g.eye[1], GREEN, g.eyeRef ? '눈높이(참고)' : '눈높이');

    // 머리 너비 밴드 (중국 비자)
    if (g.width) {
      var cx = w / 2;
      var wIn = g.width[0] * w / 2, wOut = g.width[1] * w / 2;
      ctx.fillStyle = BLUE + '0.11)';
      ctx.fillRect(cx - wOut, g.crown[1] * h, wOut - wIn, (g.chin[0] - g.crown[1]) * h);
      ctx.fillRect(cx + wIn, g.crown[1] * h, wOut - wIn, (g.chin[0] - g.crown[1]) * h);
      ctx.strokeStyle = BLUE + '0.62)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      var xs = [cx - wOut, cx - wIn, cx + wIn, cx + wOut];
      ctx.beginPath();
      for (i = 0; i < xs.length; i++) {
        ctx.moveTo(Math.round(xs[i]) + 0.5, g.crown[1] * h);
        ctx.lineTo(Math.round(xs[i]) + 0.5, g.chin[0] * h);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      tag(ctx, '머리 너비 21~24mm', 6, Math.max(14, g.crown[0] * h - 12), '#1D4ED8', 'left');
    }

    // 중앙 수직선
    ctx.strokeStyle = BLUE + '0.58)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(Math.round(w / 2) + 0.5, 0);
    ctx.lineTo(Math.round(w / 2) + 0.5, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // 머리 길이 기준 막대 (정수리 밴드 가운데 ~ 턱 밴드 가운데)
    var y1 = (g.crown[0] + g.crown[1]) / 2 * h;
    var y2 = (g.chin[0] + g.chin[1]) / 2 * h;
    var xb = 10;
    ctx.strokeStyle = 'rgba(15,23,42,.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xb, y1); ctx.lineTo(xb, y2);
    ctx.moveTo(xb - 4, y1); ctx.lineTo(xb + 4, y1);
    ctx.moveTo(xb - 4, y2); ctx.lineTo(xb + 4, y2);
    ctx.stroke();
    tag(ctx, preset.headLabel, xb + 8, (y1 + y2) / 2, '#0F172A', 'left');
  }

  function layoutPreview() {
    var p = preset;
    var maxW = Math.max(120, frameWrap.clientWidth - 28);
    var maxH = window.innerWidth < 600 ? 400 : 480;
    var ratio = p.px[0] / p.px[1];
    var cssW = Math.min(maxW, maxH * ratio);
    var cssH = cssW / ratio;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    preview.width = Math.max(1, Math.round(cssW * dpr));
    preview.height = Math.max(1, Math.round(cssH * dpr));
    preview.style.width = cssW + 'px';
    preview.style.height = cssH + 'px';
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
  }

  function renderPreview() {
    if (!img) return;
    var w = view.cssW, h = view.cssH, dpr = view.dpr;
    var ctx = preview.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, w, h);
    drawPhotoInFrame(ctx, 0, 0, w, h);
    if (state.guide) drawGuides(ctx, w, h);
  }

  // ---- 4×6 인화지 배치 -----------------------------------------------------
  function sheetLayout(p, orient, marginOn) {
    var tw = p.px[0], th = p.px[1];
    var margin = marginOn ? Math.round(PAPER_DPI * 4 / 25.4) : 0; // 4mm ≈ 47px
    function lay(pw, ph) {
      var cols = Math.max(0, Math.floor((pw - margin * 2) / tw));
      var rows = Math.max(0, Math.floor((ph - margin * 2) / th));
      return { pw: pw, ph: ph, cols: cols, rows: rows, count: cols * rows };
    }
    var land = lay(SHEET_LAND[0], SHEET_LAND[1]);
    var port = lay(SHEET_PORT[0], SHEET_PORT[1]);
    if (orient === 'landscape') return land;
    if (orient === 'portrait') return port;
    return port.count > land.count ? port : land;
  }

  function drawSheetTo(canvas, m) {
    canvas.width = m.pw;
    canvas.height = m.ph;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = state.pbg;
    ctx.fillRect(0, 0, m.pw, m.ph);
    if (!img || m.count < 1) return;
    var tw = preset.px[0], th = preset.px[1];
    var gw = m.cols * tw, gh = m.rows * th;
    var x0 = Math.round((m.pw - gw) / 2), y0 = Math.round((m.ph - gh) / 2);
    var r, c;
    for (r = 0; r < m.rows; r++) {
      for (c = 0; c < m.cols; c++) {
        drawPhotoInFrame(ctx, x0 + c * tw, y0 + r * th, tw, th);
      }
    }
    if (state.cutline) {
      ctx.save();
      ctx.strokeStyle = 'rgba(15,23,42,.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 9]);
      for (r = 0; r < m.rows; r++) {
        for (c = 0; c < m.cols; c++) {
          ctx.strokeRect(x0 + c * tw + 1, y0 + r * th + 1, tw - 2, th - 2);
        }
      }
      ctx.restore();
    }
  }

  function sizePrintCanvas(m) {
    var boxW = Math.max(120, printStage.clientWidth - 28);
    var maxH = window.innerWidth < 600 ? 400 : 520;
    var ratio = m.pw / m.ph;
    var cssW = Math.min(boxW, maxH * ratio);
    var cssH = cssW / ratio;
    printPreview.style.width = cssW + 'px';
    printPreview.style.height = cssH + 'px';
  }

  function renderPrint() {
    if (!img) return;
    var m = sheetLayout(preset, state.orient, state.margin);
    drawSheetTo(printPreview, m);
    sizePrintCanvas(m);
    printInfo.textContent = m.pw + '×' + m.ph + 'px · ' + m.cols + '열×' + m.rows + '행 · ' +
      m.count + '매 (' + (m.pw > m.ph ? '가로 6×4in' : '세로 4×6in') + ')';
  }

  // ---- UI 동기화 -----------------------------------------------------------
  function guideKeyHtml() {
    var g = guideOf(preset);
    var h = '';
    h += '<span><i></i>정수리·턱 밴드 (' + preset.headLabel + ')</span>';
    h += '<span><i></i>눈높이 밴드' + (g.eyeRef ? ' (참고)' : '') + '</span>';
    if (g.width) h += '<span><i></i>머리 너비 밴드</span>';
    h += '<span><i class="is-line"></i>중앙선</span>';
    return h;
  }

  function resetStatus() {
    var p = preset;
    stRes.textContent = p.px[0] + ' × ' + p.px[1] + ' px';
    stDpi.textContent = '저장 시 300 DPI 기록';
    stFmt.textContent = 'JPG 권장 · ' + p.maxKB + 'KB 이하';
    stSize.textContent = '저장 시 계산';
    stQ.textContent = '자동 조절';
    verdict.hidden = true;
    verdict.classList.remove('is-bad');
    verdict.textContent = '';
  }

  function applyPresetUI() {
    var p = preset;
    presetNote.textContent = p.note;
    guideKey.innerHTML = guideKeyHtml();
    stageSize.textContent = p.px[0] + ' × ' + p.px[1] + ' px' + (p.mm ? ' · ' + p.mm[0] + '×' + p.mm[1] + 'mm' : ' · 온라인용') + ' · ' + p.dpi + 'DPI';
    resetStatus();
  }

  function syncControls() {
    zoom.value = String(Math.round(state.zoom * 100));
    zoomVal.textContent = Math.round(state.zoom * 100) + '%';
    var rv = state.rot;
    rotate.value = String(rv);
    rotateVal.textContent = (rv > 0 ? '+' : '') + (Math.round(rv * 10) / 10) + '°';
    flipBtn.setAttribute('aria-pressed', state.flip ? 'true' : 'false');
    guideToggle.checked = state.guide;
  }

  function setPreset(id) {
    if (!PRESETS[id]) return;
    preset = PRESETS[id];
    setPressed(presetsBox, 'data-preset', id);
    applyPresetUI();
    layoutPreview();
    renderPreview();
    renderPrint();
  }

  function resetTransform() {
    state.zoom = 1;
    state.rot = 0;
    state.ox = 0;
    state.oy = 0;
    state.flip = false;
    syncControls();
    renderPreview();
    renderPrint();
  }

  function nudge(dx, dy) {
    if (!img) return;
    state.ox += dx;
    state.oy += dy;
    clampOffsets();
    renderPreview();
    renderPrint();
  }

  function clampOffsets() {
    var lim = 1.5;
    state.ox = Math.max(-lim, Math.min(lim, state.ox));
    state.oy = Math.max(-lim, Math.min(lim, state.oy));
  }

  // ---- 이미지 불러오기 -------------------------------------------------------
  function setImage(src, w, h, name, meta) {
    img = src;
    imgW = w;
    imgH = h;
    state.zoom = 1;
    state.rot = 0;
    state.ox = 0;
    state.oy = 0;
    state.flip = false;
    syncControls();
    fileName.textContent = name;
    fileMeta.textContent = meta + ' · 원본 ' + w + '×' + h + 'px';
    work.hidden = false;
    printPanel.hidden = false;
    pipeHint.hidden = true;
    notice.hidden = true;
    applyPresetUI();
    layoutPreview();
    renderPreview();
    renderPrint();
  }

  function loadViaImg(file, fname) {
    var url = URL.createObjectURL(file);
    var el = new Image();
    el.onload = function () {
      URL.revokeObjectURL(url);
      setImage(el, el.naturalWidth, el.naturalHeight, fname, '내 사진 · 서버 전송 없음');
    };
    el.onerror = function () {
      URL.revokeObjectURL(url);
      showNotice('이 파일은 열지 못했습니다. JPG·PNG·WebP 사진인지 확인하세요. (HEIC는 브라우저에 따라 열리지 않습니다)');
    };
    el.src = url;
  }

  function loadFile(file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) {
      showNotice('사진 파일(JPG·PNG·WebP)만 열 수 있습니다.');
      return;
    }
    var name = file.name || '사진';
    var fname = name.length > 42 ? name.slice(0, 39) + '…' : name;
    if (window.createImageBitmap) {
      createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
        setImage(bmp, bmp.width, bmp.height, fname, '내 사진 · 서버 전송 없음');
      }).catch(function () {
        loadViaImg(file, fname);
      });
    } else {
      loadViaImg(file, fname);
    }
  }

  // ---- 샘플 실루엣 (외부 이미지 요청 0건) -------------------------------------
  function makeSample() {
    var W = 800, H = 1028;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var x = c.getContext('2d');

    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#F6F8FB');
    g.addColorStop(1, '#E7ECF3');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    var rg = x.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, H * 0.75);
    rg.addColorStop(0, 'rgba(255,255,255,.65)');
    rg.addColorStop(1, 'rgba(148,163,184,.18)');
    x.fillStyle = rg;
    x.fillRect(0, 0, W, H);

    // 어깨
    x.fillStyle = '#334155';
    x.beginPath();
    x.moveTo(18, H);
    x.bezierCurveTo(36, 962, 150, 924, 300, 902);
    x.lineTo(500, 902);
    x.bezierCurveTo(650, 924, 764, 962, 782, H);
    x.closePath();
    x.fill();

    // 목
    x.fillStyle = '#D8A585';
    x.beginPath();
    x.moveTo(350, 790);
    x.lineTo(450, 790);
    x.lineTo(458, 922);
    x.quadraticCurveTo(400, 946, 342, 922);
    x.closePath();
    x.fill();
    x.fillStyle = 'rgba(120,70,45,.26)';
    x.beginPath();
    x.ellipse(400, 862, 66, 24, 0, 0, Math.PI * 2);
    x.fill();

    // 옷깃
    x.strokeStyle = '#475569';
    x.lineWidth = 16;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(296, 906);
    x.quadraticCurveTo(400, 962, 504, 906);
    x.stroke();

    // 귀
    x.fillStyle = '#D2A080';
    x.beginPath(); x.ellipse(148, 524, 26, 52, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(652, 524, 26, 52, 0, 0, Math.PI * 2); x.fill();

    // 머리카락 돔 (정수리 y=120)
    x.fillStyle = '#2B3240';
    x.beginPath();
    x.ellipse(400, 500, 266, 380, 0, Math.PI, Math.PI * 2);
    x.closePath();
    x.fill();

    // 얼굴 (턱 y=894)
    x.fillStyle = '#E9BE9E';
    x.beginPath();
    x.ellipse(400, 522, 242, 372, 0, 0, Math.PI * 2);
    x.fill();

    // 눈썹
    x.strokeStyle = '#3A4254';
    x.lineWidth = 13;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(292, 438); x.lineTo(352, 430);
    x.moveTo(448, 430); x.lineTo(508, 438);
    x.stroke();

    // 눈
    x.fillStyle = '#2A3242';
    x.beginPath(); x.ellipse(322, 486, 22, 12, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(478, 486, 22, 12, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.82)';
    x.beginPath(); x.arc(329, 482, 4, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(485, 482, 4, 0, Math.PI * 2); x.fill();

    // 코
    x.strokeStyle = '#C28E70';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(400, 520); x.lineTo(400, 570);
    x.quadraticCurveTo(400, 584, 386, 586);
    x.stroke();

    // 입 (다문 무표정)
    x.strokeStyle = '#A5675B';
    x.lineWidth = 10;
    x.beginPath();
    x.moveTo(366, 654); x.lineTo(434, 654);
    x.stroke();

    return c;
  }

  // ---- 저장 ---------------------------------------------------------------
  function saveSingle(type) {
    if (!img) return;
    var p = preset;
    var c = document.createElement('canvas');
    c.width = p.px[0];
    c.height = p.px[1];
    drawPhotoInFrame(c.getContext('2d'), 0, 0, c.width, c.height);

    if (type === 'jpg') {
      encodeJpeg(c, p.maxKB, p.dpi).then(function (res) {
        downloadBlob(res.blob, 'idphoto_' + p.id + '_' + p.px[0] + 'x' + p.px[1] + '.jpg');
        stRes.textContent = p.px[0] + ' × ' + p.px[1] + ' px · 규격 일치';
        stDpi.textContent = p.dpi + ' DPI (JFIF 헤더 기록)';
        stFmt.textContent = 'JPEG · ' + p.px[0] + '×' + p.px[1];
        stSize.textContent = fmtKB(res.bytes) + (res.ok ? ' · ' + p.maxKB + 'KB 이하 통과' : ' · 용량 기준 초과');
        stQ.textContent = res.quality.toFixed(2);
        verdict.hidden = false;
        verdict.classList.toggle('is-bad', !res.ok);
        verdict.textContent = res.ok
          ? '규격 통과 — ' + p.px[0] + '×' + p.px[1] + 'px · ' + p.dpi + 'DPI · ' + fmtKB(res.bytes) + ' (' + p.maxKB + 'KB 이하) · 품질 ' + res.quality.toFixed(2)
          : '용량 기준 초과 — ' + p.px[0] + '×' + p.px[1] + 'px · ' + fmtKB(res.bytes) + ' (기준 ' + p.maxKB + 'KB). 최저 품질에서도 기준을 넘었습니다.';
      }).catch(function () {
        showNotice('JPG 저장에 실패했습니다. 브라우저를 새로고침한 뒤 다시 시도해 주세요.');
      });
    } else {
      c.toBlob(function (blob) {
        if (!blob) { showNotice('PNG 저장에 실패했습니다.'); return; }
        downloadBlob(blob, 'idphoto_' + p.id + '_' + p.px[0] + 'x' + p.px[1] + '.png');
        stRes.textContent = p.px[0] + ' × ' + p.px[1] + ' px · 규격 일치';
        stDpi.textContent = 'PNG는 DPI 미기록 (JPG 저장 시 300 DPI)';
        stFmt.textContent = 'PNG · ' + p.px[0] + '×' + p.px[1];
        stSize.textContent = fmtKB(blob.size);
        stQ.textContent = '— (무손실)';
        verdict.hidden = false;
        verdict.classList.remove('is-bad');
        verdict.textContent = 'PNG 저장 — ' + p.px[0] + '×' + p.px[1] + 'px · ' + fmtKB(blob.size) + ' · DPI 헤더는 JPG 저장에서 기록됩니다.';
      }, 'image/png');
    }
  }

  function saveSheet(type) {
    if (!img) return;
    var m = sheetLayout(preset, state.orient, state.margin);
    if (m.count < 1) {
      showNotice('이 규격은 4×6인치 인화지에 넣을 수 없습니다. 방향이나 여백 설정을 바꿔 보세요.');
      return;
    }
    var c = document.createElement('canvas');
    drawSheetTo(c, m);
    var base = 'idphoto_4x6_' + preset.id + '_' + m.count + 'up';

    if (type === 'jpg') {
      encodeJpeg(c, null, PAPER_DPI).then(function (res) {
        downloadBlob(res.blob, base + '.jpg');
        sheetNote.textContent = '배치판 저장 완료 — ' + m.pw + '×' + m.ph + 'px · ' + m.count + '매(' + m.cols + '열×' + m.rows + '행) · ' + fmtKB(res.bytes) + ' · ' + PAPER_DPI + 'DPI · 파일: ' + base + '.jpg';
      }).catch(function () {
        showNotice('배치판 JPG 저장에 실패했습니다.');
      });
    } else {
      c.toBlob(function (blob) {
        if (!blob) { showNotice('배치판 PNG 저장에 실패했습니다.'); return; }
        downloadBlob(blob, base + '.png');
        sheetNote.textContent = '배치판 저장 완료 — ' + m.pw + '×' + m.ph + 'px · ' + m.count + '매(' + m.cols + '열×' + m.rows + '행) · ' + fmtKB(blob.size) + ' · PNG(DPI 미기록) · 파일: ' + base + '.png';
      }, 'image/png');
    }
  }

  // ---- 이벤트 -------------------------------------------------------------
  drop.addEventListener('click', function () { fileInput.click(); });
  drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  });
  ['dragleave', 'dragend'].forEach(function (ev) {
    drop.addEventListener(ev, function () { drop.classList.remove('is-over'); });
  });
  drop.addEventListener('drop', function (e) {
    e.preventDefault();
    drop.classList.remove('is-over');
    var f = e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files[0] : null;
    if (f) loadFile(f);
  });
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (f) loadFile(f);
    fileInput.value = '';
  });

  demoBtn.addEventListener('click', function () {
    var sample = makeSample();
    setImage(sample, sample.width, sample.height, '샘플 실루엣 (브라우저 생성)', '샘플 · 서버 전송 없음');
  });

  resetBtn.addEventListener('click', function () {
    img = null;
    imgW = 0;
    imgH = 0;
    work.hidden = true;
    printPanel.hidden = true;
    pipeHint.hidden = false;
    fileName.textContent = '—';
    fileMeta.textContent = '—';
    verdict.hidden = true;
  });

  presetsBox.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.ip-preset') : null;
    if (!b) return;
    setPreset(b.getAttribute('data-preset'));
  });

  guideToggle.addEventListener('change', function () {
    state.guide = guideToggle.checked;
    renderPreview();
  });

  zoom.addEventListener('input', function () {
    state.zoom = parseInt(zoom.value, 10) / 100;
    zoomVal.textContent = Math.round(state.zoom * 100) + '%';
    renderPreview();
    renderPrint();
  });

  rotate.addEventListener('input', function () {
    state.rot = parseFloat(rotate.value);
    rotateVal.textContent = (state.rot > 0 ? '+' : '') + state.rot + '°';
    renderPreview();
    renderPrint();
  });

  flipBtn.addEventListener('click', function () {
    state.flip = !state.flip;
    flipBtn.setAttribute('aria-pressed', state.flip ? 'true' : 'false');
    renderPreview();
    renderPrint();
  });

  fitBtn.addEventListener('click', resetTransform);

  document.querySelectorAll('[data-nudge]').forEach(function (b) {
    b.addEventListener('click', function () {
      var step = 1 / preset.px[1];
      var dir = b.getAttribute('data-nudge');
      if (dir === 'left') nudge(-step, 0);
      else if (dir === 'right') nudge(step, 0);
      else if (dir === 'up') nudge(0, -step);
      else if (dir === 'down') nudge(0, step);
    });
  });

  bgColors.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-bg]') : null;
    if (!b) return;
    state.bg = b.getAttribute('data-bg');
    setPressed(bgColors, 'data-bg', state.bg);
    renderPreview();
    renderPrint();
  });

  // 미리보기 드래그
  var drag = null;
  preview.addEventListener('pointerdown', function (e) {
    if (!img) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { preview.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  preview.addEventListener('pointermove', function (e) {
    if (!drag || !img) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    state.ox += dx / view.cssH;
    state.oy += dy / view.cssH;
    clampOffsets();
    renderPreview();
    renderPrint();
  });
  function endDrag(e) {
    if (!drag) return;
    try { preview.releasePointerCapture(drag.id); } catch (err) {}
    drag = null;
  }
  preview.addEventListener('pointerup', endDrag);
  preview.addEventListener('pointercancel', endDrag);

  preview.addEventListener('keydown', function (e) {
    if (!img) return;
    var step = 1 / preset.px[1];
    if (e.key === 'ArrowLeft') { nudge(-step, 0); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { nudge(step, 0); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { nudge(0, -step); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { nudge(0, step); e.preventDefault(); }
  });

  saveJpg.addEventListener('click', function () { saveSingle('jpg'); });
  savePng.addEventListener('click', function () { saveSingle('png'); });
  saveSheetJpg.addEventListener('click', function () { saveSheet('jpg'); });
  saveSheetPng.addEventListener('click', function () { saveSheet('png'); });

  orientSeg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-orient]') : null;
    if (!b) return;
    state.orient = b.getAttribute('data-orient');
    setPressed(orientSeg, 'data-orient', state.orient);
    renderPrint();
  });

  marginToggle.addEventListener('change', function () {
    state.margin = marginToggle.checked;
    renderPrint();
  });

  cutlineToggle.addEventListener('change', function () {
    state.cutline = cutlineToggle.checked;
    renderPrint();
  });

  printBgColors.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-pbg]') : null;
    if (!b) return;
    state.pbg = b.getAttribute('data-pbg');
    setPressed(printBgColors, 'data-pbg', state.pbg);
    renderPrint();
  });

  // 리사이즈 시 다시 그리기
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!img) return;
      layoutPreview();
      renderPreview();
      renderPrint();
    }, 120);
  });

  // 초기 상태
  applyPresetUI();
})();
