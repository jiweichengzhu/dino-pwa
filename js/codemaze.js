/* ===== 恐龙迷宫编程（v45）=====
 * 玩法：给恐龙排一串指令（前进 / 左转 / 右转，可设次数），点「出发」看它执行。
 * 学的是：顺序、重复（循环的雏形）、调试（撞墙了改哪一步）。
 *
 * 设计红线：
 *   - 没有时间压力、不扣星星、失败只说"第几步撞墙"，不批评
 *   - 指令块数量有限（8 格），逼孩子先想再放，而不是乱试
 *   - 关卡全部可解，且解不只一条（测试里用 BFS 验证）
 */
(function (root) {
  "use strict";
  var D = (typeof window !== "undefined" && window.DATA) ? window.DATA : {};
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  var SLOTS = 8;          // 程序区最多 8 块
  var MAX_COUNT = 5;      // 每块最多重复 5 次

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }

  /* ---------- 关卡 ----------
   * # 墙 · . 地面 · S 起点（朝右）· G 终点
   * 每关都必须可解（tests/dom-smoke 与 props 会用 BFS 复核）
   */
  var LEVELS = [
    {
      id: "l1", name: "第一步", hint: "一直往前走就能到",
      teach: "【顺序执行】程序就是一串排好队的指令。恐龙从第 1 条开始，一条做完才做下一条，不会跳也不会抢。你放了几块「前进」，它就一格一格走几步。",
      map: [
        "#######",
        "#S...G#",
        "#######"
      ]
    },
    {
      id: "l2", name: "拐个弯", hint: "走到墙角要转弯",
      teach: "【方向与转向】「前进」只朝当前脸的方向走；要换方向得先放「左转/右转」。转向不移动格子，只改变脸朝哪。先想好朝哪，再走。",
      map: [
        "#####",
        "#S..#",
        "###.#",
        "#G..#",
        "#####"
      ]
    },
    {
      id: "l3", name: "绕过去", hint: "中间有块大石头",
      teach: "【调试】撞墙不是失败，是线索：反馈告诉你「第几步撞墙」，回去改那一条指令再跑。程序员管这叫 debug（调试）——改一步、再试一次。",
      map: [
        "#######",
        "#S.#..#",
        "#.....#",
        "#..#.G#",
        "#######"
      ]
    },
    {
      id: "l4", name: "长走廊", hint: "试试给「前进」设成 4 步",
      teach: "【循环/重复】同一条指令要做很多次时，不用放很多块：给「前进」点数字设成 4×，就是「重复 4 次」，这是循环的雏形。一块顶四块。执行时块上的徽章 2/4 就是「走到第几次」，分子跟着走、分母是总次数。",
      map: [
        "##########",
        "#S.......#",
        "#.######.#",
        "#......G.#",
        "##########"
      ]
    },
    {
      id: "l5", name: "回字形", hint: "先走到底，再拐两次",
      teach: "【分解与规划】把大路线拆成小段：先直走到底→转→再直走→转→再到终点。一段一段排指令，就是「把大问题拆成小步骤」。",
      map: [
        "#########",
        "#S......#",
        "#.#####.#",
        "#.#...#.#",
        "#.#.#.#.#",
        "#...#.G.#",
        "#########"
      ]
    },
    {
      id: "l6", name: "两次转弯", hint: "数好每一步的格子数",
      teach: "【组合与计数】数清每段要走几格、转几次，把「前进 n×」和转向组合起来。先在心里走一遍（预演），再放指令，一次跑对。",
      map: [
        "#########",
        "#S..#...#",
        "#.#.#.#.#",
        "#.#...#.#",
        "#.#####.#",
        "#......G#",
        "#########"
      ]
    }
  ];

  var DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }]; // 东 南 西 北

  /* 解析地图 */
  function parseLevel(lv) {
    var rows = lv.map, h = rows.length, w = rows[0].length;
    var walls = [], start = null, goal = null;
    for (var y = 0; y < h; y++) {
      walls.push([]);
      for (var x = 0; x < w; x++) {
        var ch = rows[y][x];
        walls[y][x] = ch === "#";
        if (ch === "S") start = { x: x, y: y, dir: 0 };
        if (ch === "G") goal = { x: x, y: y };
      }
    }
    return { w: w, h: h, walls: walls, start: start, goal: goal, id: lv.id, name: lv.name, hint: lv.hint, teach: lv.teach || "" };
  }

  function isWall(g, x, y) {
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return true;
    return !!g.walls[y][x];
  }

  /* 执行一段程序；返回轨迹与结果（纯函数，可测试）
     v132：path 每步带 blk(第几条指令)/rep(第几次重复)/n，供逐步动画高亮当前指令 */
  function simulate(g, program) {
    var st = { x: g.start.x, y: g.start.y, dir: g.start.dir || 0 };
    var path = [{ x: st.x, y: st.y, dir: st.dir, blk: -1, rep: 0, n: 0 }];
    var stepNo = 0, failedAt = -1, reason = "", failedBlk = -1;
    for (var i = 0; i < program.length && failedAt < 0; i++) {
      var blk = program[i] || {};
      var n = Math.max(1, Math.min(MAX_COUNT, blk.n || 1));
      if (blk.c === "left" || blk.c === "right") {
        for (var k = 0; k < n; k++) {
          stepNo++;
          st.dir = (st.dir + (blk.c === "left" ? 3 : 1) + 4) % 4;
          path.push({ x: st.x, y: st.y, dir: st.dir, blk: i, rep: k + 1, n: n });
        }
      } else if (blk.c === "fwd") {
        for (var j = 0; j < n; j++) {
          stepNo++;
          var nx = st.x + DIRS[st.dir].x, ny = st.y + DIRS[st.dir].y;
          if (isWall(g, nx, ny)) { failedAt = stepNo; failedBlk = i; reason = "wall"; break; }
          st.x = nx; st.y = ny;
          path.push({ x: st.x, y: st.y, dir: st.dir, blk: i, rep: j + 1, n: n });
          if (st.x === g.goal.x && st.y === g.goal.y) {
            return { ok: true, steps: stepNo, path: path, end: st, failedAt: -1, failedBlk: -1, reason: "" };
          }
        }
      }
    }
    var reached = st.x === g.goal.x && st.y === g.goal.y;
    return { ok: reached, steps: stepNo, path: path, end: st, failedAt: failedAt, failedBlk: failedBlk, reason: reason };
  }

  /* BFS：状态 = 位置 + 朝向。用来验证关卡可解、以及给出最短解长度 */
  function shortestSolution(g) {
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

  /* ---------- 存档 ---------- */
  function progress() {
    var s = S.state || (S.state = {});
    if (!s.codemaze || typeof s.codemaze !== "object") s.codemaze = { cleared: {} };
    if (!s.codemaze.cleared) s.codemaze.cleared = {};
    return s.codemaze;
  }
  function isCleared(id) { return !!progress().cleared[id]; }
  function markCleared(id) {
    var p = progress();
    if (p.cleared[id]) return false;
    p.cleared[id] = Date.now();
    if (S.addXP) S.addXP(6);
    S.grantStars(3);
    if (S.save) S.save();
    return true;
  }

  /* ---------- 界面 ---------- */
  var cur = null;        // 当前关卡（解析后）
  var program = [];      // [{c:'fwd'|'left'|'right', n}]
  var running = false;
  var runTimer = null;

  function render() {
    stop();   // v133：进选关页先停表，杜绝后台继续走/发星
    var view = $("view");
    if (!view) return;
    var cleared = LEVELS.filter(function (lv) { return isCleared(lv.id); }).length;
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🧩 恐龙迷宫编程</h2>" +
          '<div class="sub">先想好一整串指令，再让恐龙出发 —— 撞墙了改一步再试</div>' +
          '<div class="sub" style="font-size:11px">已通关 <b style="color:var(--gold)">' + cleared + " / " + LEVELS.length + "</b></div>" +
        "</div>" +
        '<div class="section-title">选一关</div>' +
        '<div class="cm-levels">' +
        LEVELS.map(function (lv, i) {
          var done = isCleared(lv.id);
          return '<button class="cm-level' + (done ? " done" : "") + '" data-lv="' + lv.id + '">' +
            '<b>' + (i + 1) + "</b><span>" + esc(lv.name) + "</span>" + (done ? "✓" : "") + "</button>";
        }).join("") +
        "</div>" +
      "</div>";
    view.querySelectorAll(".cm-level").forEach(function (b) {
      b.addEventListener("click", function () { openLevel(b.getAttribute("data-lv")); });
    });
  }

  function openLevel(id) {
    var def = LEVELS.filter(function (l) { return l.id === id; })[0];
    if (!def) return;
    stop();   // v133：清旧 runTimer，防旧 tick 对新 exec 双步
    cur = parseLevel(def);
    program = [];
    running = false;
    exec = null;
    drawLevel();
  }

  function drawLevel() {
    var view = $("view");
    if (!view || !cur) return;
    var g = cur;
    var cells = [];
    for (var y = 0; y < g.h; y++) {
      for (var x = 0; x < g.w; x++) {
        var cls = "cm-cell";
        if (isWall(g, x, y)) cls += " wall";
        else cls += " ground";
        if (x === g.goal.x && y === g.goal.y) cls += " goal";
        cells.push('<div class="' + cls + '" data-x="' + x + '" data-y="' + y + '">' +
          (x === g.goal.x && y === g.goal.y ? "🚩" : "") + "</div>");
      }
    }
    view.innerHTML =
      '<div class="view">' +
        '<button class="btn ghost sm" id="cmBack">← 选关</button>' +
        '<div class="card" style="text-align:center;margin-top:8px">' +
          "<h3>" + esc(g.name) + "</h3>" +
          '<div class="sub">' + esc(g.hint) + "</div>" +
        "</div>" +
        '<div class="cm-board-wrap"><div class="cm-board" id="cmBoard" style="grid-template-columns:repeat(' + g.w + ',1fr)">' +
          cells.join("") +
          '<div class="cm-dino" id="cmDino">🦕</div>' +
        "</div></div>" +
        '<div class="cm-count" id="cmCount">还没出发 · 放好指令点「出发」或「单步」</div>' +
        '<div class="cm-prog-label">我的指令（最多 ' + SLOTS + " 块，点数字改次数，点 ✕ 删掉）</div>" +
        '<div class="cm-program" id="cmProgram"></div>' +
        '<div class="cm-pad">' +
          '<button class="btn green" data-cmd="fwd">⬆ 前进</button>' +
          '<button class="btn ghost" data-cmd="left">↰ 左转</button>' +
          '<button class="btn ghost" data-cmd="right">↱ 右转</button>' +
        "</div>" +
        '<div class="cm-actions">' +
          '<button class="btn blue" id="cmRun">▶ 出发</button>' +
          '<button class="btn ghost" id="cmStep">⏭ 单步</button>' +
          '<button class="btn ghost" id="cmReset">↺ 重置</button>' +
          '<button class="btn ghost" id="cmClear">清空</button>' +
        "</div>" +
        '<div class="cm-fb" id="cmFb"></div>' +
        (g.teach ? '<div class="cm-teach">💡 ' + esc(g.teach) + "</div>" : "") +
      "</div>";

    /* v114：迷宫主角用首页同一只恐龙缩略立绘；v124：运行时抠掉灰影棚底+按透明包围盒裁切，
       让恐龙真「站」在格子里，而不是一张灰底贴纸照片；v138：贴图懒加载到了原地回填 */
    paintMazeDino();
    $("cmBack").addEventListener("click", render);   // render 入口已 stop
    view.querySelectorAll(".cm-pad button").forEach(function (b) {
      b.addEventListener("click", function () { addCmd(b.getAttribute("data-cmd")); });
    });
    $("cmRun").addEventListener("click", function () { if (running) pause(); else run(); });
    $("cmStep").addEventListener("click", stepOnce);
    $("cmReset").addEventListener("click", resetRun);
    $("cmClear").addEventListener("click", function () { if (running) pause(); program = []; drawProgram(); resetRun(); });
    drawProgram();
    placeDino(g.start.x, g.start.y, g.start.dir || 0);
  }

  function addCmd(c) {
    if (running) return;
    if (program.length >= SLOTS) { setFb("指令块用完了，删一块再加吧", "warn"); return; }
    program.push({ c: c, n: 1 });
    if (window.SFX) SFX.click();
    drawProgram();
    if (exec) resetRun();   // v133：改程序作废已排的执行，回起点
  }

  function drawProgram() {
    var host = $("cmProgram");
    if (!host) return;
    if (!program.length) {
      host.innerHTML = '<span class="cm-empty">还没放指令 · 点下面的按钮开始</span>';
      return;
    }
    host.innerHTML = program.map(function (b, i) {
      var ico = b.c === "fwd" ? "⬆" : b.c === "left" ? "↰" : "↱";
      var canCount = b.c === "fwd";
      return '<span class="cm-blk" data-i="' + i + '">' + ico +
        (canCount ? '<button class="cm-n" data-n="' + i + '">' + b.n + "×</button>" : "") +
        '<button class="cm-x" data-x="' + i + '">✕</button></span>';
    }).join("");
    host.querySelectorAll(".cm-n").forEach(function (b) {
      b.addEventListener("click", function () {
        if (running) return;
        var i = parseInt(b.getAttribute("data-n"), 10);
        program[i].n = program[i].n >= MAX_COUNT ? 1 : program[i].n + 1;
        if (window.SFX) SFX.click();
        drawProgram();
        if (exec) resetRun();
      });
    });
    host.querySelectorAll(".cm-x").forEach(function (b) {
      b.addEventListener("click", function () {
        if (running) return;
        program.splice(parseInt(b.getAttribute("data-x"), 10), 1);
        drawProgram();
        if (exec) resetRun();
      });
    });
  }

  /* v124：灰影棚底抠透明 + 透明包围盒裁切（缓存 per src）。
     灰底判定：三通道接近且偏亮；恐龙黏土/水晶/青环都不满足，不会被误抠。 */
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
          if (mx - mn < 14 && mn > 140) { p[i + 3] = 0; continue; } // 中性灰影棚底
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

  /* v138：主角立绘附着（懒加载贴图到了原地回填，不闪 emoji/矢量） */
  function paintMazeDino() {
    var el = $("cmDino"); if (!el) return;
    var a = S.getActive();
    var src = window.Dino && Dino.thumb ? Dino.thumb(a.id, S.shownStage ? S.shownStage(a) : a.stage) : "";
    if (!src) return;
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
    if (!board || !dino || !cur) return;
    var rows = cur.h, cols = cur.w;
    /* v124：主角尺寸适配格子——按棋盘实际像素算单格边长，留 8% 边距，
       不再让立绘按原图固有尺寸撑到好几格大 */
    var cell = (board.clientWidth - 12 - 2 * (cols - 1)) / cols;
    var cellH = (board.clientHeight - 12 - 2 * (rows - 1)) / rows;
    var side = Math.max(18, Math.min(cell, cellH) * 0.92);
    dino.style.width = side + "px";
    dino.style.height = side + "px";
    // 用百分比定位，避免依赖单元格实际像素
    dino.style.left = ((x + 0.5) / cols * 100) + "%";
    dino.style.top = ((y + 0.5) / rows * 100) + "%";
    /* 立绘是正面手办，不能整只旋转 90°；用水平翻转表示朝向 */
    if (dino.querySelector("img")) dino.style.transform = "translate(-50%,-50%) scaleX(" + (dir === 3 ? -1 : 1) + ")";
    else dino.style.transform = "translate(-50%,-50%) rotate(" + (dir * 90) + "deg)";
  }

  function setFb(msg, kind) {
    var fb = $("cmFb");
    if (!fb) return;
    fb.textContent = msg || "";
    fb.className = "cm-fb" + (kind ? " " + kind : "");
  }

  /* ===== v132 逐步执行器 =====
     慢速（每步 450ms，配合 .35s 过渡）让孩子看清「按指令一格一格走」；
     高亮当前指令块+第几次重复；走过留脚印；支持 单步/暂停/重置。 */
  var STEP_MS = 450;
  var exec = null;   // {res, i, paused}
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
      var i = parseInt(el.getAttribute("data-i"), 10);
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
    if (i < 0) { el.textContent = "还没出发 · 放好指令点「出发」或「单步」"; return; }
    if (i === 0) { el.textContent = "准备出发 · 共 " + total + " 步"; return; }
    el.textContent = "执行中 · 第 " + i + " / " + total + " 步";
  }
  function setRunLabel() {
    var b = $("cmRun"); if (!b) return;
    b.textContent = running ? "⏸ 暂停" : (exec && exec.i > 0 && exec.i < exec.res.path.length ? "▶ 继续" : "▶ 出发");
  }
  function beginExec() {
    var res = simulate(cur, program);
    exec = { res: res, i: 1 };   // path[0] 是起点快照，不算一步
    clearTrail();
    markTrail(cur.start.x, cur.start.y);
    placeDino(cur.start.x, cur.start.y, cur.start.dir || 0);
    highlightBlk(-1, 0, 0);
    updateCount(0, res.path.length - 1);
    return res;
  }
  function applyStep() {
    // 执行 exec.i 指向的那一步；返回是否还有下一步
    if (!exec || exec.i >= exec.res.path.length) return false;
    var p = exec.res.path[exec.i];
    exec.i++;
    placeDino(p.x, p.y, p.dir);
    markTrail(p.x, p.y);
    highlightBlk(p.blk, p.rep, p.n);
    updateCount(exec.i - 1, exec.res.path.length - 1);
    if (window.SFX) SFX.click();
    return exec.i < exec.res.path.length;
  }
  function run() {
    if (!cur || running) return;
    if (!program.length) { setFb("先放几块指令吧", "warn"); return; }
    if (!exec || exec.i >= exec.res.path.length) beginExec();
    running = true; setRunLabel(); setFb("出发！看着恐龙按指令一格一格走");
    function tick() {
      if (!running) return;
      var more = applyStep();
      if (!more) { running = false; setRunLabel(); finish(exec.res); return; }
      runTimer = setTimeout(tick, STEP_MS);
    }
    runTimer = setTimeout(tick, 120);
  }
  function pause() {
    running = false;
    if (runTimer) { clearTimeout(runTimer); runTimer = null; }
    setRunLabel(); setFb("已暂停 · 点「继续」或「单步」");
  }
  function stepOnce() {
    if (!cur) return;
    if (running) pause();
    if (!program.length) { setFb("先放几块指令吧", "warn"); return; }
    if (!exec || exec.i >= exec.res.path.length) { beginExec(); setFb("单步模式：每点一次走一步"); }
    var more = applyStep();
    if (more) setFb("单步 · 第 " + (exec.i - 1) + " 步");
    if (!more) finish(exec.res);
    setRunLabel();
  }
  function resetRun() {
    stop();
    exec = null;
    clearTrail();
    if (cur) placeDino(cur.start.x, cur.start.y, cur.start.dir || 0);
    highlightBlk(-1, 0, 0);
    updateCount(-1);
    setRunLabel(); setFb("");
  }

  function finish(res) {
    if (!cur) return;
    if (res.ok) {
      var first = markCleared(cur.id);
      setFb("🎉 到终点啦！用了 " + res.steps + " 步" + (first ? " · +3 ⭐" : ""), "ok");
      if (window.SFX) SFX.win();
      if (first && App) App.toast("🧩 通关「" + cur.name + "」，拿到 3 颗星星");
      var nextBtn = $("cmNext");
      if (!nextBtn) {
        var host = $("cmFb");
        if (host && host.parentNode) {
          var b = document.createElement("button");
          b.className = "btn green block";
          b.id = "cmNext";
          b.style.marginTop = "8px";
          b.textContent = "再来一次 / 选下一关";
          b.addEventListener("click", render);
          host.parentNode.appendChild(b);
        }
      }
    } else if (res.failedAt > 0) {
      // 撞墙：高亮撞的那格 + 肇事指令块，让孩子知道改哪条
      var last = res.path[res.path.length - 1];
      if (last) {
        var wx = last.x + DIRS[last.dir].x, wy = last.y + DIRS[last.dir].y;
        markBump(wx, wy);
      }
      highlightBlk(res.failedBlk, 1, 1);
      setFb("第 " + res.failedAt + " 步撞墙了 —— 就是亮着的这条指令，改改它再试", "warn");
      if (window.SFX) SFX.wrong();
    } else {
      setFb("指令走完了，还没到终点（走到 " + res.end.x + "," + res.end.y + "）", "warn");
      if (window.SFX) SFX.wrong();
    }
  }

  function stop() {
    running = false;
    if (runTimer) { clearTimeout(runTimer); runTimer = null; }
    setRunLabel();
  }

  var API = {
    render: render,
    setApp: setApp,
    stop: stop,
    /* 给测试用：纯逻辑出口 */
    _levels: LEVELS,
    _parse: parseLevel,
    _simulate: simulate,
    _shortest: shortestSolution,
    _slots: SLOTS,
    _maxCount: MAX_COUNT
  };
  if (typeof window !== "undefined") { window.CodeMaze = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
