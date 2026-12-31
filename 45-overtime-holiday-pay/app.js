/* 2027 연장·야간·휴일근로수당 계산기 — 5인 이상 / 5인 미만 비교 · 포괄임금 역검증
   근거:
     근로기준법 제50조(1일 8시간·1주 40시간), 제53조(연장근로 한도), 제56조(연장·야간 및 휴일근로 가산임금),
     제57조(보상휴가), 제11조·시행령 제7조 별표1(상시 4명 이하 사업장 미적용 규정),
     최저임금법 제10조, 고용노동부고시 제2026-60호(2027년 최저임금 10,700원, 2026-08-05),
     2027년 4대보험: 국민연금법 부칙(2027년 10.0%), 국민건강보험법 시행령 제44조(7.19% 동결),
     노인장기요양보험법 시행령 제4조(건강보험료의 13.90%, 대통령령 제37003호),
     보험료징수법 시행령 제12조(실업급여 2.0%, 대통령령 제37053호).
   100% 브라우저 로컬 처리. 입력값은 서버로 전송하지 않는다. */
(function () {
  "use strict";

  var MIN_WAGE_2027 = 10700;
  var DAY_MIN = 480;          /* 1일 8시간 */
  var NIGHT_START = 22 * 60;  /* 22:00 */
  var NIGHT_END = 6 * 60;     /* 06:00 */

  /* key, 이름, 5인 이상 총배수(%), 가산(%), 소정근로 내(1) */
  var CATS = [
    { key: "reg",  name: "일반",                total: 100, prem: 0,   sched: 1 },
    { key: "regN", name: "야간(일반)",           total: 150, prem: 50,  sched: 1 },
    { key: "ot",   name: "연장",                total: 150, prem: 50,  sched: 0 },
    { key: "otN",  name: "연장+야간",            total: 200, prem: 100, sched: 0 },
    { key: "h1",   name: "휴일 8시간 이내",       total: 150, prem: 50,  sched: 0 },
    { key: "h1N",  name: "휴일 8시간 이내+야간",  total: 200, prem: 100, sched: 0 },
    { key: "h2",   name: "휴일 8시간 초과",       total: 200, prem: 100, sched: 0 },
    { key: "h2N",  name: "휴일 8시간 초과+야간",  total: 250, prem: 150, sched: 0 }
  ];
  var CAT_OF = {};
  var ORDER = [];
  (function () {
    for (var i = 0; i < CATS.length; i++) { CAT_OF[CATS[i].key] = CATS[i]; ORDER.push(CATS[i].key); }
  })();

  var HOUR_ROWS = [
    { name: "일반",                  total: 100, prem: 0 },
    { name: "연장",                  total: 150, prem: 50 },
    { name: "야간 (22:00~06:00)",     total: 150, prem: 50 },
    { name: "연장+야간",             total: 200, prem: 100 },
    { name: "휴일 8시간 이내",        total: 150, prem: 50 },
    { name: "휴일 8시간 초과",        total: 200, prem: 100 },
    { name: "휴일 8시간 이내+야간",   total: 200, prem: 100 },
    { name: "휴일 8시간 초과+야간",   total: 250, prem: 150 }
  ];

  function rnd(x) { return Math.floor(x + 0.5); }
  function num(v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v).replace(/,/g, "").trim();
    if (!s) return 0;
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  var OTP = {};

  OTP.MIN_WAGE_2027 = MIN_WAGE_2027;

  OTP.stdMonthlyHours = function (weeklyHours) {
    var h = Math.max(0, num(weeklyHours));
    if (h <= 0) return 0;
    var paid = h >= 15 ? h + h / 5 : h;
    return rnd(paid * 365 / 7 / 12);
  };

  OTP.normTime = function (s, def) {
    s = String(s === undefined || s === null ? "" : s).trim();
    if (s.indexOf(":") === -1) return def;
    var parts = s.split(":");
    var hh = parseInt(parts[0], 10), mm = parseInt(parts[1].slice(0, 2), 10);
    if (!isFinite(hh) || !isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return def;
    return (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
  };
  OTP.timeToMin = function (s) {
    var p = String(s).split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
  };

  OTP.norm = function (inp) {
    inp = inp || {};
    var mode = inp.mode === "monthly" ? "monthly" : "hourly";
    var tab = inp.tab === "sim" ? "sim" : "direct";
    var wh = clamp(num(inp.weeklyHours === undefined ? 40 : inp.weeklyHours), 0, 80);
    var mh = num(inp.monthlyHours);
    if (mh <= 0) mh = OTP.stdMonthlyHours(wh) || 209;
    return {
      mode: mode,
      tab: tab,
      hourlyWage: clamp(num(inp.hourlyWage === undefined ? MIN_WAGE_2027 : inp.hourlyWage), 0, 1e7),
      monthlyWage: clamp(num(inp.monthlyWage), 0, 1e11),
      weeklyHours: wh,
      monthlyHours: clamp(mh, 1, 400),
      dayType: inp.dayType === "holiday" ? "holiday" : "weekday",
      start: OTP.normTime(inp.start === undefined ? "09:00" : inp.start, "09:00"),
      end: OTP.normTime(inp.end === undefined ? "18:00" : inp.end, "18:00"),
      breakMin: clamp(rnd(num(inp.breakMin === undefined ? 60 : inp.breakMin)), 0, 720),
      monthDays: clamp(num(inp.monthDays === undefined ? 20 : inp.monthDays), 0, 31),
      otHours: clamp(num(inp.otHours), 0, 200),
      h1Hours: clamp(num(inp.h1Hours), 0, 200),
      h2Hours: clamp(num(inp.h2Hours), 0, 200),
      nightHours: clamp(num(inp.nightHours), 0, 400),
      fixedOT: clamp(num(inp.fixedOT), 0, 1e11)
    };
  };

  OTP.multPct = function (key, min5, mode) {
    if (key === "nightPrem") return min5 ? 0 : 50;
    var c = CAT_OF[key];
    if (min5) {
      if (mode === "monthly" && c.sched) return 0;
      return 100;
    }
    if (mode === "monthly") return c.total - (c.sched ? 100 : 0);
    return c.total;
  };

  OTP.rowName = function (key) {
    if (key === "nightPrem") return "야간 가산(22:00~06:00 전체)";
    return CAT_OF[key].name;
  };

  OTP.calc = function (inp) {
    var q = OTP.norm(inp);
    var hourly = q.mode === "monthly" ? (q.monthlyWage / q.monthlyHours) : q.hourlyWage;
    var mins = { reg: 0, regN: 0, ot: 0, otN: 0, h1: 0, h1N: 0, h2: 0, h2N: 0, nightPrem: 0 };
    var sim = null;
    var rowKeys;
    if (q.tab === "sim") {
      var s = OTP.timeToMin(q.start), e = OTP.timeToMin(q.end);
      var span = e - s;
      if (span <= 0) span += 1440;
      var bk = Math.min(q.breakMin, span);
      var bStart = s + Math.floor((span - bk) / 2);
      var bEnd = bStart + bk;
      var worked = 0;
      for (var i = 0; i < span; i++) {
        var t = s + i;
        if (t >= bStart && t < bEnd) continue;
        var clock = ((t % 1440) + 1440) % 1440;
        var night = (clock >= NIGHT_START || clock < NIGHT_END);
        var key;
        if (q.dayType === "holiday") {
          key = worked < DAY_MIN ? (night ? "h1N" : "h1") : (night ? "h2N" : "h2");
        } else {
          key = worked < DAY_MIN ? (night ? "regN" : "reg") : (night ? "otN" : "ot");
        }
        mins[key] += 1;
        worked += 1;
      }
      sim = { spanMin: span, breakMin: bk, workedMin: worked };
      rowKeys = ORDER.slice();
    } else {
      mins.ot = q.otHours * 60;
      mins.h1 = q.h1Hours * 60;
      mins.h2 = q.h2Hours * 60;
      mins.nightPrem = q.nightHours * 60;
      rowKeys = ["ot", "h1", "h2", "nightPrem"];
    }

    var rows = [], total5 = 0, totalU = 0, totalMin = 0;
    for (var r = 0; r < rowKeys.length; r++) {
      var k = rowKeys[r];
      var m = mins[k];
      totalMin += m;
      var m5 = OTP.multPct(k, false, q.mode);
      var mU = OTP.multPct(k, true, q.mode);
      var amt5 = rnd(m / 60 * hourly * m5 / 100);
      var amtU = rnd(m / 60 * hourly * mU / 100);
      var nm, tot, pr, sc;
      if (k === "nightPrem") { nm = OTP.rowName(k); tot = 50; pr = 50; sc = 0; }
      else { nm = CAT_OF[k].name; tot = CAT_OF[k].total; pr = CAT_OF[k].prem; sc = CAT_OF[k].sched; }
      rows.push({
        key: k, name: nm, min: m, hours: m / 60, totalPct: tot, premPct: pr, sched: sc,
        mult5: m5, multU: mU, amt5: amt5, amtU: amtU, diff: amt5 - amtU
      });
      total5 += amt5;
      totalU += amtU;
    }
    var diff = total5 - totalU;
    var extra5 = q.mode === "monthly" ? total5 : diff;

    var month = null;
    if (q.tab === "sim" && q.monthDays > 0) {
      month = {
        days: q.monthDays,
        total5: rnd(total5 * q.monthDays),
        totalU: rnd(totalU * q.monthDays),
        diff: rnd(diff * q.monthDays)
      };
    }
    var fixed = { entered: q.fixedOT, computed: extra5, gap: extra5 - q.fixedOT, status: "none" };
    if (q.fixedOT > 0) {
      fixed.status = fixed.gap > 0 ? "short" : (fixed.gap < 0 ? "over" : "same");
    }
    return {
      input: q, hourly: hourly, hourlyRounded: rnd(hourly),
      mins: mins, workedMin: totalMin, sim: sim, rows: rows,
      total5: total5, totalU: totalU, diff: diff, extra5: extra5,
      month: month, fixed: fixed
    };
  };

  OTP.hourRows = function (hourly) {
    var out = [];
    for (var i = 0; i < HOUR_ROWS.length; i++) {
      var hr = HOUR_ROWS[i];
      var pay5 = rnd(hourly * hr.total / 100);
      var payU = rnd(hourly);
      out.push({ name: hr.name, total: hr.total, prem: hr.prem, pay5: pay5, payU: payU, gap: pay5 - payU });
    }
    return out;
  };

  window.OTP = OTP;

  /* ---------------------------------------------------------------- UI */
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function won(n) { return Math.round(Number(n) || 0).toLocaleString("ko-KR"); }
  function signedWon(n) {
    n = Math.round(Number(n) || 0);
    return (n > 0 ? "+" : "") + n.toLocaleString("ko-KR");
  }
  function hourlyText(h) {
    var r = Math.round(h);
    if (Math.abs(h - r) < 1e-9) return r.toLocaleString("ko-KR");
    var s = (Math.round(h * 100) / 100).toFixed(2);
    var parts = s.split(".");
    return Number(parts[0]).toLocaleString("ko-KR") + "." + parts[1];
  }
  function hoursText(min) {
    if (!min) return "0시간";
    var h = min / 60;
    var whole = Math.floor(h + 1e-9);
    var mm = Math.round((h - whole) * 60);
    if (mm === 60) { whole += 1; mm = 0; }
    if (mm === 0) return whole + "시간";
    return whole + "시간 " + mm + "분";
  }
  function comma(el) {
    if (!el) return;
    var raw = el.value.replace(/,/g, "").replace(/[^0-9.]/g, "");
    var parts = raw.split(".");
    var head = parts[0].replace(/^0+(?=\d)/, "");
    var out = head.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    if (parts.length > 1) out += "." + parts.slice(1).join("").slice(0, 4);
    el.value = out;
  }
  function setText(sel, text) { var el = $(sel); if (el) el.textContent = text; }
  function setHTML(sel, html) { var el = $(sel); if (el) el.innerHTML = html; }

  var activeTab = "direct";
  var activeMode = "hourly";
  var activeDay = "weekday";
  var lastResult = null;
  var lastText = "";
  var shareTimer = null;
  var LS_KEY = "quicktools.overtime-holiday-pay.v1";

  var PRESETS = {
    p1: { tab: "sim", mode: "hourly", hourlyWage: 10700, monthlyWage: "", weeklyHours: 40, monthlyHours: 209,
          dayType: "weekday", start: "16:00", end: "03:00", breakMin: 60, monthDays: 20,
          otHours: "", h1Hours: "", h2Hours: "", nightHours: "", fixedOT: "" },
    p2: { tab: "direct", mode: "monthly", hourlyWage: 10700, monthlyWage: 3000000, weeklyHours: 40, monthlyHours: 209,
          dayType: "weekday", start: "09:00", end: "18:00", breakMin: 60, monthDays: 20,
          otHours: 3, h1Hours: "", h2Hours: "", nightHours: "", fixedOT: "" },
    p3: { tab: "direct", mode: "monthly", hourlyWage: 10700, monthlyWage: 3000000, weeklyHours: 40, monthlyHours: 209,
          dayType: "holiday", start: "09:00", end: "20:00", breakMin: 60, monthDays: 20,
          otHours: "", h1Hours: 8, h2Hours: 2, nightHours: "", fixedOT: "" },
    p4: { tab: "direct", mode: "hourly", hourlyWage: 10700, monthlyWage: "", weeklyHours: 20, monthlyHours: 104,
          dayType: "weekday", start: "09:00", end: "18:00", breakMin: 60, monthDays: 20,
          otHours: 4, h1Hours: "", h2Hours: "", nightHours: "", fixedOT: "" }
  };

  function valOrEmpty(v) {
    if (v === 0 || v === "0") return "";
    return v === undefined || v === null ? "" : String(v);
  }

  function read() {
    return {
      tab: activeTab,
      mode: activeMode,
      hourlyWage: num($("#w-hourly").value),
      monthlyWage: num($("#w-monthly").value),
      weeklyHours: num($("#w-weekly").value),
      monthlyHours: num($("#w-mhours").value),
      dayType: activeDay,
      start: $("#in-start").value || "09:00",
      end: $("#in-end").value || "18:00",
      breakMin: num($("#in-break").value),
      monthDays: num($("#in-mdays").value),
      otHours: num($("#in-ot").value),
      h1Hours: num($("#in-h1").value),
      h2Hours: num($("#in-h2").value),
      nightHours: num($("#in-night").value),
      fixedOT: num($("#in-fixed").value)
    };
  }

  function syncUi() {
    $$(".tabs .tab").forEach(function (t) {
      t.setAttribute("aria-selected", t.getAttribute("data-tab") === activeTab ? "true" : "false");
    });
    var pd = $("#pane-direct"), ps = $("#pane-sim");
    if (pd) pd.hidden = activeTab !== "direct";
    if (ps) ps.hidden = activeTab !== "sim";

    $$(".seg button[data-wmode]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-wmode") === activeMode ? "true" : "false");
    });
    $$(".seg button[data-daytype]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-daytype") === activeDay ? "true" : "false");
    });
    var hb = $("#hourly-block"), mb = $("#monthly-block");
    if (hb) hb.hidden = activeMode !== "hourly";
    if (mb) mb.hidden = activeMode !== "monthly";

    var hw = num($("#w-hourly").value);
    $$(".chip[data-wage]").forEach(function (c) {
      c.setAttribute("aria-pressed", Number(c.getAttribute("data-wage")) === hw ? "true" : "false");
    });
    var mw = num($("#w-monthly").value);
    $$(".chip[data-mw]").forEach(function (c) {
      c.setAttribute("aria-pressed", Number(c.getAttribute("data-mw")) === mw ? "true" : "false");
    });
  }

  function syncPreset(key) {
    $$(".chip[data-preset]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === key ? "true" : "false");
    });
  }

  function presetKeyOf(q) {
    var keys = ["p1", "p2", "p3", "p4"];
    for (var i = 0; i < keys.length; i++) {
      var p = PRESETS[keys[i]];
      if (p.tab !== q.tab || p.mode !== q.mode) continue;
      var same = true;
      var fields = ["hourlyWage", "monthlyWage", "weeklyHours", "monthlyHours", "dayType", "start", "end",
                    "breakMin", "monthDays", "otHours", "h1Hours", "h2Hours", "nightHours", "fixedOT"];
      for (var j = 0; j < fields.length; j++) {
        var f = fields[j];
        var a = num(p[f]), b = num(q[f]);
        if (typeof p[f] === "string" && p[f] === "" && b === 0) continue;
        if (f === "start" || f === "end" || f === "dayType") {
          if (String(p[f]) !== String(q[f])) { same = false; break; }
        } else if (Math.abs(a - b) > 1e-9) { same = false; break; }
      }
      if (same) return keys[i];
    }
    return "";
  }

  function writeInputs(p) {
    var q = OTP.norm({
      mode: p.mode, tab: p.tab, hourlyWage: p.hourlyWage, monthlyWage: p.monthlyWage,
      weeklyHours: p.weeklyHours, monthlyHours: p.monthlyHours, dayType: p.dayType,
      start: p.start, end: p.end, breakMin: p.breakMin, monthDays: p.monthDays,
      otHours: p.otHours, h1Hours: p.h1Hours, h2Hours: p.h2Hours, nightHours: p.nightHours,
      fixedOT: p.fixedOT
    });
    activeTab = q.tab; activeMode = q.mode; activeDay = q.dayType;
    $("#w-hourly").value = won(q.hourlyWage);
    $("#w-monthly").value = q.monthlyWage ? won(q.monthlyWage) : "";
    $("#w-weekly").value = String(q.weeklyHours);
    $("#w-mhours").value = String(q.monthlyHours);
    $("#in-start").value = q.start;
    $("#in-end").value = q.end;
    $("#in-break").value = String(q.breakMin);
    $("#in-mdays").value = String(q.monthDays);
    $("#in-ot").value = valOrEmpty(q.otHours);
    $("#in-h1").value = valOrEmpty(q.h1Hours);
    $("#in-h2").value = valOrEmpty(q.h2Hours);
    $("#in-night").value = valOrEmpty(q.nightHours);
    $("#in-fixed").value = q.fixedOT ? won(q.fixedOT) : "";
    syncUi();
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    writeInputs(p);
    syncPreset(key);
    render();
  }

  /* ---------------------------------------------------- 결과 그리기 */
  function kvRow(k, sub, v, cls) {
    return '<div class="kv__row"><span class="kv__k">' + k + (sub ? "<small>" + sub + "</small>" : "") +
      '</span><span class="kv__v' + (cls ? " " + cls : "") + '">' + v + "</span></div>";
  }

  function modeLabel(q) {
    return q.mode === "monthly" ? "월급제" : "시급제";
  }

  function summarizeHours(r) {
    var parts = [];
    for (var i = 0; i < r.rows.length; i++) {
      var row = r.rows[i];
      if (row.min > 0) parts.push(row.name + " " + hoursText(row.min));
    }
    return parts.length ? parts.join(" · ") : "근무 시간 없음";
  }

  function render() {
    syncUi();
    var q = OTP.norm(read());
    var r = OTP.calc(q);
    lastResult = r;
    lastText = summaryText(r);
    var isMonthly = q.mode === "monthly";

    /* 상단 결과 */
    var kEl = $("#out-k");
    if (kEl) {
      kEl.textContent = (isMonthly ? "5인 이상 · 월급 외 추가 수당" : "5인 이상 · 시급제 임금 합계") +
        (q.tab === "sim" ? " (하루)" : "");
    }
    setHTML("#rbig", won(r.total5) + "<small>원</small>");

    var sub = "통상시급 " + hourlyText(r.hourly) + "원 (" +
      (isMonthly ? "월 " + won(q.monthlyWage) + "원 ÷ " + q.monthlyHours + "시간" : "시급 " + won(q.hourlyWage) + "원") +
      ") · " + summarizeHours(r);
    setHTML("#rsub", sub);

    var kv = "";
    kv += kvRow("근무 시간", q.tab === "sim" ? "휴게 " + hoursText(r.sim.breakMin) + " 제외" : "직접 입력", hoursText(r.workedMin));
    kv += kvRow("5인 미만 (가산 없음)", isMonthly ? "기본 임금만" : "기본 임금 1배", won(r.totalU) + "원");
    kv += kvRow("차액 (5인 이상 − 5인 미만)", "제56조 가산분", signedWon(r.diff) + "원", r.diff > 0 ? "is-minus" : "");
    if (q.tab === "sim" && r.month) {
      kv += kvRow("월 " + r.month.days + "일 환산 차액", "차액 × 근무일수", signedWon(r.month.diff) + "원", r.month.diff > 0 ? "is-minus" : "");
    }
    if (r.fixed.status !== "none") {
      var fl = r.fixed.status === "short" ? "미지급 의심 " + won(r.fixed.gap) + "원"
        : (r.fixed.status === "over" ? "여유분 " + won(-r.fixed.gap) + "원" : "일치");
      kv += kvRow("월 고정 OT 수당 대비", "포괄임금 역검증", fl, r.fixed.status === "short" ? "is-minus" : "");
    }
    setHTML("#rkv", kv);

    /* 5인 이상 vs 5인 미만 비교 표 */
    var cmp = "";
    cmp += "<tr><td>근무 시간 합계</td><td class=\"num\">" + hoursText(r.workedMin) + "</td><td class=\"num\">" +
      hoursText(r.workedMin) + "</td><td class=\"num\">—</td></tr>";
    cmp += "<tr><td>" + (isMonthly ? "월급 외 추가 수당" : "임금 합계") + "</td><td class=\"num\">" + won(r.total5) +
      "</td><td class=\"num\">" + won(r.totalU) + "</td><td class=\"num\">" + signedWon(r.diff) + "</td></tr>";
    if (q.tab === "sim" && r.month) {
      cmp += "<tr><td>월 " + r.month.days + "일 환산</td><td class=\"num\">" + won(r.month.total5) +
        "</td><td class=\"num\">" + won(r.month.totalU) + "</td><td class=\"num\">" + signedWon(r.month.diff) + "</td></tr>";
    }
    setHTML("#cmp-body", cmp);

    var vEl = $("#verdict"), vn = $("#verdict-n");
    if (vEl) {
      if (r.diff > 0) {
        vEl.textContent = "5인 이상 사업장이면 이 근무에서 " + won(r.diff) + "원을 더 받아야 합니다.";
      } else {
        vEl.textContent = "가산 대상 근무가 없어 5인 이상과 5인 미만의 금액이 같습니다.";
      }
    }
    if (vn) {
      var vnText = "5인 미만은 근로기준법 제56조 가산이 적용되지 않아 기본 임금(1배)만 계산합니다.";
      if (q.tab === "sim" && r.month && r.month.diff > 0) {
        vnText += " 같은 근무를 월 " + r.month.days + "일 하면 월 " + won(r.month.diff) + "원 차이입니다.";
      }
      vn.textContent = vnText;
    }
    setText("#cmp-note", isMonthly
      ? "월급제 금액은 소정근로 기본급이 월급에 포함돼 있다고 보고, 월급 외에 더 받아야 할 금액입니다. 5인 미만은 기본 임금(1배)만 계산합니다."
      : "시급제 금액은 근무한 시간 전체에 대한 임금(기본 1배 + 가산)입니다. 5인 미만은 가산이 없어 1배만 계산합니다.");

    /* 시간대별 가산 계산 표 */
    var brk = "";
    for (var i = 0; i < r.rows.length; i++) {
      var row = r.rows[i];
      if (row.min <= 0) continue;
      var multText = row.key === "nightPrem" ? "가산 +0.5배" : (row.mult5 / 100).toFixed(1) + "배";
      if (q.mode === "monthly" && row.key !== "nightPrem" && row.sched) multText = "가산 +" + (row.mult5 / 100).toFixed(1) + "배";
      brk += "<tr><td>" + row.name + "</td><td class=\"num\">" + hoursText(row.min) + "</td><td class=\"num\">" + multText +
        "</td><td class=\"num\">" + won(row.amt5) + "</td><td class=\"num\">" + won(row.amtU) + "</td><td class=\"num\">" +
        signedWon(row.diff) + "</td></tr>";
    }
    if (!brk) {
      brk = '<tr><td colspan="6">근무 시간을 입력하면 가산율별 계산이 표시됩니다.</td></tr>';
    } else {
      brk += "<tr class=\"is-now\"><td><b>합계</b></td><td class=\"num\">" + hoursText(r.workedMin) + "</td><td class=\"num\">—</td><td class=\"num\"><b>" +
        won(r.total5) + "</b></td><td class=\"num\">" + won(r.totalU) + "</td><td class=\"num\"><b>" + signedWon(r.diff) + "</b></td></tr>";
    }
    setHTML("#brk-body", brk);
    setText("#brk-note", "5인 이상은 연장 0.5배, 야간 0.5배, 휴일 8시간 이내 0.5배·8시간 초과 1.0배의 가산율을 더한 배수입니다. 야간근로는 연장·휴일과 겹쳐도 0.5배가 더해집니다. 월급제에서 소정근로에 포함된 시간(평일 8시간 이내·그 안의 야간)은 기본급이 월급에 있으므로 가산분만 표시합니다.");

    /* 포괄임금 역검증 */
    var pfV = $("#pf-verdict"), pfD = $("#pf-detail"), pfB = $("#pf-body");
    if (r.fixed.status === "none") {
      if (pfV) pfV.textContent = "월 고정 OT 수당을 입력하면 비교합니다.";
      if (pfD) pfD.textContent = "포괄임금제로 매달 고정 연장수당을 받고 있다면 왼쪽 '03 · 포괄임금 역검증(선택)'에 적어 보세요. 위 근무 시간 기준으로 계산한 5인 이상 추가·가산 수당과 비교해 차액을 보여 줍니다.";
      if (pfB) pfB.innerHTML = '<tr><td colspan="2">월 고정 OT 수당이 입력되지 않았습니다.</td></tr>';
    } else {
      var gap = r.fixed.gap;
      var hit = "";
      if (r.fixed.status === "short") {
        hit = '<span class="pf--short">고정 OT 수당이 계산 수당보다 ' + won(gap) + "원 적습니다 — 미지급 의심분</span>";
      } else if (r.fixed.status === "over") {
        hit = '<span class="pf--over">고정 OT 수당이 계산 수당보다 ' + won(-gap) + "원 많습니다 — 여유분</span>";
      } else {
        hit = '<span class="pf--same">고정 OT 수당과 계산 수당이 같습니다.</span>';
      }
      if (pfV) pfV.innerHTML = hit;
      if (pfD) pfD.textContent = "비교 기준: " + (isMonthly ? "월급 외 추가 수당" : "가산 수당") + " (5인 이상) " + won(r.fixed.computed) +
        "원 − 입력한 월 고정 OT 수당 " + won(r.fixed.entered) + "원 = " + signedWon(r.fixed.gap) + "원";
      if (pfB) {
        pfB.innerHTML =
          "<tr><td>입력한 월 고정 OT 수당</td><td class=\"num\">" + won(r.fixed.entered) + "원</td></tr>" +
          "<tr><td>5인 이상 계산 " + (isMonthly ? "추가 수당" : "가산 수당") + "</td><td class=\"num\">" + won(r.fixed.computed) + "원</td></tr>" +
          "<tr class=\"is-now\"><td><b>차이 (계산 − 고정)</b></td><td class=\"num\"><b>" + signedWon(r.fixed.gap) + "원</b></td></tr>";
      }
    }

    /* 상황별 1시간 임금표 */
    var hour = OTP.hourRows(r.hourly);
    var hh = "";
    for (var j = 0; j < hour.length; j++) {
      var hr = hour[j];
      hh += "<tr><td>" + hr.name + "</td><td class=\"num\">" + (hr.total / 100).toFixed(1) + "배</td><td class=\"num\">" +
        won(hr.pay5) + "</td><td class=\"num\">" + won(hr.payU) + "</td><td class=\"num\">" + signedWon(hr.gap) + "</td></tr>";
    }
    setHTML("#hour-body", hh);
    setText("#hour-note", "현재 통상시급 " + hourlyText(r.hourly) + "원 기준 1시간 금액입니다. 5인 미만은 1시간 임금이 모두 통상시급(1배)이고 차액(가산분)이 0원입니다. 월급제에서 소정근로 시간 안의 일반·야간 근무는 기본급이 월급에 있으므로 '5인 이상 − 5인 미만' 차액(가산분)만 월급 외 추가 수당에 해당합니다.");

    /* 공유 링크 갱신 */
    scheduleShare();
  }

  /* ---------------------------------------------------- 요약 텍스트 */
  function summaryText(r) {
    var q = r.input;
    var isMonthly = q.mode === "monthly";
    var L = [];
    L.push("[2027 연장·야간·휴일근로수당 — 퀵툴즈]");
    if (q.tab === "sim") {
      L.push("근무: " + (q.dayType === "holiday" ? "휴일" : "평일") + " " + q.start + "~" + q.end +
        " (휴게 " + q.breakMin + "분, 근로 " + hoursText(r.workedMin) + ")");
      L.push("내역: " + summarizeHours(r));
    } else {
      L.push("내역: " + summarizeHours(r));
    }
    L.push("임금 형태: " + (isMonthly
      ? "월급제 월 " + won(q.monthlyWage) + "원 ÷ " + q.monthlyHours + "시간 = 통상시급 " + hourlyText(r.hourly) + "원"
      : "시급제 시급 " + won(q.hourlyWage) + "원"));
    L.push("5인 이상 " + (isMonthly ? "월급 외 추가 수당" : "임금 합계") + ": " + won(r.total5) + "원");
    L.push("5인 미만 (가산 없음): " + won(r.totalU) + "원");
    L.push("차액: " + signedWon(r.diff) + "원");
    if (q.tab === "sim" && r.month) {
      L.push("월 " + r.month.days + "일 환산: 5인 이상 " + won(r.month.total5) + "원 · 5인 미만 " + won(r.month.totalU) +
        "원 · 차액 " + signedWon(r.month.diff) + "원");
    }
    if (r.fixed.status === "short") L.push("포괄임금 역검증: 고정 OT 수당이 " + won(r.fixed.gap) + "원 적음(미지급 의심분)");
    else if (r.fixed.status === "over") L.push("포괄임금 역검증: 여유분 " + won(-r.fixed.gap) + "원");
    else if (r.fixed.status === "same") L.push("포괄임금 역검증: 고정 OT 수당과 계산 수당 일치");
    L.push("※ 2027년 최저시급 10,700원 · 근로기준법 제56조 · 100% 브라우저 계산");
    return L.join("\n");
  }

  /* ---------------------------------------------------- 공유 링크 (#z= / #u=) */
  function b64urlEncode(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    while (str.length % 4) str += "=";
    var bin = atob(str);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function sharePayload() {
    var q = OTP.norm(read());
    return {
      v: 1, tb: q.tab, md: q.mode, hw: q.hourlyWage, mw: q.monthlyWage, wh: q.weeklyHours, mh: q.monthlyHours,
      dt: q.dayType, st: q.start, en: q.end, bk: q.breakMin, dy: q.monthDays,
      ot: q.otHours, h1: q.h1Hours, h2: q.h2Hours, nt: q.nightHours, fx: q.fixedOT
    };
  }
  function encodeShare(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream !== "undefined") {
      try {
        var cs = new CompressionStream("deflate-raw");
        var stream = new Blob([bytes]).stream().pipeThrough(cs);
        return new Response(stream).arrayBuffer().then(function (buf) {
          return "#z=" + b64urlEncode(new Uint8Array(buf));
        }).catch(function () { return "#u=" + b64urlEncode(bytes); });
      } catch (e) { /* 폴백 */ }
    }
    return Promise.resolve("#u=" + b64urlEncode(bytes));
  }
  function decodeShare(hash) {
    if (hash.indexOf("#z=") === 0) {
      if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("unsupported"));
      var comp = b64urlDecode(hash.slice(3));
      var ds = new DecompressionStream("deflate-raw");
      var stream = new Blob([comp]).stream().pipeThrough(ds);
      return new Response(stream).arrayBuffer().then(function (buf) {
        return JSON.parse(new TextDecoder().decode(buf));
      });
    }
    if (hash.indexOf("#u=") === 0) {
      return Promise.resolve(JSON.parse(new TextDecoder().decode(b64urlDecode(hash.slice(3)))));
    }
    return Promise.resolve(null);
  }
  function applyShare(p) {
    if (!p || typeof p !== "object") return false;
    writeInputs({
      tab: p.tb, mode: p.md, hourlyWage: p.hw, monthlyWage: p.mw, weeklyHours: p.wh, monthlyHours: p.mh,
      dayType: p.dt, start: p.st, end: p.en, breakMin: p.bk, monthDays: p.dy,
      otHours: p.ot, h1Hours: p.h1, h2Hours: p.h2, nightHours: p.nt, fixedOT: p.fx
    });
    syncPreset(presetKeyOf(read()));
    return true;
  }

  function scheduleShare() {
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      encodeShare(sharePayload()).then(function (hash) {
        var el = $("#url-share");
        if (!el) return;
        el.dataset.hash = hash;
        el.value = location.origin + location.pathname + hash;
        var lenEl = $("#url-len");
        if (lenEl) lenEl.textContent = String(el.value.length);
        try {
          history.replaceState(null, "", location.pathname + location.search + hash);
          if ($("#share-state")) $("#share-state").textContent = "주소창에 반영됨 — 이 주소를 북마크하거나 공유하세요.";
        } catch (e) { if ($("#share-state")) $("#share-state").textContent = "주소를 바꾸지 못했습니다 — 아래 링크를 복사하세요."; }
        try { localStorage.setItem(LS_KEY, JSON.stringify(sharePayload())); } catch (e2) { /* 저장 불가 */ }
      });
    }, 120);
  }

  /* ---------------------------------------------------- CSV */
  function csvCell(v) {
    var s = String(v === undefined || v === null ? "" : v);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCSV() {
    var q = OTP.norm(read());
    var r = OTP.calc(q);
    var isMonthly = q.mode === "monthly";
    var rows = [];
    rows.push(["2027 연장·야간·휴일근로수당 계산 결과 — 퀵툴즈"]);
    rows.push([]);
    rows.push(["[요약]", "값"]);
    rows.push(["임금 형태", isMonthly ? "월급제" : "시급제"]);
    if (isMonthly) {
      rows.push(["월 통상임금(원)", q.monthlyWage]);
      rows.push(["주 소정근로시간(시간)", q.weeklyHours]);
      rows.push(["월 기준시간(시간)", q.monthlyHours]);
    } else {
      rows.push(["시급(원)", q.hourlyWage]);
      rows.push(["주 소정근로시간(시간)", q.weeklyHours]);
    }
    rows.push(["통상시급(원)", Math.round(r.hourly * 100) / 100]);
    rows.push(["계산 방식", q.tab === "sim" ? "하루 시간대 시뮬레이터" : "시간 합계 직접 입력"]);
    if (q.tab === "sim") {
      rows.push(["근무 유형", q.dayType === "holiday" ? "휴일" : "평일"]);
      rows.push(["출근 시각", q.start]);
      rows.push(["퇴근 시각", q.end]);
      rows.push(["휴게시간(분)", q.breakMin]);
      rows.push(["근로 시간(분)", r.workedMin]);
      rows.push(["월 근무일수", q.monthDays]);
    } else {
      rows.push(["평일 연장근로(시간)", q.otHours]);
      rows.push(["휴일근로 8시간 이내(시간)", q.h1Hours]);
      rows.push(["휴일근로 8시간 초과(시간)", q.h2Hours]);
      rows.push(["야간근로 전체(시간)", q.nightHours]);
    }
    rows.push(["5인 이상 합계(원)", r.total5]);
    rows.push(["5인 미만 합계(원)", r.totalU]);
    rows.push(["차액(원)", r.diff]);
    if (q.tab === "sim" && r.month) {
      rows.push(["월 " + r.month.days + "일 환산 5인 이상(원)", r.month.total5]);
      rows.push(["월 " + r.month.days + "일 환산 5인 미만(원)", r.month.totalU]);
      rows.push(["월 " + r.month.days + "일 환산 차액(원)", r.month.diff]);
    }
    rows.push([]);
    rows.push(["[가산 시간대별 계산]", "구분", "근로시간(분)", "5인 이상 배수(%)", "5인 이상(원)", "5인 미만(원)", "차액(원)"]);
    for (var i = 0; i < r.rows.length; i++) {
      var row = r.rows[i];
      if (row.min <= 0) continue;
      rows.push(["", row.name, row.min, row.mult5, row.amt5, row.amtU, row.diff]);
    }
    rows.push([]);
    rows.push(["[포괄임금 역검증]"]);
    if (r.fixed.status === "none") {
      rows.push(["월 고정 OT 수당", "미입력"]);
    } else {
      rows.push(["월 고정 OT 수당(원)", r.fixed.entered]);
      rows.push([isMonthly ? "5인 이상 계산 추가 수당(원)" : "5인 이상 계산 가산 수당(원)", r.fixed.computed]);
      rows.push(["차이(계산-고정, 원)", r.fixed.gap]);
      rows.push(["판정", r.fixed.status === "short" ? "미지급 의심" : (r.fixed.status === "over" ? "여유분" : "일치")]);
    }
    rows.push([]);
    rows.push(["[상황별 1시간 임금표 — 통상시급 " + hourlyText(r.hourly) + "원]", "상황", "5인 이상 배수(%)", "5인 이상(원)", "5인 미만(원)", "가산분(원)"]);
    var hour = OTP.hourRows(r.hourly);
    for (var j = 0; j < hour.length; j++) {
      rows.push(["", hour[j].name, hour[j].total, hour[j].pay5, hour[j].payU, hour[j].gap]);
    }
    rows.push([]);
    rows.push(["[2027년 4대보험 근로자 공제 — 2026년과 비교]", "항목", "2026년", "2027년", "2027년 근로자 부담"]);
    rows.push(["", "국민연금", "9.5% (4.75%)", "10.0% (5.0%)", "급여 × 5.0%"]);
    rows.push(["", "건강보험", "7.19% (3.595%)", "7.19% (3.595%)", "급여 × 3.595%"]);
    rows.push(["", "장기요양", "건보료의 13.14%", "건보료의 13.90%", "건강보험료 × 13.90%"]);
    rows.push(["", "고용보험 실업급여", "1.8% (0.9%)", "2.0% (1.0%)", "급여 × 1.0%"]);
    rows.push(["", "근로자 합계", "9.7174%", "10.0947%", "월 300만 원 기준 291,520원 → 302,840원 (+11,320원)"]);
    rows.push([]);
    rows.push(["※ 2027년 최저시급 10,700원(고용노동부고시 제2026-60호) · 근로기준법 제56조 · 시행령 제7조 별표1 기준 추정치입니다."]);
    rows.push(["※ 2027년 4대보험 요율은 2026-12-31 기준 공포·고시된 값입니다(대통령령 제37003호·제37053호 등)."]);
    return rows.map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
  }
  function downloadCSV() {
    var csv = "\uFEFF" + buildCSV();
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "2027-연장-야간-휴일근로수당-계산.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  /* ---------------------------------------------------- 복사 */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  /* ---------------------------------------------------- 이벤트 */
  function setTab(t) {
    activeTab = t === "sim" ? "sim" : "direct";
    syncUi();
    syncPreset(presetKeyOf(read()));
    render();
  }
  function setMode(m) {
    activeMode = m === "monthly" ? "monthly" : "hourly";
    if (activeMode === "monthly" && !num($("#w-mhours").value)) {
      $("#w-mhours").value = String(OTP.stdMonthlyHours(num($("#w-weekly").value)) || 209);
    }
    syncUi();
    syncPreset(presetKeyOf(read()));
    render();
  }
  function setDay(d) {
    activeDay = d === "holiday" ? "holiday" : "weekday";
    syncUi();
    syncPreset(presetKeyOf(read()));
    render();
  }

  function bind() {
    $$(".tabs .tab").forEach(function (t) {
      t.addEventListener("click", function () { setTab(t.getAttribute("data-tab")); });
    });
    $$(".seg button[data-wmode]").forEach(function (b) {
      b.addEventListener("click", function () { setMode(b.getAttribute("data-wmode")); });
    });
    $$(".seg button[data-daytype]").forEach(function (b) {
      b.addEventListener("click", function () { setDay(b.getAttribute("data-daytype")); });
    });

    $("#w-hourly").addEventListener("input", function () { comma($("#w-hourly")); syncPreset(""); render(); });
    $("#w-monthly").addEventListener("input", function () { comma($("#w-monthly")); syncPreset(""); render(); });
    $("#w-weekly").addEventListener("input", function () {
      var wh = num($("#w-weekly").value);
      if (wh > 0) {
        var std = OTP.stdMonthlyHours(wh);
        if (std > 0) $("#w-mhours").value = String(std);
      }
      syncPreset(""); render();
    });
    $("#w-mhours").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-ot").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-h1").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-h2").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-night").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-start").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-start").addEventListener("change", function () { syncPreset(""); render(); });
    $("#in-end").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-end").addEventListener("change", function () { syncPreset(""); render(); });
    $("#in-break").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-mdays").addEventListener("input", function () { syncPreset(""); render(); });
    $("#in-fixed").addEventListener("input", function () { comma($("#in-fixed")); syncPreset(""); render(); });

    $$(".chip[data-preset]").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });
    $$(".chip[data-wage]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#w-hourly").value = won(parseInt(c.getAttribute("data-wage"), 10));
        syncPreset(""); render();
      });
    });
    $$(".chip[data-mw]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#w-monthly").value = won(parseInt(c.getAttribute("data-mw"), 10));
        syncPreset(""); render();
      });
    });

    $("#sample").addEventListener("click", function () { applyPreset("p1"); });
    $("#reset").addEventListener("click", function () {
      activeTab = "direct"; activeMode = "hourly"; activeDay = "weekday";
      $("#w-hourly").value = won(MIN_WAGE_2027);
      $("#w-monthly").value = "";
      $("#w-weekly").value = "40";
      $("#w-mhours").value = "209";
      $("#in-start").value = "09:00";
      $("#in-end").value = "18:00";
      $("#in-break").value = "60";
      $("#in-mdays").value = "20";
      $("#in-ot").value = "";
      $("#in-h1").value = "";
      $("#in-h2").value = "";
      $("#in-night").value = "";
      $("#in-fixed").value = "";
      syncUi(); syncPreset(""); render();
      $("#w-hourly").focus();
    });

    $("#copy-btn").addEventListener("click", function () {
      var nEl = $("#copy-note");
      copyText(lastText).then(function () {
        nEl.textContent = "복사했습니다.";
        setTimeout(function () { nEl.textContent = ""; }, 2000);
      }).catch(function () {
        nEl.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
      });
    });
    $("#copy-url").addEventListener("click", function () {
      var el = $("#url-share");
      if (!el.value) {
        if ($("#share-state")) $("#share-state").textContent = "공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요.";
        return;
      }
      copyText(el.value).then(function () {
        if ($("#share-state")) $("#share-state").textContent = "공유 링크를 복사했습니다.";
      }).catch(function () {
        if ($("#share-state")) $("#share-state").textContent = "복사가 막혔습니다 — 입력칸의 주소를 직접 선택해 복사하세요.";
      });
    });
    $("#dl-csv").addEventListener("click", function () {
      downloadCSV();
      if ($("#share-state")) $("#share-state").textContent = "CSV 파일로 내려받았습니다.";
    });
  }

  function loadSavedOrDefault() {
    var restored = false;
    try {
      var saved = localStorage.getItem(LS_KEY);
      if (saved) {
        var p = JSON.parse(saved);
        if (applyShare(p)) {
          restored = true;
          if ($("#share-state")) $("#share-state").textContent = "이 기기에 저장해 둔 조건을 불러왔습니다.";
        }
      }
    } catch (e) { restored = false; }
    if (!restored) {
      writeInputs(PRESETS.p1);
      syncPreset("p1");
    }
  }

  function init() {
    bind();
    var hash = location.hash || "";
    if (hash.indexOf("#z=") === 0 || hash.indexOf("#u=") === 0) {
      decodeShare(hash).then(function (p) {
        if (applyShare(p)) {
          if ($("#share-state")) $("#share-state").textContent = "공유 링크에서 조건을 불러왔습니다.";
          if ($("#share-banner")) $("#share-banner").hidden = false;
        } else loadSavedOrDefault();
      }).catch(function () { loadSavedOrDefault(); }).then(function () {
        render();
      });
    } else {
      loadSavedOrDefault();
      render();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
