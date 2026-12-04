/* 해외주식 양도소득세 · 손익통산 · 연말 절세 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ------------------------------------------------------------ 숫자 도구 */
  function digits(v) { return String(v).replace(/[^0-9]/g, ""); }
  function num(v) {
    var s = digits(v);
    var n = parseInt(s, 10);
    return isFinite(n) ? n : 0;
  }
  function snum(v) {
    var t = String(v).replace(/\s/g, "");
    var neg = /^[-−]/.test(t);
    var n = parseInt(digits(t), 10);
    if (!isFinite(n)) n = 0;
    return neg ? -n : n;
  }
  function won(n) {
    var neg = n < 0;
    var s = Math.round(Math.abs(n)).toLocaleString("ko-KR");
    return (neg ? "−" : "") + s;
  }
  function pct(n, d) {
    if (!isFinite(n)) return "—";
    return n.toLocaleString("ko-KR", {
      minimumFractionDigits: d === undefined ? 2 : d,
      maximumFractionDigits: d === undefined ? 2 : d
    });
  }
  function man(n) { return Math.round(n / 10000).toLocaleString("ko-KR") + "만"; }

  function commaField(el) {
    if (!el) return;
    el.addEventListener("input", function () {
      var raw = digits(this.value);
      var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
      if (out !== this.value) this.value = out;
    });
  }
  function signedField(el) {
    if (!el) return;
    el.addEventListener("input", function () {
      var neg = /^[-−]/.test(this.value.trim());
      var raw = digits(this.value);
      var out = (neg ? "−" : "") + (raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "");
      if (out !== this.value) this.value = out;
    });
  }

  /* ------------------------------------------------------------ 상태 */
  /* 2026년 귀속 기준
     기본공제 연 250만 원 (국내·해외 합산 1회)
     해외주식 20% + 지방소득세 2% = 22%
     중소내국법인 해외상장 주식 10% + 1% = 11%                        */
  var DEDUCT = 2500000;
  var state = { mode: "rows", costMode: "included", issuer: "general" };

  /* ------------------------------------------------------------ 세액 계산 */
  function taxOnBase(base, rate) {
    var b = Math.max(0, Math.round(base));
    var incomeTax = Math.floor(b * rate / 10) * 10;          /* 10원 미만 절사 */
    var localTax = Math.floor(incomeTax * 0.1 / 10) * 10;
    return { base: b, incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
  }
  function taxOf(income, rate) {
    var base = Math.max(0, Math.round(income) - DEDUCT);
    return taxOnBase(base, rate);
  }

  /* ------------------------------------------------------------ 종목 행 */
  var rowSeq = 0;
  function spread(el) { commaField(el); el.addEventListener("input", render); }

  function makeRow(name, gain, loss) {
    rowSeq += 1;
    var d = document.createElement("div");
    d.className = "taxrow";
    d.innerHTML =
      '<div class="taxrow__head">' +
        '<input class="ipt taxrow__name" type="text" maxlength="28" placeholder="종목명 (선택)" aria-label="종목명">' +
        '<button type="button" class="taxrow__x" aria-label="이 종목 삭제">삭제</button>' +
      '</div>' +
      '<div class="fld2">' +
        '<label class="fld"><span class="fld__label">실현 이익</span>' +
          '<div class="unit-row"><input class="ipt ipt--num" data-f="gain" type="text" inputmode="numeric" aria-label="실현 이익"><span class="suffix">원</span></div></label>' +
        '<label class="fld"><span class="fld__label">실현 손실</span>' +
          '<div class="unit-row"><input class="ipt ipt--num" data-f="loss" type="text" inputmode="numeric" aria-label="실현 손실"><span class="suffix">원</span></div></label>' +
      '</div>';
    d.querySelector(".taxrow__name").value = name || "";
    var g = d.querySelector('[data-f="gain"]');
    var l = d.querySelector('[data-f="loss"]');
    g.value = gain ? Number(gain).toLocaleString("ko-KR") : "0";
    l.value = loss ? Number(loss).toLocaleString("ko-KR") : "0";
    spread(g); spread(l);

    d.querySelector(".taxrow__x").addEventListener("click", function () {
      if ($$("#rows .taxrow").length <= 1) {
        d.querySelector(".taxrow__name").value = "";
        g.value = "0"; l.value = "0";
        render();
        return;
      }
      d.remove();
      render();
    });
    return d;
  }

  function addRow(name, gain, loss) {
    $("#rows").appendChild(makeRow(name, gain, loss));
  }

  /* ------------------------------------------------------------ 입력 읽기 */
  function readGL() {
    if (state.mode === "simple") {
      return { gain: num($("#s-gain").value), loss: num($("#s-loss").value), count: 0 };
    }
    var g = 0, l = 0, c = 0;
    $$("#rows .taxrow").forEach(function (r) {
      var gg = num(r.querySelector('[data-f="gain"]').value);
      var ll = num(r.querySelector('[data-f="loss"]').value);
      if (gg > 0 || ll > 0) c += 1;
      g += gg; l += ll;
    });
    return { gain: g, loss: l, count: c };
  }

  function readInputs() {
    var gl = readGL();
    var cost = state.costMode === "separate" ? num($("#cost").value) : 0;
    var domestic = snum($("#domestic").value);
    var rate = state.issuer === "sme" ? 0.10 : 0.20;
    var overseas = gl.gain - gl.loss - cost;
    return {
      gain: gl.gain, loss: gl.loss, count: gl.count,
      cost: cost, domestic: domestic, rate: rate,
      overseas: overseas, income: overseas + domestic
    };
  }

  /* ------------------------------------------------------------ 힌트 */
  function renderHints() {
    $("#cost-hint").textContent = state.costMode === "included"
      ? "증권사 실현손익에는 매매 수수료가 이미 빠져 있는 경우가 많습니다. 그대로 두면 필요경비를 따로 빼지 않습니다."
      : "위 손익이 수수료 차감 전 금액일 때만 쓰세요. 이미 차감된 값에 또 넣으면 세금이 실제보다 적게 나옵니다.";
    $("#cost-wrap").hidden = state.costMode !== "separate";

    $("#issuer-hint").textContent = state.issuer === "sme"
      ? "중소내국법인이 발행해 해외 증시에 상장된 주식 10% + 지방소득세 1% = 11%. 발행사가 중소기업이고 장내 매도분이 과세대상일 때만 해당합니다."
      : "해외주식 일반 세율 20% + 지방소득세 2% = 22%. 국적·시장과 상관없이 대부분 이 세율입니다.";
  }

  /* ------------------------------------------------------------ 결과 */
  var lastText = "";

  function render() {
    renderHints();

    var I = readInputs();
    var T = taxOf(I.income, I.rate);
    var ratePct = Math.round(I.rate * 100);        /* 소득세율 20 / 10 */
    var totRatePct = Math.round(I.rate * 110);      /* 지방소득세 포함 22 / 11 */
    var empty = I.gain === 0 && I.loss === 0 && I.domestic === 0 && I.cost === 0;

    /* --- 요약 --- */
    var out = $("#r-total"), sub = $("#r-sub"), kv = $("#r-kv");
    if (empty) {
      out.innerHTML = "—<small>원</small>";
      sub.textContent = "올해 판 종목의 이익과 손실을 넣어 주세요.";
      kv.innerHTML = "";
    } else {
      out.innerHTML = won(T.total) + "<small>원</small>";
      var eff = I.income > 0 ? T.total / I.income * 100 : 0;
      sub.innerHTML = "양도소득금액 <b>" + won(I.income) + "원</b> · 과세표준 <b>" + won(T.base) +
        "원</b> · 실효 부담률 <b>" + pct(eff, 1) + "%</b>";

      var rows = "";
      rows += '<div class="kv__row"><span class="kv__k">실현 이익' +
        (I.count > 0 ? "<small>" + I.count + "종목</small>" : "") +
        '</span><span class="kv__v">' + won(I.gain) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">실현 손실</span><span class="kv__v is-minus">− ' +
        won(I.loss) + " 원</span></div>";
      if (I.cost > 0) {
        rows += '<div class="kv__row"><span class="kv__k">필요경비<small>수수료·제비용</small></span><span class="kv__v is-minus">− ' +
          won(I.cost) + " 원</span></div>";
      }
      rows += '<div class="kv__row"><span class="kv__k">해외주식 양도소득금액</span><span class="kv__v">' +
        won(I.overseas) + " 원</span></div>";
      if (I.domestic !== 0) {
        rows += '<div class="kv__row"><span class="kv__k">국내 과세대상 주식 순손익<small>대주주·비상장</small></span><span class="kv__v' +
          (I.domestic < 0 ? " is-minus" : "") + '">' + (I.domestic < 0 ? "− " : "+ ") + won(Math.abs(I.domestic)) +
          " 원</span></div>";
      }
      rows += '<div class="kv__row kv__row--sum"><span class="kv__k">통산 후 양도소득금액</span><span class="kv__v">' +
        won(I.income) + " 원</span></div>";
      var usedDeduct = Math.min(DEDUCT, Math.max(0, I.income));
      rows += '<div class="kv__row"><span class="kv__k">기본공제<small>국내·해외 합산 연 1회</small></span><span class="kv__v is-minus">− ' +
        won(usedDeduct) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">과세표준</span><span class="kv__v">' + won(T.base) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">소득세 ' + Math.round(I.rate * 100) + "%</span><span class=\"kv__v\">" +
        won(T.incomeTax) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">지방소득세 ' + (totRatePct - ratePct) + "%</span><span class=\"kv__v\">" + won(T.localTax) + " 원</span></div>";
      rows += '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">예상 양도소득세</span><span class="kv__v">' +
        won(T.total) + " 원</span></div>";
      kv.innerHTML = rows;
    }

    /* --- 경고·안내 --- */
    var warn = $("#r-warn");
    var msgs = [];
    if (!empty) {
      if (I.income < 0) {
        msgs.push("통산 후 양도소득금액이 마이너스입니다. 남은 손실 " + won(-I.income) +
          "원은 다음 해로 넘어가지 않으니, 올해 안에 다른 이익과 합칠 수 있는지 확인해 보세요.");
      } else if (I.income <= DEDUCT) {
        msgs.push("기본공제 안이라 낼 세금이 없습니다. 남은 공제 한도 " + won(DEDUCT - I.income) +
          "원은 연말까지 쓰지 않으면 사라집니다.");
      }
      if (I.rate === 0.10 && I.income > DEDUCT) {
        msgs.push("중소내국법인 해외상장 주식 11%로 계산했습니다. 발행사가 중소기업이 아니면 22%가 적용됩니다.");
      }
    }
    if (msgs.length) {
      warn.style.display = "";
      warn.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      warn.style.display = "none";
      warn.innerHTML = "";
    }

    /* --- 연말 시뮬레이션 --- */
    var N = Math.max(0, I.income);
    var evalLoss = num($("#b-loss").value);
    var evalGain = num($("#b-gain").value);
    var need = Math.max(0, N - DEDUCT);

    var aK = $("#caseA-k"), aOut = $("#caseA-out"), aSub = $("#caseA-sub"), aKv = $("#caseA-kv");
    var bK = $("#caseB-k"), bOut = $("#caseB-out"), bSub = $("#caseB-sub"), bKv = $("#caseB-kv");
    aK.textContent = "케이스 A · 세금 줄이기";
    bK.textContent = "케이스 B · 공제 한도 채우기";

    if (need > 0) {
      var useA = Math.min(evalLoss, need);
      var afterTax = taxOf(N - useA, I.rate).total;
      var savingA = T.total - afterTax;
      aOut.innerHTML = won(savingA) + "<small>원</small>";
      if (useA === 0) {
        aSub.innerHTML = "평가손실 종목이 없어 줄일 세금이 없습니다. 이 상태로 두면 <b>" + won(T.total) +
          "원</b>을 그대로 냅니다. 순이익 1원당 22전이 나가는 구조입니다.";
      } else if (useA < evalLoss) {
        aSub.innerHTML = "평가손실 <b>" + won(evalLoss) + "원</b> 중 <b>" + won(useA) +
          "원</b>만 연내에 팔면 양도소득금액이 <b>" + won(N - useA) + "원</b>으로 내려가 세금이 <b>" +
          won(T.total) + "원 → " + won(afterTax) + "원</b>이 됩니다.";
      } else {
        aSub.innerHTML = "평가손실 <b>" + won(evalLoss) + "원</b>을 모두 연내에 팔면 양도소득금액이 <b>" +
          won(N - useA) + "원</b>이 되어 세금이 <b>" + won(T.total) + "원 → " + won(afterTax) +
          "원</b>으로 줄어듭니다. 세금을 0원으로 만들려면 손실이 <b>" + won(need - useA) + "원</b> 더 필요한데, 지금 가진 평가손실은 그것보다 적습니다.";
      }
      var aRows = "";
      aRows += '<div class="kv__row"><span class="kv__k">현재 양도소득금액</span><span class="kv__v">' + won(N) + " 원</span></div>";
      aRows += '<div class="kv__row"><span class="kv__k">세금 0이 되는 손실 실현액<small>양도소득금액 − 250만 원</small></span><span class="kv__v">' +
        won(need) + " 원</span></div>";
      aRows += '<div class="kv__row"><span class="kv__k">지금 팔 수 있는 평가손실</span><span class="kv__v">' + won(evalLoss) + " 원</span></div>";
      aRows += '<div class="kv__row kv__row--sum"><span class="kv__k">권장 실현 손실</span><span class="kv__v">' + won(useA) + " 원</span></div>";
      aRows += '<div class="kv__row"><span class="kv__k">매도 후 예상 세금</span><span class="kv__v">' + won(afterTax) + " 원</span></div>";
      aRows += '<div class="kv__row"><span class="kv__k">줄어드는 세금</span><span class="kv__v">' + won(savingA) + " 원</span></div>";
      if (evalLoss > useA) {
        aRows += '<div class="kv__row"><span class="kv__k">추가로 실현해도 효과 없는 손실<small>이월되지 않고 사라짐</small></span><span class="kv__v is-minus">' +
          won(evalLoss - useA) + " 원</span></div>";
      }
      aKv.innerHTML = aRows;
    } else {
      aOut.innerHTML = won(0) + "<small>원</small>";
      if (empty) {
        aOut.innerHTML = "—<small>원</small>";
        aSub.textContent = "위에 실현 손익을 먼저 넣어 주세요.";
      } else {
        aSub.innerHTML = "통산 후 양도소득금액이 <b>" + won(N) +
          "원</b>이라 250만 원 공제 안입니다. 손실을 더 팔아도 줄일 세금이 없습니다. 이때는 아래 케이스 B를 보세요.";
      }
      aKv.innerHTML = "";
    }

    if (N < DEDUCT) {
      var remain = DEDUCT - N;
      var useB = Math.min(evalGain, remain);
      var savingB = taxOnBase(useB, I.rate).total;
      bOut.innerHTML = won(savingB) + "<small>원</small>";
      if (useB === 0) {
        bSub.innerHTML = "평가이익 종목이 없어 채울 수 있는 한도가 없습니다. 남은 공제 <b>" + won(remain) +
          "원</b>은 올해 쓰지 못합니다.";
      } else if (useB < evalGain) {
        bSub.innerHTML = "평가이익 <b>" + won(evalGain) + "원</b> 중 <b>" + won(useB) +
          "원</b>만 익절하고 같은 수량을 다시 사면, 지금 내는 세금은 <b>0원</b> 그대로면서 미래 양도세가 <b>" +
          won(savingB) + "원</b> 줄어듭니다.";
      } else {
        bSub.innerHTML = "평가이익 <b>" + won(evalGain) + "원</b>을 모두 익절·재매수해도 순이익이 250만 원을 넘지 않습니다. 지금 내는 세금은 <b>0원</b>이고, 미래 양도세가 <b>" +
          won(savingB) + "원</b> 줄어듭니다.";
      }
      var bRows = "";
      bRows += '<div class="kv__row"><span class="kv__k">남은 기본공제 한도</span><span class="kv__v">' + won(remain) + " 원</span></div>";
      bRows += '<div class="kv__row"><span class="kv__k">지금 팔 수 있는 평가이익</span><span class="kv__v">' + won(evalGain) + " 원</span></div>";
      bRows += '<div class="kv__row kv__row--sum"><span class="kv__k">권장 익절 금액</span><span class="kv__v">' + won(useB) + " 원</span></div>";
      bRows += '<div class="kv__row"><span class="kv__k">지금 내는 세금</span><span class="kv__v">' + won(T.total) + " 원</span></div>";
      bRows += '<div class="kv__row"><span class="kv__k">올라가는 취득가</span><span class="kv__v">+ ' + won(useB) + " 원</span></div>";
      bRows += '<div class="kv__row"><span class="kv__k">미래 양도세 절감<small>취득가 상승분 × ' + totRatePct + "%</small></span><span class=\"kv__v\">" +
        won(savingB) + " 원</span></div>";
      bKv.innerHTML = bRows;
    } else {
      bOut.innerHTML = won(0) + "<small>원</small>";
      bSub.innerHTML = "이미 기본공제 250만 원을 다 썼습니다. 남은 한도가 없어 익절해도 미래 세금이 줄지 않고, 오히려 지금 세금이 늘어납니다.";
      bKv.innerHTML = "";
    }

    /* --- 구간별 비교표 --- */
    var bands = [
      { amt: 3000000, label: "300만" },
      { amt: 5000000, label: "500만" },
      { amt: 10000000, label: "1,000만" },
      { amt: 30000000, label: "3,000만" },
      { amt: 50000000, label: "5,000만" }
    ];
    if (I.income > 0) bands.push({ amt: I.income, label: "내 조건", cur: true });
    bands.sort(function (a, b) { return a.amt - b.amt; });

    var tb = $("#band tbody");
    tb.innerHTML = bands.map(function (b) {
      var t = taxOf(b.amt, I.rate);
      var eff = t.total / b.amt * 100;
      return '<tr' + (b.cur ? ' class="is-now"' : "") + '><td>' + b.label +
        (b.cur ? "<small class=\"band-amt\">" + won(b.amt) + "원</small>" : "") +
        '</td><td class="num">' + won(t.base) + '</td><td class="num">' + won(t.incomeTax) +
        '</td><td class="num col-local">' + won(t.localTax) + '</td><td class="num">' + won(t.total) +
        '</td><td class="num col-eff">' + pct(eff, 1) + "%</td></tr>";
    }).join("");
    $("#band-hint").innerHTML = "2026년 귀속 · " + totRatePct + "%(지방소득세 포함) 기준. 순 양도차익에서 250만 원을 뺀 금액에 세율을 적용한 값입니다.";

    /* --- 복사용 텍스트 --- */
    if (!empty) {
      var lines = [];
      lines.push("[해외주식 양도소득세] 2026년 귀속 · " + (I.rate === 0.10 ? "중소내국법인 해외상장 11%" : "개인 22%"));
      lines.push("- 실현 이익 " + won(I.gain) + "원 · 실현 손실 " + won(I.loss) + "원" +
        (I.cost > 0 ? " · 필요경비 " + won(I.cost) + "원" : "") +
        (I.domestic !== 0 ? " · 국내 과세대상 주식 " + won(I.domestic) + "원" : ""));
      lines.push("- 양도소득금액 " + won(I.income) + "원 · 기본공제 " + won(usedDeduct) + "원 · 과세표준 " + won(T.base) + "원");
      lines.push("- 소득세 " + won(T.incomeTax) + "원 + 지방소득세 " + won(T.localTax) + "원 = 세금 " + won(T.total) + "원");
      if (need > 0) {
        lines.push("- 연말 절세: 평가손실 중 " + won(Math.min(evalLoss, need)) + "원 실현 시 세금 " +
          won(T.total) + "원 → " + won(taxOf(N - Math.min(evalLoss, need), I.rate).total) + "원");
      } else {
        lines.push("- 연말 절세: 남은 공제 " + won(DEDUCT - N) + "원, 평가이익 " +
          won(Math.min(evalGain, DEDUCT - N)) + "원 익절·재매수 시 미래 양도세 " +
          won(taxOnBase(Math.min(evalGain, DEDUCT - N), I.rate).total) + "원 절감");
      }
      lines.push("- 신고: 2027년 5월 31일까지 홈택스 확정신고, 지방소득세는 위택스");
      lastText = lines.join("\n");
    } else {
      lastText = "";
    }
  }

  /* ------------------------------------------------------------ 이벤트 */
  function bindSeg(id, key, after) {
    var g = $(id);
    if (!g) return;
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-v]");
      if (!b) return;
      $$("button", g).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      state[key] = b.getAttribute("data-v");
      if (after) after();
      render();
    });
  }
  bindSeg("#cost-mode", "costMode");
  bindSeg("#issuer", "issuer");

  var tabRows = $("#tab-rows"), tabSimple = $("#tab-simple");
  function setMode(m) {
    state.mode = m;
    var isRows = m === "rows";
    tabRows.setAttribute("aria-selected", isRows ? "true" : "false");
    tabSimple.setAttribute("aria-selected", isRows ? "false" : "true");
    $("#pane-rows").hidden = !isRows;
    $("#pane-simple").hidden = isRows;
    $("#tab-rows").tabIndex = isRows ? 0 : -1;
    $("#tab-simple").tabIndex = isRows ? -1 : 0;
    render();
  }
  tabRows.addEventListener("click", function () { setMode("rows"); });
  tabSimple.addEventListener("click", function () { setMode("simple"); });

  ["#s-gain", "#s-loss", "#cost", "#b-loss", "#b-gain"].forEach(function (id) {
    commaField($(id));
    $(id).addEventListener("input", render);
  });
  signedField($("#domestic"));
  $("#domestic").addEventListener("input", render);

  $("#add-row").addEventListener("click", function () {
    addRow("", 0, 0);
    var rows = $$("#rows .taxrow");
    var last = rows[rows.length - 1];
    last.querySelector(".taxrow__name").focus();
    render();
  });

  $("#bl-quick").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    var v = parseInt(b.getAttribute("data-v"), 10) || 0;
    $("#b-loss").value = v ? v.toLocaleString("ko-KR") : "0";
    render();
  });

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }
  $("#copy-btn").addEventListener("click", function () {
    var note = $("#copy-note");
    if (!lastText) { note.textContent = "손익을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      note.textContent = "복사했습니다.";
      setTimeout(function () { note.textContent = ""; }, 2000);
    }).catch(function () {
      note.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* ------------------------------------------------------------ 시작 */
  addRow("테슬라", 18000000, 0);
  addRow("애플", 12000000, 5000000);
  render();
})();
