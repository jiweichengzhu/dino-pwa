/* ===== 2D 横版闯关（地下城风格）=====
 * - 平面（横版）战斗场景：玩家恐龙在左、随机怪物在右
 * - 怪物随机：种类/名字/血量/攻击随机，共 5 关，最后一关是首领
 * - 题目随机：识字/古诗/阅读/脑筋急转弯（含朗读按钮）
 * - 打怪掉落：装备/装扮、星星、经验；全自动写入存档
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX, Dino = window.Dino, App = null;

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  var MAX_ROOMS = 5;
  var MONSTERS = [
    { key: "beast", name: "暗影迅猛龙", tier: 1, hpK: 1.0, atkK: 1.0, cls: "s1" },
    { key: "golem", name: "岩石魔像", tier: 1, hpK: 1.35, atkK: 0.85, cls: "s1" },
    { key: "venom", name: "剧毒剑龙", tier: 2, hpK: 1.2, atkK: 1.1, cls: "s2" },
    { key: "frost", name: "冰霜角龙", tier: 2, hpK: 1.3, atkK: 1.0, cls: "s2" },
    { key: "wraith", name: "幽冥翼龙", tier: 2, hpK: 1.05, atkK: 1.2, cls: "s2" },
    { key: "flame", name: "烈焰蜥蜴", tier: 2, hpK: 1.2, atkK: 1.25, cls: "s2" },
    { key: "shadow", name: "暗影魔龙", tier: 3, hpK: 2.0, atkK: 1.45, cls: "boss", boss: true }
  ];
  var PREFIX = ["", "", "狂暴的", "暗影", "剧毒", "冰霜", "熔岩", "幽冥"];

  var dg = null;
  var App2 = null;

  function state() {
    return dg ? {
      get room() { return dg.room; }, get mode() { return dg.mode; },
      get monster() { return dg.monster; }, get player() { return dg.player; },
      get q() { return dg.q; }, get busy() { return dg.busy; },
      get lootShown() { return dg.lootShown; }, get runLoot() { return dg.runLoot; }
    } : null;
  }

  function rankOf() {
    var st = S.state;
    var grade = st.gradeLevel || 1;
    var adv = st.allowAdvance ? (st.challenge || 0) : 0;
    return Math.max(1, Math.min(8, grade + adv + Math.floor((st.layer || 1) / 3)));
  }

  function pickQuestion() {
    var rank = rankOf();
    var allow = ["char_pinyin", "char_word", "char_listen", "poem_next", "poem_author", "poem_title", "reading", "riddle"];
    var q = null, tries = 0;
    while (tries++ < 20) {
      q = window.Quiz.any(rank, false, allow);
      if (!q) break;
      if (!dg.used[q.key]) break;
    }
    if (!q) q = window.Quiz.riddle(rank, false);
    if (q) dg.used[q.key] = 1;
    return q;
  }

  function label(q) {
    if (!q) return "";
    var k = q.kind || "";
    if (k === "riddle") return "🤔 脑筋急转弯";
    if (k === "reading") return "📖 阅读理解";
    if (k.indexOf("poem") === 0) return "📜 古诗挑战";
    if (k.indexOf("char") === 0) return "🈶 识字挑战";
    return "🧠 知识挑战";
  }

  function readText(q) {
    if (!q) return "";
    var s = "";
    if (q.speak) s += "听一听：" + q.speak + "。";
    s += (q.prompt || "") + "。";
    if (q.passage) s += "短文：" + (q.title ? q.title + "。" : "") + q.passage + "。";
    s += "选项：" + (q.opts || []).map(function (o) { return o.text; }).join("，") + "。";
    return s;
  }

  function rollGearRarity(boss) {
    var rates = D.RARITY_RATES || [0.58, 0.27, 0.11, 0.032, 0.008];
    var r = Math.random() * (boss ? 0.72 : 1);
    var acc = 0;
    for (var i = 0; i < rates.length; i++) { acc += rates[i]; if (r < acc) return i + 1; }
    return 1;
  }

  function rollLoot(boss) {
    var out = [];
    var xp = 4 + dg.room * 3 + (boss ? 12 : 0);
    S.addXP(xp);
    out.push({ type: "xp", n: xp });
    var star = boss ? 12 + dg.room * 3 : 2 + dg.room;
    S.grantStars(star);
    S.save();
    out.push({ type: "star", n: star });
    var rate = boss ? 0.9 : 0.42;
    if (Math.random() < rate && D.GEAR_SLOTS && D.GEAR_ITEMS) {
      var rar = rollGearRarity(boss);
      var slot = D.GEAR_SLOTS[D.rnd(0, D.GEAR_SLOTS.length - 1)];
      var pool = (D.GEAR_ITEMS[slot.id] || []).filter(function (it) { return it.tier === rar; });
      if (!pool.length) pool = (D.GEAR_ITEMS[slot.id] || []).filter(function (it) { return it.tier <= rar; });
      var it = pool[D.rnd(0, pool.length - 1)];
      if (it) {
        var owned = S.state.gear.some(function (g) { return g.id === it.id; });
        if (!owned) {
          S.state.gear.push({ id: it.id, slot: slot.id });
          S.save();
          out.push({ type: "gear", item: it, slot: slot, rarity: rar });
        } else {
          var shard = rar * 4;
          S.addXP(shard);
          out.push({ type: "shard", item: it, slot: slot, rarity: rar, n: shard });
        }
      }
    }
    S.addGrowth("2D 闯关击败「" + dg.monster.name + "」", "🗡️");
    return out;
  }

  /* ---------- 怪物生成 ---------- */
  function spawnMonster(boss) {
    var base;
    if (boss) base = MONSTERS[MONSTERS.length - 1];
    else {
      var pool = MONSTERS.slice(0, MONSTERS.length - 1);
      base = pool[D.rnd(0, pool.length - 1)];
    }
    var layer = S.state.layer || 1;
    var hp = Math.round((26 + dg.room * 10 + layer * 5) * base.hpK * (1 + dg.rank * 0.06));
    var atk = Math.round((4 + dg.room * 2 + layer * 1.2) * base.atkK * (1 + dg.rank * 0.04));
    var pre = PREFIX[D.rnd(0, PREFIX.length - 1)];
    dg.monster = {
      key: base.key, name: pre + base.name, boss: !!base.boss, tier: base.tier,
      hp: hp, maxHp: hp, atk: atk, alive: true
    };
  }

  function roomMonsterCount(room) {
    if (room >= MAX_ROOMS) return 1;
    if (room === 1) return 1 + (Math.random() < 0.35 ? 1 : 0);
    if (room === 2) return 2;
    if (room === 3) return 2 + (Math.random() < 0.4 ? 1 : 0);
    return 3;
  }

  /* ---------- 界面 ---------- */
  function enemyCuteSrc() {
    try {
      var imgs = window.SPRITE_DATA && window.SPRITE_DATA.images;
      return (dg.wildCute && imgs && imgs["cute_" + dg.wildCute]) || "";
    } catch (e) { return ""; }
  }
  function mountEnemy(el) {
    if (!el) return;
    el.innerHTML = "";
    // 野外遭遇：敌人用原来的写实恐龙形象
    if (dg.wildEnemy) {
      Dino.mount(el, { enemy: dg.wildEnemy, interactive: false });
      return;
    }
    var src = enemyCuteSrc();
    if (src) {
      var im = document.createElement("img");
      im.className = "dgn-cute-enemy";
      im.src = src;
      im.alt = "";
      el.appendChild(im);
    } else {
      Dino.mount(el, { enemy: dg.monster.key, interactive: false });
    }
  }

  function renderScene() {
    var view = document.getElementById("view");
    var power = S.dinoPower(S.getActive());
    dg.player = { hp: power.hp, maxHp: power.hp, atk: power.atk, crit: power.crit };
    var d = S.getActive();
    var topTag = dg.wildName ? ("野外遭遇 · " + esc(dg.wildName)) : ("第 <b id=\"dgnRoom\">1</b> / " + MAX_ROOMS + " 关 · 难度 " + dg.rank + " 年级");
    view.innerHTML =
      '<div class="view dgn-view">' +
      '<div class="dgn-top">' +
        '<button class="btn ghost sm" id="dgnFlee">🏳️ 撤退</button>' +
        '<div class="dgn-stage-tag">' + topTag + "</div>" +
        '<div class="dgn-star-pill">⭐ <b id="dgnStars">' + S.state.stars + "</b></div>" +
      "</div>" +
      '<div class="dgn-stage" id="dgnStage">' +
        '<div class="dgn-sky"></div><div class="dgn-bg-far"></div><div class="dgn-bg-near"></div>' +
        '<div class="dgn-ground"></div>' +
        '<div class="dgn-door" id="dgnDoor"></div>' +
        '<div class="dgn-hp dgn-hp-player"><div class="bar"><i id="dgnPHp" style="width:100%"></i></div><span id="dgnPHpTxt"></span></div>' +
        '<div class="dgn-hp dgn-hp-enemy"><div class="bar"><i id="dgnEHp" style="width:100%"></i></div><span id="dgnEHpTxt"></span></div>' +
        '<div class="dgn-actor dgn-player" id="dgnPlayer"></div>' +
        '<div class="dgn-actor dgn-enemy" id="dgnEnemy"></div>' +
        '<div class="dgn-fx" id="dgnFx"></div>' +
        '<div class="dgn-banner" id="dgnBanner"></div>' +
      "</div>" +
      '<div class="dgn-q" id="dgnQ"></div>' +
      "</div>";
    Dino.mount(view.querySelector("#dgnPlayer"), { spec: d.id, tier: d.tier, stage: (S.shownStage ? S.shownStage(d) : d.stage), equip: d.equip, interactive: false, portrait: true });
    mountEnemy(view.querySelector("#dgnEnemy"));
    view.querySelector("#dgnFlee").addEventListener("click", function () {
      SFX.click();
      var cb = dg && dg.onBack;
      cleanup();
      if (cb) cb("flee");
      else if (window.Battle) window.Battle.render();
      else if (App) App.go("battle");
    });
    updateHpBars();
    banner(dg.wildName ? (dg.wildName + " 出现了！") : ("第 " + dg.room + " 关"));
    setTimeout(function () { if (dg) askView(); }, 550);
  }

  function updateHpBars() {
    var p = dg.player, m = dg.monster;
    var pct = Math.max(0, Math.round(p.hp / p.maxHp * 100));
    var mpct = Math.max(0, Math.round(m.hp / m.maxHp * 100));
    var pb = document.getElementById("dgnPHp"), mb = document.getElementById("dgnEHp");
    if (pb) pb.style.width = pct + "%";
    if (mb) mb.style.width = mpct + "%";
    var pt = document.getElementById("dgnPHpTxt"), mt = document.getElementById("dgnEHpTxt");
    if (pt) pt.textContent = "我方 " + (D.SPECIES[S.getActive().id] ? D.SPECIES[S.getActive().id].name : "恐龙") + " ❤" + Math.max(0, p.hp) + " / " + p.maxHp;
    if (mt) mt.textContent = esc(dg.monster.name) + " ❤" + Math.max(0, m.hp) + " / " + m.maxHp;
    var st = document.getElementById("dgnStars");
    if (st) st.textContent = S.state.stars;
    var rm = document.getElementById("dgnRoom");
    if (rm) rm.textContent = dg.room;
  }

  function banner(text) {
    var b = document.getElementById("dgnBanner");
    if (!b) return;
    b.textContent = text;
    b.classList.remove("show");
    void b.offsetWidth;
    b.classList.add("show");
    setTimeout(function () { if (b) b.classList.remove("show"); }, 1400);
  }

  function spawnEnemyVisual() {
    var el = document.getElementById("dgnEnemy");
    if (!el) return;
    mountEnemy(el);
    el.classList.remove("spawn");
    void el.offsetWidth;
    el.classList.add("spawn");
    updateHpBars();
  }

  function askView() {
    if (!dg) return;
    dg.busy = false;
    var q = pickQuestion();
    dg.q = q;
    var box = document.getElementById("dgnQ");
    if (!box) return;
    if (!q) { box.innerHTML = '<div class="dgn-qhead">题库加载中…</div>'; return; }
    var opts = (q.opts || []).map(function (o, i) {
      return '<button class="opt dgn-opt' + (o.text.length > 6 ? "" : " big") + '" data-o="' + i + '">' + esc(o.text) + "</button>";
    }).join("");
    box.innerHTML =
      '<div class="dgn-qhead">' + label(q) +
        (dg.combo >= 2 ? ' <span class="dgn-combo">🔥 连击 x' + dg.combo + "</span>" : "") +
        (dg.combo >= 2 ? ' <span class="dgn-energy">⚡ 再答对 1 题放必杀！</span>' : "") +
      "</div>" +
      '<div class="dgn-qprompt">' + esc(q.prompt || "") + "</div>" +
      (q.passage ? '<div class="dgn-passage">' + esc(q.passage) + "</div>" : "") +
      (q.show && !q.passage ? '<div class="dgn-show">' + esc(q.show) + "</div>" : "") +
      '<div class="dgn-opts">' + opts + "</div>" +
      '<div class="btn-row" style="margin-top:8px">' +
        (q.speak ? '<button class="btn blue sm" id="dgnSay">🔊 听一听</button>' : "") +
        '<button class="btn blue sm" id="dgnRead">🔊 读题</button>' +
        '<button class="btn ghost sm" id="dgnTip">💡 跳过这题</button>' +
      "</div>" +
      '<div class="dgn-fb" id="dgnFb"></div>';
    var sayBtn = box.querySelector("#dgnSay");
    if (sayBtn) {
      sayBtn.addEventListener("click", function () {
        SFX.click();
        if (window.Speak) window.Speak.speak(q.speak, { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包"); } });
      });
      if (S.state.tts) later(function () { if (dg && dg.q === q) { try { Speak.speak(q.speak); } catch (e) {} } }, 400);
    }
    box.querySelector("#dgnRead").addEventListener("click", function () {
      SFX.click();
      var fbTxt = readText(q);
      var failOpt = { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包"); } };
      var parts = (window.Quiz && window.Quiz.readParts) ? window.Quiz.readParts(q) : [];
      if (window.Speak && window.Speak.speakParts && parts.length) window.Speak.speakParts(parts, fbTxt, failOpt);
      else if (window.Speak) window.Speak.speak(fbTxt, failOpt);
    });
    box.querySelector("#dgnTip").addEventListener("click", function () {
      if (dg.busy) return;
      dg.busy = true;
      box.querySelector("#dgnFb").innerHTML = '<span class="fb-no">跳过不算对，下一题继续加油！</span>';
      setTimeout(function () { if (dg) askView(); }, 500);
    });
    box.querySelectorAll(".dgn-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = parseInt(b.getAttribute("data-o"), 10);
        pickOption(i);
      });
    });
  }

  function pickOption(i) {
    if (!dg || dg.busy || !dg.q) return;
    dg.busy = true;
    var q = dg.q;
    var ok = q.opts[i] && q.opts[i].ok;
    var fb = document.getElementById("dgnFb");
    if (ok) {
      SFX.correct();
      S.recordAnswer("dungeon", true, true);
      dg.combo++;
      if (fb) fb.innerHTML = '<span class="fb-ok">✅ ' + (q.explain ? esc(q.explain) : "答对了！") + "</span>";
      playerAttack();
    } else {
      SFX.wrong();
      S.recordAnswer("dungeon", false);
      dg.combo = 0;
      if (fb) fb.innerHTML = '<span class="fb-no">❌ ' + (q.explain ? esc(q.explain) : "答错了，怪物反击！") + "</span>";
      enemyAttack();
    }
  }

  var ATK_CLASSES = ["atk-bite", "atk-claw", "atk-tail", "atk-head", "atk-horn", "atk-stomp", "atk-charge", "atk-wing", "atk-neck", "atk-roar"];
  var TONE_COLOR = {
    bite: "#ffd166", claw: "#ff9a57", tail: "#7fd0ff", head: "#ffe6a8", horn: "#ffd166",
    stomp: "#d08a4e", charge: "#ffffff", wing: "#9be7ff", neck: "#8ab4ff", roar: "#ffb347"
  };
  function showMove(move, isUlt) {
    var stage = document.getElementById("dgnStage");
    if (!stage || !move) return;
    var el = document.createElement("div");
    el.className = "dgn-move" + (isUlt ? " ult" : "");
    el.textContent = (isUlt ? "💥 " : "") + move.name + (isUlt ? "（必杀）" : "");
    stage.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 950);
  }
  function playAttackAnim(el, type) {
    if (!el) return;
    ATK_CLASSES.forEach(function (c) { el.classList.remove(c); });
    void el.offsetWidth;
    var cls = "atk-" + (type || "bite");
    if (ATK_CLASSES.indexOf(cls) === -1) cls = "atk-bite";
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 720);
  }
  function playerAttack() {
    if (!dg || !dg.monster) return;
    var spec = S.getActive();
    var d = S.dinoPower(spec);
    var isUlt = dg.combo >= 3;
    var move = null;
    if (window.MOVES) move = isUlt ? window.MOVES.ultimate(spec.id) : window.MOVES.randomNormal(spec.id);
    if (!move) move = { name: "猛击", type: "bite", fx: "impact", sfx: "hit" };
    if (isUlt) dg.combo = 0;
    var mult = isUlt ? 2.6 : 1;
    var crit = Math.random() < (d.crit || 0.1);
    var dmg = Math.max(1, Math.round(d.atk * (0.9 + Math.random() * 0.25) * (1 + dg.combo * 0.1) * (crit ? 1.8 : 1) * mult));
    dg.monster.hp -= dmg;
    var stage = document.getElementById("dgnStage");
    var pl = document.getElementById("dgnPlayer");
    var en = document.getElementById("dgnEnemy");
    if (window.FX) {
      FX.play(isUlt ? "ult" : (move.sfx || "hit"));
      if (!isUlt) FX.play("roar");
      var fxCls = isUlt ? "ultimate" : (move.fx || "impact");
      FX.spawnFx(stage, fxCls, 66, 46, isUlt ? 1200 : 850);
      if (FX.toneFx) FX.toneFx(stage, TONE_COLOR[move.type] || "#ffd166", isUlt);
      FX.floatText(stage, "-" + dmg + (crit ? " 暴击!" : ""), "crit", 66, 42);
      if (isUlt) {
        FX.shake(stage);
        FX.flash(stage);
        FX.spawnFx(stage, "ultimate", 70, 52, 1300);
        FX.spawnFx(stage, "impact2", 60, 40, 800);
        FX.spawnFx(stage, "impact", 74, 42, 750);
      } else if (crit) {
        FX.flash(stage);
        FX.shake(stage);
      }
    }
    showMove(move, isUlt);
    playAttackAnim(pl, move.type);
    if (en) { en.classList.remove("hit"); void en.offsetWidth; en.classList.add("hit"); }
    if (window.SFX && SFX.crit && crit && !isUlt) SFX.crit();
    updateHpBars();
    if (dg.monster.hp <= 0) {
      dg.monster.alive = false;
      setTimeout(killMonster, isUlt ? 700 : 420);
    } else {
      setTimeout(function () { if (dg) askView(); }, isUlt ? 1050 : 850);
    }
  }

  function enemyAttack() {
    if (!dg || !dg.monster || !dg.player) return;
    var dmg = Math.max(1, Math.round(dg.monster.atk * (0.85 + Math.random() * 0.3) * (1 + dg.rank * 0.03)));
    dg.player.hp -= dmg;
    var stage = document.getElementById("dgnStage");
    var pl = document.getElementById("dgnPlayer");
    if (window.FX) {
      FX.play("hit");
      FX.spawnFx(stage, "impact", 28, 50, 700);
      FX.floatText(stage, "-" + dmg, "bad", 28, 42);
      FX.shake(stage);
    }
    if (pl) { pl.classList.remove("hit"); void pl.offsetWidth; pl.classList.add("hit"); }
    updateHpBars();
    if (dg.player.hp <= 0) {
      setTimeout(defeatView, 600);
    } else {
      setTimeout(function () { if (dg) askView(); }, 880);
    }
  }

  function lootHTML(loot) {
    return loot.map(function (l) {
      if (l.type === "gear") {
        var rname = D.RARITIES && D.RARITIES[l.rarity - 1] ? D.RARITIES[l.rarity - 1].name : "";
        return '<div class="dgn-loot-row gear">🎁 掉落装备：<b class="' + (D.rarityClass ? D.rarityClass(l.item.tier) : "") + '">' + esc(rname + "·" + l.item.name) + "</b>（" + esc(l.slot.name) + "）</div>";
      }
      if (l.type === "shard") return '<div class="dgn-loot-row">🔩 重复装备「' + esc(l.item.name) + "」→ 转化为 " + l.n + " XP</div>";
      if (l.type === "star") return '<div class="dgn-loot-row">⭐ 星星 +' + l.n + "</div>";
      if (l.type === "xp") return '<div class="dgn-loot-row">📈 经验 +' + l.n + "</div>";
      return "";
    }).join("");
  }

  function killMonster() {
    if (!dg || !dg.monster) return;
    var loot = rollLoot(dg.monster.boss);
    dg.runLoot = dg.runLoot.concat(loot);
    dg.lootShown = loot;
    dg.mode = "loot";
    var box = document.getElementById("dgnQ");
    if (!box) return;
    var next = "";
    if (dg.monster.boss) next = "通关";
    else if (dg.monstersLeft <= 0) next = "进下一关";
    else next = "继续战斗";
    box.innerHTML =
      '<div class="dgn-qhead">🏆 击败 ' + esc(dg.monster.name) + "！</div>" +
      '<div class="dgn-loot">' + lootHTML(loot) + "</div>" +
      '<button class="btn green block" id="dgnNext" style="margin-top:10px">' +
        (dg.wild ? "结束战斗，回小岛" : (dg.monster.boss ? "领取奖励，通关！" : (dg.monstersLeft <= 0 ? "打开下一关大门 →" : "继续 →"))) +
      "</button>";
    box.querySelector("#dgnNext").addEventListener("click", function () {
      SFX.click();
      if (dg.wild) { victoryView(); return; }
      if (dg.monster.boss) { victoryView(); return; }
      dg.monstersLeft--;
      if (dg.monstersLeft <= 0) nextRoom();
      else nextMonster();
    });
  }

  function nextMonster() {
    dg.mode = "fight";
    spawnMonster(false);
    spawnEnemyVisual();
    banner(dg.monster.name);
    setTimeout(function () { if (dg) askView(); }, 500);
  }

  function nextRoom() {
    dg.room++;
    dg.heal = Math.round(dg.player.maxHp * 0.18);
    dg.player.hp = Math.min(dg.player.maxHp, dg.player.hp + dg.heal);
    dg.used = {};
    if (dg.room > MAX_ROOMS) { victoryView(); return; }
    dg.monstersLeft = roomMonsterCount(dg.room);
    spawnMonster(dg.room >= MAX_ROOMS);
    dg.mode = "fight";
    var stage = document.getElementById("dgnStage");
    if (stage) { stage.classList.remove("advance"); void stage.offsetWidth; stage.classList.add("advance"); }
    var roomEl = document.getElementById("dgnRoom");
    if (roomEl) roomEl.textContent = dg.room;
    banner(dg.room >= MAX_ROOMS ? "首领关！" : "第 " + dg.room + " 关");
    spawnEnemyVisual();
    updateHpBars();
    setTimeout(function () { if (dg) askView(); }, 800);
  }

  function victoryView() {
    if (!dg) return;
    dg.mode = "win";
    var view = document.getElementById("view");
    var loot = dg.runLoot;
    var isWild = !!dg.wild;
    var onBack = dg.onBack;
    App.confetti();
    App.starBurst();
    SFX.win();
    view.innerHTML =
      '<div class="view dgn-end">' +
      '<div class="card" style="text-align:center">' +
        '<div style="font-size:56px">🏆</div>' +
        "<h2>" + (isWild ? "战斗胜利！" : "地下城通关！") + "</h2>" +
        '<div class="sub">' + (isWild ? "野生恐龙被击败，战利品已放入背包。" : "5 关全部通过，战利品已自动放入背包。") + "</div>" +
      "</div>" +
      '<div class="card"><div class="section-title" style="margin-top:0">🗡️ 本次战利品</div>' +
        (loot.length ? lootHTML(loot) : '<div class="sub">这次没有掉落装备，多打几次吧！</div>') +
      "</div>" +
      (isWild
        ? '<div class="btn-row"><button class="btn block" id="dgnBack">🏝️ 回小岛继续逛</button></div>'
        : '<div class="btn-row"><button class="btn block" id="dgnAgain">再闯一次</button></div>' +
          '<button class="btn ghost block" id="dgnBack" style="margin-top:10px">回战斗页</button>') +
      "</div>";
    var again = view.querySelector("#dgnAgain");
    if (again) again.addEventListener("click", function () { start(); });
    view.querySelector("#dgnBack").addEventListener("click", function () {
      cleanup();
      if (onBack) { onBack("win"); return; }
      if (window.Battle) window.Battle.render(); else if (App) App.go("battle");
    });
    cleanupState();
  }

  function defeatView() {
    if (!dg) return;
    dg.mode = "lose";
    SFX.lose();
    var view = document.getElementById("view");
    var isWild = !!dg.wild;
    var onBack = dg.onBack;
    view.innerHTML =
      '<div class="view dgn-end">' +
      '<div class="card" style="text-align:center">' +
        '<div style="font-size:56px">💪</div>' +
        "<h2>倒下了，但战利品保留！</h2>" +
        '<div class="sub">失败不扣星星、不丢装备。去学院练一练再来。</div>' +
      "</div>" +
      '<div class="card"><div class="section-title" style="margin-top:0">🗡️ 已获得的战利品</div>' +
        (dg.runLoot.length ? lootHTML(dg.runLoot) : '<div class="sub">还没有战利品，下次一定！</div>') +
      "</div>" +
      (isWild
        ? '<div class="btn-row"><button class="btn block" id="dgnBack2">🏝️ 回小岛</button></div>'
        : '<div class="btn-row"><button class="btn block" id="dgnRetry">再试一次</button></div>' +
          '<button class="btn ghost block" id="dgnBack2" style="margin-top:10px">回战斗页</button>') +
      "</div>";
    var retry = view.querySelector("#dgnRetry");
    if (retry) retry.addEventListener("click", function () { start(); });
    view.querySelector("#dgnBack2").addEventListener("click", function () {
      cleanup();
      if (onBack) { onBack("lose"); return; }
      if (window.Battle) window.Battle.render(); else if (App) App.go("battle");
    });
    cleanupState();
  }

  var timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function cleanupState() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function cleanup() {
    cleanupState();
    try { if (window.Speak) window.Speak.stop(); } catch (e) {}
    if (window.Dino) window.Dino.stopAll();
    dg = null;
  }

  function start(opts) {
    opts = opts || {};
    cleanup();
    var wild = !!opts.wildName;
    dg = {
      room: wild ? 2 : 1, mode: "fight", rank: rankOf(),
      player: null, monster: null, q: null, busy: false,
      combo: 0, monstersLeft: wild ? 1 : roomMonsterCount(1),
      used: {}, runLoot: [], lootShown: null,
      wild: wild,
      wildCute: opts.wildCute || null,
      wildEnemy: opts.wildEnemy || null,
      wildName: opts.wildName || null,
      onBack: opts.onBack || null,
      opts: opts
    };
    spawnMonster(false);
    if (wild) dg.monster.name = opts.wildName;
    renderScene();
  }

  window.Dungeon = {
    start: start, setApp: setApp, exit: cleanup,
    _debug: function () { return { get state() { return state(); }, get timers() { return timers.length; } }; },
    _monsters: MONSTERS
  };
})(this);
