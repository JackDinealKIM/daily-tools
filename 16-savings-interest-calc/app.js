/* 예금 · 적금 이자 & 복리 계산 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  function num(v) {
    var s = String(v).replace(/[^0-9.]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function pct(n, d) {
    return n.toLocaleString("ko-KR", {
      minimumFractionDigits: d === undefined ? 1 : d,
      maximumFractionDigits: d === undefined ? 1 : d
    });
  }
  function commaField(el) {
    if (!el) return;
    el.addEventListener("input", function () {
      var raw = this.value.replace(/[^0-9]/g, "");
      var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
      if (out !== this.value) this.value = out;
    });
  }
  ["#dp-amount", "#sv-amount", "#gv-target"].forEach(function (id) { commaField($(id)); });

  var state = { mode: "dep", method: "simple", tax: "15.4" };
  var METHOD_NAME = { simple: "단리", compound: "월복리" };
  var TAX_NAME = { "15.4": "일반과세 15.4%", "9.5": "세금우대 9.5%", "0": "비과세 0%" };

  /* ------------------------------------------------------------ 조건 */
  function taxRate() {
    if (state.tax === "custom") {
      var v = num($("#sv-custom").value);
      return Math.min(100, Math.max(0, v));
    }
    return parseFloat(state.tax);
  }
  function taxLabel() {
    if (state.tax === "custom") return "직접입력 " + pct(taxRate(), 2) + "%";
    return TAX_NAME[state.tax];
  }
  function inputs() {
    var amount = num((state.mode === "dep" ? $("#dp-amount") : $("#sv-amount")).value);
    var annual = num($("#sv-rate").value);
    var n = Math.round(num($("#sv-term").value));
    return { amount: amount, annual: annual, n: n, t: taxRate() };
  }
  function valid(c) {
    return c.amount > 0 && c.n >= 1 && c.n <= 600 && c.annual >= 0 && c.annual <= 100 && c.t >= 0 && c.t <= 100;
  }

  /* ------------------------------------------------------------ 계산
     예금 단리   : 원금 × 연이자율 × 개월/12
     예금 월복리 : 원금 × ((1+월이자율)^개월 − 1)
     적금 단리   : 월납입액 × 월이자율 × n(n+1)/2      (매월 초 납입)
     적금 월복리 : 월납입액 × (1+i) × ((1+i)^n − 1)/i − 원금
     세금        : 세전 이자 × 세율 (원 단위 반올림)                       */
  function calc(mode, method, amount, annual, n, t) {
    var r = annual / 100 / 12;
    var principal, gross;
    if (mode === "dep") {
      principal = amount;
      gross = method === "simple"
        ? amount * (annual / 100) * n / 12
        : amount * (Math.pow(1 + r, n) - 1);
    } else {
      principal = amount * n;
      if (method === "simple") {
        gross = amount * r * n * (n + 1) / 2;
      } else {
        gross = r > 0 ? amount * (1 + r) * (Math.pow(1 + r, n) - 1) / r - principal : 0;
      }
    }
    var g = Math.round(gross);
    var tax = Math.round(g * t / 100);
    var p = Math.round(principal);
    return { principal: p, gross: g, tax: tax, net: g - tax, total: p + g - tax };
  }

  /* 목표 역산 — 세후 수령액에서 원금(또는 월 납입액)을 구한다 */
  function reverse(mode, method, target, annual, n, t) {
    var r = annual / 100 / 12;
    var keep = 1 - t / 100;
    if (mode === "dep") {
      var unit = method === "simple" ? (annual / 100) * n / 12 : Math.pow(1 + r, n) - 1;
      return target / (1 + unit * keep);
    }
    var iu = method === "simple"
      ? r * n * (n + 1) / 2
      : (r > 0 ? (1 + r) * (Math.pow(1 + r, n) - 1) / r - n : 0);
    var denom = n + iu * keep;
    return denom > 0 ? target / denom : 0;
  }

  /* ------------------------------------------------------------ 출력 */
  function render() {
    var c = inputs();
    var ok = valid(c);
    var main = ok ? calc(state.mode, state.method, c.amount, c.annual, c.n, c.t) : null;
    var other = ok ? calc(state.mode, state.method === "simple" ? "compound" : "simple", c.amount, c.annual, c.n, c.t) : null;

    var out = $("#sv-out"), sub = $("#sv-sub"), kv = $("#sv-kv");
    $("#sv-out-k").textContent = "세후 만기 수령액 · " + METHOD_NAME[state.method] + " · " + taxLabel();

    if (!ok) {
      out.innerHTML = "—<small>원</small>";
      sub.textContent = c.n < 1 || c.n > 600
        ? "기간은 1~600개월 사이로 넣어 주세요."
        : "금액과 연 이자율을 확인해 주세요.";
      kv.innerHTML = "";
      renderCompare(c, null, null);
      renderTerms(c, null);
      renderGoal();
      return;
    }

    out.innerHTML = won(main.total) + "<small>원</small>";
    sub.innerHTML = state.mode === "dep"
      ? "원금 <b>" + won(main.principal) + "원</b> + 세후 이자 <b>" + won(main.net) + "원</b> · " + c.n + "개월"
      : "월 <b>" + won(c.amount) + "원</b> × " + c.n + "회 = 원금 <b>" + won(main.principal) + "원</b> + 세후 이자 <b>" + won(main.net) + "원</b>";

    kv.innerHTML =
      '<div class="kv__row"><span class="kv__k">원금 합계<small>' + (state.mode === "dep" ? "예치금" : "월 납입액 × " + c.n + "회") + "</small></span><span class=\"kv__v\">" + won(main.principal) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">세전 이자<small>' + METHOD_NAME[state.method] + " · 연 " + pct(c.annual, 2) + "% · " + c.n + "개월</small></span><span class=\"kv__v\">" + won(main.gross) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">이자소득세<small>' + taxLabel() + " · 세전 이자의 " + pct(c.t, 1) + "%</small></span><span class=\"kv__v is-minus\">− " + won(main.tax) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">세후 이자<small>통장에 남는 이자</small></span><span class="kv__v">' + won(main.net) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">원금 대비 세후 이자<small>기간 전체 수익률</small></span><span class="kv__v">' + pct(main.net / main.principal * 100, 2) + " %</span></div>"
      + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">세후 만기 수령액</span><span class="kv__v">' + won(main.total) + " 원</span></div>";

    renderCompare(c, main, other);
    renderTerms(c, main);
    renderGoal();
  }

  function renderCompare(c, main, other) {
    var tb = document.querySelector("#sv-cmp tbody");
    var hint = $("#sv-cmp-hint");
    if (!main) {
      tb.innerHTML = '<tr><td colspan="4">조건을 확인해 주세요.</td></tr>';
      hint.textContent = "같은 원금·금리·기간·세율로 계산한 결과";
      return;
    }
    var simple = state.method === "simple" ? main : other;
    var compound = state.method === "compound" ? main : other;
    var diff = compound.net - simple.net;
    hint.innerHTML = diff > 0
      ? "같은 조건에서 월복리가 세후 이자 <b>+" + won(diff) + "원</b> 더 많습니다."
      : "같은 조건에서 두 방식의 세후 이자가 같습니다.";

    function row(name, x, isNow) {
      return "<tr" + (isNow ? ' class="is-now"' : "") + "><td>" + name
        + (isNow ? ' <span style="font-family:var(--sans);font-size:11px;font-weight:600;color:var(--accent)">선택</span>' : "")
        + '</td><td class="num">' + won(x.gross) + '</td><td class="num">' + won(x.net)
        + '</td><td class="num">' + won(x.total) + "</td></tr>";
    }
    tb.innerHTML =
      row("단리", simple, state.method === "simple")
      + row("월복리", compound, state.method === "compound")
      + '<tr><td style="color:var(--muted)">차이</td><td class="num" style="color:var(--muted)">' + (compound.gross - simple.gross >= 0 ? "+" : "") + won(compound.gross - simple.gross)
      + '</td><td class="num" style="color:var(--muted)">' + (diff >= 0 ? "+" : "") + won(diff)
      + '</td><td class="num" style="color:var(--muted)">' + (compound.total - simple.total >= 0 ? "+" : "") + won(compound.total - simple.total) + "</td></tr>";
  }

  function renderTerms(c, main) {
    var tb = document.querySelector("#sv-terms tbody");
    var hint = $("#sv-terms-hint");
    if (!main) {
      tb.innerHTML = '<tr><td colspan="4">조건을 확인해 주세요.</td></tr>';
      hint.textContent = "같은 금액·금리·방식·세율로 기간만 바꾼 결과";
      return;
    }
    hint.textContent = METHOD_NAME[state.method] + " · " + taxLabel() + " 기준";
    var rows = [6, 12, 24, 36];
    var html = "";
    rows.forEach(function (n) {
      var x = calc(state.mode, state.method, c.amount, c.annual, n, c.t);
      var now = n === c.n;
      html += "<tr" + (now ? ' class="is-now"' : "") + "><td>" + n + "개월"
        + (n % 12 === 0 ? ' <span style="font-family:var(--sans);font-size:11px;color:var(--muted)">' + (n / 12) + "년</span>" : "")
        + '</td><td class="num">' + won(x.principal) + '</td><td class="num">' + won(x.net)
        + '</td><td class="num">' + won(x.total) + "</td></tr>";
    });
    tb.innerHTML = html;
  }

  function renderGoal() {
    var c = inputs();
    var target = num($("#gv-target").value);
    var out = $("#gv-out"), sub = $("#gv-sub"), kv = $("#gv-kv");
    $("#gv-out-k").textContent = state.mode === "dep" ? "필요한 예치금" : "필요한 월 납입액";

    var ok = c.n >= 1 && c.n <= 600 && c.annual >= 0 && c.annual <= 100 && c.t >= 0 && target > 0;
    if (!ok) {
      out.innerHTML = "—<small>원</small>";
      sub.textContent = target <= 0 ? "목표 금액을 넣어 주세요." : "기간과 연 이자율을 확인해 주세요.";
      kv.innerHTML = "";
      return;
    }

    var need = Math.ceil(reverse(state.mode, state.method, target, c.annual, c.n, c.t));
    var check = calc(state.mode, state.method, need, c.annual, c.n, c.t);
    var roundAmt = Math.ceil(need / 10000) * 10000;
    var roundCheck = calc(state.mode, state.method, roundAmt, c.annual, c.n, c.t);
    var unit = Math.round(roundAmt / 10000);

    out.innerHTML = won(need) + "<small>원</small>";
    sub.innerHTML = state.mode === "dep"
      ? "연 <b>" + pct(c.annual, 2) + "%</b> · <b>" + c.n + "개월</b> · " + METHOD_NAME[state.method] + "로 목표 <b>" + won(target) + "원</b>을 받으려면"
      : "월 <b>" + won(need) + "원</b> × " + c.n + "회 · 연 <b>" + pct(c.annual, 2) + "%</b> · " + METHOD_NAME[state.method] + "로 목표 <b>" + won(target) + "원</b>";

    kv.innerHTML =
      '<div class="kv__row"><span class="kv__k">목표 세후 수령액</span><span class="kv__v">' + won(target) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">적용 조건</span><span class="kv__v">' + pct(c.annual, 2) + "% · " + c.n + "개월 · " + METHOD_NAME[state.method] + " · " + taxLabel() + "</span></div>"
      + '<div class="kv__row"><span class="kv__k">그때 원금 합계</span><span class="kv__v">' + won(check.principal) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">원천징수 세금</span><span class="kv__v is-minus">− ' + won(check.tax) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">세후 이자</span><span class="kv__v">' + won(check.net) + " 원</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">실제 수령액<small>원 단위 올림 기준</small></span><span class="kv__v">' + won(check.total) + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">' + (state.mode === "dep" ? unit + "만 원으로 맞추면" : "월 " + unit + "만 원씩 넣으면") + '</span><span class="kv__v">' + won(roundCheck.total) + " 원</span></div>";
  }

  /* ------------------------------------------------------------ 이벤트 */
  function setMode(mode) {
    state.mode = mode;
    $("#tab-dep").setAttribute("aria-selected", mode === "dep" ? "true" : "false");
    $("#tab-ins").setAttribute("aria-selected", mode === "ins" ? "true" : "false");
    $("#pane-dep").hidden = mode !== "dep";
    $("#pane-ins").hidden = mode !== "ins";
    render();
  }
  $("#tab-dep").addEventListener("click", function () { setMode("dep"); });
  $("#tab-ins").addEventListener("click", function () { setMode("ins"); });

  ["#dp-amount", "#sv-amount", "#sv-rate", "#sv-term", "#sv-custom", "#gv-target"].forEach(function (id) {
    $(id).addEventListener("input", render);
  });

  function chipGroup(sel, inputId, asAmount) {
    var g = $(sel);
    if (!g) return;
    g.addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      var v = b.getAttribute("data-v");
      $(inputId).value = asAmount ? parseInt(v, 10).toLocaleString("ko-KR") : v;
      render();
    });
  }
  chipGroup("#dp-quick", "#dp-amount", true);
  chipGroup("#sv-quick", "#sv-amount", true);
  chipGroup("#gv-quick", "#gv-target", true);
  chipGroup("#sv-rate-quick", "#sv-rate", false);
  chipGroup("#sv-term-quick", "#sv-term", false);

  $("#sv-method").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    $$("button", this).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    state.method = b.getAttribute("data-v");
    render();
  });

  $("#sv-tax").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    $$("button", this).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    state.tax = b.getAttribute("data-v");
    $("#sv-custom-wrap").hidden = state.tax !== "custom";
    if (state.tax === "custom" && !num($("#sv-custom").value)) $("#sv-custom").value = "9.5";
    render();
  });

  render();
})();
