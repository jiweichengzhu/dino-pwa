/* ===== 大吃小：数字小世界（v62）=====
 * 一片原野，一只小恐龙，到处是比它大和比它小的家伙。没有关卡，也没有"最后的 boss"：
 * 走到谁身边就碰到谁，事情就地发生。
 *
 *   比你小   → 吃掉，力量相加        5 + 3 = 8
 *   比你大   → 撞回来，先算差多少    12 − 5 = 7
 *   一样大   → 三种结果：平局 / 惨胜 / 同归于尽
 *   遗迹     → 可能是宝库（+），也可能是陷阱（−）
 *   小怪 < 精英怪 < 小首领 < 大首领：个头、徽章颜色、数字都一级比一级大
 *   小首领和大首领会咬人：力量 −2、血 −10
 *   每走 3 步，全场怪物长大一级，数字跟着往上长
 *
 * 为什么这样做：
 *   - 数字一直在变（怪物会长大），所以"比大小"不能靠记，每遇到一只都得重新比
 *   - 加法和减法都出现在"非算不可"的地方：不先算出差多少，就不知道自己该去哪
 *   - 遗迹把加减放在同一个动作里：同一座遗迹，可能是 +8，也可能是 −3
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
  function ri(rnd, lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); }
  function subFloor(a, b) { return Math.max(MIN_POWER, a - Math.max(1, b)); }
  /* 实际能减掉多少：力量有地板，算式必须和真正掉的血一致 */
  function subAmount(power, want) { return Math.max(0, Math.min(want, power - MIN_POWER)); }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 四个等级 ----------
   * step = 每长大一级数字加多少。等级越高长得越快，所以"大块头"会越来越难缠。
   */
  var TIERS = {
    mob:   { key: "mob",   name: "小怪",   step: 1, scale: 1.00, badge: "#8fa3bd", base: [1, 4] },
    elite: { key: "elite", name: "精英怪", step: 1, scale: 1.12, badge: "#4aa3ff", base: [5, 9] },
    chief: { key: "chief", name: "小首领", step: 2, scale: 1.26, badge: "#b47bff", base: [11, 16] },
    king:  { key: "king",  name: "大首领", step: 2, scale: 1.46, badge: "#ff4d4d", base: [20, 26] }
  };
  var ORDER = ["mob", "elite", "chief", "king"];

  /* 每个等级用哪些物种 —— 必须是 DATA 里真实存在的，否则卡片上没有中文名 */
  var POOL = {
    mob: ["compsognath", "micro", "proto", "psittaco", "raptor", "dilopho", "cerato",
          "coelophysis", "oviraptor", "bambiraptor", "sinovenator", "ornitholest"],
    elite: ["dromaeo", "deinonych", "troodon", "sinornitho", "monolopho", "sucho",
            "baryonyx", "herrera", "pachy", "styraco"],
    chief: ["utahraptor", "carnotaur", "yongchuan", "gorgosaur", "megalosaur", "cryolopho",
            "abelisaur", "sinraptor", "megaraptor", "achillobator"],
    king: ["tyranno", "carchar", "giganto", "torvo", "mapusaur", "therizino"]
  };

  /* ---------- 世界 ---------- */
  var W = 1800, H = 1200;
  var CONTACT = 58;          // 走到这么近就算碰上（大块头还要再近一点才好碰，所以按体型放大）
  var GROW_EVERY = 3;        // 每 3 次行动，全场怪物长大一级
  var KING_GAP = 4;          // 大首领倒下后，隔几轮再来一只（更强）
  var MIN_MON = 16;          // 场上至少留这么多只，少了就补（屏幕里总得看得见东西）
  var BITE = 2;              // 小首领/大首领会咬掉多少力量
  var MIN_POWER = 2;         // 力量最低保留 2：最小的怪是 1，掉到 1 就再也吃不掉任何东西了
  /* 力量封顶 99 —— 这不是难度限制，是"数学上必须封顶"：
   * 吃掉 = 把自己的力量换成"自己 + 对方"，如果对方也在无限长大，力量会指数爆炸
   * （实测 160 次行动能到 10^16，孩子面对的数字就完全失去意义了）。
   * 封顶 199 之后，每一次加法都还在孩子算得出的范围里（而且现在必须自己算出答案）。 */
  var MAX_POWER = 199;
  var MAX_LV = 10;           // 怪物最多长到 10 级（大首领封顶 20+9*2=38）
  var BITE_HP = 10;
  var START_POWER = 5;
  var START_HP = 100;
  var RUIN_ADD_P = 0.62;     // 遗迹是宝库的概率（平均算下来探索是赚的）

  var ZONES = [
    { id: "meadow", name: "幼崽草原", icon: "🌾", x: 30,   y: 30,  w: 720, h: 1140, tiers: ["mob"],                      props: ["🌾", "🌿", "🌱", "🪨"] },
    { id: "rocks",  name: "乱石坡",   icon: "🪨", x: 770,  y: 30,  w: 480, h: 575,  tiers: ["mob", "elite"],            props: ["🪨", "🌲", "🦴", "🌵"] },
    { id: "swamp",  name: "迷雾沼泽", icon: "🌫️", x: 770,  y: 625, w: 480, h: 545,  tiers: ["mob", "elite", "chief"],   props: ["🌫️", "🍄", "🌿", "💧"] },
    { id: "ash",    name: "灰烬火山", icon: "🌋", x: 1270, y: 30,  w: 500, h: 1140, tiers: ["elite", "chief", "king"],  props: ["🪨", "🔥", "🌋", "🦴"] }
  ];
  function zoneOf(id) {
    for (var i = 0; i < ZONES.length; i++) if (ZONES[i].id === id) return ZONES[i];
    return ZONES[0];
  }
  function zoneById(x, y) {
    for (var i = 0; i < ZONES.length; i++) {
      var z = ZONES[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return ZONES[0];
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.eatgame || typeof s.eatgame !== "object") s.eatgame = {};
    var r = s.eatgame;
    if (!r.done || typeof r.done !== "object") r.done = {};
    ["kills", "eaten", "runs", "peaks", "rights", "wrongs", "bestPower", "bestEaten", "bestRound"].forEach(function (k) {
      if (typeof r[k] !== "number") r[k] = 0;
    });
    return r;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 里程碑（星星只给一次，别太多也别太少） ---------- */
  var MILESTONES = [
    { id: "king1",  award: 2, text: "第一次击败大首领", need: function (r) { return r.kills >= 1; } },
    { id: "eat30",  award: 2, text: "累计吃掉 30 只",   need: function (r) { return r.eaten >= 30; } },
    { id: "peak1",  award: 3, text: "力量冲顶 " + MAX_POWER, need: function (r) { return r.peaks >= 1; } },
    { id: "eat120", award: 4, text: "累计吃掉 120 只",  need: function (r) { return r.eaten >= 120; } }
  ];
  function markRight() { live.rights += 1; rec().rights += 1; }
  function markWrong() { live.wrongs += 1; rec().wrongs += 1; }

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
    if (S.state) S.state.stars = (S.state.stars || 0) + award;
    if (S.addXP) S.addXP(award * 3);
    save();
    if (App) App.toast(got.map(function (m) { return "⭐ " + m.text + " +" + m.award; }).join("  "));
    return got;
  }

  /* ---------- 一局的状态 ---------- */
  var live = null;
  var rafId = null, lastT = 0;

  function nOf(base, lv, tier) { return base + (lv - 1) * TIERS[tier].step; }

  /* 比大小只在这里判断一次：1 = 我大（能吃），0 = 一样大，-1 = 我小（打不过） */
  function compare(power, n) { return power > n ? 1 : (power < n ? -1 : 0); }

  function spotIn(zone, rnd, avoid) {
    var pad = 60, best = null;
    for (var i = 0; i < 12; i++) {
      var x = clamp(zone.x + pad + rnd() * (zone.w - pad * 2), 40, W - 40);
      var y = clamp(zone.y + pad + rnd() * (zone.h - pad * 2), 40, H - 40);
      best = { x: x, y: y };
      if (!avoid) break;
      if (Math.hypot(x - avoid.x, y - avoid.y) > (avoid.r || 200)) break;
    }
    return best;
  }

  /* 围着某个点撒，但一定落在"开局那一屏"里 —— 一进来就得看见有东西可走 */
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

  /* 数字气泡要看得清：互相之间至少留这么远，不然两个数字会叠在一起 */
  var MIN_GAP = 104;

  function tooClose(x, y) {
    if (!live) return false;
    if (Math.hypot(x - live.px, y - live.py) < 96) return true;
    var i, m;
    for (i = 0; i < live.monsters.length; i++) {
      m = live.monsters[i];
      if (!m.alive) continue;
      if (Math.hypot(x - m.x, y - m.y) < MIN_GAP) return true;
    }
    for (i = 0; i < live.ruins.length; i++) {
      m = live.ruins[i];
      if (!m.alive) continue;
      if (Math.hypot(x - m.x, y - m.y) < 90) return true;
    }
    return false;
  }

  function pickSpot(zone, rnd, opts) {
    var spot = null;
    for (var t = 0; t < 26; t++) {
      spot = opts.near
        ? nearSpot(opts.near.x, opts.near.y, opts.near.rmin || 140, opts.near.rmax || 320, rnd)
        : spotIn(zone, rnd, opts.avoid);
      if (!tooClose(spot.x, spot.y)) return spot;
    }
    return spot;                  // 实在挤不开就用最后一个，别死循环
  }

  function makeMon(tier, zone, rnd, opts) {
    opts = opts || {};
    var t = TIERS[tier];
    var base = (typeof opts.base === "number") ? opts.base : ri(rnd, t.base[0], t.base[1]);
    var lv = opts.lv || 1;
    var sp = POOL[tier];
    var spot = pickSpot(zone, rnd, opts);
    return {
      key: "m" + (++live.seq),
      id: sp[Math.floor(rnd() * sp.length) % sp.length],
      tier: tier, base: base, lv: lv, n: nOf(base, lv, tier),
      alive: true, x: spot.x, y: spot.y
    };
  }

  function makeRuin(zone, rnd, avoid, near) {
    var spot = pickSpot(zone, rnd, near ? { near: near } : { avoid: avoid });
    return { key: "r" + (++live.seq), alive: true, x: spot.x, y: spot.y };
  }

  function startRun(seed) {
    var s = (typeof seed === "number" && isFinite(seed)) ? (seed | 0) : ((Date.now() % 2147483600) | 1);
    var rnd = mulberry32(s);
    live = {
      seed: s, rnd: rnd, seq: 0,
      acts: 0, round: 0, kingGap: 0,
      power: START_POWER, hp: START_HP, eaten: 0, kills: 0, ruinCount: 0, traps: 0, rights: 0, wrongs: 0,
      px: 200, py: 780, dir: 1, speed: 210,
      monsters: [], ruins: [],
      over: false, busy: false, coolUntil: 0,
      moveTarget: null, stick: { active: false, x: 0, y: 0, mag: 0 },
      camX: 0, camY: 0
    };
    var home = zoneOf("meadow");
    var avoid = { x: live.px, y: live.py, r: 210 };
    var near = { x: live.px, y: live.py, rmin: 140, rmax: 260 };

    // 你身边先站几只小的 —— 一进来就得看见能吃的
    for (var i = 0; i < 4; i++) live.monsters.push(makeMon("mob", home, rnd, { near: near }));
    for (var i2 = 0; i2 < 5; i2++) live.monsters.push(makeMon("mob", home, rnd, { avoid: avoid }));
    for (var j = 0; j < 4; j++) live.monsters.push(makeMon("mob", zoneOf("rocks"), rnd));
    for (var j2 = 0; j2 < 3; j2++) live.monsters.push(makeMon("elite", zoneOf("rocks"), rnd));
    for (var k = 0; k < 3; k++) live.monsters.push(makeMon("elite", zoneOf("swamp"), rnd));
    for (var k2 = 0; k2 < 2; k2++) live.monsters.push(makeMon("chief", zoneOf("swamp"), rnd));
    for (var l = 0; l < 2; l++) live.monsters.push(makeMon("elite", zoneOf("ash"), rnd));
    for (var l2 = 0; l2 < 2; l2++) live.monsters.push(makeMon("chief", zoneOf("ash"), rnd));
    live.monsters.push(makeMon("king", zoneOf("ash"), rnd));

    // 遗迹：两个就在附近（走过去就能撞见），其余散开
    for (var q = 0; q < 2; q++) {
      live.ruins.push(makeRuin(home, rnd, avoid, { x: live.px, y: live.py, rmin: 200, rmax: 330 }));
    }
    for (var q2 = 0; q2 < 6; q2++) live.ruins.push(makeRuin(ZONES[(q2 + 1) % ZONES.length], rnd, avoid));

    ensureFarmable();
    renderWorld();
    startLoop();
  }

  /* ---------- 补怪：保证"总有打得过的东西" ----------
   * 这是这个开放世界不会卡死的关键：如果场上全比你大，会补一只比你小的。
   */
  function spawnWeakNearPower() {
    if (!live) return null;
    var base = Math.max(1, live.power - 1 - ri(live.rnd, 0, 2));
    var zone = zoneById(clamp(live.px, 40, W - 40), clamp(live.py, 40, H - 40));
    var mon = makeMon("mob", zone, live.rnd, { base: base, lv: 1, avoid: { x: live.px, y: live.py, r: 150 } });
    mon.n = base;                       // lv=1，n = base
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

  /* ---------- 长大 ---------- */
  function growAll() {
    if (!live) return 0;
    live.round += 1;
    live.monsters.forEach(function (m) {
      if (!m.alive) return;
      m.lv = Math.min(MAX_LV, m.lv + 1);
      m.n = nOf(m.base, m.lv, m.tier);
    });
    ensureFarmable();
    if (live.ruins.filter(function (r) { return r.alive; }).length < 4) {
      live.ruins.push(makeRuin(ZONES[ri(live.rnd, 0, ZONES.length - 1)], live.rnd));
    }
    renderEnts();
    syncHud();                       // 轮次要立刻上屏，不然数字长了孩子以为没变
    return live.round;
  }

  function spawnKing() {
    if (!live) return null;
    // 场上已经有一只大首领就不再冒第二只
    if (live.monsters.some(function (m) { return m.alive && m.tier === "king"; })) return null;
    var zone = zoneOf("ash");
    // 新的首领比你现在略强 —— 它是目标，不是摆设
    var base = Math.min(TIERS.king.base[0] + MAX_LV * 2, Math.max(TIERS.king.base[0], live.power + 6));
    var mon = makeMon("king", zone, live.rnd, { base: base });
    mon.n = base;
    live.monsters.push(mon);
    renderEnts();
    return mon;
  }

  /* 加力量只有一个口子：封顶 + 冲顶结算 */
  function addPower(add) {
    live.power = Math.min(MAX_POWER, live.power + add);
    if (live.power >= MAX_POWER) { peak(); return true; }
    return false;
  }

  function bumpAct() {
    if (!live) return;
    live.acts += 1;
    if (live.acts % GROW_EVERY !== 0) return;
    growAll();
    if (live.kingGap > 0) {
      live.kingGap -= 1;
      if (live.kingGap === 0) spawnKing();
    }
    // 场上太冷清就补一只（让世界一直是活的）
    var alive = live.monsters.filter(function (m) { return m.alive; }).length;
    if (alive < MIN_MON) {
      var zone = ZONES[ri(live.rnd, 0, ZONES.length - 1)];
      live.monsters.push(makeMon("mob", zone, live.rnd, { lv: 1 + Math.floor(live.round / 2) }));
      renderEnts();
    }
    if (App) App.toast("第 " + live.round + " 轮 · 怪物都长大了：小怪 +1 精英 +1 小首领 +2 大首领 +2");
    floatText("🌱 全场怪物长大了一级");
  }

  /* ---------- 遗迹 ---------- */
  function ruinRoll(rnd) {
    var r = rnd();
    if (r < RUIN_ADD_P) {
      var add = 3 + Math.floor(rnd() * 6);       // 3..8
      if (rnd() < 0.28) add += 4;                // 有时是封存的大宝库
      return { k: "add", n: add };
    }
    return { k: "sub", n: 2 + Math.floor(rnd() * 4) };   // 2..5
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    stopLoop();
    live = null;
    var view = $("view");
    if (!view) return;
    var r = rec();
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦖 大吃小 · 数字小世界</h2>" +
          '<div class="sub">一片原野，没有关卡。走过去碰到谁，事情就地发生。</div>' +
        "</div>" +
        '<div class="card eg-rules">' +
          '<div class="eg-rule"><b>要自己算</b><span>每题四个答案，选对才算数；选错它会跑掉，但会告诉你正确答案</span></div>' +
          '<div class="eg-rule"><b>比你小</b><span>吃掉它，力量相加 · 5 + 3 = ? 要你自己算出 8</span></div>' +
          '<div class="eg-rule"><b>比你大</b><span>先算出还差多少 · 12 − 5 = ? 才知道要补多少</span></div>' +
          '<div class="eg-rule"><b>一样大</b><span>三种结果：平局 / 惨胜 / 同归于尽（这个不用算）</span></div>' +
          '<div class="eg-rule"><b>遗迹 🏛️</b><span>可能是宝库也可能是陷阱，进去一样要算 − 或 +</span></div>' +
          '<div class="eg-rule"><b>每走 3 步</b><span>全场怪物长大一级，数字跟着往上长</span></div>' +
          '<div class="eg-rule"><b>目标</b><span>力量涨到 ' + MAX_POWER + ' 点就算冲顶</span></div>' +
        "</div>" +
        '<div class="card">' +
          '<div class="eg-tier-row">' +
            ORDER.map(function (t) {
              var T = TIERS[t];
              return '<div class="eg-tier"><i style="color:' + T.badge + ';font-size:' + Math.round(14 * T.scale) + 'px">🦖</i>' +
                "<b>" + T.name + "</b><span>每级 +" + T.step + "</span></div>";
            }).join("") +
          "</div>" +
          '<div class="sub" style="font-size:10px;margin-top:8px">个头越大、徽章颜色越红，数字通常越大 —— 但还是要自己比一遍</div>' +
        "</div>" +
        '<div class="card eg-rec">' +
          '<div class="eg-rec-i"><span>累计击败</span><b>' + r.kills + "</b></div>" +
          '<div class="eg-rec-i"><span>累计冲顶</span><b>' + r.peaks + "</b></div>" +
          '<div class="eg-rec-i"><span>累计吃掉</span><b>' + r.eaten + "</b></div>" +
          '<div class="eg-rec-i"><span>累计算对</span><b>' + r.rights + "</b></div>" +
        "</div>" +
        '<button class="btn red block" id="egGo" style="margin-top:10px">出发走进原野 ▶</button>' +
        '<div class="sub" style="font-size:10px;text-align:center;margin-top:8px">左下摇杆走，或者点地图上想去的地方</div>' +
      "</div>";
    var go = view.querySelector("#egGo");
    if (go) go.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      startRun();
    });
  }

  /* ---------- 世界界面 ---------- */
  function renderWorld() {
    var view = $("view");
    if (!view || !live) return;
    view.innerHTML =
      '<div class="view eg-view">' +
        '<div class="eg-hud2">' +
          '<div class="eg-hud-item"><span>力量 / 上限</span><b id="egPower">' + live.power + " <i>/" + MAX_POWER + "</i></b></div>" +
          '<div class="eg-hud-item"><span>血量</span><b id="egHp">' + live.hp + "%</b></div>" +
          '<div class="eg-hud-item"><span>轮次</span><b id="egRound">' + live.round + "</b></div>" +
          '<div class="eg-hud-item"><span>击败</span><b id="egKills">' + live.kills + "</b></div>" +
          '<button class="eg-exit" id="egBack">收工</button>' +
        "</div>" +
        '<div class="eg-viewport" id="egViewport">' +
          '<div class="eg-world" id="egWorld" style="width:' + W + "px;height:" + H + 'px">' +
            ZONES.map(function (z) {
              return '<div class="eg-zone eg-zone-' + z.id + '" style="left:' + z.x + "px;top:" + z.y +
                "px;width:" + z.w + "px;height:" + z.h + 'px"><i>' + z.icon + "</i><span>" + esc(z.name) + "</span></div>";
            }).join("") +
            '<div class="eg-deco" id="egDeco"></div>' +
            '<div class="eg-ents" id="egEnts"></div>' +
            '<div class="eg-player" id="egPlayer"><i>🦕</i><b id="egPlayerNum">' + live.power + "</b></div>" +
          "</div>" +
          '<div class="eg-stick" id="egStick"><i id="egKnob"></i></div>' +
          '<div class="eg-float" id="egFloat"></div>' +
        "</div>" +
        '<div class="eg-overlay" id="egStage"></div>' +
        '<div class="eg-tip" id="egTip">走到谁身边就碰上谁 —— 先看清它的数字，再看自己的</div>' +
      "</div>";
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
    applyCamera(true);
    placePlayer();
  }

  function decorate() {
    var deco = $("egDeco");
    if (!deco || !live) return;
    var rnd = mulberry32(live.seed ^ 0x5f3759df);
    var html = "";
    ZONES.forEach(function (z) {
      for (var i = 0; i < 10; i++) {
        var x = Math.round(z.x + 20 + rnd() * (z.w - 40));
        var y = Math.round(z.y + 20 + rnd() * (z.h - 40));
        var p = z.props[Math.floor(rnd() * z.props.length) % z.props.length];
        html += '<i class="eg-prop" style="left:' + x + "px;top:" + y + "px;font-size:" +
          Math.round(16 + rnd() * 12) + 'px">' + p + "</i>";
      }
    });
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
      html += '<div class="eg-ent eg-ent-ruin" data-kind="ruin" data-key="' + r.key +
        '" style="left:' + Math.round(r.x) + "px;top:" + Math.round(r.y) + 'px">' +
        '<i>🏛️</i><b>?</b><span>遗迹 · 不知道里面是什么</span></div>';
    });
    box.innerHTML = html;
  }

  function placePlayer() {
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
    var world = $("egWorld");
    if (!world || !live) return;
    var vs = viewportSize();
    live.camX = clamp(live.px - vs.w / 2, 0, Math.max(0, W - vs.w));
    live.camY = clamp(live.py - vs.h / 2, 0, Math.max(0, H - vs.h));
    world.style.transform = "translate(" + Math.round(-live.camX) + "px," + Math.round(-live.camY) + "px)";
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
      if (t && t.closest && t.closest(".eg-stick,.eg-hud2,.eg-overlay")) return;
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
    } else if (live.moveTarget) {
      var tx = live.moveTarget.x - live.px, ty = live.moveTarget.y - live.py;
      var d = Math.sqrt(tx * tx + ty * ty);
      if (d < 5) live.moveTarget = null;
      else { dx = tx / d; dy = ty / d; }
    }
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0.001) {
      if (len > 1) { dx /= len; dy /= len; }
      var sp = live.speed * (live.busy ? 0.25 : 1);
      live.px = clamp(live.px + dx * sp * dt, 24, W - 24);
      live.py = clamp(live.py + dy * sp * dt, 24, H - 24);
      if (Math.abs(dx) > 0.05) live.dir = dx < 0 ? -1 : 1;
      placePlayer();
      applyCamera();
    }
    if (!live.busy) checkContact();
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

  function startLoop() {
    stopLoop();
    if (typeof requestAnimationFrame !== "function") return;
    lastT = Date.now();
    var frame = function () {
      if (!live || !$("egWorld")) { rafId = null; return; }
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
    if (c < 0) return blocked(m);
    return equal(m);
  }

  /* 吃掉：先自己算加法，算对了才加到自己身上 */
  function eatMonster(m) {
    live.busy = true;
    var gain = m.n, wasKing = m.tier === "king", before = live.power;
    if (window.SFX) SFX.click();
    askMath(before, gain, "+", {
      note: "吃掉它就加到自己身上 —— 先算：" + before + " 加 " + gain + " 是多少",
      onRight: function () {
        m.alive = false;
        renderEnts();
        floatText("😋 吃掉了！");
        live.eaten += 1;
        rec().eaten += 1;            // 累计吃掉（跨趟数），"累计吃掉 30 只"这类奖励靠它
        markRight();
        live.busy = false;
        if (wasKing) kingDown();
        var topped = addPower(gain);
        syncHud();
        checkMilestones();
        if (topped) return;
        bumpAct();
        if (window.SFX) SFX.win();
      },
      onWrong: function () {
        m.alive = false;
        renderEnts();
        markWrong();
        live.busy = false;
        live.coolUntil = Date.now() + 900;
        tip("算错了，它一溜烟跑了：" + before + " + " + gain + " = " + (before + gain) + "。下一只再试一次。");
        floatText("💨 它跑掉了");
        bumpAct();
      }
    });
  }

  /* 打不过 */
  function blocked(m) {
    var need = m.n - live.power, bites = m.tier === "chief" || m.tier === "king";
    live.busy = true;
    if (window.SFX) SFX.click();

    if (!bites) {
      // 小怪、精英怪只是把你撞回来 —— 这道减法就是"还差多少"
      var leave = function (msg) {
        live.busy = false;
        tip(msg);
        floatText("✋ 还差 " + need + " 点");
        pushAway(m, 44);
        live.coolUntil = Date.now() + 1500;
      };
      askMath(m.n, live.power, "−", {
        note: "它的数字减去你的数字 = 还差多少",
        onRight: function (diff) {
          markRight();
          leave("打不过：" + nameOf(m.id) + " 有 " + m.n + " 点，你只有 " + live.power + " 点，还差 " + diff + " 点。先去吃小的，或者探索遗迹。");
        },
        onWrong: function (diff) {
          markWrong();
          leave("算错了：还差 " + diff + " 点（" + m.n + " − " + live.power + " = " + diff + "）。它把你撞了回来。");
        }
      });
      return;
    }

    // 小首领和大首领会咬人：力量当场减掉，被咬掉多少先自己算
    var before = live.power, taken = subAmount(before, BITE);
    if (taken <= 0) {
      live.hp = Math.max(1, live.hp - BITE_HP);
      live.busy = false;
      syncHud();
      tip("被 " + nameOf(m.id) + " 咬了一口，不过你的力量已经到底了（最少留 " + MIN_POWER + " 点），只掉了血。");
      floatText("🩸 血 −" + BITE_HP);
      pushAway(m, 70);
      live.coolUntil = Date.now() + 1800;
      return;
    }
    var finish = function (ok) {
      live.power = subFloor(before, taken);
      live.hp = Math.max(1, live.hp - BITE_HP);
      live.busy = false;
      if (ok) markRight(); else markWrong();
      syncHud();
      tip((ok ? "被 " : "算错了（" + before + " − " + taken + " = " + (before - taken) + "）：被 ") +
        nameOf(m.id) + "（" + TIERS[m.tier].name + "）咬了一口：力量 " + before + " → " + live.power +
        "，血 −" + BITE_HP + "。它还差 " + need + " 点才打得过，先躲开。");
      floatText("🩸 力量 −" + taken);
      pushAway(m, 70);
      live.coolUntil = Date.now() + 1800;
    };
    askMath(before, taken, "−", {
      note: TIERS[m.tier].name + "不好惹 —— 会被咬掉多少，先算出来",
      onRight: function () { finish(true); },
      onWrong: function () { finish(false); }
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

  /* 遗迹：宝库要算加法，陷阱要算减法，先自己算 */
  function takeRuin(r) {
    if (!r.alive || live.busy) return;
    live.busy = true;
    r.alive = false;
    renderEnts();
    if (window.SFX) SFX.click();
    var out = ruinRoll(live.rnd);
    var before = live.power;

    if (out.k === "add") {
      askMath(before, out.n, "+", {
        note: "遗迹门口的封泥碎了 —— 是宝藏，先算：" + before + " 加 " + out.n,
        onRight: function () {
          live.ruinCount += 1;
          markRight();
          live.busy = false;
          var topped = addPower(out.n);
          syncHud();
          tip("遗迹里是宝库：力量 " + before + " → " + live.power);
          floatText("✨ 力量 +" + out.n);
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
      onRight: function () {
        live.power = subFloor(before, taken);
        live.ruinCount += 1;
        live.traps += 1;
        markRight();
        live.busy = false;
        syncHud();
        tip("遗迹里是陷阱：力量 " + before + " → " + live.power + "（力量最少留 " + MIN_POWER + " 点）");
        floatText("💥 力量 −" + taken);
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

  function kingDown() {
    if (!live) return;
    live.kills += 1;
    live.kingGap = KING_GAP + 1;
    rec().kills += 1;                 // 累计战绩（跨趟数），和本趟的 live.kills 分开记
    syncHud();
    floatText("🏆 击败大首领！");
    if (App) App.toast("🏆 击败了一只大首领（第 " + live.kills + " 只）");
    checkMilestones();
    save();
  }

  function syncHud() {
    if (!live) return;
    var p = $("egPower"), h = $("egHp"), r = $("egRound"), k = $("egKills"), pn = $("egPlayerNum");
    if (p) p.innerHTML = live.power + " <i>/" + MAX_POWER + "</i>";
    if (pn) pn.textContent = String(live.power);
    if (h) h.textContent = live.hp + "%";
    if (r) r.textContent = String(live.round);
    if (k) k.textContent = String(live.kills);
  }

  /* ---------- 算式：答案要孩子自己点出来 ----------
   * 以前是"先出问号，一秒后自己显示答案"——孩子只是看着数字变，没真的算。
   * 现在是四选一：选对了才算数，选错了会告诉他正确答案，但这一下白费。
   */
  function calc(a, b, op) { return op === "−" ? a - b : a + b; }

  var OPT_OFFSETS = [1, -1, 2, -2, 10, -10, 9, 11, -9, 20, -20];

  /* 四个选项：正确答案 + 三个"容易算错"的邻居（±1 ±2 ±10） */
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
    if (!stage) { (o.onRight || function () {})(res); return; }
    var opts = shuffle(choicesFor(res, o.count || 4), live ? live.rnd : null);
    stage.innerHTML = '<div class="eg-modal">' +
      '<div class="eg-eq"><b>' + a + '</b><span class="eg-op">' + op + "</span><b>" + b +
      '</b><span class="eg-op">=</span><b class="eg-res">?</b></div>' +
      '<div class="eg-eq-note">' + esc(o.note || (op === "−" ? a + " 减 " + b + " 是多少？" : a + " 加 " + b + " 是多少？")) + "</div>" +
      '<div class="eg-opts">' + opts.map(function (v) {
        return '<button class="eg-opt" data-v="' + v + '">' + v + "</button>";
      }).join("") + "</div>" +
      "</div>";
    stage.classList.add("show");

    var done = false;
    var btns = stage.querySelectorAll(".eg-opt");
    var resEl = stage.querySelector(".eg-res");
    var noteEl = stage.querySelector(".eg-eq-note");
    Array.prototype.forEach.call(btns, function (btn) {
      btn.addEventListener("click", function () {
        if (done) return;
        done = true;
        var picked = parseInt(btn.getAttribute("data-v"), 10);
        var right = picked === res;
        if (resEl) { resEl.textContent = String(res); resEl.classList.add("is-in"); }
        if (right) {
          btn.classList.add("is-right");
          if (window.SFX) SFX.win();
          setTimeout(function () {
            closeStage();
            (o.onRight || function () {})(res);
          }, 620);
        } else {
          btn.classList.add("is-wrong");
          Array.prototype.forEach.call(btns, function (b2) {
            if (parseInt(b2.getAttribute("data-v"), 10) === res) b2.classList.add("is-right");
          });
          if (noteEl) noteEl.textContent = a + (op === "−" ? " 减 " : " 加 ") + b + " 是 " + res + "（你选的是 " + picked + "）";
          if (window.SFX) SFX.click();
          setTimeout(function () {
            closeStage();
            (o.onWrong || o.onRight || function () {})(res);
          }, 1700);
        }
      });
    });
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
      stage.classList.remove("show");
      stage.innerHTML = "";
      if (window.SFX) SFX.click();
      live.coolUntil = Date.now() + 900;
    });
    var end = $("egEnd");
    if (end) end.addEventListener("click", function () {
      stage.classList.remove("show");
      stage.innerHTML = "";
      if (window.SFX) SFX.click();
      settle("doom");
    });
  }

  /* ---------- 力量冲顶（99）---------- */
  function peak() {
    if (!live || live.over) return;
    var r = rec();
    r.peaks = (r.peaks || 0) + 1;
    save();
    checkMilestones();     // 先发星星再换屏，孩子才看得到"冲顶 +3 ⭐"
    settle("peak");
  }

  /* ---------- 收工 / 结束 ---------- */
  function settle(reason) {
    if (!live) return;
    live.over = true;
    stopLoop();
    var stage0 = $("egStage");
    if (stage0) { stage0.classList.remove("show"); stage0.innerHTML = ""; }
    var r = rec();
    r.runs += 1;
    r.bestPower = Math.max(r.bestPower, live.power);
    r.bestEaten = Math.max(r.bestEaten, live.eaten);
    r.bestRound = Math.max(r.bestRound, live.round);
    save();
    var view = $("view");
    if (!view) return;
    var lines = [
      "最终力量 " + live.power + " / " + MAX_POWER, 
      "走了 " + live.round + " 轮 · 吃掉 " + live.eaten + " 只",
      "探索遗迹 " + live.ruinCount + " 次（其中 " + live.traps + " 次是陷阱）",
      "本趟击败大首领 " + live.kills + " 只",
      "算对 " + live.rights + " 题 · 算错 " + live.wrongs + " 题"
    ];
    var title = reason === "peak" ? "🌟 力量冲顶 " + MAX_POWER + "！"
      : reason === "doom" ? "💀 这一趟结束了" : "🏁 收工";
    view.innerHTML =
      '<div class="view"><div class="card eg-win">' +
        '<div class="eg-win-t">' + title + "</div>" +
        '<div class="eg-win-s">' + lines.join("<br>") + "</div>" +
        '<div class="eg-rec" style="margin-bottom:10px">' +
          '<div class="eg-rec-i"><span>累计击败</span><b>' + r.kills + "</b></div>" +
          '<div class="eg-rec-i"><span>累计冲顶</span><b>' + r.peaks + "</b></div>" +
          '<div class="eg-rec-i"><span>累计算对</span><b>' + r.rights + "</b></div>" +
          '<div class="eg-rec-i"><span>最高力量</span><b>' + r.bestPower + "</b></div>" +
        "</div>" +
        '<button class="btn green" id="egAgain">再走一趟 ▶</button>' +
        '<button class="btn ghost block" id="egHome" style="margin-top:8px">回到介绍</button>' +
      "</div></div>";
    var again = $("egAgain");
    if (again) again.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      startRun();
    });
    var home = $("egHome");
    if (home) home.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      renderHome();
    });
    if (window.SFX) SFX.click();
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
    _tiers: TIERS, _order: ORDER, _pool: POOL, _zones: ZONES,
    _world: { W: W, H: H },
    _const: { CONTACT: CONTACT, GROW_EVERY: GROW_EVERY, BITE: BITE, BITE_HP: BITE_HP, START_POWER: START_POWER, MIN_MON: MIN_MON },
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
    _compare: compare,
    _grow: growAll,
    _bump: bumpAct,
    _ensureFarmable: ensureFarmable,
    _hasBeatble: hasBeatble,
    _spawnKing: spawnKing,
    _ruinRoll: ruinRoll,
    _subFloor: subFloor,
    _subAmount: subAmount,
    _choices: choicesFor,
    _askMath: askMath,
    _stage: function () { return $("egStage"); },
    _checkMilestones: checkMilestones,
    _minPower: MIN_POWER,
    _maxPower: MAX_POWER,
    _maxLv: MAX_LV,
    _addPower: addPower,
    _peak: peak,
    _radiusOf: radiusOf,
    _equal: EQUAL,
    _pickEqual: pickEqual,
    _rec: rec,
    _milestones: MILESTONES,
    _settle: settle,
    _stopLoop: stopLoop
  };
  if (typeof window !== "undefined") window.EatGame = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
