/* ===== G3D：轻量 3D 场景底座（v146，基于本地 three.js r128，纯 IIFE） =====
 * 给小岛和后续 3D 玩法共用：场景/自由镜头、低多边形恐龙、树木/建筑/宝箱/地形。
 * - 无 ES module、无网络请求；three.min.js 在 index.html 里先加载。
 * - WebGL 不可用（如 Node 测试桩）时 create() 返回 null，调用方走无 3D 的降级路径。
 */
(function (root) {
  "use strict";
  var T = root.THREE;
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
      if (g.index) g = g.toNonIndexed();
      g.computeVertexNormals();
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
      g.computeVertexNormals();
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
    obj.traverse(function (o) {
      if (o.geometry && o.geometry.__owned) { try { o.geometry.dispose(); } catch (e) {} }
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
    var h = hashStr(seed != null ? seed : (plan || "x"));
    var dh = (((h % 1000) / 1000) - 0.5) * 0.09;
    var dl = ((((h >> 10) % 1000) / 1000) - 0.5) * 0.1;
    if (hue != null && isFinite(hue)) dh = (Number(hue) / 360 - 0.5) * 0.07;
    return {
      body: tintHex(base.body, dh, 0, dl),
      belly: tintHex(base.belly, dh * 0.4, 0, dl * 0.4),
      accent: tintHex(base.accent, dh, 0, dl * 0.5),
      horn: base.horn
    };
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
    root.userData = { dino: true, egg: true, inner: inner, legs: [], plan: "egg" };
    return root;
  }

  G3D.dino = function (plan, opts) {
    opts = opts || {};
    var pal = opts.pal || paletteFor(plan, opts.seed, opts.hue);
    var s = opts.scale || 1;
    var stage = opts.stage == null ? 2 : opts.stage;
    if (stage === 0) return buildEgg(pal, s);
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter");
    var root = new T.Group();
    var inner = new T.Group();
    root.add(inner);

    // 影子
    var sh = new T.Mesh(prim.circle(0.9, 16), blobMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.035;
    root.add(sh);

    var longNeck = plan === "saur";
    var headY = longNeck ? 1.95 : 1.52;
    var headZ = longNeck ? 0.93 : 0.78;
    var bodyParts = [
      { g: prim.sph(1, 8, 6), c: pal.body, p: [0, 1.0, 0], s: [0.52, 0.46, 0.78] },
      { g: prim.sph(1, 7, 5), c: pal.belly, p: [0, 0.87, 0.16], s: [0.4, 0.35, 0.56] },
      { g: prim.sph(1, 7, 5), c: pal.body, p: [0, 0.98, -0.5], s: [0.42, 0.4, 0.5] }
    ];
    // 脖子（把身体与头部连起来）
    var nb = [null, 1.12, 0.42], nt = [null, headY - 0.1, headZ - 0.12];
    var ndy = nt[1] - nb[1], ndz = nt[2] - nb[2];
    var nlen = Math.sqrt(ndy * ndy + ndz * ndz);
    bodyParts.push({ g: prim.cyl(0.19, 0.3, nlen, 6), c: pal.body, p: [0, (nb[1] + nt[1]) / 2, (nb[2] + nt[2]) / 2], r: [Math.atan2(ndz, ndy), 0, 0] });

    // 身体特征
    if (plan === "steg") {
      for (var pi = 0; pi < 5; pi++) {
        var pz = -0.5 + pi * 0.26;
        bodyParts.push({ g: prim.cone(0.2, 0.44, 4), c: pal.accent, p: [0, 1.38 + (pi === 1 || pi === 3 ? 0.05 : 0), pz], s: [0.45, 1, 1] });
      }
    } else if (plan === "spin") {
      bodyParts.push({ g: prim.cone(0.58, 0.78, 5), c: pal.accent, p: [0, 1.52, -0.15], s: [0.16, 1, 1.05] });
    } else if (plan === "anky") {
      for (var ai = 0; ai < 5; ai++) {
        bodyParts.push({ g: prim.cone(0.13, 0.24, 4), c: pal.accent, p: [0, 1.36, -0.55 + ai * 0.26] });
        bodyParts.push({ g: prim.sph(0.18, 2, 2), c: pal.accent, p: [0.3, 1.2, -0.45 + ai * 0.24], s: [0.5, 0.6, 1.1] });
        bodyParts.push({ g: prim.sph(0.18, 2, 2), c: pal.accent, p: [-0.3, 1.2, -0.45 + ai * 0.24], s: [0.5, 0.6, 1.1] });
      }
    } else if (plan === "ther") {
      for (var ti = 0; ti < 3; ti++) bodyParts.push({ g: prim.cone(0.11, 0.24, 2), c: pal.accent, p: [0, 1.42, -0.28 + ti * 0.24] });
    } else if (plan === "pter") {
      bodyParts.push({ g: prim.box(0.95, 0.05, 0.48), c: pal.accent, p: [0.56, 1.18, -0.05], r: [0, 0.2, -0.32] });
      bodyParts.push({ g: prim.box(0.95, 0.05, 0.48), c: pal.accent, p: [-0.56, 1.18, -0.05], r: [0, -0.2, 0.32] });
      bodyParts.push({ g: prim.sph(0.16, 5, 3), c: pal.accent, p: [0, 0.86, 0.3], s: [0.7, 0.5, 1.6] });
    }
    if (biped) {
      var armLen = plan === "rapt" ? 0.5 : (plan === "ther" ? 0.3 : 0.38);
      bodyParts.push({ g: prim.cone(0.09, armLen, 5), c: pal.body, p: [0.37, 1.12, 0.46], r: [1.05, 0, -0.25] });
      bodyParts.push({ g: prim.cone(0.09, armLen, 5), c: pal.body, p: [-0.37, 1.12, 0.46], r: [1.05, 0, 0.25] });
    }
    if (stage >= 3) {
      bodyParts.push({ g: prim.box(0.36, 0.12, 1.15), c: 0x9aa7b0, p: [0, 1.4, -0.15], r: [0.06, 0, 0] });
      bodyParts.push({ g: prim.cyl(0.42, 0.42, 0.1, 8), c: 0x9aa7b0, p: [0, 1.24, 0.52], r: [Math.PI / 2, 0, 0] });
      if (stage >= 4) {
        bodyParts.push({ g: prim.cone(0.14, 0.5, 5), c: 0x7fe0ff, p: [0, 1.68, 0.05] });
        bodyParts.push({ g: prim.cone(0.12, 0.42, 5), c: 0xffe066, p: [0, 1.62, -0.36] });
        bodyParts.push({ g: prim.cone(0.1, 0.34, 5), c: 0x7fe0ff, p: [0, 1.56, -0.7] });
      }
    }
    var bodyMesh = new T.Mesh(merge(bodyParts), vcMat);
    inner.add(bodyMesh);

    // 头部
    var hp = [
      { g: prim.sph(0.34, 8, 6), c: pal.body, s: [1, 0.92, 1.06] },
      { g: prim.sph(0.28, 7, 5), c: pal.belly, p: [0, -0.07, 0.26], s: [0.85, 0.68, 0.9] },
      { g: prim.sph(0.055, 5, 4), c: 0x1b1b22, p: [0.165, 0.1, 0.3] },
      { g: prim.sph(0.055, 5, 4), c: 0x1b1b22, p: [-0.165, 0.1, 0.3] }
    ];
    if (plan === "cera") {
      hp.push({ g: prim.cyl(0.44, 0.44, 0.09, 9), c: pal.accent, p: [0, 0.08, -0.28], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.08, 0.36, 5), c: pal.horn, p: [0, 0.36, 0.06] });
      hp.push({ g: prim.cone(0.07, 0.32, 5), c: pal.horn, p: [0.21, 0.3, 0.02], r: [0, 0, -0.45] });
      hp.push({ g: prim.cone(0.07, 0.32, 5), c: pal.horn, p: [-0.21, 0.3, 0.02], r: [0, 0, 0.45] });
    } else if (plan === "ther") {
      hp.push({ g: prim.cone(0.07, 0.26, 4), c: pal.accent, p: [0.17, 0.3, 0.17], r: [-0.5, 0, 0] });
      hp.push({ g: prim.cone(0.07, 0.26, 4), c: pal.accent, p: [-0.17, 0.3, 0.17], r: [-0.5, 0, 0] });
    } else if (plan === "rapt") {
      hp.push({ g: prim.cone(0.09, 0.34, 4), c: pal.accent, p: [0, 0.4, -0.05], r: [-0.5, 0, 0] });
    } else if (plan === "pter") {
      hp.push({ g: prim.cone(0.14, 0.42, 5), c: pal.horn, p: [0, -0.06, 0.42], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.1, 0.28, 4), c: pal.accent, p: [0, 0.28, -0.2], r: [-0.9, 0, 0] });
    } else if (plan === "anky") {
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: pal.horn, p: [0.19, 0.24, 0.1], r: [0, 0, -0.5] });
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: pal.horn, p: [-0.19, 0.24, 0.1], r: [0, 0, 0.5] });
    } else if (plan === "steg") {
      hp.push({ g: prim.cone(0.06, 0.18, 4), c: pal.horn, p: [0, 0.3, 0.14] });
    }
    var headMesh = new T.Mesh(merge(hp), vcMat);
    headMesh.position.set(0, headY, headZ);
    var hs = longNeck ? 0.85 : 1;
    if (stage === 1) hs *= 1.22;
    headMesh.scale.setScalar(hs);
    inner.add(headMesh);

    // 尾巴（独立 pivot，方便摆尾）
    var tailLen = plan === "saur" ? 1.55 : (plan === "anky" ? 1.15 : 1.25);
    var tp = [
      { g: prim.cyl(0.08, 0.27, tailLen, 6), c: pal.body, p: [0, 0, -tailLen / 2], r: [-Math.PI / 2, 0, 0] },
      { g: prim.sph(0.1, 5, 4), c: pal.body, p: [0, 0, -tailLen] }
    ];
    if (plan === "anky") tp.push({ g: prim.sph(0.27, 6, 5), c: pal.accent, p: [0, 0, -tailLen] });
    var tailGroup = new T.Group();
    tailGroup.position.set(0, 0.98, -0.62);
    if (stage === 1) tailGroup.scale.setScalar(0.72);
    tailGroup.add(new T.Mesh(merge(tp), vcMat));
    inner.add(tailGroup);

    // 四条腿（独立 pivot 摆动）
    var legGeo = merge([
      { g: prim.cyl(0.15, 0.17, 0.66, 6), c: pal.body, p: [0, -0.33, 0] },
      { g: prim.sph(0.18, 6, 4), c: pal.accent, p: [0, -0.66, 0.07], s: [1, 0.62, 1.25] }
    ]);
    var legPos = biped ? [[0.3, 0.7, -0.25], [-0.3, 0.7, -0.25]] : [[0.3, 0.7, 0.42], [-0.3, 0.7, 0.42], [0.3, 0.7, -0.42], [-0.3, 0.7, -0.42]];
    var legs = legPos.map(function (p) {
      var lg = new T.Mesh(legGeo, vcMat);
      lg.position.set(p[0], p[1], p[2]);
      inner.add(lg);
      return lg;
    });

    root.scale.setScalar(s);
    root.userData = {
      dino: true, inner: inner, head: headMesh, tail: tailGroup, legs: legs,
      plan: plan, scale: s, stage: stage, tired: !!opts.tired, phase: (hashStr(plan || "d") % 100) / 17
    };
    return root;
  };

  G3D.animateDino = function (rootObj, t, moving, speed) {
    var u = rootObj && rootObj.userData;
    if (!u || !u.dino) return;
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
