/* ===== 恐龙打包工厂（v162：亲手打包 / 拆封 / 发货）=====
 * 原「打包成十」四选一刷题重做为 5 关工厂任务：
 *   1 笼 = 10 只，1 箱 = 10 笼 = 100 只；仓库里封笼/封箱/拆笼/拆箱，亲手把货放进发货篮，
 *   发货篮必须规范（loose ≤ 9、cages ≤ 9），按客户订单准确发货。
 * 纯状态机/关卡/徽章在 window.PlaceData（js/place-data.js），这里只做界面、存档与流程。
 * 奖励：完成 1 枚 + 零失误 + 最优操作（最多 3 枚/关，共 15）；首次通关仅发 XP，不发星。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d == null ? 0 : d); }
  function int(v, d) { return Math.round(num(v, d)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function deepClone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
  function sfx(name) { try { if (typeof window !== "undefined" && window.SFX && window.SFX[name]) window.SFX[name](); } catch (e) {} }
  function save() { try { if (S && S.save) S.save(); } catch (e) {} }
  function PD() { return (typeof window !== "undefined" && window.PlaceData) || (root && root.PlaceData) || null; }

  var STAMP_MS = 650;                 /* 发货盖章短动画 ≤0.8s，可点画面/跳过 */
  var BASE_RULE = "10 只 = 1 笼 · 10 笼 = 1 箱";
  var PF_MAX_BADGES = 15;
  var BADGE_LABELS = ["达标", "零失误", "最优操作"];
  var BADGE_ICONS = { "达标": "🏅", "零失误": "🛡️", "最优操作": "🧠" };
  var OPS = [
    { name: "break_cage", main: "拆 1 笼", effect: "得 10 只散只", why: "无笼可拆" },
    { name: "seal_cage", main: "封 1 笼", effect: "10只→1笼", why: "散只不足10" },
    { name: "break_box", main: "拆 1 箱", effect: "得 10 笼", why: "无箱可拆" },
    { name: "seal_box", main: "封 1 箱", effect: "10笼→1箱", why: "笼不足10" }
  ];
  var REASON_TEXT = {
    ship_limit: "发货篮最多放 9 笼、9 只散只；先在仓库封成笼或箱吧",
    insufficient: "这一步的货不够，再看看仓库数量",
    done: "这一关已经发货完成啦",
    unknown_action: "这一步现在做不了，换一步试试",
    bad_run: "工厂状态出了点小问题，重来本关就好",
    invalid: "这一步现在做不了，换一步试试"
  };
  function reasonText(res, name) {
    var r = res && res.reason ? String(res.reason) : "invalid";
    if (r === "ship_limit") {
      if (name === "move_loose") return "发货篮最多放 9 只散只；满 10 只散装要回仓库封成 1 笼哦";
      if (name === "move_cage") return "发货篮最多放 9 笼；满 10 笼要回仓库封成 1 箱哦";
      return REASON_TEXT.ship_limit;
    }
    if (r === "insufficient") {
      if (name === "seal_cage") return "散只不够 10 只，先凑够 10 只再封笼";
      if (name === "seal_box") return "笼子不够 10 笼，凑够 10 笼才能封箱";
      if (name === "break_cage") return "仓库里没有笼子可以拆";
      if (name === "break_box") return "仓库里没有箱子可以拆";
      if (name === "move_cage") return "仓库里没有笼子了";
      if (name === "move_box") return "仓库里没有箱子了";
      if (name === "move_loose") return "仓库里没有散只了";
      if (name === "return_cage") return "发货篮里没有笼子";
      if (name === "return_box") return "发货篮里没有箱子";
      if (name === "return_loose") return "发货篮里没有散只";
      return "这一步的货不够，再看看仓库数量";
    }
    return REASON_TEXT[r] || "这一步现在做不了，换一步试试";
  }

  /* ---------- 数据适配（PlaceData） ---------- */
  function levels() {
    var D = PD(); if (!D) return [];
    var out = [], seen = {};
    function push(L) { if (L && typeof L === "object" && L.id != null) { var id = String(L.id); if (!seen[id]) { seen[id] = 1; out.push(L); } } }
    if (Array.isArray(D.LEVEL_IDS)) D.LEVEL_IDS.forEach(function (id) { var L = (typeof D.getLevel === "function") ? D.getLevel(id) : null; push(L); });
    if (!out.length && Array.isArray(D.LEVELS)) D.LEVELS.forEach(push);
    return out;
  }
  function levelOf(id) {
    var D = PD(); if (!D) return null;
    if (typeof D.getLevel === "function") { try { var L = D.getLevel(id); if (L) return L; } catch (e) {} }
    var list = levels();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function ordersOf(L) { return ((L && L.orders) || []).map(function (x) { return Math.max(0, int(x, 0)); }); }
  function ruleBase() { return BASE_RULE; }
  function levelRuleTitle(L) { return String((L && (L.ruleTitle || L.ruleName)) || ""); }
  function levelRuleShort(L) {
    var t = levelRuleTitle(L);
    if (t) return t;
    var rt = String((L && L.ruleText) || "");
    var first = rt.split(/[。；;]/)[0];
    return first.length > 18 ? first.slice(0, 18) + "…" : first;
  }

  /* ---------- 存档 state.place v2（旧字段保留进 legacy） ---------- */
  function freshRec() {
    return { v: 2, missions: {}, stats: { badges: 0, moves: 0, wrong: 0, levels: 0 }, legacy: null, active: null };
  }
  function doneCount(r) {
    var n = 0, list = levels();
    list.forEach(function (L) { var p = r && r.missions && r.missions[L.id]; if (p && p.done) n++; });
    return n;
  }
  function totalBadges(r) {
    var n = 0, list = levels();
    list.forEach(function (L) { var p = r && r.missions && r.missions[L.id]; if (p && p.done) n += clamp(int(p.bestBadges, 0), 0, 3); });
    return n;
  }
  function rec() {
    var s = S.state || (S.state = {});
    var old = s.place;
    if (!old || typeof old !== "object") { s.place = freshRec(); return s.place; }
    var isNew = old.v === 2 && old.missions && typeof old.missions === "object" && old.stats && typeof old.stats === "object";
    if (!isNew) {
      var legacy = {};
      Object.keys(old).forEach(function (k) { if (["v", "missions", "stats", "legacy", "active"].indexOf(k) === -1) legacy[k] = old[k]; });
      if (old.legacy && typeof old.legacy === "object") legacy._old = old.legacy;
      var nw = freshRec(); nw.legacy = legacy;
      s.place = nw; return nw;
    }
    var r = old;
    if (!r.missions || typeof r.missions !== "object") r.missions = {};
    Object.keys(r.missions).forEach(function (id) {
      var p = r.missions[id];
      if (!p || typeof p !== "object") { delete r.missions[id]; return; }
      p.done = !!p.done; p.bestBadges = clamp(int(p.bestBadges, 0), 0, 3); p.clears = Math.max(0, int(p.clears, 0));
    });
    if (!r.stats || typeof r.stats !== "object") r.stats = { badges: 0, moves: 0, wrong: 0, levels: 0 };
    r.stats.moves = Math.max(0, int(r.stats.moves, 0));
    r.stats.wrong = Math.max(0, int(r.stats.wrong, 0));
    r.stats.badges = totalBadges(r);
    r.stats.levels = doneCount(r);
    if (r.active === undefined) r.active = null;
    if (r.legacy === undefined) r.legacy = null;
    return r;
  }
  function levelUnlocked(r, id) {
    var list = levels(), idx = -1;
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) { idx = i; break; }
    if (idx <= 0) return idx === 0;
    var prev = list[idx - 1], pp = r && r.missions && r.missions[prev.id];
    return !!(pp && pp.done);
  }
  function nextLevelId(id) {
    var list = levels();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i + 1] ? String(list[i + 1].id) : null;
    return null;
  }
  function activeValid(a, id) {
    return !!(a && typeof a === "object" && String(a.levelId) === String(id) && a.run && typeof a.run === "object" && !a.run.done);
  }
  function saveActive() {
    var r = rec();
    if (run && !run.done && phase === "level" && (int(run.moves, 0) > 0 || int(run.wrongAttempts, 0) > 0 || int(run.orderIndex, 0) > 0 || undoStack.length > 0)) {
      r.active = { levelId: level ? level.id : run.levelId, run: deepClone(run), undoStack: deepClone(undoStack) };
    } else if (!run || run.done || phase === "summary") {
      if (!r.active || (level && String(r.active.levelId) === String(level.id))) r.active = null;
    }
  }

  /* ---------- 运行态 ---------- */
  var run = null, level = null, undoStack = [], phase = "list", summary = null, lastSummary = null;
  var msg = "", msgKind = "", animating = false, stampInfo = null, stampTimer = null, stampToken = 0, stampLive = null, startingStamp = false;
  var uiToken = 0, uiRootEl = null;
  var restartArmed = false, restartArmTimer = null;

  function disarmRestart() {
    restartArmed = false;
    if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = null; }
  }
  function armRestart() {
    /* 二次确认：不自动超时取消；点「取消」、点其他操作或返回列表都会解除 */
    restartArmed = true;
    if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = null; }
    if (!animating) renderIfLive();
  }
  function cancelRestart() {
    disarmRestart();
    if (!animating) renderIfLive();
  }
  function onRestartClick() {
    if (animating) return;
    if (!restartArmed) { sfx("click"); armRestart(); return; }
    disarmRestart(); sfx("click"); restartLevel();
  }

  function stateView() {
    if (!run || !level) return null;
    var D = PD(); var st = (D && D.getState) ? D.getState(run) : null;
    if (!st) return null;
    var target = st.done ? 0 : st.currentTarget;
    return {
      levelId: level.id, orderIndex: st.orderIndex, totalOrders: st.totalOrders,
      target: target, orders: st.orders.slice(), completedOrders: st.completedOrders.slice(),
      warehouse: { boxes: int(st.warehouse.boxes, 0), cages: int(st.warehouse.cages, 0), loose: int(st.warehouse.loose, 0) },
      ship: { boxes: int(st.ship.boxes, 0), cages: int(st.ship.cages, 0), loose: int(st.ship.loose, 0) },
      shipValue: int(st.shipValue, 0), warehouseValue: int(st.warehouseValue, 0),
      moves: int(run.moves, 0), wrongAttempts: int(run.wrongAttempts, 0), done: !!st.done,
      canUndo: undoStack.length > 0, undoDepth: undoStack.length,
      animating: !!animating, page: phase, msg: msg, msgKind: msgKind,
      optimalMoves: int(level.optimalMoves, 0), parMoves: int(level.parMoves != null ? level.parMoves : level.optimalMoves, 0)
    };
  }
  function runView() { return stateView(); }

  function stopStampTimer() {
    if (stampTimer) { clearTimeout(stampTimer); stampTimer = null; }
  }
  function stopStamp() {
    stopStampTimer();
    animating = false; stampInfo = null; stampLive = null; stampToken++;
  }
  function renderIfLive(force) {
    if (!$("view")) return;
    if (force || isLive(uiToken)) render();
  }
  function isLive(token) {
    return token === uiToken && !!$("pfRoot") && uiRootEl === $("pfRoot");
  }
  /* 让 stub 里的 disabled 属性与 HTML 属性一致（真浏览器同效；测试可用 b.disabled 判断） */
  function syncDisabled(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll("button"), function (b) {
      b.disabled = !!(b.hasAttribute && b.hasAttribute("disabled"));
    });
  }

  /* ---------- 动作 / 撤回 / 发货 ---------- */
  function act(name) {
    if (!run || phase !== "level" || animating) return { ok: false, reason: "busy" };
    disarmRestart();
    var D = PD(); if (!D) return { ok: false, reason: "bad_run" };
    var before = deepClone(run);
    var res = null;
    try { res = D.applyAction(run, name); } catch (e) { res = { ok: false, reason: "invalid" }; }
    if (!res || !res.ok) {
      msg = reasonText(res, name); msgKind = "warn";
      try { if (App && App.toast) App.toast(msg); } catch (e2) {}
      renderIfLive();
      return { ok: false, reason: (res && res.reason) || "invalid" };
    }
    undoStack.push(before);
    if (undoStack.length > 80) undoStack.shift();
    msg = ""; msgKind = "";
    saveActive(); save();
    sfx("click");
    renderIfLive();
    return { ok: true, reason: "" };
  }
  function move(type) {
    var n = String(type || "");
    if (n === "box" || n === "boxes") n = "move_box";
    else if (n === "cage" || n === "cages") n = "move_cage";
    else if (n === "loose" || n === "dino" || n === "dinos") n = "move_loose";
    else if (n === "back" || n === "return") n = "return_loose";
    else if (n === "move_box" || n === "move_cage" || n === "move_loose" || n === "return_box" || n === "return_cage" || n === "return_loose" || n === "seal_cage" || n === "seal_box" || n === "break_cage" || n === "break_box") { /* keep */ }
    else return { ok: false, reason: "unknown_action" };
    return act(n);
  }
  function undoAction() {
    if (!run || phase !== "level" || animating || !undoStack.length) return false;
    disarmRestart();
    /* v162b P1：撤回只回退数量/步数/撤销栈；错发次数是累计事实，绝不回退 */
    var keepWrong = Math.max(0, int(run.wrongAttempts, 0));
    var prev = undoStack.pop();
    if (prev && typeof prev === "object") {
      run = prev;
      run.wrongAttempts = keepWrong;
    }
    msg = ""; msgKind = "";
    saveActive(); save();
    sfx("click");
    renderIfLive();
    return true;
  }
  function restartLevel() {
    if (!level || !PD()) return false;
    disarmRestart();
    stopStamp();
    var r = rec();
    if (r.active && String(r.active.levelId) === String(level.id)) r.active = null;
    run = PD().createRun(level.id);
    if (!run) return false;
    undoStack = []; phase = "level"; summary = null; lastSummary = null; msg = ""; msgKind = "";
    save(); renderIfLive(true);
    return true;
  }
  function shouldBlockShip(st) {
    return !st || st.done;
  }
  function verify() {
    if (!run || phase !== "level" || animating) return { ok: false, reason: "busy", diff: 0 };
    disarmRestart();
    var D = PD(); if (!D) return { ok: false, reason: "bad_run", diff: 0 };
    var st = D.getState(run);
    if (!st || st.done) return { ok: false, reason: "done", diff: 0 };
    if (int(st.shipValue, 0) <= 0) {
      msg = "发货篮还是空的，先把货物装进去吧～"; msgKind = "info";
      renderIfLive();
      return { ok: false, reason: "empty", diff: int(st.currentTarget, 0), target: int(st.currentTarget, 0), shipValue: 0 };
    }
    var res = null;
    try { res = D.verifyShip(run); } catch (e) { res = { ok: false, reason: "invalid", diff: 0 }; }
    if (!res || !res.ok) {
      var diff = res && typeof res.diff === "number" ? res.diff : (int(st.currentTarget, 0) - int(st.shipValue, 0));
      run.wrongAttempts = Math.max(0, int(run.wrongAttempts, 0)) + 1;
      var r0 = rec();
      r0.stats.wrong = Math.max(0, int(r0.stats.wrong, 0)) + 1;
      msg = diff > 0 ? ("还差 " + diff + " 只，再调整一下发货篮吧～") : ("多了 " + Math.abs(diff) + " 只，拿走一些吧～");
      msgKind = "warn";
      try { if (App && App.toast) App.toast(msg); } catch (e2) {}
      saveActive(); save();
      sfx("wrong");
      renderIfLive();
      return { ok: false, reason: "mismatch", diff: diff, target: int(st.currentTarget, 0), shipValue: int(st.shipValue, 0) };
    }
    /* 发货成功：仓库保持剩余，发货篮清空，后端已切到下一单/完成 */
    undoStack = [];
    var done = !!res.done;
    var out = {
      ok: true, diff: 0, done: done, completedOrder: int(res.completedOrder != null ? res.completedOrder : st.currentTarget, 0),
      orderIndex: int(res.orderIndex, st.orderIndex + 1), nextTarget: int(res.nextTarget, 0), animating: true
    };
    msg = ""; msgKind = "";
    if (done) finalizeLevel();
    else { saveActive(); save(); }
    startStamp({ done: done, completedOrder: out.completedOrder, nextTarget: out.nextTarget });
    return out;
  }
  function normalizeBadges(res, L, meta) {
    var raw = (res && Array.isArray(res.badges)) ? res.badges : [];
    var labels = BADGE_LABELS;
    var earned = [false, false, false];
    var extraLabels = [];
    if (raw.length) {
      raw.forEach(function (x) {
        var label = "", on = true;
        if (typeof x === "string") { label = x; on = true; }
        else if (x && typeof x === "object") { label = String(x.label || x.name || x.title || ""); on = x.earned !== false && x.ok !== false && x.on !== false; }
        if (!label || !on) return;
        var idx = labels.indexOf(label);
        if (idx >= 0) earned[idx] = true;
        else if (extraLabels.indexOf(label) === -1) extraLabels.push(label);
      });
    }
    if (!raw.length || !earned.some(Boolean)) {
      /* 兜底：完成=达标；零失误；步数≤parMoves=最优操作 */
      earned[0] = true;
      if (meta.wrongAttempts === 0) earned[1] = true;
      var par = (L && L.parMoves != null) ? L.parMoves : (L && L.optimalMoves != null ? L.optimalMoves : null);
      if (par != null && meta.moves <= par) earned[2] = true;
    }
    if (raw.length && !earned[0] && raw.length) {
      /* 后端若只返回「零失误」「最优操作」之类的列表，也补齐达标（完成本关=1） */
      earned[0] = true;
    }
    var count = earned.filter(Boolean).length;
    if (extraLabels.length) count = Math.min(3, count + extraLabels.length);
    var xp = (res && res.xp != null) ? Math.max(0, int(res.xp, 0)) : Math.max(0, int(L && L.xp != null ? L.xp : 3, 3));
    var items = labels.map(function (lab, i) { return { label: lab, icon: BADGE_ICONS[lab], earned: !!earned[i] }; });
    extraLabels.forEach(function (lab) { items.push({ label: lab, icon: "🏅", earned: true }); });
    return { count: clamp(count, 1, 3), xp: xp, items: items.filter(function (it, i) { return i < 3 || it.earned; }).slice(0, 3) };
  }
  function finalizeLevel() {
    var D = PD(); var r = rec();
    var L = level;
    var prev = r.missions[L.id] || { done: false, bestBadges: 0, clears: 0 };
    var first = !prev.done;
    var meta = { wrongAttempts: Math.max(0, int(run.wrongAttempts, 0)), moves: Math.max(0, int(run.moves, 0)) };
    var res = null;
    try { if (D && typeof D.computeBadges === "function") res = D.computeBadges(L, run, meta); } catch (e) { res = null; }
    var b = normalizeBadges(res, L, meta);
    var xpAwarded = 0;
    if (first) {
      xpAwarded = Math.max(0, int(b.xp, 0));
      if (xpAwarded > 0 && S && S.addXP) { try { S.addXP(xpAwarded); } catch (e) {} }
    }
    r.missions[L.id] = {
      done: true,
      bestBadges: Math.max(clamp(int(prev.bestBadges, 0), 0, 3), b.count),
      clears: Math.max(0, int(prev.clears, 0)) + 1
    };
    r.stats.moves = Math.max(0, int(r.stats.moves, 0)) + meta.moves;
    r.stats.badges = totalBadges(r);
    r.stats.levels = doneCount(r);
    r.active = null;
    save();
    lastSummary = {
      levelId: L.id, levelName: L.name || L.id, icon: L.icon || "📦",
      count: b.count, badges: b.items.slice(), xp: b.xp, xpAwarded: xpAwarded,
      firstClear: first, moves: meta.moves, wrongAttempts: meta.wrongAttempts,
      optimalMoves: int(L.optimalMoves, 0), parMoves: int(L.parMoves != null ? L.parMoves : L.optimalMoves, 0),
      orders: ordersOf(L)
    };
    summary = lastSummary;
    return lastSummary;
  }
  function stampSub(info) {
    if (!info) return "";
    if (info.done) return "订单全部发完啦！点一下看结算";
    return "这一单发完啦！下一单：还要 " + info.nextTarget + " 只";
  }
  function startStamp(info) {
    stopStampTimer();
    animating = true; stampInfo = info || { done: false };
    animTokenIncrement();
    var token = stampToken;
    startingStamp = true;
    try { renderIfLive(true); } finally { startingStamp = false; }
    var liveTok = uiToken, root = $("pfRoot");
    stampLive = { token: token, uiTok: liveTok, root: root };
    stampTimer = setTimeout(function () { finishStamp(token); }, STAMP_MS);
  }
  function animTokenIncrement() { stampToken++; }
  function finishStamp(token) {
    if (!animating) return;
    if (token != null && token !== stampToken) return;
    stopStampTimer();
    var info = stampInfo;
    animating = false; stampInfo = null;
    var live = stampLive && stampLive.token === token && $("pfRoot") && $("pfRoot") === stampLive.root && uiToken === stampLive.uiTok;
    stampLive = null; stampToken++;
    if (info && info.done) {
      phase = "summary"; summary = lastSummary;
      if (live) render();
    } else {
      if (live) render();
    }
  }
  function skipAnim() {
    if (!animating) return;
    finishStamp(stampToken);
  }

  /* ---------- 开始 / 返回 ---------- */
  function startLevel(id) {
    id = String(id);
    disarmRestart();
    var D = PD(); if (!D) return false;
    var L = levelOf(id); if (!L) return false;
    var r = rec();
    if (!levelUnlocked(r, L.id)) return false;
    stopStamp();
    var actv = r.active;
    if (activeValid(actv, L.id)) {
      run = deepClone(actv.run);
      undoStack = Array.isArray(actv.undoStack) ? deepClone(actv.undoStack) : [];
      level = L; phase = "level"; summary = null; lastSummary = null; msg = ""; msgKind = "";
      renderIfLive(true);
      return true;
    }
    var created = null;
    try { created = D.createRun(L.id); } catch (e) { created = null; }
    if (!created) return false;
    run = created; level = L; undoStack = []; phase = "level"; summary = null; lastSummary = null; msg = ""; msgKind = "";
    r.active = null;
    save(); renderIfLive(true);
    return true;
  }
  function backToList() {
    disarmRestart();
    stopStamp();
    var view = $("view");
    // 在关卡页/结算页回列表：保留 active（关卡中已每次动作保存）
    if (run && !run.done) saveActive();
    run = null; level = null; undoStack = []; phase = "list"; summary = null; msg = ""; msgKind = "";
    uiToken++;
    if (view) render();
  }
  function replayLevel() {
    if (!level) return false;
    return restartLevel();
  }
  function goNextLevel() {
    if (!summary) return false;
    var nid = nextLevelId(summary.levelId);
    if (!nid) return false;
    return startLevel(nid);
  }

  /* ---------- 界面 ---------- */
  function badgesSlotsHTML(items) {
    var map = {};
    (items || []).forEach(function (it) { if (it && it.label) map[it.label] = !!it.earned; });
    return BADGE_LABELS.map(function (lab) {
      var on = !!map[lab];
      return '<span class="pf-badge' + (on ? " on" : "") + '">' + (on ? (BADGE_ICONS[lab] || "🏅") : "○") + " " + esc(lab) + "</span>";
    }).join("");
  }
  function badgeMedals(best) {
    var s = "";
    for (var i = 0; i < 3; i++) s += '<span class="pf-medal' + (i < best ? " on" : "") + '" aria-hidden="true">' + (i < best ? "🏅" : "○") + "</span>";
    return s;
  }
  function render() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    var view = $("view"); if (!view) return;
    if (animating && !startingStamp) {
      stopStampTimer(); animating = false; stampInfo = null; stampLive = null; stampToken++;
      if (phase === "level" && run && run.done) { phase = "summary"; summary = lastSummary; }
    }
    uiToken++; uiRootEl = null;
    var D = PD();
    if (!D || !levels().length) {
      view.innerHTML = '<div class="view pf-view" id="pfRoot"><div class="card"><h2>' + ic("box", "📦") + ' 恐龙打包工厂</h2>' +
        '<div class="sub">工厂数据还没准备好，请稍后再进来看看～</div></div></div>';
      uiRootEl = $("pfRoot");
      return;
    }
    if (phase === "summary" && summary) paintSummary(view);
    else if (phase === "level" && run && level) paintLevel(view);
    else { phase = "list"; paintList(view); }
    uiRootEl = $("pfRoot");
  }
  function paintList(view) {
    var r = rec();
    var list = levels();
    var total = totalBadges(r), done = doneCount(r);
    var cards = list.map(function (L) {
      var p = r.missions[L.id] || {};
      var unlocked = levelUnlocked(r, L.id);
      var actv = activeValid(r.active, L.id);
      var best = clamp(int(p.bestBadges, 0), 0, 3);
      var status = p.done ? "✅ 已通过" : (actv ? "▶ 继续 · 第 " + (clamp(int(r.active.run.orderIndex, 0), 0, Math.max(0, ordersOf(L).length - 1)) + 1) + " 单" : (unlocked ? "可挑战" : "🔒 先过上一关"));
      var cls = "pf-mission-card" + (p.done ? " done" : "") + (unlocked ? "" : " locked") + (actv ? " active" : "");
      return '<button type="button" class="' + cls + '" data-level="' + esc(L.id) + '"' + (unlocked ? "" : " disabled") + ' aria-label="' + esc((unlocked ? "进入 " : "未解锁 ") + (L.name || L.id)) + '">' +
        '<span class="pf-mc-ico">' + (L.icon || "📦") + "</span>" +
        '<span class="pf-mc-body">' +
          '<span class="pf-mc-title"><b>' + esc(L.name || L.id) + '</b><span class="pf-mc-status">' + status + "</span></span>" +
          '<span class="pf-mc-sub">' + esc(L.subtitle || "") + "</span>" +
          '<span class="pf-mc-meta"><span class="pf-mc-rule">' + esc(levelRuleShort(L) || "位值打包") + '</span><span class="pf-mc-medals" aria-label="最佳徽章 ' + best + ' / 3">' + badgeMedals(best) + " " + best + "/3</span></span>" +
        "</span>" +
        '<span class="pf-mc-arrow">›</span>' +
      "</button>";
    }).join("");
    view.innerHTML =
      '<div class="view pf-view" id="pfRoot">' +
        '<div class="pf-head-card">' +
          '<div class="pf-head-top"><h2>' + ic("box", "📦") + ' 恐龙打包工厂</h2><div class="pf-head-badges">🏅 <b>' + total + "</b> / " + PF_MAX_BADGES + "</div></div>" +
          '<div class="pf-head-sub">亲手把 10 只装成一笼、10 笼装成一箱，按客户订单拆封发货！</div>' +
          '<div class="pf-head-progress">已通过 <b>' + done + " / " + list.length + "</b> 关 · 每关 3 枚操作徽章（达标 / 零失误 / 最优操作）</div>" +
        "</div>" +
        '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="pack" id="pfExplainBtn">' + ic("bulb", "🧠") + ' 看原理：满十进一</button></div>' +
        '<div class="pf-mission-list" id="pfMissionList">' + cards + "</div>" +
        '<div class="pf-foot-note">发货篮最多放 9 只散只、9 笼；发错了不扣，可以继续调整或撤回上一步。首次通关给 XP，不发星。</div>' +
      "</div>";
    var root = $("pfRoot"); uiRootEl = root;
    Array.prototype.forEach.call(view.querySelectorAll(".pf-mission-card"), function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
        sfx("click");
        startLevel(b.getAttribute("data-level"));
      });
    });
    var pfEx = view.querySelector("#pfExplainBtn");
    if (pfEx) pfEx.addEventListener("click", function () {
      sfx("click");
      var ED = window.ExplainData;
      if (ED && ED.PACK_ANIM && window.ExplainAnim) window.ExplainAnim.open(ED.PACK_ANIM);
    });
    syncDisabled(view);
  }
  function looseTokensHTML(wh, interactive) {
    var n = Math.max(0, int(wh.loose, 0));
    if (n <= 0) return '<span class="pf-empty">散只都装进笼/箱里啦</span>';
    /* v162b：可见 token 仍最多 17 个 + 超出用 +N 按钮；按 10 只一托分组 */
    var shown = Math.min(n, 17);
    var chunks = [];
    var first = Math.min(10, shown);
    chunks.push(first);
    if (shown > first) chunks.push(shown - first);
    var out = "", idx = 0;
    for (var ci = 0; ci < chunks.length; ci++) {
      var cnt = chunks[ci];
      var full = (ci === 0 && n >= 10);
      var tag = full
        ? "10 只一托 · 满 10 只啦，可以封 1 笼"
        : ("10 只一托" + (chunks.length > 1 ? " · 第 " + (ci + 1) + " 托" : ""));
      var toks = "";
      for (var k = 0; k < cnt; k++, idx++) {
        toks += interactive
          ? '<button type="button" class="pf-tok" data-move="move_loose" aria-label="🦕 散只 · 点一下放进发货篮（第 ' + (idx + 1) + ' 只）" title="点一下把 1 只散只放进发货篮">🦕</button>'
          : '<span class="pf-tok">🦕</span>';
      }
      if (ci === chunks.length - 1 && n > shown) {
        var more = n - shown;
        toks += interactive
          ? '<button type="button" class="pf-tok-extra" data-move="move_loose" aria-label="还有 ' + more + ' 只散只 · 点一下拿 1 只放进发货篮" title="还有 ' + more + ' 只 · 点一下拿 1 只放进发货篮">🦕 +' + more + "</button>"
          : '<span class="pf-tok-extra">🦕 +' + more + "</span>";
      }
      out += '<div class="pf-tray' + (full ? " is-full" : "") + '" data-tray="' + (ci + 1) + '"' + (full ? ' data-full="1"' : "") + '>' +
        '<span class="pf-tray-tag">' + esc(tag) + '</span>' +
        '<div class="pf-tray-toks">' + toks + "</div></div>";
    }
    return out;
  }
  function opsHTML(wh) {
    return OPS.map(function (op) {
      var why = "";
      if (op.name === "break_cage") why = wh.cages >= 1 ? "" : op.why;
      else if (op.name === "seal_cage") why = wh.loose >= 10 ? "" : op.why;
      else if (op.name === "break_box") why = wh.boxes >= 1 ? "" : op.why;
      else if (op.name === "seal_box") why = wh.cages >= 10 ? "" : op.why;
      var disabled = !!why || animating;
      return '<button type="button" class="pf-op-btn" data-act="' + op.name + '"' + (disabled ? " disabled" : "") +
        ' title="' + esc(why || (op.main + "：" + op.effect)) + '">' +
        '<span class="pf-op-main">' + esc(op.main) + '</span><span class="pf-op-sub">' + esc(why || op.effect) + "</span></button>";
    }).join("");
  }
  function breakdownText(sh) {
    var parts = [];
    if (sh.boxes > 0) parts.push(sh.boxes + " 箱");
    if (sh.cages > 0) parts.push(sh.cages + " 笼");
    if (sh.loose > 0 || !parts.length) parts.push(sh.loose + " 只");
    return parts.join(" ");
  }
  function shipItemsHTML(sh) {
    var any = sh.boxes > 0 || sh.cages > 0 || sh.loose > 0;
    if (!any) return "";
    var out = "";
    if (sh.boxes > 0) out += '<button type="button" class="pf-ship-item" data-return="return_box" aria-label="📦 ' + sh.boxes + ' 箱 · 点一下退回仓库" title="点一下退回 1 箱到仓库">📦 ' + sh.boxes + " 箱</button>";
    if (sh.cages > 0) out += '<button type="button" class="pf-ship-item" data-return="return_cage" aria-label="🧺 ' + sh.cages + ' 笼 · 点一下退回仓库" title="点一下退回 1 笼到仓库">🧺 ' + sh.cages + " 笼</button>";
    for (var i = 0; i < Math.min(sh.loose, 9); i++) {
      out += '<button type="button" class="pf-ship-tok" data-return="return_loose" aria-label="🦕 散只 · 点一下退回仓库" title="点一下退回 1 只散只到仓库">🦕</button>';
    }
    return out;
  }
  function stampHTML() {
    if (!animating || !stampInfo) return "";
    var info = stampInfo;
    return '<div class="pf-stamp-layer" id="pfStampLayer" data-skip="1">' +
      '<div class="pf-stamp-card">' +
        '<div class="pf-stamp-ico">' + (info.done ? "🎉" : "📦") + "</div>" +
        '<div class="pf-stamp-title">' + (info.done ? "全部订单发完啦！" : "这一单发货成功！") + "</div>" +
        '<div class="pf-stamp-sub">' + esc(stampSub(info)) + "</div>" +
        '<button type="button" class="pf-mini-btn" id="pfSkipAnim">跳过 ' + ic("play", "▶") + '</button>' +
      "</div>" +
    "</div>";
  }
  function paintLevel(view) {
    var D = PD();
    var st = D.getState(run);
    if (!st) { backToList(); return; }
    var wh = st.warehouse, sh = st.ship;
    var orders = st.orders || [], total = orders.length;
    var orderNo = Math.min(Math.max(1, total), st.orderIndex + 1);
    var target = st.done ? 0 : st.currentTarget;
    var sv = st.shipValue, wv = st.warehouseValue;
    var match = sv === target && target > 0;
    var ruleTitle = levelRuleTitle(level) || "位值打包";
    var looseHtml = looseTokensHTML(wh, true);
    var shipItems = shipItemsHTML(sh);
    var eqCls = "pf-eq" + (match ? " is-match" : (sv > target ? " is-over" : ""));
    view.innerHTML =
      '<div class="view pf-view pf-play" id="pfRoot">' +
        '<div class="pf-topline">' +
          '<button type="button" class="pf-back-btn" id="pfBackList"' + (animating ? " disabled" : "") + ">" + ic("arrowLeft", "←") + " 任务列表</button>" +
          '<div class="pf-title-mini"><b>' + (level.icon || "📦") + " " + esc(level.name || level.id) + '</b><span id="pfOrderChip">订单 ' + orderNo + " / " + total + "</span></div>" +
          '<button type="button" class="pf-back-btn pf-restart-btn' + (restartArmed ? " is-armed" : "") + '" id="pfRestart" aria-label="' + (restartArmed ? "再点一次确认重来本关" : "重来本关") + '" title="' + (restartArmed ? "再点一次清空本关进度，徽章记录保留" : "重来本关") + '"' + (animating ? " disabled" : "") + ">" + (restartArmed ? "确认重来？再点一次" : (ic("restart", "↺") + " 重来本关")) + "</button>" +
        "</div>" +
        (restartArmed ? '<div class="pf-confirm-tip" id="pfRestartTip"><span>再点一次「确认重来」会清空本关进度（徽章记录保留）</span><button type="button" class="pf-mini-btn" id="pfRestartCancel">取消</button></div>' : "") +
        '<div class="pf-goal-card" id="pfGoal">' +
          '<div class="pf-order-big">🧾 客户订单：<b>' + target + "</b> 只</div>" +
          '<div class="pf-order-sub">订单 ' + orderNo + " / " + total + " · 目标 " + target + " 只</div>" +
        "</div>" +
        '<div class="pf-rulebar" id="pfRules" title="' + esc((level.ruleText || "") + " · " + BASE_RULE) + '">' +
          '<b>10 只 = 1 笼 · 10 笼 = 1 箱</b><span class="pf-rule-new">' + esc(ruleTitle) + "</span>" +
        "</div>" +
        '<div class="xa-explain-row pf-explain-row"><button type="button" class="xa-trigger" data-explain="pack" id="pfExplainBtn">' + ic("bulb", "🧠") + ' 看原理：满十进一</button></div>' +
        '<div class="pf-card pf-warehouse" id="pfWarehouse">' +
          '<div class="pf-card-head"><b>🏭 仓库</b><span class="pf-stock-total">共 <b>' + wv + "</b> 只</span></div>" +
          '<div class="pf-stock-row">' +
            '<button type="button" class="pf-stock pf-stock-box" data-move="move_box"' + (wh.boxes < 1 || animating ? " disabled" : "") + ' title="点一下把 1 箱放进发货篮">📦 箱 <b>×' + wh.boxes + "</b></button>" +
            '<button type="button" class="pf-stock pf-stock-cage" data-move="move_cage"' + (wh.cages < 1 || animating ? " disabled" : "") + ' title="点一下把 1 笼放进发货篮">🧺 笼 <b>×' + wh.cages + "</b></button>" +
            '<button type="button" class="pf-stock pf-stock-loose" id="pfLooseBtn" data-move="move_loose"' + (wh.loose < 1 || animating ? " disabled" : "") + ' aria-label="🦕 散只 ×' + wh.loose + ' · 点一下装 1 只" title="点一下把 1 只散只放进发货篮">🦕 散只 <b>×' + wh.loose + '</b><span class="pf-stock-hint"> · 点一下装 1 只</span></button>' +
          "</div>" +
          '<div class="pf-loose-row" id="pfLoose">' + looseHtml + "</div>" +
        "</div>" +
        '<div class="pf-ops" id="pfOps">' + opsHTML(wh) + "</div>" +
        (msg ? '<div class="pf-msg ' + (msgKind === "warn" ? "warn" : "info") + '" id="pfMsg" role="status">' + esc(msg) + "</div>" : "") +
        '<div class="pf-card pf-ship" id="pfShip">' +
          '<div class="pf-card-head"><b>🚚 发货篮</b><span class="pf-ship-count">已装 <b>' + sv + "</b> / 目标 <b>" + target + "</b> 只</span></div>" +
          '<div class="pf-ship-tip" id="pfShipTip">点篮里的箱/笼/散只，可以退回仓库</div>' +
          '<div class="pf-ship-items' + (shipItems ? "" : " is-empty") + '" id="pfShipItems">' + shipItems + "</div>" +
          '<div class="' + eqCls + '" id="pfEq">已装：' + esc(breakdownText(sh)) + " = <b>" + sv + "</b> 只 / 目标 <b>" + target + "</b> 只</div>" +
          '<div class="pf-ship-foot">' +
            '<button type="button" class="pf-mini-btn" id="pfUndo"' + (!undoStack.length || animating ? " disabled" : "") + ' title="撤回上一步（数量和步数回到上一步，错发记录保留）">↩ 撤回上一步</button>' +
            '<button type="button" class="pf-main-btn green" id="pfShipBtn"' + (sv <= 0 || animating ? " disabled" : "") + ">🚚 发货</button>" +
          "</div>" +
        "</div>" +
        stampHTML() +
      "</div>";
    var root = $("pfRoot"); uiRootEl = root;
    bindLevel(view);
    syncDisabled(view);
  }
  function bindLevel(view) {
    var pfEx = view.querySelector("#pfExplainBtn");
    if (pfEx) pfEx.addEventListener("click", function () {
      sfx("click");
      var ED = window.ExplainData;
      if (ED && ED.PACK_ANIM && window.ExplainAnim) window.ExplainAnim.open(ED.PACK_ANIM);
    });
    var back = view.querySelector("#pfBackList");
    if (back) back.addEventListener("click", function () { if (animating) return; sfx("click"); backToList(); });
    var rst = view.querySelector("#pfRestart");
    if (rst) rst.addEventListener("click", function () { if (animating) return; onRestartClick(); });
    var rcancel = view.querySelector("#pfRestartCancel");
    if (rcancel) rcancel.addEventListener("click", function (e) { if (e && e.stopPropagation) e.stopPropagation(); if (animating) return; sfx("click"); cancelRestart(); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-move]"), function (b) {
      b.addEventListener("click", function () { if (b.disabled || animating) return; act(b.getAttribute("data-move")); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-return]"), function (b) {
      b.addEventListener("click", function () { if (b.disabled || animating) return; act(b.getAttribute("data-return")); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-act]"), function (b) {
      b.addEventListener("click", function () { if (b.disabled || animating) return; act(b.getAttribute("data-act")); });
    });
    var undoBtn = view.querySelector("#pfUndo");
    if (undoBtn) undoBtn.addEventListener("click", function () { if (undoBtn.disabled || animating) return; undoAction(); });
    var shipBtn = view.querySelector("#pfShipBtn");
    if (shipBtn) shipBtn.addEventListener("click", function () { if (shipBtn.disabled || animating) return; verify(); });
    var skip = view.querySelector("#pfSkipAnim");
    if (skip) skip.addEventListener("click", function (e) { if (e && e.stopPropagation) e.stopPropagation(); sfx("click"); skipAnim(); });
    var layer = view.querySelector("#pfStampLayer");
    if (layer) layer.addEventListener("click", function () { sfx("click"); skipAnim(); });
  }
  function paintSummary(view) {
    var s = summary; if (!s) { phase = "list"; paintList(view); return; }
    var nid = nextLevelId(s.levelId);
    var r = rec();
    var nextL = nid ? levelOf(nid) : null;
    var nextOk = !!(nextL && levelUnlocked(r, nextL.id));
    var xpLine = s.firstClear ? (s.xpAwarded > 0 ? "首次通关 +" + s.xpAwarded + " XP（已记入伙伴成长）" : "首次通关（XP 已记入伙伴成长）") : "再次通关 · 不重复发 XP；可以挑战更少步数刷新徽章";
    view.innerHTML =
      '<div class="view pf-view" id="pfRoot">' +
        '<div class="pf-topline">' +
          '<button type="button" class="pf-back-btn" id="pfSummaryTopBack">' + ic("arrowLeft", "←") + ' 任务列表</button>' +
          '<div class="pf-title-mini"><b>' + (s.icon || "📦") + " " + esc(s.levelName) + '</b><span>全部订单发完</span></div>' +
          '<span class="pf-icon-space"></span>' +
        "</div>" +
        '<div class="pf-card pf-summary" id="pfSummary">' +
          '<div class="pf-summary-title">🎉 订单全部发完啦！</div>' +
          '<div class="pf-summary-sub">' + (s.icon || "📦") + " " + esc(s.levelName) + " · 订单 " + esc((s.orders || []).join(" / ")) + " 只都准确发出</div>" +
          '<div class="pf-badge-row" id="pfBadges">' + badgesSlotsHTML(s.badges) + "</div>" +
          '<div class="pf-summary-line">用了 <b>' + s.moves + "</b> 步（最优 " + s.optimalMoves + " 步）· 错发 <b>" + s.wrongAttempts + "</b> 次</div>" +
          '<div class="pf-summary-xp">' + esc(xpLine) + "</div>" +
          (window.Express && typeof window.Express.linkHTML === "function" ? window.Express.linkHTML("place") : "") +
          '<div class="pf-summary-btns">' +
            (nextOk ? '<button type="button" class="pf-main-btn green" id="pfNextLevel">下一关 ▶</button>' : "") +
            '<button type="button" class="pf-main-btn" id="pfReplay">🔁 重玩本关</button>' +
            '<button type="button" class="pf-main-btn ghost" id="pfSummaryBack">' + ic("arrowLeft", "←") + ' 任务列表</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    var root = $("pfRoot"); uiRootEl = root;
    var nextBtn = view.querySelector("#pfNextLevel");
    if (nextBtn) nextBtn.addEventListener("click", function () { sfx("click"); goNextLevel(); });
    var rep = view.querySelector("#pfReplay");
    if (rep) rep.addEventListener("click", function () { sfx("click"); restartLevel(); });
    ["#pfSummaryBack", "#pfSummaryTopBack"].forEach(function (sel) {
      var b = view.querySelector(sel);
      if (b) b.addEventListener("click", function () { sfx("click"); backToList(); });
    });
    syncDisabled(view);
  }

  /* ---------- 调试钩子 ---------- */
  function missionsInfo() {
    var r = rec();
    return levels().map(function (L) {
      var p = r.missions[L.id] || {};
      return {
        id: L.id, name: L.name, icon: L.icon, subtitle: L.subtitle, ruleTitle: L.ruleTitle, ruleText: L.ruleText,
        orders: ordersOf(L), stock: L.stock || null, optimalMoves: int(L.optimalMoves, 0), parMoves: int(L.parMoves != null ? L.parMoves : L.optimalMoves, 0),
        done: !!p.done, bestBadges: clamp(int(p.bestBadges, 0), 0, 3), clears: Math.max(0, int(p.clears, 0)),
        unlocked: levelUnlocked(r, L.id), active: activeValid(r.active, L.id)
      };
    });
  }
  function pageState() {
    return {
      page: phase, levelId: level ? level.id : null,
      run: stateView(),
      summary: summary ? {
        levelId: summary.levelId, count: summary.count, xp: summary.xp, xpAwarded: summary.xpAwarded, firstClear: summary.firstClear,
        moves: summary.moves, wrongAttempts: summary.wrongAttempts, badges: summary.badges.map(function (x) { return { label: x.label, earned: x.earned }; })
      } : null,
      lastSummary: lastSummary ? {
        levelId: lastSummary.levelId, count: lastSummary.count, xp: lastSummary.xp, xpAwarded: lastSummary.xpAwarded,
        firstClear: lastSummary.firstClear, moves: lastSummary.moves, wrongAttempts: lastSummary.wrongAttempts,
        badges: lastSummary.badges.map(function (x) { return { label: x.label, earned: x.earned }; })
      } : null,
      record: rec(),
      animating: !!animating,
      restartArmed: !!restartArmed
    };
  }
  function badgesHook() {
    if (lastSummary) {
      return { count: lastSummary.count, xp: lastSummary.xp, xpAwarded: lastSummary.xpAwarded,
        items: lastSummary.badges.map(function (x) { return { label: x.label, earned: x.earned }; }) };
    }
    var r = rec();
    return { count: totalBadges(r), xp: 0, items: [], missions: missionsInfo() };
  }

  var API = {
    render: render,
    setApp: setApp,
    _missions: missionsInfo,
    _rec: rec,
    _start: function (id) { var ok = startLevel(id); return ok ? stateView() : false; },
    _run: runView,
    _state: pageState,
    _act: function (name) { var res = act(name); return res && res.ok ? stateView() : false; },
    _move: function (type) { var res = move(type); return res && res.ok ? stateView() : false; },
    _undo: function () { var ok = undoAction(); return ok ? stateView() : false; },
    _verify: verify,
    _skipAnim: function () { skipAnim(); return pageState(); },
    _badges: badgesHook,
    _isAnimating: function () { return !!animating; },
    _wrongAttempts: function () {
      return {
        run: run ? Math.max(0, int(run.wrongAttempts, 0)) : 0,
        stats: Math.max(0, int(rec().stats.wrong, 0)),
        moves: run ? Math.max(0, int(run.moves, 0)) : 0,
        undoDepth: undoStack.length
      };
    },
    _stampMs: STAMP_MS,
    _back: function () { backToList(); return pageState(); },
    _replay: function () { var ok = replayLevel(); return ok ? stateView() : false; },
    _next: function () { var ok = goNextLevel(); return ok ? stateView() : false; },
    _restart: function () { var ok = restartLevel(); return ok ? stateView() : false; },
    _debug: function () {
      return {
        dataReady: !!PD(),
        undo: "deep-clone run snapshot stack before each successful action; undo restores previous run quantities and moves but PRESERVES run.wrongAttempts; stats.wrong never rolls back",
        wrongAttemptsPreserved: true,
        restartConfirm: "DOM #pfRestart arms with first click (确认重来？再点一次) + #pfRestartCancel / any other action / back cancels; second click resets; _restart() hook resets directly",
        loosePrimary: "#pfLooseBtn (44px) moves 1 loose; tokens grouped 10 per .pf-tray (max 17 + +N), visual 31px with extended hit area; full tray shows 满 10 只啦，可以封 1 笼",
        moves: "run.moves from PlaceData (verifyShip not counted)",
        stampMs: STAMP_MS,
        activePersisted: "state.place.active = {levelId, run, undoStack}",
        levels: levels().map(function (L) { return { id: L.id, optimalMoves: L.optimalMoves, parMoves: L.parMoves }; })
      };
    }
  };
  if (typeof window !== "undefined") window.Place = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
