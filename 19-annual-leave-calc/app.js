/* 2026 연차 계산기 — 입사일·회계연도 기준 발생일수 & 미사용 연차수당
   100% 브라우저 로컬 처리. 근로기준법 제60조·제61조 기준. */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ 날짜 */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function mk(y, m, d) {
    var t = Date.UTC(y, m - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: m, d: d, t: t };
  }
  function parseYMD(s) {
    if (!s) return null;
    var p = String(s).split("-");
    if (p.length !== 3) return null;
    var y = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return null;
    return mk(y, m, d);
  }
  function lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function addMonths(o, n) {
    var y = o.y, m = o.m + n;
    y += Math.floor((m - 1) / 12);
    m = ((m - 1) % 12 + 12) % 12 + 1;
    return mk(y, m, Math.min(o.d, lastDay(y, m)));
  }
  function addYears(o, n) {
    var y = o.y + n;
    return mk(y, o.m, Math.min(o.d, lastDay(y, o.m)));
  }
  function dayDiff(a, b) { return Math.round((b.t - a.t) / 86400000); }
  function daysIncl(a, b) { return dayDiff(a, b) + 1; }
  function ymd(o) { return o.y + "." + pad2(o.m) + "." + pad2(o.d); }
  function ymdInput(o) { return o.y + "-" + pad2(o.m) + "-" + pad2(o.d); }

  function monthsBetween(join, base, cap) {
    var n = 0;
    while (n < cap && addMonths(join, n + 1).t <= base.t) n++;
    return n;
  }
  function yearsBetween(join, base) {
    var n = 0;
    while (n < 60 && addYears(join, n + 1).t <= base.t) n++;
    return n;
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  /* ------------------------------------------------------- 연차 발생 (법정)
     근로기준법 제60조
       · 1년 미만: 1개월 개근 시 1일 (최대 11일)
       · 1년 이상 80% 출근: 15일
       · 3년 이상: 최초 1년 초과 매 2년마다 1일 가산, 총 25일 한도
         근속 1년 15 · 2년 15 · 3년 16 · 4년 16 · 5년 17 … 21년 25       */
  function grantDays(k) {
    return Math.min(25, 15 + Math.floor((k - 1) / 2));
  }

  function rowsForMonthly(join, months, detail) {
    var oneYear = addYears(join, 1);
    var rows = [];
    if (months <= 0) return rows;
    if (detail) {
      for (var k = 1; k <= months; k++) {
        rows.push({
          at: addMonths(join, k), days: 1,
          reason: "1년 미만 · " + k + "개월 개근",
          expire: oneYear, kind: "month"
        });
      }
    } else {
      rows.push({
        at: addMonths(join, months), days: months,
        reason: "1년 미만 월차 · 개근 " + months + "개월 × 1일",
        expire: oneYear, kind: "month"
      });
    }
    return rows;
  }

  function leaveByJoinDate(join, base) {
    var years = yearsBetween(join, base);
    var months = Math.min(11, monthsBetween(join, base, 11));
    var rows = rowsForMonthly(join, months, years === 0);
    var total = months;

    for (var k = 1; k <= years; k++) {
      var d = grantDays(k);
      var add = d - 15;
      var reason = k === 1 ? "1년 만근" : k + "년 근속" + (add > 0 ? " · 가산 " + add + "일" : "");
      if (d === 25 && grantDays(k + 1) === 25) reason += " (25일 상한)";
      total += d;
      rows.push({ at: addYears(join, k), days: d, reason: reason, expire: addYears(join, k + 1), kind: "year" });
    }

    var cur, next;
    if (years === 0) {
      cur = { days: months, at: months ? addMonths(join, months) : join, expire: addYears(join, 1), label: "1년 미만 월차" };
      next = { at: addYears(join, 1), days: 15 };
    } else {
      cur = { days: grantDays(years), at: addYears(join, years), expire: addYears(join, years + 1), label: years + "년 근속 연차" };
      next = { at: addYears(join, years + 1), days: grantDays(years + 1) };
    }
    return { total: total, months: months, years: years, rows: rows, cur: cur, next: next };
  }

  /* ------------------------------------------------------- 회계연도 기준
     1년 미만 월차(최대 11일)는 법정 최저라 그대로 두고,
     매년 1월 1일에 1년 전 근무기간에 비례한 연차를 부여한다.
     첫해 비례 = 15일 × 입사일~12월 31일 재직일수 / 365
     (고용노동부 예시: 22.5.10 입사 → 23.1.1 9.7일)                     */
  function fiscalGrant(join, Y) {
    if (Y <= join.y) return null;
    if (Y === join.y + 1) {
      var cnt = daysIncl(join, mk(Y - 1, 12, 31));
      return {
        at: mk(Y, 1, 1), days: round1(15 * cnt / 365),
        reason: "입사연도 비례 · " + cnt + "일/365",
        expire: mk(Y + 1, 1, 1), kind: "year", serveDays: cnt
      };
    }
    var yrs = Y - join.y;
    var add = Math.max(0, Math.min(10, Math.floor((yrs - 1) / 2)));
    return {
      at: mk(Y, 1, 1), days: 15 + add,
      reason: "회계연도 · " + yrs + "년 근속" + (add > 0 ? " · 가산 " + add + "일" : ""),
      expire: mk(Y + 1, 1, 1), kind: "year", yrs: yrs, add: add
    };
  }

  function leaveByFiscal(join, base) {
    var years = yearsBetween(join, base);
    var months = Math.min(11, monthsBetween(join, base, 11));
    var rows = rowsForMonthly(join, months, years === 0);
    var total = months;
    var grants = [];

    for (var Y = join.y + 1; Y <= base.y; Y++) {
      var g = fiscalGrant(join, Y);
      if (!g || g.at.t > base.t) break;
      grants.push(g);
      total += g.days;
      rows.push(g);
    }

    var cur, next;
    if (grants.length) {
      var last = grants[grants.length - 1];
      cur = { days: last.days, at: last.at, expire: last.expire, label: "회계연도 " + last.at.y + "년" };
      next = fiscalGrant(join, last.at.y + 1);
    } else {
      cur = { days: months, at: months ? addMonths(join, months) : join, expire: addYears(join, 1), label: "1년 미만 월차" };
      next = fiscalGrant(join, join.y + 1);
    }
    return { total: round1(total), months: months, years: years, rows: rows, cur: cur, next: next, grants: grants, proratedFirst: grants.length ? grants[0].serveDays : null };
  }

  /* ------------------------------------------------------------- 재직기간 */
  function tenure(join, base) {
    var y = 0, m = 0, d = 0;
    while (y < 60 && addYears(join, y + 1).t <= base.t) y++;
    var anchor = addYears(join, y);
    while (m < 11 && addMonths(anchor, m + 1).t <= base.t) m++;
    var anchor2 = addMonths(anchor, m);
    d = dayDiff(anchor2, base);
    return { y: y, m: m, d: d, days: daysIncl(join, base) };
  }

  /* --------------------------------------------------------------- 통상임금 */
  var DIVISOR = 209; /* 주 40시간제 월 소정근로시간 = (40+8) × 365/7/12 */

  function dailyWage(monthly, hourly, hours) {
    var h = hourly || (monthly / DIVISOR);
    return { hourly: h, daily: Math.round(h * hours) };
  }
  function monthlyFromHourly(hourly) { return Math.round(hourly * DIVISOR); }

  /* ------------------------------------------------------------- 형식 */
  function won(n) {
    var neg = n < 0;
    return (neg ? "−" : "") + Math.round(Math.abs(n)).toLocaleString("ko-KR");
  }
  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9.]/g, "");
    var n = parseFloat(t);
    return isFinite(n) ? n : 0;
  }
  function fmtDays(n) {
    var r = Math.round(n * 10) / 10;
    return r % 1 === 0 ? String(r) : r.toFixed(1);
  }

  var ALC = {
    parseYMD: parseYMD, addMonths: addMonths, addYears: addYears, ymd: ymd, ymdInput: ymdInput,
    daysIncl: daysIncl, monthsBetween: monthsBetween, yearsBetween: yearsBetween,
    grantDays: grantDays, leaveByJoinDate: leaveByJoinDate, leaveByFiscal: leaveByFiscal,
    fiscalGrant: fiscalGrant, tenure: tenure, dailyWage: dailyWage, fmtDays: fmtDays, won: won
  };
  if (typeof module !== "undefined" && module.exports) module.exports = ALC;
  if (typeof document === "undefined") return;
  window.ALC = ALC;

  /* =================================================================== DOM */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    mode: "work",      /* work | quit */
    size: "big",       /* big(5인 이상) | small(5인 미만) */
    payBasis: null,    /* join | fiscal — null이면 유리한 쪽 자동 */
    payTouched: false,
    wageMode: "monthly",
    sched: "join"
  };

  function todayLocal() {
    var d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), t: Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) };
  }

  function readInputs() {
    var join = parseYMD($("#join").value);
    var base = parseYMD($("#base").value);
    if (!join || !base || base.t < join.t) return { ok: false };
    return { ok: true, join: join, base: base };
  }

  function segState(id, value) {
    $$("#" + id + " button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-v") === value ? "true" : "false");
    });
  }

  function bindSeg(id, key, after) {
    var g = $("#" + id);
    if (!g) return;
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-v]");
      if (!b) return;
      state[key] = b.getAttribute("data-v");
      segState(id, state[key]);
      if (after) after();
      render();
    });
  }

  /* ------------------------------------------------------------ 렌더: 계산 */
  function render() {
    segState("mode", state.mode);
    segState("size", state.size);
    segState("wage-mode", state.wageMode);
    $("#monthly-wrap").style.display = state.wageMode === "monthly" ? "" : "none";
    $("#hourly-wrap").style.display = state.wageMode === "monthly" ? "none" : "";

    var baseLabel = $("#base-label");
    var baseHint = $("#base-hint");
    if (baseLabel) baseLabel.textContent = state.mode === "quit" ? "퇴사일 (예정일 가능)" : "기준일 · 오늘";
    if (baseHint) {
      baseHint.textContent = state.mode === "quit"
        ? "이 날짜에 근로관계가 끝난다고 보고, 그때까지의 총 발생일수로 정산액을 계산합니다."
        : "재직 중인 오늘 날짜입니다. 이 날까지 발생한 연차를 계산합니다.";
    }
    $("#quit-note").hidden = state.mode !== "quit";

    var I = readInputs();
    var hint = $("#input-warn");

    if (!I.ok) {
      hint.style.display = "";
      hint.innerHTML = "<span><b>날짜를 확인하세요.</b> 입사일과 " + (state.mode === "quit" ? "퇴사일" : "기준일") + "이 비어 있거나, " + (state.mode === "quit" ? "퇴사일" : "기준일") + "이 입사일보다 앞섭니다.</span>";
      $("#r-big").innerHTML = "—<small>일</small>";
      $("#r-sub").textContent = "입사일과 기준일을 넣어 주세요.";
      $("#r-kv").innerHTML = "";
      $("#cmp-body").innerHTML = "";
      $("#cmp-verdict").innerHTML = "";
      $("#sched tbody").innerHTML = "";
      $("#sched-sum").innerHTML = "—";
      $("#sched-basis-hint").textContent = "—";
      $("#sched-note").textContent = "날짜를 먼저 넣어 주세요.";
      $("#pay-big").innerHTML = "—<small>원</small>";
      $("#pay-sub").textContent = "—";
      $("#pay-kv").innerHTML = "";
      $("#pay-warn").style.display = "none";
      $("#basis-join").innerHTML = "입사일 기준 <b>—</b>";
      $("#basis-fiscal").innerHTML = "회계연도 기준 <b>—</b>";
      lastText = "";
      return;
    }
    hint.style.display = "none";

    var join = I.join, base = I.base;
    var J = leaveByJoinDate(join, base);
    var F = leaveByFiscal(join, base);
    var T = tenure(join, base);

    var joinMore = J.total > F.total + 0.049;
    var fiscalMore = F.total > J.total + 0.049;
    var fav = joinMore ? "join" : (fiscalMore ? "fiscal" : "equal");
    var diff = Math.abs(round1(J.total - F.total));

    /* --- 이번 연차연도(입사일 기준) 큰 숫자 --- */
    var isQuitNow = state.mode === "quit";
    $("#head-k").textContent = isQuitNow ? "입사일 기준 · 퇴사 정산 총 발생" : "입사일 기준 · 이번 연차연도 발생";
    $("#r-big").innerHTML = fmtDays(isQuitNow ? J.total : J.cur.days) + "<small>일</small>";
    $("#r-sub").innerHTML = "회계연도 기준 이번 연차는 <b>" + fmtDays(F.cur.days) + "일</b> · 누적은 입사일 <b>" +
      fmtDays(J.total) + "일</b> / 회계연도 <b>" + fmtDays(F.total) + "일</b>";

    var tenureTxt = T.y + "년" + (T.m ? " " + T.m + "개월" : "") + (T.d ? " " + T.d + "일" : "");
    if (T.y === 0 && T.m === 0) tenureTxt = T.d + "일";

    var kv = "";
    kv += '<div class="kv__row"><span class="kv__k">재직 기간<small>입사일 ~ ' + ymd(base) + " · " + T.days.toLocaleString("ko-KR") + "일</small></span><span class=\"kv__v\">" + tenureTxt + "</span></div>";
    kv += '<div class="kv__row"><span class="kv__k">이번 연차연도 발생<small>' + J.cur.label + " · " + ymd(J.cur.at) + "</small></span><span class=\"kv__v\">" + fmtDays(J.cur.days) + " 일</span></div>";
    kv += '<div class="kv__row"><span class="kv__k">이번 연차 소멸 예정<small>발생일로부터 1년</small></span><span class="kv__v">' + ymd(J.cur.expire) + "</span></div>";
    kv += '<div class="kv__row"><span class="kv__k">다음 연차 발생<small>' + ymd(J.next.at) + "</small></span><span class=\"kv__v\">" + fmtDays(J.next.days) + " 일</span></div>";
    if (J.months > 0) {
      kv += '<div class="kv__row"><span class="kv__k">1년 미만 월차<small>1개월 개근마다 1일 · 최대 11일</small></span><span class="kv__v">' + J.months + " 일</span></div>";
    }
    if (state.mode === "quit") {
      kv += '<div class="kv__row kv__row--sum"><span class="kv__k">퇴사 정산 총 발생</span><span class="kv__v">' +
        (fav === "fiscal" ? fmtDays(F.total) : fmtDays(J.total)) + " 일</span></div>";
    }
    $("#r-kv").innerHTML = kv;

    /* --- 비교표 --- */
    var cmp = "";
    function row(label, sub, a, b, cls, noWin) {
      var pa = (noWin || a === b) ? "" : (parseFloat(a) > parseFloat(b) ? " is-win" : "");
      var pb = (noWin || a === b) ? "" : (parseFloat(b) > parseFloat(a) ? " is-win" : "");
      return '<tr class="' + (cls || "") + '"><td>' + label + (sub ? '<small class="td-sub">' + sub + "</small>" : "") +
        '</td><td class="num' + pa + '">' + a + '</td><td class="num' + pb + '">' + b + "</td></tr>";
    }
    cmp += row("이번 연차연도 발생", J.cur.label + " / " + F.cur.label, fmtDays(J.cur.days), fmtDays(F.cur.days));
    cmp += row("1년 미만 월차", "최대 11일", J.months + "일", F.months + "일");
    cmp += row("누적 발생일수", "퇴사 정산 기준", fmtDays(J.total), fmtDays(F.total), "row-sum");
    cmp += row("다음 연차 발생", "발생일", ymd(J.next.at) + '<span class="cmp-day">' + fmtDays(J.next.days) + '일</span>', F.next ? ymd(F.next.at) + '<span class="cmp-day">' + fmtDays(F.next.days) + '일</span>' : "—", "", true);
    cmp += row("이번 연차 소멸", "발생일 + 1년", ymd(J.cur.expire), F.cur ? ymd(F.cur.expire) : "—", "", true);
    $("#cmp-body").innerHTML = cmp;

    var v = "";
    v += '<span class="cmp-verdict__k">퇴사 정산 유리 기준</span>';
    if (fav === "equal") {
      v += '<p class="cmp-verdict__v"><b>두 기준이 같습니다</b> — 누적 ' + fmtDays(J.total) + "일. 어느 쪽으로 정산해도 금액이 같습니다.</p>";
    } else {
      v += '<p class="cmp-verdict__v"><b>' + (fav === "join" ? "입사일 기준" : "회계연도 기준") + "</b> — " +
        (fav === "join" ? "입사일 " + fmtDays(J.total) + "일 vs 회계연도 " + fmtDays(F.total) + "일, <b>" + fmtDays(diff) + "일</b> 더 많습니다."
                        : "회계연도 " + fmtDays(F.total) + "일 vs 입사일 " + fmtDays(J.total) + "일, <b>" + fmtDays(diff) + "일</b> 더 많습니다.") + "</p>" +
        '<p class="cmp-verdict__n">취업규칙에 ‘퇴사 시 입사일 기준으로 재산정한다’는 단서가 없으면 유리한 기준으로 지급해야 합니다. 단서가 있으면 입사일 기준으로 정산합니다.</p>';
    }
    $("#cmp-verdict").innerHTML = v;

    /* --- 수당 기준 선택 --- */
    if (!state.payTouched) state.payBasis = fav === "fiscal" ? "fiscal" : "join";
    renderBasisButtons(J, F);

    /* --- 수당 --- */
    renderPay(J, F, fav, diff);

    /* --- 스케줄 --- */
    renderSchedule(J, F, base);

    /* --- 복사 문구 --- */
    buildCopy(J, F, fav, diff, T, tenureTxt);
  }

  function renderBasisButtons(J, F) {
    var bj = $("#basis-join"), bf = $("#basis-fiscal");
    if (!bj || !bf) return;
    var isQuit = state.mode === "quit";
    bj.innerHTML = '입사일 기준 <b>' + fmtDays(isQuit ? J.total : J.cur.days) + "일</b>";
    bf.innerHTML = '회계연도 기준 <b>' + fmtDays(isQuit ? F.total : F.cur.days) + "일</b>";
    bj.setAttribute("aria-pressed", state.payBasis === "join" ? "true" : "false");
    bf.setAttribute("aria-pressed", state.payBasis === "fiscal" ? "true" : "false");
    $("#basis-hint").textContent = state.mode === "quit"
      ? "퇴사 정산은 두 기준 중 근로자에게 유리한 쪽으로 지급합니다. 취업규칙에 입사일 기준 재산정 단서가 있으면 입사일 기준을 쓰세요."
      : "재직 중에는 회사의 연차 규정(입사일 기준 / 회계연도 기준)에 따라 부여된 일수를 쓰세요. 두 값이 다르면 규정을 확인해야 합니다.";
  }

  function renderPay(J, F, fav, diff) {
    var isQuit = state.mode === "quit";
    var useJ = state.payBasis !== "fiscal";
    var ent = isQuit ? (useJ ? J.total : F.total) : (useJ ? J.cur.days : F.cur.days);
    var entLabel = (useJ ? "입사일" : "회계연도") + " 기준 " + (isQuit ? "누적" : "이번 연차연도");

    var used = Math.max(0, num($("#used").value));
    if (!isFinite(used)) used = 0;
    var left = Math.max(0, round1(ent - used));

    var hours = Math.max(1, num($("#hours").value) || 8);
    var monthly = Math.max(0, num($("#monthly").value));
    var hourlyIn = Math.max(0, num($("#hourly").value));
    var isMonthly = state.wageMode === "monthly";
    var W = isMonthly
      ? dailyWage(monthly, 0, hours)
      : dailyWage(monthlyFromHourly(hourlyIn), hourlyIn, hours);

    var pay = Math.round(left * W.daily);

    $("#pay-big").innerHTML = won(pay) + "<small>원</small>";
    $("#pay-sub").innerHTML = "잔여 <b>" + fmtDays(left) + "일</b> × 1일 통상임금 <b>" + won(W.daily) + "원</b> (세전)";

    var kv = "";
    kv += '<div class="kv__row"><span class="kv__k">' + entLabel + ' 발생<small>' + (isQuit ? "퇴사 정산 기준" : "이번 연차연도") + "</small></span><span class=\"kv__v\">" + fmtDays(ent) + " 일</span></div>";
    kv += '<div class="kv__row"><span class="kv__k">사용한 연차</span><span class="kv__v is-minus">− ' + fmtDays(used) + " 일</span></div>";
    kv += '<div class="kv__row kv__row--sum"><span class="kv__k">남은 연차</span><span class="kv__v">' + fmtDays(left) + " 일</span></div>";
    if (isMonthly) {
      kv += '<div class="kv__row"><span class="kv__k">월 통상임금<small>기본급 + 고정수당</small></span><span class="kv__v">' + won(monthly) + " 원</span></div>";
      kv += '<div class="kv__row"><span class="kv__k">통상시급<small>월 통상임금 ÷ 209시간</small></span><span class="kv__v">' + won(Math.floor(W.hourly)) + " 원</span></div>";
    } else {
      kv += '<div class="kv__row"><span class="kv__k">통상시급<small>직접 입력</small></span><span class="kv__v">' + won(hourlyIn) + " 원</span></div>";
      kv += '<div class="kv__row"><span class="kv__k">월 통상임금 환산<small>시급 × 209시간</small></span><span class="kv__v">' + won(monthlyFromHourly(hourlyIn)) + " 원</span></div>";
    }
    kv += '<div class="kv__row"><span class="kv__k">1일 소정근로시간</span><span class="kv__v">' + hours + " 시간</span></div>";
    kv += '<div class="kv__row"><span class="kv__k">1일 통상임금<small>통상시급 × 1일 소정근로시간</small></span><span class="kv__v">' + won(W.daily) + " 원</span></div>";
    kv += '<div class="kv__row kv__row--sum"><span class="kv__k">계산식<small>남은 연차 × 1일 통상임금</small></span><span class="kv__v">' + fmtDays(left) + "일 × " + won(W.daily) + "원</span></div>";
    $("#pay-kv").innerHTML = kv;

    $("#monthly-wrap").hidden = !isMonthly;
    $("#hourly-wrap").hidden = isMonthly;
    $("#monthly-wrap").style.display = isMonthly ? "" : "none";
    $("#hourly-wrap").style.display = isMonthly ? "none" : "";

    /* 경고 */
    var msgs = [];
    if (state.size === "small") {
      msgs.push("상시 5인 미만(또는 4주 평균 주 15시간 미만) 사업장은 근로기준법 제60조 연차 규정이 적용되지 않습니다. 이 계산은 참고용입니다.");
    }
    if (used > ent + 0.001) {
      msgs.push("사용일수(" + fmtDays(used) + "일)가 발생일수(" + fmtDays(ent) + "일)보다 많습니다. 남은 연차는 0일로 봤습니다. 초과 사용분은 회사 규정에 따라 정산·공제 대상이 될 수 있습니다.");
    }
    if (isQuit && useJ && fav === "fiscal") {
      msgs.push("회계연도 기준이 " + fmtDays(diff) + "일 더 많습니다. 취업규칙에 별도 단서가 없다면 회계연도 기준으로 정산받을 수 있습니다.");
    }
    if (isQuit && !useJ && fav === "join") {
      msgs.push("입사일 기준이 " + fmtDays(diff) + "일 더 많습니다. 회계연도 기준으로 부여받았더라도, 정산에서는 입사일 기준으로 채워야 합니다.");
    }
    if (!isMonthly && hourlyIn === 0) msgs.push("통상시급을 넣어 주세요. 0원이면 수당이 0원으로 계산됩니다.");
    if (Math.abs(hours - 8) > 0.001) {
      msgs.push("1일 소정근로시간이 " + hours + "시간입니다. 단시간 근로자는 월 소정근로시간도 209시간이 아니므로, 통상시급을 직접 입력하는 편이 정확합니다.");
    }
    var w = $("#pay-warn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none";
      w.innerHTML = "";
    }

    $("#pay-note").innerHTML = pay > 0
      ? "연차수당은 근로소득으로 과세됩니다. 위 금액은 세금과 4대보험을 빼기 전 금액입니다."
      : "남은 연차가 없거나 통상임금이 0원이면 수당도 0원입니다.";
  }

  function renderSchedule(J, F, base) {
    var isJoin = state.sched === "join";
    var set = isJoin ? J : F;
    $("#sched-tab-join").setAttribute("aria-selected", isJoin ? "true" : "false");
    $("#sched-tab-fiscal").setAttribute("aria-selected", isJoin ? "false" : "true");
    $("#sched-tab-join").tabIndex = isJoin ? 0 : -1;
    $("#sched-tab-fiscal").tabIndex = isJoin ? -1 : 0;
    $("#sched-note").textContent = isJoin
      ? "입사일이 기산일입니다. 1년 미만은 개근한 달마다 1일, 1년 만근 뒤부터는 발생일로부터 1년 안에 써야 합니다."
      : "매년 1월 1일에 부여됩니다. 첫해는 입사일~12월 31일 재직일수에 비례하고, 1년 미만 월차는 따로 발생합니다.";

    var rows = set.rows.slice().sort(function (a, b) { return a.at.t - b.at.t; });
    var html = "";
    var activeIdx = -1;
    rows.forEach(function (r, i) {
      if (r.at.t <= base.t && r.expire.t > base.t) activeIdx = i;
    });
    rows.forEach(function (r, i) {
      var dead = r.expire.t <= base.t;
      var cls = i === activeIdx ? ' class="is-now"' : (dead ? ' class="is-dead"' : "");
      var stateTxt = i === activeIdx ? "사용 가능" : (dead ? "소멸" : "예정");
      html += "<tr" + cls + "><td>" + ymd(r.at) + "</td><td>" + r.reason +
        '<small class="sched-exp">소멸 ' + ymd(r.expire) + '</small></td><td class="num">' +
        fmtDays(r.days) + '</td><td class="num">' + ymd(r.expire) + '</td><td class="col-state">' + stateTxt + "</td></tr>";
    });
    if (!rows.length) {
      html = '<tr><td colspan="5" class="td-empty">아직 발생한 연차가 없습니다. 입사 1개월이 지나야 첫 1일이 생깁니다.</td></tr>';
    }
    $("#sched tbody").innerHTML = html;
    $("#sched-sum").innerHTML = "합계 <b>" + fmtDays(set.total) + "일</b> · " + rows.length + "건";
    $("#sched-basis-hint").textContent = isJoin
      ? "총 " + fmtDays(J.total) + "일 (입사일 기준)"
      : "총 " + fmtDays(F.total) + "일 (회계연도 기준)";
  }

  var lastText = "";
  function buildCopy(J, F, fav, diff, T, tenureTxt) {
    var isQuit = state.mode === "quit";
    var useJ = state.payBasis !== "fiscal";
    var ent = isQuit ? (useJ ? J.total : F.total) : (useJ ? J.cur.days : F.cur.days);
    var used = Math.max(0, num($("#used").value));
    var left = Math.max(0, round1(ent - used));
    var hours = Math.max(1, num($("#hours").value) || 8);
    var isMonthly = state.wageMode === "monthly";
    var monthly = Math.max(0, num($("#monthly").value));
    var hourlyIn = Math.max(0, num($("#hourly").value));
    var W = isMonthly ? dailyWage(monthly, 0, hours) : dailyWage(monthlyFromHourly(hourlyIn), hourlyIn, hours);
    var pay = Math.round(left * W.daily);

    var L = [];
    L.push("[연차 · 미사용 연차수당] 2026년 기준 · 근로기준법 제60조");
    L.push("- 입사일 " + ymd(parseYMD($("#join").value)) + " / " + (isQuit ? "퇴사일 " : "기준일 ") + ymd(parseYMD($("#base").value)) + " / 재직 " + tenureTxt);
    L.push("- 이번 연차연도: 입사일 기준 " + fmtDays(J.cur.days) + "일 · 회계연도 기준 " + fmtDays(F.cur.days) + "일");
    L.push("- 누적 발생: 입사일 기준 " + fmtDays(J.total) + "일 · 회계연도 기준 " + fmtDays(F.total) + "일");
    L.push("- 퇴사 정산 유리한 기준: " + (fav === "equal" ? "동일" : (fav === "join" ? "입사일 기준" : "회계연도 기준") + " (" + fmtDays(diff) + "일 많음)"));
    L.push("- 수당 계산: " + (useJ ? "입사일" : "회계연도") + " 기준 " + fmtDays(ent) + "일 발생 − " + fmtDays(used) + "일 사용 = " + fmtDays(left) + "일");
    L.push("- 통상시급 " + won(Math.floor(W.hourly)) + "원 × " + hours + "시간 = 1일 통상임금 " + won(W.daily) + "원");
    L.push("- 미사용 연차수당 " + won(pay) + "원 (세전)");
    if (J.months > 0 && J.cur.label === "1년 미만 월차") L.push("- 1년 미만 월차 " + J.months + "일 포함 · 최초 1년 근로 종료 시 소멸");
    lastText = L.join("\n");
  }

  /* ------------------------------------------------------------- 이벤트 */
  ["#join", "#base"].forEach(function (id) {
    $(id).addEventListener("change", render);
    $(id).addEventListener("input", render);
  });

  bindSeg("mode", "mode", function () {
    /* 퇴사 모드로 바꾸면 사용일수 기본값을 그럴듯하게 */
    var usedEl = $("#used");
    if (!usedEl.getAttribute("data-touched")) {
      var I = readInputs();
      if (I.ok) {
        var J = leaveByJoinDate(I.join, I.base);
        var F = leaveByFiscal(I.join, I.base);
        var tot = Math.max(J.total, F.total);
        usedEl.value = state.mode === "quit" ? String(Math.max(0, Math.round(tot - 3))) : "8";
      }
    }
    state.payTouched = false;
  });
  bindSeg("size", "size");
  bindSeg("wage-mode", "wageMode");

  $("#basis-join").addEventListener("click", function () { state.payBasis = "join"; state.payTouched = true; render(); });
  $("#basis-fiscal").addEventListener("click", function () { state.payBasis = "fiscal"; state.payTouched = true; render(); });

  /* 금액 콤마 — 먼저 정리하고 그다음 계산 */
  ["#monthly", "#hourly"].forEach(function (id) {
    var el = $(id);
    el.addEventListener("input", function () {
      var raw = String(this.value).replace(/[^0-9]/g, "");
      var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
      if (out !== this.value) this.value = out;
      render();
    });
  });
  /* 연차 일수는 0.5 단위 소수 허용 */
  $("#used").addEventListener("input", function () {
    var v = String(this.value).replace(/[^0-9.]/g, "");
    var parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    if (v.indexOf(".") > -1 && v.split(".")[1].length > 1) v = v.slice(0, v.indexOf(".") + 2);
    if (v !== this.value) this.value = v;
    this.setAttribute("data-touched", "1");
    render();
  });
  $("#hours").addEventListener("input", render);
  $("#hours").addEventListener("change", render);

  $("#sched-tab-join").addEventListener("click", function () { state.sched = "join"; render(); });
  $("#sched-tab-fiscal").addEventListener("click", function () { state.sched = "fiscal"; render(); });

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }
  $("#copy-btn").addEventListener("click", function () {
    var note = $("#copy-note");
    if (!lastText) { note.textContent = "날짜를 먼저 넣어 주세요."; return; }
    copyText(lastText).then(function () {
      note.textContent = "복사했습니다.";
      setTimeout(function () { note.textContent = ""; }, 2000);
    }).catch(function () {
      note.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
    });
  });

  /* --------------------------------------------------------------- 시작 */
  var t = todayLocal();
  $("#base").value = ymdInput(t);
  $("#join").value = "2024-03-01";
  render();
})();
