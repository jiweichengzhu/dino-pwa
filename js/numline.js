/* ===== 数轴跳跃：加就是往前跳，减就是往回跳（v82）=====
 * 教的是加减法的"几何意义"：数不只是多少，还是位置；加不是"变多"，是"往右走几格"。
 *
 * v82 扩充题库（对照教材的变式）：
 *   ① 站在 a，往前跳几格 → 落在哪（tick）   ② 往回跳 → 落在哪（tick）
 *   ③ 从 a 跳到 b，往前跳了几格（选答案）   ④ 落在 b，往回跳了几格，原来在哪（tick）
 *   ⑤ 连跳两下（先…再…）                  ⑥ 跨十跳：8 + 5，先跳到 10 再走 3 步（一年级重点）
 * 点错不扣分但不能往下走；"会了"只认第一次就点对 —— 21 个刻度挨个点过去不算会。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }
  var MINUS = "\u2212";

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
    { id: 1, name: "0 到 20", count: 8, max: 20, stride: 1 },
    { id: 2, name: "0 到 100", count: 7, max: 100, stride: 10 }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }
  function ticksOf(L) {
    var t = [];
    for (var v = 0; v <= L.max; v += L.stride) t.push(v);
    return t;
  }
  function maxJumpTicks(L) { return Math.floor(L.max / L.stride) - 1; }
  /* 一格是多大：0~20 每格 1，0~100 每格 10 */
  function stepWord(L) { return L.stride === 1 ? "格" : "大格（每格 10）"; }

  /* ---------- 题型 ---------- */
  var KINDS = [
    /* ① 往前跳，落在哪 */
    {
      id: "fwd", lv: [1, 2], name: "往前跳", eg: "7 + 3 = 10", mode: "tick",
      gen: function (L, rnd) {
        var j = ri(rnd, 1, Math.min(6, maxJumpTicks(L)));
        var maxStartT = Math.floor(L.max / L.stride) - j;
        var startT = ri(rnd, 0, Math.max(0, maxStartT));
        var start = startT * L.stride;
        return build(L, { start: start, jumps: [j], signs: ["+"], mode: "tick" });
      }
    },
    /* ② 往回跳，落在哪 */
    {
      id: "back", lv: [1, 2], name: "往回跳", eg: "9 − 5 = 4", mode: "tick",
      gen: function (L, rnd) {
        var j = ri(rnd, 1, Math.min(6, maxJumpTicks(L)));
        var startT = ri(rnd, j + 1, Math.floor(L.max / L.stride));
        var start = startT * L.stride;
        return build(L, { start: start, jumps: [j], signs: [MINUS], mode: "tick" });
      }
    },
    /* ③ 求跳了几格 */
    {
      id: "step", lv: [1, 2], name: "跳了几格", eg: "从 4 到 9 是 5 格", mode: "opts",
      gen: function (L, rnd) {
        var j = ri(rnd, 2, Math.min(7, maxJumpTicks(L) + 1));
        var startT = ri(rnd, 0, Math.max(0, Math.floor(L.max / L.stride) - j));
        var start = startT * L.stride;
        var end = start + j * L.stride;
        var q = build(L, { start: start, jumps: [j], signs: ["+"], mode: "opts" });
        q.ask = "🦕 从 " + start + " 走到 " + end + "（往右），一共跳了几" + stepWord(L) + "？";
        q.ans = j;                        // 这一题问的是"格数"，不是落点
        q.landing = end;
        q.answerTick = end;               // 答对后高亮的是落点
        q.hint = "从 " + start + " 数到 " + end + "：一共 " + j + " " + stepWord(L);
        var opts = [j, j + 1, j - 1, j + 2, j - 2, j + 3];
        var seen = {}, list = [];
        opts.forEach(function (v) {
          if (v < 1 || seen[v]) return;
          seen[v] = 1;
          list.push(v);
        });
        if (list.length > 4) list = list.slice(0, 4);
        q.opts = shuffle(list, rnd).map(function (v) { return { v: v, right: v === j }; });
        return q;
      }
    },
    /* ④ 知道落点，求起点 */
    {
      id: "startAt", lv: [1, 2], name: "从哪出发", eg: "落在 9，往回跳了 5 格 → 从 4 出发", mode: "tick",
      gen: function (L, rnd) {
        var totalT = Math.floor(L.max / L.stride);
        var j = ri(rnd, 1, Math.min(6, maxJumpTicks(L)));
        var beginT = ri(rnd, j, totalT);
        var endT = beginT - j;
        var begin = beginT * L.stride, end = endT * L.stride;
        var q = build(L, { start: begin, jumps: [j], signs: [MINUS], mode: "tick" });
        q.ask = "🦕 往回跳了 " + j + " " + stepWord(L) + "，落在 " + end + " 上 —— 它是从哪一格出发的？";
        q.here = end;                     // 已知的是落点：它现在就在这里
        q.flag = null;
        q.ans = begin;                    // 要点的答案：起点
        q.answerTick = begin;
        q.eq = begin + " " + MINUS + " " + (j * L.stride) + " = " + end;
        q.hint = "往回跳了 " + j + " " + stepWord(L) + "，起点就在 " + end + " 右边 " + j * L.stride + " 的地方：" + begin;
        return q;
      }
    },
    /* ⑤ 连跳两下 */
    {
      id: "two", lv: [1, 2], name: "连跳两下", eg: "7 + 3 − 2 = 8", mode: "tick",
      gen: function (L, rnd) {
        var totalT = Math.floor(L.max / L.stride);
        var back = rnd() < 0.5;
        var s1 = ri(rnd, 1, Math.max(1, Math.min(4, totalT - 1)));
        var s2 = ri(rnd, 1, Math.max(1, Math.min(4, totalT - 1)));
        var startT = ri(rnd, 0, totalT);
        var midT = startT + s1;
        var endT = back ? midT - s2 : midT + s2;
        if (midT > totalT || endT < 0 || endT > totalT) return null;   // 越界的丢掉，重抽
        if (endT === startT) return null;                              // 一跳去一跳回等于没动，不要
        return build(L, {
          start: startT * L.stride, jumps: [s1, s2],
          signs: back ? ["+", MINUS] : ["+", "+"], mode: "tick"
        });
      }
    },
    /* ⑥ 跨十跳（一年级重点：8 + 5 先到 10） */
    {
      id: "cross", lv: [1], name: "跨十跳", eg: "8 + 5 先跳到 10", mode: "tick",
      gen: function (L, rnd) {
        var ten = 10;
        var start = ri(rnd, 2, 9);
        var j = ri(rnd, ten - start + 1, Math.min(6, L.max - start));
        if (j < 1) return null;
        var ans = start + j;
        if (ans > L.max) return null;
        var q = build(L, { start: start, jumps: [j], signs: ["+"], mode: "tick" });
        q.ask = "🦕 站在 " + start + " 上，往前跳 " + j + " 格 —— 它会落在哪？";
        q.hint = "先跳到 10（要走 " + (ten - start) + " 格），再往前 " + (ans - ten) + " 格 → " + ans;
        q.cross = ten;
        return q;
      }
    }
  ];
  function kindsFor(levelId) {
    return KINDS.filter(function (k) { return k.lv.indexOf(levelId) !== -1; });
  }
  function kindById(id) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
    return null;
  }

  /* 由"起点 + 几次跳跃"算出落点和算式 */
  function build(L, o) {
    var pos = o.start, eq = String(o.start), delta = 0;
    for (var i = 0; i < o.jumps.length; i++) {
      var d = o.jumps[i] * L.stride;
      eq += " " + (o.signs[i] === "+" ? "+" : MINUS) + " " + d;
      pos = o.signs[i] === "+" ? pos + d : pos - d;
      delta = delta + (o.signs[i] === "+" ? d : -d);
    }
    return {
      start: o.start, jumps: o.jumps, signs: o.signs, delta: delta,
      ans: pos, landing: pos, answerTick: pos, mode: o.mode,
      ticks: ticksOf(L), max: L.max, stride: L.stride, here: o.start, flag: null,
      eq: eq + " = " + pos,
      ask: describe(L, o),
      hint: hintOf(L, o, pos)
    };
  }
  function describe(L, o) {
    var w = stepWord(L);
    if (o.jumps.length === 1) {
      return "🦕 站在 " + o.start + " 上，要" + (o.signs[0] === "+" ? "往前" : "往回") + "跳 " + o.jumps[0] + " " + w + " —— 它会落在哪？";
    }
    return "🦕 站在 " + o.start + " 上，先往前跳 " + o.jumps[0] + " " + w + "，再" +
      (o.signs[1] === "+" ? "往前" : "往回") + "跳 " + o.jumps[1] + " " + w + " —— 最后落在哪？";
  }
  function hintOf(L, o, pos) {
    var w = stepWord(L);
    if (o.jumps.length === 1) {
      var d = o.jumps[0] * L.stride;
      return o.signs[0] === "+"
        ? "往前跳就是往右走 " + d + "：" + o.start + " → " + pos
        : "往回跳就是往左走 " + d + "：" + o.start + " → " + pos;
    }
    var mid = o.signs[0] === "+" ? o.start + o.jumps[0] * L.stride : o.start - o.jumps[0] * L.stride;
    return "一步一步来：" + o.start + " → " + mid + " → " + pos;
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3, WB_MAX = 8;
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.numline || typeof s.numline !== "object") s.numline = {};
    var r = s.numline;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    /* v114 迁移：旧版不分档的裸键归到 0~20 档，不清档不重复计 */
    Object.keys(r.ok).forEach(function (k) {
      if (k.indexOf(":") === -1) { r.ok["1:" + k] = (r.ok["1:" + k] || 0) + r.ok[k]; delete r.ok[k]; }
    });
    if (!Array.isArray(r.wb)) r.wb = [];
    return r;
  }
  function save() { if (S.save) S.save(); }
  function okCount(kindId, levelId) { return rec().ok[(levelId == null ? 1 : levelId) + ":" + kindId] || 0; }
  function masteredCount(levelId) {
    var r = rec(), n = 0;
    kindsFor(levelId).forEach(function (k) { if ((r.ok[levelId + ":" + k.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(levelId, kindId) {
    var r = rec();
    var key = levelId + ":" + kindId;
    var before = r.ok[key] || 0;
    if (before >= OK_NEED) return false;
    r.ok[key] = before + 1;
    save();
    return r.ok[key] >= OK_NEED;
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
    if (!k || k.lv.indexOf(L.id) === -1) k = pool[Math.floor(rnd() * pool.length) % pool.length];
    var q = null, guard = 0;
    while (!q && guard < 60) {
      guard += 1;
      q = k.gen(L, rnd);
      if (!q) continue;
      if (q.ans < 0 || q.ans > L.max) { q = null; continue; }
      if (q.answerTick !== undefined && (q.answerTick < 0 || q.answerTick > L.max)) { q = null; continue; }
    }
    if (!q) {                                    // 保底，不出空题
      q = build(L, { start: Math.min(L.stride * 2, L.max), jumps: [1], signs: ["+"], mode: "tick" });
    }
    q.kind = k.id; q.kname = k.name; q.level = L.id; q.seed = seed;
    q.review = false;
    return q;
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
    var order = shuffle(pool.map(function (k) { return k.id; }).filter(function (id) { return id !== "fwd"; }), Math.random);
    order.unshift("fwd");
    for (var i = qs.length; i < L.count; i++) {
      qs.push(makeQ(L.id, newSeed(), order[(i - rev.length) % order.length]));
    }
    return qs;
  }

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, qs: qs && qs.length ? qs : buildRound(L.id),
      i: 0, right: 0, wrong: 0, phase: "ask", q: null, wrongAt: null, pickedOk: null, firstWrong: false, attempted: false
    };
    live.q = live.qs[0];
    live.phase = "ask";
    renderQ();
  }

  /* ---------- 界面 ---------- */
  function kindChips(L) {
    return '<div class="st-kinds">' + kindsFor(L.id).map(function (k) {
      var n = Math.min(OK_NEED, okCount(k.id, L.id));
      var cls = n >= OK_NEED ? "st-kind is-done" : (n > 0 ? "st-kind is-part" : "st-kind");
      return '<span class="' + cls + '">' + esc(k.name) + (n >= OK_NEED ? " ✓" : " " + n + "/" + OK_NEED) + "</span>";
    }).join("") + "</div>";
  }

  function render() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + (L.id === 1 ? "📏" : "📐") + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>点一下它落在哪一格</span></div>" +
        "<u>" + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>📏 数轴跳跃</h2>" +
          '<div class="sub">加就是往前跳，减就是往回跳</div>' +
          '<div class="sub" style="font-size:12px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · 答错 " + r.wrong + " 次" +
            (r.wb.length ? " · 错题本 " + r.wb.length + " 道" : "") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="card"><div class="sub" style="font-size:12px;margin-bottom:6px">0~20 会了 ' + masteredCount(1) + "/" + kindsFor(1).length +
          " 类 · 0~100 会了 " + masteredCount(2) + "/" + kindsFor(2).length + " 类</div>" +
          '<div class="sub" style="font-size:12px;margin:2px 0 6px">0~20</div>' + kindChips(LEVELS[0]) +
          '<div class="sub" style="font-size:12px;margin:8px 0 6px">0~100</div>' + kindChips(LEVELS[1]) + "</div>" +
        '<div class="sub" style="font-size:12px;text-align:center">眼睛跟着格子数，比在脑子里硬算更容易对</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  function lineHTML(q, o) {
    o = o || {};
    var out = '<div class="nl-line">';
    q.ticks.forEach(function (v) {
      var cls = "nl-tick", icon = "";
      if (o.here === v) { cls += " is-here"; icon = o.hereIcon || "🦕"; }
      if (o.flag === v && o.flag !== o.here) { cls += " is-here"; icon = "🚩"; }
      if (o.correctAt === v) cls += " is-right";
      if (o.wrongAt === v) cls += " is-wrong";
      out += '<button class="' + cls + '" data-v="' + v + '">' +
        "<i>" + icon + "</i><b>" + v + "</b></button>";
    });
    out += "</div>";
    return out;
  }

  function renderQ() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var r = rec();
    var head = '<div class="card pk-head"><div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " +
      live.qs.length + " 题 · " + esc(L.name) + "</div>" +
      '<div class="pk-ask">' + (q.review ? "📚 上次这题错了 · " : "") + esc(q.ask) + "</div></div>";

    var marks = { here: q.here, wrongAt: live.wrongAt };
    if (live.phase === "done") marks.correctAt = q.answerTick;
    else if (q.flag !== null && q.flag !== undefined) marks.flag = q.flag;

    /* v172c：首次提交前隐藏；答对完成（done）或首次点错/选错后（attempted）显示「看原理」；下一题 ask 重新隐藏 */
    var body = '<div class="card nl-card">' + lineHTML(q, marks) +
      ((live.phase === "done" || live.attempted === true) ? '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="numline" id="nlExplain">🧠 看原理</button></div>' : "");

    if (q.mode === "opts") {
      if (live.phase === "ask") {
        body += '<div class="pk-opts">' + q.opts.map(function (o, i) {
          return '<button class="pk-opt" data-i="' + i + '">' + o.v + "</button>";
        }).join("") + "</div>";
      }
    }

    if (live.phase === "done") {
      body += '<div class="nl-eq">' + esc(q.eq) + "</div>" +
        '<div class="pk-msg ' + (live.pickedOk ? "good" : "bad") + '">' +
        (live.pickedOk ? "🎉 对了！" + (q.review ? "这道错题也补上了 ✅" : "") : "再看一眼：") + esc(q.hint) + "</div>" +
        '<button class="btn green block" id="nlNext">' + (live.i + 1 < live.qs.length ? "下一题 ▶" : "看看结果 ▶") + "</button>";
    } else {
      body += '<div class="sub" style="font-size:12px;text-align:center">' +
        (q.mode === "opts" ? "选一选跳了几格" : "点一下它会落到的格子") + "</div>";
    }
    body += "</div>";

    view.innerHTML = '<div class="view">' + head + body +
      '<div class="sub" style="font-size:12px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".nl-tick"), function (el) {
      el.addEventListener("click", function () {
        if (live.phase !== "ask" || q.mode !== "tick") return;
        pickTick(parseInt(el.getAttribute("data-v"), 10));
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll(".pk-opt"), function (el) {
      el.addEventListener("click", function () {
        if (live.phase !== "ask" || q.mode !== "opts") return;
        pickOpt(parseInt(el.getAttribute("data-i"), 10));
      });
    });
    var nlEx = view.querySelector("#nlExplain");
    if (nlEx) nlEx.addEventListener("click", function () {
      if (window.SFX && SFX.click) SFX.click();
      var ED = window.ExplainData;
      if (ED && typeof ED.numlineSteps === "function" && window.ExplainAnim) window.ExplainAnim.open(ED.numlineSteps(live.q));
    });
    // 数轴比屏幕宽时，把它滚到恐龙那儿
    var lineEl = view.querySelector(".nl-line");
    var hereEl = view.querySelector(".nl-tick.is-here");
    if (lineEl && hereEl && lineEl.scrollWidth > lineEl.clientWidth && lineEl.clientWidth > 0) {
      lineEl.scrollLeft = Math.max(0, (hereEl.offsetLeft || 0) - lineEl.clientWidth / 2 + 20);
    }
    var next = view.querySelector("#nlNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live.i + 1 < live.qs.length) {
        live.i += 1; live.q = live.qs[live.i]; live.phase = "ask"; live.wrongAt = null;
        live.pickedOk = null; live.firstWrong = false; live.attempted = false;
        renderQ();
      } else finish();
    });
  }

  function succeed() {
    var q = live.q;
    live.phase = "done";
    live.pickedOk = true;
    live.wrongAt = null;
    var r = rec();
    r.right += 1; live.right += 1;
    if (S.recordAnswer) S.recordAnswer("math", true, true);
    if (S.addXP) S.addXP(1);
    if (q.review) clearMiss(q);
    if (!live.firstWrong) {
      var just = noteOk(q.level, q.kind);
      if (just && App && App.toast) App.toast("✨ 「" + q.kname + "」会了！");
    }
    save();
    if (window.SFX) SFX.win();
    renderQ();
  }

  function failOnce() {
    var r = rec();
    r.wrong += 1;
    live.wrong += 1;
    live.firstWrong = true;
    live.attempted = true;
    if (S.recordAnswer) S.recordAnswer("math", false);
    noteMiss(live.q);
    save();
    if (window.SFX) SFX.click();
  }

  function pickTick(v) {
    if (!live || live.phase !== "ask") return;
    var q = live.q;
    if (v === q.ans) { succeed(); return; }
    failOnce();
    live.wrongAt = v;
    renderQ();
  }

  function pickOpt(i) {
    if (!live || live.phase !== "ask") return;
    var q = live.q, o = q.opts && q.opts[i];
    if (!o) return;
    if (o.right) { succeed(); return; }
    failOnce();
    live.wrongAt = null;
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
    var clean = live.wrong === 0;
    view.innerHTML =
      '<div class="view"><div class="card pk-win">' +
        '<div class="pk-win-t">' + (clean ? "🎉 一次都没点错！" : "🏁 这一轮做完了") + "</div>" +
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题 · 点错 " + live.wrong + " 次<br>" +
          "会了 " + masteredCount(L.id) + " / " + kindsFor(L.id).length + " 类" +
          (r.wb.length ? " · 错题本还有 " + r.wb.length + " 道" : " · 错题本清空了 🎉") + "</div>" +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="nlAgain">再来一轮 ▶</button>' +
        (window.Express ? window.Express.linkHTML("numline") : "") +
        '<button class="btn ghost block" id="nlHome" style="margin-top:8px">换一档</button>' +
      "</div></div>";
    var a = view.querySelector("#nlAgain");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var h = view.querySelector("#nlHome");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast("做完了 +" + award + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _kinds: KINDS, _kindsFor: kindsFor, _kindById: kindById,
    _okNeed: OK_NEED, _wbMax: WB_MAX,
    _make: makeQ, _build: build, _ticks: ticksOf,
    _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _miss: noteMiss, _clearMiss: clearMiss, _buildRound: buildRound,
    _live: function () { return live; },
    _pickTick: pickTick, _pickOpt: pickOpt, _finish: finish
  };
  if (typeof window !== "undefined") window.NumLine = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
