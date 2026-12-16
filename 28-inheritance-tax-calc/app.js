/* 2026 상속세 계산기 — 총상속재산·차감항목(채무·공과금·장례비), 10년/5년 사전증여 가산,
   기초공제·인적공제·일괄공제, 배우자 상속공제(최소 5억·법정지분·30억 한도), 금융재산 상속공제,
   동거주택 상속공제(6억 한도), 상속공제 종합한도, 감정평가수수료, 5단계 누진세율,
   세대생략 할증(30%·40%, 대습상속 배제), 증여세액공제, 신고세액공제 3%, 분납·연부연납.

   근거: 상속세 및 증여세법(2026. 1. 2. 시행)
         ·제13조(과세가액, 사전증여 10년·5년)·제14조(채무·공과금·장례비)
         ·제18조(기초공제)·제19조(배우자 상속공제)·제20조(그 밖의 인적공제)
         ·제21조(일괄공제)·제22조(금융재산 상속공제)·제23조의2(동거주택 상속공제)
         ·제24조(공제 적용의 한도)·제25조(감정평가수수료)·제26조(세율)·제27조(세대생략 할증)
         ·제28조(증여세액공제)·제55조(과세최저한)·제69조(신고세액공제)·제70조(분납)·제71조(연부연납)
         ·시행령 제9조(장례비)·제17조(배우자 공제)·제20조의3(감정평가수수료)·제66조(분납)

   금액은 모두 원 단위 정수. 세액은 1원 미만을 버린다.
   100% 브라우저 로컬 처리 — 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var IT = {};

  /* ---------------------------------------------------- 세율 5단계
     과세표준 상한 / 세율(BP) / 누진공제(원) — 상증세법 제26조 */
  IT.BRACKETS = [
    { up: 100000000, rateBP: 1000, prog: 0 },
    { up: 500000000, rateBP: 2000, prog: 10000000 },
    { up: 1000000000, rateBP: 3000, prog: 60000000 },
    { up: 3000000000, rateBP: 4000, prog: 160000000 },
    { up: Infinity, rateBP: 5000, prog: 460000000 }
  ];

  IT.bracket = function (base) {
    for (var i = 0; i < IT.BRACKETS.length; i++) {
      if (base <= IT.BRACKETS[i].up) return IT.BRACKETS[i];
    }
    return IT.BRACKETS[IT.BRACKETS.length - 1];
  };

  /* ---------------------------------------------------- 정수 연산 helpers
     BigInt로 곱·나눗셈을 정확히 계산해 큰 금액에서도 부동소수점 오차가 없다. */
  var MONEY_MAX = 100000000000000; /* 100조 원 */
  function nonNegInt(v) {
    var n = Math.floor(Number(v));
    if (!isFinite(n) || n < 0) return 0;
    return n > MONEY_MAX ? MONEY_MAX : n;
  }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v));
    if (!isFinite(n)) n = lo;
    return n < lo ? lo : n > hi ? hi : n;
  }
  function bdiv(a, d) {
    if (d <= 0) return 0;
    return Number(BigInt(Math.max(0, Math.floor(a))) / BigInt(Math.floor(d)));
  }
  function bmuldiv(a, b, d) {
    if (d <= 0) return 0;
    return Number(BigInt(Math.max(0, Math.floor(a))) * BigInt(Math.max(0, Math.floor(b))) / BigInt(Math.floor(d)));
  }
  function divFloor(a, d) { return bdiv(a, d); }
  function mulDivFloor(a, b, d) { return bmuldiv(a, b, d); }
  function floor0(x) { return x > 0 ? Math.floor(x) : 0; }

  IT.divFloor = divFloor;
  IT.mulDivFloor = mulDivFloor;

  var SPOUSE_MODES = ["legal", "min", "manual"];

  /* ---------------------------------------------------- 입력 정규화 */
  IT.norm = function (raw) {
    raw = raw || {};
    var minorAges = [];
    if (Object.prototype.toString.call(raw.minorAges) === "[object Array]") {
      for (var k = 0; k < raw.minorAges.length; k++) {
        var a = Math.floor(Number(raw.minorAges[k]));
        if (isFinite(a) && a >= 0 && a <= 18) minorAges.push(a);
      }
    } else if (typeof raw.minorAges === "string") {
      var parts = raw.minorAges.split(/[^0-9]+/);
      for (var j = 0; j < parts.length; j++) {
        if (!parts[j]) continue;
        var b = parseInt(parts[j], 10);
        if (b >= 0 && b <= 18) minorAges.push(b);
      }
    }
    if (minorAges.length > 12) minorAges = minorAges.slice(0, 12);

    var children = clampInt(raw.children, 0, 12);
    if (minorAges.length > children) children = minorAges.length;

    var spouse = !!raw.spouse;
    var parentsHeir = !!raw.parentsHeir && children === 0;
    var spouseOnly = spouse && children === 0 && !parentsHeir;

    var debt = nonNegInt(raw.debt);
    var financialDebt = nonNegInt(raw.financialDebt);
    if (financialDebt > debt) financialDebt = debt;

    var priorHeir = nonNegInt(raw.priorHeir);
    var priorOther = nonNegInt(raw.priorOther);
    var priorTotal = priorHeir + priorOther;
    var priorDeduct = nonNegInt(raw.priorDeduct);
    if (priorDeduct > priorTotal) priorDeduct = priorTotal;

    var spouseMode = SPOUSE_MODES.indexOf(raw.spouseMode) >= 0 ? raw.spouseMode : "legal";

    return {
      realEstate: nonNegInt(raw.realEstate),
      financial: nonNegInt(raw.financial),
      other: nonNegInt(raw.other),
      deemed: nonNegInt(raw.deemed),

      debt: debt,
      financialDebt: financialDebt,
      taxes: nonNegInt(raw.taxes),
      funeralActual: nonNegInt(raw.funeralActual),
      burial: nonNegInt(raw.burial),

      priorHeir: priorHeir,
      priorOther: priorOther,
      priorTotal: priorTotal,
      priorDeduct: priorDeduct,
      priorPaid: nonNegInt(raw.priorPaid),

      bequest: nonNegInt(raw.bequest),
      renounced: nonNegInt(raw.renounced),

      spouse: spouse,
      children: children,
      minorAges: minorAges,
      elderly: clampInt(raw.elderly, 0, 12),
      disabledCount: clampInt(raw.disabledCount, 0, 12),
      disabledLife: clampInt(raw.disabledLife, 0, 100),
      parentsHeir: parentsHeir,
      spouseOnly: spouseOnly,
      nonResident: !!raw.nonResident,

      spouseMode: spouseMode,
      spouseActual: nonNegInt(raw.spouseActual),
      spousePriorBase: nonNegInt(raw.spousePriorBase),

      cohabit: !!raw.cohabit,
      cohabitValue: nonNegInt(raw.cohabitValue),
      appraisalFee: nonNegInt(raw.appraisalFee),
      report: raw.report !== false,

      skip: !!raw.skip,
      skipAmount: nonNegInt(raw.skipAmount),
      skipMinor: !!raw.skipMinor,
      skipSub: !!raw.skipSub
    };
  };

  /* ---------------------------------------------------- 계산 */
  IT.calc = function (raw) {
    var i = IT.norm(raw);
    var out = { input: i };

    /* 1) 총상속재산가액 */
    out.totalEstate = i.realEstate + i.financial + i.other + i.deemed;

    /* 2) 차감항목 — 일반 장례비는 증빙과 무관하게 500만~1,000만 원, 봉안시설은 500만 원 한도 (영 제9조) */
    out.generalFuneral = Math.min(10000000, Math.max(5000000, i.funeralActual));
    out.burialDed = Math.min(5000000, i.burial);
    out.funeralTotal = out.generalFuneral + out.burialDed;
    out.deductible = i.debt + i.taxes + out.funeralTotal;
    var netRaw = out.totalEstate - out.deductible;
    out.netEstate = Math.max(0, netRaw);
    out.deductExcess = Math.max(0, -netRaw);

    /* 3) 사전증여 가산 — 상속인 10년, 상속인 외 5년 (제13조) */
    out.priorTotal = i.priorTotal;
    out.taxableValue = out.netEstate + out.priorTotal;
    /* 상증세법 제24조·제28조의 "가산한 증여재산의 과세표준" = 증여재산가액 − 증여재산공제 등 */
    out.priorTaxBase = Math.max(0, out.priorTotal - i.priorDeduct);
    out.priorOther = i.priorOther;
    out.priorHeir = i.priorHeir;

    /* 4) 인적공제 (제20조) — 배우자는 자녀·미성년·연로자 공제 대상에서 제외, 장애인 공제는 포함 */
    out.childDed = i.children * 50000000;
    out.minorDed = 0;
    for (var m = 0; m < i.minorAges.length; m++) {
      out.minorDed += 10000000 * (19 - i.minorAges[m]);
    }
    out.elderlyDed = i.elderly * 50000000;
    out.disabledDed = i.disabledCount * 10000000 * i.disabledLife;
    out.personalDed = out.childDed + out.minorDed + out.elderlyDed + out.disabledDed;

    /* 기초공제(2억) vs 일괄공제(5억) — 제18조·제21조
       비거주자 사망: 기초공제 2억만. 배우자 단독상속: 일괄공제 배제, 기초+인적만. */
    out.baseAndPersonal = 200000000 + out.personalDed;
    if (i.nonResident) {
      out.basicChosen = 200000000;
      out.basicKind = "basic";
    } else if (i.spouseOnly) {
      out.basicChosen = out.baseAndPersonal;
      out.basicKind = "basic";
    } else if (out.baseAndPersonal >= 500000000) {
      out.basicChosen = out.baseAndPersonal;
      out.basicKind = "personal";
    } else {
      out.basicChosen = 500000000;
      out.basicKind = "lump";
    }
    out.basicKindCode = out.basicKind;
    out.spouseOnly = i.spouseOnly;
    out.nonResident = i.nonResident;

    /* 5) 배우자 상속공제 (제19조) */
    out.shareNum = 0;
    out.shareDen = 1;
    out.spouseDed = 0;
    out.spouseLimit = 0;
    out.spouseCapBase = 0;
    out.spouseActual = 0;
    out.estateForHeirs = Math.max(0, out.netEstate - i.bequest);
    if (i.spouse && !i.nonResident) {
      if (i.children > 0) { out.shareNum = 3; out.shareDen = 3 + 2 * i.children; }
      else if (i.parentsHeir) { out.shareNum = 3; out.shareDen = 5; }
      else { out.shareNum = 1; out.shareDen = 1; }

      out.legalActual = mulDivFloor(out.estateForHeirs, out.shareNum, out.shareDen);
      /* 한도금액 = (상속재산가액 − 유증 + 10년 내 상속인 증여) × 법정상속분 − 배우자 사전증여 과세표준 */
      out.spouseCapBase = out.estateForHeirs + i.priorHeir;
      var capByLegal = mulDivFloor(out.spouseCapBase, out.shareNum, out.shareDen) - i.spousePriorBase;
      if (capByLegal < 0) capByLegal = 0;
      if (capByLegal > 30000000000) capByLegal = 30000000000;
      out.spouseLimit = capByLegal;

      if (i.spouseMode === "manual") out.spouseActual = i.spouseActual;
      else if (i.spouseMode === "min") out.spouseActual = 0;
      else out.spouseActual = out.legalActual;

      var candidate = Math.min(out.spouseActual, out.spouseLimit, 30000000000);
      /* 실제 상속가액이 없거나 5억 미만이면 5억, 한도액이 5억 미만이어도 최소 5억 (제19조④) */
      out.spouseDed = Math.max(500000000, candidate);
    }

    /* 6) 금융재산 상속공제 (제22조) */
    out.financialNet = Math.max(0, i.financial - i.financialDebt);
    if (i.nonResident || out.financialNet <= 0) {
      out.financialDed = 0;
    } else if (out.financialNet <= 20000000) {
      out.financialDed = out.financialNet;
    } else if (out.financialNet <= 100000000) {
      out.financialDed = 20000000;
    } else {
      var fin = mulDivFloor(out.financialNet, 20, 100);
      out.financialDed = Math.min(200000000, fin);
    }

    /* 7) 동거주택 상속공제 (제23조의2) — 담보채무 차감 후 주택가액의 100%, 6억 한도 */
    out.cohabitDed = (i.cohabit && !i.nonResident) ? Math.min(600000000, i.cohabitValue) : 0;

    /* 8) 상속공제 합계와 종합한도 (제24조) */
    out.dedBeforeCap = out.basicChosen + out.spouseDed + out.financialDed + out.cohabitDed;
    var dedLimit = out.taxableValue - i.bequest - i.renounced;
    if (out.taxableValue > 500000000) dedLimit -= out.priorTaxBase;
    if (dedLimit < 0) dedLimit = 0;
    out.dedLimit = dedLimit;
    out.dedSum = Math.min(out.dedBeforeCap, dedLimit);
    out.dedCut = out.dedBeforeCap - out.dedSum;

    /* 9) 감정평가수수료 — 과세표준에서 차감, 합산 500만 원 한도 (제25조, 영 제20조의3) */
    out.appraisalDed = Math.min(5000000, i.appraisalFee);

    /* 10) 과세표준과 과세최저한 (제25조·제55조) */
    out.taxBase = Math.max(0, out.taxableValue - out.dedSum - out.appraisalDed);
    out.belowMinimum = out.taxBase > 0 && out.taxBase < 500000;

    /* 11) 산출세액 (제26조) */
    var br = IT.bracket(out.taxBase);
    out.rateBP = br.rateBP;
    out.prog = br.prog;
    out.tax = (out.taxBase <= 0 || out.belowMinimum)
      ? 0
      : floor0(mulDivFloor(out.taxBase, br.rateBP, 10000) - br.prog);

    /* 12) 세대생략 할증 (제27조) */
    out.skipApplies = i.skip && !i.skipSub;
    out.surchargeBP = 0;
    out.skipPortionTax = 0;
    out.surcharge = 0;
    if (out.skipApplies && i.skipAmount > 0 && out.tax > 0) {
      var denom = Math.max(1, out.taxableValue - i.priorOther);
      var numer = Math.min(i.skipAmount, denom);
      out.skipPortionTax = mulDivFloor(out.tax, numer, denom);
      out.surchargeBP = (i.skipMinor && i.skipAmount > 2000000000) ? 4000 : 3000;
      out.surcharge = mulDivFloor(out.skipPortionTax, out.surchargeBP, 10000);
    }
    out.taxPlusSurcharge = out.tax + out.surcharge;

    /* 13) 증여세액공제 (제28조) — 과세가액 5억 이하이면 적용하지 않음 */
    out.giftCreditEligible = out.taxableValue > 500000000;
    out.giftCreditCap = 0;
    if (out.giftCreditEligible && out.taxBase > 0) {
      out.giftCreditCap = mulDivFloor(out.tax, out.priorTaxBase, out.taxBase);
    }
    out.giftCredit = out.giftCreditEligible ? Math.min(i.priorPaid, out.giftCreditCap, out.tax) : 0;
    out.giftCreditLost = Math.max(0, i.priorPaid - out.giftCredit);

    /* 14) 신고세액공제 3% (제69조) — (산출세액 + 할증 − 증여세액공제)의 3% */
    out.reportBase = Math.max(0, out.taxPlusSurcharge - out.giftCredit);
    out.reportWanted = i.report;
    out.reportCredit = i.report ? mulDivFloor(out.reportBase, 3, 100) : 0;

    /* 15) 납부할 세액 */
    out.due = Math.max(0, out.taxPlusSurcharge - out.giftCredit - out.reportCredit);
    out.effRate = out.taxableValue > 0 ? out.due / out.taxableValue : 0;

    /* 16) 분납 (제70조②, 영 제66조②) · 연부연납 (제71조) */
    out.canSplit = out.due > 10000000;
    if (out.canSplit) {
      out.splitAmount = out.due <= 20000000 ? out.due - 10000000 : mulDivFloor(out.due, 50, 100);
      out.splitFirst = out.due - out.splitAmount;
    } else {
      out.splitAmount = 0;
      out.splitFirst = out.due;
    }
    out.canInstallment = out.due > 20000000;

    return out;
  };

  /* ---------------------------------------------------- 이름표 */
  IT.rateLabel = function (r) {
    return (r.rateBP / 100) + "%" + (r.prog ? " · 누진공제 " + (r.prog / 10000).toLocaleString("ko-KR") + "만 원" : "");
  };

  if (typeof window !== "undefined") window.IT = IT;
  if (typeof module !== "undefined" && module.exports) module.exports = IT;
  if (typeof document === "undefined") return;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { spouseMode: "legal" };
  var lastText = "";

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), sign = n < 0 ? "−" : "";
    if (abs === 0) return "0원";
    if (abs < 10000) return sign + abs.toLocaleString("ko-KR") + "원";
    var jo = Math.floor(abs / 1000000000000);
    var eok = Math.floor((abs % 1000000000000) / 100000000);
    var man = Math.floor((abs % 100000000) / 10000);
    var rest = abs % 10000;
    var s = sign;
    if (jo > 0) s += jo.toLocaleString("ko-KR") + "조 ";
    if (eok > 0) s += eok.toLocaleString("ko-KR") + "억";
    if (man) s += (s && s !== sign ? " " : "") + man.toLocaleString("ko-KR") + "만";
    if (rest) s += " " + rest.toLocaleString("ko-KR") + "원";
    return s + (rest ? "" : " 원");
  }
  function wonMan(n) { return Math.round(n / 10000).toLocaleString("ko-KR"); }
  function pct(v, digits) {
    var d = digits == null ? 0 : digits;
    return (v * 100).toFixed(d).replace(/\.0+$/, "") + "%";
  }
  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }
  function row(k, s, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (s ? "<small>" + s + "</small>" : "") + '</span><span class="kv__v' +
      (cls === "kv__row--minus" ? " is-minus" : "") + '">' + v + "</span></div>";
  }

  function parseAges(text) {
    var out = [];
    String(text || "").split(/[^0-9]+/).forEach(function (t) {
      if (!t) return;
      var a = parseInt(t, 10);
      if (a >= 0 && a <= 18) out.push(a);
    });
    return out;
  }

  function read() {
    return {
      realEstate: num($("#realty").value),
      financial: num($("#financial").value),
      other: num($("#other").value),
      deemed: num($("#deemed").value),

      debt: num($("#debt").value),
      financialDebt: num($("#financial-debt").value),
      taxes: num($("#taxes").value),
      funeralActual: num($("#funeral").value),
      burial: num($("#burial").value),

      priorHeir: num($("#prior-heir").value),
      priorOther: num($("#prior-other").value),
      priorDeduct: num($("#prior-deduct").value),
      priorPaid: num($("#prior-paid").value),
      bequest: num($("#bequest").value),
      renounced: num($("#renounced").value),

      spouse: $("#spouse").checked,
      children: num($("#children").value),
      minorAges: parseAges($("#minor-ages").value),
      elderly: num($("#elderly").value),
      disabledCount: num($("#disabled").value),
      disabledLife: num($("#disabled-life").value),
      parentsHeir: $("#parents-heir").checked,
      nonResident: $("#nonresident").checked,

      spouseMode: state.spouseMode,
      spouseActual: num($("#spouse-actual").value),
      spousePriorBase: num($("#spouse-prior").value),

      cohabit: $("#cohabit").checked,
      cohabitValue: num($("#cohabit-value").value),
      appraisalFee: num($("#appraisal").value),
      report: $("#report").checked,

      skip: $("#skip").checked,
      skipAmount: num($("#skip-amount").value),
      skipMinor: $("#skip-minor").checked,
      skipSub: $("#skip-sub").checked
    };
  }

  function syncControls(inp) {
    var noChildSpouse = inp.spouse && inp.children === 0 && inp.minorAges.length === 0;
    $("#parents-wrap").hidden = !noChildSpouse;
    if (!noChildSpouse) $("#parents-heir").checked = false;

    $("#spouse-wrap").hidden = !inp.spouse;
    $("#spouse-actual-wrap").hidden = !inp.spouse || state.spouseMode !== "manual";
    $("#spouse-prior-wrap").hidden = !inp.spouse;

    $("#cohabit-value-wrap").hidden = !inp.cohabit;
    $("#disabled-life-wrap").hidden = inp.disabledCount === 0;

    $("#skip-fields").hidden = !inp.skip;
  }

  /* ---------------------------------------------------- 비교 계산 */
  function cell(estate, spouseAlive, children) {
    return IT.calc({
      realEstate: estate,
      spouse: spouseAlive,
      children: children,
      report: true
    });
  }

  var CMP_AMOUNTS = [
    { v: 500000000, k: "5억" },
    { v: 1000000000, k: "10억" },
    { v: 1500000000, k: "15억" },
    { v: 2000000000, k: "20억" },
    { v: 3000000000, k: "30억" },
    { v: 5000000000, k: "50억" }
  ];

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var r = IT.calc(inp);

    syncControls(inp);

    /* 확인 메시지 */
    var msgs = [];
    if (!inp.realEstate && !inp.financial && !inp.other && !inp.deemed && !inp.priorHeir && !inp.priorOther) {
      msgs.push("상속재산이나 사전증여를 하나 이상 넣어야 세금이 계산됩니다.");
    }
    if (r.input.spouse && inp.nonResident) {
      msgs.push("피상속인이 비거주자이면 기초공제 2억 원만 적용되고 배우자·인적·일괄·금융재산·동거주택 공제는 적용되지 않습니다.");
    }
    if (r.spouseOnly) {
      msgs.push("배우자 단독 상속이라 일괄공제 5억 원을 쓰지 못하고 기초공제 2억 원 + 인적공제만 적용됩니다.");
    }
    if (inp.spouse && state.spouseMode === "legal" && r.spouseDed > 0) {
      msgs.push("배우자 상속공제는 법정상속지분 한도(" + wonKo(r.spouseLimit) + ")와 실제 상속가액 중 적은 금액에 최소 5억 원을 보장한 " + wonKo(r.spouseDed) + "입니다. 실제 협의분할과 다르면 ‘직접 입력’으로 바꿔 보세요.");
    }
    if (inp.spouse && r.spouseLimit < 500000000 && r.spouseDed === 500000000) {
      msgs.push("배우자 공제 한도금액이 5억 원보다 작게 계산됐지만 최소 5억 원이 보장됩니다(상증세법 제19조④).");
    }
    if (inp.spouse && inp.spouseMode === "manual" && inp.spouseActual === 0) {
      msgs.push("배우자가 실제 상속받은 금액이 없거나 5억 원 미만이면 5억 원을 공제합니다(제19조④).");
    }
    if (inp.priorPaid > 0 && !r.giftCreditEligible) {
      msgs.push("상속세 과세가액이 5억 원 이하이면 증여세액공제를 적용하지 않습니다(제28조① 단서).");
    } else if (r.giftCreditLost > 0) {
      msgs.push("기납부 증여세액 중 " + won(r.giftCreditLost) + "원은 증여세액공제 한도(산출세액 × 사전증여 과세표준 ÷ 과세표준)를 넘어 반영되지 않았습니다.");
    }
    if (r.dedCut > 0) {
      msgs.push("상속공제 종합한도(제24조) 때문에 " + won(r.dedCut) + "원의 공제가 잘렸습니다. 유증·상속포기·사전증여가 있으면 한도가 줄어듭니다.");
    }
    if (inp.cohabit && inp.cohabitValue === 0) {
      msgs.push("동거주택 가액(담보채무 차감 후)을 넣어야 동거주택 상속공제가 계산됩니다.");
    }
    if (inp.cohabit && inp.cohabitValue > 600000000) {
      msgs.push("동거주택 상속공제는 주택가액의 100% 중 6억 원이 한도입니다.");
    }
    if (inp.disabledCount > 0 && inp.disabledLife === 0) {
      msgs.push("장애인 상속인의 기대여명 연수를 넣어야 장애인 공제가 계산됩니다.");
    }
    if (inp.skip && !inp.skipSub && inp.skipAmount === 0) {
      msgs.push("세대생략 상속인이 받는 상속재산가액을 넣어야 30% 할증이 계산됩니다.");
    }
    if (inp.skip && inp.skipSub) {
      msgs.push("대습상속(자녀가 먼저 사망해 손자녀가 대신 상속)은 세대생략 할증을 적용하지 않습니다.");
    }
    if (inp.funeralActual > 0 && inp.funeralActual < 5000000) {
      msgs.push("일반 장례비는 실제 지출이 500만 원보다 적어도 500만 원을 공제합니다.");
    }
    if (inp.funeralActual > 10000000) {
      msgs.push("일반 장례비 공제는 증빙이 있어도 1,000만 원이 한도입니다.");
    }
    if (inp.burial > 5000000) {
      msgs.push("봉안시설·자연장지 사용 비용은 500만 원이 한도입니다.");
    }
    if (inp.appraisalFee > 5000000) {
      msgs.push("감정평가 수수료 공제는 합산 500만 원이 한도입니다(시행령 제20조의3).");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    var big = $("#rbig"), sub = $("#rsub"), kv = "";
    var hasAny = inp.realEstate || inp.financial || inp.other || inp.deemed || inp.priorHeir || inp.priorOther;

    if (!hasAny) {
      big.innerHTML = "—<small>원</small>";
      sub.innerHTML = "상속재산과 상속인 구성을 넣으면 <b>낼 상속세</b>가 나옵니다.";
      $("#rkv").innerHTML =
        row("총상속재산가액", "부동산 + 금융 + 기타 + 간주", "—") +
        row("상속세 과세가액", "차감항목·사전증여 반영", "—") +
        row("상속공제", "일괄 5억 · 배우자 · 금융 · 동거주택", "—") +
        row("과세표준", "과세가액 − 상속공제 − 감정평가수수료", "—");
      $("#rnote").textContent = "입력값은 브라우저 안에서만 계산되고 어디에도 전송되지 않습니다.";
      $("#verdict").innerHTML = "상속재산과 <b>상속인 구성을</b> 넣으면 세금이 나옵니다.";
      $("#verdict-n").textContent = "같은 15억 아파트라도 배우자와 자녀 2명이 함께 상속하면 약 590만 원, 배우자 없이 자녀 2명만 상속하면 약 2억 3,135만 원입니다.";
      lastText = "";
      renderTables(r, false);
      return;
    }

    /* 큰 숫자 */
    if (r.due === 0) {
      big.innerHTML = "0<small>원</small>";
      if (r.belowMinimum) {
        sub.innerHTML = "과세표준이 <b>" + won(r.taxBase) + "원</b>으로 50만 원 미만이라 상속세를 부과하지 않습니다(상증세법 제55조②).";
      } else if (r.taxBase === 0) {
        sub.innerHTML = "상속공제 <b>" + wonKo(r.dedSum) + "</b> 등으로 과세표준이 0원입니다.";
      } else {
        sub.innerHTML = "세액공제로 낼 세금이 0원입니다.";
      }
    } else {
      big.innerHTML = won(r.due) + "<small>원</small>";
      sub.innerHTML = "산출세액 <b>" + won(r.tax) + "원</b>" +
        (r.surcharge ? " + 세대생략 할증 " + won(r.surcharge) + "원" : "") +
        (r.giftCredit ? " − 증여세액공제 " + won(r.giftCredit) + "원" : "") +
        (r.reportCredit ? " − 신고세액공제 " + won(r.reportCredit) + "원" : "") +
        " · 과세가액 대비 <b>" + pct(r.effRate, 2) + "</b>";
    }

    /* 단계별 */
    kv += row("부동산", "시가 기준", won(inp.realEstate) + " 원");
    if (inp.financial) kv += row("금융재산", "예적금·주식 등", won(inp.financial) + " 원");
    if (inp.other) kv += row("기타재산", "차량·회원권 등", won(inp.other) + " 원");
    if (inp.deemed) kv += row("간주상속재산", "사망보험금·퇴직금 등", won(inp.deemed) + " 원");
    kv += row("총상속재산가액", "합계", won(r.totalEstate) + " 원", "kv__row--sum");

    if (inp.debt) kv += row("피상속인 채무", "대출금·전세보증금 반환채무 등", "−" + won(inp.debt) + " 원");
    if (inp.taxes) kv += row("공과금", "피상속인 납부의무 세금 등", "−" + won(inp.taxes) + " 원");
    kv += row("장례비용", "일반 " + won(r.generalFuneral) + (r.burialDed ? " + 봉안·자연장지 " + won(r.burialDed) : "") + " (최소 500만)", "−" + won(r.funeralTotal) + " 원");
    if (r.priorTotal) kv += row("사전증여 가산", "상속인 10년 " + won(inp.priorHeir) + " · 상속인 외 5년 " + won(inp.priorOther), "+" + won(r.priorTotal) + " 원");
    kv += row("상속세 과세가액", "총상속재산 − 차감 + 사전증여", won(r.taxableValue) + " 원", "kv__row--sum");

    var basicNote = r.basicKind === "lump" ? "일괄공제 5억 (기초+인적 " + wonKo(r.baseAndPersonal) + "보다 큼)"
      : r.basicKind === "personal" ? "기초공제 2억 + 인적공제 " + wonKo(r.personalDed) + " (일괄 5억보다 큼)"
      : r.nonResident ? "비거주자 — 기초공제 2억만"
      : "배우자 단독상속 — 기초 2억 + 인적 " + wonKo(r.personalDed);
    kv += row("기초·일괄·인적공제", basicNote, "−" + won(r.basicChosen) + " 원");
    if (inp.spouse) {
      if (r.nonResident) {
        kv += row("배우자 상속공제", "비거주자 사망 — 적용 안 함", "0 원");
      } else {
        var spNote = state.spouseMode === "manual" ? "실제 상속가액 직접 입력"
          : state.spouseMode === "min" ? "최소 5억 보장 선택"
          : "법정지분 " + (r.shareNum / r.shareDen * 100).toFixed(2).replace(/\.00$/, "") + "% 기준 · 한도 " + wonKo(r.spouseLimit);
        kv += row("배우자 상속공제", spNote, "−" + won(r.spouseDed) + " 원");
      }
    }
    if (r.financialDed) kv += row("금융재산 상속공제", "순금융재산 " + wonKo(r.financialNet) + " · " + (r.financialNet > 100000000 ? "20%" : r.financialNet > 20000000 ? "정액 2,000만" : "전액"), "−" + won(r.financialDed) + " 원");
    if (r.cohabitDed) kv += row("동거주택 상속공제", "주택가액 " + wonKo(inp.cohabitValue) + " (6억 한도)", "−" + won(r.cohabitDed) + " 원");
    if (r.dedCut > 0) kv += row("종합한도 초과", "제24조 한도 " + wonKo(r.dedLimit), "−" + won(r.dedCut) + " 원 잘림");
    kv += row("상속공제 합계", "일괄·배우자·금융·동거주택", "−" + won(r.dedSum) + " 원");
    if (r.appraisalDed) kv += row("감정평가수수료", "상속세 신고 목적 · 500만 한도", "−" + won(r.appraisalDed) + " 원");
    kv += row("과세표준", "과세가액 − 상속공제 − 감정평가수수료", won(r.taxBase) + " 원", "kv__row--sum");

    if (r.belowMinimum) {
      kv += row("과세최저한", "과세표준 50만 원 미만", "부과하지 않음");
    } else if (r.taxBase > 0) {
      kv += row("적용 세율", IT.rateLabel(r), (r.rateBP / 100) + "%");
      kv += row("산출세액", "과세표준 × 세율 − 누진공제", won(r.tax) + " 원", "kv__row--total");
      if (inp.skip) {
        if (!r.skipApplies) {
          kv += row("세대생략 할증", "대습상속으로 배제", "0 원");
        } else if (r.surchargeBP) {
          kv += row("세대생략 할증", "손자녀 몫 세액 " + won(r.skipPortionTax) + " × " + (r.surchargeBP / 100) + "%", "+" + won(r.surcharge) + " 원");
        } else {
          kv += row("세대생략 할증", "할증 대상 재산가액 없음", "0 원");
        }
      }
      if (inp.priorPaid > 0 || r.giftCredit > 0) {
        kv += row("증여세액공제", r.giftCreditEligible ? "기납부 증여세 · 한도 " + won(r.giftCreditCap) : "과세가액 5억 이하 — 적용 안 함",
          r.giftCredit ? "−" + won(r.giftCredit) + " 원" : "0 원");
      }
      kv += row("신고세액공제", r.reportWanted ? "기한 내 신고 3%" : "적용 안 함",
        r.reportCredit ? "−" + won(r.reportCredit) + " 원" : "0 원");
      kv += row("납부할 세액", "산출 + 할증 − 세액공제", won(r.due) + " 원", "kv__row--sum");
      kv += row("실효세율", "과세가액 대비", pct(r.effRate, 2));
    }
    $("#rkv").innerHTML = kv;

    /* 납부 안내 */
    var note = $("#rnote");
    if (r.belowMinimum) {
      note.innerHTML = "과세표준 50만 원 미만은 상속세를 부과하지 않습니다. 그래도 신고기한(사망일이 속한 달의 말일부터 6개월) 안에 신고해 두면 공제 이력을 다투지 않습니다.";
    } else if (r.due === 0) {
      note.innerHTML = "낼 세금이 없습니다. 신고기한은 사망일이 속한 달의 말일부터 6개월입니다.";
    } else if (r.canSplit) {
      note.innerHTML = "<b>분납.</b> 납부할 세액이 1,000만 원을 넘어 신고기한에 <b>" + won(r.splitFirst) +
        "원</b>을 내고 나머지 <b>" + won(r.splitAmount) + "원</b>을 납부기한이 지난 뒤 2개월 안에 나눠 낼 수 있습니다." +
        (r.canInstallment ? " 2,000만 원을 넘으므로 담보를 제공하고 <b>최장 10년 연부연납</b>(가산금 부담, 매년 분할액 1,000만 원 초과)도 신청할 수 있습니다." : "");
    } else {
      note.innerHTML = "납부할 세액이 1,000만 원 이하라 분납·연부연납 대상이 아닙니다. 신고기한(사망일이 속한 달의 말일부터 6개월)까지 한 번에 냅니다.";
    }

    /* 판정 문장 */
    var v = $("#verdict"), vn = $("#verdict-n");
    var altNoSpouse = (inp.spouse && !inp.nonResident)
      ? IT.calc(Object.assign({}, inp, { spouse: false }))
      : null;
    if (r.due === 0) {
      v.innerHTML = "상속공제로 <b>낼 세금이 0원</b>입니다. 과세가액 " + wonKo(r.taxableValue) + " 중 공제 " + wonKo(r.dedSum) + "을 적용했습니다.";
      vn.textContent = "상속세는 사망한 분의 재산 전체에 붙으므로, 배우자·자녀 구성과 10년 내 사전증여에 따라 결과가 크게 달라집니다.";
    } else if (r.belowMinimum) {
      v.innerHTML = "과세표준이 <b>" + won(r.taxBase) + "원</b>으로 50만 원에 못 미쳐 <b>세금이 0원</b>입니다.";
      vn.textContent = "과세최저한은 상속공제와 감정평가수수료를 뺀 과세표준에 적용합니다.";
    } else if (inp.spouse && r.spouseOnly) {
      v.innerHTML = "배우자 단독 상속이라 <b>일괄공제 5억 원</b>이 빠지고 기초공제 2억 + 인적공제 " + wonKo(r.personalDed) + "만 적용됐습니다. 낼 세금은 " + wonKo(r.due) + "입니다.";
      vn.textContent = "자녀나 부모가 상속인으로 남아 있으면 일괄공제 5억 원을 쓸 수 있습니다. 자녀 전원이 상속을 포기하면 배우자가 단독상속인이 됩니다(대법원 2023. 3. 23. 전원합의체).";
    } else if (r.surcharge) {
      v.innerHTML = "세대생략 상속인 몫의 산출세액 " + wonKo(r.skipPortionTax) + "에 <b>" + (r.surchargeBP / 100) + "% 할증</b>이 붙어 " + wonKo(r.surcharge) + "이 더해졌습니다. 낼 세금은 " + wonKo(r.due) + "입니다.";
      vn.textContent = "미성년자가 20억 원을 초과해 받으면 40%, 그 밖에는 30%입니다. 대습상속은 할증하지 않습니다(제27조).";
    } else if (r.giftCredit > 0) {
      v.innerHTML = "10년 내 사전증여 " + wonKo(r.priorTotal) + "을 더해 합산 과세했습니다. 산출세액 " + wonKo(r.tax) + "에서 기납부 증여세 " + wonKo(r.giftCredit) + "을 빼 낼 세금은 " + wonKo(r.due) + "입니다.";
      vn.textContent = "증여세액공제 한도는 산출세액 × 사전증여 과세표준 ÷ 상속세 과세표준입니다. 한도를 넘는 기납부세액은 돌려받지 못합니다.";
    } else if (r.dedCut > 0) {
      v.innerHTML = "상속공제 종합한도 때문에 공제 " + wonKo(r.dedCut) + "이 잘려 낼 세금은 " + wonKo(r.due) + "입니다.";
      vn.textContent = "상속인이 아닌 자에게 유증하거나 상속포기로 차순위가 받은 재산, 가산한 사전증여 과세표준은 공제 한도에서 빠집니다(제24조).";
    } else if (altNoSpouse && altNoSpouse.due > r.due) {
      v.innerHTML = "배우자가 함께 상속해 <b>" + wonKo(altNoSpouse.due - r.due) + "원</b>을 덜 냅니다. 배우자 상속공제 " + wonKo(r.spouseDed) + "이 적용됐고, 같은 재산을 자녀만 상속하면 " + wonKo(altNoSpouse.due) + "입니다.";
      vn.textContent = "배우자 공제는 실제 상속가액·법정상속분 한도·30억 중 가장 작은 금액에 최소 5억 원을 보장합니다. 다만 자녀 전원이 상속을 포기해 배우자 단독상속이 되면 일괄공제 5억 원이 빠집니다.";
    } else {
      v.innerHTML = "과세표준 " + wonKo(r.taxBase) + "에 " + (r.rateBP / 100) + "%를 적용하고 신고세액공제 3%를 빼 <b>" + wonKo(r.due) + "</b>입니다.";
      vn.textContent = "상속공제 " + wonKo(r.dedSum) + "이 적용됐습니다. 기한 내 신고하면 산출세액(할증 포함)에서 공제·감면액을 뺀 금액의 3%를 더 줄일 수 있습니다.";
    }

    renderTables(r, true);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 상속세] 총상속재산 " + wonKo(r.totalEstate) + " · 과세가액 " + wonKo(r.taxableValue));
    lines.push("- 차감: 채무 " + wonKo(inp.debt) + " · 공과금 " + wonKo(inp.taxes) + " · 장례비 " + wonKo(r.funeralTotal) +
      (r.priorTotal ? " · 사전증여 가산 " + wonKo(r.priorTotal) : ""));
    lines.push("- 상속공제: " + wonKo(r.dedSum) + " (기초·일괄·인적 " + wonKo(r.basicChosen) +
      (r.spouseDed ? " + 배우자 " + wonKo(r.spouseDed) : "") +
      (r.financialDed ? " + 금융 " + wonKo(r.financialDed) : "") +
      (r.cohabitDed ? " + 동거주택 " + wonKo(r.cohabitDed) : "") + ")");
    if (r.dedCut > 0) lines.push("- 종합한도 초과로 잘린 공제: " + wonKo(r.dedCut));
    if (r.appraisalDed) lines.push("- 감정평가수수료 공제: " + wonKo(r.appraisalDed));
    lines.push("- 과세표준 " + wonKo(r.taxBase) + (r.belowMinimum ? " (과세최저한 미달)" : " · 세율 " + IT.rateLabel(r)));
    lines.push("- 산출세액 " + wonKo(r.tax) +
      (r.surcharge ? " + 세대생략 할증(" + (r.surchargeBP / 100) + "%) " + wonKo(r.surcharge) : "") +
      (r.giftCredit ? " − 증여세액공제 " + wonKo(r.giftCredit) : "") +
      (r.reportCredit ? " − 신고세액공제 " + wonKo(r.reportCredit) : ""));
    lines.push("- 납부할 상속세 " + wonKo(r.due) + " (과세가액 대비 " + pct(r.effRate, 2) + ")");
    if (r.canSplit) lines.push("- 분납: 신고기한 " + wonKo(r.splitFirst) + " + 2개월 내 " + wonKo(r.splitAmount) +
      (r.canInstallment ? " / 연부연납 가능(최장 10년)" : ""));
    lines.push("※ 신고·납부 기한은 사망일이 속한 달의 말일부터 6개월. 참고용 추정치입니다.");
    lastText = lines.join("\n");
  }

  /* ---------------------------------------------------- 비교표: 자산 규모별 */
  function renderTables(r, live) {
    var tb = $("#cmp-body");
    tb.innerHTML = CMP_AMOUNTS.map(function (a) {
      var withSpouse = cell(a.v, true, 2);
      var noSpouse = cell(a.v, false, 2);
      function t(x) { return x.belowMinimum ? "0" : wonMan(x.due); }
      var isNow = live && r && Math.abs(r.totalEstate - a.v) < 1 && r.input.priorTotal === 0 &&
        !r.input.cohabit && r.input.report;
      return "<tr" + (isNow ? ' class="is-now"' : "") + "><td>" + a.k + " 원</td>" +
        '<td class="num">' + t(withSpouse) + "</td>" +
        '<td class="num">' + t(noSpouse) + "</td>" +
        '<td class="num">' + (noSpouse.due - withSpouse.due > 0 ? "+" + wonMan(noSpouse.due - withSpouse.due) : "0") + "</td></tr>";
    }).join("");
  }

  /* ---------------------------------------------------- 이벤트 */
  $$("#seg-spouse button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.spouseMode = b.getAttribute("data-mode");
      $$("#seg-spouse button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });

  ["#realty", "#financial", "#other", "#deemed", "#debt", "#financial-debt", "#taxes", "#funeral", "#burial",
    "#children", "#elderly", "#disabled", "#disabled-life", "#prior-heir", "#prior-other", "#prior-deduct",
    "#prior-paid", "#bequest", "#renounced", "#spouse-actual", "#spouse-prior", "#cohabit-value",
    "#appraisal", "#skip-amount"].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener("input", function () { comma(this); render(); });
  });
  $("#minor-ages").addEventListener("input", function () { render(); });

  ["#spouse", "#parents-heir", "#nonresident", "#cohabit", "#report", "#skip", "#skip-minor", "#skip-sub"].forEach(function (sel) {
    $(sel).addEventListener("change", function () { render(); });
  });

  /* 프리셋 */
  var PRESETS = {
    p1: {
      realEstate: 1000000000, financial: 100000000, other: 0, deemed: 0,
      debt: 0, financialDebt: 0, taxes: 0, funeralActual: 0, burial: 0,
      priorHeir: 0, priorOther: 0, priorDeduct: 0, priorPaid: 0, bequest: 0, renounced: 0,
      spouse: true, children: 2, minorAges: [], elderly: 0, disabledCount: 0, disabledLife: 0,
      parentsHeir: false, nonResident: false,
      spouseMode: "legal", spouseActual: 0, spousePriorBase: 0,
      cohabit: false, cohabitValue: 0, appraisalFee: 0, report: true,
      skip: false, skipAmount: 0, skipMinor: false, skipSub: false
    },
    p2: {
      realEstate: 1500000000, financial: 200000000, other: 0, deemed: 0,
      debt: 0, financialDebt: 0, taxes: 0, funeralActual: 0, burial: 0,
      priorHeir: 0, priorOther: 0, priorDeduct: 0, priorPaid: 0, bequest: 0, renounced: 0,
      spouse: false, children: 2, minorAges: [], elderly: 0, disabledCount: 0, disabledLife: 0,
      parentsHeir: false, nonResident: false,
      spouseMode: "legal", spouseActual: 0, spousePriorBase: 0,
      cohabit: false, cohabitValue: 0, appraisalFee: 0, report: true,
      skip: false, skipAmount: 0, skipMinor: false, skipSub: false
    },
    p3: {
      realEstate: 2500000000, financial: 0, other: 0, deemed: 0,
      debt: 0, financialDebt: 0, taxes: 0, funeralActual: 0, burial: 0,
      priorHeir: 0, priorOther: 0, priorDeduct: 0, priorPaid: 0, bequest: 0, renounced: 0,
      spouse: true, children: 2, minorAges: [], elderly: 0, disabledCount: 0, disabledLife: 0,
      parentsHeir: false, nonResident: false,
      spouseMode: "legal", spouseActual: 0, spousePriorBase: 0,
      cohabit: true, cohabitValue: 1500000000, appraisalFee: 0, report: true,
      skip: false, skipAmount: 0, skipMinor: false, skipSub: false
    },
    p4: {
      realEstate: 3000000000, financial: 0, other: 0, deemed: 0,
      debt: 0, financialDebt: 0, taxes: 0, funeralActual: 0, burial: 0,
      priorHeir: 300000000, priorOther: 0, priorDeduct: 50000000, priorPaid: 40000000, bequest: 0, renounced: 0,
      spouse: true, children: 2, minorAges: [], elderly: 0, disabledCount: 0, disabledLife: 0,
      parentsHeir: false, nonResident: false,
      spouseMode: "legal", spouseActual: 0, spousePriorBase: 0,
      cohabit: false, cohabitValue: 0, appraisalFee: 0, report: true,
      skip: false, skipAmount: 0, skipMinor: false, skipSub: false
    }
  };

  var MONEY_FIELDS = {
    "#realty": "realEstate", "#financial": "financial", "#other": "other", "#deemed": "deemed",
    "#debt": "debt", "#financial-debt": "financialDebt", "#taxes": "taxes", "#funeral": "funeralActual", "#burial": "burial",
    "#prior-heir": "priorHeir", "#prior-other": "priorOther", "#prior-deduct": "priorDeduct", "#prior-paid": "priorPaid",
    "#bequest": "bequest", "#renounced": "renounced", "#spouse-actual": "spouseActual", "#spouse-prior": "spousePriorBase",
    "#cohabit-value": "cohabitValue", "#appraisal": "appraisalFee", "#skip-amount": "skipAmount"
  };
  var CHECK_FIELDS = {
    "#spouse": "spouse", "#parents-heir": "parentsHeir", "#nonresident": "nonResident", "#cohabit": "cohabit",
    "#report": "report", "#skip": "skip", "#skip-minor": "skipMinor", "#skip-sub": "skipSub"
  };

  function setSeg(mode) {
    state.spouseMode = mode;
    $$("#seg-spouse button").forEach(function (x) {
      x.setAttribute("aria-pressed", x.getAttribute("data-mode") === mode ? "true" : "false");
    });
  }

  function applyPreset(p) {
    var d = PRESETS[p];
    if (!d) return;
    Object.keys(MONEY_FIELDS).forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      var v = d[MONEY_FIELDS[sel]];
      el.value = v ? Number(v).toLocaleString("ko-KR") : "";
    });
    Object.keys(CHECK_FIELDS).forEach(function (sel) {
      var el = $(sel);
      if (el) el.checked = !!d[CHECK_FIELDS[sel]];
    });
    $("#children").value = String(d.children);
    $("#minor-ages").value = d.minorAges && d.minorAges.length ? d.minorAges.join(", ") : "";
    $("#elderly").value = String(d.elderly || 0);
    $("#disabled").value = String(d.disabledCount || 0);
    $("#disabled-life").value = d.disabledLife ? String(d.disabledLife) : "";
    setSeg(d.spouseMode || "legal");
    render();
  }

  $$(".chip[data-preset]").forEach(function (c) {
    c.addEventListener("click", function () { applyPreset(c.getAttribute("data-preset")); });
  });

  $("#sample").addEventListener("click", function () { applyPreset("p1"); });
  $("#reset").addEventListener("click", function () {
    Object.keys(MONEY_FIELDS).forEach(function (sel) { var el = $(sel); if (el) el.value = ""; });
    Object.keys(CHECK_FIELDS).forEach(function (sel) {
      var el = $(sel);
      if (el) el.checked = sel === "#spouse" || sel === "#report";
    });
    $("#children").value = "0";
    $("#minor-ages").value = "";
    $("#elderly").value = "0";
    $("#disabled").value = "0";
    $("#disabled-life").value = "";
    setSeg("legal");
    render();
    $("#realty").focus();
  });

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
  $("#copy-btn").addEventListener("click", function () {
    var n = $("#copy-note");
    if (!lastText) { n.textContent = "상속재산을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* 초기 상태: 배우자 체크 + 프리셋으로 시작하지 않고 빈 폼 */
  $("#spouse").checked = true;
  $("#report").checked = true;
  $("#children").value = "0";
  $("#elderly").value = "0";
  $("#disabled").value = "0";
  render();
})();
