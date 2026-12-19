/* ===== 神兽阁：十九只神话生物怎么唤醒（v91）=====
 *
 * 为什么这样设计获取难度：
 *   四象（青龙朱雀玄武白虎）是**祥瑞**，代表一方正气 —— 它们不该靠抽卡，而该靠"这一路真的学过来了"。
 *   龙生九子各有所好（音乐、文章、公道、负重……），所以每一只对应一种**具体的本事**，
 *   孩子把哪样练出来了，对应的那位就认他。这比"攒够星星换一只"有教育意义得多。
 *   上古凶兽要难得多 —— 它们是"超级大 boss"，认力量、认积累：数学总量、答对总数、冒险层数、
 *   吃遍四片原野……只有真练出来的孩子才唤得醒。
 *
 * 判断全部基于现成的存档计数（不新增埋点），所以孩子以前练过的都算数：
 *   古诗 / 识字 / 阅读 / 听力 / 战斗 / 运动会 / 化石 / 迷宫 / 三关数学 / 指挥官 / 谁在说谎 / 读题三关 / 大吃小 / 冒险层数。
 *
 * 唤醒之后：凶兽和神兽都会成为**你自己的恐龙**（进 dinos 列表），
 * 于是出战、装扮、形象选择、战力全部直接可用 —— 不用再造一套系统。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX, App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function n(v) { return (typeof v === "number" && isFinite(v)) ? v : 0; }

  /* ---------- 现成计数的读取（都做了防御，缺字段一律当 0） ---------- */
  function st() { return S.state || (S.state = {}); }
  function timesMastered(rec, need) {
    if (!rec || !rec.ok || typeof rec.ok !== "object") return 0;
    var k = Object.keys(rec.ok), c = 0;
    k.forEach(function (id) { if (n(rec.ok[id]) >= (need || 3)) c += 1; });
    return c;
  }
  function countTrue(map) {
    if (!map || typeof map !== "object") return 0;
    var c = 0;
    Object.keys(map).forEach(function (k) { if (map[k]) c += 1; });
    return c;
  }
  /* 每个任务：what 说明 + now() 取进度 + need 目标 */
  var MISSIONS = {
    qinglong: { now: function () { return timesMastered(st().wordproblem, 3); }, need: 6, unit: "类题型" },
    zhuque: { now: function () { return timesMastered(st().detective, 3); }, need: 3, unit: "档" },
    xuanwu: { now: function () { return timesMastered(st().command, 3); }, need: 5, unit: "档" },
    baihu: { now: function () { return n(st().layer); }, need: 10, unit: "层" },
    qiuniu: { now: function () { return S.poemCount ? S.poemCount() : 0; }, need: 15, unit: "首古诗" },
    yazi: { now: function () { return n((st().battles || {}).win); }, need: 20, unit: "场胜利" },
    /* v166：运动营把旧「猜对」计数迁到 legacy.right、新练习记在 stats.science.ok；
       两者相加（上限 12）兼容老存档进度，也让新玩法能继续唤醒嘲风。 */
    chaofeng: {
      now: function () {
        var o = st().olympic || {};
        var oldRight = n(o.right) + n(o.legacy && o.legacy.right);
        var sci = n(o.stats && o.stats.science && o.stats.science.ok);
        return Math.min(12, oldRight + sci);
      }, need: 12, unit: "次运动问答/旧猜对"
    },
    /* v95：原来读的是「听力答对 30 次」—— 那是"量"，和全项目「第一次就对 ×3」的"会了"口径打脸。
      蒲牢好鸣，认的是"听得准"的掌握度：音节掌握 20 个（答对一次不算，要答到稳）。 */
    pulao: { now: function () { return S.masteryCount ? S.masteryCount() : 0; }, need: 20, unit: "个音节" },
    suanni: { now: function () { return S.charMasteryCount ? S.charMasteryCount() : 0; }, need: 60, unit: "个字" },
    baxia: { now: function () { return countTrue((st().fossil || {}).done); }, need: 4, unit: "副骨架" },
    bian: { now: function () { return timesMastered(st().place, 3); }, need: 8, unit: "类题型" },
    fuxi: { now: function () { return timesMastered(st().story, 3); }, need: 8, unit: "类题型" },
    /* v167：编程训练营 v2 把进度放在 chapters[*].levels[*].done；旧 cleared 保留在 legacy（旧 l1–l6 已映射 done） */
    chiwen: {
      now: function () {
        var c = st().codemaze || {};
        var nDone = 0;
        if (c.chapters && typeof c.chapters === "object") {
          Object.keys(c.chapters).forEach(function (cid) {
            var ch = c.chapters[cid];
            if (ch && ch.levels && typeof ch.levels === "object") {
              Object.keys(ch.levels).forEach(function (lid) { if (ch.levels[lid] && ch.levels[lid].done) nDone++; });
            }
          });
        }
        if (!nDone) nDone = countTrue(c.cleared);
        return nDone;
      }, need: 5, unit: "关"
    },
    hundun: {
      now: function () {
        return timesMastered(st().place, 3) + timesMastered(st().story, 3) + timesMastered(st().numline, 3);
      },
      need: 25, unit: "类题型"
    },
    qiongqi: {
      now: function () {
        var g = (st().eatgame || {}).grad || {};
        return countTrue({ meadow: n(g.meadow) >= 1, rocks: n(g.rocks) >= 1, swamp: n(g.swamp) >= 1, ash: n(g.ash) >= 1 });
      }, need: 4, unit: "片原野"
    },
    taotie: { now: function () { return S.totalAnswers ? S.totalAnswers() : 0; }, need: 500, unit: "题" },
    taowu: { now: function () { return n(st().layer); }, need: 20, unit: "层" },
    xiangliu: {
      now: function () {
        return timesMastered(st().detective, 3) + timesMastered(st().wordproblem, 3);
      }, need: 12, unit: "档/类"
    },
    jiuying: {
      now: function () {
        var tried = 0;
        ["place", "story", "numline", "command", "detective", "wordproblem", "eatgame", "fossil", "olympic", "codemaze", "foodweb"]
          .forEach(function (k) {
            var r = st()[k];
            if (!r || typeof r !== "object") return;
            var did = n(r.right) > 0 || n(r.total) > 0 || countTrue(r.done) > 0 || countTrue(r.cleared) > 0 || countTrue(r.grad) > 0;
            /* v166：运动营新档不再有 right/total；旧猜对在 legacy.right，练过记在 records/stats */
            if (k === "olympic") {
              var recDone = false;
              if (r.records && typeof r.records === "object") recDone = Object.keys(r.records).some(function (id) { return !!(r.records[id] && r.records[id].done); });
              if (n(r.legacy && r.legacy.right) > 0 || recDone || n(r.stats && r.stats.sessions) > 0 || n(r.stats && r.stats.badges) > 0 || n(r.stats && r.stats.science && r.stats.science.n) > 0) did = true;
            }
            if (k === "codemaze") {
              var cmDone = false;
              if (r.chapters && typeof r.chapters === "object") cmDone = Object.keys(r.chapters).some(function (cid) { var ch = r.chapters[cid]; return !!(ch && ch.levels && Object.keys(ch.levels).some(function (lid) { return ch.levels[lid] && ch.levels[lid].done; })); });
              if (cmDone || n(r.legacy && countTrue(r.legacy.cleared)) > 0 || n(r.stats && r.stats.badges) > 0 || n(r.stats && r.stats.bugFixes) > 0) did = true;
            }
            if (did) tried += 1;
          });
        if (n((st().battles || {}).win) > 0) tried += 1;
        return tried;
      }, need: 11, unit: "个玩法"
    }
  };

  /* 条件不够时给一条出路：点「去练一练」直接进那个玩法（不然详情页只有返回键，孩子只能干看） */
  var MISSION_GO = {
    qinglong: "wordproblem", zhuque: "detective", xuanwu: "command", baihu: "battle", qiuniu: "poem",
    yazi: "battle", chaofeng: "olympic", pulao: "listen", suanni: "chars", baxia: "fossil",
    bian: "place", fuxi: "story", chiwen: "codemaze", hundun: "place", qiongqi: "eatgame",
    taotie: "academy", taowu: "battle", xiangliu: "detective", jiuying: "home"
  };
  function missionOf(id) {
    var m = MISSIONS[id];
    var def = D.MYTH[id] || {};
    if (!m) return { now: 0, need: 1, unit: "", text: def.need || "" };
    var cur = 0;
    try { cur = m.now(); } catch (e) { cur = 0; }
    var raw = Math.max(0, n(cur));
    return { now: Math.min(raw, m.need), raw: raw, need: m.need, unit: m.unit, text: def.need || "" };
  }
  function canWake(id) {
    var m = missionOf(id);
    return m.raw >= m.need;
  }

  /* ---------- 存档 ---------- */
  function mythRec() {
    var s = st();
    if (!s.myth || typeof s.myth !== "object") s.myth = { owned: {}, at: {} };
    if (!s.myth.owned || typeof s.myth.owned !== "object") s.myth.owned = {};
    if (!s.myth.at || typeof s.myth.at !== "object") s.myth.at = {};
    return s.myth;
  }
  function owned(id) { return !!mythRec().owned[id]; }
  /* 凶兽是 super boss：打赢过一场记一笔（收服靠打赢 或 把功课做完，孩子自己选） */
  function fought(id) {
    var s = st();
    return !!(s.mythBeaten && s.mythBeaten[id]);
  }
  function ownedCount() { return countTrue(mythRec().owned); }
  /* 已唤醒的神兽也是自己的恐龙：形象跟着孩子挑的走，装扮也照穿 */
  function shownOf(id) {
    var d = S.getDino ? S.getDino(id) : null;
    return (d && S.shownStage) ? S.shownStage(d) : 2;
  }
  function equipOf(id) {
    var d = S.getDino ? S.getDino(id) : null;
    return (d && d.equip) || {};
  }

  /* 唤醒：神兽/凶兽都会成为你自己的恐龙，所以出战、装扮、形象全都能直接用 */
  function wake(id) {
    var def = D.MYTH[id];
    if (!def) return false;
    if (owned(id)) return false;
    if (!canWake(id)) return false;
    mythRec().owned[id] = 1;
    mythRec().at[id] = Date.now();
    if (!S.getDino(id) && S.addDino) {
      var d = S.addDino(id, 4);
      /* 神兽一苏醒就是"真形"（成年），不是蛋 —— 它本来就有几千岁了 */
      if (d) { d.stage = 2; d.xp = 0; }
    }
    if (S.save) S.save();
    return true;
  }

  /* ---------- 界面 ---------- */
  var GROUPS = [
    { id: "四象", icon: "🀄", title: "四象 · 一方之神", sub: "祥瑞之兽，认得每个肯下功夫的孩子" },
    { id: "龙子", icon: "🐉", title: "龙生九子 · 各有所好", sub: "九位龙子各爱一种本事 —— 练出来了，他就认你" },
    { id: "凶兽", icon: "🔥", title: "上古凶兽 · 超级大 boss", sub: "它们只服真正练出来的孩子，唤醒了就是你的伙伴" }
  ];

  function cardHTML(id) {
    var def = D.MYTH[id];
    var m = missionOf(id);
    var has = owned(id);
    var ready = !has && m.raw >= m.need;
    var pct = Math.round(Math.min(1, m.need ? m.raw / m.need : 1) * 100);
    return '<button class="my-card' + (has ? " is-owned" : (ready ? " is-ready" : "")) + '" data-myth="' + id + '">' +
      '<div class="my-thumb" data-thumb="' + id + '"></div>' +
      '<div class="my-info">' +
        "<b>" + esc(def.name) + "</b>" +
        '<span class="my-tag">' + esc(def.tagline) + "</span>" +
        (has ? '<span class="my-own">✅ 已唤醒 · 图鉴与形象都在</span>'
             : '<span class="my-need">' + esc(m.text) + "（" + Math.min(m.raw, m.need) + "/" + m.need + " " + esc(m.unit) + "）</span>" +
               '<i class="my-bar"><u style="width:' + pct + '%"></u></i>') +
      "</div>" +
      (ready ? '<em class="my-go">唤醒 ▶</em>' : "") +
    "</button>";
  }

  function render() {
    var view = $("view");
    if (!view) return;
    var own = ownedCount();
    var rows = GROUPS.map(function (g) {
      var ids = D.MYTH_LIST.filter(function (id) { return D.MYTH[id].group === g.id; });
      return '<div class="card">' +
        '<div class="section-title" style="margin-top:0;text-align:left">' + g.icon + " " + esc(g.title) + "</div>" +
        '<div class="sub" style="text-align:left;font-size:12px">' + esc(g.sub) + "</div>" +
        '<div class="my-list">' + ids.map(cardHTML).join("") + "</div>" +
      "</div>";
    }).join("");
    view.innerHTML = '<div class="view">' +
      '<button class="btn ghost sm" id="myBack">← 返回</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        "<h2>🌟 神兽阁</h2>" +
        '<div class="sub">四象 · 龙生九子 · 上古凶兽</div>' +
        '<div class="sub" style="font-size:12px">已唤醒 <b style="color:var(--gold)">' + own + " / " + D.MYTH_LIST.length + "</b> 位" +
          " · 唤醒后成为你的恐龙（可出战 / 装扮 / 换形象）</div>" +
        '<div class="sub" style="font-size:12px;color:#4f5d66">这里不用星星抽 —— 任务完成了，它自己就来了</div>' +
      "</div>" +
      rows +
    "</div>";

    /* 立绘：按"已唤醒就真形、没唤醒也先看一眼"来画 */
    Array.prototype.forEach.call(view.querySelectorAll("[data-thumb]"), function (box) {
      var id = box.getAttribute("data-thumb");
      try {
        if (window.Dino && window.Dino.mount) {
          window.Dino.mount(box, {
            spec: id, tier: 4, stage: owned(id) ? shownOf(id) : 1, equip: equipOf(id),
            interactive: false, animate: false, portrait: true
          });
        }
      } catch (e) {}
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-myth]"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        detail(el.getAttribute("data-myth"));
      });
    });
    var back = view.querySelector("#myBack");
    if (back) back.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.Gacha && window.Gacha.album) window.Gacha.album();
      else if (App) App.go("gacha");
    });
  }
  /* 它的故事：出处 + 3~5 句 + 古人的小心思，可以听（孩子还不习惯读长句，先听一遍再读） */
  function storyHTML(id) {
    var s = (D.MYTH_STORY || {})[id];
    if (!s || !s.lines || !s.lines.length) return "";
    return '<div class="card">' +
      '<div class="section-title" style="margin-top:0;text-align:left">📖 它的故事</div>' +
      s.lines.map(function (t) { return '<p class="ms-line">' + esc(t) + "</p>"; }).join("") +
      (s.why ? '<div class="ms-why">💡 ' + esc(s.why) + "</div>" : "") +
      '<div class="ms-src">出自 ' + esc(s.src || "") + "</div>" +
      '<button class="btn ghost sm" id="myRead" style="margin-top:8px">🔊 读给我听</button>' +
    "</div>";
  }

  function detail(id) {
    var def = D.MYTH[id];
    var m = missionOf(id);
    var has = owned(id);
    var ready = !has && m.raw >= m.need;
    var view = $("view");
    if (!view || !def) return;
    view.innerHTML = '<div class="view">' +
      '<button class="btn ghost sm" id="myBack2">← 返回神兽阁</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">' + esc(def.group === "凶兽" ? "上古凶兽 · 神话级" : "神话祥瑞") + "</div>" +
        '<div class="hit-target" id="myBig" style="max-width:330px;margin:0 auto"></div>' +
        "<h2>" + esc(def.name) + "</h2>" +
        '<div class="sub">' + esc(def.tagline) + "</div>" +
      "</div>" +
      storyHTML(id) +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0;text-align:left">📜 唤醒条件</div>' +
        '<div class="sub" style="text-align:left;font-size:12px">' + esc(m.text) + "</div>" +
        '<div class="sub" style="text-align:left;font-size:12px">进度：<b style="color:var(--gold)">' +
          Math.min(m.raw, m.need) + " / " + m.need + "</b> " + esc(m.unit) +
          (!has && m.raw < m.need ? " · 还差 " + (m.need - m.raw) + " " + esc(m.unit) : "") + "</div>" +
        (has ? '<div class="sub" style="text-align:left;color:#1a6b42">✅ 已唤醒</div>' : "") +
        (ready ? '<button class="btn green block" id="myWake" style="margin-top:10px">✨ 唤醒它</button>' : "") +
        (!has ? '<button class="btn ghost block" id="myGoTrain" style="margin-top:10px">📚 去练一练</button>' : "") +
        (!has && def.group === "凶兽" ? '<button class="btn red block" id="myFight" style="margin-top:10px">⚔️ 跟它打一场（神话级）</button>' : "") +
        (has && fought(id) ? '<div class="sub" style="text-align:left;font-size:12px;color:#1a6b42">🏆 你打赢过它</div>' : "") +
        (has ? '<button class="btn blue block" id="myUse" style="margin-top:10px">🐾 设为出战</button>' : "") +
      "</div>" +
      '<div class="card"><div class="section-title" style="margin-top:0;text-align:left">🌱 它的四个阶段</div>' +
        '<div class="sub" style="text-align:left;font-size:12px">唤醒之后慢慢养，每个阶段都有专属立绘。</div>' +
        '<div class="my-stages">' +
          ["幼年", "成年", "机甲", "究极"].map(function (name, i) {
            return '<div class="my-stage" data-stage-box="' + i + '"><span>' + name + "</span></div>";
          }).join("") +
        "</div></div>" +
    "</div>";

    try {
      if (window.Dino && window.Dino.mount) {
        window.Dino.mount(view.querySelector("#myBig"), {
          spec: id, tier: 4, stage: has ? shownOf(id) : 1, equip: equipOf(id), interactive: true, portrait: true
        });
      }
      Array.prototype.forEach.call(view.querySelectorAll("[data-stage-box]"), function (box) {
        var stg = parseInt(box.getAttribute("data-stage-box"), 10) + 1; // 1..4 对应 幼/真/神/至
        window.Dino.mount(box, { spec: id, tier: 4, stage: stg, equip: {}, interactive: false, animate: false });
      });
    } catch (e) {}

    var readBtn = view.querySelector("#myRead");
    if (readBtn) readBtn.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var s = (D.MYTH_STORY || {})[id];
      if (!s) return;
      var txt = s.lines.join("") + (s.why ? "。" + s.why : "");
      if (window.Speak && window.Speak.speak) {
        window.Speak.speak(txt, { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包。"); } });
      } else if (App) {
        App.toast("这台设备现在没有朗读，先读给孩子听吧");
      }
    });

    view.querySelector("#myBack2").addEventListener("click", function () {
      if (window.SFX) SFX.click();
      render();
    });
    var fightBtn = view.querySelector("#myFight");
    if (fightBtn) fightBtn.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.Battle && window.Battle.startMyth) window.Battle.startMyth(id);
      else if (App) App.toast("战斗还没准备好，稍后再试");
    });
    var goBtn = view.querySelector("#myGoTrain");
    if (goBtn) goBtn.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var key = MISSION_GO[id] || "home";
      if (window.Express && window.Express.goPractice && key !== "home" && key !== "academy") { window.Express.goPractice(key); return; }
      if (key === "academy" && App) { App.go("academy"); return; }
      if (App) App.go(key === "battle" ? "battle" : "home");
    });
    var wakeBtn = view.querySelector("#myWake");
    if (wakeBtn) wakeBtn.addEventListener("click", function () {
      if (wake(id)) {
        if (window.SFX) SFX.win();
        if (App) App.toast("✨ " + def.name + " 苏醒了！它现在是你的伙伴");
        detail(id);
      }
    });
    var useBtn = view.querySelector("#myUse");
    if (useBtn) useBtn.addEventListener("click", function () {
      S.setActiveDino(id);
      if (window.SFX) SFX.correct();
      if (App) { App.toast("已设为出战！"); App.refreshHeader(); }
      detail(id);
    });
  }

  var API = {
    render: render, detail: detail, setApp: setApp,
    /* 测试出口 */
    _myth: function () { return D.MYTH_LIST; },
    _mission: missionOf, _canWake: canWake, _wake: wake, _owned: owned, _ownedCount: ownedCount,
    _missions: MISSIONS, _rec: mythRec, _fought: fought
  };
  if (typeof window !== "undefined") window.Myth = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
