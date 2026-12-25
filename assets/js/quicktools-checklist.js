/*!
 * 퀵툴즈(QuickTools) /checklist/ 상황별 자가점검표 (2026-12-25)
 * - 체크 상태는 이 브라우저의 localStorage(qt_checklist_v1)에만 저장합니다.
 * - 탭은 ?tab=yearend|housing|career|docs 로 바로 열 수 있습니다.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'qt_checklist_v1';
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var tabBtns = $$('[role="tab"][data-cl-tabbtn]');
  var panels = $$('[data-cl-panel]');
  if (!tabBtns.length || !panels.length) return;

  var tabIds = tabBtns.map(function (b) { return b.getAttribute('data-cl-tabbtn'); });
  var panelOf = {};
  panels.forEach(function (p) { panelOf[p.getAttribute('data-cl-panel')] = p; });

  var state = { checked: {} };
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.checked && typeof parsed.checked === 'object') {
        state.checked = parsed.checked;
      }
    }
  } catch (e) { /* localStorage 사용 불가(사생활 보호 모드 등)면 메모리 상태로만 동작 */ }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ checked: state.checked })); } catch (e) {}
  }

  function itemsOf(tabId) {
    return $$('input[data-cl-id]', panelOf[tabId]);
  }

  function isChecked(id) { return !!state.checked[id]; }

  function countOf(tabId) {
    var items = itemsOf(tabId);
    var n = 0;
    items.forEach(function (cb) { if (isChecked(cb.getAttribute('data-cl-id'))) n++; });
    return { n: n, total: items.length };
  }

  var countEl = document.getElementById('cl-count');
  var pctEl = document.getElementById('cl-pct');
  var barEl = document.getElementById('cl-bar');
  var fillEl = document.getElementById('cl-fill');
  var statusEl = document.getElementById('cl-status');
  var resetBtn = document.getElementById('cl-reset');
  var copyBtn = document.getElementById('cl-copy');
  var activeTab = tabIds[0];
  var statusTimer = null;

  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    if (statusTimer) clearTimeout(statusTimer);
    if (msg) statusTimer = setTimeout(function () { statusEl.textContent = ''; }, 4000);
  }

  function paintTab(tabId) {
    var c = countOf(tabId);
    var badge = $('[data-cl-tabbadge="' + tabId + '"]');
    if (badge) badge.textContent = c.n + '/' + c.total;
    if (tabId === activeTab) {
      var pct = c.total ? Math.round((c.n / c.total) * 100) : 0;
      if (countEl) countEl.textContent = c.n + ' / ' + c.total + ' 항목 완료';
      if (pctEl) pctEl.textContent = pct + '%';
      if (barEl) {
        barEl.setAttribute('aria-valuemax', String(c.total));
        barEl.setAttribute('aria-valuenow', String(c.n));
        barEl.setAttribute('aria-valuetext', c.n + ' / ' + c.total + ' 완료 (' + pct + '%)');
      }
      if (fillEl) fillEl.style.width = pct + '%';
    }
  }

  function syncCheckboxes(tabId) {
    itemsOf(tabId).forEach(function (cb) {
      cb.checked = isChecked(cb.getAttribute('data-cl-id'));
    });
  }

  function activate(tabId, updateUrl) {
    if (tabIds.indexOf(tabId) < 0) tabId = tabIds[0];
    activeTab = tabId;
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-cl-tabbtn') === tabId;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (p) {
      p.hidden = p.getAttribute('data-cl-panel') !== tabId;
    });
    if (updateUrl !== false && window.history && history.replaceState) {
      try { history.replaceState(null, '', location.pathname + '?tab=' + tabId); } catch (e) {}
    }
    paintTab(tabId);
    setStatus('');
  }

  tabBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      activate(b.getAttribute('data-cl-tabbtn'), true);
    });
    b.addEventListener('keydown', function (ev) {
      var i = tabIds.indexOf(b.getAttribute('data-cl-tabbtn'));
      var next = -1;
      if (ev.key === 'ArrowRight') next = (i + 1) % tabIds.length;
      else if (ev.key === 'ArrowLeft') next = (i - 1 + tabIds.length) % tabIds.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = tabIds.length - 1;
      if (next < 0) return;
      ev.preventDefault();
      var nb = tabBtns[next];
      activate(nb.getAttribute('data-cl-tabbtn'), true);
      nb.focus();
    });
  });

  $$('input[data-cl-id]').forEach(function (cb) {
    cb.addEventListener('change', function () {
      var id = cb.getAttribute('data-cl-id');
      var tabId = cb.getAttribute('data-cl-tab');
      if (cb.checked) state.checked[id] = true;
      else delete state.checked[id];
      save();
      paintTab(tabId);
      setStatus(cb.checked ? '체크했습니다. 이 브라우저에만 저장됩니다.' : '체크를 해제했습니다.');
    });
  });

  function tabLabel(tabId) {
    var b = $('[role="tab"][data-cl-tabbtn="' + tabId + '"]');
    if (!b) return tabId;
    var clone = b.cloneNode(true);
    $$('.cl-tabn', clone).forEach(function (x) { x.remove(); });
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function summary(tabId) {
    tabId = tabId || activeTab;
    var panel = panelOf[tabId];
    var c = countOf(tabId);
    var lines = ['[퀵툴즈 점검표] ' + tabLabel(tabId) + ' — ' + c.n + '/' + c.total + ' 완료'];
    $$('input[data-cl-id]', panel).forEach(function (cb) {
      var id = cb.getAttribute('data-cl-id');
      var item = cb.closest('.cl-item');
      var t = item ? ($('.cl-item__t', item) || {}).textContent || '' : id;
      lines.push((isChecked(id) ? '☑ ' : '☐ ') + t.trim());
    });
    lines.push('https://quicktool.kr/checklist/?tab=' + tabId);
    lines.push('체크 내용은 이 브라우저에만 저장됩니다.');
    return lines.join('\n');
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
    } else {
      done(legacyCopy(text));
    }
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      itemsOf(activeTab).forEach(function (cb) {
        delete state.checked[cb.getAttribute('data-cl-id')];
      });
      save();
      syncCheckboxes(activeTab);
      paintTab(activeTab);
      setStatus('이 탭의 체크를 초기화했습니다.');
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var text = summary(activeTab);
      copyText(text, function (ok) {
        setStatus(ok ? '요약을 복사했습니다. 메모·메신저에 붙여 넣어 보세요.' : '복사가 막혀 있습니다. 브라우저 권한을 확인해 주세요.');
      });
    });
  }

  // 다른 탭(브라우저 탭)에서 바뀐 경우 동기화
  window.addEventListener('storage', function (ev) {
    if (ev.key !== STORAGE_KEY || !ev.newValue) return;
    try {
      var p = JSON.parse(ev.newValue);
      if (p && p.checked) {
        state.checked = p.checked;
        tabIds.forEach(function (id) { syncCheckboxes(id); paintTab(id); });
      }
    } catch (e) {}
  });

  // 초기 탭: ?tab= → #hash → 첫 탭
  var initial = tabIds[0];
  try {
    var qp = new URLSearchParams(location.search).get('tab');
    if (qp && tabIds.indexOf(qp) >= 0) initial = qp;
    else if (location.hash && tabIds.indexOf(location.hash.slice(1)) >= 0) initial = location.hash.slice(1);
  } catch (e) {}
  tabIds.forEach(function (id) { syncCheckboxes(id); paintTab(id); });
  activate(initial, false);

  // 디버그·검증용 읽기 전용 핸들
  window.QT_CHECKLIST = {
    storageKey: STORAGE_KEY,
    summary: summary,
    countOf: countOf,
    checked: function () { return Object.keys(state.checked); },
    activeTab: function () { return activeTab; }
  };
})();
