/* ===== 指挥官：读懂了，恐龙才听你的（v86 · 按蒙台梭利重做）=====
 *
 * 这个玩法要练的是"读完了知道该干什么"，所以它不讲故事、不给分数压力，
 * 只让孩子读一句指令、用手指把它做出来 —— 做没读懂，三秒内自己就看见了。
 *
 * 蒙台梭利那几条，落到具体做法上：
 *   1. 孤立难点：每一档只多学一样东西。到哪儿去 → 拿起什么 → 方位词 → 先后顺序 → 否定和限定。
 *      同一档里句式不变、内容换新 —— 重复里带变化，孩子不需要同时琢磨两件新事。
 *   2. 错误控制靠材料本身：目标清单一直摆在眼前，做到就打勾；走错地方什么也不会发生，
 *      走够步数以后清单还剩哪一条没打勾，一眼就看得见。不用大人说"错了"。
 *   3. 不催不罚：没有倒计时，没有排名；"弄错"只写进家长面板，孩子这边看不到分数。
 *   4. 自由选择：五档随便挑，随时换档，重来不扣任何东西。
 *   5. 由具体到抽象：棋盘上的东西先看得见（图标 + 量词），句子再把它们说出来。
 *
 * 语言点全部对着一年级教材：量词（一根骨头 / 一颗蛋 / 一朵蘑菇）、方位词（上面 / 下面 / 左边 / 右边）、
 * 连词（先…再…）、否定与限定（不要 / 只）。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function ri(rnd, lo, hi) { var DD = typeof window !== "undefined" && window.DATA; if (DD && DD.ri) return DD.ri(rnd, lo, hi); if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }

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

  /* 五档，每档只多一样新东西 */
  var LEVELS = [
    { id: 1, name: "到哪儿去", sub: "走到水边 / 走到石头旁边", learn: "听懂「走到…」", goals: 1, mode: "reach" },
    { id: 2, name: "拿起什么", sub: "捡起一根骨头 / 一颗蛋", learn: "听懂「捡起…」和量词", goals: 1, mode: "pick" },
    { id: 3, name: "上面 下面 左边 右边", sub: "走到大树的上面", learn: "听懂方位词", goals: 1, mode: "side" },
    { id: 4, name: "先…再…", sub: "两件事，顺序不能乱", learn: "听懂先后顺序", goals: 2, mode: "seq" },
    { id: 5, name: "不要 和 只", sub: "捡起骨头，不要捡蛋", learn: "听懂否定和限定", goals: 1, mode: "neg" }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 棋盘上的东西（量词是语文点，写清楚） ---------- */
  var OBJ = {
    water:    { icon: "💧", name: "水边", word: "水边", reach: true, walk: true,
                reachWord: "水边" },
    tree:     { icon: "🌳", name: "大树", word: "大树", reach: true, block: true, side: true,
                reachWord: "大树旁边" },
    rock:     { icon: "🪨", name: "石头", word: "石头", reach: true, block: true, side: true,
                reachWord: "石头旁边" },
    bone:     { icon: "🦴", name: "骨头", word: "骨头", measure: "根", pick: true },
    egg:      { icon: "🥚", name: "蛋", word: "蛋", measure: "颗", pick: true },
    mushroom: { icon: "🍄", name: "蘑菇", word: "蘑菇", measure: "朵", pick: true },
    flower:   { icon: "🌺", name: "花", word: "花", deco: true }
  };
  var DIRS = ["上", "下", "左", "右"];
  /* 教材里的说法成对出现：上面 / 下面 / 左边 / 右边 */
  function dirWord(d) { return d + (d === "上" || d === "下" ? "面" : "边"); }
  var DELTA = { "上": [0, -1], "下": [0, 1], "左": [-1, 0], "右": [1, 0] };

  function cellIcon(cell) {
    if (!cell || !cell.obj) return cell && cell.g === 2 ? "🌿" : "";
    return OBJ[cell.obj] ? OBJ[cell.obj].icon : "";
  }
  function blocked(cell) { return !!(cell && cell.obj && OBJ[cell.obj] && OBJ[cell.obj].block); }
  function key(x, y) { return x + "," + y; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }

  function distMap(grid, sx, sy) {
    var dist = [], x, y;
    for (y = 0; y < ROWS; y++) { dist.push([]); for (x = 0; x < COLS; x++) dist[y].push(-1); }
    if (!inBoard(sx, sy)) return dist;
    var q = [[sx, sy]], head = 0;
    dist[sy][sx] = 0;
    while (head < q.length) {
      var cur = q[head++], cx = cur[0], cy = cur[1];
      for (var i = 0; i < 4; i++) {
        var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0), ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
        if (!inBoard(nx, ny) || dist[ny][nx] !== -1 || blocked(grid[ny][nx])) continue;
        dist[ny][nx] = dist[cy][cx] + 1;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  function findPath(grid, sx, sy, tx, ty) {
    if (!inBoard(tx, ty) || blocked(grid[ty][tx])) return null;
    if (sx === tx && sy === ty) return [];
    var prev = {}, q = [[sx, sy]], head = 0;
    prev[key(sx, sy)] = null;
    while (head < q.length) {
      var cur = q[head++], cx = cur[0], cy = cur[1];
      for (var i = 0; i < 4; i++) {
        var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0), ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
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

  function freeCells(grid, from, taken, minD, maxD) {
    var d = distMap(grid, from[0], from[1]), out = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (taken[key(x, y)]) continue;
        if (d[y][x] < minD || d[y][x] > maxD) continue;
        out.push([x, y]);
      }
    }
    return out;
  }
  function pickCell(list, rnd) { return list.length ? list[Math.floor(rnd() * list.length) % list.length] : null; }

  /* "走到大树旁边"：树/石头是挡路的，站到它四格里最近的那一格；水就站上去 */
  function reachTarget(grid, cell, from) {
    if (!blocked(grid[cell[1]][cell[0]])) return cell;
    var best = null, bestLen = Infinity;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dd) {
      var nx = cell[0] + dd[0], ny = cell[1] + dd[1];
      if (!inBoard(nx, ny) || blocked(grid[ny][nx])) return;
      var p = findPath(grid, from[0], from[1], nx, ny);
      if (!p) return;
      if (p.length < bestLen) { bestLen = p.length; best = [nx, ny]; }
    });
    return best;
  }
  /* "到旁边"这种目标：站它四面任意一格都算到（不能因为孩子从另一侧过去就判错） */
  function isAdjGoal(g) { return g.kind === "reach" && !!(OBJ[g.obj] && OBJ[g.obj].block); }

  /* 同一个意思的几种说法 —— 孩子以后在书里都会遇到 */
  function reachPhrase(rnd, objType) {
    var w = OBJ[objType].reachWord;
    var v = Math.floor(rnd() * 3) % 3;
    if (v === 0) return "走到<b>" + w + "</b>";
    if (v === 1) return "去<b>" + w + "</b>";
    return "到<b>" + w + "</b>去";
  }
  function pickPhrase(rnd, objType) {
    var o = OBJ[objType];
    var v = Math.floor(rnd() * 2) % 2;
    if (v === 0) return "捡起<b>一" + o.measure + o.name + "</b>";
    return "<b>把一" + o.measure + o.name + "捡起来</b>";
  }
  function denyPhrase(rnd, objType) {
    var o = OBJ[objType];
    var v = Math.floor(rnd() * 2) % 2;
    return (v === 0 ? "<span class=\"c2-no\">不要</span>" : "<span class=\"c2-no\">别</span>") +
      "捡起<b>一" + o.measure + o.name + "</b>";
  }

  function makeQ(level, seed) {
    var L = levelOf(level);
    var rnd = rndOf(seed);
    var grid = emptyGrid();
    var taken = {};
    var dino = [ri(rnd, 0, COLS - 1), ri(rnd, 0, ROWS - 1)];
    taken[key(dino[0], dino[1])] = 1;

    var goals = [], forbid = null, sentence = null, guard = 0;

    function placeCell(objType, from, minD, maxD) {
      var list = freeCells(grid, from, taken, minD, maxD);
      if (!list.length) list = freeCells(grid, from, taken, 1, 99);
      var c = pickCell(list, rnd);
      if (!c) return null;
      grid[c[1]][c[0]].obj = objType;
      taken[key(c[0], c[1])] = 1;
      return c;
    }

    while (!sentence && guard++ < 80) {
      /* 每次重抽都要从干净棋盘开始 */
      if (guard > 1) {
        grid = emptyGrid();
        taken = {};
        dino = [ri(rnd, 0, COLS - 1), ri(rnd, 0, ROWS - 1)];
        taken[key(dino[0], dino[1])] = 1;
        goals = []; forbid = null;
      }

      if (L.mode === "reach") {
        var rType = pickCell(["water", "tree", "rock"], rnd);
        var rc = placeCell(rType, dino, 2, 4);
        var rt = rc ? reachTarget(grid, rc, dino) : null;
        if (!rt || (rt[0] === dino[0] && rt[1] === dino[1])) continue;
        goals.push({ kind: "reach", obj: rType, x: rc[0], y: rc[1], tx: rt[0], ty: rt[1], done: false });
        sentence = reachPhrase(rnd, rType) + "。";
      } else if (L.mode === "pick") {
        var pType = pickCell(["bone", "egg", "mushroom"], rnd);
        var pc = placeCell(pType, dino, 2, 4);
        if (!pc) continue;
        goals.push({ kind: "pick", obj: pType, x: pc[0], y: pc[1], tx: pc[0], ty: pc[1], done: false });
        sentence = pickPhrase(rnd, pType) + "。";
      } else if (L.mode === "side") {
        var sType = pickCell(["tree", "rock"], rnd);
        var sc = placeCell(sType, dino, 2, 4);
        if (!sc) continue;
        var dirsTried = [], dirOk = null, target = null;
        for (var di = 0; di < 4; di++) dirsTried.push(DIRS[di]);
        while (dirsTried.length) {
          var di2 = Math.floor(rnd() * dirsTried.length) % dirsTried.length;
          var dname = dirsTried.splice(di2, 1)[0];
          var dl = DELTA[dname];
          var ax = sc[0] + dl[0], ay = sc[1] + dl[1];
          if (!inBoard(ax, ay) || taken[key(ax, ay)] || blocked(grid[ay][ax])) continue;
          dirOk = dname; target = [ax, ay]; break;
        }
        if (!dirOk) continue;
        taken[key(target[0], target[1])] = 1;
        grid[target[1]][target[0]].obj = "mark";   // 暂占位，渲染时忽略
        goals.push({ kind: "side", obj: sType, dir: dirOk, x: sc[0], y: sc[1], tx: target[0], ty: target[1], done: false });
        sentence = "走到<b>" + OBJ[sType].name + "</b>的" + dirWord(dirOk) + "。";
      } else if (L.mode === "seq") {
        var a1 = pickCell(["bone", "egg", "mushroom"], rnd);
        var c1 = placeCell(a1, dino, 2, 4);
        if (!c1) continue;
        var a2 = pickCell(["water", "tree", "rock"], rnd);
        var c2 = placeCell(a2, c1, 2, 4);
        if (!c2) continue;
        var t2 = a2 === "water" ? c2 : reachTarget(grid, c2, c1);
        if (!t2) continue;
        goals.push({ kind: "pick", obj: a1, x: c1[0], y: c1[1], tx: c1[0], ty: c1[1], done: false });
        goals.push({ kind: "reach", obj: a2, x: c2[0], y: c2[1], tx: t2[0], ty: t2[1], done: false });
        sentence = "先" + pickPhrase(rnd, a1) + "，再" + reachPhrase(rnd, a2) + "。";
      } else {
        /* 否定 / 限定：一句话里既有"要捡的"，也有"不许捡的" */
        var want = pickCell(["bone", "egg", "mushroom"], rnd);
        var wc = placeCell(want, dino, 2, 4);
        if (!wc) continue;
        var others = ["bone", "egg", "mushroom"].filter(function (t) { return t !== want; });
        var deny = pickCell(others, rnd);
        var dc = placeCell(deny, dino, 1, 4);
        if (!dc) continue;
        var useZhi = rnd() < 0.5;
        goals.push({ kind: "pick", obj: want, x: wc[0], y: wc[1], tx: wc[0], ty: wc[1], done: false });
        if (useZhi) {
          sentence = "<b>只</b>捡起<b>" + OBJ[want].name + "</b>。";
          forbid = { obj: deny, x: dc[0], y: dc[1], word: "那个" };
        } else {
          sentence = pickPhrase(rnd, want) + "，" + denyPhrase(rnd, deny) + "。";
          forbid = { obj: deny, x: dc[0], y: dc[1], word: "一" + OBJ[deny].measure + OBJ[deny].name };
        }
      }
    }
    if (!sentence) {
      var fb = placeCell("water", dino, 2, 4) || [2, 2];
      goals = [{ kind: "reach", obj: "water", x: fb[0], y: fb[1], tx: fb[0], ty: fb[1], done: false }];
      sentence = "走到<b>水边</b>。";
    }

    /* 要走过去的那一格先占住：干扰物不能落在上面（否则那块地走不上去） */
    goals.forEach(function (g) { taken[key(g.tx, g.ty)] = 1; });

    /* 干扰物：花和多余的一块石头，只让人分心，不进判定 */
    for (var k = 0; k < 2; k++) {
      var fc = placeCell("flower", dino, 1, 99);
      if (!fc) break;
    }
    /* 再放一块石头当干扰 —— 但句子点了名就不能放第二块 */
    var named = {};
    goals.forEach(function (g) { named[g.obj] = 1; });
    if (forbid) named[forbid.obj] = 1;
    if (!named.rock && rnd() < 0.5) placeCell("rock", dino, 1, 99);

    /* 最短路线 */
    var total = 0, from = dino, ok = true;
    goals.forEach(function (g) {
      var p = findPath(grid, from[0], from[1], g.tx, g.ty);
      if (!p) { ok = false; return; }
      total += p.length;
      from = [g.tx, g.ty];
    });
    if (!ok) total = Math.max(4, total);

    /* 占位格清掉（"mark" 只是防重叠用的） */
    for (var y2 = 0; y2 < ROWS; y2++) {
      for (var x2 = 0; x2 < COLS; x2++) {
        if (grid[y2][x2].obj === "mark") grid[y2][x2].obj = null;
      }
    }

    var slack = 2;
    goals.forEach(function (g) { if (isAdjGoal(g)) slack = 3; });
    return {
      level: L.id, seed: seed, grid: grid, dino: dino, goals: goals, forbid: forbid,
      stepsLimit: Math.max(2, total + slack), stepsLeft: Math.max(2, total + slack),
      sentence: sentence, learned: L.learn,
      collected: [], done: false
    };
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
    /* v128b：重来/换轮前清掉上一轮待发的自动朗读，杜绝念旧句 */
    if (live && live._speakT) clearTimeout(live._speakT);
    live = {
      level: L.id, i: 0, right: 0, wrong: 0, firstTry: true, moving: false,
      qs: qs && qs.length ? qs : buildRound(L.id), q: null
    };
    live.q = live.qs[0];
    renderQ();
  }
  function buildRound(levelId) {
    var L = levelOf(levelId), qs = [];
    for (var i = 0; i < 6; i++) qs.push(makeQ(L.id, newSeed()));
    return qs;
  }

  function render() {
    var r = rec();
    var view = $("view");
    if (!view) return;
    var cards = LEVELS.map(function (L) {
      var n = Math.min(OK_NEED, okCount(L.id));
      var mark = n >= OK_NEED ? '<b style="color:#1a6b42">会了 ✓</b> ' : (n > 0 ? n + "/" + OK_NEED + " " : "");
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        '<i>' + ["🚶", "🖐️", "🧭", "➡️", "🚫"][L.id - 1] + "</i>" +
        '<div><b>' + esc(L.name) + "</b><span>" + esc(L.sub) + "</span></div>" +
        "<u>" + mark + "</u></button>";
    }).join("");
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🧭 指挥官</h2>" +
          '<div class="sub">读懂了，恐龙才听你的</div>' +
          '<div class="sub" style="font-size:12px">一档只多学一样东西 —— 想练哪一样，你自己挑</div>' +
        "</div>" +
        '<div class="card pk-levels">' + cards + "</div>" +
        '<div class="sub" style="font-size:12px;text-align:center">先读那句话，再点地图；走错了不要紧，清单会告诉你还差哪一件</div>' +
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
        if (cell.obj && OBJ[cell.obj] && OBJ[cell.obj].pick) cls += " is-pick";
        out += '<button class="' + cls + '" data-x="' + x + '" data-y="' + y + '">' +
          '<span class="c2-obj">' + cellIcon(cell) + "</span>" +
          (q.dino[0] === x && q.dino[1] === y ? '<span class="c2-dino">🦕</span>' : "") +
          "</button>";
      }
    }
    return out + "</div>";
  }

  function goalText(g) {
    var o = OBJ[g.obj];
    if (g.kind === "pick") return "捡起一" + o.measure + o.name;
    if (g.kind === "side") return "走到" + o.name + "的" + dirWord(g.dir);
    return "走到" + o.reachWord;
  }
  function goalListHTML(q) {
    return '<div class="c2-goals">' + q.goals.map(function (g, i) {
      return '<span class="c2-goal' + (g.done ? " is-done" : (i === firstUndone(q) ? " is-now" : "")) + '">' +
        (g.done ? "✓ " : "") + goalText(g) + "</span>";
    }).join("") + (q.forbid ? '<span class="c2-goal is-no">🚫 别捡' + OBJ[q.forbid.obj].name + "</span>" : "") + "</div>";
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

    var sentence = '<div class="card c2-say"><div class="c2-text">' + q.sentence + "</div>" +
      '<button class="btn blue sm" id="c2Read" style="margin-top:6px">🔊 读指令</button>' + goalListHTML(q) + "</div>";

    var board = '<div class="card c2-card">' + boardHTML(q) +
      '<div class="c2-foot"><div class="c2-steps">还能走 <b>' + q.stepsLeft + "</b> 步</div>" +
      '<div class="c2-btns">' +
      (canPick ? '<button class="btn green sm" id="c2Pick">🖐️ 捡起</button>' : "") +
      '<button class="btn ghost sm" id="c2Reset">↺ 重来</button>' +
      "</div></div></div>";

    view.innerHTML = '<div class="view">' + head + sentence + board +
      '<div class="sub" style="font-size:12px;text-align:center">这一档在练：' + esc(q.learned) + "</div></div>";

    /* v127：指令可朗读——不认识字的孩子听一遍就知道要做什么 */
    function c2Speak(txt) { if (window.Speak) window.Speak.speak(txt, { onFail: function () { if (window.App) App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } }); }
    var c2r = view.querySelector("#c2Read");
    if (c2r) c2r.addEventListener("click", function () { c2Speak(q.sentence); });
    var c2t = view.querySelector(".c2-text");
    if (c2t) { c2t.style.cursor = "pointer"; c2t.addEventListener("click", function () { c2Speak(q.sentence); }); }
    /* v127b：自动朗读只在换题时念一次——renderQ 是高频重绘（每步都调），
       用 _spokenFor 守卫+clearTimeout，杜绝走路时重复念/换题后念旧句 */
    if (window.S && S.state && S.state.tts && live._spokenFor !== live.i) {
      live._spokenFor = live.i;
      if (live._speakT) clearTimeout(live._speakT);
      live._speakT = setTimeout(function () { c2Speak(q.sentence); }, 350);
    }

    Array.prototype.forEach.call(view.querySelectorAll(".c2-cell"), function (el) {
      el.addEventListener("click", function () {
        if (live.moving) return;
        tap(parseInt(el.getAttribute("data-x"), 10), parseInt(el.getAttribute("data-y"), 10));
      });
    });
    var pickBtn = view.querySelector("#c2Pick");
    if (pickBtn) pickBtn.addEventListener("click", function () { pick(); });
    var resetBtn = view.querySelector("#c2Reset");
    if (resetBtn) resetBtn.addEventListener("click", function () { resetBoard(); });
  }

  function resetBoard() {
    var q = live.q;
    var base = makeQ(q.level, q.seed);
    q.grid = base.grid; q.dino = base.dino; q.goals = base.goals; q.forbid = base.forbid;
    q.stepsLeft = base.stepsLimit; q.collected = [];
    renderQ();
  }

  /* ---------- 走 ---------- */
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
    if (i >= path.length) { live.moving = false; checkGoals(); return; }
    q.dino = path[i];
    q.stepsLeft -= 1;
    if (window.SFX) SFX.click();
    renderQ();
    setTimeout(function () { step(q, path, i + 1); }, 110);
  }

  function checkGoals() {
    var q = live.q;
    var idx = firstUndone(q), guard = 0;
    while (idx >= 0 && guard++ < 6) {
      var g = q.goals[idx];
      var ok = false;
      if (g.kind === "reach" || g.kind === "side") {
        ok = isAdjGoal(g)
          ? (Math.abs(q.dino[0] - g.x) + Math.abs(q.dino[1] - g.y) === 1)
          : (q.dino[0] === g.tx && q.dino[1] === g.ty);
      }
      if (!ok) break;
      g.done = true;
      if (window.SFX) SFX.correct();
      idx = firstUndone(q);
    }
    if (idx === -1) { finishQ(true); return; }
    if (q.stepsLeft <= 0) { renderQ(); stuck(); return; }
    renderQ();
  }

  /* 步数走完还没做完：不说"你错了"，只把清单还差的那一条指出来 */
  function stuck() {
    var q = live.q;
    var r = rec();
    r.wrong += 1;
    live.wrong += 1;
    live.firstTry = false;
    if (S.recordAnswer) S.recordAnswer("reading", false);
    save();
    var left = q.goals[firstUndone(q)];
    if (App) App.toast("还差一件事：『" + goalText(left) + "』—— 重来一次试试");
    setTimeout(function () { resetBoard(); }, 1000);
  }

  function pick() {
    var q = live.q;
    var here = q.grid[q.dino[1]][q.dino[0]];
    if (!here || !here.obj || !OBJ[here.obj] || !OBJ[here.obj].pick) return;
    var name = OBJ[here.obj].name;
    if (q.forbid && q.forbid.obj === here.obj && q.dino[0] === q.forbid.x && q.dino[1] === q.forbid.y) {
      /* 自我纠正：句子没让捡，就把它放回去，恐龙退一步 —— 不扣分、不训话 */
      if (window.SFX) SFX.wrong();
      if (App) App.toast("这句没让你捡" + name + "，它被放回去了");
      var r = rec();
      r.wrong += 1; live.wrong += 1; live.firstTry = false;
      if (S.recordAnswer) S.recordAnswer("reading", false);
      save();
      q.forbid = null;                       // 放回地上后不再重复提示
      renderQ();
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
    if (App) App.toast("这句没让你捡" + name);
  }

  function finishQ() {
    var q = live.q;
    live.moving = false;
    var r = rec();
    r.right += 1; live.right += 1;
    if (S.recordAnswer) S.recordAnswer("reading", true, true);
    if (S.addXP) S.addXP(1);
    if (live.firstTry) {
      var just = noteOk(q.level);
      if (just && App && App.toast) App.toast("✨ 「" + levelOf(q.level).name + "」会了！");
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
      if (!last) { live.i += 1; live.q = live.qs[live.i]; live.firstTry = true; renderQ(); }
      else finishRound();
    });
  }

  function finishRound() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var award = first ? 3 : 1;
    S.grantStars(award);
    if (S.addXP) S.addXP(award * 2);
    save();
    var view = $("view");
    if (!view) return;
    view.innerHTML = '<div class="view"><div class="card pk-win">' +
      '<div class="pk-win-t">🏁 这一轮做完了</div>' +
      '<div class="pk-win-s">读懂 ' + live.right + " / " + live.qs.length + " 句<br>" +
        "这一档练的是：" + esc(L.learn) + "<br>会了 " + masteredCount() + " / " + LEVELS.length + " 档</div>" +
      '<div class="pk-award">+' + award + " ⭐</div>" +
      '<button class="btn green block" id="c2Again">再来一轮 ▶</button>' +
        (window.Express ? window.Express.linkHTML("command") : "") +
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
    _arrive: function (x, y) {
      if (!live || !live.q) return;
      live.q.dino = [x, y];
      checkGoals();
    },
    _buildRound: buildRound,
    /* v128b：离开玩法时清待发朗读+停当前朗读（App.go 调用），消关闭竞态 */
    cleanup: function () {
      if (live && live._speakT) clearTimeout(live._speakT);
      live = null;
      if (window.Speak && window.Speak.stop) window.Speak.stop();
    }
  };
  if (typeof window !== "undefined") window.Command = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
