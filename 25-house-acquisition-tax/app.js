/* 2026 부동산 취득세 계산기 — 주택 매매(1~3%·8%·12%), 생애최초 감면, 주택 외 4.6%
   근거: 지방세법 제11조 제1항 제8호(주택 유상취득 1~3%)·제13조의2(다주택·법인 중과 8%·12%)
         ·제151조 제1항 제1호(지방교육세) · 농어촌특별세법 제5조(0.2%·0.6%·1.0%, 감면세액의 20%)
         · 지방세특례제한법 제36조의3(생애최초 감면 200만·300만, 2028.12.31까지)
   세율은 1만분율(1/10000) 정수로 다루고, 세액은 10원 미만을 버린다.
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var HAT = {};

  var CAP_FIRST = 1200000000;   /* 생애최초 감면 가액 기준 12억 원 */
  var CAP_GENERAL = 2000000;    /* 일반 주택 감면 한도 200만 원 */
  var CAP_SMALL = 3000000;      /* 소형주택·인구감소지역 감면 한도 300만 원 */

  function floor10(x) { return Math.floor(x / 10) * 10; }

  /* 주택 유상취득 기본세율 — 지방세법 제11조 제1항 제8호
     6억 이하 1%, 6억 초과~9억 이하 (취득가액 × 2 ÷ 3억원 − 3) ÷ 100,
     9억 초과 3%. 6~9억 구간은 소수점 이하 다섯째 자리에서 반올림해 넷째 자리까지 쓴다.
     반환값은 1만분율(1/10000) 정수 — 100 = 1%, 167 = 1.67%. */
  HAT.rate4 = function (price) {
    var p = Math.max(0, Math.floor(price));
    if (p <= 600000000) return 100;
    if (p <= 900000000) {
      var n = 2 * p - 900000000;             /* 세율 × 30,000,000 */
      var q = Math.floor(n / 3000000);
      var r = n - q * 3000000;
      if (r * 2 >= 3000000) q += 1;          /* 반올림 */
      return q;
    }
    return 300;
  };

  function houseTax(price, r4, surcharge, area85) {
    var baseTax = floor10(price * r4 / 10000);
    var edu = surcharge === "none" ? floor10(baseTax / 10) : floor10(price * 4 / 1000);
    var farm0 = 0;
    if (area85) {
      var f = surcharge === "eight" ? 6 : surcharge === "twelve" ? 10 : 2;
      farm0 = floor10(price * f / 1000);
    }
    return { baseTax: baseTax, edu: edu, farm0: farm0, total: baseTax + edu + farm0 };
  }

  HAT.norm = function (o) {
    o = o || {};
    var mode = o.mode === "other" ? "other" : "house";
    var h = Number(o.houses);
    var houses = h === 2 || h === 3 || h === 4 ? h : 1;
    var region = o.region === "adj" ? "adj" : "non";
    var first = !!o.first;
    var corp = !!o.corp && !first;
    if (first || corp) houses = 1;
    var kind = o.firstKind === "small" || o.firstKind === "decline" ? o.firstKind : "general";
    return {
      mode: mode,
      price: Math.max(0, Math.floor(o.price || 0)),
      houses: houses,
      region: region,
      temp2: houses === 2 && !!o.temp2,
      corp: corp,
      area85: !!o.area85,
      first: first,
      firstKind: kind
    };
  };

  HAT.calc = function (raw) {
    var i = HAT.norm(raw);
    var price = i.price;
    var out = { input: i, price: price, mode: i.mode, houses: i.houses, region: i.region };

    /* ---------- 주택 외(상가·오피스텔·토지): 4% + 지방교육세 0.4% + 농특세 0.2% ---------- */
    if (i.mode === "other") {
      var t0 = floor10(price * 4 / 100);
      var e0 = floor10(price * 4 / 1000);
      var f0 = floor10(price * 2 / 1000);
      out.rate4 = 400; out.std4 = 400; out.surcharge = "none"; out.reason = "other";
      out.eligible = false; out.cap = 0;
      out.baseTax = t0; out.relief = 0; out.tax = t0;
      out.edu = e0; out.farm0 = f0; out.farmRelief = 0; out.farm = f0;
      out.total = t0 + e0 + f0;
      out.grossTotal = out.total;
      out.alt8Total = null;
      out.effRate = price ? out.total / price : 0;
      return out;
    }

    /* ---------- 주택 ---------- */
    var std4 = HAT.rate4(price);
    var eligible = i.first && price <= CAP_FIRST;
    var r4 = std4, surcharge = "none", reason = "basic";

    if (!eligible) {
      if (i.corp) { r4 = 1200; surcharge = "twelve"; reason = "corp"; }
      else if (i.region === "adj") {
        if (i.houses === 1) reason = "basic";
        else if (i.houses === 2) {
          if (i.temp2) reason = "temp2";
          else { r4 = 800; surcharge = "eight"; reason = "adj2"; }
        } else { r4 = 1200; surcharge = "twelve"; reason = "adj3"; }
      } else {
        if (i.houses <= 2) reason = "basic";
        else if (i.houses === 3) { r4 = 800; surcharge = "eight"; reason = "non3"; }
        else { r4 = 1200; surcharge = "twelve"; reason = "non4"; }
      }
    } else {
      reason = "first";
    }

    var base = houseTax(price, r4, surcharge, i.area85);
    var cap = i.firstKind === "general" ? CAP_GENERAL : CAP_SMALL;
    var relief = eligible ? Math.min(base.baseTax, cap) : 0;
    var tax = base.baseTax - relief;
    var edu = surcharge === "none" ? floor10(tax / 10) : base.edu;
    /* 농특세: ① 산출 취득세 기준분(0.2·0.6·1.0%) ② 감면액의 20% */
    var farm0 = 0;
    if (i.area85) farm0 = tax === 0 ? 0 : base.farm0;
    var farmRelief = (i.area85 && relief > 0) ? floor10(relief * 2 / 10) : 0;
    var farm = farm0 + farmRelief;
    var total = tax + edu + farm;

    var alt = null;
    if (reason === "temp2") alt = houseTax(price, 800, "eight", i.area85);

    out.std4 = std4; out.rate4 = r4; out.surcharge = surcharge; out.reason = reason;
    out.eligible = eligible; out.cap = eligible ? cap : 0;
    out.baseTax = base.baseTax; out.relief = relief; out.tax = tax;
    out.edu = edu; out.farm0 = farm0; out.farmRelief = farmRelief; out.farm = farm;
    out.total = total;
    out.grossTotal = base.total;               /* 감면 전(적용세율 기준) 총액 */
    out.alt8Total = alt ? alt.total : null;    /* 일시적 2주택이 아니면 8% 중과 총액 */
    out.effRate = price ? total / price : 0;
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = HAT;
  if (typeof document === "undefined") return;
  window.HAT = HAT;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { mode: "house", houses: 1, region: "non", firstKind: "general" };
  var lastText = "";

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), sign = n < 0 ? "−" : "";
    if (abs < 10000) return sign + abs.toLocaleString("ko-KR") + "원";
    var eok = Math.floor(abs / 100000000);
    var man = Math.floor((abs % 100000000) / 10000);
    var rest = abs % 10000;
    if (eok > 0) {
      var s = sign + eok.toLocaleString("ko-KR") + "억";
      if (man) s += " " + man.toLocaleString("ko-KR") + "만";
      if (rest) s += " " + rest.toLocaleString("ko-KR");
      return s + " 원";
    }
    if (!rest) return sign + man.toLocaleString("ko-KR") + "만 원";
    return sign + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function pctRange(r4) { return r4 % 100 === 0 ? (r4 / 100) + "%" : (r4 / 100).toFixed(2) + "%"; }
  function pctRate(v) { return (v * 100).toFixed(2).replace(/\.?0+$/, "") + "%"; }
  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  function read() {
    return {
      price: num($("#price").value),
      mode: state.mode,
      houses: state.houses,
      region: state.region,
      temp2: $("#temp2").checked,
      corp: $("#corp").checked,
      area85: $("#area85").checked,
      first: $("#first").checked,
      firstKind: state.firstKind
    };
  }

  function row(k, s, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (s ? "<small>" + s + "</small>" : "") + '</span><span class="kv__v' +
      (cls === "kv__row--minus" ? " is-minus" : "") + '">' + v + "</span></div>";
  }

  function reasonLabel(r) {
    switch (r.reason) {
      case "first": return "생애최초 감면 · 기본세율";
      case "corp": return "법인 취득";
      case "adj2": return "조정대상지역 2주택 중과";
      case "adj3": return "조정대상지역 3주택 이상 중과";
      case "non3": return "그 외 지역 3주택 중과";
      case "non4": return "그 외 지역 4주택 이상 중과";
      case "temp2": return "일시적 2주택 · 기본세율";
      case "other": return "주택 외 유상취득";
      default: return "1주택 · 기본세율";
    }
  }
  function reasonText(r) { return reasonLabel(r) + " " + pctRange(r.rate4); }

  function sumSentence(r) {
    var extra = [];
    if (r.edu) extra.push("교육세 " + wonKo(r.edu));
    if (r.farm) extra.push("농특세 " + wonKo(r.farm));
    var s = "취득세 " + wonKo(r.tax);
    if (extra.length) s += "에 " + extra.join(", ") + "를 더해";
    return s + " 모두 <b>" + wonKo(r.total) + "</b>입니다.";
  }

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var r = HAT.calc(inp);

    /* 주택 관련 칸 표시·잠금 */
    $("#house-fields").hidden = inp.mode === "other";
    $("#first-kind-wrap").hidden = !inp.first;
    var lockHouses = inp.first || inp.corp;
    $$("#seg-houses button").forEach(function (b) {
      b.disabled = lockHouses;
      b.setAttribute("aria-pressed", !inp.corp && !inp.first && state.houses === +b.getAttribute("data-houses") ? "true" :
        (lockHouses && b.getAttribute("data-houses") === "1" ? "true" : "false"));
    });
    $("#houses-hint").textContent = inp.first
      ? "생애최초 감면은 본인·배우자 모두 무주택이어야 해서 1주택으로 계산합니다."
      : inp.corp
        ? "법인은 주택 수와 관계없이 12%라 주택 수를 고르지 않습니다."
        : "이번에 사는 집을 포함한 세대의 주택 수입니다. 배우자 명의, 분양권·입주권도 포함될 수 있습니다.";

    var msgs = [];
    if (!inp.price) msgs.push("취득가액을 넣어야 세금이 계산됩니다.");
    if (inp.mode === "house" && inp.price > CAP_FIRST && inp.first) {
      msgs.push("생애최초 감면은 취득당시가액 12억 원 이하만 대상입니다. 이 가액은 기본세율로 계산했습니다.");
    }
    if (inp.mode === "house" && inp.temp2 && !(state.houses === 2)) {
      msgs.push("일시적 2주택은 취득 후 2주택일 때만 해당합니다.");
    }
    if (inp.mode === "other" && inp.first) {
      msgs.push("생애최초 감면은 주택에만 적용됩니다. 오피스텔·상가·토지는 4% 단일 세율입니다.");
    }
    if (inp.mode === "house" && inp.price > 900000000 && !inp.first && !inp.corp && r.surcharge === "none") {
      msgs.push("9억 원을 넘으면 기본세율 3%가 적용됩니다. 1주택이라도 시가표준액 9억 원을 넘는 고급주택은 중과가 따로 붙을 수 있습니다.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    var big = $("#rbig"), sub = $("#rsub"), kv = "";

    if (!inp.price) {
      big.innerHTML = "—<small>원</small>";
      sub.innerHTML = "취득가액과 <b>주택 수·지역</b>을 넣으면 세목별 세금이 나옵니다.";
      $("#rkv").innerHTML = row("적용 세율", "조건에 따라 1~13.4%", "—") +
        row("취득세", "과세표준 × 세율", "—") +
        row("지방교육세", "취득세의 10% 또는 0.4%", "—") +
        row("농어촌특별세", "85㎡ 초과 주택만", "—");
      $("#rnote").textContent = "입력값은 브라우저 안에서만 계산되고 어디에도 전송되지 않습니다.";
      $("#verdict").innerHTML = "취득가액을 넣으면 <b>세목별 세금과 중과 여부</b>가 나옵니다.";
      $("#verdict-n").textContent = "같은 금액이라도 주택 수와 조정대상지역 여부에 따라 세율이 1%에서 12%까지 달라집니다.";
      lastText = "";
      renderCompare(inp, r, false);
      renderLadder(inp, r, false);
      return;
    }

    /* 큰 숫자 — 총 납부액 */
    big.innerHTML = won(r.total) + "<small>원</small>";
    if (inp.mode === "other") {
      sub.innerHTML = "취득세 <b>" + won(r.tax) + "원</b> + 지방교육세 " + won(r.edu) +
        "원 + 농특세 " + won(r.farm) + "원 · 과세표준의 <b>4.6%</b>";
    } else if (r.relief > 0) {
      sub.innerHTML = "취득세 <b>" + won(r.tax) + "원</b>(감면 " + won(r.relief) + "원 반영) + 지방교육세 " +
        won(r.edu) + "원 + 농특세 " + won(r.farm) + "원";
    } else {
      sub.innerHTML = "취득세 <b>" + won(r.tax) + "원</b> + 지방교육세 " + won(r.edu) +
        "원 + 농특세 " + won(r.farm) + "원 · 실효 " + pctRate(r.effRate);
    }

    kv += row("적용 세율", reasonLabel(r), pctRange(r.rate4));
    kv += row("과세표준", "취득가액 기준", won(inp.price) + " 원");
    kv += row("취득세 산출", "과세표준 × " + pctRange(r.rate4), won(r.baseTax) + " 원");
    if (r.relief > 0) {
      kv += row("생애최초 감면", "한도 " + wonKo(r.cap), "−" + won(r.relief) + " 원", "kv__row--minus");
    }
    kv += row("취득세", r.relief > 0 ? "산출 − 감면" : "10원 미만 절사", won(r.tax) + " 원");
    kv += row("지방교육세", r.surcharge === "none" ? "취득세의 10%" : "과세표준의 0.4%", won(r.edu) + " 원");
    var farmNote = inp.mode === "other"
      ? "과세표준의 0.2%"
      : !inp.area85
        ? "전용 85㎡ 이하 · 비과세"
        : (r.farmRelief > 0 ? "0.2% " + won(r.farm0) + " + 감면액 20% " + won(r.farmRelief) : "과세표준의 " + (r.surcharge === "eight" ? "0.6%" : r.surcharge === "twelve" ? "1.0%" : "0.2%"));
    kv += row("농어촌특별세", farmNote, won(r.farm) + " 원");
    kv += row("합계", "취득세 + 교육세 + 농특세", won(r.total) + " 원", "kv__row--sum");
    kv += row("실효 부담률", "과세표준 대비", pctRate(r.effRate));
    if (r.relief > 0) {
      kv += row("감면으로 줄어든 금액", "농특세 증가분 반영", won(r.grossTotal - r.total) + " 원", "kv__row--minus");
    }
    $("#rkv").innerHTML = kv;

    $("#rnote").innerHTML = "세액은 10원 미만을 버렸습니다. 6억 원 초과 9억 원 이하 구간의 세율은 소수점 다섯째 자리에서 반올림해 넷째 자리까지 쓰므로, 위택스 계산과 수천 원 차이가 날 수 있습니다.";

    /* 판정 */
    var v = $("#verdict"), vn = $("#verdict-n");
    var cur = reasonLabel(r) + " " + pctRange(r.rate4);

    if (r.reason === "first") {
      if (r.relief >= r.baseTax) {
        v.innerHTML = "생애최초 감면으로 산출 취득세 " + wonKo(r.baseTax) + "가 <b>전액 면제</b>됩니다." +
          (r.farm > 0 ? " 전용 85㎡를 넘어 감면액의 20%인 " + wonKo(r.farm) + "가 농특세로 붙어 모두 <b>" + wonKo(r.total) + "</b>입니다."
            : " 내야 할 세금은 <b>0원</b>입니다.");
      } else {
        v.innerHTML = "생애최초 감면 대상입니다. 주택 수 중과 대신 <b>기본세율 " + pctRange(r.rate4) +
          "</b>로 산출한 취득세 " + wonKo(r.baseTax) + "에서 " + wonKo(r.relief) + "을 빼 <b>" + wonKo(r.tax) +
          "</b>을 냅니다." + (inp.area85 && r.relief > 0
            ? " 전용 85㎡를 넘어 감면액의 20%(" + wonKo(r.farmRelief) + ")가 농특세로 다시 붙어, 실제로 줄어드는 금액은 " + wonKo(r.grossTotal - r.total) + "입니다."
            : "");
      }
      vn.textContent = "감면은 취득가액 12억 원 이하, 본인·배우자 모두 무주택, 본인 거주 목적, 2028년 12월 31일까지 취득이 요건입니다. 취득일부터 3년 안에 팔거나 세를 놓으면 감면받은 세액을 추징합니다.";
    } else if (r.reason === "temp2") {
      v.innerHTML = "일시적 2주택으로 보면 <b>기본세율 " + pctRange(r.rate4) + "</b>이 적용돼 모두 " + wonKo(r.total) +
        "입니다. 같은 조건이 8% 중과로 넘어가면 " + wonKo(r.alt8Total) + "이 되어 <b>" + wonKo(r.alt8Total - r.total) + "</b>이 더 나옵니다.";
      vn.textContent = "신규 주택 취득일부터 3년 이내(종전·신규 주택이 모두 조정대상지역이면 2년 이내)에 종전 주택을 처분해야 합니다. 기한을 넘기면 8%로 계산한 세액과의 차액을 추징합니다.";
    } else if (r.reason === "corp") {
      v.innerHTML = "법인 취득은 주택 수와 관계없이 <b>12%</b>입니다. " + sumSentence(r);
      vn.textContent = "법인은 1주택이라도 12%가 적용되고, 지방교육세는 과세표준의 0.4%로 고정됩니다. 전용 85㎡를 넘으면 농특세 1.0%가 붙어 총 13.4%가 됩니다.";
    } else if (r.surcharge !== "none") {
      v.innerHTML = "<b>" + cur + "</b>이 적용됩니다. " + sumSentence(r);
      vn.textContent = r.reason === "adj2"
        ? "같은 집을 1주택으로 살 때(" + pctRange(r.std4) + ")보다 " + wonKo(r.total - HAT.calc({ price: inp.price, houses: 1, region: "adj", area85: inp.area85 }).total) + " 더 냅니다. 종전 주택을 기한 안에 처분할 계획이라면 일시적 2주택 해당 여부를 먼저 확인하세요."
        : "주택 수를 줄이거나 지역을 바꾸는 것만으로도 세율이 달라집니다. 아래 비교표에서 같은 가액의 다른 조건을 확인하세요.";
    } else {
      v.innerHTML = "<b>" + cur + "</b>입니다. " + sumSentence(r);
      vn.textContent = inp.area85
        ? "전용 85㎡를 넘어 농특세가 붙었습니다. 85㎡ 이하라면 " + wonKo(r.total - r.farm) + "입니다."
        : "전용 85㎡ 이하라 농어촌특별세가 비과세입니다. 같은 조건에서 85㎡를 넘으면 농특세가 붙습니다.";
    }

    renderCompare(inp, r, true);
    renderLadder(inp, r, true);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 취득세] " + won(inp.price) + "원 · " + reasonText(r));
    if (inp.mode === "house") {
      lines.push("- 조건: " + (inp.corp ? "법인" : inp.first ? "생애최초·1주택" : inp.houses + "주택") +
        " · " + (inp.region === "adj" ? "조정대상지역" : "그 외 지역") +
        " · 전용 " + (inp.area85 ? "85㎡ 초과" : "85㎡ 이하") + (r.reason === "temp2" ? " · 일시적 2주택" : ""));
    }
    lines.push("- 취득세 " + won(r.tax) + "원" + (r.relief > 0 ? " (산출 " + won(r.baseTax) + " − 감면 " + won(r.relief) + ")" : ""));
    lines.push("- 지방교육세 " + won(r.edu) + "원 · 농어촌특별세 " + won(r.farm) + "원");
    lines.push("- 합계 " + won(r.total) + "원 (실효 " + pctRate(r.effRate) + ")");
    if (r.relief > 0) lines.push("- 감면으로 줄어든 금액 " + won(r.grossTotal - r.total) + "원");
    lines.push("※ 신고·납부는 취득일부터 60일 이내. 위택스·관할 시·군·구 계산과 반올림에서 차이가 날 수 있습니다.");
    lastText = lines.join("\n");
  }

  var ROWS = [
    { k: "비조정 1주택", houses: 1, region: "non" },
    { k: "비조정 2주택", houses: 2, region: "non" },
    { k: "비조정 3주택", houses: 3, region: "non" },
    { k: "비조정 4주택 이상", houses: 4, region: "non" },
    { k: "조정 1주택", houses: 1, region: "adj" },
    { k: "조정 2주택", houses: 2, region: "adj" },
    { k: "조정 3주택 이상", houses: 3, region: "adj" },
    { k: "법인", corp: true },
    { k: "상가·오피스텔·토지", mode: "other" }
  ];

  function renderCompare(inp, r, live) {
    var body = "", nowIdx = -1;
    if (!inp.price) {
      $("#cmp-body").innerHTML = '<tr><td colspan="4" class="td-empty">취득가액을 넣으면 조건별 세액이 표시됩니다.</td></tr>';
      return;
    }
    if (inp.mode === "other") nowIdx = 8;
    else if (inp.corp) nowIdx = 7;
    else ROWS.forEach(function (x, idx) { if (x.region === inp.region && x.houses === (inp.corp ? 1 : inp.houses)) nowIdx = idx; });

    ROWS.forEach(function (x, idx) {
      var c = HAT.calc({
        price: inp.price, mode: x.mode || "house", houses: x.houses || 1, region: x.region || "non",
        corp: !!x.corp, area85: inp.area85, first: false,
        temp2: inp.temp2 && x.houses === 2 && x.region === inp.region
      });
      body += '<tr' + (idx === nowIdx ? ' class="is-now"' : "") + ">" +
        "<td>" + x.k + "</td>" +
        '<td class="num">' + pctRange(c.rate4) + "</td>" +
        '<td class="num">' + won(c.tax) + "</td>" +
        '<td class="num">' + won(c.total) + "</td></tr>";
    });
    $("#cmp-body").innerHTML = body;
    $("#cmp-note").innerHTML = "단위는 원이고 오른쪽 합계는 취득세·지방교육세·농어촌특별세를 더한 금액입니다(전용 " +
      (inp.area85 ? "85㎡ 초과" : "85㎡ 이하") + " 기준). 생애최초 감면은 표에 넣지 않았습니다.";
  }

  var LADDER = [300000000, 500000000, 600000000, 700000000, 800000000, 900000000, 1000000000, 1200000000];

  function renderLadder(inp, r, live) {
    if (!inp.price) {
      $("#ladder-body").innerHTML = '<tr><td colspan="4" class="td-empty">취득가액을 넣으면 가격대별 세액이 표시됩니다.</td></tr>';
      return;
    }
    var body = "";
    LADDER.forEach(function (p) {
      var c = HAT.calc({
        price: p, mode: inp.mode, houses: inp.houses, region: inp.region,
        corp: inp.corp, area85: inp.area85, first: inp.first, firstKind: inp.firstKind, temp2: inp.temp2
      });
      body += '<tr' + (p === inp.price ? ' class="is-now"' : "") + ">" +
        "<td>" + wonKo(p) + "</td>" +
        '<td class="num">' + pctRange(c.rate4) + "</td>" +
        '<td class="num">' + won(c.tax) + "</td>" +
        '<td class="num">' + won(c.total) + "</td></tr>";
    });
    $("#ladder-body").innerHTML = body;
    $("#ladder-note").textContent = "지금 고른 조건(주택 수·지역·면적" + (inp.first ? "·생애최초" : "") + ")을 그대로 적용한 값입니다. 단위는 원입니다.";
  }

  /* ---------------------------------------------------- 이벤트 */
  $("#price").addEventListener("input", function () { comma(this); render(); });

  $$("#seg-mode button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.mode = b.getAttribute("data-mode");
      $$("#seg-mode button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  $$("#seg-houses button").forEach(function (b) {
    b.addEventListener("click", function () {
      if (b.disabled) return;
      state.houses = parseInt(b.getAttribute("data-houses"), 10);
      render();
    });
  });
  $$("#seg-region button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.region = b.getAttribute("data-region");
      $$("#seg-region button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  $$("#seg-firstkind button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.firstKind = b.getAttribute("data-kind");
      $$("#seg-firstkind button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      render();
    });
  });
  ["#temp2", "#corp", "#area85", "#first"].forEach(function (sel) {
    $(sel).addEventListener("change", function () {
      if (sel === "#first" && this.checked) { $("#corp").checked = false; }
      if (sel === "#corp" && this.checked) { $("#first").checked = false; }
      render();
    });
  });
  $$(".chip[data-price]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#price").value = parseInt(c.getAttribute("data-price"), 10).toLocaleString("ko-KR");
      render();
    });
  });

  var SAMPLE = { price: "700,000,000", mode: "house", houses: 1, region: "non", area85: true, first: false };
  $("#sample").addEventListener("click", function () {
    state.mode = "house"; state.houses = 1; state.region = "non"; state.firstKind = "general";
    $$("#seg-mode button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-mode") === "house" ? "true" : "false"); });
    $$("#seg-region button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-region") === "non" ? "true" : "false"); });
    $$("#seg-firstkind button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-kind") === "general" ? "true" : "false"); });
    $("#price").value = SAMPLE.price;
    $("#area85").checked = true;
    $("#first").checked = false;
    $("#temp2").checked = false;
    $("#corp").checked = false;
    render();
  });
  $("#reset").addEventListener("click", function () {
    state.mode = "house"; state.houses = 1; state.region = "non"; state.firstKind = "general";
    $$("#seg-mode button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-mode") === "house" ? "true" : "false"); });
    $$("#seg-region button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-region") === "non" ? "true" : "false"); });
    $$("#seg-firstkind button").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-kind") === "general" ? "true" : "false"); });
    $("#price").value = "";
    ["#area85", "#first", "#temp2", "#corp"].forEach(function (k) { $(k).checked = false; });
    render();
    $("#price").focus();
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
    if (!lastText) { n.textContent = "취득가액을 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      n.textContent = "복사했습니다.";
      setTimeout(function () { n.textContent = ""; }, 2000);
    }).catch(function () {
      n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  render();
})();
