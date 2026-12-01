/* 퇴직금 · 실업급여 · 주휴수당 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var DAY = 86400000;

  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0; }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function dateOf(v) {
    var p = String(v || "").split("-");
    if (p.length !== 3) return null;
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return isNaN(d.getTime()) ? null : d;
  }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); }
  function subMonths(d, m) {
    var y = d.getUTCFullYear(), mo = d.getUTCMonth() + m, day = d.getUTCDate();
    var t = new Date(Date.UTC(y, mo, 1));
    var last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(day, last)));
  }
  function yearsMonths(totalDays) {
    var y = Math.floor(totalDays / 365);
    var m = Math.floor((totalDays - y * 365) / 30);
    return y + "년 " + m + "개월";
  }

  /* tabs */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  /* ------------------------------------------------------------ 퇴직금 */
  var sevMode = "month";
  function calcSev() {
    var din = dateOf($("#se-in").value), dout = dateOf($("#se-out").value);
    var box = $("#kv-sev");
    if (!din || !dout || dout <= din) {
      $("#o-sev").innerHTML = "—<small>원</small>";
      $("#o-sev-sub").textContent = "입사일과 퇴사일을 확인해 주세요.";
      box.innerHTML = "";
      return;
    }
    var worked = daysBetween(din, dout) + 1;
    var periodDays = daysBetween(subMonths(dout, -3), dout) || 92;
    var total, avg;
    if (sevMode === "month") {
      var pay = num($("#se-pay").value);
      total = pay * 3;
      avg = total / periodDays;
      $("#se-total").value = won(total);
      $("#se-days").value = won(periodDays);
    } else {
      total = num($("#se-total").value);
      periodDays = num($("#se-days").value) || 92;
      avg = total / periodDays;
    }
    var eligible = worked >= 365;
    var amount = eligible ? Math.floor(avg * 30 * worked / 365) : 0;

    $("#o-sev").innerHTML = won(amount) + "<small>원</small>";
    $("#o-sev-sub").innerHTML = eligible
      ? "재직 <b>" + won(worked) + "일</b> (" + yearsMonths(worked) + ") · 1일 평균임금 <b>" + won(avg) + "원</b>"
      : "재직 <b>" + won(worked) + "일</b> — 1년 미만이라 퇴직금이 발생하지 않습니다.";

    box.innerHTML =
      '<div class="kv__row"><span class="kv__k">재직일수<small>입사일~퇴사일 포함</small></span><span class="kv__v">' + won(worked) + " 일</span></div>"
      + '<div class="kv__row"><span class="kv__k">3개월 임금총액</span><span class="kv__v">' + won(total) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">그 기간 일수</span><span class="kv__v">' + won(periodDays) + " 일</span></div>"
      + '<div class="kv__row"><span class="kv__k">1일 평균임금</span><span class="kv__v">' + won(avg) + " 원</span></div>"
      + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">퇴직금</span><span class="kv__v">' + won(amount) + " 원</span></div>";
  }
  ["se-in", "se-out", "se-pay", "se-total", "se-days"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("input", calcSev);
  });
  $("#seg-sev").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-mode]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    sevMode = b.getAttribute("data-mode");
    $("#sev-month").hidden = sevMode !== "month";
    $("#sev-total").hidden = sevMode !== "total";
    calcSev();
  });

  /* ---------------------------------------------------------- 실업급여 */
  (function fillSelects() {
    var y = $("#un-years"), m = $("#un-months");
    for (var i = 0; i <= 30; i++) y.add(new Option(i + "년", String(i)));
    for (var j = 0; j < 12; j++) m.add(new Option(j + "개월", String(j)));
    y.value = "3"; m.value = "0";
  })();

  function benefitDays(years, months, over50) {
    var total = years * 12 + months;
    var idx;
    if (total < 12) idx = 0;
    else if (total < 36) idx = 1;
    else if (total < 60) idx = 2;
    else if (total < 120) idx = 3;
    else idx = 4;
    var under = [120, 150, 180, 210, 240];
    var over = [120, 180, 210, 240, 270];
    return (over50 ? over : under)[idx];
  }

  function calcUn() {
    var monthly = num($("#un-pay").value);
    var years = parseInt($("#un-years").value, 10) || 0;
    var months = parseInt($("#un-months").value, 10) || 0;
    var over50 = $("#un-age").value === "over";
    var hours = parseFloat($("#un-hours").value) || 8;

    var daily = monthly / 30;
    var base = Math.min(daily, 113500);
    var sixty = base * 0.6;
    var lower = Math.floor(10320 * hours * 0.8);
    var upper = 68100;
    var amount = Math.floor(Math.max(sixty, lower));
    if (amount > upper) amount = upper;
    var days = benefitDays(years, months, over50);

    $("#o-un").innerHTML = won(amount) + "<small>원</small>";
    $("#o-un-sub").innerHTML = "받는 기간 <b>" + days + "일</b> · 예상 총액 <b>" + won(amount * days) + "원</b>";

    var applied = amount === upper ? "상한 적용" : (sixty < lower ? "하한 적용" : "평균임금의 60%");
    $("#kv-un").innerHTML =
      '<div class="kv__row"><span class="kv__k">1일 평균임금<small>월평균 ÷ 30</small></span><span class="kv__v">' + won(daily) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">평균임금의 60%</span><span class="kv__v">' + won(sixty) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">하한액<small>최저임금 10,320원 × ' + hours + '시간 × 80%</small></span><span class="kv__v">' + won(lower) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">상한액<small>2026.1.1 이후 이직자</small></span><span class="kv__v">' + won(upper) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">적용</span><span class="kv__v">' + applied + "</span></div>"
      + '<div class="kv__row"><span class="kv__k">소정급여일수<small>' + (over50 ? "50세 이상·장애인" : "50세 미만") + " · " + years + "년 " + months + "개월</small></span><span class=\"kv__v\">" + days + " 일</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">예상 총 수령액</span><span class="kv__v">' + won(amount * days) + " 원</span></div>";
  }
  ["un-pay", "un-years", "un-months", "un-age", "un-hours"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", calcUn);
    document.getElementById(id).addEventListener("change", calcUn);
  });

  /* ---------------------------------------------------------- 주휴수당 */
  function calcWeek() {
    var pay = num($("#wk-pay").value);
    var hours = parseFloat($("#wk-hours").value) || 0;
    var days = parseInt($("#wk-days").value, 10) || 0;
    var eligible = hours >= 15;
    var paidHours = eligible ? Math.min(hours, 40) / 40 * 8 : 0;
    var weekly = Math.floor(paidHours * pay);

    $("#wk-warn").textContent = pay && pay < 10320
      ? "2026년 최저임금 10,320원보다 낮습니다. 최저임금 미만은 법 위반입니다."
      : "2026년 최저임금은 10,320원입니다.";
    $("#wk-warn").style.color = pay && pay < 10320 ? "var(--warn)" : "";

    $("#o-wk").innerHTML = won(weekly) + "<small>원</small>";
    $("#o-wk-sub").innerHTML = eligible
      ? "주 " + hours + "시간 근무 · 주휴 " + paidHours.toFixed(1) + "시간분"
      : "주 소정근로시간이 15시간 미만이라 주휴수당이 발생하지 않습니다.";

    $("#kv-wk").innerHTML =
      '<div class="kv__row"><span class="kv__k">주 소정근로시간</span><span class="kv__v">' + hours + " 시간</span></div>"
      + '<div class="kv__row"><span class="kv__k">주휴 인정 시간<small>(주 시간 ÷ 40) × 8</small></span><span class="kv__v">' + paidHours.toFixed(1) + " 시간</span></div>"
      + '<div class="kv__row"><span class="kv__k">주급 (근로 + 주휴)</span><span class="kv__v">' + won((hours + paidHours) * pay) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">월 환산 (× 4.345주)</span><span class="kv__v">' + won(weekly * 4.345) + " 원</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">연 환산</span><span class="kv__v">' + won(weekly * 52) + " 원</span></div>";
  }
  ["wk-pay", "wk-hours", "wk-days"].forEach(function (id) {
    var el = document.getElementById(id);
    el.addEventListener("input", calcWeek);
    el.addEventListener("change", calcWeek);
  });

  calcSev(); calcUn(); calcWeek();
})();
