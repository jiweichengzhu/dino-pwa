/* ===== 大吃小：数字猎场（v57）=====
 * 玩法：你的恐龙有一个"力量值"，吃掉力量比自己小的恐龙，力量就加上对方的数。
 *      力量相同的恐龙头碰头时结果不确定（平局 / 惨胜 / 同归于尽），
 *      宝箱里的装备只在局内给你加力量 —— 加的过程会慢慢算给你看：5 + 10 = 15。
 *
 * 为什么这样设计：
 *   - 每一步都是一道加法题，而且是"为了打过一个更大的对手"才算的，不是空算
 *   - 先看清数字大小再动手：打不过的会被挡住，并告诉你差多少
 *   - 平局的三种结果都是真的，能接受"有时候只能得到一半"
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function DATA() { return (typeof window !== "undefined" && window.DATA) ? window.DATA : null; }
  function nameOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? d.SPECIES[id].name : id;
  }
  function tierOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? (d.SPECIES[id].tier || 1) : 1;
  }

  /* ---------- 三关 ----------
   * 每一关都保证"顺着吃 + 开宝箱"能打到首领，但顺序不同会差很多。
   */
  var LEVELS = [
    {
      id: 1, name: "小山谷", start: 5, boss: 20,
      prey: [
        { id: "proto", n: 2 }, { id: "psittaco", n: 3 }, { id: "oviraptor", n: 4 },
        { id: "dromaeo", n: 7 }, { id: "deinonych", n: 9 }, { id: "raptor", n: 14 }
      ],
      boxes: [6, 10],
      hint: "先从最小的一只开始吃 —— 注意有跟你一样大的"
    },
    {
      id: 2, name: "红岩谷", start: 8, boss: 32,
      prey: [
        { id: "proto", n: 3 }, { id: "dilopho", n: 5 }, { id: "cerato", n: 6 },
        { id: "allosaur", n: 11 }, { id: "utahraptor", n: 13 }, { id: "torvo", n: 20 }
      ],
      boxes: [7, 12],
      hint: "8 + 3 正好等于 11 那只，别手欠"
    },
    {
      id: 3, name: "巨兽荒原", start: 10, boss: 45,
      prey: [
        { id: "compsognath", n: 4 }, { id: "dromaeo", n: 14 }, { id: "cerato", n: 7 }, { id: "dilopho", n: 9 },
        { id: "gorgosaur", n: 15 }, { id: "tarbosaur", n: 18 }, { id: "mapusaur", n: 25 },
        { id: "spino", n: 30 }
      ],
      boxes: [9, 14, 20],
      hint: "10 + 4 正好等于 14 那只，想清楚再碰"
    }
  ];

  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return null;
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.eatgame || typeof s.eatgame !== "object") s.eatgame = { cleared: {}, plays: 0 };
    if (!s.eatgame.cleared || typeof s.eatgame.cleared !== "object") s.eatgame.cleared = {};
    if (typeof s.eatgame.plays !== "number") s.eatgame.plays = 0;
    return s.eatgame;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 一局的状态（不写存档：输了就重来） ---------- */
  var live = null;   // {level, power, hp, left:{}, boxes:[], over, busy}

  function startLevel(id) {
    var lv = levelOf(id);
    if (!lv) return;
    live = {
      level: lv, power: lv.start, hp: 100, over: false, busy: false,
      prey: lv.prey.map(function (p, i) { return { key: "p" + i, id: p.id, n: p.n, alive: true }; }),
      boxes: lv.boxes.map(function (b, i) { return { key: "b" + i, add: b, alive: true }; }),
      bossAlive: true, eaten: 0
    };
    render();
  }

  /* ---------- 判定 ---------- */
  /* 平局的三种结果：平局（各掉一半血，对方跑掉）/ 惨胜（赢了但只剩一丝血）/ 同归于尽 */
  var EQUAL = [
    { k: "draw", w: 45, text: "两边都受了伤，它跑掉了 —— 你也掉了一半血" },
    { k: "narrow", w: 30, text: "你赢了，但只剩下一丝力气（血量 10%）" },
    { k: "doom", w: 25, text: "两边都倒下了……这一局结束了" }
  ];
  function pickEqual(rnd) {
    var r = typeof rnd === "function" ? rnd() : Math.random();
    var acc = 0;
    for (var i = 0; i < EQUAL.length; i++) { acc += EQUAL[i].w / 100; if (r < acc) return EQUAL[i]; }
    return EQUAL[EQUAL.length - 1];
  }

  /* ---------- 界面 ---------- */
  function creatureCard(p, idx) {
    return '<button class="eg-card" data-kind="prey" data-key="' + p.key + '">' +
        '<div class="eg-art" id="egArt_' + p.key + '"></div>' +
        '<div class="eg-num">' + p.n + "</div>" +
        '<div class="eg-name">' + esc(nameOf(p.id)) + "</div>" +
      "</button>";
  }
  function boxCard(b) {
    return '<button class="eg-card eg-box" data-kind="box" data-key="' + b.key + '">' +
        '<div class="eg-box-art">🎁</div>' +
        '<div class="eg-num eg-num-box">+' + b.add + "</div>" +
        '<div class="eg-name">宝箱</div>' +
      "</button>";
  }

  function render() {
    var view = $("view");
    if (!view || !live) return;
    var lv = live.level;
    var cards = live.prey.filter(function (p) { return p.alive; }).map(creatureCard).join("") +
      live.boxes.filter(function (b) { return b.alive; }).map(boxCard).join("");
    var bossCard = live.bossAlive ?
      '<button class="eg-card eg-boss" data-kind="boss" data-key="boss">' +
        '<div class="eg-art" id="egArt_boss"></div>' +
        '<div class="eg-num">' + lv.boss + "</div>" +
        '<div class="eg-name">首领</div>' +
      "</button>" : "";

    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦖 大吃小</h2>" +
          '<div class="sub" style="font-size:11px">第 ' + lv.id + " 关 · " + esc(lv.name) + " · " + esc(lv.hint) + "</div>" +
          '<div class="eg-hud">' +
            '<div class="eg-hud-item"><span>力量</span><b id="egPower">' + live.power + "</b></div>" +
            '<div class="eg-hud-item"><span>血量</span><b id="egHp">' + live.hp + "%</b></div>" +
            '<div class="eg-hud-item"><span>吃掉</span><b id="egEaten">' + live.eaten + "</b></div>" +
          "</div>" +
          '<div class="eg-hpbar"><i id="egHpBar" style="width:' + live.hp + '%"></i></div>' +
        "</div>" +
        '<div class="eg-grid" id="egGrid">' + cards + "</div>" +
        (bossCard ? '<div class="eg-boss-row">' + bossCard + "</div>" : "") +
        '<div id="egStage"></div>' +
        '<div class="eg-tip" id="egTip">力量比对方大就能吃掉它；一样大就有危险。</div>' +
        '<button class="btn ghost block" id="egBack" style="margin-top:8px">← 退出这一关</button>' +
      "</div>";

    // 卡片上的恐龙形象
    var all = live.prey.filter(function (p) { return p.alive; });
    all.forEach(function (p) {
      var box = view.querySelector("#egArt_" + p.key);
      if (box && window.Dino && window.Dino.mount) {
        try { window.Dino.mount(box, { spec: p.id, tier: tierOf(p.id), stage: 2, interactive: false, animate: false, portrait: true }); } catch (e) {}
      }
    });
    if (live.bossAlive) {
      var bb = view.querySelector("#egArt_boss");
      if (bb && window.Dino && window.Dino.mount) {
        try { window.Dino.mount(bb, { spec: "tyranno", tier: 4, stage: 2, interactive: false, animate: false, portrait: true }); } catch (e) {}
      }
    }

    var grid = view.querySelector("#egGrid");
    if (grid) {
      Array.prototype.forEach.call(grid.querySelectorAll(".eg-card"), function (el) {
        el.addEventListener("click", function () {
          onPick(el.getAttribute("data-kind"), el.getAttribute("data-key"));
        });
      });
    }
    var bossEl = view.querySelector(".eg-boss");
    if (bossEl) bossEl.addEventListener("click", function () { onPick("boss", "boss"); });
    var back = view.querySelector("#egBack");
    if (back) back.addEventListener("click", function () { if (window.SFX) SFX.click(); renderList(); });
  }

  /* 关卡列表 */
  function renderList() {
    var view = $("view");
    if (!view) return;
    live = null;
    var r = rec();
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦖 大吃小</h2>" +
          '<div class="sub">吃掉比自己小的恐龙，力量就变大；力量一样大时，谁赢不好说</div>' +
          '<div class="sub" style="font-size:11px">已通关 <b style="color:var(--gold)">' +
            Object.keys(r.cleared).filter(function (k) { return r.cleared[k]; }).length + " / " + LEVELS.length + "</b> 关</div>" +
        "</div>" +
        '<div class="card">' +
          LEVELS.map(function (lv) {
            var ok = !!r.cleared[lv.id];
            return '<div class="eg-lv" data-id="' + lv.id + '">' +
              '<div class="eg-lv-no">' + lv.id + "</div>" +
              '<div class="eg-lv-meta"><b>' + esc(lv.name) + "</b><span>起始力量 " + lv.start + " · 首领 " + lv.boss + "</span></div>" +
              '<div class="eg-lv-state">' + (ok ? "✅ 已通关" : "去挑战") + "</div>" +
            "</div>";
          }).join("") +
        "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">宝箱里的装备只在这一局里有用</div>' +
      "</div>";
    var rows = view.querySelectorAll(".eg-lv");
    Array.prototype.forEach.call(rows, function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        startLevel(parseInt(el.getAttribute("data-id"), 10));
      });
    });
  }

  /* ---------- 算式演示：一步一步算给孩子看 ---------- */
  function showEquation(a, b, then) {
    var stage = $("egStage");
    if (!stage) { then(a + b); return; }
    stage.innerHTML =
      '<div class="eg-eq">' +
        '<b class="eg-a">' + a + "</b>" +
        '<span class="eg-op">+</span>' +
        '<b class="eg-b">' + b + "</b>" +
        '<span class="eg-op">=</span>' +
        '<b class="eg-res">?</b>' +
      "</div>" +
      '<div class="eg-eq-note">先有 ' + a + "，再加上 " + b + " 点力量</div>";
    var res = stage.querySelector(".eg-res");
    var note = stage.querySelector(".eg-eq-note");
    if (note) note.textContent = "";
    var t = 0;
    setTimeout(function () {
      if (note) note.textContent = a + " 加上 " + b + " 点力量…";
    }, 520);
    t = 1100;
    setTimeout(function () {
      if (res) res.textContent = String(a + b);
      if (res) res.classList.add("is-in");
      if (note) note.textContent = a + " + " + b + " = " + (a + b) + " 点力量！";
      if (window.SFX) SFX.win();
    }, t);
    setTimeout(function () { then(a + b); }, t + 900);
  }

  /* ---------- 点一张卡 ---------- */
  function onPick(kind, key) {
    if (!live || live.busy || live.over) return;
    var lv = live.level;
    var tip = $("egTip");

    if (kind === "box") {
      var box = null;
      for (var i = 0; i < live.boxes.length; i++) if (live.boxes[i].key === key && live.boxes[i].alive) box = live.boxes[i];
      if (!box) return;
      live.busy = true;
      box.alive = false;
      var add = box.add;
      if (window.SFX) SFX.click();
      showEquation(live.power, add, function (sum) {
        live.power = sum;
        live.busy = false;
        render();
        var t2 = $("egTip");
        if (t2) t2.textContent = "拿到装备：力量 " + (sum - add) + " → " + sum;
      });
      return;
    }

    var target = null, isBoss = kind === "boss";
    if (isBoss) {
      if (!live.bossAlive) return;
      target = { n: lv.boss, name: "首领" };
    } else {
      for (var j = 0; j < live.prey.length; j++) if (live.prey[j].key === key && live.prey[j].alive) target = live.prey[j];
      if (!target) return;
      target.name = nameOf(target.id);
    }

    // 打不过：挡住，并告诉你差多少
    if (live.power < target.n) {
      if (tip) tip.textContent = "打不过：" + target.name + " 有 " + target.n + " 点力量，你只有 " +
        live.power + " 点，还差 " + (target.n - live.power) + " 点。先吃点小的或找宝箱。";
      if (window.SFX) SFX.click();
      return;
    }

    // 吃掉
    if (live.power > target.n) {
      live.busy = true;
      var gain = target.n;
      if (window.SFX) SFX.click();
      showEquation(live.power, gain, function (sum) {
        live.power = sum;
        live.eaten += 1;
        if (isBoss) live.bossAlive = false;
        else {
          for (var k = 0; k < live.prey.length; k++) if (live.prey[k].key === key) live.prey[k].alive = false;
        }
        live.busy = false;
        if (win()) return;
        render();
        var t3 = $("egTip");
        if (t3) t3.textContent = "吃掉了 " + target.name + "，力量 " + (sum - gain) + " + " + gain + " = " + sum;
      });
      return;
    }

    // 力量一样：三种结果
    live.busy = true;
    var out = pickEqual(window.__egRng || null);
    if (window.SFX) SFX.click();
    var stage = $("egStage");
    if (stage) stage.innerHTML = '<div class="eg-eq"><b class="eg-a">' + live.power + '</b><span class="eg-op">=</span><b class="eg-b">' +
      target.n + '</b><span class="eg-op">?</span><b class="eg-res">?</b></div>' +
      '<div class="eg-eq-note">力量一样大 —— 结果不好说…</div>';

    setTimeout(function () {
      if (out.k === "draw") {
        // 平局：两边都伤了，它退走但还在（下次还能再来一次）
        live.hp = Math.max(10, Math.round(live.hp / 2));
      } else if (out.k === "narrow") {
        // 惨胜：打赢了，但只剩一丝血
        live.hp = 10;
        removeTarget(isBoss, key);
        if (isBoss) live.pendingWin = true;
      } else {
        live.over = true;
      }
      live.busy = false;
      // 血量立刻反映到界面上，不然孩子看不到自己掉了血
      var hpEl = $("egHp"), hpBar = $("egHpBar");
      if (hpEl) hpEl.textContent = live.hp + "%";
      if (hpBar) hpBar.style.width = live.hp + "%";
      if (window.SFX) out.k === "doom" ? SFX.click() : SFX.win();
      showOutcome(out, target);
    }, 900);
  }

  function removeTarget(isBoss, key) {
    if (isBoss) { live.bossAlive = false; return; }
    for (var k = 0; k < live.prey.length; k++) if (live.prey[k].key === key) live.prey[k].alive = false;
  }

  function showOutcome(out, target) {
    var stage = $("egStage");
    if (stage) {
      stage.innerHTML = '<div class="eg-out eg-out-' + out.k + '">' +
        '<div class="eg-out-t">' + (out.k === "draw" ? "平局" : out.k === "narrow" ? "惨胜" : "同归于尽") + "</div>" +
        '<div class="eg-out-s">' + esc(out.text) + "</div>" +
        (out.k === "doom" ? '<button class="btn green" id="egRestart">重来这一关</button>'
                           : '<button class="btn green" id="egNext">继续 ▶</button>') +
        "</div>";
    }
    var next = $("egNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live && live.pendingWin && win()) return;   // 惨胜打掉的是首领 → 直接结算
      render();
    });
    var re = $("egRestart");
    if (re) re.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var r = rec();
      r.plays = (r.plays || 0) + 1;
      save();
      startLevel(live.level.id);
    });
  }

  /* 胜利结算 */
  function win() {
    var lv = live.level;
    if (live.bossAlive) return false;
    live.over = true;
    var r = rec();
    var first = !r.cleared[lv.id];
    r.cleared[lv.id] = true;
    var award = 0, msgs = [];
    if (first) { award += 2; msgs.push("🏁 通关第 " + lv.id + " 关 +2 ⭐"); }
    var all = LEVELS.every(function (x) { return r.cleared[x.id]; });
    if (first && all) { award += 5; msgs.push("🎖️ 三关全部通关 +5 ⭐"); }
    if (award && S.state) S.state.stars = (S.state.stars || 0) + award;
    if (award && S.addXP) S.addXP(award * 3);
    save();

    var view = $("view");
    if (!view) return true;
    view.innerHTML =
      '<div class="view"><div class="card eg-win">' +
        '<div class="eg-win-t">🏆 通关了！</div>' +
        '<div class="eg-win-s">最终力量 ' + live.power + " · 血量 " + live.hp + "% · 吃掉 " + live.eaten + " 只</div>" +
        (msgs.length ? '<div class="ol-award">' + msgs.map(esc).join("<br>") + "</div>" : "") +
        '<button class="btn green" id="egAgain">下一关 ▶</button>' +
        '<button class="btn ghost block" id="egHome" style="margin-top:8px">返回关卡列表</button>' +
      "</div></div>";
    var again = $("egAgain");
    if (again) again.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var nextLv = levelOf(lv.id + 1);
      if (nextLv) startLevel(nextLv.id); else renderList();
    });
    var home = $("egHome");
    if (home) home.addEventListener("click", function () { if (window.SFX) SFX.click(); renderList(); });
    if (App && msgs.length) App.toast(msgs.join(" "));
    if (window.SFX) SFX.win();
    return true;
  }

  var API = {
    render: render, list: renderList, setApp: setApp,
    _levels: LEVELS,
    _start: startLevel,
    _live: function () { return live; },
    _pick: onPick,
    _equal: EQUAL,
    _pickEqual: pickEqual,
    _rec: rec
  };
  if (typeof window !== "undefined") window.EatGame = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
