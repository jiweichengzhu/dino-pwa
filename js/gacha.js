/* ===== 盲盒：星星抽恐龙 + 星星抽装扮 =====
 * 红线：只花星不产星；重复抽取 → 成长碎片（XP），绝不退星；
 * 弹窗固定定位、可连续抽、不回顶、不跳页。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX, Dino = window.Dino, App = null;

  function setApp(a) { App = a; }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  var DINO_COST = 40, GEAR_COST = 25;
  // 普通/稀有/史诗/传说 概率
  var TIER_RATES = [0.55, 0.28, 0.13, 0.04];

  function rollTier() {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < TIER_RATES.length; i++) {
      acc += TIER_RATES[i];
      if (r < acc) return i + 1;
    }
    return 1;
  }
  /* 先摇稀有度，再从该档物种池均匀抽取（54 只分四档） */
  function rollSpeciesOfTier(tier) {
    var pool = D.SPECIES_BY_TIER[tier] || D.SPECIES_BY_TIER[1];
    return pool[D.rnd(0, pool.length - 1)];
  }
  /* 装备稀有度（数量与稀有度成反比：普通最多、神话唯一） */
  function rollGearRarity() {
    var rates = D.RARITY_RATES || [1];
    var r = Math.random(), acc = 0;
    for (var i = 0; i < rates.length; i++) {
      acc += rates[i];
      if (r < acc) return i + 1;
    }
    return 1;
  }

  /* ---------- 面板 ---------- */
  function render() {
    var st = S.state;
    var dinoCount = st.dinos.length;
    var gearCount = st.gear.length;
    var dinos = myDinosHTML();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card gacha-top" style="text-align:center">' +
        "<h2>🥚 孵化小屋</h2>" +
        '<div class="sub">孵恐龙蛋、集恐龙、收装扮 —— 学习得星，星星变伙伴！</div>' +
        '<button type="button" class="btn blue block gacha-album" id="btnAlbum">' +
          '<span class="ga-ico" aria-hidden="true">🦕</span>' +
          '<span class="ga-txt"><b>恐龙图鉴</b><i>已集 ' + dinoCount + " / " + D.SPECIES_LIST.length + " 只 · 看看还差谁</i></span>" +
          '<span class="ga-arrow" aria-hidden="true">›</span>' +
        "</button>" +
        '<div class="sub gacha-wallet">⭐ <b>' + st.stars + "</b> 颗星 · 蛋 🥚 " + st.eggs + " 颗 · 恐龙 " + dinoCount + " / " + D.SPECIES_LIST.length + " 只 · 装扮 " + gearCount + " 件</div>" +
      "</div>" +
      '<div class="card gacha-panel">' +
        '<div style="font-size:44px">🥚</div><h3>孵恐龙蛋</h3>' +
        '<div class="sub">免费孵蛋！蛋来自战斗胜利与冒险奖励</div>' +
        '<button class="btn purple block" id="btnHatch">孵一颗蛋（剩 ' + st.eggs + " 颗）</button>" +
      "</div>" +
      '<div class="card gacha-panel">' +
        '<div style="font-size:44px">🦖</div><h3>恐龙盲盒</h3>' +
        '<div class="sub">' + DINO_COST + " ⭐ 抽一次 · 普通 55% / 稀有 28% / 史诗 13% / 传说 4%</div>" +
        '<button class="btn block" id="btnDino">抽取恐龙 · ' + DINO_COST + " ⭐</button>" +
      "</div>" +
      '<div class="card gacha-panel">' +
        '<div style="font-size:44px">✨</div><h3>装扮盲盒</h3>' +
        '<div class="sub">' + GEAR_COST + " ⭐ 抽一次 · 7 个装备槽随机</div>" +
        '<button class="btn blue block" id="btnGear">抽取装扮 · ' + GEAR_COST + " ⭐</button>" +
      "</div>" +
      '<div class="section-title">我的恐龙</div>' +
      dinos.html +
      '<div class="section-title">🧰 我的装扮</div>' +
      gearHTML() +
      "</div>";

    // 恐龙小图以位图挂载（旧版为字符串内嵌，现已改为占位+挂载）
    dinos.mounts.forEach(function (m) {
      var el = view.querySelector("#" + m.id);
      if (el) Dino.mount(el, m.opts);
    });

    view.querySelector("#btnHatch").addEventListener("click", hatch);
    view.querySelector("#btnAlbum").addEventListener("click", album);
    view.querySelector("#btnDino").addEventListener("click", function () { drawDino(); });
    view.querySelector("#btnGear").addEventListener("click", function () { drawGear(); });
    // 一键穿戴/脱下：点了立刻画到出战恐龙身上
    view.querySelectorAll(".gear-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        var slot = b.getAttribute("data-slot"), id = b.getAttribute("data-id");
        var active = S.getActive();
        if (!active) return;
        active.equip = active.equip || {};
        if (active.equip[slot] === id) { delete active.equip[slot]; SFX.click(); App.toast("已脱下 " + itemName(slot, id)); }
        else { active.equip[slot] = id; SFX.win(); App.toast("已穿上 " + itemName(slot, id) + "！"); }
        S.save();
        render();
      });
    });
    view.querySelectorAll(".dino-row").forEach(function (row) {
      row.addEventListener("click", function () {
        selectDino(row.getAttribute("data-id"));
      });
    });
  }

  function itemName(slot, id) {
    var list = D.GEAR_ITEMS[slot] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return "";
  }


  /* ---------- 装扮面板（v44）：首页一键打开，不用滚到图鉴最底部 ---------- */
  function openWardrobe() {
    var ov = document.getElementById("overlayRoot");
    var active = S.getActive();
    if (!ov || !active) return;
    var spec = D.SPECIES[active.id] || {};
    var worn = Object.keys(active.equip || {}).length;
    ov.innerHTML =
      '<div class="overlay"><div class="sheet wardrobe-sheet" id="wardrobeSheet">' +
        '<button class="close-x" id="wardrobeClose">✕</button>' +
        "<h3>🧰 装扮</h3>" +
        '<div class="sub">出战：<b style="color:var(--gold)">' + esc(S.displayName ? S.displayName(active.id) : spec.name) +
          "</b> · 已穿 <b>" + worn + " / 7</b></div>" +
        '<div class="wardrobe-preview" id="wardrobePreview"></div>' +
        '<div class="section-title" style="margin-top:6px;text-align:left">🧬 形象（已解锁的都能用）</div>' +
        (window.FormChips ? window.FormChips.html(active.id) : "") +
        '<div class="wardrobe-list">' + gearHTML() + "</div>" +
      "</div></div>";

    var holder = ov.querySelector("#wardrobePreview");
    if (holder && Dino && Dino.mount) {
      Dino.mount(holder, { spec: active.id, tier: active.tier, stage: S.shownStage(active), equip: active.equip, interactive: false, animate: false, portrait: true });
    }
    if (window.FormChips) window.FormChips.bind(ov, active.id, function () { openWardrobe(); });
    ov.querySelector("#wardrobeClose").addEventListener("click", function () { ov.innerHTML = ""; });

    Array.prototype.slice.call(ov.querySelectorAll(".gear-chip")).forEach(function (b) {
      b.addEventListener("click", function () {
        var slot = b.getAttribute("data-slot"), id = b.getAttribute("data-id");
        var a = S.getActive();
        if (!a) return;
        a.equip = a.equip || {};
        if (a.equip[slot] === id) { delete a.equip[slot]; SFX.click(); App.toast("已脱下 " + itemName(slot, id)); }
        else { a.equip[slot] = id; SFX.win(); App.toast("已穿上 " + itemName(slot, id) + "！"); }
        S.save();
        openWardrobe(); // 原地刷新，面板不关，方便连着换
      });
    });
  }

  /* 装扮栏：点一下穿上出战恐龙，再点脱下 */
  function gearHTML() {
    var st = S.state;
    var active = S.getActive();
    var html = "";
    var any = false;
    D.GEAR_SLOTS.forEach(function (slot) {
      var owned = st.gear.filter(function (g) { return g.slot === slot.id; });
      if (!owned.length) return;
      any = true;
      html += '<div style="margin-bottom:10px"><div class="sub" style="margin:0 2px 4px">' + slot.icon + " " + slot.name + "</div><div class=\"gear-row\">";
      owned.forEach(function (g) {
        var it = null;
        var list = D.GEAR_ITEMS[slot.id] || [];
        for (var i = 0; i < list.length; i++) if (list[i].id === g.id) it = list[i];
        if (!it) return;
        var equipped = active && active.equip && active.equip[slot.id] === g.id;
        var thumb = "";
        /* v114：与身上/装备栏同一套矢量件（Dino.gearSVG 单源），不再读 gear_*.jpg 照片 */
        if (window.Dino && Dino.gearSVG) thumb = '<span class="gear-chip-svg">' + Dino.gearSVG(slot.id, it.tier, it.color) + "</span>";
        html += '<button class="gear-chip ' + (D.rarityClass ? D.rarityClass(it.tier) : "tier-common") + (equipped ? " equipped" : "") +
          '" data-slot="' + slot.id + '" data-id="' + it.id + '">' + thumb + esc(it.name) + (equipped ? " ✓" : "") +
          (it.tier >= 3 ? '<span style="font-size:10px;opacity:.85"> · ' + esc(it.rarity) + "</span>" : "") + "</button>";
      });
      html += "</div></div>";
    });
    if (!any) return '<div class="sub" style="text-align:center">还没有装扮，去抽「装扮盲盒」吧！抽到的装备点一下就能穿到恐龙身上。</div>';
    return html + '<div class="sub" style="text-align:center;margin-top:4px">👆 点装备穿上，再点一次脱下（实时显示在出战恐龙身上）</div>';
  }

  function myDinosHTML() {
    var st = S.state;
    var html = "", mounts = [];
    st.dinos.forEach(function (d, idx) {
      var spec = D.SPECIES[d.id];
      var tier = D.TIERS[d.tier];
      var stageName = D.stageName ? D.stageName(d.stage) : ["蛋", "幼年", "成年", "机甲"][d.stage];
      var tierCls = ["common","rare","epic","legend","myth"][(d.tier || 1) - 1] || "common";
      html +=
        '<div class="list-item dino-row" data-id="' + d.id + '">' +
          '<div class="mini-dino" id="mini-' + idx + '"></div>' +
          '<div class="info"><div class="name">' + esc(d.name) + (d.active ? " 👑" : "") + "</div>" +
          '<div class="desc tier-' + tierCls + '" style="white-space:normal">' +
            esc(tier.name) + " · " + stageName + " · XP " + d.xp +
            (Object.keys(d.equip || {}).length ? " · 🎽" + Object.keys(d.equip).length + "/7" : "") + "</div></div>" +
          (d.active ? '<span style="color:var(--gold)">✔ 出战</span>' : '<span style="color:var(--sub)">点选出战</span>') +
        "</div>";
      mounts.push({ id: "mini-" + idx, opts: { spec: d.id, tier: d.tier, stage: S.shownStage(d), equip: d.equip, interactive: false, animate: false } });
    });
    if (!st.dinos.length) html = '<div class="sub" style="text-align:center">还没有恐龙，先去学院学拼音得星吧！</div>';
    return { html: html, mounts: mounts };
  }

  function selectDino(id) {
    S.setActiveDino(id);
    SFX.click();
    App.toast("已选择出战恐龙！");
    render();
  }

  /* ---------- 孵蛋 ---------- */
  function hatch() {
    var st = S.state;
    if (st.eggs <= 0) { App.toast("没有蛋啦，去战斗赢蛋吧！"); return; }
    st.eggs--;
    S.save();
    var tier = rollTier();
    var sp = rollSpeciesOfTier(tier);
    var existing = S.getDino(sp);
    var d = existing || S.addDino(sp, tier);
    if (existing && d.tier < tier) { d.tier = tier; S.save(); }
    SFX.hatch();
    App.confetti();
    showResult({
      title: "🥚 孵化成功！",
      mount: { spec: sp, tier: d.tier, stage: S.shownStage(d), equip: d.equip, interactive: false, animate: false },
      lines: ["新朋友：" + esc(D.SPECIES[sp].name), "稀有度：" + esc(D.TIERS[d.tier].name)],
      buttons: [{ label: "太棒了！", cls: "green", fn: function () { close(); render(); } }],
      continueBtn: null
    });
  }

  /* ---------- 抽恐龙 ---------- */
  function drawDino() {
    var st = S.state;
    if (!S.hasStars(DINO_COST)) { App.toast("星星不够，去学院学习得星吧！"); return; }
    S.spendStars(DINO_COST);
    st.gacha.dino++;
    S.save();
    SFX.gacha();
    var tier = rollTier();
    var sp = rollSpeciesOfTier(tier);
    var existing = S.getDino(sp);
    var isNew = !existing;
    var d;
    var lines;
    if (isNew) {
      d = S.addDino(sp, tier);
      lines = ["新朋友：" + esc(D.SPECIES[sp].name), "稀有度：" + esc(D.TIERS[d.tier].name), "去小岛看看吧！"];
    } else {
      d = existing;
      S.addXP(8, sp); // 重复 → 成长碎片，不退星
      lines = ["已有 " + esc(D.SPECIES[sp].name) + "！", "转化为成长碎片 +8 XP"];
    }
    showResult({
      title: isNew ? "🎉 抽到新恐龙！" : "💪 抽到重复恐龙",
      mount: { spec: sp, tier: tier, stage: (S.shownStage ? S.shownStage(d) : d.stage), equip: d.equip, interactive: false, animate: false },
      lines: lines,
      buttons: [{ label: "收下", cls: "green", fn: function () { close(); render(); } }],
      continueBtn: S.hasStars(DINO_COST)
        ? { label: "再抽一次（" + DINO_COST + " ⭐）", fn: drawDino }
        : null
    });
  }

  /* ---------- 抽装扮 ---------- */
  function drawGear() {
    var st = S.state;
    if (!S.hasStars(GEAR_COST)) { App.toast("星星不够，去学院学习得星吧！"); return; }
    S.spendStars(GEAR_COST);
    st.gacha.gear++;
    S.save();
    SFX.gacha();
    var slot = D.GEAR_SLOTS[D.rnd(0, D.GEAR_SLOTS.length - 1)];
    var rar = rollGearRarity();
    var pool = (D.GEAR_ITEMS[slot.id] || []).filter(function (x) { return x.tier === rar; });
    if (!pool.length) pool = D.GEAR_ITEMS[slot.id] || [];
    var it = pool[D.rnd(0, pool.length - 1)] || (D.GEAR_ITEMS[slot.id] || [])[0];
    if (!it) { App.toast("装备数据异常，请反馈"); return; }
    var owned = st.gear.some(function (g) { return g.id === it.id; });
    var lines;
    if (!owned) {
      st.gear.push({ id: it.id, slot: slot.id });
      S.save();
      S.addGrowth("抽到「" + it.rarity + "·" + it.name + "」", it.tier >= 4 ? "🎁" : "✨");
      lines = [
        '稀有度：<b class="tier-' + it.cls + '">' + esc(it.rarity) + "</b>",
        "获得装扮：" + esc(it.name) + "（" + esc(slot.name) + "）",
        esc(it.desc) + " · 已放进「我的装扮」，点一下就能穿上"
      ];
      if (it.tier >= 5) { App.confetti(); App.toast("🌌 神话装备降临！"); }
    } else {
      S.addXP(4 + it.tier * 2);
      lines = ["已有 " + esc(it.name) + "！", "转化为成长碎片 +" + (4 + it.tier * 2) + " XP"];
    }
    showResult({
      title: it.tier >= 5 ? "🌌 神话盲盒" : (it.tier >= 4 ? "🏆 传说盲盒" : "✨ 装扮盲盒"),
      icon: '<div class="gear-icon-big ' + D.rarityClass(it.tier) + '" style="filter:drop-shadow(0 0 16px ' + it.glow + ')">' + esc(slot.icon) + "</div>" +
        '<div class="rarity-tag ' + D.rarityClass(it.tier) + '" style="margin-top:6px">' + esc(it.rarity) + "</div>",
      lines: lines,
      buttons: [{ label: "收下", cls: "blue", fn: function () { close(); render(); } }],
      continueBtn: S.hasStars(GEAR_COST)
        ? { label: "再抽一次（" + GEAR_COST + " ⭐）", fn: drawGear }
        : null
    });
  }

  /* ---------- 恐龙图鉴（118 只全收集目标：按 8 大类分组 + 滚动懒挂载 + 筛选） ---------- */
  var PLAN_GROUPS = [
    ["ther", "兽脚类", "🦖"], ["rapt", "盗龙类", "🪶"], ["cera", "角龙类", "🦬"], ["steg", "剑龙类", "🌿"],
    ["anky", "甲龙类", "🛡"], ["saur", "蜥脚类", "🌳"], ["pter", "翼龙类", "🕊"], ["spin", "棘龙类", "🐊"]
  ];

  function album() {
    var st = S.state;
    var owned = {};
    st.dinos.forEach(function (d) { owned[d.id] = d; });
    var ov = document.getElementById("overlayRoot");
    var partyIds = (S.partyList ? S.partyList() : []);
    var total = D.SPECIES_LIST.length;
    /* 神话生物也算 dinos，但它们属于「神兽阁」，不占 118 只恐龙图鉴 */
    var ownedCount = st.dinos.filter(function (d) { return d && D.SPECIES_LIST.indexOf(d.id) !== -1; }).length;

    /* 按骨架大类分组（未收录到 PLAN_GROUPS 的骨架并进兽脚类，保证一只不漏） */
    var groups = [], byPlan = {};
    PLAN_GROUPS.forEach(function (g) {
      var grp = { plan: g[0], name: g[1], icon: g[2], ids: [] };
      groups.push(grp); byPlan[g[0]] = grp;
    });
    D.SPECIES_LIST.forEach(function (id) {
      var sp = D.SPECIES[id];
      (byPlan[sp.plan] || byPlan.ther).ids.push(id);
    });

    var cellIdx = 0;
    var groupsHtml = groups.filter(function (g) { return g.ids.length; }).map(function (g) {
      var got = 0;
      var cells = g.ids.map(function (id) {
        var spec = D.SPECIES[id], d = owned[id];
        if (d) got++;
        var tierCls = ["common", "rare", "epic", "legend"][(d ? d.tier : spec.tier) - 1];
        var my = cellIdx++;
        var srcIco = d ? (d.from === "fossil" ? "🦴" : d.from === "island" ? "🏝" : "🥚") : "";
        var inParty = d && partyIds.indexOf(id) >= 0;
        var partyBtn = d
          ? '<button class="album-party' + (inParty ? " on" : (partyIds.length >= 3 ? " full" : "")) +
            '" data-party="' + id + '" title="' + (inParty ? "下阵" : "上阵（队伍最多 3 只）") + '">' +
            (inParty ? "★" : "+") + "</button>"
          : "";
        return '<div class="album-cell' + (d ? " owned tier-" + tierCls : " locked") + '" data-id="' + id + '" data-owned="' + (d ? 1 : 0) + '">' +
          (srcIco ? '<span class="album-src" title="' + (d.from === "fossil" ? "化石复活" : d.from === "island" ? "岛上驯服" : "盲盒抽取") + '">' + srcIco + "</span>" : "") +
          partyBtn +
          '<div class="album-svg" id="alb-' + my + '"></div>' +
          '<div class="album-name">' + (d && d.nick ? '<span class="partner-nick">' + esc(d.nick) + "</span>" : esc(spec.name)) + "</div>" +
          (d && d.nick ? '<div class="album-name" style="font-size:9px;opacity:.65;font-weight:600">' + esc(spec.name) + "</div>" : "") +
          '<div class="tier-tag">' + esc(D.TIERS[spec.tier].name) + (d ? " ✓" : "") + "</div>" +
        "</div>";
      }).join("");
      return '<div class="album-group" data-plan="' + g.plan + '">' +
        '<div class="album-group-head"><span>' + g.icon + " " + g.name + "</span>" +
          '<b class="' + (got === g.ids.length ? "done" : "") + '">' + got + " / " + g.ids.length + "</b></div>" +
        '<div class="album-grid">' + cells + "</div>" +
      "</div>";
    }).join("");

    ov.innerHTML =
      '<div class="overlay"><div class="sheet album-sheet">' +
        '<button class="close-x" id="albClose">✕</button>' +
        "<h3>🦕 恐龙图鉴</h3>" +
        '<div class="sub">已收集 <b style="color:var(--gold)">' + ownedCount + " / " + total + "</b> 只 · 点已收集的恐龙可以选它出战</div>" +
        '<button class="btn purple block" id="btnMyth" style="margin:8px 0 2px">🌟 神兽阁 · 四象 / 龙生九子 / 上古凶兽（已唤醒 ' +
          ((window.Myth && window.Myth._ownedCount) ? window.Myth._ownedCount() : 0) + " / " + (D.MYTH_LIST || []).length + "）</button>" +
        '<div class="album-tabs">' +
          '<button class="album-tab is-on" data-filter="all">全部 ' + total + "</button>" +
          '<button class="album-tab" data-filter="owned">已收集 ' + ownedCount + "</button>" +
          '<button class="album-tab" data-filter="locked">未收集 ' + (total - ownedCount) + "</button>" +
        "</div>" +
        '<div class="album-body" data-filter="all">' + groupsHtml + "</div>" +
      "</div></div>";

    var mythBtn = ov.querySelector("#btnMyth");
    if (mythBtn) mythBtn.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      ov.innerHTML = "";
      if (window.Myth) window.Myth.render();
    });
    var body = ov.querySelector(".album-body");
    var cells = Array.prototype.slice.call(ov.querySelectorAll(".album-cell"));

    /* 卡面懒挂载：滚到附近才生成 SVG（118 张全挂会卡） */
    function mountCell(c) {
      if (!c || c.getAttribute("data-mounted")) return;
      var holder = c.querySelector(".album-svg");
      if (!holder) return;
      c.setAttribute("data-mounted", "1");
      var id = c.getAttribute("data-id");
      var d = owned[id];
      Dino.mount(holder, { spec: id, tier: d ? d.tier : D.SPECIES[id].tier, stage: d ? (S.shownStage ? S.shownStage(d) : 2) : 2, equip: d ? d.equip : {}, interactive: false, animate: false, portrait: true });
    }
    var canObserve = !!(root.IntersectionObserver && body);
    if (canObserve) {
      var io = new root.IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { mountCell(en.target); io.unobserve(en.target); }
        });
      }, { root: body, rootMargin: "320px 0px" });
      cells.forEach(function (c) { io.observe(c); });
    } else {
      cells.forEach(mountCell); // 老环境/测试环境：无 IntersectionObserver 时一次性挂载
    }

    ov.querySelector("#albClose").addEventListener("click", function () { ov.innerHTML = ""; });

    /* 全部 / 已收集 / 未收集 筛选 */
    var tabs = Array.prototype.slice.call(ov.querySelectorAll(".album-tab"));
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        var f = t.getAttribute("data-filter");
        tabs.forEach(function (x) { x.classList.toggle("is-on", x === t); });
        body.setAttribute("data-filter", f);
        Array.prototype.slice.call(body.querySelectorAll(".album-group")).forEach(function (g) {
          var shown = 0;
          Array.prototype.slice.call(g.querySelectorAll(".album-cell")).forEach(function (c) {
            var own = c.getAttribute("data-owned") === "1";
            var on = f === "all" || (f === "owned" && own) || (f === "locked" && !own);
            c.classList.toggle("is-hidden", !on);
            if (on) { shown++; if (!canObserve) mountCell(c); }
          });
          g.classList.toggle("is-hidden", !shown);
        });
        SFX.click();
      });
    });

    Array.prototype.slice.call(ov.querySelectorAll(".album-party")).forEach(function (b) {
      b.addEventListener("click", function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        var id = b.getAttribute("data-party");
        var okT = S.partyToggle(id);
        if (!okT) { App.toast("队伍最多 3 只，先让一只下阵吧"); return; }
        SFX.click();
        var p = S.partyList();
        var badge = b.className.indexOf("on") === -1;
        if (badge) App.toast("🦕 " + D.SPECIES[id].name + " 上阵 · 队伍 " + p.length + "/3");
        else App.toast("🦕 " + D.SPECIES[id].name + " 下阵 · 队伍 " + p.length + "/3");
        album(); // 重画，保持状态一致
      });
    });

    cells.forEach(function (c) {
      c.addEventListener("click", function () {
        var id = c.getAttribute("data-id");
        var d = owned[id];
        if (!d) {
          App.toast(D.SPECIES[id].name + " 还没收集到，去学院得星抽盲盒吧！");
          return;
        }
        S.setActiveDino(id);
        SFX.click();
        ov.innerHTML = "";
        if (window.SpeciesUI) window.SpeciesUI.render(id, { from: "album" });
        else { App.toast("已选择 " + D.SPECIES[id].name + " 出战！"); render(); }
      });
    });
  }

  /* ---------- 结果弹窗（固定定位：连续抽不回顶） ---------- */
  function showResult(o) {
    var ov = document.getElementById("overlayRoot");
    ov.innerHTML =
      '<div class="overlay" id="gachaOverlay">' +
      '<div class="sheet">' +
        '<button class="close-x" id="gachaClose">✕</button>' +
        "<h3>" + o.title + "</h3>" +
        '<div style="width:70%;margin:8px auto" id="popDino">' + (o.icon || "") + "</div>" +
        o.lines.map(function (l) { return '<div class="sub" style="font-size:14px">' + l + "</div>"; }).join("") +
        '<div style="margin-top:14px">' +
          o.buttons.map(function (b) {
            return '<button class="btn ' + (b.cls || "") + ' block" data-act="done" style="margin-bottom:8px">' + b.label + "</button>";
          }).join("") +
          (o.continueBtn ? '<button class="btn blue block" data-act="again">' + o.continueBtn.label + "</button>" : "") +
        "</div>" +
      "</div></div>";
    if (o.mount) {
      var pd = ov.querySelector("#popDino");
      if (pd) Dino.mount(pd, o.mount);
    }
    ov.querySelector("#gachaClose").addEventListener("click", function () {
      close();
      o.buttons[0].fn();
    });
    ov.querySelectorAll("[data-act=done]").forEach(function (b) { b.addEventListener("click", o.buttons[0].fn); });
    if (o.continueBtn) {
      var again = ov.querySelector("[data-act=again]");
      again.addEventListener("click", function () {
        // 连续抽：不关弹窗、不回顶、页面保持当前状态
        o.continueBtn.fn();
      });
    }
  }
  function close() {
    document.getElementById("overlayRoot").innerHTML = "";
    if (window.App && App.flushPendingOverlay) App.flushPendingOverlay();
  }

  window.Gacha = { render: render, album: album, setApp: setApp, close: close, openWardrobe: openWardrobe };
})(this);
