/* 2026 스트레스 DSR 3단계 & 주택담보대출 한도 계산기 — 100% 브라우저 로컬 계산
   근거 (2026-12-22 확인)
     · 「은행업감독규정」 [시행 2026. 12. 16.] 금융위원회고시 제2026-52호 별표 6 제4장 4.가
         총대출액 1억 원 초과(신청금액 포함, 한도대출은 한도금액) 차주: DSR 40% 이내
     · 2금융권(상호금융·저축은행·여신전문·보험) 감독규정: DSR 50% 이내
     · 금융위원회 행정지도 「스트레스 DSR 제도」(관리번호 제2024-002호, 유효 2026.7.1.~12.31.)
         최종 가산 스트레스 금리 = 스트레스 금리 × 기본 적용비율 × 대출유형별 적용비율
         수도권·규제지역 주담대(오피스텔 포함): 3.00%p × 100% (3단계, 2025.10.16.~)
         지방(수도권·규제지역 외) 주담대: 1.50%p × 50% (2단계 유지, ~2026.12.31.)
         대출유형별 적용비율
           변동형·고정 5년 미만 100%
           혼합형 3단계 80/60/40/0% · 2단계 60/40/20/0%  (고정기간/만기 <30%, <50%, <70%, ≥70%)
           주기형 3단계 40/30/20/0% · 2단계 30/20/10/0%
         신용대출: 총 신용대출 잔액 1억 원 초과 시에만
           5년 이상 고정 0% · 3~5년 고정 1.50%×60%=0.90%p · 그 외(변동·만기일시 등) 1.50%p
     · 전국은행연합회 스트레스금리 공시(2026.6.30.): 기본 1.50%, 수도권·규제지역 3.00%
     · 금융위원회공고 제2026-848호(2026.12.18.): 지방 2단계 유예 2027.6.30.까지 연장 예고
     · 「은행업감독업무시행세칙」 별표 18 제3장 제12호·제12-2호·표 3
         DSR = 모든 금융회사 대출의 연간 원리금 상환액 ÷ 연소득 × 100
         신용대출 원금 = 잔액 ÷ 약정만기(5년 이상 10년 이내, 그 외 5년), 이자 = 잔액 × 금리
         대출기간(만기)은 최대 40년
   가정: 원금균등은 1년차(첫 12개월) 원리금 합계, 만 원 미만 내림,
         기존 기타 부채는 입력 금리 그대로, 기존 신용대출 월 상환액 직접 입력 시 그 금액 × 12.
   입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var BASE_STRESS_MILLI = { metro: 3000, local: 1500 };
  var BASE_RATIO_MILLI = { metro: 1000, local: 500 };
  var TYPE_RATIO_MILLI = {
    metro: { mixed: [800, 600, 400, 0], cycle: [400, 300, 200, 0] },
    local: { mixed: [600, 400, 200, 0], cycle: [300, 200, 100, 0] }
  };
  var CREDIT_STRESS_MILLI = { var: 1500, mid: 900, long: 0 };
  var INCOME_TABLE = [4000, 5000, 6000, 7000, 8000, 10000, 12000, 15000];
  var COMPARE_TYPES = ["var", "mixed", "cycle"];
  var COMPARE_REGIONS = ["metro", "local"];
  var REGION_LABEL = { metro: "수도권·규제지역", local: "지방(수도권·규제지역 외)" };
  var REGION_SHORT = { metro: "수도권·규제지역", local: "지방" };
  var TYPE_LABEL = { var: "변동형", mixed: "혼합형", cycle: "주기형" };
  var METHOD_LABEL = { annuity: "원리금균등", equal: "원금균등" };

  var LV = {};
  LV.CONSTANTS = {
    BASE_STRESS_MILLI: BASE_STRESS_MILLI, BASE_RATIO_MILLI: BASE_RATIO_MILLI,
    TYPE_RATIO_MILLI: TYPE_RATIO_MILLI, CREDIT_STRESS_MILLI: CREDIT_STRESS_MILLI,
    INCOME_TABLE: INCOME_TABLE, COMPARE_TYPES: COMPARE_TYPES, COMPARE_REGIONS: COMPARE_REGIONS
  };

  /* 프리셋 — 기본 ① 연소득 5,000만 원 · 수도권 변동형 · 30년 4.5% → 2억 3,836만 원 */
  LV.PRESETS = {
    p1: { selfIncome: 5000, spouseOn: false, spouseIncome: 4000, bank: 0, region: "metro",
          rate: 4.5, term: 30, method: "annuity", rateType: "var", fixedYears: 10,
          credits: [], others: [] },
    p2: { selfIncome: 6000, spouseOn: true, spouseIncome: 4000, bank: 0, region: "metro",
          rate: 4.5, term: 30, method: "annuity", rateType: "var", fixedYears: 10,
          credits: [{ bal: 5000, rate: 6, term: 5, tier: "var", monthly: 0 }], others: [] },
    p3: { selfIncome: 7000, spouseOn: false, spouseIncome: 4000, bank: 0, region: "local",
          rate: 4.5, term: 30, method: "annuity", rateType: "var", fixedYears: 10,
          credits: [], others: [] },
    p4: { selfIncome: 5000, spouseOn: false, spouseIncome: 4000, bank: 1, region: "metro",
          rate: 4.5, term: 30, method: "annuity", rateType: "var", fixedYears: 10,
          credits: [], others: [] },
    p5: { selfIncome: 12000, spouseOn: false, spouseIncome: 4000, bank: 0, region: "metro",
          rate: 4.5, term: 30, method: "annuity", rateType: "var", fixedYears: 10,
          credits: [{ bal: 12000, rate: 6, term: 5, tier: "var", monthly: 0 }], others: [] }
  };

  /* ---------------------------------------------------------------- 모델 */
  function num(v, lo, hi, nd) {
    var n;
    if (v === null || v === undefined || v === "") n = lo;
    else n = Number(v);
    if (!isFinite(n) || n < lo) n = lo;
    if (n > hi) n = hi;
    var k = Math.pow(10, nd == null ? 2 : nd);
    return Math.round(n * k) / k;
  }
  function normBool(v) {
    return !!v && !(typeof v === "string" && ["false", "0", ""].indexOf(v.toLowerCase()) >= 0);
  }

  function normState(st) {
    st = st || {};
    var region = (st.region === "local" || st.region === "metro") ? st.region : "metro";
    var method = (st.method === "equal" || st.method === "annuity") ? st.method : "annuity";
    var rateType = (st.rateType === "mixed" || st.rateType === "cycle" || st.rateType === "var") ? st.rateType : "var";
    var credits = [];
    (st.credits || []).forEach(function (c) {
      c = c || {};
      var tier = (c.tier === "mid" || c.tier === "long" || c.tier === "var") ? c.tier : "var";
      credits.push({
        bal: num(c.bal, 0, 100000, 2),
        rate: num(c.rate, 0, 30, 3),
        term: Math.trunc(num(c.term, 0, 40, 0)),
        tier: tier,
        monthly: num(c.monthly, 0, 2000, 2)
      });
    });
    var others = [];
    (st.others || []).forEach(function (o) {
      o = o || {};
      var m = (o.method === "equal" || o.method === "bullet" || o.method === "annuity") ? o.method : "annuity";
      others.push({
        name: String(o.name == null ? "" : o.name).slice(0, 30),
        bal: num(o.bal, 0, 100000, 2),
        rate: num(o.rate, 0, 30, 3),
        method: m,
        term: Math.trunc(num(o.term, 1, 40, 0)) || 10
      });
    });
    return {
      selfIncome: num(st.selfIncome, 0, 100000, 2),
      spouseOn: normBool(st.spouseOn),
      spouseIncome: num(st.spouseIncome, 0, 100000, 2),
      bank: Math.trunc(num(st.bank, 0, 1, 0)) === 1 ? 1 : 0,
      region: region,
      rate: num(st.rate, 0, 30, 3),
      term: Math.trunc(num(st.term, 10, 40, 0)),
      method: method,
      rateType: rateType,
      fixedYears: Math.trunc(num(st.fixedYears, 1, 40, 0)),
      credits: credits,
      others: others
    };
  }

  function typeRatioPct(region, rateType, fixedYears, term) {
    if (rateType === "var") return 100;
    if (fixedYears < 5) return 100;
    var share = fixedYears / term;
    var idx = share < 0.30 ? 0 : share < 0.50 ? 1 : share < 0.70 ? 2 : 3;
    var rg = region === "local" ? "local" : "metro";
    var tp = rateType === "cycle" ? "cycle" : "mixed";
    return TYPE_RATIO_MILLI[rg][tp][idx] / 10;
  }

  function stressMilli(region, rateType, fixedYears, term) {
    var rg = region === "local" ? "local" : "metro";
    var ratio = Math.round(typeRatioPct(rg, rateType, fixedYears, term) * 10);
    return Math.floor(BASE_STRESS_MILLI[rg] * BASE_RATIO_MILLI[rg] * ratio / 1000000);
  }

  function annuityMonthly(L, ratePct, years) {
    var r = ratePct / 100 / 12;
    var n = years * 12;
    if (r === 0) return L / n;
    var p = Math.pow(1 + r, n);
    return L * r * p / (p - 1);
  }
  function annualEqual(L, ratePct, years) {
    var r = ratePct / 100 / 12;
    var n = years * 12;
    return 12 * L / n + r * L * (12 - 66 / n);
  }
  function annualForLoan(L, ratePct, years, method) {
    if (method === "annuity") return Math.round(annuityMonthly(L, ratePct, years) * 12);
    return Math.round(annualEqual(L, ratePct, years));
  }
  function maxPrincipal(annualBudget, ratePct, years, method) {
    if (annualBudget <= 0) return 0;
    var r = ratePct / 100 / 12;
    var n = years * 12;
    var L;
    if (method === "annuity") {
      var M = annualBudget / 12;
      if (r === 0) L = M * n;
      else {
        var p = Math.pow(1 + r, n);
        L = M * (p - 1) / (r * p);
      }
    } else {
      L = annualBudget / (12 / n + r * (12 - 66 / n));
    }
    return Math.floor(L / 10000) * 10000;
  }
  function monthlyForLoan(L, ratePct, years, method) {
    if (method === "annuity") return Math.round(annuityMonthly(L, ratePct, years));
    return Math.round(L / (years * 12) + L * ratePct / 100 / 12);
  }
  function ratoi(x) { return Math.round(x * 100) / 100; }

  LV.compute = function (state) {
    var s = normState(state);
    var incomeMan = s.selfIncome + (s.spouseOn ? s.spouseIncome : 0);
    var incomeWon = Math.round(incomeMan * 10000);
    var ratio = s.bank ? 50 : 40;
    var annualCap = Math.round(incomeWon * ratio / 100);

    /* 기존 신용대출 */
    var totalCreditBal = 0;
    s.credits.forEach(function (c) { totalCreditBal += c.bal; });
    var creditStressOn = totalCreditBal > 10000;
    var creditRows = [];
    s.credits.forEach(function (c) {
      var balWon = Math.round(c.bal * 10000);
      var annual, appliedRate, appliedMilli, direct;
      if (c.monthly > 0) {
        annual = Math.round(c.monthly * 10000 * 12);
        appliedRate = 0; appliedMilli = 0; direct = true;
      } else {
        direct = false;
        var add = creditStressOn ? CREDIT_STRESS_MILLI[c.tier] : 0;
        appliedMilli = Math.round(c.rate * 1000) + add;
        appliedRate = appliedMilli / 1000;
        var baseTerm = c.term > 0 ? c.term : 5;
        var effTerm = Math.min(10, Math.max(5, baseTerm));
        annual = Math.round(balWon / effTerm + balWon * appliedRate / 100);
      }
      creditRows.push({ bal: c.bal, annual: annual, direct: direct, appliedMilli: appliedMilli, appliedRate: appliedRate });
    });
    var creditAnnual = 0;
    creditRows.forEach(function (x) { creditAnnual += x.annual; });

    /* 기타 기존 부채 */
    var otherRows = [];
    s.others.forEach(function (o) {
      var balWon = Math.round(o.bal * 10000);
      var annual;
      if (o.method === "bullet") annual = Math.round(balWon * o.rate / 100);
      else if (o.method === "equal") annual = Math.round(annualEqual(balWon, o.rate, o.term));
      else annual = Math.round(annuityMonthly(balWon, o.rate, o.term) * 12);
      otherRows.push({ name: o.name, bal: o.bal, annual: annual });
    });
    var otherAnnual = 0;
    otherRows.forEach(function (x) { otherAnnual += x.annual; });

    var existingAnnual = creditAnnual + otherAnnual;
    var remaining = Math.max(0, annualCap - existingAnnual);

    var stressM = stressMilli(s.region, s.rateType, s.fixedYears, s.term);
    var dsrRateMilli = Math.round(s.rate * 1000) + stressM;
    var dsrRate = dsrRateMilli / 1000;
    var contractRate = s.rate;

    var topLimit = maxPrincipal(remaining, dsrRate, s.term, s.method);
    var newAnnualStressed = annualForLoan(topLimit, dsrRate, s.term, s.method);
    var monthlyActual = monthlyForLoan(topLimit, contractRate, s.term, s.method);
    var annualActual = annualForLoan(topLimit, contractRate, s.term, s.method);

    var currentDSR = incomeWon > 0 ? ratoi(existingAnnual / incomeWon * 100) : 0;
    var afterDSR = incomeWon > 0 ? ratoi((existingAnnual + newAnnualStressed) / incomeWon * 100) : 0;
    var unstressedDSR = incomeWon > 0 ? ratoi((existingAnnual + annualActual) / incomeWon * 100) : 0;

    var compare = [];
    COMPARE_REGIONS.forEach(function (rg) {
      COMPARE_TYPES.forEach(function (tp) {
        var sm = stressMilli(rg, tp, s.fixedYears, s.term);
        var drm = Math.round(contractRate * 1000) + sm;
        var dr = drm / 1000;
        var lim = maxPrincipal(remaining, dr, s.term, s.method);
        var mon = monthlyForLoan(lim, contractRate, s.term, s.method);
        var baseEff = BASE_STRESS_MILLI[rg] * BASE_RATIO_MILLI[rg] / 1000;
        compare.push({
          region: rg, type: tp, stressMilli: sm, stressPct: sm / 1000,
          ratioPct: Math.round(sm / baseEff * 100),
          dsrRatePct: dr, maxLoan: lim, monthlyActual: mon,
          diff: lim - topLimit,
          isNow: rg === s.region && tp === s.rateType
        });
      });
    });

    var incomeRows = [];
    INCOME_TABLE.forEach(function (inc) {
      var iw = inc * 10000;
      var cap = Math.round(iw * ratio / 100);
      var rem = Math.max(0, cap - existingAnnual);
      var lim = maxPrincipal(rem, dsrRate, s.term, s.method);
      var mon = monthlyForLoan(lim, contractRate, s.term, s.method);
      incomeRows.push({
        income: inc, annualCap: cap, maxLoan: lim, monthlyActual: mon,
        isNow: Math.abs(inc - incomeMan) < 1e-9
      });
    });

    var totalBalanceBefore = 0;
    s.credits.forEach(function (c) { totalBalanceBefore += c.bal; });
    s.others.forEach(function (o) { totalBalanceBefore += o.bal; });
    var totalDebtAfter = totalBalanceBefore + topLimit / 10000;

    return {
      incomeMan: incomeMan, incomeWon: incomeWon, limitRatio: ratio,
      annualCap: annualCap, creditAnnual: creditAnnual, otherAnnual: otherAnnual,
      existingAnnual: existingAnnual, remainingAnnual: remaining,
      creditStressOn: creditStressOn, totalCreditBal: totalCreditBal,
      creditRows: creditRows, otherRows: otherRows,
      stressMilli: stressM, stressPct: stressM / 1000, dsrRateMilli: dsrRateMilli,
      dsrRatePct: dsrRate, contractRate: contractRate,
      maxLoan: topLimit, newAnnualStressed: newAnnualStressed,
      monthlyActual: monthlyActual, annualActual: annualActual,
      currentDSR: currentDSR, afterDSR: afterDSR, unstressedDSR: unstressedDSR,
      monthlyDsrCap: Math.round(remaining / 12),
      totalDebtAfterMan: totalDebtAfter,
      lowDebt: totalDebtAfter <= 10000,
      compare: compare, incomeRows: incomeRows
    };
  };

  /* ---------------------------------------------------------------- 표시 도우미 */
  function $(sel) { return document.querySelector(sel); }
  function val(sel) { var el = $(sel); return el ? el.value : ""; }
  function checked(sel) { var el = $(sel); return !!(el && el.checked); }
  function setText(sel, text) { var el = $(sel); if (el) el.textContent = text; }
  function setHTML(sel, html) { var el = $(sel); if (el) el.innerHTML = html; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function wonNum(n) { return Math.round(n || 0).toLocaleString("ko-KR"); }
  function won(n) { return wonNum(n) + "원"; }
  function fmtKorean(wonAmt) {
    var w = Math.round(wonAmt || 0);
    var neg = w < 0; w = Math.abs(w);
    var man = Math.floor(w / 10000);
    var eok = Math.floor(man / 10000);
    var rest = man % 10000;
    var out = "";
    if (eok > 0) out += eok.toLocaleString("ko-KR") + "억";
    if (rest > 0) out += (out ? " " : "") + rest.toLocaleString("ko-KR") + "만";
    if (!out) out = "0";
    return (neg ? "−" : "") + out + " 원";
  }
  function fmtMan(man) {
    var n = Number(man) || 0;
    var s = (Math.round(n * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    return s + "만 원";
  }
  function fmtManKorean(man) {
    var n = Math.round(Number(man) || 0);
    var eok = Math.floor(n / 10000), rest = n % 10000;
    var out = "";
    if (eok > 0) out += eok.toLocaleString("ko-KR") + "억";
    if (rest > 0) out += (out ? " " : "") + rest.toLocaleString("ko-KR") + "만";
    if (!out) out = "0만";
    return out + " 원";
  }
  function stressStr(milli) {
    var s = (milli / 1000).toFixed(3);
    while (s.length > 4 && s.charAt(s.length - 1) === "0") s = s.slice(0, -1);
    return s;
  }
  function rateStr(milli) {
    var s = (milli / 1000).toFixed(3);
    while (s.length > 4 && s.charAt(s.length - 1) === "0") s = s.slice(0, -1);
    return s;
  }
  function baseStressStr(region) { return region === "local" ? "1.50" : "3.00"; }
  function baseRatioStr(region) { return region === "local" ? "50" : "100"; }
  function typeRatioDesc(st) {
    var pct = typeRatioPct(st.region, st.rateType, st.fixedYears, st.term);
    if (st.rateType === "var") return "변동형 100%";
    if (st.fixedYears < 5) return "고정 5년 미만 100%";
    if (pct === 0) return TYPE_LABEL[st.rateType] + " 0% (70% 이상)";
    return TYPE_LABEL[st.rateType] + " " + pct + "%";
  }

  /* ---------------------------------------------------------------- 상태 읽기 */
  function pressedAttr(name) {
    var el = document.querySelector('.seg[data-seg="' + name + '"] [aria-pressed="true"]');
    return el ? el.getAttribute("data-" + name) : null;
  }
  function setSeg(name, value) {
    document.querySelectorAll('.seg[data-seg="' + name + '"] button').forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-" + name) === String(value) ? "true" : "false");
    });
  }
  function parseNum(v) {
    if (v === null || v === undefined || v === "") return "";
    return String(v).replace(/,/g, "").trim();
  }
  function readCredits() {
    var rows = [];
    document.querySelectorAll("#credit-list .debt[data-credit]").forEach(function (row) {
      var f = function (k) { var el = row.querySelector('[data-f="' + k + '"]'); return el ? el.value : ""; };
      rows.push({ bal: parseNum(f("bal")), rate: parseNum(f("rate")), term: parseNum(f("term")),
                  tier: f("tier"), monthly: parseNum(f("monthly")) });
    });
    return rows;
  }
  function readOthers() {
    var rows = [];
    document.querySelectorAll("#other-list .debt[data-other]").forEach(function (row) {
      var f = function (k) { var el = row.querySelector('[data-f="' + k + '"]'); return el ? el.value : ""; };
      rows.push({ name: f("name"), bal: parseNum(f("bal")), rate: parseNum(f("rate")),
                  method: f("method"), term: parseNum(f("term")) });
    });
    return rows;
  }
  function readState() {
    var type = pressedAttr("type");
    return {
      selfIncome: parseNum(val("#in-self-income")),
      spouseOn: checked("#chk-spouse"),
      spouseIncome: parseNum(val("#in-spouse-income")),
      bank: pressedAttr("bank") === "1" ? 1 : 0,
      region: pressedAttr("region") === "local" ? "local" : "metro",
      rate: parseNum(val("#in-rate")),
      term: parseInt(parseNum(val("#in-term")), 10) || 30,
      method: pressedAttr("method") === "equal" ? "equal" : "annuity",
      rateType: (type === "mixed" || type === "cycle") ? type : "var",
      fixedYears: parseInt(parseNum(val("#in-fixed")), 10) || 10,
      credits: readCredits(),
      others: readOthers()
    };
  }

  /* ---------------------------------------------------------------- 결과 렌더 */
  var lastSummary = "";

  function kvRow(k, sub, v, opts) {
    opts = opts || {};
    return '<div class="kv__row' + (opts.cls ? " " + opts.cls : "") + '">' +
      '<span class="kv__k">' + k + (sub ? "<small>" + sub + "</small>" : "") + "</span>" +
      '<span class="kv__v' + (opts.plus ? " is-plus" : "") + '">' + v + "</span></div>";
  }

  function fixedHintText(st) {
    var share = st.fixedYears / st.term * 100;
    var rp = typeRatioPct(st.region, "mixed", st.fixedYears, st.term);
    var rc = typeRatioPct(st.region, "cycle", st.fixedYears, st.term);
    var band;
    if (st.fixedYears < 5) band = "5년 미만 → 변동형과 같이 100%";
    else if (share < 30) band = "30% 미만";
    else if (share < 50) band = "30~50%";
    else if (share < 70) band = "50~70%";
    else band = "70% 이상 → 0%";
    return "만기의 <b>" + share.toFixed(1) + "%</b> (" + band + ") → 혼합형 <b>" + rp + "%</b> · 주기형 <b>" + rc + "%</b> (" + REGION_SHORT[st.region] + " 기준)";
  }

  function outSubHTML(st, r) {
    if (r.incomeWon <= 0) return "연소득을 입력하면 최대 주택담보대출 한도가 계산됩니다.";
    if (r.annualCap <= r.existingAnnual) {
      return "기존 부채 연간 원리금 <b>" + won(r.existingAnnual) + "</b>이 DSR 한도 <b>" + won(r.annualCap) + "</b>을 이미 넘습니다 (한도 0원).";
    }
    return "연소득 <b>" + fmtMan(r.incomeMan) + "</b> · " + REGION_LABEL[st.region] + " " + TYPE_LABEL[st.rateType] +
      " <b>+" + stressStr(r.stressMilli) + "%p</b> → DSR 산정금리 <b>" + rateStr(r.dsrRateMilli) + "%</b> · " +
      st.term + "년 " + METHOD_LABEL[st.method];
  }

  function warnHTML(st, r) {
    var items = [];
    if (r.incomeWon <= 0) {
      items.push("연소득이 0원이면 한도를 계산할 수 없습니다. <b>본인 연소득</b>을 입력하세요.");
    } else if (r.annualCap <= r.existingAnnual) {
      items.push("기존 부채의 연간 원리금 <b>" + won(r.existingAnnual) + "</b>이 DSR 한도 <b>" + won(r.annualCap) +
        "</b>을 넘어 신규 주담대 한도가 0원입니다. 기존 부채를 줄이거나 금융권·지역·금리유형 조건을 조정해 보세요.");
    }
    if (r.maxLoan > 0 && r.lowDebt) {
      items.push("총대출(기존 + 신규 주담대)이 <b>1억 원 이하</b>입니다. DSR 규제는 총대출액 1억 원 초과 차주에게 적용되므로, 이 한도는 DSR만 본 참고값이고 실제로는 LTV·은행 심사에 따라 달라질 수 있습니다.");
    }
    if (r.creditStressOn) {
      items.push("총 신용대출 잔액이 <b>" + fmtManKorean(r.totalCreditBal) + "</b>(1억 원 초과)이라 기존 신용대출 연간 원리금에 <b>신용대출 스트레스 금리</b>가 반영되었습니다. 신용대출별 금리형태에 따라 +1.50%p(변동·만기일시)·+0.90%p(3~5년 고정)·0%p(5년 이상 고정)가 붙습니다.");
    }
    if (st.rateType !== "var" && st.fixedYears < 5) {
      items.push("고정기간(주기)이 <b>5년 미만</b>이라 변동형과 같이 대출유형별 적용비율 <b>100%</b>가 적용되었습니다.");
    }
    if (st.rateType !== "var" && st.fixedYears >= 5 && r.stressMilli === 0) {
      items.push("고정기간(주기)이 만기의 <b>70% 이상</b>이라 스트레스 금리가 적용되지 않습니다(가산 0%p).");
    }
    if (!items.length) return "";
    return "<b>확인하세요</b><ul><li>" + items.join("</li><li>") + "</li></ul>";
  }

  function renderGauge(st, r) {
    var scale = 60;
    var cur = Math.max(0, Math.min(100, r.currentDSR / scale * 100));
    var aft = Math.max(0, Math.min(100, r.afterDSR / scale * 100));
    var fillCur = $("#g-fill-cur"), fillNew = $("#g-fill-new"), gauge = $("#gauge");
    if (fillCur) fillCur.style.width = cur + "%";
    if (fillNew) {
      fillNew.style.left = cur + "%";
      fillNew.style.width = Math.max(0, aft - cur) + "%";
    }
    var over = r.incomeWon > 0 && r.currentDSR > r.limitRatio + 1e-9;
    if (gauge) gauge.classList.toggle("is-over", over);
    document.querySelectorAll("#gauge .gauge__mark").forEach(function (m) {
      m.classList.toggle("is-active", Number(m.getAttribute("data-ratio")) === r.limitRatio);
    });
    setText("#g-now", "현재 DSR " + r.currentDSR.toFixed(2) + "% (기존 부채)");
    setText("#g-after", "추가 후 DSR " + r.afterDSR.toFixed(2) + "% · 기준 " + r.limitRatio + "% (" + (st.bank ? "2금융권" : "1금융권") + ")");
  }

  function renderCompare(st, r) {
    var rows = r.compare.map(function (c) {
      var rgLabel = c.region === "metro" ? "수도권·규제지역" : "지방";
      var tag = c.isNow ? ' <span class="cmp-now">현재</span>' : "";
      var diff = c.diff === 0 ? "—" : (c.diff > 0 ? "+" : "") + fmtKorean(c.diff);
      return '<tr' + (c.isNow ? ' class="is-now"' : "") + ">" +
        "<td>" + rgLabel + tag + "</td>" +
        "<td>" + TYPE_LABEL[c.type] + "</td>" +
        '<td class="num col-ratio">' + c.ratioPct + "%</td>" +
        '<td class="num">' + (c.stressMilli === 0 ? "0%p" : "+" + stressStr(c.stressMilli) + "%p") + "</td>" +
        '<td class="num">' + rateStr(Math.round(c.dsrRatePct * 1000)) + "%</td>" +
        '<td class="num">' + fmtKorean(c.maxLoan) + "</td>" +
        '<td class="num col-diff">' + diff + "</td>" +
        "</tr>";
    });
    setHTML("#cmp-body", rows.join(""));
    var share = (st.fixedYears / st.term * 100).toFixed(1);
    setText("#cmp-sub", "연소득·약정금리·만기·상환방식·기존 부채는 그대로 두고 지역과 금리유형만 바꾼 한도");
    setText("#cmp-note", "※ 혼합형·주기형은 입력하신 " + st.fixedYears + "년(만기의 " + share + "%)을 기준으로 계산했습니다. 고정기간(주기)이 5년 미만이면 변동형과 같이 100%, 만기의 70% 이상이면 0%가 적용됩니다. 지방은 2026.12.31.까지 2단계(1.50% × 50%) 기준이고, 2027.1.1.~6.30. 연장은 예고 단계입니다. ‘현재 대비’는 지금 선택한 조건의 한도와의 차이입니다.");
  }

  function renderIncome(st, r) {
    var rows = r.incomeRows.map(function (x) {
      var tag = x.isNow ? ' <span class="cmp-now">현재</span>' : "";
      return '<tr' + (x.isNow ? ' class="is-now"' : "") + ">" +
        "<td>" + fmtMan(x.income) + tag + "</td>" +
        '<td class="num col-cap">' + won(x.annualCap) + "</td>" +
        '<td class="num">' + fmtKorean(x.maxLoan) + "</td>" +
        '<td class="num">' + won(x.monthlyActual) + "</td>" +
        '<td class="num col-rate">' + rateStr(r.dsrRateMilli) + "%</td>" +
        "</tr>";
    });
    setHTML("#inc-body", rows.join(""));
    setText("#inc-note", "※ 현재 설정(지역·금리유형·약정금리·만기·상환방식)과 기존 부채를 그대로 두고 연소득만 바꿔 본 값입니다. 기존 부채의 연간 원리금은 연소득과 무관하게 그대로 차감합니다. 총대출(기존 + 신규)이 1억 원 이하이면 DSR 규제 대상이 아닐 수 있습니다.");
  }

  function buildSummary(st, r) {
    var lines = [];
    lines.push("[2026 스트레스 DSR 3단계 · 주택담보대출 한도 계산 — 퀵툴즈]");
    lines.push("연소득: " + fmtMan(r.incomeMan) + (st.spouseOn ? " (본인 " + fmtMan(st.selfIncome) + " + 배우자 " + fmtMan(st.spouseIncome) + ")" : " (본인)"));
    lines.push("금융권·지역: " + (st.bank ? "2금융권(DSR 50%)" : "1금융권(DSR 40%)") + " · " + REGION_LABEL[st.region]);
    lines.push("신규 주담대: 약정 " + rateStr(Math.round(r.contractRate * 1000)) + "% · " + st.term + "년 · " +
      METHOD_LABEL[st.method] + " · " + TYPE_LABEL[st.rateType] + (st.rateType !== "var" ? "(" + st.fixedYears + "년)" : ""));
    lines.push("최종 스트레스 가산금리: +" + stressStr(r.stressMilli) + "%p → DSR 산정금리 " + rateStr(r.dsrRateMilli) + "%");
    lines.push("기존 부채 연간 원리금: " + won(r.existingAnnual) + " (신용대출 " + won(r.creditAnnual) + " + 기타 " + won(r.otherAnnual) + ")");
    lines.push("DSR " + r.limitRatio + "% 한도: 연 " + won(r.annualCap) + " · 신규 주담대 상환 여력 연 " + won(r.remainingAnnual));
    lines.push("최대 주택담보대출 한도: " + won(r.maxLoan) + " (" + fmtKorean(r.maxLoan) + ")");
    lines.push("예상 월 상환액(약정금리 기준): " + won(r.monthlyActual) + (st.method === "equal" ? " (1개월차, 이후 매월 감소)" : "") + " · 연 " + won(r.annualActual));
    lines.push("현재 DSR: " + r.currentDSR.toFixed(2) + "% → 추가 후 DSR: " + r.afterDSR.toFixed(2) + "% (약정금리만 반영 시 " + r.unstressedDSR.toFixed(2) + "%)");
    lines.push("※ 스트레스 금리는 한도 산정에만 적용되고 실제 이자에는 붙지 않습니다. 참고용 추정치이며 실제 한도는 LTV·은행 심사에 따라 달라집니다. https://quicktool.kr/34-dsr-limit-calc/");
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
    lastSummary = buildSummary(st, r);
    window.__DSR.lastSummary = lastSummary;

    /* 고정기간 안내 */
    setHTML("#fixed-hint", fixedHintText(st));

    /* 리드 */
    setText("#out-k", "2026 스트레스 DSR 3단계 · 최대 주택담보대출 한도");
    setHTML("#out-big", wonNum(r.maxLoan) + "<small>원</small>");
    setHTML("#out-sub", outSubHTML(st, r));

    /* 카드 1 — 스트레스 가산금리 */
    setCardValue("#card-stress-v", "+" + stressStr(r.stressMilli) + "<small>%p</small>", r.stressMilli > 0 ? "" : "is-muted");
    setText("#card-stress-sub", "기본 " + baseStressStr(st.region) + "% × 기본 적용 " + baseRatioStr(st.region) + "% × " + typeRatioDesc(st));
    setText("#card-stress-tag", "DSR 산정금리 " + rateStr(r.dsrRateMilli) + "% (약정 " + rateStr(Math.round(r.contractRate * 1000)) + "% + " + stressStr(r.stressMilli) + "%p)");

    /* 카드 2 — 예상 월 상환액(약정금리 기준) */
    setCardValue("#card-monthly-v", wonNum(r.monthlyActual) + "<small>원</small>", r.maxLoan > 0 ? "" : "is-muted");
    setText("#card-monthly-sub", st.term + "년 " + METHOD_LABEL[st.method] + (st.method === "equal" ? " · 1개월차(이후 매월 감소)" : "") + " · 약정 " + rateStr(Math.round(r.contractRate * 1000)) + "% 기준 실제 부담");
    setText("#card-monthly-tag", "연 " + won(r.annualActual) + " · 스트레스 금리는 실제 이자에 미부과");

    /* 카드 3 — DSR */
    setCardValue("#card-dsr-v", r.afterDSR.toFixed(2) + "<small>%</small>", r.afterDSR > r.limitRatio + 1e-9 ? "is-plus" : "");
    setText("#card-dsr-k", "추가 후 DSR (최대 한도 실행 시)");
    setText("#card-dsr-sub", "현재 " + r.currentDSR.toFixed(2) + "% (기존 부채만) → 추가 후 " + r.afterDSR.toFixed(2) + "% · 한도 " + r.limitRatio + "% (" + (st.bank ? "2금융권" : "1금융권") + ")");
    setText("#card-dsr-tag", "약정금리만 반영 시 " + r.unstressedDSR.toFixed(2) + "% (참고)");

    /* 경고 */
    var wh = warnHTML(st, r);
    var wbox = $("#out-warn");
    wbox.hidden = !wh;
    wbox.innerHTML = wh;

    /* KV */
    var incomeSub = st.spouseOn
      ? "본인 " + fmtMan(st.selfIncome) + " + 배우자 " + fmtMan(st.spouseIncome)
      : "본인 단독 (배우자 합산 안 함)";
    var creditStressV, creditStressSub;
    if (r.creditStressOn) {
      creditStressV = "+1.50%p 이하";
      creditStressSub = "총 잔액 " + fmtManKorean(r.totalCreditBal) + " > 1억 · 신용대출별 유형 반영";
    } else {
      creditStressV = "미적용";
      creditStressSub = "총 신용대출 잔액 " + fmtManKorean(r.totalCreditBal) + " ≤ 1억 원";
    }
    var kv = [];
    kv.push(kvRow("연소득 합계", incomeSub, fmtMan(r.incomeMan)));
    kv.push(kvRow("DSR 규제비율", (st.bank ? "2금융권" : "1금융권") + " · 연간 원리금 상한 " + won(r.annualCap) + " (월 " + won(Math.round(r.annualCap / 12)) + ")", r.limitRatio + "%"));
    kv.push(kvRow("기존 부채 연간 원리금", "신용대출 " + won(r.creditAnnual) + " + 기타 " + won(r.otherAnnual), won(r.existingAnnual)));
    kv.push(kvRow("신규 주담대 연간 상환 여력", "월 " + won(r.monthlyDsrCap) + " · 한도 − 기존 부채", won(r.remainingAnnual)));
    kv.push(kvRow("최종 스트레스 가산금리", "기본 " + baseStressStr(st.region) + "% × 기본 적용 " + baseRatioStr(st.region) + "% × " + typeRatioDesc(st), "+" + stressStr(r.stressMilli) + "%p", { plus: r.stressMilli > 0 }));
    kv.push(kvRow("DSR 산정금리", "약정 " + rateStr(Math.round(r.contractRate * 1000)) + "% + " + stressStr(r.stressMilli) + "%p · 한도 산정에만 적용", rateStr(r.dsrRateMilli) + "%"));
    kv.push(kvRow("기존 신용대출 스트레스", creditStressSub, creditStressV, { plus: r.creditStressOn }));
    kv.push(kvRow("최대 주택담보대출 한도", st.term + "년 " + METHOD_LABEL[st.method] + " · 만 원 미만 내림", won(r.maxLoan), { cls: "kv__row--sum" }));
    kv.push(kvRow("현재 DSR", "기존 부채만", r.currentDSR.toFixed(2) + "%"));
    kv.push(kvRow("추가 후 DSR", "최대 한도 실행 시 (스트레스 금리 반영)", r.afterDSR.toFixed(2) + "%", { cls: "kv__row--total" }));
    kv.push(kvRow("약정금리만 반영한 DSR", "스트레스 금리 미적용 · 실제 부담 기준 (참고)", r.unstressedDSR.toFixed(2) + "%"));
    setHTML("#out-kv", kv.join(""));

    renderGauge(st, r);
    renderCompare(st, r);
    renderIncome(st, r);

    var btn = $("#btn-copy");
    if (btn && btn.dataset.busy !== "1") btn.textContent = "결과 요약 복사";
  }

  /* ---------------------------------------------------------------- 동적 행 */
  var creditSeq = 0, otherSeq = 0;

  function renumber() {
    document.querySelectorAll("#credit-list .debt[data-credit]").forEach(function (row, i) {
      var t = row.querySelector(".debt__title");
      if (t) t.textContent = "신용대출 " + (i + 1);
      var x = row.querySelector(".debt__x");
      if (x) x.setAttribute("aria-label", "신용대출 " + (i + 1) + " 삭제");
    });
    document.querySelectorAll("#other-list .debt[data-other]").forEach(function (row, i) {
      var t = row.querySelector(".debt__title");
      if (t) t.textContent = "기타 부채 " + (i + 1);
      var x = row.querySelector(".debt__x");
      if (x) x.setAttribute("aria-label", "기타 부채 " + (i + 1) + " 삭제");
    });
    var ce = $("#credit-empty"), oe = $("#other-empty");
    if (ce) ce.hidden = document.querySelectorAll("#credit-list .debt").length > 0;
    if (oe) oe.hidden = document.querySelectorAll("#other-list .debt").length > 0;
  }

  function addCreditRow(c) {
    c = c || {};
    creditSeq++;
    var id = "cr" + creditSeq;
    var wrap = document.createElement("div");
    wrap.className = "debt";
    wrap.setAttribute("data-credit", "1");
    wrap.innerHTML =
      '<div class="debt__top"><span class="debt__title">신용대출</span>' +
      '<button type="button" class="debt__x" data-del="credit">삭제</button></div>' +
      '<div class="debt__grid debt__grid--3">' +
        '<div><label class="dlabel" for="' + id + 'bal">잔액 <span>만 원</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'bal" data-f="bal" type="text" inputmode="decimal" value="' + esc(c.bal != null ? c.bal : 5000) + '"></div>' +
        '<div><label class="dlabel" for="' + id + 'rate">금리 <span>연 %</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'rate" data-f="rate" type="text" inputmode="decimal" value="' + esc(c.rate != null ? c.rate : 6) + '"></div>' +
        '<div><label class="dlabel" for="' + id + 'term">만기 <span>년 · 공란 5년</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'term" data-f="term" type="text" inputmode="numeric" value="' + esc(c.term != null ? c.term : 5) + '"></div>' +
      "</div>" +
      '<div class="debt__grid debt__grid--2" style="margin-top:9px">' +
        '<div><label class="dlabel" for="' + id + 'tier">금리형태 <span>스트레스 가산</span></label>' +
        '<select class="sel" id="' + id + 'tier" data-f="tier">' +
          '<option value="var">변동·만기일시 (+1.50%p)</option>' +
          '<option value="mid">3~5년 고정 (+0.90%p)</option>' +
          '<option value="long">5년 이상 고정 (0%p)</option>' +
        "</select></div>" +
        '<div><label class="dlabel" for="' + id + 'monthly">월 상환액 직접 입력 <span>선택</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'monthly" data-f="monthly" type="text" inputmode="decimal" placeholder="비우면 자동" value="' + (c.monthly ? esc(c.monthly) : "") + '"></div>' +
      "</div>";
    document.getElementById("credit-list").appendChild(wrap);
    var sel = wrap.querySelector('[data-f="tier"]');
    if (sel && c.tier) sel.value = c.tier;
    renumber();
  }

  function addOtherRow(o) {
    o = o || {};
    otherSeq++;
    var id = "ot" + otherSeq;
    var wrap = document.createElement("div");
    wrap.className = "debt";
    wrap.setAttribute("data-other", "1");
    wrap.innerHTML =
      '<div class="debt__top"><span class="debt__title">기타 부채</span>' +
      '<button type="button" class="debt__x" data-del="other">삭제</button></div>' +
      '<div class="debt__grid debt__grid--2">' +
        '<div class="span2"><label class="dlabel" for="' + id + 'name">이름 <span>예: 주담대 · 전세자금 · 자동차 할부 · 학자금</span></label>' +
        '<input class="ipt" id="' + id + 'name" data-f="name" type="text" maxlength="30" placeholder="주담대·전세자금·자동차 할부·학자금" value="' + esc(o.name || "") + '"></div>' +
        '<div><label class="dlabel" for="' + id + 'bal">잔액 <span>만 원</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'bal" data-f="bal" type="text" inputmode="decimal" value="' + esc(o.bal != null ? o.bal : 3000) + '"></div>' +
        '<div><label class="dlabel" for="' + id + 'rate">금리 <span>연 %</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'rate" data-f="rate" type="text" inputmode="decimal" value="' + esc(o.rate != null ? o.rate : 4.5) + '"></div>' +
        '<div><label class="dlabel" for="' + id + 'method">상환방식 <span>DSR 반영</span></label>' +
        '<select class="sel" id="' + id + 'method" data-f="method">' +
          '<option value="annuity">원리금균등</option>' +
          '<option value="equal">원금균등</option>' +
          '<option value="bullet">만기일시 (이자만)</option>' +
        "</select></div>" +
        '<div><label class="dlabel" for="' + id + 'term">만기 <span>년</span></label>' +
        '<input class="ipt ipt--num" id="' + id + 'term" data-f="term" type="text" inputmode="numeric" value="' + esc(o.term != null ? o.term : 10) + '"></div>' +
      "</div>";
    document.getElementById("other-list").appendChild(wrap);
    var sel = wrap.querySelector('[data-f="method"]');
    if (sel && o.method) sel.value = o.method;
    renumber();
  }

  function clearRows() {
    var cl = document.getElementById("credit-list"), ol = document.getElementById("other-list");
    if (cl) cl.innerHTML = "";
    if (ol) ol.innerHTML = "";
    renumber();
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function clearPreset() {
    document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
  }
  function applyPreset(key) {
    var p = LV.PRESETS[key];
    if (!p) return;
    $("#in-self-income").value = p.selfIncome;
    $("#chk-spouse").checked = !!p.spouseOn;
    $("#in-spouse-income").value = p.spouseIncome;
    setSeg("bank", p.bank);
    setSeg("region", p.region);
    $("#in-rate").value = p.rate;
    $("#in-term").value = String(p.term);
    setSeg("method", p.method);
    setSeg("type", p.rateType);
    $("#in-fixed").value = p.fixedYears;
    clearRows();
    (p.credits || []).forEach(addCreditRow);
    (p.others || []).forEach(addOtherRow);
    updateSpouseVisibility();
    document.querySelectorAll(".chips--presets .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === key ? "true" : "false");
    });
    renumber();
    render();
  }
  function updateSpouseVisibility() {
    var box = $("#spouse-fld");
    if (box) box.hidden = !checked("#chk-spouse");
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
      } else fallbackCopy(text, done);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    /* 세그먼트 버튼 */
    document.querySelectorAll(".seg[data-seg]").forEach(function (seg) {
      var name = seg.getAttribute("data-seg");
      seg.querySelectorAll("button").forEach(function (b) {
        b.addEventListener("click", function () {
          setSeg(name, b.getAttribute("data-" + name));
          clearPreset();
          render();
        });
      });
    });

    /* 입력·체크박스 */
    ["#in-self-income", "#in-rate", "#in-fixed", "#in-spouse-income", "#in-term", "#chk-spouse"].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      var ev = (el.tagName === "SELECT" || el.type === "checkbox") ? "change" : "input";
      el.addEventListener(ev, function () {
        if (sel === "#chk-spouse") updateSpouseVisibility();
        clearPreset();
        render();
      });
    });

    /* 동적 행 입력(위임) */
    var calcEl = $("#calc");
    calcEl.addEventListener("input", function (e) {
      if (e.target.closest(".debt")) { clearPreset(); render(); }
    });
    calcEl.addEventListener("change", function (e) {
      if (e.target.closest(".debt")) { clearPreset(); render(); }
    });
    calcEl.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) {
        var row = del.closest(".debt");
        if (row) row.parentNode.removeChild(row);
        renumber();
        clearPreset();
        render();
        return;
      }
      if (e.target.closest("#btn-add-credit")) {
        addCreditRow();
        clearPreset();
        render();
        var rows = document.querySelectorAll("#credit-list .debt");
        var last = rows[rows.length - 1];
        if (last) { var inp = last.querySelector("input"); if (inp) inp.focus(); }
        return;
      }
      if (e.target.closest("#btn-add-other")) {
        addOtherRow();
        clearPreset();
        render();
        var orows = document.querySelectorAll("#other-list .debt");
        var olast = orows[orows.length - 1];
        if (olast) { var oinp = olast.querySelector("input"); if (oinp) oinp.focus(); }
      }
    });

    /* 프리셋 */
    document.querySelectorAll(".chips--presets .chip").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });

    bindCopy();
    applyPreset("p1");
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__DSR = {
    CONSTANTS: LV.CONSTANTS,
    PRESETS: LV.PRESETS,
    stressMilli: stressMilli,
    typeRatioPct: typeRatioPct,
    compute: LV.compute,
    lastSummary: ""
  };
})();
