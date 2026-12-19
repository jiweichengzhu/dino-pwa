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
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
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

  /* ---------- 画面上的个体（真实数量，不是示意图） ---------- */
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
    var nP = Math.min(CAPS.p, Math.round(Number(g && g.plants) || 0));
    var nH = Math.min(CAPS.h, Math.round(Number(g && g.herb) || 0));
    var nC = Math.min(CAPS.c, Math.round(Number(g && g.carn) || 0));
    for (var i = 0; i < nP; i++) html += tokEl("p", i);
    for (var j = 0; j < nH; j++) html += tokEl("h", j);
    for (var k = 0; k < nC; k++) html += tokEl("c", k);
    return html;
  }
  function skyHTML(sky) {
    if (sky === "rain") return '<div class="fw-sky fw-sky-rain"></div>';
    if (sky === "snow") return '<div class="fw-sky fw-sky-snow"></div>';
    if (sky === "sun") return '<div class="fw-sky fw-sky-sun"><i>☀️</i></div>';
    if (sky === "cloud") return '<div class="fw-sky fw-sky-cloud"></div>';
    if (sky === "wind") return '<div class="fw-sky fw-sky-wind"></div>';
    return '<div class="fw-sky fw-sky-sun"><i>⛅</i></div>';
  }

  /* ================= v161：🔗 生态救援挑战 ================= */
  var BEAT_MS = 320;              /* 四季推演每拍停留；4 拍合计 1280ms ≤ 1.5s */
  var FW_MAX_BADGES = 15;
  var BADGE_LABELS = ["达标", "零灭绝", "最优干预"];
  var badgeIcons = { "达标": "🏅", "零灭绝": "🛡️", "省行动点": "💡", "最优干预": "🧠" };

  function num(v, def) { var n = Number(v); return isFinite(n) ? n : (def == null ? 0 : def); }
  function int(v, def) { return Math.round(num(v, def)); }
  function objCopy(o) { var r = {}; if (o && typeof o === "object") Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }
  function sfx(name) { try { if (typeof window !== "undefined" && window.SFX && window.SFX[name]) window.SFX[name](); } catch (e) {} }
  function save() { try { if (S && S.save) S.save(); } catch (e) {} }
  function FW() {
    return (typeof window !== "undefined" && window.FoodWebData) || (root && root.FoodWebData) || null;
  }
  function gradeLevel() { return (S && S.state && S.state.gradeLevel) || 1; }

  /* ---------- 数据适配（FoodWebData 可能把表做成数组或按 id 的对象） ---------- */
  var ACTION_ICON = { plant: "🌱", herb_in: "🦕", herb_out: "📦", carn_in: "🦖", carn_out: "🚚" };
  var ACTION_NAME = { plant: "补种", herb_in: "放归草食龙", herb_out: "迁出草食龙", carn_in: "引入肉食龙", carn_out: "迁出肉食龙" };
  var ACTION_FALLBACK = [
    { id: "plant", name: "补种", icon: "🌱", desc: "植物 +5", cost: 1, delta: { plants: 5 } },
    { id: "herb_in", name: "放归草食龙", icon: "🦕", desc: "草食龙 +2", cost: 1, delta: { herb: 2 } },
    { id: "herb_out", name: "迁出草食龙", icon: "📦", desc: "草食龙 -2", cost: 1, delta: { herb: -2 } },
    { id: "carn_in", name: "引入肉食龙", icon: "🦖", desc: "肉食龙 +1", cost: 1, delta: { carn: 1 } },
    { id: "carn_out", name: "迁出肉食龙", icon: "🚚", desc: "肉食龙 -1", cost: 1, delta: { carn: -1 } }
  ];
  var DELTA_KEY = {
    plants: "plants", plant: "plants", p: "plants", "植物": "plants", "草": "plants",
    herb: "herb", herbivore: "herb", h: "herb", "草食龙": "herb", "草食动物": "herb",
    carn: "carn", carnivore: "carn", c: "carn", "肉食龙": "carn", "肉食动物": "carn"
  };
  function actionIdKind(id) {
    var s = String(id || "");
    if (s.indexOf("herb") === 0) return "herb";
    if (s.indexOf("carn") === 0) return "carn";
    if (s.indexOf("plant") === 0) return "plants";
    return null;
  }
  function listFrom(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(function (x) { return x && typeof x === "object"; }).map(function (x) { return Object.assign({}, x); });
    if (typeof raw === "object") {
      return Object.keys(raw).map(function (k) {
        var v = raw[k];
        if (v && typeof v === "object") { var o = Object.assign({}, v); if (o.id == null) o.id = k; return o; }
        return null;
      }).filter(Boolean);
    }
    return [];
  }
  function missions() {
    var D = FW(), raw = D && D.MISSIONS, arr = listFrom(raw);
    return arr.filter(function (m) { return m && m.id != null; }).map(function (m) {
      m.id = String(m.id);
      if (!m.name) m.name = m.id;
      return m;
    });
  }
  function missionById(id) {
    var list = missions();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function actionsAll() {
    var D = FW(), arr = listFrom(D && D.ACTIONS);
    if (!arr.length) arr = ACTION_FALLBACK.map(function (x) { return Object.assign({}, x); });
    return arr.filter(function (a) { return a && a.id != null; }).map(function (a) {
      var o = Object.assign({}, a); o.id = String(o.id);
      if (o.cost == null) o.cost = 1;
      if (!o.name) o.name = ACTION_NAME[o.id] || o.id;
      if (!o.icon) o.icon = ACTION_ICON[o.id] || "🧰";
      return o;
    });
  }
  function actionById(id) {
    var list = actionsAll();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function actionDelta(a) {
    var out = { plants: 0, herb: 0, carn: 0 };
    if (!a) return out;
    var defKind = actionIdKind(a.id);
    function add(d) {
      if (d == null) return;
      if (typeof d === "number") {
        var k = DELTA_KEY[a.target || a.stat || a.key || a.resource] || defKind;
        if (k) out[k] += d;
      } else if (Array.isArray(d)) {
        d.forEach(function (x) {
          if (!x || typeof x !== "object") return;
          var k2 = DELTA_KEY[x.key || x.target || x.stat || x.kind || x.resource] ||
            (x.plants != null ? "plants" : x.herb != null ? "herb" : x.carn != null ? "carn" : null);
          if (k2) out[k2] += num(x.amount != null ? x.amount : (x.delta != null ? x.delta : x.value), 0);
        });
      } else if (typeof d === "object") {
        Object.keys(d).forEach(function (k) {
          var m = DELTA_KEY[k];
          if (m && typeof d[k] === "number") out[m] += d[k];
        });
      }
    }
    add(a.delta); add(a.effect); add(a.effects); add(a.changes);
    if (!out.plants && !out.herb && !out.carn) {
      var fb = null, all = ACTION_FALLBACK;
      for (var i = 0; i < all.length; i++) if (all[i].id === a.id) { fb = all[i]; break; }
      if (fb) { out.plants = fb.delta.plants || 0; out.herb = fb.delta.herb || 0; out.carn = fb.delta.carn || 0; return out; }
      /* 从按钮文案兜底解析：「+5 植物」「草食龙 -2」 */
      var txt = [a.name, a.desc, a.text].join(" ");
      var re = /([+-]?\d+)\s*(?:株|只)?\s*(植物|草食龙|草食动物|肉食龙|肉食动物|草)/g, m;
      while ((m = re.exec(txt))) {
        var val = parseInt(m[1], 10);
        if (!isFinite(val) || val === 0) continue;
        var k3 = /草食/.test(m[2]) ? "herb" : (/肉食/.test(m[2]) ? "carn" : "plants");
        out[k3] += val;
      }
    }
    return out;
  }
  function deltaText(delta) {
    var bits = [];
    if (!delta) return "";
    if (delta.plants) bits.push((delta.plants > 0 ? "+" : "") + delta.plants + " 植物");
    if (delta.herb) bits.push((delta.herb > 0 ? "+" : "") + delta.herb + " 草食龙");
    if (delta.carn) bits.push((delta.carn > 0 ? "+" : "") + delta.carn + " 肉食龙");
    return bits.join("，");
  }
  function actionMainLabel(a) {
    var nm = String(a.name || a.id);
    var dt = deltaText(actionDelta(a));
    if (dt && !/[+\-]\s*\d/.test(nm)) nm += " " + dt;
    return (a.icon || "🧰") + " " + nm;
  }
  function actionCost(a) { var c = num(a && a.cost, 1); return c < 0 ? 0 : c; }
  function missionActions(m) {
    var raw = m && m.actions, out = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (x) {
        if (typeof x === "string") { var a = actionById(x); if (a) out.push(a); }
        else if (x && typeof x === "object") {
          var base = x.id != null ? actionById(x.id) : null;
          var o = Object.assign({}, base || {}, x);
          if (o.id != null) { o.id = String(o.id); if (!o.name) o.name = ACTION_NAME[o.id] || o.id; if (!o.icon) o.icon = ACTION_ICON[o.id] || "🧰"; if (o.cost == null) o.cost = 1; out.push(o); }
        }
      });
    }
    if (!out.length) out = actionsAll();
    return out;
  }
  function missionBudget(m) { return Math.max(1, int(m && m.budget, 3)); }
  function missionYears(m) { return Math.max(1, int(m && m.years, 3)); }

  function normalizeClimate(c, fallbackLabel) {
    c = c || {};
    var rain = num(c.rain != null ? c.rain : c.rainfall, 0.6);
    var sun = num(c.sun != null ? c.sun : c.sunlight, 0.6);
    if (rain > 1.001 && rain <= 100) rain /= 100;
    if (sun > 1.001 && sun <= 100) sun /= 100;
    rain = clamp(rain, 0, 1); sun = clamp(sun, 0, 1);
    var label = String(c.label || c.name || fallbackLabel || "普通的一年");
    var sky = c.sky || (/雨/.test(label) ? "rain" : (/阴/.test(label) ? "cloud" : (/旱|晴/.test(label) ? "sun" : "nice")));
    return { rain: Math.round(rain * 100) / 100, sun: Math.round(sun * 100) / 100, label: label, sky: sky };
  }
  function missionClimate(m, yearIdx) {
    var raw = m && (m.climates || m.weathers || m.weather);
    var arr = null;
    if (Array.isArray(raw)) arr = raw;
    else if (raw && typeof raw === "object") arr = Object.keys(raw).sort(function (a, b) { return num(a, 0) - num(b, 0); }).map(function (k) { return raw[k]; });
    var c = arr && arr[yearIdx];
    if (c) {
      if (typeof c === "string") {
        return normalizeClimate({
          label: c,
          rain: /旱|干/.test(c) ? 0.18 : (/雨|阴/.test(c) ? 0.82 : 0.6),
          sun: /阴|雨/.test(c) ? 0.36 : (/旱|干|晴/.test(c) ? 0.86 : 0.65),
          sky: /雨/.test(c) ? "rain" : (/阴/.test(c) ? "cloud" : (/旱|晴/.test(c) ? "sun" : "nice"))
        }, c);
      }
      return normalizeClimate(c, "");
    }
    return climateOf(2333, yearIdx + 1);
  }
  function rulesList() {
    var D = FW(), r = D && D.RULES;
    if (!r) return [];
    function one(x) {
      if (x == null) return "";
      if (typeof x === "string") return x;
      if (typeof x === "object") {
        var t = String(x.text || x.ruleText || x.desc || x.rule || "");
        var head = (x.icon ? x.icon + " " : "") + (x.title ? x.title + (t ? "：" : "") : "");
        return head + t || String(x.name || "");
      }
      return String(x);
    }
    if (Array.isArray(r)) return r.map(one).filter(Boolean);
    if (typeof r === "string") return [r];
    if (typeof r === "object") return Object.keys(r).map(function (k) { return one(r[k]); }).filter(Boolean);
    return [];
  }
  function goalLines(m) {
    var out = [], g = m && (m.goalText != null ? m.goalText : (m.goal && (m.goal.text != null ? m.goal.text : m.goal.desc)));
    if (Array.isArray(g)) g.forEach(function (x) { if (x != null && String(x).trim()) out.push(String(x).trim()); });
    else if (typeof g === "string" && g.trim()) {
      /* 允许用换行/；拆成最多 2 条目标 */
      var parts = g.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
      out = parts.length ? parts : [g.trim()];
    }
    if (!out.length && m && m.goal && typeof m.goal === "object") {
      var goal = m.goal;
      if (goal.minPlants != null) out.push("最后一年植物至少 " + goal.minPlants + " 株");
      if (goal.minHerb != null) out.push("最后一年草食龙至少 " + goal.minHerb + " 只");
      if (goal.minCarn != null) out.push("最后一年肉食龙至少 " + goal.minCarn + " 只");
    }
    if (out.length > 2) out = [out[0], out.slice(1).join("；")];
    return out;
  }
  function missionRuleTitle(m) { return String((m && (m.ruleTitle || m.ruleName)) || "本关新规则"); }
  function missionRuleText(m) {
    var t = m && (m.ruleText || m.rule || m.newRule);
    if (t && typeof t === "object") t = t.text || t.desc || "";
    return String(t || "");
  }

  /* ---------- 存档：旧 foodweb 兼容迁移 ─ ---------- */
  function freshFoodweb(seed) {
    return {
      v: 2,
      seed: (typeof seed === "number" && isFinite(seed)) ? seed : ((Date.now() % 100000) | 0),
      missions: {},
      currentMission: "",
      active: null,
      stats: { badges: 0, estimate: { n: 0, ok: 0 }, causal: { n: 0, ok: 0 } },
      free: false,
      freeLab: { plants: 20, herb: 4, carn: 0, year: 0, history: [] },
      legacy: null
    };
  }
  function computeTotalBadges(w) {
    var total = 0, list = missions();
    list.forEach(function (m) {
      var p = w && w.missions && w.missions[m.id];
      if (p && p.done) total += clamp(int(p.bestBadges, 0), 0, 3);
    });
    return total;
  }
  function allMissionsDone(w) {
    var list = missions();
    if (!list.length) return false;
    for (var i = 0; i < list.length; i++) {
      var p = w && w.missions && w.missions[list[i].id];
      if (!p || !p.done) return false;
    }
    return true;
  }
  function taskListState() {
    var s = S.state || (S.state = {});
    var old = s.foodweb;
    if (!old || typeof old !== "object") { s.foodweb = freshFoodweb(); return s.foodweb; }
    var legacyKeys = ["missions", "stats", "v", "active", "currentMission", "free", "freeLab", "legacy", "seed"];
    var hasNew = old.missions && typeof old.missions === "object" && (old.v === 2 || old.stats || old.free != null || old.active !== undefined || old.currentMission != null);
    if (!hasNew) {
      /* 旧 v55–v96 沙盘存档：保留原字段进 legacy，不丢旧数据；新挑战从 0 开始 */
      var legacy = {};
      Object.keys(old).forEach(function (k) { if (legacyKeys.indexOf(k) === -1) legacy[k] = old[k]; });
      if (old.legacy) legacy._old = old.legacy;
      var seedOld = (typeof old.seed === "number") ? old.seed : ((Date.now() % 100000) | 0);
      var nw = freshFoodweb(seedOld);
      nw.legacy = legacy;
      s.foodweb = nw;
      return nw;
    }
    var w = old;
    if (w.v == null) w.v = 2;
    if (typeof w.seed !== "number" || !isFinite(w.seed)) w.seed = 2333;
    if (!w.missions || typeof w.missions !== "object") w.missions = {};
    if (!w.stats || typeof w.stats !== "object") w.stats = {};
    if (!w.stats.estimate || typeof w.stats.estimate !== "object") w.stats.estimate = { n: 0, ok: 0 };
    if (!w.stats.causal || typeof w.stats.causal !== "object") w.stats.causal = { n: 0, ok: 0 };
    w.stats.estimate.n = Math.max(0, int(w.stats.estimate.n, 0));
    w.stats.estimate.ok = clamp(int(w.stats.estimate.ok, 0), 0, w.stats.estimate.n);
    w.stats.causal.n = Math.max(0, int(w.stats.causal.n, 0));
    w.stats.causal.ok = clamp(int(w.stats.causal.ok, 0), 0, w.stats.causal.n);
    if (!w.freeLab || typeof w.freeLab !== "object") w.freeLab = { plants: 20, herb: 4, carn: 0, year: 0, history: [] };
    if (!Array.isArray(w.freeLab.history)) w.freeLab.history = [];
    if (w.active === undefined) w.active = null;
    if (!w.currentMission) w.currentMission = "";
    /* 清洗进度条目 */
    Object.keys(w.missions).forEach(function (id) {
      var p = w.missions[id];
      if (!p || typeof p !== "object") { delete w.missions[id]; return; }
      p.done = !!p.done;
      p.bestBadges = clamp(int(p.bestBadges, 0), 0, 3);
      p.clears = Math.max(0, int(p.clears, 0));
    });
    w.stats.badges = computeTotalBadges(w);
    w.free = allMissionsDone(w);
    return w;
  }
  function world() { return taskListState(); } /* 兼容旧 _world 导出 */
  function saveW() { save(); }

  function missionUnlocked(w, m) {
    var list = missions(), idx = -1;
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(m.id)) { idx = i; break; }
    if (idx <= 0) return true;
    var prev = list[idx - 1], pp = w.missions[prev.id];
    return !!(pp && pp.done);
  }
  function unlockedIds(w) {
    return missions().filter(function (m) { return missionUnlocked(w, m); }).map(function (m) { return m.id; });
  }

  /* ---------- 运行态（一关一年） ---------- */
  var run = null;
  var animating = false, animTimer = null, animDone = null, animToken = 0;
  var uiToken = 0, uiRootEl = null;

  function plannedState() { return { plants: run.plants, herb: run.herb, carn: run.carn }; }
  /* v161c：行动点整关共用 —— 本关已用 = 往年已花 + 本年行动；撤销只退本年 */
  function yearActionsCost(r) { var n = 0; var st = (r && r.actionStack) || []; for (var i = 0; i < st.length; i++) n += actionCost(actionById(st[i].id) || { cost: st[i].cost }); return n; }
  function budgetUsed(r) { return Math.max(0, int(r && r.totalActions, 0)) + yearActionsCost(r); }
  function budgetLeft() { return run ? Math.max(0, missionBudget(run.mission) - budgetUsed(run)) : 0; }
  function actionResult(a, base) {
    var d = actionDelta(a), b = base || run;
    var np = clamp(int(b.plants, 0) + d.plants, 0, PLANT_CAP);
    var nh = clamp(int(b.herb, 0) + d.herb, 0, HERB_CAP);
    var nc = clamp(int(b.carn, 0) + d.carn, 0, CARN_CAP);
    return { plants: np, herb: nh, carn: nc, delta: d, changed: (np !== int(b.plants, 0) || nh !== int(b.herb, 0) || nc !== int(b.carn, 0)) };
  }
  function canUseAction(a) {
    if (!run || run.phase !== "plan" || run.locked || !a) return false;
    var cost = actionCost(a);
    if (budgetUsed(run) + cost > missionBudget(run.mission)) return false;
    return actionResult(a).changed;
  }

  function normalizeQuestion(q) {
    if (!q) return null;
    var rawOpts = q.opts || q.options || [];
    var opts = [];
    if (Array.isArray(rawOpts)) {
      rawOpts.forEach(function (o) {
        if (o == null) return;
        if (typeof o === "string") opts.push({ text: o, ok: false, explain: "" });
        else opts.push({
          text: String(o.text != null ? o.text : (o.label != null ? o.label : o)),
          ok: !!(o.ok || o.correct || o.right),
          explain: String(o.explain || o.why || "")
        });
      });
    }
    if (opts.length && !opts.some(function (o) { return o.ok; })) {
      var ans = q.answer != null ? q.answer : (q.correct != null ? q.correct : q.ok);
      if (typeof ans === "number" && opts[ans]) opts[ans].ok = true;
      else if (ans != null && typeof ans === "string") {
        for (var i = 0; i < opts.length; i++) if (opts[i].text === ans) { opts[i].ok = true; break; }
      } else if (q.correctIndex != null && opts[q.correctIndex]) opts[q.correctIndex].ok = true;
    }
    return {
      prompt: String(q.prompt || q.q || q.text || "先想一想，接下来会发生什么？"),
      opts: opts,
      explain: String(q.explain || q.hint || ""),
      kind: String(q.kind || "predict"),
      domain: String(q.domain || "math"),
      chain: String(q.chain || q.cause || "")
    };
  }
  function fallbackPrediction(before, climate, after) {
    var correct = after.plants, cands = [];
    cands.push({ text: "🌿 植物会变成 " + correct + " 株", ok: true });
    var w1 = correct + 6, w2 = Math.max(0, correct - 6), w3 = correct + 12;
    if (w1 === correct) w1 = correct + 4;
    [w1, w2, w3].forEach(function (v) { cands.push({ text: "🌿 植物会变成 " + v + " 株", ok: false }); });
    return { prompt: "现在是 " + before.plants + " 株植物、" + before.herb + " 只草食龙；今年天气「" + climate.label + "」，推演一年后植物最可能变成多少株？", opts: cands, explain: "先算草长出来多少、再减去草食龙吃掉多少，不要漏掉其中一步。", kind: "predict", domain: "math" };
  }
  function fallbackWhy(det, after) {
    var opts = [
      { text: "🌿 草不够 → 🦕 草食龙挨饿 → 🦖 肉食龙也缺猎物", ok: true },
      { text: "☀️ 今年天气很好 → 所有动物都变多", ok: false },
      { text: "🌿 草太多 → 草食龙吃不完", ok: false }
    ];
    if (det && det.eatenByCarn > det.bornH && det.bornH < 1) {
      opts[0] = { text: "🦖 肉食龙捕食太多 → 🦕 草食龙变少", ok: true };
    }
    return { prompt: "这一年为什么会这样变化？选出最关键的因果链。", opts: opts, chain: "植物 → 草食龙 → 肉食龙，一环变化会顺着食物链传下去。", explain: "先看哪种生物变化最大，再想想是谁让它变的。" };
  }
  function refreshPrediction() {
    if (!run) return;
    run.plan = plannedState();
    run.climate = missionClimate(run.mission, run.yearIdx);
    run.afterDetailed = stepYearDetailed(run.plan, run.climate);
    run.after = { plants: run.afterDetailed.plants, herb: run.afterDetailed.herb, carn: run.afterDetailed.carn };
    var D = FW(), q = null;
    try { if (D && typeof D.makePrediction === "function") q = D.makePrediction(run.mission, run.yearIdx, run.plan, run.climate, run.afterDetailed, gradeLevel()); } catch (e) { q = null; }
    if (!q || !q.opts || !q.opts.length) q = fallbackPrediction(run.plan, run.climate, run.after);
    run.prediction = normalizeQuestion(q);
    run.predPicked = [];
    run.predSolved = false;
    run.predFirstTry = null;
    run.predFirstRecorded = false;
    run.predMsg = null;
    run.locked = false;
    run.uiMsg = "";
  }
  function snapshotYear(yearIdx, plants, herb, carn, history, totalActions, allActions) {
    return {
      yearIdx: int(yearIdx, 0), plants: int(plants, 0), herb: int(herb, 0), carn: int(carn, 0),
      history: Array.isArray(history) ? history.slice() : [],
      totalActions: Math.max(0, int(totalActions, 0)),
      allActions: Array.isArray(allActions) ? allActions.slice() : []
    };
  }
  function activeFromSnapshot(missionId, snap, retry) {
    return {
      missionId: missionId, yearIdx: snap.yearIdx, plants: snap.plants, herb: snap.herb, carn: snap.carn,
      history: snap.history.slice(), totalActions: snap.totalActions, allActions: snap.allActions.slice(),
      yearStart: snapshotYear(snap.yearIdx, snap.plants, snap.herb, snap.carn, snap.history, snap.totalActions, snap.allActions),
      retry: !!retry
    };
  }
  function startMission(id) {
    id = String(id);
    var m = missionById(id);
    if (!m) return false;
    stopAnim();
    var w = taskListState();
    if (!missionUnlocked(w, m)) return false;
    var prog = w.missions[m.id] || {};
    if (prog.done) {
      /* 已通关可重玩：强制从头开始，不续旧 active */
      if (w.active && w.active.missionId === m.id) w.active = null;
    }
    var active = w.active;
    var useActive = active && String(active.missionId) === m.id && !prog.done && int(active.yearIdx, 0) < missionYears(m);
    var init = m.initial || {};
    var plants = clamp(int(init.plants, 20), 0, PLANT_CAP);
    var herb = clamp(int(init.herb, 4), 0, HERB_CAP);
    var carn = clamp(int(init.carn, 0), 0, CARN_CAP);
    var yearIdx = 0, history = [], totalActions = 0, allActions = [];
    if (useActive) {
      plants = clamp(int(active.plants, plants), 0, PLANT_CAP);
      herb = clamp(int(active.herb, herb), 0, HERB_CAP);
      carn = clamp(int(active.carn, carn), 0, CARN_CAP);
      yearIdx = clamp(int(active.yearIdx, 0), 0, missionYears(m) - 1);
      history = Array.isArray(active.history) ? active.history.slice() : [];
      totalActions = Math.max(0, int(active.totalActions, 0));
      allActions = Array.isArray(active.allActions) ? active.allActions.slice() : [];
    }
    var yearSnap = snapshotYear(yearIdx, plants, herb, carn, history, totalActions, allActions);
    w.active = activeFromSnapshot(m.id, yearSnap, false);
    run = {
      missionId: m.id, mission: m, yearIdx: yearIdx,
      plants: plants, herb: herb, carn: carn,
      history: history, totalActions: totalActions, allActions: allActions,
      yearStart: yearSnap, nextYearStart: null,
      actionStack: [], actions: [],
      locked: false, pageMsg: "",
      prediction: null, plan: null, climate: null, after: null, afterDetailed: null,
      predPicked: [], predSolved: false, predFirstTry: null, predFirstRecorded: false, predMsg: null,
      phase: "plan", animStarted: false,
      eval: null, result: null, why: null, whyOpen: false, whyPicked: [], whySolved: false,
      whyFirstTry: null, whyFirstRecorded: false, whyRevealed: false, whyMsg: null,
      badges: null, xp: 0, firstClear: false, cause: "", dataLine: "", met: false, failed: false, lastYear: false
    };
    w.currentMission = m.id;
    refreshPrediction();
    save();
    if ($("view")) render();
    return true;
  }
  function useAction(id) {
    if (!run || run.phase !== "plan" || run.locked) return false;
    id = String(id);
    var defs = missionActions(run.mission), a = null;
    for (var i = 0; i < defs.length; i++) if (String(defs[i].id) === id) { a = defs[i]; break; }
    if (!a) return false;
    var cost = actionCost(a);
    if (budgetUsed(run) + cost > missionBudget(run.mission)) { run.pageMsg = "行动点不够啦，先想想哪一步最重要。"; renderIfLive(); return false; }
    var res = actionResult(a);
    if (!res.changed) { run.pageMsg = "这一步不会改变今年的数量，换一个试试。"; renderIfLive(); return false; }
    var prev = { plants: run.plants, herb: run.herb, carn: run.carn, cost: cost };
    run.actionStack.push({ id: id, prev: prev, cost: cost });
    run.actions = run.actionStack.map(function (x) { return x.id; });
    run.plants = res.plants; run.herb = res.herb; run.carn = res.carn;
    run.pageMsg = "";
    refreshPrediction();
    save();
    sfx("click");
    if (run) renderIfLive(true);
    return true;
  }
  function undoAction() {
    if (!run || run.phase !== "plan" || run.locked || !run.actionStack.length) return false;
    var last = run.actionStack.pop();
    run.plants = last.prev.plants; run.herb = last.prev.herb; run.carn = last.prev.carn;
    run.actions = run.actionStack.map(function (x) { return x.id; });
    run.pageMsg = "";
    refreshPrediction();
    save();
    sfx("click");
    renderIfLive(true);
    return true;
  }
  function answerPrediction(idx) {
    if (!run || run.phase !== "plan" || !run.prediction || run.predSolved) return false;
    idx = int(idx, -1);
    var opts = run.prediction.opts;
    if (idx < 0 || idx >= opts.length) return false;
    if (run.predPicked.indexOf(idx) !== -1) return false;
    var o = opts[idx];
    if (!run.predFirstRecorded) {
      run.predFirstRecorded = true;
      run.predFirstTry = !!o.ok;
      run.locked = true;
      var w = taskListState();
      w.stats.estimate.n = int(w.stats.estimate.n, 0) + 1;
      if (o.ok) w.stats.estimate.ok = int(w.stats.estimate.ok, 0) + 1;
      try { if (S && S.recordAnswer) S.recordAnswer("math", !!o.ok, true); } catch (e) {}
      save();
    }
    run.predPicked.push(idx);
    if (o.ok) {
      run.predSolved = true;
      run.predMsg = { type: "ok", text: "🎯 答对啦！" + (run.prediction.explain ? " " + run.prediction.explain : "") };
      sfx("correct");
    } else {
      var hint = o.explain || run.prediction.explain || "想一想用到了哪些数字，少算了哪一步？";
      run.predMsg = { type: "bad", text: "再想一想～ " + hint };
      sfx("wrong");
    }
    renderIfLive(true);
    return true;
  }
  function stopAnim() {
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
    animDone = null;
    animating = false;
    animToken++;
  }
  function isLive(token) {
    return token === uiToken && !!$("fwRoot") && uiRootEl === $("fwRoot");
  }
  function renderIfLive(force) {
    var view = $("view");
    if (!view) return;
    if (force || isLive(uiToken)) render();
  }
  /* 让 stub 里的 button.disabled 与 HTML 属性一致（真机同效；也让测试可用 b.disabled 判断） */
  function syncDisabled(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll("button"), function (b) {
      b.disabled = !!(b.hasAttribute && b.hasAttribute("disabled"));
    });
  }
  function skipAnim() {
    if (!animating) return;
    var fn = animDone;
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
    animating = false;
    animDone = null;
    if (fn) fn();
  }
  function updateAnimDOM(se, idx, climate) {
    var field = $("fwField");
    if (!field) return;
    field.innerHTML = '<div class="fw-hills"></div><div class="fw-lake"></div>' +
      skyHTML(se.sky || (climate && climate.sky) || "nice") + fieldHTML(se);
    var counts = $("fwCounts");
    if (counts) {
      counts.innerHTML = '<span class="fw-count-item p">🌿 植物 <b>' + Math.round(se.plants || 0) + '</b></span>' +
        '<span class="fw-count-item h">🦕 草食龙 <b>' + Math.round(se.herb || 0) + '</b></span>' +
        '<span class="fw-count-item c">🦖 肉食龙 <b>' + Math.round(se.carn || 0) + '</b></span>';
    }
    var bits = [];
    if (se.grown >= 1) bits.push("草长出 " + Math.round(se.grown) + " 株");
    if (se.eatenByHerb >= 1) bits.push("被吃掉 " + Math.round(se.eatenByHerb) + " 株");
    if (se.bornH >= 1) bits.push("草食龙添 " + Math.round(se.bornH) + " 只");
    if (se.diedH >= 1) bits.push("老去 " + Math.round(se.diedH) + " 只");
    if (se.eatenByCarn >= 1) bits.push("被捕食 " + Math.round(se.eatenByCarn) + " 只");
    if (se.bornC >= 1) bits.push("肉食龙添 " + Math.round(se.bornC) + " 只");
    if (se.diedC >= 1) bits.push("老去 " + Math.round(se.diedC) + " 只");
    if (!bits.length) bits.push("变化不大");
    var cap = $("fwCap");
    if (cap) cap.innerHTML = '<b>' + (se.ico || "") + " " + esc(se.name || "") + "</b>：" + bits.slice(0, 3).join("，") +
      ' <span class="fw-cap-counts">🌿' + Math.round(se.plants || 0) + " · 🦕" + Math.round(se.herb || 0) + " · 🦖" + Math.round(se.carn || 0) + "</span>";
    var stepEl = $("fwAnimStep");
    if (stepEl) stepEl.textContent = "第 " + (idx + 1) + " / 4 拍 · " + (se.name || "");
  }
  function startBeats(det, token, onDone) {
    stopAnim();
    animating = true;
    animToken++;
    var seasons = (det && det.seasons) || [];
    var idx = 0, doneFlag = false;
    var finish = function () {
      if (doneFlag) return;
      doneFlag = true;
      if (animTimer) { clearTimeout(animTimer); animTimer = null; }
      animating = false; animDone = null;
      if (onDone) onDone(token);
    };
    animDone = finish;
    var step = function () {
      if (doneFlag) return;
      if (!isLive(token)) { finish(); return; }
      if (idx >= seasons.length) { finish(); return; }
      var se = seasons[idx++];
      updateAnimDOM(se, idx - 1, det && det.climate);
      animTimer = setTimeout(step, BEAT_MS);
    };
    if (!seasons.length) { finish(); return; }
    step();
  }
  function runYear() {
    if (!run || run.phase !== "plan" || !run.predSolved) return false;
    var before = run.plan || plannedState();
    var afterDet = stepYearDetailed(before, run.climate || missionClimate(run.mission, run.yearIdx));
    run.afterDetailed = afterDet;
    run.after = { plants: afterDet.plants, herb: afterDet.herb, carn: afterDet.carn };
    run.phase = "anim";
    run.animStarted = true;
    stopAnim();
    uiToken++;
    var view = $("view");
    if (!view) { run.phase = "plan"; return false; }
    uiRootEl = null;
    paintMission(view, true);
    var myToken = uiToken;
    sfx("click");
    startBeats(afterDet, myToken, function (token) { finishYear(token); });
    return true;
  }
  function normalizeEval(r) {
    r = r || {};
    var reasons = [];
    if (Array.isArray(r.reasons)) reasons = r.reasons.map(String).filter(Boolean);
    else if (typeof r.reasons === "string" && r.reasons) reasons = [r.reasons];
    else if (r.reason) reasons = [String(r.reason)];
    return {
      met: !!r.met,
      failed: !!r.failed,
      reasons: reasons,
      progressText: String(r.progressText || r.progress || r.detail || "")
    };
  }
  function evalGoalFor(mission, after, yearIdx, history) {
    var D = FW();
    if (D && typeof D.evaluateGoal === "function") {
      try {
        var r = D.evaluateGoal(mission, after, yearIdx, history);
        if (r && typeof r === "object") return normalizeEval(r);
      } catch (e) {}
    }
    /* 后备判定：优先 mission.goal / 顶层 min* 字段 */
    var goal = (mission && mission.goal && typeof mission.goal === "object") ? mission.goal : (mission || {});
    var minP = goal.minPlants != null ? goal.minPlants : mission.minPlants;
    var minH = goal.minHerb != null ? goal.minHerb : mission.minHerb;
    var minC = goal.minCarn != null ? goal.minCarn : mission.minCarn;
    var reasons = [];
    var years = missionYears(mission);
    var last = yearIdx >= years - 1;
    var extinct = (minP > 0 && after.plants < 1) || (minH > 0 && after.herb < 1) || (minC > 0 && after.carn < 1);
    if (extinct) reasons.push("有重要成员在这片土地上消失了");
    if (last) {
      if (minP != null && after.plants < minP) reasons.push("植物只剩 " + after.plants + " 株，没达到至少 " + minP + " 株");
      if (minH != null && after.herb < minH) reasons.push("草食龙只剩 " + after.herb + " 只，没达到至少 " + minH + " 只");
      if (minC != null && after.carn < minC) reasons.push("肉食龙只剩 " + after.carn + " 只，没达到至少 " + minC + " 只");
    }
    return { met: last && !reasons.length, failed: extinct, reasons: reasons, progressText: "🌿 " + after.plants + " · 🦕 " + after.herb + " · 🦖 " + after.carn };
  }
  /* v161c：结果页先只给中性数据行，不泄露 chain/explain 结论；归因作答后再展开因果链 */
  function buildDataLine(before, after, det) {
    if (!det || !after) return "";
    var b = before || { plants: 0, herb: 0, carn: 0 };
    var p0 = int(b.plants, 0), h0 = int(b.herb, 0), c0 = int(b.carn, 0);
    var parts = [];
    parts.push("🌿 草：" + p0 + "→" + after.plants + " 株（长出约 " + Math.round(det.grew || 0) + "，被吃掉约 " + Math.round(det.eatenByHerb || 0) + "）");
    parts.push("🦕 草食龙：" + h0 + "→" + after.herb + " 只（出生约 " + Math.round(det.bornH || 0) + "，老去约 " + Math.round(det.diedH || 0) + (det.eatenByCarn ? "，被捕食约 " + Math.round(det.eatenByCarn) : "") + "）");
    parts.push("🦖 肉食龙：" + c0 + "→" + after.carn + " 只（出生约 " + Math.round(det.bornC || 0) + "，老去约 " + Math.round(det.diedC || 0) + "）");
    return parts.join("；");
  }
  function buildCause(det, climate) {
    if (!det) return "";
    var bits = [];
    bits.push("草长出约 " + Math.round(det.grew || 0) + " 株、被吃掉约 " + Math.round(det.eatenByHerb || 0) + " 株");
    if (det.eatenByCarn >= 1) bits.push("肉食龙捕食约 " + Math.round(det.eatenByCarn) + " 只草食龙");
    if (det.bornH >= 1 || det.diedH >= 1) bits.push("草食龙出生约 " + Math.round(det.bornH || 0) + " 只、自然死亡约 " + Math.round(det.diedH || 0) + " 只");
    var txt = bits.join("，") + "；";
    if (climate) {
      if (climate.rain < 0.3) txt += "今年偏旱，草长得慢。";
      else if (climate.rain > 0.7 && climate.sun < 0.45) txt += "阴雨多、阳光少，草也长得慢。";
      else if (climate.sun > 0.75 && climate.rain >= 0.4) txt += "阳光和雨水合适，草长得快。";
      else txt += "天气 " + climate.label + "，草的生长和动物的捕食一起改变了数量。";
    }
    return txt;
  }
  function makeWhyQuestion(mission, before, climate, after, sim) {
    var D = FW(), q = null;
    try { if (D && typeof D.makeWhy === "function") q = D.makeWhy(mission, run.yearIdx, before, climate, after, sim); } catch (e) { q = null; }
    if (!q || !q.opts || !q.opts.length) q = fallbackWhy(sim, after);
    var nq = normalizeQuestion(q);
    nq.chain = String(q.chain || q.cause || nq.chain || buildCause(sim, climate));
    nq.explain = String(q.explain || q.hint || "看看哪种生物变化最大，再顺着「谁吃谁」找原因。");
    return nq;
  }
  function normalizeBadges(res) {
    res = res || {};
    var raw = Array.isArray(res.badges) ? res.badges : [];
    var items = [], labels = [];
    if (raw.length) {
      raw.forEach(function (x, i) {
        if (x == null) return;
        if (typeof x === "string") {
          if (x) { labels.push(x); items.push({ label: x, icon: badgeIcons[x] || "🏅", earned: true }); }
        } else if (typeof x === "object") {
          var lb = String(x.label || x.name || x.title || BADGE_LABELS[i] || "生态徽章");
          var on = x.earned !== false && x.ok !== false && x.on !== false;
          if (on) { labels.push(lb); items.push({ label: lb, icon: x.icon || badgeIcons[lb] || "🏅", earned: true }); }
          else items.push({ label: lb, icon: badgeIcons[lb] || "○", earned: false });
        }
      });
      /* 后端可能返回 3 个带 earned 标记的对象；只保留已得项在 labels，但 items 保留占位 */
      if (!items.some(function (it) { return it.earned; })) {
        items = [{ label: "达标", icon: badgeIcons["达标"], earned: true }];
        labels = ["达标"];
      }
    }
    if (!items.length) {
      items = [{ label: "达标", icon: badgeIcons["达标"], earned: true }];
      labels = ["达标"];
    }
    /* 最多 3 项；若后端返回了 earned=false 的占位，summary 只显示已得项，不误判数量 */
    var earnedItems = items.filter(function (it) { return it.earned; });
    if (earnedItems.length > 3) earnedItems = earnedItems.slice(0, 3);
    var count = clamp(int(res.count != null ? res.count : earnedItems.length, earnedItems.length), 1, 3);
    if (count > earnedItems.length) {
      /* 数据若只给了 count 没列全，就用标准徽章占位补足 */
      var defaults = ["达标", "零灭绝", "最优干预"];
      for (var di = earnedItems.length; di < count; di++) {
        var lb2 = defaults[di];
        earnedItems.push({ label: lb2, icon: badgeIcons[lb2] || "🏅", earned: true });
      }
    }
    if (earnedItems.length < count) count = earnedItems.length;
    return {
      count: count,
      xp: Math.max(0, int(res.xp != null ? res.xp : 10, 10)),
      items: earnedItems,
      labels: earnedItems.map(function (it) { return it.label; }),
      raw: res
    };
  }
  function fallbackBadges(mission, r) {
    var earned = ["达标"];
    var years = missionYears(mission);
    var zeroExtinct = true, totalExtinct = false;
    for (var i = 0; i < r.history.length; i++) {
      var h = r.history[i];
      var e = h.after || h;
      if ((e.herb || 0) < 1 || (e.carn || 0) < 1 || (e.plants || 0) < 1) zeroExtinct = false;
    }
    if (zeroExtinct) earned.push("零灭绝");
    var opt = mission && mission.optimalActions;
    var optimalN = Array.isArray(opt) ? opt.length : (opt && typeof opt === "object" ? Object.keys(opt).length : int(opt, -1));
    if (optimalN >= 0 && r.totalActions <= optimalN) earned.push("最优干预");
    return { count: earned.length, badges: earned, xp: 10 };
  }
  function computeBadgesFor(mission, r) {
    var D = FW(), res = null;
    var payload = {
      finalState: { plants: r.after.plants, herb: r.after.herb, carn: r.after.carn },
      history: r.history,
      actionsUsed: r.totalActions,
      totalActions: r.totalActions,
      actions: (r.allActions || []).slice(),
      actionsThisYear: (r.actionStack || []).map(function (x) { return x.id; }),
      years: missionYears(mission),
      met: true, eval: r.eval, missionId: mission.id
    };
    try { if (D && typeof D.computeBadges === "function") res = D.computeBadges(mission, payload); } catch (e) { res = null; }
    if (!res || typeof res !== "object") res = fallbackBadges(mission, r);
    return normalizeBadges(res);
  }
  function finishYear(token) {
    if (!run) return;
    if (token != null && token !== uiToken && !animating) {
      /* 来自旧页面的计时器：只收尾状态，不动当前 DOM */
    }
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
    animating = false; animDone = null; animToken++;
    var mission = run.mission, after = run.after, det = run.afterDetailed, cl = run.climate;
    var yearIdx = run.yearIdx;
    var actionsThisYear = run.actionStack.map(function (x) { return String(x.id); });
    var usedCost = yearActionsCost(run);
    var histBefore = run.history.slice();
    var totalBefore = run.totalActions;
    var allBefore = (run.allActions || []).slice();
    run.totalActions += usedCost;
    if (!run.allActions) run.allActions = [];
    actionsThisYear.forEach(function (x) { run.allActions.push(x); });
    var entry = {
      year: yearIdx + 1, yearIdx: yearIdx,
      before: run.plan ? { plants: run.plan.plants, herb: run.plan.herb, carn: run.plan.carn } : { plants: run.plants, herb: run.herb, carn: run.carn },
      after: { plants: after.plants, herb: after.herb, carn: after.carn },
      plants: after.plants, herb: after.herb, carn: after.carn,
      climate: objCopy(cl), actionsUsed: actionsThisYear, actionsCount: actionsThisYear.length, actionsCost: usedCost,
      grew: det.grew, eatenByHerb: det.eatenByHerb, eatenByCarn: det.eatenByCarn,
      bornH: det.bornH, diedH: det.diedH, bornC: det.bornC, diedC: det.diedC, sim: det
    };
    run.history.push(entry);
    run.plants = after.plants; run.herb = after.herb; run.carn = after.carn;
    run.dataLine = buildDataLine(entry.before, after, det);
    run.why = makeWhyQuestion(mission, run.plan || entry.before, cl, after, det);
    run.cause = run.why.chain || buildCause(det, cl);
    run.whyOpen = false; run.whyPicked = []; run.whySolved = false;
    run.whyFirstTry = null; run.whyFirstRecorded = false; run.whyRevealed = false; run.whyMsg = null;
    var years = missionYears(mission);
    var lastYear = yearIdx >= years - 1;
    var ev = evalGoalFor(mission, after, yearIdx, run.history);
    run.eval = ev;
    var w = taskListState();
    if (ev.met) {
      /* 达标结算 */
      run.phase = "summary"; run.met = true; run.failed = false; run.lastYear = lastYear;
      var prev = w.missions[mission.id] || { done: false, bestBadges: 0, clears: 0 };
      var first = !prev.done;
      var bres = computeBadgesFor(mission, run);
      run.badges = bres; run.firstClear = first;
      run.xp = 0;
      if (first) {
        run.xp = Math.max(0, int(bres.xp, 0));
        try { if (run.xp > 0 && S && S.addXP) S.addXP(run.xp); } catch (e) {}
      }
      w.missions[mission.id] = {
        done: true,
        bestBadges: Math.max(clamp(int(prev.bestBadges, 0), 0, 3), bres.count),
        clears: Math.max(0, int(prev.clears, 0)) + 1
      };
      w.stats.badges = computeTotalBadges(w);
      w.active = null; w.currentMission = ""; run.nextYearStart = null;
      w.free = allMissionsDone(w);
      sfx("win");
    } else if (ev.failed || lastYear) {
      /* 本年失败 / 最后一年未达标：原地可重试，不扣任何东西 */
      run.phase = "result"; run.met = false; run.failed = true; run.lastYear = lastYear;
      if (!ev.reasons.length) {
        if (lastYear) ev.reasons.push("最后一年的目标还没全部达成");
        else if (ev.progressText) ev.reasons.push(ev.progressText);
        else ev.reasons.push("有重要的生态成员消失了");
      }
      /* v161b：保留失败这一年的年初快照，可原地重试该年（保留之前年份进度），也支持刷新后恢复；
         归因题自动出现但一年最多 1 道，可直接重试，不强制作答 */
      if (!run.yearStart || typeof run.yearStart !== "object") {
        run.yearStart = snapshotYear(yearIdx, entry.before.plants, entry.before.herb, entry.before.carn, histBefore, totalBefore, allBefore);
      }
      run.whyOpen = true;
      w.active = activeFromSnapshot(mission.id, run.yearStart, true);
      w.currentMission = mission.id;
      sfx("wrong");
    } else {
      /* 普通一年：保存进度，下一年继续；同时保存下一年年初快照 */
      run.phase = "result"; run.met = false; run.failed = false; run.lastYear = false;
      var nextSnap = snapshotYear(yearIdx + 1, after.plants, after.herb, after.carn, run.history, run.totalActions, run.allActions);
      run.nextYearStart = nextSnap;
      w.active = activeFromSnapshot(mission.id, nextSnap, false);
      w.currentMission = mission.id;
      sfx("click");
    }
    saveW();
    var live = token != null ? isLive(token) : isLive(uiToken);
    if (live) render();
  }
  function advanceYear() {
    if (!run || run.phase !== "result" || run.failed || run.met) return false;
    var years = missionYears(run.mission);
    if (run.yearIdx + 1 >= years) return false;
    run.yearIdx += 1;
    run.plants = run.after.plants; run.herb = run.after.herb; run.carn = run.after.carn;
    run.history = run.history.slice();
    run.yearStart = snapshotYear(run.yearIdx, run.plants, run.herb, run.carn, run.history, run.totalActions, run.allActions);
    run.nextYearStart = null;
    var wAdv = taskListState();
    wAdv.active = activeFromSnapshot(run.missionId, run.yearStart, false);
    wAdv.currentMission = run.missionId;
    run.actionStack = []; run.actions = []; run.locked = false; run.pageMsg = "";
    run.after = null; run.afterDetailed = null; run.plan = null;
    run.predPicked = []; run.predSolved = false; run.predFirstTry = null; run.predFirstRecorded = false; run.predMsg = null;
    run.why = null; run.whyOpen = false; run.whyPicked = []; run.whySolved = false; run.whyRevealed = false;
    run.whyFirstTry = null; run.whyFirstRecorded = false; run.whyMsg = null;
    run.eval = null; run.result = null; run.phase = "plan"; run.dataLine = ""; run.cause = "";
    refreshPrediction();
    save();
    render();
    return true;
  }
  function replayMission() {
    if (!run) return false;
    var id = run.missionId;
    var w = taskListState();
    if (w.active && w.active.missionId === id) w.active = null;
    stopAnim();
    run = null;
    return startMission(id);
  }
  function retryMission() { return replayMission(); }
  /* v161b：失败原地重试这一年 —— 回到失败发生那年的年初快照（数量/历史/行动点/actionsUsed/预测状态），保留之前年份进度 */
  function retryYear() {
    if (!run || !run.yearStart) return false;
    if (run.phase !== "result" || !run.failed) return false;
    var snap = run.yearStart;
    stopAnim();
    run.yearIdx = snap.yearIdx;
    run.plants = snap.plants; run.herb = snap.herb; run.carn = snap.carn;
    run.history = snap.history.slice();
    run.totalActions = snap.totalActions;
    run.allActions = snap.allActions.slice();
    run.nextYearStart = null;
    run.yearStart = snapshotYear(snap.yearIdx, snap.plants, snap.herb, snap.carn, snap.history, snap.totalActions, snap.allActions);
    run.actionStack = []; run.actions = []; run.locked = false; run.pageMsg = "";
    run.after = null; run.afterDetailed = null; run.plan = null; run.eval = null; run.result = null;
    run.why = null; run.whyOpen = false; run.whyPicked = []; run.whySolved = false; run.whyRevealed = false;
    run.whyFirstTry = null; run.whyFirstRecorded = false; run.whyMsg = null;
    run.badges = null; run.xp = 0; run.firstClear = false; run.cause = ""; run.dataLine = ""; run.met = false; run.failed = false; run.lastYear = false;
    run.phase = "plan";
    refreshPrediction();
    var w = taskListState();
    w.active = activeFromSnapshot(run.missionId, run.yearStart, false);
    w.currentMission = run.missionId;
    save();
    render();
    return true;
  }
  function exitMission() {
    stopAnim();
    run = null;
    showFree = false;
    save();
    if ($("view")) render();
  }
  function openWhy() {
    if (!run || !run.why) return false;
    run.whyOpen = true;
    renderIfLive(true);
    return true;
  }
  function answerWhy(idx) {
    if (!run || !run.why || !run.whyOpen || run.whySolved) return false;
    if (run.phase !== "result" && run.phase !== "summary") return false;
    idx = int(idx, -1);
    var opts = run.why.opts;
    if (idx < 0 || idx >= opts.length) return false;
    if (run.whyPicked.indexOf(idx) !== -1) return false;
    var o = opts[idx];
    if (!run.whyFirstRecorded) {
      run.whyFirstRecorded = true;
      run.whyFirstTry = !!o.ok;
      var w = taskListState();
      w.stats.causal.n = int(w.stats.causal.n, 0) + 1;
      if (o.ok) w.stats.causal.ok = int(w.stats.causal.ok, 0) + 1;
      save();
    }
    run.whyPicked.push(idx);
    run.whyRevealed = true;
    if (o.ok) {
      run.whySolved = true;
      run.whyMsg = { type: "ok", text: "🎯 归因正确！" + run.why.explain };
      sfx("correct");
    } else {
      run.whyMsg = { type: "bad", text: "再想想～ " + (o.explain || run.why.explain || "先看变化最大的数字，再顺着食物链找。") };
      sfx("wrong");
    }
    renderIfLive(true);
    return true;
  }
  function nextMissionId() {
    var list = missions(), cur = run ? run.missionId : null;
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(cur)) return list[i + 1] ? list[i + 1].id : null;
    return null;
  }

  /* ---------- 自由观测台（5 关全通后解锁，无奖励） ---------- */
  function ensureFreeLab(w) {
    if (!w.freeLab || typeof w.freeLab !== "object") w.freeLab = { plants: 20, herb: 4, carn: 0, year: 0, history: [] };
    var f = w.freeLab;
    f.plants = clamp(int(f.plants, 20), 0, PLANT_CAP);
    f.herb = clamp(int(f.herb, 4), 0, HERB_CAP);
    f.carn = clamp(int(f.carn, 0), 0, CARN_CAP);
    f.year = Math.max(0, int(f.year, 0));
    if (!Array.isArray(f.history)) f.history = [];
    return f;
  }
  function freeInfo() {
    var w = taskListState(); var f = ensureFreeLab(w);
    return {
      unlocked: !!w.free, plants: f.plants, herb: f.herb, carn: f.carn, year: f.year,
      history: f.history.slice(-10), nextClimate: climateOf(w.seed, f.year + 1)
    };
  }
  function freeAdjust(k, d) {
    var w = taskListState(); if (!w.free) return false;
    var f = ensureFreeLab(w);
    if (k === "plants") f.plants = clamp(f.plants + int(d, 0), 0, PLANT_CAP);
    else if (k === "herb") f.herb = clamp(f.herb + int(d, 0), 0, HERB_CAP);
    else if (k === "carn") f.carn = clamp(f.carn + int(d, 0), 0, CARN_CAP);
    else return false;
    save();
    if ($("view")) render();
    return true;
  }
  function freeStep() {
    var w = taskListState(); if (!w.free) return false;
    var f = ensureFreeLab(w);
    var cl = climateOf(w.seed, f.year + 1);
    var res = stepYearDetailed({ plants: f.plants, herb: f.herb, carn: f.carn }, cl);
    f.plants = res.plants; f.herb = res.herb; f.carn = res.carn; f.year += 1;
    f.history.push({
      year: f.year, plants: res.plants, herb: res.herb, carn: res.carn,
      climate: { rain: cl.rain, sun: cl.sun, label: cl.label, sky: cl.sky },
      events: res.events || []
    });
    if (f.history.length > 24) f.history = f.history.slice(-24);
    save();
    if ($("view")) render();
    return true;
  }

  /* ---------- 界面绘制 ---------- */
  function render() {
    try { if (window.ExplainAnim && window.ExplainAnim.close) window.ExplainAnim.close(); } catch (e0) {}
    var view = $("view");
    if (!view) return;
    stopAnim();
    uiToken++;
    uiRootEl = null;
    var D = FW();
    if (!D || !missions().length) {
      view.innerHTML = '<div class="view fw-view" id="fwRoot"><div class="card"><h2>🔗 生态救援挑战</h2>' +
        '<div class="sub">生态数据还没准备好，请稍后再进来看看～</div></div></div>';
      uiRootEl = $("fwRoot");
      return;
    }
    if (run && run.phase === "anim") {
      /* 页面被重新渲染打断：立即把这一年结算完，避免卡在动画阶段 */
      finishYear(null);
      if (run && run.phase !== "anim") { /* finishYear 已 render 或继续走下面 */ }
    }
    if (run) paintMission(view, false);
    else paintList(view);
    uiRootEl = $("fwRoot");
  }
  function paintList(view) {
    var w = taskListState();
    var list = missions();
    var total = computeTotalBadges(w);
    var doneCount = list.filter(function (m) { var p = w.missions[m.id]; return p && p.done; }).length;
    var cards = list.map(function (m, idx) {
      var p = w.missions[m.id] || {};
      var unlocked = missionUnlocked(w, m);
      var isActive = !!(w.active && String(w.active.missionId) === m.id && !p.done);
      var best = clamp(int(p.bestBadges, 0), 0, 3);
      var medals = "";
      for (var i = 0; i < 3; i++) medals += '<span class="fw-medal' + (i < best ? " on" : "") + '" aria-hidden="true">' + (i < best ? "🏅" : "○") + "</span>";
      var status = p.done ? "✅ 已通过" : (isActive ? ((w.active.retry ? "↻ 重试" : "▶ 继续") + " · 第 " + (clamp(int(w.active.yearIdx, 0), 0, missionYears(m) - 1) + 1) + " 年") : (unlocked ? "可挑战" : "🔒 先过上一关"));
      var cls = "fw-mission-card" + (p.done ? " done" : "") + (unlocked ? "" : " locked") + (isActive ? " active" : "");
      return '<button type="button" class="' + cls + '" data-mission="' + esc(m.id) + '"' + (unlocked ? "" : " disabled") + ' aria-label="' + esc((unlocked ? "挑战 " : "未解锁 ") + m.name) + '">' +
        '<span class="fw-mc-ico">' + (m.icon || "🏝️") + "</span>" +
        '<span class="fw-mc-body">' +
          '<span class="fw-mc-title"><b>' + esc(m.name) + '</b><span class="fw-mc-status">' + status + "</span></span>" +
          '<span class="fw-mc-sub">' + esc(m.subtitle || "") + "</span>" +
          '<span class="fw-mc-meta"><span class="fw-mc-rule">🆕 ' + esc(missionRuleTitle(m)) + '</span><span class="fw-mc-medals" aria-label="最佳生态徽章 ' + best + ' / 3">' + medals + " " + best + "/3</span></span>" +
        "</span>" +
        '<span class="fw-mc-arrow">›</span>' +
      "</button>";
    }).join("");
    view.innerHTML =
      '<div class="view fw-view" id="fwRoot">' +
        '<div class="fw-head-card">' +
          '<div class="fw-head-top"><h2>🔗 生态救援挑战</h2><div class="fw-head-badges">🏅 <b>' + total + '</b> / ' + FW_MAX_BADGES + "</div></div>" +
          '<div class="fw-head-sub">先规划生态行动 → 先想一想再预测 → 看 4 拍快推演 → 说清为什么</div>' +
          '<div class="fw-head-progress">已通过 <b>' + doneCount + " / " + list.length + "</b> 关 · 集齐生态徽章，救回小岛的食物链！</div>" +
        "</div>" +
        '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="food" id="fwExplainBtn">🧠 看原理：食物链能量流</button></div>' +
        '<div class="fw-mission-list" id="fwMissionList">' + cards + "</div>" +
        (w.free ? '<button type="button" class="fw-free-card" id="fwFreeBtn"><span class="fw-free-ico">🔬</span><span><b>自由观测台</b><small>5 关全通解锁 · 随便加减 · 不计分、不拿徽章</small></span><span class="fw-mc-arrow">›</span></button>' : "") +
        '<div class="fw-foot-note">每关每年 1 道预测题；答错给提示可重选，不扣分。徽章只看思考与方案，不按速度。</div>' +
      "</div>";
    var root = $("fwRoot"); uiRootEl = root;
    Array.prototype.forEach.call(view.querySelectorAll(".fw-mission-card"), function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
        sfx("click");
        if (startMission(b.getAttribute("data-mission"))) { /* startMission renders */ }
      });
    });
    var fb = view.querySelector("#fwFreeBtn");
    if (fb) fb.addEventListener("click", function () { stopAnim(); run = null; showFree = true; sfx("click"); render(); });
    var fwEx = view.querySelector("#fwExplainBtn");
    if (fwEx) fwEx.addEventListener("click", function () {
      sfx("click");
      var ED = window.ExplainData;
      if (ED && ED.FOOD_ANIM && window.ExplainAnim) window.ExplainAnim.open(ED.FOOD_ANIM);
    });
    syncDisabled(view);
  }
  function badgeSlotsHTML(items, big) {
    return items.map(function (it) {
      return '<span class="fw-badge' + (it.earned ? " on" : "") + (big ? " big" : "") + '">' +
        (it.earned ? (it.icon || "🏅") : "○") + " " + esc(it.label) + "</span>";
    }).join("");
  }
  function currentFieldState() {
    return { plants: run.plants, herb: run.herb, carn: run.carn };
  }
  function fieldBlockHTML(climate) {
    var st = currentFieldState();
    return '<div class="fw-counts" id="fwCounts">' +
        '<span class="fw-count-item p">🌿 植物 <b>' + st.plants + "</b></span>" +
        '<span class="fw-count-item h">🦕 草食龙 <b>' + st.herb + "</b></span>" +
        '<span class="fw-count-item c">🦖 肉食龙 <b>' + st.carn + "</b></span>" +
      "</div>" +
      '<div class="fw-field fw-field-slim" id="fwField">' +
        '<div class="fw-hills"></div><div class="fw-lake"></div>' +
        skyHTML((climate && climate.sky) || "nice") + fieldHTML(st) +
      "</div>";
  }
  /* v161b：常显规则卡压缩成 2 行图标短句（规则仍始终可见），本关新规则高亮一行 */
  var COMPACT_RULES = [
    { id: "grass", text: "每只 🦕 一年吃 ≈1 株 🌿" },
    { id: "hunt", text: "每只 🦖 一年吃 ≈1 只 🦕" },
    { id: "weather", text: "☀️🌧️ 草靠阳光+雨水" },
    { id: "balance", text: "⚖️ 失衡会连锁崩溃" }
  ];
  var NEW_RULE_SHORT = {
    grass_breakfast: "草不够，草食龙会挨饿、生得少",
    drought_year: "干旱时草几乎长不快，要提前准备",
    carnivore_arrives: "肉食龙约捕 1 只草食龙/年",
    too_many_herbivores: "草食龙太多会把草吃光",
    island_recovery: "算清草、天气与数量，再花行动点"
  };
  function compactRulesList() {
    var D = FW(), raw = D && D.RULES, present = null;
    if (Array.isArray(raw)) {
      present = {};
      raw.forEach(function (r) { if (r && typeof r === "object" && r.id) present[r.id] = true; });
    }
    var out = [];
    COMPACT_RULES.forEach(function (r) { if (!present || present[r.id]) out.push(r.text); });
    if (!out.length) out = COMPACT_RULES.map(function (r) { return r.text; });
    return out;
  }
  function shortNewRule(m) {
    if (!m) return "";
    if (NEW_RULE_SHORT[m.id]) return NEW_RULE_SHORT[m.id];
    var t = missionRuleText(m);
    if (!t) return "";
    var first = String(t).split(/[。；;]/)[0];
    return first.length > 26 ? first.slice(0, 26) + "…" : first;
  }
  function rulesCardHTML(m) {
    var chips = compactRulesList().map(function (x) { return '<span class="fw-rules-chip">' + esc(x) + "</span>"; }).join("");
    var nt = shortNewRule(m);
    var newHtml = (missionRuleTitle(m) || nt) ? '<div class="fw-rule-new"><b>🆕 ' + esc(m.ruleTitle || "本关新规则") + "</b>" + (nt ? "<span>" + esc(nt) + "</span>" : "") + "</div>" : "";
    return '<div class="fw-rules-card" id="fwRules" aria-label="生态规则"><div class="fw-rules-grid">' + chips + "</div>" + newHtml + "</div>";
  }
  function goalCardHTML(m, climate) {
    var lines = goalLines(m);
    var goalHtml = lines.length ? lines.map(function (l) { return "<span>" + esc(l) + "</span>"; }).join("") : "<span>让三种生物一起撑过 " + missionYears(m) + " 年</span>";
    var skyIco = climate.sky === "rain" ? "🌧️" : climate.sky === "sun" ? "☀️" : climate.sky === "cloud" ? "☁️" : climate.sky === "wind" ? "🌬️" : "⛅";
    return '<div class="fw-goal-card" id="fwGoal">' +
      '<div class="fw-goal-line"><b>🎯 目标：</b>' + goalHtml + "</div>" +
      '<div class="fw-weather-line">' + skyIco + " 今年天气：<b>" + esc(climate.label) + '</b> · ☀️ 阳光 ' + Math.round(climate.sun * 100) + "% · 💧 雨水 " + Math.round(climate.rain * 100) + "%</div>" +
    "</div>";
  }
  function planActionCardHTML(m) {
    var defs = missionActions(m);
    var budget = missionBudget(m), used = budgetUsed(run), left = Math.max(0, budget - used);
    var dots = "";
    for (var i = 0; i < budget; i++) dots += '<i class="fw-pt' + (i < left ? " on" : "") + '"></i>';
    var btns = defs.map(function (a) {
      var cost = actionCost(a);
      var can = canUseAction(a);
      var label = actionMainLabel(a);
      var extra = [];
      extra.push("· " + cost + " 行动点");
      if (a.desc && /[+\-]\s*\d/.test(String(a.name || "")) && String(a.desc).indexOf(deltaText(actionDelta(a))) === -1) extra.push(a.desc);
      return '<button type="button" class="fw-action-btn" data-action="' + esc(a.id) + '"' + (can ? "" : " disabled") + ">" +
        '<span class="fa-main">' + esc(label) + '</span> <span class="fa-sub">' + esc(extra.join(" · ")) + "</span></button>";
    }).join("");
    return '<div class="fw-card fw-action-card" id="fwActionCard">' +
      '<div class="fw-card-head"><b>🧰 本关行动</b><span class="fw-points">本关剩余行动点 ' + left + " / " + budget + " " + dots + "</span></div>" +
      '<div class="fw-action-grid">' + btns + "</div>" +
      '<div class="fw-action-foot"><button type="button" class="fw-mini-btn" id="fwUndo"' + (run.locked || !run.actionStack.length ? " disabled" : "") + ">↩ 撤销上一步</button></div>" +
      (run.pageMsg ? '<div class="fw-page-msg">' + esc(run.pageMsg) + "</div>" : "") +
    "</div>";
  }
  function predictionCardHTML() {
    var q = run.prediction;
    if (!q) return "";
    var solved = run.predSolved;
    var optsHtml = q.opts.map(function (o, i) {
      var picked = run.predPicked.indexOf(i) !== -1;
      var cls = "fw-opt";
      if (picked && o.ok) cls += " is-correct";
      else if (picked && !o.ok) cls += " is-wrong";
      else if (solved && o.ok) cls += " is-correct";
      var dis = solved || (picked && !o.ok);
      return '<button type="button" class="' + cls + '" data-opt="' + i + '"' + (dis ? " disabled" : "") + ">" + esc(o.text) + "</button>";
    }).join("");
    var fb = "";
    if (run.predMsg) fb = '<div class="fw-fb ' + (run.predMsg.type === "ok" ? "ok" : "bad") + '" id="fwFb">' + esc(run.predMsg.text) + "</div>";
    return '<div class="fw-card fw-predict-card" id="fwPredictCard">' +
      '<div class="fw-card-head"><b>🤔 先想一想</b><button type="button" class="fw-mini-btn" id="fwRead">🔊 读题</button></div>' +
      '<div class="fw-prompt">' + esc(q.prompt) + "</div>" +
      '<div class="fw-opts">' + optsHtml + "</div>" + fb +
      '<div class="fw-predict-foot"><button type="button" class="fw-main-btn green" id="fwRunYear"' + (solved ? "" : " disabled") + ">推演这一年 ▶</button></div>" +
    "</div>";
  }
  function resultCardHTML() {
    var ev = run.eval || { met: false, failed: false, reasons: [], progressText: "" };
    var isFail = !!run.failed;
    var cls = "fw-card fw-result-card " + (isFail ? "fail" : "neutral");
    var head = isFail ? (run.lastYear ? "😥 最后一年，目标还没全部达成" : "😥 这一年遇到了危机") : "📊 第 " + (run.yearIdx + 1) + " / " + missionYears(run.mission) + " 年结果";
    var reasons = (ev.reasons || []).length ? '<div class="fw-reasons">' + ev.reasons.map(function (x) { return "<div>• " + esc(x) + "</div>"; }).join("") + "</div>" : "";
    var data = run.dataLine || (ev.progressText || "");
    return '<div class="' + cls + '" id="fwResultCard">' +
      '<div class="fw-result-head">' + head + "</div>" +
      '<div class="fw-result-counts">🌿 植物 <b>' + run.plants + "</b> 株 · 🦕 草食龙 <b>" + run.herb + "</b> 只 · 🦖 肉食龙 <b>" + run.carn + "</b> 只</div>" +
      '<div class="fw-result-data"><b>📊 本年数据：</b>' + esc(data) + "</div>" +
      reasons +
    "</div>";
  }
  function whyCardHTML() {
    if (!run || !run.why) return "";
    var q = run.why;
    var optsHtml = q.opts.map(function (o, i) {
      var picked = run.whyPicked.indexOf(i) !== -1;
      var cls = "fw-opt fw-why-opt";
      if (picked && o.ok) cls += " is-correct";
      else if (picked && !o.ok) cls += " is-wrong";
      else if (run.whySolved && o.ok) cls += " is-correct";
      var dis = run.whySolved || (picked && !o.ok);
      return '<button type="button" class="' + cls + '" data-why="' + i + '"' + (dis ? " disabled" : "") + ">" + esc(o.text) + "</button>";
    }).join("");
    var fb = run.whyMsg ? '<div class="fw-fb ' + (run.whyMsg.type === "ok" ? "ok" : "bad") + '" id="fwWhyFb">' + esc(run.whyMsg.text) + "</div>" : "";
    var reveal = run.whyRevealed ? '<div class="fw-chain" id="fwChain">🔗 因果链：' + esc(q.chain) + "</div>" +
      (q.explain ? '<div class="fw-explain">' + esc(q.explain) + "</div>" : "") : "";
    return '<div class="fw-card fw-why-card" id="fwWhyCard">' +
      '<div class="fw-card-head"><b>🤔 为什么会这样？</b></div>' +
      '<div class="fw-prompt">' + esc(q.prompt) + "</div>" +
      '<div class="fw-opts">' + optsHtml + "</div>" + fb + reveal +
    "</div>";
  }
  function summaryCardHTML() {
    var b = run.badges || normalizeBadges({ count: 1, badges: ["达标"], xp: 0 });
    var xpLine = run.firstClear ? (run.xp > 0 ? "首次通关 +" + run.xp + " XP（已记入伙伴成长）" : "首次通关（XP 已记入伙伴成长）") : "再次通关 · 不重复发 XP；可以挑战更省行动点的方案";
    var nextId = nextMissionId();
    var w = taskListState();
    var nextM = nextId ? missionById(nextId) : null;
    var nextOk = nextM && missionUnlocked(w, nextM);
    return '<div class="fw-card fw-summary-card" id="fwSummary">' +
      '<div class="fw-summary-title">🎉 救援成功！' + esc(run.mission.name) + "</div>" +
      '<div class="fw-summary-sub">' + esc((run.eval && run.eval.progressText) ? ("达标：" + run.eval.progressText) : "目标全部达成！") + "</div>" +
      (run.dataLine ? '<div class="fw-summary-data">' + esc(run.dataLine) + "</div>" : "") +
      '<div class="fw-badge-row">' + badgeSlotsHTML(b.items, true) + "</div>" +
      '<div class="fw-summary-xp">' + esc(xpLine) + "</div>" +
      '<div class="fw-summary-btns">' +
        (nextOk ? '<button type="button" class="fw-main-btn green" id="fwNextMission">下一关 ▶</button>' : "") +
        '<button type="button" class="fw-main-btn" id="fwReplay">🔁 重玩本关</button>' +
        '<button type="button" class="fw-main-btn ghost" id="fwSummaryBack">← 任务列表</button>' +
      "</div>" +
    "</div>";
  }
  function paintMission(view, animOnly) {
    var m = run.mission;
    var years = missionYears(m), yearNo = run.yearIdx + 1;
    var climate = run.climate || missionClimate(m, run.yearIdx);
    var failBar = !!(run.phase === "result" && run.failed);
    var html = '<div class="view fw-view' + (failBar ? " fw-has-failbar" : "") + '" id="fwRoot">';
    html += '<div class="fw-topline">' +
      '<button type="button" class="fw-back-btn" id="fwBackList"' + (animOnly || run.phase === "anim" ? " disabled" : "") + ">← 任务列表</button>" +
      '<div class="fw-title-mini"><b>' + (m.icon || "🏝️") + " " + esc(m.name) + '</b><span id="fwYearChip">第 ' + yearNo + " / " + years + " 年</span></div>" +
      (run.phase === "plan" ? '<span class="fw-budget-pill" id="fwBudget">⚡ ' + Math.max(0, missionBudget(m) - budgetUsed(run)) + " / " + missionBudget(m) + " 点</span>" : "") +
    "</div>";
    if (animOnly || run.phase === "anim") {
      html += '<div class="fw-goal-card"><div class="fw-goal-line"><b>🎯 第 ' + yearNo + " 年推演</b><span>" + esc(climate.label) + " · ☀️ " + Math.round(climate.sun * 100) + "% · 💧 " + Math.round(climate.rain * 100) + "%</span></div></div>";
      html += '<div class="fw-card fw-anim-card">' + fieldBlockHTML(climate) +
        '<div class="fw-cap" id="fwCap">四季推演中：春 → 夏 → 秋 → 冬…</div>' +
        '<div class="fw-anim-bar"><span id="fwAnimStep">准备推演…</span><button type="button" class="fw-mini-btn" id="fwSkipAnim">跳过 ▶</button></div>' +
      "</div></div>";
      view.innerHTML = html;
      bindMission(view, true);
      syncDisabled(view);
      return;
    }
    html += goalCardHTML(m, climate);
    html += rulesCardHTML(m);
    html += '<div class="xa-explain-row"><button type="button" class="xa-trigger" data-explain="food" id="fwExplainBtn">🧠 看原理：食物链能量流</button></div>';
    if (run.phase === "plan") {
      html += '<div class="fw-card fw-field-card">' + fieldBlockHTML(climate) + "</div>";
      html += planActionCardHTML(m);
      html += predictionCardHTML();
    } else if (run.phase === "result") {
      html += '<div class="fw-card fw-field-card">' + fieldBlockHTML(climate) +
        '<div class="fw-cap" id="fwCap">第 ' + yearNo + " 年结束：🌿 " + run.plants + " 株 · 🦕 " + run.herb + " 只 · 🦖 " + run.carn + " 只</div></div>";
      if (run.failed) {
        /* v161c：失败/未达标：把动作栏固定在视口底部（tabbar 上方），不滚动就能点「重试这一年」；
           归因题在动作栏之后，因果链/解释解答后才展开，不提前泄露 */
        html += '<div class="fw-result-btns fw-fail-bar" id="fwFailBar">' +
          '<button type="button" class="fw-main-btn green" id="fwRetryYear">🔁 重试这一年</button>' +
          '<button type="button" class="fw-main-btn ghost" id="fwReplayMission">↺ 重玩本关</button>' +
          '<button type="button" class="fw-main-btn ghost" id="fwBackList2">← 任务列表</button></div>';
        html += resultCardHTML() + whyCardHTML();
      } else {
        html += resultCardHTML();
        html += '<div class="fw-result-btns fw-result-inline">' +
          '<button type="button" class="fw-main-btn green" id="fwNextYear">下一年 ▶</button>' +
          '<button type="button" class="fw-main-btn ghost" id="fwBackList2">← 任务列表</button></div>';
        if (run.whyOpen) html += whyCardHTML();
        else html += '<div class="fw-why-open"><button type="button" class="fw-mini-btn" id="fwWhyBtn">🤔 为什么？</button></div>';
      }
    } else if (run.phase === "summary") {
      html += summaryCardHTML();
      html += '<div class="fw-card fw-field-card">' + fieldBlockHTML(climate) +
        '<div class="fw-cap" id="fwCap">最终结果：🌿 ' + run.plants + " 株 · 🦕 " + run.herb + " 只 · 🦖 " + run.carn + " 只</div></div>";
    }
    html += "</div>";
    view.innerHTML = html;
    bindMission(view, false);
    syncDisabled(view);
  }
  function bindMission(view, animOnly) {
    var root = $("fwRoot"); uiRootEl = root;
    var fwEx = view.querySelector("#fwExplainBtn");
    if (fwEx) fwEx.addEventListener("click", function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      sfx("click");
      var ED = window.ExplainData;
      if (ED && ED.FOOD_ANIM && window.ExplainAnim) window.ExplainAnim.open(ED.FOOD_ANIM);
    });
    var back = view.querySelector("#fwBackList");
    if (back) back.addEventListener("click", function () { if (animOnly) return; sfx("click"); exitMission(); });
    var back2 = view.querySelector("#fwBackList2");
    if (back2) back2.addEventListener("click", function () { sfx("click"); exitMission(); });
    if (animOnly || run.phase === "anim") {
      var skip = view.querySelector("#fwSkipAnim");
      if (skip) skip.addEventListener("click", function (e) { if (e && e.stopPropagation) e.stopPropagation(); skipAnim(); });
      var field = view.querySelector("#fwField");
      if (field) field.addEventListener("click", function () { skipAnim(); });
      return;
    }
    if (run.phase === "plan") {
      Array.prototype.forEach.call(view.querySelectorAll("[data-action]"), function (b) {
        b.addEventListener("click", function () { if (b.disabled) return; useAction(b.getAttribute("data-action")); });
      });
      var undo = view.querySelector("#fwUndo");
      if (undo) undo.addEventListener("click", function () { undoAction(); });
      Array.prototype.forEach.call(view.querySelectorAll("[data-opt]"), function (b) {
        b.addEventListener("click", function () { if (b.disabled) return; answerPrediction(int(b.getAttribute("data-opt"), -1)); });
      });
      var read = view.querySelector("#fwRead");
      if (read) read.addEventListener("click", function () {
        if (!run.prediction || typeof window === "undefined" || !window.Speak || !window.Speak.speak) return;
        var q = run.prediction;
        var text = "先想一想。" + q.prompt + "。选项：" + q.opts.map(function (o, i) { return "第" + (i + 1) + "，" + o.text; }).join("；") + "。";
        try { window.Speak.speak(text, { onFail: function () { if (App && App.toast) App.toast("没有声音？检查静音开关或系统中文语音包"); } }); } catch (e) {}
      });
      var runBtn = view.querySelector("#fwRunYear");
      if (runBtn) runBtn.addEventListener("click", function () { if (runBtn.disabled) return; runYear(); });
    } else if (run.phase === "result") {
      var whyBtn = view.querySelector("#fwWhyBtn");
      if (whyBtn) whyBtn.addEventListener("click", function () { sfx("click"); openWhy(); });
      Array.prototype.forEach.call(view.querySelectorAll("[data-why]"), function (b) {
        b.addEventListener("click", function () { if (b.disabled) return; answerWhy(int(b.getAttribute("data-why"), -1)); });
      });
      var nextBtn = view.querySelector("#fwNextYear");
      if (nextBtn) nextBtn.addEventListener("click", function () { sfx("click"); advanceYear(); });
      var retryYearBtn = view.querySelector("#fwRetryYear");
      if (retryYearBtn) retryYearBtn.addEventListener("click", function () { sfx("click"); retryYear(); });
      var replayBtn = view.querySelector("#fwReplayMission");
      if (replayBtn) replayBtn.addEventListener("click", function () { sfx("click"); replayMission(); });
    } else if (run.phase === "summary") {
      var nextM = view.querySelector("#fwNextMission");
      if (nextM) nextM.addEventListener("click", function () { var id = nextMissionId(); if (id) startMission(id); });
      var rep = view.querySelector("#fwReplay");
      if (rep) rep.addEventListener("click", function () { sfx("click"); replayMission(); });
      var sback = view.querySelector("#fwSummaryBack");
      if (sback) sback.addEventListener("click", function () { sfx("click"); exitMission(); });
    }
  }
  function paintFree(view) {
    var w = taskListState();
    if (!w.free) {
      view.innerHTML = '<div class="view fw-view" id="fwRoot"><div class="fw-head-card"><h2>🔬 自由观测台</h2><div class="fw-head-sub">先通过全部 5 关生态救援挑战，就能解锁自由观测台。</div></div>' +
        '<button type="button" class="fw-main-btn" id="fwBackList">← 任务列表</button></div>';
      var b0 = view.querySelector("#fwBackList"); if (b0) b0.addEventListener("click", function () { showFree = false; render(); });
      uiRootEl = $("fwRoot"); syncDisabled(view); return;
    }
    var f = ensureFreeLab(w);
    var cl = climateOf(w.seed, f.year + 1);
    var last = f.history.length ? f.history[f.history.length - 1] : null;
    var histHtml = f.history.slice(-5).reverse().map(function (h) {
      return "<div>第 " + h.year + " 年（" + esc((h.climate && h.climate.label) || "") + "）：🌿" + h.plants + " · 🦕" + h.herb + " · 🦖" + h.carn + "</div>";
    }).join("");
    view.innerHTML =
      '<div class="view fw-view" id="fwRoot">' +
        '<div class="fw-topline"><button type="button" class="fw-back-btn" id="fwBackList">← 任务列表</button>' +
          '<div class="fw-title-mini"><b>🔬 自由观测台</b><span>第 ' + (f.year + 1) + ' 年</span></div></div>' +
        '<div class="fw-free-note">这里不计分、不拿徽章、不发 XP：随便加减，观察食物链怎么变化。</div>' +
        '<div class="fw-card fw-field-card">' +
          '<div class="fw-counts" id="fwCounts">' +
            '<span class="fw-count-item p">🌿 植物 <b>' + f.plants + '</b></span>' +
            '<span class="fw-count-item h">🦕 草食龙 <b>' + f.herb + "</b></span>" +
            '<span class="fw-count-item c">🦖 肉食龙 <b>' + f.carn + "</b></span>" +
          "</div>" +
          '<div class="fw-free-rows">' +
            '<div class="fw-free-row"><span>🌿 植物</span><button type="button" class="fw-mini-btn" data-fk="plants" data-fd="-5">−5</button><button type="button" class="fw-mini-btn" data-fk="plants" data-fd="5">+5</button></div>' +
            '<div class="fw-free-row"><span>🦕 草食龙</span><button type="button" class="fw-mini-btn" data-fk="herb" data-fd="-1">−1</button><button type="button" class="fw-mini-btn" data-fk="herb" data-fd="1">+1</button></div>' +
            '<div class="fw-free-row"><span>🦖 肉食龙</span><button type="button" class="fw-mini-btn" data-fk="carn" data-fd="-1">−1</button><button type="button" class="fw-mini-btn" data-fk="carn" data-fd="1">+1</button></div>' +
          "</div>" +
          '<div class="fw-field fw-field-slim" id="fwField"><div class="fw-hills"></div><div class="fw-lake"></div>' + skyHTML(cl.sky) + fieldHTML(f) + "</div>" +
          '<div class="fw-weather-line">' + (cl.sky === "rain" ? "🌧️" : cl.sky === "sun" ? "☀️" : cl.sky === "cloud" ? "☁️" : "⛅") + " 明年天气：<b>" + esc(cl.label) + "</b> · ☀️ 阳光 " + Math.round(cl.sun * 100) + "% · 💧 雨水 " + Math.round(cl.rain * 100) + "%</div>" +
          (last ? '<div class="fw-free-last">刚刚：第 ' + last.year + " 年结束 → 🌿 " + last.plants + " 株 · 🦕 " + last.herb + " 只 · 🦖 " + last.carn + " 只" + ((last.events && last.events.length) ? "（" + esc(last.events.slice(0, 2).join("；")) + "）" : "") + "</div>" : "") +
          '<div class="fw-result-btns"><button type="button" class="fw-main-btn green" id="fwFreeStep">⚡ 快速推演一年 ▶</button></div>' +
        "</div>" +
        (histHtml ? '<div class="fw-card fw-free-hist"><b>最近观察</b>' + histHtml + "</div>" : "") +
      "</div>";
    uiRootEl = $("fwRoot");
    var bk = view.querySelector("#fwBackList"); if (bk) bk.addEventListener("click", function () { showFree = false; render(); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-fk]"), function (b) {
      b.addEventListener("click", function () { sfx("click"); freeAdjust(b.getAttribute("data-fk"), int(b.getAttribute("data-fd"), 0)); });
    });
    var st = view.querySelector("#fwFreeStep"); if (st) st.addEventListener("click", function () { sfx("click"); freeStep(); });
    syncDisabled(view);
  }

  /* 自由观测台入口：任务列表点击后进入；run 保持 null */
  /* 原 render 方法保留主入口；自由观测台用内部标记显示 */
  var showFree = false;
  var _renderBase = render;
  render = function () {
    if (showFree && !run) {
      var view = $("view");
      if (view) {
        stopAnim(); uiToken++; uiRootEl = null;
        var w = taskListState();
        if (!w.free) { showFree = false; _renderBase(); return; }
        paintFree(view); return;
      }
    }
    _renderBase();
  };

  /* 任务列表自由观测台按钮：改为设置 showFree 后 render */
  /* 重新绑定 fwFreeBtn 在 paintList 中已绑定为 render()，这里通过 paintList 内闭包调整 */

  /* ---------- 调试钩子（供测试/排查） ---------- */
  function missionStateInfo() {
    var w = taskListState();
    var list = missions().map(function (m) {
      var p = w.missions[m.id] || {};
      return {
        id: m.id, name: m.name, done: !!p.done, bestBadges: clamp(int(p.bestBadges, 0), 0, 3),
        clears: Math.max(0, int(p.clears, 0)), unlocked: missionUnlocked(w, m),
        active: !!(w.active && String(w.active.missionId) === m.id)
      };
    });
    return {
      currentMission: w.currentMission || "",
      active: w.active ? objCopy(w.active) : null,
      free: !!w.free, allDone: allMissionsDone(w),
      totalBadges: computeTotalBadges(w), maxBadges: FW_MAX_BADGES,
      unlocked: unlockedIds(w),
      stats: { badges: computeTotalBadges(w), estimate: objCopy(w.stats.estimate), causal: objCopy(w.stats.causal) },
      missions: list
    };
  }
  function runState() {
    if (!run) return null;
    var q = run.prediction;
    return {
      active: true, missionId: run.missionId, yearIdx: run.yearIdx, years: missionYears(run.mission), phase: run.phase,
      plants: run.plants, herb: run.herb, carn: run.carn,
      budget: missionBudget(run.mission), budgetUsed: budgetUsed(run), budgetLeft: budgetLeft(),
      actionsThisYearCost: yearActionsCost(run), totalActions: run.totalActions,
      actions: run.actionStack.map(function (x) { return x.id; }), actionsUsed: budgetUsed(run),
      locked: !!run.locked,
      predictionSolved: !!run.predSolved,
      prediction: q ? {
        prompt: q.prompt, opts: q.opts.map(function (o) { return { text: o.text, ok: o.ok }; }),
        explain: q.explain, kind: q.kind, domain: q.domain,
        solved: !!run.predSolved, picked: run.predPicked.slice(), firstTry: run.predFirstTry
      } : null,
      climate: run.climate ? objCopy(run.climate) : null,
      after: run.after ? { plants: run.after.plants, herb: run.after.herb, carn: run.after.carn } : null,
      eval: run.eval ? { met: !!run.eval.met, failed: !!run.eval.failed, reasons: run.eval.reasons.slice(), progressText: run.eval.progressText } : null,
      whyOpen: !!run.whyOpen, whySolved: !!run.whySolved,
      why: run.why ? {
        prompt: run.why.prompt, opts: run.why.opts.map(function (o) { return { text: o.text, ok: o.ok }; }),
        chain: run.why.chain, explain: run.why.explain,
        open: !!run.whyOpen, solved: !!run.whySolved, picked: run.whyPicked.slice(), revealed: !!run.whyRevealed, firstTry: run.whyFirstTry
      } : null,
      badges: run.badges ? { count: run.badges.count, xp: run.badges.xp, items: run.badges.items.map(function (x) { return { label: x.label, earned: x.earned }; }) } : null,
      xp: run.xp, firstClear: !!run.firstClear,
      history: run.history.slice(), totalActions: run.totalActions,
      yearStart: run.yearStart ? {
        yearIdx: run.yearStart.yearIdx, plants: run.yearStart.plants, herb: run.yearStart.herb, carn: run.yearStart.carn,
        historyLen: run.yearStart.history.length, totalActions: run.yearStart.totalActions
      } : null,
      retryAvailable: run.phase === "result" && !!run.failed,
      met: !!run.met, failed: !!run.failed, lastYear: !!run.lastYear, cause: run.cause || "", dataLine: run.dataLine || "",
      animating: !!animating
    };
  }
  function whyInfo() {
    if (!run || !run.why) return null;
    if (run.phase !== "result" && run.phase !== "summary") return null;
    return {
      prompt: run.why.prompt, opts: run.why.opts.map(function (o) { return { text: o.text, ok: o.ok }; }),
      chain: run.why.chain, explain: run.why.explain,
      open: !!run.whyOpen, solved: !!run.whySolved, picked: run.whyPicked.slice(),
      revealed: !!run.whyRevealed, firstTry: run.whyFirstTry
    };
  }
  function badgesInfo() {
    if (run && run.badges) {
      return {
        count: run.badges.count, xp: run.badges.xp,
        items: run.badges.items.map(function (x) { return { label: x.label, earned: x.earned }; })
      };
    }
    var st = missionStateInfo();
    return { count: st.totalBadges, xp: 0, items: [], missions: st.missions };
  }

  var API = {
    render: render,
    setApp: setApp,
    /* 旧导出保留（属性测试 / 兼容） */
    _step: function () { return runYear(); },
    _stepYear: stepYear,
    _stepYearDetailed: stepYearDetailed,
    _climateOf: climateOf,
    _seasons: SEASONS,
    _world: world,
    _field: fieldHTML,
    _pos: posOf,
    _caps: { plant: PLANT_CAP, herb: HERB_CAP, carn: CARN_CAP },
    _isAnimating: function () { return !!animating; },
    /* v161 新调试钩子 */
    _missions: function () { return missions().map(function (m) { return objCopy(m); }); },
    _missionState: missionStateInfo,
    _startMission: function (id) { showFree = false; var ok = startMission(id); return ok ? runState() : false; },
    _useAction: function (id) { var ok = useAction(id); return ok ? runState() : false; },
    _undoAction: function () { var ok = undoAction(); return ok ? runState() : false; },
    _prediction: function () { if (!run || !run.prediction) return null; var q = run.prediction; return { prompt: q.prompt, opts: q.opts.map(function (o) { return { text: o.text, ok: o.ok }; }), explain: q.explain, kind: q.kind, domain: q.domain, solved: !!run.predSolved, picked: run.predPicked.slice(), locked: !!run.locked, feedback: run.predMsg }; },
    _answerPrediction: function (i) { var ok = answerPrediction(i); return ok ? runState() : false; },
    _runYear: function () { var ok = runYear(); return ok ? runState() : false; },
    _skipAnim: function () { skipAnim(); return runState(); },
    _whyQuestion: function () { return whyInfo(); },
    _answerWhy: function (i) { var ok = answerWhy(i); return ok ? runState() : false; },
    _runState: runState,
    _badges: badgesInfo,
    _freeInfo: function () { return freeInfo(); },
    _startFree: function () { showFree = true; run = null; render(); return freeInfo(); },
    _freeAdjust: function (k, d) { var ok = freeAdjust(k, d); return ok ? freeInfo() : false; },
    _freeStep: function () { var ok = freeStep(); return ok ? freeInfo() : false; },
    _nextYear: function () { var ok = advanceYear(); return ok ? runState() : false; },
    _retryYear: function () { var ok = retryYear(); return ok ? runState() : false; },
    _replayMission: function () { var ok = replayMission(); return ok ? runState() : false; },
    _retry: function () { var ok = retryYear(); return ok ? runState() : false; },
    _backList: function () { showFree = false; exitMission(); return missionStateInfo(); }
  };
  if (typeof window !== "undefined") { window.FoodWeb = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
