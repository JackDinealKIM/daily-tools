/* 글자수·바이트 세기 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var ta = $("#txt");
  var limit = 1000;

  function fmt(n) { return n.toLocaleString("ko-KR"); }

  function eucBytes(text) {
    var n = 0;
    for (var ch of text) {
      var c = ch.codePointAt(0);
      if (c <= 0x7f) n += 1;
      else if (c > 0xffff) n += 4;
      else n += 2;
    }
    return n;
  }

  function render() {
    var t = ta.value;
    var chars = Array.from(t);
    var all = chars.length;
    var noSpace = chars.filter(function (c) { return !/\s/.test(c); }).length;
    var words = t.trim() ? t.trim().split(/\s+/).length : 0;
    var lines = t ? t.split(/\n/).length : 0;
    var sentences = t.trim() ? t.split(/[.!?。？！\n]+/).filter(function (s) { return s.trim().length; }).length : 0;
    var utf = new TextEncoder().encode(t).length;
    var euc = eucBytes(t);

    $("#c-all").textContent = fmt(all) + "자";
    $("#c-nospace").textContent = fmt(noSpace) + "자";
    $("#c-utf").textContent = fmt(utf) + "B";
    $("#c-euc").textContent = fmt(euc) + "B";
    $("#c-paper").textContent = (all / 200).toFixed(1) + "매";
    $("#c-words").innerHTML = fmt(words) + "<em>개</em>";
    $("#c-lines").innerHTML = fmt(lines) + "<em>줄</em>";
    $("#c-sent").innerHTML = fmt(sentences) + "<em>개</em>";

    var blog = "—";
    if (all > 0) {
      if (all < 1000) blog = "조금 짧음";
      else if (all < 1500) blog = "짧음";
      else if (all <= 2500) blog = "권장 구간";
      else blog = "김";
    }
    $("#c-blog").textContent = blog;

    if (limit > 0) {
      var pct = all / limit * 100;
      $("#o-pct").innerHTML = (Math.round(pct * 10) / 10).toLocaleString("ko-KR") + "<small>%</small>";
      var rest = limit - all;
      $("#o-limit").innerHTML = fmt(limit) + "자 중 <b>" + fmt(all) + "자</b> · "
        + (rest >= 0 ? "남은 " + fmt(rest) + "자" : "<b style=\"color:var(--warn)\">" + fmt(-rest) + "자 초과</b>");
      var fill = Math.min(100, pct);
      $("#meter-fill").style.width = fill + "%";
      $("#meter").classList.toggle("is-over", rest < 0);
    } else {
      /* 직접 입력한 제한을 비우면 제한 없음으로 표시 (이전 제한 숫자가 남지 않게) */
      $("#o-pct").innerHTML = "—<small>%</small>";
      $("#o-limit").textContent = "제한 없음 · " + fmt(all) + "자";
      $("#meter-fill").style.width = "0%";
      $("#meter").classList.remove("is-over");
    }
    $("#saved").textContent = all ? "저장되지 않음 · 새로고침하면 사라집니다" : "—";
  }

  ta.addEventListener("input", render);

  $("#seg-limit").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-limit]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    var v = parseInt(b.getAttribute("data-limit"), 10);
    if (v === 0) {
      $("#limit-custom").focus();
      limit = parseInt($("#limit-custom").value, 10) || 0;
    } else {
      limit = v;
      $("#limit-custom").value = v;
    }
    render();
  });
  $("#limit-custom").addEventListener("input", function () {
    limit = parseInt(this.value, 10) || 0;
    Array.prototype.forEach.call($("#seg-limit").querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x.getAttribute("data-limit") === "0" ? "true" : "false");
    });
    render();
  });

  $("#clear").addEventListener("click", function () {
    ta.value = "";
    render();
    ta.focus();
  });
  $("#copy").addEventListener("click", function () {
    var btn = this;
    function done() { btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = "복사"; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () {});
    else { ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} }
  });
  $("#paste").addEventListener("click", function () {
    var btn = this;
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (t) {
        ta.value = t;
        render();
      }, function () {
        btn.textContent = "붙여 넣기(Ctrl+V)";
        ta.focus();
      });
    } else {
      ta.focus();
    }
  });

  render();
})();
