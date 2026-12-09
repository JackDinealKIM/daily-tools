/* 2026 자동차세 연납 할인 & 자동차 취득세 계산기
   근거: 지방세법 제127조(세율) · 제128조(납기와 징수방법) · 제151조(지방교육세)
         지방세법 시행령 제122조 제2항(차령) · 제125조(연납 공제 이자율 5%)
         지방세특례제한법 제22조의2(다자녀) · 제67조(경차) · 전기·수소차 감면
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var YEAR = 2026;
  var EV_FLAT = 100000;      /* 그 밖의 승용자동차(전기·수소) 비영업용 연세액 */
  var EDU_RATE = 0.30;       /* 지방교육세 = 자동차세액의 30% (비영업용 승용만) */
  var PREPAY_RATE = 0.05;    /* 연납 공제 이자율(시행령 제125조 제6항) */
  var SMALL_LIMIT = 100000;  /* 연세액 10만 원 이하 → 6월 일괄 고지 가능(제128조 제4항) */
  var MAN = 10000;

  function floor10(n) { return Math.floor(n / 10) * 10; }

  var CTC = {};

  /* ---------------------------------------------------------------- 자동차세 */
  CTC.ratePerCc = function (kind, cc) {
    if (kind === "compact") return 80;
    if (kind === "business") {
      if (cc <= 1600) return 18;
      if (cc <= 2500) return 19;
      return 24;
    }
    if (cc <= 1000) return 80;
    if (cc <= 1600) return 140;
    return 200;
  };

  /* 차령: 기산일이 1~6월이면 과세연도 - 기산연도 + 1,
     7~12월이면 1기분은 -기산연도, 2기분은 +1 (시행령 제122조 제2항) */
  CTC.age = function (year, half, inst) {
    var a = YEAR - year + (half === "H2" ? 0 : 1);
    if (half === "H2" && inst === 2) a += 1;
    return Math.max(1, a);
  };

  CTC.reliefRate = function (age) {
    if (age < 3) return 0;
    var n = Math.min(age, 12);
    return Math.min(0.5, 0.05 * (n - 2));
  };

  CTC.carTax = function (o) {
    o = o || {};
    var kind = o.kind || "private";
    var cc = Math.max(0, Math.round(o.cc || 0));
    var year = Math.round(o.year || YEAR);
    var half = o.half === "H2" ? "H2" : "H1";
    var out = { kind: kind, cc: cc, year: year, half: half, ev: kind === "ev" };

    var gross, per = 0, age1 = 0, age2 = 0, r1 = 0, r2 = 0;

    if (kind === "ev") {
      gross = EV_FLAT;
      out.base1 = Math.round(EV_FLAT / 2);
      out.base2 = Math.round(EV_FLAT / 2);
    } else {
      per = CTC.ratePerCc(kind, cc);
      gross = cc * per;
      age1 = CTC.age(year, half, 1);
      age2 = CTC.age(year, half, 2);
      if (kind !== "business") {
        r1 = CTC.reliefRate(age1);
        r2 = CTC.reliefRate(age2);
      }
      out.base1 = Math.round(gross / 2 * (1 - r1));
      out.base2 = Math.round(gross / 2 * (1 - r2));
    }

    out.per = per;
    out.gross = gross;
    out.age1 = age1;
    out.age2 = age2;
    out.relief1 = r1;
    out.relief2 = r2;
    out.edu1 = kind === "business" ? 0 : Math.round(out.base1 * EDU_RATE);
    out.edu2 = kind === "business" ? 0 : Math.round(out.base2 * EDU_RATE);
    out.base = out.base1 + out.base2;
    out.edu = out.edu1 + out.edu2;
    out.total = out.base + out.edu;
    out.inst1 = out.base1 + out.edu1;
    out.inst2 = out.base2 + out.edu2;
    out.reliefAmount = gross - out.base;
    out.reliefRate = gross > 0 ? (gross - out.base) / gross : 0;
    out.small = out.base <= SMALL_LIMIT;
    out.split = out.inst1 !== out.inst2;
    return out;
  };

  /* ---------------------------------------------------------------- 연납 4구간 */
  CTC.prepay = function (ct) {
    var base = ct.base;
    var base2 = ct.base2;
    var normal = ct.total;
    var biz = ct.kind === "business";
    var rows = [];

    function push(key, label, period, disc) {
      var pay;
      if (key === "jan" || key === "mar") {
        var net = base - disc;
        pay = net + (biz ? 0 : Math.round(net * EDU_RATE));
      } else {
        var net2 = base2 - disc;
        pay = ct.base1 + ct.edu1 + net2 + (biz ? 0 : Math.round(net2 * EDU_RATE));
      }
      rows.push({
        key: key, label: label, period: period, disc: disc, pay: pay,
        saving: normal - pay,
        rate: normal > 0 ? (normal - pay) / normal * 100 : 0
      });
    }

    push("jan", "1월", "1.16~1.31 · 2~12월분 334일",
      floor10(base * 334 / 365 * PREPAY_RATE));
    push("mar", "3월", "3.16~3.31 · 4~12월분 275일",
      floor10(base * 275 / 365 * PREPAY_RATE));
    push("jun", "6월", "6.16~6.30 · 2기분(7~12월분)",
      floor10(base2 * PREPAY_RATE));
    push("sep", "9월", "9.16~9.30 · 2기분 중 92일",
      floor10(base2 * 92 / 184 * PREPAY_RATE));

    return { rows: rows, normal: normal };
  };

  /* ---------------------------------------------------------------- 취득세 */
  var ACQ_RATE = { private: 0.07, compact: 0.04, van: 0.05, business: 0.04 };
  var ACQ_CAP = { private: 0, compact: 750000, van: 0, business: 0 };
  var RELIEF_CAP = { none: 0, compact: 750000, ev: 1400000, multi3: 1400000, multi2: 700000 };

  CTC.acquire = function (o) {
    o = o || {};
    var price = Math.max(0, Math.round(o.price || 0));
    var type = ACQ_RATE[o.type] != null ? o.type : "private";
    var relief = RELIEF_CAP[o.relief] != null ? o.relief : "none";
    var rate = ACQ_RATE[type];
    var gross = Math.round(price * rate);
    var amount = 0;
    var capHit = false;

    if (relief === "compact") {
      amount = Math.min(gross, RELIEF_CAP.compact);
      capHit = gross > RELIEF_CAP.compact;
    } else if (relief === "ev") {
      amount = Math.min(gross, RELIEF_CAP.ev);
      capHit = gross > RELIEF_CAP.ev;
    } else if (relief === "multi3") {
      amount = Math.min(gross, RELIEF_CAP.multi3);
      capHit = gross > RELIEF_CAP.multi3;
    } else if (relief === "multi2") {
      var half = Math.round(gross * 0.5);
      amount = Math.min(half, RELIEF_CAP.multi2);
      capHit = half > RELIEF_CAP.multi2;
    }

    var payable = Math.max(0, gross - amount);
    return {
      price: price, type: type, relief: relief, rate: rate, gross: gross,
      reliefAmount: amount, payable: payable, capHit: capHit,
      eff: price > 0 ? payable / price * 100 : 0,
      cutRate: gross > 0 ? amount / gross * 100 : 0
    };
  };

  CTC.acqWarn = function (o, a) {
    var m = [];
    if (a.relief === "compact" && a.type !== "compact") {
      m.push("경차 감면은 경차(1,000cc 이하, 길이 3.6m·너비 1.6m·높이 2.0m 이하)를 비영업용으로 취득할 때만 받을 수 있습니다. 차량 종류를 경차로 바꾸거나 감면 조건을 '해당 없음'으로 두세요.");
    }
    if (a.relief === "ev" && a.type === "business") {
      m.push("전기·수소차 감면은 비영업용 승용차 기준입니다. 영업용으로 등록하면 적용되지 않습니다.");
    }
    if ((a.relief === "multi3" || a.relief === "multi2") && (a.type === "van" || a.type === "business")) {
      m.push("다자녀 감면은 6인승 이하 승용차 기준으로 계산했습니다. 7~10인승 승용·15인승 이하 승합·1톤 이하 화물은 3자녀 이상이면 전액 면제되고, 세액이 200만 원을 넘으면 15%를 내는 최소납부제가 적용됩니다.");
    }
    if (a.price > 0 && a.price % 1 === 0 && a.price < 100000) {
      m.push("취득가액이 10만 원보다 작습니다. 만 원 단위로 넣으려던 값이라면 단위를 '만 원'으로 바꿔 보세요.");
    }
    return m;
  };

  CTC.RELIEFF_CAP = RELIEF_CAP;
  CTC.ACQ_RATE = ACQ_RATE;

  if (typeof module !== "undefined" && module.exports) module.exports = CTC;
  if (typeof document === "undefined") return;
  window.CTC = CTC;

  /* =================================================================== DOM */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 1000000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / MAN), rest = abs % MAN;
    return out + man.toLocaleString("ko-KR") + "만" + (rest ? " " + rest.toLocaleString("ko-KR") : "") + " 원";
  }
  function pct(v, d) { return (v * 100).toFixed(d == null ? 0 : d) + "%"; }

  var KIND_LABEL = {
    private: "비영업용 승용차",
    compact: "경차(1,000cc 이하)",
    ev: "전기·수소차",
    business: "영업용 승용차"
  };
  var ACQ_LABEL = {
    private: "비영업용 승용차",
    compact: "경차",
    van: "승합(11인승 이상)·화물차",
    business: "영업용 차량"
  };
  var RELIEF_LABEL = {
    none: "감면 없음",
    compact: "경차 감면",
    ev: "전기·수소차 감면",
    multi3: "다자녀 3자녀 이상",
    multi2: "다자녀 2자녀"
  };

  var state = { kind: "private", half: "H1", priceUnit: 1 };
  var lastCar = "";
  var lastAcq = "";

  function segState(id, value) {
    $$("#" + id + " button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v")) === String(value) ? "true" : "false");
    });
  }
  function commaField(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  /* ------------------------------------------------------------ 자동차세 렌더 */
  function renderCar() {
    var ccEl = $("#cc");
    var yearEl = $("#year");
    var ev = state.kind === "ev";

    segState("kind", state.kind);
    segState("half", state.half);
    ccEl.disabled = ev;
    ccEl.closest(".fld").classList.toggle("is-off", ev);

    var cc = ev ? 0 : num(ccEl.value);
    var year = num(yearEl.value);
    if (!year) year = YEAR;
    year = Math.min(YEAR, Math.max(1980, year));

    var ct = CTC.carTax({ kind: state.kind, cc: cc, year: year, half: state.half });
    var pp = CTC.prepay(ct);
    var jan = pp.rows[0];

    /* 큰 숫자 */
    $("#car-big").innerHTML = won(ct.total) + "<small>원</small>";
    $("#car-sub").innerHTML = "자동차세 <b>" + won(ct.base) + "원</b>" +
      (ct.kind === "business" ? " (지방교육세 없음)" : " + 지방교육세 <b>" + won(ct.edu) + "원</b>") +
      " · " + KIND_LABEL[state.kind] +
      (ev ? " · 배기량 없음(정액)" : " " + won(cc) + "cc × " + ct.per + "원");

    /* 경고 */
    var msgs = [];
    if (state.kind === "compact" && cc > 1000) msgs.push("경차는 배기량 1,000cc 이하입니다. " + won(cc) + "cc는 경차 구분으로 볼 수 없어, 비영업용 승용차 세율(140원 또는 200원)로 다시 계산하세요.");
    if (ev && num(ccEl.value) > 0) msgs.push("전기·수소차는 배기량 대신 정액 10만 원으로 계산합니다. 배기량 칸은 쓰지 않습니다.");
    if (ct.year !== num(yearEl.value) && num(yearEl.value)) msgs.push("최초 등록연도는 1980년부터 2026년 사이로 넣어 주세요.");
    var w = $("#car-warn");
    if (msgs.length) { w.style.display = ""; w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>"; }
    else { w.style.display = "none"; w.innerHTML = ""; }

    /* 요약 */
    var kv = "";
    function row(k, sub, v, cls) {
      return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
        (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
    }

    if (ev) {
      kv += row("연세액", "배기량이 없는 승용차 정액", won(ct.gross) + " 원");
      kv += row("차령 경감", "정액 차량은 경감 없음", "—");
    } else {
      kv += row("연세액 (경감 전)", won(cc) + "cc × " + ct.per + "원", won(ct.gross) + " 원");
      var ageTxt = ct.age1 === ct.age2 ? ct.age1 + "년차" : ct.age1 + "년차 / " + ct.age2 + "년차";
      var relTxt = ct.relief1 === ct.relief2 ? pct(ct.relief1) : pct(ct.relief1) + " / " + pct(ct.relief2);
      kv += row("차령 경감", "2026년 기준 차령 " + ageTxt + (ct.kind === "business" ? " · 영업용은 경감 없음" : ""), relTxt);
      kv += row("경감액", "본세에서 뺀 금액", won(ct.reliefAmount) + " 원");
      kv += row("자동차세 본세", "경감 반영", won(ct.base) + " 원");
      kv += row("지방교육세", ct.kind === "business" ? "영업용 승용차는 부과하지 않음" : "본세의 30%",
        ct.kind === "business" ? "—" : won(ct.edu) + " 원");
      kv += row("1기분 (6월)", "1~6월분", won(ct.inst1) + " 원");
      kv += row("2기분 (12월)", "7~12월분", won(ct.inst2) + " 원");
    }
    kv += row("연간 합계", "본세 + 지방교육세", won(ct.total) + " 원", "kv__row--sum");
    kv += row("1월 연납 납부액", won(jan.saving) + "원 절감 (" + jan.rate.toFixed(2) + "%)", won(jan.pay) + " 원", "kv__row--total");
    $("#car-kv").innerHTML = kv;

    /* 연납 표 */
    var best = pp.rows[0];
    var body = "";
    pp.rows.forEach(function (r) {
      var isBest = r.key === best.key;
      body += '<tr class="' + (isBest ? "is-best" : "") + '">' +
        '<td>' + r.label + '<span class="td-sub">' + r.period + "</span></td>" +
        '<td class="num">' + won(r.disc) + " 원</td>" +
        '<td class="num">' + won(r.pay) + " 원" + (isBest ? '<span class="td-sub">가장 큼</span>' : "") + "</td>" +
        '<td class="num' + (isBest ? " is-best" : "") + '">' + r.rate.toFixed(2) + "%</td>" +
        "</tr>";
    });
    $("#prepay-body").innerHTML = body;

    var note = "1월 연납이 " + wonKo(jan.saving) + "으로 가장 큽니다. 정기분(6월·12월)으로 나눠 내면 " + won(ct.total) + "원입니다.";
    if (ct.small) {
      note += " 이 차는 본세가 " + wonKo(SMALL_LIMIT) + " 이하라 6월에 1·2기분이 한꺼번에 고지될 수 있고, 이때는 2기분의 5%(" +
        won(pp.rows[2].disc) + "원)가 자동으로 공제됩니다.";
    }
    if (ct.split) {
      note += " 7~12월 등록 차라 6월분과 12월분의 차령이 1년 달라 금액이 다릅니다.";
    }
    $("#prepay-note").innerHTML = note;

    /* 복사 */
    var L = [];
    L.push("[2026 자동차세] " + KIND_LABEL[state.kind] + (ev ? " · 정액" : " " + won(cc) + "cc × " + ct.per + "원") +
      " · " + ct.year + "년 " + (ct.half === "H2" ? "7~12월" : "1~6월") + " 등록");
    if (!ev) L.push("- 차령 " + ct.age1 + "년차(2기분 " + ct.age2 + "년차) → 경감 " + pct(ct.reliefRate) + " · " + won(ct.reliefAmount) + "원");
    L.push("- 자동차세 본세 " + won(ct.base) + "원" + (ct.kind === "business" ? "" : " + 지방교육세 " + won(ct.edu) + "원") + " = " + won(ct.total) + "원");
    L.push("- 1기분(6월) " + won(ct.inst1) + "원 / 2기분(12월) " + won(ct.inst2) + "원");
    pp.rows.forEach(function (r) {
      L.push("- " + r.label + " 연납: 공제 " + won(r.disc) + "원 → 납부 " + won(r.pay) + "원 (절감 " + r.rate.toFixed(2) + "%)");
    });
    lastCar = L.join("\n");
  }

  /* ------------------------------------------------------------ 취득세 렌더 */
  function renderAcq() {
    var priceRaw = num($("#price").value) * state.priceUnit;
    var type = $("#acq-type").value;
    var relief = $("#acq-relief").value;
    var a = CTC.acquire({ price: priceRaw, type: type, relief: relief });
    var warns = CTC.acqWarn({ price: priceRaw }, a);

    $("#acq-big").innerHTML = won(a.payable) + "<small>원</small>";
    $("#acq-sub").innerHTML = ACQ_LABEL[a.type] + " " + (a.rate * 100).toFixed(0) + "% · " +
      (a.relief === "none" ? "감면 없음" : RELIEF_LABEL[a.relief]) +
      (a.price > 0 ? " · 취득가액 " + won(a.price) + "원" : "");

    var w = $("#acq-warn");
    if (warns.length) { w.style.display = ""; w.innerHTML = "<span><b>확인하세요.</b> " + warns.join(" ") + "</span>"; }
    else { w.style.display = "none"; w.innerHTML = ""; }

    var kv = "";
    function row(k, sub, v, cls) {
      return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
        (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
    }
    kv += row("취득가액", "부가세 제외 공급가액", won(a.price) + " 원");
    kv += row("적용 세율", ACQ_LABEL[a.type], (a.rate * 100).toFixed(0) + "%");
    kv += row("산출 취득세", "취득가액 × 세율", won(a.gross) + " 원");
    kv += row("감면액", a.relief === "none" ? "감면 조건 없음" : RELIEF_LABEL[a.relief], won(a.reliefAmount) + " 원");
    kv += row("납부 예상 취득세", "산출세액 − 감면액", won(a.payable) + " 원", "kv__row--sum");
    kv += row("실효 세율", "납부액 ÷ 취득가액", a.eff.toFixed(2) + "%", "kv__row--total");
    $("#acq-kv").innerHTML = kv;

    /* 차종별 비교 */
    var types = ["private", "compact", "van", "business"];
    var body = "";
    types.forEach(function (t) {
      var x = CTC.acquire({ price: a.price, type: t, relief: "none" });
      body += '<tr class="' + (t === a.type ? "is-now" : "") + '">' +
        "<td>" + ACQ_LABEL[t] + '<span class="td-sub">' + (x.rate * 100).toFixed(0) + "%</span></td>" +
        '<td class="num">' + won(x.gross) + " 원</td>" +
        '<td class="num">' + (t === a.type ? won(a.payable) + " 원" : "—") + "</td></tr>";
    });
    $("#acq-cmp-body").innerHTML = body;

    var L = [];
    L.push("[2026 자동차 취득세] " + ACQ_LABEL[a.type] + " " + (a.rate * 100).toFixed(0) + "% · 취득가액 " + won(a.price) + "원");
    L.push("- 산출 취득세 " + won(a.gross) + "원");
    L.push("- 감면(" + RELIEF_LABEL[a.relief] + ") " + won(a.reliefAmount) + "원");
    L.push("- 납부 예상 " + won(a.payable) + "원 · 실효 세율 " + a.eff.toFixed(2) + "%");
    L.push("- 공채 매입·번호판·등록대행비는 별도입니다.");
    lastAcq = L.join("\n");
  }

  /* ---------------------------------------------------------------- 이벤트 */
  $("#kind").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    state.kind = b.getAttribute("data-v");
    if (state.kind === "ev") { $("#cc").value = "0"; }
    else if (num($("#cc").value) === 0) { $("#cc").value = "1,999"; }
    renderCar();
  });

  $("#half").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    state.half = b.getAttribute("data-v");
    renderCar();
  });

  $("#cc").addEventListener("input", function () { commaField(this); renderCar(); });
  $("#year").addEventListener("input", function () {
    var raw = String(this.value).replace(/[^0-9]/g, "").slice(0, 4);
    if (raw !== this.value) this.value = raw;
    renderCar();
  });
  $("#year").addEventListener("change", renderCar);

  $$(".chip[data-cc]").forEach(function (c) {
    c.addEventListener("click", function () {
      var v = parseInt(c.getAttribute("data-cc"), 10);
      if (v === 0) {
        state.kind = "ev";
      } else if (state.kind === "ev") {
        state.kind = v <= 1000 ? "compact" : "private";
      }
      $("#cc").value = v ? v.toLocaleString("ko-KR") : "0";
      renderCar();
    });
  });

  $("#car-sample").addEventListener("click", function () {
    state.kind = "private"; state.half = "H1";
    $("#cc").value = "1,999";
    $("#year").value = "2022";
    renderCar();
  });

  $("#car-reset").addEventListener("click", function () {
    state.kind = "private"; state.half = "H1";
    $("#cc").value = "";
    $("#year").value = String(YEAR);
    renderCar();
    $("#cc").focus();
  });

  $(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest(".tab");
    if (!b) return;
    selectTab(b.id === "tab-acq" ? "acq" : "car");
  });
  $(".tabs").addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    var cur = $('.tab[aria-selected="true"]');
    var next = cur.id === "tab-car" ? $("#tab-acq") : $("#tab-car");
    selectTab(next.id === "tab-acq" ? "acq" : "car");
    next.focus();
  });

  function selectTab(which) {
    var car = which === "car";
    $("#tab-car").setAttribute("aria-selected", String(car));
    $("#tab-acq").setAttribute("aria-selected", String(!car));
    $("#tab-car").tabIndex = car ? 0 : -1;
    $("#tab-acq").tabIndex = car ? -1 : 0;
    $("#pane-car").hidden = !car;
    $("#pane-acq").hidden = car;
    if (car) renderCar(); else renderAcq();
  }

  $("#price").addEventListener("input", function () { commaField(this); renderAcq(); });
  $("#price").addEventListener("change", renderAcq);

  $("#price-unit").addEventListener("change", function () {
    var raw = num($("#price").value) * state.priceUnit;
    state.priceUnit = parseInt(this.value, 10) || 1;
    $("#price").value = raw ? Math.round(raw / state.priceUnit).toLocaleString("ko-KR") : "";
    renderAcq();
  });

  $$(".chip[data-price]").forEach(function (c) {
    c.addEventListener("click", function () {
      var raw = parseInt(c.getAttribute("data-price"), 10);
      $("#price").value = Math.round(raw / state.priceUnit).toLocaleString("ko-KR");
      renderAcq();
    });
  });

  $("#acq-type").addEventListener("change", renderAcq);
  $("#acq-relief").addEventListener("change", renderAcq);

  $("#acq-sample").addEventListener("click", function () {
    $("#price").value = Math.round(35000000 / state.priceUnit).toLocaleString("ko-KR");
    $("#acq-type").value = "private";
    $("#acq-relief").value = "none";
    renderAcq();
  });

  $("#acq-reset").addEventListener("click", function () {
    $("#price").value = "";
    $("#acq-type").value = "private";
    $("#acq-relief").value = "none";
    renderAcq();
    $("#price").focus();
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

  function bindCopy(btn, note, getText) {
    $(btn).addEventListener("click", function () {
      var text = getText();
      var n = $(note);
      if (!text) { n.textContent = "값을 먼저 넣어 주세요."; return; }
      copyText(text).then(function () {
        n.textContent = "복사했습니다.";
        setTimeout(function () { n.textContent = ""; }, 2000);
      }).catch(function () {
        n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
      });
    });
  }
  bindCopy("#copy-car", "#copy-car-note", function () { return lastCar; });
  bindCopy("#copy-acq", "#copy-acq-note", function () { return lastAcq; });

  /* ---------------------------------------------------------------- 시작 */
  renderCar();
  renderAcq();
})();
