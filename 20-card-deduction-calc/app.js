/* 2026 연말정산 신용카드·체크카드 소득공제 계산기
   조세특례제한법 제126조의2 (2025. 12. 23. 개정 · 2026. 1. 1. 이후 사용분부터 적용)
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var MAN = 10000;

  /* 2026년 귀속 기본공제 한도(만 원) — 조특법 제126조의2 제10항
     총급여 7천만 원 이하: 자녀 0명 300 / 1명 350 / 2명 이상 400
     총급여 7천만 원 초과: 자녀 0명 250 / 1명 275 / 2명 이상 300 */
  var BASE_LE = [300, 350, 400];
  var BASE_GT = [250, 275, 300];
  /* 추가공제 한도(만 원) — 같은 조 제11항
     7천만 원 이하: 전통시장 + 대중교통 + 문화체육 300
     7천만 원 초과: 전통시장 + 대중교통 200 */
  var ADD_LE = 300;
  var ADD_GT = 200;

  var RATE_CREDIT = 0.15;   /* 신용카드 */
  var RATE_DEBIT = 0.30;    /* 체크카드·현금영수증·직불·선불 */
  var RATE_CULTURE = 0.30;  /* 문화체육 (총급여 7천만 원 이하만) */
  var RATE_MARKET = 0.40;   /* 전통시장 */
  var RATE_TRANSIT = 0.40;  /* 대중교통 */

  /* 한계세율 후보 — 소득세율 × 1.1(지방소득세 10%) */
  var MARGINAL = [
    { v: 6.6, label: "6.6% — 과세표준 1,400만 원 이하 (6%)" },
    { v: 16.5, label: "16.5% — 1,400만 ~ 5,000만 원 (15%)" },
    { v: 26.4, label: "26.4% — 5,000만 ~ 8,800만 원 (24%)" },
    { v: 38.5, label: "38.5% — 8,800만 ~ 1.5억 원 (35%)" },
    { v: 41.8, label: "41.8% — 1.5억 ~ 3억 원 (38%)" },
    { v: 44.0, label: "44.0% — 3억 ~ 5억 원 (40%)" },
    { v: 46.2, label: "46.2% — 5억 ~ 10억 원 (42%)" },
    { v: 49.5, label: "49.5% — 10억 원 초과 (45%)" }
  ];

  function kidsIndex(k) {
    k = Math.max(0, Math.min(2, Math.round(k || 0)));
    return k;
  }

  /* 총급여 구간으로 잡은 기본 한계세율 */
  function defaultRate(salary) {
    var s = salary / MAN; /* 만 원 */
    if (s <= 1400) return 6.6;
    if (s <= 5000) return 16.5;
    if (s <= 8800) return 26.4;
    if (s <= 15000) return 38.5;
    if (s <= 30000) return 41.8;
    if (s <= 50000) return 44.0;
    if (s <= 100000) return 46.2;
    return 49.5;
  }

  /* ------------------------------------------------------------------ 계산
     최저사용금액(총급여의 25%)은 공제율이 낮은 결제수단부터 차감한다.
     신용카드 15% → 체크·현금(＋문화체육) 30% → 전통시장·대중교통 40%.
     총급여 7천만 원을 넘으면 문화체육 사용분은 별도 30%가 없고
     신용카드 사용분(15%)에 합쳐진다(조특법 제126조의2 제2항 제5호).   */
  function calc(inp) {
    var salary = Math.max(0, inp.salary || 0);
    var kids = kidsIndex(inp.kids);
    var le70 = salary <= 70000000;

    var creditIn = Math.max(0, inp.credit || 0);
    var debit = Math.max(0, inp.debit || 0);
    var market = Math.max(0, inp.market || 0);
    var transit = Math.max(0, inp.transit || 0);
    var cultureIn = Math.max(0, inp.culture || 0);

    var credit = creditIn + (le70 ? 0 : cultureIn);
    var culture = le70 ? cultureIn : 0;

    var total = credit + debit + market + transit + culture;
    var threshold = salary * 0.25;
    var consume = threshold;

    function take(name, amount, rate) {
      var used = Math.min(consume, amount);
      consume -= used;
      var rest = amount - used;
      return {
        name: name, amount: amount, cut: used, rest: rest, rate: rate,
        ded: Math.round(rest * rate)
      };
    }

    var flow = [
      take("신용카드", credit, RATE_CREDIT),
      take("체크·현금영수증", debit, RATE_DEBIT),
      take("문화체육", culture, RATE_CULTURE),
      take("전통시장", market, RATE_MARKET),
      take("대중교통", transit, RATE_TRANSIT)
    ];

    var preDed = flow.reduce(function (s, f) { return s + f.ded; }, 0);
    var baseLimit = (le70 ? BASE_LE[kids] : BASE_GT[kids]) * MAN;
    var addLimit = (le70 ? ADD_LE : ADD_GT) * MAN;

    var rMarket = flow[3].rest;
    var rTransit = flow[4].rest;
    var rCulture = flow[2].rest;
    var addEligible = Math.round(rMarket * RATE_MARKET + rTransit * RATE_TRANSIT + (le70 ? rCulture * RATE_CULTURE : 0));

    var baseDed = Math.min(preDed, baseLimit);
    var addDed = Math.min(Math.max(0, preDed - baseLimit), addLimit, addEligible);
    var ded = baseDed + addDed;

    return {
      salary: salary, kids: kids, le70: le70,
      credit: credit, creditIn: creditIn, debit: debit, market: market,
      transit: transit, culture: culture, cultureIn: cultureIn,
      total: total, threshold: threshold,
      over: Math.max(0, total - threshold),
      flow: flow,
      preDed: preDed, baseLimit: baseLimit, addLimit: addLimit,
      addEligible: addEligible, baseDed: baseDed, addDed: addDed, ded: ded,
      maxDed: baseLimit + addLimit
    };
  }

  function taxOf(ded, rate) { return Math.round(ded * rate / 100); }

  /* 결제수단 하나에 100만 원을 더 썼을 때의 증가분 (한도·문턱 반영해 다시 계산) */
  function marginal(inp, key, plus, rate) {
    var a = calc(inp);
    var inp2 = {
      salary: inp.salary, kids: inp.kids, credit: inp.credit, debit: inp.debit,
      market: inp.market, transit: inp.transit, culture: inp.culture
    };
    inp2[key] = (inp2[key] || 0) + plus;
    var b = calc(inp2);
    return {
      ded: b.ded - a.ded,
      tax: taxOf(b.ded, rate) - taxOf(a.ded, rate),
      capped: (b.ded - a.ded) < plus * (key === "credit" ? RATE_CREDIT : key === "debit" ? RATE_DEBIT : key === "culture" ? RATE_CULTURE : RATE_MARKET) - 1
    };
  }

  /* 현재 위치 진단 — ① 문턱 미달 ② 기본한도 여유 ③ 기본한도 도달 ④ 한도 소진 */
  function diagnose(r) {
    var state, key;
    if (r.total <= r.threshold) {
      state = 1; key = "문턱 미달";
    } else if (r.preDed < r.baseLimit - 0.5) {
      state = 2; key = "기본한도 여유";
    } else if (r.addDed < r.addLimit - 0.5) {
      state = 3; key = "기본한도 도달";
    } else {
      state = 4; key = "한도 소진";
    }
    return { state: state, key: key };
  }

  /* --------------------------------------------------------------- 형식 */
  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    if (!t) return 0;
    return parseInt(t, 10);
  }
  function won(n) {
    var neg = n < 0;
    return (neg ? "−" : "") + Math.round(Math.abs(n)).toLocaleString("ko-KR");
  }
  /* 원 → "40만 원" 또는 "66,000원" */
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n);
    var out = (n < 0 ? "−" : "");
    if (abs < 1000000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / MAN);
    var rest = abs % MAN;
    if (man && rest) out += man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
    else out += man.toLocaleString("ko-KR") + "만 원";
    return out;
  }
  function manNum(wonValue) { return Math.round(wonValue / MAN); }

  var CDC = {
    calc: calc, marginal: marginal, diagnose: diagnose, defaultRate: defaultRate,
    taxOf: taxOf, won: won, wonKo: wonKo, MARGINAL: MARGINAL,
    BASE_LE: BASE_LE, BASE_GT: BASE_GT, ADD_LE: ADD_LE, ADD_GT: ADD_GT
  };
  if (typeof module !== "undefined" && module.exports) module.exports = CDC;
  if (typeof document === "undefined") return;
  window.CDC = CDC;

  /* =================================================================== DOM */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { kids: 1, rateTouched: false };
  var lastText = "";

  var SAMPLE = { salary: 5000, credit: 1800, debit: 600, market: 180, transit: 120, culture: 80 };

  function readMoney(id) { return num($("#" + id).value) * MAN; }

  function inputs() {
    return {
      salary: readMoney("salary"),
      kids: state.kids,
      credit: readMoney("credit"),
      debit: readMoney("debit"),
      market: readMoney("market"),
      transit: readMoney("transit"),
      culture: readMoney("culture")
    };
  }

  function rateValue() { return parseFloat($("#rate").value) || 0; }

  function segState(id, value) {
    $$("#" + id + " button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v")) === String(value) ? "true" : "false");
    });
  }

  function commaField(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "");
    raw = raw.replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  /* ------------------------------------------------------------- 렌더 */
  function render() {
    segState("kids", state.kids);

    var I = inputs();
    var salaryMan = I.salary / MAN;

    /* 한계세율 기본값: 총급여 구간으로. 사용자가 고른 뒤에는 건드리지 않는다. */
    if (!state.rateTouched) {
      var dr = defaultRate(I.salary);
      if (String(dr) !== $("#rate").value) $("#rate").value = String(dr);
    }
    $("#rate-hint").textContent = state.rateTouched
      ? "직접 고른 값입니다. 소득공제액에 이 비율을 곱해 예상 절세액을 냅니다."
      : "총급여 " + (salaryMan ? salaryMan.toLocaleString("ko-KR") + "만 원" : "—") + " 구간 기본값입니다. 실제 한계세율은 과세표준에 따라 다를 수 있어 직접 바꿀 수 있습니다.";

    /* 문화체육 안내 — 7천만 원 초과 구간 */
    var le70 = I.salary <= 70000000 && I.salary > 0;
    var cw = $("#culture-wrap");
    var cnote = $("#culture-note");
    if (I.salary > 70000000) {
      cw.classList.add("is-off");
      cnote.innerHTML = "<b>별도 30% 공제 없음.</b> 총급여 7,000만 원을 넘으면 문화체육 사용분은 신용카드 사용분(15%)으로 합산됩니다. 체크카드로 결제했다면 체크카드 칸으로 옮기세요.";
    } else {
      cw.classList.remove("is-off");
      cnote.innerHTML = "도서·신문·공연·영화·박물관·미술관·수영장·헬스장. 총급여 7,000만 원 이하만 30%.";
    }

    var r = calc(I);
    var rate = rateValue();
    var diag = diagnose(r);

    /* --- 큰 숫자 --- */
    if (I.salary <= 0) {
      $("#ded-big").innerHTML = "—<small>원</small>";
      $("#ded-sub").textContent = "총급여를 넣으면 바로 계산됩니다.";
      $("#kv").innerHTML = "";
      $("#warn").style.display = "none";
      $("#detail-body").innerHTML = "";
      $("#st-state").textContent = "—";
      $("#st-title").textContent = "총급여를 먼저 넣어 주세요.";
      $("#st-body").textContent = "총급여와 결제수단별 사용액을 넣으면, 지금 어디까지 왔는지와 남은 기간에 어디에 써야 하는지 계산합니다.";
      $("#st-facts").innerHTML = "";
      $("#marg-body").innerHTML = "";
      lastText = "";
      return;
    }

    $("#ded-big").innerHTML = won(r.ded) + "<small>원</small>";
    $("#ded-sub").innerHTML = "예상 절세액 <b>" + won(taxOf(r.ded, rate)) + "원</b> · 한계세율 " +
      rate.toFixed(1) + "%(지방소득세 포함) · 총급여 " + (I.salary / MAN).toLocaleString("ko-KR") + "만 원" +
      (I.kids ? " · 자녀 " + (I.kids === 2 ? "2명 이상" : "1명") : " · 자녀 없음");

    /* --- 경고 --- */
    var msgs = [];
    if (I.salary > 0 && I.salary < 3000000) msgs.push("총급여가 300만 원보다 적습니다. 근로소득공제·기본공제를 반영한 실제 과세표준은 0원에 가까워, 카드 공제가 세금을 줄이지 못할 수 있습니다.");
    var sum = r.total;
    if (sum > 0 && sum < r.threshold && r.threshold > 0) {
      msgs.push("카드 사용액 " + won(sum) + "원이 최저사용금액 " + won(r.threshold) + "원에 " + won(r.threshold - sum) + "원 모자랍니다. 이 구간에서는 더 써도 공제가 0원입니다.");
    }
    if (r.cultureIn > 0 && !r.le70) {
      msgs.push("문화체육 " + won(r.cultureIn) + "원은 30% 별도 공제 대신 신용카드 사용분(15%)으로 계산했습니다. 체크카드로 결제한 금액이라면 체크카드 칸으로 옮기세요.");
    }
    var w = $("#warn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none";
      w.innerHTML = "";
    }

    /* --- 요약 --- */
    var kv = "";
    var row = function (k, sub, v, cls) {
      return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
        (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
    };
    kv += row("카드 사용액 합계", r.le70 ? "신용 + 체크·현금 + 전통시장 + 대중교통 + 문화체육" : "문화체육은 신용카드에 합산", won(r.total) + " 원");
    kv += row("최저사용금액", "총급여의 25%", won(r.threshold) + " 원");
    kv += row("문턱 넘긴 사용액", "여기서부터 공제 계산", won(r.over) + " 원");
    kv += row("한도 전 공제액", "결제수단별 공제율 적용 합계", won(r.preDed) + " 원");
    kv += row("기본한도", "자녀 " + (r.kids === 2 ? "2명 이상" : r.kids === 1 ? "1명" : "0명") +
      " · 총급여 " + (r.le70 ? "7,000만 원 이하" : "7,000만 원 초과"), won(r.baseLimit) + " 원");
    kv += row("기본공제", "한도 안에서", won(r.baseDed) + " 원");
    kv += row("추가공제", "전통시장·대중교통" + (r.le70 ? "·문화체육" : "") + " · 한도 " + wonKo(r.addLimit), won(r.addDed) + " 원");
    kv += row("최종 소득공제액", "기본공제 + 추가공제", won(r.ded) + " 원", "kv__row--sum");
    kv += row("예상 절세액", "한계세율 " + rate.toFixed(1) + "% (지방소득세 포함)", won(taxOf(r.ded, rate)) + " 원", "kv__row--total");
    $("#kv").innerHTML = kv;

    /* --- 결제수단별 내역 --- */
    renderDetail(r, le70);

    /* --- 한도표 강조 --- */
    var limLe = $("#lim-le"), limGt = $("#lim-gt");
    if (limLe && limGt) {
      limLe.classList.toggle("is-now", r.le70);
      limGt.classList.toggle("is-now", !r.le70);
    }

    /* --- 진단 --- */
    renderStrategy(r, diag, rate, I);

    /* --- 복사 문구 --- */
    buildCopy(r, diag, rate, I);
  }

  function renderDetail(r, le70) {
    var html = "";
    var rows = le70 ? r.flow : [r.flow[0], r.flow[1], r.flow[3], r.flow[4]];
    rows.forEach(function (f) {
      var name = f.name === "신용카드" && !le70 && r.cultureIn > 0 ? "신용카드 <span class=\"td-note\">문화비 포함</span>" : f.name;
      var rateTxt = f.amount > 0 ? (f.rate * 100).toFixed(0) + "%" : "—";
      html += "<tr><td>" + name + "</td><td class=\"num\">" + won(f.amount) +
        "</td><td class=\"num\">" + (f.amount > 0 ? won(f.rest) : "—") +
        "</td><td class=\"num\">" + (rateTxt) +
        "</td><td class=\"num" + (f.ded > 0 ? " up" : " is-zero") + "\">" + won(f.ded) + "</td></tr>";
    });
    html += "<tr class=\"row-sum\"><td>합계</td><td class=\"num\">" + won(r.total) +
      "</td><td class=\"num\">" + won(r.over) +
      "</td><td class=\"num\">—</td><td class=\"num\">" + won(r.preDed) + "</td></tr>";
    $("#detail-body").innerHTML = html;

    var note = $("#detail-note");
    note.innerHTML = le70
      ? "최저사용금액(총급여 25%)은 공제율이 낮은 결제수단부터 차감됩니다. 그래서 같은 금액이면 전통시장·대중교통에 쓸수록 많이 남습니다."
      : "총급여 7,000만 원을 넘으면 문화체육 30%가 없어 신용카드 15%로 계산합니다. 전통시장·대중교통은 그대로 40%입니다.";
  }

  function renderStrategy(r, diag, rate, I) {
    var st = $("#st-state"), title = $("#st-title"), body = $("#st-body"), facts = $("#st-facts");
    var fmt = wonKo;

    if (diag.state === 1) {
      var gap = r.threshold - r.total;
      st.textContent = "① 문턱 미달";
      title.textContent = "아직 공제가 시작되지 않았습니다. " + fmt(gap) + " 모자랍니다.";
      body.textContent = "카드 사용액이 총급여의 25%(최저사용금액)를 넘어야 그 위의 금액에 공제율이 붙습니다. 문턱 아래에서는 카드를 더 써도 소득공제가 0원이라, 이 구간은 신용카드 포인트·할인·무이자 할부처럼 결제 자체의 혜택을 챙기는 편이 낫습니다. 문턱을 넘긴 뒤부터는 결제수단을 체크카드·전통시장 쪽으로 옮기는 것이 유리합니다.";
    } else if (diag.state === 2) {
      var left = r.baseLimit - r.preDed;
      st.textContent = "② 기본한도 여유";
      title.textContent = "체크카드·현금영수증 30%가 신용카드 15%의 두 배입니다.";
      body.textContent = "문턱은 넘었고 기본한도가 " + fmt(left) + " 남았습니다. 이 구간에서는 같은 100만 원을 써도 체크카드가 신용카드보다 공제가 두 배로 쌓입니다. 신용카드는 문턱을 채우는 데 이미 쓰였으니, 남은 결제는 체크카드·현금영수증으로 옮기는 쪽이 유리합니다. 전통시장·대중교통은 40%로 그보다 더 큽니다.";
    } else if (diag.state === 3 && r.addDed < r.addEligible - 0.5) {
      st.textContent = "③ 기본한도 도달";
      title.textContent = "기본한도는 찼습니다. 추가한도가 " + fmt(r.addLimit - r.addDed) + " 남았습니다.";
      body.textContent = "기본한도 " + fmt(r.baseLimit) + "을 다 채웠습니다. 추가한도 " + fmt(r.addLimit) + "는 전통시장·대중교통" + (r.le70 ? "·문화체육" : "") + " 사용분에 붙는 한도인데, 여력이 남아 있는 동안은 신용카드·체크카드로 쓴 돈도 공제율만큼 늘어납니다. 같은 100만 원이면 전통시장·대중교통 40%가 가장 크고, 체크·현금 30%, 신용카드 15% 순입니다.";
    } else if (diag.state === 3) {
      st.textContent = "③ 기본한도 도달";
      title.textContent = "이제 전통시장·대중교통에서만 공제가 늘어납니다.";
      body.textContent = "기본한도 " + fmt(r.baseLimit) + "을 채웠고, 추가공제는 지금까지의 전통시장·대중교통" + (r.le70 ? "·문화체육" : "") + " 사용분(" + fmt(r.addDed) + ")만큼만 붙었습니다. 이 상태에서는 신용카드·체크카드를 더 써도 소득공제가 늘지 않습니다. 남은 결제를 전통시장·대중교통으로 돌리면 40%가 그대로 추가한도에 쌓입니다.";
    } else {
      st.textContent = "④ 한도 소진";
      title.textContent = "한도까지 다 찼습니다. 더 써도 소득공제는 늘지 않습니다.";
      body.textContent = "기본한도 " + fmt(r.baseLimit) + "과 추가한도 " + fmt(r.addLimit) + "을 모두 채웠습니다(최대 " +
        fmt(r.maxDed) + "). 남은 12월 결제는 소득공제보다 카드 포인트·청구 할인·무이자 할부처럼 결제 자체의 혜택을 보는 편이 낫습니다. 내년 1월 결제분은 2027년 귀속으로 넘어갑니다.";
    }

    /* 사실 3칸 */
    var f = "";
    f += "<div><dt>최저사용금액</dt><dd>" + won(r.threshold) + "<small>원</small></dd></div>";
    if (diag.state === 1) {
      f += "<div><dt>문턱까지 남은 금액</dt><dd>" + won(r.threshold - r.total) + "<small>원</small></dd></div>";
    } else {
      f += "<div><dt>문턱 넘긴 사용액</dt><dd>" + won(r.over) + "<small>원</small></dd></div>";
    }
    if (diag.state <= 2) {
      f += "<div><dt>기본한도 남은 금액</dt><dd>" + won(Math.max(0, r.baseLimit - r.preDed)) + "<small>원</small></dd></div>";
    } else {
      f += "<div><dt>추가한도 남은 금액</dt><dd>" + won(Math.max(0, r.addLimit - r.addDed)) + "<small>원</small></dd></div>";
    }
    facts.innerHTML = f;

    /* 100만 원 비교 */
    var plus = 100 * MAN;
    var options = [
      { key: "credit", name: "신용카드", rate: 15 },
      { key: "debit", name: "체크카드·현금영수증", rate: 30 }
    ];
    if (r.le70) options.push({ key: "culture", name: "문화체육 (도서·공연·헬스장)", rate: 30 });
    options.push({ key: "market", name: "전통시장·대중교통", rate: 40 });

    var mhtml = "";
    var best = null;
    options.forEach(function (o) {
      var m = marginal(I, o.key, plus, rate);
      if (!best || m.ded > best.ded) best = { ded: m.ded, name: o.name };
      var note = m.ded === 0 ? "늘지 않음" : (m.capped ? "한도 일부 걸림" : "");
      mhtml += "<tr><td>" + o.name + "</td><td class=\"num\">" + o.rate + "%</td><td class=\"num" +
        (m.ded > 0 ? " up" : " is-zero") + "\">" + won(m.ded) + " 원" +
        (note ? "<small class=\"marg-sub\">" + note + "</small>" : "") +
        "</td><td class=\"num" + (m.tax > 0 ? "" : " is-zero") + "\">" + won(m.tax) + " 원</td></tr>";
    });
    $("#marg-body").innerHTML = mhtml;

    var foot = $("#marg-foot");
    if (best && best.ded > 0) {
      foot.innerHTML = "지금 상태에서 100만 원을 더 쓴다면 <b>" + best.name + "</b>이 가장 유리합니다 — 소득공제 " +
        wonKo(best.ded) + " 증가, 예상 절세액 " + wonKo(Math.round(best.ded * rate / 100)) + " 증가.";
    } else {
      foot.innerHTML = "지금은 어디에 써도 소득공제가 늘지 않습니다. 한도가 모두 찼기 때문입니다.";
    }
  }

  function buildCopy(r, diag, rate, I) {
    var L = [];
    L.push("[2026 연말정산 카드 소득공제] 2026년 귀속 · 조세특례제한법 제126조의2");
    L.push("- 총급여 " + (r.salary / MAN).toLocaleString("ko-KR") + "만 원 · 자녀 " +
      (r.kids === 2 ? "2명 이상" : r.kids === 1 ? "1명" : "0명") + " · 기본한도 " + r.baseLimit.toLocaleString("ko-KR") + "원");
    L.push("- 사용액: 신용카드 " + manNum(r.creditIn).toLocaleString("ko-KR") + "만 / 체크·현금 " + manNum(r.debit).toLocaleString("ko-KR") + "만 / 전통시장 " +
      manNum(r.market).toLocaleString("ko-KR") + "만 / 대중교통 " + manNum(r.transit).toLocaleString("ko-KR") + "만 / 문화체육 " + manNum(r.cultureIn).toLocaleString("ko-KR") + "만 (합계 " + manNum(r.total).toLocaleString("ko-KR") + "만 원)");
    L.push("- 최저사용금액(총급여 25%) " + manNum(r.threshold).toLocaleString("ko-KR") + "만 원 → 초과 " + manNum(r.over).toLocaleString("ko-KR") + "만 원");
    L.push("- 한도 전 공제액 " + r.preDed.toLocaleString("ko-KR") + "원 = 기본공제 " + r.baseDed.toLocaleString("ko-KR") +
      "원 + 추가공제 " + r.addDed.toLocaleString("ko-KR") + "원");
    L.push("- 최종 소득공제 " + r.ded.toLocaleString("ko-KR") + "원 · 예상 절세액 " +
      taxOf(r.ded, rate).toLocaleString("ko-KR") + "원 (한계세율 " + rate.toFixed(1) + "%, 지방소득세 포함)");
    L.push("- 진단: " + diag.key +
      (diag.state === 1 ? " (문턱까지 " + (r.threshold - r.total).toLocaleString("ko-KR") + "원 부족)" : ""));
    lastText = L.join("\n");
  }

  /* ------------------------------------------------------------- 이벤트 */
  ["#salary", "#credit", "#debit", "#market", "#transit", "#culture"].forEach(function (id) {
    var el = $(id);
    el.addEventListener("input", function () { commaField(this); render(); });
    el.addEventListener("change", render);
  });

  $("#kids").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    state.kids = parseInt(b.getAttribute("data-v"), 10) || 0;
    render();
  });

  $("#rate").addEventListener("change", function () {
    state.rateTouched = true;
    render();
  });

  $$(".chip[data-salary]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#salary").value = parseInt(c.getAttribute("data-salary"), 10).toLocaleString("ko-KR");
      render();
    });
  });

  $("#sample").addEventListener("click", function () {
    state.kids = 1; state.rateTouched = false;
    Object.keys(SAMPLE).forEach(function (k) {
      $("#" + k).value = SAMPLE[k].toLocaleString("ko-KR");
    });
    render();
  });

  $("#reset").addEventListener("click", function () {
    state.kids = 0; state.rateTouched = false;
    ["#salary", "#credit", "#debit", "#market", "#transit", "#culture"].forEach(function (id) {
      $(id).value = "";
    });
    render();
    $("#salary").focus();
  });

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  $("#copy-btn").addEventListener("click", function () {
    var note = $("#copy-note");
    if (!lastText) { note.textContent = "총급여를 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      note.textContent = "복사했습니다.";
      setTimeout(function () { note.textContent = ""; }, 2000);
    }).catch(function () {
      note.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* --------------------------------------------------------------- 시작 */
  Object.keys(SAMPLE).forEach(function (k) {
    $("#" + k).value = SAMPLE[k].toLocaleString("ko-KR");
  });
  render();
})();
