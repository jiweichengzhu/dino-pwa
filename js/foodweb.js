/* ===== 食物链沙盘（v46）=====
 * 玩法：自己决定放几株植物、几只草食龙、几只肉食龙，然后「过一年」，看数量怎么变。
 * 学的是：捕食关系、环境容量、延迟反馈 —— 肉食龙不是立刻变少，是等草食龙先变少。
 *
 * 设计红线：
 *   - 没有失败、不扣星星；物种灭绝也能重新放回来，只提示发生了什么
 *   - 规则确定、无随机：同样的起点永远同样的结果（孩子才能"做实验"）
 *   - 只给结果和短解释，不直接告诉答案
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;

  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }

  /* ---------- 生态规则 ----------
   * 用经典的「捕食者—猎物」连续模型（每年拆成 4 个小步积分），参数调过，
   * 让「三者共存」「草食龙过多→植被崩」「肉食龙过多→两边都崩」这三种结果都会出现。
   *
   *   dP/dt = r·P·(1 - P/K) - a·P·H         植物：自然生长 - 被草食龙吃
   *   dH/dt = e1·a·P·H - d1·H - b·H·C       草食龙：吃草长 - 自然死亡 - 被肉食龙吃
   *   dC/dt = e2·b·H·C - d2·C               肉食龙：吃猎物长 - 自然死亡
   */
  var PLANT_CAP = 60;      // 环境容量 K
  var P_R = 0.95;          // 植物生长率
  var P_A = 0.012;         // 草食龙取食效率
  var H_E1 = 0.55;         // 吃草转化成草食龙的比例
  var H_D1 = 0.22;         // 草食龙自然死亡率
  var C_B = 0.02;          // 肉食龙捕食效率
  var C_E2 = 0.45;         // 吃猎物转化成肉食龙的比例
  var C_D2 = 0.30;         // 肉食龙自然死亡率
  var SUB = 4;             // 每年拆成 4 个子步
  var FLOOR = 0.5;         // 低于 0.5 只就算这一物种消失

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function stepYear(st) {
    var P = Math.max(0, Number(st.plants) || 0);
    var H = Math.max(0, Number(st.herb) || 0);
    var C = Math.max(0, Number(st.carn) || 0);
    var dt = 1 / SUB;
    var events = [];
    var eatenByHerb = 0, eatenByCarn = 0;

    for (var i = 0; i < SUB; i++) {
      var eatP = P_A * P * H;             // 这一小步被吃掉的植物
      var eatH = C_B * H * C;             // 这一小步被吃掉的草食龙
      var dP = P_R * P * (1 - P / PLANT_CAP) - eatP;
      var dH = H_E1 * eatP - H_D1 * H - eatH;
      var dC = C_E2 * eatH - C_D2 * C;
      P = Math.max(0, P + dP * dt);
      H = Math.max(0, H + dH * dt);
      C = Math.max(0, C + dC * dt);
      eatenByHerb += eatP * dt;
      eatenByCarn += eatH * dt;
    }

    var before = { herb: H, carn: C };
    // 数量太小就判定这个物种消失，避免出现 0.03 只这种奇怪的数字
    // 植物有种子库：哪怕被吃光，每年也会重新冒出一点（不然孩子会走进"永远的死岛"）
    if (P < 1) P = 1;
    if (H < FLOOR) H = 0;
    if (C < FLOOR) C = 0;
    P = Math.min(P, PLANT_CAP);

    if ((Number(st.herb) || 0) > 0 && H === 0) events.push("🦕 草食龙在这片土地上消失了");
    if ((Number(st.carn) || 0) > 0 && C === 0) events.push("🦖 肉食龙在这片土地上消失了");
    if (P === 0 && (Number(st.plants) || 0) > 0) events.push("🌿 植物被吃光了");
    if (H > (Number(st.herb) || 0) * 1.15) events.push("🦕 草食龙变多了");
    if (H < (Number(st.herb) || 0) * 0.85 && H > 0) events.push("🦕 草食龙变少了");
    if (C > (Number(st.carn) || 0) * 1.15) events.push("🦖 肉食龙变多了");
    if (C < (Number(st.carn) || 0) * 0.85 && C > 0) events.push("🦖 肉食龙变少了");

    return {
      plants: Math.round(P), herb: Math.round(H), carn: Math.round(C), events: events,
      eatenByHerb: Math.round(eatenByHerb), eatenByCarn: Math.round(eatenByCarn)
    };
  }

  /* ---------- 存档 ---------- */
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

  /* 生态平衡的判定：草长得够、两种动物都还在 */
  function isBalanced(w) { return (w.plants || 0) >= 10 && (w.herb || 0) >= 2 && (w.carn || 0) >= 1; }

  /* ---------- 界面 ---------- */
  function render() {
    var view = $("view");
    if (!view) return;
    var w = world();
    var rows = [
      { k: "plants", ico: "🌿", name: "植物", max: PLANT_CAP, color: "#5ec27a" },
      { k: "herb", ico: "🦕", name: "草食龙", max: 40, color: "#6fb3ff" },
      { k: "carn", ico: "🦖", name: "肉食龙", max: 20, color: "#ff8a6b" }
    ];
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🔗 食物链沙盘</h2>" +
          '<div class="sub">自己决定放多少，然后过一年看看会怎样</div>' +
          '<div class="sub" style="font-size:11px">第 <b style="color:var(--gold)">' + w.year + "</b> 年 · 连续平衡 <b>" + w.balancedYears + "</b> 年" +
            (w.everBalanced ? ' · <span style="color:var(--green)">已达成生态平衡</span>' : "") + "</div>" +
        "</div>" +
        '<div class="card">' +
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
        '<div class="fw-chart" id="fwChart"></div>' +
        '<div class="fw-actions">' +
          '<button class="btn green" id="fwStep">过一年 ▶</button>' +
          '<button class="btn ghost" id="fwReset">重来</button>' +
        "</div>" +
        '<div class="fw-events" id="fwEvents"></div>' +
      "</div>";

    view.querySelectorAll(".fw-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-k"), d = parseInt(b.getAttribute("data-d"), 10);
        var w2 = world();
        var cap = k === "plants" ? PLANT_CAP : (k === "herb" ? 40 : 20);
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
          '<i class="fw-h" style="height:' + Math.min(100, h.herb / 40 * 100) + '%"></i>' +
          '<i class="fw-c" style="height:' + Math.min(100, h.carn / 20 * 100) + '%"></i>' +
        "</div>";
      }).join("") + "</div>";
  }

  function step() {
    var w = world();
    var next = stepYear(w);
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
    if (window.SFX) balanced ? SFX.win() : SFX.click();
    render();
    var host = $("fwEvents");
    if (host) {
      host.innerHTML = (next.events.length ? next.events : ["这一年没什么变化"]).map(function (t) {
        return '<div class="fw-ev">' + t + "</div>";
      }).join("") + '<div class="fw-ev sub">植物存量 ' + next.plants + " · 草食龙吃掉 " + next.eatenByHerb + " 株 · 肉食龙吃掉 " + next.eatenByCarn + " 只</div>";
    }
  }

  var API = {
    render: render, setApp: setApp,
    /* 测试出口 */
    _stepYear: stepYear,
    _world: world,
    _caps: { plant: PLANT_CAP, herb: 40, carn: 20 }
  };
  if (typeof window !== "undefined") { window.FoodWeb = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
