/* 2026 재산세 & 종합부동산세(종부세) 계산기 — 단독·부부 공동명의 비교
   근거(2026년 과세분, 과세기준일 2026-06-01):
     지방세법 제110조·제111조·제111조의2(1세대 1주택 세율 특례)·제112조(도시지역분)·제151조(지방교육세),
     지방세법 시행령 제109조(2026년 1세대 1주택 공정시장가액비율 43/44/45%, 그 외 60%),
     종합부동산세법 제8조(과세표준)·제9조(세율·세액공제·공제할 재산세액)·제10조(세부담상한),
     같은 법 시행령 제2조의4(공정시장가액비율 60%)·제4조의3(공제할 재산세액 계산식),
     농어촌특별세법 제4조(종부세액의 20%).
   2027년 1월 1일 시행 개정(법률 제22153호)은 2026년 과세분에 적용하지 않는다.
   100% 브라우저 로컬 처리. 입력값은 서버로 전송하지 않는다. */
(function () {
  "use strict";

  var MAN = 10000;
  var EUK = 100000000;

  /* ---- 재산세(지방세) ---- (과세표준 상한, 세율 bp=1/10000, 누진공제) */
  var PT_GENERAL = [
    [60000000, 10, 0],
    [150000000, 15, 30000],
    [300000000, 25, 180000],
    [Infinity, 40, 630000]
  ];
  var PT_SPECIAL = [
    [60000000, 5, 0],
    [150000000, 10, 30000],
    [300000000, 20, 180000],
    [Infinity, 35, 630000]
  ];
  var PT_RATE_CAP = 900000000;     /* 1세대 1주택 세율 특례: 시가표준액 9억 원 이하 */
  var PT_URBAN_BP = 14;            /* 도시지역분 0.14% */
  var PT_EDU_PCT = 20;             /* 지방교육세: 재산세 본세의 20% */

  /* ---- 종합부동산세 ---- */
  var JB_RATE = 60;                /* 공정시장가액비율 60% */
  var JB_DED_SINGLE = 1200000000;  /* 1세대 1주택자 12억 */
  var JB_DED_ETC = 900000000;      /* 그 밖의 개인(다주택·공동명의 각자) 9억 */
  var JB_DED_CORP = 0;             /* 법인 0 */
  var JB_BRACKETS_2 = [            /* 2주택 이하: (과표 상한, 세율 per-mille, 누진공제) */
    [300000000, 5, 0],
    [600000000, 7, 600000],
    [1200000000, 10, 2400000],
    [2500000000, 13, 6000000],
    [5000000000, 15, 11000000],
    [9400000000, 20, 36000000],
    [Infinity, 27, 101800000]
  ];
  var JB_BRACKETS_3 = [            /* 3주택 이상 */
    [300000000, 5, 0],
    [600000000, 7, 600000],
    [1200000000, 10, 2400000],
    [2500000000, 20, 14400000],
    [5000000000, 30, 39400000],
    [9400000000, 40, 89400000],
    [Infinity, 50, 183400000]
  ];
  var JB_CORP_2 = 27;              /* 법인 2주택 이하 2.7% */
  var JB_CORP_3 = 50;              /* 법인 3주택 이상 5.0% */
  var JB_AGE_CREDIT = [[70, 40], [65, 30], [60, 20]];   /* 만 나이 이상 → % */
  var JB_HOLD_CREDIT = [[15, 50], [10, 40], [5, 20]];   /* 보유기간 이상 → % */
  var JB_CREDIT_CAP = 80;
  var JB_CAP_PCT = 150;            /* 세부담상한 150% */
  var FARM_PCT = 20;               /* 농어촌특별세: 종부세액의 20% */

  function pick(table, base) {
    for (var i = 0; i < table.length; i++) {
      if (table[i][0] === Infinity || base <= table[i][0]) return [table[i][1], table[i][2]];
    }
    return [table[table.length - 1][1], table[table.length - 1][2]];
  }
  function mulDiv(a, b, d) {
    /* 정확한 (a×b)÷d 버림 — 2^53을 넘는 곱도 BigInt로 정확히 계산 */
    a = Math.round(a); b = Math.round(b); d = Math.round(d);
    if (d <= 0) return 0;
    if (typeof BigInt === "function") {
      try {
        return Number((BigInt(a) * BigInt(b)) / BigInt(d));
      } catch (e) { /* 폴백 */ }
    }
    return Math.floor(a * b / d);
  }

  var PTL = {};

  PTL.ptRatioPct = function (housePrice, oneSpecial) {
    if (!oneSpecial) return 60;
    if (housePrice <= 3 * EUK) return 43;
    if (housePrice <= 6 * EUK) return 44;
    return 45;
  };

  /* 재산세 1인분. basePrice = 그 사람의 지분 공시가격(단독이면 전체)
     비율 구간·세율 특례(9억 이하)는 주택 전체 시가표준액(housePrice) 기준 */
  PTL.pt = function (basePrice, housePrice, oneSpecial, urban) {
    var p = Math.max(0, Math.floor(basePrice || 0));
    var ratio = PTL.ptRatioPct(housePrice, oneSpecial);
    var base = Math.floor(p * ratio / 100);
    var specialRate = !!(oneSpecial && housePrice <= PT_RATE_CAP);
    var sel = pick(specialRate ? PT_SPECIAL : PT_GENERAL, base);
    var principal = Math.max(0, Math.floor(base * sel[0] / 10000) - sel[1]);
    var std = pick(PT_GENERAL, base);
    var stdTax = Math.max(0, Math.floor(base * std[0] / 10000) - std[1]);
    var urbanTax = urban ? Math.floor(base * PT_URBAN_BP / 10000) : 0;
    var eduTax = Math.floor(principal * PT_EDU_PCT / 100);
    return {
      sharePrice: p, ratioPct: ratio, base: base, specialRate: specialRate,
      bp: sel[0], deduct: sel[1], principal: principal,
      stdBp: std[0], stdTax: stdTax,
      urban: urbanTax, edu: eduTax, total: principal + urbanTax + eduTax,
      oneSpecial: !!oneSpecial
    };
  };

  PTL.agePct = function (age) {
    for (var i = 0; i < JB_AGE_CREDIT.length; i++) {
      if (age >= JB_AGE_CREDIT[i][0]) return JB_AGE_CREDIT[i][1];
    }
    return 0;
  };
  PTL.holdPct = function (years) {
    for (var i = 0; i < JB_HOLD_CREDIT.length; i++) {
      if (years >= JB_HOLD_CREDIT[i][0]) return JB_HOLD_CREDIT[i][1];
    }
    return 0;
  };

  /* 주택분 종부세 1인분 */
  PTL.jb = function (sharePrice, deduction, houseCount, corp, pt, age, years, oneCredit) {
    var sp = Math.max(0, Math.floor(sharePrice || 0));
    var excess = Math.max(0, sp - deduction);
    var base = Math.floor(excess * JB_RATE / 100);
    var ratePm, gross, ratePct;
    if (corp) {
      ratePm = houseCount >= 3 ? JB_CORP_3 : JB_CORP_2;
      gross = Math.floor(base * ratePm / 1000);
      ratePct = ratePm / 10;
    } else {
      var b = pick(houseCount >= 3 ? JB_BRACKETS_3 : JB_BRACKETS_2, base);
      ratePm = b[0];
      gross = Math.max(0, Math.floor(base * ratePm / 1000) - b[1]);
      ratePct = ratePm / 10;
    }

    /* 공제할 재산세액 — 종부세법 시행령 제4조의3:
       재산세 본세 × (종부세 과표 × 재산세 공정시장가액비율 × 재산세 표준세율 구간세율)
                  ÷ (재산세 과표에 표준세율을 적용한 재산세 상당액) */
    var num = Math.floor(base * pt.ratioPct * pt.stdBp / 1000000);
    var den = pt.stdTax;
    var propDeduct = 0;
    if (den > 0 && num > 0 && pt.principal > 0) {
      propDeduct = Math.min(pt.principal, mulDiv(pt.principal, num, den));
    }
    var afterProp = Math.max(0, gross - propDeduct);

    var creditPct = 0;
    if (oneCredit) {
      creditPct = Math.min(JB_CREDIT_CAP, PTL.agePct(age) + PTL.holdPct(years));
    }
    var credit = Math.floor(afterProp * creditPct / 100);
    var beforeCap = afterProp - credit;
    return {
      sharePrice: sp, deduction: deduction, taxableExcess: excess, base: base,
      ratePct: ratePct, gross: gross, propDeduct: propDeduct, afterProp: afterProp,
      creditPct: creditPct, credit: credit, beforeCap: beforeCap,
      capCut: 0, final: beforeCap, corp: !!corp, houseCount: houseCount
    };
  };

  function finish(records, prevTotal, personal) {
    var i;
    var ptPrincipal = 0, ptUrban = 0, ptEdu = 0, ptTotal = 0, ptBase = 0;
    var jtBase = 0, jtGross = 0, jtProp = 0, jtCredit = 0, jtBefore = 0, jtFinal = 0;
    for (i = 0; i < records.length; i++) {
      ptPrincipal += records[i].pt.principal;
      ptUrban += records[i].pt.urban;
      ptEdu += records[i].pt.edu;
      ptTotal += records[i].pt.total;
      ptBase += records[i].pt.base;
      jtBase += records[i].jt.base;
      jtGross += records[i].jt.gross;
      jtProp += records[i].jt.propDeduct;
      jtCredit += records[i].jt.credit;
      jtBefore += records[i].jt.beforeCap;
    }
    var cut = 0;
    if (personal && prevTotal > 0) {
      var now = ptPrincipal + jtBefore;
      var cap = Math.floor(prevTotal * JB_CAP_PCT / 100);
      var excess = Math.max(0, now - cap);
      var order = records.map(function (r, idx) { return idx; });
      order.sort(function (a, b) { return records[b].jt.beforeCap - records[a].jt.beforeCap; });
      for (i = 0; i < order.length && excess > 0; i++) {
        var rec = records[order[i]];
        var take = Math.min(excess, rec.jt.beforeCap);
        rec.jt.final = rec.jt.beforeCap - take;
        rec.jt.capCut = take;
        excess -= take;
        cut += take;
      }
    }
    for (i = 0; i < records.length; i++) jtFinal += records[i].jt.final;
    var farm = Math.floor(jtFinal * FARM_PCT / 100);
    return {
      records: records,
      ptBase: ptBase, ptPrincipal: ptPrincipal, ptUrban: ptUrban, ptEdu: ptEdu, ptTotal: ptTotal,
      jtBase: jtBase, jtGross: jtGross, jtPropDeduct: jtProp, jtCredit: jtCredit,
      jtBeforeCap: jtBefore, capCut: cut, jtFinal: jtFinal, farmTax: farm,
      grandTotal: ptTotal + jtFinal + farm
    };
  }

  PTL.scenarioSingle = function (price, age, years, prevTotal, urban) {
    var pt = PTL.pt(price, price, true, urban);
    var jt = PTL.jb(price, JB_DED_SINGLE, 2, false, pt, age, years, true);
    return finish([{ who: "본인", pt: pt, jt: jt }], prevTotal, true);
  };

  PTL.jointShares = function (price, sharePct) {
    var s1 = Math.floor(price * sharePct / 100);
    return [s1, price - s1];
  };

  PTL.scenarioJoint = function (price, sharePct, prevTotal, urban) {
    var sh = PTL.jointShares(price, sharePct);
    var recs = [];
    var names = ["본인", "배우자"];
    for (var i = 0; i < 2; i++) {
      var pt = PTL.pt(sh[i], price, true, urban);
      var jt = PTL.jb(sh[i], JB_DED_ETC, 2, false, pt, 0, 0, false);
      recs.push({ who: names[i], pt: pt, jt: jt });
    }
    return finish(recs, prevTotal, true);
  };

  PTL.scenarioMulti = function (price, houseCount, prevTotal, urban) {
    var pt = PTL.pt(price, price, false, urban);
    var jt = PTL.jb(price, JB_DED_ETC, houseCount >= 3 ? 3 : 2, false, pt, 0, 0, false);
    return finish([{ who: "본인", pt: pt, jt: jt }], prevTotal, true);
  };

  PTL.scenarioCorp = function (price, houseCount, urban) {
    var pt = PTL.pt(price, price, false, urban);
    var jt = PTL.jb(price, JB_DED_CORP, houseCount >= 3 ? 3 : 2, true, pt, 0, 0, false);
    return finish([{ who: "법인", pt: pt, jt: jt }], 0, false);
  };

  PTL.norm = function (inp) {
    inp = inp || {};
    var typ = inp.type;
    if (typ !== "single" && typ !== "joint" && typ !== "multi" && typ !== "corp") typ = "single";
    var price = Math.max(0, Math.floor(Number(inp.price) || 0));
    var share = Math.floor(Number(inp.share) || 50);
    if (share > 99) share = 99;
    if (share < 1) share = 1;
    var mc = (Number(inp.multiCount) || 2) >= 3 ? 3 : 2;
    var age = Math.min(120, Math.max(0, Math.floor(Number(inp.age) || 0)));
    var years = Math.min(80, Math.max(0, Math.floor(Number(inp.years) || 0)));
    var prev = Math.max(0, Math.floor(Number(inp.prevTotal) || 0));
    var urban = (inp.urban === 0 || inp.urban === false || inp.urban === "0" || inp.urban === "false") ? 0 : 1;
    return { type: typ, price: price, share: share, multiCount: mc, age: age, years: years, prevTotal: prev, urban: urban };
  };

  PTL.calc = function (inp) {
    var n = PTL.norm(inp);
    var prev = n.type === "corp" ? 0 : n.prevTotal;
    var urban = !!n.urban;
    var single = PTL.scenarioSingle(n.price, n.age, n.years, prev, urban);
    var joint = PTL.scenarioJoint(n.price, n.share, prev, urban);
    var primary;
    if (n.type === "joint") primary = joint;
    else if (n.type === "multi") primary = PTL.scenarioMulti(n.price, n.multiCount, prev, urban);
    else if (n.type === "corp") primary = PTL.scenarioCorp(n.price, n.multiCount, urban);
    else primary = single;
    return { input: n, primary: primary, single: single, joint: joint, diff: single.grandTotal - joint.grandTotal };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = PTL;
  if (typeof document === "undefined") return;
  window.PTJB = PTL;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lastText = "";
  var shareTimer = null;
  var activePreset = "";
  var activeType = "single";

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(Number(n) || 0).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(Number(n) || 0);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 10000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / 10000), rest = abs % 10000;
    if (!rest) return out + man.toLocaleString("ko-KR") + "만 원";
    return out + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function signed(n) {
    n = Math.round(Number(n) || 0);
    if (!n) return "—";
    return (n > 0 ? "+" : "−") + Math.abs(n).toLocaleString("ko-KR");
  }
  function eokText(price) {
    var eok = price / EUK;
    var s = eok.toFixed(2).replace(/\.?0+$/, "");
    return s + "억 원";
  }
  function bpPct(bp) {
    var s = (bp / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return s + "%";
  }
  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  var TYPE_LABEL = {
    single: "1세대 1주택 단독명의",
    joint: "부부 공동명의 (1주택)",
    multi: "개인 다주택",
    corp: "법인"
  };

  /* ---------------------------------------------------- 프리셋 4종 */
  var PRESETS = {
    p1: { type: "single", price: 1500000000, share: 50, multiCount: 2, age: 40, years: 5, prevTotal: 0, urban: true },
    p2: { type: "joint", price: 2000000000, share: 50, multiCount: 2, age: 50, years: 5, prevTotal: 0, urban: true },
    p3: { type: "single", price: 2500000000, share: 50, multiCount: 2, age: 65, years: 15, prevTotal: 0, urban: true },
    p4: { type: "multi", price: 3000000000, share: 50, multiCount: 3, age: 50, years: 10, prevTotal: 0, urban: true }
  };

  function read() {
    return {
      type: activeType,
      price: num($("#price").value) * MAN,
      share: Math.min(99, Math.max(1, num($("#share-num").value) || 50)),
      multiCount: parseInt($("#multi-count").value, 10) || 2,
      age: Math.min(120, num($("#age").value)),
      years: Math.min(80, num($("#years").value)),
      prevTotal: num($("#prev").value),
      urban: $("#urban").checked
    };
  }

  function writeInputs(q) {
    var n = PTL.norm(q);
    activeType = n.type;
    $$(".seg button[data-type]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-type") === n.type ? "true" : "false");
    });
    $("#price").value = n.price ? won(Math.round(n.price / MAN)) : "";
    $("#share").value = String(n.share);
    $("#share-num").value = String(n.share);
    $("#multi-count").value = String(n.multiCount);
    $("#age").value = n.age ? String(n.age) : "";
    $("#years").value = n.years ? String(n.years) : "";
    $("#prev").value = n.prevTotal ? won(n.prevTotal) : "";
    $("#urban").checked = !!n.urban;
    syncTypeUi(n);
  }

  function syncTypeUi(n) {
    var showCount = (n.type === "multi" || n.type === "corp");
    $("#count-wrap").style.display = showCount ? "" : "none";
    $("#count-label").textContent = n.type === "corp" ? "법인 주택 수" : "보유 주택 수";
    var sharePct = n.share;
    $("#share-label").innerHTML = "본인 지분 <b>" + sharePct + "%</b> · 배우자 <b>" + (100 - sharePct) + "%</b>";
    $("#age-wrap").style.opacity = (n.type === "single" || n.type === "joint") ? "1" : ".55";
    $("#years-wrap").style.opacity = (n.type === "single" || n.type === "joint") ? "1" : ".55";
  }

  function syncPreset(key) {
    activePreset = key || "";
    $$(".chip[data-preset]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === activePreset ? "true" : "false");
    });
  }
  function clearPreset() { syncPreset(""); }

  function applyPreset(key) {
    if (!PRESETS[key]) return;
    writeInputs(PRESETS[key]);
    syncPreset(key);
    render();
  }
  function presetKeyOf(q) {
    var n = PTL.norm(q);
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var p = PTL.norm(PRESETS[keys[i]]);
      var same = true;
      Object.keys(p).forEach(function (k) { if (p[k] !== n[k]) same = false; });
      if (same) return keys[i];
    }
    return "";
  }

  /* ---------------------------------------------------- 결과 렌더 */
  function kvRow(k, sub, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
  }

  function fmtRatePct(r) {
    var s = (Math.round(r.ratePct * 100) / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return s + "%";
  }

  function render() {
    var inp = read();
    var r = PTL.calc(inp);
    var p = r.primary;
    var n = r.input;
    var isTwo = n.type === "joint";           /* 본인·배우자 2인 계산 */
    var isUnit = (n.type === "single" || n.type === "joint");

    /* ---- 경고·안내 ---- */
    var msgs = [];
    if (n.price <= 0) msgs.push("공시가격을 넣어야 재산세·종부세가 계산됩니다.");
    if (n.type === "single" && n.price > 0 && n.price <= JB_DED_SINGLE) {
      msgs.push("공시가격이 12억 원 이하라 종부세 과세표준이 0원입니다(재산세만 계산).");
    }
    if (n.type === "joint" && n.price > 0) {
      var shares = PTL.jointShares(n.price, n.share);
      if (Math.max(shares[0], shares[1]) <= JB_DED_ETC) {
        msgs.push("지분 공시가격이 각각 9억 원 이하라 종부세가 0원입니다(재산세만 계산).");
      }
    }
    if (n.type === "multi" && n.price > 0 && n.price <= JB_DED_ETC) {
      msgs.push("공시가격 합산액이 9억 원 이하라 종부세 과세표준이 0원입니다.");
    }
    if (n.type === "multi") {
      msgs.push("다주택 재산세는 주택별로 따로 과세됩니다. 이 도구는 합산 공시가격을 한 주택으로 본 추정치로 계산하므로 실제 재산세는 더 낮을 수 있습니다.");
    }
    if (n.type === "corp") {
      msgs.push("법인은 기본공제 0원, 2주택 이하 2.7%·3주택 이상 5.0% 단일세율, 세액공제·세부담상한 없음으로 계산합니다.");
    }
    if (n.type === "joint" && (n.age >= 60 || n.years >= 5)) {
      msgs.push("부부 공동명의(특례 미신청)는 종부세 세액공제가 없습니다. 9월 16~30일에 공동명의 1주택자 과세특례를 신청하면 단독명의처럼 12억 원 공제와 연령·보유기간 세액공제를 받습니다.");
    }
    if (p.capCut > 0) {
      msgs.push("세부담상한(직전 연도 총세액의 150%)으로 종부세 " + won(p.capCut) + "원을 깎았습니다.");
    }
    if (n.prevTotal > 0 && n.type === "corp") {
      msgs.push("법인에는 세부담상한을 적용하지 않아 직전 연도 총세액은 계산에 넣지 않았습니다.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    /* ---- 큰 숫자 ---- */
    var big = $("#rbig"), sub = $("#rsub");
    big.innerHTML = won(p.grandTotal) + "<small>원</small>";
    sub.innerHTML = "재산세 <b>" + won(p.ptTotal) + "원</b> + 종부세 <b>" + won(p.jtFinal) + "원</b> + 농어촌특별세 <b>" + won(p.farmTax) + "원</b>";

    /* ---- 요약 KV ---- */
    var kv = "";
    kv += kvRow("공시가격", isTwo ? "부부 합산 · 지분 " + n.share + ":" + (100 - n.share) : (n.type === "multi" ? "합산 · " + (n.multiCount >= 3 ? "3주택 이상" : "2주택") : (n.type === "corp" ? "합산" : "1주택")), won(n.price) + " 원");
    var ratioTxt = "";
    if (isTwo) ratioTxt = "지분별 합산 · 1세대 1주택 특례 " + p.records[0].pt.ratioPct + "%";
    else if (n.type === "single") ratioTxt = "1세대 1주택 특례 " + p.records[0].pt.ratioPct + "%";
    else ratioTxt = "일반 60%";
    kv += kvRow("재산세 과세표준", ratioTxt, won(p.ptBase) + " 원");
    kv += kvRow("재산세 본세", isTwo ? "지분별 세율표 적용 합계" : (p.records[0].pt.specialRate ? "1세대 1주택 세율 특례" : "표준세율"), won(p.ptPrincipal) + " 원");
    kv += kvRow("도시지역분", n.urban ? "과세표준 × 0.14%" : "제외", won(p.ptUrban) + " 원");
    kv += kvRow("지방교육세", "재산세 본세 × 20%", won(p.ptEdu) + " 원");
    kv += kvRow("재산세 합계", "본세 + 도시지역분 + 지방교육세", won(p.ptTotal) + " 원", "kv__row--sum");
    var dedTxt = n.type === "single" ? "기본공제 12억" : (n.type === "corp" ? "법인 공제 0원" : (n.type === "joint" ? "각자 공제 9억 (합 18억)" : "기본공제 9억"));
    kv += kvRow("종부세 과세표준", dedTxt + " · 공정시장가액비율 60%", won(p.jtBase) + " 원");
    kv += kvRow("종부세 산출세액", (n.type === "corp" ? "법인 " + (n.multiCount >= 3 ? "5.0%" : "2.7%") + " 단일세율" : "누진세율"), won(p.jtGross) + " 원");
    kv += kvRow("공제할 재산세액", "이중과세 조정", "−" + won(p.jtPropDeduct) + " 원");
    kv += kvRow("1세대 1주택 세액공제", n.type === "single" ? ("연령 " + PTL.agePct(n.age) + "% + 보유 " + PTL.holdPct(n.years) + "%") : "해당 없음", "−" + won(p.jtCredit) + " 원");
    if (n.prevTotal > 0 && n.type !== "corp") kv += kvRow("세부담상한 차감", "직전 연도 총세액 × 150%", "−" + won(p.capCut) + " 원");
    kv += kvRow("결정 종부세", "산출 − 공제 − 세액공제 − 상한", won(p.jtFinal) + " 원", "kv__row--sum");
    kv += kvRow("농어촌특별세", "결정 종부세 × 20%", won(p.farmTax) + " 원");
    kv += kvRow("총 보유세", "재산세 + 종부세 + 농어촌특별세", won(p.grandTotal) + " 원", "kv__row--sum");
    $("#rkv").innerHTML = kv;

    /* ---- 단독 vs 공동명의 비교 ---- */
    var sg = r.single, jn = r.joint, d = r.diff;   /* diff = 단독 − 공동 */
    var verdict, vn;
    var cmpNote;
    if (isUnit) {
      if (d > 0) {
        verdict = "<b>부부 공동명의</b>가 " + won(Math.abs(d)) + "원 유리합니다. (단독 " + won(sg.grandTotal) + "원 vs 공동명의 " + won(jn.grandTotal) + "원)";
      } else if (d < 0) {
        verdict = "<b>1세대 1주택 단독명의</b>가 " + won(Math.abs(d)) + "원 유리합니다. (단독 " + won(sg.grandTotal) + "원 vs 공동명의 " + won(jn.grandTotal) + "원)";
      } else {
        verdict = "단독명의와 공동명의(특례 미신청)의 총 보유세가 <b>" + won(sg.grandTotal) + "원</b>으로 같습니다.";
      }
      vn = "단독명의는 1세대 1주택자(12억 공제·연령·보유기간 세액공제), 공동명의는 과세특례를 신청하지 않은 경우(각자 9억 공제·세액공제 없음)입니다. 공동명의 1주택자는 9월 16~30일에 '공동명의 1주택자 과세특례'를 신청하면 단독명의와 같은 방식(12억 공제 + 세액공제, 납세의무자는 부부가 합의해 선택)으로 과세되며, 그때 세액은 위 '단독명의' 금액과 같습니다.";
    } else {
      verdict = "현재 보유 형태는 <b>" + TYPE_LABEL[n.type] + "</b>입니다 — 단독·공동명의 비교는 1주택(단독·공동명의)에서만 적용됩니다. 아래 표는 같은 공시가격·나이·보유기간 기준의 1주택 단독 vs 공동명의 참고 비교입니다.";
      vn = "다주택 개인은 기본공제 9억 원과 주택 수별 세율(2주택 이하 0.5~2.7%, 3주택 이상 0.5~5.0%), 세액공제 없음으로 계산합니다. 공동명의로 지분을 나누면 각자 9억 원을 공제받지만, 각자 2주택 이상이 되면 주택 수에 따른 세율이 달라집니다.";
    }
    $("#verdict").innerHTML = verdict;
    $("#verdict-n").textContent = vn;

    function sumField(sc, f) { return sc[f]; }
    var cmpRows = [
      ["재산세 과세표준", sumField(sg, "ptBase"), sumField(jn, "ptBase")],
      ["재산세 본세", sg.ptPrincipal, jn.ptPrincipal],
      ["도시지역분", sg.ptUrban, jn.ptUrban],
      ["지방교육세", sg.ptEdu, jn.ptEdu],
      ["재산세 합계", sg.ptTotal, jn.ptTotal],
      ["종부세 과세표준", sg.jtBase, jn.jtBase],
      ["종부세 산출세액", sg.jtGross, jn.jtGross],
      ["공제할 재산세액", sg.jtPropDeduct, jn.jtPropDeduct],
      ["1세대 1주택 세액공제", sg.jtCredit, jn.jtCredit],
      ["세부담상한 차감", sg.capCut, jn.capCut],
      ["결정 종부세", sg.jtFinal, jn.jtFinal],
      ["농어촌특별세", sg.farmTax, jn.farmTax]
    ];
    var cmpHtml = cmpRows.map(function (row) {
      var df = row[1] - row[2];
      return "<tr><td>" + row[0] + "</td>" +
        '<td class="num">' + won(row[1]) + "</td>" +
        '<td class="num">' + won(row[2]) + "</td>" +
        '<td class="num">' + signed(df) + "</td></tr>";
    }).join("");
    cmpHtml += '<tr class="is-now"><td>총 보유세</td>' +
      '<td class="num">' + won(sg.grandTotal) + "</td>" +
      '<td class="num">' + won(jn.grandTotal) + "</td>" +
      '<td class="num">' + signed(sg.grandTotal - jn.grandTotal) + "</td></tr>";
    $("#cmp-body").innerHTML = cmpHtml;
    $("#cmp-note").textContent = "차이 = 단독명의 − 공동명의(양수면 단독이 더 많음). 두 방식 모두 같은 공시가격·나이·보유기간" +
      (n.prevTotal > 0 && n.type !== "corp" ? "·직전연도 총세액" : "") + "을 적용했습니다. 공동명의 지분은 본인 " + n.share + "% : 배우자 " + (100 - n.share) + "%입니다.";

    /* ---- 재산세 계산 과정 표 ---- */
    var ptHead = $("#pt-body");
    function cellPair(fn) {
      if (isTwo) return fn(p.records[0].pt) + "</td><td class=\"num\">" + fn(p.records[1].pt);
      return fn(p.records[0].pt) + "</td><td class=\"num\">—";
    }
    function numCellPair(fn) {
      if (isTwo) return '<td class="num">' + fn(p.records[0].pt) + '</td><td class="num">' + fn(p.records[1].pt);
      return '<td class="num">' + fn(p.records[0].pt) + '</td><td class="num">—';
    }
    var ptRows = "";
    ptRows += "<tr><td>공시가격 (지분)</td>" + numCellPair(function (x) { return won(x.sharePrice); }) + '<td class="num">' + won(n.price) + "</td></tr>";
    ptRows += "<tr><td>공정시장가액비율</td>" + cellPair(function (x) { return x.oneSpecial ? "1세대 1주택 특례 " + x.ratioPct + "%" : "일반 " + x.ratioPct + "%"; }) + "<td>—</td></tr>";
    ptRows += "<tr><td>과세표준</td>" + numCellPair(function (x) { return won(x.base); }) + '<td class="num">' + won(p.ptBase) + "</td></tr>";
    ptRows += "<tr><td>적용 세율 (구간)</td>" + cellPair(function (x) { return bpPct(x.bp) + (x.specialRate ? " (특례)" : " (표준)"); }) + "<td>—</td></tr>";
    ptRows += "<tr><td>산출세액 (본세)</td>" + numCellPair(function (x) { return won(x.principal); }) + '<td class="num">' + won(p.ptPrincipal) + "</td></tr>";
    ptRows += "<tr><td>도시지역분</td>" + numCellPair(function (x) { return won(x.urban); }) + '<td class="num">' + won(p.ptUrban) + "</td></tr>";
    ptRows += "<tr><td>지방교육세</td>" + numCellPair(function (x) { return won(x.edu); }) + '<td class="num">' + won(p.ptEdu) + "</td></tr>";
    ptRows += '<tr class="is-now"><td>재산세 합계</td>' + numCellPair(function (x) { return won(x.total); }) + '<td class="num">' + won(p.ptTotal) + "</td></tr>";
    ptHead.innerHTML = ptRows;

    var ptNote;
    if (isTwo) {
      ptNote = "공동명의는 지분별로 각자 납세의무자가 되어 지분 공시가격 × 공정시장가액비율(" + p.records[0].pt.ratioPct + "%, 주택 전체 공시가격 기준)로 과표를 내고, 세율표도 각자에게 따로 적용합니다. 재산세 본세 × 20%가 지방교육세, 과세표준 × 0.14%가 도시지역분입니다.";
    } else if (n.type === "single") {
      ptNote = "1세대 1주택 특례 공정시장가액비율(" + p.records[0].pt.ratioPct + "%)과 " + (p.records[0].pt.specialRate ? "공시가격 9억 원 이하 세율 특례(" + bpPct(p.records[0].pt.bp) + ")" : "표준세율(" + bpPct(p.records[0].pt.bp) + ", 공시가격 9억 원 초과라 세율 특례 없음)") + "를 적용했습니다. 재산세 본세 × 20%가 지방교육세, 과세표준 × 0.14%가 도시지역분입니다.";
    } else {
      ptNote = "다주택·법인은 1세대 1주택 특례가 없어 공정시장가액비율 60%와 표준세율을 적용합니다. " + (n.type === "multi" ? "합산 공시가격을 한 주택으로 본 추정치입니다." : "법인의 주택별 재산세는 합산 공시가격 기준 추정치입니다.");
    }
    $("#pt-note").textContent = ptNote;

    /* ---- 종부세 계산 과정 표 ---- */
    function jtNumPair(fn) {
      if (isTwo) return '<td class="num">' + fn(p.records[0].jt) + '</td><td class="num">' + fn(p.records[1].jt);
      return '<td class="num">' + fn(p.records[0].jt) + '</td><td class="num">—';
    }
    function jtTxtPair(fn) {
      if (isTwo) return fn(p.records[0].jt) + "</td><td class=\"num\">" + fn(p.records[1].jt);
      return fn(p.records[0].jt) + "</td><td class=\"num\">—";
    }
    var jtRows = "";
    jtRows += "<tr><td>공시가격 (지분)</td>" + jtNumPair(function (x) { return won(x.sharePrice); }) + '<td class="num">' + won(n.price) + "</td></tr>";
    jtRows += "<tr><td>기본공제</td>" + jtNumPair(function (x) { return won(x.deduction); }) + '<td class="num">' + won(p.records.reduce(function (s, rr) { return s + rr.jt.deduction; }, 0)) + "</td></tr>";
    jtRows += "<tr><td>과세표준 <span class=\"td-sub\">(공시 − 공제) × 60%</span></td>" + jtNumPair(function (x) { return won(x.base); }) + '<td class="num">' + won(p.jtBase) + "</td></tr>";
    jtRows += "<tr><td>세율</td>" + jtTxtPair(function (x) { return fmtRatePct(x); }) + "<td>—</td></tr>";
    jtRows += "<tr><td>산출세액</td>" + jtNumPair(function (x) { return won(x.gross); }) + '<td class="num">' + won(p.jtGross) + "</td></tr>";
    jtRows += "<tr><td>공제할 재산세액 <span class=\"td-sub\">이중과세 조정</span></td>" + jtNumPair(function (x) { return "−" + won(x.propDeduct); }) + '<td class="num">−' + won(p.jtPropDeduct) + "</td></tr>";
    jtRows += "<tr><td>차감 후 세액</td>" + jtNumPair(function (x) { return won(x.afterProp); }) + '<td class="num">' + won(p.jtGross - p.jtPropDeduct < 0 ? 0 : p.jtGross - p.jtPropDeduct) + "</td></tr>";
    jtRows += "<tr><td>1세대 1주택 세액공제 <span class=\"td-sub\">연령 + 보유기간 (최대 80%)</span></td>" + jtTxtPair(function (x) { return x.creditPct ? ("−" + won(x.credit) + " <small>(" + x.creditPct + "%)</small>") : "—"; }) + '<td class="num">−' + won(p.jtCredit) + "</td></tr>";
    if (n.prevTotal > 0 && n.type !== "corp") {
      jtRows += "<tr><td>세부담상한 차감 <span class=\"td-sub\">직전 연도 총세액 × 150%</span></td>" + jtNumPair(function (x) { return x.capCut ? "−" + won(x.capCut) : "—"; }) + '<td class="num">−' + won(p.capCut) + "</td></tr>";
    }
    jtRows += '<tr class="is-now"><td>결정 종부세</td>' + jtNumPair(function (x) { return won(x.final); }) + '<td class="num">' + won(p.jtFinal) + "</td></tr>";
    jtRows += "<tr><td>농어촌특별세 <span class=\"td-sub\">결정 종부세 × 20%</span></td><td class=\"num\">—</td><td class=\"num\">—</td>" + '<td class="num">' + won(p.farmTax) + "</td></tr>";
    jtRows += '<tr class="is-now"><td>총 보유세 <span class="td-sub">재산세 + 종부세 + 농특세</span></td><td class="num">—</td><td class="num">—</td>' + '<td class="num">' + won(p.grandTotal) + "</td></tr>";
    $("#jt-body").innerHTML = jtRows;

    var jtNote;
    if (n.type === "single") {
      jtNote = "1세대 1주택자: 기본공제 12억 원, 공정시장가액비율 60%를 빼고 누진세율(2주택 이하 0.5~2.7%)을 적용했습니다. 공제할 재산세액 = 재산세 본세 × (종부세 과표 × 재산세 공정시장가액비율 × 재산세 표준세율 구간세율) ÷ (재산세 과표 × 표준세율 상당액)입니다. 세액공제는 만 " + n.age + "세(연령 " + PTL.agePct(n.age) + "%) + 보유 " + n.years + "년(" + PTL.holdPct(n.years) + "%)으로 합산 80% 한도입니다.";
    } else if (n.type === "joint") {
      jtNote = "부부 공동명의(과세특례 미신청): 본인 " + n.share + "%·배우자 " + (100 - n.share) + "% 지분 공시가격에서 각자 9억 원을 공제하고 각자의 과표에 2주택 이하 세율(0.5~2.7%)을 적용했습니다. 세액공제는 없습니다. 농어촌특별세는 두 사람 결정 종부세 합계의 20%입니다.";
    } else if (n.type === "multi") {
      jtNote = "개인 다주택: 기본공제 9억 원, 공정시장가액비율 60%, " + (n.multiCount >= 3 ? "3주택 이상 세율(0.5~5.0%)" : "2주택 이하 세율(0.5~2.7%)") + "을 적용하고 1세대 1주택 세액공제는 없습니다. 합산 공시가격 기준입니다.";
    } else {
      jtNote = "법인: 기본공제 0원, " + (n.multiCount >= 3 ? "3주택 이상 5.0%" : "2주택 이하 2.7%") + " 단일세율, 세액공제·세부담상한 없음입니다. 합산 공시가격 기준 추정치입니다.";
    }
    $("#jt-note").textContent = jtNote;

    /* ---- 공시가격 구간별 비교표 (6억~40억) ---- */
    var levels = [600000000, 900000000, 1200000000, 1500000000, 2000000000, 2500000000, 3000000000, 4000000000];
    var near = -1, nearD = Infinity;
    if (n.price > 0) {
      levels.forEach(function (lv, i) {
        var dd = Math.abs(lv - n.price);
        if (dd < nearD) { nearD = dd; near = i; }
      });
    }
    $("#band-body").innerHTML = levels.map(function (lv, i) {
      var b = PTL.calc({ type: "single", price: lv, share: n.share, age: n.age, years: n.years, prevTotal: 0, urban: n.urban });
      var s = b.single.grandTotal, j = b.joint.grandTotal, df = s - j;
      var win = df > 0 ? "공동명의" : (df < 0 ? "단독명의" : "—");
      return "<tr" + (i === near ? ' class="is-now"' : "") + "><td>" + eokText(lv) + (i === near ? '<span class="cmp-now">내 공시가격</span>' : "") + "</td>" +
        '<td class="num">' + won(s) + "</td>" +
        '<td class="num">' + won(j) + "</td>" +
        '<td class="num">' + signed(df) + "</td>" +
        "<td>" + win + "</td></tr>";
    }).join("");
    $("#band-note").textContent = "현재 입력한 나이(" + n.age + "세)·보유기간(" + n.years + "년)과 지분율(본인 " + n.share + "% : 배우자 " + (100 - n.share) + "%)을 모든 구간에 적용했습니다. 세부담상한은 넣지 않았고, 단독명의는 1세대 1주택(12억 공제·세액공제) 기준입니다. 공동명의로 과세특례를 신청하면 단독명의와 같은 금액이 됩니다. 차이(단독 − 공동명의)가 양수면 공동명의가 유리합니다.";

    /* ---- 복사용 텍스트 ---- */
    var lines = [];
    lines.push("[2026 재산세·종부세] " + TYPE_LABEL[n.type] + " · 공시가격 " + won(n.price) + "원" + (isTwo ? " (지분 " + n.share + ":" + (100 - n.share) + ")" : ""));
    lines.push("- 재산세: 과표 " + won(p.ptBase) + "원 (본세 " + won(p.ptPrincipal) + " + 도시지역분 " + won(p.ptUrban) + " + 지방교육세 " + won(p.ptEdu) + ") = " + won(p.ptTotal) + "원");
    lines.push("- 종부세: 과표 " + won(p.jtBase) + "원 · 산출 " + won(p.jtGross) + "원 − 공제할 재산세액 " + won(p.jtPropDeduct) + "원 − 세액공제 " + won(p.jtCredit) + "원" + ((n.prevTotal > 0 && n.type !== "corp") ? " − 세부담상한 " + won(p.capCut) + "원" : "") + " = " + won(p.jtFinal) + "원");
    lines.push("- 농어촌특별세: " + won(p.farmTax) + "원");
    lines.push("- 총 보유세: " + won(p.grandTotal) + "원");
    lines.push("- 비교(1주택 단독 vs 공동명의): 단독 " + won(sg.grandTotal) + "원 vs 공동명의 " + won(jn.grandTotal) + "원 → " + (d > 0 ? "공동명의가 " + won(d) + "원 유리" : (d < 0 ? "단독명의가 " + won(-d) + "원 유리" : "같음")));
    lines.push("※ 2026년 과세분(과세기준일 6월 1일) 기준 추정치. 실제 고지서는 지자체 조례·감면·세부담상한 등에 따라 달라질 수 있습니다.");
    lastText = lines.join("\n");

    /* ---- 공유 링크 ---- */
    scheduleShare();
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
    var q = PTL.norm(read());
    return { v: 1, ty: q.type, p: q.price, sh: q.share, mc: q.multiCount, ag: q.age, yr: q.years, pv: q.prevTotal, ur: q.urban };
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
      type: p.ty, price: p.p, share: p.sh, multiCount: p.mc, age: p.ag, years: p.yr,
      prevTotal: p.pv, urban: p.ur !== 0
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
        try {
          localStorage.setItem(LS_KEY, JSON.stringify(sharePayload()));
        } catch (e2) { /* 저장 불가 */ }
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
    var inp = read();
    var r = PTL.calc(inp);
    var p = r.primary, n = r.input;
    var rows = [];
    rows.push(["2026 재산세·종합부동산세(종부세) 계산 결과 — 퀵툴즈"]);
    rows.push([]);
    rows.push(["[요약]", "값"]);
    rows.push(["보유 형태", TYPE_LABEL[n.type]]);
    rows.push(["공시가격(원)", n.price]);
    if (n.type === "joint") rows.push(["지분율(본인:배우자)", n.share + ":" + (100 - n.share)]);
    if (n.type === "single" || n.type === "joint") {
      rows.push(["만 나이", n.age]);
      rows.push(["보유기간(년)", n.years]);
    }
    rows.push(["직전연도 총세액(원)", n.prevTotal]);
    rows.push(["재산세 과세표준(원)", p.ptBase]);
    rows.push(["재산세 본세(원)", p.ptPrincipal]);
    rows.push(["도시지역분(원)", p.ptUrban]);
    rows.push(["지방교육세(원)", p.ptEdu]);
    rows.push(["재산세 합계(원)", p.ptTotal]);
    rows.push(["종부세 과세표준(원)", p.jtBase]);
    rows.push(["종부세 산출세액(원)", p.jtGross]);
    rows.push(["공제할 재산세액(원)", p.jtPropDeduct]);
    rows.push(["1세대 1주택 세액공제(원)", p.jtCredit]);
    rows.push(["세부담상한 차감(원)", p.capCut]);
    rows.push(["결정 종부세(원)", p.jtFinal]);
    rows.push(["농어촌특별세(원)", p.farmTax]);
    rows.push(["총 보유세(원)", p.grandTotal]);
    rows.push([]);
    rows.push(["[재산세 계산]", "공시가격(지분)", "공정시장가액비율(%)", "과세표준", "세율(%)", "산출세액(본세)", "도시지역분", "지방교육세", "합계"]);
    p.records.forEach(function (rec) {
      rows.push([rec.who, rec.pt.sharePrice, rec.pt.ratioPct, rec.pt.base, rec.pt.bp / 100, rec.pt.principal, rec.pt.urban, rec.pt.edu, rec.pt.total]);
    });
    rows.push(["합계", n.price, "", p.ptBase, "", p.ptPrincipal, p.ptUrban, p.ptEdu, p.ptTotal]);
    rows.push([]);
    rows.push(["[종부세 계산]", "공시가격(지분)", "기본공제", "과세표준", "세율(%)", "산출세액", "공제할 재산세액", "차감 후", "세액공제", "세액공제율(%)", "세부담상한", "결정 종부세"]);
    p.records.forEach(function (rec) {
      rows.push([rec.who, rec.jt.sharePrice, rec.jt.deduction, rec.jt.base, rec.jt.ratePct, rec.jt.gross, rec.jt.propDeduct, rec.jt.afterProp, rec.jt.credit, rec.jt.creditPct, rec.jt.capCut, rec.jt.final]);
    });
    rows.push(["합계", n.price, "", p.jtBase, "", p.jtGross, p.jtPropDeduct, p.jtGross - p.jtPropDeduct < 0 ? 0 : p.jtGross - p.jtPropDeduct, p.jtCredit, "", p.capCut, p.jtFinal]);
    rows.push(["농어촌특별세", p.farmTax]);
    rows.push([]);
    rows.push(["[단독명의 vs 부부 공동명의 비교]", "항목", "단독명의", "부부 공동명의(특례 미신청)", "차이(단독-공동)"]);
    rows.push(["", "재산세 합계", r.single.ptTotal, r.joint.ptTotal, r.single.ptTotal - r.joint.ptTotal]);
    rows.push(["", "결정 종부세", r.single.jtFinal, r.joint.jtFinal, r.single.jtFinal - r.joint.jtFinal]);
    rows.push(["", "농어촌특별세", r.single.farmTax, r.joint.farmTax, r.single.farmTax - r.joint.farmTax]);
    rows.push(["", "총 보유세", r.single.grandTotal, r.joint.grandTotal, r.diff]);
    rows.push([]);
    rows.push(["[공시가격 구간별 비교(6억~40억) — 나이 " + n.age + "세·보유 " + n.years + "년·지분 " + n.share + ":" + (100 - n.share) + "·세부담상한 제외]", "공시가격", "단독명의 총 보유세", "공동명의 총 보유세", "차이(단독-공동)"]);
    [600000000, 900000000, 1200000000, 1500000000, 2000000000, 2500000000, 3000000000, 4000000000].forEach(function (lv) {
      var b = PTL.calc({ type: "single", price: lv, share: n.share, age: n.age, years: n.years, prevTotal: 0, urban: n.urban });
      rows.push(["", lv, b.single.grandTotal, b.joint.grandTotal, b.diff]);
    });
    rows.push([]);
    rows.push(["※ 2026년 과세분(과세기준일 6월 1일) 기준 추정치입니다. 실제 고지서는 지자체 조례·감면·세부담상한·과세표준상한 등에 따라 달라질 수 있습니다."]);
    return rows.map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
  }
  function downloadCSV() {
    var csv = "\uFEFF" + buildCSV();
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "2026-재산세-종부세-계산.csv";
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
  var LS_KEY = "quicktools.property-tax-jongbuse.v1";

  function setType(t) {
    activeType = t;
    $$(".seg button[data-type]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-type") === t ? "true" : "false");
    });
    syncTypeUi(PTL.norm(read()));
    clearPreset();
    render();
  }

  function setShare(v) {
    v = Math.min(99, Math.max(1, Math.floor(Number(v) || 50)));
    $("#share").value = String(v);
    $("#share-num").value = String(v);
    syncTypeUi(PTL.norm(read()));
  }

  function bind() {
    $$(".seg button[data-type]").forEach(function (c) {
      c.addEventListener("click", function () { setType(c.getAttribute("data-type")); });
    });
    $("#price").addEventListener("input", function () { comma($("#price")); clearPreset(); render(); });
    $("#prev").addEventListener("input", function () { comma($("#prev")); clearPreset(); render(); });
    $("#age").addEventListener("input", function () { clearPreset(); render(); });
    $("#years").addEventListener("input", function () { clearPreset(); render(); });
    $("#share").addEventListener("input", function () {
      setShare($("#share").value); clearPreset(); render();
    });
    $("#share-num").addEventListener("input", function () {
      var v = num($("#share-num").value);
      if (v >= 1 && v <= 99) { $("#share").value = String(v); }
      syncTypeUi(PTL.norm(read()));
      clearPreset(); render();
    });
    $("#share-num").addEventListener("blur", function () {
      setShare(num($("#share-num").value) || 50); clearPreset(); render();
    });
    $("#multi-count").addEventListener("change", function () { clearPreset(); render(); });
    $("#urban").addEventListener("change", function () { clearPreset(); render(); });

    $$(".chip[data-preset]").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });
    $$(".chip[data-price]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#price").value = parseInt(c.getAttribute("data-price"), 10).toLocaleString("ko-KR");
        clearPreset(); render();
      });
    });
    $$(".chip[data-age]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#age").value = c.getAttribute("data-age");
        clearPreset(); render();
      });
    });
    $$(".chip[data-years]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#years").value = c.getAttribute("data-years");
        clearPreset(); render();
      });
    });

    $("#sample").addEventListener("click", function () { applyPreset("p1"); });
    $("#reset").addEventListener("click", function () {
      activeType = "single";
      $$(".seg button[data-type]").forEach(function (c) {
        c.setAttribute("aria-pressed", c.getAttribute("data-type") === "single" ? "true" : "false");
      });
      $("#price").value = "";
      $("#share").value = "50";
      $("#share-num").value = "50";
      $("#multi-count").value = "2";
      $("#age").value = "";
      $("#years").value = "";
      $("#prev").value = "";
      $("#urban").checked = true;
      syncTypeUi(PTL.norm(read()));
      syncPreset("");
      render();
      $("#price").focus();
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
      if (!el.value) { if ($("#share-state")) $("#share-state").textContent = "공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요."; return; }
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
        writeInputs(read());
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
