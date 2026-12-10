/* ===== 小岛漫游 v3（超大地图 / 草地·泥地·丛林·湖泊 / 低概率宝箱 / 遭遇战斗）=====
 * - 9000×9000 大地图，镜头跟随，右上小地图
 * - 地图分为草地 / 泥地 / 丛林 / 湖泊等区域，植被与岩石随区域分布
 * - 大部分是野生恐龙（走近答题战斗），少概率刷新宝箱（蛋/装扮/装备/星星）
 * - 战斗胜利后该野生恐龙消失；逃跑/失败会保留，但会短暂冷却避免立刻重复触发
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, App = null, Dino = window.Dino;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

  var MAP_W = 9000, MAP_H = 9000;
  var PLAN_POOL = ["ther", "rapt", "cera", "steg", "anky", "saur", "pter", "spin"];
  var WILD_NAMES = ["小野龙", "蹦蹦龙", "淘气龙", "咕噜龙", "团子龙", "阿呆龙", "花斑龙", "尖角龙", "长尾龙", "圆耳龙"];
  var TREE_ICONS = ["🌳", "🌴", "🌲", "🌿", "🌺", "🌼", "🍀", "🌾"];
  var ROCK_ICONS = ["🪨", "⛰️", "🦴", "🪵"];
  var STRUCTURES = [
    { icon: "🏠", name: "恐龙小屋" }, { icon: "⛺", name: "露营营地" },
    { icon: "🏛️", name: "远古遗迹" }, { icon: "🗿", name: "神秘石像" },
    { icon: "🛖", name: "部落帐篷" }, { icon: "🗼", name: "瞭望哨塔" },
    { icon: "⛲", name: "森林喷泉" }, { icon: "🏕️", name: "探险营地" }
  ];
  var MM_BASE_RANGE = 1400; // 小地图基础范围（±1400）
  /* 队伍里有嗅探专长（翼龙/盗龙/棘龙）时视野扩大 60% */
  function mmRange() {
    var ex = (S && S.expertiseSet) ? S.expertiseSet() : null;
    return MM_BASE_RANGE * (ex && ex.sniff ? 1.6 : 1);
  }

  /* v34：地形 → 物种生态位（不同 biome 出不同物种） */
  var BIOME_PLANS = {
    jungle: ["rapt", "pter"],
    lake: ["saur", "pter"],
    mud: ["ther", "anky"],
    sand: ["steg", "anky"],
    flower: ["saur", "cera"],
    grass: ["ther", "rapt", "steg", "saur"]
  };
  var BIOME_NAMES = { jungle: "丛林", lake: "湖边", mud: "泥地", sand: "沙地", flower: "花田", grass: "草地" };

  var G = null;
  var keys = {};
  var rafId = null, loopTimer = null, chestTimer = null, wildTimer = null;
  var uid = 1;

  /* ---------- v33：操控升级 ----------
   * 摇杆（力度决定快慢）+ 点地行走（自动走过去）+ 靠近才亮的互动按钮 + 阶段速度差
   */
  var BASE_SPEED = 360;                 // 成年形态的基础速度 px/s
  var STAGE_SPEED = [0.6, 0.8, 1.0, 1.24, 1.38]; // 蛋 / 幼年 / 成年 / 机甲 / 究极
  var stick = { active: false, x: 0, y: 0, mag: 0 };
  var bindPointerMove = null, bindPointerUp = null;
  var actionShown = null;

  function stageSpeed() {
    try {
      var st = (S.getActive() && S.getActive().stage) || 0;
      st = Math.max(0, Math.min(STAGE_SPEED.length - 1, st | 0));
      return STAGE_SPEED[st] || 1;
    } catch (e) { return 1; }
  }
  function distTo(x, y) {
    var dx = x - G.px, dy = y - G.py;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function sprite(plan) {
    try {
      var imgs = window.SPRITE_DATA && window.SPRITE_DATA.images;
      return (imgs && (imgs["cute_" + plan] || imgs["cute_ther"])) || "";
    } catch (e) { return ""; }
  }
  /* 玩家：该物种自己的 Q 版可爱图（回退骨架 Q 版） */
  function playerSprite() {
    try {
      var imgs = window.SPRITE_DATA && window.SPRITE_DATA.images;
      var a = S.getActive();
      /* 小岛上也按孩子选的形象画（蛋阶段没有小岛图，就还是成年图） */
      var SUF = ["egg", "juvenile", "adult", "mecha", "ultimate"];
      var st = S.shownStage ? S.shownStage(a) : (a && a.stage) || 2;
      var stageKey = st > 0 ? "cute_sp_" + a.id + "_" + (SUF[st] || "adult") : "";
      return (imgs && ((stageKey && imgs[stageKey]) || imgs["cute_sp_" + a.id] || imgs["cute_" + activePlan()])) || "";
    } catch (e) { return ""; }
  }
  /* 野生敌人：原来那张写实骨架图（不再用 Q 版） */
  function wildSprite(plan) {
    try {
      var imgs = window.SPRITE_DATA && window.SPRITE_DATA.images;
      return (imgs && (imgs[plan + "_adult"] || imgs["cute_" + plan])) || "";
    } catch (e) { return ""; }
  }
  /* 该坐标属于哪个地形（取包含它且面积最大的区域） */
  function biomeAt(x, y) {
    var hit = "grass", area = 0;
    if (!G || !G.biomes) return hit;
    for (var i = 0; i < G.biomes.length; i++) {
      var b = G.biomes[i];
      if (!b || !b.w || !b.h) continue;
      if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2) {
        var a = b.w * b.h;
        if (a >= area) { area = a; hit = b.kind; }
      }
    }
    return hit;
  }
  /* 按地形挑一个物种：优先挑还没驯服过的 */
  function speciesForBiome(kind) {
    var plans = BIOME_PLANS[kind] || BIOME_PLANS.grass;
    var pool = (D.SPECIES_LIST || []).filter(function (id) {
      var sp = D.SPECIES[id];
      return sp && plans.indexOf(sp.plan) >= 0;
    });
    if (!pool.length) pool = (D.SPECIES_LIST || []).slice();
    var fresh = pool.filter(function (id) { return !S.isCaught(id); });
    if (fresh.length) pool = fresh;
    if (!pool.length) return null;
    return pool[rnd(0, pool.length - 1)];
  }
  function speciesSprite(id) {
    try {
      var imgs = window.SPRITE_DATA && window.SPRITE_DATA.images;
      var sp = D.SPECIES[id];
      return (imgs && (imgs["cute_sp_" + id] || imgs["cute_" + (sp && sp.plan)])) || "";
    } catch (e) { return ""; }
  }

  function activePlan() {
    var a = S.getActive();
    var spec = D.SPECIES[a.id];
    return spec ? spec.plan : "ther";
  }

  /* ---------- 环境生成：草地 + 泥地 + 丛林 + 湖泊 ---------- */
  function buildWorld() {
    G.biomes = [];
    // 大区域
    var big = [
      { kind: "lake", x: 900, y: 5600, w: 2500, h: 1700 },
      { kind: "lake", x: 6100, y: 1400, w: 2000, h: 1500 },
      { kind: "jungle", x: 900, y: 900, w: 2300, h: 2000 },
      { kind: "jungle", x: 5900, y: 5700, w: 2400, h: 2000 },
      { kind: "mud", x: 3800, y: 900, w: 2100, h: 1600 },
      { kind: "mud", x: 1200, y: 3500, w: 1900, h: 1500 },
      { kind: "mud", x: 6400, y: 3800, w: 1800, h: 1400 },
      { kind: "sand", x: 3800, y: 3900, w: 1700, h: 1200 },
      { kind: "flower", x: 3900, y: 6600, w: 1700, h: 1200 }
    ];
    big.forEach(function (b) { G.biomes.push(Object.assign({ rot: rnd(-12, 12), opacity: 0.55 }, b)); });
    for (var i = 0; i < 34; i++) {
      G.biomes.push({
        kind: ["grass", "lake", "jungle", "mud", "flower", "sand"][rnd(0, 5)],
        x: rnd(200, MAP_W - 200), y: rnd(200, MAP_H - 200),
        w: rnd(500, 1400), h: rnd(400, 1000), rot: rnd(-20, 20), opacity: 0.35
      });
    }

    G.decos = [];
    // 普通植被：约 300 个
    for (var d = 0; d < 300; d++) {
      G.decos.push({ icon: TREE_ICONS[rnd(0, TREE_ICONS.length - 1)], x: rnd(40, MAP_W - 40), y: rnd(40, MAP_H - 40), size: rnd(20, 40) });
    }
    // 丛林区加密树木
    big.filter(function (b) { return b.kind === "jungle"; }).forEach(function (b) {
      for (var j = 0; j < 70; j++) {
        G.decos.push({ icon: TREE_ICONS[rnd(0, 3)], x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y + rnd(-b.h / 2, b.h / 2), size: rnd(22, 42) });
      }
    });
    // 泥地/沙地散落岩石与骨头
    big.filter(function (b) { return b.kind === "mud" || b.kind === "sand"; }).forEach(function (b) {
      for (var k = 0; k < 26; k++) {
        G.decos.push({ icon: ROCK_ICONS[rnd(0, ROCK_ICONS.length - 1)], x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y + rnd(-b.h / 2, b.h / 2), size: rnd(16, 32) });
      }
    });
    // 湖泊边加芦苇/石头
    big.filter(function (b) { return b.kind === "lake"; }).forEach(function (b) {
      for (var m = 0; m < 26; m++) {
        G.decos.push({ icon: ["🌾", "🪨", "🍀"][rnd(0, 2)], x: b.x + rnd(-b.w / 2, b.w / 2), y: b.y + rnd(-b.h / 2, b.h / 2), size: rnd(18, 30) });
      }
    });
    // 起点周围清空
    G.decos = G.decos.filter(function (x) { return Math.abs(x.x - G.px) > 320 || Math.abs(x.y - G.py) > 320; });
  }

  function biomeHTML(b) {
    return '<div class="isl-biome ' + b.kind + '" style="left:' + b.x + "px;top:" + b.y + "px;width:" + b.w + "px;height:" + b.h +
      "px;opacity:" + (b.opacity || 0.4) + ";border-radius:" + rnd(28, 52) + "% " + rnd(28, 52) + "% " + rnd(28, 52) + "% " + rnd(28, 52) +
      "%;transform:translate(-50%,-50%) rotate(" + b.rot + 'deg)"></div>';
  }
  function decoHTML(d) {
    return '<div class="isl-deco" style="left:' + d.x + "px;top:" + d.y + "px;font-size:" + d.size + 'px">' + d.icon + "</div>";
  }
  function wildHTML(w) {
    var img = wildSprite(w.plan);
    return '<div class="isl-wild' + (w.tired ? " tired" : "") + '" data-wild="' + w.id + '" style="left:' + w.x + "px;top:" + w.y + 'px">' +
      (img ? '<img class="isl-sprite" src="' + img + '" alt="">' : "🦖") +
      '<div class="isl-name">' + esc(w.name) + "</div>" +
    "</div>";
  }
  function itemHTML(it, i) {
    return '<div class="isl-item' + (it.rare ? " rare" : "") + '" data-item="' + (it.id != null ? it.id : i) + '" style="left:' + it.x + "px;top:" + it.y + 'px">' +
      (it.rare ? "🎁" : "⭐") + "</div>";
  }
  function chestHTML(c, i) {
    return '<div class="isl-chest" data-chest="' + i + '" style="left:' + c.x + "px;top:" + c.y + 'px">🎁</div>';
  }
  function fossilHTML(f) {
    return '<div class="isl-fossil" data-fossil="' + f.id + '" style="left:' + f.x + "px;top:" + f.y + 'px">🦴</div>';
  }
  function followerHTML(id, i) {
    var img = speciesSprite(id);
    var f = (G.follow && G.follow[i]) || { x: G.px - 46 * (i + 1), y: G.py + 16 };
    return '<div class="isl-follow" data-follow="' + i + '" style="left:' + f.x + "px;top:" + f.y + 'px">' +
      (img ? '<img class="isl-sprite" src="' + img + '" alt="">' : "🦖") + "</div>";
  }
  function buildingHTML(b, i) {
    return '<div class="isl-building' + (b.visited ? " visited" : "") + '" data-b="' + i + '" style="left:' + b.x + "px;top:" + b.y + 'px">' +
      '<div class="isl-building-icon">' + b.icon + "</div>" +
      '<div class="isl-building-name">' + esc(b.name) + "</div>" +
    "</div>";
  }

  /* 队伍专长徽章：让「带谁出门」的效果在界面上看得见 */
  function partyBadges() {
    var ex = (S && S.expertiseSet) ? S.expertiseSet() : null;
    if (!ex || !D.EXPERTISE) return "";
    var out = [];
    ["sniff", "dig", "soothe"].forEach(function (k) {
      if (ex[k]) out.push('<span class="isl-ex isl-ex-' + k + '" title="' + esc(D.EXPERTISE[k].desc) + '">' + D.EXPERTISE[k].icon + "</span>");
    });
    return out.join("");
  }

  function render() {
    var view = document.getElementById("view");
    var av = playerSprite();
    var party = S.partyList();
    G.follow = party.map(function (id, i) { return { x: G.px - 46 * (i + 1), y: G.py + 16 }; });
    view.innerHTML =
      '<div class="view isl-view">' +
      '<div class="isl-hud">' +
        '<div class="isl-hud-txt">🏝️ 小岛漫游 · 击败 <b id="islCount">' + G.collected + '</b> · 宝箱 <b id="islChestCount">' + G.chests.length + '</b> · 🦕 图鉴 <b id="islDex">' + S.dexCount() + '</b> · ⭐ ' + S.state.stars +
          (partyBadges() ? " · " + partyBadges() : "") +
          (S.stationCount && S.stationCount() ? " · 🔬 " + S.stationCount() : "") + "</div>" +
        '<button class="btn ghost sm" id="islBack">离开小岛</button>' +
      "</div>" +
      '<div class="isl-mapbox">' +
        '<div class="isl-viewport" id="islViewport">' +
          '<div class="isl-map" id="islMap">' +
            '<div class="isl-ground"></div>' +
            G.biomes.map(biomeHTML).join("") +
            G.decos.map(decoHTML).join("") +
            G.items.map(itemHTML).join("") +
            G.chests.map(chestHTML).join("") +
            G.fossils.map(fossilHTML).join("") +
            G.buildings.map(buildingHTML).join("") +
            G.wilds.map(wildHTML).join("") +
            '<div class="isl-player" id="islPlayer" style="left:' + G.px + "px;top:" + G.py + 'px">' +
              (av ? '<img class="isl-sprite" src="' + av + '" alt="">' : "🦖") +
              '<div class="isl-player-name">' + esc(D.SPECIES[S.getActive().id].name) + '</div>' +
            "</div>" +
            '<div class="isl-marker" id="islMarker"></div>' +
            party.map(followerHTML).join("") +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div class="isl-minimap" id="islMinimap"></div>' +
        '<div class="isl-coord" id="islCoord"></div>' +
        '<button class="isl-act" id="islAction" hidden>' +
          '<span class="isl-act-ico" id="islActIco">🎁</span>' +
          '<span class="isl-act-txt" id="islActTxt">开宝箱</span>' +
        "</button>" +
      "</div>" +
      '<div class="isl-controls">' +
        '<div class="isl-stick" id="islStick">' +
          '<div class="isl-stick-ring"></div>' +
          '<div class="isl-stick-knob" id="islStickKnob"></div>' +
          '<div class="isl-stick-hint">拖动</div>' +
        "</div>" +
        '<div class="isl-tip">拖动摇杆走路：轻推慢走、推满快跑；<b>点地图任意位置</b>也会自己走过去。靠近 🎁 / 建筑时右下角会出现互动按钮。附近有野生恐龙，走近就开战。</div>' +
      "</div>" +
      "</div>";

    view.querySelector("#islBack").addEventListener("click", function () {
      SFX.click();
      cleanup();
      if (App) App.go("home");
    });
    view.querySelectorAll(".isl-chest").forEach(function (c) {
      c.addEventListener("click", function () {
        var i = parseInt(c.getAttribute("data-chest"), 10);
        clearMoveTarget();
        openChest(i);
      });
    });
    bindStick(document.getElementById("islStick"));
    bindTapToWalk(document.getElementById("islViewport"));
    var actBtn = document.getElementById("islAction");
    if (actBtn) {
      actBtn.addEventListener("click", function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        doAction();
      });
    }
    if (window.addEventListener) { window.addEventListener("keydown", onKeyDown); window.addEventListener("keyup", onKeyUp); }
    centerCamera();
    renderMinimap();
    startLoop();
    startTimers();
  }

  function onKeyDown(e) {
    var m = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    var k = m[e.key];
    if (k) { keys[k] = true; clearMoveTarget(); try { e.preventDefault(); } catch (er) {} }
  }
  function onKeyUp(e) {
    var m = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    var k = m[e.key];
    if (k) keys[k] = false;
  }


  /* ---------- 摇杆 / 点地行走 / 互动按钮 ---------- */
  function stickCenter(el) {
    var r = (el && el.getBoundingClientRect) ? el.getBoundingClientRect() : null;
    if (!r || !r.width) return { x: 0, y: 0, r: 46 };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(24, Math.min(r.width, r.height) / 2 - 16) };
  }
  function paintKnob(dx, dy, len, max) {
    var k = document.getElementById("islStickKnob");
    if (!k || !k.style) return;
    var cl = Math.min(len, max);
    var ux = len > 0.001 ? dx / len : 0, uy = len > 0.001 ? dy / len : 0;
    k.style.transform = "translate(-50%,-50%) translate(" + Math.round(ux * cl) + "px," + Math.round(uy * cl) + "px)";
    if (k.classList && k.classList.toggle) k.classList.toggle("hot", cl > max * 0.72);
  }
  function setStickFromPoint(el, x, y) {
    var c = stickCenter(el);
    var dx = x - c.x, dy = y - c.y;
    var max = Math.max(24, c.r);
    var len = Math.sqrt(dx * dx + dy * dy);
    var mag = Math.min(1, len / max);
    if (len > 0.001) { stick.x = dx / len; stick.y = dy / len; stick.mag = mag; }
    else { stick.x = 0; stick.y = 0; stick.mag = 0; }
    stick.active = stick.mag > 0.06;
    paintKnob(dx, dy, len, max);
  }
  function resetStick() {
    stick.active = false; stick.x = 0; stick.y = 0; stick.mag = 0;
    var k = document.getElementById("islStickKnob");
    if (k && k.style) {
      k.style.transform = "translate(-50%,-50%)";
      if (k.classList && k.classList.remove) k.classList.remove("hot");
    }
    if (bindPointerMove && window.removeEventListener) window.removeEventListener("pointermove", bindPointerMove);
    if (bindPointerUp && window.removeEventListener) { window.removeEventListener("pointerup", bindPointerUp); window.removeEventListener("pointercancel", bindPointerUp); }
    bindPointerMove = null; bindPointerUp = null;
  }
  function bindStick(el) {
    if (!el || !el.addEventListener) return;
    el.addEventListener("pointerdown", function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (!G || G.paused) return;
      clearMoveTarget();
      stick.active = true;
      setStickFromPoint(el, ev.clientX, ev.clientY);
      bindPointerMove = function (e2) { if (e2 && e2.preventDefault) e2.preventDefault(); setStickFromPoint(el, e2.clientX, e2.clientY); };
      bindPointerUp = function () { resetStick(); };
      if (window.addEventListener) {
        window.addEventListener("pointermove", bindPointerMove);
        window.addEventListener("pointerup", bindPointerUp);
        window.addEventListener("pointercancel", bindPointerUp);
      }
    });
  }

  function bindTapToWalk(vp) {
    if (!vp || !vp.addEventListener) return;
    var evName = (typeof window.PointerEvent === "function") ? "pointerdown" : "click";
    vp.addEventListener(evName, function (ev) {
      if (!G || G.paused) return;
      var t = ev.target;
      if (t && t.closest && t.closest(".isl-chest,.isl-item,.isl-building,.isl-wild,.isl-act,.isl-controls,.btn")) return;
      var map = document.getElementById("islMap");
      if (!map || !map.getBoundingClientRect) return;
      var r = map.getBoundingClientRect();
      setMoveTarget(ev.clientX - r.left, ev.clientY - r.top);
    });
  }
  function setMoveTarget(x, y) {
    if (!G || G.paused) return;
    G.moveTarget = {
      x: Math.max(30, Math.min(MAP_W - 30, x)),
      y: Math.max(30, Math.min(MAP_H - 30, y))
    };
    var mk = document.getElementById("islMarker");
    if (mk && mk.style) {
      mk.style.left = G.moveTarget.x + "px";
      mk.style.top = G.moveTarget.y + "px";
      if (mk.classList) mk.classList.add("show");
    }
  }
  function clearMoveTarget() {
    if (G) G.moveTarget = null;
    var mk = document.getElementById("islMarker");
    if (mk && mk.classList) mk.classList.remove("show");
  }

  function nearestAction() {
    if (!G || G.paused) return null;
    var best = null, bd = 1e9;
    G.chests.forEach(function (c) {
      var d = distTo(c.x, c.y);
      if (d < 125 && d < bd) { bd = d; best = { kind: "chest", obj: c, ico: "🎁", txt: "开宝箱" }; }
    });
    G.items.forEach(function (it) {
      var d = distTo(it.x, it.y);
      if (d < 85 && d < bd) { bd = d; best = { kind: "item", obj: it, ico: it.rare ? "🎁" : "⭐", txt: "捡星星" }; }
    });
    G.buildings.forEach(function (b) {
      var d = distTo(b.x, b.y);
      if (d < 115 && d < bd) { bd = d; best = { kind: "building", obj: b, ico: b.icon, txt: b.visited ? "再看看" : "探索" }; }
    });
    (G.wilds || []).forEach(function (w) {
      if (!w.tired) return;
      var d = distTo(w.x, w.y);
      if (d < 170 && d < bd) { bd = d; best = { kind: "tame", obj: w, ico: "💤", txt: "安抚" }; }
    });
    (G.fossils || []).forEach(function (f) {
      var d = distTo(f.x, f.y);
      if (d < 120 && d < bd) { bd = d; best = { kind: "fossil", obj: f, ico: "🦴", txt: "挖掘" }; }
    });
    return best;
  }
  function updateActionButton() {
    var btn = document.getElementById("islAction");
    if (!btn) return;
    var a = nearestAction();
    var sig = a ? a.kind + "|" + (a.obj && a.obj.id != null ? a.obj.id : a.txt) : "";
    if (sig === actionShown) return;
    actionShown = sig;
    if (!a) {
      btn.hidden = true;
      if (btn.classList) btn.classList.remove("show");
      return;
    }
    var ico = document.getElementById("islActIco"), txt = document.getElementById("islActTxt");
    if (ico) ico.textContent = a.ico;
    if (txt) txt.textContent = a.txt;
    btn.hidden = false;
    if (btn.classList) btn.classList.add("show");
  }
  function doAction() {
    var a = nearestAction();
    if (!a) return;
    if (a.kind === "chest") {
      var ci = G.chests.indexOf(a.obj);
      if (ci >= 0) { clearMoveTarget(); openChest(ci); }
    } else if (a.kind === "item") {
      var ii = G.items.indexOf(a.obj);
      if (ii >= 0) collectItem(ii);
    } else if (a.kind === "tame") {
      tameWild(a.obj);
    } else if (a.kind === "fossil") {
      digFossil(a.obj);
    } else if (a.kind === "building") {
      var b = a.obj;
      if (App) App.toast(b.icon + " " + b.name + "：这里适合歇脚看风景～");
      if (window.SFX) SFX.click();
    }
    updateActionButton();
  }
  function collectItem(i) {
    var it = G.items[i];
    if (!it) return;
    G.items.splice(i, 1);
    G.collected++;
    var stars = it.rare ? rnd(4, 8) : rnd(1, 3);
    // 研究站：同一地形驯服满 4 只后，这片地形每次捡星星多给 1 颗
    var here = biomeAt(G.px, G.py);
    var bonus = (S.isStationOpen && S.isStationOpen(here)) ? 1 : 0;
    stars += bonus;
    S.state.stars += stars;
    S.addXP(it.rare ? 8 : 3);
    S.save();
    if (window.FX) FX.play("pickup");
    if (App) App.toast("⭐ 捡到 " + stars + " 颗星星！" + (bonus ? "（研究站 +1）" : ""));
    var el = document.querySelector('.isl-item[data-item="' + (it.id != null ? it.id : i) + '"]');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    var c = document.getElementById("islCount");
    if (c) c.textContent = G.collected;
    renderMinimap();
    if (G.items.length === 0) spawnItems(12);
  }

  function moveFollowers(dt) {
    if (!G || !G.follow || !G.follow.length) return;
    for (var i = 0; i < G.follow.length; i++) {
      var f = G.follow[i];
      var tx = i === 0 ? G.px : G.follow[i - 1].x;
      var ty = i === 0 ? G.py + 18 : G.follow[i - 1].y;
      var dx = tx - f.x, dy = ty - f.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var stop = 44;
      if (d > stop) {
        var sp = Math.min(d - stop, 420 * (dt || 0.05));
        f.x += dx / d * sp;
        f.y += dy / d * sp;
      }
      var el = document.querySelector('[data-follow="' + i + '"]');
      if (el && el.style) { el.style.left = Math.round(f.x) + "px"; el.style.top = Math.round(f.y) + "px"; }
    }
  }

  function movePlayerEl(pl, ax) {
    if (!pl) return;
    pl.style.left = G.px + "px";
    pl.style.top = G.py + "px";
    if (ax < -0.05) pl.classList.add("flip");
    else if (ax > 0.05) pl.classList.remove("flip");
    pl.classList.add("walking");
  }

  function centerCamera() {
    var map = document.getElementById("islMap"), vp = document.getElementById("islViewport");
    if (!map || !vp) return;
    var vw = vp.clientWidth || 360, vh = vp.clientHeight || 300;
    var camX = Math.min(Math.max(0, G.px - vw / 2), Math.max(0, MAP_W - vw));
    var camY = Math.min(Math.max(0, G.py - vh / 2), Math.max(0, MAP_H - vh));
    map.style.transform = "translate3d(" + (-Math.round(camX)) + "px," + (-Math.round(camY)) + "px,0)";
    var cd = document.getElementById("islCoord");
    if (cd) cd.textContent = "坐标 " + Math.round(G.px) + ", " + Math.round(G.py) + " · 地图 " + MAP_W + "×" + MAP_H;
  }

  /* 小地图：显示玩家周围 ±MM_RANGE 的局部地图，玩家永远在中心，实体随移动实时刷新 */
  function mmDot(cls, x, y, icon) {
    var R = mmRange();
    var lx = 50 + (x - G.px) / (2 * R) * 100;
    var ly = 50 + (y - G.py) / (2 * R) * 100;
    var edge = lx < 3 || lx > 97 || ly < 3 || ly > 97;
    lx = Math.max(3, Math.min(97, lx));
    ly = Math.max(3, Math.min(97, ly));
    return '<div class="isl-mm-dot ' + cls + (edge ? " edge" : "") +
      '" style="left:' + lx.toFixed(1) + "%;top:" + ly.toFixed(1) + '%">' + (icon || "") + "</div>";
  }
  function renderMinimap() {
    var mm = document.getElementById("islMinimap");
    if (!mm) return;
    var vp = document.getElementById("islViewport");
    var vw = (vp && vp.clientWidth) || 360, vh = (vp && vp.clientHeight) || 300;
    if (!mm.querySelector(".isl-mm-player")) {
      var R0 = mmRange();
      var vwPct = Math.min(90, vw / (2 * R0) * 100).toFixed(1);
      var vhPct = Math.min(90, vh / (2 * R0) * 100).toFixed(1);
      mm.innerHTML =
        '<div class="isl-mm-north">N</div>' +
        '<div class="isl-mm-view" style="width:' + vwPct + "%;height:" + vhPct + '%"></div>' +
        '<div class="isl-mm-entities"></div>' +
        '<div class="isl-mm-player"></div>' +
        '<div class="isl-mm-tip">附近 ±' + Math.round(mmRange()) + '</div>';
    }
    var ent = mm.querySelector(".isl-mm-entities");
    if (!ent) return;
    var html = "";
    G.buildings.forEach(function (b) { html += mmDot("bld", b.x, b.y, b.icon); });
    G.chests.forEach(function (c) { html += mmDot("chest", c.x, c.y, ""); });
    G.wilds.forEach(function (w) { html += mmDot("wild", w.x, w.y, ""); });
    G.items.forEach(function (it) { html += mmDot("item", it.x, it.y, ""); });
    ent.innerHTML = html;
  }

  /* ---------- 循环：优先 requestAnimationFrame，其次 setInterval ---------- */
  function startLoop() {
    stopLoop();
    if (typeof requestAnimationFrame === "function") {
      var last = 0;
      function frame(ts) {
        if (!G || G.paused) { rafId = null; return; }
        if (!last) last = ts;
        var dt = Math.min(0.05, (ts - last) / 1000);
        last = ts;
        tick(dt);
        rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);
    } else {
      loopTimer = setInterval(function () { if (G && !G.paused) tick(0.045); }, 45);
    }
  }
  function stopLoop() {
    if (rafId != null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; }
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  }
  function startTimers() {
    if (chestTimer) clearInterval(chestTimer);
    chestTimer = setInterval(function () {
      if (!G || G.paused) return;
      if (G.chests.length < 3 && Math.random() < 0.22) {
        G.chests.push({ x: rnd(300, MAP_W - 300), y: rnd(300, MAP_H - 300) });
        renderMinimap();
        var cc = document.getElementById("islChestCount");
        if (cc) cc.textContent = G.chests.length;
        if (App) App.toast("🎁 岛上刷新了一个宝箱！");
      }
    }, 50000);
    if (wildTimer) clearInterval(wildTimer);
    wildTimer = setInterval(function () {
      if (!G || G.paused) return;
      if (G.wilds.length < 14 && Math.random() < 0.55) spawnWild(1);
    }, 18000);
  }

  function tick(dt) {
    if (!G || G.paused) return;
    G.mmAcc = (G.mmAcc || 0) + dt;
    if (G.mmAcc >= 0.12) { G.mmAcc = 0; renderMinimap(); }
    checkBuildings();
    updateActionButton();

    var ax = 0, ay = 0;
    if (keys.left) ax -= 1;
    if (keys.right) ax += 1;
    if (keys.up) ay -= 1;
    if (keys.down) ay += 1;
    // 摇杆优先：推得越满走得越快
    if (stick.active && stick.mag > 0.06) { ax = stick.x * stick.mag; ay = stick.y * stick.mag; }
    var mag = Math.sqrt(ax * ax + ay * ay);
    if (mag > 1) { ax /= mag; ay /= mag; mag = 1; }

    var pl = document.getElementById("islPlayer");

    // 没有手动输入 → 走「点地行走」的目标
    if (mag < 0.08) {
      if (G.moveTarget) {
        var tx = G.moveTarget.x - G.px, ty = G.moveTarget.y - G.py;
        var td = Math.sqrt(tx * tx + ty * ty);
        if (td <= 12) {
          clearMoveTarget();
        } else {
          var step = BASE_SPEED * stageSpeed() * 0.88 * dt;
          if (step > td) step = td;
          G.px = Math.max(30, Math.min(MAP_W - 30, G.px + tx / td * step));
          G.py = Math.max(30, Math.min(MAP_H - 30, G.py + ty / td * step));
          movePlayerEl(pl, tx);
          moveFollowers(dt);
          centerCamera();
          collectNear();
          encounterNear();
          return;
        }
      }
      if (pl) pl.classList.remove("walking");
      return;
    }

    var speed = BASE_SPEED * stageSpeed() * (0.42 + 0.58 * Math.min(1, mag)) * dt;
    G.px = Math.max(30, Math.min(MAP_W - 30, G.px + (ax / mag) * speed));
    G.py = Math.max(30, Math.min(MAP_H - 30, G.py + (ay / mag) * speed));
    movePlayerEl(pl, ax);
    moveFollowers(dt);
    centerCamera();
    collectNear();
    encounterNear();
  }

  function collectNear() {
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      if (Math.abs(it.x - G.px) < 52 && Math.abs(it.y - G.py) < 52) {
        G.items.splice(i, 1);
        G.collected++;
        var stars = it.rare ? rnd(4, 8) : rnd(1, 3);
        S.state.stars += stars;
        S.addXP(it.rare ? 8 : 3);
        S.save();
        if (window.FX) FX.play("pickup");
        if (App) App.toast("⭐ 捡到 " + stars + " 颗星星！");
        var el = document.querySelector('.isl-item[data-item="' + (it.id != null ? it.id : i) + '"]');
        if (el && el.parentNode) el.parentNode.removeChild(el);
        var c = document.getElementById("islCount");
        if (c) c.textContent = G.collected;
        renderMinimap();
        if (G.items.length === 0) spawnItems(12);
      }
    }
  }

  function checkBuildings() {
    for (var i = 0; i < G.buildings.length; i++) {
      var b = G.buildings[i];
      if (b.visited) continue;
      if (Math.abs(b.x - G.px) < 85 && Math.abs(b.y - G.py) < 85) {
        b.visited = true;
        S.state.stars += 3;
        S.addXP(10);
        S.save();
        var el = document.querySelector('.isl-building[data-b="' + i + '"]');
        if (el) el.classList.add("visited");
        if (window.FX) FX.play("pickup");
        if (App) App.toast(b.icon + " 发现「" + b.name + "」 +3⭐");
        S.addGrowth("在小岛发现了" + b.name, b.icon);
        renderMinimap();
      }
    }
  }

  function encounterNear() {
    if (G.cooldownUntil && Date.now() < G.cooldownUntil) return;
    for (var i = 0; i < G.wilds.length; i++) {
      var w = G.wilds[i];
      if (w.tired) continue;
      if (Math.abs(w.x - G.px) < 58 && Math.abs(w.y - G.py) < 58) { startEncounter(w); return; }
    }
  }

  /* ---------- 宝箱 ---------- */
  function rollChest() {
    var r = Math.random();
    var out = [];
    if (r < 0.42) {
      var stars = rnd(8, 26);
      S.state.stars += stars; S.save();
      out.push({ type: "star", n: stars });
    } else if (r < 0.68) {
      var xp = rnd(12, 30);
      S.addXP(xp);
      out.push({ type: "xp", n: xp });
    } else if (r < 0.92) {
      var rates = D.RARITY_RATES || [0.58, 0.27, 0.11, 0.032, 0.008];
      var rr = Math.random(), acc = 0, rar = 1;
      for (var i = 0; i < rates.length; i++) { acc += rates[i]; if (rr < acc) { rar = i + 1; break; } }
      var slot = D.GEAR_SLOTS[rnd(0, D.GEAR_SLOTS.length - 1)];
      var pool = (D.GEAR_ITEMS[slot.id] || []).filter(function (x) { return x.tier === rar; });
      if (!pool.length) pool = D.GEAR_ITEMS[slot.id] || [];
      var it = pool[rnd(0, pool.length - 1)];
      if (it) {
        var owned = S.state.gear.some(function (g) { return g.id === it.id; });
        if (!owned) { S.state.gear.push({ id: it.id, slot: slot.id }); S.save(); out.push({ type: "gear", item: it, slot: slot, rarity: rar }); }
        else { var shard = rar * 5; S.addXP(shard); out.push({ type: "shard", item: it, n: shard }); }
      } else { var s2 = rnd(5, 12); S.state.stars += s2; S.save(); out.push({ type: "star", n: s2 }); }
    } else if (r < 0.97) {
      S.state.eggs += 1; S.save();
      out.push({ type: "egg", n: 1 });
    } else {
      var slot2 = D.GEAR_SLOTS[rnd(0, D.GEAR_SLOTS.length - 1)];
      var myth = (D.GEAR_ITEMS[slot2.id] || [])[(D.GEAR_ITEMS[slot2.id] || []).length - 1];
      if (myth) {
        var owned2 = S.state.gear.some(function (g) { return g.id === myth.id; });
        if (!owned2) { S.state.gear.push({ id: myth.id, slot: slot2.id }); S.save(); out.push({ type: "gear", item: myth, slot: slot2, rarity: myth.tier, myth: true }); }
        else { var shard2 = myth.tier * 6; S.addXP(shard2); out.push({ type: "shard", item: myth, n: shard2 }); }
      }
      var s3 = rnd(10, 20); S.state.stars += s3; S.save(); out.push({ type: "star", n: s3 });
    }
    return out;
  }
  function chestLootHTML(out) {
    return out.map(function (l) {
      if (l.type === "star") return '<div class="isl-chest-row">⭐ 星星 +' + l.n + "</div>";
      if (l.type === "xp") return '<div class="isl-chest-row">📈 经验 +' + l.n + "</div>";
      if (l.type === "egg") return '<div class="isl-chest-row egg">🥚 恐龙蛋 +1（去盲盒孵化）</div>';
      if (l.type === "gear") return '<div class="isl-chest-row gear">🎁 ' + (D.RARITIES && D.RARITIES[l.rarity - 1] ? D.RARITIES[l.rarity - 1].name : "") + "·" + esc(l.item.name) + "（" + esc(l.slot.name) + "）</div>";
      if (l.type === "shard") return '<div class="isl-chest-row">🔩 重复装备 → ' + l.n + " XP</div>";
      return "";
    }).join("");
  }
  function openChest(i) {
    var c = G.chests[i];
    if (!c || G.paused) return;
    G.paused = true;
    if (window.FX) FX.play("pickup");
    var loot = rollChest();
    G.chests.splice(i, 1);
    S.addGrowth("小岛宝箱开出了奖励", "🎁");
    var ov = document.getElementById("overlayRoot");
    if (!ov) { G.paused = false; return; }
    ov.innerHTML =
      '<div class="overlay"><div class="sheet" style="text-align:center">' +
        '<div style="font-size:52px">🎁</div><h3>打开宝箱！</h3>' +
        '<div class="isl-chest-loot">' + chestLootHTML(loot) + "</div>" +
        '<button class="btn green block" id="islChestOk" style="margin-top:12px">收下奖励</button>' +
      "</div></div>";
    ov.querySelector("#islChestOk").addEventListener("click", function () {
      ov.innerHTML = "";
      G.paused = false;
      render();
      // 开箱时若刚好触发进化，庆祝被排在队列里，这里补播
      if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
    });
  }

  /* ---------- v34：驯服 / 化石 共用的答题弹窗 ---------- */
  function openQuizCapture(cfg) {
    if (!G || G.paused) return;
    G.paused = true;
    clearMoveTarget();
    var ov = document.getElementById("overlayRoot");
    if (!ov) { G.paused = false; return; }
    var got = 0, q = null, forgiveLeft = cfg.forgive || 0;

    function close(msg) {
      ov.innerHTML = "";
      G.paused = false;
      render();
      if (msg && App) App.toast(msg);
      if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
    }
    function nextQuestion() {
      if (got >= cfg.need) { close(); if (cfg.onDone) cfg.onDone(); return; }
      q = window.Quiz ? window.Quiz.any(S.state.gradeLevel || 1, !!S.state.allowAdvance) : null;
      if (!q || !q.opts || !q.opts.length) { close(); if (cfg.onDone) cfg.onDone(); return; }
      var opts = q.opts.map(function (o, i) {
        return '<button class="btn ghost tame-opt" data-i="' + i + '"' + (o.ok ? ' data-ok="1"' : "") + '>' + esc(o.text) + "</button>";
      }).join("");
      ov.innerHTML = '<div class="overlay"><div class="sheet tame-sheet">' +
        '<div class="tame-head">' + cfg.title + "</div>" +
        (cfg.sub ? '<div class="tame-sub">' + esc(cfg.sub) + "</div>" : "") +
        '<div class="tame-progress">进度 ' + got + " / " + cfg.need + "</div>" +
        '<div class="q-prompt">' + esc(q.prompt || "选一选") + "</div>" +
        (q.show ? '<div class="tame-show">' + esc(q.show) + "</div>" : "") +
        '<div class="tame-opts">' + opts + "</div>" +
        '<div class="tame-fb" id="tameFb"></div>' +
        '<button class="btn ghost sm" id="tameLater" style="margin-top:8px">下次再来</button>' +
        "</div></div>";
      ov.querySelectorAll(".tame-opt").forEach(function (b) {
        b.addEventListener("click", function () {
          var o = q.opts[parseInt(b.getAttribute("data-i"), 10)];
          var fb = document.getElementById("tameFb");
          if (o && o.ok) {
            got++;
            if (fb) fb.textContent = "答对啦！它还想要更多～";
            if (window.FX) FX.play("pickup");
            setTimeout(nextQuestion, 220);
          } else if (forgiveLeft > 0 && fb) {
            forgiveLeft--;
            fb.textContent = "没关系，伙伴帮你稳住了它～再选一次（还能错 " + forgiveLeft + " 次）";
          } else if (fb) {
            fb.textContent = "再想想～ " + (q.explain || "");
          }
        });
      });
      var later = document.getElementById("tameLater");
      if (later) later.addEventListener("click", function () { close("下次再来找它～"); });
    }
    nextQuestion();
  }

  function showCatchCard(speciesId) {
    var info = (window.SpeciesInfo && window.SpeciesInfo.get(speciesId)) || null;
    var sp = D.SPECIES[speciesId] || {};
    var ov = document.getElementById("overlayRoot");
    if (!ov) return;
    G.paused = true;
    ov.innerHTML = '<div class="overlay"><div class="sheet catch-sheet">' +
      '<div class="catch-ico">🦕</div>' +
      "<h3>驯服成功：" + esc(sp.name || speciesId) + "</h3>" +
      '<div class="catch-meta">' + (info ? esc(info.period) + " · " + esc(info.diet) + " · " + esc(info.size) : "新伙伴") + "</div>" +
      (info ? '<div class="catch-intro">' + esc(info.desc) + "</div>" +
              '<div class="catch-fact">💡 ' + esc(info.fun) + "</div>" : "") +
      '<button class="btn green block" id="catchOk" style="margin-top:10px">认识啦，收下它</button>' +
      "</div></div>";
    var b = ov.querySelector("#catchOk");
    if (b) b.addEventListener("click", function () {
      ov.innerHTML = "";
      G.paused = false;
      render();
      if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
    });
  }

  function tameWild(w) {
    if (!w) return;
    if (S.isCaught(w.speciesId)) { if (App) App.toast("🦕 「" + w.name + "」已经在图鉴里了"); return; }
    openQuizCapture({
      title: "💤 " + esc(w.name) + " 累了，想认识你",
      sub: S.expertiseSet().soothe ? "答对 2 题就能安抚它（队里有安抚专家：可以错一次）" : "答对 2 题就能安抚它，答错不扣东西",
      need: 2,
      forgive: S.expertiseSet().soothe ? 1 : 0,
      onDone: function () {
        var stBefore = S.stationCount ? S.stationCount() : 0;
        var okc = S.catchSpecies(w.speciesId, w.habitat, "island");
        removeWildById(w.id);
        S.addGrowth("驯服了「" + w.name + "」", "🦕");
        if (okc && S.stationCount && S.stationCount() > stBefore && App) App.toast("🔬 这片地形凑满 4 只，研究站开张了！这里捡星星 +1");
        if (App) App.toast(okc ? "🦕 驯服成功！" + w.name + " 已进图鉴（" + S.dexCount() + " 只）" : "🦕 它已经在图鉴里啦");
        if (okc) showCatchCard(w.speciesId); else render();
      }
    });
  }

  function fossilSpecies() {
    var pool = (D.SPECIES_LIST || []).filter(function (id) {
      var sp = D.SPECIES[id];
      return sp && (sp.tier || 1) >= 2 && !S.isCaught(id);
    });
    if (!pool.length) pool = (D.SPECIES_LIST || []).slice();
    return pool.length ? pool[rnd(0, pool.length - 1)] : null;
  }
  function removeFossil(f) {
    if (!G || !G.fossils) return;
    var i = G.fossils.indexOf(f);
    if (i >= 0) G.fossils.splice(i, 1);
    var el = document.querySelector('.isl-fossil[data-fossil="' + f.id + '"]');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function digFossil(f) {
    if (!f) return;
    openQuizCapture({
      title: "🦴 发现化石！",
      sub: "答对 " + (S.expertiseSet().dig ? 2 : 3) + " 题，把它拼起来复活",
      need: S.expertiseSet().dig ? 2 : 3,
      onDone: function () {
        var sid = fossilSpecies();
        var stBefore2 = S.stationCount ? S.stationCount() : 0;
        var okc = sid ? S.catchSpecies(sid, f.habitat || "fossil", "fossil") : false;
        if (okc && S.stationCount && S.stationCount() > stBefore2 && App) App.toast("🔬 这片地形凑满 4 只，研究站开张了！这里捡星星 +1");
        removeFossil(f);
        if (okc && sid) {
          S.addGrowth("复活了化石里的「" + (D.SPECIES[sid] ? D.SPECIES[sid].name : "物种") + "」", "🦴");
          if (App) App.toast("🦴 化石复活成功！");
          showCatchCard(sid);
        } else { render(); }
      }
    });
  }

  /* ---------- 遭遇战 ---------- */
  function startEncounter(w) {
    if (!G || G.paused) return;
    G.paused = true;
    G.activeWild = w;
    keys = {};
    clearMoveTarget();
    if (window.FX) FX.roar("small");
    if (!window.Dungeon) return;
    window.Dungeon.start({
      wildCute: w.plan, wildName: w.name, wildEnemy: w.enemyKey || "beast",
      onBack: function (result) { onBattleEnd(result); }
    });
  }
  function removeWildById(id) {
    if (!G || id == null) return false;
    for (var i = 0; i < G.wilds.length; i++) {
      if (G.wilds[i].id === id) { G.wilds.splice(i, 1); return true; }
    }
    return false;
  }
  function onBattleEnd(result) {
    if (!window.Dungeon) { cleanup(); return; }
    try { if (window.Speak) window.Speak.stop(); } catch (e) {}
    if (!G) { start(); return; }
    var w = G.activeWild;
    if (result === "win" && w) {
      // v34：打赢不是消失，而是打累了——留在地图上等孩子来安抚驯服
      w.tired = true;
      var wel = document.querySelector('.isl-wild[data-wild="' + w.id + '"]');
      if (wel && wel.classList) wel.classList.add("tired");
      S.addGrowth("小岛击败了「" + w.name + "」，它累了", "🏝️");
      if (App) App.toast("💤 「" + w.name + "」打累了，走近可以安抚驯服");
      G.collected++;
      // 胜利后把玩家挪开一点，避免立刻贴脸
      G.px = Math.min(MAP_W - 40, Math.max(40, G.px + (w.x >= G.px ? -120 : 120)));
      G.py = Math.min(MAP_H - 40, Math.max(40, G.py + (w.y >= G.py ? -120 : 120)));
    } else if (w) {
      // 逃跑/失败：挪开并加冷却，避免马上就再次触发
      G.px = Math.min(MAP_W - 40, Math.max(40, G.px + (w.x >= G.px ? -90 : 90)));
      G.py = Math.min(MAP_H - 40, Math.max(40, G.py + (w.y >= G.py ? -90 : 90)));
    }
    G.cooldownUntil = Date.now() + 1500;
    G.activeWild = null;
    G.paused = false;
    render();
  }

  function spawnWild(n) {
    for (var i = 0; i < n; i++) {
      var x = rnd(200, MAP_W - 200), y = rnd(200, MAP_H - 200);
      if (Math.abs(x - G.px) < 500 && Math.abs(y - G.py) < 500) { x = (x + 500) % (MAP_W - 300) + 150; }
      var kind = biomeAt(x, y);
      var sid = speciesForBiome(kind);
      var sp = (sid && D.SPECIES[sid]) || null;
      G.wilds.push({
        id: uid++,
        speciesId: sid,
        plan: (sp && sp.plan) || PLAN_POOL[rnd(0, PLAN_POOL.length - 1)],
        enemyKey: ["beast", "golem", "venom", "frost", "wraith", "flame", "shadow"][rnd(0, 6)],
        name: (sp && sp.name) || "小恐龙",
        habitat: kind,
        tired: false,
        x: x, y: y
      });
    }
  }
  function spawnBuildings(n) {
    var used = {};
    for (var i = 0; i < n; i++) {
      var si = rnd(0, STRUCTURES.length - 1);
      var tries = 0;
      while (used[si] && tries++ < 10) si = rnd(0, STRUCTURES.length - 1);
      used[si] = true;
      var st = STRUCTURES[si];
      G.buildings.push({
        icon: st.icon, name: st.name, visited: false,
        x: rnd(400, MAP_W - 400), y: rnd(400, MAP_H - 400)
      });
    }
  }
  function spawnItems(n) {
    for (var i = 0; i < n; i++) G.items.push({ id: uid++, x: rnd(120, MAP_W - 120), y: rnd(120, MAP_H - 120), rare: Math.random() < 0.2 });
  }
  function spawnFossils(n) {
    G.fossils = [];
    var tries = 0;
    while (G.fossils.length < n && tries++ < 500) {
      var x = rnd(300, MAP_W - 300), y = rnd(300, MAP_H - 300);
      var kind = biomeAt(x, y);
      if (kind !== "sand" && kind !== "mud") continue;
      G.fossils.push({ id: uid++, x: x, y: y, habitat: kind });
    }
  }
  function spawnChests(n) {
    G.chests = [];
    for (var i = 0; i < n; i++) G.chests.push({ x: rnd(300, MAP_W - 300), y: rnd(300, MAP_H - 300) });
  }

  function cleanup() {
    stopLoop();
    if (chestTimer) { clearInterval(chestTimer); chestTimer = null; }
    if (wildTimer) { clearInterval(wildTimer); wildTimer = null; }
    if (window.removeEventListener) { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); }
    keys = {};
    resetStick();
    actionShown = null;
    G = null;
    try { if (window.Speak) window.Speak.stop(); } catch (e) {}
    if (window.Dino) window.Dino.stopAll();
  }

  function start() {
    cleanup();
    G = { px: MAP_W / 2, py: MAP_H / 2, wilds: [], items: [], chests: [], buildings: [], collected: 0, paused: false, decos: [], biomes: [], cooldownUntil: 0, activeWild: null, moveTarget: null, fossils: [], follow: [] };
    buildWorld();
    spawnWild(14);
    spawnItems(16);
    spawnChests(2);
    spawnFossils(4);
    spawnBuildings(8);
    render();
    if (App) App.toast("🏝️ 欢迎来到小岛！拖摇杆或点地面走动，靠近宝箱会有互动按钮～");
  }

  window.Island = {
    start: start, setApp: setApp, exit: cleanup,
    _debug: function () {
      return {
        get state() { return G; },
        encounter: function () { if (G && G.wilds[0]) startEncounter(G.wilds[0]); },
        defeatWild: function (id) { if (G) removeWildById(id); return G ? G.wilds.length : 0; },
        stopTimers: function () { if (chestTimer) { clearInterval(chestTimer); chestTimer = null; } if (wildTimer) { clearInterval(wildTimer); wildTimer = null; } },
        openChest: function (i) { if (G) openChest(i || 0); },
        collect: function (i) { if (G) { G.items.splice(i || 0, 1); G.collected++; } },
        minimap: function () { var mm = document.getElementById("islMinimap"); return mm ? mm.querySelectorAll(".isl-mm-dot").length : -1; },
        moveTo: function (x, y) { if (G) { G.px = x; G.py = y; centerCamera(); renderMinimap(); } },
        walkTo: function (x, y) { setMoveTarget(x, y); return G ? G.moveTarget : null; },
        target: function () { return G ? G.moveTarget : null; },
        step: function (dt) { if (G) tick(dt || 0.05); },
        action: function () { var a = nearestAction(); return a ? { kind: a.kind, txt: a.txt } : null; },
        interact: function () { doAction(); },
        stageSpeed: function () { return stageSpeed(); },
        nudge: function (x, y) { if (G) { G.px += x || 0; G.py += y || 0; centerCamera(); } },
        makeTired: function (i) { if (G && G.wilds[i || 0]) { G.wilds[i || 0].tired = true; return G.wilds[i || 0].speciesId; } return null; },
        wildInfo: function (i) { var w = G && G.wilds[i || 0]; return w ? { speciesId: w.speciesId, habitat: w.habitat, tired: !!w.tired, name: w.name } : null; },
        dex: function () { return S.dexCount(); },
        party: function () { return S.partyList(); },
        fossils: function () { return G ? G.fossils.length : -1; },
        biomeAt: function (x, y) { return biomeAt(x, y); },
        catchTest: function (id) { return S.catchSpecies(id, "test"); },
        tameFirst: function () { if (!G || !G.wilds.length) return null; G.wilds[0].tired = true; tameWild(G.wilds[0]); return G.wilds[0].speciesId; },
        digFirst: function () { if (!G || !G.fossils.length) return null; digFossil(G.fossils[0]); return G.fossils[0].id; }
      };
    }
  };
})(this);
