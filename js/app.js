/* ===== 应用主控：路由 / 首页成长中心 / 顶栏 / 特效 / 进化庆祝 / PWA 安装提示 =====
 * 设计原则（蒙台梭利 + 游戏化）：
 *  1. 孩子自主选择（今天想做什么 / 推荐下一步）
 *  2. 每一次学习都有即时反馈（+XP 飘字 / 成长条 / 恐龙反应）
 *  3. 一点点进步 → 恐龙变强 → 外观进化（蛋→幼年→成年→机甲→究极）
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX,
      Dino = window.Dino, Academy = window.Academy, Library = window.Library,
      Gacha = window.Gacha, Battle = window.Battle, Parent = window.Parent;

  var TABS = ["home", "academy", "battle", "gacha", "library", "parent"];
  var curTab = "home";
  var toastTimer = 0;
  /* 进化庆祝是全局覆盖层：任何其它弹窗（宝箱/盲盒/家长面板）正开着时不能直接写，
     否则会把那个弹窗冲掉、按钮消失、游戏卡在弹窗状态。先排队，等弹窗关掉再补播。 */
  var pendingEvo = null;
  /* v159：恐龙大世界（世界融合）状态 */
  var worldMode = false, worldAtWorld = false, worldLaunching = false, worldOverlay = false;

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function stageInfo(stage) { return D.STAGES[stage] || D.STAGES[0]; }
  function pct(a, b) { return b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0; }

  function ensureWorldHomeBtn() {
    var b = document.getElementById("worldHomeBtn");
    if (b) return b;
    if (!document.body || !document.createElement) return null;
    b = document.createElement("button");
    b.id = "worldHomeBtn";
    b.type = "button";
    b.className = "world-home-btn";
    b.hidden = true;
    b.setAttribute("aria-label", "回家：回到恐龙大世界");
    b.textContent = "🏕️ 回家";
    b.addEventListener("click", function () {
      try { if (window.SFX) SFX.click(); } catch (e) {}
      if (worldMode) App.returnToWorld();
    });
    document.body.appendChild(b);
    return b;
  }
  function worldSyncChrome() {
    var bar = document.getElementById("tabbar");
    if (bar) bar.style.display = worldMode ? "none" : "";
    var btn = ensureWorldHomeBtn();
    var showHome = !!(worldMode && !worldAtWorld && !worldOverlay && !worldLaunching);
    if (btn) btn.hidden = !showHome;
    var body = document.body;
    if (body && body.classList) {
      body.classList.toggle("world-mode", !!worldMode);
      body.classList.toggle("world-subgame", !!showHome);
    }
  }
  function worldCleanupSubgames() {
    var w = window;
    try { if (Battle && typeof Battle.cleanup === "function") Battle.cleanup(); } catch (e) {}
    try { if (w.Command && w.Command.cleanup) w.Command.cleanup(); } catch (e1) {}
    try { if (w.CodeMaze && w.CodeMaze.stop) w.CodeMaze.stop(); } catch (e2) {}
    try { if (w.Monopoly && w.Monopoly.stop) w.Monopoly.stop(); } catch (e3) {}
    try { if (w.Gomoku && w.Gomoku.stop) w.Gomoku.stop(); } catch (e4) {}
    try { if (w.Dungeon && w.Dungeon.exit) w.Dungeon.exit(); } catch (e5) {}
    try { if (w.Island && w.Island.exit) w.Island.exit(); } catch (e6) {}
    try { if (w.EatGame && w.EatGame.exit) w.EatGame.exit(); } catch (e7) {}
    try { if (w.Dino && w.Dino.stopAll) w.Dino.stopAll(); } catch (e8) {}
  }

  var App = {
    go: function (tab) {
      if (TABS.indexOf(tab) === -1) return;
      if (worldMode && !worldLaunching) { App.returnToWorld(); return; }
      curTab = tab;
      Battle.cleanup();
      if (window.Command && window.Command.cleanup) window.Command.cleanup();
      if (window.CodeMaze && window.CodeMaze.stop) window.CodeMaze.stop();
      if (window.Monopoly && window.Monopoly.stop) window.Monopoly.stop();
      if (window.Sandbox && window.Sandbox.stop) window.Sandbox.stop();
      if (window.Gomoku && window.Gomoku.stop) window.Gomoku.stop();
      if (window.Dungeon && window.Dungeon.exit) window.Dungeon.exit();
      if (window.Island && window.Island.exit) window.Island.exit();
      if (window.EatGame && window.EatGame.exit) window.EatGame.exit();
      Dino.stopAll();
      // 图书馆已并入学院：进图书馆时让「学院」高亮，界面上不会出现"没有选中任何标签"
      var tabForBar = tab === "library" ? "academy" : tab;
      document.getElementById("tabbar").querySelectorAll(".tab").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-tab") === tabForBar);
      });
      var fn = {
        home: renderHome, academy: Academy.render, battle: Battle.render,
        gacha: Gacha.render, library: Library.render, parent: Parent.render
      }[tab];
      fn();
      worldSyncChrome();
      window.scrollTo(0, 0);
    },

    /* ---------- v159：恐龙大世界（唯一世界入口） ---------- */
    openWorld: function () {
      if (!window.Sandbox || typeof window.Sandbox.render !== "function") { App.toast("大世界暂时打不开，请刷新再试"); return; }
      worldMode = true; worldAtWorld = true; worldLaunching = false; worldOverlay = false;
      curTab = "home";
      worldSyncChrome();
      try {
        window.Sandbox.render();
      } catch (e) {
        worldMode = false; worldAtWorld = false; worldSyncChrome();
        throw e;
      }
      try { window.scrollTo(0, 0); } catch (e2) {}
    },
    closeWorld: function () {
      if (window.Sandbox && window.Sandbox.stop) { try { window.Sandbox.stop(); } catch (e) {} }
      worldCleanupSubgames();
      worldMode = false; worldAtWorld = false; worldLaunching = false; worldOverlay = false;
      worldSyncChrome();
      App.go("home");
    },
    launchWorldGame: function (fn) {
      if (typeof fn !== "function") return;
      /* 启动前确保世界状态已保存、世界 3D/计时器已停 */
      if (window.Sandbox && window.Sandbox.stop) { try { window.Sandbox.stop(); } catch (e0) {} }
      worldCleanupSubgames();
      worldMode = true; worldAtWorld = false; worldOverlay = false; worldLaunching = true;
      worldSyncChrome();
      var thrown = null;
      try { fn(); } catch (e) { thrown = e; }
      worldLaunching = false;
      if (thrown) {
        if (window.console && console.warn) console.warn("world launch:", thrown && thrown.message);
        App.returnToWorld();
        return;
      }
      var ov = document.getElementById("overlayRoot");
      var view = document.getElementById("view");
      var hasOverlay = !!(ov && String(ov.innerHTML || "").trim());
      var stillWorld = !!(view && view.querySelector && view.querySelector(".sb3d-wrap"));
      if (stillWorld && hasOverlay) {
        worldOverlay = true;
        worldSyncChrome();
      } else if (stillWorld) {
        worldOverlay = false;
        App.returnToWorld();
        return;
      } else {
        worldOverlay = false;
        worldSyncChrome();
      }
      try { window.scrollTo(0, 0); } catch (e2) {}
    },
    returnToWorld: function () {
      /* 清理：Battle.cleanup / Command.cleanup / CodeMaze.stop / Monopoly.stop / Gomoku.stop / Dungeon.exit / Island.exit / EatGame.exit / Dino.stopAll */
      worldCleanupSubgames();
      if (worldOverlay) {
        var ov = document.getElementById("overlayRoot");
        if (ov) { try { ov.innerHTML = ""; } catch (e) {} }
      }
      worldOverlay = false; worldLaunching = false;
      worldMode = true; worldAtWorld = true;
      curTab = "home";
      worldSyncChrome();
      if (window.Sandbox && typeof window.Sandbox.render === "function") {
        try {
          window.Sandbox.render();
        } catch (e1) {
          worldMode = false; worldAtWorld = false; worldSyncChrome();
          try { App.go("home"); } catch (e2) {}
          return;
        }
      }
      try { window.scrollTo(0, 0); } catch (e3) {}
    },

    _worldState: function () { return { mode: worldMode, atWorld: worldAtWorld, overlay: worldOverlay, launching: worldLaunching }; },

    toast: function (msg) {
      var t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
    },

    refreshHeader: function () {
      var st = S.state;
      document.getElementById("hdrStarsNum").textContent = st.stars;
      document.getElementById("hdrLayerNum").textContent = st.layer;
      var a = S.getActive();
      var icons = ["🥚", "🐣", "🦖", "🤖", "🌟"];
      document.getElementById("brandEmoji").textContent = a ? (icons[S.shownStage(a)] || "🦖") : "🥚";
      var sub = document.querySelector(".brand-text small");
      if (sub) sub.textContent = "写实恐龙 · 认字阅读 · 成长进化" + (st.godMode ? " · 🧪调试" : "");
    },

    starBurst: function () {
      var fx = document.getElementById("fxLayer");
      var star = document.createElement("div");
      star.className = "fx-star";
      star.textContent = "⭐";
      star.style.left = (30 + Math.random() * 40) + "vw";
      star.style.top = (40 + Math.random() * 20) + "vh";
      fx.appendChild(star);
      setTimeout(function () { if (star.parentNode) star.parentNode.removeChild(star); }, 1100);
      var pill = document.getElementById("hdrStars");
      pill.classList.remove("bump");
      void pill.offsetWidth;
      pill.classList.add("bump");
      this.refreshHeader();
    },

    /** 即时反馈：在学习位置飘出 +XP */
    floatXP: function (text, el) {
      try {
        var host = el || document.getElementById("homeDino") || document.getElementById("dinoHit") || document.body;
        var r = host.getBoundingClientRect ? host.getBoundingClientRect() : { left: window.innerWidth / 2, top: 200, width: 0 };
        var fx = document.getElementById("fxLayer");
        var d = document.createElement("div");
        d.className = "xp-float";
        d.textContent = text;
        d.style.left = (r.left + (r.width || 120) / 2 - 20 + (Math.random() * 30 - 15)) + "px";
        d.style.top = (r.top + 12) + "px";
        fx.appendChild(d);
        setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1000);
      } catch (e) {}
    },

    /** 进化庆祝（全局覆盖层）：阶段升级时调用 */
    evoCelebrate: function (dino, fromStage, toStage) {
      var to = stageInfo(toStage), from = stageInfo(fromStage);
      var ov = document.getElementById("overlayRoot");
      // 已经有别的弹窗开着：排队，别覆盖它（否则那个弹窗的按钮会消失，孩子被卡住）
      if (ov && String(ov.innerHTML || "").trim()) { pendingEvo = [dino, fromStage, toStage]; return; }
      var praise = [
        "每一道题的努力，都在让 {n} 变强！",
        "{n} 听见了你的读书声，长大了一点点！",
        "你坚持思考，{n} 也进化了！",
        "小小的进步累积起来，就是了不起的成长！"
      ];
      var name = dino && dino.name ? dino.name : "你的恐龙";
      var line = praise[Math.min(praise.length - 1, toStage % praise.length)].replace("{n}", name);
      ov.innerHTML =
        '<div class="evo-overlay"><div class="evo-card">' +
          '<div class="evo-ico">' + (to.icon || "🌟") + "</div>" +
          "<h2>🎉 进化成功！</h2>" +
          '<div class="evo-path"><span class="old">' + (from.icon || "") + " " + from.name + '</span><span class="arrow">→</span><span class="new">' + (to.icon || "") + " " + to.name + "</span></div>" +
          '<div class="evo-sub">' + esc(line) + "</div>" +
          '<div class="evo-reward">' + (S.stageNeed(toStage) == null ? "🌈 已到达最终形态：究极进化体！" : "下一形态需累计 " + S.stageNeed(toStage) + " XP") + "</div>" +
          '<button class="btn block evo-close" id="evoOk">太棒了！</button>' +
        "</div></div>";
      var flash = document.createElement("div");
      flash.className = "evo-flash";
      document.getElementById("fxLayer").appendChild(flash);
      setTimeout(function () { if (flash.parentNode) flash.parentNode.removeChild(flash); }, 700);
      App.confetti();
      try { SFX.win(); } catch (e) {}
      var close = function () {
        document.getElementById("overlayRoot").innerHTML = "";
        /* v153：只有当前真的停在首页才重画首页；在小岛/大吃小/沙盒等子页面时关掉进化卡不能把人踢回首页 */
        var hv = document.querySelector ? document.querySelector("#view .home-v144") : null;
        if (curTab === "home" && hv) renderHome();
      };
      var b = document.getElementById("evoOk");
      if (b) b.addEventListener("click", close);
      /* v113：6 秒兜底只关「自己这张卡」。原来只查 #evoOk 是否存在——
       * 若 6 秒内又进化一次，旧定时器会把新卡片提前关掉，孩子看不到第二次进化的内容。 */
      setTimeout(function () { if (b && b.isConnected) close(); }, 6000);
    },

    /** 弹窗关闭后补播排队的进化庆祝（宝箱/盲盒关闭时调用） */
    flushPendingOverlay: function () {
      if (!pendingEvo) return;
      var a = pendingEvo;
      pendingEvo = null;
      App.evoCelebrate(a[0], a[1], a[2]);
    },

    hearts: function () {
      var fx = document.getElementById("fxLayer");
      var icons = ["❤️", "💛", "💚", "💙", "💜"];
      for (var i = 0; i < 6; i++) {
        var h = document.createElement("div");
        h.className = "fx-heart";
        h.textContent = icons[i % icons.length];
        h.style.left = (28 + Math.random() * 44) + "vw";
        h.style.top = (28 + Math.random() * 28) + "vh";
        fx.appendChild(h);
        (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1500); })(h);
      }
    },

    confetti: function () {
      var fx = document.getElementById("fxLayer");
      var colors = ["#ffc94d", "#5edb8a", "#5aa7ff", "#ff6b76", "#b06bff", "#ff9d2e", "#ff8ae2"];
      for (var i = 0; i < 26; i++) {
        var c = document.createElement("div");
        c.className = "fx-confetti";
        c.style.left = (Math.random() * 100) + "vw";
        c.style.top = "-20px";
        c.style.background = colors[i % colors.length];
        c.style.animationDelay = (Math.random() * 0.5) + "s";
        fx.appendChild(c);
        (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600); })(c);
      }
    }
  };

  /* ---------- 首页成长中心 ---------- */
  function growthRoad(stage, xp) {
    var html = '<div class="growth-road">';
    D.STAGES.forEach(function (s, i) {
      var cls = i < stage ? "done" : (i === stage ? "current" : "future");
      html += '<div class="growth-stage ' + cls + '"><span class="gs-ico">' + s.icon + "</span>" + s.name + "</div>";
    });
    html += "</div>";
    var cur = stageInfo(stage), need = S.stageNeed(stage);
    var prev = stage > 0 ? (S.stageNeed(stage - 1) || 0) : 0;
    var p = need ? pct(Math.max(0, xp - prev), Math.max(1, need - prev)) : 100;
    html += '<div class="growth-xp"><div class="bar"><i style="width:' + p + '%"></i></div><small>' +
      (need ? "进化还需 " + Math.max(0, need - xp) + " XP" : "最终形态 ✨") + "</small></div>";
    return html;
  }

  function domainRows() {
    var defs = [
      { k: "pinyin", n: "拼音", ic: "🔊" },
      { k: "char", n: "识字", ic: "🈶" },
      { k: "poem", n: "古诗", ic: "📜" },
      { k: "reading", n: "阅读", ic: "📖" },
      { k: "math", n: "数学", ic: "🔢" }
    ];
    return defs.map(function (d) {
      var st = (S.state.stats || {})[d.k] || { ok: 0, no: 0 };
      var n = st.ok + st.no;
      var p = n ? Math.round(st.ok / n * 100) : 0;
      return '<div class="mastery-row"><span class="mn">' + d.ic + " " + d.n + '</span><div class="bar ' +
        (p >= 80 ? "green" : p >= 50 ? "blue" : "") + '"><i style="width:' + p + '%"></i></div><span class="mv">' + (n ? p + "%" : "—") + "</span></div>";
    }).join("");
  }

  function suggestNext() {
    var st = S.state;
    var total = S.totalAnswers();
    if (total < 6) return '先从 <b>学院 · 拼音拼读</b> 开始吧——每读对一个音，恐龙就会长大一点点。';
    var defs = [
      { k: "char", n: "识字", tab: "academy" },
      { k: "reading", n: "阅读", tab: "library" },
      { k: "poem", n: "古诗", tab: "library" },
      { k: "pinyin", n: "拼音", tab: "academy" },
      { k: "math", n: "数学", tab: "academy" }
    ];
    var worst = null, worstP = 101;
    defs.forEach(function (d) {
      var s = (st.stats || {})[d.k] || { ok: 0, no: 0 };
      var n = s.ok + s.no;
      if (n < 3) return;
      var p = Math.round(s.ok / n * 100);
      if (p < worstP) { worstP = p; worst = d; }
    });
    if (!worst) return "保持好奇，自由选择想学的：<b>拼音、识字、古诗、阅读、数学</b>都可以。";
    return "你今天" + worst.n + "的正确率是 <b>" + worstP + "%</b>，再练一小会儿，恐龙会更强大。";
  }

  function renderHome() {
    var st = S.state;
    var d = S.getActive();
    var spec = D.SPECIES[d.id];
    var stage = d.stage;
    var childGrade = st.gradeLevel || 1;
    var stageBadge = '<span class="stage-badge s' + stage + '">' + stageInfo(stage).icon + " " + stageInfo(stage).name + "</span>";
    // 装备够多 → 战甲形态标记（外观确实变了）
    var eqCount = Object.keys(d.equip || {}).length;
    /* v150：三组入口（3D 探险常驻，学本领/一起玩折叠；家长隐藏全部入口时整组不渲染） */
    var g3d = T("btnIsland", "🏝️", "3D 小岛", "自由转视角 · 探索 · 驯服 · 战斗", "green", true) +
      T("btnEatGame", "🦖", "大吃小", "3D 猎场 · 边走边算", "red") +
      T("btnSandbox", "🏝️", "沙盒岛", "3D 生存建造 · 采集 · 工坊 · 驯服 · 牧场", "green");
    var gLearn = T("btnPlace", "📦", "打包工厂", "十只一笼 · 十笼一箱 · 拆封发货", "orange") +
      T("btnStory", "📖", "故事算术", "把一句话听成算式", "blue") +
      T("btnNumLine", "📏", "数轴跳跃", "加是往前 · 减是往回", "ghost") +
      T("btnCommand", "🧭", "指挥官", "读懂了，恐龙才听你的", "purple") +
      T("btnDetective", "🔍", "谁在说谎", "读一段话，找出对不上的那句", "blue") +
      T("btnMaze", "🧩", "编程训练营", "主线课 · Bug 实验室 · 敢试敢改", "purple") +
      T("btnFoodWeb", "🔗", "生态救援", "先想再推演 · 养好一条食物链", "ghost") +
      T("btnFossil", "🦴", "化石骨骼拼图", "把骨头拼回去", "ghost");
    var gFun = T("btnOlympic", "🏃", "恐龙运动营", "身体陪练 · 先猜再动", "orange") +
      T("btnMonopoly", "🎲", "恐龙大富翁", "一个人玩 / 两个人轮流 · 买地算租", "orange") +
      T("btnGomoku", "⚫", "恐龙五子棋", "和恐龙下 / 两个人下 · 五连获胜", "ghost") +
      T("btnWardrobe", "🧰", "装扮", "已穿 " + eqCount + " / 7 件", "blue");
    var topRarity = 0;
    Object.keys(d.equip || {}).forEach(function (slot) {
      var it = D.gearById && D.gearById(d.equip[slot]);
      if (it && it.tier > topRarity) topRarity = it.tier;
    });
    if (eqCount >= 2 || topRarity >= 3) {
      stageBadge += ' <span class="stage-badge s3" style="border-color:#e8a25a;color:#b2530b">🛡 战甲形态</span>';
    }

    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view home-v144">' +
      '<div class="card home-hero" style="text-align:center">' +
        '<div class="hero-kicker">我的伙伴 · ' + (d.nick ? '<span class="partner-nick">' + esc(d.nick) + "</span> · " + esc(spec.name) : esc(spec.name)) + " · " + esc(D.TIERS[d.tier].name) + "</div>" +
        '<div class="hit-target" id="homeDino" style="max-width:190px;margin:0 auto"></div>' +
        stageBadge +
        growthRoad(stage, d.xp) +
        '<div class="sub tiny-note">' + esc(stageInfo(stage).desc) + "</div>" +
        '<button class="btn ghost sm" id="btnProfile" style="margin-top:8px">📖 恐龙档案 · 简介/习性/时期（可朗读）</button>' +
        renderTag() +
        '</div>' +

      /* v159：唯一世界主入口，放在英雄卡下方最靠前；旧入口全部保留为经典模式 */
      '<div class="card world-cta-card">' +
        '<button class="world-cta-btn" id="btnWorld" type="button" aria-label="🌍 进入大世界：一个世界，探索、建造和所有玩法">' +
          '<span class="wc-ico">🌍</span>' +
          '<span class="wc-txt"><b>进入大世界</b><small>一个世界 · 探索 / 建造 / 所有玩法</small></span>' +
          '<span class="wc-arrow">→</span>' +
        '</button>' +
      '</div>' +
      '<div class="world-legacy-title">经典模式 · 备用入口</div>' +

      // v93：讲台放在恐龙卡下面第一眼 —— 它是「输入 → 提炼 → 发现漏洞 → 再输入」这一圈的出口，
      // 藏在第二组里就等于没有（常用功能要首页直达）
      T("btnTalk", "🎤", "讲给我听", "讲清楚才算懂 · 已讲清 " +
        (window.Express ? window.Express._cleared() : 0) + " 个", "talk", true) +
      // v150：入口分三组——3D 探险常驻；学本领/一起玩折叠，首页不再是一长串 15 个方块
      '<div class="section-title">🎮 玩什么</div>' +
      (g3d ? '<div class="tile-group-title"><span class="tgt-main">3D 探险</span><span class="tgt-note">转着看 · 走着玩</span></div>' +
        '<div class="tile-grid">' + g3d + "</div>" : "") +
      (gLearn ? '<details class="tile-fold">' +
        '<summary class="tile-group-sum"><span class="tgs-ico">📚</span><span class="tgs-main">学本领</span><span class="tgs-note">故事 · 数学 · 阅读 · 思考</span></summary>' +
        '<div class="tile-grid">' + gLearn + "</div></details>" : "") +
      (gFun ? '<details class="tile-fold">' +
        '<summary class="tile-group-sum"><span class="tgs-ico">🎲</span><span class="tgs-main">一起玩</span><span class="tgs-note">运动营 · 大富翁 · 五子棋 · 装扮</span></summary>' +
        '<div class="tile-grid">' + gFun + "</div></details>" : "") +

      '<div class="section-title">🌱 今日成长</div>' +
      '<div class="card" style="padding:12px">' +
        '<div class="dash-grid">' +
          dashCell("✏️", S.totalAnswers() + " 题", "累计练习") +
          dashCell("🎯", st.today.ok + " / " + (S.settings ? S.settings().dailyGoal : 20), "今日答对") +
          dashCell("🔥", "第 " + st.layer + " 层", "冒险进度") +
        "</div>" +
        '<div class="mastery-list">' + domainRows() + "</div>" +
        '<div class="suggest">💡 <b>下一步建议：</b>' + suggestNext() + "</div>" +
      "</div>" +

      '<div class="growth-feed">' + feedHTML() + "</div>" +
      "</div>";

    var worldBtn = view.querySelector("#btnWorld");
    if (worldBtn) worldBtn.addEventListener("click", function () { SFX.click(); App.openWorld(); });
    var islBtn = view.querySelector("#btnIsland");
    if (islBtn) islBtn.addEventListener("click", function () { SFX.click(); if (window.Island) window.Island.start(); });
    var fwBtn2 = view.querySelector("#btnFoodWeb");
    if (fwBtn2) fwBtn2.addEventListener("click", function () {
      SFX.click();
      if (window.FoodWeb) window.FoodWeb.render();
    });
    var egBtn = view.querySelector("#btnEatGame");
    if (egBtn) egBtn.addEventListener("click", function () {
      SFX.click();
      if (window.EatGame) window.EatGame.list();
    });
    var tkBtn = view.querySelector("#btnTalk");
    if (tkBtn) tkBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Express) window.Express.render();
    });
    var pkBtn = view.querySelector("#btnPlace");
    if (pkBtn) pkBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Place) window.Place.render();
    });
    var stBtn = view.querySelector("#btnStory");
    if (stBtn) stBtn.addEventListener("click", function () {
      SFX.click();
      if (window.StoryMath) window.StoryMath.render();
    });
    var cmBtn = view.querySelector("#btnCommand");
    if (cmBtn) cmBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Command) window.Command.render();
    });
    var dtBtn = view.querySelector("#btnDetective");
    if (dtBtn) dtBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Detective) window.Detective.render();
    });
    var nlBtn = view.querySelector("#btnNumLine");
    if (nlBtn) nlBtn.addEventListener("click", function () {
      SFX.click();
      if (window.NumLine) window.NumLine.render();
    });
    var fsBtn = view.querySelector("#btnFossil");
    if (fsBtn) fsBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Fossil) window.Fossil.render();
    });
    var olBtn = view.querySelector("#btnOlympic");
    if (olBtn) olBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Olympic) window.Olympic.render();
    });
    var mzBtn = view.querySelector("#btnMaze");
    if (mzBtn) mzBtn.addEventListener("click", function () {
      SFX.click();
      if (window.CodeMaze) window.CodeMaze.render();
    });
    var mpBtn = view.querySelector("#btnMonopoly");
    if (mpBtn) mpBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Monopoly) window.Monopoly.render();
    });
    var gkBtn = view.querySelector("#btnGomoku");
    if (gkBtn) gkBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Gomoku) window.Gomoku.render();
    });
    var sbBtn = view.querySelector("#btnSandbox");
    if (sbBtn) sbBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Sandbox) window.Sandbox.render();
    });
    var wbBtn = view.querySelector("#btnWardrobe");
    if (wbBtn) wbBtn.addEventListener("click", function () {
      SFX.click();
      if (window.Gacha && window.Gacha.openWardrobe) window.Gacha.openWardrobe();
    });
    var profBtn = view.querySelector("#btnProfile");
    if (profBtn) profBtn.addEventListener("click", function () {
      SFX.click();
      if (window.SpeciesUI) window.SpeciesUI.render(d.id, { from: "home" });
    });

    // 五部位互动 + 抚摸（快速连点 = 开心跳跃 + 爱心）
    var box = view.querySelector("#homeDino");
    var lastTap = 0;
    var homeMount = Dino.mount(box, {
      spec: d.id, tier: d.tier, stage: S.shownStage(d), equip: d.equip, interactive: true,
      onPart: function (part) {
        var now = Date.now();
        var msgs = { head: "嗷呜～", body: "咚咚！", tail: "啪！", legs: "咚！咚！", arms: "咔嚓！", egg: "笃笃笃…" };
        if (stage === 0) {
          App.toast("🥚 蛋里传来声音：再答对几道题，我就要破壳啦！");
          return;
        }
        if (now - lastTap < 400) {
          var praise = ["好开心！", "再摸一下～", "嘻嘻！", "最喜欢你啦！", "摸摸头，真乖～"];
          App.toast(praise[D.rnd(0, praise.length - 1)]);
          Dino.jump(homeMount);
          App.hearts();
          lastTap = 0;
        } else {
          App.toast(msgs[part] || "～");
          lastTap = now;
        }
      }
    });
    updateRenderTag();

    view.querySelectorAll("[data-go]").forEach(function (b) {
      b.addEventListener("click", function () {
        SFX.click();
        App.go(b.getAttribute("data-go"));
      });
    });
    App.refreshHeader();
  }

  function dashCell(ico, big, small) {
    return '<div class="dash-cell"><div class="di">' + ico + "</div><b>" + big + "</b><span>" + small + "</span></div>";
  }
  function feedHTML() {
    var g = S.state.growth || [];
    if (!g.length) return '<div class="sub" style="font-size:11px">这里会记录你的每一次小进步 ✨</div>';
    return g.slice(0, 5).map(function (x) {
      return '<div class="feed-item"><span class="fi">' + x.icon + "</span><em>" + esc(x.t) + "</em></div>";
    }).join("");
  }

  /* 渲染引擎指示灯 */
  /* 渲染引擎指示灯：这是给家长排查用的，孩子读不懂，所以只在调试模式里出现（v94） */
  function renderTag() {
    if (!(S.state && S.state.godMode)) return "";
    return '<div class="render-tag" id="renderTag">🎨 渲染中…</div>';
  }
  function updateRenderTag() {
    var el = document.getElementById("renderTag");
    if (!el) return;
    var eng = (typeof window !== "undefined" && window.__RENDER_ENGINE) || "unknown";
    var stats = (typeof window !== "undefined" && window.__RENDER_STATS) || null;
    var fails = stats ? ((stats.fails.realistic || 0) + (stats.fails.bitmap || 0)) : 0;
    var txt, cls;
    if (eng === "realistic") { txt = "🦖 写实恐龙立绘"; cls = "render-tag ok"; }
    else if (eng === "bitmap") { txt = "🖌️ 兜底位图渲染"; cls = "render-tag warn"; }
    else { txt = "🎨 渲染中…"; cls = "render-tag"; }
    try { el.className = cls; } catch (e) {}
    el.innerHTML = txt + (fails > 0 ? "（渲染层降级 " + fails + " 次）" : "");
  }
  /* 玩法入口方块：图标 + 名字 + 一行说明，整块都能点（≥56px 高，手指好按）*/
  /* 家长在面板里可以藏起某个玩法：藏了就当它不存在（tile 返回空串） */
  /* 只数"恐龙图鉴"里的 118 只：神话生物也住在 dinos 里，但不算在图鉴里（否则会数出 119/118） */
  function T(id, ico, name, sub, cls, wide, go) {
    if (id && S.isHidden && S.isHidden(id)) return "";
    return tile(id, ico, name, sub, cls, wide, go);
  }
  function tile(id, ico, name, sub, cls, wide, go) {
    return '<button class="btn tile ' + cls + (wide ? " wide" : "") + '"' +
      (id ? ' id="' + id + '"' : "") + (go ? ' data-go="' + go + '"' : "") + ">" +
      '<span class="t-ico">' + ico + "</span>" +
      '<span class="t-name">' + name + "</span>" +
      '<span class="t-sub">' + sub + "</span></button>";
  }

  /* ---------- 安装提示 ---------- */
  /* v95：原来是一条常驻在首页最顶上的 13px 说明条 —— 那是写给家长的，孩子读不懂，
   * 还占掉小屏第一屏的空间。改成首访 3 秒后的一次 toast，看过就记住不再打扰。 */
  function maybeInstallToast() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
      if (localStorage.getItem("dino-install-hint-hide") === "1") return;
      localStorage.setItem("dino-install-hint-hide", "1");
    } catch (e) { return; }
    setTimeout(function () {
      if (App && App.toast) App.toast("📲 点分享 → 添加到主屏幕，离线也能玩");
    }, 3000);
  }

  /* ---------- 事件绑定 & 启动 ---------- */
  function boot() {
    var sp = document.getElementById("bootSplash");
    if (sp && sp.remove) sp.remove();   // v137：bundle 就绪，撤加载splash
    S.load();
    SFX.setEnabled(S.state.sfx);
    Academy.setApp(App);
    Library.setApp(App);
    Gacha.setApp(App);
    Battle.setApp(App);
    if (window.Dungeon) window.Dungeon.setApp(App);
    if (window.Island) window.Island.setApp(App);
    if (window.PaintShop && window.PaintShop.setApp) window.PaintShop.setApp(App);
    if (window.CodeMaze && window.CodeMaze.setApp) window.CodeMaze.setApp(App);
    if (window.Monopoly && window.Monopoly.setApp) window.Monopoly.setApp(App);
    if (window.Gomoku && window.Gomoku.setApp) window.Gomoku.setApp(App);
    if (window.Sandbox && window.Sandbox.setApp) window.Sandbox.setApp(App);
    if (window.FoodWeb && window.FoodWeb.setApp) window.FoodWeb.setApp(App);
    if (window.Olympic && window.Olympic.setApp) window.Olympic.setApp(App);
    if (window.Fossil && window.Fossil.setApp) window.Fossil.setApp(App);
    if (window.EatGame && window.EatGame.setApp) window.EatGame.setApp(App);
    Parent.setApp(App);
    if (window.Express && window.Express.setApp) window.Express.setApp(App);
    if (window.SpeciesUI) window.SpeciesUI.setApp(App);

    ensureWorldHomeBtn();
    worldSyncChrome();
    /* 从大世界用弹层方式打开的玩法（如装扮）：弹层一关就回大世界原地 */
    document.addEventListener("click", function () {
      if (!worldOverlay || !worldMode) return;
      setTimeout(function () {
        if (!worldOverlay || !worldMode) return;
        var ov = document.getElementById("overlayRoot");
        if (!ov || !String(ov.innerHTML || "").trim()) {
          worldOverlay = false;
          App.returnToWorld();
        }
      }, 30);
    }, true);
    document.getElementById("tabbar").querySelectorAll(".tab").forEach(function (b) {
      b.addEventListener("click", function () {
        SFX.click();
        App.go(b.getAttribute("data-tab"));
      });
    });
    document.getElementById("hdrStars").addEventListener("click", function () { SFX.click(); App.go("gacha"); });
    document.getElementById("hdrLayer").addEventListener("click", function () { SFX.click(); App.go("battle"); });
    var lockBtn = document.getElementById("btnParent");
    if (lockBtn) lockBtn.addEventListener("click", function () { SFX.click(); App.go("parent"); });

    if (window.Dino6 && window.Dino6.preloadAll) { try { window.Dino6.preloadAll(); } catch (e) {} }

    S.on("stars", function (info) {
      App.refreshHeader();
      App.toast("+" + info.n + " ⭐ " + (info.reason ? "（" + info.reason + "）" : ""));
    });
    S.on("xp", function (info) {
      if (info && info.n > 0) {
        App.floatXP("+" + info.n + " XP");
        App.refreshHeader();
      }
    });
    S.on("stageup", function (info) {
      var d = info && info.dino;
      if (!d) return;
      var from = Math.max(0, d.stage - (info.ups || 1));
      S.addGrowth(d.name + " 进化成「" + stageInfo(d.stage).name + "」！", "🎉");
      setTimeout(function () { App.evoCelebrate(d, from, d.stage); }, 120);
    });

    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      /* 有新版本接手的瞬间刷新一次：不刷会出现"旧外壳 + 新资源"的半残页面
       * （页面还拿着上一版的脚本，新功能点了没反应）。只刷一次，不会循环。 */
      try {
        var hadController = !!navigator.serviceWorker.controller;
        if (typeof navigator.serviceWorker.addEventListener === "function") {
          navigator.serviceWorker.addEventListener("controllerchange", function () {
            if (!hadController) return;
            try {
              if (sessionStorage.getItem("dp-sw-reloaded")) return;
              sessionStorage.setItem("dp-sw-reloaded", "1");
            } catch (e) { return; }
            location.reload();
          });
        }
      } catch (e) {}
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }

    try {
      App.go("home");
      try { window.dispatchEvent(new Event("dp-sprites")); } catch (e) {}
      if (S._recovered) App.toast("⚠️ 上次的存档没写完整，已经用备份恢复到最近一次");
      maybeInstallToast();
    } catch (e) {
      try {
        var v = document.getElementById("view");
        v.innerHTML = '<div class="card" style="text-align:center">' +
          "<h2>⚠️ 页面加载出错了</h2>" +
          '<div class="sub">' + String(e && e.message) + "</div>" +
          '<button class="btn block" onclick="location.reload()">刷新重试</button></div>';
      } catch (e2) {}
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.App = App;
})(this);
