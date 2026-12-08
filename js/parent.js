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

  function render() {
    if (!unlocked) { gate(); return; }
    var st = S.state;
    var d = S.getActive();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card">' +
        "<h2>🛡️ 家长面板</h2>" +
        '<div class="sub">这里可以调整孩子的进度与账号设置（默认 PIN：0000）</div>' +
      "</div>" +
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
        '<div class="section-title" style="margin-top:0">🎓 学习难度（小学年级）</div>' +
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
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">📊 学习统计</div>' +
        '<div class="stat-grid">' + statCell("累计答题", S.totalAnswers() + " 题") +
          statCell("已掌握汉字", S.charMasteryCount() + " 字") +
          statCell("读过的古诗", S.poemCount() + " 首") +
          statCell("读过的短文", S.readingCount() + " 篇") +
          statCell("拼音正确率", S.domainAccuracy("pinyin") + "%") +
          statCell("识字正确率", S.domainAccuracy("char") + "%") +
          statCell("数学正确率", S.domainAccuracy("math") + "%") +
          statCell("阅读正确率", S.domainAccuracy("reading") + "%") +
        "</div>" +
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
        '<label class="f">数学难度（20 以内 / 100 以内进阶）</label>' +
        '<select id="fMathLvl">' +
          '<option value="1"' + (st.mathLevel === 1 ? " selected" : "") + ">20 以内</option>" +
          '<option value="2"' + (st.mathLevel === 2 ? " selected" : "") + ">100 以内</option>" +
        "</select>" +
        renderEngineInfo() +
      "</div>" +
      '<div class="card" style="border-color:#6b5320">' +
        '<div class="section-title" style="margin-top:0">🧪 调试模式（给家长测试用）</div>' +
        '<div class="sub" style="text-align:left">开启「无敌模式」会一次性解锁：<b>全部 54 只恐龙图鉴</b>、<b>全部恐龙满级（究极进化体）</b>、<b>全部 182 件装备装扮</b>、全部古诗/识字/阅读、星星充足。仅用于测试体验，不影响正常游玩。</div>' +
        '<div class="settings-row" style="margin-top:8px"><div><div class="sl">无敌模式</div><div class="sd">' + (st.godMode ? "已开启（全图鉴/满级/全装扮）" : "未开启") + '</div></div>' +
          '<button class="btn ' + (st.godMode ? "ghost" : "green") + ' sm" id="btnGodMode">' + (st.godMode ? "关闭调试标记" : "开启无敌模式") + "</button></div>" +
        (st.godMode ? '<div class="sub" style="text-align:left;color:var(--gold)">已开启：图鉴 ' + (D.SPECIES_LIST || []).length + " 只全解锁 · 全部究极进化体 · 装备 " + (st.gear || []).length + " 件全解锁</div>" : "") +
      "</div>" +
      '<div class="card">' +
        '<div class="section-title" style="margin-top:0">数据</div>' +
        '<div class="btn-row">' +
          '<button class="btn blue sm" id="btnExport">📤 导出存档</button>' +
          '<button class="btn ghost sm" id="btnImport">📥 导入存档</button>' +
        "</div>" +
        '<div class="btn-row" style="margin-top:10px">' +
          '<button class="btn red sm" id="btnReset">🗑️ 清空重开</button>' +
          '<button class="btn ghost sm" id="btnPin">🔑 修改 PIN</button>' +
        "</div>" +
      "</div>" +
      "</div>";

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
    view.querySelector("#btnExport").addEventListener("click", exportSave);    view.querySelector("#btnImport").addEventListener("click", importSave);
    view.querySelector("#btnReset").addEventListener("click", resetSave);
    view.querySelector("#btnPin").addEventListener("click", changePin);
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
      '<br><span style="font-size:11px;opacity:.75">写实恐龙立绘由 AI 生成（Pollinations 免费生图通道），仅用于本应用的非商业展示。</span></div>';
  }

  /* ---------- PIN 门 ---------- */  function gate() {
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card" style="text-align:center">' +
        "<h2>🛡️ 家长入口</h2>" +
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
        '<textarea id="expText" readonly style="width:100%;height:120px;font-size:11px;margin-top:8px;background:#0c1226;color:#9aa7c7;border:1px solid var(--line);border-radius:12px;padding:8px">' +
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
        '<textarea id="impText" style="width:100%;height:150px;font-size:11px;margin-top:8px;background:#0c1226;color:#9aa7c7;border:1px solid var(--line);border-radius:12px;padding:8px"></textarea>' +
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
