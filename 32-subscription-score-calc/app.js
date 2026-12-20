/* 2026 청약가점 계산기 & 부양가족·배우자 통장 합산 시뮬레이터 — 100% 브라우저 로컬 계산
   근거 (2026-12-20 확인)
     · 주택공급에 관한 규칙 [별표 1] <개정 2026.11.24> 가점제 적용기준
         ① 무주택기간 32점: 1년 미만 2점, 1년마다 +2점, 15년 이상 32점
         ② 부양가족수 35점: 0명 5점, 1명마다 +5점, 6명 이상 35점 (본인 제외)
         ③ 주택청약종합저축 가입기간 17점: 6개월 미만 1점, 6개월~1년 2점,
            1년 이상~2년 3점, 1년마다 +1점, 15년 이상 17점
         비고 2: 배우자가 가입한 경우 그 가입기간의 50%에 해당하는 기간의 점수
            (3점 초과 시 3점)를 합산할 수 있고, 합산 점수가 17점을 넘으면 17점.
            제46조(노부모부양) 특별공급의 경우에는 배우자 합산 제외.
     · 같은 규칙 제10조 제6항 (2023.12.20 개정):
         미성년자로 가입한 2023.12.31 이전 기간(2년 초과 시 2년)과 2024.01.01
         이후 기간의 합이 5년을 초과하면 5년(60개월)만 인정.
     · 같은 규칙 제53조 제6호 + 별표 1 제1호나목2) 단서:
         60세 이상 직계존속이 소유한 주택은 신청자 무주택 판정에서 제외하되,
         그 직계존속과 배우자는 부양가족수에서 제외.
     · 청약홈 안내: 배우자가 혼인신고일 전에 처분한 주택은 신청자의 무주택기간에
         영향을 주지 않음. 무주택기간은 만 30세가 되는 날부터, 30세 전 혼인 시
         혼인신고일부터 기산하고, 주택을 처분했으면 처분 후 무주택자가 된 날부터.
   날짜는 YYYY-MM-DD 달력 날짜로 계산하며, 개월 수는 꽉 찬 개월(day 기준)이다.
   입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var SUB = {};

  SUB.MAX_HOUSING = 32;
  SUB.MAX_DEP = 35;
  SUB.MAX_ACCOUNT = 17;
  SUB.MAX_TOTAL = 84;
  SUB.SPOUSE_MAX = 3;
  SUB.MINOR_PRE_CAP = 24;
  SUB.MINOR_TOTAL_CAP = 60;
  SUB.PRE_CUTOFF = "2024-01-01";

  /* 프리셋 — 공고일 2026-12-20 기준 */
  SUB.PRESETS = {
    p1: {
      announceDate: "2026-12-20", birthDate: "1992-04-05",
      spouse: true, marriageDate: "2019-05-20",
      hmode: "auto", manualYears: 0, manualMonths: 0,
      disposalDate: "", spousePreMarriageSale: false,
      parentsSelf: 0, parentsSpouse: 0, childrenMinor: 2, childrenAdult: 0,
      seniorOwner: false,
      accountStart: "2013-02-11", spouseAccountStart: "2016-08-01"
    },
    p2: {
      announceDate: "2026-12-20", birthDate: "1994-06-15",
      spouse: false, marriageDate: "",
      hmode: "auto", manualYears: 0, manualMonths: 0,
      disposalDate: "", spousePreMarriageSale: false,
      parentsSelf: 0, parentsSpouse: 0, childrenMinor: 0, childrenAdult: 0,
      seniorOwner: false,
      accountStart: "2014-03-10", spouseAccountStart: ""
    },
    p3: {
      announceDate: "2026-12-20", birthDate: "1999-09-01",
      spouse: true, marriageDate: "2021-11-14",
      hmode: "auto", manualYears: 0, manualMonths: 0,
      disposalDate: "", spousePreMarriageSale: false,
      parentsSelf: 0, parentsSpouse: 0, childrenMinor: 0, childrenAdult: 0,
      seniorOwner: false,
      accountStart: "2018-11-05", spouseAccountStart: "2012-05-03"
    },
    p4: {
      announceDate: "2026-12-20", birthDate: "1988-01-20",
      spouse: true, marriageDate: "2014-03-02",
      hmode: "owner", manualYears: 0, manualMonths: 0,
      disposalDate: "", spousePreMarriageSale: false,
      parentsSelf: 0, parentsSpouse: 0, childrenMinor: 1, childrenAdult: 0,
      seniorOwner: false,
      accountStart: "2010-04-09", spouseAccountStart: ""
    },
    p5: {
      announceDate: "2026-12-20", birthDate: "2004-03-10",
      spouse: false, marriageDate: "",
      hmode: "auto", manualYears: 0, manualMonths: 0,
      disposalDate: "", spousePreMarriageSale: false,
      parentsSelf: 0, parentsSpouse: 0, childrenMinor: 0, childrenAdult: 0,
      seniorOwner: false,
      accountStart: "2014-05-01", spouseAccountStart: ""
    }
  };

  SUB.HOUSEHOLD_ROWS = [
    { label: "1인 가구", count: 0 },
    { label: "부부 2인", count: 1 },
    { label: "3인 가구 (배우자+자녀 1)", count: 2 },
    { label: "4인 가구 (배우자+자녀 2)", count: 3 },
    { label: "5인 가구 (배우자+자녀 3)", count: 4 },
    { label: "6인 가구 (부양가족 5명)", count: 5 },
    { label: "7인 이상 (부양가족 6명 이상)", count: 6 }
  ];

  /* ---------------------------------------------------------------- 날짜 */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function daysInMonth(y, m) {
    return [31, ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30,
      31, 31, 30, 31, 30, 31][m - 1];
  }
  function parseDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10));
    if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
    return { y: y, m: m, d: d };
  }
  function fmtDate(p) { return p ? p.y + "-" + pad2(p.m) + "-" + pad2(p.d) : ""; }
  function toDate(s) { var p = parseDate(s); return p ? p.y * 10000 + p.m * 100 + p.d : null; }
  function cmpDate(a, b) { return toDate(a) - toDate(b); }
  function addYears(s, n) {
    var p = parseDate(s);
    if (!p) return null;
    var y = p.y + n;
    var d = Math.min(p.d, daysInMonth(y, p.m));
    return y + "-" + pad2(p.m) + "-" + pad2(d);
  }
  function monthsBetween(aStr, bStr) {
    var a = parseDate(aStr), b = parseDate(bStr);
    if (!a || !b) return 0;
    return (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0);
  }
  function fmtMonths(total) {
    var m = Math.max(0, Math.floor(Number(total) || 0));
    var y = Math.floor(m / 12), r = m % 12;
    if (y <= 0) return m + "개월";
    return y + "년" + (r > 0 ? " " + r + "개월" : "");
  }

  /* ---------------------------------------------------------------- 점수표 */
  SUB.housingMonthsScore = function (months) {
    if (months < 0) return 0;
    if (months < 12) return 2;
    return Math.min(SUB.MAX_HOUSING, 2 + 2 * Math.floor(months / 12));
  };
  SUB.accountPoints = function (months) {
    if (months <= 0) return 0;
    if (months < 6) return 1;
    if (months < 12) return 2;
    return Math.min(SUB.MAX_ACCOUNT, 2 + Math.floor(months / 12));
  };
  SUB.depPoints = function (count) {
    return Math.min(SUB.MAX_DEP, 5 + 5 * Math.max(0, Math.floor(count)));
  };

  /* 제10조 제6항 미성년 가입기간 상한을 적용한 인정 개월 수 */
  SUB.accountMonths = function (joinS, annS, adultS) {
    var out = { admitted: 0, total: 0, minorApplied: false, preRaw: 0,
      preCap: 0, postMinor: 0, minorAdmitted: 0, adultMonths: 0 };
    var join = parseDate(joinS), ann = parseDate(annS), adult = parseDate(adultS);
    if (!join || !ann || !adult || toDate(joinS) > toDate(annS)) return out;
    var total = monthsBetween(joinS, annS);
    out.total = total;
    if (toDate(joinS) >= toDate(adultS)) {
      out.admitted = total;
      out.adultMonths = total;
      return out;
    }
    var minorEnd = cmpDate(adultS, annS) < 0 ? adultS : annS;
    var preCut = SUB.PRE_CUTOFF;
    var preEnd = cmpDate(minorEnd, preCut) < 0 ? minorEnd : preCut;
    var preRaw = cmpDate(preEnd, joinS) > 0 ? monthsBetween(joinS, preEnd) : 0;
    var preCap = Math.min(SUB.MINOR_PRE_CAP, preRaw);
    var postStart = cmpDate(joinS, preCut) > 0 ? joinS : preCut;
    var postMinor = cmpDate(minorEnd, postStart) > 0 ? monthsBetween(postStart, minorEnd) : 0;
    var minorAdmitted = Math.min(SUB.MINOR_TOTAL_CAP, preCap + postMinor);
    var adultMonths = cmpDate(annS, adultS) > 0 ? monthsBetween(adultS, annS) : 0;
    var admitted = adultMonths + minorAdmitted;
    if (admitted > total) admitted = total;
    out.admitted = admitted;
    out.minorApplied = true;
    out.preRaw = preRaw;
    out.preCap = preCap;
    out.postMinor = postMinor;
    out.minorAdmitted = minorAdmitted;
    out.adultMonths = adultMonths;
    return out;
  };

  function nn(v, hi) {
    var n;
    if (typeof v === "number") n = Math.floor(v);
    else n = Math.floor(Number(String(v == null ? "" : v).replace(/[^0-9\-]/g, "")));
    if (!isFinite(n) || n < 0) n = 0;
    return (hi != null && n > hi) ? hi : n;
  }

  /* ---------------------------------------------------------------- 핵심 계산 */
  SUB.compute = function (input) {
    var st = input || {};
    var annS = st.announceDate || "";
    var birthS = st.birthDate || "";
    var hmode = st.hmode || "auto";
    var spouse = !!st.spouse;
    var warnings = [];
    var notes = [];
    var res = {
      announceDate: annS,
      birthDate: birthS,
      age30Date: addYears(birthS, 30) || null,
      adultDate: addYears(birthS, 19) || null,
      hmode: hmode
    };

    /* ---------- ① 무주택기간 ---------- */
    var housingStart = null, housingReason = "", housingMonths = 0, housingScore = 0;
    if (hmode === "owner") {
      housingScore = 0;
      housingReason = "owner";
      warnings.push("housing_owner");
    } else if (hmode === "manual") {
      housingMonths = nn(st.manualYears, 60) * 12 + nn(st.manualMonths, 11);
      housingMonths = Math.min(housingMonths, 720);
      housingScore = SUB.housingMonthsScore(housingMonths);
      housingReason = "manual";
    } else {
      if (!parseDate(annS) || !parseDate(birthS)) {
        housingReason = "invalid";
        warnings.push("invalid_date");
      } else {
        var age30S = addYears(birthS, 30);
        var age30D = toDate(age30S);
        var marrS = st.marriageDate || "";
        var marr = (spouse && parseDate(marrS)) ? marrS : "";
        var cand1S = age30S;
        var usedMarriage = false;
        if (marr && cmpDate(marrS, age30S) < 0) {
          cand1S = marrS;
          usedMarriage = true;
        }
        if (!spouse && toDate(annS) < age30D) {
          housingReason = "under30";
          warnings.push("under30");
        } else {
          var cand2S = null;
          if (parseDate(st.disposalDate || "") && !st.spousePreMarriageSale) {
            cand2S = st.disposalDate;
          }
          var startS = cand1S;
          var reason = usedMarriage ? "marriage" : "age30";
          if (cand2S && cmpDate(cand2S, cand1S) > 0) {
            startS = cand2S;
            reason = "disposal";
          }
          housingStart = startS;
          if (toDate(annS) < toDate(startS)) {
            housingScore = 0;
            housingReason = "future";
            warnings.push(reason === "disposal" ? "disposal_future" : "future");
          } else {
            housingMonths = monthsBetween(startS, annS);
            housingScore = SUB.housingMonthsScore(housingMonths);
            housingReason = reason;
          }
          if (spouse && !marr && toDate(annS) < age30D) notes.push("marriage_date_missing");
          if (st.spousePreMarriageSale) notes.push("spouse_pre_marriage_sale");
        }
      }
    }
    res.housingMonths = housingMonths;
    res.housingStart = housingStart;
    res.housingScore = housingScore;
    res.housingReason = housingReason;

    /* ---------- ② 부양가족수 ---------- */
    var parentsRaw = nn(st.parentsSelf, 20) + nn(st.parentsSpouse, 20);
    var senior = !!st.seniorOwner;
    var parents = senior ? 0 : parentsRaw;
    var parentsExcluded = senior ? parentsRaw : 0;
    var spouseCnt = spouse ? 1 : 0;
    var kids = nn(st.childrenMinor, 20) + nn(st.childrenAdult, 20);
    var depCount = spouseCnt + parents + kids;
    var depScore = SUB.depPoints(depCount);
    if (senior) warnings.push("senior_owner");
    res.depCount = depCount;
    res.depScore = depScore;
    res.spouseCount = spouseCnt;
    res.parentsCount = parents;
    res.parentsExcluded = parentsExcluded;
    res.kidsCount = kids;
    res.seniorOwner = senior;

    /* ---------- ③ 청약통장 가입기간 ---------- */
    var adultS = addYears(birthS, 19) || "";
    var my = SUB.accountMonths(st.accountStart || "", annS, adultS);
    var myScore = SUB.accountPoints(my.admitted);
    if (my.minorApplied) warnings.push("minor_cap");
    if (st.accountStart && parseDate(annS) && cmpDate(st.accountStart, annS) > 0) {
      warnings.push("account_future");
    }
    var sp = { admitted: 0, total: 0, minorApplied: false, preRaw: 0, preCap: 0,
      postMinor: 0, minorAdmitted: 0, adultMonths: 0 };
    var spPoints = 0, spHalf = 0;
    var spJoinS = st.spouseAccountStart || "";
    if (spouse && spJoinS) {
      /* 배우자 생년월일 입력이 없어 배우자 가입기간에는 미성년 상한을 적용하지 않고
         최초 가입일~공고일 전체 기간을 쓴다(별표 1 비고 2). */
      sp = SUB.accountMonths(spJoinS, annS, "1900-01-01");
      spHalf = Math.floor(sp.admitted / 2);
      if (sp.admitted > 0) spPoints = spHalf < 6 ? 1 : (spHalf < 12 ? 2 : 3);
    }
    var acctGeneralRaw = myScore + spPoints;
    var acctGeneral = Math.min(SUB.MAX_ACCOUNT, acctGeneralRaw);
    if (acctGeneralRaw > SUB.MAX_ACCOUNT) warnings.push("account_cap");
    res.myAdmittedMonths = my.admitted;
    res.myTotalMonths = my.total;
    res.myMinorApplied = my.minorApplied;
    res.myPreRaw = my.preRaw;
    res.myPreCap = my.preCap;
    res.myPostMinor = my.postMinor;
    res.myScore = myScore;
    res.spouseAdmittedMonths = sp.admitted;
    res.spouseHalfMonths = spHalf;
    res.spousePoints = spPoints;
    res.spouseApplied = !!(spouse && spPoints > 0);
    res.accountGeneral = acctGeneral;
    res.accountSpecial = myScore;
    res.accountGeneralRaw = acctGeneralRaw;

    /* ---------- 합계 ---------- */
    var generalTotal = housingScore + depScore + acctGeneral;
    var specialTotal = housingScore + depScore + myScore;
    res.generalTotal = generalTotal;
    res.specialTotal = specialTotal;
    res.maxTotal = SUB.MAX_TOTAL;
    res.warnings = warnings;
    res.notes = notes;
    return res;
  };

  SUB.simulate = function (st, offsetYears) {
    var st2 = {};
    for (var k in st) if (Object.prototype.hasOwnProperty.call(st, k)) st2[k] = st[k];
    if (!parseDate(st2.announceDate || "")) return SUB.compute(st2);
    st2.announceDate = addYears(st2.announceDate, offsetYears);
    if ((st2.hmode || "auto") === "manual") {
      var total = nn(st2.manualYears, 60) * 12 + nn(st2.manualMonths, 11) + offsetYears * 12;
      st2.manualYears = Math.floor(total / 12);
      st2.manualMonths = total % 12;
    }
    return SUB.compute(st2);
  };

  SUB.householdRows = function () {
    return SUB.HOUSEHOLD_ROWS.map(function (r) {
      var dep = SUB.depPoints(r.count);
      return { label: r.label, count: r.count, depScore: dep,
        maxTotal: SUB.MAX_HOUSING + SUB.MAX_ACCOUNT + dep };
    });
  };

  /* ================================================================ UI */
  function $(sel) { return document.querySelector(sel); }
  function val(sel) { var el = $(sel); return el ? el.value : ""; }
  function checked(sel) { var el = $(sel); return !!(el && el.checked); }
  function numVal(sel) { var el = $(sel); return el ? nn(el.value, 20) : 0; }
  function setText(sel, text) { var el = $(sel); if (el) el.textContent = text; }
  function setHTML(sel, html) { var el = $(sel); if (el) el.innerHTML = html; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function fmtYearMonth(m) { return fmtMonths(m); }

  function readState() {
    return {
      announceDate: val("#a-announce"),
      birthDate: val("#a-birth"),
      spouse: checked("#a-married"),
      marriageDate: checked("#a-married") ? val("#a-marriage") : "",
      hmode: val("#a-hmode") || "auto",
      manualYears: numVal("#a-manual-years"),
      manualMonths: numVal("#a-manual-months"),
      disposalDate: val("#a-disposal"),
      spousePreMarriageSale: checked("#a-spouse-pre"),
      parentsSelf: numVal("#a-par-self"),
      parentsSpouse: numVal("#a-par-spouse"),
      childrenMinor: numVal("#a-child-minor"),
      childrenAdult: numVal("#a-child-adult"),
      seniorOwner: checked("#a-senior-owner"),
      accountStart: val("#a-account"),
      spouseAccountStart: checked("#a-married") ? val("#a-spouse-account") : ""
    };
  }

  function reasonText(r) {
    if (r.hmode === "owner") return "유주택 세대(주택 보유 중) · 0점";
    if (r.hmode === "manual") return "직접 입력 " + fmtMonths(r.housingMonths);
    if (r.housingReason === "under30") return "만 30세 미만 미혼 · 0점";
    if (r.housingReason === "invalid") return "공고일·출생일을 입력하세요";
    if (r.housingReason === "future") return "기산일이 공고일보다 늦음 · 0점";
    if (!r.housingStart) return "—";
    var base = r.housingStart + " 기산 · " + fmtMonths(r.housingMonths);
    if (r.housingReason === "marriage") return base + " (30세 전 혼인신고일)";
    if (r.housingReason === "disposal") return base + " (주택 처분일)";
    return base + " (만 30세 도달일)";
  }

  function warnHTML(r) {
    var items = [];
    r.warnings.forEach(function (code) {
      if (code === "housing_owner") {
        items.push("<b>유주택 세대는 무주택기간 0점</b>입니다. 입주자모집공고일 현재 1호·1세대 주택을 소유한 세대에 속하면 제1순위 가점제 대상에서 제외되고 추첨제 대상이 될 수 있습니다(별표 1 비고 1).");
      } else if (code === "under30") {
        items.push("<b>만 30세 미만 미혼 무주택자는 무주택기간 0점</b>입니다. 무주택기간은 만 30세가 되는 날부터, 30세 전에 혼인했다면 혼인신고일부터 기산합니다(별표 1 제1호가목3).");
      } else if (code === "senior_owner") {
        items.push("<b>만 60세 이상 직계존속이 주택을 소유</b>하면 그 주택은 신청자의 무주택 판정에서 빠지지만(규칙 제53조 제6호), <b>부양가족수에서는 직계존속과 그 배우자 모두 제외</b>됩니다(별표 1 제1호나목2 단서). 입력하신 직계존속 " + r.parentsExcluded + "명을 부양가족수에서 빼고 계산했습니다. 노부모부양·공공임대주택에서는 제53조 제6호가 적용되지 않습니다.");
      } else if (code === "minor_cap") {
        items.push("<b>미성년 가입기간 상한(규칙 제10조 제6항)</b>이 적용되었습니다. 전체 " + fmtMonths(r.myTotalMonths) + " 중 미성년 기간(2023.12.31 이전 " + r.myPreRaw + "개월 → 최대 24개월, 2024.01.01 이후 합산 최대 60개월)을 조정해 인정기간은 " + r.myAdmittedMonths + "개월(" + fmtMonths(r.myAdmittedMonths) + "), 통장 점수는 " + r.myScore + "점입니다.");
      } else if (code === "account_cap") {
        items.push("<b>통장 점수 합산 상한 17점</b>이 적용되었습니다. 본인 " + r.myScore + "점 + 배우자 " + r.spousePoints + "점 = " + r.accountGeneralRaw + "점 → " + r.accountGeneral + "점(별표 1 비고 2).");
      } else if (code === "account_future") {
        items.push("<b>청약통장 최초 가입일이 공고일보다 뒤</b>라 공고일 기준 가입기간이 0개월(0점)입니다. 입주자모집공고일 현재 가입되어 있어야 합니다.");
      } else if (code === "disposal_future") {
        items.push("<b>주택 처분일이 공고일보다 뒤</b>라 공고일 현재 유주택으로 보아 무주택기간을 0점으로 계산했습니다.");
      } else if (code === "future") {
        items.push("무주택기간 기산일이 공고일보다 뒤라 무주택기간 0점으로 계산했습니다.");
      } else if (code === "invalid_date") {
        items.push("입주자모집공고일과 출생일을 모두 입력해야 무주택기간·통장 기간을 계산합니다.");
      }
    });
    r.notes.forEach(function (code) {
      if (code === "spouse_pre_marriage_sale") {
        items.push("<b>배우자가 혼인신고일 전에 처분한 주택은 신청자의 무주택기간에 영향을 주지 않습니다</b>(청약홈 안내). 배우자의 무주택 여부는 혼인신고일을 기준으로 봅니다.");
      } else if (code === "marriage_date_missing") {
        items.push("공고일이 만 30세 도달일보다 앞선데 혼인신고일이 비어 있습니다. 30세 전에 혼인했다면 혼인신고일을 입력해야 그 날부터 기산합니다.");
      }
    });
    return items;
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("[2026 청약가점 계산 결과]");
    lines.push("입주자모집공고일 " + (r.announceDate || "-"));
    var hDesc = r.hmode === "owner" ? "유주택 세대(0점)" :
      (r.hmode === "manual" ? "직접 입력 " + fmtMonths(r.housingMonths) :
        (r.housingStart ? r.housingStart + " 기산 · " + fmtMonths(r.housingMonths) : "—"));
    lines.push("① 무주택기간: " + r.housingScore + "점 (" + hDesc + ")");
    lines.push("② 부양가족수: " + r.depScore + "점 (인정 " + r.depCount + "명 · 배우자 " + r.spouseCount +
      " · 직계존속 " + r.parentsCount + " · 자녀 " + r.kidsCount +
      (r.parentsExcluded > 0 ? " · 직계존속 " + r.parentsExcluded + "명 제외" : "") + ")");
    var aLine = "③ 청약통장: " + r.accountGeneral + "점 (본인 " + r.myScore + "점 · 인정 " +
      fmtMonths(r.myAdmittedMonths) + (r.myMinorApplied ? " · 미성년 상한 적용" : "");
    if (r.spouseApplied) aLine += " + 배우자 " + r.spousePoints + "점";
    aLine += r.accountGeneralRaw > 17 ? " → 합산 17점 상한)" : ")";
    lines.push(aLine);
    lines.push("일반공급 합계: " + r.generalTotal + "점 / 84점");
    lines.push("특별공급 합계: " + r.specialTotal + "점 / 84점 (배우자 통장 합산 미적용)");
    lines.push("참고용 추정치 · 2026.11.24 시행 주택공급에 관한 규칙 별표 1 · https://jackdinealkim.github.io/daily-tools/32-subscription-score-calc/");
    return lines.join("\n");
  }

  var lastState = null;

  function renderA() {
    var st = readState();
    lastState = st;
    var r = SUB.compute(st);

    /* 조건부 필드 표시 */
    var married = st.spouse;
    var mw = $("#a-marriage-wrap"); if (mw) mw.hidden = !married;
    var sw = $("#a-spouse-account-wrap"); if (sw) sw.hidden = !married;
    var dw = $("#a-disposal-wrap"); if (dw) dw.hidden = st.hmode !== "auto";
    var pw = $("#a-spouse-pre-wrap"); if (pw) pw.hidden = st.hmode !== "auto";
    var man = $("#a-manual-wrap"); if (man) man.hidden = st.hmode !== "manual";

    /* 리드 */
    setHTML("#a-total", r.generalTotal + "<small>점</small>");
    setText("#a-out-k", "청약가점 · 일반공급 (84점 만점)");
    setHTML("#a-sub", "무주택기간 <b>" + r.housingScore + "점</b> + 부양가족 <b>" + r.depScore +
      "점</b> + 청약통장 <b>" + r.accountGeneral + "점</b>. 특별공급 합계는 <b>" + r.specialTotal +
      "점</b>" + (r.spouseApplied ? " (배우자 통장 합산 " + r.spousePoints + "점 제외)" : "") + "입니다.");

    /* 카드 3장 */
    setHTML("#a-card-h-v", r.housingScore + "<small>점</small>");
    setText("#a-card-h-sub", reasonText(r));
    setText("#a-card-h-tag", r.housingScore >= 32 ? "무주택기간 상한 32점" : "상한 32점");

    setHTML("#a-card-d-v", r.depScore + "<small>점</small>");
    setText("#a-card-d-sub", "인정 " + r.depCount + "명 · 배우자 " + r.spouseCount + " · 직계존속 " + r.parentsCount + " · 자녀 " + r.kidsCount);
    setText("#a-card-d-tag", r.parentsExcluded > 0 ? "직계존속 " + r.parentsExcluded + "명 제외됨 · 상한 35점" : "상한 35점 (6명 이상)");

    setHTML("#a-card-a-v", r.accountGeneral + "<small>점</small>");
    setText("#a-card-a-sub", "본인 " + r.myScore + "점 (" + fmtMonths(r.myAdmittedMonths) + ")" +
      (r.spouseApplied ? " + 배우자 " + r.spousePoints + "점" : (r.spouseCount ? " · 배우자 통장 없음" : "")));
    setText("#a-card-a-tag", r.accountGeneralRaw > 17 ? "합산 상한 17점 적용 · 특별공급은 본인 " + r.myScore + "점" :
      "특별공급은 배우자 합산 없이 " + r.accountSpecial + "점");

    /* KV 계산서 */
    var rows = [];
    function row(k, sub, v, cls) {
      rows.push('<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + esc(k) +
        (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="kv__v">' + esc(v) + "</span></div>");
    }
    row("① 무주택기간", reasonText(r), r.housingScore + "점");
    row("② 부양가족수", "본인 제외 · 인정 " + r.depCount + "명" +
      (r.parentsExcluded > 0 ? " (직계존속 " + r.parentsExcluded + "명 제외)" : ""), r.depScore + "점");
    row("③ 청약통장 · 본인", r.myAdmittedMonths > 0 ? "인정 " + fmtMonths(r.myAdmittedMonths) + " (" + r.myAdmittedMonths + "개월)" +
      (r.myMinorApplied ? " · 미성년 상한" : "") : "공고일까지 가입 이력 없음", r.myScore + "점");
    if (r.spouseCount > 0) {
      row("③ 청약통장 · 배우자 합산", r.spouseAdmittedMonths > 0 ? "배우자 " + fmtMonths(r.spouseAdmittedMonths) + "의 50% = " + r.spouseHalfMonths + "개월 → " + r.spousePoints + "점 (최대 3점)" : "배우자 통장 미입력", "+" + r.spousePoints + "점");
    }
    row("③ 청약통장 합계", r.accountGeneralRaw > 17 ? "본인 " + r.myScore + " + 배우자 " + r.spousePoints + " = " + r.accountGeneralRaw + " → 상한 17점" : "본인 " + r.myScore + (r.spouseApplied ? " + 배우자 " + r.spousePoints : ""), r.accountGeneral + "점");
    row("일반공급 가점 합계", "무주택기간 + 부양가족수 + 청약통장(배우자 합산)", r.generalTotal + "점 / 84점", "kv__row--sum kv__row--total");
    row("특별공급 가점 합계", "배우자 통장 합산 미적용 · 본인 통장 " + r.myScore + "점", r.specialTotal + "점 / 84점");
    setHTML("#a-kv", rows.join(""));

    /* 경고 */
    var wbox = $("#a-warn");
    if (wbox) {
      var items = warnHTML(r);
      if (items.length) {
        wbox.hidden = false;
        wbox.innerHTML = "<b>부적격 방지 경고</b><ul>" + items.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul>";
      } else {
        wbox.hidden = true;
        wbox.innerHTML = "";
      }
    }

    /* 보충 설명 */
    var noteTxt;
    if (st.hmode === "owner") {
      noteTxt = "유주택 세대(주택 보유 중)는 무주택기간 0점입니다. 주택을 처분한 뒤에는 계산 방식을 '자동 계산'으로 바꾸고 처분일을 넣으면 처분 후 무주택자가 된 날부터 다시 산정됩니다.";
    } else if (st.hmode === "manual") {
      noteTxt = "무주택기간을 직접 입력한 " + fmtMonths(r.housingMonths) + "(" + r.housingMonths + "개월)으로 계산했습니다. 1년 미만 2점, 1년마다 2점씩 올라 15년 이상 32점입니다.";
    } else if (r.housingReason === "under30") {
      noteTxt = "만 30세 미만 미혼 무주택자는 무주택기간 0점입니다(별표 1 제1호가목3). 만 30세가 되면 그날부터 기산합니다.";
    } else if (r.housingStart) {
      noteTxt = "무주택기간은 " + r.housingStart + "부터 공고일 " + st.announceDate + "까지 " + fmtMonths(r.housingMonths) + "(" + r.housingMonths + "개월)로 계산했습니다. 기산일은 만 30세 도달일·30세 전 혼인신고일 중 빠른 날과 주택 처분일 중 늦은 날입니다.";
    } else {
      noteTxt = "입주자모집공고일과 출생일을 입력하면 무주택기간을 자동으로 계산합니다.";
    }
    noteTxt += " 날짜는 달력 기준 꽉 찬 개월로 셉니다. 실제 가점은 주민등록표·가족관계증명서·등기사항증명서로 사업주체가 판정합니다.";
    setText("#a-notes", noteTxt);

    /* 복사 문구 */
    var btn = $("#a-copy");
    if (btn) btn.dataset.summary = buildSummary(r);

    renderB();
  }

  function renderB() {
    var st = lastState || readState();
    var r0 = SUB.compute(st);
    var sims = [0, 1, 3, 5].map(function (off) {
      return { off: off, r: off === 0 ? r0 : SUB.simulate(st, off) };
    });
    var last = sims[sims.length - 1];

    setHTML("#b-lead", last.r.generalTotal + "<small>점</small>");
    setText("#b-lead-k", "5년 뒤 예상 가점 · 일반공급 (84점 만점)");
    var delta = last.r.generalTotal - r0.generalTotal;
    setHTML("#b-lead-sub", "공고일 기준 <b>" + r0.generalTotal + "점</b> → 5년 뒤 <b>" + last.r.generalTotal +
      "점</b> (" + (delta >= 0 ? "+" : "") + delta + "점). 부양가족 구조와 주택 보유 상태가 그대로라고 가정했습니다.");

    var tb = $("#b-timeline-tbody");
    if (tb) {
      var html = "";
      sims.forEach(function (s) {
        var rr = s.r;
        var label = s.off === 0 ? "공고일 (" + (st.announceDate || "-") + ")" :
          "+" + s.off + "년 (" + addYears(st.announceDate, s.off) + ")";
        var d = rr.generalTotal - r0.generalTotal;
        html += '<tr' + (s.off === 0 ? ' class="is-now"' : "") + ">" +
          "<td>" + esc(label) + "</td>" +
          '<td class="num">' + rr.housingScore + "점</td>" +
          '<td class="num">' + rr.depScore + "점</td>" +
          '<td class="num">' + rr.accountGeneral + "점</td>" +
          '<td class="num"><b>' + rr.generalTotal + "점</b></td>" +
          '<td class="num col-sm-hide">' + rr.specialTotal + "점</td>" +
          '<td class="num col-sm-hide">' + (s.off === 0 ? "—" : (d >= 0 ? "+" : "") + d + "점") + "</td></tr>";
      });
      tb.innerHTML = html;
    }

    var htb = $("#b-house-tbody");
    if (htb) {
      var curCount = Math.min(6, r0.depCount);
      var hh = "";
      SUB.householdRows().forEach(function (row) {
        hh += '<tr' + (row.count === curCount ? ' class="is-now"' : "") + ">" +
          "<td>" + esc(row.label) + (row.count === curCount ? " · 현재" : "") + "</td>" +
          '<td class="num">' + (row.count >= 6 ? "6명 이상" : row.count + "명") + "</td>" +
          '<td class="num">' + row.depScore + "점</td>" +
          '<td class="num"><b>' + row.maxTotal + "점</b></td></tr>";
      });
      htb.innerHTML = hh;
    }

    var bnote = $("#b-note");
    if (bnote) {
      bnote.textContent = "시간 경과 시뮬레이터는 현재 입력한 출생일·혼인신고일·처분일·부양가족·통장 가입일을 그대로 두고 입주자모집공고일만 1년·3년·5년 뒤로 옮겨 다시 계산합니다. 부양가족 변동(출생·혼인·세대 분리)과 주택 보유 변동은 반영하지 않았습니다. 가구 규모별 최대 점수는 무주택기간 32점 + 청약통장 17점 + 부양가족수 점수의 합계입니다.";
    }

    var bb = $("#b-copy");
    if (bb) {
      var lines = ["[2026 청약가점 시간 경과 시뮬레이션]"];
      sims.forEach(function (s) {
        var rr = s.r;
        var label = s.off === 0 ? "공고일" : "+" + s.off + "년";
        lines.push(label + " " + addYears(st.announceDate, s.off) + ": 무주택 " + rr.housingScore + " + 부양 " +
          rr.depScore + " + 통장 " + rr.accountGeneral + " = 일반공급 " + rr.generalTotal + "점 / 특별공급 " + rr.specialTotal + "점");
      });
      lines.push("참고용 추정치 · 부양가족·주택 보유 상태 동일 가정 · https://jackdinealkim.github.io/daily-tools/32-subscription-score-calc/");
      bb.dataset.summary = lines.join("\n");
    }
  }

  function showTab(key) {
    ["a", "b"].forEach(function (k) {
      var tab = $("#tab-" + k), pane = $("#pane-" + k);
      if (tab) tab.setAttribute("aria-selected", k === key ? "true" : "false");
      if (pane) pane.hidden = k !== key;
    });
  }

  /* ---------------------------------------------------------------- 프리셋 */
  function setInput(sel, v) { var el = $(sel); if (el) el.value = v == null ? "" : String(v); }
  function setCheck(sel, on) { var el = $(sel); if (el) el.checked = !!on; }

  function applyPreset(key) {
    var p = SUB.PRESETS[key];
    if (!p) return;
    setInput("#a-announce", p.announceDate);
    setInput("#a-birth", p.birthDate);
    setCheck("#a-married", p.spouse);
    setInput("#a-marriage", p.marriageDate);
    setInput("#a-hmode", p.hmode);
    setInput("#a-manual-years", p.manualYears);
    setInput("#a-manual-months", p.manualMonths);
    setInput("#a-disposal", p.disposalDate);
    setCheck("#a-spouse-pre", p.spousePreMarriageSale);
    setInput("#a-par-self", p.parentsSelf);
    setInput("#a-par-spouse", p.parentsSpouse);
    setInput("#a-child-minor", p.childrenMinor);
    setInput("#a-child-adult", p.childrenAdult);
    setCheck("#a-senior-owner", p.seniorOwner);
    setInput("#a-account", p.accountStart);
    setInput("#a-spouse-account", p.spouseAccountStart);
    document.querySelectorAll(".chips--presets .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", c.dataset.preset === key ? "true" : "false");
    });
    renderA();
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* noop */ }
    document.body.removeChild(ta);
    done();
  }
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

  /* ---------------------------------------------------------------- 초기화 */
  document.addEventListener("DOMContentLoaded", function () {
    /* 탭 */
    document.querySelectorAll(".tabs .tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        showTab(tab.dataset.pane);
        var out = $("#pane-" + tab.dataset.pane + " .calc__out");
        if (out && window.innerWidth <= 900) out.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    /* 입력 이벤트 */
    ["#a-announce", "#a-birth", "#a-marriage", "#a-hmode", "#a-manual-years", "#a-manual-months",
      "#a-disposal", "#a-par-self", "#a-par-spouse", "#a-child-minor", "#a-child-adult",
      "#a-account", "#a-spouse-account", "#a-married", "#a-spouse-pre", "#a-senior-owner"
    ].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", function () {
        document.querySelectorAll(".chips--presets .chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
        renderA();
      });
    });

    /* 프리셋 */
    document.querySelectorAll(".chips--presets .chip").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.dataset.preset); });
    });

    /* ① → ② 이동 */
    var toSim = $("#a-to-sim");
    if (toSim) {
      toSim.addEventListener("click", function () {
        showTab("b");
        var out = $("#pane-b .calc__out");
        if (out && window.innerWidth <= 900) out.scrollIntoView({ behavior: "smooth", block: "start" });
        else if ($("#calc")) $("#calc").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    bindCopy("#a-copy");
    bindCopy("#b-copy");

    /* 초기값 = 프리셋 ① (HTML 기본값과 같음) */
    applyPreset("p1");
    showTab("a");
  });

  /* ---------------------------------------------------------------- 검증용 노출 */
  window.__SUBSCORE = {
    constants: {
      MAX_HOUSING: SUB.MAX_HOUSING, MAX_DEP: SUB.MAX_DEP, MAX_ACCOUNT: SUB.MAX_ACCOUNT,
      MAX_TOTAL: SUB.MAX_TOTAL, SPOUSE_MAX: SUB.SPOUSE_MAX,
      MINOR_PRE_CAP: SUB.MINOR_PRE_CAP, MINOR_TOTAL_CAP: SUB.MINOR_TOTAL_CAP,
      PRE_CUTOFF: SUB.PRE_CUTOFF
    },
    PRESETS: SUB.PRESETS,
    HOUSEHOLD_ROWS: SUB.HOUSEHOLD_ROWS,
    housingMonthsScore: SUB.housingMonthsScore,
    accountPoints: SUB.accountPoints,
    depPoints: SUB.depPoints,
    accountMonths: SUB.accountMonths,
    compute: SUB.compute,
    simulate: SUB.simulate,
    householdRows: SUB.householdRows
  };
})();
