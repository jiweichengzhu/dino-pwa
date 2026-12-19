/* ===== 读题三关：先弄清题目在说什么，再动手算（v88）=====
 *
 * 为什么单独做这一块：
 * 有的孩子口算很溜，一做应用题就百思不得其解 —— 不是不会算，是**没读懂题在说什么**。
 * 这时候如果让他"再算一遍"，练的还是运算，永远练不到理解。所以这里的每一步都**不算数**：
 *   ① 这题在讲什么事？  变多了 / 变少了 / 比一比谁多谁少 / 变两次
 *   ② 这题问的是什么？  一共多少 / 还剩多少 / 相差多少 / 其中一部分 / 原来有多少 / 另一个数
 *   ③ 要用哪两个数？    题目里故意多放一个用不上的数，孩子得把它认出来
 * 三步都过了，这一题结束（答案是下一步「算一算」的事）。
 *
 * 设计上对着孩子最常见的三个毛病：
 *   - 见「多」就加 → 第①关必须判断"变多还是变少"，不是找关键词。
 *   - 答非所问（算出总数，题目问的是还剩） → 第②关只认问句，不认算式。
 *   - 题里有两个数字就拿来乱算 → 第③关有干扰数字，乱抓会当场被材料点破。
 *
 * 蒙台梭利那几条：孤立难点（一步只问一件事）、错误控制靠材料（点错就把那句话里决定它的部分指出来）、
 * 不催不罚（不倒计时，点错只不算"第一次就对"，孩子这边看不到分数）、自由选择（两档随便挑）。
 *
 * 题型跟「故事算术」的 11 类教材变式对齐（合并/还剩/求另一部分/求加数/比多/比少/相差/排队第几/
 * 逆向比多/逆向比少/两步），所以孩子在这一关读懂的句子，下一关直接就能算。
 *
 * 一道题由一个种子完全决定（mulberry32），错题本存种子 → 下一轮把"那道题"原样重出。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }
  function pickV(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rndOf(x) {
    if (typeof x === "function") return x;
    var n = Number(x);
    if (!isFinite(n) || n <= 0) n = 1;
    return mulberry32(Math.floor(n) % 4294967296);
  }
  function newSeed() { return Math.floor(Math.random() * 2000000000) + 1; }
  function shuffle(a, rnd) {
    var x = a.slice(), r = rnd || Math.random;
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  var LEVELS = [
    { id: 1, name: "20 以内", icon: "🌱", hi: 20 },
    { id: 2, name: "100 以内", icon: "🌳", hi: 100 }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 三关的选项表 ----------
   * 第①关只问四种"数学动作"。四种都能在真实题目里当正解，所以不能靠排除法。
   * 第②关只问"题目在问哪个数"，六个说法都常见。
   */
  var SCENES = [
    { id: "up", label: "变多了（合起来）" },
    { id: "down", label: "变少了（拿走一些）" },
    { id: "cmp", label: "比一比（谁多谁少）" },
    { id: "twice", label: "变两次（先多后少、先少后多）" }
  ];
  var ASKS = [
    { id: "sum", label: "一共有多少" },
    { id: "left", label: "还剩多少" },
    { id: "diff", label: "相差多少" },
    { id: "part", label: "其中一部分是多少" },
    { id: "origin", label: "原来有多少" },
    { id: "other", label: "另一个数是多少" }
  ];
  function sceneLabel(id) {
    for (var i = 0; i < SCENES.length; i++) if (SCENES[i].id === id) return SCENES[i].label;
    return "";
  }
  function askLabel(id) {
    for (var i = 0; i < ASKS.length; i++) if (ASKS[i].id === id) return ASKS[i].label;
    return "";
  }

  /* ---------- 数字范围 ----------
   * 数量要数得过来：100 以内这一档，数字本身最多到 60（不能出现"99 只三角龙"） */
  function capNum(L) { return Math.min(L.hi, 60); }
  function addPair(L, rnd) {
    var c = capNum(L);
    var a = ri(rnd, 3, Math.max(3, Math.round(c * 0.55)));
    var bMax = Math.max(1, Math.min(L.hi - a, Math.round(c * 0.45)));
    return [a, ri(rnd, 1, bMax)];
  }
  function subPair(L, rnd) {
    var c = capNum(L);
    var a = ri(rnd, 6, Math.max(6, Math.min(c, L.hi)));
    var bMax = Math.max(1, Math.min(a - 1, Math.round(c * 0.45)));
    return [a, ri(rnd, 1, bMax)];
  }
  /* 要用的两个数必须是两个不同的数 —— 相同的话第③关只剩一个芯片可选，题目就废了 */
  function twoDiff(a, b, lo, hi) {
    var x = a, y = b;
    if (x === y) y = (y + 1 <= hi) ? y + 1 : y - 1;
    if (x === y) x = (x + 1 <= hi) ? x + 1 : x - 1;
    return [x, y];
  }
  /* 干扰数字：和要用的数都不一样，也不出现在问句里 */
  function noiseNum(L, rnd, used) {
    var c = capNum(L), guard = 0;
    while (guard++ < 40) {
      var n = ri(rnd, 2, Math.max(3, Math.round(c * 0.8)));
      if (used.indexOf(n) === -1) return n;
    }
    return used.indexOf(7) === -1 ? 7 : 9;
  }

  /* ---------- 11 类（对齐故事算术的教材变式） ---------- */
  var TYPES = [
    {
      id: "join", name: "合起来", eg: "3 + 4",
      make: function (L, rnd) {
        var p = addPair(L, rnd), ab = twoDiff(p[0], p[1], 1, L.hi), a = ab[0], b = ab[1];
        var n = noiseNum(L, rnd, [a, b]);
        var v = pickV([
          { who: "小恐龙", place: "河边", act: "喝水", come: "又跑来了", thing: "面小旗", where: "河边的草地上" },
          { who: "翼龙", place: "树枝上", act: "歇着", come: "又飞来了", thing: "个空篮子", where: "树底下" },
          { who: "小甲龙", place: "石头后", act: "晒太阳", come: "又爬来了", thing: "朵小花", where: "石头旁边" }
        ], rnd);
        return {
          text: v.place + "有 " + a + " 只" + v.who + "在" + v.act + "，" + v.come + " " + b + " 只。" +
            v.where + "还放着 " + n + " " + v.thing + "。",
          ask: "现在" + v.place + "一共有几只" + v.who + "？",
          scene: "up", askKind: "sum", use: [a, b], answer: a + b,
          whyScene: "「" + v.come + "」是又多了一些，所以是变多。",
          whyAsk: "题目最后问的是「一共有几只」，就是把两部分合起来。",
          whyUse: "「" + n + " " + v.thing + "」和几只" + v.who + "没有关系，用不上。"
        };
      }
    },
    {
      id: "take", name: "还剩多少", eg: "12 − 5",
      make: function (L, rnd) {
        var p = subPair(L, rnd), a = p[0], b = p[1], n = noiseNum(L, rnd, [a, b]);
        var v = pickV([
          { who: "小恐龙", place: "树下", go: "跑走了", thing: "个空篮子", where: "山坡上" },
          { who: "翼龙", place: "崖上", go: "飞走了", thing: "棵大树", where: "崖底下" },
          { who: "小甲龙", place: "草丛里", go: "爬走了", thing: "朵蘑菇", where: "草丛边上" }
        ], rnd);
        return {
          text: v.place + "有 " + a + " 只" + v.who + "，" + v.go + " " + b + " 只。" +
            v.where + "还有 " + n + " " + v.thing + "。",
          ask: v.place + "还剩几只" + v.who + "？",
          scene: "down", askKind: "left", use: [a, b], answer: a - b,
          whyScene: "「" + v.go + "」是少了一些，所以是变少。",
          whyAsk: "题目问「还剩几只」，是从原来的数里去掉一部分。",
          whyUse: "「" + n + " " + v.thing + "」和" + v.who + "有几只没有关系。"
        };
      }
    },
    {
      id: "part", name: "求另一部分", eg: "15 − 6",
      make: function (L, rnd) {
        var p = addPair(L, rnd), t = p[0] + p[1], b = ri(rnd, 2, Math.max(2, t - 2)), a = t - b;
        var n = noiseNum(L, rnd, [a, b, t]);
        return {
          text: "草地上有 " + t + " 只三角龙，其中 " + b + " 只趴在太阳底下睡觉，剩下的都在吃草。" +
            "草地边上还立着 " + n + " 块石头。",
          ask: "吃草的三角龙有几只？",
          scene: "down", askKind: "part", use: [t, b], answer: a,
          whyScene: "一共就这么多，睡觉的那些占掉一部分，吃草的是剩下的 —— 从整体里去掉一部分。",
          whyAsk: "题目问「吃草的有几只」，就是问整体里的另一部分。",
          whyUse: "「" + n + " 块石头」和三角龙有几只没有关系。"
        };
      }
    },
    {
      id: "addend", name: "求加数", eg: "? + 6 = 14",
      make: function (L, rnd) {
        var p = addPair(L, rnd), a = p[0], b = p[1], t = a + b;
        var n = noiseNum(L, rnd, [a, b, t]);
        return {
          text: "窝里原来有 " + a + " 颗蛋，妈妈又下了几颗，现在一共有 " + t + " 颗。" +
            "窝边还堆着 " + n + " 根小树枝。",
          ask: "妈妈又下了几颗蛋？",
          scene: "up", askKind: "other", use: [t, a], answer: b,
          whyScene: "从原来的数变成了更大的数，还是变多。",
          whyAsk: "题目问「又下了几颗」，是问多出来的那一部分是多少。",
          whyUse: "「" + n + " 根小树枝」和蛋没有关系。"
        };
      }
    },
    {
      id: "more", name: "比…多", eg: "8 + 5",
      make: function (L, rnd) {
        var p = addPair(L, rnd), bd = twoDiff(p[0], Math.max(1, Math.round(p[1] / 2)), 1, 99);
        var b = bd[0], d = bd[1], a = b + d;
        var n = noiseNum(L, rnd, [a, b, d]);
        return {
          text: "剑龙比三角龙多 " + d + " 只，三角龙有 " + b + " 只。远处的树梢上还停着 " + n + " 只小虫。",
          ask: "剑龙有几只？",
          scene: "cmp", askKind: "other", use: [b, d], answer: a,
          whyScene: "题目在比两种恐龙谁多谁少，所以是比一比。",
          whyAsk: "题目问「剑龙有几只」，是比出来的那个数。",
          whyUse: "「" + n + " 只小虫」和剑龙有几只没有关系。"
        };
      }
    },
    {
      id: "less", name: "比…少", eg: "8 − 5",
      make: function (L, rnd) {
        var p = addPair(L, rnd), b = p[0], d = Math.max(1, Math.round(p[1] / 2)), a = b - d;
        if (a < 1 || a === d) d = Math.max(1, Math.floor(b / 3));
        a = b - d;
        if (a < 1 || a === d) { a = 1; d = Math.max(1, b - 1); }
        if (a === d) { a = Math.max(1, a - 1); d = b - a; }
        var n = noiseNum(L, rnd, [a, b, d]);
        return {
          text: "甲龙比三角龙少 " + d + " 只，三角龙有 " + b + " 只。山坡的另一边有 " + n + " 棵歪脖子树。",
          ask: "甲龙有几只？",
          scene: "cmp", askKind: "other", use: [b, d], answer: a,
          whyScene: "题目在比两种恐龙谁多谁少，所以是比一比。",
          whyAsk: "题目问「甲龙有几只」，是比出来的那个数。",
          whyUse: "「" + n + " 棵树」和甲龙有几只没有关系。"
        };
      }
    },
    {
      id: "diff", name: "相差多少", eg: "14 − 9",
      make: function (L, rnd) {
        var p = subPair(L, rnd), a = p[0], b = Math.max(1, a - p[1]);
        var n = noiseNum(L, rnd, [a, b]);
        return {
          text: "甲群有 " + a + " 只小恐龙，乙群有 " + b + " 只。两群之间隔着 " + n + " 块大石头。",
          ask: "甲群比乙群多几只？",
          scene: "cmp", askKind: "diff", use: [a, b], answer: a - b,
          whyScene: "题目在比两群谁多谁少，所以是比一比。",
          whyAsk: "题目问「多几只」，就是问相差多少。",
          whyUse: "「" + n + " 块石头」和恐龙数量没有关系。"
        };
      }
    },
    {
      id: "queue", name: "排队第几", eg: "5 + 4",
      make: function (L, rnd) {
        var qp = twoDiff(ri(rnd, 3, 9), ri(rnd, 2, 8), 2, 10);
        var a = qp[0], b = qp[1], n = noiseNum(L, rnd, [a, b]);
        return {
          text: "小恐龙排成一队去喝水。从前面数，小甲龙排第 " + a + " 个，它后面还有 " + b + " 只。" +
            "队伍旁边的地上有 " + n + " 个水坑。",
          ask: "这一队一共有几只小恐龙？",
          scene: "up", askKind: "sum", use: [a, b], answer: a + b,
          whyScene: "前面这一截和后面这一截合起来才是整队，所以是变多（合起来）。",
          whyAsk: "题目问「一共有几只」，是问整队有多长。",
          whyUse: "「" + n + " 个水坑」和队伍里有几只没有关系。"
        };
      }
    },
    {
      id: "revMore", name: "反着比（多）", eg: "13 − 5",
      make: function (L, rnd) {
        var p = addPair(L, rnd), b = p[0], d = Math.max(1, Math.round(p[1] / 2)), a = b + d;
        var n = noiseNum(L, rnd, [a, b, d]);
        return {
          text: "剑龙比三角龙多 " + d + " 只，剑龙有 " + a + " 只。河对岸还立着 " + n + " 棵大树。",
          ask: "三角龙有几只？",
          scene: "cmp", askKind: "other", use: [a, d], answer: b,
          whyScene: "题目在比两种恐龙谁多谁少，所以是比一比。",
          whyAsk: "题目问「三角龙有几只」，是比出来的另一个数。",
          whyUse: "「" + n + " 棵大树」和三角龙有几只没有关系。"
        };
      }
    },
    {
      id: "revLess", name: "反着比（少）", eg: "9 − 5",
      make: function (L, rnd) {
        var p = addPair(L, rnd), b = p[0], d = Math.max(1, Math.round(p[1] / 2)), a = b - d;
        if (a < 1 || a === d) d = Math.max(1, Math.floor(b / 3));
        a = b - d;
        if (a < 1 || a === d) { a = 1; d = Math.max(1, b - 1); }
        if (a === d) { a = Math.max(1, a - 1); d = b - a; }
        var n = noiseNum(L, rnd, [a, b, d]);
        return {
          text: "甲龙比三角龙少 " + d + " 只，甲龙有 " + a + " 只。远处的泥地上有 " + n + " 个脚印。",
          ask: "三角龙有几只？",
          scene: "cmp", askKind: "other", use: [a, d], answer: b,
          whyScene: "题目在比两种恐龙谁多谁少，所以是比一比。",
          whyAsk: "题目问「三角龙有几只」，是比出来的另一个数。",
          whyUse: "「" + n + " 个脚印」和三角龙有几只没有关系。"
        };
      }
    },
    {
      id: "two", name: "两步运算", eg: "15 − 4 + 6",
      make: function (L, rnd) {
        var p = subPair(L, rnd), a = p[0], b = p[1];
        /* 飞来的那一群：既不能和"原来""飞走"撞数，也不能让答案刚好回到原来的数。
         * 先算出可用范围，再把能用的数一个个列出来挑 —— 不要用"随手加减再试"的写法，
         * 那种写法会在边界上把答案顶出这一档（"20 以内"算出 21）。 */
        var room = L.hi - (a - b);
        if (room < 3) { b = Math.max(1, a - (L.hi - 3)); room = L.hi - (a - b); }
        var cMax = Math.min(9, Math.max(2, room)), cands = [];
        for (var cc = 2; cc <= cMax; cc++) {
          if (cc === a || cc === b) continue;
          if ((a - b + cc) === a) continue;
          cands.push(cc);
        }
        var c = cands.length ? cands[Math.floor(rnd() * cands.length) % cands.length] : 2;
        var n = noiseNum(L, rnd, [a, b, c]);
        return {
          text: "河边原来有 " + a + " 只小恐龙。先是飞走了 " + b + " 只，后来又飞来了 " + c + " 只。" +
            "河边的石头上还坐着 " + n + " 只小乌龟。",
          ask: "现在河边有几只小恐龙？",
          scene: "twice", askKind: "sum", use: [a, b], answer: a - b + c,
          whyScene: "题目里先少了一些、又多了一些，是变了两次 —— 要算两步。",
          whyAsk: "题目问「现在有几只」，就是最后一共有多少。",
          whyUse: "第一步先算「原来 " + a + " 只飞走 " + b + " 只」，所以先用 " + a + " 和 " + b + "。",
          twoStep: true
        };
      }
    }
  ];
  function typeById(id) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i];
    return TYPES[0];
  }

  /* ---------- 出一道题 ---------- */
  function makeQ(levelId, seed, typeId) {
    var L = levelOf(levelId);
    var rnd = rndOf(seed);
    var type = typeId ? typeById(typeId) : pickV(TYPES, rnd);
    var t = type.make(L, rnd);

    /* 第①关：四种动作，正确答案 + 三个别的（不能靠排除法，四种都真能当正解） */
    var sceneOpts = shuffle(SCENES.map(function (s) {
      return { id: s.id, label: s.label, truth: s.id === t.scene };
    }), rnd);

    /* 第②关：六个说法里挑四个 */
    var others = ASKS.filter(function (a) { return a.id !== t.askKind; });
    others = shuffle(others, rnd).slice(0, 3);
    var askOpts = shuffle(others.map(function (a) {
      return { id: a.id, label: a.label, truth: false };
    }).concat([{ id: t.askKind, label: askLabel(t.askKind), truth: true }]), rnd);

    /* 第③关：题目里所有的数字都摆出来，要用的只有两个 —— 干扰数字就在里面 */
    var numsInText = (String(t.text) + String(t.ask)).match(/\d+/g) || [];
    var seen = {}, chips = [];
    numsInText.forEach(function (d) {
      if (seen[d]) return;
      seen[d] = 1;
      chips.push({ v: Number(d), num: d, truth: t.use.indexOf(Number(d)) !== -1 });
    });
    chips = shuffle(chips, rnd);
    /* 兜底：万一干扰数字没进正文（理论上不会），补一块进去，保证第③关真有"用不上的数" */
    if (chips.length < 3) {
      var extra = noiseNum(L, rnd, t.use);
      var et = String(extra);
      var guard = 0;
      while (seen[et] && guard++ < 30) { extra += 1; et = String(extra); }
      t.text += "旁边还立着 " + et + " 块牌子。";
      chips.push({ v: extra, num: et, truth: false });
      t.whyUse = "「" + et + " 块牌子」和题目问的东西没有关系。";
    }

    return {
      level: L.id, seed: seed, t: type.id, tname: type.name, eg: type.eg,
      text: t.text, ask: t.ask,
      scene: t.scene, askKind: t.askKind,
      sceneOpts: sceneOpts, askOpts: askOpts, chips: chips,
      use: t.use.slice(), answer: t.answer, twoStep: !!t.twoStep,
      whyScene: t.whyScene, whyAsk: t.whyAsk, whyUse: t.whyUse
    };
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3;
  var WB_MAX = 8;
  var PER_ROUND = 6;

  function rec() {
    var s = S.state || (S.state = {});
    if (!s.wordproblem || typeof s.wordproblem !== "object") s.wordproblem = {};
    var r = s.wordproblem;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    if (!Array.isArray(r.wb)) r.wb = [];
    return r;
  }
  function save() { if (S.save) S.save(); }
  function okCount(tid) { return rec().ok[tid] || 0; }
  function masteredCount() {
    var r = rec(), n = 0;
    TYPES.forEach(function (t) { if ((r.ok[t.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(tid) {
    var r = rec();
    var before = r.ok[tid] || 0;
    if (before >= OK_NEED) return false;
    r.ok[tid] = before + 1;
    save();
    return r.ok[tid] >= OK_NEED;
  }
  function noteMiss(q) {
    var r = rec();
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed && w.t === q.t); });
    r.wb.unshift({ lv: q.level, seed: q.seed, t: q.t });
    if (r.wb.length > WB_MAX) r.wb.length = WB_MAX;
    save();
  }
  function clearMiss(q) {
    var r = rec();
    var before = r.wb.length;
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed && w.t === q.t); });
    save();
    return r.wb.length < before;
  }

  /* ---------- 一局 ---------- */
  var live = null;

  function buildRound(levelId) {
    var L = levelOf(levelId), r = rec(), qs = [];
    r.wb.filter(function (w) { return w.lv === L.id; }).slice(0, 2).forEach(function (w) {
      var q = makeQ(L.id, w.seed, w.t);
      q.review = true;
      qs.push(q);
    });
    var used = {};
    qs.forEach(function (q) { used[q.t] = 1; });
    /* 第一题固定"合起来"：热身，别一上来就是两步题或反着比 */
    var order = shuffle(TYPES.map(function (t) { return t.id; }), Math.random)
      .filter(function (id) { return id !== "join"; });
    order.unshift("join");
    for (var i = 0; qs.length < PER_ROUND && i < 80; i++) {
      var tid = order[i % order.length];
      if (used[tid]) continue;
      used[tid] = 1;
      qs.push(makeQ(L.id, newSeed(), tid));
    }
    while (qs.length < PER_ROUND) qs.push(makeQ(L.id, newSeed()));
    return qs;
  }

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, qs: (qs && qs.length ? qs : buildRound(L.id)),
      i: 0, q: null, step: 1, right: 0, wrong: 0, firstTry: true,
      paint: {}, feed: null, phase: "ask", tapped: []
    };
    live.q = live.qs[0];
    renderQ();
  }

  function resetQ() {
    live.step = 1;
    live.firstTry = true;
    live.paint = {};
    live.feed = null;
    live.phase = "ask";
    live.tapped = [];
  }

  /* ---------- 界面 ---------- */
  function render() {
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      return '<button class="pk-level" data-wp="' + L.id + '">' +
        "<i>" + L.icon + "</i>" +
        "<div><b>" + esc(L.name) + "</b><span>读题三关 · 每一步都不用算数</span></div>" +
        "<u>" + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🔎 读题三关</h2>" +
          '<div class="sub">先弄清题目在说什么，再动手算</div>' +
          '<div class="sub" style="font-size:12px">① 讲什么事 → ② 问什么 → ③ 用哪两个数<br>' +
            "三步都<b>不算数</b> —— 算得好不代表读懂了</div>" +
          '<div class="sub" style="font-size:12px">读懂了 <b style="color:var(--gold)">' + r.right + "</b> 题 · 会了 " +
            masteredCount() + "/" + TYPES.length + " 类" +
            (r.wb.length ? " · 错题本 " + r.wb.length + " 道" : "") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="card"><div class="sub" style="font-size:12px;margin-bottom:6px">题型清单 · 第一次就读对 3 次才打勾</div>' +
          kindChips() + "</div>" +
        '<div class="sub" style="font-size:12px;text-align:center">点错了不要紧 —— 每一句都会告诉你文章里是怎么写的</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-wp"), 10));
      });
    });
  }

  function kindChips() {
    return '<div class="st-kinds">' + TYPES.map(function (t) {
      var n = Math.min(OK_NEED, okCount(t.id));
      var cls = n >= OK_NEED ? "st-kind is-done" : (n > 0 ? "st-kind is-part" : "st-kind");
      return '<span class="' + cls + '">' + esc(t.name) + (n >= OK_NEED ? " ✓" : " " + n + "/" + OK_NEED) + "</span>";
    }).join("") + "</div>";
  }

  var STEP_TITLES = ["这题在讲什么事？", "这题问的是什么？", "要用哪两个数？"];

  function renderQ() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var step = live.step;

    var head = '<div class="card pk-head">' +
      '<div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " + live.qs.length + " 题 · " + esc(L.name) +
        (q.review ? " · 📚 上次没读对" : "") + "</div>" +
      '<div class="wp-steps">' +
        [1, 2, 3].map(function (n) {
          return '<span class="wp-step' + (n === step ? " is-now" : (n < step ? " is-done" : "")) + '">' + n + "</span>";
        }).join("") +
      "</div>" +
      '<div class="pk-ask" style="font-size:16px">' + esc(STEP_TITLES[step - 1]) + "</div>" +
    "</div>";

    /* 第①关先不给问句：不然孩子直接看最后一句就猜出来了 */
    /* 这里故意不显示题型名："两步运算"就等于把第①关的答案念出来了。
     * 题型名只在三关都过之后才出现。 */
    var textCard = '<div class="card wp-story">' +
      '<div class="wp-type">' + (q.review ? "📚 上次没读对 · 再来一次" : "读一读这道题") + "</div>" +
      '<div class="wp-text">' + esc(q.text) + "</div>" +
      (step >= 2 ? '<div class="wp-ask">' + esc(q.ask) + "</div>" : '<div class="wp-hidden">（题目最后问的是哪一句？先看它讲了什么事）</div>') +
    "</div>";

    var body = "";
    if (step === 1) {
      var chosen1 = live.paint.s1 !== undefined;
      body = '<div class="card"><div class="wp-opts">' +
        q.sceneOpts.map(function (o, i) {
          var cls = "wp-opt";
          if (chosen1) {
            if (i === live.paint.s1) cls += o.truth ? " is-right" : " is-wrong";
            else if (o.truth) cls += " is-right";
          }
          return '<button class="' + cls + '" data-o1="' + i + '">' + esc(o.label) + "</button>";
        }).join("") +
      "</div>" + feedHTML() + nextHTML() + "</div>";
    } else if (step === 2) {
      var chosen2 = live.paint.s2 !== undefined;
      body = '<div class="card"><div class="wp-opts wp-opts-2">' +
        q.askOpts.map(function (o, i) {
          var cls = "wp-opt";
          if (chosen2) {
            if (i === live.paint.s2) cls += o.truth ? " is-right" : " is-wrong";
            else if (o.truth) cls += " is-right";
          }
          return '<button class="' + cls + '" data-o2="' + i + '">' + esc(o.label) + "</button>";
        }).join("") +
      "</div>" + feedHTML() + nextHTML() + "</div>";
    } else {
      body = '<div class="card">' +
        '<div class="sub" style="font-size:12px;text-align:left">' +
          (q.twoStep ? "两步题：先用哪两个数？（第一步）" : "点出这道题要用到的两个数") + "</div>" +
        '<div class="wp-chips">' + q.chips.map(function (c, i) {
          var on = live.tapped.indexOf(c.num) !== -1;
          var cls = "wp-chip" + (on ? " is-on" : "");
          if (live.paint.chipDone) {
            if (c.truth) cls += " is-right";
            else if (on) cls += " is-wrong";
          }
          return '<button class="' + cls + '" data-chip="' + i + '">' + esc(c.num) + "</button>";
        }).join("") + "</div>" +
        feedHTML() + nextHTML() + "</div>";
    }

    view.innerHTML = '<div class="view">' + head + textCard + body +
      '<div class="sub" style="font-size:12px;text-align:center">这一关不让你算数 —— 只把题目读明白</div></div>';

    Array.prototype.forEach.call(view.querySelectorAll("[data-o1]"), function (el) {
      el.addEventListener("click", function () { pick(+el.getAttribute("data-o1")); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-o2]"), function (el) {
      el.addEventListener("click", function () { pick(+el.getAttribute("data-o2")); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-chip]"), function (el) {
      el.addEventListener("click", function () { tapChip(+el.getAttribute("data-chip")); });
    });
    var nx = view.querySelector("#wpNext");
    if (nx) nx.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      advance();
    });
  }

  function feedHTML() {
    if (!live.feed) return "";
    return '<div class="wp-feed' + (live.phase === "ok" ? " is-good" : "") + '">' +
      "<b>" + (live.phase === "ok" ? "✓ " : "") + esc(live.feed.title) + "</b>" +
      "<span>" + esc(live.feed.why) + "</span></div>";
  }
  function nextHTML() {
    if (live.phase !== "ok") return "";
    var last = (live.step >= 3 && live.i + 1 >= live.qs.length);
    var label = live.step < 3 ? "下一关 ▶" : (last ? "看看结果 ▶" : "下一题 ▶");
    return '<button class="btn green block" id="wpNext" style="margin-top:10px">' + label + "</button>";
  }

  /* ---------- 第①关 / 第②关：点一个 ---------- */
  function pick(i) {
    var q = live.q;
    if (!q || live.phase !== "ask") return;
    var step = live.step;
    if (step !== 1 && step !== 2) return;
    var list = step === 1 ? q.sceneOpts : q.askOpts;
    var o = list[i];
    if (!o) return;
    /* 注意：这里不能因为"刚点错过"就把点击挡掉 —— 孩子看完道理要能马上换一个再点。
     * 真正的"不再接受"只看 phase（答对之后 phase 变 ok）。 */

    if (o.truth) {
      live.phase = "ok";
      live.feed = { title: step === 1 ? "对，这题是" + sceneLabel(q.scene) : "对，问的是「" + askLabel(q.askKind) + "」",
        why: step === 1 ? q.whyScene : q.whyAsk };
      if (step === 1) live.paint.s1 = i; else live.paint.s2 = i;
      if (window.SFX) SFX.correct();
      renderQ();
      return;
    }
    /* 点错：把它标出来，再把道理讲清 —— 不训话、不扣东西，过一会儿把标记收走让他重新选 */
    if (step === 1) live.paint.s1 = i; else live.paint.s2 = i;
    live.feed = { title: "这句说得不对", why: step === 1 ? q.whyScene : q.whyAsk };
    live.firstTry = false;
    var r = rec();
    r.wrong += 1; live.wrong += 1;
    if (S.recordAnswer) S.recordAnswer("math", false);
    noteMiss(q);
    save();
    if (window.SFX) SFX.wrong();
    renderQ();
    var which = step;
    setTimeout(function () {
      if (!live || live.phase !== "ask") return;
      if (which === 1) live.paint.s1 = undefined; else live.paint.s2 = undefined;
      live.feed = null;
      renderQ();
    }, 1600);
  }

  /* ---------- 第③关：点数字芯片 ---------- */
  function tapChip(i) {
    var q = live.q;
    if (!q || live.phase !== "ask" || live.step !== 3) return;
    var c = q.chips[i];
    if (!c) return;
    if (live.paint.chipDone) return;
    var at = live.tapped.indexOf(c.num);
    if (at === -1) live.tapped.push(c.num); else live.tapped.splice(at, 1);
    renderQ();
    if (live.tapped.length === 2) judgeChips();
  }

  function judgeChips() {
    var q = live.q;
    var picked = live.tapped.slice().sort().join(",");
    var want = q.use.map(String).sort().join(",");
    var r = rec();
    if (picked === want) {
      live.phase = "ok";
      live.paint.chipDone = true;
      live.feed = { title: "对，用 " + q.use.join(" 和 ") + " 这两个数 · 这题是【" + q.tname + "】", why: q.whyUse };
      if (S.addXP) S.addXP(1);
      save();
      if (window.SFX) SFX.correct();
      renderQ();
      return;
    }
    live.firstTry = false;
    r.wrong += 1; live.wrong += 1;
    if (S.recordAnswer) S.recordAnswer("math", false);
    noteMiss(q);
    save();
    live.feed = { title: "这两个数不对", why: q.whyUse };
    if (window.SFX) SFX.wrong();
    renderQ();
    setTimeout(function () {
      if (!live || live.phase !== "ask") return;
      live.tapped = [];
      renderQ();
    }, 1500);
  }

  /* ---------- 过关：下一关 / 下一题 ---------- */
  function advance() {
    if (!live || live.phase !== "ok") return;
    if (live.step < 3) {
      live.step += 1;
      live.phase = "ask";
      live.feed = null;
      renderQ();
      return;
    }
    /* 三关都过了 → 这一题算读懂 */
    var q = live.q;
    var r = rec();
    r.right += 1; live.right += 1;
    if (S.recordAnswer) S.recordAnswer("math", true, true);
    if (live.firstTry) {
      var just = noteOk(q.t);
      if (just && App && App.toast) App.toast("✨ 「" + typeById(q.t).name + "」会了！");
      clearMiss(q);
    }
    save();
    if (live.i + 1 >= live.qs.length) { finishRound(); return; }
    live.i += 1;
    live.q = live.qs[live.i];
    resetQ();
    renderQ();
  }

  /* 过关发奖走 grantStars（答题答对已逐题记进今日答对/学科统计，不再重复计） */
  function award(n) {
    var got = S.grantStars(n, "word-problem-reading");
    if (S.addXP) S.addXP(n * 2);
    save();
    return got;
  }

  function finishRound() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var got = award(first ? 3 : 1);
    save();
    var view = $("view");
    if (!view) return;
    view.innerHTML = '<div class="view"><div class="card pk-win">' +
      '<div class="pk-win-t">🏁 这一轮读完了</div>' +
      '<div class="pk-win-s">读懂 ' + live.right + " / " + live.qs.length + " 题<br>" +
        "会了 " + masteredCount() + " / " + TYPES.length + " 类" +
        (r.wb.length ? "<br>错题本还有 " + r.wb.length + " 道，下一轮先复习" : "<br>错题本清空了 🎉") + "</div>" +
      '<div class="pk-award">+' + got + " ⭐</div>" +
      '<button class="btn green block" id="wpAgain">再来一轮 ▶</button>' +
        (window.Express ? window.Express.linkHTML("wordproblem") : "") +
      '<button class="btn blue block" id="wpGoCalc" style="margin-top:8px">现在去算这一档 ▶</button>' +
      '<button class="btn ghost block" id="wpHome" style="margin-top:8px">换一档</button>' +
    "</div></div>";
    var a = view.querySelector("#wpAgain");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var g = view.querySelector("#wpGoCalc");
    if (g) g.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.StoryMath) window.StoryMath.start(live.level);
      else render();
    });
    var h = view.querySelector("#wpHome");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast("读懂了 +" + got + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _types: TYPES, _typeById: typeById, _scenes: SCENES, _asks: ASKS,
    _okNeed: OK_NEED, _perRound: PER_ROUND, _make: makeQ,
    _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _live: function () { return live; }, _pick: pick, _tapChip: tapChip,
    _advance: advance, _buildRound: buildRound, _finishRound: finishRound, _award: award,
    _sceneLabel: sceneLabel, _askLabel: askLabel
  };
  if (typeof window !== "undefined") window.WordProblem = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
