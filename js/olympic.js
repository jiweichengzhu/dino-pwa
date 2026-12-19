/* ===== 恐龙运动营（v166：运动与身体训练营）=====
 * 不是看恐龙比赛，是孩子真实活动 2–3 分钟：
 *   先猜 → 动一动（真实计时） → 量一量（自己数，家长可陪数） → 看发现（科学卡 + 小测验） → 只和上次的自己比。
 * 不装摄像头/麦克风/传感器，不排名、不打卡、不发星；每站首通 1 枚身体徽章 + 2 XP。
 * 纯数据/科学内容在 window.OlympicData（js/olympic-data.js），这里只做界面、计时、记录与流程。
 * 说明：本玩法不绘制恐龙立绘，不使用 Dino.mount / shownStage（恐龙只当陪练图标与文字鼓励）。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }
  function int(v, d) { var n = Math.round(Number(v)); return isFinite(n) ? n : (d == null ? 0 : d); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
  function save() { try { if (S && S.save) S.save(); } catch (e) {} }
  function sfx(name) { try { if (typeof window !== "undefined" && window.SFX && window.SFX[name]) window.SFX[name](); } catch (e) {} }
  function Data() { return (typeof window !== "undefined" && window.OlympicData) || (root && root.OlympicData) || null; }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d == null ? 0 : d); }

  var STEPS = ["① 先猜", "② 动一动", "③ 量一量", "④ 看发现"];
  var SAFETY_FALLBACK = "先活动关节；不舒服马上停下来告诉大人；可以扶墙、坐姿或原地踏步替代；不排名、不打卡；今天只看看也可以。";

  /* ---------- 数据适配 ---------- */
  function stations() {
    var D = Data(); if (!D) return [];
    var out = [], seen = {};
    function push(st) { if (st && typeof st === "object" && st.id != null && !seen[String(st.id)]) { seen[String(st.id)] = 1; out.push(st); } }
    if (Array.isArray(D.STATION_IDS)) D.STATION_IDS.forEach(function (id) { var st = (typeof D.getStation === "function") ? D.getStation(id) : null; push(st); });
    if (!out.length && Array.isArray(D.STATIONS)) D.STATIONS.forEach(push);
    return out;
  }
  function stationById(id) {
    var D = Data(); if (!D || id == null) return null;
    if (typeof D.getStation === "function") { try { var st = D.getStation(id); if (st) return st; } catch (e) {} }
    var list = stations();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function phasesOf(st) { return (st && Array.isArray(st.phases)) ? st.phases : []; }
  function phaseMeasures(phase) {
    if (!phase || !phase.measure) return [];
    var m = phase.measure;
    if (Array.isArray(m)) return m.filter(function (x) { return x && typeof x === "object" && x.key; });
    if (typeof m === "object" && m.key) return [m];
    if (typeof m === "string") return [{ key: m, label: phase.name || m, unit: phase.unit || "", min: phase.min != null ? phase.min : 0, max: phase.max != null ? phase.max : 99, desc: phase.desc || "" }];
    return [];
  }
  function allMeasureDefs(st) {
    var out = [];
    phasesOf(st).forEach(function (p) { phaseMeasures(p).forEach(function (d) { out.push(d); }); });
    return out;
  }
  function allMeasureKeys(st) { return allMeasureDefs(st).map(function (d) { return d.key; }); }
  function measureDef(st, key) {
    var a = allMeasureDefs(st);
    for (var i = 0; i < a.length; i++) if (a[i].key === key) return a[i];
    return null;
  }
  function timedSecOfPhase(p) { var s = Number(p && p.sec); return (isFinite(s) && s > 0) ? Math.round(s) : 0; }
  function countSecOfMeasure(d) {
    if (!d) return 0;
    if (d.countSec === undefined || d.countSec === null) {
      /* 数据层未带 countSec 时的兜底：脉搏数 10 秒、呼吸数 15 秒（后端 v166b 已显式给出 countSec） */
      if (d.key === "pulse1" || d.key === "pulse2") return 10;
      if (d.key === "breath") return 15;
      return 0;
    }
    var n = Number(d.countSec);
    return (isFinite(n) && n > 0) ? Math.round(n) : 0;
  }
  function countSecOfPhase(p) {
    var mx = 0;
    phaseMeasures(p).forEach(function (d) { var n = countSecOfMeasure(d); if (n > mx) mx = n; });
    return mx;
  }
  function stationTimedSec(st) { var n = 0; phasesOf(st).forEach(function (p) { n += timedSecOfPhase(p); }); return n; }
  function validateMeasure(st, key, value) {
    var D = Data();
    if (D && typeof D.validateMeasure === "function") {
      try { var r = D.validateMeasure(st, key, value); if (r && typeof r === "object") return { ok: !!r.ok, value: r.ok ? Number(r.value) : null, reason: r.reason || "" }; } catch (e) {}
    }
    var def = measureDef(st, key);
    if (!def) return { ok: false, value: null, reason: "bad_key" };
    if (value === null || value === undefined) return { ok: false, value: null, reason: "empty" };
    if (typeof value === "string") { if (value.trim() === "") return { ok: false, value: null, reason: "empty" }; if (!/^[+-]?\d+$/.test(value.trim())) return { ok: false, value: null, reason: "not_integer" }; value = Number(value.trim()); }
    if (typeof value !== "number" || !isFinite(value) || Math.floor(value) !== value) return { ok: false, value: null, reason: "not_integer" };
    if (value < def.min) return { ok: false, value: null, reason: "too_low" };
    if (value > def.max) return { ok: false, value: null, reason: "too_high" };
    return { ok: true, value: value, reason: "" };
  }
  function measureReasonText(reason, def) {
    if (reason === "empty") return "先填一个你数到的数吧～";
    if (reason === "not_integer") return "填整数就好，不用小数～";
    if (reason === "too_low" || reason === "too_high") return "这个数好像超出范围了，再数一次看看～" + (def ? ("（" + def.min + "–" + def.max + (def.unit || "") + "）") : "");
    if (reason === "bad_key") return "这个测量项目有点问题，重进这一站试试";
    return "这个数还不能用，再检查一下～";
  }
  function predictOf(st) {
    var p = (st && st.predict) || {};
    var opts = [];
    if (Array.isArray(p)) opts = p;
    else if (Array.isArray(p.opts)) opts = p.opts;
    else if (Array.isArray(p.options)) opts = p.options;
    opts = opts.map(function (o) { return (typeof o === "string") ? { text: o, ok: false } : { text: String(o && o.text != null ? o.text : ""), ok: !!(o && o.ok === true), min: o && o.min, max: o && o.max }; });
    var scored = (p.scored !== false) && opts.some(function (o) { return o.ok === true; });
    return { prompt: p.prompt || p.question || p.q || "", opts: opts, explain: p.explain || p.explanation || "", scored: scored, hasCorrect: scored };
  }
  function quizOf(st, inputs) {
    var D = Data(), q = null;
    if (D && typeof D.makeQuiz === "function") {
      try { q = (inputs && typeof inputs === "object") ? D.makeQuiz(st, inputs) : D.makeQuiz(st); } catch (e) { q = null; }
      if (!q && inputs && typeof inputs === "object") { try { q = D.makeQuiz(st); } catch (e2) { q = null; } }
    }
    if (!q && st && st.science && st.science.quiz) q = st.science.quiz;
    if (!q) return null;
    var opts = Array.isArray(q.opts) ? q.opts : (Array.isArray(q.options) ? q.options : []);
    opts = opts.map(function (o) { return { text: String(o && o.text != null ? o.text : o), ok: !!(o && o.ok === true) }; });
    return { prompt: q.prompt || q.question || "", opts: opts, explain: q.explain || q.explanation || "" };
  }
  function summarizeStation(st, inputs) {
    var D = Data();
    if (D && typeof D.summarize === "function") { try { var r = D.summarize(st, inputs); if (r && typeof r === "object") return { lines: Array.isArray(r.lines) ? r.lines.map(String) : [], metrics: r.metrics || {}, ok: !!r.ok }; } catch (e) {} }
    return { lines: [], metrics: {}, ok: false };
  }
  function computeBadge(st, meta) {
    var D = Data();
    if (D && typeof D.computeBadges === "function") {
      try {
        var r = D.computeBadges(st, meta);
        if (r && typeof r === "object") {
          var arr = Array.isArray(r.badges) ? r.badges : [];
          var b = arr[0] || null;
          if (b && typeof b === "object") b = { id: b.id || (st.badge && st.badge.id), name: b.name || (st.badge && st.badge.name), icon: b.icon || (st.badge && st.badge.icon) };
          else b = st.badge || null;
          var count = clamp(int(r.count != null ? r.count : (b ? 1 : 0), 0), 0, 1);
          return { count: count, badge: count ? b : null, xp: Math.max(0, int(r.xp != null ? r.xp : (st.xp != null ? st.xp : 2), 2)) };
        }
      } catch (e) {}
    }
    if (meta && (meta.lookOnly || !meta.done)) return { count: 0, badge: null, xp: 0 };
    return { count: 1, badge: st.badge || { id: "badge_" + st.id, name: st.name + "徽章", icon: st.icon || "🏅" }, xp: Math.max(0, int(st.xp != null ? st.xp : 2, 2)) };
  }
  function safetyRules() {
    var D = Data();
    var rules = D && Array.isArray(D.RULES) ? D.RULES.filter(function (r) { return r && typeof r === "object"; }) : [];
    return rules;
  }

  /* ---------- 存档 state.olympic v2（旧字段完整进 legacy） ---------- */
  function freshRec() { return { v: 2, records: {}, stats: { badges: 0, science: { n: 0, ok: 0 }, sessions: 0, moveSec: 0 }, legacy: null }; }
  function doneCount(r) {
    var n = 0, list = stations();
    list.forEach(function (st) { var p = r && r.records && r.records[st.id]; if (p && p.done) n++; });
    return n;
  }
  function rec() {
    var s = S.state || (S.state = {});
    var old = s.olympic;
    if (!old || typeof old !== "object") { s.olympic = freshRec(); return s.olympic; }
    if (old.v !== 2 || !old.records || typeof old.records !== "object" || !old.stats || typeof old.stats !== "object") {
      var legacy = {};
      Object.keys(old).forEach(function (k) { if (["v", "records", "stats", "legacy"].indexOf(k) === -1) legacy[k] = old[k]; });
      if (old.legacy && typeof old.legacy === "object") legacy._old = old.legacy;
      var nw = freshRec(); nw.legacy = legacy; s.olympic = nw; return nw;
    }
    var r = old;
    if (!r.records || typeof r.records !== "object") r.records = {};
    Object.keys(r.records).forEach(function (id) {
      var p = r.records[id];
      if (!p || typeof p !== "object") { delete r.records[id]; return; }
      p.done = !!p.done; p.clears = Math.max(0, int(p.clears, 0)); p.bestBadges = clamp(int(p.bestBadges, 0), 0, 1);
      if (p.last && typeof p.last !== "object") p.last = null;
      if (p.best && typeof p.best !== "object") p.best = null;
    });
    if (!r.stats || typeof r.stats !== "object") r.stats = { badges: 0, science: { n: 0, ok: 0 }, sessions: 0, moveSec: 0 };
    if (!r.stats.science || typeof r.stats.science !== "object") r.stats.science = { n: 0, ok: 0 };
    r.stats.science.n = Math.max(0, int(r.stats.science.n, 0));
    r.stats.science.ok = clamp(int(r.stats.science.ok, 0), 0, r.stats.science.n);
    r.stats.sessions = Math.max(0, int(r.stats.sessions, 0));
    r.stats.moveSec = Math.max(0, int(r.stats.moveSec, 0));
    r.stats.badges = doneCount(r);
    if (r.legacy === undefined) r.legacy = null;
    return r;
  }

  /* ---------- 运行态 ---------- */
  var page = "list";
  var active = null, run = null;
  var timerId = null, timerEnd = 0, timerRemainMs = 0, timerRunning = false, timerToken = 0;
  var countTimerId = null, countEnd = 0, countKey = null, countTotalMs = 0, countRunning = false, countToken = 0;
  var uiToken = 0, uiRoot = null;

  function newRun(st) {
    return {
      stationId: st.id, lookOnly: false,
      predictFirst: null, predictFirstOk: null, predictSelected: null, predictSolved: false, predictMsg: "", predPicked: [],
      phaseIdx: 0, phaseMsg: "", phaseStarted: false, phaseTimerIdx: -1, remainMs: 0,
      values: {}, measureErrors: null, counts: {}, confirms: {},
      quiz: null, quizFirst: null, quizFirstOk: null, quizPicked: [], quizSolved: false, quizMsg: "", quizRecorded: false,
      summary: null, finished: false, firstClear: false, badge: null, xpAwarded: 0, record: null, previous: null
    };
  }
  function phasesList() { return active ? phasesOf(active) : []; }
  function currentPhase() { if (!run || !active) return null; var ps = phasesList(); return ps[run.phaseIdx] || null; }
  function mergedInputs() {
    if (!run) return {};
    var inp = {};
    Object.keys(run.values || {}).forEach(function (k) { inp[k] = run.values[k]; });
    if (active && active.id === "pace" && run.predictSelected != null) inp.estimateIndex = run.predictSelected;
    return inp;
  }
  function stopTimer() {
    if (timerId) { try { clearInterval(timerId); } catch (e) {} timerId = null; }
    timerRunning = false; timerToken++;
    if (run) run.running = false;
  }
  function timerTick(token) {
    if (token !== timerToken) return;
    if (!run || page !== "phases" || !timerRunning) return;
    if (!$("olRoot")) { stopTimer(); return; }
    var rem = Math.max(0, timerEnd - Date.now());
    timerRemainMs = rem; run.remainMs = rem;
    updateTimerDom();
    if (rem <= 0) { stopTimer(); completeTimedPhase(); }
  }
  function updateTimerDom() {
    if (page !== "phases" || !run) return;
    var p = currentPhase();
    if (!p || p.measure) return;
    var total = Math.max(1, timedSecOfPhase(p) * 1000);
    var rem = timerRunning ? Math.max(0, timerEnd - Date.now()) : (run.phaseStarted && run.remainMs > 0 ? run.remainMs : total);
    if (!run.phaseStarted) rem = total;
    var sec = Math.max(0, Math.ceil(rem / 1000));
    var txt = $("olTimerText"); if (txt) txt.textContent = sec + " 秒";
    var ring = $("olTimerRing");
    if (ring && ring.style) {
      var pct = clamp(rem / total * 100, 0, 100);
      ring.style.background = "conic-gradient(#2e9e60 " + pct.toFixed(1) + "%, #e8dfca 0)";
      if (ring.classList && ring.classList.toggle) ring.classList.toggle("is-running", !!timerRunning);
    }
    var btn = $("olTimerBtn");
    if (btn) btn.textContent = timerRunning ? "⏸ 暂停" : (run.phaseStarted ? "▶ 继续" : "▶ 开始");
  }
  function startTimerForCurrent() {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p || p.measure) { stopTimer(); return false; }
    var sec = timedSecOfPhase(p);
    if (sec <= 0) { stopTimer(); return false; }
    stopTimer();
    if (!(run.phaseStarted && run.phaseTimerIdx === run.phaseIdx && run.remainMs > 0)) {
      run.phaseStarted = true; run.phaseTimerIdx = run.phaseIdx; run.remainMs = sec * 1000;
    }
    timerRemainMs = run.remainMs;
    timerEnd = Date.now() + timerRemainMs;
    timerRunning = true; run.running = true;
    var tok = ++timerToken;
    if (timerId) { try { clearInterval(timerId); } catch (e) {} }
    timerId = setInterval(function () { timerTick(tok); }, 200);
    updateTimerDom();
    return true;
  }
  function pauseTimer() {
    if (!timerRunning || !run) return false;
    timerRemainMs = Math.max(0, timerEnd - Date.now());
    run.remainMs = timerRemainMs;
    stopTimer();
    updateTimerDom();
    return true;
  }
  function resumeTimer() {
    if (!run || page !== "phases" || timerRunning) return false;
    var p = currentPhase(); if (!p || p.measure) return false;
    if (!run.phaseStarted) return startTimerForCurrent();
    if (!(run.remainMs > 0)) return startTimerForCurrent();
    timerEnd = Date.now() + run.remainMs;
    timerRunning = true; run.running = true;
    var tok = ++timerToken;
    timerId = setInterval(function () { timerTick(tok); }, 200);
    updateTimerDom();
    return true;
  }
  function advanceAfterPhase() {
    stopTimer();
    if (!run || !active) return;
    run.phaseStarted = false; run.phaseTimerIdx = -1; run.remainMs = 0;
    var ps = phasesList();
    if (run.phaseIdx >= ps.length) { enterScience(); return; }
    render();
    var np = currentPhase();
    if (np && !np.measure) startTimerForCurrent();
  }
  function completeTimedPhase() {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p || p.measure) return false;
    run.phaseIdx++;
    advanceAfterPhase();
    return true;
  }
  /* ---------- 数数计时（量一量前先数 N 秒；独立于动作计时） ---------- */
  function countStateOf(key) {
    if (!run || !key) return "idle";
    var c = run.counts && run.counts[key];
    return (c && c.state) ? c.state : "idle";
  }
  function setCountState(key, state, remainMs) {
    if (!run || !key) return;
    if (!run.counts) run.counts = {};
    run.counts[key] = { state: state, remainMs: remainMs || 0 };
  }
  function stopCountTimer(resetRunningState) {
    if (countTimerId) { try { clearInterval(countTimerId); } catch (e) {} countTimerId = null; }
    if (countRunning && resetRunningState && run && countKey && countStateOf(countKey) === "running") setCountState(countKey, "idle", 0);
    countRunning = false; countKey = null; countToken++; countEnd = 0; countTotalMs = 0;
  }
  function findCountDef(p, key) {
    if (!p || !p.measure) return null;
    var defs = phaseMeasures(p);
    for (var i = 0; i < defs.length; i++) {
      if (countSecOfMeasure(defs[i]) > 0 && (key == null || defs[i].key === key)) return defs[i];
    }
    return null;
  }
  function measureLocked(p) {
    if (!p || !p.measure) return false;
    var defs = phaseMeasures(p);
    for (var i = 0; i < defs.length; i++) {
      if (countSecOfMeasure(defs[i]) > 0 && countStateOf(defs[i].key) !== "done") return true;
    }
    return false;
  }
  function syncMeasureNext() {
    var p = currentPhase();
    if (!p || !p.measure) return;
    var nb = $("olMeasureNext");
    if (nb) nb.disabled = measureLocked(p);
  }
  function updateCountDom() {
    if (page !== "phases" || !run) return;
    var p = currentPhase(); if (!p || !p.measure) return;
    phaseMeasures(p).forEach(function (d) {
      var totalSec = countSecOfMeasure(d); if (totalSec <= 0) return;
      var total = totalSec * 1000, key = d.key, stt = countStateOf(key);
      var box = $("olCountBox_" + key), ring = $("olCountRing_" + key), txt = $("olCountText_" + key);
      var btn = $("olCountStart_" + key), reset = $("olCountReset_" + key), hint = $("olCountHint_" + key);
      var rem = total;
      if (stt === "running") rem = (countRunning && countKey === key) ? Math.max(0, countEnd - Date.now()) : Math.max(0, (run.counts && run.counts[key] && run.counts[key].remainMs) || total);
      else if (stt === "done") rem = 0;
      var sec = Math.max(0, Math.ceil(rem / 1000));
      if (txt) txt.textContent = sec + " 秒";
      if (ring && ring.style) {
        var pct = clamp(rem / total * 100, 0, 100);
        ring.style.background = "conic-gradient(#2e9e60 " + pct.toFixed(1) + "%, #e8dfca 0)";
        if (ring.classList && ring.classList.toggle) {
          ring.classList.toggle("is-running", stt === "running");
          ring.classList.toggle("is-done", stt === "done");
        }
      }
      if (box) {
        if (box.setAttribute) box.setAttribute("data-count-state", stt);
        if (box.classList && box.classList.toggle) {
          box.classList.toggle("is-running", stt === "running");
          box.classList.toggle("is-done", stt === "done");
        }
      }
      if (btn) {
        btn.disabled = (stt === "running" || stt === "done");
        btn.textContent = stt === "running" ? ("⏳ 数数中… " + sec + " 秒") : (stt === "done" ? "✅ 数完啦" : ("⏱ 开始数 " + totalSec + " 秒"));
      }
      if (reset) reset.disabled = (stt === "idle");
      if (hint) hint.textContent = stt === "running" ? ("认真数 " + totalSec + " 秒，到点会自动停；先别填数。") : (stt === "done" ? "数完啦！把刚刚数到的数填在上面，再点下一步。" : ("点「⏱ 开始数 " + totalSec + " 秒」，数完再填上面的数～"));
      var locked = stt !== "done";
      var inp = $("olIn_" + key);
      if (inp) inp.disabled = locked;
      var field = box && box.parentNode ? box.parentNode : null;
      if (field) {
        if (field.classList && field.classList.toggle) {
          field.classList.toggle("is-locked", locked);
          field.classList.toggle("is-counted", stt === "done");
        }
        if (field.querySelectorAll) Array.prototype.forEach.call(field.querySelectorAll(".oly-step-btn"), function (b) { b.disabled = locked; });
      }
    });
    syncMeasureState();
  }
  function countTick(token) {
    if (token !== countToken) return;
    if (!run || page !== "phases" || !countRunning) return;
    if (!$("olRoot")) { stopCountTimer(false); return; }
    var p = currentPhase();
    if (!p || !p.measure || !findCountDef(p, countKey)) { stopCountTimer(false); return; }
    var rem = Math.max(0, countEnd - Date.now());
    if (countKey && run.counts && run.counts[countKey]) run.counts[countKey].remainMs = rem;
    updateCountDom();
    if (rem <= 0) {
      var key = countKey;
      stopCountTimer(false);
      if (key) setCountState(key, "done", 0);
      run.phaseMsg = "";
      updateCountDom();
    }
  }
  function startCount(key) {
    if (!run || !active || page !== "phases" || run.lookOnly) return false;
    var p = currentPhase(); if (!p || !p.measure) return false;
    var d = findCountDef(p, key); if (!d) return false;
    key = d.key;
    var cur = countStateOf(key);
    if (cur === "running" || cur === "done") return true;
    stopCountTimer(false);
    var sec = countSecOfMeasure(d);
    countKey = key; countTotalMs = sec * 1000; countEnd = Date.now() + countTotalMs; countRunning = true;
    setCountState(key, "running", countTotalMs);
    var tok = ++countToken;
    if (countTimerId) { try { clearInterval(countTimerId); } catch (e) {} }
    countTimerId = setInterval(function () { countTick(tok); }, 200);
    updateCountDom();
    return true;
  }
  function resetCount(key) {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p || !p.measure) return false;
    var d = findCountDef(p, key); if (!d) return false;
    if (countRunning && countKey === d.key) stopCountTimer(false);
    if (run.counts) delete run.counts[d.key];
    delete run.values[d.key];
    if (run.confirms) delete run.confirms[d.key];
    run.phaseMsg = ""; run.measureErrors = null;
    render();
    return true;
  }
  function finishCount(key) {
    if (!run || page !== "phases" || !active) return false;
    var p = currentPhase(); if (!p || !p.measure) return false;
    var defs = phaseMeasures(p), any = false;
    defs.forEach(function (d) {
      if (countSecOfMeasure(d) > 0 && (key == null || d.key === key) && countStateOf(d.key) !== "done") {
        if (countRunning && countKey === d.key) stopCountTimer(false);
        setCountState(d.key, "done", 0);
        any = true;
      }
    });
    if (!any) return false;
    updateCountDom();
    return true;
  }
  function countInfoView() {
    var p = currentPhase(), keys = {}, key = null, totalSec = 0;
    if (run && run.counts) Object.keys(run.counts).forEach(function (k) { keys[k] = (run.counts[k] && run.counts[k].state) || "idle"; });
    if (p && p.measure) {
      phaseMeasures(p).forEach(function (d) {
        var cs = countSecOfMeasure(d);
        if (cs > 0) { if (!keys[d.key]) keys[d.key] = "idle"; if (key == null) { key = d.key; totalSec = cs; } }
      });
    }
    if (countRunning && countKey) { key = countKey; totalSec = Math.max(1, Math.round(countTotalMs / 1000)); }
    else if (key && keys[key] === "running" && run && run.counts && run.counts[key]) totalSec = Math.max(1, Math.round((run.counts[key].remainMs || 0) / 1000));
    var rem = 0;
    if (countRunning) rem = Math.max(0, countEnd - Date.now());
    else if (key && keys[key] === "running" && run && run.counts && run.counts[key]) rem = Math.max(0, run.counts[key].remainMs || 0);
    return { key: key, running: !!countRunning, remainingMs: rem, totalSec: totalSec, states: keys };
  }
  function skipPhase() {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p) return false;
    if (p.measure) {
      var defs = phaseMeasures(p);
      var pendingCount = defs.some(function (d) { return countSecOfMeasure(d) > 0 && countStateOf(d.key) !== "done"; });
      if (pendingCount) return finishCount(null) ? stateView() : false;
      var okAll = defs.every(function (d) { return run.values[d.key] != null; });
      if (!okAll) return false;
      run.phaseIdx++; advanceAfterPhase(); return true;
    }
    stopTimer(); run.phaseIdx++; advanceAfterPhase(); return true;
  }
  /* v166b：量值不再预填最小值，默认留空由孩子真实填写；保留空函数名兼容旧调用 */
  function ensureMeasureDefaults(p) { /* intentionally empty: no prefill */ }
  function commitMeasurePhase() {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p || !p.measure) return false;
    var lockedDef = null;
    phaseMeasures(p).forEach(function (d) { if (countSecOfMeasure(d) > 0 && countStateOf(d.key) !== "done") lockedDef = d; });
    if (lockedDef) {
      run.phaseMsg = "先点「⏱ 开始数 " + countSecOfMeasure(lockedDef) + " 秒」，数完再填～";
      var lmsg = $("olPhaseMsg"); if (lmsg) { lmsg.textContent = run.phaseMsg; lmsg.className = "oly-fb bad"; }
      var lcard = $("olPhaseCard");
      if (lcard && lcard.querySelectorAll) Array.prototype.forEach.call(lcard.querySelectorAll(".oly-measure-field"), function (f) {
        if (f.classList && f.classList.add) f.classList.add("has-error");
      });
      return false;
    }
    var defs = phaseMeasures(p), vals = {}, errs = [];
    defs.forEach(function (d) {
      var raw = defCurrentRaw(d);
      var r = validateMeasure(active, d.key, raw);
      if (!r.ok) errs.push({ key: d.key, label: d.label || d.key, reason: r.reason, text: measureReasonText(r.reason, d) });
      else vals[d.key] = r.value;
    });
    if (errs.length) {
      run.phaseMsg = errs[0].text;
      var msgEl = $("olPhaseMsg"); if (msgEl) { msgEl.textContent = run.phaseMsg; msgEl.className = "oly-fb bad"; }
      var card = $("olPhaseCard");
      if (card && card.querySelectorAll) Array.prototype.forEach.call(card.querySelectorAll(".oly-measure-field"), function (f) {
        var k = f.getAttribute && f.getAttribute("data-mkey");
        if (f.classList && f.classList.toggle) f.classList.toggle("has-error", errs.some(function (e) { return e.key === k; }));
      });
      if (typeof run.phaseMsg === "string" && App && App.toast) { /* keep inline, no noisy toast */ }
      return false;
    }
    var unconf = defs.filter(function (d) { return !(run.confirms && run.confirms[d.key]); });
    if (unconf.length) {
      run.phaseMsg = "先点一下「✅ 这是我自己数/和家人一起数的」再下一步～";
      var cmsg = $("olPhaseMsg"); if (cmsg) { cmsg.textContent = run.phaseMsg; cmsg.className = "oly-fb bad"; }
      syncMeasureState();
      return false;
    }
    Object.keys(vals).forEach(function (k) { run.values[k] = vals[k]; });
    run.phaseMsg = "";
    run.phaseIdx++;
    advanceAfterPhase();
    return true;
  }
  function measureHook(values, maybeValue) {
    if (!run || !active) return false;
    if (typeof values === "string") { var o = {}; o[values] = maybeValue; values = o; }
    if (!values || typeof values !== "object") return false;
    var errs = [];
    var keys = Object.keys(values);
    keys.forEach(function (k) {
      var r = validateMeasure(active, k, values[k]);
      if (!r.ok) errs.push({ key: k, reason: r.reason, text: measureReasonText(r.reason, measureDef(active, k)) });
      else {
        run.values[k] = r.value;
        if (!run.confirms) run.confirms = {};
        run.confirms[k] = true; /* 调试注入视为已确认 */
        var el = $("olIn_" + k);
        if (el && (el.value === undefined || el.value === null || String(el.value) === "")) el.value = String(r.value);
      }
    });
    if (errs.length) {
      run.phaseMsg = errs[0].text; run.measureErrors = errs;
      if (page === "phases") render();
      var sv = stateView(); sv.ok = false; sv.errors = errs; return sv;
    }
    run.measureErrors = null; run.phaseMsg = "";
    if (run.lookOnly) return stateView();
    var allKeys = allMeasureKeys(active);
    var allHave = allKeys.length > 0 && allKeys.every(function (k) { return run.values[k] != null; });
    if (allHave) {
      stopTimer(); run.phaseIdx = phasesList().length; run.phaseStarted = false; run.remainMs = 0;
      if (page !== "science") enterScience(); else render();
      return stateView();
    }
    var p = currentPhase();
    if (page === "phases" && p && p.measure) {
      var defs = phaseMeasures(p);
      if (defs.every(function (d) { return run.values[d.key] != null; })) { stopTimer(); run.phaseIdx++; advanceAfterPhase(); }
    }
    return stateView();
  }

  /* ---------- 页面流程 ---------- */
  function stopAll() { stopTimer(); stopCountTimer(true); }
  function backToList() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    stopTimer(); stopCountTimer(true);
    page = "list"; active = null; run = null; timerRemainMs = 0; timerEnd = 0;
    uiToken++; render();
  }
  function startStation(id, lookOnly) {
    var st = stationById(id); if (!st) return false;
    stopTimer(); stopCountTimer(true); active = st; run = newRun(st); timerRemainMs = 0; timerEnd = 0;
    if (lookOnly) {
      run.lookOnly = true; run.quiz = quizOf(st); page = "science";
    } else {
      page = "predict";
    }
    render();
    return true;
  }
  function predict(optIdx) {
    if (!run || !active || page !== "predict") return false;
    var p = predictOf(active);
    var idx = int(optIdx, -1);
    if (idx < 0 || idx >= p.opts.length) return false;
    var o = p.opts[idx];
    /* v166c：先猜只记录、不判对错、不剧透、不是门禁；选择任一选项即可开始动一动（开始前可改选，首答保留在 predictFirst） */
    if (run.predictFirst === null) { run.predictFirst = idx; run.predictFirstOk = p.scored ? !!o.ok : null; }
    run.predictSelected = idx;
    run.predictSolved = true;
    run.predictMsg = "记住你的" + (p.scored ? "猜测" : "估计") + "啦～ 开始动一动，做完再和实验结果对照。";
    render();
    return stateView();
  }
  function startPhases() {
    if (!run || !active || run.lookOnly) return false;
    stopTimer(); stopCountTimer(true);
    page = "phases";
    if (run.phaseIdx >= phasesList().length) { enterScience(); return stateView(); }
    var p = currentPhase();
    if (run.phaseIdx === 0 && !run.phaseStarted) { run.phaseStarted = false; run.phaseTimerIdx = -1; run.remainMs = 0; }
    render();
    p = currentPhase();
    if (p && !p.measure) startTimerForCurrent();
    return stateView();
  }
  function enterScience() {
    if (!run || !active) return false;
    stopTimer(); stopCountTimer(true);
    run.phaseStarted = false; run.remainMs = 0; run.phaseTimerIdx = -1;
    if (run.lookOnly) {
      run.quiz = quizOf(active);
      run.summary = { lines: [], metrics: {}, ok: false };
      page = "science"; render(); return stateView();
    }
    var sum = summarizeStation(active, mergedInputs());
    run.summary = sum;
    if (!sum.ok) {
      run.phaseMsg = "还没量完，先把每一项数填好～";
      page = "phases"; render(); return false;
    }
    /* v166c：用本次自报数据生成科学小测（后端 makeQuiz(station, inputs)；旧静态兜底兼容） */
    if (!run.quiz) run.quiz = quizOf(active, mergedInputs());
    page = "science";
    var ps = phasesList();
    if (run.phaseIdx < ps.length) run.phaseIdx = ps.length;
    render();
    return stateView();
  }
  function answerQuiz(optIdx) {
    if (!run || !active || page !== "science") return false;
    if (!run.quiz) run.quiz = quizOf(active, run.lookOnly ? null : mergedInputs());
    var q = run.quiz; if (!q || !q.opts || !q.opts.length) return false;
    if (run.quizSolved) return stateView();
    var idx = int(optIdx, -1);
    if (idx < 0 || idx >= q.opts.length) return false;
    if (run.quizPicked.indexOf(idx) !== -1) return stateView();
    var o = q.opts[idx];
    if (run.quizFirst === null) {
      run.quizFirst = idx; run.quizFirstOk = !!o.ok;
      if (!run.lookOnly) {
        var r = rec(); r.stats.science.n++;
        if (o.ok) r.stats.science.ok++;
        save();
      }
    }
    if (o.ok) {
      run.quizSolved = true;
      run.quizMsg = "答对啦！" + (q.explain ? " " + q.explain : "");
    } else {
      run.quizPicked.push(idx);
      run.quizMsg = "再想一想～ " + (q.explain || "科学卡里就有线索，再看看再试一次，不扣分。");
    }
    render();
    return stateView();
  }
  function bestScore(st, recObj) {
    var m = (recObj && recObj.metrics) || {};
    if (st.id === "balance") return -(num(m.left, 0) + num(m.right, 0));
    if (st.id === "pace") return m.estimateDiff != null ? -Math.abs(num(m.estimateDiff, 0)) : null;
    if (st.id === "heart") return m.diff != null ? num(m.diff, 0) : null;
    return null;
  }
  function dateStr() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function finishStation() {
    if (!run || !active || run.lookOnly) return false;
    if (page !== "science" && page !== "summary") {
      if (!enterScience()) return false;
      if (!run || page !== "science") return false;
    }
    if (!run.quizSolved) return false;
    if (run.finished) { page = "summary"; render(); return stateView(); }
    var st = active, r = rec();
    var prev = (r.records && r.records[st.id] && typeof r.records[st.id] === "object") ? r.records[st.id] : { done: false, clears: 0, bestBadges: 0, last: null, best: null };
    var first = !prev.done;
    var b = computeBadge(st, { done: true });
    var xp = first ? Math.max(0, int(b.xp, 0)) : 0;
    if (first && xp > 0 && S && S.addXP) { try { S.addXP(xp); } catch (e) {} }
    var lines = (run.summary && Array.isArray(run.summary.lines)) ? run.summary.lines.slice() : [];
    var pcmp = predictCompareInfo();
    var last = {
      date: dateStr(), values: clone(run.values) || {}, summary: lines,
      metrics: clone((run.summary && run.summary.metrics) || {}) || {},
      quizOk: run.quizFirstOk === true, quizFirst: run.quizFirst, predictFirst: run.predictFirst, predictFirstOk: run.predictFirstOk,
      predictSelected: run.predictSelected, predictChoice: pcmp ? pcmp.chosen : null,
      text: lines[0] || st.subtitle || "完成了一次运动小实验"
    };
    var best = prev.best && typeof prev.best === "object" ? prev.best : null;
    if (!best) best = clone(last);
    else {
      var ns = bestScore(st, last), os = bestScore(st, best);
      if (ns != null && (os == null || ns > os)) best = clone(last);
    }
    r.records[st.id] = {
      done: true, clears: Math.max(0, int(prev.clears, 0)) + 1,
      bestBadges: 1,
      last: clone(last), best: clone(best)
    };
    r.stats.sessions = Math.max(0, int(r.stats.sessions, 0)) + 1;
    r.stats.moveSec = Math.max(0, int(r.stats.moveSec, 0)) + stationTimedSec(st);
    r.stats.badges = doneCount(r);
    save();
    run.finished = true; run.firstClear = first; run.xpAwarded = xp;
    run.badge = (b.badge || st.badge || { icon: st.icon || "🏅", name: (st.name || "") + "徽章" });
    run.record = clone(last); run.previous = prev.last ? clone(prev.last) : null;
    page = "summary"; render();
    return stateView();
  }
  function lookOnly(id) {
    var st = id != null ? stationById(id) : active;
    if (!st) return false;
    stopTimer(); stopCountTimer(true);
    var keepLook = (run && run.lookOnly && active && String(active.id) === String(st.id)) ? true : false;
    active = st;
    run = newRun(st); run.lookOnly = true; run.quiz = quizOf(st);
    run.summary = { lines: [], metrics: {}, ok: false };
    page = "science";
    render();
    return stateView();
  }

  /* ---------- 视图辅助 ---------- */
  function syncDisabled(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll("button"), function (b) {
      if (b && b.hasAttribute && b.hasAttribute("disabled")) b.disabled = true;
    });
  }
  function stepperHTML(step) {
    return '<div class="oly-steps" aria-label="步骤">' + STEPS.map(function (t, i) {
      var cls = "oly-step" + (i === step ? " on" : "") + (i < step ? " done" : "");
      return '<span class="' + cls + '">' + esc(t) + "</span>";
    }).join('<span class="oly-step-sep" aria-hidden="true">›</span>') + "</div>";
  }
  function safetyShort() {
    var rules = safetyRules();
    if (rules.length) return rules.map(function (r) { return (r.icon ? r.icon + " " : "") + (r.text || r.title || ""); }).join(" ");
    var D = Data();
    if (D && Array.isArray(D.SAFETY_CARD) && D.SAFETY_CARD.length) return D.SAFETY_CARD.join(" ");
    return SAFETY_FALLBACK;
  }
  function stationHeaderHTML(st, rightHTML) {
    return '<div class="oly-topline">' +
      '<button type="button" class="oly-back-btn" id="olBackList">' + ic("arrowLeft", "←") + ' 任务列表</button>' +
      '<div class="oly-st-title"><b>' + esc((st.icon || "") + " " + (st.name || "")) + "</b><span>" + esc(st.ability || "运动 · 身体") + "</span></div>" +
      (rightHTML || "") +
    "</div>";
  }
  function recordText(last) {
    if (!last || typeof last !== "object") return "";
    if (last.text) return String(last.text);
    if (Array.isArray(last.summary) && last.summary.length) return String(last.summary[0]);
    return "完成了一次运动小实验";
  }
  function stateView() {
    var r = rec();
    var cur = currentPhase();
    var info = {
      page: page, stationId: active ? active.id : null,
      station: active ? { id: active.id, name: active.name, icon: active.icon, ability: active.ability, subtitle: active.subtitle, xp: active.xp } : null,
      lookOnly: run ? !!run.lookOnly : false,
      predict: active ? predictOf(active) : null,
      predictFirst: run ? run.predictFirst : null, predictFirstOk: run ? run.predictFirstOk : null,
      predictSelected: run ? run.predictSelected : null, predictSolved: run ? !!run.predictSolved : false,
      predictMsg: run ? (run.predictMsg || "") : "", predPicked: run ? run.predPicked.slice() : [],
      phaseIdx: run ? run.phaseIdx : 0, phasesCount: active ? phasesOf(active).length : 0,
      phase: cur ? { index: run.phaseIdx, type: cur.type || "move", name: cur.name || "", desc: cur.desc || "", alt: cur.alt || "", sec: timedSecOfPhase(cur), isMeasure: !!cur.measure, countSec: countSecOfPhase(cur), countLocked: !!(cur.measure && measureLocked(cur)), confirmed: !!(cur.measure && phaseMeasures(cur).every(function (d) { return !!(run.confirms && run.confirms[d.key]); })), measures: phaseMeasures(cur).map(function (d) { var o = {}, k; for (k in d) if (Object.prototype.hasOwnProperty.call(d, k)) o[k] = d[k]; o.countSec = countSecOfMeasure(d); return o; }), started: !!run.phaseStarted, running: !!timerRunning } : null,
      phaseMsg: run ? (run.phaseMsg || "") : "",
      values: run ? clone(run.values) || {} : {},
      confirms: run ? clone(run.confirms || {}) || {} : {},
      measureReady: (page === "phases" && cur && cur.measure) ? measureReady(cur) : false,
      timerRunning: !!timerRunning, timerRemainingMs: run ? Math.max(0, timerRunning ? Math.max(0, timerEnd - Date.now()) : (run.remainMs || 0)) : 0,
      countTimer: countInfoView(), counts: countInfoView().states,
      quiz: active ? (run && run.quiz ? clone(run.quiz) : quizOf(active, (!run || run.lookOnly) ? null : mergedInputs())) : null,
      quizFirst: run ? run.quizFirst : null, quizFirstOk: run ? run.quizFirstOk : null,
      quizPicked: run ? run.quizPicked.slice() : [], quizSolved: run ? !!run.quizSolved : false, quizMsg: run ? (run.quizMsg || "") : "",
      summary: run && run.summary ? clone(run.summary) : null,
      finished: run ? !!run.finished : false, firstClear: run ? !!run.firstClear : false,
      badge: run && run.badge ? clone(run.badge) : null, xpAwarded: run ? int(run.xpAwarded, 0) : 0,
      record: run && run.record ? clone(run.record) : null, previous: run && run.previous ? clone(run.previous) : null,
      records: clone(r.records) || {}, rec: clone(r), stats: clone(r.stats) || {},
      badges: doneCount(r),
      ok: true
    };
    return info;
  }
  function stationsInfo() {
    var r = rec();
    return stations().map(function (st) {
      var p = r.records[st.id] || {};
      return {
        id: st.id, name: st.name, icon: st.icon, ability: st.ability, subtitle: st.subtitle, intro: st.intro,
        safety: st.safety, badge: st.badge, xp: st.xp, phases: st.phases, predict: st.predict, science: st.science,
        done: !!p.done, bestBadges: clamp(int(p.bestBadges, 0), 0, 1), clears: Math.max(0, int(p.clears, 0)),
        last: p.last ? clone(p.last) : null, best: p.best ? clone(p.best) : null
      };
    });
  }
  function badgesHook() {
    var r = rec(), list = stations();
    var items = list.map(function (st) {
      var p = r.records[st.id] || {};
      return { id: st.id, stationId: st.id, name: st.name, icon: st.icon, badge: st.badge || null, earned: !!p.done, done: !!p.done };
    });
    return { count: doneCount(r), total: list.length, items: items };
  }

  /* ---------- 原理动画入口（v172） ---------- */
  function hasExplain(st) {
    /* v172b：只有 heart / relax 有真正对应的原理动画；其它站不显示错配按钮 */
    var id = st && st.id;
    return id === "heart" || id === "relax";
  }
  function explainLabelFor(st) {
    var id = st && st.id;
    if (id === "relax") return "放松与呼吸";
    if (id === "heart") return "心跳和呼吸";
    return "";
  }
  function explainRowHTML(st, id) {
    if (!hasExplain(st)) return "";
    return '<div class="oly-explain-row"><button type="button" class="xa-trigger" data-explain="olympic" data-station="' + esc(st.id) + '"' + (id ? ' id="' + id + '"' : "") + '>' + ic("bulb", "🧠") + ' 看原理：' + esc(explainLabelFor(st)) + "</button></div>";
  }
  function bindExplain(view, st) {
    if (!view) return;
    Array.prototype.forEach.call(view.querySelectorAll('[data-explain="olympic"]'), function (b) {
      b.addEventListener("click", function () {
        sfx("click");
        var sid = b.getAttribute("data-station") || (st && st.id) || "heart";
        if (sid !== "heart" && sid !== "relax") return;
        var ED = window.ExplainData;
        if (ED && typeof ED.olympicSteps === "function" && window.ExplainAnim) {
          try { window.ExplainAnim.open(ED.olympicSteps(sid)); } catch (e) {}
        }
      });
    });
  }

  /* ---------- 渲染：任务列表 ---------- */
  function render() {
    var view = $("view"); if (!view) return;
    stopTimer(); stopCountTimer(true);
    uiToken++; uiRoot = null;
    var D = Data();
    if (!D || !stations().length) {
      view.innerHTML = '<div class="view oly-view" id="olRoot"><div class="card oly-fallback"><h2>' + ic("run", "🏃") + ' 恐龙运动营</h2><div class="sub">运动营内容还没准备好，请稍后再进来看看～</div></div></div>';
      uiRoot = $("olRoot"); return;
    }
    if (page === "predict" && active && run) paintPredict(view);
    else if (page === "phases" && active && run) paintPhases(view);
    else if (page === "science" && active && run) paintScience(view);
    else if (page === "summary" && active && run) paintSummary(view);
    else { page = "list"; paintList(view); }
    uiRoot = $("olRoot");
    if (uiRoot) syncDisabled(uiRoot);
  }
  function paintList(view) {
    var r = rec(), list = stations(), done = doneCount(r), sci = r.stats.science;
    var cards = list.map(function (st) {
      var p = r.records[st.id] || {};
      var doneSt = !!p.done;
      var last = p.last || null, best = p.best || null;
      var status = doneSt ? "✅ 已完成" : "开始 ▶";
      var recLine = last ? ("上次：" + recordText(last)) : "还没有记录，第一次来试试吧";
      var bestLine = "";
      if (last && best && (best.date !== last.date || best.text !== last.text)) bestLine = " · 最好：" + recordText(best);
      var badge = st.badge || { icon: "🏅", name: (st.name || "") + "徽章" };
      return '<div class="oly-station-card' + (doneSt ? " done" : "") + '" data-station="' + esc(st.id) + '">' +
        '<button type="button" class="oly-card-main" data-start="' + esc(st.id) + '" aria-label="开始 ' + esc(st.name || st.id) + '">' +
          '<span class="oly-card-ico" aria-hidden="true">' + esc(st.icon || "🏃") + "</span>" +
          '<span class="oly-card-body">' +
            '<span class="oly-card-title"><b>' + esc(st.name || st.id) + '</b><span class="oly-ability">' + esc(st.ability || "运动 · 身体") + '</span><span class="oly-badge-slot' + (doneSt ? " on" : "") + '" title="' + esc(badge.name || "") + '">' + (doneSt ? esc(badge.icon || "🏅") : "○") + "</span></span>" +
            '<span class="oly-card-sub">' + esc(st.subtitle || "") + "</span>" +
            '<span class="oly-card-record">' + esc(recLine + bestLine) + "</span>" +
            '<span class="oly-card-status">' + status + (p.clears ? " · 练过 " + p.clears + " 次" : "") + "</span>" +
          "</span>" +
        "</button>" +
        '<button type="button" class="oly-look-btn" data-look="' + esc(st.id) + '" aria-label="只看看 ' + esc(st.name || st.id) + ' 的科学卡">' + ic("eye", "👀") + ' 只看看</button>' +
      "</div>";
    }).join("");
    view.innerHTML =
      '<div class="view oly-view" id="olRoot">' +
        '<div class="oly-hero" id="olHero">' +
          '<div class="oly-hero-top"><h2>' + ic("run", "🏃") + ' 恐龙运动营</h2>' +
            '<div class="oly-hero-stats"><span>' + ic("check", "✅") + ' 已完成 <b>' + done + '</b>/5</span><span>' + ic("star", "🏅") + ' 身体徽章 <b>' + done + '</b>/5</span><span>' + ic("bulb", "🔬") + ' 科学问答 <b>' + sci.ok + "</b>/" + sci.n + "</span></div>" +
          "</div>" +
          '<div class="oly-hero-sub">身体陪练 · 先猜再动</div>' +
          '<div class="oly-hero-intro">这不是看恐龙比赛，是和你身体一起做的小实验：先猜一猜、动一动、量一量，只和上次的自己比。</div>' +
          '<div class="oly-explain-row"><button type="button" class="xa-trigger" data-explain="olympic" data-station="heart" id="olListExplain">' + ic("bulb", "🧠") + ' 看原理：心跳和呼吸</button></div>' +
        "</div>" +
        '<div class="oly-safety-card" id="olSafety">' +
          '<div class="oly-safety-title">🛡️ 安全第一 · 先热身</div>' +
          '<div class="oly-safety-text">' + esc(safetyShort()) + "</div>" +
        "</div>" +
        '<div class="oly-station-list" id="olStationList">' + cards + "</div>" +
        '<div class="oly-foot">每站首次完成 1 枚身体徽章 + 2 XP；不发星、不排名、不比较别人。记录来自你自己数的数，只是运动小实验，不是医疗测量。</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll("[data-start]"), function (b) {
      b.addEventListener("click", function () { sfx("click"); startStation(b.getAttribute("data-start"), false); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-look]"), function (b) {
      b.addEventListener("click", function (e) { if (e && e.stopPropagation) e.stopPropagation(); sfx("click"); lookOnly(b.getAttribute("data-look")); });
    });
    bindExplain(view, null);
  }

  /* ---------- 渲染：先猜 ---------- */
  function paintPredict(view) {
    var st = active, p = predictOf(st);
    var opts = p.opts.map(function (o, i) {
      var picked = run.predictSelected === i;
      var cls = "oly-opt" + (picked ? " is-picked" : "");
      return '<button type="button" class="' + cls + '" data-pred="' + i + '" aria-pressed="' + (picked ? "true" : "false") + '">' + esc(o.text || ("选项 " + (i + 1))) + "</button>";
    }).join("");
    view.innerHTML =
      '<div class="view oly-view" id="olRoot">' +
        stationHeaderHTML(st, '<button type="button" class="oly-look-btn" id="olLookBtn">' + ic("eye", "👀") + ' 只看看</button>') +
        stepperHTML(0) +
        '<div class="oly-card oly-intro-card">' +
          '<div class="oly-intro-title">' + esc((st.icon || "") + " " + (st.name || "")) + '<span class="oly-ability">' + esc(st.ability || "") + "</span></div>" +
          '<div class="oly-intro-text">' + esc(st.intro || st.subtitle || "") + "</div>" +
        "</div>" +
        /* v172b：先猜页未提交预测前不显示「看原理」，避免动画规律直接泄露预测答案；选任一预测后立即显示 */
        (run.predictSelected != null ? explainRowHTML(st, "olExplainBtn") : "") +
        '<div class="oly-card oly-predict" id="olPredictCard">' +
          '<div class="oly-card-head"><b>' + ic("quiz", "🤔") + ' 先猜一猜</b><span>' + (p.scored ? "选一个你的猜测 · 不判对错" : "估一估 · 没有对错") + "</span></div>" +
          '<div class="oly-prompt" id="olPredictPrompt">' + esc(p.prompt || "先猜一猜结果会怎样？") + "</div>" +
          '<div class="oly-opts" id="olPredOpts">' + opts + "</div>" +
          '<div class="oly-fb' + (run.predictMsg ? " ok" : "") + '" id="olPredFb" role="status">' + esc(run.predictMsg || "") + "</div>" +
          '<div class="oly-action-row"><button type="button" class="oly-main-btn green" id="olStartPhases"' + (run.predictSolved ? "" : " disabled") + ">开始动一动 " + ic("play", "▶") + "</button></div>" +
        "</div>" +
        '<div class="oly-safety-line" id="olPredSafety"><b>🛡️ 安全提示：</b>' + esc(st.safety || "不舒服马上停下来告诉大人；可以扶墙、坐下或放慢速度。") + "</div>" +
        '<div class="oly-foot">接下来会按真实秒数计时；可以随时暂停；今天不想动也可以点右上「只看看」。</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll("[data-pred]"), function (b) {
      b.addEventListener("click", function () { if (b.disabled) return; sfx("click"); predict(b.getAttribute("data-pred")); });
    });
    var startB = view.querySelector("#olStartPhases");
    if (startB) startB.addEventListener("click", function () { if (startB.disabled) return; sfx("click"); startPhases(); });
    var lookB = view.querySelector("#olLookBtn");
    if (lookB) lookB.addEventListener("click", function () { sfx("click"); lookOnly(); });
    var backB = view.querySelector("#olBackList");
    if (backB) backB.addEventListener("click", function () { sfx("click"); backToList(); });
    bindExplain(view, st);
  }

  /* ---------- 渲染：动作/量一量 ---------- */
  function phaseTypeLabel(p) {
    var t = p && p.type;
    if (t === "warmup") return "🤸 热身";
    if (t === "move") return "🏃 动一动";
    if (t === "rest") return "😮‍💨 休息";
    if (t === "relax") return "🧘 放松";
    if (t === "measure") return "📏 量一量";
    return "🏃 动一动";
  }
  function phaseStepIndex(p) { return p && p.measure ? 2 : 1; }
  function defCurrentRaw(d) {
    if (!d) return "";
    var el = $("olIn_" + d.key);
    if (el && el.value !== undefined && el.value !== null && String(el.value) !== "") return el.value;
    if (run && run.values && run.values[d.key] != null && String(run.values[d.key]) !== "") return run.values[d.key];
    return "";
  }
  function measureReadyRun(p) {
    if (!run || !active || !p || !p.measure) return false;
    var defs = phaseMeasures(p);
    if (!defs.length) return false;
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      if (countSecOfMeasure(d) > 0 && countStateOf(d.key) !== "done") return false;
      var r = validateMeasure(active, d.key, run.values[d.key] != null ? run.values[d.key] : "");
      if (!r.ok) return false;
      if (!run.confirms || !run.confirms[d.key]) return false;
    }
    return true;
  }
  function measureReady(p) {
    if (!run || !active || !p || !p.measure) return false;
    var defs = phaseMeasures(p);
    if (!defs.length) return false;
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      if (countSecOfMeasure(d) > 0 && countStateOf(d.key) !== "done") return false;
      var r = validateMeasure(active, d.key, defCurrentRaw(d));
      if (!r.ok) return false;
      if (!run.confirms || !run.confirms[d.key]) return false;
    }
    return true;
  }
  function confirmMeasure(key) {
    if (!run || !active || page !== "phases") return false;
    var p = currentPhase(); if (!p || !p.measure) return false;
    var defs = phaseMeasures(p), d = null;
    for (var i = 0; i < defs.length; i++) if (key == null || defs[i].key === key) { d = defs[i]; break; }
    if (!d) return false;
    if (countSecOfMeasure(d) > 0 && countStateOf(d.key) !== "done") return false;
    var r = validateMeasure(active, d.key, defCurrentRaw(d));
    if (!r.ok) {
      run.phaseMsg = measureReasonText(r.reason, d);
      var msgEl = $("olPhaseMsg"); if (msgEl) { msgEl.textContent = run.phaseMsg; msgEl.className = "oly-fb bad"; }
      syncMeasureState();
      return false;
    }
    if (!run.confirms) run.confirms = {};
    run.confirms[d.key] = true;
    run.values[d.key] = r.value;
    run.phaseMsg = "";
    var msgEl2 = $("olPhaseMsg"); if (msgEl2) { msgEl2.textContent = ""; msgEl2.className = "oly-fb"; }
    syncMeasureState();
    return true;
  }
  function syncMeasureState() {
    var p = currentPhase();
    if (!run || !active || page !== "phases" || !p || !p.measure) return;
    var defs = phaseMeasures(p);
    defs.forEach(function (d) {
      var key = d.key;
      var locked = countSecOfMeasure(d) > 0 && countStateOf(key) !== "done";
      var raw = defCurrentRaw(d);
      var r = validateMeasure(active, key, raw);
      var valid = !locked && r.ok;
      if (!valid && run.confirms) delete run.confirms[key];
      var confirmed = !!(run.confirms && run.confirms[key]);
      var cb = $("olConfirm_" + key);
      if (cb) {
        cb.disabled = !valid || confirmed;
        cb.textContent = confirmed ? "✅ 已确认：这是我自己数/和家人一起数的" : "☐ 这是我自己数/和家人一起数的";
        if (cb.setAttribute) cb.setAttribute("aria-pressed", confirmed ? "true" : "false");
        if (cb.classList && cb.classList.toggle) {
          cb.classList.toggle("is-ready", valid && !confirmed);
          cb.classList.toggle("is-confirmed", confirmed);
        }
      }
      var ch = $("olConfirmHint_" + key);
      if (ch) ch.textContent = locked ? "先完成上面的数数计时，再填数并确认。" : (confirmed ? "已确认～点「记好了，下一步」继续。" : (valid ? "数好啦！点一下上面的确认，再点下一步。" : (raw === "" ? "把数到的数填在框里，再点确认。" : measureReasonText(r.reason, d))));
      var field = null;
      var cbx = $("olCountBox_" + key);
      var inp = $("olIn_" + key);
      if (cbx && cbx.parentNode) field = cbx.parentNode;
      else if (inp && inp.parentNode && inp.parentNode.parentNode) field = inp.parentNode.parentNode;
      if (field && field.classList && field.classList.toggle) field.classList.toggle("is-confirmed", confirmed);
      if (field && field.classList && field.classList.remove && !locked && raw !== "" && !r.ok) { /* keep has-error from input handler */ }
    });
    var nb = $("olMeasureNext");
    if (nb) nb.disabled = !measureReady(p);
  }
  function measureFieldsHTML(defs) {
    return defs.map(function (d) {
      var cur = run.values[d.key] != null ? run.values[d.key] : "";
      var min = d.min != null ? d.min : 0, max = d.max != null ? d.max : 99;
      var csec = countSecOfMeasure(d), cstate = csec > 0 ? countStateOf(d.key) : "none";
      var locked = csec > 0 && cstate !== "done";
      var countHTML = "";
      if (csec > 0) {
        countHTML =
          '<div class="oly-count-box' + (cstate === "running" ? " is-running" : "") + (cstate === "done" ? " is-done" : "") + '" id="olCountBox_' + esc(d.key) + '" data-count-key="' + esc(d.key) + '" data-count-sec="' + csec + '" data-count-state="' + esc(cstate) + '">' +
            '<div class="oly-count-row">' +
              '<div class="oly-ring oly-count-ring' + (cstate === "running" ? " is-running" : "") + '" id="olCountRing_' + esc(d.key) + '" style="background:conic-gradient(#2e9e60 ' + (cstate === "done" ? "0" : "100") + '%, #e8dfca 0)"><div class="oly-ring-in"><span id="olCountText_' + esc(d.key) + '">' + (cstate === "done" ? 0 : csec) + ' 秒</span><small>数一数</small></div></div>' +
              '<div class="oly-count-actions">' +
                '<button type="button" class="oly-main-btn green oly-count-start" id="olCountStart_' + esc(d.key) + '" data-count-start="' + esc(d.key) + '"' + (cstate === "running" || cstate === "done" ? " disabled" : "") + ">" + (cstate === "done" ? "✅ 数完啦" : ("⏱ 开始数 " + csec + " 秒")) + "</button>" +
                '<button type="button" class="oly-main-btn ghost oly-count-reset" id="olCountReset_' + esc(d.key) + '" data-count-reset="' + esc(d.key) + '"' + (cstate === "idle" ? " disabled" : "") + ">🔄 没数清，重测</button>" +
              "</div>" +
            "</div>" +
            '<div class="oly-count-hint" id="olCountHint_' + esc(d.key) + '">' + (cstate === "done" ? "数完啦！把刚刚数到的数填在上面，再点下一步。" : (cstate === "running" ? ("认真数 " + csec + " 秒，到点会自动停；先别填数。") : ("点「⏱ 开始数 " + csec + " 秒」，数完再填上面的数～"))) + "</div>" +
          "</div>";
      }
      return '<div class="oly-measure-field' + (csec > 0 ? " has-count" : "") + (locked ? " is-locked" : "") + (csec > 0 && cstate === "done" ? " is-counted" : "") + '" data-mkey="' + esc(d.key) + '" data-count-sec="' + csec + '">' +
        '<label class="oly-measure-label" for="olIn_' + esc(d.key) + '">' + esc(d.label || d.name || d.key) + " <span>（" + min + "–" + max + " " + esc(d.unit || "次") + "）</span></label>" +
        countHTML +
        '<div class="oly-stepper">' +
          '<button type="button" class="oly-step-btn" data-step="-1" data-key="' + esc(d.key) + '" aria-label="减少 ' + esc(d.label || d.key) + '"' + (locked ? " disabled" : "") + ">−</button>" +
          '<input id="olIn_' + esc(d.key) + '" class="oly-num" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" step="1" value="' + esc(cur) + '" placeholder="?" aria-label="' + esc((d.label || d.key) + "，范围 " + min + " 到 " + max + " " + (d.unit || "次")) + '"' + (locked ? " disabled" : "") + ">" +
          '<button type="button" class="oly-step-btn" data-step="1" data-key="' + esc(d.key) + '" aria-label="增加 ' + esc(d.label || d.key) + '"' + (locked ? " disabled" : "") + ">+</button>" +
        "</div>" +
        '<button type="button" class="oly-confirm-btn' + (run.confirms && run.confirms[d.key] ? " is-confirmed" : "") + '" id="olConfirm_' + esc(d.key) + '" data-confirm="' + esc(d.key) + '" aria-pressed="' + (run.confirms && run.confirms[d.key] ? "true" : "false") + '"' + (run.confirms && run.confirms[d.key] ? "" : " disabled") + ">" + (run.confirms && run.confirms[d.key] ? "✅ 已确认：这是我自己数/和家人一起数的" : "☐ 这是我自己数/和家人一起数的") + "</button>" +
        '<div class="oly-confirm-hint" id="olConfirmHint_' + esc(d.key) + '">把数到的数填在框里，再点确认。</div>' +
        '<div class="oly-measure-desc">' + esc(d.desc || "自己数，家长可以陪数；真实填写就好，不比较。") + "</div>" +
      "</div>";
    }).join("");
  }
  function paintPhases(view) {
    var st = active, ps = phasesList();
    var p = currentPhase();
    if (!p) { enterScience(); return; }
    var step = phaseStepIndex(p);
    var head = stationHeaderHTML(st, '<button type="button" class="oly-look-btn" id="olLookBtn">' + ic("eye", "👀") + ' 只看看</button>');
    var card = "";
    if (p.measure) {
      var defs = phaseMeasures(p);
      card =
        '<div class="oly-card oly-phase-card" id="olPhaseCard" data-phase="measure">' +
          '<div class="oly-phase-head"><span class="oly-phase-badge">' + phaseTypeLabel(p) + '</span><span class="oly-phase-count">第 ' + (run.phaseIdx + 1) + " / " + ps.length + " 步</span></div>" +
          '<div class="oly-phase-name">' + esc(p.name || "量一量") + "</div>" +
          '<div class="oly-phase-desc">' + esc(p.desc || "自己数，家长可以陪数；真实填写就好，不比较。") + "</div>" +
          '<div class="oly-measure-fields" id="olMeasureFields">' + measureFieldsHTML(defs) + "</div>" +
          '<div class="oly-fb' + (run.phaseMsg ? " bad" : "") + '" id="olPhaseMsg" role="status">' + esc(run.phaseMsg || "") + "</div>" +
          '<div class="oly-action-row"><button type="button" class="oly-main-btn green" id="olMeasureNext"' + (measureReadyRun(p) ? "" : " disabled") + '>记好了，下一步 ▶</button></div>' +
        "</div>";
    } else {
      var sec = timedSecOfPhase(p);
      var rem = timerRunning ? Math.max(0, timerEnd - Date.now()) : (run.phaseStarted && run.remainMs > 0 ? run.remainMs : sec * 1000);
      var disp = Math.max(0, Math.ceil(rem / 1000));
      var pct = sec > 0 ? clamp(rem / (sec * 1000) * 100, 0, 100) : 100;
      var btnTxt = timerRunning ? "⏸ 暂停" : (run.phaseStarted ? "▶ 继续" : "▶ 开始");
      card =
        '<div class="oly-card oly-phase-card" id="olPhaseCard" data-phase="' + esc(p.type || "move") + '">' +
          '<div class="oly-phase-head"><span class="oly-phase-badge">' + phaseTypeLabel(p) + '</span><span class="oly-phase-count">第 ' + (run.phaseIdx + 1) + " / " + ps.length + " 步</span></div>" +
          '<div class="oly-phase-name">' + esc(p.name || "动一动") + "</div>" +
          '<div class="oly-phase-desc">' + esc(p.desc || "") + "</div>" +
          '<div class="oly-alt-line"><b>🪑 轻松替代：</b>' + esc(p.alt || "可以扶墙、坐着或放慢速度，换成适合自己的低冲击动作。") + "</div>" +
          '<div class="oly-timer-wrap">' +
            '<div class="oly-ring' + (timerRunning ? " is-running" : "") + '" id="olTimerRing" style="background:conic-gradient(#2e9e60 ' + pct.toFixed(1) + '%, #e8dfca 0)"><div class="oly-ring-in"><span id="olTimerText">' + disp + " 秒</span><small>计时中</small></div></div>" +
            '<button type="button" class="oly-main-btn green" id="olTimerBtn">' + btnTxt + "</button>" +
          "</div>" +
          '<div class="oly-phase-note">' + (sec > 0 ? ("这一项约 " + sec + " 秒，按自己的速度来；可以随时暂停。") : "按自己的速度来；可以暂停。") + "不舒服马上停下来告诉大人。</div>" +
        "</div>";
    }
    view.innerHTML =
      '<div class="view oly-view" id="olRoot">' +
        head + stepperHTML(step) +
        '<div class="oly-safety-line" id="olPhaseSafety"><b>🛡️ 安全：</b>' + esc(st.safety || "不舒服马上停下来告诉大人；可以扶墙、坐姿或踏步替代。") + "</div>" +
        explainRowHTML(st, "olExplainBtn") +
        card +
        '<div class="oly-foot">做完这一段会自动进入下一步；量一量时自己数，家长可以陪数，真实填写就好。</div>' +
      "</div>";
    var backB = view.querySelector("#olBackList"); if (backB) backB.addEventListener("click", function () { sfx("click"); backToList(); });
    var lookB = view.querySelector("#olLookBtn"); if (lookB) lookB.addEventListener("click", function () { sfx("click"); lookOnly(); });
    bindExplain(view, st);
    if (p.measure) {
      Array.prototype.forEach.call(view.querySelectorAll("[data-count-start]"), function (b) {
        b.addEventListener("click", function () {
          if (b.disabled) return;
          sfx("click");
          startCount(b.getAttribute("data-count-start"));
        });
      });
      Array.prototype.forEach.call(view.querySelectorAll("[data-count-reset]"), function (b) {
        b.addEventListener("click", function () {
          if (b.disabled) return;
          sfx("click");
          resetCount(b.getAttribute("data-count-reset"));
        });
      });
      Array.prototype.forEach.call(view.querySelectorAll("[data-confirm]"), function (b) {
        b.addEventListener("click", function () {
          if (b.disabled) return;
          sfx("click");
          confirmMeasure(b.getAttribute("data-confirm"));
        });
      });
      Array.prototype.forEach.call(view.querySelectorAll("[data-step]"), function (b) {
        b.addEventListener("click", function () {
          if (b.disabled) return;
          var key = b.getAttribute("data-key"), delta = int(b.getAttribute("data-step"), 0);
          var def = measureDef(st, key); if (!def) return;
          if (countSecOfMeasure(def) > 0 && countStateOf(key) !== "done") return;
          var inp = $("olIn_" + key);
          var hasVal = inp && inp.value !== "" && inp.value != null;
          var cur = hasVal ? int(inp.value, def.min) : (run.values[key] != null ? int(run.values[key], def.min) : null);
          var nv = (cur == null) ? def.min : clamp(cur + delta, def.min, def.max);
          if (inp) inp.value = String(nv);
          run.values[key] = nv;
          if (run.confirms) delete run.confirms[key];
          run.phaseMsg = "";
          var msgEl = $("olPhaseMsg"); if (msgEl) { msgEl.textContent = ""; msgEl.className = "oly-fb"; }
          var field = b.parentNode && b.parentNode.parentNode;
          if (field && field.classList) field.classList.remove("has-error");
          syncMeasureState();
          sfx("click");
        });
      });
      Array.prototype.forEach.call(view.querySelectorAll(".oly-num"), function (inp) {
        var key0 = String(inp.id || "").replace(/^olIn_/, "");
        var def0 = measureDef(st, key0);
        if (def0) { inp.min = String(def0.min); inp.max = String(def0.max); }
        inp.addEventListener("input", function () {
          var key = String(inp.id || "").replace(/^olIn_/, "");
          var def = measureDef(st, key); if (!def) return;
          var raw = inp.value;
          delete run.values[key];
          if (raw !== "") { var n = Number(raw); if (isFinite(n) && Math.floor(n) === n) run.values[key] = n; }
          if (run.confirms) delete run.confirms[key];
          var r0 = validateMeasure(active, key, raw);
          var msgEl = $("olPhaseMsg");
          if (raw !== "" && !r0.ok) { run.phaseMsg = measureReasonText(r0.reason, def); if (msgEl) { msgEl.textContent = run.phaseMsg; msgEl.className = "oly-fb bad"; } }
          else { run.phaseMsg = ""; if (msgEl) { msgEl.textContent = ""; msgEl.className = "oly-fb"; } }
          var field = inp.parentNode && inp.parentNode.parentNode;
          if (field && field.classList) field.classList.remove("has-error");
          syncMeasureState();
        });
      });
      var nextB = view.querySelector("#olMeasureNext");
      if (nextB) nextB.addEventListener("click", function () { if (nextB.disabled) return; sfx("click"); commitMeasurePhase(); });
      updateCountDom();
    } else {
      var tbtn = view.querySelector("#olTimerBtn");
      if (tbtn) tbtn.addEventListener("click", function () {
        if (timerRunning) pauseTimer();
        else if (run.phaseStarted) resumeTimer();
        else startTimerForCurrent();
      });
      updateTimerDom();
    }
  }

  /* ---------- 先猜与实验对照（只展示，不扣分） ---------- */
  function predictCompareInfo() {
    if (!run || !active || run.lookOnly) return null;
    var p = predictOf(active);
    var idx = run.predictSelected;
    if (idx == null || idx < 0 || !p.opts[idx]) return null;
    var chosen = p.opts[idx].text || "";
    var v = run.values || {};
    var finding = "", unscored = !p.scored, align = null;
    if (active.id === "warmup" || active.id === "relax") {
      var b = Number(v.breath);
      if (v.breath != null && isFinite(b) && b >= 0) {
        if (active.id === "warmup") finding = "踏步后 15 秒呼吸 " + b + " 次，约 " + (b * 4) + " 次/分；动起来身体需要更多氧气，呼吸会变快。";
        else finding = "放松后 15 秒呼吸 " + b + " 次，约 " + (b * 4) + " 次/分；慢走、拉伸和慢呼吸帮身体慢慢平静下来。";
      }
    } else if (active.id === "heart") {
      var p1 = Number(v.pulse1), p2 = Number(v.pulse2);
      if (v.pulse1 != null && v.pulse2 != null && isFinite(p1) && isFinite(p2)) {
        if (p1 > p2) finding = "运动后 10 秒脉搏 " + p1 + " 次，休息后 " + p2 + " 次：运动后跳得更快，休息后慢慢回落。";
        else if (p1 === p2) finding = "运动后和休息后的 10 秒脉搏都是 " + p1 + " 次；每个人恢复速度不同，只和上次的自己比。";
        else finding = "运动后 10 秒脉搏 " + p1 + " 次，休息后 " + p2 + " 次；这次休息后还没完全回落，身体有时会这样。";
      }
    } else if (active.id === "balance") {
      var l = Number(v.left), r = Number(v.right);
      if (v.left != null && v.right != null && isFinite(l) && isFinite(r)) finding = "左脚摇晃 " + l + " 次、右脚 " + r + " 次；看着固定的点、手臂自然张开更容易站稳，左右不一样很正常。";
    } else if (active.id === "pace") {
      var c = Number(v.count);
      if (v.count != null && isFinite(c)) {
        var est = p.opts[idx], diffTxt = "";
        if (est.min != null && est.max != null) {
          if (c < est.min) diffTxt = "，比估算范围少 " + (est.min - c) + " 下";
          else if (c > est.max) diffTxt = "，比估算范围多 " + (c - est.max) + " 下";
          else diffTxt = "，正好在估算范围内";
        }
        finding = "实际 20 秒做了 " + c + " 下（每 10 秒约 " + Math.round(c / 2) + " 下），你估的是「" + chosen + "」" + diffTxt + "。";
        return { chosen: chosen, finding: finding, unscored: true, align: null };
      }
    }
    if (!finding) finding = p.explain || "做完实验，再看看科学卡吧。";
    if (!unscored) align = (p.opts[idx].ok === true) ? "same" : "diff";
    return { chosen: chosen, finding: finding, unscored: unscored, align: align };
  }

  /* ---------- 渲染：科学卡 + 测验 ---------- */
  function paintScience(view) {
    var st = active, q = run.quiz || quizOf(st, run.lookOnly ? null : mergedInputs());
    if (!run.quiz) run.quiz = q;
    var sci = (st && st.science) || {};
    var points = Array.isArray(sci.points) ? sci.points : [];
    var look = !!run.lookOnly;
    var lines = (!look && run.summary && Array.isArray(run.summary.lines)) ? run.summary.lines : [];
    var pcmp = (!look) ? predictCompareInfo() : null;
    var pcmpHTML = "";
    if (pcmp) {
      var note = pcmp.unscored ? "估高估低都没有关系；只和上次的自己比。" : (pcmp.align === "same" ? "和你猜的一样！先猜再验证，猜对了很开心。" : "和你猜的不一样也没关系，科学家也常常先猜错，再做实验找答案。");
      pcmpHTML = '<div class="oly-predict-compare" id="olPredictCompare">' +
        '<div class="oly-pc-title">🔁 先猜和实验对照</div>' +
        '<div class="oly-pc-line">你刚才' + (pcmp.unscored ? "估" : "猜") + '的是「' + esc(pcmp.chosen) + "」。</div>" +
        '<div class="oly-pc-line"><b>实验发现：</b>' + esc(pcmp.finding) + "</div>" +
        '<div class="oly-pc-note">' + esc(note) + "</div>" +
      "</div>";
    }
    var rightHTML = look ? '<span class="oly-look-tag">' + ic("eye", "👀") + ' 只看看</span>' : '<button type="button" class="oly-look-btn" id="olLookBtn">' + ic("eye", "👀") + ' 只看看</button>';
    var opts = q ? q.opts.map(function (o, i) {
      var pickedWrong = run.quizPicked.indexOf(i) !== -1;
      var solvedRight = run.quizSolved && o.ok;
      var cls = "oly-opt" + (pickedWrong ? " is-wrong" : "") + (solvedRight ? " is-right" : "");
      var dis = run.quizSolved || pickedWrong;
      return '<button type="button" class="' + cls + '" data-quiz="' + i + '"' + (dis ? " disabled" : "") + ">" + esc(o.text || ("选项 " + (i + 1))) + "</button>";
    }).join("") : "";
    var quizHTML = q ? (
      '<div class="oly-card oly-quiz" id="olQuizCard">' +
        '<div class="oly-card-head"><b>🧪 科学小测验</b><span>答错可以重试，不扣分</span></div>' +
        '<div class="oly-prompt" id="olQuizPrompt">' + esc(q.prompt || "") + "</div>" +
        '<div class="oly-opts" id="olQuizOpts">' + opts + "</div>" +
        '<div class="oly-fb' + (run.quizMsg ? (run.quizSolved ? " ok" : " bad") : "") + '" id="olQuizFb" role="status">' + esc(run.quizMsg || "") + "</div>" +
      "</div>"
    ) : "";
    var finishHTML = "";
    if (look) {
      finishHTML =
        '<div class="oly-card oly-look-box">' +
          '<div class="oly-look-title">' + ic("eye", "👀") + ' 只看看模式</div>' +
          '<div class="oly-look-text">这次没有做动作和测量，所以不记录完成、不发徽章和 XP，也不算失败。想试的时候随时可以开始。</div>' +
          '<div class="oly-action-row"><button type="button" class="oly-main-btn green" id="olLookStart">我想动一动，开始这一站 ' + ic("play", "▶") + '</button><button type="button" class="oly-main-btn ghost" id="olLookBack">' + ic("arrowLeft", "←") + ' 任务列表</button></div>' +
        "</div>";
    } else if (run.quizSolved) {
      finishHTML =
        '<div class="oly-card oly-finish-card" id="olFinishBox">' +
          '<div class="oly-finish-title">✅ 科学题答对啦！</div>' +
          '<div class="oly-finish-text">首次完成可得 1 枚身体徽章 + 2 XP（不发星）；' + (run.quizFirstOk ? "第一次就答对了" : "再试了一次答对，也很棒") + "。</div>" +
          '<div class="oly-action-row"><button type="button" class="oly-main-btn green" id="olFinish">完成并记录这一站 ▶</button></div>' +
        "</div>";
    } else if (q) {
      finishHTML = '<div class="oly-foot">先答对上面的 1 道小测验，就能领取身体徽章并记录这一站～</div>';
    }
    view.innerHTML =
      '<div class="view oly-view" id="olRoot">' +
        stationHeaderHTML(st, rightHTML) + stepperHTML(3) +
        (look ? '<div class="oly-look-banner">' + ic("eye", "👀") + ' 只看看：不记录完成、不发徽章/XP，也不算失败；看看科学卡和小测验吧。</div>' : "") +
        (!look ? '<div class="oly-card oly-science" id="olScienceCard"><div class="oly-card-head"><b>' + ic("bulb", "🔬") + ' 看发现 · 我的小实验</b><span>' + esc((st.icon || "") + " " + (st.name || "")) + " · " + esc(st.ability || "") + "</span></div>" :
          '<div class="oly-card oly-science" id="olScienceCard"><div class="oly-card-head"><b>' + ic("bulb", "🔬") + ' 科学卡</b><span>' + esc((st.icon || "") + " " + (st.name || "")) + " · " + esc(st.ability || "") + "</span></div>") +
          (!look && lines.length ? '<div class="oly-summary-lines" id="olSummaryLines">' + lines.map(function (ln) { return "<div>• " + esc(ln) + "</div>"; }).join("") + "</div>" : "") +
          pcmpHTML +
          (look ? '<div class="oly-empty">只看看模式没有做动作和测量，所以这里不显示你的实测对比；下面直接看科学卡和题目。</div>' : "") +
          (sci.title ? '<div class="oly-sci-title">' + esc(sci.title) + "</div>" : "") +
          (points.length ? '<ul class="oly-sci-points">' + points.map(function (pt) { return "<li>" + esc(pt) + "</li>"; }).join("") + "</ul>" : "") +
        "</div>" +
        explainRowHTML(st, "olExplainBtn") +
        quizHTML + finishHTML +
        '<div class="oly-foot">' + esc(st.parentSummary || "记录来自自报数据，只和上次的自己比；不是医疗测量。") + "</div>" +
      "</div>";
    var backB = view.querySelector("#olBackList"); if (backB) backB.addEventListener("click", function () { sfx("click"); backToList(); });
    var lookB = view.querySelector("#olLookBtn"); if (lookB) lookB.addEventListener("click", function () { sfx("click"); lookOnly(); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-quiz]"), function (b) {
      b.addEventListener("click", function () { if (b.disabled) return; sfx("click"); answerQuiz(b.getAttribute("data-quiz")); });
    });
    var fin = view.querySelector("#olFinish");
    if (fin) fin.addEventListener("click", function () { if (fin.disabled) return; sfx("click"); finishStation(); });
    var ls = view.querySelector("#olLookStart");
    if (ls) ls.addEventListener("click", function () { sfx("click"); if (active) startStation(active.id, false); });
    var lb = view.querySelector("#olLookBack");
    if (lb) lb.addEventListener("click", function () { sfx("click"); backToList(); });
    bindExplain(view, st);
  }

  /* ---------- 渲染：结算 ---------- */
  function paintSummary(view) {
    var st = active, r = run;
    var badge = r.badge || st.badge || { icon: "🏅", name: (st.name || "") + "徽章" };
    var lines = (r.record && Array.isArray(r.record.summary)) ? r.record.summary : [];
    var prev = r.previous;
    var xpLine = r.firstClear ? ("首次完成 +" + int(r.xpAwarded, 0) + " XP（已记入伙伴成长）") : "再次完成 · 不重复发 XP；只和上次的自己比";
    var prevLine = prev ? ("上次记录：" + recordText(prev)) : "这是你第一次完成这一站～";
    view.innerHTML =
      '<div class="view oly-view" id="olRoot">' +
        stationHeaderHTML(st, '<span class="oly-done-tag">✅ 已完成</span>') + stepperHTML(4) +
        '<div class="oly-card oly-summary" id="olSummary">' +
          '<div class="oly-sum-ico" aria-hidden="true">' + esc(badge.icon || st.icon || "🏅") + "</div>" +
          '<div class="oly-sum-title">🎉 完成「' + esc(st.name || "") + "」啦！</div>" +
          '<div class="oly-sum-badge">获得身体徽章：' + esc((badge.icon || "🏅") + " " + (badge.name || "")) + "</div>" +
          '<div class="oly-sum-xp">' + esc(xpLine) + "</div>" +
          (lines.length ? '<div class="oly-sum-lines">' + lines.map(function (ln) { return "<div>• " + esc(ln) + "</div>"; }).join("") + "</div>" : "") +
          '<div class="oly-sum-prev">' + esc(prevLine) + "</div>" +
          '<div class="oly-action-row oly-sum-btns"><button type="button" class="oly-main-btn green" id="olReplay">🔁 再练一次</button><button type="button" class="oly-main-btn ghost" id="olSummaryBack">← 任务列表</button></div>' +
          '<div class="oly-foot">' + esc(st.parentSummary || "记录只保存在这台设备上；自报数据不是医疗测量，只用来帮你观察自己。") + "</div>" +
        "</div>" +
      "</div>";
    var backB = view.querySelector("#olBackList"); if (backB) backB.addEventListener("click", function () { sfx("click"); backToList(); });
    var rep = view.querySelector("#olReplay"); if (rep) rep.addEventListener("click", function () { sfx("click"); if (active) startStation(active.id, false); });
    var sb = view.querySelector("#olSummaryBack"); if (sb) sb.addEventListener("click", function () { sfx("click"); backToList(); });
  }

  /* ---------- 导出 / 调试钩子 ---------- */
  function entryRender() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    stopTimer(); stopCountTimer(true);
    page = "list"; active = null; run = null; timerRemainMs = 0; timerEnd = 0;
    render();
  }
  var API = {
    render: entryRender,
    setApp: setApp,
    exit: function () { try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {} stopAll(); },
    _stations: stationsInfo,
    _state: stateView,
    _start: function (id) { var ok = startStation(id, false); return ok ? stateView() : false; },
    _predict: function (optIdx) { var ok = predict(optIdx); return stateView(); },
    _startPhases: function () { return startPhases(); },
    _skipPhase: function () { var ok = skipPhase(); return ok ? stateView() : false; },
    _measure: function (values, maybeValue) { return measureHook(values, maybeValue); },
    _science: function () { return enterScience(); },
    _answerQuiz: function (optIdx) { var ok = answerQuiz(optIdx); return stateView(); },
    _lookOnly: function (id) { var ok = lookOnly(id); return ok ? stateView() : false; },
    _finishStation: function () { var ok = finishStation(); return ok ? stateView() : false; },
    _back: function () { backToList(); return stateView(); },
    _records: function () { return clone(rec().records) || {}; },
    _badges: badgesHook,
    _isTimerRunning: function () { return !!timerRunning; },
    _pauseTimer: function () { return pauseTimer(); },
    _resumeTimer: function () { return resumeTimer(); },
    _isCountRunning: function () { return !!countRunning; },
    _countInfo: function () { return countInfoView(); },
    _startCount: function (key) { var ok = startCount(key); return ok ? stateView() : false; },
    _resetCount: function (key) { var ok = resetCount(key); return ok ? stateView() : false; },
    _finishCount: function (key) { var ok = finishCount(key); return ok ? stateView() : false; },
    _confirm: function (key) { var ok = confirmMeasure(key); return ok ? stateView() : false; },
    _debug: function () {
      return {
        dataReady: !!Data(), stations: stations().length,
        archive: "state.olympic v2 {v,records,stats,legacy}; old round/right/wrong/seen/milestone -> legacy",
        timerMs: "action timer (phase.sec) + count timer (measure countSec>0) both real seconds via Date.now + setInterval(200ms); cleared on back/render/exit/root missing; no TTS/audio/camera/sensor",
        countTimer: "measure.countSec>0 requires counting countdown done before input/next enabled; values default empty; _skipPhase fast-forwards count timer; reset via data-count-reset",
        confirm: "each measure step requires data-confirm/olConfirm_<key> (aria-pressed) after valid number; _measure/_confirm debug marks confirmed; next disabled until count done + valid + confirmed",
        predict: "先猜只记录不判对错、不是门禁：选任一选项即可开始；科学卡显示 olPredictCompare 对照；无 explain 剧透",
        quiz: "科学卡用本次 values 调 OlympicData.makeQuiz(station, values)，静态兜底；lookOnly 用静态题",
        badges: "1 physical badge per station (5 total), first clear +2 XP, no stars, no ranking",
        stationIds: stations().map(function (s) { return s.id; })
      };
    }
  };
  if (typeof window !== "undefined") window.Olympic = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
