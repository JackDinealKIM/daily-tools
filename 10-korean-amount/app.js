/* 숫자 → 한글 금액 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  var DIG = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
  var POS = ["", "십", "백", "천"];
  var UNIT = ["", "만", "억", "조", "경", "해"];
  var style = "geum";

  function group(n) {
    var s = "";
    var str = String(n).padStart(4, "0");
    for (var i = 0; i < 4; i++) {
      var d = parseInt(str[i], 10);
      if (d) s += DIG[d] + POS[3 - i];
    }
    return s;
  }

  function korean(n) {
    if (n === 0) return "영";
    var s = "", i = 0, num = n;
    while (num > 0) {
      var part = num % 10000;
      if (part) s = group(part) + UNIT[i] + s;
      num = Math.floor(num / 10000);
      i++;
      if (i >= UNIT.length) break;
    }
    return s;
  }

  function groups(n) {
    if (n === 0) return "0";
    var out = [], i = 0, num = n;
    while (num > 0) {
      var part = num % 10000;
      if (part) out.unshift(part.toLocaleString("ko-KR") + UNIT[i]);
      num = Math.floor(num / 10000);
      i++;
    }
    return out.join(" ");
  }

  function build() {
    var digits = String($("#amt").value).replace(/[^0-9]/g, "").slice(0, 20);
    var n = digits ? parseInt(digits, 10) : 0;
    if (!digits) n = 0;

    $("#amt-hint").textContent = digits ? n.toLocaleString("ko-KR") + "원" : "금액을 입력하세요";

    var kor = korean(n);
    var main;
    if (style === "geum") main = "금 " + kor + " 원정";
    else if (style === "ilgeum") main = "일금 " + kor + "원정";
    else main = kor + " 원";

    $("#o-kor").textContent = main;
    $("#o-sub").innerHTML = n.toLocaleString("ko-KR") + "원 · " + groups(n);

    var withNum = $("#with-num").checked;
    var copy = main + (withNum ? " (₩" + n.toLocaleString("ko-KR") + ")" : "");
    $("#copy-text").textContent = copy;

    $("#kv-amt").innerHTML =
      '<div class="kv__row"><span class="kv__k">숫자 표기</span><span class="kv__v">' + n.toLocaleString("ko-KR") + " 원</span></div>"
      + '<div class="kv__row"><span class="kv__k">억·만 단위로 끊어 읽기</span><span class="kv__v">' + groups(n) + "</span></div>"
      + '<div class="kv__row"><span class="kv__k">자릿수</span><span class="kv__v">' + digits.replace(/^0+/, "").length + " 자리</span></div>"
      + '<div class="kv__row kv__row--sum"><span class="kv__k">자릿수 확인</span><span class="kv__v">' + n.toLocaleString("ko-KR") + " 원</span></div>";
  }

  $("#amt").addEventListener("input", function () {
    var pos = this.selectionStart;
    var raw = this.value.replace(/[^0-9]/g, "").slice(0, 20);
    if (raw) {
      this.value = parseInt(raw, 10).toLocaleString("ko-KR");
    }
    build();
  });
  $("#seg-style").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-style]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    style = b.getAttribute("data-style");
    build();
  });
  $("#with-num").addEventListener("change", build);
  $("#quick").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    $("#amt").value = parseInt(b.getAttribute("data-v"), 10).toLocaleString("ko-KR");
    build();
  });
  $("#copy").addEventListener("click", function () {
    var t = $("#copy-text").textContent;
    var btn = this;
    function done() { btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = "복사"; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () {});
    else {
      var ta = document.createElement("textarea");
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }
  });

  build();
})();
