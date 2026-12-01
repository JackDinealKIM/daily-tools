/* 텍스트 비교(Diff) · 줄 정리 — 100% 브라우저 로컬 처리 */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var MAXLINES = 3000;

  /* ---------------------------------------------------------------- 탭 */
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

  /* ---------------------------------------------------------------- 공통 */
  function toLines(text) {
    var t = String(text).replace(/\r\n?/g, "\n");
    if (t.charAt(t.length - 1) === "\n") t = t.slice(0, -1);
    return t.length ? t.split("\n") : [];
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function copyText(text, btn, label) {
    var done = function () {
      var old = btn.textContent;
      btn.textContent = "복사했습니다";
      setTimeout(function () { btn.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { btn.textContent = "복사 실패"; }
      ta.remove();
    }
  }

  /* ---------------------------------------------------------------- 비교 */
  var lastReport = "";

  function diff(a, b) {
    var n = a.length, m = b.length, W = m + 1;
    var dp = new Uint16Array((n + 1) * W);
    var i, j, row, next;
    for (i = n - 1; i >= 0; i--) {
      row = i * W; next = (i + 1) * W;
      for (j = m - 1; j >= 0; j--) {
        dp[row + j] = a[i] === b[j] ? dp[next + j + 1] + 1 : Math.max(dp[next + j], dp[row + j + 1]);
      }
    }
    var ops = [];
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { ops.push({ t: "same", a: i, b: j }); i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) { ops.push({ t: "del", a: i }); i++; }
      else { ops.push({ t: "add", b: j }); j++; }
    }
    while (i < n) { ops.push({ t: "del", a: i }); i++; }
    while (j < m) { ops.push({ t: "add", b: j }); j++; }
    return ops;
  }

  /* 연속한 삭제·추가 묶음을 '변경'으로 짝지음 */
  function group(ops) {
    var out = [], k = 0;
    while (k < ops.length) {
      if (ops[k].t === "same") { out.push(ops[k]); k++; continue; }
      var dels = [], adds = [];
      while (k < ops.length && ops[k].t !== "same") {
        if (ops[k].t === "del") dels.push(ops[k]); else adds.push(ops[k]);
        k++;
      }
      var pair = Math.min(dels.length, adds.length);
      for (var x = 0; x < pair; x++) out.push({ t: "chg", a: dels[x].a, b: adds[x].b });
      for (var y = pair; y < dels.length; y++) out.push(dels[y]);
      for (var z = pair; z < adds.length; z++) out.push(adds[z]);
    }
    return out;
  }

  function renderDiff() {
    var rawA = toLines($("#df-a").value), rawB = toLines($("#df-b").value);
    var trimOn = $("#df-trim").checked;
    var list = $("#df-list");

    if (!rawA.length && !rawB.length) {
      $("#df-meta").textContent = "두 칸에 글을 넣으면 바로 비교합니다";
      $("#df-n-add").innerHTML = "0<em>줄</em>";
      $("#df-n-del").innerHTML = "0<em>줄</em>";
      $("#df-n-chg").innerHTML = "0<em>줄</em>";
      $("#df-n-same").innerHTML = "0<em>줄</em>";
      list.innerHTML = '<div class="df-empty"><b>아직 비교할 글이 없습니다</b>위 두 칸에 원본과 수정본을 붙여 넣으면 줄 단위로 대조합니다.</div>';
      lastReport = "";
      return;
    }

    var cutA = rawA.length > MAXLINES, cutB = rawB.length > MAXLINES;
    var A = (trimOn ? rawA.map(function (s) { return s.trim(); }) : rawA).slice(0, MAXLINES);
    var B = (trimOn ? rawB.map(function (s) { return s.trim(); }) : rawB).slice(0, MAXLINES);
    var showA = rawA.slice(0, MAXLINES), showB = rawB.slice(0, MAXLINES);

    var rows = group(diff(A, B));
    var c = { add: 0, del: 0, chg: 0, same: 0 };
    rows.forEach(function (r) { c[r.t === "same" ? "same" : r.t === "add" ? "add" : r.t === "del" ? "del" : "chg"]++; });

    $("#df-n-add").innerHTML = c.add + "<em>줄</em>";
    $("#df-n-del").innerHTML = c.del + "<em>줄</em>";
    $("#df-n-chg").innerHTML = c.chg + "<em>줄</em>";
    $("#df-n-same").innerHTML = c.same + "<em>줄</em>";
    $("#df-meta").textContent = (cutA || cutB ? "앞 " + MAXLINES + "줄만 비교 · " : "")
      + "원본 " + rawA.length + "줄 · 수정본 " + rawB.length + "줄";

    var html = "", report = [];
    report.push("[추가 " + c.add + "줄 · 삭제 " + c.del + "줄 · 변경 " + c.chg + "줄 · 동일 " + c.same + "줄]");

    rows.forEach(function (r) {
      if (r.t === "same") {
        html += '<div class="df-row"><span class="df-no">' + (r.a + 1) + '</span><span class="df-no">' + (r.b + 1)
          + '</span><span class="df-mk"></span><span class="df-tx">' + esc(showA[r.a]) + "</span></div>";
        report.push("  " + showA[r.a]);
      } else if (r.t === "del") {
        html += '<div class="df-row is-del"><span class="df-no">' + (r.a + 1) + '</span><span class="df-no">·</span>'
          + '<span class="df-mk">−</span><span class="df-tx">' + esc(showA[r.a]) + "</span></div>";
        report.push("- " + showA[r.a]);
      } else if (r.t === "add") {
        html += '<div class="df-row is-add"><span class="df-no">·</span><span class="df-no">' + (r.b + 1) + '</span>'
          + '<span class="df-mk">+</span><span class="df-tx">' + esc(showB[r.b]) + "</span></div>";
        report.push("+ " + showB[r.b]);
      } else {
        html += '<div class="df-row is-chg"><span class="df-no">' + (r.a + 1) + '</span><span class="df-no">' + (r.b + 1) + '</span>'
          + '<span class="df-mk">~</span><span class="df-tx"><s>' + esc(showA[r.a]) + "</s> → " + esc(showB[r.b]) + "</span></div>";
        report.push("~ " + showA[r.a] + "  →  " + showB[r.b]);
      }
    });

    list.innerHTML = html || '<div class="df-empty"><b>차이가 없습니다</b>두 글이 줄 단위로 같습니다.</div>';
    lastReport = report.join("\n");
  }

  ["df-a", "df-b"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderDiff);
  });
  $("#df-trim").addEventListener("change", renderDiff);

  $("#df-example").addEventListener("click", function () {
    $("#df-a").value = [
      "제1조 (목적)",
      "이 약관은 회사가 제공하는 서비스의 이용 조건을 정합니다.",
      "제2조 (회원가입)",
      "회원은 본인의 정보로 가입해야 합니다.",
      "제3조 (요금)",
      "이용 요금은 월 9,900원이며, 매월 1일에 결제됩니다.",
      "제4조 (해지)",
      "회원은 언제든지 해지할 수 있습니다."
    ].join("\n");
    $("#df-b").value = [
      "제1조 (목적)",
      "이 약관은 회사가 제공하는 서비스의 이용 조건과 절차를 정합니다.",
      "제2조 (회원가입)",
      "회원은 본인 확인이 가능한 정보로 가입해야 합니다.",
      "제2조의2 (휴면 계정)",
      "1년간 접속이 없으면 휴면 계정으로 전환됩니다.",
      "제3조 (요금)",
      "이용 요금은 월 12,900원이며, 매월 1일에 결제됩니다.",
      "제4조 (해지)",
      "회원은 언제든지 해지할 수 있으며, 해지 시 남은 기간의 요금은 환불되지 않습니다."
    ].join("\n");
    renderDiff();
  });

  $("#df-clear").addEventListener("click", function () {
    $("#df-a").value = "";
    $("#df-b").value = "";
    renderDiff();
  });

  $("#df-copy").addEventListener("click", function () {
    if (!lastReport) { this.textContent = "비교할 글이 없습니다"; var b = this; setTimeout(function () { b.textContent = "결과 복사"; }, 1400); return; }
    copyText(lastReport, this);
  });

  /* ---------------------------------------------------------------- 정리 */
  var sortMode = "none";

  function renderClean() {
    var src = $("#cl-in").value;
    var out = $("#cl-out"), meta = $("#cl-meta");
    if (!src.trim()) { out.textContent = ""; meta.textContent = "—"; return; }

    var lines = toLines(src);
    var before = lines.filter(function (s) { return s.trim() !== ""; }).length;
    if ($("#cl-trim").checked) lines = lines.map(function (s) { return s.trim(); });
    if ($("#cl-blank").checked) lines = lines.filter(function (s) { return s !== ""; });
    if ($("#cl-dup").checked) {
      var seen = Object.create(null);
      lines = lines.filter(function (s) {
        if (seen[s]) return false;
        seen[s] = true;
        return true;
      });
    }
    if (sortMode === "asc") lines.sort(function (x, y) { return x.localeCompare(y, "ko"); });
    else if (sortMode === "desc") lines.sort(function (x, y) { return y.localeCompare(x, "ko"); });

    out.textContent = lines.join("\n");
    meta.textContent = "입력 " + before + "줄 → 결과 " + lines.length + "줄"
      + (before > lines.length ? " (" + (before - lines.length) + "줄 줄어듦)" : "");
  }

  $("#cl-in").addEventListener("input", renderClean);
  ["cl-dup", "cl-blank", "cl-trim"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", renderClean);
  });
  $("#cl-sort").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-s]");
    if (!b) return;
    Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) {
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    sortMode = b.getAttribute("data-s");
    renderClean();
  });
  $("#cl-copy").addEventListener("click", function () {
    var t = $("#cl-out").textContent;
    if (!t) { this.textContent = "복사할 결과가 없습니다"; var b = this; setTimeout(function () { b.textContent = "결과 복사"; }, 1400); return; }
    copyText(t, this);
  });
  $("#cl-reset").addEventListener("click", function () {
    $("#cl-in").value = "";
    renderClean();
  });

  renderDiff();
  renderClean();
})();
