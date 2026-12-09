/* ===== 食物链沙盘（v53 改为真实推演画面）=====
 * 玩法：自己决定放几株植物、几只草食龙、几只肉食龙，然后「过一年」，
 * 看着这片土地自己演一遍：草长出来 → 草食龙吃草 → 草食龙繁殖/死去 →
 * 肉食龙捕食 → 肉食龙繁殖/死去。数字和柱状图是留给家长看的，孩子看的是画面。
 *
 * 学的是：捕食关系、环境容量、延迟反馈 —— 肉食龙不是立刻变少，是等草食龙先变少。
 *
 * 设计红线：
 *   - 没有失败、不扣星星；物种灭绝也能重新放回来，只提示发生了什么
 *   - 规则确定、无随机：同样的起点永远同样的结果（孩子才能"做实验"）
 *   - 画面里的个体数 = 数字（差一两只以最终重画为准），不能骗人
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }

  /* ---------- 生态规则 ----------
   * 用经典的「捕食者—猎物」连续模型（每年拆成 4 个小步积分）。参数调过，
   * 让「三者共存」「草食龙过多→植被崩」「肉食龙过多→两边都崩」这三种结果都会出现。
   *
   *   dP/dt = r·P·(1 - P/K) - a·P·H         植物：自然生长 - 被草食龙吃
   *   dH/dt = e1·a·P·H - d1·H - b·H·C       草食龙：吃草长 - 自然死亡 - 被肉食龙吃
   *   dC/dt = e2·b·H·C - d2·C               肉食龙：吃猎物长 - 自然死亡
   */
  var PLANT_CAP = 60;
  var P_R = 0.95;
  var P_A = 0.012;
  var H_E1 = 0.55;
  var H_D1 = 0.22;
  var C_B = 0.02;
  var C_E2 = 0.45;
  var C_D2 = 0.30;
  var SUB = 4;
  var FLOOR = 0.5;
  var HERB_CAP = 40, CARN_CAP = 20;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* 纯函数：给定一年前的数量，算出一年后的数量，并把"这一年的过程"也拆出来
   * （长了多少草、被吃掉多少、生了几只、死了几只），动画就靠这些数字讲。 */
  function stepYear(st) {
    var P = Math.max(0, Number(st.plants) || 0);
    var H = Math.max(0, Number(st.herb) || 0);
    var C = Math.max(0, Number(st.carn) || 0);
    var dt = 1 / SUB;
    var events = [];
    var grew = 0, eatenByHerb = 0, eatenByCarn = 0, bornH = 0, diedH = 0, bornC = 0, diedC = 0;

    for (var i = 0; i < SUB; i++) {
      var H0 = H, C0 = C;                       // 死亡按"这一小步开始时"的数量算
      var grow = P_R * P * (1 - P / PLANT_CAP);
      var eatP = P_A * P * H;
      var eatH = C_B * H * C;
      var dP = grow - eatP;
      var dH = H_E1 * eatP - H_D1 * H - eatH;
      var dC = C_E2 * eatH - C_D2 * C;
      if (grow > 0) grew += grow * dt;
      eatenByHerb += eatP * dt;
      eatenByCarn += eatH * dt;
      bornH += H_E1 * eatP * dt;
      diedH += H_D1 * H0 * dt;
      bornC += C_E2 * eatH * dt;
      diedC += C_D2 * C0 * dt;
      P = Math.max(0, P + dP * dt);
      H = Math.max(0, H + dH * dt);
      C = Math.max(0, C + dC * dt);
    }

    // 数量太小就判定这个物种消失，避免出现 0.03 只这种奇怪的数字
    // 植物有种子库：哪怕被吃光，每年也会重新冒出一点（不然孩子会走进"永远的死岛"）
    if (P < 1) P = 1;
    if (H < FLOOR) H = 0;
    if (C < FLOOR) C = 0;
    // 这片土地装不下更多：容量就是界面里 +/- 的上限，画面上的个体数也才对得上数字
    P = Math.min(P, PLANT_CAP);
    H = Math.min(H, HERB_CAP);
    C = Math.min(C, CARN_CAP);

    // 事件要用"取整后的数字"判断：界面上显示 1 只，就不能说它变少了
    var h0 = Math.round(Number(st.herb) || 0), c0 = Math.round(Number(st.carn) || 0);
    var h1 = Math.round(H), c1 = Math.round(C);
    if (h0 > 0 && h1 === 0) events.push("🦕 草食龙在这片土地上消失了");
    if (c0 > 0 && c1 === 0) events.push("🦖 肉食龙在这片土地上消失了");
    if (h1 > h0 + 1) events.push("🦕 草食龙变多了");
    if (h1 < h0 - 1 && h1 > 0) events.push("🦕 草食龙变少了");
    if (c1 > c0 + 1) events.push("🦖 肉食龙变多了");
    if (c1 < c0 - 1 && c1 > 0) events.push("🦖 肉食龙变少了");

    return {
      plants: Math.round(P), herb: Math.round(H), carn: Math.round(C), events: events,
      grew: Math.max(0, grew), eatenByHerb: Math.max(0, eatenByHerb),
      eatenByCarn: Math.max(0, eatenByCarn),
      bornH: Math.max(0, bornH), diedH: Math.max(0, diedH),
      bornC: Math.max(0, bornC), diedC: Math.max(0, diedC)
    };
  }

  function world() {
    var s = S.state || (S.state = {});
    if (!s.foodweb || typeof s.foodweb !== "object") {
      s.foodweb = { plants: 20, herb: 4, carn: 0, year: 0, history: [], balancedYears: 0, everBalanced: false };
    }
    var w = s.foodweb;
    if (!Array.isArray(w.history)) w.history = [];
    return w;
  }
  function save() { if (S.save) S.save(); }
  function isBalanced(w) { return (w.plants || 0) >= 10 && (w.herb || 0) >= 2 && (w.carn || 0) >= 1; }

  /* ---------- 画面上的个体 ----------
   * 每个🌿/🦕/🦖 是一个真实存在的个体，位置按序号散列固定，重画不会乱跳。
   */
  var TOK = { p: "🌿", h: "🦕", c: "🦖" };
  var CAPS = { p: PLANT_CAP, h: HERB_CAP, c: CARN_CAP };

  function posOf(i, type) {
    var a = (i * 2654435761) >>> 0;
    var b = (i * 40503 + 977) >>> 0;
    var x = 3 + (a % 94);
    var y;
    if (type === "p") y = 46 + (b % 48);          // 植物贴地长
    else if (type === "h") y = 22 + (b % 46);     // 草食龙在地面游走
    else y = 8 + (b % 38);                        // 肉食龙偏高一点，看得见它们扑过来
    return [x, y];
  }

  function tokEl(type, i, extraClass) {
    var p = posOf(i, type);
    return '<i class="fw-tok fw-tok-' + type + (extraClass ? " " + extraClass : "") +
      '" style="left:' + p[0] + "%;top:" + p[1] + '%">' + TOK[type] + "</i>";
  }

  function fieldHTML(g) {
    var html = "";
    var nP = Math.min(CAPS.p, Math.round(g.plants || 0));
    var nH = Math.min(CAPS.h, Math.round(g.herb || 0));
    var nC = Math.min(CAPS.c, Math.round(g.carn || 0));
    for (var i = 0; i < nP; i++) html += tokEl("p", i);
    for (var j = 0; j < nH; j++) html += tokEl("h", j);
    for (var k = 0; k < nC; k++) html += tokEl("c", k);
    return html;
  }

  /* ---------- 界面 ---------- */
  var animating = false;

  function render() {
    var view = $("view");
    if (!view) return;
    var w = world();
    var rows = [
      { k: "plants", ico: "🌿", name: "植物", max: PLANT_CAP, color: "#5ec27a" },
      { k: "herb", ico: "🦕", name: "草食龙", max: HERB_CAP, color: "#6fb3ff" },
      { k: "carn", ico: "🦖", name: "肉食龙", max: CARN_CAP, color: "#ff8a6b" }
    ];
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🔗 食物链沙盘</h2>" +
          '<div class="sub">自己决定放多少，然后过一年看看这片土地怎么变</div>' +
          '<div class="sub" style="font-size:11px">第 <b style="color:var(--gold)">' + w.year + "</b> 年 · 连续平衡 <b>" + w.balancedYears + "</b> 年" +
            (w.everBalanced ? ' · <span style="color:var(--green)">已达成生态平衡</span>' : "") + "</div>" +
        "</div>" +
        '<div class="fw-field" id="fwField">' + fieldHTML(w) + "</div>" +
        '<div class="fw-cap" id="fwCap">点「过一年」，看这片土地自己演一遍</div>' +
        '<div class="card" style="padding:10px">' +
          rows.map(function (r) {
            var v = w[r.k] || 0;
            var pct = Math.min(100, Math.round(v / r.max * 100));
            return '<div class="fw-row">' +
              '<div class="fw-head"><span>' + r.ico + " " + esc(r.name) + "</span><b>" + v + "</b></div>" +
              '<div class="fw-bar"><i style="width:' + pct + "%;background:" + r.color + '"></i></div>' +
              '<div class="fw-ctrl">' +
                '<button class="fw-btn" data-k="' + r.k + '" data-d="-1">−</button>' +
                '<button class="fw-btn" data-k="' + r.k + '" data-d="1">+</button>' +
              "</div>" +
            "</div>";
          }).join("") +
        "</div>" +
        '<div class="fw-actions">' +
          '<button class="btn green" id="fwStep">过一年 ▶</button>' +
          '<button class="btn ghost" id="fwReset">重来</button>' +
        "</div>" +
        '<div class="fw-chart" id="fwChart"></div>' +
        '<div class="fw-events" id="fwEvents"></div>' +
        '<div class="sub" style="font-size:10px;text-align:center;margin-top:8px">画面里的🌿🦕🦖 是真实的个体数量，不是示意图</div>' +
      "</div>";

    view.querySelectorAll(".fw-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        if (animating) return;
        var k = b.getAttribute("data-k"), d = parseInt(b.getAttribute("data-d"), 10);
        var w2 = world();
        var cap = k === "plants" ? PLANT_CAP : (k === "herb" ? HERB_CAP : CARN_CAP);
        w2[k] = clamp((w2[k] || 0) + d, 0, cap);
        if (window.SFX) SFX.click();
        save();
        render();
      });
    });
    var stepBtn = view.querySelector("#fwStep");
    if (stepBtn) stepBtn.addEventListener("click", step);
    var resetBtn = view.querySelector("#fwReset");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      S.state.foodweb = { plants: 20, herb: 4, carn: 0, year: 0, history: [], balancedYears: 0, everBalanced: false };
      save();
      render();
    });
    var field = view.querySelector("#fwField");
    if (field) field.addEventListener("click", skipAnim);
    drawChart(w);
  }

  function drawChart(w) {
    var host = $("fwChart");
    if (!host) return;
    var hist = w.history.slice(-10);
    if (!hist.length) {
      host.innerHTML = '<div class="sub" style="text-align:center;font-size:11px">还没开始 · 点「过一年」看看第一年的变化</div>';
      return;
    }
    host.innerHTML = '<div class="sub" style="font-size:11px;margin-bottom:4px">最近 ' + hist.length + " 年（🌿 植物 · 🦕 草食 · 🦖 肉食）</div>" +
      '<div class="fw-bars">' +
      hist.map(function (h) {
        return '<div class="fw-col">' +
          '<i class="fw-p" style="height:' + Math.min(100, h.plants / PLANT_CAP * 100) + '%"></i>' +
          '<i class="fw-h" style="height:' + Math.min(100, h.herb / HERB_CAP * 100) + '%"></i>' +
          '<i class="fw-c" style="height:' + Math.min(100, h.carn / CARN_CAP * 100) + '%"></i>' +
        "</div>";
      }).join("") + "</div>";
  }

  /* ---------- 一年的推演动画 ----------
   * 六拍：长草 → 吃草 → 草食龙生 → 草食龙死 → 肉食龙捕食 → 肉食龙生 / 死。
   * 每一拍会改画面上的个体数，并写一句话。点画面可以直接跳到结果。
   */
  var PHASE_MS = 430;
  var skipFlag = false, phaseTimer = null;

  function say(text) {
    var cap = $("fwCap");
    if (cap) cap.textContent = text;
  }

  function addN(field, type, n) {
    if (!field) return;
    var existing = field.querySelectorAll(".fw-tok-" + type).length;
    var room = Math.max(0, CAPS[type] - existing);
    n = Math.min(n, room);
    for (var i = 0; i < n; i++) {
      var holder = document.createElement("div");
      holder.innerHTML = tokEl(type, existing + i, "fw-new");
      var el = holder.children && holder.children[0];
      if (el) field.appendChild(el);
    }
  }

  function dropN(field, type, n) {
    if (!field) return;
    var list = field.querySelectorAll(".fw-tok-" + type);
    n = Math.min(n, list.length);
    for (var i = 0; i < n; i++) {
      var el = list[list.length - 1 - i];
      if (!el) continue;
      el.classList.add("fw-gone");
    }
    // 动画结束后真正移除（用一次性定时器，不阻塞后续拍子）
    if (n > 0) setTimeout(function () {
      var dead = field.querySelectorAll(".fw-tok.fw-gone");
      Array.prototype.forEach.call(dead, function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    }, 320);
  }

  function pulse(field, type) {
    if (!field) return;
    var list = field.querySelectorAll(".fw-tok-" + type);
    Array.prototype.forEach.call(list, function (el) { el.classList.add("fw-pulse"); });
    setTimeout(function () {
      Array.prototype.forEach.call(list, function (el) { el.classList.remove("fw-pulse"); });
    }, 420);
  }

  function skipAnim() {
    if (!animating) return;
    skipFlag = true;
    if (phaseTimer) { clearTimeout(phaseTimer); phaseTimer = null; }
    if (liveFinish) liveFinish();
  }

  var liveFinish = null;

  function playYear(before, next, done) {
    var field = $("fwField");
    if (!field) { done(); return; }
    var grew = Math.round(next.grew);
    var eatP = Math.round(next.eatenByHerb);
    var bornH = Math.round(next.bornH), diedH = Math.round(next.diedH);
    var eatH = Math.round(next.eatenByCarn);
    var bornC = Math.round(next.bornC), diedC = Math.round(next.diedC);

    var steps = [];
    if (grew > 0) steps.push(function () {
      say("☀️ 春天来了：草长出来 " + grew + " 株");
      addN(field, "p", grew);
    });
    if (eatP > 0) steps.push(function () {
      say("🦕 草食龙低头吃草：吃掉 " + eatP + " 株");
      dropN(field, "p", eatP);
      pulse(field, "h");
    });
    if (bornH > 0) steps.push(function () {
      say("🐣 吃得饱，草食龙生下 " + bornH + " 只小恐龙");
      addN(field, "h", bornH);
    });
    if (diedH > 0) steps.push(function () {
      say("🥀 有些草食龙老了，离开 " + diedH + " 只");
      dropN(field, "h", diedH);
    });
    if (eatH > 0) steps.push(function () {
      say("🦖 肉食龙扑了上去：捕食 " + eatH + " 只草食龙");
      dropN(field, "h", eatH);
      pulse(field, "c");
    });
    if (bornC > 0) steps.push(function () {
      say("🦖 猎物够多，肉食龙多出 " + bornC + " 只");
      addN(field, "c", bornC);
    });
    if (diedC > 0) steps.push(function () {
      say("💀 猎物不够，肉食龙少了 " + diedC + " 只");
      dropN(field, "c", diedC);
    });
    if (!steps.length) steps.push(function () { say("这一年很安静，什么都没变"); });

    var i = 0;
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      liveFinish = null;
      done();
    };
    liveFinish = function () {
      // 跳过：把画面直接换成结果状态
      var f2 = $("fwField");
      if (f2) f2.innerHTML = fieldHTML(next);
      finish();
    };
    var run = function () {
      if (skipFlag) return;
      // 已经离开沙盘页面就停止推演，别把界面抢回来
      if (!$("fwField")) { finish(); return; }
      if (i >= steps.length) { finish(); return; }
      steps[i++]();
      phaseTimer = setTimeout(run, PHASE_MS);
    };
    run();
  }

  function step() {
    if (animating) return;
    var w = world();
    var before = { plants: w.plants, herb: w.herb, carn: w.carn };
    var next = stepYear(before);

    // 存档立刻更新（刷新页面看到的也是新的一年），画面等动画播完再定稿
    w.plants = next.plants;
    w.herb = next.herb;
    w.carn = next.carn;
    w.year += 1;
    w.history.push({ plants: next.plants, herb: next.herb, carn: next.carn, year: w.year });
    if (w.history.length > 40) w.history = w.history.slice(-40);
    var balanced = isBalanced(w);
    if (balanced) {
      w.balancedYears = (w.balancedYears || 0) + 1;
      if (!w.everBalanced && w.balancedYears >= 3) {
        w.everBalanced = true;
        if (S.addXP) S.addXP(10);
        if (S.state) S.state.stars = (S.state.stars || 0) + 5;
        if (App) App.toast("🔗 连续 3 年三者共存，生态平衡达成！+5 ⭐");
      }
    } else {
      w.balancedYears = 0;
    }
    save();

    animating = true;
    skipFlag = false;
    var btn = $("fwStep");
    if (btn) btn.disabled = true;

    playYear(before, next, function () {
      animating = false;
      skipFlag = false;
      if (!$("fwField")) return;      // 玩家中途走开了：存档已经写好，不用再画
      render();
      var w2 = world();
      var capNow = $("fwCap");
      if (capNow) capNow.textContent = "第 " + w2.year + " 年结束：🌿 " + w2.plants + " 株 · 🦕 " +
        w2.herb + " 只 · 🦖 " + w2.carn + " 只（点画面可以再看一次）";
      var host = $("fwEvents");
      if (host) {
        host.innerHTML = (next.events.length ? next.events : []).map(function (t) {
          return '<div class="fw-ev">' + t + "</div>";
        }).join("") +
          '<div class="fw-ev sub">这一年：草长出 ' + Math.round(next.grew) + " 株 · 被吃掉 " + Math.round(next.eatenByHerb) +
          " 株 · 草食龙生 " + Math.round(next.bornH) + " 死 " + Math.round(next.diedH) +
          " 被捕食 " + Math.round(next.eatenByCarn) + " · 肉食龙生 " + Math.round(next.bornC) + " 死 " + Math.round(next.diedC) + "</div>";
      }
      if (window.SFX) balanced ? SFX.win() : SFX.click();
    });
  }

  var API = {
    render: render, setApp: setApp, _step: step,
    /* 测试出口 */
    _stepYear: stepYear,
    _world: world,
    _field: fieldHTML,
    _pos: posOf,
    _caps: { plant: PLANT_CAP, herb: HERB_CAP, carn: CARN_CAP },
    _isAnimating: function () { return animating; }
  };
  if (typeof window !== "undefined") { window.FoodWeb = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
