/* ===== 食物链沙盘（v55：四季 + 天气 + 真实生态推演）=====
 * 玩法：决定放多少植物/草食龙/肉食龙 → 点「过一年」→ 看这片土地按春夏秋冬演一遍。
 *
 * 每条规则都对应一个真实因素：
 *   - 植物要阳光和雨水：光照不足长得慢，雨水不足长得更慢，两样都缺就基本不长
 *   - 每年天气不一样：有的年阴雨多、有的年干旱、有的年阴冷少光（按年份散列，可复现）
 *   - 季节不同：春夏猛长、秋天收尾、冬天几乎不长还枯萎
 *   - 草食龙：吃得饱才生，冬天不繁殖，冬天天冷死得多
 *   - 肉食龙：捕猎成功率随季节变化，猎物少了就饿死
 *
 * 画面的🌿🦕🦖 是真实个体数，不是示意图；数字和画面必须一致（P10/I42 守着）。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* ---------- 环境容量与速率 ----------
   * 用"每只动物每年吃掉多少"来算，比微分方程好讲，孩子也能理解：
   *   一只草食龙一年吃掉约 0.9 份草；一只肉食龙一年捕食约 1.2 只草食龙。
   */
  var PLANT_CAP = 60, HERB_CAP = 40, CARN_CAP = 20;
  var P_R = 1.15;          // 植物基础生长率（每季按 1/4 年折算）
  var GRAZE_HPY = 1.15;    // 每只草食龙每年吃掉的草量
  var HUNT_CPY = 1.10;     // 每只肉食龙每年捕食的草食龙
  var H_BIRTH = 0.90;      // 草食龙每年繁殖率（乘以吃饱程度）
  var H_D1 = 0.12;         // 草食龙自然死亡率（每年）
  var C_BIRTH = 0.70;      // 肉食龙每年繁殖率（乘以吃饱程度）
  var C_D2 = 0.26;         // 肉食龙自然死亡率（每年）
  var FLOOR = 0.5;

  /* ---------- 四季 ----------
   * sun/rain 是这一季的"典型"日照和降水，跟当年天气相乘后再影响植物生长。
   */
  var SEASONS = [
    { k: "spring", name: "春天", ico: "🌱", sun: 0.80, rain: 0.90, grow: 1.25, graze: 0.95, birth: 1.00, hunt: 0.70, die: 0.80 },
    { k: "summer", name: "夏天", ico: "☀️", sun: 1.00, rain: 0.55, grow: 1.35, graze: 1.10, birth: 0.75, hunt: 0.90, die: 0.70 },
    { k: "autumn", name: "秋天", ico: "🍂", sun: 0.62, rain: 0.50, grow: 0.60, graze: 1.00, birth: 0.25, hunt: 1.30, die: 1.00 },
    { k: "winter", name: "冬天", ico: "❄️", sun: 0.30, rain: 0.25, grow: 0.12, graze: 0.55, birth: 0.00, hunt: 1.15, die: 1.70 }
  ];

  /* ---------- 确定性随机 ---------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 一年的天气 ----------
   * 用「存档种子 + 年份」散列：同一年永远是同一种天气（孩子可以照着重做实验），
   * 但不同年份差别很大，能看到干旱年、多雨年、阴冷年。
   */
  function climateOf(seed, year) {
    var r = mulberry32(((seed | 0) ^ Math.imul(year | 0, 2654435761)) >>> 0);
    var a = r(), b = r(), mode = r();
    var rain, sun, label, sky;
    if (mode < 0.18) { rain = 0.75 + a * 0.25; sun = 0.15 + b * 0.25; label = "多雨阴天"; sky = "rain"; }
    else if (mode < 0.36) { rain = 0.05 + a * 0.20; sun = 0.75 + b * 0.25; label = "干旱晴朗"; sky = "sun"; }
    else if (mode < 0.50) { rain = 0.10 + a * 0.20; sun = 0.10 + b * 0.25; label = "阴冷少光"; sky = "cloud"; }
    else if (mode < 0.66) { rain = 0.50 + a * 0.30; sun = 0.55 + b * 0.30; label = "风调雨顺"; sky = "nice"; }
    else { rain = 0.25 + a * 0.45; sun = 0.35 + b * 0.45; label = "忽晴忽雨"; sky = "wind"; }
    return {
      rain: Math.round(rain * 100) / 100,
      sun: Math.round(sun * 100) / 100,
      label: label, sky: sky
    };
  }

  /* ---------- 一年怎么算 ----------
   * 按四季分段积分：每一季有各自的日照/降水/繁殖/捕猎/死亡系数，
   * 同时把这一季发生了什么单独记下来（动画就按这个演）。
   */
  function stepYearDetailed(st, climate) {
    var P = Math.max(0, Number(st.plants) || 0);
    var H = Math.max(0, Number(st.herb) || 0);
    var C = Math.max(0, Number(st.carn) || 0);
    var cl = climate || { rain: 0.6, sun: 0.6, label: "普通的一年", sky: "nice" };
    var seasons = [];
    var tot = { grown: 0, eatenByHerb: 0, bornH: 0, diedH: 0, eatenByCarn: 0, bornC: 0, diedC: 0 };

    for (var s = 0; s < SEASONS.length; s++) {
      var se = SEASONS[s];
      var q = 0.25;      // 每季占一年的四分之一
      var sunF = clamp(cl.sun * (0.60 + 0.70 * se.sun), 0.05, 1.30);
      var rainF = clamp(cl.rain * (0.60 + 0.70 * se.rain), 0.05, 1.30);
      // 光合作用和水分要同时够：用几何平均，缺一样都长不快
      var growF = Math.sqrt(sunF * rainF) * se.grow;
      if (cl.rain < 0.30) growF *= 0.55;      // 太干：草几乎不长
      if (cl.sun < 0.30) growF *= 0.65;       // 太阴：光合作用不够
      var huntF = se.hunt * (0.65 + 0.55 * clamp(cl.sun, 0, 1));

      var grow = P_R * growF * P * (1 - P / PLANT_CAP) * q;
      if (grow < 0) grow = 0;
      var appetite = GRAZE_HPY * H * se.graze * q;                    // 这一季想吃掉多少草
      var graze = Math.min(P, appetite);                              // 实际吃到的（草不够就吃不饱）
      var satiety = appetite > 0 ? clamp(graze / appetite, 0, 1) : 1;  // 吃饱程度 0~1
      var cAppetite = HUNT_CPY * C * huntF * q;                       // 这一季想吃掉多少草食龙
      var hunt = Math.min(H * se.hunt, cAppetite);
      var csatiety = cAppetite > 0 ? clamp(hunt / cAppetite, 0, 1) : 1;
      var diedH = H_D1 * se.die * H * q;
      var diedC = C_D2 * se.die * C * q;
      // 出生量不能超过这片土地装得下的数量，否则叙述会说"生了 N 只"但数字被上限截掉
      var roomH = Math.max(0, HERB_CAP - (H - diedH - hunt));
      var bornH = Math.min(H_BIRTH * H * se.birth * satiety * q, roomH);   // 吃饱才生
      var roomC = Math.max(0, CARN_CAP - (C - diedC));
      var bornC = Math.min(C_BIRTH * C * se.birth * csatiety * q, roomC);

      P = Math.max(0, P + grow - graze);
      H = Math.max(0, H + bornH - diedH - hunt);
      C = Math.max(0, C + bornC - diedC);

      var acc = { grown: grow, eatenByHerb: graze, bornH: bornH, diedH: diedH, eatenByCarn: hunt, bornC: bornC, diedC: diedC };
      ["grown", "eatenByHerb", "bornH", "diedH", "eatenByCarn", "bornC", "diedC"].forEach(function (k) {
        tot[k] += acc[k];
      });
      seasons.push({
        k: se.k, name: se.name, ico: se.ico, sky: se.k === "winter" ? "snow" : cl.sky,
        plants: Math.round(P), herb: Math.round(H), carn: Math.round(C),
        grown: acc.grown, eatenByHerb: acc.eatenByHerb,
        bornH: acc.bornH, diedH: acc.diedH,
        eatenByCarn: acc.eatenByCarn, bornC: acc.bornC, diedC: acc.diedC
      });
    }

    var events = [];
    // 事件用取整后的数字判断：界面显示 1 只，就不能说它变少了
    var h0 = Math.round(Number(st.herb) || 0), c0 = Math.round(Number(st.carn) || 0);
    // 种子库：哪怕被吃光，土地里也还有种子，明年会重新长出来
    // 种子库：土地里一直留着种子，草被吃光后每年都会冒回来一些。
    // 冒出来的这部分也算进叙述里，否则画面上的草会比数字多，就是在骗人。
    var seedSprout = 0;
    if (P < 4) {
      var seeded = Math.max(P, 3.5) * clamp(0.45 + 0.9 * cl.rain, 0.5, 1);
      seedSprout = Math.max(0, seeded - P);
      P = seeded;
    }
    if (H < FLOOR) H = 0;
    if (C < FLOOR) C = 0;
    P = Math.min(P, PLANT_CAP);
    H = Math.min(H, HERB_CAP);
    C = Math.min(C, CARN_CAP);
    var h1 = Math.round(H), c1 = Math.round(C);
    if (h0 > 0 && h1 === 0) events.push("🦕 草食龙在这片土地上消失了");
    if (c0 > 0 && c1 === 0) events.push("🦖 肉食龙在这片土地上消失了");
    if (h1 > h0 + 1) events.push("🦕 草食龙变多了");
    if (h1 < h0 - 1 && h1 > 0) events.push("🦕 草食龙变少了");
    if (c1 > c0 + 1) events.push("🦖 肉食龙变多了");
    if (c1 < c0 - 1 && c1 > 0) events.push("🦖 肉食龙变少了");
    if (cl.rain < 0.25) events.push("💧 这一年很干，草长得慢");
    if (cl.rain > 0.7 && cl.sun < 0.45) events.push("🌧️ 阴雨太多，阳光不够，草也长得慢");
    if (cl.sun > 0.8 && cl.rain > 0.45) events.push("☀️ 阳光充足、雨水也够，草木最旺");

    return {
      plants: Math.round(P), herb: h1, carn: c1, events: events, seasons: seasons,
      climate: cl, seedSprout: seedSprout,
      grew: Math.max(0, tot.grown), eatenByHerb: Math.max(0, tot.eatenByHerb),
      eatenByCarn: Math.max(0, tot.eatenByCarn),
      bornH: Math.max(0, tot.bornH), diedH: Math.max(0, tot.diedH),
      bornC: Math.max(0, tot.bornC), diedC: Math.max(0, tot.diedC)
    };
  }

  /* 兼容旧接口（属性测试用）：不给天气就按"平均年"算 */
  function stepYear(st) { return stepYearDetailed(st, null); }

  /* ---------- 存档 ---------- */
  function world() {
    var s = S.state || (S.state = {});
    if (!s.foodweb || typeof s.foodweb !== "object") {
      s.foodweb = {
        plants: 20, herb: 4, carn: 0, year: 0, history: [],
        balancedYears: 0, everBalanced: false, seed: (Date.now() % 100000) | 0
      };
    }
    var w = s.foodweb;
    if (!Array.isArray(w.history)) w.history = [];
    if (typeof w.seed !== "number") w.seed = 2333;
    return w;
  }
  function save() { if (S.save) S.save(); }
  function isBalanced(w) { return (w.plants || 0) >= 10 && (w.herb || 0) >= 2 && (w.carn || 0) >= 1; }

  /* ---------- 画面上的个体 ---------- */
  var TOK = { p: "🌿", h: "🦕", c: "🦖" };
  var CAPS = { p: PLANT_CAP, h: HERB_CAP, c: CARN_CAP };

  function posOf(i, type) {
    var a = (i * 2654435761) >>> 0;
    var b = (i * 40503 + 977) >>> 0;
    var x = 3 + (a % 94);
    var y;
    if (type === "p") y = 48 + (b % 46);
    else if (type === "h") y = 24 + (b % 44);
    else y = 10 + (b % 36);
    return [x, y];
  }
  function tokEl(type, i, extra) {
    var p = posOf(i, type);
    return '<i class="fw-tok fw-tok-' + type + (extra ? " " + extra : "") +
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

  /* ---------- 天气图层 ---------- */
  function skyHTML(sky) {
    if (sky === "rain") return '<div class="fw-sky fw-sky-rain"></div>';
    if (sky === "snow") return '<div class="fw-sky fw-sky-snow"></div>';
    if (sky === "sun") return '<div class="fw-sky fw-sky-sun"><i>☀️</i></div>';
    if (sky === "cloud") return '<div class="fw-sky fw-sky-cloud"></div>';
    if (sky === "wind") return '<div class="fw-sky fw-sky-wind"></div>';
    return '<div class="fw-sky fw-sky-sun"><i>⛅</i></div>';
  }

  /* ---------- 界面 ---------- */
  var animating = false, skipFlag = false, phaseTimer = null, liveFinish = null;
  /* v96：先押后验 —— 只"看"推演是学不到因果的，先押一个数，材料才会打自己的脸 */
  var guess = null, lastJudge = null;
  var GUESSES = [
    { k: "more", label: "草会变多" },
    { k: "less", label: "草会变少" },
    { k: "same", label: "差不多" }
  ];

  function render() {
    var view = $("view");
    if (!view) return;
    var w = world();
    var cl = climateOf(w.seed, w.year + 1);
    var rows = [
      { k: "plants", ico: "🌿", name: "植物", max: PLANT_CAP, color: "#5ec27a" },
      { k: "herb", ico: "🦕", name: "草食龙", max: HERB_CAP, color: "#6fb3ff" },
      { k: "carn", ico: "🦖", name: "肉食龙", max: CARN_CAP, color: "#ff8a6b" }
    ];
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🔗 食物链沙盘</h2>" +
          '<div class="sub" style="font-size:11px">第 <b style="color:var(--gold)">' + w.year + "</b> 年 · 连续平衡 <b>" + w.balancedYears + "</b> 年" +
            (w.everBalanced ? ' · <span style="color:var(--green)">已达成平衡</span>' : "") + "</div>" +
          '<div class="fw-forecast">明年天气：<b>' + esc(cl.label) + '</b> · ☀️ 阳光 ' + Math.round(cl.sun * 100) +
            "% · 💧 雨水 " + Math.round(cl.rain * 100) + "%</div>" +
        "</div>" +
        '<div class="fw-field" id="fwField">' +
          '<div class="fw-hills"></div><div class="fw-lake"></div>' +
          skyHTML((w.climate && w.climate.sky) || "nice") + fieldHTML(w) +
        "</div>" +
        '<div class="fw-cap" id="fwCap">点「过一年」，看这里按春夏秋冬演一遍</div>' +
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
        '<div class="card fw-guess-card">' +
          '<div class="fw-guess-q">先押一个：明年草会变多，还是变少？</div>' +
          '<div class="fw-guess-row">' +
            GUESSES.map(function (g) {
              return '<button class="fw-guess' + (guess === g.k ? " is-on" : "") + '" data-guess="' + g.k + '">' + g.label + "</button>";
            }).join("") +
          "</div>" +
          (lastJudge ? '<div class="fw-judge">' + esc(lastJudge) + "</div>" : "") +
        "</div>" +
        '<div class="fw-actions">' +
          '<button class="btn green" id="fwStep">过一年 ▶' + (guess ? "（已押）" : "") + '</button>' +
          '<button class="btn ghost" id="fwReset">重来</button>' +
        "</div>" +
        '<div class="fw-chart" id="fwChart"></div>' +
        '<div class="fw-events" id="fwEvents"></div>' +
        '<div class="sub" style="font-size:10px;text-align:center;margin-top:8px">画面里的🌿🦕🦖 是真实个体数，不是示意图</div>' +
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
    view.querySelectorAll("[data-guess]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (animating) return;
        if (window.SFX) SFX.click();
        guess = b.getAttribute("data-guess");
        lastJudge = null;
        render();
      });
    });
    var stepBtn = view.querySelector("#fwStep");
    if (stepBtn) stepBtn.addEventListener("click", step);
    var resetBtn = view.querySelector("#fwReset");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      var w3 = world();
      S.state.foodweb = {
        plants: 20, herb: 4, carn: 0, year: 0, history: [],
        balancedYears: 0, everBalanced: false, seed: (w3.seed + 977) | 0
      };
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
      host.innerHTML = '<div class="sub" style="text-align:center;font-size:11px">还没开始 · 点「过一年」看第一年的变化</div>';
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

  /* ---------- 动画 ---------- */
  var PHASE_MS = 950;       // 每拍停留时间（孩子要看得清字；点画面可跳过）

  function say(text) {
    var cap = $("fwCap");
    if (cap) cap.innerHTML = text;
  }
  function setSky(sky) {
    var f = $("fwField");
    if (!f) return;
    var old = f.querySelector(".fw-sky");
    if (old) old.parentNode.removeChild(old);
    var holder = document.createElement("div");
    holder.innerHTML = skyHTML(sky);
    if (holder.children && holder.children[0]) f.appendChild(holder.children[0]);
  }
  function addN(field, type, n) {
    if (!field) return;
    var existing = field.querySelectorAll(".fw-tok-" + type).length;
    n = Math.min(n, Math.max(0, CAPS[type] - existing));
    for (var i = 0; i < n; i++) {
      var holder = document.createElement("div");
      holder.innerHTML = tokEl(type, existing + i, "fw-new");
      if (holder.children && holder.children[0]) field.appendChild(holder.children[0]);
    }
  }
  function dropN(field, type, n) {
    if (!field) return;
    var list = field.querySelectorAll(".fw-tok-" + type);
    n = Math.min(n, list.length);
    for (var i = 0; i < n; i++) {
      var el = list[list.length - 1 - i];
      if (el) el.classList.add("fw-gone");
    }
    if (n > 0) setTimeout(function () {
      Array.prototype.forEach.call(field.querySelectorAll(".fw-tok.fw-gone"), function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    }, 420);
  }
  function pulse(field, type) {
    if (!field) return;
    var list = field.querySelectorAll(".fw-tok-" + type);
    Array.prototype.forEach.call(list, function (el) { el.classList.add("fw-pulse"); });
    setTimeout(function () {
      Array.prototype.forEach.call(list, function (el) { el.classList.remove("fw-pulse"); });
    }, 520);
  }

  function skipAnim() {
    if (!animating) return;
    skipFlag = true;
    if (phaseTimer) { clearTimeout(phaseTimer); phaseTimer = null; }
    if (liveFinish) liveFinish();
  }

  /* 把一年拆成一串"拍子"：每一拍改一次画面 + 说一句话。
   * 每一季最多三拍（开场长草 / 吃与被吃 / 生与死），四季最多 12 拍，
   * 每拍停 0.95 秒，孩子来得及看清字；嫌慢可以点画面跳过。 */
  function beatsOf(next) {
    var list = [];
    list.push(function () {
      say("今年天气：<b>" + esc(next.climate.label) + "</b> · ☀️ 阳光 " + Math.round(next.climate.sun * 100) +
        "% · 💧 雨水 " + Math.round(next.climate.rain * 100) + "%");
      setSky(next.climate.sky);
    });
    (next.seasons || []).forEach(function (se) {
      var grew = Math.round(se.grown), eatP = Math.round(se.eatenByHerb);
      var bornH = Math.round(se.bornH), diedH = Math.round(se.diedH);
      var eatH = Math.round(se.eatenByCarn), bornC = Math.round(se.bornC), diedC = Math.round(se.diedC);

      list.push(function () {
        var why = grew > 0 ? ("草长出来 " + grew + " 株") :
          (se.k === "winter" ? "太冷了，草几乎不长" :
            (next.climate.rain < 0.30 ? "太干了，草几乎不长" :
              (next.climate.sun < 0.30 ? "阳光太少，草几乎不长" : "草几乎没长")));
        say("<b>" + se.ico + " " + se.name + "</b>：" + why);
        setSky(se.sky);
        if (grew > 0) addN($("fwField"), "p", grew);
      });

      if (eatP >= 1 || eatH >= 1) list.push(function () {
        var t = "<b>" + se.ico + " " + se.name + "</b>：";
        if (eatP >= 1) t += "草食龙低头吃草，吃掉 " + eatP + " 株";
        if (eatH >= 1) t += (eatP >= 1 ? "；" : "") + "肉食龙扑上去，捕食 " + eatH + " 只草食龙";
        say(t);
        if (eatP >= 1) { dropN($("fwField"), "p", eatP); pulse($("fwField"), "h"); }
        if (eatH >= 1) { dropN($("fwField"), "h", eatH); pulse($("fwField"), "c"); }
      });

      if (bornH >= 1 || bornC >= 1 || diedH >= 1 || diedC >= 1) list.push(function () {
        var t = "<b>" + se.ico + " " + se.name + "</b>：";
        var parts = [];
        if (bornH >= 1) parts.push("草食龙添了 " + bornH + " 只");
        if (bornC >= 1) parts.push("肉食龙添了 " + bornC + " 只");
        if (diedH >= 1) parts.push("草食龙走了 " + diedH + " 只");
        if (diedC >= 1) parts.push("肉食龙走了 " + diedC + " 只");
        say(t + parts.join("，"));
        if (bornH >= 1) addN($("fwField"), "h", bornH);
        if (bornC >= 1) addN($("fwField"), "c", bornC);
        if (diedH >= 1) dropN($("fwField"), "h", diedH);
        if (diedC >= 1) dropN($("fwField"), "c", diedC);
      });
    });
    if ((next.seedSprout || 0) >= 0.5) list.push(function () {
      say("🌱 土地里还留着种子，又冒出 " + Math.round(next.seedSprout) + " 株");
      addN($("fwField"), "p", Math.round(next.seedSprout));
    });
    return list;
  }

  function playYear(next, done) {
    var field = $("fwField");
    if (!field) { done(); return; }
    var list = beatsOf(next);
    if (!list.length) list.push(function () { say("这一年很安静，什么都没变"); });
    var i = 0, finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      liveFinish = null;
      done();
    };
    liveFinish = function () {
      var f2 = $("fwField");
      if (f2) {
        f2.innerHTML = '<div class="fw-hills"></div><div class="fw-lake"></div>' +
          skyHTML(next.climate.sky) + fieldHTML(next);
      }
      finish();
    };
    var run = function () {
      if (skipFlag) return;
      if (!$("fwField")) { finish(); return; }
      if (i >= list.length) { finish(); return; }
      list[i++]();
      phaseTimer = setTimeout(run, PHASE_MS);
    };
    run();
  }

  function step() {
    if (animating) return;
    var w = world();
    var before = { plants: w.plants, herb: w.herb, carn: w.carn };
    var cl = climateOf(w.seed, w.year + 1);
    var next = stepYearDetailed(before, cl);

    // 存档立刻更新（刷新也看到新的一年），画面等动画播完定稿
    w.plants = next.plants;
    w.herb = next.herb;
    w.carn = next.carn;
    w.year += 1;
    w.climate = { rain: cl.rain, sun: cl.sun, label: cl.label, sky: cl.sky };
    w.history.push({ plants: next.plants, herb: next.herb, carn: next.carn, year: w.year });
    if (w.history.length > 40) w.history = w.history.slice(-40);
    var balanced = isBalanced(w);
    if (balanced) {
      w.balancedYears = (w.balancedYears || 0) + 1;
      if (!w.everBalanced && w.balancedYears >= 3) {
        w.everBalanced = true;
        if (S.addXP) S.addXP(10);
        S.grantStars(5);
        if (App) App.toast("🔗 连续 3 年三者共存，生态平衡达成！+5 ⭐");
      }
    } else {
      w.balancedYears = 0;
    }
    save();

    var myGuess = guess;
    if (myGuess) {
      var rec = (S.state.foodweb.guess && typeof S.state.foodweb.guess === "object") ? S.state.foodweb.guess : { n: 0, ok: 0 };
      var diff = next.plants - before.plants;
      var actual = diff > 3 ? "more" : (diff < -3 ? "less" : "same");
      var right = (actual === myGuess);
      rec.n += 1;
      if (right) rec.ok += 1;
      S.state.foodweb.guess = rec;
      var why = actual === "more" ? ("阳光 " + Math.round(cl.sun * 100) + "%、雨水 " + Math.round(cl.rain * 100) + "%，草长了 " + Math.round(next.grew) + " 株")
        : (actual === "less" ? ("草被吃掉 " + Math.round(next.eatenByHerb) + " 株，只长出 " + Math.round(next.grew) + " 株") : "草多长了 " + Math.round(next.grew) + " 株，也被吃了不少，差不多持平");
      var mine = myGuess === "more" ? "会变多" : (myGuess === "less" ? "会变少" : "差不多");
      var fact = actual === "more" ? "变多了" : (actual === "less" ? "变少了" : "差不多");
      lastJudge = (right ? "🎯 押对了！" : "🤔 没押中：") + "你押" + mine + "，结果草" + fact + (Math.abs(diff) > 0 ? "（" + (diff > 0 ? "+" : "") + Math.round(diff) + " 株）" : "") + "。" + why + "。";
      guess = null;
      save();
    } else {
      lastJudge = null;
    }

    animating = true;
    skipFlag = false;
    var btn = $("fwStep");
    if (btn) btn.disabled = true;

    playYear(next, function () {
      animating = false;
      skipFlag = false;
      if (!$("fwField")) return;
      render();
      var w2 = world();
      var capNow = $("fwCap");
      if (capNow) capNow.innerHTML = "第 " + w2.year + " 年结束：🌿 " + w2.plants + " 株 · 🦕 " +
        w2.herb + " 只 · 🦖 " + w2.carn + " 只　（点画面可以再看一次）";
      var host = $("fwEvents");
      if (host) {
        host.innerHTML = next.events.map(function (t) {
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
    _stepYear: stepYear,
    _stepYearDetailed: stepYearDetailed,
    _climateOf: climateOf,
    _seasons: SEASONS,
    _world: world,
    _field: fieldHTML,
    _pos: posOf,
    _caps: { plant: PLANT_CAP, herb: HERB_CAP, carn: CARN_CAP },
    _isAnimating: function () { return animating; }
  };
  if (typeof window !== "undefined") { window.FoodWeb = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
