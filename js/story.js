/* ===== 故事算术：先把话听成算式，再算出来（v82）=====
 * 教的是小学数学真正的那个坎：应用题。
 * 孩子算得对却做错应用题，几乎都不是不会加，是不会把"又来了 / 飞走了 / 比它多"翻译成 + 和 −。
 * 所以每道题分两步：
 *   第一步 选算式（3 + 4 还是 4 − 3？）
 *   第二步 才算答案
 *
 * v82 扩充题库：按教材的题型变式拆成 11 类（合并、还剩、求另一部分、求加数、比多、比少、求相差、
 * 排队第几、逆向比多、逆向比少、两步运算），每轮题型尽量不重复。
 * 判"会不会"只认「第一次就答对」：同一类累计 3 次才算会了 —— 四选一蒙对一次的概率是 1/4，
 * 连蒙 3 次是 1/64，蒙不出"会了"。
 * 答错的题进错题本（存种子），下一轮开头先把那几道题原样再问一次。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }
  var MINUS = "\u2212";                       // 真减号，不用 ASCII 的 -

  /* ---------- 可复现的随机 ----------
   * 一道题由一个种子完全决定：错题本里存种子，下一轮能把"那道题"原样重出，
   * 而不是换一批数字的"同类题"（同类题蒙对了也不知道是蒙对的）。
   */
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

  var LEVELS = [
    { id: 1, name: "20 以内", count: 8, hi: 20 },
    { id: 2, name: "100 以内", count: 7, hi: 100 }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 算式小工具 ---------- */
  function evalTerms(nums, ops) {
    var v = nums[0];
    for (var i = 0; i < ops.length; i++) v = ops[i] === "+" ? v + nums[i + 1] : v - nums[i + 1];
    return v;
  }
  function eqStr(nums, ops) {
    var s = String(nums[0]);
    for (var i = 0; i < ops.length; i++) s += " " + ops[i] + " " + nums[i + 1];
    return s;
  }
  function shuffle(a, rnd) {
    var x = a.slice(), r = rnd || Math.random;
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  /* ---------- 数量范围 ---------- */
  /* 故事里的数量不能出现"99 只三角龙"这种不可信的数字：
   * 100 以内这一档，数字本身最多到 60（恐龙、蛋、叶子都数得过来），算式结果仍然在 100 以内 */
  function capNum(L) { return Math.min(L.hi, 60); }
  function pairAdd(L, rnd) {        // a + b <= hi
    var c = capNum(L);
    var a = ri(rnd, 3, Math.max(3, Math.round(c * 0.55)));
    var bMax = Math.max(1, Math.min(L.hi - a, Math.round(c * 0.45)));
    return [a, ri(rnd, 1, bMax)];
  }
  function pairSub(L, rnd) {        // a - b >= 0，a <= hi
    var c = capNum(L);
    var a = ri(rnd, 6, Math.max(6, Math.min(c, L.hi)));
    var bMax = Math.max(1, Math.min(a - 1, Math.round(c * 0.45)));
    return [a, ri(rnd, 1, bMax)];
  }
  function pickV(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /* ---------- 题型（对照教材的常见变式） ----------
   * nums / ops 是"正确算式"，text 是故事，ask 是问句。
   * wrongEq 是这个题型最典型的错法（拿它当干扰项，孩子才会真的想一想）。
   * numExtra 是第二步答案的典型错法（比如两步题只做了第一步）。
   */
  var TYPES = [
    /* 1. 合并求总数 */
    {
      id: "join", name: "合起来", eg: "3 + 4", dir: "+",
      nudge: "再读一遍：「又跑来了 / 又飞来了」是不是比原来多了？",
      gen: function (L, rnd) {
        var p = pairAdd(L, rnd), a = p[0], b = p[1];
        var v = pickV([
          { text: "河边有 " + a + " 只小恐龙在喝水，又跑来了 " + b + " 只。", ask: "现在河边一共有几只？", unit: "只", emoji: "🦕" },
          { text: "树枝上停着 " + a + " 只翼龙，又飞来了 " + b + " 只。", ask: "树枝上一共有几只？", unit: "只", emoji: "🦅" },
          { text: "窝里有 " + a + " 颗蛋，妈妈又下了 " + b + " 颗。", ask: "窝里一共有几颗蛋？", unit: "颗", emoji: "🥚" }
        ], rnd);
        return {
          nums: [a, b], ops: ["+"], unit: v.unit, emoji: v.emoji, text: v.text, ask: v.ask,
          why: "「又来了」是比原来多了 → 用加法。",
          wrongEq: [[[a, b], [MINUS]], [[a + 1, b], ["+"]], [[a, b + 1], ["+"]]]
        };
      }
    },
    /* 2. 求还剩多少 */
    {
      id: "take", name: "还剩多少", eg: "12 − 5", dir: "−",
      nudge: "再读一遍：「飞走了 / 抓走了 / 吃掉了」是不是比原来少了？",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), a = p[0], b = p[1];
        var v = pickV([
          { text: "树枝上停着 " + a + " 只翼龙，飞走了 " + b + " 只。", ask: "树枝上还剩几只？", unit: "只", emoji: "🦅" },
          { text: "池塘里有 " + a + " 条鱼，霸王龙抓走了 " + b + " 条。", ask: "池塘里还剩几条？", unit: "条", emoji: "🐟" },
          { text: "妈妈带回来 " + a + " 片叶子，小恐龙吃掉了 " + b + " 片。", ask: "还剩几片叶子？", unit: "片", emoji: "🌿" },
          { text: "队伍里有 " + a + " 只小恐龙，走了 " + b + " 只。", ask: "队伍里还剩几只？", unit: "只", emoji: "🦕" }
        ], rnd);
        return {
          nums: [a, b], ops: [MINUS], unit: v.unit, emoji: v.emoji, text: v.text, ask: v.ask,
          why: "「飞走了」是比原来少了 → 用减法。",
          wrongEq: [[[a, b], ["+"]], [[a, b + 1], [MINUS]], [[a, Math.max(1, b - 1)], [MINUS]]]
        };
      }
    },
    /* 3. 已知整体和一部分，求另一部分 */
    {
      id: "part", name: "求另一部分", eg: "15 − 6", dir: "−",
      nudge: "再读一遍：总数知道了，问的是「其中剩下的一部分」—— 整体减去知道的那部分。",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), a = p[0], b = p[1];
        var v = pickV([
          { text: "一共有 " + a + " 只小恐龙，其中 " + b + " 只在睡觉，剩下的在吃草。", ask: "吃草的有几只？", unit: "只", emoji: "🦕" },
          { text: "篮子里有 " + a + " 颗蛋，已经孵出来 " + b + " 只小恐龙。", ask: "还有几颗蛋没孵出来？", unit: "颗", emoji: "🥚" },
          { text: "一共有 " + a + " 只小恐龙，戴帽子的有 " + b + " 只，其余没戴。", ask: "没戴帽子的有几只？", unit: "只", emoji: "🧢" }
        ], rnd);
        return {
          nums: [a, b], ops: [MINUS], unit: v.unit, emoji: v.emoji, text: v.text, ask: v.ask,
          why: "一共的减去已经知道的一部分，就是另一部分。",
          wrongEq: [[[a, b], ["+"]], [[a, b + 1], [MINUS]], [[b, a], [MINUS]]]
        };
      }
    },
    /* 4. 求加数 / 求原来有多少（逆向：拿总数去减） */
    {
      id: "addend", name: "求加数", eg: "14 − 6", dir: "−",
      nudge: "再读一遍：问的是「又下了几颗 / 原来有几只」，要用现在的总数减去已经知道的那部分。",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), total = p[0], known = p[1];
        var v = pickV([
          { text: "窝里原来有 " + known + " 颗蛋，妈妈又下了几颗，现在一共有 " + total + " 颗。", ask: "妈妈又下了几颗？", unit: "颗", emoji: "🥚" },
          { text: "队伍里原来有一些小恐龙，又来了 " + known + " 只，现在一共有 " + total + " 只。", ask: "原来有几只？", unit: "只", emoji: "🦕" },
          { text: "树上有 " + known + " 只翼龙，又飞来几只，现在一共有 " + total + " 只。", ask: "又飞来了几只？", unit: "只", emoji: "🦅" }
        ], rnd);
        return {
          nums: [total, known], ops: [MINUS], unit: v.unit, emoji: v.emoji, text: v.text, ask: v.ask,
          why: "总数减去原来就有的，就是新来的那些。",
          wrongEq: [[[known, total], ["+"]], [[total, known], ["+"]], [[total, known + 1], [MINUS]]],
          numExtra: [total + known]
        };
      }
    },
    /* 5. 比一个数多几的数 */
    {
      id: "more", name: "比…多", eg: "8 + 5", dir: "+",
      nudge: "再读一遍：「比三角龙多 5 只」—— 剑龙更多，要用加法。",
      gen: function (L, rnd) {
        var p = pairAdd(L, rnd), a = p[0], b = p[1];
        return {
          nums: [a, b], ops: ["+"], unit: "只", emoji: "🦕",
          text: "草坡上有 " + a + " 只三角龙。剑龙比三角龙多 " + b + " 只。",
          ask: "剑龙有几只？",
          why: "剑龙「比三角龙多」，所以要再加上 " + b + " 只。",
          wrongEq: [[[a, b], [MINUS]], [[a, b + 1], ["+"]], [[Math.max(1, a - 1), b], ["+"]]]
        };
      }
    },
    /* 6. 比一个数少几的数 */
    {
      id: "less", name: "比…少", eg: "15 − 6", dir: "−",
      nudge: "再读一遍：「比三角龙少 6 只」—— 剑龙更少，要用减法。",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), a = p[0], b = p[1];
        return {
          nums: [a, b], ops: [MINUS], unit: "只", emoji: "🦕",
          text: "草坡上有 " + a + " 只三角龙。剑龙比三角龙少 " + b + " 只。",
          ask: "剑龙有几只？",
          why: "剑龙「比三角龙少」，所以要从 " + a + " 里去掉 " + b + " 只。",
          wrongEq: [[[a, b], ["+"]], [[a, b + 1], [MINUS]], [[a, Math.max(1, b - 1)], [MINUS]]]
        };
      }
    },
    /* 7. 求相差多少 */
    {
      id: "diff", name: "相差多少", eg: "14 − 9", dir: "−",
      nudge: "再读一遍：问的是「多几只」，比一比两群差多少 —— 用减法。",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), a = p[0], b = p[1];
        return {
          nums: [a, b], ops: [MINUS], unit: "只", emoji: "🦖",
          text: "甲群有 " + a + " 只小恐龙，乙群有 " + b + " 只。",
          ask: "甲群比乙群多几只？",
          why: "比多少就是求相差：大的减去小的。",
          wrongEq: [[[a, b], ["+"]], [[b, a], [MINUS]], [[a, b + 1], [MINUS]]]
        };
      }
    },
    /* 8. 排队第几（序数当基数用 —— 一年级最经典的坑） */
    {
      id: "ordinal", name: "排队第几", eg: "5 + 4", dir: "+",
      nudge: "再读一遍：它自己也要数进去 —— 前面到它一共有 5 只，后面还有 4 只。",
      gen: function (L, rnd) {
        var p = pairAdd(L, rnd), at = p[0], after = p[1];
        return {
          nums: [at, after], ops: ["+"], unit: "只", emoji: "🐾",
          text: "小恐龙排队去喝水。从前面数，小蓝排第 " + at + " 个；它后面还有 " + after + " 只。",
          ask: "这一队一共有几只？",
          why: "排第 " + at + " 个，说明前面连它自己一共 " + at + " 只，再加上后面的 " + after + " 只。",
          wrongEq: [[[at, after], [MINUS]], [[at, Math.max(1, after - 1)], ["+"]], [[at + 1, after], ["+"]]],
          numExtra: [at + after - 1]
        };
      }
    },
    /* 9. 逆向：知道"比…多"的那个数，求原来的（二上难点） */
    {
      id: "moreRev", name: "反着比（多）", eg: "13 − 5", dir: "−",
      nudge: "再读一遍：剑龙是多出来的那一方，问的是三角龙 —— 要去掉多的 5 只。",
      gen: function (L, rnd) {
        var p = pairSub(L, rnd), jian = p[0], d = p[1];   // 剑龙 jian，比三角龙多 d
        return {
          nums: [jian, d], ops: [MINUS], unit: "只", emoji: "🦕",
          text: "剑龙比三角龙多 " + d + " 只。剑龙有 " + jian + " 只。",
          ask: "三角龙有几只？",
          why: "剑龙比三角龙多 " + d + " 只，那三角龙就比剑龙少 " + d + " 只。",
          wrongEq: [[[jian, d], ["+"]], [[jian, d + 1], [MINUS]], [[Math.max(1, jian - 1), d], [MINUS]]],
          numExtra: [jian + d]
        };
      }
    },
    /* 10. 逆向：知道"比…少"的那个数，求原来的 */
    {
      id: "lessRev", name: "反着比（少）", eg: "9 + 6", dir: "+",
      nudge: "再读一遍：剑龙是少的那一方，问的是三角龙 —— 要把少的 6 只补回去。",
      gen: function (L, rnd) {
        var p = pairAdd(L, rnd), jian = p[0], d = p[1];   // 剑龙 jian，比三角龙少 d
        return {
          nums: [jian, d], ops: ["+"], unit: "只", emoji: "🦕",
          text: "剑龙比三角龙少 " + d + " 只。剑龙有 " + jian + " 只。",
          ask: "三角龙有几只？",
          why: "剑龙比三角龙少 " + d + " 只，那三角龙就要比剑龙多 " + d + " 只。",
          wrongEq: [[[jian, d], [MINUS]], [[jian, d + 1], ["+"]], [[Math.max(1, jian - 1), d], ["+"]]],
          numExtra: [Math.max(0, jian - d)]
        };
      }
    },
    /* 11. 两步运算（先…又…） */
    {
      id: "twoStep", name: "两步运算", eg: "15 − 4 + 6", dir: "±",
      nudge: "再读一遍：先飞走了，又飞来了 —— 一步一步算，别只做了一步。",
      gen: function (L, rnd) {
        var c0 = capNum(L);
        var a = ri(rnd, Math.max(8, Math.round(L.hi * 0.4)), Math.min(c0, L.hi));
        var b = ri(rnd, 1, Math.max(1, Math.min(Math.round(a * 0.5), Math.round(L.hi * 0.4))));
        var room = L.hi - (a - b);
        var c = ri(rnd, 1, Math.max(1, Math.min(room > 0 ? room : 1, Math.round(L.hi * 0.4))));
        var mode = rnd() < 0.6 ? "back-forth" : "two-take";
        var nums, ops, text, ask, why;
        if (mode === "back-forth") {
          nums = [a, b, c]; ops = [MINUS, "+"];
          text = "树枝上停着 " + a + " 只翼龙，先飞走了 " + b + " 只，又飞来了 " + c + " 只。";
          ask = "现在树枝上有几只？";
          why = "先减掉飞走的，再加上飞来的。";
        } else {
          var c2 = Math.max(1, Math.min(c, a - b > 1 ? a - b - 1 : 1));
          nums = [a, b, c2]; ops = [MINUS, MINUS];
          text = "妈妈带回来 " + a + " 片叶子，小恐龙先吃了 " + b + " 片，又吃了 " + c2 + " 片。";
          ask = "还剩几片叶子？";
          why = "两次吃掉的都要减掉。";
        }
        var ans = evalTerms(nums, ops);
        return {
          nums: nums, ops: ops, unit: ops[1] === "+" ? "只" : "片", emoji: "🦅",
          text: text, ask: ask, why: why,
          wrongEq: [
            [[nums[0], nums[1]], [ops[0]]],                                  // 只做了第一步
            [[evalTerms([nums[0], nums[1]], [ops[0]]), nums[2]], [ops[1]]],  // 忘了第一步的数
            [[nums[0], nums[1], nums[2]], ["+", "+"]]
          ],
          numExtra: [evalTerms([nums[0], nums[1]], [ops[0]]), nums[0] + nums[2]]
        };
      }
    }
  ];
  function typeById(id) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i];
    return null;
  }

  /* ---------- 第一步：四个算式，只有一个和故事对得上 ----------
   * 硬规则：干扰项算出来的值绝不能等于正确答案（值一样就是"孩子没错"）；
   * 标签不能重复；永远给满四个。
   */
  function eqOpts(spec, ans, rnd) {
    var correct = eqStr(spec.nums, spec.ops);
    var seenLabel = {}, picked = [];
    seenLabel[correct] = 1;
    function tryAdd(nums, ops) {
      if (picked.length >= 3) return;
      var label = eqStr(nums, ops);
      if (seenLabel[label]) return;
      if (evalTerms(nums, ops) === ans) return;
      seenLabel[label] = 1;
      picked.push({ v: label, right: false });
    }
    (spec.wrongEq || []).forEach(function (c) { tryAdd(c[0].slice(), c[1].slice()); });
    var dl = [1, -1, 2, -2, 10, -10, 3];
    for (var i = 0; i < spec.nums.length && picked.length < 3; i++) {
      for (var d = 0; d < dl.length && picked.length < 3; d++) {
        var nn = spec.nums.slice();
        nn[i] += dl[d];
        if (nn[i] < 1) continue;
        tryAdd(nn, spec.ops);
      }
    }
    if (picked.length < 3) {
      var flip = spec.ops.map(function (o) { return o === "+" ? MINUS : "+"; });
      tryAdd(spec.nums.slice(), flip);
    }
    var out = [{ v: correct, right: true }].concat(picked.slice(0, 3));
    return shuffle(out, rnd);
  }

  /* ---------- 第二步：答案四选一 ----------
   * 干扰项优先用这个题型"典型错法"算出来的数（两步题只做一步、排队题忘了数自己…），
   * 比随机 ±10 更能让孩子停下来想。
   */
  function numOpts(spec, ans, rnd) {
    var out = [{ v: ans, right: true }];
    var seen = {}; seen[ans] = 1;
    var cand = [];
    (spec.numExtra || []).forEach(function (v) { if (typeof v === "number") cand.push(v); });
    cand = cand.concat([ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10, ans + 20]);
    for (var i = 0; i < cand.length && out.length < 4; i++) {
      var v = Math.round(cand[i]);
      if (v < 0 || seen[v]) continue;
      seen[v] = 1;
      out.push({ v: v, right: false });
    }
    var n = 1;
    while (out.length < 4) {                       // 兜底，永不出现"只有三个选项"
      var v2 = ans + n * 3 + 1;
      if (!seen[v2]) { seen[v2] = 1; out.push({ v: v2, right: false }); }
      n += 1;
    }
    return shuffle(out, rnd);
  }

  /* ---------- 出题 ---------- */
  function makeQ(level, seed, typeId) {
    var L = levelOf(level);
    var rnd = rndOf(seed);
    var t = typeById(typeId) || TYPES[Math.floor(rnd() * TYPES.length) % TYPES.length];
    var spec = null, guard = 0;
    while (!spec && guard < 60) {
      guard += 1;
      var g = t.gen(L, rnd);
      var okNums = g.nums.every(function (n) { return n >= 1 && n <= L.hi; });
      if (!okNums) continue;
      var a0 = evalTerms(g.nums, g.ops);
      if (a0 < 0 || a0 > L.hi) continue;
      spec = g;
    }
    if (!spec) {                                   // 理论上到不了这里；保底也别出空题
      var x = Math.min(L.hi, 9), y = Math.min(L.hi - x, 3);
      spec = {
        nums: [x, Math.max(1, y)], ops: ["+"], unit: "只", emoji: "🦕",
        text: "河边有 " + x + " 只小恐龙，又跑来了 " + Math.max(1, y) + " 只。",
        ask: "现在一共有几只？", why: "「又来了」用加法。", wrongEq: []
      };
    }
    var ans = evalTerms(spec.nums, spec.ops);
    return {
      t: t.id, tname: t.name, dir: t.dir, nudge: t.nudge,
      level: L.id, seed: seed, hi: L.hi,
      nums: spec.nums.slice(), ops: spec.ops.slice(), ans: ans,
      unit: spec.unit, emoji: spec.emoji, text: spec.text, ask: spec.ask, why: spec.why,
      eqRight: eqStr(spec.nums, spec.ops),
      eqOpts: eqOpts(spec, ans, rnd),
      numOpts: numOpts(spec, ans, rnd),
      review: false
    };
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3;          // 同一类「第一次就答对」3 次才打勾
  var WB_MAX = 8;           // 错题本最多 8 条

  function rec() {
    var s = S.state || (S.state = {});
    if (!s.story || typeof s.story !== "object") s.story = {};
    var r = s.story;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (typeof r.eqMiss !== "number") r.eqMiss = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    if (!Array.isArray(r.wb)) r.wb = [];
    return r;
  }
  function save() { if (S.save) S.save(); }

  function okCount(typeId) { return rec().ok[typeId] || 0; }
  function masteredCount() {
    var r = rec(), n = 0;
    TYPES.forEach(function (t) { if ((r.ok[t.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(typeId) {
    var r = rec();
    var before = r.ok[typeId] || 0;
    if (before >= OK_NEED) return false;           // 已经会了，不再重复计数
    r.ok[typeId] = before + 1;
    save();
    return r.ok[typeId] >= OK_NEED;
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

  /* 这一轮的题：开头先复习错题本里同档的（最多 2 道），剩下的新题题型不重复 */
  function buildRound(levelId) {
    var L = levelOf(levelId), r = rec(), qs = [];
    var rev = r.wb.filter(function (w) { return w.lv === L.id; }).slice(0, 2);
    rev.forEach(function (w) {
      var q = makeQ(L.id, w.seed, w.t);
      q.review = true;
      qs.push(q);
    });
    var order = shuffle(TYPES.map(function (t) { return t.id; }), Math.random);
    // 第一题固定"合起来"：热身，别一上来就是逆向比多少
    order = order.filter(function (id) { return id !== "join"; });
    order.unshift("join");
    for (var i = qs.length; i < L.count; i++) {
      var tid = order[(i - rev.length) % order.length];
      qs.push(makeQ(L.id, newSeed(), tid));
    }
    return qs;
  }

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, qs: qs && qs.length ? qs : buildRound(L.id),
      i: 0, right: 0, step: "eq", q: null, pickedOk: null, eqFirstOk: true, attempted: false
    };
    live.q = live.qs[0];
    live.step = "eq";
    renderQ();
  }

  /* ---------- 界面 ---------- */
  function kindChips() {
    return '<div class="st-kinds">' + TYPES.map(function (t) {
      var n = Math.min(OK_NEED, okCount(t.id));
      var cls = n >= OK_NEED ? "st-kind is-done" : (n > 0 ? "st-kind is-part" : "st-kind");
      return '<span class="' + cls + '">' + esc(t.name) + (n >= OK_NEED ? " ✓" : " " + n + "/" + OK_NEED) + "</span>";
    }).join("") + "</div>";
  }

  /* 「读题三关」：同一个玩法里的另一个入口，不是新玩法。
   * 孩子会算却不懂题意时，让他"再算一遍"练的还是运算；这一关每一步都不算数。 */
  function wpCard() {
    if (!window.WordProblem) return "";
    var wp = (S.state && S.state.wordproblem) || {};
    var done = wp.done || {};
    var rows = LEVELS.map(function (L) {
      var n = done[L.id] || 0;
      return '<button class="pk-level" data-wp="' + L.id + '">' +
        "<i>" + (L.id === 1 ? "🌱" : "🌳") + "</i>" +
        '<div><b>' + esc(L.name) + " · 先读懂</b><span>讲什么事 · 问什么 · 用哪两个数（都不算数）</span></div>" +
        "<u>" + (n ? "✅ 练过 " + n + " 轮" : "没练过") + "</u></button>";
    }).join("");
    return '<div class="card"><div class="section-title" style="margin-top:0;text-align:left">' + ic("search", "🔎") + ' 先读懂（读题三关）</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">会算不等于读懂了。这里三步都不用算数：<b>① 这题在讲什么事</b>（变多 / 变少 / 比多少 / 变两次）→ ' +
      '<b>② 题目问的是什么</b> → <b>③ 要用哪两个数</b>（题里故意多放一个用不上的数）。</div>' +
      '<div class="wp-levels">' + rows + "</div></div>";
  }

  function render() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + ic(L.id === 1 ? "seedling" : "story", L.id === 1 ? "🌱" : "🌳") + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>" + TYPES.length + " 类题型，各不相同</span></div>" +
        "<u>" + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>" + ic("book", "📖") + " 故事算术</h2>" +
          '<div class="sub">把一句话听成一个算式</div>' +
          '<div class="sub" style="font-size:12px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · " +
            "会了 " + masteredCount() + "/" + TYPES.length + " 类" +
            (r.wb.length ? " · 错题本 " + r.wb.length + " 道" : "") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        wpCard() +
        '<div class="card"><div class="sub" style="font-size:12px;margin-bottom:6px">题型清单 · 第一次就算对 3 次才打勾</div>' +
          kindChips() + "</div>" +
        '<div class="sub" style="font-size:12px;text-align:center">「又来了」是加，「飞走了」是减 —— 先想清楚再动笔</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level[data-lv]"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level[data-wp]"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        if (window.WordProblem) window.WordProblem.start(parseInt(el.getAttribute("data-wp"), 10));
      });
    });
  }

  function storyCard(q) {
    return '<div class="card st-story">' +
      '<div class="st-type">' + (q.review ? "📚 上次这题算错了 · " : "") + esc(q.tname) + "</div>" +
      '<div class="st-emoji">' + q.emoji + "</div>" +
      '<div class="st-text">' + esc(q.text) + "</div>" +
      '<div class="st-ask">' + esc(q.ask) + "</div>" +
    "</div>";
  }

  function renderQ() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var head = '<div class="card pk-head"><div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " +
      live.qs.length + " 题 · " + esc(L.name) + "</div>" +
      '<div class="pk-ask">' + (live.step === "eq" ? "第一步：该用哪个算式？" : "第二步：算出来是多少？") + "</div></div>";

    var body;
    if (live.step === "eq") {
      body = '<div class="card"><div class="st-opts">' +
        q.eqOpts.map(function (o, i) {
          return '<button class="pk-opt st-eq" data-i="' + i + '">' + esc(o.v) + "</button>";
        }).join("") + "</div></div>";
    } else if (live.step === "ans") {
      body = '<div class="card"><div class="st-hint">算式是 <b>' + esc(q.eqRight) + "</b> —— 现在算出来</div>" +
        '<div class="pk-opts">' +
        q.numOpts.map(function (o, i) {
          return '<button class="pk-opt" data-i="' + i + '">' + o.v + "</button>";
        }).join("") + "</div></div>";
    } else {
      body = '<div class="card ' + (live.pickedOk ? "pk-good" : "pk-bad") + '">' +
        '<div class="st-answer">' + esc(q.text) + "<br><b>" + esc(q.eqRight) + " = " + q.ans + " " + esc(q.unit) + "</b></div>" +
        '<div class="st-why">' + esc(q.why) + "</div>" +
        (live.pickedOk
          ? '<div class="pk-msg good">🎉 两步都对了！' + (q.review ? "这道错题也补上了 ✅" : "") + "</div>"
          : '<div class="pk-msg bad">答案是 ' + q.ans + " " + esc(q.unit) + " —— 这一题已经放进错题本，" + "下一轮开头会再问你一次</div>") +
        '<button class="btn green block" id="stNext">' + (live.i + 1 < live.qs.length ? ("下一题 " + ic("play", "▶")) : ("看看结果 " + ic("play", "▶"))) + "</button>" +
      "</div>";
    }

    var r = rec();
    /* v172c：首次提交前不显示；答完（done）或任一步首次提交错误后（attempted）显示「看原理」，不剧透未作答题目 */
    var stExplainHtml = (live.step === "done" || live.attempted === true)
      ? '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="story" id="stExplain">' + ic("bulb", "🧠") + ' 看原理</button></div>'
      : "";
    view.innerHTML = '<div class="view">' + head + storyCard(q) + stExplainHtml + body +
      '<div class="sub" style="font-size:12px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".pk-opt"), function (el) {
      el.addEventListener("click", function () {
        var i = parseInt(el.getAttribute("data-i"), 10);
        if (live.step === "eq") pickEq(i);
        else if (live.step === "ans") pickAns(i);
      });
    });
    bindStoryExplain(view);
    var next = view.querySelector("#stNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live.i + 1 < live.qs.length) {
        live.i += 1; live.q = live.qs[live.i]; live.step = "eq"; live.pickedOk = null; live.eqFirstOk = true; live.attempted = false;
        renderQ();
      } else finish();
    });
  }

  function openStoryExplain() {
    if (!live || !live.q) return;
    if (window.SFX && SFX.click) SFX.click();
    var ED = window.ExplainData;
    if (ED && typeof ED.storySteps === "function" && window.ExplainAnim) window.ExplainAnim.open(ED.storySteps(live.q));
  }
  function bindStoryExplain(view) {
    var b = view && view.querySelector("#stExplain");
    if (b) b.addEventListener("click", openStoryExplain);
  }
  function appendStoryExplain(host, beforeNode) {
    if (!host || !host.querySelector) return;
    if (host.querySelector("#stExplain")) return;
    var row = document.createElement("div");
    row.className = "xa-explain-row";
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "xa-trigger"; btn.id = "stExplain";
    btn.setAttribute("data-explain", "story"); btn.textContent = "🧠 看原理";
    btn.addEventListener("click", openStoryExplain);
    row.appendChild(btn);
    /* v172d：插在选项列表之前（错题提示下方），保证 375 首屏在 tabbar 之上可见可点 */
    if (beforeNode && beforeNode.parentNode === host) host.insertBefore(row, beforeNode);
    else host.appendChild(row);
  }
  function pickEq(idx) {
    if (!live || live.step !== "eq") return;
    var q = live.q, o = q.eqOpts[idx];
    if (!o) return;
    if (o.right) {
      live.step = "ans";
      if (window.SFX) SFX.win();
      renderQ();
      return;
    }
    // 选错算式：记一次（这一步第一次就错了，这题不算"会"），提示"再读一遍"，停在原地
    live.eqFirstOk = false;
    live.attempted = true;
    var r = rec();
    r.eqMiss += 1;
    if (S.recordAnswer) S.recordAnswer("math", false);
    save();
    if (window.SFX) SFX.click();
    var view = $("view");
    var box = view && view.querySelector(".st-opts");
    if (box && box.parentNode) {
      var host = box.parentNode;
      var oldTip = host.querySelector(".st-wrong");
      if (oldTip && oldTip.parentNode) oldTip.parentNode.removeChild(oldTip);
      var tip = document.createElement("div");
      tip.className = "st-wrong";
      tip.textContent = q.nudge;
      host.insertBefore(tip, box);
      /* v172c/v172d：答错即开放「看原理」；提示与按钮插在选项列表之前，避免被底部 tabbar 遮挡 */
      appendStoryExplain(host, box);
    } else {
      appendStoryExplain(view);
    }
  }

  function pickAns(idx) {
    if (!live || live.step !== "ans") return;
    var q = live.q, o = q.numOpts[idx];
    if (!o) return;
    var ok = !!o.right;
    var firstTry = ok && live.eqFirstOk;
    live.step = "done";
    live.pickedOk = ok;
    var r = rec();
    if (ok) {
      r.right += 1; live.right += 1;
      if (S.recordAnswer) S.recordAnswer("math", true, true);
      if (S.addXP) S.addXP(1);
      if (window.SFX) SFX.win();
      if (q.review) clearMiss(q);
      if (firstTry) {
        var justDone = noteOk(q.t);
        if (justDone && App && App.toast) App.toast("✨ 「" + q.tname + "」会了！");
      }
    } else {
      r.wrong += 1;
      if (S.recordAnswer) S.recordAnswer("math", false);
      if (window.SFX) SFX.click();
      noteMiss(q);
    }
    save();
    renderQ();
  }

  function finish() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var award = first ? 3 : 1;
    S.grantStars(award);
    if (S.addXP) S.addXP(award * 2);
    save();
    var view = $("view");
    if (!view) return;
    var all = live.right === live.qs.length;
    view.innerHTML =
      '<div class="view"><div class="card pk-win">' +
        '<div class="pk-win-t">' + (all ? "🎉 全对！" : "🏁 这一轮做完了") + "</div>" +
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题<br>" +
          "会了 " + masteredCount() + "/" + TYPES.length + " 类" +
          (r.wb.length ? " · 错题本还有 " + r.wb.length + " 道" : " · 错题本清空了 🎉") + "</div>" +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="stAgain">再来一轮 ' + ic("play", "▶") + '</button>' +
        (window.Express ? window.Express.linkHTML("story") : "") +
        '<button class="btn ghost block" id="stHome" style="margin-top:8px">换一档</button>' +
      "</div></div>";
    var a = view.querySelector("#stAgain");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var h = view.querySelector("#stHome");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast("做完了 +" + award + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _types: TYPES, _typeById: typeById, _okNeed: OK_NEED, _wbMax: WB_MAX,
    _make: makeQ, _eqOpts: eqOpts, _numOpts: numOpts, _eval: evalTerms, _eqStr: eqStr,
    _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _miss: noteMiss, _clearMiss: clearMiss, _buildRound: buildRound,
    _mulberry: mulberry32,
    _live: function () { return live; },
    _pickEq: pickEq, _pickAns: pickAns, _finish: finish
  };
  if (typeof window !== "undefined") window.StoryMath = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
