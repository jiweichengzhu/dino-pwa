/* ===== 涂装工坊（v41）：给恐龙自己调一套配色 =====
 * 不用新贴图：直接在立绘上叠 CSS 滤镜（色相 / 饱和度 / 亮度 / 对比），
 * 所以 118 只都能调，改完立刻在卡面上看到。
 *
 * 红线：纯创造，不消耗星星、不影响战力，没有对错。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, App = null;

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return document.getElementById(id); }

  var DEFAULTS = { h: 0, s: 1, b: 1, c: 1 };

  function readSliders(ov) {
    return {
      h: parseFloat(ov.querySelector("#paintH").value),
      s: parseFloat(ov.querySelector("#paintS").value),
      b: parseFloat(ov.querySelector("#paintB").value),
      c: parseFloat(ov.querySelector("#paintC").value)
    };
  }

  /* 预览卡：直接把滤镜套在立绘上 */
  function paintCSS(p) {
    if (!p) return "";
    var f = [];
    if (p.h) f.push("hue-rotate(" + p.h + "deg)");
    if (p.s !== 1) f.push("saturate(" + p.s + ")");
    if (p.b !== 1) f.push("brightness(" + p.b + ")");
    if (p.c !== 1) f.push("contrast(" + p.c + ")");
    return f.join(" ");
  }

  var ov = null, holder = null, curSpec = null, handle = null;

  function open(speciesId) {
    if (!speciesId || !D.SPECIES[speciesId]) return;
    curSpec = speciesId;
    var d = S.getDino(speciesId);
    if (!d) { if (App) App.toast("先收集到这只恐龙才能涂装"); return; }
    var p = S.paintOf(speciesId) || DEFAULTS;
    ov = $("overlayRoot");
    if (!ov) return;

    ov.innerHTML =
      '<div class="overlay"><div class="sheet paint-sheet">' +
        '<button class="close-x" id="paintClose">✕</button>' +
        "<h3>🎨 涂装工坊 · " + esc(D.SPECIES[speciesId].name) + "</h3>" +
        '<div class="sub">调出你喜欢的样子，随时可以改回来</div>' +
        '<div class="paint-preview" id="paintPreview"></div>' +
        '<div class="paint-sliders">' +
          sliderRow("paintH", "色相", -180, 180, 1, p.h, "deg") +
          sliderRow("paintS", "饱和", 0.2, 2.2, 0.05, p.s, "×") +
          sliderRow("paintB", "亮度", 0.6, 1.5, 0.05, p.b, "×") +
          sliderRow("paintC", "对比", 0.7, 1.5, 0.05, p.c, "×") +
        "</div>" +
        '<div class="paint-palettes" id="paintPalettes"></div>' +
        '<div class="paint-actions">' +
          '<button class="btn green" id="paintSave">保存到这身</button>' +
          '<button class="btn ghost" id="paintReset">恢复原色</button>' +
          '<button class="btn purple" id="paintStash">存成方案</button>' +
        "</div>" +
      "</div></div>";

    holder = $("paintPreview");
    handle = window.Dino && window.Dino.mount ? window.Dino.mount(holder, {
      spec: speciesId, tier: (d.tier || 1), stage: (window.Store && window.Store.shownStage ? window.Store.shownStage(d) : (d.stage || 1)), equip: d.equip || {},
      interactive: false, animate: false, portrait: true, paint: p
    }) : null;

    function refresh() {
      var np = readSliders(ov);
      var img = holder && holder.querySelector ? holder.querySelector(".rdino-img") : null;
      if (img) img.style.filter = paintCSS(np);
      renderPalettes(np);
    }
    ["paintH", "paintS", "paintB", "paintC"].forEach(function (id) {
      var el = ov.querySelector("#" + id);
      if (el) el.addEventListener("input", refresh);
    });

    ov.querySelector("#paintSave").addEventListener("click", function () {
      S.setPaint(speciesId, readSliders(ov));
      if (window.SFX) SFX.click();
      if (App) App.toast("🎨 涂装保存好啦");
      close();
    });
    ov.querySelector("#paintReset").addEventListener("click", function () {
      S.clearPaint(speciesId);
      if (App) App.toast("已恢复原来的颜色");
      close();
    });
    ov.querySelector("#paintStash").addEventListener("click", function () {
      var idx = S.savePalette(readSliders(ov));
      if (idx < 0) { if (App) App.toast("方案最多存 12 套，先删掉一套吧"); return; }
      if (window.SFX) SFX.play("pickup");
      if (App) App.toast("💾 存成配色方案了，可以套给别的恐龙");
      renderPalettes(readSliders(ov));
    });
    ov.querySelector("#paintClose").addEventListener("click", close);

    renderPalettes(p);
  }

  function sliderRow(id, label, min, max, step, val, unit) {
    return '<div class="paint-row">' +
      '<label for="' + id + '">' + esc(label) + "</label>" +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">' +
      '<span class="paint-val" data-for="' + id + '">' + val + esc(unit) + "</span>" +
      "</div>";
  }

  /* 方案列表：点一下套到当前恐龙身上 */
  function renderPalettes(cur) {
    var host = ov && ov.querySelector("#paintPalettes");
    if (!host) return;
    // 数值显示跟着滑块走
    ov.querySelectorAll(".paint-row input").forEach(function (inp) {
      var s = ov.querySelector('.paint-val[data-for="' + inp.id + '"]');
      if (s) s.textContent = inp.value + (inp.id === "paintH" ? "deg" : "×");
    });
    var list = S.listPalettes();
    if (!list.length) {
      host.innerHTML = '<div class="sub" style="font-size:11px;margin-bottom:4px">还没有方案 · 调好后点「存成方案」，以后可以套给别的恐龙</div>';
      return;
    }
    host.innerHTML = '<div class="sub" style="font-size:11px;margin-bottom:4px">我的配色方案（点一下套用）</div>' +
      '<div class="paint-swatches">' +
      list.map(function (p, i) {
        return '<div class="paint-swatch" data-i="' + i + '" title="套用方案 ' + (i + 1) + '">' +
          '<span class="sw-dot" style="background:hsl(' + (200 + p.h) + ',70%,' + Math.round(40 + p.b * 10) + '%)"></span>' +
          '<button class="sw-del" data-del="' + i + '">✕</button>' +
        "</div>";
      }).join("") + "</div>";
    host.querySelectorAll(".paint-swatch").forEach(function (el) {
      el.addEventListener("click", function (ev) {
        if (ev && ev.target && ev.target.getAttribute && ev.target.getAttribute("data-del") !== null) return;
        var i = parseInt(el.getAttribute("data-i"), 10);
        var p = S.listPalettes()[i];
        if (!p) return;
        ov.querySelector("#paintH").value = p.h;
        ov.querySelector("#paintS").value = p.s;
        ov.querySelector("#paintB").value = p.b;
        ov.querySelector("#paintC").value = p.c;
        renderPalettes(p);
        var img = holder && holder.querySelector ? holder.querySelector(".rdino-img") : null;
        if (img) img.style.filter = paintCSS(p);
        if (window.SFX) SFX.click();
      });
    });
    host.querySelectorAll(".sw-del").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        S.removePalette(parseInt(b.getAttribute("data-del"), 10));
        renderPalettes(cur);
      });
    });
  }

  function close() {
    if (ov) ov.innerHTML = "";
    ov = null; holder = null; handle = null;
    if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
  }

  window.PaintShop = { open: open, close: close, setApp: setApp };
})(this);
