/* ===== 家长面板 =====
 * 可改：星星 / 恐龙蛋 / 冒险层数 / 恐龙等级与阶段 / 数学等级 / 音效与朗读开关 / PIN
 * 幂等事务：所有修改先校验再落盘，可重置、可导出/导入（资产恒等）。
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX, App = null;
  var unlocked = false;

  function setApp(a) { App = a; }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }

  function render() {
    if (!unlocked) { gate(); return; }
    var st = S.state;
    var d = S.getActive();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card">' +
        "<h2>" + ic("lock", "🛡️") + " 家长面板</h2>" +
        '<div class="sub">这里可以调整孩子的进度与账号设置（默认 PIN：0000）</div>' +
      "</div>" +
      '<div class="card" id="parentQualityCard">' +
        '<div class="section-title" style="margin-top:0">🖥️ 画面质量</div>' +
        '<div class="sub" style="text-align:left">自动会在掉帧时降低分辨率保护流畅；选择立即生效并保存，不影响进度与奖励。</div>' +
        '<div class="parent-quality-row" id="parentQualityRow">' +
          '<button type="button" class="btn ghost pq-btn" data-quality="auto">自动</button>' +
          '<button type="button" class="btn ghost pq-btn" data-quality="smooth">流畅</button>' +
          '<button type="button" class="btn ghost pq-btn" data-quality="quality">画质</button>' +
        '</div>' +
        '<div class="sub" id="parentQualityNote" style="text-align:left"></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">资产与进度</div>' +
        '<label class="f">⭐ 星星数量（0–100000）</label>' +
        '<input type="number" id="fStars" value="' + st.stars + '" min="0" max="100000">' +
        '<label class="f">🥚 恐龙蛋数量（0–9999）</label>' +
        '<input type="number" id="fEggs" value="' + st.eggs + '" min="0" max="9999">' +
        '<label class="f">🗼 冒险层数（1–9999）</label>' +
        '<input type="number" id="fLayer" value="' + st.layer + '" min="1" max="9999">' +
        '<div class="btn-row" style="margin-top:12px">' +
          '<button class="btn block" id="btnSaveBasic">保存修改</button>' +
        "</div>" +
      "</div>" +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">' + ic("book", "🎓") + ' 学习难度（小学年级）</div>' +
        '<div class="sub" style="text-align:left">按孩子实际阅读水平选年级；题目会覆盖拼音、识字、数学、古诗、阅读理解。</div>' +
        '<label class="f">当前年级</label>' +
        '<select id="fGrade">' +
          [1,2,3,4,5,6].map(function (v) {
            return '<option value="' + v + '"' + (st.gradeLevel === v ? " selected" : "") + ">" + v + " 年级</option>";
          }).join("") +
        "</select>" +
        '<div class="switch" style="margin-top:10px"><div><div class="t">🚀 允许超前挑战</div><div class="d">孩子连续答对时自动升档，可突破年级限制</div></div>' +
          '<div class="toggle' + (st.allowAdvance ? " on" : "") + '" id="tgAdvance"></div></div>' +
        '<div class="sub" style="text-align:left">当前挑战难度：<b style="color:var(--gold)">' + (st.gradeLevel + (st.allowAdvance ? (st.challenge || 0) : 0)) + " 年级</b>" + (st.challenge ? "（已自动升 " + st.challenge + " 档）" : "") + "</div>" +
        '<div class="sub" style="text-align:left">当前可读古诗：<b style="color:var(--gold)">' + (D.poemsFor ? D.poemsFor(st.gradeLevel, st.allowAdvance).length : D.POEMS.length) + " / " + D.POEMS.length + " 首</b>（按年级限制，年级越高解锁越多）</div>" +
      "</div>" +
      customCard() +
      progressCard() +
      ecoLifeCard() +
      marketParentCard() +
      adventurerParentCard() +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">' + ic("chart", "📊") + ' 学习统计</div>' +
        '<div class="stat-grid">' + statCell("累计答题", S.totalAnswers() + " 题") +
          statCell("已掌握汉字", S.charMasteryCount() + " 字") +
          statCell("读过的古诗", S.poemCount() + " 首") +
          statCell("读过的短文", S.readingCount() + " 篇") +
          statCell("拼音正确率", S.domainAccuracy("pinyin") + "%") +
          statCell("识字正确率", S.domainAccuracy("char") + "%") +
          statCell("数学正确率", S.domainAccuracy("math") + "%") +
          statCell("阅读正确率", S.domainAccuracy("reading") + "%") +
        "</div>" +
        (function () {
          var fw = (st.foodweb && typeof st.foodweb === "object") ? st.foodweb : null;
          var fs = (fw && fw.stats && typeof fw.stats === "object") ? fw.stats : null;
          var fe = (fs && fs.estimate) || { n: 0, ok: 0 };
          var fc = (fs && fs.causal) || { n: 0, ok: 0 };
          var fb = fs ? (parseInt(fs.badges, 10) || 0) : 0;
          if (!fb && fw && fw.missions && typeof fw.missions === "object") {
            Object.keys(fw.missions).forEach(function (k) {
              var mp = fw.missions[k];
              if (mp && mp.done) fb += Math.max(0, Math.min(3, parseInt(mp.bestBadges, 10) || 0));
            });
          }
          return '<div class="fw-parent-line" id="fwParentLine">🔗 食物链挑战：估算 ' +
            (parseInt(fe.ok, 10) || 0) + "/" + (parseInt(fe.n, 10) || 0) +
            " · 因果推理 " + (parseInt(fc.ok, 10) || 0) + "/" + (parseInt(fc.n, 10) || 0) +
            " · 生态徽章 " + fb + "/15</div>";
        })() +
        '<div class="sub" style="margin-top:8px;text-align:left">建议围绕「读懂一段话 → 想清楚问题 → 自己找答案」来使用本应用；星星与装备只是奖励，真正的成长在阅读与思考。</div>' +
      "</div>" +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">出战恐龙</div>' +
        '<label class="f">恐龙</label>' +
        '<select id="fDino">' +
          st.dinos.map(function (x) {
            return '<option value="' + x.id + '"' + (x.id === st.activeDino ? " selected" : "") + ">" +
              esc(x.name) + "（" + esc(D.TIERS[x.tier].name) + "）</option>";
          }).join("") +
        "</select>" +
        '<label class="f">成长阶段（蛋 → 幼年 → 成年 → 机甲 → 究极）</label>' +
        '<select id="fStage">' +
          D.STAGES.map(function (sg) {
            return '<option value="' + sg.id + '"' + (d.stage === sg.id ? " selected" : "") + ">" +
              sg.icon + " " + sg.name + "</option>";
          }).join("") +
        "</select>" +
        '<label class="f">稀有度</label>' +
        '<select id="fTier">' +
          [1,2,3,4].map(function (v) {
            return '<option value="' + v + '"' + (d.tier === v ? " selected" : "") + ">" +
              ["普通","稀有","史诗","传说"][v - 1] + "</option>";
          }).join("") +
        "</select>" +
        '<div class="btn-row" style="margin-top:12px">' +
          '<button class="btn block" id="btnSaveDino">应用恐龙修改</button>' +
        "</div>" +
      "</div>" +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">设置</div>' +
        '<div class="switch"><div><div class="t">🔊 标准音朗读</div><div class="d">使用系统语音读拼音与古诗</div></div>' +
          '<div class="toggle' + (st.tts ? " on" : "") + '" id="tgTts"></div></div>' +
        '<div class="switch"><div><div class="t">🎵 音效</div><div class="d">合成音效与打击感</div></div>' +
          '<div class="toggle' + (st.sfx ? " on" : "") + '" id="tgSfx"></div></div>' +
        '<div class="switch"><div><div class="t">🐎 允许骑乘与飞行</div><div class="d">关闭后大世界里不能上坐骑、不能起飞（默认开启）</div></div>' +
          '<div class="toggle' + ((!(st.settings && st.settings.allowMount === false)) ? " on" : "") + '" id="tgMount"></div></div>' +
        '<label class="f">数学难度（20 以内 / 100 以内进阶）</label>' +
        '<select id="fMathLvl">' +
          '<option value="1"' + (st.mathLevel === 1 ? " selected" : "") + ">20 以内</option>" +
          '<option value="2"' + (st.mathLevel === 2 ? " selected" : "") + ">100 以内</option>" +
        "</select>" +
        renderEngineInfo() +
      "</div>" +
      '<div class="card" style="border-color:#6b5320">' +
        '<div class="section-title" style="margin-top:0">' + ic("bulb", "🧪") + ' 调试模式（给家长测试用）</div>' +
        '<div class="sub" style="text-align:left">开启「无敌模式」会一次性解锁：<b>全部 ' + D.SPECIES_LIST.length + ' 只恐龙图鉴</b>、<b>全部恐龙满级（究极进化体）</b>、<b>全部装备装扮</b>、全部古诗/识字/阅读、星星充足。仅用于测试体验，不影响正常游玩。</div>' +
        '<div class="settings-row" style="margin-top:8px"><div><div class="sl">无敌模式</div><div class="sd">' + (st.godMode ? "已开启（全图鉴/满级/全装扮）" : "未开启") + '</div></div>' +
          '<button class="btn ' + (st.godMode ? "ghost" : "green") + ' sm" id="btnGodMode">' + (st.godMode ? "关闭调试标记" : "开启无敌模式") + "</button></div>" +
        (st.godMode ? '<div class="sub" style="text-align:left;color:var(--gold)">已开启：图鉴 ' + (D.SPECIES_LIST || []).length + " 只全解锁 · 全部究极进化体 · 装备 " + (st.gear || []).length + " 件全解锁</div>" : "") +
      "</div>" +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">数据</div>' +
        '<div class="btn-row">' +
          '<button class="btn blue sm" id="btnExport">' + ic("download", "📤") + ' 导出存档</button>' +
          '<button class="btn ghost sm" id="btnImport">' + ic("upload", "📥") + ' 导入存档</button>' +
        "</div>" +
        '<div class="btn-row" style="margin-top:10px">' +
          '<button class="btn red sm" id="btnReset">' + ic("restart", "🗑️") + ' 清空重开</button>' +
          '<button class="btn ghost sm" id="btnPin">' + ic("lock", "🔑") + ' 修改 PIN</button>' +
        "</div>" +
      "</div>" +
      "</div>";

    /* v198：画面质量三档（默认自动）；只写偏好并实时通知沙盒，安静无弹窗 */
    (function () {
      var row = view.querySelector("#parentQualityRow"), note = view.querySelector("#parentQualityNote");
      function readQ() { var q = "auto"; try { q = localStorage.getItem("dino_render_quality") || "auto"; } catch (e) {} return (q === "smooth" || q === "quality") ? q : "auto"; }
      function paintQ() {
        var q = readQ();
        if (row) Array.prototype.forEach.call(row.querySelectorAll("[data-quality]"), function (b) { var on = b.getAttribute("data-quality") === q; if (on) b.classList.add("on"); else b.classList.remove("on"); b.setAttribute("aria-pressed", on ? "true" : "false"); });
        if (note) note.textContent = "当前：" + (q === "auto" ? "自动（推荐，掉帧时自动降低分辨率）" : (q === "smooth" ? "流畅（更低分辨率，优先帧率）" : "画质（最高分辨率）"));
      }
      if (row) Array.prototype.forEach.call(row.querySelectorAll("[data-quality]"), function (b) {
        b.addEventListener("click", function () {
          var q = b.getAttribute("data-quality") || "auto";
          try { localStorage.setItem("dino_render_quality", q); } catch (e) {}
          try { if (window.Sandbox && window.Sandbox._setQuality) window.Sandbox._setQuality(q); } catch (e2) {}
          paintQ(); try { if (SFX && SFX.click) SFX.click(); } catch (e3) {}
        });
      });
      paintQ();
    })();
    view.querySelector("#btnSaveBasic").addEventListener("click", function () {
      S.setField("stars", parseFloat(view.querySelector("#fStars").value) || 0);
      S.setField("eggs", parseFloat(view.querySelector("#fEggs").value) || 0);
      S.setField("layer", parseFloat(view.querySelector("#fLayer").value) || 1);
      SFX.correct();
      App.toast("已保存！");
      App.refreshHeader();
      render();
    });
    view.querySelector("#btnSaveDino").addEventListener("click", function () {
      var id = view.querySelector("#fDino").value;
      S.setActiveDino(id);
      S.setDinoStage(id, parseInt(view.querySelector("#fStage").value, 10));
      S.setDinoTier(id, parseInt(view.querySelector("#fTier").value, 10));
      SFX.correct();
      App.toast("恐龙设置已应用！");
      render();
    });
    view.querySelector("#tgTts").addEventListener("click", function () {
      S.state.tts = !S.state.tts; S.save(); render();
    });
    view.querySelector("#tgSfx").addEventListener("click", function () {
      S.state.sfx = !S.state.sfx; S.save(); SFX.setEnabled(S.state.sfx); render();
    });
    var tgMount = view.querySelector("#tgMount");
    if (tgMount) tgMount.addEventListener("click", function () {
      var cur = !(S.state.settings && S.state.settings.allowMount === false);
      var next = !cur;
      try {
        if (S.setSetting) S.setSetting("allowMount", next);
        else { if (!S.state.settings) S.state.settings = {}; S.state.settings.allowMount = next; S.save(); }
      } catch (e) {
        if (!S.state.settings) S.state.settings = {};
        S.state.settings.allowMount = next; S.save();
      }
      SFX.click();
      if (App && App.toast) App.toast(next ? "🐎 已允许骑乘与飞行" : "已关闭骑乘与飞行");
      render();
    });
    view.querySelector("#fGrade").addEventListener("change", function () {
      var g = parseInt(view.querySelector("#fGrade").value, 10) || 1;
      S.setGrade(g);
      App.toast("学习难度已设为 " + g + " 年级");
      render();
    });
    view.querySelector("#tgAdvance").addEventListener("click", function () {
      S.setAllowAdvance(!S.state.allowAdvance);
      App.toast(S.state.allowAdvance ? "已允许超前挑战" : "已限制为当前年级");
      render();
    });
    view.querySelector("#btnGodMode").addEventListener("click", function () {
      var on = !S.state.godMode;
      S.setGodMode(on);
      SFX.correct();
      App.toast(on ? "🧪 无敌模式已开启：全图鉴 / 全部满级 / 全装备解锁" : "已关闭无敌模式标记（数据保留）");
      App.refreshHeader();
      render();
    });
    view.querySelector("#fMathLvl").addEventListener("change", function () {
      S.setField("mathLevel", parseInt(view.querySelector("#fMathLvl").value, 10));
      App.toast("数学难度已切换");
    });
    Array.prototype.forEach.call(view.querySelectorAll(".pn-chip"), function (el) {
      el.addEventListener("click", function () {
        var id = el.getAttribute("data-tile");
        S.setHidden(id, !S.isHidden(id));
        SFX.click();
        App.toast(S.isHidden(id) ? "已从首页收起" : "已放回首页");
        render();
      });
    });
    var sr = view.querySelector("#fStarRate");
    if (sr) sr.addEventListener("change", function () {
      S.setSetting("starRate", parseInt(sr.value, 10));
      App.toast(parseInt(sr.value, 10) === 0 ? "已关闭奖励" : "奖励倍率已设为 " + sr.value + " 倍");
    });
    var dg = view.querySelector("#fDailyGoal");
    if (dg) dg.addEventListener("change", function () {
      S.setSetting("dailyGoal", parseInt(dg.value, 10));
      App.toast("每日目标已设为 " + dg.value + " 次");
    });
    view.querySelector("#btnExport").addEventListener("click", exportSave);    view.querySelector("#btnImport").addEventListener("click", importSave);
    view.querySelector("#btnReset").addEventListener("click", resetSave);
    view.querySelector("#btnPin").addEventListener("click", changePin);
  }

  /* ---------- 自定义：藏玩法 / 奖励倍率 / 每日目标 ---------- */
  var TILES = [
    ["btnIsland", "🏝️ 小岛漫游"], ["btnEatGame", "🦖 大吃小"], ["btnPlace", "📦 打包工厂"],
    ["btnStory", "📖 故事算术"], ["btnNumLine", "📏 数轴跳跃"], ["btnCommand", "🧭 指挥官"],
    ["btnDetective", "🔍 谁在说谎"], ["btnTalk", "🎤 讲给我听"],
    ["btnMaze", "🧩 编程训练营"], ["btnFoodWeb", "🔗 食物链挑战"], ["btnOlympic", "🏃 运动与身体"],
    ["btnFossil", "🦴 化石拼图"], ["btnWardrobe", "🧰 装扮"],
    ["btnMonopoly", "🎲 恐龙大富翁"], ["btnGomoku", "⚫ 五子棋"], ["btnSandbox", "🏝️ 沙盒岛"]
  ];

  function customCard() {
    var set = S.settings ? S.settings() : { hidden: {}, starRate: 1, dailyGoal: 20 };
    var hidden = set.hidden || {};
    var chips = TILES.map(function (t) {
      var off = !!hidden[t[0]];
      return '<button class="pn-chip' + (off ? " is-off" : " is-on") + '" data-tile="' + t[0] + '">' +
        esc(t[1]) + (off ? " · 已隐藏" : "") + "</button>";
    }).join("");
    return '<div class="card">' +
      '<div class="section-title" style="margin-top:0">' + ic("layers", "🎛️") + ' 自定义（家长说了算）</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">点一下就能把某个玩法从首页收起，孩子看不到就点不着。再点一次恢复。</div>' +
      '<div class="pn-chips">' + chips + "</div>" +
      '<label class="f">⭐ 奖励倍率（星星/经验）</label>' +
      '<select id="fStarRate">' +
        [0, 1, 2].map(function (v) {
          return '<option value="' + v + '"' + (set.starRate === v ? " selected" : "") + ">" +
            (v === 0 ? "不发奖励（只看成长）" : (v === 1 ? "正常" : "双倍（想多夸就选这个）")) + "</option>";
        }).join("") +
      "</select>" +
      '<label class="f">🎯 每日答对目标</label>' +
      '<select id="fDailyGoal">' +
        [10, 15, 20, 30, 40].map(function (v) {
          return '<option value="' + v + '"' + (set.dailyGoal === v ? " selected" : "") + ">" + v + " 次</option>";
        }).join("") +
      "</select>" +
      '<div class="sub" style="text-align:left;font-size:12px;margin-top:8px">奖励只影响星星与经验，不影响题目难度；难度让孩子自己在各玩法里选。</div>' +
    "</div>";
  }

  /* ---------- 各玩法的进度（版本更新后新加的东西也要看得见） ---------- */
  function gameRow(icon, name, rec, need, total, extra) {
    if (!rec) return "";
    var ok = 0;
    Object.keys(rec.ok || {}).forEach(function (k) { if ((rec.ok[k] || 0) >= need) ok += 1; });
    var right = rec.right || 0;
    var wrong = rec.wrong || 0;
    var wb = (rec.wb || []).length;
    return '<div class="settings-row"><div><div class="sl">' + icon + " " + esc(name) + "</div>" +
      '<div class="sd">答对 ' + right + " · 答错 " + wrong + " · 会了 " + ok + " / " + total + " 类" +
      (wb ? " · 错题本 " + wb : "") + (extra ? " · " + extra : "") + "</div></div></div>";
  }
  function progressCard() {
    var st = S.state;
    var rows = "";
    if (window.StoryMath) rows += gameRow("📖", "故事算术", st.story, 3, window.StoryMath._types.length);
    if (window.Place) {
      var pf = (st.place && typeof st.place === "object") ? st.place : {};
      var pfm = (pf.missions && typeof pf.missions === "object") ? pf.missions : {};
      var pfDone = 0, pfBadge = 0;
      Object.keys(pfm).forEach(function (k) {
        var pfp = pfm[k];
        if (pfp && pfp.done) { pfDone++; pfBadge += Math.max(0, Math.min(3, parseInt(pfp.bestBadges, 10) || 0)); }
      });
      var pfs = (pf.stats && typeof pf.stats === "object") ? pf.stats : {};
      var pfLevels = Math.min(5, Math.max(pfDone, parseInt(pfs.levels, 10) || 0));
      var pfBadges = Math.min(15, Math.max(pfBadge, parseInt(pfs.badges, 10) || 0));
      var pfWrong = Math.max(0, parseInt(pfs.wrong, 10) || 0);
      rows += '<div class="settings-row"><div><div class="sl">🧰 打包工厂</div><div class="sd">位值拆合 ' +
        pfLevels + " 关 · 徽章 " + pfBadges + "/15 · 错发 " + pfWrong + " 次</div></div></div>";
    }
    if (window.CodeMaze || window.CodeMazeData) {
      var cm = (st.codemaze && typeof st.codemaze === "object") ? st.codemaze : {};
      var cmX = window.CodeMazeData || {};
      var cmChTotal = Array.isArray(cmX.CHAPTERS) ? cmX.CHAPTERS.length : 4;
      var cmBugList = Array.isArray(cmX.BUG_LEVELS) ? cmX.BUG_LEVELS : (Array.isArray(cmX.BUGS) ? cmX.BUGS : []);
      var cmBugTotal = cmBugList.length || 6;
      var cmChapterBadges = (cm.chapterBadges && typeof cm.chapterBadges === "object") ? cm.chapterBadges : {};
      var cmBadges = 0;
      Object.keys(cmChapterBadges).forEach(function (k) { if (cmChapterBadges[k]) cmBadges += 1; });
      cmBadges = Math.min(cmChTotal, cmBadges);
      var cmBugRec = (cm.bugs && typeof cm.bugs === "object") ? cm.bugs : {};
      var cmFixed = 0, cmIndep = 0;
      Object.keys(cmBugRec).forEach(function (k) {
        if (cmBugRec[k] && cmBugRec[k].fixed) { cmFixed += 1; if (cmBugRec[k].independent) cmIndep += 1; }
      });
      cmFixed = Math.min(cmBugTotal, cmFixed);
      var cmStats = (cm.stats && typeof cm.stats === "object") ? cm.stats : {};
      var cmHints = Math.max(0, parseInt(cmStats.hints, 10) || 0);
      rows += '<div class="settings-row"><div><div class="sl">🧩 编程训练营</div><div class="sd">概念徽章 ' +
        cmBadges + "/" + cmChTotal + " · 修复 Bug " + cmFixed + "/" + cmBugTotal + " · 独立修复 " + cmIndep +
        " · 提示 " + cmHints + " 次</div></div></div>";
    }
    if (window.Olympic) {
      var ol = (st.olympic && typeof st.olympic === "object") ? st.olympic : {};
      var olRec = (ol.records && typeof ol.records === "object") ? ol.records : {};
      var olDone = 0;
      Object.keys(olRec).forEach(function (k) { if (olRec[k] && olRec[k].done) olDone += 1; });
      var olStats = (ol.stats && typeof ol.stats === "object") ? ol.stats : {};
      var olSci = (olStats.science && typeof olStats.science === "object") ? olStats.science : {};
      var olSciN = Math.max(0, parseInt(olSci.n, 10) || 0);
      var olSciOk = Math.min(olSciN, Math.max(0, parseInt(olSci.ok, 10) || 0));
      var olSessions = Math.max(0, parseInt(olStats.sessions, 10) || 0);
      rows += '<div class="settings-row"><div><div class="sl">🏃 运动与身体</div><div class="sd">完成 ' +
        Math.min(5, olDone) + "/5 · 科学问答 " + olSciOk + "/" + olSciN + " · 最近动一动 " + olSessions +
        " 次（自报数据，非医疗测量）</div></div></div>";
    }
    if (window.NumLine) rows += gameRow("📏", "数轴跳跃", st.numline, 3, window.NumLine._kinds.length);
    if (window.Command) rows += gameRow("🧭", "指挥官", st.command, 3, window.Command._levels.length);
    if (window.Detective) rows += gameRow("🔍", "谁在说谎", st.detective, 3, window.Detective._levels.length);
    if (window.WordProblem) rows += gameRow("🔎", "读题三关", st.wordproblem, 3, window.WordProblem._types.length);
    if (window.Island && st.island && st.island.ok) {
      var ir = st.island.ratioSum && st.island.n ? (st.island.ratioSum / st.island.n) : 1;
      rows += '<div class="settings-row"><div><div class="sl">🏝️ 小岛探索</div><div class="sd">完成 ' +
        st.island.ok + ' 次 · 平均绕路 ' + (Math.round(ir * 10) / 10) + ' 倍（1 倍＝笔直走过去）</div></div></div>';
    }
    if (window.Express) {
      rows += '<div class="settings-row"><div><div class="sl">🎤 讲给我听</div><div class="sd">讲清楚 ' +
        window.Express._cleared() + " / " + window.Express._items.length + " 个知识点 · 讲过 " +
        window.Express._tried() + " 个" +
        (window.Express._back() ? " · 还有 " + window.Express._back() + " 个没讲清楚" : "") +
        "</div></div></div>";
    }
    if (window.EatGame) {
      var eg = st.eatgame || {};
      var grad = 0;
      ["meadow", "rocks", "swamp", "ash"].forEach(function (z) { if ((eg.grad || {})[z] >= 1) grad += 1; });
      rows += gameRow("🦖", "大吃小", eg, 3, window.EatGame._kinds.length, "原野毕业 " + grad + " / 4");
    }
    if (window.SandboxCore) {
      var C = window.SandboxCore;
      var sb = (st.sandbox && typeof st.sandbox === "object") ? st.sandbox : null;
      var sSm = null;
      if (sb) { try { if (typeof C.explorationSummary === "function") sSm = C.explorationSummary(sb); } catch (eSm) {} }
      var sSeen = (sb && sb.seen && typeof sb.seen === "object") ? sb.seen : {};
      var sLmAll = (C && C.LANDMARKS) ? C.LANDMARKS : [];
      var sLmTotal = sLmAll.length || 9, sLmFound = 0, sDm = sSeen.landmarks || {};
      for (var sLi = 0; sLi < sLmAll.length; sLi++) if (sDm[sLmAll[sLi].id]) sLmFound++;
      if (sLmAll.length === 0) { Object.keys(sDm).forEach(function (k) { if (sDm[k]) sLmFound++; }); }
      var sStamps = (sSeen.zoneStamps && typeof sSeen.zoneStamps === "object") ? sSeen.zoneStamps : {};
      var sStampN = Object.keys(sStamps).length;
      if (sSm && sSm.zonesStamped != null) sStampN = Math.max(sStampN, sSm.zonesStamped);
      var sChests = (sSeen.chests && typeof sSeen.chests === "object") ? sSeen.chests : {};
      var sChestN = 0;
      Object.keys(sChests).forEach(function (k) { if (sChests[k] && sChests[k].opened) sChestN++; });
      var sChestTotal = (C && C.CHESTS) ? C.CHESTS.length : 8;
      var sZoneTotal = (C && C.REGIONS) ? C.REGIONS.length : 9;
      rows += '<div class="settings-row"><div><div class="sl">🌍 大世界探索</div><div class="sd">发现 ' +
        sLmFound + "/" + sLmTotal + " 地标 · 区域印章 " + sStampN + "/" + sZoneTotal + " · 宝箱 " + sChestN + "/" + sChestTotal +
        (sSm && sSm.pct != null ? " · 总探索 " + sSm.pct + "%" : "") + "</div></div></div>";
    }
    if (window.SandboxCore) {
      var Cobs = window.SandboxCore, sbO = (st.sandbox && typeof st.sandbox === "object") ? st.sandbox : null, obsSm = null;
      if (sbO && Cobs) { try { if (typeof Cobs.observationSummary === "function") obsSm = Cobs.observationSummary(sbO); } catch (eObs) {} }
      var obsTotal = 39, obsDone = 0, obsRec = 0, obsRecent = "";
      var obsRegLine = "";
      if (sbO && obsSm && obsSm.byRegion && Cobs) {
        try {
          var zidO = typeof Cobs.zoneOf === "function" ? Cobs.zoneOf(Number(sbO.px) || 0, Number(sbO.pz) || 0) : "";
          var zrO = obsSm.byRegion[zidO];
          if (zrO) {
            var rgO = (Cobs.REGIONS && Cobs.REGIONS[zidO]) || {};
            obsRegLine = " · 当前区 " + (rgO.name || zidO) + " " + (zrO.done || 0) + "/" + (zrO.total || 0);
          }
        } catch (eZr) {}
      }
      if (obsSm && typeof obsSm === "object") {
        obsTotal = obsSm.total != null ? Number(obsSm.total) : (Array.isArray(obsSm.tasks) ? obsSm.tasks.length : 39);
        if (obsSm.done != null && typeof obsSm.done === "number") obsDone = Number(obsSm.done);
        else if (obsSm.doneCount != null) obsDone = Number(obsSm.doneCount);
        else if (obsSm.completed != null) obsDone = Number(obsSm.completed);
        else if (Array.isArray(obsSm.tasks)) obsDone = obsSm.tasks.filter(function (t) { return t && (t.done || t.status === "done" || t.completed); }).length;
        if (obsSm.records != null && typeof obsSm.records === "number") obsRec = Number(obsSm.records);
        else if (Array.isArray(obsSm.records)) obsRec = obsSm.records.length;
        else if (obsSm.recordCount != null) obsRec = Number(obsSm.recordCount);
        obsRecent = obsSm.recent || obsSm.last || "";
        if (obsRecent && typeof obsRecent === "object") obsRecent = obsRecent.note || obsRecent.title || obsRecent.taskTitle || "";
      }
      if (!obsTotal && Cobs && typeof Cobs.observationTasks === "function") { try { var otl = Cobs.observationTasks(); if (otl && otl.length) obsTotal = otl.length; } catch (eOt) {} }
      if (!obsTotal) obsTotal = 6;
      var obsMap = (sbO && sbO.seen && sbO.seen.observations && typeof sbO.seen.observations === "object") ? sbO.seen.observations : {};
      if (!obsRec) obsRec = Object.keys(obsMap).length;
      if (!obsDone) {
        Object.keys(obsMap).forEach(function (k) { var o = obsMap[k]; if (o && (o.status === "done" || o.status === "complete" || o.done || o.explain != null || o.explainAt || o.note)) obsDone++; });
      }
      if (!obsRecent) Object.keys(obsMap).forEach(function (k) { if (obsMap[k] && obsMap[k].note) obsRecent = String(obsMap[k].note); });
      rows += '<div class="settings-row"><div><div class="sl">🌿 生态观察</div><div class="sd">完成 ' +
        Math.min(obsDone, obsTotal) + "/" + obsTotal + obsRegLine + " · 发现记录 " + obsRec +
        (obsRecent ? " · 最近发现：" + esc(String(obsRecent).slice(0, 36)) : "") + "</div></div></div>";
    }
    if (!rows) return "";
    return '<div class="card">' +
      '<div class="section-title" style="margin-top:0">🧮 各玩法进度</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">「会了」= 第一次就答对、累计 3 次；蒙对的不算。</div>' +
      rows + "</div>";
  }

  /* v176：家长面板 · 真实生态统计（观察 39 / 野龙 / 今日捕猎出生 / 遗骸 / 近期事件） */
  function ecoLifeCard() {
    var st = S.state || {};
    var sb = (st.sandbox && typeof st.sandbox === "object") ? st.sandbox : null;
    var C = window.SandboxCore;
    var D = window.DATA || {};
    var obsDone = 0, obsTotal = 39, obsRec = 0, obsReg = "", curRegName = "森林";
    var counts = null, today = {}, remainsN = 0, evs = [];
    var EVTYPE = { hunt: "🦖 捕猎", birth: "🐣 出生", death: "🦴 自然循环", injury: "🩹 受伤", recover: "💚 恢复", competition: "🦖 同类竞争", mature: "🌱 幼崽长大", flee: "🏃 逃跑", defend: "🛡️ 护幼", migrate_start: "🚶 出发迁徙", migrate_arrive: "🚶 到达新区域" };
    if (sb && C) {
      try {
        if (typeof C.ensureEco === "function") C.ensureEco(sb, Date.now());
        if (typeof C.applyOfflineEco === "function") C.applyOfflineEco(sb, Date.now());
      } catch (e0) {}
      try {
        var ob = typeof C.observationSummary === "function" ? C.observationSummary(sb) : null;
        if (ob) {
          obsTotal = Number(ob.total) || 39;
          obsDone = Number(ob.done != null ? ob.done : (ob.doneCount != null ? ob.doneCount : ob.completed || 0)) || 0;
          var om = (sb.seen && sb.seen.observations && typeof sb.seen.observations === "object") ? sb.seen.observations : {};
          obsRec = Object.keys(om).length;
          var zid = "";
          try { if (typeof C.zoneOf === "function") zid = C.zoneOf(Number(sb.px) || 0, Number(sb.pz) || 0) || ""; } catch (eZ) {}
          var rg = (C.REGIONS && C.REGIONS[zid]) || {};
          curRegName = (rg.icon ? rg.icon + " " : "") + (rg.name || zid || "森林");
          var zs = (ob.byRegion && typeof ob.byRegion === "object") ? ob.byRegion[zid] : null;
          if (!zs && Array.isArray(ob.items)) {
            var ztot = 0, zdn = 0;
            ob.items.forEach(function (it) { if (it && it.region === zid) { ztot++; if (it.done) zdn++; } });
            zs = { done: zdn, total: ztot };
          }
          if (zs) obsReg = "当前区 " + curRegName + " " + (Number(zs.done) || 0) + "/" + (Number(zs.total) || 0);
        }
      } catch (e1) {}
      try {
        var es = typeof C.ecoSummary === "function" ? C.ecoSummary(sb, Date.now()) : null;
        if (es) {
          counts = es.counts || {};
          today = es.dayCounters || es.today || {};
          remainsN = Array.isArray(es.remains) ? es.remains.length : 0;
          evs = Array.isArray(es.events) ? es.events : [];
        }
      } catch (e2) {}
    }
    var wildsN = counts ? (Number(counts.wilds) || 0) : 0;
    var gentleN = counts ? (Number(counts.gentle) || 0) : 0;
    var predN = counts ? (Number(counts.predators) || 0) : 0;
    var juvN = counts ? (Number(counts.juveniles) || 0) : 0;
    var hurtN = counts ? ((Number(counts.injured) || 0) + (Number(counts.critical) || 0)) : 0;
    var eventsHtml = "";
    if (evs.length) {
      eventsHtml = '<div class="parent-eco-events" id="parentEcoEvents">' + evs.slice(-3).reverse().map(function (ev) {
        var tp = ev && ev.type ? String(ev.type) : "";
        var label = EVTYPE[tp] || "✨ 生态变化";
        var dayTxt = (ev && ev.day != null) ? ("第 " + (Number(ev.day) + 1) + " 日") : "";
        return '<div class="pe-row" data-eco-event="' + esc(tp) + '">' + esc(label) + (dayTxt ? " · " + esc(dayTxt) : "") + "</div>";
      }).join("") + "</div>";
    } else {
      eventsHtml = '<div class="parent-eco-events" id="parentEcoEvents"><div class="pe-row">还没有生态事件记录，进入大世界走走吧。</div></div>';
    }
    return '<div class="card" id="parentEcoCard">' +
      '<div class="section-title" style="margin-top:0">' + ic("seedling", "🌿") + ' 生态世界（真实统计）</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">观察完成 ' + Math.min(obsDone, obsTotal) + "/" + obsTotal + (obsReg ? "（" + esc(obsReg) + "）" : "") + " · 发现记录 " + obsRec + " 条；不刷星、不夸大。</div>" +
      '<div class="parent-eco-kpis">' +
        '<div class="parent-eco-kpi" data-parent-eco="observation"><b>' + Math.min(obsDone, obsTotal) + "/" + obsTotal + '</b>观察任务' + (obsReg ? " · " + esc(obsReg) : "") + "</div>" +
        '<div class="parent-eco-kpi" data-parent-eco="wilds"><b>' + wildsN + '</b>现有野龙 · 草食 ' + gentleN + " / 凶龙 " + predN + "</div>" +
        '<div class="parent-eco-kpi" data-parent-eco="juveniles"><b>' + juvN + '</b>幼崽 · 受伤休息 ' + hurtN + " 只</div>" +
        '<div class="parent-eco-kpi" data-parent-eco="today"><b>' + (Number(today.hunts) || 0) + " / " + (Number(today.births) || 0) + '</b>今日捕猎 / 出生</div>' +
        '<div class="parent-eco-kpi" data-parent-eco="compete"><b>' + (Number(today.competitions) || 0) + " / " + (Number(today.injuries) || 0) + '</b>今日竞争 / 受伤</div>' +
        '<div class="parent-eco-kpi" data-parent-eco="remains"><b>' + remainsN + '</b>现有遗骸（回归自然）</div>' +
      "</div>" +
      eventsHtml +
      '<div class="sub" style="text-align:left;font-size:12px;margin-top:6px">说明：捕猎、竞争、繁殖、伤病与遗骸来自生态世界实时状态；幼崽会成长，死亡后留下遗骸慢慢回归自然，不血腥、不发星。</div>' +
    "</div>";
  }

  /* v177：家长面板 · 真实经济统计（🐚 贝壳币；不排名、不夸大财商、不催消费） */
  /* v182：冒险家装扮 / 技能形态 / 探索机关 真实统计（不排名、不评价、不比较孩子） */
  function adventurerParentCard() {
    var sum = null;
    try { if (window.Sandbox && typeof window.Sandbox._advParentSummary === "function") sum = window.Sandbox._advParentSummary(); } catch (e0) {}
    if (!sum || !sum.gear || !sum.skills) {
      try { if (window.Sandbox && typeof window.Sandbox._advSnapshot === "function") { var sn = window.Sandbox._advSnapshot(); if (sn && sn.parent) sum = sn.parent; } } catch (e1) {}
    }
    if (!sum || !sum.gear || !sum.skills) return "";
    var g = sum.gear, sk = sum.skills, gd = sum.gadgets || { solved: 0, total: 0, list: [] };
    var gearIcons = (g.list || []).map(function (it) { return (it.icon || "🎁") + esc(it.name || it.id || ""); }).join("、");
    var skillRows = (sk.list || []).map(function (x) {
      return '<span class="pv182-chip' + (x.unlocked ? " on" : "") + '" data-adv-skill="' + esc(x.id || "") + '">' + (x.icon || "✨") + " " + esc(x.name || "") + (x.unlocked ? " · 用过 " + (Number(x.used) || 0) + " 次" : " · 未解锁") + (x.active ? " · 当前" : "") + '</span>';
    }).join("");
    var gadgetRows = (gd.list || []).map(function (x) {
      return '<span class="pv182-chip' + (x.solved ? " on" : "") + '" data-adv-gadget="' + esc(x.id || "") + '">' + (x.solved ? "✅" : (x.icon || "🌀")) + " " + esc(x.name || "") + (x.solved ? " · 已解开" : " · 待探索") + '</span>';
    }).join("");
    return '<div class="card" id="parentAdventurerCard">' +
      '<div class="section-title" style="margin-top:0">' + ic("sparkle", "✨") + ' 冒险家装扮与技能形态（真实统计）</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">只记录孩子真实穿过的装扮、用过的形态和解开的机关；不排名、不比较孩子，也不评价“玩得好不好”。装扮没有耐久、不损坏；形态没有能量条，也没有倒计时压力。</div>' +
      '<div class="parent-v182-box" id="parentAdventurerV182">' +
        '<div class="parent-v178-grid">' +
          '<div class="parent-v178-cell" data-parent-adv="gear"><span>🧵 冒险家装扮</span><b>已收集 ' + (Number(g.owned) || 0) + "/" + (Number(g.total) || 0) + ' · 已穿 ' + (Number(g.equippedCount) || 0) + '/6</b></div>' +
          '<div class="parent-v178-cell" data-parent-adv="skills"><span>✨ 技能形态</span><b>已解锁 ' + (Number(sk.unlockedCount) || 0) + "/" + (Number(sk.total) || 0) + ' · 当前 ' + esc(sk.activeName || sk.active || "风羽") + '</b></div>' +
          '<div class="parent-v178-cell" data-parent-adv="gadgets"><span>🌀 探索机关</span><b>已解开 ' + (Number(gd.solved) || 0) + "/" + (Number(gd.total) || 0) + '</b></div>' +
        '</div>' +
        (skillRows ? '<div class="pv182-row"><span class="pv182-label">形态使用</span><div class="pv182-chips">' + skillRows + '</div></div>' : "") +
        (gadgetRows ? '<div class="pv182-row"><span class="pv182-label">机关进度</span><div class="pv182-chips">' + gadgetRows + '</div></div>' : "") +
        (gearIcons ? '<div class="sub" style="text-align:left;font-size:12px;margin-top:4px">已拥有装扮：' + esc(gearIcons) + (g.attrsText && g.attrsText !== "纯外观" ? " · 当前小帮助：" + esc(g.attrsText) : "") + '</div>' : "") +
      '</div>' +
    '</div>';
  }

  function marketParentCard() {
    var st = S.state || {};
    var sum = null;
    try {
      if (window.Sandbox && typeof window.Sandbox._marketParentSummary === "function") sum = window.Sandbox._marketParentSummary();
    } catch (e0) { sum = null; }
    if (!sum || typeof sum !== "object") {
      var sb = (st.sandbox && typeof st.sandbox === "object") ? st.sandbox : null;
      var MC = window.MarketCore;
      if (sb && MC && typeof MC.ensureMarket === "function") { try { MC.ensureMarket(sb, Date.now()); } catch (e1) {} }
      if (sb && sb.market && typeof sb.market === "object") {
        var mm = sb.market, led = Array.isArray(mm.ledger) ? mm.ledger : [];
        var inc = 0, exp = 0, od = 0;
        led.forEach(function (e) { if (e && e.delta > 0) inc += e.delta; else if (e && e.delta < 0) exp += -e.delta; if (e && e.type === "order" && e.delta > 0) od++; });
        sum = { ok: true, balance: Number(mm.coins) || 0, totalIncome: inc, totalExpense: exp, ordersDone: od, ledger: led, recentLedger: led.slice(-3).reverse(),
          goalProgress: (function () { var g = mm.goal, has = !!(g && typeof g === "object"); if (!has) return { active: false, label: "还没设储蓄目标", current: 0, target: 0, pct: 0, done: false }; if (g.kind === "item" || g.itemId) { var owned = Number(mm.backpackLv) > 0; return { active: true, label: "存一个探险背包", current: owned ? 1 : 0, target: 1, pct: owned ? 100 : 0, done: owned }; } var t = Number(g.target || g.coins || 50) || 50, c = Number(mm.coins) || 0; return { active: true, label: "存 " + t + " 贝壳币", current: c, target: t, pct: Math.min(100, Math.round(c / t * 100)), done: c >= t }; })(),
          byCategory: (function () { var cats = {}; led.forEach(function (e) { var k = (e && e.type) || "other"; if (!cats[k]) cats[k] = { count: 0, income: 0, expense: 0 }; cats[k].count++; if (e.delta > 0) cats[k].income += e.delta; else cats[k].expense += -e.delta; }); return cats; })()
        };
      }
    }
    if (!sum) sum = { ok: false, balance: 20, totalIncome: 0, totalExpense: 0, ordersDone: 0, ledger: [], recentLedger: [], goalProgress: { active: false, label: "还没设储蓄目标", current: 0, target: 0, pct: 0, done: false }, byCategory: {} };
    var gp = sum.goalProgress || { active: false };
    var led = (Array.isArray(sum.ledger) ? sum.ledger : []);
    var recent = (Array.isArray(sum.recentLedger) && sum.recentLedger.length) ? sum.recentLedger : led.slice(-3).reverse();
    var typeIcon = { buy: "🛒", sell: "💰", order: "📦", income: "✨", process: "🧺", craft: "🧺", give: "❤️", gift: "❤️", caravan: "🐫", upgrade: "🏪", prediction: "📈", rep: "🏅" };
    function itemsTxt(items) {
      if (!items) return "";
      if (typeof items === "string") return items;
      if (Array.isArray(items)) return items.map(function (it) { if (!it) return ""; if (typeof it === "string") return it; return (it.name || it.itemId || it.id || "物品") + (it.qty != null ? "×" + it.qty : ""); }).filter(Boolean).join("、");
      if (typeof items === "object") return Object.keys(items).map(function (k) { var v = items[k]; return k + "×" + (v && typeof v === "object" ? (v.qty != null ? v.qty : 1) : v); }).join("、");
      return "";
    }
    var rows = recent.slice(0, 3).map(function (e) {
      if (!e) return "";
      var d = Number(e.delta) || 0;
      return '<div class="pe-row parent-mkt-led" data-mkt-ledger-type="' + esc(String(e.type || "")) + '">' + (typeIcon[e.type] || "🧾") + " " + esc(e.title || "交易") + ' · <b>' + (d > 0 ? "+" : "") + d + ' 🐚</b> · 余额 ' + (Number(e.balance) || 0) + ' 🐚</div>';
    }).join("");
    var repInfoV = sum.reputation || {};
    var stallLvV = Number(sum.stallLv) || 1;
    var giveV = sum.giving || {};
    var predV = sum.predictions || {};
    var cvV = sum.caravan || {};
    var procV = sum.processed || {};
    /* v178c：未结算预测绝不显示实际涨跌/原因/对错（即使数据里带有这些字段） */
    var predLastV = (predV.lastResult && predV.lastResult.resolved) ? predV.lastResult : null;
    var predWaitV = null;
    if (!predLastV && Array.isArray(predV.history)) {
      for (var pvi = 0; pvi < predV.history.length; pvi++) {
        if (predV.history[pvi] && !predV.history[pvi].resolved) { predWaitV = predV.history[pvi]; break; }
      }
    }
    var predRowHtml = "";
    var waitIsNewer = !!(predWaitV && (!predLastV || (Number(predWaitV.day) || 0) >= (Number(predLastV.day) || 0)));
    if (waitIsNewer) {
      predRowHtml = '<div class="pe-row parent-pred-last wait" data-pred-resolved="0">最近预测：' + esc((predWaitV.icon || "📦") + " " + (predWaitV.itemName || "")) + ' · 你猜 ' + esc(predWaitV.guessLabel || predWaitV.guess || "") + ' · 等明天揭晓</div>';
    } else if (predLastV) {
      predRowHtml = '<div class="pe-row parent-pred-last" data-pred-resolved="1">最近预测：' + esc((predLastV.icon || "📦") + " " + (predLastV.itemName || "")) + ' · 你猜 ' + esc(predLastV.guessLabel || predLastV.guess || "") + ' / 实际 ' + esc(predLastV.actualLabel || predLastV.actualTrend || "") + ' · ' + (predLastV.correct ? "猜对" : "没猜对") + (predLastV.reason ? (" · " + esc(predLastV.reason)) : "") + '</div>';
    }
    var v178Html = '<div class="parent-v178-box" id="parentMarketV178">' +
      '<div class="parent-v178-grid">' +
        '<div class="parent-v178-cell" data-parent-market="reputation"><span>🏅 信誉徽章</span><b>' + esc(repInfoV.levelName || "新面孔") + ' · ' + (Number(repInfoV.points) || 0) + ' 点</b></div>' +
        '<div class="parent-v178-cell" data-parent-market="stallLv"><span>🏪 摊位等级</span><b>Lv' + stallLvV + '</b></div>' +
        '<div class="parent-v178-cell" data-parent-market="giving"><span>❤️ 给予（自愿）</span><b>' + (Number(giveV.count) || 0) + ' 次 · ' + (Number(giveV.coins) || 0) + ' 🐚' + ((Number(giveV.totalItems) || 0) > 0 ? (' · 物品 ' + Number(giveV.totalItems) + ' 份') : '') + (((Number(giveV.cardsCount) || (giveV.cards && giveV.cards.length) || 0) > 0) ? (' · ' + (Number(giveV.cardsCount) || (giveV.cards && giveV.cards.length)) + ' 张感谢卡') : '') + '</b></div>' +
        '<div class="parent-v178-cell" data-parent-market="predictions"><span>📈 预测记录</span><b>' + (Number(predV.total) || 0) + ' 次 · 猜对 ' + (Number(predV.correct) || 0) + ' 次</b></div>' +
        '<div class="parent-v178-cell" data-parent-market="caravan"><span>🐫 商队交易</span><b>' + (Number(cvV.trades) || 0) + ' 次 · ' + (Number(cvV.income) || 0) + ' 🐚' + ((Number(cvV.rare) || 0) > 0 ? (' · 稀有货 ' + Number(cvV.rare) + ' 件') : '') + '</b></div>' +
        '<div class="parent-v178-cell" data-parent-market="processed"><span>🧺 加工记录</span><b>' + (Number(procV.count) || 0) + ' 次 · 花 ' + (Number(procV.spent) || 0) + ' 🐚' + ((Number(procV.soldCount) || 0) > 0 ? (' · 卖出 ' + Number(procV.soldCount) + ' 份') : '') + '</b></div>' +
      '</div>' +
      predRowHtml +
      '<div class="sub" style="text-align:left;font-size:12px;margin-top:6px">给予完全自愿、无奖励；预测只用于回看思考，不给贝壳币。信誉只来自完成订单和预测猜对，不排名、不衰减、无惩罚；不评价孩子“财商”，也不催捐。</div>' +
      '<div class="sub" style="text-align:left;font-size:12px;margin-top:3px">信誉解锁：5 分老熟人（商队/稀有货 + 摊位 Lv2）· 12 分好伙伴（摊位 Lv3 + 商队收购 +10%）· 24 分小镇之友（小镇纪念钟 50🐚）。</div>' +
    '</div>';
    var cats = sum.byCategory && typeof sum.byCategory === "object" ? sum.byCategory : {};
    var catKeys = Object.keys(cats);
    var catText = catKeys.map(function (k) { var nm = { buy: "买入", sell: "卖出", order: "订单", income: "收入", process: "加工", craft: "加工", give: "给予", gift: "给予", caravan: "商队", upgrade: "摊位升级", prediction: "预测" }[k] || k; return nm + " " + ((cats[k] && cats[k].count) || 0) + " 笔"; }).join(" · ");
    return '<div class="card" id="parentMarketCard">' +
      '<div class="section-title" style="margin-top:0">' + ic("box", "🐚") + ' 营地集市（真实统计）</div>' +
      '<div class="sub" style="text-align:left;font-size:12px">🐚 贝壳币和 ⭐ 星币完全分开：靠正向行为与真实买卖获得，不充值、不抽盲盒、不赌博、不借贷、不发星。</div>' +
      '<div class="parent-eco-kpis">' +
        '<div class="parent-eco-kpi" data-parent-market="balance"><b>' + (Number(sum.balance) || 0) + ' 🐚</b>贝壳币余额</div>' +
        '<div class="parent-eco-kpi" data-parent-market="income"><b>' + (Number(sum.totalIncome) || 0) + ' 🐚</b>累计收入</div>' +
        '<div class="parent-eco-kpi" data-parent-market="expense"><b>' + (Number(sum.totalExpense) || 0) + ' 🐚</b>累计支出</div>' +
        '<div class="parent-eco-kpi" data-parent-market="orders"><b>' + (Number(sum.ordersDone) || 0) + ' 张</b>完成订单</div>' +
      '</div>' +
      '<div class="parent-mkt-goal" id="parentMarketGoal">' +
        '<div class="pmg-head"><b>🎯 储蓄目标</b>' + (gp.active && gp.done ? '<span class="sb-mkt-done">已达成</span>' : '') + '</div>' +
        '<div class="pmg-label">' + esc(gp.active ? gp.label : "还没设储蓄目标（可在营地集市的账本里设）") + '</div>' +
        (gp.active ? '<div class="pmg-bar"><i style="width:' + Math.max(0, Math.min(100, gp.pct || 0)) + '%"></i></div><div class="pmg-num">' + esc(String(gp.current || 0) + " / " + (gp.target || 0) + " · " + (gp.pct || 0) + "%") + '</div>' : "") +
      '</div>' +
      '<div class="parent-eco-events" id="parentMarketLedger">' +
        (rows || '<div class="pe-row">还没有交易记录；进入大世界的营地集市，用初始 20 贝壳币试试买卖吧。</div>') +
      '</div>' +
      v178Html +
      (catText ? '<div class="sub" style="text-align:left;font-size:12px;margin-top:6px">品类记录：' + esc(catText) + '</div>' : "") +
      '<div class="sub" style="text-align:left;font-size:12px;margin-top:6px">说明：这里只展示真实余额、收支、订单、给予、预测与账本；不排名、不比较孩子、不夸大“财商”，也不催孩子花钱。</div>' +
    '</div>';
  }

  function statCell(label, value) {
    return '<div class="stat-cell">' + esc(label) + "<b>" + esc(value) + "</b></div>";
  }

  /* 渲染引擎信息（诊断用：确认当前跑的是写实管线还是被降级） */  function renderEngineInfo() {
    var eng = (typeof window !== "undefined" && window.__RENDER_ENGINE) || "unknown";
    var stats = (typeof window !== "undefined" && window.__RENDER_STATS) || null;
    var nameMap = {
      realistic: "🦖 写实恐龙立绘（render6 · AI 写实生成）",
      bitmap: "🖌️ 位图曲线（render2 · 兜底）",
      unknown: "… 渲染中"
    };
    var fails = stats ? ((stats.fails.realistic || 0) + (stats.fails.bitmap || 0)) : 0;
    return '<div class="sub" style="margin-top:10px">🖥️ 渲染引擎：<b>' + (nameMap[eng] || eng) + "</b>" +
      (fails > 0 ? " · 渲染层已降级 " + fails + " 次（若持续降级请反馈设备型号）" : "") +
      '<br><span style="font-size:12px;opacity:.75">写实恐龙立绘由 AI 生成（Pollinations 免费生图通道），仅用于本应用的非商业展示。</span></div>';
  }

  /* ---------- PIN 门 ---------- */  function gate() {
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card" style="text-align:center">' +
        "<h2>" + ic("lock", "🛡️") + " 家长入口</h2>" +
        '<div class="sub">请输入 4 位数字 PIN（默认 0000）</div>' +
        '<input type="password" id="pinInput" inputmode="numeric" maxlength="4" style="text-align:center;font-size:26px;letter-spacing:12px">' +
        '<button class="btn block" id="pinOk" style="margin-top:12px">进入</button>' +
        '<div class="sub" style="margin-top:10px">忘了 PIN？可以在家长面板里修改（需先进入）。</div>' +
      "</div></div>";
    view.querySelector("#pinOk").addEventListener("click", checkPin);
    view.querySelector("#pinInput").addEventListener("keydown", function (e) { if (e.key === "Enter") checkPin(); });
  }
  function checkPin() {
    var inp = document.getElementById("pinInput");
    if (!inp) return;
    if (inp.value === S.state.pin) {
      unlocked = true;
      SFX.correct();
      render();
    } else {
      SFX.wrong();
      App.toast("PIN 不对哦");
      inp.value = "";
    }
  }
  function changePin() {
    var ov = document.getElementById("overlayRoot");
    ov.innerHTML =
      '<div class="overlay"><div class="sheet">' +
        '<button class="close-x" id="pinClose">✕</button>' +
        "<h3>🔑 修改 PIN</h3>" +
        '<input type="password" id="newPin" inputmode="numeric" maxlength="4" placeholder="新 4 位 PIN" style="text-align:center;font-size:24px;letter-spacing:12px">' +
        '<button class="btn block" id="pinSave" style="margin-top:12px">保存新 PIN</button>' +
      "</div></div>";
    ov.querySelector("#pinClose").addEventListener("click", function () { ov.innerHTML = ""; });
    ov.querySelector("#pinSave").addEventListener("click", function () {
      var v = ov.querySelector("#newPin").value;
      if (!/^\d{4}$/.test(v)) { App.toast("请输入 4 位数字"); return; }
      S.setField("pin", v);
      SFX.correct();
      ov.innerHTML = "";
      App.toast("PIN 已修改");
    });
  }

  /* ---------- 数据 ---------- */
  function exportSave() {
    var json = S.exportJSON();
    try {
      var blob = new Blob([json], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "dino-pinyin-save-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    } catch (e) {}
    var ov = document.getElementById("overlayRoot");
    ov.innerHTML =
      '<div class="overlay"><div class="sheet">' +
        '<button class="close-x" id="expClose">✕</button>' +
        "<h3>📤 导出存档</h3>" +
        '<div class="sub">文件已下载。也可以复制下面的文字保存：</div>' +
        '<textarea id="expText" readonly style="width:100%;height:120px;font-size:12px;margin-top:8px;background:#0c1226;color:#9aa7c7;border:1px solid var(--line);border-radius:12px;padding:8px">' +
        esc(json) + "</textarea>" +
        '<button class="btn blue block" id="expCopy" style="margin-top:10px">复制到剪贴板</button>' +
      "</div></div>";
    ov.querySelector("#expClose").addEventListener("click", function () { ov.innerHTML = ""; });
    ov.querySelector("#expCopy").addEventListener("click", function () {
      var ta = ov.querySelector("#expText");
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      try {
        if (navigator.clipboard) navigator.clipboard.writeText(json);
        ok = true;
      } catch (e) {}
      App.toast(ok ? "已复制！" : "请长按文字手动复制");
    });
  }

  function importSave() {
    var ov = document.getElementById("overlayRoot");
    ov.innerHTML =
      '<div class="overlay"><div class="sheet">' +
        '<button class="close-x" id="impClose">✕</button>' +
        "<h3>📥 导入存档</h3>" +
        '<div class="sub">粘贴之前导出的 JSON 存档文字（会覆盖当前进度，请先导出备份）</div>' +
        '<textarea id="impText" style="width:100%;height:150px;font-size:12px;margin-top:8px;background:#0c1226;color:#9aa7c7;border:1px solid var(--line);border-radius:12px;padding:8px"></textarea>' +
        '<button class="btn blue block" id="impGo" style="margin-top:10px">校验并导入</button>' +
      "</div></div>";
    ov.querySelector("#impClose").addEventListener("click", function () { ov.innerHTML = ""; });
    ov.querySelector("#impGo").addEventListener("click", function () {
      var r = S.importJSON(ov.querySelector("#impText").value);
      App.toast(r.msg);
      if (r.ok) {
        SFX.correct();
        ov.innerHTML = "";
        App.refreshHeader();
        render();
      } else {
        SFX.wrong();
      }
    });
  }

  function resetSave() {
    var ov = document.getElementById("overlayRoot");
    ov.innerHTML =
      '<div class="overlay"><div class="sheet">' +
        "<h3>⚠️ 清空重开</h3>" +
        '<div class="sub">将删除所有恐龙、星星和进度，且无法恢复。确定吗？</div>' +
        '<div class="btn-row" style="margin-top:14px">' +
          '<button class="btn ghost" id="rstNo">取消</button>' +
          '<button class="btn red" id="rstYes">确定清空</button>' +
        "</div></div></div>";
    ov.querySelector("#rstNo").addEventListener("click", function () { ov.innerHTML = ""; });
    ov.querySelector("#rstYes").addEventListener("click", function () {
      S.resetAll();
      SFX.lose();
      ov.innerHTML = "";
      App.toast("已重置为初始状态");
      App.refreshHeader();
      unlocked = false;
      render();
    });
  }

  window.Parent = { render: render, setApp: setApp };
})(this);
