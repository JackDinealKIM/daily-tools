/* 2026년 귀속 월세액 세액공제 계산기
   근거: 조세특례제한법 제95조의2(월세액에 대한 세액공제), 같은 법 시행령 제95조
         2026년 개정 — 세대주 배우자의 별도 공제(부부 합산 1,000만 원 한도),
         기본공제대상 자녀 3명 이상 가구의 주택 면적 요건 100㎡
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var CAP = 10000000;              /* 공제 대상 월세액 한도 — 부부 합산 연 1,000만 원 */
  var GROSS_LIMIT = 80000000;      /* 총급여 8,000만 원 이하 */
  var COMP_LIMIT = 70000000;       /* 종합소득금액 7,000만 원 이하 */
  var GROSS_HIGH = 55000000;       /* 5,500만 원 이하 → 17% */
  var COMP_HIGH = 45000000;        /* 종합소득 4,500만 원 이하 → 17% */
  var R_LOW = 0.17;
  var R_HIGH = 0.15;
  var LOCAL = 0.10;                /* 지방소득세 = 소득세액의 10% */
  var H_PRICE = 400000000;         /* 기준시가 4억 원 이하 */
  var MAN = 10000;

  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 1000000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / MAN), rest = abs % MAN;
    return out + man.toLocaleString("ko-KR") + "만" + (rest ? " " + rest.toLocaleString("ko-KR") : "") + " 원";
  }
  function manWon(n) { return Math.round(n / MAN).toLocaleString("ko-KR") + "만 원"; }

  var RTC = {};

  /* 공제율: 총급여 5,500만 원 이하이면서 종합소득금액 4,500만 원 이하일 때만 17% */
  RTC.rate = function (gross, comp) {
    return (gross <= GROSS_HIGH && (comp || 0) <= COMP_HIGH) ? R_LOW : R_HIGH;
  };

  /* 주택 면적 요건: 기본 85㎡(읍·면 비도시 100㎡), 자녀 3명 이상은 100㎡ */
  RTC.areaLimit = function (region, multi3) {
    if (multi3) return 100;
    return region === "rural" ? 100 : 85;
  };

  RTC.calc = function (o) {
    o = o || {};
    var gross = Math.max(0, o.gross || 0);
    var comp = Math.max(0, o.comp || 0);
    var rentA = Math.max(0, o.rentAnnual || 0);
    var area = Math.max(0, o.area || 0);
    var price = Math.max(0, o.price || 0);
    var areaLim = RTC.areaLimit(o.region, o.multi3);
    var houseOk = (price > 0 && price <= H_PRICE) || (area > 0 && area <= areaLim);
    var head = o.head === "member" || o.head === "memberno" ? o.head : "main";

    var items = [];
    var push = function (code, label, ok, detail) {
      items.push({ code: code, label: label, ok: !!ok, detail: detail || "" });
    };

    push("income", "총급여 8,000만 원 이하", gross > 0 && gross <= GROSS_LIMIT,
      gross > 0 ? "총급여 " + manWon(gross) : "총급여를 넣어 주세요");
    push("comp", "종합소득금액 7,000만 원 이하", comp <= COMP_LIMIT,
      comp > 0 ? "근로소득에 합산하는 종합소득 " + manWon(comp) : "근로소득만 있어 해당 없음");
    push("nohouse", "12월 31일 기준 무주택 세대", !!o.noHouse,
      o.noHouse ? "본인·배우자·동거 직계존비속 모두 무주택" : "주택을 가진 세대는 공제 대상이 아닙니다");
    push("head", "세대주 또는 공제받지 않은 세대원", head !== "memberno",
      head === "main" ? "무주택 세대의 세대주"
        : head === "member" ? "세대원 · 세대주가 주택 관련 공제를 받지 않음"
          : "세대주가 주택 관련 공제를 이미 받고 있습니다");
    push("moved", "전입신고 — 등본 주소 = 계약서 주소", !!o.moved,
      o.moved ? "주민등록표등본과 임대차계약서 주소가 같음" : "전입신고를 하지 않은 임차 주택은 공제 불가");
    push("cname", "계약 명의 — 본인 또는 기본공제대상자", !!o.contract,
      o.contract ? "본인·배우자·자녀 등 명의로 체결" : "타인 명의 계약은 공제 불가");
    push("house", "주택 면적 " + areaLim + "㎡ 이하 또는 기준시가 4억 원 이하", houseOk,
      area > 0 ? "전용 " + area + "㎡" + (price > 0 ? " · 기준시가 " + manWon(price) : "")
        : "면적을 넣어 주세요");

    var ok = items.every(function (x) { return x.ok; });

    var base = Math.min(rentA, CAP);
    var rate = RTC.rate(gross, comp);
    var credit = ok ? Math.floor(base * rate) : 0;

    /* 배우자 별도 공제 (2026년 개정) */
    var sp = { on: !!o.spouse, ok: false, rentA: 0, base: 0, rate: R_HIGH, credit: 0, items: [] };
    if (o.spouse) {
      var spGross = Math.max(0, o.spGross || 0);
      var spRentA = Math.max(0, o.spRentA || 0);
      var spItems = [];
      spItems.push({ code: "spdist", label: "배우자 — 세대주와 다른 시·군·구 거주", ok: !!o.spDist,
        detail: o.spDist ? "주소지를 달리해 따로 거주" : "같은 시·군·구에 살면 배우자 별도 공제 불가" });
      spItems.push({ code: "spnohouse", label: "배우자 — 동거 직계존·비속 포함 무주택", ok: !!o.spNoHouse,
        detail: o.spNoHouse ? "배우자 쪽 세대도 무주택" : "배우자 세대에 주택을 가진 사람이 있습니다" });
      spItems.push({ code: "spincome", label: "배우자 총급여 8,000만 원 이하", ok: spGross > 0 && spGross <= GROSS_LIMIT,
        detail: spGross > 0 ? "배우자 총급여 " + manWon(spGross) : "배우자 총급여를 넣어 주세요" });
      sp.items = spItems;
      sp.rentA = spRentA;
      sp.rate = RTC.rate(spGross, 0);
      sp.ok = ok && spItems.every(function (x) { return x.ok; });
      var remain = Math.max(0, CAP - base);
      sp.base = Math.min(spRentA, remain);
      sp.credit = sp.ok ? Math.floor(sp.base * sp.rate) : 0;
    }

    var total = credit + sp.credit;
    var localTax = Math.floor(total * LOCAL);
    var saving = total + localTax;

    return {
      ok: ok, items: items, gross: gross, comp: comp, rentA: rentA,
      area: area, price: price, areaLim: areaLim, houseOk: houseOk, head: head,
      cap: CAP, base: base, rate: rate, credit: credit,
      spouse: sp, total: total, localTax: localTax, saving: saving,
      monthly: saving / 12, remaining: Math.max(0, CAP - base - sp.base),
      cappedOut: rentA > CAP
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = RTC;
  if (typeof document === "undefined") return;
  window.RTC = RTC;

  /* =================================================================== DOM */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function commaField(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }
  function pct(v) { return (v * 100).toFixed(0) + "%"; }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  var state = { mode: "month" };
  var lastText = "";

  function segState(id, value) {
    $$("#" + id + " button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v")) === String(value) ? "true" : "false");
    });
  }

  function monthsOf(el) {
    var m = num(el.value);
    if (!m) m = 12;
    return Math.min(12, Math.max(1, m));
  }

  function read() {
    var monthly = num($("#rent").value);
    var months = monthsOf($("#months"));
    var rentAnnual = state.mode === "year" ? num($("#renty").value) : monthly * months;
    var spMonthly = num($("#sprent").value);
    var spMonths = monthsOf($("#spmonths"));
    return RTC.calc({
      gross: num($("#salary").value) * MAN,
      comp: num($("#comp").value) * MAN,
      rentAnnual: rentAnnual,
      months: months,
      noHouse: $("#nohouse").checked,
      head: $("#head").value,
      moved: $("#moved").checked,
      contract: $("#cname").checked,
      area: num($("#area").value),
      region: $("#region").value,
      multi3: $("#multi3").checked,
      price: num($("#price").value) * MAN,
      spouse: $("#spouse").checked,
      spGross: num($("#spsalary").value) * MAN,
      spRentA: spMonthly * spMonths,
      spDist: $("#spdist").checked,
      spNoHouse: $("#spnohouse").checked
    });
  }

  var HEAD_LABEL = {
    main: "무주택 세대주",
    member: "세대원",
    memberno: "세대원(공제 불가)"
  };

  /* --------------------------------------------------------------- 렌더 */
  function render() {
    var res = read();
    var rentTxt = wonKo(res.rentA);
    var total = res.total;

    /* 큰 숫자 */
    $("#rbig").innerHTML = won(total) + "<small>원</small>";
    var sub = res.ok
      ? "월세 " + rentTxt + " × " + pct(res.rate) + " · " + HEAD_LABEL[res.head]
      : "요건 미충족 — 세액공제 0원";
    if (res.spouse.on && res.spouse.credit > 0) {
      sub += " · 본인 " + won(res.credit) + "원 + 배우자 " + won(res.spouse.credit) + "원";
    }
    $("#rsub").innerHTML = sub;

    /* 경고 */
    var msgs = [];
    if (res.gross > GROSS_LIMIT) msgs.push("총급여가 8,000만 원을 넘어 공제 대상이 아닙니다. 아래 '세액공제 vs 현금영수증' 비교에서 대안을 확인하세요.");
    if (res.comp > COMP_LIMIT) msgs.push("종합소득금액이 7,000만 원을 넘어 공제 대상에서 빠집니다.");
    if (!res.items[2].ok) msgs.push("12월 31일 기준으로 주택을 가진 세대는 공제받을 수 없습니다. 연중에 주택을 샀다면 그 해 전체가 대상이 아닙니다.");
    if (!res.items[3].ok) msgs.push("세대주가 월세·주택임차차입금·장기주택저당·청약저축 공제를 받고 있으면 세대원은 공제받을 수 없습니다.");
    if (!res.items[4].ok) msgs.push("전입신고를 하지 않았거나 등본 주소가 계약서와 다르면 공제받을 수 없습니다.");
    if (!res.items[5].ok) msgs.push("계약이 본인 또는 기본공제대상자 명의가 아니면 공제받을 수 없습니다.");
    if (!res.items[6].ok) {
      msgs.push("전용 " + res.area + "㎡는 " + res.areaLim + "㎡ 요건을 넘습니다. 기준시가 4억 원 이하면 면적과 상관없이 대상이니 기준시가를 넣어 확인하세요. 다자녀 3명 이상이면 100㎡까지 인정됩니다.");
    }
    if (res.cappedOut) msgs.push("연간 월세가 1,000만 원을 넘어 초과분 " + wonKo(res.rentA - CAP) + "은 공제 대상이 아닙니다.");
    if (res.spouse.on && !res.spouse.ok) msgs.push("배우자 공제 요건을 확인하세요. 배우자 별도 공제는 세대주와 다른 시·군·구에 살고, 배우자 쪽 세대도 무주택이며, 총급여 8,000만 원 이하일 때만 됩니다.");
    if (res.spouse.on && res.spouse.ok && res.spouse.base === 0) msgs.push("부부 합산 1,000만 원 한도를 본인 월세로 이미 채워 배우자 몫이 없습니다.");
    var w = $("#rwarn");
    if (msgs.length) { w.style.display = ""; w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>"; }
    else { w.style.display = "none"; w.innerHTML = ""; }

    /* 요약 */
    var kv = "";
    function row(k, s, v, cls) {
      return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
        (s ? "<small>" + s + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
    }
    kv += row("1년에 낸 월세", state.mode === "year" ? "연간 총액" : $("#months").value.replace(/[^0-9]/g, "") + "개월 × 월세", won(res.rentA) + " 원");
    kv += row("공제 대상 월세", "1,000만 원 한도" + (res.cappedOut ? " · 초과분 제외" : ""), won(res.base) + " 원");
    kv += row("적용 공제율", "총급여 " + manWon(res.gross) + (res.rate === R_LOW ? " · 5,500만 원 이하" : " · 5,500만 원 초과"), pct(res.rate));
    kv += row("세액공제액", "공제 대상 월세 × 공제율", won(res.credit) + " 원", "kv__row--sum");
    if (res.spouse.on) {
      kv += row("배우자 공제 대상 월세", "부부 합산 1,000만 원 한도 안", won(res.spouse.base) + " 원");
      kv += row("배우자 세액공제", "배우자 총급여 기준 " + pct(res.spouse.rate), won(res.spouse.credit) + " 원");
    }
    kv += row("지방소득세 포함 절감", "세액공제 × 1.1", won(res.saving) + " 원", "kv__row--sum");
    kv += row("월 평균 절감", "지방소득세 포함 ÷ 12", won(res.monthly) + " 원");
    kv += row("남은 한도", "부부 합산 1,000만 원 기준", won(res.remaining) + " 원");
    $("#rkv").innerHTML = kv;

    /* 요건 진단 */
    var all = res.items.concat(res.spouse.on ? res.spouse.items : []);
    var dg = "";
    all.forEach(function (it, i) {
      dg += '<li class="diag__row' + (it.ok ? " is-pass" : " is-fail") + '">' +
        '<span class="diag__no">' + pad2(i + 1) + "</span>" +
        '<span class="diag__k">' + it.label + (it.detail ? '<span class="diag__d">' + it.detail + "</span>" : "") + "</span>" +
        '<span class="diag__v">' + (it.ok ? "충족" : "미충족") + "</span></li>";
    });
    $("#diag").innerHTML = dg;
    var fails = all.filter(function (x) { return !x.ok; }).length;
    $("#diag-sum").innerHTML = fails === 0
      ? "요건 <b>" + all.length + "개</b>를 모두 충족합니다. 공제 대상 월세 " + wonKo(res.base + res.spouse.base) + "에 " + pct(res.rate) + "를 적용합니다."
      : "요건 <b>" + fails + "개</b>가 미충족입니다. 이 상태로는 세액공제가 0원입니다.";

    /* 대안 비교 */
    renderAlt(res);

    /* 복사 */
    var L = [];
    L.push("[2026 월세 세액공제] 총급여 " + manWon(res.gross) + " · 월세 " + wonKo(res.rentA) + (state.mode === "month" ? " (" + $("#months").value.replace(/[^0-9]/g, "") + "개월)" : ""));
    L.push("- 공제 대상 월세 " + won(res.base) + "원 (한도 1,000만 원)");
    L.push("- 공제율 " + pct(res.rate) + " → 세액공제 " + won(res.credit) + "원");
    if (res.spouse.on) L.push("- 배우자 별도 공제 " + won(res.spouse.credit) + "원 (대상 월세 " + won(res.spouse.base) + "원)");
    L.push("- 지방소득세 포함 " + won(res.saving) + "원 · 월 평균 " + won(res.monthly) + "원");
    L.push("- 요건 " + (res.ok ? "충족" : "미충족") + " · 무주택 " + ($("#nohouse").checked ? "O" : "X") +
      " · 전입 " + ($("#moved").checked ? "O" : "X") + " · 계약명의 " + ($("#cname").checked ? "O" : "X"));
    lastText = L.join("\n");
  }

  function renderAlt(res) {
    var mr = parseFloat($("#mrate").value) || 16.5;
    var ded = Math.round(res.rentA * 0.3);
    var altSave = Math.floor(ded * mr / 100);
    var mine = res.saving;

    var body = "";
    body += '<tr class="' + (res.ok ? "is-now" : "") + '"><td>월세 세액공제<span class="td-sub">' +
      (res.ok ? "요건 충족 · " + pct(res.rate) : "요건 미충족 · 0원") + '</span></td>' +
      '<td>공제 대상 월세 ' + won(res.base) + "원 × " + pct(res.rate) + "</td>" +
      '<td class="num">' + won(mine) + " 원</td></tr>";
    body += '<tr><td>월세 현금영수증 소득공제<span class="td-sub">신용카드 등 소득공제 30%</span></td>' +
      '<td>월세 ' + won(res.rentA) + "원 × 30% = " + won(ded) + "원 소득공제 × " + mr.toFixed(1) + "%</td>" +
      '<td class="num">' + won(altSave) + " 원</td></tr>";
    $("#alt-body").innerHTML = body;

    var v;
    if (res.ok) {
      var diff = mine - altSave;
      v = diff > 0
        ? "내 조건에서는 <b>세액공제</b>가 " + wonKo(diff) + " 더 유리합니다. 세액공제를 고르면 그 월세액은 신용카드 소득공제에서 빠지므로 두 가지를 함께 받을 수 없습니다."
        : "내 조건에서는 <b>현금영수증 소득공제</b>가 " + wonKo(-diff) + " 더 유리합니다. 카드 소득공제 문턱과 한도가 남아 있는지 함께 확인하세요.";
    } else {
      v = "세액공제 요건을 못 채웠습니다. 이때는 <b>월세 현금영수증 소득공제</b>가 남은 방법입니다. 다만 총급여의 25% 문턱을 넘는 사용액에만 적용되고, 카드 공제 한도 안에서만 인정됩니다.";
    }
    $("#alt-verdict").innerHTML = v;
    $("#alt-note").innerHTML = "현금영수증 소득공제는 소득공제라서 " + mr.toFixed(1) + "%(지방소득세 포함 한계세율)를 곱한 만큼만 세금이 줄어듭니다. 세액공제는 세금에서 직접 빼는 방식이라 같은 월세라도 계산이 다릅니다. 임대인의 현금영수증 발급 여부와 국세청 신고 여부에 따라 실제 공제액이 달라질 수 있습니다.";
  }

  /* 총급여·월세별 표 */
  function buildMatrix() {
    var grosses = [45000000, 55000000, 65000000, 80000000];
    var rents = [500000, 700000, 900000, 1000000];
    var body = "";
    grosses.forEach(function (g) {
      var r = RTC.rate(g, 0);
      body += "<tr><td>" + manWon(g) + '<span class="td-sub">공제율 ' + pct(r) + "</span></td>";
      rents.forEach(function (m) {
        var annual = m * 12;
        var base = Math.min(annual, CAP);
        var credit = Math.floor(base * r);
        body += '<td class="num">' + won(credit) + " 원" +
          (annual > CAP ? '<span class="td-sub">1,000만 원 한도</span>' : "") + "</td>";
      });
      body += "</tr>";
    });
    $("#matrix-body").innerHTML = body;
  }

  /* --------------------------------------------------------------- 이벤트 */
  $("#rentmode").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-v]");
    if (!b) return;
    state.mode = b.getAttribute("data-v");
    segState("rentmode", state.mode);
    $("#f-month").hidden = state.mode === "year";
    $("#f-year").hidden = state.mode !== "year";
    render();
  });

  $("#spouse").addEventListener("change", function () {
    $("#sppanel").hidden = !this.checked;
    render();
  });

  ["#salary", "#comp", "#rent", "#renty", "#spsalary", "#sprent", "#price"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { commaField(this); render(); });
    $(sel).addEventListener("change", render);
  });
  $("#area").addEventListener("input", function () {
    var raw = String(this.value).replace(/[^0-9.]/g, "");
    if (raw !== this.value) this.value = raw;
    render();
  });
  $("#months").addEventListener("input", function () {
    var raw = String(this.value).replace(/[^0-9]/g, "").slice(0, 2);
    if (raw !== this.value) this.value = raw;
    render();
  });
  $("#spmonths").addEventListener("input", function () {
    var raw = String(this.value).replace(/[^0-9]/g, "").slice(0, 2);
    if (raw !== this.value) this.value = raw;
    render();
  });
  ["#head", "#region", "#mrate"].forEach(function (sel) { $(sel).addEventListener("change", render); });
  ["#nohouse", "#moved", "#cname", "#multi3", "#spdist", "#spnohouse"].forEach(function (sel) {
    $(sel).addEventListener("change", render);
  });

  $$(".chip[data-salary]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#salary").value = parseInt(c.getAttribute("data-salary"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-rent]").forEach(function (c) {
    c.addEventListener("click", function () {
      var v = parseInt(c.getAttribute("data-rent"), 10);
      state.mode = "month";
      segState("rentmode", "month");
      $("#f-month").hidden = false;
      $("#f-year").hidden = true;
      $("#rent").value = v.toLocaleString("ko-KR");
      $("#months").value = "12";
      render();
    });
  });

  $("#sample").addEventListener("click", function () {
    state.mode = "month";
    segState("rentmode", "month");
    $("#f-month").hidden = false;
    $("#f-year").hidden = true;
    $("#salary").value = "5,000"; $("#comp").value = "";
    $("#rent").value = "700,000"; $("#months").value = "12";
    $("#nohouse").checked = true; $("#head").value = "main";
    $("#moved").checked = true; $("#cname").checked = true;
    $("#area").value = "59"; $("#region").value = "metro";
    $("#multi3").checked = false; $("#price").value = "";
    $("#spouse").checked = false; $("#sppanel").hidden = true;
    render();
  });

  $("#reset").addEventListener("click", function () {
    state.mode = "month";
    segState("rentmode", "month");
    $("#f-month").hidden = false;
    $("#f-year").hidden = true;
    $("#salary").value = ""; $("#comp").value = "";
    $("#rent").value = ""; $("#months").value = "12"; $("#renty").value = "";
    $("#nohouse").checked = true; $("#head").value = "main";
    $("#moved").checked = true; $("#cname").checked = true;
    $("#area").value = ""; $("#region").value = "metro";
    $("#multi3").checked = false; $("#price").value = "";
    $("#spouse").checked = false; $("#sppanel").hidden = true;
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
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  $("#copy-btn").addEventListener("click", function () {
    var n = $("#copy-note");
    if (!lastText) { n.textContent = "값을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* --------------------------------------------------------------- 시작 */
  buildMatrix();
  render();
})();
