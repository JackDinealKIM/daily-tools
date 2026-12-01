/* 대출 이자 · 상환 계산 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  function num(v) {
    var s = String(v).replace(/[^0-9.\-]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function pct(n, d) { return n.toLocaleString("ko-KR", { minimumFractionDigits: d || 1, maximumFractionDigits: d || 1 }); }
  function commaField(el, allowDot) {
    el.addEventListener("input", function () {
      var raw = this.value.replace(allowDot ? /[^0-9.]/g : /[^0-9]/g, "");
      if (!allowDot) {
        var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
        if (out !== this.value) this.value = out;
      }
    });
  }
  commaField($("#ln-amount"), false);
  commaField($("#ec-amount"), false);

  var METHOD_NAME = { annuity: "원리금균등", equal: "원금균등", bullet: "만기일시" };
  var state = { method: "annuity", page: 0 };

  /* ------------------------------------------------------------ 조건 읽기 */
  function inputs() {
    var P = num($("#ln-amount").value);
    var annual = num($("#ln-rate").value);
    var termRaw = num($("#ln-term").value);
    var unit = $("#ln-unit").value;
    var n = Math.round(unit === "y" ? termRaw * 12 : termRaw);
    var g = Math.round(num($("#ln-grace").value));
    return { P: P, annual: annual, n: n, g: g };
  }

  /* ------------------------------------------------------------ 상환 계산 */
  function build(method, P, annual, n, g) {
    var r = annual / 100 / 12;
    var rows = [];
    var balance = P, i, interest, principal, pay;

    if (method === "bullet") {
      for (i = 1; i <= n; i++) {
        interest = Math.round(balance * r);
        principal = i === n ? Math.round(balance) : 0;
        pay = principal + interest;
        balance -= principal;
        rows.push({ i: i, pay: pay, principal: principal, interest: interest, balance: Math.round(balance), grace: false });
      }
      return rows;
    }

    var amortN = n - g;
    if (amortN < 1) return null;

    for (i = 1; i <= g; i++) {
      interest = Math.round(balance * r);
      rows.push({ i: i, pay: interest, principal: 0, interest: interest, balance: Math.round(balance), grace: true });
    }

    if (method === "annuity") {
      var pmt = r > 0 ? Math.round(P * r / (1 - Math.pow(1 + r, -amortN))) : Math.round(P / amortN);
      for (i = 1; i <= amortN; i++) {
        interest = Math.round(balance * r);
        principal = i === amortN ? Math.round(balance) : Math.max(0, pmt - interest);
        pay = principal + interest;
        balance -= principal;
        rows.push({ i: g + i, pay: pay, principal: principal, interest: interest, balance: Math.round(balance), grace: false });
      }
      return rows;
    }

    // 원금균등
    var per = Math.round(P / amortN);
    for (i = 1; i <= amortN; i++) {
      interest = Math.round(balance * r);
      principal = i === amortN ? Math.round(balance) : per;
      if (principal > balance) principal = Math.round(balance);
      pay = principal + interest;
      balance -= principal;
      rows.push({ i: g + i, pay: pay, principal: principal, interest: interest, balance: Math.round(balance), grace: false });
    }
    return rows;
  }

  function totals(rows) {
    var t = { pay: 0, principal: 0, interest: 0 };
    rows.forEach(function (x) { t.pay += x.pay; t.principal += x.principal; t.interest += x.interest; });
    return t;
  }

  /* ------------------------------------------------------------ 출력 */
  var HEAD = {
    annuity: "월 납입금 · 원리금균등",
    equal: "상환 시작 납입금 · 원금균등",
    bullet: "월 이자 · 만기일시"
  };

  function firstAmort(rows) {
    for (var i = 0; i < rows.length; i++) { if (!rows[i].grace) return rows[i]; }
    return rows[rows.length - 1];
  }

  function renderAll() {
    var c = inputs();
    var bad = c.P <= 0 || c.n < 1 || c.n > 600 || c.g >= c.n || c.annual < 0;
    var builds = {};

    ["annuity", "equal", "bullet"].forEach(function (m) {
      builds[m] = bad ? null : build(m, c.P, c.annual, c.n, c.g);
    });

    renderHeadline(c, builds, bad);
    renderCompare(c, builds, bad);
    renderSchedule(c, builds, bad);
    renderEarly();
  }

  function renderHeadline(c, builds, bad) {
    var rows = builds[state.method];
    var o = $("#ln-pay"), sub = $("#ln-sub"), kv = $("#ln-kv");
    $("#ln-out-k").textContent = HEAD[state.method];

    if (bad || !rows || !rows.length) {
      o.innerHTML = "—<small>원</small>";
      sub.textContent = c.g >= c.n
        ? "거치기간이 총 기간보다 길거나 같습니다. 거치기간을 줄여 주세요."
        : "대출금액과 기간을 확인해 주세요.";
      kv.innerHTML = "";
      return;
    }

    var t = totals(rows);
    var fa = firstAmort(rows);
    var first = rows[0].pay, last = rows[rows.length - 1].pay;
    var head = state.method === "bullet" ? rows[0].interest : fa.pay;

    o.innerHTML = won(head) + "<small>원</small>";
    if (state.method === "equal") {
      sub.innerHTML = "첫 회차 <b>" + won(first) + "원</b> → 마지막 회차 <b>" + won(last) + "원</b> · 매달 원금 " + won(c.P / (c.n - c.g)) + "원씩";
    } else if (state.method === "bullet") {
      sub.innerHTML = "매달 이자 <b>" + won(head) + "원</b> · 만기(" + c.n + "회차)에 원금 <b>" + won(c.P) + "원</b>";
    } else if (c.g > 0) {
      sub.innerHTML = "거치 " + c.g + "개월은 이자 <b>" + won(first) + "원</b>만 · 상환 시작 후 매달 <b>" + won(head) + "원</b>";
    } else {
      sub.innerHTML = "총 " + c.n + "회 · 첫 달부터 마지막 달까지 <b>" + won(first) + "원</b>";
    }

    var ratio = c.P ? t.interest / c.P * 100 : 0;
    kv.innerHTML =
      '<div class="kv__row"><span class="kv__k">대출금액</span><span class="kv__v">' + won(c.P) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">연 이자율 · 기간</span><span class="kv__v">' + pct(c.annual, 2) + " % · " + c.n + "개월</span></div>"
      + '<div class="kv__row"><span class="kv__k">거치기간</span><span class="kv__v">' + c.g + " 개월</span></div>"
      + '<div class="kv__row"><span class="kv__k">총 이자</span><span class="kv__v">' + won(t.interest) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">원금 대비 이자</span><span class="kv__v">' + pct(ratio, 1) + " %</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">총 상환금</span><span class="kv__v">' + won(t.pay) + " 원</span></div>";
  }

  function renderCompare(c, builds, bad) {
    var tb = document.querySelector("#ln-cmp tbody");
    var hint = $("#ln-cmp-hint");
    hint.textContent = c.g > 0
      ? "거치 " + c.g + "개월은 이자만 · 납입금은 상환 시작 후 금액"
      : "왼쪽 조건을 세 방식에 똑같이 넣은 결과";
    if (bad) { tb.innerHTML = '<tr><td colspan="5">조건을 확인해 주세요.</td></tr>'; return; }

    var list = ["annuity", "equal", "bullet"].map(function (m) {
      var rows = builds[m];
      if (!rows) return null;
      var t = totals(rows);
      return { m: m, first: firstAmort(rows).pay, last: rows[rows.length - 1].pay, int: t.interest, pay: t.pay };
    });
    var minInt = Math.min.apply(null, list.filter(Boolean).map(function (x) { return x.int; }));

    tb.innerHTML = list.map(function (x) {
      if (!x) return "";
      var cls = x.m === state.method ? ' class="is-now"' : "";
      var best = x.int === minInt ? ' <span class="row__state--live" style="font-family:var(--sans);font-size:11px;font-weight:600">최소</span>' : "";
      return "<tr" + cls + "><td>" + METHOD_NAME[x.m] + best + "</td>"
        + '<td class="num">' + won(x.first) + "</td>"
        + '<td class="num">' + won(x.last) + "</td>"
        + '<td class="num">' + won(x.int) + "</td>"
        + '<td class="num">' + won(x.pay) + "</td></tr>";
    }).join("");
  }

  function renderSchedule(c, builds, bad) {
    var tb = $("#ln-sched").querySelector("tbody");
    var meta = $("#ln-sched-meta");
    var rows = bad ? null : builds[state.method];
    if (!rows) {
      tb.innerHTML = '<tr><td colspan="5">조건을 확인해 주세요.</td></tr>';
      meta.textContent = "—";
      return;
    }
    var t = totals(rows);
    meta.textContent = METHOD_NAME[state.method] + " · 총 " + rows.length + "회차 · 이자 합계 " + won(t.interest) + "원";

    var from = 0, to = rows.length;
    if (state.page === 0) { from = 0; to = Math.min(24, rows.length); }
    else if (state.page === 1) { from = Math.min(24, rows.length); to = Math.min(48, rows.length); }

    var html = "";
    for (var k = from; k < to; k++) {
      var x = rows[k];
      html += "<tr><td>" + x.i + (x.grace ? ' <span style="font-family:var(--sans);font-size:10.5px;color:var(--muted)">거치</span>' : "") + "</td>"
        + '<td class="num">' + won(x.pay) + "</td>"
        + '<td class="num">' + won(x.principal) + "</td>"
        + '<td class="num">' + won(x.interest) + "</td>"
        + '<td class="num">' + won(x.balance) + "</td></tr>";
    }
    tb.innerHTML = html || '<tr><td colspan="5">해당 구간에 회차가 없습니다.</td></tr>';
  }

  /* ------------------------------------------------------ 중도상환수수료 */
  function renderEarly() {
    var amt = num($("#ec-amount").value);
    var rate = num($("#ec-rate").value);
    var total = Math.round(num($("#ec-total").value));
    var left = Math.round(num($("#ec-left").value));
    var o = $("#ec-out"), sub = $("#ec-sub"), kv = $("#ec-kv");

    if (amt <= 0 || total <= 0) {
      o.innerHTML = "—<small>원</small>";
      sub.textContent = "상환금액과 대출기간을 넣어 주세요.";
      kv.innerHTML = "";
      return;
    }
    if (left < 0) left = 0;
    if (left > total) left = total;

    var ratio = left / total;
    var fee = Math.round(amt * rate / 100 * ratio);
    o.innerHTML = won(fee) + "<small>원</small>";
    sub.innerHTML = left === 0
      ? "남은 기간이 없습니다. 면제기간이 지났다면 수수료는 <b>0원</b>입니다."
      : "상환금액 <b>" + won(amt) + "원</b> × 수수료율 <b>" + pct(rate, 2) + "%</b> × 남은 비율 <b>" + pct(ratio * 100, 1) + "%</b>";

    kv.innerHTML =
      '<div class="kv__row"><span class="kv__k">중도상환금액</span><span class="kv__v">' + won(amt) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">수수료율</span><span class="kv__v">' + pct(rate, 2) + " %</span></div>"
      + '<div class="kv__row"><span class="kv__k">남은 기간 / 전체</span><span class="kv__v">' + left + " / " + total + " 개월</span></div>"
      + '<div class="kv__row"><span class="kv__k">적용 비율</span><span class="kv__v">' + pct(ratio * 100, 1) + " %</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">예상 수수료</span><span class="kv__v">' + won(fee) + " 원</span></div>";
  }

  /* ------------------------------------------------------------ 이벤트 */
  ["ln-amount", "ln-rate", "ln-term", "ln-grace"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderAll);
  });
  $("#ln-unit").addEventListener("change", renderAll);
  ["ec-amount", "ec-rate", "ec-total", "ec-left"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderEarly);
  });

  $("#ln-quick-amt").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#ln-amount").value = (parseInt(b.getAttribute("data-v"), 10)).toLocaleString("ko-KR");
    renderAll();
  });

  $("#ln-quick-term").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    var m = parseInt(b.getAttribute("data-m"), 10);
    if (m % 12 === 0) { $("#ln-unit").value = "y"; $("#ln-term").value = m / 12; }
    else { $("#ln-unit").value = "m"; $("#ln-term").value = m; }
    renderAll();
  });

  $("#ln-seg").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-m]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    state.method = b.getAttribute("data-m");
    renderAll();
  });

  $("#ln-page").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (x) {
      x.classList.toggle("is-on", x === b);
    });
    state.page = parseInt(b.getAttribute("data-page"), 10);
    renderAll();
  });

  renderAll();
})();
