/* 2026년 귀속 연금저축·IRP 세액공제 & 12월 추가납입 계산기
   근거: 소득세법 제59조의3(연금계좌 세액공제), 같은 법 시행령 제118조의2(ISA 만기 후 60일),
         제118조의3(납입연도 전환 특례), 조세특례제한법 제91조의18(ISA)
   한도·공제율은 2026년 귀속 기준(연금저축 600만·합산 900만·ISA 추가 300만, 15%/12%).
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var MAN = 10000;
  var PS_CAP = 6000000;            /* 연금저축 단독 세액공제 한도 */
  var TOTAL_CAP = 9000000;         /* 연금저축 + IRP 합산 한도 */
  var ISA_TRANSFER_RATE = 0.10;    /* ISA 만기 전환액의 10% */
  var ISA_CAP = 3000000;           /* ISA 추가 한도 상한 */
  var PAY_CAP = 18000000;          /* 연금계좌 납입한도(연금저축 + IRP) */
  var LOW_WORK = 55000000;         /* 근로소득만: 총급여 기준 */
  var LOW_BIZ = 45000000;          /* 근로소득 외 소득: 종합소득금액 기준 */

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 10000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / 10000), rest = abs % 10000;
    if (!rest) return out + man.toLocaleString("ko-KR") + "만 원";
    return out + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function manNum(n) { return Math.round(n / 10000); }
  function pct(v) { return (v * 100).toFixed(v * 100 % 1 ? 1 : 0) + "%"; }

  var PIT = {};

  PIT.isLow = function (type, income) {
    return type === "biz" ? income <= LOW_BIZ : income <= LOW_WORK;
  };

  PIT.rates = function (type, income) {
    var low = PIT.isLow(type, income);
    return { low: low, credit: low ? 0.165 : 0.132, income: low ? 0.15 : 0.12, pint: low ? 15 : 12 };
  };

  /* 세액공제액 = 소득세(납입액 × 15% 또는 12%, 원 미만 버림) + 지방소득세(소득세의 10%)
     부동소수 오차를 피하려고 퍼센트 정수(pint)로 계산한다. */
  PIT.creditOf = function (base, pint) {
    var b = Math.max(0, Math.floor(base));
    var it = Math.floor(b * pint / 100);
    return it + Math.floor(it / 10);
  };

  /* ISA 만기 전환 추가 한도 = 전환액의 10%, 최대 300만 원 */
  PIT.isaLimit = function (isa) {
    return Math.min(Math.floor(Math.max(0, isa) * ISA_TRANSFER_RATE), ISA_CAP);
  };

  /* 남은 한도(capRoom)와 남은 결정세액(taxRoom) 안에서 최적 추가 납입액 */
  PIT.maxAdd = function (capRoom, taxRoom, pint) {
    if (capRoom <= 0 || taxRoom <= 0) return 0;
    var a = Math.min(capRoom, Math.floor(taxRoom * 100 / (pint * 1.1)) + 1);
    while (a > 0 && PIT.creditOf(a, pint) > taxRoom) a -= 1;
    while (a < capRoom && PIT.creditOf(a + 1, pint) <= taxRoom) a += 1;
    return Math.max(0, a);
  };

  PIT.norm = function (o) {
    o = o || {};
    var type = o.type === "biz" ? "biz" : "work";
    var st = o.taxState === "unknown" || o.taxState === "input" ? o.taxState : "enough";
    return {
      type: type,
      income: Math.max(0, Math.floor(o.income || 0)),
      pension: Math.max(0, Math.floor(o.pension || 0)),
      irp: Math.max(0, Math.floor(o.irp || 0)),
      isa: Math.max(0, Math.floor(o.isa || 0)),
      taxState: st,
      taxBefore: Math.max(0, Math.floor(o.taxBefore || 0))
    };
  };

  PIT.calc = function (raw) {
    var i = PIT.norm(raw);
    var rr = PIT.rates(i.type, i.income);
    var irate = rr.income, pint = rr.pint, rate = rr.credit;

    var isaLimit = PIT.isaLimit(i.isa);
    var cap = TOTAL_CAP + isaLimit;

    var psBase = Math.min(i.pension, PS_CAP);
    var credited = Math.min(psBase + i.irp, cap);
    var irpAllowed = Math.max(0, TOTAL_CAP - psBase);
    var irpCredited = Math.min(i.irp, irpAllowed);
    var isaPocketUsed = Math.max(0, credited - TOTAL_CAP);
    var overPaid = Math.max(0, i.pension + i.irp - credited);

    var incomeCredit = Math.floor(credited * pint / 100);
    var localCredit = Math.floor(incomeCredit * 0.1);
    var credit = incomeCredit + localCredit;

    var taxAvail = i.taxState === "input" ? i.taxBefore : null;
    var usable = taxAvail === null ? credit : Math.min(credit, taxAvail);
    var lost = credit - usable;

    var remainingCap = Math.max(0, cap - credited);
    var remainingTax = taxAvail === null ? null : Math.max(0, taxAvail - usable);

    var addAmount = remainingCap > 0
      ? (remainingTax === null ? remainingCap : PIT.maxAdd(remainingCap, remainingTax, pint))
      : 0;
    var addCredit = PIT.creditOf(addAmount, pint);
    var addUsable = remainingTax === null ? addCredit : Math.min(addCredit, remainingTax);

    /* 추천 순서: 연금저축 남은 한도 → IRP로 900만 채우기 → ISA 전환 추가 한도 */
    var psRoom = Math.max(0, PS_CAP - i.pension);
    var stepPs = Math.min(psRoom, addAmount);
    var room900 = Math.max(0, TOTAL_CAP - credited - stepPs);
    var stepIrp = Math.min(room900, addAmount - stepPs);
    var stepIsa = Math.max(0, addAmount - stepPs - stepIrp);

    var payCap = PAY_CAP + i.isa;
    var overPayCap = Math.max(0, i.pension + i.irp - payCap);

    return {
      input: i, type: i.type, low: rr.low, rate: rate, irate: irate, pint: pint,
      isaLimit: isaLimit, cap: cap, credited: credited,
      psBase: psBase, irpCredited: irpCredited, irpAllowed: irpAllowed,
      isaPocketUsed: isaPocketUsed, overPaid: overPaid,
      incomeCredit: incomeCredit, localCredit: localCredit, credit: credit,
      taxAvail: taxAvail, usable: usable, lost: lost,
      remainingCap: remainingCap, remainingTax: remainingTax,
      addAmount: addAmount, addCredit: addCredit, addUsable: addUsable,
      steps: { ps: stepPs, irp: stepIrp, isa: stepIsa },
      maxCredit: PIT.creditOf(cap, pint),
      needTaxFor900: PIT.creditOf(TOTAL_CAP, pint),
      needTaxForCap: PIT.creditOf(cap, pint),
      payCap: payCap, overPayCap: overPayCap,
      projectedCredited: credited + addAmount,
      projectedCredit: credit + addCredit,
      projectedUsable: usable + addUsable,
      declared: i.pension + i.irp
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = PIT;
  if (typeof document === "undefined") return;
  window.PIT = PIT;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lastText = "";
  var state = { type: "work", taxState: "enough" };

  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  function read() {
    return {
      type: state.type,
      income: num($("#income").value) * MAN,
      pension: num($("#pension").value),
      irp: num($("#irp").value),
      isa: num($("#isa").value),
      taxState: state.taxState,
      taxBefore: num($("#taxbefore").value)
    };
  }

  function row(k, s, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (s ? "<small>" + s + "</small>" : "") + '</span><span class="kv__v' +
      (cls === "kv__row--minus" ? " is-minus" : "") + '">' + v + "</span></div>";
  }

  function typeName(type) { return type === "biz" ? "종합소득금액" : "총급여"; }

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var r = PIT.calc(inp);
    var big = $("#rbig"), sub = $("#rsub");

    /* 소득 구분에 따라 라벨 교체 */
    $("#income-label").innerHTML = typeName(state.type) + ' <span class="q">2026년 연간 · 만 원</span>';
    $("#income").setAttribute("aria-label", typeName(state.type) + " (만 원)");
    $("#type-hint").textContent = state.type === "biz"
      ? "종합소득금액 4,500만 원 이하면 16.5%, 넘으면 13.2%입니다. 사업소득·프리랜서·임대소득 등이 여기에 들어갑니다."
      : "총급여 5,500만 원 이하면 16.5%, 넘으면 13.2%입니다. 근로소득 외 종합소득이 4,500만 원을 넘으면 13.2%로 내려갑니다.";

    /* 경고 */
    var msgs = [];
    if (!inp.income) msgs.push("소득 금액을 넣어야 공제율이 정해집니다.");
    if (inp.isa > r.declared) {
      msgs.push("ISA 전환액이 연금저축·IRP 납입액보다 큽니다. 전환액은 이미 납입액에 포함된 금액이니 두 값을 다시 확인하세요.");
    }
    if (r.overPayCap > 0) {
      msgs.push("연금계좌 납입한도 " + wonKo(r.payCap) + "를 넘은 " + wonKo(r.overPayCap) +
        "은 계좌에 들어가지 못할 수 있습니다. 금융사 납입 내역을 확인하세요.");
    }
    if (r.overPaid > 0) {
      msgs.push("한도 때문에 공제받지 못하는 납입액이 " + wonKo(r.overPaid) +
        "입니다. 이 금액은 사라지지 않고, 내년에 납입연도 전환 특례로 돌려 쓸 수 있습니다.");
    }
    if (r.lost > 0) {
      msgs.push("결정세액 " + wonKo(r.taxAvail) + "을 넘는 세액공제 " + wonKo(r.lost) +
        "은 쓰지 못하고 사라집니다. 지금은 " + wonKo(r.usable) + "만 실제로 줄어듭니다.");
    }
    var thresh = state.type === "biz" ? 45000000 : 55000000;
    if (inp.income > thresh - 2000000 && inp.income <= thresh) {
      msgs.push((state.type === "biz" ? "종합소득금액 4,500만 원" : "총급여 5,500만 원") +
        " 경계입니다. 12월 소득이 더 잡혀 1원이라도 넘으면 공제율이 16.5%에서 13.2%로 내려갑니다.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    if (!inp.income) {
      big.innerHTML = "—<small>원</small>";
      sub.innerHTML = "<b>" + typeName(state.type) + "</b>를 넣으면 12월에 얼마를 어디로 넣어야 하는지 계산합니다.";
      $("#rkv").innerHTML = row("공제율", "소득 구분·금액에 따라", "—") +
        row("공제 한도", "연금저축 600만 · 합산 900만", won(r.cap) + " 원") +
        row("ISA 추가 한도", "전환액의 10% · 최대 300만", won(r.isaLimit) + " 원");
      $("#rnote").textContent = "입력값은 브라우저 안에서만 계산되고 어디에도 전송되지 않습니다.";
      lastText = "";
      renderPlan(r, false);
      renderAccounts(r, false);
      renderLadder(r, false);
      $("#verdict").innerHTML = "소득 금액을 넣으면 <b>12월 추가 납입액</b>과 순서가 나옵니다.";
      $("#verdict-n").textContent = "연금저축·IRP에 이미 넣은 금액만 있으면 바로 계산됩니다.";
      return;
    }

    /* 큰 숫자 — 12월 추가 납입 권장액 */
    big.innerHTML = won(r.addAmount) + "<small>원</small>";
    if (r.addAmount > 0) {
      sub.innerHTML = "세액공제 <b>+" + won(r.addUsable) + "원</b> · 지금까지 " + won(r.usable) +
        "원 → 합계 <b>" + won(r.projectedUsable) + "원</b>";
    } else if (r.remainingCap === 0) {
      sub.innerHTML = "공제 한도 " + wonKo(r.cap) + "을 이미 다 채웠습니다. 더 넣어도 올해 세액공제는 늘지 않습니다.";
    } else if (r.remainingTax !== null && r.remainingTax === 0) {
      sub.innerHTML = "결정세액이 이미 0원이라 더 넣어도 돌려받을 세금이 없습니다.";
    } else {
      sub.innerHTML = "추가 납입으로 늘릴 수 있는 절세가 남아 있지 않습니다.";
    }

    /* 요약 */
    var kv = "";
    kv += row("적용 공제율", typeName(state.type) + " " + manNum(inp.income).toLocaleString("ko-KR") + "만 원 · " +
      (r.low ? "기준 이하" : "기준 초과"), pct(r.rate) + " (소득세 " + pct(r.irate) + ")");
    kv += row("공제 대상 납입액", "한도 " + wonKo(r.cap) + (r.isaLimit ? " (ISA 추가 " + wonKo(r.isaLimit) + " 포함)" : ""),
      won(r.credited) + " 원");
    kv += row("세액공제액", "소득세 " + won(r.incomeCredit) + " + 지방소득세 " + won(r.localCredit),
      won(r.credit) + " 원");
    kv += row("실질 절세액", r.taxAvail === null ? "결정세액 충분 가정" : "결정세액 " + won(r.taxAvail) + "원 한도",
      won(r.usable) + " 원");
    kv += row("남은 공제 한도", "한도 " + wonKo(r.cap) + " 기준", won(r.remainingCap) + " 원");
    kv += row("남은 결정세액", r.remainingTax === null ? "확인 안 함" : "추가로 줄일 수 있는 세금",
      r.remainingTax === null ? "—" : won(r.remainingTax) + " 원");
    kv += row("12월 추가 절세", "추가 납입 " + won(r.addAmount) + "원 × " + pct(r.rate),
      "+" + won(r.addUsable) + " 원", "kv__row--minus");
    kv += row("연말정산 후 총 절세", "한도·결정세액 반영", won(r.projectedUsable) + " 원", "kv__row--sum");
    kv += row("한도 다 채울 때 최대", "공제 대상 " + won(r.cap) + "원 · 결정세액 충분 시", won(r.maxCredit) + " 원");
    $("#rkv").innerHTML = kv;

    $("#rnote").innerHTML = "세액공제는 결정세액을 0원 아래로 내리지 못하므로, 한도를 채워도 낼 세금이 적으면 계산만큼 돌려받지 못합니다. " +
      "공제율은 소득세 15%·12%에 지방소득세 10%를 더한 값입니다.";

    /* 판정 */
    var vEl = $("#verdict"), vn = $("#verdict-n");
    var nowTxt = r.declared === 0
      ? "아직 연금계좌에 넣은 금액이 없습니다."
      : (r.credited === r.declared
        ? "지금 납입한 " + wonKo(r.declared) + "이 모두 공제 대상입니다(" + pct(r.rate) + " → " + wonKo(r.credit) + ")."
        : "지금 납입 " + wonKo(r.declared) + " 중 " + wonKo(r.credited) + "이 공제 대상입니다(" + pct(r.rate) + " → " + wonKo(r.credit) + ").");
    if (r.addAmount > 0) {
      var parts = ["남은 한도 " + wonKo(r.remainingCap) + "을 12월 31일까지 채우면 세액공제가 " + wonKo(r.addUsable) + " 늘어납니다."];
      var order = [];
      if (r.steps.ps > 0) order.push("연금저축 " + wonKo(r.steps.ps));
      if (r.steps.irp > 0) order.push("IRP " + wonKo(r.steps.irp));
      if (r.steps.isa > 0) order.push("ISA 만기 전환 " + wonKo(r.steps.isa));
      parts.push("순서는 " + order.join(" → ") + "입니다.");
      if (r.remainingTax !== null && r.addAmount < r.remainingCap) {
        parts.push("결정세액이 " + wonKo(r.taxAvail) + "뿐이라, 한도를 다 채우는 것보다 " + wonKo(r.addAmount) + "만 넣는 것이 실속입니다.");
      }
      vEl.innerHTML = nowTxt + " " + parts.join(" ");
    } else if (r.remainingCap === 0) {
      vEl.innerHTML = nowTxt + " 올해 공제 한도를 모두 채웠으니 12월에 더 넣을 필요가 없습니다.";
    } else {
      vEl.innerHTML = nowTxt + " 결정세액이 남아 있지 않아 추가 납입으로 줄일 세금이 없습니다.";
    }
    vn.textContent = r.overPaid > 0
      ? "한도를 넘긴 " + wonKo(r.overPaid) + "은 올해 공제 대상이 아닙니다. 내년에 납입연도 전환 특례로 신청하면 그해 납입분으로 돌려 공제받을 수 있습니다."
      : "납입액은 계좌 잔액이 아니라 2026년에 본인이 새로 넣은 원금 기준입니다. 퇴직금 이체분과 회사 부담금은 빠집니다.";

    renderPlan(r, true);
    renderAccounts(r, true);
    renderLadder(r, true);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 연금저축·IRP 세액공제] " + typeName(state.type) + " " + manNum(inp.income).toLocaleString("ko-KR") +
      "만 원 · 공제율 " + pct(r.rate) + (r.low ? "" : " (기준 초과)"));
    lines.push("- 납입: 연금저축 " + won(inp.pension) + "원 + IRP " + won(inp.irp) + "원 = " + won(r.declared) + "원 (ISA 전환 " + won(inp.isa) + "원)");
    lines.push("- 공제 대상 " + won(r.credited) + "원 / 한도 " + won(r.cap) + "원 → 세액공제 " + won(r.credit) + "원");
    lines.push("- 실질 절세 " + won(r.usable) + "원" + (r.lost > 0 ? " (결정세액 초과로 " + won(r.lost) + "원 소멸)" : ""));
    lines.push("- 12월 추가 납입 " + won(r.addAmount) + "원 (연금저축 " + won(r.steps.ps) + " + IRP " + won(r.steps.irp) + " + ISA " + won(r.steps.isa) + ")");
    lines.push("- 추가 세액공제 " + won(r.addUsable) + "원 → 총 절세 " + won(r.projectedUsable) + "원");
    lines.push("- 남은 한도 " + won(r.remainingCap) + "원" + (r.overPaid > 0 ? " / 공제 못 받은 납입액 " + won(r.overPaid) + "원" : ""));
    lines.push("※ 12월 31일까지 납입해야 2026년 귀속으로 인정됩니다. 한도 초과분은 납입연도 전환 특례로 다음 해에 공제받을 수 있습니다.");
    lastText = lines.join("\n");
  }

  function renderPlan(r, hasIncome) {
    if (!hasIncome) {
      $("#plan").innerHTML = '<li><span class="no">01</span><div><b>소득 금액을 넣어 주세요</b><p>' +
        "총급여나 종합소득금액이 있어야 공제율(16.5% 또는 13.2%)이 정해지고, 12월에 얼마를 어디로 넣어야 하는지 계산할 수 있습니다.</p></div></li>";
      return;
    }
    var plan = [];
    var inp = r.input;

    if (r.addAmount === 0) {
      plan.push({
        t: r.remainingCap === 0 ? "추가 납입 없음 — 한도 소진" : "추가 납입 없음 — 결정세액 소진",
        p: r.remainingCap === 0
          ? "공제 대상 " + wonKo(r.cap) + "를 이미 다 채웠습니다. 더 넣은 돈은 세액공제 없이 계좌에서만 굴러가므로, 12월에 무리해서 채울 이유가 없습니다."
          : "결정세액이 남아 있지 않아 더 넣어도 돌려받을 세금이 없습니다. 남은 납입 여력은 내년으로 넘기는 편이 낫습니다."
      });
    } else {
      if (r.steps.ps > 0) {
        plan.push({
          t: "1순위 · 연금저축 " + wonKo(r.steps.ps),
          p: "연금저축 단독 한도 600만 원 중 " + wonKo(Math.max(0, PS_CAP - inp.pension)) + "이 비어 있습니다. 이 계좌가 먼저인 이유는 중도인출이 비교적 자유롭기 때문입니다. 12월 31일까지 넣으면 2026년 귀속으로 인정됩니다."
        });
      }
      if (r.steps.irp > 0) {
        plan.push({
          t: "2순위 · IRP " + wonKo(r.steps.irp),
          p: "연금저축 600만 원을 채운 뒤 남는 합산 한도를 IRP로 채웁니다. DC형 퇴직연금에 본인이 추가로 넣은 돈도 같은 합산 한도에 들어가니 이미 넣은 금액을 먼저 확인하세요. 금융사에 따라 12월 31일 마감이 오후 4시처럼 이른 곳이 있어 하루 이틀 앞당기는 편이 안전합니다."
        });
      }
      if (r.steps.isa > 0) {
        plan.push({
          t: "3순위 · ISA 만기 전환 " + wonKo(r.steps.isa),
          p: "ISA 만기일로부터 60일 이내에 연금저축이나 IRP로 옮겨야 전환액의 10%(최대 300만 원)가 추가 한도로 붙습니다. 이미 60일이 지났다면 이 단계는 건너뛰고, 지금 있는 계좌의 남은 한도까지만 채우세요."
        });
      } else if (r.isaLimit === 0 && inp.pension > 0) {
        plan.push({
          t: "참고 · ISA 만기 계좌가 있다면",
          p: "올해 만기된 ISA를 만기일부터 60일 이내에 연금계좌로 옮기면, 옮긴 금액의 10%(최대 300만 원)가 공제 한도에 더 붙습니다. 3,000만 원을 옮기면 300만 원이 늘어 " + pct(r.rate) + " 기준 " + wonKo(PIT.creditOf(ISA_CAP, r.pint)) + "을 더 돌려받습니다."
        });
      }
    }

    plan.push({
      t: "결정세액 먼저 확인",
      p: "세액공제는 낼 세금에서만 빠지므로, 공제 전 결정세액이 " + wonKo(r.needTaxFor900) + "(" + wonKo(TOTAL_CAP) + " 기준)보다 적으면 한도를 다 채워도 일부는 사라집니다. 홈택스 '연말정산 미리보기'(12월 18일까지)나 작년 원천징수영수증의 결정세액을 보고, 위 '직접 입력'에 넣으면 실제 환급액 기준으로 다시 계산합니다."
    });

    if (r.overPaid > 0 || r.lost > 0) {
      plan.push({
        t: "공제 못 받은 돈은 다음 해로",
        p: "공제받지 못한 납입액" + (r.overPaid > 0 ? " " + wonKo(r.overPaid) : "") +
          "은 계좌에 원금으로 남습니다. 소득세법 시행령 제118조의3의 납입연도 전환 특례로 신청하면 그해 납입분으로 돌려 공제받을 수 있습니다. 홈택스에서 '연금보험료 등 소득·세액공제 확인서'를 발급해 금융사에 내고, 12월 31일까지 신청을 마쳐야 이번 연말정산에 들어갑니다."
      });
    }

    plan.push({
      t: "회사에 낼 서류",
      p: "금융사가 발급하는 연금납입확인서가 있어야 회사 연말정산에 반영됩니다. 국세청에 자료가 제출된 계좌는 간소화 서비스에 자동으로 뜨지만, 12월 말에 넣은 금액은 늦게 반영될 수 있으니 납입 직후 확인서를 받아 두세요."
    });

    $("#plan").innerHTML = plan.map(function (x, i) {
      return '<li><span class="no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span><div><b>" + x.t + "</b><p>" + x.p + "</p></div></li>";
    }).join("");
  }

  function renderAccounts(r, hasIncome) {
    if (!hasIncome) {
      $("#accounts-body").innerHTML = '<tr><td colspan="4" class="td-empty">소득 금액을 넣으면 계좌별 한도가 표시됩니다.</td></tr>';
      return;
    }
    var inp = r.input;
    var body = "";
    body += "<tr><td>연금저축" + '<span class="td-sub">단독 한도 600만 원</span></td>' +
      '<td class="num">' + won(inp.pension) + "</td>" +
      '<td class="num">' + won(r.psBase) + "</td>" +
      '<td class="num">' + won(Math.max(0, PS_CAP - inp.pension)) + "</td></tr>";
    body += "<tr><td>IRP · DC 추가납입" + '<span class="td-sub">합산 900만 원 안에서</span></td>' +
      '<td class="num">' + won(inp.irp) + "</td>" +
      '<td class="num">' + won(r.irpCredited) + "</td>" +
      '<td class="num">' + won(Math.max(0, r.irpAllowed - r.irpCredited)) + "</td></tr>";
    body += "<tr><td>ISA 만기 전환" + '<span class="td-sub">전환액의 10% · 최대 300만 원</span></td>' +
      '<td class="num">' + won(inp.isa) + "</td>" +
      '<td class="num">' + won(r.isaPocketUsed) + "</td>" +
      '<td class="num">' + won(Math.max(0, r.isaLimit - r.isaPocketUsed)) + "</td></tr>";
    body += '<tr class="is-now"><td>합계</td>' +
      '<td class="num">' + won(r.declared) + "</td>" +
      '<td class="num">' + won(r.credited) + "</td>" +
      '<td class="num">' + won(r.remainingCap) + "</td></tr>";
    $("#accounts-body").innerHTML = body;
    $("#accounts-note").innerHTML = "ISA 전환액은 연금저축·IRP 납입액에 이미 포함된 금액입니다. 합계에 두 번 더하지 마세요. " +
      "공제 대상은 납입 원금 기준이고, 연금계좌 납입한도는 " + wonKo(r.payCap) + "입니다(ISA 전환액만큼 별도 증가).";
  }

  var LADDER = [
    { amt: 3000000, k: "300만 원", d: "연금저축 일부" },
    { amt: 6000000, k: "600만 원", d: "연금저축 단독 한도" },
    { amt: 9000000, k: "900만 원", d: "연금저축 600 + IRP 300" },
    { amt: 12000000, k: "1,200만 원", d: "ISA 전환 300 추가" }
  ];

  function renderLadder(r, hasIncome) {
    var body = "";
    var now = hasIncome ? r.projectedCredited : -1;
    var reached = -1;
    LADDER.forEach(function (x, idx) { if (now >= x.amt) reached = idx; });
    LADDER.forEach(function (x, idx) {
      var c1 = PIT.creditOf(x.amt, 15), c2 = PIT.creditOf(x.amt, 12);
      body += '<tr class="' + (idx === reached ? "is-now" : "") + '">' +
        "<td>" + x.k + '<span class="td-sub">' + x.d + "</span></td>" +
        '<td class="num">' + won(c1) + "</td>" +
        '<td class="num">' + won(c2) + "</td></tr>";
    });
    $("#ladder-body").innerHTML = body;
    $("#ladder-note").textContent = hasIncome
      ? "음영은 지금 납입액과 12월 추가 납입을 더한 금액이 도달한 구간입니다. 단위는 원이고, 지방소득세 10%를 포함한 절세액입니다."
      : "단위는 원이고, 결정세액이 충분할 때의 최대 절세액입니다.";
  }

  /* ---------------------------------------------------- 이벤트 */
  ["#income", "#pension", "#irp", "#isa", "#taxbefore"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { comma(this); render(); });
  });

  $$("#seg-type button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.type = b.getAttribute("data-type");
      $$("#seg-type button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });

  $$("#seg-tax button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.taxState = b.getAttribute("data-tax");
      $$("#seg-tax button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      $("#tax-row").hidden = state.taxState !== "input";
      if (state.taxState === "input" && !num($("#taxbefore").value)) {
        $("#taxbefore").value = "1,485,000";
      }
      render();
    });
  });

  $$(".chip[data-income]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#income").value = parseInt(c.getAttribute("data-income"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-pension]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#pension").value = parseInt(c.getAttribute("data-pension"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-irp]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#irp").value = parseInt(c.getAttribute("data-irp"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-isa]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#isa").value = parseInt(c.getAttribute("data-isa"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-tax]").forEach(function (c) {
    c.addEventListener("click", function () {
      state.taxState = "input";
      $$("#seg-tax button").forEach(function (x) {
        x.setAttribute("aria-pressed", x.getAttribute("data-tax") === "input" ? "true" : "false");
      });
      $("#tax-row").hidden = false;
      $("#taxbefore").value = parseInt(c.getAttribute("data-tax"), 10).toLocaleString("ko-KR");
      render();
    });
  });

  var SAMPLE = { type: "work", income: "5,000", pension: "3,000,000", irp: "0", isa: "0", tax: "enough" };
  $("#sample").addEventListener("click", function () {
    state.type = "work";
    state.taxState = "enough";
    $$("#seg-type button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-type") === "work" ? "true" : "false"); });
    $$("#seg-tax button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-tax") === "enough" ? "true" : "false"); });
    $("#tax-row").hidden = true;
    $("#income").value = SAMPLE.income;
    $("#pension").value = SAMPLE.pension;
    $("#irp").value = SAMPLE.irp;
    $("#isa").value = SAMPLE.isa;
    $("#taxbefore").value = "1,485,000";
    render();
  });
  $("#reset").addEventListener("click", function () {
    state.type = "work";
    state.taxState = "enough";
    $$("#seg-type button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-type") === "work" ? "true" : "false"); });
    $$("#seg-tax button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-tax") === "enough" ? "true" : "false"); });
    $("#tax-row").hidden = true;
    ["#income", "#pension", "#irp", "#isa", "#taxbefore"].forEach(function (k) { $(k).value = ""; });
    render();
    $("#income").focus();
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
    if (!lastText) { n.textContent = "소득 금액을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  render();
})();
