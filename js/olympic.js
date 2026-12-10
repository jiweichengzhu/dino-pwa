/* ===== 恐龙运动会（v47）=====
 * 玩法：给两只恐龙、一项比赛，孩子先猜谁赢，再按规则算出结果验证。
 *
 * 三项比赛用同一组数据（体长 / 体重 / 腿高）按三种不同方式比较：
 *   💪 拔河  → 只看体重           （单个属性，越大越赢）
 *   🏃 赛跑  → 只看腿高           （换一个属性，结论可能反过来）
 *   🦘 跳远  → 腿高 ÷ 体重        （两个属性一起看，开始比"比例"）
 * 目的不是学知识，是让"体长"这个最显眼的数字不再是唯一依据。
 *
 * 设计红线：
 *   - 规则在猜之前就写在屏幕上：能推算，才算"可被想明白"
 *   - 猜错不扣分、不扣星星，只解释为什么
 *   - 同一场永远是同一对恐龙（按场次散列选），可以回头再想一次
 *   - 星星只奖励「第一次猜对某项目」和「累计猜对 12 场」，不按次刷
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function D() { return (typeof window !== "undefined" && window.DATA) ? window.DATA : null; }
  function STATS() {
    var A = (typeof window !== "undefined" && window.OlympicStats) ? window.OlympicStats : null;
    return (A && A.STATS) || {};
  }

  /* ---------- 数字格式 ---------- */
  function fmtMass(t) {
    if (t >= 1) return (Math.round(t * 10) / 10) + " 吨";
    if (t >= 0.001) return Math.round(t * 1000) + " 千克";
    return Math.max(1, Math.round(t * 1000000)) + " 克";
  }
  function fmtLen(m) {
    if (m >= 1) return (Math.round(m * 10) / 10) + " 米";
    return Math.round(m * 100) + " 厘米";
  }
  function fmtScore(v) { return String(Math.round(v)); }

  /* ---------- 三项比赛 ----------
   * score 越大代表这一项越强；三个 score 都不是"真实世界纪录"，
   * 只是把体型换算成同一把尺子，方便比较。
   */
  var EVENTS = [
    {
      k: "tug", ico: "💪", name: "拔河对决",
      rule: "体重越大，脚底越稳 —— 这一项只看体重。",
      stageHint: "💪 两只面对面拉绳，重的那边把对方一步步拽过去",
      score: function (s) { return s.mass; },
      bar: function (v) { return Math.min(100, v / 40 * 100); },
      gauge: function (s) { return fmtMass(s.mass); },
      why: function (w, l) {
        return w.name + " 体重约 " + fmtMass(w.s.mass) + "，" + l.name + " 只有约 " + fmtMass(l.s.mass) +
          "。拔河比的是谁站得更稳，重的这一边把对方向前拽。";
      }
    },
    {
      k: "run", ico: "🏃", name: "百米赛跑",
      rule: "腿越长，一步跨得越大 —— 这一项只看腿高。",
      stageHint: "🏃 从起跑线冲向终点旗，腿越长跑得越远、到得越早",
      score: function (s) { return Math.sqrt(Math.max(0.05, s.leg)); },
      bar: function (v) { return Math.min(100, v / 2.6 * 100); },
      gauge: function (s) { return "腿高约 " + fmtLen(s.leg); },
      why: function (w, l) {
        return w.name + " 腿高约 " + fmtLen(w.s.leg) + "，" + l.name + " 腿高约 " + fmtLen(l.s.leg) +
          "。腿越长摆得越开，同样几步就能跑完。";
      }
    },
    {
      k: "jump", ico: "🦘", name: "立定跳远",
      rule: "腿要高，身体要轻 —— 两个一起看：腿高 ÷ 体重。",
      stageHint: "🦘 蹲下、腾空、落地 —— 落在哪里就是跳了多远",
      score: function (s) { return s.leg / Math.cbrt(Math.max(0.0005, s.mass)); },
      bar: function (v) { return Math.min(100, v / 3.2 * 100); },
      gauge: function (s) { return "腿高 " + fmtLen(s.leg) + " · 体重 " + fmtMass(s.mass); },
      why: function (w, l) {
        return w.name + " 腿高 " + fmtLen(w.s.leg) + "、体重 " + fmtMass(w.s.mass) + "；" +
          l.name + " 腿高 " + fmtLen(l.s.leg) + "、体重 " + fmtMass(l.s.mass) +
          "。跳远既要腿长又要轻，把两个数放在一起比，赢的是 " + w.name + "。";
      }
    }
  ];

  function eventOf(k) {
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].k === k) return EVENTS[i];
    return EVENTS[0];
  }
  function nameOf(id) {
    var d = D();
    if (d && d.SPECIES && d.SPECIES[id]) return d.SPECIES[id].name;
    return id;
  }
  function tierOf(id) {
    var d = D();
    if (d && d.SPECIES && d.SPECIES[id]) return d.SPECIES[id].tier || 1;
    return 1;
  }

  /* ---------- 确定性随机（同一场次永远同一对） ---------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 挑一对选手：
   *   - 分数差要在 1.15~4 倍之间（太接近看不出来，太悬殊没得猜）
   *   - 显示出来的两个数值必须不同（否则文字自相矛盾）
   *   - 单数场偏爱"身体更长的反而输"，双数场偏爱"身体更长的赢"，
   *     这样孩子会发现：体长不是答案，项目规则才是。
   */
  function pairFor(round) {
    var st = STATS();
    var ev = EVENTS[((round % EVENTS.length) + EVENTS.length) % EVENTS.length];
    var ids = Object.keys(st).sort();
    var like = (round % 2 === 1);   // 单数场：反直觉
    var pre = [], all = [];
    for (var i = 0; i < ids.length; i++) {
      for (var j = i + 1; j < ids.length; j++) {
        var a = ids[i], b = ids[j];
        var sa = ev.score(st[a]), sb = ev.score(st[b]);
        if (!(sa > 0) || !(sb > 0)) continue;
        var r = sa > sb ? sa / sb : sb / sa;
        if (r < 1.15 || r > 4) continue;
        if (ev.gauge(st[a]) === ev.gauge(st[b])) continue;
        var pair = [a, b];
        all.push(pair);
        var longerWins = (st[a].len >= st[b].len) === (sa >= sb);
        if (longerWins !== like) pre.push(pair);
      }
    }
    var pool = pre.length ? pre : all;
    if (!pool.length) return null;
    var rnd = mulberry32((round + 1) * 2654435761);
    return pool[Math.floor(rnd() * pool.length) % pool.length];
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.olympic || typeof s.olympic !== "object") {
      s.olympic = { round: 0, right: 0, wrong: 0, seen: {}, milestone: false };
    }
    var o = s.olympic;
    if (!o.seen || typeof o.seen !== "object") o.seen = {};
    if (typeof o.round !== "number") o.round = 0;
    if (typeof o.right !== "number") o.right = 0;
    if (typeof o.wrong !== "number") o.wrong = 0;
    return o;
  }
  function save() { if (S.save) S.save(); }

  /* 本次停留页面里的临时状态（不写存档：刷新后可以重新猜一次） */
  var live = { round: null, guess: null, revealed: false, timer: null };

  function sides() {
    var o = rec();
    var pair = pairFor(o.round);
    if (!pair) return null;
    var st = STATS();
    var ev = EVENTS[((o.round % EVENTS.length) + EVENTS.length) % EVENTS.length];
    return {
      ev: ev,
      a: { id: pair[0], name: nameOf(pair[0]), s: st[pair[0]], tier: tierOf(pair[0]) },
      b: { id: pair[1], name: nameOf(pair[1]), s: st[pair[1]], tier: tierOf(pair[1]) }
    };
  }

  function winnerOf(x) {
    var sa = x.ev.score(x.a.s), sb = x.ev.score(x.b.s);
    return sa >= sb ? { side: 0, sa: sa, sb: sb } : { side: 1, sa: sa, sb: sb };
  }

  /* ---------- 界面 ---------- */
  function sideHTML(x, which) {
    var c = which === 0 ? x.a : x.b;
    return '<div class="ol-side" data-side="' + which + '">' +
      '<div class="ol-dino" id="olDino' + which + '"></div>' +
      '<div class="ol-name">' + esc(c.name) + "</div>" +
      '<div class="ol-stats">' +
        "<div><span>体长</span><b>约 " + esc(fmtLen(c.s.len)) + "</b></div>" +
        "<div><span>体重</span><b>约 " + esc(fmtMass(c.s.mass)) + "</b></div>" +
        "<div><span>腿高</span><b>约 " + esc(fmtLen(c.s.leg)) + "</b></div>" +
      "</div></div>";
  }

  function render() {
    var view = $("view");
    if (!view) return;
    var o = rec();
    var x = sides();
    if (!x) { view.innerHTML = '<div class="view"><div class="card">运动会暂时没有可用选手</div></div>'; return; }
    live.round = o.round;
    live.guess = null;
    live.revealed = false;
    if (live.timer) { clearTimeout(live.timer); live.timer = null; }

    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🏆 恐龙运动会</h2>" +
          '<div class="sub">先猜谁会赢，再比赛验证 · 猜错也没关系</div>' +
          '<div class="sub" style="font-size:11px">第 <b style="color:var(--gold)">' + (o.round + 1) + "</b> 场 · 猜对 <b>" + o.right +
            "</b> 场 · 猜错 <b>" + o.wrong + "</b> 场</div>" +
        "</div>" +
        '<div class="card ol-event">' +
          '<div class="ol-ev-title">' + x.ev.ico + " " + esc(x.ev.name) + "</div>" +
          '<div class="ol-rule">规则：' + esc(x.ev.rule) + "</div>" +
        "</div>" +
        '<div class="ol-arena">' + sideHTML(x, 0) + '<div class="ol-vs">VS</div>' + sideHTML(x, 1) + "</div>" +
        '<div class="ol-stage-host" id="olStage"></div>' +
        '<div id="olAction"></div>' +
        '<div id="olResult"></div>' +
        '<div class="sub" style="font-size:10px;text-align:center;margin-top:10px">' +
          "体长/体重/腿高都是科普近似值，用来比大小，不是比赛纪录</div>" +
      "</div>";

    [0, 1].forEach(function (i) {
      var box = view.querySelector("#olDino" + i);
      var c = i === 0 ? x.a : x.b;
      if (box && window.Dino && window.Dino.mount) {
        try {
          var lk = lookOf(c);
          window.Dino.mount(box, { spec: c.id, tier: c.tier, stage: lk.stage, equip: lk.equip, interactive: false, animate: false, portrait: true });
        } catch (e) {}
      }
    });

    var act = view.querySelector("#olAction");
    if (act) {
      act.innerHTML =
        '<div class="ol-guess">' +
          '<button class="btn blue" id="olGuess0">👈 我猜左边赢</button>' +
          '<button class="btn orange" id="olGuess1">👉 我猜右边赢</button>' +
        "</div>";
      [0, 1].forEach(function (i) {
        var b = view.querySelector("#olGuess" + i);
        if (b) b.addEventListener("click", function () { guess(i); });
      });
    }
  }

  function guess(side) {
    if (live.revealed) return;
    var x = sides();
    if (!x) return;
    live.guess = side;
    live.revealed = true;
    var win = winnerOf(x);
    var right = side === win.side;
    var o = rec();

    /* 星星：第一次猜对某个项目 +2；累计猜对 12 场 +5（一次性） */
    var award = 0, msgs = [];
    if (right) {
      o.right += 1;
      if (!o.seen[x.ev.k]) {
        o.seen[x.ev.k] = true;
        award += 2;
        msgs.push("🌱 第一次猜对「" + x.ev.name + "」+2 ⭐");
      }
      if (!o.milestone && o.right >= 12) {
        o.milestone = true;
        award += 5;
        msgs.push("🎖️ 累计猜对 12 场 +5 ⭐");
      }
    } else {
      o.wrong += 1;
    }
    if (award) S.grantStars(award);
    if (award && S.addXP) S.addXP(award * 2);
    save();

    var act = $("olAction");
    if (act) act.innerHTML = "";

    /* 先播比赛动画，动画放完再揭晓结果 —— 让"结果"有个过程。
     * 着急的话点一下画面就直接出结果（孩子看完一遍常常不想再等）。 */
    playStage(x, win);
    if (window.SFX) SFX.click();
    if (live.timer) clearTimeout(live.timer);
    var shown = false;
    var myRound = live.round;   /* v101：记住这是第几场的动画，晚到的定时器不许污染下一场 */
    var doReveal = function () {
      if (shown) return;
      if (live.round !== myRound) return;
      shown = true;
      if (live.timer) { clearTimeout(live.timer); live.timer = null; }
      reveal(x, win, side, right, msgs);
    };
    var stageHost = $("olStage");
    var stageBox = stageHost && stageHost.querySelector ? stageHost.querySelector(".ol-stage") : null;
    // 内层也挂一次：测试桩不冒泡，真机上是双保险
    if (stageBox) stageBox.addEventListener("click", doReveal);
    if (stageHost) stageHost.addEventListener("click", doReveal);
    live.timer = setTimeout(doReveal, animMs(x.ev.k));
  }

  /* ---------- 比赛动画 ----------
   * 三个项目三种动法，全部用 CSS keyframes + 内联变量，不用 canvas：
   *   拔河：两只面对面拉，绳结被一步步拽向赢的一方，最后整体平移定住
   *   赛跑：两条跑道冲向终点旗，赢家先到；输家动画时长更长、停得更靠前
   *   跳远：蹲一下 → 抛物线腾空 → 落地，落点位置就是"跳了多远"
   * 时长都在 ANIM_MS 里，测试用 _animMs() 拿到同样的值。
   */
  var ANIM_MS = { tug: 2100, run: 2000, jump: 1900 };
  var REDUCED_MS = 450;
  function reduced() {
    try { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; }
    catch (e) { return false; }
  }
  function animMs(k) { return reduced() ? REDUCED_MS : (ANIM_MS[k] || 1800); }

  /* 运动会场上两边都是孩子自己养的恐龙：形象与装扮也跟着他挑的走（v103） */
  function lookOf(c) {
    var d = c && S.getDino ? S.getDino(c.id) : null;
    return {
      stage: d && S.shownStage ? S.shownStage(d) : 2,
      equip: (d && d.equip) || {}
    };
  }

  function mountIn(hostId, c) {
    var box = $(hostId);
    if (!box || !window.Dino || !window.Dino.mount) return;
    try {
      var lk = lookOf(c);
      window.Dino.mount(box, { spec: c.id, tier: c.tier, stage: lk.stage, equip: lk.equip, interactive: false, animate: false, portrait: true });
    } catch (e) {}
  }

  /* 赢家跑满、输家按分数比例落后，但至少差一截，肉眼要看得出来 */
  function reach(ev, a, b, weak) {
    var sa = ev.score(a), sb = ev.score(b);
    var big = Math.max(sa, sb) || 1;
    var f = (weak === 0 ? sa : sb) / big;
    return Math.round(56 + 26 * f);           // 56% ~ 82%
  }

  function stageHTML(x, win) {
    var ev = x.ev;
    var sa = ev.score(x.a.s), sb = ev.score(x.b.s);
    var big = Math.max(sa, sb) || 1;
    var toA = Math.round(56 + 26 * (sa / big));   // 落到 56%~82% 之间
    var toB = Math.round(56 + 26 * (sb / big));
    var cap = '<div class="ol-stage-cap">' + esc(ev.stageHint) + " · 点一下直接看结果</div>";
    if (ev.k === "tug") {
      return '<div class="ol-stage ol-stage-tug">' +
          '<div class="ol-midline"></div>' +
          '<div class="ol-tug-row">' +
            '<div class="ol-tug-dino"><div id="olFigA"></div></div>' +
            '<div class="ol-rope"><i class="ol-knot"></i></div>' +
            '<div class="ol-tug-dino ol-flip"><div id="olFigB"></div></div>' +
          "</div>" + cap + "</div>";
    }
    if (ev.k === "run") {
      return '<div class="ol-stage ol-stage-run">' +
          '<div class="ol-run-row"><b class="ol-tag">' + esc(x.a.name) + '</b>' +
            '<div class="ol-run-track"><i class="ol-finish"></i>' +
              '<div class="ol-runner" data-to="' + toA + '"><div id="olFigA"></div></div>' +
            "</div></div>" +
          '<div class="ol-run-row"><b class="ol-tag">' + esc(x.b.name) + '</b>' +
            '<div class="ol-run-track"><i class="ol-finish"></i>' +
              '<div class="ol-runner" data-to="' + toB + '"><div id="olFigB"></div></div>' +
            "</div></div>" + cap + "</div>";
    }
    return '<div class="ol-stage ol-stage-jump">' +
        '<div class="ol-run-row"><b class="ol-tag">' + esc(x.a.name) + '</b>' +
          '<div class="ol-run-track ol-jump-track">' +
            '<i class="ol-land" data-to="' + toA + '"></i>' +
            '<div class="ol-runner ol-jumper" data-to="' + toA + '"><div id="olFigA"></div></div>' +
          "</div></div>" +
        '<div class="ol-run-row"><b class="ol-tag">' + esc(x.b.name) + '</b>' +
          '<div class="ol-run-track ol-jump-track">' +
            '<i class="ol-land" data-to="' + toB + '"></i>' +
            '<div class="ol-runner ol-jumper" data-to="' + toB + '"><div id="olFigB"></div></div>' +
          "</div></div>" + cap + "</div>";
  }

  /* 动画一律用 Web Animations（element.animate）驱动：
   * CSS keyframes 里没法用 var() 算位置（Safari 会把那条关键帧丢掉，等于不动），
   * 所以位置在主线程算好、直接喂给浏览器，兼容性反而更稳。
   * 没有 animate（老浏览器 / 测试桩）或用户开了"减少动态"时，直接把终点摆上去。 */
  function anim(el, frames, opts) {
    if (!el) return false;
    if (!el.animate) return false;
    try { el.animate(frames, opts); return true; } catch (e) { return false; }
  }

  function playStage(x, win) {
    var host = $("olStage");
    if (!host) return;
    host.innerHTML = stageHTML(x, win);
    mountIn("olFigA", x.a);
    mountIn("olFigB", x.b);
    var ev = x.ev;
    var dur = animMs(ev.k);
    var calm = reduced();
    var sa = ev.score(x.a.s), sb = ev.score(x.b.s);
    var big = Math.max(sa, sb) || 1;
    var tos = [reach(ev, x.a.s, x.b.s, 0), reach(ev, x.a.s, x.b.s, 1)];

    if (ev.k === "tug") {
      var row = host.querySelector(".ol-tug-row");
      if (!row) return;
      var dir = win.side === 0 ? -1 : 1;         // 绳子被拽向赢家那一侧
      var steps = [0, 6, -4, 8, -3, 9, -2, 22];
      if (calm || !anim(row, steps.map(function (v) {
        return { transform: "translateX(" + (dir * v) + "px)" };
      }), { duration: Math.max(200, dur - 150), easing: "ease-in-out", fill: "forwards" })) {
        row.style.transform = "translateX(" + (dir * 22) + "px)";
      }
      return;
    }

    /* 终点位置按"跑道宽度 - 卡片宽度"算，不能让卡片冲出跑道被裁掉；
     * 测试桩里量不到宽度（clientWidth 为 0）时改用百分比，只影响断言不影响真机。 */
    var track = host.querySelector(".ol-run-track");
    var trackW = track ? track.clientWidth : 0;
    var CARD_W = 82, CLEAR = 8;
    var maxTravel = trackW > CARD_W + CLEAR ? trackW - CARD_W - CLEAR : 0;
    var dest = function (f) {
      return maxTravel ? Math.round(maxTravel * (f / 0.82)) + "px" : Math.round(f * 100) + "%";
    };
    var frac = [tos[0] / 100, tos[1] / 100];

    var runners = host.querySelectorAll(".ol-runner");
    Array.prototype.forEach.call(runners, function (el, i) {
      var f = frac[i] || 0.6;
      var ratio = (i === 0 ? sa : sb) / big;
      var end = dest(f);
      if (ev.k === "jump") {
        // 蹲一下 → 抛物线腾空 → 落地，落点就是"跳了多远"
        var mid = dest(f * 0.55);
        if (calm || !anim(el, [
          { left: "0%", transform: "translateY(0) scaleY(1)", offset: 0 },
          { left: "0%", transform: "translateY(4px) scaleY(.9)", offset: 0.14 },
          { left: mid, transform: "translateY(-34px) scaleY(1.03)", offset: 0.55 },
          { left: end, transform: "translateY(0) scaleY(.94)", offset: 0.92 },
          { left: end, transform: "translateY(0) scaleY(1)", offset: 1 }
        ], { duration: Math.max(260, dur - 500), easing: "ease-in-out", fill: "forwards" })) {
          el.style.left = end;
        }
        var land = host.querySelectorAll(".ol-land")[i];
        if (land) {
          land.style.left = maxTravel ? Math.round(maxTravel * (f / 0.82)) + 40 + "px" : (Math.round(f * 100) + "%");
          if (!calm) anim(land, [{ opacity: 0 }, { opacity: 0.9 }], { duration: 240, delay: Math.max(200, dur - 700), fill: "forwards" });
          else land.style.opacity = "0.9";
        }
      } else {
        // 赛跑：输的一方用的时间更长（跑得慢），也更早停
        var t = Math.max(260, dur - 700) * Math.min(1.5, Math.pow(1 / Math.max(0.35, ratio), 0.5));
        if (calm || !anim(el, [{ left: "0%" }, { left: end }], { duration: t, easing: "cubic-bezier(.22,.75,.3,1)", fill: "forwards" })) {
          el.style.left = end;
        }
      }
    });
  }

  function reveal(x, win, side, right, msgs) {
    var ev = x.ev;
    var wSide = win.side === 0 ? x.a : x.b;
    var lSide = win.side === 0 ? x.b : x.a;
    var longerOne = x.a.s.len >= x.b.s.len ? x.a : x.b;
    var shorterOne = x.a.s.len >= x.b.s.len ? x.b : x.a;
    var note = "";
    if (longerOne !== wSide && longerOne.s.len > shorterOne.s.len * 1.1) {
      note = "注意：" + longerOne.name + " 的身体更长，但在这一项里它并不占优势。";
    }
    var host = $("olResult");
    if (host) {
      host.innerHTML =
        '<div class="card ol-result ' + (right ? "ol-right" : "ol-wrong") + '">' +
          '<div class="ol-win-title">' + (right ? "🎉 猜对了！" : "💡 这次没猜中") + "</div>" +
          '<div class="ol-win-sub">' + esc(wSide.name) + " 赢了「" + esc(ev.name) + "」</div>" +
          '<div class="ol-why"><b>为什么：</b>' + esc(ev.why(wSide, lSide)) + "</div>" +
          (note ? '<div class="ol-note">' + esc(note) + "</div>" : "") +
          (right ? "" : '<div class="ol-note">猜错不加分也不扣分，下一场再试试。</div>') +
          (msgs && msgs.length ? '<div class="ol-award">' + msgs.map(esc).join("<br>") + "</div>" : "") +
          '<button class="btn green" id="olNext">下一场 ▶</button>' +
        "</div>";
      var nb = $("olNext");
      if (nb) nb.addEventListener("click", function () {
        var o2 = rec();
        o2.round = (o2.round || 0) + 1;
        save();
        if (window.SFX) SFX.click();
        render();
      });
    }
    if (window.SFX) { if (right) SFX.win(); else SFX.click(); }
    if (right && msgs && msgs.length && App) App.toast(msgs.join(" "));
  }

  var API = {
    render: render, setApp: setApp, EVENTS: EVENTS,
    /* 测试出口 */
    _events: EVENTS,
    _eventOf: eventOf,
    _pairFor: pairFor,
    _sides: sides,
    _winnerOf: winnerOf,
    _stats: STATS,
    _guess: guess,
    _animMs: animMs,
    _stageHTML: stageHTML,
    _live: live,
    _rec: rec,
    _fmtMass: fmtMass,
    _fmtLen: fmtLen
  };
  if (typeof window !== "undefined") window.Olympic = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
