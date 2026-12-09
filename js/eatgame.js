/* ===== 大吃小：数字猎场（v57）=====
 * 玩法：你的恐龙有一个"力量值"，吃掉力量比自己小的恐龙，力量就加上对方的数。
 *      力量相同的恐龙头碰头时结果不确定（平局 / 惨胜 / 同归于尽），
 *      宝箱里的装备只在局内给你加力量 —— 加的过程会慢慢算给你看：5 + 10 = 15。
 *
 * 为什么这样设计：
 *   - 每一步都是一道加法题，而且是"为了打过一个更大的对手"才算的，不是空算
 *   - 先看清数字大小再动手：打不过的会被挡住，并告诉你差多少
 *   - 平局的三种结果都是真的，能接受"有时候只能得到一半"
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function DATA() { return (typeof window !== "undefined" && window.DATA) ? window.DATA : null; }
  function nameOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? d.SPECIES[id].name : id;
  }
  function tierOf(id) {
    var d = DATA();
    return (d && d.SPECIES && d.SPECIES[id]) ? (d.SPECIES[id].tier || 1) : 1;
  }

  /* ---------- 三关 ----------
   * 每一关都保证"顺着吃 + 开宝箱"能打到首领，但顺序不同会差很多。
   */
  var LEVELS = [
    {
      id: 1, name: "小山谷", start: 5, boss: 20,
      prey: [
        { id: "proto", n: 2 }, { id: "psittaco", n: 3 }, { id: "oviraptor", n: 4 },
        { id: "dromaeo", n: 7 }, { id: "deinonych", n: 9 }, { id: "raptor", n: 14 }
      ],
      boxes: [6, 10],
      hint: "先从最小的一只开始吃 —— 注意有跟你一样大的"
    },
    {
      id: 2, name: "红岩谷", start: 8, boss: 32,
      prey: [
        { id: "proto", n: 3 }, { id: "dilopho", n: 5 }, { id: "cerato", n: 6 },
        { id: "allosaur", n: 11 }, { id: "utahraptor", n: 13 }, { id: "torvo", n: 20 }
      ],
      boxes: [7, 12],
      hint: "8 + 3 正好等于 11 那只，别手欠"
    },
    {
      id: 3, name: "巨兽荒原", start: 10, boss: 45,
      prey: [
        { id: "compsognath", n: 4 }, { id: "dromaeo", n: 14 }, { id: "cerato", n: 7 }, { id: "dilopho", n: 9 },
        { id: "gorgosaur", n: 15 }, { id: "tarbosaur", n: 18 }, { id: "mapusaur", n: 25 },
        { id: "spino", n: 30 }
      ],
      boxes: [9, 14, 20],
      hint: "10 + 4 正好等于 14 那只，想清楚再碰"
    }
  ];

  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return null;
  }

  /* ---------- 存档 ---------- */
  function rec() {
    var s = S.state || (S.state = {});
    if (!s.eatgame || typeof s.eatgame !== "object") s.eatgame = { cleared: {}, plays: 0 };
    if (!s.eatgame.cleared || typeof s.eatgame.cleared !== "object") s.eatgame.cleared = {};
    if (typeof s.eatgame.plays !== "number") s.eatgame.plays = 0;
    return s.eatgame;
  }
  function save() { if (S.save) S.save(); }

  /* ---------- 世界 ---------- */
  var WORLD = { 1: [1200, 900], 2: [1400, 1000], 3: [1600, 1100] };
  var CONTACT = 58;          // 走到这么近才算碰上
  var PLAYER_R = 46;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* 一局的状态：位置、力量、血量、场上还剩谁 —— 不写存档，输了就重来 */
  var live = null;
  var rafId = null, lastT = 0;

  function startLevel(id) {
    var lv = levelOf(id);
    if (!lv) return;
    var wh = WORLD[lv.id] || [1200, 900];
    var W = wh[0], H = wh[1];
    var rnd = mulberry32(lv.id * 7919 + 13);

    // 猎物撒在地图中间偏右，宝箱散在各处，首领守在右边
    var prey = lv.prey.map(function (p, i) {
      var ang = (i / lv.prey.length) * Math.PI * 1.6 - 0.3;
      var rad = 260 + rnd() * 230;
      return {
        key: "p" + i, id: p.id, n: p.n, alive: true,
        x: clamp(W * 0.5 + Math.cos(ang) * rad, 80, W - 80),
        y: clamp(H * 0.5 + Math.sin(ang) * rad, 80, H - 80)
      };
    });
    var boxes = lv.boxes.map(function (b, i) {
      return {
        key: "b" + i, add: b, alive: true,
        x: clamp(W * (0.2 + 0.6 * rnd()), 80, W - 80),
        y: clamp(H * (0.15 + 0.7 * rnd()), 80, H - 80)
      };
    });

    live = {
      level: lv, W: W, H: H,
      px: 90, py: H / 2, dir: 1, speed: 210,
      power: lv.start, hp: 100, eaten: 0,
      over: false, busy: false, coolUntil: 0,
      prey: prey, boxes: boxes,
      boss: { n: lv.boss, alive: true, x: W - 110, y: H / 2 },
      moveTarget: null, stick: { active: false, x: 0, y: 0, mag: 0 },
      camX: 0, camY: 0
    };
    renderWorld();
    startLoop();
  }

  /* ---------- 界面：关卡列表 ---------- */
  function renderList() {
    stopLoop();
    var view = $("view");
    if (!view) return;
    live = null;
    var r = rec();
    var cleared = Object.keys(r.cleared).filter(function (k) { return r.cleared[k]; }).length;
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🦖 大吃小</h2>" +
          '<div class="sub">走进恐龙身边就能碰到它：比你小就吃掉，比你大就会被撞回来</div>' +
          '<div class="sub" style="font-size:11px">已通关 <b style="color:var(--gold)">' + cleared + " / " + LEVELS.length + "</b> 关</div>" +
        "</div>" +
        '<div class="card">' +
          LEVELS.map(function (lv) {
            var ok = !!r.cleared[lv.id];
            return '<div class="eg-lv" data-id="' + lv.id + '">' +
              '<div class="eg-lv-no">' + lv.id + "</div>" +
              '<div class="eg-lv-meta"><b>' + esc(lv.name) + "</b><span>起始力量 " + lv.start + " · 首领 " + lv.boss + "</span></div>" +
              '<div class="eg-lv-state">' + (ok ? "✅ 已通关" : "去挑战") + "</div>" +
            "</div>";
          }).join("") +
        "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">摇杆走动，或者点地图上的地方走过去</div>' +
      "</div>";
    var rows = view.querySelectorAll(".eg-lv");
    Array.prototype.forEach.call(rows, function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        startLevel(parseInt(el.getAttribute("data-id"), 10));
      });
    });
  }

  /* ---------- 界面：猎场 ---------- */
  function renderWorld() {
    var view = $("view");
    if (!view || !live) return;
    var lv = live.level;
    var ents = live.prey.filter(function (p) { return p.alive; }).map(function (p) {
      return '<div class="eg-ent" data-kind="prey" data-key="' + p.key + '" style="left:' + Math.round(p.x) +
        "px;top:" + Math.round(p.y) + 'px"><i>🦕</i><b>' + p.n + "</b><span>" + esc(nameOf(p.id)) + "</span></div>";
    }).join("") +
      live.boxes.filter(function (b) { return b.alive; }).map(function (b) {
        return '<div class="eg-ent eg-ent-box" data-kind="box" data-key="' + b.key + '" style="left:' + Math.round(b.x) +
          "px;top:" + Math.round(b.y) + 'px"><i>🎁</i><b>+' + b.add + "</b><span>宝箱</span></div>";
      }).join("");
    var boss = live.boss.alive ?
      '<div class="eg-ent eg-ent-boss" data-kind="boss" data-key="boss" style="left:' + Math.round(live.boss.x) +
        "px;top:" + Math.round(live.boss.y) + 'px"><i>🦖</i><b>' + live.boss.n + "</b><span>首领</span></div>" : "";

    view.innerHTML =
      '<div class="view eg-view">' +
        '<div class="eg-hud2">' +
          '<div class="eg-hud-item"><span>力量</span><b id="egPower">' + live.power + "</b></div>" +
          '<div class="eg-hud-item"><span>血量</span><b id="egHp">' + live.hp + "%</b></div>" +
          '<div class="eg-hud-item"><span>吃掉</span><b id="egEaten">' + live.eaten + "</b></div>" +
          '<button class="eg-exit" id="egBack">退出</button>' +
        "</div>" +
        '<div class="eg-viewport" id="egViewport">' +
          '<div class="eg-world" id="egWorld" style="width:' + live.W + "px;height:" + live.H + 'px">' +
            '<div class="eg-deco" id="egDeco"></div>' + ents + boss +
            '<div class="eg-player" id="egPlayer"><i>🦕</i><b id="egPlayerNum">' + live.power + "</b></div>" +
          "</div>" +
          '<div class="eg-stick" id="egStick"><i id="egKnob"></i></div>' +
          '<div class="eg-float" id="egFloat"></div>' +
        "</div>" +
        '<div class="eg-overlay" id="egStage"></div>' +
        '<div class="eg-tip" id="egTip">走进一只恐龙身边就会碰上它 —— 先看清数字</div>' +
      "</div>";

    decorate();
    bindStick();
    bindTap();
    var back = view.querySelector("#egBack");
    if (back) back.addEventListener("click", function () { if (window.SFX) SFX.click(); renderList(); });
    applyCamera(true);
    placePlayer();
  }

  /* 地面上的树和石头（位置固定，纯粹好看） */
  function decorate() {
    var deco = $("egDeco");
    if (!deco || !live) return;
    var rnd = mulberry32(live.level.id * 104729 + 7);
    var html = "";
    for (var i = 0; i < 26; i++) {
      var x = Math.round(rnd() * live.W), y = Math.round(rnd() * live.H);
      var kind = rnd() < 0.62 ? "🌲" : (rnd() < 0.5 ? "🪨" : "🌵");
      html += '<i class="eg-prop" style="left:' + x + "px;top:" + y + 'px">' + kind + "</i>";
    }
    deco.innerHTML = html;
  }

  function placePlayer() {
    var el = $("egPlayer");
    if (!el || !live) return;
    el.style.left = Math.round(live.px) + "px";
    el.style.top = Math.round(live.py) + "px";
    el.classList.toggle && el.classList.toggle("flip", live.dir < 0);
  }

  function viewportSize() {
    var vp = $("egViewport");
    var w = (vp && vp.clientWidth) || 0, h = (vp && vp.clientHeight) || 0;
    return { w: w || 400, h: h || 560 };
  }

  function applyCamera(snap) {
    var world = $("egWorld");
    if (!world || !live) return;
    var vs = viewportSize();
    live.camX = clamp(live.px - vs.w / 2, 0, Math.max(0, live.W - vs.w));
    live.camY = clamp(live.py - vs.h / 2, 0, Math.max(0, live.H - vs.h));
    world.style.transform = "translate(" + Math.round(-live.camX) + "px," + Math.round(-live.camY) + "px)";
  }

  /* ---------- 走 ---------- */
  function bindStick() {
    var el = $("egStick");
    if (!el || !el.addEventListener) return;
    var move = null, up = null;
    el.addEventListener("pointerdown", function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (!live || live.busy || live.over) return;
      live.moveTarget = null;
      live.stick.active = true;
      updateStick(ev.clientX, ev.clientY);
      move = function (e2) { if (e2 && e2.preventDefault) e2.preventDefault(); updateStick(e2.clientX, e2.clientY); };
      up = function () { resetStick(); if (window.removeEventListener) { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); } };
      if (window.addEventListener) { window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); }
    });
  }
  function updateStick(cx, cy) {
    var el = $("egStick"), knob = $("egKnob");
    if (!el || !live) return;
    var r = (el.getBoundingClientRect && el.getBoundingClientRect()) || { left: 0, top: 0, width: 96, height: 96 };
    var ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    var dx = cx - ox, dy = cy - oy;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var max = r.width * 0.32;
    var mag = Math.min(1, len / max);
    live.stick.x = dx / len; live.stick.y = dy / len; live.stick.mag = mag;
    live.stick.active = mag > 0.08;
    if (knob) knob.style.transform = "translate(" + Math.round((dx / len) * max * mag) + "px," + Math.round((dy / len) * max * mag) + "px)";
  }
  function resetStick() {
    if (live) { live.stick.active = false; live.stick.mag = 0; }
    var knob = $("egKnob");
    if (knob) knob.style.transform = "translate(0,0)";
  }
  function bindTap() {
    var vp = $("egViewport");
    if (!vp || !vp.addEventListener) return;
    vp.addEventListener("click", function (ev) {
      if (!live || live.busy || live.over) return;
      var t = ev.target;
      if (t && t.closest && t.closest(".eg-stick,.eg-ent,.eg-hud2,.eg-overlay")) return;
      var world = $("egWorld");
      if (!world || !world.getBoundingClientRect) return;
      var r = world.getBoundingClientRect();
      setMove(ev.clientX - r.left, ev.clientY - r.top);
    });
  }
  function setMove(x, y) {
    if (!live) return;
    live.moveTarget = { x: clamp(x, 24, live.W - 24), y: clamp(y, 24, live.H - 24) };
  }

  /* ---------- 每帧 ---------- */
  function tick(dt) {
    if (!live || live.over) return;
    if (dt > 0.1) dt = 0.1;
    var dx = 0, dy = 0;
    if (live.stick.active) { dx = live.stick.x * live.stick.mag; dy = live.stick.y * live.stick.mag; }
    else if (live.moveTarget) {
      var tx = live.moveTarget.x - live.px, ty = live.moveTarget.y - live.py;
      var d = Math.sqrt(tx * tx + ty * ty);
      if (d < 5) live.moveTarget = null;
      else { dx = tx / d; dy = ty / d; }
    }
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0.001) {
      if (len > 1) { dx /= len; dy /= len; }
      var moving = !live.busy;
      var sp = live.speed * (moving ? 1 : 0.25);   // 弹算式的时候只能小挪
      live.px = clamp(live.px + dx * sp * dt, 24, live.W - 24);
      live.py = clamp(live.py + dy * sp * dt, 24, live.H - 24);
      if (Math.abs(dx) > 0.05) live.dir = dx < 0 ? -1 : 1;
      placePlayer();
      applyCamera();
    }
    if (!live.busy) checkContact();
  }

  function checkContact() {
    if (!live || live.busy || live.over) return;
    var now = Date.now();
    if (now < live.coolUntil) return;
    var best = null, bestD = CONTACT;
    live.prey.forEach(function (p) {
      if (!p.alive) return;
      var d = Math.hypot(p.x - live.px, p.y - live.py);
      if (d < bestD) { bestD = d; best = { kind: "prey", key: p.key, ent: p }; }
    });
    live.boxes.forEach(function (b) {
      if (!b.alive) return;
      var d = Math.hypot(b.x - live.px, b.y - live.py);
      if (d < bestD) { bestD = d; best = { kind: "box", key: b.key, ent: b }; }
    });
    if (live.boss.alive) {
      var db = Math.hypot(live.boss.x - live.px, live.boss.y - live.py);
      if (db < bestD) { bestD = db; best = { kind: "boss", key: "boss", ent: live.boss }; }
    }
    if (best) interact(best.kind, best.key);
  }

  function startLoop() {
    stopLoop();
    if (typeof requestAnimationFrame !== "function") return;
    lastT = Date.now();
    var frame = function () {
      if (!live || !$("egWorld")) { rafId = null; return; }
      var t = Date.now();
      var dt = (t - lastT) / 1000;
      lastT = t;
      tick(dt);
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (rafId != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    rafId = null;
  }

  /* ---------- 浮字 ---------- */
  function floatText(text) {
    var f = $("egFloat");
    if (!f) return;
    f.textContent = text;
    f.classList.add("show");
    setTimeout(function () { if (f.classList) f.classList.remove("show"); }, 1400);
  }

  /* ---------- 碰上之后 ---------- */
  function interact(kind, key) {
    if (!live || live.busy || live.over) return;
    var tip = $("egTip");

    if (kind === "box") {
      var box = null;
      live.boxes.forEach(function (b) { if (b.key === key && b.alive) box = b; });
      if (!box) return;
      live.busy = true;
      box.alive = false;
      removeEntEl("box", key);
      if (window.SFX) SFX.click();
      showEquation(live.power, box.add, function (sum) {
        live.power = sum;
        live.busy = false;
        syncHud();
        if (window.SFX) SFX.win();
      });
      return;
    }

    var target = null, isBoss = kind === "boss";
    if (isBoss) {
      if (!live.boss.alive) return;
      target = { n: live.boss.n, name: "首领" };
    } else {
      live.prey.forEach(function (p) { if (p.key === key && p.alive) target = p; });
      if (!target) return;
      target.name = nameOf(target.id);
    }

    if (live.power < target.n) {
      live.coolUntil = Date.now() + 1500;          // 撞一下，退开一会儿再来
      if (tip) tip.textContent = "打不过：" + target.name + " 有 " + target.n + " 点力量，你只有 " +
        live.power + " 点，还差 " + (target.n - live.power) + " 点。先去找小的或宝箱。";
      floatText("✋ 还差 " + (target.n - live.power) + " 点");
      if (window.SFX) SFX.click();
      // 往后退一小步，免得一直贴着
      var ux = live.px - target.x, uy = live.py - target.y;
      var l = Math.hypot(ux, uy) || 1;
      live.px = clamp(live.px + (ux / l) * 42, 24, live.W - 24);
      live.py = clamp(live.py + (uy / l) * 42, 24, live.H - 24);
      placePlayer();
      return;
    }

    if (live.power > target.n) {
      live.busy = true;
      var gain = target.n;
      if (window.SFX) SFX.click();
      floatText("😋 吃掉了！");
      removeEntEl(isBoss ? "boss" : "prey", key);
      if (isBoss) live.boss.alive = false;
      else live.prey.forEach(function (p) { if (p.key === key) p.alive = false; });
      showEquation(live.power, gain, function (sum) {
        live.power = sum;
        live.eaten += 1;
        live.busy = false;
        syncHud();
        if (isBoss) { win(); return; }
        if (window.SFX) SFX.win();
      });
      return;
    }

    // 一样大：三种结果
    live.busy = true;
    var out = pickEqual(window.__egRng || null);
    if (window.SFX) SFX.click();
    var stage = $("egStage");
    if (stage) {
      stage.innerHTML = '<div class="eg-modal"><div class="eg-eq">' +
        '<b>' + live.power + '</b><span class="eg-op">=</span><b>' + target.n + '</b><span class="eg-op">?</span><b class="eg-res">?</b>' +
        '</div><div class="eg-eq-note">力量一样大 —— 结果不好说…</div></div>';
      stage.classList.add("show");
    }
    setTimeout(function () {
      if (out.k === "draw") {
        live.hp = Math.max(10, Math.round(live.hp / 2));
        pushBack(70);
      } else if (out.k === "narrow") {
        live.hp = 10;
        if (isBoss) live.boss.alive = false; else live.prey.forEach(function (p) { if (p.key === key) p.alive = false; });
        removeEntEl(isBoss ? "boss" : "prey", key);
      } else {
        live.over = true;
      }
      live.busy = false;
      live.coolUntil = Date.now() + 1200;
      syncHud();
      if (window.SFX) out.k === "doom" ? SFX.click() : SFX.win();
      showOutcome(out, target, isBoss);
    }, 950);
  }

  function pushBack(dist) {
    if (!live) return;
    live.px = clamp(live.px - 0, 24, live.W - 24);
    live.py = clamp(live.py + dist * 0.2, 24, live.H - 24);
    live.px = clamp(live.px + dist, 24, live.W - 24);
    placePlayer();
    applyCamera();
  }

  function removeEntEl(kind, key) {
    var view = $("view");
    if (!view) return;
    var el = view.querySelector('.eg-ent[data-kind="' + kind + '"][data-key="' + key + '"]') ||
      view.querySelector('.eg-ent[data-key="' + key + '"]');
    if (el && el.parentNode) {
      el.classList.add("eg-ent-gone");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }
  }

  function syncHud() {
    if (!live) return;
    var p = $("egPower"), h = $("egHp"), e = $("egEaten"), pn = $("egPlayerNum");
    if (p) p.textContent = String(live.power);
    if (pn) pn.textContent = String(live.power);
    if (h) h.textContent = live.hp + "%";
    if (e) e.textContent = String(live.eaten);
  }

  /* ---------- 算式演示 ---------- */
  function showEquation(a, b, then) {
    var stage = $("egStage");
    if (!stage) { then(a + b); return; }
    stage.innerHTML = '<div class="eg-modal"><div class="eg-eq">' +
      '<b>' + a + '</b><span class="eg-op">+</span><b>' + b + '</b><span class="eg-op">=</span><b class="eg-res">?</b>' +
      '</div><div class="eg-eq-note">…</div></div>';
    stage.classList.add("show");
    var res = stage.querySelector(".eg-res"), note = stage.querySelector(".eg-eq-note");
    if (note) note.textContent = "先有 " + a + "，再加上 " + b + " 点力量";
    setTimeout(function () { if (note) note.textContent = a + " 加上 " + b + " 点力量…"; }, 560);
    setTimeout(function () {
      if (res) { res.textContent = String(a + b); res.classList.add("is-in"); }
      if (note) note.textContent = a + " + " + b + " = " + (a + b) + " 点力量！";
      if (window.SFX) SFX.win();
    }, 1150);
    setTimeout(function () {
      stage.classList.remove("show");
      stage.innerHTML = "";
      then(a + b);
    }, 2150);
  }

  function showOutcome(out, target, isBoss) {
    var stage = $("egStage");
    if (!stage) return;
    stage.innerHTML = '<div class="eg-modal"><div class="eg-out eg-out-' + out.k + '">' +
      '<div class="eg-out-t">' + (out.k === "draw" ? "平局" : out.k === "narrow" ? "惨胜" : "同归于尽") + "</div>" +
      '<div class="eg-out-s">' + esc(out.text) + "</div>" +
      (out.k === "doom" ? '<button class="btn green" id="egRestart">重来这一关</button>'
        : '<button class="btn green" id="egNext">继续走 ▶</button>') +
      "</div></div>";
    stage.classList.add("show");
    var next = $("egNext");
    if (next) next.addEventListener("click", function () {
      stage.classList.remove("show");
      stage.innerHTML = "";
      if (window.SFX) SFX.click();
      if (isBoss && out.k === "narrow") { win(); return; }
      live.coolUntil = Date.now() + 900;
    });
    var re = $("egRestart");
    if (re) re.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var r = rec();
      r.plays = (r.plays || 0) + 1;
      save();
      startLevel(live.level.id);
    });
  }

  /* ---------- 通关 ---------- */
  function win() {
    var lv = live.level;
    live.over = true;
    stopLoop();
    var r = rec();
    var first = !r.cleared[lv.id];
    r.cleared[lv.id] = true;
    var award = 0, msgs = [];
    if (first) { award += 2; msgs.push("🏁 通关第 " + lv.id + " 关 +2 ⭐"); }
    var all = LEVELS.every(function (x) { return r.cleared[x.id]; });
    if (first && all) { award += 5; msgs.push("🎖️ 三关全部通关 +5 ⭐"); }
    if (award && S.state) S.state.stars = (S.state.stars || 0) + award;
    if (award && S.addXP) S.addXP(award * 3);
    save();

    var view = $("view");
    if (!view) return;
    view.innerHTML =
      '<div class="view"><div class="card eg-win">' +
        '<div class="eg-win-t">🏆 通关了！</div>' +
        '<div class="eg-win-s">最终力量 ' + live.power + " · 血量 " + live.hp + "% · 吃掉 " + live.eaten + " 只</div>" +
        (msgs.length ? '<div class="ol-award">' + msgs.map(esc).join("<br>") + "</div>" : "") +
        '<button class="btn green" id="egAgain">下一关 ▶</button>' +
        '<button class="btn ghost block" id="egHome" style="margin-top:8px">返回关卡列表</button>' +
      "</div></div>";
    var again = $("egAgain");
    if (again) again.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var nextLv = levelOf(lv.id + 1);
      if (nextLv) startLevel(nextLv.id); else renderList();
    });
    var home = $("egHome");
    if (home) home.addEventListener("click", function () { if (window.SFX) SFX.click(); renderList(); });
    if (App && msgs.length) App.toast(msgs.join(" "));
    if (window.SFX) SFX.win();
  }

  /* ---------- 平局三种结果 ---------- */
  var EQUAL = [
    { k: "draw", w: 45, text: "两边都受了伤，它退走了 —— 你也掉了一半血" },
    { k: "narrow", w: 30, text: "你赢了，但只剩下一丝力气（血量 10%）" },
    { k: "doom", w: 25, text: "两边都倒下了……这一局结束了" }
  ];
  function pickEqual(rnd) {
    var r = typeof rnd === "function" ? rnd() : Math.random();
    var acc = 0;
    for (var i = 0; i < EQUAL.length; i++) { acc += EQUAL[i].w / 100; if (r < acc) return EQUAL[i]; }
    return EQUAL[EQUAL.length - 1];
  }

  var API = {
    render: renderList, list: renderList, setApp: setApp,
    _levels: LEVELS,
    _start: startLevel,
    _live: function () { return live; },
    _tick: tick,
    _setMove: setMove,
    _teleport: function (x, y) { if (!live) return; live.px = clamp(x, 24, live.W - 24); live.py = clamp(y, 24, live.H - 24); placePlayer(); applyCamera(); },
    _interact: interact,
    _interactAt: checkContact,
    _equal: EQUAL,
    _pickEqual: pickEqual,
    _rec: rec,
    _stopLoop: stopLoop
  };
  if (typeof window !== "undefined") window.EatGame = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
