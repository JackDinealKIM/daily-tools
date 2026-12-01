/* 전월세 전환율 · 중개수수료 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0; }
  function fnum(v) { return parseFloat(String(v).replace(/[^0-9.]/g, "")) || 0; }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function man(n) {
    if (n >= 100000000) return (n / 100000000).toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + "억원";
    return won(n / 10000) + "만원";
  }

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

  /* ------------------------------------------------------- 전월세 전환 */
  var dir = "to-month";

  function legalCap() {
    var b = fnum($("#cv-base").value);
    return Math.min(10, Math.round((b + 2) * 100) / 100);
  }
  function syncCap() {
    var cap = legalCap();
    $("#cv-rate").value = String(cap);
    $("#cv-hint").textContent = "법정 상한은 연 10%와 기준금리+2%p 중 낮은 값입니다. 지금은 "
      + cap + "%(기준금리 " + fnum($("#cv-base").value) + "% + 2%p)입니다.";
    return cap;
  }
  function calcConv() {
    var dep = num($("#cv-dep").value);
    var rate = fnum($("#cv-rate").value) / 100;
    var box = $("#kv-cv");
    if (!dep || !rate) {
      $("#o-cv").innerHTML = "—<small>원</small>";
      box.innerHTML = "";
      return;
    }
    if (dir === "to-month") {
      var keep = num($("#cv-keep").value);
      var reduced = Math.max(0, dep - keep);
      var monthly = reduced * rate / 12;
      $("#o-cv-k").textContent = "월세 상한";
      $("#o-cv").innerHTML = won(monthly) + "<small>원</small>";
      $("#o-cv-sub").innerHTML = "보증금 <b>" + man(reduced) + "</b>을 월세로 전환 · 연 " + won(reduced * rate) + "원";
      box.innerHTML =
        '<div class="kv__row"><span class="kv__k">현재 보증금</span><span class="kv__v">' + won(dep) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">남길 보증금</span><span class="kv__v">' + won(keep) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">전환되는 보증금</span><span class="kv__v">' + won(reduced) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">적용 전환율<small>연</small></span><span class="kv__v">' + (rate * 100).toFixed(2) + " %</span></div>"
        + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">월세 상한</span><span class="kv__v">' + won(monthly) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">보증금 1억당 월세</span><span class="kv__v">' + won(100000000 * rate / 12) + " 원</span></div>";
      $("#cv-note").textContent = "보증금 1억을 월세로 바꾸면 월 " + won(100000000 * rate / 12)
        + "원이 상한입니다. 이보다 높게 부르면 초과분은 효력이 없습니다.";
    } else {
      var pay = num($("#cv-pay").value);
      var cut = num($("#cv-cut").value);
      var inc = rate > 0 ? cut * 12 / rate : 0;
      var newDep = dep + inc;
      $("#o-cv-k").textContent = "늘릴 보증금";
      $("#o-cv").innerHTML = won(inc) + "<small>원</small>";
      $("#o-cv-sub").innerHTML = "월세 <b>" + won(cut) + "원</b>을 줄이는 대신 · 새 보증금 <b>" + man(newDep) + "</b>";
      box.innerHTML =
        '<div class="kv__row"><span class="kv__k">현재 보증금</span><span class="kv__v">' + won(dep) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">현재 월세</span><span class="kv__v">' + won(pay) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">줄일 월세</span><span class="kv__v">' + won(cut) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">적용 전환율<small>연</small></span><span class="kv__v">' + (rate * 100).toFixed(2) + " %</span></div>"
        + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">늘릴 보증금</span><span class="kv__v">' + won(inc) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">새 보증금 / 남는 월세</span><span class="kv__v">' + man(newDep) + " / " + won(pay - cut) + "원</span></div>";
      $("#cv-note").textContent = "월세를 보증금으로 돌리는 방향에는 법정 상한이 적용되지 않습니다. 위 금액은 협의 기준선입니다.";
    }
  }
  $("#seg-dir").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-dir]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    dir = b.getAttribute("data-dir");
    $("#cv-month-side").hidden = dir !== "to-month";
    $("#cv-dep-side").hidden = dir !== "to-deposit";
    calcConv();
  });
  $("#cv-base").addEventListener("input", function () { syncCap(); calcConv(); });
  ["cv-dep", "cv-keep", "cv-rate", "cv-pay", "cv-cut"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", calcConv);
  });

  /* ------------------------------------------------------- 중개수수료 */
  var SALE = [
    [50000000, 0.006, 250000], [200000000, 0.005, 800000], [900000000, 0.004, null],
    [1200000000, 0.005, null], [1500000000, 0.006, null], [Infinity, 0.007, null]
  ];
  var RENT = [
    [50000000, 0.005, 200000], [100000000, 0.004, 300000], [600000000, 0.003, null],
    [1200000000, 0.004, null], [1500000000, 0.005, null], [Infinity, 0.006, null]
  ];
  var ROWS = [
    ["5천만원 미만", "0.6% · 한도 25만", "0.5% · 한도 20만"],
    ["5천만 ~ 1억", "0.5% · 한도 80만", "0.4% · 한도 30만"],
    ["1억 ~ 2억", "0.5% · 한도 80만", "0.3%"],
    ["2억 ~ 6억", "0.4%", "0.3%"],
    ["6억 ~ 9억", "0.4%", "0.4%"],
    ["9억 ~ 12억", "0.5%", "0.4%"],
    ["12억 ~ 15억", "0.6%", "0.5%"],
    ["15억 이상", "0.7%", "0.6%"]
  ];
  function rowIndex(amount) {
    if (amount < 50000000) return 0;
    if (amount < 100000000) return 1;
    if (amount < 200000000) return 2;
    if (amount < 600000000) return 3;
    if (amount < 900000000) return 4;
    if (amount < 1200000000) return 5;
    if (amount < 1500000000) return 6;
    return 7;
  }
  function bracket(list, amount) {
    for (var i = 0; i < list.length; i++) if (amount < list[i][0]) return list[i];
    return list[list.length - 1];
  }
  var deal = "sale";

  function renderFeeTable(idx) {
    $("#fe-table").querySelector("tbody").innerHTML = ROWS.map(function (r, i) {
      return '<tr' + (i === idx ? ' class="is-now"' : "") + "><td>" + r[0] + "</td><td class=\"num\">" + r[1] + "</td><td class=\"num\">" + r[2] + "</td></tr>";
    }).join("");
  }

  function calcFee() {
    var amount, label;
    if (deal === "monthly") {
      var dep = num($("#fe-dep").value), rent = num($("#fe-rent").value);
      amount = dep + rent * 100;
      if (amount < 50000000) amount = dep + rent * 70;
      label = "환산 거래금액";
    } else {
      amount = num($("#fe-price").value);
      label = deal === "sale" ? "매매가" : "전세보증금";
    }
    if (!amount) {
      $("#o-fe").innerHTML = "—<small>원</small>";
      $("#kv-fe").innerHTML = "";
      renderFeeTable(-1);
      return;
    }
    var b = bracket(deal === "sale" ? SALE : RENT, amount);
    var rate = b[1], cap = b[2];
    var fee = amount * rate;
    if (cap && fee > cap) fee = cap;
    fee = Math.floor(fee);
    var vat = Math.floor(fee * 0.1);
    var idx = rowIndex(amount);

    $("#o-fe").innerHTML = won(fee) + "<small>원</small>";
    $("#o-fe-sub").innerHTML = label + " <b>" + man(amount) + "</b> × " + (rate * 100).toFixed(1)
      + "%" + (cap ? " (한도 " + won(cap) + "원 적용)" : "") ;
    $("#kv-fe").innerHTML =
      '<div class="kv__row"><span class="kv__k">' + label + "</span><span class=\"kv__v\">" + won(amount) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">구간</span><span class="kv__v">' + ROWS[idx][0] + "</span></div>"
      + '<div class="kv__row"><span class="kv__k">상한요율</span><span class="kv__v">' + (rate * 100).toFixed(1) + " %</span></div>"
      + '<div class="kv__row"><span class="kv__k">한도액</span><span class="kv__v">' + (cap ? won(cap) + " 원" : "없음") + "</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">중개보수 상한<small>한쪽 당사자 기준</small></span><span class="kv__v">' + won(fee) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">부가세 별도</span><span class="kv__v">' + won(vat) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">부가세 포함</span><span class="kv__v">' + won(fee + vat) + " 원</span></div>";
    renderFeeTable(idx);
  }

  $("#seg-deal").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-deal]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    deal = b.getAttribute("data-deal");
    $("#fe-monthly").hidden = deal !== "monthly";
    $("#lbl-price").textContent = deal === "sale" ? "매매가" : deal === "jeonse" ? "전세보증금" : "보증금 (월세는 아래)";
    $("#fe-price").closest(".fld").style.display = deal === "monthly" ? "none" : "";
    calcFee();
  });
  ["fe-price", "fe-dep", "fe-rent"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", calcFee);
  });
  $("#fe-quick").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#fe-price").value = won(b.getAttribute("data-v"));
    calcFee();
  });

  syncCap();
  calcConv();
  calcFee();
})();
