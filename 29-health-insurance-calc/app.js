/* 2026 건강보험료·피부양자 & 임의계속가입 계산기 — 100% 브라우저 로컬 계산
   근거
     · 2026년 보험료율 7.19% · 장기요양보험료율 0.9448% · 부과점수당 211.5원
       (국민건강보험공단 「2026년도 보험료율 안내」, 2025. 12. 26.)
     · 국민건강보험법 시행령 제41조(소득월액)·제42조 및 [별표 4] 재산등급 60등급
     · 같은 법 시행규칙 제2조 · 별표 1(부양요건) · 별표 1의2(소득·재산요건) · 제44조(소득 산정)
     · 월별 건강보험료액의 상한과 하한에 관한 고시(2026. 1. 1. 시행): 하한 20,160원 · 상한 4,591,740원
     · 같은 법 제110조, 시행령 제77조: 임의계속가입 — 최근 12개월 평균 보수월액 × 7.19% × 50% + 보수 외 소득월액보험료, 최대 36개월
   금액은 모두 원 단위 정수이며 원 미만은 버린다. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var HI = {};

  /* ---------------------------------------------------------------- 기준값 */
  HI.RATE_HI = 0.0719;
  HI.RATE_LTC = 0.009448;
  HI.POINT_WON = 211.5;
  HI.BASE_DEDUCT = 100000000;      /* 재산 기본공제 1억 원 */
  HI.MIN_PREMIUM = 20160;          /* 2026년 지역가입자 월별 보험료 하한 */
  HI.MAX_PREMIUM = 4591740;        /* 2026년 지역가입자 월별 보험료 상한 */
  HI.DEP_INCOME_LIMIT = 20000000;  /* 피부양자 합산소득 2,000만 원 */
  HI.DEP_BIZ_LIMIT = 5000000;      /* 사업소득 500만 원 */
  HI.DEP_PROP_MAIN = 540000000;    /* 재산 과세표준 5.4억 원 */
  HI.DEP_PROP_HIGH = 900000000;    /* 9억 원 */
  HI.DEP_PROP_HIGH_INCOME = 10000000;  /* 5.4억 초과~9억 이하 구간 소득 1,000만 원 */
  HI.DEP_SIB_PROP = 180000000;     /* 형제자매 재산 과표 1.8억 원 */
  HI.DEP_FIN_SEP = 10000000;       /* 분리과세 금융소득 1,000만 원 */
  HI.EXTRA_LIMIT = 20000000;       /* 보수 외 소득 2,000만 원 */
  HI.MONTHS36 = 36;

  /* [별표 4] 재산등급 60등급 — 상한(만원) / 점수. 마지막은 778,124만 원 초과 */
  HI.GRADES = [
    [450, 22], [900, 44], [1350, 66], [1800, 97], [2250, 122], [2700, 146],
    [3150, 171], [3600, 195], [4050, 219], [4500, 244], [5020, 268], [5590, 294],
    [6220, 320], [6930, 344], [7710, 365], [8590, 386], [9570, 412], [10700, 439],
    [11900, 465], [13300, 490], [14800, 516], [16400, 535], [18300, 559], [20400, 586],
    [22700, 611], [25300, 637], [28100, 659], [31300, 681], [34900, 706], [38800, 731],
    [43200, 757], [48100, 785], [53600, 812], [59700, 841], [66500, 881], [74000, 921],
    [82400, 961], [91800, 1001], [103000, 1041], [114000, 1091], [127000, 1141], [142000, 1191],
    [158000, 1241], [176000, 1291], [196000, 1341], [218000, 1391], [242000, 1451], [270000, 1511],
    [300000, 1571], [330000, 1641], [363000, 1711], [399300, 1781], [439230, 1851], [483153, 1921],
    [531468, 1991], [584615, 2061], [643077, 2131], [707385, 2201], [778124, 2271], [Infinity, 2341]
  ];

  var MAX_MONEY = 100000000000000; /* 100조 원 */

  function nn(v) {
    var n = Math.floor(Number(v));
    if (!isFinite(n) || n < 0) return 0;
    return n > MAX_MONEY ? MAX_MONEY : n;
  }
  /* 정수 곱·나눗셈(내림) — 부동소수점 오차 없이 */
  function rateFloor(v, num, den) {
    return Number(BigInt(Math.max(0, Math.floor(v))) * BigInt(num) / BigInt(den));
  }
  function hiRate(v) { return rateFloor(v, 719, 10000); }            /* 7.19% */
  function ltcRate(v) { return rateFloor(v, 9448, 71900); }          /* × 0.9448 / 7.19 */

  /* ---------------------------------------------------------------- 등급 */
  HI.gradeOf = function (manwon) {
    var m = Math.floor(manwon);
    if (!(m > 0)) return { grade: 0, points: 0, up: 0 };
    for (var i = 0; i < HI.GRADES.length; i++) {
      if (m <= HI.GRADES[i][0]) {
        return { grade: i + 1, points: HI.GRADES[i][1], up: HI.GRADES[i][0] };
      }
    }
    return { grade: 60, points: 2341, up: Infinity };
  };

  /* ---------------------------------------------------------------- 지역가입자 */
  HI.region = function (p) {
    var biz = nn(p.bizIncome), interest = nn(p.interest), dividend = nn(p.dividend),
        other = nn(p.otherIncome), work = nn(p.workIncome), pension = nn(p.pensionIncome);

    /* 시행규칙 제44조 ① 단서 — 분리과세 금융소득(이자+배당) 1,000만 원 이하는 합산하지 않음 */
    var finAll = interest + dividend;
    var finApplied, finExcluded = false;
    if (p.forceFinancial) {
      finApplied = finAll;
    } else if (finAll <= HI.DEP_FIN_SEP) {
      finApplied = 0;
      finExcluded = finAll > 0;
    } else {
      finApplied = finAll;
    }

    /* 사업·이자·배당·기타 100% 반영, 근로·연금 50% 반영 */
    var income100 = biz + finApplied + other;
    var income50 = Math.floor((work + pension) / 2);
    var annual = income100 + income50;
    var monthly = Math.floor(annual / 12);
    var incomePremium = hiRate(monthly);

    /* 재산 — 재산세 과세표준 + 전월세 평가액{(보증금 + 월세×40) × 30%} − 주택금융부채 − 기본공제 1억 */
    var rentEval = Math.floor((nn(p.deposit) + nn(p.rent) * 40) * 30 / 100);
    var propertyRaw = nn(p.propertyTax) + rentEval;
    var propertyNet = Math.max(0, propertyRaw - nn(p.housingDebt));
    var afterDeduct = Math.max(0, propertyNet - HI.BASE_DEDUCT);
    var manwon = Math.floor(afterDeduct / 10000);
    var g = HI.gradeOf(manwon);
    var propertyPremium = Math.floor(g.points * 2115 / 10);

    var hiRaw = incomePremium + propertyPremium;
    var minimumApplied = hiRaw < HI.MIN_PREMIUM;
    var hiFloor = Math.max(hiRaw, HI.MIN_PREMIUM);
    var maximumApplied = hiFloor > HI.MAX_PREMIUM;
    if (maximumApplied) hiFloor = HI.MAX_PREMIUM;
    var relief = p.farm ? Math.floor(hiFloor * 22 / 100) : 0;
    var hi = hiFloor - relief;
    var ltc = ltcRate(hi);
    var total = hi + ltc;

    return {
      finApplied: finApplied, finExcluded: finExcluded,
      income100: income100, income50: income50, annualIncome: annual,
      monthlyIncome: monthly, incomePremium: incomePremium,
      rentEval: rentEval, propertyRaw: propertyRaw, propertyNet: propertyNet,
      propertyAfterDeduct: afterDeduct, propertyManwon: manwon,
      grade: g.grade, points: g.points, propertyPremium: propertyPremium,
      hiRaw: hiRaw, minimumApplied: minimumApplied, maximumApplied: maximumApplied,
      relief: relief, hi: hi, ltc: ltc, total: total, annual: total * 12
    };
  };

  /* ---------------------------------------------------------------- 피부양자 */
  HI.dependent = function (p) {
    var rel = p.rel || "parent";
    var same = p.same !== false;
    var age = nn(p.age);
    var married = !!p.married;
    var disabled = !!p.disabled;
    var bizReg = !!p.bizReg;
    var biz = nn(p.bizIncome);
    var rental = !!p.rentalIncome;
    var interest = nn(p.interest), dividend = nn(p.dividend), work = nn(p.workIncome),
        pension = nn(p.pensionIncome), other = nn(p.otherIncome);
    var prop = nn(p.propertyTax);
    var spouseIncomeOk = p.spouseIncomeOk !== false;
    var supportOk = p.supportOk !== false;

    var annual = biz + interest + dividend + work + pension + other;
    var checks = [];

    /* 1. 부양요건 — 시행규칙 별표 1 */
    var s = [];
    if (rel === "other") {
      s.push("직장가입자의 배우자·직계존속(배우자 쪽 포함)·직계비속(배우자 쪽 포함)과 그 배우자, 형제자매만 피부양자가 될 수 있습니다.");
    }
    if (rel === "childSpouse" && !same) {
      s.push("자녀의 배우자(며느리·사위)는 같은 세대별 주민등록표에 있어야 부양요건을 충족합니다.");
    }
    if (rel === "child" && !same && married) {
      s.push("자녀가 기혼이면 따로 살 때는 부양요건을 충족하지 못합니다(미혼이어야 인정).");
    }
    if (rel === "sibling" && married) {
      s.push("형제자매는 미혼이어야 부양요건을 충족합니다.");
    }
    if ((rel === "parent" || rel === "sibling") && !same && !supportOk) {
      s.push(rel === "parent"
        ? "따로 사는 부모님은 부모와 같은 세대에 사는 형제자매가 없거나, 있어도 그 형제자매에게 소득이 없어야 합니다."
        : "따로 사는 형제자매는 부모·다른 형제자매가 없거나, 같은 세대에 소득이 있는 사람이 없어야 합니다.");
    }
    checks.push({ key: "support", ok: s.length === 0, reasons: s });

    /* 2. 소득요건 — 합산소득 연 2,000만 원 */
    checks.push({
      key: "income", value: annual, ok: annual <= HI.DEP_INCOME_LIMIT,
      reasons: annual <= HI.DEP_INCOME_LIMIT ? [] :
        ["합산소득이 연 " + won(annual) + "원으로 기준 2,000만 원을 넘습니다."]
    });

    /* 3. 사업소득 요건 — 원칙 0원, 사업자등록 없음·장애인·국가유공자는 500만 원 이하까지 예외 */
    var bizOk, bizReasons = [];
    if (biz === 0) {
      bizOk = true;
    } else if (rental) {
      bizOk = false;
      bizReasons.push("주택임대소득이 있으면 사업자등록 유무와 관계없이 사업소득 요건을 충족하지 못합니다.");
    } else if ((!bizReg || disabled) && biz <= HI.DEP_BIZ_LIMIT) {
      bizOk = true;
    } else {
      bizOk = false;
      bizReasons.push(bizReg && !disabled
        ? "사업자등록이 있으면 사업소득이 0원이어야 합니다. 연 500만 원 예외는 등록이 없거나 장애인·국가유공자일 때만 인정됩니다."
        : "사업소득이 연 " + won(biz) + "원으로 예외 한도 500만 원을 넘습니다.");
    }
    checks.push({ key: "biz", value: biz, ok: bizOk, reasons: bizReasons });

    /* 4. 기혼자 부부 요건 */
    checks.push({
      key: "couple", ok: (married ? spouseIncomeOk : true),
      reasons: (married && !spouseIncomeOk)
        ? ["기혼자는 본인과 배우자 모두 소득요건(연 2,000만 원 이하)을 충족해야 합니다."] : []
    });

    /* 5. 재산요건 */
    var propOk, propReasons = [];
    if (prop <= HI.DEP_PROP_MAIN) {
      propOk = true;
    } else if (prop <= HI.DEP_PROP_HIGH) {
      propOk = annual <= HI.DEP_PROP_HIGH_INCOME;
      if (!propOk) propReasons.push("재산 과세표준이 5억 4천만 원을 넘어 연소득 1,000만 원 이하를 유지해야 합니다(현재 " + won(annual) + "원).");
    } else {
      propOk = false;
      propReasons.push("재산 과세표준이 9억 원을 넘어 소득과 관계없이 피부양자 자격이 인정되지 않습니다.");
    }
    checks.push({ key: "property", value: prop, ok: propOk, reasons: propReasons });

    /* 6. 형제자매 추가 요건 */
    if (rel === "sibling") {
      var sb = [];
      if (!(age >= 65 || age < 30 || disabled)) {
        sb.push("형제자매는 만 65세 이상, 만 30세 미만, 장애인, 국가유공자·보훈보상대상자 중 하나여야 합니다.");
      }
      if (married) sb.push("형제자매는 미혼이어야 합니다.");
      if (prop > HI.DEP_SIB_PROP) sb.push("형제자매는 재산 과세표준 1억 8천만 원 이하여야 합니다(현재 " + won(prop) + "원).");
      checks.push({ key: "sibling", ok: sb.length === 0, reasons: sb });
    } else {
      checks.push({ key: "sibling", ok: true, reasons: [], na: true });
    }

    var eligible = true, reasons = [];
    for (var i = 0; i < checks.length; i++) {
      if (!checks[i].ok) {
        eligible = false;
        reasons = reasons.concat(checks[i].reasons);
      }
    }
    return { eligible: eligible, annualIncome: annual, checks: checks, reasons: reasons };
  };

  /* ---------------------------------------------------------------- 임의계속가입 */
  HI.continuation = function (p) {
    var avg = nn(p.avgPay);
    var extra = nn(p.extraIncome);
    var payPremium = hiRate(avg);
    var half = Math.floor(payPremium / 2);           /* 보험료 경감고시 50% 경감 */
    var extraMonthly = Math.floor(Math.max(0, extra - HI.EXTRA_LIMIT) / 12);
    var extraPremium = hiRate(extraMonthly);
    var hi = half + extraPremium;
    var ltc = ltcRate(hi);
    var total = hi + ltc;
    return {
      avgPay: avg, payPremium: payPremium, payPremiumHalf: half,
      extraMonthly: extraMonthly, extraPremium: extraPremium,
      hi: hi, ltc: ltc, total: total, annual: total * 12, months36: total * 36
    };
  };

  /* ---------------------------------------------------------------- 직장가입자 참고 */
  HI.employee = function (p) {
    var avg = nn(p.avgPay), extra = nn(p.extraIncome);
    var payPremium = hiRate(avg);
    var worker = Math.floor(payPremium / 2);
    var employer = payPremium - worker;
    var extraMonthly = Math.floor(Math.max(0, extra - HI.EXTRA_LIMIT) / 12);
    var extraPremium = hiRate(extraMonthly);
    var hi = worker + extraPremium;
    var ltc = ltcRate(hi);
    return {
      payPremium: payPremium, worker: worker, employer: employer,
      extraMonthly: extraMonthly, extraPremium: extraPremium,
      hi: hi, ltc: ltc, workerTotal: hi + ltc
    };
  };

  /* ---------------------------------------------------------------- 3자 비교 */
  HI.compare = function (p) {
    var cont = HI.continuation(p);
    var reg = HI.region(p);
    var depOk = !!p.depOk;
    var daysOk = p.days365 !== false;
    var options = [];
    if (depOk) options.push({ key: "dep", total: 0 });
    if (daysOk && cont.avgPay > 0) options.push({ key: "cont", total: cont.total });
    options.push({ key: "region", total: reg.total });
    var best = options[0];
    for (var i = 1; i < options.length; i++) {
      if (options[i].total < best.total) best = options[i];
    }
    return { cont: cont, region: reg, depOk: depOk, daysOk: daysOk,
             best: best.key, bestTotal: best.total, options: options };
  };

  /* ================================================================ 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function won(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ko-KR");
  }
  function wonKo(n) {
    var v = Math.round(Number(n) || 0);
    var eok = Math.floor(v / 100000000);
    var man = Math.floor((v % 100000000) / 10000);
    var rest = v % 10000;
    var out = "";
    if (eok) out += eok + "억 ";
    if (man) out += won(man) + "만 ";
    if (rest) out += won(rest);
    if (!out) out = "0";
    return out + "원";
  }
  function num(v) {
    var n = Math.floor(Number(String(v).replace(/[^0-9]/g, "")));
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
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------------------------------------------------------------- 입력 읽기 */
  function readDep() {
    return {
      rel: $("#d-rel").value,
      same: checked("#d-same"),
      age: val("#d-age"),
      married: checked("#d-married"),
      disabled: checked("#d-disabled"),
      bizReg: checked("#d-bizreg"),
      bizIncome: val("#d-biz"),
      rentalIncome: checked("#d-rental"),
      interest: val("#d-interest"),
      dividend: val("#d-dividend"),
      workIncome: val("#d-work"),
      pensionIncome: val("#d-pension"),
      otherIncome: val("#d-other"),
      propertyTax: val("#d-prop"),
      spouseIncomeOk: checked("#d-spouse-income"),
      supportOk: checked("#d-support")
    };
  }

  function readRegion(prefix) {
    var p = prefix || "r";
    return {
      bizIncome: val("#" + p + "-biz"),
      interest: val("#" + p + "-interest"),
      dividend: val("#" + p + "-dividend"),
      otherIncome: val("#" + p + "-other"),
      workIncome: val("#" + p + "-work"),
      pensionIncome: val("#" + p + "-pension"),
      forceFinancial: !checked("#" + p + "-finrule"),
      propertyTax: propTaxOf(p),
      deposit: val("#" + p + "-deposit"),
      rent: val("#" + p + "-rent"),
      housingDebt: val("#" + p + "-debt"),
      farm: checked("#" + p + "-farm")
    };
  }

  /* 공시가격 → 과세표준 환산 (선택 입력) */
  function propTaxOf(p) {
    var mode = $("#" + p + "-propmode");
    if (mode && mode.value === "price") {
      var price = val("#" + p + "-price");
      var ratioEl = $("#" + p + "-fmr");
      var ratio = ratioEl ? num(ratioEl.value) : 45;
      return Math.floor(price * ratio / 100);
    }
    return val("#" + p + "-prop");
  }

  function readCompare() {
    var base = readRegion("c");
    return {
      avgPay: val("#c-avgpay"),
      extraIncome: val("#c-extra"),
      days365: checked("#c-365"),
      depOk: checked("#c-depok"),
      bizIncome: base.bizIncome, interest: base.interest, dividend: base.dividend,
      otherIncome: base.otherIncome, workIncome: base.workIncome, pensionIncome: base.pensionIncome,
      forceFinancial: base.forceFinancial,
      propertyTax: base.propertyTax, deposit: base.deposit, rent: base.rent,
      housingDebt: base.housingDebt, farm: base.farm
    };
  }

  /* ---------------------------------------------------------------- 렌더: 피부양자 */
  var CHECK_LABEL = {
    support: "부양요건", income: "소득요건", biz: "사업소득 요건",
    couple: "부부 소득요건", property: "재산요건", sibling: "형제자매 요건"
  };
  var CHECK_NEED = {
    support: "관계·동거 형태",
    income: "연 2,000만 원 이하",
    biz: "0원(예외 500만 원 이하)",
    couple: "부부 모두 충족",
    property: "과표 5.4억 이하",
    sibling: "미혼·연령·1.8억 이하"
  };

  var DEP_TIPS = {
    support: "부양요건은 관계와 동거 형태로 정해집니다. 같은 세대별 주민등록표에 있으면 대부분 충족하고, 따로 사는 부모님은 부모와 함께 사는 형제자매의 소득까지 봐야 합니다.",
    income: "합산소득은 이자·배당·사업·근로·연금·기타소득을 모두 더한 금액입니다. 국민연금 수령액과 금융소득이 섞이면 2,000만 원을 넘기 쉬우니, 연금 개시 시기와 예금 이자 규모를 함께 조정하세요. 초과하면 그다음 날 지역가입자로 바뀝니다.",
    biz: "사업소득이 있으면 사업자등록이 없는 경우(또는 장애인·국가유공자)에 한해 연 500만 원까지는 없는 것으로 봅니다. 사업자등록이 있으면 소득이 0원이어야 하니, 실제로 영업하지 않는 사업자등록은 폐업 정리하는 편이 낫습니다. 주택임대소득은 어떤 예외도 적용되지 않습니다.",
    couple: "기혼자는 본인만이 아니라 배우자도 소득요건을 충족해야 합니다. 배우자 소득이 2,000만 원을 넘으면 두 사람 모두 지역가입자로 전환됩니다.",
    property: "재산요건은 재산세 과세표준(공시가격이 아님) 합계로 봅니다. 5.4억 원 초과~9억 원 이하 구간은 연소득 1,000만 원 이하를 지켜야 하고, 9억 원을 넘으면 소득과 무관하게 탈락합니다. 공시가격과 과세표준은 다르므로 지방세 세목별 과세증명서로 확인하세요.",
    sibling: "형제자매는 미혼이고, 만 65세 이상·만 30세 미만·장애인·국가유공자(보훈보상대상자) 중 하나이며, 재산 과세표준 1억 8천만 원 이하여야 합니다. 네 조건이 모두 맞아야 하므로 가장 까다로운 경로입니다."
  };

  function renderDep() {
    var p = readDep();
    var r = HI.dependent(p);

    /* 세부 입력 노출 */
    $("#d-support-wrap").hidden = !((p.rel === "parent" || p.rel === "sibling") && !p.same);
    $("#d-spouse-income-wrap").hidden = !p.married;

    $("#d-verdict").textContent = r.eligible ? "인정" : "탈락";
    $("#d-verdict").className = "out-big " + (r.eligible ? "is-ok" : "is-no");
    $("#d-sub").innerHTML = r.eligible
      ? "모든 요건을 충족합니다. 직장가입자 가족으로 등재하면 보험료는 <b>0원</b>이고, 지역가입자로 내던 보험료가 사라집니다."
      : "요건 " + r.reasons.length + "가지를 충족하지 못합니다. 공단이 확인한 날의 다음 날 지역가입자로 전환됩니다.";

    var list = $("#d-checks");
    list.innerHTML = "";
    r.checks.forEach(function (c) {
      var li = document.createElement("li");
      li.className = "check-item " + (c.na ? "is-na" : (c.ok ? "is-ok" : "is-no"));
      var v = "";
      if (c.key === "income") v = "현재 " + wonKo(c.value);
      if (c.key === "biz") v = c.value ? "현재 " + wonKo(c.value) : "현재 없음";
      if (c.key === "property") v = "현재 " + wonKo(c.value);
      li.innerHTML = '<span class="check-mark" aria-hidden="true">' + (c.na ? "—" : (c.ok ? "✓" : "✕")) + '</span>' +
        '<span class="check-body"><b>' + CHECK_LABEL[c.key] + '</b>' +
        '<span class="check-need">' + (c.na ? "해당 없음" : CHECK_NEED[c.key]) + (v ? " · " + v : "") + '</span></span>';
      list.appendChild(li);
    });

    var box = $("#d-reasons");
    if (!r.eligible) {
      var html = '<div class="tipbox tipbox--no"><b>탈락 사유</b><ul class="plain">';
      r.reasons.forEach(function (t) { html += "<li>" + esc(t) + "</li>"; });
      html += "</ul></div>";
      var tips = {};
      r.checks.forEach(function (c) { if (!c.ok) tips[c.key] = DEP_TIPS[c.key]; });
      html += '<div class="tipbox"><b>해결 방법</b><ul class="plain">';
      Object.keys(tips).forEach(function (k) { html += "<li>" + esc(tips[k]) + "</li>"; });
      html += "</ul></div>";
      box.innerHTML = html;
    } else {
      box.innerHTML = '<div class="tipbox tipbox--ok"><b>등재 전에 확인하세요</b><ul class="plain">' +
        "<li>직장가입자의 피부양자 등재는 공단에 신고해야 효력이 생깁니다(가입자 자격 취득일부터 90일 이내 신고).</li>" +
        "<li>소득은 1~10월에 전전년도, 11~12월에 전년도 자료가 반영되고, 재산은 6월 1일 기준 과세자료가 11월부터 다음 해 10월까지 적용됩니다.</li>" +
        "<li>재산세 과세표준은 공시가격이 아닙니다. 지방세 세목별 과세증명서의 과세표준 합계로 다시 확인하세요.</li>" +
        "</ul></div>";
    }

    /* 지역가입자로 전환될 때 보험료 */
    var reg = HI.region({
      bizIncome: p.bizIncome, interest: p.interest, dividend: p.dividend,
      workIncome: p.workIncome, pensionIncome: p.pensionIncome, otherIncome: p.otherIncome,
      propertyTax: p.propertyTax, deposit: 0, rent: 0, housingDebt: 0, farm: false,
      forceFinancial: false
    });
    var kv = $("#d-more");
    kv.innerHTML = "";
    addRow(kv, "합산소득(판정 기준)", won(r.annualIncome) + "원", r.annualIncome <= HI.DEP_INCOME_LIMIT ? "" : "is-min");
    addRow(kv, "소득요건 여유", r.annualIncome <= HI.DEP_INCOME_LIMIT ? won(HI.DEP_INCOME_LIMIT - r.annualIncome) + "원" : "초과 " + won(r.annualIncome - HI.DEP_INCOME_LIMIT) + "원", r.annualIncome <= HI.DEP_INCOME_LIMIT ? "" : "is-min");
    addRow(kv, "재산 과세표준", won(p.propertyTax) + "원", "");
    addRow(kv, r.eligible ? "지역가입자로 계산하면 (참고)" : "지역가입자로 전환 시 월 보험료", won(reg.total) + "원", "is-sum");
    addRow(kv, "같은 조건 연간 부담", won(reg.annual) + "원", "");

    $("#d-copy").dataset.summary = summaryDep(p, r, reg);
  }

  function summaryDep(p, r, reg) {
    var relName = { spouse: "배우자", parent: "직계존속(부모·조부모)", child: "직계비속(자녀·손자녀)", childSpouse: "자녀의 배우자", sibling: "형제자매", other: "기타" }[p.rel];
    var lines = [];
    lines.push("[2026 건강보험 피부양자 자격 판정]");
    lines.push("관계: " + relName + " · " + (p.same ? "같은 세대" : "따로 거주") + " · 만 " + p.age + "세" + (p.married ? " · 기혼" : ""));
    lines.push("합산소득: " + won(r.annualIncome) + "원 / 기준 2,000만 원");
    lines.push("사업소득: " + won(p.bizIncome) + "원" + (p.bizReg ? " (사업자등록 있음)" : " (사업자등록 없음)") + (p.rentalIncome ? " · 주택임대소득 있음" : ""));
    lines.push("재산 과세표준: " + won(p.propertyTax) + "원 / 기준 5.4억 원");
    lines.push("판정: " + (r.eligible ? "피부양자 인정 (보험료 0원)" : "피부양자 탈락 → 지역가입자"));
    if (!r.eligible) {
      r.reasons.forEach(function (t) { lines.push("· " + t); });
      lines.push("지역가입자 예상 보험료: 월 " + won(reg.total) + "원 (연 " + won(reg.annual) + "원)");
    }
    lines.push("기준: 2026년 국민건강보험법 시행규칙 별표 1·별표 1의2 · 참고용 추정치");
    return lines.join("\n");
  }

  /* ---------------------------------------------------------------- 렌더: 지역가입자 */
  function renderRegion() {
    var p = readRegion("r");
    var r = HI.region(p);

    $("#r-total").innerHTML = won(r.total) + "<small>원 / 월</small>";
    var sub = [];
    sub.push("건강보험료 <b>" + won(r.hi) + "원</b> + 장기요양보험료 <b>" + won(r.ltc) + "원</b>");
    sub.push("연 " + won(r.annual) + "원");
    if (r.minimumApplied) sub.push("<b>최저보험료(20,160원)</b> 적용");
    if (r.maximumApplied) sub.push("<b>상한(4,591,740원)</b> 적용");
    if (r.relief) sub.push("농어촌 경감 22% " + won(r.relief) + "원 반영");
    $("#r-sub").innerHTML = sub.join(" · ");

    var kv = $("#r-kv");
    kv.innerHTML = "";
    addRow(kv, "소득월액 (연소득 ÷ 12)", won(r.monthlyIncome) + "원", "");
    addRow(kv, "① 소득보험료 (소득월액 × 7.19%)", won(r.incomePremium) + "원", "");
    addRow(kv, "재산 공제 후 금액 (기본공제 1억 차감)", won(r.propertyAfterDeduct) + "원", "");
    addRow(kv, "② 재산등급 · 점수", (r.points ? r.grade + "등급 · " + r.points + "점" : "0점 (재산 없음)"), "");
    addRow(kv, "③ 재산보험료 (점수 × 211.5원)", won(r.propertyPremium) + "원", "");
    addRow(kv, "건강보험료 (①+③)", won(r.hi) + "원", "");
    addRow(kv, "장기요양보험료 (건강보험료 × 0.9448/7.19)", won(r.ltc) + "원", "");
    addRow(kv, "월 합계", won(r.total) + "원", "is-sum");
    addRow(kv, "연 합계 (12개월)", won(r.annual) + "원", "");

    var notes = $("#r-notes");
    var n = [];
    if (r.finExcluded) n.push("이자·배당 합계가 1,000만 원 이하라 <b>분리과세 금융소득으로 보고 소득에서 제외</b>했습니다(시행규칙 제44조 ① 단서). 1,000만 원을 넘으면 전액 합산됩니다.");
    if (r.rentEval) n.push("전월세 평가액 {보증금 + (월세 × 40)} × 30% = <b>" + won(r.rentEval) + "원</b>을 재산에 더했습니다.");
    if (p.housingDebt) n.push("주택금융부채 " + won(nn(p.housingDebt)) + "원을 재산에서 뺐습니다(공제신청 대상자만 적용).");
    n.push("소득은 사업·이자·배당·기타 100%, 근로·연금 50%만 반영합니다. 세대 단위 합산·연간 정산(11월~다음 해 10월)·경감 고시는 반영하지 않은 참고용 금액입니다.");
    notes.innerHTML = n.join(" ");

    $("#r-copy").dataset.summary = summaryRegion(p, r);
  }

  function summaryRegion(p, r) {
    var lines = [];
    lines.push("[2026 지역가입자 건강보험료]");
    lines.push("연 소득(반영 후): " + won(r.annualIncome) + "원 · 소득월액 " + won(r.monthlyIncome) + "원");
    lines.push("소득보험료: " + won(r.incomePremium) + "원");
    lines.push("재산 공제 후: " + won(r.propertyAfterDeduct) + "원 → " + (r.points ? r.grade + "등급 " + r.points + "점" : "0점"));
    lines.push("재산보험료: " + won(r.propertyPremium) + "원");
    lines.push("건강보험료: " + won(r.hi) + "원 / 장기요양보험료: " + won(r.ltc) + "원");
    lines.push("월 합계: " + won(r.total) + "원 (연 " + won(r.annual) + "원)");
    if (r.minimumApplied) lines.push("· 최저보험료 20,160원 적용");
    if (r.relief) lines.push("· 농어촌 경감 22% " + won(r.relief) + "원 반영");
    lines.push("기준: 2026년 건강보험료율 7.19% · 장기요양 0.9448% · 점수당 211.5원 · 참고용 추정치");
    return lines.join("\n");
  }

  /* ---------------------------------------------------------------- 렌더: 3자 비교 */
  function renderCompare() {
    var p = readCompare();
    var r = HI.compare(p);
    var c = r.cont, g = r.region;

    $("#c-cont-month").textContent = r.daysOk ? won(c.total) + "원" : "—";
    $("#c-cont-year").textContent = r.daysOk ? won(c.annual) + "원" : "요건 미충족";
    $("#c-cont-36").textContent = r.daysOk ? won(c.months36) + "원" : "—";
    $("#c-region-month").textContent = won(g.total) + "원";
    $("#c-region-year").textContent = won(g.annual) + "원";
    $("#c-region-36").textContent = won(g.total * 36) + "원";
    $("#c-dep-month").textContent = r.depOk ? "0원" : "—";
    $("#c-dep-year").textContent = r.depOk ? "0원" : "자격 미충족";
    $("#c-dep-36").textContent = r.depOk ? "0원" : "—";

    ["cont", "region", "dep"].forEach(function (k) {
      var el = $("#c-card-" + k);
      el.classList.toggle("is-best", r.best === k);
      el.classList.toggle("is-off", (k === "cont" && !r.daysOk) || (k === "dep" && !r.depOk));
    });

    var v = $("#c-verdict");
    var name = { cont: "임의계속가입", region: "지역가입자", dep: "피부양자" }[r.best];
    if (r.best === "dep") {
      v.innerHTML = "<b>피부양자 등재가 가장 유리합니다.</b> 월 0원이므로 36개월 기준 " +
        won(Math.max(c.total, g.total) * 36) + "원을 아낍니다. 다만 등재 요건(관계·소득·재산)을 모두 충족해야 하고, 요건이 깨지면 그다음 날 지역가입자로 바뀝니다.";
    } else if (r.best === "cont") {
      v.innerHTML = "<b>임의계속가입이 월 " + won(g.total - c.total) + "원 적습니다.</b> 36개월 누적 " +
        won(g.total * 36 - c.months36) + "원 차이입니다. 다만 36개월이 지나면 지역가입자로 돌아가고, 그때 소득·재산으로 다시 계산됩니다.";
    } else {
      v.innerHTML = "<b>지역가입자가 월 " + won((r.daysOk ? c.total : g.total) - g.total) + "원 적습니다.</b> " +
        (r.daysOk ? "임의계속가입을 신청하지 않고 지역가입자로 남는 편이 유리합니다." : "임의계속가입 요건(퇴직 전 18개월 중 365일)을 채우지 못해 지역가입자로 계산됩니다.");
    }
    $("#c-verdict").className = "cmp-verdict__v";

    $("#c-best-total").textContent = won(r.bestTotal) + "원";

    var kv = $("#c-kv");
    kv.innerHTML = "";
    addRow(kv, "퇴직 전 18개월 중 직장가입 365일", r.daysOk ? "충족 (임의계속 신청 가능)" : "미충족 (임의계속 신청 불가)", "");
    addRow(kv, "최근 12개월 평균 보수월액", won(p.avgPay) + "원", "");
    addRow(kv, "임의계속 보수월액보험료 (7.19% × 50%)", won(c.payPremiumHalf) + "원", "");
    addRow(kv, "임의계속 보수 외 소득월액보험료", won(c.extraPremium) + "원", "");
    addRow(kv, "임의계속 월 합계 (건강+장기요양)", won(c.total) + "원", "is-sum");
    addRow(kv, "지역가입자 월 합계", won(g.total) + "원", "is-sum");
    addRow(kv, "36개월 차액 (임의계속 − 지역)", won(c.months36 - g.total * 36) + "원", "");

    /* 직장가입자 참고 */
    var e = HI.employee(p);
    var ekv = $("#c-emp");
    ekv.innerHTML = "";
    addRow(ekv, "보수월액보험료 합계 (7.19%)", won(e.payPremium) + "원", "");
    addRow(ekv, "근로자 부담 (3.595%)", won(e.worker) + "원", "");
    addRow(ekv, "사용자 부담 (3.595%)", won(e.employer) + "원", "");
    addRow(ekv, "보수 외 소득월액보험료 (전액 본인)", won(e.extraPremium) + "원", "");
    addRow(ekv, "재직 중 근로자 월 부담 합계", won(e.workerTotal) + "원", "is-sum");

    $("#c-copy").dataset.summary = summaryCompare(p, r);
  }

  function summaryCompare(p, r) {
    var c = r.cont, g = r.region;
    var lines = [];
    lines.push("[2026 퇴직 후 건강보험 3가지 경로 비교]");
    lines.push("평균 보수월액: " + won(p.avgPay) + "원 · 보수 외 소득: " + won(p.extraIncome) + "원");
    lines.push("임의계속가입(최대 36개월): 월 " + won(c.total) + "원 / 연 " + won(c.annual) + "원 / 36개월 " + won(c.months36) + "원");
    lines.push("지역가입자: 월 " + won(g.total) + "원 / 연 " + won(g.annual) + "원 / 36개월 " + won(g.total * 36) + "원");
    lines.push("피부양자: " + (r.depOk ? "0원 (자격 충족)" : "자격 미충족"));
    lines.push("추천: " + { cont: "임의계속가입", region: "지역가입자", dep: "피부양자" }[r.best] + " (월 " + won(r.bestTotal) + "원)");
    lines.push("기준: 2026년 보험료율 7.19% · 장기요양 0.9448% · 참고용 추정치");
    return lines.join("\n");
  }

  function addRow(parent, k, v, cls) {
    var d = document.createElement("div");
    d.className = "kv__row" + (cls ? " kv__row--" + cls.replace("is-", "") : "");
    d.innerHTML = '<span class="kv__k">' + k + '</span><span class="kv__v' + (cls === "is-min" ? " is-minus" : "") + '">' + v + "</span>";
    parent.appendChild(d);
  }

  /* ---------------------------------------------------------------- 비교표 */
  var TBL_PROP = [50000000, 150000000, 300000000, 500000000, 800000000];
  var TBL_INCOME = [0, 10000000, 20000000, 30000000, 50000000];

  function renderTables() {
    var tb = $("#tbl-region");
    if (!tb) return;
    var cur = readRegion("r");
    var curProp = cur.propertyTax;
    var curIncome = cur.bizIncome + cur.interest + cur.dividend + cur.otherIncome +
      Math.floor((cur.workIncome + cur.pensionIncome) / 2);
    var html = "";
    var nearest = 0, bestDiff = Infinity;
    TBL_PROP.forEach(function (prop, idx) {
      var d = Math.abs(prop - curProp);
      if (d < bestDiff) { bestDiff = d; nearest = idx; }
    });
    TBL_PROP.forEach(function (prop, idx) {
      html += "<tr" + (idx === nearest ? ' class="is-now"' : "") + "><td>" + shortWon(prop) + "</td>";
      TBL_INCOME.forEach(function (inc) {
        var r = HI.region({ bizIncome: inc, propertyTax: prop, forceFinancial: false });
        html += '<td class="num">' + won(r.total) + "</td>";
      });
      html += "</tr>";
    });
    tb.innerHTML = html;
    var note = $("#tbl-region-note");
    if (note) {
      note.textContent = "지금 입력한 재산 과세표준과 가장 가까운 행을 강조했습니다. 소득은 사업소득(100% 반영) 기준이고, 장기요양보험료를 포함한 월 합계입니다.";    }
    var thHead = $("#tbl-region-head");
    if (thHead) {
      thHead.innerHTML = "<th>재산 과세표준</th>" + TBL_INCOME.map(function (v) {
        return '<th>소득 ' + (v === 0 ? "0" : shortWon(v)) + "</th>";
      }).join("");
    }

    var tb2 = $("#tbl-cont");
    if (!tb2) return;
    var pays = [2500000, 3000000, 4000000, 5000000, 7000000];
    var baseRegion = HI.region(cur);
    var curPay = val("#c-avgpay");
    var h2 = "";
    pays.forEach(function (pay) {
      var c = HI.continuation({ avgPay: pay, extraIncome: cur.otherIncome ? 0 : 0 });
      var diff = c.total - baseRegion.total;
      h2 += "<tr" + (pay === curPay ? ' class="is-now"' : "") + "><td>" + won(pay) + "원</td>" +
        '<td class="num">' + won(c.total) + "</td>" +
        '<td class="num">' + won(baseRegion.total) + "</td>" +
        '<td class="num">' + (diff === 0 ? "0" : (diff > 0 ? "+" + won(diff) : "−" + won(-diff))) + "</td>" +
        '<td class="num ' + (diff < 0 ? "is-win" : "") + '">' + (diff > 0 ? "지역" : diff < 0 ? "임의계속" : "같음") + "</td></tr>";
    });
    tb2.innerHTML = h2;
    var n2 = $("#tbl-cont-note");
    if (n2) {
      n2.textContent = "차액은 임의계속 − 지역입니다(−면 임의계속이 그만큼 적음). 지역가입자 금액은 지금 입력한 소득·재산(월 " + won(baseRegion.total) + "원) 기준이고, 보수 외 소득은 넣지 않았습니다.";
    }
  }

  function shortWon(v) {
    if (v >= 100000000) {
      var eok = v / 100000000;
      return (Number.isInteger(eok) ? eok : eok.toFixed(1)) + "억";
    }
    return won(Math.round(v / 10000)) + "만";
  }

  /* ---------------------------------------------------------------- 등급표 */
  function renderGradeTable() {
    var tb = $("#tbl-grades");
    var tbm = $("#tbl-grades-m");
    if (!tb && !tbm) return;
    var html = "", htmlM = "";
    for (var i = 0; i < 30; i++) {
      var a = HI.GRADES[i], b = HI.GRADES[i + 30];
      html += "<tr><td>" + (i + 1) + "</td><td>" + gradeRange(i) + '</td><td class="num">' + a[1] + "</td>" +
        "<td>" + (i + 31) + "</td><td>" + gradeRange(i + 30) + '</td><td class="num">' + b[1] + "</td></tr>";
    }
    if (tb) tb.innerHTML = html;
    if (tbm) {
      for (var j = 0; j < 60; j++) {
        htmlM += "<tr><td>" + (j + 1) + "</td><td>" + gradeRange(j) + '</td><td class="num">' + HI.GRADES[j][1] + "</td></tr>";
      }
      tbm.innerHTML = htmlM;
    }
  }
  function gradeRange(i) {
    var up = HI.GRADES[i][0];
    var lo = i === 0 ? 0 : HI.GRADES[i - 1][0];
    if (up === Infinity) return won(lo) + "만 초과";
    if (i === 0) return "0 초과 ~ " + won(up) + "만 이하";
    return won(lo) + "만 초과 ~ " + won(up) + "만 이하";
  }

  /* ---------------------------------------------------------------- 프리셋 */
  var PRESETS = {
    p1: {
      tab: "compare",
      apply: function () {
        setVal("#c-avgpay", 4000000); setVal("#c-extra", 0);
        $("#c-365").checked = true; $("#c-depok").checked = false;
        setVal("#c-prop", 200000000); setVal("#c-biz", 0); setVal("#c-interest", 0);
        setVal("#c-dividend", 0); setVal("#c-other", 0); setVal("#c-work", 0); setVal("#c-pension", 0);
        setVal("#c-deposit", 0); setVal("#c-rent", 0); setVal("#c-debt", 0);
        $("#c-farm").checked = false;
        setVal("#r-prop", 200000000); setVal("#r-biz", 0); setVal("#r-interest", 0);
        setVal("#r-dividend", 0); setVal("#r-other", 0); setVal("#r-work", 0); setVal("#r-pension", 0);
      }
    },
    p2: {
      tab: "dep",
      apply: function () {
        setSel("#d-rel", "parent"); $("#d-same").checked = false;
        setVal("#d-age", 68); $("#d-married").checked = true;
        $("#d-disabled").checked = false; $("#d-bizreg").checked = false;
        $("#d-rental").checked = false;
        setVal("#d-biz", 0); setVal("#d-interest", 3000000); setVal("#d-dividend", 0);
        setVal("#d-work", 0); setVal("#d-pension", 9000000); setVal("#d-other", 0);
        setVal("#d-prop", 300000000);
        $("#d-spouse-income").checked = true; $("#d-support").checked = true;
      }
    },
    p3: {
      tab: "dep",
      apply: function () {
        setSel("#d-rel", "parent"); $("#d-same").checked = false;
        setVal("#d-age", 70); $("#d-married").checked = true;
        $("#d-disabled").checked = false; $("#d-bizreg").checked = false;
        $("#d-rental").checked = false;
        setVal("#d-biz", 0); setVal("#d-interest", 0); setVal("#d-dividend", 0);
        setVal("#d-work", 0); setVal("#d-pension", 12000000); setVal("#d-other", 0);
        setVal("#d-prop", 600000000);
        $("#d-spouse-income").checked = true; $("#d-support").checked = true;
        setVal("#r-prop", 600000000); setVal("#r-pension", 12000000);
      }
    },
    p4: {
      tab: "region",
      apply: function () {
        setVal("#r-biz", 30000000); setVal("#r-interest", 0); setVal("#r-dividend", 0);
        setVal("#r-other", 0); setVal("#r-work", 0); setVal("#r-pension", 0);
        setVal("#r-prop", 150000000); setVal("#r-deposit", 0); setVal("#r-rent", 0);
        setVal("#r-debt", 0); $("#r-farm").checked = false;
        $("#r-propmode").value = "tax"; syncPropMode("r");
      }
    },
    p5: {
      tab: "compare",
      apply: function () {
        setVal("#c-avgpay", 4000000); setVal("#c-extra", 0);
        $("#c-365").checked = true; $("#c-depok").checked = false;
        setVal("#c-prop", 800000000); setVal("#c-biz", 0); setVal("#c-interest", 0);
        setVal("#c-dividend", 0); setVal("#c-other", 0); setVal("#c-work", 0); setVal("#c-pension", 0);
        setVal("#c-deposit", 0); setVal("#c-rent", 0); setVal("#c-debt", 0);
        $("#c-farm").checked = false;
      }
    }
  };

  function setVal(sel, v) {
    var el = $(sel);
    if (!el) return;
    el.value = v ? won(v) : "";
  }
  function setSel(sel, v) {
    var el = $(sel);
    if (el) el.value = v;
  }

  function syncPropMode(p) {
    var mode = $("#" + p + "-propmode").value;
    $("#" + p + "-prop-wrap").hidden = mode === "price";
    $("#" + p + "-price-wrap").hidden = mode !== "price";
  }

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

  /* ---------------------------------------------------------------- 초기화 */
  function renderAll() {
    renderDep();
    renderRegion();
    renderCompare();
    renderTables();
  }

  document.addEventListener("DOMContentLoaded", function () {
    renderGradeTable();

    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { showTab(b.dataset.pane); });
    });
    $$(".chip[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        var pr = PRESETS[b.dataset.preset];
        if (!pr) return;
        pr.apply();
        showTab(pr.tab);
        renderAll();
        $$(".chip[data-preset]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        var ws = $("#calc");
        if (window.innerWidth <= 900) {
          var out = $("#pane-" + pr.tab + " .calc__out");
          if (out) {
            setTimeout(function () {
              out.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 60);
            return;
          }
        }
        if (ws) ws.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    $$("input.ipt--num").forEach(function (el) {
      el.addEventListener("input", function () { comma(this); renderAll(); });
      el.addEventListener("blur", function () { comma(this); renderAll(); });
    });
    $$("input[type=checkbox]").forEach(function (el) {
      el.addEventListener("change", renderAll);
    });
    $$("select").forEach(function (el) {
      el.addEventListener("change", function () {
        if (this.id === "r-propmode") syncPropMode("r");
        if (this.id === "c-propmode") syncPropMode("c");
        renderAll();
      });
    });

    ["r", "c"].forEach(function (p) { syncPropMode(p); });

    /* ② → ③ 값 복사 */
    var imp = $("#c-import");
    if (imp) {
      imp.addEventListener("click", function () {
        ["biz", "interest", "dividend", "other", "work", "pension", "prop", "deposit", "rent", "debt"].forEach(function (k) {
          var from = $("#r-" + k), to = $("#c-" + k);
          if (from && to) to.value = from.value;
        });
        $("#c-farm").checked = $("#r-farm").checked;
        $("#c-propmode").value = $("#r-propmode").value;
        syncPropMode("c");
        renderAll();
      });
    }

    /* 복사 버튼 */
    function bindCopy(sel, label) {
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
    bindCopy("#d-copy");
    bindCopy("#r-copy");
    bindCopy("#c-copy");

    renderAll();
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__HI = {
    grades: HI.GRADES,
    constants: {
      rateHi: HI.RATE_HI, rateLtc: HI.RATE_LTC, pointWon: HI.POINT_WON,
      baseDeduct: HI.BASE_DEDUCT, minPremium: HI.MIN_PREMIUM, maxPremium: HI.MAX_PREMIUM,
      depIncomeLimit: HI.DEP_INCOME_LIMIT, depBizLimit: HI.DEP_BIZ_LIMIT,
      depPropMain: HI.DEP_PROP_MAIN, depPropHigh: HI.DEP_PROP_HIGH,
      depPropHighIncome: HI.DEP_PROP_HIGH_INCOME, depSibProp: HI.DEP_SIB_PROP,
      depFinSep: HI.DEP_FIN_SEP, extraLimit: HI.EXTRA_LIMIT
    },
    gradeOf: HI.gradeOf,
    region: HI.region,
    dependent: HI.dependent,
    continuation: HI.continuation,
    employee: HI.employee,
    compare: HI.compare
  };
})();
