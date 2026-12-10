/* ===== 恐龙档案页：简介 / 生活习性 / 特征 / 时期，点击文字即可朗读 ===== */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX, Dino = window.Dino, App = null;

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function speak(text) {
    if (!text) return;
    try {
      if (window.Speak) window.Speak.speak(text, { onFail: function () { if (App) App.toast("没有声音？检查手机静音或系统中文语音包"); } });
    } catch (e) {}
  }

  /* ---------- 形象选择（v90）：已解锁的阶段里自己挑一个来用 ----------
   * 孩子"想看小时候的样子"是很自然的愿望；成长不该把旧形象锁死不给看。
   * 但没解锁的阶段不能选 —— 选了也画不出来，只会让人困惑。 */
  function formChipsHTML(speciesId) {
    var d = S.getDino(speciesId);
    if (!d) return "";
    var cur = S.formOf(speciesId);
    var out = '<div class="form-chips">';
    out += '<button class="form-chip' + (cur === null ? " is-on" : "") + '" data-form="follow">跟随成长</button>';
    for (var i = 0; i <= 4; i++) {
      var st = D.STAGES[i], locked = i > d.stage;
      out += '<button class="form-chip' + (locked ? " is-lock" : "") + (cur === i ? " is-on" : "") +
        '" data-form="' + i + '"' + (locked ? " disabled" : "") + ">" +
        st.icon + " " + esc(st.short) + (locked ? " 🔒" : "") + "</button>";
    }
    return out + "</div>";
  }
  function bindFormChips(root, speciesId, onChange) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-form]"), function (b) {
      b.addEventListener("click", function () {
        if (b.hasAttribute("disabled")) {
          if (window.SFX) SFX.wrong();
          var i = parseInt(b.getAttribute("data-form"), 10);
          if (App) App.toast("「" + D.STAGES[i].name + "」还没解锁 —— 继续变强就能用");
          return;
        }
        var v = b.getAttribute("data-form");
        if (v === "follow") S.setForm(speciesId, null);
        else S.setForm(speciesId, parseInt(v, 10));
        if (window.SFX) SFX.click();
        if (App) App.toast(v === "follow" ? "形象跟着成长走" : "已换成「" + D.STAGES[parseInt(v, 10)].name + "」的形象");
        if (onChange) onChange();
      });
    });
  }

  function render(id, opts) {
    opts = opts || {};
    var spec = D.SPECIES[id];
    if (!spec) { if (App) App.go("home"); return; }
    var info = (window.SpeciesInfo && window.SpeciesInfo.get(id)) || null;
    var d = S.getDino(id);
    var st = S.state;
    var stage = d ? d.stage : 2;
    var tier = d ? d.tier : spec.tier;
    var view = document.getElementById("view");
    var rows = [
      { ic: "🕰️", label: "生活时期", key: "period" },
      { ic: "🍖", label: "食性", key: "diet" },
      { ic: "📏", label: "体型", key: "size" },
      { ic: "🌍", label: "分布地区", key: "region" },
      { ic: "✨", label: "外形特征", key: "feature" },
      { ic: "🌿", label: "生活习性", key: "habit" },
      { ic: "📖", label: "档案简介", key: "desc" },
      { ic: "💡", label: "冷知识", key: "fun" }
    ];
    var rowsHtml = "";
    rows.forEach(function (r) {
      var v = info ? info[r.key] : "";
      if (!v) return;
      rowsHtml +=
        '<button class="info-row" data-speak="' + esc(r.label + "：" + v) + '">' +
          '<span class="ii">' + r.ic + "</span>" +
          '<span class="il">' + esc(r.label) + "</span>" +
          '<span class="iv">' + esc(v) + "</span>" +
          '<span class="iw">🔊</span>' +
        "</button>";
    });
    var fullText = info ? info.speakText(spec.name) : "";
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="spBack">← 返回</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">' + esc(D.TIERS[tier].name) + " · 图鉴标准形象" + (d ? " · 当前 " + esc(D.STAGES && D.STAGES[stage] ? D.STAGES[stage].name : "") : " · 未收集") + "</div>" +
        '<div class="hit-target" id="spDino" style="max-width:330px;margin:0 auto"></div>' +
        "<h2>" + esc(spec.name) + "</h2>" +
        (d ? '<div class="nick-row"><input id="nickInput" class="nick-input" maxlength="8" placeholder="给它起个名字" value="' + esc(S.nickOf(id) || "") + '">' +
             '<button class="btn green sm" id="nickSave">保存</button></div>' +
             '<div class="sub" style="font-size:11px;margin-top:2px">名字最多 8 个字 · 学名始终保留</div>' : "") +
        '<div class="sub">点击下面的文字，可以听语音朗读</div>' +
        '<button class="btn blue block" id="spReadAll" style="margin-top:8px">🔊 朗读全部档案</button>' +
      "</div>" +
      (d ? '<div class="card"><div class="section-title" style="margin-top:0;text-align:left">🧬 形象</div>' +
        '<div class="sub" style="text-align:left;font-size:11px">它已经解锁的形象都能拿来用 —— 想看小时候的样子就选「幼年」。</div>' +
        formChipsHTML(id) +
        '<div class="sub" style="text-align:left;font-size:10px" id="formNow">' +
          (S.formOf(id) === null ? "现在跟着成长走" : "现在固定用「" + esc(D.STAGES[S.formOf(id)].name) + "」的形象") + "</div></div>" : "") +
      '<div class="card" style="padding:10px">' +
        (rowsHtml || '<div class="sub">档案准备中…</div>') +
      "</div>" +
      '<div class="btn-row">' +
        (st.dinos.some(function (x) { return x.id === id; })
          ? '<button class="btn green block" id="spSetActive">🐾 设为出战</button>' +
            '<button class="btn blue block" id="spPaint" style="margin-top:8px">🎨 涂装工坊 · 自己调颜色</button>' +
            (S.paintOf(id) ? '<button class="btn ghost block" id="spPaintClear" style="margin-top:6px">恢复原来的颜色</button>' : "")
          : '<button class="btn purple block" id="spGetIt">去盲盒碰碰运气</button>') +
      "</div>" +
      '<div class="btn-row" style="margin-top:10px">' +
        '<button class="btn ghost block" id="spBack2">← 返回' + (opts.from === "album" ? "图鉴" : "小岛") + "</button>" +
      "</div>" +
      "</div>";

    bindFormChips(view, id, function () { render(id, opts); });
    var box = view.querySelector("#spDino");
    if (box) { try { Dino.mount(box, { spec: id, tier: tier, stage: d ? S.shownStage(d) : stage, equip: d ? d.equip : {}, interactive: true, portrait: true }); } catch (e) {} }

    view.querySelector("#spBack").addEventListener("click", goBack);
    view.querySelector("#spBack2").addEventListener("click", goBack);
    var nb = view.querySelector("#nickSave");
    if (nb) nb.addEventListener("click", function () {
      var inp = view.querySelector("#nickInput");
      S.setNick(id, inp ? inp.value : "");
      if (window.SFX) SFX.click();
      if (App) App.toast(inp && inp.value.trim() ? "🐾 以后它就叫「" + S.nickOf(id) + "」了" : "已改回学名");
      render(id, opts);
    });
    var pb = view.querySelector("#spPaint");
    if (pb) pb.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.PaintShop) window.PaintShop.open(id);
      else if (App) App.toast("涂装工坊还没加载好");
    });
    var pc = view.querySelector("#spPaintClear");
    if (pc) pc.addEventListener("click", function () {
      S.clearPaint(id);
      if (App) App.toast("已恢复原来的颜色");
      render(id, opts);
    });
    function goBack() {
      try { if (window.Speak) window.Speak.stop(); } catch (e) {}
      if (opts.from === "album") { if (window.Gacha && window.Gacha.album) window.Gacha.album(); }
      else if (App) App.go("home");
    }
    view.querySelector("#spReadAll").addEventListener("click", function () {
      SFX.click();
      speak(info ? info.speakText(spec.name) : spec.name);
    });
    view.querySelectorAll(".info-row").forEach(function (row) {
      row.addEventListener("click", function () {
        SFX.click();
        speak(row.getAttribute("data-speak"));
      });
    });
    var setBtn = view.querySelector("#spSetActive");
    if (setBtn) setBtn.addEventListener("click", function () {
      S.setActiveDino(id);
      SFX.correct();
      if (App) { App.toast("已设为出战！"); App.refreshHeader(); }
      render(id, opts);
    });
    var getBtn = view.querySelector("#spGetIt");
    if (getBtn) getBtn.addEventListener("click", function () { if (App) App.go("gacha"); });
  }

  window.SpeciesUI = { render: render, setApp: setApp };
  window.FormChips = { html: formChipsHTML, bind: bindFormChips };
})(this);
