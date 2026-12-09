/* ===== 数轴跳跃：加就是往前跳，减就是往回跳（v79）=====
 * 教的是加减法的"几何意义"：数不只是多少，还是位置；加不是"变多"，是"往右走 n 格"。
 *   - 恐龙站在数轴上，题面「从 7 出发，往前跳 5 格」，孩子直接点数轴上的落点
 *   - 点对了恐龙真的跳过去；点错了把正确位置亮出来，再问一次
 * 为什么用点数而不是输入：一年级的孩子在数轴上"数格子"是手部动作，点刻度最接近真实操作。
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
    { id: 1, name: "0 到 20", count: 6, max: 20, stride: 1 },
    { id: 2, name: "0 到 100", count: 5, max: 100, stride: 10 }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 出题 ---------- */
  function makeQ(level, rnd) {
    var L = levelOf(level);
    rnd = rnd || Math.random;
    var st = L.stride;
    var lo = 0, hi = L.max;
    // 步长：20 以内 1~6；100 以内 10~40
    var stepMax = L.id === 1 ? 6 : 4;
    var stepN = ri(rnd, L.id === 1 ? 1 : 1, stepMax);
    var step = stepN * st;
    var op = rnd() < 0.55 ? "+" : "−";
    // 起点必须落在刻度上，而且跳完不能跑出数轴
    var start;
    if (op === "+") start = ri(rnd, 0, Math.max(0, Math.round((hi - step) / st))) * st;
    else start = ri(rnd, 1, Math.round(hi / st)) * st;
    if (op === "+" && start + step > hi) start = hi - step;
    if (op === "−" && start - step < lo) start = step;
    var ans = op === "+" ? start + step : start - step;
    ans = Math.max(lo, Math.min(hi, ans));
    var ticks = [];
    for (var v = lo; v <= hi; v += st) ticks.push(v);
    return {
      start: start, step: step, op: op, ans: ans, ticks: ticks, max: hi, stride: st,
      ask: "🦕 站在 " + start + " 上，要" + (op === "+" ? "往前" : "往回") + "跳 " + step + " 格 —— 它会落在哪？",
      hint: op === "+"
        ? "往前跳就是往右走 " + step + " 格：" + start + " → " + ans
        : "往回跳就是往左走 " + step + " 格：" + start + " → " + ans,
      eq: start + " " + (op === "+" ? "+" : "−") + " " + step + " = " + ans
    };
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.numline || typeof s.numline !== "object") s.numline = { right: 0, wrong: 0, done: {} };
    if (!s.numline.done || typeof s.numline.done !== "object") s.numline.done = {};
    if (typeof s.numline.right !== "number") s.numline.right = 0;
    if (typeof s.numline.wrong !== "number") s.numline.wrong = 0;
    return s.numline;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 一局 ---------- */
  var live = null;

  function start(levelId) {
    var L = levelOf(levelId);
    live = { level: L.id, qs: [], i: 0, right: 0, wrong: 0, phase: "ask", q: null, wrongAt: null };
    for (var k = 0; k < L.count; k++) live.qs.push(makeQ(L.id));
    live.q = live.qs[0];
    live.phase = "ask";
    renderQ();
  }

  function render() {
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
          '<div class="sub" style="font-size:11px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · 答错 " + r.wrong + " 题</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">眼睛跟着格子数，比在脑子里硬算更容易对</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  function lineHTML(q, at, opts) {
    opts = opts || {};
    var out = '<div class="nl-line">';
    q.ticks.forEach(function (v) {
      var cls = "nl-tick";
      if (opts.correctAt !== undefined && v === opts.correctAt) cls += " is-right";
      if (opts.wrongAt !== undefined && v === opts.wrongAt) cls += " is-wrong";
      if (v === at) cls += " is-here";
      out += '<button class="' + cls + '" data-v="' + v + '">' +
        '<i>' + (v === at ? "🦕" : "") + "</i><b>" + v + "</b></button>";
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
      '<div class="pk-ask">' + esc(q.ask) + "</div></div>";

    var at = live.phase === "done" ? q.ans : q.start;
    var line = '<div class="card nl-card">' +
      lineHTML(q, at, live.phase === "done"
        ? { correctAt: q.ans, wrongAt: live.wrongAt }
        : (live.wrongAt !== null ? { wrongAt: live.wrongAt } : {})) +
      (live.phase === "done"
        ? '<div class="nl-eq">' + esc(q.eq) + "</div>" +
          '<div class="pk-msg ' + (live.pickedOk ? "good" : "bad") + '">' +
          (live.pickedOk ? "🎉 落对了！" : "差一点 —— " ) + esc(q.hint) + "</div>" +
          '<button class="btn green block" id="nlNext">' + (live.i + 1 < live.qs.length ? "下一题 ▶" : "看看结果 ▶") + "</button>"
        : '<div class="sub" style="font-size:10px;text-align:center">点一下它会落到的格子</div>') +
    "</div>";

    view.innerHTML = '<div class="view">' + head + line +
      '<div class="sub" style="font-size:10px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".nl-tick"), function (el) {
      el.addEventListener("click", function () {
        if (live.phase !== "ask") return;
        pick(parseInt(el.getAttribute("data-v"), 10));
      });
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
        live.i += 1; live.q = live.qs[live.i]; live.phase = "ask"; live.wrongAt = null; live.pickedOk = null;
        renderQ();
      } else finish();
    });
  }

  function pick(v) {
    if (!live || live.phase !== "ask") return;
    var q = live.q;
    var r = rec();
    if (v === q.ans) {
      live.phase = "done";
      live.pickedOk = true;
      live.wrongAt = null;
      r.right += 1; live.right += 1;
      if (S.addXP) S.addXP(1);
      save();
      if (window.SFX) SFX.win();
      renderQ();
      return;
    }
    // 点错了：记一次，把正确位置亮出来，仍然要点对才往下走
    r.wrong += 1;
    save();
    live.wrongAt = v;
    if (window.SFX) SFX.click();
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
    var all = live.wrong === 0;
    view.innerHTML =
      '<div class="view"><div class="card pk-win">' +
        '<div class="pk-win-t">' + (all ? "🎉 一次都没点错！" : "🏁 这一轮做完了") + "</div>" +
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题 · 点错 " + live.wrong + " 次</div>" +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="nlAgain">再来一轮 ▶</button>' +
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
    _levels: LEVELS,
    _make: makeQ,
    _rec: rec,
    _live: function () { return live; },
    _pick: pick, _finish: finish
  };
  if (typeof window !== "undefined") window.NumLine = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
