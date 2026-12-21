/* 프리랜서 원천징수(3.3%·2.2%) · 부가세 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0; }
  function fmt(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function commaField(el, allowDot) {
    el.addEventListener("input", function () {
      var raw = this.value.replace(allowDot ? /[^0-9.]/g : /[^0-9]/g, "");
      var parts = raw.split(".");
      var head = parts[0] ? parseInt(parts[0], 10).toLocaleString("ko-KR") : "";
      var out = head + (parts.length > 1 ? "." + parts.slice(1).join("") : "");
      if (out !== this.value) this.value = out;
    });
  }
  ["a33", "avat"].forEach(function (id) { commaField(document.getElementById(id), false); });

  /* tabs */
  var tabs = Array.prototype.slice.call(document.querySelectorAll("#tab-33, #tab-vat"));
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  /* ---------------------------------------------------------- 원천징수 (3.3% / 2.2%) */
  /* 2026년 지급분: 소득세 3.0% + 지방소득세 0.3% = 3.3%
     2027년~ 지급분: 소득세 2.0% + 지방소득세 0.2% = 2.2%
     (2026-12-02 국회 본회의 통과 소득세법 개정안 제129조제1항제3호·부칙 제16조) */
  var RATES = {
    "2026": {
      yearLabel: "2026년 지급분", label: "3.3%",
      incomePct: "3%", localPct: "0.3%", totalPct: "3.3%",
      income: 0.03, keep: 0.967,
      note: "소득세 3.0% + 지방소득세 0.3% = 3.3%. 지방소득세는 소득세의 10%입니다. 2026년 12월 31일까지 지급분 기준입니다."
    },
    "2027": {
      yearLabel: "2027년~ 지급분", label: "2.2%",
      incomePct: "2%", localPct: "0.2%", totalPct: "2.2%",
      income: 0.02, keep: 0.978,
      note: "소득세 2.0% + 지방소득세 0.2% = 2.2%. 지방소득세는 소득세의 10%입니다. 2027년 1월 1일 이후 지급분부터 적용됩니다."
    }
  };
  var s33 = { mode: "gross", year: "2026" };

  function sync33Text() {
    var r = RATES[s33.year];
    var note = $("#note-33");
    if (note) note.textContent = r.note;
    $("#lbl-33-amt").textContent = s33.mode === "gross" ? "금액 (세전)" : "금액 (세후, 통장 입금액)";
    $("#hint-33").textContent = s33.mode === "gross"
      ? r.yearLabel + " 기준입니다. 세전 금액을 넣으면 " + r.label + "를 뺀 실수령액을 계산합니다."
      : "받은 금액을 넣으면 " + r.label + " 떼기 전 계약금액을 역산합니다(÷ " + r.keep + ").";
  }

  function calc33() {
    var r = RATES[s33.year];
    var v = num($("#a33").value);
    var gross, tax, local, net;
    if (s33.mode === "gross") {
      gross = v;
      tax = Math.floor(gross * r.income);
      local = Math.floor(tax * 0.1);
      net = gross - tax - local;
    } else {
      net = v;
      gross = Math.round(net / r.keep);
      tax = Math.floor(gross * r.income);
      local = Math.floor(tax * 0.1);
    }
    var realNet = gross - tax - local;

    $("#out-k-33").textContent = s33.mode === "gross" ? "실수령액" : "계약 금액 (세전)";
    $("#o-33").innerHTML = (s33.mode === "gross" ? fmt(realNet) : fmt(gross)) + "<small>원</small>";
    $("#o-33-sub").innerHTML = s33.mode === "gross"
      ? "세전 <b>" + fmt(gross) + "원</b>에서 원천징수 <b>" + fmt(tax + local) + "원</b>을 뺀 금액"
      : "세후 <b>" + fmt(net) + "원</b> ÷ " + r.keep + "로 역산한 금액 · 실제 입금 " + fmt(realNet) + "원";

    $("#kv-33").innerHTML =
      '<div class="kv__row"><span class="kv__k">계약 금액 (세전)</span><span class="kv__v">' + fmt(gross) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">소득세<small>' + r.incomePct + '</small></span><span class="kv__v is-minus">− ' + fmt(tax) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">지방소득세<small>소득세의 10% (' + r.localPct + ')</small></span><span class="kv__v is-minus">− ' + fmt(local) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">원천징수 합계<small>' + r.totalPct + '</small></span><span class="kv__v is-minus">− ' + fmt(tax + local) + " 원</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">실수령액</span><span class="kv__v">' + fmt(realNet) + " 원</span></div>";

    $("#receipt").textContent = "지급액 " + fmt(gross) + "원 · 소득세 " + fmt(tax) + "원 · 지방소득세 "
      + fmt(local) + "원 · 차인지급액 " + fmt(realNet) + "원 (" + r.yearLabel + " " + r.label + ")";
  }

  /* 지급 연도 전환 탭 */
  var ytabs = Array.prototype.slice.call(document.querySelectorAll("#year-tabs .yeartab"));
  function selectYear(t) {
    s33.year = t.getAttribute("data-year");
    ytabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute("aria-selected", on ? "true" : "false");
      x.setAttribute("tabindex", on ? "0" : "-1");
    });
    sync33Text();
    calc33();
  }
  ytabs.forEach(function (t) {
    t.addEventListener("click", function () { selectYear(t); });
    t.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      var i = ytabs.indexOf(t);
      var next = ytabs[(i + (e.key === "ArrowRight" ? 1 : ytabs.length - 1)) % ytabs.length];
      next.focus();
      selectYear(next);
    });
  });

  $("#seg-33").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-mode]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    s33.mode = b.getAttribute("data-mode");
    sync33Text();
    calc33();
  });
  $("#a33").addEventListener("input", calc33);
  $("#quick-33").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#a33").value = fmt(b.getAttribute("data-v"));
    calc33();
  });
  $("#copy-receipt").addEventListener("click", function () {
    var t = $("#receipt").textContent;
    var btn = this;
    function done() { btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = "복사"; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () {});
    else {
      var ta = document.createElement("textarea"); ta.value = t;
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (err) {}
      ta.remove();
    }
  });

  /* ---------------------------------------------------------- VAT */
  var svat = { mode: "supply" };
  function calcVat() {
    var v = num($("#avat").value);
    var supply, vat, total;
    if (svat.mode === "supply") {
      supply = v; vat = Math.floor(supply * 0.1); total = supply + vat;
    } else if (svat.mode === "total") {
      total = v; supply = Math.round(total / 1.1); vat = total - supply;
    } else {
      vat = v; supply = vat * 10; total = supply + vat;
    }
    var label = svat.mode === "supply" ? "합계금액 (부가세 포함)" : "공급가액";
    var big = svat.mode === "supply" ? total : supply;
    $("#out-k-vat").textContent = label;
    $("#o-vat").innerHTML = fmt(big) + "<small>원</small>";
    $("#o-vat-sub").innerHTML = svat.mode === "total"
      ? "합계 <b>" + fmt(total) + "원</b> ÷ 1.1 = 공급가액 <b>" + fmt(supply) + "원</b>"
      : "공급가액 <b>" + fmt(supply) + "원</b> + 부가세 <b>" + fmt(vat) + "원</b>";

    $("#kv-vat").innerHTML =
      '<div class="kv__row"><span class="kv__k">공급가액</span><span class="kv__v">' + fmt(supply) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">부가세<small>공급가액의 10%</small></span><span class="kv__v">' + fmt(vat) + " 원</span></div>"
      + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">합계금액</span><span class="kv__v">' + fmt(total) + " 원</span></div>";
  }
  $("#seg-vat").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-mode]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    svat.mode = b.getAttribute("data-mode");
    $("#hint-vat").textContent = svat.mode === "supply"
      ? "공급가액에 10%를 더해 합계를 계산합니다."
      : svat.mode === "total"
        ? "부가세가 포함된 합계에서 공급가액과 부가세를 나눕니다."
        : "부가세액만 알 때 공급가액과 합계를 역산합니다.";
    calcVat();
  });
  $("#avat").addEventListener("input", calcVat);
  $("#quick-vat").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#avat").value = fmt(b.getAttribute("data-v"));
    calcVat();
  });

  sync33Text();
  calc33();
  calcVat();
})();
