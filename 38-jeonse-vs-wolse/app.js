/* 2026 월세 vs 전세 총주거비 비교 시뮬레이터 — 100% 브라우저 로컬 계산
   근거 (2026-12-25 확인)
     · 조세특례제한법 제95조의2(월세액에 대한 세액공제), 같은 법 시행령 제95조
         총급여 5,500만 원 이하(종합소득 4,500만 원 이하) 17% / 총급여 8,000만 원 이하(종합소득 7,000만 원 이하) 15%
         공제 대상 월세액 연 1,000만 원 한도(2026년 개정 — 세대주·배우자 합산), 대상 총급여 8,000만 원 이하
         지방소득세 = 소득세 세액공제 × 10%
     · 이자소득세 15.4% (소득세 14% + 지방소득세 1.4%) — 자기자본 기회비용의 세후 수익률
     · 주택도시보증공사(HUG) 전세보증금반환보증 상품개요 — 보증료율 연 0.097%~0.211%
         (보증금액 구간·주택유형·부채비율별), 보증금 수도권 7억·그 외 5억 이하,
         전세보증금 + 선순위채권 ≤ 주택가격 × 90%, 공시가격 기준 주택가격 = 공시가격 × 140%
     · 주택 임대차 중개보수 상한요율 (2021.6.1 개편) — 5천만 미만 0.5%(한도 20만),
         5천만~1억 0.4%(30만), 1~6억 0.3%, 6~12억 0.4%, 12~15억 0.5%, 15억~ 0.6%
         월세 환산거래금액 = 보증금 + 월세 × 100 (5천만 미만 구간은 월세 × 70)
     · HUG 전월세전환율 6.5% (2026.7.1. 이후 신규·보증금 증액 갱신)
   가정: 전세대출은 만기일시(이자만)로 기간 내 연속 이자 납부, 만기 도래 시 같은 금리로 갱신.
         보증보험료·중개보수는 기간 중 1회(보증보험은 연 요율 × 기간)로 계산.
         자기자본 기회비용은 현금지출이 아닌 '포기한 세후 수익'이다.
   입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var TAX = 0.154;
  var LOCAL = 0.10;
  var CAP_ANNUAL = 10000000;
  var MAN = 10000;
  var RATE_TABLE = [2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5];
  var TERM_TABLE = [2, 4, 6];
  /* [환산보증금 상한(원), 요율, 한도(원)] — 2021 주택 임대차 중개보수 상한요율 */
  var RENT_BRACKETS = [
    [50000000, 0.005, 200000], [100000000, 0.004, 300000], [600000000, 0.003, null],
    [1200000000, 0.004, null], [1500000000, 0.005, null], [Infinity, 0.006, null]
  ];

  /* 프리셋 4종 */
  var PRESETS = {
    p1: { years: 2, returnRate: 3.5, taxOn: true,
          jDeposit: 20000, jLoan: 12000, jRate: 3.8, jTerm: 2,
          insOn: true, insRate: 0.15, jBroker: 60, jMaint: 12,
          wDeposit: 3000, wRent: 80, wBroker: 33, wMaint: 12, creditRate: 0.15 },
    p2: { years: 2, returnRate: 3.5, taxOn: true,
          jDeposit: 15000, jLoan: 10000, jRate: 4.2, jTerm: 2,
          insOn: true, insRate: 0.15, jBroker: 45, jMaint: 15,
          wDeposit: 1000, wRent: 75, wBroker: 25.5, wMaint: 15, creditRate: 0.17 },
    p3: { years: 4, returnRate: 3.5, taxOn: true,
          jDeposit: 50000, jLoan: 25000, jRate: 4.0, jTerm: 3,
          insOn: true, insRate: 0.131, jBroker: 150, jMaint: 25,
          wDeposit: 10000, wRent: 180, wBroker: 84, wMaint: 25, creditRate: 0.15 },
    p4: { years: 2, returnRate: 3.5, taxOn: true,
          jDeposit: 30000, jLoan: 15000, jRate: 4.5, jTerm: 2,
          insOn: true, insRate: 0.197, jBroker: 90, jMaint: 15,
          wDeposit: 5000, wRent: 120, wBroker: 51, wMaint: 15, creditRate: 0.15 }
  };

  /* ---------------------------------------------------------------- 모델 */
  function rnd(x) { return Math.floor(x + 0.5); }
  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function numOf(v, d) {
    if (v === null || v === undefined || v === "") return d;
    var n = Number(v);
    if (!isFinite(n)) return d;
    return n;
  }

  function normalize(p) {
    p = p || {};
    var years = Math.round(clamp(rnd(numOf(p.years, 2)), 1, 10));
    var jDeposit = clamp(numOf(p.jDeposit, 20000), 0, 1000000);
    var jLoan = clamp(numOf(p.jLoan, 12000), 0, jDeposit);
    return {
      years: years,
      returnRate: clamp(numOf(p.returnRate, 3.5), 0, 10),
      taxOn: p.taxOn !== false && p.taxOn !== 0 && p.taxOn !== "0",
      jDeposit: jDeposit,
      jLoan: jLoan,
      jRate: clamp(numOf(p.jRate, 3.8), 0, 15),
      jTerm: Math.round(clamp(rnd(numOf(p.jTerm, 2)), 1, 5)),
      insOn: p.insOn !== false && p.insOn !== 0 && p.insOn !== "0",
      insRate: clamp(numOf(p.insRate, 0.15), 0, 1),
      jBroker: clamp(numOf(p.jBroker, 60), 0, 100000),
      jMaint: clamp(numOf(p.jMaint, 12), 0, 1000),
      wDeposit: clamp(numOf(p.wDeposit, 3000), 0, 1000000),
      wRent: clamp(numOf(p.wRent, 80), 0, 10000),
      wBroker: clamp(numOf(p.wBroker, 33), 0, 100000),
      wMaint: clamp(numOf(p.wMaint, 12), 0, 1000),
      creditRate: clamp(numOf(p.creditRate, 0.15), 0, 0.17)
    };
  }

  /* 특정 연수·금리로 전세·월세 총비용(원) — 위 표·비교표에 재사용 */
  function totalsForYears(q, years, rate) {
    var N = years, months = 12 * N;
    var r = (rate === undefined || rate === null) ? q.jRate : rate;
    var afterTax = q.taxOn ? (q.returnRate / 100) * (1 - TAX) : (q.returnRate / 100);
    var jD = q.jDeposit * MAN, jL = q.jLoan * MAN, jE = jD - jL;
    var jInterest = rnd(jL * (r / 100) * N);
    var jOpp = rnd(jE * afterTax * N);
    var jIns = q.insOn ? rnd(jD * (q.insRate / 100) * N) : 0;
    var jBroker = rnd(q.jBroker * MAN);
    var jMaint = rnd(q.jMaint * MAN * months);
    var jTotal = jInterest + jOpp + jIns + jBroker + jMaint;

    var wD = q.wDeposit * MAN;
    var wOpp = rnd(wD * afterTax * N);
    var wRent = rnd(q.wRent * MAN * months);
    var wMaint = rnd(q.wMaint * MAN * months);
    var wBroker = rnd(q.wBroker * MAN);
    var annualRent = q.wRent * MAN * 12;
    var base = Math.min(annualRent, CAP_ANNUAL);
    var creditYear = Math.floor(base * q.creditRate);
    var localYear = Math.floor(creditYear * LOCAL);
    var wSaving = (creditYear + localYear) * N;
    var wTotal = wOpp + wRent + wMaint + wBroker - wSaving;
    return { jTotal: jTotal, wTotal: wTotal, jInterest: jInterest };
  }

  function calc(raw) {
    var q = normalize(raw);
    var N = q.years, months = 12 * N;
    var afterTax = q.taxOn ? (q.returnRate / 100) * (1 - TAX) : (q.returnRate / 100);

    var jD = q.jDeposit * MAN, jL = q.jLoan * MAN, jE = jD - jL;
    var jInterest = rnd(jL * (q.jRate / 100) * N);
    var jOpp = rnd(jE * afterTax * N);
    var jIns = q.insOn ? rnd(jD * (q.insRate / 100) * N) : 0;
    var jBroker = rnd(q.jBroker * MAN);
    var jMaint = rnd(q.jMaint * MAN * months);
    var jCash = jInterest + jIns + jBroker + jMaint;
    var jTotal = jCash + jOpp;

    var wD = q.wDeposit * MAN;
    var wOpp = rnd(wD * afterTax * N);
    var wRent = rnd(q.wRent * MAN * months);
    var wMaint = rnd(q.wMaint * MAN * months);
    var wBroker = rnd(q.wBroker * MAN);
    var annualRent = q.wRent * MAN * 12;
    var base = Math.min(annualRent, CAP_ANNUAL);
    var creditYear = Math.floor(base * q.creditRate);
    var localYear = Math.floor(creditYear * LOCAL);
    var saveYear = creditYear + localYear;
    var wSaving = saveYear * N;
    var wCash = wRent + wMaint + wBroker - wSaving;
    var wTotal = wCash + wOpp;

    var diff = wTotal - jTotal;
    var winner = jTotal < wTotal ? "jeonse" : (wTotal < jTotal ? "wolse" : "tie");

    var beRate = null;
    if (jL > 0) beRate = (wTotal - (jTotal - jInterest)) / (jL * N) * 100;

    var c = q.creditRate;
    var constW = wOpp + wMaint + wBroker;
    var S = jTotal;
    var m0 = CAP_ANNUAL / 12;
    var totM0 = 12 * N * m0 + constW - 1.1 * c * CAP_ANNUAL * N;
    var beMonthly;
    if (totM0 >= S) beMonthly = (S - constW) / (12 * N * (1 - 1.1 * c));
    else beMonthly = (S - constW + 1.1 * c * CAP_ANNUAL * N) / (12 * N);

    var rateRows = RATE_TABLE.map(function (r) {
      var t = totalsForYears(q, N, r);
      var d = t.wTotal - t.jTotal;
      var win = t.jTotal < t.wTotal ? "jeonse" : (t.wTotal < t.jTotal ? "wolse" : "tie");
      return [r, t.jTotal, t.wTotal, d, win];
    });
    var termRows = TERM_TABLE.map(function (tN) {
      var t = totalsForYears(q, tN, q.jRate);
      var d = t.wTotal - t.jTotal;
      var win = t.jTotal < t.wTotal ? "jeonse" : (t.wTotal < t.jTotal ? "wolse" : "tie");
      return [tN, t.jTotal, t.wTotal, d, win];
    });

    return {
      q: q, years: N, afterTaxRate: afterTax, jEquity: jE,
      jInterest: jInterest, jOpp: jOpp, jIns: jIns, jBroker: jBroker,
      jMaint: jMaint, jCash: jCash, jTotal: jTotal,
      wOpp: wOpp, wRent: wRent, wMaint: wMaint, wBroker: wBroker,
      creditYear: creditYear, localYear: localYear, saveYear: saveYear,
      wSaving: wSaving, wCash: wCash, wTotal: wTotal,
      diff: diff, winner: winner,
      monthlyJ: rnd(jTotal / months), monthlyW: rnd(wTotal / months),
      monthlyDiff: rnd(diff / months),
      beRate: beRate, beMonthly: beMonthly, rateRows: rateRows, termRows: termRows
    };
  }

  /* 중개보수 상한 (만 원) — 임대차 2021 상한요율표 */
  function brokerCap(depositMan, rentMan) {
    var dep = depositMan * MAN;
    var amount;
    if (rentMan && rentMan > 0) {
      amount = dep + rentMan * MAN * 100;
      if (amount < 50000000) amount = dep + rentMan * MAN * 70;
    } else amount = dep;
    for (var i = 0; i < RENT_BRACKETS.length; i++) {
      var b = RENT_BRACKETS[i];
      if (amount < b[0] || b[0] === Infinity) {
        var fee = amount * b[1];
        if (b[2] !== null && fee > b[2]) fee = b[2];
        return Math.floor(fee) / MAN;
      }
    }
    return 0;
  }

  var QT38 = { calc: calc, normalize: normalize, brokerCap: brokerCap, PRESETS: PRESETS, RATE_TABLE: RATE_TABLE, TERM_TABLE: TERM_TABLE };
  if (typeof module !== "undefined" && module.exports) module.exports = QT38;
  if (typeof document === "undefined") return;
  window.QT38 = QT38;

  /* =================================================================== DOM */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function fmtWon(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function manNum(v) { return (v / MAN).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function manWon(v) { return manNum(v) + "만 원"; }
  function manShort(v) { return manNum(v); }
  function signedMan(v) {
    var s = v > 0 ? "+" : (v < 0 ? "−" : "");
    return s + manNum(Math.abs(v)) + "만 원";
  }
  function pct(x, d) { return Number(x).toFixed(d == null ? 2 : d) + "%"; }
  function fmtInputAmount(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    var neg = n < 0;
    n = Math.abs(n);
    var intp = Math.floor(n + 1e-9);
    var frac = Math.round((n - intp) * 100);
    var s = intp.toLocaleString("ko-KR");
    if (frac > 0) {
      var fs = String(frac);
      while (fs.length < 2) fs = "0" + fs;
      fs = fs.replace(/0+$/, "");
      s += "." + fs;
    }
    return (neg ? "−" : "") + s;
  }
  function fmtInputRate(v) { return String(Math.round(Number(v) * 1000) / 1000); }

  function commaField(el) {
    var raw = String(el.value).replace(/[^0-9.]/g, "");
    var parts = raw.split(".");
    var intp = parts[0].replace(/^0+(?=\d)/, "");
    var out = intp ? Number(intp).toLocaleString("ko-KR") : (raw.charAt(0) === "." ? "0" : "");
    if (parts.length > 1) out += "." + parts.slice(1).join("").slice(0, 2);
    if (out !== el.value) el.value = out;
  }

  function toast(msg) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { if (t.textContent === msg) t.textContent = ""; }, 3200);
  }
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, okMsg); });
    } else fallbackCopy(text, okMsg);
  }
  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      toast(ok ? okMsg : "복사가 막혀 있습니다. 직접 선택해 복사해 주세요.");
    } catch (e) { toast("복사가 막혀 있습니다. 직접 선택해 복사해 주세요."); }
  }

  /* ---------- 입력 읽기 / 쓰기 ---------- */
  function readInputs() {
    function v(sel) { return numOf(String(($(sel) || {}).value || "").replace(/[,\s]/g, ""), 0); }
    return {
      years: v("#in-years") || 2,
      returnRate: v("#in-return"),
      taxOn: $("#chk-tax").checked,
      jDeposit: v("#in-j-deposit"),
      jLoan: v("#in-j-loan"),
      jRate: v("#in-j-rate"),
      jTerm: v("#in-j-term"),
      insOn: $("#chk-ins").checked,
      insRate: v("#in-ins-rate"),
      jBroker: v("#in-j-broker"),
      jMaint: v("#in-j-maint"),
      wDeposit: v("#in-w-deposit"),
      wRent: v("#in-w-rent"),
      wBroker: v("#in-w-broker"),
      wMaint: v("#in-w-maint"),
      creditRate: v("#in-credit")
    };
  }

  function writeInputs(p) {
    var q = normalize(p);
    $("#in-years").value = String(q.years);
    $("#in-return").value = fmtInputRate(q.returnRate);
    $("#chk-tax").checked = q.taxOn;
    $("#in-j-deposit").value = fmtInputAmount(q.jDeposit);
    $("#in-j-loan").value = fmtInputAmount(q.jLoan);
    $("#in-j-rate").value = fmtInputRate(q.jRate);
    $("#in-j-term").value = String(q.jTerm);
    $("#chk-ins").checked = q.insOn;
    $("#in-ins-rate").value = fmtInputRate(q.insRate);
    $("#in-j-broker").value = fmtInputAmount(q.jBroker);
    $("#in-j-maint").value = fmtInputAmount(q.jMaint);
    $("#in-w-deposit").value = fmtInputAmount(q.wDeposit);
    $("#in-w-rent").value = fmtInputAmount(q.wRent);
    $("#in-w-broker").value = fmtInputAmount(q.wBroker);
    $("#in-w-maint").value = fmtInputAmount(q.wMaint);
    $("#in-credit").value = String(q.creditRate);
  }

  function syncYearSeg(years) {
    $$('.seg[data-seg="years"] button').forEach(function (b) {
      b.setAttribute("aria-pressed", Number(b.getAttribute("data-years")) === years ? "true" : "false");
    });
  }
  function syncPresetChips(key) {
    $$(".chips--presets .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === key ? "true" : "false");
    });
  }

  /* ---------- 결과 그리기 ---------- */
  var lastSummary = "";

  function reasonOf(r) {
    var cands = [
      ["월세액 − 전세대출 이자", r.wRent - r.jInterest],
      ["월세 보증금 − 전세 자기자본 기회비용", r.wOpp - r.jOpp],
      ["관리비 차이", r.wMaint - r.jMaint],
      ["중개보수 차이", r.wBroker - r.jBroker],
      ["월세 세액공제", -r.wSaving],
      ["전세 보증보험료", -r.jIns]
    ];
    var best = cands[0];
    for (var i = 1; i < cands.length; i++) if (Math.abs(cands[i][1]) > Math.abs(best[1])) best = cands[i];
    return best;
  }

  function buildSummary(r) {
    var q = r.q, N = r.years;
    var winTxt = r.winner === "jeonse" ? "전세가 유리" : (r.winner === "wolse" ? "월세가 유리" : "차이 없음");
    var L = [];
    L.push("[월세 vs 전세 총주거비 비교 — " + N + "년 기준]");
    L.push("전세 " + manWon(q.jDeposit * MAN) + "(대출 " + manWon(q.jLoan * MAN) + "·금리 " + pct(q.jRate) + ") vs 월세 보증금 " +
      manWon(q.wDeposit * MAN) + "·월세 " + manWon(q.wRent * MAN));
    L.push("· 전세 총주거비: " + manWon(r.jTotal) + " (월 " + manWon(r.monthlyJ) + ")");
    L.push("· 월세 총주거비: " + manWon(r.wTotal) + " (월 " + manWon(r.monthlyW) + ")");
    L.push("→ " + winTxt + ": " + N + "년에 " + manWon(Math.abs(r.diff)) + " (월 " + manWon(Math.abs(r.monthlyDiff)) + ") 차이");
    if (r.beRate === null) L.push("· 손익분기 전세대출 금리: 전세대출 없음 — 금리와 무관");
    else L.push("· 손익분기 전세대출 금리: " + pct(r.beRate) + " (이보다 높으면 월세가 유리)");
    if (r.beMonthly < 0) L.push("· 손익분기 월세: 월세 0원이어도 전세가 유리");
    else L.push("· 손익분기 월세: 월 " + manWon(r.beMonthly) + " (이보다 낮으면 월세가 유리)");
    L.push("· 전세 내역: 대출이자 " + manWon(r.jInterest) + " + 기회비용 " + manWon(r.jOpp) + " + 보증보험 " + manWon(r.jIns) +
      " + 중개보수 " + manWon(r.jBroker) + " + 관리비 " + manWon(r.jMaint));
    L.push("· 월세 내역: 월세 " + manWon(r.wRent) + " + 기회비용 " + manWon(r.wOpp) + " + 관리비 " + manWon(r.wMaint) +
      " + 중개보수 " + manWon(r.wBroker) + " − 세액공제 " + manWon(r.wSaving));
    L.push("· 2026 월세 세액공제: " + Math.round(q.creditRate * 100) + "% · 연 " + manWon(r.saveYear) + " (지방소득세 포함, 연 1,000만 원 한도)");
    L.push("· 자기자본 운용수익률: 세전 " + pct(q.returnRate) + " → 세후 " + pct(r.afterTaxRate * 100) + (q.taxOn ? " (이자소득세 15.4% 반영)" : " (세금 미반영)"));
    L.push("※ 100% 브라우저에서 계산한 추정치입니다. 입력값은 서버로 전송되지 않습니다.");
    return L.join("\n");
  }

  function paint(r) {
    var q = r.q, N = r.years;

    /* 상단 큰 결과 */
    $("#out-k").textContent = N + "년 누적 총주거비 차이 · 월세 − 전세";
    $("#out-big").innerHTML = fmtWon(Math.abs(r.diff)) + "<small>원</small>";
    var verdict = r.winner === "jeonse" ? "전세가 유리합니다" : (r.winner === "wolse" ? "월세가 유리합니다" : "차이가 없습니다");
    $("#out-sub").innerHTML = "<b>" + verdict + "</b> — " + N + "년 누적 " + manWon(Math.abs(r.diff)) +
      " · 월 환산 " + manWon(Math.abs(r.monthlyDiff)) + " 차이";
    var best = reasonOf(r);
    $("#out-reason").textContent = r.winner === "tie" ? "" :
      "가장 큰 요인: " + best[0] + " " + signedMan(best[1]);

    /* 3칸 카드 */
    $("#c-j-v").innerHTML = manShort(r.jTotal) + "<small>만 원</small>";
    $("#c-j-sub").textContent = "만원 · 대출이자 " + manShort(r.jInterest) + " · 기회비용 " + manShort(r.jOpp) + " · 보험 " + manShort(r.jIns) +
      " · 중개 " + manShort(r.jBroker) + " · 관리비 " + manShort(r.jMaint);
    $("#c-j-tag").textContent = "월 환산 " + manWon(r.monthlyJ);
    $("#c-w-v").innerHTML = manShort(r.wTotal) + "<small>만 원</small>";
    $("#c-w-sub").textContent = "만원 · 월세 " + manShort(r.wRent) + " · 기회비용 " + manShort(r.wOpp) + " · 관리비 " + manShort(r.wMaint) +
      " · 중개 " + manShort(r.wBroker) + " − 세액공제 " + manShort(r.wSaving);
    $("#c-w-tag").textContent = "월 환산 " + manWon(r.monthlyW);
    $("#c-d-v").innerHTML = manShort(Math.abs(r.diff)) + "<small>만 원</small>";
    $("#c-d-sub").textContent = r.winner === "jeonse" ? "전세가 " + N + "년에 이만큼 유리" :
      (r.winner === "wolse" ? "월세가 " + N + "년에 이만큼 유리" : "같은 비용");
    $("#c-d-tag").textContent = "월 " + manWon(Math.abs(r.monthlyDiff)) + " 차이";
    var colJ = $("#c-j-col"), colW = $("#c-w-col"), colD = $("#c-d-col");
    if (colJ && colW) {
      colJ.className = "cmp3__col" + (r.winner === "jeonse" ? " is-best" : "");
      colW.className = "cmp3__col" + (r.winner === "wolse" ? " is-best" : "");
      if (colD) colD.className = "cmp3__col" + (r.winner !== "tie" ? " is-best" : "");
    }

    /* 힌트 */
    $("#j-equity-hint").textContent = "전세 자기자본 = 보증금 − 대출 = " + manWon(r.jEquity) +
      (q.jLoan >= q.jDeposit && q.jDeposit > 0 ? " (대출은 보증금을 넘을 수 없어 보증금으로 맞췄습니다)" : "");
    $("#ret-hint").textContent = q.taxOn
      ? "세후 운용수익률 " + pct(r.afterTaxRate * 100) + " = 세전 " + pct(q.returnRate) + " × (1 − 15.4% 이자소득세)"
      : "세후 운용수익률 " + pct(r.afterTaxRate * 100) + " (세금 미반영 — 세후 수익률을 직접 넣으세요)";
    var annualRent = q.wRent * MAN * 12;
    var baseRent = Math.min(annualRent, CAP_ANNUAL);
    if (q.creditRate > 0) {
      $("#credit-hint").innerHTML = "연 월세 " + fmtWon(annualRent) + "원 → 공제 대상 " + fmtWon(baseRent) + "원 × " +
        Math.round(q.creditRate * 100) + "% = 세액공제 " + fmtWon(r.creditYear) + "원 + 지방소득세 " + fmtWon(r.localYear) +
        "원 = 연 " + manWon(r.saveYear) + " 절감 · " + N + "년 " + manWon(r.wSaving) +
        (annualRent > CAP_ANNUAL ? " (연 1,000만 원 한도 적용)" : "") +
        ' · <a href="/22-rent-tax-credit/">요건은 월세 세액공제 계산기(22호)</a>에서 진단하세요.';
    } else {
      $("#credit-hint").innerHTML = "세액공제 대상이 아니면 0원으로 계산합니다. 무주택·전입신고·면적 등 요건은 " +
        '<a href="/22-rent-tax-credit/">월세 세액공제 계산기(22호)</a>에서 확인하세요.';
    }

    /* 전세·월세 내역 */
    $("#kv-j").innerHTML =
      kvRow("전세대출 이자", "대출 " + manWon(q.jLoan * MAN) + " × " + pct(q.jRate) + " × " + N + "년 (만기 " + q.jTerm + "년, 갱신 가정)", fmtWon(r.jInterest) + " 원") +
      kvRow("자기자본 기회비용", "자기자본 " + manWon(r.jEquity) + " × 세후 " + pct(r.afterTaxRate * 100) + " × " + N + "년", fmtWon(r.jOpp) + " 원") +
      kvRow("보증보험료", q.insOn ? "보증금 " + manWon(q.jDeposit * MAN) + " × 연 " + pct(q.insRate, 3) + " × " + N + "년 (HUG·SGI 추정)" : "미가입", fmtWon(r.jIns) + " 원") +
      kvRow("중개보수", "입력값 (기간 중 1회)", fmtWon(r.jBroker) + " 원") +
      kvRow("관리비", "월 " + manWon(q.jMaint * MAN) + " × " + (12 * N) + "개월", fmtWon(r.jMaint) + " 원") +
      kvRowSum("전세 총주거비", fmtWon(r.jTotal) + " 원");
    $("#kv-w").innerHTML =
      kvRow("월세", "월 " + manWon(q.wRent * MAN) + " × " + (12 * N) + "개월", fmtWon(r.wRent) + " 원") +
      kvRow("보증금 기회비용", "보증금 " + manWon(q.wDeposit * MAN) + " × 세후 " + pct(r.afterTaxRate * 100) + " × " + N + "년", fmtWon(r.wOpp) + " 원") +
      kvRow("관리비", "월 " + manWon(q.wMaint * MAN) + " × " + (12 * N) + "개월", fmtWon(r.wMaint) + " 원") +
      kvRow("중개보수", "입력값 (기간 중 1회)", fmtWon(r.wBroker) + " 원") +
      kvRow("월세 세액공제", Math.round(q.creditRate * 100) + "% · 연 " + fmtWon(r.saveYear) + "원 × " + N + "년 (지방소득세 포함)", "− " + fmtWon(r.wSaving) + " 원", "kv__v is-minus") +
      kvRowSum("월세 총주거비", fmtWon(r.wTotal) + " 원");

    /* 손익분기 */
    var beHtml = "";
    if (r.beRate === null) {
      beHtml += kvRow("손익분기 전세대출 금리", "전세대출 없음 — 금리와 무관", "—");
    } else {
      beHtml += kvRow("손익분기 전세대출 금리", "이보다 높으면 월세가 유리 · 현재 " + pct(q.jRate), pct(r.beRate));
    }
    if (r.beMonthly < 0) {
      beHtml += kvRow("손익분기 월세", "월세 0원이어도 전세가 유리", "—");
    } else if (r.beMonthly > 100000000) {
      beHtml += kvRow("손익분기 월세", "현실 범위 밖 — 전세가 유리", "—");
    } else {
      beHtml += kvRow("손익분기 월세", "이보다 낮으면 월세가 유리 · 현재 " + manWon(q.wRent * MAN), "월 " + manWon(r.beMonthly));
    }
    $("#kv-be").innerHTML = beHtml;

    /* 금리 변동 비교표 — 격자(0.5%p)에 현재 금리가 없으면 현재 행을 함께 넣는다 */
    var rateRows = r.rateRows.slice();
    var rateOnGrid = rateRows.some(function (row) { return Math.abs(row[0] - q.jRate) < 1e-9; });
    if (!rateOnGrid) {
      rateRows.push([q.jRate, r.jTotal, r.wTotal, r.diff, r.winner]);
      rateRows.sort(function (a, b) { return a[0] - b[0]; });
    }
    $("#rate-sub").textContent = "현재 전세대출 금리 " + pct(q.jRate) + " · 0.5%p 간격" + (rateOnGrid ? "" : " + 현재 금리 행 추가");
    $("#rate-body").innerHTML = rateRows.map(function (row) {
      var isNow = Math.abs(row[0] - q.jRate) < 1e-9;
      var d = row[3];
      return "<tr" + (isNow ? ' class="is-now"' : "") + ">" +
        "<td>" + Number(row[0]).toFixed(1) + "%" + (isNow ? '<span class="cmp-now">현재</span>' : "") + "</td>" +
        '<td class="num">' + manShort(row[1]) + "만</td>" +
        '<td class="num col-w">' + manShort(row[2]) + "만</td>" +
        '<td class="num">' + (d > 0 ? "+" : (d < 0 ? "−" : "")) + manShort(Math.abs(d)) + "만</td>" +
        "<td>" + (row[4] === "jeonse" ? "전세" : (row[4] === "wolse" ? "월세" : "동일")) + "</td></tr>";
    }).join("");

    /* 기간별 비교표 */
    $("#term-sub").textContent = "현재 입력 조건 그대로, 기간만 바꿔 비교 (중개보수는 1회)";
    $("#term-body").innerHTML = r.termRows.map(function (row) {
      var isNow = row[0] === N;
      var d = row[3];
      return "<tr" + (isNow ? ' class="is-now"' : "") + ">" +
        "<td>" + row[0] + "년" + (isNow ? '<span class="cmp-now">현재</span>' : "") + "</td>" +
        '<td class="num">' + manShort(row[1]) + "만</td>" +
        '<td class="num col-w">' + manShort(row[2]) + "만</td>" +
        '<td class="num">' + (d > 0 ? "+" : (d < 0 ? "−" : "")) + manShort(Math.abs(d)) + "만</td>" +
        "<td>" + (row[4] === "jeonse" ? "전세" : (row[4] === "wolse" ? "월세" : "동일")) + "</td></tr>";
    }).join("");

    syncYearSeg(N);
    lastSummary = buildSummary(r);
  }

  function kvRow(k, sub, v, cls) {
    return '<div class="kv__row"><span class="kv__k">' + k + (sub ? "<small>" + sub + "</small>" : "") +
      '</span><span class="' + (cls || "kv__v") + '">' + v + "</span></div>";
  }
  function kvRowSum(k, v) {
    return '<div class="kv__row kv__row--sum"><span class="kv__k">' + k + '</span><span class="kv__v">' + v + "</span></div>";
  }

  /* ---------- 해시 공유 (#z= / #u=) ---------- */
  function b64urlEncode(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    while (str.length % 4) str += "=";
    var bin = atob(str);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function sharePayload() {
    var q = normalize(readInputs());
    return { v: 1, y: q.years, r: q.returnRate, tx: q.taxOn ? 1 : 0, jd: q.jDeposit, jl: q.jLoan, jr: q.jRate,
      jt: q.jTerm, io: q.insOn ? 1 : 0, ir: q.insRate, jb: q.jBroker, jm: q.jMaint,
      wd: q.wDeposit, wr: q.wRent, wb: q.wBroker, wm: q.wMaint, c: q.creditRate };
  }
  function encodeShare(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream !== "undefined") {
      try {
        var cs = new CompressionStream("deflate-raw");
        var stream = new Blob([bytes]).stream().pipeThrough(cs);
        return new Response(stream).arrayBuffer().then(function (buf) {
          return "#z=" + b64urlEncode(new Uint8Array(buf));
        }).catch(function () { return "#u=" + b64urlEncode(bytes); });
      } catch (e) { /* 폴백 */ }
    }
    return Promise.resolve("#u=" + b64urlEncode(bytes));
  }
  function decodeShare(hash) {
    if (hash.indexOf("#z=") === 0) {
      if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("unsupported"));
      var comp = b64urlDecode(hash.slice(3));
      var ds = new DecompressionStream("deflate-raw");
      var stream = new Blob([comp]).stream().pipeThrough(ds);
      return new Response(stream).arrayBuffer().then(function (buf) {
        return JSON.parse(new TextDecoder().decode(buf));
      });
    }
    if (hash.indexOf("#u=") === 0) {
      return Promise.resolve(JSON.parse(new TextDecoder().decode(b64urlDecode(hash.slice(3)))));
    }
    return Promise.resolve(null);
  }
  function applyShare(p) {
    if (!p || typeof p !== "object") return false;
    var raw = {
      years: p.y, returnRate: p.r, taxOn: p.tx !== 0, jDeposit: p.jd, jLoan: p.jl, jRate: p.jr, jTerm: p.jt,
      insOn: p.io !== 0, insRate: p.ir, jBroker: p.jb, jMaint: p.jm,
      wDeposit: p.wd, wRent: p.wr, wBroker: p.wb, wMaint: p.wm, creditRate: p.c
    };
    writeInputs(raw);
    syncPresetChips(presetKeyOf(normalize(raw)));
    return true;
  }
  function presetKeyOf(q) {
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var p = normalize(PRESETS[keys[i]]);
      var same = true;
      Object.keys(p).forEach(function (k) { if (p[k] !== q[k]) same = false; });
      if (same) return keys[i];
    }
    return "";
  }

  var shareTimer = null;
  function scheduleShare() {
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      encodeShare(sharePayload()).then(function (hash) {
        var el = $("#url-share");
        if (!el) return;
        el.dataset.hash = hash;
        el.value = location.origin + location.pathname + hash;
        $("#url-len").textContent = String(el.value.length);
        try {
          history.replaceState(null, "", location.pathname + location.search + hash);
          $("#share-state").textContent = "주소창에 반영됨 — 이 주소를 북마크하거나 공유하세요.";
        } catch (e) { $("#share-state").textContent = "주소를 바꾸지 못했습니다 — 아래 링크를 복사하세요."; }
      });
    }, 160);
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var r = calc(readInputs());
    paint(r);
    scheduleShare();
  }
  var hasInput = false;

  function applyPreset(key) {
    if (!PRESETS[key]) return;
    writeInputs(PRESETS[key]);
    syncPresetChips(key);
    hasInput = true;
    render();
  }
  function clearPreset() { syncPresetChips(""); }

  function bind() {
    $$(".chips--presets .chip").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });

    $$('.seg[data-seg="years"] button').forEach(function (b) {
      b.addEventListener("click", function () {
        $("#in-years").value = b.getAttribute("data-years");
        clearPresetFormOnly();
        render();
      });
    });

    $$("#calc input").forEach(function (el) {
      var ev = (el.type === "checkbox" || el.tagName === "SELECT") ? "change" : "input";
      el.addEventListener(ev, function () {
        if (el.hasAttribute("data-comma")) commaField(el);
        if (el.id === "in-years") {
          var y = Math.round(clamp(rnd(numOf($("#in-years").value, 2)), 1, 10));
          if (String(y) !== String($("#in-years").value) && document.activeElement !== el) $("#in-years").value = String(y);
          syncYearSeg(y);
        }
        if (el.id === "in-j-loan") clampLoanField();
        clearPreset();
        render();
      });
    });
    $$("#calc select").forEach(function (el) {
      el.addEventListener("change", function () { clearPreset(); render(); });
    });

    /* 중개보수 상한 자동 계산 */
    var bj = $("#btn-j-broker");
    if (bj) bj.addEventListener("click", function () {
      var dep = numOf(String($("#in-j-deposit").value).replace(/,/g, ""), 0);
      var cap = brokerCap(dep, 0);
      $("#in-j-broker").value = fmtInputAmount(cap);
      clearPreset();
      render();
      toast("전세 중개보수 상한 " + manWon(cap * MAN) + "을 입력했습니다. (부가세 별도)");
    });
    var bw = $("#btn-w-broker");
    if (bw) bw.addEventListener("click", function () {
      var dep = numOf(String($("#in-w-deposit").value).replace(/,/g, ""), 0);
      var rent = numOf(String($("#in-w-rent").value).replace(/,/g, ""), 0);
      var cap = brokerCap(dep, rent);
      $("#in-w-broker").value = fmtInputAmount(cap);
      clearPreset();
      render();
      toast("월세 중개보수 상한 " + manWon(cap * MAN) + "을 입력했습니다. (부가세 별도)");
    });

    /* 결과 요약 복사 */
    $("#btn-copy").addEventListener("click", function () {
      copyText(lastSummary, "결과 요약을 복사했습니다.");
    });
    $("#btn-copy-url").addEventListener("click", function () {
      var el = $("#url-share");
      if (!el.value) { toast("공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요."); return; }
      copyText(el.value, "공유 링크를 복사했습니다.");
    });
  }

  function clearPresetFormOnly() { syncPresetChips(""); }
  function clampLoanField() {
    var dep = numOf(String($("#in-j-deposit").value).replace(/,/g, ""), 0);
    var loan = numOf(String($("#in-j-loan").value).replace(/,/g, ""), 0);
    if (loan > dep && dep > 0) $("#in-j-loan").value = fmtInputAmount(dep);
  }

  function init() {
    bind();
    var hash = location.hash || "";
    if (hash.indexOf("#z=") === 0 || hash.indexOf("#u=") === 0) {
      decodeShare(hash).then(function (p) {
        if (applyShare(p)) {
          $("#share-state").textContent = "공유 링크에서 조건을 불러왔습니다.";
          $("#share-banner").hidden = false;
        }
      }).catch(function () { /* 잘못된 링크는 기본값 */ }).then(function () {
        writeInputs(readInputs());
        render();
      });
    } else {
      writeInputs(PRESETS.p1);
      syncPresetChips("p1");
      render();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
