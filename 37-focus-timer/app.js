/* 퀵툴즈 #37 — 포커스 타이머 · 백색소음 & 세션 로그
   100% 브라우저 처리: 서버·DB·외부 오디오 파일 없음 */
(function () {
  'use strict';

  var KEY_SET = 'quicktools.focus-timer.v1';
  var KEY_LOG = 'quicktools.focus-timer-log.v1';
  var MAX_SESSIONS = 2000;
  var BASE_TITLE = document.title;
  var CATS = ['공부', '업무·코딩', '독서', '글쓰기', '운동', '기타'];
  var MODES = { pomodoro: '뽀모도로', deep: '딥워크', short: '단기 집중', custom: '자유 카운트다운', stopwatch: '스톱워치' };
  var CH_KEYS = ['white', 'pink', 'brown', 'rain', 'fire', 'cafe'];
  var CH_TRIM = { white: 0.8, pink: 0.95, brown: 0.95, rain: 2.1, fire: 2.0, cafe: 1.9 };
  var CH_NAMES = { white: '화이트 노이즈', pink: '핑크 노이즈', brown: '브라운 노이즈', rain: '빗소리', fire: '모닥불', cafe: '카페' };
  var PRESETS = {
    study: { white: 0, pink: 10, brown: 0, rain: 55, fire: 0, cafe: 25 },
    code: { white: 0, pink: 10, brown: 45, rain: 0, fire: 0, cafe: 30 },
    sleep: { white: 0, pink: 0, brown: 50, rain: 30, fire: 20, cafe: 0 },
    silent: { white: 0, pink: 0, brown: 0, rain: 0, fire: 0, cafe: 0 }
  };
  var DEFAULT_CFG = {
    pomodoro: { focus: 25, brk: 5, long: 15, rounds: 4 },
    deep: { focus: 50, brk: 10, long: 10, rounds: 4 },
    short: { focus: 15, brk: 3, long: 3, rounds: 4 },
    custom: { min: 30, sec: 0 }
  };
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function clampNum(v, lo, hi, fallback) {
    v = parseFloat(v);
    if (!isFinite(v)) return fallback;
    return Math.min(hi, Math.max(lo, v));
  }
  function uid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- 설정 ---------- */
  function defaultSettings() {
    return {
      mode: 'pomodoro',
      cfg: JSON.parse(JSON.stringify(DEFAULT_CFG)),
      task: '', category: '공부', memo: '', autobreak: true,
      sound: { master: 80, muted: false, ch: { white: 0, pink: 0, brown: 0, rain: 0, fire: 0, cafe: 0 } },
      theme: 'light'
    };
  }
  function normalizeSettings(raw) {
    var d = defaultSettings();
    if (!raw || typeof raw !== 'object') return d;
    if (MODES[raw.mode]) d.mode = raw.mode;
    if (typeof raw.task === 'string') d.task = raw.task.slice(0, 40);
    if (CATS.indexOf(raw.category) >= 0) d.category = raw.category;
    if (typeof raw.memo === 'string') d.memo = raw.memo.slice(0, 80);
    if (typeof raw.autobreak === 'boolean') d.autobreak = raw.autobreak;
    if (raw.theme === 'dark' || raw.theme === 'light') d.theme = raw.theme;
    if (raw.cfg && typeof raw.cfg === 'object') {
      ['pomodoro', 'deep', 'short'].forEach(function (m) {
        var c = raw.cfg[m]; if (!c || typeof c !== 'object') return;
        d.cfg[m].focus = Math.round(clampNum(c.focus, 1, 180, d.cfg[m].focus));
        d.cfg[m].brk = Math.round(clampNum(c.brk, 1, 180, d.cfg[m].brk));
        d.cfg[m].long = Math.round(clampNum(c.long, 1, 180, d.cfg[m].long));
        d.cfg[m].rounds = Math.round(clampNum(c.rounds, 1, 12, d.cfg[m].rounds));
      });
      var cu = raw.cfg.custom;
      if (cu && typeof cu === 'object') {
        d.cfg.custom.min = Math.round(clampNum(cu.min, 0, 300, d.cfg.custom.min));
        d.cfg.custom.sec = Math.round(clampNum(cu.sec, 0, 59, d.cfg.custom.sec));
      }
    }
    if (raw.sound && typeof raw.sound === 'object') {
      d.sound.master = Math.round(clampNum(raw.sound.master, 0, 100, 80));
      d.sound.muted = !!raw.sound.muted;
      if (raw.sound.ch && typeof raw.sound.ch === 'object') {
        CH_KEYS.forEach(function (k) { d.sound.ch[k] = Math.round(clampNum(raw.sound.ch[k], 0, 100, 0)); });
      }
    }
    return d;
  }
  function loadSettings() {
    try {
      var raw = localStorage.getItem(KEY_SET);
      if (!raw) return defaultSettings();
      return normalizeSettings(JSON.parse(raw));
    } catch (e) { return defaultSettings(); }
  }
  function saveSettings() {
    try { localStorage.setItem(KEY_SET, JSON.stringify(S)); } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function loadLog() {
    try {
      var raw = localStorage.getItem(KEY_LOG);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (s) { return s && typeof s.ts === 'number' && typeof s.sec === 'number'; })
        .map(function (s) {
          return {
            id: typeof s.id === 'string' && s.id ? s.id : uid(),
            ts: s.ts, task: String(s.task || '집중').slice(0, 40),
            category: CATS.indexOf(s.category) >= 0 ? s.category : '기타',
            sec: Math.max(1, Math.round(s.sec)),
            memo: String(s.memo || '').slice(0, 80),
            mode: MODES[s.mode] ? s.mode : 'pomodoro'
          };
        }).slice(-MAX_SESSIONS);
    } catch (e) { return []; }
  }
  function saveLog() {
    try { localStorage.setItem(KEY_LOG, JSON.stringify(LOG)); } catch (e) { /* 무시 */ }
  }

  var S = loadSettings();
  var LOG = loadLog();

  /* ---------- 타이머 상태 ---------- */
  var phase = 'focus';        // focus | break | longbreak
  var roundInCycle = 0;
  var running = false;
  var endAt = 0;
  var remainMs = 0;
  var tickId = null;
  var swRun = false;
  var swStart = 0;
  var swElapsed = 0;
  var editingId = null;
  var toastTimer = null;
  var shareTimer = null;
  var RING_C = 2 * Math.PI * 112;

  function isSw() { return S.mode === 'stopwatch'; }
  function isCustom() { return S.mode === 'custom'; }

  function durSec() {
    if (isSw()) return 0;
    if (isCustom()) return Math.max(0, (S.cfg.custom.min | 0) * 60 + (S.cfg.custom.sec | 0));
    var c = S.cfg[S.mode];
    if (phase === 'break') return c.brk * 60;
    if (phase === 'longbreak') return c.long * 60;
    return c.focus * 60;
  }
  function phaseLabel() {
    if (isSw()) return '스톱워치';
    if (isCustom()) return '자유 카운트다운';
    if (phase === 'break') return '짧은 휴식';
    if (phase === 'longbreak') return '긴 휴식';
    return '집중';
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : pad2(m) + ':' + pad2(s);
  }
  function fmtDur(sec) {
    sec = Math.round(sec);
    if (sec <= 0) return '0분';
    if (sec < 60) return sec + '초';
    var m = Math.round(sec / 60);
    if (m < 60) return m + '분';
    var h = Math.floor(m / 60), r = m % 60;
    return r ? h + '시간 ' + r + '분' : h + '시간';
  }
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtDateTime(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function ensureTicking() {
    if (tickId !== null) return;
    tickId = setInterval(tick, 100);
  }
  function stopTickingIfIdle() {
    if (!running && !swRun && tickId !== null) { clearInterval(tickId); tickId = null; }
  }

  function view() {
    if (isSw()) {
      var el = swElapsed + (swRun ? performance.now() - swStart : 0);
      return { ms: el, sec: el / 1000, progress: ((el / 1000) % 60) / 60, isSw: true };
    }
    var total = durSec() * 1000;
    var left = running ? Math.max(0, endAt - performance.now()) : Math.max(0, remainMs);
    return { ms: left, sec: Math.ceil(left / 1000), progress: total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0, total: total, isSw: false };
  }

  function paint() {
    var v = view();
    $('time-display').textContent = fmtClock(v.sec);
    var fg = $('ring-fg');
    var frac = v.isSw ? v.progress : (v.progress >= 1 && running ? 1 : v.progress);
    if (!v.isSw && durSec() === 0) frac = 0;
    fg.style.strokeDashoffset = String(RING_C * (1 - frac));
    fg.style.opacity = frac > 0.0005 ? '1' : '0';
    fg.classList.toggle('is-break', !isSw() && !isCustom() && phase !== 'focus');
    var sub;
    if (isSw()) sub = '스톱워치 · 세션 저장으로 기록';
    else if (isCustom()) sub = '자유 카운트다운 · ' + fmtClock(durSec());
    else {
      var c = S.cfg[S.mode];
      sub = MODES[S.mode] + ' · ' + phaseLabel() + ' ' + fmtClock(durSec());
      if (S.mode === 'pomodoro') sub += ' · 사이클 ' + roundInCycle + '/' + c.rounds;
    }
    $('time-sub').textContent = sub;
    $('phase-label').textContent = phaseLabel();
    // 탭 제목
    var inProgress = running || swRun || (isSw() && swElapsed > 0) || (!isSw() && Math.abs(durSec() * 1000 - v.ms) > 500);
    if (inProgress) {
      document.title = fmtClock(v.sec) + ' ' + phaseLabel() + ' — 퀵툴즈 포커스 타이머';
    } else if (document.title !== BASE_TITLE) {
      document.title = BASE_TITLE;
    }
  }

  function updateButtons() {
    var go = running || swRun;
    $('btn-start').textContent = go ? '일시정지' : (isSw() ? '시작' : (Math.abs(durSec() * 1000 - remainMs) > 500 ? '계속' : '시작'));
    $('btn-start').setAttribute('aria-pressed', go ? 'true' : 'false');
    $('btn-finish').hidden = !isSw();
    $('btn-skip').disabled = !(S.mode === 'pomodoro' || S.mode === 'deep' || S.mode === 'short');
    $('btn-skip').title = $('btn-skip').disabled ? '뽀모도로·딥워크·단기 집중 모드에서 쓸 수 있습니다' : '';
  }

  function tick() {
    if (running && !isSw()) {
      if (endAt - performance.now() <= 0) { completePhase(); return; }
    }
    paint();
  }

  function startTimer() {
    if (isSw()) {
      if (!swRun) { swStart = performance.now(); swRun = true; ensureAudio(); ensureTicking(); paint(); updateButtons(); }
      return;
    }
    var total = durSec() * 1000;
    if (total <= 0) { toast('시간을 1초 이상으로 설정하세요.'); return; }
    if (remainMs <= 0 || remainMs > total) remainMs = total;
    endAt = performance.now() + remainMs;
    running = true;
    ensureAudio();
    ensureTicking();
    paint();
    updateButtons();
  }

  function pauseTimer() {
    if (isSw()) {
      if (swRun) { swElapsed += performance.now() - swStart; swRun = false; stopTickingIfIdle(); paint(); updateButtons(); }
      return;
    }
    if (!running) return;
    remainMs = Math.max(0, endAt - performance.now());
    running = false;
    stopTickingIfIdle();
    paint();
    updateButtons();
  }

  function toggleStart() { if (running || swRun) pauseTimer(); else startTimer(); }

  function completePhase() {
    running = false;
    var totalSec = durSec();
    var modeAt = S.mode;
    var ph = phase;
    var msg;
    if (ph === 'focus') {
      recordSession({ sec: totalSec, mode: modeAt, task: S.task, category: S.category, memo: S.memo });
      roundInCycle++;
      if (modeAt === 'custom') {
        phase = 'focus';
        remainMs = totalSec * 1000;
        msg = '자유 카운트다운 완료 — ' + fmtDur(totalSec) + '을 기록했습니다.';
      } else {
        var next = 'break';
        if (modeAt === 'pomodoro' && roundInCycle >= (S.cfg.pomodoro.rounds || 4)) next = 'longbreak';
        phase = next;
        remainMs = durSec() * 1000;
        msg = '집중 세션 기록 — ' + fmtDur(totalSec) + (S.task.trim() ? ' · ' + S.task.trim() : '') + '. 이제 ' + phaseLabel() + '이에요.';
      }
    } else {
      if (ph === 'longbreak') roundInCycle = 0;
      phase = 'focus';
      remainMs = durSec() * 1000;
      msg = '휴식 끝 — 다음 집중 세션을 시작하세요.';
    }
    chime();
    if (ph === 'focus') {
      fireNotify('집중 완료', (S.task.trim() || '집중') + ' · ' + fmtDur(totalSec) + ' 완료. 잠깐 쉬어 가세요.');
    } else {
      fireNotify('휴식 끝', '다음 집중 세션을 시작하세요.');
    }
    stopTickingIfIdle();
    paint();
    updateButtons();
    if (modeAt !== 'custom' && S.autobreak) startTimer();
    toast(msg);
  }

  function skipPhase() {
    if (!(S.mode === 'pomodoro' || S.mode === 'deep' || S.mode === 'short')) return;
    running = false;
    stopTickingIfIdle();
    if (phase === 'focus') { phase = 'break'; }
    else { if (phase === 'longbreak') roundInCycle = 0; phase = 'focus'; }
    remainMs = durSec() * 1000;
    paint(); updateButtons();
    toast(phaseLabel() + '(으)로 건너뛰었습니다.');
  }

  function resetTimer() {
    running = false; swRun = false; swElapsed = 0;
    phase = 'focus'; roundInCycle = 0;
    remainMs = isSw() ? 0 : durSec() * 1000;
    stopTickingIfIdle();
    paint(); updateButtons();
  }

  function saveStopwatch() {
    var el = swElapsed + (swRun ? performance.now() - swStart : 0);
    var sec = Math.round(el / 1000);
    if (sec < 1) { toast('먼저 스톱워치를 시작하세요.'); return; }
    recordSession({ sec: sec, mode: 'stopwatch', task: S.task, category: S.category, memo: S.memo });
    swRun = false; swElapsed = 0;
    stopTickingIfIdle(); paint(); updateButtons();
    toast('스톱워치 ' + fmtDur(sec) + '을 기록했습니다.');
  }

  /* ---------- 세션 기록 ---------- */
  function recordSession(o) {
    var s = {
      id: uid(), ts: Date.now(),
      task: String(o.task || '').trim().slice(0, 40) || '집중',
      category: CATS.indexOf(o.category) >= 0 ? o.category : '기타',
      sec: Math.max(1, Math.round(o.sec || 0)),
      memo: String(o.memo || '').trim().slice(0, 80),
      mode: MODES[o.mode] ? o.mode : S.mode
    };
    LOG.push(s);
    if (LOG.length > MAX_SESSIONS) LOG = LOG.slice(-MAX_SESSIONS);
    saveLog();
    renderLog();
    renderStats();
  }

  function renderStats() {
    var todayKey = dayKey(Date.now());
    var todaySec = 0, todayCount = 0, byDay = {};
    LOG.forEach(function (s) {
      var k = dayKey(s.ts);
      byDay[k] = (byDay[k] || 0) + s.sec;
      if (k === todayKey) { todaySec += s.sec; todayCount++; }
    });
    $('st-today').textContent = fmtDur(todaySec);
    $('st-count').innerHTML = todayCount + '<em>회</em>';
    // 스트릭: 오늘 기록이 있으면 오늘부터, 없으면 어제부터 거꾸로
    var d = new Date(); d.setHours(12, 0, 0, 0);
    if (!byDay[dayKey(d.getTime())]) d.setDate(d.getDate() - 1);
    var streak = 0;
    while (byDay[dayKey(d.getTime())] > 0) { streak++; d.setDate(d.getDate() - 1); }
    $('st-streak').innerHTML = streak + '<em>일</em>';
    // 최근 7일
    var cols = [];
    var base = new Date(); base.setHours(12, 0, 0, 0);
    var maxSec = 0, weekSec = 0;
    for (var i = 6; i >= 0; i--) {
      var dd = new Date(base.getTime()); dd.setDate(dd.getDate() - i);
      var key = dayKey(dd.getTime());
      var sec = byDay[key] || 0;
      cols.push({ key: key, sec: sec, dow: DAYS[dd.getDay()], date: pad2(dd.getMonth() + 1) + '/' + pad2(dd.getDate()), isToday: i === 0 });
      weekSec += sec;
      if (sec > maxSec) maxSec = sec;
    }
    $('st-week').textContent = fmtDur(weekSec);
    var chart = $('chart');
    chart.textContent = '';
    cols.forEach(function (c) {
      var col = document.createElement('div');
      col.className = 'chart__col' + (c.isToday ? ' is-today' : '');
      col.title = c.date + ' (' + c.dow + ') · ' + fmtDur(c.sec);
      var v = document.createElement('span');
      v.className = 'chart__v';
      v.textContent = c.sec > 0 ? String(Math.max(1, Math.round(c.sec / 60))) : '';
      var track = document.createElement('div');
      track.className = 'chart__track';
      var bar = document.createElement('div');
      bar.className = 'chart__bar' + (c.sec > 0 ? '' : ' is-zero');
      if (c.sec > 0) bar.style.height = Math.max(5, Math.round(c.sec / maxSec * 100)) + '%';
      track.appendChild(bar);
      var dow = document.createElement('span');
      dow.className = 'chart__d';
      dow.textContent = c.dow;
      var date = document.createElement('span');
      date.className = 'chart__date';
      date.textContent = c.date;
      col.appendChild(v); col.appendChild(track); col.appendChild(dow); col.appendChild(date);
      chart.appendChild(col);
    });
    $('chart-note').textContent = '최근 7일 합계 ' + fmtDur(weekSec) + ' · 막대 위 숫자는 분(分), 가장 긴 날을 100%로 표시합니다.';
  }

  function renderLog() {
    var tb = $('log-body');
    tb.textContent = '';
    var list = LOG.slice().sort(function (a, b) { return b.ts - a.ts; });
    $('log-count').textContent = list.length + '건';
    $('log-empty').hidden = list.length > 0;
    $('tbl-log').parentNode.hidden = list.length === 0;
    list.forEach(function (s) {
      var tr = document.createElement('tr');
      tr.dataset.id = s.id;
      function cell(text, cls) { var td = document.createElement('td'); if (cls) td.className = cls; td.textContent = text; tr.appendChild(td); return td; }
      cell(fmtDateTime(s.ts), 'ft-col-date');
      cell(s.task, 'ft-col-task');
      cell(s.category, 'ft-col-cat');
      cell(MODES[s.mode] || s.mode, 'ft-col-mode');
      cell(fmtDur(s.sec), 'ft-col-dur num');
      cell(s.memo || '—', 'ft-col-memo');
      var td = document.createElement('td');
      td.className = 'ft-col-act';
      var b1 = document.createElement('button');
      b1.type = 'button'; b1.className = 'mini'; b1.dataset.act = 'edit'; b1.textContent = '수정';
      b1.setAttribute('aria-label', s.task + ' 세션 수정');
      var b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'mini mini--del'; b2.dataset.act = 'del'; b2.textContent = '삭제';
      b2.setAttribute('aria-label', s.task + ' 세션 삭제');
      td.appendChild(b1); td.appendChild(b2);
      tr.appendChild(td);
      tb.appendChild(tr);
    });
    if (editingId && !LOG.some(function (s) { return s.id === editingId; })) closeEdit();
  }

  function openEdit(id) {
    var s = LOG.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    editingId = id;
    $('e-task').value = s.task;
    $('e-category').value = s.category;
    $('e-min').value = String(Math.round(s.sec / 60 * 10) / 10);
    $('e-memo').value = s.memo;
    $('edit-box').hidden = false;
    $('e-task').focus();
  }
  function closeEdit() { editingId = null; $('edit-box').hidden = true; }

  function saveEdit() {
    if (!editingId) return;
    var s = LOG.filter(function (x) { return x.id === editingId; })[0];
    if (!s) { closeEdit(); return; }
    var min = clampNum($('e-min').value, 0.1, 999, 0);
    if (min <= 0) { toast('집중 시간을 0보다 크게 입력하세요.'); return; }
    s.task = $('e-task').value.trim().slice(0, 40) || '집중';
    s.category = CATS.indexOf($('e-category').value) >= 0 ? $('e-category').value : '기타';
    s.sec = Math.max(1, Math.round(min * 60));
    s.memo = $('e-memo').value.trim().slice(0, 80);
    saveLog(); closeEdit(); renderLog(); renderStats();
    toast('세션을 수정했습니다.');
  }

  function deleteSession(id) {
    var before = LOG.length;
    LOG = LOG.filter(function (x) { return x.id !== id; });
    if (LOG.length === before) return;
    if (editingId === id) closeEdit();
    saveLog(); renderLog(); renderStats();
    toast('세션을 삭제했습니다.');
  }

  /* ---------- 내보내기 / 불러오기 ---------- */
  function csvCell(v) {
    v = String(v == null ? '' : v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }
  function downloadCsv() {
    if (!LOG.length) { toast('저장할 세션이 없습니다.'); return; }
    var head = ['날짜', '시각', '태스크', '카테고리', '모드', '집중(분)', '집중(초)', '메모'];
    var rows = LOG.slice().sort(function (a, b) { return a.ts - b.ts; }).map(function (s) {
      var d = new Date(s.ts);
      return [fmtDate(d), pad2(d.getHours()) + ':' + pad2(d.getMinutes()), s.task, s.category, MODES[s.mode] || s.mode, (s.sec / 60).toFixed(1), String(s.sec), s.memo];
    });
    var csv = '\uFEFF' + [head].concat(rows).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
    download('quicktools-focus-log-' + fmtDate(new Date()).replace(/-/g, '') + '.csv', csv, 'text/csv;charset=utf-8');
    toast('세션 ' + LOG.length + '건을 CSV로 내려받았습니다.');
  }
  function downloadJson() {
    var payload = {
      app: 'quicktools-focus-timer', version: 1,
      exportedAt: new Date().toISOString(),
      sessions: LOG.slice().sort(function (a, b) { return a.ts - b.ts; }),
      settings: { mode: S.mode, cfg: S.cfg, task: S.task, category: S.category, autobreak: S.autobreak, sound: S.sound, theme: S.theme }
    };
    download('quicktools-focus-backup-' + fmtDate(new Date()).replace(/-/g, '') + '.json', JSON.stringify(payload, null, 1), 'application/json');
    toast('세션 ' + LOG.length + '건을 JSON으로 백업했습니다.');
  }
  function restoreJson(file) {
    if (!file) return;
    file.text().then(function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { toast('JSON 파일을 읽지 못했습니다. 이 도구에서 내려받은 파일인지 확인하세요.'); return; }
      var arr = Array.isArray(obj) ? obj : (obj && Array.isArray(obj.sessions) ? obj.sessions : null);
      if (!arr) { toast('세션 목록이 없는 JSON 파일입니다.'); return; }
      var have = {};
      LOG.forEach(function (s) { have[s.id] = true; });
      var added = 0;
      arr.forEach(function (s) {
        if (!s || typeof s.ts !== 'number' || typeof s.sec !== 'number' || !isFinite(s.ts) || !isFinite(s.sec)) return;
        var id = typeof s.id === 'string' && s.id ? s.id : uid();
        if (have[id]) return;
        have[id] = true;
        LOG.push({
          id: id, ts: s.ts,
          task: String(s.task || '집중').slice(0, 40),
          category: CATS.indexOf(s.category) >= 0 ? s.category : '기타',
          sec: Math.max(1, Math.round(s.sec)),
          memo: String(s.memo || '').slice(0, 80),
          mode: MODES[s.mode] ? s.mode : 'pomodoro'
        });
        added++;
      });
      if (LOG.length > MAX_SESSIONS) LOG = LOG.slice(-MAX_SESSIONS);
      saveLog(); renderLog(); renderStats();
      toast(added > 0 ? added + '건을 불러왔습니다.' : '새로 추가할 기록이 없습니다.');
    }).catch(function () { toast('JSON 파일을 읽지 못했습니다.'); });
  }

  /* ---------- 공유 링크 ---------- */
  function b64urlEncode(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function sharePayload() {
    return { v: 1, m: S.mode, t: S.task, c: S.category, ab: S.autobreak ? 1 : 0, cfg: S.cfg };
  }
  function encodeShare(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream !== 'undefined') {
      try {
        var cs = new CompressionStream('deflate-raw');
        var stream = new Blob([bytes]).stream().pipeThrough(cs);
        return new Response(stream).arrayBuffer().then(function (buf) {
          return '#z=' + b64urlEncode(new Uint8Array(buf));
        }).catch(function () { return '#u=' + b64urlEncode(bytes); });
      } catch (e) { /* 폴백 */ }
    }
    return Promise.resolve('#u=' + b64urlEncode(bytes));
  }
  function decodeShare(hash) {
    if (hash.indexOf('#z=') === 0) {
      if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('unsupported'));
      var comp = b64urlDecode(hash.slice(3));
      var ds = new DecompressionStream('deflate-raw');
      var stream = new Blob([comp]).stream().pipeThrough(ds);
      return new Response(stream).arrayBuffer().then(function (buf) {
        return JSON.parse(new TextDecoder().decode(buf));
      });
    }
    if (hash.indexOf('#u=') === 0) {
      return Promise.resolve(JSON.parse(new TextDecoder().decode(b64urlDecode(hash.slice(3)))));
    }
    return Promise.resolve(null);
  }
  function applyShare(p) {
    if (!p || typeof p !== 'object' || !MODES[p.m]) return false;
    S.mode = p.m;
    if (typeof p.t === 'string') S.task = p.t.slice(0, 40);
    if (CATS.indexOf(p.c) >= 0) S.category = p.c;
    S.autobreak = p.ab !== 0 && p.ab !== false;
    if (p.cfg && typeof p.cfg === 'object') {
      ['pomodoro', 'deep', 'short'].forEach(function (m) {
        var c = p.cfg[m]; if (!c || typeof c !== 'object') return;
        S.cfg[m].focus = Math.round(clampNum(c.focus, 1, 180, S.cfg[m].focus));
        S.cfg[m].brk = Math.round(clampNum(c.brk, 1, 180, S.cfg[m].brk));
        S.cfg[m].long = Math.round(clampNum(c.long, 1, 180, S.cfg[m].long));
        S.cfg[m].rounds = Math.round(clampNum(c.rounds, 1, 12, S.cfg[m].rounds));
      });
      var cu = p.cfg.custom;
      if (cu && typeof cu === 'object') {
        S.cfg.custom.min = Math.round(clampNum(cu.min, 0, 300, S.cfg.custom.min));
        S.cfg.custom.sec = Math.round(clampNum(cu.sec, 0, 59, S.cfg.custom.sec));
      }
    }
    return true;
  }
  function currentShareUrl() {
    return location.origin + location.pathname + ($('url-share').dataset.hash || '');
  }
  function scheduleShare() {
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      encodeShare(sharePayload()).then(function (hash) {
        var el = $('url-share');
        el.dataset.hash = hash;
        el.value = location.origin + location.pathname + hash;
        $('url-len').textContent = String(el.value.length);
      });
    }, 180);
  }
  function reflectShare() {
    var hash = $('url-share').dataset.hash || '';
    if (!hash) return;
    try {
      history.replaceState(null, '', location.pathname + location.search + hash);
      $('share-state').textContent = '주소창에 반영됨 — 이 주소를 북마크하거나 공유하세요.';
      toast('주소창에 반영했습니다. 이 주소를 북마크하거나 공유하세요.');
    } catch (e) { toast('주소를 바꾸지 못했습니다.'); }
  }
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, okMsg); });
    } else { fallbackCopy(text, okMsg); }
  }
  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? okMsg : '복사가 막혀 있습니다. 주소 칸을 길게 눌러 직접 복사하세요.');
    } catch (e) { toast('복사가 막혀 있습니다. 주소 칸을 길게 눌러 직접 복사하세요.'); }
  }

  /* ---------- Web Audio 백색소음 ---------- */
  var AUDIO = { ctx: null, master: null, gains: {}, sources: [] };

  function masterValue() {
    if (S.sound.muted) return 0;
    return Math.pow(clampNum(S.sound.master, 0, 100, 80) / 100, 1.5) * 0.9;
  }
  function chValue(ch) {
    return Math.pow(clampNum(S.sound.ch[ch], 0, 100, 0) / 100, 1.5) * 0.85 * CH_TRIM[ch];
  }
  function buildNoiseBuffers(ctx) {
    var sr = ctx.sampleRate, len = Math.floor(sr * 4);
    var mk = function () { return ctx.createBuffer(1, len, sr); };
    var out = {};
    var i, w;
    // 화이트
    var bw = mk(), dw = bw.getChannelData(0);
    for (i = 0; i < len; i++) dw[i] = Math.random() * 2 - 1;
    out.white = bw;
    // 핑크 (Paul Kellet 경제형 필터)
    var bp = mk(), dp = bp.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (i = 0; i < len; i++) {
      w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      dp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.2;
      b6 = w * 0.115926;
    }
    out.pink = bp; out.rain = bp;
    // 브라운
    var br = mk(), dr = br.getChannelData(0), last = 0;
    for (i = 0; i < len; i++) {
      w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      dr[i] = last * 3.2;
    }
    out.brown = br;
    // 모닥불: 저음 럼블 + 불규칙 크랙
    var bf = mk(), df = bf.getChannelData(0), lp = 0, env = 0;
    for (i = 0; i < len; i++) {
      w = Math.random() * 2 - 1;
      lp += 0.012 * (w - lp);
      env *= 0.9984;
      if (Math.random() < 0.00022) env = 0.35 + Math.random() * 0.65;
      df[i] = lp * 4.9 + env * (Math.random() * 2 - 1) * 0.45;
    }
    out.fire = bf;
    // 카페: 420Hz 저역 통과 웅성거림 + 느린 흔들림
    var bc = mk(), dc = bc.getChannelData(0), lpc = 0;
    var a = 1 - Math.exp(-2 * Math.PI * 420 / sr);
    for (i = 0; i < len; i++) {
      w = Math.random() * 2 - 1;
      lpc += a * (w - lpc);
      var t = i / sr;
      var wob = 0.78 + 0.14 * Math.sin(2 * Math.PI * 0.37 * t) + 0.08 * Math.sin(2 * Math.PI * 0.91 * t + 1.1);
      dc[i] = lpc * 5.2 * wob;
    }
    out.cafe = bc;
    return out;
  }
  function updateAudioState() {
    var el = $('audio-state');
    if (!AUDIO.ctx) return;
    el.textContent = '오디오 켜짐 (' + (AUDIO.ctx.state === 'running' ? '재생 중' : AUDIO.ctx.state) + ') · Web Audio 합성, 오디오 파일 0개';
  }
  function ensureAudio() {
    if (AUDIO.ctx) {
      if (AUDIO.ctx.state === 'suspended') { try { AUDIO.ctx.resume(); } catch (e) { /* 무시 */ } }
      updateAudioState();
      return AUDIO.ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { $('audio-state').textContent = '이 브라우저는 Web Audio API를 지원하지 않아 소리를 낼 수 없습니다.'; return null; }
    try {
      var ctx = new AC();
      var master = ctx.createGain();
      master.gain.value = masterValue();
      master.connect(ctx.destination);
      var bufs = buildNoiseBuffers(ctx);
      CH_KEYS.forEach(function (ch) {
        var src = ctx.createBufferSource();
        src.buffer = bufs[ch]; src.loop = true;
        var g = ctx.createGain();
        g.gain.value = chValue(ch);
        var tail = src;
        if (ch === 'rain') {
          var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
          var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
          var mod = ctx.createGain(); mod.gain.value = 0.85;
          var lfo = ctx.createOscillator(); lfo.frequency.value = 0.22;
          var lfoG = ctx.createGain(); lfoG.gain.value = 0.15;
          lfo.connect(lfoG); lfoG.connect(mod.gain);
          src.connect(hp); hp.connect(lp); lp.connect(mod);
          tail = mod;
          lfo.start();
        } else if (ch === 'fire') {
          var lpF = ctx.createBiquadFilter(); lpF.type = 'lowpass'; lpF.frequency.value = 2600;
          src.connect(lpF); tail = lpF;
        } else if (ch === 'cafe') {
          var lpC = ctx.createBiquadFilter(); lpC.type = 'lowpass'; lpC.frequency.value = 900;
          src.connect(lpC); tail = lpC;
        }
        tail.connect(g); g.connect(master);
        src.start();
        AUDIO.gains[ch] = g; AUDIO.sources.push(src);
      });
      AUDIO.ctx = ctx; AUDIO.master = master;
      if (ctx.onstatechange === null) ctx.onstatechange = updateAudioState;
      updateAudioState();
      return ctx;
    } catch (e) {
      $('audio-state').textContent = '오디오를 시작하지 못했습니다: ' + (e && e.message ? e.message : e);
      return null;
    }
  }
  function applyChannel(ch) {
    if (AUDIO.ctx && AUDIO.gains[ch]) AUDIO.gains[ch].gain.setTargetAtTime(chValue(ch), AUDIO.ctx.currentTime, 0.03);
  }
  function applyMaster() {
    if (AUDIO.ctx && AUDIO.master) AUDIO.master.gain.setTargetAtTime(masterValue(), AUDIO.ctx.currentTime, 0.03);
  }
  function toggleMute() {
    S.sound.muted = !S.sound.muted;
    applyMaster();
    updateMuteUI();
    saveSettings();
    toast(S.sound.muted ? '소리를 음소거했습니다.' : '소리를 켰습니다.');
  }
  function updateMuteUI() {
    var b = $('btn-mute');
    b.textContent = S.sound.muted ? '음소거됨 · 켜기' : '소리 켜짐 · 음소거';
    b.setAttribute('aria-pressed', S.sound.muted ? 'true' : 'false');
    $('master-val').textContent = String(S.sound.master);
  }
  function chime() {
    if (S.sound.muted) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + 0.03;
      [[880, 0, 0.28], [1318.51, 0.16, 0.2], [1760, 0.32, 0.14]].forEach(function (n) {
        var o = ctx.createOscillator(), v = ctx.createGain();
        o.type = 'sine'; o.frequency.value = n[0];
        v.gain.setValueAtTime(0.0001, t0 + n[1]);
        v.gain.exponentialRampToValueAtTime(n[2], t0 + n[1] + 0.02);
        v.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 1.1);
        o.connect(v); v.connect(AUDIO.master || ctx.destination);
        o.start(t0 + n[1]); o.stop(t0 + n[1] + 1.2);
      });
    } catch (e) { /* 차임 실패는 무시 */ }
  }

  function fireNotify(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(title, { body: body, tag: 'qt-focus-timer' }); } catch (e) { /* 무시 */ }
  }
  function updateNotifyUI() {
    var el = $('notify-state');
    var btn = $('btn-notify');
    if (!('Notification' in window)) { el.textContent = '이 브라우저는 알림 미지원'; btn.disabled = true; return; }
    var p = Notification.permission;
    $('notify-state').textContent = p === 'granted' ? '알림 허용됨' : (p === 'denied' ? '알림 차단됨 (사이트 설정에서 변경)' : '알림 꺼짐');
    btn.textContent = p === 'granted' ? '알림 허용됨' : '완료 알림 허용';
    btn.disabled = p === 'denied';
  }
  function requestNotify() {
    if (!('Notification' in window)) { toast('이 브라우저는 알림을 지원하지 않습니다.'); return; }
    try {
      var r = Notification.requestPermission(function () { updateNotifyUI(); });
      if (r && r.then) r.then(function () { updateNotifyUI(); toast(Notification.permission === 'granted' ? '완료 알림을 허용했습니다.' : '알림 권한이 허용되지 않았습니다.'); });
      else { updateNotifyUI(); }
    } catch (e) { toast('알림 권한을 요청하지 못했습니다.'); }
  }

  /* ---------- UI 동기화 ---------- */
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', S.theme === 'dark' ? 'dark' : 'light');
    var b = $('btn-theme');
    b.textContent = S.theme === 'dark' ? '라이트 모드' : '다크 모드';
    b.setAttribute('aria-pressed', S.theme === 'dark' ? 'true' : 'false');
  }

  function syncUI() {
    // 모드
    Array.prototype.forEach.call(document.querySelectorAll('#mode-seg button'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.mode === S.mode ? 'true' : 'false');
    });
    // 과제
    $('in-task').value = S.task;
    $('sel-category').value = S.category;
    $('in-memo').value = S.memo;
    $('chk-autobreak').checked = !!S.autobreak;
    // 시간 설정
    var c = S.cfg[S.mode === 'custom' ? 'pomodoro' : (S.mode === 'stopwatch' ? 'pomodoro' : S.mode)];
    $('in-focus').value = String(c.focus);
    $('in-brk').value = String(c.brk);
    $('in-long').value = String(c.long);
    $('in-rounds').value = String(c.rounds);
    $('in-c-min').value = String(S.cfg.custom.min);
    $('in-c-sec').value = String(S.cfg.custom.sec);
    $('dur-pomo').hidden = S.mode === 'custom' || S.mode === 'stopwatch';
    $('dur-custom').hidden = S.mode !== 'custom';
    $('dur-note').hidden = !(S.mode === 'custom' || S.mode === 'stopwatch');
    // 소리
    CH_KEYS.forEach(function (ch) {
      var inp = document.querySelector('[data-vol="' + ch + '"]');
      inp.value = String(S.sound.ch[ch]);
      var lab = $('vol-' + ch);
      if (lab) lab.textContent = String(S.sound.ch[ch]);
    });
    $('master-vol').value = String(S.sound.master);
    updateMuteUI();
    applyTheme();
    updateNotifyUI();
    updateButtons();
  }

  function currentPomoCfg() { return S.mode === 'pomodoro' || S.mode === 'deep' || S.mode === 'short' ? S.cfg[S.mode] : S.cfg.pomodoro; }

  function onModeClick(mode) {
    if (!MODES[mode]) return;
    S.mode = mode;
    S.task = $('in-task').value.slice(0, 40);
    S.category = $('sel-category').value;
    S.memo = $('in-memo').value.slice(0, 80);
    phase = 'focus'; roundInCycle = 0; running = false; swRun = false; swElapsed = 0;
    remainMs = isSw() ? 0 : durSec() * 1000;
    stopTickingIfIdle();
    saveSettings(); syncUI(); paint(); scheduleShare();
  }

  function onDurationChange() {
    var m = S.mode === 'pomodoro' || S.mode === 'deep' || S.mode === 'short' ? S.mode : 'pomodoro';
    var c = S.cfg[m];
    c.focus = Math.round(clampNum($('in-focus').value, 1, 180, c.focus));
    c.brk = Math.round(clampNum($('in-brk').value, 1, 180, c.brk));
    c.long = Math.round(clampNum($('in-long').value, 1, 180, c.long));
    c.rounds = Math.round(clampNum($('in-rounds').value, 1, 12, c.rounds));
    if (S.mode === 'pomodoro' || S.mode === 'deep' || S.mode === 'short') {
      $('in-focus').value = String(c.focus); $('in-brk').value = String(c.brk);
      $('in-long').value = String(c.long); $('in-rounds').value = String(c.rounds);
      if (!running) { roundInCycle = 0; phase = 'focus'; remainMs = durSec() * 1000; }
    }
    saveSettings(); updateButtons(); paint(); scheduleShare();
  }
  function onCustomChange() {
    S.cfg.custom.min = Math.round(clampNum($('in-c-min').value, 0, 300, S.cfg.custom.min));
    S.cfg.custom.sec = Math.round(clampNum($('in-c-sec').value, 0, 59, S.cfg.custom.sec));
    $('in-c-min').value = String(S.cfg.custom.min);
    $('in-c-sec').value = String(S.cfg.custom.sec);
    if (S.mode === 'custom' && !running) remainMs = durSec() * 1000;
    saveSettings(); paint(); updateButtons(); scheduleShare();
  }

  function setPreset(name) {
    var p = PRESETS[name]; if (!p) return;
    CH_KEYS.forEach(function (ch) {
      S.sound.ch[ch] = p[ch];
      document.querySelector('[data-vol="' + ch + '"]').value = String(p[ch]);
      var lab = $('vol-' + ch); if (lab) lab.textContent = String(p[ch]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.preset === name ? 'true' : 'false');
    });
    ensureAudio();
    CH_KEYS.forEach(applyChannel);
    saveSettings();
    var label = { study: '독서·공부', code: '코딩 딥워크', sleep: '수면·휴식', silent: '무음' }[name];
    if (name === 'silent') {
      CH_KEYS.forEach(function (ch) { if (AUDIO.ctx && AUDIO.gains[ch]) AUDIO.gains[ch].gain.value = 0; });
      toast('모든 소리를 0으로 맞췄습니다.');
    } else {
      toast(label + ' 프리셋을 적용했습니다.');
    }
  }
  function clearPresetState() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (b) { b.setAttribute('aria-pressed', 'false'); });
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 6000);
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind() {
    $('mode-seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-mode]');
      if (b) onModeClick(b.dataset.mode);
    });
    $('btn-start').addEventListener('click', toggleStart);
    $('btn-skip').addEventListener('click', skipPhase);
    $('btn-reset').addEventListener('click', resetTimer);
    $('btn-finish').addEventListener('click', saveStopwatch);

    $('in-task').addEventListener('input', function () { S.task = this.value.slice(0, 40); saveSettings(); scheduleShare(); });
    $('sel-category').addEventListener('change', function () { S.category = this.value; saveSettings(); scheduleShare(); });
    $('in-memo').addEventListener('input', function () { S.memo = this.value.slice(0, 80); saveSettings(); });
    $('chk-autobreak').addEventListener('change', function () { S.autobreak = this.checked; saveSettings(); scheduleShare(); });
    ['in-focus', 'in-brk', 'in-long', 'in-rounds'].forEach(function (id) { $(id).addEventListener('change', onDurationChange); });
    ['in-c-min', 'in-c-sec'].forEach(function (id) { $(id).addEventListener('change', onCustomChange); });

    $('btn-notify').addEventListener('click', requestNotify);
    $('btn-theme').addEventListener('click', function () {
      S.theme = S.theme === 'dark' ? 'light' : 'dark';
      applyTheme(); saveSettings();
    });

    $('btn-mute').addEventListener('click', toggleMute);
    $('master-vol').addEventListener('input', function () {
      S.sound.master = Math.round(clampNum(this.value, 0, 100, 80));
      updateMuteUI(); ensureAudio(); applyMaster(); saveSettings();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (b) {
      b.addEventListener('click', function () { setPreset(b.dataset.preset); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.noise [data-vol]'), function (inp) {
      inp.addEventListener('input', function () {
        var ch = inp.dataset.vol;
        S.sound.ch[ch] = Math.round(clampNum(inp.value, 0, 100, 0));
        $('vol-' + ch).textContent = String(S.sound.ch[ch]);
        clearPresetState();
        ensureAudio(); applyChannel(ch); saveSettings();
      });
    });

    $('log-body').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      var tr = b.closest('tr'); if (!tr) return;
      var id = tr.dataset.id;
      if (b.dataset.act === 'edit') openEdit(id);
      else if (b.dataset.act === 'del') deleteSession(id);
    });
    $('btn-save-edit').addEventListener('click', saveEdit);
    $('btn-cancel-edit').addEventListener('click', closeEdit);

    $('btn-dl-csv').addEventListener('click', downloadCsv);
    $('btn-dl-json').addEventListener('click', downloadJson);
    $('file-json').addEventListener('change', function () { restoreJson(this.files && this.files[0]); this.value = ''; });

    $('btn-make-url').addEventListener('click', reflectShare);
    $('btn-copy-url').addEventListener('click', function () {
      var el = $('url-share');
      if (!el.value) { toast('공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요.'); return; }
      copyText(el.value, '공유 링크를 복사했습니다.');
    });

    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target || {};
      var tag = (t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) return;
      if (e.code === 'Space' || e.key === ' ') {
        if (tag === 'a') return;
        e.preventDefault();
        if (!e.repeat) toggleStart();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetTimer();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      }
    });
  }

  /* ---------- 시작 ---------- */
  function init() {
    bind();
    var hash = location.hash || '';
    var shared = false;
    function afterHash() {
      if (shared) {
        $('share-banner').hidden = false;
        $('share-state').textContent = '공유 링크에서 설정을 불러왔습니다.';
      }
      remainMs = isSw() ? 0 : durSec() * 1000;
      syncUI();
      paint();
      updateButtons();
      renderLog();
      renderStats();
      scheduleShare();
      if (shared) {
        encodeShare(sharePayload()).then(function (h) {
          $('url-share').dataset.hash = h;
          $('url-share').value = location.origin + location.pathname + h;
          $('url-len').textContent = String($('url-share').value.length);
        });
      }
    }
    if (hash.indexOf('#z=') === 0 || hash.indexOf('#u=') === 0) {
      decodeShare(hash).then(function (p) {
        shared = applyShare(p);
        if (shared) saveSettings();
      }).catch(function () { shared = false; }).then(afterHash);
    } else {
      afterHash();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
