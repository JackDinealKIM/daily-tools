/* 2026 부동산 양도소득세 계산기 — 1세대 1주택 비과세·12억 초과 안분, 장기보유특별공제,
   기본세율 8단계 누진, 조정대상지역 다주택 중과(+20%p·+30%p), 단기 보유 70%·60%,
   지방소득세 10%, 2026. 5. 10. 다주택 중과 부활 반영.

   근거: 소득세법 제89조 제1항 제3호(1세대 1주택 비과세)·제95조(장기보유특별공제)
         ·제103조(양도소득 기본공제 250만 원)·제104조(세율)
         ·시행령 제154조(보유기간)·제155조(1세대 1주택 특례)·제156조(고가주택)
         ·소득세법 제104조 제1항 제1호 기본세율(6~45%, 8단계)

   세율은 1만분율(1/10000) 정수, 세액은 10원 미만을 버린다(국고금관리법 제47조).
   100% 브라우저 로컬 처리 — 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var GCT = {};

  var THRESH = 1200000000;      /* 1세대 1주택 비과세 기준 — 양도가액 12억 원 */
  var BASIC = 2500000;          /* 양도소득 기본공제 250만 원 (연 1회) */

  function floor10(x) { return Math.floor(x / 10) * 10; }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v));
    if (!isFinite(n)) n = lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  /* ---------------------------------------------------- 기본세율 8단계
     과세표준 상한 / 세율(BP) / 누진공제(원) — 소득세법 제104조 제1항 제1호 */
  GCT.BRACKETS = [
    { up: 14000000, rate: 600, prog: 0 },
    { up: 50000000, rate: 1500, prog: 1260000 },
    { up: 88000000, rate: 2400, prog: 5760000 },
    { up: 150000000, rate: 3500, prog: 15440000 },
    { up: 300000000, rate: 3800, prog: 19940000 },
    { up: 500000000, rate: 4000, prog: 25940000 },
    { up: 1000000000, rate: 4200, prog: 35940000 },
    { up: Infinity, rate: 4500, prog: 65940000 }
  ];

  GCT.bracket = function (base) {
    for (var i = 0; i < GCT.BRACKETS.length; i++) {
      if (base <= GCT.BRACKETS[i].up) return GCT.BRACKETS[i];
    }
    return GCT.BRACKETS[GCT.BRACKETS.length - 1];
  };

  /* 누진세액 = 과세표준 × (기본세율 + 가산) − 누진공제 */
  function proTax(base, addBP) {
    if (base <= 0) return 0;
    var b = GCT.bracket(base);
    var t = Math.floor(base * (b.rate + (addBP || 0)) / 10000 - b.prog);
    return t > 0 ? t : 0;
  }

  /* ---------------------------------------------------- 장기보유특별공제율(BP)
     1세대 1주택(3년 이상 보유 + 2년 이상 거주): 보유 연 4%·최대 40% + 거주 연 4%·최대 40% = 최대 80%
     그 밖의 부동산: 3년 6%부터 1년마다 +2%, 15년 이상 30%
     조정대상지역 다주택 중과·보유 3년 미만·분양권: 0% */
  function ltBPFor(i, heavy) {
    if (i.type === "right" && i.kind === "bunyang") return 0;
    if (heavy) return 0;
    if (i.hold < 3) return 0;
    var one = i.type === "single" || i.type === "single_tax" || i.type === "temp2";
    if (one && i.live >= 2) return Math.min(i.hold, 10) * 400 + Math.min(i.live, 10) * 400;
    var p = 6 + (i.hold - 3) * 2;
    return (p > 30 ? 30 : p) * 100;
  }
  GCT.ltBP = function (i, heavy) { return ltBPFor(i, heavy); };

  /* ---------------------------------------------------- 입력 정규화 */
  var TYPES = ["single", "single_tax", "temp2", "adj2", "adj3", "multi", "right"];

  GCT.norm = function (o) {
    o = o || {};
    var type = TYPES.indexOf(o.type) >= 0 ? o.type : "single";
    var hold = clampInt(o.hold == null ? 0 : o.hold, 0, 40);
    var live = clampInt(o.live == null ? 0 : o.live, 0, 40);
    var rawLive = live;
    if (live > hold) live = hold;
    return {
      type: type,
      kind: o.kind === "ipju" ? "ipju" : "bunyang",
      sale: Math.max(0, Math.floor(Number(o.sale) || 0)),
      buy: Math.max(0, Math.floor(Number(o.buy) || 0)),
      exp: Math.max(0, Math.floor(Number(o.exp) || 0)),
      hold: hold,
      live: live,
      rawLive: rawLive,
      basicDeduct: !!o.basicDeduct,
      relief: !!o.relief
    };
  };

  /* ---------------------------------------------------- 계산 */
  GCT.calc = function (raw) {
    var i = GCT.norm(raw);
    var out = { input: i, type: i.type, kind: i.kind };

    /* 1) 양도차익 */
    var diff = i.sale - i.buy - i.exp;
    out.sale = i.sale; out.buy = i.buy; out.exp = i.exp;
    out.gainTotal = diff > 0 ? diff : 0;
    out.loss = diff < 0 ? -diff : 0;

    /* 2) 1세대 1주택 비과세와 고가주택 안분 */
    var one = i.type === "single" || i.type === "temp2";
    var oneByHold = one && i.hold >= 2;                 /* 비과세 기본 요건: 2년 이상 보유 */
    var nonTax = oneByHold && i.sale > 0 && i.sale <= THRESH;
    var ratio = 1;
    if (oneByHold && i.sale > THRESH) ratio = (i.sale - THRESH) / i.sale;
    if (nonTax) ratio = 0;
    out.oneHouse = one;
    out.oneByHold = oneByHold;
    out.nonTax = nonTax;
    out.ratio = ratio;
    out.gainTaxable = nonTax ? 0 : Math.floor(out.gainTotal * ratio);
    out.ratioPct = ratio;                               /* 0~1 */

    /* 3) 조정대상지역 다주택 중과 (2026. 5. 10. 부활, 보완조치 시 배제) */
    var heavyType = i.type === "adj2" || i.type === "adj3";
    var heavy = heavyType && !i.relief;
    out.heavyType = heavyType;
    out.heavy = heavy;
    out.reliefApplied = heavyType && i.relief;

    /* 4) 장기보유특별공제 */
    var lBP = nonTax ? 0 : ltBPFor(i, heavy);
    out.ltBP = lBP;
    out.ltPct = lBP / 10000;
    out.ltDeduct = Math.floor(out.gainTaxable * lBP / 10000);

    /* 5) 기본공제와 과세표준 */
    out.basicDeduct = i.basicDeduct && !nonTax ? BASIC : 0;
    out.base = Math.max(0, out.gainTaxable - out.ltDeduct - out.basicDeduct);

    /* 6) 세율 */
    var rmode, addBP = 0, b = GCT.bracket(out.base);
    if (i.type === "right" && i.kind === "bunyang") {
      rmode = i.hold < 1 ? "short70" : "short60";
    } else if (i.hold < 1) {
      rmode = "short70";
    } else if (i.hold < 2) {
      rmode = "short60";
    } else if (heavy) {
      rmode = i.type === "adj3" ? "heavy30" : "heavy20";
    } else {
      rmode = "basic";
    }
    if (rmode === "short70") { out.rateBP = 7000; out.prog = 0; }
    else if (rmode === "short60") { out.rateBP = 6000; out.prog = 0; }
    else if (rmode === "heavy20") { addBP = 2000; out.rateBP = b.rate + 2000; out.prog = b.prog; }
    else if (rmode === "heavy30") { addBP = 3000; out.rateBP = b.rate + 3000; out.prog = b.prog; }
    else { out.rateBP = b.rate; out.prog = b.prog; }
    out.rmode = rmode;
    out.addBP = addBP;
    out.bracketRateBP = b.rate;

    /* 7) 세액 */
    if (nonTax) {
      out.tax = 0;
    } else if (rmode === "short70") {
      out.tax = floor10(Math.max(0, Math.floor(out.base * 7000 / 10000)));
    } else if (rmode === "short60") {
      out.tax = floor10(Math.max(0, Math.floor(out.base * 6000 / 10000)));
    } else {
      out.tax = floor10(proTax(out.base, addBP));
    }
    out.local = floor10(out.tax / 10);                  /* 지방소득세 = 양도소득세의 10% */
    out.total = out.tax + out.local;
    out.effRate = out.gainTotal > 0 ? out.total / out.gainTotal : 0;

    /* 8) 이유 분류 */
    if (nonTax) out.reason = "nontax";
    else if (oneByHold && i.sale > THRESH) out.reason = "high";
    else if (i.type === "temp2") out.reason = "temp2";
    else if (i.type === "single" || i.type === "single_tax") out.reason = "one";
    else if (heavy) out.reason = i.type === "adj3" ? "heavy30" : "heavy20";
    else if (heavyType && i.relief) out.reason = "relief";
    else if (i.type === "multi") out.reason = "multi";
    else out.reason = "right";

    return out;
  };

  /* ---------------------------------------------------- 이름표 */
  GCT.TYPE_LABEL = {
    single: "1세대 1주택",
    single_tax: "1세대 1주택(일반과세)",
    temp2: "일시적 2주택(특례)",
    adj2: "조정대상지역 2주택",
    adj3: "조정대상지역 3주택 이상",
    multi: "비조정 다주택",
    right: "분양권·입주권"
  };

  GCT.rateLabel = function (r) {
    if (r.nonTax) return "비과세 0원";
    switch (r.rmode) {
      case "short70": return "단기 70%";
      case "short60": return "단기 60%";
      case "heavy20": return "기본세율 + 20%p";
      case "heavy30": return "기본세율 + 30%p";
      default: return "기본세율 " + (r.rateBP / 100) + "%";
    }
  };

  if (typeof window !== "undefined") window.GCT = GCT;
  if (typeof module !== "undefined" && module.exports) module.exports = GCT;
  if (typeof document === "undefined") return;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { type: "single", kind: "bunyang" };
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
    var eok = Math.floor(abs / 100000000);
    var man = Math.floor((abs % 100000000) / 10000);
    var rest = abs % 10000;
    if (eok > 0) {
      var s = sign + eok.toLocaleString("ko-KR") + "억";
      if (man) s += " " + man.toLocaleString("ko-KR") + "만";
      if (rest) s += " " + rest.toLocaleString("ko-KR");
      return s + " 원";
    }
    if (!rest) return sign + man.toLocaleString("ko-KR") + "만 원";
    return sign + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function pctOf(v) {
    var p = v * 100;
    return (Math.round(p * 100) / 100).toFixed(p % 1 ? 2 : 0) + "%";
  }
  function pctRate(v) { return (v * 100).toFixed(2).replace(/\.?0+$/, "") + "%"; }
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
      type: state.type,
      kind: state.kind,
      sale: num($("#sale").value),
      buy: num($("#buy").value),
      exp: num($("#exp").value),
      hold: num($("#hold").value),
      live: num($("#live").value),
      basicDeduct: $("#basic").checked,
      relief: $("#relief").checked
    };
  }

  function reasonText(r, i) {
    switch (r.reason) {
      case "nontax": return "1세대 1주택 비과세";
      case "high": return "1세대 1주택 고가주택 12억 초과 안분";
      case "temp2": return "일시적 2주택 특례";
      case "one": return "1세대 1주택 일반과세";
      case "heavy20": return "조정대상지역 2주택 중과";
      case "heavy30": return "조정대상지역 3주택 이상 중과";
      case "relief": return "중과배제 보완조치(일반과세)";
      case "multi": return "비조정대상지역 다주택 일반과세";
      default: return i.type === "right" && i.kind === "ipju" ? "조합원입주권" : "분양권";
    }
  }

  /* ---------------------------------------------------- 비교 계산 */
  function compareRows(inp) {
    var base = {
      sale: inp.sale, buy: inp.buy, exp: inp.exp, hold: inp.hold, live: inp.live,
      basicDeduct: inp.basicDeduct, relief: false, kind: inp.kind
    };
    var list = [
      { k: "1세대 1주택", type: "single" },
      { k: "1세대 1주택 일반", type: "single_tax" },
      { k: "비조정 다주택", type: "multi" },
      { k: "조정 2주택 중과", type: "adj2" },
      { k: "조정 3주택 중과", type: "adj3" }
    ];
    return list.map(function (x) {
      var o = {};
      for (var k in base) o[k] = base[k];
      o.type = x.type;
      var c = GCT.calc(o);
      return { k: x.k, type: x.type, c: c };
    });
  }

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var r = GCT.calc(inp);

    var isRight = inp.type === "right";
    var isOneHouse = inp.type === "single" || inp.type === "single_tax" || inp.type === "temp2";
    var isHeavyType = inp.type === "adj2" || inp.type === "adj3";

    $("#kind-wrap").hidden = !isRight;
    $("#live-wrap").hidden = !isOneHouse;
    $("#relief").disabled = !isHeavyType;
    if (!isHeavyType) $("#relief").checked = false;
    $("#type-hint").innerHTML = isRight
      ? "분양권은 보유 1년 미만 70%, 1년 이상 60%로 기간과 관계없이 단기세율이고 장기보유특별공제가 없습니다. 조합원입주권은 주택처럼 2년 이상이면 기본세율입니다."
      : isHeavyType
        ? "조정대상지역 다주택 중과는 2026년 5월 10일부터 다시 적용됩니다. 2주택은 기본세율 +20%p, 3주택 이상은 +30%p에 장기보유특별공제가 배제됩니다."
        : "1세대 1주택은 2년 이상 보유하면 양도가액 12억 원까지 비과세입니다. 12억 원을 넘으면 넘은 비율만큼만 과세합니다.";

    /* 확인 메시지 */
    var msgs = [];
    if (!inp.sale || !inp.buy) msgs.push("양도가액과 취득가액을 넣어야 세금이 계산됩니다.");
    if (inp.sale && inp.buy && inp.sale < inp.buy) msgs.push("양도가액이 취득가액보다 적어 양도차손이 났습니다. 이 경우 양도소득세는 0원입니다.");
    if (inp.exp > inp.sale * 0.3 && inp.sale) msgs.push("필요경비가 양도가액의 30%를 넘습니다. 자본적 지출·양도비용 증빙이 있는지 확인하세요.");
    if ((inp.type === "single" || inp.type === "temp2") && inp.hold < 2 && inp.sale) {
      msgs.push("보유 2년 미만이라 1세대 1주택 비과세를 받을 수 없습니다. 단기세율로 계산했습니다.");
    }
    if (inp.type === "single_tax" && inp.hold >= 3 && inp.live >= 2) {
      msgs.push("보유 3년·거주 2년이면 1세대 1주택 비과세 요건을 충족할 수 있습니다. 다주택·상속 등 다른 사유가 없다면 위 유형을 \u201c1세대 1주택\u201d으로 바꿔 보세요.");
    }
    if (inp.type === "temp2" && inp.sale > THRESH) {
      msgs.push("일시적 2주택 특례는 종전 주택을 기한(3년, 둘 다 조정대상지역이면 2년) 안에 처분해야 유지됩니다.");
    }
    if (isOneHouse && inp.live > inp.hold) msgs.push("거주기간이 보유기간보다 길 수 없습니다. 보유기간까지만 반영했습니다.");
    if (isHeavyType && inp.relief) msgs.push("2026년 5월 9일 이전에 매매계약을 체결하고 계약금을 낸 사실이 증명되면 중과 대신 일반 누진세율과 일반 장기보유특별공제(최대 30%)가 적용됩니다.");
    if (inp.type === "right" && inp.kind === "ipju" && inp.hold < 2) msgs.push("조합원입주권을 2년 미만 보유하면 70%·60% 단기세율이 적용됩니다.");
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    var big = $("#rbig"), sub = $("#rsub"), kv = "";

    if (!inp.sale || !inp.buy) {
      big.innerHTML = "—<small>원</small>";
      sub.innerHTML = "양도가액과 <b>취득가액</b>을 넣으면 양도소득세와 지방소득세가 나옵니다.";
      $("#rkv").innerHTML = row("양도차익", "양도가액 − 취득가액 − 필요경비", "—") +
        row("과세 대상", "1세대 1주택 12억 초과분 안분", "—") +
        row("장기보유특별공제", "최대 80%", "—") +
        row("과세표준", "차익 − 장특공 − 250만 원", "—");
      $("#rnote").textContent = "입력값은 브라우저 안에서만 계산되고 어디에도 전송되지 않습니다.";
      $("#verdict").innerHTML = "양도가액과 취득가액을 넣으면 <b>낼 세금과 적용 세율</b>이 나옵니다.";
      $("#verdict-n").textContent = "같은 차익이라도 1세대 1주택인지, 조정대상지역 다주택인지에 따라 세금이 몇 배로 달라집니다.";
      lastText = "";
      renderTables(inp, r, false);
      return;
    }

    /* 큰 숫자 — 총 납부액 */
    if (r.nonTax) {
      big.innerHTML = "0<small>원</small>";
      sub.innerHTML = "양도가액 <b>" + wonKo(inp.sale) + "</b>이 12억 원 이하이고 보유 2년을 넘어 <b>1세대 1주택 비과세</b>입니다. 신고할 양도소득금액이 없습니다.";
    } else {
      big.innerHTML = won(r.total) + "<small>원</small>";
      sub.innerHTML = "양도소득세 <b>" + won(r.tax) + "원</b> + 지방소득세 " + won(r.local) +
        "원 · 실효 " + pctRate(r.effRate) + " (양도차익 대비)";
    }

    /* 단계별 */
    kv += row("양도가액", "", won(inp.sale) + " 원");
    kv += row("취득가액", "", "−" + won(inp.buy) + " 원");
    if (inp.exp) kv += row("필요경비", "취득세·중개보수·자본적지출 등", "−" + won(inp.exp) + " 원");
    kv += row("양도차익", "양도가액 − 취득가액 − 필요경비", won(r.gainTotal) + " 원", "kv__row--sum");

    if (r.nonTax) {
      kv += row("비과세", "1세대 1주택 · 12억 원 이하", "전액 비과세");
      kv += row("과세표준", "", "0 원");
      kv += row("양도소득세", "", "0 원");
      kv += row("지방소득세", "양도소득세의 10%", "0 원");
    } else {
      if (r.ratio < 1) {
        kv += row("고가주택 안분", "(" + wonKo(inp.sale) + " − 12억) ÷ " + wonKo(inp.sale) + " = " + pctOf(r.ratio),
          "과세 " + pctOf(r.ratio));
        kv += row("과세 양도차익", "양도차익 × 안분율", won(r.gainTaxable) + " 원");
      } else {
        kv += row("과세 양도차익", "전액 과세", won(r.gainTaxable) + " 원");
      }
      kv += row("장기보유특별공제", r.ltBP ? pctOf(r.ltPct) + " (보유 " + inp.hold + "년·거주 " + r.input.live + "년)" : "해당 없음",
        r.ltDeduct ? "−" + won(r.ltDeduct) + " 원" : "0 원");
      kv += row("기본공제", r.basicDeduct ? "연 1회 250만 원" : "적용 안 함",
        r.basicDeduct ? "−" + won(r.basicDeduct) + " 원" : "0 원");
      kv += row("과세표준", "차익 − 장특공 − 기본공제", won(r.base) + " 원", "kv__row--sum");
      kv += row("적용 세율", GCT.rateLabel(r) + (r.prog ? " · 누진공제 " + wonKo(r.prog) : ""), pctOf(r.rateBP / 10000));
      kv += row("양도소득세", "과세표준 × 세율 − 누진공제", won(r.tax) + " 원", "kv__row--total");
      kv += row("지방소득세", "양도소득세의 10%", won(r.local) + " 원");
      kv += row("합계", "양도소득세 + 지방소득세", won(r.total) + " 원", "kv__row--sum");
      kv += row("실효세율", "양도차익 대비", pctRate(r.effRate));
    }
    $("#rkv").innerHTML = kv;

    $("#rnote").innerHTML = "세액은 10원 미만을 버렸습니다. 필요경비에 넣은 자본적 지출은 세금계산서·영수증 등 증빙이 있어야 인정되고, 취득가액을 실제 거래가액으로 확인할 수 없으면 환산취득가로 다시 계산해야 합니다.";

    /* 판정 문장 */
    var v = $("#verdict"), vn = $("#verdict-n");
    var next5 = null;
    if (r.reason === "high" || (isOneHouse && !r.nonTax)) {
      next5 = GCT.calc({ type: inp.type, kind: inp.kind, sale: inp.sale, buy: inp.buy, exp: inp.exp, hold: Math.max(inp.hold + 5, 5), live: Math.max(r.input.live + 5, 5), basicDeduct: inp.basicDeduct, relief: inp.relief });
    }

    if (r.reason === "nontax") {
      v.innerHTML = "12억 원 이하 1세대 1주택이라 <b>양도소득세 0원</b>입니다. 신고 의무는 없지만, 12억 원을 <b>" + wonKo(THRESH - inp.sale + 1) + "</b>만 넘으면 넘는 부분부터 과세됩니다.";
      vn.textContent = "비과세 요건은 2년 이상 보유이고, 2017년 8월 3일 이후 조정대상지역에서 취득했다면 2년 이상 거주도 필요합니다. 취득 당시 조정대상지역이었다면 거주기간을 확인하세요.";
    } else if (r.reason === "high") {
      v.innerHTML = "양도가액이 12억 원을 넘어 <b>넘는 비율 " + pctOf(r.ratio) + "</b>만 과세합니다. 양도차익 " + wonKo(r.gainTotal) +
        " 중 " + wonKo(r.gainTaxable) + "이 과세 대상이고, 장기보유특별공제 " + pctOf(r.ltPct) + "를 빼고 <b>" + wonKo(r.total) + "</b>을 냅니다.";
      vn.textContent = "12억 원 초과 안분은 양도가액 기준입니다. 장기보유특별공제도 과세되는 비율만큼만 반영됩니다." +
        (next5 && next5.total < r.total
          ? " 5년 더 보유·거주하면 장특공이 " + pctOf(next5.ltPct) + "로 늘어 세금이 " + wonKo(r.total - next5.total) + " 줄어듭니다."
          : " 지금도 장특공 한도(80%)를 채웠다면 더 보유해도 세금이 줄지 않으므로, 팔 시점은 다른 이유로 정하셔도 됩니다.");
    } else if (r.reason === "heavy20" || r.reason === "heavy30") {
      v.innerHTML = "<b>" + reasonText(r, inp) + "</b>로 기본세율 " + pctOf(r.bracketRateBP / 10000) + "에 " +
        (r.addBP / 100) + "%p를 더한 <b>" + pctOf(r.rateBP / 10000) + " + 장특공 0%</b>가 적용됩니다. " + wonKo(r.total) + "입니다.";
      vn.textContent = "2026년 5월 10일부터 조정대상지역 다주택 중과가 다시 적용됩니다. 같은 조건의 1세대 1주택과 비교하면 " +
        wonKo(Math.max(r.total - GCT.calc({ type: "single", sale: inp.sale, buy: inp.buy, exp: inp.exp, hold: inp.hold, live: r.input.live, basicDeduct: inp.basicDeduct }).total, 0)) + " 차이입니다.";
    } else if (r.reason === "relief") {
      v.innerHTML = "중과배제 보완조치로 <b>일반 누진세율 " + pctOf(r.rateBP / 10000) + "</b>, 일반 장기보유특별공제 " +
        (r.ltBP ? pctOf(r.ltPct) : "0%") + "가 적용되어 " + wonKo(r.total) + "입니다.";
      vn.textContent = "보완조치를 못 받으면 같은 조건이 중과로 계산되어 세금이 크게 늘어납니다. 계약일과 계약금 지급 사실을 증명할 서류를 준비하세요.";
    } else if (r.reason === "temp2") {
      v.innerHTML = "일시적 2주택 특례로 <b>1세대 1주택처럼</b> 계산해 " + wonKo(r.total) + "입니다. " +
        (r.ratio < 1 ? "12억 원 초과분 " + pctOf(r.ratio) + "만 과세했습니다." : "양도가액이 12억 원 이하라 비과세입니다.");
      vn.textContent = "신규 주택 취득일부터 3년 이내(둘 다 조정대상지역이면 2년)에 종전 주택을 처분해야 특례가 유지됩니다. 기한을 넘기면 1세대 2주택으로 다시 계산해 차액을 추징합니다.";
    } else if (r.reason === "one") {
      v.innerHTML = "1세대 1주택이지만 비과세 요건을 채우지 못해 <b>전액 과세</b>됩니다. 장특공 " +
        (r.ltBP ? pctOf(r.ltPct) : "0%") + "를 적용해 " + wonKo(r.total) + "입니다.";
      vn.textContent = "2년 이상 보유하지 않았거나, 조정대상지역 취득 후 2년을 거주하지 않은 경우입니다. 보유·거주 3년·2년을 넘기면 장특공이 최대 80%까지 늘어납니다.";
    } else if (r.reason === "multi") {
      v.innerHTML = "비조정대상지역 다주택은 중과 없이 <b>기본 누진세율 " + pctOf(r.rateBP / 10000) + "</b>과 일반 장특공 " +
        (r.ltBP ? pctOf(r.ltPct) : "0%") + "로 계산해 " + wonKo(r.total) + "입니다.";
      vn.textContent = "주택이 조정대상지역에 있으면 같은 2주택이라도 +20%p, 3주택 이상은 +30%p 중과되고 장특공이 0%가 됩니다.";
    } else {
      v.innerHTML = (inp.kind === "ipju" ? "조합원입주권" : "분양권") + "은 <b>" + GCT.rateLabel(r) + "</b>로 계산해 " + wonKo(r.total) + "입니다.";
      vn.textContent = inp.kind === "ipju"
        ? "조합원입주권은 주택으로 보아 2년 이상 보유하면 기본세율과 일반 장특공(최대 30%)이 적용됩니다."
        : "분양권은 보유기간과 지역에 관계없이 1년 미만 70%, 1년 이상 60%이고 장기보유특별공제가 없습니다.";
    }

    renderTables(inp, r, true);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 양도소득세] " + wonKo(inp.sale) + " 양도 · " + reasonText(r, inp));
    lines.push("- 취득가액 " + wonKo(inp.buy) + (inp.exp ? " · 필요경비 " + wonKo(inp.exp) : ""));
    lines.push("- 보유 " + inp.hold + "년 · 거주 " + r.input.live + "년 · 양도차익 " + wonKo(r.gainTotal));
    if (r.nonTax) {
      lines.push("- 1세대 1주택 비과세 (양도가액 12억 원 이하) → 0원");
    } else {
      if (r.ratio < 1) lines.push("- 12억 초과 안분 " + pctOf(r.ratio) + " → 과세 양도차익 " + wonKo(r.gainTaxable));
      lines.push("- 장특공 " + (r.ltBP ? pctOf(r.ltPct) : "0%") + " " + wonKo(r.ltDeduct) + " · 기본공제 " + wonKo(r.basicDeduct));
      lines.push("- 과세표준 " + wonKo(r.base) + " · 세율 " + GCT.rateLabel(r));
      lines.push("- 양도소득세 " + wonKo(r.tax) + " + 지방소득세 " + wonKo(r.local) + " = " + wonKo(r.total));
    }
    lines.push("※ 신고는 양도일이 속하는 달의 말일부터 2개월(예정신고), 다음 해 5월 31일(확정신고). 실제 고지액과 다를 수 있습니다.");
    lastText = lines.join("\n");
  }

  /* ---------------------------------------------------- 표 */
  function renderTables(inp, r, live) {
    /* 1) 보유·거주 기간별 */
    var t1 = $("#hold-body");
    if (!inp.sale || !inp.buy) {
      t1.innerHTML = '<tr><td colspan="5" class="td-empty">양도가액과 취득가액을 넣으면 기간별 세액이 표시됩니다.</td></tr>';
    } else {
      var holds = [3, 5, 10, 15];
      var body = holds.map(function (h) {
        var c = GCT.calc({
          type: inp.type, kind: inp.kind, sale: inp.sale, buy: inp.buy, exp: inp.exp,
          hold: h, live: h, basicDeduct: inp.basicDeduct, relief: inp.relief
        });
        var isNow = h === inp.hold && c.ltBP === r.ltBP;
        return '<tr' + (isNow ? ' class="is-now"' : "") + "><td>보유·거주 " + h + "년</td>" +
          '<td class="num">' + (c.ltBP ? pctOf(c.ltPct) : "0%") + "</td>" +
          '<td class="num">' + won(c.base) + "</td>" +
          '<td class="num">' + won(c.tax) + "</td>" +
          '<td class="num">' + won(c.total) + "</td></tr>";
      }).join("");
      t1.innerHTML = body;
    }
    $("#hold-note").textContent = "보유기간과 거주기간을 같은 햇수로 늘렸을 때입니다(1세대 1주택 80% 한도). 현재 조건이 강조되어 있습니다. 단위는 원입니다.";

    /* 2) 주택 수·지역별 */
    var t2 = $("#type-body");
    if (!inp.sale || !inp.buy) {
      t2.innerHTML = '<tr><td colspan="5" class="td-empty">양도가액과 취득가액을 넣으면 유형별 세액이 표시됩니다.</td></tr>';
    } else {
      var rows = compareRows(inp);
      t2.innerHTML = rows.map(function (x) {
        var c = x.c;
        var isNow = x.type === inp.type || (x.type === "single" && inp.type === "temp2");
        return '<tr' + (isNow ? ' class="is-now"' : "") + "><td>" + x.k + "</td>" +
          '<td class="num">' + (c.ltBP ? pctOf(c.ltPct) : "0%") + "</td>" +
          '<td class="num">' + (c.nonTax ? "비과세" : pctOf(c.rateBP / 10000)) + "</td>" +
          '<td class="num">' + won(c.tax) + "</td>" +
          '<td class="num">' + won(c.total) + "</td></tr>";
      }).join("");
    }
    $("#type-note").textContent = "같은 양도가액·취득가액·기간에서 유형만 바꾼 값입니다. 조정 2·3주택은 2026. 5. 10. 이후 중과 기준이고, 보완조치를 적용하면 일반과세로 바뀝니다.";
  }

  /* ---------------------------------------------------- 이벤트 */
  $$("#seg-type button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.type = b.getAttribute("data-type");
      $$("#seg-type button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  $$("#seg-kind button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.kind = b.getAttribute("data-kind");
      $$("#seg-kind button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  ["#sale", "#buy", "#exp"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { comma(this); render(); });
  });
  ["#hold", "#live"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { render(); });
  });
  ["#basic", "#relief"].forEach(function (sel) {
    $(sel).addEventListener("change", function () { render(); });
  });
  $$(".chip[data-sale]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#sale").value = parseInt(c.getAttribute("data-sale"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-hold]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#hold").value = c.getAttribute("data-hold");
      render();
    });
  });

  var SAMPLE = { type: "single", kind: "bunyang", sale: "1,500,000,000", buy: "500,000,000", exp: "20,000,000", hold: "10", live: "10" };
  function setType(t, k) {
    state.type = t; if (k) state.kind = k;
    $$("#seg-type button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-type") === t ? "true" : "false"); });
    $$("#seg-kind button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-kind") === state.kind ? "true" : "false"); });
  }
  $("#sample").addEventListener("click", function () {
    setType("single", "bunyang");
    $("#sale").value = SAMPLE.sale;
    $("#buy").value = SAMPLE.buy;
    $("#exp").value = SAMPLE.exp;
    $("#hold").value = SAMPLE.hold;
    $("#live").value = SAMPLE.live;
    $("#basic").checked = true;
    $("#relief").checked = false;
    render();
  });
  $("#reset").addEventListener("click", function () {
    setType("single", "bunyang");
    ["#sale", "#buy", "#exp"].forEach(function (s) { $(s).value = ""; });
    $("#hold").value = "10";
    $("#live").value = "10";
    $("#basic").checked = true;
    $("#relief").checked = false;
    render();
    $("#sale").focus();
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
    if (!lastText) { n.textContent = "양도가액과 취득가액을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  render();
})();
