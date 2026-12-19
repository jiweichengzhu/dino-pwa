/* ===== 图书馆：《小学生必背古诗词》绘声绘色 =====
 * 逐字注音、系统语音朗读整首、诚实自评；
 * v96：古诗改为「只记成长 + 一点经验」，不再产星 —— 诚实自评不该直接换盲盒。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, J = window.Judge, SFX = window.SFX,
      Speak = window.Speak, App = null;

  function setApp(a) { App = a; }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（诗 motif/年级/已读 chip 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }

  function render() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    var st = S.state;
    var done = Object.keys(st.poems).length;
    var grade = st.gradeLevel || 1;
    var allowAdv = !!st.allowAdvance;
    var visible = D.poemsFor ? D.poemsFor(grade, allowAdv) : D.POEMS;
    var view = document.getElementById("view");
    var html =
      '<div class="view">' +
      '<button class="btn ghost sm" id="libBack" style="margin-bottom:8px">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card">' +
        "<h2>" + ic("library", "🏛️") + " 图书馆</h2>" +
        '<div class="sub">当前难度：<b style="color:var(--gold)">' + grade + " 年级" + (allowAdv ? "（允许超前）" : "") + "</b> · 可读古诗 <b>" + visible.length + " / " + D.POEMS.length + "</b> 首 · 读对只记成长，不产星</div>" +
        '<div class="bar green"><i style="width:' + Math.round(visible.length / D.POEMS.length * 100) + '%"></i></div>' +
        '<div class="sub" style="font-size:12px;margin-top:4px">年级越高，会解锁更多古诗；家长可在家长面板调整年级</div>' +
      "</div>" +
      '<div class="section-title">' + ic("book", "📖") + ' 阅读闯关（练阅读与思考）</div>' +
      '<div class="card" style="padding:12px">' +
        '<div class="sub" style="margin-bottom:8px">读一篇短文，回答理解题。已读 <b style="color:var(--gold)">' + S.readingCount() + " / " + (D.READINGS || []).length + "</b> 篇" +
        '<button class="btn ghost sm lib-read-btn" id="btnReadMode" style="display:block;margin-top:8px">' + ic("play", "▶") + ' 开始阅读闯关</button>' +
      "</div>" +
      '<div class="section-title">古诗（当前可读 ' + visible.length + ' 首）</div>';
    visible.forEach(function (p) {
      var isDone = !!st.poems[p.id];
      html +=
        '<div class="list-item lib-item" data-poem="' + p.id + '">' +
          '<span class="lib-motif" aria-hidden="true">' + p.motif + "</span>" +
          '<div class="info"><div class="name">' + esc(p.title) + "</div>" +
          '<div class="desc">' + esc(p.dynasty) + " · " + esc(p.author) + "</div>" +
          '<div class="lib-chips"><span class="chip lib-chip">' + (p.g || 2) + '年级</span><span class="chip lib-chip' + (isDone ? " ok" : "") + '">' + (isDone ? "已读" : "未读") + "</span></div></div>" +
          '<span class="lib-go' + (isDone ? " done" : "") + '">' + (isDone ? ic("check", "✓") + " 已读" : ic("play", "▶") + " 去读") + "</span>" +
        "</div>";
    });
    view.innerHTML = html + "</div>";
    var back = view.querySelector("#libBack");
    if (back) back.addEventListener("click", function () { if (window.App && App.go) App.go("academy"); });
    view.querySelector("#btnReadMode").addEventListener("click", function () {
      SFX.click();
      if (window.App) window.App.go("academy");
      setTimeout(function () { var b = document.getElementById("btnReadBook"); if (b) b.click(); }, 60);
    });
    view.querySelectorAll(".list-item").forEach(function (li) {
      li.addEventListener("click", function () { detail(li.getAttribute("data-poem")); });
    });
  }

  function detail(poemId) {
    var p = D.POEMS.find(function (x) { return x.id === poemId; });
    if (!p) return;
    var st = S.state;
    var earned = st.poems[p.id] || 0;
    var view = document.getElementById("view");
    var linesHtml = p.lines.map(function (line, li) {
      var chars = Array.from(line.t);
      var pys = line.p.trim().split(/\s+/).filter(Boolean);
      var pi = 0;
      var cells = chars.map(function (ch) {
        if (ch === "，" || ch === "。" || ch === "！" || ch === "？" || ch === "：" || ch === "、" || ch === "；" || ch === "“" || ch === "”") {
          return '<span class="hz poem-punc">' + ch + "</span>";
        }
        var py = pys[pi++] || "";
        return '<span class="py-char"><span class="py">' + esc(py) + '</span><span class="hz">' + ch + "</span></span>";
      }).join("");
      return '<div class="poem-line" style="animation-delay:' + (li * 0.18).toFixed(2) + 's">' + cells + "</div>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="poemBack">' + ic("arrowLeft", "←") + ' 返回图书馆</button>' +
      '<div class="card poem-card" id="poemCard" style="margin-top:10px;text-align:center">' +
        '<div class="poem-motif" aria-hidden="true">' + p.motif + "</div>" +
        '<h2 class="poem-title">' + esc(p.title) + "</h2>" +
        '<div class="poem-author">' + esc(p.dynasty) + " · " + esc(p.author) + (earned ? ' · <span class="poem-earned">已得 ★' + earned + "</span>" : "") + "</div>" +
        '<div class="poem-lines">' + linesHtml + "</div>" +
      "</div>" +
      '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="library" id="poemExplain">' + ic("bulb", "🧠") + ' 看原理</button></div>' +
      '<div class="btn-row">' +
        '<button class="btn blue" id="poemSay">' + ic("speaker", "🔊") + ' 朗读整首</button>' +
        '<button class="btn ghost" id="poemStop">' + ic("stop", "⏹") + ' 停止</button>' +
      "</div>" +
      (earned
        ? '<div class="sub lib-done-line" style="text-align:center;margin-top:12px;color:var(--green)">' + ic("check", "✅") + ' 这首已经读过了，真棒！</div>'
        : '<button class="btn green block" id="poemOk" style="margin-top:12px">' + ic("check", "✅") + ' 我读对了</button>' +
          '<div class="sub" style="text-align:center;margin-top:8px">先听 ' + ic("speaker", "🔊") + '，再跟读一遍，由孩子诚实自评</div>') +
      "</div>";
    view.querySelector("#poemBack").addEventListener("click", function () { Speak.stop(); render(); });
    var poemEx = view.querySelector("#poemExplain");
    if (poemEx) poemEx.addEventListener("click", function () {
      if (window.SFX && SFX.click) SFX.click();
      var ED = window.ExplainData;
      if (ED && typeof ED.librarySteps === "function" && window.ExplainAnim) window.ExplainAnim.open(ED.librarySteps(p));
    });
    view.querySelector("#poemSay").addEventListener("click", function () {
      SFX.click();
      Speak.speak(esc(p.title) + "。" + p.lines.map(function (l) { return l.t; }).join("，") + "。", {
        onFail: function () { App.toast("没有听到声音？请检查手机静音开关或系统中文语音包"); }
      });
    });
    view.querySelector("#poemStop").addEventListener("click", Speak.stop);
    var okBtn = view.querySelector("#poemOk");
    if (okBtn) {
      okBtn.addEventListener("click", function () {
        /* v96：古诗是「诚实自评」，不该直接产星（114 首 × 5⭐ = 570⭐ 能换来盲盒和装备）。
         * 只记成长（读过哪几首）和一点经验，星星留给孩子真正答对的题。 */
        J.grantPass(0, 3, "古诗读对《" + p.title + "》");
        S.state.poems[p.id] = 5;
        S.markPoem(p.id);
        S.recordAnswer("poem", true);
        S.addGrowth("读会了古诗《" + p.title + "》", "📜");
        S.save();
        SFX.win();
        App.floatXP("+8 XP");
        App.starBurst();
        App.toast("背诗小达人！+" + 5 + " ⭐");
        detail(poemId);
      });
    }
  }

  window.Library = { render: render, detail: detail, setApp: setApp };
})(this);
