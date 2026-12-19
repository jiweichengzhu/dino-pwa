/* ===== 编程训练营（v167：迷宫编程 → 主线 4 章 + Bug 实验室）=====
 * 定位：不是刷题，是编程启蒙训练营：
 *   主线训练营：章节地图 → 概念卡 → 排指令 → 逐步执行 → 撞墙看第几步 → 改一块 → 过关
 *   Bug 实验室：给一段坏程序，先试跑看哪一步出问题，再改一块/重排修好
 *   我的发现本：只记录验证过的概念/解法/修复；全过程不发星、不排名、不催不罚。
 * 数据/关卡/Bug 关卡在 window.CodeMazeData（js/codemaze-data.js，v167 后端提供）。
 * 保留：指令块 {c:"fwd"|"left"|"right", n:1..5}、逐步执行（200ms 一格）、暂停/单步/重播、
 *       撞墙保留程序、旧档 codemaze.cleared 迁入 legacy 并映射旧 l1–l6 为已通关。
 * 不调用 grantStars/addStars；XP 仅首次：每关 +3、每章概念徽章 +5、每个 Bug 首次 +2。
 */
(function (root) {
  "use strict";
  var D = (typeof window !== "undefined" && window.DATA) ? window.DATA : {};
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  var DEFAULT_SLOTS = 10;
  var MAX_COUNT = 5;
  var STEP_MS = 200;
  var DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }]; // 东 南 西 北
  var CMD_ICON = { fwd: "⬆", left: "↰", right: "↱" };
  var CMD_LABEL = { fwd: "前进", left: "左转", right: "右转" };

  function setApp(a) { App = a; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
  function int(v, d) { var n = Math.round(Number(v)); return isFinite(n) ? n : (d == null ? 0 : d); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sfx(name) { try { if (typeof window !== "undefined" && window.SFX && window.SFX[name]) window.SFX[name](); } catch (e) {} }
  function toast(msg) { try { if (App && App.toast) App.toast(msg); } catch (e) {} }
  function save() { try { if (S && S.save) S.save(); } catch (e) {} }
  function scrollViewTop() {
    try { var v = $("view"); if (v) v.scrollTop = 0; } catch (e) {}
    try { if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0); } catch (e2) {}
    try { if (typeof document !== "undefined") { if (document.documentElement) document.documentElement.scrollTop = 0; if (document.body) document.body.scrollTop = 0; } } catch (e3) {}
  }
  function showEl(el, on) {
    if (!el) return;
    el.hidden = !on;
    if (on) { if (el.removeAttribute) el.removeAttribute("hidden"); }
    else if (el.setAttribute) el.setAttribute("hidden", "");
  }
  function addXP(n) { if (n > 0 && S && S.addXP) { try { S.addXP(n); } catch (e) {} } }
  function dateStr() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /* ---------- 数据适配（window.CodeMazeData） ---------- */
  function Data() { return (typeof window !== "undefined" && window.CodeMazeData) || (root && root.CodeMazeData) || null; }
  function chapters() {
    var X = Data(); if (!X) return [];
    var list = Array.isArray(X.CHAPTERS) ? X.CHAPTERS.slice() : [];
    if (!list.length && X.CHAPTERS && typeof X.CHAPTERS === "object") {
      Object.keys(X.CHAPTERS).forEach(function (k) { var c = X.CHAPTERS[k]; if (c && typeof c === "object") { if (!c.id) c.id = k; list.push(c); } });
    }
    list.sort(function (a, b) { return (a.order != null ? a.order : 0) - (b.order != null ? b.order : 0); });
    return list;
  }
  function allLevels() {
    var X = Data(); if (!X) return [];
    if (Array.isArray(X.LEVELS)) return X.LEVELS.slice();
    if (X.LEVELS && typeof X.LEVELS === "object") {
      return Object.keys(X.LEVELS).map(function (k) { var l = X.LEVELS[k]; if (l && typeof l === "object" && !l.id) l.id = k; return l; }).filter(Boolean);
    }
    return [];
  }
  function allBugs() {
    var X = Data(); if (!X) return [];
    var arr = X.BUG_LEVELS || X.BUGS || [];
    if (Array.isArray(arr)) return arr.slice();
    if (arr && typeof arr === "object") {
      return Object.keys(arr).map(function (k) { var b = arr[k]; if (b && typeof b === "object" && !b.id) b.id = k; return b; }).filter(Boolean);
    }
    return [];
  }
  function getLevel(id) {
    if (id == null) return null;
    var X = Data();
    if (X && typeof X.getLevel === "function") { try { var l = X.getLevel(id); if (l) return l; } catch (e) {} }
    var list = allLevels();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function getBug(id) {
    if (id == null) return null;
    var X = Data();
    if (X && typeof X.getBug === "function") { try { var b = X.getBug(id); if (b) return b; } catch (e) {} }
    var list = allBugs();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function chapterOf(cid) {
    var chs = chapters();
    for (var i = 0; i < chs.length; i++) if (String(chs[i].id) === String(cid)) return chs[i];
    return null;
  }
  function levelsOfChapter(cid) {
    var X = Data(), ch = chapterOf(cid);
    if (X && typeof X.chapterLevels === "function") { try { var arr = X.chapterLevels(cid); if (Array.isArray(arr) && arr.length) return arr; } catch (e) {} }
    var ids = (ch && Array.isArray(ch.levelIds)) ? ch.levelIds : [];
    var list = allLevels(), out = [];
    if (ids.length) {
      ids.forEach(function (id) { var lv = getLevel(id); if (lv) out.push(lv); });
      return out;
    }
    list.forEach(function (lv) { if (String(lv.chapterId) === String(cid)) out.push(lv); });
    return out;
  }
  function chapterBadgeOf(ch) {
    if (ch && ch.badge && typeof ch.badge === "object") return ch.badge;
    return { id: "badge_" + (ch && ch.id), name: ((ch && ch.name) || "章节") + "概念徽章", icon: "🏅" };
  }
  function bugBadgeOf(bug, idx) {
    if (bug && bug.badge && typeof bug.badge === "object") return bug.badge;
    return { id: "bugbadge_" + (bug && bug.id), name: "修复徽章 " + (idx + 1), icon: "🔧" };
  }
  function slotsOf(lv) {
    var X = Data();
    var lim = (lv && lv.slots) || (X && X.SLOTS) || (X && X.MAX_BLOCKS) || DEFAULT_SLOTS;
    lim = int(lim, DEFAULT_SLOTS);
    return clamp(lim, 8, 12);
  }
  function bandLabel(band) { return band === "mid" ? "中年级" : "低年级"; }
  function cmdIcon(c) { return CMD_ICON[c] || "⬆"; }
  function cmdLabel(c) { return CMD_LABEL[c] || "指令"; }
  function validCmd(c) { return c === "fwd" || c === "left" || c === "right"; }
  function normBlock(c, n) { return { c: validCmd(c) ? c : "fwd", n: clamp(int(n, 1), 1, MAX_COUNT) }; }
  function conceptShortOf(lv) {
    if (!lv) return "";
    var direct = lv.conceptShort || lv.shortConcept || lv.concept;
    if (typeof direct === "string" && direct.trim()) return direct.trim();
    var ch = chapterOf(lv.chapterId);
    if (ch) {
      var cs = ch.conceptShort || ch.shortConcept;
      if (typeof cs === "string" && cs.trim()) return cs.trim();
    }
    var t = String(lv.teach || "").replace(/^\s*【[^】]*】\s*/, "").trim();
    if (!t) return String(lv.hint || lv.name || "").trim();
    var first = t.split(/[。！？!?]/)[0].trim();
    return first || t;
  }
  function focusBlocksOf(bug) {
    if (!bug) return [];
    var f = (bug.focusBlock != null) ? bug.focusBlock : bug.focusBlocks;
    if (f == null) return [];
    var arr = Array.isArray(f) ? f : [f];
    var out = [];
    arr.forEach(function (v) { var n = int(v, -1); if (n >= 0 && out.indexOf(n) === -1) out.push(n); });
    return out;
  }

  /* ---------- 纯引擎：地图解析 / 执行 / BFS ---------- */
  function parseLevel(lv) {
    lv = lv || {};
    var rows = Array.isArray(lv.map) ? lv.map : [];
    var h = rows.length, w = rows.length ? String(rows[0]).length : 0;
    var walls = [], start = null, goal = null;
    for (var y = 0; y < h; y++) {
      walls.push([]);
      var row = String(rows[y] || "");
      for (var x = 0; x < w; x++) {
        var ch = row.charAt(x);
        walls[y][x] = (ch === "#");
        if (ch === "S") start = { x: x, y: y, dir: 0 };
        if (ch === "G") goal = { x: x, y: y };
      }
    }
    if (!start) start = { x: 1, y: 1, dir: 0 };
    if (!goal) goal = { x: w - 2, y: h - 2 };
    return { w: w, h: h, walls: walls, start: start, goal: goal, id: lv.id, name: lv.name, hint: lv.hint || "", teach: lv.teach || "", map: rows };
  }
  function isWall(g, x, y) {
    if (!g || x < 0 || y < 0 || x >= g.w || y >= g.h) return true;
    return !!g.walls[y][x];
  }
  /* 执行一段程序；返回轨迹与结果（纯函数）
     path 每步带 blk(第几条指令)/rep(第几次重复)/n，供逐步动画高亮当前指令 */
  function simulate(g, program) {
    var st = { x: g.start.x, y: g.start.y, dir: g.start.dir || 0 };
    var path = [{ x: st.x, y: st.y, dir: st.dir, blk: -1, rep: 0, n: 0 }];
    var stepNo = 0, failedAt = -1, reason = "", failedBlk = -1;
    program = Array.isArray(program) ? program : [];
    for (var i = 0; i < program.length && failedAt < 0; i++) {
      var blk = program[i] || {};
      var n = clamp(int(blk.n, 1), 1, MAX_COUNT);
      if (blk.c === "left" || blk.c === "right") {
        for (var k = 0; k < n; k++) {
          stepNo++;
          st.dir = (st.dir + (blk.c === "left" ? 3 : 1) + 4) % 4;
          path.push({ x: st.x, y: st.y, dir: st.dir, blk: i, rep: k + 1, n: n });
          if (st.x === g.goal.x && st.y === g.goal.y) {
            return { ok: true, steps: stepNo, path: path, end: { x: st.x, y: st.y, dir: st.dir }, failedAt: -1, failedBlk: -1, reason: "" };
          }
        }
      } else if (blk.c === "fwd") {
        for (var j = 0; j < n; j++) {
          stepNo++;
          var nx = st.x + DIRS[st.dir].x, ny = st.y + DIRS[st.dir].y;
          if (isWall(g, nx, ny)) { failedAt = stepNo; failedBlk = i; reason = "wall"; break; }
          st.x = nx; st.y = ny;
          path.push({ x: st.x, y: st.y, dir: st.dir, blk: i, rep: j + 1, n: n });
          if (st.x === g.goal.x && st.y === g.goal.y) {
            return { ok: true, steps: stepNo, path: path, end: { x: st.x, y: st.y, dir: st.dir }, failedAt: -1, failedBlk: -1, reason: "" };
          }
        }
      }
    }
    var reached = st.x === g.goal.x && st.y === g.goal.y;
    return { ok: reached, steps: stepNo, path: path, end: { x: st.x, y: st.y, dir: st.dir }, failedAt: failedAt, failedBlk: failedBlk, reason: reason };
  }
  /* BFS：状态 = 位置 + 朝向，返回最短单步数（用于验证与最短步说明） */
  function shortestSolution(g) {
    if (!g) return -1;
    var startKey = g.start.x + "," + g.start.y + "," + (g.start.dir || 0);
    var q = [{ x: g.start.x, y: g.start.y, dir: g.start.dir || 0, d: 0 }];
    var seen = {}; seen[startKey] = 1;
    while (q.length) {
      var cur = q.shift();
      if (cur.x === g.goal.x && cur.y === g.goal.y) return cur.d;
      var nx = cur.x + DIRS[cur.dir].x, ny = cur.y + DIRS[cur.dir].y;
      var moves = [];
      if (!isWall(g, nx, ny)) moves.push({ x: nx, y: ny, dir: cur.dir, d: cur.d + 1 });
      moves.push({ x: cur.x, y: cur.y, dir: (cur.dir + 1) % 4, d: cur.d + 1 });
      moves.push({ x: cur.x, y: cur.y, dir: (cur.dir + 3) % 4, d: cur.d + 1 });
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var key = m.x + "," + m.y + "," + m.dir;
        if (seen[key]) continue;
        seen[key] = 1;
        q.push(m);
      }
    }
    return -1;
  }
  function progSig(prog) {
    if (!Array.isArray(prog)) return "";
    return prog.map(function (b) { return (b && b.c || "?") + "x" + clamp(int(b && b.n, 1), 1, MAX_COUNT); }).join(",");
  }
  /* 有效程序：只算走到终点为止实际执行到的块（尾部多余未执行的块不算另一种解法） */
  function effectiveProgram(prog, res) {
    if (!Array.isArray(prog)) return [];
    var path = res && res.path;
    if (path && path.length) {
      var last = path[path.length - 1];
      if (last && last.blk >= 0) return prog.slice(0, last.blk + 1);
    }
    return prog.slice();
  }

  /* ---------- 存档 state.codemaze v2 ---------- */
  function freshRec() {
    return {
      v: 2, chapters: {}, chapterBadges: {}, bugs: {},
      stats: { badges: 0, bugBadges: 0, xp: 0, hints: 0, bugFixes: 0, independentFixes: 0, multiSolutions: 0, attempts: 0, discoveries: [] },
      legacy: null
    };
  }
  function ensureChapter(r, cid) {
    if (!r.chapters || typeof r.chapters !== "object") r.chapters = {};
    var c = r.chapters[cid];
    if (!c || typeof c !== "object") c = r.chapters[cid] = { done: false, levels: {} };
    if (!c.levels || typeof c.levels !== "object") c.levels = {};
    c.done = !!c.done;
    return c;
  }
  function ensureLevelRec(r, cid, lid) {
    var c = ensureChapter(r, cid);
    var p = c.levels[lid];
    if (!p || typeof p !== "object") p = c.levels[lid] = { done: false, clears: 0, bestBlocks: null };
    p.done = !!p.done;
    p.clears = Math.max(0, int(p.clears, 0));
    if (p.bestBlocks != null) { var b = int(p.bestBlocks, 0); p.bestBlocks = b > 0 ? b : null; }
    return p;
  }
  function chapterBadgesCount(r) {
    var chs = chapters(), n = 0;
    chs.forEach(function (ch) { if (r.chapterBadges && r.chapterBadges[ch.id]) n++; });
    return clamp(n, 0, chs.length);
  }
  function fixedBugsCount(r) {
    var bugs = allBugs(), n = 0;
    if (bugs.length) { bugs.forEach(function (b) { if (r.bugs && r.bugs[b.id] && r.bugs[b.id].fixed) n++; }); }
    else { Object.keys(r.bugs || {}).forEach(function (k) { if (r.bugs[k] && r.bugs[k].fixed) n++; }); }
    return n;
  }
  function independentFixesCount(r) {
    var bugs = allBugs(), n = 0;
    if (bugs.length) { bugs.forEach(function (b) { var q = r.bugs && r.bugs[b.id]; if (q && q.fixed && q.independent) n++; }); }
    else { Object.keys(r.bugs || {}).forEach(function (k) { var q = r.bugs[k]; if (q && q.fixed && q.independent) n++; }); }
    return n;
  }
  function rec() {
    var s = S.state || (S.state = {});
    var old = s.codemaze;
    if (!old || typeof old !== "object") { s.codemaze = freshRec(); return s.codemaze; }
    if (old.v !== 2) {
      /* 旧档 v1（cleared 等）完整进 legacy；旧 l1–l6 映射为已通关 done，不补发 XP/星 */
      var legacy = {};
      Object.keys(old).forEach(function (k) { if (["v", "chapters", "chapterBadges", "bugs", "stats", "legacy"].indexOf(k) === -1) legacy[k] = old[k]; });
      if (old.legacy && typeof old.legacy === "object") legacy._old = old.legacy;
      var nw = freshRec(); nw.legacy = legacy; s.codemaze = nw;
      var cleared = (old.cleared && typeof old.cleared === "object") ? old.cleared : {};
      Object.keys(cleared).forEach(function (id) {
        if (!cleared[id]) return;
        var lv = getLevel(id);
        if (lv) { var c = ensureChapter(nw, lv.chapterId); c.levels[lv.id] = { done: true, clears: 1, bestBlocks: null }; }
      });
      return nw;
    }
    if (!old.chapters || typeof old.chapters !== "object") old.chapters = {};
    if (!old.chapterBadges || typeof old.chapterBadges !== "object") old.chapterBadges = {};
    if (!old.bugs || typeof old.bugs !== "object") old.bugs = {};
    if (!old.stats || typeof old.stats !== "object") old.stats = {};
    var st = old.stats;
    ["badges", "bugBadges", "xp", "hints", "bugFixes", "independentFixes", "multiSolutions", "attempts"].forEach(function (k) { st[k] = Math.max(0, int(st[k], 0)); });
    if (!Array.isArray(st.discoveries)) st.discoveries = [];
    if (old.legacy === undefined) old.legacy = null;
    chapters().forEach(function (ch) {
      var c = ensureChapter(old, ch.id);
      c.done = !!c.done;
      levelsOfChapter(ch.id).forEach(function (lv) { ensureLevelRec(old, ch.id, lv.id); });
    });
    Object.keys(old.bugs).forEach(function (id) {
      var b = old.bugs[id];
      if (!b || typeof b !== "object") { delete old.bugs[id]; return; }
      b.fixed = !!b.fixed; b.clears = Math.max(0, int(b.clears, 0)); b.independent = !!b.independent;
      b.hintsUsed = Math.max(0, int(b.hintsUsed, 0)); b.tries = Math.max(0, int(b.tries, 0));
    });
    st.badges = chapterBadgesCount(old);
    st.bugBadges = fixedBugsCount(old);
    st.bugFixes = st.bugBadges;
    st.independentFixes = independentFixesCount(old);
    return old;
  }
  function levelRec(lv) {
    if (!lv) return null;
    var r = rec();
    return ensureLevelRec(r, lv.chapterId, lv.id);
  }
  function chapterDone(cid) {
    var ls = levelsOfChapter(cid);
    if (!ls.length) return false;
    var r = rec(), c = r.chapters[cid];
    for (var i = 0; i < ls.length; i++) if (!(c && c.levels && c.levels[ls[i].id] && c.levels[ls[i].id].done)) return false;
    return true;
  }
  function chapterUnlocked(cid) {
    var chs = chapters(), idx = -1;
    for (var i = 0; i < chs.length; i++) if (String(chs[i].id) === String(cid)) { idx = i; break; }
    if (idx <= 0) return idx === 0;
    for (var j = 0; j < idx; j++) if (!chapterDone(chs[j].id)) return false;
    return true;
  }
  function isLevelUnlocked(lv) {
    if (!lv) return false;
    if (levelRec(lv).done) return true;
    if (!chapterUnlocked(lv.chapterId)) return false;
    var ls = levelsOfChapter(lv.chapterId);
    for (var i = 0; i < ls.length; i++) {
      if (String(ls[i].id) === String(lv.id)) return i === 0 || !!levelRec(ls[i - 1]).done;
    }
    return false;
  }
  function nextLevelAfter(lv) {
    if (!lv) return null;
    var ls = levelsOfChapter(lv.chapterId), idx = -1;
    for (var i = 0; i < ls.length; i++) if (String(ls[i].id) === String(lv.id)) { idx = i; break; }
    if (idx >= 0 && idx + 1 < ls.length) return ls[idx + 1];
    var chs = chapters(), ci = -1;
    for (var c = 0; c < chs.length; c++) if (String(chs[c].id) === String(lv.chapterId)) { ci = c; break; }
    if (ci >= 0 && ci + 1 < chs.length) {
      var nxt = levelsOfChapter(chs[ci + 1].id);
      if (nxt.length && chapterUnlocked(chs[ci + 1].id)) return nxt[0];
    }
    return null;
  }
  function nextBugAfter(bug) {
    var bs = allBugs(), idx = -1;
    for (var i = 0; i < bs.length; i++) if (String(bs[i].id) === String(bug.id)) { idx = i; break; }
    return (idx >= 0 && idx + 1 < bs.length) ? bs[idx + 1] : null;
  }

  /* ---------- 发现本 ---------- */
  function rawDiscovery(key) {
    var X = Data(), L = X && X.DISCOVERY_LINES;
    if (!L) return "";
    if (typeof L === "string") return L;
    if (Array.isArray(L)) {
      for (var i = 0; i < L.length; i++) {
        var it = L[i];
        if (it && typeof it === "object" && (String(it.id) === String(key) || String(it.key) === String(key))) return it.text || it.line || "";
      }
      return "";
    }
    if (typeof L === "object") {
      if (typeof L[key] === "string") return L[key];
      var groups = ["levels", "chapters", "bugs"];
      for (var g = 0; g < groups.length; g++) {
        var grp = L[groups[g]];
        if (Array.isArray(grp)) {
          for (var j = 0; j < grp.length; j++) {
            var e = grp[j];
            if (e && typeof e === "object" && (String(e.id) === String(key) || String(e.key) === String(key))) return e.text || e.line || "";
          }
        } else if (grp && typeof grp === "object" && typeof grp[key] === "string") return grp[key];
      }
      if (L.all && typeof L.all === "object") {
        if (typeof L.all[key] === "string") return L.all[key];
        var grp2 = L.all;
        for (var q = 0; q < groups.length; q++) {
          var gg = grp2[groups[q]];
          if (gg && typeof gg === "object" && typeof gg[key] === "string") return gg[key];
        }
      }
    }
    return "";
  }
  function discoveryForLevel(lv) {
    var line = rawDiscovery(lv.id) || rawDiscovery(lv.chapterId);
    if (line) return line;
    var ch = chapterOf(lv.chapterId);
    if (ch && ch.concept) return ch.concept;
    return lv.hint || ("完成「" + lv.name + "」：把大路线拆成小步骤，再一步一步走。");
  }
  function discoveryForChapter(ch) {
    var line = rawDiscovery(ch.id);
    if (line) return line;
    return ch.concept || ("集齐「" + ch.name + "」：原来编程里的想法可以帮我们想清楚步骤。");
  }
  function discoveryForBug(bug) {
    var line = rawDiscovery(bug.id) || rawDiscovery("bug:" + bug.id);
    if (line) return line;
    return "调试就是：先试跑 → 看第几步出问题 → 改一块 → 再试一次。";
  }
  function hasDiscovery(id) {
    var list = rec().stats.discoveries || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return true;
    return false;
  }
  function addDiscovery(id, kind, text) {
    var r = rec(), list = r.stats.discoveries;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return false;
    list.push({ id: id, kind: kind, text: text || "", date: dateStr() });
    return true;
  }

  /* ---------- 奖励与进度 ---------- */
  function markLevelCleared(lv, res) {
    var r = rec(), cid = lv.chapterId;
    var lr = levelRec(lv);
    var first = !lr.done;
    var eff = effectiveProgram(program, res);
    lr.done = true; lr.clears = Math.max(0, int(lr.clears, 0)) + 1;
    if (lr.bestBlocks == null || eff.length < lr.bestBlocks) lr.bestBlocks = eff.length;
    var xp = 0, chapterBadgeNew = false, chapterDiscovery = "", discovery = "", altNew = false, pending = [];
    var dl = discoveryForLevel(lv);
    if (!hasDiscovery("level:" + lv.id)) { discovery = dl; pending.push({ id: "level:" + lv.id, kind: "level", text: dl }); }
    if (first) {
      xp += 3; r.stats.xp += 3; addXP(3);
    }
    if (chapterDone(cid)) {
      ensureChapter(r, cid).done = true;
      if (!r.chapterBadges[cid]) {
        r.chapterBadges[cid] = true; chapterBadgeNew = true;
        xp += 5; r.stats.xp += 5; addXP(5);
      }
      if (!hasDiscovery("chapter:" + cid)) {
        var ch = chapterOf(cid);
        var cd = discoveryForChapter(ch);
        chapterDiscovery = cd;
        pending.push({ id: "chapter:" + cid, kind: "chapter", text: cd });
      }
    }
    /* 多解：只有验证通过（走到终点）且与参考解不同才记录，不奖励盲目尝试 */
    var sig = progSig(eff);
    var ref = (Array.isArray(lv.plan) && lv.plan.length) ? progSig(lv.plan) : "";
    var isAlt = false;
    if (lv.altPlan && Array.isArray(lv.altPlan) && lv.altPlan.length) {
      if (sig === progSig(lv.altPlan)) isAlt = true;
    }
    if (!isAlt && ref && sig !== ref && sig !== "") isAlt = true;
    if (isAlt) {
      var altText = "在「" + lv.name + "」找到了另一种解法：" + eff.length + " 块指令走了 " + res.steps + " 步到终点。";
      if (addDiscovery("alt:" + lv.id, "alt", altText)) { altNew = true; }
    }
    r.stats.badges = chapterBadgesCount(r);
    r.stats.multiSolutions = r.stats.discoveries.filter(function (d) { return d && d.kind === "alt"; }).length;
    save();
    return { first: first, xp: xp, chapterBadgeNew: chapterBadgeNew, chapterBadge: chapterBadgeOf(chapterOf(cid)), chapterDiscovery: chapterDiscovery, discovery: discovery, altNew: altNew, pending: pending, chapterDiscoveryPending: !!chapterDiscovery };
  }
  function markBugFixed(bug, info) {
    info = info || {};
    var r = rec();
    var br = r.bugs[bug.id];
    if (!br || typeof br !== "object") br = r.bugs[bug.id] = { fixed: false, clears: 0, independent: false, hintsUsed: 0, tries: 0 };
    var first = !br.fixed;
    var hintsUsed = Math.max(0, int(info.hintsUsed, 0));
    var independent = hintsUsed === 0;
    br.fixed = true; br.clears = Math.max(0, int(br.clears, 0)) + 1;
    var xp = 0, discovery = "";
    if (first) {
      br.independent = independent; br.hintsUsed = hintsUsed; br.tries = Math.max(0, int(info.tries, 0));
      xp += 2; r.stats.xp += 2; addXP(2);
      var dl = discoveryForBug(bug);
      if (addDiscovery("bug:" + bug.id, "bug", dl)) discovery = dl;
    }
    r.stats.bugBadges = fixedBugsCount(r);
    r.stats.bugFixes = r.stats.bugBadges;
    r.stats.independentFixes = independentFixesCount(r);
    r.stats.attempts = Math.max(0, int(r.stats.attempts, 0)) + (first ? Math.max(0, int(info.tries, 1)) : 0);
    save();
    return { first: first, xp: xp, independent: independent, hintsUsed: hintsUsed, discovery: discovery };
  }

  /* ---------- 运行态 ---------- */
  var page = "home";          // home | level | bug
  var uiMode = "main";        // main | bug
  var discOpen = false;
  var ctx = null;             // {kind:"level"|"bug", def, g}
  var program = [];
  var selIdx = null;
  var ui = null;              // {hintLevel, result, success, tries}
  var running = false;
  var runTimer = null;
  var exec = null;            // {res, i}

  function slots() { return ctx ? slotsOf(ctx.def) : DEFAULT_SLOTS; }
  function freshUI() { return { hintLevel: 0, result: null, success: null, tries: 0, whyOpen: false, pendingDiscoveries: [], pendingSaved: false }; }
  function hintsFor() {
    if (!ctx) return [];
    var d = ctx.def || {};
    if (Array.isArray(d.hints) && d.hints.length) return d.hints.map(String);
    if (ctx.kind === "level") return [d.hint || "先看看概念卡：程序一条一条按顺序执行；撞墙了就是改那一块的线索。"];
    return [d.failHint || "先试跑一次，看看第几步撞墙或停在哪里，再回头检查那一步的指令。"];
  }

  /* ---------- 渲染：训练营首页 ---------- */
  function render() {
    stop();
    page = "home"; ctx = null; program = []; selIdx = null; ui = null; exec = null; discOpen = false;
    paintHome();
    scrollViewTop();
  }
  function goHome(mode) {
    stop();
    if (mode === "main" || mode === "bug") uiMode = mode;
    page = "home"; ctx = null; program = []; selIdx = null; ui = null; exec = null;
    paintHome();
    scrollViewTop();
  }
  function paintHome() {
    var view = $("view"); if (!view) return;
    var X = Data();
    if (!X || !chapters().length || !allLevels().length) {
      view.innerHTML = '<div class="view cm-view" id="cmRoot"><div class="card cm-fallback"><h2>' + ic("puzzle", "🧩") + ' 编程训练营</h2><div class="sub">训练营内容还没准备好，请稍后再进来看看～</div></div></div>';
      return;
    }
    var r = rec();
    var chs = chapters(), lvs = allLevels(), bgs = allBugs();
    var badges = chapterBadgesCount(r), fixed = fixedBugsCount(r);
    var doneLevels = 0;
    lvs.forEach(function (lv) { if (levelRec(lv).done) doneLevels++; });
    var discoveries = r.stats.discoveries || [];
    var chapterHTML = chs.map(function (ch) {
      var ls = levelsOfChapter(ch.id);
      var unlocked = chapterUnlocked(ch.id);
      var doneCh = chapterDone(ch.id);
      var badge = chapterBadgeOf(ch);
      var badgeOn = !!r.chapterBadges[ch.id];
      var doneInCh = 0; ls.forEach(function (lv) { if (levelRec(lv).done) doneInCh++; });
      var nodes = ls.map(function (lv, i) {
        var lr = levelRec(lv), open = isLevelUnlocked(lv);
        var no = i + 1;
        return '<button type="button" class="cm-level' + (lr.done ? " done" : "") + (open ? "" : " locked") + '" data-lv="' + esc(lv.id) + '"' + (open ? "" : " disabled") + ' aria-label="' + esc((open ? "开始 " : "未解锁 ") + lv.name) + '">' +
          '<b>' + (lr.done ? "✓" : (open ? no : "🔒")) + '</b>' +
          '<span>' + esc(lv.name || lv.id) + '</span>' +
          '<em>' + (lv.band === "mid" ? "中年级" : "低年级") + '</em>' +
          (lr.bestBlocks ? '<small>最少 ' + lr.bestBlocks + ' 块</small>' : '') +
        '</button>';
      }).join("");
      return '<div class="cm-chapter' + (doneCh ? " done" : "") + (unlocked ? "" : " locked") + '" data-chapter="' + esc(ch.id) + '">' +
        '<div class="cm-ch-head">' +
          '<span class="cm-ch-ico" aria-hidden="true">' + esc(ch.icon || "📘") + '</span>' +
          '<div class="cm-ch-info"><b>' + esc(ch.name || ch.id) + '</b><span class="cm-ch-prog">' + doneInCh + " / " + ls.length + " 关" + (unlocked ? "" : " · 🔒 先完成上一章") + '</span></div>' +
          '<span class="cm-ch-badge' + (badgeOn ? " on" : "") + '" title="' + esc(badge.name || "") + '">' + (badgeOn ? esc(badge.icon || "🏅") : "○") + '</span>' +
        '</div>' +
        '<div class="cm-ch-concept">' + ic("bulb", "💡") + ' ' + esc(ch.concept || "") + '</div>' +
        '<div class="cm-ch-badge-line">' + (badgeOn ? "🏅 已获得概念徽章：" : "🏅 概念徽章：") + esc((badge.icon || "🏅") + " " + (badge.name || "")) + "</div>" +
        '<div class="cm-levels">' + nodes + '</div>' +
      '</div>';
    }).join("");
    var bugHTML = bgs.map(function (bug, i) {
      var br = r.bugs[bug.id] || {};
      var badge = bugBadgeOf(bug, i);
      return '<button type="button" class="cm-bug-card' + (br.fixed ? " done" : "") + '" data-bug="' + esc(bug.id) + '" aria-label="' + esc((br.fixed ? "再修一次 " : "去修 Bug ") + bug.name) + '">' +
        '<span class="cm-bug-top"><b>' + esc(bug.icon || "🐞") + " " + esc(bug.name || bug.id) + '</b><span class="cm-bug-badge' + (br.fixed ? " on" : "") + '">' + (br.fixed ? "✅ " + esc(badge.icon || "🔧") : "🔧 待修") + '</span></span>' +
        '<span class="cm-bug-story">' + esc(bug.story || "这段程序有点问题，试跑看看哪里不对。") + '</span>' +
        '<span class="cm-bug-meta">' + (br.fixed ? ("已修好" + (br.independent ? " · 独立修复" : "") + " · 修过 " + (br.clears || 1) + " 次") : "5–8 块指令 · 试跑找错 · 改好就通过") + '</span>' +
      '</button>';
    }).join("");
    var discItems = discoveries.length ? discoveries.slice().reverse().map(function (d) {
      var ico = d.kind === "chapter" ? "🏅" : (d.kind === "bug" ? "🔧" : (d.kind === "alt" ? "🔀" : "💡"));
      return '<div class="cm-disc-item" data-disc-kind="' + esc(d.kind || "level") + '"><span>' + ico + '</span><div>' + esc(d.text || "") + (d.date ? '<small>' + esc(d.date) + '</small>' : '') + '</div></div>';
    }).join("") : '<div class="cm-disc-empty">还没有发现。去主线或 Bug 实验室试试，把验证过的发现记进来。</div>';
    view.innerHTML =
      '<div class="view cm-view" id="cmRoot">' +
        '<div class="cm-hero" id="cmHero">' +
          '<h2>' + ic("puzzle", "🧩") + ' 编程训练营</h2>' +
          '<div class="cm-hero-sub">主线课 · Bug 实验室 · 敢试敢改</div>' +
          '<div class="cm-stats" id="cmStats">' +
            '<span class="cm-stat">' + ic("star", "🏅") + ' 概念徽章 <b>' + badges + "/" + chs.length + '</b></span>' +
            '<span class="cm-stat">' + ic("check", "🔧") + ' 修复徽章 <b>' + fixed + "/" + bgs.length + '</b></span>' +
            '<span class="cm-stat">' + ic("book", "✅") + ' 主线 <b>' + doneLevels + "/" + lvs.length + '</b></span>' +
            '<button type="button" class="cm-disc-btn" id="cmDiscoveriesBtn" aria-expanded="' + (discOpen ? "true" : "false") + '">' + ic("bulb", "📓") + ' 我的发现本 <b>' + discoveries.length + '</b></button>' +
          '</div>' +
        '</div>' +
        '<div class="cm-discoveries" id="cmDiscoveries"' + (discOpen ? "" : " hidden") + '>' +
          '<div class="cm-disc-head"><b>' + ic("bulb", "📓") + ' 我的发现本</b><button type="button" class="cm-mini-btn" id="cmDiscClose">收起</button></div>' +
          '<div class="cm-disc-sub">只记录验证过的发现：概念、不同解法、修好的 Bug。发现 ' + discoveries.length + ' 条。</div>' +
          '<div class="cm-disc-list">' + discItems + '</div>' +
        '</div>' +
        '<div class="cm-mode-tabs" role="tablist">' +
          '<button type="button" class="cm-mode' + (uiMode === "main" ? " on" : "") + '" data-mode="main" role="tab" aria-selected="' + (uiMode === "main" ? "true" : "false") + '">' + ic("book", "📚") + ' 主线训练营</button>' +
          '<button type="button" class="cm-mode' + (uiMode === "bug" ? " on" : "") + '" data-mode="bug" role="tab" aria-selected="' + (uiMode === "bug" ? "true" : "false") + '">' + ic("puzzle", "🔧") + ' Bug 实验室</button>' +
        '</div>' +
        '<div id="cmMainPanel"' + (uiMode === "main" ? "" : " hidden") + '>' +
          '<div class="cm-section-title">' + ic("book", "📚") + ' 主线：4 章 · 一次只学一个新想法</div>' +
          chapterHTML +
        '</div>' +
        '<div id="cmBugPanel"' + (uiMode === "bug" ? "" : " hidden") + '>' +
          '<div class="cm-section-title">' + ic("puzzle", "🔧") + ' Bug 实验室：先试跑，找出第几步出问题，再改一块修好它</div>' +
          '<div class="cm-bug-list" id="cmBugList">' + bugHTML + '</div>' +
        '</div>' +
        '<div class="cm-foot">每关首次通关 +3 XP · 每章集齐概念徽章 +5 XP · 每个 Bug 首次修好 +2 XP + 修复徽章；全程不发星、不排名。发现本只记录验证过的发现，不奖励盲目尝试。</div>' +
      '</div>';

    Array.prototype.forEach.call(view.querySelectorAll("[data-mode]"), function (b) {
      b.addEventListener("click", function () { if (uiMode === b.getAttribute("data-mode")) return; sfx("click"); uiMode = b.getAttribute("data-mode"); paintHome(); scrollViewTop(); });
    });
    var db = view.querySelector("#cmDiscoveriesBtn");
    if (db) db.addEventListener("click", function () { sfx("click"); discOpen = !discOpen; paintHome(); });
    var dc = view.querySelector("#cmDiscClose");
    if (dc) dc.addEventListener("click", function () { sfx("click"); discOpen = false; paintHome(); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-lv]"), function (b) {
      b.addEventListener("click", function () {
        if (b.disabled || (b.hasAttribute && b.hasAttribute("disabled"))) return;
        sfx("click");
        openLevel(b.getAttribute("data-lv"));
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-bug]"), function (b) {
      b.addEventListener("click", function () { sfx("click"); openBug(b.getAttribute("data-bug")); });
    });
  }

  /* ---------- 打开主线关卡 / Bug ---------- */
  function openLevel(id) {
    var lv = getLevel(id); if (!lv) return false;
    if (!isLevelUnlocked(lv)) { toast("先完成前面的关卡吧～"); return false; }
    stop();
    page = "level"; uiMode = "main";
    ctx = { kind: "level", def: lv, g: parseLevel(lv) };
    program = []; selIdx = null; exec = null; running = false;
    ui = freshUI();
    paintPlay();
    scrollViewTop();
    return true;
  }
  function openBug(id) {
    var bug = getBug(id); if (!bug) return false;
    stop();
    page = "bug"; uiMode = "bug";
    ctx = { kind: "bug", def: bug, g: parseLevel(bug) };
    program = (Array.isArray(bug.broken) ? bug.broken : []).map(function (b) { return normBlock(b.c, b.n); });
    selIdx = null; exec = null; running = false;
    ui = freshUI();
    paintPlay();
    scrollViewTop();
    return true;
  }

  /* ---------- 渲染：关卡 / Bug 游戏页 ---------- */
  function paintPlay() {
    var view = $("view"); if (!view || !ctx) return;
    var g = ctx.g, d = ctx.def, isBug = ctx.kind === "bug";
    var ch = isBug ? null : chapterOf(d.chapterId);
    var title = isBug ? ("🔧 " + (d.name || d.id)) : ((ch ? (ch.icon || "📘") + " " + (ch.name || "") + " · " : "") + (d.name || d.id));
    var meta = isBug ? ("Bug 实验室 · 第 " + (allBugs().indexOf(d) + 1) + " / " + allBugs().length + " 个") : ((ch ? (ch.icon || "") + " " + (ch.name || "") : "") + " · " + bandLabel(d.band) + " · " + slots() + " 槽");
    var cells = [];
    for (var y = 0; y < g.h; y++) {
      for (var x = 0; x < g.w; x++) {
        var cls = "cm-cell" + (isWall(g, x, y) ? " wall" : " ground");
        var isGoal = (x === g.goal.x && y === g.goal.y);
        if (isGoal) cls += " goal";
        cells.push('<div class="' + cls + '" data-x="' + x + '" data-y="' + y + '">' + (isGoal ? "🚩" : "") + "</div>");
      }
    }
    view.innerHTML =
      '<div class="view cm-view cm-play" id="cmRoot">' +
        '<div class="cm-top" id="cmTop">' +
          '<button type="button" class="cm-back-btn" id="cmBackHome">' + ic("arrowLeft", "←") + ' ' + (isBug ? "Bug 实验室" : "训练营") + '</button>' +
          '<div class="cm-top-title"><b id="cmLevelName">' + esc(title) + '</b><span id="cmLevelMeta">' + esc(meta) + '</span></div>' +
          '<button type="button" class="cm-hint-btn" id="cmHintBtn">' + ic("bulb", "💡") + ' 提示</button>' +
        '</div>' +
        (isBug
          ? '<div class="cm-story" id="cmStory"><b>🐞 故事：</b>' + esc(d.story || "") + '</div>'
          : '<button type="button" class="cm-teach-card" id="cmTeachCard" aria-expanded="' + (ui && ui.whyOpen ? "true" : "false") + '">' +
              '<span class="cm-teach-head"><span class="cm-teach-label">' + ic("bulb", "💡") + ' 概念卡</span><span class="cm-why-toggle" id="cmWhyToggle">' + (ui && ui.whyOpen ? "收起 ▴" : "为什么？▾") + '</span></span>' +
              '<span class="cm-teach" id="cmTeach"><span class="cm-concept-short" id="cmConceptShort">' + esc(conceptShortOf(d)) + '</span>' +
              '<span class="cm-why-box" id="cmWhyBox"' + (ui && ui.whyOpen ? "" : " hidden") + '>' + esc(d.teach || conceptShortOf(d)) + '</span></span>' +
            '</button>') +
        '<div class="cm-obj-row">' +
          '<div class="cm-objective" id="cmObjective">🎯 ' + (isBug ? "修好这段程序：让恐龙走到 🚩 终点" : "把恐龙从起点带到 🚩 终点") + '</div>' +
        '</div>' +
        '<div class="cm-hint-box" id="cmHintBox" hidden></div>' +
        '<div class="cm-board-wrap"><div class="cm-board" id="cmBoard" style="grid-template-columns:repeat(' + g.w + ',1fr)">' +
          cells.join("") +
          '<div class="cm-dino" id="cmDino">🦕</div>' +
        '</div></div>' +
        '<div class="cm-count" id="cmCount">还没出发 · 放好指令点「' + (isBug ? "试跑" : "出发") + '」或「单步」</div>' +
        '<div class="cm-prog-head">' +
          '<span class="cm-prog-label" id="cmProgLabel">最多 ' + slots() + ' 块 · 点图标改方向/移动 · 点数字改次数×</span>' +
          (isBug ? '<button type="button" class="cm-mini-btn" id="cmRestoreBroken">↩ 恢复原程序</button>' : '') +
        '</div>' +
        '<div class="cm-program" id="cmProgram"></div>' +
        '<div class="cm-blk-tools" id="cmBlkTools" hidden></div>' +
        '<div class="cm-pad" id="cmPad">' +
          '<button type="button" class="btn green" data-cmd="fwd">⬆ 前进</button>' +
          '<button type="button" class="btn ghost" data-cmd="left">↰ 左转</button>' +
          '<button type="button" class="btn ghost" data-cmd="right">↱ 右转</button>' +
        '</div>' +
        '<div class="cm-actions">' +
          '<button type="button" class="btn blue" id="cmRun">' + ic("play", "▶") + ' ' + (isBug ? "试跑" : "出发") + '</button>' +
          '<button type="button" class="btn ghost" id="cmStep">' + ic("step", "⏭") + ' 单步</button>' +
          '<button type="button" class="btn ghost" id="cmReset">' + ic("restart", "↺") + ' 重置</button>' +
          '<button type="button" class="btn ghost" id="cmClear">' + ic("trash", "") + ' 清空</button>' +
        '</div>' +
        '<div class="cm-fb" id="cmFb" role="status"></div>' +
        '<div class="cm-success" id="cmSuccess" hidden></div>' +
      '</div>';
    paintMazeDino();
    var back = $("cmBackHome");
    if (back) back.addEventListener("click", function () { sfx("click"); goHome(isBug ? "bug" : "main"); });
    var hintB = $("cmHintBtn");
    if (hintB) hintB.addEventListener("click", function () { sfx("click"); useHint(); });
    var teachB = $("cmTeachCard");
    if (teachB) teachB.addEventListener("click", function () {
      if (!ui) return;
      ui.whyOpen = !ui.whyOpen;
      var wb = $("cmWhyBox"); showEl(wb, !!ui.whyOpen);
      var wt = $("cmWhyToggle"); if (wt) wt.textContent = ui.whyOpen ? "收起 ▴" : "为什么？▾";
      if (teachB.setAttribute) teachB.setAttribute("aria-expanded", ui.whyOpen ? "true" : "false");
      sfx("click");
    });
    Array.prototype.forEach.call(view.querySelectorAll(".cm-pad [data-cmd]"), function (b) {
      b.addEventListener("click", function () { sfx("click"); addCmd(b.getAttribute("data-cmd")); });
    });
    var runB = $("cmRun");
    if (runB) runB.addEventListener("click", function () { if (running) pause(); else run(); });
    var stepB = $("cmStep");
    if (stepB) stepB.addEventListener("click", function () { stepOnce(); });
    var resetB = $("cmReset");
    if (resetB) resetB.addEventListener("click", function () { resetRun("已回到起点，程序还在，可以改一改再出发。"); });
    var clearB = $("cmClear");
    if (clearB) clearB.addEventListener("click", function () {
      if (running) stop();
      program = []; selIdx = null; exec = null;
      if (ui) { ui.success = null; ui.result = null; }
      drawProgram(); drawBlkTools(); hideSuccess(); resetRun(""); setFb("程序清空了，重新排几块吧", ""); paintDinoOnly();
    });
    var restoreB = $("cmRestoreBroken");
    if (restoreB) restoreB.addEventListener("click", function () {
      if (!ctx || ctx.kind !== "bug") return;
      program = (Array.isArray(ctx.def.broken) ? ctx.def.broken : []).map(function (b) { return normBlock(b.c, b.n); });
      selIdx = null; exec = null;
      if (ui) { ui.success = null; ui.result = null; }
      drawProgram(); drawBlkTools(); hideSuccess(); resetRun("");
      setFb("已恢复原来的程序，再试跑看看吧", "");
    });
    drawProgram();
    drawBlkTools();
    renderHintBox();
    resetRun("");
    paintDinoAtStart();
  }

  function paintDinoAtStart() {
    if (!ctx) return;
    placeDino(ctx.g.start.x, ctx.g.start.y, ctx.g.start.dir || 0);
  }
  function paintDinoOnly() { paintDinoAtStart(); }

  /* ---------- 指令块渲染与编辑 ---------- */
  function drawProgram() {
    var host = $("cmProgram"); if (!host) return;
    if (!program.length) {
      host.innerHTML = '<span class="cm-empty">' + (ctx && ctx.kind === "bug" ? "程序空空的 · 点下面按钮加指令，或点「↩ 恢复原程序」" : "还没放指令 · 点下面的按钮开始") + "</span>";
      return;
    }
    host.innerHTML = program.map(function (b, i) {
      return '<span class="cm-blk' + (selIdx === i ? " sel" : "") + '" data-i="' + i + '">' +
        '<button type="button" class="cm-c" data-sel="' + i + '" aria-label="第 ' + (i + 1) + ' 块：' + cmdLabel(b.c) + '，点一下选中修改">' + cmdIcon(b.c) + '</button>' +
        '<button type="button" class="cm-n" data-n="' + i + '" aria-label="重复次数 ' + b.n + ' 次，点一下加一">' + b.n + '×</button>' +
        '<button type="button" class="cm-x" data-x="' + i + '" aria-label="删除第 ' + (i + 1) + ' 块指令">' + ic("close", "✕") + '</button>' +
      '</span>';
    }).join("");
    Array.prototype.forEach.call(host.querySelectorAll(".cm-c"), function (b) {
      b.addEventListener("click", function () {
        if (running) pause();
        selectBlock(int(b.getAttribute("data-sel"), -1));
        sfx("click");
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll(".cm-n"), function (b) {
      b.addEventListener("click", function () {
        if (running) pause();
        var i = int(b.getAttribute("data-n"), -1);
        if (!program[i]) return;
        var nn = program[i].n >= MAX_COUNT ? 1 : program[i].n + 1;
        setBlock(i, program[i].c, nn);
        sfx("click");
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll(".cm-x"), function (b) {
      b.addEventListener("click", function () {
        if (running) pause();
        delBlock(int(b.getAttribute("data-x"), -1));
        sfx("click");
      });
    });
    applyFocusMarks();
  }
  function syncPadVisibility() {
    var sel = !!(ctx && selIdx != null && program[selIdx]);
    var pad = $("cmPad");
    if (pad) showEl(pad, !sel);
  }
  function applyFocusMarks() {
    var host = $("cmProgram"); if (!host) return;
    var show = !!(ctx && ctx.kind === "bug" && ui && ui.hintLevel >= 2);
    var fb = show ? focusBlocksOf(ctx.def) : [];
    Array.prototype.forEach.call(host.querySelectorAll(".cm-blk"), function (el) {
      var i = int(el.getAttribute("data-i"), -1);
      if (el.classList && el.classList.toggle) el.classList.toggle("focus", fb.indexOf(i) !== -1);
    });
  }
  function selectBlock(i) {
    if (!program[i]) { selIdx = null; } else { selIdx = (selIdx === i ? null : i); }
    drawProgram(); drawBlkTools();
  }
  function drawBlkTools() {
    var host = $("cmBlkTools"); if (!host) return;
    syncPadVisibility();
    if (selIdx == null || !program[selIdx] || !ctx) { showEl(host, false); host.innerHTML = ""; return; }
    var b = program[selIdx];
    showEl(host, true);
    host.innerHTML =
      '<div class="cm-tools-head">改第 ' + (selIdx + 1) + ' 块（' + cmdIcon(b.c) + " " + cmdLabel(b.c) + " " + b.n + '×）· 再点图标可收起</div>' +
      '<div class="cm-tools-row">' +
        '<button type="button" class="cm-tool' + (b.c === "fwd" ? " on" : "") + '" data-setcmd="fwd">⬆ 前进</button>' +
        '<button type="button" class="cm-tool' + (b.c === "left" ? " on" : "") + '" data-setcmd="left">↰ 左转</button>' +
        '<button type="button" class="cm-tool' + (b.c === "right" ? " on" : "") + '" data-setcmd="right">↱ 右转</button>' +
        '<button type="button" class="cm-tool" data-mv="-1">◀ 前移</button>' +
        '<button type="button" class="cm-tool" data-mv="1">后移 ▶</button>' +
      '</div>';
    Array.prototype.forEach.call(host.querySelectorAll("[data-setcmd]"), function (btn) {
      btn.addEventListener("click", function () {
        if (selIdx == null || !program[selIdx]) return;
        setBlock(selIdx, btn.getAttribute("data-setcmd"), program[selIdx].n);
        sfx("click");
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-mv]"), function (btn) {
      btn.addEventListener("click", function () {
        if (selIdx == null) return;
        moveBlock(selIdx, int(btn.getAttribute("data-mv"), 0));
        sfx("click");
      });
    });
  }
  function programChanged() {
    stop();
    exec = null;
    if (ui) { ui.success = null; ui.result = null; }
    hideSuccess();
    clearTrail();
    highlightBlk(-1, 0, 0);
    updateCount(-1);
    setRunLabel();
    if (ctx) placeDino(ctx.g.start.x, ctx.g.start.y, ctx.g.start.dir || 0);
    setFb("");
  }
  function addCmd(c, n) {
    if (!ctx) return false;
    if (running) pause();
    if (!validCmd(c)) return false;
    if (program.length >= slots()) {
      setFb("指令块用完了（最多 " + slots() + " 块），删一块或改一改再加吧", "warn");
      return false;
    }
    program.push(normBlock(c, n == null ? 1 : n));
    if (exec) { programChanged(); } else { if (ui) { ui.success = null; ui.result = null; } hideSuccess(); }
    drawProgram();
    if (selIdx != null && selIdx >= program.length) selIdx = null;
    drawBlkTools();
    return true;
  }
  function setBlock(i, c, n) {
    if (!program[i]) return false;
    program[i] = normBlock(c, n == null ? program[i].n : n);
    programChanged();
    drawProgram(); drawBlkTools();
    return true;
  }
  function delBlock(i) {
    if (!program[i]) return false;
    program.splice(i, 1);
    if (selIdx === i) selIdx = null;
    else if (selIdx != null && selIdx > i) selIdx--;
    programChanged();
    drawProgram(); drawBlkTools();
    return true;
  }
  function moveBlock(i, dir) {
    dir = int(dir, -1);
    if (!program[i] || !dir) return false;
    var j = i + (dir > 0 ? 1 : -1);
    if (j < 0 || j >= program.length) return false;
    var tmp = program[i]; program[i] = program[j]; program[j] = tmp;
    selIdx = j;
    programChanged();
    drawProgram(); drawBlkTools();
    return true;
  }

  /* ---------- 提示分两层 ---------- */
  function useHint() {
    if (!ctx || !ui) return false;
    var arr = hintsFor();
    if (ui.hintLevel >= arr.length) {
      setFb("提示已经给完啦，试着自己想一想、改一改～", "warn");
      return false;
    }
    ui.hintLevel++;
    var r = rec();
    r.stats.hints = Math.max(0, int(r.stats.hints, 0)) + 1;
    save();
    renderHintBox();
    applyFocusMarks();
    var btn = $("cmHintBtn");
    if (btn) btn.innerHTML = ic("bulb", "💡") + " 提示 " + Math.min(ui.hintLevel, arr.length) + "/" + arr.length;
    return true;
  }
  function renderHintBox() {
    var box = $("cmHintBox"); if (!box || !ctx || !ui) return;
    var arr = hintsFor();
    var shown = Math.min(ui.hintLevel, arr.length);
    if (!shown) { showEl(box, false); box.innerHTML = ""; }
    else {
      showEl(box, true);
      var hh = arr.slice(0, shown).map(function (t, i) {
        return '<div class="cm-hint-line"><b>' + (i === 0 ? "提示 1 · 先观察" : "提示 2 · 下一步方向") + '：</b>' + esc(t) + '</div>';
      }).join("");
      if (ctx.kind === "bug" && shown >= 2 && ctx.def.focusHint) {
        hh += '<div class="cm-hint-line cm-focus-hint"><b>再看一眼：</b>' + esc(ctx.def.focusHint) + '</div>';
      }
      box.innerHTML = hh;
    }
    var btn = $("cmHintBtn");
    if (btn) btn.innerHTML = shown ? (ic("bulb", "💡") + " 提示 " + shown + "/" + arr.length) : (ic("bulb", "💡") + " 提示");
  }

  /* ---------- 恐龙立绘（沿用旧版抠灰底 / 包围盒裁切 / 懒加载） ---------- */
  var _keyCache = {};
  function keySprite(src, cb) {
    if (_keyCache[src]) { cb(_keyCache[src]); return; }
    var im = new Image();
    im.onload = function () {
      try {
        var w = im.naturalWidth, h = im.naturalHeight;
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        var cx = c.getContext("2d"); cx.drawImage(im, 0, 0);
        var d = cx.getImageData(0, 0, w, h), p = d.data;
        var x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
          var i = (y * w + x) * 4, r = p[i], g = p[i + 1], b = p[i + 2];
          var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (mx - mn < 14 && mn > 140) { p[i + 3] = 0; continue; }
          if (p[i + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        cx.putImageData(d, 0, 0);
        var out = c;
        if (x1 >= x0 && y1 >= y0) {
          var pad = 2;
          x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
          x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
          out = document.createElement("canvas"); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
          out.getContext("2d").drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
        }
        var url = out.toDataURL("image/png");
        _keyCache[src] = url; cb(url);
      } catch (e) { cb(null); }
    };
    im.onerror = function () { cb(null); };
    im.src = src;
  }
  function paintMazeDino() {
    var el = $("cmDino"); if (!el) return;
    var a = S.getActive ? S.getActive() : null;
    var src = (a && window.Dino && Dino.thumb) ? Dino.thumb(a.id, S.shownStage ? S.shownStage(a) : a.stage) : "";
    if (!src) { el.textContent = "🦕"; return; }
    el.innerHTML = '<img src="' + src + '" alt="">';
    var pf = window.Dino && Dino.paintFilterOf ? Dino.paintFilterOf(a.id) : "";
    var pimg = el.querySelector("img"); if (pf && pimg) pimg.style.filter = pf;
    var mr = 0; Object.keys(a.equip || {}).forEach(function (sl) { var it = D.gearById && D.gearById(a.equip[sl]); if (it && it.tier > mr) mr = it.tier; });
    var glow = (mr > 0 && D.RARITIES && D.RARITIES[mr - 1]) ? D.RARITIES[mr - 1].color : "";
    keySprite(src, function (keyed) { if (keyed && pimg.isConnected) { pimg.src = keyed; } if (glow && pimg.isConnected) pimg.style.filter = (pf ? pf + " " : "") + "drop-shadow(0 0 3px " + glow + ")"; });
  }
  if (typeof window !== "undefined") window.addEventListener("dp-sprites", function () { if ($("cmDino")) paintMazeDino(); });

  function placeDino(x, y, dir) {
    var board = $("cmBoard"), dino = $("cmDino");
    if (!board || !dino || !ctx) return;
    var cols = ctx.g.w, rows = ctx.g.h;
    var bw = board.clientWidth || 0, bh = board.clientHeight || 0;
    var cell = (bw - 12 - 2 * (cols - 1)) / cols;
    var cellH = (bh - 12 - 2 * (rows - 1)) / rows;
    var side = Math.max(18, Math.min(cell, cellH) * 0.92);
    if (!bw) side = 18;
    dino.style.width = side + "px";
    dino.style.height = side + "px";
    dino.style.left = ((x + 0.5) / cols * 100) + "%";
    dino.style.top = ((y + 0.5) / rows * 100) + "%";
    if (dino.querySelector("img")) dino.style.transform = "translate(-50%,-50%) scaleX(" + (dir === 3 ? -1 : 1) + ")";
    else dino.style.transform = "translate(-50%,-50%) rotate(" + (dir * 90) + "deg)";
  }

  function setFb(msg, kind) {
    var fb = $("cmFb");
    if (!fb) return;
    fb.textContent = msg || "";
    fb.className = "cm-fb" + (kind ? " " + kind : "");
  }
  function hideSuccess() {
    var s = $("cmSuccess"); if (s) { showEl(s, false); s.innerHTML = ""; }
  }

  /* ---------- 逐步执行器 ---------- */
  function clearTrail() {
    var b = $("cmBoard"); if (!b) return;
    b.querySelectorAll(".cm-cell.trail").forEach(function (c) { c.classList.remove("trail"); });
    b.querySelectorAll(".cm-cell.bump").forEach(function (c) { c.classList.remove("bump"); });
  }
  function markTrail(x, y) {
    var b = $("cmBoard"); if (!b) return;
    var c = b.querySelector('.cm-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (c) c.classList.add("trail");
  }
  function markBump(x, y) {
    var b = $("cmBoard"); if (!b) return;
    var c = b.querySelector('.cm-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (c) c.classList.add("bump");
  }
  function highlightBlk(blk, rep, n) {
    var host = $("cmProgram"); if (!host) return;
    host.querySelectorAll(".cm-blk").forEach(function (el) {
      var i = int(el.getAttribute("data-i"), -1);
      el.classList.toggle("active", i === blk);
      el.classList.toggle("done", blk >= 0 && i < blk);
      var badge = el.querySelector(".cm-rep");
      if (i === blk && n > 1) {
        if (!badge) { badge = document.createElement("span"); badge.className = "cm-rep"; el.appendChild(badge); }
        badge.textContent = rep + "/" + n;
      } else if (badge) badge.remove();
    });
  }
  function updateCount(i, total) {
    var el = $("cmCount"); if (!el) return;
    var go = ctx && ctx.kind === "bug" ? "试跑" : "出发";
    if (i < 0) { el.textContent = "还没出发 · 放好指令点「" + go + "」或「单步」"; return; }
    if (i === 0) { el.textContent = "准备出发 · 共 " + total + " 步"; return; }
    el.textContent = "执行中 · 第 " + i + " / " + total + " 步";
  }
  function setRunLabel() {
    var b = $("cmRun"); if (!b) return;
    var go = ctx && ctx.kind === "bug" ? "试跑" : "出发";
    b.innerHTML = running ? (ic("pause", "⏸") + " 暂停") : (exec && exec.i > 0 && exec.i < exec.res.path.length ? (ic("play", "▶") + " 继续") : (ic("play", "▶") + " " + go));
  }
  function beginExec() {
    if (!ctx) return null;
    var res = simulate(ctx.g, program);
    exec = { res: res, i: 1, activeBlk: -1 };
    if (ui) { ui.success = null; ui.result = null; }
    hideSuccess();
    clearTrail();
    markTrail(ctx.g.start.x, ctx.g.start.y);
    placeDino(ctx.g.start.x, ctx.g.start.y, ctx.g.start.dir || 0);
    highlightBlk(-1, 0, 0);
    updateCount(0, Math.max(0, res.path.length - 1));
    return res;
  }
  function applyStep() {
    if (!exec || exec.i >= exec.res.path.length) return false;
    var p = exec.res.path[exec.i];
    exec.i++;
    exec.activeBlk = p.blk;
    placeDino(p.x, p.y, p.dir);
    markTrail(p.x, p.y);
    highlightBlk(p.blk, p.rep, p.n);
    updateCount(exec.i - 1, exec.res.path.length - 1);
    if (window.SFX && SFX.click) sfx("click");
    return exec.i < exec.res.path.length;
  }
  function run() {
    if (!ctx || running) return false;
    if (!program.length) { setFb("先放几块指令吧", "warn"); return false; }
    if (!exec || exec.i >= exec.res.path.length || (ui && ui.success)) beginExec();
    running = true; setRunLabel();
    setFb(ctx.kind === "bug" ? "试跑中：看看恐龙按现在的程序会走到哪里" : "出发！看着恐龙按指令一格一格走");
    function tick() {
      if (!running) return;
      if (!$("cmRoot")) { stop(); return; }
      var more = applyStep();
      if (!more) { running = false; setRunLabel(); finish(exec.res); return; }
      runTimer = setTimeout(tick, STEP_MS);
    }
    runTimer = setTimeout(tick, 120);
    return true;
  }
  function pause() {
    if (!ctx) return false;
    running = false;
    if (runTimer) { clearTimeout(runTimer); runTimer = null; }
    setRunLabel(); setFb("已暂停 · 点「继续」或「单步」");
    return true;
  }
  function stepOnce() {
    if (!ctx) return false;
    if (running) pause();
    if (!program.length) { setFb("先放几块指令吧", "warn"); return false; }
    if (!exec || exec.i >= exec.res.path.length || (ui && ui.success)) { beginExec(); setFb("单步模式：每点一次走一步"); }
    var more = applyStep();
    if (more) setFb("单步 · 第 " + (exec.i - 1) + " / " + (exec.res.path.length - 1) + " 步");
    if (!more) finish(exec.res);
    setRunLabel();
    return true;
  }
  function resetRun(msg) {
    stop();
    exec = null;
    clearTrail();
    if (ctx) placeDino(ctx.g.start.x, ctx.g.start.y, ctx.g.start.dir || 0);
    highlightBlk(-1, 0, 0);
    updateCount(-1);
    setRunLabel();
    setFb(msg || "");
  }
  function replayRun() {
    if (!ctx) return false;
    stop(); exec = null;
    if (ui) { ui.success = null; ui.result = null; }
    hideSuccess(); clearTrail();
    placeDino(ctx.g.start.x, ctx.g.start.y, ctx.g.start.dir || 0);
    highlightBlk(-1, 0, 0); updateCount(-1);
    if (!program.length) { setFb("先放几块指令吧", "warn"); return false; }
    return run();
  }
  function stop() {
    running = false;
    if (runTimer) { clearTimeout(runTimer); runTimer = null; }
    setRunLabel();
  }

  /* ---------- 成功 / 失败处理 ---------- */
  function finish(res) {
    if (!ctx || !ui) return;
    ui.result = res;
    if (res.ok) {
      if (ctx.kind === "level") handleLevelSuccess(res);
      else handleBugSuccess(res);
    } else {
      if (window.SFX) sfx("wrong");
      var last = res.path[res.path.length - 1];
      if (res.failedAt > 0) {
        if (last) { markBump(last.x + DIRS[last.dir].x, last.y + DIRS[last.dir].y); }
        if (ctx.kind === "level") {
          highlightBlk(res.failedBlk, 1, 1);
          setFb("第 " + res.failedAt + " 步撞墙了 —— 就是亮着的这条指令，改改它再试", "warn");
        } else {
          highlightBlk(res.failedBlk, 1, 1);
          var fhint = (typeof ctx.def.failHint === "string" && ctx.def.failHint.trim()) ? ctx.def.failHint.trim() : "撞墙的是亮着的这块，但真正的错可能在前面的转弯方向、步数或顺序——点「💡 提示」看看。";
          setFb("第 " + res.failedAt + " 步撞墙了 —— 亮着的是撞墙的这块；" + fhint, "warn");
        }
      } else {
        highlightBlk(-1, 0, 0);
        if (ctx.kind === "bug") {
          var fh2 = (typeof ctx.def.failHint === "string" && ctx.def.failHint.trim()) ? ctx.def.failHint.trim() : "看看恐龙停在哪儿、还差几步，再检查转弯方向、步数或顺序——点「💡 提示」看看。";
          setFb("指令走完了，还没到终点 —— " + fh2, "warn");
        } else {
          setFb("指令走完了，还没到终点 —— 看看还差哪几步，加一块或改改它再试", "warn");
        }
      }
    }
  }
  function handleLevelSuccess(res) {
    var lv = ctx.def;
    var reward = markLevelCleared(lv, res);
    ui.tries = (ui.tries || 0) + 1;
    ui.pendingDiscoveries = (reward.pending || []).slice();
    ui.pendingSaved = false;
    ui.success = {
      kind: "level", first: reward.first, xp: reward.xp, chapterBadgeNew: reward.chapterBadgeNew,
      chapterBadge: reward.chapterBadge, chapterDiscovery: reward.chapterDiscovery,
      discovery: reward.discovery, altNew: reward.altNew, steps: res.steps, blocks: program.length,
      pendingCount: ui.pendingDiscoveries.length
    };
    if (windowsfx()) sfx("win");
    var msg = "🎉 到终点啦！用了 " + res.steps + " 步";
    if (reward.first) msg += " · 首次通关 +3 XP";
    if (reward.chapterBadgeNew) msg += " · 集齐本章概念徽章 +5 XP";
    if (!reward.first) msg += " · 再练一次（不重复发 XP）";
    setFb(msg, "ok");
    toast("🧩 通关「" + lv.name + "」" + (reward.xp > 0 ? "，+" + reward.xp + " XP" : ""));
    renderSuccessCard();
  }
  function handleBugSuccess(res) {
    var bug = ctx.def;
    ui.tries = (ui.tries || 0) + 1;
    var hintsUsed = ui.hintLevel || 0;
    var reward = markBugFixed(bug, { hintsUsed: hintsUsed, tries: ui.tries });
    var bres = simulate(ctx.g, bug.broken || []);
    var btxt = bres.ok ? "原来的程序其实能走到终点" : (bres.failedAt > 0 ? ("原来的程序在第 " + bres.failedAt + " 步撞墙") : "原来的程序走完还没到终点");
    var review = btxt + "；你把它改好后走了 " + res.steps + " 步到终点。" +
      (reward.independent ? "没有用提示，是你自己找出来的！" : ("用了 " + hintsUsed + " 次提示，找到问题也很棒。"));
    ui.success = { kind: "bug", first: reward.first, xp: reward.xp, independent: reward.independent, hintsUsed: hintsUsed, discovery: reward.discovery, review: review, steps: res.steps, blocks: program.length };
    if (windowsfx()) sfx("win");
    var msg = "🔧 修好啦！用了 " + res.steps + " 步";
    if (reward.first) msg += " · 首次修好 +2 XP + 修复徽章";
    else msg += " · 再修一次（不重复发 XP）";
    setFb(msg, "ok");
    toast("🔧 修好 Bug「" + bug.name + "」" + (reward.xp > 0 ? "，+2 XP" : ""));
    renderSuccessCard();
  }
  function windowsfx() { return typeof window !== "undefined"; }

  function renderSuccessCard() {
    var host = $("cmSuccess"); if (!host || !ui || !ui.success) { if (host) showEl(host, false); return; }
    var s = ui.success;
    if (s.kind === "level") {
      var lv = ctx.def, next = nextLevelAfter(lv);
      var nextOpen = next && isLevelUnlocked(next);
      var pending = (ui && ui.pendingDiscoveries) || [];
      var saved = !!(ui && ui.pendingSaved);
      var discHTML = "";
      if (pending.length) {
        discHTML = '<div class="cm-discover-line" id="cmDiscoveryLine">' +
          '<b>🤔 你发现了什么？</b>' +
          '<div class="cm-discover-text" id="cmDiscoveryText">' + esc(pending.map(function (p) { return p.text; }).join(" ")) + '</div>' +
          '<div class="cm-discover-note" id="cmDiscoveryNote">' + (saved ? "已记进发现本！这是你自己验证过的发现。" : "你也能用自己的话说说看～ 想记下来就点下面的按钮。") + '</div>' +
          '<button type="button" class="cm-save-disc' + (saved ? " saved" : "") + '" id="cmSaveDiscovery" aria-pressed="' + (saved ? "true" : "false") + '"' + (saved ? " disabled" : "") + '>' + (saved ? "✅ 已记进发现本" : "✍️ 记进发现本") + '</button>' +
        '</div>';
      } else if (s.discovery) {
        discHTML = '<div class="cm-discover-line" id="cmDiscoveryLine">' +
          '<b>🤔 你发现了什么？</b>' +
          '<div class="cm-discover-text">' + esc(s.discovery) + '</div>' +
          '<div class="cm-discover-note">你也能用自己的话说说看～（这条发现之前已经记过啦）</div>' +
        '</div>';
      }
      host.innerHTML =
        '<div class="cm-success-card">' +
          '<div class="cm-success-title">🎉 到终点啦！</div>' +
          '<div class="cm-success-line">用了 ' + s.steps + ' 步（' + s.blocks + ' 块指令）' + (s.first ? ' · 首次通关 +3 XP' : ' · 再练一次（不再发 XP）') + '</div>' +
          (s.chapterBadgeNew ? '<div class="cm-success-badge">🏅 集齐本章！获得概念徽章「' + esc((s.chapterBadge.icon || "🏅") + " " + (s.chapterBadge.name || "")) + '」+5 XP</div>' : '') +
          discHTML +
          (s.altNew ? '<div class="cm-discover-line" id="cmAltDiscovery">🔀 你用了不一样的解法！已验证并记进发现本。</div>' : '') +
          '<div class="cm-success-btns">' +
            (lv.altPlan && lv.altPlan.length ? '<button type="button" class="cm-sbtn" id="cmAltPlan">🔀 另一种解法</button>' : '') +
            (nextOpen ? '<button type="button" class="cm-sbtn green" id="cmNextLevel">▶ 下一关：' + esc(next.name) + '</button>' : '') +
            '<button type="button" class="cm-sbtn" id="cmReplay">🔁 再玩一次</button>' +
            '<button type="button" class="cm-sbtn ghost" id="cmBackMap">🗺️ 回训练营</button>' +
          '</div>' +
        '</div>';
    } else {
      var bug = ctx.def, nextBug = nextBugAfter(bug);
      host.innerHTML =
        '<div class="cm-success-card bug">' +
          '<div class="cm-success-title">🔧 修好啦！</div>' +
          '<div class="cm-success-line">用了 ' + s.steps + ' 步（' + s.blocks + ' 块指令）' + (s.first ? ' · 首次修好 +2 XP + 修复徽章' + (s.independent ? ' · 独立修复' : '') : ' · 再修一次（不再发 XP）') + '</div>' +
          '<div class="cm-review" id="cmBugReview"><b>🔍 修复回顾：</b>' + esc(s.review) + '</div>' +
          (s.discovery ? '<div class="cm-discover-line">💡 我的发现：' + esc(s.discovery) + '（已记进发现本）</div>' : '') +
          '<div class="cm-success-btns">' +
            (nextBug ? '<button type="button" class="cm-sbtn green" id="cmNextBug">▶ 下一个 Bug：' + esc(nextBug.name) + '</button>' : '') +
            '<button type="button" class="cm-sbtn" id="cmReplay">🔁 再修一次</button>' +
            '<button type="button" class="cm-sbtn ghost" id="cmBackBug">🧪 回 Bug 实验室</button>' +
          '</div>' +
        '</div>';
    }
    showEl(host, true);
    var saveD = host.querySelector("#cmSaveDiscovery");
    if (saveD) saveD.addEventListener("click", function () { if (saveD.disabled) return; sfx("click"); savePendingDiscovery(); });
    var alt = host.querySelector("#cmAltPlan");
    if (alt) alt.addEventListener("click", function () { sfx("click"); loadAltPlan(); });
    var nx = host.querySelector("#cmNextLevel");
    if (nx) nx.addEventListener("click", function () { sfx("click"); var n = nextLevelAfter(ctx.def); if (n) openLevel(n.id); });
    var nb = host.querySelector("#cmNextBug");
    if (nb) nb.addEventListener("click", function () { sfx("click"); var n = nextBugAfter(ctx.def); if (n) openBug(n.id); });
    var rp = host.querySelector("#cmReplay");
    if (rp) rp.addEventListener("click", function () {
      sfx("click");
      if (ui) { ui.success = null; ui.result = null; ui.pendingDiscoveries = []; ui.pendingSaved = false; }
      hideSuccess(); resetRun("");
      setFb(ctx.kind === "bug" ? "再修一次：程序还在，可以继续改，再试跑。" : "再练一次：程序还在，可以改一改或直接出发。");
    });
    var bm = host.querySelector("#cmBackMap");
    if (bm) bm.addEventListener("click", function () { sfx("click"); goHome("main"); });
    var bb = host.querySelector("#cmBackBug");
    if (bb) bb.addEventListener("click", function () { sfx("click"); goHome("bug"); });
    try { if (host.scrollIntoView) host.scrollIntoView({ block: "center" }); } catch (e) {}
  }
  function savePendingDiscovery() {
    if (!ui || !ui.pendingDiscoveries || !ui.pendingDiscoveries.length || ui.pendingSaved) return false;
    ui.pendingDiscoveries.forEach(function (p) { if (p && p.id) addDiscovery(p.id, p.kind, p.text); });
    ui.pendingSaved = true;
    var r = rec();
    r.stats.multiSolutions = (r.stats.discoveries || []).filter(function (d) { return d && d.kind === "alt"; }).length;
    save();
    var btn = $("cmSaveDiscovery");
    if (btn) {
      btn.disabled = true; btn.textContent = "✅ 已记进发现本";
      if (btn.setAttribute) btn.setAttribute("aria-pressed", "true");
      if (btn.classList) btn.classList.add("saved");
    }
    var note = $("cmDiscoveryNote");
    if (note) note.textContent = "已记进发现本！这是你自己验证过的发现。";
    return true;
  }
  function loadAltPlan() {
    if (!ctx || ctx.kind !== "level" || !ctx.def.altPlan) return false;
    if (running) stop();
    program = ctx.def.altPlan.map(function (b) { return normBlock(b.c, b.n); });
    selIdx = null; exec = null;
    if (ui) { ui.success = null; ui.result = null; ui.pendingDiscoveries = []; ui.pendingSaved = false; }
    hideSuccess(); drawProgram(); drawBlkTools(); resetRun("");
    setFb("这是另一种解法（" + program.length + " 块指令），点「出发」看看它怎么走～", "ok");
    return true;
  }

  /* ---------- 调试 / 测试钩子 ---------- */
  function stateView() {
    var r = rec();
    var arr = ctx ? hintsFor() : [];
    var hl = ui ? Math.max(0, ui.hintLevel || 0) : 0;
    return {
      page: page, mode: uiMode,
      kind: ctx ? ctx.kind : null,
      levelId: ctx && ctx.kind === "level" ? ctx.def.id : null,
      bugId: ctx && ctx.kind === "bug" ? ctx.def.id : null,
      chapterId: ctx && ctx.kind === "level" ? ctx.def.chapterId : null,
      title: ctx ? (ctx.def.name || ctx.def.id) : null,
      program: clone(program) || [],
      selected: selIdx,
      slots: slots(), maxCount: MAX_COUNT,
      running: !!running,
      paused: !running && !!(exec && exec.i > 0 && exec.i < exec.res.path.length),
      steps: exec ? Math.max(0, exec.i - 1) : 0,
      totalSteps: exec ? Math.max(0, exec.res.path.length - 1) : 0,
      result: (ui && ui.result) ? clone(ui.result) : null,
      success: !!(ui && ui.success),
      successInfo: (ui && ui.success) ? clone(ui.success) : null,
      hintLevel: hl, hints: arr.slice(0, hl), hintsTotal: arr.length,
      conceptShort: ctx && ctx.kind === "level" ? conceptShortOf(ctx.def) : null,
      whyOpen: !!(ui && ui.whyOpen),
      focusBlocks: (ctx && ctx.kind === "bug") ? focusBlocksOf(ctx.def) : [],
      focusVisible: !!(ctx && ctx.kind === "bug" && ui && ui.hintLevel >= 2 && focusBlocksOf(ctx.def).length),
      pendingDiscoveries: (ui && ui.pendingDiscoveries) ? clone(ui.pendingDiscoveries) : [],
      discoveryPending: !!(ui && ui.pendingDiscoveries && ui.pendingDiscoveries.length && !ui.pendingSaved),
      discoverySaved: !!(ui && ui.pendingSaved),
      tries: ui ? (ui.tries || 0) : 0,
      chapters: clone(r.chapters) || {}, chapterBadges: clone(r.chapterBadges) || {},
      bugs: clone(r.bugs) || {}, stats: clone(r.stats) || {}, legacy: clone(r.legacy),
      progress: {
        conceptBadges: chapterBadgesCount(r), conceptTotal: chapters().length,
        bugBadges: fixedBugsCount(r), bugTotal: allBugs().length,
        independentFixes: independentFixesCount(r),
        doneLevels: countDoneLevels(r), totalLevels: allLevels().length,
        discoveries: (r.stats.discoveries || []).length
      },
      ok: true
    };
  }
  function countDoneLevels(r) {
    var n = 0;
    allLevels().forEach(function (lv) { if (r.chapters && r.chapters[lv.chapterId] && r.chapters[lv.chapterId].levels && r.chapters[lv.chapterId].levels[lv.id] && r.chapters[lv.chapterId].levels[lv.id].done) n++; });
    return n;
  }
  function chaptersView() {
    return chapters().map(function (ch) {
      var r = rec();
      return {
        id: ch.id, name: ch.name, icon: ch.icon, concept: ch.concept, badge: chapterBadgeOf(ch),
        levelIds: (ch.levelIds || levelsOfChapter(ch.id).map(function (l) { return l.id; })).slice(),
        order: ch.order, done: chapterDone(ch.id), unlocked: chapterUnlocked(ch.id),
        badgeEarned: !!r.chapterBadges[ch.id]
      };
    });
  }
  function levelsView() {
    return allLevels().map(function (lv) {
      var lr = levelRec(lv);
      return {
        id: lv.id, name: lv.name, chapterId: lv.chapterId, band: lv.band, hint: lv.hint, teach: lv.teach,
        hints: Array.isArray(lv.hints) ? lv.hints.slice() : [], map: lv.map ? lv.map.slice() : [],
        hasAltPlan: !!(lv.altPlan && lv.altPlan.length), done: !!lr.done, clears: lr.clears || 0,
        bestBlocks: lr.bestBlocks, unlocked: isLevelUnlocked(lv)
      };
    });
  }
  function bugsView() {
    return allBugs().map(function (bug, i) {
      var r = rec(), br = r.bugs[bug.id] || {};
      return {
        id: bug.id, name: bug.name, story: bug.story, map: bug.map ? bug.map.slice() : [],
        broken: clone(bug.broken) || [], hints: Array.isArray(bug.hints) ? bug.hints.slice() : [],
        fixed: !!br.fixed, clears: br.clears || 0, independent: !!br.independent, hintsUsed: br.hintsUsed || 0,
        badge: bugBadgeOf(bug, i), index: i
      };
    });
  }
  function badgesHook() {
    var r = rec(), chs = chapters(), bgs = allBugs();
    var items = [];
    chs.forEach(function (ch) {
      var b = chapterBadgeOf(ch);
      items.push({ id: ch.id, type: "chapter", name: b.name, icon: b.icon, earned: !!r.chapterBadges[ch.id] });
    });
    bgs.forEach(function (bug, i) {
      var b = bugBadgeOf(bug, i);
      items.push({ id: bug.id, type: "bug", name: b.name, icon: b.icon, earned: !!(r.bugs[bug.id] && r.bugs[bug.id].fixed) });
    });
    var cb = chapterBadgesCount(r), bb = fixedBugsCount(r);
    return { count: cb + bb, total: chs.length + bgs.length, conceptBadges: cb, conceptTotal: chs.length, bugBadges: bb, bugTotal: bgs.length, items: items };
  }

  var API = {
    render: render,
    setApp: setApp,
    stop: stop,
    exit: stop,
    /* 纯引擎（测试/验证用） */
    _parse: parseLevel,
    _simulate: simulate,
    _runProgram: simulate,
    _shortest: shortestSolution,
    _bfs: shortestSolution,
    _slots: DEFAULT_SLOTS,
    _maxCount: MAX_COUNT,
    /* 数据视图 */
    _chapters: chaptersView,
    _levels: levelsView,
    _bugs: bugsView,
    _state: stateView,
    _program: function () { return clone(program) || []; },
    _result: function () { return (ui && ui.result) ? clone(ui.result) : null; },
    _discoveries: function () { return clone(rec().stats.discoveries) || []; },
    _badges: badgesHook,
    _isRunning: function () { return !!running; },
    /* 流程与编辑 */
    _startLevel: function (id) { var ok = openLevel(id); return ok ? stateView() : false; },
    _startBug: function (id) { var ok = openBug(id); return ok ? stateView() : false; },
    _addBlock: function (c, n) { var ok = addCmd(c, n == null ? 1 : n); return ok ? stateView() : false; },
    _setBlock: function (i, c, n) { var ok = setBlock(int(i, -1), c, n); return ok ? stateView() : false; },
    _delBlock: function (i) { var ok = delBlock(int(i, -1)); return ok ? stateView() : false; },
    _moveBlock: function (i, dir) { var ok = moveBlock(int(i, -1), dir == null ? -1 : int(dir, -1)); return ok ? stateView() : false; },
    _run: function () { var ok = run(); return ok ? stateView() : false; },
    _step: function () { var ok = stepOnce(); return ok ? stateView() : false; },
    _pause: function () { var ok = pause(); return ok ? stateView() : false; },
    _replay: function () { var ok = replayRun(); return ok ? stateView() : false; },
    _hint: function () { useHint(); return stateView(); },
    _saveDiscovery: function () { var ok = savePendingDiscovery(); return ok ? stateView() : false; },
    _why: function () {
      if (!ctx || ctx.kind !== "level" || !ui) return false;
      ui.whyOpen = !ui.whyOpen;
      var wb = $("cmWhyBox"); if (wb) showEl(wb, !!ui.whyOpen);
      var wt = $("cmWhyToggle"); if (wt) wt.textContent = ui.whyOpen ? "收起 ▴" : "为什么？▾";
      var tb = $("cmTeachCard"); if (tb && tb.setAttribute) tb.setAttribute("aria-expanded", ui.whyOpen ? "true" : "false");
      return stateView();
    },
    _openLevel: openLevel,
    _openBug: openBug,
    _goHome: goHome,
    _debug: function () {
      return {
        dataReady: !!Data(), chapters: chapters().length, levels: allLevels().length, bugs: allBugs().length,
        stepMs: STEP_MS, slots: DEFAULT_SLOTS, maxCount: MAX_COUNT,
        archive: "state.codemaze v2 {v,chapters,chapterBadges,bugs,stats,legacy}; old cleared -> legacy + l1-l6 mapped done",
        rewards: "level first +3 XP; chapter badge +5 XP; bug first +2 XP; replay 0 XP; no stars",
        timers: "runTimer cleared on stop/render/openLevel/openBug/goHome/exit",
        ux: "concept card short + why fold; bug focusBlock/focusHint highlighted after hint2; pad hidden while block selected; fixed bottom action bar; discovery saved only after #cmSaveDiscovery/_saveDiscovery"
      };
    }
  };
  if (typeof window !== "undefined") window.CodeMaze = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
