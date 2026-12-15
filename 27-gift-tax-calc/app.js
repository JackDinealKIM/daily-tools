/* 2026 증여세 계산기 — 관계별 증여재산공제(10년 합산), 혼인·출산 증여재산공제 1억,
   부담부증여 채무인수, 10년 내 동일인 사전증여 가산과 기납부세액, 5단계 누진세율,
   세대생략 할증 30%·40%, 신고세액공제 3%, 과세최저한, 분납 한도.

   근거: 상속세 및 증여세법 제26조(세율)·제47조(과세가액, 사전증여 가산, 부담부증여)
         ·제53조(증여재산공제)·제53조의2(혼인·출산 증여재산공제)·제55조(과세최저한)
         ·제57조(직계비속 증여 할증)·제58조(납부세액공제)·제69조(신고세액공제)
         ·제70조(자진납부), 시행령 제36조(공제되는 채무)·제66조(분납)

   세율은 1만분율(1/10000) 정수, 1원 미만은 버린다.
   100% 브라우저 로컬 처리 — 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var GT = {};

  /* ---------------------------------------------------- 세율 5단계
     과세표준 상한 / 세율(BP) / 누진공제(원) — 상증세법 제26조 */
  GT.BRACKETS = [
    { up: 100000000, rateBP: 1000, prog: 0 },
    { up: 500000000, rateBP: 2000, prog: 10000000 },
    { up: 1000000000, rateBP: 3000, prog: 60000000 },
    { up: 3000000000, rateBP: 4000, prog: 160000000 },
    { up: Infinity, rateBP: 5000, prog: 460000000 }
  ];

  GT.bracket = function (base) {
    for (var i = 0; i < GT.BRACKETS.length; i++) {
      if (base <= GT.BRACKETS[i].up) return GT.BRACKETS[i];
    }
    return GT.BRACKETS[GT.BRACKETS.length - 1];
  };

  /* ---------------------------------------------------- 관계
     공제 한도는 수증자 기준 10년 누계. 증여자 그룹별 1회.
     세대생략(skip): 수증자가 증여자의 자녀가 아닌 직계비속(손자녀) */
  GT.LIMITS = {
    spouse: 600000000,
    parent_adult: 50000000,
    parent_minor: 20000000,
    grand_adult: 50000000,
    grand_minor: 20000000,
    child: 50000000,
    other: 10000000,
    none: 0
  };

  GT.relKey = function (o) {
    var g = o.giver;
    if (g === "parent") return o.minor ? "parent_minor" : "parent_adult";
    if (g === "grand") return o.minor ? "grand_minor" : "grand_adult";
    if (g === "child") return "child";
    if (g === "spouse") return "spouse";
    if (g === "other") return "other";
    return "none";
  };

  /* 직계존속으로부터의 증여인가 (혼인·출산 공제 대상) */
  GT.isAscendant = function (g) { return g === "parent" || g === "grand"; };

  GT.LABEL = {
    parent_adult: "부모 → 자녀(성인)",
    parent_minor: "부모 → 자녀(미성년)",
    grand_adult: "조부모 → 손자녀(성인)",
    grand_minor: "조부모 → 손자녀(미성년)",
    child: "자녀 → 부모",
    spouse: "배우자",
    other: "기타 친족",
    none: "타인"
  };

  GT.GIVER_LABEL = { parent: "부모", grand: "조부모", child: "자녀", spouse: "배우자", other: "기타 친족", none: "타인" };

  var GIVERS = ["parent", "grand", "child", "spouse", "other", "none"];

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v));
    if (!isFinite(n)) n = lo;
    return n < lo ? lo : n > hi ? hi : n;
  }
  function floor0(x) { return x > 0 ? Math.floor(x) : 0; }

  /* ---------------------------------------------------- 입력 정규화 */
  GT.norm = function (o) {
    o = o || {};
    var giver = GIVERS.indexOf(o.giver) >= 0 ? o.giver : "parent";
    var minor = giver === "parent" || giver === "grand" ? !!o.minor : giver !== "child" && false;
    var amount = Math.max(0, Math.floor(Number(o.amount) || 0));
    var debt = Math.max(0, Math.floor(Number(o.debt) || 0));
    if (debt > amount) debt = amount;
    return {
      giver: giver,
      minor: minor,
      amount: amount,
      debt: o.debtOn ? debt : 0,
      debtOn: !!o.debtOn,
      prior: Math.max(0, Math.floor(Number(o.prior) || 0)),
      paid: Math.max(0, Math.floor(Number(o.paid) || 0)),
      marriage: !!o.marriage,
      stepup: !!o.stepup,
      report: !!o.report
    };
  };

  /* ---------------------------------------------------- 계산 */
  GT.calc = function (raw) {
    var i = GT.norm(raw);
    var key = GT.relKey(i);
    var out = { input: i, key: key, label: GT.LABEL[key] };

    var limit = GT.LIMITS[key];
    out.limit = limit;

    /* 1) 증여재산가액 — 부담부증여면 인수 채무를 뺀다 (제47조①, 영 제36조) */
    out.giftValue = Math.max(0, i.amount - i.debt);
    out.debt = i.debt;
    out.amount = i.amount;

    /* 2) 10년 내 동일인 사전증여 가산 (제47조②) — 합계 1천만 원 이상일 때만 */
    out.prior = i.prior;
    out.priorAdd = i.prior >= 10000000 ? i.prior : 0;
    out.priorDropped = i.prior > 0 && i.prior < 10000000;
    out.taxableValue = out.giftValue + out.priorAdd;

    /* 3) 증여재산공제 — 10년 누계 한도에서 이전에 쓴 만큼을 뺀다 (제53조) */
    out.basicUsedBefore = Math.min(limit, i.prior);
    out.basicLeft = Math.max(0, limit - out.basicUsedBefore);
    out.basicDeduct = Math.min(out.basicLeft, out.taxableValue);

    /* 4) 혼인·출산 증여재산공제 1억 — 직계존속 증여만, 기본공제와 별개 (제53조의2) */
    out.marriageEligible = GT.isAscendant(i.giver);
    out.marriageWanted = i.marriage && out.marriageEligible;
    out.marriageDeduct = out.marriageWanted
      ? Math.min(100000000, Math.max(0, out.taxableValue - out.basicDeduct))
      : 0;

    /* 5) 과세표준과 과세최저한 50만 원 (제55조) */
    out.base = Math.max(0, out.taxableValue - out.basicDeduct - out.marriageDeduct);
    out.belowMinimum = out.base > 0 && out.base < 500000;
    if (out.belowMinimum) out.baseShown = out.base;

    /* 6) 산출세액 */
    var b = GT.bracket(out.base);
    out.rateBP = b.rateBP;
    out.prog = b.prog;
    out.tax = (out.base <= 0 || out.belowMinimum) ? 0 : floor0(out.base * b.rateBP / 10000 - b.prog);

    /* 7) 세대생략 할증 (제57조) — 손자녀 30%, 미성년 손자녀 20억 초과 40%, 대습상속은 제외 */
    var skip = key === "grand_adult" || key === "grand_minor";
    out.skip = skip;
    out.stepup = i.stepup;
    out.surchargeBP = 0;
    if (skip && !i.stepup) {
      out.surchargeBP = (key === "grand_minor" && out.giftValue > 2000000000) ? 4000 : 3000;
    }
    out.surcharge = floor0(out.tax * out.surchargeBP / 10000);

    /* 8) 신고세액공제 3% — 산출세액 + 할증 (제69조②) */
    out.reportWanted = i.report;
    out.reportDeduct = i.report ? floor0((out.tax + out.surcharge) * 300 / 10000) : 0;

    /* 9) 기납부세액 공제 (제58조) — 산출세액 × 사전증여 비중을 한도로 */
    out.paid = i.paid;
    out.paidCap = out.priorAdd > 0
      ? floor0(out.tax * out.priorAdd / Math.max(1, out.taxableValue))
      : 0;
    out.paidUsed = Math.min(i.paid, out.paidCap);
    out.paidLost = Math.max(0, i.paid - out.paidUsed);

    /* 10) 납부할 세액 */
    out.due = Math.max(0, out.tax + out.surcharge - out.reportDeduct - out.paidUsed);
    out.effRate = out.giftValue > 0 ? out.due / out.giftValue : 0;

    /* 11) 분납 (제70조②, 영 제66조②) */
    out.canSplit = out.due > 10000000;
    if (out.canSplit) {
      out.splitAmount = out.due <= 20000000
        ? out.due - 10000000
        : floor0(out.due * 50 / 100);
      out.splitFirst = out.due - out.splitAmount;
    } else {
      out.splitAmount = 0;
      out.splitFirst = out.due;
    }

    /* 12) 공제 소진 */
    out.deductUsed = out.basicUsedBefore + out.basicDeduct;
    out.deductPct = limit > 0 ? Math.min(1, out.deductUsed / limit) : 0;

    return out;
  };

  /* ---------------------------------------------------- 이름표 */
  GT.rateLabel = function (r) {
    return (r.rateBP / 100) + "%" + (r.prog ? " · 누진공제 " + (r.prog / 10000).toLocaleString("ko-KR") + "만 원" : "");
  };

  if (typeof window !== "undefined") window.GT = GT;
  if (typeof module !== "undefined" && module.exports) module.exports = GT;
  if (typeof document === "undefined") return;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { giver: "parent", minor: false };
  var lastText = "";

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), sign = n < 0 ? "−" : "";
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

  function read() {
    return {
      giver: state.giver,
      minor: state.minor,
      amount: num($("#amount").value),
      debtOn: $("#debt-on").checked,
      debt: num($("#debt").value),
      prior: num($("#prior").value),
      paid: num($("#paid").value),
      marriage: $("#marriage").checked,
      stepup: $("#stepup").checked,
      report: $("#report").checked
    };
  }

  function syncControls(inp) {
    var isAsc = GT.isAscendant(inp.giver);
    var isGrand = inp.giver === "grand";
    $("#minor-wrap").hidden = !(inp.giver === "parent" || inp.giver === "grand");
    $("#marriage-wrap").hidden = !isAsc;
    $("#stepup-wrap").hidden = !isGrand;
    if (!isAsc) $("#marriage").checked = false;
    if (!isGrand) $("#stepup").checked = false;
    $("#debt-field").hidden = !inp.debtOn;
  }

  /* ---------------------------------------------------- 비교 계산 */
  function cell(amount, giver, minor, opts) {
    var o = {
      giver: giver, minor: minor, amount: amount,
      debtOn: false, debt: 0, prior: 0, paid: 0,
      marriage: !!(opts && opts.marriage),
      stepup: false,
      report: true
    };
    return GT.calc(o);
  }

  var CMP_AMOUNTS = [
    { v: 50000000, k: "5,000만" },
    { v: 100000000, k: "1억" },
    { v: 150000000, k: "1억 5,000만", marriage: true },
    { v: 200000000, k: "2억" },
    { v: 300000000, k: "3억" },
    { v: 500000000, k: "5억" },
    { v: 1000000000, k: "10억" }
  ];

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var r = GT.calc(inp);

    syncControls(inp);

    /* 확인 메시지 */
    var msgs = [];
    if (!inp.amount) msgs.push("증여할 재산의 가액을 넣어야 세금이 계산됩니다.");
    if (inp.debtOn && inp.debt >= inp.amount && inp.amount) {
      msgs.push("인수하는 채무가 증여재산가액 이상이라 과세될 증여가액이 0원입니다. 실제 거래 구조를 확인하세요.");
    }
    if (inp.debtOn && (inp.giver === "parent" || inp.giver === "grand" || inp.giver === "child" || inp.giver === "spouse")) {
      msgs.push("배우자·직계존비속 사이의 부담부증여는 채무를 인수하지 않은 것으로 추정됩니다. 임대보증금·금융기관 담보채무처럼 객관적으로 증명되는 채무만 인정됩니다.");
    }
    if (r.priorDropped) {
      msgs.push("10년 내 사전증여 합계가 1,000만 원 미만이면 증여세 과세가액에 가산하지 않습니다. 다만 그만큼 공제 한도는 이미 쓴 것으로 봅니다.");
    }
    if (inp.paid > 0 && r.priorAdd === 0) {
      msgs.push("기납부세액은 10년 내 사전증여를 가산했을 때만 공제됩니다. 사전증여액을 함께 넣어 주세요.");
    }
    if (r.paidLost > 0) {
      msgs.push("기납부세액 " + won(r.paidLost) + "원은 공제 한도(산출세액 × 사전증여 비중)를 넘어 반영되지 않았습니다.");
    }
    if (r.surchargeBP === 4000) {
      msgs.push("미성년 손자녀에게 20억 원을 넘게 증여해 세대생략 할증이 30%가 아니라 40%입니다.");
    }
    if (inp.marriage && r.marriageEligible) {
      msgs.push("혼인·출산 공제는 혼인신고일 전후 2년(총 4년) 또는 자녀 출생·입양일부터 2년 이내의 증여만 해당하고, 이미 1억 원을 공제받았다면 더 받을 수 없습니다.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    var big = $("#rbig"), sub = $("#rsub"), kv = "";

    if (!inp.amount) {
      big.innerHTML = "—<small>원</small>";
      sub.innerHTML = "증여할 재산의 가액을 넣으면 <b>낼 증여세</b>가 나옵니다.";
      $("#rkv").innerHTML =
        row("증여재산가액", "부담부증여면 인수 채무 차감", "—") +
        row("증여재산공제", "관계별 10년 누계", "—") +
        row("과세표준", "과세가액 − 공제", "—") +
        row("산출세액", "5단계 누진세율", "—");
      $("#rnote").textContent = "입력값은 브라우저 안에서만 계산되고 어디에도 전송되지 않습니다.";
      $("#verdict").innerHTML = "증여할 금액과 <b>누구에게 주는지</b>를 넣으면 세금이 나옵니다.";
      $("#verdict-n").textContent = "같은 10억 원이라도 배우자에게는 6,790만 원, 손자녀에게는 2억 9,507만 원입니다. 관계가 세금을 가릅니다.";
      lastText = "";
      renderTables(r, false);
      renderTimeline(r, false);
      renderBars({ limit: r.limit, deductPct: 0, deductUsed: 0 });
      return;
    }

    /* 큰 숫자 */
    if (r.due === 0) {
      big.innerHTML = "0<small>원</small>";
      if (r.belowMinimum) {
        sub.innerHTML = "과세표준이 <b>" + won(r.base) + "원</b>으로 50만 원 미만이라 증여세를 부과하지 않습니다(상증세법 제55조②). 과세표준이 0원이 아니므로 신고는 해 두는 편이 안전합니다.";
      } else {
        sub.innerHTML = "공제 <b>" + wonKo(r.basicDeduct + r.marriageDeduct) + "</b>으로 과세표준이 0원입니다. 신고 의무는 없지만, 증여 사실을 증명할 계약·이체 기록은 남겨 두세요.";
      }
    } else {
      big.innerHTML = won(r.due) + "<small>원</small>";
      sub.innerHTML = "산출세액 <b>" + won(r.tax) + "원</b>" +
        (r.surcharge ? " + 세대생략 할증 " + won(r.surcharge) + "원" : "") +
        (r.reportDeduct ? " − 신고세액공제 " + won(r.reportDeduct) + "원" : "") +
        (r.paidUsed ? " − 기납부세액 " + won(r.paidUsed) + "원" : "") +
        " · 증여재산 대비 <b>" + pct(r.effRate, 2) + "</b>";
    }

    /* 단계별 */
    kv += row("증여재산가액", "시가 기준", won(inp.amount) + " 원");
    if (inp.debtOn && r.debt) kv += row("인수 채무", "부담부증여 · 임대보증금·담보채무", "−" + won(r.debt) + " 원");
    if (r.priorAdd) kv += row("사전증여 가산", "10년 내 동일인 " + wonKo(r.priorAdd), "+" + won(r.priorAdd) + " 원");
    kv += row("증여세 과세가액", "가액 − 채무 + 사전증여", won(r.taxableValue) + " 원", "kv__row--sum");

    kv += row("증여재산공제", r.limit ? "한도 " + wonKo(r.limit) + " · 남은 한도 " + wonKo(r.basicLeft) : "공제 없음",
      r.basicDeduct ? "−" + won(r.basicDeduct) + " 원" : "0 원");
    if (r.marriageDeduct) kv += row("혼인·출산 공제", "직계존속 증여 · 1억 한도", "−" + won(r.marriageDeduct) + " 원");
    kv += row("과세표준", "과세가액 − 공제", won(r.base) + " 원", "kv__row--sum");

    if (r.belowMinimum) {
      kv += row("과세최저한", "과세표준 50만 원 미만", "부과하지 않음");
    } else {
      kv += row("적용 세율", GT.rateLabel(r), (r.rateBP / 100) + "%");
      kv += row("산출세액", "과세표준 × 세율 − 누진공제", won(r.tax) + " 원", "kv__row--total");
      if (r.skip) {
        if (r.surchargeBP) {
          kv += row("세대생략 할증", "조부모 → 손자녀 " + (r.surchargeBP / 100) + "%", "+" + won(r.surcharge) + " 원");
        } else {
          kv += row("세대생략 할증", "대습상속으로 배제", "0 원");
        }
      }
      kv += row("신고세액공제", r.reportWanted ? "기한 내 신고 3%" : "적용 안 함",
        r.reportDeduct ? "−" + won(r.reportDeduct) + " 원" : "0 원");
      if (r.paidUsed) kv += row("기납부세액", "이전 증여분 납부세액", "−" + won(r.paidUsed) + " 원");
      kv += row("납부할 세액", "산출 + 할증 − 공제", won(r.due) + " 원", "kv__row--sum");
      kv += row("실효세율", "이번 증여재산 대비", pct(r.effRate, 2));
    }
    $("#rkv").innerHTML = kv;

    /* 분납 안내 */
    var note = $("#rnote");
    if (r.belowMinimum) {
      note.innerHTML = "과세표준 50만 원 미만은 증여세를 부과하지 않습니다. 그래도 10년 합산을 위해 신고해 두면 나중에 공제 이력을 다투지 않습니다.";
    } else if (r.due === 0) {
      note.innerHTML = "낼 세금이 없습니다. 다음 증여 때 공제 한도가 줄어드는 점만 기억하세요.";
    } else if (r.canSplit) {
      note.innerHTML = "<b>분납.</b> 납부할 세액이 1,000만 원을 넘어, 신고기한에 <b>" + won(r.splitFirst) +
        "원</b>을 내고 나머지 <b>" + won(r.splitAmount) + "원</b>을 납부기한이 지난 뒤 2개월 안에 나눠 낼 수 있습니다. 연부연납(2,000만 원 초과, 담보 제공)과는 다른 제도입니다.";
    } else {
      note.innerHTML = "납부할 세액이 1,000만 원 이하라 분납할 수 없습니다. 신고기한(증여일이 속한 달의 말일부터 3개월)까지 한 번에 냅니다.";
    }

    /* 판정 문장 */
    var v = $("#verdict"), vn = $("#verdict-n");
    if (r.due === 0) {
      v.innerHTML = "<b>" + r.label + "</b> 증여라 공제만으로 세금이 0원입니다. 공제 한도 " + wonKo(r.limit) +
        " 중 " + wonKo(r.deductUsed) + "을 썼고, 남은 한도는 " + wonKo(Math.max(0, r.limit - r.deductUsed)) + "입니다.";
      vn.textContent = "한도는 10년 누계입니다. 직계존속은 부모·조부모를 모두 합쳐 성인 5,000만·미성년 2,000만이고, 한 사람에게서 받든 여러 사람에게서 받든 같은 한도를 나눠 씁니다.";
    } else if (r.belowMinimum) {
      v.innerHTML = "과세표준이 <b>" + won(r.base) + "원</b>으로 50만 원에 못 미쳐 <b>세금이 0원</b>입니다.";
      vn.textContent = "과세최저한은 공제를 뺀 과세표준에 적용합니다. 다음 증여에서는 이번에 쓴 공제만큼 한도가 줄어듭니다.";
    } else if (r.skip && r.surchargeBP) {
      v.innerHTML = "조부모가 손자녀에게 직접 주는 <b>세대생략 증여</b>라 산출세액에 <b>" + (r.surchargeBP / 100) + "%</b>가 더 붙어 " +
        wonKo(r.due) + "입니다. 같은 금액을 부모가 자녀에게 주면 " + wonKo(GT.calc({ giver: "parent", minor: inp.minor, amount: inp.amount, debtOn: inp.debtOn, debt: inp.debt, prior: inp.prior, paid: inp.paid, marriage: inp.marriage, report: inp.report }).due) + "입니다.";
      vn.textContent = "부모를 건너뛰면 한 세대의 증여세를 아끼는 대신 30% 할증을 냅니다. 부모가 먼저 받아 다시 자녀에게 주는 2단계 증여와 총액을 비교해 보세요.";
    } else if (r.priorAdd) {
      v.innerHTML = "10년 내 사전증여 " + wonKo(r.priorAdd) + "을 더해 <b>합산 과세</b>했습니다. 과세표준 " + wonKo(r.base) +
        "에 " + (r.rateBP / 100) + "%가 적용돼 " + wonKo(r.due) + "입니다.";
      vn.textContent = "증여는 받을 때마다 따로 세율을 매기지 않고, 10년 안에 같은 사람에게서 받은 금액을 모두 더해 누진세율을 적용한 뒤 기납부세액을 뺍니다. 나눠 받아도 세율이 낮아지지 않는 이유입니다.";
    } else if (r.marriageDeduct) {
      v.innerHTML = "혼인·출산 공제 <b>1억 원</b>을 기본공제와 따로 받아 " + wonKo(r.due) + "입니다. 공제만 " + wonKo(r.basicDeduct + r.marriageDeduct) + "입니다.";
      vn.textContent = "혼인·출산 공제는 직계존속에게서만 받고, 혼인신고일 전후 2년 또는 자녀 출생일부터 2년 안의 증여여야 합니다. 부부가 각자 부모에게 받으면 혼인 공제만 2억, 기본공제까지 3억입니다.";
    } else {
      v.innerHTML = "<b>" + r.label + "</b> 증여로 과세표준 " + wonKo(r.base) + "에 " + (r.rateBP / 100) +
        "%를 적용해 " + wonKo(r.due) + "을 냅니다.";
      vn.textContent = "공제 한도 " + wonKo(r.limit) + "을 다 쓴 상태라 다음 10년 동안 같은 사람에게서 더 받으면 전액 과세됩니다. 한도를 채웠다면 10년이 지난 뒤 증여하는 편이 낫습니다.";
    }

    renderTables(r, true);
    renderTimeline(r, true);
    renderBars(r);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 증여세] " + r.label + " · 증여재산 " + wonKo(inp.amount));
    if (inp.debtOn && r.debt) lines.push("- 인수 채무 " + wonKo(r.debt) + " → 증여재산가액 " + wonKo(r.giftValue));
    if (r.priorAdd) lines.push("- 10년 내 사전증여 가산 " + wonKo(r.priorAdd) + " → 과세가액 " + wonKo(r.taxableValue));
    lines.push("- 증여재산공제 " + wonKo(r.basicDeduct) + (r.marriageDeduct ? " + 혼인·출산 공제 " + wonKo(r.marriageDeduct) : ""));
    lines.push("- 과세표준 " + wonKo(r.base) + " · 세율 " + (r.belowMinimum ? "과세최저한 미달" : GT.rateLabel(r)));
    lines.push("- 산출세액 " + wonKo(r.tax) + (r.surcharge ? " + 할증(" + (r.surchargeBP / 100) + "%) " + wonKo(r.surcharge) : "") +
      (r.reportDeduct ? " − 신고공제 " + wonKo(r.reportDeduct) : "") +
      (r.paidUsed ? " − 기납부 " + wonKo(r.paidUsed) : ""));
    lines.push("- 납부할 증여세 " + wonKo(r.due) + " (실효 " + pct(r.effRate, 2) + ")");
    if (r.canSplit) lines.push("- 분납: 신고기한 " + wonKo(r.splitFirst) + " + 2개월 내 " + wonKo(r.splitAmount));
    lines.push("※ 신고·납부 기한은 증여일이 속하는 달의 말일부터 3개월. 실제 고지액과 다를 수 있습니다.");
    lastText = lines.join("\n");
  }

  /* ---------------------------------------------------- 비교표: 금액대별·관계별 */
  function renderTables(r, live) {
    var tb = $("#cmp-body");
    tb.innerHTML = CMP_AMOUNTS.map(function (a) {
      var spouse = cell(a.v, "spouse", false, a);
      var adult = cell(a.v, "parent", false, a);
      var minor = cell(a.v, "parent", true, a);
      var grand = cell(a.v, "grand", true, a);
      function t(x) { return x.belowMinimum ? "0" : (Math.round(x.due / 10000)).toLocaleString("ko-KR"); }
      var isNow = live && r && r.giftValue === a.v;
      return "<tr" + (isNow ? ' class="is-now"' : "") + "><td>" + a.k + " 원" +
        (a.marriage ? '<small class="marriage-mark">혼인·출산 공제</small>' : "") + "</td>" +
        '<td class="num">' + t(spouse) + "</td>" +
        '<td class="num">' + t(adult) + "</td>" +
        '<td class="num">' + t(minor) + "</td>" +
        '<td class="num">' + t(grand) + "</td></tr>";
    }).join("");

    $("#cmp-note").textContent = "관계만 바꾼 값입니다(만 원 단위, 반올림). 1억 5,000만 원 줄은 성인 자녀만 0원이고 미성년 자녀·손자녀는 기본공제가 2,000만 원뿐이라 일부가 과세됩니다. 손자녀는 미성년에 세대생략 30% 할증을 적용했고, 지금 넣은 금액의 줄이 강조됩니다.";
  }

  /* ---------------------------------------------------- 생애주기 플래너 */
  var PLAN = [
    { age: "0세", giver: "부모", basis: "미성년 직계존속 공제", amount: 20000000 },
    { age: "10세", giver: "부모", basis: "10년 지나 한도 회복 · 미성년 2,000만", amount: 20000000 },
    { age: "20세", giver: "부모", basis: "성인 직계존속 공제 5,000만", amount: 50000000 },
    { age: "30세", giver: "부모", basis: "10년 지나 한도 회복 · 성인 5,000만", amount: 50000000 },
    { age: "결혼", giver: "부모", basis: "혼인·출산 공제 1억 (기본공제는 이미 사용)", amount: 100000000 }
  ];

  function renderTimeline(r, live) {
    var total = 0;
    $("#plan-body").innerHTML = PLAN.map(function (p) {
      total += p.amount;
      var c = GT.calc({
        giver: "parent", minor: p.age === "0세" || p.age === "10세",
        amount: p.amount, marriage: p.age === "결혼", report: true
      });
      return "<tr><td>" + p.age + "</td><td>" + p.giver + "</td><td>" + p.basis + "</td>" +
        '<td class="num">' + won(p.amount) + "</td>" +
        '<td class="num">' + (c.belowMinimum || c.due === 0 ? "0" : won(c.due)) + "</td></tr>";
    }).join("") +
      '<tr class="is-now"><td>합계</td><td>—</td><td>10년 주기 5번</td><td class="num">' + won(total) +
      '</td><td class="num">0</td></tr>';
    $("#plan-total").textContent = wonKo(total);
  }

  /* ---------------------------------------------------- 공제 소진 막대 */
  function renderBars(r) {
    var pctUsed = Math.round(r.deductPct * 100);
    $("#use-bar").style.width = pctUsed + "%";
    $("#use-text").innerHTML = r.limit
      ? "10년 공제 한도 <b>" + wonKo(r.limit) + "</b> 중 <b>" + wonKo(r.deductUsed) + "</b> 사용 (" + pctUsed + "%)"
      : "공제 한도가 없는 관계(타인)입니다";
    $("#use-bound").hidden = !r.limit;
  }

  /* ---------------------------------------------------- 이벤트 */
  $$("#seg-giver button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.giver = b.getAttribute("data-giver");
      $$("#seg-giver button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  $$("#seg-age button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.minor = b.getAttribute("data-age") === "minor";
      $$("#seg-age button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  ["#amount", "#debt", "#prior", "#paid"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { comma(this); render(); });
  });
  ["#debt-on", "#marriage", "#stepup", "#report"].forEach(function (sel) {
    $(sel).addEventListener("change", function () { render(); });
  });
  $$(".chip[data-amount]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#amount").value = parseInt(c.getAttribute("data-amount"), 10).toLocaleString("ko-KR");
      render();
    });
  });

  var SAMPLE = {
    giver: "parent", minor: false,
    amount: "1,000,000,000", debt: "", prior: "", paid: ""
  };
  function setGiver(g, minor) {
    state.giver = g; state.minor = !!minor;
    $$("#seg-giver button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-giver") === g ? "true" : "false"); });
    $$("#seg-age button").forEach(function (x) { x.setAttribute("aria-pressed", (x.getAttribute("data-age") === "minor") === !!minor ? "true" : "false"); });
  }
  $("#sample").addEventListener("click", function () {
    setGiver("parent", false);
    $("#amount").value = SAMPLE.amount;
    $("#debt").value = "";
    $("#debt-on").checked = false;
    $("#prior").value = "";
    $("#paid").value = "";
    $("#marriage").checked = false;
    $("#stepup").checked = false;
    $("#report").checked = true;
    render();
  });
  $("#reset").addEventListener("click", function () {
    setGiver("parent", false);
    $("#amount").value = "";
    $("#debt").value = "";
    $("#debt-on").checked = false;
    $("#prior").value = "";
    $("#paid").value = "";
    $("#marriage").checked = false;
    $("#stepup").checked = false;
    $("#report").checked = true;
    render();
    $("#amount").focus();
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
    if (!lastText) { n.textContent = "증여할 금액을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* 세대생략 흐름도 강조 */
  function syncDiagram() {
    var g = state.giver;
    var fig = $("#genfig");
    if (!fig) return;
    fig.setAttribute("data-active", g === "grand" ? "skip" : g === "parent" ? "direct" : "none");
  }
  $$("#seg-giver button").forEach(function (b) { b.addEventListener("click", syncDiagram); });

  render();
  syncDiagram();
})();
