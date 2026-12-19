/* 2026 종합소득세 계산기 & 환급·추가납부 시뮬레이터 — 100% 브라우저 로컬 계산
   근거 (2026-12-19 확인)
     · 소득세법 제55조 제1항: 종합소득세 기본세율 8단계 6~45% + 누진공제
     · 소득세법 제47조: 근로소득공제
     · 소득세법 제50조: 기본공제 1명당 150만 원
     · 소득세법 제51조의3: 연금보험료공제(국민연금 본인 부담 전액)
     · 조세특례제한법 제86조의3: 노란우산공제 소득공제 한도
         사업소득금액 4천만 원 이하 600만 / 4천만~6천만 500만 / 6천만~1억 400만 / 1억 초과 200만
     · 소득세법 제59조의4 제9항: 표준세액공제 7만 원(근로소득 없는 종합소득자),
         성실사업자 12만 원, 근로소득자 13만 원
     · 조세특례제한법 제104조의8·시행령 제104조의5(2026.2.27 개정):
         종합소득세 확정신고 전자신고 세액공제 1만 원 (양도소득세 예정신고 2만 원)
     · 지방세법 제92조: 개인지방소득세 = 소득세 결정세액의 10%
     · 국세청고시 제2026-14호(2025년 귀속 경비율, 2026.3.30 시행): 단순경비율·기준경비율
         인적용역(940***)은 수입 4,000만 원 초과분에 초과율 적용
     · 사업소득 원천징수: 소득세 3% + 지방소득세 0.3% = 3.3%
   금액은 모두 원 단위 정수이며 원 미만은 버린다. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var CIT = {};

  /* ---------------------------------------------------------------- 기준값 */
  CIT.BRACKETS = [
    { upper: 14000000, rate: 6, deduction: 0 },
    { upper: 50000000, rate: 15, deduction: 1260000 },
    { upper: 88000000, rate: 24, deduction: 5760000 },
    { upper: 150000000, rate: 35, deduction: 15440000 },
    { upper: 300000000, rate: 38, deduction: 19940000 },
    { upper: 500000000, rate: 40, deduction: 25940000 },
    { upper: 1000000000, rate: 42, deduction: 35940000 },
    { upper: null, rate: 45, deduction: 65940000 }
  ];
  CIT.BASIC_PER_PERSON = 1500000;
  CIT.EFILE_CREDIT = 10000;
  CIT.PERSONAL_CUTOFF = 40000000;
  CIT.MAX_AMOUNT = 1000000000000;
  CIT.MAX_DEPENDENTS = 20;
  CIT.STANDARD_OPTIONS = [0, 70000, 120000, 130000];
  CIT.WITHHOLD_RATE = 33; /* 3.3% (1000분율) */

  /* key, 이름, 업종코드, 단순경비율(‰), 4천만 초과분 초과율(‰, 0이면 없음), 기준경비율(‰, 참고) */
  CIT.PRESETS = [
    { key: "dev", name: "IT 개발 · 컴퓨터프로그래머", code: "940909", base: 641, excess: 497, ref: 174 },
    { key: "sw", name: "소프트웨어 프리랜서", code: "940926", base: 644, excess: 502, ref: 209 },
    { key: "creator", name: "유튜브 · 블로그 · 1인 미디어 콘텐츠 창작자", code: "940306", base: 641, excess: 497, ref: 121 },
    { key: "visual", name: "시각디자인", code: "749910", base: 788, excess: 0, ref: 191 },
    { key: "product", name: "제품디자인", code: "749915", base: 820, excess: 0, ref: 210 },
    { key: "interior", name: "인테리어디자인", code: "749914", base: 815, excess: 0, ref: 219 },
    { key: "fashion", name: "패션 및 기타 전문디자인", code: "749916", base: 805, excess: 0, ref: 198 },
    { key: "delivery", name: "배달 · 퀵서비스 (퀵서비스배달원)", code: "940918", base: 794, excess: 712, ref: 198 },
    { key: "daeri", name: "대리운전기사", code: "940913", base: 737, excess: 632, ref: 322 },
    { key: "writer", name: "작가", code: "940100", base: 587, excess: 422, ref: 72 },
    { key: "trans", name: "번역 · 통역", code: "749902", base: 775, excess: 0, ref: 263 },
    { key: "ecom", name: "전자상거래 소매", code: "525101", base: 860, excess: 0, ref: 114 }
  ];
  var PRESET_MAP = {};
  CIT.PRESETS.forEach(function (p) { PRESET_MAP[p.key] = p; });

  function nn(v) {
    if (typeof v === "number") return (!isFinite(v) || v < 0) ? 0 : Math.floor(v);
    if (v === null || v === undefined || v === "") return 0;
    var n = Math.floor(Number(String(v).replace(/[^0-9]/g, "")));
    return (!isFinite(n) || n < 0) ? 0 : n;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /* ---------------------------------------------------------------- 세율 */
  CIT.progressive = function (taxBase) {
    var b = Math.max(0, Math.floor(Number(taxBase) || 0));
    for (var i = 0; i < CIT.BRACKETS.length; i++) {
      var br = CIT.BRACKETS[i];
      if (br.upper === null || b <= br.upper) {
        var tax = Math.floor(b * br.rate / 100) - br.deduction;
        return tax > 0 ? tax : 0;
      }
    }
    return 0;
  };

  CIT.bracketOf = function (taxBase) {
    var b = Math.max(0, Math.floor(Number(taxBase) || 0));
    for (var i = 0; i < CIT.BRACKETS.length; i++) {
      var br = CIT.BRACKETS[i];
      if (br.upper === null || b <= br.upper) {
        return { index: i, upper: br.upper, rate: br.rate, deduction: br.deduction };
      }
    }
    return { index: 0, upper: CIT.BRACKETS[0].upper, rate: 6, deduction: 0 };
  };

  /* 근로소득공제 — 소득세법 제47조 */
  CIT.laborDeduction = function (gross) {
    var g = Math.max(0, Math.floor(Number(gross) || 0));
    var d;
    if (g <= 5000000) d = Math.floor(g * 70 / 100);
    else if (g <= 15000000) d = 3500000 + Math.floor((g - 5000000) * 40 / 100);
    else if (g <= 45000000) d = 7500000 + Math.floor((g - 15000000) * 15 / 100);
    else if (g <= 100000000) d = 12000000 + Math.floor((g - 45000000) * 5 / 100);
    else d = 14750000 + Math.floor((g - 100000000) * 2 / 100);
    return Math.min(d, 20000000);
  };

  /* 노란우산공제 소득공제 한도 — 조세특례제한법 제86조의3 */
  CIT.yellowLimit = function (businessIncome) {
    var b = Math.max(0, Math.floor(Number(businessIncome) || 0));
    if (b <= 40000000) return 6000000;
    if (b <= 60000000) return 5000000;
    if (b <= 100000000) return 4000000;
    return 2000000;
  };

  CIT.expenseOf = function (p, revenue) {
    var method = p.method || "simple";
    var rev = Math.max(0, revenue);
    var exp;
    if (method === "direct_amount") {
      exp = Math.min(rev, nn(p.directExpense));
    } else if (method === "direct_rate") {
      var rate = clamp(nn(p.directRate), 0, 1000);
      exp = Math.floor(rev * rate / 1000);
    } else {
      var preset = PRESET_MAP[p.preset || "dev"] || PRESET_MAP.dev;
      if (preset.excess > 0) {
        var basePart = Math.min(rev, CIT.PERSONAL_CUTOFF);
        var excessPart = Math.max(0, rev - CIT.PERSONAL_CUTOFF);
        exp = Math.floor(basePart * preset.base / 1000) + Math.floor(excessPart * preset.excess / 1000);
      } else {
        exp = Math.floor(rev * preset.base / 1000);
      }
    }
    return Math.min(exp, rev);
  };

  function taxLayer(income, dependents, pension, yellowDed, otherDed,
                    standard, efile, otherCredit) {
    income = Math.max(0, Math.floor(Number(income) || 0));
    var basic = CIT.BASIC_PER_PERSON * (1 + dependents);
    var pen = Math.min(Math.max(0, pension), income);
    var yd = Math.min(Math.max(0, yellowDed), income);
    var od = Math.max(0, otherDed);
    var dedRaw = basic + pen + yd + od;
    var ded = Math.min(dedRaw, income);
    var taxBase = Math.max(0, income - ded);
    var taxBefore = CIT.progressive(taxBase);
    var ef = efile ? CIT.EFILE_CREDIT : 0;
    var creditsRaw = standard + ef + Math.max(0, otherCredit);
    var creditsApplied = Math.min(creditsRaw, taxBefore);
    var determined = taxBefore - creditsApplied;
    var local = Math.floor(determined * 10 / 100);
    var total = determined + local;
    return {
      basicDeduction: basic,
      pensionDeduction: pen,
      yellowDeduction: yd,
      otherDeduction: od,
      totalDeduction: ded,
      taxBase: taxBase,
      bracket: CIT.bracketOf(taxBase),
      taxBefore: taxBefore,
      standardCredit: standard,
      efileCredit: ef,
      otherCredit: Math.max(0, otherCredit),
      totalCredits: creditsRaw,
      creditsApplied: creditsApplied,
      determinedTax: determined,
      localTax: local,
      totalTax: total
    };
  }

  /* ---------------------------------------------------------------- 계산 */
  CIT.compute = function (p) {
    p = p || {};
    var typ = p.type || "freelancer";
    if (typ !== "freelancer" && typ !== "business" && typ !== "sidejob") typ = "freelancer";
    var revenue = clamp(nn(p.revenue), 0, CIT.MAX_AMOUNT);
    var gross = typ === "sidejob" ? clamp(nn(p.grossSalary), 0, CIT.MAX_AMOUNT) : 0;
    var dependents = clamp(nn(p.dependents), 0, CIT.MAX_DEPENDENTS);
    var pension = clamp(nn(p.pension), 0, CIT.MAX_AMOUNT);
    var yellowIn = clamp(nn(p.yellow), 0, CIT.MAX_AMOUNT);
    var otherDed = clamp(nn(p.otherDeduction), 0, CIT.MAX_AMOUNT);

    var standard;
    if (p.standardCredit === undefined || p.standardCredit === null) {
      standard = 70000;
    } else {
      standard = nn(p.standardCredit);
      if (CIT.STANDARD_OPTIONS.indexOf(standard) < 0) standard = 70000;
    }
    var efile = (p.efile === undefined || p.efile === null) ? true : !!p.efile;
    var otherCredit = clamp(nn(p.otherCredit), 0, CIT.MAX_AMOUNT);
    var useWithhold = (p.useWithholding === undefined || p.useWithholding === null)
      ? (typ === "freelancer") : !!p.useWithholding;
    var extraPrepaid = clamp(nn(p.extraPrepaid), 0, CIT.MAX_AMOUNT);

    var expense = CIT.expenseOf(p, revenue);
    var businessIncome = Math.max(0, revenue - expense);

    var laborDed = typ === "sidejob" ? CIT.laborDeduction(gross) : 0;
    var laborIncome = typ === "sidejob" ? Math.max(0, gross - laborDed) : 0;
    var totalIncome = laborIncome + businessIncome;

    var yLimit = CIT.yellowLimit(businessIncome);
    var yDed = Math.min(yellowIn, yLimit, businessIncome);

    var B = taxLayer(totalIncome, dependents, pension, yDed, otherDed,
      standard, efile, otherCredit);

    var A = null;
    if (typ === "sidejob") {
      A = taxLayer(laborIncome, dependents, pension, 0, otherDed,
        standard, efile, otherCredit);
    }

    var withheldIncome = useWithhold ? Math.floor(revenue * 3 / 100) : 0;
    var withheldLocal = useWithhold ? Math.floor(revenue * 3 / 1000) : 0;
    var withheldTotal = withheldIncome + withheldLocal;
    var prepaid = withheldTotal + extraPrepaid;

    var incremental, settlement;
    if (typ === "sidejob") {
      incremental = B.totalTax - A.totalTax;
      settlement = incremental - prepaid;
    } else {
      incremental = B.totalTax;
      settlement = B.totalTax - prepaid;
    }
    var effBp = totalIncome > 0 ? Math.floor(B.totalTax * 10000 / totalIncome) : 0;

    var out = {
      type: typ,
      revenue: revenue,
      grossSalary: gross,
      expense: expense,
      expenseRateBp: revenue > 0 ? Math.floor(expense * 10000 / revenue) : 0,
      businessIncome: businessIncome,
      laborDeduction: laborDed,
      laborIncome: laborIncome,
      totalIncome: totalIncome,
      yellowLimit: yLimit,
      yellowInput: yellowIn,
      basicDeduction: B.basicDeduction,
      pensionDeduction: B.pensionDeduction,
      yellowDeduction: B.yellowDeduction,
      otherDeduction: B.otherDeduction,
      totalDeduction: B.totalDeduction,
      taxBase: B.taxBase,
      bracketRate: B.bracket.rate,
      bracketDeduction: B.bracket.deduction,
      taxBefore: B.taxBefore,
      standardCredit: B.standardCredit,
      efileCredit: B.efileCredit,
      otherCredit: B.otherCredit,
      totalCredits: B.totalCredits,
      creditsApplied: B.creditsApplied,
      determinedTax: B.determinedTax,
      localTax: B.localTax,
      totalTax: B.totalTax,
      withheldIncome: withheldIncome,
      withheldLocal: withheldLocal,
      withheldTotal: withheldTotal,
      extraPrepaid: extraPrepaid,
      prepaidTotal: prepaid,
      incrementalTax: incremental,
      settlement: settlement,
      refund: Math.max(0, -settlement),
      additional: Math.max(0, settlement),
      effectiveBp: effBp,
      useWithholding: useWithhold,
      efile: efile,
      method: p.method || "simple",
      preset: p.preset || "dev",
      revenueForEff: totalIncome
    };
    if (A) {
      out.sideTaxBaseA = A.taxBase;
      out.sideBracketRateA = A.bracket.rate;
      out.sideBracketDeductionA = A.bracket.deduction;
      out.sideTaxBeforeA = A.taxBefore;
      out.sideDeterminedA = A.determinedTax;
      out.sideLocalA = A.localTax;
      out.sideTotalA = A.totalTax;
      out.sideEffectiveBpA = laborIncome > 0 ? Math.floor(A.totalTax * 10000 / laborIncome) : 0;
    } else {
      out.sideTaxBaseA = 0; out.sideBracketRateA = 0; out.sideBracketDeductionA = 0;
      out.sideTaxBeforeA = 0; out.sideDeterminedA = 0; out.sideLocalA = 0;
      out.sideTotalA = 0; out.sideEffectiveBpA = 0;
    }
    return out;
  };

  CIT.sideCompare = function (p) {
    var baseP = {};
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) baseP[k] = p[k];
    baseP.type = "sidejob";
    var cur = CIT.compute(baseP);
    var revNow = cur.revenue;
    var amounts = [0, 5000000, 10000000, 20000000, 30000000, 50000000];
    if (amounts.indexOf(revNow) < 0) amounts.push(revNow);
    amounts.sort(function (a, b) { return a - b; });
    var rows = [];
    for (var i = 0; i < amounts.length; i++) {
      var pp = {};
      for (var kk in baseP) if (Object.prototype.hasOwnProperty.call(baseP, kk)) pp[kk] = baseP[kk];
      pp.revenue = amounts[i];
      var r = CIT.compute(pp);
      rows.push({
        revenue: amounts[i],
        businessIncome: r.businessIncome,
        taxBase: r.taxBase,
        rate: r.bracketRate,
        incremental: r.incrementalTax,
        effectiveBp: r.effectiveBp,
        settlement: r.settlement,
        isCurrent: amounts[i] === revNow
      });
    }
    return { current: cur, rows: rows };
  };

  /* ================================================================ 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function won(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ko-KR");
  }
  function wonE(n) { return won(n) + "원"; }
  function manNum(v) {
    var x = Math.round((Number(v) || 0) / 100) / 100; /* 만 원 · 소수 둘째 자리 반올림 → 첫째 자리 표시 */
    var s = x.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return s.replace(/\.0$/, "");
  }
  function minusWonE(v) {
    var n = Math.round(Number(v) || 0);
    return n > 0 ? "−" + wonE(n) : "0원";
  }
  function num(v) {
    var n = Math.floor(Number(String(v == null ? "" : v).replace(/[^0-9]/g, "")));
    return isFinite(n) ? n : 0;
  }
  function comma(el) {
    var v = num(el.value);
    el.value = v ? won(v) : "";
  }
  function val(sel) {
    var el = $(sel);
    return el ? num(el.value) : 0;
  }
  function checked(sel) {
    var el = $(sel);
    return !!(el && el.checked);
  }
  function selVal(sel, dflt) {
    var el = $(sel);
    return el && el.value !== "" ? el.value : dflt;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function setText(sel, text) {
    var el = $(sel);
    if (el) el.textContent = text;
  }
  function setHTML(sel, html) {
    var el = $(sel);
    if (el) el.innerHTML = html;
  }
  function pct1(x10) { /* 0.1% 단위 정수 → 문자열 */
    return (x10 / 10) + "%";
  }
  function ratePct(rate) { return rate + "%"; }
  function rateLocal(rate) { return ((rate * 11) / 10).toFixed(1) + "%"; }
  function bpPct(bp) { return (bp / 100).toFixed(2) + "%"; }

  function rateDesc(p) {
    if (p.method === "direct_amount") return "직접 입력한 경비 금액";
    if (p.method === "direct_rate") return "경비율 직접 입력 " + pct1(clamp(nn(p.directRate), 0, 1000));
    var pre = PRESET_MAP[p.preset || "dev"] || PRESET_MAP.dev;
    if (pre.excess > 0) return pre.name + " · 단순경비율 " + pct1(pre.base) + " (4,000만 원 초과분 " + pct1(pre.excess) + ")";
    return pre.name + " · 단순경비율 " + pct1(pre.base);
  }

  function rateNoteText(presetKey, method, directRate) {
    if (method === "direct_amount") return "필요경비를 직접 입력한 금액으로 계산합니다. 실제 장부의 경비 합계를 넣으세요.";
    if (method === "direct_rate") return "수입금액 × 직접 입력 경비율 " + pct1(clamp(nn(directRate), 0, 1000)) + "로 계산합니다.";
    var pre = PRESET_MAP[presetKey];
    if (!pre) return "업종 프리셋을 고르면 단순경비율이 적용됩니다.";
    var s = pre.name + " (" + pre.code + ") · 단순경비율 " + pct1(pre.base);
    if (pre.excess > 0) s += " · 4,000만 원 초과분 " + pct1(pre.excess);
    s += " · 기준경비율 " + pct1(pre.ref) + "(참고)";
    return s;
  }

  function yellowNote(limit, input, applied) {
    return "사업소득금액 기준 한도 " + wonE(limit) + " · 납입 " + wonE(input) + " → 소득공제 " + wonE(applied);
  }

  /* ---------------------------------------------------------------- 입력 읽기 */
  function readA() {
    return {
      type: selVal("#a-type", "freelancer"),
      revenue: val("#a-revenue"),
      grossSalary: val("#a-salary"),
      preset: selVal("#a-preset", "dev"),
      method: selVal("#a-method", "simple"),
      directExpense: val("#a-direct-amount"),
      directRate: num(($("#a-direct-rate") || {}).value || 0),
      dependents: val("#a-dependents"),
      pension: val("#a-pension"),
      yellow: val("#a-yellow"),
      otherDeduction: val("#a-other-ded"),
      standardCredit: num(selVal("#a-standard", "70000")),
      efile: checked("#a-efile"),
      otherCredit: val("#a-other-credit"),
      useWithholding: checked("#a-withhold"),
      extraPrepaid: val("#a-extra-prepaid")
    };
  }

  function readB() {
    return {
      type: "sidejob",
      revenue: val("#b-revenue"),
      grossSalary: val("#b-salary"),
      preset: selVal("#b-preset", "dev"),
      method: selVal("#b-method", "simple"),
      directExpense: val("#b-direct-amount"),
      directRate: num(($("#b-direct-rate") || {}).value || 0),
      dependents: val("#b-dependents"),
      pension: val("#b-pension"),
      yellow: val("#b-yellow"),
      otherDeduction: val("#b-other-ded"),
      standardCredit: num(selVal("#b-standard", "130000")),
      efile: checked("#b-efile"),
      otherCredit: val("#b-other-credit"),
      useWithholding: checked("#b-withhold"),
      extraPrepaid: 0
    };
  }

  function syncFieldVisibility(prefix) {
    var typeEl = $("#" + prefix + "-type");
    if (typeEl) {
      var sw = $("#a-salary-wrap");
      if (sw) sw.hidden = typeEl.value !== "sidejob";
    }
    var method = selVal("#" + prefix + "-method", "simple");
    var amtWrap = $("#" + prefix + "-direct-amount-wrap");
    var rateWrap = $("#" + prefix + "-direct-rate-wrap");
    if (amtWrap) amtWrap.hidden = method !== "direct_amount";
    if (rateWrap) rateWrap.hidden = method !== "direct_rate";
    var note = $("#" + prefix + "-rate-note");
    if (note) note.textContent = rateNoteText(selVal("#" + prefix + "-preset", "dev"), method, ($("#" + prefix + "-direct-rate") || {}).value || 0);
  }

  /* ---------------------------------------------------------------- 렌더: ① 내 세금 */
  var lastA = null;

  function setResultBig(el, kind, amount) {
    if (!el) return;
    el.className = "out-big" + (kind === "refund" ? " is-refund" : (kind === "add" ? " is-add" : ""));
    el.innerHTML = won(amount) + "<small>원</small>";
  }

  function renderA() {
    var p = readA();
    var r = CIT.compute(p);
    lastA = r;

    syncFieldVisibility("a");
    var noteA = $("#a-yellow-note");
    if (noteA) noteA.textContent = yellowNote(r.yellowLimit, r.yellowInput, r.yellowDeduction);

    /* 결과 헤드 */
    var kEl = $("#a-result-k"), bigEl = $("#a-result"), subEl = $("#a-sub");
    var isSide = r.type === "sidejob";
    if (r.settlement < 0) {
      setText("#a-result-k", isSide ? "5월 종합소득세 정산 예상 · 환급" : "5월 예상 환급액");
      setResultBig(bigEl, "refund", r.refund);
    } else if (r.settlement > 0) {
      setText("#a-result-k", isSide ? "5월 종합소득세 정산 예상 · 추가 납부" : "5월 예상 추가 납부액");
      setResultBig(bigEl, "add", r.additional);
    } else {
      setText("#a-result-k", "5월 정산 예상 · 0원");
      setResultBig(bigEl, "zero", 0);
    }

    if (subEl) {
      if (isSide) {
        subEl.innerHTML = "합산 총 세액 <b>" + wonE(r.totalTax) + "</b>(근로소득만 " + wonE(r.sideTotalA) +
          ") 중 부업으로 늘어난 세금 <b>" + wonE(r.incrementalTax) + "</b> − 부업 3.3% 원천징수 <b>" +
          wonE(r.withheldTotal) + "</b>" + (r.extraPrepaid ? " − 추가 기납부 " + wonE(r.extraPrepaid) : "") +
          ". 구간 세율 " + r.sideBracketRateA + "% → <b>" + r.bracketRate + "%</b>.";
      } else {
        subEl.innerHTML = "수입 <b>" + wonE(r.revenue) + "</b> · 필요경비 <b>" + wonE(r.expense) + "</b>(" + bpPct(r.expenseRateBp) +
          ") → 사업소득금액 <b>" + wonE(r.businessIncome) + "</b> · 과세표준 <b>" + wonE(r.taxBase) + "</b> (" +
          r.bracketRate + "% 구간) · 총 결정세액 <b>" + wonE(r.totalTax) + "</b> − 기납부 <b>" + wonE(r.prepaidTotal) + "</b>.";
      }
    }

    /* KV */
    var rows = [];
    function row(k, sub, v, cls) {
      rows.push('<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + esc(k) +
        (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="kv__v">' + esc(v) + "</span></div>");
    }
    function rowHTML(k, sub, vhtml, cls) {
      rows.push('<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + esc(k) +
        (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="kv__v">' + vhtml + "</span></div>");
    }

    if (isSide) {
      row("연간 총급여", "근로소득 · 세전", wonE(r.grossSalary));
      row("근로소득공제", "소득세법 제47조 · 한도 2,000만 원", minusWonE(r.laborDeduction));
      row("근로소득금액", "총급여 − 근로소득공제", wonE(r.laborIncome));
      row("부업 수입금액", "3.3% 원천징수 떼기 전", wonE(r.revenue));
      row("부업 필요경비", rateDesc(p), minusWonE(r.expense));
      row("부업 사업소득금액", "수입금액 − 필요경비", wonE(r.businessIncome));
      row("종합소득금액", "근로소득금액 + 부업 사업소득금액", wonE(r.totalIncome));
    } else {
      row("수입금액", "3.3% 원천징수 떼기 전", wonE(r.revenue));
      row("필요경비", rateDesc(p), minusWonE(r.expense));
      row("사업소득금액", "수입금액 − 필요경비", wonE(r.businessIncome));
      row("종합소득금액", "사업소득금액", wonE(r.totalIncome));
    }

    row("기본공제", "본인 + 부양가족 " + nn(p.dependents) + "명 × 150만 원", minusWonE(r.basicDeduction));
    row("국민연금 보험료", "연금보험료 소득공제 (본인 부담 전액)", minusWonE(r.pensionDeduction));
    row("노란우산공제", "한도 " + wonE(r.yellowLimit) + " · 납입 " + wonE(r.yellowInput), minusWonE(r.yellowDeduction));
    row("그 밖의 소득공제", "직접 입력", minusWonE(r.otherDeduction));
    row("소득공제 합계", "종합소득금액에서 차감", wonE(r.totalDeduction));
    row("과세표준", "종합소득금액 − 소득공제", wonE(r.taxBase));
    row("적용 세율", "8단계 누진 · 누진공제 " + wonE(r.bracketDeduction) + " · 지방세 포함 " + rateLocal(r.bracketRate), r.bracketRate + "%");
    row("산출세액", "과세표준 × 세율 − 누진공제", wonE(r.taxBefore));

    var creditSub = "표준 " + wonE(r.standardCredit) + " + 전자신고 " + wonE(r.efileCredit) + " + 기타 " + wonE(r.otherCredit);
    if (r.totalCredits > r.creditsApplied) creditSub += " · 한도 초과 " + wonE(r.totalCredits - r.creditsApplied) + " 미적용";
    row("세액공제", creditSub, minusWonE(r.creditsApplied));
    row("결정세액 (국세)", "산출세액 − 세액공제", wonE(r.determinedTax));
    row("개인지방소득세", "결정세액 × 10%", wonE(r.localTax));
    row("총 결정세액", "국세 + 지방소득세", wonE(r.totalTax), "kv__row--sum");

    if (isSide) {
      row("근로소득만 있을 때 총 세액", "같은 소득공제·세액공제 가정 (참고)", wonE(r.sideTotalA));
      row("부업으로 늘어난 세금", "합산 총 세액 − 근로소득만 총 세액", wonE(r.incrementalTax), "kv__row--sum");
    }

    var prepaidSub = "3.3% 원천징수 (소득세 3% " + wonE(r.withheldIncome) + " + 지방세 0.3% " + wonE(r.withheldLocal) + ")" +
      (r.extraPrepaid ? " + 추가 " + wonE(r.extraPrepaid) : "") + (r.useWithholding ? "" : " · 3.3% 자동 반영 꺼짐");
    row("기납부세액", prepaidSub, wonE(r.prepaidTotal));

    var finalTxt;
    if (r.settlement < 0) finalTxt = "환급 " + wonE(r.refund);
    else if (r.settlement > 0) finalTxt = "추가 납부 " + wonE(r.additional);
    else finalTxt = "0원";
    rowHTML("5월 최종 정산", (isSide ? "부업으로 늘어난 세금 − 기납부세액" : "총 결정세액 − 기납부세액"),
      '<span class="' + (r.settlement < 0 ? "is-refund" : (r.settlement > 0 ? "is-add" : "")) + '">' + esc(finalTxt) + "</span>",
      "kv__row--sum kv__row--total");

    setHTML("#a-kv", rows.join(""));

    var notes = $("#a-notes");
    if (notes) {
      notes.textContent = isSide
        ? "투잡은 연말정산에서 근로소득세를 이미 정산했다고 보고, 같은 소득공제·세액공제를 적용한 '근로소득만' 세액과 '부업 합산' 세액의 차이를 5월에 정산합니다. 근로소득세액공제·4대보험료·의료비·신용카드 공제 등 근로소득 연말정산 항목은 단순화를 위해 반영하지 않았습니다."
        : "참고용 추정치입니다. 2025년 귀속 경비율(국세청고시 제2026-14호)을 최신값으로 적용했습니다(2026년 귀속 경비율은 2027년 3월 고시 예정). 실제 세액은 장부·적격증빙·세액공제·감면·가산세에 따라 달라집니다.";
    }

    var btn = $("#a-copy");
    if (btn) {
      var lines = ["[2026 종합소득세 " + (isSide ? "투잡 정산" : (r.type === "business" ? "개인사업자" : "프리랜서")) + " 추정]"];
      if (isSide) lines.push("총급여 " + wonE(r.grossSalary) + " + 부업 수입 " + wonE(r.revenue) + " (필요경비 " + wonE(r.expense) + ")");
      else lines.push("수입 " + wonE(r.revenue) + " · 필요경비 " + wonE(r.expense) + " (" + rateDesc(p) + ")");
      lines.push("종합소득금액 " + wonE(r.totalIncome) + " · 소득공제 " + wonE(r.totalDeduction) + " · 과세표준 " + wonE(r.taxBase) + " (" + r.bracketRate + "% 구간)");
      lines.push("산출세액 " + wonE(r.taxBefore) + " − 세액공제 " + wonE(r.creditsApplied) + " = 결정세액 " + wonE(r.determinedTax) + " + 지방소득세 " + wonE(r.localTax) + " = 총 " + wonE(r.totalTax));
      if (isSide) lines.push("근로소득만 " + wonE(r.sideTotalA) + " → 부업으로 늘어난 세금 " + wonE(r.incrementalTax));
      lines.push("기납부세액 " + wonE(r.prepaidTotal) + " → " + (r.settlement < 0 ? "환급 " + wonE(r.refund) : (r.settlement > 0 ? "추가 납부 " + wonE(r.additional) : "정산 0원")));
      lines.push("참고용 추정치 · 2026년 귀속 기준 · https://jackdinealkim.github.io/daily-tools/31-comprehensive-income-tax/");
      btn.dataset.summary = lines.join("\n");
    }
  }

  /* ---------------------------------------------------------------- 렌더: ② 투잡 비교 */
  function renderB() {
    var p = readB();
    var o = CIT.sideCompare(p);
    var r = o.current;

    syncFieldVisibility("b");
    var noteB = $("#b-yellow-note");
    if (noteB) noteB.textContent = yellowNote(r.yellowLimit, r.yellowInput, r.yellowDeduction);

    var jump = r.bracketRate - r.sideBracketRateA;

    /* 리드 */
    setText("#b-lead-k", "부업 합산으로 늘어나는 세금 (지방소득세 포함)");
    var leadEl = $("#b-lead");
    if (leadEl) {
      leadEl.className = "out-big";
      leadEl.innerHTML = won(r.incrementalTax) + "<small>원</small>";
    }
    var leadSub = $("#b-lead-sub");
    if (leadSub) {
      leadSub.innerHTML = "근로소득만 세액 <b>" + wonE(r.sideTotalA) + "</b> → 부업 합산 세액 <b>" + wonE(r.totalTax) +
        "</b>. 과세표준 " + wonE(r.sideTaxBaseA) + " → " + wonE(r.taxBase) + ", 구간 세율 <b>" + r.sideBracketRateA + "% → " +
        r.bracketRate + "%</b>" + (jump > 0 ? " (+" + jump + "%p 점프)" : " (같은 구간)") + ".";
    }

    /* 카드 3장 */
    setHTML("#b-card-a-v", won(r.sideTotalA) + "<small>원</small>");
    setText("#b-card-a-sub", "과세표준 " + wonE(r.sideTaxBaseA) + " · " + r.sideBracketRateA + "% 구간");
    setText("#b-card-a-tag", "실효세율 " + bpPct(r.sideEffectiveBpA) + " · 한계세율 " + rateLocal(r.sideBracketRateA));

    setHTML("#b-card-b-v", won(r.totalTax) + "<small>원</small>");
    setText("#b-card-b-sub", "과세표준 " + wonE(r.taxBase) + " · " + r.bracketRate + "% 구간");
    setText("#b-card-b-tag", "실효세율 " + bpPct(r.effectiveBp) + " · 한계세율 " + rateLocal(r.bracketRate));

    if (r.settlement < 0) {
      setText("#b-card-c-k", "5월 정산 예상 · 환급");
      setHTML("#b-card-c-v", won(r.refund) + "<small>원</small>");
      $("#b-card-c-v").className = "cmp3__v is-refund";
    } else if (r.settlement > 0) {
      setText("#b-card-c-k", "5월 정산 예상 · 추가 납부");
      setHTML("#b-card-c-v", won(r.additional) + "<small>원</small>");
      $("#b-card-c-v").className = "cmp3__v is-add";
    } else {
      setText("#b-card-c-k", "5월 정산 예상 · 0원");
      setHTML("#b-card-c-v", "0<small>원</small>");
      $("#b-card-c-v").className = "cmp3__v";
    }
    setText("#b-card-c-sub", "늘어난 세금 " + wonE(r.incrementalTax) + " − 3.3% 원천징수 " + wonE(r.withheldTotal));
    setText("#b-card-c-tag", r.useWithholding ? "부업 3.3% (소득세 3% + 지방세 0.3%) 반영" : "3.3% 원천징수 없음 · 전액 5월 납부");

    /* 비교표 */
    var tb = $("#b-table-tbody");
    if (tb) {
      function trow(label, a, b, d, cls) {
        return "<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + esc(label) + '</td><td class="num">' + a +
          '</td><td class="num">' + b + '</td><td class="num">' + d + "</td></tr>";
      }
      var diffInc = r.totalIncome - r.laborIncome;
      var diffBase = r.taxBase - r.sideTaxBaseA;
      var sideDedA = r.laborIncome - r.sideTaxBaseA;
      var dedB = r.totalIncome - r.taxBase;
      var diffDed = dedB - sideDedA;
      var diffBefore = r.taxBefore - r.sideTaxBeforeA;
      var diffDet = r.determinedTax - r.sideDeterminedA;
      var diffLocal = r.localTax - r.sideLocalA;
      var diffTotal = r.totalTax - r.sideTotalA;
      var diffEff = r.effectiveBp - r.sideEffectiveBpA;
      var html = "";
      html += trow("종합소득금액", manNum(r.laborIncome), manNum(r.totalIncome), "+" + manNum(diffInc));
      html += trow("소득공제", manNum(sideDedA), manNum(dedB), (diffDed === 0 ? "0" : (diffDed > 0 ? "+" : "") + manNum(diffDed)));
      html += trow("과세표준", manNum(r.sideTaxBaseA), manNum(r.taxBase), "+" + manNum(diffBase));
      html += trow("적용 구간 세율", r.sideBracketRateA + "%", r.bracketRate + "%", (jump > 0 ? "+" + jump + "%p" : "0%p"));
      html += trow("산출세액 (국세)", manNum(r.sideTaxBeforeA), manNum(r.taxBefore), "+" + manNum(diffBefore));
      html += trow("결정세액 (국세)", manNum(r.sideDeterminedA), manNum(r.determinedTax), "+" + manNum(diffDet));
      html += trow("개인지방소득세", manNum(r.sideLocalA), manNum(r.localTax), "+" + manNum(diffLocal));
      html += trow("총 세액 (지방세 포함)", manNum(r.sideTotalA), manNum(r.totalTax), "+" + manNum(diffTotal), "row-sum");
      html += trow("실효세율 (총세액 ÷ 종합소득금액)", bpPct(r.sideEffectiveBpA), bpPct(r.effectiveBp), (diffEff >= 0 ? "+" : "") + (diffEff / 100).toFixed(2) + "%p");
      html += trow("한계세율 (지방세 포함)", rateLocal(r.sideBracketRateA), rateLocal(r.bracketRate), (jump > 0 ? "+" + (jump * 11 / 10).toFixed(1) + "%p" : "0%p"));
      tb.innerHTML = html;
    }

    /* 한계세율 점프 표 */
    var jtb = $("#b-jump-tbody");
    if (jtb) {
      var jh = "";
      for (var i = 0; i < o.rows.length; i++) {
        var row = o.rows[i];
        jh += '<tr' + (row.isCurrent ? ' class="is-now"' : "") + ">" +
          '<td class="num">' + (row.revenue === 0 ? "0" : manNum(row.revenue)) + "</td>" +
          '<td class="num col-sm-hide">' + manNum(row.businessIncome) + "</td>" +
          '<td class="num">' + manNum(row.taxBase) + "</td>" +
          '<td class="num" title="지방세 포함 ' + rateLocal(row.rate) + '">' + row.rate + "%</td>" +
          '<td class="num">' + (row.incremental > 0 ? manNum(row.incremental) : "—") + "</td>" +
          '<td class="num">' + bpPct(row.effectiveBp) + "</td></tr>";
      }
      jtb.innerHTML = jh;
    }

    var noteEl = $("#b-note");
    if (noteEl) {
      noteEl.textContent = "표의 금액은 만 원 단위(반올림)이고, 실효세율은 총 세액(지방소득세 포함) ÷ 종합소득금액입니다. 부업 수입·사업소득금액·과세표준·늘어난 세금은 만 원 단위로 반올림했습니다. 한계세율은 다음 1원에 붙는 최고 구간 세율이며 지방소득세를 포함하면 1.1배가 됩니다. 초과누진세율이라 구간을 넘어도 전체 소득에 높은 세율이 붙지는 않고, 넘은 부분에만 붙습니다. 근로소득세액공제·4대보험료·의료비·신용카드 공제 등 근로소득 연말정산 항목은 반영하지 않았습니다.";
    }

    var btn = $("#b-copy");
    if (btn) {
      var lines2 = ["[2026 투잡 종합소득세 비교]",
        "총급여 " + wonE(r.grossSalary) + " + 부업 수입 " + wonE(r.revenue) + " (필요경비 " + wonE(r.expense) + ")",
        "근로소득만: 과세표준 " + wonE(r.sideTaxBaseA) + " · " + r.sideBracketRateA + "% 구간 · 총 세액 " + wonE(r.sideTotalA) + " · 실효세율 " + bpPct(r.sideEffectiveBpA),
        "부업 합산: 과세표준 " + wonE(r.taxBase) + " · " + r.bracketRate + "% 구간 · 총 세액 " + wonE(r.totalTax) + " · 실효세율 " + bpPct(r.effectiveBp),
        "부업으로 늘어난 세금 " + wonE(r.incrementalTax) + " − 3.3% 원천징수 " + wonE(r.withheldTotal) + " → " +
          (r.settlement < 0 ? "환급 " + wonE(r.refund) : (r.settlement > 0 ? "추가 납부 " + wonE(r.additional) : "정산 0원")),
        "참고용 추정치 · 2026년 귀속 기준 · https://jackdinealkim.github.io/daily-tools/31-comprehensive-income-tax/"];
      btn.dataset.summary = lines2.join("\n");
    }
  }

  /* ---------------------------------------------------------------- 프리셋 */
  function setVal(sel, v) {
    var el = $(sel);
    if (!el) return;
    el.value = v ? won(v) : "";
  }
  function setSel(sel, v) {
    var el = $(sel);
    if (el) el.value = String(v);
  }
  function setChk(sel, on) {
    var el = $(sel);
    if (el) el.checked = !!on;
  }

  function fillA(d) {
    setSel("#a-type", d.type);
    setVal("#a-revenue", d.revenue);
    setVal("#a-salary", d.grossSalary);
    setSel("#a-preset", d.preset);
    setSel("#a-method", d.method);
    setVal("#a-direct-amount", d.directExpense);
    var dr = $("#a-direct-rate");
    if (dr) dr.value = d.directRate ? String(d.directRate / 10) : "";
    setVal("#a-dependents", d.dependents);
    setVal("#a-pension", d.pension);
    setVal("#a-yellow", d.yellow);
    setVal("#a-other-ded", d.otherDeduction);
    setSel("#a-standard", d.standardCredit);
    setChk("#a-efile", d.efile);
    setVal("#a-other-credit", d.otherCredit);
    setChk("#a-withhold", d.useWithholding);
    setVal("#a-extra-prepaid", d.extraPrepaid);
  }

  function fillB(d) {
    setVal("#b-salary", d.grossSalary);
    setVal("#b-revenue", d.revenue);
    setSel("#b-preset", d.preset);
    setSel("#b-method", d.method);
    setVal("#b-direct-amount", d.directExpense);
    var dr = $("#b-direct-rate");
    if (dr) dr.value = d.directRate ? String(d.directRate / 10) : "";
    setVal("#b-dependents", d.dependents);
    setVal("#b-pension", d.pension);
    setVal("#b-yellow", d.yellow);
    setVal("#b-other-ded", d.otherDeduction);
    setSel("#b-standard", d.standardCredit);
    setChk("#b-efile", d.efile);
    setVal("#b-other-credit", d.otherCredit);
    setChk("#b-withhold", d.useWithholding);
  }

  var PSETS = {
    p1: { tab: "a", d: { type: "freelancer", preset: "dev", method: "simple", revenue: 60000000, grossSalary: 0,
      dependents: 2, pension: 0, yellow: 0, otherDeduction: 0, standardCredit: 70000, efile: true,
      otherCredit: 0, useWithholding: true, extraPrepaid: 0, directExpense: 0, directRate: 0 } },
    p2: { tab: "a", d: { type: "freelancer", preset: "creator", method: "simple", revenue: 40000000, grossSalary: 0,
      dependents: 1, pension: 0, yellow: 0, otherDeduction: 0, standardCredit: 70000, efile: true,
      otherCredit: 0, useWithholding: true, extraPrepaid: 0, directExpense: 0, directRate: 0 } },
    p3: { tab: "a", d: { type: "business", preset: "ecom", method: "simple", revenue: 100000000, grossSalary: 0,
      dependents: 1, pension: 0, yellow: 0, otherDeduction: 0, standardCredit: 70000, efile: true,
      otherCredit: 0, useWithholding: false, extraPrepaid: 0, directExpense: 0, directRate: 0 } },
    p4: { tab: "b", d: { type: "sidejob", preset: "dev", method: "simple", revenue: 30000000, grossSalary: 60000000,
      dependents: 1, pension: 0, yellow: 0, otherDeduction: 0, standardCredit: 130000, efile: true,
      otherCredit: 0, useWithholding: true, extraPrepaid: 0, directExpense: 0, directRate: 0 } },
    p5: { tab: "a", d: { type: "freelancer", preset: "visual", method: "direct_amount", revenue: 50000000, grossSalary: 0,
      dependents: 1, pension: 0, yellow: 0, otherDeduction: 0, standardCredit: 70000, efile: true,
      otherCredit: 0, useWithholding: true, extraPrepaid: 0, directExpense: 15000000, directRate: 0 } }
  };

  /* ---------------------------------------------------------------- 탭 */
  function showTab(key) {
    $$(".tab").forEach(function (b) {
      var on = b.dataset.pane === key;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    $$(".pane").forEach(function (pane) {
      pane.hidden = pane.id !== "pane-" + key;
    });
  }

  function renderAll() {
    renderA();
    renderB();
  }

  /* ---------------------------------------------------------------- 초기화 */
  document.addEventListener("DOMContentLoaded", function () {
    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { showTab(b.dataset.pane); });
    });

    $$(".chip[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        var pr = PSETS[b.dataset.preset];
        if (!pr) return;
        fillA(pr.d);
        fillB(pr.d);
        showTab(pr.tab);
        renderAll();
        $$(".chip[data-preset]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        var ws = $("#calc");
        if (window.innerWidth <= 900) {
          var out = $("#pane-" + pr.tab + " .calc__out");
          if (out) {
            setTimeout(function () { out.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
            return;
          }
        }
        if (ws) ws.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    /* 금액 입력 — 콤마 */
    $$("input.ipt--money").forEach(function (el) {
      el.addEventListener("input", function () {
        comma(this);
        renderAll();
      });
      el.addEventListener("blur", function () { comma(this); renderAll(); });
    });
    /* 단순 숫자 입력 (부양가족 수·경비율) */
    $$("input.ipt--plain").forEach(function (el) {
      el.addEventListener("input", function () {
        this.value = this.value.replace(/[^0-9.]/g, "");
        renderAll();
      });
      el.addEventListener("blur", function () { renderAll(); });
    });
    $$("input[type=checkbox]").forEach(function (el) {
      el.addEventListener("change", renderAll);
    });
    $$("select").forEach(function (el) {
      el.addEventListener("change", function () {
        if (this.id === "a-type") {
          var std = $("#a-standard");
          if (std) {
            if (this.value === "sidejob") std.value = "130000";
            else if (std.value === "130000") std.value = "70000";
          }
        }
        if (this.id === "a-preset" || this.id === "b-preset") {
          var pre = this.value;
          var prefix = this.id.charAt(0);
          var m = $("#" + prefix + "-method");
          if (m) m.value = (pre === "custom") ? "direct_rate" : "simple";
        }
        renderAll();
      });
    });

    /* ① → ② 투잡 비교로 값 넘기기 */
    var toCmp = $("#a-to-cmp");
    if (toCmp) {
      toCmp.addEventListener("click", function () {
        var d = readA();
        if (d.type !== "sidejob") {
          /* 투잡이 아니면 총급여는 비워 두고 부업 수입·경비·공제만 넘긴다 */
          d.grossSalary = val("#b-salary");
        }
        fillB(d);
        renderAll();
        showTab("b");
        var out = $("#pane-b .calc__out");
        if (out && window.innerWidth <= 900) out.scrollIntoView({ behavior: "smooth", block: "start" });
        else if ($("#calc")) $("#calc").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    /* 복사 버튼 */
    function fallbackCopy(text, done) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
    function bindCopy(sel) {
      var btn = $(sel);
      if (!btn) return;
      btn.addEventListener("click", function () {
        var text = btn.dataset.summary || "";
        var done = function () {
          var old = btn.textContent;
          btn.textContent = "복사됨";
          setTimeout(function () { btn.textContent = old; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
        } else {
          fallbackCopy(text, done);
        }
      });
    }
    bindCopy("#a-copy");
    bindCopy("#b-copy");

    renderAll();
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__CIT = {
    constants: {
      BRACKETS: CIT.BRACKETS,
      BASIC_PER_PERSON: CIT.BASIC_PER_PERSON,
      EFILE_CREDIT: CIT.EFILE_CREDIT,
      PERSONAL_CUTOFF: CIT.PERSONAL_CUTOFF,
      MAX_AMOUNT: CIT.MAX_AMOUNT,
      MAX_DEPENDENTS: CIT.MAX_DEPENDENTS,
      STANDARD_OPTIONS: CIT.STANDARD_OPTIONS
    },
    PRESETS: CIT.PRESETS,
    progressive: CIT.progressive,
    bracketOf: CIT.bracketOf,
    laborDeduction: CIT.laborDeduction,
    yellowLimit: CIT.yellowLimit,
    expenseOf: CIT.expenseOf,
    compute: CIT.compute,
    sideCompare: CIT.sideCompare
  };
})();
