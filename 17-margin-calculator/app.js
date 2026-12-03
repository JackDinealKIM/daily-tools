/* 스마트스토어 · 쿠팡 마진율 & 손익분기 판매가 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function num(v) {
    var s = String(v).replace(/[^0-9.]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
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
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function commaField(el) {
    if (!el) return;
    el.addEventListener("input", function () {
      var raw = this.value.replace(/[^0-9]/g, "");
      var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
      if (out !== this.value) this.value = out;
    });
  }
  ["#m-price", "#m-cost", "#m-ship", "#m-shipcost", "#m-ad", "#m-etc", "#cp-orders"].forEach(function (id) {
    commaField($(id));
  });

  /* ------------------------------------------------------------------ 요율
     스마트스토어 Npay 주문관리(VAT 포함, 2025-10-01 결제분부터)
     판매수수료: 공지 2.73% / 0.91%는 VAT 별도 → 정산 시 3% / 1%
     쿠팡 카테고리 판매수수료: VAT 별도 공지 요율                         */
  var state = { tax: "general", grade: "s1", inflow: "shop", vat: true, svc: false, bep: "ss" };
  var GRADE_NAME = { young: "영세", s1: "중소1", s2: "중소2", s3: "중소3", gen: "일반", custom: "직접입력" };
  var GRADE_NOTE = {
    young: "국세청 신고 연 매출 3억 원 이하",
    s1: "3억~5억 원",
    s2: "5억~10억 원",
    s3: "10억~30억 원",
    gen: "30억 원 초과 · 매출 신고가 없는 신규 사업자도 여기서 시작",
    custom: "부가세 포함 요율로 넣으세요"
  };
  var INFLOW_RATE = { shop: 2.73, marketing: 0.91 };
  var INFLOW_NAME = { shop: "쇼핑검색", marketing: "마케팅링크" };

  function gradeRate() {
    if (state.grade === "custom") return clamp(num($("#ss-grade-custom").value), 0, 30);
    var b = $('#ss-grade button[data-v="' + state.grade + '"]');
    return b ? parseFloat(b.getAttribute("data-rate")) : 2.563;
  }
  function cpInfo() {
    var sel = $("#cp-cat");
    var opt = sel.options[sel.selectedIndex];
    var raw = opt.getAttribute("data-rate");
    var r = raw ? parseFloat(raw) : clamp(num($("#cp-rate-custom").value), 0, 40);
    var label = opt.text.split("—")[0].replace(/\s+$/, "");
    return { rate: r, label: label, custom: !raw };
  }
  function svcPerOrder() {
    if (!state.svc) return 0;
    var n = Math.round(num($("#cp-orders").value));
    return n > 0 ? 55000 / n : 0;
  }

  function readInputs() {
    return {
      price: num($("#m-price").value),
      cost: num($("#m-cost").value),
      shipIn: num($("#m-ship").value),
      shipOut: num($("#m-shipcost").value),
      ad: num($("#m-ad").value),
      etc: num($("#m-etc").value),
      general: state.tax === "general"
    };
  }

  function channels() {
    var g = gradeRate();
    var inr = INFLOW_RATE[state.inflow];
    var cp = cpInfo();
    return [
      {
        key: "ss", name: "스마트스토어",
        base: g / 100,                 /* Npay: 부가세 포함 */
        sale: inr / 100 * 1.1,         /* 판매수수료: 부가세 별도 → 포함 */
        svc: 0,
        tag: GRADE_NAME[state.grade] + " · " + INFLOW_NAME[state.inflow]
      },
      {
        key: "cp", name: "쿠팡",
        base: cp.rate / 100 * (state.vat ? 1.1 : 1),
        sale: 0,
        svc: svcPerOrder(),
        tag: cp.label + (state.vat ? " · 부가세 포함" : " · 부가세 별도")
      },
      {
        key: "cu", name: "직접 입력",
        base: clamp(num($("#cu-rate").value), 0, 40) / 100,
        sale: 0, svc: 0,
        tag: "지정 수수료율"
      }
    ];
  }

  /* -------------------------------------------------------------- 계산
     수수료   = (판매가 + 고객배송비) × Npay·카테고리 요율 + 판매가 × 판매수수료
     과세전   = 판매가 + 고객배송비 − 원가 − 수수료 − 택배·포장 − 광고 − 서비스이용료
     부가세   = 과세전 × 10/110  (일반과세자, 매입세액 공제 반영)
     순이익   = 과세전 × 10/11 − 기타  (일반과세자) / 과세전 − 기타 (간이·면세) */
  function calc(ch, S, I) {
    var fee = (S + I.shipIn) * ch.base + S * ch.sale;
    var pre = (S + I.shipIn) - I.cost - fee - I.shipOut - I.ad - ch.svc;
    var vat = I.general ? pre * 10 / 110 : 0;
    var net = I.general ? pre * 10 / 11 - I.etc : pre - I.etc;
    return {
      fee: fee, feeR: Math.round(fee),
      pre: pre,
      vat: vat, vatR: Math.round(vat),
      net: net, netR: Math.round(net),
      margin: S > 0 ? net / S * 100 : 0,
      feePct: S > 0 ? (fee + ch.svc) / S * 100 : 0
    };
  }

  /* 실질 수수료율 a = base + sale, 고객배송비에 붙는 몫 k = 배송비 × base */
  function coeff(ch, I) {
    return { a: ch.base + ch.sale, k: I.shipIn * ch.base };
  }
  function bepPrice(ch, I) {
    var c = coeff(ch, I);
    var consts = I.cost + I.shipOut + I.ad + ch.svc + c.k - I.shipIn;
    var numer = I.general ? consts + I.etc * 11 / 10 : consts + I.etc;
    var den = 1 - c.a;
    return den > 0.000001 ? numer / den : null;
  }
  function targetPrice(ch, I, m) {
    var c = coeff(ch, I);
    var consts = I.cost + I.shipOut + I.ad + ch.svc + c.k - I.shipIn;
    if (I.general) {
      var den = (1 - c.a) * 10 / 11 - m;
      return den > 0.000001 ? (I.etc + consts * 10 / 11) / den : null;
    }
    var den2 = 1 - c.a - m;
    return den2 > 0.000001 ? (I.etc + consts) / den2 : null;
  }

  /* -------------------------------------------------------------- 힌트 */
  function renderHints() {
    var g = gradeRate();
    $("#ss-grade-hint").textContent = GRADE_NAME[state.grade] + " · " + GRADE_NOTE[state.grade] +
      " · " + pct(g, 3) + "% (부가세 포함)";
    $("#ss-grade-wrap").hidden = state.grade !== "custom";

    var inr = INFLOW_RATE[state.inflow];
    $("#ss-inflow-hint").textContent = state.inflow === "shop"
      ? "네이버 쇼핑·가격비교·플러스스토어 노출로 들어온 주문. 공지 " + pct(inr, 2) + "%(부가세 별도) → 정산 " + pct(inr * 1.1, 3) + "%."
      : "판매자센터에서 발급한 마케팅 링크, 네이버 광고, 다나와·에누리 유입. 공지 " + pct(inr, 2) + "% → 정산 " + pct(inr * 1.1, 3) + "%.";

    var I = readInputs();
    var ss = channels()[0], cp = channels()[1];
    var ssT = calc(ss, I.price, I), cpT = calc(cp, I.price, I);
    $("#ss-total-hint").innerHTML = I.price > 0
      ? "실차감 <b>" + pct(ssT.feePct, 2) + "%</b> — Npay " + pct(gradeRate(), 3) + "%(부가세 포함) + 판매수수료 " +
        pct(inr * 1.1, 3) + "%(부가세 포함). " + won(I.price) + "원이면 " + won(ssT.feeR) + "원."
      : "실차감 — Npay " + pct(gradeRate(), 3) + "% + 판매수수료 " + pct(inr * 1.1, 3) + "%.";

    var ci = cpInfo();
    $("#cp-hint").innerHTML = state.vat
      ? ci.label + " " + pct(ci.rate, 1) + "% + 부가세 10% = <b>" + pct(ci.rate * 1.1, 2) + "%</b>. " +
        (I.price > 0 ? won(I.price) + "원이면 " + won(cpT.feeR) + "원." : "")
      : ci.label + " " + pct(ci.rate, 1) + "%(부가세 별도) 그대로 계산합니다. " +
        (I.price > 0 ? won(I.price) + "원이면 " + won(cpT.feeR) + "원." : "");
    $("#cp-rate-wrap").hidden = !ci.custom;

    var n = Math.round(num($("#cp-orders").value));
    $("#cp-svc-hint").textContent = state.svc
      ? (n > 0 ? "55,000원 ÷ " + n.toLocaleString("ko-KR") + "건 = 건당 " + won(55000 / n) + "원을 비용에 넣습니다."
               : "월 판매 건수를 넣으면 건당 비용으로 나눠 넣습니다.")
      : "체크하면 월 55,000원(부가세 포함)을 판매 건수로 나눠 건당 비용으로 넣습니다.";

    $("#m-tax-hint").textContent = I.general
      ? "부가세를 매출·매입 양쪽에서 계산해 납부 예상액을 표시하고, 순이익에 반영합니다."
      : "부가세를 계산하지 않습니다. 간이과세자의 부가세(업종별 부가율)와 면세 매입은 반영되지 않습니다.";
  }

  /* -------------------------------------------------------------- 출력 */
  var lastText = "";

  function render() {
    renderHints();

    var I = readInputs();
    var chs = channels();
    var S = I.price;
    var ok = S > 0 && I.cost >= 0 && I.shipOut >= 0 && I.ad >= 0 && I.etc >= 0;
    var res = chs.map(function (c) { return calc(c, S, I); });
    var ssR = res[0], cpR = res[1], cuR = res[2];

    /* --- 요약 */
    var out = $("#r-out"), sub = $("#r-sub"), kv = $("#r-kv");
    $("#r-out-k").textContent = "스마트스토어 한 건 순이익";

    if (!ok) {
      out.innerHTML = "—<small>원</small>";
      sub.textContent = S <= 0 ? "판매가를 넣어 주세요." : "비용 항목에 음수가 들어가지 않았는지 확인해 주세요.";
      kv.innerHTML = "";
    } else {
      out.innerHTML = won(ssR.netR) + "<small>원</small>";
      sub.innerHTML = "실질 마진율 <b>" + pct(ssR.margin, 1) + "%</b> · 쿠팡 <b>" + won(cpR.netR) +
        "원</b> · 직접 입력 <b>" + won(cuR.netR) + "원</b>";

      var rows = "";
      rows += '<div class="kv__row"><span class="kv__k">판매가' +
        (I.shipIn > 0 ? "<small>+ 고객 부담 배송비 " + won(I.shipIn) + "원</small>" : "") +
        '</span><span class="kv__v">' + won(S + I.shipIn) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">수수료<small>' + chs[0].tag + " · 판매가의 " +
        pct(ssR.feePct, 2) + '%</small></span><span class="kv__v is-minus">− ' + won(ssR.feeR) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">매입 원가</span><span class="kv__v is-minus">− ' + won(I.cost) + " 원</span></div>";
      rows += '<div class="kv__row"><span class="kv__k">택배 · 포장비</span><span class="kv__v is-minus">− ' + won(I.shipOut) + " 원</span></div>";
      if (I.ad > 0) rows += '<div class="kv__row"><span class="kv__k">광고비</span><span class="kv__v is-minus">− ' + won(I.ad) + " 원</span></div>";
      if (I.general) {
        rows += '<div class="kv__row"><span class="kv__k">부가세 납부 예상<small>매출세액 − 매입세액</small></span><span class="kv__v is-minus">− ' +
          won(ssR.vatR) + " 원</span></div>";
      }
      rows += '<div class="kv__row"><span class="kv__k">기타 · 반품 충당비</span><span class="kv__v is-minus">− ' + won(I.etc) + " 원</span></div>";
      rows += '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">한 건 순이익</span><span class="kv__v">' +
        won(ssR.netR) + " 원</span></div>";
      kv.innerHTML = rows;
    }

    /* --- 경고 */
    var warn = $("#r-warn");
    var msgs = [];
    chs.forEach(function (c, i) {
      if (ok && res[i].netR < 0) msgs.push(c.name + "이(가) 적자입니다(한 건 " + won(res[i].netR) + "원).");
    });
    if (ok && !msgs.length) {
      var low = [];
      chs.forEach(function (c, i) { if (res[i].margin < 5) low.push(c.name + " " + pct(res[i].margin, 1) + "%"); });
      if (low.length) msgs.push("마진율이 5% 아래입니다 — " + low.join(", ") + ". 수수료와 배송비를 다시 확인하세요.");
    }
    if (ok && msgs.length) {
      warn.style.display = "";
      warn.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + " 판매가를 올리거나 원가·고객 배송비를 조정해 보세요.</span>";
    } else {
      warn.style.display = "none";
      warn.innerHTML = "";
    }

    /* --- 비교표 */
    var tb = $("#cmp tbody");
    if (!ok) {
      tb.innerHTML = '<tr><td colspan="4">조건을 확인해 주세요.</td></tr>';
      $("#cmp-hint").textContent = "같은 판매가·원가·비용으로 세 채널을 계산한 결과";
    } else {
      function cell(v, cls) { return '<td class="num' + (cls ? " " + cls : "") + '">' + v + "</td>"; }
      var html = "";
      html += "<tr><td>수수료율</td>" + chs.map(function (c, i) {
        return cell(pct(res[i].feePct, 2) + "%");
      }).join("") + "</tr>";
      html += "<tr><td>수수료</td>" + res.map(function (r) { return cell(won(r.feeR)); }).join("") + "</tr>";
      html += "<tr><td>서비스이용료</td>" + chs.map(function (c) {
        return cell(c.svc > 0 ? won(c.svc) : "—");
      }).join("") + "</tr>";
      html += "<tr><td>부가세 납부 예상</td>" + res.map(function (r) {
        return cell(I.general ? won(r.vatR) : "—");
      }).join("") + "</tr>";
      html += '<tr class="is-now"><td>한 건 순이익</td>' + res.map(function (r) { return cell(won(r.netR)); }).join("") + "</tr>";
      html += "<tr><td>실질 마진율</td>" + res.map(function (r) { return cell(pct(r.margin, 1) + "%"); }).join("") + "</tr>";
      tb.innerHTML = html;
      var best = 0;
      res.forEach(function (r, i) { if (r.netR > res[best].netR) best = i; });
      var worst = 0;
      res.forEach(function (r, i) { if (r.netR < res[worst].netR) worst = i; });
      $("#cmp-hint").innerHTML = best === worst
        ? "세 채널의 순이익이 같습니다."
        : "가장 많이 남는 곳은 <b>" + chs[best].name + "</b>입니다. " + chs[worst].name + "보다 건당 <b>" +
          won(res[best].netR - res[worst].netR) + "원</b> 많습니다.";
    }

    /* --- 손익분기 · 목표 마진 */
    var bi = state.bep === "ss" ? 0 : (state.bep === "cp" ? 1 : 2);
    var bch = chs[bi];
    $("#bep-out-k").textContent = "손익분기 판매가 · " + bch.name;
    var bepEl = $("#bep-out"), bepSub = $("#bep-sub"), bepKv = $("#bep-kv");
    var tgtEl = $("#tgt-out"), tgtSub = $("#tgt-sub"), tgtKv = $("#tgt-kv");
    var m = num($("#tgt-rate").value) / 100;
    $("#tgt-out-k").textContent = "목표 마진 " + pct(num($("#tgt-rate").value), 0) + "% 판매가 · " + bch.name;

    if (S <= 0) {
      bepEl.innerHTML = "—<small>원</small>";
      bepSub.textContent = "판매가를 넣어 주세요.";
      bepKv.innerHTML = "";
      tgtEl.innerHTML = "—<small>원</small>";
      tgtSub.textContent = "판매가를 넣어 주세요.";
      tgtKv.innerHTML = "";
    } else {
      var bp = bepPrice(bch, I);
      if (bp === null || !isFinite(bp)) {
        bepEl.innerHTML = "—<small>원</small>";
        bepSub.textContent = "수수료율이 100%에 가까워 계산할 수 없습니다.";
        bepKv.innerHTML = "";
      } else {
        var bpi = Math.ceil(bp);
        var bc = calc(bch, bpi, I);
        if (bc.netR < 0) { bpi += 1; bc = calc(bch, bpi, I); }
        bepEl.innerHTML = won(bpi) + "<small>원</small>";
        var diff = S - bpi;
        bepSub.innerHTML = diff >= 0
          ? "지금 판매가보다 <b>" + won(diff) + "원</b> 낮습니다. 이 아래로 내리면 한 건마다 손해입니다."
          : "지금 판매가가 손익분기보다 <b>" + won(-diff) + "원</b> 낮습니다. 이미 적자입니다.";
        bepKv.innerHTML =
          '<div class="kv__row"><span class="kv__k">수수료<small>판매가의 ' + pct(bc.feePct, 2) + "%</small></span><span class='kv__v is-minus'>− " + won(bc.feeR) + " 원</span></div>"
          + (I.general ? '<div class="kv__row"><span class="kv__k">부가세 납부 예상</span><span class="kv__v">' + won(bc.vatR) + " 원</span></div>" : "")
          + '<div class="kv__row"><span class="kv__k">원가 + 비용<small>택배·포장·광고·기타</small></span><span class="kv__v">' + won(I.cost + I.shipOut + I.ad + I.etc + bch.svc) + " 원</span></div>"
          + '<div class="kv__row kv__row--sum"><span class="kv__k">이 가격의 순이익</span><span class="kv__v">' + won(bc.netR) + " 원</span></div>";
      }

      var tp = (m > 0 && m < 1) ? targetPrice(bch, I, m) : null;
      if (m <= 0) {
        tgtEl.innerHTML = "—<small>원</small>";
        tgtSub.textContent = "목표 마진율을 0보다 크게 넣어 주세요.";
        tgtKv.innerHTML = "";
      } else if (m >= 1) {
        tgtEl.innerHTML = "—<small>원</small>";
        tgtSub.textContent = "목표 마진율은 100%보다 작아야 합니다.";
        tgtKv.innerHTML = "";
      } else if (tp === null || !isFinite(tp)) {
        tgtEl.innerHTML = "—<small>원</small>";
        var cap = I.general ? (1 - bch.base - bch.sale) * 10 / 11 * 100 : (1 - bch.base - bch.sale) * 100;
        tgtSub.textContent = "이 채널에서는 " + pct(cap, 1) + "%가 한계입니다. 수수료와 부가세를 빼고 남는 비율을 넘는 마진은 어떤 가격에서도 나오지 않습니다.";
        tgtKv.innerHTML = "";
      } else {
        var tpi = Math.ceil(tp);
        var tc = calc(bch, tpi, I);
        tgtEl.innerHTML = won(tpi) + "<small>원</small>";
        tgtSub.innerHTML = "순이익 <b>" + won(tc.netR) + "원</b> · 실질 마진율 <b>" + pct(tc.margin, 1) + "%</b>";
        var d2 = tpi - S;
        tgtKv.innerHTML =
          '<div class="kv__row"><span class="kv__k">수수료<small>판매가의 ' + pct(tc.feePct, 2) + "%</small></span><span class='kv__v is-minus'>− " + won(tc.feeR) + " 원</span></div>"
          + (I.general ? '<div class="kv__row"><span class="kv__k">부가세 납부 예상</span><span class="kv__v">' + won(tc.vatR) + " 원</span></div>" : "")
          + '<div class="kv__row"><span class="kv__k">지금 판매가와 차이</span><span class="kv__v">' + (d2 >= 0 ? "+ " : "− ") + won(Math.abs(d2)) + " 원</span></div>"
          + '<div class="kv__row kv__row--sum"><span class="kv__k">한 건 순이익</span><span class="kv__v">' + won(tc.netR) + " 원</span></div>";
      }
    }

    /* --- 할인 시뮬레이션 */
    var dt = $("#disc tbody");
    if (!ok) {
      dt.innerHTML = '<tr><td colspan="5">조건을 확인해 주세요.</td></tr>';
      $("#disc-hint").textContent = "현재 판매가에서 할인했을 때 한 건 순이익";
    } else {
      var rows2 = "";
      [0, 5, 10, 15, 20, 25, 30].forEach(function (d) {
        var p2 = Math.round(S * (1 - d / 100));
        var r2 = chs.map(function (c) { return calc(c, p2, I); });
        rows2 += '<tr' + (d === 0 ? ' class="is-now"' : "") + "><td>" + (d === 0 ? "정가" : d + "% 할인") + '</td><td class="num">' + won(p2) + "</td>" +
          r2.map(function (r) {
            return '<td class="num"' + (r.netR < 0 ? ' style="color:var(--warn)"' : "") + ">" + won(r.netR) + "</td>";
          }).join("") + "</tr>";
      });
      dt.innerHTML = rows2;
      $("#disc-hint").innerHTML = "현재 판매가 " + won(S) + "원에서 할인했을 때 한 건 순이익 (원)";
    }

    /* --- 복사용 텍스트 */
    if (ok) {
      lastText = [
        "[마진 계산] 판매가 " + won(S) + "원 · 원가 " + won(I.cost) + "원 · 택배·포장 " + won(I.shipOut) +
          "원 · 광고 " + won(I.ad) + "원 · 기타 " + won(I.etc) + "원 · " + (I.general ? "일반과세자" : "간이·면세사업자") +
          (I.shipIn > 0 ? " · 고객 배송비 " + won(I.shipIn) + "원" : ""),
        chs.map(function (c, i) {
          return "- " + c.name + "(" + c.tag + ", " + pct(res[i].feePct, 2) + "%): 수수료 " + won(res[i].feeR) +
            "원 · 순이익 " + won(res[i].netR) + "원 · 마진 " + pct(res[i].margin, 1) + "%";
        }).join("\n"),
        I.general ? "- 부가세 납부 예상: 스마트스토어 " + won(ssR.vatR) + "원 · 쿠팡 " + won(cpR.vatR) + "원 · 직접 " + won(cuR.vatR) + "원" : "",
        (function () {
          var b = bepPrice(chs[state.bep === "ss" ? 0 : (state.bep === "cp" ? 1 : 2)], I);
          return b === null || !isFinite(b) ? "" : "- 손익분기 판매가(" + chs[state.bep === "ss" ? 0 : (state.bep === "cp" ? 1 : 2)].name + "): " + won(Math.ceil(b)) + "원";
        })(),
        (function () {
          var t = targetPrice(chs[state.bep === "ss" ? 0 : (state.bep === "cp" ? 1 : 2)], I, m);
          return (m > 0 && m < 1 && t !== null && isFinite(t)) ? "- 목표 마진 " + pct(m * 100, 0) + "% 판매가: " + won(Math.ceil(t)) + "원" : "";
        })()
      ].filter(function (x) { return x; }).join("\n");
    } else {
      lastText = "";
    }
  }

  /* -------------------------------------------------------------- 이벤트 */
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
  bindSeg("#m-taxmode", "tax");
  bindSeg("#ss-grade", "grade");
  bindSeg("#ss-inflow", "inflow");
  bindSeg("#bep-ch", "bep");

  ["#m-price", "#m-cost", "#m-ship", "#m-shipcost", "#m-ad", "#m-etc"].forEach(function (id) {
    $(id).addEventListener("input", render);
  });
  ["#ss-grade-custom", "#cp-rate-custom", "#cu-rate", "#tgt-rate", "#cp-orders"].forEach(function (id) {
    $(id).addEventListener("input", render);
  });
  $("#cp-cat").addEventListener("change", render);
  $("#cp-vat").addEventListener("change", function () { state.vat = this.checked; render(); });
  $("#cp-svc").addEventListener("change", function () { state.svc = this.checked; render(); });

  var pq = $("#m-price-quick");
  pq.addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#m-price").value = parseInt(b.getAttribute("data-v"), 10).toLocaleString("ko-KR");
    render();
  });
  var tq = $("#tgt-quick");
  tq.addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#tgt-rate").value = b.getAttribute("data-v");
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
    if (!lastText) { note.textContent = "판매가를 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      note.textContent = "복사했습니다.";
      setTimeout(function () { note.textContent = ""; }, 2000);
    }).catch(function () {
      note.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  render();
})();
