/* 평수 · 퍼센트 · 날짜 계산 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var PY = 3.305785;
  var DAY = 86400000;

  function num(v) { return parseFloat(String(v).replace(/[^0-9.-]/g, "")) || 0; }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function dec(n, d) { return n.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function commaField(el, allowDot) {
    el.addEventListener("input", function () {
      var raw = this.value.replace(allowDot ? /[^0-9.]/g : /[^0-9]/g, "");
      var parts = raw.split(".");
      var head = parts[0] ? parseInt(parts[0], 10).toLocaleString("ko-KR") : "";
      var out = head + (parts.length > 1 ? "." + parts.slice(1).join("") : "");
      if (out !== this.value) this.value = out;
    });
  }
  commaField(document.getElementById("ar-val"), true);

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  /* ---------------------------------------------------------------- 평수 */
  function calcArea() {
    var v = num($("#ar-val").value);
    var unit = $("#ar-unit").value;
    if (v <= 0) {
      $("#ar-out").innerHTML = "—<small></small>";
      $("#ar-sub").textContent = "면적을 입력하세요.";
      return;
    }
    var sqm, py;
    if (unit === "sqm") { sqm = v; py = v / PY; }
    else { py = v; sqm = v * PY; }
    var toP = unit === "sqm";
    $("#ar-out-k").textContent = toP ? "평" : "제곱미터";
    $("#ar-out").innerHTML = (toP ? dec(py, 2) : dec(sqm, 2)) + "<small>" + (toP ? "평" : "㎡") + "</small>";
    $("#ar-sub").innerHTML = toP
      ? dec(sqm, 2) + "㎡ ÷ 3.305785 = <b>" + dec(py, 2) + "평</b>"
      : dec(py, 2) + "평 × 3.305785 = <b>" + dec(sqm, 2) + "㎡</b>";
    $("#ar-val").setAttribute("data-last", String(v));
  }
  $("#ar-val").addEventListener("input", calcArea);
  $("#ar-unit").addEventListener("change", calcArea);
  $("#ar-quick").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    var txt = b.textContent;
    $("#ar-val").value = b.getAttribute("data-v");
    $("#ar-unit").value = /평/.test(txt) ? "pyeong" : "sqm";
    calcArea();
  });
  (function areaTable() {
    var rows = [
      ["59㎡", dec(59 / PY, 1) + "평", "10평", dec(10 * PY, 1) + "㎡"],
      ["74㎡", dec(74 / PY, 1) + "평", "20평", dec(20 * PY, 1) + "㎡"],
      ["84㎡", dec(84 / PY, 1) + "평", "30평", dec(30 * PY, 1) + "㎡"],
      ["101㎡", dec(101 / PY, 1) + "평", "40평", dec(40 * PY, 1) + "㎡"]
    ];
    $("#ar-table").querySelector("tbody").innerHTML = rows.map(function (r) {
      return "<tr><td>" + r[0] + '</td><td class="num">' + r[1] + "</td><td>" + r[2] + '</td><td class="num">' + r[3] + "</td></tr>";
    }).join("");
  })();

  /* -------------------------------------------------------------- 퍼센트 */
  var pmode = "change";
  var PMETA = {
    change: { a: "이전 값", b: "이후 값", k: "증감률", note: "이전 값에서 이후 값으로 얼마나 변했는지(증감률)를 계산합니다." },
    discount: { a: "정가", b: "할인율 (%)", k: "판매가", note: "정가와 할인율을 넣으면 판매가와 할인액을 계산합니다." },
    share: { a: "전체", b: "부분", k: "비율", note: "전체 중 부분이 몇 %인지 계산합니다." }
  };
  function applyPctLabels() {
    var m = PMETA[pmode];
    $("#p-a-label").textContent = m.a;
    $("#p-b-label").textContent = m.b;
    $("#p-note").textContent = m.note;
    $("#p-out-k").textContent = m.k;
  }
  function calcPct() {
    var a = num($("#p-a").value), b = num($("#p-b").value);
    var kv = $("#p-kv");
    if (pmode === "change") {
      if (!a) { $("#p-out").innerHTML = "—<small>%</small>"; kv.innerHTML = ""; return; }
      var rate = (b - a) / a * 100;
      $("#p-out").innerHTML = (rate > 0 ? "+" : "") + dec(rate, 2) + "<small>%</small>";
      $("#p-sub").innerHTML = "차이 <b>" + won(b - a) + "</b> · " + (rate >= 0 ? "증가" : "감소");
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">이전 값</span><span class="kv__v">' + won(a) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">이후 값</span><span class="kv__v">' + won(b) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">차이</span><span class="kv__v">' + won(b - a) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">배수</span><span class="kv__v">' + (a ? dec(b / a, 2) : "—") + " 배</span></div>"
        + '<div class="kv__row kv__row--sum"><span class="kv__k">증감률</span><span class="kv__v">' + dec(rate, 2) + " %</span></div>";
    } else if (pmode === "discount") {
      var price = a * (1 - b / 100);
      var save = a * b / 100;
      $("#p-out").innerHTML = won(price) + "<small>원</small>";
      $("#p-sub").innerHTML = "정가 <b>" + won(a) + "원</b>에서 <b>" + won(save) + "원</b> 할인";
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">정가</span><span class="kv__v">' + won(a) + " 원</span></div>"
        + '<div class="kv__row"><span class="kv__k">할인율</span><span class="kv__v">' + dec(b, 1) + " %</span></div>"
        + '<div class="kv__row"><span class="kv__k">할인액</span><span class="kv__v">' + won(save) + " 원</span></div>"
        + '<div class="kv__row kv__row--sum"><span class="kv__k">판매가</span><span class="kv__v">' + won(price) + " 원</span></div>";
    } else {
      if (!a) { $("#p-out").innerHTML = "—<small>%</small>"; kv.innerHTML = ""; return; }
      var pct = b / a * 100;
      $("#p-out").innerHTML = dec(pct, 2) + "<small>%</small>";
      $("#p-sub").innerHTML = "전체 <b>" + won(a) + "</b> 중 <b>" + won(b) + "</b>";
      kv.innerHTML =
        '<div class="kv__row"><span class="kv__k">전체</span><span class="kv__v">' + won(a) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">부분</span><span class="kv__v">' + won(b) + "</span></div>"
        + '<div class="kv__row"><span class="kv__k">남는 양</span><span class="kv__v">' + won(a - b) + "</span></div>"
        + '<div class="kv__row kv__row--sum"><span class="kv__k">비율</span><span class="kv__v">' + dec(pct, 2) + " %</span></div>";
    }
  }
  $("#seg-pct").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-m]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    pmode = b.getAttribute("data-m");
    applyPctLabels();
    if (pmode === "discount") { $("#p-a").value = "19,900"; $("#p-b").value = "30"; }
    else if (pmode === "share") { $("#p-a").value = "250"; $("#p-b").value = "75"; }
    else { $("#p-a").value = "100,000"; $("#p-b").value = "120,000"; }
    calcPct();
  });
  $("#p-a").addEventListener("input", calcPct);
  $("#p-b").addEventListener("input", calcPct);

  /* ---------------------------------------------------------------- 날짜 */
  var HOLIDAYS = [
    "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-03-01", "2026-03-02",
    "2026-05-01", "2026-05-05", "2026-05-24", "2026-05-25", "2026-06-03", "2026-06-06",
    "2026-07-17", "2026-08-15", "2026-08-17", "2026-09-24", "2026-09-25", "2026-09-26",
    "2026-10-03", "2026-10-05", "2026-10-09", "2026-12-25"
  ];
  var HSET = {};
  HOLIDAYS.forEach(function (d) { HSET[d] = true; });

  function iso(d) {
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  function parse(v) {
    var p = String(v || "").split("-");
    if (p.length !== 3) return null;
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return isNaN(d.getTime()) ? null : d;
  }
  function today() {
    var n = new Date();
    return iso(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())));
  }
  function weekdayName(d) {
    return ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
  }

  function calcAge() {
    var b = parse($("#d-birth").value), r = parse($("#d-ref").value);
    if (!b || !r || r < b) {
      $("#d-age").innerHTML = "—<small>세</small>";
      $("#d-age-sub").textContent = "생년월일과 기준일을 확인해 주세요.";
      $("#d-age-kv").innerHTML = "";
      return;
    }
    var age = r.getUTCFullYear() - b.getUTCFullYear();
    var bm = b.getUTCMonth(), bd = b.getUTCDate();
    var rm = r.getUTCMonth(), rd = r.getUTCDate();
    if (rm < bm || (rm === bm && rd < bd)) age--;

    var next = new Date(Date.UTC(r.getUTCFullYear(), bm, bd));
    if (next < r) next = new Date(Date.UTC(r.getUTCFullYear() + 1, bm, bd));
    var toBirthday = Math.round((next - r) / DAY);
    var alive = Math.round((r - b) / DAY);
    var born = new Date(Date.UTC(2000, bm, bd));
    var leap = bm === 1 && bd === 29;

    $("#d-age").innerHTML = age + "<small>세</small>";
    $("#d-age-sub").innerHTML = "기준일 " + iso(r) + " (" + weekdayName(r) + ") · 다음 생일까지 <b>" + toBirthday + "일</b>";
    $("#d-age-kv").innerHTML =
      '<div class="kv__row"><span class="kv__k">생년월일</span><span class="kv__v">' + iso(b) + " (" + weekdayName(b) + ")</span></div>"
      + '<div class="kv__row"><span class="kv__k">다음 생일</span><span class="kv__v">' + iso(next) + (leap ? " · 윤년 아님" : "") + "</span></div>"
      + '<div class="kv__row"><span class="kv__k">태어난 지</span><span class="kv__v">' + alive.toLocaleString("ko-KR") + " 일</span></div>"
      + '<div class="kv__row"><span class="kv__k">연 나이</span><span class="kv__v">' + (r.getUTCFullYear() - b.getUTCFullYear()) + " 세</span></div>"
      + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">만 나이</span><span class="kv__v">' + age + " 세</span></div>";
  }

  function calcBiz() {
    var f = parse($("#d-from").value), t = parse($("#d-to").value);
    if (!f || !t) {
      $("#d-biz").innerHTML = "—<small>일</small>";
      $("#d-biz-sub").textContent = "시작일과 종료일을 넣어 주세요.";
      $("#d-biz-kv").innerHTML = "";
      return;
    }
    var sign = 1, a = f, b = t;
    if (t < f) { sign = -1; a = t; b = f; }
    var total = Math.round((b - a) / DAY);
    var biz = 0, weekends = 0, holidays = 0;
    for (var i = 1; i < total; i++) {
      var d = new Date(a.getTime() + i * DAY);
      var w = d.getUTCDay();
      var key = iso(d);
      if (w === 0 || w === 6) { weekends++; continue; }
      if (HSET[key]) { holidays++; continue; }
      biz++;
    }
    $("#d-biz").innerHTML = (sign < 0 ? "−" : "") + biz + "<small>일</small>";
    $("#d-biz-sub").innerHTML = "두 날짜 사이 <b>" + total + "일</b> 중 주말 " + weekends + "일 · 공휴일 " + holidays + "일 제외";
    $("#d-biz-kv").innerHTML =
      '<div class="kv__row"><span class="kv__k">시작일</span><span class="kv__v">' + iso(a) + " (" + weekdayName(a) + ")</span></div>"
      + '<div class="kv__row"><span class="kv__k">종료일</span><span class="kv__v">' + iso(b) + " (" + weekdayName(b) + ")</span></div>"
      + '<div class="kv__row"><span class="kv__k">D-day</span><span class="kv__v">' + (sign < 0 ? "−" : "") + total + " 일</span></div>"
      + '<div class="kv__row"><span class="kv__k">달력 일수</span><span class="kv__v">' + total + " 일</span></div>"
      + '<div class="kv__row kv__row--sum kv__row--total"><span class="kv__k">영업일 (양 끝 제외)</span><span class="kv__v">' + biz + " 일</span></div>";
  }

  $("#d-ref").value = today();
  $("#d-from").value = today();
  $("#d-to").value = "2026-12-31";
  ["d-birth", "d-ref"].forEach(function (id) { document.getElementById(id).addEventListener("input", calcAge); });
  ["d-from", "d-to"].forEach(function (id) { document.getElementById(id).addEventListener("input", calcBiz); });

  calcArea(); applyPctLabels(); calcPct(); calcAge(); calcBiz();
})();
