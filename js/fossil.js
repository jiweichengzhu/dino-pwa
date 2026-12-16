/* ===== 化石骨骼拼图（v52）=====
 * 玩法：一块块化石从「发掘筐」里捡起来，放到骨架上的虚线槽里；形状对上了才嵌进去。
 * 拼完一副骨架 → 复活成这只恐龙（用已有立绘）+ 一条冷知识 + 星星。
 *
 * 为什么这样设计：
 *   - 不排序号、不写部位名字，只能靠"这块骨头长得像哪个影子"来判断 —— 这才是拼图
 *   - 放错只是轻轻弹一下，不扣分：拼图的价值在试，不在一次对
 *   - 每个物种只有一套固定布局，孩子第二次拼会更快，能感到"我记住了"
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function DATA() { return (typeof window !== "undefined" && window.DATA) ? window.DATA : null; }

  /* ---------- 八块骨头 ----------
   * 都是画在 100×100 里的示意化石，同一种骨头在所有物种上共用，
   * 靠布局里的位置/旋转/缩放拼成不同体型的骨架。
   */
  var BONE = {
    skull: '<path d="M22,42 Q18,16 46,14 Q74,12 80,34 Q84,48 72,52 L70,68 Q60,73 49,68 L45,55 Q28,54 22,42 Z"/>' +
           '<circle cx="46" cy="34" r="7"/><circle cx="66" cy="33" r="5"/>',
    neck: '<g>' +
          '<rect x="14" y="34" width="15" height="13" rx="5"/>' +
          '<rect x="30" y="30" width="15" height="13" rx="5"/>' +
          '<rect x="46" y="34" width="15" height="13" rx="5"/>' +
          '<rect x="62" y="38" width="15" height="12" rx="5"/></g>',
    back: '<g>' +
          '<rect x="8" y="42" width="14" height="12" rx="5"/><rect x="24" y="40" width="14" height="12" rx="5"/>' +
          '<rect x="40" y="42" width="14" height="12" rx="5"/><rect x="56" y="40" width="14" height="12" rx="5"/>' +
          '<rect x="72" y="42" width="14" height="12" rx="5"/>' +
          '<path d="M18,40 L14,22 M34,38 L32,18 M50,40 L52,20 M66,38 L70,20" fill="none"/></g>',
    ribs: '<g><path d="M20,20 Q14,44 24,64" fill="none"/><path d="M36,18 Q30,46 40,68" fill="none"/>' +
          '<path d="M52,18 Q46,46 56,68" fill="none"/><path d="M68,20 Q62,44 72,62" fill="none"/></g>',
    pelvis: '<path d="M26,26 Q50,14 72,24 Q80,40 62,46 L58,66 Q40,72 34,54 Q22,44 26,26 Z"/>',
    tail: '<g>' +
          '<circle cx="14" cy="50" r="9"/><circle cx="31" cy="49" r="8"/><circle cx="46" cy="48" r="6.5"/>' +
          '<circle cx="59" cy="47" r="5.5"/><circle cx="70" cy="46" r="4.5"/><circle cx="80" cy="45" r="3.5"/></g>',
    fore: '<g><rect x="26" y="24" width="10" height="34" rx="5" transform="rotate(-14 31 41)"/>' +
          '<rect x="44" y="30" width="9" height="30" rx="4.5" transform="rotate(12 48 45)"/>' +
          '<circle cx="60" cy="66" r="6"/></g>',
    hind: '<g><rect x="24" y="20" width="12" height="36" rx="6" transform="rotate(-8 30 38)"/>' +
          '<rect x="40" y="36" width="10" height="30" rx="5" transform="rotate(10 45 51)"/>' +
          '<path d="M42,66 L70,70" fill="none"/><circle cx="74" cy="70" r="5"/></g>'
  };
  var KINDS = ["skull", "neck", "back", "ribs", "pelvis", "tail", "fore", "hind"];
  var KIND_NAME = {
    skull: "头骨", neck: "颈椎", back: "脊椎", ribs: "肋骨",
    pelvis: "骨盆", tail: "尾椎", fore: "前肢", hind: "后肢"
  };

  /* ---------- 三套布局（每套 8 块的位置/旋转/缩放，坐标是 0-100 × 0-50 的板面）---------- */
  var LAYOUT = {
    theropod: {
      skull: [26, 15, -12, 0.30], neck: [34, 25, 28, 0.20], back: [50, 24, 6, 0.34],
      ribs: [50, 34, 0, 0.30], pelvis: [65, 26, 0, 0.22], tail: [80, 22, -10, 0.28],
      fore: [57, 33, 55, 0.14], hind: [63, 38, 0, 0.24]
    },
    quadruped: {
      skull: [80, 18, 8, 0.26], neck: [68, 20, 0, 0.16], back: [48, 18, 0, 0.34],
      ribs: [48, 28, 0, 0.30], pelvis: [30, 20, 0, 0.20], tail: [16, 21, 4, 0.22],
      fore: [58, 34, 0, 0.20], hind: [32, 34, 0, 0.22]
    },
    sauropod: {
      skull: [18, 11, -6, 0.15], neck: [29, 18, 42, 0.28], back: [48, 24, 0, 0.34],
      ribs: [48, 32, 0, 0.28], pelvis: [63, 26, 0, 0.18], tail: [79, 28, 8, 0.28],
      fore: [40, 36, 0, 0.18], hind: [64, 36, 0, 0.20]
    }
  };

  /* ---------- 五副可挖的标本 ---------- */
  var FOSSILS = [
    { id: "tyranno", lay: "theropod", where: "美国 · 蒙大拿", tip: "霸王龙的牙齿有香蕉那么长，换牙时旧牙会被新牙顶掉。" },
    { id: "tricera", lay: "quadruped", where: "美国 · 怀俄明", tip: "三角龙的头盾其实是脑袋后面多长出来的一大块骨头。" },
    { id: "brachio", lay: "sauropod", where: "美国 · 科罗拉多", tip: "腕龙的前腿比后腿长，站着的时候身体是前高后低的。" },
    { id: "stego", lay: "quadruped", where: "美国 · 科罗拉多", tip: "剑龙的骨板会随着身体长大，不同年龄的骨板形状不一样。" },
    { id: "raptor", lay: "theropod", where: "蒙古 · 戈壁", tip: "迅猛龙的骨头是中空的，和鸟的骨头一样轻。" }
  ];

  function fossilOf(id) {
    for (var i = 0; i < FOSSILS.length; i++) if (FOSSILS[i].id === id) return FOSSILS[i];
    return null;
  }
  function nameOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? d.SPECIES[id].name : id;
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.fossil || typeof s.fossil !== "object") s.fossil = { done: {}, total: 0 };
    if (!s.fossil.done || typeof s.fossil.done !== "object") s.fossil.done = {};
    if (typeof s.fossil.total !== "number") s.fossil.total = Object.keys(s.fossil.done).length;
    return s.fossil;
  }
  function save() { if (S.save) S.save(); }
  function doneCount() { return Object.keys(rec().done).filter(function (k) { return rec().done[k]; }).length; }

  /* ---------- 当前这一局的临时状态（不写存档：刷新就重新拼） ---------- */
  var live = { id: null, placed: {}, sel: null, wrong: 0 };
  /* v144：两个人合作拼（轮流放骨头，不打分不比赛） */
  var fossilDuo = false;

  /* ---------- 界面：标本清单 ---------- */
  function render() {
    var view = $("view");
    if (!view) return;
    var r = rec();
    var done = doneCount();
    var cards = FOSSILS.map(function (f, i) {
      var ok = !!r.done[f.id];
      return '<div class="fossil-row' + (ok ? " is-done" : "") + '" data-id="' + f.id + '">' +
          '<div class="fossil-no">' + (i + 1) + "</div>" +
          '<div class="fossil-meta"><b>' + esc(nameOf(f.id)) + "</b>" +
            '<span>' + esc(f.where) + "</span></div>" +
          '<div class="fossil-state">' + (ok ? "✅ 已拼好" : "🦴 去拼") + "</div>" +
        "</div>";
    }).join("");

    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦴 化石骨骼拼图</h2>" +
          '<div class="sub">把石头里的骨头一块块拼回恐龙身上</div>' +
          '<div class="sub" style="font-size:12px">已拼好 <b style="color:var(--gold)">' + done + " / " + FOSSILS.length + "</b> 副骨架</div>" +
        "</div>" +
        '<div class="card"><div class="fossil-duo-row">' +
          '<button class="fossil-duo-btn' + (fossilDuo ? "" : " on") + '" id="fossilModeSolo">👤 一个人拼</button>' +
          '<button class="fossil-duo-btn' + (fossilDuo ? " on" : "") + '" id="fossilModeDuo">👨‍👩‍👦 两个人合作拼</button>' +
        '</div><div class="sub" style="font-size:12px;margin:6px 0 0">两个人玩：轮流放一块骨头，一起把骨架拼好（不打分、不比赛）。</div>' +
        '</div>' +
        '<div class="card">' + cards + "</div>" +
        '<div class="sub" style="font-size:12px;text-align:center">拼图不排名次也不计时，慢慢拼就好</div>' +
      "</div>";

    var ms = view.querySelector("#fossilModeSolo"), md = view.querySelector("#fossilModeDuo");
    if (ms) ms.addEventListener("click", function () { fossilDuo = false; render(); });
    if (md) md.addEventListener("click", function () { fossilDuo = true; render(); });
    var rows = view.querySelectorAll(".fossil-row");
    Array.prototype.forEach.call(rows, function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        puzzle(el.getAttribute("data-id"));
      });
    });
  }

  /* ---------- 界面：拼图 ---------- */
  function svgPiece(kind, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 100 100" aria-hidden="true">' + BONE[kind] + "</svg>";
  }

  function puzzle(id) {
    var f = fossilOf(id);
    if (!f) { render(); return; }
    var view = $("view");
    if (!view) return;
    var lay = LAYOUT[f.lay];
    live = { id: id, placed: {}, sel: null, duo: fossilDuo, turn: 0 };

    var slotSvg = KINDS.map(function (k) {
      var p = lay[k];
      if (!p) return "";
      return '<g class="fossil-slot" data-kind="' + k + '" transform="translate(' + p[0] + "," + p[1] +
        ") rotate(" + p[2] + ") scale(" + p[3] + ') translate(-50,-50)">' +
        BONE[k] + "</g>";
    }).join("");

    var tray = KINDS.slice().sort().map(function (k) {
      return '<button class="fossil-piece" data-kind="' + k + '" aria-label="' + KIND_NAME[k] + '">' +
        svgPiece(k) + "</button>";
    }).join("");

    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦴 " + esc(nameOf(id)) + "</h2>" +
          '<div class="sub">挖掘现场：' + esc(f.where) + "</div>" +
          '<div class="sub" style="font-size:12px">点一块骨头，再点骨架上的虚线位置</div>' +
          (fossilDuo ? '<div class="fossil-turn" id="fossilTurn">轮到 🐣 玩家1 放一块骨头</div>' : "") +
        "</div>" +
        '<div class="fossil-board-wrap">' +
          '<svg class="fossil-board" id="fossilBoard" viewBox="0 0 100 50">' + slotSvg + "</svg>" +
          '<div class="fossil-dust"></div>' +
        "</div>" +
        '<div class="fossil-tray" id="fossilTray">' + tray + "</div>" +
        '<div class="fossil-bar"><span id="fossilCount">0</span> / ' + KINDS.length + " 块</div>" +
        '<div id="fossilResult"></div>' +
        '<button class="btn ghost block" id="fossilBack" style="margin-top:8px">← 换个骨架</button>' +
      "</div>";

    var back = view.querySelector("#fossilBack");
    if (back) back.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });

    /* 逐块挂监听：测试桩不冒泡，只有委托监听会漏事件；
     * 真机上也更稳（SVG 里的 <path> 点击目标可能是路径本身）。 */
    var slotEls = view.querySelectorAll(".fossil-slot");
    Array.prototype.forEach.call(slotEls, function (el) {
      el.addEventListener("click", function () { tryPlace(el.getAttribute("data-kind"), el); });
    });
    var pieceEls = view.querySelectorAll(".fossil-piece");
    Array.prototype.forEach.call(pieceEls, function (el) {
      el.addEventListener("click", function () { selectPiece(el); });
    });
    var trayEl = view.querySelector("#fossilTray");
    if (trayEl) trayEl.addEventListener("click", function (e) {
      var btn = closest(e.target, ".fossil-piece");
      if (btn) selectPiece(btn);
    });
  }

  /* 桩里没有 Element.closest，自己往上找 */
  function closest(el, sel) {
    var cls = sel.replace(".", "");
    while (el) {
      if (el.classList && el.classList.contains(cls)) return el;
      el = el.parentNode;
    }
    return null;
  }

  function selectPiece(btn) {
    var kind = btn.getAttribute("data-kind");
    live.sel = kind;
    var tray = $("fossilTray");
    if (tray) {
      var all = tray.querySelectorAll(".fossil-piece");
      Array.prototype.forEach.call(all, function (el) {
        if (el === btn) el.classList.add("sel");
        else el.classList.remove("sel");
      });
    }
    if (window.SFX) SFX.click();
  }

  function tryPlace(kind, slotEl) {
    if (!live.sel) {
      if (App) App.toast("先在下面点一块骨头，再点这里");
      return;
    }
    if (live.placed[kind]) {
      if (App) App.toast("这块骨头已经拼上去了");
      return;
    }
    if (kind !== live.sel) {
      // 放错：只弹一下，不扣分
      slotEl.classList.remove("shake");
      void slotEl.offsetWidth;
      slotEl.classList.add("shake");
      if (App) App.toast("这块对不上 —— 再看看它的形状？");
      if (window.SFX) SFX.click();
      return;
    }
    // 放对：槽位填上这块骨头，筐里取走
    live.placed[kind] = true;
    var clone = null;
    try {
      var ns = "http://www.w3.org/2000/svg";
      clone = slotEl.ownerDocument.createElementNS(ns, "g");
      clone.setAttribute("class", "fossil-fill");
      clone.setAttribute("transform", slotEl.getAttribute("transform"));
      clone.innerHTML = BONE[kind];
    } catch (e) { clone = null; }
    if (clone && slotEl.parentNode) slotEl.parentNode.appendChild(clone);
    slotEl.classList.add("is-filled");
    slotEl.style.opacity = "0";

    var tray = $("fossilTray");
    if (tray) {
      var piece = tray.querySelector('.fossil-piece[data-kind="' + kind + '"]');
      if (piece) piece.parentNode.removeChild(piece);
    }
    live.sel = null;
    if (window.SFX) SFX.win();

    var placedN = Object.keys(live.placed).length;
    var cnt = $("fossilCount");
    if (cnt) cnt.textContent = String(placedN);
    if (live.duo) {
      live.turn = 1 - live.turn;
      var ft = $("fossilTurn");
      if (ft) ft.textContent = "轮到 " + (live.turn === 0 ? "🐣 玩家1" : "🦖 玩家2") + " 放一块骨头";
    }
    if (placedN >= KINDS.length) finish();
  }

  function finish() {
    var f = fossilOf(live.id);
    if (!f) return;
    var r = rec();
    var first = !r.done[f.id];
    r.done[f.id] = true;
    r.total = doneCount();
    /* 骨架拼图没有答题，但拼完算一次练习：记入学科统计与「今日答对」（不发额外星） */
    if (S.recordAnswer) S.recordAnswer("fossil", true, true);
    var award = 0, msgs = [];
    if (first) { award += 2; msgs.push("🦴 拼好了「" + nameOf(f.id) + "」+2 ⭐"); }
    if (first && r.total >= FOSSILS.length) { award += 5; msgs.push("🎖️ 五副骨架全部拼好 +5 ⭐"); }
    if (award) S.grantStars(award);
    if (award && S.addXP) S.addXP(award * 3);
    save();

    var host = $("fossilResult");
    if (!host) return;
    host.innerHTML =
      '<div class="card fossil-done">' +
        '<div class="fossil-revive" id="fossilRevive"></div>' +
        '<div class="fossil-done-title">🎉 骨架拼好了！</div>' +
        '<div class="fossil-done-sub">' + esc(nameOf(f.id)) + " 从石头里「复活」了</div>" +
        '<div class="fossil-tip">💡 ' + esc(f.tip) + "</div>" +
        (award ? '<div class="ol-award">' + msgs.map(esc).join("<br>") + "</div>" : "") +
        '<button class="btn green" id="fossilNext">再拼一副 ▶</button>' +
      "</div>";

    var box = $("fossilRevive");
    if (box && window.Dino && window.Dino.mount) {
      var tier = 1;
      var d = DATA();
      if (d && d.SPECIES && d.SPECIES[f.id]) tier = d.SPECIES[f.id].tier || 1;
      try { window.Dino.mount(box, { spec: f.id, tier: tier, stage: 2, interactive: false, portrait: true }); } catch (e) {}
    }
    var nb = $("fossilNext");
    if (nb) nb.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var next = null;
      for (var i = 0; i < FOSSILS.length; i++) {
        var k = (FOSSILS.indexOf(f) + 1 + i) % FOSSILS.length;
        if (!rec().done[FOSSILS[k].id]) { next = FOSSILS[k].id; break; }
      }
      if (next) puzzle(next); else render();
    });
    if (App && msgs.length) App.toast(msgs.join(" "));
  }

  var API = {
    render: render, setApp: setApp, puzzle: puzzle,
    /* 测试出口 */
    _fossils: FOSSILS,
    _kinds: KINDS,
    _layout: LAYOUT,
    _bone: BONE,
    _setDuo: function (v) { fossilDuo = !!v; },
    _rec: rec,
    _live: function () { return live; }
  };
  if (typeof window !== "undefined") window.Fossil = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
