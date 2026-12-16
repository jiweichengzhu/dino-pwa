/* ===== 大吃小：数字小世界（v71）=====
 * 四片原野，四种数字量级。去哪片、练多大的数，是你自己走过去的 —— 系统不会偷偷给你加码。
 *
 *   幼崽草原   5 → 30      小怪 1~7     题：10 以内 / 20 以内加法
 *   乱石坡     40 → 150    小怪 10~24   题：两位数加法
 *   迷雾沼泽   150 → 400   精英 71~120  题：两位数进位、三位数加法
 *   灰烬火山   400 → 1000  首领 420~600 题：三位数加法
 *
 * 为什么这样分层：
 *   - 孩子感觉"我变厉害了"，靠的不是分数变大，是"昨天要掰手指的题，今天脱口而出"。
 *     所以要让他自己选量级、在同一类题上反复练，而不是系统一直加码把他推着走。
 *   - 数字的量级变成看得见的地方：20 → 150 → 400 → 1000，走过一遍就知道"100 比 20 大得多的多"。
 *   - 每片原野力量从本区起点开始，所以题目的数量级始终在他算得动的范围里。
 *
 * 每次加减都要自己选答案（四选一）；会了的题型在"我会算了"清单上打勾（累计答对 3 次）；
 * 算错的题会记进小本子，之后在"复习古迹"里找你重算。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function DATA() { return (typeof window !== "undefined" && window.DATA) ? window.DATA : null; }
  function nameOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? d.SPECIES[id].name : id;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 力量地板 ---------- */
  var MIN_POWER = 2;
  function subAmount(power, want) { return Math.max(0, Math.min(want, power - MIN_POWER)); }
  function subFloor(a, b) { return Math.max(MIN_POWER, a - Math.max(1, b)); }

  /* ---------- 四个等级（同一种怪，在不同原野数字不同） ---------- */
  var TIERS = {
    mob:   { key: "mob",   name: "小怪",   step: 1, scale: 1.00, badge: "#8fa3bd" },
    elite: { key: "elite", name: "精英怪", step: 1, scale: 1.12, badge: "#4aa3ff" },
    chief: { key: "chief", name: "小首领", step: 2, scale: 1.26, badge: "#b47bff" },
    king:  { key: "king",  name: "大首领", step: 2, scale: 1.46, badge: "#ff4d4d" }
  };
  var ORDER = ["mob", "elite", "chief", "king"];

  var POOL = {
    mob: ["compsognath", "micro", "proto", "psittaco", "raptor", "dilopho", "cerato",
          "coelophysis", "oviraptor", "bambiraptor", "sinovenator", "ornitholest"],
    elite: ["dromaeo", "deinonych", "troodon", "sinornitho", "monolopho", "sucho",
            "baryonyx", "herrera", "pachy", "styraco"],
    chief: ["utahraptor", "carnotaur", "yongchuan", "gorgosaur", "megalosaur", "cryolopho",
            "abelisaur", "sinraptor", "megaraptor", "achillobator"],
    king: ["tyranno", "carchar", "giganto", "torvo", "mapusaur", "therizino"]
  };

  /* ---------- 四片原野 = 四个数字量级 ----------
   * bands 是这片原野里每个等级的数字范围（也是它们长大的天花板）。
   * 这样"越远数字越大"是真的，不会像上一版那样在草原刷到满级。
   */
  var ZONES = [
    {
      id: "meadow", name: "幼崽草原", icon: "🌾", start: 5, cap: 40, quota: 10,
      desc: "这里的怪都是 1 位数",
      bands: { mob: [1, 8], elite: [9, 12] },
      plan: [["mob", 8], ["elite", 1]],
      props: ["🌾", "🌿", "🌱", "🪨"]
    },
    {
      id: "rocks", name: "乱石坡", icon: "🪨", start: 20, cap: 120, quota: 9,
      desc: "这里的怪是两位数",
      bands: { mob: [8, 24], elite: [25, 40], chief: [41, 55] },
      plan: [["mob", 7], ["elite", 2], ["chief", 1]],
      props: ["🪨", "🌲", "🦴", "🌵"]
    },
    {
      id: "swamp", name: "迷雾沼泽", icon: "🌫️", start: 60, cap: 300, quota: 7,
      desc: "这里的怪到一百多",
      bands: { mob: [25, 70], elite: [71, 120], chief: [130, 200] },
      plan: [["mob", 5], ["elite", 3], ["chief", 1]],
      props: ["🌫️", "🍄", "🌿", "💧"]
    },
    {
      id: "ash", name: "灰烬火山", icon: "🌋", start: 150, cap: 750, quota: 6,
      desc: "这里的怪是三位数",
      bands: { mob: [70, 130], elite: [140, 210], chief: [230, 330], king: [380, 520] },
      plan: [["mob", 4], ["elite", 3], ["chief", 1], ["king", 1]],
      props: ["🪨", "🔥", "🌋", "🦴"]
    }
  ];
  function zoneOf(id) {
    for (var i = 0; i < ZONES.length; i++) if (ZONES[i].id === id) return ZONES[i];
    return ZONES[0];
  }

  /* ---------- 世界 ---------- */
  var W = 1800, H = 1200;
  var CONTACT = 58;
  var GROW_EVERY = 3;        // 每 3 次行动，全场怪物长大一级（按各自的天花板封顶）
  var MIN_MON = 11;
  var BITE = 2;              // 小首领/大首领咬掉多少力量（按区缩放）
  var BITE_HP = 10;
  var START_HP = 100;
  var RUIN_ADD_P = 0.62;
  var MAX_LV = 12;
  var REVIEWS = 2;           // 每片原野最多复习 2 道错题

  /* ---------- 追击 ----------
   * 比你大的恐龙闻到你就会跟上来，速度只有你的一半：能跑掉，但一停下算题就会被追上。
   * 被咬掉的伤害 = 它的数字 ÷ 5（20 点 → 4 点伤害），所以越大的东西咬得越重。
   */
  var AGGRO_R = 430;         // 进到这么近就盯上你
  var GIVE_UP_R = 780;       // 跑这么远它就放弃，走回原地
  var CHASE_RATIO = 0.5;     // 追的速度 = 玩家的一半
  /* v140 自主生态：强龙不等你靠近，自己会猎弱龙；弱龙看见强龙就逃。
   * 孩子看到的是"活的原野"，可以观察食物链、也可以出手干预 —— 蒙台梭利式观察材料。 */
  var HUNT_R = 520;          // 强龙自主发现弱猎物的半径
  var FLEE_R = 300;          // 弱龙察觉强龙靠近就开始逃
  var HUNT_RATIO = 0.45;     // 自主捕食速度 = 玩家的 45%（v143b 提速让追猎看得清）
  var FLEE_RATIO = 0.30;     // 逃跑略慢于捕食，追得上才有"捕食"结果
  var ECO_COOLDOWN = 3500;   // 两次捕食之间的全场间隔（v143b 提高频率让孩子看得到）
  var BITE_CD = 1500;        // 咬完退开一会儿，不会连着啃
  var BITE_MAX = 60;         // 一口最多掉这么多血（防一击毙命）

  /* ---------- 刚进场的保护期 ----------
   * 试玩发现：一进场身边就站着比自己大的恐龙，孩子还没看清屏幕就在掉血。
   * 现在前 GRACE_MS 毫秒里它们不会盯上你，你可以先看清这一屏谁能吃。
   */
  var GRACE_MS = 2600;
  /* 吃一只回多少血：它数字的一半，且最多 HEAL_MAX —— 不然越到后面血永远满的，被咬毫无代价 */
  var HEAL_MAX = 20;
  /* 题目弹出后的这段时间不接收点击：走路的点击会正好落在刚弹出来的选项上，白丢一题 */
  var OPEN_SHIELD = 320;

  /* ---------- 题型清单：会了就打勾 ---------- */
  var KINDS = [
    { k: "add10", name: "10 以内加法",  eg: "5 + 3" },
    { k: "add20", name: "20 以内加法",  eg: "8 + 7" },
    { k: "add2d", name: "两位数加法",   eg: "23 + 14" },
    { k: "add3d", name: "三位数加法",   eg: "120 + 37" },
    { k: "sub20", name: "20 以内减法",  eg: "15 − 7" },
    { k: "sub2d", name: "两位数减法",   eg: "47 − 28" },
    { k: "sub3d", name: "三位数减法",   eg: "254 − 18" }
  ];
  var KIND_NEED = 3;         // 同一类答对 3 次才算"会了"

  function kindLabel(k) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].k === k) return KINDS[i].name;
    return k;
  }

  /* 一道题属于哪一类 —— 按位数的量级分，和老师的判断方式一致 */
  function kindOf(a, b, op) {
    var res = op === "−" ? a - b : a + b;
    if (op === "−") {
      if (a <= 20 && b <= 20) return "sub20";
      if (a < 100 && b < 100) return "sub2d";
      return "sub3d";
    }
    if (res <= 10) return "add10";
    if (res <= 20) return "add20";
    if (res < 100) return "add2d";
    return "add3d";
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.eatgame || typeof s.eatgame !== "object") s.eatgame = {};
    var r = s.eatgame;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.kinds || typeof r.kinds !== "object") r.kinds = {};
    if (!r.grad || typeof r.grad !== "object") r.grad = {};
    if (!Array.isArray(r.miss)) r.miss = [];
    ["runs", "rights", "wrongs", "streakBest", "bestSum", "gradTotal", "eaten", "ecoEaten"].forEach(function (k) {
      if (typeof r[k] !== "number") r[k] = 0;
    });
    return r;
  }
  function save() { if (S.save) S.save(); }

  function kindsRec() { return rec().kinds; }
  function kindsDoneCount() {
    var m = kindsRec(), n = 0;
    KINDS.forEach(function (k) { if ((m[k.k] || 0) >= KIND_NEED) n += 1; });
    return n;
  }

  /* 答对一次：记进题型清单，返回"刚刚打勾"的那一类（没有就打 null） */
  function learnKind(kind) {
    var m = kindsRec();
    var before = m[kind] || 0;
    if (before >= KIND_NEED) return null;
    m[kind] = before + 1;
    save();
    return m[kind] >= KIND_NEED ? kind : null;
  }

  /* ---------- 错题本 ---------- */
  function missList() { return rec().miss; }
  function noteMiss(a, b, op) {
    var r = rec();
    var key = a + "|" + b + "|" + op;
    r.miss = r.miss.filter(function (m) { return (m.a + "|" + m.b + "|" + m.op) !== key; });
    r.miss.unshift({ a: a, b: b, op: op, kind: kindOf(a, b, op) });
    if (r.miss.length > 8) r.miss.length = 8;
    save();
  }
  function takeMiss() {
    var list = missList();
    return list.length ? list[0] : null;
  }
  function clearMiss(a, b, op) {
    var r = rec();
    r.miss = r.miss.filter(function (m) { return !(m.a === a && m.b === b && m.op === op); });
    save();
  }

  /* ---------- 里程碑（星星只给一次） ---------- */
  var MILESTONES = [
    { id: "grad_meadow", award: 2, text: "幼崽草原毕业", need: function (r) { return (r.grad.meadow || 0) >= 1; } },
    { id: "grad_rocks",  award: 2, text: "乱石坡毕业",   need: function (r) { return (r.grad.rocks || 0) >= 1; } },
    { id: "grad_swamp",  award: 2, text: "迷雾沼泽毕业", need: function (r) { return (r.grad.swamp || 0) >= 1; } },
    { id: "grad_ash",    award: 2, text: "灰烬火山毕业", need: function (r) { return (r.grad.ash || 0) >= 1; } },
    { id: "grad_all",    award: 5, text: "四片原野都毕业", need: function (r) {
        return ZONES.every(function (z) { return (r.grad[z.id] || 0) >= 1; });
      } },
    { id: "kinds3",  award: 2, text: "会了 3 类题", need: function (r) {
        var n = 0; KINDS.forEach(function (k) { if ((r.kinds[k.k] || 0) >= KIND_NEED) n += 1; });
        return n >= 3;
      } },
    { id: "kindsAll", award: 4, text: "七类题全会了", need: function (r) {
        return KINDS.every(function (k) { return (r.kinds[k.k] || 0) >= KIND_NEED; });
      } }
  ];
  function checkMilestones() {
    var r = rec(), got = [];
    MILESTONES.forEach(function (m) {
      if (r.done[m.id]) return;
      if (!m.need(r)) return;
      r.done[m.id] = true;
      got.push(m);
    });
    if (!got.length) return [];
    var award = got.reduce(function (a, m) { return a + m.award; }, 0);
    S.grantStars(award);
    if (S.addXP) S.addXP(award * 3);
    save();
    if (App) App.toast(got.map(function (m) { return "⭐ " + m.text + " +" + m.award; }).join("  "));
    return got;
  }

  /* ---------- 一局 ---------- */
  var live = null;
  var rafId = null, lastT = 0;

  /* ===== v148：大吃小 3D 猎场 =====
   * 规则/数值/结算一律不动，只把 2D 猎场画面升级成第三人称 3D：
   * 每片原野有自己的地形、天空、植被；玩家和怪物用同一套 G3D 恐龙模型（带装备）。
   * WebGL 不可用（老设备 / Node 测试）自动回退到原来的 2D DOM 猎场，逻辑完全不变。
   */
  var e3d = null;
  var SCALE = 30;
  var ZONE3D = {
    meadow: { sky: 0x9ed8ff, fog: 0xcfeaff, fogNear: 62, fogFar: 150, hemi: 0.95, sun: 1.0,
      ground: [0x7cc965, 0x68b75a, 0x8fd56b], deco: ["broad", "bush", "bush", "rock", "broad", "pine"] },
    rocks: { sky: 0xb9d1e6, fog: 0xd6e1e8, fogNear: 58, fogFar: 142, hemi: 0.95, sun: 1.0,
      ground: [0xa79b86, 0x938672, 0xb8aa8e], deco: ["rock", "rock", "pine", "bone", "rock", "bush"] },
    swamp: { sky: 0x9fc4b4, fog: 0xb9d3c4, fogNear: 42, fogFar: 118, hemi: 0.9, sun: 0.85,
      ground: [0x5f9373, 0x517f67, 0x6e9f7c], deco: ["bush", "palm", "rock", "bush", "broad", "bone"] },
    ash: { sky: 0xc79a86, fog: 0xd6b09c, fogNear: 45, fogFar: 125, hemi: 0.9, sun: 0.95,
      ground: [0x7d6258, 0x6a5048, 0x8c6c5c], deco: ["rock", "bone", "pine", "rock", "bush", "rock"] }
  };
  function toX(px) { return (px - W / 2) / SCALE; }
  function toZ(py) { return (py - H / 2) / SCALE; }
  function groundH3(px, py) {
    /* 很浅的起伏：只做立体感，不影响 2D 判定 */
    return 0.11 * Math.sin(px / 175 + 0.6) + 0.08 * Math.cos(py / 150 - 0.4);
  }
  function destroy3D() {
    if (!e3d) return;
    try { if (e3d._camCleanup) e3d._camCleanup(); } catch (e0) {}
    try { if (e3d._glLost) e3d._glLost(); } catch (e0b) {}
    try { if (e3d.view && e3d.view.dispose) e3d.view.dispose(); } catch (e1) {}
    e3d = null;
  }
  function init3D() {
    destroy3D();
    var canvas = $("eg3dCanvas");
    if (!canvas || !window.G3D || !window.G3D.create || typeof window.THREE === "undefined") return false;
    var G3D = window.G3D, T = window.THREE;
    var z = live && live.zone ? live.zone : ZONES[0];
    var th = ZONE3D[z.id] || ZONE3D.meadow;
    var view = G3D.create(canvas, { sky: th.sky, fog: { color: th.fog, near: th.fogNear, far: th.fogFar }, fov: 55, maxDpr: 1.5, hemi: th.hemi, sun: th.sun });
    if (!view) return false;
    var vp = $("egViewport");
    if (vp && vp.classList) vp.classList.add("is-3d");
    var vs = viewportSize();
    view.resize(vs.w, vs.h);
    var scene = view.scene;
    // 地形（每片原野不同底色 + 轻微起伏；世界中心为原点）
    scene.add(new T.Mesh(G3D.terrain({
      size: 84, seg: 60,
      heightAt: function (x, z) { return groundH3(x * SCALE + W / 2, z * SCALE + H / 2); },
      colorAt: function (x, zc) {
        var px = x * SCALE + W / 2, py = zc * SCALE + H / 2;
        var pal = th.ground;
        var k = (Math.sin(px * 0.014 + py * 0.01) + Math.cos(px * 0.009 - py * 0.013)) * 0.5;
        var idx = Math.max(0, Math.min(pal.length - 1, Math.floor((k + 1) * 0.5 * pal.length)));
        var c = new T.Color(pal[idx]);
        c.offsetHSL(0, 0, Math.sin(px * 0.031) * Math.cos(py * 0.027) * 0.025);
        return c;
      }
    }), G3D.vcMat));
    // 静态植被/石头/骨头：按原野主题与种子布景
    var batch = G3D.batch();
    var drnd = mulberry32((live.seed || 1) ^ 0x9e3779b9);
    for (var i = 0; i < 46; i++) {
      var px = 90 + drnd() * (W - 180), py = 90 + drnd() * (H - 180);
      var kind = th.deco[Math.floor(drnd() * th.deco.length) % th.deco.length];
      var x = toX(px), zz = toZ(py), gy = groundH3(px, py);
      var sc = 0.7 + drnd() * 0.55;
      if (kind === "broad") G3D.addTree(batch, "broad", x, gy, zz, sc, i + 3);
      else if (kind === "pine") G3D.addTree(batch, "pine", x, gy, zz, sc, i + 5);
      else if (kind === "palm") G3D.addTree(batch, "palm", x, gy, zz, sc, i + 7);
      else if (kind === "bush") G3D.addBush(batch, x, gy, zz, sc, i + 11, i % 4 === 0 ? 1 : 0);
      else if (kind === "bone") G3D.addBone(batch, x, gy, zz, sc);
      else G3D.addRock(batch, x, gy, zz, sc, i + 13, i % 5 === 0);
    }
    scene.add(new T.Mesh(batch.geometry(), G3D.vcMat));
    var clouds = G3D.clouds({ n: 10, radius: 70, y: 26 });
    scene.add(clouds);
    scene.add(G3D.sunDisc([48, 58, 18]));
    // 玩家：和首页/小岛同一只恐龙，带着装备
    var active = (S && S.getActive) ? S.getActive() : null;
    var asp = (active && DATA() && DATA().SPECIES && DATA().SPECIES[active.id]) || {};
    var plan = asp.plan || "rapt";
    var stg = (active && S.shownStage) ? S.shownStage(active) : 2;
    var stages = [0.82, 0.9, 1.0, 1.08, 1.16];
    var player = G3D.dino(plan, { scale: stages[stg] || 1, stage: stg, seed: (active && active.id) || "p", hue: asp.hue, p: asp.p, flags: asp.flags, equip: (active && active.equip) || null });
    scene.add(player);
    e3d = {
      view: view, rig: G3D.rig(view.camera, { yaw: 0, pitch: 0.5, dist: 14, minDist: 8, maxDist: 28, maxPitch: 1.05 }),
      player: player, mons: {}, monList: [], ruinList: [],
      clouds: clouds, t: 0, lastFacing: null, lastDragAt: 0, _camCleanup: null, _glLost: null, w: vs.w, h: vs.h
    };
    e3d.rig.setTarget(toX(live.px), groundH3(live.px, live.py) + 1.25, toZ(live.py));
    e3d.rig.snap();
    e3d.rig.update(0.016);
    /* WebGL 上下文丢失：立刻退回 2D 猎场，不能停在冻住的画面上 */
    var onLost = function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      var cur = $("egViewport");
      if (cur && cur.classList) cur.classList.remove("is-3d");
      destroy3D();
      if (live && !live.over) {
        renderEnts();
        applyCamera();
        placePlayer();
        updateHints();
      }
    };
    canvas.addEventListener("webglcontextlost", onLost, false);
    e3d._glLost = function () { try { canvas.removeEventListener("webglcontextlost", onLost, false); } catch (e0) {} };
    bindCamera();
    return true;
  }
  function syncEnts3D() {
    if (!e3d || !live) return;
    var G3D = window.G3D, scene = e3d.view.scene;
    (e3d.monList || []).forEach(function (o) { scene.remove(o); if (G3D.disposeObj) G3D.disposeObj(o); });
    (e3d.ruinList || []).forEach(function (o) { scene.remove(o); if (G3D.disposeObj) G3D.disposeObj(o); });
    e3d.mons = {}; e3d.monList = []; e3d.ruinList = [];
    var d = DATA();
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      var sp = (d && d.SPECIES && d.SPECIES[m.id]) || {};
      var tierScale = (TIERS[m.tier] && TIERS[m.tier].scale) || 1;
      var obj = G3D.dino(sp.plan || "rapt", { scale: 0.76 * tierScale, stage: 2, seed: m.id + ":" + m.key, hue: sp.hue, p: sp.p, flags: sp.flags });
      obj.position.set(toX(m.x), groundH3(m.x, m.y) + 0.02, toZ(m.y));
      obj.userData._lx = m.x; obj.userData._ly = m.y;
      if (m.aggro) obj.rotation.y = Math.atan2(live.px - m.x, live.py - m.y);
      scene.add(obj);
      e3d.mons[m.key] = obj; e3d.monList.push(obj);
    });
    live.ruins.forEach(function (r) {
      if (!r.alive) return;
      var g = new window.THREE.Group();
      var mesh = new window.THREE.Mesh(G3D.buildingGeo("🏛️"), G3D.vcMat);
      mesh.scale.setScalar(0.42);
      g.add(mesh);
      if (r.review) {
        var mk = G3D.star(true);
        mk.position.set(0, 2.15, 0);
        g.add(mk);
      }
      g.position.set(toX(r.x), groundH3(r.x, r.y) + 0.02, toZ(r.y));
      scene.add(g);
      e3d.ruinList.push(g);
    });
  }
  function bindCamera() {
    if (!e3d || !e3d.view) return;
    var vp = $("egViewport");
    if (!vp || !vp.addEventListener) return;
    var pointers = {}, drag = null, pinch = null;
    function down(ev) {
      if (!e3d || !live) return;
      var tg = ev.target;
      if (tg && tg.closest && tg.closest(".eg-stick,.eg-hud2,.eg-overlay,.eg-where,button")) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 1) { drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: false }; pinch = null; }
      else if (ids.length >= 2) { drag = null; var a = pointers[ids[0]], b = pointers[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
    }
    function move(ev) {
      if (!e3d || !pointers[ev.pointerId]) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var ids = Object.keys(pointers);
      if (pinch && ids.length >= 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 10) { e3d.rig.zoomBy((pinch.d - d) * 0.035); pinch.d = d; e3d.lastDragAt = Date.now(); }
        return;
      }
      if (drag && ev.pointerId === drag.id) {
        var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; e3d.lastDragAt = Date.now(); }
        if (drag.moved) {
          e3d.rig.rotate(dx * 0.007, dy * 0.0045);
          drag.x = ev.clientX; drag.y = ev.clientY;
        }
      }
    }
    function up(ev) {
      delete pointers[ev.pointerId];
      if (drag && drag.id === ev.pointerId) drag = null;
      if (Object.keys(pointers).length < 2) pinch = null;
    }
    vp.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    e3d._camCleanup = function () {
      try { vp.removeEventListener("pointerdown", down); } catch (e0) {}
      try { window.removeEventListener("pointermove", move); } catch (e1) {}
      try { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); } catch (e2) {}
    };
  }
  function cheerPlayer(name) {
    if (e3d && e3d.player && window.G3D && window.G3D.playAnim) window.G3D.playAnim(e3d.player, name || "attack", { once: true });
  }
  function update3D(dt) {
    if (!e3d || !live || !e3d.view) return;
    dt = dt || 0;
    var G3D = window.G3D, vs = viewportSize();
    if (vs.w !== e3d.w || vs.h !== e3d.h) {
      e3d.w = vs.w; e3d.h = vs.h;
      e3d.view.resize(vs.w, vs.h);
    }
    var t = e3d.t += dt;
    var pl = e3d.player;
    if (pl) {
      pl.position.set(toX(live.px), groundH3(live.px, live.py) + 0.02, toZ(live.py));
      if (live.moving && live._mx != null && (Math.abs(live._mx) > 0.001 || Math.abs(live._my) > 0.001)) {
        var tyaw = Math.atan2(live._mx, live._my);
        if (e3d.lastFacing == null) e3d.lastFacing = tyaw;
        var diff = tyaw - e3d.lastFacing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e3d.lastFacing += diff * Math.min(1, (dt || 0.016) * 12);
      }
      pl.rotation.y = e3d.lastFacing || 0;
      G3D.animateDino(pl, t, !!live.moving, live.moving ? 1 : 0.5);
    }
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      var obj = e3d.mons[m.key];
      if (!obj) return;
      obj.position.set(toX(m.x), groundH3(m.x, m.y) + 0.02, toZ(m.y));
      var ud = obj.userData;
      var mvx = m.x - (ud._lx == null ? m.x : ud._lx), mvy = m.y - (ud._ly == null ? m.y : ud._ly);
      ud._lx = m.x; ud._ly = m.y;
      var moved = Math.hypot(mvx, mvy) > 0.15;
      if (moved) obj.rotation.y = Math.atan2(mvx, mvy);
      else if (m.aggro) obj.rotation.y = Math.atan2(live.px - m.x, live.py - m.y);
      G3D.animateDino(obj, t + (obj.userData.phase || 0), moved || !!m.aggro, m.aggro ? 1.15 : (moved ? 0.85 : 0.45));
    });
    function place3(el, px, py, height) {
      if (!el) return;
      var p = e3d.view.project({ x: toX(px), y: groundH3(px, py) + height, z: toZ(py) });
      if (p.behind) { el.style.visibility = "hidden"; return; }
      el.style.left = Math.round(p.x) + "px";
      el.style.top = Math.round(p.y) + "px";
      el.style.opacity = p.x < -60 || p.x > vs.w + 60 || p.y < -60 || p.y > vs.h + 60 ? "0.15" : "1";
      el.style.visibility = "visible";
    }
    if (live.elMap) {
      live.monsters.forEach(function (m) {
        var el = live.elMap[m.key];
        if (!el) return;
        var md = e3d.mons[m.key], msc = (md && md.userData.scale) || 1;
        var mtop = (md && md.userData.rigged && md.userData.rigged.dims && md.userData.rigged.dims.h) || 1.75;
        place3(el, m.x, m.y, mtop * msc + 0.25);
      });
      live.ruins.forEach(function (r) {
        var el = live.elMap[r.key];
        if (el) place3(el, r.x, r.y, 1.85);
      });
    }
    var pel = $("egPlayer");
    if (pel) {
      var psc = (pl && pl.userData && pl.userData.scale) || 1;
      var ptop = (pl && pl.userData.rigged && pl.userData.rigged.dims && pl.userData.rigged.dims.h) || 1.8;
      place3(pel, live.px, live.py, ptop * psc + 0.3);
    }
    live.camX = live.px - vs.w / 2;
    live.camY = live.py - vs.h / 2;
    e3d.rig.setTarget(toX(live.px), groundH3(live.px, live.py) + 1.25, toZ(live.py));
    e3d.rig.update(dt || 0.016);
    if (e3d.clouds) e3d.clouds.rotation.y = t * 0.003;
    e3d.view.render();
  }

  /* 长大：按每个怪物自己的天花板封顶，不会在本区无限变大 */
  function nOf(base, lv, tier, hi) {
    var n = base + (lv - 1) * TIERS[tier].step;
    return (typeof hi === "number") ? Math.min(hi, n) : n;
  }

  function compare(power, n) { return power > n ? 1 : (power < n ? -1 : 0); }

  function spotIn(rnd) {
    return { x: 60 + rnd() * (W - 120), y: 60 + rnd() * (H - 120) };
  }
  function nearSpot(cx, cy, rmin, rmax, rnd) {
    for (var i = 0; i < 24; i++) {
      var a = rnd() * Math.PI * 2;
      var d = rmin + rnd() * (rmax - rmin);
      var x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (x < 60 || x > W - 60 || y < 60 || y > H - 60) continue;
      if (Math.abs(x - cx) > 185 || Math.abs(y - cy) > 260) continue;
      return { x: x, y: y };
    }
    return { x: clamp(cx + 150, 60, W - 60), y: clamp(cy, 60, H - 60) };
  }

  var MIN_GAP = 104;
  function tooClose(x, y, minFromPlayer) {
    if (!live) return false;
    if (Math.hypot(x - live.px, y - live.py) < (minFromPlayer || 96)) return true;
    var i, e;
    for (i = 0; i < live.monsters.length; i++) {
      e = live.monsters[i];
      if (e.alive && Math.hypot(x - e.x, y - e.y) < MIN_GAP) return true;
    }
    for (i = 0; i < live.ruins.length; i++) {
      e = live.ruins[i];
      if (e.alive && Math.hypot(x - e.x, y - e.y) < 90) return true;
    }
    return false;
  }
  function pickSpot(rnd, opts) {
    var spot = null;
    // 特意放在身边的那几只（开局三只小的、复习古迹）可以靠近；
    // 其余的怪至少要离你 300px —— 不能一进场就贴着脸站着打不过的东西。
    var keep = opts.near ? 96 : 300;
    for (var t = 0; t < 26; t++) {
      spot = opts.near ? nearSpot(opts.near.x, opts.near.y, opts.near.rmin || 140, opts.near.rmax || 320, rnd) : spotIn(rnd);
      if (!tooClose(spot.x, spot.y, keep)) return spot;
    }
    return spot;
  }

  function makeMon(tier, rnd, opts) {
    opts = opts || {};
    var z = live.zone, band = z.bands[tier] || z.bands[z_bottomTier(z)];
    if (!band) band = [z.start, z.start + 4];
    var base = (typeof opts.base === "number") ? opts.base : ri(rnd, band[0], band[1]);
    var lv = opts.lv || 1;
    var sp = POOL[tier] || POOL.mob;
    var spot = pickSpot(rnd, opts);
    return {
      key: "m" + (++live.seq),
      id: sp[Math.floor(rnd() * sp.length) % sp.length],
      tier: tier, base: base, lv: lv, hi: band[1],
      n: nOf(base, lv, tier, band[1]),
      alive: true, x: spot.x, y: spot.y,
      ax: spot.x, ay: spot.y,        // 窝在哪儿：放弃追你就走回去
      aggro: false
    };
  }
  function z_bottomTier(z) {
    for (var i = 0; i < ORDER.length; i++) if (z.bands[ORDER[i]]) return ORDER[i];
    return "mob";
  }

  function makeRuin(rnd, opts) {
    opts = opts || {};
    var spot = pickSpot(rnd, opts);
    return { key: "r" + (++live.seq), alive: true, review: !!opts.review, x: spot.x, y: spot.y };
  }

  function startRun(zoneId, seed) {
    if (typeof zoneId === "number" && seed === undefined) { seed = zoneId; zoneId = null; }
    var z = zoneOf(zoneId || "meadow");
    var sd = (typeof seed === "number" && isFinite(seed)) ? (seed | 0) : ((Date.now() % 2147483600) | 1);
    var rnd = mulberry32(sd);
    var bonus = reviewBonus(z);
    live = {
      zone: z, seed: sd, rnd: rnd, seq: 0,
      cap: z.cap, quota: z.quota, startPower: z.start, reviewBonus: bonus,
      acts: 0, round: 0,
      power: z.start, hp: START_HP,
      eaten: 0, kills: 0, ruinCount: 0, traps: 0, rights: 0, wrongs: 0,
      streak: 0, streakBest: 0, reviews: 0, bites: 0, biteAt: 0, elMap: {},
      px: 200, py: 620, dir: 1, speed: 210,
      monsters: [], ruins: [],
      over: false, busy: false, coolUntil: 0,
      graceUntil: Date.now() + GRACE_MS,
      reviewsLeft: Math.min(REVIEWS, missList().length),
      moveTarget: null, stick: { active: false, x: 0, y: 0, mag: 0 },
      camX: 0, camY: 0
    };
    var avoid = { x: live.px, y: live.py, r: 300 };
    var near = { x: live.px, y: live.py, rmin: 140, rmax: 260 };

    z.plan.forEach(function (pair) {
      var tier = pair[0], n = pair[1];
      for (var i = 0; i < n; i++) live.monsters.push(makeMon(tier, rnd, { avoid: avoid }));
    });
    // 身边先站三只小的 —— 一进来就得看见能吃的，而且一定打得过（不能一进场就被贴脸咬）
    var nband = z.bands[z_bottomTier(z)] || [z.start, z.start + 4];
    for (var i = 0; i < 3; i++) {
      var nearBase = clamp(live.power - 1 - ri(rnd, 0, 2), nband[0], nband[1]);
      nearBase = Math.max(1, Math.min(live.power - 1, nearBase));
      var nm = makeMon(z_bottomTier(z), rnd, { near: near, base: nearBase, lv: 1 });
      nm.n = nearBase;
      live.monsters.push(nm);
    }

    // v143b：开场即在孩子视野内安排一场追猎（hunter=本力量、不追孩子；prey=身边小怪）
    var prey0 = live.monsters.filter(function (m) { return m.alive && m.n < Math.max(1, live.power - 1); }).sort(function (a, b) { return Math.hypot(a.x - live.px, a.y - live.py) - Math.hypot(b.x - live.px, b.y - live.py); })[0];
    if (prey0) {
      var hunter0 = makeMon("mob", rnd, { near: { x: live.px, y: live.py, rmin: 120, rmax: 170 }, base: Math.max(1, live.power - 1), lv: 1 });
      hunter0.hunt = prey0.key;   // 预设猎物的观察龙允许捕食（n=本力量，不追孩子）
      live.monsters.push(hunter0);
    }

    for (var q = 0; q < 2; q++) live.ruins.push(makeRuin(rnd, { near: { x: live.px, y: live.py, rmin: 200, rmax: 330 } }));
    for (var q2 = 0; q2 < 5; q2++) live.ruins.push(makeRuin(rnd, { avoid: avoid }));
    // 错题本里有题时，头两座遗迹会变成"复习古迹"
    for (var rv = 0; rv < live.reviewsLeft && rv < live.ruins.length; rv++) live.ruins[rv].review = true;

    ensureFarmable();
    renderWorld();
    tip("刚进场，这 " + (GRACE_MS / 1000).toFixed(1) + " 秒它们不会扑上来 —— 先看清绿的能打、红的会追你（屏幕边上的箭头）");
    startLoop();
  }

  function spawnWeakNearPower() {
    if (!live) return null;
    var tier = z_bottomTier(live.zone);
    var band = live.zone.bands[tier];
    var base = clamp(live.power - 1 - ri(live.rnd, 0, 2), band[0], band[1]);
    var mon = makeMon(tier, live.rnd, { base: base, lv: 1, avoid: { x: live.px, y: live.py, r: 150 } });
    mon.n = base;
    live.monsters.push(mon);
    return mon;
  }
  function hasBeatble() {
    if (!live) return false;
    return live.monsters.some(function (m) { return m.alive && m.n < live.power; });
  }
  function ensureFarmable() {
    if (!live) return false;
    if (hasBeatble()) return false;
    spawnWeakNearPower();
    return true;
  }

  function growAll() {
    if (!live) return 0;
    live.round += 1;
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      m.lv = Math.min(MAX_LV, m.lv + 1);
      m.n = nOf(m.base, m.lv, m.tier, m.hi);
    });
    ensureFarmable();
    if (live.ruins.filter(function (r) { return r.alive; }).length < 4) {
      live.ruins.push(makeRuin(live.rnd));
    }
    renderEnts();
    syncHud();
    return live.round;
  }

  function bumpAct() {
    if (!live) return;
    live.acts += 1;
    if (live.acts % GROW_EVERY !== 0) return;
    growAll();
    live.monsters = live.monsters.filter(function (m) { return m.alive; });   // v141c：压缩玩家吃掉的尸位
    if (live.monsters.length < MIN_MON) {
      live.monsters.push(makeMon(z_bottomTier(live.zone), live.rnd, { lv: 1 + Math.floor(live.round / 2) }));
      renderEnts();
    }
    floatText("🌱 这片原野的恐龙都长大了一点");
  }

  /* 吃满这片原野的配额就毕业 —— 题量因此稳定（约 10 道），不会被"力量涨得快"压缩 */
  function quotaReached() {
    if (!live) return false;
    if (live.eaten >= live.quota) { graduate(); return true; }
    return false;
  }

  /* 加力量只有一个口子：封顶 → 毕业 */
  function addPower(add) {
    if (!live) return false;
    live.power = Math.min(live.cap, live.power + add);
    // 到顶不再毕业（v76）：到顶只是力量停下来，这一趟还得吃满配额。
    // 到顶之后不再出加法，只出"你比它多多少" —— 算式的数字依然是真的。
    return false;
  }
  function atCap() { return !!live && live.power >= live.cap; }

  function ruinRoll(rnd) {
    var r = rnd();
    if (r < RUIN_ADD_P) {
      var add = ri(rnd, 2, 6);
      return { k: "add", n: add + live.reviewBonus };
    }
    return { k: "sub", n: ri(rnd, 1, 3) + Math.max(0, Math.round(live.reviewBonus / 3)) };
  }
  function reviewBonus(z) { return Math.max(1, Math.round(z.start * 0.12)); }

  /* ---------- 首页：四片原野 + 我会算了 ---------- */
  function renderHome() {
    stopLoop();
    destroy3D();
    live = null;
    var view = $("view");
    if (!view) return;
    var r = rec();
    var km = kindsRec();
    var doneKinds = kindsDoneCount();
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦖 大吃小 · 数字小世界</h2>" +
          '<div class="sub">四片原野，四种数字。去哪片、练多大的数，你自己走。</div>' +
        "</div>" +
        '<div class="card">' +
          '<div class="sub" style="font-size:11px;margin-bottom:8px">选对才能吃；停下算题会被比你大的恐龙咬。</div>' +
          '<div class="eg-zones">' +
            ZONES.map(function (z) {
              var g = r.grad[z.id] || 0;
              return '<button class="eg-zcard eg-sky-' + z.id + '" data-id="' + z.id + '">' +
                "<i>" + z.icon + "</i>" +
                '<div class="eg-zcard-m"><b>' + esc(z.name) + "</b><span>" + esc(z.desc) + "</span></div>" +
                '<div class="eg-zcard-n"><em>吃 ' + z.quota + " 只毕业</em>" +
                "<u>" + (g ? "毕业 " + g + " 次" : "没去过") + "</u></div>" +
              "</button>";
            }).join("") +
          "</div>" +
        "</div>" +
        '<div class="card">' +
          '<div class="eg-sec">📖 我会算了 <b>' + doneKinds + " / " + KINDS.length + "</b></div>" +
          '<div class="eg-kinds">' +
            KINDS.map(function (k) {
              var c = km[k.k] || 0;
              var done = c >= KIND_NEED;
              return '<div class="eg-kind' + (done ? " is-done" : "") + '">' +
                "<b>" + esc(k.name) + "</b><span>" + esc(k.eg) + " = ?</span>" +
                "<i>" + (done ? "✓" : c + "/" + KIND_NEED) + "</i></div>";
            }).join("") +
          "</div>" +
          '<div class="sub" style="font-size:10px;margin-top:8px">同一类题答对 ' + KIND_NEED + ' 次就打勾 —— 打勾代表真的会了，不是做过</div>' +
        "</div>" +
        '<div class="card eg-rec">' +
          '<div class="eg-rec-i"><span>最长连对</span><b>' + r.streakBest + "</b></div>" +
          '<div class="eg-rec-i"><span>算过的最大和</span><b>' + r.bestSum + "</b></div>" +
          '<div class="eg-rec-i"><span>累计算对</span><b>' + r.rights + "</b></div>" +
          '<div class="eg-rec-i"><span>毕业总数</span><b>' + r.gradTotal + "</b></div>" +
          '<div class="eg-rec-i"><span>你看到的大吃小</span><b>' + (r.ecoEaten || 0) + "</b></div>" +
        "</div>" +
        '<div class="sub" style="font-size:12px;margin-top:6px">🌿 原野是活的：强龙会追弱龙、弱龙会逃。你也可以赶在强龙前面吃掉弱龙 —— 停下来看看谁在追谁。</div>' +
        (r.miss.length ? '<div class="card eg-misscard"><div class="eg-sec">📕 错题本 <b>' + r.miss.length + "</b></div>" +
          r.miss.slice(0, 3).map(function (m) {
            return '<div class="eg-miss">' + m.a + (m.op === "−" ? " − " : " + ") + m.b + " = ?<span>" + esc(kindLabel(m.kind)) + "</span></div>";
          }).join("") + "</div>" : "") +
      "</div>";

    Array.prototype.forEach.call(view.querySelectorAll(".eg-zcard"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        startRun(el.getAttribute("data-id"));
      });
    });
  }

  /* ---------- 世界界面 ---------- */
  function renderWorld() {
    var view = $("view");
    if (!view || !live) return;
    destroy3D();
    var z = live.zone;
    view.innerHTML =
      '<div class="view eg-view">' +
        '<div class="eg-hud2">' +
          '<div class="eg-hud-item"><span>力量</span><b id="egPower">' + live.power + " <i>/" + live.cap + "</i></b></div>" +
          '<div class="eg-hud-item"><span>吃掉</span><b id="egQuota">' + live.eaten + " <i>/" + live.quota + "</i></b></div>" +
          '<div class="eg-hud-item eg-hpbox" id="egHpBox"><span>血量</span><b id="egHp">' + live.hp + "%</b>" +
            '<i class="eg-hpbar"><u id="egHpBar" style="width:' + Math.max(0, Math.min(100, live.hp)) + '%"></u></i></div>' +
          '<div class="eg-hud-item"><span>连对</span><b id="egStreak">' + live.streak + "</b></div>" +
          '<div class="eg-hud-item"><span>会了</span><b id="egKinds">' + kindsDoneCount() + " <i>/" + KINDS.length + "</i></b></div>" +
          '<button class="eg-exit" id="egBack">收工</button>' +
        "</div>" +
        '<div class="eg-viewport eg-sky-' + z.id + '" id="egViewport">' +
          '<canvas class="eg3d-canvas" id="eg3dCanvas"></canvas>' +
          '<div class="eg-world" id="egWorld" style="width:' + W + "px;height:" + H + 'px">' +
            '<div class="eg-deco" id="egDeco"></div>' +
            '<div class="eg-ents" id="egEnts"></div>' +
            '<div class="eg-player" id="egPlayer"><i id="egPlayerFace">🦕</i><b id="egPlayerNum">' + live.power + "</b></div>" +
          "</div>" +
          '<div class="eg-where">' + z.icon + " " + esc(z.name) + " · " + esc(z.desc) + "</div>" +
          '<div class="eg-3dhint">按住画面拖动转视角 · 双指缩放</div>' +
          '<div class="eg-stick" id="egStick"><i id="egKnob"></i></div>' +
          '<div class="eg-float" id="egFloat"></div>' +
          '<div class="eg-eco" id="egEco"></div>' +
          '<div class="eg-huntline" id="egHunt"></div>' +
          '<div class="eg-hints" id="egHints"></div>' +
        "</div>" +
        '<div class="eg-overlay" id="egStage"></div>' +
        '<div class="eg-tip" id="egTip">走到谁身边就碰上谁 —— 先算清楚，再决定靠不靠近</div>' +
      "</div>";
    init3D();
    decorate();
    renderEnts();
    bindStick();
    bindTap();
    var back = view.querySelector("#egBack");
    if (back) back.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live && live.round === 0 && live.eaten === 0) { renderHome(); return; }
      settle("exit");
    });
    applyCamera();
    placePlayer();
    /* v114：玩家角色用首页同一只恐龙的缩略立绘，不再硬编码 emoji；v138 懒加载到了回填 */
    paintEgFace();
    if (e3d) update3D(0);
    updateHints();
  }

  /* v138：玩家脸立绘附着（贴图懒加载到了原地回填） */
  function paintEgFace() {
    var face = document.getElementById("egPlayerFace");
    if (!face || !window.Dino || !Dino.thumb) return;
    var pa = S.getActive();
    var psrc = Dino.thumb(pa.id, S.shownStage ? S.shownStage(pa) : pa.stage);
    if (!psrc) return;
    face.innerHTML = '<img src="' + psrc + '" alt="">';
    var pf = window.Dino && Dino.paintFilterOf ? Dino.paintFilterOf(pa.id) : "";
    var pimg = face.querySelector("img"); if (pf && pimg) pimg.style.filter = pf;
    var DD = DATA() || {};
    var mr = 0; Object.keys(pa.equip || {}).forEach(function (sl) { var it = DD.gearById && DD.gearById(pa.equip[sl]); if (it && it.tier > mr) mr = it.tier; });
    if (mr > 0 && DD.RARITIES && DD.RARITIES[mr - 1]) { face.style.borderRadius = "12px"; face.style.boxShadow = "0 0 0 2px " + DD.RARITIES[mr - 1].color; }
  }
  if (typeof window !== "undefined") window.addEventListener("dp-sprites", function () { if (document.getElementById("egPlayerFace")) paintEgFace(); });

  function decorate() {
    var deco = $("egDeco");
    if (!deco || !live || e3d) return;
    var rnd = mulberry32(live.seed ^ 0x5f3759df);
    var props = live.zone.props;
    var html = "";
    for (var i = 0; i < 42; i++) {
      var x = Math.round(40 + rnd() * (W - 80)), y = Math.round(40 + rnd() * (H - 80));
      var p = props[Math.floor(rnd() * props.length) % props.length];
      html += '<i class="eg-prop" style="left:' + x + "px;top:" + y + "px;font-size:" + Math.round(16 + rnd() * 12) + 'px">' + p + "</i>";
    }
    deco.innerHTML = html;
  }

  function renderEnts() {
    var box = $("egEnts");
    if (!box || !live) return;
    var html = "";
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      var T = TIERS[m.tier];
      html += '<div class="eg-ent eg-ent-' + m.tier + '" data-kind="mon" data-key="' + m.key +
        '" style="left:' + Math.round(m.x) + "px;top:" + Math.round(m.y) + "px;z-index:" +
        (2 + ORDER.indexOf(m.tier) * 2) + '">' +
        '<i style="font-size:' + Math.round(30 * T.scale) + 'px">🦖</i>' +
        '<b style="background:' + T.badge + '">' + m.n + "</b>" +
        "<span>" + esc(nameOf(m.id)) + " · " + T.name + "</span></div>";
    });
    live.ruins.forEach(function (r) {
      if (!r.alive) return;
      html += '<div class="eg-ent ' + (r.review ? "eg-ent-review" : "eg-ent-ruin") + '" data-kind="ruin" data-key="' + r.key +
        '" style="left:' + Math.round(r.x) + "px;top:" + Math.round(r.y) + 'px">' +
        "<i>" + (r.review ? "📚" : "🏛️") + "</i><b>?</b><span>" +
        (r.review ? "复习古迹 · 上次错的题" : "遗迹 · 不知道里面是什么") + "</span></div>";
    });
    box.innerHTML = html;
    // 记下每个格子对应的元素：追击时逐帧改它的 left/top，不用整块重画
    live.elMap = {};
    Array.prototype.forEach.call(box.children, function (el) {
      var k = el.getAttribute && el.getAttribute("data-key");
      if (k) live.elMap[k] = el;
    });
    if (e3d) syncEnts3D();
  }

  function moveEntEl(m) {
    if (!live || !live.elMap || e3d) return;
    var el = live.elMap[m.key];
    if (!el) return;
    el.style.left = Math.round(m.x) + "px";
    el.style.top = Math.round(m.y) + "px";
  }

  function placePlayer() {
    if (e3d) return;
    var el = $("egPlayer");
    if (!el || !live) return;
    el.style.left = Math.round(live.px) + "px";
    el.style.top = Math.round(live.py) + "px";
    if (el.classList && el.classList.toggle) el.classList.toggle("flip", live.dir < 0);
  }

  function viewportSize() {
    var vp = $("egViewport");
    var w = (vp && vp.clientWidth) || 0, h = (vp && vp.clientHeight) || 0;
    return { w: w || 400, h: h || 500 };
  }
  function applyCamera() {
    if (e3d) return;
    var world = $("egWorld");
    if (!world || !live) return;
    var vs = viewportSize();
    live.camX = clamp(live.px - vs.w / 2, 0, Math.max(0, W - vs.w));
    live.camY = clamp(live.py - vs.h / 2, 0, Math.max(0, H - vs.h));
    world.style.transform = "translate(" + Math.round(-live.camX) + "px," + Math.round(-live.camY) + "px)";
  }

  /* ---------- 屏幕外的恐龙指个方向 ----------
   * 世界 1800×1200，一屏只看得见四分之一：没有提示就是瞎走。
   * 最近的三只如果不在画面里，就在屏幕边上挂一个"方向 + 它的数字"：
   *   绿色 = 打得过，红色 = 比你大、会追你。
   */
  var hintAt = 0;
  function updateHints() {
    var box = $("egHints");
    if (!box || !live) return;
    var vs = viewportSize(), mar = 28;
    var outs = [];
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      if (e3d) {
        var d3 = e3d.mons && e3d.mons[m.key];
        var sc3 = (d3 && d3.userData && d3.userData.scale) || 1;
        var top3 = (d3 && d3.userData.rigged && d3.userData.rigged.dims && d3.userData.rigged.dims.h) || 1.75;
        var pr = e3d.view.project({ x: toX(m.x), y: groundH3(m.x, m.y) + top3 * sc3 + 0.25, z: toZ(m.y) });
        if (pr.in && !pr.behind && pr.x > 18 && pr.x < vs.w - 18 && pr.y > 18 && pr.y < vs.h - 18) return;
        var yaw3 = e3d.rig.yaw;
        var dx3 = toX(m.x) - toX(live.px), dz3 = toZ(m.y) - toZ(live.py);
        var sr3 = dx3 * Math.cos(yaw3) + dz3 * (-Math.sin(yaw3));
        var su3 = dx3 * (-Math.sin(yaw3)) + dz3 * (-Math.cos(yaw3));
        outs.push({ m: m, sx: vs.w / 2 + sr3 * (vs.w / 3), sy: vs.h / 2 - su3 * (vs.h / 3), d: Math.hypot(m.x - live.px, m.y - live.py) });
        return;
      }
      var sx = m.x - live.camX, sy = m.y - live.camY;
      if (sx > 12 && sx < vs.w - 12 && sy > 12 && sy < vs.h - 12) return;
      outs.push({ m: m, sx: sx, sy: sy, d: Math.hypot(m.x - live.px, m.y - live.py) });
    });
    outs.sort(function (a, b) { return a.d - b.d; });
    outs = outs.slice(0, 3);
    var html = "";
    outs.forEach(function (o) {
      var x = clamp(o.sx, mar, vs.w - mar), y = clamp(o.sy, mar, vs.h - mar);
      var dx = o.sx - x, dy = o.sy - y, arrow;
      if (Math.abs(dx) > Math.abs(dy) * 2) arrow = dx < 0 ? "←" : "→";
      else if (Math.abs(dy) > Math.abs(dx) * 2) arrow = dy < 0 ? "↑" : "↓";
      else arrow = dx < 0 ? (dy < 0 ? "↖" : "↙") : (dy < 0 ? "↗" : "↘");
      var eat = o.m.n < live.power;
      var st = o.m.hunt ? "·追" : (o.m.flee ? "·逃" : "");
      html += '<div class="eg-hint ' + (eat ? "is-eat" : "is-flee") + '" style="left:' +
        Math.round(x) + "px;top:" + Math.round(y) + 'px"><i>' + arrow + "</i>" + o.m.n + st + "</div>";
    });
    box.innerHTML = html;
  }

  /* ---------- 走 ---------- */
  function bindStick() {
    var el = $("egStick");
    if (!el || !el.addEventListener) return;
    var move = null, up = null;
    el.addEventListener("pointerdown", function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (!live || live.busy || live.over) return;
      live.moveTarget = null;
      live.stick.active = true;
      updateStick(ev.clientX, ev.clientY);
      move = function (e2) { if (e2 && e2.preventDefault) e2.preventDefault(); updateStick(e2.clientX, e2.clientY); };
      up = function () {
        resetStick();
        if (window.removeEventListener) {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
        }
      };
      if (window.addEventListener) {
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }
    });
  }
  function updateStick(cx, cy) {
    var el = $("egStick"), knob = $("egKnob");
    if (!el || !live) return;
    var r = (el.getBoundingClientRect && el.getBoundingClientRect()) || { left: 0, top: 0, width: 96, height: 96 };
    var ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    var dx = cx - ox, dy = cy - oy;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var max = r.width * 0.32;
    var mag = Math.min(1, len / max);
    live.stick.x = dx / len; live.stick.y = dy / len; live.stick.mag = mag;
    live.stick.active = mag > 0.08;
    if (knob) knob.style.transform = "translate(" + Math.round((dx / len) * max * mag) + "px," + Math.round((dy / len) * max * mag) + "px)";
  }
  function resetStick() {
    if (live) { live.stick.active = false; live.stick.mag = 0; }
    var knob = $("egKnob");
    if (knob) knob.style.transform = "translate(0,0)";
  }
  function bindTap() {
    var vp = $("egViewport");
    if (!vp || !vp.addEventListener) return;
    vp.addEventListener("click", function (ev) {
      if (!live || live.busy || live.over) return;
      var t = ev.target;
      if (t && t.closest && t.closest(".eg-stick,.eg-hud2,.eg-overlay,.eg-where")) return;
      if (e3d) {
        if (e3d.lastDragAt && Date.now() - e3d.lastDragAt < 280) return;
        var cv = $("egViewport");
        var rect = cv && cv.getBoundingClientRect ? cv.getBoundingClientRect() : null;
        var hit = e3d.view.pickPlane(ev.clientX, ev.clientY, rect, 0.08);
        if (hit) setMove(hit.x * SCALE + W / 2, hit.z * SCALE + H / 2);
        return;
      }
      var world = $("egWorld");
      if (!world || !world.getBoundingClientRect) return;
      var r = world.getBoundingClientRect();
      setMove(ev.clientX - r.left, ev.clientY - r.top);
    });
  }
  function setMove(x, y) {
    if (!live) return;
    live.moveTarget = { x: clamp(x, 24, W - 24), y: clamp(y, 24, H - 24) };
  }

  /* ---------- 每帧 ---------- */
  function tick(dt) {
    if (!live || live.over) return;
    if (dt > 0.1) dt = 0.1;
    var dx = 0, dy = 0;
    if (live.stick.active) {
      dx = live.stick.x * live.stick.mag;
      dy = live.stick.y * live.stick.mag;
      if (e3d) {
        /* 摇杆方向跟着镜头走：摇杆上 = 远离镜头 */
        var yaw0 = e3d.rig.yaw, sdx = dx, sdy = dy;
        dx = Math.cos(yaw0) * sdx + Math.sin(yaw0) * sdy;
        dy = -Math.sin(yaw0) * sdx + Math.cos(yaw0) * sdy;
      }
    } else if (live.moveTarget) {
      var tx = live.moveTarget.x - live.px, ty = live.moveTarget.y - live.py;
      var d = Math.sqrt(tx * tx + ty * ty);
      if (d < 5) live.moveTarget = null;
      else { dx = tx / d; dy = ty / d; }
    }
    var len = Math.sqrt(dx * dx + dy * dy);
    live.moving = false;
    if (len > 0.001) {
      if (len > 1) { dx /= len; dy /= len; }
      /* v113：答题/结算时彻底停脚。原来留 25% 速度，孩子低头算题时角色还会自己滑进怪物嘴里。 */
      var sp = live.busy || live.over ? 0 : live.speed;
      if (sp > 0) {
        live.px = clamp(live.px + dx * sp * dt, 24, W - 24);
        live.py = clamp(live.py + dy * sp * dt, 24, H - 24);
        if (Math.abs(dx) > 0.05) live.dir = dx < 0 ? -1 : 1;
        live._mx = dx; live._my = dy;
        live.moving = true;
        placePlayer();
        applyCamera();
      }
    }
    chaseUpdate(dt);
    ecologyUpdate(dt);
    if (!live.busy) checkContact();
    if (Date.now() - hintAt > 180) { hintAt = Date.now(); updateHints(); }
    if (e3d) update3D(dt);
  }

  /* ---------- 追击：比你大的恐龙会跟上来 ---------- */
  function chaseUpdate(dt) {
    if (!live || live.over) return;
    var speed = live.speed * CHASE_RATIO;
    var maxDmg = 0, biter = null;
    var grace = Date.now() < (live.graceUntil || 0);
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      var big = m.n > live.power;
      var dx = live.px - m.x, dy = live.py - m.y;
      var d = Math.hypot(dx, dy) || 1;
      if (!grace && big && d < AGGRO_R) m.aggro = true;
      if (m.aggro && (!big || d > GIVE_UP_R)) m.aggro = false;

      if (m.aggro) {
        if (d > radiusOf(m) * 0.8) {
          m.x += (dx / d) * speed * dt;
          m.y += (dy / d) * speed * dt;
          moveEntEl(m);
        }
        // 追上了就咬一口（答题时也在追，所以"停下来算"是有代价的）
        if (d < radiusOf(m) && Date.now() >= (live.biteAt || 0)) {
          var dmg = Math.min(BITE_MAX, Math.max(1, Math.round(m.n / 5)));
          if (dmg > maxDmg) { maxDmg = dmg; biter = m; }
        }
      } else if (!m._eco && (Math.abs(m.x - m.ax) > 1 || Math.abs(m.y - m.ay) > 1)) {
        // 慢慢走回自己的窝（v141d：正在逃/追的怪豁免，否则回窝把生态位移抵消成原地颤）
        var hx = m.ax - m.x, hy = m.ay - m.y, hd = Math.hypot(hx, hy) || 1;
        m.x += (hx / hd) * speed * 0.6 * dt;
        m.y += (hy / hd) * speed * 0.6 * dt;
        moveEntEl(m);
      }
    });
    if (biter && !live.busy) bite(biter, maxDmg);
  }

  /* 现在这一帧到底看不看得到（2D 降级用相机矩形，3D 用投影；v148） */
  function inViewNow(px, py) {
    var vs = viewportSize();
    if (e3d) {
      var p = e3d.view.project({ x: toX(px), y: groundH3(px, py) + 1.1, z: toZ(py) });
      return !p.behind && p.x >= 0 && p.x <= vs.w && p.y >= 0 && p.y <= vs.h;
    }
    var sx = px - live.camX, sy = py - live.camY;
    return sx > 0 && sx < vs.w && sy > 0 && sy < vs.h;
  }

  /* ---------- v140 自主生态：强龙主动猎弱龙、弱龙逃 ---------- */
  function ecologyUpdate(dt) {
    // v141b：答题/结算时原野静止 —— 遮罩盖住的事件不该计入"观察到的捕食"，也给低头算题的孩子一个安静世界
    if (!live || live.over || live.busy) return;
    var now = Date.now();
    var hs = live.speed * HUNT_RATIO, fs = live.speed * FLEE_RATIO;
    // 每帧先清追/逃标记，再按本帧状态重挂（小屏上一眼读懂谁在追谁）
    live.monsters.forEach(function (m) {
      m.flee = false;
      m._eco = false;
      var el = live.elMap && live.elMap[m.key];
      if (el && el.classList) { el.classList.remove("eg-hunt"); el.classList.remove("eg-flee"); }
    });
    // 弱龙逃开附近的强龙（只逃 NPC，不逃孩子 —— 孩子要抓得到它们）
    live.monsters.forEach(function (p) {
      if (!p.alive) return;
      var threat = null, td = 1e9;
      live.monsters.forEach(function (q) {
        if (!q.alive || q === p || q.n <= p.n) return;
        var d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < FLEE_R && d < td) { td = d; threat = q; }
      });
      if (threat) {
        var ux = p.x - threat.x, uy = p.y - threat.y, l = Math.hypot(ux, uy) || 1;
        p.x = clamp(p.x + (ux / l) * fs * dt, 24, W - 24);
        p.y = clamp(p.y + (uy / l) * fs * dt, 24, H - 24);
        moveEntEl(p);
        p.flee = true;
        p._eco = true;
        var pe = live.elMap && live.elMap[p.key];
        if (pe && pe.classList) pe.classList.add("eg-flee");
      }
    });
    // 强龙自主捕食：不依赖玩家靠近；正在追玩家的优先追玩家
    if (now < (live.ecoCoolUntil || 0)) { var h0 = $("egHunt"); if (h0) h0.textContent = ""; return; }
    // v143b：没在追的强龙主动朝最近弱龙漫游找猎物 —— 原野是活的，不是等触发
    live.monsters.forEach(function (m) {
      if (!m.alive || m.aggro || (m.tier === "mob" && !m.hunt) || m.hunt) return;
      var tgt = null, td = 1e9;
      live.monsters.forEach(function (p) {
        if (!p.alive || p === m || p.n >= m.n) return;
        var d = Math.hypot(m.x - p.x, m.y - p.y);
        if (d < td) { td = d; tgt = p; }
      });
      if (tgt && td > 40) {
        m.x = clamp(m.x + ((tgt.x - m.x) / td) * live.speed * 0.18 * dt, 24, W - 24);
        m.y = clamp(m.y + ((tgt.y - m.y) / td) * live.speed * 0.18 * dt, 24, H - 24);
        m._eco = true;
        moveEntEl(m);
      }
    });
    var hunter = null, prey = null, best = 1e9;
    live.monsters.forEach(function (m) {
      if (!m.alive || m.aggro || (m.tier === "mob" && !m.hunt)) return;
      if (now < (m.fullUntil || 0)) return;
      live.monsters.forEach(function (p) {
        if (!p.alive || p === m || p.n >= m.n) return;
        var d = Math.hypot(m.x - p.x, m.y - p.y);
        if (d < HUNT_R && d < best) { best = d; hunter = m; prey = p; }
      });
    });
    // 锁定目标：目标还活着且没跑远就继续追，避免每帧换猎物走 zigzag
    live.monsters.forEach(function (m) {
      if (!m.alive || m.aggro || (m.tier === "mob" && !m.hunt) || !m.hunt) return;
      if (now < (m.fullUntil || 0)) return;
      var p = live.monsters.filter(function (x) { return x.alive && x.key === m.hunt && x.n < m.n; })[0];
      if (!p) { m.hunt = null; return; }
      if (Math.hypot(m.x - p.x, m.y - p.y) < HUNT_R * 1.2) { hunter = m; prey = p; }
    });
    var hl = $("egHunt");
    var huntVis = false;
    if (hunter && prey) huntVis = inViewNow(hunter.x, hunter.y);
    if (hl) hl.textContent = (hunter && prey && huntVis) ? ("🦖 " + nameOf(hunter.id) + " 正在追 " + nameOf(prey.id) + " —— 看看谁赢") : "";
    if (!hunter || !prey) return;
    var he = live.elMap && live.elMap[hunter.key], pe2 = live.elMap && live.elMap[prey.key];
    if (he && he.classList) he.classList.add("eg-hunt");
    if (pe2 && pe2.classList) pe2.classList.add("eg-flee");
    prey.flee = true;
    hunter._eco = true;
    prey._eco = true;
    var dx = prey.x - hunter.x, dy = prey.y - hunter.y, d = Math.hypot(dx, dy) || 1;
    if (d > radiusOf(hunter) * 0.9) {
      hunter.x += (dx / d) * hs * dt;
      hunter.y += (dy / d) * hs * dt;
      hunter.hunt = prey.key;
      moveEntEl(hunter);
    } else {
      // v141d 抢食门：孩子接触半径内的猎物不可被生态抢走（主体性）
      if (Math.hypot(prey.x - live.px, prey.y - live.py) < radiusOf(prey)) return;
      prey.alive = false;
      hunter.hunt = null;
      hunter.fullUntil = now + 5000;
      live.ecoCoolUntil = now + ECO_COOLDOWN;
      // v141d 可见性门：只计孩子真看到的捕食；屏外只补怪不计数不广播
      var seen = inViewNow(prey.x, prey.y);
      if (seen) {
        rec().ecoEaten = (rec().ecoEaten || 0) + 1;
        ecoFloat("🦖 " + nameOf(hunter.id) + " 捕食了 " + nameOf(prey.id));
        if (window.SFX) SFX.click();
      }
      // v141c 原位替换 + v141d 按 prey.tier 补，守住本区量级承诺
      live.monsters[live.monsters.indexOf(prey)] = makeMon(prey.tier, live.rnd, { lv: 1 });
      renderEnts();
    }
  }

  /* 生态播报走独立顶行，不占孩子自己的 +血/算对飘字槽 */
  function ecoFloat(text) {
    var f = $("egEco");
    if (!f) return;
    f.textContent = text;
    f.classList.add("show");
    setTimeout(function () { if (f.classList) f.classList.remove("show"); }, 2200);
  }

  /* 咬掉多少血：它的数字 ÷ 5（20 点 → 4 点）。传数字或传怪物都行 */
  /* 每吃两只：挑一两只怪，把它的数字抬到"你力量的 1.3~1.8 倍"。
   * 你到顶了、场上也得有躲着走的东西 —— 这是"到顶"之后唯一的威胁来源。
   * 抬过的怪把 base/hi 一起钉死，长大时不会被盖回去。
   */
  function boostHunters() {
    if (!live || live.over) return 0;
    if (live.eaten % 2 !== 0) return 0;
    var pool = live.monsters.filter(function (m) { return m.alive && m.n <= live.power; });
    if (!pool.length) return 0;
    var want = Math.min(pool.length, 1 + (live.rnd() < 0.5 ? 1 : 0));
    var got = 0;
    for (var i = 0; i < want && pool.length; i++) {
      var m = pool.splice(Math.floor(live.rnd() * pool.length), 1)[0];
      if (!m) break;
      var target = Math.max(live.power + 1, Math.round(live.power * (1.3 + live.rnd() * 0.5)));
      m.n = target;
      m.base = target;
      m.hi = target;
      m.lv = 1;
      m.aggro = false;
      got += 1;
    }
    if (got) {
      renderEnts();
      floatText("😠 有 " + got + " 只恐龙盯上你了");
    }
    return got;
  }

  /* 吃一只回多少血：它数字的一半，最多 HEAL_MAX —— 回血不能白给，不然血形同虚设 */
  function healAmount(n) {
    var v = (typeof n === "number") ? n : ((n && n.n) || 0);
    return Math.min(HEAL_MAX, Math.max(1, Math.round(v / 2)));
  }

  function healBy(n) {
    if (!live) return 0;
    live.hp = Math.min(START_HP, live.hp + Math.max(0, n));
    return live.hp;
  }

  function dmgOf(m) {
    var n = (typeof m === "number") ? m : ((m && m.n) || 0);
    return Math.min(BITE_MAX, Math.max(1, Math.round(n / 5)));
  }

  function bite(m, dmg) {
    if (!live || live.over || live.busy) return;
    if (Date.now() < (live.graceUntil || 0)) return;
    if (Date.now() < (live.biteAt || 0)) return;
    live.biteAt = Date.now() + BITE_CD;
    live.hp = Math.max(0, live.hp - dmg);
    live.bites = (live.bites || 0) + 1;
    // v77：被咬不再把你弹开 —— 你不操控就该站着不动，位移交给玩家自己
    floatText("🩸 被咬 −" + dmg + " → 剩 " + live.hp + "%");
    var need = m.n - live.power;
    tip("被 " + nameOf(m.id) + "（" + m.n + " 点）咬了一口：血 −" + dmg + " → 剩 " + live.hp +
      "%（还差 " + need + " 点才打得过，先跑开 —— 它只有你一半快，去吃小的回血）");
    syncHud();
    hudHurt();
    if (window.SFX) SFX.click();
    if (live.hp <= 0) { settle("dead"); return; }
  }

  /* 被咬的时候让"血量"这块闪一下红 —— 数字在动，但眼睛也要先被抓住 */
  function hudHurt() {
    var box = $("egHpBox");
    if (!box || !box.classList) return;
    box.classList.remove("is-hurt");
    box.classList.add("is-hurt");
    setTimeout(function () { if (box.classList) box.classList.remove("is-hurt"); }, 560);
  }

  function radiusOf(m) { return CONTACT + (TIERS[m.tier].scale - 1) * 46; }

  function checkContact() {
    if (!live || live.busy || live.over) return;
    if (Date.now() < live.coolUntil) return;
    var best = null, bestD = Infinity;
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      var d = Math.hypot(m.x - live.px, m.y - live.py);
      if (d < radiusOf(m) && d < bestD) { bestD = d; best = { kind: "mon", ent: m }; }
    });
    live.ruins.forEach(function (r) {
      if (!r.alive) return;
      var d = Math.hypot(r.x - live.px, r.y - live.py);
      if (d < CONTACT && d < bestD) { bestD = d; best = { kind: "ruin", ent: r }; }
    });
    if (best) hit(best.kind, best.ent);
  }

  /* 首页标签还亮着吗 —— 用来判断"界面是被别人临时顶掉的"还是"玩家真的换页了" */
  function homeTabOn() {
    var t = (typeof document !== "undefined" && document.querySelector) ? document.querySelector('.tab[data-tab="home"]') : null;
    return !!(t && t.classList && t.classList.contains("active"));
  }

  function startLoop() {
    stopLoop();
    if (typeof requestAnimationFrame !== "function") return;
    lastT = Date.now();
    var frame = function () {
      if (!live) { rafId = null; return; }
      if (!$("egWorld")) {
        // 界面被顶掉了（典型：毕业发星星 → 进化庆祝，关掉时它会重画首页）
        // 还留在首页标签就按现有状态重画；真换页了就安静收尾，不要抢界面
        if (!live.over && homeTabOn()) { renderWorld(); }
        else { rafId = null; return; }
      }
      var t = Date.now();
      var dt = (t - lastT) / 1000;
      lastT = t;
      tick(dt);
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (rafId != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    rafId = null;
  }

  function floatText(text) {
    var f = $("egFloat");
    if (!f) return;
    f.textContent = text;
    f.classList.add("show");
    setTimeout(function () { if (f.classList) f.classList.remove("show"); }, 1500);
  }
  function tip(text) {
    var t = $("egTip");
    if (t) t.textContent = text;
  }

  /* ---------- 算式：答案要孩子自己点出来 ---------- */
  function calc(a, b, op) { return op === "−" ? a - b : a + b; }

  var OPT_OFFSETS = [1, -1, 2, -2, 10, -10, 9, 11, -9, 20, -20];

  function choicesFor(res, count) {
    count = count || 4;
    var out = [res], i, v;
    for (i = 0; i < OPT_OFFSETS.length && out.length < count; i++) {
      v = res + OPT_OFFSETS[i];
      if (v > 0 && out.indexOf(v) === -1) out.push(v);
    }
    i = 3;
    while (out.length < count) {
      v = res + i;
      if (v > 0 && out.indexOf(v) === -1) out.push(v);
      i += 1;
    }
    return out;
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor((rnd ? rnd() : Math.random()) * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function closeStage() {
    var stage = $("egStage");
    if (stage) { stage.classList.remove("show"); stage.innerHTML = ""; }
  }

  function askMath(a, b, op, o) {
    o = o || {};
    var stage = $("egStage");
    var res = calc(a, b, op);
    var kind = kindOf(a, b, op);
    if (!stage) { (o.onRight || function () {})(res, kind); return; }
    var opts = shuffle(choicesFor(res, 4), live ? live.rnd : null);
    stage.innerHTML = '<div class="eg-modal">' +
      (o.badge ? '<div class="eg-askbadge">' + esc(o.badge) + "</div>" : "") +
      '<div class="eg-eq"><b>' + a + '</b><span class="eg-op">' + op + "</span><b>" + b +
      '</b><span class="eg-op">=</span><b class="eg-res">?</b></div>' +
      '<div class="eg-eq-note">' + esc(o.note || "自己算一算") + "</div>" +
      '<div class="eg-opts">' + opts.map(function (v) {
        return '<button class="eg-opt" data-v="' + v + '">' + v + "</button>";
      }).join("") + "</div>" +
      "</div>";
    stage.classList.add("show");

    var done = false;
    // 刚弹出来的这几百毫秒不收点击：走路的点击会正好落在选项上，一题白丢
    var openedAt = Date.now();
    var btns = stage.querySelectorAll(".eg-opt");
    var resEl = stage.querySelector(".eg-res");
    var noteEl = stage.querySelector(".eg-eq-note");
    Array.prototype.forEach.call(btns, function (btn) {
      btn.addEventListener("click", function () {
        if (done) return;
        if (Date.now() - openedAt < OPEN_SHIELD) return;
        done = true;
        var picked = parseInt(btn.getAttribute("data-v"), 10);
        var right = picked === res;
        if (resEl) { resEl.textContent = String(res); resEl.classList.add("is-in"); }
        if (right) {
          btn.classList.add("is-right");
          if (window.SFX) SFX.win();
          setTimeout(function () {
            closeStage();
            (o.onRight || function () {})(res, kind);
          }, 620);
        } else {
          btn.classList.add("is-wrong");
          Array.prototype.forEach.call(btns, function (b2) {
            if (parseInt(b2.getAttribute("data-v"), 10) === res) b2.classList.add("is-right");
          });
          if (noteEl) noteEl.textContent = a + (op === "−" ? " 减 " : " 加 ") + b + " 是 " + res + "（你选的是 " + picked + "）";
          noteMiss(a, b, op);
          if (window.SFX) SFX.click();
          setTimeout(function () {
            closeStage();
            (o.onWrong || o.onRight || function () {})(res, kind);
          }, 1700);
        }
      });
    });
  }

  /* ---------- 答对/答错的记账 ---------- */
  function markRight(a, b, op, res) {
    if (!live) return null;
    live.rights += 1;
    live.streak += 1;
    if (live.streak > live.streakBest) live.streakBest = live.streak;
    var r = rec();
    r.rights += 1;
    if (live.streakBest > r.streakBest) r.streakBest = live.streakBest;
    if (res > r.bestSum) r.bestSum = res;
    if (S.recordAnswer) S.recordAnswer("math", true, true);
    save();
    return learnKind(kindOf(a, b, op));
  }
  function markWrong() {
    if (!live) return;
    live.wrongs += 1;
    live.streak = 0;
    rec().wrongs += 1;
    if (S.recordAnswer) S.recordAnswer("math", false);
    save();
  }
  function afterKind(kind) {
    if (!kind) return;
    if (App) App.toast("✅ 你会了「" + kindLabel(kind) + "」");
    floatText("✅ 会了：" + kindLabel(kind));
    syncHud();
    checkMilestones();
  }

  /* ---------- 碰上之后 ---------- */
  function hit(kind, ent) {
    if (!live || live.busy || live.over) return;
    if (kind === "ruin") return takeRuin(ent);
    return takeMonster(ent);
  }

  function takeMonster(m) {
    if (!m.alive || live.busy) return;
    var c = compare(live.power, m.n);
    if (c > 0) return eatMonster(m);
    if (c < 0) return bite(m, dmgOf(m));      // 比你大的：不问你题，直接咬
    return equal(m);
  }

  /* 吃掉：随机出加法或减法，算对了才吃到 —— 加法和减法在这里是同等分量 */
  function eatMonster(m) {
    live.busy = true;
    var gain = m.n, wasKing = m.tier === "king", before = live.power;
    // 到顶了就不再出加法（力量不会再涨，出加法就是撒谎），
    // 只问"你比它多多少" —— 数字全是真的，照样吃掉、回血、计入配额。
    var op = atCap() ? "−" : (live.rnd() < 0.4 ? "−" : "+");
    if (window.SFX) SFX.click();

    var finish = function (ok, res) {
      if (!ok) {
        m.alive = false;
        renderEnts();
        markWrong();
        live.busy = false;
        live.coolUntil = Date.now() + 900;
        tip("算错了，它一溜烟跑了：正确是 " + res + "（" + before + (op === "−" ? " − " : " + ") + gain + "）。下一只再试。");
        floatText("💨 它跑掉了");
        bumpAct();
        return;
      }
      m.alive = false;
      renderEnts();
      floatText("😋 吃掉了！");
      live.eaten += 1;
      cheerPlayer("attack");
      rec().eaten = (rec().eaten || 0) + 1;
      var heal = healAmount(gain);                       // 吃掉小的能回血：它的一半，最多 HEAL_MAX
      healBy(heal);
      var just = markRight(before, gain, op, res);
      live.busy = false;
      if (wasKing) kingDown();
      var wasAtCap = atCap();
      var topped = addPower(gain);
      syncHud();
      tip(wasAtCap
        ? "吃掉 " + nameOf(m.id) + "：力量已经到本区极限 " + live.cap + "，这一只算进去了 —— 血 +" + heal + " → " + live.hp + "%"
        : "吃掉 " + nameOf(m.id) + "：力量 +" + gain + " → " + live.power + "，血 +" + heal + " → " + live.hp + "%");
      afterKind(just);
      checkMilestones();
      if (topped) return;
      if (quotaReached()) return;
      boostHunters();                                    // 每吃两只，抬一两只怪到"你的 1.3~1.8 倍"
      bumpAct();
      if (window.SFX) SFX.win();
    };

    askMath(before, gain, op, {
      badge: op === "−" ? "🔍 你比它多多少" : "",
      note: op === "−"
        ? "它是 " + gain + "，你是 " + before + " —— 先算你比它多多少"
        : "吃掉它就加到自己身上 —— 先算：" + before + " 加 " + gain,
      onRight: function (res) { finish(true, res); },
      onWrong: function (res) { finish(false, res); }
    });
  }

  function equal(m) {
    live.busy = true;
    if (window.SFX) SFX.click();
    var out = pickEqual(live.rnd);
    var stage = $("egStage");
    if (stage) {
      stage.innerHTML = '<div class="eg-modal"><div class="eg-eq">' +
        "<b>" + live.power + '</b><span class="eg-op">=</span><b>' + m.n + '</b><span class="eg-op">?</span><b class="eg-res">?</b>' +
        '</div><div class="eg-eq-note">一样大 —— 谁赢不好说…</div></div>';
      stage.classList.add("show");
    }
    setTimeout(function () {
      if (!live) return;
      if (out.k === "draw") {
        live.hp = Math.max(10, Math.round(live.hp / 2));
        pushAway(m, 80);
      } else if (out.k === "narrow") {
        live.hp = 10;
        m.alive = false;
        renderEnts();
        if (m.tier === "king") kingDown();
      } else {
        live.hp = 0;
      }
      live.busy = false;
      live.coolUntil = Date.now() + 900;
      syncHud();
      showEqualResult(out, m);
      if (out.k === "doom") return;
      if (window.SFX) SFX.win();
    }, 950);
  }

  function pushAway(m, dist) {
    if (!live) return;
    var ux = live.px - m.x, uy = live.py - m.y;
    var l = Math.hypot(ux, uy);
    if (l < 1) { ux = -1; uy = 0; l = 1; }
    live.px = clamp(live.px + (ux / l) * dist, 24, W - 24);
    live.py = clamp(live.py + (uy / l) * dist, 24, H - 24);
    placePlayer();
    applyCamera();
  }

  /* ---------- 遗迹：普通 / 复习 ---------- */
  function takeRuin(r) {
    if (!r.alive || live.busy) return;
    var miss = (r.review && live.reviewsLeft > 0) ? takeMiss() : null;
    consumeRuin(r);
    if (miss) return reviewAsk(r, miss);

    live.busy = true;
    if (window.SFX) SFX.click();
    var out = ruinRoll(live.rnd);
    var before = live.power;

    if (out.k === "add") {
      askMath(before, out.n, "+", {
        note: "遗迹门口的封泥碎了 —— 是宝藏",
        onRight: function (res, kind) {
          live.ruinCount += 1;
          var just = markRight(before, out.n, "+", res);
          live.busy = false;
          cheerPlayer("jump");
          var topped = addPower(out.n);
          syncHud();
          tip("遗迹里是宝库：力量 " + before + " → " + live.power);
          floatText("✨ 力量 +" + out.n);
          afterKind(just);
          checkMilestones();
          if (topped) return;
          bumpAct();
          if (window.SFX) SFX.win();
        },
        onWrong: function () {
          live.ruinCount += 1;
          markWrong();
          live.busy = false;
          live.coolUntil = Date.now() + 600;
          tip("算错了，遗迹塌了：" + before + " + " + out.n + " = " + (before + out.n) + "。宝库没来得及搬。（力量不变）");
          floatText("💨 遗迹塌了");
          bumpAct();
        }
      });
      return;
    }

    var taken = subAmount(before, out.n);
    if (taken <= 0) {
      live.ruinCount += 1;
      live.traps += 1;
      live.busy = false;
      syncHud();
      tip("遗迹里是陷阱，但机关没伤到你 —— 力量已经到底了（最少留 " + MIN_POWER + " 点）。");
      floatText("💥 什么都没掉");
      bumpAct();
      return;
    }
    askMath(before, taken, "−", {
      note: "遗迹里的机关弹了出来 —— 先算：" + before + " 减 " + taken,
      onRight: function (res, kind) {
        live.power = subFloor(before, taken);
        live.ruinCount += 1;
        live.traps += 1;
        var just = markRight(before, taken, "−", res);
        live.busy = false;
        cheerPlayer("jump");
        syncHud();
        tip("遗迹里是陷阱：力量 " + before + " → " + live.power + "（力量最少留 " + MIN_POWER + " 点）");
        floatText("💥 力量 −" + taken);
        afterKind(just);
        bumpAct();
      },
      onWrong: function () {
        live.power = subFloor(before, taken);
        live.ruinCount += 1;
        live.traps += 1;
        markWrong();
        live.busy = false;
        syncHud();
        tip("算错了，机关照样弹了出来：" + before + " − " + taken + " = " + live.power + "。");
        floatText("💥 力量 −" + taken);
        bumpAct();
      }
    });
  }

  function consumeRuin(r) {
    r.alive = false;
    live.busy = true;
    renderEnts();
  }

  /* 复习古迹：把上次算错的题原样再问一次 */
  function reviewAsk(r, miss) {
    if (window.SFX) SFX.click();
    askMath(miss.a, miss.b, miss.op, {
      badge: "📚 复习古迹 · 上次这题算错了",
      note: "再算一次 —— 算对了就有奖励",
      onRight: function (res, kind) {
        live.reviews += 1;
        live.reviewsLeft -= 1;
        clearMiss(miss.a, miss.b, miss.op);
        var just = markRight(miss.a, miss.b, miss.op, res);
        live.busy = false;
        cheerPlayer("attack");
        var topped = addPower(live.reviewBonus);
        syncHud();
        tip("复习古迹：这道题你算对了！力量 +" + live.reviewBonus + "（错题本里划掉一条）");
        floatText("📚 复习 +" + live.reviewBonus);
        afterKind(just);
        checkMilestones();
        if (topped) return;
        bumpAct();
        if (window.SFX) SFX.win();
      },
      onWrong: function () {
        live.reviewsLeft -= 1;
        markWrong();
        live.busy = false;
        live.coolUntil = Date.now() + 600;
        tip("复习古迹：还是没算对，这题留在错题本里，下次再来。");
        floatText("📚 下次再来");
        bumpAct();
      }
    });
  }

  function kingDown() {
    if (!live) return;
    live.kills += 1;
    syncHud();
    floatText("🏆 击败大首领！");
    if (App) App.toast("🏆 击败了一只大首领");
    checkMilestones();
    save();
  }

  function syncHud() {
    if (!live) return;
    var p = $("egPower"), h = $("egHp"), s = $("egStreak"), k = $("egKinds"), q = $("egQuota"), pn = $("egPlayerNum");
    if (p) p.innerHTML = live.power + " <i>/" + live.cap + "</i>";
    if (q) q.innerHTML = live.eaten + " <i>/" + live.quota + "</i>";
    if (pn) pn.textContent = String(live.power);
    if (h) h.textContent = live.hp + "%";
    var bar = $("egHpBar");
    if (bar) {
      var pct = Math.max(0, Math.min(100, Math.round(live.hp)));
      bar.style.width = pct + "%";
      if (bar.parentNode && bar.parentNode.classList) bar.parentNode.classList.toggle("is-low", pct <= 30);
    }
    if (s) s.textContent = String(live.streak);
    if (k) k.innerHTML = kindsDoneCount() + " <i>/" + KINDS.length + "</i>";
  }

  function showEqualResult(out, m) {
    var stage = $("egStage");
    if (!stage) return;
    stage.innerHTML = '<div class="eg-modal"><div class="eg-out eg-out-' + out.k + '">' +
      '<div class="eg-out-t">' + (out.k === "draw" ? "平局" : out.k === "narrow" ? "惨胜" : "同归于尽") + "</div>" +
      '<div class="eg-out-s">' + esc(out.text) + "</div>" +
      (out.k === "doom" ? '<button class="btn green" id="egEnd">看看这一趟的战绩</button>'
        : '<button class="btn green" id="egNext">继续走 ▶</button>') +
      "</div></div>";
    stage.classList.add("show");
    var next = $("egNext");
    if (next) next.addEventListener("click", function () {
      closeStage();
      if (window.SFX) SFX.click();
      live.coolUntil = Date.now() + 900;
    });
    var end = $("egEnd");
    if (end) end.addEventListener("click", function () {
      closeStage();
      if (window.SFX) SFX.click();
      settle("doom");
    });
  }

  /* ---------- 毕业 / 收工 ---------- */
  function graduate() {
    if (!live || live.over) return;
    var z = live.zone;
    var r = rec();
    r.grad[z.id] = (r.grad[z.id] || 0) + 1;
    r.gradTotal += 1;
    save();
    checkMilestones();
    settle("grad");
  }

  function settle(reason) {
    if (!live) return;
    live.over = true;
    stopLoop();
    destroy3D();
    closeStage();
    var r = rec();
    r.runs += 1;
    if (live.streakBest > r.streakBest) r.streakBest = live.streakBest;
    save();
    var view = $("view");
    if (!view) return;
    var z = live.zone;
    var title = reason === "grad" ? "🌟 " + z.name + " · 毕业！"
      : reason === "dead" ? "💀 被咬倒了 · 这一趟结束"
      : reason === "doom" ? "💀 这一趟结束了" : "🏁 收工";
    view.innerHTML =
      '<div class="view"><div class="card eg-win">' +
        '<div class="eg-win-t">' + title + "</div>" +
        '<div class="eg-win-s">' +
          "力量 " + live.power + " / " + live.cap + "<br>" +
          "吃掉 " + live.eaten + " / " + live.quota + " 只 · 走了 " + live.round + " 轮<br>" +
          "算对 " + live.rights + " 题 · 算错 " + live.wrongs + " 题 · 最长连对 " + live.streakBest +
          (live.power >= live.cap ? "<br>力量到顶了 —— 本区极限 " + live.cap : "") +
          (live.bites ? "<br>被咬了 " + live.bites + " 口" : "") +
          (live.reviews ? "<br>复习古迹答对 " + live.reviews + " 题" : "") +
        "</div>" +
        '<div class="eg-rec" style="margin-bottom:10px">' +
          '<div class="eg-rec-i"><span>最长连对</span><b>' + r.streakBest + "</b></div>" +
          '<div class="eg-rec-i"><span>算过的最大和</span><b>' + r.bestSum + "</b></div>" +
          '<div class="eg-rec-i"><span>会了几类</span><b>' + kindsDoneCount() + " / " + KINDS.length + "</b></div>" +
          '<div class="eg-rec-i"><span>毕业总数</span><b>' + r.gradTotal + "</b></div>" +
          '<div class="eg-rec-i"><span>你看到的大吃小</span><b>' + (r.ecoEaten || 0) + "</b></div>" +
        "</div>" +
        '<div class="sub" style="font-size:12px;margin-top:6px">🌿 原野是活的：强龙会追弱龙、弱龙会逃。你也可以赶在强龙前面吃掉弱龙 —— 停下来看看谁在追谁。</div>' +
        '<button class="btn green" id="egAgain">再来一趟 ▶</button>' +
        (window.Express ? window.Express.linkHTML("eatgame") : "") +
        '<button class="btn ghost block" id="egHome" style="margin-top:8px">回到原野地图</button>' +
      "</div></div>";
    var again = $("egAgain");
    if (again) again.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      startRun(z.id);
    });
    var home = $("egHome");
    if (home) home.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      renderHome();
    });
    if (window.SFX) { if (reason === "grad") SFX.win(); else SFX.click(); }
  }

  /* ---------- 一样大的三种结果 ---------- */
  var EQUAL = [
    { k: "draw", w: 45, text: "两边都受了伤，它退走了 —— 你也掉了一半血" },
    { k: "narrow", w: 30, text: "你赢了，它倒下了，但你也只剩一丝力气（血量 10%）" },
    { k: "doom", w: 25, text: "两边都倒下了……这一趟到此为止" }
  ];
  function pickEqual(rnd) {
    var r = typeof rnd === "function" ? rnd() : Math.random();
    var acc = 0;
    for (var i = 0; i < EQUAL.length; i++) { acc += EQUAL[i].w / 100; if (r < acc) return EQUAL[i]; }
    return EQUAL[EQUAL.length - 1];
  }

  var API = {
    render: renderHome, list: renderHome, setApp: setApp,
    _zones: ZONES, _zone: zoneOf, _tiers: TIERS, _order: ORDER, _pool: POOL,
    _world: { W: W, H: H },
    _kinds: KINDS, _kindNeed: KIND_NEED,
    _kindOf: kindOf, _kindLabel: kindLabel,
    _kindsRec: kindsRec, _kindsDone: kindsDoneCount, _learnKind: learnKind,
    _miss: missList, _noteMiss: noteMiss, _takeMiss: takeMiss, _clearMiss: clearMiss,
    _reviewBonus: reviewBonus,
    _dmgOf: dmgOf,
    _heal: healBy,
    _healAmount: healAmount,
    _atCap: atCap,
    _boostHunters: boostHunters,
    _ecology: ecologyUpdate,
    _hints: updateHints,
    _bite: bite,
    _const: { CONTACT: CONTACT, GROW_EVERY: GROW_EVERY, BITE_HP: BITE_HP, MIN_POWER: MIN_POWER,
              MIN_MON: MIN_MON, REVIEWS: REVIEWS, AGGRO_R: AGGRO_R, GIVE_UP_R: GIVE_UP_R,
              CHASE_RATIO: CHASE_RATIO, BITE_MAX: BITE_MAX, START_HP: START_HP,
              GRACE_MS: GRACE_MS, HEAL_MAX: HEAL_MAX, OPEN_SHIELD: OPEN_SHIELD },
    _start: startRun,
    _live: function () { return live; },
    _tick: tick,
    _setMove: setMove,
    _interact: function (kind, key) {
      if (!live) return;
      var m = live.monsters.filter(function (x) { return x.alive && x.key === key; })[0];
      if (m) return takeMonster(m);
      var r = live.ruins.filter(function (x) { return x.alive && x.key === key; })[0];
      if (r) return takeRuin(r);
    },
    _interactAt: checkContact,
    _teleport: function (x, y) {
      if (!live) return;
      live.px = clamp(x, 24, W - 24);
      live.py = clamp(y, 24, H - 24);
      placePlayer();
      applyCamera();
    },
    _nOf: nOf,
    _maxLv: MAX_LV,
    _grow: growAll,
    _bump: bumpAct,
    _ensureFarmable: ensureFarmable,
    _hasBeatble: hasBeatble,
    _compare: compare,
    _subFloor: subFloor,
    _subAmount: subAmount,
    _choices: choicesFor,
    _addPower: addPower,
    _graduate: graduate,
    _quotaReached: quotaReached,
    _equal: EQUAL,
    _pickEqual: pickEqual,
    _rec: rec,
    _checkMilestones: checkMilestones,
    _milestones: MILESTONES,
    _settle: settle,
    _stopLoop: stopLoop,
    _three: function () { return !!(e3d && e3d.view); },
    exit: function () { stopLoop(); destroy3D(); }
  };
  if (typeof window !== "undefined") window.EatGame = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
