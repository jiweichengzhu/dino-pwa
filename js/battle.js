/* ===== 战斗模块 =====
 * 闭环：挑战 → 判定 → 胜负 → 奖励
 * 打击感：顿帧 / 白闪 / 震屏 / 伤害数字 / 合成音效
 * 冒险：每层 5 环，读完就增层（完成本层即 +1 层）；
 * 同场战斗题目不重复（Dealer 无放回发牌）；
 * 成长属性真正影响战斗：阶段/稀有度/武器 → 伤害与生命。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, J = window.Judge, SFX = window.SFX,
      Speak = window.Speak, Dino = window.Dino, App = null;

  function setApp(a) { App = a; }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  var ENEMY_PAL = {
    rock:   { base:"#7a7f8a", dark:"#545a66", light:"#a2a8b4", armor:"#3f434c", glow:"#ffd86a" },
    flame:  { base:"#a8623a", dark:"#7a4526", light:"#d18a5a", armor:"#5c331c", glow:"#ff9d2e" },
    shadow: { base:"#4a3a66", dark:"#332847", light:"#6a548f", armor:"#271d38", glow:"#b06bff" }
  };

  var f = null; // 战斗状态
  function cleanup() {
    if (f) {
      pushUsedKeys();
      f.dead = true;
      (f.timers || []).forEach(clearTimeout);
    }
    f = null;
    Speak.stop();
    if (window.Dino) window.Dino.stopAll();
  }

  /* ---------- 模式选择 ---------- */
  /* 队伍伙伴：小岛上驯服的恐龙也来到战场，给的是专长加成 */
  function mateRow(cls) {
    var party = (S.partyList ? S.partyList() : []);
    if (!party.length) {
      return '<div class="mate-row ' + (cls || "") + '"><span class="mate-empty">还没有伙伴 · 去小岛驯服恐龙，它们会来助战</span></div>';
    }
    var SD = root.SPRITE_DATA && root.SPRITE_DATA.images;
    var html = party.map(function (id) {
      var sp = D.SPECIES[id] || {};
      var e = D.expertiseOf ? D.expertiseOf(id) : null;
      var src = SD ? (SD["cute_sp_" + id] || "") : "";
      return '<div class="mate' + (src ? "" : " is-text") + '" title="' + esc(S.displayName(id)) + (e ? " · " + e.name + "：" + e.desc : "") + '">' +
        (src ? '<img src="' + src + '" alt="" draggable="false">' : "🦕") +
        '<span class="mate-ex">' + (e ? e.icon : "") + "</span></div>";
    }).join("");
    var ex = S.expertiseSet ? S.expertiseSet() : null;
    var tips = [];
    if (ex && ex.sniff) tips.push("🔍 小岛视野 +60%");
    if (ex && ex.dig) tips.push("⛏ 化石少答一题");
    if (ex && ex.soothe) tips.push("🎵 安抚可错一次");
    return '<div class="mate-row ' + (cls || "") + '">' + html +
      (tips.length ? '<span class="mate-tips">' + tips.join(" · ") + "</span>" : "") + "</div>";
  }

  function modeRow(ico, name, desc, id, tag) {
    return '<div class="mode-card" id="' + id + '" style="display:flex;align-items:center;gap:10px;text-align:left">' +
      '<div class="mi" style="margin:0">' + ico + "</div>" +
      '<div style="flex:1"><b>' + esc(name) + "</b>" + (tag ? ' <span class="tier-tag">' + esc(tag) + "</span>" : "") +
      '<div class="sub" style="margin:0;font-size:11px">' + esc(desc) + "</div></div>" +
      '<span style="opacity:.5">›</span></div>';
  }

  function render() {
    cleanup();
    var st = S.state;
    var d = S.getActive();
    var power = S.dinoPower(d);
    var rank = battleRank(st.layer);
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card" style="text-align:center">' +
        "<h2>⚔️ 热血战斗</h2>" +
        '<div class="sub">每次战斗都会从题库随机抽题（不会一直重复），难度随学习进度逐步变强！</div>' +
        '<div class="sub" style="margin-top:4px">出战：<b style="color:var(--gold)">' + esc(S.displayName(d.id)) + " · " + esc(D.stageName(d.stage)) + " · ⚔" + power.atk + " ❤" + power.hp + "</b></div>" +
        mateRow("mate-row-lobby") +
        '<div class="sub" style="font-size:11px">当前难度：<b style="color:var(--gold)">' + rank + " 年级</b>（家长可在面板调整）· 题目：拼音 / 识字 / 数学 / 古诗 / 阅读理解</div>" +
        '<div style="display:flex;justify-content:center;gap:14px;margin:10px 0">' +
          '<div><div style="font-size:30px;font-weight:900;color:var(--gold)">第 ' + st.layer + " 层</div><div class=\"sub\">当前冒险层</div></div>" +
          '<div><div style="font-size:30px;font-weight:900;color:var(--blue)">' + st.battles.win + "</div><div class=\"sub\">胜利</div></div>" +
          '<div><div style="font-size:30px;font-weight:900;color:var(--sub)">' + st.battles.lose + "</div><div class=\"sub\">挑战</div></div>" +
        "</div>" +
      "</div>" +
      '<div class="card" style="text-align:center">' +
        '<div style="font-size:34px">🗡️</div><h3>地下城</h3>' +
        '<div class="sub">横版战斗 · 怪物随机 · 掉落装备/装扮（题目含脑筋急转弯）</div>' +
        '<button class="btn green block" id="btnDungeon">进入地下城</button>' +
      "</div>" +
      '<div class="card">' +
        '<h3 style="text-align:center">🧭 冒险关卡</h3>' +
        '<div class="sub" style="text-align:center">三种长度，内容一样是答题打怪，选今天想做多久的</div>' +
        modeRow("🗼", "爬塔", "5 环一层 · 每 2 层精英 · 每 5 层首领 · 每 7 层上古凶兽", "btnAdv", "第 " + st.layer + " 层") +
        modeRow("🧭", "远征", "10 环 · 3 波怪物 · 奖励更丰厚", "btnExpedition", "") +
        modeRow("🐲", "首领", "暗影魔龙 · 8 环 · 精英难度 · 奖励最丰厚", "btnBoss", "") +
        '<div class="sub" style="text-align:center;font-size:12px;margin-top:8px">🔥 下一只神话级 boss：<b style="color:#ffd27a">' +
          esc((D.MYTH[mythOfLayer(Math.ceil((st.layer + 1) / 7) * 7)] || {}).name || "上古凶兽") + "</b>（第 " +
          Math.ceil((st.layer + 1) / 7) * 7 + " 层）· 打赢它，它就认你</div>" +
        '<button class="btn ghost block" id="btnMythLobby" style="margin-top:10px">🌟 去神兽阁看六只上古凶兽</button>' +
      "</div>" +
      '<div class="sub" style="text-align:center">失败不会扣星星。连续答对会升高难度，连错会降回舒适区。</div>' +
      "</div>";
    view.querySelector("#btnAdv").addEventListener("click", function () { start("adv"); });
    view.querySelector("#btnExpedition").addEventListener("click", function () { start("expedition"); });
    view.querySelector("#btnBoss").addEventListener("click", function () { start("boss"); });
    var mlb = view.querySelector("#btnMythLobby");
    if (mlb) mlb.addEventListener("click", function () { if (window.SFX) SFX.click(); if (window.Myth) window.Myth.render(); });
    var dgBtn = view.querySelector("#btnDungeon");
    if (dgBtn) dgBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Dungeon) window.Dungeon.start();
    });
  }

  /* 当前战斗难度（年级）：年级 + 家长允许的超前档 + 层数渐进，最高可跨到 8 年级 */
  function battleRank(layer) {
    var st = S.state;
    var grade = st.gradeLevel || 1;
    var adv = st.allowAdvance ? (st.challenge || 0) : 0;
    var layerBonus = Math.min(3, Math.floor((layer || 1) / 3));
    return Math.max(1, Math.min(8, grade + adv + layerBonus));
  }

  /* ---------- 发牌器：加权随机 · 最近不重复 · 难度跟学习进度 ----------
   * - 每一题都从题库随机抽，类型权重随年级变化（低年级多拼音，高年级多阅读/古诗）
   * - 同一场战斗内不重复；最近做过的题（Store.recentQuestions）尽量避开
   * - 难度参数 rank 由「年级 + 超前档 + 层数」计算，随进度渐进变强
   */
  function Dealer(count, mode, layer, rank) {
    var used = {};
    var seenMath = {};
    var recent = (S.recentSet ? S.recentSet() : {});
    var sylBag = D.SYLLABLES.map(function (_, i) { return i; });
    for (var i = sylBag.length - 1; i > 0; i--) {
      var j = D.rnd(0, i); var t = sylBag[i]; sylBag[i] = sylBag[j]; sylBag[j] = t;
    }
    var sylPos = 0;
    var roundNo = 0;
    var quizUsed = false;

    function nextListen() {
      if (sylPos >= sylBag.length) {
        for (var k = sylBag.length - 1; k > 0; k--) { var j2 = D.rnd(0, k); var t2 = sylBag[k]; sylBag[k] = sylBag[j2]; sylBag[j2] = t2; }
        sylPos = 0;
      }
      var idx = sylBag[sylPos++];
      return { kind: "listen", sylIdx: idx, opts: D.makeOptions(idx, 4), key: "L" + idx };
    }
    function nextMath() {
      var lvl = (rank >= 4 || S.state.mathLevel >= 2) ? 2 : 1;
      var hard = rank >= 3 || layer >= 3;
      var prob = D.makeMath(lvl, hard);
      var key = "M" + prob.a + prob.op + prob.b;
      if (seenMath[key]) { prob = D.makeMath(lvl, hard); key = "M" + prob.a + prob.op + prob.b; }
      seenMath[key] = true;
      var opts = [prob.ans];
      var tries = 0;
      while (opts.length < 4 && tries < 60) {
        tries++;
        var d = D.rnd(1, 12) * (Math.random() < 0.5 ? -1 : 1);
        var v = prob.ans + d;
        if (v >= 0 && opts.indexOf(v) === -1) opts.push(v);
      }
      for (var k2 = opts.length - 1; k2 > 0; k2--) { var j3 = D.rnd(0, k2); var t3 = opts[k2]; opts[k2] = opts[j3]; opts[j3] = t3; }
      return { kind: "math", q: prob, opts: opts, key: key };
    }
    function nextQuiz(kinds) {
      if (!window.Quiz) return null;
      var q = window.Quiz.any(rank, false, kinds);
      return q ? { kind: "quiz", quiz: q, key: q.key } : null;
    }
    function chooseType() {
      var w = [
        { k: "listen", w: 22 },
        { k: "math", w: 20 },
        { k: "char", w: 20 },
        { k: "poem", w: 14 },
        { k: "reading", w: 12 },
        { k: "riddle", w: 10 }
      ];
      if (rank <= 2) { w[0].w += 16; w[1].w += 8; w[4].w = 6; w[3].w = 8; }
      else if (rank >= 4) { w[4].w += 12; w[3].w += 6; w[1].w += 4; w[0].w -= 8; }
      if (rank >= 6) { w[4].w += 6; w[1].w += 6; w[0].w -= 4; w[5].w += 6; }
      w[4].w += Math.min(6, Math.floor(roundNo / 2)); // 越到后面越容易抽到阅读
      var sum = w.reduce(function (a, x) { return a + x.w; }, 0);
      var r = Math.random() * sum, acc = 0;
      for (var i = 0; i < w.length; i++) {
        acc += w[i].w;
        if (r < acc) return w[i].k;
      }
      return "listen";
    }
    function build(type) {
      if (type === "listen") return nextListen();
      if (type === "math") return nextMath();
      if (type === "char") return nextQuiz(["char_pinyin", "char_word", "char_listen"]);
      if (type === "poem") return nextQuiz(["poem_next", "poem_author", "poem_title"]);
      if (type === "reading") return nextQuiz(["reading"]);
      if (type === "riddle") return nextQuiz(["riddle"]);
      return nextListen();
    }
    function next() {
      var fallback = null;
      // 保证每场战斗至少出现一道识字/古诗/阅读题（题型混合不单调）
      if (!quizUsed && roundNo >= count - 2) {
        var forced = nextQuiz(["char_pinyin", "poem_next", "reading"]);
        if (forced && !used[forced.key]) { used[forced.key] = 1; roundNo++; quizUsed = true; return forced; }
      }
      for (var i = 0; i < 30; i++) {
        var q = build(chooseType());
        if (!q || !q.key) continue;
        if (!fallback) fallback = q;
        if (used[q.key]) continue;
        if (recent[q.key] && i < 14) continue; // 优先避开最近做过的题
        used[q.key] = 1;
        roundNo++;
        if (q.kind === "quiz") quizUsed = true;
        return q;
      }
      if (fallback && !used[fallback.key]) {
        used[fallback.key] = 1; roundNo++;
        if (fallback.kind === "quiz") quizUsed = true;
        return fallback;
      }
      var q2 = nextListen();
      used[q2.key] = 1;
      roundNo++;
      return q2;
    }
    return {
      next: next,
      usedKeys: function () { return Object.keys(used); }
    };
  }

  /* ---------- 敌人生成：普通 / 精英 / 首领，血量与伤害随层数、难度渐进 ---------- */
  var ENEMY_TIER = {
    normal: { label: "普通", hp: 1.0, dmg: 1.0, stars: 0 },
    elite:  { label: "精英", hp: 1.45, dmg: 1.18, stars: 2 },
    boss:   { label: "首领", hp: 1.9, dmg: 1.35, stars: 4 },
    /* v98：上古凶兽 —— 神话级 super boss，血厚、打得疼，但赢下来能收服它 */
    myth:   { label: "神话", hp: 2.2, dmg: 1.4, stars: 8 }
  };
  var MYTH_BOSSES = ["hundun", "qiongqi", "taotie", "taowu", "xiangliu", "jiuying"];
  var pendingMyth = null;
  function mythOfLayer(layer) {
    var n = Math.floor(layer / 7);
    return MYTH_BOSSES[((n - 1) % MYTH_BOSSES.length + MYTH_BOSSES.length) % MYTH_BOSSES.length];
  }
  function modeConfig(mode, layer) {
    if (mode === "expedition") {
      return {
        rounds: 10,
        waves: [
          { offset: 0, id: (layer % 2 === 0 ? "flame" : "rock"), tier: "normal" },
          { offset: 4, id: (layer % 2 === 0 ? "rock" : "flame"), tier: "elite" },
          { offset: 8, id: "shadow", tier: "boss" }
        ]
      };
    }
    if (mode === "boss") return { rounds: 8, waves: [{ offset: 0, id: "shadow", tier: "boss" }] };
    if (mode === "myth") return { rounds: 6, waves: [{ offset: 0, myth: pendingMyth, tier: "myth" }] };
    // 爬塔：每 7 层是上古凶兽（神话级），每 5 层首领、每 2 层精英
    if (layer % 7 === 0 && layer >= 7) return { rounds: 6, waves: [{ offset: 0, myth: mythOfLayer(layer), tier: "myth" }] };
    // 爬塔：每 2 层精英、每 5 层首领
    var tier = layer % 5 === 0 ? "boss" : (layer % 2 === 0 ? "elite" : "normal");
    var id = tier === "boss" ? "shadow" : (tier === "elite" ? "flame" : (layer % 3 === 0 ? "flame" : "rock"));
    return { rounds: 5, waves: [{ offset: 0, id: id, tier: tier }] };
  }
  /* 敌人立绘：普通怪兽走 ENEMIES 多边形；神话生物走自己的四阶段立绘（左右镜像当敌人） */
  function mountEnemy(el, e) {
    if (!el || !e) return;
    if (e.spec) {
      Dino.mount(el, { spec: e.spec, tier: 4, stage: 2, mirror: true, interactive: false, portrait: true, animate: true });
      return;
    }
    Dino.mount(el, { enemy: e.id, pal: e.pal, mirror: true, interactive: false });
  }
  function makeEnemy(wave, layer, rank) {
    if (wave.myth) {
      var md = D.MYTH[wave.myth] || {};
      var mt = ENEMY_TIER.myth;
      var mk = 1 + Math.min(0.6, (rank - 1) * 0.1);
      return {
        id: null, spec: wave.myth, name: "「神话级」" + (md.name || "上古凶兽"),
        tier: "myth", tierLabel: "神话", pal: null,
        maxHp: Math.round((40 + layer * 8 + wave.offset * 2) * mt.hp * mk),
        dmg: Math.round((6 + layer * 2) * mt.dmg * mk)
      };
    }
    var def = D.ENEMIES[wave.id] || D.ENEMIES.rock;
    var t = ENEMY_TIER[wave.tier] || ENEMY_TIER.normal;
    var baseHp = 30 + layer * 7 + wave.offset * 3;
    var baseDmg = 5 + layer * 2;
    var rankK = 1 + Math.min(0.6, (rank - 1) * 0.1);
    return {
      id: wave.id, name: (t.label === "普通" ? "" : "「" + t.label + "」") + def.name,
      tier: wave.tier, tierLabel: t.label, pal: ENEMY_PAL[wave.id],
      maxHp: Math.round(baseHp * t.hp * rankK),
      dmg: Math.round(baseDmg * t.dmg * rankK)
    };
  }

  /* ---------- 开始战斗 ---------- */
  function startMyth(id) {
    if (!D.MYTH || !D.MYTH[id]) return false;
    pendingMyth = id;
    start("myth");
    return true;
  }
  function start(mode) {
    cleanup();
    var st = S.state;
    var layer = st.layer;
    var dino = S.getActive();
    var spec = D.SPECIES[dino.id];
    var power = S.dinoPower(dino);
    var rank = battleRank(layer);
    var cfg = modeConfig(mode, layer);
    var challenge = st.allowAdvance ? (st.challenge || 0) : 0;
    f = {
      mode: mode, layer: layer, round: 0, rounds: cfg.rounds,
      waves: cfg.waves, wave: 0,
      dead: false, busy: false, timers: [],
      grade: st.gradeLevel || 1, challenge: challenge, rank: rank,
      dino: {
        id: dino.id, spec: spec, tier: dino.tier, stage: S.shownStage(dino), equip: dino.equip || {},
        maxHp: power.hp, baseDmg: power.atk, crit: power.crit
      },
      enemy: makeEnemy(cfg.waves[0], layer, rank),
      dealer: new Dealer(cfg.rounds, mode, layer, rank),
      masteredInFight: [],
      right: 0,
      combo: 0,
      rage: 0,
      correctStreak: 0,
      wrongStreak: 0,
      enemyDown: false,
      pushedRecent: false
    };
    f.dino.hp = f.dino.maxHp;
    f.enemy.hp = f.enemy.maxHp;
    fightView();
  }

  function later(fn, ms) { f.timers.push(setTimeout(fn, ms)); }

  /* ---------- 战斗画面 ---------- */
  function modeLabel(mode) {
    return mode === "myth" ? "神兽试炼" : (mode === "boss" ? "首领挑战" : (mode === "expedition" ? "远征" : "爬塔冒险"));
  }
  function fightView() {
    var view = document.getElementById("view");
    var d = f.dino, e = f.enemy;
    var waveTxt = f.mode === "expedition" ? " · 第 " + (f.wave + 1) + " / " + f.waves.length + " 波" : "";
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="fleeBtn">🏳️ 撤退</button>' +
      '<div class="sub" id="battleSub" style="text-align:center;margin:2px 0 6px">' + modeLabel(f.mode) + " · 难度 " + f.rank + " 年级 · 敌人：" + esc(e.name) + waveTxt + "</div>" +
      '<div class="stage" id="stage">' +
        '<div class="enemy-box" style="align-items:flex-end" id="enemyBox">' +
          '<div class="hp-pill"><div class="bar-label"><span>' + (e.tier === "normal" ? "👹 " : e.tier === "elite" ? "👑 " : "🐲 ") + esc(e.name) + " Lv" + f.layer + "</span><b id=\"eHpTxt\">" + e.maxHp + " / " + e.maxHp + "</b></div>" +
          '<div class="bar hp"><i id="eHpBar" style="width:100%"></i></div></div>' +
          '<div class="hit-target" id="enemyHit"></div>' +
        "</div>" +
        '<div style="height:10px"></div>' +
        '<div class="dino-box" style="align-items:flex-start" id="dinoBox">' +
          '<div class="hit-target" id="dinoHit"></div>' +
          '<div class="hp-pill"><div class="bar-label"><span>' + esc(d.spec.name) + "</span><b id=\"dHpTxt\">" + d.maxHp + " / " + d.maxHp + "</b></div>" +
          '<div class="bar hp"><i id="dHpBar" style="width:100%"></i></div>' + mateRow("mate-row-fight") + "</div>" +
        "</div>" +
      "</div>" +
      '<div class="q-card" id="qCard"><div class="sub">第 ' + (f.round + 1) + " / " + f.rounds + " 环 · 准备好了吗？</div></div>" +
      '<div class="rage" id="rageWrap"><span class="rt" id="rageTxt">怒气 0%</span><div class="bar"><i id="rageBar" style="width:0%"></i></div></div>' +
      '<div class="battle-line" id="battleLine">⚔️ 用知识的力量，让恐龙发起攻击！</div>' +
      "</div>";
    // 位图渲染：占位后再挂载恐龙与怪兽
    mountEnemy(view.querySelector("#enemyHit"), e);
    Dino.mount(view.querySelector("#dinoHit"), { spec: d.id, tier: d.tier, stage: S.shownStage(d), equip: d.equip, interactive: false, portrait: true });
    view.querySelector("#fleeBtn").addEventListener("click", function () {
      SFX.click();
      cleanup();
      render();
    });
    later(function () { ask(); }, 600);
  }

  /* 远征换波：替换敌人、恢复血量、刷新画面 */
  function spawnWave(waveIdx) {
    var w = f.waves[waveIdx];
    if (!w) return;
    f.wave = waveIdx;
    f.enemy = makeEnemy(w, f.layer, f.rank);
    f.enemy.hp = f.enemy.maxHp;
    f.enemyDown = false;
    var eTxt = document.getElementById("eHpTxt");
    var eBar = document.getElementById("eHpBar");
    var eBox = document.getElementById("enemyBox");
    var eHit = document.getElementById("enemyHit");
    mountEnemy(eHit, f.enemy);
    if (eBox) {
      var label = eBox.querySelector(".bar-label span");
      if (label) label.textContent = (f.enemy.tier === "normal" ? "👹 " : f.enemy.tier === "elite" ? "👑 " : "🐲 ") + f.enemy.name + " Lv" + f.layer;
    }
    if (eTxt) eTxt.textContent = f.enemy.hp + " / " + f.enemy.maxHp;
    if (eBar) eBar.style.width = "100%";
    var sub = document.getElementById("battleSub");
    if (sub) sub.textContent = modeLabel(f.mode) + " · 难度 " + f.rank + " 年级 · 敌人：" + f.enemy.name + " · 第 " + (waveIdx + 1) + " / " + f.waves.length + " 波";
    App.toast("⚡ 第 " + (waveIdx + 1) + " 波敌人来袭：" + f.enemy.name);
    SFX.crit();
  }

  /* ---------- 出题 ---------- */
  function quizLabel(kind) {
    if (kind.indexOf("char") === 0) return "🈶 识字挑战";
    if (kind.indexOf("poem") === 0) return "📜 古诗挑战";
    if (kind === "reading") return "📖 阅读理解";
    if (kind === "riddle") return "🤔 脑筋急转弯";
    return "🧠 知识挑战";
  }
  /* 把当前题目组织成一句可朗读的话（孩子不认识字也能做题） */
  function questionReadText(q) {
    if (!q) return "";
    if (q.kind === "listen") {
      var syl = D.SYLLABLES[q.sylIdx];
      return "听一听，选出正确的拼音。例词：" + syl.w + "。选项：" + q.opts.map(function (i) { return D.SYLLABLES[i].s; }).join("，") + "。";
    }
    if (q.kind === "math") {
      var opWord = q.q.op === "+" ? "加" : "减";
      return "算一算。" + q.q.a + " " + opWord + " " + q.q.b + " 等于几？选项：" + q.opts.join("，") + "。";
    }
    if (q.kind === "quiz") {
      var z = q.quiz;
      var s = "题目：" + z.prompt + "。";
      if (z.passage) s += "短文：" + (z.title ? z.title + "。" : "") + z.passage + "。";
      else if (z.show) s += "看这里：" + z.show + "。";
      s += "选项：" + z.opts.map(function (o) { return o.text; }).join("，") + "。";
      return s;
    }
    return "";
  }
  function ask() {
    if (f.dead) return;
    f.busy = false;
    var q = f.dealer.next();
    f.cur = q;
    var qCard = document.getElementById("qCard");
    if (!qCard) return;
    var html =
      '<div class="sub">第 ' + (f.round + 1) + " / " + f.rounds + " 环 · 难度 " + f.rank + " 年级 · 题目随机抽取</div>" +
      (f.combo >= 2 ? '<div class="combo-badge">🔥 连击 x' + f.combo + "</div>" : "");
    if (q.kind === "listen") {
      var syl = D.SYLLABLES[q.sylIdx];
      html +=
        '<div class="q-prompt">👂 听词语，选出拼音</div>' +
        '<button class="btn blue sm" id="sayBtn">🔊 听一听</button>' +
        '<div class="sub" style="margin-top:6px">例词：<b style="color:var(--gold);font-size:20px">' + esc(syl.w) + "</b>" +
        '<br><span style="font-size:11px">听不到声音？家长读一读例词也可以</span></div>' +
        '<div class="opt-grid" style="margin-top:10px">' +
          q.opts.map(function (i) {
            return '<button class="opt" data-i="' + i + '">' + esc(D.SYLLABLES[i].s) + "</button>";
          }).join("") +
        "</div>";
    } else if (q.kind === "math") {
      html +=
        '<div class="q-prompt">🔢 算一算，选答案</div>' +
        '<div style="font-size:34px;font-weight:900;letter-spacing:2px;margin:6px 0">' +
          q.q.a + ' <span style="color:var(--gold)">' + q.q.op + "</span> " + q.q.b + ' = <span style="color:var(--gold)">?</span></div>' +
        '<div class="opt-grid">' +
          q.opts.map(function (v) {
            return '<button class="opt" data-v="' + v + '">' + v + "</button>";
          }).join("") +
        "</div>";
    } else {
      var qz = q.quiz;
      html += '<div class="q-prompt">' + quizLabel(qz.kind) + " · " + esc(qz.prompt) + "</div>";
      if (qz.passage) {
        html += '<div class="passage"><div class="pt">📖 ' + esc(qz.title || "阅读短文") + "</div>" + esc(qz.passage) + "</div>";
      } else if (qz.show) {
        html += '<div class="q-show">' + esc(qz.show) + "</div>";
      }
      if (qz.speak) html += '<button class="btn blue sm" id="sayBtn">🔊 听一听</button>';
      html += '<div class="opt-grid" style="margin-top:10px">' +
        qz.opts.map(function (o, i) {
          return '<button class="opt' + (o.text.length > 6 ? "" : " big") + '" data-o="' + i + '">' + esc(o.text) + "</button>";
        }).join("") + "</div>";
    }
    html += '<button class="btn blue block" id="readQ" style="margin-top:8px">🔊 读题（不认识字可以听）</button>';
    qCard.innerHTML = html;

    var sayBtn = qCard.querySelector("#sayBtn");
    var speakText = q.kind === "listen" ? (D.SYLLABLES[q.sylIdx].w + "。" + D.SYLLABLES[q.sylIdx].w)
      : (q.kind === "quiz" && q.quiz.speak ? q.quiz.speak : null);
    if (sayBtn) {
      sayBtn.addEventListener("click", function () {
        SFX.click();
        Speak.speak(speakText, {
          onFail: function () { App.toast("没有听到声音？请检查手机静音开关或系统中文语音包；家长也可以读一读。"); }
        });
      });
      if (S.state.tts) later(function () { if (!f.dead && f.cur === q) Speak.speak(speakText); }, 350);
    }
    var readQ = qCard.querySelector("#readQ");
    function doRead() {
      SFX.click();
      var txt = questionReadText(q);
      if (txt) Speak.speak(txt, { onFail: function () { App.toast("没有声音？检查静音开关或系统中文语音包。"); } });
    }
    if (readQ) readQ.addEventListener("click", doRead);
    // 点题干/短文/展示文字也能朗读
    qCard.querySelectorAll(".q-prompt,.passage,.q-show").forEach(function (el) {
      el.style.cursor = "pointer";
      el.addEventListener("click", function (ev) {
        if (ev && ev.target && ev.target.closest && ev.target.closest(".opt")) return;
        SFX.click();
        Speak.speak(el.textContent, { onFail: function () { App.toast("没有声音？检查静音开关或系统中文语音包。"); } });
      });
    });
    qCard.querySelectorAll(".opt").forEach(function (b) {
      b.addEventListener("click", function () { onPick(b, q); });
    });
  }

  function updateRage(extra) {
    if (extra) f.rage = Math.min(100, f.rage + extra);
    var wrap = document.getElementById("rageWrap");
    var bar = document.getElementById("rageBar");
    var txt = document.getElementById("rageTxt");
    if (bar) bar.style.width = f.rage + "%";
    if (txt) txt.textContent = f.rage >= 100 ? "⚡ 必杀就绪！" : "怒气 " + f.rage + "%";
    if (wrap) wrap.classList.toggle("full", f.rage >= 100);
  }

  /* ---------- 判定与打击 ---------- */
  function onPick(btn, q) {
    if (f.busy || f.dead) return;
    f.busy = true;
    var right, domain, correctSel;
    if (q.kind === "listen") {
      right = parseInt(btn.getAttribute("data-i"), 10) === q.sylIdx;
      domain = "pinyin";
      correctSel = '.opt[data-i="' + q.sylIdx + '"]';
    } else if (q.kind === "math") {
      right = parseInt(btn.getAttribute("data-v"), 10) === q.q.ans;
      domain = "math";
      correctSel = '.opt[data-v="' + q.q.ans + '"]';
    } else {
      var qz = q.quiz;
      var idx = parseInt(btn.getAttribute("data-o"), 10);
      right = !!(qz.opts[idx] && qz.opts[idx].ok);
      domain = qz.kind.indexOf("char") === 0 ? "char" : (qz.kind.indexOf("poem") === 0 ? "poem" : "reading");
      var ci = -1;
      qz.opts.forEach(function (o, i) { if (o.ok) ci = i; });
      correctSel = '.opt[data-o="' + ci + '"]';
    }
    if (right) {
      f.right++;
      f.combo++;
      f.correctStreak++;
      f.wrongStreak = 0;
      S.recordAnswer(domain, true);
      if (q.kind === "listen") {
        var syl = D.SYLLABLES[q.sylIdx];
        S.recordListen(true);
        S.bumpMastery(syl.s, !q._hadWrong);
        if (f.masteredInFight.indexOf(syl.s) === -1) f.masteredInFight.push(syl.s);
      } else if (q.kind === "math") {
        S.recordMath(true);
      } else if (q.quiz.kind.indexOf("char") === 0) {
        S.bumpChar(q.quiz.show || "", !q._hadWrong);
      }
      // 每一题都即时成长（蒙氏：小步进步即时反馈）
      S.addXP(1);
      updateRage(26);
      var ultimate = f.rage >= 100;
      if (ultimate) { updateRage(); }
      btn.classList.add("right");
      SFX.correct();
      var crit = Math.random() < (f.dino.crit || 0.15);
      var comboBonus = Math.min(f.combo - 1, 6) * 2;
      var dmg = f.dino.baseDmg + D.rnd(0, 5) + comboBonus;
      if (crit) dmg = Math.round(dmg * 1.6);
      if (ultimate) dmg = Math.round(dmg * 2.2);
      if (f.combo >= 3) App.toast("🔥 连击 x" + f.combo + "！伤害 +" + comboBonus);
      attackEnemy(dmg, crit, ultimate);
    } else {
      f.combo = 0;
      f.correctStreak = 0;
      f.wrongStreak++;
      btn.classList.add("wrong");
      SFX.wrong();
      S.recordAnswer(domain, false);
      if (q.kind === "listen") S.recordListen(false);
      if (q.kind === "math") S.recordMath(false);
      var sel = document.getElementById("qCard");
      if (sel) {
        var correct = sel.querySelector(correctSel);
        if (correct) correct.classList.add("right");
      }
      var qzq = q.kind === "quiz" ? q.quiz : null;
      setLine(qzq && qzq.explain ? "💡 " + qzq.explain : "💡 别灰心，看看正确答案，下一题一定行！");
      later(function () { enemyAttack(); }, 900);
    }
  }
  function setLine(t) {
    var l = document.getElementById("battleLine");
    if (l) l.innerHTML = t;
  }

  /* 顿帧（打击停顿）：done 在 ms 毫秒后执行 */
  function hitPause(done, ms) { later(done, ms); }

  function attackEnemy(dmg, crit, ultimate) {
    var stage = document.getElementById("stage");
    var eHit = document.getElementById("enemyHit");
    var dHit = document.getElementById("dinoHit");
    var eBar = document.getElementById("eHpBar");
    var eTxt = document.getElementById("eHpTxt");
    SFX[crit || ultimate ? "crit" : "hit"]();
    // 恐龙前扑 + 白闪 + 震屏 + 受击闪白
    if (dHit) {
      dHit.classList.remove("rdino-attack");
      void dHit.offsetWidth;
      dHit.classList.add("rdino-attack");
      later(function () { if (dHit) dHit.classList.remove("rdino-attack"); }, 340);
    }
    if (ultimate && stage) {
      var burst = document.createElement("div");
      burst.className = "ultimate-burst";
      stage.appendChild(burst);
      setTimeout(function () { if (burst.parentNode) burst.parentNode.removeChild(burst); }, 800);
      setLine("⚡ <b>究极必杀·龙神冲击！</b> 怒气全满，一击造成成倍伤害！");
      App.toast("⚡ 怒气全满！究极必杀！！");
    } else if (crit) {
      setLine("💥 <b>会心一击！</b> 答得又快又准，伤害翻倍！");
    } else {
      setLine("🗡️ 答对了！恐龙冲上去攻击，怪兽受到 <b>" + dmg + "</b> 点伤害。");
    }
    stage.classList.add("shake");
    later(function () { stage.classList.remove("shake"); }, 400);
    stage.classList.add("flash");
    later(function () { stage.classList.remove("flash"); }, 180);
    eHit.classList.add("hitflash");
    later(function () { eHit.classList.remove("hitflash"); }, 240);
    // 伤害数字
    spawnDmg(stage, crit ? "💥" + dmg : dmg, crit, false);
    // 扣血（血量是闯关进度反馈；通关条件是读完五环，见红线"读完才增层"）
    f.enemy.hp = Math.max(0, f.enemy.hp - dmg);
    var pct = Math.round(f.enemy.hp / f.enemy.maxHp * 100);
    eBar.style.width = pct + "%";
    eTxt.textContent = f.enemy.hp + " / " + f.enemy.maxHp;
    if (f.enemy.hp <= 0 && !f.enemyDown) {
      f.enemyDown = true;
      App.toast("💫 怪兽被击晕了！继续答完本层～");
    }
    // 顿帧后再继续
    hitPause(function () {
      if (f.dead) return;
      nextRound();
    }, ultimate ? 700 : (crit ? 500 : 420));
  }

  function enemyAttack() {
    if (f.dead) return;
    var stage = document.getElementById("stage");
    var dHit = document.getElementById("dinoHit");
    var eHit = document.getElementById("enemyHit");
    var dBar = document.getElementById("dHpBar");
    var dTxt = document.getElementById("dHpTxt");
    var dmg = Math.max(1, f.enemy.dmg + D.rnd(-1, 2));
    SFX.crit();
    if (eHit) {
      eHit.classList.remove("rdino-attack-enemy");
      void eHit.offsetWidth;
      eHit.classList.add("rdino-attack-enemy");
      later(function () { if (eHit) eHit.classList.remove("rdino-attack-enemy"); }, 340);
    }
    stage.classList.add("shake");
    later(function () { stage.classList.remove("shake"); }, 400);
    dHit.classList.add("hitflash");
    later(function () { dHit.classList.remove("hitflash"); }, 240);
    spawnDmg(stage, "-" + dmg, false, true);
    f.dino.hp = Math.max(0, f.dino.hp - dmg);
    var pct = Math.round(f.dino.hp / f.dino.maxHp * 100);
    dBar.style.width = pct + "%";
    dTxt.textContent = f.dino.hp + " / " + f.dino.maxHp;
    hitPause(function () {
      if (f.dead) return;
      if (f.dino.hp <= 0) { defeat(); return; }
      nextRound();
    }, 500);
  }

  function spawnDmg(stage, text, crit, onPlayer) {
    var el = document.createElement("div");
    el.className = "float-dmg" + (crit ? " crit" : "");
    el.textContent = text;
    el.style.left = onPlayer ? "14%" : "66%";
    el.style.top = onPlayer ? "42%" : "16%";
    stage.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
  }

  function pushUsedKeys() {
    if (f && f.dealer && !f.pushedRecent) {
      f.pushedRecent = true;
      try { S.pushRecent(f.dealer.usedKeys()); } catch (e) {}
    }
  }

  function nextRound() {
    if (f.dead) return;
    f.round++;
    // 远征：进入下一波 → 换更强敌人
    if (f.mode === "expedition") {
      var nextWave = f.wave + 1;
      if (f.waves[nextWave] && f.round >= f.waves[nextWave].offset) spawnWave(nextWave);
    }
    if (f.round >= f.rounds) {
      // 读完本层全部环 → 通关（红线 R4：读完就增层，冒险完成即 +1 层）
      if (f.mode === "adv") {
        S.state.layer += 1;
        S.save();
      }
      victory(true);
      return;
    }
    ask();
  }

  /* ---------- 胜负 ---------- */
  function victory(cleared) {
    if (f.dead) return;
    f.dead = true;
    pushUsedKeys();
    S.recordBattle(true);
    // 自适应挑战：连续答对 4 题 → 难度 +1；连续答错 2 题 → 降低一档
    var streak = f.correctStreak >= 4 ? 4 : (f.wrongStreak >= 2 ? -2 : 0);
    var oldChallenge = f.challenge;
    var newChallenge = S.updateChallenge(streak);
    var tierBonus = (ENEMY_TIER[f.enemy.tier] || ENEMY_TIER.normal).stars || 0;
    var baseStars, xp, reason;
    if (f.mode === "myth") { baseStars = 12 + f.layer * 3; xp = 25; reason = "神兽试炼胜利"; }
    else if (f.mode === "boss") { baseStars = 8 + f.layer * 3; xp = 18; reason = "首领挑战胜利"; }
    else if (f.mode === "expedition") { baseStars = 10 + f.layer * 3; xp = 22; reason = "远征成功"; }
    else { baseStars = 3 + f.layer * 2 + tierBonus; xp = 10 + tierBonus; reason = "爬塔第" + f.layer + "层通关"; }
    var got = J.grantPass(baseStars, xp, reason);
    /* v98：打赢神话级 boss 才谈收服 —— 任务做完是"可以唤醒"，打赢是"它认你"；
     * 两条路都能到手（孩子自己选），但孩子得真打过一场才知道它有多难。 */
    var mythRes = null;
    var mythId = f.enemy && f.enemy.spec;
    if (mythId && D.MYTH[mythId]) {
      var mb = (S.state.mythBeaten && typeof S.state.mythBeaten === "object") ? S.state.mythBeaten : (S.state.mythBeaten = {});
      mb[mythId] = 1;
      var owned = !!(window.Myth && window.Myth._owned && window.Myth._owned(mythId));
      var can = !!(window.Myth && window.Myth._canWake && window.Myth._canWake(mythId));
      if (!owned && can && window.Myth && window.Myth._wake) { window.Myth._wake(mythId); owned = true; }
      mythRes = { id: mythId, name: D.MYTH[mythId].name, owned: owned, can: can };
      S.save();
    }
    var eggDrop = Math.random() < (f.mode === "expedition" ? 0.75 : 0.3);
    if (eggDrop) { S.state.eggs += 1; S.save(); }
    var acc = f.rounds ? Math.round(f.right / f.rounds * 100) : 0;
    var rating = acc >= 95 ? "S" : acc >= 80 ? "A" : acc >= 60 ? "B" : "C";
    var ratingTxt = { S: "完美！知识就是最强的武器！", A: "非常棒！继续保持！", B: "不错，再练一次会更稳！", C: "完成就是进步，继续加油！" }[rating];
    S.addGrowth(modeLabel(f.mode) + "胜利（评级 " + rating + "）", "⚔️");
    SFX.win();
    App.confetti();
    App.starBurst();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card" style="text-align:center">' +
        '<div style="font-size:56px">🏆</div>' +
        "<h2>胜利！ 评级 " + rating + "</h2>" +
        '<div class="sub">' + ratingTxt + "</div>" +
        '<div class="hit-target" id="winDino" style="max-width:280px;margin:0 auto"></div>' +
        '<div class="char-big" style="color:var(--gold)">+⭐ ' + got + "</div>" +
        (mythRes ? '<div class="sub" style="color:' + (mythRes.owned ? '#7be3a9' : '#ffd27a') + '">🐲 ' +
          (mythRes.owned ? "你打赢了「" + esc(mythRes.name) + "」，它认你了 —— 已经收服，去神兽阁看看它"
                         : "你打赢了「" + esc(mythRes.name) + "」，可它还没服气：把它的功课做完再来找它") + "</div>" : "") +
        (f.mode === "adv" ? '<div class="sub">🗼 冒险层数 +1，现在是第 ' + S.state.layer + " 层</div>" : "") +
        (f.mode === "expedition" ? '<div class="sub">🧭 远征完成！' + f.waves.length + " 波敌人全部击败</div>" : "") +
        '<div class="sub">📈 成长 +' + xp + " XP" + (eggDrop ? " · 🥚 掉落一颗恐龙蛋！" : "") + "</div>" +
        (newChallenge !== oldChallenge ? '<div class="sub" style="color:var(--gold)">🎯 题目难度调整为 ' + (f.grade + newChallenge) + " 年级" + (newChallenge > oldChallenge ? "（你太厉害了，自动升档！）" : "（先稳稳基础）") + "</div>" : "") +
        (f.masteredInFight.length ? '<div class="sub" style="color:var(--green)">🎓 本场掌握 ' + f.masteredInFight.length + " 个音节：" + esc(f.masteredInFight.slice(0, 6).join(" ")) + "</div>" : "") +
        '<div class="sub">答对 ' + f.right + " / " + f.rounds + " 环" + (f.combo >= 3 ? " · 最高连击 x" + f.combo : "") + "</div>" +
      "</div>" +
      growthCard() +
      '<div class="btn-row">' +
        '<button class="btn block" id="winAgain">' + (f.mode === "myth" ? "再打一场" : (f.mode === "adv" ? "继续爬塔" : (f.mode === "expedition" ? "再来一次远征" : "再战首领"))) + "</button>" +
      "</div>" +
      '<button class="btn ghost block" id="winBack" style="margin-top:10px">回小岛看成长</button>' +
      "</div>";
    var wm = Dino.mount(view.querySelector("#winDino"), {
      spec: f.dino.id, tier: f.dino.tier, stage: S.shownStage(f.dino), equip: f.dino.equip, interactive: false, portrait: true
    });
    Dino.dance(wm);
    view.querySelector("#winAgain").addEventListener("click", function () { start(f.mode); });
    view.querySelector("#winBack").addEventListener("click", function () { App.go("home"); });
  }

  function defeat() {
    if (f.dead) return;
    f.dead = true;
    pushUsedKeys();
    S.recordBattle(false);
    // 连错多时把难度降回去，避免孩子受挫
    var newChallenge = S.updateChallenge(f.wrongStreak >= 2 ? -2 : 0);
    SFX.lose();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card" style="text-align:center">' +
        '<div style="font-size:56px">💪</div>' +
        "<h2>差一点点！</h2>" +
        '<div class="sub">失败不会扣星星，也不会变弱。休息一下，再去学院练一练，恐龙会更强！</div>' +
        '<div class="sub">答对 ' + f.right + " / " + f.rounds + " 环 · 本场也学到了 " + f.right + " 个知识点</div>" +
        '<div class="sub" style="color:var(--sub)">题目难度 ' + f.rank + " 年级 · 连续答错会自动降档保护信心</div>" +
      "</div>" +
      '<button class="btn block" id="loseRetry">🔁 再试一次</button>' +
      '<button class="btn ghost block" id="loseBack" style="margin-top:10px">去学院练习</button>' +
      "</div>";
    view.querySelector("#loseRetry").addEventListener("click", function () { start(f.mode); });
    view.querySelector("#loseBack").addEventListener("click", function () { App.go("academy"); });
  }

  /* 成长可视化：五阶段经验条 + 下一形态 */
  function growthCard() {
    var d = S.getActive();
    var cur = d.xp, need = S.stageNeed(d.stage);
    var prev = d.stage > 0 ? (S.stageNeed(d.stage - 1) || 0) : 0;
    var pct = need ? Math.min(100, Math.round((cur - prev) / Math.max(1, need - prev) * 100)) : 100;
    var html =
      '<div class="card">' +
        '<div class="bar-label"><span>🦖 ' + esc(d.name) + " · " + esc(D.stageName(d.stage)) + "</span><b>XP " + cur + (need ? " / " + need : "") + "</b></div>" +
        '<div class="bar blue"><i style="width:' + pct + '%"></i></div>' +
        (need ? '<div class="sub" style="margin-top:6px">再积累 ' + Math.max(0, need - cur) + " XP 进化到「" + esc(D.stageName(d.stage + 1)) + "」！</div>"
              : '<div class="sub" style="margin-top:6px;color:var(--gold)">🌟 已达究极进化体！</div>') +
      "</div>";
    return html;
  }

  window.Battle = {
    render: render, setApp: setApp, cleanup: cleanup, startMyth: startMyth,
    /* 测试用调试钩子（不影响运行时） */
    _debug: function () { return { get f() { return f; }, start: start, ask: ask, onPick: onPick, victory: victory }; }
  };
})(this);
