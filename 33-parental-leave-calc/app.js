/* 2026 육아휴직 급여 & 6+6 부모함께육아휴직제 계산기 — 100% 브라우저 로컬 계산
   근거 (2026-12-21 확인)
     · 고용보험법 시행령 [시행 2026. 9. 18.] (대통령령 제36588호) 제95조(육아휴직 급여)
         ① 1~3개월: 월 통상임금 100%, 상한 250만 원 · 하한 70만 원
         ② 4~6개월: 월 통상임금 100%, 상한 200만 원 · 하한 70만 원
         ③ 7개월~종료일: 월 통상임금 80%, 상한 160만 원 · 하한 70만 원
         제2항: 분할 사용 시 각 기간을 합산해 개월 수를 센다.
         제3항: 지급대상 기간이 1개월을 채우지 못하면 휴직일수에 비례해 지급(일할계산).
         2025.1.1. 이후 사용분부터 사후지급금(25%) 조항(제4항)은 삭제됨.
     · 같은 시행령 제95조의3(출생 후 18개월 이내의 자녀에 대한 육아휴직 급여 등의 특례)
         제1항: 부모가 모두 육아휴직을 하면(기간이 겹치지 않아도 된다) 부모 각각의
           1~6개월 상한은 250만·250만·300만·350만·400만·450만 원, 하한 70만 원.
           7개월째부터는 통상임금 80%, 상한 160만 원, 하한 70만 원.
           * 두 사람 중 짧게 쓴 기간의 첫 N개월까지만 공통 적용된다.
             (예: 한 명 6개월·다른 한 명 3개월 → 두 사람 모두 첫 3개월만 6+6 상한,
              4개월차부터는 일반 기준 4~6개월 상한 200만·7개월~ 상한 160만)
         제2항(2026.8.18 신설, 9.18 시행): 임신 중 태아를 자녀로 본다.
         제3항: 「한부모가족지원법」 제4조 제1호의 모·부는 1~3개월 상한 300만 원,
           4~6개월 상한 200만 원, 7개월~ 80% 상한 160만 원, 하한 70만 원.
     · 남녀고용평등법 제19조: 육아휴직은 원칙 12개월. 부모 모두 3개월 이상 사용,
       한부모, 중증장애아동의 부모는 18개월까지.
   월 단위(개월차) 계산이며, 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var LV = {};
  var FLOOR = 700000;
  var CAP_LATE = 1600000;
  var CAP_ORD = [2500000, 2500000, 2500000, 2000000, 2000000, 2000000];
  var CAP_66 = [2500000, 2500000, 3000000, 3500000, 4000000, 4500000];
  var CAP_SOLO = [3000000, 3000000, 3000000, 2000000, 2000000, 2000000];
  var MAX_MONTHS = 18;
  var COMPARE_MONTHS = [3, 6, 12, 18];

  LV.CONSTANTS = {
    FLOOR: FLOOR, CAP_LATE: CAP_LATE, CAP_ORD: CAP_ORD, CAP_66: CAP_66,
    CAP_SOLO: CAP_SOLO, MAX_MONTHS: MAX_MONTHS, COMPARE_MONTHS: COMPARE_MONTHS
  };

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function nn(v, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) n = lo;
    n = Math.round(n);
    return clamp(n, lo, hi);
  }
  function normWage(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) n = 0;
    if (n > 5000) n = 5000;
    return Math.round(n * 100) / 100;
  }

  /* 프리셋 — 기본: ① 6+6 부부 각 6개월·통상임금 450만(각 2,000만·합쳐 4,000만) */
  LV.PRESETS = {
    p1: { mode: "six", selfWage: 450, selfMonths: 6, spouseWage: 450, spouseMonths: 6, age18: true, insured: true },
    p2: { mode: "six", selfWage: 400, selfMonths: 6, spouseWage: 400, spouseMonths: 3, age18: true, insured: true },
    p3: { mode: "gen", selfWage: 350, selfMonths: 12, spouseWage: 350, spouseMonths: 6, age18: true, insured: true },
    p4: { mode: "solo", selfWage: 300, selfMonths: 12, spouseWage: 300, spouseMonths: 6, age18: true, insured: true },
    p5: { mode: "gen", selfWage: 80, selfMonths: 12, spouseWage: 80, spouseMonths: 6, age18: true, insured: true }
  };

  /* 한 사람의 월별 지급액 시리즈
     kind: "gen" | "six" | "solo"
     six 이면 m <= common 인 달만 6+6 특례 상한(CAP_66)을 쓴다. common은 min(본인, 배우자, 6). */
  LV.series = function (kind, wageMan, months, common) {
    var wage = Math.round(normWage(wageMan) * 10000);
    var n = nn(months, 0, MAX_MONTHS);
    var c = kind === "six" ? nn(common, 0, 6) : 0;
    var out = [];
    for (var m = 1; m <= n; m++) {
      var rate = m <= 6 ? 1 : 0.8;
      var special = kind === "six" && m <= c;
      var cap;
      if (special) cap = CAP_66[m - 1];
      else if (kind === "solo") cap = m <= 6 ? CAP_SOLO[m - 1] : CAP_LATE;
      else cap = m <= 6 ? CAP_ORD[m - 1] : CAP_LATE;
      var raw = wage === 0 ? 0 : Math.round(wage * rate);
      var amount, applied = null;
      if (wage === 0) amount = 0;
      else if (raw > cap) { amount = cap; applied = "cap"; }
      else if (raw < FLOOR) { amount = FLOOR; applied = "floor"; }
      else amount = raw;
      var type;
      if (special) type = "6+6 특례";
      else if (kind === "solo") type = "한부모 특례";
      else type = "일반";
      out.push({
        month: m, type: type, special: special, rate: rate, cap: cap,
        raw: raw, amount: amount, applied: applied,
        uncapped: wage === 0 ? 0 : Math.max(FLOOR, raw)
      });
    }
    return out;
  };

  function summarize(series) {
    var total = 0, capMonths = 0, floorMonths = 0, uncappedTotal = 0;
    var maxAmount = 0, maxMonth = 0, minAmount = series.length ? null : 0, minMonth = 0;
    series.forEach(function (r) {
      total += r.amount;
      uncappedTotal += r.uncapped;
      if (r.applied === "cap") capMonths++;
      if (r.applied === "floor") floorMonths++;
      if (r.amount > maxAmount) { maxAmount = r.amount; maxMonth = r.month; }
      if (minAmount === null || r.amount < minAmount) { minAmount = r.amount; minMonth = r.month; }
    });
    return {
      total: total, capMonths: capMonths, floorMonths: floorMonths,
      uncappedTotal: uncappedTotal, maxAmount: maxAmount, maxMonth: maxMonth,
      minAmount: minAmount === null ? 0 : minAmount, minMonth: minMonth,
      months: series.length
    };
  }

  LV.compute = function (state) {
    var st = state || {};
    var mode = st.mode === "six" || st.mode === "solo" ? st.mode : "gen";
    var selfWage = normWage(st.selfWage);
    var spouseWage = normWage(st.spouseWage);
    var selfMonths = nn(st.selfMonths, 1, MAX_MONTHS);
    var spouseMonths = nn(st.spouseMonths, 1, MAX_MONTHS);
    var age18 = st.age18 !== false;
    var insured = st.insured !== false;
    var hasSpouse = mode === "six";
    var special66 = hasSpouse && age18;
    var common = special66 ? Math.min(selfMonths, spouseMonths, 6) : 0;
    var warnings = [];
    var notes = [];

    var selfSeries, spouseSeries = null, ordSelfSeries, ordSpouseSeries = null;
    if (mode === "six") {
      selfSeries = LV.series("six", selfWage, selfMonths, common);
      spouseSeries = LV.series("six", spouseWage, spouseMonths, common);
      ordSelfSeries = LV.series("gen", selfWage, selfMonths, 0);
      ordSpouseSeries = LV.series("gen", spouseWage, spouseMonths, 0);
    } else if (mode === "solo") {
      selfSeries = LV.series("solo", selfWage, selfMonths, 0);
      ordSelfSeries = LV.series("gen", selfWage, selfMonths, 0);
    } else {
      selfSeries = LV.series("gen", selfWage, selfMonths, 0);
      ordSelfSeries = selfSeries;
    }

    var selfSum = summarize(selfSeries);
    var spouseSum = spouseSeries ? summarize(spouseSeries) : null;
    var ordSelf = summarize(ordSelfSeries);
    var ordSpouse = ordSpouseSeries ? summarize(ordSpouseSeries) : null;

    var totalSelf = selfSum.total;
    var totalSpouse = spouseSum ? spouseSum.total : 0;
    var combined = totalSelf + totalSpouse;
    var ordCombined = ordSelf.total + (ordSpouse ? ordSpouse.total : 0);
    var extra = combined - ordCombined;
    if (extra < 0) extra = 0;

    if (hasSpouse && !age18) warnings.push("age18_missing");
    if (!insured) warnings.push("insured_missing");
    if (mode === "six") {
      if (special66 && common > 0 && common < 6) warnings.push("common_short");
      if ((selfMonths > 12 || spouseMonths > 12) && !(selfMonths >= 3 && spouseMonths >= 3)) warnings.push("months18_six");
      if (selfMonths > 12 && selfMonths >= 3 && spouseMonths >= 3) notes.push("months18_ok");
    } else if (mode === "gen") {
      if (selfMonths > 12) warnings.push("months18_gen");
    } else if (mode === "solo") {
      if (selfMonths > 12) notes.push("months18_solo_ok");
    }

    var spanMonths = Math.max(selfMonths, hasSpouse ? spouseMonths : 0);

    return {
      mode: mode,
      effectiveMode: hasSpouse && !age18 ? "gen" : mode,
      hasSpouse: hasSpouse,
      special66: special66,
      age18: age18,
      insured: insured,
      selfWage: selfWage, spouseWage: spouseWage,
      selfMonths: selfMonths, spouseMonths: spouseMonths,
      common: common, spanMonths: spanMonths, maxMonth: spanMonths,
      self: selfSum,
      selfSeries: selfSeries,
      spouse: spouseSum,
      spouseSeries: spouseSeries,
      ordinarySelf: ordSelf,
      ordinarySpouse: ordSpouse,
      totals: {
        self: totalSelf,
        spouse: totalSpouse,
        combined: combined,
        ordinarySelf: ordSelf.total,
        ordinarySpouse: ordSpouse ? ordSpouse.total : 0,
        ordinaryCombined: ordCombined,
        extra: extra,
        monthlyAvgSelf: selfMonths ? Math.round(totalSelf / selfMonths) : 0,
        monthlyAvgSpouse: hasSpouse && spouseMonths ? Math.round(totalSpouse / spouseMonths) : 0,
        monthlyAvgCombined: spanMonths ? Math.round(combined / spanMonths) : 0
      },
      warnings: warnings,
      notes: notes
    };
  };

  /* 휴직 기간 시뮬레이션: 본인 개월 수만 바꿔 다시 계산(배우자 개월 수는 그대로) */
  LV.compare = function (state, newSelfMonths) {
    var st = state || {};
    return LV.compute({
      mode: st.mode, selfWage: st.selfWage, spouseWage: st.spouseWage,
      selfMonths: newSelfMonths, spouseMonths: st.spouseMonths,
      age18: st.age18, insured: st.insured
    });
  };

  /* ================================================================ UI */
  function $(sel) { return document.querySelector(sel); }
  function val(sel) { var el = $(sel); return el ? el.value : ""; }
  function checked(sel) { var el = $(sel); return !!(el && el.checked); }
  function setText(sel, text) { var el = $(sel); if (el) el.textContent = text; }
  function setHTML(sel, html) { var el = $(sel); if (el) el.innerHTML = html; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
    });
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR") + "원"; }
  function wonNum(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonShort(n) {
    var man = n / 10000;
    if (Math.abs(man - Math.round(man)) < 1e-9) return Math.round(man).toLocaleString("ko-KR") + "만";
    return man.toFixed(1) + "만";
  }
  function numCell(v) {
    return '<span class="num-full">' + wonNum(v) + '</span><span class="num-short">' + wonShort(v) + "</span>";
  }
  function signedWon(n) { return (n > 0 ? "+" : "") + won(n); }
  function parseWage(s) { return normWage(String(s == null ? "" : s).replace(/,/g, "").trim()); }

  var MODE_LABEL = { gen: "일반 육아휴직", six: "6+6 부모함께육아휴직제", solo: "한부모 특례" };
  var appliedText = { cap: "상한", floor: "하한" };

  var lastSummary = "";

  function readState() {
    var mode = document.body.getAttribute("data-mode") || "six";
    return {
      mode: mode,
      selfWage: parseWage(val("#in-wage")),
      selfMonths: nn(val("#in-months"), 1, MAX_MONTHS),
      spouseWage: parseWage(val("#in-spouse-wage")),
      spouseMonths: nn(val("#in-spouse-months"), 1, MAX_MONTHS),
      age18: checked("#chk-age18"),
      insured: checked("#chk-insured")
    };
  }

  function kvRow(k, sub, v, opts) {
    opts = opts || {};
    return '<div class="kv__row' + (opts.cls ? " " + opts.cls : "") + '">' +
      '<span class="kv__k">' + k + (sub ? "<small>" + sub + "</small>" : "") + "</span>" +
      '<span class="kv__v' + (opts.plus ? " is-plus" : "") + '">' + v + "</span></div>";
  }

  function warnHTML(r) {
    var items = [];
    r.warnings.forEach(function (code) {
      if (code === "age18_missing") {
        items.push("자녀 생후 18개월 요건을 체크하지 않아 <b>6+6 부모함께육아휴직제를 적용하지 않고 일반 육아휴직 기준</b>으로 두 분 모두 계산했습니다.");
      } else if (code === "insured_missing") {
        items.push("고용보험 피보험 단위기간 180일 요건을 체크하지 않았습니다. 180일 미만이면 육아휴직 급여를 받을 수 없으니 고용24·관할 고용센터에서 확인하세요.");
      } else if (code === "common_short") {
        items.push("두 분이 함께 쓰는 기간이 " + r.common + "개월이라 6+6 특례 상한은 두 분 모두 <b>첫 " + r.common + "개월까지만</b> 적용됩니다. " +
          (r.common + 1) + "개월차부터는 일반 기준(4~6개월 상한 200만 원·7개월~ 상한 160만 원)으로 계산했습니다.");
      } else if (code === "months18_gen") {
        items.push("일반 육아휴직은 원칙 12개월까지입니다. " + r.selfMonths + "개월까지 쓰려면 <b>부모 모두 3개월 이상 육아휴직 사용</b>(또는 한부모·중증장애아동 부모) 요건을 충족해야 합니다(남녀고용평등법 제19조).");
      } else if (code === "months18_six") {
        items.push("12개월을 넘겨 최대 18개월까지 쓰려면 <b>부모 모두 3개월 이상</b> 육아휴직을 사용해야 합니다. 지금 입력(본인 " + r.selfMonths + "개월·배우자 " + r.spouseMonths + "개월)은 이 요건에 맞지 않습니다.");
      }
    });
    if (!items.length) return "";
    return "<b>계산 전에 확인해 주세요</b><ul>" + items.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul>";
  }

  function notesText(r) {
    var parts = [];
    if (r.notes.indexOf("months18_ok") >= 0) parts.push("부모 모두 3개월 이상 사용이라 최대 18개월까지 쓸 수 있습니다.");
    if (r.notes.indexOf("months18_solo_ok") >= 0) parts.push("한부모는 최대 18개월까지 쓸 수 있습니다.");
    parts.push("2025년 1월 1일 이후 사용분부터 사후지급금(25%) 유보가 폐지되어 매월 전액 지급됩니다.");
    parts.push("1개월을 채우지 못한 달은 그 달 휴직일수에 비례해 계산합니다(시행령 제95조 제3항).");
    return "※ " + parts.join(" ");
  }

  function typeLabel(s) {
    if (s.type === "일반") return s.rate === 1 ? "일반 100%" : "일반 80%";
    return s.type;
  }
  function tagClass(s) {
    if (s.type === "6+6 특례") return " tl-tag--66";
    if (s.type === "한부모 특례") return " tl-tag--solo";
    return "";
  }
  function clampCell(s, p) {
    var a = s ? s.applied : null, b = p ? p.applied : null;
    if (s && p) {
      if (a === b) {
        if (!a) return '<span class="tl-flag">—</span>';
        return '<span class="tl-flag tl-flag--' + a + '">' + appliedText[a] + "</span>";
      }
      return (a ? '<span class="tl-flag tl-flag--' + a + '">' + appliedText[a] + "</span>" : "—") + " / " +
        (b ? '<span class="tl-flag tl-flag--' + b + '">' + appliedText[b] + "</span>" : "—");
    }
    var only = s ? a : b;
    if (!only) return '<span class="tl-flag">—</span>';
    return '<span class="tl-flag tl-flag--' + only + '">' + appliedText[only] + "</span>";
  }

  function renderTimeline(r) {
    var rows = [];
    var cum = 0;
    for (var m = 1; m <= r.maxMonth; m++) {
      var s = m <= r.selfMonths ? r.selfSeries[m - 1] : null;
      var p = r.hasSpouse && m <= r.spouseMonths ? r.spouseSeries[m - 1] : null;
      if (s) cum += s.amount;
      if (p) cum += p.amount;
      var typeSrc = s || p;
      rows.push(
        "<tr>" +
        "<td>" + m + "개월</td>" +
        '<td><span class="tl-tag' + tagClass(typeSrc) + '">' + esc(typeLabel(typeSrc)) + "</span></td>" +
        '<td class="col-clamp">' + clampCell(s, p) + "</td>" +
        '<td class="num">' + (s ? numCell(s.amount) : "—") + "</td>" +
        (r.hasSpouse ? '<td class="num col-spouse">' + (p ? numCell(p.amount) : "—") + "</td>" : "") +
        '<td class="num">' + numCell(cum) + "</td>" +
        "</tr>"
      );
    }
    // 비(非)6+6 모드에서도 배우자 열 헤더와 맞추기 위해 테이블에 클래스 부여
    var tbl = $("#tl-table");
    if (tbl) {
      tbl.classList.toggle("tl--six", r.hasSpouse);
    }
    setHTML("#tl-body", rows.join(""));
    setText("#tl-sub", (r.hasSpouse
      ? "본인 " + r.selfMonths + "개월 · 배우자 " + r.spouseMonths + "개월 · 누적은 두 사람 합산"
      : "본인 " + r.selfMonths + "개월 · 누적 수령액 기준") + " · 단위 원(모바일은 만 원)");
    var notes = [];
    if (r.hasSpouse) {
      notes.push("배우자는 입력한 " + r.spouseMonths + "개월과 공통 특례 " + r.common + "개월을 반영했습니다. 두 분 모두 공통 특례 " + r.common + "개월 이후에는 일반 기준(해당 개월차)이 적용됩니다.");
    } else if (r.mode === "solo") {
      notes.push("한부모 특례 상한은 1~3개월 300만 원, 4~6개월 200만 원, 7개월~ 160만 원(80%)이고 하한은 70만 원입니다.");
    } else {
      notes.push("2026년 일반 육아휴직 상·하한(1~3개월 250만 · 4~6개월 200만 · 7개월~ 160만 원, 하한 70만 원)을 적용했습니다.");
    }
    notes.push("금액은 월 통상임금 기준이고, 1개월 미만으로 끝나는 달은 휴직일수에 비례해 일할계산합니다.");
    setText("#tl-note", "※ " + notes.join(" "));
  }

  function renderCompare(st, r) {
    var rows = COMPARE_MONTHS.map(function (n) {
      var c = LV.compare(st, n);
      var isNow = n === st.selfMonths;
      var selfTotal = c.totals.self;
      var avg = Math.round(selfTotal / n);
      var spouseTotal = c.hasSpouse ? c.totals.spouse : null;
      var extra = c.totals.extra;
      var cells = [];
      cells.push("<td>" + n + "개월" + (isNow ? '<span class="cmp-now">현재</span>' : "") + "</td>");
      cells.push('<td class="num">' + wonNum(selfTotal) + "</td>");
      cells.push('<td class="num col-avg">' + wonNum(avg) + "</td>");
      if (r.hasSpouse) {
        cells.push('<td class="num col-spouse">' + wonNum(spouseTotal) + "</td>");
        cells.push('<td class="num col-spouse">' + wonNum(c.totals.combined) + "</td>");
      }
      if (r.mode !== "gen") {
        cells.push('<td class="num col-ord">' + wonNum(c.totals.ordinaryCombined) + "</td>");
        cells.push('<td class="num col-extra">' + (extra > 0 ? "+" + wonNum(extra) : "—") + "</td>");
      }
      return '<tr' + (isNow ? ' class="is-now"' : "") + ">" + cells.join("") + "</tr>";
    });
    setHTML("#cmp-body", rows.join(""));
    if (r.hasSpouse) setText("#cmp-extra-h", r.mode === "six" ? "6+6 혜택" : "혜택");
    else if (r.mode === "solo") setText("#cmp-extra-h", "한부모 혜택");
    var note;
    if (r.hasSpouse) {
      note = "본인 기간을 바꾸면 공통 특례 개월(min(본인 기간, 배우자 " + r.spouseMonths + "개월, 6))도 다시 계산되어 배우자 금액이 함께 달라집니다. 18개월은 요건 충족 시에만 가능합니다.";
    } else {
      note = "같은 통상임금으로 휴직 기간만 3·6·12·18개월로 바꿔 본 값입니다. 18개월은 부모 모두 3개월 이상 사용·한부모·중증장애아동 부모 요건을 충족할 때만 가능합니다.";
    }
    setText("#cmp-note", "※ " + note);
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("[2026 육아휴직 급여 계산 결과]");
    var head = "유형: " + MODE_LABEL[r.mode];
    if (r.mode === "six") head += " · 공통 특례 " + r.common + "개월" + (r.age18 ? "" : " (생후 18개월 요건 미충족 → 일반 기준)");
    lines.push(head);
    lines.push("본인: 통상임금 " + r.selfWage + "만 원 · " + r.selfMonths + "개월 → " + won(r.totals.self) + " (월 평균 " + won(r.totals.monthlyAvgSelf) + ")");
    if (r.hasSpouse) {
      lines.push("배우자: 통상임금 " + r.spouseWage + "만 원 · " + r.spouseMonths + "개월 → " + won(r.totals.spouse) + " (월 평균 " + won(r.totals.monthlyAvgSpouse) + ")");
      lines.push("부부 합산: " + won(r.totals.combined));
    }
    if (r.mode === "six") {
      lines.push("일반 육아휴직 기준: " + won(r.totals.ordinaryCombined) + " → 6+6 추가 혜택 " + signedWon(r.totals.extra));
    } else if (r.mode === "solo") {
      lines.push("일반 육아휴직 기준: " + won(r.totals.ordinarySelf) + " → 한부모 특례 혜택 " + signedWon(r.totals.extra));
    }
    lines.push("적용 상한(본인): 상한 " + r.self.capMonths + "개월 · 하한 " + r.self.floorMonths + "개월");
    lines.push("본인 월별: " + r.selfSeries.map(function (x) { return x.month + "월 " + wonNum(x.amount); }).join(", "));
    if (r.hasSpouse) {
      lines.push("배우자 월별: " + r.spouseSeries.map(function (x) { return x.month + "월 " + wonNum(x.amount); }).join(", "));
    }
    lines.push("참고용 추정치 · 고용보험법 시행령 제95조·제95조의3(2026.9.18. 시행) · https://jackdinealkim.github.io/daily-tools/33-parental-leave-calc/");
    return lines.join("\n");
  }

  function setCardValue(sel, text, cls) {
    var el = $(sel);
    if (!el) return;
    el.innerHTML = text;
    el.classList.remove("is-plus", "is-muted");
    if (cls) el.classList.add(cls);
  }

  function render() {
    var st = readState();
    var r = LV.compute(st);
    lastSummary = buildSummary(r);
    window.__LEAVE.lastSummary = lastSummary;

    var spouseBlock = $("#spouse-block");
    if (spouseBlock) spouseBlock.hidden = !(st.mode === "six");

    /* ---- 리드 ---- */
    var outK, outSub;
    if (r.mode === "six") {
      outK = r.age18
        ? "2026 육아휴직 급여 · 6+6 부부 합산"
        : "2026 육아휴직 급여 · 일반 기준 (6+6 미적용)";
      outSub = "본인 " + r.selfMonths + "개월 " + won(r.totals.self) + " + 배우자 " + r.spouseMonths + "개월 " + won(r.totals.spouse) +
        " = 부부 합산 <b>" + won(r.totals.combined) + "</b> · 월 평균 본인 " + won(r.totals.monthlyAvgSelf) + " · 배우자 " + won(r.totals.monthlyAvgSpouse);
    } else if (r.mode === "solo") {
      outK = "2026 육아휴직 급여 · 한부모 특례";
      outSub = "통상임금 " + r.selfWage + "만 원 · " + r.selfMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSelf) +
        " · 일반 기준보다 <b>+" + won(r.totals.extra) + "</b>";
    } else {
      outK = "2026 육아휴직 급여 · 일반 육아휴직";
      outSub = "통상임금 " + r.selfWage + "만 원 · " + r.selfMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSelf);
    }
    setText("#out-k", outK);
    setHTML("#out-big", wonNum(r.mode === "six" ? r.totals.combined : r.totals.self) + "<small>원</small>");
    setHTML("#out-sub", outSub);

    /* ---- 카드 1: 본인 ---- */
    setCardValue("#card-self-v", wonNum(r.totals.self) + "<small>원</small>", "");
    setText("#card-self-sub", r.selfMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSelf));
    setText("#card-self-tag", "상한 " + r.self.capMonths + "개월 · 하한 " + r.self.floorMonths + "개월");

    /* ---- 카드 2: 배우자 ---- */
    if (r.hasSpouse) {
      setText("#card-spouse-k", "배우자 총 수령액");
      setCardValue("#card-spouse-v", wonNum(r.totals.spouse) + "<small>원</small>", "");
      setText("#card-spouse-sub", r.spouseMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSpouse));
      setText("#card-spouse-tag", "상한 " + r.spouse.capMonths + "개월 · 하한 " + r.spouse.floorMonths + "개월");
    } else {
      setText("#card-spouse-k", "배우자 총 수령액");
      setCardValue("#card-spouse-v", "—", "is-muted");
      setText("#card-spouse-sub", "6+6 부모함께 모드에서 배우자와 함께 계산합니다");
      setText("#card-spouse-tag", "");
    }

    /* ---- 카드 3: 혜택 / 월 평균 ---- */
    if (r.mode === "six") {
      setText("#card-extra-k", "6+6 추가 혜택");
      if (r.age18) {
        setCardValue("#card-extra-v", "+" + wonNum(r.totals.extra) + "<small>원</small>", "is-plus");
        setText("#card-extra-sub", "같은 기간 일반 육아휴직 기준 " + won(r.totals.ordinaryCombined) + "보다");
        setText("#card-extra-tag", "공통 특례 " + r.common + "개월 적용");
      } else {
        setCardValue("#card-extra-v", "0<small>원</small>", "is-muted");
        setText("#card-extra-sub", "생후 18개월 요건 미충족으로 일반 기준으로 계산");
        setText("#card-extra-tag", "6+6 미적용");
      }
    } else if (r.mode === "solo") {
      setText("#card-extra-k", "한부모 특례 혜택");
      setCardValue("#card-extra-v", "+" + wonNum(r.totals.extra) + "<small>원</small>", "is-plus");
      setText("#card-extra-sub", "일반 육아휴직 기준 " + won(r.totals.ordinarySelf) + "보다");
      setText("#card-extra-tag", "첫 3개월 상한 300만 원");
    } else {
      setText("#card-extra-k", "월 평균 수령액");
      setCardValue("#card-extra-v", wonNum(r.totals.monthlyAvgSelf) + "<small>원</small>", "");
      setText("#card-extra-sub", "총액 ÷ " + r.selfMonths + "개월");
      setText("#card-extra-tag", "상한 미적용 시 " + won(r.self.uncappedTotal));
    }

    /* ---- KV ---- */
    var kv = [];
    kv.push(kvRow("본인 총 예상 수령액", r.selfMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSelf), won(r.totals.self)));
    if (r.hasSpouse) {
      kv.push(kvRow("배우자 총 예상 수령액", r.spouseMonths + "개월 · 월 평균 " + won(r.totals.monthlyAvgSpouse), won(r.totals.spouse)));
      kv.push(kvRow("부부 합산", "월 평균 " + won(r.totals.monthlyAvgCombined) + " (" + r.spanMonths + "개월 기준)", won(r.totals.combined), { cls: "kv__row--sum" }));
      kv.push(kvRow("공통 특례 적용", "본인 " + r.selfMonths + "개월 · 배우자 " + r.spouseMonths + "개월 중 짧은 기간 (최대 6개월)", r.common + "개월"));
    }
    if (r.mode === "six") {
      kv.push(kvRow("일반 육아휴직 기준", "같은 기간 일반 기준으로 받을 때", won(r.totals.ordinaryCombined)));
      kv.push(kvRow("6+6 추가 혜택", "일반 기준 대비", signedWon(r.totals.extra), { plus: r.totals.extra > 0 }));
    } else if (r.mode === "solo") {
      kv.push(kvRow("일반 육아휴직 기준", "같은 기간 일반 기준으로 받을 때", won(r.totals.ordinarySelf)));
      kv.push(kvRow("한부모 특례 혜택", "일반 기준 대비", signedWon(r.totals.extra), { plus: r.totals.extra > 0 }));
      kv.push(kvRow("월 평균 수령액", "총액 ÷ " + r.selfMonths + "개월", won(r.totals.monthlyAvgSelf)));
    } else {
      kv.push(kvRow("월 평균 수령액", "총액 ÷ " + r.selfMonths + "개월", won(r.totals.monthlyAvgSelf)));
    }
    kv.push(kvRow("상한 적용 (본인)", "상한 미적용 시 " + won(r.self.uncappedTotal), r.self.capMonths + "개월"));
    kv.push(kvRow("하한 적용 (본인)", "하한 70만 원 적용", r.self.floorMonths + "개월"));
    setHTML("#out-kv", kv.join(""));

    /* ---- 경고 / 노트 ---- */
    var wbox = $("#out-warn");
    if (wbox) {
      var wh = warnHTML(r);
      wbox.hidden = !wh;
      wbox.innerHTML = wh;
    }
    setText("#out-notes", notesText(r));

    /* ---- 표 ---- */
    renderTimeline(r);
    renderCompare(st, r);

    var btn = $("#btn-copy");
    if (btn && btn.dataset.busy !== "1") btn.textContent = "결과 요약 복사";
  }

  function setTabState(mode) {
    document.querySelectorAll(".tabs .tab").forEach(function (t) {
      t.setAttribute("aria-selected", t.dataset.mode === mode ? "true" : "false");
    });
    document.body.setAttribute("data-mode", mode);
  }
  function setInput(sel, v) { var el = $(sel); if (el) el.value = v == null ? "" : String(v); }
  function setCheck(sel, on) { var el = $(sel); if (el) el.checked = !!on; }
  function markWageChips(attr, value) {
    document.querySelectorAll(".wage-quick .chip[" + attr + "]").forEach(function (c) {
      c.setAttribute("aria-pressed", Number(c.getAttribute(attr)) === Number(value) ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = LV.PRESETS[key];
    if (!p) return;
    setTabState(p.mode);
    setInput("#in-wage", p.selfWage);
    setInput("#in-months", p.selfMonths);
    setInput("#in-spouse-wage", p.spouseWage);
    setInput("#in-spouse-months", p.spouseMonths);
    setCheck("#chk-age18", p.age18);
    setCheck("#chk-insured", p.insured);
    markWageChips("data-wage", p.selfWage);
    markWageChips("data-swage", p.spouseWage);
    document.querySelectorAll(".chips--presets .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", c.dataset.preset === key ? "true" : "false");
    });
    render();
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* noop */ }
    document.body.removeChild(ta);
    done();
  }

  function bindCopy() {
    var btn = $("#btn-copy");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var text = lastSummary || "";
      var done = function () {
        btn.dataset.busy = "1";
        btn.textContent = "복사됨";
        setTimeout(function () { btn.dataset.busy = "0"; btn.textContent = "결과 요약 복사"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
      } else {
        fallbackCopy(text, done);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    /* 모드 탭 */
    document.querySelectorAll(".tabs .tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        setTabState(tab.dataset.mode);
        document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
        render();
      });
    });

    /* 입력 이벤트 */
    ["#in-wage", "#in-months", "#in-spouse-wage", "#in-spouse-months", "#chk-age18", "#chk-insured"].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", function () {
        document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
        if (sel === "#in-wage") markWageChips("data-wage", parseWage(val("#in-wage")));
        if (sel === "#in-spouse-wage") markWageChips("data-swage", parseWage(val("#in-spouse-wage")));
        render();
      });
    });

    /* 통상임금 퀵 프리셋 */
    document.querySelectorAll(".wage-quick .chip[data-wage]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        setInput("#in-wage", chip.getAttribute("data-wage"));
        markWageChips("data-wage", chip.getAttribute("data-wage"));
        document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
        render();
      });
    });
    document.querySelectorAll(".wage-quick .chip[data-swage]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        setInput("#in-spouse-wage", chip.getAttribute("data-swage"));
        markWageChips("data-swage", chip.getAttribute("data-swage"));
        document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
        render();
      });
    });

    /* 프리셋 */
    document.querySelectorAll(".chips--presets .chip").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.dataset.preset); });
    });

    bindCopy();
    applyPreset("p1");
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__LEAVE = {
    CONSTANTS: LV.CONSTANTS,
    PRESETS: LV.PRESETS,
    series: LV.series,
    compute: LV.compute,
    compare: LV.compare,
    lastSummary: ""
  };
})();
