/* ===== G3D：轻量 3D 场景底座（v146，基于本地 three.js r128，纯 IIFE） =====
 * 给小岛和后续 3D 玩法共用：场景/自由镜头、低多边形恐龙、树木/建筑/宝箱/地形。
 * - 无 ES module、无网络请求；three.min.js 在 index.html 里先加载。
 * - WebGL 不可用（如 Node 测试桩）时 create() 返回 null，调用方走无 3D 的降级路径。
 */
(function (root) {
  "use strict";
  var T = root.THREE;
  var GLOBAL = root;
  var G3D = { ready: !!(T && root.document) };
  if (!G3D.ready) { root.G3D = G3D; return; }

  /* ---------- 小工具 ---------- */
  function hashStr(s) {
    var h = 2166136261;
    s = String(s == null ? "" : s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function rand01(seed) { var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---------- 材质 ---------- */
  var vcMat = new T.MeshLambertMaterial({ vertexColors: true });
  var blobMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });
  G3D.vcMat = vcMat;
  var basicCache = {};
  function basicMat(hex) {
    if (!basicCache[hex]) basicCache[hex] = new T.MeshBasicMaterial({ color: hex });
    return basicCache[hex];
  }

  /* ---------- 几何模板（非索引 + 面法线 = 低多边形块面感） ---------- */
  var tplCache = {};
  function cached(key, make) {
    if (!tplCache[key]) {
      var g = make();
      if (g.index) {
        /* v148：先在索引态算平滑法线，再展开为非索引——球/圆柱才有黏土玩具的圆润感（旧版展开后再算全是硬块面） */
        g.computeVertexNormals();
        g = g.toNonIndexed();
      } else {
        g.computeVertexNormals();
      }
      tplCache[key] = g;
    }
    return tplCache[key];
  }
  var prim = {
    box: function (w, h, d) { return cached("b" + w + "_" + h + "_" + d, function () { return new T.BoxGeometry(w, h, d); }); },
    cyl: function (rt, rb, h, seg) { seg = seg || 8; return cached("c" + rt + "_" + rb + "_" + h + "_" + seg, function () { return new T.CylinderGeometry(rt, rb, h, seg); }); },
    cone: function (r, h, seg) { seg = seg || 7; return cached("k" + r + "_" + h + "_" + seg, function () { return new T.ConeGeometry(r, h, seg); }); },
    sph: function (r, ws, hs) { ws = ws || 7; hs = hs || 5; return cached("s" + r + "_" + ws + "_" + hs, function () { return new T.SphereGeometry(r, ws, hs); }); },
    ico: function (r, det) { det = det || 0; return cached("i" + r + "_" + det, function () { return new T.IcosahedronGeometry(r, det); }); },
    oct: function (r) { return cached("o" + r, function () { return new T.OctahedronGeometry(r, 0); }); },
    torus: function (r, tube, rs, ts) { rs = rs || 6; ts = ts || 14; return cached("t" + r + "_" + tube + "_" + rs + "_" + ts, function () { return new T.TorusGeometry(r, tube, rs, ts); }); },
    circle: function (r, seg) { seg = seg || 16; return cached("p" + r + "_" + seg, function () { return new T.CircleGeometry(r, seg); }); }
  };
  G3D.prim = prim;

  function quatFor(r) {
    return new T.Quaternion().setFromEuler(new T.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0));
  }
  function applyTRS(g, p, r, s) {
    var sc = s == null ? [1, 1, 1] : (typeof s === "number" ? [s, s, s] : s);
    var m = new T.Matrix4().compose(
      new T.Vector3(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0),
      quatFor(r),
      new T.Vector3(sc[0], sc[1], sc[2])
    );
    g.applyMatrix4(m);
    return g;
  }

  /* 把若干 {g:模板, c:颜色, p, r, s, tint} 或 {geo:已带色几何, p, r, s} 合成为一个带顶点色的 BufferGeometry */
  function merge(parts) {
    var pos = [], nor = [], colr = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      if (part.geo) {
        var gg = part.geo.clone();
        applyTRS(gg, part.p, part.r, part.s);
        var gpa = gg.attributes.position.array, gna = gg.attributes.normal.array, gca = gg.attributes.color ? gg.attributes.color.array : null;
        var gt = part.tint == null ? 1 : part.tint;
        for (var k2 = 0; k2 < gpa.length; k2 += 3) {
          pos.push(gpa[k2], gpa[k2 + 1], gpa[k2 + 2]);
          nor.push(gna[k2], gna[k2 + 1], gna[k2 + 2]);
          colr.push(gca ? Math.min(1, gca[k2] * gt) : gt, gca ? Math.min(1, gca[k2 + 1] * gt) : gt, gca ? Math.min(1, gca[k2 + 2] * gt) : gt);
        }
        gg.dispose();
        continue;
      }
      var src = part.g;
      if (!src) continue;
      var g = src.clone();
      applyTRS(g, part.p, part.r, part.s);
      /* v148：保留模板的平滑法线，不再在非索引态重算成硬块面 */
      var pa = g.attributes.position.array, na = g.attributes.normal.array;
      var c = new T.Color(part.c != null ? part.c : 0xffffff);
      var tint = part.tint == null ? 1 : part.tint;
      var cr = Math.min(1, c.r * tint), cg = Math.min(1, c.g * tint), cb = Math.min(1, c.b * tint);
      for (var k = 0; k < pa.length; k += 3) {
        pos.push(pa[k], pa[k + 1], pa[k + 2]);
        nor.push(na[k], na[k + 1], na[k + 2]);
        colr.push(cr, cg, cb);
      }
      g.dispose();
    }
    var out = new T.BufferGeometry();
    out.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    out.setAttribute("color", new T.Float32BufferAttribute(colr, 3));
    out.computeBoundingSphere();
    out.__owned = true;
    return out;
  }
  G3D.merge = merge;
  /* 把动态对象子树里由本引擎创建的几何体释放掉（模板 prim 未标 owned，不会被误删） */
  G3D.disposeObj = function (obj) {
    if (!obj) return;
    if (obj.userData) obj.userData._disposed = true;
    obj.traverse(function (o) {
      if (o.geometry && o.geometry.__owned) { try { o.geometry.dispose(); } catch (e) {} }
      if (o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < ms.length; i++) {
          if (ms[i] && ms[i].__owned) { try { ms[i].dispose(); } catch (e2) {} }
        }
      }
    });
  };

  /* ---------- 静态批处理 ---------- */
  function Batch() { this.parts = []; }
  Batch.prototype.add = function (g, c, p, r, s, tint) { this.parts.push({ g: g, c: c, p: p, r: r, s: s, tint: tint }); return this; };
  Batch.prototype.addGeo = function (geo, p, r, s, tint) { this.parts.push({ geo: geo, p: p, r: r, s: s, tint: tint }); return this; };
  Batch.prototype.geometry = function () { return merge(this.parts); };
  G3D.batch = function () { return new Batch(); };

  /* ---------- 视图：渲染器 + 场景 + 相机 ---------- */
  G3D.create = function (canvas, opts) {
    opts = opts || {};
    if (!canvas || typeof canvas.getContext !== "function") return null;
    /* 先用临时画布探测 WebGL（拿到就立刻释放），测试桩 / 老设备没有 WebGL 时直接降级不报错；
       真实画布交给 WebGLRenderer 自己带 antialias 创建上下文 */
    var probe = null, probeCv = null;
    try {
      probeCv = root.document.createElement ? root.document.createElement("canvas") : null;
      probe = probeCv && probeCv.getContext ? (probeCv.getContext("webgl2") || probeCv.getContext("webgl") || probeCv.getContext("experimental-webgl")) : null;
      if (probe) { var lose = probe.getExtension && probe.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); }
    } catch (e0) { probe = null; }
    if (!probe) return null;
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch (e) { return null; }
    if (!renderer) return null;
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, opts.maxDpr || 1.5));
    /* v148：sRGB 输出让黏土配色更通透（旧版线性输出偏灰发闷） */
    if (T.sRGBEncoding != null && "outputEncoding" in renderer) renderer.outputEncoding = T.sRGBEncoding;
    var scene = new T.Scene();
    scene.background = new T.Color(opts.sky != null ? opts.sky : 0x9fd8ff);
    if (opts.fog) scene.fog = new T.Fog(opts.fog.color, opts.fog.near, opts.fog.far);
    var camera = new T.PerspectiveCamera(opts.fov || 55, 1, 0.1, 900);
    scene.add(new T.HemisphereLight(0xffffff, 0x5f7a4a, opts.hemi != null ? opts.hemi : 0.9));
    var sun = new T.DirectionalLight(0xfff1d0, opts.sun != null ? opts.sun : 0.95);
    var sp = opts.sunPos || [55, 90, 35];
    sun.position.set(sp[0], sp[1], sp[2]);
    scene.add(sun);
    scene.add(sun.target);
    var tmpV = new T.Vector3();
    var view = {
      renderer: renderer, scene: scene, camera: camera, canvas: canvas,
      width: 360, height: 300,
      resize: function (w, h) {
        w = Math.max(1, Math.round(w || 360)); h = Math.max(1, Math.round(h || 300));
        view.width = w; view.height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
      },
      render: function () { renderer.render(scene, camera); },
      project: function (v) {
        tmpV.copy(v).project(camera);
        return {
          x: (tmpV.x * 0.5 + 0.5) * view.width,
          y: (-tmpV.y * 0.5 + 0.5) * view.height,
          behind: tmpV.z > 1,
          in: tmpV.z < 1 && Math.abs(tmpV.x) <= 1.12 && Math.abs(tmpV.y) <= 1.12
        };
      },
      pickPlane: function (clientX, clientY, rect, planeY) {
        if (!rect || !rect.width || !rect.height) return null;
        var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        var ny = -((clientY - rect.top) / rect.height) * 2 + 1;
        var ray = new T.Raycaster();
        ray.setFromCamera({ x: nx, y: ny }, camera);
        var hit = new T.Vector3();
        var plane = new T.Plane(new T.Vector3(0, 1, 0), -(planeY || 0));
        return ray.ray.intersectPlane(plane, hit) ? hit : null;
      },
      dispose: function () {
        try { scene.traverse(function (o) { if (o.geometry && o.geometry.__owned) o.geometry.dispose(); }); } catch (e) {}
        try { renderer.dispose(); } catch (e2) {}
        try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (e3) {}
      }
    };
    return view;
  };

  /* ---------- 自由镜头（第三人称环绕跟随） ---------- */
  G3D.rig = function (camera, opts) {
    opts = opts || {};
    var rig = {
      yaw: opts.yaw || 0,
      pitch: opts.pitch != null ? opts.pitch : 0.42,
      dist: opts.dist || 16,
      minDist: opts.minDist || 6, maxDist: opts.maxDist || 34,
      minPitch: 0.06, maxPitch: opts.maxPitch || 1.12,
      target: new T.Vector3(), cur: new T.Vector3(),
      setTarget: function (x, y, z) { rig.target.set(x, y, z); },
      snap: function () { rig.cur.copy(rig.target); },
      rotate: function (dx, dy) {
        rig.yaw -= dx;
        rig.pitch = clamp(rig.pitch + dy, rig.minPitch, rig.maxPitch);
      },
      zoomBy: function (d) { rig.dist = clamp(rig.dist + d, rig.minDist, rig.maxDist); },
      update: function (dt) {
        var k = 1 - Math.exp(-7 * Math.max(0.001, Math.min(0.1, dt || 0.016)));
        rig.cur.lerp(rig.target, k);
        var cp = Math.cos(rig.pitch), spp = Math.sin(rig.pitch);
        camera.position.set(
          rig.cur.x + Math.sin(rig.yaw) * cp * rig.dist,
          rig.cur.y + spp * rig.dist,
          rig.cur.z + Math.cos(rig.yaw) * cp * rig.dist
        );
        camera.lookAt(rig.cur);
      }
    };
    return rig;
  };

  /* ---------- 地形 ---------- */
  G3D.terrain = function (opts) {
    var size = opts.size, seg = opts.seg || 64, half = size / 2, step = size / seg;
    var hAt = opts.heightAt, cAt = opts.colorAt;
    var n = seg + 1;
    var hs = new Float32Array(n * n);
    var cs = new Array(n * n);
    for (var j = 0; j < n; j++) {
      for (var i = 0; i < n; i++) {
        var x = -half + i * step, z = -half + j * step;
        hs[j * n + i] = hAt(x, z);
        cs[j * n + i] = cAt(x, z);
      }
    }
    var pos = [], colr = [];
    function vert(i, j) {
      pos.push(-half + i * step, hs[j * n + i], -half + j * step);
      var c = cs[j * n + i];
      colr.push(c.r, c.g, c.b);
    }
    function tri(i1, j1, i2, j2, i3, j3) { vert(i1, j1); vert(i2, j2); vert(i3, j3); }
    for (var jj = 0; jj < seg; jj++) {
      for (var ii = 0; ii < seg; ii++) {
        tri(ii, jj, ii, jj + 1, ii + 1, jj);
        tri(ii + 1, jj, ii, jj + 1, ii + 1, jj + 1);
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colr, 3));
    geo.computeVertexNormals();
    geo.__owned = true;
    return geo;
  };

  /* ---------- 水面 ---------- */
  G3D.waterGroup = function (rects, y) {
    var mat = new T.MeshPhongMaterial({
      color: 0x4fa8dc, transparent: true, opacity: 0.8, shininess: 90,
      specular: 0x99ddff, depthWrite: false, side: T.DoubleSide
    });
    var group = new T.Group();
    rects.forEach(function (r) {
      var g = new T.PlaneGeometry(r.w, r.d);
      var m = new T.Mesh(g, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.x, y, r.z);
      group.add(m);
    });
    group.userData.baseY = y;
    return group;
  };

  /* ---------- 云朵 / 太阳 ---------- */
  G3D.clouds = function (opts) {
    opts = opts || {};
    var parts = [];
    var n = opts.n || 16, R = opts.radius || 120, Y = opts.y || 34;
    for (var i = 0; i < n; i++) {
      var a = rand01(i * 3.1 + 1) * Math.PI * 2, r = R * (0.25 + 0.7 * rand01(i * 7.7 + 2));
      var cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = Y + rand01(i * 5.3) * 16;
      var sc = 0.7 + rand01(i * 9.1) * 0.8;
      parts.push({ g: prim.sph(2.6, 6, 4), c: 0xffffff, p: [cx, cy, cz], s: [2.2 * sc, 0.72 * sc, 1.3 * sc] });
      parts.push({ g: prim.sph(2.0, 6, 4), c: 0xf7fbff, p: [cx + 3.4 * sc, cy - 0.4, cz + 1.1 * sc], s: [1.6 * sc, 0.6 * sc, 1.1 * sc] });
      parts.push({ g: prim.sph(1.8, 6, 4), c: 0xffffff, p: [cx - 3.0 * sc, cy - 0.5, cz - 0.8 * sc], s: [1.5 * sc, 0.55 * sc, 1.0 * sc] });
    }
    var geo = merge(parts);
    var mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, fog: false });
    var m = new T.Mesh(geo, mat);
    var g = new T.Group(); g.add(m);
    return g;
  };
  G3D.sunDisc = function (pos) {
    var m = new T.Mesh(prim.sph(7, 10, 8), basicMat(0xfff3b0));
    m.position.set(pos[0], pos[1], pos[2]);
    return m;
  };

  /* ---------- 恐龙色板 ---------- */
  var PAL = {
    ther: { body: 0xc96b3f, belly: 0xf0c896, accent: 0x8a3d23, horn: 0xefe0c0 },
    rapt: { body: 0x4f8fd0, belly: 0xd6ebfa, accent: 0x2c5f98, horn: 0xefe0c0 },
    cera: { body: 0x8f6fd0, belly: 0xe6dcf8, accent: 0xf0b84f, horn: 0xf5ecd4 },
    steg: { body: 0x4fa86a, belly: 0xd9efc9, accent: 0xf2c94c, horn: 0xf5ecd4 },
    anky: { body: 0xb08a5a, belly: 0xeaddc4, accent: 0x7b5b34, horn: 0xf5ecd4 },
    saur: { body: 0x5fb7c4, belly: 0xd6f2f4, accent: 0x2e8794, horn: 0xf5ecd4 },
    pter: { body: 0xe0b44f, belly: 0xfae9b5, accent: 0xc0392b, horn: 0xf2a33a },
    spin: { body: 0xb85c7a, belly: 0xf3d3dd, accent: 0x6f3550, horn: 0xf5ecd4 }
  };
  var PLAN_KEYS = ["ther", "rapt", "cera", "steg", "anky", "saur", "pter", "spin"];
  function tintHex(hex, dh, ds, dl) {
    var c = new T.Color(hex);
    c.offsetHSL(dh, ds, dl);
    return c.getHex();
  }
  function paletteFor(plan, seed, hue) {
    var base = PAL[plan] || PAL[PLAN_KEYS[hashStr(plan || seed || "x") % PLAN_KEYS.length]];
    var hsh = hashStr(seed != null ? seed : (plan || "x"));
    var dl = ((((hsh >> 10) % 1000) / 1000) - 0.5) * 0.05;
    /* v148：物种色相直接决定主色（和 2D 立绘的色相口径一致），同骨架 24 种兽脚类不再一个颜色 */
    if (hue != null && isFinite(hue)) {
      var h = (((Number(hue) % 360) + 360) % 360) / 360;
      var cb = new T.Color().setHSL(h, 0.5, 0.49 + dl);
      var cl = new T.Color().setHSL((h + 0.02) % 1, 0.36, 0.78 + dl * 0.4);
      var ca = new T.Color().setHSL((h + 0.08) % 1, 0.48, 0.36 + dl * 0.5);
      return { body: cb.getHex(), belly: cl.getHex(), accent: ca.getHex(), horn: base.horn };
    }
    var dh = (((hsh % 1000) / 1000) - 0.5) * 0.09;
    var dl2 = dl;
    return {
      body: tintHex(base.body, dh, 0, dl2),
      belly: tintHex(base.belly, dh * 0.4, 0, dl2 * 0.4),
      accent: tintHex(base.accent, dh, 0, dl2 * 0.5),
      horn: base.horn
    };
  }

  function mixHex(a, b, t) {
    return new T.Color(a).lerp(new T.Color(b), t).getHex();
  }
  function addSeg(parts, ax, ay, az, bx, by, bz, rA, rB, color, seg) {
    var dx = bx - ax, dy = by - ay, dz = bz - az;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-4) return;
    parts.push({
      g: prim.cyl(rB, rA, len, seg || 8), c: color,
      p: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2],
      r: [Math.atan2(dz, dy), 0, Math.atan2(-dx, Math.sqrt(dy * dy + dz * dz))]
    });
  }
  var auraCache = {};
  function auraMat(hex) {
    if (!auraCache[hex]) auraCache[hex] = new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55, depthWrite: false });
    return auraCache[hex];
  }

  /* ---------- 恐龙（低多边形黏土风，可动画） ---------- */
  function buildEgg(pal, s) {
    var root = new T.Group();
    var inner = new T.Group();
    root.add(inner);
    var sh = new T.Mesh(prim.circle(0.55, 16), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.035; root.add(sh);
    var ep = [
      { g: prim.sph(1, 8, 6), c: pal.belly || 0xf6ead2, p: [0, 0.62, 0], s: [0.52, 0.68, 0.52] },
      { g: prim.sph(0.13, 5, 4), c: pal.body, p: [0.22, 0.82, 0.32], s: [1, 0.7, 0.5] },
      { g: prim.sph(0.1, 5, 4), c: pal.accent, p: [-0.25, 0.52, 0.36], s: [1, 0.8, 0.5] },
      { g: prim.sph(0.12, 5, 4), c: pal.body, p: [0.1, 0.45, 0.42], s: [1, 0.7, 0.5] },
      { g: prim.sph(0.09, 5, 4), c: pal.accent, p: [-0.18, 0.95, 0.28], s: [1, 0.7, 0.5] }
    ];
    inner.add(new T.Mesh(merge(ep), vcMat));
    root.scale.setScalar(s);
    root.userData = { dino: true, egg: true, inner: inner, legs: [], plan: "egg", stage: 0 };
    return root;
  }

  /* ===== v149：CC0 真实恐龙 GLB 模型（Quaternius / Gobkit）按需加载与替换 =====
   * 模型随 PWA 本地打包在 assets/models/dinos/，由 Service Worker 运行时缓存；离线/无 WebGL/
   * 加载失败时保留程序化低模恐龙。加载完成后在后台把同一只恐龙的可见模型换成带骨骼动画的真模型，
   * 不阻塞进场，也不改任何游戏数值/规则。 */
  var MODEL_DEF = {
    ther: { file: "Trex.glb", h: 1.85 },
    rapt: { file: "Velociraptor.glb", h: 1.25 },
    cera: { file: "Triceratops.glb", h: 1.55 },
    steg: { file: "Stegosaurus.glb", h: 1.45 },
    saur: { file: "Apatosaurus.glb", h: 1.6 },
    anky: { file: "Ankylosaurus_gobkit.glb", h: 1.15 },
    spin: { file: "Spinosaurus_gobkit.glb", h: 1.75 },
    pter: { file: "Pterodactylus_gobkit.glb", h: 1.45 }
  };
  var MODEL_DIR = "assets/models/dinos/";
  var modelTpl = {}, modelPending = {}, modelBroken = {};
  var MODEL_GEAR_NOMINAL = {
    headwear: [0, 0.32, 0.02], weapon: [0.5, 1.32, 0.52], back: [0, 1.16, -0.78],
    tail: [0, 0.02, -0.34], badge: [0, 1.1, 0.92], handheld: [-0.52, 1.06, 0.44]
  };
  function canUseModels() {
    return !!(T && T.GLTFLoader && T.SkeletonUtils && GLOBAL.location &&
      /^https?:$/.test(GLOBAL.location.protocol || "") && typeof GLOBAL.fetch === "function");
  }
  function loadDinoModel(plan) {
    var def = MODEL_DEF[plan];
    if (!def) return Promise.reject(new Error("no model plan"));
    if (modelTpl[plan]) return Promise.resolve(modelTpl[plan]);
    if (modelBroken[plan]) return Promise.reject(modelBroken[plan]);
    if (modelPending[plan]) return modelPending[plan];
    modelPending[plan] = new Promise(function (resolve, reject) {
      try {
        new T.GLTFLoader().load(MODEL_DIR + def.file, function (gltf) {
          modelTpl[plan] = gltf; delete modelPending[plan]; resolve(gltf);
        }, undefined, function (err) {
          modelBroken[plan] = err || new Error("load failed"); delete modelPending[plan]; reject(modelBroken[plan]);
        });
      } catch (e) { modelBroken[plan] = e; delete modelPending[plan]; reject(e); }
    });
    return modelPending[plan];
  }
  function clipRole(name) {
    var n = String(name || "").toLowerCase();
    if (n.indexOf("idle") >= 0) return "idle";
    if (n.indexOf("run") >= 0) return "run";
    if (n.indexOf("walk") >= 0) return "walk";
    if (n.indexOf("jump") >= 0) return "jump";
    if (n.indexOf("attack") >= 0) return "attack";
    if (n.indexOf("death") >= 0 || n.indexOf("dead") >= 0) return "death";
    return null;
  }
  /* v150：骨骼名容错——Quaternius 的 FrontLowLeg.R 与 Gobkit 的 RightHand/LeftHand 统一去符号匹配 */
  function normBoneName(n) { return String(n == null ? "" : n).toLowerCase().replace(/[^a-z0-9]+/g, ""); }
  function lightenHex(hex, t) {
    var c = new T.Color(hex), w = new T.Color(0xffffff);
    c.lerp(w, t);
    return c.getHex();
  }
  function stagePalette(pal, stage) {
    if (stage !== 1) return pal;
    return {
      body: lightenHex(pal.body, 0.15),
      belly: lightenHex(pal.belly, 0.08),
      accent: lightenHex(pal.accent, 0.16),
      horn: pal.horn
    };
  }
  function rigMaterial(pal, m) {
    var nm;
    if (m && m.map) {
      /* v150：Gobkit 贴图保留，同时把物种 hue 染色从 0.34 提到 0.55（同 plan 不同物种看得出） */
      nm = new T.MeshLambertMaterial({ map: m.map, color: mixHex(0xffffff, pal.body, 0.55) });
    } else {
      var c = (m && m.color) || new T.Color(0x888888);
      var mx = Math.max(c.r, c.g, c.b);
      var col;
      /* v150：沿用 2D 立绘配色口径——黑色→眼、红偏→accent、亮色→肚皮、中亮→accent、其余→body */
      if (mx < 0.025) col = 0x1b1b22;
      else if (c.r > c.g * 1.7 && c.r > c.b * 1.7) col = pal.accent;
      else if (mx > 0.30) col = pal.belly;
      else if (mx > 0.09) col = pal.accent;
      else col = pal.body;
      nm = new T.MeshLambertMaterial({ color: col });
    }
    nm.skinning = true;
    nm.__owned = true;
    return nm;
  }
  /* 每个骨架的背部顶面高度（原始模型坐标），只算一次，用于把背脊装饰贴在背上而不是埋进身体 */
  var modelProfile = {};
  function profileFor(plan, gltf) {
    if (modelProfile[plan]) return modelProfile[plan];
    var bins = {};
    try {
      var src = gltf.scene;
      src.updateMatrixWorld(true);
      var v = new T.Vector3();
      src.traverse(function (o) {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        var pa = o.geometry.attributes.position;
        var step = Math.max(1, Math.floor(pa.count / 700));
        for (var i = 0; i < pa.count; i += step) {
          v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
          var k = Math.round(v.z * 2) / 2;
          if (bins[k] == null || v.y > bins[k]) bins[k] = v.y;
        }
      });
    } catch (e) {}
    modelProfile[plan] = bins;
    return bins;
  }
  function profileTop(bins, z) {
    if (!bins) return null;
    var key = Math.round(z * 2) / 2;
    if (bins[key] != null) return bins[key];
    for (var d = 0.5; d <= 5; d += 0.5) {
      if (bins[key - d] != null) return bins[key - d];
      if (bins[key + d] != null) return bins[key + d];
    }
    return null;
  }
  function makeRig(rootObj, plan, opts, gltf, pal) {
    var def = MODEL_DEF[plan];
    var u = rootObj.userData;
    var stage = opts.stage == null ? 2 : opts.stage;
    var palUse = stagePalette(pal, stage);
    var model = T.SkeletonUtils.clone(gltf.scene);
    model.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(model);
    var size = box.getSize(new T.Vector3());
    var k = def.h / Math.max(0.001, size.y);
    /* v150：阶段 1 幼体——整体更圆更矮（x/z 放宽、压低），头骨/尾巴在骨骼上单独调；2 成年保持现状 */
    var sx = stage === 1 ? 1.07 : 1, sy = stage === 1 ? 0.93 : 1, sz = stage === 1 ? 1.07 : 1;
    var wrap = new T.Group(), holder = new T.Group();
    holder.add(model);
    model.scale.setScalar(k);
    model.position.set(-(box.min.x + box.max.x) * 0.5 * k, -box.min.y * k, 0);
    holder.scale.set(sx, sy, sz);
    wrap.add(holder);
    model.traverse(function (o) {
      if (!o.isMesh) return;
      if (Array.isArray(o.material)) o.material = o.material.map(function (m) { return rigMaterial(palUse, m); });
      else o.material = rigMaterial(palUse, o.material);
    });
    var mixer = new T.AnimationMixer(model);
    var actions = {};
    (gltf.animations || []).forEach(function (clip) {
      var role = clipRole(clip.name);
      if (role && !actions[role]) actions[role] = mixer.clipAction(clip);
    });
    if (!actions.run && actions.walk) actions.run = actions.walk;
    if (!actions.jump && actions.attack) actions.jump = actions.attack;
    if (actions.idle) actions.idle.play();
    var bones = {};
    model.traverse(function (o) {
      if (!o.isBone) return;
      var bn = normBoneName(o.name);
      if (bn && !bones[bn]) bones[bn] = o;
    });
    function pick(names) { for (var i = 0; i < names.length; i++) { var b = bones[normBoneName(names[i])]; if (b) return b; } return null; }
    var tailChain = [pick(["tail1"]), pick(["tail2"]), pick(["tail3"]), pick(["tail4"]), pick(["tail5"])].filter(Boolean);
    if (!tailChain.length) { var tb = pick(["tail"]); if (tb) tailChain = [tb]; }
    var ringCands = [
      ["frontlowlegr", "rightlegf", "rightfootr", "frontfootr", "righthand"],
      ["frontlowlegl", "leftlegf", "leftfootl", "frontfootl", "lefthand"],
      ["backlowlegr", "rightlegb", "backfootr", "backhandr"],
      ["backlowlegl", "leftlegb", "backfootl", "backhandl"]
    ];
    var rings = [], ringSeen = {};
    ringCands.forEach(function (ns) {
      var b = pick(ns);
      if (b && !ringSeen[b.uuid]) { ringSeen[b.uuid] = true; rings.push(b); }
    });
    var boneList = {
      head: pick(["head"]),
      spine: pick(["torso", "spine", "shoulders", "hips", "root"]),
      hips: pick(["hips", "root"]),
      back: pick(["back"]),
      tail: pick(["tail1", "tail"]),
      tailChain: tailChain,
      handR: pick(["frontfootr", "righthand", "frontlowlegr", "backlowlegr"]),
      handL: pick(["frontfootl", "lefthand", "frontlowlegl", "backlowlegl"]),
      rings: rings
    };
    /* v150：阶段 1 幼体——头骨放大、尾巴缩短（动画只含位移/旋转，不改缩放，所以骨骼缩放能保持） */
    if (stage === 1) {
      if (boneList.head) boneList.head.scale.multiplyScalar(1.28);
      if (boneList.tailChain.length) boneList.tailChain[0].scale.multiplyScalar(0.70);
    }
    var dims = { w: size.x * k * sx, h: def.h * sy, d: size.z * k * sz };
    var rig = {
      model: model, holder: holder, wrap: wrap, mixer: mixer, actions: actions,
      current: actions.idle ? "idle" : "", currentAction: actions.idle || null,
      animTime: 0, lastT: null, oneShot: null, tiredAnim: null,
      dims: dims, k: k, sx: sx, sy: sy, sz: sz, stage: stage,
      gearScale: clamp(def.h / 1.7, 0.62, 1.15),
      headBoost: stage === 1 ? 1.22 : 1,
      topBins: profileFor(plan, gltf),
      boneList: boneList, chain: [], decor: null
    };
    /* 背脊采样链：从肩背到尾巴，按静止姿态 z 从前往后排序；每根骨头缓存「表面高于骨骼多少」 */
    (function () {
      var seen = {}, cands = [];
      function add(b) {
        if (!b || seen[b.uuid]) return;
        seen[b.uuid] = true;
        var v = new T.Vector3(); b.getWorldPosition(v);
        wrap.worldToLocal(v);
        var topY = profileTop(rig.topBins, v.z / (k * sz));
        var off = topY == null ? dims.h * 0.05 : topY * k * sy - v.y;
        off = clamp(off, dims.h * 0.015, dims.h * 0.32);
        cands.push({ bone: b, off: off, z: v.z, x: v.x });
      }
      add(boneList.spine); add(boneList.back); add(boneList.hips);
      boneList.tailChain.forEach(add);
      if (!cands.length) add(boneList.tail);
      cands.sort(function (a, b) { return b.z - a.z; });
      var out = [], minGap = Math.max(0.04, dims.d * 0.025);
      cands.forEach(function (c) {
        if (out.length && Math.abs(c.z - out[out.length - 1].z) < minGap) return;
        out.push(c);
      });
      /* v150：Gobkit 只有一根 Tail 骨而尾巴网格很长——用尾骨局部锚点补 3 个虚拟背脊点，装饰跟着尾骨摆 */
      var last = out[out.length - 1];
      if (last && last.bone) {
        var rearZ = box.min.z * k * sz;
        var gapLen = last.z - rearZ;
        if (gapLen > Math.max(0.08, dims.d * 0.22)) {
          wrap.updateMatrixWorld(true);
          var invTail = new T.Matrix4().copy(last.bone.matrixWorld).invert();
          for (var ei = 1; ei <= 3; ei++) {
            var ez = last.z + (rearZ * 0.94 - last.z) * (ei / 3);
            var topY2 = profileTop(rig.topBins, ez / (k * sz));
            if (topY2 == null) continue;
            var wp = new T.Vector3(last.x || 0, topY2 * k * sy + dims.h * 0.012, ez);
            var localP = wp.clone().applyMatrix4(invTail);
            var anchor = new T.Object3D();
            anchor.position.copy(localP);
            last.bone.add(anchor);
            out.push({ bone: null, anchor: anchor, off: 0, z: ez, x: last.x || 0 });
          }
        }
      }
      rig.chain = out;
    })();
    if (u.inner) u.inner.visible = false;
    rootObj.add(wrap);
    u.rigged = rig;
    if (u._gearSlots) buildRigGear(rootObj, rig);
    updateRigGear(rootObj);
    buildRigDecor(rootObj, rig, plan, stage);
    return rig;
  }
  function buildRigGear(rootObj, rig) {
    var u = rootObj.userData, slots = u._gearSlots || {};
    var grp = new T.Group(), any = false;
    rig.gearSlots = {};
    for (var slot in slots) {
      if (!slots[slot] || !slots[slot].length) continue;
      var nm = MODEL_GEAR_NOMINAL[slot] || [0, 0, 0];
      var geo = merge(slots[slot]);
      geo.translate(-nm[0], -nm[1], -nm[2]);
      var sg = new T.Group();
      sg.add(new T.Mesh(geo, vcMat));
      sg.scale.setScalar(rig.gearScale);
      grp.add(sg);
      rig.gearSlots[slot] = sg;
      any = true;
    }
    if (any) { rootObj.add(grp); rig.gearRoot = grp; }
  }
  function updateRigGear(rootObj) {
    var u = rootObj.userData, rig = u.rigged;
    if (!rig || !rig.gearRoot) return;
    rootObj.updateMatrixWorld(true);
    var wrap = rig.wrap, dims = rig.dims, bl = rig.boneList, sg = rig.gearSlots;
    function bp(b) { if (!b) return null; var v = new T.Vector3(); b.getWorldPosition(v); wrap.worldToLocal(v); return v; }
    var head = bp(bl.head), spine = bp(bl.spine) || bp(bl.hips);
    var tail = bp(bl.tail), hr = bp(bl.handR), hl = bp(bl.handL);
    if (sg.headwear) {
      var hp = head || new T.Vector3(0, dims.h * 0.82, dims.d * 0.15);
      var hb = rig.headBoost || 1;
      sg.headwear.position.set(hp.x, hp.y + dims.h * 0.075 * hb, hp.z);
      sg.headwear.scale.setScalar(rig.gearScale * hb);
    }
    if (sg.back) {
      var sp = spine || new T.Vector3(0, dims.h * 0.55, 0);
      sg.back.position.set(sp.x, sp.y + dims.h * 0.05, sp.z - dims.d * 0.16);
    }
    if (sg.badge) {
      var sb = spine || new T.Vector3(0, dims.h * 0.55, 0);
      sg.badge.position.set(sb.x, sb.y + dims.h * 0.01, sb.z + dims.d * 0.15);
    }
    if (sg.weapon) {
      var wp = hr || new T.Vector3(dims.w * 0.45, dims.h * 0.45, dims.d * 0.12);
      sg.weapon.position.set(wp.x, wp.y, wp.z);
    }
    if (sg.handheld) {
      var hh = hl || new T.Vector3(-dims.w * 0.45, dims.h * 0.45, dims.d * 0.12);
      sg.handheld.position.set(hh.x, hh.y, hh.z);
    }
    if (sg.tail) {
      var tp = tail || new T.Vector3(0, dims.h * 0.45, -dims.d * 0.35);
      sg.tail.position.set(tp.x, tp.y, tp.z - dims.d * 0.04);
    }
  }
  /* ===== v150：真模型的成长阶段装甲/晶簇（挂骨骼位置，随动画走，不新增外部资源） =====
   * stage3 机甲：背脊青色中线 + 腕/踝四环；stage4 究极：再加从肩后沿背脊到尾的晶簇（青/黄交替）。
   * 头部、颈、胸、尾尖留白，给头饰/纹章/手持等装备挂点；装饰尺寸按模型包络缩放。 */
  function boneWrapPos(rig, b) {
    if (!b) return null;
    var v = new T.Vector3();
    b.getWorldPosition(v);
    rig.wrap.worldToLocal(v);
    return v;
  }
  function buildRigDecor(rootObj, rig, plan, stage) {
    if (!rig || stage < 3) return;
    var dims = rig.dims, grp = new T.Group();
    rootObj.add(grp);
    var dec = { root: grp, lineT: [0.12, 0.38, 0.64, 0.92], line: [], rings: [], crystals: [] };
    var lineGeo = merge([{ g: prim.box(1, 1, 1), c: 0x7fe0ff }]);
    var lw = Math.max(0.025, dims.w * 0.06), lh = Math.max(0.012, dims.h * 0.015);
    for (var i = 0; i < dec.lineT.length; i++) {
      var lm = new T.Mesh(lineGeo, vcMat);
      lm.scale.set(lw, lh, 0.1);
      grp.add(lm);
      dec.line.push(lm);
    }
    var ringBones = (rig.boneList && rig.boneList.rings) || [];
    ringBones.forEach(function (b) {
      var R = Math.max(0.06, dims.h * 0.075);
      var rg = merge([{ g: prim.torus(R, R * 0.18, 6, 16), c: 0x7fe0ff, r: [Math.PI / 2, 0, 0] }]);
      var rm = new T.Mesh(rg, vcMat);
      grp.add(rm);
      dec.rings.push({ mesh: rm, bone: b });
    });
    if (stage >= 4) {
      var cols = [0x7fe0ff, 0xffe066, 0x7fe0ff, 0xffe066, 0x7fe0ff];
      for (var ci = 0; ci < cols.length; ci++) {
        var cr = Math.max(0.03, dims.h * (0.046 - ci * 0.005));
        var ch = Math.max(0.12, dims.h * (0.20 - ci * 0.018));
        var cg = merge([{ g: prim.cone(cr, ch, 5), c: cols[ci] }]);
        var cm = new T.Mesh(cg, vcMat);
        cm.userData.crystalH = ch;
        grp.add(cm);
        dec.crystals.push(cm);
      }
    }
    rig.decor = dec;
    updateRigDecor(rootObj);
  }
  function updateRigDecor(rootObj) {
    var u = rootObj && rootObj.userData, rig = u && u.rigged;
    if (!rig || !rig.decor) return;
    var dec = rig.decor, ch = rig.chain || [];
    rootObj.updateMatrixWorld(true);
    var cps = [];
    for (var i = 0; i < ch.length; i++) {
      var v = boneWrapPos(rig, ch[i].bone || ch[i].anchor);
      if (!v) continue;
      v.y += ch[i].off || 0;
      cps.push(v);
    }
    function at(t) {
      if (!cps.length) return null;
      if (cps.length === 1) return cps[0].clone();
      var f = clamp(t, 0, 1) * (cps.length - 1);
      var a = Math.floor(f), r = f - a, bi = Math.min(cps.length - 1, a + 1);
      return cps[a].clone().lerp(cps[bi], r);
    }
    var li, lp, ri, rb, rv, ci, cp, cm, zAxis = new T.Vector3(0, 0, 1);
    for (li = 0; li < dec.line.length; li++) {
      var t0 = dec.lineT[li];
      lp = at(t0);
      if (!lp) { dec.line[li].visible = false; continue; }
      dec.line[li].visible = true;
      dec.line[li].position.copy(lp);
      /* 沿背脊切线拉长并转向，四段连成一条连续青线（不是四个点） */
      var tA = li ? (dec.lineT[li - 1] + t0) / 2 : Math.max(0, t0 - 0.08);
      var tB = li < dec.line.length - 1 ? (t0 + dec.lineT[li + 1]) / 2 : Math.min(1, t0 + 0.08);
      var pA = at(tA), pB = at(tB);
      if (pA && pB) {
        var tg = pB.clone().sub(pA), tl = tg.length();
        if (tl > 1e-4) {
          dec.line[li].quaternion.setFromUnitVectors(zAxis, tg.multiplyScalar(1 / tl));
          dec.line[li].scale.z = tl * 1.12;
        }
      }
    }
    for (ri = 0; ri < dec.rings.length; ri++) {
      rb = dec.rings[ri].bone;
      rv = rb ? boneWrapPos(rig, rb) : null;
      if (!rv) { dec.rings[ri].mesh.visible = false; continue; }
      dec.rings[ri].mesh.visible = true;
      dec.rings[ri].mesh.position.copy(rv);
    }
    for (ci = 0; ci < dec.crystals.length; ci++) {
      cp = at(0.16 + ci * (0.78 / Math.max(1, dec.crystals.length - 1)));
      if (!cp) { dec.crystals[ci].visible = false; continue; }
      cm = dec.crystals[ci];
      cm.visible = true;
      cm.position.set(cp.x, cp.y + (cm.userData.crystalH || 0.2) * 0.42, cp.z);
    }
  }
  function upgradeDino(rootObj, plan, opts, gltf, pal) {
    var u = rootObj && rootObj.userData;
    if (!u || u._disposed || u.rigged || u.rigFailed) return;
    try { makeRig(rootObj, plan, opts, gltf, pal || paletteFor(plan, opts.seed, opts.hue)); }
    catch (e) { u.rigFailed = true; }
  }
  function queueModelUpgrade(rootObj, plan, opts, pal) {
    if (modelTpl[plan]) { upgradeDino(rootObj, plan, opts, modelTpl[plan], pal); return; }
    loadDinoModel(plan).then(function (gltf) {
      upgradeDino(rootObj, plan, opts, gltf, pal);
    }).catch(function () { /* 加载失败保留程序化模型 */ });
  }
  function playRigClip(rig, name, once, speed) {
    var act = rig.actions[name] || (name === "run" ? rig.actions.walk : null) || (name === "jump" ? rig.actions.attack : null) || rig.actions.idle;
    if (!act) return false;
    if (!once && rig.current === name && rig.currentAction === act && !rig.oneShot) return true;
    if (rig.currentAction && rig.currentAction !== act) { try { rig.currentAction.fadeOut(0.16); } catch (e) {} }
    act.reset();
    act.setEffectiveTimeScale(speed || 1);
    if (once) { act.setLoop(T.LoopOnce, 1); act.clampWhenFinished = true; }
    else { act.setLoop(T.LoopRepeat, Infinity); act.clampWhenFinished = false; }
    act.fadeIn(0.16).play();
    rig.current = name; rig.currentAction = act;
    return true;
  }
  G3D.playAnim = function (rootObj, name, opts) {
    var u = rootObj && rootObj.userData;
    if (!u || !u.rigged || u.tired) return false;
    var rig = u.rigged;
    var act = rig.actions[name] || (name === "attack" ? rig.actions.jump : null) || rig.actions.attack || rig.actions.jump;
    if (!act) return false;
    var dur = (act.getClip && act.getClip().duration) || 1;
    var ts = (opts && opts.timeScale) || 1;
    playRigClip(rig, name, true, ts);
    rig.oneShot = { until: rig.animTime + dur / ts };
    return true;
  };
  G3D.modelStats = function () {
    return { available: canUseModels(), loaded: Object.keys(modelTpl), pending: Object.keys(modelPending), failed: Object.keys(modelBroken), defs: Object.keys(MODEL_DEF) };
  };
  G3D.modelForPlan = function (plan) { return MODEL_DEF[plan] ? MODEL_DIR + MODEL_DEF[plan].file : null; };
  /* v150：只读包围尺寸（已含 root.scale 和阶段体型），供小岛/大吃小算标签高度、遭遇半径用；
   * 真模型返回 rig.dims×scale，程序化模型用 inner 的 Box3；不修改任何状态。 */
  G3D.rigDims = function (rootObj) {
    var u = rootObj && rootObj.userData;
    if (!u) return null;
    if (u.rigged && u.rigged.dims) {
      var dm = u.rigged.dims, sc = rootObj.scale || { x: 1, y: 1, z: 1 };
      return {
        w: dm.w * Math.abs(sc.x), h: dm.h * Math.abs(sc.y), d: dm.d * Math.abs(sc.z),
        scale: Math.abs(sc.y) || 1, plan: u.plan || null, stage: u.stage, rigged: true
      };
    }
    if (u.inner && T && T.Box3) {
      try {
        rootObj.updateMatrixWorld(true);
        var box = new T.Box3().setFromObject(u.inner);
        var sz = box.getSize(new T.Vector3());
        return {
          w: sz.x, h: sz.y, d: sz.z, scale: rootObj.scale ? rootObj.scale.y : 1,
          plan: u.plan || null, stage: u.stage, rigged: false
        };
      } catch (e) {}
    }
    return null;
  };

  G3D.dino = function (plan, opts) {
    opts = opts || {};
    var pal = opts.pal || paletteFor(plan, opts.seed, opts.hue);
    var s = opts.scale || 1;
    var stage = opts.stage == null ? 2 : opts.stage;
    if (stage === 0) return buildEgg(pal, s);
    var P = opts.p || {}, F = opts.flags || {};
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter");
    var isSaur = plan === "saur";
    var speciesScale = clamp(P.s || 1, 0.78, 1.18);
    var legScale = clamp(P.leg || 1, 0.82, 1.15);
    var headScaleP = clamp(P.head || 1, 0.75, 1.38);
    var tailScaleP = clamp(P.tail || 1, 0.7, 1.45);
    var armP = P.arm == null ? 1 : clamp(P.arm, 0.4, 1.4);
    var neckLenP = clamp(P.neckLen || 1, 0.75, 1.55);
    var root = new T.Group();
    var inner = new T.Group();
    root.add(inner);

    var bodyC = pal.body, bellyC = pal.belly, accC = pal.accent, hornC = pal.horn;
    var darkC = mixHex(accC, 0x24160f, 0.55);
    var clawC = mixHex(hornC, 0xffffff, 0.3);
    var blushC = mixHex(bellyC, 0xef8f93, 0.5);

    // 影子（椭圆软影）
    var sh = new T.Mesh(prim.circle(0.66, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.0, 1.18, 1);
    sh.position.y = 0.03;
    root.add(sh);

    var headY = isSaur ? (1.5 + 0.5 * neckLenP) : 1.6;
    var headZ = isSaur ? (0.84 + 0.1 * neckLenP) : 0.84;
    var headR = 0.38;

    /* ---------- 躯干（圆润黏土体积：胸 + 腰臀 + 软肚皮） ---------- */
    var bp = [];
    bp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 1.04, 0.02], s: [0.53, 0.47, 0.82] });
    bp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 1.1, 0.38], s: [0.47, 0.43, 0.5] });
    bp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 1.01, -0.42], s: [0.46, 0.42, 0.48] });
    bp.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.97, 0.24], s: [0.44, 0.37, 0.62] });

    // 脖子：身体到头圆滑过渡；蜥脚类三段长颈，长度读物种参数 neckLen
    if (isSaur) {
      var ny0 = 1.2, nz0 = 0.42, ny1 = headY - 0.06, nz1 = headZ - 0.12;
      var prevN = [0, ny0, nz0];
      for (var nk = 1; nk <= 3; nk++) {
        var nf = nk / 3;
        var cy = ny0 + (ny1 - ny0) * nf, cz = nz0 + (nz1 - nz0) * nf + 0.04 * Math.sin(nf * Math.PI);
        addSeg(bp, prevN[0], prevN[1], prevN[2], 0, cy, cz, 0.33 - 0.05 * (nk - 1), 0.29 - 0.05 * nk, bodyC, 10);
        prevN = [0, cy, cz];
      }
    } else {
      addSeg(bp, 0, 1.16, 0.44, 0, headY - 0.12, headZ - 0.16, 0.32, 0.22, bodyC, 10);
      addSeg(bp, 0, headY - 0.16, headZ - 0.2, 0, headY - 0.04, headZ - 0.08, 0.22, 0.2, bodyC, 10);
    }

    // 各 plan + flags 的身体专属件（同骨架不同物种不再一样）
    if (plan === "steg") {
      var platesN = Math.max(2, Math.min(7, F.plates || 5));
      var pStyle = F.plateStyle || 0;
      for (var pi = 0; pi < platesN; pi++) {
        var pf = platesN === 1 ? 0.5 : pi / (platesN - 1);
        var pz = 0.48 - pf * 1.24;
        var pbig = (pi % 2 === 0);
        if (pStyle === 1) {
          bp.push({ g: prim.oct(pbig ? 0.26 : 0.21, 0), c: accC, p: [0, 1.56 + (pbig ? 0.03 : 0), pz], s: [0.3, 1.15, 0.72], r: [0, 0, 0] });
        } else {
          bp.push({ g: prim.cone(pbig ? 0.24 : 0.19, pStyle === 2 ? (pbig ? 0.58 : 0.46) : (pbig ? 0.5 : 0.4), 4), c: accC, p: [0, 1.44 + (pbig ? 0.06 : 0.02), pz], s: [0.28, 1, 1] });
        }
      }
    } else if (plan === "spin") {
      var sailP = clamp(P.sail || 1, 0.5, 1.2);
      bp.push({ g: prim.sph(1, 12, 8), c: accC, p: [0, 1.06 + 0.58 * sailP, -0.05], s: [0.07, 0.62 * sailP, 0.58] });
      for (var si = 0; si < 4; si++) {
        var shh = (0.5 + (si === 1 || si === 2 ? 0.16 : 0)) * sailP;
        bp.push({ g: prim.cone(0.05, shh, 4), c: darkC, p: [0, 1.12 + shh * 0.6, 0.24 - si * 0.18], s: [0.6, 1, 1] });
      }
    } else if (plan === "anky") {
      var spikesN = (F.spikes != null ? F.spikes : 2);
      for (var ai = 0; ai < 3; ai++) {
        var az = 0.3 - ai * 0.32;
        bp.push({ g: prim.sph(1, 10, 6), c: accC, p: [0, 1.36, az], s: [0.43, 0.16, 0.26] });
        if (ai < Math.min(3, spikesN)) {
          for (var sd = -1; sd <= 1; sd += 2) {
            bp.push({ g: prim.cone(0.07, 0.22, 4), c: hornC, p: [sd * 0.42, 1.24, az], r: [0, 0, sd * -1.15] });
          }
        }
      }
      for (var ai2 = 0; ai2 < 3; ai2++) {
        bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 1.14 + ai2 * 0.04, 0.28 - ai2 * 0.24], s: [0.3, 0.12, 0.2] });
      }
    } else if (plan === "ther") {
      if (F.spikes) {
        for (var ti = 0; ti < 5; ti++) {
          bp.push({ g: prim.cone(0.075, 0.2 + (ti === 1 || ti === 2 ? 0.06 : 0), 4), c: accC, p: [0, 1.48 - ti * 0.012, 0.3 - ti * 0.22] });
        }
      }
    } else if (plan === "rapt") {
      var rapFeather = !!F.feather;
      for (var ri = 0; ri < (rapFeather ? 4 : 2); ri++) {
        bp.push({ g: prim.cone(0.06, rapFeather ? 0.26 : 0.16, 4), c: accC, p: [0, 1.47 - ri * 0.015, 0.28 - ri * 0.2], r: [-0.45, 0, 0] });
      }
    } else if (plan === "cera") {
      for (var ci = 0; ci < 3; ci++) {
        bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 1.42, 0.2 - ci * 0.24], s: [0.16, 0.1, 0.16] });
      }
    }

    // 双足前肢
    if (biped && plan !== "pter") {
      var armL = (plan === "rapt" ? 0.5 : (plan === "ther" ? 0.32 : 0.4)) * (0.7 + 0.3 * armP);
      if (F.claw) armL *= 1.25;
      for (var as = -1; as <= 1; as += 2) {
        var sx0 = as * 0.38, sy0 = 1.14, sz0 = 0.42;
        var ex = as * (0.44 + armL * 0.18), ey = sy0 - armL * 0.42, ez = sz0 + armL * 0.4;
        addSeg(bp, sx0, sy0, sz0, ex, ey, ez, 0.085, 0.07, bodyC, 7);
        bp.push({ g: prim.sph(0.075, 7, 5), c: bodyC, p: [ex, ey, ez] });
        bp.push({ g: prim.cone(0.035, 0.1, 4), c: clawC, p: [ex + as * 0.02, ey - 0.04, ez + 0.09], r: [Math.PI / 2, 0, 0] });
        bp.push({ g: prim.cone(0.03, 0.085, 4), c: clawC, p: [ex + as * 0.06, ey - 0.03, ez + 0.08], r: [Math.PI / 2, 0, 0.4 * as] });
        if (stage >= 3) bp.push({ g: prim.cyl(0.09, 0.095, 0.06, 9), c: 0x7fe0ff, p: [ex, ey + 0.02, ez - 0.01], r: [0.6, 0, 0] });
      }
    }

    // 机甲（stage3）：贴背曲线的中线青条 + 腕踝四环；头/颈/胸/尾留白给装备（与 2D 立绘约定一致）
    if (stage >= 3) {
      for (var sl = 0; sl < 5; sl++) {
        var sfz = 0.42 - sl * 0.23;
        var top = 1.04 + 0.47 * Math.sqrt(Math.max(0.06, 1 - Math.pow((sfz - 0.02) / 0.82, 2)));
        bp.push({ g: prim.box(0.065, 0.035, 0.25), c: 0x7fe0ff, p: [0, top + 0.008, sfz], r: [0.03, 0, 0] });
      }
    }
    if (stage >= 4) {
      var crys = [
        { z: 0.32, h: 0.46, r: 0.1, c: 0x7fe0ff },
        { z: 0.05, h: 0.42, r: 0.09, c: 0xffe066 },
        { z: -0.24, h: 0.36, r: 0.085, c: 0x7fe0ff },
        { z: -0.54, h: 0.3, r: 0.075, c: 0xffe066 }
      ];
      for (var ck = 0; ck < crys.length; ck++) {
        bp.push({ g: prim.cone(crys[ck].r, crys[ck].h, 5), c: crys[ck].c, p: [0, 1.38 + crys[ck].h * 0.45, crys[ck].z] });
      }
    }

    /* ---------- 装备：7 槽圆润简模，合进已有分组几何（不增 draw call，动画自动带上） ---------- */
    var gearList = [], gBody = [], gHead = [], gTail = [], gearSlots = {}, auraHex = null;
    if (opts.equip && GLOBAL.DATA && GLOBAL.DATA.gearById) {
      var slotOrder = ["weapon", "back", "badge", "handheld", "headwear", "tail", "aura"];
      for (var gi = 0; gi < slotOrder.length; gi++) {
        var gslot = slotOrder[gi], gid = opts.equip[gslot];
        if (!gid) continue;
        var item = GLOBAL.DATA.gearById(gid);
        if (item) gearList.push({ slot: gslot, item: item, tier: item.tier || 1 });
      }
    }
    for (var gj = 0; gj < gearList.length; gj++) {
      var gg = gearList[gj], slot = gg.slot, tier = gg.tier;
      var baseC = new T.Color(gg.item.color || "#9aa7c7").getHex();
      var glowC = new T.Color(gg.item.glow || gg.item.color || "#ffd86a").getHex();
      var steelC = mixHex("#cfd8e6", baseC, 0.28);
      var __s0 = gHead.length, __s1 = gTail.length, __s2 = gBody.length;
      if (slot === "headwear") {
        gHead.push({ g: prim.cyl(0.29, 0.31, 0.09, 14), c: steelC, p: [0, 0.3, -0.02], r: [0.06, 0, 0] });
        var tips = tier >= 4 ? 5 : (tier >= 2 ? 3 : 1);
        for (var k = 0; k < tips; k++) {
          var ang = tips === 1 ? 0 : (-0.85 + 1.7 * k / (tips - 1));
          gHead.push({ g: prim.cone(0.05, 0.14 + tier * 0.022, 5), c: glowC, p: [Math.sin(ang) * 0.25, 0.4 + (tier >= 3 ? 0.02 : 0), 0.14 + Math.cos(ang) * 0.1] });
        }
        if (tier >= 2) gHead.push({ g: prim.oct(0.07 + 0.012 * tier), c: glowC, p: [0, 0.37, 0.21] });
        if (tier >= 4) {
          gHead.push({ g: prim.cone(0.08, 0.24, 5), c: baseC, p: [0.34, 0.36, -0.02], r: [0, 0, -0.65] });
          gHead.push({ g: prim.cone(0.08, 0.24, 5), c: baseC, p: [-0.34, 0.36, -0.02], r: [0, 0, 0.65] });
        }
        if (tier >= 5) gHead.push({ g: prim.torus(0.23, 0.025, 6, 16), c: glowC, p: [0, 0.6, -0.02], r: [Math.PI / 2, 0, 0] });
      } else if (slot === "back") {
        /* v148b：背饰整体外移 0.14 / 上移 0.04，不再被臀部球体埋住（审美官采样 54% 在体内） */
        if (tier <= 1) {
          gBody.push({ g: prim.sph(1, 10, 8), c: baseC, p: [0, 1.32, -0.9], s: [0.23, 0.27, 0.16] });
          gBody.push({ g: prim.torus(0.11, 0.022, 5, 12), c: steelC, p: [0, 1.51, -0.9], r: [Math.PI / 2, 0, 0] });
        } else {
          gBody.push({ g: prim.sph(1, 12, 8), c: baseC, p: [0, 1.04, -0.94], s: [0.36, 0.4, 0.05], r: [0.16, 0, 0] });
          gBody.push({ g: prim.sph(1, 8, 6), c: glowC, p: [0, 1.38, -0.9], s: [0.2, 0.055, 0.08] });
          if (tier >= 3) {
            var wspan = 0.9 + 0.18 * (tier - 3);
            for (var ws = -1; ws <= 1; ws += 2) {
              gBody.push({ g: prim.sph(1, 10, 6), c: baseC, p: [ws * 0.46, 1.4, -0.56], s: [0.34 * wspan, 0.05, 0.2], r: [0.1, ws * -0.4, ws * 0.35] });
              gBody.push({ g: prim.cone(0.06, 0.28, 5), c: glowC, p: [ws * 0.75, 1.56, -0.74], r: [0, 0, ws * -0.55] });
            }
          }
        }
      } else if (slot === "weapon") {
        var wx = 0.55, wy = 1.14, wz = 0.42;
        gBody.push({ g: prim.cyl(0.035, 0.042, 0.26, 7), c: 0x6b4a2f, p: [wx, wy, wz], r: [0.2, 0, -0.18] });
        gBody.push({ g: prim.sph(1, 9, 6), c: steelC, p: [wx - 0.03, wy + 0.15, wz + 0.04], s: [0.15, 0.04, 0.055], r: [0.2, 0, -0.18] });
        gBody.push({ g: prim.sph(1, 9, 7), c: steelC, p: [wx - 0.1, wy + 0.43 + 0.03 * tier, wz + 0.12], s: [0.06, 0.3 + 0.03 * tier, 0.035], r: [0.2, 0, -0.18] });
        gBody.push({ g: prim.cone(0.055, 0.16, 5), c: glowC, p: [wx - 0.16, wy + 0.78 + 0.06 * tier, wz + 0.2], r: [0.2, 0, -0.18] });
        if (tier >= 3) gBody.push({ g: prim.oct(0.07), c: glowC, p: [wx - 0.02, wy + 0.15, wz + 0.05] });
      } else if (slot === "handheld") {
        var hx = -0.52, hy = 1.06, hz = 0.44;
        gBody.push({ g: prim.sph(0.15 + 0.012 * tier, 11, 9), c: baseC, p: [hx, hy, hz] });
        gBody.push({ g: prim.torus(0.17 + 0.012 * tier, 0.022, 6, 14), c: glowC, p: [hx, hy, hz], r: [0.5, 0.35, 0] });
        gBody.push({ g: prim.sph(0.04, 6, 5), c: 0xffffff, p: [hx - 0.04, hy + 0.06, hz + 0.1] });
      } else if (slot === "badge") {
        gBody.push({ g: prim.torus(0.155 + 0.01 * tier, 0.02, 6, 16), c: steelC, p: [0, 1.1, 0.92], s: [0.9, 1.1, 0.5] });
        gBody.push({ g: prim.oct(0.13 + 0.01 * tier), c: baseC, p: [0, 1.1, 0.92], s: [0.85, 1.1, 0.35] });
        gBody.push({ g: prim.oct(0.075 + 0.008 * tier), c: glowC, p: [0, 1.1, 0.98], s: [0.8, 1, 0.3] });
      } else if (slot === "tail") {
        var tz = -0.34;
        gTail.push({ g: prim.torus(0.25, 0.05, 6, 14), c: baseC, p: [0, 0.02, tz] });
        gTail.push({ g: prim.sph(0.075, 7, 6), c: glowC, p: [0, -0.29, tz] });
        if (tier >= 3) gTail.push({ g: prim.cone(0.08, 0.28, 5), c: glowC, p: [0, 0.26, tz], r: [0.2, 0, 0] });
      } else if (slot === "aura") {
        auraHex = glowC;
      }
      gearSlots[slot] = slot === "headwear" ? gHead.slice(__s0) : (slot === "tail" ? gTail.slice(__s1) : (slot === "aura" ? [] : gBody.slice(__s2)));
    }
    for (var bi = 0; bi < gBody.length; bi++) bp.push(gBody[bi]);
    var bodyMesh = new T.Mesh(merge(bp), vcMat);
    inner.add(bodyMesh);

    /* ---------- 头部（本地坐标：原点=头心，+z 朝前） ---------- */
    var hp = [];
    hp.push({ g: prim.sph(headR, 14, 11), c: bodyC, s: [1.02, 0.94, 1.04] });
    var snoutLen = plan === "spin" ? 0.46 : (plan === "pter" ? 0.42 : (plan === "rapt" ? 0.38 : 0.34));
    var snoutW = plan === "spin" ? 0.21 : (plan === "ther" ? 0.29 : 0.25);
    var snoutZ = 0.32 + snoutLen * 0.22;
    hp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.08, snoutZ + 0.06], s: [snoutW, 0.2, snoutLen * 0.62] });
    hp.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, -0.25, snoutZ + 0.04], s: [snoutW * 0.82, 0.085, snoutLen * 0.5] });
    hp.push({ g: prim.box(snoutW * 1.95, 0.06, snoutLen * 0.9), c: 0x3a2420, p: [0, -0.185, snoutZ + 0.05] });
    hp.push({ g: prim.sph(0.021, 6, 4), c: 0x2a1a16, p: [0.07, -0.015, snoutZ + snoutLen * 0.38] });
    hp.push({ g: prim.sph(0.021, 6, 4), c: 0x2a1a16, p: [-0.07, -0.015, snoutZ + snoutLen * 0.38] });
    // 大眼睛（眼白 + 瞳孔 + 高光 + 小腮红）
    for (var es = -1; es <= 1; es += 2) {
      hp.push({ g: prim.sph(0.095, 10, 8), c: 0xffffff, p: [es * 0.2, 0.09, 0.32], s: [0.72, 1, 0.6] });
      hp.push({ g: prim.sph(0.06, 9, 7), c: 0x1a1418, p: [es * 0.195, 0.085, 0.365], s: [0.8, 1, 0.55] });
      hp.push({ g: prim.sph(0.022, 6, 5), c: 0xffffff, p: [es * 0.18, 0.115, 0.39] });
      hp.push({ g: prim.sph(0.05, 7, 5), c: blushC, p: [es * 0.295, -0.03, 0.23], s: [0.8, 0.55, 0.35] });
    }
    var carn = (plan === "ther" || plan === "rapt" || plan === "spin");
    if (carn) {
      /* v148b：牙按吻宽/吻长比例摆在口缝外侧，不再埋进下颌或飘在吻外（审美官采样） */
      var teethZ = [0.30, 0.48];
      for (var tsd = -1; tsd <= 1; tsd += 2) {
        for (var tk = 0; tk < 2; tk++) {
          hp.push({ g: prim.cone(0.032, 0.09, 4), c: 0xfff8e8, p: [tsd * snoutW * (tk ? 0.58 : 0.28), -0.2, snoutZ + snoutLen * teethZ[tk]], r: [Math.PI, 0, 0] });
        }
      }
      hp.push({ g: prim.cone(0.03, 0.085, 4), c: 0xfff8e8, p: [0.05, -0.2, snoutZ + snoutLen * 0.55], r: [Math.PI, 0, 0] });
      hp.push({ g: prim.cone(0.03, 0.085, 4), c: 0xfff8e8, p: [-0.05, -0.2, snoutZ + snoutLen * 0.55], r: [Math.PI, 0, 0] });
    }
    if (plan === "cera") {
      var frill = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
      var hornsN = (F.horns != null ? F.horns : 3);
      if (frill >= 0.45) {
        hp.push({ g: prim.cyl(0.53 * frill, 0.53 * frill, 0.1, 14), c: accC, p: [0, 0.08, -0.26], r: [Math.PI / 2, 0, 0] });
        for (var fi = 0; fi < 5; fi++) {
          var fa = 0.5 + fi * 0.55;
          hp.push({ g: prim.sph(0.065, 7, 5), c: hornC, p: [Math.cos(fa) * 0.47 * frill, 0.08 + Math.sin(fa) * 0.47 * frill, -0.3] });
        }
      } else {
        hp.push({ g: prim.sph(0.4, 12, 9), c: accC, p: [0, 0.2, -0.02], s: [1.0, 0.78, 1.05] });
      }
      if (hornsN >= 2) {
        hp.push({ g: prim.cone(0.075, 0.4, 5), c: hornC, p: [0.2, 0.3, 0.2], r: [-0.45, 0, -0.28] });
        hp.push({ g: prim.cone(0.075, 0.4, 5), c: hornC, p: [-0.2, 0.3, 0.2], r: [-0.45, 0, 0.28] });
      }
      if (hornsN >= 1) {
        hp.push({ g: prim.cone(hornsN >= 3 ? 0.065 : 0.05, hornsN >= 3 ? 0.24 : 0.16, 5), c: hornC, p: [0, 0.03, 0.58], r: [0.35, 0, 0] });
      }
      hp.push({ g: prim.cone(0.1, 0.24, 5), c: hornC, p: [0, -0.14, 0.64], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "ther") {
      if (F.brow) {
        hp.push({ g: prim.cone(0.07, 0.22, 4), c: accC, p: [0.2, 0.3, 0.22], r: [-0.5, 0, -0.3] });
        hp.push({ g: prim.cone(0.07, 0.22, 4), c: accC, p: [-0.2, 0.3, 0.22], r: [-0.5, 0, 0.3] });
      }
      if (F.crest) {
        hp.push({ g: prim.cone(0.14, 0.3, 5), c: accC, p: [0.13, 0.34, 0.14], s: [0.3, 1, 1.1] });
        hp.push({ g: prim.cone(0.14, 0.3, 5), c: accC, p: [-0.13, 0.34, 0.14], s: [0.3, 1, 1.1] });
      }
      if (F.horn) hp.push({ g: prim.cone(0.07, 0.2, 5), c: hornC, p: [0, 0.04, 0.57], r: [0.35, 0, 0] });
    } else if (plan === "rapt") {
      if (F.feather || F.crest) {
        hp.push({ g: prim.cone(0.065, 0.3, 4), c: accC, p: [0, 0.33, -0.1], r: [-1.0, 0, 0] });
        hp.push({ g: prim.cone(0.055, 0.26, 4), c: accC, p: [0.12, 0.29, -0.13], r: [-1.0, 0, -0.3] });
        hp.push({ g: prim.cone(0.055, 0.26, 4), c: accC, p: [-0.12, 0.29, -0.13], r: [-1.0, 0, 0.3] });
      } else {
        hp.push({ g: prim.cone(0.05, 0.18, 4), c: accC, p: [0, 0.34, -0.08], r: [-0.9, 0, 0] });
      }
    } else if (plan === "pter") {
      hp.push({ g: prim.cone(0.1, 0.46, 6), c: hornC, p: [0, -0.1, 0.65], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.075, 0.34, 6), c: hornC, p: [0, -0.21, 0.58], r: [Math.PI / 2, 0, 0] });
      if (F.crest) {
        hp.push({ g: prim.cone(0.09 + 0.02 * F.crest, 0.32 + 0.08 * F.crest, 5), c: accC, p: [0, 0.32, -0.18], r: [-1.1, 0, 0] });
      }
    } else if (plan === "anky") {
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: hornC, p: [0.26, 0.18, -0.02], r: [0, 0, -0.9] });
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: hornC, p: [-0.26, 0.18, -0.02], r: [0, 0, 0.9] });
      hp.push({ g: prim.cone(0.09, 0.2, 5), c: hornC, p: [0, -0.15, 0.62], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      hp.push({ g: prim.cone(0.09, 0.2, 5), c: hornC, p: [0, -0.15, 0.62], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "spin") {
      hp.push({ g: prim.cone(0.05, 0.22, 4), c: accC, p: [0, 0.32, -0.08], r: [-0.8, 0, 0] });
    } else if (plan === "saur" && F.crest) {
      hp.push({ g: prim.sph(0.36, 10, 8), c: accC, p: [0, 0.3, -0.04], s: [0.55, 0.42, 0.8] });
    }
    for (var hi = 0; hi < gHead.length; hi++) hp.push(gHead[hi]);
    var headMesh = new T.Mesh(merge(hp), vcMat);
    headMesh.position.set(0, headY, headZ);
    var hs = (isSaur ? 0.86 : 1) * headScaleP;
    if (stage === 1) hs *= 1.24;
    headMesh.scale.setScalar(hs);
    inner.add(headMesh);

    /* ---------- 尾巴（三段上翘，长尾读物种参数） ---------- */
    var tailLen = (isSaur ? 1.75 : (plan === "anky" ? 1.22 : (plan === "pter" ? 0.85 : 1.35))) * tailScaleP;
    var tp = [];
    var prev = [0, 0, 0];
    var rad = [0.27, 0.19, 0.12, 0.045];
    for (var sj = 0; sj < 3; sj++) {
      var fr = (sj + 1) / 3;
      var nz = -tailLen * fr;
      var nyy = 0.02 + 0.16 * fr * fr;
      addSeg(tp, prev[0], prev[1], prev[2], 0, nyy, nz, rad[sj], rad[sj + 1], bodyC, 9);
      prev = [0, nyy, nz];
    }
    tp.push({ g: prim.sph(0.07, 8, 6), c: accC, p: [0, prev[1], prev[2] - 0.02] });
    if (plan === "anky") {
      if (F.club) {
        tp.push({ g: prim.sph(0.28, 10, 8), c: accC, p: [0, prev[1], prev[2] - 0.06] });
        for (var ak = 0; ak < 4; ak++) {
          var aa = ak * Math.PI / 2 + 0.6;
          tp.push({ g: prim.cone(0.055, 0.2, 4), c: hornC, p: [Math.cos(aa) * 0.24, prev[1] + Math.sin(aa) * 0.24, prev[2] - 0.06], r: [0, 0, -aa + Math.PI / 2] });
        }
      }
    } else if (plan === "steg") {
      for (var sk = 0; sk < 4; sk++) {
        var sf = 0.32 + sk * 0.17;
        tp.push({ g: prim.cone(0.14 - sk * 0.02, 0.3 - sk * 0.04, 4), c: accC, p: [0, 0.02 + 0.16 * sf * sf + 0.14, -tailLen * sf], s: [0.3, 1, 1] });
      }
    } else if (plan === "ther" || plan === "rapt" || plan === "spin") {
      if (F.spikes || F.feather) {
        for (var tk2 = 0; tk2 < 3; tk2++) {
          var tf = 0.28 + tk2 * 0.2;
          tp.push({ g: prim.cone(0.055, 0.16, 4), c: accC, p: [0, 0.02 + 0.16 * tf * tf + 0.13, -tailLen * tf] });
        }
      }
    } else if (plan === "saur") {
      for (var ssk = 0; ssk < 3; ssk++) {
        var ssf = 0.3 + ssk * 0.2;
        tp.push({ g: prim.cone(0.05, 0.13, 4), c: accC, p: [0, 0.03 + 0.16 * ssf * ssf + 0.12, -tailLen * ssf] });
      }
    }
    if (stage >= 4) {
      var tz1 = prev[2] + 0.32, tz2 = prev[2] + 0.62;
      tp.push({ g: prim.cone(0.075, 0.3, 5), c: 0x7fe0ff, p: [0, 0.02 + 0.16 * Math.pow(tz1 / tailLen, 2) + 0.07, tz1] });
      tp.push({ g: prim.cone(0.065, 0.24, 5), c: 0xffe066, p: [0, 0.02 + 0.16 * Math.pow(tz2 / tailLen, 2) + 0.08, tz2] });
    }
    for (var tg = 0; tg < gTail.length; tg++) tp.push(gTail[tg]);
    var tailGroup = new T.Group();
    tailGroup.position.set(0, 1.01, -0.62);
    if (stage === 1) tailGroup.scale.setScalar(0.72);
    tailGroup.add(new T.Mesh(merge(tp), vcMat));
    inner.add(tailGroup);

    /* ---------- 腿（大腿 + 小腿 + 脚掌 + 三只爪；腿高读物种参数） ---------- */
    var legPos, legGeo;
    if (biped) {
      var legParts = [
        { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.18, 0.02], s: [0.17, 0.27, 0.22] },
        { g: prim.cyl(0.085, 0.12, 0.38, 9), c: bodyC, p: [0, -0.5, 0.03] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.73, 0.11], s: [0.145, 0.08, 0.24] },
        { g: prim.cone(0.042, 0.14, 5), c: clawC, p: [0, -0.76, 0.32], r: [Math.PI / 2, 0, 0] },
        { g: prim.cone(0.038, 0.13, 5), c: clawC, p: [0.09, -0.76, 0.28], r: [Math.PI / 2, 0, 0.3] },
        { g: prim.cone(0.038, 0.13, 5), c: clawC, p: [-0.09, -0.76, 0.28], r: [Math.PI / 2, 0, -0.3] }
      ];
      if (stage >= 3) legParts.push({ g: prim.cyl(0.135, 0.145, 0.07, 10), c: 0x7fe0ff, p: [0, -0.5, 0.03] });
      legGeo = merge(legParts);
      legPos = [[0.3, 0.81, -0.1], [-0.3, 0.81, -0.1]];
    } else {
      var qParts = [
        { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.15, 0], s: [0.18, 0.23, 0.21] },
        { g: prim.cyl(0.12, 0.14, 0.36, 9), c: bodyC, p: [0, -0.45, 0] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.67, 0.05], s: [0.17, 0.09, 0.23] },
        { g: prim.cone(0.045, 0.12, 5), c: clawC, p: [0, -0.69, 0.28], r: [Math.PI / 2, 0, 0] },
        { g: prim.cone(0.04, 0.11, 5), c: clawC, p: [0.105, -0.69, 0.24], r: [Math.PI / 2, 0, 0.3] },
        { g: prim.cone(0.04, 0.11, 5), c: clawC, p: [-0.105, -0.69, 0.24], r: [Math.PI / 2, 0, -0.3] }
      ];
      if (stage >= 3) qParts.push({ g: prim.cyl(0.14, 0.15, 0.07, 10), c: 0x7fe0ff, p: [0, -0.45, 0] });
      legGeo = merge(qParts);
      legPos = [[0.32, 0.77, 0.44], [-0.32, 0.77, 0.44], [0.32, 0.77, -0.44], [-0.32, 0.77, -0.44]];
    }
    var legs = legPos.map(function (p) {
      var lg = new T.Mesh(legGeo, vcMat);
      lg.position.set(p[0], p[1] * legScale, p[2]);
      lg.scale.y = legScale;
      inner.add(lg);
      return lg;
    });

    /* ---------- 翼龙翅膀（独立拍动；翼展读物种 wing 参数） ---------- */
    var wings = [];
    if (plan === "pter") {
      var wingSpan = clamp(P.wing || 1, 0.78, 1.35);
      var wingGeo = merge([
        { g: prim.cyl(0.045, 0.065, 0.95, 7), c: bodyC, p: [0.44, 0.12, 0], r: [0, 0, -1.35] },
        { g: prim.sph(1, 10, 6), c: accC, p: [0.5, 0.02, -0.16], s: [0.38, 0.025, 0.28], r: [0.05, 0.25, 0.08] },
        { g: prim.sph(1, 10, 6), c: accC, p: [0.82, 0.1, -0.3], s: [0.27, 0.022, 0.2], r: [0.05, 0.55, 0.16] },
        { g: prim.sph(1, 9, 5), c: bellyC, p: [0.9, 0.18, -0.46], s: [0.18, 0.02, 0.13], r: [0.05, 0.8, 0.22] }
      ]);
      var wr = new T.Mesh(wingGeo, vcMat), wl = new T.Mesh(wingGeo, vcMat);
      var grpR = new T.Group(); grpR.position.set(0.34, 1.18, 0.02); grpR.scale.setScalar(wingSpan); grpR.add(wr);
      var grpL = new T.Group(); grpL.position.set(-0.34, 1.18, 0.02); grpL.scale.set(-wingSpan, wingSpan, wingSpan); grpL.add(wl);
      inner.add(grpR); inner.add(grpL);
      wings = [grpL, grpR];
    }

    /* ---------- 光环装备：脚下一圈半透明稀有度光 ---------- */
    var auraMesh = null;
    if (auraHex != null) {
      auraMesh = new T.Mesh(prim.torus(0.72, 0.035, 6, 22), auraMat(auraHex));
      auraMesh.rotation.x = Math.PI / 2;
      auraMesh.position.y = 0.05;
      root.add(auraMesh);
    }

    var gearInfo = null;
    if (gearList.length) {
      gearInfo = { slots: gearList.map(function (g) { return g.slot; }), count: gearList.length };
    }
    var finalScale = s * speciesScale;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headMesh, tail: tailGroup, legs: legs,
      wings: wings, plan: plan, scale: finalScale, stage: stage, tired: !!opts.tired,
      phase: (hashStr(plan || "d") % 100) / 17,
      gear: gearInfo, aura: auraMesh,
      _gearSlots: gearSlots, _auraHex: auraHex
    };
    if (stage !== 0 && opts.model !== false && canUseModels()) queueModelUpgrade(root, plan, opts, pal);
    return root;
  };

  G3D.animateDino = function (rootObj, t, moving, speed) {
    var u = rootObj && rootObj.userData;
    if (!u || !u.dino) return;
    if (u.rigged) {
      var r = u.rigged;
      var dt = r.lastT == null ? 0.016 : Math.min(0.1, Math.max(0, t - r.lastT));
      r.lastT = t; r.animTime += dt;
      if (r.oneShot && r.animTime >= r.oneShot.until) { r.oneShot = null; r.current = ""; }
      if (u.tired) {
        /* v150：累倒——有 death/dead 就播一次并停在最后一帧；没有就退回 idle；恢复后回 idle */
        if (!r.tiredAnim) {
          r.oneShot = null;
          if (r.actions.death) {
            playRigClip(r, "death", true, 1);
            r.current = "death";
            r.tiredAnim = "death";
          } else {
            playRigClip(r, "idle", false, 1);
            r.tiredAnim = "idle";
          }
        }
      } else {
        if (r.tiredAnim) { r.tiredAnim = null; r.current = ""; r.oneShot = null; }
        if (!r.oneShot) {
          var want = "idle";
          if (moving) want = (speed != null && speed > 1.05 && r.actions.run) ? "run" : "walk";
          if (r.current !== want) playRigClip(r, want, false, 1);
        }
      }
      if (r.mixer) r.mixer.update(dt);
      if (r.gearRoot) updateRigGear(rootObj);
      if (r.decor) updateRigDecor(rootObj);
      return;
    }
    if (u.egg) {
      u.inner.position.y = moving ? Math.abs(Math.sin(t * 7)) * 0.12 : Math.sin(t * 2) * 0.035;
      u.inner.rotation.z = moving ? Math.sin(t * 7) * 0.1 : 0;
      return;
    }
    var k = Math.min(1, speed == null ? 1 : speed);
    for (var i = 0; i < u.legs.length; i++) {
      var leg = u.legs[i];
      var sw = moving ? Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * k : Math.sin(t * 1.8 + i) * 0.035;
      leg.rotation.x = sw;
    }
    u.head.rotation.x = (u.tired ? 0.32 : 0) + Math.sin(t * 2.4 + u.phase) * 0.025;
    u.tail.rotation.y = Math.sin(t * (moving ? 8 : 2.2) + u.phase) * 0.28;
    if (u.wings && u.wings.length === 2) {
      var flap = Math.sin(t * (moving ? 9 : 3.2) + u.phase) * (moving ? 0.38 : 0.16) + 0.12;
      u.wings[0].rotation.z = -flap;
      u.wings[1].rotation.z = flap;
    }
    if (u.aura) u.aura.scale.setScalar(0.96 + Math.sin(t * 2.6 + u.phase) * 0.06);
    if (u.tired) {
      u.inner.scale.set(1, 0.82, 1);
      u.inner.position.y = -0.16 + Math.sin(t * 1.5 + u.phase) * 0.012;
    } else {
      u.inner.scale.set(1, 1, 1);
      u.inner.position.y = moving ? Math.abs(Math.sin(t * 9)) * 0.06 : Math.sin(t * 2.1 + u.phase) * 0.025;
    }
  };

  /* ---------- 宝箱 / 星星拾取物 / 化石 ---------- */
  G3D.chest = function () {
    var geo = merge([
      { g: prim.box(0.9, 0.46, 0.62), c: 0x8a5a36, p: [0, 0.23, 0] },
      { g: prim.box(0.94, 0.26, 0.66), c: 0xa96a3c, p: [0, 0.57, -0.03], r: [-0.12, 0, 0] },
      { g: prim.box(0.96, 0.08, 0.68), c: 0xffd166, p: [0, 0.46, 0] },
      { g: prim.box(0.2, 0.22, 0.08), c: 0xffd166, p: [0, 0.42, 0.34] },
      { g: prim.box(0.1, 0.5, 0.64), c: 0xe6b84a, p: [0, 0.32, 0.01], s: [0.7, 1, 1] }
    ]);
    var m = new T.Mesh(geo, vcMat);
    var g = new T.Group(); g.add(m);
    return g;
  };
  G3D.star = function (rare) {
    var geo = merge([{ g: prim.oct(rare ? 0.36 : 0.27), c: rare ? 0xffb74d : 0xffe066, s: [1, 1.4, 1] }]);
    var m = new T.Mesh(geo, vcMat);
    var g = new T.Group(); g.add(m);
    g.userData.rare = !!rare;
    return g;
  };
  G3D.fossil = function () {
    var geo = merge([
      { g: prim.cyl(0.06, 0.06, 1.05, 5), c: 0xf1e7cc, p: [0, 0.16, 0], r: [0, 0, Math.PI / 2] },
      { g: prim.sph(0.1, 5, 4), c: 0xf1e7cc, p: [0.54, 0.16, 0] },
      { g: prim.sph(0.1, 5, 4), c: 0xf1e7cc, p: [-0.54, 0.16, 0] },
      { g: prim.cyl(0.05, 0.05, 0.8, 5), c: 0xe6d8b3, p: [0, 0.14, 0.1], r: [0, 0, 1.05] },
      { g: prim.sph(0.09, 5, 4), c: 0xe6d8b3, p: [0.33, 0.4, 0.1] },
      { g: prim.sph(0.09, 5, 4), c: 0xe6d8b3, p: [-0.33, -0.12, 0.1] }
    ]);
    var g = new T.Group(); g.add(new T.Mesh(geo, vcMat));
    return g;
  };

  /* ---------- 植被/岩石等静态小件（加进 Batch） ---------- */
  function treeTint(seed, base) { return 0.9 + rand01(seed) * 0.22; }
  G3D.addTree = function (batch, kind, x, y, z, sc, seed) {
    var tint = treeTint(seed || 1, 1);
    var rot = rand01((seed || 1) * 1.7) * Math.PI * 2;
    if (kind === "pine") {
      batch.add(prim.cyl(0.14, 0.2, 1.1, 6), 0x7a5433, [x, y + 0.55 * sc, z], null, [sc, sc, sc], tint);
      batch.add(prim.cone(0.95, 1.2, 7), 0x2f8a54, [x, y + 1.45 * sc, z], [0, rot, 0], [sc, sc, sc], tint);
      batch.add(prim.cone(0.75, 1.0, 7), 0x3a9a5f, [x, y + 2.15 * sc, z], [0, rot, 0], [sc, sc, sc], tint);
      batch.add(prim.cone(0.52, 0.85, 7), 0x45a86a, [x, y + 2.8 * sc, z], [0, rot, 0], [sc, sc, sc], tint);
    } else if (kind === "palm") {
      batch.add(prim.cyl(0.13, 0.2, 2.2, 6), 0xa9855a, [x, y + 1.05 * sc, z], [0.1, 0, 0.06], [sc, sc, sc], tint);
      for (var k = 0; k < 5; k++) {
        var a = k * Math.PI * 2 / 5 + rot;
        batch.add(prim.sph(0.2, 5, 3), 0x3fa35a, [x + Math.cos(a) * 0.72 * sc, y + 2.12 * sc, z + Math.sin(a) * 0.72 * sc], [0.25, -a, 0], [2.1 * sc, 0.16 * sc, 0.55 * sc], tint);
      }
      batch.add(prim.sph(0.16, 5, 4), 0x6b4a2a, [x, y + 2.0 * sc, z]);
    } else {
      batch.add(prim.cyl(0.16, 0.24, 1.4, 6), 0x85562f, [x, y + 0.7 * sc, z], null, [sc, sc, sc], tint);
      batch.add(prim.sph(0.95, 7, 5), 0x4fa35a, [x, y + 1.95 * sc, z], [0, rot, 0], [sc, 0.9 * sc, sc], tint);
      batch.add(prim.sph(0.68, 7, 5), 0x5bb565, [x + 0.52 * sc, y + 1.58 * sc, z + 0.2 * sc], [0, rot, 0], [sc, sc, sc], tint);
      batch.add(prim.sph(0.62, 7, 5), 0x3f8f4d, [x - 0.46 * sc, y + 1.62 * sc, z - 0.24 * sc], [0, rot, 0], [sc, sc, sc], tint);
    }
  };
  G3D.addBush = function (batch, x, y, z, sc, seed, flower) {
    var tint = 0.9 + rand01(seed || 1) * 0.2;
    if (flower) {
      batch.add(prim.cyl(0.03, 0.04, 0.4, 4), 0x4a8a3e, [x, y + 0.2 * sc, z], null, [sc, sc, sc]);
      batch.add(prim.sph(0.14, 5, 4), flower === 2 ? 0xffd166 : 0xf58fb3, [x, y + 0.44 * sc, z], null, [sc, sc, sc]);
      batch.add(prim.sph(0.07, 4, 3), 0xfff1a8, [x, y + 0.5 * sc, z]);
    } else {
      batch.add(prim.sph(0.42, 6, 4), 0x3f9552, [x, y + 0.3 * sc, z], null, [sc, 0.72 * sc, sc], tint);
      batch.add(prim.sph(0.32, 6, 4), 0x4aa65c, [x + 0.26 * sc, y + 0.36 * sc, z + 0.12 * sc], null, [sc, 0.75 * sc, sc], tint);
    }
  };
  G3D.addRock = function (batch, x, y, z, sc, seed, big) {
    var s = (big ? 1.15 : 0.7) * sc;
    var rot = rand01((seed || 1) * 2.3) * Math.PI * 2;
    batch.add(prim.ico(0.55, 0), 0x8f979c, [x, y + 0.34 * s, z], [rot * 0.15, rot, rot * 0.1], [s * 1.15, s * 0.78, s], 0.9 + rand01(seed || 1) * 0.2);
    if (big) batch.add(prim.ico(0.35, 0), 0x7d858b, [x + 0.5 * s, y + 0.2 * s, z - 0.2 * s], [0.2, rot * 1.4, 0], [s, s * 0.7, s]);
  };
  G3D.addBone = function (batch, x, y, z, sc) {
    batch.add(prim.cyl(0.05, 0.05, 0.9, 5), 0xefe4c8, [x, y + 0.12, z], [0, 0, Math.PI / 2], [sc, sc, sc]);
    batch.add(prim.sph(0.09, 5, 4), 0xefe4c8, [x + 0.45 * sc, y + 0.12, z]);
    batch.add(prim.sph(0.09, 5, 4), 0xefe4c8, [x - 0.45 * sc, y + 0.12, z]);
    batch.add(prim.cyl(0.045, 0.045, 0.7, 5), 0xe3d7ba, [x, y + 0.1, z + 0.08], [0, 0, 1.1], [sc, sc, sc]);
  };
  G3D.addLog = function (batch, x, y, z, sc, seed) {
    var rot = rand01((seed || 1) * 1.3) * Math.PI;
    batch.add(prim.cyl(0.22, 0.22, 1.5, 7), 0x8a5a36, [x, y + 0.24 * sc, z], [0, rot, Math.PI / 2], [sc, sc, sc], 0.92 + rand01(seed || 1) * 0.16);
  };
  G3D.addGrass = function (batch, x, y, z, sc, seed) {
    var tint = 0.85 + rand01(seed || 1) * 0.3;
    for (var i = 0; i < 3; i++) {
      batch.add(prim.cone(0.1, 0.62, 3), i === 1 ? 0xa9c95f : 0x7fbb57, [x + (i - 1) * 0.14 * sc, y + 0.3 * sc, z + (i === 1 ? 0.1 : 0) * sc], [i === 0 ? 0.2 : (i === 2 ? -0.2 : 0), 0, 0], [sc, sc, sc], tint);
    }
  };

  /* ---------- 建筑（按图标生成低多边形小屋/遗迹等） ---------- */
  G3D.buildingGeo = function (icon, seed) {
    var parts = [];
    function B(w, h, d, c, p, r, s) { parts.push({ g: prim.box(w, h, d), c: c, p: p, r: r, s: s }); }
    if (icon === "⛺" || icon === "🏕️") {
      parts.push({ g: prim.cone(1.9, 2.4, 4), c: 0xe07a4f, p: [0, 1.2, 0], r: [0, Math.PI / 4, 0] });
      parts.push({ g: prim.cyl(0.05, 0.05, 0.9, 4), c: 0x7a5433, p: [0, 2.55, 0] });
      parts.push({ g: prim.box(0.75, 1.3, 0.1), c: 0x2f2018, p: [0, 0.66, 1.12], r: [-0.28, 0, 0] });
      if (icon === "🏕️") {
        parts.push({ g: prim.cyl(0.11, 0.11, 1.3, 6), c: 0x7a5433, p: [1.8, 0.25, 0.8], r: [0, 0.6, Math.PI / 2] });
        parts.push({ g: prim.cyl(0.11, 0.11, 1.3, 6), c: 0x6b4a2a, p: [1.8, 0.25, 0.8], r: [0, -0.6, Math.PI / 2] });
        parts.push({ g: prim.cone(0.3, 0.75, 5), c: 0xff9d3c, p: [1.8, 0.72, 0.8] });
        parts.push({ g: prim.cone(0.16, 0.45, 5), c: 0xffe066, p: [1.8, 0.6, 0.8] });
      }
    } else if (icon === "🏛️") {
      B(3.6, 0.35, 2.4, 0xd8d2c4, [0, 0.18, 0]);
      B(3.2, 0.32, 2.1, 0xe5dfd0, [0, 2.75, 0]);
      var cols = [[-1.3, -0.75], [1.3, -0.75], [-1.3, 0.75], [1.3, 0.75]];
      for (var i = 0; i < cols.length; i++) {
        var ch = i === 3 ? 1.7 : 2.5;
        parts.push({ g: prim.cyl(0.22, 0.26, ch, 7), c: 0xe8e2d2, p: [cols[i][0], 0.35 + ch / 2, cols[i][1]] });
      }
    } else if (icon === "🗿") {
      B(2.2, 0.5, 1.8, 0x8b9398, [0, 0.25, 0]);
      B(1.5, 2.0, 1.1, 0x9aa3a8, [0, 1.5, 0]);
      B(1.15, 0.95, 1.05, 0xaab3b8, [0, 2.85, 0]);
      B(0.28, 0.3, 0.2, 0x5f676b, [0, 2.9, 0.52]);
      B(0.38, 0.12, 0.16, 0x4d5559, [0.32, 3.06, 0.5]);
      B(0.38, 0.12, 0.16, 0x4d5559, [-0.32, 3.06, 0.5]);
    } else if (icon === "🛖") {
      parts.push({ g: prim.cyl(1.55, 1.65, 1.6, 9), c: 0xb99666, p: [0, 0.8, 0] });
      parts.push({ g: prim.cone(1.95, 1.5, 9), c: 0xcaa25f, p: [0, 2.35, 0] });
      B(0.7, 1.15, 0.12, 0x5a3d24, [0, 0.58, 1.62]);
    } else if (icon === "🗼") {
      parts.push({ g: prim.cyl(0.85, 1.25, 3.1, 7), c: 0xb7a68a, p: [0, 1.55, 0] });
      parts.push({ g: prim.cyl(1.45, 1.45, 0.28, 9), c: 0x8a7a60, p: [0, 3.15, 0] });
      parts.push({ g: prim.cone(1.3, 1.1, 8), c: 0xa0523a, p: [0, 3.85, 0] });
      B(0.6, 0.95, 0.1, 0x5a3d24, [0, 0.5, 1.22]);
    } else if (icon === "⛲") {
      parts.push({ g: prim.cyl(1.5, 1.6, 0.55, 10), c: 0xc8c2b4, p: [0, 0.27, 0] });
      parts.push({ g: prim.cyl(1.25, 1.25, 0.1, 10), c: 0x6ec8e8, p: [0, 0.56, 0] });
      parts.push({ g: prim.cyl(0.22, 0.3, 1.1, 6), c: 0xd8d2c4, p: [0, 1.05, 0] });
      parts.push({ g: prim.cyl(0.55, 0.4, 0.18, 8), c: 0xc8c2b4, p: [0, 1.62, 0] });
      parts.push({ g: prim.sph(0.2, 6, 4), c: 0x9be0f2, p: [0, 1.82, 0] });
    } else if (icon === "🏠") {
      B(3.2, 2.1, 2.5, 0xe8d3ab, [0, 1.05, 0]);
      parts.push({ g: prim.cone(2.55, 1.55, 4), c: 0xb65c3a, p: [0, 2.85, 0], r: [0, Math.PI / 4, 0] });
      B(0.8, 1.35, 0.12, 0x6b4426, [0, 0.68, 1.3]);
      B(0.62, 0.62, 0.12, 0x9fd8f0, [1.05, 1.35, 1.28]);
      B(0.62, 0.62, 0.12, 0x9fd8f0, [-1.05, 1.35, 1.28]);
      B(0.42, 1.0, 0.42, 0xb65c3a, [0.75, 3.15, -0.5]);
    } else {
      B(2.8, 1.9, 2.2, 0xdcc9a4, [0, 0.95, 0]);
      parts.push({ g: prim.cone(2.15, 1.3, 4), c: 0x8f6a45, p: [0, 2.5, 0], r: [0, Math.PI / 4, 0] });
      B(0.7, 1.2, 0.12, 0x5a3d24, [0, 0.6, 1.15]);
    }
    // 每个建筑门口放一块小垫脚石，方便一眼认出正面
    parts.push({ g: prim.box(1.2, 0.12, 0.75), c: 0xb9b2a2, p: [0, 0.06, 1.85] });
    return merge(parts);
  };

  root.G3D = G3D;
})(typeof window !== "undefined" ? window : this);
