/* 2027 주택용 전기요금 누진제 계산기 · 가전 추가 요금 시뮬레이터
   근거:
     한국전력공사 주택용 전력 요금표(적용일자 2023. 11. 9. — 사이버지점 한글 전기요금표·기본공급약관 별표1),
     기후환경요금 9.0원/kWh(기본공급약관 별표7, 2023. 1. 1.부터),
     연료비조정단가 +5.0원/kWh(2027년 1~3월분, 한국전력 2026-12-18 공지·2026-12-21 발표 — 산정 12.9원, 상한 ±5원),
     부가가치세 10%(부가가치세법 제30조), 전력산업기반기금 2.7%(전기사업법 시행령 제36조, 2025. 7. 1. 사용분부터),
     복지할인·대가족 감면(정부24/한전 안내 2026-08-14 수정, 기본공급약관 시행세칙 — 200kWh 이하 추가감액 포함).
   100% 브라우저 로컬 처리. 입력값은 서버로 전송하지 않는다. */
(function () {
  "use strict";

  var LS_KEY = "quicktools.electricity-bill-calc.v1";
  var CLIMATE = 9;   /* 원/kWh */
  var FUEL = 5;      /* 원/kWh — 2027년 1분기 연료비조정단가 */
  var VAT_PCT = 10;  /* % */
  var FUND_PCT = 27; /* 천분율 2.7% */
  var SUPER_FROM = 1000; /* kWh */

  var RATES = {
    low: {
      key: "low", name: "주택용 저압",
      basic: [910, 1600, 7300],
      rate10: [1200, 2146, 3073], /* 원/kWh × 10 (정수 연산용) */
      rate: [120.0, 214.6, 307.3],
      sup10: 7362, sup: 736.2
    },
    high: {
      key: "high", name: "주택용 고압",
      basic: [730, 1260, 6060],
      rate10: [1050, 1740, 2423],
      rate: [105.0, 174.0, 242.3],
      sup10: 6013, sup: 601.3
    }
  };

  /* 여름철(6.1~8.31) 정액 한도 상향 — 이 도구는 하계(7~8월) 선택 시 적용 */
  var DISCOUNTS = {
    none:        { key: "none", name: "해당 없음", type: "none" },
    family:      { key: "family", name: "대가족·자녀 3인 이상·출산가구 30%", type: "pct", pct30: 1, cap: { normal: 16000, summer: 16000 } },
    severe:      { key: "severe", name: "장애인(정도가 심한 장애)·국가유공자·5·18 1~3급 상이자·독립유공자", type: "fixed", cap: { normal: 16000, summer: 20000 } },
    basic_med:   { key: "basic_med", name: "기초생활수급자(생계·의료급여)", type: "fixed", cap: { normal: 16000, summer: 20000 } },
    basic_house: { key: "basic_house", name: "기초생활수급자(주거·교육급여)", type: "fixed", cap: { normal: 10000, summer: 12000 } },
    near_poor:   { key: "near_poor", name: "차상위계층", type: "fixed", cap: { normal: 8000, summer: 10000 } },
    lifeline:    { key: "lifeline", name: "생명유지장치 사용 가구 30%", type: "pct", pct30: 1, cap: null }
  };
  var ADDL_CAP = { low: 4000, high: 2500 }; /* 월 200kWh 이하 추가감액(구 필수사용량 보장공급) 한도 */

  var PRESETS = {
    p1: { supply: "low", season: "other", winter: 1, kwh: 180, discount: "none" },
    p2: { supply: "low", season: "other", winter: 1, kwh: 320, discount: "none" },
    p3: { supply: "low", season: "other", winter: 1, kwh: 480, discount: "none" },
    p4: { supply: "low", season: "other", winter: 1, kwh: 850, discount: "none" }
  };

  var APPLIANCES = {
    heater: { name: "전기히터", w: 1500, h: 5,  d: 30 },
    mat:    { name: "전기장판", w: 100,  h: 8,  d: 30 },
    dryer:  { name: "건조기",   w: 1800, h: 1,  d: 15 },
    ac:     { name: "에어컨",   w: 1200, h: 6,  d: 30 },
    dehum:  { name: "제습기",   w: 400,  h: 8,  d: 30 },
    dish:   { name: "식기세척기", w: 1200, h: 1, d: 30 },
    pc:     { name: "PC",       w: 300,  h: 8,  d: 22 },
    custom: { name: "직접 입력", w: 0,    h: 5,  d: 30 }
  };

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
  function round1(x) { return Math.round(x * 10) / 10; }
  function won(n) { return rnd(n).toLocaleString("ko-KR"); }
  function signedWon(n) { return (n > 0 ? "+" : (n < 0 ? "−" : "")) + won(Math.abs(n)); }
  function dec1(n) {
    var r = round1(n);
    if (Math.abs(r - Math.round(r)) < 1e-9) return won(r);
    return r.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  var ELC = {};
  ELC.RATES = RATES;
  ELC.DISCOUNTS = DISCOUNTS;
  ELC.PRESETS = PRESETS;
  ELC.APPLIANCES = APPLIANCES;
  ELC.CLIMATE = CLIMATE;
  ELC.FUEL = FUEL;

  ELC.norm = function (inp) {
    inp = inp || {};
    var supply = inp.supply === "high" ? "high" : "low";
    var season = inp.season === "summer" ? "summer" : "other";
    var wRaw = (inp.winter === 0 || inp.winter === "0" || inp.winter === false) ? 0 : 1;
    var winter = season === "summer" ? 1 : wRaw;
    var disc = Object.prototype.hasOwnProperty.call(DISCOUNTS, inp.discount) ? inp.discount : "none";
    return {
      supply: supply,
      season: season,
      winter: winter,
      kwh: round1(clamp(num(inp.kwh), 0, 3000)),
      discount: disc,
      appW: clamp(num(inp.appW), 0, 20000),
      appH: clamp(num(inp.appH), 0, 24),
      appD: clamp(num(inp.appD), 0, 31)
    };
  };

  /* 가전 추가 사용량(kWh/월) — 소수 첫째 자리 */
  ELC.applianceKwh = function (inp) {
    var q = ELC.norm(inp);
    if (q.appW <= 0 || q.appH <= 0 || q.appD <= 0) return 0;
    return round1(q.appW / 1000 * q.appH * q.appD);
  };

  ELC.calc = function (input) {
    var q = ELC.norm(input);
    var R = RATES[q.supply];
    var summer = q.season === "summer";
    var b1 = summer ? 300 : 200;
    var b2 = summer ? 450 : 400;
    var b1_10 = b1 * 10, b2_10 = b2 * 10;
    var U10 = Math.round(q.kwh * 10); /* 0.1kWh 단위 정수 */
    var usage = U10 / 10;

    var superPossible = summer || q.winter === 1;
    var superOn = usage > SUPER_FROM && superPossible;

    var t1_10 = Math.min(U10, b1_10);
    var t2_10 = Math.max(0, Math.min(U10, b2_10) - b1_10);
    var t3end = superOn ? Math.min(U10, SUPER_FROM * 10) : U10;
    var t3_10 = Math.max(0, t3end - b2_10);
    var ts_10 = superOn ? Math.max(0, U10 - SUPER_FROM * 10) : 0;

    var e1 = t1_10 * R.rate10[0] / 100;   /* 원 단위 실수 */
    var e2 = t2_10 * R.rate10[1] / 100;
    var e3 = t3_10 * R.rate10[2] / 100;
    var es = ts_10 * R.sup10 / 100;
    var energyRaw = (t1_10 * R.rate10[0] + t2_10 * R.rate10[1] + t3_10 * R.rate10[2] + ts_10 * R.sup10) / 100;
    var energy = Math.floor(energyRaw + 1e-9);

    var climate = Math.floor(U10 * CLIMATE / 10 + 1e-9);
    var fuel = Math.floor(U10 * FUEL / 10 + 1e-9);

    var tier, basic, minFee = false;
    if (U10 === 0) {
      if (q.supply === "low") { basic = 1000; minFee = true; }
      else { basic = Math.floor(R.basic[0] * 0.5); minFee = false; } /* 고압: 사용량 없는 달 기본요금 50% 감액 */
      tier = 1;
    } else {
      tier = U10 <= b1_10 ? 1 : (U10 <= b2_10 ? 2 : 3);
      basic = R.basic[tier - 1];
    }

    var subtotal = basic + energy + climate + fuel; /* 전기요금계 */
    var D = DISCOUNTS[q.discount];
    var addlDiscount = 0, mainDiscount = 0;
    if (D.type !== "none" && subtotal > 0) {
      /* 200kWh 이하 추가감액(구 필수사용량 보장공제) 먼저, 그다음 복지할인 */
      if (U10 <= 2000) addlDiscount = Math.min(subtotal, ADDL_CAP[q.supply]);
      var afterAddl = subtotal - addlDiscount;
      if (D.type === "pct") {
        mainDiscount = Math.floor(afterAddl * 30 / 100 + 1e-9);
        if (D.cap) {
          var pcap = summer ? D.cap.summer : D.cap.normal;
          mainDiscount = Math.min(mainDiscount, pcap);
        }
      } else if (D.type === "fixed") {
        var fcap = summer ? D.cap.summer : D.cap.normal;
        mainDiscount = Math.min(afterAddl, fcap);
      }
      mainDiscount = Math.max(0, Math.min(mainDiscount, afterAddl));
    }
    var discountTotal = addlDiscount + mainDiscount;
    var taxable = subtotal - discountTotal;

    var vat = Math.floor((taxable + 5) / 10); /* 10% 원 미만 4사5입 */
    var fund = Math.floor(taxable * FUND_PCT / 10000) * 10; /* 2.7%, 10원 미만 절사 */
    var totalRaw = taxable + vat + fund;
    var final = Math.floor(totalRaw / 10) * 10;
    var cut = totalRaw - final;

    return {
      input: { supply: q.supply, season: q.season, winter: q.winter, kwh: q.kwh, discount: q.discount, appW: q.appW, appH: q.appH, appD: q.appD },
      supply: q.supply, season: q.season, winter: q.winter, usage: usage, kwh: q.kwh,
      b1: b1, b2: b2, tier: tier, tierName: tier + "단계",
      superPossible: superPossible, superOn: superOn, minFee: minFee,
      basic: basic,
      t1: t1_10 / 10, t2: t2_10 / 10, t3: t3_10 / 10, tsup: ts_10 / 10,
      r1: R.rate[0], r2: R.rate[1], r3: R.rate[2], rsup: R.sup, rsup10: R.sup10,
      e1: e1, e2: e2, e3: e3, es: es, energy: energy, energyRaw: energyRaw,
      climate: climate, fuel: fuel,
      subtotal: subtotal,
      discountKey: q.discount, discountName: D.name,
      addlDiscount: addlDiscount, mainDiscount: mainDiscount, discountTotal: discountTotal,
      taxable: taxable, vat: vat, fund: fund, cut: cut, totalRaw: totalRaw, final: final
    };
  };

  /* 현재 사용량에서의 다음 구간 정보 */
  ELC.nextTier = function (input) {
    var q = ELC.norm(input);
    var r = ELC.calc(q);
    var R = RATES[q.supply];
    var summer = q.season === "summer";
    var b1 = summer ? 300 : 200, b2 = summer ? 450 : 400;
    var U10 = Math.round(r.usage * 10);
    var out = { kind: "top", remaining: 0, nextTier: 0, boundary: 0, basicJump: 0, nextRate: 0, superRate: R.sup, superPossible: r.superPossible };
    if (U10 < b1 * 10) {
      out.kind = "next"; out.nextTier = 2; out.boundary = b1; out.remaining = (b1 * 10 - U10) / 10;
      out.basicJump = R.basic[1] - R.basic[0]; out.nextRate = R.rate[1];
    } else if (U10 < b2 * 10) {
      out.kind = "next"; out.nextTier = 3; out.boundary = b2; out.remaining = (b2 * 10 - U10) / 10;
      out.basicJump = R.basic[2] - R.basic[1]; out.nextRate = R.rate[2];
    } else if (r.superOn) {
      out.kind = "super-now";
    } else if (r.superPossible) {
      if (U10 < SUPER_FROM * 10) {
        out.kind = "super-next"; out.remaining = (SUPER_FROM * 10 - U10) / 10;
      } else {
        out.kind = "super-now";
      }
    } else {
      out.kind = "top";
    }
    return out;
  };

  /* ---------------------------------------------------- DOM */
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };
  function setText(sel, v) { var e = $(sel); if (e) e.textContent = v; }
  function setHTML(sel, v) { var e = $(sel); if (e) e.innerHTML = v; }

  var activeSupply = "low";
  var activeSeason = "other";
  var activeApp = "";
  var shareTimer = null;
  var lastText = "";

  function read() {
    var kwhEl = $("#kwh"), discEl = $("#discount"), wiEl = $("#winter");
    return ELC.norm({
      supply: activeSupply,
      season: activeSeason,
      winter: wiEl && wiEl.checked ? 1 : 0,
      kwh: kwhEl ? kwhEl.value : 0,
      discount: discEl ? discEl.value : "none",
      appW: $("#app-w") ? $("#app-w").value : 0,
      appH: $("#app-h") ? $("#app-h").value : 0,
      appD: $("#app-d") ? $("#app-d").value : 0
    });
  }

  function writeInputs(v) {
    var q = ELC.norm(v);
    activeSupply = q.supply;
    activeSeason = q.season;
    if ($("#kwh")) $("#kwh").value = String(q.kwh);
    if ($("#kwh-range")) $("#kwh-range").value = String(clamp(Math.round(q.kwh), 0, 1500));
    if ($("#winter")) $("#winter").checked = q.season === "summer" ? true : q.winter === 1;
    if ($("#discount")) $("#discount").value = q.discount;
    if ($("#app-w")) $("#app-w").value = String(q.appW);
    if ($("#app-h")) $("#app-h").value = String(q.appH);
    if ($("#app-d")) $("#app-d").value = String(q.appD);
    syncUi();
  }

  function syncUi() {
    $$(".seg button[data-supply]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-supply") === activeSupply ? "true" : "false");
    });
    $$(".seg button[data-season]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-season") === activeSeason ? "true" : "false");
    });
    var wr = $("#winter-row");
    if (wr) wr.hidden = activeSeason === "summer";
  }

  function presetKeyOf(q) {
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var p = PRESETS[keys[i]];
      if (p.supply === q.supply && p.season === q.season && p.kwh === q.kwh && p.discount === q.discount && p.winter === q.winter) return keys[i];
    }
    return "";
  }
  function syncPreset(key) {
    $$(".chip[data-preset]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === key ? "true" : "false");
    });
  }
  function syncApp(w, h, d) {
    var found = "";
    Object.keys(APPLIANCES).forEach(function (k) {
      var a = APPLIANCES[k];
      if (k === "custom") return;
      if (a.w === w && a.h === h && a.d === d) found = k;
    });
    activeApp = found;
    $$(".chip[data-app]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-app") === found ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.p3;
    writeInputs({ supply: p.supply, season: p.season, winter: p.winter, kwh: p.kwh, discount: p.discount, appW: 0, appH: 5, appD: 30 });
    activeApp = "";
    $$(".chip[data-app]").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
    syncPreset(key);
    render();
  }
  function applyAppliance(key) {
    var a = APPLIANCES[key];
    if (!a) return;
    if (key !== "custom") {
      $("#app-w").value = String(a.w);
      $("#app-h").value = String(a.h);
      $("#app-d").value = String(a.d);
    }
    activeApp = key;
    $$(".chip[data-app]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-app") === key ? "true" : "false");
    });
    render();
    if (key === "custom") { try { $("#app-w").focus(); } catch (e) {} }
  }

  /* ---------------------------------------------------- 렌더 */
  function seasonLabel(q) {
    if (q.season === "summer") return "하계(7~8월)";
    return q.winter === 1 ? "기타계절 · 동계(12~2월)" : "기타계절 · 봄·가을(3~6월·9~11월)";
  }

  function render() {
    var q = read();
    var r = ELC.calc(q);
    var R = RATES[q.supply];
    var summer = q.season === "summer";

    /* 상단 요약 */
    setText("#out-k", "예상 월 청구금액 · " + R.name + " · " + seasonLabel(q) + " · TV 수신료 제외");
    setHTML("#rbig", won(r.final) + "<small>원</small>");
    var avg = r.kwh > 0 ? r.final / r.kwh : 0;
    var sub = r.kwh + "kWh · " + (r.minFee ? "최저요금 적용" : r.tierName + " (" + (r.tier === 1 ? "~" + r.b1 + "kWh" : (r.tier === 2 ? (r.b1 + 1) + "~" + r.b2 + "kWh" : r.b2 + "kWh 초과")) + ")");
    if (r.superOn) sub += " · 슈퍼유저 " + dec1(r.tsup) + "kWh 포함";
    if (r.discountTotal > 0) sub += " · 할인 −" + won(r.discountTotal) + "원";
    if (r.kwh > 0) sub += " · 1kWh당 평균 " + won(avg) + "원";
    setText("#rsub", sub);

    /* KV */
    var kv = "";
    kv += kvRow("기본요금", r.minFee ? "저압 월간 최저요금" : r.tierName + " 기본요금", won(r.basic) + "원");
    kv += kvRow("전력량요금", "1~3단계 구간별 합산" + (r.superOn ? " + 슈퍼유저" : ""), won(r.energy) + "원");
    kv += kvRow("기후환경요금", dec1(r.usage) + "kWh × 9.0원", won(r.climate) + "원");
    kv += kvRow("연료비조정요금", dec1(r.usage) + "kWh × +5.0원", won(r.fuel) + "원");
    kv += kvRow("전기요금계", "기본 + 전력량 + 기후환경 + 연료비조정", won(r.subtotal) + "원", "", true);
    if (r.addlDiscount > 0) kv += kvRow("추가감액 (200kWh 이하)", "저압 4,000원·고압 2,500원 한도", "−" + won(r.addlDiscount) + "원", "is-minus");
    if (r.mainDiscount > 0) kv += kvRow("복지할인", DISCOUNTS[r.discountKey].name, "−" + won(r.mainDiscount) + "원", "is-minus");
    if (r.discountTotal > 0) kv += kvRow("할인 후 과세표준", "전기요금계 − 할인", won(r.taxable) + "원");
    kv += kvRow("부가가치세 10%", "원 미만 반올림", won(r.vat) + "원");
    kv += kvRow("전력산업기반기금 2.7%", "10원 미만 절사", won(r.fund) + "원");
    kv += kvRow("10원 미만 절사", "최종 청구금액에서 버림", "−" + won(r.cut) + "원");
    kv += kvRow("최종 청구금액", "TV 수신료 별도", "<b>" + won(r.final) + "원</b>", "", false, true);
    setHTML("#rkv", kv);

    /* 누진 구간 막대 */
    var parts = [
      { key: "seg1", name: "1단계", u: r.t1, amt: r.e1, rate: r.r1, on: r.t1 > 0 },
      { key: "seg2", name: "2단계", u: r.t2, amt: r.e2, rate: r.r2, on: r.t2 > 0 },
      { key: "seg3", name: "3단계", u: r.t3, amt: r.e3, rate: r.r3, on: r.t3 > 0 },
      { key: "segs", name: "슈퍼유저", u: r.tsup, amt: r.es, rate: r.rsup, on: r.tsup > 0 }
    ];
    var bar = "", legend = "";
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.on) {
        var pct = r.usage > 0 ? (p.u / r.usage * 100) : 0;
        bar += '<span class="tierbar__seg ' + p.key + '" style="width:' + pct.toFixed(2) + '%"><b>' + p.name + " " + dec1(p.u) + "kWh</b></span>";
      }
      legend += '<div class="tierlegend__it' + (p.on ? "" : " is-off") + '"><div class="k"><i class="' + p.key + '"></i>' + p.name + (p.rate ? " · " + p.rate + "원/kWh" : "") + '</div><div class="u">' + (p.on ? dec1(p.u) + "kWh" : "0kWh") + '</div><div class="v">' + (p.on ? won(p.amt) + "원" : "—") + "</div></div>";
    }
    if (r.usage <= 0) bar = '<span class="tierbar__seg seg1" style="width:100%"><b>사용량 0kWh</b></span>';
    setHTML("#tierbar", bar);
    setHTML("#tierlegend", legend);

    /* 상세 명세표 */
    var s = "";
    s += stmtRow("기본요금", r.minFee ? "저압 월간 최저요금" : r.tierName + " (" + (r.tier === 1 ? "~" + r.b1 + "kWh" : (r.tier === 2 ? (r.b1 + 1) + "~" + r.b2 + "kWh" : r.b2 + "kWh 초과")) + ")", won(r.basic));
    if (!r.minFee) {
      s += stmtRow("전력량요금 · 1단계", dec1(r.t1) + "kWh × " + r.r1.toFixed(1) + "원", r.t1 > 0 ? dec1(r.e1) : "0");
      s += stmtRow("전력량요금 · 2단계", dec1(r.t2) + "kWh × " + r.r2.toFixed(1) + "원", r.t2 > 0 ? dec1(r.e2) : "0");
      s += stmtRow("전력량요금 · 3단계", dec1(r.t3) + "kWh × " + r.r3.toFixed(1) + "원", r.t3 > 0 ? dec1(r.e3) : "0");
      if (r.superOn) s += stmtRow("전력량요금 · 슈퍼유저", dec1(r.tsup) + "kWh × " + r.rsup.toFixed(1) + "원", dec1(r.es));
      s += stmtRow("전력량요금 소계", "원 미만 절사", won(r.energy), "is-sum");
    }
    s += stmtRow("기후환경요금", dec1(r.usage) + "kWh × 9.0원", won(r.climate));
    s += stmtRow("연료비조정요금", dec1(r.usage) + "kWh × +5.0원 (2027년 1분기)", won(r.fuel));
    s += stmtRow("전기요금계", "기본 + 전력량 + 기후환경 + 연료비조정", won(r.subtotal), "is-sum");
    if (r.addlDiscount > 0) s += stmtRow("추가감액 (200kWh 이하)", "구 필수사용량 보장공제 · " + (q.supply === "low" ? "4,000" : "2,500") + "원 한도", "−" + won(r.addlDiscount));
    if (r.mainDiscount > 0) s += stmtRow("복지할인", DISCOUNTS[r.discountKey].name, "−" + won(r.mainDiscount));
    if (r.discountTotal > 0) s += stmtRow("할인 후 전기요금계", "전기요금계 − 감액", won(r.taxable), "is-sum");
    s += stmtRow("부가가치세 10%", "과세표준 × 10% · 원 미만 반올림", won(r.vat));
    s += stmtRow("전력산업기반기금 2.7%", "과세표준 × 2.7% · 10원 미만 절사", won(r.fund));
    s += stmtRow("10원 미만 절사", "합계 " + won(r.totalRaw) + "원 → " + won(r.final) + "원", "−" + won(r.cut));
    s += stmtRow("최종 청구금액", "TV 수신료 2,500원 별도", "<b>" + won(r.final) + "</b>", "is-final");
    setHTML("#stmt-body", s);
    setText("#stmt-note", "한전 고지서의 계산 순서를 따랐습니다. 전력량요금·기후환경요금·연료비조정요금은 원 미만을 절사하고, 부가가치세는 원 미만을 반올림(4사5입), 전력산업기반기금과 최종 청구금액은 10원 미만을 절사합니다. " + (r.minFee ? "사용량이 0kWh인 저압 가구는 월간 최저요금 1,000원이 적용됩니다." : (q.supply === "high" && r.usage === 0 ? "고압 가구는 사용량이 없는 달 기본요금의 50%를 감액합니다." : "")));

    /* 다음 구간 경고 */
    renderNext(q, r);

    /* 저압 vs 고압 비교표 */
    var cb = "";
    var tierAt = function (u) {
      var b1 = summer ? 300 : 200, b2 = summer ? 450 : 400;
      return u <= b1 ? "1단계" : (u <= b2 ? "2단계" : "3단계");
    };
    for (var u = 100; u <= 1000; u += 100) {
      var lo = ELC.calc({ supply: "low", season: q.season, winter: q.winter, kwh: u, discount: "none" });
      var hi = ELC.calc({ supply: "high", season: q.season, winter: q.winter, kwh: u, discount: "none" });
      var isNow = Math.abs(r.kwh - u) < 50 && r.kwh > 0;
      cb += '<tr' + (isNow ? ' class="is-now"' : '') + '><td>' + won(u) + 'kWh</td><td class="num">' + tierAt(u) + '</td><td class="num">' + won(lo.final) + '</td><td class="num">' + won(hi.final) + '</td><td class="num">' + won(lo.final - hi.final) + '</td></tr>';
    }
    setHTML("#cmp-body", cb);
    setText("#cmp-note", "현재 선택: " + (q.supply === "low" ? "저압" : "고압") + " · " + seasonLabel(q) + " · 복지할인과 가전은 뺀 값입니다. " + (summer ? "하계(7~8월) 구간(300·450kWh) 기준이며 1,000kWh 초과 슈퍼유저요금도 반영했습니다." : "기타계절 구간(200·400kWh) 기준이며 " + (q.winter ? "동계 슈퍼유저요금을 반영했습니다." : "슈퍼유저요금은 반영하지 않았습니다.")) + " 고압은 단가가 낮지만 공용부 전기료가 관리비에 따로 붙을 수 있습니다.");

    /* 현재 vs 하계 비교 */
    var otherWinter = summer ? 0 : q.winter;
    var otherRow = ELC.calc({ supply: q.supply, season: "other", winter: otherWinter, kwh: r.kwh, discount: q.discount });
    var summerRow = ELC.calc({ supply: q.supply, season: "summer", winter: 1, kwh: r.kwh, discount: q.discount });
    var rows = [
      { label: "기타계절" + (otherWinter ? " · 동계(12~2월)" : " · 봄·가을"), r: otherRow, kind: "other" },
      { label: "하계(7~8월)", r: summerRow, kind: "summer" }
    ];
    var sb = "";
    for (var j = 0; j < rows.length; j++) {
      var rr = rows[j].r;
      var cur = (rows[j].kind === q.season);
      sb += '<tr' + (cur ? ' class="is-now"' : '') + '><td>' + rows[j].label + (cur ? " (현재)" : "") + '</td><td class="num">' + rr.b1 + "·" + rr.b2 + 'kWh</td><td class="num">' + won(rr.subtotal) + '</td><td class="num">' + (rr.discountTotal > 0 ? "−" + won(rr.discountTotal) : "—") + '</td><td class="num"><b>' + won(rr.final) + '</b></td></tr>';
    }
    setHTML("#season-body", sb);
    var sdiff = summerRow.final - otherRow.final;
    var sdiffTxt = sdiff === 0 ? "두 계절의 청구액이 같습니다." : (sdiff > 0 ? "하계(7~8월)가 기타계절보다 " + won(sdiff) + "원 비쌉니다." : "하계(7~8월)가 기타계절보다 " + won(-sdiff) + "원 쌉니다.");
    setText("#season-note", "같은 사용량 " + dec1(r.kwh) + "kWh · " + RATES[q.supply].name + " · " + (q.discount === "none" ? "복지할인 없음" : DISCOUNTS[q.discount].name + " 적용") + " 기준입니다. " + sdiffTxt + " 기타계절 쪽은 " + (otherWinter ? "동계(12~2월) 슈퍼유저요금을 반영한" : "슈퍼유저요금을 뺀") + " 값입니다.");

    /* 가전 시뮬레이터 */
    renderAppliance(q, r);

    /* 요약 텍스트 */
    lastText = summaryText(q, r);

    /* 공유 링크 갱신 */
    scheduleShare();
  }

  function kvRow(k, sub, v, cls, sum, total) {
    return '<div class="kv__row' + (sum ? " kv__row--sum" : "") + (total ? " kv__row--total" : "") + '"><span class="kv__k">' + k + (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v' + (cls ? " " + cls : "") + '">' + v + "</span></div>";
  }
  function stmtRow(k, f, v, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + k + '</td><td><small>' + f + '</small></td><td class="num">' + v + "</td></tr>";
  }

  function renderNext(q, r) {
    var n = ELC.nextTier(q);
    var R = RATES[q.supply];
    var box = $("#nextwarn");
    var v = "", d = "";
    if (n.kind === "next") {
      v = "다음 " + n.nextTier + "단계까지 " + dec1(n.remaining) + "kWh — 1kWh만 넘겨도 기본요금 +" + won(n.basicJump) + "원";
      d = "지금 " + dec1(r.usage) + "kWh는 " + r.tierName + "(" + (r.tier === 1 ? "~" + r.b1 + "kWh" : r.b1 + 1 + "~" + r.b2 + "kWh") + ")입니다. " + (n.boundary + 1) + "kWh가 되면 기본요금이 " + won(R.basic[r.tier - 1]) + "원 → " + won(R.basic[r.tier]) + "원(+" + won(n.basicJump) + "원)으로 오르고, 넘은 1kWh부터 " + n.nextRate.toFixed(1) + "원/kWh가 적용됩니다.";
      d += r.superPossible ? " 1,000kWh를 넘는 몫에는 슈퍼유저요금 " + R.sup.toFixed(1) + "원/kWh가 따로 붙습니다." : " 이 계절(3~6월·9~11월)에는 1,000kWh를 넘어도 슈퍼유저요금이 없습니다.";
    } else if (n.kind === "super-next") {
      v = "슈퍼유저 구간까지 " + dec1(n.remaining) + "kWh — 1,000kWh 초과분부터 " + R.sup.toFixed(1) + "원/kWh";
      d = "지금 " + dec1(r.usage) + "kWh는 3단계(최고 구간, " + r.r3.toFixed(1) + "원/kWh)입니다. 1,000kWh를 넘으면 넘는 몫에 슈퍼유저요금 " + R.sup.toFixed(1) + "원/kWh" + (q.supply === "high" ? "(기본공급약관 별표1 기준, 사이버지점 옛 표는 593.3원)" : "") + "가 붙습니다. 기본요금은 3단계 " + won(R.basic[2]) + "원 그대로입니다.";
    } else if (n.kind === "super-now") {
      v = "이미 슈퍼유저 구간 — 1,000kWh 초과 " + dec1(r.tsup) + "kWh에 " + R.sup.toFixed(1) + "원/kWh 적용 중";
      d = "1,000kWh까지는 1·2·3단계 단가가 차례로 적용되고, 넘는 몫에만 슈퍼유저요금이 붙습니다. 이 계절의 1,000kWh 초과분은 " + dec1(r.tsup) + "kWh입니다.";
    } else {
      v = "3단계 최고 구간 — 이 계절에는 1,000kWh를 넘어도 슈퍼유저요금이 없습니다";
      d = "지금 " + dec1(r.usage) + "kWh는 3단계(400kWh 초과)로 기본요금 " + won(R.basic[2]) + "원과 " + r.r3.toFixed(1) + "원/kWh가 적용됩니다. 슈퍼유저요금은 하계(7~8월)와 동계(12~2월)에만 붙으므로, 지금처럼 기타계절·봄가을로 계산하면 1,000kWh를 넘어도 3단계 단가가 그대로 적용됩니다. 겨울철이라면 '동계(12~2월)'에 체크하세요.";
    }
    if (r.minFee) {
      v = "사용량 0kWh — 저압 월간 최저요금 1,000원";
      d = "주택용 저압 가구는 월간 전기요금이 1,000원보다 적으면 최저요금 1,000원이 부과됩니다. 부가가치세 10%와 전력산업기반기금 2.7%를 더하면 1,120원입니다.";
    }
    if ($("#nextv")) $("#nextv").textContent = v;
    if ($("#nextn")) $("#nextn").textContent = d;
    if (box) box.className = "nextwarn" + (n.kind === "top" ? " is-top" : "");
  }

  function renderAppliance(q, r) {
    var added = ELC.applianceKwh(q);
    var big = $("#app-big"), sub = $("#app-sub"), kv = $("#app-kv");
    if (added <= 0) {
      if (big) big.innerHTML = "0<small>원</small>";
      if (sub) sub.textContent = "가전을 고르거나 소비전력·사용시간·일수를 넣으면, 위에서 정한 " + dec1(r.kwh) + "kWh에 얹었을 때 늘어나는 요금을 보여 줍니다.";
      if (kv) kv.innerHTML = "";
      return;
    }
    var q2 = { supply: q.supply, season: q.season, winter: q.winter, kwh: r.kwh + added, discount: q.discount };
    var r2 = ELC.calc(q2);
    var diff = r2.final - r.final;
    var perDay = diff / (q.appD > 0 ? q.appD : 1);
    var R = RATES[q.supply];
    var marginal, marginalTier;
    if (r.kwh < r.b1) { marginal = R.rate[0]; marginalTier = "1단계"; }
    else if (r.kwh < r.b2) { marginal = R.rate[1]; marginalTier = "2단계"; }
    else if (r.superOn) { marginal = R.sup; marginalTier = "슈퍼유저"; }
    else { marginal = R.rate[2]; marginalTier = "3단계"; }
    var preTax = marginal + CLIMATE + FUEL;
    if (big) big.innerHTML = "+" + won(diff) + "<small>원/월</small>";
    if (sub) sub.textContent = dec1(added) + "kWh 추가 → " + dec1(r.kwh) + "kWh에서 " + dec1(r2.usage) + "kWh(" + r2.tierName + (r2.superOn ? " + 슈퍼유저" : "") + ")로. 추가분 반영 최종 청구액은 " + won(r2.final) + "원(" + signedWon(diff) + "원)입니다.";
    var k = "";
    k += kvRow("추가 사용량", "W ÷ 1,000 × 하루 " + dec1(q.appH) + "시간 × 월 " + q.appD + "일", "+" + dec1(added) + " kWh");
    k += kvRow("추가 요금 (월)", "세금·기금 포함, 누진 구간 반영", "<b>+" + won(diff) + "원</b>");
    k += kvRow("하루 환산", "월 " + q.appD + "일 기준", "+" + won(perDay) + "원");
    k += kvRow("연간 환산 (12개월)", "같은 사용량을 1년 내내 쓴다면", "+" + won(diff * 12) + "원");
    k += kvRow("다음 1kWh 한계단가 (세전)", marginalTier + " " + marginal.toFixed(1) + " + 기후 9.0 + 연료 5.0", dec1(preTax) + "원/kWh");
    k += kvRow("추가분 반영 청구액", dec1(r2.usage) + "kWh · " + r2.tierName + (r2.superOn ? " + 슈퍼유저" : ""), won(r2.final) + "원");
    if (kv) kv.innerHTML = k;
  }

  /* ---------------------------------------------------- 요약 텍스트 */
  function summaryText(q, r) {
    var R = RATES[q.supply];
    var L = [];
    L.push("[2027 주택용 전기요금 계산 — 퀵툴즈]");
    L.push("조건: " + R.name + " · " + seasonLabel(q) + " · 월 " + dec1(r.kwh) + "kWh");
    L.push("적용: " + (r.minFee ? "월간 최저요금" : r.tierName + "(" + (r.tier === 1 ? "~" + r.b1 + "kWh" : (r.tier === 2 ? (r.b1 + 1) + "~" + r.b2 + "kWh" : r.b2 + "kWh 초과")) + ")") + (r.superOn ? " · 슈퍼유저 " + dec1(r.tsup) + "kWh" : ""));
    L.push("기본요금 " + won(r.basic) + "원 + 전력량요금 " + won(r.energy) + "원 + 기후환경요금 " + won(r.climate) + "원 + 연료비조정요금 " + won(r.fuel) + "원 = 전기요금계 " + won(r.subtotal) + "원");
    if (r.discountTotal > 0) L.push("할인: " + DISCOUNTS[r.discountKey].name + " −" + won(r.discountTotal) + "원 (추가감액 " + won(r.addlDiscount) + "원 + 복지할인 " + won(r.mainDiscount) + "원)");
    L.push("부가가치세 " + won(r.vat) + "원 + 전력산업기반기금 " + won(r.fund) + "원 − 10원 미만 절사 " + won(r.cut) + "원");
    L.push("최종 예상 청구금액: " + won(r.final) + "원 (TV 수신료 별도)");
    var added = ELC.applianceKwh(q);
    if (added > 0) {
      var r2 = ELC.calc({ supply: q.supply, season: q.season, winter: q.winter, kwh: r.kwh + added, discount: q.discount });
      L.push("가전 추가: " + dec1(added) + "kWh/월 → 월 +" + won(r2.final - r.final) + "원, 합계 " + won(r2.final) + "원 (" + r2.tierName + (r2.superOn ? " + 슈퍼유저" : "") + ")");
    }
    L.push("※ 2027년 1분기 한국전력 주택용 요금표 · 연료비조정 +5.0원 · 기후환경 9.0원 · 기금 2.7% · 100% 브라우저 계산");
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
    var q = read();
    return {
      v: 1, s: q.supply, se: q.season, wi: q.winter, k: q.kwh, d: q.discount,
      aw: q.appW, ah: q.appH, ad: q.appD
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
    var v = {
      supply: p.s || p.supply, season: p.se || p.season, winter: (p.wi === 0 || p.winter === 0) ? 0 : 1,
      kwh: p.k !== undefined ? p.k : p.kwh, discount: p.d || p.discount,
      appW: p.aw !== undefined ? p.aw : p.appW, appH: p.ah !== undefined ? p.ah : p.appH, appD: p.ad !== undefined ? p.ad : p.appD
    };
    writeInputs(v);
    syncPreset(presetKeyOf(read()));
    syncApp(read().appW, read().appH, read().appD);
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
    if (/[\",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCSV() {
    var q = read();
    var r = ELC.calc(q);
    var R = RATES[q.supply];
    var rows = [];
    rows.push(["2027 주택용 전기요금 계산 결과 — 퀵툴즈"]);
    rows.push([]);
    rows.push(["[조건]", "값"]);
    rows.push(["공급 방식", R.name]);
    rows.push(["적용 계절", seasonLabel(q)]);
    rows.push(["월 사용량(kWh)", r.kwh]);
    rows.push(["누진 단계", r.minFee ? "최저요금" : r.tierName]);
    rows.push(["복지할인", DISCOUNTS[q.discount].name]);
    rows.push([]);
    rows.push(["[상세 명세]", "계산", "금액(원)"]);
    rows.push(["기본요금", r.minFee ? "저압 월간 최저요금" : r.tierName, r.basic]);
    if (!r.minFee) {
      rows.push(["전력량요금 1단계", dec1(r.t1) + "kWh × " + r.r1.toFixed(1) + "원", dec1(r.e1)]);
      rows.push(["전력량요금 2단계", dec1(r.t2) + "kWh × " + r.r2.toFixed(1) + "원", dec1(r.e2)]);
      rows.push(["전력량요금 3단계", dec1(r.t3) + "kWh × " + r.r3.toFixed(1) + "원", dec1(r.e3)]);
      if (r.superOn) rows.push(["전력량요금 슈퍼유저", dec1(r.tsup) + "kWh × " + r.rsup.toFixed(1) + "원", dec1(r.es)]);
      rows.push(["전력량요금 소계", "원 미만 절사", r.energy]);
    }
    rows.push(["기후환경요금", dec1(r.usage) + "kWh × 9.0원", r.climate]);
    rows.push(["연료비조정요금", dec1(r.usage) + "kWh × +5.0원", r.fuel]);
    rows.push(["전기요금계", "기본 + 전력량 + 기후환경 + 연료비조정", r.subtotal]);
    if (r.addlDiscount > 0) rows.push(["추가감액 (200kWh 이하)", "구 필수사용량 보장공제", -r.addlDiscount]);
    if (r.mainDiscount > 0) rows.push(["복지할인", DISCOUNTS[r.discountKey].name, -r.mainDiscount]);
    rows.push(["할인 후 전기요금계", "전기요금계 − 감액", r.taxable]);
    rows.push(["부가가치세 10%", "원 미만 반올림", r.vat]);
    rows.push(["전력산업기반기금 2.7%", "10원 미만 절사", r.fund]);
    rows.push(["10원 미만 절사", "합계 " + r.totalRaw + "원", -r.cut]);
    rows.push(["최종 청구금액", "TV 수신료 별도", r.final]);
    rows.push([]);
    rows.push(["[누진 구간별 사용량·금액]", "구간", "사용량(kWh)", "단가(원/kWh)", "금액(원)"]);
    rows.push(["", "1단계", dec1(r.t1), r.r1, dec1(r.e1)]);
    rows.push(["", "2단계", dec1(r.t2), r.r2, dec1(r.e2)]);
    rows.push(["", "3단계", dec1(r.t3), r.r3, dec1(r.e3)]);
    if (r.superOn) rows.push(["", "슈퍼유저", dec1(r.tsup), r.rsup, dec1(r.es)]);
    rows.push([]);
    rows.push(["[가전 추가 사용 시뮬레이션]"]);
    var added = ELC.applianceKwh(q);
    if (added <= 0) {
      rows.push(["가전", "미입력"]);
    } else {
      var r2 = ELC.calc({ supply: q.supply, season: q.season, winter: q.winter, kwh: r.kwh + added, discount: q.discount });
      rows.push(["가전 소비전력(W)", q.appW]);
      rows.push(["하루 사용시간(시간)", q.appH]);
      rows.push(["월 사용일수(일)", q.appD]);
      rows.push(["추가 사용량(kWh/월)", dec1(added)]);
      rows.push(["합산 사용량(kWh)", dec1(r2.usage)]);
      rows.push(["추가 요금(원/월)", r2.final - r.final]);
      rows.push(["추가 요금(원/하루)", rnd((r2.final - r.final) / (q.appD > 0 ? q.appD : 1))]);
      rows.push(["추가 요금(원/년)", (r2.final - r.final) * 12]);
      rows.push(["합산 청구금액(원)", r2.final]);
    }
    rows.push([]);
    rows.push(["[저압 vs 고압 비교 — 할인·가전 없음 · " + seasonLabel(q) + "]"]);
    rows.push(["월 사용량(kWh)", "저압(원)", "고압(원)", "차액(원)"]);
    for (var u = 100; u <= 1000; u += 100) {
      var lo = ELC.calc({ supply: "low", season: q.season, winter: q.winter, kwh: u, discount: "none" });
      var hi = ELC.calc({ supply: "high", season: q.season, winter: q.winter, kwh: u, discount: "none" });
      rows.push([u, lo.final, hi.final, lo.final - hi.final]);
    }
    rows.push([]);
    rows.push(["[현재 vs 하계(7~8월)]", "계절", "전기요금계(원)", "할인(원)", "청구액(원)"]);
    var otherWinter = q.season === "summer" ? 0 : q.winter;
    var o = ELC.calc({ supply: q.supply, season: "other", winter: otherWinter, kwh: r.kwh, discount: q.discount });
    var sm = ELC.calc({ supply: q.supply, season: "summer", winter: 1, kwh: r.kwh, discount: q.discount });
    rows.push(["", "기타계절" + (otherWinter ? " (동계)" : ""), o.subtotal, o.discountTotal, o.final]);
    rows.push(["", "하계(7~8월)", sm.subtotal, sm.discountTotal, sm.final]);
    rows.push([]);
    rows.push(["※ 2027년 1분기 한국전력 주택용 요금표(2023. 11. 9. 적용) · 연료비조정 +5.0원/kWh · 기후환경 9.0원/kWh · 부가세 10% · 전력산업기반기금 2.7% 기준 추정치입니다."]);
    rows.push(["※ TV 수신료(2,500원), 검침일 일할계산, 아파트 공용전기, 자동이체 할인은 반영하지 않았습니다."]);
    return rows.map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
  }
  function downloadCSV() {
    var csv = "\uFEFF" + buildCSV();
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "2027-전기요금-계산.csv";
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

  function bind() {
    $$(".seg button[data-supply]").forEach(function (b) {
      b.addEventListener("click", function () {
        activeSupply = b.getAttribute("data-supply") === "high" ? "high" : "low";
        syncUi(); syncPreset(presetKeyOf(read())); render();
      });
    });
    $$(".seg button[data-season]").forEach(function (b) {
      b.addEventListener("click", function () {
        activeSeason = b.getAttribute("data-season") === "summer" ? "summer" : "other";
        syncUi(); syncPreset(presetKeyOf(read())); render();
      });
    });
    $("#kwh").addEventListener("input", function () {
      var v = clamp(Math.round(num($("#kwh").value)), 0, 1500);
      if ($("#kwh-range")) $("#kwh-range").value = String(v);
      syncPreset(presetKeyOf(read())); render();
    });
    $("#kwh-range").addEventListener("input", function () {
      $("#kwh").value = $("#kwh-range").value;
      syncPreset(presetKeyOf(read())); render();
    });
    $("#winter").addEventListener("change", function () { syncPreset(presetKeyOf(read())); render(); });
    $("#discount").addEventListener("change", function () { syncPreset(presetKeyOf(read())); render(); });
    $("#app-w").addEventListener("input", function () { syncApp(read().appW, read().appH, read().appD); render(); });
    $("#app-h").addEventListener("input", function () { syncApp(read().appW, read().appH, read().appD); render(); });
    $("#app-d").addEventListener("input", function () { syncApp(read().appW, read().appH, read().appD); render(); });

    $$(".chip[data-preset]").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });
    $$(".chip[data-app]").forEach(function (chip) {
      chip.addEventListener("click", function () { applyAppliance(chip.getAttribute("data-app")); });
    });

    $("#sample").addEventListener("click", function () { applyPreset("p3"); });
    $("#reset").addEventListener("click", function () {
      applyPreset("p3");
      $("#kwh").focus();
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
      applyPreset("p3");
      if ($("#share-state")) $("#share-state").textContent = "주소창에 반영됨 — 이 주소를 북마크하거나 공유하세요.";
    }
  }

  function init() {
    bind();
    syncUi();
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

  window.ELC = ELC;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
