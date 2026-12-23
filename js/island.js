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
  var TREE_ICONS = ["🌳", "🌴", "🌲", "🌿", "🌺", "🌼", "🍀", "🌾"];
  var ROCK_ICONS = ["🪨", "⛰️", "🦴", "🪵"];
  var STRUCTURES = [
    { icon: "🏠", name: "恐龙小屋" }, { icon: "⛺", name: "露营营地" },
    { icon: "🏛️", name: "远古遗迹" }, { icon: "🗿", name: "神秘石像" },
    { icon: "🛖", name: "部落帐篷" }, { icon: "🗼", name: "瞭望哨塔" },
    { icon: "⛲", name: "森林喷泉" }, { icon: "🏕️", name: "探险营地" }
  ];
  var MM_BASE_RANGE = 900;
  var QUEST_KINDS = {
    chest: { icon: "🎁", text: "找一个宝箱" },
    bld: { icon: "🏛️", text: "走到一座建筑" },
    wild: { icon: "🦖", text: "遇到一只野生恐龙" }
  };  // 小地图基础范围（±900；v101 从 1400 收下来，不然图上全是小点）

  /* v34：地形 → 物种生态位（不同 biome 出不同物种） */
  var BIOME_PLANS = {
    jungle: ["rapt", "pter"],
    lake: ["saur", "pter"],
    mud: ["ther", "anky"],
    sand: ["steg", "anky"],
    flower: ["saur", "cera"],
    grass: ["ther", "rapt", "steg", "saur"]
  };
  /* 地形一张表：名字给孩子看，颜色给小地图用（v101 剃刀官：原来是两张 6 key 的表并排放） */
  var BIOME_META = {
    jungle: { name: "丛林", color: "#1f6b3d" },
    lake:   { name: "湖边", color: "#2f86b8" },
    mud:    { name: "泥地", color: "#6d5a44" },
    sand:   { name: "沙地", color: "#c9b17c" },
    flower: { name: "花田", color: "#a8629b" },
    grass:  { name: "草地", color: "#3e9a5c" }
  };

  var G = null;
  var keys = {};
  var rafId = null, loopTimer = null, chestTimer = null, wildTimer = null;
  var uid = 1;

  /* ---------- v146：3D 世界（G3D + 本地 three.js；WebGL 不可用时退回纯标签降级） ---------- */
  var SCALE = 30;                      // 1 个 3D 单位 = 30px（9000px 小岛 → 300×300 单位）
  var HALF = MAP_W / 2;
  var view3d = null;                   // { view, rig, dyn, wilds, ... }
  var no3D = false;                    // 上下文丢失/运行出错后本轮改用 2D 降级，保证还能走
  var domEls = null;                   // 标签 DOM 映射（3D/降级共用）
  var jump = { y: 0, vy: 0 };
  var keysBound = false;
  var resizeBound = false;
  /* v152：奔跑/吼叫/嗅探 + 进岛 GLB 预加载序号 + 按钮冷却定时器 */
  var runHeld = false, runKey = false, runWinBound = false, runPointerId = null;
  var coolTimers = [];
  var startSeq = 0;
  function toX(px) { return (px - HALF) / SCALE; }
  function toZ(py) { return (py - HALF) / SCALE; }
  function fromX(x) { return x * SCALE + HALF; }
  function fromZ(z) { return z * SCALE + HALF; }
  function clearCoolTimers() { while (coolTimers.length) { var id = coolTimers.pop(); try { clearTimeout(id); } catch (e) {} } }
  function laterCool(fn, ms) { var id = setTimeout(function () { var k = coolTimers.indexOf(id); if (k >= 0) coolTimers.splice(k, 1); fn(); }, ms); coolTimers.push(id); return id; }
  function releaseRun(ev) {
    /* v152b：只响应按住奔跑按钮那根手指；另一只手划屏转视角后抬起不能把奔跑打断 */
    if (ev && runPointerId != null && ev.pointerId !== undefined && ev.pointerId !== runPointerId) return;
    runHeld = false;
    runPointerId = null;
    if (runWinBound && window.removeEventListener) {
      window.removeEventListener("pointerup", releaseRun);
      window.removeEventListener("pointercancel", releaseRun);
      runWinBound = false;
    }
    var b = document.getElementById("islRun");
    if (b && b.classList) b.classList.remove("is-on");
  }
  function syncRunKey() {
    var b = document.getElementById("islRun");
    if (b && b.classList) b.classList.toggle("is-on", !!(runHeld || runKey));
  }
  function sprintMul() { return (runHeld || runKey) ? 1.5 : 1; }
  function dinoModelReady(plan) {
    var G3D = window.G3D;
    return !!(G3D && G3D.modelReady && G3D.modelReady(plan));
  }
  function removeDynObj(o) {
    if (!o) return;
    if (view3d && view3d.view) { try { view3d.view.scene.remove(o); } catch (e) {} }
    if (window.G3D && window.G3D.disposeObj) { try { G3D.disposeObj(o); } catch (e2) {} }
    if (view3d && view3d.dyn) { var i = view3d.dyn.indexOf(o); if (i >= 0) view3d.dyn.splice(i, 1); }
  }
  function addDynObj(o) {
    if (!view3d || !view3d.view || !o) return o;
    view3d.view.scene.add(o);
    if (view3d.dyn) view3d.dyn.push(o);
    return o;
  }

  /* ---------- v33：操控升级 ----------
   * 摇杆（力度决定快慢）+ 点地行走（自动走过去）+ 靠近才亮的互动按钮 + 阶段速度差
   */
  var BASE_SPEED = 360;                 // 成年形态的基础速度 px/s
  var STAGE_SPEED = [0.6, 0.8, 1.0, 1.24, 1.38]; // 蛋 / 幼年 / 成年 / 机甲 / 究极
  var stick = { active: false, x: 0, y: 0, mag: 0 };
  /* v150：岛上的生态小世界（闲逛/吃草/捕猎追逐），纯表现，不改战斗/奖励/存档 */
  var eco = { nextHunt: 0, hunter: null, prey: null, huntUntil: 0 };
  function stepWild(w, ux, uy, dist, keepAway) {
    if (!G || !w) return false;
    var nx = w.x + ux * dist, ny = w.y + uy * dist;
    if (nx < 120 || nx > MAP_W - 120 || ny < 120 || ny > MAP_H - 120) return false;
    if (w.plan !== "pter" && inWater(nx, ny)) return false;
    if (keepAway && Math.hypot(nx - G.px, ny - G.py) < 150) return false;
    w.x = nx; w.y = ny;
    w.dirX = ux; w.dirY = uy;
    return true;
  }
  function ecologyTick(dt) {
    if (!G || G.paused || !G.wilds) return;
    var now = Date.now();
    var i, w;
    for (i = 0; i < G.wilds.length; i++) {
      w = G.wilds[i];
      if (w && w.hx == null) { w.hx = w.x; w.hy = w.y; }
      if (w) w._moving = false;
    }
    /* v152：被吼叫吓到的野龙短暂朝远离玩家方向退开，之后停顿回神 */
    var scared = {};
    for (i = 0; i < G.wilds.length; i++) {
      w = G.wilds[i];
      if (!w || w.tired || !w.scareUntil) continue;
      if (now >= w.scareUntil) { w.scareUntil = 0; w._wt = now + 1400 + Math.random() * 1600; continue; }
      scared[w.id] = true;
      if (eco.hunter === w || eco.prey === w) { eco.hunter = null; eco.prey = null; }
      var qx = w.x - G.px, qy = w.y - G.py, qd = Math.sqrt(qx * qx + qy * qy) || 1;
      if (stepWild(w, qx / qd, qy / qd, 62 * dt, false)) w._moving = true;
      w._tx = null;
    }
    /* 进行中的捕猎：强龙追、弱龙逃，不真的吃掉（保留可玩生态） */
    if (eco.hunter && eco.prey) {
      var h = eco.hunter, p = eco.prey;
      if (now > eco.huntUntil || G.wilds.indexOf(h) === -1 || G.wilds.indexOf(p) === -1 || h.tired || p.tired) {
        eco.hunter = null; eco.prey = null;
      } else {
        var dx = p.x - h.x, dy = p.y - h.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d < 62) { eco.hunter = null; eco.prey = null; eco.nextHunt = now + 3500; }
        else {
          var movedH = stepWild(h, dx / d, dy / d, 24 * dt, true);
          var movedP = stepWild(p, -dx / d, -dy / d, 19 * dt, true);
          if (movedH) h._moving = true;
          if (movedP) p._moving = true;
          return;
        }
      }
    }
    /* 每隔 7-12 秒挑一对照面：食肉龙在离玩家较远处追一只弱一点的草食龙 */
    if (now >= (eco.nextHunt || 0) && now > (G.cooldownUntil || 0) && !G.activeWild) {
      eco.nextHunt = now + 7000 + Math.random() * 5000;
      var pairs = [];
      for (i = 0; i < G.wilds.length; i++) {
        w = G.wilds[i];
        if (!w || w.tired || scared[w.id]) continue;
        if (!(w.plan === "ther" || w.plan === "rapt" || w.plan === "spin")) continue;
        if (Math.hypot(w.x - G.px, w.y - G.py) < 360) continue;
        for (var j = 0; j < G.wilds.length; j++) {
          var p2 = G.wilds[j];
          if (!p2 || p2 === w || p2.tired || scared[p2.id]) continue;
          if (p2.plan === "ther" || p2.plan === "rapt" || p2.plan === "spin") continue;
          if (Math.hypot(p2.x - G.px, p2.y - G.py) < 300) continue;
          var dd = Math.hypot(p2.x - w.x, p2.y - w.y);
          if (dd > 64 && dd < 340) pairs.push({ h: w, p: p2, d: dd });
        }
      }
      if (pairs.length) {
        pairs.sort(function (a, b) { return a.d - b.d; });
        var pick = pairs[Math.min(pairs.length - 1, Math.floor(Math.random() * Math.min(3, pairs.length)))];
        eco.hunter = pick.h; eco.prey = pick.p; eco.huntUntil = now + 4500;
      }
    }
    /* 其余野龙在窝附近慢慢闲逛；孩子走近就停下，避免莫名撞进战斗 */
    for (i = 0; i < G.wilds.length; i++) {
      w = G.wilds[i];
      if (!w || w.tired || w === G.activeWild || w === eco.hunter || w === eco.prey || scared[w.id]) continue;
      if (Math.hypot(w.x - G.px, w.y - G.py) < 230) continue;
      if (!w._wt) w._wt = now + 1500 + Math.random() * 3500;
      if (now > w._wt) {
        var ang = Math.random() * Math.PI * 2, rr = 28 + Math.random() * 78;
        w._tx = (w.hx != null ? w.hx : w.x) + Math.cos(ang) * rr;
        w._ty = (w.hy != null ? w.hy : w.y) + Math.sin(ang) * rr;
        w._wt = now + 3200 + Math.random() * 4500;
      }
      if (w._tx != null) {
        var tx = w._tx - w.x, ty = w._ty - w.y, td = Math.sqrt(tx * tx + ty * ty) || 1;
        if (td < 8) { w._tx = null; continue; }
        var sp = (w.plan === "pter" ? 26 : 13) * dt;
        if (stepWild(w, tx / td, ty / td, sp, false)) w._moving = true;
        else { w._tx = null; }
      }
    }
  }
  var bindPointerMove = null, bindPointerUp = null;
  var actionShown = null;

  /* 腿速跟「真实成长阶段」走，不跟孩子挑的展示形象（形象只是外观，跑多快是数值） */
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
    big.forEach(function (b) { G.biomes.push(Object.assign({ rot: rnd(-12, 12), opacity: 0.55, big: true }, b)); });
    for (var i = 0; i < 34; i++) {
      G.biomes.push({
        kind: ["grass", "jungle", "mud", "flower", "sand"][rnd(0, 4)],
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

  /* ---------- v146：3D 场景辅助 ---------- */
  function smooth01(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function lakeFactor(px, py) {
    var f = 0;
    if (!G || !G.biomes) return 0;
    for (var i = 0; i < G.biomes.length; i++) {
      var b = G.biomes[i];
      if (!b || b.kind !== "lake" || !b.big) continue;
      var dx = (b.w / 2 - Math.abs(px - b.x)) / 180;
      var dz = (b.h / 2 - Math.abs(py - b.y)) / 180;
      var v = smooth01(Math.min(dx, dz));
      if (v > f) f = v;
    }
    return f;
  }
  function groundY(px, py) {
    var hills = 0.26 * Math.sin(px / 270) + 0.22 * Math.cos(py / 230) + 0.16 * Math.sin((px + py) / 360);
    var lf = lakeFactor(px, py);
    return hills * (1 - lf) - 1.05 * lf;
  }
  function inWater(px, py) { return lakeFactor(px, py) > 0.05; }
  function canStand(px, py) { return lakeFactor(px, py) < 0.45; }
  function tryStep(dx, dy) {
    var nx = Math.max(30, Math.min(MAP_W - 30, G.px + dx));
    var ny = Math.max(30, Math.min(MAP_H - 30, G.py + dy));
    if (canStand(nx, ny)) { G.px = nx; G.py = ny; return true; }
    if (canStand(nx, G.py)) { G.px = nx; return true; }
    if (canStand(G.px, ny)) { G.py = ny; return true; }
    /* v148：兜底——万一当前位置已不可站（旧存档/异常落点），允许直接挪动走出水面直到上岸。
       湖心 lakeFactor 恒为 1，按“离岸更近”判会失效（剃刀官实测），所以这里只要求当前位置可站才拦。 */
    if (!canStand(G.px, G.py)) { G.px = nx; G.py = ny; return true; }
    return false;
  }
  /* v148：战后把玩家从野龙身边挪开——必须落在能站的地方，不能推进湖里/岛外，否则一步都走不了 */
  function safeShiftAway(w, dist) {
    if (!G) return;
    var ox = G.px, oy = G.py;
    var sx = (w && w.x >= ox) ? -1 : 1;
    var sy = (w && w.y >= oy) ? -1 : 1;
    var tries = [
      [sx * dist, sy * dist],
      [sx * dist, 0], [0, sy * dist],
      [-sx * dist, sy * dist], [sx * dist, -sy * dist],
      [-sx * dist, 0], [0, -sy * dist],
      [sx * dist * 0.5, sy * dist * 0.5]
    ];
    for (var i = 0; i < tries.length; i++) {
      var nx = Math.max(40, Math.min(MAP_W - 40, ox + tries[i][0]));
      var ny = Math.max(40, Math.min(MAP_H - 40, oy + tries[i][1]));
      if (canStand(nx, ny)) { G.px = nx; G.py = ny; return; }
    }
    /* 四周都不可站就原地不动，至少不会掉进水里卡死 */
    G.px = ox; G.py = oy;
  }
  function terrainColor(px, py) {
    var kind = biomeAt(px, py);
    var hex = { grass: 0x6fc45e, jungle: 0x42995a, mud: 0xa07d58, sand: 0xe3cb90, flower: 0x9cc96c, lake: 0x3f8f9f }[kind] || 0x6fc45e;
    var c = new window.THREE.Color(hex);
    var n = (Math.sin(px * 0.071) + Math.cos(py * 0.063)) * 0.5;
    c.offsetHSL(0, 0, n * 0.04);
    return c;
  }
  function lakeRects3D() {
    var out = [];
    (G.biomes || []).forEach(function (b) {
      if (b && b.kind === "lake" && b.big) out.push({ x: toX(b.x), z: toZ(b.y), w: b.w / SCALE, d: b.h / SCALE });
    });
    return out;
  }
  function viewportSize() {
    var vp = document.getElementById("islViewport");
    var r = vp && vp.getBoundingClientRect ? vp.getBoundingClientRect() : null;
    return { w: (r && r.width) || (vp && vp.clientWidth) || 360, h: (r && r.height) || (vp && vp.clientHeight) || 300 };
  }
  function dispose3D() {
    try {
      if (view3d && view3d.canvas) {
        if (view3d._onLost) view3d.canvas.removeEventListener("webglcontextlost", view3d._onLost, false);
        if (view3d._onRestored) view3d.canvas.removeEventListener("webglcontextrestored", view3d._onRestored, false);
      }
    } catch (e0) {}
    if (view3d && view3d.view) { try { view3d.view.dispose(); } catch (e) {} }
    view3d = null;
  }

  function init3D() {
    if (no3D) return false;
    var canvas = document.getElementById("isl3dCanvas");
    if (!canvas || !window.G3D || !window.G3D.create) return false;
    var G3D = window.G3D, T = window.THREE;
    var view = G3D.create(canvas, { sky: 0x9fd8ff, fog: { color: 0xbfe4ff, near: 72, far: 235 }, fov: 55, maxDpr: 1.5 });
    if (!view) { if (canvas.classList) canvas.classList.add("no-webgl"); return false; }
    var vs = viewportSize();
    view.resize(vs.w, vs.h);
    var scene = view.scene;
    // 岛外海面（相机到地图边缘时不会拍到虚空）
    var sea = new T.Mesh(new T.PlaneGeometry(1400, 1400), new T.MeshLambertMaterial({ color: 0x3a8fc4 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.42; scene.add(sea);
    // 地形（草地/丛林/泥地/沙地/花田/湖底，按小岛真实地形着色）
    scene.add(new T.Mesh(G3D.terrain({
      size: MAP_W / SCALE, seg: 72,
      heightAt: function (x, z) { return groundY(fromX(x), fromZ(z)); },
      colorAt: function (x, z) { return terrainColor(fromX(x), fromZ(z)); }
    }), G3D.vcMat));
    // 静态植被/岩石/建筑
    var batch = G3D.batch();
    (G.decos || []).forEach(function (d, i) {
      var x = toX(d.x), z = toZ(d.y);
      var kind0 = biomeAt(d.x, d.y);
      var y = (kind0 === "lake") ? -0.22 : groundY(d.x, d.y);
      var sc = (d.size || 26) / 24;
      var ic = d.icon;
      if (ic === "🌳") G3D.addTree(batch, "broad", x, y, z, sc, i + 1);
      else if (ic === "🌴") G3D.addTree(batch, "palm", x, y, z, sc, i + 1);
      else if (ic === "🌲") G3D.addTree(batch, "pine", x, y, z, sc, i + 1);
      else if (ic === "🌿" || ic === "🍀") G3D.addBush(batch, x, y, z, sc, i + 1, 0);
      else if (ic === "🌺") G3D.addBush(batch, x, y, z, sc, i + 1, 1);
      else if (ic === "🌼") G3D.addBush(batch, x, y, z, sc, i + 1, 2);
      else if (ic === "🌾") G3D.addGrass(batch, x, y, z, sc, i + 1);
      else if (ic === "🪨") G3D.addRock(batch, x, y, z, sc, i + 1, false);
      else if (ic === "⛰️") G3D.addRock(batch, x, y, z, sc, i + 1, true);
      else if (ic === "🦴") G3D.addBone(batch, x, y, z, sc);
      else if (ic === "🪵") G3D.addLog(batch, x, y, z, sc, i + 1);
      else G3D.addTree(batch, "broad", x, y, z, sc, i + 1);
    });
    (G.buildings || []).forEach(function (b, i) {
      batch.addGeo(G3D.buildingGeo(b.icon, i + 1), [toX(b.x), groundY(b.x, b.y), toZ(b.y)], [0, (i * 1.7) % 6.283, 0]);
    });
    scene.add(new T.Mesh(batch.geometry(), G3D.vcMat));
    // 湖面 / 云 / 太阳
    var water = G3D.waterGroup(lakeRects3D(), -0.18);
    scene.add(water);
    var clouds = G3D.clouds({ n: 14, radius: 150, y: 36 });
    scene.add(clouds);
    scene.add(G3D.sunDisc([72, 96, 40]));
    // 相机：第三人称环绕跟随
    var rig = G3D.rig(view.camera, { yaw: 0, pitch: 0.42, dist: 12.5, minDist: 6, maxDist: 34 });
    rig.setTarget(toX(G.px), groundY(G.px, G.py) + 1.4, toZ(G.py));
    rig.snap();
    rig.update(0.016);
    // 点地行走的落点圈
    var marker = new T.Mesh(G3D.merge([{ g: G3D.prim.circle(0.55, 18), c: 0xffe066 }]),
      new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75, depthWrite: false }));
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    scene.add(marker);
    /* v152：嗅探金色圈 */
    var sniff = new T.Mesh(G3D.merge([{ g: G3D.prim.torus(0.85, 0.06, 6, 22), c: 0xffd166 }]),
      new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.88, depthWrite: false }));
    sniff.rotation.x = -Math.PI / 2;
    sniff.visible = false;
    scene.add(sniff);
    view3d = { view: view, canvas: canvas, rig: rig, water: water, clouds: clouds, marker: marker, sniff: sniff, t: 0, dyn: [], lastFacing: null, lost: false, followPrev: [], wildPrev: {} };
    var onLost = function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (no3D) return;
      /* v150b：必须是当前场景的 canvas——战斗/切页时旧画布被 dispose 时异步触发的 lost 不能误伤新场景 */
      if (!G || !view3d || view3d.canvas !== canvas) return;
      no3D = true;
      view3d.lost = true;
      dispose3D();
      /* v150：iPhone 上 WebGL 上下文偶尔会丢（特别是换场景/战斗回来）。旧版直接 stopLoop 会整页冻住；
         现在立刻退回 2D 标签小岛，移动/遭遇/交互照常继续。若正处在战斗/弹窗暂停中，不抢界面，
         等下一次 render() 自动用 2D 小岛。 */
      if (G && !G.paused) {
        keys = {};
        resetStick();
        try { render(); } catch (e) {}
      }
    };
    var onRestored = function () {
      if (!view3d || view3d.canvas !== canvas || !view3d.lost || !G || no3D) return;
      dispose3D(); init3D(); syncWorld(); centerCamera(); renderMinimap(); startLoop();
    };
    view3d._onLost = onLost;
    view3d._onRestored = onRestored;
    canvas.addEventListener("webglcontextlost", onLost, false);
    canvas.addEventListener("webglcontextrestored", onRestored, false);
    if (!resizeBound && window.addEventListener) {
      resizeBound = true;
      window.addEventListener("resize", function () {
        if (!view3d || !view3d.view) return;
        var s = viewportSize();
        view3d.view.resize(s.w, s.h);
      });
    }
    return true;
  }

  function bindCamera(canvas) {
    if (!canvas || !canvas.addEventListener) return;
    var pointers = {}, last = null, pinch0 = 0, moved = 0, downAt = 0, hadMulti = false;
    function count() { return Object.keys(pointers).length; }
    function pdown(ev) {
      if (!ev) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} }
      if (count() === 1) { last = { x: ev.clientX, y: ev.clientY }; moved = 0; downAt = Date.now(); hadMulti = false; }
      else { hadMulti = true; pinch0 = 0; last = null; }
    }
    function pmove(ev) {
      if (!ev || !pointers[ev.pointerId]) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (count() === 1 && last && view3d && view3d.rig) {
        var dx = ev.clientX - last.x, dy = ev.clientY - last.y;
        moved += Math.abs(dx) + Math.abs(dy);
        view3d.rig.rotate(dx * 0.006, dy * 0.005);
        last = { x: ev.clientX, y: ev.clientY };
      } else if (count() === 2) {
        var ids = Object.keys(pointers);
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
        if (pinch0 && view3d && view3d.rig) view3d.rig.zoomBy((pinch0 - d) * 0.05);
        pinch0 = d;
      }
      if (ev.preventDefault) ev.preventDefault();
    }
    function pup(ev) {
      if (!ev || !pointers[ev.pointerId]) return;
      var alone = count() === 1;
      var wasTap = alone && !hadMulti && moved < 8 && (Date.now() - downAt) < 320;
      delete pointers[ev.pointerId];
      if (count() === 0) { last = null; pinch0 = 0; hadMulti = false; if (wasTap) tapToWalk(ev.clientX, ev.clientY); }
      else { last = null; pinch0 = 0; }
    }
    canvas.addEventListener("pointerdown", pdown);
    canvas.addEventListener("pointermove", pmove);
    canvas.addEventListener("pointerup", pup);
    canvas.addEventListener("pointercancel", pup);
  }
  function tapToWalk(cx, cy) {
    if (!G || G.paused) return;
    var canvas = document.getElementById("isl3dCanvas");
    var rect = canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    if (!rect) return;
    if (view3d && view3d.view) {
      var hit = view3d.view.pickPlane(cx, cy, rect, 0);
      if (!hit) return;
      var hx = fromX(hit.x), hy = fromZ(hit.z);
      if (lakeFactor(hx, hy) > 0.05) return;
      setMoveTarget(hx, hy);
      return;
    }
    /* 无 WebGL 降级：按画布中心线性映射（与标签的相对位置一致） */
    var wx = G.px + (cx - rect.left - (rect.width || 360) / 2) / 0.38;
    var wy = G.py + (cy - rect.top - (rect.height || 300) / 2) / 0.38;
    if (lakeFactor(wx, wy) > 0.05) return;
    setMoveTarget(wx, wy);
  }
  function tryJump() {
    if (!G || G.paused) return;
    if (jump.y <= 0.001) jump.vy = 5.6;
  }
  /* v152：📣 吼叫——播放攻击/吼叫动画 + FX.roar，420px 内未累倒野龙受惊短暂退开，2.5s 冷却；无奖励无惩罚 */
  function doRoar() {
    if (!G || G.paused) return;
    var now = Date.now();
    if (G.roarUntil && now < G.roarUntil) { if (App) App.toast("📣 吼叫还在蓄力，稍等一下～"); return; }
    G.roarUntil = now + 2500;
    var btn = document.getElementById("islRoar");
    if (btn) { btn.disabled = true; if (btn.classList) btn.classList.add("cool"); }
    laterCool(function () {
      var b = document.getElementById("islRoar");
      if (b) { b.disabled = false; if (b.classList) b.classList.remove("cool"); }
    }, 2500);
    if (view3d && view3d.player && window.G3D && window.G3D.playAnim) {
      try { window.G3D.playAnim(view3d.player, "attack", { once: true }); } catch (e0) {}
    }
    if (window.FX && window.FX.roar) { try { window.FX.roar("big"); } catch (e1) {} }
    var cnt = 0, until = now + 1700;
    (G.wilds || []).forEach(function (w) {
      if (!w || w.tired) return;
      var dx = w.x - G.px, dy = w.y - G.py;
      if (Math.sqrt(dx * dx + dy * dy) > 420) return;
      w.scareUntil = until;
      w._tx = null;
      w._wt = until + 1400 + Math.random() * 1600;
      cnt++;
    });
    if (App) App.toast(cnt ? "📣 吼叫！附近 " + cnt + " 只恐龙被吓了一跳，往后退开了" : "📣 吼叫！附近没有恐龙回应");
    syncRunKey();
  }
  /* v152：👃 嗅探——提示最近宝箱/物品/化石/建筑/未累倒野龙的方向与步数，并在地上亮金圈，4s 冷却 */
  function doSniff() {
    if (!G || G.paused) return;
    var now = Date.now();
    if (G.sniffUntil && now < G.sniffUntil) { if (App) App.toast("👃 鼻子还在休息，稍等一会儿再闻～"); return; }
    G.sniffUntil = now + 4000;
    var btn = document.getElementById("islSniff");
    if (btn) { btn.disabled = true; if (btn.classList) btn.classList.add("cool"); }
    laterCool(function () {
      var b = document.getElementById("islSniff");
      if (b) { b.disabled = false; if (b.classList) b.classList.remove("cool"); }
    }, 4000);
    var best = null, bd = 1e9;
    function consider(x, y, label, icon) {
      var d = Math.sqrt((x - G.px) * (x - G.px) + (y - G.py) * (y - G.py));
      if (d < bd) { bd = d; best = { x: x, y: y, label: label, icon: icon }; }
    }
    (G.chests || []).forEach(function (c) { consider(c.x, c.y, "宝箱", "🎁"); });
    (G.items || []).forEach(function (it) { consider(it.x, it.y, it.rare ? "稀有经验星" : "经验星", "✨"); });
    (G.fossils || []).forEach(function (f) { consider(f.x, f.y, "化石丘", "🦴"); });
    (G.buildings || []).forEach(function (b) { consider(b.x, b.y, b.name, b.icon); });
    (G.wilds || []).forEach(function (w) { if (!w.tired) consider(w.x, w.y, w.name, "🦖"); });
    if (!best) { G.sniffTarget = null; if (App) App.toast("👃 周围静悄悄的，什么也没闻到…"); return; }
    var dx = best.x - G.px, dy = best.y - G.py;
    var dirs = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"];
    var idx = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    idx = ((idx % 8) + 8) % 8;
    var steps = Math.max(1, Math.round(bd / SCALE));
    G.sniffTarget = { x: best.x, y: best.y, until: now + 4000, label: best.label };
    if (App) App.toast("👃 闻到「" + best.icon + " " + best.label + "」：在" + dirs[idx] + "方向，约 " + steps + " 步");
  }

  function refreshHud() {
    if (!G) return;
    var c = document.getElementById("islCount"); if (c) c.textContent = G.collected;
    var cc = document.getElementById("islChestCount"); if (cc) cc.textContent = G.chests.length;
    var dx = document.getElementById("islDex"); if (dx) dx.textContent = S.dexCount();
    var q = document.getElementById("islQuest");
    if (q && G.quest) {
      q.textContent = G.quest.done ? ("✅ 找到了：" + G.quest.text) : (G.quest.icon + " " + G.quest.text + (G.quest.left ? " · 还有约 " + G.quest.left + " 步" : ""));
    }
  }

  function syncFollow() {
    if (!G) return;
    var party = S.partyList();
    var old = G.follow || [];
    G.follow = party.map(function (id, i) {
      var f = old[i];
      return f ? { x: f.x, y: f.y } : { x: G.px - 46 * (i + 1), y: G.py + 16 };
    });
  }
  function hideLabel(el) { if (!el || !el.style) return; el.style.opacity = "0"; el.style.visibility = "hidden"; }

  function buildLabelsHTML() {
    var has3d = !!(view3d && view3d.view);
    var active = S.getActive();
    var sp = (D.SPECIES[active && active.id]) || { name: "我" };
    var html = '<div class="isl-label isl-player" id="islPlayer" data-isl="player"><span class="isl-player-name">' + esc(sp.name || "我") + "</span></div>";
    (G.wilds || []).forEach(function (w) {
      html += '<div class="isl-label isl-wild' + (w.tired ? " tired" : "") + '" data-wild="' + w.id + '"><span class="isl-name">' + (w.tired ? "💤 " : "") + esc(w.name) + "</span></div>";
    });
    if (!has3d) {
      (G.items || []).forEach(function (it) {
        html += '<div class="isl-label isl-item' + (it.rare ? " rare" : "") + '" data-item="' + it.id + '">' + (it.rare ? "🎁" : "✨") + "</div>";
      });
      (G.fossils || []).forEach(function (f) {
        html += '<div class="isl-label isl-fossil" data-fossil="' + f.id + '">🦴</div>';
      });
      (G.follow || []).forEach(function (f, i) {
        html += '<div class="isl-label isl-follow" data-follow="' + i + '">🦕</div>';
      });
    }
    (G.chests || []).forEach(function (c, i) {
      html += has3d
        ? '<div class="isl-label isl-chest isl-hit" data-chest="' + i + '" aria-label="宝箱"></div>'
        : '<div class="isl-label isl-chest" data-chest="' + i + '">🎁</div>';
    });
    (G.buildings || []).forEach(function (b, i) {
      html += '<div class="isl-label isl-building' + (b.visited ? " visited" : "") + '" data-b="' + i + '">' +
        (has3d ? "" : '<span class="isl-building-icon">' + b.icon + "</span>") +
        '<span class="isl-building-name">' + esc(b.name) + "</span></div>";
    });
    return html;
  }

  function dropItemVisual(id) {
    var box = document.getElementById("islLabels");
    var lbl = box && box.querySelector ? box.querySelector('[data-item="' + id + '"]') : null;
    if (lbl && lbl.parentNode) lbl.parentNode.removeChild(lbl);
    if (domEls && domEls.items) delete domEls.items[id];
    if (view3d && view3d.view && view3d.items && view3d.items[id]) {
      var o = view3d.items[id];
      view3d.view.scene.remove(o);
      if (window.G3D && window.G3D.disposeObj) window.G3D.disposeObj(o);
      var idx = view3d.dyn.indexOf(o); if (idx >= 0) view3d.dyn.splice(idx, 1);
      delete view3d.items[id];
    }
  }

  /* v152：增量同步——只增删变化了的实体，不再每次销毁重建玩家/伙伴/已有野龙（消除闪模与动画重置） */
  function syncWorld() {
    if (!G) return;
    syncFollow();
    var box = document.getElementById("islLabels");
    if (box) {
      box.innerHTML = buildLabelsHTML();
      box.querySelectorAll(".isl-chest").forEach(function (el) {
        el.addEventListener("click", function (ev) {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          var i = parseInt(el.getAttribute("data-chest"), 10);
          var c = G.chests[i];
          if (!c) return;
          if (Math.sqrt((c.x - G.px) * (c.x - G.px) + (c.y - G.py) * (c.y - G.py)) > 125) { setMoveTarget(c.x, c.y); return; }
          clearMoveTarget();
          openChest(i);
        });
      });
    }
    /* 标签元素映射在降级（无 WebGL）模式也要建立，否则标签永远不定位/不可见 */
    domEls = { player: null, wilds: {}, follows: {}, items: {}, chests: {}, fossils: {}, buildings: [] };
    if (box) {
      domEls.player = box.querySelector(".isl-player");
      G.wilds.forEach(function (w) { domEls.wilds[w.id] = box.querySelector('[data-wild="' + w.id + '"]'); });
      (G.follow || []).forEach(function (f, i) { domEls.follows[i] = box.querySelector('[data-follow="' + i + '"]'); });
      G.items.forEach(function (it) { domEls.items[it.id] = box.querySelector('[data-item="' + it.id + '"]'); });
      G.chests.forEach(function (c, i) { domEls.chests[i] = box.querySelector('[data-chest="' + i + '"]'); });
      G.fossils.forEach(function (f) { domEls.fossils[f.id] = box.querySelector('[data-fossil="' + f.id + '"]'); });
      G.buildings.forEach(function (b, i) { domEls.buildings[i] = box.querySelector('[data-b="' + i + '"]'); });
    }
    if (!view3d || !view3d.view) { updateVisuals(0); return; }
    var G3D = window.G3D;
    if (!view3d.wilds) view3d.wilds = {};
    if (!view3d.items) view3d.items = {};
    if (!view3d.chests) view3d.chests = {};
    if (!view3d.fossils) view3d.fossils = {};
    if (!view3d.followers) view3d.followers = [];
    var active = S.getActive();
    var activeSp = (active && D.SPECIES && D.SPECIES[active.id]) || {};
    var stages = [0.82, 0.9, 1.0, 1.08, 1.16];
    var stageIdx = S.shownStage ? S.shownStage(active) : 2;
    var aplan = activePlan();
    var equipKey = "";
    try { equipKey = JSON.stringify((active && active.equip) || {}); } catch (e0) {}
    var psig = ((active && active.id) || "p") + "|" + aplan + "|" + stageIdx + "|" + equipKey;
    if (!view3d.player || view3d.playerSig !== psig) {
      if (view3d.player) removeDynObj(view3d.player);
      view3d.player = addDynObj(G3D.dino(aplan, {
        scale: stages[stageIdx] || 1, stage: stageIdx,
        seed: (active && active.id) || "p", hue: activeSp.hue, p: activeSp.p, flags: activeSp.flags,
        equip: (active && active.equip) || null, model: dinoModelReady(aplan)
      }));
      view3d.playerSig = psig;
    }
    /* 伙伴：只有队伍组成/阶段/装备变化时才重建伙伴模型（通常只有新驯服时才变） */
    var partyIds = S.partyList();
    var fsig = partyIds.map(function (sid) {
      var sp = (D.SPECIES && D.SPECIES[sid]) || {};
      var fd = (sid && S.getDino) ? S.getDino(sid) : null;
      var fst = fd && S.shownStage ? S.shownStage(fd) : 2;
      var ek = ""; try { ek = JSON.stringify((fd && fd.equip) || {}); } catch (e1) {}
      return sid + "|" + (sp.plan || "ther") + "|" + fst + "|" + ek;
    }).join(";");
    if (view3d.partySig !== fsig) {
      (view3d.followers || []).forEach(function (o) { removeDynObj(o); });
      view3d.followers = (G.follow || []).map(function (f, i) {
        var sid = partyIds[i];
        var sp = (sid && D.SPECIES[sid]) || {};
        var fd = (sid && S.getDino) ? S.getDino(sid) : null;
        var fst = fd && S.shownStage ? S.shownStage(fd) : 2;
        var fsc = [0.82, 0.9, 1.0, 1.08, 1.16][fst] || 1;
        var fplan = sp.plan || "ther";
        return addDynObj(G3D.dino(fplan, {
          scale: fsc * 0.86, stage: fst, seed: sid || ("f" + i),
          hue: sp.hue, p: sp.p, flags: sp.flags, equip: (fd && fd.equip) || null, model: dinoModelReady(fplan)
        }));
      });
      view3d.followPrev = [];
      view3d.partySig = fsig;
    }
    /* 野龙：已存在的保留实例（不重置行走/动画），只补新刷的、删已走的 */
    var seenWild = {};
    G.wilds.forEach(function (w) {
      seenWild[w.id] = true;
      var d = view3d.wilds[w.id];
      if (!d) {
        var wsp = (w.speciesId && D.SPECIES[w.speciesId]) || {};
        var wtier = Math.max(1, Math.min(4, wsp.tier || 1));
        d = addDynObj(G3D.dino(w.plan, {
          scale: 0.85 + (wtier - 1) * 0.15, stage: 2,
          seed: w.speciesId || (w.plan + w.id), hue: wsp.hue, p: wsp.p, flags: wsp.flags,
          tired: w.tired, model: dinoModelReady(w.plan)
        }));
        view3d.wilds[w.id] = d;
      } else if (d.userData) {
        d.userData.tired = !!w.tired;
      }
    });
    Object.keys(view3d.wilds).forEach(function (id) {
      if (seenWild[id]) return;
      removeDynObj(view3d.wilds[id]);
      delete view3d.wilds[id];
      if (view3d.wildPrev) delete view3d.wildPrev[id];
    });
    /* 物品 */
    var seenItem = {};
    G.items.forEach(function (it) {
      seenItem[it.id] = true;
      if (!view3d.items[it.id]) view3d.items[it.id] = addDynObj(G3D.star(it.rare));
    });
    Object.keys(view3d.items).forEach(function (id) {
      if (seenItem[id]) return;
      removeDynObj(view3d.items[id]);
      delete view3d.items[id];
    });
    /* 宝箱：按 id 对应（不再用会因删除而移位的下标） */
    var seenChest = {};
    G.chests.forEach(function (c) {
      if (c.id == null) c.id = "ch" + (uid++);
      seenChest[c.id] = true;
      if (!view3d.chests[c.id]) view3d.chests[c.id] = addDynObj(G3D.chest());
    });
    Object.keys(view3d.chests).forEach(function (id) {
      if (seenChest[id]) return;
      removeDynObj(view3d.chests[id]);
      delete view3d.chests[id];
    });
    /* 化石 */
    var seenFossil = {};
    G.fossils.forEach(function (f) {
      seenFossil[f.id] = true;
      if (!view3d.fossils[f.id]) view3d.fossils[f.id] = addDynObj(G3D.fossil());
    });
    Object.keys(view3d.fossils).forEach(function (id) {
      if (seenFossil[id]) return;
      removeDynObj(view3d.fossils[id]);
      delete view3d.fossils[id];
    });
    updateVisuals(0);
  }

  function updateVisuals(dt) {
    if (!G) return;
    var fallback = !view3d || !view3d.view;
    var vs = viewportSize();
    var els = domEls;
    var t = view3d ? (view3d.t += dt) : (G._vt = (G._vt || 0) + dt);

    function place(el, px, py, height, maxPx, dim) {
      if (!el) return;
      if (fallback) {
        var fx = vs.w / 2 + (px - G.px) * 0.38;
        var fy = vs.h / 2 + (py - G.py) * 0.38;
        var inView = fx > 8 && fx < vs.w - 8 && fy > 8 && fy < vs.h - 8;
        el.style.left = Math.round(fx) + "px";
        el.style.top = Math.round(fy) + "px";
        el.style.opacity = inView ? String(dim == null ? 1 : dim) : "0";
        el.style.visibility = inView ? "visible" : "hidden";
        return;
      }
      var d = Math.sqrt((px - G.px) * (px - G.px) + (py - G.py) * (py - G.py));
      var lim = maxPx || 1200;
      if (d > lim) { hideLabel(el); return; }
      var wx = toX(px), wz = toZ(py), wy = groundY(px, py) + height;
      var p = view3d.view.project({ x: wx, y: wy, z: wz });
      if (!p.in || p.behind) { hideLabel(el); return; }
      var fade = d > lim * 0.72 ? 1 - (d - lim * 0.72) / (lim * 0.28) : 1;
      var op = Math.max(0.2, fade) * (dim == null ? 1 : dim);
      el.style.left = Math.round(p.x) + "px";
      el.style.top = Math.round(p.y) + "px";
      el.style.opacity = String(Math.round(op * 100) / 100);
      el.style.visibility = "visible";
    }

    if (!fallback) {
      var G3D = window.G3D;
      if (jump.y > 0.001 || jump.vy > 0.001) {
        jump.vy -= 18 * dt; jump.y += jump.vy * dt;
        if (jump.y <= 0) { jump.y = 0; jump.vy = 0; }
      }
      var gy = groundY(G.px, G.py);
      var pl = view3d.player;
      if (pl) {
        pl.position.set(toX(G.px), gy + jump.y, toZ(G.py));
        if (G.dirX != null && G.dirY != null && (Math.abs(G.dirX) > 0.001 || Math.abs(G.dirY) > 0.001)) {
          var tyaw = Math.atan2(G.dirX, G.dirY);
          if (view3d.lastFacing == null) view3d.lastFacing = tyaw;
          var diff = tyaw - view3d.lastFacing;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          view3d.lastFacing += diff * Math.min(1, dt * 12);
        }
        pl.rotation.y = view3d.lastFacing || 0;
        G3D.animateDino(pl, t, !!G.moving, G.moving ? (G.sprinting ? 1.35 : 1) : 0.5);
      }
      (G.follow || []).forEach(function (f, i) {
        var d = view3d.followers && view3d.followers[i];
        if (!d) return;
        var prev = view3d.followPrev && view3d.followPrev[i];
        var moved = !!(prev && dt > 0 && Math.sqrt((f.x - prev.x) * (f.x - prev.x) + (f.y - prev.y) * (f.y - prev.y)) > 0.5);
        if (!view3d.followPrev) view3d.followPrev = [];
        view3d.followPrev[i] = { x: f.x, y: f.y };
        d.position.set(toX(f.x), groundY(f.x, f.y) + 0.02, toZ(f.y));
        if (moved) d.rotation.y = Math.atan2(f.x - prev.x, f.y - prev.y);
        G3D.animateDino(d, t + i * 0.4, moved, 0.9);
      });
      if (!view3d.wildPrev) view3d.wildPrev = {};
      G.wilds.forEach(function (w) {
        var d = view3d.wilds && view3d.wilds[w.id];
        if (!d) return;
        var prev = view3d.wildPrev[w.id];
        var mvx = prev ? w.x - prev.x : 0, mvy = prev ? w.y - prev.y : 0;
        var movedN = Math.abs(mvx) + Math.abs(mvy) > 0.06;
        view3d.wildPrev[w.id] = { x: w.x, y: w.y };
        var fly = (w.plan === "pter" && !w.tired);
        var wy = groundY(w.x, w.y) + (fly ? 0.85 + Math.sin(t * 2.2 + (w.id || 0)) * 0.16 : 0.02);
        d.position.set(toX(w.x), wy, toZ(w.y));
        if (movedN) d.rotation.y = Math.atan2(mvx, mvy);
        else if (fly) d.rotation.y = t * 0.4 + (w.id || 0);
        if (d.userData) d.userData.tired = !!w.tired;
        G3D.animateDino(d, t + ((w.id || 0) % 7) * 0.3, movedN || fly, movedN ? (w === eco.prey ? 0.95 : 1.0) : 0.55);
      });
      G.items.forEach(function (it, i) {
        var d = view3d.items && view3d.items[it.id];
        if (!d) return;
        d.position.set(toX(it.x), groundY(it.x, it.y) + 0.9 + Math.sin(t * 2.2 + i) * 0.14, toZ(it.y));
        d.rotation.y = t * 1.8 + i;
      });
      G.chests.forEach(function (c) {
        if (c.id == null) c.id = "ch" + (uid++);
        var d = view3d.chests && view3d.chests[c.id];
        if (!d) return;
        d.position.set(toX(c.x), groundY(c.x, c.y) + 0.02, toZ(c.y));
      });
      G.fossils.forEach(function (f) {
        var d = view3d.fossils && view3d.fossils[f.id];
        if (!d) return;
        d.position.set(toX(f.x), groundY(f.x, f.y) + 0.02, toZ(f.y));
      });
      if (view3d.water) view3d.water.position.y = Math.sin(t * 0.9) * 0.035;
      if (view3d.clouds) view3d.clouds.rotation.y = t * 0.003;
      if (view3d.marker) {
        if (G.moveTarget) {
          view3d.marker.visible = true;
          view3d.marker.position.set(toX(G.moveTarget.x), groundY(G.moveTarget.x, G.moveTarget.y) + 0.1, toZ(G.moveTarget.y));
          var ms = 0.85 + Math.sin(t * 5) * 0.15;
          view3d.marker.scale.set(ms, ms, ms);
        } else view3d.marker.visible = false;
      }
      if (view3d.sniff) {
        var stg = G.sniffTarget;
        if (stg && Date.now() < stg.until) {
          view3d.sniff.visible = true;
          view3d.sniff.position.set(toX(stg.x), groundY(stg.x, stg.y) + 0.14, toZ(stg.y));
          var sns = 0.92 + Math.sin(t * 4.2) * 0.12;
          view3d.sniff.scale.set(sns, sns, sns);
        } else view3d.sniff.visible = false;
      }
      if (view3d.rig) {
        view3d.rig.setTarget(toX(G.px), gy + 1.35 + jump.y * 0.5, toZ(G.py));
        view3d.rig.update(dt);
      }
      /* 相机最低保持在地形上方，别插进山坡 */
      var camObj = view3d.view.camera;
      var camMinY = groundY(fromX(camObj.position.x), fromZ(camObj.position.z)) + 0.55;
      if (camObj.position.y < camMinY) {
        camObj.position.y = camMinY;
        if (view3d.rig) camObj.lookAt(view3d.rig.cur);
      }
      if (!view3d.lost) view3d.view.render();
    }

    if (els) {
      var plSc = (view3d && view3d.player && view3d.player.userData && view3d.player.userData.scale) || 1;
      var plTop = topHeight(view3d && view3d.player, 1.8);
      place(els.player, G.px, G.py, plTop * plSc + 0.35, 99999);
      G.wilds.forEach(function (w) {
        var wd = view3d && view3d.wilds && view3d.wilds[w.id];
        var wsc = (wd && wd.userData && wd.userData.scale) || 1;
        var wtop = topHeight(wd, 1.75) + ((w.plan === "pter" && !w.tired) ? 0.85 : 0);
        if (els.wilds[w.id]) place(els.wilds[w.id], w.x, w.y, w.tired ? 1.05 * wsc + 0.15 : wtop * wsc + 0.25, 1250);
      });
      (G.follow || []).forEach(function (f, i) { if (els.follows[i]) place(els.follows[i], f.x, f.y, 1.85, 1000); });
      G.items.forEach(function (it) { if (els.items[it.id]) place(els.items[it.id], it.x, it.y, 1.55, 950); });
      G.chests.forEach(function (c, i) { if (els.chests[i]) place(els.chests[i], c.x, c.y, 1.05, 1000); });
      G.fossils.forEach(function (f) { if (els.fossils[f.id]) place(els.fossils[f.id], f.x, f.y, 1.05, 950); });
      G.buildings.forEach(function (b, i) {
        var h = (b.icon === "🏛️" || b.icon === "🗿" || b.icon === "🗼" || b.icon === "🏠") ? 4.4 : 3.6;
        if (els.buildings[i]) place(els.buildings[i], b.x, b.y, h, 1900, b.visited ? 0.78 : 1);
      });
    }
  }

  function render() {
    var view = document.getElementById("view");
    // v146：场景还在（宝箱/驯服弹窗关闭后刷新）→ 只刷新 HUD 和实体，不重建 WebGL 上下文
    if (view3d && !view3d.lost && document.getElementById("isl3dCanvas")) {
      try {
        syncFollow();
        refreshHud();
        syncWorld();
        startLoop();
        return;
      } catch (e) {
        no3D = true;
        try { dispose3D(); } catch (e0) {}
      }
    }
    dispose3D();
    G.follow = [];
    syncFollow();
    var party = S.partyList();
    view.innerHTML =
      '<div class="view isl-view">' +
      '<div class="isl-hud">' +
        '<div class="isl-hud-txt">🏝️ 3D 小岛 · 收获 <b id="islCount">' + G.collected + '</b> · 宝箱 <b id="islChestCount">' + G.chests.length + '</b> · 🦕 图鉴 <b id="islDex">' + S.dexCount() + '</b> · ⭐ ' + S.state.stars +
          (partyBadges() ? " · " + partyBadges() : "") +
          (S.stationCount && S.stationCount() ? " · 🔬 " + S.stationCount() : "") + "</div>" +
        (G.quest ? '<div class="isl-quest" id="islQuest">' + G.quest.icon + " " + esc(G.quest.text) +
          (G.quest.left ? " · 还有约 " + G.quest.left + " 步" : "") + "</div>" : "") +
        '<button class="btn ghost sm" id="islBack">离开小岛</button>' +
      "</div>" +
      '<div class="isl-mapbox">' +
        '<div class="isl-viewport isl-3d" id="islViewport">' +
          '<canvas id="isl3dCanvas"></canvas>' +
          '<div class="isl-labels" id="islLabels"></div>' +
          '<div class="isl-minimap" id="islMinimap">' +
            '<canvas id="islMmCanvas" width="124" height="124"></canvas>' +
          "</div>" +
          '<div class="isl-stick isl-stick-3d" id="islStick">' +
            '<div class="isl-stick-ring"></div>' +
            '<div class="isl-stick-knob" id="islStickKnob"></div>' +
            '<div class="isl-stick-hint">拖动</div>' +
          "</div>" +
          '<button class="isl-jump" id="islJump" aria-label="跳一跳">🦘</button>' +
          '<div class="isl-acts" id="islActs">' +
            '<button class="isl-mini" id="islRun" aria-label="按住奔跑，跑得更快">🏃</button>' +
            '<button class="isl-mini" id="islRoar" aria-label="吼叫，吓开附近的恐龙">📣</button>' +
            '<button class="isl-mini" id="islSniff" aria-label="嗅探最近的宝箱、化石或恐龙">👃</button>' +
          "</div>" +
          '<button class="isl-act" id="islAction" hidden>' +
            '<span class="isl-act-ico" id="islActIco">🎁</span>' +
            '<span class="isl-act-txt" id="islActTxt">开宝箱</span>' +
          "</button>" +
        "</div>" +
      "</div>" +
      "</div>" +
      '<div class="isl-tip isl-tip-3d">左手摇杆走 · <b>拖动转视角</b> · 点地面自动走 · 右下 🦘跳 / 🏃按住跑 / 📣吼叫 / 👃找宝箱；靠近宝箱、建筑、野龙会出现互动。</div>' +
      "</div>";

    view.querySelector("#islBack").addEventListener("click", function () {
      SFX.click();
      cleanup();
      if (App) App.go("home");
    });
    bindStick(document.getElementById("islStick"));
    var jb = document.getElementById("islJump");
    if (jb) jb.addEventListener("click", function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); tryJump(); });
    var runBtn = document.getElementById("islRun");
    if (runBtn) {
      runBtn.addEventListener("pointerdown", function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (!G || G.paused) return;
        runHeld = true;
        runPointerId = (ev && ev.pointerId != null) ? ev.pointerId : null;
        if (runBtn.setPointerCapture && ev && ev.pointerId != null) { try { runBtn.setPointerCapture(ev.pointerId); } catch (e0) {} }
        if (!runWinBound && window.addEventListener) {
          window.addEventListener("pointerup", releaseRun);
          window.addEventListener("pointercancel", releaseRun);
          runWinBound = true;
        }
        syncRunKey();
      });
      runBtn.addEventListener("pointerup", releaseRun);
      runBtn.addEventListener("pointercancel", releaseRun);
      runBtn.addEventListener("lostpointercapture", releaseRun);
    }
    var roarBtn = document.getElementById("islRoar");
    if (roarBtn) roarBtn.addEventListener("click", function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); doRoar(); });
    var sniffBtn = document.getElementById("islSniff");
    if (sniffBtn) sniffBtn.addEventListener("click", function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); doSniff(); });
    var actBtn = document.getElementById("islAction");
    if (actBtn) {
      actBtn.addEventListener("click", function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        doAction();
      });
    }
    if (!keysBound && window.addEventListener) {
      keysBound = true;
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
    }
    try { init3D(); } catch (e3d) { no3D = true; try { dispose3D(); } catch (e3d0) {} }
    var cvs = document.getElementById("isl3dCanvas");
    if (cvs) bindCamera(cvs);
    if (!view3d && jb) jb.style.display = "none";
    try {
      syncWorld();
    } catch (esw) {
      /* 3D 实体同步失败（例如显存/模型异常）：降级 2D 重来一次，不能让小岛没有事件绑定/循环 */
      no3D = true;
      try { dispose3D(); } catch (esw0) {}
      try { syncWorld(); } catch (esw1) {}
    }
    centerCamera();
    renderMinimap();
    startLoop();
    startTimers();
  }

  function onKeyDown(e) {
    if (!G || G.paused) return;
    if (e.key === "Shift" || e.code === "ShiftLeft" || e.code === "ShiftRight") { runKey = true; syncRunKey(); return; }
    if (e.key === " " || e.code === "Space") { tryJump(); try { e.preventDefault(); } catch (er2) {} return; }
    var m = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    var k = m[e.key];
    if (k) { keys[k] = true; clearMoveTarget(); try { e.preventDefault(); } catch (er) {} }
  }
  function onKeyUp(e) {
    if (e.key === "Shift" || e.code === "ShiftLeft" || e.code === "ShiftRight") { runKey = false; syncRunKey(); return; }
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
      var pid = ev.pointerId;
      stick.active = true;
      setStickFromPoint(el, ev.clientX, ev.clientY);
      bindPointerMove = function (e2) {
        if (e2 && e2.pointerId !== undefined && e2.pointerId !== pid) return;
        if (e2 && e2.preventDefault) e2.preventDefault();
        setStickFromPoint(el, e2.clientX, e2.clientY);
      };
      bindPointerUp = function (e2) {
        if (e2 && e2.pointerId !== undefined && e2.pointerId !== pid) return;
        resetStick();
      };
      if (window.addEventListener) {
        window.addEventListener("pointermove", bindPointerMove);
        window.addEventListener("pointerup", bindPointerUp);
        window.addEventListener("pointercancel", bindPointerUp);
      }
    });
  }

  function setMoveTarget(x, y) {
    if (!G || G.paused) return;
    G.moveTarget = {
      x: Math.max(30, Math.min(MAP_W - 30, x)),
      y: Math.max(30, Math.min(MAP_H - 30, y))
    };
  }
  function clearMoveTarget() {
    if (G) G.moveTarget = null;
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
    /* v96：小岛不再发星星（20 分钟走路能刷 150~400⭐，学习一轮只有 3⭐ —— 孩子的最优策略
      变成了去岛上走路）。捡到东西给经验，探索和驯服的乐趣一样都在。 */
    var here = biomeAt(G.px, G.py);
    var bonus = (S.isStationOpen && S.isStationOpen(here)) ? 1 : 0;
    var xpGot = (it.rare ? 4 : 2) + bonus * 1;
    S.addXP(xpGot);
    S.save();
    if (window.FX) FX.play("pickup");
    if (App) App.toast("✨ 经验 +" + xpGot + (bonus ? "（研究站加成）" : ""));
    refreshHud();
    renderMinimap();
    if (G.items.length === 0) { spawnItems(12); syncWorld(); }
    else dropItemVisual(it.id);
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
        var sp = Math.min(d - stop, (G.sprinting ? 760 : 420) * (dt || 0.05));
        f.x += dx / d * sp;
        f.y += dy / d * sp;
      }
    }
  }

  function centerCamera() {
    if (!G) return;
    if (view3d && view3d.rig) {
      view3d.rig.setTarget(toX(G.px), groundY(G.px, G.py) + 1.4, toZ(G.py));
      view3d.rig.snap();
    }
  }

  /* ---------- 小地图（v101）----------
   * 以前是一堆小圆点铺在 96px 的格子里，还挂在 .isl-view 上 —— 被 HUD 盖住了，等于没有。
   * 现在：锚在地图右上角、124px、canvas 真画地形，每 0.12 秒重画一次（跟着人走实时变化）。
   * 画什么：地形色块 / 湖（蓝）/ 建筑图标 / 宝箱 / 化石 / 掉落 / 野生恐龙 / 跟随伙伴 / 玩家箭头 / 视野框。
   * 明显信息：正上方 N 指北、底下一条「🌿草地 · 🎁2 🦖3 🏛️1」的数、右下角比例尺。
   */
  var MM_SIZE = 124;
  function mmRange() {
    var ex = (S && S.expertiseSet) ? S.expertiseSet() : null;
    return MM_BASE_RANGE * (ex && ex.sniff ? 1.35 : 1);
  }
  var MM_WORLD_PX = 256;
  function buildMmWorld() {
    if (typeof document === "undefined" || !document.createElement) return null;
    var cv = document.createElement("canvas");
    if (!cv || !cv.getContext) return null;
    cv.width = MM_WORLD_PX; cv.height = MM_WORLD_PX;
    var g = cv.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#0a1a26";
    g.fillRect(0, 0, MM_WORLD_PX, MM_WORLD_PX);
    var kk = MM_WORLD_PX / MAP_W;
    (G.biomes || []).forEach(function (b) {
      if (!b || !b.w || !b.h) return;
      g.fillStyle = (BIOME_META[b.kind] || BIOME_META.grass).color;
      g.fillRect((b.x - b.w / 2) * kk, (b.y - b.h / 2) * kk, Math.max(1, b.w * kk), Math.max(1, b.h * kk));
    });
    return cv;
  }
  function renderMinimap() {
    var cv = document.getElementById("islMmCanvas");
    if (!cv || !cv.getContext || !G) return;
    var R = mmRange();
    var dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
    var px = Math.round(MM_SIZE * dpr);
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    var g = cv.getContext("2d");
    if (!g || !g.setTransform) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, MM_SIZE, MM_SIZE);
    var k = MM_SIZE / (2 * R);
    var cx = MM_SIZE / 2, cy = MM_SIZE / 2;
    function X(wx) { return (wx - G.px) * k + cx; }
    function Y(wy) { return (wy - G.py) * k + cy; }
    function near(x, y) { return Math.abs(x - G.px) <= R * 1.05 && Math.abs(y - G.py) <= R * 1.05; }

    /* 底：地图之外是深色海面（小岛四周是水） */
    g.fillStyle = "#071320";
    g.fillRect(0, 0, MM_SIZE, MM_SIZE);

    /* 地形是静态的：整张小岛先画进一张 256px 的缩略图，这里只裁一块出来画。
       以前每帧重画 16 个色块（≈160 次路径 API），现在每帧 1 次 drawImage。 */
    if (!G.mmWorld) G.mmWorld = buildMmWorld();
    if (G.mmWorld && g.drawImage) {
      var kk = MM_WORLD_PX / MAP_W;
      var halfPx = R * kk;
      g.drawImage(G.mmWorld, G.px * kk - halfPx, G.py * kk - halfPx, halfPx * 2, halfPx * 2, 0, 0, MM_SIZE, MM_SIZE);
    } else {
      G.biomes.forEach(function (b) {
        if (!b || !b.w || !b.h) return;
        var bx = X(b.x - b.w / 2), by = Y(b.y - b.h / 2);
        g.fillStyle = (BIOME_META[b.kind] || BIOME_META.grass).color;
        g.fillRect(bx, by, Math.max(3, b.w * k), Math.max(3, b.h * k));
      });
    }


    /* 实体：建筑用图标（孩子认得），其它用彩色点 */
    var nChest = 0, nWild = 0, nBld = 0, nItem = 0, nFossil = 0;
    G.buildings.forEach(function (b) {
      if (!near(b.x, b.y)) return;
      nBld++;
      var bx = X(b.x), by = Y(b.y);
      g.font = "12px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(b.icon || "🏛️", bx, by);
      /* 名字写在图标下面：带深色描边，压在草色上也看得清 */
      g.font = "12px system-ui, sans-serif";
      g.lineWidth = 2.5;
      g.strokeStyle = "rgba(6,12,20,.85)";
      g.strokeText(b.name || "", bx, by + 12);
      g.fillStyle = b.visited ? "rgba(210,220,235,.62)" : "#fff6dc";
      g.fillText(b.name || "", bx, by + 12);
    });
    G.fossils.forEach(function (f) {
      if (!near(f.x, f.y)) return;
      nFossil++;
      g.fillStyle = "#f2e7c9";
      g.fillRect(X(f.x) - 1, Y(f.y) - 1, 2, 2);
    });
    G.items.forEach(function (it) {
      if (!near(it.x, it.y)) return;
      nItem++;
      g.fillStyle = it.rare ? "#ffd166" : "#9be7ff";
      var ir = it.rare ? 2.4 : 1.6;
      g.fillRect(X(it.x) - ir, Y(it.y) - ir, ir * 2, ir * 2);
    });
    G.chests.forEach(function (c) {
      if (!near(c.x, c.y)) return;
      nChest++;
      g.fillStyle = "#ffd166";
      g.shadowColor = "rgba(255,210,90,.9)";
      g.shadowBlur = 6;
      g.fillRect(X(c.x) - 3, Y(c.y) - 3, 6, 6);
      g.shadowBlur = 0;
    });
    G.wilds.forEach(function (w) {
      if (!near(w.x, w.y)) return;
      nWild++;
      g.fillStyle = w.tired ? "#8a6d6d" : "#ff6b6b";
      g.fillRect(X(w.x) - 2.8, Y(w.y) - 2.8, 5.6, 5.6);
    });
    (G.follow || []).forEach(function (f) {
      if (!f) return;
      g.fillStyle = "#7fb6ff";
      g.fillRect(X(f.x) - 2.4, Y(f.y) - 2.4, 4.8, 4.8);
    });

    /* 范围外最近的东西：贴在对应的边缘，告诉孩子"那边有" —— 不然视野一收小，图就空成一片 */
    var edges = { bld: 0, chest: 0, wild: 0 };
    function nearest(list, filter) {
      var best = null, bd = 1e9;
      (list || []).forEach(function (e) {
        if (!e || (filter && !filter(e))) return;
        var d2 = Math.hypot(e.x - G.px, e.y - G.py);
        if (d2 < bd) { bd = d2; best = e; }
      });
      return best ? { e: best, d: bd } : null;
    }
    function edgeAt(e) {
      var dx2 = e.x - G.px, dy2 = e.y - G.py;
      var dist = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
      var lim = MM_SIZE / 2 - 8;
      return { x: cx + dx2 / dist * lim, y: cy + dy2 / dist * lim };
    }
    var nb = nearest(G.buildings);
    if (nb && nb.d > R) {
      var p1 = edgeAt(nb.e);
      g.globalAlpha = 0.85;
      g.font = "12px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(nb.e.icon || "🏛️", p1.x, p1.y);
      g.globalAlpha = 1;
      edges.bld = 1;
    }
    var nc = nearest(G.chests);
    if (nc && nc.d > R) {
      var p2 = edgeAt(nc.e);
      g.fillStyle = "rgba(255,209,102,.9)";
      g.beginPath(); g.arc(p2.x, p2.y, 2.6, 0, Math.PI * 2); g.fill();
      edges.chest = 1;
    }
    var nw = nearest(G.wilds, function (w) { return !w.tired; });
    if (nw && nw.d > R) {
      var p3 = edgeAt(nw.e);
      g.fillStyle = "rgba(255,107,107,.85)";
      g.beginPath(); g.arc(p3.x, p3.y, 2.2, 0, Math.PI * 2); g.fill();
      edges.wild = 1;
    }

    /* 任务目标：范围内的画金圈，范围外贴边给方向 —— 图的任务就是"帮你找到它" */
    if (G.quest && !G.quest.done) {
      var qx = X(G.quest.x), qy = Y(G.quest.y);
      if (near(G.quest.x, G.quest.y)) {
        g.strokeStyle = "#ffd166";
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(qx, qy, 6.5, 0, Math.PI * 2); g.stroke();
      } else {
        var qdx = G.quest.x - G.px, qdy = G.quest.y - G.py;
        var qd = Math.sqrt(qdx * qdx + qdy * qdy) || 1;
        var lim2 = MM_SIZE / 2 - 8;
        g.fillStyle = "#ffd166";
        g.beginPath();
        g.arc(cx + qdx / qd * lim2, cy + qdy / qd * lim2, 3.4, 0, Math.PI * 2);
        g.fill();
      }
    }

    /* 玩家：绿色箭头，朝向最后移动的方向（不动就朝上） */
    var dx = G.dirX || 0, dy = G.dirY || -1;
    if (!dx && !dy) dy = -1;
    var ang = Math.atan2(dy, dx);
    g.save();
    g.translate(cx, cy);
    g.rotate(ang + Math.PI / 2);
    g.fillStyle = "#7ef0a8";
    g.shadowColor = "rgba(126,240,168,.9)";
    g.shadowBlur = 8;
    g.beginPath();
    g.moveTo(0, -6.5); g.lineTo(4.6, 5); g.lineTo(0, 2.4); g.lineTo(-4.6, 5);
    g.closePath();
    g.fill();
    g.restore();
    g.shadowBlur = 0;


    G.mmInfo = { chest: nChest, wild: nWild, bld: nBld, fossil: nFossil, item: nItem, range: Math.round(R), edge: edges };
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
        try {
          tick(dt);
          if (!G || G.paused) { rafId = null; return; }
          updateVisuals(dt);
        } catch (e) {
          /* v150：一帧渲染出错也不能把循环打断；优先降级到 2D 小岛并自动恢复 */
          if (!no3D) {
            no3D = true;
            try { dispose3D(); } catch (e0) {}
            if (window.console && console.warn) console.warn("island frame fallback:", e && e.message);
            try { render(); } catch (e1) {}
            return;
          }
        }
        rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);
    } else {
      loopTimer = setInterval(function () { if (G && !G.paused) { tick(0.045); if (G && !G.paused) updateVisuals(0.045); } }, 45);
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
        var cx = 0, cy = 0, ct = 0;
        do { cx = rnd(300, MAP_W - 300); cy = rnd(300, MAP_H - 300); } while (inWater(cx, cy) && ++ct < 40);
        G.chests.push({ id: "ch" + (uid++), x: cx, y: cy });
        renderMinimap();
        var cc = document.getElementById("islChestCount");
        if (cc) cc.textContent = G.chests.length;
        syncWorld();
        if (App) App.toast("🎁 岛上刷新了一个宝箱！");
      }
    }, 50000);
    if (wildTimer) clearInterval(wildTimer);
    wildTimer = setInterval(function () {
      if (!G || G.paused) return;
      if (G.wilds.length < 14 && Math.random() < 0.55) { spawnWild(1); syncWorld(); }
    }, 18000);
  }

  function tick(dt) {
    if (!G || G.paused) return;
    /* v150b：走到建筑/野龙完成任务后，停留 1.5 秒自动换下一个最近目标（不只是开宝箱才换） */
    if (G.quest && G.quest.done && G.quest.doneAt && Date.now() - G.quest.doneAt > 1500 && !G.activeWild) {
      G.quest = newQuest();
      refreshHud();
    }
    ecologyTick(dt);
    G.mmAcc = (G.mmAcc || 0) + dt;
    if (G.mmAcc >= 0.12) { G.mmAcc = 0; renderMinimap(); }
    checkBuildings();
    updateActionButton();

    /* v146：操控以镜头方向为“前”（摇杆上 = 远离镜头），和 3D 视角一致 */
    var sx = 0, sy = 0;
    if (keys.left) sx -= 1;
    if (keys.right) sx += 1;
    if (keys.up) sy -= 1;
    if (keys.down) sy += 1;
    if (stick.active && stick.mag > 0.06) { sx = stick.x * stick.mag; sy = stick.y * stick.mag; }
    var mag = Math.sqrt(sx * sx + sy * sy);
    if (mag > 1) { sx /= mag; sy /= mag; mag = 1; }
    var yaw = (view3d && view3d.rig) ? view3d.rig.yaw : 0;
    var ax = Math.cos(yaw) * sx + Math.sin(yaw) * sy;
    var ay = -Math.sin(yaw) * sx + Math.cos(yaw) * sy;
    var amag = Math.sqrt(ax * ax + ay * ay);

    if (amag < 0.08) {
      // 没有手动输入 → 走「点地行走」的目标
      if (G.moveTarget) {
        var tx = G.moveTarget.x - G.px, ty = G.moveTarget.y - G.py;
        var td = Math.sqrt(tx * tx + ty * ty);
        if (td <= 12) {
          clearMoveTarget();
          G.moving = false;
        } else {
          G.sprinting = sprintMul() > 1;
          var step = BASE_SPEED * stageSpeed() * 0.88 * dt * sprintMul();
          if (step > td) step = td;
          G.dirX = tx / td; G.dirY = ty / td;
          if (!tryStep(G.dirX * step, G.dirY * step)) { clearMoveTarget(); G.moving = false; return; }
          questTick(step);
          G.moving = true;
          moveFollowers(dt);
          collectNear();
          encounterNear();
          return;
        }
      }
      G.moving = false;
      return;
    }

    G.sprinting = sprintMul() > 1;
    var speed = BASE_SPEED * stageSpeed() * (0.42 + 0.58 * Math.min(1, mag)) * dt * sprintMul();
    var dx = ax / amag, dy = ay / amag;
    G.dirX = dx; G.dirY = dy;
    G.moving = tryStep(dx * speed, dy * speed);
    questTick(speed);
    moveFollowers(dt);
    collectNear();
    encounterNear();
  }

  function collectNear() {
    var removed = [];
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      if (Math.abs(it.x - G.px) < 52 && Math.abs(it.y - G.py) < 52) {
        G.items.splice(i, 1);
        G.collected++;
        var xpGot2 = it.rare ? 4 : 2;
        S.addXP(xpGot2);
        S.save();
        if (window.FX) FX.play("pickup");
        if (App) App.toast("✨ 经验 +" + xpGot2);
        removed.push(it.id);
        refreshHud();
        renderMinimap();
      }
    }
    if (!removed.length) return;
    if (G.items.length === 0) { spawnItems(12); syncWorld(); }
    else removed.forEach(dropItemVisual);
  }

  function checkBuildings() {
    for (var i = 0; i < G.buildings.length; i++) {
      var b = G.buildings[i];
      if (b.visited) continue;
      if (Math.abs(b.x - G.px) < 85 && Math.abs(b.y - G.py) < 85) {
        b.visited = true;
        S.addXP(2);
        S.save();
        var el = document.querySelector('.isl-building[data-b="' + i + '"]');
        if (el) el.classList.add("visited");
        if (window.FX) FX.play("pickup");
        if (App) App.toast(b.icon + " 发现「" + b.name + "」 ✨ +2");
        S.addGrowth("在小岛发现了" + b.name, b.icon);
        renderMinimap();
      }
    }
  }

  /* 真模型/程序化模型的可见高度（模型本地单位，乘 root.userData.scale 后是世界高度） */
  function topHeight(obj, fallback) {
    var u = obj && obj.userData;
    if (u && u.rigged && u.rigged.dims && u.rigged.dims.h) return u.rigged.dims.h;
    return fallback || 1.75;
  }
  /* 遭遇半径：长脖子/长尾的真模型（如雷龙）不能只量中心点，否则贴着尾巴不会触发 */
  function wildRadiusPx(w) {
    var d = view3d && view3d.wilds && view3d.wilds[w.id];
    var u = d && d.userData;
    var sc = (u && u.scale) || 1;
    var dims = u && u.rigged && u.rigged.dims;
    if (!dims) return 58;
    return Math.max(58, Math.min(120, Math.max(dims.w, dims.d) * sc * 16.5));
  }
  function encounterNear() {
    if (G.cooldownUntil && Date.now() < G.cooldownUntil) return;
    for (var i = 0; i < G.wilds.length; i++) {
      var w = G.wilds[i];
      if (w.tired) continue;
      var r = wildRadiusPx(w);
      if (Math.abs(w.x - G.px) < r && Math.abs(w.y - G.py) < r) { startEncounter(w); return; }
    }
  }

  /* ---------- 宝箱 ---------- */
  function rollChest() {
    var r = Math.random();
    var out = [];
    if (r < 0.42) {
      var bx = rnd(6, 14);
      S.addXP(bx); S.save();
      out.push({ type: "xp", n: bx });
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
      } else { var s2 = rnd(6, 12); S.addXP(s2); S.save(); out.push({ type: "xp", n: s2 }); }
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
      var s3 = rnd(10, 18); S.addXP(s3); S.save(); out.push({ type: "xp", n: s3 });
    }
    return out;
  }
  function chestLootHTML(out) {
    return out.map(function (l) {
      if (l.type === "xp") return '<div class="isl-chest-row">✨ 经验 +' + l.n + "</div>";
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
    if (view3d && view3d.player && window.G3D && G3D.playAnim) G3D.playAnim(view3d.player, "jump", { once: true });
    var loot = rollChest();
    G.chests.splice(i, 1);
    /* v150：开宝箱就算找到任务目标，不再出现"开了宝箱任务还挂在原地" */
    if (G.quest && !G.quest.done && G.quest.kind === "chest" &&
        (G.quest.ref === c || Math.sqrt(Math.pow(G.quest.x - c.x, 2) + Math.pow(G.quest.y - c.y, 2)) < 160)) {
      completeQuest(G.quest);
    }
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
      if (G.quest && G.quest.done) G.quest = newQuest();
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
    var got = cfg.initial || 0, q = null, forgiveLeft = cfg.forgive || 0;
    var speakT = 0, nextT = 0; // v127b：换题/关闭时清掉，消竞态
    var lastKind = null;
    function progressLabel() { return (cfg.hard ? "亲近度 " : "进度 ") + got + " / " + cfg.need; }
    function syncProgress() {
      var el = ov.querySelector(".tame-progress-inline");
      if (el) el.textContent = progressLabel();
    }

    function close(msg) {
      clearTimeout(speakT); clearTimeout(nextT);
      ov.innerHTML = "";
      G.paused = false;
      render();
      if (msg && App) App.toast(msg);
      if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
    }
    function nextQuestion() {
      clearTimeout(speakT); clearTimeout(nextT);
      if (got >= cfg.need) { close(); if (cfg.onDone) cfg.onDone(); return; }
      q = window.Quiz ? window.Quiz.any(S.state.gradeLevel || 1, !!S.state.allowAdvance) : null;
      /* v152：驯服题尽量轮换不同题型（连续同 kind 重抽，最多 4 次；化石/其它 quiz 不传 rotateKinds 保持原样） */
      if (cfg.rotateKinds && q) {
        var rtries = 0;
        while (lastKind && q && q.kind === lastKind && rtries < 4) {
          var q2 = window.Quiz ? window.Quiz.any(S.state.gradeLevel || 1, !!S.state.allowAdvance) : null;
          if (!q2) break;
          q = q2; rtries++;
        }
        if (q.kind) lastKind = q.kind;
      }
      if (!q || !q.opts || !q.opts.length) { close(); if (cfg.onDone) cfg.onDone(); return; }
      var opts = q.opts.map(function (o, i) {
        return '<button class="btn ghost tame-opt" data-i="' + i + '"' + (o.ok ? ' data-ok="1"' : "") + '>' + esc(o.text) + "</button>";
      }).join("");
      /* v127：阅读题必须把短文全文摆出来+可朗读——之前只渲染 q.show(📖) 孩子看不到故事没法做 */
      var readTxt = (q.passage ? (q.title ? q.title + "。" : "") + q.passage + "。" : "") + (q.prompt || "") + "。" + q.opts.map(function (o) { return o.text; }).join("，");
      ov.innerHTML = '<div class="overlay"><div class="sheet tame-sheet">' +
        '<div class="tame-head">' + cfg.title + '<span class="tame-progress-inline">' + progressLabel() + "</span></div>" +
        (cfg.sub ? '<div class="tame-sub">' + esc(cfg.sub) + "</div>" : "") +
        (q.passage ? '<div class="passage tame-passage"><div class="pt">📖 ' + esc(q.title || "阅读短文") + ' <span class="pt-hint">· 点一下听</span></div>' + esc(q.passage) + "</div>" : "") +
        '<div class="q-prompt">' + esc(q.prompt || "选一选") + "</div>" +
        (q.show && !q.passage ? '<div class="tame-show">' + esc(q.show) + "</div>" : "") +
        '<button class="btn blue sm" id="tameRead" style="margin:6px 0">🔊 读题（不认识字可以听）</button>' +
        (q.speak ? '<button class="btn blue sm" id="tameSay" style="margin:6px 0">🔊 听一听</button>' : "") +
        '<div class="tame-opts">' + opts + "</div>" +
        '<div class="tame-fb" id="tameFb"></div>' +
        '<button class="btn ghost sm" id="tameLater" style="margin-top:8px">下次再来</button>' +
        "</div></div>";
      function tameSpeak(txt) {
        if (window.Speak) window.Speak.speak(txt, { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } });
      }
      var readParts = (window.Quiz && window.Quiz.readParts) ? window.Quiz.readParts(q) : [];
      function tameSpeakParts() {
        var failOpt = { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } };
        if (window.Speak && window.Speak.speakParts && readParts.length) window.Speak.speakParts(readParts, readTxt, failOpt);
        else tameSpeak(readTxt);
      }
      var tr = document.getElementById("tameRead");
      if (tr) tr.addEventListener("click", function () { tameSpeakParts(); });
      /* v127b：听力题刺激是音频——补 q.speak 播放，否则岛上抽到「听一听是哪个字」没法答 */
      var ts = document.getElementById("tameSay");
      if (ts) ts.addEventListener("click", function () { tameSpeak(q.speak + "。" + q.speak); });
      ov.querySelectorAll(".tame-passage,.q-prompt").forEach(function (el) {
        el.style.cursor = "pointer";
        el.addEventListener("click", function () { tameSpeak(el.textContent); });
      });
      if (S.state.tts) speakT = setTimeout(function () {
        if (q.speak) tameSpeak(q.speak + "。" + q.speak);
        else tameSpeakParts();
      }, 350);
      var answered = false;
      ov.querySelectorAll(".tame-opt").forEach(function (b) {
        b.addEventListener("click", function () {
          if (answered) return;
          var o = q.opts[parseInt(b.getAttribute("data-i"), 10)];
          var fb = document.getElementById("tameFb");
          if (o && o.ok) {
            answered = true;
            var allOpts = ov.querySelectorAll(".tame-opt");
            for (var oi = 0; oi < allOpts.length; oi++) { allOpts[oi].disabled = true; allOpts[oi].classList.add("is-locked"); }
            got++;
            if (cfg.onChange) cfg.onChange(got);
            syncProgress();
            if (fb) fb.textContent = cfg.hard ? "答对啦！亲近度 +1（" + got + " / " + cfg.need + "）～" : "答对啦！它还想要更多～";
            if (window.FX) FX.play("pickup");
            nextT = setTimeout(nextQuestion, 220);
          } else if (forgiveLeft > 0 && fb) {
            forgiveLeft--;
            fb.textContent = "没关系，伙伴帮你稳住了它～再选一次（还能错 " + forgiveLeft + " 次）";
          } else if (cfg.hard && fb) {
            syncProgress();
            fb.textContent = "它有点紧张，这道题再试一次就好（亲近度不扣，现在是 " + got + " / " + cfg.need + "）。" + (q.explain ? " " + q.explain : "");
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
    /* v152b：按稀有度加难——tier 1/2/3/4 分别要答对 3/4/4/5 题；答错只重答当前题、不扣亲近度；中途离开进度保存在野龙身上，下次接着来 */
    var sp = (w.speciesId && D.SPECIES && D.SPECIES[w.speciesId]) || {};
    var tier = Math.max(1, Math.min(4, sp.tier || 1));
    var needMap = [3, 4, 4, 5];
    var need = needMap[tier - 1];
    var startGot = Math.max(0, Math.min(need - 1, w.tameGot || 0));
    var soothe = !!(S.expertiseSet && S.expertiseSet().soothe);
    openQuizCapture({
      title: "💤 " + esc(w.name) + " 累了，想认识你",
      sub: (startGot > 0 ? "上次已经亲近到 " + startGot + " / " + need + " 了，接着来～ " : "") +
        "答对 " + need + " 题就能安抚它：答错只要再试一次，不扣亲近度也不扣东西" +
        (soothe ? "；队里有安抚专家，可以帮你挡 1 次" : ""),
      need: need,
      initial: startGot,
      onChange: function (g) { w.tameGot = g; },
      forgive: soothe ? 1 : 0,
      hard: true,
      rotateKinds: true,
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
    runHeld = false; runKey = false; releaseRun(); syncRunKey();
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
    if (!G) return;
    var w = G.activeWild;
    try {
      if (result === "win" && w) {
        // v34：打赢不是消失，而是打累了——留在地图上等孩子来安抚驯服
        w.tired = true;
        try { S.addGrowth("小岛击败了「" + w.name + "」，它累了", "🏝️"); } catch (e1) {}
        if (App) App.toast("💤 「" + w.name + "」打累了，走近可以安抚驯服");
        G.collected++;
        // 胜利后把玩家挪开一点，避免立刻贴脸（v148：落点必须能站，不能推进湖里）
        safeShiftAway(w, 120);
      } else if (w) {
        // 逃跑/失败：挪开并加冷却，避免马上就再次触发（v148：同上）
        safeShiftAway(w, 90);
      }
    } finally {
      /* v150：不管前面发生什么，回岛必须把输入/暂停/目标全部复位，绝不能让小岛停在 frozen 状态 */
      keys = {};
      runHeld = false; runKey = false; releaseRun(); syncRunKey();
      resetStick();
      if (G) {
        G.moveTarget = null;
        G.cooldownUntil = Date.now() + 1500;
        G.activeWild = null;
        G.paused = false;
        try { render(); } catch (err) {
          no3D = true;
          try { dispose3D(); } catch (e2) {}
          if (window.console && console.warn) console.warn("island fallback to 2D:", err && err.message);
          try { render(); } catch (err2) {}
        }
      }
    }
  }

  function spawnWild(n) {
    for (var i = 0; i < n; i++) {
      var x = 0, y = 0, wt = 0;
      do {
        x = rnd(200, MAP_W - 200); y = rnd(200, MAP_H - 200);
        if (Math.abs(x - G.px) < 500 && Math.abs(y - G.py) < 500) { x = (x + 500) % (MAP_W - 300) + 150; }
      } while (inWater(x, y) && ++wt < 40);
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
        hx: x, hy: y,
        x: x, y: y
      });
    }
  }
  function spawnBuildings(n) {
    /* v148：从未用池里抽，不放回——旧版随机重试有约 31% 概率抽到同名建筑（截图里「探险营地」出现两次） */
    var pool = [];
    for (var pi = 0; pi < STRUCTURES.length; pi++) pool.push(pi);
    var count = Math.min(n, pool.length);
    for (var i = 0; i < count; i++) {
      var pick = rnd(0, pool.length - 1);
      var si = pool.splice(pick, 1)[0];
      var st = STRUCTURES[si];
      var bx = 0, by = 0, bt = 0;
      do { bx = rnd(400, MAP_W - 400); by = rnd(400, MAP_H - 400); } while (inWater(bx, by) && ++bt < 40);
      G.buildings.push({ icon: st.icon, name: st.name, visited: false, x: bx, y: by });
    }
  }
  function spawnItems(n) {
    for (var i = 0; i < n; i++) {
      var x = 0, y = 0, t = 0;
      do { x = rnd(120, MAP_W - 120); y = rnd(120, MAP_H - 120); } while (inWater(x, y) && ++t < 40);
      G.items.push({ id: uid++, x: x, y: y, rare: Math.random() < 0.2 });
    }
  }
  function spawnFossils(n) {
    G.fossils = [];
    var tries = 0;
    while (G.fossils.length < n && tries++ < 500) {
      var x = rnd(300, MAP_W - 300), y = rnd(300, MAP_H - 300);
      var kind = biomeAt(x, y);
      if (kind !== "sand" && kind !== "mud") continue;
      if (inWater(x, y)) continue;
      G.fossils.push({ id: uid++, x: x, y: y, habitat: kind });
    }
  }
  function spawnChests(n) {
    G.chests = [];
    for (var i = 0; i < n; i++) {
      var x = 0, y = 0, t = 0;
      do { x = rnd(300, MAP_W - 300); y = rnd(300, MAP_H - 300); } while (inWater(x, y) && ++t < 40);
      G.chests.push({ id: "ch" + (uid++), x: x, y: y });
    }
  }

  function cleanup() {
    startSeq++;
    stopLoop();
    clearCoolTimers();
    releaseRun();
    runKey = false;
    if (chestTimer) { clearInterval(chestTimer); chestTimer = null; }
    if (wildTimer) { clearInterval(wildTimer); wildTimer = null; }
    if (keysBound && window.removeEventListener) {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      keysBound = false;
    }
    keys = {};
    resetStick();
    actionShown = null;
    dispose3D();
    jump.y = 0; jump.vy = 0;
    G = null;
    try { if (window.Speak) window.Speak.stop(); } catch (e) {}
    if (window.Dino) window.Dino.stopAll();
  }

  /* 挑一个目标：优先宝箱（有互动），没有宝箱就建筑，再没有就野生恐龙；v150：派离孩子最近的那个 */
  function newQuest() {
    if (!G) return null;
    var kinds = ["chest", "bld", "wild"];
    var ex = G._lastQuestRef || null;
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < kinds.length; i++) {
        var k = kinds[i];
        var list = k === "chest" ? G.chests : (k === "bld" ? G.buildings : G.wilds);
        if (!list || !list.length) continue;
        var t = null, bd = Infinity;
        for (var j = 0; j < list.length; j++) {
          var e = list[j];
          if (!e || (k === "wild" && e.tired)) continue;
          if (pass === 0 && ex && e === ex) continue;
          if (pass === 0 && k === "bld" && e.visited) continue;
          var d = Math.sqrt(Math.pow(e.x - G.px, 2) + Math.pow(e.y - G.py, 2));
          if (d < bd) { bd = d; t = e; }
        }
        if (!t) continue;
        var q = {
          kind: k, icon: QUEST_KINDS[k].icon, text: QUEST_KINDS[k].text,
          x: t.x, y: t.y, sx: G.px, sy: G.py, walked: 0, left: 0, done: false, ref: t
        };
        q.left = Math.max(1, Math.round(bd / 30));
        return q;
      }
      if (!ex) break;
    }
    return null;
  }
  function completeQuest(q) {
    if (!G || !q || q.done) return;
    q.done = true;
    q.doneAt = Date.now();
    G._lastQuestRef = q.ref || null;
    var straight = Math.max(1, Math.sqrt(Math.pow(q.x - q.sx, 2) + Math.pow(q.y - q.sy, 2)));
    var ratio = Math.round(q.walked / straight * 10) / 10;
    var st = (S.state.island && typeof S.state.island === "object") ? S.state.island : (S.state.island = { ok: 0, ratioSum: 0, n: 0 });
    st.ok = (st.ok || 0) + 1;
    st.n = (st.n || 0) + 1;
    st.ratioSum = (st.ratioSum || 0) + ratio;
    st.lastRatio = ratio;
    /* 绕得少给一点经验（只是鼓励看路，不是排名） */
    if (S.addXP) S.addXP(ratio <= 1.5 ? 6 : 3);
    S.save();
    if (App) App.toast("🎯 找到了！走 " + Math.round(q.walked) + " 步，直线 " + Math.round(straight) + " 步" +
      (ratio <= 1.5 ? " —— 绕得很少，看得准！" : " —— 再近一点就更好了"));
    var hd = document.getElementById("islQuest");
    if (hd) hd.textContent = "✅ 找到了：" + q.text;
  }
  function questTick(moved) {
    if (!G || !G.quest || G.quest.done) return;
    var q = G.quest;
    q.walked += moved || 0;
    var dx = q.x - G.px, dy = q.y - G.py;
    var d = Math.sqrt(dx * dx + dy * dy);
    q.left = Math.max(0, Math.round(d / 30));
    if (d < 70) {
      completeQuest(q);
    } else {
      var hd2 = document.getElementById("islQuest");
      if (hd2) hd2.textContent = q.icon + " " + q.text + " · 还有约 " + q.left + " 步";
    }
  }

  function start() {
    cleanup();
    no3D = false;
    eco.nextHunt = Date.now() + 6000; eco.hunter = null; eco.prey = null;
    G = { px: MAP_W / 2, py: MAP_H / 2, wilds: [], items: [], chests: [], buildings: [], collected: 0, paused: false, decos: [], biomes: [], cooldownUntil: 0, activeWild: null, moveTarget: null, fossils: [], follow: [] };
    buildWorld();
    spawnWild(14);
    spawnItems(16);
    spawnChests(2);
    spawnFossils(4);
    spawnBuildings(8);
    G.quest = newQuest();
    var mySeq = ++startSeq;
    var welcome = function () { if (App) App.toast("🏝️ 欢迎来到小岛！拖摇杆或点地面走动，靠近宝箱会有互动按钮～"); };
    var G3D = window.G3D;
    var canPre = !!(G3D && G3D.preloadModels && G3D.modelStats && G3D.modelStats().available);
    if (!canPre) { render(); welcome(); return; }
    /* v195 修复：进入 3D 小岛必须先同步替换 #view 为加载占位（不再是 .sb3d-wrap 大世界），
       否则 App.launchWorldGame 会在 preload 完成前判定“仍在大世界”并把启动回滚。 */
    var v0 = document.getElementById("view");
    if (v0) v0.innerHTML = '<div class="view isl-view"><div class="card" style="text-align:center;padding:24px 16px">' +
      '<div style="font-size:44px">🏝️</div><div style="font-weight:800;margin-top:8px">小岛正在醒来…</div>' +
      '<div class="sub" style="margin-top:4px">恐龙们马上就到 · 左上「← 回大世界」可随时返回</div></div></div>';
    /* v152：进岛先把 8 个 GLB 预加载完（最多等 2.2s，超时/失败就用程序化），避免游玩中突然换模 */
    G3D.preloadModels(null, 2200).then(function () {
      if (mySeq !== startSeq || !G) return;
      render();
      welcome();
    }, function () {
      if (mySeq !== startSeq || !G) return;
      render();
      welcome();
    });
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
        /* 小地图现在画在 canvas 上：返回这一帧画了多少笔 + 范围内的实体数，测试靠它判断"真的在动" */
        minimap: function () {
          var cv = document.getElementById("islMmCanvas");
          var ctx = cv && cv.getContext ? cv.getContext("2d") : null;
          return { ops: (ctx && ctx.__ops) || 0, info: G ? G.mmInfo : null };
        },
        redrawMinimap: function () { renderMinimap(); },
        quest: function () { return G ? G.quest : null; },
        newQuest: function () { if (G) G.quest = newQuest(); return G ? G.quest : null; },
        questTick: function (d) { questTick(d || 0); return G ? G.quest : null; },
        moveTo: function (x, y) { if (G) { G.px = x; G.py = y; centerCamera(); renderMinimap(); } },
        walkTo: function (x, y) { setMoveTarget(x, y); return G ? G.moveTarget : null; },
        target: function () { return G ? G.moveTarget : null; },
        step: function (dt) { if (G) tick(dt || 0.05); },
        battleEnd: function (result) { onBattleEnd(result || "win"); },
        standable: function (x, y) { return canStand(x, y); },
        three: function () { return !!(view3d && view3d.view); },
        terrain: function (x, y) { return groundY(x, y); },
        water: function (x, y) { return lakeFactor(x, y); },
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
