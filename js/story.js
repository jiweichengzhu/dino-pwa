/* ===== 故事算术：先把话听成算式，再算出来（v79）=====
 * 教的是小学数学真正的那个坎：应用题。
 * 孩子算得对却做错应用题，几乎都不是不会加，是不会把"又来了 / 飞走了"翻译成 + 和 −。
 * 所以这关分两步：
 *   第一步 选算式（3 + 4 还是 4 − 3？）
 *   第二步 才算答案
 * 两步都对了才算这一题对；第一步错了会提示"再读一遍：又来了，还是走了？"。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); }

  var LEVELS = [
    { id: 1, name: "20 以内", count: 6, hi: 20 },
    { id: 2, name: "100 以内", count: 5, hi: 100 }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 故事模板 ----------
   * op 决定问法；main 是主体（恐龙/蛋/鱼…），unit 是量词
   */
  var TEMPLATES = [
    { op: "+", emoji: "🦕", text: function (a, b) { return "河边有 " + a + " 只小恐龙在喝水，又来了 " + b + " 只。"; }, ask: "现在河边一共有几只？", unit: "只" },
    { op: "+", emoji: "🦖", text: function (a, b) { return "草坡上有 " + a + " 只三角龙，又跑来 " + b + " 只。"; }, ask: "草坡上一共有几只？", unit: "只" },
    { op: "+", emoji: "🦅", text: function (a, b) { return "石头上停着 " + a + " 只翼龙，又飞来 " + b + " 只。"; }, ask: "现在石头上一共有几只？", unit: "只" },
    { op: "+", emoji: "🥚", text: function (a, b) { return "窝里有 " + a + " 颗蛋，妈妈又下了 " + b + " 颗。"; }, ask: "窝里一共有几颗蛋？", unit: "颗" },
    { op: "-", emoji: "🦅", text: function (a, b) { return "树上停着 " + a + " 只翼龙，飞走了 " + b + " 只。"; }, ask: "树上还剩几只？", unit: "只" },
    { op: "-", emoji: "🐟", text: function (a, b) { return "池塘里有 " + a + " 条鱼，霸王龙抓走了 " + b + " 条。"; }, ask: "池塘里还剩几条？", unit: "条" },
    { op: "-", emoji: "🌿", text: function (a, b) { return "妈妈带回来 " + a + " 片叶子，小恐龙吃掉了 " + b + " 片。"; }, ask: "还剩几片叶子？", unit: "片" },
    { op: "-", emoji: "🥚", text: function (a, b) { return "窝里有 " + a + " 颗蛋，孵出来了 " + b + " 只。"; }, ask: "还有几颗蛋没孵出来？", unit: "颗" },
    { op: "-", emoji: "🦕", text: function (a, b) { return "队伍里有 " + a + " 只小恐龙，走了 " + b + " 只。"; }, ask: "队伍里还剩几只？", unit: "只" }
  ];

  /* ---------- 出题 ---------- */
  function makeQ(level, rnd) {
    var L = levelOf(level);
    rnd = rnd || Math.random;
    var tpl = TEMPLATES[Math.floor(rnd() * TEMPLATES.length) % TEMPLATES.length];
    var a, b;
    if (tpl.op === "+") {
      a = ri(rnd, 2, Math.max(2, Math.floor(L.hi * 0.7)));
      b = ri(rnd, 1, Math.max(1, Math.min(L.hi - a, Math.floor(L.hi * 0.5))));
    } else {
      a = ri(rnd, 4, Math.max(4, Math.floor(L.hi * 0.8)));
      b = ri(rnd, 1, Math.max(1, Math.min(a - 1, Math.floor(L.hi * 0.5))));
    }
    var ans = tpl.op === "+" ? a + b : a - b;
    var sym = tpl.op === "+" ? "+" : "−";       // 显示用的符号（减号用真减号 −，不要 ASCII 的 -）
    return {
      op: tpl.op, sym: sym, a: a, b: b, ans: ans, unit: tpl.unit, emoji: tpl.emoji,
      text: tpl.text(a, b), ask: tpl.ask,
      eqRight: a + " " + sym + " " + b,
      eqOpts: eqOpts(a, b, sym, rnd),
      numOpts: numOpts(ans, rnd)
    };
  }

  /* 第一步：四个算式，只有一个和故事对得上 */
  function eqOpts(a, b, sym, rnd) {
    // sym 是显示用的符号：+ 或 −（U+2212）
    var right = a + " " + sym + " " + b;
    var flip = sym === "+" ? "−" : "+";
    var list = [{ v: right, right: true }];
    if (sym === "+") {
      // 加法不能拿"b + a"当干扰项：交换了顺序，值一样，孩子没错
      list.push({ v: a + " " + flip + " " + b, right: false });       // 运算反了（该加却减）
      list.push({ v: (a + 1) + " " + sym + " " + b, right: false });  // 抄错一个数
      list.push({ v: a + " " + sym + " " + (b + 1), right: false });  // 另一个数抄错
    } else {
      list.push({ v: a + " " + flip + " " + b, right: false });       // 运算反了（该减却加）
      list.push({ v: a + " " + sym + " " + (b + 1), right: false });  // 多减了 1
      if (a - (b - 1) >= 0) list.push({ v: a + " " + sym + " " + (b - 1), right: false }); // 少减了 1
    }
    var seen = {}, out = [];
    list.forEach(function (o) {
      if (seen[o.v]) return;
      seen[o.v] = 1;
      out.push(o);
    });
    return shuffle(out, rnd);
  }

  function numOpts(ans, rnd) {
    var cand = [ans, ans + 1, Math.max(0, ans - 1), ans + 10, Math.max(0, ans - 10), ans + 2];
    var seen = {}, out = [];
    cand.forEach(function (v) {
      if (v < 0 || seen[v]) return;
      seen[v] = 1;
      out.push(v);
    });
    out = shuffle(out, rnd).slice(0, 4);
    if (out.indexOf(ans) === -1) out[0] = ans;
    return shuffle(out, rnd).map(function (v) { return { v: v, right: v === ans }; });
  }

  function shuffle(a, rnd) {
    var x = a.slice(), r = rnd || Math.random;
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.story || typeof s.story !== "object") s.story = { right: 0, wrong: 0, eqMiss: 0, done: {} };
    if (!s.story.done || typeof s.story.done !== "object") s.story.done = {};
    if (typeof s.story.right !== "number") s.story.right = 0;
    if (typeof s.story.wrong !== "number") s.story.wrong = 0;
    if (typeof s.story.eqMiss !== "number") s.story.eqMiss = 0;
    return s.story;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 一局 ---------- */
  var live = null;

  function start(levelId) {
    var L = levelOf(levelId);
    live = { level: L.id, qs: [], i: 0, right: 0, step: "eq", q: null, pickedOk: null };
    for (var k = 0; k < L.count; k++) live.qs.push(makeQ(L.id));
    live.q = live.qs[0];
    live.step = "eq";
    renderQ();
  }

  function render() {
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + (L.id === 1 ? "🌱" : "🌳") + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>先选算式，再算答案</span></div>" +
        "<u>" + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>📖 故事算术</h2>" +
          '<div class="sub">把一句话听成一个算式</div>' +
          '<div class="sub" style="font-size:11px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · " +
            (r.eqMiss ? "算式选错 " + r.eqMiss + " 次" : "还没选错过算式") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">「又来了」是加，「飞走了」是减 —— 先想清楚再动笔</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  function storyCard(q) {
    return '<div class="card st-story">' +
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
        (live.pickedOk ? '<div class="pk-msg good">🎉 两步都对了！</div>'
                       : '<div class="pk-msg bad">答案是 ' + q.ans + "，" + esc(q.unit) + "</div>") +
        '<button class="btn green block" id="stNext">' + (live.i + 1 < live.qs.length ? "下一题 ▶" : "看看结果 ▶") + "</button>" +
      "</div>";
    }

    var r = rec();
    view.innerHTML = '<div class="view">' + head + storyCard(q) + body +
      '<div class="sub" style="font-size:10px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".pk-opt"), function (el) {
      el.addEventListener("click", function () {
        var i = parseInt(el.getAttribute("data-i"), 10);
        if (live.step === "eq") pickEq(i);
        else if (live.step === "ans") pickAns(i);
      });
    });
    var next = view.querySelector("#stNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live.i + 1 < live.qs.length) { live.i += 1; live.q = live.qs[live.i]; live.step = "eq"; live.pickedOk = null; renderQ(); }
      else finish();
    });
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
    // 选错算式：记一次，提示"再读一遍"，停在原地
    var r = rec();
    r.eqMiss += 1;
    save();
    if (window.SFX) SFX.click();
    var view = $("view");
    var box = view && view.querySelector(".st-opts");
    if (box && box.parentNode) {
      var tip = document.createElement("div");
      tip.className = "st-wrong";
      tip.textContent = q.op === "+"
        ? "再读一遍：这里的东西变多了（又来了 / 又飞来 / 又下了），是加还是减？"
        : "再读一遍：这里的东西变少了（飞走了 / 抓走了 / 吃掉了），是加还是减？";
      box.parentNode.appendChild(tip);
    }
  }

  function pickAns(idx) {
    if (!live || live.step !== "ans") return;
    var q = live.q, o = q.numOpts[idx];
    if (!o) return;
    var ok = !!o.right;
    live.step = "done";
    live.pickedOk = ok;
    var r = rec();
    if (ok) { r.right += 1; live.right += 1; if (S.addXP) S.addXP(1); if (window.SFX) SFX.win(); }
    else { r.wrong += 1; if (window.SFX) SFX.click(); }
    save();
    renderQ();
  }

  function finish() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var award = first ? 3 : 1;
    if (S.state) S.state.stars = (S.state.stars || 0) + award;
    if (S.addXP) S.addXP(award * 2);
    save();
    var view = $("view");
    if (!view) return;
    var all = live.right === live.qs.length;
    view.innerHTML =
      '<div class="view"><div class="card pk-win">' +
        '<div class="pk-win-t">' + (all ? "🎉 全对！" : "🏁 这一轮做完了") + "</div>" +
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题</div>" +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="stAgain">再来一轮 ▶</button>' +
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
    _levels: LEVELS, _templates: TEMPLATES,
    _make: makeQ, _eqOpts: eqOpts, _numOpts: numOpts,
    _rec: rec,
    _live: function () { return live; },
    _pickEq: pickEq, _pickAns: pickAns, _finish: finish
  };
  if (typeof window !== "undefined") window.StoryMath = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
