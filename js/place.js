/* ===== 打包成十：十个一装成一笼（v79）=====
 * 教的是一年级下学期到二年级最抽象的那件事：位值。
 *   - 「47 只散着放，能装成几笼？」→ 孩子猜 4 笼 7 只，再看着恐龙真的十个十个飞进笼子
 *   - 「2 个百笼 + 6 个十笼 + 8 只散的，一共几只？」→ 反着读回来：268 不是 286，也不是 2068
 *
 * 为什么这样设计：
 *   - 先猜后验：先让孩子说"几笼几只"，再播放打包 —— 猜错也有东西可看，比单纯做题有反馈
 *   - 两位数练"分"，三位数练"合"：一个技能的两个方向，避免只会一种
 *   - 不扣分、不计时：位值靠反复操作建立，不靠惩罚
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); }

  /* ---------- 两档 ---------- */
  var LEVELS = [
    { id: 1, name: "两位数", sub: "47 只，能装成几笼几只？", count: 6, lo: 10, hi: 99 },
    { id: 2, name: "三位数", sub: "几个百、几个十、几个一，一共多少？", count: 5, lo: 100, hi: 999 }
  ];
  var TEN = 10, HUNDRED = 100;

  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.place || typeof s.place !== "object") s.place = { right: 0, wrong: 0, done: {} };
    if (!s.place.done || typeof s.place.done !== "object") s.place.done = {};
    if (typeof s.place.right !== "number") s.place.right = 0;
    if (typeof s.place.wrong !== "number") s.place.wrong = 0;
    return s.place;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 拆数：这是整个玩法的核心 ---------- */
  function split(n) {
    n = Math.max(0, Math.floor(n));
    return { h: Math.floor(n / HUNDRED), t: Math.floor((n % HUNDRED) / TEN), o: n % TEN };
  }
  function join(h, t, o) { return h * HUNDRED + t * TEN + o; }

  /* ---------- 出题 ----------
   * 两位数：给数量，问"几笼几只"（分）
   * 三位数：给"几个百几个十几个一"，问总数（合）
   */
  function makeQ(level, rnd) {
    var L = levelOf(level);
    rnd = rnd || Math.random;
    if (L.id === 1) {
      var n = ri(rnd, L.lo, L.hi);
      var s1 = split(n);
      var right = { h: 0, t: s1.t, o: s1.o };
      return {
        kind: "pack", n: n, right: right,
        ask: "有 " + n + " 只散养的小恐龙，十个一笼，能装满几笼、还剩几只？",
        ok: "其实 " + n + " = " + s1.t + " 个十 + " + s1.o + " 个一",
        opts: optsFor(right, n, 1, rnd)
      };
    }
    var m = ri(rnd, L.lo, L.hi);
    var s2 = split(m);
    // 三位数：给"几个百几个十几个一"，反着读回总数
    return {
      kind: "read", n: m, right: s2,
      ask: "这边有 " + s2.h + " 个百笼、" + s2.t + " 个十笼、" + s2.o + " 只散的 —— 一共多少只？",
      ok: s2.h + " 个百 + " + s2.t + " 个十 + " + s2.o + " 个一 = " + m,
      opts: numOpts(m, rnd)
    };
  }

  /* 两位数题的四个选项：都是"X 笼 Y 只"，只有一个对 */
  function optsFor(right, n, level, rnd) {
    var t = right.t, o = right.o;
    var cand = [
      { t: t, o: o },                                       // 对
      { t: t - 1 >= 0 ? t - 1 : t + 1, o: o },              // 少一笼
      { t: t + 1, o: o },                                   // 多一笼
      { t: t, o: Math.max(0, o - 1) === o ? o + 1 : Math.max(0, o - 1) } // 剩的差一只
    ];
    // 去掉重复的，保证四个不一样
    var seen = {}, out = [];
    cand.forEach(function (c) {
      var k = c.t + "|" + c.o;
      if (seen[k] || c.t < 0 || c.o < 0 || c.o > 9) return;
      seen[k] = 1;
      out.push(c);
    });
    var extra = 1;
    while (out.length < 4) {
      var c2 = { t: t + extra, o: (o + extra) % 10 };
      var k2 = c2.t + "|" + c2.o;
      if (!seen[k2] && c2.t >= 0) { seen[k2] = 1; out.push(c2); }
      extra += 1;
      if (extra > 40) break;
    }
    out = shuffle(out, rnd);
    if (out.length > 4) out = out.slice(0, 4);
    return out.map(function (c) {
      return { label: c.t + " 笼 " + c.o + " 只", val: c.t + "|" + c.o, right: (c.t === t && c.o === o) };
    });
  }

  /* 三位数题的四个选项：都是数字，只一个对 */
  function numOpts(n, rnd) {
    var s = split(n);
    var cands = [
      n,
      join(s.t, s.h, s.o),                 // 百十写反：268 → 628 的错法
      join(s.h, s.o, s.t),                 // 十个写反：268 → 286
      n * 10,
      n + TEN,
      n - TEN,
      n + 1,
      n + HUNDRED
    ];
    var seen = {}, out = [];
    cands.forEach(function (v) {
      if (!(v > 0) || v > 5000) return;
      var k = String(v);
      if (seen[k]) return;
      seen[k] = 1;
      out.push(v);
    });
    // 万一去重后不够四个，继续补（不能少于四个选项，否则题目不成立）
    var more = 2;
    while (out.length < 4 && more < 60) {
      var v2 = n + more * 11;
      if (v2 > 0 && !seen[String(v2)]) { seen[String(v2)] = 1; out.push(v2); }
      more += 1;
    }
    out = shuffle(out, rnd).slice(0, 4);
    if (out.indexOf(n) === -1) out[0] = n;      // 正确答案必须在里面
    return shuffle(out, rnd).map(function (v) {
      return { label: String(v), val: String(v), right: v === n };
    });
  }

  function shuffle(a, rnd) {
    var x = a.slice(), r = rnd || Math.random;
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  /* ---------- 一局的临时状态（不写存档） ---------- */
  var live = null;

  function start(levelId) {
    var L = levelOf(levelId);
    live = { level: L.id, qs: [], i: 0, right: 0, wrong: 0, phase: "ask", q: null, picked: null, stars: 0 };
    for (var k = 0; k < L.count; k++) live.qs.push(makeQ(L.id));
    ask();
  }

  function ask() {
    if (!live) start(1);
    live.phase = "ask";
    live.picked = null;
    live.q = live.qs[live.i];
    renderQuestion();
  }

  /* ---------- 界面 ---------- */
  function render() {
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
          '<div class="sub" style="font-size:11px">答对 <b style="color:var(--gold)">' + r.right + "</b> 题 · 答错 " + r.wrong + " 题</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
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
        '<div class="pk-ask">' + esc(q.ask) + "</div>" +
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
        (live.pickedOk ? '<div class="pk-msg good">🎉 答对了！</div>'
                       : '<div class="pk-msg bad">差一点 —— 正确答案是「' + esc(rightLabel(q)) + "」</div>") +
        '<button class="btn green block" id="pkNext">' + (live.i + 1 < live.qs.length ? "下一题 ▶" : "看看结果 ▶") + "</button>" +
      "</div>";
    }

    view.innerHTML = '<div class="view">' + head + body +
      '<div class="sub" style="font-size:10px;text-align:center">答对 ' + r.right + " · 答错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".pk-opt"), function (el) {
      el.addEventListener("click", function () {
        if (live.phase !== "ask") return;
        var idx = parseInt(el.getAttribute("data-idx"), 10);
        answer(idx);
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

  /* 打包的实际画面：一笼一笼地摊开，散的单独放 */
  function visHTML(q) {
    var s = split(q.n);
    var out = "";
    if (s.h > 0) {
      out += '<div class="pk-row"><i class="pk-tag">百箱 ×' + s.h + "</i>" +
        repeat('<span class="pk-box big">💯</span>', Math.min(s.h, 9)) + "</div>";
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
    if (ok) { r.right += 1; live.right += 1; if (S.addXP) S.addXP(1); if (window.SFX) SFX.win(); }
    else { r.wrong += 1; live.wrong += 1; if (window.SFX) SFX.click(); }
    save();
    renderQuestion();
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
        '<div class="pk-win-s">答对 ' + live.right + " / " + live.qs.length + " 题" +
          (all ? "<br>你这轮把「" + esc(L.name) + "」全算对了" : "") + "</div>" +
        '<div class="pk-award">+' + award + " ⭐</div>" +
        '<button class="btn green block" id="pkAgain">再来一轮 ▶</button>' +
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
    _levels: LEVELS,
    _split: split, _join: join,
    _make: makeQ,
    _optsFor: optsFor, _numOpts: numOpts,
    _rec: rec,
    _live: function () { return live; },
    _answer: answer, _finish: finish, _rightLabel: rightLabel
  };
  if (typeof window !== "undefined") window.Place = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
