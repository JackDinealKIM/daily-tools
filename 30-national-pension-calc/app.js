/* 2026 국민연금 예상 수령액 & 조기·연기연금 손익분기 계산기 — 100% 브라우저 로컬 계산
   근거
     · 국민연금법 제51조(기본연금액): 2026년 이후 가입분 계수 1.29(소득대체율 43%), 20년 초과 1년마다 5% 가산
     · 국민연금법 제63조(지급률): 가입기간 10년 50%, 1년마다 5%p 가산 → 20년 100%
     · 국민연금법 제61조제2항·제66조: 조기노령연금 1개월 0.5% 감액(연 6%, 최대 5년 30%)
     · 국민연금법 제62조·법률 제11143호 부칙: 연기연금 1개월 0.6% 가산(연 7.2%, 최대 5년 36%), 부분연기 50~90%
     · 2026년 A값 3,193,511원 (국민연금공단 2026년 적용 A값)
     · 2026년 부양가족연금: 배우자 월 25,550원(연 306,630원), 자녀·부모 1인당 월 17,030원(연 204,360원)
     · 2026.7.1.~2027.6.30. 기준소득월액 하한 410,000원·상한 6,590,000원 (직전 400,000/6,370,000)
     · 2026년 연금보험료율 9.5% (근로자 4.75% + 사용자 4.75%), 2026.1.1. 시행 국민연금법 개정
     · 2026.6.17. 시행 소득활동 감액 개선: A값+200만 원(5,193,511원) 미만이면 감액 없음
   금액은 모두 원 단위 정수이며 원 미만은 버린다. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var NP = {};

  /* ---------------------------------------------------------------- 기준값 */
  NP.A_VALUE = 3193511;
  NP.COEF_PAST = 1245;      /* 2025년 가입분 계수 1.245 (2008~2024년은 1.5~1.26) */
  NP.COEF_NOW = 1290;       /* 2026년 이후 가입분 계수 1.29 (소득대체율 43%) */
  NP.B_MIN = 410000;
  NP.B_MAX = 6590000;
  NP.SPOUSE_M = 25550;
  NP.FAMILY_M = 17030;
  NP.EARLY_PM = 5;          /* 0.5% / 월 (1000분율) */
  NP.DEFER_PM = 6;          /* 0.6% / 월 (1000분율) */
  NP.CONTRIB_RATE = 95;     /* 9.5% (1000분율) */
  NP.WORKER_RATE = 475;     /* 4.75% (10000분율) */
  NP.HORIZON_M = 1440;      /* 120세까지 */
  NP.YMAX = 120;
  NP.TABLE_AGES = [60, 65, 70, 75, 80, 85, 90, 95];

  function nn(v) {
    if (typeof v === "number") return (!isFinite(v) || v < 0) ? 0 : Math.floor(v);
    var n = Math.floor(Number(String(v == null ? "" : v).replace(/[^0-9]/g, "")));
    return (!isFinite(n) || n < 0) ? 0 : n;
  }

  /* 지급개시연령 — 출생연도별 */
  NP.normalAge = function (birthYear) {
    var by = nn(birthYear);
    if (by <= 0) return 65;
    if (by <= 1952) return 60;
    if (by <= 1956) return 61;
    if (by <= 1960) return 62;
    if (by <= 1964) return 63;
    if (by <= 1968) return 64;
    return 65;
  };

  /* 출산크레딧 개월 — 2026년 개정: 첫째 12, 둘째 12, 셋째부터 1명당 18 (상한 없음) */
  NP.creditMonths = function (children) {
    var n = nn(children), m = 0;
    for (var i = 1; i <= n; i++) m += (i <= 2 ? 12 : 18);
    return m;
  };

  /* 기준소득월액 B — 천원 미만 절사, 2026.7~2027.6 고시 하한·상한 적용. 소득 0이면 0 */
  NP.basisIncome = function (income) {
    var inc = nn(income);
    if (inc <= 0) return 0;
    var b = Math.floor(inc / 1000) * 1000;
    if (b < NP.B_MIN) b = NP.B_MIN;
    if (b > NP.B_MAX) b = NP.B_MAX;
    return b;
  };

  /* ---------------------------------------------------------------- 모드 A: 예상 수령액 */
  NP.estimate = function (p) {
    var by = nn(p.birthYear);
    if (by < 1900) by = 1900;
    if (by > 2030) by = 2030;
    var B = NP.basisIncome(p.income);
    var mPast = 12 * nn(p.pastYears);
    var mFuture = 12 * nn(p.futureYears);
    var cc = NP.creditMonths(p.children);
    var cm = Math.min(12, nn(p.military));
    var P = mPast + mFuture + cc + cm;
    var na = NP.normalAge(by);
    var eligible = P >= 120;
    var n = Math.max(0, P - 240);

    var A = BigInt(NP.A_VALUE), bb = BigInt(B);
    var NumS = 2n * BigInt(NP.COEF_PAST) * (A + bb) * BigInt(mPast)
             + 2n * BigInt(NP.COEF_NOW) * (A + bb) * BigInt(mFuture)
             + 2n * BigInt(NP.COEF_NOW) * (2n * A) * BigInt(cc)
             + BigInt(NP.COEF_NOW) * 3n * A * BigInt(cm);

    var baseMonthly = 0;
    if (eligible && P > 0) {
      var num, den;
      if (P >= 240) {
        num = NumS * BigInt(240 + n);
        den = 2000n * BigInt(P) * 240n * 12n;
      } else {
        num = NumS * 240n * BigInt(P);
        den = 2000n * BigInt(P) * 240n * 240n * 12n;
      }
      baseMonthly = Number(num / den);
    }

    var depMonthly = (p.spouse ? NP.SPOUSE_M : 0)
      + (nn(p.depChildren) + nn(p.depParents)) * NP.FAMILY_M;
    var monthly = eligible ? baseMonthly + depMonthly : 0;

    var premiumTotal = Math.floor(B * NP.CONTRIB_RATE / 1000);
    var premiumWorker = Math.floor(B * NP.WORKER_RATE / 10000);
    var premiumEmployer = premiumTotal - premiumWorker;

    return {
      birthYear: by, normalAge: na, B: B,
      mPast: mPast, mFuture: mFuture, creditChild: cc, creditMil: cm,
      P: P, n: n, eligible: eligible,
      baseMonthly: baseMonthly, depMonthly: depMonthly, monthly: monthly,
      premiumTotal: premiumTotal, premiumWorker: premiumWorker, premiumEmployer: premiumEmployer
    };
  };

  /* ---------------------------------------------------------------- 모드 B: 조기·정상·연기 비교 */
  NP.compare = function (p) {
    var by = nn(p.birthYear);
    if (by < 1900) by = 1900;
    if (by > 2030) by = 2030;
    var N = NP.normalAge(by);
    var startN = 12 * N;
    var base = nn(p.base);
    if (base > 100000000) base = 100000000;
    var dep = nn(p.depMonthly);

    var ey = nn(p.earlyYears); if (ey > 5) ey = 5;
    var mE = 12 * ey;
    var dy = nn(p.deferYears); if (dy > 5) dy = 5;
    var kD = 12 * dy;
    var ratio = nn(p.deferRatio);
    if (ratio <= 0) ratio = 100;
    if (ratio > 100) ratio = 100;
    if (ratio < 50) ratio = 50;
    var r10 = nn(p.discount10); if (r10 > 50) r10 = 50;

    var normalMonthly = base + dep;
    var earlyBase = mE > 0 ? Math.floor(base * (1000 - NP.EARLY_PM * mE) / 1000) : base;
    var earlyMonthly = earlyBase + dep;
    var earlyStart = startN - mE;

    var D = Math.floor(base * ratio / 100);
    var nonD = base - D;
    var deferredBase = nonD + Math.floor(D * (1000 + NP.DEFER_PM * kD) / 1000);
    var deferDuring = ratio === 100 ? 0 : (nonD + dep);
    var deferAfter = deferredBase + dep;
    var deferStart = startN + kD;

    /* 손익분기·누적표는 월액을 1/100000원 단위의 정확한 유리수(정수 스케일)로 쌓아
       원 미만 절사로 역전 달이 한 달씩 흔들리지 않게 한다. */
    var SC = 100000n;
    var bB = BigInt(base), dB = BigInt(dep);
    var normalS = bB * SC + dB * SC;
    var earlyS = mE > 0 ? (bB * BigInt(1000 - NP.EARLY_PM * mE) * 100n + dB * SC) : normalS;
    var deferDuringS = ratio === 100 ? 0n : (bB * BigInt(100 - ratio) * 1000n + dB * SC);
    var deferAfterS = bB * BigInt(100 - ratio) * 1000n
      + bB * BigInt(ratio) * BigInt(1000 + NP.DEFER_PM * kD) + dB * SC;

    function payEarly(t) {
      if (mE <= 0) return t >= startN ? normalS : 0n;
      return t >= earlyStart ? earlyS : 0n;
    }
    function payNormal(t) {
      return t >= startN ? normalS : 0n;
    }
    function payDefer(t) {
      if (kD <= 0) return t >= startN ? normalS : 0n;
      if (t < startN) return 0n;
      if (t < deferStart) return deferDuringS;
      return deferAfterS;
    }

    /* 연 단위 지수할인 — 1000^y × (1000+r10)^(120−y) (정수) */
    var pow1000 = [1n], powd = [1n];
    var i;
    for (i = 1; i <= NP.YMAX; i++) {
      pow1000[i] = pow1000[i - 1] * 1000n;
      powd[i] = powd[i - 1] * (1000n + BigInt(r10));
    }
    var fac = [];
    for (i = 0; i <= NP.YMAX; i++) fac[i] = pow1000[i] * powd[NP.YMAX - i];

    var cE = 0n, cN = 0n, cD = 0n;
    var rawE = 0n, rawN = 0n, rawD = 0n;
    var beEN = null, beDN = null, beED = null;
    var enLead = false, dnLead = false, edLead = false;
    var rows = [];
    var ageIdx = 0;

    for (var t = 0; t < NP.HORIZON_M; t++) {
      var pe = payEarly(t), pn = payNormal(t), pd = payDefer(t);
      var f = fac[Math.floor(t / 12)];
      cE += pe * f;
      cN += pn * f;
      cD += pd * f;
      rawE += pe; rawN += pn; rawD += pd;

      if (mE > 0) {
        if (cE > cN) enLead = true;
        else if (enLead && cN > cE && beEN === null) beEN = t;
      }
      if (kD > 0) {
        if (cN > cD) dnLead = true;
        else if (dnLead && cD > cN && beDN === null) beDN = t;
      }
      if (mE > 0 && kD > 0) {
        if (cE > cD) edLead = true;
        else if (edLead && cD > cE && beED === null) beED = t;
      }

      if (ageIdx < NP.TABLE_AGES.length && t === 12 * (NP.TABLE_AGES[ageIdx] + 1) - 1) {
        rows.push({
          age: NP.TABLE_AGES[ageIdx],
          early: mE > 0 ? Number(rawE / SC) : null,
          normal: Number(rawN / SC),
          defer: kD > 0 ? Number(rawD / SC) : null
        });
        ageIdx++;
      }
    }

    return {
      normalAge: N, startN: startN, base: base, dep: dep,
      normalMonthly: normalMonthly,
      earlyYears: ey, mE: mE, earlyBase: earlyBase, earlyMonthly: earlyMonthly, earlyStart: earlyStart,
      deferYears: dy, kD: kD, deferStart: deferStart, deferDuring: deferDuring,
      deferAfter: deferAfter, deferRatio: ratio,
      discount10: r10,
      beEarlyNormal: beEN, beDeferNormal: beDN, beEarlyDefer: beED,
      rows: rows
    };
  };

  NP.ageText = function (monthIndex) {
    if (monthIndex === null || monthIndex === undefined) return null;
    var y = Math.floor(monthIndex / 12), m = monthIndex % 12;
    return m ? ("만 " + y + "세 " + m + "개월") : ("만 " + y + "세");
  };

  /* ================================================================ 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function won(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ko-KR");
  }
  function shortWon(v) {
    v = Math.round(Number(v) || 0);
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000), man = Math.floor((v % 100000000) / 10000);
      return eok + "억" + (man ? " " + won(man) + "만" : "");
    }
    return won(Math.floor(v / 10000)) + "만";
  }
  function num(v) {
    var n = Math.floor(Number(String(v).replace(/[^0-9]/g, "")));
    return isFinite(n) ? n : 0;
  }
  function comma(el) {
    var v = num(el.value);
    el.value = v ? won(v) : "";
  }
  function val(sel) {
    var el = $(sel);
    return el ? num(el.value) : 0;
  }
  function checked(sel) {
    var el = $(sel);
    return !!(el && el.checked);
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function setText(sel, text) {
    var el = $(sel);
    if (el) el.textContent = text;
  }
  function setHTML(sel, html) {
    var el = $(sel);
    if (el) el.innerHTML = html;
  }
  function monthsText(m) {
    var y = Math.floor(m / 12), r = m % 12;
    return y + "년" + (r ? " " + r + "개월" : "");
  }
  function pctText(x) {
    var v = Math.round(x * 10) / 10;
    return (Number.isInteger(v) ? v : v.toFixed(1)) + "%";
  }

  /* ---------------------------------------------------------------- 입력 읽기 */
  var cmpManual = false;

  function readA() {
    return {
      birthYear: val("#a-birth"),
      income: val("#a-income"),
      pastYears: val("#a-past"),
      futureYears: val("#a-future"),
      children: val("#a-children"),
      military: num(($("#a-mil") || {}).value || 0),
      spouse: checked("#a-spouse"),
      depChildren: val("#a-depchild"),
      depParents: val("#a-depparent")
    };
  }

  function depMonthlyFromA() {
    return (checked("#a-spouse") ? NP.SPOUSE_M : 0)
      + (val("#a-depchild") + val("#a-depparent")) * NP.FAMILY_M;
  }

  function readC() {
    return {
      birthYear: val("#c-birth"),
      base: val("#c-base"),
      depMonthly: depMonthlyFromA(),
      earlyYears: num(($("#c-early") || {}).value || 0),
      deferYears: num(($("#c-defer") || {}).value || 0),
      deferRatio: num(($("#c-ratio") || {}).value || 100),
      discount10: num(($("#c-discount") || {}).value || 0)
    };
  }

  /* ---------------------------------------------------------------- 렌더: 모드 A */
  var lastEstimate = null;

  function renderA() {
    var p = readA();
    var r = NP.estimate(p);
    lastEstimate = r;

    var na = r.normalAge;
    var big = $("#a-total");
    if (big) big.innerHTML = r.eligible ? (won(r.monthly) + '<small>원 / 월</small>') : ('0<small>원 / 월</small>');

    var sub = $("#a-sub");
    if (sub) {
      if (!r.eligible) {
        sub.innerHTML = "<b>가입기간이 10년(" + won(r.P) + "개월)에 못 미칩니다.</b> 노령연금 대신 반환일시금 대상입니다. 가입기간을 10년 이상으로 늘려 보세요.";
      } else {
        sub.innerHTML = "만 " + na + "세부터 평생 · 기본연금액 <b>" + won(r.baseMonthly) + "원</b> + 부양가족연금 <b>" +
          won(r.depMonthly) + "원</b> <span style=\"color:var(--faint)\">· 정상 지급개시연령 만 " + na + "세 (" + r.birthYear + "년생)</span>";
      }
    }

    var kv = $("#a-kv");
    if (kv) {
      var clamped = "";
      if (r.B > 0 && nn(p.income) < NP.B_MIN) clamped = "하한 41만 원 적용";
      if (nn(p.income) > NP.B_MAX) clamped = "상한 659만 원 적용";
      var incNote = nn(p.income) > 0 ? ("월 소득 " + won(p.income) + "원" + (clamped ? " → " + clamped : "")) : "소득 0원";
      var creditTotal = r.creditChild + r.creditMil;
      var payFactorPct = r.P >= 240 ? 100 : (r.P / 240 * 100);
      var overPct = r.n > 0 ? (5 * r.n / 12) : 0;
      var rows = [
        ["A값 (2026년)", "전체 가입자 3년 평균소득월액", won(NP.A_VALUE) + "원"],
        ["B값 (기준소득월액)", incNote, won(r.B) + "원"],
        ["가입기간", "2025년까지 " + (r.mPast / 12) + "년 · 2026년 이후 " + (r.mFuture / 12) + "년 · 크레딧 " + creditTotal + "개월",
          monthsText(r.P) + " (" + won(r.P) + "개월)"],
        ["지급률 (가입기간 비율)", r.P >= 240 ? "20년 이상 100%" : (r.P >= 120 ? "10년 50% + 1년마다 5%p" : "10년 미만 — 노령연금 없음"),
          pctText(payFactorPct)],
        ["20년 초과 가산", r.n > 0 ? ("20년 초과 " + r.n + "개월 × 연 5%") : "20년 이하 — 해당 없음",
          r.n > 0 ? ("+" + pctText(overPct)) : "0%"],
        ["기본연금액 (부양가족 제외)", "정상 수령 기준 월액", won(r.baseMonthly) + "원"],
        ["부양가족연금", "배우자 " + (p.spouse ? "1명" : "0명") + " · 자녀 " + nn(p.depChildren) + "명 · 부모 " + nn(p.depParents) + "명",
          won(r.depMonthly) + "원"]
      ];
      var html = "";
      for (var i = 0; i < rows.length; i++) {
        html += '<div class="kv__row"><span class="kv__k">' + esc(rows[i][0]) +
          "<small>" + esc(rows[i][1]) + '</small></span><span class="kv__v">' + esc(rows[i][2]) + "</span></div>";
      }
      html += '<div class="kv__row kv__row--sum"><span class="kv__k">합계 월 연금액<small>만 ' + na + '세부터 평생</small></span>' +
        '<span class="kv__v">' + (r.eligible ? won(r.monthly) + "원" : "0원") + "</span></div>";
      html += '<div class="kv__row"><span class="kv__k">2026년 연금보험료 (참고)<small>기준소득월액 ' + won(r.B) + "원 × 9.5% · 직장인 본인 4.75%</small></span>" +
        '<span class="kv__v">' + won(r.premiumTotal) + "원</span></div>";
      kv.innerHTML = html;
    }

    var notes = $("#a-notes");
    if (notes) {
      notes.textContent = "가정: 2026년 A값 " + won(NP.A_VALUE) + "원을 기준으로 하고, 현재 월 소득이 물가상승률만큼 올라 실질 B값이 그대로라고 봤습니다. " +
        "2025년까지 가입기간은 2025년 계수 1.245, 2026년 이후 가입기간은 1.29(소득대체율 43%)를 일괄 적용했습니다(2008~2024년 계수는 1.5~1.26이라 실제 연금액은 이보다 클 수 있습니다). " +
        "출산크레딧은 (A+A), 군복무크레딧은 (A+½A) 기준 소득으로 넣었고, 2026년 개정 규정(첫째부터 12개월·군복무 최대 12개월)을 따랐습니다. 실제 금액은 공단 '내 연금 알아보기'와 1355에서 확인하세요.";
    }

    /* ② 탭 금액 자동 반영 (직접 입력 전까지) */
    if (!cmpManual) {
      var cb = $("#c-base");
      if (cb) cb.value = r.eligible && r.baseMonthly > 0 ? won(r.baseMonthly) : "";
      var stat = $("#c-base-state");
      if (stat) stat.textContent = "① 탭 계산값 자동 반영 중";
    }

    var btn = $("#a-copy");
    if (btn) {
      btn.dataset.summary = [
        "[2026 국민연금 예상 수령액]",
        r.birthYear + "년생 · 정상 지급개시연령 만 " + na + "세",
        "가입기간 " + monthsText(r.P) + " (A값 " + won(NP.A_VALUE) + "원 · B값 " + won(r.B) + "원)",
        "예상 월 연금액 " + won(r.monthly) + "원 (기본연금액 " + won(r.baseMonthly) + "원 + 부양가족연금 " + won(r.depMonthly) + "원)",
        "2026년 연금보험료 " + won(r.premiumTotal) + "원 (직장인 본인 " + won(r.premiumWorker) + "원)",
        "참고용 추정치 · 2026년 기준 · https://jackdinealkim.github.io/daily-tools/30-national-pension-calc/"
      ].join("\n");
    }
  }

  /* ---------------------------------------------------------------- 렌더: 모드 B */
  function beText(monthIndex, available) {
    if (!available) return "—";
    if (monthIndex === null || monthIndex === undefined) return "100세 이후 (역전 없음)";
    return NP.ageText(monthIndex);
  }

  function renderC() {
    var p = readC();
    var o = NP.compare(p);

    var big = $("#c-normal-total");
    if (big) big.innerHTML = won(o.normalMonthly) + '<small>원 / 월</small>';
    var sub = $("#c-normal-sub");
    if (sub) {
      sub.innerHTML = "만 " + o.normalAge + "세부터 · 기본연금액 <b>" + won(o.base) + "원</b> + 부양가족연금 <b>" +
        won(o.dep) + "원</b>";
    }
    var ageNote = $("#c-age-note");
    if (ageNote) ageNote.textContent = "만 " + o.normalAge + "세 (" + nn(p.birthYear) + "년생)";

    var earlyOn = o.mE > 0;
    var deferOn = o.kD > 0;

    /* 카드 3장 */
    var ec = $("#c-card-early"), nc = $("#c-card-norm"), dc = $("#c-card-defer");
    if (ec) ec.className = "cmp3__col" + (earlyOn ? "" : " is-off");
    if (dc) dc.className = "cmp3__col" + (deferOn ? "" : " is-off");

    setText("#c-early-start", earlyOn ? ("만 " + (o.normalAge - o.earlyYears) + "세부터") : "비교 안 함");
    setHTML("#c-early-m", earlyOn ? (won(o.earlyMonthly) + "<small>원</small>") : "—");
    setText("#c-early-pct", earlyOn ? "정상 대비 " + pctText((1 - NP.EARLY_PM * o.mE / 1000) * 100) + " (기본연금액 기준)" : "① 탭에서 조기 수령을 고르면 비교합니다");
    setText("#c-early-tag", earlyOn ? ("기본연금액 " + pctText(100 - NP.EARLY_PM * o.mE / 10) + " · 부양가족연금은 그대로") : "");

    setText("#c-norm-start", "만 " + o.normalAge + "세부터");
    setHTML("#c-norm-m", won(o.normalMonthly) + "<small>원</small>");
    setText("#c-norm-pct", "기준 100%");
    setText("#c-norm-tag", "정상 수령");

    setText("#c-def-start", deferOn ? ("만 " + (o.normalAge + o.deferYears) + "세부터") : "비교 안 함");
    setHTML("#c-def-m", deferOn ? (won(o.deferAfter) + "<small>원</small>") : "—");
    setText("#c-def-pct", deferOn ? ("연기한 몫에 " + pctText(NP.DEFER_PM * o.kD / 10) + " 가산" + (o.deferRatio < 100 ? " (" + o.deferRatio + "%만 연기)" : " (전부 연기)")) : "① 탭에서 연기 수령을 고르면 비교합니다");
    setText("#c-def-tag", deferOn ? ("연기 기간 중 월 " + won(o.deferDuring) + "원") : "");

    /* 손익분기 */
    var kv = $("#c-kv");
    if (kv) {
      var be1 = beText(o.beEarlyNormal, earlyOn);
      var be2 = beText(o.beDeferNormal, deferOn);
      var be3 = beText(o.beEarlyDefer, earlyOn && deferOn);
      var note1 = earlyOn && o.beEarlyNormal !== null ? ("정상 수령 후 " + monthsText(o.beEarlyNormal - o.startN)) : "";
      var note2 = deferOn && o.beDeferNormal !== null ? ("정상 수령 후 " + monthsText(o.beDeferNormal - o.startN)) : "";
      var note3 = (earlyOn && deferOn && o.beEarlyDefer !== null) ? ("연기 수령 후 " + monthsText(Math.max(0, o.beEarlyDefer - o.deferStart))) : "";
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">조기 vs 정상 — 역전 나이<small>' + esc(note1 || "조기 수령을 켜면 계산합니다") + '</small></span><span class="kv__v">' + esc(be1) + "</span></div>" +
        '<div class="kv__row"><span class="kv__k">연기 vs 정상 — 역전 나이<small>' + esc(note2 || "연기 수령을 켜면 계산합니다") + '</small></span><span class="kv__v">' + esc(be2) + "</span></div>" +
        '<div class="kv__row kv__row--sum"><span class="kv__k">조기 vs 연기 — 역전 나이<small>' + esc(note3 || "조기와 연기를 모두 켜면 계산합니다") + '</small></span><span class="kv__v">' + esc(be3) + "</span></div>";
    }

    /* 연령대별 누적 수령액 표 */
    var tb = $("#c-tbody");
    if (tb) {
      var html = "";
      for (var i = 0; i < o.rows.length; i++) {
        var row = o.rows[i];
        var vals = [row.early, row.normal, row.defer];
        var best = -1, bestV = -1;
        for (var j = 0; j < 3; j++) {
          if (vals[j] !== null && vals[j] > bestV) { bestV = vals[j]; best = j; }
        }
        html += "<tr><td>만 " + row.age + "세</td>";
        for (var k = 0; k < 3; k++) {
          if (vals[k] === null || vals[k] === 0) {
            html += '<td class="num">—</td>';
          } else {
            html += '<td class="num' + (k === best ? " is-win" : "") + '" title="' + won(vals[k]) + '원">' + shortWon(vals[k]) + "</td>";
          }
        }
        html += "</tr>";
      }
      tb.innerHTML = html;
    }

    var noteEl = $("#c-note");
    if (noteEl) {
      var dr = o.discount10 / 10;
      noteEl.textContent = "표는 명목 누계(만 " + o.normalAge + "세 생일부터 " + (o.rows[0].age + 1) + "세 생일 전까지 받은 금액을 포함)이고, 손익분기 나이는 " +
        (o.discount10 === 0 ? "할인율 0%의 단순 명목 합계" : "연 " + dr + "% 할인율을 반영한 누적액") +
        "으로 처음 뒤집히는 달입니다. 부양가족연금은 조기 감액·연기 가산 대상이 아니어서 그대로 더했습니다.";
    }

    var btn = $("#c-copy");
    if (btn) {
      var lines = ["[2026 국민연금 조기·연기 손익분기]",
        "정상 수령(만 " + o.normalAge + "세): 월 " + won(o.normalMonthly) + "원 (기본 " + won(o.base) + " + 부양가족 " + won(o.dep) + ")"];
      if (earlyOn) lines.push("조기 " + o.earlyYears + "년(만 " + (o.normalAge - o.earlyYears) + "세): 월 " + won(o.earlyMonthly) + "원 (정상 대비 " + pctText((1 - NP.EARLY_PM * o.mE / 1000) * 100) + ")");
      if (deferOn) lines.push("연기 " + o.deferYears + "년(만 " + (o.normalAge + o.deferYears) + "세" + (o.deferRatio < 100 ? ", " + o.deferRatio + "%만 연기" : "") + "): 월 " + won(o.deferAfter) + "원 (연기 중 월 " + won(o.deferDuring) + "원)");
      lines.push("손익분기 — 조기 vs 정상 " + beText(o.beEarlyNormal, earlyOn) + " / 연기 vs 정상 " + beText(o.beDeferNormal, deferOn) + " / 조기 vs 연기 " + beText(o.beEarlyDefer, earlyOn && deferOn));
      lines.push("할인율 연 " + (o.discount10 / 10) + "% · 참고용 추정치 · https://jackdinealkim.github.io/daily-tools/30-national-pension-calc/");
      btn.dataset.summary = lines.join("\n");
    }
  }

  /* ---------------------------------------------------------------- 프리셋 */
  function setVal(sel, v) {
    var el = $(sel);
    if (!el) return;
    el.value = v ? won(v) : "";
  }
  function setSel(sel, v) {
    var el = $(sel);
    if (el) el.value = String(v);
  }
  function setChk(sel, on) {
    var el = $(sel);
    if (el) el.checked = !!on;
  }

  var PRESETS = {
    p1: {
      tab: "a",
      apply: function () {
        setVal("#a-birth", 1990); setVal("#c-birth", 1990);
        setVal("#a-income", 3500000); setVal("#a-past", 6); setVal("#a-future", 24);
        setVal("#a-children", 0); setSel("#a-mil", 0); setChk("#a-spouse", false);
        setVal("#a-depchild", 0); setVal("#a-depparent", 0);
        cmpManual = false;
      }
    },
    p2: {
      tab: "a",
      apply: function () {
        setVal("#a-birth", 1980); setVal("#c-birth", 1980);
        setVal("#a-income", 4000000); setVal("#a-past", 10); setVal("#a-future", 15);
        setVal("#a-children", 0); setSel("#a-mil", 0); setChk("#a-spouse", false);
        setVal("#a-depchild", 0); setVal("#a-depparent", 0);
        cmpManual = false;
      }
    },
    p3: {
      tab: "a",
      apply: function () {
        setVal("#a-birth", 1972); setVal("#c-birth", 1972);
        setVal("#a-income", 3000000); setVal("#a-past", 12); setVal("#a-future", 10);
        setVal("#a-children", 0); setSel("#a-mil", 0); setChk("#a-spouse", true);
        setVal("#a-depchild", 0); setVal("#a-depparent", 0);
        cmpManual = false;
      }
    },
    p4: {
      tab: "a",
      apply: function () {
        setVal("#a-birth", 1964); setVal("#c-birth", 1964);
        setVal("#a-income", 2500000); setVal("#a-past", 20); setVal("#a-future", 0);
        setVal("#a-children", 0); setSel("#a-mil", 0); setChk("#a-spouse", false);
        setVal("#a-depchild", 0); setVal("#a-depparent", 0);
        cmpManual = false;
      }
    },
    p5: {
      tab: "b",
      apply: function () {
        setVal("#a-birth", 1990); setVal("#c-birth", 1990);
        setChk("#a-spouse", false); setVal("#a-depchild", 0); setVal("#a-depparent", 0);
        setVal("#c-base", 1200000); cmpManual = true;
        setSel("#c-early", 5); setSel("#c-defer", 5); setSel("#c-ratio", 100); setSel("#c-discount", 0);
      }
    }
  };

  /* ---------------------------------------------------------------- 탭 */
  function showTab(key) {
    $$(".tab").forEach(function (b) {
      var on = b.dataset.pane === key;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    $$(".pane").forEach(function (pane) {
      pane.hidden = pane.id !== "pane-" + key;
    });
  }

  /* ---------------------------------------------------------------- 초기화 */
  function renderAll() {
    renderA();
    renderC();
    var st = $("#c-base-state");
    if (st) st.textContent = cmpManual ? "직접 입력값 사용 중" : "① 탭 계산값 자동 반영 중";
  }

  document.addEventListener("DOMContentLoaded", function () {
    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { showTab(b.dataset.pane); });
    });
    $$(".chip[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        var pr = PRESETS[b.dataset.preset];
        if (!pr) return;
        pr.apply();
        showTab(pr.tab);
        renderAll();
        $$(".chip[data-preset]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        var ws = $("#calc");
        if (window.innerWidth <= 900) {
          var out = $("#pane-" + pr.tab + " .calc__out");
          if (out) {
            setTimeout(function () { out.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
            return;
          }
        }
        if (ws) ws.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    $$("input.ipt--num").forEach(function (el) {
      el.addEventListener("input", function () {
        if (this.id === "c-base") { cmpManual = true; }
        comma(this);
        renderAll();
      });
      el.addEventListener("blur", function () { comma(this); renderAll(); });
    });
    $$("input[type=checkbox]").forEach(function (el) {
      el.addEventListener("change", renderAll);
    });
    $$("select").forEach(function (el) {
      el.addEventListener("change", renderAll);
    });

    /* 출생연도 — 두 탭 동기화 */
    ["a-birth", "c-birth"].forEach(function (id) {
      var el = $("#" + id);
      if (!el) return;
      el.addEventListener("input", function () {
        var other = $("#" + (id === "a-birth" ? "c-birth" : "a-birth"));
        if (other && other.value !== this.value) other.value = this.value;
        renderAll();
      });
    });

    /* ① → ② 금액 넘기기 */
    var toCmp = $("#a-to-cmp");
    if (toCmp) {
      toCmp.addEventListener("click", function () {
        cmpManual = false;
        renderAll();
        showTab("b");
        var out = $("#pane-b .calc__out");
        if (out && window.innerWidth <= 900) out.scrollIntoView({ behavior: "smooth", block: "start" });
        else if ($("#calc")) $("#calc").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    /* ② 금액 되돌리기(자동 반영으로 복귀) */
    var resetBase = $("#c-base-reset");
    if (resetBase) {
      resetBase.addEventListener("click", function () {
        cmpManual = false;
        renderAll();
      });
    }

    /* 복사 버튼 */
    function bindCopy(sel) {
      var btn = $(sel);
      if (!btn) return;
      btn.addEventListener("click", function () {
        var text = btn.dataset.summary || "";
        var done = function () {
          var old = btn.textContent;
          btn.textContent = "복사됨";
          setTimeout(function () { btn.textContent = old; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
        } else {
          fallbackCopy(text, done);
        }
      });
    }
    function fallbackCopy(text, done) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
    bindCopy("#a-copy");
    bindCopy("#c-copy");

    renderAll();
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__NP = {
    constants: {
      A_VALUE: NP.A_VALUE, COEF_PAST: NP.COEF_PAST, COEF_NOW: NP.COEF_NOW,
      B_MIN: NP.B_MIN, B_MAX: NP.B_MAX, SPOUSE_M: NP.SPOUSE_M, FAMILY_M: NP.FAMILY_M,
      EARLY_PM: NP.EARLY_PM, DEFER_PM: NP.DEFER_PM, CONTRIB_RATE: NP.CONTRIB_RATE,
      WORKER_RATE: NP.WORKER_RATE, HORIZON_M: NP.HORIZON_M, TABLE_AGES: NP.TABLE_AGES
    },
    normalAge: NP.normalAge,
    creditMonths: NP.creditMonths,
    basisIncome: NP.basisIncome,
    estimate: NP.estimate,
    compare: NP.compare,
    ageText: NP.ageText
  };
})();
