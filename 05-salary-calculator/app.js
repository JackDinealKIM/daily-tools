/* 2026 연봉 실수령액 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };

  /* 2026년 요율 (근로자 부담) */
  var RATE = {
    np: 0.0475,          /* 국민연금 9.5%의 절반 */
    hi: 0.03595,         /* 건강보험 7.19%의 절반 */
    ltc: 0.004724,       /* 장기요양 0.9448%의 절반 */
    ei: 0.009,           /* 고용보험 1.8%의 절반(실업급여) */
    npCap: 6590000,      /* 기준소득월액 상한 (2026.7~2027.6) */
    mealFree: 200000     /* 비과세 식대 월 한도 */
  };

  var BRACKET = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  function earnedDeduction(g) {
    var d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  function basicTax(base) {
    for (var i = 0; i < BRACKET.length; i++) {
      if (base <= BRACKET[i][0]) return Math.max(0, base * BRACKET[i][1] - BRACKET[i][2]);
    }
    return 0;
  }

  function creditLimit(gross) {
    if (gross <= 33000000) return 740000;
    if (gross <= 70000000) return Math.max(740000 - (gross - 33000000) * 0.008, 660000);
    if (gross <= 120000000) return Math.max(660000 - (gross - 70000000) * 0.005, 500000);
    return Math.max(500000 - (gross - 120000000) * 0.005, 200000);
  }

  function childCredit(n) {
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + 400000 * (n - 2);
  }

  function floor10(n) { return Math.floor(n / 10) * 10; }

  function calc(annual, mealMonthly, deps, children) {
    var meal = Math.min(RATE.mealFree, Math.max(0, mealMonthly));
    var taxableMonth = Math.max(0, annual / 12 - meal);
    var gross = Math.max(0, annual - meal * 12); /* 총급여 */

    var np = Math.floor(Math.min(taxableMonth, RATE.npCap) * RATE.np + 1e-9);
    var hi = Math.floor(taxableMonth * RATE.hi + 1e-9);
    var ltc = Math.floor(taxableMonth * RATE.ltc + 1e-9);
    var ei = Math.floor(taxableMonth * RATE.ei + 1e-9);
    var ins = np + hi + ltc + ei;

    var income = Math.max(0, gross - earnedDeduction(gross));
    var deduction = 1500000 * deps + (np + hi + ltc) * 12;
    var base = Math.max(0, Math.floor((income - deduction) / 1000) * 1000);
    var tax = basicTax(base);

    var creditAmt = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    var credit = Math.min(creditAmt, creditLimit(gross));
    var finalTax = Math.max(0, tax - credit - childCredit(children));
    var local = Math.floor(finalTax * 0.1);

    var monthTax = floor10(finalTax / 12);
    var monthLocal = floor10(local / 12);
    var monthGross = floor10(annual / 12);
    var net = monthGross - ins - monthTax - monthLocal;

    return {
      meal: meal, taxableMonth: taxableMonth, gross: gross,
      np: np, hi: hi, ltc: ltc, ei: ei, ins: ins,
      tax: tax, credit: credit, finalTax: finalTax, local: local,
      monthTax: monthTax, monthLocal: monthLocal,
      monthGross: monthGross, net: net,
      annualDed: ins * 12 + finalTax + local,
      annualNet: annual - (ins * 12 + finalTax + local)
    };
  }

  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0; }
  function fmt(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function man(n) {
    if (n >= 100000000) return (n / 100000000) + "억원";
    return fmt(n / 10000) + "만원";
  }

  var el = {
    annual: $("#s-annual"), meal: $("#s-meal"), dep: $("#s-dep"), child: $("#s-child"),
    net: $("#o-net"), sub: $("#o-sub"), kv: $("#o-kv"), table: $("#o-table").querySelector("tbody"),
    annualWon: $("#s-annual-won")
  };

  function row(k, v, sub, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k
      + (sub ? "<small>" + sub + "</small>" : "") + '</span>'
      + '<span class="kv__v">' + v + "</span></div>";
  }

  function render() {
    var annual = num(el.annual.value) * 10000;
    var mealInput = num(el.meal.value) * 10000;
    var deps = parseInt(el.dep.value, 10) || 1;
    var children = parseInt(el.child.value, 10) || 0;

    el.annualWon.textContent = annual ? fmt(num(el.annual.value)) + "만원 = 월 " + fmt(annual / 12) + "원" : "연봉을 입력하세요";

    if (!annual) {
      el.net.innerHTML = "—<small>원</small>";
      el.sub.textContent = "연봉을 입력하면 계산합니다.";
      el.kv.innerHTML = "";
      el.table.innerHTML = "";
      return;
    }

    var r = calc(annual, mealInput, deps, children);

    el.net.innerHTML = fmt(r.net) + "<small>원</small>";
    var rate = annual > 0 ? ((r.annualDed / annual) * 100) : 0;
    el.sub.innerHTML = "세전 월 <b>" + fmt(r.monthGross) + "원</b> · 월 공제 <b>" + fmt(r.monthGross - r.net)
      + "원</b> · 연 실수령 <b>" + man(r.annualNet) + "</b>";

    el.kv.innerHTML =
      row("세전 월급", fmt(r.monthGross) + " 원") +
      row("비과세 식대", "− " + fmt(r.meal) + " 원", "월 20만원까지 비과세") +
      row("과세 월급", fmt(r.taxableMonth) + " 원") +
      row("국민연금", "− " + fmt(r.np) + " 원", "4.75%" + (r.taxableMonth > RATE.npCap ? " · 상한 659만원 적용" : "")) +
      row("건강보험", "− " + fmt(r.hi) + " 원", "3.595%") +
      row("장기요양", "− " + fmt(r.ltc) + " 원", "0.4724%") +
      row("고용보험", "− " + fmt(r.ei) + " 원", "0.9%") +
      row("소득세", "− " + fmt(r.monthTax) + " 원", "연말정산 기준 추정") +
      row("지방소득세", "− " + fmt(r.monthLocal) + " 원", "소득세의 10%") +
      row("공제 합계", "− " + fmt(r.monthGross - r.net) + " 원", "월 기준", "kv__row--sum") +
      row("월 실수령액", fmt(r.net) + " 원", "", "kv__row--sum kv__row--total");

    /* 연봉 구간별 비교 */
    var picks = [30000000, 40000000, 50000000, 60000000, 80000000, 100000000];
    if (picks.every(function (p) { return Math.abs(p - annual) > 3000000; })) picks.push(annual);
    picks.sort(function (a, b) { return a - b; });
    el.table.innerHTML = picks.map(function (p) {
      var c = calc(p, mealInput, deps, children);
      var ded = c.monthGross - c.net;
      var now = Math.abs(p - annual) < 1000;
      return '<tr' + (now ? ' class="is-now"' : "") + '><td>' + fmt(p / 10000) + "만</td>"
        + '<td class="num">' + fmt(ded) + "</td>"
        + '<td class="num">' + fmt(c.net) + "</td>"
        + '<td class="num">' + (c.annualDed / p * 100).toFixed(1) + "%</td></tr>";
    }).join("");
  }

  ["input", "change"].forEach(function (ev) {
    el.annual.addEventListener(ev, render);
    el.meal.addEventListener(ev, render);
    el.dep.addEventListener(ev, render);
    el.child.addEventListener(ev, render);
  });

  el.annual.addEventListener("blur", function () {
    if (num(this.value)) this.value = fmt(num(this.value));
    render();
  });
  el.meal.addEventListener("blur", function () {
    var v = num(this.value);
    if (v > 20) { this.value = "20"; }
    render();
  });

  $("#s-quick").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    el.annual.value = fmt(b.getAttribute("data-v"));
    render();
  });

  render();
})();
