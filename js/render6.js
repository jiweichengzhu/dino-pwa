/* ===== render6.js：写实恐龙精灵渲染器（AI 写实立绘 + 电影感卡面） =====
 * 目标：告别抽象矢量/像素/低模观感 —— 直接使用高保真写实恐龙立绘（内嵌 base64），
 * 以「电影感卡面」呈现：暗色环境、暗角景深、五部位交互热区、机甲阶段能量化、装备全息件。
 *
 * API（classic script，零依赖，双导出 window.Dino6 / module.exports）：
 *   build(opts) -> element        buildEnemy(opts) -> element
 *   mount(container, opts) -> handle
 *   jump(handle) dance(handle) react(handle, part) stopAll() preloadAll()
 *   _geometry(specId, tier, stage)  // node 可测纯计算
 *
 * opts（与旧 Dino 协议一致）：
 *   spec, tier, stage, equip, interactive, onPart, enemy, pal, mirror, animate, uidKey
 * 贴图缺失 / 无 DOM / 无数据时返回 { fallback:true, hint }，由上层渲染链继续降级。
 */
(function (root) {
  "use strict";

  var D = (typeof window !== "undefined" && window.DATA)
    ? window.DATA
    : (typeof require !== "undefined" ? require("./data.js") : {});
  var SD = (typeof window !== "undefined") ? (window.SPRITE_DATA || null) : null;
  if (!SD && typeof require !== "undefined") {
    try {
      var ga = require("./sprite-data-a.js"), gb = require("./sprite-data-b.js"), gc = require("./sprite-data-c.js");
      SD = { v: 1, images: {}, meta: {} };
      [ga, gb, gc].forEach(function (g) {
        if (!g || !g.images) return;
        for (var k in g.images) if (Object.prototype.hasOwnProperty.call(g.images, k)) SD.images[k] = g.images[k];
        if (g.meta && g.meta.cropped) SD.cropped = true;
      });
    } catch (e) { SD = null; }
  }

  /* ---------- 贴图元数据：朝向 / 五部位热区 / 装备挂载点（% of 4:3 画面） ----------
   * faceRight: 该立绘里恐龙头是否朝右（渲染时统一「玩家朝右 / 敌人朝左」）
   * dirOverride: 个别贴图（如幼年图）与同骨架成年图朝向不一致时按 key 覆盖
   * zones: [x1%, y1%, x2%, y2%]（画面坐标，未翻转）
   * anchors: [x%, y%, 宽度%]（画面坐标，未翻转）
   */
  var STAGE_SUFFIX = ["egg", "juvenile", "adult", "mecha", "ultimate"];
  var GEAR_SLOTS = ["headwear", "weapon", "back", "tail", "aura", "badge", "handheld"];

  var PLANS = {
    ther: { // 霸王龙科：立绘头朝右
      faceRight: true,
      zones: { head: [62, 10, 94, 46], body: [28, 27, 62, 70], tail: [2, 28, 40, 62], legs: [32, 50, 68, 97], arms: [50, 42, 68, 62] },
      anchors: { headwear: [80, 6, 16], weapon: [60, 50, 13], back: [50, 18, 20], tail: [14, 44, 15], aura: [50, 42, 94], badge: [56, 42, 9], handheld: [64, 54, 9] }
    },
    rapt: { // 迅猛龙科：立绘头朝左
      faceRight: false,
      zones: { head: [4, 8, 36, 40], body: [28, 26, 66, 68], tail: [62, 30, 97, 62], legs: [30, 48, 66, 94], arms: [36, 38, 56, 58] },
      anchors: { headwear: [14, 6, 15], weapon: [42, 50, 12], back: [40, 20, 18], tail: [80, 44, 15], aura: [50, 42, 94], badge: [42, 40, 9], handheld: [40, 54, 9] }
    },
    cera: { // 角龙科：立绘头朝左
      faceRight: false,
      zones: { head: [2, 12, 34, 56], body: [30, 26, 64, 74], tail: [62, 34, 98, 66], legs: [32, 52, 66, 97], arms: [24, 46, 44, 68] },
      anchors: { headwear: [12, 8, 20], weapon: [42, 54, 13], back: [52, 22, 21], tail: [82, 44, 16], aura: [50, 44, 94], badge: [44, 46, 9], handheld: [44, 56, 9] }
    },
    steg: { // 剑龙科：立绘头朝左
      faceRight: false,
      zones: { head: [2, 26, 24, 56], body: [18, 24, 66, 76], tail: [64, 30, 98, 62], legs: [28, 52, 68, 97], arms: [16, 50, 34, 72] },
      anchors: { headwear: [9, 24, 14], weapon: [46, 60, 12], back: [50, 16, 23], tail: [88, 36, 13], aura: [50, 46, 94], badge: [48, 44, 8], handheld: [48, 60, 9] }
    },
    anky: { // 甲龙科：立绘头朝左
      faceRight: false,
      zones: { head: [2, 26, 26, 58], body: [20, 22, 68, 78], tail: [68, 34, 98, 70], legs: [28, 54, 70, 97], arms: [14, 50, 32, 74] },
      anchors: { headwear: [10, 22, 15], weapon: [46, 62, 11], back: [50, 16, 25], tail: [90, 46, 13], aura: [50, 46, 94], badge: [48, 44, 8], handheld: [48, 62, 9] }
    },
    saur: { // 蜥脚类：立绘头朝左（长颈上扬）
      faceRight: false,
      zones: { head: [2, 0, 34, 30], body: [26, 24, 66, 76], tail: [64, 30, 98, 64], legs: [34, 50, 68, 97], arms: [26, 40, 42, 60] },
      anchors: { headwear: [12, 2, 15], weapon: [46, 56, 11], back: [50, 18, 22], tail: [88, 46, 14], aura: [50, 44, 94], badge: [46, 46, 8], handheld: [46, 58, 8] }
    },
    pter: { // 翼龙类：立绘头朝左、翼展向右
      faceRight: false,
      zones: { head: [24, 4, 58, 40], body: [40, 26, 70, 66], tail: [60, 10, 98, 70], legs: [46, 56, 64, 88], arms: [4, 16, 40, 62] },
      anchors: { headwear: [36, 4, 14], weapon: [52, 58, 12], back: [66, 16, 21], tail: [86, 42, 14], aura: [50, 40, 94], badge: [52, 40, 8], handheld: [54, 58, 9] }
    },
    spin: { // 棘龙科：立绘头朝左
      faceRight: false,
      zones: { head: [2, 18, 30, 50], body: [26, 24, 66, 72], tail: [64, 32, 98, 64], legs: [28, 50, 66, 97], arms: [24, 42, 42, 62] },
      anchors: { headwear: [12, 12, 16], weapon: [36, 54, 12], back: [50, 12, 22], tail: [84, 42, 14], aura: [50, 44, 94], badge: [40, 44, 8], handheld: [40, 54, 9] }
    }
  };
  var DIR_OVERRIDE = {
    // 个别贴图（幼年/机甲/究极/战甲）与同骨架成年图朝向相反时按 key 覆盖
    "ther_mecha": false, "ther_ultimate": false,
    "ther_armored": false, "rapt_armored": false,
    "steg_adult": true,
    "saur_mecha": true,
    "cera_ultimate": true, "steg_ultimate": true,
    "pter_ultimate": true, "spin_ultimate": true
  };
  var ENEMY_META = {
    rock: { faceRight: false, base: "anky_adult", cls: "rdino-enemy-rock" },
    flame: { faceRight: false, base: "spin_adult", cls: "rdino-enemy-flame" },
    shadow: { faceRight: false, base: "pter_adult", cls: "rdino-enemy-shadow" },
    /* 2D 闯关随机怪物（用骨架原画 + 色调区分） */
    beast: { faceRight: false, base: "rapt_adult", cls: "rdino-enemy-beast" },
    golem: { faceRight: false, base: "anky_adult", cls: "rdino-enemy-golem" },
    venom: { faceRight: false, base: "steg_adult", cls: "rdino-enemy-venom" },
    frost: { faceRight: false, base: "cera_adult", cls: "rdino-enemy-frost" },
    wraith: { faceRight: false, base: "pter_adult", cls: "rdino-enemy-wraith" }
  };
  var EGG_META = { faceRight: false, zones: { egg: [16, 10, 84, 97] }, anchors: {} };

  function hasDOM() {
    return typeof document !== "undefined" && !!document.createElement && typeof Image !== "undefined";
  }
  function dataOf() {
    if (!SD && typeof window !== "undefined" && window.SPRITE_DATA) SD = window.SPRITE_DATA;
    return SD && SD.images ? SD : null;
  }
  function speciesPlan(specId) {
    var spec = D.SPECIES && D.SPECIES[specId];
    return spec && spec.plan ? spec.plan : "ther";
  }
  function speciesName(specId) {
    var s = D.SPECIES && D.SPECIES[specId];
    return s ? s.name : "";
  }
  function tierOf(opts) {
    if (opts.enemy) return 3;
    var t = opts.tier || 1;
    return Math.max(1, Math.min(4, t));
  }
  function stageOf(opts) {
    return opts.stage == null ? 1 : opts.stage;
  }

  /* 解析实际使用的贴图 key：
   * - 究极/机甲阶段有专属图则用专属图，否则按 究极→机甲→成年 的顺序降级 + 特效
   * - 幼年没有专属图 → 用成年图 +「幼小」取景
   * - 敌人没有专属图 → 用对应骨架成年图 + 怪物化调色
   */
  function firstExisting(data, keys) {
    for (var i = 0; i < keys.length; i++) if (keys[i] && data.images[keys[i]]) return keys[i];
    return null;
  }
  function resolveSprite(opts, data) {
    var plan = speciesPlan(opts.spec);
    var stage = stageOf(opts);
    if (opts.enemy) {
      var em = ENEMY_META[opts.enemy] || ENEMY_META.rock;
      var ekey = firstExisting(data, ["enemy_" + opts.enemy, em.base]);
      return { key: ekey, plan: "enemy", meta: em, fallbackUsed: ekey !== "enemy_" + opts.enemy };
    }
    if (stage <= 0) {
      var eggKey = firstExisting(data, ["cute_egg", "egg"]);
      return { key: eggKey, plan: plan, meta: EGG_META, fallbackUsed: eggKey !== "egg", cute: eggKey === "cute_egg" };
    }
    var want = plan + "_" + (STAGE_SUFFIX[stage] || "adult");
    var spKey = opts.plain ? "" : ("sp_" + opts.spec + "_adult");
    var cuteKey = "cute_sp_" + opts.spec; // 成年 Q 版（基础）
    var cuteStageKey = "cute_sp_" + opts.spec + "_" + (STAGE_SUFFIX[stage] || "adult"); // 该物种该阶段的专属 Q 版
    var chain;
    if (stage === 1) chain = [cuteStageKey, cuteKey, spKey, plan + "_juvenile", plan + "_adult"];
    else if (stage === 2) chain = [cuteKey, spKey, plan + "_adult"];
    else if (stage === 3) chain = [cuteStageKey, cuteKey, plan + "_mecha", spKey, plan + "_adult"];
    else chain = [cuteStageKey, cuteKey, plan + "_ultimate", plan + "_mecha", spKey, plan + "_adult"];
    var key = firstExisting(data, chain);
    var cuteUsed = key === cuteKey || key === cuteStageKey;
    return { key: key, plan: plan, meta: PLANS[plan] || PLANS.ther, fallbackUsed: !cuteUsed && key !== want, cute: cuteUsed };
  }

  /* 物种色调变体 + 阶段滤镜 */
  /* 玩家自己调的涂装（v41）：色相/饱和/亮度/对比，叠在原有滤镜之上 */
  function paintFilter(paint) {
    if (!paint) return [];
    var out = [];
    var h = Number(paint.h);
    if (isFinite(h) && h !== 0) out.push("hue-rotate(" + (h % 360).toFixed(0) + "deg)");
    var sa = Number(paint.s);
    if (isFinite(sa) && Math.abs(sa - 1) > 0.01) out.push("saturate(" + Math.max(0.2, Math.min(2.2, sa)).toFixed(2) + ")");
    var br = Number(paint.b);
    if (isFinite(br) && Math.abs(br - 1) > 0.01) out.push("brightness(" + Math.max(0.6, Math.min(1.5, br)).toFixed(2) + ")");
    var co = Number(paint.c);
    if (isFinite(co) && Math.abs(co - 1) > 0.01) out.push("contrast(" + Math.max(0.7, Math.min(1.5, co)).toFixed(2) + ")");
    return out;
  }

  function imgFilter(opts, info) {
    var f = [];
    if (!opts.enemy) {
      var pt = opts.paint;
      if (!pt && root.Store && root.Store.paintOf) pt = root.Store.paintOf(opts.spec);
      var pf = paintFilter(pt);
      if (pf.length) return pf.join(" ");
    }
    if (opts.enemy) {
      if (opts.enemy === "rock") f.push("grayscale(.65)", "brightness(.82)", "contrast(1.12)");
      else if (opts.enemy === "flame") f.push("hue-rotate(-22deg)", "saturate(1.5)", "brightness(.92)", "contrast(1.08)");
      else if (opts.enemy === "beast") f.push("hue-rotate(-12deg)", "saturate(1.35)", "brightness(.72)", "contrast(1.18)");
      else if (opts.enemy === "golem") f.push("grayscale(.4)", "brightness(.8)", "contrast(1.14)", "sepia(.18)");
      else if (opts.enemy === "venom") f.push("hue-rotate(85deg)", "saturate(1.45)", "brightness(.82)", "contrast(1.1)");
      else if (opts.enemy === "frost") f.push("hue-rotate(160deg)", "saturate(1.2)", "brightness(1.02)", "contrast(1.1)");
      else if (opts.enemy === "wraith") f.push("hue-rotate(255deg)", "saturate(1.5)", "brightness(.72)", "contrast(1.2)");
      else f.push("hue-rotate(225deg)", "saturate(1.35)", "brightness(.68)", "contrast(1.15)");
      return f.join(" ");
    }
    var stage = stageOf(opts);
    if (info && info.cute) {
      // Q 版形象：保留萌系配色；机甲/究极阶段用 CSS 光效与滤镜区分
      if (stage === 3) f.push("contrast(1.08)", "saturate(.85)", "brightness(1.02)");
      else if (stage === 4) f.push("contrast(1.12)", "saturate(1.05)", "brightness(1.04)", "sepia(.1)");
      // v35：没有专属立绘的物种，用色相把它和同骨架的伙伴区分开（程序化物种）
      var cs = D.SPECIES && D.SPECIES[opts.spec];
      if (cs && info.fallbackUsed && typeof cs.hue === "number") {
        var dh = ((cs.hue % 360) - 180) * 0.55;
        f.push("hue-rotate(" + dh.toFixed(1) + "deg)", "saturate(1.18)");
      }
      return f.join(" ");
    }
    if (stage <= 0) return "";
    var spec = D.SPECIES && D.SPECIES[opts.spec];
    if (spec) {
      var hue = typeof spec.hue === "number" ? spec.hue : 0;
      var delta = ((hue % 360) - 180) * 0.22; // ±40°
      f.push("hue-rotate(" + delta.toFixed(1) + "deg)");
      f.push("saturate(" + (0.92 + (tierOf(opts) - 1) * 0.06).toFixed(2) + ")");
    }
    if (stage === 3) { f.push("contrast(1.12)", "saturate(.92)", "brightness(1.03)", "hue-rotate(" + (delta * 0.9).toFixed(1) + "deg)"); }
    if (stage === 4) { f.push("contrast(1.16)", "saturate(1.12)", "brightness(1.06)", "sepia(.08)", "hue-rotate(" + (delta * 1.1).toFixed(1) + "deg)"); }
    return f.join(" ");
  }

  var mounts = [];
  /* ---------- 装备「真正穿戴」：绿色幕布抠像 + 叠加到恐龙身上 ---------- */
  var GEAR_WEAR_SCALE = { headwear: 0.95, weapon: 0.9, back: 0.85, tail: 0.8, badge: 0.85, handheld: 0.9 };
  var silCache = {};
  /* 估算恐龙在画面里的包围盒（根据背景色差异），用来把装备贴到正确部位 */
  function silhouetteOf(key, src, cb) {
    if (Object.prototype.hasOwnProperty.call(silCache, key)) { cb(silCache[key]); return; }
    var im = new Image();
    im.onload = function () {
      var result = null;
      try {
        var W = 64, H = 48, cv = document.createElement("canvas");
        cv.width = W; cv.height = H;
        var ctx = cv.getContext && cv.getContext("2d");
        if (ctx) {
          ctx.drawImage(im, 0, 0, W, H);
          var d = ctx.getImageData(0, 0, W, H).data;
          function col(x, y) { var i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; }
          var cs = [col(0, 0), col(W - 1, 0), col(0, H - 1), col(W - 1, H - 1)];
          var bg = [0, 0, 0];
          cs.forEach(function (c) { bg[0] += c[0] / 4; bg[1] += c[1] / 4; bg[2] += c[2] / 4; });
          var minX = W, maxX = -1, minY = H, maxY = -1, count = 0;
          for (var y = 0; y < H; y++) {
            for (var x = 0; x < W; x++) {
              var c = col(x, y);
              var dist = Math.sqrt(Math.pow(c[0] - bg[0], 2) + Math.pow(c[1] - bg[1], 2) + Math.pow(c[2] - bg[2], 2)) / 441;
              if (dist > 0.16) {
                count++;
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
              }
            }
          }
          if (count > W * H * 0.03 && maxX > minX && maxY > minY) {
            result = { l: minX / W, t: minY / H, r: (maxX + 1) / W, b: (maxY + 1) / H };
          }
        }
      } catch (e) {}
      silCache[key] = result;
      cb(result);
    };
    im.onerror = function () { silCache[key] = null; cb(null); };
    im.src = src;
  }
  function gearAnchorsFromBBox(bb, faceRight) {
    var w = bb.r - bb.l, h = bb.b - bb.t;
    var headX = faceRight ? bb.r - w * 0.18 : bb.l + w * 0.18;
    var tailX = faceRight ? bb.l + w * 0.15 : bb.r - w * 0.15;
    var midX = (bb.l + bb.r) / 2;
    return {
      headwear: [headX * 100, (bb.t + h * 0.16) * 100, w * 0.30 * 100],
      back: [midX * 100, (bb.t + h * 0.14) * 100, w * 0.36 * 100],
      badge: [midX * 100, (bb.t + h * 0.50) * 100, w * 0.16 * 100],
      tail: [tailX * 100, (bb.t + h * 0.64) * 100, w * 0.22 * 100],
      weapon: [headX * 100, (bb.t + h * 0.60) * 100, w * 0.24 * 100],
      handheld: [headX * 100, (bb.t + h * 0.62) * 100, w * 0.22 * 100]
    };
  }
  var keyedCache = {};
  function keyGreenCanvas(img) {
    var cv = document.createElement("canvas");
    cv.width = img.naturalWidth || img.width || 0;
    cv.height = img.naturalHeight || img.height || 0;
    if (!cv.getContext || !cv.width || !cv.height) return cv;
    var ctx = cv.getContext("2d");
    if (!ctx) return cv;
    ctx.drawImage(img, 0, 0);
    try {
      var id = ctx.getImageData(0, 0, cv.width, cv.height);
      var d = id.data;
      var w = cv.width, h = cv.height;
      // 判断背景类型：取四角平均色。绿色幕布 → 色度抠像；近黑背景 → 亮度抠像
      function avgCorner(x0, y0) {
        var r = 0, g = 0, b = 0, n = 0;
        for (var yy = y0; yy < Math.min(y0 + 8, h); yy++) {
          for (var xx = x0; xx < Math.min(x0 + 8, w); xx++) {
            var i = (yy * w + xx) * 4;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
          }
        }
        return { r: r / n, g: g / n, b: b / n };
      }
      var c1 = avgCorner(0, 0), c2 = avgCorner(w - 8, 0), c3 = avgCorner(0, h - 8), c4 = avgCorner(w - 8, h - 8);
      var bg = { r: (c1.r + c2.r + c3.r + c4.r) / 4, g: (c1.g + c2.g + c3.g + c4.g) / 4, b: (c1.b + c2.b + c3.b + c4.b) / 4 };
      var isGreenBg = bg.g > 60 && bg.g > bg.r * 1.2 && bg.g > bg.b * 1.2;
      var isDarkBg = !isGreenBg && (bg.r + bg.g + bg.b) / 3 < 64;
      if (isGreenBg) {
        for (var i = 0; i < d.length; i += 4) {
          var r = d[i], g = d[i + 1], b = d[i + 2];
          var green = g > 70 && g > r * 1.28 && g > b * 1.28;
          if (green) { d[i + 3] = 0; }
          else {
            var maxRB = Math.max(r, b);
            if (g > maxRB) d[i + 1] = Math.round(maxRB * 0.92 + g * 0.08);
          }
        }
      } else if (isDarkBg) {
        // 黑底装备图：用亮度估算透明度（保留金属高光与发光）
        for (var j = 0; j < d.length; j += 4) {
          var lum = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2];
          var a = (lum - 10) / 26;
          if (a <= 0) a = 0; else if (a > 1) a = 1;
          d[j + 3] = Math.round(a * 255 * (d[j + 3] / 255));
        }
      }
      ctx.putImageData(id, 0, 0);
    } catch (e) {}
    return cv;
  }
  function loadKeyed(key, src, cb) {
    if (Object.prototype.hasOwnProperty.call(keyedCache, key)) { cb(keyedCache[key]); return; }
    var im = new Image();
    im.onload = function () {
      var cv = keyGreenCanvas(im);
      keyedCache[key] = cv;
      cb(cv);
    };
    im.onerror = function () { keyedCache[key] = null; cb(null); };
    im.src = src;
  }

  function el(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  }

  /* ---------- 卡面 DOM ---------- */

  /* ---------- v35：装备「真穿」与阶段战甲（纯 SVG，无贴图依赖） ---------- */
  var RARITY_COLOR = { 1: "#9aa7c7", 2: "#6fd0ff", 3: "#b06bff", 4: "#ffc25a", 5: "#ff6bd6" };
  /* 挂载点：以 4:3 卡面为坐标（百分比），随阶段略微放大 */
  var GEAR_ANCHORS = {
    1: { headwear: [50, 20, 13], weapon: [66, 60, 10], back: [36, 38, 15], tail: [70, 62, 11], badge: [44, 55, 8], handheld: [63, 62, 9] },
    2: { headwear: [50, 16, 15], weapon: [67, 57, 12], back: [34, 36, 17], tail: [72, 61, 12], badge: [43, 53, 8], handheld: [65, 60, 9] },
    3: { headwear: [50, 14, 17], weapon: [69, 55, 13], back: [32, 34, 19], tail: [75, 61, 13], badge: [42, 51, 9], handheld: [66, 58, 10] },
    4: { headwear: [50, 12, 18], weapon: [70, 54, 14], back: [31, 33, 20], tail: [76, 61, 14], badge: [41, 50, 9], handheld: [67, 57, 10] }
  };
  /* 颜色工具：同一个稀有度色调派生出亮面/暗面，装备才有体积感 */
  function parseHex(h) {
    h = String(h == null ? "" : h).trim();
    /* mix() 的返回值就是 rgb(...)，会被再次喂进 parseHex —— 必须能认 */
    var m = h.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    h = h.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return [isFinite(r) ? r : 154, isFinite(g) ? g : 167, isFinite(b) ? b : 199];
  }
  function mix(c, target, t) {
    var v = parseHex(c), w = parseHex(target);
    return "rgb(" + Math.round(v[0] + (w[0] - v[0]) * t) + "," + Math.round(v[1] + (w[1] - v[1]) * t) + "," + Math.round(v[2] + (w[2] - v[2]) * t) + ")";
  }

  /* 该物种该阶段在立绘上量出来的真实挂载点（build 期由 analyze-sprites.js 生成） */
  /* 一张图对应一条挂点记录：成年/蛋用物种名，其余阶段加后缀 */
  function anchorRecOf(spec, stage) {
    var A = root.SPRITE_ANCHORS;
    if (!A || !spec) return null;
    var suffix = STAGE_SUFFIX[Math.max(0, Math.min(4, stage || 0))];
    return A[spec + (suffix === "adult" || suffix === "egg" ? "" : "_" + suffix)] || A[spec] || null;
  }
  /* 量出来的挂点是「轮廓极值」，直接摆会贴在轮廓外沿（尾环飘在尾巴外面、剑悬在肚子前面）。
   * 这里按躯干尺寸往里收一点，并给每件一个符合佩戴动作的角度。 */
  function nudgeAnchor(slot, a, meta) {
    var m = meta || {};
    var fd = m.frontDir || 1, bw = m.bodyW || 30, bh = m.bodyH || 60;
    var x = a[0], y = a[1], w = a[2], rot = a[3] || 0;
    /* 挂点取的是「轮廓极值」，物件以它为中心摆 -> 天然有一半探到轮廓外。
     * 要收进去的量就是它自己的半宽（w 就在数据里），不是躯干宽度的百分比。 */
    if (slot === "headwear") { x += fd * w * 0.18; y += w * 0.42; }
    else if (slot === "tail") { x += fd * w * 0.42; y -= w * 0.10; w *= 0.9; }
    else if (slot === "back") { y += w * 0.10; }
    else if (slot === "weapon") { x += fd * w * 0.30; y -= w * 0.10; rot = (a[3] || 0) + (fd > 0 ? -22 : 22); }
    else if (slot === "handheld") { x += fd * bw * 0.12; y -= bh * 0.05; }
    else if (slot === "badge") { y += bh * 0.02; }
    return [Math.max(2, Math.min(98, x)), Math.max(2, Math.min(98, y)), w, rot];
  }
  function anchorOf(slot, spec, stage, meta) {
    var rec = anchorRecOf(spec, stage);
    var real = rec && rec.anchors && rec.anchors[slot];
    if (real) return nudgeAnchor(slot, real, rec.meta || meta);
    var tuned = meta && meta.anchors && meta.anchors[slot];
    if (tuned) return tuned;
    var table = GEAR_ANCHORS[Math.max(1, Math.min(4, stage || 2))] || GEAR_ANCHORS[2];
    return table[slot] || [50, 50, 10];
  }

  var _gid = 0;
  function svgWrap(inner, defs, vb) {
    var v = vb || [100, 100];
    return '<svg viewBox="0 0 ' + v[0] + " " + v[1] + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      (defs ? "<defs>" + defs + "</defs>" : "") + inner + "</svg>";
  }

  /* ===== 装备件（v103 重做）=====
   * 上一版是半透明色块 + 白色描边，压在写实立绘上像贴纸（孩子原话「格格不入」）。
   * 这一版按「实体金属件」画：不透明渐变 + 受光面高光 + 背光面压暗 + 接触阴影（AO），
   * 每件按它所在的部位取形（皇冠贴着头顶弧线、护肩压在肩上、剑握在爪里、尾环箍在尾上）。 */
  /* 每槽：画布比例（vb）+ 相对挂点宽度的缩放（scale） */
  var GEAR_ART = {
    headwear: { vb: [100, 100], scale: 0.9 },
    back: { vb: [150, 100], scale: 1.0 },
    weapon: { vb: [56, 124], scale: 1.0 },
    tail: { vb: [100, 100], scale: 1.0 },
    badge: { vb: [100, 100], scale: 1.45 },
    handheld: { vb: [100, 100], scale: 1.08 }
  };

  function gearSVG(slot, rarity, itemColor) {
    var base = itemColor || RARITY_COLOR[rarity] || RARITY_COLOR[1];
    /* 主体是「金属」，稀有度只活在宝石和镶边上 —— 整件都染成稀有度色会变成塑料玩具。 */
    var STEEL = "#cfd8e6", GOLD = "#e8c076";
    var alloy = mix(STEEL, base, 0.22);
    if (rarity >= 4) alloy = mix(GOLD, base, 0.25);
    var metal = mix(alloy, "#ffffff", 0.34);     // 主体受光面
    var metalLit = mix(alloy, "#ffffff", 0.62);  // 顶面
    var hi = mix(alloy, "#ffffff", 0.90);        // 高光
    var edge = mix(alloy, "#0b1018", 0.40);      // 背光/厚度
    var deep = mix(alloy, "#05070d", 0.62);      // 轮廓
    var id = "g" + (++_gid);
    var vb = (GEAR_ART[slot] || {}).vb || [100, 100];
    var defs = "";
    function grad(k, stops, rot) {
      defs += '<linearGradient id="' + id + k + '" x1="0" y1="0" x2="' + (rot === "h" ? 1 : 0.35) + '" y2="1">' + stops + "</linearGradient>";
      return "url(#" + id + k + ")";
    }
    function rgrad(k, stops) {
      defs += '<radialGradient id="' + id + k + '" cx=".38" cy=".3" r=".78">' + stops + "</radialGradient>";
      return "url(#" + id + k + ")";
    }
    var gBody = grad("b", '<stop offset="0" stop-color="' + metalLit + '"/><stop offset=".42" stop-color="' + metal + '"/><stop offset="1" stop-color="' + edge + '"/>');
    var gLip = grad("l", '<stop offset="0" stop-color="' + hi + '"/><stop offset=".55" stop-color="' + metal + '"/><stop offset="1" stop-color="' + deep + '"/>');
    var gGem = rgrad("g", '<stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="' + hi + '"/><stop offset="1" stop-color="' + deep + '"/>');
    // 接触阴影：物件压在身体上投出的暗部
    defs += '<radialGradient id="' + id + 's" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="rgba(0,0,0,.55)"/><stop offset=".6" stop-color="rgba(0,0,0,.26)"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>';
    defs += '<filter id="' + id + 'bl" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>';
    var shadow = function (cx, cy, rx, ry, rot) {
      return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 1.15) + '" ry="' + (ry * 1.45) + '"' +
        (rot ? ' transform="rotate(' + rot + " " + cx + " " + cy + ')"' : "") +
        ' fill="url(#' + id + 's)" filter="url(#' + id + 'bl)"/>';
    };
    /* 线宽用的是 viewBox 单位，190px 卡上 1 个 viewBox 单位 ≈ 0.45px —— 必须比"看起来正常"粗一倍，
     * 否则图鉴 92px 格里只剩 0.1px 的虚影。 */
    var outline = 'stroke="' + deep + '" stroke-width="2.2" stroke-linejoin="round" stroke-opacity=".5"';
    var shine = 'stroke="' + hi + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".85"';
    var inner = "";

    if (slot === "headwear") {
      // 皇冠：一圈带厚度的冠箍贴着头顶弧线，上面五枚高低不一的尖
      var spikes = "";
      [[14, 30], [31, 18], [50, 8], [69, 18], [86, 30]].forEach(function (sp, i) {
        var x = sp[0], top = sp[1];
        spikes += '<path d="M' + (x - 7) + ' 62 L' + x + " " + top + " L" + (x + 7) + ' 62 Z" fill="' + gBody + '" ' + outline + '/>' +
          '<path d="M' + x + " " + top + " L" + (x + 7) + ' 62" stroke="' + deep + '" stroke-width="1" opacity=".45" fill="none"/>' +
          '<path d="M' + (x - 5.5) + ' 60 L' + x + " " + (top + 3) + '" ' + shine + ' stroke-width="1.8" opacity=".7"/>';
      });
      inner = shadow(50, 82, 34, 8) + spikes +
        // 冠箍：上沿亮、下沿暗，中间压一道凹槽，读起来是有厚度的金属圈
        '<path d="M10 60 Q50 50 90 60 L88 78 Q50 68 12 78 Z" fill="' + gBody + '" ' + outline + '/>' +
        '<path d="M11 62 Q50 52 89 62" ' + shine + '/>' +
        '<path d="M12 74 Q50 64 88 74" stroke="' + deep + '" stroke-width="1.4" opacity=".55" fill="none"/>' +
        '<circle cx="50" cy="63" r="4.2" fill="' + gGem + '" ' + outline + '/>' +
        '<circle cx="50" cy="61.4" r="1.4" fill="#fff" opacity=".85"/>' +
        '<circle cx="27" cy="64" r="2.6" fill="' + gGem + '" ' + outline + '/>' +
        '<circle cx="73" cy="64" r="2.6" fill="' + gGem + '" ' + outline + '/>';
    } else if (slot === "back") {
      // 护肩：左右各一片扣在肩上，外沿有厚度、内沿有高光，肩下压出阴影
      var pauldron = function (cx, flip) {
        return '<g transform="translate(' + cx + ',0)' + (flip ? " scale(-1,1)" : "") + '">' +
          shadow(22, 68, 24, 7, -6) +
          '<path d="M2 44 C0 20 22 8 44 14 L52 26 C46 44 32 58 12 62 Z" fill="' + gBody + '" ' + outline + '/>' +
          '<path d="M4 42 C4 22 22 12 40 16" ' + shine + ' stroke-width="1.6"/>' +
          '<path d="M8 50 C20 44 33 34 41 24" stroke="' + deep + '" stroke-width="1.1" opacity=".45" fill="none"/>' +
          '<path d="M2 44 C4 56 14 62 22 64 L24 56 C14 52 8 48 2 44 Z" fill="' + gLip + '" opacity=".9"/>' +
          '<circle cx="26" cy="30" r="2.6" fill="' + gGem + '" ' + outline + '/>' +
          "</g>";
      };
      inner = pauldron(8, false) + pauldron(90, true);
    } else if (slot === "weapon") {
      // 短剑：剑柄握在爪里（下），刃朝上，刃身有中脊高光
      inner = shadow(28, 116, 15, 5) +
        '<path d="M28 4 L40 26 L37 84 L28 96 L19 84 L16 26 Z" fill="' + gBody + '" ' + outline + '/>' +
        '<path d="M28 10 L28 88" ' + shine + ' stroke-width="1.6" opacity=".75"/>' +
        '<path d="M28 6 L34 24 L28 24 Z" fill="' + hi + '" opacity=".45"/>' +
        '<rect x="10" y="92" width="36" height="8" rx="4" fill="' + gLip + '" ' + outline + '/>' +
        '<rect x="10" y="92" width="36" height="2.6" rx="1.3" fill="' + hi + '" opacity=".55"/>' +
        '<rect x="23" y="99" width="10" height="17" rx="5" fill="' + gBody + '" ' + outline + '/>' +
        '<circle cx="28" cy="118" r="4.6" fill="' + gGem + '" ' + outline + '/>';
    } else if (slot === "tail") {
      // 尾环：前弧粗亮、后弧细暗，读作箍在尾巴上
      inner = shadow(50, 76, 34, 11, -14) +
        '<g transform="rotate(-14 50 50)">' +
        '<path d="M14 50 A36 22 0 0 0 86 50" fill="none" stroke="' + deep + '" stroke-width="15" opacity=".9"/>' +
        '<path d="M14 50 A36 22 0 0 0 86 50" fill="none" stroke="' + gLip + '" stroke-width="10"/>' +
        '<path d="M18 52 A32 18 0 0 0 82 52" fill="none" stroke="' + hi + '" stroke-width="2" opacity=".8"/>' +
        "</g>" +
        '<circle cx="50" cy="72" r="3.4" fill="' + gGem + '" ' + outline + '/>';
    } else if (slot === "badge") {
      // 纹章：圆盾别在胸前，厚边 + 宝石
      inner = shadow(50, 78, 22, 6) +
        '<circle cx="50" cy="48" r="34" fill="' + gLip + '" ' + outline + '/>' +
        '<circle cx="50" cy="46" r="27" fill="' + gBody + '"/>' +
        '<circle cx="50" cy="46" r="27" fill="none" stroke="' + hi + '" stroke-width="1.4" opacity=".55"/>' +
        '<path d="M50 26 L64 46 L50 66 L36 46 Z" fill="' + gGem + '" ' + outline + '/>' +
        '<circle cx="44" cy="40" r="3" fill="#fff" opacity=".8"/>' +
        '<path d="M24 34 A30 30 0 0 1 44 18" ' + shine + ' stroke-width="1.6"/>';
    } else if (slot === "handheld") {
      // 手持：爪里一颗发光的宝珠
      defs += '<radialGradient id="' + id + 'orb" cx=".36" cy=".3" r=".8">' +
        '<stop offset="0" stop-color="#ffffff"/><stop offset=".28" stop-color="' + hi + '"/>' +
        '<stop offset=".72" stop-color="' + metal + '"/><stop offset="1" stop-color="' + deep + '"/></radialGradient>';
      inner = shadow(50, 80, 20, 6) +
        '<circle cx="50" cy="50" r="34" fill="url(#' + id + 'orb)" ' + outline + '/>' +
        '<ellipse cx="38" cy="34" rx="11" ry="8" fill="#fff" opacity=".5"/>' +
        '<circle cx="50" cy="50" r="34" fill="none" stroke="' + hi + '" stroke-width="1.2" opacity=".45"/>';
    }
    return svgWrap(inner, defs, vb);
  }

  function buildCard(opts) {
    var data = dataOf();
    if (!data) return { fallback: true, hint: "render6: 缺少写实贴图数据（sprite-data-*.js 未加载）" };
    var info = resolveSprite(opts, data);
    if (!info.key || !data.images[info.key]) {
      return { fallback: true, hint: "render6: 缺少写实贴图 key=" + info.key };
    }
    var plan = info.plan, stage = stageOf(opts), enemy = !!opts.enemy;
    var meta = opts.enemy ? (ENEMY_META[opts.enemy] || ENEMY_META.rock) : info.meta;
    var equip = opts.equip || {};
    // 统计装备：数量/最高稀有度/有效条目
    var equipList = [];
    var maxRarity = 0;
    GEAR_SLOTS.forEach(function (slot) {
      var gid = equip[slot];
      if (!gid) return;
      var it = (D.gearById && D.gearById(gid)) || null;
      var rar = it ? (it.tier || 1) : 1;
      if (rar > maxRarity) maxRarity = rar;
      equipList.push({ slot: slot, id: gid, item: it, rarity: rar, name: it ? it.name : "" });
    });
    equipList.sort(function (a, b) { return b.rarity - a.rarity; });
    // 装备足够多 → 换「战甲形态」立绘；Q 版可爱形象保持可爱画风，不切成写实战甲图（装备用身上小件+穿戴栏表现）
    var armorLook = false, armorProxy = false;
    var displayKey = info.key;
    if (!enemy && !(info && info.cute) && stage >= 1 && stage <= 2 && (equipList.length >= 4 || maxRarity >= 4)) {
      if (data.images[plan + "_armored"]) {
        displayKey = plan + "_armored";
        armorLook = true;
      } else if (data.images[plan + "_mecha"]) {
        displayKey = plan + "_mecha";
        armorLook = true;
        armorProxy = true;
      }
    }
    var faceRight = Object.prototype.hasOwnProperty.call(DIR_OVERRIDE, displayKey)
      ? DIR_OVERRIDE[displayKey]
      : (Object.prototype.hasOwnProperty.call(DIR_OVERRIDE, info.key) ? DIR_OVERRIDE[info.key] : meta.faceRight);
    var wantRight = !enemy; // 玩家朝右、敌人朝左
    var needFlip = !!faceRight !== wantRight;

    var wrap = el("div", "rdino rdino-plan-" + plan + " rdino-tier-" + tierOf(opts) + " rdino-stage-" + stage);
    if (data.cropped) wrap.classList.add("is-cropped");
    if (info.fallbackUsed && stage >= 1) wrap.classList.add("rdino-stage-fallback-" + stage);
    if (armorLook) wrap.classList.add("rdino-armored");
    if (armorProxy) wrap.classList.add("rdino-armored-proxy");
    if (enemy) wrap.classList.add("rdino-enemy", meta.cls || "rdino-enemy-rock");
    if (info && info.cute) {
      wrap.classList.add("rdino-cute");
      // 若该阶段没有专属新立绘（回退到 Q 版成年图），用 CSS 做阶段差异；有专属图则直接显示专属图
      var stageSuffix = STAGE_SUFFIX[stage] || "adult";
      var dedicated = stage <= 0 ? "cute_egg" : ("cute_sp_" + opts.spec + "_" + stageSuffix);
      if (stage >= 1 && info.key !== dedicated) wrap.classList.add("rdino-cute-derived-" + stage);
    }
    if (equipList.length) wrap.classList.add("rdino-hasgear");
    if (maxRarity >= 4) wrap.classList.add("rdino-gear-legend");
    if (maxRarity >= 5) wrap.classList.add("rdino-gear-mythic");
    if (maxRarity >= 5) wrap.classList.add("rdino-mythic-gear");
    wrap.setAttribute("data-stage", String(stage));
    wrap.setAttribute("data-sprite", displayKey);

    var card = el("div", "rdino-card");
    var flip = el("div", "rdino-flip" + (needFlip ? " is-flip" : ""));
    var zoom = el("div", "rdino-zoom");
    var img = el("img", "rdino-img");
    img.alt = enemy ? "" : speciesName(opts.spec);
    img.decoding = "async";
    img.draggable = false;
    var f = imgFilter(opts, info);
    if (f) img.style.filter = f;
    img.src = data.images[displayKey];
    zoom.appendChild(img);
    flip.appendChild(zoom);
    flip.appendChild(el("div", "rdino-fog"));

    // 五部位点击热区（仅玩家恐龙 & interactive）
    if (!enemy && opts.interactive !== false) {
      var zones = el("div", "rdino-zones");
      var zmeta = meta.zones || {};
      Object.keys(zmeta).forEach(function (part) {
        var z = zmeta[part];
        var b = el("button", "rdino-zone rdino-zone-" + part);
        b.type = "button";
        b.setAttribute("data-part", part);
        b.style.left = z[0] + "%"; b.style.top = z[1] + "%";
        b.style.width = Math.max(6, z[2] - z[0]) + "%";
        b.style.height = Math.max(6, z[3] - z[1]) + "%";
        zones.appendChild(b);
      });
      zoom.appendChild(zones);
    }

    // 装备「真正穿戴」（v37）：按每张立绘量出来的轮廓挂载，
    // 背饰/尾饰画在恐龙身后（insertBefore(img)），其余画在身前，才有穿戴层次
    if (!enemy && equipList.length) {
      /* 级差：卡面光晕按「这一身最高稀有度」出（以前只有戴了光环才亮，抽不到光环就没有强弱感） */
      if (maxRarity >= 2) wrap.classList.add("rdino-aura", "rdino-aura-" + maxRarity);
      if (equipList.filter(function (g) { return g.slot !== "aura"; }).length >= 5) wrap.classList.add("rdino-geared");
      /* v103：立绘是不透明照片，画在照片后面的件一律看不见（以前背饰/尾饰就是这样「穿了等于没穿」）。
       * 现在全部画在照片前面，用绘制顺序 + 压暗来分前后：尾饰→背饰→纹章→头饰→武器→手持。 */
      var GEAR_ORDER = { tail: 0, back: 1, badge: 2, headwear: 3, weapon: 4, handheld: 5 };
      var wearLayer = el("div", "rdino-gearwear rdino-gearwear-front");
      equipList.slice().sort(function (a, b) {
        return (GEAR_ORDER[a.slot] == null ? 9 : GEAR_ORDER[a.slot]) - (GEAR_ORDER[b.slot] == null ? 9 : GEAR_ORDER[b.slot]);
      }).forEach(function (g) {
        if (g.slot === "aura") return; // 光环走卡面光晕，不重复画
        var a = anchorOf(g.slot, opts.spec, stage, meta);
        var d = el("div", "rdino-gw rdino-gw-" + g.slot + " rarity-" + g.rarity);
        d.style.left = a[0] + "%";
        d.style.top = a[1] + "%";
        d.style.width = (a[2] * ((GEAR_ART[g.slot] || {}).scale || 1)).toFixed(2) + "%";
        if (a[3]) d.style.transform = "translate(-50%,-50%) rotate(" + a[3] + "deg)";
        d.innerHTML = gearSVG(g.slot, g.rarity, g.item && g.item.color);
        wearLayer.appendChild(d);
      });
      if (wearLayer.children.length) zoom.appendChild(wearLayer);
    }
    // 阶段战甲 v103 删除：立绘本身已经有机甲/究极形态，
    // 以前那层半透明发光甲片是凭空调出来的，压在写实立绘上就是「一张贴纸」。
    // 现在的阶段差异交给立绘 + CSS 轻微光晕。

    card.appendChild(flip);
    card.appendChild(el("div", "rdino-vignette"));
    card.appendChild(el("div", "rdino-stagelight"));
    wrap.appendChild(card);
    // 装备穿戴栏：写实装备缩略图（和恐龙原画同为 3D 渲染风格），稀有度越高越炫
    if (!enemy && equipList.length) {
      var loadout = el("div", "rdino-loadout");
      equipList.forEach(function (g) {
        var src = data.images["gear_" + g.slot];
        var rname = (D.RARITIES && D.RARITIES[g.rarity - 1]) ? D.RARITIES[g.rarity - 1].name : "普通";
        var item = el("div", "rdino-loaditem rarity-" + g.rarity + (src ? "" : " is-text"));
        item.title = rname + "·" + (g.name || "装备");
        if (src) {
          var gi = el("img", "rdino-loadimg");
          gi.src = src;
          gi.alt = g.name || "";
          item.appendChild(gi);
        } else {
          item.textContent = String(g.name || "装备").slice(0, 3);
        }
        loadout.appendChild(item);
      });
      if (loadout.children.length) wrap.appendChild(loadout);
    }
    return { wrap: wrap, card: card, img: img, key: displayKey, plan: plan, meta: meta };
  }

  /* ---------- 动画 ---------- */
  function playClass(m, cls, ms) {
    if (!m || !m.wrap) return;
    m.wrap.classList.remove(cls);
    void m.wrap.offsetWidth;
    m.wrap.classList.add(cls);
    if (m.timers) m.timers.push(setTimeout(function () { if (m.wrap) m.wrap.classList.remove(cls); }, ms || 800));
  }
  function jump(m) {
    if (!m || m.dead || !m.__rdino) return { fallback: true };
    playClass(m, "rdino-anim-jump", 470);
    return m;
  }
  function dance(m) {
    if (!m || m.dead || !m.__rdino) return { fallback: true };
    playClass(m, "rdino-anim-dance", 1900);
    if (m.wrap) m.wrap.classList.add("rdino-happy");
    return m;
  }
  function react(m, part) {
    if (!m || m.dead || !m.__rdino) return { fallback: true };
    if (part === "egg") playClass(m, "rdino-anim-wobble", 700);
    else playClass(m, "rdino-react-" + (part || "body"), 430);
    return m;
  }
  function stopAll() {
    mounts.forEach(function (m) {
      m.dead = true;
      if (m.timers) m.timers.forEach(clearTimeout);
    });
    mounts = [];
  }

  /* ---------- 挂载 ---------- */
  function mount(container, opts) {
    opts = opts || {};
    // portrait：身份展示（档案/图鉴/战斗/装扮预览）。
    // v103 起不再把阶段打回成年 —— 孩子挑了哪个形象，就得处处是这个形象；
    // 阶段由调用方用 Store.shownStage(d) 传进来，这里只关掉非主体的降级贴图。
    if (opts.portrait) {
      var p = {};
      for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) p[k] = opts[k];
      p.plain = false;
      opts = p;
    }
    if (!container) return null;
    if (!hasDOM()) return { fallback: true, hint: "render6: 当前环境没有 DOM，无法挂载写实卡面。" };
    var built = buildCard(opts);
    if (built.fallback) return built;
    var m = {
      __rdino: true, opts: opts, key: built.key, plan: built.plan,
      wrap: built.wrap, card: built.card, img: built.img, dead: false, timers: [],
      enemy: !!opts.enemy, stage: stageOf(opts)
    };
    container.innerHTML = "";
    container.appendChild(built.wrap);
    if (opts.animate !== false) {
      built.wrap.classList.add("rdino-alive");
      if (m.stage >= 3 && !m.enemy) built.wrap.classList.add("rdino-mecha-live");
      if (m.stage >= 4 && !m.enemy) built.wrap.classList.add("rdino-ultimate-live");
    }
    if (!opts.enemy && opts.interactive !== false) {
      built.wrap.querySelectorAll(".rdino-zone").forEach(function (b) {
        b.addEventListener("pointerdown", function (ev) {
          if (m.dead || m.enemy) return;
          try { ev.preventDefault(); } catch (e) {}
          var part = b.getAttribute("data-part");
          react(m, part);
          if (window.SFX) {
            var fn = { head: "head", body: "body", tail: "tail", legs: "legs", arms: "arms", egg: "hatch" }[part];
            if (fn && window.SFX[fn]) { try { window.SFX[fn](); } catch (e) {} }
          }
          if (opts.onPart) opts.onPart(part);
        });
      });
      built.card.addEventListener("pointerdown", function (ev) {
        if (m.dead) return;
        if (ev.target && ev.target.classList && ev.target.classList.contains("rdino-zone")) return;
        playClass(m, "rdino-react-body", 380);
      });
    }
    built.img.addEventListener("error", function () {
      m.failed = true;
      built.wrap.classList.add("rdino-imgfail");
    });
    mounts.push(m);
    return m;
  }

  function build(opts) {
    opts = opts || {};
    if (!hasDOM()) return { fallback: true, hint: "render6: 当前环境没有 DOM。" };
    var built = buildCard(opts);
    if (built.fallback) return built;
    return built.wrap;
  }
  function buildEnemy(opts) {
    opts = opts || {};
    return build({ enemy: opts.enemy, pal: opts.pal, mirror: opts.mirror, uidKey: opts.uidKey });
  }

  /* ---------- 纯计算（node 可测） ---------- */
  function _geometry(specId, tier, stage) {
    tier = tier || 1;
    stage = (stage == null) ? 1 : stage;
    var spec = D.SPECIES && D.SPECIES[specId];
    if (!spec) return null;
    var plan = spec.plan || "ther";
    var data = dataOf();
    var images = (data && data.images) || {};
    var want = stage <= 0 ? "egg" : plan + "_" + (STAGE_SUFFIX[stage] || "adult");
    var spKey = "sp_" + specId + "_adult";
    var cuteKey = "cute_sp_" + specId;
    var cuteStageKey = "cute_sp_" + specId + "_" + (STAGE_SUFFIX[stage] || "adult");
    var chain;
    if (stage <= 0) chain = ["cute_egg", "egg"];
    else if (stage === 1) chain = [cuteStageKey, cuteKey, spKey, plan + "_juvenile", plan + "_adult"];
    else if (stage === 2) chain = [cuteKey, spKey, plan + "_adult"];
    else if (stage === 3) chain = [cuteStageKey, cuteKey, plan + "_mecha", spKey, plan + "_adult"];
    else chain = [cuteStageKey, cuteKey, plan + "_ultimate", plan + "_mecha", spKey, plan + "_adult"];
    var resolved = null;
    for (var i = 0; i < chain.length; i++) { if (images[chain[i]]) { resolved = chain[i]; break; } }
    var fallbackUsed = resolved !== want && resolved !== cuteKey && resolved !== cuteStageKey && resolved !== "cute_egg";
    var meta = stage <= 0 ? EGG_META : (PLANS[plan] || PLANS.ther);
    return {
      specId: specId, tier: tier, stage: stage, plan: plan,
      stageName: (D.STAGES && D.STAGES[stage]) ? D.STAGES[stage].name : "",
      stageNeed: (D.STAGES && D.STAGES[stage]) ? D.STAGES[stage].need : null,
      spriteKey: want, resolvedKey: resolved, fallbackUsed: fallbackUsed,
      hasSprite: !!resolved,
      faceRight: meta.faceRight, zones: meta.zones, anchors: meta.anchors,
      bbox: { w: (data && data.meta && data.meta.targetWidth) || 448, h: 336 }
    };
  }

  function preloadAll() {
    if (!hasDOM()) return;
    var data = dataOf();
    if (!data || !data.images) return;
    Object.keys(data.images).forEach(function (k) {
      var im = new Image();
      im.src = data.images[k];
    });
  }

  var API = {
    build: build, buildEnemy: buildEnemy, mount: mount, react: react,
    jump: jump, dance: dance, stopAll: stopAll, preloadAll: preloadAll,
    _geometry: _geometry,
    _plans: PLANS, _enemyMeta: ENEMY_META,
    _spriteKey: function (opts) { return resolveSprite(opts || {}, dataOf() || { images: {} }).key; }
  };
  if (typeof window !== "undefined") { window.Dino6 = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
