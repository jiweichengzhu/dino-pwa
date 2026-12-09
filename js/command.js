/* ===== 指挥官：读懂了，恐龙才听你的（v84）=====
 * 专门治"读完了不知道说了啥"：每道题给一句指令，孩子得先读懂它要干什么，
 * 再用手指决定往哪走 —— 走错、走远、走不动，都能立刻看见。
 *
 * 为什么这样设计（对照现在的问题）：
 *   - 数学好玩是因为"答对马上看得见"；阅读现在是"读完做题给星星"，跟学校作业同构，孩子当然敷衍。
 *   - 这里把阅读变成操作杆：读对了恐龙才会走到水边、才会捡起骨头。反馈在 3 秒内出现。
 *   - 步数是有限的（比最短路线多 2 步）：不能靠乱点试出来，必须先在脑子里读明白再动手指。
 *   - 词汇是受控的、反复出现的（走 / 捡起 / 不要 / 先…再…），像数学题型一样能练出熟练度。
 *
 * 三档：一句指令 → 两句指令（先…再…）→ 别弄错（"不要捡起蛋"这种否定）。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rndOf(x) {
    if (typeof x === "function") return x;
    var n = Number(x);
    if (!isFinite(n) || n <= 0) n = 1;
    return mulberry32(Math.floor(n) % 4294967296);
  }
  function newSeed() { return Math.floor(Math.random() * 2000000000) + 1; }

  var COLS = 6, ROWS = 5;
  var LEVELS = [
    { id: 1, name: "一句指令", sub: "走到水边 / 捡起骨头", count: 6, goals: 1, neg: false },
    { id: 2, name: "两句指令", sub: "先…再…，顺序不能乱", count: 6, goals: 2, neg: false },
    { id: 3, name: "别弄错", sub: "「不要捡起…」也算一条", count: 6, goals: 1, neg: true }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 格子上的东西 ---------- */
  var OBJ = {
    water:  { icon: "💧", word: "水边", reach: true },
    bone:   { icon: "🦴", word: "骨头", pick: true },
    egg:    { icon: "🥚", word: "蛋", pick: true },
    tree:   { icon: "🌳", word: "大树", near: true, block: true },
    rock:   { icon: "🪨", word: "石头", block: true },
    flower: { icon: "🌺", word: "花" }
  };
  var GRASS = ["", "", "🌿"];

  function cellIcon(cell) {
    if (!cell || !cell.obj) return GRASS[cell && cell.g % 3] || "";
    return OBJ[cell.obj] ? OBJ[cell.obj].icon : "";
  }
  function blocked(cell) {
    return !!(cell && cell.obj && OBJ[cell.obj] && OBJ[cell.obj].block);
  }

  function key(x, y) { return x + "," + y; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }

  /* 广度优先：从起点到每一格要走几步（撞不动的树和石头绕开） */
  function distMap(grid, sx, sy) {
    var dist = [], x, y;
    for (y = 0; y < ROWS; y++) { dist.push([]); for (x = 0; x < COLS; x++) dist[y].push(-1); }
    if (!inBoard(sx, sy)) return dist;
    var q = [[sx, sy]], head = 0;
    dist[sy][sx] = 0;
    var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      var cur = q[head++], cx = cur[0], cy = cur[1];
      for (var i = 0; i < 4; i++) {
        var nx = cx + DIRS[i][0], ny = cy + DIRS[i][1];
        if (!inBoard(nx, ny)) continue;
        if (dist[ny][nx] !== -1) continue;
        if (blocked(grid[ny][nx])) continue;
        dist[ny][nx] = dist[cy][cx] + 1;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  /* 走过去的路线（逐格坐标），走不到返回 null */
  function findPath(grid, sx, sy, tx, ty) {
    if (!inBoard(tx, ty) || blocked(grid[ty][tx])) return null;
    if (sx === tx && sy === ty) return [];
    var prev = {}, q = [[sx, sy]], head = 0;
    prev[key(sx, sy)] = null;
    var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      var cur = q[head++], cx = cur[0], cy = cur[1];
      for (var i = 0; i < 4; i++) {
        var nx = cx + DIRS[i][0], ny = cy + DIRS[i][1];
        if (!inBoard(nx, ny) || blocked(grid[ny][nx])) continue;
        if (prev.hasOwnProperty(key(nx, ny))) continue;
        prev[key(nx, ny)] = [cx, cy];
        if (nx === tx && ny === ty) {
          var path = [], k = key(tx, ty);
          while (prev[k]) { path.unshift([Number(k.split(",")[0]), Number(k.split(",")[1])]); k = key(prev[k][0], prev[k][1]); }
          return path;
        }
        q.push([nx, ny]);
      }
    }
    return null;
  }

  /* ---------- 出题 ---------- */
  function emptyGrid() {
    var g = [];
    for (var y = 0; y < ROWS; y++) {
      var row = [];
      for (var x = 0; x < COLS; x++) row.push({ obj: null, g: (x * 7 + y * 3) % 3 });
      g.push(row);
    }
    return g;
  }

  function pickGoalCell(grid, from, minD, maxD, rnd, taken) {
    var d = distMap(grid, from[0], from[1]);
    var pool = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (d[y][x] < minD || d[y][x] > maxD) continue;
        if (taken[key(x, y)]) continue;
        pool.push([x, y]);
      }
    }
    if (!pool.length) {
      // 放宽距离再来一次：小棋盘上不能挑太远
      for (var y2 = 0; y2 < ROWS; y2++) {
        for (var x2 = 0; x2 < COLS; x2++) {
          if (d[y2][x2] < 1 || taken[key(x2, y2)]) continue;
          pool.push([x2, y2]);
        }
      }
    }
    if (!pool.length) return null;
    return pool[Math.floor(rnd() * pool.length) % pool.length];
  }

  function makeQ(level, seed) {
    var L = levelOf(level);
    var rnd = rndOf(seed);
    var grid = emptyGrid();
    var taken = {};
    var dino = null, guard = 0;

    while (!dino && guard++ < 40) {
      var sx = ri(rnd, 0, COLS - 1), sy = ri(rnd, 0, ROWS - 1);
      dino = [sx, sy];
    }
    taken[key(dino[0], dino[1])] = 1;

    var goals = [];
    var prev = dino;
    var usedTypes = {};

    /* 目标物件：一句一个；两句两个；别弄错那一档另加一个"别捡起"的东西 */
    for (var i = 0; i < L.goals; i++) {
      var kindPool = i === 0 ? ["water", "bone", "tree"] : ["water", "bone", "tree", "egg"];
      var objType = null, tries = 0;
      while (!objType && tries++ < 12) {
        var cand = kindPool[Math.floor(rnd() * kindPool.length) % kindPool.length];
        if (!usedTypes[cand]) objType = cand;
      }
      objType = objType || "water";
      usedTypes[objType] = 1;
      var at = pickGoalCell(grid, prev, 2, 4, rnd, taken);
      if (!at) at = pickGoalCell(grid, prev, 1, 99, rnd, taken);
      if (!at) break;
      grid[at[1]][at[0]].obj = objType;
      taken[key(at[0], at[1])] = 1;
      var o = OBJ[objType];
      goals.push({
        kind: o.reach ? "reach" : (o.near ? "near" : "pick"),
        obj: objType, x: at[0], y: at[1], done: false
      });
      prev = at;
    }

    /* 别弄错：放一个不许捡的东西，而且它必须真的能捡（不然这句是空话） */
    var forbid = null;
    if (L.neg) {
      var fType = goals[0] && goals[0].obj === "bone" ? "egg" : "bone";
      var fat = pickGoalCell(grid, dino, 1, 5, rnd, taken);
      if (fat) {
        grid[fat[1]][fat[0]].obj = fType;
        taken[key(fat[0], fat[1])] = 1;
        forbid = { obj: fType, x: fat[0], y: fat[1] };
      }
    }
    /* 干扰物：让人分心，但不影响判定。
     * 注意：大树要是题目里点了名，就不能再放一棵 —— 否则"走到大树旁边"到底去哪棵？
     * 一句指令在棋盘上只能有一个落点。 */
    var treeUsed = false;
    goals.forEach(function (g) { if (g.obj === "tree") treeUsed = true; });
    if (forbid && forbid.obj === "tree") treeUsed = true;
    var deco = [["flower", 2], ["rock", 1]];
    if (!treeUsed) deco.push(["tree", 1]);
    deco.forEach(function (d) {
      for (var k = 0; k < d[1]; k++) {
        var c = pickGoalCell(grid, dino, 1, 99, rnd, taken);
        if (!c) continue;
        grid[c[1]][c[0]].obj = d[0];
        taken[key(c[0], c[1])] = 1;
      }
    });

    /* 最短路线：照"人真的会怎么走"算一遍 —— 目标1走到、目标2再走到，
     * "走到大树旁边"是走到它四格里最近的那一格，然后从那一格接着走。 */
    var total = 0, from = dino;
    goals.forEach(function (g) {
      var best = null, bestCell = null;
      if (g.kind === "near") {
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dd) {
          var nx = g.x + dd[0], ny = g.y + dd[1];
          if (!inBoard(nx, ny)) return;
          var p = findPath(grid, from[0], from[1], nx, ny);
          if (p && (!best || p.length < best.length)) { best = p; bestCell = [nx, ny]; }
        });
      } else {
        best = findPath(grid, from[0], from[1], g.x, g.y);
        bestCell = [g.x, g.y];
      }
      if (best) { total += best.length; from = best.length ? bestCell : from; }
      else { total += 1; from = [g.x, g.y]; }
    });
    total = Math.max(1, total);

    var sentence = sentenceOf(goals, forbid, L);
    return {
      level: L.id, seed: seed, grid: grid, dino: dino, goals: goals, forbid: forbid,
      stepsLimit: total + 2, stepsLeft: total + 2,
      sentence: sentence.html, plain: sentence.plain,
      collected: [], done: false
    };
  }

  function goalText(g) {
    var o = OBJ[g.obj];
    if (g.kind === "reach") return "走到<b>" + o.word + "</b>";
    if (g.kind === "near") return "走到<b>" + o.word + "</b>旁边";
    return "捡起<b>" + o.word + "</b>";
  }
  function sentenceOf(goals, forbid, L) {
    var parts = goals.map(goalText);
    var html, plain;
    if (parts.length >= 2) {
      html = "先" + parts[0] + "，再" + parts[1] + "。";
      plain = "先" + goals[0].kind + goals[1].kind;
    } else {
      html = parts[0] + "。";
      plain = parts[0];
    }
    if (forbid) {
      html = html.replace("。", "") + "，<span class=\"c2-no\">不要</span>捡起<b>" + OBJ[forbid.obj].word + "</b>。";
    }
    return { html: html, plain: plain };
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3;
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.command || typeof s.command !== "object") s.command = {};
    var r = s.command;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    return r;
  }
  function save() { if (S.save) S.save(); }
  function okCount(lv) { return rec().ok[lv] || 0; }
  function masteredCount() {
    var r = rec(), n = 0;
    LEVELS.forEach(function (L) { if ((r.ok[L.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(lv) {
    var r = rec();
    var before = r.ok[lv] || 0;
    if (before >= OK_NEED) return false;
    r.ok[lv] = before + 1;
    save();
    return r.ok[lv] >= OK_NEED;
  }

  /* ---------- 一局 ---------- */
  var live = null;

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, i: 0, right: 0, wrong: 0, firstTry: true, moving: false,
      qs: qs && qs.length ? qs : buildRound(L.id), q: null
    };
    live.q = live.qs[0];
    renderQ();
  }
  function buildRound(levelId) {
    var L = levelOf(levelId), qs = [];
    for (var i = 0; i < L.count; i++) qs.push(makeQ(L.id, newSeed()));
    return qs;
  }

  function render() {
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var done = r.done[L.id] ? "✅ 练过 " + r.done[L.id] + " 轮" : "没练过";
      var n = Math.min(OK_NEED, okCount(L.id));
      var mark = n >= OK_NEED ? '<b style="color:#7be3a9">会了 ✓</b> ' : (n > 0 ? n + "/" + OK_NEED + " " : "");
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + (L.id === 1 ? "👂" : (L.id === 2 ? "👉" : "🚫")) + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>" + esc(L.sub) + "</span></div>" +
        "<u>" + mark + done + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🧭 指挥官</h2>" +
          '<div class="sub">读懂了，恐龙才听你的</div>' +
          '<div class="sub" style="font-size:11px">读懂 <b style="color:var(--gold)">' + r.right + "</b> 次 · 弄错 " + r.wrong + " 次 · 会了 " + masteredCount() + "/" + LEVELS.length + " 档</div>" +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">先读那句话，再点地图 —— 步数刚好够，乱点会走不完</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  /* ---------- 画面 ---------- */
  function boardHTML(q) {
    var out = '<div class="c2-board">';
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var cell = q.grid[y][x];
        var cls = "c2-cell";
        if (blocked(cell)) cls += " is-block";
        if (cell.obj === "water") cls += " is-water";
        if (cell.obj === "bone" || cell.obj === "egg") cls += " is-pick";
        out += '<button class="' + cls + '" data-x="' + x + '" data-y="' + y + '">' +
          '<span class="c2-obj">' + cellIcon(cell) + "</span>" +
          (q.dino[0] === x && q.dino[1] === y ? '<span class="c2-dino">🦕</span>' : "") +
          "</button>";
      }
    }
    return out + "</div>";
  }

  function goalListHTML(q) {
    return '<div class="c2-goals">' + q.goals.map(function (g, i) {
      return '<span class="c2-goal' + (g.done ? " is-done" : (i === firstUndone(q) ? " is-now" : "")) + '">' +
        (g.done ? "✓ " : "") + goalText(g) + "</span>";
    }).join("") + (q.forbid ? '<span class="c2-goal is-no">🚫 别捡' + OBJ[q.forbid.obj].word + "</span>" : "") + "</div>";
  }
  function firstUndone(q) {
    for (var i = 0; i < q.goals.length; i++) if (!q.goals[i].done) return i;
    return -1;
  }

  function renderQ() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var r = rec();
    var here = q.grid[q.dino[1]][q.dino[0]];
    var canPick = here && here.obj && OBJ[here.obj] && OBJ[here.obj].pick;

    var head = '<div class="card pk-head">' +
      '<div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " + live.qs.length + " 题 · " + esc(L.name) + "</div>" +
      '<div class="pk-ask">读一读：这句话要你做什么？</div></div>';

    var sentence = '<div class="card c2-say"><div class="c2-text">' + q.sentence + "</div>" + goalListHTML(q) + "</div>";

    var board = '<div class="card c2-card">' + boardHTML(q) +
      '<div class="c2-foot"><div class="c2-steps">还能走 <b>' + q.stepsLeft + "</b> 步</div>" +
      '<div class="c2-btns">' +
      (canPick ? '<button class="btn green sm" id="c2Pick">🖐️ 捡起</button>' : "") +
      '<button class="btn ghost sm" id="c2Reset">↺ 重来</button>' +
      "</div></div>";

    view.innerHTML = '<div class="view">' + head + sentence + board +
      '<div class="sub" style="font-size:10px;text-align:center">答对 ' + r.right + " · 弄错 " + r.wrong + "</div></div>";

    Array.prototype.forEach.call(view.querySelectorAll(".c2-cell"), function (el) {
      el.addEventListener("click", function () {
        if (live.moving) return;
        tap(parseInt(el.getAttribute("data-x"), 10), parseInt(el.getAttribute("data-y"), 10));
      });
    });
    var pickBtn = view.querySelector("#c2Pick");
    if (pickBtn) pickBtn.addEventListener("click", function () { pick(); });
    var resetBtn = view.querySelector("#c2Reset");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      live.firstTry = false;
      resetBoard();
    });
  }

  function resetBoard() {
    var q = live.q;
    var base = makeQ(q.level, q.seed);
    q.grid = base.grid;
    q.dino = base.dino;
    q.goals = base.goals;
    q.forbid = base.forbid;
    q.stepsLeft = base.stepsLimit;
    q.collected = [];
    renderQ();
  }

  /* ---------- 走一步 ---------- */
  function tap(x, y) {
    var q = live.q;
    if (!inBoard(x, y) || blocked(q.grid[y][x])) {
      if (App) App.toast("那里过不去");
      return;
    }
    var path = findPath(q.grid, q.dino[0], q.dino[1], x, y);
    if (!path) { if (App) App.toast("那边走不过去"); return; }
    if (path.length === 0) return;
    if (path.length > q.stepsLeft) {
      if (window.SFX) SFX.wrong();
      if (App) App.toast("要走 " + path.length + " 步，只剩 " + q.stepsLeft + " 步了 —— 再读一遍那句话");
      return;
    }
    live.moving = true;
    step(q, path, 0);
  }

  function step(q, path, i) {
    if (i >= path.length) {
      live.moving = false;
      checkGoals();
      return;
    }
    q.dino = path[i];
    q.stepsLeft -= 1;
    if (window.SFX) SFX.click();
    renderQ();
    setTimeout(function () { step(q, path, i + 1); }, 110);
  }

  function checkGoals() {
    var q = live.q;
    var idx = firstUndone(q);
    var won = false;
    // 先看"走到"这类目标：可能一次走过去就完成
    while (idx >= 0) {
      var g = q.goals[idx];
      var ok = false;
      if (g.kind === "reach") ok = (q.dino[0] === g.x && q.dino[1] === g.y);
      if (g.kind === "near") ok = (Math.abs(q.dino[0] - g.x) + Math.abs(q.dino[1] - g.y) === 1);
      if (g.kind === "pick") ok = false;         // 得点「捡起」
      if (!ok) break;
      g.done = true;
      if (window.SFX) SFX.correct();
      idx = firstUndone(q);
    }
    won = idx === -1;
    if (won) { finishQ(true); return; }
    if (q.stepsLeft <= 0) {
      renderQ();
      fail("步数用完了 —— 那句话读对了吗？");
      return;
    }
    renderQ();
  }

  function pick() {
    var q = live.q;
    var here = q.grid[q.dino[1]][q.dino[0]];
    if (!here || !here.obj || !OBJ[here.obj] || !OBJ[here.obj].pick) return;
    var name = OBJ[here.obj].word;
    if (q.forbid && q.forbid.obj === here.obj && q.dino[0] === q.forbid.x && q.dino[1] === q.forbid.y) {
      if (window.SFX) SFX.wrong();
      fail("指令说「不要捡起" + name + "」，你把它捡起来了");
      return;
    }
    var idx = firstUndone(q);
    var g = idx >= 0 ? q.goals[idx] : null;
    if (g && g.kind === "pick" && g.obj === here.obj && g.x === q.dino[0] && g.y === q.dino[1]) {
      g.done = true;
      if (window.SFX) SFX.correct();
      if (firstUndone(q) === -1) { finishQ(true); return; }
      renderQ();
      return;
    }
    // 捡了个没用的东西：不算错，但提醒一句
    if (App) App.toast("这不是指令里说的东西");
  }

  function fail(msg) {
    var r = rec();
    r.wrong += 1;
    live.wrong += 1;
    live.firstTry = false;
    save();
    if (App && App.toast) App.toast("✋ " + msg);
    setTimeout(function () { resetBoard(); }, 900);
  }

  function finishQ(ok) {
    var q = live.q;
    live.moving = false;
    var r = rec();
    if (ok) {
      r.right += 1; live.right += 1;
      if (S.addXP) S.addXP(1);
      if (live.firstTry) {
        var just = noteOk(q.level);
        if (just && App && App.toast) App.toast("✨ 「" + levelOf(q.level).name + "」会了！");
      }
    }
    save();
    if (window.SFX) SFX.win();

    var view = $("view");
    if (!view) return;
    var last = live.i + 1 >= live.qs.length;
    view.innerHTML = '<div class="view">' +
      '<div class="card pk-head"><div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " + live.qs.length + " 题</div></div>" +
      '<div class="card c2-say"><div class="c2-text">' + q.sentence + "</div>" + goalListHTML(q) + "</div>" +
      '<div class="card c2-card">' + boardHTML(q) +
        '<div class="c2-foot"><div class="c2-steps">走完了 · 剩 <b>' + q.stepsLeft + "</b> 步</div></div>" +
      "</div>" +
      '<div class="card pk-good"><div class="pk-msg good">🎉 读懂了！恐龙照你说的做到了</div>' +
        '<button class="btn green block" id="c2Next">' + (last ? "看看结果 ▶" : "下一题 ▶") + "</button>" +
      "</div></div>";
    var next = view.querySelector("#c2Next");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (!last) {
        live.i += 1; live.q = live.qs[live.i]; live.firstTry = true; renderQ();
      } else finishRound();
    });
  }

  function finishRound() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var award = first ? 3 : 1;
    if (S.state) S.state.stars = (S.state.stars || 0) + award;
    if (S.addXP) S.addXP(award * 2);
    save();
    var view = $("view");
    if (!view) return;
    var all = live.right === live.qs.length;
    view.innerHTML = '<div class="view"><div class="card pk-win">' +
      '<div class="pk-win-t">' + (all ? "🎉 每一句都读懂了！" : "🏁 这一轮做完了") + "</div>" +
      '<div class="pk-win-s">读懂 ' + live.right + " / " + live.qs.length + " 句 · 弄错 " + live.wrong + " 次<br>" +
        "会了 " + masteredCount() + " / " + LEVELS.length + " 档</div>" +
      '<div class="pk-award">+' + award + " ⭐</div>" +
      '<button class="btn green block" id="c2Again">再来一轮 ▶</button>' +
      '<button class="btn ghost block" id="c2Home" style="margin-top:8px">换一档</button>' +
    "</div></div>";
    var a = view.querySelector("#c2Again");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var h = view.querySelector("#c2Home");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast("做完了 +" + award + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _obj: OBJ, _cols: COLS, _rows: ROWS,
    _make: makeQ, _dist: distMap, _path: findPath, _blocked: blocked,
    _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _live: function () { return live; },
    _tap: tap, _pick: pick, _reset: resetBoard, _finishRound: finishRound,
    /* 测试用：直接把恐龙放到某格并跑一次目标判定（跳过 110ms 的走路动画） */
    _arrive: function (x, y) {
      if (!live || !live.q) return;
      live.q.dino = [x, y];
      checkGoals();
    },
    _buildRound: buildRound
  };
  if (typeof window !== "undefined") window.Command = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
