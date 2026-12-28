/* 2026년 귀속 연말정산 의료비·교육비·기부금·보장성보험료 세액공제 계산기
   근거: 소득세법 제47조(근로소득공제), 제59조의4(특별세액공제 — 보험료·의료비·교육비·기부금),
         같은 법 시행령 제118조의4(보험료)·제118조의5(의료비)·제118조의6(교육비),
         조세특례제한법 제58조(고향사랑기부금)·제76조(정치자금기부금)
   2026년 귀속 기준(2026. 1. 1.~12. 31. 지급분, 2027년 1~2월 연말정산).
   100% 브라우저 로컬 처리. 입력값은 서버로 전송하지 않는다. */
(function () {
  "use strict";

  var MAN = 10000;
  var MED_GENERAL_CAP = 7000000;      /* 일반 부양가족 의료비 연 700만 원 한도 */
  var EDU_RATE = 15;                  /* 교육비 15% */
  var EDU_CAPS = {
    self: null,                       /* 본인 — 한도 없음 */
    preschool: 3000000,               /* 취학 전 아동 */
    elem12: 3000000,                  /* 초등 1~2학년(9세 미만) */
    school: 3000000,                  /* 초·중·고 */
    college: 9000000,                 /* 대학생 */
    disability: null                  /* 장애인 특수교육비 — 한도 없음 */
  };
  var EDU_TYPES = ["self", "preschool", "elem12", "school", "college", "disability"];
  var EDU_LABEL = {
    self: "본인", preschool: "취학 전 아동", elem12: "초등 1~2학년(9세 미만)",
    school: "초·중·고", college: "대학생", disability: "장애인 특수교육비"
  };
  var INS_GENERAL_CAP = 1000000;      /* 보장성보험료 연 100만 원 한도 */
  var INS_DISABLED_CAP = 1000000;     /* 장애인전용 보장성보험료 연 100만 원 한도 */
  var HOMETOWN_CAP = 20000000;        /* 고향사랑기부금 연 2,000만 원 한도 */
  var POLITICAL_TIER = 30000000;      /* 정치자금기부금 3,000만 원 초과 25% */
  var GENERAL_RATE_TIER = 10000000;   /* 특례·일반기부금 1,000만 원 초과분 30% */
  var STANDARD_CREDIT = 130000;       /* 표준세액공제 13만 원(근로소득자) */
  var PAY_CAP = 20000000;             /* 근로소득공제 한도 */
  var MAX_EDU_ROWS = 10;

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function intOf(v) { return Math.max(0, Math.floor(Number(v) || 0)); }
  function pctFloor(base, pct) {
    base = Math.max(0, Math.floor(base));
    return Math.floor(base * pct / 100);
  }
  function won(n) { return Math.round(Number(n) || 0).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(Number(n) || 0);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 10000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / 10000), rest = abs % 10000;
    if (!rest) return out + man.toLocaleString("ko-KR") + "만 원";
    return out + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function manNum(n) { return Math.round(n / 10000); }

  var MEDL = {};

  /* 근로소득금액 = 총급여 − 근로소득공제(소득세법 제47조) */
  MEDL.earned = function (gross) {
    var g = Math.max(0, Math.floor(gross || 0));
    var ded;
    if (g <= 5000000) ded = Math.floor(g * 70 / 100);
    else if (g <= 15000000) ded = 3500000 + Math.floor((g - 5000000) * 40 / 100);
    else if (g <= 45000000) ded = 7500000 + Math.floor((g - 15000000) * 15 / 100);
    else if (g <= 100000000) ded = 12000000 + Math.floor((g - 45000000) * 5 / 100);
    else ded = 14750000 + Math.floor((g - 100000000) * 2 / 100);
    if (ded > PAY_CAP) ded = PAY_CAP;
    if (ded > g) ded = g;
    return g - ded;
  };

  /* 의료비 — 3% 문턱을 일반 → 본인·65세 이상·6세 이하·장애인·중증 → 미숙아 → 난임 순서로 차감 */
  MEDL.medical = function (gross, mg, ms, mp, mi) {
    var g = Math.max(0, Math.floor(gross || 0));
    var thr = Math.floor(g * 3 / 100);
    var rem = thr;
    var aGen = Math.max(0, mg - rem); rem = Math.max(0, rem - mg);
    var aSpec = Math.max(0, ms - rem); rem = Math.max(0, rem - ms);
    var aPre = Math.max(0, mp - rem); rem = Math.max(0, rem - mp);
    var aInf = Math.max(0, mi - rem);

    var genBase = Math.min(aGen, MED_GENERAL_CAP);
    var specBase = aSpec, preBase = aPre, infBase = aInf;
    var gen = pctFloor(genBase, 15);
    var spec = pctFloor(specBase, 15);
    var pre = pctFloor(preBase, 20);
    var inf = pctFloor(infBase, 30);
    return {
      threshold: thr, mg: mg, ms: ms, mp: mp, mi: mi,
      aGen: aGen, aSpec: aSpec, aPre: aPre, aInf: aInf,
      genBase: genBase, specBase: specBase, preBase: preBase, infBase: infBase,
      gen: gen, spec: spec, pre: pre, inf: inf,
      base: genBase + specBase + preBase + infBase,
      credit: gen + spec + pre + inf,
      over: Math.max(0, aGen - MED_GENERAL_CAP)
    };
  };

  /* 교육비 — 1인(행)마다 한도 적용 후 15%, 행 단위 원 미만 버림 */
  MEDL.education = function (rows) {
    var out = [], tot = 0, over = 0, baseSum = 0;
    (rows || []).forEach(function (r) {
      var typ = EDU_CAPS.hasOwnProperty(r.type) ? r.type : "school";
      var amt = Math.max(0, Math.floor(r.amount || 0));
      var cap = EDU_CAPS[typ];
      var base = cap === null ? amt : Math.min(amt, cap);
      if (cap !== null && amt > cap) over += amt - cap;
      var cr = pctFloor(base, EDU_RATE);
      baseSum += base; tot += cr;
      out.push({ type: typ, amount: amt, cap: cap, base: base, credit: cr });
    });
    return { rows: out, base: baseSum, credit: tot, over: over };
  };

  /* 고향사랑기부금(조세특례제한법 제58조, 2026년 기부분) */
  MEDL.hometownCredit = function (amt, disaster) {
    var a = Math.min(Math.max(0, Math.floor(amt || 0)), HOMETOWN_CAP);
    var first = Math.floor(100000 * 100 / 110);       /* 90,909 */
    if (a <= 100000) return Math.floor(a * 100 / 110);
    if (a <= 200000) return first + pctFloor(a - 100000, 40);
    return first + pctFloor(100000, 40) + pctFloor(a - 200000, disaster ? 30 : 15);
  };

  /* 정치자금기부금(조세특례제한법 제76조) */
  MEDL.politicalCredit = function (amt, earned) {
    var a = Math.min(Math.max(0, Math.floor(amt || 0)), Math.max(0, earned));
    var first = Math.floor(100000 * 100 / 110);
    if (a <= 100000) return Math.floor(a * 100 / 110);
    if (a <= POLITICAL_TIER) return first + pctFloor(a - 100000, 15);
    return first + pctFloor(POLITICAL_TIER - 100000, 15) + pctFloor(a - POLITICAL_TIER, 25);
  };

  /* 특례·일반기부금 한도와 공제율(소득세법 제59조의4 제4항) */
  MEDL.generalDonation = function (earned, tukIn, otherIn, relIn) {
    var tukUsed = Math.min(tukIn, earned);
    var A = Math.max(0, earned - tukUsed);
    var limit;
    if (relIn > 0) limit = pctFloor(A, 10) + Math.min(pctFloor(A, 20), otherIn);
    else limit = pctFloor(A, 30);
    var totalIn = otherIn + relIn;
    var used = Math.min(totalIn, limit);
    var otherUsed = Math.min(otherIn, used);
    var relUsed = used - otherUsed;
    var s = tukUsed + used;
    var credit = s <= GENERAL_RATE_TIER
      ? pctFloor(s, 15)
      : pctFloor(GENERAL_RATE_TIER, 15) + pctFloor(s - GENERAL_RATE_TIER, 30);
    return {
      earned: earned, A: A, tukIn: tukIn, otherIn: otherIn, relIn: relIn,
      tukUsed: tukUsed, limit: limit, used: used, otherUsed: otherUsed, relUsed: relUsed,
      credit: credit, total: s,
      carryTuk: tukIn - tukUsed, carryOther: otherIn - otherUsed, carryRel: relIn - relUsed
    };
  };

  MEDL.norm = function (raw) {
    raw = raw || {};
    var edu = [];
    (raw.edu || []).slice(0, MAX_EDU_ROWS).forEach(function (r) {
      var typ, amt;
      if (Object.prototype.toString.call(r) === "[object Array]") { typ = r[0]; amt = r[1]; }
      else { typ = r && r.type; amt = r && r.amount; }
      if (!EDU_CAPS.hasOwnProperty(typ)) typ = "school";
      edu.push({ type: typ, amount: Math.max(0, Math.floor(Number(amt) || 0)) });
    });
    return {
      gross: intOf(raw.gross),
      medGeneral: intOf(raw.medGeneral),
      medSpecial: intOf(raw.medSpecial),
      medPremature: intOf(raw.medPremature),
      medInfertility: intOf(raw.medInfertility),
      edu: edu,
      hometown: intOf(raw.hometown),
      political: intOf(raw.political),
      tukrye: intOf(raw.tukrye),
      genOther: intOf(raw.genOther),
      genReligious: intOf(raw.genReligious),
      insGeneral: intOf(raw.insGeneral),
      insDisabled: intOf(raw.insDisabled),
      disaster: !!raw.disaster
    };
  };

  MEDL.calc = function (raw) {
    var i = MEDL.norm(raw);
    var earned = MEDL.earned(i.gross);
    var med = MEDL.medical(i.gross, i.medGeneral, i.medSpecial, i.medPremature, i.medInfertility);
    var edu = MEDL.education(i.edu);
    var hhBase = Math.min(i.hometown, HOMETOWN_CAP);
    var hh = MEDL.hometownCredit(hhBase, i.disaster);
    var polBase = Math.min(i.political, earned);
    var pol = MEDL.politicalCredit(i.political, earned);
    var gen = MEDL.generalDonation(earned, i.tukrye, i.genOther, i.genReligious);
    var insGBase = Math.min(i.insGeneral, INS_GENERAL_CAP);
    var insDBase = Math.min(i.insDisabled, INS_DISABLED_CAP);
    var insG = pctFloor(insGBase, 12);
    var insD = pctFloor(insDBase, 15);
    var ins = insG + insD;

    var incomeTotal = med.credit + edu.credit + hh + pol + gen.credit + ins;
    var local = pctFloor(incomeTotal, 10);
    var total = incomeTotal + local;

    return {
      input: i, gross: i.gross, earned: earned,
      med: med, edu: edu,
      hometown: { amount: i.hometown, base: hhBase, over: i.hometown - hhBase, credit: hh, disaster: i.disaster },
      political: { amount: i.political, base: polBase, over: i.political - polBase, credit: pol },
      general: gen,
      insurance: { genBase: insGBase, disBase: insDBase, gen: insG, dis: insD, credit: ins, overG: i.insGeneral - insGBase, overD: i.insDisabled - insDBase },
      incomeTotal: incomeTotal, local: local, total: total,
      standardBetter: incomeTotal < STANDARD_CREDIT,
      standardDiff: incomeTotal - STANDARD_CREDIT
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = MEDL;
  if (typeof document === "undefined") return;
  window.MED = MEDL;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lastText = "";
  var shareTimer = null;
  var activePreset = "";

  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }

  /* ---------------------------------------------------- 교육비 행 */
  function eduRowHtml(type, amount) {
    var opts = EDU_TYPES.map(function (t) {
      return '<option value="' + t + '"' + (t === type ? " selected" : "") + ">" + EDU_LABEL[t] + "</option>";
    }).join("");
    return '<div class="edu-row">' +
      '<select class="sel edu-row__type" aria-label="교육비 유형">' + opts + "</select>" +
      '<div class="unit-row edu-row__amt"><input class="ipt ipt--num" type="text" inputmode="numeric" ' +
      'aria-label="교육비 금액 (원)" placeholder="0" value="' + (amount ? won(amount) : "") + '"><span class="suffix">원</span></div>' +
      '<button type="button" class="btn btn--ghost btn--sm edu-row__del" aria-label="이 교육비 행 삭제">×</button>' +
      "</div>";
  }

  function addEduRow(type, amount) {
    var list = $("#edu-list");
    if (list.children.length >= MAX_EDU_ROWS) return;
    var wrap = document.createElement("div");
    wrap.innerHTML = eduRowHtml(type || "elem12", amount || 0);
    list.appendChild(wrap.firstChild);
    bindEduRow(list.lastChild);
  }

  function bindEduRow(row) {
    var sel = $(".edu-row__type", row);
    var ipt = $("input", row);
    var del = $(".edu-row__del", row);
    sel.addEventListener("change", function () { clearPreset(); render(); });
    ipt.addEventListener("input", function () { comma(ipt); clearPreset(); render(); });
    del.addEventListener("click", function () {
      row.parentNode.removeChild(row);
      clearPreset(); render();
    });
  }

  function setEduRows(rows) {
    var list = $("#edu-list");
    list.innerHTML = "";
    (rows || []).slice(0, MAX_EDU_ROWS).forEach(function (r) {
      addEduRow(r[0], r[1]);
    });
  }

  function readEduRows() {
    return $$("#edu-list .edu-row").map(function (row) {
      return { type: $(".edu-row__type", row).value, amount: num($("input", row).value) };
    });
  }

  /* ---------------------------------------------------- 읽기/쓰기 */
  function read() {
    return {
      gross: num($("#gross").value) * MAN,
      medGeneral: num($("#med-general").value),
      medSpecial: num($("#med-special").value),
      medPremature: num($("#med-premature").value),
      medInfertility: num($("#med-infertility").value),
      edu: readEduRows(),
      hometown: num($("#hometown").value),
      political: num($("#political").value),
      tukrye: num($("#tukrye").value),
      genOther: num($("#gen-other").value),
      genReligious: num($("#gen-religious").value),
      insGeneral: num($("#ins-general").value),
      insDisabled: num($("#ins-disabled").value),
      disaster: $("#disaster").checked
    };
  }

  function writeInputs(q) {
    var n = MEDL.norm(q);
    $("#gross").value = n.gross ? won(manNum(n.gross)) : "";
    $("#med-general").value = n.medGeneral ? won(n.medGeneral) : "";
    $("#med-special").value = n.medSpecial ? won(n.medSpecial) : "";
    $("#med-premature").value = n.medPremature ? won(n.medPremature) : "";
    $("#med-infertility").value = n.medInfertility ? won(n.medInfertility) : "";
    setEduRows(n.edu.map(function (r) { return [r.type, r.amount]; }));
    $("#hometown").value = n.hometown ? won(n.hometown) : "";
    $("#political").value = n.political ? won(n.political) : "";
    $("#tukrye").value = n.tukrye ? won(n.tukrye) : "";
    $("#gen-other").value = n.genOther ? won(n.genOther) : "";
    $("#gen-religious").value = n.genReligious ? won(n.genReligious) : "";
    $("#ins-general").value = n.insGeneral ? won(n.insGeneral) : "";
    $("#ins-disabled").value = n.insDisabled ? won(n.insDisabled) : "";
    $("#disaster").checked = !!n.disaster;
  }

  /* ---------------------------------------------------- 프리셋 4종 */
  var PRESETS = {
    p1: { gross: 50000000, medGeneral: 0, medSpecial: 3000000, medPremature: 0, medInfertility: 0,
          edu: [], hometown: 0, political: 0, tukrye: 0, genOther: 0, genReligious: 0,
          insGeneral: 600000, insDisabled: 0, disaster: false },
    p2: { gross: 60000000, medGeneral: 0, medSpecial: 1000000, medPremature: 2000000, medInfertility: 3000000,
          edu: [], hometown: 200000, political: 0, tukrye: 0, genOther: 0, genReligious: 0,
          insGeneral: 800000, insDisabled: 0, disaster: false },
    p3: { gross: 65000000, medGeneral: 3000000, medSpecial: 0, medPremature: 0, medInfertility: 0,
          edu: [["elem12", 3000000], ["preschool", 2000000]], hometown: 0, political: 0, tukrye: 0,
          genOther: 0, genReligious: 1000000, insGeneral: 1000000, insDisabled: 0, disaster: false },
    p4: { gross: 55000000, medGeneral: 2000000, medSpecial: 2500000, medPremature: 0, medInfertility: 0,
          edu: [["college", 5000000]], hometown: 0, political: 0, tukrye: 0,
          genOther: 1000000, genReligious: 0, insGeneral: 1000000, insDisabled: 0, disaster: false }
  };

  function syncPreset(key) {
    activePreset = key || "";
    $$(".chip[data-preset]").forEach(function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-preset") === activePreset ? "true" : "false");
    });
  }
  function clearPreset() { syncPreset(""); }

  function applyPreset(key) {
    if (!PRESETS[key]) return;
    writeInputs(PRESETS[key]);
    syncPreset(key);
    render();
  }

  /* ---------------------------------------------------- 결과 렌더 */
  function kvRow(k, sub, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="kv__v">' + v + "</span></div>";
  }

  function localAllocate(items, localTotal) {
    /* 항목별 소득세 공제에 지방소득세 10%를 배분하고, 버림 차이는 가장 큰 항목에 보정 */
    var sum = 0, maxI = -1, maxV = -1;
    var out = items.map(function (x, i) {
      var l = Math.floor(x.income * 10 / 100);
      sum += l;
      if (x.income > maxV) { maxV = x.income; maxI = i; }
      return l;
    });
    if (maxI >= 0) out[maxI] += localTotal - sum;
    return out;
  }

  function render() {
    var inp = read();
    var r = MEDL.calc(inp);
    var hasGross = inp.gross > 0;

    /* 경고 */
    var msgs = [];
    if (!hasGross) msgs.push("총급여를 넣어야 의료비 3% 문턱과 기부금 한도가 정확해집니다.");
    if (inp.medGeneral > 0 && r.med.over > 0) {
      msgs.push("일반 부양가족 의료비는 3% 문턱 차감 후 연 700만 원까지만 공제됩니다. 넘는 " +
        wonKo(r.med.over) + "은 공제 대상이 아닙니다.");
    }
    if (r.edu.over > 0) {
      msgs.push("교육비 1인 한도를 넘는 " + wonKo(r.edu.over) + "은 공제 대상이 아닙니다.");
    }
    if (r.hometown.over > 0) {
      msgs.push("고향사랑기부금은 연 2,000만 원까지만 공제 대상입니다. 넘는 " + wonKo(r.hometown.over) + "은 공제되지 않습니다.");
    }
    var carry = r.general.carryTuk + r.general.carryOther + r.general.carryRel;
    if (carry > 0) {
      msgs.push("기부금 한도를 넘은 " + wonKo(carry) + "은 올해 공제되지 않고, 다음 과세기간부터 10년간 이월해 공제받을 수 있습니다(정치자금·고향사랑기부금은 이월 불가).");
    }
    if (r.insurance.overG > 0 || r.insurance.overD > 0) {
      msgs.push("보장성보험료는 각각 연 100만 원까지만 공제됩니다.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    /* 큰 숫자 */
    var big = $("#rbig"), sub = $("#rsub");
    big.innerHTML = won(r.total) + "<small>원</small>";
    sub.innerHTML = "소득세 세액공제 <b>" + won(r.incomeTotal) + "원</b> + 지방소득세 <b>" + won(r.local) + "원</b>";

    /* 요약 KV */
    var kv = "";
    kv += kvRow("총급여", "2026년 귀속 · 비과세 제외", won(r.gross) + " 원");
    kv += kvRow("근로소득금액", "근로소득공제 " + won(r.gross - r.earned) + " 차감 · 기부금 한도 기준", won(r.earned) + " 원");
    kv += kvRow("의료비 3% 문턱", "총급여 × 3%", won(r.med.threshold) + " 원");
    kv += kvRow("의료비 세액공제", "공제 대상 " + won(r.med.base) + "원", won(r.med.credit) + " 원");
    kv += kvRow("교육비 세액공제", "공제 대상 " + won(r.edu.base) + "원 · 15%", won(r.edu.credit) + " 원");
    kv += kvRow("기부금 세액공제", "고향사랑 " + won(r.hometown.credit) + " + 정치 " + won(r.political.credit) +
      " + 특례·일반 " + won(r.general.credit) + " (소득세)", won(r.hometown.credit + r.political.credit + r.general.credit) + " 원");
    kv += kvRow("보장성보험료 세액공제", "공제 대상 " + won(r.insurance.genBase + r.insurance.disBase) + "원", won(r.insurance.credit) + " 원");
    kv += kvRow("특별세액공제 합계", "소득세 기준 · 표준세액공제 13만 원과 비교", won(r.incomeTotal) + " 원", "kv__row--sum");
    kv += kvRow("지방소득세", "소득세 세액공제 × 10%", won(r.local) + " 원");
    kv += kvRow("총 환급 예상", "소득세 + 지방소득세 · 결정세액 한도 내", won(r.total) + " 원", "kv__row--sum");
    $("#rkv").innerHTML = kv;

    /* 판정 */
    var verdict, vn;
    if (r.standardBetter) {
      verdict = "특별세액공제 합계(소득세) <b>" + won(r.incomeTotal) + "원</b>이 표준세액공제 <b>130,000원</b>보다 " +
        won(Math.abs(r.standardDiff)) + "원 적습니다. 표준세액공제가 유리할 수 있습니다(참고).";
      vn = "표준세액공제를 고르면 건강·고용보험료·주택자금 특별소득공제와 월세 세액공제까지 함께 포기하게 되므로, 실제 유불리는 홈택스 연말정산 미리보기로 확인하세요.";
    } else if (r.incomeTotal === STANDARD_CREDIT) {
      verdict = "특별세액공제 합계(소득세) <b>" + won(r.incomeTotal) + "원</b>으로 표준세액공제 <b>130,000원</b>과 같습니다.";
      vn = "같은 금액이라면 특별세액공제를 신청하는 편이 낫습니다. 표준세액공제를 고르면 건강·고용보험료 소득공제 등을 함께 포기하게 됩니다.";
    } else {
      verdict = "특별세액공제 합계(소득세) <b>" + won(r.incomeTotal) + "원</b>이 표준세액공제 <b>130,000원</b>보다 " +
        won(r.standardDiff) + "원 많습니다. 항목별 신청이 유리합니다.";
      vn = "표준세액공제 13만 원은 특별세액공제뿐 아니라 건강·고용보험료 소득공제와 월세 세액공제를 모두 신청하지 않을 때 받는 최저한입니다. 이 비교는 특별세액공제 소득세 합계만 본 참고값입니다.";
    }
    $("#verdict").innerHTML = verdict;
    $("#verdict-n").textContent = vn;

    /* 공제 항목별 합계 */
    var items = [
      { name: "의료비", sub: "일반 700만 한도 · 난임 30%", base: r.med.base, income: r.med.credit },
      { name: "교육비", sub: "1인 한도 적용 · 15%", base: r.edu.base, income: r.edu.credit },
      { name: "기부금 — 고향사랑", sub: "10~20만 원 40%", base: r.hometown.base, income: r.hometown.credit },
      { name: "기부금 — 정치자금", sub: "10만 원 초과 15%", base: r.political.base, income: r.political.credit },
      { name: "기부금 — 특례·일반", sub: "1,000만 원 초과분 30%", base: r.general.total, income: r.general.credit },
      { name: "보장성보험료", sub: "일반 12% · 장애인전용 15%", base: r.insurance.genBase + r.insurance.disBase, income: r.insurance.credit }
    ];
    var locals = localAllocate(items, r.local);
    var rowsHtml = items.map(function (x, i) {
      return "<tr><td>" + x.name + '<span class="td-sub">' + x.sub + "</span></td>" +
        '<td class="num">' + won(x.base) + "</td>" +
        '<td class="num">' + won(x.income) + "</td>" +
        '<td class="num">' + won(locals[i]) + "</td>" +
        '<td class="num">' + won(x.income + locals[i]) + "</td></tr>";
    }).join("");
    rowsHtml += '<tr class="is-now"><td>합계</td><td class="num">—</td>' +
      '<td class="num">' + won(r.incomeTotal) + "</td>" +
      '<td class="num">' + won(r.local) + "</td>" +
      '<td class="num">' + won(r.total) + "</td></tr>";
    $("#sum-body").innerHTML = rowsHtml;

    /* 의료비 구분별 */
    var med = r.med;
    var medRows = [
      { k: "일반 부양가족", s: "배우자·자녀·65세 미만 부모님", amt: med.mg, after: med.aGen, base: med.genBase, rate: "15%", cr: med.gen },
      { k: "본인·65세 이상·6세 이하·장애인·중증질환", s: "건강보험 산정특례자 포함", amt: med.ms, after: med.aSpec, base: med.specBase, rate: "15%", cr: med.spec },
      { k: "미숙아·선천성이상아", s: "한도 없음", amt: med.mp, after: med.aPre, base: med.preBase, rate: "20%", cr: med.pre },
      { k: "난임시술비", s: "보조생식술·처방 의약품", amt: med.mi, after: med.aInf, base: med.infBase, rate: "30%", cr: med.inf }
    ];
    $("#med-body").innerHTML = medRows.map(function (x) {
      return "<tr" + (x.amt > 0 ? "" : ' class="is-off"') + "><td>" + x.k + '<span class="td-sub">' + x.s + "</span></td>" +
        '<td class="num">' + won(x.amt) + "</td>" +
        '<td class="num">' + won(x.after) + "</td>" +
        '<td class="num">' + won(x.base) + "</td>" +
        '<td class="num">' + x.rate + "</td>" +
        '<td class="num">' + won(x.cr) + "</td></tr>";
    }).join("") + '<tr class="is-now"><td>합계</td><td class="num">' + won(med.mg + med.ms + med.mp + med.mi) +
      '</td><td class="num">—</td><td class="num">' + won(med.base) + '</td><td class="num">—</td>' +
      '<td class="num">' + won(med.credit) + "</td></tr>";
    $("#med-note").innerHTML = "3% 문턱 <b>" + won(med.threshold) + "원</b>은 일반 → 본인 등 → 미숙아 → 난임 순서로 차감합니다. " +
      "‘3% 차감 후’는 문턱을 빼고 남은 금액이고, ‘공제 대상’은 거기에 한도(일반 700만 원)를 적용한 금액입니다.";

    /* 교육비 1인별 */
    if (r.edu.rows.length) {
      $("#edu-body").innerHTML = r.edu.rows.map(function (x) {
        var capTxt = x.cap === null ? "한도 없음" : won(x.cap) + " 원";
        return "<tr><td>" + EDU_LABEL[x.type] + "</td>" +
          '<td class="num">' + won(x.amount) + "</td>" +
          '<td class="num">' + capTxt + "</td>" +
          '<td class="num">' + won(x.base) + "</td>" +
          '<td class="num">' + won(x.credit) + "</td></tr>";
      }).join("") + '<tr class="is-now"><td>합계</td><td class="num">—</td><td class="num">—</td>' +
        '<td class="num">' + won(r.edu.base) + '</td><td class="num">' + won(r.edu.credit) + "</td></tr>";
      $("#edu-note").textContent = "교육비는 지출한 사람 1명마다 한도를 따로 적용하고, 15%를 곱해 행 단위로 원 미만을 버립니다. 초등 1~2학년(9세 미만) 행에는 2026년부터 예능 학원·체육시설 수강료도 넣을 수 있습니다.";
    } else {
      $("#edu-body").innerHTML = '<tr><td colspan="5" class="td-empty">입력한 교육비가 없습니다. ‘+ 교육비 추가’로 유형과 금액을 넣어 보세요.</td></tr>';
      $("#edu-note").textContent = "본인·장애인 특수교육비는 한도가 없고, 취학 전 아동·초등 1~2학년·초·중·고는 1인 300만 원, 대학생은 1인 900만 원입니다.";
    }

    /* 기부금 종류별 */
    var g = r.general;
    var donRows = [
      { k: "고향사랑기부금", amt: r.hometown.amount, base: r.hometown.base, rate: "100/110 · 40% · " + (r.hometown.disaster ? "30%" : "15%"), cr: r.hometown.credit,
        note: r.hometown.over > 0 ? "한도 초과 " + won(r.hometown.over) : "연 2,000만 원 한도 · 이월 불가" },
      { k: "정치자금기부금", amt: r.political.amount, base: r.political.base, rate: "100/110 · 15% · 25%", cr: r.political.credit,
        note: r.political.over > 0 ? "근로소득금액 초과 " + won(r.political.over) : "근로소득금액 한도 · 이월 불가" },
      { k: "특례기부금", amt: r.input.tukrye, base: g.tukUsed, rate: "15% · 초과 30%", cr: pctFloor(g.tukUsed, 15),
        note: g.carryTuk > 0 ? "이월 " + won(g.carryTuk) : "근로소득금액 100% 한도" },
      { k: "일반기부금 — 종교단체 외", amt: r.input.genOther, base: g.otherUsed, rate: "15% · 초과 30%", cr: 0,
        note: g.carryOther > 0 ? "이월 " + won(g.carryOther) : "근로소득금액 30% 한도" },
      { k: "일반기부금 — 종교단체", amt: r.input.genReligious, base: g.relUsed, rate: "15% · 초과 30%", cr: 0,
        note: g.carryRel > 0 ? "이월 " + won(g.carryRel) : "10% + min(20%, 종교 외)" }
    ];
    /* 특례·일반은 합계 1,000만 원 이하 15% / 초과 30%를 합산해 계산하므로 행별 소득세는 합계만 표시 */
    $("#don-body").innerHTML = donRows.map(function (x) {
      var crTxt = (x.k.indexOf("특례") >= 0 || x.k.indexOf("일반기부금") >= 0) ? "—" : won(x.cr);
      return "<tr" + (x.amt > 0 ? "" : ' class="is-off"') + "><td>" + x.k + '<span class="td-sub">' + x.note + "</span></td>" +
        '<td class="num">' + won(x.amt) + "</td>" +
        '<td class="num">' + won(x.base) + "</td>" +
        "<td>" + x.rate + "</td>" +
        '<td class="num">' + crTxt + "</td></tr>";
    }).join("") + '<tr class="is-now"><td>특례·일반 합계</td><td class="num">—</td>' +
      '<td class="num">' + won(g.total) + '</td><td>15% · 초과 30%</td>' +
      '<td class="num">' + won(g.credit) + "</td></tr>";
    $("#don-note").innerHTML = "근로소득금액 <b>" + won(r.earned) + "원</b> 기준 — 특례기부금 한도 " + won(r.earned) +
      "원, 일반기부금 한도 " + won(g.limit) + "원" +
      (r.input.genReligious > 0 ? " (근로소득금액 × 10% + min(20%, 종교 외 기부금))" : " (근로소득금액 × 30%)") +
      ". 특례·일반기부금은 합계 " + won(g.total) + "원에 대해 1,000만 원 이하 15%, 초과분 30%를 적용해 <b>" + won(g.credit) +
      "원</b>입니다." + (carry > 0 ? " 한도 초과 " + won(carry) + "원은 10년간 이월할 수 있습니다." : "");

    /* 보장성보험료 */
    $("#ins-body").innerHTML =
      '<tr><td>일반 보장성보험료<span class="td-sub">생명·상해·화재·전세보증 등</span></td>' +
      '<td class="num">' + won(r.input.insGeneral) + '</td><td class="num">' + won(r.insurance.genBase) +
      '</td><td class="num">12%</td><td class="num">' + won(r.insurance.gen) + "</td></tr>" +
      '<tr><td>장애인전용 보장성보험료<span class="td-sub">장애인을 피보험자·수익자로</span></td>' +
      '<td class="num">' + won(r.input.insDisabled) + '</td><td class="num">' + won(r.insurance.disBase) +
      '</td><td class="num">15%</td><td class="num">' + won(r.insurance.dis) + "</td></tr>" +
      '<tr class="is-now"><td>합계</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>' +
      '<td class="num">' + won(r.insurance.credit) + "</td></tr>";

    /* 총급여별 의료비 3% 문턱 비교표 */
    var levels = [3000, 4000, 5000, 6000, 7000, 8000, 10000];
    var curMan = manNum(r.gross);
    var near = 0, nearD = Infinity;
    levels.forEach(function (lv, i) {
      var d = Math.abs(lv - curMan);
      if (d < nearD) { nearD = d; near = i; }
    });
    var maxSave = pctFloor(MED_GENERAL_CAP, 15) + pctFloor(pctFloor(MED_GENERAL_CAP, 15), 10);
    $("#thr-body").innerHTML = levels.map(function (lv, i) {
      var thr = Math.floor(lv * MAN * 3 / 100);
      return "<tr" + (hasGross && i === near ? ' class="is-now"' : "") + "><td>" + lv.toLocaleString("ko-KR") + "만 원" +
        (hasGross && i === near ? '<span class="cmp-now">내 총급여</span>' : "") + "</td>" +
        '<td class="num">' + won(thr) + "</td>" +
        '<td class="num">' + won(thr + MED_GENERAL_CAP) + "</td>" +
        '<td class="num">' + won(maxSave) + "</td></tr>";
    }).join("");
    $("#thr-note").textContent = "따라서 총급여가 낮을수록 같은 병원비라도 3% 문턱을 넘기 쉽습니다. ‘700만 원 한도까지 의료비’는 일반 부양가족 의료비로 700만 원을 모두 인정받는 데 필요한 연간 의료비 총액(문턱 + 700만 원)입니다.";

    /* 복사용 텍스트 */
    var lines = [];
    lines.push("[2026 연말정산 특별세액공제] 총급여 " + won(manNum(r.gross)) + "만 원 · 근로소득금액 " + won(r.earned) + "원");
    lines.push("- 의료비: 문턱 " + won(r.med.threshold) + "원 · 공제 대상 " + won(r.med.base) + "원 → 소득세 " + won(r.med.credit) + "원");
    lines.push("- 교육비: 공제 대상 " + won(r.edu.base) + "원 → 소득세 " + won(r.edu.credit) + "원");
    lines.push("- 기부금: 고향사랑 " + won(r.hometown.credit) + "원 · 정치 " + won(r.political.credit) + "원 · 특례·일반 " + won(r.general.credit) + "원");
    lines.push("- 보장성보험료: 공제 대상 " + won(r.insurance.genBase + r.insurance.disBase) + "원 → 소득세 " + won(r.insurance.credit) + "원");
    lines.push("- 특별세액공제 합계: 소득세 " + won(r.incomeTotal) + "원 + 지방소득세 " + won(r.local) + "원 = " + won(r.total) + "원");
    lines.push("- 표준세액공제 13만 원 대비: " + (r.standardBetter ? "표준세액공제가 유리할 수 있음(참고)" : "항목별 유리 (+" + won(r.standardDiff) + "원)"));
    lines.push("※ 2026년 귀속(2027년 1~2월 연말정산). 실제 환급액은 결정세액과 다른 소득·세액공제에 따라 달라집니다.");
    lastText = lines.join("\n");

    scheduleShare();
  }

  /* ---------------------------------------------------- 공유 링크 (#z= / #u=) */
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
    var q = MEDL.norm(read());
    return {
      v: 1, g: q.gross, mg: q.medGeneral, ms: q.medSpecial, mp: q.medPremature, mi: q.medInfertility,
      ed: q.edu.map(function (r) { return [r.type, r.amount]; }),
      ho: q.hometown, po: q.political, tu: q.tukrye, go: q.genOther, gr: q.genReligious,
      ig: q.insGeneral, id: q.insDisabled, ds: q.disaster ? 1 : 0
    };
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
    writeInputs({
      gross: p.g, medGeneral: p.mg, medSpecial: p.ms, medPremature: p.mp, medInfertility: p.mi,
      edu: p.ed || [], hometown: p.ho, political: p.po, tukrye: p.tu, genOther: p.go, genReligious: p.gr,
      insGeneral: p.ig, insDisabled: p.id, disaster: p.ds === 1
    });
    syncPreset(presetKeyOf(read()));
    return true;
  }
  function presetKeyOf(q) {
    var n = MEDL.norm(q);
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var p = MEDL.norm(PRESETS[keys[i]]);
      var same = true;
      Object.keys(p).forEach(function (k) {
        if (k === "edu") {
          if (JSON.stringify(p.edu) !== JSON.stringify(n.edu)) same = false;
        } else if (p[k] !== n[k]) same = false;
      });
      if (same) return keys[i];
    }
    return "";
  }

  function scheduleShare() {
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      encodeShare(sharePayload()).then(function (hash) {
        var el = $("#url-share");
        if (!el) return;
        el.dataset.hash = hash;
        el.value = location.origin + location.pathname + hash;
        var lenEl = $("#url-len");
        if (lenEl) lenEl.textContent = String(el.value.length);
        try {
          history.replaceState(null, "", location.pathname + location.search + hash);
          if ($("#share-state")) $("#share-state").textContent = "주소창에 반영됨 — 이 주소를 북마크하거나 공유하세요.";
        } catch (e) { if ($("#share-state")) $("#share-state").textContent = "주소를 바꾸지 못했습니다 — 아래 링크를 복사하세요."; }
        try {
          localStorage.setItem(LS_KEY, JSON.stringify(sharePayload()));
        } catch (e2) { /* 저장 불가 */ }
      });
    }, 120);
  }

  /* ---------------------------------------------------- CSV */
  function csvCell(v) {
    var s = String(v === undefined || v === null ? "" : v);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCSV() {
    var r = MEDL.calc(read());
    var rows = [];
    rows.push(["2026년 귀속 연말정산 의료비·교육비·기부금 세액공제 계산 결과"]);
    rows.push([]);
    rows.push(["[요약]", "금액(원)"]);
    rows.push(["총급여", r.gross]);
    rows.push(["근로소득금액", r.earned]);
    rows.push(["의료비 3% 문턱", r.med.threshold]);
    rows.push(["특별세액공제 합계(소득세)", r.incomeTotal]);
    rows.push(["지방소득세", r.local]);
    rows.push(["총 환급 예상(소득세+지방소득세)", r.total]);
    rows.push([]);
    rows.push(["[공제 항목별]", "공제 대상(원)", "소득세(원)", "지방소득세(원)", "합계(원)"]);
    rows.push(["의료비", r.med.base, r.med.credit, "", ""]);
    rows.push(["교육비", r.edu.base, r.edu.credit, "", ""]);
    rows.push(["기부금 — 고향사랑", r.hometown.base, r.hometown.credit, "", ""]);
    rows.push(["기부금 — 정치자금", r.political.base, r.political.credit, "", ""]);
    rows.push(["기부금 — 특례·일반", r.general.total, r.general.credit, "", ""]);
    rows.push(["보장성보험료", r.insurance.genBase + r.insurance.disBase, r.insurance.credit, "", ""]);
    rows.push(["합계", "", r.incomeTotal, r.local, r.total]);
    rows.push([]);
    rows.push(["[의료비 구분별]", "입력(원)", "3% 차감 후(원)", "공제 대상(원)", "공제율", "소득세(원)"]);
    rows.push(["일반 부양가족", r.med.mg, r.med.aGen, r.med.genBase, "15%", r.med.gen]);
    rows.push(["본인·65세 이상·6세 이하·장애인·중증질환", r.med.ms, r.med.aSpec, r.med.specBase, "15%", r.med.spec]);
    rows.push(["미숙아·선천성이상아", r.med.mp, r.med.aPre, r.med.preBase, "20%", r.med.pre]);
    rows.push(["난임시술비", r.med.mi, r.med.aInf, r.med.infBase, "30%", r.med.inf]);
    rows.push([]);
    rows.push(["[교육비 1인별]", "유형", "지출액(원)", "1인 한도(원)", "공제 대상(원)", "소득세(원)"]);
    r.edu.rows.forEach(function (x) {
      rows.push([EDU_LABEL[x.type], x.cap === null ? "한도 없음" : x.cap, x.amount, x.cap === null ? "" : x.cap, x.base, x.credit]);
    });
    rows.push([]);
    rows.push(["[기부금]", "종류", "기부액(원)", "공제 대상(원)", "소득세(원)", "비고"]);
    rows.push(["", "고향사랑기부금", r.hometown.amount, r.hometown.base, r.hometown.credit, r.hometown.over > 0 ? "한도 초과 " + r.hometown.over : "연 2,000만 원 한도"]);
    rows.push(["", "정치자금기부금", r.political.amount, r.political.base, r.political.credit, r.political.over > 0 ? "한도 초과 " + r.political.over : "근로소득금액 한도"]);
    rows.push(["", "특례기부금", r.input.tukrye, r.general.tukUsed, "", r.general.carryTuk > 0 ? "이월 " + r.general.carryTuk : ""]);
    rows.push(["", "일반기부금 — 종교단체 외", r.input.genOther, r.general.otherUsed, "", r.general.carryOther > 0 ? "이월 " + r.general.carryOther : ""]);
    rows.push(["", "일반기부금 — 종교단체", r.input.genReligious, r.general.relUsed, "", r.general.carryRel > 0 ? "이월 " + r.general.carryRel : ""]);
    rows.push(["", "특례·일반 합계(공제율 15%/30%)", "", r.general.total, r.general.credit, "일반기부금 한도 " + r.general.limit]);
    rows.push([]);
    rows.push(["[보장성보험료]", "납입액(원)", "공제 대상(원)", "공제율", "소득세(원)"]);
    rows.push(["일반 보장성보험료", r.input.insGeneral, r.insurance.genBase, "12%", r.insurance.gen]);
    rows.push(["장애인전용 보장성보험료", r.input.insDisabled, r.insurance.disBase, "15%", r.insurance.dis]);
    rows.push([]);
    rows.push(["※ 2026년 귀속(2027년 1~2월 연말정산) 기준 추정치입니다. 실제 환급액은 결정세액과 다른 공제에 따라 달라질 수 있습니다."]);
    return rows.map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
  }
  function downloadCSV() {
    var csv = "\uFEFF" + buildCSV();
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "2026-연말정산-세액공제-계산.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  /* ---------------------------------------------------- 복사 */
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

  /* ---------------------------------------------------- 이벤트 */
  var LS_KEY = "quicktools.med-edu-donation.v1";

  function bind() {
    ["#gross", "#med-general", "#med-special", "#med-premature", "#med-infertility",
      "#hometown", "#political", "#tukrye", "#gen-other", "#gen-religious",
      "#ins-general", "#ins-disabled"].forEach(function (sel) {
      var el = $(sel);
      el.addEventListener("input", function () { comma(el); clearPreset(); render(); });
    });
    $("#disaster").addEventListener("change", function () { clearPreset(); render(); });

    $$(".chip[data-preset]").forEach(function (chip) {
      chip.addEventListener("click", function () { applyPreset(chip.getAttribute("data-preset")); });
    });
    $$(".chip[data-gross]").forEach(function (c) {
      c.addEventListener("click", function () {
        $("#gross").value = parseInt(c.getAttribute("data-gross"), 10).toLocaleString("ko-KR");
        clearPreset(); render();
      });
    });
    $$(".chip[data-med]").forEach(function (c) {
      c.addEventListener("click", function () {
        var target = c.getAttribute("data-med");
        $(target).value = parseInt(c.getAttribute("data-amt"), 10).toLocaleString("ko-KR");
        clearPreset(); render();
      });
    });
    $$(".chip[data-don]").forEach(function (c) {
      c.addEventListener("click", function () {
        var target = c.getAttribute("data-don");
        $(target).value = parseInt(c.getAttribute("data-amt"), 10).toLocaleString("ko-KR");
        clearPreset(); render();
      });
    });
    $$(".chip[data-ins]").forEach(function (c) {
      c.addEventListener("click", function () {
        var target = c.getAttribute("data-ins");
        $(target).value = parseInt(c.getAttribute("data-amt"), 10).toLocaleString("ko-KR");
        clearPreset(); render();
      });
    });
    $$(".chip[data-edu]").forEach(function (c) {
      c.addEventListener("click", function () {
        addEduRow(c.getAttribute("data-type"), parseInt(c.getAttribute("data-amt"), 10));
        clearPreset(); render();
      });
    });

    $("#edu-add").addEventListener("click", function () {
      addEduRow("elem12", 0);
      clearPreset(); render();
      var rows = $$("#edu-list .edu-row");
      if (rows.length) { var last = rows[rows.length - 1]; $("input", last).focus(); }
    });

    $("#sample").addEventListener("click", function () { applyPreset("p1"); });
    $("#reset").addEventListener("click", function () {
      ["#gross", "#med-general", "#med-special", "#med-premature", "#med-infertility",
        "#hometown", "#political", "#tukrye", "#gen-other", "#gen-religious",
        "#ins-general", "#ins-disabled"].forEach(function (k) { $(k).value = ""; });
      $("#disaster").checked = false;
      setEduRows([]);
      syncPreset("");
      render();
      $("#gross").focus();
    });

    $("#copy-btn").addEventListener("click", function () {
      var n = $("#copy-note");
      copyText(lastText).then(function () {
        n.textContent = "복사했습니다.";
        setTimeout(function () { n.textContent = ""; }, 2000);
      }).catch(function () {
        n.textContent = "복사가 막혔습니다. 브라우저 권한을 확인해 주세요.";
      });
    });
    $("#copy-url").addEventListener("click", function () {
      var el = $("#url-share");
      if (!el.value) { if ($("#share-state")) $("#share-state").textContent = "공유 링크를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요."; return; }
      copyText(el.value).then(function () {
        if ($("#share-state")) $("#share-state").textContent = "공유 링크를 복사했습니다.";
      }).catch(function () {
        if ($("#share-state")) $("#share-state").textContent = "복사가 막혔습니다 — 입력칸의 주소를 직접 선택해 복사하세요.";
      });
    });
    $("#dl-csv").addEventListener("click", function () {
      downloadCSV();
      if ($("#share-state")) $("#share-state").textContent = "CSV 파일로 내려받았습니다.";
    });
  }

  function loadSavedOrDefault() {
    var restored = false;
    try {
      var saved = localStorage.getItem(LS_KEY);
      if (saved) {
        var p = JSON.parse(saved);
        if (applyShare(p)) {
          restored = true;
          if ($("#share-state")) $("#share-state").textContent = "이 기기에 저장해 둔 조건을 불러왔습니다.";
        }
      }
    } catch (e) { restored = false; }
    if (!restored) {
      writeInputs(PRESETS.p1);
      syncPreset("p1");
    }
  }

  function init() {
    bind();
    var hash = location.hash || "";
    if (hash.indexOf("#z=") === 0 || hash.indexOf("#u=") === 0) {
      decodeShare(hash).then(function (p) {
        if (applyShare(p)) {
          if ($("#share-state")) $("#share-state").textContent = "공유 링크에서 조건을 불러왔습니다.";
          if ($("#share-banner")) $("#share-banner").hidden = false;
        } else loadSavedOrDefault();
      }).catch(function () { loadSavedOrDefault(); }).then(function () {
        writeInputs(read());
        render();
      });
    } else {
      loadSavedOrDefault();
      render();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
