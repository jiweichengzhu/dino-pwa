/* ===== 打包成十：十个一装成一笼（v82）=====
 * 教的是一年级下学期到二年级最抽象的那件事：位值。
 *
 * v82 扩充题库（对照教材的变式）：
 *   两位数：① 给数量问"几笼几只"（分）② 给"几个十 + 几个一"问总数（合）
 *           ③ 缺一填一"4 个十和 ? 个一"  ④ 再添几只满一笼
 *   三位数：⑤ 给"几个百 几个十 几个几"问总数 ⑥ 给数量问"几百几十几"
 *           ⑦ 十位是 0 的数（406 ≠ 46，也不是 460）  ⑧ "23 个十是多少"（满十进一）
 *           ⑨ 缺一填一（几个十）  ⑩ 再添几只满一百
 * 每轮题型不重复；同类"第一次就答对 3 次"才打勾；答错的题进错题本，下一轮开头原样重问。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }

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
      var j = Math.floor(r() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  var LEVELS = [
    { id: 1, name: "两位数", sub: "47 只，能装成几笼几只？", count: 8, lo: 10, hi: 99 },
    { id: 2, name: "三位数", sub: "几个百、几个十、几个一，一共多少？", count: 7, lo: 100, hi: 999 }
  ];
  var TEN = 10, HUNDRED = 100;

  /* ---------- 涨水 ----------
   * 包装游戏里最有效的那层："危险在靠近，答对能把它挡回去"。
   *   - 每 15 秒水位涨一格；答对退一格并重新计时；答错直接涨一格
   *   - 看答案/看讲解的时候水不动（不能一边学一边被淹）
   *   - 涨到顶这一轮结束，已经答对的星星照样留着
   * 不用倒计时逼孩子抢答：位值要慢慢看，这里的水是"拖久了会淹"，不是"算慢了就死"。
   */
  var WATER_MAX = 6;
  var WATER_RISE_MS = 15000;
  var waterTimer = null;

  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 拆数：整个玩法的核心 ---------- */
  function split(n) {
    n = Math.max(0, Math.floor(n));
    return { h: Math.floor(n / HUNDRED), t: Math.floor((n % HUNDRED) / TEN), o: n % TEN };
  }
  function join(h, t, o) { return h * HUNDRED + t * TEN + o; }

  /* ---------- 选项工具 ---------- */
  function shuffleIn(a, rnd) { return shuffle(a, rnd); }

  /* 数字型选项：答案 + 题目自带的典型错法 + 兜底近邻，永远四个、永远不重复 */
  function numberOpts(n, extras, rnd) {
    var out = [{ label: String(n), val: String(n), right: true }];
    var seen = {}; seen[String(n)] = 1;
    var cand = (extras || []).concat([n + 1, n - 1, n + TEN, n - TEN, n + HUNDRED, n - HUNDRED, n * TEN]);
    for (var i = 0; i < cand.length && out.length < 4; i++) {
      var v = Math.round(cand[i]);
      if (!isFinite(v) || v <= 0 || v > 99999) continue;
      var k = String(v);
      if (seen[k]) continue;
      seen[k] = 1;
      out.push({ label: k, val: k, right: false });
    }
    var g = 1;
    while (out.length < 4) {
      var v2 = n + g * 2 + 1;
      if (!seen[String(v2)]) { seen[String(v2)] = 1; out.push({ label: String(v2), val: String(v2), right: false }); }
      g += 1;
    }
    return shuffleIn(out, rnd);
  }

  /* "X 笼 Y 只"选项 */
  function packOpts(t, o, rnd) {
    var cand = [
      [t, o], [t - 1, o], [t + 1, o],
      [t, o - 1], [t, o + 1]
    ];
    var seen = {}, out = [];
    cand.forEach(function (c) {
      if (c[0] < 0 || c[1] < 0 || c[1] > 9) return;
      var k = c[0] + "|" + c[1];
      if (seen[k]) return;
      seen[k] = 1;
      out.push(c);
    });
    var extra = 1;
    while (out.length < 4) {
      var c2 = [t + extra, (o + extra) % 10];
      var k2 = c2[0] + "|" + c2[1];
      if (!seen[k2]) { seen[k2] = 1; out.push(c2); }
      extra += 1;
      if (extra > 40) break;
    }
    var list = shuffleIn(out.slice(0, 4), rnd).map(function (c) {
      return {
        label: c[0] + " 笼 " + c[1] + " 只",
        val: c[0] + "|" + c[1],
        right: (c[0] === t && c[1] === o)
      };
    });
    return list;
  }

  /* "h 个百 t 个十 o 个一"选项（三位数题用） */
  function placeOpts(h, t, o, rnd) {
    var cand = [
      [h, t, o], [h, o, t], [t, h, o], [h, t, 0], [h, t + 1, o], [h, Math.max(0, t - 1), o], [h + 1, t, o]
    ];
    var seen = {}, out = [];
    cand.forEach(function (c) {
      if (c[0] < 0 || c[1] < 0 || c[2] < 0 || c[1] > 9 || c[2] > 9) return;
      var k = c.join("|");
      if (seen[k]) return;
      seen[k] = 1;
      out.push(c);
    });
    var ex = 1;
    while (out.length < 4) {
      var c2 = [h, (t + ex) % 10, ex % 10];
      var k2 = c2.join("|");
      if (!seen[k2]) { seen[k2] = 1; out.push(c2); }
      ex += 1;
      if (ex > 40) break;
    }
    return shuffleIn(out.slice(0, 4), rnd).map(function (c) {
      return {
        label: c[0] + " 个百 " + c[1] + " 个十 " + c[2] + " 个一",
        val: c.join("|"),
        right: (c[0] === h && c[1] === t && c[2] === o)
      };
    });
  }

  /* ---------- 题型 ---------- */
  var KINDS = [
    /* ① 两位数：给数量 → 几笼几只（分） */
    {
      id: "pack", lv: 1, name: "几笼几只", eg: "47 → 4 笼 7 只",
      gen: function (L, rnd) {
        var n = ri(rnd, 10, 99), s = split(n);
        return {
          kind: "pack", n: n,
          ask: "有 " + n + " 只散养的小恐龙，十个一笼，能装满几笼、还剩几只？",
          ok: "其实 " + n + " = " + s.t + " 个十 + " + s.o + " 个一",
          opts: packOpts(s.t, s.o, rnd)
        };
      }
    },
    /* ② 两位数：给"几个十几个一" → 总数（合） */
    {
      id: "read", lv: 1, name: "几个十几", eg: "4 个十 + 7 个一 = 47",
      gen: function (L, rnd) {
        var t = ri(rnd, 1, 9), o = ri(rnd, 1, 9), n = join(0, t, o);
        return {
          kind: "read", n: n,
          ask: "这里有 " + t + " 笼（每笼 10 只），还有 " + o + " 只散着的 —— 一共多少只？",
          ok: t + " 个十 + " + o + " 个一 = " + n,
          opts: numberOpts(n, [join(0, o, t), n + TEN, n - TEN], rnd)
        };
      }
    },
    /* ③ 两位数：缺一填一（问"几个一"） */
    {
      id: "fill", lv: 1, name: "缺一填一", eg: "47 里有几个一",
      gen: function (L, rnd) {
        var t = ri(rnd, 1, 9), o = ri(rnd, 2, 9), n = join(0, t, o);
        var cand = [
          [o, "个一"], [t, "个一"], [o - 1, "个一"], [o, "个十"], [o + 1, "个一"]
        ];
        var seen = {}, opts = [];
        cand.forEach(function (c) {
          if (c[0] < 1) return;
          var label = c[0] + " " + c[1];
          if (seen[label]) return;
          seen[label] = 1;
          opts.push({ label: label, val: label, right: (c[0] === o && c[1] === "个一") });
        });
        return {
          kind: "fill", n: n,
          ask: n + " 里面有 " + t + " 个十，还有几个一？",
          ok: n + " = " + t + " 个十 + " + o + " 个一",
          opts: shuffleIn(opts.slice(0, 4), rnd)
        };
      }
    },
    /* ④ 两位数：再添几只满一笼 */
    {
      id: "need", lv: 1, name: "再添几只", eg: "47 → 再添 3 只满 5 笼",
      gen: function (L, rnd) {
        var t = ri(rnd, 1, 8), o = ri(rnd, 1, 9), n = join(0, t, o);
        var need = TEN - o;
        return {
          kind: "need", n: n,
          ask: "有 " + n + " 只散着的小恐龙，想再装满一个笼子，还要再来几只？",
          ok: n + " 再添 " + need + " 只就是 " + (n + need) + " = " + (t + 1) + " 个十",
          opts: numberOpts(need, [o, need + 1, need - 1, TEN], rnd)
        };
      }
    },
    /* ⑤ 三位数：几个百几个十几个一 → 总数 */
    {
      id: "read3", lv: 2, name: "几百几十几", eg: "2 个百 6 个十 8 个一 = 268",
      gen: function (L, rnd) {
        var h = ri(rnd, 1, 6), t = ri(rnd, 1, 9), o = ri(rnd, 0, 9), n = join(h, t, o);
        return {
          kind: "read3", n: n,
          ask: "这边有 " + h + " 个百箱、" + t + " 个十笼、" + o + " 只散的 —— 一共多少只？",
          ok: h + " 个百 + " + t + " 个十 + " + o + " 个一 = " + n,
          opts: numberOpts(n, [join(h, o, t), join(t, h, o), n + HUNDRED, n - HUNDRED], rnd)
        };
      }
    },
    /* ⑥ 三位数：给数量 → 几个百几十几（分） */
    {
      id: "unpack3", lv: 2, name: "拆成百十个", eg: "268 → 2 个百 6 个十 8 个一",
      gen: function (L, rnd) {
        var h = ri(rnd, 1, 6), t = ri(rnd, 1, 9), o = ri(rnd, 1, 9), n = join(h, t, o);
        return {
          kind: "unpack3", n: n,
          ask: n + " 只小恐龙，能装成几个百箱、几个十笼、几只散的？",
          ok: n + " = " + h + " 个百 + " + t + " 个十 + " + o + " 个一",
          opts: placeOpts(h, t, o, rnd)
        };
      }
    },
    /* ⑦ 三位数：十位是 0（406 不是 46，也不是 460） */
    {
      id: "zero", lv: 2, name: "中间的 0", eg: "406 → 4 个百 0 个十 6 个一",
      gen: function (L, rnd) {
        var h = ri(rnd, 1, 6), o = ri(rnd, 1, 9), n = join(h, 0, o);
        return {
          kind: "zero", n: n,
          ask: n + " 只小恐龙，能装成几个百箱、几个十笼、几只散的？",
          ok: n + " = " + h + " 个百 + 0 个十 + " + o + " 个一（十位是 0，不能漏掉）",
          opts: placeOpts(h, 0, o, rnd)
        };
      }
    },
    /* ⑧ 三位数：几个十是多少（满十进一） */
    {
      id: "carry10", lv: 2, name: "几十个十", eg: "23 个十 = 230",
      gen: function (L, rnd) {
        var k = ri(rnd, 11, 99), n = k * TEN;
        return {
          kind: "carry10", n: n,
          ask: k + " 个十合起来是多少？",
          ok: k + " 个十 = " + n + "（" + Math.floor(k / 10) + " 个百 + " + (k % 10) + " 个十）",
          opts: numberOpts(n, [k, join(0, Math.floor(k / 10), k % 10), n + HUNDRED], rnd)
        };
      }
    },
    /* ⑨ 三位数：缺一填一（问"几个十"） */
    {
      id: "fill3", lv: 2, name: "缺一填一（十）", eg: "268 里有几个十",
      gen: function (L, rnd) {
        var h = ri(rnd, 1, 6), t = ri(rnd, 2, 9), o = ri(rnd, 0, 9), n = join(h, t, o);
        var cand = [[t, "个十"], [t - 1, "个十"], [t + 1, "个十"], [t, "个百"], [h, "个十"]];
        var seen = {}, opts = [];
        cand.forEach(function (c) {
          if (c[0] < 1) return;
          var label = c[0] + " " + c[1];
          if (seen[label]) return;
          seen[label] = 1;
          opts.push({ label: label, val: label, right: (c[0] === t && c[1] === "个十") });
        });
        return {
          kind: "fill3", n: n,
          ask: n + " 里面有 " + h + " 个百、几个十？",
          ok: n + " = " + h + " 个百 + " + t + " 个十 + " + o + " 个一",
          opts: shuffleIn(opts.slice(0, 4), rnd)
        };
      }
    },
    /* ⑩ 三位数：再添几只满一百 */
    {
      id: "need3", lv: 2, name: "再添几只满百", eg: "268 → 再添 32 只满 3 个百",
      gen: function (L, rnd) {
        var h = ri(rnd, 1, 6), t = ri(rnd, 0, 9), o = ri(rnd, 0, 9);
        if (t === 0 && o === 0) o = 1;
        var n = join(h, t, o);
        var rest = n % HUNDRED;
        var need = HUNDRED - rest;
        return {
          kind: "need3", n: n,
          ask: "有 " + n + " 只，想再装满一个百箱，还要再来几只？",
          ok: n + " 再添 " + need + " 只就是 " + (n + need) + " = " + (h + 1) + " 个百",
          opts: numberOpts(need, [rest, need + TEN, need - TEN, TEN], rnd)
        };
      }
    }
  ];
  function kindsFor(levelId) { return KINDS.filter(function (k) { return k.lv === levelId; }); }
  function kindById(id) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
    return null;
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3, WB_MAX = 8;
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.place || typeof s.place !== "object") s.place = {};
    var r = s.place;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    if (!Array.isArray(r.wb)) r.wb = [];
    return r;
  }
  function save() { if (S.save) S.save(); }
  function okCount(kindId) { return rec().ok[kindId] || 0; }
  function masteredCount(levelId) {
    var r = rec(), n = 0;
    kindsFor(levelId).forEach(function (k) { if ((r.ok[k.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(kindId) {
    var r = rec();
    var before = r.ok[kindId] || 0;
    if (before >= OK_NEED) return false;
    r.ok[kindId] = before + 1;
    save();
    return r.ok[kindId] >= OK_NEED;
  }
  function noteMiss(q) {
    var r = rec();
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed && w.k === q.kind); });
    r.wb.unshift({ lv: q.level, seed: q.seed, k: q.kind });
    if (r.wb.length > WB_MAX) r.wb.length = WB_MAX;
    save();
  }
  function clearMiss(q) {
    var r = rec();
    var before = r.wb.length;
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed && w.k === q.kind); });
    save();
    return r.wb.length < before;
  }

  /* ---------- 出题 ---------- */
  function makeQ(level, seed, kindId) {
    var L = levelOf(level);
    var rnd = rndOf(seed);
    var pool = kindsFor(L.id);
    var k = kindById(kindId);
    if (!k || k.lv !== L.id) k = pool[Math.floor(rnd() * pool.length) % pool.length];
    var body = k.gen(L, rnd);
    var rights = body.opts.filter(function (o) { return o.right; });
    return {
      kind: k.id, kname: k.name, level: L.id, seed: seed,
      n: body.n, ask: body.ask, ok: body.ok, opts: body.opts,
      truth: rights.length ? rights[0].val : "",
      review: false
    };
  }

  /* ---------- 一局 ---------- */
  var live = null;

  function buildRound(levelId) {
    var L = levelOf(levelId), r = rec(), qs = [];
    var rev = r.wb.filter(function (w) { return w.lv === L.id; }).slice(0, 2);
    rev.forEach(function (w) {
      var q = makeQ(L.id, w.seed, w.k);
      q.review = true;
      qs.push(q);
    });
    var pool = kindsFor(L.id);
    var first = L.id === 1 ? "pack" : "read3";
    var order = shuffle(pool.map(function (k) { return k.id; }).filter(function (id) { return id !== first; }), Math.random);
    order.unshift(first);
    for (var i = qs.length; i < L.count; i++) {
      qs.push(makeQ(L.id, newSeed(), order[(i - rev.length) % order.length]));
    }
    return qs;
  }

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, qs: qs && qs.length ? qs : buildRound(L.id),
      i: 0, right: 0, wrong: 0, phase: "ask", q: null, picked: null, pickedOk: null,
      water: 0, flooded: false
    };
    startWater();
    ask();
  }

  function stopWater() {
    if (waterTimer) { clearInterval(waterTimer); waterTimer = null; }
  }
  var waterLast = 0;
  function startWater() {
    stopWater();
    waterLast = Date.now();
    /* 每秒看一眼钟，真的过了 WATER_RISE_MS 才涨一格。
     * 不直接靠 interval 的间隔：切到后台、被系统节流、测试里被压缩，都会让它跑偏。 */
    waterTimer = setInterval(function () {
      if (!live || live.flooded) return;
      if (!$("pkWater")) { stopWater(); return; }   // 已经离开这一局了
      if (live.phase !== "ask") { waterLast = Date.now(); return; }  // 看讲解时不计时
      if (Date.now() - waterLast < WATER_RISE_MS) return;
      waterLast = Date.now();
      riseWater(1);
    }, 1000);
  }
  function riseWater(n) {
    if (!live || live.flooded) return;
    live.water = Math.min(WATER_MAX, live.water + n);
    refreshWater();
    if (live.water >= WATER_MAX) flood();
  }
  function lowerWater() {
    if (!live) return;
    waterLast = Date.now();               // 答对之后重新给一段宽限时间
    live.water = Math.max(0, live.water - 1);
    refreshWater();
  }
  function refreshWater() {
    var box = $("pkWater");
    if (box && live) box.innerHTML = waterHTML(live.water);
  }
  function waterHTML(w) {
    var seg = "";
    for (var i = 0; i < WATER_MAX; i++) {
      seg += '<i class="' + (i < w ? "on" : "") + '"></i>';
    }
    return '<div class="pk-water' + (w >= WATER_MAX - 1 ? " is-high" : "") + '">' +
      '<span class="pk-water-t">🌊 水位</span>' + seg + '<b>' + w + "/" + WATER_MAX + "</b></div>";
  }
  /* 水涨到顶：这一轮结束（不算白玩，答对的星星留着） */
  function flood() {
    if (!live || live.flooded) return;
    live.flooded = true;
    stopWater();
    if (window.SFX) SFX.wrong();
    finish(true);
  }

  function ask() {
    if (!live) start(1);
    waterLast = Date.now();
    live.phase = "ask";
    live.picked = null;
    live.pickedOk = null;
    live.q = live.qs[live.i];
    renderQuestion();
  }

  /* ---------- 界面 ---------- */
  function kindChips(levelId) {
    return '<div class="st-kinds">' + kindsFor(levelId).map(function (k) {
      var n = Math.min(OK_NEED, okCount(k.id));
      var cls = n >= OK_NEED ? "st-kind is-done" : (n > 0 ? "st-kind is-part" : "st-kind");
      return '<span class="' + cls + '">' + esc(k.name) + (n >= OK_NEED ? " ✓" : " " + n + "/" + OK_NEED) + "</span>";
    }).join("") + "</div>";
  }

  function render() {
    stopWater();
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + (L.id === 1 ? "🔟" : "💯") + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>" + esc(L.sub) + "</span></div>" +
        "<u>" + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>📦 打包成十</h2>" +
          '<div class="sub">十个一装成一笼 · 十个十装成一箱</div>' +
          '<div class="sub" style="font-size:11px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · 答错 " + r.wrong + " 题" +
            (r.wb.length ? " · 错题本 " + r.wb.length + " 道" : "") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="card"><div class="sub" style="font-size:11px;margin-bottom:6px">两位数里会了 ' + masteredCount(1) + "/" + kindsFor(1).length + " 类" +
          " · 三位数 " + masteredCount(2) + "/" + kindsFor(2).length + " 类</div>" +
          '<div class="sub" style="font-size:11px;margin:2px 0 6px">两位数</div>' + kindChips(1) +
          '<div class="sub" style="font-size:11px;margin:8px 0 6px">三位数</div>' + kindChips(2) + "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">先猜"几笼几只"，再看着它们十个十个飞进笼子</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  function renderQuestion() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var r = rec();
    var head =
      '<div class="card pk-head">' +
        '<div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " + live.qs.length + " 题 · " + esc(L.name) + "</div>" +
        '<div class="pk-ask">' + (q.review ? "📚 上次这题错了 · " : "") + esc(q.ask) + "</div>" +
        '<div id="pkWater" style="margin-top:8px">' + waterHTML(live.water || 0) + "</div>" +
      "</div>";

    var body;
    if (live.phase === "ask") {
      body = '<div class="card"><div class="pk-opts">' +
        q.opts.map(function (o, idx) {
          return '<button class="pk-opt" data-idx="' + idx + '">' + esc(o.label) + "</button>";
        }).join("") +
      "</div></div>";
    } else {
      body = '<div class="card' + (live.pickedOk ? " pk-good" : " pk-bad") + '">' +
        '<div class="pk-vis">' + visHTML(q) + "</div>" +
        '<div class="pk-eq">' + esc(q.ok) + "</div>" +
        (live.pickedOk ? '<div class="pk-msg good">🎉 答对了！' + (q.review ? "这道错题也补上了 ✅" : "") + "</div>"
                       : '<div class="pk-msg bad">差一点 —— 正确答案是「' + esc(rightLabel(q)) + "」</div>") +
        '<button class="btn green block" id="pkNext">' + (live.i + 1 < live.qs.length ? "下一题 ▶" : "看看结果 ▶") + "</button>" +
      "</div>";
    }

    view.innerHTML = '<div class="view">' + head + body +
      '<div class="sub" style="font-size:10px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".pk-opt"), function (el) {
      el.addEventListener("click", function () {
        if (live.phase !== "ask") return;
        answer(parseInt(el.getAttribute("data-idx"), 10));
      });
    });
    var next = view.querySelector("#pkNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live.i + 1 < live.qs.length) { live.i += 1; ask(); }
      else finish();
    });
  }

  function rightLabel(q) {
    var o = q.opts.filter(function (x) { return x.right; })[0];
    return o ? o.label : "";
  }

  /* 打包的实际画面：一笼一笼地摊开，散的单独放（每道题答完都能看见） */
  function visHTML(q) {
    var s = split(q.n);
    var out = "";
    if (s.h > 0) {
      out += '<div class="pk-row"><i class="pk-tag">百箱 ×' + s.h + "</i>" +
        repeat('<span class="pk-box big">💯</span>', Math.min(s.h, 6)) + "</div>";
    }
    if (s.t > 0) {
      out += '<div class="pk-row"><i class="pk-tag">十笼 ×' + s.t + "</i>" +
        repeat('<span class="pk-box">📦</span>', Math.min(s.t, 9)) + "</div>";
    }
    out += '<div class="pk-row"><i class="pk-tag">散着的 ×' + s.o + "</i>" +
      (s.o ? repeat('<span class="pk-lo">🦕</span>', s.o) : '<span class="pk-none">一只都不剩</span>') + "</div>";
    return out;
  }
  function repeat(s, n) { var o = ""; for (var i = 0; i < n; i++) o += s; return o; }

  function answer(idx) {
    if (!live || live.phase !== "ask") return;
    var q = live.q;
    var picked = q.opts[idx];
    if (!picked) return;
    var ok = !!picked.right;
    live.phase = "done";
    live.pickedOk = ok;
    var r = rec();
    if (ok) {
      r.right += 1; live.right += 1;
      if (S.recordAnswer) S.recordAnswer("math", true, true);
      if (S.addXP) S.addXP(1);
      if (window.SFX) SFX.win();
      lowerWater();                       // 答对把水挡回去一格
      if (q.review) clearMiss(q);
      var just = noteOk(q.kind);
      if (just && App && App.toast) App.toast("✨ 「" + q.kname + "」会了！");
    } else {
      r.wrong += 1; live.wrong += 1;
      if (S.recordAnswer) S.recordAnswer("math", false);
      if (window.SFX) SFX.click();
      noteMiss(q);
      riseWater(1);                       // 答错水涨一格
    }
    save();
    if (live.flooded) return;            // riseWater 已经收尾了，别再把题面盖上去
    renderQuestion();
  }

  function finish(flooded) {
    stopWater();
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    if (!flooded) r.done[L.id] = (r.done[L.id] || 0) + 1;   // 被淹不算练过一轮
    var award = flooded ? (live.right > 0 ? 1 : 0) : (first ? 3 : 1);
    S.grantStars(award);
    if (S.addXP) S.addXP(award * 2);
    save();
    var view = $("view");
    if (!view) return;
    var all = live.right === live.qs.length;
    view.innerHTML =
      '<div class="view"><div class="card pk-win">' +
        '<div class="pk-win-t">' + (flooded ? "🌊 水涨上来了" : (all ? "🎉 全对！" : "🏁 这一轮做完了")) + "</div>" +
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题" +
          (all ? "<br>你这轮把「" + esc(L.name) + "」全算对了" : "") +
          "<br>会了 " + masteredCount(L.id) + " / " + kindsFor(L.id).length + " 类" +
          (r.wb.length ? " · 错题本还有 " + r.wb.length + " 道" : " · 错题本清空了 🎉") + "</div>" +
        (flooded ? '<div class="sub" style="font-size:11px">答对一题就能把水挡回去一格 —— 慢慢看，看准了再点</div>' : "") +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="pkAgain">再来一轮 ▶</button>' +
        (window.Express ? window.Express.linkHTML("place") : "") +
        '<button class="btn ghost block" id="pkHome" style="margin-top:8px">换一档</button>' +
      "</div></div>";
    var a = view.querySelector("#pkAgain");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var h = view.querySelector("#pkHome");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast((all ? "🎉 全对 " : "做完了 ") + "+" + award + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _kinds: KINDS, _kindsFor: kindsFor, _kindById: kindById,
    _okNeed: OK_NEED, _wbMax: WB_MAX,
    _split: split, _join: join,
    _make: makeQ, _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _miss: noteMiss, _clearMiss: clearMiss, _buildRound: buildRound,
    _packOpts: packOpts, _placeOpts: placeOpts, _numOpts: numberOpts,
    _live: function () { return live; },
    _waterMax: WATER_MAX, _rise: riseWater, _lower: lowerWater, _stopWater: stopWater,
    _answer: answer, _finish: finish, _rightLabel: rightLabel
  };
  if (typeof window !== "undefined") window.Place = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
