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
  /* v152：恐龙子树关闭视锥剔除——SkinnedMesh 包围球不随骨骼走，旋转镜头时不能整只消失 */
  function markNoCull(obj) {
    if (obj && obj.traverse) obj.traverse(function (o) { if (o && (o.isMesh || o.isSkinnedMesh)) o.frustumCulled = false; });
    return obj;
  }

  /* ---------- 材质 ---------- */
  var vcMat = new T.MeshLambertMaterial({ vertexColors: true });
  /* v179：沙盒专用黏土哑光材质（MeshStandardMaterial，roughness 0.80–0.88 / metalness 0）；
     其它页面默认仍用 vcMat（Lambert），只有显式传 clay:true 的沙盒对象切换，避免全局风格回退。 */
  var CLAY = {
    roughness: 0.84, metalness: 0, normalScale: 0.42, warmColor: 0xFFE3C2, warmMix: 0.30,
    desat: 0.32, eyeRoughness: 0.25,
    /* 规格建议 key 2.0–2.4 / rim 1.2–1.4 / hemi 0.55 / exposure 1.05；实测 ACES 下整屏发白，
       改为 NoToneMapping + 实测不过曝的 1.10 / 0.70 / 0.42 / 1.00（v179b 白天冷轮廓从 0.55 提到 0.70，颜色更接近奶油黏土原色）。 */
    keyColor: 0xFFE3C2, keyIntensity: 1.10, rimColor: 0x9FCBFF, rimIntensity: 0.70,
    hemiIntensity: 0.42, exposure: 1.00,
    prototypes: {
      tyranno: { plan: "ther", name: "霸王龙", body: 0x858449, belly: 0xefe0b8, accent: 0xb07a4c, horn: 0xf2e4c8 },
      pteranodon: { plan: "pter", name: "无齿翼龙", body: 0x8e7c99, belly: 0xe7d2c6, accent: 0xe8785a, horn: 0xf3c9a5 },
      /* v180：下一批高频物种（成年+幼年共用色板，幼年由 stagePalette 自动提亮淡彩） */
      tricera: { plan: "cera", name: "三角龙", body: 0x6f9f6a, belly: 0xefe0be, accent: 0xd9784e, horn: 0xf5e8c8 },
      stego: { plan: "steg", name: "剑龙", body: 0x6f8f58, belly: 0xefe0be, accent: 0xd9784e, horn: 0xf2e4c8 },
      raptor: { plan: "rapt", name: "迅猛龙", body: 0xb56a45, belly: 0xefe0be, accent: 0xe6b36a, horn: 0xf2e4c8 },
      /* v183a：A 批黏土资产（甲龙暖灰绿/赭+奶油腹；翼手龙暖紫灰+珊瑚翼膜，和无齿翼龙区分） */
      anky: { plan: "anky", name: "甲龙", body: 0x8f9a78, belly: 0xefe2c8, accent: 0xb08a5a, horn: 0xf5ecd4 },
      pterodactyl: { plan: "pter", name: "翼手龙", body: 0x9a8392, belly: 0xeed8c9, accent: 0xe98462, horn: 0xf2c6a0 },
      /* v184：B 批黏土资产（重爪龙暖蓝绿+赭/奶油腹；双脊龙暖橙+黄绿双冠颈伞；沱江龙 v186 改暖赭栗棕+奶油金背板/尾刺，与剑龙绿身橙板区分；肿头龙暖棕+奶油腹；原角龙暖赭+陶土颈盾） */
      baryonyx: { plan: "spin", name: "重爪龙", body: 0x5f9c93, belly: 0xf2e4c4, accent: 0xd89355, horn: 0xf7edd4 },
      dilopho: { plan: "ther", name: "双脊龙", body: 0xcf9450, belly: 0xf4e6c4, accent: 0x93a65b, horn: 0xf3d29a },
      tuojiang: { plan: "steg", name: "沱江龙", body: 0xa86743, belly: 0xf4e7c9, accent: 0xe6b55f, horn: 0xfbf2dc },
      pachy: { plan: "cera", name: "肿头龙", body: 0xa67a59, belly: 0xf0e0bc, accent: 0xc88f5e, horn: 0xf7e9cc },
      proto: { plan: "cera", name: "原角龙", body: 0xb98f5c, belly: 0xf2e4c4, accent: 0xd27f55, horn: 0xf8eed6 }
    }
  };
  var clayMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: CLAY.roughness, metalness: CLAY.metalness });
  clayMat.__clay = true;
  var claySkinMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: CLAY.roughness, metalness: CLAY.metalness, skinning: true });
  claySkinMat.__clay = true;
  var clayEyeMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: CLAY.eyeRoughness, metalness: 0 });
  clayEyeMat.__clay = true;
  var clayGlossVC = new T.MeshStandardMaterial({ vertexColors: true, roughness: CLAY.eyeRoughness, metalness: 0 });
  clayGlossVC.__clay = true;
  /* v190：黏土机甲/究极阶段——装甲哑光黏土材质（roughness 0.80 / metalness 0，不用镜面铬/塑料高光）与低亮柔光材质（Basic 半透明） */
  var clayArmorMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, metalness: 0 });
  clayArmorMat.__clay = true;
  var clayAuraMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.46, depthWrite: false, fog: false, side: T.DoubleSide });
  clayAuraMat.__clay = true;
  var blobMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  G3D.vcMat = vcMat;
  G3D.clayMat = clayMat;
  G3D.claySkinMat = claySkinMat;
  G3D.clayEyeMat = clayEyeMat;
  G3D.clayGlossVC = clayGlossVC;
  G3D.clayArmorMat = clayArmorMat;
  G3D.clayAuraMat = clayAuraMat;
  G3D.CLAY = CLAY;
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
  function merge(parts, mopts) {
    var linearCol = !!(mopts && mopts.linear);
    function toCol(hex) {
      var c = new T.Color(hex);
      if (linearCol && c.convertSRGBToLinear) c.convertSRGBToLinear();
      return c;
    }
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
      var c = toCol(part.c != null ? part.c : 0xffffff);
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
  function Batch(linear) { this.parts = []; this.linear = !!linear; }
  Batch.prototype.add = function (g, c, p, r, s, tint) { this.parts.push({ g: g, c: c, p: p, r: r, s: s, tint: tint }); return this; };
  Batch.prototype.addGeo = function (geo, p, r, s, tint) { this.parts.push({ geo: geo, p: p, r: r, s: s, tint: tint }); return this; };
  Batch.prototype.geometry = function () { return merge(this.parts, this.linear ? { linear: true } : null); };
  G3D.batch = function () { return new Batch(false); };
  G3D.batchLinear = function () { return new Batch(true); };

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
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: !!opts.alpha, powerPreference: "high-performance" });
    } catch (e) { return null; }
    if (!renderer) return null;
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, opts.maxDpr || 1.5));
    /* v148：sRGB 输出让黏土配色更通透（旧版线性输出偏灰发闷） */
    if (T.sRGBEncoding != null && "outputEncoding" in renderer) renderer.outputEncoding = T.sRGBEncoding;
    var scene = new T.Scene();
    if (opts.alpha && opts.sky == null) { scene.background = null; try { renderer.setClearColor(0x000000, 0); } catch (eClr) {} }
    else scene.background = new T.Color(opts.sky != null ? opts.sky : 0x9fd8ff);
    if (opts.fog) scene.fog = new T.Fog(opts.fog.color, opts.fog.near, opts.fog.far);
    var camera = new T.PerspectiveCamera(opts.fov || 55, 1, 0.1, 900);
    var hemi = new T.HemisphereLight(opts.hemiSky != null ? opts.hemiSky : 0xffffff, opts.hemiGround != null ? opts.hemiGround : 0x5f7a4a, opts.hemi != null ? opts.hemi : 0.9);
    scene.add(hemi);
    var sun = new T.DirectionalLight(opts.sunColor != null ? opts.sunColor : 0xfff1d0, opts.sun != null ? opts.sun : 0.95);
    var sp = opts.sunPos || [55, 90, 35];
    sun.position.set(sp[0], sp[1], sp[2]);
    scene.add(sun);
    scene.add(sun.target);
    /* v179：可选冷轮廓光 + 色调映射曝光（只在传参的页面启用，默认页面灯光不变） */
    var rim = null;
    if (opts.rimColor != null) {
      rim = new T.DirectionalLight(opts.rimColor, opts.rimIntensity != null ? opts.rimIntensity : 1.2);
      var rp = opts.rimPos || [-45, 35, -55];
      rim.position.set(rp[0], rp[1], rp[2]);
      scene.add(rim);
      scene.add(rim.target);
    }
    if (opts.exposure != null && renderer) {
      if (opts.toneMapping != null) renderer.toneMapping = opts.toneMapping;
      else if (T.ACESFilmicToneMapping != null) renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = opts.exposure;
    }
    var tmpV = new T.Vector3();
    var view = {
      renderer: renderer, scene: scene, camera: camera, canvas: canvas,
      lights: { hemi: hemi, key: sun, rim: rim },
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
  /* v189：低模渐变天穹（昼天青→奶油 / 暮紫橙 / 夜深靛 / 雨雪雾灰青；只在时段/天气/季节切换时换顶点色，不逐帧重建） */
  G3D.skyDome = function (opts) {
    opts = opts || {};
    var R = opts.radius || 420, ws = opts.widthSegments || 12, hs = opts.heightSegments || 8;
    var geo = new T.SphereGeometry(R, ws, hs);
    var pos = geo.attributes.position;
    var cnt = pos.count;
    var ts = new Float32Array(cnt);
    var col = new Float32Array(cnt * 3);
    for (var i = 0; i < cnt; i++) ts[i] = pos.getY(i) / R;
    geo.setAttribute("color", new T.BufferAttribute(col, 3));
    var mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false, depthTest: false });
    mat.__owned = true;
    var mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = -100;
    mesh.frustumCulled = false;
    mesh.userData.skyRadius = R;
    mesh.userData.skyT = ts;
    mesh.userData.setGradient = function (zen, mid, hor, low) {
      var a = geo.attributes.color.array, n = ts.length;
      var zr = zen.r, zg = zen.g, zb = zen.b, mr = mid.r, mg = mid.g, mb = mid.b, hr = hor.r, hg = hor.g, hb = hor.b;
      var lo = low || hor;
      var lr = lo.r, lg = lo.g, lb = lo.b;
      for (var k = 0; k < n; k++) {
        var t = ts[k], r, g, b;
        if (t >= 0) {
          if (t < 0.34) { var u = t / 0.34; u = u * u * (3 - 2 * u); r = hr + (mr - hr) * u; g = hg + (mg - hg) * u; b = hb + (mb - hb) * u; }
          else { var v = Math.min(1, (t - 0.34) / 0.66); v = v * v * (3 - 2 * v); r = mr + (zr - mr) * v; g = mg + (zg - mg) * v; b = mb + (zb - mb) * v; }
        } else {
          var w = Math.min(1, -t * 2.2); r = hr + (lr - hr) * w; g = hg + (lg - hg) * w; b = hb + (lb - hb) * w;
        }
        a[k * 3] = r; a[k * 3 + 1] = g; a[k * 3 + 2] = b;
      }
      geo.attributes.color.needsUpdate = true;
      return mesh;
    };
    return mesh;
  };
  /* v189：夜间星点（1 批 Points；v189b 约 70 颗、更贴近低空可见带；只夜间显示，受深度遮挡不盖住地形/建筑） */
  G3D.stars = function (opts) {
    opts = opts || {};
    var n = opts.n || 40, R = opts.radius || 400;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var cols = [[1.0, 0.90, 0.72], [0.80, 0.88, 1.0], [1.0, 1.0, 1.0], [1.0, 0.82, 0.68]];
    for (var i = 0; i < n; i++) {
      var a = rand01(i * 3.7 + 1.1) * Math.PI * 2;
      var y = 0.10 + rand01(i * 5.1 + 2.2) * 0.82;
      var rr = Math.sqrt(Math.max(0, 1 - y * y));
      pos[i * 3] = Math.cos(a) * rr * R; pos[i * 3 + 1] = y * R; pos[i * 3 + 2] = Math.sin(a) * rr * R;
      var c = cols[i % cols.length];
      var br = 0.72 + rand01(i * 9.3 + 0.7) * 0.28;
      col[i * 3] = c[0] * br; col[i * 3 + 1] = c[1] * br; col[i * 3 + 2] = c[2] * br;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.BufferAttribute(col, 3));
    geo.__owned = true;
    var mat = new T.PointsMaterial({ size: opts.size || 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
    mat.__owned = true;
    var pts = new T.Points(geo, mat);
    pts.renderOrder = -90;
    pts.frustumCulled = false;
    pts.visible = false;
    pts.userData.starCount = n;
    return pts;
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
  /* v179：黏土原型配色（霸王龙暖赭绿+奶油腹；无齿翼龙暖紫灰+珊瑚翼膜）；
     其它物种保留各自 hue 色板，避免同骨架物种变成一个色。 */
  function clayPaletteFor(plan, seed, hue) {
    var sid = String(seed == null ? "" : seed);
    var protos = CLAY.prototypes;
    for (var k in protos) {
      if (!Object.prototype.hasOwnProperty.call(protos, k)) continue;
      if (sid === k || sid.indexOf(k) === 0) {
        var pp = protos[k];
        return { body: pp.body, belly: pp.belly, accent: pp.accent, horn: pp.horn, clayProto: k };
      }
    }
    var pal = paletteFor(plan, seed, hue);
    /* 非原型物种：只把饱和度略收一点更像哑光黏土，不改变物种主色相 */
    function mute(hex, f) {
      var c = new T.Color(hex), hsl = {};
      c.getHSL(hsl);
      c.setHSL(hsl.h, clamp(hsl.s * f, 0, 1), hsl.l);
      return c.getHex();
    }
    return { body: mute(pal.body, 0.88), belly: mute(pal.belly, 0.84), accent: mute(pal.accent, 0.88), horn: pal.horn, clayProto: null };
  }
  G3D.clayPaletteFor = clayPaletteFor;
  /* v184：B 批黏土物种 id 识别（兼容 seed 后缀：baryonyx:12 / pachy3 / 世界野龙种子等；避免前缀误命中其它单词）
     v185：加入重出的旧 4 张成年（tricera/stego/raptor/pterodactyl），黏土模式统一走同源程序化体
     v186：加入成年霸王龙/无齿翼龙（tyranno/pteranodon），黏土模式不再加载旧 GLB 或旧内嵌 data URL */
  function clayBSpecies(seed) {
    var sid = String(seed == null ? "" : seed);
    var names = ["baryonyx", "dilopho", "tuojiang", "pachy", "proto", "tricera", "stego", "raptor", "pterodactyl", "tyranno", "pteranodon"];
    for (var i = 0; i < names.length; i++) {
      var nm = names[i];
      if (sid === nm || (sid.indexOf(nm) === 0 && !/[a-z]/i.test(sid.charAt(nm.length)))) return nm;
    }
    return sid.split(":")[0];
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

  /* ---------- v151：物种元数据 / 确定性哈希 / 花纹 / 发光小件 ---------- */
  function speciesInfo(seed) {
    var D = GLOBAL.DATA;
    if (!D || !D.SPECIES || seed == null) return null;
    var s = String(seed);
    if (D.SPECIES[s]) return D.SPECIES[s];
    var base = s.split(":")[0];
    return D.SPECIES[base] || null;
  }
  function hash01(seed, salt) {
    return rand01((hashStr(String(seed == null ? "x" : seed) + "|" + (salt || "")) % 9973) + 1.37);
  }
  function speciesPattern(opts, sp) {
    if (opts.pattern != null) return opts.pattern | 0;
    if (sp && sp.pattern != null) return sp.pattern | 0;
    return hashStr(String(opts.seed == null ? "x" : opts.seed)) % 4;
  }
  function speciesTier(opts, sp) {
    if (opts.tier != null) return clamp(opts.tier, 1, 4);
    return clamp((sp && sp.tier) || 1, 1, 4);
  }
  function glowBasic(hex) { return basicMat(hex); }
  /* 花纹/斑纹：沿躯干背侧加少量确定性装饰；pattern 0 也由 seed 决定是否长小疣点，
   * 保证无特征物种之间也有稳定差异（同 seed 结果不变）。 */
  function addBodyPattern(parts, pat, seed, c, s, cols, n) {
    var cnt = pat === 0 ? (hashStr(String(seed == null ? "x" : seed)) % 3 === 0 ? 2 : 0) : (n || 4);
    for (var i = 0; i < cnt; i++) {
      var u = hash01(seed, "patA" + i), v = hash01(seed, "patB" + i);
      var z = c[2] + (0.42 - 0.84 * (i + 0.5) / Math.max(1, cnt)) * s[2] * 1.15;
      if (pat === 1) {
        parts.push({ g: prim.box(1, 1, 1), c: cols[i % cols.length], p: [c[0], c[1] + s[1] * (0.28 + 0.12 * v), z], s: [s[0] * 0.78, s[1] * 0.09, s[2] * 0.07] });
      } else if (pat === 3) {
        parts.push({ g: prim.oct(Math.max(0.045, s[0] * 0.13)), c: cols[i % cols.length], p: [c[0] + (u - 0.5) * s[0] * 0.55, c[1] + s[1] * (0.25 + 0.2 * v), z], s: [0.7, 0.35, 1.3], r: [0, 0, 0] });
      } else {
        parts.push({ g: prim.sph(1, 6, 4), c: cols[i % cols.length], p: [c[0] + (u - 0.5) * s[0] * 0.62, c[1] + s[1] * (0.22 + 0.24 * v), z], s: [s[0] * 0.10, s[1] * 0.06, s[2] * 0.07] });
      }
    }
  }

  /* ---------- 蛋（stage 0）：按骨架/物种/花纹/特征生成不同蛋形，不再统一一颗 ---------- */
  function buildEgg(plan, opts, pal, s, sp) {
    opts = opts || {};
    var root = new T.Group();
    var inner = new T.Group();
    root.add(inner);
    var seed = opts.seed, pat = speciesPattern(opts, sp), P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var tier = speciesTier(opts, sp);
    var hueShift = hash01(seed, "eggH") * 0.06;
    var bodyC = pal.body, bellyC = pal.belly, accC = pal.accent;
    var shellC = mixHex(bellyC, bodyC, 0.35 + hash01(seed, "eggMix") * 0.25);
    var spotC = mixHex(accC, 0xffffff, 0.12);
    /* 各骨架蛋形不同：高瘦/扁宽/长椭圆/带棱等 */
    var prof = {
      ther: [0.50, 0.70, 0.50], rapt: [0.43, 0.74, 0.43], cera: [0.58, 0.60, 0.54], steg: [0.56, 0.54, 0.60],
      anky: [0.62, 0.52, 0.58], saur: [0.52, 0.78, 0.52], spin: [0.47, 0.75, 0.56], pter: [0.40, 0.68, 0.46]
    }[plan] || [0.50, 0.68, 0.50];
    var ps = clamp(P.s || 1, 0.78, 1.18);
    var sx = prof[0] * ps, sy = prof[1] * ps, sz = prof[2] * ps;
    var sh = new T.Mesh(prim.circle(Math.max(sx, sz) * 1.08, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
    var ep = [];
    ep.push({ g: prim.sph(1, 12, 9), c: shellC, p: [0, sy * 0.92, 0], s: [sx, sy, sz] });
    ep.push({ g: prim.sph(1, 8, 6), c: bodyC, p: [0, sy * 0.28, 0], s: [sx * 0.86, sy * 0.24, sz * 0.86] });
    /* 壳纹：按 pattern 0-3 生成斑点/条纹/菱形；每条蛋都不同 */
    if (pat === 1) {
      for (var i = 0; i < 4; i++) {
        var yy = 0.35 + i * 0.28;
        ep.push({ g: prim.torus(1, 0.035, 4, 14), c: accC, p: [0, yy * sy, 0], s: [sx * (0.7 + 0.25 * Math.sin(yy * Math.PI)), 0.5, sz * (0.7 + 0.25 * Math.sin(yy * Math.PI))], r: [Math.PI / 2, 0, 0] });
      }
    } else if (pat === 2 || pat === 3) {
      var spots = pat === 2 ? 7 : 5;
      for (var j = 0; j < spots; j++) {
        var a = hash01(seed, "ea" + j) * Math.PI * 2, el = 0.25 + hash01(seed, "ee" + j) * 0.95;
        var rr = Math.sqrt(Math.max(0, 1 - Math.pow((el - 0.92) / 0.82, 2)));
        var px = Math.cos(a) * sx * rr * 0.98, pz = Math.sin(a) * sz * rr * 0.98, py = el * sy;
        if (pat === 2) ep.push({ g: prim.sph(1, 6, 4), c: j % 2 ? spotC : accC, p: [px, py, pz], s: [sx * 0.14, sy * 0.12, sz * 0.14] });
        else ep.push({ g: prim.oct(Math.max(0.06, sx * 0.15)), c: j % 2 ? accC : spotC, p: [px, py, pz], s: [0.8, 1.0, 0.5], r: [hash01(seed, "er" + j) * 2, hash01(seed, "ez" + j) * 3, 0] });
      }
    } else {
      /* 无花纹蛋也按 seed 长 2-3 个小斑点，避免 137 只蛋全一样 */
      var dots = 2 + (hashStr(String(seed == null ? "x" : seed)) % 2);
      for (var d = 0; d < dots; d++) {
        var da = hash01(seed, "da" + d) * Math.PI * 2, de = 0.35 + hash01(seed, "de" + d) * 0.75;
        var dr = Math.sqrt(Math.max(0, 1 - Math.pow((de - 0.92) / 0.82, 2)));
        ep.push({ g: prim.sph(1, 6, 4), c: accC, p: [Math.cos(da) * sx * dr * 0.96, de * sy, Math.sin(da) * sz * dr * 0.96], s: [sx * 0.10, sy * 0.08, sz * 0.10] });
      }
    }
    /* 稀有度 tier 越高，壳上亮晶斑点越多 */
    for (var tq = 0; tq < tier - 1; tq++) {
      var ta = hash01(seed, "tierA" + tq) * Math.PI * 2, te = 0.4 + hash01(seed, "tierE" + tq) * 0.7;
      var trr = Math.sqrt(Math.max(0, 1 - Math.pow((te - 0.92) / 0.82, 2)));
      ep.push({ g: prim.oct(Math.max(0.045, sx * 0.08)), c: mixHex(accC, 0xffffff, 0.3), p: [Math.cos(ta) * sx * trr * 1.0, te * sy, Math.sin(ta) * sz * trr * 1.0], s: [0.8, 0.8, 0.6] });
    }
    /* 壳纹亮斑与裂纹 */
    ep.push({ g: prim.sph(1, 8, 5), c: mixHex(shellC, 0xffffff, 0.35), p: [-sx * 0.32, sy * 1.35, sz * 0.35], s: [sx * 0.32, sy * 0.15, sz * 0.28] });
    ep.push({ g: prim.box(sx * 0.06, sy * 0.34, sz * 0.06), c: mixHex(bodyC, 0x24160f, 0.35), p: [sx * 0.32, sy * 1.12, sz * 0.58], r: [0.3, 0, 0.3] });
    /* 物种特征从壳里冒尖：背板/小角/背帆/尾锤/翼芽/颈芽/绒毛 */
    if (plan === "steg") {
      var nP = Math.max(2, Math.min(6, F.plates || 4));
      for (var pi = 0; pi < nP; pi++) {
        var pz = (0.34 - pi * 0.7 / Math.max(1, nP - 1)) * sz;
        ep.push({ g: F.plateStyle === 1 ? prim.oct(0.11, 0) : prim.cone(0.11, 0.24, 4), c: accC, p: [0, sy * (1.55 + 0.1 * Math.cos(pi)), pz], s: [0.45, 1, 1] });
      }
    } else if (plan === "spin") {
      var sailH = (0.16 + 0.18 * clamp(P.sail || 1, 0.5, 1.2));
      ep.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, sy * 1.52, -sz * 0.1], s: [0.09, sailH, sz * 0.62] });
    } else if (plan === "cera") {
      var fr = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
      ep.push({ g: prim.cyl(0.28 * fr, 0.3 * fr, 0.08, 10), c: accC, p: [0, sy * 0.78, -sz * 0.82], r: [Math.PI / 2, 0, 0] });
      for (var hi = 0; hi < 3; hi++) ep.push({ g: prim.cone(0.05, 0.14 + 0.03 * (hi === 0 ? 1 : 0), 4), c: pal.horn, p: [(hi - 1) * sx * 0.42, sy * 1.25 + (hi === 1 ? 0.06 : 0), sz * (hi === 0 ? 0.2 : 0.05)] });
    } else if (plan === "anky") {
      var spN = Math.max(1, Math.min(4, F.spikes || 2));
      for (var ai = 0; ai < spN; ai++) ep.push({ g: prim.cone(0.07, 0.16, 4), c: pal.horn, p: [0, sy * 1.58, (0.25 - ai * 0.3) * sz] });
      if (F.club) ep.push({ g: prim.sph(0.12, 7, 5), c: accC, p: [0, sy * 0.28, -sz * 1.02] });
    } else if (plan === "pter") {
      for (var wi = -1; wi <= 1; wi += 2) ep.push({ g: prim.sph(1, 7, 4), c: accC, p: [wi * sx * 0.96, sy * 0.92, -sz * 0.1], s: [0.16, 0.26, 0.08], r: [0, 0, wi * 0.55] });
      if (F.crest) ep.push({ g: prim.cone(0.06, 0.2, 4), c: accC, p: [0, sy * 1.48, sz * 0.18], r: [-0.5, 0, 0] });
    } else if (plan === "saur") {
      var nk = clamp(P.neckLen || 1, 0.75, 1.55);
      ep.push({ g: prim.sph(1, 8, 6), c: bodyC, p: [0, sy * (1.42 + 0.08 * nk), sz * 0.26], s: [0.16, 0.26 * nk, 0.16] });
      ep.push({ g: prim.sph(1, 7, 5), c: headOr(bodyC, bellyC), p: [0, sy * (1.68 + 0.1 * nk), sz * 0.42], s: [0.15, 0.12, 0.17] });
    } else {
      /* 兽脚类/迅猛龙：小角、冠、牙尖从壳缝探出 */
      if (F.crest) {
        for (var ci = 0; ci < 2; ci++) ep.push({ g: prim.cone(0.07, 0.16, 4), c: accC, p: [(ci ? 1 : -1) * sx * 0.28, sy * 1.55, sz * 0.08] });
      }
      if (F.brow) for (var bi = -1; bi <= 1; bi += 2) ep.push({ g: prim.cone(0.05, 0.14, 4), c: accC, p: [bi * sx * 0.32, sy * 1.5, sz * 0.2], r: [-0.4, 0, bi * 0.35] });
      if (F.horn) ep.push({ g: prim.cone(0.06, 0.2, 5), c: pal.horn, p: [0, sy * 1.52, sz * 0.42], r: [0.4, 0, 0] });
    }
    if (F.feather || hashStr(String(seed || "x")) % 5 === 0) {
      for (var fi = 0; fi < 3; fi++) ep.push({ g: prim.sph(1, 6, 4), c: mixHex(bellyC, 0xffffff, 0.3), p: [(fi - 1) * sx * 0.36, sy * (1.62 + (fi === 1 ? 0.08 : 0)), (fi === 1 ? sz * 0.1 : -sz * 0.05)], s: [sx * 0.25, sy * 0.12, sz * 0.22] });
    }
    var bodyMesh = new T.Mesh(merge(ep), vcMat);
    inner.add(bodyMesh);
    root.scale.setScalar(s);
    root.userData = {
      dino: true, egg: true, inner: inner, legs: [], plan: "egg", speciesPlan: plan, stage: 0, seed: seed,
      scale: s, gear: null, aura: null, _gearSlots: {}, _auraHex: null
    };
    return root;
  }
  function headOr(a, b) { return b || a; }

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
    if (n.indexOf("fly") >= 0 || n.indexOf("soar") >= 0) return "fly";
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
  function tweakHex(hex, dh, ds, dl) {
    var c = new T.Color(hex);
    c.offsetHSL(dh || 0, ds || 0, dl || 0);
    return c.getHex();
  }
  /* v151b：把颜色提到最低亮度/饱和度，保证究极主体在亮底和暗底都看得清 */
  function ensureBright(hex, minL, satMul, minLum) {
    var c = new T.Color(hex), hsl = {};
    c.getHSL(hsl);
    hsl.s = clamp(hsl.s * (satMul == null ? 1.1 : satMul) + 0.04, 0.25, 0.92);
    hsl.l = Math.max(hsl.l, minL == null ? 0.55 : minL);
    c.setHSL(hsl.h, hsl.s, hsl.l);
    /* v151b：同时保证感知亮度（蓝紫在 HSL 高亮度下仍然偏暗），不够就继续提亮 */
    var target = minLum == null ? 0.36 : minLum;
    for (var k = 0; k < 8; k++) {
      var lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      if (lum >= target || hsl.l >= 0.88) break;
      hsl.l = Math.min(0.88, hsl.l + 0.045);
      c.setHSL(hsl.h, hsl.s, hsl.l);
    }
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
  var clayTexCache = {};
  function clayLinHex(hex) {
    var c = new T.Color(hex);
    if (c.convertSRGBToLinear) c.convertSRGBToLinear();
    return c;
  }
  function clayCanvasTexture(map) {
    try {
      var img = map && map.image;
      if (!img || !root.document || !root.document.createElement) return null;
      var key = String(map.uuid || map.id || "m") + "|clay";
      if (clayTexCache[key]) return clayTexCache[key];
      var w = img.width || img.videoWidth || 512, h = img.height || img.videoHeight || 512;
      var max = 256, sw = Math.min(w, max), sh = Math.min(h, max);
      var cv = root.document.createElement("canvas"); cv.width = sw; cv.height = sh;
      var ctx = cv.getContext("2d"); if (!ctx) return null;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      /* 先用较粗分辨率重采样一次，压掉写实高频细节（黏土玩具表面更干净） */
      var cv2 = root.document.createElement("canvas"); cv2.width = sw; cv2.height = sh;
      var ctx2 = cv2.getContext("2d");
      if (ctx2) {
        ctx2.imageSmoothingEnabled = true; ctx2.imageSmoothingQuality = "high";
        ctx2.drawImage(img, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.drawImage(cv2, 0, 0, sw, sh);
      } else ctx.drawImage(img, 0, 0, sw, sh);
      try {
        var imd = ctx.getImageData(0, 0, sw, sh), d = imd.data;
        var wr = 1.07, wg = 0.99, wb = 0.84; /* 暖调约 30%：红暖提亮、蓝紫压低 */
        for (var i = 0; i < d.length; i += 4) {
          var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
          var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = r + (lum - r) * CLAY.desat; g = g + (lum - g) * CLAY.desat; b = b + (lum - b) * CLAY.desat;
          r *= wr; g *= wg; b *= wb;
          d[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        }
        ctx.putImageData(imd, 0, 0);
      } catch (ePix) {}
      var tex = new T.CanvasTexture(cv);
      tex.flipY = map.flipY != null ? map.flipY : false;
      if (T.sRGBEncoding != null) tex.encoding = T.sRGBEncoding;
      tex.wrapS = map.wrapS; tex.wrapT = map.wrapT;
      tex.needsUpdate = true;
      clayTexCache[key] = tex;
      return tex;
    } catch (e) { return null; }
  }
  /* v179b：对复制出的 GLB 几何做“同位置顶点法线平均”，不增删顶点、不影响 skinIndex/skinWeight/UV，仅平滑着色让黏土更圆润 */
  function smoothClayGeometryNormals(geo) {
    try {
      var pos = geo.attributes.position, nor = geo.attributes.normal;
      if (!pos) return;
      if (!nor) { geo.computeVertexNormals(); nor = geo.attributes.normal; }
      var n = pos.count;
      if (!n) return;
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, minz = 1e9, maxz = -1e9;
      for (var i = 0; i < n; i++) {
        var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (z < minz) minz = z; if (z > maxz) maxz = z;
      }
      var maxDim = Math.max(maxx - minx, maxy - miny, maxz - minz) || 1;
      var eps = Math.max(1e-7, maxDim * 0.0016);
      var bins = {}, keys = new Array(n);
      for (var a = 0; a < n; a++) {
        var k = Math.round(pos.getX(a) / eps) + "," + Math.round(pos.getY(a) / eps) + "," + Math.round(pos.getZ(a) / eps);
        keys[a] = k;
        var b = bins[k] || (bins[k] = { x: 0, y: 0, z: 0, n: 0 });
        b.x += nor.getX(a); b.y += nor.getY(a); b.z += nor.getZ(a); b.n++;
      }
      var out = new Float32Array(n * 3);
      for (var c = 0; c < n; c++) {
        var v = bins[keys[c]];
        var len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
        out[c * 3] = v.x / len; out[c * 3 + 1] = v.y / len; out[c * 3 + 2] = v.z / len;
      }
      geo.setAttribute("normal", new T.Float32BufferAttribute(out, 3));
    } catch (e) {}
  }
  /* v179：翼龙单材质贴图改按顶点位置/骨骼权重上黏土顶点色（暖紫灰身体 + 珊瑚翼膜渐变 + 奶油喙） */
  function applyClayPterColors(mesh, pal) {
    try {
      var geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return false;
      var si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      if (!si || !sw || !mesh.skeleton || !mesh.skeleton.bones || !mesh.skeleton.bones.length) return false;
      var g = geo.clone(), pos = g.attributes.position, count = pos.count;
      smoothClayGeometryNormals(g);
      var colors = new Float32Array(count * 3);
      var bones = mesh.skeleton.bones;
      var lin = function (h) { var c = new T.Color(h); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
      var cBody = lin(pal.body), cAccent = lin(pal.accent), cHorn = lin(pal.horn), cEye = lin(0x241d2b);
      var cBelly = lin(pal.belly);
      var cWing = lin(pal.accent), cWingTip = lin(pal.accent).lerp(lin(0xffb08f), 0.5);
      var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      for (var xi = 0; xi < count; xi++) {
        var xv = pos.getX(xi), zv = pos.getZ(xi);
        if (xv < minX) minX = xv; if (xv > maxX) maxX = xv;
        if (zv < minZ) minZ = zv; if (zv > maxZ) maxZ = zv;
      }
      var spanX = Math.max(0.0001, Math.max(Math.abs(minX), Math.abs(maxX)));
      var zSpan = Math.max(0.0001, maxZ - minZ);
      for (var i = 0; i < count; i++) {
        var best = -1, bw = -1;
        var ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
        var js = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)];
        for (var k = 0; k < 4; k++) { if (ws[k] > bw) { bw = ws[k]; best = js[k]; } }
        var bone = bones[best];
        var bn = normBoneName(bone && bone.name);
        var ax = Math.abs(pos.getX(i));
        var wz = pos.getZ(i);
        var col;
        if (/eye/.test(bn)) col = cEye;
        else if (ax > spanX * 0.025) {
          /* 翼膜：从翼根到翼尖做柔和珊瑚渐变（避免硬边/三角纸片感） */
          var wingT = clamp((ax - spanX * 0.24) / (spanX * 0.22), 0, 1);
          var tipT = clamp((ax - spanX * 0.30) / (spanX * 0.70), 0, 1);
          var wingCol = cWing.clone().lerp(cWingTip, tipT * 0.62);
          col = cBody.clone().lerp(wingCol, wingT);
        }
        else if (wz > minZ + zSpan * 0.84 && ax < spanX * 0.32) col = cHorn;
        else if (/mouth|beak|jaw/.test(bn)) col = cHorn;
        else if (/ear|crest/.test(bn)) col = cAccent;
        else if (wz > minZ + zSpan * 0.66 && ax < spanX * 0.32) col = cBody.clone().lerp(cBelly, 0.35);
        else col = cBody;
        colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
      }
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.__owned = true;
      mesh.geometry = g;
      return true;
    } catch (e) { return false; }
  }
  /* v180：三角龙/剑龙/迅猛龙 GLB 黏土顶点色（按材质语义分区 + 平滑法线；不重绑骨骼） */
  function applyClayGenericColors(mesh, plan, pal, opts) {
    try {
      var geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return false;
      var mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      var mname = String((mats[0] && mats[0].name) || "");
      var g = geo.clone(), pos = g.attributes.position, count = pos.count;
      smoothClayGeometryNormals(g);
      var lin = function (h) { var c = new T.Color(h); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
      var cBody = lin(pal.body), cBelly = lin(pal.belly), cAccent = lin(pal.accent), cHorn = lin(pal.horn), cDark = lin(0x352b24);
      var base = cBody;
      if (plan === "cera") {
        if (/^purple$/i.test(mname)) base = cBody;
        else if (/^lightbrown$/i.test(mname)) base = cBelly;
        else if (/^brown$/i.test(mname)) base = cHorn;
        else base = cBody;
      } else if (plan === "steg") {
        if (/^darkbrown$/i.test(mname)) base = cBody;
        else if (/^brown$/i.test(mname)) base = cAccent;
        else if (/^lightbrown$/i.test(mname)) base = cBelly;
        else base = cBody;
      } else if (plan === "rapt") {
        if (/^brown$/i.test(mname)) base = cBody;
        else if (/^lightbrown$/i.test(mname)) base = cAccent;
        else if (/^black$/i.test(mname)) base = cDark;
        else base = cBody;
      }
      var colors = new Float32Array(count * 3);
      var v = new T.Vector3();
      var isBodyMesh = (plan === "cera" && /^purple$/i.test(mname)) || (plan === "steg" && /^darkbrown$/i.test(mname)) || (plan === "rapt" && /^brown$/i.test(mname));
      var dimsH = opts && opts._dims ? opts._dims.h : 1.6;
      var dimsD = opts && opts._dims ? opts._dims.d : 2.6;
      var dimsW = opts && opts._dims ? opts._dims.w : 1.2;
      for (var i = 0; i < count; i++) {
        var col = base;
        if (isBodyMesh) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          var y = v.y, z = v.z, ax = Math.abs(v.x);
          /* 腹部/前胸奶油色分区（各骨架体型不同用比例阈值） */
          var low = (y > dimsH * 0.20 && y < dimsH * 0.52 && z > -dimsD * 0.05 && z < dimsD * 0.34 && ax < dimsW * 0.32);
          var chest = (y > dimsH * 0.22 && y < dimsH * 0.72 && z > dimsD * 0.08 && z < dimsD * 0.33 && ax < dimsW * 0.28);
          if (low || chest) col = cBelly;
        }
        colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
      }
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.__owned = true;
      mesh.geometry = g;
      return true;
    } catch (e) { return false; }
  }
  /* v179b：霸王龙按材质语义 + 位置分区上顶点色（奶油腹扩到前胸/腹部，正面可辨），并平滑法线 */
  function applyClayTherColors(mesh, pal, opts) {
    try {
      var geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return false;
      var mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      var mname = String((mats[0] && mats[0].name) || "");
      var g = geo.clone(), pos = g.attributes.position, count = pos.count;
      smoothClayGeometryNormals(g);
      mesh.updateMatrixWorld && mesh.matrixWorld;
      var lin = function (h) { var c = new T.Color(h); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
      var cBody = lin(pal.body), cBelly = lin(pal.belly), cAccent = lin(pal.accent), cHorn = lin(pal.horn), cClaw = lin(0x3b3028);
      var base = cBody;
      if (/^lightyellow$/i.test(mname)) base = cHorn;
      else if (/^lightgreen$/i.test(mname)) base = cBelly;
      else if (/^red$/i.test(mname)) base = cAccent;
      else if (/^black$/i.test(mname)) base = cClaw;
      var colors = new Float32Array(count * 3);
      var v = new T.Vector3();
      var isGreen = /^green$/i.test(mname);
      var dimsH = opts && opts._dims ? opts._dims.h : 1.85;
      var dimsD = opts && opts._dims ? opts._dims.d : 3.8;
      var dimsW = opts && opts._dims ? opts._dims.w : 0.98;
      for (var i = 0; i < count; i++) {
        var col = base;
        if (isGreen) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          var y = v.y, z = v.z, ax = Math.abs(v.x);
          /* 下腹/腹部（含胸部下方到腹底；不把整条后腿染白） */
          var lowBelly = (z > -dimsD * 0.09 && z < dimsD * 0.29 && y > dimsH * 0.35 && y < dimsH * 0.52);
          /* 前胸中央：正面可见奶油腹 */
          var frontChest = (z > dimsD * 0.055 && z < dimsD * 0.30 && y > dimsH * 0.27 && y < dimsH * 0.74 && ax < dimsW * 0.35);
          /* 颈部下方浅奶油过渡 */
          var throat = (z > dimsD * 0.20 && z < dimsD * 0.40 && y > dimsH * 0.30 && y < dimsH * 0.64 && ax < dimsW * 0.22);
          if (lowBelly || frontChest || throat) col = cBelly;
        }
        colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
      }
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.__owned = true;
      mesh.geometry = g;
      return true;
    } catch (e) { return false; }
  }
  function rigMaterial(pal, m, opts, mesh, plan) {
    var clay = !!(opts && opts.clay);
    if (clay) {
      var nm;
      if (plan === "ther" && m && !m.map) {
        var mn = String(m.name || "");
        var tcol;
        if (/^black$/i.test(mn)) tcol = 0x3b3028;
        else if (/^lightyellow$/i.test(mn)) tcol = pal.horn;
        else if (/^lightgreen$/i.test(mn)) tcol = pal.belly;
        else if (/^red$/i.test(mn)) tcol = pal.accent;
        else if (/^green$/i.test(mn)) tcol = pal.body;
        else tcol = pal.body;
        nm = new T.MeshStandardMaterial({ color: clayLinHex(tcol), roughness: CLAY.roughness, metalness: CLAY.metalness });
        nm.skinning = true;
        nm.__owned = true;
        return nm;
      }
      if (m && m.map) {
        var ctex = clayCanvasTexture(m.map);
        nm = new T.MeshStandardMaterial({
          map: ctex || m.map, color: clayLinHex(ctex ? mixHex(0xffffff, pal.body, 0.30) : mixHex(0xffffff, pal.body, 0.55)),
          roughness: CLAY.roughness, metalness: CLAY.metalness
        });
      } else {
        var c = (m && m.color) || new T.Color(0x888888);
        var mx = Math.max(c.r, c.g, c.b);
        var isEye = false, col;
        var mname = String((m && m.name) || "");
        if (/eye/i.test(mname)) { col = 0x241d22; isEye = true; }
        else if (mx < 0.025) col = 0x342b26;
        else if (/black/i.test(mname)) col = 0x3b3028;
        else if (/red/i.test(mname)) col = pal.accent;
        else if (c.r > c.g * 1.7 && c.r > c.b * 1.7) col = pal.accent;
        else if (mx > 0.30) col = pal.belly;
        else if (mx > 0.09) col = pal.accent;
        else col = pal.body;
        nm = new T.MeshStandardMaterial({ color: clayLinHex(col), roughness: isEye ? CLAY.eyeRoughness : CLAY.roughness, metalness: CLAY.metalness });
        if (isEye) nm.__clayEye = true;
      }
      nm.skinning = true;
      nm.__owned = true;
      return nm;
    }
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
    var stage = 2; /* v151：真 GLB 只用于成年阶段；幼年/机甲/究极走各自独立构建 */
    var palUse = pal;
    var sp = speciesInfo(opts.seed);
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var model = T.SkeletonUtils.clone(gltf.scene);
    model.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(model);
    var size = box.getSize(new T.Vector3());
    var k = def.h / Math.max(0.001, size.y);
    var sx = 1, sy = 1, sz = 1;
    var wrap = new T.Group(), holder = new T.Group();
    holder.add(model);
    model.scale.setScalar(k);
    model.position.set(-(box.min.x + box.max.x) * 0.5 * k, -box.min.y * k, 0);
    holder.scale.set(sx, sy, sz);
    wrap.add(holder);
    model.updateMatrixWorld(true);
    var clayDims = { w: size.x * k, h: def.h, d: size.z * k };
    model.traverse(function (o) {
      if (!o.isMesh) return;
      if (opts.clay && plan === "pter" && applyClayPterColors(o, palUse)) {
        o.material = claySkinMat;
        return;
      }
      if (opts.clay && plan === "ther" && applyClayTherColors(o, palUse, { _dims: clayDims })) {
        o.material = claySkinMat;
        return;
      }
      if (opts.clay && (plan === "cera" || plan === "steg" || plan === "rapt") && applyClayGenericColors(o, plan, palUse, { _dims: clayDims })) {
        o.material = claySkinMat;
        return;
      }
      if (Array.isArray(o.material)) o.material = o.material.map(function (m) { return rigMaterial(palUse, m, opts, o, plan); });
      else o.material = rigMaterial(palUse, o.material, opts, o, plan);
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
    /* v151：成年真模型读物种 p 做骨骼比例（动画只含位移/旋转，不改缩放，骨骼缩放能保持） */
    var bipedPlan = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter");
    var legR = pick(["backuplegr", "rightlegb"]), legL = pick(["backuplegl", "leftlegb"]);
    var frontR = pick(["frontuplegr", "rightlegf"]), frontL = pick(["frontuplegl", "leftlegf"]);
    var armR = pick(["frontlowlegr", "righthand", "frontuplegr"]), armL = pick(["frontlowlegl", "lefthand", "frontuplegl"]);
    var neckB = pick(["neck"]);
    /* v174b：rigged 飞行收腿/拍翼用骨骼（保留引用，飞行时在 mixer.update 之后覆盖旋转，落地恢复） */
    var shinR = pick(["backlowlegr"]), shinL = pick(["backlowlegl"]);
    var footR = pick(["backfootr"]), footL = pick(["backfootl"]);
    var frontLowR = pick(["frontlowlegr"]), frontLowL = pick(["frontlowlegl"]);
    var frontFootR = pick(["frontfootr"]), frontFootL = pick(["frontfootl"]);
    var foldLegs = [];
    function addFoldLeg(b, kind) { if (b && !foldLegs.some(function (x) { return x.bone === b; })) foldLegs.push({ bone: b, kind: kind }); }
    addFoldLeg(legR, "upper"); addFoldLeg(legL, "upper");
    if (!bipedPlan) {
      addFoldLeg(frontR, "upper"); addFoldLeg(frontL, "upper");
      addFoldLeg(frontLowR, "lower"); addFoldLeg(frontLowL, "lower");
      addFoldLeg(frontFootR, "foot"); addFoldLeg(frontFootL, "foot");
    }
    if (shinR !== legR) addFoldLeg(shinR, "lower");
    if (shinL !== legL) addFoldLeg(shinL, "lower");
    addFoldLeg(footR, "foot"); addFoldLeg(footL, "foot");
    var flyWings = [], seenWing = {};
    function addFlyWing(b, side) { if (!b || seenWing[b.uuid]) return; if (foldLegs.some(function (x) { return x.bone === b; })) return; seenWing[b.uuid] = true; flyWings.push({ bone: b, side: side }); }
    if (plan === "pter" || plan === "spin") {
      addFlyWing(armR, 1); addFlyWing(armL, -1);
      addFlyWing(boneList.handR, 1); addFlyWing(boneList.handL, -1);
    }
    boneList.legR = legR; boneList.legL = legL; boneList.frontR = frontR; boneList.frontL = frontL;
    boneList.foldLegs = foldLegs; boneList.flyWings = flyWings;
    var headK = clamp(P.head || 1, 0.75, 1.38);
    if (boneList.head) boneList.head.scale.multiplyScalar(headK);
    var tailK = clamp(P.tail || 1, 0.7, 1.45);
    if (boneList.tailChain.length) boneList.tailChain[0].scale.multiplyScalar(tailK);
    var legK = clamp(P.leg || 1, 0.82, 1.15);
    [legR, legL].forEach(function (b) { if (b) b.scale.multiplyScalar(legK); });
    if (!bipedPlan) [frontR, frontL].forEach(function (b) { if (b) b.scale.multiplyScalar(legK); });
    if (bipedPlan) {
      var armK = plan === "pter" ? clamp(P.wing || 1, 0.78, 1.35) : clamp(P.arm || 1, 0.45, 1.35);
      [armR, armL].forEach(function (b) { if (b) b.scale.multiplyScalar(armK); });
    }
    if (plan === "saur" && neckB) neckB.scale.multiplyScalar(0.9 + 0.12 * clamp(P.neckLen || 1, 0.75, 1.55));
    var dims = { w: size.x * k * sx, h: def.h * sy, d: size.z * k * sz };
    var rig = {
      model: model, holder: holder, wrap: wrap, mixer: mixer, actions: actions, clay: !!opts.clay, plan: plan, pal: palUse,
      current: actions.idle ? "idle" : "", currentAction: actions.idle || null,
      animTime: 0, lastT: null, oneShot: null, tiredAnim: null,
      dims: dims, k: k, sx: sx, sy: sy, sz: sz, stage: stage, plan: plan,
      gearScale: clamp(def.h / 1.7, 0.62, 1.15),
      headBoost: 1,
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
    buildRigDecor(rootObj, rig, plan, opts, pal);
    if (opts.clay) { try { addClayRigEyes(rootObj, rig, plan, pal, opts); } catch (eEyes) {} }
    markNoCull(rootObj);
    return rig;
  }
  function buildRigGear(rootObj, rig) {
    var u = rootObj.userData, slots = u._gearSlots || {};
    var grp = new T.Group(), any = false;
    var gearMat = rig && rig.clay ? clayMat : vcMat;
    rig.gearSlots = {};
    for (var slot in slots) {
      if (!slots[slot] || !slots[slot].length) continue;
      var nm = MODEL_GEAR_NOMINAL[slot] || [0, 0, 0];
      var geo = merge(slots[slot], rig && rig.clay ? { linear: true } : null);
      geo.translate(-nm[0], -nm[1], -nm[2]);
      var sg = new T.Group();
      sg.add(new T.Mesh(geo, gearMat));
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
  /* ===== v151：成年真模型的物种特征（骨骼比例在 makeRig 里已按 p 调；这里生成 flags 专属几何件） =====
   * 背板/背帆/背刺/羽冠/颈盾/角/尾锤/花纹都挂到骨骼或背脊采样点上，随真模型动画一起动；
   * 头/颈/胸/尾装备挂点仍留白，不覆盖 7 槽装备。 */
  function boneWrapPos(rig, b) {
    if (!b) return null;
    var v = new T.Vector3();
    b.getWorldPosition(v);
    rig.wrap.worldToLocal(v);
    return v;
  }
  function rigBoneAnchor(rootObj, rig, bone, wrapRestPos) {
    if (!bone) return null;
    rootObj.updateMatrixWorld(true);
    var w = new T.Vector3(wrapRestPos.x, wrapRestPos.y, wrapRestPos.z);
    rig.wrap.localToWorld(w);
    var local = w.clone().applyMatrix4(new T.Matrix4().copy(bone.matrixWorld).invert());
    var wrapQ = new T.Quaternion(), boneQ = new T.Quaternion();
    rig.wrap.getWorldQuaternion(wrapQ);
    bone.getWorldQuaternion(boneQ);
    var anchor = new T.Object3D();
    anchor.position.copy(local);
    anchor.quaternion.copy(boneQ.invert().multiply(wrapQ));
    if (rig && rig.clay) {
      /* 黏土模式：反除骨骼缩放，避免 GLB 骨骼 36× 缩放把附加特征放大成巨片 */
      var bs = new T.Vector3(), rs = new T.Vector3();
      bone.getWorldScale(bs); rootObj.getWorldScale(rs);
      anchor.scale.set((rs.x || 1) / (bs.x || 1), (rs.y || 1) / (bs.y || 1), (rs.z || 1) / (bs.z || 1));
    }
    bone.add(anchor);
    return anchor;
  }
  /* v179：GLB 黏土恐龙的大眼高光（每只眼 2 个白点，roughness 0.25）。
     不重绑骨骼：挂到 Head 骨的锚点并反除骨骼缩放（避免 36× 骨骼把小球放大成巨物）。 */
  function rigClayAnchor(rootObj, rig, bone, restPos) {
    if (!bone) return null;
    rootObj.updateMatrixWorld(true);
    var w = new T.Vector3(restPos.x, restPos.y, restPos.z);
    rig.wrap.localToWorld(w);
    var local = w.clone().applyMatrix4(new T.Matrix4().copy(bone.matrixWorld).invert());
    var wrapQ = new T.Quaternion(), boneQ = new T.Quaternion();
    rig.wrap.getWorldQuaternion(wrapQ); bone.getWorldQuaternion(boneQ);
    var ws = new T.Vector3(); bone.getWorldScale(ws);
    var anchor = new T.Object3D();
    anchor.position.copy(local);
    anchor.quaternion.copy(boneQ.invert().multiply(wrapQ));
    anchor.scale.set(1 / (ws.x || 1), 1 / (ws.y || 1), 1 / (ws.z || 1));
    bone.add(anchor);
    return anchor;
  }
  function addClayRigEyes(rootObj, rig, plan, pal, opts) {
    if (!rig || !rig.dims) return;
    var dims = rig.dims;
    if (plan !== "pter" && plan !== "ther" && plan !== "cera" && plan !== "steg" && plan !== "rapt") return;
    var headBone = rig.boneList && rig.boneList.head;
    var headPos = headBone ? boneWrapPos(rig, headBone) : new T.Vector3(0, dims.h * 0.82, dims.d * 0.2);
    if (!headPos) headPos = new T.Vector3(0, dims.h * 0.82, dims.d * 0.2);
    var eyes = [];
    for (var side = -1; side <= 1; side += 2) {
      var ec;
      if (plan === "ther") {
        /* Trex GLB 无独立眼睛材质：头骨前侧挂暗色圆眼 + 2 白点高光 */
        ec = new T.Vector3(
          headPos.x + side * dims.w * 0.185,
          headPos.y + dims.h * 0.062,
          headPos.z + dims.d * 0.062
        );
      } else if (plan === "pter") {
        /* 翼龙：按蒙皮后头部比例定位（眼骨 rest 位置在绑定姿态下偏移，不直接使用） */
        ec = new T.Vector3(
          headPos.x + side * dims.h * 0.150,
          headPos.y + dims.h * 0.220,
          headPos.z + dims.d * 0.272
        );
      } else if (plan === "cera") {
        /* v180c：三角龙眼球收小并往眼窝内嵌，不再像两颗凸出脸侧的黑球 */
        ec = new T.Vector3(
          headPos.x + side * dims.w * 0.226,
          headPos.y + dims.h * 0.052,
          headPos.z + dims.d * 0.046
        );
      } else if (plan === "steg") {
        ec = new T.Vector3(
          headPos.x + side * dims.w * 0.18,
          headPos.y + dims.h * 0.050,
          headPos.z + dims.d * 0.006
        );
      } else { /* rapt */
        ec = new T.Vector3(
          headPos.x + side * dims.w * 0.22,
          headPos.y + dims.h * 0.060,
          headPos.z + dims.d * 0.022
        );
      }
      eyes.push({ center: ec, side: side, addDark: true });
    }
    var rs = new T.Vector3(); rootObj.getWorldScale(rs);
    var rsy = Math.max(0.05, Math.abs(rs.y) || 1);
    var anchor = rigClayAnchor(rootObj, rig, headBone, headPos);
    if (!anchor) { anchor = new T.Group(); rootObj.add(anchor); }
    var rEye = Math.max(0.018, dims.h * rsy * (plan === "ther" ? 0.024 : (plan === "pter" ? 0.034 : (plan === "cera" ? 0.0185 : (plan === "steg" ? 0.030 : 0.034)))));
    var eyeFlat = plan === "cera" ? 0.60 : 0.70;
    var hiZ = plan === "cera" ? 0.50 : 0.62;
    var hi2Z = plan === "cera" ? 0.045 : 0.06;
    var parts = [];
    eyes.forEach(function (e) {
      var rel = new T.Vector3(e.center.x - headPos.x, e.center.y - headPos.y, e.center.z - headPos.z).multiplyScalar(rsy);
      parts.push({ g: prim.sph(1, 10, 8), c: 0x241d22, p: [rel.x, rel.y, rel.z], s: [rEye * 0.9, rEye * 1.05, rEye * eyeFlat] });
      var bx = rel.x, by = rel.y, bz = rel.z + rEye * hiZ;
      parts.push({ g: prim.sph(1, 8, 6), c: 0xffffff, p: [bx - rEye * 0.28, by + rEye * 0.30, bz], s: [rEye * 0.40, rEye * 0.40, rEye * 0.22] });
      parts.push({ g: prim.sph(1, 6, 5), c: 0xffffff, p: [bx + rEye * 0.10, by + rEye * 0.02, bz + rEye * hi2Z], s: [rEye * 0.19, rEye * 0.19, rEye * 0.12] });
    });
    var geo = merge(parts, { linear: true });
    var mesh = new T.Mesh(geo, clayGlossVC);
    anchor.add(mesh);
    if (rig.decor) rig.decor.clayEyes = mesh; else rig.clayEyes = mesh;
    if (plan === "rapt") {
      /* v180：迅猛龙羽毛/镰爪用头/手骨锚点贴合，不生成悬空 decor pins */
      try {
        var lin2 = function (h) { var c = new T.Color(h); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
        /* v180c：成年迅猛龙头冠改成 5 枚连贯可辨的叶片状羽片（珊瑚/奶油相间、基部嵌进头顶、向后上方扇开），不再是积木状圆锥块 */
        var coralA = lin2(mixHex(pal.accent, 0xe27a54, 0.62));
        var creamA = lin2(mixHex(pal.accent, 0xfff2dd, 0.62));
        var fparts = [];
        /* 扇形：左右向外扇（rz）同时外层更向后扫（rx），正/侧/3-4 都能数出 5 枚羽片 */
        var fLenArr = [0.18, 0.22, 0.255, 0.22, 0.18];
        for (var fi = -2; fi <= 2; fi++) {
          var rk = fi, aRk = Math.abs(fi);
          var Ltot = fLenArr[fi + 2] * rsy, halfL = Ltot * 0.5;
          var rxJ = -0.36 - aRk * 0.10;
          var rzJ = -rk * 0.30;
          var cosRx = Math.cos(rxJ);
          var dX = -Math.sin(rzJ) * cosRx, dY = Math.cos(rzJ) * cosRx, dZ = Math.sin(rxJ) * Math.cos(rzJ);
          var bx = rk * 0.036 * rsy, by = (0.062 - aRk * 0.006) * rsy, bz = (-0.050 - aRk * 0.014) * rsy;
          fparts.push({
            g: prim.sph(1, 9, 6), c: (rk % 2 === 0 ? coralA : creamA),
            p: [bx + dX * halfL, by + dY * halfL, bz + dZ * halfL],
            r: [rxJ, 0, rzJ],
            s: [(0.044 - aRk * 0.003) * rsy, halfL * 1.06, (0.026 - aRk * 0.002) * rsy]
          });
        }
        var fgeo = merge(fparts, { linear: true });
        var fmesh = new T.Mesh(fgeo, clayMat);
        if (headBone) { var fa = rigClayAnchor(rootObj, rig, headBone, headPos); if (fa) { fmesh.position.set(0, 0, 0); fa.add(fmesh); } else rootObj.add(fmesh); }
        else rootObj.add(fmesh);
        /* 两侧手部小镰爪 */
        var handBones = [];
        if (rig.boneList) { if (rig.boneList.handR) handBones.push({ b: rig.boneList.handR, side: 1 }); if (rig.boneList.handL) handBones.push({ b: rig.boneList.handL, side: -1 }); }
        handBones.forEach(function (hb) {
          try {
            var bp = boneWrapPos(rig, hb.b);
            if (!bp) return;
            var ha = rigClayAnchor(rootObj, rig, hb.b, bp);
            if (!ha) return;
            var cg = merge([{ g: prim.cone(1, 1, 4), c: 0xf5e8c8, p: [0, 0, 0], r: [1.35, 0, 0], s: [dims.h * 0.022 * rsy, dims.h * 0.115 * rsy, dims.h * 0.022 * rsy] }], { linear: true });
            ha.add(new T.Mesh(cg, clayMat));
          } catch (eH) {}
        });
      } catch (eFeat) {}
    }
  }
  function buildRigDecor(rootObj, rig, plan, opts, pal) {
    if (!rig) return;
    opts = opts || {};
    var sp = speciesInfo(opts.seed);
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var seed = opts.seed, pat = speciesPattern(opts, sp);
    var dims = rig.dims, bl = rig.boneList || {};
    var grp = new T.Group();
    rootObj.add(grp);
    var decorMat = (opts.clay && rig.clay) ? clayMat : vcMat;
    var dec = { root: grp, pins: [], anchors: [] };
    /* v179b：黏土原型霸王龙/翼龙不要悬浮背刺/头饰等多余部件；直接清空 decor（眼睛高光单独挂） */
    if (opts.clay && (plan === "ther" || plan === "pter" || plan === "cera" || plan === "steg" || plan === "rapt" || plan === "anky")) { rig.decor = dec; return; }
    var accC = pal.accent, hornC = pal.horn, bodyC = pal.body, bellyC = pal.belly;
    var darkC = mixHex(accC, 0x24160f, 0.5);
    var hr = Math.min(dims.h * 0.22, Math.max(0.16, dims.w * 0.42));
    function addPin(parts, t, yOff) {
      if (!parts || !parts.length) return;
      var m = new T.Mesh(merge(parts, decorMat === clayMat ? { linear: true } : null), decorMat);
      grp.add(m);
      dec.pins.push({ mesh: m, t: t, yOff: (yOff || 0) + dims.h * 0.018 });
    }
    function addBound(bone, restPos, parts) {
      if (!bone || !parts || !parts.length) return;
      var anchor = rigBoneAnchor(rootObj, rig, bone, restPos);
      if (!anchor) return;
      var m = new T.Mesh(merge(parts, decorMat === clayMat ? { linear: true } : null), decorMat);
      anchor.add(m);
      dec.anchors.push({ anchor: anchor, mesh: m });
    }
    /* ---- 头部特征（挂 Head 骨） ---- */
    var headPos = bl.head ? boneWrapPos(rig, bl.head) : new T.Vector3(0, dims.h * 0.82, dims.d * 0.2);
    var hp = [];
    if (plan === "cera") {
      var frill = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
      var hornN = F.horns != null ? F.horns : 3;
      if (frill >= 0.35) {
        hp.push({ g: prim.cyl(0.85 * hr * frill, 0.9 * hr * frill, 0.18 * hr, 12), c: accC, p: [0, 0.05 * hr, -0.5 * hr], r: [Math.PI / 2, 0, 0] });
        for (var fi = 0; fi < 5; fi++) {
          var fa = 0.5 + fi * 0.55;
          hp.push({ g: prim.cone(0.15 * hr, 0.34 * hr, 4), c: hornC, p: [Math.cos(fa) * 0.82 * hr * frill, 0.05 * hr + Math.sin(fa) * 0.82 * hr * frill, -0.58 * hr], r: [Math.PI / 2, 0, 0] });
        }
      }
      if (hornN >= 2) for (var hj = -1; hj <= 1; hj += 2) hp.push({ g: prim.cone(0.17 * hr, 0.95 * hr, 5), c: hornC, p: [hj * 0.42 * hr, 0.5 * hr, 0.16 * hr], r: [-0.45, 0, hj * -0.22] });
      if (hornN >= 1) hp.push({ g: prim.cone(0.15 * hr, hornN >= 3 ? 0.6 * hr : 0.4 * hr, 5), c: hornC, p: [0, 0.05 * hr, 1.1 * hr], r: [0.35, 0, 0] });
    } else if (plan === "ther") {
      if (F.brow) for (var bh = -1; bh <= 1; bh += 2) hp.push({ g: prim.cone(0.15 * hr, 0.46 * hr, 4), c: accC, p: [bh * 0.44 * hr, 0.46 * hr, 0.18 * hr], r: [-0.5, 0, bh * 0.3] });
      if (F.crest) for (var ch = -1; ch <= 1; ch += 2) hp.push({ g: prim.cone(0.26 * hr, 0.55 * hr, 4), c: accC, p: [ch * 0.26 * hr, 0.55 * hr, 0.02 * hr], s: [0.35, 1, 1.1] });
      if (F.horn) hp.push({ g: prim.cone(0.16 * hr, 0.42 * hr, 5), c: hornC, p: [0, 0.1 * hr, 1.05 * hr], r: [0.35, 0, 0] });
    } else if (plan === "rapt") {
      if (F.feather || F.crest) for (var rk = 0; rk < 3; rk++) hp.push({ g: prim.cone(0.14 * hr, 0.62 * hr, 4), c: accC, p: [(rk - 1) * 0.2 * hr, 0.62 * hr, -0.06 * hr], r: [-0.95, 0, (rk - 1) * 0.28] });
      else hp.push({ g: prim.cone(0.11 * hr, 0.36 * hr, 4), c: accC, p: [0, 0.58 * hr, -0.04 * hr], r: [-0.9, 0, 0] });
    } else if (plan === "anky") {
      for (var ah = -1; ah <= 1; ah += 2) hp.push({ g: prim.cone(0.14 * hr, 0.46 * hr, 4), c: hornC, p: [ah * 0.68 * hr, 0.22 * hr, -0.05 * hr], r: [0, 0, ah * -0.95] });
      if (F.horn) hp.push({ g: prim.cone(0.16 * hr, 0.4 * hr, 5), c: hornC, p: [0, -0.12 * hr, 1.0 * hr], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      if (F.horn) hp.push({ g: prim.cone(0.13 * hr, 0.3 * hr, 5), c: hornC, p: [0, 0.56 * hr, 0.3 * hr] });
    } else if (plan === "spin") {
      hp.push({ g: prim.cone(0.14 * hr, 0.55 * hr, 4), c: accC, p: [0, 0.58 * hr, -0.06 * hr], r: [-0.85, 0, 0] });
    } else if (plan === "pter") {
      if (F.crest) hp.push({ g: prim.cone(0.16 * hr, 0.55 * hr, 5), c: accC, p: [0, 0.58 * hr, -0.2 * hr], r: [-1.05, 0, 0] });
    } else if (plan === "saur" && F.crest) {
      hp.push({ g: prim.cyl(0.52 * hr, 0.55 * hr, 0.16 * hr, 10), c: accC, p: [0, 0.42 * hr, -0.02 * hr], r: [Math.PI / 2, 0, 0] });
    }
    addBound(bl.head, headPos, hp);

    /* ---- 背脊沿线特征（挂背脊采样链 pin，随动画弯曲） ---- */
    var hasFeat = false;
    if (plan === "steg") {
      var pn = Math.max(2, Math.min(7, F.plates || 5));
      var pStyle2 = F.plateStyle || 0;
      for (var pi = 0; pi < pn; pi++) {
        var tt = 0.1 + 0.84 * (pn === 1 ? 0.5 : pi / (pn - 1));
        var big = pi % 2 === 0;
        var hh = dims.h * (big ? 0.21 : 0.15);
        var plateParts = [];
        if (pStyle2 === 1) plateParts.push({ g: prim.oct(hh * 0.55, 0), c: accC, p: [0, hh * 0.5, 0], s: [0.3, 1.2, 0.7] });
        else plateParts.push({ g: prim.cone(hh * (pStyle2 === 2 ? 0.5 : 0.44), pStyle2 === 2 ? hh * 1.45 : hh * 1.1, 4), c: accC, p: [0, hh * 0.55, 0], s: [0.3, 1, 1] });
        if (pi % 2) plateParts.push({ g: prim.oct(hh * 0.16, 0), c: hornC, p: [0, hh * 0.2, 0] });
        addPin(plateParts, tt);
      }
      hasFeat = true;
    } else if (plan === "spin") {
      var sailP = clamp(P.sail || 1, 0.5, 1.2);
      for (var si = 0; si < 4; si++) {
        var st = 0.12 + si * 0.17;
        var shh = dims.h * (si === 1 || si === 2 ? 0.42 : 0.3) * sailP;
        var fp = [
          { g: prim.sph(1, 10, 6), c: accC, p: [0, shh * 0.42, 0], s: [Math.max(0.04, dims.w * 0.055), shh * 0.5, dims.d * 0.14] },
          { g: prim.cone(0.04 * dims.h, shh * 0.5, 4), c: darkC, p: [0, shh * 0.75, 0] }
        ];
        addPin(fp, st);
      }
      hasFeat = true;
    } else if (plan === "anky") {
      var sn = Math.max(1, Math.min(4, F.spikes || 2));
      for (var ai = 0; ai < 3; ai++) {
        var at2 = 0.16 + ai * 0.2;
        var ap = [];
        if (ai < sn) for (var ad = -1; ad <= 1; ad += 2) ap.push({ g: prim.cone(0.05 * dims.h, 0.16 * dims.h, 4), c: hornC, p: [ad * dims.w * 0.34, 0.03 * dims.h, 0], r: [0, 0, ad * -1.05] });
        ap.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 0.01 * dims.h, 0], s: [dims.w * 0.24, 0.05 * dims.h, dims.d * 0.06] });
        addPin(ap, at2);
      }
      if (F.club && bl.tailChain && bl.tailChain.length) {
        var tipB = bl.tailChain[bl.tailChain.length - 1];
        var tipPos = boneWrapPos(rig, tipB) || headPos;
        var cp = [
          { g: prim.sph(0.2 * dims.h, 9, 7), c: accC, p: [0, 0, -0.06 * dims.d], s: [0.9, 0.85, 0.9] },
          { g: prim.cone(0.05 * dims.h, 0.16 * dims.h, 4), c: hornC, p: [0, 0.16 * dims.h, -0.06 * dims.d] }
        ];
        for (var ck = 0; ck < 4; ck++) {
          var ca = ck * Math.PI / 2 + 0.6;
          cp.push({ g: prim.cone(0.045 * dims.h, 0.14 * dims.h, 4), c: hornC, p: [Math.cos(ca) * 0.16 * dims.h, Math.sin(ca) * 0.16 * dims.h, -0.06 * dims.d], r: [0, 0, -ca + Math.PI / 2] });
        }
        addBound(tipB, tipPos, cp);
      }
      hasFeat = true;
    } else if (plan === "ther") {
      if (F.spikes) {
        for (var ti = 0; ti < 4; ti++) addPin([{ g: prim.cone(0.05 * dims.h, 0.11 * dims.h, 4), c: accC, p: [0, 0.055 * dims.h, 0] }], 0.18 + ti * 0.14);
        hasFeat = true;
      }
    } else if (plan === "rapt") {
      if (F.feather) {
        for (var ri = 0; ri < 4; ri++) addPin([{ g: prim.cone(0.05 * dims.h, 0.15 * dims.h, 4), c: accC, p: [0, 0.07 * dims.h, 0], r: [-0.55, 0, 0] }], 0.18 + ri * 0.15);
        hasFeat = true;
      }
    } else if (plan === "saur") {
      for (var sr = 0; sr < 4; sr++) addPin([{ g: prim.cone(0.05 * dims.h, 0.10 * dims.h, 4), c: accC, p: [0, 0.05 * dims.h, 0] }], 0.16 + sr * 0.16);
      hasFeat = true;
    }
    /* 未知/无特征物种：按 id 哈希加 1-2 个小背刺，保证确定性的几何差异 */
    if (!hasFeat) {
      var hcnt = 1 + (hashStr(String(seed == null ? "x" : seed)) % 2);
      for (var hy = 0; hy < hcnt; hy++) addPin([{ g: prim.cone(0.045 * dims.h, (0.09 + 0.02 * hy) * dims.h, 4), c: accC, p: [0, 0.05 * dims.h, 0] }], 0.22 + hy * 0.16);
    }
    /* 花纹：按 pattern 在背脊加斑点/菱形/条纹 */
    if (pat === 1) {
      for (var s1 = 0; s1 < 3; s1++) addPin([{ g: prim.box(dims.w * 0.7, 0.025 * dims.h, Math.max(0.04, dims.d * 0.035)), c: accC, p: [0, 0.012 * dims.h, 0] }], 0.25 + s1 * 0.2);
    } else if (pat === 2 || pat === 3) {
      for (var s2 = 0; s2 < 4; s2++) {
        var sp = pat === 3 ? prim.oct(0.055 * dims.h, 0) : prim.sph(0.05 * dims.h, 6, 4);
        addPin([{ g: sp, c: s2 % 2 ? darkC : accC, p: [0, 0.025 * dims.h, 0], s: pat === 3 ? [0.8, 0.4, 1.3] : [1, 0.5, 1.2] }], 0.24 + s2 * 0.16);
      }
    }
    /* id 哈希微差异：同特征物种也按 seed 长出 1-3 个小背棱，保证确定性几何差异 */
    var adn = hashStr(String(seed == null ? "x" : seed)) % 3;
    for (var adi = 0; adi <= adn; adi++) addPin([{ g: prim.cone(0.028 * dims.h, 0.065 * dims.h, 4), c: darkC, p: [0, 0.032 * dims.h, 0] }], 0.2 + adi * 0.13);
    rig.decor = dec;
    updateRigDecor(rootObj);
  }
  function updateRigDecor(rootObj) {
    var u = rootObj && rootObj.userData, rig = u && u.rigged;
    if (!rig || !rig.decor) return;
    var dec = rig.decor, ch = rig.chain || [];
    if (!dec.pins.length) return;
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
      if (cps.length === 1) return cps[0];
      var f = clamp(t, 0, 1) * (cps.length - 1);
      var a = Math.floor(f), r = f - a, bi = Math.min(cps.length - 1, a + 1);
      return cps[a].clone().lerp(cps[bi], r);
    }
    for (var pi = 0; pi < dec.pins.length; pi++) {
      var pin = dec.pins[pi];
      var pt = at(pin.t);
      if (!pt) { pin.mesh.visible = false; continue; }
      pin.mesh.visible = true;
      pin.mesh.position.set(pt.x, pt.y + pin.yOff, pt.z);
    }
  }
  function upgradeDino(rootObj, plan, opts, gltf, pal) {
    var u = rootObj && rootObj.userData;
    if (!u || u._disposed || (u.rigged && u.rigged.mixer) || u.rigFailed) return;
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
    if (!u || u.tired) return false;
    if (u._procAnim && !(u.rigged && u.rigged.mixer)) {
      /* v151：独立程序化阶段（幼年/机甲/究极）也支持攻击/跳跃一次性动作；成年程序化降级保持返回 false */
      u._act = { t0: (u._lastT != null ? u._lastT : 0), dur: name === "jump" ? 0.55 : 0.45, name: name || "attack" };
      return true;
    }
    if (!u.rigged || !u.rigged.mixer) return false;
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
  G3D.modelReady = function (plan) { return !!modelTpl[plan]; };
  /* v152：进岛前预加载 8 个 GLB，带超时；加载期间/超时后都不让 G3D.dino 在游玩中异步换模 */
  G3D.preloadModels = function (plans, timeoutMs) {
    var snap = function (extra) {
      var out = { loaded: Object.keys(modelTpl), pending: Object.keys(modelPending), failed: Object.keys(modelBroken) };
      if (extra) for (var k in extra) out[k] = extra[k];
      return out;
    };
    if (!canUseModels()) return Promise.resolve(snap({ available: false }));
    var list = (plans && plans.length) ? plans.slice() : Object.keys(MODEL_DEF);
    var ps = list.map(function (p) { return loadDinoModel(p).then(function () { return p; }, function () { return null; }); });
    var all = Promise.all(ps).then(function () { return snap({ available: true }); });
    var ms = timeoutMs == null ? 2200 : timeoutMs;
    if (!(ms > 0)) return all;
    return new Promise(function (resolve) {
      var done = false;
      var tm = setTimeout(function () { if (done) return; done = true; resolve(snap({ available: true, timeout: true })); }, ms);
      all.then(function (r) { if (done) return; done = true; clearTimeout(tm); resolve(r); });
    });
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

  /* v151：7 槽装备生成器——独立成函数，五阶段共用；返回经典身体坐标系的部件列表，各阶段按自身比例缩放挂到对应分组 */
  function gearPartsFromOpts(opts) {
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
    return { gearList: gearList, gBody: gBody, gHead: gHead, gTail: gTail, gearSlots: gearSlots, auraHex: auraHex };
  }
  /* v151：五阶段共用的装备装配——按槽位把经典坐标系的装备平移到本阶段挂点，不悬浮、不混进错误分组 */
  function addProcGear(root, inner, headGroup, tailGroup, opts, pack, headR, tailLen, cfg) {
    cfg = cfg || {};
    var anchors = cfg.anchors || {};
    var centers = { back: [0, 1.2, -0.8], badge: [0, 1.1, 0.92], weapon: [0.55, 1.14, 0.42], handheld: [-0.52, 1.06, 0.44] };
    var gs = cfg.gearScale || 1;
    ["back", "badge", "weapon", "handheld"].forEach(function (slot) {
      var parts = pack.gearSlots && pack.gearSlots[slot];
      var anchor = anchors[slot];
      if (!parts || !parts.length || !anchor) return;
      var c0 = centers[slot];
      var geo = merge(parts);
      geo.translate(-c0[0], -c0[1], -c0[2]);
      var m = new T.Mesh(geo, vcMat);
      m.scale.setScalar(gs);
      m.position.set(anchor[0], anchor[1], anchor[2]);
      inner.add(m);
    });
    if (pack.gearSlots && pack.gearSlots.headwear && pack.gearSlots.headwear.length) {
      var hm = new T.Mesh(merge(pack.gearSlots.headwear), vcMat);
      hm.scale.setScalar((headR / 0.38) * (cfg.headGearScale || 1));
      headGroup.add(hm);
    }
    if (pack.gearSlots && pack.gearSlots.tail && pack.gearSlots.tail.length) {
      var tm = new T.Mesh(merge(pack.gearSlots.tail), vcMat);
      tm.scale.setScalar(cfg.tailScale || 1);
      tailGroup.add(tm);
    }
    var auraMesh = null;
    if (pack.auraHex != null) {
      var R = cfg.auraR || 0.72;
      auraMesh = new T.Mesh(prim.torus(R, R * 0.05, 6, 22), auraMat(pack.auraHex));
      auraMesh.rotation.x = Math.PI / 2;
      auraMesh.position.y = 0.05;
      root.add(auraMesh);
    }
    var info = null;
    if (pack.gearList && pack.gearList.length) {
      info = { slots: pack.gearList.map(function (g) { return g.slot; }), count: pack.gearList.length };
    }
    return { gear: info, aura: auraMesh };
  }

  /* v151：程序化阶段也给出只读包围尺寸（供小岛/大吃小标签高度与遭遇半径使用）；
   * 用轻量 rigged.dims 代理，不带 mixer，引擎里所有真骨骼分支都要求 rigged.mixer 才走。 */
  function procDims(inner) {
    try {
      inner.updateMatrixWorld(true);
      var box = new T.Box3().setFromObject(inner);
      var sz = box.getSize(new T.Vector3());
      return { w: Math.max(0.1, sz.x), h: Math.max(0.1, sz.y), d: Math.max(0.1, sz.z) };
    } catch (e) { return { w: 1, h: 1.8, d: 1.8 }; }
  }
  /* ---------- 幼年（stage 1）：独立幼体构建（不是成年模型缩放） ----------
   * 大圆头 + 大眼 + 圆肚 + 短粗四肢 + 短尾；按 plan/flags 长幼体专属小角/小冠/小背板/小帆/小翼/小尾锤/绒毛，
   * 再按 pattern/seed 上斑纹。gear 用同一套 7 槽，按幼体比例挂到对应分组。 */
  function buildJuvenile(plan, opts, pal, s, sp) {
    opts = opts || {};
    var clay = !!opts.clay;
    var jMat = clay ? clayMat : vcMat;
    var jMergeOpts = clay ? { linear: true } : null;
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var palJ = stagePalette(pal, 1);
    var bodyC = palJ.body, bellyC = palJ.belly, accC = palJ.accent, hornC = pal.horn;
    var darkC = mixHex(accC, 0x24160f, 0.42);
    var clawC = mixHex(hornC, 0xffffff, 0.32);
    var blushC = mixHex(bellyC, 0xef8f93, 0.55);
    /* v180c：迅猛龙幼崽羽冠/尾羽的珊瑚+奶油配色（比金黄 accent 更像羽毛，和奶油底/锈橙身体区分清楚） */
    var coralC = mixHex(accC, 0xe8785a, 0.60);
    var creamC = mixHex(hornC, 0xfff4e4, 0.30);
    var seed = opts.seed, pat = speciesPattern(opts, sp);
    /* v184：B 批 5 种黏土幼崽（真改体，头大眼大圆肚短肢短尾、淡彩由 stagePalette 处理） */
    var jSid = clayBSpecies(seed);
    var clayBaryJ = clay && jSid === "baryonyx";
    var clayDiloJ = clay && jSid === "dilopho";
    var clayTuoJ = clay && jSid === "tuojiang";
    var clayPachyJ = clay && jSid === "pachy";
    var clayProtoJ = clay && jSid === "proto";
    var clayNewJ = clayBaryJ || clayDiloJ || clayTuoJ || clayPachyJ || clayProtoJ;
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter" || clayPachyJ);
    var isSaur = plan === "saur";
    var speciesScale = clamp(P.s || 1, 0.78, 1.18) * 0.97;
    var root = new T.Group(), inner = new T.Group();
    root.add(inner);
    var sh = new T.Mesh(prim.circle(0.62, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.05, 1.18, 1); sh.position.y = 0.025; root.add(sh);

    /* 圆肚子躯干（v180c：黏土迅猛龙幼崽躯干拉长约 1.2 倍、收窄不呈球状，仍保留圆肚） */
    var bp = [];
    var clayRaptJ = clay && plan === "rapt";
    var clayTyrJ = clay && plan === "ther" && String(seed == null ? "" : seed).indexOf("tyranno") === 0;
    var clayPterJ = clay && plan === "pter";
    var isPteraJ = clayPterJ && (F.crest || 0) >= 2;
    if (clayTyrJ) {
      /* v183a：霸王龙幼崽真改体——圆肚奶油腹 + 短尾 + 大头大颚 + 极短小前肢 + 软绒羽 */
      bp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.70, -0.06], s: [0.50, 0.50, 0.52] });
      bp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 0.88, 0.20], s: [0.43, 0.40, 0.42] });
      bp.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.61, 0.25], s: [0.41, 0.40, 0.39] });
      bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, 1.175, -0.20], r: [-0.50, 0, 0], s: [0.085, 0.15, 0.055] });
      bp.push({ g: prim.sph(1, 8, 5), c: coralC, p: [0, 1.065, -0.42], r: [-0.72, 0, 0], s: [0.075, 0.14, 0.05] });
      bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0.09, 0.995, -0.58], r: [-0.80, 0, 0.2], s: [0.06, 0.11, 0.045] });
    } else if (clayRaptJ) {
      bp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.78, -0.06], s: [0.50, 0.46, 0.82] });
      bp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 0.86, 0.30], s: [0.43, 0.40, 0.46] });
      bp.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.67, 0.22], s: [0.39, 0.335, 0.62] });
      addBodyPattern(bp, pat, seed, [0, 0.86, -0.04], [0.48, 0.46, 0.72], [mixHex(accC, darkC, 0.35), darkC], 3);
    } else {
      bp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.75, 0], s: [0.64, 0.56, 0.70] });
      bp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 0.88, 0.26], s: [0.48, 0.44, 0.46] });
      bp.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.67, 0.31], s: [0.50, 0.44, 0.48] });
      if (!clayNewJ) addBodyPattern(bp, pat, seed, [0, 0.82, 0.02], [0.55, 0.5, 0.6], [accC, darkC], 4);
    }
    var jTier = speciesTier(opts, sp);
    var jRank = (hashStr(String(seed == null ? "x" : seed)) % 3) + (jTier >= 3 ? 1 : 0);
    if (!clayRaptJ && !clayTyrJ && !clayPterJ && !clayNewJ) for (var jx = 0; jx <= jRank; jx++) bp.push({ g: prim.cone(0.035, 0.085, 4), c: accC, p: [(jx % 2 ? 1 : -1) * 0.22, 1.27 + 0.01 * jx, 0.2 - jx * 0.13], s: [0.5, 1, 1] });

    /* 腿：短粗，脚掌圆 */
    var legs = [], legGeo, legPos;
    if (biped) {
      if (clayTyrJ) {
        /* v183a：霸王龙幼崽短粗腿 + 大圆脚掌三趾圆爪 */
        legGeo = merge([
          { g: prim.sph(1, 10, 8), c: bodyC, p: [0, -0.06, 0.0], s: [0.22, 0.24, 0.25] },
          { g: prim.cyl(0.145, 0.165, 0.20, 9), c: bodyC, p: [0, -0.23, 0.02] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.35, 0.12], s: [0.21, 0.11, 0.30] },
          { g: prim.sph(0.052, 7, 5), c: clawC, p: [0, -0.365, 0.37], s: [1, 0.62, 1.15] },
          { g: prim.sph(0.05, 7, 5), c: clawC, p: [0.11, -0.365, 0.32], s: [1, 0.62, 1.1] },
          { g: prim.sph(0.05, 7, 5), c: clawC, p: [-0.11, -0.365, 0.32], s: [1, 0.62, 1.1] }
        ], jMergeOpts);
        legPos = [[0.26, 0.47, 0.04], [-0.26, 0.47, 0.04]];
      } else if (clayBaryJ || clayDiloJ || clayPachyJ) {
        /* v184：重爪龙/双脊龙/肿头龙幼崽短粗圆腿 + 圆钝奶油趾甲（不尖） */
        legGeo = merge([
          { g: prim.sph(1, 10, 8), c: bodyC, p: [0, -0.08, 0.02], s: [0.21, 0.22, 0.22] },
          { g: prim.cyl(0.135, 0.155, 0.26, 9), c: bodyC, p: [0, -0.25, 0.02] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.39, 0.10], s: [0.20, 0.105, 0.28] },
          { g: prim.sph(0.050, 7, 5), c: hornC, p: [0, -0.405, 0.325], s: [0.95, 0.65, 1.12] },
          { g: prim.sph(0.048, 7, 5), c: hornC, p: [0.10, -0.405, 0.285], s: [0.95, 0.65, 1.08] },
          { g: prim.sph(0.048, 7, 5), c: hornC, p: [-0.10, -0.405, 0.285], s: [0.95, 0.65, 1.08] }
        ], jMergeOpts);
        legPos = [[0.28, 0.48, -0.04], [-0.28, 0.48, -0.04]];
      } else {
        legGeo = merge([
          { g: prim.sph(1, 10, 8), c: bodyC, p: [0, -0.08, 0.02], s: [0.2, 0.22, 0.22] },
          { g: prim.cyl(0.13, 0.15, 0.26, 9), c: bodyC, p: [0, -0.25, 0.02] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.39, 0.1], s: [0.19, 0.1, 0.27] },
          { g: prim.cone(0.045, 0.1, 4), c: clawC, p: [0, -0.41, 0.32], r: [Math.PI / 2, 0, 0] },
          { g: prim.cone(0.04, 0.095, 4), c: clawC, p: [0.1, -0.41, 0.27], r: [Math.PI / 2, 0, 0.3] },
          { g: prim.cone(0.04, 0.095, 4), c: clawC, p: [-0.1, -0.41, 0.27], r: [Math.PI / 2, 0, -0.3] }
        ], jMergeOpts);
        legPos = clayRaptJ ? [[0.255, 0.47, -0.12], [-0.255, 0.47, -0.12]] : (clayPterJ ? [[0.27, 0.47, 0.03], [-0.27, 0.47, 0.03]] : [[0.28, 0.48, -0.04], [-0.28, 0.48, -0.04]]);
      }
    } else {
      var gLegParts = [
        { g: prim.sph(1, 10, 8), c: bodyC, p: [0, -0.06, 0], s: [0.2, 0.2, 0.2] },
        { g: prim.cyl(0.14, 0.16, 0.24, 9), c: bodyC, p: [0, -0.22, 0] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.34, 0.06], s: [0.18, 0.1, 0.25] },
        { g: prim.cone(0.045, 0.1, 4), c: clawC, p: [0, -0.36, 0.29], r: [Math.PI / 2, 0, 0] }
      ];
      if (clayTuoJ || clayProtoJ) {
        /* v184：沱江龙/原角龙幼崽圆脚掌 + 圆钝奶油趾甲（不尖） */
        gLegParts = [
          { g: prim.sph(1, 10, 8), c: bodyC, p: [0, -0.06, 0], s: [0.2, 0.2, 0.2] },
          { g: prim.cyl(0.14, 0.16, 0.24, 9), c: bodyC, p: [0, -0.22, 0] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.34, 0.07], s: [0.19, 0.10, 0.27] },
          { g: prim.sph(0.050, 7, 5), c: hornC, p: [0, -0.355, 0.305], s: [0.95, 0.62, 1.12] },
          { g: prim.sph(0.048, 7, 5), c: hornC, p: [0.095, -0.355, 0.268], s: [0.95, 0.62, 1.08] },
          { g: prim.sph(0.048, 7, 5), c: hornC, p: [-0.095, -0.355, 0.268], s: [0.95, 0.62, 1.08] }
        ];
      } else if (clay) {
        if (plan === "cera") {
          /* 三角龙幼崽：奶油色三趾圆甲 */
          gLegParts.push({ g: prim.sph(0.055, 7, 5), c: hornC, p: [0, -0.345, 0.25], s: [1, 0.6, 1.2] });
          gLegParts.push({ g: prim.sph(0.05, 7, 5), c: hornC, p: [0.09, -0.345, 0.21], s: [1, 0.6, 1.15] });
          gLegParts.push({ g: prim.sph(0.05, 7, 5), c: hornC, p: [-0.09, -0.345, 0.21], s: [1, 0.6, 1.15] });
        } else if (plan === "steg") {
          /* 剑龙幼崽：更宽扁脚掌 + 两枚奶油小蹄甲 */
          gLegParts.push({ g: prim.sph(1, 9, 6), c: accC, p: [0, -0.36, 0.06], s: [0.22, 0.08, 0.29] });
          gLegParts.push({ g: prim.sph(0.05, 7, 5), c: hornC, p: [0.09, -0.37, 0.27], s: [1, 0.55, 1.2] });
          gLegParts.push({ g: prim.sph(0.05, 7, 5), c: hornC, p: [-0.09, -0.37, 0.27], s: [1, 0.55, 1.2] });
        }
      }
      legGeo = merge(gLegParts, jMergeOpts);
      legPos = [[0.32, 0.46, 0.22], [-0.32, 0.46, 0.22], [0.32, 0.46, -0.22], [-0.32, 0.46, -0.22]];
    }
    var legScale = clamp(P.leg || 1, 0.82, 1.15);
    legPos.forEach(function (pos) {
      var m = new T.Mesh(legGeo, jMat);
      m.position.set(pos[0], pos[1] * legScale, pos[2]);
      inner.add(m); legs.push(m);
    });

    /* 短尾 + 幼体版小特征（v180c：黏土迅猛龙幼崽改长尾，约躯干 1.45–1.55 倍、渐细收尖、去球尾） */
    var clayRaptTail = clayRaptJ;
    var tailLen = (isSaur ? 0.82 : (plan === "anky" ? (clay ? 0.74 : 0.55) : (plan === "pter" ? (clay ? 0.50 : 0.42) : (clayTyrJ ? 1.05 : (clayRaptTail ? 2.98 : 0.6))))) * clamp(P.tail || 1, 0.7, 1.45);
    /* v184：B 批幼崽短尾略加长，3/4 视角能看见尾巴与尾刺（仍是短尾，不抢圆肚） */
    if (clayBaryJ || clayDiloJ || clayPachyJ || clayProtoJ) tailLen = 0.96;
    else if (clayTuoJ) tailLen = 1.04;
    var tp = [];
    if (clayTyrJ) {
      /* v183a：霸王龙幼崽短粗尾巴（渐细，尾端微微上翘） */
      addSeg(tp, 0, 0.05, 0.04, 0, 0.02, -tailLen * 0.46, 0.24, 0.17, bodyC, 9);
      addSeg(tp, 0, 0.02, -tailLen * 0.46, 0, 0.06, -tailLen * 0.82, 0.17, 0.095, bodyC, 8);
      addSeg(tp, 0, 0.06, -tailLen * 0.82, 0, 0.14, -tailLen, 0.095, 0.042, bodyC, 7);
      tp.push({ g: prim.sph(0.058, 8, 6), c: accC, p: [0, 0.145, -tailLen - 0.012] });
    } else if (clayRaptTail) {
      var rtail = clamp(P.tail || 1, 0.85, 1.2);
      /* 多段渐细（半径 0.20 → 0.008），尾端微微上翘收尖，不放圆球尾尖 */
      var tpts = [
        [0, 0.02, 0.04, 0.20], [0, 0.00, -0.38, 0.165], [0, -0.02, -0.84, 0.128],
        [0, -0.02, -1.32, 0.096], [0, 0.01, -1.80, 0.068], [0, 0.07, -2.26, 0.044],
        [0, 0.16, -2.66, 0.026], [0, 0.25, -2.96, 0.008]
      ];
      for (var tq = 1; tq < tpts.length; tq++) {
        var tqa = tpts[tq - 1], tqb = tpts[tq];
        addSeg(tp, tqa[0], tqa[1], tqa[2] * rtail, tqb[0], tqb[1], tqb[2] * rtail, tqa[3], tqb[3], bodyC, 9);
      }
      /* 5 枚沿尾背分布的小羽片（珊瑚/奶油交替，随尾巴一起摆动） */
      var tFz = [-0.58, -0.98, -1.40, -1.82, -2.22], tFy = [0.25, 0.21, 0.20, 0.20, 0.22], tFl = [0.17, 0.155, 0.14, 0.125, 0.11], tFr = [0.048, 0.044, 0.04, 0.035, 0.03];
      for (var tfi = 0; tfi < tFz.length; tfi++) {
        tp.push({ g: prim.sph(1, 8, 5), c: (tfi % 2 ? creamC : coralC), p: [(tfi % 2 ? 1 : -1) * 0.028, tFy[tfi], tFz[tfi] * rtail], r: [-0.72, 0, (tfi % 2 ? 1 : -1) * 0.16], s: [tFr[tfi], tFl[tfi], tFr[tfi] * 0.72] });
      }
    } else {
      addSeg(tp, 0, 0, 0, 0, -0.02, -tailLen * 0.55, 0.2, 0.14, bodyC, 9);
      addSeg(tp, 0, -0.02, -tailLen * 0.55, 0, -0.06, -tailLen, 0.14, 0.055, bodyC, 8);
      tp.push({ g: prim.sph(0.1, 8, 6), c: accC, p: [0, -0.07, -tailLen] });
    }
    if (plan === "steg") {
      if (clayTuoJ) {
        /* v184：沱江龙幼崽尾端两对圆润小尾刺（小、圆、不尖） */
        for (var tuj = 0; tuj < 2; tuj++) {
          for (var tujs = -1; tujs <= 1; tujs += 2) {
            tp.push({ g: prim.cone(0.050 - tuj * 0.008, 0.17 - tuj * 0.02, 5), c: mixHex(accC, hornC, 0.16), p: [tujs * (0.10 - tuj * 0.02), 0.09, -tailLen * (0.68 + tuj * 0.17)], r: [-0.68, 0, tujs * -0.82] });
          }
        }
      } else {
        for (var ti = 0; ti < 3; ti++) tp.push({ g: prim.cone(0.1 - ti * 0.015, 0.19 - ti * 0.03, 4), c: accC, p: [0, 0.13, -tailLen * (0.3 + ti * 0.23)], s: [0.45, 1, 1] });
      }
    } else if (plan === "anky" && F.club) {
      if (clay) {
        /* v183a：甲龙幼崽小圆尾锤（圆钝、无尖刺，奶油小圆钉） */
        tp.push({ g: prim.sph(1, 10, 8), c: accC, p: [0, -0.035, -tailLen - 0.02], s: [0.23, 0.20, 0.23] });
        tp.push({ g: prim.sph(0.062, 7, 5), c: hornC, p: [0, 0.14, -tailLen - 0.06], s: [1, 0.8, 1] });
        tp.push({ g: prim.sph(0.055, 7, 5), c: hornC, p: [0.17, 0.02, -tailLen - 0.04] });
        tp.push({ g: prim.sph(0.055, 7, 5), c: hornC, p: [-0.17, 0.02, -tailLen - 0.04] });
      } else tp.push({ g: prim.sph(0.17, 9, 6), c: accC, p: [0, -0.06, -tailLen - 0.04] });
    } else if (plan === "rapt" && F.feather && !clayRaptTail) {
      var tailFeatherN = clay ? 4 : 3;
      for (var tf = 0; tf < tailFeatherN; tf++) {
        if (clay) tp.push({ g: prim.cone(0.062, 0.22, 4), c: (tf % 2 ? mixHex(accC, 0xffffff, 0.35) : accC), p: [(tf % 2 ? 1 : -1) * 0.045, 0.11 + (tf === 0 ? 0.03 : 0), -tailLen * (0.22 + tf * 0.19)], r: [-0.52, 0, (tf % 2 ? 1 : -1) * 0.22] });
        else tp.push({ g: prim.cone(0.05, 0.18, 4), c: accC, p: [0, 0.11, -tailLen * (0.26 + tf * 0.23)], r: [-0.45, 0, 0] });
      }
    } else if ((isSaur || plan === "spin" || ((plan === "ther") && F.spikes)) && !clayNewJ) {
      for (var tp2 = 0; tp2 < 3; tp2++) tp.push({ g: prim.cone(0.05, 0.12, 4), c: accC, p: [0, 0.12, -tailLen * (0.26 + tp2 * 0.23)] });
    }
    var tailGroup = new T.Group();
    tailGroup.position.set(0, clayRaptTail ? 0.80 : (clayTyrJ ? 0.58 : 0.78), clayRaptTail ? -0.52 : (clayTyrJ ? -0.36 : -0.5));
    tailGroup.add(new T.Mesh(merge(tp, jMergeOpts), jMat));
    /* v185：甲龙幼崽尾锤略抬尾+侧摆，3/4 与伙伴卡可见小圆尾锤（根部仍连在臀部，不浮空） */
    if (clay && plan === "anky") { tailGroup.position.y = 0.82; tailGroup.rotation.set(0.34, -0.62, 0); }
    inner.add(tailGroup);

    /* 幼体身体专属件：小背板/小帆/背甲/绒毛/长颈 */
    if (plan === "steg") {
      if (clayTuoJ) {
        /* v184：沱江龙幼崽 5 片圆润小背板（横跨背部、沿背脊交错，根部埋入，不浮空；赭/暖橙两色交替） */
        var tuoJH = [0.20, 0.28, 0.32, 0.29, 0.21];
        var tuoJZ = [0.02, -0.14, -0.30, -0.46, -0.60];
        var tuoJW = [0.23, 0.28, 0.31, 0.29, 0.23];
        for (var tuji = 0; tuji < 5; tuji++) {
          var tjz = tuoJZ[tuji], tjh = tuoJH[tuji], tjw = tuoJW[tuji], tjx = (tuji % 2 ? 0.08 : -0.08);
          var tjcol = (tuji % 2 ? mixHex(accC, hornC, 0.22) : accC);
          bp.push({ g: prim.sph(1, 12, 8), c: tjcol, p: [tjx, 1.24, tjz], s: [tjw, tjh, 0.105], r: [0, 0, (tuji % 2 ? -0.14 : 0.14)] });
        }
      } else {
      var pn = Math.max(3, Math.min(6, F.plates || 4));
      var claySteg = !!opts.clay;
      for (var pi = 0; pi < pn; pi++) {
        var pf = pi / Math.max(1, pn - 1);
        if (claySteg) {
          /* v180c：背板改成沿脊柱前后展开的宽扁板（厚 x 薄、前后 z 宽），侧/3/4 看到 5 片宽大背板，
             正/背面只露出交错的珊瑚板刃，不再像头顶“开屏半圆”遮身；靠头两片缩小 25% 并略后移 */
          var stShrink = pi === 0 ? 0.72 : (pi === 1 ? 0.78 : (pi === 4 ? 0.82 : (pi === 3 ? 0.92 : 1)));
          var stPz = 0.28 - pf * 1.04 - (pi <= 1 ? 0.10 : 0);
          bp.push({
            g: prim.sph(1, 10, 6), c: accC,
            p: [(pi % 2 ? 0.11 : -0.11), 1.24 + 0.02 * (pi % 2) - (1 - stShrink) * 0.04, stPz],
            s: [0.34 * stShrink, (0.41 + 0.04 * (pi % 2)) * stShrink, (0.125 + (pi === 2 ? 0.02 : 0))],
            r: [0, 0, (pi % 2 ? -0.16 : 0.16)]
          });
        }
        else bp.push({ g: F.plateStyle === 1 ? prim.oct(0.14, 0) : prim.cone(0.12, 0.2 + 0.05 * (pi % 2), 4), c: accC, p: [0, 1.2 + 0.03 * (pi % 2), 0.32 - pf * 0.9], s: [0.42, 1, 1] });
      }
      }
    } else if (plan === "spin") {
      if (clayBaryJ) {
        /* v184：重爪龙幼崽低矮圆润小背脊（无大帆、无尖刺） */
        for (var brj = 0; brj < 4; brj++) {
          var brjz = 0.24 - brj * 0.19;
          bp.push({ g: prim.sph(1, 9, 6), c: (brj % 2 ? accC : mixHex(accC, bodyC, 0.35)), p: [0, 1.245 - Math.abs(brjz - 0.03) * 0.05, brjz], s: [0.065, 0.075, 0.13] });
        }
      } else {
      var sailH = 0.26 * clamp(P.sail || 1, 0.5, 1.2);
      bp.push({ g: prim.sph(1, 10, 7), c: accC, p: [0, 1.16 + sailH * 0.5, -0.04], s: [0.08, sailH, 0.46] });
      for (var si = 0; si < 3; si++) bp.push({ g: prim.cone(0.04, 0.11, 4), c: darkC, p: [0, 1.2 + sailH * 0.6, 0.18 - si * 0.18] });
      }
    } else if (plan === "anky") {
      if (clay) {
        /* v183a：甲龙幼崽圆钝背甲骨板（4 排中央板 + 两侧小圆板，无尖刺）+ 两侧圆甲钉 */
        var ankyRows = [[0.34, 1.215], [0.06, 1.285], [-0.22, 1.255], [-0.50, 1.135]];
        for (var ar = 0; ar < ankyRows.length; ar++) {
          var arz = ankyRows[ar][0], ary = ankyRows[ar][1];
          bp.push({ g: prim.sph(1, 10, 6), c: (ar % 2 ? mixHex(accC, hornC, 0.28) : accC), p: [0, ary, arz], s: [0.27, 0.115, 0.20] });
          for (var ad2 = -1; ad2 <= 1; ad2 += 2) bp.push({ g: prim.sph(1, 8, 5), c: (ar % 2 ? hornC : accC), p: [ad2 * 0.36, ary - 0.055, arz], s: [0.105, 0.08, 0.13] });
        }
        for (var asd = -1; asd <= 1; asd += 2) {
          bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [asd * 0.575, 0.96, 0.10], s: [0.09, 0.07, 0.12] });
          bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [asd * 0.555, 0.88, -0.18], s: [0.085, 0.065, 0.11] });
        }
      } else {
        for (var ai = 0; ai < 3; ai++) {
          bp.push({ g: prim.sph(1, 9, 6), c: accC, p: [0, 1.15, 0.26 - ai * 0.26], s: [0.36, 0.1, 0.24] });
          if (ai < Math.min(3, F.spikes || 2)) for (var sd = -1; sd <= 1; sd += 2) bp.push({ g: prim.cone(0.05, 0.13, 4), c: hornC, p: [sd * 0.35, 1.12, 0.26 - ai * 0.26], r: [0, 0, sd * -1.1] });
        }
      }
    } else if (plan === "ther") {
      if (!clayTyrJ) {
        if (F.spikes) for (var ts = 0; ts < 4; ts++) bp.push({ g: prim.cone(0.055, 0.13 + (ts === 1 ? 0.04 : 0), 4), c: accC, p: [0, 1.26 - ts * 0.01, 0.26 - ts * 0.2] });
        if (F.feather) for (var tf2 = 0; tf2 < 3; tf2++) bp.push({ g: prim.cone(0.05, 0.17, 4), c: accC, p: [0, 1.25, 0.24 - tf2 * 0.2], r: [-0.4, 0, 0] });
      }
    } else if (plan === "rapt") {
      if (clayRaptJ) {
        /* v180c：幼崽背脊软羽（珊瑚/奶油交替，小片贴背，不再是小尖刺） */
        for (var rb = 0; rb < 4; rb++) {
          bp.push({ g: prim.sph(1, 8, 5), c: (rb % 2 ? creamC : coralC), p: [0, 1.245 - rb * 0.012, 0.16 - rb * 0.20], r: [-0.55, 0, 0], s: [0.055, 0.13 - rb * 0.012, 0.04] });
        }
      } else {
        var rn = F.feather ? 4 : 2;
        for (var ri = 0; ri < rn; ri++) bp.push({ g: prim.cone(0.055, F.feather ? 0.2 : 0.13, 4), c: accC, p: [0, 1.25, 0.24 - ri * 0.19], r: [-0.45, 0, 0] });
      }
    } else if (plan === "cera") {
      if (!clayPachyJ && !clayProtoJ) {
        bp.push({ g: prim.sph(1, 9, 6), c: accC, p: [0, 1.2, 0.16], s: [0.14, 0.08, 0.14] });
        bp.push({ g: prim.sph(1, 9, 6), c: accC, p: [0, 1.2, -0.08], s: [0.13, 0.08, 0.13] });
      }
    } else if (isSaur) {
      var nk = clamp(P.neckLen || 1, 0.75, 1.55);
      addSeg(bp, 0, 0.95, 0.26, 0, 1.02 + 0.16 * nk, 0.42, 0.24, 0.17, bodyC, 9);
      bp.push({ g: prim.sph(0.07, 7, 5), c: accC, p: [0, 1.22 + 0.1 * nk, 0.48] });
    }
    /* 幼体绒毛：有 feather 特征或按 seed 1/4 的物种，头顶/脸颊/背上长软毛球 */
    var fluffy = (clay && (plan === "steg" || plan === "cera" || clayPterJ || clayTyrJ || clayNewJ)) ? false : (!!F.feather || (F.crest ? hash01(seed, "fluff") > 0.35 : hash01(seed, "fluff") > 0.72));
    if (fluffy && !clayRaptJ) {
      for (var fi = 0; fi < (clay && plan === "rapt" ? 2 : 4); fi++) {
        bp.push({ g: prim.sph(1, 7, 5), c: mixHex(bellyC, 0xffffff, 0.35), p: [(fi % 2 ? 1 : -1) * 0.26, 1.12 + (fi > 1 ? 0.05 : 0), 0.1 - fi * 0.12], s: [0.15, 0.11, 0.15] });
      }
    }

    /* 小前肢（双足且非翼龙） */
    if (biped && plan !== "pter") {
      if (clayTyrJ) {
        /* v183a：霸王龙幼崽极短小前肢（圆润小臂 + 两枚小钝爪，胸前可见） */
        for (var asT = -1; asT <= 1; asT += 2) {
          bp.push({ g: prim.sph(1, 8, 6), c: bodyC, p: [asT * 0.34, 0.79, 0.33], s: [0.105, 0.09, 0.12] });
          bp.push({ g: prim.sph(1, 7, 5), c: bodyC, p: [asT * 0.385, 0.72, 0.43], s: [0.075, 0.065, 0.10] });
          bp.push({ g: prim.cone(0.028, 0.065, 4), c: hornC, p: [asT * 0.365, 0.675, 0.505], r: [1.25, 0, asT * -0.18] });
          bp.push({ g: prim.cone(0.025, 0.055, 4), c: hornC, p: [asT * 0.43, 0.685, 0.485], r: [1.25, 0, asT * -0.42] });
        }
      } else if (clayRaptJ) {
        /* v180c：迅猛龙幼崽前肢前伸 + 明显加大的镰爪（主镰刀 + 副爪 + 小拇指爪，奶油色） */
        for (var as = -1; as <= 1; as += 2) {
          bp.push({ g: prim.sph(0.13, 8, 6), c: bodyC, p: [as * 0.45, 0.94, 0.30], s: [1, 1, 1.45] });
          addSeg(bp, as * 0.45, 0.93, 0.34, as * 0.57, 0.80, 0.58, 0.072, 0.056, bodyC, 8);
          bp.push({ g: prim.sph(0.08, 8, 6), c: bodyC, p: [as * 0.575, 0.79, 0.60], s: [1, 1, 1.05] });
          /* 三指小爪 */
          bp.push({ g: prim.cone(0.04, 0.15, 4), c: hornC, p: [as * 0.53, 0.75, 0.69], r: [1.35, 0, as * -0.28] });
          bp.push({ g: prim.cone(0.038, 0.14, 4), c: hornC, p: [as * 0.63, 0.75, 0.67], r: [1.30, 0, as * -0.52] });
          /* 大镰爪：两段弯钩（主爪前下伸 + 尖端下弯） */
          bp.push({ g: prim.cone(0.074, 0.29, 5), c: hornC, p: [as * 0.585, 0.67, 0.71], r: [1.42, 0, as * -0.32] });
          bp.push({ g: prim.cone(0.048, 0.17, 5), c: hornC, p: [as * 0.585, 0.585, 0.855], r: [2.25, 0, as * -0.32] });
        }
      } else if (clayBaryJ) {
        /* v184：重爪龙幼崽小前肢 + 奶油大镰爪（两段圆钩，可辨但圆钝） */
        for (var asB = -1; asB <= 1; asB += 2) {
          bp.push({ g: prim.sph(0.12, 8, 6), c: bodyC, p: [asB * 0.40, 0.93, 0.32], s: [1, 1, 1.35] });
          addSeg(bp, asB * 0.40, 0.91, 0.36, asB * 0.455, 0.815, 0.585, 0.070, 0.055, bodyC, 8);
          bp.push({ g: prim.sph(0.082, 8, 6), c: bodyC, p: [asB * 0.46, 0.80, 0.605], s: [1, 1, 1.05] });
          var bayClawC = mixHex(hornC, accC, 0.28);
          bp.push({ g: prim.sph(0.038, 7, 5), c: bayClawC, p: [asB * 0.425, 0.755, 0.685], s: [0.9, 0.8, 1.05] });
          bp.push({ g: prim.sph(0.038, 7, 5), c: bayClawC, p: [asB * 0.505, 0.752, 0.675], s: [0.9, 0.8, 1.05] });
          bp.push({ g: prim.cone(0.066, 0.20, 5), c: bayClawC, p: [asB * 0.465, 0.72, 0.69], r: [1.44, 0, asB * -0.26] });
          bp.push({ g: prim.cone(0.042, 0.12, 5), c: bayClawC, p: [asB * 0.465, 0.648, 0.768], r: [2.25, 0, asB * -0.26] });
        }
      } else if (clayDiloJ) {
        /* v184：双脊龙幼崽小圆前肢 + 圆钝奶油小爪 */
        for (var asD = -1; asD <= 1; asD += 2) {
          bp.push({ g: prim.sph(0.12, 8, 6), c: bodyC, p: [asD * 0.43, 0.90, 0.30], s: [1, 1, 1.40] });
          addSeg(bp, asD * 0.43, 0.89, 0.34, asD * 0.50, 0.80, 0.52, 0.062, 0.050, bodyC, 8);
          bp.push({ g: prim.sph(0.078, 8, 6), c: bodyC, p: [asD * 0.505, 0.79, 0.545] });
          bp.push({ g: prim.sph(0.040, 7, 5), c: hornC, p: [asD * 0.472, 0.755, 0.635], s: [0.9, 0.8, 1.0] });
          bp.push({ g: prim.sph(0.040, 7, 5), c: hornC, p: [asD * 0.540, 0.755, 0.615], s: [0.9, 0.8, 1.0] });
        }
      } else if (clayPachyJ) {
        /* v184：肿头龙幼崽圆短前肢 + 小圆钝奶油指爪 */
        for (var asP = -1; asP <= 1; asP += 2) {
          bp.push({ g: prim.sph(0.12, 8, 6), c: bodyC, p: [asP * 0.43, 0.90, 0.30], s: [1, 1, 1.35] });
          bp.push({ g: prim.cone(0.055, 0.17, 5), c: bodyC, p: [asP * 0.47, 0.81, 0.41], r: [1.0, 0, asP * -0.35] });
          bp.push({ g: prim.sph(0.042, 7, 5), c: hornC, p: [asP * 0.495, 0.755, 0.505], s: [0.95, 0.8, 1.0] });
          bp.push({ g: prim.sph(0.038, 7, 5), c: hornC, p: [asP * 0.535, 0.77, 0.475], s: [0.95, 0.8, 1.0] });
        }
      } else {
        var armScale = plan === "rapt" ? 1.15 : (1 + 0.25 * armP(P));
        for (var as = -1; as <= 1; as += 2) {
          bp.push({ g: prim.sph(0.11, 8, 6), c: bodyC, p: [as * 0.42, 0.9, 0.3], s: [1, 1, 1.5] });
          bp.push({ g: prim.cone(0.055, 0.2 * armScale, 5), c: bodyC, p: [as * 0.47, 0.8, 0.42], r: [1.0, 0, as * -0.35] });
          bp.push({ g: prim.cone(0.03, 0.08, 4), c: clawC, p: [as * 0.5, 0.73, 0.52], r: [1.2, 0, 0] });
          if (F.sickle || F.claw) bp.push({ g: prim.cone(clay && plan === "rapt" ? 0.05 : 0.035, clay && plan === "rapt" ? 0.22 : 0.13, 4), c: hornC, p: [as * 0.5, clay && plan === "rapt" ? 0.68 : 0.7, 0.55], r: [1.9, 0, as * -0.45] });
        }
      }
    }
    /* 幼体小翼（pter） */
    var wings = [];
    if (plan === "pter") {
      if (clayPterJ) {
        /* v183a：翼龙幼崽小圆翼（两层圆钝翼膜 + 小翅骨 + 小翼爪，珊瑚/奶油渐变，不是纸片） */
        var wingSpanP = clamp(P.wing || 1, 0.78, 1.35) * 0.92;
        var memLite = mixHex(accC, 0xffc2a0, 0.45);
        var wgP = merge([
          { g: prim.sph(1, 10, 7), c: accC, p: [0.30, 0.03, -0.06], s: [0.40, 0.052, 0.27], r: [0.04, 0.22, 0.10] },
          { g: prim.sph(1, 9, 6), c: memLite, p: [0.62, 0.11, -0.17], s: [0.30, 0.046, 0.21], r: [0.05, 0.48, 0.14] },
          { g: prim.sph(1, 8, 5), c: bellyC, p: [0.20, 0.015, 0.05], s: [0.22, 0.042, 0.16], r: [0.02, 0.05, 0.06] },
          { g: prim.cyl(0.045, 0.062, 0.78, 7), c: bodyC, p: [0.33, 0.12, 0.01], r: [0, 0, -1.16] },
          { g: prim.sph(0.058, 7, 5), c: hornC, p: [0.69, 0.235, 0.02], s: [1.2, 0.9, 0.9] }
        ], jMergeOpts);
        var wrP = new T.Mesh(wgP, jMat), wlP = new T.Mesh(wgP, jMat);
        var grpRP = new T.Group(); grpRP.position.set(0.29, 1.03, 0.04); grpRP.scale.setScalar(wingSpanP); grpRP.add(wrP);
        var grpLP = new T.Group(); grpLP.position.set(-0.29, 1.03, 0.04); grpLP.scale.set(-wingSpanP, wingSpanP, wingSpanP); grpLP.add(wlP);
        inner.add(grpRP); inner.add(grpLP);
        wings = [grpLP, grpRP];
      } else {
        var wingSpan = clamp(P.wing || 1, 0.78, 1.35) * 0.72;
        var wg = merge([
          { g: prim.sph(1, 9, 6), c: accC, p: [0.34, 0.02, -0.08], s: [0.34, 0.035, 0.24], r: [0.05, 0.25, 0.08] },
          { g: prim.sph(1, 8, 5), c: bellyC, p: [0.66, 0.1, -0.2], s: [0.24, 0.03, 0.17], r: [0.05, 0.5, 0.14] },
          { g: prim.cyl(0.04, 0.055, 0.66, 7), c: bodyC, p: [0.31, 0.1, 0.02], r: [0, 0, -1.15] }
        ], jMergeOpts);
        var wr = new T.Mesh(wg, jMat), wl = new T.Mesh(wg, jMat);
        var grpR = new T.Group(); grpR.position.set(0.3, 1.02, 0.06); grpR.scale.setScalar(wingSpan); grpR.add(wr);
        var grpL = new T.Group(); grpL.position.set(-0.3, 1.02, 0.06); grpL.scale.set(-wingSpan, wingSpan, wingSpan); grpL.add(wl);
        inner.add(grpR); inner.add(grpL);
        wings = [grpL, grpR];
      }
    }
    var bodyMesh = new T.Mesh(merge(bp, jMergeOpts), jMat);
    inner.add(bodyMesh);

    /* 大头大眼 */
    var headR = 0.5;
    var headY = isSaur ? (1.2 + 0.22 * clamp(P.neckLen || 1, 0.75, 1.55)) : (clay && plan === "steg" ? 1.08 : (clayTyrJ ? 1.17 : 1.24));
    var headZ = isSaur ? 0.53 : (clay && plan === "steg" ? 0.50 : (clayTyrJ ? 0.42 : 0.44));
    var hp = [];
    hp.push({ g: prim.sph(headR, 16, 12), c: bodyC, s: [clayTyrJ ? 1.05 : 1.03, 0.96, 1.0] });
    var snoutLen = 0.28;
    if (clayBaryJ) snoutLen = 0.48;
    else if (clayDiloJ) snoutLen = 0.30;
    else if (clayTuoJ) snoutLen = 0.26;
    else if (clayPachyJ) snoutLen = 0.26;
    else if (clayProtoJ) snoutLen = 0.27;
    else if (plan === "spin") snoutLen = 0.34;
    else if (plan === "pter") snoutLen = clayPterJ ? 0.32 : 0.44;
    else if (plan === "rapt") snoutLen = clay ? 0.36 : 0.3;
    else if (plan === "saur") snoutLen = 0.24;
    else if (clayTyrJ) snoutLen = 0.44;
    var snoutW = 0.27;
    if (clayBaryJ) snoutW = 0.235;
    else if (clayDiloJ) snoutW = 0.29;
    else if (clayTuoJ) snoutW = 0.25;
    else if (clayPachyJ) snoutW = 0.26;
    else if (clayProtoJ) snoutW = 0.25;
    else if (plan === "ther") snoutW = clayTyrJ ? 0.36 : 0.32;
    else if (plan === "spin") snoutW = 0.25;
    else if (clayPterJ) snoutW = 0.24;
    if (clayTyrJ) {
      /* v183a：霸王龙幼崽大头大颚（圆润上颌 + 奶油下颌/圆肚下巴 + 钝小牙，不凶） */
      hp.push({ g: prim.sph(1, 13, 10), c: bodyC, p: [0, -0.07, 0.45], s: [0.36, 0.29, 0.30] });
      hp.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [0, 0.02, 0.60], s: [0.28, 0.20, 0.20] });
      hp.push({ g: prim.sph(1, 12, 8), c: bellyC, p: [0, -0.25, 0.43], s: [0.30, 0.135, 0.30] });
      hp.push({ g: prim.sph(1, 12, 7), c: 0x3a2420, p: [0, -0.20, 0.585], s: [0.27, 0.032, 0.16] });
      for (var tdt = -1; tdt <= 1; tdt += 2) {
        hp.push({ g: prim.sph(0.032, 7, 5), c: 0xfff8e8, p: [tdt * 0.14, -0.225, 0.69], s: [0.9, 1.15, 0.9] });
        hp.push({ g: prim.sph(0.028, 7, 5), c: 0xfff8e8, p: [tdt * 0.23, -0.225, 0.62], s: [0.9, 1.1, 0.9] });
      }
    } else if (plan === "pter" && clayPterJ) {
      /* v183a：翼龙幼崽圆吻 + 奶油尖喙（翼手龙短喙 / 无齿翼龙稍长） + 奶油下颌 */
      hp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.10, 0.46], s: [0.26, 0.22, 0.26] });
      hp.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, -0.20, 0.45], s: [0.21, 0.10, 0.22] });
      var bkLenJ = isPteraJ ? 0.46 : 0.36, bkRJ = isPteraJ ? 0.135 : 0.145;
      hp.push({ g: prim.cone(bkRJ, bkLenJ, 6), c: hornC, p: [0, -0.075, 0.72], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(bkRJ * 0.72, bkLenJ * 0.72, 6), c: hornC, p: [0, -0.20, 0.64], r: [Math.PI / 2, 0, 0] });
    } else {
      hp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.1, 0.36 + snoutLen * 0.18], s: [snoutW, 0.25, snoutLen * 0.64] });
      /* 下颌：与吻部同色系并收进吻部里，不再露出游离的浅色圆片 */
      hp.push({ g: prim.sph(1, 10, 7), c: ((plan === "anky" && clay) || clayBaryJ) ? bellyC : mixHex(bodyC, bellyC, 0.4), p: [0, -0.205, 0.35 + snoutLen * 0.14], s: [snoutW * 0.74, 0.075, snoutLen * 0.42] });
      /* 嘴：吻下黑线 + 幼体两颗小牙（兽脚类）；甲龙幼崽用更小的圆嘴线，不露出方块 */
      if ((plan === "anky" && clay) || clayNewJ) hp.push({ g: prim.sph(1, 12, 7), c: 0x3a2420, p: [0, -0.198, 0.37 + snoutLen * 0.16], s: [snoutW * (clayBaryJ ? 0.80 : 0.72), 0.032, snoutLen * 0.42] });
      else hp.push({ g: prim.box(snoutW * 1.4, 0.03, snoutLen * 0.66), c: 0x3a2420, p: [0, -0.175, 0.42 + snoutLen * 0.1] });
      if (plan === "ther" || plan === "rapt" || plan === "spin") {
        for (var td = -1; td <= 1; td += 2) {
          if (clayBaryJ || clayDiloJ) hp.push({ g: prim.sph(0.027, 6, 4), c: 0xfff8e8, p: [td * snoutW * 0.36, -0.17, 0.46 + snoutLen * 0.12], s: [0.85, 1, 0.85] });
          else hp.push({ g: prim.cone(0.028, 0.06, 4), c: 0xfff8e8, p: [td * snoutW * 0.36, -0.17, 0.46 + snoutLen * 0.12], r: [Math.PI, 0, 0] });
        }
      }
      if (plan === "pter") {
        hp.push({ g: prim.cone(0.13, 0.46, 6), c: hornC, p: [0, -0.1, 0.64], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.cone(0.09, 0.34, 6), c: hornC, p: [0, -0.22, 0.56], r: [Math.PI / 2, 0, 0] });
      } else if ((plan === "cera" || plan === "steg" || plan === "anky" || plan === "saur") && !clayPachyJ && !clayProtoJ) {
        hp.push({ g: prim.cone(0.1, 0.16, 5), c: hornC, p: [0, -0.16, 0.56], r: [Math.PI / 2, 0, 0] });
      }
    }
    /* 大眼睛：眼白+大瞳孔+双高光+腮红+小鼻点 */
    var eyeK = clayTyrJ ? 1.02 : (clayPterJ ? 1.04 : (clay ? (plan === "cera" ? 1.08 : (plan === "steg" ? 0.86 : 1)) : 1));
    var eyeX = clayTyrJ ? 0.255 : (clayPterJ ? 0.25 : (clay ? (plan === "cera" ? 0.27 : (plan === "steg" ? 0.21 : 0.24)) : 0.24));
    var eyeY = clayTyrJ ? 0.155 : (clayPterJ ? 0.12 : (clay && plan === "steg" ? 0.16 : 0.10));
    var eyeZ = clayTyrJ ? 0.415 : (clayPterJ ? 0.39 : (clayBaryJ ? 0.39 : 0.38));
    var blushZ = clayTyrJ ? 0.34 : 0.30;
    var noseZJ = clayTyrJ ? 0.70 : (clayPterJ ? 0.55 : (clayBaryJ ? 0.40 + snoutLen * 0.40 : (0.56 + snoutLen * 0.16)));
    if (clayBaryJ || clayDiloJ) { eyeK = 1.04; eyeX = 0.25; eyeY = 0.12; }
    if (clayTuoJ) { eyeK = 1.02; eyeX = 0.24; eyeY = 0.12; }
    if (clayPachyJ || clayProtoJ) { eyeK = 1.08; eyeX = 0.265; eyeY = 0.12; }
    for (var es = -1; es <= 1; es += 2) {
      var ex = es * eyeX;
      hp.push({ g: prim.sph(0.16 * eyeK, 12, 9), c: 0xffffff, p: [ex, eyeY, eyeZ], s: [0.85, 1.05, 0.55] });
      hp.push({ g: prim.sph(0.11 * eyeK, 10, 8), c: 0x1a1418, p: [ex, eyeY - 0.01, eyeZ + 0.06], s: [0.88, 1.02, 0.55] });
      hp.push({ g: prim.sph(0.045 * eyeK, 7, 5), c: 0xffffff, p: [ex - es * 0.025, eyeY + 0.04, eyeZ + 0.105] });
      hp.push({ g: prim.sph(0.022 * eyeK, 5, 4), c: 0xffffff, p: [ex + es * 0.045, eyeY - 0.04, eyeZ + 0.108] });
      hp.push({ g: prim.sph(0.055, 8, 5), c: blushC, p: [es * (eyeX + 0.08), -0.02, blushZ], s: [0.8, 0.52, 0.28] });
      hp.push({ g: prim.sph(0.022, 6, 4), c: 0x2a1a16, p: [es * 0.085, -0.01, noseZJ] });
    }
    /* 头部幼体特征 */
    if (plan === "cera") {
      var frillJ = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4) * 0.72;
      var hnJ = F.horns != null ? F.horns : 3;
      if (clayPachyJ) {
        /* v184：肿头龙幼崽——圆润大圆顶（暖焦糖色，明显高出头顶）+ 沿顶缘一圈可见奶油圆瘤小角 + 奶油圆喙 + 小鼻瘤，无长角/无颈盾 */
        var pachDomeC = mixHex(pal.accent, accC, 0.42);
        hp.push({ g: prim.sph(1, 14, 10), c: pachDomeC, p: [0, 0.27, -0.03], s: [0.42, 0.29, 0.44] });
        hp.push({ g: prim.sph(1, 12, 8), c: mixHex(pachDomeC, hornC, 0.36), p: [0, 0.415, -0.07], s: [0.275, 0.12, 0.29] });
        var pachJRing = [0.20, 0.85, 2.25, 2.90, 3.55, 4.20, 4.85, 5.45];
        for (var pjn = 0; pjn < pachJRing.length; pjn++) {
          var pja2 = pachJRing[pjn];
          hp.push({ g: prim.sph(0.062, 8, 6), c: hornC, p: [Math.cos(pja2) * 0.398, 0.29, -0.03 + Math.sin(pja2) * 0.418], s: [1, 0.92, 1] });
        }
        hp.push({ g: prim.sph(1, 11, 8), c: hornC, p: [0, -0.155, 0.56], s: [0.215, 0.14, 0.20] });
        hp.push({ g: prim.cone(0.110, 0.20, 6), c: hornC, p: [0, -0.18, 0.675], r: [1.30, 0, 0], s: [0.94, 1, 0.86] });
        hp.push({ g: prim.sph(1, 10, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.235, 0.59], s: [0.15, 0.07, 0.16] });
        hp.push({ g: prim.sph(0.068, 8, 6), c: hornC, p: [0, 0.035, 0.595], s: [1, 0.8, 1] });
      } else if (clayProtoJ) {
        /* v184：原角龙幼崽——小圆颈盾（陶土边+奶油内圈+圆珠缘，微后倾）+ 大奶油喙 + 小圆鼻角（无大角） */
        var prJO = 0.54;
        hp.push({ g: prim.cyl(prJO, prJO * 0.93, 0.10, 16), c: accC, p: [0, 0.075, -0.32], r: [Math.PI / 2 - 0.14, 0, 0] });
        hp.push({ g: prim.cyl(prJO * 0.78, prJO * 0.78, 0.105, 16), c: mixHex(hornC, bellyC, 0.5), p: [0, 0.075, -0.29], r: [Math.PI / 2 - 0.14, 0, 0] });
        hp.push({ g: prim.cyl(prJO * 0.63, prJO * 0.63, 0.11, 16), c: mixHex(bodyC, bellyC, 0.22), p: [0, 0.075, -0.26], r: [Math.PI / 2 - 0.14, 0, 0] });
        for (var pjf = 0; pjf < 7; pjf++) {
          var pja = 0.10 + pjf * (Math.PI - 0.20) / 6;
          hp.push({ g: prim.sph(0.072, 8, 6), c: mixHex(hornC, accC, pjf % 2 ? 0.0 : 0.22), p: [Math.cos(pja) * prJO * 0.90, 0.075 + Math.sin(pja) * prJO * 0.90, -0.35], s: [1, 1, 0.88] });
        }
        hp.push({ g: prim.cone(0.076, 0.215, 5), c: hornC, p: [0, 0.118, 0.565], r: [0.40, 0, 0] });
        hp.push({ g: prim.sph(0.064, 8, 6), c: hornC, p: [0, 0.06, 0.552], s: [1.18, 0.74, 1.0] });
        hp.push({ g: prim.sph(1, 11, 8), c: hornC, p: [0, -0.145, 0.575], s: [0.185, 0.125, 0.195] });
        hp.push({ g: prim.cone(0.098, 0.23, 6), c: hornC, p: [0, -0.16, 0.695], r: [1.33, 0, 0], s: [0.90, 1, 0.83] });
        hp.push({ g: prim.sph(1, 10, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.235, 0.605], s: [0.135, 0.065, 0.15] });
      } else if (clay) {
        /* v180b：三角龙幼崽加宽扇形颈盾（珊瑚边）+ 奶油/鼠尾草内面 + 三只明显角胚 + 奶油喙 */
        var frJ = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
        var rOut = 0.58 * frJ;
        hp.push({ g: prim.cyl(rOut, rOut * 0.9, 0.10, 14), c: accC, p: [0, 0.08, -0.30], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.cyl(rOut * 0.82, rOut * 0.82, 0.105, 14), c: mixHex(hornC, bellyC, 0.5), p: [0, 0.08, -0.283], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.cyl(rOut * 0.60, rOut * 0.60, 0.11, 14), c: mixHex(bodyC, bellyC, 0.30), p: [0, 0.08, -0.258], r: [Math.PI / 2, 0, 0] });
        for (var fbi = 0; fbi < 5; fbi++) {
          var fa = 0.35 + fbi * (Math.PI - 0.7) / 4;
          hp.push({ g: prim.sph(0.065, 7, 5), c: hornC, p: [Math.cos(fa) * rOut * 0.88, 0.08 + Math.sin(fa) * rOut * 0.88, -0.33] });
        }
        if (hnJ >= 2) for (var hj = -1; hj <= 1; hj += 2) hp.push({ g: prim.cone(0.092, 0.30, 5), c: hornC, p: [hj * 0.275, 0.36, 0.14], r: [-0.38, 0, hj * -0.34] });
        if (hnJ >= 1) hp.push({ g: prim.cone(0.075, 0.21, 5), c: hornC, p: [0, 0.08, 0.58], r: [0.34, 0, 0] });
        hp.push({ g: prim.cone(0.11, 0.20, 5), c: hornC, p: [0, -0.14, 0.615], r: [1.25, 0, 0], s: [0.82, 1, 0.82] });
      } else {
        hp.push({ g: prim.cyl(0.5 * frillJ, 0.5 * frillJ, 0.08, 13), c: accC, p: [0, 0.06, -0.26], r: [Math.PI / 2, 0, 0] });
        for (var fbi = 0; fbi < 4; fbi++) {
          var fa = 0.6 + fbi * 0.62;
          hp.push({ g: prim.sph(0.06, 7, 5), c: hornC, p: [Math.cos(fa) * 0.46 * frillJ, 0.06 + Math.sin(fa) * 0.46 * frillJ, -0.3] });
        }
        if (hnJ >= 2) for (var hj = -1; hj <= 1; hj += 2) hp.push({ g: prim.cone(0.07, 0.2, 5), c: hornC, p: [hj * 0.22, 0.27, 0.2], r: [-0.35, 0, hj * -0.25] });
        if (hnJ >= 1) hp.push({ g: prim.cone(0.055, 0.14, 5), c: hornC, p: [0, 0.04, 0.56], r: [0.3, 0, 0] });
      }
    } else if (plan === "ther") {
      if (clayDiloJ) {
        /* v185：双脊龙幼崽——双冠加宽加厚加深（深黄绿+厚奶油顶脊/外侧边+珊瑚后珠），一眼双脊龙宝宝；
           加小花瓣颈伞（浅黄绿外圈+奶油中圈+身体色内芯+7 枚奶油/珊瑚花瓣缘，位于脑后、略大于头，不遮脸） */
        var diloJCrestC = mixHex(accC, 0x3f6d4e, 0.50);
        var diloJEdgeC = mixHex(hornC, bellyC, 0.42);
        for (var dcsJ = -1; dcsJ <= 1; dcsJ += 2) {
          hp.push({ g: prim.sph(1, 12, 8), c: diloJCrestC, p: [dcsJ * 0.132, 0.462, -0.04], r: [-0.24, 0, dcsJ * 0.06], s: [0.064, 0.178, 0.238] });
          hp.push({ g: prim.sph(1, 9, 6), c: diloJCrestC, p: [dcsJ * 0.128, 0.402, 0.14], r: [-0.24, 0, dcsJ * 0.06], s: [0.054, 0.09, 0.145] });
          hp.push({ g: prim.sph(1, 10, 7), c: diloJEdgeC, p: [dcsJ * 0.146, 0.558, -0.052], r: [-0.24, 0, dcsJ * 0.06], s: [0.034, 0.086, 0.185] });
          hp.push({ g: prim.sph(1, 9, 6), c: diloJEdgeC, p: [dcsJ * 0.176, 0.465, -0.035], r: [-0.24, 0, dcsJ * 0.06], s: [0.019, 0.105, 0.15] });
          hp.push({ g: prim.sph(0.046, 8, 6), c: mixHex(accC, 0xe0764e, 0.65), p: [dcsJ * 0.135, 0.41, -0.255], r: [-0.24, 0, 0], s: [0.75, 1.0, 0.85] });
        }
        var diloJR = 0.54;
        hp.push({ g: prim.cyl(diloJR * 0.84, diloJR, 0.065, 18), c: mixHex(accC, bellyC, 0.32), p: [0, -0.07, -0.31], r: [Math.PI / 2 - 0.14, 0, 0] });
        hp.push({ g: prim.cyl(diloJR * 0.64, diloJR * 0.76, 0.07, 16), c: mixHex(hornC, bellyC, 0.50), p: [0, -0.07, -0.282], r: [Math.PI / 2 - 0.14, 0, 0] });
        hp.push({ g: prim.cyl(diloJR * 0.42, diloJR * 0.50, 0.075, 14), c: mixHex(accC, bodyC, 0.28), p: [0, -0.07, -0.255], r: [Math.PI / 2 - 0.14, 0, 0] });
        for (var dfj = 0; dfj < 7; dfj++) {
          var dfja = 0.04 + dfj * (Math.PI - 0.08) / 6;
          hp.push({ g: prim.sph(0.058, 8, 6), c: (dfj % 2 ? diloJEdgeC : mixHex(accC, 0xe0764e, 0.58)), p: [Math.cos(dfja) * diloJR * 0.90, -0.07 + Math.sin(dfja) * diloJR * 0.90, -0.335], s: [1, 1, 0.85] });
        }
      } else if (clayTyrJ) {
        /* v183a：霸王龙幼崽圆钝眉脊 + 头顶/后脑软绒羽（小钝牙不凶） */
        for (var bs2 = -1; bs2 <= 1; bs2 += 2) hp.push({ g: prim.sph(1, 9, 6), c: accC, p: [bs2 * 0.215, 0.285, 0.20], r: [0, 0, bs2 * 0.22], s: [0.13, 0.062, 0.115] });
        hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0.02, 0.47, -0.12], r: [-0.50, 0, 0.12], s: [0.07, 0.115, 0.045] });
        hp.push({ g: prim.sph(1, 8, 5), c: coralC, p: [-0.06, 0.455, -0.16], r: [-0.62, 0, -0.18], s: [0.06, 0.105, 0.04] });
      } else {
        if (F.brow) for (var bs = -1; bs <= 1; bs += 2) hp.push({ g: prim.cone(0.055, 0.15, 4), c: accC, p: [bs * 0.22, 0.32, 0.2], r: [-0.5, 0, bs * 0.3] });
        if (F.crest) for (var cs = -1; cs <= 1; cs += 2) hp.push({ g: prim.cone(0.09, 0.18, 4), c: accC, p: [cs * 0.12, 0.4, 0.08], s: [0.5, 1, 1] });
        if (F.horn) hp.push({ g: prim.cone(0.07, 0.17, 5), c: hornC, p: [0, 0.06, 0.56], r: [0.35, 0, 0] });
      }
    } else if (plan === "rapt") {
      var tuftN = F.feather || F.crest ? 3 : 1;
      if (clay && (F.feather || F.crest)) {
        /* v180c：迅猛龙幼崽 5 枚大扇形羽片（叶片形，高约头高 1/3，珊瑚/奶油相间，立在头顶后侧，正/侧/3/4 可见） */
        var rxJ = -0.35, cosRx = Math.cos(rxJ);
        for (var rt2 = 0; rt2 < 5; rt2++) {
          var rk = rt2 - 2, aRk = Math.abs(rk);
          var L = 0.43 - aRk * 0.05;
          var rzJ = -rk * 0.32;
          var dirX = -Math.sin(rzJ) * cosRx, dirY = Math.cos(rzJ) * cosRx, dirZ = Math.sin(rxJ) * Math.cos(rzJ);
          var bxJ = rk * 0.068, byJ = 0.405 - aRk * 0.018, bzJ = -0.015 - aRk * 0.028;
          hp.push({
            g: prim.sph(1, 9, 6), c: (rt2 % 2 === 0 ? coralC : creamC),
            p: [bxJ + dirX * L * 0.5, byJ + dirY * L * 0.5, bzJ + dirZ * L * 0.5],
            r: [rxJ, 0, rzJ],
            s: [0.084 - aRk * 0.006, L * 0.52, 0.046]
          });
        }
      } else {
        for (var rt = 0; rt < tuftN; rt++) hp.push({ g: prim.cone(0.06, 0.2, 4), c: accC, p: [(rt - 1) * 0.11, 0.4, -0.06], r: [-0.9, 0, (rt - 1) * 0.25] });
      }
    } else if (plan === "anky") {
      for (var ah = -1; ah <= 1; ah += 2) hp.push({ g: prim.cone(0.06, 0.15, 4), c: hornC, p: [ah * 0.28, 0.18, -0.02], r: [0, 0, ah * -0.9] });
      if (clay) {
        /* v183a：甲龙幼崽奶油小喙 + 圆鼻钉（可爱圆钝） */
        hp.push({ g: prim.sph(1, 10, 7), c: hornC, p: [0, -0.17, 0.56 + snoutLen * 0.20], s: [0.19, 0.10, 0.17] });
        hp.push({ g: prim.sph(1, 9, 6), c: hornC, p: [0, 0.055, 0.54 + snoutLen * 0.20], s: [0.07, 0.055, 0.075] });
      }
      if (F.horn) hp.push({ g: prim.cone(0.08, 0.16, 5), c: hornC, p: [0, -0.14, 0.58], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      if (!clayTuoJ) {
        if (F.horn) hp.push({ g: prim.cone(0.06, 0.12, 5), c: hornC, p: [0, 0.32, 0.16] });
        for (var sj = 0; sj < 3; sj++) hp.push({ g: prim.cone(0.07, 0.12, 4), c: accC, p: [0, 0.4 - sj * 0.03, 0.04 - sj * 0.14], s: [0.4, 1, 1] });
      }
    } else if (plan === "spin") {
      if (clayBaryJ) {
        for (var brjS = -1; brjS <= 1; brjS += 2) hp.push({ g: prim.sph(1, 8, 6), c: accC, p: [brjS * 0.13, 0.40, -0.04], s: [0.055, 0.07, 0.16] });
      } else {
        hp.push({ g: prim.cone(0.07, 0.2, 4), c: accC, p: [0, 0.36, -0.06], r: [-0.8, 0, 0] });
      }
    } else if (plan === "saur" && F.crest) {
      hp.push({ g: prim.sph(0.36, 10, 8), c: accC, p: [0, 0.32, -0.04], s: [0.55, 0.42, 0.8] });
    } else if (plan === "pter") {
      if (clayPterJ) {
        if (F.crest && F.crest >= 2) {
          /* 无齿翼龙幼崽：一整片长而可辨的后掠骨冠（根部埋入头顶，向后上方扫出）+ 珊瑚冠基 */
          hp.push({ g: prim.sph(1, 10, 7), c: hornC, p: [0, 0.50, -0.20], r: [-0.62, 0, 0], s: [0.098, 0.105, 0.38] });
          hp.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 0.43, -0.04], r: [-0.40, 0, 0], s: [0.088, 0.07, 0.135] });
        } else if (F.crest) {
          /* 翼手龙幼崽：小巧圆润头冠（比无齿翼龙短一截） */
          hp.push({ g: prim.sph(1, 9, 6), c: hornC, p: [0, 0.46, -0.10], r: [-0.55, 0, 0], s: [0.078, 0.085, 0.19] });
          hp.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 0.40, -0.04], r: [-0.35, 0, 0], s: [0.072, 0.06, 0.10] });
        }
      } else if (F.crest) {
        hp.push({ g: prim.cone(0.08, 0.24, 5), c: accC, p: [0, 0.36, -0.16], r: [-1.0, 0, 0] });
      }
    }
    if (fluffy && !(clay && plan === "rapt") && !clayPterJ && !clayTyrJ) {
      for (var hf = 0; hf < 3; hf++) hp.push({ g: prim.sph(1, 7, 5), c: mixHex(bellyC, 0xffffff, 0.35), p: [-0.16 + hf * 0.16, 0.44, 0.08], s: [0.12, 0.1, 0.12] });
    }
    var headMesh = new T.Mesh(merge(hp, jMergeOpts), jMat);
    var headGroup = new T.Group();
    headGroup.position.set(0, headY, headZ);
    headGroup.add(headMesh);
    inner.add(headGroup);

    var pack = gearPartsFromOpts(opts);
    var tailScaleG = Math.max(0.62, tailLen / 1.35);
    var gres = addProcGear(root, inner, headGroup, tailGroup, opts, pack, headR, tailLen, {
      gearScale: 0.7, tailScale: tailScaleG, headGearScale: 0.95, auraR: 0.62,
      anchors: { back: [0, 0.92, -0.74], badge: [0, 0.82, 0.76], weapon: [0.5, 0.9, 0.5], handheld: [-0.5, 0.88, 0.52] }
    });
    /* v151b：头身比略收小一点（头组整体×0.88），仍是大头幼体但不再头大得离谱 */
    headGroup.scale.setScalar(clayTyrJ ? 0.98 : 0.88);
    var dms = procDims(inner);
    var finalScale = s * speciesScale;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: wings,
      plan: plan, scale: finalScale, stage: 1, tired: !!opts.tired,
      phase: (hashStr(String(plan || "d") + (seed || "")) % 100) / 17,
      gear: gres.gear, aura: gres.aura, _gearSlots: {}, _auraHex: pack.auraHex,
      _procAnim: true, speciesPlan: plan, pattern: pat, speciesScale: speciesScale,
      rigged: { dims: dms }
    };
    return root;
  }
  function armP(P) { return P && P.arm != null ? clamp(P.arm, 0.4, 1.4) : 1; }

  /* ---------- 机甲（stage 3）：独立硬表面机甲建模（不是真模型加线） ----------
   * 分块装甲：头盔/肩甲/胸甲/背甲/尾甲/机械腿/机械臂/机械翼；金属底 + 物种色镶边 + 青蓝发光缝/眼/核心。
   * 按 plan + P/F 生成不同机甲部件：剑龙装甲板、棘龙机甲帆、甲龙尾锤、三角龙盾角、翼龙机翼、长颈颈甲等。 */
  function buildMecha(plan, opts, pal, s, sp) {
    opts = opts || {};
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var seed = opts.seed, pat = speciesPattern(opts, sp);
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter");
    var isSaur = plan === "saur";
    var speciesScale = clamp(P.s || 1, 0.78, 1.18) * 1.04;
    /* v151b：金属改成深钢/枪灰（按亮度封顶，不再浅到发白糊掉分块）；青蓝只做细缝与眼 */
    function capL(hex, maxL) { var c = new T.Color(hex), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.min(hsl.l, maxL)); return c.getHex(); }
    var steelC = capL(mixHex(0x46525f, pal.accent, 0.34), 0.36);
    var lightC = capL(mixHex(0x8b97a5, pal.body, 0.22), 0.54);
    var trimC = capL(mixHex(0x28323e, pal.accent, 0.3), 0.27);
    var darkC = 0x161c24;
    var cyan = 0x7fe0ff;
    var glowSp = mixHex(0x7fe0ff, pal.accent, 0.25);
    var root = new T.Group(), inner = new T.Group();
    root.add(inner);
    var sh = new T.Mesh(prim.circle(0.74, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.05, 1.25, 1); sh.position.y = 0.025; root.add(sh);
    var bp = [];
    /* 躯干：分块硬表面装甲（胸-腰-臀三段收窄，三档金属色拉开层次） */
    bp.push({ g: prim.box(0.78, 0.56, 0.84), c: steelC, p: [0, 1.16, 0.06] });
    bp.push({ g: prim.box(0.6, 0.2, 0.54), c: lightC, p: [0, 1.44, 0.14] });
    bp.push({ g: prim.box(0.56, 0.3, 0.5), c: trimC, p: [0, 0.9, -0.04] });
    bp.push({ g: prim.box(0.68, 0.36, 0.64), c: steelC, p: [0, 0.84, -0.16] });
    bp.push({ g: prim.box(0.5, 0.36, 0.62), c: lightC, p: [0, 1.04, 0.3] });
    bp.push({ g: prim.box(0.18, 0.36, 0.08), c: darkC, p: [0, 1.18, 0.58] });
    bp.push({ g: prim.box(0.055, 0.3, 0.05), c: cyan, p: [0, 1.14, 0.63] });
    bp.push({ g: prim.box(0.26, 0.045, 0.05), c: cyan, p: [0, 1.32, 0.56] });
    for (var sn2 = -1; sn2 <= 1; sn2 += 2) {
      bp.push({ g: prim.box(0.08, 0.56, 0.68), c: darkC, p: [sn2 * 0.42, 1.14, 0.02] });
      bp.push({ g: prim.box(0.12, 0.3, 0.42), c: trimC, p: [sn2 * 0.48, 1.2, 0.26], r: [0, sn2 * 0.18, 0] });
    }
    /* 肩甲 */
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      bp.push({ g: prim.box(0.3, 0.24, 0.44), c: lightC, p: [sgn * 0.55, 1.44, 0.12], r: [0, 0, sgn * 0.16] });
      bp.push({ g: prim.box(0.1, 0.34, 0.4), c: darkC, p: [sgn * 0.69, 1.3, 0.1] });
      bp.push({ g: prim.box(0.34, 0.14, 0.22), c: steelC, p: [sgn * 0.48, 1.54, -0.3], r: [0.2, 0, sgn * 0.12] });
      bp.push({ g: prim.box(0.07, 0.12, 0.07), c: cyan, p: [sgn * 0.72, 1.46, 0.12] });
      if (F.spikes) bp.push({ g: prim.cone(0.08, 0.3, 5), c: lightC, p: [sgn * 0.64, 1.68, 0.08], r: [0, 0, sgn * -0.4] });
    }
    /* 颈 / 头座：粗装甲颈连接躯干与头盔，头颈不再断开 */
    var neckY = isSaur ? 1.78 : 1.62, headY = isSaur ? (1.96 + 0.28 * clamp(P.neckLen || 1, 0.75, 1.55)) : 1.74;
    addSeg(bp, 0, 1.36, 0.26, 0, neckY, isSaur ? 0.4 : 0.26, 0.24, 0.18, steelC, 8);
    if (isSaur) addSeg(bp, 0, 1.5, 0.3, 0, headY - 0.12, 0.44, 0.22, 0.17, steelC, 8);
    for (var nr = 0; nr < 2; nr++) bp.push({ g: prim.cyl(0.25 - nr * 0.02, 0.27 - nr * 0.02, 0.09, 8), c: trimC, p: [0, 1.46 + nr * 0.14, 0.3 + nr * 0.02], r: [0.42, 0, 0] });
    bp.push({ g: prim.box(0.26, 0.05, 0.04), c: cyan, p: [0, 1.5, 0.46] });
    /* 背甲 / 物种机甲部件（底座+装甲板，从身体结构长出来） */
    bp.push({ g: prim.box(0.54, 0.4, 0.28), c: trimC, p: [0, 1.34, -0.5] });
    bp.push({ g: prim.box(0.38, 0.1, 0.22), c: lightC, p: [0, 1.55, -0.56] });
    bp.push({ g: prim.box(0.24, 0.035, 0.05), c: cyan, p: [0, 1.51, -0.64] });
    if (plan === "steg") {
      var sn = Math.max(3, Math.min(7, F.plates || 5));
      for (var s1 = 0; s1 < sn; s1++) {
        var sf = sn === 1 ? 0.5 : s1 / (sn - 1);
        bp.push({ g: prim.box(0.2, 0.36 + 0.12 * (s1 % 2), 0.3), c: lightC, p: [0, 1.66 + 0.06 * (s1 % 2), 0.34 - sf * 1.1], r: [0.18, 0, 0] });
        bp.push({ g: prim.box(0.22, 0.08, 0.26), c: trimC, p: [0, 1.82 + 0.06 * (s1 % 2), 0.34 - sf * 1.1], r: [0.18, 0, 0] });
        if (s1 % 2 === 0) bp.push({ g: prim.box(0.05, 0.14, 0.2), c: cyan, p: [0.09, 1.74, 0.34 - sf * 1.1], r: [0.18, 0, 0] });
      }
    } else if (plan === "spin") {
      var sailP = clamp(P.sail || 1, 0.5, 1.2);
      for (var s2 = 0; s2 < 5; s2++) {
        var sf2 = s2 / 4;
        var shh = (0.76 - Math.abs(s2 - 2) * 0.12) * sailP;
        bp.push({ g: prim.cone(0.2, shh, 4), c: lightC, p: [0, 1.42 + shh * 0.42, 0.28 - sf2 * 0.9], s: [0.3, 1, 1] });
        bp.push({ g: prim.box(0.045, shh * 0.62, 0.12), c: cyan, p: [0, 1.44 + shh * 0.42, 0.28 - sf2 * 0.9] });
      }
    } else if (plan === "anky") {
      for (var a1 = 0; a1 < 3; a1++) {
        bp.push({ g: prim.box(0.52, 0.15, 0.36), c: lightC, p: [0, 1.5, 0.26 - a1 * 0.34], r: [0.1, 0, 0] });
        bp.push({ g: prim.box(0.54, 0.06, 0.1), c: trimC, p: [0, 1.59, 0.26 - a1 * 0.34] });
        bp.push({ g: prim.box(0.12, 0.04, 0.08), c: cyan, p: [0.16, 1.6, 0.26 - a1 * 0.34] });
      }
      var spn = Math.max(1, Math.min(4, F.spikes || 2));
      for (var a2 = 0; a2 < spn; a2++) for (var a3 = -1; a3 <= 1; a3 += 2) bp.push({ g: prim.cone(0.08, 0.26, 4), c: lightC, p: [a3 * 0.42, 1.44, 0.24 - a2 * 0.28], r: [0, 0, a3 * -0.9] });
    } else if (plan === "cera") {
      for (var c1 = -1; c1 <= 1; c1 += 2) bp.push({ g: prim.box(0.3, 0.16, 0.36), c: lightC, p: [c1 * 0.44, 1.3, 0.22], r: [0, 0, c1 * 0.2] });
    } else if (plan === "saur") {
      for (var n1 = 0; n1 < 4; n1++) bp.push({ g: prim.cyl(0.27 - n1 * 0.025, 0.29 - n1 * 0.025, 0.09, 8), c: n1 % 2 ? trimC : lightC, p: [0, 1.5 + n1 * 0.13, 0.31 + n1 * 0.025], r: [0.35, 0, 0] });
    } else if (plan === "ther" || plan === "rapt") {
      var finN = F.feather ? 4 : 3;
      for (var f1 = 0; f1 < finN; f1++) bp.push({ g: prim.cone(0.11, 0.34, 4), c: lightC, p: [0, 1.62, 0.28 - f1 * 0.22], r: [-0.35, 0, 0], s: [0.35, 1, 1] });
    }
    /* 机甲花纹/脉冲条：按 pattern 生成装甲板条纹或铆钉 */
    addBodyPattern(bp, pat, seed, [0, 1.1, 0.02], [0.6, 0.48, 0.6], [lightC, trimC], 3);
    /* 确定性 id 变体：无特征物种也各有 1-2 块装甲鳍 */
    var idRank = (hashStr(String(seed == null ? "x" : seed)) % 3) + (speciesTier(opts, sp) >= 3 ? 1 : 0);
    for (var idk = 0; idk <= idRank; idk++) bp.push({ g: prim.box(0.12, 0.26, 0.22), c: lightC, p: [(idk % 2 ? 1 : -1) * 0.36, 1.62, -0.2 - idk * 0.2], r: [0.2, 0, (idk % 2 ? 1 : -1) * 0.25] });

    /* 机械腿（2 或 4 条，独立 pivot 摆动） */
    var legGeo = merge([
      { g: prim.box(0.3, 0.34, 0.34), c: steelC, p: [0, -0.16, 0] },
      { g: prim.box(0.22, 0.12, 0.08), c: lightC, p: [0, -0.1, 0.19] },
      { g: prim.sph(0.14, 8, 6), c: lightC, p: [0, -0.34, 0.02] },
      { g: prim.box(0.24, 0.34, 0.28), c: steelC, p: [0, -0.52, 0.02] },
      { g: prim.box(0.18, 0.1, 0.06), c: lightC, p: [0, -0.54, 0.17] },
      { g: prim.box(0.32, 0.14, 0.46), c: trimC, p: [0, -0.68, 0.08] },
      { g: prim.box(0.3, 0.08, 0.12), c: lightC, p: [0, -0.63, 0.26] },
      { g: prim.cone(0.06, 0.17, 4), c: lightC, p: [0, -0.71, 0.34], r: [Math.PI / 2, 0, 0] },
      { g: prim.cone(0.055, 0.16, 4), c: lightC, p: [0.12, -0.71, 0.3], r: [Math.PI / 2, 0, 0.28] },
      { g: prim.cone(0.055, 0.16, 4), c: lightC, p: [-0.12, -0.71, 0.3], r: [Math.PI / 2, 0, -0.28] },
      { g: prim.box(0.22, 0.06, 0.04), c: cyan, p: [0, -0.33, 0.18] }
    ]);
    var legPos = biped ? [[0.35, 0.74, -0.06], [-0.35, 0.74, -0.06]] : [[0.37, 0.74, 0.38], [-0.37, 0.74, 0.38], [0.37, 0.74, -0.38], [-0.37, 0.74, -0.38]];
    var legs = [];
    legPos.forEach(function (pos) {
      var m = new T.Mesh(legGeo, vcMat);
      m.position.set(pos[0], pos[1], pos[2]);
      inner.add(m); legs.push(m);
    });

    /* 机械臂（双足非翼龙） */
    if (biped && plan !== "pter") {
      var armLen = (plan === "rapt" ? 0.52 : 0.36) * (0.7 + 0.3 * armP(P));
      for (var as = -1; as <= 1; as += 2) {
        addSeg(bp, as * 0.52, 1.3, 0.14, as * 0.6, 1.12 - armLen * 0.2, 0.34, 0.11, 0.1, darkC, 7);
        bp.push({ g: prim.box(0.22, 0.28, 0.26), c: lightC, p: [as * 0.63, 1.1 - armLen * 0.3, 0.38] });
        addSeg(bp, as * 0.63, 1.02 - armLen * 0.3, 0.42, as * 0.6, 0.9 - armLen * 0.3, 0.58, 0.1, 0.085, steelC, 7);
        bp.push({ g: prim.box(0.16, 0.14, 0.18), c: steelC, p: [as * 0.6, 0.9 - armLen * 0.3, 0.62] });
        bp.push({ g: prim.cone(0.055, 0.17, 4), c: lightC, p: [as * 0.6, 0.85 - armLen * 0.3, 0.72], r: [1.15, 0, 0] });
        bp.push({ g: prim.box(0.1, 0.045, 0.1), c: cyan, p: [as * 0.63, 1.17 - armLen * 0.2, 0.4] });
      }
    }
    /* 机械翼（pter）：可扇动 */
    var wings = [];
    if (plan === "pter") {
      var wSpan = clamp(P.wing || 1, 0.78, 1.35);
      var wg = merge([
        { g: prim.box(0.95, 0.055, 0.36), c: steelC, p: [0.52, 0.04, -0.04], r: [0, 0.15, -0.12] },
        { g: prim.box(0.52, 0.05, 0.42), c: lightC, p: [0.98, 0.08, -0.22], r: [0, 0.42, -0.06] },
        { g: prim.box(0.6, 0.022, 0.05), c: cyan, p: [0.66, 0.11, -0.12] },
        { g: prim.cyl(0.055, 0.065, 0.94, 7), c: trimC, p: [0.44, 0.1, 0], r: [0, 0, -1.4] },
        { g: prim.cone(0.07, 0.28, 4), c: lightC, p: [1.26, 0.08, -0.36], r: [0, 0, -1.3] }
      ]);
      var wr = new T.Mesh(wg, vcMat), wl = new T.Mesh(wg, vcMat);
      var grpR = new T.Group(), grpL = new T.Group();
      grpR.position.set(0.38, 1.22, 0.02); grpR.scale.setScalar(wSpan); grpR.add(wr);
      grpL.position.set(-0.38, 1.22, 0.02); grpL.scale.set(-wSpan, wSpan, wSpan); grpL.add(wl);
      inner.add(grpR); inner.add(grpL);
      wings = [grpL, grpR];
    }

    /* 装甲尾 */
    var tailLen = (isSaur ? 1.55 : (plan === "anky" ? 1.15 : (plan === "pter" ? 0.85 : 1.2))) * clamp(P.tail || 1, 0.7, 1.45);
    var tp = [];
    addSeg(tp, 0, 0, 0, 0, -0.03, -tailLen * 0.42, 0.28, 0.2, darkC, 8);
    addSeg(tp, 0, -0.03, -tailLen * 0.42, 0, -0.05, -tailLen * 0.8, 0.2, 0.14, steelC, 8);
    addSeg(tp, 0, -0.05, -tailLen * 0.8, 0, -0.04, -tailLen, 0.14, 0.075, trimC, 8);
    tp.push({ g: prim.box(0.26, 0.13, 0.32), c: steelC, p: [0, 0.17, -tailLen * 0.18] });
    tp.push({ g: prim.box(0.2, 0.11, 0.28), c: lightC, p: [0, 0.13, -tailLen * 0.48] });
    tp.push({ g: prim.box(0.14, 0.09, 0.22), c: steelC, p: [0, 0.08, -tailLen * 0.76] });
    tp.push({ g: prim.box(0.12, 0.045, 0.1), c: cyan, p: [0, 0.25, -tailLen * 0.18] });
    if (plan === "anky") {
      if (F.club) {
        tp.push({ g: prim.oct(0.28, 0), c: lightC, p: [0, -0.03, -tailLen] });
        for (var tk = 0; tk < 4; tk++) {
          var ta = tk * Math.PI / 2 + 0.5;
          tp.push({ g: prim.cone(0.07, 0.26, 4), c: cyan, p: [Math.cos(ta) * 0.22, -0.03 + Math.sin(ta) * 0.22, -tailLen], r: [0, 0, -ta + Math.PI / 2] });
        }
      }
    } else if (plan === "steg") {
      for (var st = 0; st < 3; st++) tp.push({ g: prim.box(0.17, 0.3, 0.26), c: lightC, p: [0, 0.14, -tailLen * (0.3 + st * 0.2)] });
    } else if (plan === "spin") {
      tp.push({ g: prim.cone(0.18, 0.52, 4), c: lightC, p: [0, 0.24, -tailLen * 0.42], s: [0.3, 1, 1] });
    } else if (plan === "ther" || plan === "rapt" || plan === "saur") {
      for (var ts2 = 0; ts2 < 2; ts2++) tp.push({ g: prim.cone(0.1, 0.22, 4), c: lightC, p: [0, 0.12, -tailLen * (0.36 + ts2 * 0.24)] });
    }
    var tailGroup = new T.Group();
    tailGroup.position.set(0, 0.96, -0.48);
    tailGroup.add(new T.Mesh(merge(tp), vcMat));
    inner.add(tailGroup);

    var bodyMesh = new T.Mesh(merge(bp), vcMat);
    inner.add(bodyMesh);

    /* 机甲头：恐龙形头盔（高颅顶 + 前伸吻部 + 下颌 + 面甲 + 发光眼） */
    var hp = [];
    hp.push({ g: prim.box(0.52, 0.4, 0.52), c: steelC, p: [0, 0.02, -0.02] });
    hp.push({ g: prim.box(0.46, 0.16, 0.5), c: lightC, p: [0, 0.22, -0.04] });
    hp.push({ g: prim.box(0.4, 0.24, 0.44), c: steelC, p: [0, -0.04, 0.4] });
    hp.push({ g: prim.box(0.34, 0.14, 0.36), c: lightC, p: [0, 0.15, 0.38] });
    hp.push({ g: prim.box(0.34, 0.16, 0.34), c: darkC, p: [0, -0.2, 0.32] });
    hp.push({ g: prim.box(0.26, 0.06, 0.06), c: cyan, p: [0, 0.16, 0.62] });
    for (var hs = -1; hs <= 1; hs += 2) {
      hp.push({ g: prim.box(0.1, 0.3, 0.34), c: trimC, p: [hs * 0.31, -0.02, 0.0] });
      hp.push({ g: prim.cyl(0.15, 0.16, 0.08, 8), c: lightC, p: [hs * 0.35, 0.2, 0.0], r: [0, 0, Math.PI / 2] });
      hp.push({ g: prim.box(0.12, 0.15, 0.18), c: lightC, p: [hs * 0.3, 0.0, 0.4], r: [0, 0, hs * 0.15] });
    }
    if (plan === "cera") {
      var fr = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
      hp.push({ g: prim.cyl(0.58 * fr, 0.62 * fr, 0.1, 6), c: trimC, p: [0, 0.08, -0.36], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cyl(0.42 * fr, 0.46 * fr, 0.12, 6), c: steelC, p: [0, 0.08, -0.36], r: [Math.PI / 2, 0, 0] });
      for (var hn = -1; hn <= 1; hn++) hp.push({ g: prim.cone(0.09, hn === 0 ? 0.3 : 0.44, 5), c: cyan, p: [hn * 0.24, 0.34 + (hn === 0 ? 0.1 : 0), 0.3], r: [-0.3, 0, hn * 0.22] });
    } else if (plan === "pter") {
      hp.push({ g: prim.cone(0.14, 0.5, 6), c: cyan, p: [0, -0.08, 0.6], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.1, 0.36, 6), c: trimC, p: [0, -0.2, 0.52], r: [Math.PI / 2, 0, 0] });
      if (F.crest) hp.push({ g: prim.box(0.08, 0.36, 0.4), c: trimC, p: [0, 0.38, -0.18], r: [-0.3, 0, 0] });
    } else if (plan === "ther" || plan === "spin") {
      if (F.brow) for (var bb = -1; bb <= 1; bb += 2) hp.push({ g: prim.cone(0.08, 0.26, 4), c: trimC, p: [bb * 0.24, 0.32, 0.24], r: [-0.45, 0, bb * 0.3] });
      if (F.crest) for (var cc = -1; cc <= 1; cc += 2) hp.push({ g: prim.box(0.16, 0.22, 0.12), c: trimC, p: [cc * 0.14, 0.4, 0.04], r: [0, 0, cc * -0.35] });
      if (F.horn) hp.push({ g: prim.cone(0.09, 0.32, 5), c: cyan, p: [0, 0.02, 0.56], r: [0.35, 0, 0] });
      if (!F.brow && !F.crest && !F.horn) hp.push({ g: prim.cone(0.07, 0.22, 4), c: trimC, p: [0, 0.38, -0.08], r: [-0.5, 0, 0] });
    } else if (plan === "rapt") {
      var rc = F.feather || F.crest ? 3 : 1;
      for (var rk = 0; rk < rc; rk++) hp.push({ g: prim.cone(0.07, 0.26, 4), c: trimC, p: [(rk - 1) * 0.12, 0.38, -0.1], r: [-0.9, 0, (rk - 1) * 0.28] });
    } else if (plan === "anky") {
      for (var ak = -1; ak <= 1; ak += 2) hp.push({ g: prim.cone(0.08, 0.26, 5), c: cyan, p: [ak * 0.28, 0.16, 0.28], r: [0, 0, ak * -0.8] });
      hp.push({ g: prim.cone(0.1, 0.26, 5), c: trimC, p: [0, -0.14, 0.5], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      for (var sk = 0; sk < 2; sk++) hp.push({ g: prim.box(0.08, 0.26, 0.2), c: trimC, p: [0, 0.36 - sk * 0.1, 0.08 - sk * 0.22], r: [0.2, 0, 0] });
    } else if (plan === "saur") {
      hp.push({ g: prim.box(0.08, 0.36, 0.42), c: trimC, p: [0, 0.34, -0.06], r: [0.2, 0, 0] });
      if (F.crest) hp.push({ g: prim.cyl(0.3, 0.3, 0.08, 9), c: trimC, p: [0, 0.28, -0.04], r: [Math.PI / 2, 0, 0] });
    }
    /* 机甲 id 细节：天线/散热片数量按 seed 决定 */
    var ant = hashStr(String(seed == null ? "x" : seed)) % 3;
    for (var an = 0; an < ant; an++) hp.push({ g: prim.cyl(0.02, 0.025, 0.28, 5), c: cyan, p: [(an % 2 ? 1 : -1) * 0.2, 0.5, -0.16 - 0.06 * an], r: [0, 0, 0] });
    var headR = 0.36;
    var headGroup = new T.Group();
    headGroup.position.set(0, headY, isSaur ? 0.44 : 0.36);
    headGroup.add(new T.Mesh(merge(hp), vcMat));
    var eyeGlow = new T.Mesh(merge([
      { g: prim.box(0.1, 0.075, 0.05), c: cyan, p: [0.17, 0.07, 0.615] },
      { g: prim.box(0.1, 0.075, 0.05), c: cyan, p: [-0.17, 0.07, 0.615] }
    ]), glowBasic(glowSp));
    headGroup.add(eyeGlow);
    inner.add(headGroup);
    var core = new T.Mesh(prim.oct(0.12, 0), glowBasic(glowSp));
    core.position.set(0, 1.14, 0.665);
    inner.add(core);

    var pack = gearPartsFromOpts(opts);
    var tailScaleG = Math.max(0.72, tailLen / 1.35);
    var gres = addProcGear(root, inner, headGroup, tailGroup, opts, pack, headR, tailLen, {
      gearScale: 0.95, tailScale: tailScaleG, headGearScale: 1.0, auraR: 0.8,
      anchors: { back: [0, 1.5, -0.62], badge: [0, 1.16, 0.68], weapon: [0.58, 1.22, 0.44], handheld: [-0.58, 1.2, 0.46] }
    });
    var dms = procDims(inner);
    var finalScale = s * speciesScale;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: wings,
      plan: plan, scale: finalScale, stage: 3, tired: !!opts.tired,
      phase: (hashStr(String(plan || "d") + (seed || "")) % 100) / 17,
      gear: gres.gear, aura: gres.aura, _gearSlots: {}, _auraHex: pack.auraHex,
      _procAnim: true, speciesPlan: plan, pattern: pat, speciesScale: speciesScale,
      glowParts: [core, eyeGlow], halo: null, rigged: { dims: dms }
    };
    return root;
  }

  /* ---------- 究极（stage 4）：独立究极神兽建模（比机甲更大、更亮、更有轮廓） ----------
   * 晶体背脊/尾刺/肩后晶簇、能量翼、光环、晶冠、发光核心与提亮配色；按 plan/P/F 变化：
   * 剑龙晶板、棘龙晶帆、甲龙晶锤、三角龙晶盾晶角、长颈晶鬃、翼龙晶翼、兽脚类晶冠等。 */
  function buildUltimate(plan, opts, pal, s, sp) {
    opts = opts || {};
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var seed = opts.seed, pat = speciesPattern(opts, sp);
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter");
    var isSaur = plan === "saur";
    var speciesScale = clamp(P.s || 1, 0.78, 1.18) * 1.1;
    /* v151b：究极主体整体提亮（最低亮度/饱和度封底），亮底小岛和暗底预览都不再是黑团 */
    var bodyC = ensureBright(tweakHex(pal.body, 0.01, 0.06, 0), 0.58, 1.12, 0.42);
    var bellyC = ensureBright(lightenHex(pal.belly, 0.08), 0.8, 1.0, 0.68);
    var accC = ensureBright(tweakHex(pal.accent, -0.02, 0.1, 0), 0.52, 1.15, 0.42);
    var armorC = ensureBright(mixHex(0xe6edf5, pal.accent, 0.25), 0.68, 0.95, 0.65);
    var darkC = ensureBright(mixHex(accC, 0x2a2040, 0.35), 0.24, 1.0, 0.16);
    var cryA = 0x7fe0ff, cryB = 0xffe066, cryC = 0xc08cff;
    var energyC = ensureBright(mixHex(cryA, accC, 0.25), 0.62, 1.0, 0.55);
    var glowSp = ensureBright(mixHex(0xb8f7ff, pal.accent, 0.15), 0.72, 1.0, 0.68);
    var clawC = lightenHex(pal.horn, 0.35);
    var root = new T.Group(), inner = new T.Group();
    root.add(inner);
    var sh = new T.Mesh(prim.circle(0.86, 20), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.05, 1.28, 1); sh.position.y = 0.03; root.add(sh);
    var bp = [];
    /* 更大更流线的躯干 + 晶核 */
    bp.push({ g: prim.sph(1, 16, 11), c: bodyC, p: [0, 1.04, 0], s: [0.64, 0.55, 0.86] });
    bp.push({ g: prim.sph(1, 13, 9), c: bodyC, p: [0, 1.16, 0.34], s: [0.52, 0.48, 0.5] });
    bp.push({ g: prim.sph(1, 13, 9), c: bodyC, p: [0, 0.98, -0.46], s: [0.5, 0.46, 0.52] });
    bp.push({ g: prim.sph(1, 12, 8), c: bellyC, p: [0, 0.92, 0.28], s: [0.46, 0.4, 0.62] });
    bp.push({ g: prim.oct(0.24, 0), c: armorC, p: [0, 1.2, 0.44], s: [1.15, 0.95, 0.6] });
    bp.push({ g: prim.box(0.5, 0.12, 0.1), c: cryB, p: [0, 1.38, 0.48] });
    bp.push({ g: prim.oct(0.11, 0), c: cryA, p: [0, 1.38, 0.56] });
    for (var sy = -1; sy <= 1; sy += 2) bp.push({ g: prim.oct(0.2, 0), c: armorC, p: [sy * 0.42, 1.14, 0.24], s: [0.62, 1.1, 1.2] });
    /* 肩后晶簇（次主级）：左右各一簇从肩甲上长出 */
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      bp.push({ g: prim.oct(0.24, 0), c: armorC, p: [sgn * 0.54, 1.42, 0.1], s: [0.86, 0.95, 1.35] });
      bp.push({ g: prim.cone(0.13, 0.62, 5), c: cryA, p: [sgn * 0.6, 1.72, 0.04], r: [0, 0, sgn * -0.38] });
      bp.push({ g: prim.cone(0.1, 0.44, 5), c: cryB, p: [sgn * 0.74, 1.56, -0.24], r: [0, 0, sgn * -0.88] });
      bp.push({ g: prim.cone(0.075, 0.3, 5), c: cryC, p: [sgn * 0.56, 1.7, -0.4], r: [0.2, 0, sgn * -0.18] });
      bp.push({ g: prim.oct(0.09, 0), c: cryB, p: [sgn * 0.46, 1.56, 0.16] });
    }
    /* 颈 */
    var headY = isSaur ? (1.94 + 0.28 * clamp(P.neckLen || 1, 0.75, 1.55)) : 1.82;
    var headZ = isSaur ? 0.58 : 0.5;
    addSeg(bp, 0, 1.38, 0.32, 0, headY - 0.18, headZ - 0.16, 0.26, 0.19, bodyC, 10);
    if (isSaur) for (var nk = 0; nk < 3; nk++) bp.push({ g: prim.cone(0.09, 0.26, 5), c: nk % 2 ? cryA : cryB, p: [0, 1.48 + nk * 0.16, 0.34 + nk * 0.03], r: [-0.5, 0, 0] });
    /* 背脊主晶刺（主级）：4 根大晶从肩后一路变小到腰后，形成明确的主次节奏 */
    var mainCrys = [
      { z: 0.34, y: 1.56, h: 0.9, r: 0.15, c: cryB },
      { z: -0.1, y: 1.55, h: 0.82, r: 0.135, c: cryA },
      { z: -0.56, y: 1.5, h: 0.66, r: 0.115, c: cryC },
      { z: -1.0, y: 1.44, h: 0.5, r: 0.095, c: cryB }
    ];
    for (var bi = 0; bi < mainCrys.length; bi++) {
      var mc = mainCrys[bi];
      bp.push({ g: prim.oct(mc.r * 0.9, 0), c: cryA, p: [0, mc.y + 0.03, mc.z], s: [1, 0.5, 1] });
      bp.push({ g: prim.cone(mc.r, mc.h, 5), c: mc.c, p: [0, mc.y + mc.h * 0.44, mc.z] });
    }
    /* 两侧次级小晶簇（围绕主晶成组，不是零散点） */
    var sideCrys = [
      [0.26, 0.18, 0.34], [-0.26, 0.18, 0.34],
      [0.24, -0.36, 0.28], [-0.24, -0.36, 0.28],
      [0.18, -0.86, 0.22], [-0.18, -0.86, 0.22], [0, -1.34, 0.3]
    ];
    for (var sc = 0; sc < sideCrys.length; sc++) {
      var scy = sideCrys[sc];
      bp.push({ g: prim.cone(0.07, scy[2], 5), c: sc % 2 ? cryA : cryC, p: [scy[0], 1.54 + scy[2] * 0.4, scy[1]] });
    }
    /* 物种专属究极部件 */
    if (plan === "steg") {
      var pn = Math.max(3, Math.min(7, F.plates || 5));
      for (var pi = 0; pi < pn; pi++) {
        var pf = pn === 1 ? 0.5 : pi / (pn - 1);
        var pz = 0.42 - pf * 1.36;
        var pbig = pi % 2 === 0;
        bp.push({ g: prim.oct(pbig ? 0.3 : 0.22, 0), c: pi % 2 ? cryA : cryC, p: [0, 1.66 + (pbig ? 0.08 : 0), pz], s: [0.26, 1.25, 0.72], r: [0.15, 0, 0] });
        bp.push({ g: prim.box(0.05, 0.36, 0.5), c: cryB, p: [0, 1.68 + (pbig ? 0.08 : 0), pz], s: [0.5, 0.8, 0.5], r: [0.15, 0, 0] });
      }
    } else if (plan === "spin") {
      var sailP = clamp(P.sail || 1, 0.5, 1.2);
      for (var si = 0; si < 5; si++) {
        var sf = si / 4;
        var shh = (0.95 - Math.abs(si - 2) * 0.15) * sailP;
        bp.push({ g: prim.cone(0.22, shh, 4), c: si % 2 ? cryA : cryC, p: [0, 1.44 + shh * 0.42, 0.3 - sf * 1.06], s: [0.28, 1, 1] });
        bp.push({ g: prim.box(0.045, shh * 0.72, 0.14), c: cryB, p: [0, 1.44 + shh * 0.42, 0.3 - sf * 1.06] });
      }
    } else if (plan === "anky") {
      for (var ai = 0; ai < 3; ai++) {
        bp.push({ g: prim.oct(0.26, 0), c: ai % 2 ? cryA : cryC, p: [0, 1.56, 0.28 - ai * 0.34], s: [0.95, 0.4, 1.1] });
        bp.push({ g: prim.cone(0.08, 0.28, 5), c: cryB, p: [0, 1.74, 0.28 - ai * 0.34] });
      }
      var spn = Math.max(2, Math.min(4, F.spikes || 2));
      for (var a1 = 0; a1 < spn; a1++) for (var a2 = -1; a2 <= 1; a2 += 2) bp.push({ g: prim.cone(0.07, 0.25, 4), c: cryA, p: [a2 * 0.46, 1.42, 0.24 - a1 * 0.28], r: [0, 0, a2 * -0.95] });
    } else if (plan === "cera") {
      for (var c1 = -1; c1 <= 1; c1 += 2) bp.push({ g: prim.oct(0.24, 0), c: armorC, p: [c1 * 0.48, 1.3, 0.22], s: [0.9, 1, 1.1] });
    } else if (plan === "ther") {
      var tb = F.spikes ? 5 : 4;
      for (var t1 = 0; t1 < tb; t1++) bp.push({ g: prim.cone(0.07, 0.2, 4), c: cryA, p: [0, 1.42, 0.28 - t1 * 0.2], r: [-0.5, 0, 0] });
    } else if (plan === "rapt") {
      var rb = F.feather ? 5 : 3;
      for (var r1 = 0; r1 < rb; r1++) bp.push({ g: prim.cone(0.07, 0.3, 4), c: r1 % 2 ? cryA : cryC, p: [0, 1.55, 0.26 - r1 * 0.2], r: [-0.55, 0, 0], s: [0.55, 1, 1] });
    }
    /* 花纹：亮晶斑纹/条纹；id 变体：每只不同数量的肩后晶刺 */
    addBodyPattern(bp, pat, seed, [0, 1.08, 0.02], [0.62, 0.52, 0.68], [cryA, cryB], 5);
    var idRank = (hashStr(String(seed == null ? "x" : seed)) % 3) + (speciesTier(opts, sp) >= 3 ? 1 : 0);
    for (var idk = 0; idk <= idRank; idk++) bp.push({ g: prim.cone(0.07, 0.3, 5), c: cryB, p: [(idk % 2 ? 1 : -1) * 0.36, 1.62, -0.4 - idk * 0.18], r: [0.25, 0, (idk % 2 ? 1 : -1) * 0.35] });

    /* 腿：修长有力 + 晶爪（2 或 4 条，pivot 摆动） */
    var legGeo;
    if (biped) {
      legGeo = merge([
        { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.16, 0.02], s: [0.2, 0.28, 0.24] },
        { g: prim.cyl(0.1, 0.14, 0.38, 9), c: bodyC, p: [0, -0.46, 0.03] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.7, 0.12], s: [0.16, 0.09, 0.26] },
        { g: prim.cone(0.05, 0.18, 5), c: clawC, p: [0, -0.72, 0.36], r: [Math.PI / 2, 0, 0] },
        { g: prim.cone(0.045, 0.16, 5), c: clawC, p: [0.11, -0.72, 0.3], r: [Math.PI / 2, 0, 0.32] },
        { g: prim.cone(0.045, 0.16, 5), c: clawC, p: [-0.11, -0.72, 0.3], r: [Math.PI / 2, 0, -0.32] },
        { g: prim.box(0.2, 0.08, 0.08), c: cryA, p: [0, -0.48, 0.12] }
      ]);
    } else {
      legGeo = merge([
        { g: prim.sph(1, 11, 8), c: bodyC, p: [0, -0.12, 0], s: [0.2, 0.24, 0.2] },
        { g: prim.cyl(0.13, 0.16, 0.42, 9), c: bodyC, p: [0, -0.42, 0] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.66, 0.05], s: [0.18, 0.1, 0.25] },
        { g: prim.cone(0.05, 0.16, 5), c: clawC, p: [0, -0.68, 0.32], r: [Math.PI / 2, 0, 0] },
        { g: prim.cone(0.045, 0.14, 5), c: clawC, p: [0.11, -0.68, 0.27], r: [Math.PI / 2, 0, 0.3] },
        { g: prim.cone(0.045, 0.14, 5), c: clawC, p: [-0.11, -0.68, 0.27], r: [Math.PI / 2, 0, -0.3] },
        { g: prim.box(0.2, 0.07, 0.07), c: cryA, p: [0, -0.42, 0.12] }
      ]);
    }
    var legPos = biped ? [[0.34, 0.78, -0.06], [-0.34, 0.78, -0.06]] : [[0.36, 0.78, 0.36], [-0.36, 0.78, 0.36], [0.36, 0.78, -0.36], [-0.36, 0.78, -0.36]];
    var legs = [];
    legPos.forEach(function (pos) {
      var m = new T.Mesh(legGeo, vcMat);
      m.position.set(pos[0], pos[1], pos[2]);
      inner.add(m); legs.push(m);
    });
    /* 前肢（双足非翼龙）：带晶爪 */
    if (biped && plan !== "pter") {
      var armLen = (plan === "rapt" ? 0.56 : 0.36) * (0.7 + 0.3 * armP(P));
      for (var as = -1; as <= 1; as += 2) {
        addSeg(bp, as * 0.42, 1.14, 0.44, as * 0.5, 1.0 - armLen * 0.24, 0.58, 0.09, 0.07, bodyC, 8);
        bp.push({ g: prim.sph(0.085, 8, 6), c: bodyC, p: [as * 0.5, 1.0 - armLen * 0.24, 0.58] });
        bp.push({ g: prim.cone(0.04, 0.14, 4), c: cryA, p: [as * 0.5, 0.96 - armLen * 0.24, 0.68], r: [Math.PI / 2, 0, 0] });
        if (F.sickle || F.claw) bp.push({ g: prim.cone(0.04, 0.16, 4), c: clawC, p: [as * 0.53, 0.94 - armLen * 0.24, 0.7], r: [1.8, 0, as * -0.4] });
      }
    }

    /* 尾：更长，带晶刺；物种尾端 */
    var tailLen = (isSaur ? 1.9 : (plan === "anky" ? 1.4 : (plan === "pter" ? 1.0 : 1.5))) * clamp(P.tail || 1, 0.7, 1.45);
    var tp = [];
    var prev = [0, 0, 0], trad = [0.25, 0.18, 0.11, 0.04];
    for (var tj = 0; tj < 3; tj++) {
      var fr = (tj + 1) / 3;
      var nz = -tailLen * fr, nyy = 0.02 + 0.16 * fr * fr;
      addSeg(tp, prev[0], prev[1], prev[2], 0, nyy, nz, trad[tj], trad[tj + 1], bodyC, 9);
      prev = [0, nyy, nz];
    }
    tp.push({ g: prim.oct(0.12, 0), c: cryA, p: [0, prev[1], prev[2] - 0.04], s: [1, 1.3, 1.6] });
    for (var tc = 0; tc < 3; tc++) {
      var tf = 0.34 + tc * 0.22;
      tp.push({ g: prim.cone(0.085 - tc * 0.015, 0.3 - tc * 0.05, 5), c: tc % 2 ? cryB : cryC, p: [0, 0.16 * tf * tf + 0.2, -tailLen * tf] });
    }
    if (plan === "anky" && F.club) {
      tp.push({ g: prim.oct(0.3, 0), c: armorC, p: [0, prev[1], prev[2] - 0.08] });
      for (var ak = 0; ak < 4; ak++) {
        var aa = ak * Math.PI / 2 + 0.4;
        tp.push({ g: prim.cone(0.075, 0.32, 5), c: ak % 2 ? cryA : cryB, p: [Math.cos(aa) * 0.26, prev[1] + Math.sin(aa) * 0.26, prev[2] - 0.08], r: [0, 0, -aa + Math.PI / 2] });
      }
    } else if (plan === "steg") {
      for (var sk = 0; sk < 4; sk++) {
        var sf2 = 0.28 + sk * 0.18;
        tp.push({ g: prim.oct(0.18, 0), c: sk % 2 ? cryA : cryC, p: [0, 0.16 * sf2 * sf2 + 0.2, -tailLen * sf2], s: [0.35, 1.3, 0.8] });
      }
    } else if (plan === "spin") {
      tp.push({ g: prim.cone(0.22, 0.62, 4), c: cryC, p: [0, 0.28, -tailLen * 0.38], s: [0.28, 1, 1] });
    } else if (plan === "saur") {
      for (var st2 = 0; st2 < 4; st2++) tp.push({ g: prim.cone(0.06, 0.18, 4), c: cryB, p: [0, 0.03 + 0.16 * Math.pow(0.3 + st2 * 0.17, 2) + 0.14, -tailLen * (0.3 + st2 * 0.17)] });
    }
    var tailGroup = new T.Group();
    tailGroup.position.set(0, 0.98, -0.52);
    tailGroup.add(new T.Mesh(merge(tp), vcMat));
    inner.add(tailGroup);
    var bodyMesh = new T.Mesh(merge(bp), vcMat);
    inner.add(bodyMesh);

    /* 头部：大眼睛（发光）、吻部、晶冠与物种特征 */
    var headR = 0.42;
    var hp = [];
    hp.push({ g: prim.sph(headR, 16, 12), c: bodyC, s: [1.02, 0.95, 1.06] });
    var snoutLen = plan === "spin" ? 0.42 : (plan === "pter" ? 0.48 : (plan === "rapt" ? 0.42 : (plan === "saur" ? 0.32 : 0.36)));
    var snoutW = plan === "ther" ? 0.31 : (plan === "spin" ? 0.23 : 0.26);
    hp.push({ g: prim.sph(1, 13, 9), c: bodyC, p: [0, -0.09, 0.32 + snoutLen * 0.2], s: [snoutW, 0.22, snoutLen * 0.62] });
    hp.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, -0.22, 0.32 + snoutLen * 0.18], s: [snoutW * 0.82, 0.1, snoutLen * 0.5] });
    hp.push({ g: prim.box(snoutW * 1.5, 0.045, snoutLen * 0.72), c: 0x3a2420, p: [0, -0.165, 0.4 + snoutLen * 0.12] });
    if (plan === "pter") {
      hp.push({ g: prim.cone(0.13, 0.52, 6), c: cryB, p: [0, -0.08, 0.66], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.09, 0.38, 6), c: clawC, p: [0, -0.22, 0.58], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "cera") {
      var fr = clamp(P.frill != null ? P.frill : 1, 0.2, 1.4);
      hp.push({ g: prim.cyl(0.6 * fr, 0.64 * fr, 0.09, 8), c: armorC, p: [0, 0.06, -0.32], r: [Math.PI / 2, 0, 0] });
      for (var fi = 0; fi < 5; fi++) {
        var fa = 0.45 + fi * 0.56;
        hp.push({ g: prim.cone(0.08, 0.3, 5), c: fi % 2 ? cryA : cryB, p: [Math.cos(fa) * 0.56 * fr, 0.06 + Math.sin(fa) * 0.56 * fr, -0.38], r: [Math.PI / 2, 0, 0] });
      }
      var hn = F.horns != null ? F.horns : 3;
      if (hn >= 2) for (var h1 = -1; h1 <= 1; h1 += 2) hp.push({ g: prim.cone(0.09, 0.48, 5), c: cryA, p: [h1 * 0.26, 0.32, 0.24], r: [-0.38, 0, h1 * -0.25] });
      if (hn >= 1) hp.push({ g: prim.cone(0.075, 0.3, 5), c: cryB, p: [0, 0.04, 0.62], r: [0.35, 0, 0] });
    } else if (plan === "ther") {
      if (F.brow) for (var b1 = -1; b1 <= 1; b1 += 2) hp.push({ g: prim.cone(0.085, 0.34, 5), c: cryA, p: [b1 * 0.25, 0.34, 0.22], r: [-0.45, 0, b1 * 0.3] });
      if (F.crest) for (var c2 = -1; c2 <= 1; c2 += 2) hp.push({ g: prim.cone(0.12, 0.36, 4), c: cryC, p: [c2 * 0.14, 0.42, 0.04], s: [0.4, 1, 1] });
      if (F.horn) hp.push({ g: prim.cone(0.08, 0.32, 5), c: cryB, p: [0, 0.04, 0.58], r: [0.35, 0, 0] });
    } else if (plan === "rapt") {
      var rcn = F.feather || F.crest ? 3 : 1;
      for (var r1 = 0; r1 < rcn; r1++) hp.push({ g: prim.cone(0.075, 0.36, 4), c: cryC, p: [(r1 - 1) * 0.13, 0.42, -0.08], r: [-0.95, 0, (r1 - 1) * 0.26] });
    } else if (plan === "anky") {
      for (var a4 = -1; a4 <= 1; a4 += 2) hp.push({ g: prim.cone(0.07, 0.28, 5), c: cryA, p: [a4 * 0.28, 0.2, 0.0], r: [0, 0, a4 * -0.9] });
      if (F.horn) hp.push({ g: prim.cone(0.08, 0.24, 5), c: cryB, p: [0, -0.14, 0.58], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      for (var s3 = 0; s3 < 3; s3++) hp.push({ g: prim.cone(0.075, 0.24, 4), c: cryA, p: [0, 0.38 - s3 * 0.08, 0.04 - s3 * 0.14], s: [0.4, 1, 1] });
    } else if (plan === "spin") {
      hp.push({ g: prim.cone(0.09, 0.34, 5), c: cryC, p: [0, 0.38, -0.08], r: [-0.85, 0, 0] });
    } else if (plan === "saur") {
      for (var s4 = 0; s4 < 3; s4++) hp.push({ g: prim.cone(0.08, 0.28, 5), c: s4 % 2 ? cryA : cryB, p: [(s4 - 1) * 0.18, 0.38, -0.04], r: [-0.35, 0, (s4 - 1) * 0.2] });
    }
    /* 晶冠（所有究极都有，形状按 seed 变化）：额心主晶 + 两侧小晶 */
    var crownN = 2 + (hashStr(String(seed == null ? "x" : seed)) % 2) + (speciesTier(opts, sp) >= 4 ? 1 : 0);
    hp.push({ g: prim.cone(0.1, 0.4, 5), c: cryB, p: [0, 0.46, 0.12], r: [-0.2, 0, 0] });
    for (var cr = 0; cr < crownN; cr++) {
      var ca = (cr - (crownN - 1) / 2) * 0.5;
      hp.push({ g: prim.cone(0.065, 0.26, 5), c: cr % 2 ? cryA : cryC, p: [Math.sin(ca) * 0.34, 0.4 + 0.03 * cr, Math.cos(ca) * 0.06 - 0.02], r: [-0.25, 0, -Math.sin(ca) * 0.6] });
    }
    /* 大眼：白眼球 + 亮瞳 + 高光 + 腮红；发光层另加 */
    for (var e2 = -1; e2 <= 1; e2 += 2) {
      hp.push({ g: prim.sph(0.12, 11, 8), c: 0xffffff, p: [e2 * 0.21, 0.11, 0.36], s: [0.85, 1.05, 0.55] });
      hp.push({ g: prim.sph(0.08, 9, 7), c: 0x1c1630, p: [e2 * 0.21, 0.1, 0.415], s: [0.9, 1.05, 0.55] });
      hp.push({ g: prim.sph(0.03, 6, 5), c: 0xffffff, p: [e2 * 0.19, 0.15, 0.455] });
      hp.push({ g: prim.sph(0.05, 7, 5), c: mixHex(bellyC, 0xf58fb3, 0.5), p: [e2 * 0.33, -0.02, 0.26], s: [0.9, 0.55, 0.35] });
    }
    var headGroup = new T.Group();
    headGroup.position.set(0, headY, headZ);
    headGroup.add(new T.Mesh(merge(hp), vcMat));
    var eyeGlow = new T.Mesh(merge([
      { g: prim.sph(0.05, 7, 5), c: cryA, p: [0.21, 0.1, 0.445] },
      { g: prim.sph(0.05, 7, 5), c: cryA, p: [-0.21, 0.1, 0.445] }
    ]), glowBasic(glowSp));
    headGroup.add(eyeGlow);
    inner.add(headGroup);

    /* 能量翼（所有究极都有；翼龙翼展读 P.wing） */
    var wings = [];
    var wingSpan = (plan === "pter" ? 1.5 : 1.15) * clamp(P.wing || 1, 0.78, 1.35);
    var ewParts = [
      { g: prim.sph(1, 10, 6), c: energyC, p: [0.54, 0.05, -0.06], s: [0.82, 0.05, 0.26], r: [0.05, 0.26, 0.12] },
      { g: prim.sph(1, 9, 5), c: cryA, p: [1.02, 0.16, -0.3], s: [0.58, 0.04, 0.2], r: [0.05, 0.55, 0.16] },
      { g: prim.cone(0.07, 0.56, 5), c: cryB, p: [0.16, 0.18, 0.04], r: [0.2, 0, -1.25] },
      { g: prim.sph(1, 8, 5), c: cryC, p: [1.26, 0.28, -0.56], s: [0.3, 0.03, 0.12], r: [0.05, 0.85, 0.2] }
    ];
    var ewGeo = merge(ewParts);
    var ewMat = auraMat(energyC);
    var ewR = new T.Mesh(ewGeo, ewMat), ewL = new T.Mesh(ewGeo, ewMat);
    var wgr = new T.Group(), wgl = new T.Group();
    wgr.position.set(0.34, 1.42, -0.18); wgr.scale.setScalar(wingSpan); wgr.add(ewR);
    wgl.position.set(-0.34, 1.42, -0.18); wgl.scale.set(-wingSpan, wingSpan, wingSpan); wgl.add(ewL);
    /* 能量翼骨架（实体晶骨，让透明翼有清晰轮廓） */
    var ribGeo = merge([
      { g: prim.cone(0.06, 1.08, 5), c: cryA, p: [0, 0, 0], r: [0, 0, -1.35] },
      { g: prim.cone(0.05, 0.66, 5), c: cryB, p: [0.16, 0.06, -0.16], r: [0, 0.25, -1.1] }
    ]);
    var ribR = new T.Mesh(ribGeo, vcMat), ribL = new T.Mesh(ribGeo, vcMat);
    wgr.add(ribR); wgl.add(ribL);
    inner.add(wgr); inner.add(wgl);
    wings = [wgl, wgr];

    /* 光环（晶环，绕头后旋转） */
    var halo = new T.Group();
    halo.position.set(0, headY + 0.62, headZ - 0.3);
    var haloMesh = new T.Mesh(prim.torus(0.42, 0.04, 6, 22), glowBasic(cryB));
    halo.add(haloMesh);
    var haloMesh2 = new T.Mesh(prim.torus(0.3, 0.022, 6, 18), glowBasic(cryA));
    haloMesh2.position.z = 0.05;
    halo.add(haloMesh2);
    inner.add(halo);
    /* 胸前发光晶核 */
    var core = new T.Mesh(prim.oct(0.17, 0), glowBasic(glowSp));
    core.position.set(0, 1.02, 0.93);
    inner.add(core);
    var coreRing = new T.Mesh(prim.torus(0.21, 0.026, 6, 16), glowBasic(cryA));
    coreRing.position.set(0, 1.02, 0.9);
    inner.add(coreRing);

    var pack = gearPartsFromOpts(opts);
    var tailScaleG = Math.max(0.8, tailLen / 1.35);
    var gres = addProcGear(root, inner, headGroup, tailGroup, opts, pack, headR, tailLen, {
      gearScale: 1.02, tailScale: tailScaleG, headGearScale: 1.02, auraR: 0.88,
      anchors: { back: [0, 1.54, -0.68], badge: [0, 1.27, 0.88], weapon: [0.66, 1.32, 0.5], handheld: [-0.66, 1.3, 0.52] }
    });
    var dms = procDims(inner);
    var finalScale = s * speciesScale;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: wings,
      plan: plan, scale: finalScale, stage: 4, tired: !!opts.tired,
      phase: (hashStr(String(plan || "d") + (seed || "")) % 100) / 17,
      gear: gres.gear, aura: gres.aura, _gearSlots: {}, _auraHex: pack.auraHex,
      _procAnim: true, speciesPlan: plan, pattern: pat, speciesScale: speciesScale,
      glowParts: [core, coreRing, eyeGlow], halo: halo, rigged: { dims: dms }
    };
    return root;
  }

  /* ===== v179：小探险家黏土模型（从 sandbox 迁移到 G3D，沙盒与预览页/伙伴页打样共用同一套代码）
   * 9 部件比例与骨架分组完全沿用 v160：hat/head/eyes/scarf/vest/backpack/arms/legs/boots。
   * 黏土配色：奶油帽 + 卡其背心 + 橙围巾 + 棕背包；眼睛与 2 个白点高光用 roughness 0.25 的光泽材质。 */
  /* ===== v182：冒险家装扮/形态外观解析（3D 与首页 SVG 共用；id 关键词容错，后端未定义时按槽位默认初始装） ===== */
  G3D.advLook = function (gear, skill) {
    function raw(slot) {
      if (!gear || typeof gear !== "object") return { absent: true };
      if (!Object.prototype.hasOwnProperty.call(gear, slot)) return { absent: true };
      var v = gear[slot];
      var id = typeof v === "string" ? v : (v && typeof v === "object" ? String(v.id || v.itemId || "") : "");
      return { id: id };
    }
    function pick(slot, def) { var r = raw(slot); if (r.absent) return def; return r.id ? String(r.id).toLowerCase() : ""; }
    function has(id, keys) { for (var i = 0; i < keys.length; i++) if (id.indexOf(keys[i]) >= 0) return true; return false; }
    var hatId = pick("hat", "hat_cream"), scarfId = pick("scarf", "scarf_orange"), vestId = pick("vest", "vest_khaki"),
        packId = pick("backpack", "pack_brown"), shoesId = pick("shoes", "shoes_run"), capeId = pick("cape", "");
    var look = { hat: "cream", scarf: "orange", vest: "khaki", backpack: "brown", shoes: "run", cape: "", skill: String(skill == null ? "" : skill).toLowerCase() };
    if (!hatId || hatId === "none") look.hat = "none";
    else if (has(hatId, ["miner", "矿灯", "lamp"])) look.hat = "lamp";
    else if (has(hatId, ["sun", "遮阳"])) look.hat = "sun";
    else if (has(hatId, ["snow", "雪", "防风", "护耳", "ear", "fur", "winter"])) look.hat = "snow";
    if (!scarfId || scarfId === "none") look.scarf = "none";
    else if (has(scarfId, ["lakeside", "湖畔", "浪"])) look.scarf = "lakeside";
    else if (has(scarfId, ["sky", "blue", "天青", "蓝", "cyan"])) look.scarf = "sky";
    else if (has(scarfId, ["green", "湖绿", "潮汐", "草绿"])) look.scarf = "green";
    if (!vestId || vestId === "none") look.vest = "none";
    else if (has(vestId, ["overall", "背带", "工装", "denim"])) look.vest = "overall";
    if (!packId || packId === "none") look.backpack = "none";
    else if (has(packId, ["glow", "小夜灯", "夜灯", "lamp", "night"])) look.backpack = "lamp";
    else if (has(packId, ["gather", "采集", "collect"])) look.backpack = "gather";
    if (!shoesId || shoesId === "none") look.shoes = "none";
    else if (has(shoesId, ["stream", "溯溪"])) look.shoes = "stream";
    else if (has(shoesId, ["grip", "防滑", "boot", "靴", "winter"])) look.shoes = "grip";
    if (!capeId || capeId === "none") look.cape = "";
    else if (has(capeId, ["rain", "雨披", "poncho"])) look.cape = "rain";
    else if (has(capeId, ["star", "星", "night"])) look.cape = "star";
    else if (has(capeId, ["winter", "冬", "fur", "毛"])) look.cape = "winter";
    else look.cape = "light";
    if (["wind", "fire", "tide", "rock", "nature"].indexOf(look.skill) === -1) look.skill = "";
    look.colors = {
      hat: look.hat === "sun" ? 0xf3dfa8 : look.hat === "snow" ? 0xd9e7ee : look.hat === "lamp" ? 0xe9d2a6 : 0xf0dfc0,
      hat2: look.hat === "sun" ? 0xe6c77c : look.hat === "snow" ? 0xc4d8e2 : 0xe4cfa9,
      hatBand: look.hat === "sun" ? 0xd9784e : look.hat === "snow" ? 0x7fa6b8 : 0x8a6a45,
      scarf: look.scarf === "sky" ? 0x6fc1de : look.scarf === "lakeside" ? 0x4fae9a : look.scarf === "green" ? 0x6fbf9a : 0xe8782f,
      scarf2: look.scarf === "sky" ? 0x4ea6c8 : look.scarf === "lakeside" ? 0xf2f8ee : look.scarf === "green" ? 0x4f9f7c : 0xc95f22,
      shirt: 0xf6ecd8,
      vest: look.vest === "overall" ? 0x6b8aa8 : 0xc9a46e,
      vest2: look.vest === "overall" ? 0x52708e : 0xa9854f,
      pants: look.vest === "overall" ? 0x5a7694 : 0x566a4b,
      pack: look.backpack === "gather" ? 0x7a8f4e : look.backpack === "lamp" ? 0x3f5f4a : 0x8a5a34,
      pack2: look.backpack === "gather" ? 0x5d7038 : look.backpack === "lamp" ? 0x2f4b3a : 0x6d4527,
      packLamp: 0xffdf8a,
      shoe: look.shoes === "grip" ? 0x4a5a63 : look.shoes === "stream" ? 0x3f9a94 : 0x6d4a32,
      sole: look.shoes === "grip" ? 0x2f3a40 : look.shoes === "stream" ? 0xc8f1ef : 0xe8dcc0,
      cape: look.cape === "star" ? 0x3f5580 : look.cape === "winter" ? 0xb46a4a : look.cape === "rain" ? 0x8fc6e2 : 0x7fb7a6,
      cape2: look.cape === "star" ? 0xf0d27a : look.cape === "winter" ? 0xf3e4cf : look.cape === "rain" ? 0xe8f6fb : 0xead9b4,
      capeWarm: 0xf2a35e,
      skill: look.skill === "fire" ? 0xf08a45 : look.skill === "tide" ? 0x3f9ee6 : look.skill === "rock" ? 0x8b7058 : look.skill === "nature" ? 0x5fc457 : 0x69bfe0,
      skill2: look.skill === "fire" ? 0xffd18a : look.skill === "tide" ? 0xd6f5ff : look.skill === "rock" ? 0xe6d6bd : look.skill === "nature" ? 0xb6ef8e : 0xd8f4ff,
      skill3: look.skill === "tide" ? 0x45c7a2 : look.skill === "rock" ? 0x5c5044 : look.skill === "nature" ? 0xffd2de : 0xffffff
    };
    return look;
  };
  G3D.clayExplorer = function (opts) {
    opts = opts || {};
    if (!T) return null;
    var look = G3D.advLook(opts.gear, opts.skill);
    var C = look.colors;
    var root = new T.Group();
    var rig = new T.Group(); root.add(rig);
    var SKIN = 0xf2c69d, SKIN2 = 0xe0ae82, HAIR = 0x4a3323, SHIRT = C.shirt,
        EYE = 0x1c1a1a, WHITE = 0xffffff, BLUSH = 0xf0a58f;
    var HIP = 0.42;
    var mVC = clayMat || vcMat;
    var NB = function () { return (G3D.batchLinear ? G3D.batchLinear() : G3D.batch()); };
    function partMesh(batch) { return new T.Mesh(batch.geometry(), mVC); }
    function makeLeg(side) {
      var g = new T.Group(); var b = NB();
      b.add(G3D.prim.sph(1, 8, 6), C.pants, [0, -0.05, 0], null, [0.085, 0.10, 0.095]);
      if (look.vest === "overall") b.add(G3D.prim.cyl(0.072, 0.082, 0.13, 8), C.pants, [0, -0.15, 0]);
      b.add(G3D.prim.cyl(0.045, 0.052, 0.19, 8), SKIN, [0, -0.21, 0]);
      if (look.shoes === "stream") {
        /* 溯溪鞋（v183）：蓝绿鞋面 + 防水亮边高帮 + 奶油绑带 + 小水珠 */
        b.add(G3D.prim.cyl(0.058, 0.066, 0.08, 9), C.shoe, [0, -0.275, 0]);
        b.add(G3D.prim.cyl(0.066, 0.068, 0.026, 9), C.sole, [0, -0.238, 0]);
        b.add(G3D.prim.cyl(0.061, 0.063, 0.018, 9), C.cape2, [0, -0.305, 0]);
        b.add(G3D.prim.cyl(0.062, 0.064, 0.018, 9), C.cape2, [0, -0.333, 0]);
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.365, 0.028], null, [0.076, 0.056, 0.12]);
        b.add(G3D.prim.box(0.14, 0.03, 0.215), C.sole, [0, -0.404, 0.035]);
        b.add(G3D.prim.sph(0.016, 6, 4), 0xe8fbff, [0.04, -0.33, 0.088]);
        b.add(G3D.prim.sph(0.013, 6, 4), 0xe8fbff, [-0.045, -0.288, 0.078]);
      } else if (look.shoes === "grip") {
        /* 防滑靴：靴筒更高、深色厚底、奶油袜口与绑带 */
        b.add(G3D.prim.cyl(0.060, 0.070, 0.10, 9), C.shoe, [0, -0.285, 0]);
        b.add(G3D.prim.cyl(0.066, 0.068, 0.032, 9), C.cape2, [0, -0.245, 0]);
        b.add(G3D.prim.cyl(0.063, 0.064, 0.022, 9), C.cape2, [0, -0.325, 0]);
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.365, 0.025], null, [0.078, 0.058, 0.118]);
        b.add(G3D.prim.box(0.14, 0.04, 0.215), C.sole, [0, -0.405, 0.035]);
        b.add(G3D.prim.sph(1, 8, 5), C.shoe, [0, -0.36, 0.125], null, [0.066, 0.045, 0.036]);
      } else if (look.shoes === "none") {
        b.add(G3D.prim.sph(1, 8, 6), SKIN, [0, -0.365, 0.03], null, [0.066, 0.05, 0.11]);
      } else {
        /* 跑鞋：轻便鞋面 + 奶油厚底 + 橙色小点缀 */
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.362, 0.025], null, [0.072, 0.055, 0.118]);
        b.add(G3D.prim.box(0.132, 0.03, 0.205), C.sole, [0, -0.4, 0.035]);
        b.add(G3D.prim.sph(1, 7, 5), 0xe8782f, [0, -0.345, 0.12], null, [0.045, 0.028, 0.03]);
      }
      g.add(partMesh(b));
      g.position.set(side * 0.096, HIP, 0);
      rig.add(g);
      return g;
    }
    var legL = makeLeg(1), legR = makeLeg(-1);
    var body = new T.Group();
    body.position.set(0, HIP, 0);
    rig.add(body);
    var bb = NB();
    bb.add(G3D.prim.sph(1, 10, 7), C.pants, [0, 0.05, 0], null, [0.185, 0.10, 0.13]);
    bb.add(G3D.prim.sph(1, 10, 7), SHIRT, [0, 0.25, 0], null, [0.205, 0.22, 0.14]);
    if (look.vest === "khaki") {
      bb.add(G3D.prim.box(0.33, 0.28, 0.055), C.vest, [0, 0.265, -0.125]);
      bb.add(G3D.prim.box(0.115, 0.27, 0.06), C.vest, [0.115, 0.27, 0.105]);
      bb.add(G3D.prim.box(0.115, 0.27, 0.06), C.vest, [-0.115, 0.27, 0.105]);
      bb.add(G3D.prim.box(0.125, 0.10, 0.035), C.vest2, [0.112, 0.235, 0.14]);
      bb.add(G3D.prim.box(0.125, 0.10, 0.035), C.vest2, [-0.112, 0.235, 0.14]);
      bb.add(G3D.prim.box(0.36, 0.035, 0.075), C.vest2, [0, 0.13, 0.06]);
      bb.add(G3D.prim.box(0.07, 0.055, 0.03), 0xf0c965, [0, 0.13, 0.115]);
    } else if (look.vest === "overall") {
      /* 工装背带裤：背带 + 胸兜 + 背片 + 侧扣 */
      bb.add(G3D.prim.box(0.32, 0.26, 0.05), C.vest, [0, 0.27, -0.125]);
      bb.add(G3D.prim.box(0.22, 0.17, 0.045), C.vest, [0, 0.285, 0.128]);
      bb.add(G3D.prim.box(0.055, 0.25, 0.035), C.vest, [0.092, 0.35, 0.13]);
      bb.add(G3D.prim.box(0.055, 0.25, 0.035), C.vest, [-0.092, 0.35, 0.13]);
      bb.add(G3D.prim.box(0.055, 0.25, 0.035), C.vest, [0.092, 0.35, -0.13]);
      bb.add(G3D.prim.box(0.055, 0.25, 0.035), C.vest, [-0.092, 0.35, -0.13]);
      bb.add(G3D.prim.box(0.135, 0.085, 0.03), C.vest2, [0, 0.265, 0.155]);
      bb.add(G3D.prim.sph(0.022, 6, 4), 0xf0c965, [0.092, 0.39, 0.145]);
      bb.add(G3D.prim.sph(0.022, 6, 4), 0xf0c965, [-0.092, 0.39, 0.145]);
    }
    if (look.backpack === "brown") {
      bb.add(G3D.prim.sph(1, 8, 6), C.pack, [0, 0.28, -0.19], null, [0.135, 0.16, 0.075]);
      bb.add(G3D.prim.sph(1, 8, 6), C.pack2, [0, 0.37, -0.185], null, [0.11, 0.06, 0.06]);
      bb.add(G3D.prim.box(0.035, 0.26, 0.03), C.pack2, [0.105, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.035, 0.26, 0.03), C.pack2, [-0.105, 0.30, 0.108]);
    } else if (look.backpack === "gather" || look.backpack === "lamp") {
      /* 采集背包：更大包体 + 顶部卷垫 + 侧挂小袋/水壶（夜灯款加暖灯珠） */
      bb.add(G3D.prim.sph(1, 9, 7), C.pack, [0, 0.28, -0.205], null, [0.156, 0.18, 0.088]);
      bb.add(G3D.prim.sph(1, 8, 6), C.pack2, [0, 0.375, -0.20], null, [0.13, 0.065, 0.07]);
      bb.add(G3D.prim.cyl(0.04, 0.04, 0.27, 8), 0xc9a46e, [0, 0.455, -0.20], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [0.16, 0.21, -0.19], null, [0.055, 0.075, 0.05]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [-0.16, 0.21, -0.19], null, [0.055, 0.075, 0.05]);
      bb.add(G3D.prim.box(0.035, 0.26, 0.03), 0x5d7038, [0.11, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.035, 0.26, 0.03), 0x5d7038, [-0.11, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.12, 0.11, 0.045), C.vest2, [0, 0.245, -0.285]);
      if (look.backpack === "lamp") {
        /* 小夜灯背包：墨绿包 + 侧挂暖黄小夜灯（灯罩/灯芯/提环） */
        bb.add(G3D.prim.cyl(0.012, 0.012, 0.065, 6), 0x8a7a55, [0.115, 0.292, -0.235], [0, 0, 0.28]);
        bb.add(G3D.prim.cyl(0.030, 0.036, 0.055, 8), 0x3a3a32, [0.145, 0.255, -0.262], [0, 0, 0.10]);
        bb.add(G3D.prim.cyl(0.034, 0.03, 0.022, 8), 0x4a4a40, [0.15, 0.222, -0.268], [0, 0, 0.10]);
        bb.add(G3D.prim.sph(0.058, 8, 6), C.packLamp, [0.15, 0.182, -0.272]);
        bb.add(G3D.prim.sph(0.028, 6, 5), 0xfff6c8, [0.15, 0.178, -0.324]);
        bb.add(G3D.prim.sph(0.02, 6, 4), 0xffe08a, [0, 0.335, -0.295]);
        bb.add(G3D.prim.sph(0.016, 6, 4), 0xffe08a, [-0.13, 0.28, -0.29]);
      } else bb.add(G3D.prim.sph(0.04, 7, 5), 0xe8782f, [0.04, 0.22, -0.28]);
    }
    if (look.scarf !== "none") {
      bb.add(G3D.prim.cyl(0.135, 0.15, 0.075, 12), C.scarf, [0, 0.44, 0]);
      bb.add(G3D.prim.sph(0.05, 7, 5), C.scarf, [0.11, 0.43, -0.07]);
      if (look.scarf === "lakeside") {
        /* 湖畔围巾：湖绿底 + 浪白边 */
        bb.add(G3D.prim.cyl(0.143, 0.157, 0.022, 12), C.scarf2, [0, 0.476, 0]);
        bb.add(G3D.prim.sph(0.032, 6, 4), C.scarf2, [0.108, 0.468, -0.074]);
      }
    }
    body.add(partMesh(bb));
    /* 围巾垂片（随奔跑摆动） */
    var scarfTail1 = new T.Group(); scarfTail1.position.set(0.12, 0.43, -0.09);
    var scarfTail2 = new T.Group(); scarfTail2.position.set(0.04, 0.43, -0.10); scarfTail2.rotation.z = -0.25;
    if (look.scarf !== "none") {
      var sb1 = NB();
      sb1.add(G3D.prim.box(0.075, 0.25, 0.035), C.scarf, [0, -0.125, -0.02]);
      sb1.add(G3D.prim.box(0.06, 0.06, 0.03), C.scarf2, [0, -0.25, -0.02]);
      if (look.scarf === "lakeside") {
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.198, -0.02]);
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.09, -0.02]);
      }
      scarfTail1.add(partMesh(sb1));
      var sb2 = NB();
      sb2.add(G3D.prim.box(0.065, 0.20, 0.03), C.scarf2, [0, -0.10, -0.03]);
      scarfTail2.add(partMesh(sb2));
    }
    body.add(scarfTail1); body.add(scarfTail2);
    /* 披风（可选槽位；独立 1 个 mesh 挂在背后，轻微摆动） */
    var cape = null;
    if (look.cape) {
      cape = new T.Group(); cape.position.set(0, 0.38, -0.17);
      var cb = NB();
      cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.12, -0.03], null, [0.19, 0.21, 0.035]);
      cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.27, -0.055], null, [0.215, 0.15, 0.032]);
      cb.add(G3D.prim.box(0.34, 0.035, 0.04), C.cape2, [0, -0.385, -0.07]);
      if (look.cape === "winter") {
        /* 冬披风：奶油毛领 + 暖橙内衬 */
        cb.add(G3D.prim.sph(1, 9, 6), C.cape2, [0, 0.045, -0.015], null, [0.21, 0.06, 0.05]);
        cb.add(G3D.prim.sph(1, 9, 6), C.cape2, [0.0, -0.39, -0.07], null, [0.195, 0.048, 0.038]);
        cb.add(G3D.prim.box(0.05, 0.31, 0.02), C.capeWarm, [0, -0.19, -0.062], [0.02, 0, 0]);
        cb.add(G3D.prim.sph(0.04, 6, 4), C.cape2, [0.13, 0.03, -0.002]);
        cb.add(G3D.prim.sph(0.04, 6, 4), C.cape2, [-0.13, 0.03, -0.002]);
      } else if (look.cape === "star") {
        /* 星纹披风：深蓝底 + 淡金星纹 + 背心星徽 */
        cb.add(G3D.prim.sph(0.032, 6, 4), C.cape2, [0.09, -0.12, -0.074]);
        cb.add(G3D.prim.sph(0.026, 6, 4), C.cape2, [-0.10, -0.23, -0.088]);
        cb.add(G3D.prim.sph(0.03, 6, 4), C.cape2, [0.04, -0.31, -0.102]);
        cb.add(G3D.prim.sph(0.06, 7, 5), C.cape2, [0, -0.19, -0.086]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [0, -0.145, -0.096]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [0.06, -0.175, -0.086]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [-0.06, -0.175, -0.086]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [0, -0.24, -0.096]);
      } else if (look.cape === "rain") {
        /* 雨披：浅蓝兜帽斗篷 + 帽里 + 抽绳 + 雨滴 */
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, 0.055, -0.035], [0.12, 0, 0], [0.205, 0.115, 0.12]);
        cb.add(G3D.prim.sph(1, 9, 6), C.cape2, [0, 0.05, -0.105], [0.1, 0, 0], [0.145, 0.085, 0.055]);
        cb.add(G3D.prim.box(0.36, 0.028, 0.04), C.cape2, [0, -0.388, -0.07]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [0.055, 0.10, 0.105]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [-0.055, 0.10, 0.105]);
        cb.add(G3D.prim.sph(0.026, 6, 4), 0xe8f6fb, [0.115, -0.20, -0.092]);
        cb.add(G3D.prim.sph(0.02, 6, 4), 0xe8f6fb, [-0.10, -0.30, -0.102]);
      } else {
        cb.add(G3D.prim.sph(0.028, 6, 4), C.cape2, [0.075, -0.16, -0.058]);
      }
      cb.add(G3D.prim.sph(0.05, 7, 5), C.cape2, [0, 0.01, -0.01]);
      cape.add(partMesh(cb)); body.add(cape);
    }
    function makeArm(side) {
      var g = new T.Group();
      var b = NB();
      b.add(G3D.prim.sph(1, 8, 6), SHIRT, [0, -0.03, 0], null, [0.075, 0.09, 0.08]);
      b.add(G3D.prim.cyl(0.042, 0.05, 0.2, 8), SKIN, [0, -0.19, 0]);
      b.add(G3D.prim.sph(0.055, 8, 6), SKIN2, [0, -0.31, 0.01]);
      if (look.skill === "wind") {
        /* 风羽护腕/小羽片（形态外观叠加在手臂上） */
        b.add(G3D.prim.cyl(0.053, 0.058, 0.055, 8), C.skill, [0, -0.255, 0]);
        b.add(G3D.prim.sph(1, 7, 5), C.skill2, [-side * 0.055, -0.245, -0.01], null, [0.022, 0.07, 0.035]);
      } else if (look.skill === "fire") {
        b.add(G3D.prim.cyl(0.053, 0.058, 0.055, 8), C.skill, [0, -0.255, 0]);
        b.add(G3D.prim.sph(0.024, 6, 4), C.skill2, [0, -0.255, 0.055]);
      } else if (look.skill === "rock") {
        /* 岩心：加厚岩甲护手（前臂灰褐护甲 + 浅色岩缘 + 指节岩钉） */
        b.add(G3D.prim.cyl(0.072, 0.084, 0.14, 8), C.skill, [0, -0.225, 0]);
        b.add(G3D.prim.box(0.128, 0.092, 0.128), C.skill, [side * 0.012, -0.268, 0.012]);
        b.add(G3D.prim.box(0.152, 0.04, 0.145), C.skill2, [0, -0.312, 0.012]);
        b.add(G3D.prim.box(0.11, 0.03, 0.03), C.skill2, [0, -0.202, 0.078]);
        b.add(G3D.prim.sph(0.042, 6, 4), C.skill2, [side * 0.055, -0.238, 0.045]);
      } else if (look.skill === "nature") {
        /* 自然聆听：草叶腕环 + 大叶 + 小花 */
        b.add(G3D.prim.cyl(0.058, 0.063, 0.055, 8), C.skill, [0, -0.25, 0]);
        b.add(G3D.prim.sph(1, 7, 5), C.skill, [side * 0.056, -0.24, 0.02], [0, 0, side * 0.55], [0.032, 0.085, 0.036]);
        b.add(G3D.prim.sph(1, 7, 5), C.skill2, [side * 0.045, -0.262, 0.03], [0, 0, side * 0.95], [0.028, 0.07, 0.032]);
        b.add(G3D.prim.sph(0.026, 6, 4), 0xfff4c8, [side * 0.03, -0.225, 0.06]);
        b.add(G3D.prim.sph(0.018, 6, 4), 0xffb8ca, [side * 0.055, -0.218, 0.04]);
      } else if (look.skill === "tide") {
        /* 潮汐：湖蓝激流腕环 + 浪白边 + 水泡 */
        b.add(G3D.prim.cyl(0.060, 0.068, 0.065, 8), C.skill, [0, -0.248, 0]);
        b.add(G3D.prim.cyl(0.066, 0.070, 0.02, 8), C.skill2, [0, -0.214, 0]);
        b.add(G3D.prim.sph(0.036, 6, 4), C.skill2, [0, -0.255, 0.062]);
        b.add(G3D.prim.sph(0.024, 6, 4), C.skill2, [side * 0.045, -0.235, 0.045]);
      }
      g.add(partMesh(b));
      g.position.set(side * 0.22, 0.37, 0);
      body.add(g);
      return g;
    }
    var armL = makeArm(1), armR = makeArm(-1);
    var head = new T.Group(); head.position.set(0, 0.52, 0); body.add(head);
    var hb = NB();
    hb.add(G3D.prim.sph(0.185, 12, 9), SKIN, [0, 0, 0], null, [0.95, 1.0, 0.92]);
    hb.add(G3D.prim.sph(0.045, 7, 5), SKIN2, [0.18, -0.01, 0]);
    hb.add(G3D.prim.sph(0.045, 7, 5), SKIN2, [-0.18, -0.01, 0]);
    hb.add(G3D.prim.sph(0.022, 6, 4), SKIN2, [0, 0.005, 0.175]);
    hb.add(G3D.prim.sph(0.032, 6, 4), BLUSH, [0.115, -0.035, 0.145], null, [1, 0.6, 0.35]);
    hb.add(G3D.prim.sph(0.032, 6, 4), BLUSH, [-0.115, -0.035, 0.145], null, [1, 0.6, 0.35]);
    hb.add(G3D.prim.box(0.05, 0.012, 0.02), 0x9a5648, [0, -0.07, 0.172]);
    hb.add(G3D.prim.sph(0.19, 12, 8), HAIR, [0, 0.05, -0.035], null, [0.98, 0.88, 0.95]);
    hb.add(G3D.prim.sph(1, 14, 8), HAIR, [0, 0.118, 0.038], null, [0.172, 0.04, 0.108]);
    if (look.hat === "cream") {
      hb.add(G3D.prim.cyl(0.285, 0.285, 0.032, 16), C.hat2, [0, 0.155, 0.01], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.172, 0.19, 0.05, 14), C.hatBand, [0, 0.188, 0]);
      hb.add(G3D.prim.cyl(0.155, 0.185, 0.15, 14), C.hat, [0, 0.275, 0]);
      hb.add(G3D.prim.sph(1, 10, 6), C.hat, [0, 0.352, 0], null, [0.15, 0.035, 0.15]);
      hb.add(G3D.prim.sph(0.035, 6, 4), 0xf0c965, [0.135, 0.26, 0.105]);
    } else if (look.hat === "sun") {
      /* 遮阳帽：宽平帽檐 + 浅圆帽顶 + 珊瑚帽带 */
      hb.add(G3D.prim.cyl(0.305, 0.315, 0.026, 16), C.hat, [0, 0.15, 0.015], [0.06, 0, 0], [1, 1, 1.1]);
      hb.add(G3D.prim.cyl(0.18, 0.205, 0.045, 14), C.hatBand, [0, 0.18, 0]);
      hb.add(G3D.prim.cyl(0.16, 0.185, 0.115, 14), C.hat, [0, 0.25, 0]);
      hb.add(G3D.prim.sph(1, 10, 6), C.hat, [0, 0.31, 0], null, [0.15, 0.035, 0.15]);
      hb.add(G3D.prim.sph(0.04, 6, 4), C.hatBand, [0.165, 0.195, 0.05]);
    } else if (look.hat === "snow") {
      /* 防风雪帽：圆顶护耳毛帽 + 护耳片 + 毛球 */
      hb.add(G3D.prim.sph(1, 12, 9), C.hat, [0, 0.19, -0.005], null, [0.205, 0.155, 0.195]);
      hb.add(G3D.prim.cyl(0.205, 0.21, 0.055, 14), C.hatBand, [0, 0.125, 0], [0.08, 0, 0]);
      hb.add(G3D.prim.sph(1, 8, 6), C.hat, [0.185, 0.055, -0.01], null, [0.055, 0.115, 0.085]);
      hb.add(G3D.prim.sph(1, 8, 6), C.hat, [-0.185, 0.055, -0.01], null, [0.055, 0.115, 0.085]);
      hb.add(G3D.prim.sph(0.058, 8, 6), 0xf7efe2, [0, 0.345, -0.01]);
      hb.add(G3D.prim.sph(0.04, 6, 4), 0x7fa6b8, [0, 0.19, 0.165]);
    } else if (look.hat === "lamp") {
      /* 矿灯帽（v183 装备/暖灯形态兼容）：圆帽 + 帽前小灯 */
      hb.add(G3D.prim.cyl(0.285, 0.285, 0.03, 16), C.hat2, [0, 0.155, 0.01], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.158, 0.185, 0.14, 14), C.hat, [0, 0.27, 0]);
      hb.add(G3D.prim.cyl(0.166, 0.186, 0.042, 14), C.hatBand, [0, 0.202, 0]);
      hb.add(G3D.prim.sph(0.036, 7, 5), 0xfff0b0, [0, 0.255, 0.172]);
    }
    if (look.skill === "fire") {
      /* 暖灯形态：帽灯/额灯 + 暖橙光带（叠加在帽子或头发上） */
      if (look.hat === "none" || look.hat === "lamp") {
        hb.add(G3D.prim.cyl(0.19, 0.195, 0.045, 14), C.skill, [0, 0.12, 0.005], [0.04, 0, 0]);
        hb.add(G3D.prim.sph(0.042, 7, 5), 0xfff0b0, [0, 0.13, 0.18]);
      } else if (look.hat === "snow") {
        hb.add(G3D.prim.sph(0.04, 7, 5), 0xfff0b0, [0, 0.2, 0.172]);
      } else {
        hb.add(G3D.prim.sph(0.04, 7, 5), 0xfff0b0, [0, 0.2, 0.175]);
        hb.add(G3D.prim.cyl(0.172, 0.19, 0.028, 14), C.skill, [0, 0.165, 0.02], [0.05, 0, 0]);
      }
    }
    head.add(partMesh(hb));
    /* 大眼 + 每只眼 2 个白点高光（独立 roughness 0.25 光泽材质，仅 +1 draw call） */
    var eyeParts = [];
    for (var es = -1; es <= 1; es += 2) {
      eyeParts.push({ g: G3D.prim.sph(0.032, 8, 6), c: EYE, p: [es * 0.07, 0.035, 0.158] });
      eyeParts.push({ g: G3D.prim.sph(0.0105, 6, 5), c: WHITE, p: [es * 0.07 - 0.011, 0.049, 0.186] });
      eyeParts.push({ g: G3D.prim.sph(0.0055, 5, 4), c: WHITE, p: [es * 0.07 - 0.001, 0.036, 0.188] });
    }
    head.add(new T.Mesh(merge(eyeParts, { linear: true }), clayGlossVC));
    /* 技能形态外观（独立 1 个 mesh 叠加在背部/肩部，不与装扮槽冲突） */
    var skillMesh = null;
    if (look.skill === "wind" || look.skill === "fire" || look.skill === "tide" || look.skill === "rock" || look.skill === "nature") {
      var kb = NB();
      if (look.skill === "tide") {
        /* v183c 潮汐强化：湖蓝披风+前肩披+湖绿大领巾+浪白边+清晰水泡环（不靠底部图标也能认出） */
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0, 0.24, -0.19], null, [0.27, 0.30, 0.062]);
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0.12, 0.16, -0.215], [0, 0.18, 0.12], [0.175, 0.22, 0.05]);
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [-0.12, 0.16, -0.215], [0, -0.18, -0.12], [0.175, 0.22, 0.05]);
        kb.add(G3D.prim.sph(1, 10, 7), C.skill2, [0, 0.045, -0.212], null, [0.272, 0.055, 0.058]);
        /* 前肩披片 + 胸前波浪垂片（盖过背心/披风，正面可见） */
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [0.205, 0.39, 0.03], [0, 0, 0.20], [0.155, 0.105, 0.165]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [-0.205, 0.39, 0.03], [0, 0, -0.20], [0.155, 0.105, 0.165]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [0.225, 0.452, 0.04], null, [0.085, 0.04, 0.10]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [-0.225, 0.452, 0.04], null, [0.085, 0.04, 0.10]);
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0, 0.325, 0.105], [0.10, 0, 0], [0.20, 0.145, 0.075]);
        kb.add(G3D.prim.sph(1, 9, 5), C.skill2, [0, 0.238, 0.135], null, [0.172, 0.034, 0.052]);
        /* 湖绿大领巾 + 飘带 */
        kb.add(G3D.prim.cyl(0.168, 0.198, 0.078, 14), C.skill3, [0, 0.448, 0.0]);
        kb.add(G3D.prim.sph(0.07, 8, 6), C.skill3, [0.13, 0.43, 0.085]);
        kb.add(G3D.prim.sph(1, 8, 5), C.skill3, [0.145, 0.34, 0.125], [0.22, 0, -0.25], [0.062, 0.145, 0.038]);
        kb.add(G3D.prim.sph(1, 8, 5), C.skill3, [-0.02, 0.315, 0.15], [0.18, 0, 0.20], [0.055, 0.125, 0.035]);
        /* 清晰水泡环 + 大小水泡 */
        kb.add(G3D.prim.torus(0.335, 0.030, 5, 24), C.skill2, [0, 0.225, -0.015], [Math.PI / 2, 0, 0]);
        kb.add(G3D.prim.torus(0.245, 0.018, 5, 20), C.skill, [0, 0.32, -0.04], [Math.PI / 2, 0, 0.10]);
        kb.add(G3D.prim.sph(0.058, 8, 6), C.skill2, [0.30, 0.42, 0.00]);
        kb.add(G3D.prim.sph(0.044, 8, 6), C.skill2, [-0.285, 0.48, 0.02]);
        kb.add(G3D.prim.sph(0.038, 7, 5), C.skill2, [0.20, 0.58, -0.10]);
        kb.add(G3D.prim.sph(0.03, 6, 4), 0xffffff, [0.312, 0.432, 0.035]);
        kb.add(G3D.prim.sph(0.024, 6, 4), 0xffffff, [-0.272, 0.49, 0.045]);
      } else if (look.skill === "rock") {
        /* v183c 岩心强化：厚实灰褐护肩（双层岩甲+浅色岩缘）+ 胸前岩扣 + 大腰岩片 + 背甲岩片 */
        for (var rs = -1; rs <= 1; rs += 2) {
          kb.add(G3D.prim.sph(1, 10, 7), C.skill, [rs * 0.242, 0.415, 0.02], [0, 0, rs * 0.22], [0.185, 0.125, 0.19]);
          kb.add(G3D.prim.sph(1, 9, 6), C.skill2, [rs * 0.282, 0.482, 0.025], [0, 0, rs * 0.25], [0.10, 0.058, 0.115]);
          kb.add(G3D.prim.box(0.20, 0.035, 0.20), C.skill2, [rs * 0.245, 0.345, 0.03], [0, 0, rs * 0.16]);
          kb.add(G3D.prim.sph(0.045, 6, 4), C.skill2, [rs * 0.30, 0.40, 0.085]);
        }
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [0, 0.30, 0.125], null, [0.145, 0.07, 0.06]);
        kb.add(G3D.prim.box(0.26, 0.045, 0.07), C.skill2, [0, 0.365, 0.095], [0.18, 0, 0]);
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0, 0.135, 0.142], null, [0.175, 0.09, 0.062]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [0.175, 0.125, 0.10], [0, 0, 0.20], [0.082, 0.085, 0.052]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [-0.175, 0.125, 0.10], [0, 0, -0.20], [0.082, 0.085, 0.052]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill, [0.20, 0.115, -0.06], null, [0.08, 0.085, 0.058]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill, [-0.20, 0.115, -0.06], null, [0.08, 0.085, 0.058]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [0, 0.31, -0.155], null, [0.15, 0.105, 0.06]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [0.13, 0.25, -0.15], [0, 0, 0.25], [0.08, 0.085, 0.05]);
        kb.add(G3D.prim.sph(1, 8, 6), C.skill2, [-0.13, 0.25, -0.15], [0, 0, -0.25], [0.08, 0.085, 0.05]);
      } else if (look.skill === "nature") {
        /* v183c 自然强化：明快草绿大叶披风（肩部/胸前可见）+ 大花叶领 + 双花饰 */
        for (var ni = -2; ni <= 2; ni++) {
          var na = Math.abs(ni);
          kb.add(G3D.prim.sph(1, 9, 6), (ni % 2 === 0 ? C.skill : C.skill2), [ni * 0.082, 0.24 - na * 0.02, -0.18 - na * 0.014], [-0.30, 0, -ni * 0.24], [0.09, 0.285 - na * 0.035, 0.048]);
        }
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0, 0.385, -0.105], null, [0.275, 0.10, 0.12]);
        /* 前肩大叶片 + 胸前叶 V 领 */
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [0.235, 0.385, 0.02], [0, 0, -0.62], [0.085, 0.215, 0.058]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [-0.235, 0.385, 0.02], [0, 0, 0.62], [0.085, 0.215, 0.058]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill2, [0.20, 0.30, 0.06], [0, 0, -0.95], [0.07, 0.16, 0.05]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill2, [-0.20, 0.30, 0.06], [0, 0, 0.95], [0.07, 0.16, 0.05]);
        kb.add(G3D.prim.sph(1, 8, 5), C.skill2, [0, 0.36, 0.115], [0.18, 0, 0.0], [0.085, 0.16, 0.048]);
        /* 大花领饰：左右两朵大花 + 花心 */
        for (var nf = -1; nf <= 1; nf += 2) {
          kb.add(G3D.prim.sph(0.068, 7, 5), C.skill3, [nf * 0.175, 0.43, 0.085]);
          kb.add(G3D.prim.sph(0.068, 7, 5), C.skill3, [nf * 0.115, 0.468, 0.085]);
          kb.add(G3D.prim.sph(0.068, 7, 5), C.skill3, [nf * 0.235, 0.468, 0.065]);
          kb.add(G3D.prim.sph(0.036, 6, 4), 0xfff4c8, [nf * 0.175, 0.452, 0.105]);
          kb.add(G3D.prim.sph(0.022, 6, 4), 0xfff9dc, [nf * 0.16, 0.445, 0.135]);
        }
        kb.add(G3D.prim.sph(0.03, 6, 4), C.skill2, [0.24, 0.52, -0.05]);
        kb.add(G3D.prim.sph(0.025, 6, 4), 0xfff4c8, [-0.22, 0.54, -0.04]);
      } else if (look.skill === "wind") {
        /* 风羽：天青羽披（3 层羽片在肩背展开）+ 背后风环 */
        for (var wi = -2; wi <= 2; wi++) {
          var aw = Math.abs(wi);
          kb.add(G3D.prim.sph(1, 8, 5), (wi % 2 === 0 ? C.skill : C.skill2), [wi * 0.075, 0.35 - aw * 0.02, -0.145 - aw * 0.012], [-0.35 - aw * 0.08, 0, -wi * 0.32], [0.052, 0.16 - aw * 0.02, 0.030]);
        }
        kb.add(G3D.prim.sph(1, 9, 6), C.skill, [0, 0.395, -0.12], null, [0.20, 0.065, 0.075]);
        kb.add(G3D.prim.torus(0.245, 0.018, 5, 18), C.skill2, [0, 0.30, -0.19], [0.18, 0, 0]);
        kb.add(G3D.prim.sph(1, 8, 5), C.skill2, [0.235, 0.37, -0.09], [0, 0, -0.65], [0.088, 0.034, 0.06]);
        kb.add(G3D.prim.sph(1, 8, 5), C.skill2, [-0.235, 0.37, -0.09], [0, 0, 0.65], [0.088, 0.034, 0.06]);
      } else {
        /* 暖灯：暖橙小披肩 + 肩头火苗羽 + 暖金领扣 */
        kb.add(G3D.prim.sph(1, 10, 7), C.skill, [0, 0.35, -0.115], null, [0.225, 0.115, 0.105]);
        kb.add(G3D.prim.sph(1, 9, 6), C.skill2, [0, 0.295, -0.165], null, [0.18, 0.075, 0.06]);
        kb.add(G3D.prim.sph(1, 7, 5), C.skill2, [0.17, 0.40, -0.07], [0, 0, -0.5], [0.045, 0.10, 0.04]);
        kb.add(G3D.prim.sph(1, 7, 5), C.skill2, [-0.17, 0.40, -0.07], [0, 0, 0.5], [0.045, 0.10, 0.04]);
        kb.add(G3D.prim.sph(0.038, 7, 5), 0xfff0b0, [0, 0.455, 0.105]);
      }
      skillMesh = partMesh(kb); body.add(skillMesh);
    }
    root.userData = { rig: { rig: rig, body: body, head: head, armL: armL, armR: armR, legL: legL, legR: legR, scarfTail1: scarfTail1, scarfTail2: scarfTail2, cape: cape, skillMesh: skillMesh, look: look }, height: 1.3, renderScale: 1.2, worldHeight: 1.56, clay: true, look: look };
    markNoCull(root);
    return root;
  };

  G3D.dino = function (plan, opts) {
    opts = opts || {};
    var pal = opts.pal || (opts.clay ? clayPaletteFor(plan, opts.seed, opts.hue) : paletteFor(plan, opts.seed, opts.hue));
    var s = opts.scale || 1;
    var stage = Math.max(0, Math.min(4, opts.stage == null ? 2 : (opts.stage | 0)));
    var sp = speciesInfo(opts.seed);
    if (stage === 0) return markNoCull(buildEgg(plan, opts, pal, s, sp));
    if (stage === 1) return markNoCull(buildJuvenile(plan, opts, pal, s, sp));
    if (stage === 3) return markNoCull(opts.clay ? buildClayMecha(plan, opts, pal, s, sp) : buildMecha(plan, opts, pal, s, sp));
    if (stage === 4) return markNoCull(opts.clay ? buildClayUltimate(plan, opts, pal, s, sp) : buildUltimate(plan, opts, pal, s, sp));
    /* v184：B 批黏土物种（成年）专属造型开关；仅 clay 模式生效 */
    var adultSid = clayBSpecies(opts.seed);
    var clayBary = !!(opts.clay && adultSid === "baryonyx");
    var clayDilo = !!(opts.clay && adultSid === "dilopho");
    var clayTuo = !!(opts.clay && adultSid === "tuojiang");
    var clayPachy = !!(opts.clay && adultSid === "pachy");
    var clayProto = !!(opts.clay && adultSid === "proto");
    /* v185：旧 4 张成年重出——黏土模式专用造型（三角龙/剑龙/迅猛龙/翼手龙），写实模式保留原 GLB */
    var clayTricera = !!(opts.clay && adultSid === "tricera");
    var clayStego = !!(opts.clay && adultSid === "stego");
    var clayRaptor = !!(opts.clay && adultSid === "raptor");
    var clayPter = !!(opts.clay && adultSid === "pterodactyl");
    /* v186：成年霸王龙/无齿翼龙补圆眼黏土体（替换旧内嵌低模 data URL），并与翼手龙区分 */
    var clayTyranno = !!(opts.clay && adultSid === "tyranno");
    var clayPtera = !!(opts.clay && adultSid === "pteranodon");
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin" || plan === "pter" || clayPachy);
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
    var modelMat = opts.clay ? clayMat : vcMat;
    var clayMergeOpts = opts.clay ? { linear: true } : null;

    var bodyC = pal.body, bellyC = pal.belly, accC = pal.accent, hornC = pal.horn;
    var darkC = mixHex(accC, 0x24160f, 0.55);
    var clawC = mixHex(hornC, 0xffffff, 0.3);
    var blushC = mixHex(bellyC, 0xef8f93, 0.5);
    /* v185：珊瑚橙/奶油黏土点缀色（迅猛龙羽冠/尾羽、翼龙翼膜渐变等共用） */
    var coralC = mixHex(accC, 0xe8785a, 0.55);
    var creamC = mixHex(hornC, bellyC, 0.32);

    // 影子（椭圆软影）
    var sh = new T.Mesh(prim.circle(0.66, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.0, 1.18, 1);
    sh.position.y = 0.03;
    root.add(sh);

    var headY = isSaur ? (1.5 + 0.5 * neckLenP) : 1.6;
    var headZ = isSaur ? (0.84 + 0.1 * neckLenP) : 0.84;
    /* v185：剑龙/沱江龙黏土成年体低颈小圆头（背板在 3/4 与正面都露在头后，不再被大头挡住） */
    if (clayStego || clayTuo) { headY = 1.40; headZ = 0.98; }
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
      if (clayStego || clayTuo) {
        /* v185：剑龙/沱江龙黏土成年体——5 片宽大圆润叶状背板（横跨背部、沿背脊交错，根部埋入，不浮空；两色交替）
           背板抬高、沿背脊拉开，头颈压低，3/4 视角也能数出 5 片；剑龙为珊瑚橙背板，沱江龙为暖赭/暖橙背板 + 双肩圆刺 */
        var stgPlateH = clayStego ? [0.33, 0.42, 0.47, 0.42, 0.31] : [0.34, 0.42, 0.47, 0.42, 0.32];
        var stgPlateZ = clayStego ? [0.38, 0.12, -0.14, -0.40, -0.65] : [0.38, 0.12, -0.14, -0.40, -0.65];
        var stgPlateD = clayStego ? [0.100, 0.120, 0.130, 0.120, 0.100] : [0.105, 0.125, 0.135, 0.125, 0.105];
        for (var tji = 0; tji < 5; tji++) {
          var tzc = stgPlateZ[tji], thh = stgPlateH[tji], twd = stgPlateD[tji];
          var tcol = (tji % 2 ? mixHex(accC, hornC, clayStego ? 0.22 : 0.18) : accC);
          bp.push({ g: prim.sph(1, 12, 9), c: tcol, p: [0.015, 1.47, tzc], s: [0.062, thh, twd], r: [0, 0, (tji % 2 ? -0.10 : 0.10)] });
        }
        if (clayTuo) {
          var tuoSpikeC = mixHex(accC, hornC, 0.16);
          for (var tss = -1; tss <= 1; tss += 2) {
            bp.push({ g: prim.sph(1, 8, 6), c: accC, p: [tss * 0.49, 1.30, 0.28], s: [0.075, 0.06, 0.12] });
            bp.push({ g: prim.cone(0.058, 0.21, 5), c: tuoSpikeC, p: [tss * 0.515, 1.35, 0.28], r: [0.10, 0, tss * -1.12] });
          }
        }
      } else {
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
      }
    } else if (plan === "spin") {
      if (clayBary) {
        /* v184：重爪龙黏土成年体——低矮圆润背脊（不是大帆），赭色小背脊粒沿背中线 */
        for (var bri = 0; bri < 5; bri++) {
          var brz = 0.40 - bri * 0.215;
          var bry = 1.475 - Math.abs(brz - 0.05) * 0.055;
          bp.push({ g: prim.sph(1, 9, 6), c: (bri % 2 ? accC : mixHex(accC, bodyC, 0.35)), p: [0, bry, brz], s: [0.080, 0.100, 0.165] });
        }
      } else {
      var sailP = clamp(P.sail || 1, 0.5, 1.2);
      bp.push({ g: prim.sph(1, 12, 8), c: accC, p: [0, 1.06 + 0.58 * sailP, -0.05], s: [0.07, 0.62 * sailP, 0.58] });
      for (var si = 0; si < 4; si++) {
        var shh = (0.5 + (si === 1 || si === 2 ? 0.16 : 0)) * sailP;
        bp.push({ g: prim.cone(0.05, shh, 4), c: darkC, p: [0, 1.12 + shh * 0.6, 0.24 - si * 0.18], s: [0.6, 1, 1] });
      }
      }
    } else if (plan === "anky") {
      var spikesN = (F.spikes != null ? F.spikes : 2);
      for (var ai = 0; ai < 3; ai++) {
        var az = 0.3 - ai * 0.32;
        bp.push({ g: prim.sph(1, 10, 6), c: accC, p: [0, 1.36, az], s: [0.43, 0.16, 0.26] });
        if (ai < Math.min(3, spikesN)) {
          for (var sd = -1; sd <= 1; sd += 2) {
            if (opts.clay) bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [sd * 0.44, 1.23, az], s: [0.115, 0.078, 0.145] });
            else bp.push({ g: prim.cone(0.07, 0.22, 4), c: hornC, p: [sd * 0.42, 1.24, az], r: [0, 0, sd * -1.15] });
          }
        }
      }
      for (var ai2 = 0; ai2 < 5; ai2++) {
        var az2 = 0.44 - ai2 * 0.24;
        bp.push({ g: prim.sph(1, 8, 5), c: (opts.clay && ai2 % 2 ? mixHex(accC, hornC, 0.30) : accC), p: [0, 1.30 - Math.abs(az2 - 0.02) * 0.16, az2], s: [0.32, 0.125, 0.20] });
      }
      if (opts.clay) {
        for (var asx = -1; asx <= 1; asx += 2) {
          bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [asx * 0.57, 0.96, 0.12], s: [0.095, 0.07, 0.125] });
          bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [asx * 0.55, 0.89, -0.18], s: [0.09, 0.065, 0.115] });
        }
      }
    } else if (plan === "ther") {
      if (clayTyranno) {
        /* v186：霸王龙成年黏土体——背脊 5 枚圆润软羽/背鳞（暖赭+奶油交替，贴背不尖）+ 前胸奶油腹加强（3/4 正面可见） */
        for (var tyi = 0; tyi < 5; tyi++) {
          var tyc = (tyi % 2 ? creamC : mixHex(accC, bodyC, 0.25));
          bp.push({ g: prim.sph(1, 9, 6), c: tyc, p: [0, 1.50 - tyi * 0.014, 0.31 - tyi * 0.205], r: [-0.55, 0, (tyi % 2 ? 0.08 : -0.08)], s: [0.070, 0.16 - tyi * 0.012, 0.050] });
        }
        bp.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 1.04, 0.58], s: [0.34, 0.36, 0.28] });
      } else if (F.spikes) {
        for (var ti = 0; ti < 5; ti++) {
          bp.push({ g: prim.cone(0.075, 0.2 + (ti === 1 || ti === 2 ? 0.06 : 0), 4), c: accC, p: [0, 1.48 - ti * 0.012, 0.3 - ti * 0.22] });
        }
      }
    } else if (plan === "rapt") {
      if (clayRaptor) {
        /* v185：迅猛龙成年黏土体——背脊 4 枚圆润软羽（珊瑚/奶油交替，贴背不尖） */
        for (var rfi = 0; rfi < 4; rfi++) {
          bp.push({ g: prim.sph(1, 9, 6), c: (rfi % 2 ? creamC : coralC), p: [0, 1.50 - rfi * 0.018, 0.30 - rfi * 0.20], r: [-0.55, 0, (rfi % 2 ? 0.10 : -0.10)], s: [0.060, 0.15, 0.050] });
        }
      } else {
      var rapFeather = !!F.feather;
      for (var ri = 0; ri < (rapFeather ? 4 : 2); ri++) {
        bp.push({ g: prim.cone(0.06, rapFeather ? 0.26 : 0.16, 4), c: accC, p: [0, 1.47 - ri * 0.015, 0.28 - ri * 0.2], r: [-0.45, 0, 0] });
      }
      }
    } else if (plan === "cera") {
      if (!clayPachy && !clayProto && !clayTricera) {
        for (var ci = 0; ci < 3; ci++) {
          bp.push({ g: prim.sph(1, 8, 5), c: accC, p: [0, 1.42, 0.2 - ci * 0.24], s: [0.16, 0.1, 0.16] });
        }
      }
    }

    // 双足前肢
    if (biped && plan !== "pter") {
      var armL = (clayPachy ? 0.30 : (clayRaptor ? 0.58 : (clayTyranno ? 0.30 : (plan === "rapt" ? 0.5 : (plan === "ther" ? 0.32 : 0.4))))) * (0.7 + 0.3 * armP);
      if (F.claw && !clayPachy) armL *= 1.25;
      for (var as = -1; as <= 1; as += 2) {
        var sx0 = as * 0.38, sy0 = 1.14, sz0 = 0.42;
        var ex = as * (0.44 + armL * 0.18), ey = sy0 - armL * 0.42, ez = sz0 + armL * 0.4;
        /* v185：重爪龙/迅猛龙前肢外展——手落两肋前外侧、略降低，3/4 与伙伴卡不被头挡 */
        if (clayBary) { ex = as * 0.61; ey = 0.76; ez = 0.46; }
        if (clayRaptor) { ex = as * 0.62; ey = 0.72; ez = 0.40; }
        addSeg(bp, sx0, sy0, sz0, ex, ey, ez, (clayBary || clayRaptor) ? 0.10 : 0.085, (clayBary || clayRaptor) ? 0.082 : 0.07, bodyC, 7);
        bp.push({ g: prim.sph(clayBary ? 0.092 : 0.075, 7, 5), c: bodyC, p: [ex, ey, ez], s: clayRaptor ? [1, 1, 1.1] : [1, 1, 1] });
        if (clayPachy) {
          /* v184：肿头龙短圆前肢 + 圆钝奶油小指爪（草食感、不尖） */
          bp.push({ g: prim.sph(0.060, 7, 5), c: hornC, p: [ex + as * 0.02, ey - 0.035, ez + 0.075], s: [0.95, 0.8, 1.0] });
          bp.push({ g: prim.sph(0.052, 7, 5), c: hornC, p: [ex + as * 0.055, ey - 0.025, ez + 0.060], s: [0.95, 0.8, 1.0] });
        } else if (!clayRaptor && !clayTyranno) {
          bp.push({ g: prim.cone(0.035, 0.1, 4), c: clawC, p: [ex + as * 0.02, ey - 0.04, ez + 0.09], r: [Math.PI / 2, 0, 0] });
          bp.push({ g: prim.cone(0.03, 0.085, 4), c: clawC, p: [ex + as * 0.06, ey - 0.03, ez + 0.08], r: [Math.PI / 2, 0, 0.4 * as] });
        }
        if (clayTyranno) {
          /* v186：霸王龙圆润短小前肢 + 两枚圆钝小爪（胸前可见，不凶） */
          var tyrClawC = mixHex(hornC, accC, 0.25);
          bp.push({ g: prim.sph(0.056, 7, 5), c: bodyC, p: [ex + as * 0.015, ey - 0.028, ez + 0.075], s: [1, 1, 1.1] });
          bp.push({ g: prim.sph(0.050, 7, 5), c: bodyC, p: [ex + as * 0.052, ey - 0.016, ez + 0.065], s: [1, 1, 1.05] });
          bp.push({ g: prim.sph(0.040, 7, 5), c: tyrClawC, p: [ex + as * 0.012, ey - 0.060, ez + 0.135], s: [0.9, 0.9, 1.12] });
          bp.push({ g: prim.sph(0.036, 7, 5), c: tyrClawC, p: [ex + as * 0.058, ey - 0.048, ez + 0.122], s: [0.9, 0.9, 1.1] });
        }
        if (clayBary) {
          /* v185：重爪龙大镰爪（拇指爪）放大外展——两段圆润钩爪 + 外翻手拇指，暖赭奶油色 */
          var baryClawC = mixHex(hornC, accC, 0.30);
          bp.push({ g: prim.cone(0.100, 0.33, 6), c: baryClawC, p: [ex + as * 0.065, ey - 0.085, ez + 0.10], r: [2.00, 0, as * 0.42] });
          bp.push({ g: prim.cone(0.060, 0.19, 6), c: baryClawC, p: [ex + as * 0.155, ey - 0.205, ez + 0.175], r: [2.45, 0, as * 0.42] });
          bp.push({ g: prim.sph(0.086, 7, 5), c: bodyC, p: [ex, ey, ez], s: [1.05, 0.95, 1.05] });
          bp.push({ g: prim.sph(0.046, 7, 5), c: baryClawC, p: [ex + as * 0.02, ey - 0.025, ez + 0.09], s: [0.95, 0.85, 1.1] });
        }
        if (clayRaptor) {
          /* v185：迅猛龙成年黏土体——三指圆爪 + 两段外展大镰爪（奶油/暖珊瑚色，双侧可见、不像垂牙） */
          var rapClawC = mixHex(hornC, bellyC, 0.22);
          bp.push({ g: prim.sph(0.046, 7, 5), c: rapClawC, p: [ex - as * 0.01, ey - 0.035, ez + 0.10], s: [0.95, 0.85, 1.15] });
          bp.push({ g: prim.sph(0.044, 7, 5), c: rapClawC, p: [ex + as * 0.065, ey - 0.025, ez + 0.085], s: [0.95, 0.85, 1.15] });
          bp.push({ g: prim.cone(0.092, 0.31, 6), c: rapClawC, p: [ex + as * 0.06, ey - 0.115, ez + 0.12], r: [2.00, 0, as * 0.36] });
          bp.push({ g: prim.cone(0.056, 0.18, 6), c: rapClawC, p: [ex + as * 0.15, ey - 0.23, ez + 0.185], r: [2.50, 0, as * 0.36] });
        }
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

    var gearPack = gearPartsFromOpts(opts);
    var gearList = gearPack.gearList, gearSlots = gearPack.gearSlots, auraHex = gearPack.auraHex;
    var gBody = gearPack.gBody, gHead = gearPack.gHead, gTail = gearPack.gTail;
    for (var bi = 0; bi < gBody.length; bi++) bp.push(gBody[bi]);
    var bodyMesh = new T.Mesh(merge(bp, clayMergeOpts), modelMat);
    inner.add(bodyMesh);

    /* ---------- 头部（本地坐标：原点=头心，+z 朝前） ---------- */
    var hp = [];
    hp.push({ g: prim.sph(headR, 14, 11), c: bodyC, s: [1.02, 0.94, 1.04] });
    var snoutLen = 0.34;
    if (clayBary) snoutLen = 0.58;
    else if (clayPter || clayPtera) snoutLen = 0.27;
    else if (clayTyranno) snoutLen = 0.45;
    else if (plan === "spin") snoutLen = 0.46;
    else if (plan === "pter") snoutLen = 0.42;
    else if (plan === "rapt") snoutLen = 0.38;
    var snoutW = 0.25;
    if (clayBary) snoutW = 0.195;
    else if (clayPter || clayPtera) snoutW = 0.24;
    else if (clayTyranno) snoutW = 0.32;
    else if (plan === "spin") snoutW = 0.21;
    else if (plan === "ther") snoutW = 0.29;
    var snoutZ = 0.32 + snoutLen * 0.22;
    hp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.08, snoutZ + 0.06], s: [snoutW, 0.2, snoutLen * 0.62] });
    hp.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, -0.25, snoutZ + 0.04], s: [snoutW * 0.82, 0.085, snoutLen * 0.5] });
    if (plan === "anky" && opts.clay) hp.push({ g: prim.sph(1, 12, 7), c: 0x3a2420, p: [0, -0.205, snoutZ + 0.10], s: [snoutW * 0.80, 0.035, snoutLen * 0.44] });
    else if (clayBary || clayDilo || clayTuo || clayPachy || clayProto || clayTricera || clayStego || clayRaptor || clayPter || clayTyranno || clayPtera) hp.push({ g: prim.sph(1, 12, 7), c: 0x3a2420, p: [0, -0.195, snoutZ + snoutLen * 0.10], s: [snoutW * (clayBary ? 0.86 : 0.80), 0.032, snoutLen * 0.44] });
    else hp.push({ g: prim.box(snoutW * 1.95, 0.06, snoutLen * 0.9), c: 0x3a2420, p: [0, -0.185, snoutZ + 0.05] });
    hp.push({ g: prim.sph(0.021, 6, 4), c: 0x2a1a16, p: [0.07, -0.015, snoutZ + snoutLen * 0.38] });
    hp.push({ g: prim.sph(0.021, 6, 4), c: 0x2a1a16, p: [-0.07, -0.015, snoutZ + snoutLen * 0.38] });
    // 大眼睛（眼白 + 瞳孔 + 高光 + 小腮红）
    var eyeKA = (clayBary || clayDilo || clayPachy || clayProto || clayRaptor || clayPter || clayTyranno || clayPtera) ? 1.18 : ((clayTuo || clayTricera || clayStego) ? 1.12 : 1);
    for (var es = -1; es <= 1; es += 2) {
      var eZ = 0.32 + (eyeKA - 1) * 0.035;
      hp.push({ g: prim.sph(0.095 * eyeKA, 10, 8), c: 0xffffff, p: [es * 0.2 * eyeKA, 0.09 + (eyeKA - 1) * 0.03, eZ], s: [0.72, 1, 0.6] });
      hp.push({ g: prim.sph(0.06 * eyeKA, 9, 7), c: 0x1a1418, p: [es * 0.195 * eyeKA, 0.085 + (eyeKA - 1) * 0.03, eZ + 0.045], s: [0.8, 1, 0.55] });
      hp.push({ g: prim.sph(0.022 * eyeKA, 6, 5), c: 0xffffff, p: [es * 0.18 * eyeKA, 0.115 + (eyeKA - 1) * 0.03, eZ + 0.070] });
      /* v179：第二颗小高光点（大眼更通透；4 部件黏土风） */
      hp.push({ g: prim.sph(0.011 * eyeKA, 5, 4), c: 0xffffff, p: [es * 0.192 * eyeKA, 0.10 + (eyeKA - 1) * 0.03, eZ + 0.072] });
      hp.push({ g: prim.sph(0.05, 7, 5), c: blushC, p: [es * (0.285 + (eyeKA - 1) * 0.12), -0.03, 0.23], s: [0.8, 0.55, 0.35] });
    }
    var carn = (plan === "ther" || plan === "rapt" || plan === "spin");
    if (carn) {
      /* v148b：牙按吻宽/吻长比例摆在口缝外侧，不再埋进下颌或飘在吻外（审美官采样）
         v184/v186：双脊龙/重爪龙/迅猛龙/霸王龙黏土体用圆钝小乳牙（童趣不吓人） */
      var teethZ = [0.30, 0.48];
      var softTeeth = opts.clay && (clayDilo || clayBary || clayRaptor || clayTyranno);
      if (clayTyranno) {
        /* v186：霸王龙 4 对圆钝小乳牙沿下颌，不凶 */
        for (var tyt2 = -1; tyt2 <= 1; tyt2 += 2) {
          for (var tyk = 0; tyk < 4; tyk++) {
            hp.push({ g: prim.sph(0.031, 7, 5), c: 0xfff8e8, p: [tyt2 * snoutW * 0.55, -0.205, snoutZ + snoutLen * (0.26 + tyk * 0.13)], s: [0.85, 1.05, 0.85] });
          }
        }
      } else {
      for (var tsd = -1; tsd <= 1; tsd += 2) {
        for (var tk = 0; tk < 2; tk++) {
          if (softTeeth) hp.push({ g: prim.sph(0.031, 7, 5), c: 0xfff8e8, p: [tsd * snoutW * (tk ? 0.58 : 0.28), -0.205, snoutZ + snoutLen * teethZ[tk]], s: [0.85, 1.0, 0.85] });
          else hp.push({ g: prim.cone(0.032, 0.09, 4), c: 0xfff8e8, p: [tsd * snoutW * (tk ? 0.58 : 0.28), -0.2, snoutZ + snoutLen * teethZ[tk]], r: [Math.PI, 0, 0] });
        }
      }
      if (!clayDilo) {
        if (softTeeth) {
          hp.push({ g: prim.sph(0.028, 8, 5), c: 0xfff8e8, p: [0.05, -0.205, snoutZ + snoutLen * 0.55], s: [0.85, 1.0, 0.85] });
          hp.push({ g: prim.sph(0.028, 8, 5), c: 0xfff8e8, p: [-0.05, -0.205, snoutZ + snoutLen * 0.55], s: [0.85, 1.0, 0.85] });
        } else {
          hp.push({ g: prim.cone(0.03, 0.085, 4), c: 0xfff8e8, p: [0.05, -0.2, snoutZ + snoutLen * 0.55], r: [Math.PI, 0, 0] });
          hp.push({ g: prim.cone(0.03, 0.085, 4), c: 0xfff8e8, p: [-0.05, -0.2, snoutZ + snoutLen * 0.55], r: [Math.PI, 0, 0] });
        }
      }
      }
    }
    if (plan === "cera") {
      if (clayTricera) {
        /* v185：三角龙成年黏土体——宽大扇形颈盾（珊瑚外圈+奶油中圈+身体绿内芯+奶油/珊瑚圆珠缘，微后倾），三只粗圆角（双眉角+鼻角，带肉垫根部），奶油圆喙，大圆眼双高光 */
        var triF = clamp(P.frill != null ? P.frill : 1, 0.85, 1.2);
        var triR = 0.64 * triF, triWide = 1.24;
        hp.push({ g: prim.cyl(triR, triR * 0.93, 0.10, 20), c: accC, p: [0, 0.09, -0.29], r: [Math.PI / 2 - 0.10, 0, 0], s: [triWide, 1, 0.98] });
        hp.push({ g: prim.cyl(triR * 0.80, triR * 0.80, 0.105, 18), c: mixHex(hornC, bellyC, 0.42), p: [0, 0.09, -0.258], r: [Math.PI / 2 - 0.10, 0, 0], s: [triWide, 1, 0.98] });
        hp.push({ g: prim.cyl(triR * 0.56, triR * 0.56, 0.11, 16), c: mixHex(bodyC, bellyC, 0.30), p: [0, 0.09, -0.228], r: [Math.PI / 2 - 0.10, 0, 0], s: [triWide, 1, 0.98] });
        for (var tfi = 0; tfi < 7; tfi++) {
          var tfa = 0.14 + tfi * (Math.PI - 0.28) / 6;
          hp.push({ g: prim.sph(0.076, 8, 6), c: mixHex(hornC, accC, tfi % 2 ? 0.14 : 0.0), p: [Math.cos(tfa) * triR * triWide * 0.92, 0.09 + Math.sin(tfa) * triR * 0.90, -0.35], s: [1, 1, 0.88] });
        }
        for (var ths = -1; ths <= 1; ths += 2) {
          hp.push({ g: prim.sph(0.108, 8, 6), c: bodyC, p: [ths * 0.205, 0.285, 0.20], s: [1.05, 0.85, 1.15] });
          hp.push({ g: prim.cone(0.090, 0.46, 6), c: hornC, p: [ths * 0.255, 0.47, 0.24], r: [-0.42, 0, ths * -0.32] });
        }
        hp.push({ g: prim.sph(0.082, 8, 6), c: bodyC, p: [0, 0.040, 0.57], s: [1.1, 0.8, 1.0] });
        hp.push({ g: prim.cone(0.076, 0.29, 6), c: hornC, p: [0, 0.152, 0.595], r: [0.34, 0, 0] });
        hp.push({ g: prim.sph(1, 11, 8), c: hornC, p: [0, -0.13, 0.56], s: [0.18, 0.13, 0.19] });
        hp.push({ g: prim.cone(0.10, 0.22, 6), c: hornC, p: [0, -0.155, 0.67], r: [1.28, 0, 0], s: [0.92, 1, 0.84] });
        hp.push({ g: prim.sph(1, 10, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.225, 0.58], s: [0.14, 0.065, 0.15] });
      } else if (clayPachy) {
        /* v184：肿头龙黏土成年体——明显大圆顶厚头骨（暖焦糖色）+ 顶部浅色圆盖 + 沿顶缘一圈可见的奶油圆瘤小角 + 圆钝奶油喙 + 小鼻瘤 */
        hp.push({ g: prim.sph(1, 14, 10), c: mixHex(pal.accent, bodyC, 0.10), p: [0, 0.25, -0.01], s: [0.40, 0.30, 0.42] });
        hp.push({ g: prim.sph(1, 12, 8), c: mixHex(accC, hornC, 0.38), p: [0, 0.395, -0.05], s: [0.275, 0.125, 0.29] });
        var pachyRing = [0.20, 0.85, 2.25, 2.85, 3.45, 4.05, 4.65, 5.25];
        for (var pn = 0; pn < pachyRing.length; pn++) {
          var pa = pachyRing[pn];
          hp.push({ g: prim.sph(0.060, 8, 6), c: hornC, p: [Math.cos(pa) * 0.378, 0.268, -0.01 + Math.sin(pa) * 0.398], s: [1, 0.92, 1] });
        }
        hp.push({ g: prim.sph(1, 11, 8), c: hornC, p: [0, -0.115, 0.56], s: [0.175, 0.12, 0.19] });
        hp.push({ g: prim.cone(0.095, 0.20, 6), c: hornC, p: [0, -0.155, 0.665], r: [1.30, 0, 0], s: [0.95, 1, 0.86] });
        hp.push({ g: prim.sph(1, 10, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.22, 0.58], s: [0.15, 0.07, 0.16] });
        hp.push({ g: prim.sph(0.065, 8, 6), c: hornC, p: [0, 0.055, 0.555], s: [1, 0.8, 1] });
      } else if (clayProto) {
        /* v184：原角龙黏土成年体——小圆颈盾（陶土厚外圈+奶油窄内圈+圆珠缘，微微后倾）+ 大奶油喙 + 小圆鼻角（无大角） */
        var pf = clamp(P.frill != null ? P.frill : 0.62, 0.55, 0.8);
        var prO = 0.42 + pf * 0.13;
        hp.push({ g: prim.cyl(prO, prO * 0.93, 0.10, 16), c: accC, p: [0, 0.05, -0.27], r: [Math.PI / 2 - 0.16, 0, 0] });
        hp.push({ g: prim.cyl(prO * 0.78, prO * 0.78, 0.105, 16), c: mixHex(hornC, bellyC, 0.5), p: [0, 0.05, -0.238], r: [Math.PI / 2 - 0.16, 0, 0] });
        hp.push({ g: prim.cyl(prO * 0.64, prO * 0.64, 0.11, 16), c: mixHex(bodyC, bellyC, 0.22), p: [0, 0.05, -0.208], r: [Math.PI / 2 - 0.16, 0, 0] });
        for (var pri = 0; pri < 7; pri++) {
          var pra = 0.10 + pri * (Math.PI - 0.20) / 6;
          hp.push({ g: prim.sph(0.070, 8, 6), c: mixHex(hornC, accC, pri % 2 ? 0.0 : 0.22), p: [Math.cos(pra) * prO * 0.90, 0.05 + Math.sin(pra) * prO * 0.90, -0.33], s: [1, 1, 0.88] });
        }
        hp.push({ g: prim.cone(0.092, 0.27, 5), c: hornC, p: [0, 0.135, 0.555], r: [0.42, 0, 0] });
        hp.push({ g: prim.sph(0.078, 8, 6), c: hornC, p: [0, 0.06, 0.542], s: [1.20, 0.76, 1.0] });
        hp.push({ g: prim.sph(1, 11, 8), c: hornC, p: [0, -0.095, 0.565], s: [0.175, 0.115, 0.19] });
        hp.push({ g: prim.cone(0.095, 0.25, 6), c: hornC, p: [0, -0.14, 0.685], r: [1.34, 0, 0], s: [0.90, 1, 0.82] });
        hp.push({ g: prim.sph(1, 10, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.225, 0.60], s: [0.135, 0.065, 0.15] });
      } else {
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
      }
    } else if (plan === "ther") {
      if (clayTyranno) {
        /* v186：霸王龙成年黏土体——大头大颚（圆润上颌前突+奶油下颌/下巴）、圆钝眉脊、大圆眼双高光、头顶/后脑软绒羽、小圆鼻孔、4 对圆钝小乳牙（不凶） */
        hp.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.055, snoutZ + snoutLen * 0.32], s: [snoutW * 0.96, 0.205, snoutLen * 0.36] });
        hp.push({ g: prim.sph(1, 11, 8), c: bellyC, p: [0, -0.235, snoutZ + snoutLen * 0.28], s: [snoutW * 0.80, 0.10, snoutLen * 0.46] });
        for (var tbs = -1; tbs <= 1; tbs += 2) {
          hp.push({ g: prim.sph(1, 10, 7), c: mixHex(bodyC, accC, 0.35), p: [tbs * 0.225, 0.295, 0.205], r: [0, 0, tbs * 0.18], s: [0.145, 0.078, 0.13] });
        }
        hp.push({ g: prim.sph(0.024, 6, 4), c: 0x2a1a16, p: [0.075, 0.04, snoutZ + snoutLen * 0.40] });
        hp.push({ g: prim.sph(0.024, 6, 4), c: 0x2a1a16, p: [-0.075, 0.04, snoutZ + snoutLen * 0.40] });
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0.035, 0.44, -0.14], r: [-0.95, 0, 0.16], s: [0.075, 0.115, 0.048] });
        hp.push({ g: prim.sph(1, 8, 5), c: coralC, p: [-0.06, 0.425, -0.19], r: [-1.05, 0, -0.16], s: [0.062, 0.10, 0.042] });
      } else if (clayDilo) {
        /* v185：双脊龙黏土成年体——深绿双冠 + 厚奶油边（顶脊+外侧边+珊瑚后珠），与浅黄绿颈伞明显区分、小图不糊；
           颈后大圆扇颈伞（浅黄绿外圈/奶油中圈/身体色内芯/珊瑚与奶油圆珠扇缘），不遮脸、不吓人 */
        var diloCrestDeep = mixHex(accC, 0x3b6a4d, 0.58);
        var diloCreamEdge = mixHex(hornC, bellyC, 0.40);
        for (var dcs = -1; dcs <= 1; dcs += 2) {
          hp.push({ g: prim.sph(1, 12, 8), c: diloCrestDeep, p: [dcs * 0.135, 0.455, -0.03], r: [-0.28, 0, dcs * 0.05], s: [0.064, 0.212, 0.200] });
          hp.push({ g: prim.sph(1, 10, 7), c: diloCreamEdge, p: [dcs * 0.146, 0.552, -0.06], r: [-0.28, 0, dcs * 0.05], s: [0.036, 0.112, 0.175] });
          hp.push({ g: prim.sph(1, 9, 6), c: diloCreamEdge, p: [dcs * 0.174, 0.46, -0.035], r: [-0.28, 0, dcs * 0.05], s: [0.020, 0.115, 0.155] });
          hp.push({ g: prim.sph(0.050, 8, 6), c: mixHex(accC, 0xe0764e, 0.65), p: [dcs * 0.135, 0.38, -0.20], r: [-0.28, 0, 0], s: [0.75, 1.0, 0.85] });
        }
        /* 颈伞：脑后展开的圆扇，黄绿外圈 + 奶油中圈 + 身体色内芯，扇缘一圈大圆珠（珊瑚/奶油交替），3/4 清晰可见 */
        var diloR = 0.68;
        hp.push({ g: prim.cyl(diloR * 0.84, diloR, 0.08, 20), c: accC, p: [0, -0.15, -0.40], r: [Math.PI / 2 + 0.19, 0, 0] });
        hp.push({ g: prim.cyl(diloR * 0.64, diloR * 0.76, 0.085, 18), c: mixHex(accC, bellyC, 0.62), p: [0, -0.15, -0.365], r: [Math.PI / 2 + 0.19, 0, 0] });
        hp.push({ g: prim.cyl(diloR * 0.42, diloR * 0.50, 0.09, 16), c: mixHex(accC, bodyC, 0.30), p: [0, -0.15, -0.335], r: [Math.PI / 2 + 0.19, 0, 0] });
        for (var dfi = 0; dfi < 9; dfi++) {
          var dfa = -0.06 + dfi * (Math.PI + 0.12) / 8;
          hp.push({ g: prim.sph(0.110, 9, 7), c: (dfi % 2 ? mixHex(accC, hornC, 0.55) : mixHex(accC, 0xe0764e, 0.60)), p: [Math.cos(dfa) * diloR * 0.90, -0.15 + Math.sin(dfa) * diloR * 0.90, -0.425], s: [1, 1, 0.72] });
        }
      } else {
      if (F.brow) {
        hp.push({ g: prim.cone(0.07, 0.22, 4), c: accC, p: [0.2, 0.3, 0.22], r: [-0.5, 0, -0.3] });
        hp.push({ g: prim.cone(0.07, 0.22, 4), c: accC, p: [-0.2, 0.3, 0.22], r: [-0.5, 0, 0.3] });
      }
      if (F.crest) {
        hp.push({ g: prim.cone(0.14, 0.3, 5), c: accC, p: [0.13, 0.34, 0.14], s: [0.3, 1, 1.1] });
        hp.push({ g: prim.cone(0.14, 0.3, 5), c: accC, p: [-0.13, 0.34, 0.14], s: [0.3, 1, 1.1] });
      }
      if (F.horn) hp.push({ g: prim.cone(0.07, 0.2, 5), c: hornC, p: [0, 0.04, 0.57], r: [0.35, 0, 0] });
      }
    } else if (plan === "rapt") {
      if (clayRaptor) {
        /* v185：迅猛龙成年黏土体——头顶 5 枚成簇羽冠（扇形展开，奶油/珊瑚交替，叶片形圆润羽片，根部埋入头顶） */
        var rxR = -0.36, cosRxR = Math.cos(rxR);
        for (var rtf2 = 0; rtf2 < 5; rtf2++) {
          var rk = rtf2 - 2, aRk = Math.abs(rk);
          var L = 0.47 - aRk * 0.055;
          var rzR = -rk * 0.30;
          var dirXR = -Math.sin(rzR) * cosRxR, dirYR = Math.cos(rzR) * cosRxR, dirZR = Math.sin(rxR) * Math.cos(rzR);
          var bxR = rk * 0.072, byR = 0.375 - aRk * 0.018, bzR = -0.01 - aRk * 0.028;
          hp.push({
            g: prim.sph(1, 10, 7), c: (rtf2 % 2 === 0 ? coralC : creamC),
            p: [bxR + dirXR * L * 0.52, byR + dirYR * L * 0.52, bzR + dirZR * L * 0.52],
            r: [rxR, 0, rzR],
            s: [0.094 - aRk * 0.007, L * 0.52, 0.050]
          });
        }
      } else if (F.feather || F.crest) {
        hp.push({ g: prim.cone(0.065, 0.3, 4), c: accC, p: [0, 0.33, -0.1], r: [-1.0, 0, 0] });
        hp.push({ g: prim.cone(0.055, 0.26, 4), c: accC, p: [0.12, 0.29, -0.13], r: [-1.0, 0, -0.3] });
        hp.push({ g: prim.cone(0.055, 0.26, 4), c: accC, p: [-0.12, 0.29, -0.13], r: [-1.0, 0, 0.3] });
      } else {
        hp.push({ g: prim.cone(0.05, 0.18, 4), c: accC, p: [0, 0.34, -0.08], r: [-0.9, 0, 0] });
      }
    } else if (plan === "pter") {
      if (clayPter) {
        /* v185：翼手龙成年黏土体——长而圆润的奶油喙（上/下喙+圆润喙根）、小而后掠的珊瑚头冠、大圆眼双高光（eyeKA 1.18） */
        hp.push({ g: prim.sph(1, 11, 8), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.085, 0.48], s: [0.18, 0.145, 0.20] });
        hp.push({ g: prim.cone(0.102, 0.60, 6), c: hornC, p: [0, -0.075, 0.74], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.cone(0.076, 0.46, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.19, 0.68], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.sph(1, 11, 7), c: mixHex(accC, bodyC, 0.22), p: [0, 0.31, -0.17], r: [-0.82, 0, 0], s: [0.082, 0.080, 0.27] });
        hp.push({ g: prim.sph(1, 9, 6), c: mixHex(hornC, bellyC, 0.42), p: [0, 0.25, 0.01], r: [-0.55, 0, 0], s: [0.09, 0.062, 0.125] });
      } else if (clayPtera) {
        /* v186：无齿翼龙成年黏土体——显著后掠长头冠（远超翼手龙小冠，从头后斜向后上扫出，约与头+颈同长）+ 长奶油喙 + 大圆眼双高光 */
        hp.push({ g: prim.sph(1, 11, 8), c: mixHex(hornC, bellyC, 0.30), p: [0, -0.085, 0.49], s: [0.185, 0.145, 0.20] });
        hp.push({ g: prim.cone(0.105, 0.66, 6), c: hornC, p: [0, -0.075, 0.78], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.cone(0.080, 0.50, 6), c: mixHex(hornC, bellyC, 0.35), p: [0, -0.195, 0.71], r: [Math.PI / 2, 0, 0] });
        hp.push({ g: prim.sph(1, 12, 8), c: mixHex(hornC, bellyC, 0.30), p: [0, 0.56, -0.40], r: [0.46, 0, 0], s: [0.095, 0.105, 0.66] });
        hp.push({ g: prim.sph(1, 10, 7), c: mixHex(hornC, bellyC, 0.15), p: [0, 0.73, -0.78], r: [0.46, 0, 0], s: [0.070, 0.085, 0.38] });
        hp.push({ g: prim.sph(1, 9, 6), c: mixHex(hornC, bellyC, 0.06), p: [0, 0.615, -0.46], r: [0.46, 0, 0], s: [0.036, 0.042, 0.48] });
        hp.push({ g: prim.sph(1, 10, 7), c: mixHex(accC, bodyC, 0.30), p: [0, 0.36, 0.0], r: [0.34, 0, 0], s: [0.105, 0.085, 0.21] });
      } else {
      hp.push({ g: prim.cone(0.1, 0.46, 6), c: hornC, p: [0, -0.1, 0.65], r: [Math.PI / 2, 0, 0] });
      hp.push({ g: prim.cone(0.075, 0.34, 6), c: hornC, p: [0, -0.21, 0.58], r: [Math.PI / 2, 0, 0] });
      if (F.crest) {
        hp.push({ g: prim.cone(0.09 + 0.02 * F.crest, 0.32 + 0.08 * F.crest, 5), c: accC, p: [0, 0.32, -0.18], r: [-1.1, 0, 0] });
      }
      }
    } else if (plan === "anky") {
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: hornC, p: [0.26, 0.18, -0.02], r: [0, 0, -0.9] });
      hp.push({ g: prim.cone(0.06, 0.2, 4), c: hornC, p: [-0.26, 0.18, -0.02], r: [0, 0, 0.9] });
      if (opts.clay) hp.push({ g: prim.sph(1, 10, 7), c: hornC, p: [0, -0.17, snoutZ + snoutLen * 0.72], s: [0.19, 0.10, 0.17] });
      hp.push({ g: prim.cone(0.09, 0.2, 5), c: hornC, p: [0, -0.15, 0.62], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "steg") {
      if (clayStego || clayTuo) {
        hp.push({ g: prim.sph(1, 10, 7), c: hornC, p: [0, -0.155, 0.59], s: [0.13, 0.10, 0.13] });
        hp.push({ g: prim.cone(0.075, 0.17, 5), c: hornC, p: [0, -0.16, 0.665], r: [1.28, 0, 0], s: [0.90, 1, 0.84] });
      } else {
        hp.push({ g: prim.cone(0.09, 0.2, 5), c: hornC, p: [0, -0.15, 0.62], r: [Math.PI / 2, 0, 0] });
      }
    } else if (plan === "spin") {
      if (clayBary) {
        /* v184：重爪龙黏土成年体——长吻圆润前端 + 奶油下颌 + 小圆鼻孔 + 头顶两道赭色低脊（不是大帆/尖刺） */
        hp.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [0, -0.055, snoutZ + snoutLen * 0.30], s: [snoutW * 0.94, 0.155, snoutLen * 0.34] });
        hp.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, -0.235, snoutZ + snoutLen * 0.26], s: [snoutW * 0.78, 0.085, snoutLen * 0.46] });
        hp.push({ g: prim.sph(0.022, 6, 4), c: 0x2a1a16, p: [0.075, 0.035, snoutZ + snoutLen * 0.36] });
        hp.push({ g: prim.sph(0.022, 6, 4), c: 0x2a1a16, p: [-0.075, 0.035, snoutZ + snoutLen * 0.36] });
        for (var bcs = -1; bcs <= 1; bcs += 2) hp.push({ g: prim.sph(1, 8, 6), c: accC, p: [bcs * 0.13, 0.33, 0.02], s: [0.060, 0.075, 0.17] });
      } else {
        hp.push({ g: prim.cone(0.05, 0.22, 4), c: accC, p: [0, 0.32, -0.08], r: [-0.8, 0, 0] });
      }
    } else if (plan === "saur" && F.crest) {
      hp.push({ g: prim.sph(0.36, 10, 8), c: accC, p: [0, 0.3, -0.04], s: [0.55, 0.42, 0.8] });
    }
    for (var hi = 0; hi < gHead.length; hi++) hp.push(gHead[hi]);
    var headMesh = new T.Mesh(merge(hp, clayMergeOpts), modelMat);
    headMesh.position.set(0, headY, headZ);
    var hs = (isSaur ? 0.86 : 1) * headScaleP;
    if (stage === 1) hs *= 1.24;
    if (clayStego || clayTuo) hs *= 0.94;
    if (clayTyranno) hs *= 1.06;
    headMesh.scale.setScalar(hs);
    inner.add(headMesh);

    /* ---------- 尾巴（三段上翘，长尾读物种参数） ---------- */
    var tailLen = (isSaur ? 1.75 : (plan === "anky" ? 1.22 : (clayTyranno ? 1.68 : (clayRaptor ? 1.85 : (plan === "pter" ? 0.85 : 1.35))))) * tailScaleP;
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
        tp.push({ g: prim.sph(opts.clay ? 0.25 : 0.28, 10, 8), c: accC, p: [0, prev[1], prev[2] - 0.06] });
        for (var ak = 0; ak < 4; ak++) {
          var aa = ak * Math.PI / 2 + 0.6;
          if (opts.clay) tp.push({ g: prim.sph(0.075, 7, 5), c: hornC, p: [Math.cos(aa) * 0.235, prev[1] + Math.sin(aa) * 0.235, prev[2] - 0.06] });
          else tp.push({ g: prim.cone(0.055, 0.2, 4), c: hornC, p: [Math.cos(aa) * 0.24, prev[1] + Math.sin(aa) * 0.24, prev[2] - 0.06], r: [0, 0, -aa + Math.PI / 2] });
        }
      }
    } else if (plan === "steg") {
      if (clayTuo || clayStego) {
        /* v184/v185：沱江龙/剑龙尾端两对圆润尾刺（左右成对，斜向后上方伸出，根部埋入尾侧）；剑龙更粗圆奶油尾刺 */
        var tuoSpF = [0.62, 0.84];
        var stegSpC = clayStego ? mixHex(hornC, accC, 0.28) : mixHex(accC, hornC, 0.16);
        var stegSpR = clayStego ? 0.082 : 0.070, stegSpH = clayStego ? 0.34 : 0.30;
        for (var tsk = 0; tsk < 2; tsk++) {
          var tsf = tuoSpF[tsk], tsy = 0.02 + 0.16 * tsf * tsf;
          for (var tside = -1; tside <= 1; tside += 2) {
            tp.push({ g: prim.cone(stegSpR - tsk * 0.010, stegSpH - tsk * 0.04, 5), c: stegSpC, p: [tside * (0.11 - tsk * 0.02), tsy + 0.10, -tailLen * tsf], r: [-0.68, 0, tside * -0.85] });
          }
        }
      } else {
      for (var sk = 0; sk < 4; sk++) {
        var sf = 0.32 + sk * 0.17;
        tp.push({ g: prim.cone(0.14 - sk * 0.02, 0.3 - sk * 0.04, 4), c: accC, p: [0, 0.02 + 0.16 * sf * sf + 0.14, -tailLen * sf], s: [0.3, 1, 1] });
      }
      }
    } else if (plan === "ther" || plan === "rapt" || plan === "spin") {
      if (clayTyranno) {
        /* v186：霸王龙长尾沿尾背 4 枚圆润软羽/背鳞（暖赭+奶油交替，不尖） */
        for (var tyt = 0; tyt < 4; tyt++) {
          var tyf = 0.22 + tyt * 0.16;
          var tyc2 = (tyt % 2 ? creamC : mixHex(accC, bodyC, 0.25));
          tp.push({ g: prim.sph(1, 8, 5), c: tyc2, p: [0, 0.02 + 0.16 * tyf * tyf + 0.12, -tailLen * tyf], r: [-0.7, 0, 0], s: [0.055, 0.16 - tyt * 0.012, 0.036] });
        }
      } else if (clayRaptor) {
        /* v185：迅猛龙成年黏土体——长尾沿尾背 5 枚圆润软羽（珊瑚/奶油交替，随尾摆动） */
        for (var rtk = 0; rtk < 5; rtk++) {
          var rtf = 0.24 + rtk * 0.14;
          var rty = 0.02 + 0.16 * rtf * rtf + 0.115;
          tp.push({ g: prim.sph(1, 8, 5), c: (rtk % 2 ? creamC : coralC), p: [0, rty, -tailLen * rtf], r: [-0.75, 0, (rtk % 2 ? 0.14 : -0.14)], s: [0.050, 0.15 - rtk * 0.012, 0.036] });
        }
      } else if (F.spikes || F.feather) {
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
    tailGroup.add(new T.Mesh(merge(tp, clayMergeOpts), modelMat));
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
      if (clayTyranno) {
        /* v186：霸王龙粗壮后肢 + 大圆脚掌 + 三枚圆钝奶油趾甲（不尖） */
        legParts = [
          { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.17, 0.02], s: [0.235, 0.32, 0.28] },
          { g: prim.cyl(0.12, 0.16, 0.40, 9), c: bodyC, p: [0, -0.50, 0.03] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.73, 0.11], s: [0.175, 0.095, 0.29] },
          { g: prim.sph(0.060, 8, 6), c: hornC, p: [0, -0.755, 0.34], s: [0.95, 0.72, 1.15] },
          { g: prim.sph(0.055, 8, 6), c: hornC, p: [0.105, -0.755, 0.295], s: [0.95, 0.72, 1.10] },
          { g: prim.sph(0.055, 8, 6), c: hornC, p: [-0.105, -0.755, 0.295], s: [0.95, 0.72, 1.10] }
        ];
      } else if (clayRaptor || clayPter) {
        /* v185：迅猛龙/翼手龙黏土成年体——圆润脚掌 + 圆钝奶油趾甲（不尖）；迅猛龙加一枚前伸大趾爪 */
        legParts = [
          { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.18, 0.02], s: clayRaptor ? [0.18, 0.28, 0.23] : [0.16, 0.25, 0.21] },
          { g: prim.cyl(clayRaptor ? 0.09 : 0.08, clayRaptor ? 0.125 : 0.115, 0.38, 9), c: bodyC, p: [0, -0.5, 0.03] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.73, 0.11], s: clayRaptor ? [0.155, 0.085, 0.25] : [0.14, 0.08, 0.23] },
          { g: prim.sph(0.055, 8, 6), c: hornC, p: [0, -0.755, 0.30], s: [0.95, 0.72, 1.12] },
          { g: prim.sph(0.050, 8, 6), c: hornC, p: [0.092, -0.755, 0.265], s: [0.95, 0.72, 1.08] },
          { g: prim.sph(0.050, 8, 6), c: hornC, p: [-0.092, -0.755, 0.265], s: [0.95, 0.72, 1.08] }
        ];
      } else if (clayPachy) {
        /* v184：肿头龙圆润短腿 + 圆钝奶油趾甲（草食、不尖） */
        legParts = [
          { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.18, 0.02], s: [0.18, 0.27, 0.23] },
          { g: prim.cyl(0.09, 0.125, 0.38, 9), c: bodyC, p: [0, -0.5, 0.03] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.73, 0.11], s: [0.155, 0.085, 0.25] },
          { g: prim.sph(0.055, 8, 6), c: hornC, p: [0, -0.755, 0.30], s: [0.95, 0.72, 1.12] },
          { g: prim.sph(0.052, 8, 6), c: hornC, p: [0.095, -0.755, 0.265], s: [0.95, 0.72, 1.08] },
          { g: prim.sph(0.052, 8, 6), c: hornC, p: [-0.095, -0.755, 0.265], s: [0.95, 0.72, 1.08] }
        ];
      }
      if (stage >= 3) legParts.push({ g: prim.cyl(0.135, 0.145, 0.07, 10), c: 0x7fe0ff, p: [0, -0.5, 0.03] });
      legGeo = merge(legParts);
      legPos = clayTyranno ? [[0.34, 0.81, -0.10], [-0.34, 0.81, -0.10]] : [[0.3, 0.81, -0.1], [-0.3, 0.81, -0.1]];
    } else {
      var qParts = [
        { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.15, 0], s: [0.18, 0.23, 0.21] },
        { g: prim.cyl(0.12, 0.14, 0.36, 9), c: bodyC, p: [0, -0.45, 0] },
        { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.67, 0.05], s: [0.17, 0.09, 0.23] },
        { g: prim.cone(0.045, 0.12, 5), c: clawC, p: [0, -0.69, 0.28], r: [Math.PI / 2, 0, 0] },
        { g: prim.cone(0.04, 0.11, 5), c: clawC, p: [0.105, -0.69, 0.24], r: [Math.PI / 2, 0, 0.3] },
        { g: prim.cone(0.04, 0.11, 5), c: clawC, p: [-0.105, -0.69, 0.24], r: [Math.PI / 2, 0, -0.3] }
      ];
      if (clayTuo || clayProto || clayTricera || clayStego) {
        /* v184/v185：沱江龙/原角龙/三角龙/剑龙圆润脚掌 + 圆钝奶油趾甲（不尖） */
        qParts = [
          { g: prim.sph(1, 12, 9), c: bodyC, p: [0, -0.15, 0], s: [0.19, 0.23, 0.22] },
          { g: prim.cyl(0.125, 0.145, 0.36, 9), c: bodyC, p: [0, -0.45, 0] },
          { g: prim.sph(1, 10, 7), c: accC, p: [0, -0.67, 0.05], s: [0.18, 0.095, 0.24] },
          { g: prim.sph(0.055, 8, 6), c: hornC, p: [0, -0.69, 0.285], s: [0.95, 0.72, 1.1] },
          { g: prim.sph(0.052, 8, 6), c: hornC, p: [0.11, -0.69, 0.245], s: [0.95, 0.72, 1.06] },
          { g: prim.sph(0.052, 8, 6), c: hornC, p: [-0.11, -0.69, 0.245], s: [0.95, 0.72, 1.06] }
        ];
      }
      if (stage >= 3) qParts.push({ g: prim.cyl(0.14, 0.15, 0.07, 10), c: 0x7fe0ff, p: [0, -0.45, 0] });
      legGeo = merge(qParts);
      legPos = [[0.32, 0.77, 0.44], [-0.32, 0.77, 0.44], [0.32, 0.77, -0.44], [-0.32, 0.77, -0.44]];
    }
    var legs = legPos.map(function (p) {
      var lg = new T.Mesh(legGeo, modelMat);
      lg.position.set(p[0], p[1] * legScale, p[2]);
      lg.scale.y = legScale;
      inner.add(lg);
      return lg;
    });

    /* ---------- 翼龙翅膀（独立拍动；翼展读物种 wing 参数） ---------- */
    var wings = [];
    if (plan === "pter") {
      var wingSpan = clamp(P.wing || 1, 0.78, 1.35);
      if (clayPter || clayPtera) {
        /* v186：翼手龙/无齿翼龙成年黏土翼——翼展加大（无齿翼龙更大，P.wing 1.22 vs 0.86），翼骨从肩侧伸出
           （肱骨→肘→前臂→腕→长翼指 + 第二翼指，z 略前移可见），翼膜为 X-Y 平面宽大圆润翼面（珊瑚→柔粉→奶油渐变），
           左右镜像 DoubleSide，3/4 视角双翼都露出一段；不是细棍翼/纸片/收拢；飞行拍翼沿用 wings 组 */
        var pterWarm = mixHex(accC, bellyC, 0.42);
        var pterCream = mixHex(hornC, bellyC, 0.35);
        var pterChord = clayPtera ? 1.10 : 1.0;
        var wingSpanC = clamp(P.wing || 1, 0.78, 1.35) * (clayPtera ? 1.16 : 1.08);
        var pwg = [];
        pwg.push({ g: prim.sph(1, 10, 8), c: bodyC, p: [0.07, 0.02, 0.0], s: [0.18, 0.16, 0.18] });
        /* 翼骨从肩侧伸出并半埋在翼膜前缘（z 仅略高于膜面，不做裸露细棍）：肱骨→肘→前臂→腕→长翼指 + 第二翼指 */
        addSeg(pwg, 0.08, 0.03, 0.035, 0.42, 0.26, 0.03, 0.065, 0.048, bodyC, 8);
        pwg.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0.42, 0.26, 0.03], s: [0.072, 0.068, 0.072] });
        addSeg(pwg, 0.42, 0.26, 0.03, 0.78, 0.43, 0.03, 0.050, 0.038, bodyC, 8);
        pwg.push({ g: prim.sph(1, 8, 6), c: bodyC, p: [0.78, 0.43, 0.03], s: [0.064, 0.060, 0.064] });
        var pterFingerC = mixHex(bodyC, pterCream, 0.38);
        addSeg(pwg, 0.78, 0.43, 0.03, 1.46, 0.79, 0.02, 0.042, 0.018, pterFingerC, 8);
        addSeg(pwg, 0.78, 0.43, 0.03, 1.04, 0.40, 0.015, 0.032, 0.014, pterFingerC, 7);
        pwg.push({ g: prim.cone(0.040, 0.15, 5), c: pterCream, p: [0.79, 0.49, 0.07], r: [1.15, 0, 0] });
        /* 翼膜：翼根 + 主翼膜 + 中段 + 翼尖 + 下缘后掠膜 + 前缘膜条（同向叠瓦成一片宽大三角翼面，颜色渐变柔和） */
        pwg.push({ g: prim.sph(1, 11, 7), c: mixHex(pterWarm, pterCream, 0.38), p: [0.18, 0.05, -0.01], s: [0.28, 0.26, 0.056], r: [0.06, 0.14, 0.28] });
        pwg.push({ g: prim.sph(1, 14, 9), c: accC, p: [0.48, 0.28, -0.01], s: [0.54, 0.30 * pterChord, 0.058], r: [0.05, 0.12, 0.43] });
        pwg.push({ g: prim.sph(1, 13, 8), c: mixHex(accC, pterWarm, 0.36), p: [0.92, 0.51, -0.01], s: [0.50, 0.24 * pterChord, 0.055], r: [0.06, 0.18, 0.46] });
        pwg.push({ g: prim.sph(1, 11, 7), c: mixHex(accC, pterCream, 0.55), p: [1.27, 0.68, -0.01], s: [0.34, 0.16 * pterChord, 0.050], r: [0.06, 0.24, 0.50] });
        pwg.push({ g: prim.sph(1, 12, 8), c: mixHex(accC, pterWarm, 0.26), p: [0.62, 0.13, -0.03], s: [0.52, 0.20, 0.052], r: [0.12, 0.14, 0.19] });
        pwg.push({ g: prim.sph(1, 11, 7), c: mixHex(accC, pterCream, 0.30), p: [0.95, 0.57, -0.015], s: [0.58, 0.105, 0.050], r: [0.05, 0.16, 0.46] });
        var pterRidgeC = mixHex(accC, hornC, 0.42);
        addSeg(pwg, 0.84, 0.47, 0.050, 1.34, 0.72, 0.040, 0.020, 0.011, pterRidgeC, 6);
        addSeg(pwg, 0.84, 0.47, 0.050, 1.02, 0.45, 0.030, 0.018, 0.011, pterRidgeC, 6);
        addSeg(pwg, 0.84, 0.47, 0.050, 0.92, 0.29, 0.015, 0.018, 0.011, pterRidgeC, 6);
        var wingGeo = merge(pwg, clayMergeOpts);
        var wingMat = modelMat.clone(); wingMat.side = T.DoubleSide; wingMat.__owned = true;
        var wr = new T.Mesh(wingGeo, wingMat), wl = new T.Mesh(wingGeo, wingMat);
        var grpR = new T.Group(); grpR.position.set(0.30, 1.17, 0.10); grpR.scale.setScalar(wingSpanC); grpR.add(wr);
        var grpL = new T.Group(); grpL.position.set(-0.30, 1.17, 0.10); grpL.scale.set(-wingSpanC, wingSpanC, wingSpanC); grpL.add(wl);
        inner.add(grpR); inner.add(grpL);
        wings = [grpL, grpR];
      } else {
        var wingGeo = merge([
          { g: prim.cyl(0.045, 0.065, 0.95, 7), c: bodyC, p: [0.44, 0.12, 0], r: [0, 0, -1.35] },
          { g: prim.sph(1, 10, 6), c: accC, p: [0.5, 0.02, -0.16], s: [0.38, 0.025, 0.28], r: [0.05, 0.25, 0.08] },
          { g: prim.sph(1, 10, 6), c: accC, p: [0.82, 0.1, -0.3], s: [0.27, 0.022, 0.2], r: [0.05, 0.55, 0.16] },
          { g: prim.sph(1, 9, 5), c: bellyC, p: [0.9, 0.18, -0.46], s: [0.18, 0.02, 0.13], r: [0.05, 0.8, 0.22] }
        ], clayMergeOpts);
        var wr = new T.Mesh(wingGeo, modelMat), wl = new T.Mesh(wingGeo, modelMat);
        var grpR = new T.Group(); grpR.position.set(0.34, 1.18, 0.02); grpR.scale.setScalar(wingSpan); grpR.add(wr);
        var grpL = new T.Group(); grpL.position.set(-0.34, 1.18, 0.02); grpL.scale.set(-wingSpan, wingSpan, wingSpan); grpL.add(wl);
        inner.add(grpR); inner.add(grpL);
        wings = [grpL, grpR];
      }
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
    var procDims0 = procDims(inner);
    var finalScale = s * speciesScale;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headMesh, tail: tailGroup, legs: legs,
      wings: wings, plan: plan, scale: finalScale, stage: stage, tired: !!opts.tired,
      phase: (hashStr(plan || "d") % 100) / 17,
      gear: gearInfo, aura: auraMesh,
      _gearSlots: gearSlots, _auraHex: auraHex,
      rigged: { dims: procDims0 }
    };
    /* v183a：甲龙 GLB 仅 479 顶点且贴图头盾/眼球/浮离尖刺不适合黏土；黏土模式保留同一程序化成年体（与大世界/伙伴页一致） */
    /* v184：B 批 5 种黏土模式改用同源程序化体（长吻镰爪/双冠颈伞/背板尾刺/圆顶头/小颈盾），大世界与伙伴页统一；非黏土写实保留 GLB */
    var clayProcBase = clayBSpecies(opts.seed);
    var clayProcOnly = opts.clay && (plan === "anky" || clayProcBase === "baryonyx" || clayProcBase === "dilopho" || clayProcBase === "tuojiang" || clayProcBase === "pachy" || clayProcBase === "proto" || clayProcBase === "tricera" || clayProcBase === "stego" || clayProcBase === "raptor" || clayProcBase === "pterodactyl" || clayProcBase === "tyranno" || clayProcBase === "pteranodon");
    if (stage !== 0 && opts.model !== false && canUseModels() && !clayProcOnly) queueModelUpgrade(root, plan, opts, pal);
    markNoCull(root);
    return root;
  };

  /* ---------- v190：黏土机甲/究极（同源成年黏土体 + 圆角装甲/光翼；roughness .80 metal 0 哑光，不塑料） ---------- */
  function clayStarParts(parts, cx, cy, cz, R, color, depth) {
    depth = depth || R * 0.34;
    parts.push({ g: prim.sph(1, 8, 6), c: color, p: [cx, cy, cz], s: [R * 0.60, R * 0.60, depth] });
    for (var i = 0; i < 5; i++) {
      var a = Math.PI / 2 + i * Math.PI * 2 / 5;
      parts.push({ g: prim.sph(1, 7, 5), c: color, p: [cx + Math.cos(a) * R * 0.58, cy + Math.sin(a) * R * 0.58, cz], s: [R * 0.42, R * 0.28, depth * 0.86], r: [0, 0, a] });
    }
  }
  function clayMechaStyle(sid, plan, pal) {
    var bodyC = pal.body, bellyC = pal.belly, accC = pal.accent;
    return {
      sid: sid, plan: plan,
      isTri: (sid === "tricera"),
      isTyranno: (sid === "tyranno"),
      isStego: (sid === "stego" || plan === "steg"),
      isTuo: (sid === "tuojiang" || plan === "steg"),
      isRaptor: (sid === "raptor" || plan === "rapt"),
      isAnkylo: (sid === "ankylo" || plan === "anky"),
      isPtera: (sid === "pteranodon" || sid === "pterodactyl" || plan === "pter"),
      isBary: (sid === "baryonyx"),
      isDilo: (sid === "dilopho"),
      isPachy: (sid === "pachy"),
      isProto: (sid === "proto"),
      creamC: mixHex(bellyC, 0xffffff, 0.22),
      silverC: mixHex(0xB9C4CA, bodyC, 0.08),
      silverDeep: mixHex(0x8C98A0, bodyC, 0.12),
      goldC: 0xF2C35B, goldHi: 0xFFD36B, goldDeep: mixHex(0xD5A13F, accC, 0.18),
      coralC: mixHex(0xE8784E, accC, 0.22),
      bodyArmorC: mixHex(bodyC, bellyC, 0.22),
      pastelPink: 0xF6B6C9, pastelRose: 0xF29AB5, pastelLilac: 0xDCC4F0, pastelMint: 0xBFE8D1, pastelSky: 0xBCE2F2, pastelCream: 0xFFF0D8, pastelCoral: 0xF5A98D
    };
  }
  function buildClayMecha(plan, opts, pal, s, sp) {
    opts = opts || {};
    var base = G3D.dino(plan, Object.assign({}, opts, { stage: 2, _clayBase: true }));
    if (!base || !base.userData || !base.userData.inner) return base;
    var inner = base.userData.inner;
    var sid = clayBSpecies(opts.seed);
    var st = clayMechaStyle(sid, plan, pal);
    var isTri = st.isTri, isTyranno = st.isTyranno, isStego = st.isStego, isRaptor = st.isRaptor, isAnkylo = st.isAnkylo, isPtera = st.isPtera;
    var isTuo = st.isTuo, isBary = st.isBary, isDilo = st.isDilo, isPachy = st.isPachy, isProto = st.isProto;
    var isStream = isRaptor || isPtera || isBary || isDilo || isPachy || isProto;
    var creamC = st.creamC, silverC = st.silverC, silverDeep = st.silverDeep, goldC = st.goldC, goldDeep = st.goldDeep, coralC = st.coralC, bodyArmorC = st.bodyArmorC;
    var bp = [];
    /* 1) 护颈/护领：奶油+银灰叠层 + 金边（板甲分色） */
    bp.push({ g: prim.cyl(0.37, 0.46, 0.11, 14), c: silverC, p: [0, 1.35, 0.21], r: [0.36, 0, 0] });
    bp.push({ g: prim.cyl(0.32, 0.40, 0.09, 14), c: creamC, p: [0, 1.43, 0.17], r: [0.34, 0, 0] });
    bp.push({ g: prim.torus(0.385, 0.044, 6, 18), c: goldC, p: [0, 1.385, 0.275], r: [Math.PI / 2 - 0.36, 0, 0] });
    for (var gr = -1; gr <= 1; gr += 2) bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [gr * 0.33, 1.385, 0.29] });
    /* 2) 胸甲：中央奶油板 + 两侧银灰板 + 赭绿下甲 + 分缝/铆钉 + 珊瑚金徽章 */
    bp.push({ g: prim.sph(1, 12, 8), c: creamC, p: [0, 1.08, 0.625], s: [0.30, 0.27, 0.125] });
    for (var sx = -1; sx <= 1; sx += 2) {
      bp.push({ g: prim.sph(1, 11, 7), c: silverC, p: [sx * 0.275, 1.12, 0.565], s: [0.19, 0.225, 0.115], r: [0, sx * 0.36, sx * -0.10] });
      bp.push({ g: prim.sph(1, 8, 5), c: bodyArmorC, p: [sx * 0.235, 0.95, 0.52], s: [0.15, 0.12, 0.11], r: [0, sx * 0.3, 0] });
      bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [sx * 0.245, 1.205, 0.67] });
      bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [sx * 0.245, 1.01, 0.67] });
      bp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [sx * 0.335, 1.12, 0.56] });
    }
    bp.push({ g: prim.box(0.44, 0.026, 0.030), c: bodyArmorC, p: [0, 1.17, 0.708] });
    bp.push({ g: prim.box(0.44, 0.026, 0.030), c: bodyArmorC, p: [0, 1.00, 0.708] });
    bp.push({ g: prim.sph(1, 10, 6), c: bodyArmorC, p: [0, 1.27, 0.56], s: [0.36, 0.12, 0.11] });
    bp.push({ g: prim.sph(0.13, 9, 6), c: goldC, p: [0, 1.085, 0.73], s: [1.05, 1.05, 0.36] });
    bp.push({ g: prim.sph(0.07, 8, 6), c: coralC, p: [0, 1.085, 0.765], s: [1, 1, 0.55] });
    /* 3) 叠层圆角肩甲：物种色垫底 + 银灰主甲面 + 奶油上层 + 金铆钉/珊瑚条 + 侧腰甲 */
    for (var ps = -1; ps <= 1; ps += 2) {
      bp.push({ g: prim.sph(1, 11, 7), c: bodyArmorC, p: [ps * 0.62, 1.33, 0.14], s: [0.26, 0.16, 0.29], r: [0, 0, ps * 0.30] });
      bp.push({ g: prim.sph(1, 11, 7), c: silverC, p: [ps * 0.64, 1.41, 0.14], s: [0.22, 0.115, 0.26], r: [0, 0, ps * 0.26] });
      bp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [ps * 0.58, 1.475, 0.14], s: [0.20, 0.105, 0.24], r: [0, 0, ps * 0.24] });
      bp.push({ g: prim.sph(1, 10, 5), c: bodyArmorC, p: [ps * 0.55, 1.535, 0.14], s: [0.14, 0.055, 0.17], r: [0, 0, ps * 0.28] });
      bp.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: [ps * 0.58, 1.575, 0.15] });
      bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [ps * 0.71, 1.40, 0.17] });
      bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [ps * 0.66, 1.28, 0.19] });
      bp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [ps * 0.61, 1.515, 0.15], s: [0.10, 0.032, 0.16], r: [0, 0, ps * 0.26] });
      bp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [ps * 0.54, 1.00, 0.02], s: [0.095, 0.19, 0.25], r: [0, 0, ps * 0.20] });
      bp.push({ g: prim.sph(1, 8, 5), c: bodyArmorC, p: [ps * 0.57, 1.00, 0.02], s: [0.065, 0.15, 0.20], r: [0, 0, ps * 0.20] });
      bp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [ps * 0.60, 1.07, 0.06] });
      bp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [ps * 0.60, 0.93, 0.06] });
    }
    bp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.88, 0.30], s: [0.32, 0.11, 0.15] });
    bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, 0.89, 0.38], s: [0.20, 0.085, 0.10] });
    bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: [0, 0.89, 0.46] });
    /* 4) 背部：分层装甲翼板/推进器；剑龙=背板装甲箍+侧推进器；甲龙=背甲叠板+侧推进器 */
    if (isStego) {
      var stZ = [0.38, 0.12, -0.14, -0.40, -0.65];
      for (var si = 0; si < 5; si++) {
        var sz = stZ[si];
        bp.push({ g: prim.sph(1, 9, 6), c: (si % 2 ? silverC : creamC), p: [0, 1.39, sz], s: [0.13, 0.10, 0.20] });
        bp.push({ g: prim.sph(1, 8, 5), c: bodyArmorC, p: [0, 1.33, sz], s: [0.18, 0.07, 0.24] });
        bp.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [0.12, 1.42, sz] });
        bp.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [-0.12, 1.42, sz] });
        if (si < 4) bp.push({ g: prim.sph(0.034, 7, 5), c: goldC, p: [0, 1.34, (sz + stZ[si + 1]) / 2] });
      }
      for (var sw = -1; sw <= 1; sw += 2) {
        bp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [sw * 0.52, 1.18, -0.28], s: [0.13, 0.17, 0.25], r: [0.2, 0, sw * 0.16] });
        bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [sw * 0.55, 1.27, -0.30], s: [0.11, 0.10, 0.20], r: [0.2, 0, sw * 0.16] });
        bp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [sw * 0.555, 1.31, -0.28] });
        bp.push({ g: prim.cyl(0.08, 0.095, 0.22, 9), c: silverDeep, p: [sw * 0.38, 1.18, -0.52], r: [1.1, 0, sw * 0.2] });
        bp.push({ g: prim.sph(0.06, 8, 6), c: coralC, p: [sw * 0.38, 1.08, -0.62], s: [0.9, 0.9, 0.5] });
      }
    } else if (isAnkylo) {
      var akZ = [0.30, -0.02, -0.34];
      for (var ai = 0; ai < 3; ai++) {
        var az = akZ[ai];
        bp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 1.455, az], s: [0.36, 0.095, 0.23] });
        bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, 1.52, az], s: [0.25, 0.06, 0.16] });
        bp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [0.27, 1.48, az] });
        bp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [-0.27, 1.48, az] });
        bp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, 1.55, az], s: [0.08, 0.03, 0.07] });
      }
      for (var aw = -1; aw <= 1; aw += 2) {
        bp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [aw * 0.54, 1.20, -0.24], s: [0.14, 0.17, 0.26], r: [0.2, 0, aw * 0.14] });
        bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [aw * 0.57, 1.29, -0.27], s: [0.11, 0.10, 0.20], r: [0.2, 0, aw * 0.14] });
        bp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [aw * 0.575, 1.33, -0.25] });
        bp.push({ g: prim.cyl(0.08, 0.095, 0.22, 9), c: silverDeep, p: [aw * 0.42, 1.20, -0.52], r: [1.1, 0, aw * 0.2] });
        bp.push({ g: prim.sph(0.06, 8, 6), c: coralC, p: [aw * 0.42, 1.10, -0.62], s: [0.9, 0.9, 0.5] });
      }
    } else {
      var pk = (isPtera || isBary || isDilo) ? 0.80 : ((isRaptor || isPachy || isProto) ? 0.86 : 1);
      bp.push({ g: prim.sph(1, 10, 7), c: silverC, p: [0, 1.40, -0.46], s: [0.32 * pk, 0.24 * pk, 0.17 * pk] });
      bp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, 1.47, -0.56], s: [0.23 * pk, 0.14 * pk, 0.10 * pk] });
      for (var ws = -1; ws <= 1; ws += 2) {
        if (isPtera) {
          bp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [ws * 0.34, 1.48, -0.48], s: [0.20, 0.10, 0.14], r: [0.28, ws * 0.18, ws * 0.35] });
          bp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [ws * 0.44, 1.62, -0.58], s: [0.22, 0.09, 0.12], r: [0.30, ws * 0.24, ws * 0.62] });
          bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: [ws * 0.58, 1.73, -0.66] });
        } else if (isRaptor) {
          bp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [ws * 0.34, 1.48, -0.47], s: [0.20, 0.10, 0.14], r: [0.28, ws * 0.18, ws * 0.38] });
          bp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [ws * 0.46, 1.64, -0.58], s: [0.26, 0.09, 0.13], r: [0.30, ws * 0.26, ws * 0.68] });
          bp.push({ g: prim.sph(1, 9, 5), c: bodyArmorC, p: [ws * 0.66, 1.80, -0.68], s: [0.20, 0.075, 0.11], r: [0.30, ws * 0.32, ws * 0.86] });
          bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: [ws * 0.83, 1.94, -0.77] });
        } else {
          bp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [ws * 0.38, 1.52, -0.47], s: [0.20, 0.11, 0.14], r: [0.28, ws * 0.18, ws * 0.30] });
          bp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [ws * 0.52, 1.68, -0.57], s: [0.30, 0.115, 0.16], r: [0.30, ws * 0.26, ws * 0.62] });
          bp.push({ g: prim.sph(1, 10, 6), c: (isTri ? silverC : bodyArmorC), p: [ws * 0.78, 1.86, -0.68], s: [0.24, 0.09, 0.13], r: [0.30, ws * 0.32, ws * 0.80] });
          bp.push({ g: prim.sph(0.075, 8, 6), c: goldC, p: [ws * 0.98, 2.02, -0.78], s: [1, 0.85, 0.85] });
          bp.push({ g: prim.sph(0.038, 7, 5), c: goldC, p: [ws * 0.52, 1.77, -0.54] });
        }
        bp.push({ g: prim.cyl(isStream ? 0.075 : 0.09, isStream ? 0.085 : 0.105, isStream ? 0.20 : 0.24, 9), c: silverDeep, p: [ws * (isStream ? 0.20 : 0.23), isStream ? 1.29 : 1.28, -0.58], r: [1.15, 0, ws * 0.12] });
        bp.push({ g: prim.torus(isStream ? 0.08 : 0.095, 0.020, 5, 12), c: goldC, p: [ws * (isStream ? 0.20 : 0.23), isStream ? 1.20 : 1.18, -0.665], r: [Math.PI / 2 - 0.35, 0, 0] });
        bp.push({ g: prim.sph(isStream ? 0.052 : 0.068, 8, 6), c: coralC, p: [ws * (isStream ? 0.20 : 0.23), isStream ? 1.19 : 1.17, -0.67], s: [0.92, 0.92, 0.5] });
      }
    }
    if (isRaptor || isBary) {
      for (var ra = -1; ra <= 1; ra += 2) {
        if (isBary) {
          /* 重爪龙：长臂银灰护臂 + 金环 + 铆钉；保留两段大镰爪外露 */
          bp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [ra * 0.53, 0.92, 0.43], s: [0.105, 0.085, 0.11], r: [0.2, 0, ra * 0.42] });
          bp.push({ g: prim.torus(0.09, 0.024, 5, 12), c: goldC, p: [ra * 0.555, 0.87, 0.445], r: [0.6, 0, ra * 0.5] });
          bp.push({ g: prim.sph(1, 8, 6), c: creamC, p: [ra * 0.61, 0.785, 0.46], s: [0.10, 0.085, 0.10] });
          bp.push({ g: prim.torus(0.085, 0.020, 5, 12), c: goldC, p: [ra * 0.62, 0.76, 0.47], r: [0.3, 0, 0] });
          bp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [ra * 0.57, 0.96, 0.47] });
        } else {
          bp.push({ g: prim.sph(1, 8, 6), c: silverC, p: [ra * 0.62, 0.73, 0.40], s: [0.105, 0.095, 0.115] });
          bp.push({ g: prim.torus(0.085, 0.022, 5, 12), c: goldC, p: [ra * 0.64, 0.66, 0.46], r: [1.1, 0, -ra * 0.3] });
          bp.push({ g: prim.sph(0.03, 7, 5), c: goldC, p: [ra * 0.68, 0.77, 0.43] });
        }
      }
    }
    inner.add(new T.Mesh(merge(bp, { linear: true }), clayArmorMat));

    /* 5) 开面盔壳/护目镜框（不遮大眼双高光；各种保留核心标志） */
    var headMesh = base.userData.head;
    if (headMesh) {
      var hp = [];
      var eyeKA = (isTri || isStego) ? 1.12 : ((isRaptor || isPtera || isTyranno) ? 1.18 : 1);
      var ex = 0.2 * eyeKA, ey = 0.09 + (eyeKA - 1) * 0.03, ez = 0.32 + (eyeKA - 1) * 0.035;
      for (var es = -1; es <= 1; es += 2) {
        hp.push({ g: prim.torus(0.132, 0.028, 6, 18), c: goldC, p: [es * ex * 0.98, ey + 0.005, ez + 0.035] });
        hp.push({ g: prim.torus(0.153, 0.016, 5, 18), c: silverC, p: [es * ex * 0.98, ey + 0.005, ez + 0.027] });
        hp.push({ g: prim.sph(0.044, 7, 5), c: silverC, p: [es * (ex + 0.183), ey + 0.01, ez - 0.01], s: [0.8, 1, 1] });
        hp.push({ g: prim.sph(0.022, 6, 4), c: goldC, p: [es * (ex + 0.212), ey + 0.015, ez + 0.02] });
      }
      if (isTyranno) {
        hp.push({ g: prim.sph(1, 12, 8), c: creamC, p: [0, 0.415, -0.02], s: [0.38, 0.155, 0.40] });
        hp.push({ g: prim.sph(1, 11, 7), c: silverC, p: [0, 0.515, -0.03], s: [0.28, 0.095, 0.34] });
        hp.push({ g: prim.sph(1, 9, 6), c: silverDeep, p: [0, 0.565, -0.07], s: [0.15, 0.075, 0.29] });
        hp.push({ g: prim.sph(1, 8, 5), c: coralC, p: [0, 0.60, -0.04], s: [0.055, 0.05, 0.24] });
        hp.push({ g: prim.sph(1, 10, 5), c: goldC, p: [0, 0.285, 0.255], s: [0.335, 0.05, 0.15] });
        hp.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [0.26, 0.49, 0.12] });
        hp.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [-0.26, 0.49, 0.12] });
        for (var hs3 = -1; hs3 <= 1; hs3 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs3 * 0.395, 0.09, 0.03], s: [0.10, 0.15, 0.17] });
          hp.push({ g: prim.sph(0.05, 7, 5), c: goldC, p: [hs3 * 0.435, 0.13, 0.08] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hs3 * 0.355, 0.02, 0.12], s: [0.065, 0.11, 0.12] });
        }
      } else if (isTri) {
        /* 开面盔壳：奶油+银灰眉甲 + 宽颈盾外缘分段盾甲板（5 片盾瓣，保留扇盾轮廓与中间奶油/绿盾面，不做成同心圆靶） */
        hp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [0, 0.355, 0.10], s: [0.34, 0.115, 0.30] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.44, 0.075], s: [0.235, 0.085, 0.25] });
        hp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [0, 0.50, 0.14], s: [1, 0.7, 1] });
        var rimA = [0.38, 0.94, 1.57, 2.20, 2.76];
        for (var fi = 0; fi < 5; fi++) {
          var fa = rimA[fi], frr = 0.80;
          var fpx = Math.cos(fa) * 0.794 * frr, fpy = 0.09 + Math.sin(fa) * 0.627 * frr;
          var fcol = (fi === 0 || fi === 4) ? silverC : (fi === 2 ? bodyArmorC : creamC);
          hp.push({ g: prim.sph(1, 10, 6), c: fcol, p: [fpx, fpy, -0.192], s: [0.20, 0.225, 0.062], r: [0, 0, fa] });
          /* 盾瓣金边脊 + 单颗金铆钉（读作分段盾甲板，不是圆点靶纹） */
          hp.push({ g: prim.box(0.035, 0.26, 0.035), c: goldC, p: [fpx * 0.88, 0.09 + (fpy - 0.09) * 0.88, -0.195], r: [0, 0, fa] });
          var rvx = Math.cos(fa) * 0.794 * 0.90, rvy = 0.09 + Math.sin(fa) * 0.627 * 0.90;
          hp.push({ g: prim.sph(0.045, 7, 5), c: goldC, p: [rvx, rvy, -0.160] });
          hp.push({ g: prim.sph(0.030, 7, 5), c: goldC, p: [fpx * 0.70, 0.09 + (fpy - 0.09) * 0.70, -0.160] });
        }
        clayStarParts(hp, 0, 0.78, -0.16, 0.10, goldC, 0.032);
        for (var hs2 = -1; hs2 <= 1; hs2 += 2) {
          /* 眉角：银灰+奶油圆角角箍；角锥主体外露，三只角 3/4 都能看到 */
          hp.push({ g: prim.cyl(0.125, 0.145, 0.075, 10), c: silverC, p: [hs2 * 0.212, 0.30, 0.202], r: [-0.42, 0, hs2 * -0.32] });
          hp.push({ g: prim.cyl(0.11, 0.125, 0.05, 10), c: creamC, p: [hs2 * 0.224, 0.335, 0.213], r: [-0.42, 0, hs2 * -0.32] });
          hp.push({ g: prim.torus(0.118, 0.024, 5, 14), c: goldC, p: [hs2 * 0.234, 0.36, 0.222], r: [Math.PI / 2 - 0.42, 0, hs2 * -0.32] });
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs2 * 0.39, 0.07, 0.07], s: [0.10, 0.15, 0.17] });
          hp.push({ g: prim.sph(0.045, 7, 5), c: goldC, p: [hs2 * 0.435, 0.10, 0.12] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hs2 * 0.35, 0.0, 0.15], s: [0.065, 0.11, 0.12] });
        }
        /* 鼻角：银灰角甲 + 奶油角尖 + 金环（放大为独立可见的第三只角，3/4 同见三角） */
        hp.push({ g: prim.cone(0.096, 0.32, 8), c: silverC, p: [0, 0.185, 0.625], r: [0.16, 0, 0] });
        hp.push({ g: prim.cone(0.060, 0.17, 7), c: creamC, p: [0, 0.365, 0.654], r: [0.16, 0, 0] });
        hp.push({ g: prim.sph(0.045, 7, 5), c: goldC, p: [0, 0.445, 0.668], s: [0.9, 1.0, 0.9] });
        hp.push({ g: prim.torus(0.096, 0.028, 5, 14), c: goldC, p: [0, 0.062, 0.600], r: [Math.PI / 2 - 0.16, 0, 0] });
        hp.push({ g: prim.sph(0.085, 8, 6), c: creamC, p: [0, 0.028, 0.588], s: [1.15, 0.62, 1.05] });
      } else if (isBary) {
        /* 重爪龙：长吻/圆钝牙保留，奶油+银灰眉甲、护目镜、颊甲，头顶小低脊不遮长吻 */
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.30, 0.14], s: [0.31, 0.075, 0.23] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.36, 0.10], s: [0.21, 0.06, 0.19] });
        hp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.41, 0.15] });
        hp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, 0.36, 0.24], s: [0.10, 0.03, 0.06] });
        hp.push({ g: prim.torus(0.17, 0.026, 5, 16), c: goldC, p: [0, 0.35, -0.08], r: [Math.PI / 2 - 0.28, 0, 0] });
        for (var hb = -1; hb <= 1; hb += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hb * 0.375, 0.08, 0.02], s: [0.085, 0.13, 0.16] });
          hp.push({ g: prim.sph(0.038, 7, 5), c: goldC, p: [hb * 0.42, 0.10, 0.07] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hb * 0.33, 0.0, 0.14], s: [0.06, 0.09, 0.13] });
        }
      } else if (isDilo) {
        /* 双脊龙：双冠与颈伞保留；轻盔眉甲+护目镜+耳护片+颈盾装甲环边 */
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.29, 0.15], s: [0.30, 0.075, 0.22] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.345, 0.11], s: [0.20, 0.06, 0.18] });
        hp.push({ g: prim.sph(0.048, 8, 6), c: goldC, p: [0, 0.395, 0.16] });
        hp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, 0.345, 0.25], s: [0.10, 0.03, 0.055] });
        for (var hd = -1; hd <= 1; hd += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hd * 0.375, 0.085, 0.02], s: [0.085, 0.13, 0.15] });
          hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [hd * 0.418, 0.11, 0.07] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hd * 0.33, 0.0, 0.14], s: [0.06, 0.09, 0.13] });
        }
        /* 颈伞圆润装甲边：外缘 5 片银/奶油小盾瓣 + 金铆钉（贴扇缘外侧，不遮脸；保留双冠与扇面） */
        for (var df = 0; df < 5; df++) {
          var da = 0.22 + df * (Math.PI - 0.44) / 4;
          var dpx = Math.cos(da) * 0.70, dpy = -0.15 + Math.sin(da) * 0.70;
          hp.push({ g: prim.sph(1, 8, 5), c: (df % 2 ? creamC : silverC), p: [dpx, dpy, -0.440], s: [0.10, 0.09, 0.042], r: [0, 0, da] });
          hp.push({ g: prim.sph(0.030, 7, 5), c: goldC, p: [Math.cos(da) * 0.735, -0.15 + Math.sin(da) * 0.735, -0.394] });
        }
      } else if (isPachy) {
        /* 肿头龙：焦糖大圆顶保留；银灰圆顶护甲 + 奶油金环 + 圆角角状圆甲 + 眉甲/护目镜 */
        hp.push({ g: prim.sph(1, 12, 7), c: silverC, p: [0, 0.50, -0.05], s: [0.295, 0.105, 0.30] });
        hp.push({ g: prim.sph(1, 9, 5), c: creamC, p: [0, 0.57, -0.05], s: [0.17, 0.06, 0.18] });
        hp.push({ g: prim.torus(0.35, 0.036, 6, 20), c: goldC, p: [0, 0.405, -0.04], r: [Math.PI / 2 - 0.06, 0, 0] });
        hp.push({ g: prim.sph(1, 8, 5), c: coralC, p: [0, 0.625, -0.04], s: [0.06, 0.035, 0.15] });
        for (var pk2 = 0; pk2 < 4; pk2++) {
          var pka = 0.55 + pk2 * 1.10;
          hp.push({ g: prim.sph(1, 8, 6), c: (pk2 % 2 ? silverC : creamC), p: [Math.cos(pka) * 0.37, 0.43, -0.03 + Math.sin(pka) * 0.395], s: [0.085, 0.075, 0.085] });
          hp.push({ g: prim.sph(0.03, 6, 5), c: goldC, p: [Math.cos(pka) * 0.405, 0.46, -0.03 + Math.sin(pka) * 0.43] });
        }
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.30, 0.19], s: [0.29, 0.07, 0.20] });
        hp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.36, 0.24] });
        for (var hp3 = -1; hp3 <= 1; hp3 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hp3 * 0.385, 0.09, 0.02], s: [0.085, 0.13, 0.15] });
          hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [hp3 * 0.425, 0.11, 0.07] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hp3 * 0.34, 0.0, 0.14], s: [0.06, 0.09, 0.13] });
        }
      } else if (isProto) {
        /* 原角龙：小圆颈盾分段盾甲（4 片）+ 大喙/小鼻角保留 + 眉甲/护目镜/耳护片 */
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.295, 0.12], s: [0.30, 0.075, 0.22] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.35, 0.09], s: [0.20, 0.058, 0.18] });
        hp.push({ g: prim.sph(0.048, 8, 6), c: goldC, p: [0, 0.40, 0.14] });
        var prA = [0.50, 1.22, 1.92, 2.64];
        for (var pfi = 0; pfi < 4; pfi++) {
          var pfa = prA[pfi], pfr = 0.84;
          var ppx = Math.cos(pfa) * 0.500 * pfr, ppy = 0.05 + Math.sin(pfa) * 0.500 * pfr;
          hp.push({ g: prim.sph(1, 9, 5), c: (pfi === 1 || pfi === 2 ? creamC : silverC), p: [ppx, ppy, -0.268], s: [0.145, 0.16, 0.052], r: [0, 0, pfa] });
          hp.push({ g: prim.box(0.028, 0.18, 0.028), c: goldC, p: [ppx * 0.88, 0.05 + (ppy - 0.05) * 0.88, -0.272], r: [0, 0, pfa] });
          hp.push({ g: prim.sph(0.034, 7, 5), c: goldC, p: [Math.cos(pfa) * 0.5 * 0.92, 0.05 + Math.sin(pfa) * 0.5 * 0.92, -0.238] });
        }
        clayStarParts(hp, 0, 0.50, -0.25, 0.075, goldC, 0.026);
        /* 小鼻角：银灰小角箍不遮角锥 */
        hp.push({ g: prim.torus(0.068, 0.020, 5, 12), c: goldC, p: [0, 0.105, 0.555], r: [Math.PI / 2 - 0.42, 0, 0] });
        hp.push({ g: prim.sph(0.06, 8, 5), c: silverC, p: [0, 0.075, 0.548], s: [1.05, 0.75, 1.0] });
        for (var hp4 = -1; hp4 <= 1; hp4 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hp4 * 0.38, 0.085, 0.02], s: [0.085, 0.13, 0.15] });
          hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [hp4 * 0.42, 0.11, 0.07] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hp4 * 0.335, 0.0, 0.14], s: [0.06, 0.09, 0.13] });
        }
      } else if (isStego) {
        hp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [0, 0.31, 0.09], s: [0.31, 0.10, 0.28] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.385, 0.07], s: [0.20, 0.075, 0.22] });
        hp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.435, 0.12] });
        hp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.21, 0.33, 0.16] });
        hp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [-0.21, 0.33, 0.16] });
        for (var hs6 = -1; hs6 <= 1; hs6 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs6 * 0.38, 0.09, 0.04], s: [0.09, 0.14, 0.16] });
          hp.push({ g: prim.sph(0.042, 7, 5), c: goldC, p: [hs6 * 0.425, 0.12, 0.09] });
        }
      } else if (isRaptor) {
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.33, 0.15], s: [0.29, 0.075, 0.23] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.385, 0.12], s: [0.20, 0.06, 0.19] });
        hp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.43, 0.17] });
        hp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, 0.385, 0.26], s: [0.10, 0.03, 0.07] });
        hp.push({ g: prim.torus(0.175, 0.028, 5, 16), c: goldC, p: [0, 0.375, -0.07], r: [Math.PI / 2 - 0.30, 0, 0] });
        for (var hs7 = -1; hs7 <= 1; hs7 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs7 * 0.385, 0.10, 0.01], s: [0.08, 0.13, 0.15] });
          hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [hs7 * 0.425, 0.125, 0.06] });
          hp.push({ g: prim.sph(1, 8, 5), c: silverDeep, p: [hs7 * 0.37, 0.02, 0.12], s: [0.065, 0.10, 0.16], r: [0, 0, hs7 * 0.4] });
        }
      } else if (isAnkylo) {
        hp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [0, 0.33, 0.08], s: [0.32, 0.10, 0.27] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.405, 0.06], s: [0.21, 0.075, 0.21] });
        hp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.455, 0.11] });
        hp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.22, 0.36, 0.13] });
        hp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [-0.22, 0.36, 0.13] });
        for (var hs8 = -1; hs8 <= 1; hs8 += 2) {
          hp.push({ g: prim.sph(1, 8, 6), c: silverC, p: [hs8 * 0.255, 0.17, -0.01], s: [0.095, 0.075, 0.09] });
          hp.push({ g: prim.sph(0.035, 7, 5), c: goldC, p: [hs8 * 0.30, 0.18, 0.0] });
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs8 * 0.38, 0.10, 0.02], s: [0.09, 0.13, 0.16] });
        }
      } else if (isPtera) {
        hp.push({ g: prim.sph(1, 11, 6), c: creamC, p: [0, 0.30, 0.14], s: [0.30, 0.075, 0.20] });
        hp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0, 0.355, 0.10], s: [0.20, 0.06, 0.17] });
        hp.push({ g: prim.sph(0.048, 8, 6), c: goldC, p: [0, 0.40, 0.15] });
        hp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, 0.36, 0.24], s: [0.10, 0.03, 0.055] });
        for (var hs9 = -1; hs9 <= 1; hs9 += 2) {
          hp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [hs9 * 0.37, 0.08, 0.02], s: [0.085, 0.13, 0.15] });
          hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [hs9 * 0.415, 0.10, 0.07] });
          hp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [hs9 * 0.33, 0.0, 0.14], s: [0.055, 0.085, 0.13] });
        }
      }
      headMesh.add(new T.Mesh(merge(hp, { linear: true }), clayArmorMat));
    }

    /* 6) 尾甲：银灰/奶油/物种色分节环 + 金边 + 物种尾端装甲 */
    var tailGroup = base.userData.tail;
    if (tailGroup) {
      var tailLen = (plan === "anky" ? 1.22 : (sid === "tyranno" ? 1.68 : (sid === "raptor" ? 1.85 : ((sid === "pterodactyl" || sid === "pteranodon") ? 0.85 : 1.35))));
      var tp = [];
      var frs = isStego ? [0.22, 0.42] : [0.28, 0.56, 0.82];
      var ringCols = [silverC, bodyArmorC, creamC];
      for (var ri = 0; ri < frs.length; ri++) {
        var fr = frs[ri], tz = -tailLen * fr, ty = 0.02 + 0.16 * fr * fr, trad = 0.27 - fr * 0.25;
        tp.push({ g: prim.torus(trad + 0.032, ri === 1 ? 0.058 : 0.050, 6, 16), c: ringCols[ri % 3], p: [0, ty, tz] });
        tp.push({ g: prim.torus(trad + 0.048, 0.022, 5, 16), c: goldC, p: [0, ty, tz + 0.02] });
        tp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [trad + 0.03, ty, tz + 0.05] });
        tp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [-(trad + 0.03), ty, tz + 0.05] });
        if (ri < 2) tp.push({ g: prim.sph(1, 8, 5), c: (ri === 0 ? coralC : goldC), p: [0, ty + trad + 0.06, tz], s: [0.075, 0.11, 0.17] });
      }
      if (isAnkylo) {
        tp.push({ g: prim.torus(0.252, 0.038, 6, 18), c: silverC, p: [0, 0.18, -tailLen - 0.06] });
        tp.push({ g: prim.torus(0.267, 0.020, 5, 18), c: goldC, p: [0, 0.18, -tailLen - 0.06] });
        tp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 0.44, -tailLen - 0.06] });
      } else if (isStego) {
        [0.62, 0.84].forEach(function (sf) {
          var sy = 0.02 + 0.16 * sf * sf;
          for (var sd = -1; sd <= 1; sd += 2) {
            tp.push({ g: prim.sph(1, 8, 6), c: silverC, p: [sd * 0.105, sy + 0.075, -tailLen * sf], s: [0.115, 0.115, 0.12] });
            tp.push({ g: prim.sph(0.042, 7, 5), c: goldC, p: [sd * 0.16, sy + 0.075, -tailLen * sf + 0.03] });
          }
        });
      } else {
        tp.push({ g: prim.sph(0.10, 8, 6), c: goldC, p: [0, 0.02 + 0.16 * 0.985 * 0.985, -tailLen * 0.985 - 0.02], s: [1, 0.85, 1] });
      }
      tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayArmorMat));
    }

    /* 7) 圆角护腿靴/膝甲（银灰+奶油+珊瑚条+金扣） */
    var legs = base.userData.legs || [];
    legs.forEach(function (leg) {
      if (!leg) return;
      var lp = [];
      lp.push({ g: prim.cyl(0.15, 0.165, 0.12, 10), c: silverC, p: [0, -0.46, 0.025] });
      lp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, -0.43, 0.11], s: [0.115, 0.085, 0.10] });
      lp.push({ g: prim.torus(0.15, 0.026, 5, 14), c: goldC, p: [0, -0.395, 0.025], r: [Math.PI / 2, 0, 0] });
      lp.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0, -0.69, 0.14], s: [0.185, 0.095, 0.27] });
      lp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [0, -0.625, 0.06], s: [0.16, 0.06, 0.17] });
      lp.push({ g: prim.sph(1, 8, 4), c: coralC, p: [0, -0.598, 0.14], s: [0.10, 0.035, 0.08] });
      lp.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [0, -0.615, 0.165], s: [1.2, 0.6, 1] });
      leg.add(new T.Mesh(merge(lp, { linear: true }), clayArmorMat));
    });

    /* 8) 无齿翼龙：翼前缘圆角装甲骨架 + 肘/腕护片（挂到左右翼组，随翼同步） */
    if (isPtera) {
      var wingsM = base.userData.wings || [];
      wingsM.forEach(function (wg) {
        if (!wg) return;
        var wp = [];
        wp.push({ g: prim.sph(1, 10, 6), c: silverC, p: [0.20, 0.08, 0.03], s: [0.22, 0.16, 0.12], r: [0, 0, 0.35] });
        wp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0.22, 0.13, 0.04], s: [0.15, 0.09, 0.10], r: [0, 0, 0.35] });
        wp.push({ g: prim.sph(1, 9, 6), c: silverC, p: [0.42, 0.27, 0.035], s: [0.12, 0.12, 0.10] });
        wp.push({ g: prim.torus(0.095, 0.022, 5, 14), c: goldC, p: [0.42, 0.27, 0.06] });
        wp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0.78, 0.44, 0.04], s: [0.17, 0.09, 0.085], r: [0, 0, 0.45] });
        wp.push({ g: prim.sph(1, 8, 5), c: silverDeep, p: [0.62, 0.35, 0.035], s: [0.16, 0.055, 0.055], r: [0, 0, 0.42] });
        wp.push({ g: prim.sph(1, 8, 5), c: silverC, p: [1.00, 0.58, 0.03], s: [0.16, 0.045, 0.05], r: [0, 0, 0.42] });
        wp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [1.43, 0.79, 0.02] });
        wp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [0.20, 0.13, 0.14] });
        wp.push({ g: prim.sph(0.032, 7, 5), c: goldC, p: [0.78, 0.46, 0.12] });
        wg.add(new T.Mesh(merge(wp, { linear: true }), clayArmorMat));
      });
    }

    base.userData.stage = 3;
    base.userData.armorMatRoughness = 0.80;
    base.userData.clayMecha = true;
    markNoCull(base);
    return base;
  }
  function buildClayUltimate(plan, opts, pal, s, sp) {
    opts = opts || {};
    var base = G3D.dino(plan, Object.assign({}, opts, { stage: 2, _clayBase: true }));
    if (!base || !base.userData || !base.userData.inner) return base;
    var inner = base.userData.inner;
    var sid = clayBSpecies(opts.seed);
    var st = clayMechaStyle(sid, plan, pal);
    var isTri = st.isTri, creamC = st.creamC, goldC = st.goldC, goldHi = 0xFFD36B, pastelPink = st.pastelPink, pastelRose = st.pastelRose, pastelLilac = st.pastelLilac, pastelMint = st.pastelMint, pastelSky = st.pastelSky, pastelCream = st.pastelCream, pastelCoral = st.pastelCoral;
    if (sid === "stego" || sid === "raptor" || sid === "ankylo" || sid === "pteranodon" || sid === "pterodactyl" || sid === "tuojiang" || sid === "baryonyx" || sid === "dilopho" || sid === "pachy" || sid === "proto") return buildClayUltimateOther(base, sid, plan, opts, pal, st);
    var bp = [], aura = [];
    /* 光翼：大而圆润的粉彩羽瓣（哑光黏土主体）+ 更外一层半透明低亮柔光 */
    var lobes = isTri ? [
      { c: pastelMint, c2: pastelCream, p: [0.70, 1.98, -0.44], s: [0.54, 0.15, 0.17], r: [0.22, 0.28, 0.98] },
      { c: pastelCream, c2: pastelRose, p: [0.84, 1.68, -0.46], s: [0.66, 0.17, 0.18], r: [0.24, 0.32, 0.56] },
      { c: pastelSky, c2: pastelLilac, p: [0.80, 1.38, -0.48], s: [0.58, 0.16, 0.17], r: [0.28, 0.36, 0.18] }
    ] : [
      { c: pastelCream, c2: pastelLilac, p: [0.58, 1.94, -0.52], s: [0.56, 0.17, 0.19], r: [0.26, 0.22, 0.96] },
      { c: pastelPink, c2: pastelCream, p: [0.70, 1.68, -0.54], s: [0.62, 0.17, 0.19], r: [0.24, 0.26, 0.56] },
      { c: pastelLilac, c2: pastelRose, p: [0.56, 1.44, -0.56], s: [0.46, 0.15, 0.17], r: [0.28, 0.30, 0.20] }
    ];
    for (var ws = -1; ws <= 1; ws += 2) {
      lobes.forEach(function (L) {
        var cr = Math.cos(L.r[2]), sr = Math.sin(L.r[2]);
        bp.push({ g: prim.sph(1, 12, 8), c: L.c, p: [ws * L.p[0], L.p[1], L.p[2]], s: L.s, r: [L.r[0], ws * L.r[1], ws * L.r[2]] });
        bp.push({ g: prim.sph(1, 10, 6), c: L.c2, p: [ws * (L.p[0] + cr * L.s[0] * 0.42), L.p[1] + sr * L.s[0] * 0.42, L.p[2] + 0.03], s: [L.s[0] * 0.58, L.s[1] * 0.60, L.s[2] * 0.72], r: [L.r[0], ws * L.r[1], ws * L.r[2]] });
        bp.push({ g: prim.sph(0.088, 8, 6), c: goldC, p: [ws * (L.p[0] + cr * L.s[0] * 0.86), L.p[1] + sr * L.s[0] * 0.86, L.p[2] - 0.01], s: [1, 0.9, 0.82] });
        var auraC = isTri ? (L === lobes[0] ? pastelMint : (L === lobes[1] ? pastelSky : pastelLilac)) : (L === lobes[0] ? pastelPink : (L === lobes[1] ? pastelLilac : pastelCoral));
        aura.push({ g: prim.sph(1, 10, 6), c: auraC, p: [ws * (L.p[0] * 1.06), L.p[1] + 0.02, L.p[2] - 0.14], s: [L.s[0] * 1.22, L.s[1] * 1.42, 0.09], r: [L.r[0], ws * L.r[1], ws * L.r[2]] });
      });
    }
    /* 翼根金胸针 + 背心粉彩星 */
    bp.push({ g: prim.sph(0.15, 9, 7), c: goldC, p: [0, 1.46, -0.48], s: [1.2, 0.85, 0.55] });
    clayStarParts(bp, 0, 1.46, -0.57, 0.20, goldHi, 0.055);
    /* 胸前星徽（金 + 粉心） */
    clayStarParts(bp, 0, 1.10, 0.735, 0.18, goldC, 0.036);
    bp.push({ g: prim.sph(0.065, 8, 6), c: pastelRose, p: [0, 1.10, 0.768], s: [1, 1, 0.58] });
    /* 飘带（两条长圆软带，自肩背垂向两侧；粉彩+金尾） */
    for (var rs = -1; rs <= 1; rs += 2) {
      var rc = isTri ? pastelLilac : pastelPink;
      var rc2 = isTri ? pastelSky : pastelCoral;
      bp.push({ g: prim.sph(1, 10, 6), c: rc, p: [rs * 0.58, 1.26, -0.72], s: [0.58, 0.085, 0.10], r: [0.12, rs * 0.42, -rs * 0.48] });
      bp.push({ g: prim.sph(1, 9, 5), c: rc2, p: [rs * 0.96, 0.93, -0.98], s: [0.42, 0.075, 0.09], r: [0.16, rs * 0.52, -rs * 0.84] });
      bp.push({ g: prim.sph(0.075, 8, 6), c: goldC, p: [rs * 1.19, 0.67, -1.13], s: [1, 0.9, 0.8] });
    }
    /* 粉彩披肩（绕颈软环 + 金铃/星扣） */
    bp.push({ g: prim.torus(0.43, 0.070, 6, 18), c: isTri ? pastelLilac : pastelSky, p: [0, 1.37, 0.24], r: [Math.PI / 2 - 0.35, 0, 0] });
    bp.push({ g: prim.torus(0.44, 0.032, 5, 18), c: goldC, p: [0, 1.355, 0.255], r: [Math.PI / 2 - 0.35, 0, 0] });
    clayStarParts(bp, 0, 1.285, 0.585, 0.105, goldHi, 0.032);
    /* 腰带粉彩软结 + 金环 */
    bp.push({ g: prim.torus(0.47, 0.052, 6, 18), c: isTri ? pastelPink : pastelLilac, p: [0, 0.98, 0.0], r: [Math.PI / 2, 0, 0], s: [1.0, 1.0, 1.30] });
    bp.push({ g: prim.sph(0.085, 8, 6), c: goldC, p: [0, 0.99, 0.56], s: [1.15, 1, 0.6] });
    /* 周围柔光星点（少量，低亮 Basic，柔光不刺眼） */
    var sparkPts = [[0.96, 2.32, -0.52, pastelCream], [-0.92, 2.36, -0.50, pastelCream], [0.42, 2.62, -0.38, goldHi], [-0.44, 2.58, -0.36, goldHi], [1.26, 1.02, -0.82, st.isTri ? pastelMint : pastelPink], [-1.24, 1.05, -0.80, st.isTri ? pastelMint : pastelPink]];
    sparkPts.forEach(function (sp) {
      aura.push({ g: prim.oct(0.085), c: sp[3], p: [sp[0], sp[1], sp[2]], s: [1, 1.25, 0.7] });
      bp.push({ g: prim.sph(0.042, 6, 5), c: sp[3], p: [sp[0], sp[1], sp[2]] });
    });
    inner.add(new T.Mesh(merge(bp, { linear: true }), clayMat));
    inner.add(new T.Mesh(merge(aura, { linear: true }), clayAuraMat));

    /* 头饰：星冠 + 金环光晕/颈盾光轮（开面，不遮大眼） */
    var headMesh = base.userData.head;
    if (headMesh) {
      var hp = [], ha = [];
      if (isTri) {
        /* 星冠在宽颈盾上方；金色光轮绕颈盾外缘（位于颈盾背后），保留三只角与颈盾圆心 */
        clayStarParts(hp, 0, 0.80, 0.04, 0.22, goldC, 0.045);
        hp.push({ g: prim.sph(0.065, 8, 6), c: pastelRose, p: [0, 0.80, 0.10], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.38, 0.64, 0.00, 0.125, pastelSky, 0.035);
        clayStarParts(hp, -0.38, 0.64, 0.00, 0.125, pastelRose, 0.035);
        hp.push({ g: prim.sph(0.055, 7, 5), c: goldHi, p: [0.58, 0.42, -0.04] });
        hp.push({ g: prim.sph(0.055, 7, 5), c: goldHi, p: [-0.58, 0.42, -0.04] });
        hp.push({ g: prim.torus(0.80, 0.040, 6, 22), c: goldC, p: [0, 0.09, -0.44], s: [1.22, 1.0, 1.0] });
        ha.push({ g: prim.torus(0.885, 0.055, 6, 22), c: pastelMint, p: [0, 0.09, -0.48], s: [1.20, 1.0, 1.0] });
        ha.push({ g: prim.torus(0.93, 0.028, 5, 22), c: pastelCream, p: [0, 0.09, -0.50], s: [1.18, 1.0, 1.0] });
        /* 小角冠金珠（不遮角尖） */
        for (var ts2 = -1; ts2 <= 1; ts2 += 2) hp.push({ g: prim.sph(0.042, 6, 5), c: goldC, p: [ts2 * 0.36, 0.56, 0.20] });
      } else {
        /* 霸王龙：金色星冠 + 头顶柔光圆环 */
        clayStarParts(hp, 0, 0.56, 0.20, 0.22, goldC, 0.045);
        hp.push({ g: prim.sph(0.062, 8, 6), c: pastelRose, p: [0, 0.56, 0.26], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.32, 0.44, 0.10, 0.115, pastelLilac, 0.033);
        clayStarParts(hp, -0.32, 0.44, 0.10, 0.115, pastelPink, 0.033);
        hp.push({ g: prim.torus(0.31, 0.040, 5, 18), c: goldC, p: [0, 0.31, 0.18], r: [0.35, 0, 0], s: [1.05, 1.0, 0.85] });
        hp.push({ g: prim.torus(0.43, 0.040, 6, 22), c: goldHi, p: [0, 0.86, -0.08], r: [0.22, 0, 0] });
        ha.push({ g: prim.torus(0.49, 0.060, 6, 22), c: pastelCream, p: [0, 0.86, -0.11], r: [0.22, 0, 0] });
        ha.push({ g: prim.torus(0.54, 0.030, 5, 22), c: pastelPink, p: [0, 0.86, -0.13], r: [0.22, 0, 0] });
        for (var hc = -1; hc <= 1; hc += 2) hp.push({ g: prim.sph(0.055, 7, 5), c: goldC, p: [hc * 0.30, 0.36, 0.21] });
      }
      headMesh.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
      headMesh.add(new T.Mesh(merge(ha, { linear: true }), clayAuraMat));
    }

    /* 尾巴：粉彩软环 + 金尾星 */
    var tailGroup = base.userData.tail;
    if (tailGroup) {
      var tailLen = (plan === "anky" ? 1.22 : (sid === "tyranno" ? 1.68 : (sid === "raptor" ? 1.85 : ((sid === "pterodactyl" || sid === "pteranodon") ? 0.85 : 1.35))));
      var tp = [], ta = [];
      [0.34, 0.66].forEach(function (fr, idx) {
        var z = -tailLen * fr, y = 0.02 + 0.16 * fr * fr, rad = 0.27 - fr * 0.25;
        tp.push({ g: prim.torus(rad + 0.035, idx === 0 ? 0.060 : 0.050, 6, 16), c: idx === 0 ? (isTri ? pastelMint : pastelPink) : pastelCream, p: [0, y, z] });
        tp.push({ g: prim.torus(rad + 0.05, 0.024, 5, 16), c: goldC, p: [0, y, z + 0.02] });
        if (idx === 0) ta.push({ g: prim.torus(rad + 0.075, 0.035, 5, 16), c: pastelCream, p: [0, y, z + 0.02] });
      });
      var yTip = 0.02 + 0.16 * 0.985 * 0.985;
      clayStarParts(tp, 0, yTip + 0.12, -tailLen - 0.03, 0.14, goldC, 0.04);
      ta.push({ g: prim.sph(0.13, 8, 6), c: pastelCream, p: [0, yTip + 0.12, -tailLen - 0.04], s: [1, 1, 0.35] });
      tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
      tailGroup.add(new T.Mesh(merge(ta, { linear: true }), clayAuraMat));
    }
    base.userData.stage = 4;
    base.userData.clayUltimate = true;
    markNoCull(base);
    return base;
  }

  /* v190b：其余 4 种黏土究极——按物种换元素（金绿星叶/金橙羽翼风环/暖金蓝圆盾堡垒/天青云翼星环），仍哑光粉彩低亮柔光 */
  function buildClayUltimateOther(base, sid, plan, opts, pal, st) {
    var inner = base.userData.inner;
    var goldC = st.goldC, goldHi = st.goldHi, creamC = st.creamC, coralC = st.coralC;
    var isStego = sid === "stego", isRaptor = sid === "raptor", isAnkylo = sid === "ankylo", isPtera = sid === "pteranodon";
    var isTuo = sid === "tuojiang", isPtero = sid === "pterodactyl", isBary = sid === "baryonyx", isDilo = sid === "dilopho", isPachy = sid === "pachy", isProto = sid === "proto";
    var cA, cB, cC, auA, auB, rib1, rib2, gem;
    if (isStego) { cA = 0x9CCB7E; cB = 0xE6C55A; cC = 0xF7E4B0; auA = 0xBFE6A8; auB = 0xFFE2A0; rib1 = 0xB5D88E; rib2 = 0xF2C35B; gem = 0xF29AB5; }
    else if (isRaptor) { cA = 0xF2A64A; cB = 0xFFD36B; cC = 0xF8C9A0; auA = 0xFFD9A0; auB = 0xBFEFF2; rib1 = 0xF6B24E; rib2 = 0xF7E0B8; gem = 0xF6A98D; }
    else if (isAnkylo) { cA = 0x8FCBE8; cB = 0xF2C35B; cC = 0xFFF0D8; auA = 0xBFE4F4; auB = 0xFFE3A0; rib1 = 0x9FD4EE; rib2 = 0xF5D27A; gem = 0xF6A98D; }
    else if (isPtera) { cA = 0x8FD8F0; cB = 0xF2C35B; cC = 0xF7E7C8; auA = 0xBFEAF8; auB = 0xFFF0C8; rib1 = 0x9FDFF2; rib2 = 0xF5D9A0; gem = 0xF6A98D; }
    else if (isTuo) { cA = 0xE8B54E; cB = 0xF29A4E; cC = 0xE4663A; auA = 0xFFD9A0; auB = 0xFFB37A; rib1 = 0xE8B54E; rib2 = 0xF2C35B; gem = 0xF2A35A; }
    else if (isPtero) { cA = 0x8FD8F0; cB = 0xF2C35B; cC = 0xFFF0D8; auA = 0xBFEAF8; auB = 0xFFE0A0; rib1 = 0x9FDFF2; rib2 = 0xF5D27A; gem = 0xF6A98D; }
    else if (isBary) { cA = 0x7FD0D4; cB = 0xF2C35B; cC = 0xD6F0EA; auA = 0xA8E4E4; auB = 0xFFE3A0; rib1 = 0x8AD8DC; rib2 = 0xF5D27A; gem = 0xF6A98D; }
    else if (isDilo) { cA = 0xF7D06A; cB = 0xF58E7A; cC = 0xD8E89A; auA = 0xFFE6A0; auB = 0xF8B8A0; rib1 = 0xF7D06A; rib2 = 0xF59A84; gem = 0xF59A84; }
    else if (isPachy) { cA = 0xF2B65A; cB = 0xFFE0A0; cC = 0xD98E5A; auA = 0xFFE0A0; auB = 0xE8B070; rib1 = 0xF2B65A; rib2 = 0xF5D27A; gem = 0xF6A98D; }
    else if (isProto) { cA = 0xFFF0D8; cB = 0xF6A78A; cC = 0xF2C35B; auA = 0xFFE6C0; auB = 0xF8B8A0; rib1 = 0xFFF0D8; rib2 = 0xF5C27A; gem = 0xF6A28A; }
    else { cA = 0xF2C35B; cB = 0xFFE0A0; cC = 0xFFF0D8; auA = 0xFFE6B0; auB = 0xF8C8A0; rib1 = 0xF2C35B; rib2 = 0xFFF0D8; gem = 0xF6A98D; }
    var bp = [], aura = [], hp = [], ha = [], tp = [], ta = [];
    var headMesh = base.userData.head, tailGroup = base.userData.tail;
    var tailLen = (plan === "anky" ? 1.22 : (sid === "raptor" ? 1.85 : (sid === "pteranodon" ? 0.85 : 1.35)));
    /* 通用：胸前星徽 + 粉彩披肩 + 腰带星扣 */
    clayStarParts(bp, 0, 1.10, 0.735, 0.18, goldC, 0.036);
    bp.push({ g: prim.sph(0.065, 8, 6), c: gem, p: [0, 1.10, 0.768], s: [1, 1, 0.58] });
    bp.push({ g: prim.torus(0.43, 0.068, 6, 18), c: rib1, p: [0, 1.37, 0.24], r: [Math.PI / 2 - 0.35, 0, 0] });
    bp.push({ g: prim.torus(0.44, 0.030, 5, 18), c: goldC, p: [0, 1.355, 0.255], r: [Math.PI / 2 - 0.35, 0, 0] });
    clayStarParts(bp, 0, 1.285, 0.585, 0.105, goldHi, 0.032);
    bp.push({ g: prim.torus(0.47, 0.050, 6, 18), c: rib2, p: [0, 0.98, 0.0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.30] });
    bp.push({ g: prim.sph(0.085, 8, 6), c: goldC, p: [0, 0.99, 0.56], s: [1.15, 1, 0.6] });

    function lobe(ws, p, sz, rot, c, c2, ac, withAura) {
      var rz = rot[2], ry = ws * rot[1], rx = rot[0];
      var cr = Math.cos(rz), sr = Math.sin(rz);
      bp.push({ g: prim.sph(1, 12, 8), c: c, p: [ws * p[0], p[1], p[2]], s: sz, r: [rx, ry, rz] });
      bp.push({ g: prim.sph(1, 10, 6), c: c2, p: [ws * (p[0] + cr * sz[0] * 0.40), p[1] + sr * sz[0] * 0.40, p[2] + 0.025], s: [sz[0] * 0.58, sz[1] * 0.60, sz[2] * 0.72], r: [rx, ry, rz] });
      if (withAura) {
        aura.push({ g: prim.sph(1, 10, 6), c: ac, p: [ws * p[0] * 1.05, p[1] + 0.02, p[2] - 0.12], s: [sz[0] * 1.24, sz[1] * 1.40, 0.085], r: [rx, ry, rz] });
        aura.push({ g: prim.sph(1, 9, 5), c: ac, p: [ws * (p[0] + cr * sz[0] * 0.5), p[1] + sr * sz[0] * 0.5 + 0.02, p[2] - 0.10], s: [sz[0] * 0.78, sz[1] * 1.05, 0.07], r: [rx, ry, rz] });
      }
      return [ws * (p[0] + cr * sz[0] * 0.86), p[1] + sr * sz[0] * 0.86, p[2] - 0.015];
    }

    if (isStego) {
      /* 剑龙：背板星叶光化 + 暖金绿光轮 + 叶形翼，金绿配色 */
      var plZ = [0.38, 0.12, -0.14, -0.40, -0.65], plH = [0.33, 0.42, 0.47, 0.42, 0.31], plD = [0.10, 0.12, 0.13, 0.12, 0.10];
      for (var pi = 0; pi < 5; pi++) {
        bp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 1.47 + plH[pi] + 0.02, plZ[pi]] });
        bp.push({ g: prim.sph(1, 9, 6), c: (pi % 2 ? goldHi : cA), p: [0, 1.47 + plH[pi] + 0.08, plZ[pi]], s: [0.075, 0.12, 0.075] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.115, 1.47 + plH[pi] * 0.45, plZ[pi]] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [-0.115, 1.47 + plH[pi] * 0.45, plZ[pi]] });
        aura.push({ g: prim.sph(1, 10, 6), c: (pi % 2 ? auB : auA), p: [0, 1.47, plZ[pi]], s: [0.10, plH[pi] * 1.18, plD[pi] * 1.65] });
      }
      for (var sw = -1; sw <= 1; sw += 2) {
        var stip1 = lobe(sw, [0.70, 1.90, -0.44], [0.58, 0.17, 0.17], [0.24, 0.30, 0.80], cA, cB, auA, true);
        bp.push({ g: prim.sph(0.075, 8, 6), c: goldC, p: stip1 });
        var stip2 = lobe(sw, [0.82, 1.56, -0.48], [0.62, 0.18, 0.18], [0.26, 0.34, 0.38], cB, cC, auB, true);
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: stip2 });
        var stip3 = lobe(sw, [0.60, 1.30, -0.50], [0.44, 0.15, 0.16], [0.30, 0.38, 0.10], cA, goldHi, auA, true);
        bp.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: stip3 });
      }
      bp.push({ g: prim.torus(0.98, 0.048, 6, 24), c: goldC, p: [0, 1.64, -0.66], r: [0.08, 0, 0] });
      bp.push({ g: prim.torus(0.90, 0.028, 5, 24), c: goldHi, p: [0, 1.64, -0.64], r: [0.08, 0, 0] });
      aura.push({ g: prim.torus(1.07, 0.068, 6, 24), c: auB, p: [0, 1.64, -0.70], r: [0.08, 0, 0] });
      clayStarParts(bp, 0, 2.60, -0.58, 0.14, goldHi, 0.035);
      for (var sg = -1; sg <= 1; sg += 2) {
        bp.push({ g: prim.sph(0.09, 8, 6), c: goldC, p: [sg * 0.94, 1.72, -0.56], s: [1, 1, 0.6] });
        bp.push({ g: prim.sph(0.05, 7, 5), c: cA, p: [sg * 0.94, 1.72, -0.52] });
        clayStarParts(bp, sg * 0.68, 2.34, -0.58, 0.085, cB, 0.028);
      }
      for (var sr = -1; sr <= 1; sr += 2) {
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [sr * 0.58, 1.26, -0.72], s: [0.56, 0.085, 0.10], r: [0.12, sr * 0.42, -sr * 0.46] });
        bp.push({ g: prim.sph(1, 9, 5), c: goldHi, p: [sr * 0.94, 0.95, -0.98], s: [0.40, 0.075, 0.09], r: [0.16, sr * 0.52, -sr * 0.82] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [sr * 1.16, 0.70, -1.12], s: [1, 0.9, 0.8] });
      }
      clayStarParts(hp, 0, 0.58, 0.16, 0.20, goldC, 0.04);
      hp.push({ g: prim.sph(0.06, 8, 6), c: cA, p: [0, 0.58, 0.21], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.30, 0.44, 0.10, 0.11, cA, 0.033);
      clayStarParts(hp, -0.30, 0.44, 0.10, 0.11, goldHi, 0.033);
      hp.push({ g: prim.torus(0.38, 0.036, 5, 20), c: goldC, p: [0, 0.72, -0.20], r: [0.20, 0, 0] });
      ha.push({ g: prim.torus(0.44, 0.050, 6, 20), c: auB, p: [0, 0.72, -0.23], r: [0.20, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.05], s: [0.18, 0.18, 0.06] });
    } else if (isRaptor) {
      /* 迅猛龙：羽毛光翼 + 速度飘带 + 风环，金橙奶油配色；保留羽冠/镰爪 */
      for (var rw = -1; rw <= 1; rw += 2) {
        var rt1 = lobe(rw, [0.44, 1.94, -0.46], [0.52, 0.095, 0.11], [0.24, 0.20, 1.06], cB, cC, auA, true);
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: rt1 });
        var rt2 = lobe(rw, [0.60, 1.82, -0.50], [0.62, 0.10, 0.12], [0.24, 0.24, 0.84], cC, cA, auB, true);
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: rt2 });
        var rt3 = lobe(rw, [0.70, 1.60, -0.52], [0.66, 0.10, 0.12], [0.26, 0.28, 0.60], cA, cC, auA, true);
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: rt3 });
        var rt4 = lobe(rw, [0.64, 1.38, -0.54], [0.52, 0.09, 0.11], [0.28, 0.32, 0.34], rib1, cB, auB, true);
        bp.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: rt4 });
        /* 速度飘带（三条细长后掠） */
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [rw * 0.48, 1.34, -0.80], s: [0.68, 0.07, 0.085], r: [0.10, rw * 0.36, -rw * 0.12] });
        bp.push({ g: prim.sph(1, 9, 5), c: creamC, p: [rw * 0.68, 1.16, -1.16], s: [0.54, 0.06, 0.075], r: [0.12, rw * 0.42, -rw * 0.18] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [rw * 0.87, 1.04, -1.40] });
        aura.push({ g: prim.sph(1, 10, 5), c: auB, p: [rw * 0.68, 1.26, -0.98], s: [0.66, 0.075, 0.07], r: [0.10, rw * 0.40, -rw * 0.14] });
      }
      bp.push({ g: prim.sph(1, 10, 6), c: rib2, p: [0, 1.26, -0.88], s: [0.62, 0.065, 0.08], r: [0.08, 0, 0] });
      bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [0, 1.22, -1.42] });
      /* 风环（低亮 Basic 半透明环） */
      aura.push({ g: prim.torus(0.60, 0.045, 6, 22), c: auB, p: [0, 1.14, 0.02], r: [Math.PI / 2 - 0.22, 0, 0] });
      aura.push({ g: prim.torus(0.76, 0.045, 6, 22), c: auA, p: [0, 1.28, -0.22], r: [Math.PI / 2 - 0.32, 0, 0] });
      aura.push({ g: prim.torus(0.88, 0.036, 5, 22), c: auB, p: [0, 1.20, -0.42], r: [Math.PI / 2 - 0.40, 0, 0] });
      clayStarParts(hp, 0, 0.43, 0.19, 0.16, goldC, 0.036);
      hp.push({ g: prim.sph(0.05, 8, 6), c: cA, p: [0, 0.43, 0.23], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.27, 0.35, 0.11, 0.09, goldHi, 0.03);
      clayStarParts(hp, -0.27, 0.35, 0.11, 0.09, cA, 0.03);
      hp.push({ g: prim.torus(0.32, 0.036, 5, 20), c: goldC, p: [0, 0.64, -0.27], r: [0.22, 0, 0] });
      ha.push({ g: prim.torus(0.38, 0.050, 6, 20), c: auA, p: [0, 0.64, -0.30], r: [0.22, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auB, p: [0, 0.20, -tailLen - 0.06], s: [0.20, 0.20, 0.06] });
    } else if (isAnkylo) {
      /* 甲龙：圆盾光轮 + 堡垒星冠 + 暖金蓝，保留背甲与尾锤 */
      bp.push({ g: prim.torus(0.92, 0.058, 6, 24), c: goldC, p: [0, 1.55, -0.72] });
      bp.push({ g: prim.torus(0.80, 0.050, 6, 24), c: cA, p: [0, 1.55, -0.74] });
      bp.push({ g: prim.torus(0.56, 0.032, 5, 24), c: goldHi, p: [0, 1.55, -0.70] });
      aura.push({ g: prim.torus(1.05, 0.070, 6, 24), c: auA, p: [0, 1.55, -0.78] });
      aura.push({ g: prim.torus(0.72, 0.060, 6, 24), c: auB, p: [0, 1.55, -0.80] });
      for (var ak = 0; ak < 4; ak++) {
        var aka = ak * Math.PI / 2 + 0.16;
        clayStarParts(bp, Math.cos(aka) * 0.92, 1.55 + Math.sin(aka) * 0.92, -0.66, 0.11, (ak % 2 ? cA : goldHi), 0.034);
      }
      var akZ = [0.30, -0.02, -0.34];
      for (var ai = 0; ai < 3; ai++) {
        bp.push({ g: prim.sph(1, 10, 6), c: cA, p: [0, 1.47, akZ[ai]], s: [0.34, 0.085, 0.22] });
        bp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, 1.525, akZ[ai]], s: [0.22, 0.055, 0.14] });
        bp.push({ g: prim.sph(0.045, 7, 5), c: goldC, p: [0, 1.555, akZ[ai]] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.25, 1.50, akZ[ai]] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [-0.25, 1.50, akZ[ai]] });
      }
      for (var aw = -1; aw <= 1; aw += 2) {
        /* 侧圆盾（蓝盾面+金环+奶油内环+金心） */
        bp.push({ g: prim.sph(1, 14, 8), c: cA, p: [aw * 0.76, 1.20, -0.12], s: [0.075, 0.34, 0.34] });
        bp.push({ g: prim.torus(0.34, 0.055, 6, 20), c: goldC, p: [aw * 0.79, 1.20, -0.12], r: [0, Math.PI / 2, 0] });
        bp.push({ g: prim.torus(0.25, 0.030, 5, 18), c: creamC, p: [aw * 0.805, 1.20, -0.12], r: [0, Math.PI / 2, 0] });
        bp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [aw * 0.82, 1.20, -0.12], s: [0.035, 0.18, 0.18] });
        bp.push({ g: prim.sph(1, 9, 6), c: goldHi, p: [aw * 0.845, 1.20, -0.12], s: [0.03, 0.085, 0.085] });
        aura.push({ g: prim.torus(0.46, 0.05, 6, 20), c: auA, p: [aw * 0.82, 1.20, -0.12], r: [0, Math.PI / 2, 0] });
        var atip = lobe(aw, [0.86, 1.68, -0.36], [0.36, 0.16, 0.18], [0.24, 0.24, 0.62], cC, cA, auB, true);
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: atip });
        bp.push({ g: prim.sph(1, 9, 6), c: rib1, p: [aw * 0.62, 1.24, -0.70], s: [0.50, 0.08, 0.09], r: [0.12, aw * 0.34, -aw * 0.28] });
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [aw * 0.86, 1.04, -0.92] });
      }
      /* 堡垒星冠（头局部）：金蓝环 + 三座圆塔 + 顶星 */
      hp.push({ g: prim.torus(0.28, 0.045, 6, 18), c: goldC, p: [0, 0.42, 0.10], r: [0.30, 0, 0] });
      hp.push({ g: prim.torus(0.29, 0.024, 5, 18), c: cA, p: [0, 0.40, 0.10], r: [0.30, 0, 0] });
      hp.push({ g: prim.cyl(0.10, 0.12, 0.24, 10), c: goldC, p: [0, 0.60, 0.10] });
      hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, 0.72, 0.10], s: [0.10, 0.07, 0.10] });
      clayStarParts(hp, 0, 0.82, 0.10, 0.15, goldHi, 0.034);
      for (var ats = -1; ats <= 1; ats += 2) {
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [ats * 0.22, 0.49, 0.09], s: [0.085, 0.12, 0.095] });
        hp.push({ g: prim.sph(1, 8, 5), c: cA, p: [ats * 0.22, 0.59, 0.09], s: [0.075, 0.06, 0.075] });
        clayStarParts(hp, ats * 0.22, 0.65, 0.09, 0.065, goldC, 0.028);
      }
      hp.push({ g: prim.sph(0.06, 8, 6), c: cA, p: [0, 0.52, 0.20] });
      ha.push({ g: prim.torus(0.36, 0.045, 5, 18), c: auA, p: [0, 0.46, 0.0], r: [0.30, 0, 0] });
      /* 尾锤星环 */
      tp.push({ g: prim.torus(0.252, 0.040, 6, 18), c: cA, p: [0, 0.18, -tailLen - 0.06] });
      tp.push({ g: prim.torus(0.268, 0.020, 5, 18), c: goldC, p: [0, 0.18, -tailLen - 0.06] });
      clayStarParts(tp, 0, 0.46, -tailLen - 0.06, 0.15, goldHi, 0.04);
      ta.push({ g: prim.torus(0.34, 0.055, 6, 20), c: auA, p: [0, 0.18, -tailLen - 0.08] });
    } else if (isPtera) {
      /* 无齿翼龙：天空光翼/云带/星环/天青金；翼面挂到左右翼组，保留长冠/长喙/珊瑚翼膜 */
      var wingsM = base.userData.wings || [];
      wingsM.forEach(function (wg) {
        if (!wg) return;
        var wb = [], wa = [];
        var wls = [
          { p: [0.38, 0.34, -0.02], s: [0.46, 0.15, 0.075], r: [0.05, 0.08, 0.62], c: cA, c2: cC, a: auA },
          { p: [0.70, 0.50, -0.03], s: [0.54, 0.15, 0.075], r: [0.06, 0.12, 0.42], c: cC, c2: cA, a: auB },
          { p: [0.98, 0.66, -0.02], s: [0.42, 0.13, 0.07], r: [0.06, 0.18, 0.44], c: cA, c2: cB, a: auA }
        ];
        wls.forEach(function (L) {
          var cr = Math.cos(L.r[2]), sr = Math.sin(L.r[2]);
          wb.push({ g: prim.sph(1, 11, 7), c: L.c, p: L.p, s: L.s, r: L.r });
          wb.push({ g: prim.sph(1, 9, 5), c: L.c2, p: [L.p[0] + cr * L.s[0] * 0.34, L.p[1] + sr * L.s[0] * 0.34, L.p[2] + 0.02], s: [L.s[0] * 0.56, L.s[1] * 0.55, L.s[2] * 0.72], r: L.r });
          wb.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [L.p[0] + cr * L.s[0] * 0.86, L.p[1] + sr * L.s[0] * 0.86, L.p[2] - 0.01] });
          wa.push({ g: prim.sph(1, 9, 5), c: L.a, p: [L.p[0] * 1.04, L.p[1] + 0.02, L.p[2] - 0.11], s: [L.s[0] * 1.22, L.s[1] * 1.40, 0.07], r: L.r });
        });
        wb.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [1.38, 0.80, 0.0] });
        wg.add(new T.Mesh(merge(wb, { linear: true }), clayMat));
        wg.add(new T.Mesh(merge(wa, { linear: true }), clayAuraMat));
      });
      for (var pw = -1; pw <= 1; pw += 2) {
        bp.push({ g: prim.sph(1, 10, 7), c: creamC, p: [pw * 0.34, 1.36, -0.68], s: [0.36, 0.11, 0.14], r: [0.12, pw * 0.3, -pw * 0.08] });
        bp.push({ g: prim.sph(1, 10, 7), c: cC, p: [pw * 0.48, 1.22, -0.98], s: [0.32, 0.10, 0.12], r: [0.14, pw * 0.36, -pw * 0.12] });
        bp.push({ g: prim.sph(1, 9, 6), c: cA, p: [pw * 0.38, 1.30, -0.86], s: [0.26, 0.09, 0.10] });
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [pw * 0.62, 1.13, -1.18] });
        aura.push({ g: prim.sph(1, 9, 5), c: auA, p: [pw * 0.48, 1.28, -0.92], s: [0.42, 0.12, 0.11], r: [0.12, pw * 0.34, -pw * 0.1] });
        bp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [pw * 0.54, 1.48, -0.30], s: [0.30, 0.14, 0.17] });
        bp.push({ g: prim.sph(1, 8, 5), c: cA, p: [pw * 0.72, 1.40, -0.40], s: [0.22, 0.11, 0.13] });
        bp.push({ g: prim.sph(0.05, 7, 5), c: goldC, p: [pw * 0.58, 1.57, -0.32] });
      }
      /* 星环（身体后方金/天青双环） */
      bp.push({ g: prim.torus(0.62, 0.045, 6, 24), c: goldHi, p: [0, 1.64, -0.48], r: [0.16, 0, 0] });
      bp.push({ g: prim.torus(0.56, 0.026, 5, 24), c: goldC, p: [0, 1.64, -0.47], r: [0.16, 0, 0] });
      aura.push({ g: prim.torus(0.70, 0.065, 6, 24), c: auA, p: [0, 1.64, -0.52], r: [0.16, 0, 0] });
      for (var pst = 0; pst < 3; pst++) {
        var pa = -0.2 + pst * Math.PI / 2;
        clayStarParts(bp, Math.cos(pa) * 0.62, 1.64 + Math.sin(pa) * 0.62, -0.43, 0.085, (pst % 2 ? cA : goldHi), 0.028);
      }
      /* 头部星冠（长冠上方/额前，保留长头冠与长喙） */
      clayStarParts(hp, 0, 0.34, 0.26, 0.15, goldC, 0.034);
      hp.push({ g: prim.sph(0.05, 8, 6), c: cA, p: [0, 0.34, 0.30], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.27, 0.26, 0.18, 0.085, cA, 0.028);
      clayStarParts(hp, -0.27, 0.26, 0.18, 0.085, goldHi, 0.028);
      hp.push({ g: prim.torus(0.36, 0.035, 5, 20), c: goldC, p: [0, 0.44, -0.18], r: [0.24, 0, 0] });
      ha.push({ g: prim.torus(0.42, 0.048, 6, 20), c: auA, p: [0, 0.44, -0.21], r: [0.24, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.05], s: [0.18, 0.18, 0.06] });
    } else if (isTuo) {
      /* 沱江龙：金叶星板光翼 + 暖金光轮（金橙红），保留金背板与肩尾刺 */
      var tuZ = [0.38, 0.12, -0.14, -0.40, -0.65], tuH = [0.34, 0.42, 0.47, 0.42, 0.32], tuD = [0.105, 0.125, 0.135, 0.125, 0.105];
      for (var ti = 0; ti < 5; ti++) {
        bp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: [0, 1.47 + tuH[ti] + 0.02, tuZ[ti]] });
        bp.push({ g: prim.sph(1, 9, 6), c: (ti % 2 ? cB : goldHi), p: [0, 1.47 + tuH[ti] + 0.085, tuZ[ti]], s: [0.08, 0.125, 0.08] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.12, 1.47 + tuH[ti] * 0.45, tuZ[ti]] });
        bp.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [-0.12, 1.47 + tuH[ti] * 0.45, tuZ[ti]] });
        aura.push({ g: prim.sph(1, 10, 6), c: (ti % 2 ? auB : auA), p: [0, 1.47, tuZ[ti]], s: [0.11, tuH[ti] * 1.20, tuD[ti] * 1.70] });
      }
      for (var tw = -1; tw <= 1; tw += 2) {
        var tt1 = lobe(tw, [0.72, 1.92, -0.44], [0.60, 0.17, 0.17], [0.24, 0.30, 0.84], goldHi, cB, auA, true);
        bp.push({ g: prim.sph(0.075, 8, 6), c: goldHi, p: tt1 });
        var tt2 = lobe(tw, [0.84, 1.58, -0.48], [0.64, 0.18, 0.18], [0.26, 0.34, 0.40], cB, cC, auB, true);
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: tt2 });
        var tt3 = lobe(tw, [0.62, 1.32, -0.50], [0.44, 0.15, 0.16], [0.30, 0.38, 0.12], cA, goldHi, auA, true);
        bp.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: tt3 });
        bp.push({ g: prim.sph(1, 8, 5), c: goldC, p: [tw * 0.50, 1.35, 0.28], s: [0.09, 0.075, 0.10] });
        bp.push({ g: prim.sph(0.045, 7, 5), c: cC, p: [tw * 0.55, 1.43, 0.29] });
      }
      bp.push({ g: prim.torus(0.99, 0.050, 6, 24), c: goldC, p: [0, 1.64, -0.66], r: [0.08, 0, 0] });
      bp.push({ g: prim.torus(0.88, 0.032, 5, 24), c: cB, p: [0, 1.64, -0.64], r: [0.08, 0, 0] });
      bp.push({ g: prim.torus(0.75, 0.022, 5, 22), c: goldHi, p: [0, 1.64, -0.62], r: [0.08, 0, 0] });
      aura.push({ g: prim.torus(1.08, 0.070, 6, 24), c: auB, p: [0, 1.64, -0.70], r: [0.08, 0, 0] });
      clayStarParts(bp, 0, 2.61, -0.58, 0.14, goldHi, 0.035);
      for (var tsg = -1; tsg <= 1; tsg += 2) {
        clayStarParts(bp, tsg * 0.72, 2.31, -0.58, 0.09, cB, 0.03);
        bp.push({ g: prim.sph(0.09, 8, 6), c: goldC, p: [tsg * 0.95, 1.72, -0.56], s: [1, 1, 0.6] });
        bp.push({ g: prim.sph(0.05, 7, 5), c: cC, p: [tsg * 0.95, 1.72, -0.52] });
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [tsg * 0.58, 1.26, -0.72], s: [0.56, 0.085, 0.10], r: [0.12, tsg * 0.42, -tsg * 0.46] });
        bp.push({ g: prim.sph(1, 9, 5), c: cC, p: [tsg * 0.94, 0.95, -0.98], s: [0.40, 0.075, 0.09], r: [0.16, tsg * 0.52, -tsg * 0.82] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [tsg * 1.16, 0.70, -1.12], s: [1, 0.9, 0.8] });
      }
      clayStarParts(hp, 0, 0.56, 0.16, 0.20, goldC, 0.04);
      hp.push({ g: prim.sph(0.06, 8, 6), c: cB, p: [0, 0.56, 0.21], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.30, 0.43, 0.10, 0.11, goldHi, 0.033);
      clayStarParts(hp, -0.30, 0.43, 0.10, 0.11, cB, 0.033);
      hp.push({ g: prim.torus(0.38, 0.036, 5, 20), c: goldC, p: [0, 0.70, -0.20], r: [0.20, 0, 0] });
      ha.push({ g: prim.torus(0.44, 0.050, 6, 20), c: auB, p: [0, 0.70, -0.23], r: [0.20, 0, 0] });
      [0.62, 0.84].forEach(function (sf) {
        var sy = 0.02 + 0.16 * sf * sf;
        for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
          tp.push({ g: prim.sph(1, 8, 6), c: goldC, p: [sd2 * 0.105, sy + 0.075, -tailLen * sf], s: [0.115, 0.115, 0.12] });
          tp.push({ g: prim.sph(0.042, 7, 5), c: cC, p: [sd2 * 0.16, sy + 0.075, -tailLen * sf + 0.03] });
        }
      });
      ta.push({ g: prim.sph(1, 9, 5), c: auB, p: [0, 0.20, -tailLen - 0.05], s: [0.18, 0.18, 0.06] });
    } else if (isPtero) {
      /* 翼手龙：风羽/天空流光翼（细长流光羽片）+ 气流飘带 + 星环（天青暖金）；保留小头冠/长喙/珊瑚翼膜 */
      var wingsMp = base.userData.wings || [];
      wingsMp.forEach(function (wg) {
        if (!wg) return;
        var wb = [], wa = [];
        var wls = [
          { p: [0.42, 0.50, 0.050], s: [0.50, 0.120, 0.065], r: [0.05, 0.08, 0.76], c: cA, c2: cC, a: auA },
          { p: [0.72, 0.66, 0.055], s: [0.56, 0.115, 0.060], r: [0.06, 0.14, 0.68], c: cC, c2: cA, a: auB },
          { p: [1.00, 0.80, 0.055], s: [0.46, 0.105, 0.055], r: [0.06, 0.20, 0.62], c: cA, c2: cB, a: auA },
          { p: [1.24, 0.92, 0.060], s: [0.34, 0.095, 0.050], r: [0.06, 0.26, 0.56], c: cB, c2: cC, a: auB }
        ];
        wls.forEach(function (L) {
          var cr = Math.cos(L.r[2]), sr = Math.sin(L.r[2]);
          wb.push({ g: prim.sph(1, 11, 7), c: L.c, p: L.p, s: L.s, r: L.r });
          wb.push({ g: prim.sph(1, 9, 5), c: L.c2, p: [L.p[0] + cr * L.s[0] * 0.34, L.p[1] + sr * L.s[0] * 0.34, L.p[2] + 0.02], s: [L.s[0] * 0.58, L.s[1] * 0.55, L.s[2] * 0.72], r: L.r });
          wb.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: [L.p[0] + cr * L.s[0] * 0.88, L.p[1] + sr * L.s[0] * 0.88, L.p[2] - 0.01] });
          wa.push({ g: prim.sph(1, 9, 5), c: L.a, p: [L.p[0] * 1.04, L.p[1] + 0.04, L.p[2] - 0.12], s: [L.s[0] * 1.22, L.s[1] * 1.42, 0.06], r: L.r });
        });
        wg.add(new T.Mesh(merge(wb, { linear: true }), clayMat));
        wg.add(new T.Mesh(merge(wa, { linear: true }), clayAuraMat));
      });
      for (var pwr = -1; pwr <= 1; pwr += 2) {
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [pwr * 0.40, 1.36, -0.70], s: [0.58, 0.06, 0.075], r: [0.10, pwr * 0.36, -pwr * 0.10] });
        bp.push({ g: prim.sph(1, 9, 5), c: creamC, p: [pwr * 0.58, 1.20, -1.04], s: [0.48, 0.055, 0.065], r: [0.12, pwr * 0.42, -pwr * 0.16] });
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: [pwr * 0.74, 1.10, -1.28] });
        aura.push({ g: prim.sph(1, 10, 5), c: auA, p: [pwr * 0.50, 1.28, -0.88], s: [0.56, 0.07, 0.06], r: [0.10, pwr * 0.38, -pwr * 0.14] });
        bp.push({ g: prim.sph(1, 9, 5), c: cA, p: [pwr * 0.55, 1.48, -0.30], s: [0.26, 0.11, 0.14] });
        bp.push({ g: prim.sph(0.05, 7, 5), c: goldC, p: [pwr * 0.56, 1.58, -0.31] });
      }
      bp.push({ g: prim.sph(1, 10, 6), c: rib2, p: [0, 1.26, -0.84], s: [0.54, 0.055, 0.07], r: [0.08, 0, 0] });
      bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: [0, 1.22, -1.30] });
      bp.push({ g: prim.torus(0.56, 0.042, 6, 22), c: goldHi, p: [0, 1.62, -0.46], r: [0.18, 0, 0] });
      bp.push({ g: prim.torus(0.48, 0.028, 5, 22), c: cA, p: [0, 1.62, -0.45], r: [0.18, 0, 0] });
      aura.push({ g: prim.torus(0.64, 0.060, 6, 22), c: auA, p: [0, 1.62, -0.50], r: [0.18, 0, 0] });
      for (var ps2 = 0; ps2 < 3; ps2++) {
        var pa2 = -0.25 + ps2 * Math.PI / 2;
        clayStarParts(bp, Math.cos(pa2) * 0.56, 1.62 + Math.sin(pa2) * 0.56, -0.41, 0.075, (ps2 % 2 ? cA : goldHi), 0.026);
      }
      clayStarParts(hp, 0, 0.33, 0.25, 0.14, goldC, 0.032);
      hp.push({ g: prim.sph(0.048, 8, 6), c: cA, p: [0, 0.33, 0.29], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.25, 0.25, 0.17, 0.08, cA, 0.027);
      clayStarParts(hp, -0.25, 0.25, 0.17, 0.08, goldHi, 0.027);
      hp.push({ g: prim.torus(0.28, 0.032, 5, 18), c: goldC, p: [0, 0.38, -0.17], r: [0.26, 0, 0] });
      ha.push({ g: prim.torus(0.33, 0.044, 6, 18), c: auA, p: [0, 0.38, -0.20], r: [0.26, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.05], s: [0.18, 0.18, 0.06] });
    } else if (isBary) {
      /* 重爪龙：水纹光翼/浪带 + 金环 + 爪星（湖蓝金），保留长吻与大镰爪 */
      for (var bw = -1; bw <= 1; bw += 2) {
        var bt1 = lobe(bw, [0.64, 1.90, -0.44], [0.60, 0.16, 0.17], [0.24, 0.30, 0.72], cA, cC, auA, true);
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: bt1 });
        var bt2 = lobe(bw, [0.80, 1.62, -0.48], [0.64, 0.17, 0.18], [0.26, 0.34, 0.38], cC, cA, auA, true);
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: bt2 });
        var bt3 = lobe(bw, [0.68, 1.34, -0.50], [0.46, 0.14, 0.15], [0.30, 0.38, 0.10], cB, goldHi, auB, true);
        bp.push({ g: prim.sph(0.055, 8, 6), c: goldHi, p: bt3 });
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [bw * 0.48, 1.32, -0.74], s: [0.62, 0.07, 0.085], r: [0.12, bw * 0.36, -bw * 0.14] });
        bp.push({ g: prim.sph(1, 9, 5), c: creamC, p: [bw * 0.68, 1.12, -1.10], s: [0.50, 0.06, 0.075], r: [0.14, bw * 0.42, -bw * 0.20] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [bw * 0.86, 0.99, -1.34] });
        aura.push({ g: prim.sph(1, 10, 5), c: auA, p: [bw * 0.62, 1.22, -0.92], s: [0.58, 0.075, 0.07], r: [0.10, bw * 0.40, -bw * 0.16] });
        bp.push({ g: prim.sph(0.05, 7, 5), c: cA, p: [bw * 0.58, 1.38, -0.60] });
        bp.push({ g: prim.sph(0.042, 7, 5), c: goldHi, p: [bw * 0.78, 1.22, -0.92] });
        /* 爪星：每只手外侧金/湖蓝星 */
        clayStarParts(bp, bw * 0.78, 0.64, 0.62, 0.125, goldC, 0.036);
        bp.push({ g: prim.sph(0.05, 8, 6), c: cA, p: [bw * 0.78, 0.64, 0.66], s: [1, 1, 0.6] });
        clayStarParts(bp, bw * 0.60, 0.84, 0.46, 0.075, goldHi, 0.026);
      }
      bp.push({ g: prim.torus(0.70, 0.050, 6, 24), c: goldC, p: [0, 1.62, -0.56], r: [0.16, 0, 0] });
      bp.push({ g: prim.torus(0.60, 0.028, 5, 24), c: goldHi, p: [0, 1.62, -0.54], r: [0.16, 0, 0] });
      aura.push({ g: prim.torus(0.78, 0.060, 6, 24), c: auA, p: [0, 1.62, -0.60], r: [0.16, 0, 0] });
      aura.push({ g: prim.torus(0.62, 0.045, 6, 22), c: auB, p: [0, 1.16, 0.02], r: [Math.PI / 2 - 0.22, 0, 0] });
      for (var bs = 0; bs < 3; bs++) {
        var bsa = -0.2 + bs * Math.PI / 2;
        clayStarParts(bp, Math.cos(bsa) * 0.70, 1.62 + Math.sin(bsa) * 0.70, -0.50, 0.08, (bs % 2 ? cA : goldHi), 0.027);
      }
      clayStarParts(hp, 0, 0.34, 0.20, 0.15, goldC, 0.034);
      hp.push({ g: prim.sph(0.05, 8, 6), c: cA, p: [0, 0.34, 0.24], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.26, 0.27, 0.12, 0.085, cA, 0.028);
      clayStarParts(hp, -0.26, 0.27, 0.12, 0.085, goldHi, 0.028);
      hp.push({ g: prim.torus(0.32, 0.034, 5, 20), c: goldC, p: [0, 0.42, -0.20], r: [0.22, 0, 0] });
      ha.push({ g: prim.torus(0.38, 0.048, 6, 20), c: auA, p: [0, 0.42, -0.23], r: [0.22, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.06], s: [0.20, 0.20, 0.06] });
    } else if (isDilo) {
      /* 双脊龙：双冠霓虹柔光 + 颈伞花瓣光冠 + 星带（珊瑚黄绿，不恐怖），不遮脸 */
      for (var dw = -1; dw <= 1; dw += 2) {
        var dt1 = lobe(dw, [0.62, 1.86, -0.44], [0.48, 0.18, 0.16], [0.24, 0.30, 0.86], cB, cA, auB, true);
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: dt1 });
        var dt2 = lobe(dw, [0.78, 1.58, -0.47], [0.54, 0.19, 0.17], [0.26, 0.34, 0.44], cC, cB, auA, true);
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: dt2 });
        var dt3 = lobe(dw, [0.64, 1.32, -0.49], [0.40, 0.16, 0.15], [0.30, 0.38, 0.12], cA, goldHi, auA, true);
        bp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: dt3 });
        /* 星带：珊瑚/黄绿长带 + 沿带小星 */
        bp.push({ g: prim.sph(1, 10, 6), c: rib2, p: [dw * 0.52, 1.30, -0.72], s: [0.60, 0.075, 0.09], r: [0.12, dw * 0.38, -dw * 0.34] });
        bp.push({ g: prim.sph(1, 9, 5), c: rib1, p: [dw * 0.84, 1.03, -1.02], s: [0.46, 0.065, 0.08], r: [0.14, dw * 0.46, -dw * 0.68] });
        for (var ds = 0; ds < 3; ds++) {
          var dfx = 0.25 + ds * 0.28;
          clayStarParts(bp, dw * (0.52 + 0.60 * dfx), 1.30 - 0.36 * dfx, -0.72 - 0.40 * dfx, 0.075 - ds * 0.012, (ds % 2 ? goldHi : cA), 0.025);
        }
      }
      /* 双冠霓虹柔光描边 */
      var dCrests = [[0.135, 0.455, -0.03], [-0.135, 0.455, -0.03]];
      dCrests.forEach(function (cc) {
        ha.push({ g: prim.sph(1, 9, 6), c: auA, p: [cc[0], cc[1] + 0.02, cc[2] - 0.04], s: [0.09, 0.26, 0.24], r: [-0.28, 0, cc[0] > 0 ? 0.05 : -0.05] });
      });
      /* 颈伞花瓣光冠（沿现有扇缘外侧一圈粉彩花瓣，位于扇后 z -0.47） */
      for (var dp = 0; dp < 7; dp++) {
        var dpa = 0.10 + dp * (Math.PI - 0.20) / 6;
        var dpr = 0.80;
        var dpxx = Math.cos(dpa) * 0.80 * dpr, dpyy = -0.15 + Math.sin(dpa) * 0.80 * dpr;
        hp.push({ g: prim.sph(1, 10, 6), c: (dp % 2 ? cB : cC), p: [dpxx, dpyy, -0.47], s: [0.17, 0.23, 0.055], r: [0, 0, dpa] });
        hp.push({ g: prim.sph(1, 8, 5), c: cA, p: [dpxx * 0.88, -0.15 + (dpyy + 0.15) * 0.88, -0.42], s: [0.09, 0.13, 0.04], r: [0, 0, dpa] });
        hp.push({ g: prim.sph(0.035, 7, 5), c: goldC, p: [dpxx * 1.02, -0.15 + (dpyy + 0.15) * 1.02, -0.44] });
        ha.push({ g: prim.sph(1, 9, 5), c: (dp % 2 ? auB : auA), p: [dpxx * 1.06, -0.15 + (dpyy + 0.15) * 1.06, -0.51], s: [0.16, 0.25, 0.05], r: [0, 0, dpa] });
      }
      clayStarParts(hp, 0, 0.31, 0.26, 0.14, goldC, 0.032);
      hp.push({ g: prim.sph(0.048, 8, 6), c: cB, p: [0, 0.31, 0.30], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.25, 0.24, 0.18, 0.08, cA, 0.027);
      clayStarParts(hp, -0.25, 0.24, 0.18, 0.08, cB, 0.027);
      hp.push({ g: prim.torus(0.28, 0.032, 5, 18), c: goldC, p: [0, 0.38, -0.10], r: [0.35, 0, 0] });
      ha.push({ g: prim.torus(0.34, 0.046, 6, 18), c: auA, p: [0, 0.38, -0.13], r: [0.35, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auB, p: [0, 0.20, -tailLen - 0.06], s: [0.20, 0.20, 0.06] });
    } else if (isPachy) {
      /* 肿头龙：圆顶星盔 + 盾形光翼 + 堡垒星环（暖金棕），焦糖圆顶保留 */
      for (var pw2 = -1; pw2 <= 1; pw2 += 2) {
        var sh1r = [0.22, pw2 * 0.26, pw2 * 0.56];
        bp.push({ g: prim.sph(1, 12, 8), c: cA, p: [pw2 * 0.66, 1.86, -0.44], s: [0.50, 0.30, 0.14], r: sh1r });
        bp.push({ g: prim.sph(1, 10, 7), c: cB, p: [pw2 * 0.69, 1.86, -0.41], s: [0.34, 0.20, 0.12], r: sh1r });
        bp.push({ g: prim.sph(1, 8, 5), c: cC, p: [pw2 * 0.72, 1.88, -0.37], s: [0.16, 0.10, 0.07], r: sh1r });
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: [pw2 * 0.94, 2.06, -0.48] });
        aura.push({ g: prim.sph(1, 10, 6), c: auA, p: [pw2 * 0.68, 1.87, -0.56], s: [0.58, 0.36, 0.08], r: sh1r });
        var sh2r = [0.26, pw2 * 0.32, pw2 * 0.20];
        bp.push({ g: prim.sph(1, 11, 7), c: cC, p: [pw2 * 0.78, 1.48, -0.48], s: [0.44, 0.26, 0.13], r: sh2r });
        bp.push({ g: prim.sph(1, 9, 6), c: cB, p: [pw2 * 0.80, 1.48, -0.45], s: [0.28, 0.16, 0.10], r: sh2r });
        bp.push({ g: prim.sph(0.055, 8, 6), c: goldC, p: [pw2 * 0.99, 1.60, -0.54] });
        aura.push({ g: prim.sph(1, 9, 5), c: auB, p: [pw2 * 0.80, 1.48, -0.58], s: [0.50, 0.30, 0.075], r: sh2r });
        clayStarParts(bp, pw2 * 0.78, 1.78, -0.37, 0.09, goldHi, 0.028);
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [pw2 * 0.56, 1.24, -0.72], s: [0.56, 0.085, 0.10], r: [0.12, pw2 * 0.40, -pw2 * 0.42] });
        bp.push({ g: prim.sph(1, 9, 5), c: cB, p: [pw2 * 0.90, 0.94, -0.98], s: [0.40, 0.075, 0.09], r: [0.16, pw2 * 0.50, -pw2 * 0.78] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [pw2 * 1.12, 0.70, -1.12], s: [1, 0.9, 0.8] });
      }
      bp.push({ g: prim.torus(0.88, 0.055, 6, 24), c: goldC, p: [0, 1.60, -0.66] });
      bp.push({ g: prim.torus(0.72, 0.040, 6, 24), c: cA, p: [0, 1.60, -0.68] });
      bp.push({ g: prim.torus(0.58, 0.028, 5, 24), c: goldHi, p: [0, 1.60, -0.64] });
      aura.push({ g: prim.torus(1.00, 0.070, 6, 24), c: auA, p: [0, 1.60, -0.74] });
      aura.push({ g: prim.torus(0.80, 0.058, 6, 24), c: auB, p: [0, 1.60, -0.76] });
      for (var ps3 = 0; ps3 < 4; ps3++) {
        var pa3 = ps3 * Math.PI / 2 + 0.78;
        var px3 = Math.cos(pa3) * 0.88, py3 = 1.60 + Math.sin(pa3) * 0.88;
        bp.push({ g: prim.sph(1, 8, 6), c: (ps3 % 2 ? cB : creamC), p: [px3, py3, -0.62], s: [0.13, 0.13, 0.08] });
        clayStarParts(bp, px3, py3, -0.56, 0.095, (ps3 % 2 ? goldHi : cA), 0.028);
      }
      hp.push({ g: prim.sph(1, 12, 7), c: cA, p: [0, 0.50, -0.05], s: [0.30, 0.11, 0.31] });
      hp.push({ g: prim.sph(1, 10, 6), c: goldHi, p: [0, 0.57, -0.05], s: [0.19, 0.07, 0.20] });
      hp.push({ g: prim.torus(0.35, 0.038, 6, 20), c: goldC, p: [0, 0.405, -0.04], r: [Math.PI / 2 - 0.06, 0, 0] });
      hp.push({ g: prim.torus(0.35, 0.026, 5, 20), c: cB, p: [0, 0.42, -0.04], r: [Math.PI / 2 - 0.06, 0, 0] });
      clayStarParts(hp, 0, 0.67, -0.03, 0.17, goldHi, 0.038);
      hp.push({ g: prim.sph(0.065, 8, 6), c: cC, p: [0, 0.67, 0.02], s: [1, 1, 0.6] });
      for (var hs10 = -1; hs10 <= 1; hs10 += 2) {
        clayStarParts(hp, hs10 * 0.31, 0.50, -0.02, 0.09, cB, 0.03);
        hp.push({ g: prim.sph(0.055, 7, 5), c: goldC, p: [hs10 * 0.34, 0.60, -0.02], s: [1, 1, 0.6] });
      }
      clayStarParts(hp, 0, 0.32, 0.23, 0.12, goldC, 0.03);
      hp.push({ g: prim.sph(0.045, 8, 6), c: cA, p: [0, 0.32, 0.27], s: [1, 1, 0.6] });
      ha.push({ g: prim.torus(0.44, 0.052, 6, 22), c: auA, p: [0, 0.48, -0.06], r: [Math.PI / 2 - 0.08, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.06], s: [0.20, 0.20, 0.06] });
    } else if (isProto) {
      /* 原角龙：小盾星轮 + 花瓣光翼 + 星冠（奶油珊瑚金），保留小圆颈盾/大喙/小鼻角 */
      for (var ow = -1; ow <= 1; ow += 2) {
        var ot1 = lobe(ow, [0.62, 1.86, -0.44], [0.48, 0.18, 0.16], [0.24, 0.30, 0.86], cB, cA, auB, true);
        bp.push({ g: prim.sph(0.065, 8, 6), c: goldC, p: ot1 });
        var ot2 = lobe(ow, [0.78, 1.58, -0.47], [0.54, 0.19, 0.17], [0.26, 0.34, 0.44], cA, cB, auA, true);
        bp.push({ g: prim.sph(0.06, 8, 6), c: goldC, p: ot2 });
        var ot3 = lobe(ow, [0.64, 1.32, -0.49], [0.40, 0.16, 0.15], [0.30, 0.38, 0.12], cC, goldHi, auA, true);
        bp.push({ g: prim.sph(0.05, 8, 6), c: goldC, p: ot3 });
        bp.push({ g: prim.sph(1, 10, 6), c: rib1, p: [ow * 0.58, 1.26, -0.72], s: [0.56, 0.085, 0.10], r: [0.12, ow * 0.42, -ow * 0.46] });
        bp.push({ g: prim.sph(1, 9, 5), c: cB, p: [ow * 0.94, 0.95, -0.98], s: [0.40, 0.075, 0.09], r: [0.16, ow * 0.52, -ow * 0.82] });
        bp.push({ g: prim.sph(0.07, 8, 6), c: goldC, p: [ow * 1.16, 0.70, -1.12], s: [1, 0.9, 0.8] });
      }
      hp.push({ g: prim.torus(0.57, 0.042, 6, 22), c: goldC, p: [0, 0.05, -0.35], r: [0.16, 0, 0], s: [1.10, 1.0, 1.0] });
      hp.push({ g: prim.torus(0.47, 0.030, 5, 22), c: cB, p: [0, 0.05, -0.37], r: [0.16, 0, 0], s: [1.10, 1.0, 1.0] });
      ha.push({ g: prim.torus(0.65, 0.056, 6, 22), c: auB, p: [0, 0.05, -0.40], r: [0.16, 0, 0], s: [1.10, 1.0, 1.0] });
      for (var ostar = 0; ostar < 4; ostar++) {
        var oa = 0.35 + ostar * Math.PI / 2;
        var ox = Math.cos(oa) * 0.57 * 1.10, oy = 0.05 + Math.sin(oa) * 0.57;
        clayStarParts(hp, ox, oy, -0.31, 0.085, (ostar % 2 ? cA : goldHi), 0.027);
      }
      clayStarParts(hp, 0, 0.66, -0.12, 0.16, goldC, 0.036);
      hp.push({ g: prim.sph(0.055, 8, 6), c: cB, p: [0, 0.66, -0.075], s: [1, 1, 0.6] });
      clayStarParts(hp, 0.30, 0.53, -0.12, 0.10, cB, 0.030);
      clayStarParts(hp, -0.30, 0.53, -0.12, 0.10, cA, 0.030);
      clayStarParts(hp, 0, 0.33, 0.24, 0.115, goldC, 0.03);
      hp.push({ g: prim.sph(0.042, 8, 6), c: cB, p: [0, 0.33, 0.275], s: [1, 1, 0.6] });
      ha.push({ g: prim.torus(0.46, 0.05, 6, 22), c: auA, p: [0, 0.50, -0.15], r: [0.22, 0, 0] });
      ta.push({ g: prim.sph(1, 9, 5), c: auA, p: [0, 0.20, -tailLen - 0.06], s: [0.20, 0.20, 0.06] });
    }

    /* 通用尾环（10 种新究极）：粉彩/金分节环 + 尾尖星 */
    var frs = (isStego || isTuo) ? [0.22, 0.42] : [0.34, 0.66];
    for (var ri = 0; ri < frs.length; ri++) {
      var fr = frs[ri], tz = -tailLen * fr, ty = 0.02 + 0.16 * fr * fr, trad = 0.27 - fr * 0.25;
      tp.push({ g: prim.torus(trad + 0.032, ri === 0 ? 0.055 : 0.046, 6, 16), c: (ri === 0 ? rib1 : cB), p: [0, ty, tz] });
      tp.push({ g: prim.torus(trad + 0.046, 0.022, 5, 16), c: goldC, p: [0, ty, tz + 0.02] });
      ta.push({ g: prim.torus(trad + 0.07, 0.032, 5, 16), c: auA, p: [0, ty, tz + 0.02] });
    }
    if (!isAnkylo) {
      clayStarParts(tp, 0, 0.02 + 0.16 * 0.985 * 0.985 + 0.12, -tailLen - 0.03, 0.13, goldC, 0.038);
    }

    inner.add(new T.Mesh(merge(bp, { linear: true }), clayMat));
    if (aura.length) inner.add(new T.Mesh(merge(aura, { linear: true }), clayAuraMat));
    if (headMesh && hp.length) {
      headMesh.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
      if (ha.length) headMesh.add(new T.Mesh(merge(ha, { linear: true }), clayAuraMat));
    }
    if (tailGroup && tp.length) {
      tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
      if (ta.length) tailGroup.add(new T.Mesh(merge(ta, { linear: true }), clayAuraMat));
    }
    base.userData.stage = 4;
    base.userData.clayUltimate = true;
    markNoCull(base);
    return base;
  }

  /* ---------- v174：飞行姿态（收腿 / 扇翼 / 前倾 / 侧倾 / 悬停浮动 / 气流环）
   * opts: { mode:"fly"|"ground", bank:-1..1, sprint:boolean, landing:boolean, hover:boolean }
   * 飞行时绝不播 walk/run 腿动画；地面/游泳不传 fly 时保持原逻辑完全不变。 ---------- */
  function ensureFlyRing(u, rootObj) {
    if (u._flyRing) return u._flyRing;
    if (!T) return null;
    try {
      var mat = new T.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.45, depthWrite: false });
      mat.__owned = true;
      var ring = new T.Mesh(prim.torus(0.82, 0.055, 6, 22), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.18;
      ring.renderOrder = 2;
      ring.visible = false;
      rootObj.add(ring);
      u._flyRing = ring;
      return ring;
    } catch (e) { return null; }
  }
  function updateFlyRing(u, rootObj, t, show, subtle) {
    var ring = show ? ensureFlyRing(u, rootObj) : u._flyRing;
    if (!ring) return;
    ring.visible = !!show;
    if (!show) return;
    var ph = u.phase || 0;
    var s = 0.94 + Math.sin(t * 2.8 + ph) * 0.08;
    ring.scale.set(s, s, s);
    ring.position.y = 0.16 + Math.sin(t * 2.2 + ph) * 0.04;
    if (ring.material) ring.material.opacity = (subtle ? 0.3 : 0.5) * (0.75 + 0.25 * Math.sin(t * 3.1 + ph));
  }
  function restoreRiggedFly(rootObj, u, r) {
    var grp = r.wrap || r.holder;
    if (r._flyBase && grp) {
      grp.rotation.x = r._flyBase.rx; grp.rotation.y = r._flyBase.ry; grp.rotation.z = r._flyBase.rz;
      grp.position.y = r._flyBase.py;
    }
    r._flyBase = null; r.flyBlend = 0;
    if (r._flyLegBase) {
      r._flyLegBase.forEach(function (w) { try { w.b.rotation.x = w.x; w.b.rotation.y = w.y; w.b.rotation.z = w.z; } catch (e) {} });
      r._flyLegBase = null;
    }
    if (r._wingBase) {
      r._wingBase.forEach(function (w) { try { w.b.rotation.x = w.x; w.b.rotation.y = w.y; w.b.rotation.z = w.z; } catch (e) {} });
      r._wingBase = null;
    }
    updateFlyRing(u, rootObj, 0, false, true);
  }
  function applyRiggedFly(rootObj, u, r, t, moving, speed, opts, dt) {
    var grp = r.wrap || r.holder;
    if (!grp) return;
    dt = dt == null ? 0.016 : dt;
    if (!r._flyBase) r._flyBase = { rx: grp.rotation.x, ry: grp.rotation.y, rz: grp.rotation.z, py: grp.position.y };
    var b = r._flyBase, ph = u.phase || 0;
    var bank = clamp(Number(opts && opts.bank) || 0, -1, 1);
    var sprint = !!(opts && opts.sprint) || speed > 1.25;
    var tilt = moving ? (sprint ? 0.44 : 0.21) : 0.055;
    if (opts && opts.landing) tilt *= 0.55;
    grp.rotation.x = b.rx + tilt;
    grp.rotation.z = b.rz + bank * 0.35;
    grp.position.y = b.py + Math.sin(t * 2.2 + ph) * (moving ? 0.05 : 0.15) + 0.1;
    /* v174b：rigged 收腿——保存原 rotation，飞行时平滑转到折叠角度（0.35s），落地恢复 */
    if (!r._flyLegBase) {
      var fl = (r.boneList && r.boneList.foldLegs) || [];
      r._flyLegBase = fl.map(function (it) { return { b: it.bone, kind: it.kind, x: it.bone.rotation.x, y: it.bone.rotation.y, z: it.bone.rotation.z }; });
      if (!r._flyLegBase.length && r.model && r.model.traverse) {
        var seenF = {};
        r.model.traverse(function (o) {
          if (!o.isBone || seenF[o.uuid]) return;
          var nm = normBoneName(o.name);
          if (!nm || seenF[o.uuid]) return;
          if (/(hand|arm|wing|neck|head|tail|spine|torso|hip|root|jaw)/.test(nm)) return;
          if (!/(leg|thigh|shin|foot|knee|femur|tibia)/.test(nm)) return;
          seenF[o.uuid] = true;
          r._flyLegBase.push({ b: o, kind: /foot/.test(nm) ? "foot" : (/low|shin|tibia|knee/.test(nm) ? "lower" : "upper"), x: o.rotation.x, y: o.rotation.y, z: o.rotation.z });
        });
      }
    }
    r.flyBlend = Math.min(1, (r.flyBlend || 0) + dt / 0.35);
    var fb = r.flyBlend;
    if (r._flyLegBase && r._flyLegBase.length) {
      r._flyLegBase.forEach(function (L) {
        var dx = L.kind === "upper" ? 1.05 : (L.kind === "lower" ? 0.88 : 0.5);
        L.b.rotation.x = L.x + dx * fb;
        L.b.rotation.z = L.z + (L.kind === "upper" ? 0.08 : 0.02) * fb;
      });
    }
    /* 翼龙/带翼神兽：翼骨拍翼（周期 0.9s），不依赖 walk/run clip */
    if (!r._wingBase) {
      var wl = (r.boneList && r.boneList.flyWings) || [];
      r._wingBase = wl.map(function (w) { return { b: w.bone, s: w.side, x: w.bone.rotation.x, y: w.bone.rotation.y, z: w.bone.rotation.z }; });
    }
    var wingsOn = false;
    if (r._wingBase && r._wingBase.length) {
      wingsOn = true;
      var omega = Math.PI * 2 / 0.9;
      var flap = (Math.sin(t * omega + ph) * (moving ? 0.55 : 0.4) + 0.12) * fb;
      r._wingBase.forEach(function (w) {
        w.b.rotation.z = w.z + w.s * flap;
        w.b.rotation.x = w.x + Math.sin(t * omega + ph + 0.6) * 0.1 * w.s * fb;
      });
    }
    updateFlyRing(u, rootObj, t, true, wingsOn || r.plan === "pter");
  }
  function restoreProceduralFly(u) {
    if (!u._flyBase) return;
    var b = u._flyBase;
    if (u.inner) {
      u.inner.rotation.x = b.rx; u.inner.rotation.y = b.ry; u.inner.rotation.z = b.rz;
      u.inner.position.y = b.py;
    }
    u._flyBase = null;
    if (u.tail) u.tail.rotation.x = 0;
  }
  G3D.animateDino = function (rootObj, t, moving, speed, opts) {
    var u = rootObj && rootObj.userData;
    if (!u || !u.dino) return;
    opts = opts || {};
    var fly = !!(opts.mode === "fly" || opts.mode === "flight" || opts.fly === true);
    if (u.rigged && u.rigged.mixer) {
      var r = u.rigged;
      var dt = r.lastT == null ? 0.016 : Math.min(0.1, Math.max(0, t - r.lastT));
      r.lastT = t; r.animTime += dt;
      if (r.oneShot && r.animTime >= r.oneShot.until) { r.oneShot = null; r.current = ""; }
      if (u.tired) {
        /* v150：累倒——有 death/dead 就播一次并停在最后一帧；没有就退回 idle；恢复后回 idle */
        if (r._flyMode) { restoreRiggedFly(rootObj, u, r); r._flyMode = false; }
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
      } else if (fly) {
        /* v174：飞行时绝不播 walk/run；有 fly clip 用 fly，否则用 idle，若连 idle 都没有则淡出静止 */
        if (r.tiredAnim) { r.tiredAnim = null; r.current = ""; r.oneShot = null; }
        var wantFly = r.actions.fly ? "fly" : (r.actions.idle ? "idle" : null);
        if (wantFly) {
          if (r.current !== wantFly || !r.currentAction || r.currentAction === r.actions.walk || r.currentAction === r.actions.run) playRigClip(r, wantFly, false, 1);
        } else {
          if (r.currentAction) { try { r.currentAction.fadeOut(0.18); } catch (e0) {} r.currentAction = null; }
          r.current = "fly_hold";
        }
        r._flyMode = true;
      } else {
        if (r._flyMode) { restoreRiggedFly(rootObj, u, r); r._flyMode = false; }
        if (r.tiredAnim) { r.tiredAnim = null; r.current = ""; r.oneShot = null; }
        if (!r.oneShot) {
          var want = "idle";
          if (moving) want = (speed != null && speed > 1.05 && r.actions.run) ? "run" : "walk";
          if (r.current !== want) playRigClip(r, want, false, 1);
        }
      }
      if (r.mixer) r.mixer.update(dt);
      if (fly && !u.tired) applyRiggedFly(rootObj, u, r, t, moving, speed, opts, dt);
      if (r.gearRoot) updateRigGear(rootObj);
      if (r.decor) updateRigDecor(rootObj);
      return;
    }
    if (u.egg) {
      u.inner.position.y = moving ? Math.abs(Math.sin(t * 7)) * 0.12 : Math.sin(t * 2) * 0.035;
      u.inner.rotation.z = moving ? Math.sin(t * 7) * 0.1 : 0;
      return;
    }
    u._lastT = t;
    /* v174：非 rigged / 幼年 / 机甲 / 究极飞行姿态：收腿 + 扇翼 + 前倾/侧倾 + 悬停浮动，绝不走跑步态 */
    if (fly && !u.tired) {
      if (!u._flyBase) u._flyBase = { rx: u.inner.rotation.x, ry: u.inner.rotation.y, rz: u.inner.rotation.z, py: u.inner.position.y };
      var fb = u._flyBase, ph0 = u.phase || 0;
      var bankP = clamp(Number(opts.bank) || 0, -1, 1);
      var sprintP = !!opts.sprint || speed > 1.25;
      var tiltP = moving ? (sprintP ? 0.44 : 0.21) : 0.055;
      if (opts.landing) tiltP *= 0.55;
      u.inner.rotation.x = fb.rx + tiltP;
      u.inner.rotation.z = fb.rz + bankP * 0.35;
      u.inner.rotation.y = fb.ry;
      u.inner.position.y = fb.py + 0.12 + Math.sin(t * 2.2 + ph0) * (moving ? 0.05 : 0.15);
      u.inner.scale.set(1, 1, 1);
      for (var fi = 0; fi < u.legs.length; fi++) {
        var fl = u.legs[fi];
        fl.rotation.x = 0.95 + Math.sin(t * 2.2 + fi * 0.9 + ph0) * 0.04; /* 收腿贴身，不走路 */
      }
      if (u.head) u.head.rotation.x = -0.06 + Math.sin(t * 1.8 + ph0) * 0.02;
      if (u.tail) {
        u.tail.rotation.x = -0.16;
        u.tail.rotation.y = Math.sin(t * 2.4 + ph0) * 0.12;
      }
      if (u.wings && u.wings.length === 2) {
        var omegaP = Math.PI * 2 / 0.9;
        var flapP = Math.sin(t * omegaP + ph0) * (moving ? 0.55 : 0.4) + 0.15;
        u.wings[0].rotation.z = -flapP;
        u.wings[1].rotation.z = flapP;
      }
      updateFlyRing(u, rootObj, t, true, !!(u.wings && u.wings.length === 2));
      if (u.aura) u.aura.scale.setScalar(0.96 + Math.sin(t * 2.6 + ph0) * 0.06);
      if (u.glowParts) {
        for (var fgi = 0; fgi < u.glowParts.length; fgi++) {
          var fgp = u.glowParts[fgi];
          if (!fgp || !fgp.scale) continue;
          if (fgp.userData._bs == null) fgp.userData._bs = fgp.scale.x || 1;
          fgp.scale.setScalar(fgp.userData._bs * (0.9 + Math.sin(t * 4.2 + fgi * 1.3) * 0.12));
        }
      }
      if (u.halo) {
        u.halo.rotation.y = t * 0.75;
        u.halo.rotation.z = Math.sin(t * 0.9) * 0.22;
        u.halo.scale.setScalar(0.96 + Math.sin(t * 2.3) * 0.05);
      }
      return;
    }
    if (u._flyBase) { restoreProceduralFly(u); }
    updateFlyRing(u, rootObj, t, false, false);
    var k = Math.min(1, speed == null ? 1 : speed);
    for (var i = 0; i < u.legs.length; i++) {
      var leg = u.legs[i];
      var sw = moving ? Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * k : Math.sin(t * 1.8 + i) * 0.035;
      leg.rotation.x = sw;
    }
    u.head.rotation.x = (u.tired ? 0.32 : 0) + Math.sin(t * 2.4 + u.phase) * 0.025;
    u.tail.rotation.x = 0;
    u.tail.rotation.y = Math.sin(t * (moving ? 8 : 2.2) + u.phase) * 0.28;
    if (u.wings && u.wings.length === 2) {
      var flap = Math.sin(t * (moving ? 9 : 3.2) + u.phase) * (moving ? 0.38 : 0.16) + 0.12;
      u.wings[0].rotation.z = -flap;
      u.wings[1].rotation.z = flap;
    }
    if (u.aura) u.aura.scale.setScalar(0.96 + Math.sin(t * 2.6 + u.phase) * 0.06);
    if (u.glowParts) {
      for (var gi = 0; gi < u.glowParts.length; gi++) {
        var gp = u.glowParts[gi];
        if (!gp || !gp.scale) continue;
        if (gp.userData._bs == null) gp.userData._bs = gp.scale.x || 1;
        gp.scale.setScalar(gp.userData._bs * (0.9 + Math.sin(t * 4.2 + gi * 1.3) * 0.12));
      }
    }
    if (u.halo) {
      u.halo.rotation.y = t * 0.75;
      u.halo.rotation.z = Math.sin(t * 0.9) * 0.22;
      u.halo.scale.setScalar(0.96 + Math.sin(t * 2.3) * 0.05);
    }
    if (u.tired) {
      u.inner.scale.set(1, 0.82, 1);
      u.inner.position.y = -0.16 + Math.sin(t * 1.5 + u.phase) * 0.012;
      if (u._act) { u._act = null; u.inner.rotation.x = 0; }
    } else {
      u.inner.scale.set(1, 1, 1);
      u.inner.position.y = moving ? Math.abs(Math.sin(t * 9)) * 0.06 : Math.sin(t * 2.1 + u.phase) * 0.025;
    }
    /* v151：程序化阶段的一次性攻击/跳跃：小跳 + 前倾，结束后复位（与 idle 呼吸叠加） */
    if (u._act) {
      var el = t - u._act.t0;
      if (el >= u._act.dur || el < -0.2) { u._act = null; u.inner.rotation.x = 0; }
      else {
        var ap = Math.max(0, el) / u._act.dur;
        var aj = Math.sin(ap * Math.PI);
        u.inner.position.y += aj * 0.3;
        u.inner.rotation.x = -aj * 0.22;
      }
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
  /* v189：植被/岩石接入九区+四季色：末尾可选 pal 传数值色（sandbox 换算好线性色）；不传则保持默认色，不增加数量/贴图 */
  G3D.addTree = function (batch, kind, x, y, z, sc, seed, pal) {
    pal = pal || {};
    var tint = treeTint(seed || 1, 1);
    var rot = rand01((seed || 1) * 1.7) * Math.PI * 2;
    if (kind === "pine") {
      /* v189：松改矮圆叠层（3 层扁圆树冠，5×3 低面球，圆润黏土感；三角略增） */
      var pt = pal.trunk != null ? pal.trunk : 0x6b4a2a;
      var p1 = pal.pine1 != null ? pal.pine1 : 0x3f8f5a;
      var p2 = pal.pine2 != null ? pal.pine2 : 0x4a9f66;
      var p3 = pal.pine3 != null ? pal.pine3 : 0x58ab70;
      batch.add(prim.cyl(0.13, 0.19, 0.95, 6), pt, [x, y + 0.475 * sc, z], null, [sc, sc, sc], tint);
      batch.add(prim.sph(0.86, 5, 3), p1, [x, y + 0.98 * sc, z], [0, rot, 0], [sc, 0.64 * sc, sc], tint);
      batch.add(prim.sph(0.66, 5, 3), p2, [x, y + 1.48 * sc, z], [0, rot + 0.5, 0], [sc, 0.62 * sc, sc], tint);
      batch.add(prim.sph(0.47, 5, 3), p3, [x, y + 1.92 * sc, z], [0, rot + 1.0, 0], [sc, 0.62 * sc, sc], tint);
      /* v189b：冬季雪帽改为顶层顶点色（p3 雪白），不新增三角 */
    } else if (kind === "palm") {
      batch.add(prim.cyl(0.13, 0.2, 2.2, 6), pal.trunk != null ? pal.trunk : 0xa9855a, [x, y + 1.05 * sc, z], [0.1, 0, 0.06], [sc, sc, sc], tint);
      var plf = pal.palm != null ? pal.palm : 0x3fa35a;
      for (var k = 0; k < 5; k++) {
        var a = k * Math.PI * 2 / 5 + rot;
        batch.add(prim.sph(0.2, 5, 3), plf, [x + Math.cos(a) * 0.72 * sc, y + 2.12 * sc, z + Math.sin(a) * 0.72 * sc], [0.25, -a, 0], [2.1 * sc, 0.16 * sc, 0.55 * sc], tint);
      }
      batch.add(prim.sph(0.16, 5, 4), pal.nut != null ? pal.nut : 0x6b4a2a, [x, y + 2.0 * sc, z]);
    } else {
      var bt = pal.trunk != null ? pal.trunk : 0x7a5a34;
      var b1 = pal.b1 != null ? pal.b1 : 0x4fa35a;
      var b2 = pal.b2 != null ? pal.b2 : 0x5bb565;
      var b3 = pal.b3 != null ? pal.b3 : 0x3f8f4d;
      /* v189b：春季部分阔叶树把已有右侧树冠改为花簇色（pal.blossom），不加三角、不改数量 */
      var b2c = (pal.blossom != null && ((seed || 1) % 3) === 0) ? pal.blossom : b2;
      batch.add(prim.cyl(0.16, 0.24, 1.4, 6), bt, [x, y + 0.7 * sc, z], null, [sc, sc, sc], tint);
      batch.add(prim.sph(0.95, 7, 5), b1, [x, y + 1.95 * sc, z], [0, rot, 0], [sc, 0.9 * sc, sc], tint);
      batch.add(prim.sph(0.68, 7, 5), b2c, [x + 0.52 * sc, y + 1.58 * sc, z + 0.2 * sc], [0, rot, 0], [sc, sc, sc], tint);
      batch.add(prim.sph(0.62, 7, 5), b3, [x - 0.46 * sc, y + 1.62 * sc, z - 0.24 * sc], [0, rot, 0], [sc, sc, sc], tint);
      /* v189b：冬季雪帽直接用 b1/b2/b3 顶点色，不再加雪球几何 */
    }
  };
  G3D.addBush = function (batch, x, y, z, sc, seed, flower, pal) {
    pal = pal || {};
    var tint = 0.9 + rand01(seed || 1) * 0.2;
    if (flower) {
      batch.add(prim.cyl(0.03, 0.04, 0.4, 4), pal.stem != null ? pal.stem : 0x4a8a3e, [x, y + 0.2 * sc, z], null, [sc, sc, sc]);
      var fc = flower === 2 ? (pal.flower2 != null ? pal.flower2 : 0xffd166) : (pal.flower1 != null ? pal.flower1 : 0xf58fb3);
      /* v189b：花头略放大（同几何/同三角，仅缩放），春季花簇更明显 */
      batch.add(prim.sph(0.17, 5, 4), fc, [x, y + 0.46 * sc, z], null, [sc, sc, sc]);
      batch.add(prim.sph(0.085, 4, 3), 0xfff1a8, [x, y + 0.52 * sc, z]);
    } else {
      var l1 = pal.leaf1 != null ? pal.leaf1 : 0x3f9552;
      var l2 = pal.leaf2 != null ? pal.leaf2 : 0x4aa65c;
      batch.add(prim.sph(0.42, 6, 4), l1, [x, y + 0.3 * sc, z], null, [sc, 0.72 * sc, sc], tint);
      batch.add(prim.sph(0.32, 6, 4), l2, [x + 0.26 * sc, y + 0.36 * sc, z + 0.12 * sc], null, [sc, 0.75 * sc, sc], tint);
      /* v189b：冬季雪点用 leaf2 顶点色，不加几何 */
    }
  };
  G3D.addRock = function (batch, x, y, z, sc, seed, big, pal) {
    pal = pal || {};
    var s = (big ? 1.15 : 0.7) * sc;
    var rot = rand01((seed || 1) * 2.3) * Math.PI * 2;
    var c1 = pal.c1 != null ? pal.c1 : 0x8f979c;
    var c2 = pal.c2 != null ? pal.c2 : 0x7d858b;
    /* v189：平滑圆润岩石（5×3 低面球与旧 ico 同为 20 三角，不增面数；不再硬棱块面） */
    batch.add(prim.sph(0.55, 5, 3), c1, [x, y + 0.33 * s, z], [rot * 0.15, rot, rot * 0.1], [s * 1.15, s * 0.70, s], 0.9 + rand01(seed || 1) * 0.2);
    if (big) batch.add(prim.sph(0.35, 5, 3), c2, [x + 0.5 * s, y + 0.19 * s, z - 0.2 * s], [0.2, rot * 1.4, 0], [s, s * 0.66, s]);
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
  G3D.addGrass = function (batch, x, y, z, sc, seed, pal) {
    pal = pal || {};
    var tint = 0.85 + rand01(seed || 1) * 0.3;
    var g1 = pal.g1 != null ? pal.g1 : 0x7fbb57;
    var g2 = pal.g2 != null ? pal.g2 : 0xa9c95f;
    for (var i = 0; i < 3; i++) {
      batch.add(prim.cone(0.1, 0.62, 3), i === 1 ? g2 : g1, [x + (i - 1) * 0.14 * sc, y + 0.3 * sc, z + (i === 1 ? 0.1 : 0) * sc], [i === 0 ? 0.2 : (i === 2 ? -0.2 : 0), 0, 0], [sc, sc, sc], tint);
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
