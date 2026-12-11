/* 2026년 귀속 맞벌이 부부 연말정산 절세 시뮬레이터
   근거: 소득세법 제47조(근로소득공제)·제50조·제51조(인적공제)·제55조(세율)·
         제59조(근로소득세액공제)·제59조의2(자녀세액공제)·제59조의4(의료비)·
         제126조의2(신용카드 등 소득공제)
   2026년 귀속 개정 — 자녀세액공제 1명 25만·2명 55만·3명 이상 55만+1명당 40만
   100% 브라우저 로컬 처리. 입력값은 어디에도 전송·저장되지 않는다. */
(function () {
  "use strict";

  var MAN = 10000;
  var PENSION_RATE = 0.0475;      /* 국민연금 근로자 부담 (2026년 9.5%의 절반) */
  var PENSION_CAP = 76440000;     /* 기준소득월액 상한 637만 원 × 12개월 */
  var INS_RATE = 0.049674;        /* 건강 3.595% + 장기요양 0.4724% + 고용 0.9% */
  var INS_CREDIT = 0.12;          /* 보험료 세액공제 12% */
  var LOCAL = 0.10;               /* 지방소득세 = 소득세의 10% */

  /* 누진세율: [과세표준 상한, 세율, 누진공제] */
  var BR = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];
  var TYPES = ["c8", "cY", "p60", "p70", "dis"];
  var TYPE_LABEL = {
    c8: "8세 이상 자녀", cY: "8세 미만 자녀", p60: "60~69세 부모님",
    p70: "70세 이상 부모님", dis: "장애인 부양가족"
  };

  function num(v) {
    var t = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return t ? parseInt(t, 10) : 0;
  }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function wonKo(n) {
    n = Math.round(n);
    var abs = Math.abs(n), out = n < 0 ? "−" : "";
    if (abs < 10000) return out + abs.toLocaleString("ko-KR") + "원";
    var man = Math.floor(abs / 10000), rest = abs % 10000;
    if (!rest) return out + man.toLocaleString("ko-KR") + "만 원";
    return out + man.toLocaleString("ko-KR") + "만 " + rest.toLocaleString("ko-KR") + "원";
  }
  function manNum(n) { return Math.round(n / 10000); }
  function pct(v) { return (v * 100).toFixed(v * 100 % 1 ? 1 : 0) + "%"; }

  var DIT = {};

  /* ---------------- 세법 계산 ---------------- */
  DIT.earnedDed = function (g) {
    g = Math.max(0, g);
    var d;
    if (g <= 5000000) d = g * 0.70;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.40;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return Math.min(20000000, Math.floor(d));
  };

  DIT.baseTax = function (taxable) {
    if (taxable <= 0) return 0;
    for (var i = 0; i < BR.length; i++) {
      if (taxable <= BR[i][0]) return Math.floor(taxable * BR[i][1] - BR[i][2]);
    }
    return 0;
  };

  DIT.mrate = function (taxable) {
    if (taxable <= 0) return 0;
    for (var i = 0; i < BR.length; i++) if (taxable <= BR[i][0]) return BR[i][1];
    return 0.45;
  };

  DIT.laborCredit = function (g, calc) {
    var rate = g <= 33000000 ? 0.74 : 0.55;
    var lim;
    if (g <= 33000000) lim = 740000;
    else if (g <= 70000000) lim = Math.max(660000, 740000 - 0.008 * (g - 33000000));
    else if (g <= 120000000) lim = Math.max(500000, 660000 - 0.005 * (g - 70000000));
    else lim = Math.max(200000, 500000 - 0.005 * (g - 120000000));
    return Math.min(Math.floor(calc * rate), Math.floor(lim));
  };

  /* 2026년 귀속 자녀세액공제 — 1명 25만, 2명 55만, 3명 이상 55만 + 1명당 40만 */
  DIT.childCredit = function (n8) {
    if (n8 <= 0) return 0;
    if (n8 === 1) return 250000;
    if (n8 === 2) return 550000;
    return 550000 + 400000 * (n8 - 2);
  };

  /* 카드 기본한도(자녀 수별) + 추가한도 */
  DIT.cardLimit = function (g, kids) {
    var idx = Math.min(Math.max(0, kids), 2);
    var low = g <= 70000000;
    var base = low ? [3000000, 3500000, 4000000][idx] : [2500000, 2750000, 3000000][idx];
    return base + (low ? 3000000 : 2000000);
  };

  /* 문턱(총급여 25%)은 공제율이 낮은 신용카드부터 차감한다 */
  DIT.cardDeduction = function (credit, debit, g, kids) {
    credit = Math.max(0, credit); debit = Math.max(0, debit);
    var thr = Math.floor(g * 0.25);
    var fromC = Math.min(credit, thr);
    var fromD = Math.min(debit, thr - fromC);
    var ded = (credit - fromC) * 0.15 + (debit - fromD) * 0.30;
    return Math.min(Math.floor(ded), DIT.cardLimit(g, kids));
  };

  DIT.taxableOf = function (g, items, credit, debit) {
    var personal = 1500000 * (1 + items.c8 + items.cY + items.p60 + items.p70 + items.dis)
      + 1000000 * items.p70 + 2000000 * items.dis;
    var pension = Math.floor(Math.min(g, PENSION_CAP) * PENSION_RATE);
    return { personal: personal, pension: pension };
  };

  DIT.person = function (g, items, medical, credit, debit) {
    g = Math.max(0, g);
    var earned = DIT.earnedDed(g);
    var income = Math.max(0, g - earned);
    var t = DIT.taxableOf(g, items, credit, debit);
    var kids = items.c8 + items.cY;
    var cardDed = DIT.cardDeduction(credit, debit, g, kids);
    var taxable = Math.max(0, income - t.pension - t.personal - cardDed);
    var calc = DIT.baseTax(taxable);
    var labor = DIT.laborCredit(g, calc);
    var ins = Math.floor(g * INS_RATE * INS_CREDIT);
    var child = DIT.childCredit(items.c8);
    var medc = medical > 0 ? Math.floor(Math.max(0, medical - g * 0.03) * 0.15) : 0;
    var credits = labor + ins + child + medc;
    return {
      gross: g, earned: earned, income: income,
      pension: t.pension, personal: t.personal, cardDed: cardDed,
      taxable: taxable, calc: calc, labor: labor, ins: ins, child: child, med: medc,
      credits: credits, determined: Math.max(0, calc - credits),
      lost: Math.max(0, credits - calc), mrate: DIT.mrate(taxable),
      persons: 1 + items.c8 + items.cY + items.p60 + items.p70 + items.dis
    };
  };

  DIT.norm = function (o) {
    o = o || {};
    var out = {};
    out.hGross = Math.max(0, Math.round(o.hGross || 0));
    out.wGross = Math.max(0, Math.round(o.wGross || 0));
    TYPES.forEach(function (k) { out[k] = Math.max(0, Math.round(o[k] || 0)); });
    out.medical = Math.max(0, Math.round(o.medical || 0));
    out.hCredit = Math.max(0, Math.round(o.hCredit || 0));
    out.hDebit = Math.max(0, Math.round(o.hDebit || 0));
    out.wCredit = Math.max(0, Math.round(o.wCredit || 0));
    out.wDebit = Math.max(0, Math.round(o.wDebit || 0));
    return out;
  };

  DIT.allocTotal = function (input, alloc) {
    var i = DIT.norm(input);
    var hi = {}, wi = {};
    TYPES.forEach(function (k) { hi[k] = alloc[k] || 0; wi[k] = i[k] - (alloc[k] || 0); });
    var med = i.medical;
    var h = DIT.person(i.hGross, hi, alloc.medTo === "h" ? med : 0, i.hCredit, i.hDebit);
    var w = DIT.person(i.wGross, wi, alloc.medTo === "w" ? med : 0, i.wCredit, i.wDebit);
    return {
      total: h.determined + w.determined,
      h: h.determined, w: w.determined,
      hCalc: h.calc, wCalc: w.calc, hCredits: h.credits, wCredits: w.credits,
      hTaxable: h.taxable, wTaxable: w.taxable, hCard: h.cardDed, wCard: w.cardDed,
      hPersonal: h.personal, wPersonal: w.personal, hChild: h.child, wChild: w.child,
      hMed: h.med, wMed: w.med, hLabor: h.labor, wLabor: w.labor,
      credits: h.credits + w.credits, calc: h.calc + w.calc,
      lost: h.lost + w.lost, alloc: { c8: hi.c8, cY: hi.cY, p60: hi.p60, p70: hi.p70, dis: hi.dis, medTo: alloc.medTo },
      hd: h, wd: w
    };
  };

  DIT.scenario = function (input, mode) {
    var i = DIT.norm(input);
    var highFirst = i.hGross >= i.wGross;
    var side = mode === "high" ? (highFirst ? "h" : "w") : (highFirst ? "w" : "h");
    var alloc = { medTo: side };
    TYPES.forEach(function (k) { alloc[k] = side === "h" ? i[k] : 0; });
    var r = DIT.allocTotal(i, alloc);
    r.side = side;
    return r;
  };

  DIT.optimize = function (input) {
    var i = DIT.norm(input);
    var best = null, bestOnH = -1;
    for (var c8 = 0; c8 <= i.c8; c8++)
      for (var cY = 0; cY <= i.cY; cY++)
        for (var p60 = 0; p60 <= i.p60; p60++)
          for (var p70 = 0; p70 <= i.p70; p70++)
            for (var dis = 0; dis <= i.dis; dis++)
              for (var m = 0; m < 2; m++) {
                var medTo = m === 0 ? "h" : "w";
                var r = DIT.allocTotal(i, { c8: c8, cY: cY, p60: p60, p70: p70, dis: dis, medTo: medTo });
                var onH = c8 + cY + p60 + p70 + dis + (medTo === "h" && i.medical > 0 ? 1 : 0);
                if (!best || r.total < best.total || (r.total === best.total && onH > bestOnH)) {
                  best = r; bestOnH = onH;
                }
              }
    return best;
  };

  DIT.gapBase = function (input) {
    var i = DIT.norm(input);
    return Math.max(i.hGross, i.wGross) || 60000000;
  };

  DIT.calc = function (raw) {
    var i = DIT.norm(raw);
    return {
      input: i,
      scenarios: { s1: DIT.scenario(i, "high"), s2: DIT.scenario(i, "low") },
      best: DIT.optimize(i)
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = DIT;
  if (typeof document === "undefined") return;
  window.DIT = DIT;

  /* ======================================================== 화면 */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var MAX = { c8: 4, cy: 3, p60: 2, p70: 2, dis: 2 };
  var lastText = "";

  function comma(el) {
    var raw = String(el.value).replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
    var out = raw ? parseInt(raw, 10).toLocaleString("ko-KR") : "";
    if (out !== el.value) el.value = out;
  }
  function cnt(id) {
    var v = num($("#" + id).value);
    return Math.min(MAX[id], Math.max(0, v));
  }
  function setCnt(id, v) {
    $("#" + id).value = String(Math.min(MAX[id], Math.max(0, v)));
    syncSteps();
  }
  function syncSteps() {
    $$(".step").forEach(function (st) {
      var id = st.querySelector(".step__val").id;
      var v = cnt(id);
      st.querySelectorAll(".step__btn").forEach(function (b) {
        var d = parseInt(b.getAttribute("data-d"), 10);
        b.disabled = (d < 0 && v <= 0) || (d > 0 && v >= MAX[id]);
      });
    });
  }

  function read() {
    return {
      hGross: num($("#hgross").value) * MAN,
      wGross: num($("#wgross").value) * MAN,
      c8: cnt("c8"), cY: cnt("cy"), p60: cnt("p60"), p70: cnt("p70"), dis: cnt("dis"),
      medical: num($("#medical").value),
      hCredit: num($("#hcredit").value), hDebit: num($("#hdebit").value),
      wCredit: num($("#wcredit").value), wDebit: num($("#wdebit").value)
    };
  }

  function row(k, s, v, cls) {
    return '<div class="kv__row' + (cls ? " " + cls : "") + '"><span class="kv__k">' + k +
      (s ? "<small>" + s + "</small>" : "") + '</span><span class="kv__v' +
      (cls === "kv__row--minus" ? " is-minus" : "") + '">' + v + "</span></div>";
  }

  function allocParts(a, inp) {
    var h = [], w = [], total = 0;
    TYPES.forEach(function (k) {
      var t = inp[k] || 0;
      if (!t) return;
      total += t;
      if (a[k] === t) h.push(TYPE_LABEL[k] + " " + t + "명");
      else if (!a[k]) w.push(TYPE_LABEL[k] + " " + t + "명");
      else { h.push(TYPE_LABEL[k] + " " + a[k] + "명"); w.push(TYPE_LABEL[k] + " " + (t - a[k]) + "명"); }
    });
    return { h: h, w: w, total: total };
  }

  /* 판정 문장용 */
  function allocSentence(a, inp) {
    var p = allocParts(a, inp);
    if (!p.total) return "부양가족이 없어 본인 기본공제만 적용됩니다.";
    if (!p.w.length) return "부양가족 " + p.total + "명은 모두 남편에게 올렸습니다.";
    if (!p.h.length) return "부양가족 " + p.total + "명은 모두 아내에게 올렸습니다.";
    return "남편에게 " + p.h.join(", ") + ", 아내에게 " + p.w.join(", ") + "를 올렸습니다.";
  }

  /* 복사문용 짧은 표기 */
  function allocShort(a, inp) {
    var p = allocParts(a, inp), out = [];
    if (p.h.length) out.push("남편 " + p.h.join("·"));
    if (p.w.length) out.push("아내 " + p.w.join("·"));
    return out.length ? out.join(" / ") : "부양가족 없음";
  }

  /* ---------------------------------------------------- 렌더 */
  function render() {
    var inp = read();
    var res = DIT.calc(inp);
    var s1 = res.scenarios.s1, s2 = res.scenarios.s2, best = res.best;
    var total = best.total;

    /* 큰 숫자 */
    $("#rbig").innerHTML = won(total) + "<small>원</small>";
    var denom = inp.hGross + inp.wGross;
    var eff = denom > 0 ? total / denom : 0;
    $("#rsub").innerHTML = "남편 <b>" + won(best.h) + "원</b> · 아내 <b>" + won(best.w) +
      "원</b> · 부부 총급여 대비 <b>" + pct(eff) + "</b>";

    /* 경고 */
    var msgs = [];
    if (!inp.hGross && !inp.wGross) msgs.push("두 사람 총급여를 넣으면 계산이 시작됩니다.");
    var lowGross = [inp.hGross, inp.wGross].filter(function (g) { return g > 0; });
    if (lowGross.length === 2 && Math.min(inp.hGross, inp.wGross) <= 5000000) {
      msgs.push("배우자 총급여가 500만 원 이하면 부양가족으로 올려 기본공제 150만 원을 받는 쪽이 유리할 수 있습니다. 이 계산기는 두 사람을 각자 근로소득자로 보고 계산합니다.");
    }
    if (best.lost > 0) {
      msgs.push("세액공제 " + won(best.lost) + "원이 산출세액을 넘어 버려집니다. 공제를 다른 사람에게 옮기면 살릴 수 있습니다.");
    }
    var cardZero = [];
    if (inp.hCredit + inp.hDebit > 0 && best.hd.cardDed === 0) cardZero.push("남편");
    if (inp.wCredit + inp.wDebit > 0 && best.wd.cardDed === 0) cardZero.push("아내");
    if (cardZero.length) {
      msgs.push(cardZero.join("·") + " 카드 사용액이 총급여의 25% 문턱을 넘지 못해 카드 소득공제가 0원입니다. 12월 액션 플랜을 확인하세요.");
    }
    var w = $("#rwarn");
    if (msgs.length) {
      w.style.display = "";
      w.innerHTML = "<span><b>확인하세요.</b> " + msgs.join(" ") + "</span>";
    } else {
      w.style.display = "none"; w.innerHTML = "";
    }

    /* 요약 kv */
    var kv = "";
    kv += row("시나리오 1 · 소득 높은 쪽에 전부", "부양가족·의료비 모두", won(s1.total) + " 원");
    kv += row("시나리오 2 · 소득 낮은 쪽에 전부", "부양가족·의료비 모두", won(s2.total) + " 원");
    kv += row("최적 배분", "아래 표의 조합", won(best.total) + " 원", "kv__row--sum");
    kv += row("시나리오 1보다 덜 냄", "고소득자 몰아주기 대비", "+" + won(s1.total - best.total) + " 원", "kv__row--minus");
    kv += row("시나리오 2보다 덜 냄", "저소득자 몰아주기 대비", "+" + won(s2.total - best.total) + " 원", "kv__row--minus");
    kv += row("버려지는 세액공제", "산출세액을 넘는 공제", won(best.lost) + " 원");
    kv += row("부부 합산 실효세율", "결정세액 ÷ 부부 총급여", pct(eff));
    $("#rkv").innerHTML = kv;

    /* 세 가지 배분 */
    var rows = [
      { k: "시나리오 1", d: "소득 높은 쪽에 전부", r: s1 },
      { k: "시나리오 2", d: "소득 낮은 쪽에 전부", r: s2 },
      { k: "최적 배분", d: "추천", r: best, best: true }
    ];
    var body = "";
    rows.forEach(function (x) {
      var diff = x.r.total - best.total;
      var sub = x.best ? "가장 적음" : (diff > 0 ? "최적보다 " + won(diff) + "원 더" : "최적과 같음");
      body += '<tr class="' + (x.best ? "is-best" : "") + '">' +
        "<td><b>" + x.k + '</b><span class="td-sub">' + sub + "</span></td>" +
        '<td class="num">' + won(x.r.h) + '</td>' +
        '<td class="num">' + won(x.r.w) + '</td>' +
        '<td class="num">' + won(x.r.total) + "</td></tr>";
    });
    $("#cmp-body").innerHTML = body;

    /* 판정 */
    var d1 = s1.total - best.total, d2 = s2.total - best.total;
    var vEl = $("#verdict"), vn = $("#verdict-n");
    if (!inp.hGross && !inp.wGross) {
      vEl.innerHTML = "총급여를 넣으면 세 가지 배분을 <b>비교</b>합니다.";
      vn.textContent = "두 사람 총급여가 모두 0원이라 비교할 세금이 없습니다.";
    } else if (d1 === 0 && d2 === 0) {
      vEl.innerHTML = "세 가지 배분의 부부 합산 결정세액이 모두 <b>" + won(total) + "원</b>으로 같습니다.";
      vn.textContent = "두 사람의 한계세율과 남은 세금이 비슷해, 부양가족을 어디에 올려도 결과가 같습니다. 이럴 때는 신고서를 쓰기 쉬운 쪽으로 정하면 됩니다.";
    } else {
      vEl.innerHTML = "최적 배분은 <b>" + won(total) + "원</b>. 시나리오 1보다 <b>" + won(d1) +
        "원</b>, 시나리오 2보다 <b>" + won(d2) + "원</b> 적습니다.";
      var parts = [];
      parts.push(allocSentence(best.alloc, inp));
      if (inp.medical > 0) {
        parts.push("의료비 " + wonKo(inp.medical) + "은 " + (best.alloc.medTo === "h" ? "남편" : "아내") + "에게 붙였습니다.");
      }
      var side2 = s2.side === "h" ? "남편" : "아내";
      if (s2.lost > 0) {
        parts.push(side2 + "에게 모두 몰아주는 배분에서는 " + side2 + " 결정세액이 0원이 되면서 세액공제 " + won(s2.lost) + "원이 버려집니다.");
      }
      vn.textContent = parts.join(" ");
    }

    /* 버려지는 공제 안내 */
    var ln = $("#lost-note");
    var lostMax = Math.max(s1.lost, s2.lost, best.lost);
    if (lostMax > 0) {
      ln.hidden = false;
      ln.innerHTML = "<b>버려지는 세액공제</b> — 결정세액은 0원 아래로 내려가지 않습니다. 산출세액보다 세액공제가 크면 초과분이 사라지는데, 이 가구에서는 가장 큰 경우 <b>" +
        wonKo(lostMax) + "</b>이 그렇게 사라집니다. 부양가족을 반대쪽으로 옮겨 그 사람의 남은 세금을 줄이는 것이 이 계산기가 찾는 답입니다.";
    } else {
      ln.hidden = true; ln.innerHTML = "";
    }

    /* 배분 상세 */
    var ab = "";
    TYPES.forEach(function (k) {
      if (!inp[k]) return;
      var per = k === "p70" ? "250만 원" : k === "dis" ? "350만 원" : k === "c8" ? "150만 원 (+자녀세액공제)" : "150만 원";
      ab += "<tr><td>" + TYPE_LABEL[k] + " " + inp[k] + '명<span class="td-sub">' + per + "</span></td>" +
        '<td class="num">' + best.alloc[k] + '명</td><td class="num">' + (inp[k] - best.alloc[k]) + '명</td>' +
        '<td class="num">' + per + "</td></tr>";
    });
    if (inp.medical > 0) {
      ab += "<tr><td>가족 의료비 " + inp.medical.toLocaleString("ko-KR") + '원<span class="td-sub">총급여 3% 초과분 15%</span></td>' +
        '<td class="num">' + (best.alloc.medTo === "h" ? won(inp.medical) + "원" : "—") + "</td>" +
        '<td class="num">' + (best.alloc.medTo === "w" ? won(inp.medical) + "원" : "—") + "</td>" +
        '<td class="num">' + won(best.hMed + best.wMed) + "원</td></tr>";
    }
    if (!ab) ab = '<tr><td colspan="4" class="td-empty">부양가족이 없습니다. 본인 기본공제만 적용됩니다.</td></tr>';
    $("#alloc-body").innerHTML = ab;

    /* 이유 */
    renderReasons(inp, res);

    /* 계산서 */
    renderLedger("h", best.hd, inp);
    renderLedger("w", best.wd, inp);

    /* 액션 플랜 */
    renderPlan(inp, res);

    /* 격차 표 */
    renderGap(inp);

    /* 복사문 */
    var lines = [];
    lines.push("[2026 맞벌이 절세] 남편 " + manNum(inp.hGross) + "만 · 아내 " + manNum(inp.wGross) + "만 · 자녀 " + (inp.c8 + inp.cY) + "명 · 부모님 " + (inp.p60 + inp.p70) + "명 · 의료비 " + manNum(inp.medical) + "만");
    lines.push("- 시나리오 1 (소득 높은 쪽 몰아주기): " + won(s1.total) + "원");
    lines.push("- 시나리오 2 (소득 낮은 쪽 몰아주기): " + won(s2.total) + "원");
    lines.push("- 최적 배분: " + won(best.total) + "원 (남편 " + won(best.h) + " + 아내 " + won(best.w) + ")");
    lines.push("- 절세: 시나리오 1 대비 " + won(d1) + "원 · 시나리오 2 대비 " + won(d2) + "원");
    lines.push("- 배분: " + allocShort(best.alloc, inp) + " / 의료비 " + (best.alloc.medTo === "h" ? "남편" : "아내"));
    lines.push("- 버려지는 세액공제: " + won(best.lost) + "원");
    lastText = lines.join("\n");
    syncSteps();
  }

  function renderReasons(inp, res) {
    if (!inp.hGross && !inp.wGross) {
      $("#reasons").innerHTML = "<li>두 사람 총급여를 넣으면 어느 쪽에 무엇을 올리는 게 유리한지, 계산에서 나온 이유가 여기에 나옵니다.</li>";
      return;
    }
    var best = res.best, s1 = res.scenarios.s1, s2 = res.scenarios.s2;
    var hd = best.hd, wd = best.wd, out = [];

    /* 1) 한계세율 */
    if (hd.mrate !== wd.mrate) {
      var hi = hd.mrate > wd.mrate ? hd : wd, lo = hd.mrate > wd.mrate ? wd : hd;
      var hiName = hd.mrate > wd.mrate ? "남편" : "아내", loName = hd.mrate > wd.mrate ? "아내" : "남편";
      out.push("<b>세율 차이</b> — " + hiName + " 과세표준 " + won(hi.taxable) + "원은 " + pct(hi.mrate) +
        " 구간, " + loName + " " + won(lo.taxable) + "원은 " + pct(lo.mrate) + " 구간입니다. 부양가족 1명(150만 원)을 " +
        hiName + "가 받으면 " + wonKo(1500000 * hi.mrate) + ", " + loName + "가 받으면 " + wonKo(1500000 * lo.mrate) +
        "이 줄어 " + wonKo(1500000 * (hi.mrate - lo.mrate)) + " 차이가 납니다.");
    } else {
      out.push("<b>같은 세율</b> — 두 사람 모두 " + pct(hd.mrate) + " 구간입니다. 부양가족을 어느 쪽에 올려도 기본공제 1명당 " +
        wonKo(1500000 * hd.mrate) + "으로 효과가 같습니다.");
    }

    /* 2) 자녀세액공제 */
    if (inp.c8 >= 2) {
      var hc = best.alloc.c8, wc = inp.c8 - hc;
      var whole = DIT.childCredit(inp.c8);
      var split = DIT.childCredit(hc) + DIT.childCredit(wc);
      if (hc === inp.c8 || wc === inp.c8) {
        var altA = Math.floor(inp.c8 / 2), altB = inp.c8 - altA;
        var altCredit = DIT.childCredit(altA) + DIT.childCredit(altB);
        out.push("<b>자녀세액공제</b> — 8세 이상 자녀 " + inp.c8 + "명을 한 사람에게 모으면 " + won(whole) +
          "원입니다. " + altA + "명과 " + altB + "명으로 나누면 " + won(altCredit) + "원이 되어 " +
          wonKo(whole - altCredit) + " 줄어듭니다. 자녀는 한 사람에게 모으는 쪽이 유리합니다.");
      } else {
        out.push("<b>자녀세액공제</b> — 자녀를 " + hc + "명과 " + wc + "명으로 나눠 받았습니다. 자녀세액공제는 " +
          won(whole) + "원에서 " + won(split) + "원으로 " + wonKo(whole - split) + " 줄지만, 기본공제와 카드 한도를 나눠 쓰는 이득이 그보다 큽니다.");
      }
    }

    /* 3) 의료비 */
    if (inp.medical > 0) {
      var hThr = inp.hGross * 0.03, wThr = inp.wGross * 0.03;
      var hC = Math.floor(Math.max(0, inp.medical - hThr) * 0.15);
      var wC = Math.floor(Math.max(0, inp.medical - wThr) * 0.15);
      if (hC === 0 && wC === 0) {
        out.push("<b>의료비</b> — " + wonKo(inp.medical) + "은 남편 문턱 " + wonKo(hThr) + ", 아내 문턱 " + wonKo(wThr) +
          "을 모두 넘지 못해 어느 쪽에 올려도 0원입니다.");
      } else {
        out.push("<b>의료비</b> — 같은 " + wonKo(inp.medical) + "이라도 남편이 받으면 " + wonKo(hC) + ", 아내가 받으면 " +
          wonKo(wC) + "으로 " + wonKo(Math.abs(hC - wC)) + " 차이입니다. 문턱이 총급여의 3%라서 남편 " + wonKo(hThr) +
          ", 아내 " + wonKo(wThr) + "이고, 총급여가 낮은 쪽이 유리합니다. 그래서 " + (best.alloc.medTo === "h" ? "남편" : "아내") + "에게 붙였습니다.");
      }
    }

    /* 4) 결정세액 0원 */
    [["남편", hd], ["아내", wd]].forEach(function (p) {
      if (p[1].gross > 0 && p[1].determined === 0) {
        out.push("<b>" + p[0] + " 결정세액 0원</b> — 산출세액 " + won(p[1].calc) + "원에 세액공제 " + won(p[1].credits) +
          "원이 붙어 결정세액이 0원입니다" + (p[1].lost > 0 ? "(" + won(p[1].lost) + "원은 버려짐)" : "") +
          ". 여기에 더 몰아줘도 돌려받을 세금이 없어, 남은 공제는 반대쪽으로 옮기는 것이 맞습니다.");
      }
    });

    /* 5) 카드 한도 */
    var hLim = DIT.cardLimit(inp.hGross, best.alloc.c8 + best.alloc.cY);
    var wLim = DIT.cardLimit(inp.wGross, (inp.c8 - best.alloc.c8) + (inp.cY - best.alloc.cY));
    if ((inp.hGross && best.hd.cardDed >= hLim) || (inp.wGross && best.wd.cardDed >= wLim)) {
      out.push("<b>카드 한도</b> — 카드 소득공제가 한도(" + won(best.alloc.c8 + best.alloc.cY) + "명 기준 " + won(hLim) +
        "원)에 걸려 있습니다. 자녀를 나눠 받으면 양쪽 기본한도가 각각 올라가지만, 이 가구에서는 자녀세액공제 손실이 더 큽니다.");
    }

    /* 6) 시나리오 2 손해 */
    if (s2.total > best.total + 0) {
      var lossDiff = s2.total - best.total;
      out.push("<b>반대로 몰면</b> — 소득이 낮은 쪽에 모두 올리면 " + wonKo(lossDiff) + "을 더 냅니다" +
        (s2.lost > 0 ? ". 그 사람의 세액공제 " + wonKo(s2.lost) + "이 산출세액을 넘어 사라지기 때문입니다." : "."));
    }
    if (s1.total === best.total && s2.total === best.total) {
      out.push("<b>결론</b> — 이 가구는 어디에 올려도 같습니다. 신고서에 적기 쉬운 쪽으로 정하세요.");
    }

    $("#reasons").innerHTML = out.map(function (t) { return "<li>" + t + "</li>"; }).join("");
  }

  function renderLedger(side, d, inp) {
    var g = side === "h" ? inp.hGross : inp.wGross;
    var html = "";
    function r(k, v, cls) {
      html += '<tr class="' + (cls || "") + '"><td>' + k + "</td><td>" + v + "</td></tr>";
    }
    if (!g) {
      $("#detail-" + side).innerHTML = '<tr><td>총급여가 없습니다.</td><td></td></tr>';
      $("#" + side + "d-rate").textContent = "—";
      return;
    }
    r("총급여", won(d.gross) + " 원");
    r("− 근로소득공제", won(d.earned) + " 원", "sub");
    r("근로소득금액", won(d.income) + " 원");
    r("− 국민연금 보험료", won(d.pension) + " 원", "sub");
    r("− 인적공제 (" + (d.persons - 1) + "명)", won(d.personal) + " 원", "sub");
    r("− 신용카드 등 소득공제", won(d.cardDed) + " 원", "sub");
    r("과세표준", won(d.taxable) + " 원", "sum");
    r("산출세액 (" + pct(d.mrate) + ")", won(d.calc) + " 원", "sum");
    r("− 근로소득세액공제", won(d.labor) + " 원", "sub");
    r("− 보험료 세액공제", won(d.ins) + " 원", "sub");
    if (d.child) r("− 자녀세액공제", won(d.child) + " 원", "sub");
    if (d.med) r("− 의료비 세액공제", won(d.med) + " 원", "sub");
    r("결정세액", won(d.determined) + " 원", "sum");
    if (d.lost) r("버려진 세액공제", won(d.lost) + " 원", "sub");
    $("#detail-" + side).innerHTML = html;
    $("#" + side + "d-rate").textContent = pct(d.mrate) + " 구간 · 부양가족 " + (d.persons - 1) + "명";
  }

  function cardAdvice(who, gross, credit, debit, d, kids) {
    if (!gross) return who + "는 총급여가 없어 카드 소득공제가 없습니다.";
    var thr = Math.floor(gross * 0.25);
    var used = credit + debit;
    if (used === 0) {
      return who + "는 카드 사용액이 0원입니다. 총급여 " + won(gross) + "원의 25%인 " + won(thr) +
        "원을 넘겨야 공제가 시작됩니다.";
    }
    if (used <= thr) {
      return who + "는 카드 " + won(used) + "원으로 문턱 " + won(thr) + "원에 " + won(thr - used) +
        "원 모자랍니다. 지금은 카드 소득공제가 0원이고, 12월에 " + won(thr - used) +
        "원을 더 써도 그 전액이 공제되는 것이 아니라 넘긴 부분부터 15%(체크·현금 30%)가 붙습니다.";
    }
    var lim = DIT.cardLimit(gross, kids);
    var txt = who + "는 문턱 " + won(thr) + "원을 넘겨 " + won(used - thr) + "원이 공제 대상이고, 소득공제는 " +
      won(d.cardDed) + "원입니다(자녀 " + kids + "명 기준 한도 " + won(lim) + "원).";
    var remain = lim - d.cardDed;
    if (remain > 0) {
      txt += " 한도까지 " + won(remain) + "원 남았습니다. 12월에 신용카드로 100만 원을 더 쓰면 소득공제 15만 원, 세금은 " +
        won(150000 * d.mrate) + "원 더 줄어듭니다.";
    } else {
      txt += " 한도를 이미 채웠으니 더 써도 공제가 늘지 않습니다. 남은 결제는 한도가 남은 쪽 카드로 옮기세요.";
    }
    return txt;
  }

  function renderPlan(inp, res) {
    if (!inp.hGross && !inp.wGross) {
      $("#plan").innerHTML = "<li><span class=\"no\">01</span><div><b>총급여를 넣어 주세요</b><p>부부 총급여와 부양가족, 의료비, 카드 사용액을 넣으면 12월에 카드를 누구 이름으로 써야 하는지, 병원비를 누구 카드로 결제해야 하는지 계산해서 알려 드립니다.</p></div></li>";
      return;
    }
    var best = res.best;
    var plan = [];
    var hKids = best.alloc.c8 + best.alloc.cY;
    var wKids = (inp.c8 - best.alloc.c8) + (inp.cY - best.alloc.cY);

    plan.push({ t: "남편 카드 — " + (best.hd.cardDed > 0 ? "문턱 통과" : "문턱 확인"),
      p: cardAdvice("남편", inp.hGross, inp.hCredit, inp.hDebit, best.hd, hKids) });
    plan.push({ t: "아내 카드 — " + (best.wd.cardDed > 0 ? "문턱 통과" : "문턱 확인"),
      p: cardAdvice("아내", inp.wGross, inp.wCredit, inp.wDebit, best.wd, wKids) });

    if (inp.medical > 0) {
      var hC = Math.floor(Math.max(0, inp.medical - inp.hGross * 0.03) * 0.15);
      var wC = Math.floor(Math.max(0, inp.medical - inp.wGross * 0.03) * 0.15);
      var who = best.alloc.medTo === "h" ? "남편" : "아내";
      var txt;
      if (hC === 0 && wC === 0) {
        txt = "의료비 " + won(inp.medical) + "원은 두 사람 문턱(" + won(inp.hGross * 0.03) + " / " +
          won(inp.wGross * 0.03) + "원)을 모두 넘지 못합니다. 12월에 병원비가 더 나온다면 문턱이 낮은 쪽 카드로 결제해 문턱을 넘기세요. 넘긴 순간부터 그 금액의 15%가 세금에서 빠집니다.";
      } else {
        txt = "의료비 " + won(inp.medical) + "원은 " + who + "에게 붙였습니다. 남편이 받으면 " + won(hC) +
          "원, 아내가 받으면 " + won(wC) + "원입니다. 12월 병원비도 " + who +
          " 명의 카드나 계좌로 결제해야 그 사람 몫으로 남습니다.";
      }
      plan.push({ t: "12월 병원비 — " + who + " 명의로", p: txt });
    }

    var who2 = [];
    TYPES.forEach(function (k) {
      if (best.alloc[k] > 0) who2.push(TYPE_LABEL[k] + " " + best.alloc[k] + "명은 남편");
      if (inp[k] - best.alloc[k] > 0) who2.push(TYPE_LABEL[k] + " " + (inp[k] - best.alloc[k]) + "명은 아내");
    });
    if (who2.length) {
      plan.push({ t: "부양가족 신고 — 한 사람만",
        p: who2.join(", ") + "에게 올립니다. 자녀 기본공제와 자녀세액공제·교육비 공제는 자녀를 공제받는 사람이 함께 받고, 배우자나 형제자매가 같은 사람을 신고하면 중복공제로 추징됩니다." });
    }

    var parentCnt = inp.p60 + inp.p70;
    if (parentCnt > 0) {
      plan.push({ t: "부모님 " + parentCnt + "명 — 형제와 중복 확인",
        p: "부모님은 60세 이상·소득 100만 원 이하일 때 기본공제 대상이고, 같은 부모님을 형제자매가 함께 올릴 수 없습니다. 이미 다른 형제가 신고했다면 이쪽에서 빼야 합니다. 과다공제가 나오면 추징에 과소신고가산세 10%(부정행위 40%)와 납부지연가산세(1일 0.022%)가 붙습니다." });
    }

    var rates = [];
    [["남편", inp.hGross], ["아내", inp.wGross]].forEach(function (p) {
      if (!p[1]) return;
      var rate = p[1] <= 55000000 ? 0.165 : 0.132;
      rates.push(p[0] + " " + pct(rate) + "로 " + won(9000000 * rate) + "원");
    });
    if (rates.length) {
      plan.push({ t: "연금계좌 — 12월 31일까지",
        p: "연금저축 600만 원과 IRP 300만 원, 합쳐 900만 원까지 세액공제됩니다. " + rates.join(", ") +
          "이 한도입니다. 아직 넣지 않았다면 남은 12월에 넣는 것만으로 세금이 줄어듭니다. 이 계산 결과에는 반영하지 않았습니다." });
    }

    $("#plan").innerHTML = plan.map(function (x, i) {
      return '<li><span class="no">' + (i + 1 < 10 ? "0" : "") + (i + 1) + "</span><div><b>" + x.t + "</b><p>" + x.p + "</p></div></li>";
    }).join("");
  }

  function renderGap(inp) {
    var base = DIT.gapBase(inp);
    var rows = [
      { g2: base, label: "동일 소득" },
      { g2: Math.round(base / 1.5 / MAN) * MAN, label: "1.5배 차이" },
      { g2: Math.round(base / 2 / MAN) * MAN, label: "2배 차이" }
    ];
    var body = "";
    rows.forEach(function (r) {
      var o = Object.assign({}, inp, { wGross: r.g2 });
      var s1 = DIT.scenario(o, "high"), s2 = DIT.scenario(o, "low"), op = DIT.optimize(o);
      var save = Math.max(s1.total, s2.total) - op.total;
      body += "<tr><td>" + manNum(base).toLocaleString("ko-KR") + " · " + manNum(r.g2).toLocaleString("ko-KR") + '만<span class="td-sub">' + r.label + "</span></td>" +
        '<td class="num">' + manNum(s1.total) + "만</td>" +
        '<td class="num">' + manNum(s2.total) + "만</td>" +
        '<td class="num">' + manNum(op.total) + "만</td>" +
        '<td class="num">' + manNum(save) + "만</td></tr>";
    });
    $("#gap-body").innerHTML = body;
    $("#gap-note").innerHTML = "단위는 만 원입니다. 남편 총급여 " + manNum(base).toLocaleString("ko-KR") + "만 원을 기준으로 아내 총급여만 바꿨습니다. 부양가족·의료비·카드 사용액은 위 입력값 그대로입니다.";
  }

  /* ---------------------------------------------------- 이벤트 */
  ["#hgross", "#wgross", "#medical", "#hcredit", "#hdebit", "#wcredit", "#wdebit"].forEach(function (sel) {
    $(sel).addEventListener("input", function () { comma(this); render(); });
  });
  $$(".step__btn").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.getAttribute("data-step");
      setCnt(id, cnt(id) + parseInt(b.getAttribute("data-d"), 10));
      render();
    });
  });
  $$(".step__val").forEach(function (el) {
    el.addEventListener("input", function () {
      var raw = String(el.value).replace(/[^0-9]/g, "").slice(0, 2);
      if (raw !== el.value) el.value = raw;
      render();
    });
    el.addEventListener("blur", function () { setCnt(el.id, cnt(el.id)); render(); });
  });
  $$(".chip[data-h]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#hgross").value = parseInt(c.getAttribute("data-h"), 10).toLocaleString("ko-KR");
      $("#wgross").value = parseInt(c.getAttribute("data-w"), 10).toLocaleString("ko-KR");
      render();
    });
  });
  $$(".chip[data-med]").forEach(function (c) {
    c.addEventListener("click", function () {
      $("#medical").value = parseInt(c.getAttribute("data-med"), 10).toLocaleString("ko-KR");
      render();
    });
  });

  var SAMPLE = {
    hgross: "7,000", wgross: "4,000", c8: "2", cy: "1", p60: "0", p70: "2", dis: "0",
    medical: "5,000,000", hcredit: "25,000,000", hdebit: "6,000,000",
    wcredit: "9,000,000", wdebit: "5,000,000"
  };
  $("#sample").addEventListener("click", function () {
    Object.keys(SAMPLE).forEach(function (k) { $("#" + k).value = SAMPLE[k]; });
    render();
  });
  $("#reset").addEventListener("click", function () {
    ["hgross", "wgross", "medical", "hcredit", "hdebit", "wcredit", "wdebit"].forEach(function (k) { $("#" + k).value = ""; });
    ["c8", "cy", "p60", "p70", "dis"].forEach(function (k) { $("#" + k).value = "0"; });
    render();
    $("#hgross").focus();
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

  syncSteps();
  render();
})();
