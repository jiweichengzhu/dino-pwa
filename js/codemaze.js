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
      map: [
        "#######",
        "#S...G#",
        "#######"
      ]
    },
    {
      id: "l2", name: "拐个弯", hint: "走到墙角要转弯",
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
    return { w: w, h: h, walls: walls, start: start, goal: goal, id: lv.id, name: lv.name, hint: lv.hint };
  }

  function isWall(g, x, y) {
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return true;
    return !!g.walls[y][x];
  }

  /* 执行一段程序；返回轨迹与结果（纯函数，可测试） */
  function simulate(g, program) {
    var st = { x: g.start.x, y: g.start.y, dir: g.start.dir || 0 };
    var path = [{ x: st.x, y: st.y, dir: st.dir }];
    var stepNo = 0, failedAt = -1, reason = "";
    for (var i = 0; i < program.length && failedAt < 0; i++) {
      var blk = program[i] || {};
      var n = Math.max(1, Math.min(MAX_COUNT, blk.n || 1));
      if (blk.c === "left" || blk.c === "right") {
        for (var k = 0; k < n; k++) {
          stepNo++;
          st.dir = (st.dir + (blk.c === "left" ? 3 : 1) + 4) % 4;
          path.push({ x: st.x, y: st.y, dir: st.dir });
        }
      } else if (blk.c === "fwd") {
        for (var j = 0; j < n; j++) {
          stepNo++;
          var nx = st.x + DIRS[st.dir].x, ny = st.y + DIRS[st.dir].y;
          if (isWall(g, nx, ny)) { failedAt = stepNo; reason = "wall"; break; }
          st.x = nx; st.y = ny;
          path.push({ x: st.x, y: st.y, dir: st.dir });
          if (st.x === g.goal.x && st.y === g.goal.y) {
            return { ok: true, steps: stepNo, path: path, end: st };
          }
        }
      }
    }
    var reached = st.x === g.goal.x && st.y === g.goal.y;
    return { ok: reached, steps: stepNo, path: path, end: st, failedAt: failedAt, reason: reason };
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
    cur = parseLevel(def);
    program = [];
    running = false;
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
        '<div class="cm-prog-label">我的指令（最多 ' + SLOTS + " 块，点数字改次数，点 ✕ 删掉）</div>" +
        '<div class="cm-program" id="cmProgram"></div>' +
        '<div class="cm-pad">' +
          '<button class="btn green" data-cmd="fwd">⬆ 前进</button>' +
          '<button class="btn ghost" data-cmd="left">↰ 左转</button>' +
          '<button class="btn ghost" data-cmd="right">↱ 右转</button>' +
        "</div>" +
        '<div class="cm-actions">' +
          '<button class="btn blue" id="cmRun">▶ 出发</button>' +
          '<button class="btn ghost" id="cmClear">清空</button>' +
        "</div>" +
        '<div class="cm-fb" id="cmFb"></div>' +
      "</div>";

    /* v114：迷宫主角用首页同一只恐龙缩略立绘；v124：运行时抠掉灰影棚底+按透明包围盒裁切，
       让恐龙真「站」在格子里，而不是一张灰底贴纸照片 */
    (function(){ var el=$("cmDino"); var a=S.getActive(); var src=window.Dino&&Dino.thumb?Dino.thumb(a.id, S.shownStage?S.shownStage(a):a.stage):""; if(el&&src){ el.innerHTML='<img src="'+src+'" alt="">';
      var pf=window.Dino&&Dino.paintFilterOf?Dino.paintFilterOf(a.id):""; var pimg=el.querySelector("img"); if(pf&&pimg)pimg.style.filter=pf;
      var mr=0; Object.keys(a.equip||{}).forEach(function(sl){ var it=D.gearById&&D.gearById(a.equip[sl]); if(it&&it.tier>mr)mr=it.tier; });
      var glow=(mr>0&&D.RARITIES&&D.RARITIES[mr-1])?D.RARITIES[mr-1].color:"";
      keySprite(src, function(keyed){ if(keyed&&pimg.isConnected){ pimg.src=keyed; } if(glow&&pimg.isConnected)pimg.style.filter=(pf?pf+" ":"")+"drop-shadow(0 0 3px "+glow+")"; });
    } })();
    $("cmBack").addEventListener("click", render);
    view.querySelectorAll(".cm-pad button").forEach(function (b) {
      b.addEventListener("click", function () { addCmd(b.getAttribute("data-cmd")); });
    });
    $("cmRun").addEventListener("click", run);
    $("cmClear").addEventListener("click", function () { program = []; drawProgram(); setFb(""); });
    drawProgram();
    placeDino(g.start.x, g.start.y, g.start.dir || 0);
  }

  function addCmd(c) {
    if (running) return;
    if (program.length >= SLOTS) { setFb("指令块用完了，删一块再加吧", "warn"); return; }
    program.push({ c: c, n: 1 });
    if (window.SFX) SFX.click();
    drawProgram();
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
        var i = parseInt(b.getAttribute("data-n"), 10);
        program[i].n = program[i].n >= MAX_COUNT ? 1 : program[i].n + 1;
        if (window.SFX) SFX.click();
        drawProgram();
      });
    });
    host.querySelectorAll(".cm-x").forEach(function (b) {
      b.addEventListener("click", function () {
        program.splice(parseInt(b.getAttribute("data-x"), 10), 1);
        drawProgram();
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

  function run() {
    if (!cur || running) return;
    var g = cur;
    if (!program.length) { setFb("先放几块指令吧", "warn"); return; }
    var res = simulate(g, program);
    running = true;
    var i = 0;
    setFb("出发！");
    var path = res.path;
    function tick() {
      if (!running) return;
      if (i >= path.length) {
        running = false;
        finish(res);
        return;
      }
      var p = path[i++];
      placeDino(p.x, p.y, p.dir);
      runTimer = setTimeout(tick, 130);
    }
    tick();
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
      setFb("第 " + res.failedAt + " 步撞墙了 —— 改改那一步再试", "warn");
      if (window.SFX) SFX.wrong();
    } else {
      setFb("指令走完了，还没到终点（走到 " + res.end.x + "," + res.end.y + "）", "warn");
      if (window.SFX) SFX.wrong();
    }
  }

  function stop() {
    running = false;
    if (runTimer) { clearTimeout(runTimer); runTimer = null; }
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
