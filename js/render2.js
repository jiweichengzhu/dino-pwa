/* ===== 恐龙拼音大冒险 · Canvas 位图渲染管线 render2（v1） =====
 * 从 SVG 矢量（js/dino.js）升级为 Canvas 2D 位图渲染，红线不变：纯静态零构建 PWA、
 * classic scripts（禁 ES module）、零第三方依赖、零外部资源。几何完全复用 js/dino.js 的
 * PLANS 8 骨架坐标与变换数学（头绕颈关节 A 缩放、尾绕尾根、腿绕髋、臂绕肩、整体缩放 s、
 * 蜥脚类 neckLen、特征 flags、花纹 pattern、装备锚点）。输出从 <polygon> 改为 Canvas 平滑
 * 闭合曲线：相邻边中点二次贝塞尔（quadraticCurveTo），尖角（角/棘/帆尖/尾尖）自动保留。
 * 位图质感：部位三段线性渐变（顶光→主色→暗部）/ 背光侧轮廓光 / 径向渐变地面软阴影 /
 * 按物种 id hash 为 seed 的程序化鳞片纹理 / 稀有度发光（传说外圈光环、史诗金边）。
 * API 与 window.Dino 一致：build/buildEnemy/mount/jump/dance/stopAll/react；另导出
 * window.Dino2._geometry 与 module.exports（node 可测，纯计算，不依赖 canvas/document）。
 * 若 window.ArtConfig 存在则浅合并（specs[物种id] 覆盖 proportions/palette/pattern/texture）。
 * 分层：几何层 → 样式层 → 绘制层 → 动画层 → 导出。
 */
(function (root) {
  "use strict";

  /* ---------- 依赖获取（浏览器 / Node 双环境守卫） ---------- */
  var D = (typeof window !== "undefined" && window.DATA)
    ? window.DATA
    : (typeof require !== "undefined" ? require("./data.js") : {});
  var SFX = (typeof window !== "undefined") ? window.SFX : null;
  function now() { return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now(); }
  function dprOf() { // devicePixelRatio 自适应（上限 2.5 控制重绘像素量）
    if (typeof window !== "undefined" && window.devicePixelRatio) return Math.min(2.5, window.devicePixelRatio || 1);
    return 1;
  }

  /* ---------- 颜色工具：hsl / 解析与混合 / 发光色带透明度 ---------- */
  function hsl(h, s, l) { return "hsl(" + Math.round(h) + "," + Math.round(s) + "%," + Math.round(l) + "%)"; }
  function parseCol(c) { // 支持 #rgb/#rrggbb/hsl(h,s%,l%)，返回 [r,g,b]；失败返回 null
    if (typeof c !== "string") return null;
    c = c.trim();
    if (c.charAt(0) === "#") {
      var hx = c.slice(1);
      if (hx.length === 3) hx = hx[0] + hx[0] + hx[1] + hx[1] + hx[2] + hx[2];
      if (hx.length !== 6) return null;
      return [parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16)];
    }
    var m = /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(c);
    if (!m) return null;
    var h2 = parseFloat(m[1]), s2 = parseFloat(m[2]) / 100, l2 = parseFloat(m[3]) / 100;
    var cc = (1 - Math.abs(2 * l2 - 1)) * s2, x2 = cc * (1 - Math.abs(((h2 / 60) % 2) - 1));
    var mm = l2 - cc / 2, r2 = 0, g2 = 0, b2 = 0;
    if (h2 < 60) { r2 = cc; g2 = x2; } else if (h2 < 120) { r2 = x2; g2 = cc; }
    else if (h2 < 180) { g2 = cc; b2 = x2; } else if (h2 < 240) { g2 = x2; b2 = cc; }
    else if (h2 < 300) { r2 = x2; b2 = cc; } else { r2 = cc; b2 = x2; }
    return [Math.round((r2 + mm) * 255), Math.round((g2 + mm) * 255), Math.round((b2 + mm) * 255)];
  }
  function mixColor(a, b, t) { // 线性混合（渐变中间色/暗部推导），失败兜底
    var ca = parseCol(a), cb = parseCol(b);
    if (!ca && !cb) return "#7a8a72";
    if (!ca) return b;
    if (!cb) return a;
    return "rgb(" + Math.round(ca[0] + (cb[0] - ca[0]) * t) + "," + Math.round(ca[1] + (cb[1] - ca[1]) * t) + "," + Math.round(ca[2] + (cb[2] - ca[2]) * t) + ")";
  }
  function glowA(color, a) { // 任意颜色 → rgba（发光描边/光环用）
    var c = parseCol(color);
    if (!c) return "rgba(255,216,106," + a + ")";
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  }

  /* ---------- 几何工具（与 dino.js 一致 + Canvas 路径辅助） ---------- */
  function sca(pts, cx, cy, sx, sy) {
    return pts.map(function (p) { return [cx + (p[0] - cx) * (sx == null ? 1 : sx), cy + (p[1] - cy) * (sy == null ? 1 : sy)]; });
  }
  function sh(pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  function xfRot(pts, cx, cy, a) { // 绕 (cx,cy) 旋转 a 度（部位动画核心变换）
    if (!a) return pts;
    var rad = a * Math.PI / 180, co = Math.cos(rad), si = Math.sin(rad);
    return pts.map(function (p) {
      var dx = p[0] - cx, dy = p[1] - cy;
      return [cx + dx * co - dy * si, cy + dx * si + dy * co];
    });
  }
  function xfMov(pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  function xfSca(pts, cx, cy, sx, sy) { return pts.map(function (p) { return [cx + (p[0] - cx) * sx, cy + (p[1] - cy) * sy]; }); }
  function bboxPts(pts) {
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    pts.forEach(function (p) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    });
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  function bboxOf(parts, grp) {
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, any = false;
    parts.forEach(function (x) {
      if (x.grp !== grp) return;
      x.pts.forEach(function (p) {
        any = true;
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      });
    });
    if (!any) return { minX: 0, minY: 0, maxX: 0, maxY: 0, cx: 100, cy: 80, w: 1, h: 1 };
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
  }
  function hashStr(s) { // FNV-1a：物种 id → 确定性 seed（鳞片纹理随机源）
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { // mulberry32：同 seed 同布局（确定性）
    var s = seed || 1;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pointInPoly(x, y, pts) { // 射线法：鳞点裁剪与点击命中
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function sharpFlags(pts) { // 尖角判定：内角 < ~74° 或顶端明显凸起（帆/翼尖/嵴）保留直边，其余圆滑
    var n = pts.length, out = [], i, j, k, ax, ay, bx, by, la, lb, dot;
    if (n === 3) return [true, true, true];
    for (i = 0; i < n; i++) {
      j = pts[(i - 1 + n) % n]; k = pts[(i + 1) % n];
      ax = pts[i][0] - j[0]; ay = pts[i][1] - j[1];
      bx = k[0] - pts[i][0]; by = k[1] - pts[i][1];
      la = Math.sqrt(ax * ax + ay * ay) || 1; lb = Math.sqrt(bx * bx + by * by) || 1;
      dot = (ax * bx + ay * by) / (la * lb);
      out.push(dot < -0.28);
    }
    for (i = 0; i < n; i++) {
      j = pts[(i - 1 + n) % n]; k = pts[(i + 1) % n];
      if (pts[i][1] < j[1] - 12 && pts[i][1] < k[1] - 12) out[i] = true;
    }
    return out;
  }
  function smoothPath(ctx, pts, sharp) { // 多边形 → 平滑闭合曲线（中点二次贝塞尔，保留尖角）
    var n = pts.length, i, a, b, mids = [];
    if (n < 3) { ctx.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); return; }
    for (i = 0; i < n; i++) { a = pts[i]; b = pts[(i + 1) % n]; mids.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
    ctx.moveTo(mids[n - 1][0], mids[n - 1][1]);
    for (i = 0; i < n; i++) {
      if (sharp && sharp[i]) { ctx.lineTo(pts[i][0], pts[i][1]); ctx.lineTo(mids[i][0], mids[i][1]); }
      else ctx.quadraticCurveTo(pts[i][0], pts[i][1], mids[i][0], mids[i][1]);
    }
    ctx.closePath();
  }
  function fs(ctx, fill, stroke, w) { // 填充+描边快捷（装备/蛋壳等小图形）
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || 2; ctx.stroke(); }
  }
  function circle(ctx, cx, cy, r, fill, stroke, w) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    fs(ctx, fill, stroke, w || 1.4);
  }
  function line(ctx, pts, color, w, alpha) { // 折线描边（能量线/尾环缝线）
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  }
  function rrect(ctx, x, y, w, h, r) { // 圆角矩形路径（兼容旧浏览器，不依赖 roundRect）
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function equipItem(slotId, gearId) {
    var list = D.GEAR_ITEMS && D.GEAR_ITEMS[slotId];
    if (!list) return null;
    for (var i = 0; i < list.length; i++) if (list[i].id === gearId) return list[i];
    return null;
  }
  function P1(pts, s, o) { // 骨架条目简写：{pts,s} + 可选 when/grp/wing/sail/frill
    var x = { pts: pts, s: s };
    if (o) {
      if (typeof o === "string") o = { when: o };
      for (var k in o) x[k] = o[k];
    }
    return x;
  }

  /* ---------- 几何层（一）：部位级变换 tr() —— 与 dino.js 完全一致 ---------- */
  function tr(spec, pts, opts, withWhole) {
    var p = spec.p || {};
    var out = pts.map(function (q) { return [q[0], q[1]]; });
    if (opts.tail && p.tail && p.tail !== 1) out = sca(out, opts.tail[0], opts.tail[1], p.tail, 1);
    if (opts.leg && p.leg && p.leg !== 1) out = sca(out, opts.leg[0], opts.leg[1], 1, p.leg);
    if (opts.arm && p.arm && p.arm !== 1) out = sca(out, opts.arm[0], opts.arm[1], p.arm, p.arm);
    if (opts.head && p.head && p.head !== 1) out = sca(out, opts.head[0], opts.head[1], p.head, p.head);
    if (withWhole !== false && p.s && p.s !== 1) out = sca(out, 110, 150, p.s, p.s);
    return out;
  }

  /* ---------- 几何层（二）：8 骨架坐标 —— 逐点复用 js/dino.js PLANS ----------
   * 220×160 画布、地面 y=152、面朝右；A=颈关节、tailRoot=尾根、hip=髋、shoulder=肩、
   * Bidx=头底边索引、J/J2=颈两侧、topY=背线、thigh=大腿甲 */
  var PLANS = {};

  PLANS.ther = function () {
    return {
      A: [150, 58], Bidx: 5, J: [140, 68], J2: [146, 86],
      tailRoot: [56, 78], hip: [95, 112], shoulder: [130, 90],
      topY: 62, thigh: [84, 102, 109, 132], back: [],
      farlegs: [P1([[74, 100], [92, 100], [97, 126], [79, 128]], 1)],
      tail: [P1([[58, 78], [30, 70], [6, 62], [20, 90], [50, 92]], 0)],
      legs: [P1([[84, 102], [103, 102], [108, 130], [89, 132]], 0), P1([[86, 130], [109, 130], [114, 150], [81, 150]], 1)],
      body: [P1([[60, 74], [96, 62], [132, 68], [146, 88], [118, 110], [70, 110], [52, 94]], 0)],
      belly: [P1([[70, 92], [118, 92], [112, 106], [78, 106]], 4)],
      armfar: [P1([[118, 86], [126, 92], [123, 102], [114, 98]], 1)],
      arms: [P1([[124, 84], [136, 88], [140, 102], [128, 100]], 2)],
      head: [[152, 40], [196, 44], [207, 62], [194, 76], [162, 76], [150, 58]],
      jaw: [P1([[162, 76], [194, 76], [189, 92], [158, 88]], 1)],
      headExtra: [
        P1([[170, 76], [174, 83], [171, 77]], 2), P1([[180, 76], [184, 83], [181, 77]], 2),
        P1([[190, 76], [194, 82], [191, 77]], 2), P1([[152, 42], [160, 34], [168, 40]], 3, "brow"),
        P1([[160, 40], [164, 28], [172, 38]], 2, "crest"), P1([[172, 40], [178, 30], [182, 42]], 2, "crest"),
        P1([[196, 44], [210, 32], [202, 50]], 2, "horn")
      ],
      extra: [P1([[66, 72], [72, 58], [80, 70]], 3, "spikes"), P1([[94, 62], [100, 50], [108, 62]], 3, "spikes")],
      eye: [186, 52], mouth: [176, 78], core: [98, 86],
      anchors: { headwear: [176, 34], back: [92, 56], tailtip: [14, 66], weapon: [136, 96], badge: [100, 88], handheld: [150, 100], aura: [105, 90] }
    };
  };
  PLANS.rapt = function () {
    return {
      A: [146, 56], Bidx: 5, J: [126, 64], J2: [140, 82],
      tailRoot: [54, 76], hip: [95, 112], shoulder: [126, 84],
      topY: 60, thigh: [80, 100, 108, 128], back: [],
      farlegs: [P1([[70, 96], [86, 96], [90, 120], [74, 122]], 1)],
      tail: [P1([[54, 76], [28, 70], [8, 62], [20, 88], [44, 90]], 0)],
      legs: [P1([[80, 100], [97, 100], [102, 126], [86, 128]], 0), P1([[84, 124], [104, 124], [108, 146], [82, 146]], 1)],
      body: [P1([[56, 72], [92, 60], [126, 64], [140, 84], [112, 106], [66, 106], [48, 90]], 0)],
      belly: [P1([[64, 88], [110, 88], [104, 102], [70, 102]], 4)],
      armfar: [P1([[112, 80], [122, 84], [120, 96], [110, 94]], 1)],
      arms: [P1([[118, 78], [130, 80], [134, 92], [122, 92]], 2)],
      head: [[146, 40], [188, 44], [198, 60], [186, 72], [158, 72], [146, 56]],
      jaw: [P1([[158, 72], [186, 72], [181, 86], [154, 84]], 1)],
      headExtra: [
        P1([[164, 72], [168, 79], [165, 73]], 2), P1([[174, 72], [178, 79], [175, 73]], 2),
        P1([[150, 40], [142, 28], [154, 34]], 2, "feather"), P1([[162, 42], [170, 30], [174, 42]], 3, "crest")
      ],
      extra: [P1([[102, 146], [114, 152], [108, 154]], 3, { when: "sickle", grp: "legs" }), P1([[132, 92], [148, 96], [140, 104]], 3, { when: "claw", grp: "arms" })],
      eye: [180, 50], mouth: [170, 74], core: [94, 84],
      anchors: { headwear: [168, 32], back: [88, 54], tailtip: [12, 64], weapon: [130, 90], badge: [96, 86], handheld: [146, 94], aura: [100, 88] }
    };
  };
  PLANS.cera = function () {
    return {
      A: [140, 58], Bidx: 6, J: [124, 66], J2: [138, 84],
      tailRoot: [54, 78], hip: [93, 112], shoulder: [120, 88],
      topY: 64, thigh: [80, 100, 104, 128], back: [],
      farlegs: [P1([[72, 96], [88, 96], [92, 120], [76, 122]], 1)],
      tail: [P1([[54, 78], [30, 74], [10, 68], [24, 90], [46, 92]], 0)],
      legs: [P1([[80, 100], [97, 100], [102, 126], [86, 128]], 0), P1([[84, 124], [104, 124], [108, 146], [82, 146]], 1)],
      body: [P1([[56, 74], [92, 64], [124, 66], [138, 86], [112, 108], [66, 108], [48, 92]], 0)],
      belly: [P1([[66, 90], [110, 90], [104, 104], [72, 104]], 4)],
      armfar: [P1([[110, 82], [118, 86], [116, 96], [108, 94]], 1)],
      arms: [P1([[116, 80], [126, 84], [124, 94], [114, 92]], 2)],
      head: [[140, 46], [160, 38], [196, 46], [202, 64], [188, 76], [154, 74], [140, 58]],
      jaw: [P1([[154, 74], [188, 74], [183, 88], [150, 86]], 1)],
      headExtra: [
        P1([[150, 40], [158, 30], [168, 26], [176, 32], [166, 46]], 2, { frill: true }),
        P1([[196, 42], [208, 30], [200, 48]], 2, "h2"), P1([[192, 48], [204, 56], [188, 54]], 2, "h2"),
        P1([[186, 46], [192, 38], [190, 50]], 2, "h3"), P1([[190, 40], [206, 24], [198, 52]], 2, "h1")
      ],
      extra: [],
      eye: [180, 54], mouth: [172, 78], core: [94, 86],
      anchors: { headwear: [166, 28], back: [86, 56], tailtip: [14, 70], weapon: [128, 90], badge: [94, 88], handheld: [144, 94], aura: [98, 90] }
    };
  };
  PLANS.steg = function () {
    return {
      A: [138, 66], Bidx: 5, J: [122, 70], J2: [136, 86],
      tailRoot: [50, 80], hip: [92, 112], shoulder: [116, 88],
      topY: 68, thigh: [80, 102, 106, 130], back: [],
      farlegs: [P1([[70, 98], [88, 98], [92, 122], [74, 124]], 1)],
      tail: [P1([[50, 80], [28, 76], [10, 72], [24, 90], [44, 92]], 0)],
      legs: [P1([[80, 102], [96, 102], [101, 128], [85, 130]], 0), P1([[83, 126], [102, 126], [106, 148], [81, 148]], 1)],
      body: [P1([[52, 78], [90, 68], [122, 70], [134, 88], [108, 110], [62, 110], [46, 92]], 0)],
      belly: [P1([[60, 90], [106, 90], [100, 104], [66, 104]], 4)],
      armfar: [P1([[106, 82], [114, 86], [112, 96], [104, 94]], 1)],
      arms: [P1([[112, 80], [120, 84], [118, 94], [110, 92]], 2)],
      head: [[138, 56], [176, 58], [188, 72], [178, 82], [152, 80], [138, 66]],
      jaw: [P1([[152, 80], [178, 80], [174, 90], [149, 88]], 1)],
      headExtra: [],
      extra: [],
      eye: [170, 62], mouth: [162, 82], core: [90, 88],
      anchors: { headwear: [154, 48], back: [84, 58], tailtip: [12, 74], weapon: [124, 90], badge: [92, 90], handheld: [140, 96], aura: [94, 92] }
    };
  };
  PLANS.anky = function () {
    return {
      A: [136, 66], Bidx: 5, J: [120, 72], J2: [134, 86],
      tailRoot: [46, 82], hip: [88, 112], shoulder: [112, 88],
      topY: 70, thigh: [74, 104, 102, 132], back: [],
      farlegs: [P1([[66, 100], [84, 100], [88, 124], [70, 126]], 1)],
      tail: [P1([[46, 82], [26, 78], [4, 74], [18, 90], [40, 92]], 0)],
      legs: [P1([[74, 104], [92, 104], [97, 130], [80, 132]], 0), P1([[78, 128], [98, 128], [102, 150], [76, 150]], 1)],
      body: [P1([[46, 80], [86, 70], [120, 72], [134, 90], [108, 110], [58, 110], [40, 94]], 0)],
      belly: [P1([[56, 92], [104, 92], [98, 106], [62, 106]], 4)],
      armfar: [P1([[106, 84], [114, 88], [112, 98], [104, 96]], 1)],
      arms: [P1([[108, 82], [116, 86], [114, 96], [106, 94]], 2)],
      head: [[136, 58], [170, 60], [182, 72], [172, 82], [150, 80], [136, 66]],
      jaw: [P1([[150, 80], [172, 80], [168, 90], [147, 88]], 1)],
      headExtra: [],
      extra: [
        P1([[8, 74], [0, 64], [4, 58], [18, 66], [16, 82]], 3, { when: "club", grp: "tail" }),
        P1([[56, 76], [66, 70], [72, 76]], 3), P1([[74, 74], [84, 68], [90, 74]], 3),
        P1([[90, 72], [100, 66], [106, 72]], 3), P1([[60, 96], [64, 88], [70, 94]], 3, "sp2"),
        P1([[76, 98], [80, 90], [86, 96]], 3, "sp2"), P1([[92, 98], [96, 90], [102, 96]], 3, "sp4"),
        P1([[104, 94], [108, 86], [114, 92]], 3, "sp4")
      ],
      eye: [162, 66], mouth: [154, 82], core: [88, 90],
      anchors: { headwear: [150, 52], back: [80, 60], tailtip: [10, 68], weapon: [120, 94], badge: [88, 92], handheld: [136, 98], aura: [90, 94] }
    };
  };
  PLANS.saur = function () {
    return {
      A: [150, 28], Bidx: 5, J: [126, 70], J2: [140, 84],
      tailRoot: [44, 80], hip: [82, 112], shoulder: [114, 88],
      topY: 68, thigh: [68, 104, 96, 132], back: [],
      farlegs: [P1([[60, 100], [76, 100], [80, 124], [64, 126]], 1)],
      tail: [P1([[44, 80], [24, 74], [8, 70], [20, 88], [38, 90]], 0)],
      legs: [P1([[68, 104], [86, 104], [91, 130], [74, 132]], 0), P1([[72, 128], [92, 128], [96, 150], [70, 150]], 1)],
      body: [P1([[44, 78], [84, 68], [126, 70], [138, 88], [112, 110], [58, 110], [40, 92]], 0)],
      belly: [P1([[56, 90], [108, 90], [102, 106], [62, 106]], 4)],
      armfar: [P1([[112, 86], [120, 90], [118, 100], [110, 98]], 1)],
      arms: [P1([[110, 80], [118, 84], [116, 94], [108, 92]], 2)],
      head: [[146, 24], [156, 12], [186, 16], [192, 30], [178, 36], [158, 34], [150, 28]],
      jaw: [P1([[158, 34], [178, 34], [174, 44], [155, 42]], 1)],
      headExtra: [P1([[162, 12], [168, 4], [174, 14]], 3, "crest")],
      extra: [],
      eye: [176, 20], mouth: [166, 36], core: [90, 90],
      anchors: { headwear: [166, 8], back: [80, 60], tailtip: [12, 72], weapon: [120, 94], badge: [88, 92], handheld: [134, 98], aura: [90, 94] }
    };
  };
  PLANS.pter = function () {
    return {
      A: [136, 64], Bidx: 5, J: [120, 68], J2: [132, 86],
      tailRoot: [56, 78], hip: [92, 112], shoulder: [124, 84],
      topY: 66, thigh: [80, 100, 106, 130],
      back: [
        P1([[92, 66], [80, 30], [66, 14], [52, 20], [62, 40], [84, 62]], 2, { wing: true }),
        P1([[66, 14], [52, 20], [46, 44], [60, 66]], 1, { wing: true })
      ],
      farlegs: [P1([[76, 96], [92, 96], [96, 122], [80, 124]], 1)],
      tail: [P1([[56, 78], [32, 74], [14, 70], [26, 88], [46, 90]], 0)],
      legs: [P1([[80, 100], [97, 100], [102, 128], [85, 130]], 0), P1([[83, 126], [102, 126], [106, 150], [81, 150]], 1)],
      body: [P1([[56, 74], [90, 66], [120, 68], [132, 86], [108, 108], [64, 108], [48, 90]], 0)],
      belly: [P1([[64, 88], [108, 88], [102, 102], [70, 102]], 4)],
      armfar: [],
      arms: [P1([[118, 78], [130, 80], [134, 92], [122, 92]], 2)],
      head: [[136, 54], [186, 56], [200, 70], [188, 82], [160, 80], [136, 64]],
      jaw: [P1([[160, 80], [188, 80], [184, 90], [157, 88]], 1)],
      headExtra: [
        P1([[200, 70], [210, 64], [204, 74]], 3),
        P1([[192, 52], [202, 44], [198, 58]], 3, "cr1"), P1([[194, 50], [212, 34], [206, 58]], 3, "cr2")
      ],
      extra: [],
      eye: [178, 60], mouth: [170, 82], core: [90, 88],
      anchors: { headwear: [164, 46], back: [86, 58], tailtip: [16, 72], weapon: [122, 92], badge: [92, 90], handheld: [138, 96], aura: [94, 92] }
    };
  };
  PLANS.spin = function () {
    return {
      A: [150, 58], Bidx: 5, J: [140, 68], J2: [146, 86],
      tailRoot: [58, 78], hip: [95, 112], shoulder: [130, 90],
      topY: 62, thigh: [84, 102, 109, 132], back: [],
      farlegs: [P1([[74, 100], [92, 100], [97, 126], [79, 128]], 1)],
      tail: [P1([[58, 78], [32, 72], [8, 66], [22, 88], [48, 90]], 0)],
      legs: [P1([[84, 102], [103, 102], [108, 130], [89, 132]], 0), P1([[86, 130], [109, 130], [114, 150], [81, 150]], 1)],
      body: [P1([[60, 74], [96, 62], [132, 68], [146, 88], [118, 110], [70, 110], [52, 94]], 0)],
      belly: [P1([[70, 92], [118, 92], [112, 106], [78, 106]], 4)],
      armfar: [P1([[118, 86], [126, 92], [123, 102], [114, 98]], 1)],
      arms: [P1([[124, 84], [136, 88], [140, 102], [128, 100]], 2)],
      head: [[152, 42], [192, 44], [210, 58], [200, 72], [166, 74], [150, 58]],
      jaw: [P1([[166, 74], [200, 72], [194, 86], [162, 84]], 1)],
      headExtra: [P1([[178, 74], [182, 81], [179, 75]], 2), P1([[188, 74], [192, 80], [189, 75]], 2)],
      extra: [P1([[64, 72], [72, 36], [92, 28], [112, 36], [120, 72]], 3, { sail: true })],
      eye: [188, 52], mouth: [180, 76], core: [98, 86],
      anchors: { headwear: [180, 34], back: [92, 58], tailtip: [14, 68], weapon: [136, 96], badge: [100, 88], handheld: [150, 100], aura: [105, 90] }
    };
  };

  /* ---------- 特征 flags / 参数处理（与 dino.js applyFlags 一致） ---------- */
  function applyFlags(spec, B) {
    var f = spec.flags || {};
    var p = spec.p || {};
    (B.headExtra || []).forEach(function (x) { if (x.when) x.active = !!f[x.when]; });
    (B.extra || []).forEach(function (x) { if (x.when) x.active = !!f[x.when]; });
    if (spec.plan === "cera") {
      (B.headExtra || []).forEach(function (x) {
        if (x.when === "h2") x.active = (f.horns === 2 || f.horns === 3);
        if (x.when === "h3") x.active = (f.horns === 3);
        if (x.when === "h1") x.active = (f.horns === 1);
        if (x.frill) x.frillScale = p.frill || 1;
      });
    }
    if (spec.plan === "steg") {
      var count = f.plates || 5;
      var style = f.plateStyle || 0;
      var idxs = count <= 4 ? [0, 1, 3, 4] : (count === 5 ? [0, 1, 2, 3, 4] : [5, 0, 1, 2, 3, 4]);
      var plateDefs = [
        P1([[56, 76], [62, 56], [70, 74]], 2), P1([[72, 70], [80, 50], [86, 70]], 2),
        P1([[88, 68], [96, 46], [100, 68]], 2), P1([[102, 68], [110, 50], [114, 68]], 2),
        P1([[118, 68], [126, 54], [126, 70]], 2), P1([[50, 78], [56, 60], [64, 76]], 2)
      ];
      if (style === 1) {
        plateDefs = [
          P1([[56, 76], [58, 62], [66, 60], [70, 74]], 2), P1([[72, 70], [75, 56], [82, 54], [86, 70]], 2),
          P1([[88, 68], [91, 52], [98, 50], [100, 68]], 2), P1([[102, 68], [106, 54], [112, 52], [114, 68]], 2),
          P1([[118, 68], [121, 58], [126, 57], [126, 70]], 2), P1([[50, 78], [53, 64], [61, 62], [64, 76]], 2)
        ];
      }
      if (style === 2) plateDefs[0] = P1([[54, 78], [46, 50], [72, 68]], 3);
      B.extra = idxs.map(function (i) { return plateDefs[i]; });
      B.extra.push({ pts: [[18, 76], [4, 66], [14, 84]], s: 2, grp: "tail" });
    }
    if (spec.plan === "anky") {
      (B.extra || []).forEach(function (x) {
        if (x.when === "club") x.active = !!f.club;
        if (x.when === "sp2") x.active = f.spikes >= 2;
        if (x.when === "sp4") x.active = f.spikes >= 4;
      });
    }
    if (spec.plan === "pter") {
      (B.headExtra || []).forEach(function (x) {
        if (x.when === "cr1") x.active = (f.crest === 1);
        if (x.when === "cr2") x.active = (f.crest === 2);
      });
      (B.back || []).forEach(function (x) { if (x.wing) x.wingScale = p.wing || 1; });
    }
    if (spec.plan === "spin") {
      (B.extra || []).forEach(function (x) { if (x.sail) x.sailScale = p.sail || 1; });
    }
    return B;
  }

  /* ---------- 花纹（与 dino.js patternShapes 一致） ---------- */
  function patternShapes(spec, B) {
    var style = spec.pattern || 0;
    var top = B.topY || 62;
    var out = [];
    if (style === 1) {
      for (var i = 0; i < 4; i++) {
        var x0 = 58 + i * 21;
        out.push({ pts: [[x0, top + 4], [x0 + 7, top - 2], [x0 + 11, 104], [x0 + 4, 110]] });
      }
    } else if (style === 2) {
      [[80, 80, 4.5], [102, 86, 5], [118, 78, 4], [90, 98, 3.5], [70, 96, 3.5]].forEach(function (c) {
        var pts = [];
        for (var a = 0; a < 6; a++) {
          var ang = Math.PI / 3 * a;
          pts.push([c[0] + Math.cos(ang) * c[2], c[1] + Math.sin(ang) * c[2] * 0.9]);
        }
        out.push({ pts: pts });
      });
    } else if (style === 3) {
      [[80, 82, 5], [102, 88, 6], [120, 80, 5], [92, 100, 4]].forEach(function (c) {
        out.push({ pts: [[c[0], c[1] - c[2]], [c[0] + c[2], c[1]], [c[0], c[1] + c[2]], [c[0] - c[2], c[1]]] });
      });
    }
    return out;
  }

  /* ---------- 几何层（三）：组装模型 —— 与 dino.js buildModel 一致 ---------- */
  function buildModel(spec) {
    var B = applyFlags(spec, PLANS[spec.plan]());
    var p = spec.p || {};
    var parts = [], extras = [];
    var dy = 0;
    if (spec.plan === "saur") {
      var len = p.neckLen || 1;
      dy = (B.A[1] - B.J[1]) * (len - 1);
    }
    var Ash = dy ? [B.A[0], B.A[1] + dy] : B.A;
    function push(list, grp, pts, s) { list.push({ grp: grp, pts: pts, s: s }); }
    function tpH(pts, scaleAt) {
      var q = pts;
      if (scaleAt) q = sca(q, scaleAt[0], scaleAt[1], scaleAt[2] || 1, scaleAt[3] || 1);
      if (dy) q = sh(q, 0, dy);
      return tr(spec, q, { head: Ash });
    }
    (B.farlegs || []).forEach(function (x) { push(parts, "farlegs", tr(spec, x.pts, {}), x.s); });
    (B.back || []).forEach(function (x) {
      var pts = x.pts;
      if (x.wingScale) pts = sca(pts, 80, 50, x.wingScale, x.wingScale);
      push(parts, "back", tr(spec, pts, {}), x.s);
    });
    (B.tail || []).forEach(function (x) { push(parts, "tail", tr(spec, x.pts, { tail: B.tailRoot }), x.s); });
    (B.legs || []).forEach(function (x) { push(parts, "legs", tr(spec, x.pts, { leg: B.hip }), x.s); });
    (B.body || []).forEach(function (x) { push(parts, "body", tr(spec, x.pts, {}), x.s); });
    (B.belly || []).forEach(function (x) { push(parts, "body", tr(spec, x.pts, {}), x.s); });
    (B.armfar || []).forEach(function (x) { push(parts, "back", tr(spec, x.pts, {}), x.s); });
    (B.arms || []).forEach(function (x) { push(parts, "arms", tr(spec, x.pts, { arm: B.shoulder }), x.s); });
    var headLocal = tpH(B.head, null);
    var headLocalNoWhole = tr(spec, dy ? sh(B.head, 0, dy) : B.head, { head: Ash }, false);
    var BpLocal = headLocalNoWhole[B.Bidx != null ? B.Bidx : B.head.length - 1];
    var neckLocal = [[B.J[0], B.J[1]], [Ash[0], Ash[1]], BpLocal, [B.J2[0], B.J2[1]]];
    push(parts, "neck", tr(spec, neckLocal, {}), 2);
    push(parts, "head", headLocal, 0);
    (B.jaw || []).forEach(function (x) { push(parts, "jaw", tpH(x.pts, null), x.s); });
    (B.headExtra || []).forEach(function (x) {
      if (x.active === false) return;
      var scaleAt = null;
      if (x.frill) scaleAt = [162, 40, x.frillScale || 1, x.frillScale || 1];
      push(extras, "head", tpH(x.pts, scaleAt), x.s);
    });
    (B.extra || []).forEach(function (x) {
      if (x.active === false) return;
      var pts = x.pts;
      if (x.sail) pts = sca(pts, 92, 60, x.sailScale || 1, x.sailScale || 1);
      push(extras, x.grp || "body", tr(spec, pts, x.tail ? { tail: B.tailRoot } : {}), x.s);
    });
    patternShapes(spec, B).forEach(function (x) { extras.push({ grp: "body", pts: tr(spec, x.pts, {}), s: 5 }); });
    var eye = tpH([B.eye], null)[0];
    var mouth = tpH([B.mouth], null)[0];
    var core = tr(spec, [B.core], {})[0];
    var headTop = tpH([B.head[0]], null)[0];
    // 包围盒（装备锚点与装饰由几何推导）
    var bbox = {
      body: bboxOf(parts, "body"), head: bboxOf(parts, "head"), tail: bboxOf(parts, "tail"),
      arms: bboxOf(parts, "arms"), legs: bboxOf(parts, "legs"), neck: bboxOf(parts, "neck")
    };
    var anchors = {
      headwear: [bbox.head.cx, bbox.head.minY - 3],
      back: [bbox.body.minX + bbox.body.w * 0.30, bbox.body.minY + 4],
      tailtip: [bbox.tail.minX + bbox.tail.w * 0.34, bbox.tail.cy],
      weapon: [bbox.arms.maxX - 3, bbox.arms.maxY - 2],
      badge: [bbox.body.cx + bbox.body.w * 0.16, bbox.body.cy + 2],
      handheld: [bbox.arms.maxX + 2, bbox.arms.maxY + 3],
      aura: [bbox.body.cx, bbox.body.cy]
    };
    return { parts: parts, extras: extras, eye: eye, mouth: mouth, core: core, anchors: anchors,
             bbox: bbox, topY: B.topY, thigh: B.thigh, tailRoot: B.tailRoot, headTop: headTop,
             A: Ash, Bp: BpLocal, AFinal: tr(spec, [Ash], {})[0], BpFinal: tr(spec, [BpLocal], {})[0] };
  }

  /* ---------- 进化装甲外板（与 dino.js armorShapes 一致） ---------- */
  function armorShapes(spec, model, stage) {
    var out = [];
    var top = model.topY || 62;
    var th = model.thigh || [84, 102, 109, 132];
    var ht = model.headTop || [152, 40];
    var plates = [
      { pts: [[62, top], [70, top - 14], [78, top - 2]], kind: "spine" },
      { pts: [[84, top - 2], [92, top - 18], [100, top - 4]], kind: "spine" },
      { pts: [[104, top - 4], [112, top - 18], [120, top - 6]], kind: "spine" },
      { pts: [[124, top - 4], [130, top - 14], [134, top - 2]], kind: "spine" }
    ];
    if (stage >= 2) out.push(plates[1], plates[2]);
    if (stage >= 3) {
      out.push(plates[0], plates[3]);
      out.push({ pts: [[th[0] + 2, th[1] + 2], [th[2] - 1, th[1] + 2], [th[2] - 3, th[1] + 16], [th[0] + 4, th[1] + 16]], kind: "leg" });
      out.push({ pts: [[36, 74], [46, 68], [48, 86], [38, 88]], kind: "tailring" });
      out.push({ pts: [[ht[0], ht[1] + 2], [ht[0] + 14, ht[1] - 6], [ht[0] + 12, ht[1] + 6]], kind: "headplate" });
    }
    return out;
  }

  /* ---------- 机甲装饰几何（与 dino.js deco* 一致，输出坐标数组） ---------- */
  function decoFan(b) {
    var x0 = b.minX + b.w * 0.24, y0 = b.minY + 3;
    return [
      [[x0, y0], [x0 - 10, y0 - 22], [x0 + 5, y0 - 6]],
      [[x0 + 11, y0 - 2], [x0 + 4, y0 - 26], [x0 + 17, y0 - 6]],
      [[x0 + 22, y0 - 4], [x0 + 19, y0 - 22], [x0 + 29, y0 - 6]]
    ];
  }
  function decoTailSpikes(b, stage) {
    var n = stage >= 3 ? 4 : 3, out = [];
    for (var i = 1; i <= n; i++) {
      var x = b.minX + b.w * (i / (n + 1));
      var y = b.minY + b.h * 0.22;
      out.push([[x - 4, y + 4], [x, y - 8], [x + 4, y + 4]]);
    }
    return out;
  }
  function chestPlate(b) {
    return {
      pts: [[b.cx - b.w * 0.22, b.cy - b.h * 0.2], [b.cx + b.w * 0.18, b.cy - b.h * 0.26],
            [b.cx + b.w * 0.26, b.cy + b.h * 0.16], [b.cx - b.w * 0.12, b.cy + b.h * 0.24]],
      line: [[b.cx - b.w * 0.16, b.cy - b.h * 0.06], [b.cx + b.w * 0.12, b.cy - b.h * 0.12]]
    };
  }
  function headPlate(b) {
    return [[b.cx - b.w * 0.3, b.cy - b.h * 0.05], [b.cx + b.w * 0.28, b.cy - b.h * 0.2],
            [b.cx + b.w * 0.34, b.cy + b.h * 0.22], [b.cx - b.w * 0.02, b.cy + b.h * 0.3]];
  }
  function legPlate(th) {
    return [[th[0] + 3, th[1] + 3], [th[2] - 2, th[1] + 3], [th[2] - 4, th[1] + 14], [th[0] + 5, th[1] + 14]];
  }

  /* ---------- 样式层：ArtConfig 合并 / 有效物种参数 / 调色板 / 明暗样式 ---------- */
  function artFor(specId) { // 读取 window.ArtConfig（若存在）：浅合并 defaults + specs[物种id]
    var AC = (typeof window !== "undefined") ? window.ArtConfig : null;
    if (!AC) return null;
    var out = { proportions: {}, palette: {}, pattern: null, texture: null };
    function mix(src) {
      if (!src) return;
      if (src.proportions) { for (var k in src.proportions) out.proportions[k] = src.proportions[k]; }
      if (src.palette) { for (var k2 in src.palette) out.palette[k2] = src.palette[k2]; }
      if (src.pattern) out.pattern = src.pattern;
      if (src.texture) out.texture = src.texture;
    }
    mix(AC.defaults); mix(AC.specs && AC.specs[specId]);
    return out;
  }
  function effSpec(specId) { // 物种参数 + ArtConfig 覆盖（head/neck/leg/body → p.head/neckLen/leg/s）
    var spec = D.SPECIES ? D.SPECIES[specId] : null;
    if (!spec) return null;
    var art = artFor(specId);
    if (!art) return spec;
    var copy = { name: spec.name, tier: spec.tier, hue: spec.hue, plan: spec.plan, flags: spec.flags || {}, pattern: spec.pattern || 0, p: {} };
    var k;
    for (k in spec.p) copy.p[k] = spec.p[k];
    var pr = art.proportions || {};
    if (pr.head != null) copy.p.head = pr.head;
    if (pr.neck != null) copy.p.neckLen = pr.neck;
    if (pr.leg != null) copy.p.leg = pr.leg;
    if (pr.body != null) copy.p.s = pr.body;
    if (art.pattern) copy.pattern = art.pattern.type === "stripes" ? 1 : (art.pattern.type === "spots" ? 2 : 0);
    return copy;
  }
  function pal(spec, tier, art) { // 无 ArtConfig 用 dino.js 色相系；有则被 palette 覆盖
    var h = spec.hue || 120;
    var tp = (D.TIERS && D.TIERS[tier] && D.TIERS[tier].pal) || { glow: "#ffd86a" };
    var P = { base: hsl(h, 38, 64), dark: hsl(h, 44, 40), light: hsl(h, 48, 80),
              darker: hsl(h, 42, 28), belly: hsl(h, 24, 92), shell: hsl(h, 10, 92),
              shell2: hsl(h, 16, 76), armor: hsl(h, 20, 84), glow: tp.glow, accent: "#ff9a3c",
              pattern: hsl(h, 55, 78), outline: "#0c1226", gold: null };
    if (art && art.palette) {
      var a = art.palette;
      if (a.bodyTop && a.bodyBottom) {
        P.light = a.bodyTop; P.base = mixColor(a.bodyTop, a.bodyBottom, 0.45);
        P.dark = a.bodyBottom; P.darker = mixColor(a.bodyBottom, "#0a0d16", 0.45);
      }
      if (a.belly) P.belly = a.belly;
      if (a.accent) P.accent = a.accent;
      if (a.dark) P.outline = a.dark;
    }
    if (art && art.pattern && art.pattern.color) P.pattern = art.pattern.color;
    if (tier >= 3) P.gold = tp.glow; // 史诗金边 / 传说橙边
    return P;
  }
  function shadeStyle(s, pa) { // 三段渐变（顶光→主色→暗部）+ 描边 + 是否金边
    if (s === 1) return { c: [pa.base, pa.dark, pa.darker], w: 1.6, a: 1, st: pa.outline, gold: false };
    if (s === 2) return { c: [pa.light, pa.light, pa.base], w: 1.6, a: 1, st: pa.outline, gold: false };
    if (s === 3) return { c: [pa.shell, pa.shell2, pa.armor], w: 1.4, a: 0.98, st: pa.accent, gold: false };
    if (s === 4) return { c: [mixColor(pa.belly, "#ffffff", 0.4), pa.belly, mixColor(pa.belly, pa.outline, 0.15)], w: 0.9, a: 1, st: pa.outline, gold: false };
    if (s === 5) return { c: [pa.pattern, pa.pattern, mixColor(pa.pattern, "#000000", 0.3)], w: 0, a: 0.55, st: null, gold: false };
    return { c: [pa.light, pa.base, pa.dark], w: 1.6, a: 1, st: pa.outline, gold: true };
  }
  function spikeStyle(pa) { // 尾棘/背鳍扇样式
    return { c: [pa.accent, pa.accent, mixColor(pa.accent, "#000000", 0.35)], w: 1.2, a: 0.95, st: pa.outline, gold: false };
  }
  function enemyStyle(s, pal) {
    if (s === 1) return { c: [pal.base, pal.dark, mixColor(pal.dark, "#000000", 0.3)], w: 1.8, a: 1, st: "#0c1226", gold: false };
    if (s === 2) return { c: [pal.light, pal.light, pal.base], w: 1.8, a: 1, st: "#0c1226", gold: false };
    if (s === 3) return { c: [pal.glow, pal.glow, pal.glow], w: 1.6, a: 1, st: "#0c1226", gold: false };
    return { c: [pal.light, pal.base, pal.dark], w: 1.8, a: 1, st: "#0c1226", gold: false };
  }

  /* ---------- 样式层：程序化鳞片纹理（物种 id hash 为 seed，确定性生成） ---------- */
  function makeScales(model, specId, art) { // 密度随部位，ArtConfig.texture 可调 scale/density
    var seed0 = hashStr(specId);
    var tex = (art && art.texture) || {};
    var sc = tex.scale || 1;
    var dens = tex.density == null ? 1 : tex.density;
    var perGrp = { body: 1.0, tail: 0.7, legs: 0.7, neck: 0.9, head: 1.25, arms: 0.5 };
    var out = [];
    model.parts.forEach(function (x, idx) {
      var d = perGrp[x.grp];
      if (!d || x.s !== 0) { out.push(null); return; }
      var bb = bboxPts(x.pts);
      var r = rng((seed0 ^ (idx + 1) * 2654435761) >>> 0);
      var step = 6 * sc / Math.max(0.4, dens * d);
      var list = [], y, xx;
      for (y = bb.minY + 3; y < bb.maxY - 2; y += step) {
        for (xx = bb.minX + 2; xx < bb.maxX - 2; xx += step * 1.1) {
          var jx = xx + (r() - 0.5) * step * 0.9;
          var jy = y + (r() - 0.5) * step * 0.9;
          if (!pointInPoly(jx, jy, x.pts)) continue;
          list.push([jx, jy, (1.2 + r() * 1.6) * sc]);
        }
      }
      out.push(list);
    });
    return out;
  }

  /* ---------- 绘制层：基础笔刷（软阴影/光环/部位填充/鳞片/眼/核心） ---------- */
  function softShadow(ctx, cx, cy, rx, ry) { // 地面软阴影：径向渐变椭圆
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
    g.addColorStop(0, "rgba(10,14,28,0.42)"); g.addColorStop(0.75, "rgba(10,14,28,0.16)"); g.addColorStop(1, "rgba(10,14,28,0)");
    circle(ctx, 0, 0, rx, g, null, 0);
    ctx.restore();
  }
  function haloRing(ctx, cx, cy, glow, t) { // 传说外圈光环（渐变+脉动，避免 shadowBlur）
    var r = 62 + Math.sin(t * 1.3) * 3;
    var g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.86, "rgba(0,0,0,0)");
    g.addColorStop(1, glowA(glow, 0.35));
    circle(ctx, cx, cy, r, g, null, 0);
    ctx.globalAlpha = 0.22;
    circle(ctx, cx, cy, r - 7, null, glow, 2.5);
    ctx.globalAlpha = 1;
  }
  function fillPart(ctx, pts, sharp, st, pa) { // 平滑曲线+三段渐变+深描边+金边+背光侧轮廓光
    var bb = bboxPts(pts), g, rg;
    smoothPath(ctx, pts, sharp);
    g = ctx.createLinearGradient(0, bb.minY, 0, bb.maxY);
    g.addColorStop(0, st.c[0]); g.addColorStop(0.45, st.c[1]); g.addColorStop(1, st.c[2]);
    ctx.globalAlpha = st.a == null ? 1 : st.a;
    ctx.fillStyle = g; ctx.fill();
    if (st.stroke && st.w > 0) {
      ctx.globalAlpha = 1; ctx.lineJoin = "round"; ctx.lineWidth = st.w; ctx.strokeStyle = st.stroke; ctx.stroke();
    }
    if (pa.gold && st.gold) { ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2; ctx.strokeStyle = pa.gold; ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.save();
    smoothPath(ctx, pts, sharp); ctx.clip();
    rg = ctx.createLinearGradient(0, bb.minY, 0, bb.maxY);
    rg.addColorStop(0, "rgba(255,255,255,0)"); rg.addColorStop(0.68, "rgba(255,255,255,0)"); rg.addColorStop(1, "rgba(255,246,220,0.4)");
    ctx.strokeStyle = rg; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke();
    ctx.restore();
  }
  function drawScales(ctx, pts, sharp, scales, pa) { // 鳞片短弧（裁剪在部位内）
    if (!scales || !scales.length) return;
    ctx.save();
    smoothPath(ctx, pts, sharp); ctx.clip();
    ctx.strokeStyle = glowA(pa.outline, 0.25);
    ctx.lineWidth = 1; ctx.lineCap = "round";
    for (var i = 0; i < scales.length; i++) {
      var s = scales[i];
      ctx.beginPath(); ctx.arc(s[0], s[1], s[2], Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
    }
    ctx.restore();
  }
  function drawEye(ctx, ex, ey, pa, tier, blinkK, t) { // 发光大眼：眨眼=绕眼心纵向压缩
    ctx.save();
    ctx.translate(ex, ey); ctx.scale(1, Math.max(0.08, blinkK)); ctx.translate(-ex, -ey);
    circle(ctx, ex, ey, 7.2, "#1b2030", pa.outline, 1.6);
    circle(ctx, ex, ey, 5.8, pa.accent, pa.outline, 1.1);
    circle(ctx, ex + 0.9, ey + 0.4, 2.6, "#ffd9a8", null, 0);
    circle(ctx, ex + 1.4, ey - 1.6, 1.3, "#ffffff", null, 0);
    ctx.restore();
    ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 2.1);
    circle(ctx, ex, ey, 9.6, null, pa.accent, 1.6);
    ctx.globalAlpha = 1;
    if (tier >= 2) {
      ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t * 1.7 + 1);
      circle(ctx, ex, ey, 11.5, null, pa.glow, 1.2);
      ctx.globalAlpha = 1;
    }
  }
  function drawCore(ctx, cx, cy, pa, tier, stage, t) { // 能量核心：3 阶段大核心（脉动），3 档小核心
    if (stage >= 3) {
      ctx.globalAlpha = 0.5 + 0.35 * Math.sin(t * 2.4);
      circle(ctx, cx, cy, 9.5, null, pa.accent, 1.6);
      ctx.globalAlpha = 1;
      circle(ctx, cx, cy, 5.5, pa.accent, pa.outline, 1.4);
    } else if (tier >= 3) {
      circle(ctx, cx, cy, 3.2, pa.accent, null, 0);
    }
  }

  /* ---------- 绘制层：装备 7 槽（形状参照 js/data.js gearShape） ----------
   * 头饰→头组、武器/手持→臂组、纹章/背饰→身组、尾饰→尾组、光环→最底层 */
  var ANCHOR_KEY = { headwear: "headwear", weapon: "weapon", back: "back", tail: "tailtip", aura: "aura", badge: "badge", handheld: "handheld" };
  var GEAR_BY_GRP = { tail: ["tail"], body: ["back", "badge"], arms: ["weapon", "handheld"], head: ["headwear"] };
  function drawGear(ctx, slot, item, anchor, scale, pa) {
    if (!item) return;
    var tp = D.TIERS && D.TIERS[item.tier] && D.TIERS[item.tier].pal;
    var c = (tp && tp.glow) || pa.glow;
    ctx.save();
    ctx.translate(anchor[0], anchor[1]);
    ctx.scale(scale, scale);
    ctx.lineJoin = "round";
    if (slot === "headwear") {
      ctx.beginPath(); ctx.moveTo(-14, -2); ctx.quadraticCurveTo(0, -20, 14, -2); ctx.closePath();
      fs(ctx, c, pa.outline, 2);
    } else if (slot === "weapon") {
      rrect(ctx, -3, -26, 6, 30, 3);
      fs(ctx, "#dfe6f5", pa.outline, 2);
      ctx.beginPath(); ctx.moveTo(-9, -38); ctx.lineTo(0, -26); ctx.lineTo(9, -38); ctx.lineTo(0, -34); ctx.closePath();
      fs(ctx, c, null, 0);
    } else if (slot === "back") {
      ctx.beginPath(); ctx.moveTo(-16, -6); ctx.quadraticCurveTo(0, -18, 16, -6); ctx.quadraticCurveTo(0, -2, -16, -6); ctx.closePath();
      fs(ctx, c, pa.outline, 2);
    } else if (slot === "tail") {
      circle(ctx, 0, 0, 9, c, pa.outline, 2.5);
      line(ctx, [[-5, 0], [5, 0]], pa.outline, 2, 1);
      line(ctx, [[0, -5], [0, 5]], pa.outline, 2, 1);
    } else if (slot === "aura") {
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2);
      ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.globalAlpha = 0.75; ctx.stroke();
    } else if (slot === "badge") {
      ctx.beginPath();
      ctx.moveTo(0, -11); ctx.lineTo(8, -5); ctx.lineTo(6, 6); ctx.lineTo(0, 10); ctx.lineTo(-6, 6); ctx.lineTo(-8, -5); ctx.closePath();
      fs(ctx, c, pa.outline, 2);
    } else if (slot === "handheld") {
      circle(ctx, 0, 0, 8, c, pa.outline, 2.5);
    }
    ctx.restore();
  }
  function drawGearAt(ctx, grp, equip, model, geoScale, pa, pose) { // 装备挂载：grp=null 为最底层光环
    var slots = grp ? GEAR_BY_GRP[grp] : ["aura"];
    if (!slots) return;
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var it = equipItem(slot, equip[slot]);
      if (!it) continue;
      var anchor = model.anchors[ANCHOR_KEY[slot] || slot] || model.anchors.aura;
      if (grp && pose) anchor = posePts(model, grp, [anchor], pose)[0];
      drawGear(ctx, slot, it, anchor, geoScale, pa);
    }
  }

  /* ---------- 绘制层：部位姿态变换（动画把旋转/平移/缩放施加到坐标上） ---------- */
  function poseFns(model, grp, pose) { // 频率/幅度参照 dino.js frame()
    pose = pose || {};
    if (grp === "tail") return [function (p) { return xfRot(p, model.tailRoot[0], model.tailRoot[1], pose.tailA || 0); }];
    if (grp === "legs") return [function (p) { return xfMov(p, 0, pose.legsY || 0); }];
    if (grp === "body") {
      var c = model.bbox.body;
      return [function (p) { return xfMov(p, 0, pose.bodyY || 0); }, function (p) { return xfSca(p, c.cx, c.cy, pose.breath || 1, pose.breath || 1); }];
    }
    if (grp === "arms") return [function (p) { return xfRot(p, 130, 90, pose.armsA || 0); }];
    if (grp === "neck") return [function (p) { return xfMov(p, 0, pose.neckY || 0); }];
    if (grp === "head") return [function (p) { return xfRot(p, model.AFinal[0], model.AFinal[1], pose.headA || 0); }];
    if (grp === "jaw") return [function (p) { return xfRot(p, model.BpFinal[0], model.BpFinal[1], pose.jawA || 0); }];
    return [];
  }
  function posePts(model, grp, pts, pose) {
    pose = pose || {}; // 防御：调用方漏传姿态时按静止姿态处理
    var fns = poseFns(model, grp, pose);
    var out = pts.map(function (q) { return [q[0], q[1]]; });
    for (var i = 0; i < fns.length; i++) out = fns[i](out);
    return out;
  }
  function poseScales(model, grp, scales, pose) { // 鳞片纹理跟随部位姿态（"贴在皮肤上"）
    if (!scales || !scales.length) return scales;
    var fns = poseFns(model, grp, pose);
    if (!fns.length) return scales;
    return scales.map(function (s) {
      var x = s[0], y = s[1];
      for (var i = 0; i < fns.length; i++) { var q = fns[i]([[x, y]])[0]; x = q[0]; y = q[1]; }
      return [x, y, s[2]];
    });
  }

  /* ---------- 进化装饰（随部位姿态绘制） ---------- */
  function drawDeco(ctx, grp, R, pose, pa, stage) {
    var model = R.model, spec = R.spec, bb = model.bbox;
    var P = function (g, pts) { return posePts(model, g, pts, pose); };
    if (grp === "body") {
      var cp = chestPlate(bb.body);
      fillPart(ctx, P("body", cp.pts), sharpFlags(cp.pts), shadeStyle(3, pa), pa);
      line(ctx, P("body", cp.line), pa.accent, 2.2, 0.9);
      if (stage >= 2 && spec.plan !== "steg" && spec.plan !== "anky") {
        decoFan(bb.body).forEach(function (f) {
          fillPart(ctx, P("body", f), [true, true, true], shadeStyle(3, pa), pa);
          fillPart(ctx, P("body", [f[0], f[1], [f[1][0] + 3, f[1][1] + 4]]), [true, true, true], { c: [pa.accent, pa.accent, pa.accent], w: 0, a: 0.85, st: null, gold: false }, pa);
        });
      }
    }
    if (grp === "tail" && stage >= 2) {
      decoTailSpikes(bb.tail, stage).forEach(function (t) {
        fillPart(ctx, P("tail", t), [true, true, true], spikeStyle(pa), pa);
      });
      var t1 = bb.tail.maxX - bb.tail.w * 0.33, t2 = bb.tail.maxX - bb.tail.w * 0.62;
      line(ctx, P("tail", [[t1, bb.tail.minY + 2], [t1 - 3, bb.tail.maxY - 2]]), pa.outline, 1.6, 0.5);
      line(ctx, P("tail", [[t2, bb.tail.minY + 2], [t2 - 3, bb.tail.maxY - 2]]), pa.outline, 1.6, 0.5);
    }
    if (grp === "head") {
      var hp = headPlate(bb.head);
      fillPart(ctx, P("head", hp), sharpFlags(hp), shadeStyle(3, pa), pa);
      if (stage >= 2) { // 头侧圆盘（参考图耳机盘）
        var hx = bb.head.minX + bb.head.w * 0.06, hy = bb.head.cy + bb.head.h * 0.18;
        var hr = Math.max(5, bb.head.h * 0.2);
        var q = P("head", [[hx, hy]])[0];
        circle(ctx, q[0], q[1], hr, pa.shell2, pa.outline, 1.6);
        circle(ctx, q[0], q[1], hr * 0.55, pa.darker, pa.outline, 1.2);
        circle(ctx, q[0], q[1], hr * 0.22, pa.accent, null, 0);
      }
    }
    if (grp === "legs" && stage >= 3) {
      var lp = legPlate(model.thigh);
      fillPart(ctx, P("legs", lp), sharpFlags(lp), shadeStyle(3, pa), pa);
    }
  }
  function drawArmor(ctx, R, pose, pa, stage) { // 进化装甲外板随部位（棘→身、腿甲→腿、尾环→尾、头板→头）
    var model = R.model, spec = R.spec;
    var grpMap = { spine: "body", leg: "legs", tailring: "tail", headplate: "head" };
    armorShapes(spec, model, stage).forEach(function (a) {
      var grp = grpMap[a.kind] || "body";
      var pts = a.kind === "tailring" ? tr(spec, a.pts, { tail: model.tailRoot }) : tr(spec, a.pts, {});
      pts = posePts(model, grp, pts, pose);
      fillPart(ctx, pts, sharpFlags(pts), shadeStyle(3, pa), pa);
      if (stage >= 3 && a.kind === "spine") {
        var p2 = pts.slice(); p2.push(p2[0]);
        line(ctx, p2, pa.glow, 1.5, 0.8);
      }
    });
  }
  function drawEnergy(ctx, R, pose, pa, stage) { // 能量线（沿身体轮廓的橙色发光纹路）
    if (stage < 1) return;
    var model = R.model, bb = model.bbox;
    var eb = bb.body;
    var ex1 = eb.minX + eb.w * 0.2, ey1 = eb.minY + eb.h * 0.34;
    line(ctx, posePts(model, "body", [[ex1, ey1], [ex1 + eb.w * 0.18, ey1 + 6], [ex1 + eb.w * 0.34, ey1 + 1]], pose), pa.accent, 2.4, 0.85);
    line(ctx, posePts(model, "head", [[bb.head.minX + bb.head.w * 0.45, bb.head.maxY - 4], [bb.head.minX + bb.head.w * 0.62, bb.head.maxY + 2]], pose), pa.accent, 2, 0.8);
  }

  /* ---------- 绘制层：恐龙 / 蛋 / 敌怪 完整帧 ---------- */
  function drawDino(ctx, R, pose, t) {
    var model = R.model, pa = R.pa, tier = R.tier, stage = R.stage, equip = R.equip;
    softShadow(ctx, 106, 152, 76, 6); // 地面软阴影（最底层）
    if (tier >= 4) haloRing(ctx, model.core[0], model.core[1], pa.glow, t); // 传说外圈光环
    drawGearAt(ctx, null, equip, model, R.geoScale, pa, null); // 光环装备（最底层）
    var ORDER = ["back", "farlegs", "tail", "legs", "body", "arms", "neck", "head", "jaw"];
    var i, grp;
    for (i = 0; i < ORDER.length; i++) {
      grp = ORDER[i];
      model.parts.forEach(function (x, idx) {
        if (x.grp !== grp) return;
        var pts = posePts(model, grp, x.pts, pose);
        fillPart(ctx, pts, x._sharp, shadeStyle(x.s, pa), pa);
        drawScales(ctx, pts, x._sharp, poseScales(model, grp, R.scales[idx], pose), pa);
      });
      model.extras.forEach(function (x) {
        if (x.grp !== grp) return;
        var pts = posePts(model, grp, x.pts, pose);
        fillPart(ctx, pts, x._sharp, shadeStyle(x.s, pa), pa);
      });
      drawDeco(ctx, grp, R, pose, pa, stage);
      drawGearAt(ctx, grp, equip, model, R.geoScale, pa, pose);
    }
    drawArmor(ctx, R, pose, pa, stage);
    drawEnergy(ctx, R, pose, pa, stage);
    drawEye(ctx, model.eye[0], model.eye[1], pa, tier, pose.blink, t); // 发光大眼 + 眨眼
    drawCore(ctx, model.core[0], model.core[1], pa, tier, stage, t); // 能量核心
  }
  function drawEgg(ctx, R, pose, t) { // 恐龙蛋（stage<=0）：六面晶壳 + 能量纹 + 摆动
    var pa = R.pa, i, tri, col;
    softShadow(ctx, 110, 152, 66, 6);
    ctx.save();
    ctx.translate(110, 150); ctx.rotate(pose.eggA * Math.PI / 180); ctx.translate(-110, -150);
    var hex = [[110, 64], [136, 76], [136, 100], [110, 112], [84, 100], [84, 76]];
    for (i = 0; i < 6; i++) {
      tri = [[110, 88], hex[i], hex[(i + 1) % 6]];
      col = i % 2 === 0 ? pa.base : pa.dark;
      fillPart(ctx, tri, [true, true, true], { c: [col, col, mixColor(col, "#000000", 0.3)], w: 1.6, a: 1, st: pa.outline, gold: false }, pa);
    }
    fillPart(ctx, hex, sharpFlags(hex), { c: [pa.light, pa.light, pa.base], w: 1.6, a: 0.55, st: pa.outline, gold: false }, pa);
    var shellP = [[98, 74], [110, 68], [122, 74], [114, 92], [106, 92]];
    fillPart(ctx, shellP, sharpFlags(shellP), { c: [pa.shell, pa.shell2, pa.armor], w: 1.4, a: 0.9, st: pa.outline, gold: false }, pa);
    line(ctx, [[96, 70], [104, 88], [96, 104]], pa.accent, 2.5, 0.9);
    line(ctx, [[124, 70], [116, 88], [124, 104]], pa.accent, 2.5, 0.9);
    circle(ctx, 110, 88, 4, pa.accent, null, 0);
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 2);
    circle(ctx, 110, 88, 7, null, pa.accent, 1.2);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function drawEnemy(ctx, e, pal, mirror, t) { // 敌怪：与 dino.js enemySVG 同构，位图版
    if (mirror) { ctx.translate(220, 0); ctx.scale(-1, 1); }
    softShadow(ctx, 106, 152, 70, 6);
    if (e.boss) haloRing(ctx, 112, 92, pal.glow, t);
    (e.parts || []).forEach(function (pt) {
      fillPart(ctx, pt.pts, sharpFlags(pt.pts), enemyStyle(pt.s, pal), { outline: "#0c1226", gold: null });
    });
    (e.eyes || []).forEach(function (eye) {
      circle(ctx, eye[0], eye[1], 4.6, pal.glow, null, 0);
      ctx.globalAlpha = 0.8;
      circle(ctx, eye[0], eye[1], 7.5, null, pal.glow, 1.4);
      ctx.globalAlpha = 1;
    });
  }

  /* ---------- 渲染准备（几何/样式/纹理只算一次，动画仅重绘） ---------- */
  function prepareRender(opts) {
    var specId = opts.spec;
    var spec = effSpec(specId);
    var tier = opts.tier || 1;
    var stage = opts.stage == null ? 1 : opts.stage;
    var art = artFor(specId);
    var pa = pal(spec || { hue: 120 }, tier, art);
    var R = { spec: spec, specId: specId, tier: tier, stage: stage, art: art, pa: pa,
              equip: opts.equip || {}, model: null, scales: null, geoScale: 1 };
    if (spec && stage > 0) {
      R.model = buildModel(spec);
      R.model.parts.forEach(function (x) { x._sharp = sharpFlags(x.pts); });
      R.model.extras.forEach(function (x) { x._sharp = sharpFlags(x.pts); });
      R.scales = makeScales(R.model, specId, art);
      var bb = R.model.bbox.body;
      R.geoScale = Math.max(0.72, Math.min(1.15, bb.w / 96));
    }
    return R;
  }
  function zeroPose() { return { tailA: 0, headA: 0, neckY: 0, bodyY: 0, legsY: 0, armsA: 0, jawA: 0, breath: 1, blink: 1, eggA: 0 }; }
  function makeCanvas() { // 无 DOM 环境返回 null（不抛错）
    if (typeof document === "undefined") return null;
    return document.createElement("canvas");
  }
  function setupCanvas(cv) { // 逻辑尺寸 248×180（viewBox -14 -18 248 180 同比例），dpr 自适应
    var dpr = dprOf();
    cv.width = Math.round(248 * dpr);
    cv.height = Math.round(180 * dpr);
    cv.className = "dino-canvas";
    cv.style.width = "100%"; cv.style.height = "auto"; cv.style.display = "block";
    return dpr;
  }

  /* ---------- 动画层：rAF 循环 / 呼吸 / 眨眼 / 摆尾 / 摆头 / 腿微动 / 点击反应 ---------- */
  var mounts = [];
  function basePose(m) { // 基础部位动画（时间缓动参照 dino.js frame()），叠加点击反应
    var t = m.t;
    var p = {
      tailA: Math.sin(t * 0.9) * 3.5 + Math.sin(t * 0.45) * 2,
      headA: Math.sin(t * 0.7) * 2.2,
      neckY: Math.sin(t * 1.1) * 1.2,
      bodyY: Math.sin(t * 1.4) * 1.1,
      legsY: Math.sin(t * 1.6) * 0.8,
      armsA: Math.sin(t * 1.2) * 1.6,
      jawA: 0, breath: 1 + 0.022 * Math.sin(t * 1.963), // 呼吸：3.2s 周期
      blink: 1, eggA: Math.sin(t * 1.2) * 2.5
    };
    if (!m.enemy && m.stage > 0) p.blink = blinkK(m);
    if (m.eggWobble) {
      var el = now() - m.eggWobble;
      if (el > 520) m.eggWobble = 0;
      else p.eggA += Math.sin(el / 520 * Math.PI * 2) * 10 * (1 - el / 520);
    }
    var e = m.poseExtra;
    for (var k in e) p[k] = (p[k] || 0) + e[k];
    return p;
  }
  function blinkK(m) { // 眨眼：2-5s 随机间隔，眼睑闭合 120ms
    if (m.blinkIn < 0) {
      if (m.blinkIn > -0.12) return Math.abs(Math.sin((m.blinkIn + 0.06) / 0.12 * Math.PI));
      if (m.blinkIn > -0.2) return 0.08;
      m.blinkIn = 2 + Math.random() * 3;
    }
    return 1;
  }
  function jumpK(m) { // 跳跃：上抛曲线（-28px + 微放大），240ms 回落
    if (m.jump == null) return { y: 0, s: 1 };
    var el = now() - m.jump;
    if (el > 240) { m.jump = null; return { y: 0, s: 1 }; }
    var amp = Math.sin(el / 240 * Math.PI);
    return { y: -28 * amp, s: 1 + 0.04 * amp };
  }
  function render(m) { // 每帧全量重绘（248×180 位图，几十条路径 + 数百鳞弧，量级极小）
    var ctx = m.ctx;
    if (!ctx) return;
    var pose = basePose(m);
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    ctx.clearRect(0, 0, 248, 180);
    ctx.save();
    ctx.translate(14, 18); // viewBox -14 -18 映射到画布像素
    var jk = jumpK(m);
    var dk = m.danceT || { a: 0, dy: 0 };
    ctx.translate(110, 90);
    if (jk.s !== 1) ctx.scale(jk.s, jk.s);
    if (dk.a) ctx.rotate(dk.a * Math.PI / 180);
    ctx.translate(-110, -90);
    ctx.translate(0, jk.y + (dk.dy || 0));
    if (m.enemy) { if (m.e) drawEnemy(ctx, m.e, m.pal, m.opts.mirror, m.t); }
    else if (m.stage <= 0) { if (m.R) drawEgg(ctx, m.R, pose, m.t); }
    else if (m.R && m.R.model) drawDino(ctx, m.R, pose, m.t);
    ctx.restore();
  }
  function frame(m) {
    if (m.dead) return;
    m.t += 0.032;
    if (!m.enemy && m.stage > 0) m.blinkIn -= 0.032;
    render(m);
    m.raf = requestAnimationFrame(function () { frame(m); });
  }
  function mount(container, opts) { // 与 Dino.mount 一致：清空容器 → appendChild(canvas) → 启动 rAF
    opts = opts || {};
    if (!container) return null;
    var m = { container: container, opts: opts, raf: 0, t: Math.random() * 10,
              blinkIn: 2 + Math.random() * 3, dead: false, poseExtra: {}, jump: null,
              danceT: { a: 0, dy: 0 }, eggWobble: 0, enemy: !!opts.enemy,
              stage: opts.stage == null ? 1 : opts.stage, tier: opts.tier || 1,
              cv: null, ctx: null, dpr: 1, R: null, e: null, pal: null };
    var cv = makeCanvas();
    if (!cv) { m.fallback = true; mounts.push(m); return m; } // 无 DOM 环境兜底：仅返回句柄
    m.dpr = setupCanvas(cv);
    container.innerHTML = "";
    container.appendChild(cv);
    m.cv = cv;
    m.ctx = cv.getContext ? cv.getContext("2d") : null;
    if (!m.ctx) { m.fallback = true; mounts.push(m); return m; }
    if (m.ctx) {
      if (m.enemy) {
        m.e = D.ENEMIES && D.ENEMIES[opts.enemy];
        m.pal = opts.pal || { base: "#7a7f8a", dark: "#565b66", light: "#9aa0ad", armor: "#3f434c", glow: "#ffd86a" };
      } else {
        m.R = prepareRender(opts);
        if (m.R) m.stage = m.R.stage;
      }
      render(m);
      if (opts.animate !== false && typeof requestAnimationFrame !== "undefined") m.raf = requestAnimationFrame(function () { frame(m); });
      if (opts.interactive !== false) attachPointer(m);
    }
    mounts.push(m);
    return m;
  }

  /* ---------- 五部位点击（与旧版一致：head/tail/legs/arms/body + egg） ---------- */
  function hitPart(cv, ev, mirror, isEgg) {
    var rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var x = (ev.clientX - rect.left) * 248 / rect.width - 14;
    var y = (ev.clientY - rect.top) * 180 / rect.height - 18;
    if (mirror) x = 220 - x;
    if (isEgg) return (x >= 70 && x <= 160 && y >= 50 && y <= 120) ? "egg" : null;
    var zones = { head: [142, 30, 210, 96], body: [48, 58, 142, 112], tail: [0, 56, 52, 98],
                  legs: [70, 100, 120, 152], arms: [104, 78, 148, 108] };
    for (var k in zones) {
      var z = zones[k];
      if (x >= z[0] && x <= z[2] && y >= z[1] && y <= z[3]) return k;
    }
    return null;
  }
  function attachPointer(m) {
    if (!m.cv || !m.cv.addEventListener) return;
    m.cv.addEventListener("pointerdown", function (ev) {
      if (m.dead || m.enemy) return; // 敌怪命中由战斗层负责（与旧版一致）
      var part = hitPart(m.cv, ev, false, m.stage <= 0);
      if (!part) return;
      react(m, part);
    });
  }
  function react(m, part) { // 部位点击反应：该部位做动作 + 声音（window.SFX），回调 onPart
    var opts = m.opts || {};
    var sounds = { head: "head", body: "body", tail: "tail", legs: "legs", arms: "arms", egg: "hatch" };
    if (SFX && sounds[part]) { try { SFX[sounds[part]](); } catch (e) {} }
    if (part === "egg") {
      m.eggWobble = now();
      if (opts.onPart) opts.onPart(part);
      return;
    }
    var e = m.poseExtra;
    if (part === "head") {
      e.headA = 6; e.jawA = 9;
      setTimeout(function () { if (!m.dead) { e.headA = -5; e.jawA = 0; } }, 180);
      setTimeout(function () { if (!m.dead) e.headA = 0; }, 380);
    } else if (part === "tail") {
      e.tailA = 22;
      setTimeout(function () { if (!m.dead) e.tailA = -14; }, 160);
      setTimeout(function () { if (!m.dead) e.tailA = 0; }, 360);
    } else if (part === "legs") {
      e.legsY = 7;
      if (m.container && m.container.classList) m.container.classList.add("shake-sm");
      setTimeout(function () { if (!m.dead) e.legsY = 0; if (m.container && m.container.classList) m.container.classList.remove("shake-sm"); }, 240);
    } else if (part === "arms") {
      e.armsA = 10;
      setTimeout(function () { if (!m.dead) e.armsA = -8; }, 150);
      setTimeout(function () { if (!m.dead) e.armsA = 0; }, 320);
    } else {
      e.bodyY = 6;
      setTimeout(function () { if (!m.dead) e.bodyY = 0; }, 220);
    }
    if (opts.onPart) opts.onPart(part);
  }
  function jump(m) {
    if (!m || m.dead) return;
    m.jump = now();
  }
  function dance(m) {
    if (!m || m.dead) return;
    var i = 0;
    var timer = setInterval(function () {
      if (m.dead || i > 6) { clearInterval(timer); m.danceT = { a: 0, dy: 0 }; return; }
      m.danceT = { a: i % 2 ? 9 : -9, dy: i % 2 ? -10 : 0 };
      i++;
    }, 170);
  }
  function stopAll() {
    mounts.forEach(function (m) { m.dead = true; if (m.raf) cancelAnimationFrame(m.raf); });
    mounts = [];
  }

  /* ---------- 导出层：_geometry 纯计算（node 可测）/ build / buildEnemy ---------- */
  function _geometry(specId, tier, stage) { // 纯计算：不依赖 canvas/document
    var spec = D.SPECIES ? D.SPECIES[specId] : null;
    if (!spec) return null;
    tier = tier || 1;
    stage = (stage == null) ? 1 : stage;
    var parts = [], eye, core, anchors, i;
    if (stage <= 0) { // 蛋的几何（六面晶壳 + 蛋心）
      parts = [{ name: "egg", pts: [[110, 64], [136, 76], [136, 100], [110, 112], [84, 100], [84, 76]], closed: true }];
      eye = null; core = [110, 88];
      anchors = { headwear: [110, 60], back: [110, 64], tailtip: [110, 110], weapon: [136, 96], badge: [110, 90], handheld: [136, 88], aura: [110, 88] };
    } else {
      var model = buildModel(spec);
      parts = model.parts.concat(model.extras).map(function (x) {
        return { name: x.grp, pts: x.pts, closed: true };
      });
      armorShapes(spec, model, stage).forEach(function (a) {
        var pts = a.kind === "tailring" ? tr(spec, a.pts, { tail: model.tailRoot }) : a.pts;
        parts.push({ name: "armor-" + a.kind, pts: pts, closed: true });
      });
      eye = model.eye; core = model.core; anchors = model.anchors;
    }
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (i = 0; i < parts.length; i++) {
      parts[i].pts.forEach(function (p) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      });
    }
    var bbox = { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, h: maxY - minY };
    return { specId: specId, tier: tier, stage: stage, parts: parts, eye: eye, core: core, anchors: anchors, bbox: bbox };
  }
  function build(opts) { // 返回 HTMLCanvasElement（248×180，viewBox 同比例，dpr 自适应）
    opts = opts || {};
    var cv = makeCanvas();
    if (!cv) { // Node / 无 DOM 环境兜底：返回带提示的对象，不抛错
      return { fallback: true, hint: "render2: 当前环境没有 DOM/canvas，无法创建位图画布；请使用 Dino2._geometry() 获取纯几何数据。" };
    }
    var dpr = setupCanvas(cv);
    cv.setAttribute("data-dino2", opts.spec || opts.enemy || "");
    var ctx = cv.getContext ? cv.getContext("2d") : null;
    if (!ctx) { // getContext 为空：返回空 canvas 并带提示，不崩溃
      cv.setAttribute("data-hint", "当前浏览器不支持 2D Canvas，位图渲染不可用");
      return cv;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 248, 180);
    ctx.save();
    ctx.translate(14, 18);
    if (opts.enemy) {
      var e = D.ENEMIES && D.ENEMIES[opts.enemy];
      if (e) drawEnemy(ctx, e, opts.pal || { base: "#7a7f8a", dark: "#565b66", light: "#9aa0ad", armor: "#3f434c", glow: "#ffd86a" }, !!opts.mirror, 0);
    } else {
      var R = prepareRender(opts);
      if (R) { if (R.stage <= 0) drawEgg(ctx, R, zeroPose(), 0); else if (R.model) drawDino(ctx, R, zeroPose(), 0); }
    }
    ctx.restore();
    return cv;
  }
  function buildEnemy(opts) {
    opts = opts || {};
    return build({ enemy: opts.enemy, pal: opts.pal, mirror: opts.mirror, uidKey: opts.uidKey });
  }

  /* ---------- 双导出（classic scripts）：window.Dino2 + module.exports ---------- */
  var API = {
    build: build, buildEnemy: buildEnemy, mount: mount, react: react,
    jump: jump, dance: dance, stopAll: stopAll, _geometry: _geometry
  };
  if (typeof window !== "undefined") { window.Dino2 = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
