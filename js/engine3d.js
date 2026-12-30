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
      proto: { plan: "cera", name: "原角龙", body: 0xb98f5c, belly: 0xf2e4c4, accent: 0xd27f55, horn: 0xf8eed6 },
      /* v192：神兽四象黏土色板（MYTH hue 淡化 + 奶油腹 + 金/青点缀，饱和度 ≤70%，哑光黏土） */
      qinglong: { plan: "spin", name: "青龙", body: 0x4e97a8, belly: 0xf2e8ce, accent: 0xe6b85c, horn: 0xf7ebd4 },
      zhuque: { plan: "pter", name: "朱雀", body: 0xd96c55, belly: 0xf7e6c9, accent: 0xf2c35b, horn: 0xf8e9c8 },
      xuanwu: { plan: "anky", name: "玄武", body: 0x5a8794, belly: 0xefe3c8, accent: 0xe0b968, horn: 0xf2e7ce },
      baihu: { plan: "ther", name: "白虎", body: 0xc9d2d1, belly: 0xf4efde, accent: 0x6f8fa4, horn: 0xf2c35b }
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
  /* v193：写实恐龙材质（PBR 皮肤 roughness .78 / 湿眼 .18，metalness 0；无黏土材质） */
  var realEyeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0 });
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
    /* v198 性能：画面质量档（auto/smooth/quality）+ 自适应 DPR；默认 auto 初始 1.25（像素较 1.5 少约 30%），运行时按帧耗时升降 */
    var _q = "auto";
    try { _q = String((root.localStorage && root.localStorage.getItem("dino_render_quality")) || "auto"); } catch (eQ0) {}
    var _cap = opts.maxDpr || 1.5;
    var _initDpr = _q === "smooth" ? Math.min(1.0, _cap) : (_q === "quality" ? _cap : Math.min(1.25, _cap));
    var _curDpr = Math.min(root.devicePixelRatio || 1, _initDpr);
    renderer.setPixelRatio(_curDpr);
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
      width: 360, height: 300, dpr: _curDpr, maxDpr: _cap,
      /* v198：动态像素比（只改内部缓冲分辨率，不改 CSS 尺寸/画面构图） */
      setDpr: function (d) {
        var cap = (view && view.maxDpr) || _cap;
        var nd = Math.max(0.75, Math.min(cap, Number(d) || 1));
        try { renderer.setPixelRatio(nd); renderer.setSize(view.width, view.height, false); } catch (eD) {}
        view.dpr = nd; return nd;
      },
      resize: function (w, h) {
        w = Math.max(1, Math.round(w || 360)); h = Math.max(1, Math.round(h || 300));
        view.width = w; view.height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
      },
      render: function () { renderer.render(scene, camera); },
      /* v198：方向光阴影分档（quality 2048 / auto 1024 / smooth 关闭）；阴影相机跟随玩家 ±40m，由沙盒控制刷新频率 */
      setShadowMode: function (on, size) {
        try {
          if (on && !renderer.shadowMap.enabled) renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = T.PCFShadowMap || T.PCFSoftShadowMap || 1;
          sun.castShadow = !!on;
          if (on) {
            var sz = size || 1024;
            if (sun.shadow.mapSize.x !== sz) {
              sun.shadow.mapSize.set(sz, sz);
              if (sun.shadow.map) { try { sun.shadow.map.dispose(); } catch (eSm) {} sun.shadow.map = null; }
            }
            var cam = sun.shadow.camera;
            cam.left = -40; cam.right = 40; cam.top = 40; cam.bottom = -40; cam.near = 1; cam.far = 180;
            if (cam.updateProjectionMatrix) cam.updateProjectionMatrix();
            sun.shadow.bias = -0.0006;
            renderer.shadowMap.autoUpdate = false;
          }
          scene.traverse(function (o) {
            if (!o.isMesh && !o.isSkinnedMesh) return;
            var ms = Array.isArray(o.material) ? o.material : [o.material];
            for (var i = 0; i < ms.length; i++) { if (ms[i]) ms[i].needsUpdate = true; }
          });
          return true;
        } catch (eSh) { return false; }
      },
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
  /* v193：写实恐龙自然体色（反荫蔽：背深腹浅、自然棕绿灰、土色/骨色；不粉彩不荧光） */
  var REAL_PAL = {
    ther: { body: 0x524d3a, belly: 0xa69674, accent: 0x75452d, horn: 0xd0c19c, dark: 0x22231a },
    cera: { body: 0x636856, belly: 0xc2b698, accent: 0x8a5438, horn: 0xd4c6a4, dark: 0x292d24 },
    pter: { body: 0x6f665e, belly: 0xc2b195, accent: 0x8c5741, horn: 0xd6c7a9, dark: 0x332f2b },
    steg: { body: 0x6a654e, belly: 0xb8aa8c, accent: 0x92563b, horn: 0xd2c6a8, dark: 0x343329 },
    rapt: { body: 0x6e5c4a, belly: 0xbaaa8d, accent: 0x8b5e3d, horn: 0xd2c5a6, dark: 0x39312a },
    anky: { body: 0x706b56, belly: 0xb8ac8e, accent: 0x8a5c3e, horn: 0xd2c7aa, dark: 0x343227 },
    spin: { body: 0x5f6757, belly: 0xb8ae93, accent: 0x87573c, horn: 0xd4c8a9, dark: 0x2f342b },
    saur: { body: 0x6c6f5b, belly: 0xbcb396, accent: 0x7f5b3f, horn: 0xd0c7aa, dark: 0x34362c }
  };
  var REAL_PROTO = {
    tyranno: { body: 0x504b38, belly: 0xa39372, accent: 0x76452d, horn: 0xd0c19c, dark: 0x23241b },
    tricera: { body: 0x646a58, belly: 0xc2b598, accent: 0x8b5539, horn: 0xd4c6a4, dark: 0x2c3026 },
    pteranodon: { body: 0x6e655d, belly: 0xc2b195, accent: 0x8c5741, horn: 0xd6c7a9, dark: 0x35302b }
  };
  function realPaletteFor(plan, seed, hue) {
    var sid = clayBSpecies(seed);
    var base = REAL_PAL[plan] || REAL_PAL.ther;
    var p = REAL_PROTO[sid] || base;
    var body = p.body, accent = p.accent;
    /* 同骨架非对版物种：按 hue 做很轻的自然冷暖偏移（仍保持低饱和土色） */
    if (!REAL_PROTO[sid] && hue != null && isFinite(hue)) {
      var h = (((Number(hue) % 360) + 360) % 360) / 360;
      var warm = new T.Color().setHSL(h, 0.22, 0.36).getHex();
      body = mixHex(p.body, warm, 0.16);
      accent = mixHex(p.accent, warm, 0.12);
    }
    return { body: body, belly: p.belly, accent: accent, horn: p.horn, dark: p.dark || mixHex(p.body, 0x1e1e18, 0.55), clayProto: null, real: true };
  }
  G3D.realPaletteFor = realPaletteFor;
  /* v184：B 批黏土物种 id 识别（兼容 seed 后缀：baryonyx:12 / pachy3 / 世界野龙种子等；避免前缀误命中其它单词）
     v185：加入重出的旧 4 张成年（tricera/stego/raptor/pterodactyl），黏土模式统一走同源程序化体
     v186：加入成年霸王龙/无齿翼龙（tyranno/pteranodon），黏土模式不再加载旧 GLB 或旧内嵌 data URL */
  function clayBSpecies(seed) {
    var sid = String(seed == null ? "" : seed);
    var names = ["baryonyx", "dilopho", "tuojiang", "pachy", "proto", "tricera", "stego", "raptor", "pterodactyl", "tyranno", "pteranodon", "qinglong", "zhuque", "xuanwu", "baihu"];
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
  /* v194：写实高模霸王龙（AnimalAnimator CC BY 4.0，prepared 4.7MB）独立模板缓存；走专用 loader/rig，
     不复用旧 loadDinoModel/makeRig/rigMaterial/realSkinGeometry/addRealRigEyes/buildRigDecor 流程。 */
  var HERO_TREX_ENABLED = true;
  var HERO_TREX_FILE = "tyrannosaurus-rex_prepared.glb";
  var HERO_TREX_LOD_FILE = "tyrannosaurus-rex_lod.glb";
  /* v196：写实三角龙 Grab3D CC0 减面高模（26k，自动绑骨+程序步态；由 heroTricera 显式标记，只用于 speciesId=tricera） */
  var HERO_TRICERA_ENABLED = true;
  var HERO_TRICERA_FILE = "tricera_web.glb";
  var HERO_TRICERA_LOD_FILE = "tricera_lod.glb";
  var HERO_TRICERA_TARGET_H = 3.02;   /* 站高约 3.0m（源 4.08m） */
  var HERO_TRICERA_TARGET_D = 7.90;   /* 体长约 7.9m（源 8.49m；轻拉长以贴近大世界比例） */
  var heroTriceraTpl = null, heroTriceraPending = null, heroTriceraBroken = null;
  var heroTriceraLodTpl = null, heroTriceraLodPending = null, heroTriceraLodBroken = null;
  /* v197：写实剑龙 Grab3D CC0 减面高模（27k，背板/尾刺刚性自动绑骨+程序步态；仅 speciesId=stego） */
  var HERO_STEGO_ENABLED = true;
  var HERO_STEGO_FILE = "stego_web.glb";
  var HERO_STEGO_LOD_FILE = "stego_lod.glb";
  var HERO_STEGO_TARGET_H = 3.00;   /* 站高 3.0m（源 3.92m） */
  var HERO_STEGO_TARGET_D = 7.60;   /* 体长 7.6m（源 9.0m） */
  var heroStegoTpl = null, heroStegoPending = null, heroStegoBroken = null;
  var heroStegoLodTpl = null, heroStegoLodPending = null, heroStegoLodBroken = null;
  var HERO_TREX_SCALE = 9.0; /* v194 比例 C：满尺寸 72%（高≈3.78m、长≈8.99m），与现营地/其他旧模型折中；野生成年/驯养同步高模 */
  var HERO_TREX_EYE_TINT = 0x8a6a42; /* 橙红眼 → 深琥珀褐（材质 tint） */
  var heroTrexTpl = null, heroTrexPending = null, heroTrexBroken = null;
  var heroTrexLodTpl = null, heroTrexLodPending = null, heroTrexLodBroken = null;
  /* v194：默认隐藏旧 3D 幼年/机甲/究极卡通模型（回退到成年写实/旧低模）；true 可回滚旧 5 阶段 3D 构建。 */
  var REAL_STAGE3D = false;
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

  /* ---------- v194：AnimalAnimator 霸王龙真高模专用 loader / rig ---------- */
  function heroWebpOK() {
    try {
      if (!root.document || !root.document.createElement) return false;
      var cv = root.document.createElement("canvas");
      if (!cv || typeof cv.toDataURL !== "function") return false;
      return String(cv.toDataURL("image/webp")).indexOf("data:image/webp") === 0;
    } catch (e) { return false; }
  }
  function prepareHeroTrexTemplate(gltf) {
    if (!gltf || !gltf.scene) return;
    gltf.scene.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      var ms = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i]; if (!m) continue;
        var nm = String(m.name || "");
        if (/Eye_Baked/i.test(nm)) {
          if (!m.__heroEyeTint) { try { m.color.setHex(HERO_TREX_EYE_TINT); } catch (e0) {} m.__heroEyeTint = true; }
          o.renderOrder = Math.max(o.renderOrder || 0, 1);
        } else if (/Eye_Cornea/i.test(nm)) {
          m.transparent = true;
          m.depthWrite = false;
          if (m.opacity == null || m.opacity > 0.5) m.opacity = 0.16;
          o.renderOrder = Math.max(o.renderOrder || 0, 2);
        }
      }
    });
  }
  function loadHeroTrexModel() {
    if (heroTrexTpl) return Promise.resolve(heroTrexTpl);
    if (heroTrexBroken) return Promise.reject(heroTrexBroken);
    if (heroTrexPending) return heroTrexPending;
    heroTrexPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) {
        heroTrexBroken = new Error("hero trex unavailable"); heroTrexPending = null; reject(heroTrexBroken); return;
      }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_TREX_FILE, function (gltf) {
          try { prepareHeroTrexTemplate(gltf); } catch (ePrep) {}
          heroTrexTpl = gltf; heroTrexPending = null; resolve(gltf);
        }, undefined, function (err) {
          heroTrexBroken = err || new Error("hero trex load failed"); heroTrexPending = null; reject(heroTrexBroken);
        });
      } catch (e) {
        heroTrexBroken = e || new Error("hero trex load threw"); heroTrexPending = null; reject(heroTrexBroken);
      }
    });
    return heroTrexPending;
  }
  /* v198：贴图 LOD 模板（1K/512，同几何/骨骼结构；供野生/非当前坐骑/预览用，降低显存） */
  function loadHeroTrexLodModel() {
    if (heroTrexLodTpl) return Promise.resolve(heroTrexLodTpl);
    if (heroTrexLodBroken) return Promise.reject(heroTrexLodBroken);
    if (heroTrexLodPending) return heroTrexLodPending;
    heroTrexLodPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) { heroTrexLodBroken = new Error("hero trex lod unavailable"); heroTrexLodPending = null; reject(heroTrexLodBroken); return; }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_TREX_LOD_FILE, function (gltf) {
          try { prepareHeroTrexTemplate(gltf); } catch (ePrep) {}
          heroTrexLodTpl = gltf; heroTrexLodPending = null; resolve(gltf);
        }, undefined, function (err) { heroTrexLodBroken = err || new Error("hero trex lod load failed"); heroTrexLodPending = null; reject(heroTrexLodBroken); });
      } catch (e) { heroTrexLodBroken = e || new Error("hero trex lod load threw"); heroTrexLodPending = null; reject(heroTrexLodBroken); }
    });
    return heroTrexLodPending;
  }
  function heroBoneKey(n) {
    var k = normBoneName(n);
    return k.indexOf("def") === 0 ? k.slice(3) : k;
  }
  function makeHeroTrexRig(rootObj, gltf, opts) {
    opts = opts || {};
    var u = rootObj && rootObj.userData; if (!u || !gltf || !gltf.scene) return null;
    var plan = "ther";
    /* 清理可能已存在的旧帧/旧 wrap（例如先回退旧 GLB 后又拿到高模） */
    var oldRig = u.rigged;
    if (oldRig && oldRig.wrap && oldRig.wrap.parent === rootObj) { try { rootObj.remove(oldRig.wrap); } catch (eOld) {} }
    var model = T.SkeletonUtils.clone(gltf.scene);
    model.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(model);
    var size = box.getSize(new T.Vector3());
    var k = HERO_TREX_SCALE;
    var wrap = new T.Group(), holder = new T.Group();
    holder.add(model);
    model.scale.setScalar(k);
    model.position.set(-(box.min.x + box.max.x) * 0.5 * k, -box.min.y * k, -(box.min.z + box.max.z) * 0.5 * k);
    wrap.add(holder);
    if (u.inner) u.inner.visible = false;
    /* 放大脚底软影，匹配真实体型 */
    try {
      var shMul = k / 4.4;
      for (var ci = 0; ci < rootObj.children.length; ci++) {
        var ch = rootObj.children[ci];
        if (ch && ch.isMesh && ch.material === blobMat) { ch.scale.set(shMul, 1.18 * shMul, shMul); break; }
      }
    } catch (eSh) {}
    rootObj.add(wrap);
    rootObj.scale.setScalar(opts.scale || 1);
    var mixer = new T.AnimationMixer(model);
    var actions = {};
    (gltf.animations || []).forEach(function (clip) {
      var role = clipRole(clip.name);
      if (role && !actions[role]) actions[role] = mixer.clipAction(clip);
    });
    if (!actions.run && actions.walk) actions.run = actions.walk;
    if (!actions.jump && actions.attack) actions.jump = actions.attack;
    if (actions.idle) actions.idle.play();
    /* 骨骼名 DEF- 前缀归一 + 别名；只读绑定，不做缩放/替换 */
    var bones = {};
    model.traverse(function (o) {
      if (!o.isBone) return;
      var key = heroBoneKey(o.name);
      if (key && !bones[key]) bones[key] = o;
    });
    function bpick(names) { for (var i = 0; i < names.length; i++) { var b = bones[names[i]]; if (b) return b; } return null; }
    var tailChain = [];
    for (var ti = 1; ti <= 12; ti++) { var tb = bones["tail" + (ti < 10 ? "0" : "") + ti]; if (tb) tailChain.push(tb); }
    var boneList = {
      head: bpick(["head"]), jaw: bpick(["jaw"]), eyeL: bpick(["eyel"]), eyeR: bpick(["eyer"]),
      spine: bpick(["spine02", "spine03", "spine01"]), hips: bpick(["pelvis"]), back: bpick(["spine04", "spine03"]),
      tail: tailChain[0] || null, tailChain: tailChain,
      handR: bpick(["handr"]), handL: bpick(["handl"]),
      legR: bpick(["thighr"]), legL: bpick(["thighl"]),
      shinR: bpick(["shinr"]), shinL: bpick(["shinl"]),
      footR: bpick(["metatarsusr"]), footL: bpick(["metatarsusl"]),
      foldLegs: [], flyWings: [], rings: []
    };
    var dims = { w: size.x * k, h: size.y * k, d: size.z * k };
    /* 鞍座：在背脊最高处略下，按真实模型采样比例（raw 背脊 y≈0.375–0.39 / 高0.42，z≈0.03） */
    var seatY = dims.h * 0.86, seatZ = dims.d * 0.03;
    var rig = {
      model: model, holder: holder, wrap: wrap, mixer: mixer, actions: actions, clay: false, plan: plan,
      current: actions.idle ? "idle" : "", currentAction: actions.idle || null,
      animTime: 0, lastT: null, oneShot: null, tiredAnim: null,
      dims: dims, k: k, sx: 1, sy: 1, sz: 1, stage: 2, plan: plan,
      boneList: boneList, chain: [], decor: null, gearRoot: null, gearSlots: null,
      hero: true, heroTrex: true, jawBone: boneList.jaw, seat: { y: seatY, z: seatZ },
      topBins: null, gearScale: 1, headBoost: 1
    };
    u.rigged = rig;
    u.heroTrex = true; u.real = true; u.stage = 2; u.plan = plan;
    markNoCull(rootObj);
    return rig;
  }
  function applyHeroTrexTweaks(r) {
    if (!r || !r.heroTrex) return;
    var jb = r.jawBone; if (!jb) return;
    var atk = r.actions.attack || r.actions.jump;
    var isAttack = !!(atk && r.currentAction === atk && (r.current === "attack" || r.current === "jump"));
    if (isAttack) {
      var clip = atk.getClip ? atk.getClip() : null;
      var dur = (clip && clip.duration) || 4;
      var p = clamp(((atk.time != null ? atk.time : 0) % dur) / dur, 0, 1);
      var open = 0.85 * Math.pow(Math.sin(Math.PI * p), 0.75);
      jb.rotation.x -= open; /* 负向张嘴，Attack 中段大张嘴露牙 */
    } else {
      /* v195 修复：实测旋转到 +0.58rad 才真正合嘴（仅把 0.07 的动画值留给骨骼仍会露舌/露牙） */
      if (jb.rotation.x < 0.58) jb.rotation.x = 0.58;
    }
  }
  /* ---------- v196：Grab3D 三角龙高模专用 loader / 自动绑骨 / 程序化步态 ---------- */
  function heroTriceraUnsupported() { return false; }
  function prepareHeroTriceraTemplate(gltf) {
    if (!gltf || !gltf.scene) return;
    gltf.scene.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      var ms = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i]; if (!m) continue;
        m.skinning = true; m.side = T.DoubleSide; m.needsUpdate = true;
      }
    });
  }
  function loadHeroTriceraModel() {
    if (heroTriceraTpl) return Promise.resolve(heroTriceraTpl);
    if (heroTriceraBroken) return Promise.reject(heroTriceraBroken);
    if (heroTriceraPending) return heroTriceraPending;
    heroTriceraPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) { heroTriceraBroken = new Error("hero tricera unavailable"); heroTriceraPending = null; reject(heroTriceraBroken); return; }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_TRICERA_FILE, function (gltf) {
          try { prepareHeroTriceraTemplate(gltf); } catch (ePrep) {}
          heroTriceraTpl = gltf; heroTriceraPending = null; resolve(gltf);
        }, undefined, function (err) {
          heroTriceraBroken = err || new Error("hero tricera load failed"); heroTriceraPending = null; reject(heroTriceraBroken);
        });
      } catch (e) {
        heroTriceraBroken = e || new Error("hero tricera load threw"); heroTriceraPending = null; reject(heroTriceraBroken);
      }
    });
    return heroTriceraPending;
  }
  function loadHeroTriceraLodModel() {
    if (heroTriceraLodTpl) return Promise.resolve(heroTriceraLodTpl);
    if (heroTriceraLodBroken) return Promise.reject(heroTriceraLodBroken);
    if (heroTriceraLodPending) return heroTriceraLodPending;
    heroTriceraLodPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) { heroTriceraLodBroken = new Error("hero tricera lod unavailable"); heroTriceraLodPending = null; reject(heroTriceraLodBroken); return; }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_TRICERA_LOD_FILE, function (gltf) {
          try { prepareHeroTriceraTemplate(gltf); } catch (ePrep) {}
          heroTriceraLodTpl = gltf; heroTriceraLodPending = null; resolve(gltf);
        }, undefined, function (err) { heroTriceraLodBroken = err || new Error("hero tricera lod load failed"); heroTriceraLodPending = null; reject(heroTriceraLodBroken); });
      } catch (e) { heroTriceraLodBroken = e || new Error("hero tricera lod load threw"); heroTriceraLodPending = null; reject(heroTriceraLodBroken); }
    });
    return heroTriceraLodPending;
  }
  function heroBackSampleY(posA, localZ, halfW, halfZ) {
    var best = -1;
    for (var i = 0; i < posA.count; i++) {
      var x = posA.getX(i), z = posA.getZ(i);
      if (Math.abs(x) <= halfW && Math.abs(z - localZ) <= halfZ) { var y = posA.getY(i); if (y > best) best = y; }
    }
    return best > 0 ? best : 2.4;
  }
  function _tcSstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function triceraWeights(x, y, z) {
    var ax = Math.abs(x), sideKey = x >= 0 ? "R" : "L";
    var body = {}, anchors = [["tail3", -3.9], ["tail2", -3.05], ["tail1", -2.15], ["hips", -0.85], ["chest", 0.8], ["neck", 2.15], ["head", 3.25]];
    var zz = z; if (z > 1.85 && y > 2.25) zz = Math.max(zz, 3.2);
    var found = false;
    for (var i = 0; i < anchors.length - 1; i++) {
      var a = anchors[i], b = anchors[i + 1];
      if (zz >= a[1] && zz <= b[1]) { var t = (zz - a[1]) / (b[1] - a[1]); body[a[0]] = 1 - t; body[b[0]] = t; found = true; break; }
    }
    if (!found) body[zz < anchors[0][1] ? anchors[0][0] : anchors[anchors.length - 1][0]] = 1;
    var isFront = z > 0.15, key = isFront ? (sideKey === "R" ? "FL" : "FR") : (sideKey === "R" ? "HL" : "HR");
    var legF = _tcSstep(0.22, 0.50, ax) * _tcSstep(1.95, 1.35, y) * _tcSstep(-2.25, -1.85, z) * (1 - _tcSstep(1.85, 2.25, z));
    if (legF > 0.001) {
      var foot = 1 - _tcSstep(0.38, 0.78, y), upper = _tcSstep(1.02, 1.48, y), lower = Math.max(0, 1 - foot - upper);
      for (var k in body) body[k] = body[k] * (1 - legF * 0.86);
      var lw = {}; lw["leg" + key + "_upper"] = upper * legF; lw["leg" + key + "_lower"] = lower * legF; lw["leg" + key + "_foot"] = foot * legF;
      for (var k2 in lw) if (lw[k2] > 1e-4) body[k2] = lw[k2];
    }
    return body;
  }
  function makeHeroTriceraRig(rootObj, gltf, opts) {
    opts = opts || {};
    var u = rootObj && rootObj.userData; if (!u || !gltf || !gltf.scene) return null;
    var plan = "cera";
    var oldRig = u.rigged;
    if (oldRig && oldRig.wrap && oldRig.wrap.parent === rootObj) { try { rootObj.remove(oldRig.wrap); } catch (eOld) {} }
    var model = T.SkeletonUtils && T.SkeletonUtils.clone ? T.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    model.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3());
    var baseSc = Number(opts.scale) || 1;
    var kY = HERO_TRICERA_TARGET_H / Math.max(0.01, size.y * baseSc);
    var kX = kY, kZ = HERO_TRICERA_TARGET_D / Math.max(0.01, size.z * baseSc);
    var mesh = null; model.traverse(function (o) { if (!mesh && o.isMesh) mesh = o; });
    if (!mesh || !T.SkinnedMesh) return null;
    var geo = mesh.geometry.clone();
    var bones = {}, allBones = [];
    function mkBone(name, parent, wp) {
      var b = new T.Bone(); b.name = name;
      var pp = parent && parent.userData && parent.userData.wp ? parent.userData.wp : [0, 0, 0];
      b.position.set(wp[0] - pp[0], wp[1] - pp[1], wp[2] - pp[2]);
      b.userData = { wp: wp.slice(), restPos: b.position.clone(), restQuat: b.quaternion.clone() };
      if (parent) parent.add(b);
      bones[name] = b; allBones.push(b); return b;
    }
    var rootBone = mkBone("root", null, [0, 2.0, 0]);
    var defs = [
      ["hips", "root", [0, 2.02, -0.85]], ["chest", "hips", [0, 2.1, 0.8]], ["neck", "chest", [0, 2.2, 2.15]], ["head", "neck", [0, 2.6, 3.25]],
      ["tail1", "hips", [0, 1.9, -2.15]], ["tail2", "tail1", [0, 1.65, -3.05]], ["tail3", "tail2", [0, 1.42, -3.95]],
      ["legFL_upper", "chest", [0.82, 1.65, 1.2]], ["legFL_lower", "legFL_upper", [0.82, 0.95, 1.18]], ["legFL_foot", "legFL_lower", [0.82, 0.3, 1.15]],
      ["legFR_upper", "chest", [-0.82, 1.65, 1.2]], ["legFR_lower", "legFR_upper", [-0.82, 0.95, 1.18]], ["legFR_foot", "legFR_lower", [-0.82, 0.3, 1.15]],
      ["legHL_upper", "hips", [0.88, 1.68, -1.3]], ["legHL_lower", "legHL_upper", [0.88, 0.95, -1.32]], ["legHL_foot", "legHL_lower", [0.88, 0.3, -1.34]],
      ["legHR_upper", "hips", [-0.88, 1.68, -1.3]], ["legHR_lower", "legHR_upper", [-0.88, 0.95, -1.32]], ["legHR_foot", "legHR_lower", [-0.88, 0.3, -1.34]]
    ];
    for (var di = 0; di < defs.length; di++) { var d = defs[di]; mkBone(d[0], d[1] === "root" ? rootBone : bones[d[1]], d[2]); }
    /* 自动蒙皮权重（与 v196 原型同一套算法：z 体段插值 + 四腿 x/y/z 区域平滑衰减） */
    var posA = geo.attributes.position, nV = posA.count;
    var si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
    var idxOf = {}; allBones.forEach(function (b, i) { idxOf[b.name] = i; });
    for (var vi = 0; vi < nV; vi++) {
      var w = triceraWeights(posA.getX(vi), posA.getY(vi), posA.getZ(vi)), arr = [];
      for (var bn in w) { if (w[bn] > 1e-4 && idxOf[bn] != null) arr.push([idxOf[bn], w[bn]]); }
      arr.sort(function (a, b) { return b[1] - a[1]; });
      var sum = 0, m = Math.min(4, arr.length); for (var j = 0; j < m; j++) sum += arr[j][1];
      if (sum <= 1e-6) { arr = [[idxOf.root || 0, 1]]; sum = 1; m = 1; }
      for (var j2 = 0; j2 < 4; j2++) { if (j2 < m) { si[vi * 4 + j2] = arr[j2][0]; sw[vi * 4 + j2] = arr[j2][1] / sum; } else { si[vi * 4 + j2] = 0; sw[vi * 4 + j2] = 0; } }
    }
    geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new T.Float32BufferAttribute(sw, 4));
    var mat = mesh.material && mesh.material.clone ? mesh.material.clone() : mesh.material;
    if (mat) { mat.skinning = true; mat.side = T.DoubleSide; mat.needsUpdate = true; }
    var wrap = new T.Group();
    wrap.scale.set(kX, kY, kZ);
    wrap.add(rootBone);
    wrap.updateMatrixWorld(true);
    var sm = new T.SkinnedMesh(geo, mat); sm.frustumCulled = false; wrap.add(sm); wrap.updateMatrixWorld(true);
    var skel = new T.Skeleton(allBones); sm.bind(skel); sm.updateMatrixWorld(true);
    if (u.inner) u.inner.visible = false;
    try {
      for (var ci = 0; ci < rootObj.children.length; ci++) {
        var ch = rootObj.children[ci];
        if (ch && ch.isMesh && ch.material === blobMat) { ch.scale.set(1.15, 1.15, 1.15); break; }
      }
    } catch (eSh2) {}
    rootObj.add(wrap);
    /* 隐藏旧程序化底座的全部残留（inner/装饰/背刺/旧鞍具等），只保留 wrap 与脚底软影 */
    try {
      for (var oi = 0; oi < rootObj.children.length; oi++) {
        var oc = rootObj.children[oi];
        if (!oc || oc === wrap) continue;
        if (oc.isMesh && oc.material === blobMat) continue;
        /* v199 P0：高模异步就绪时 humanObj（小探险家）已挂在 mountObj 下，绝不能被旧底座隐藏循环一起隐藏！ */
        if (oc.userData && oc.userData.clay && oc.userData.rig) { oc.visible = true; continue; }
        oc.visible = false;
      }
    } catch (eHideOld) {}
    rootObj.scale.setScalar(opts.scale || 1);
    var dims = { w: size.x * kX * baseSc, h: size.y * kY * baseSc, d: size.z * kZ * baseSc };
    /* v198 最终：鞍具贴颈盾后真实背脊（世界 z=-1.05），厚鞍垫桥接到骑手；骑手髋部抬到颈盾顶(3.0m)之上≈3.15m */
    var backLocalZ = -1.05 / Math.max(0.01, kZ * baseSc);
    var saddleWorldY = heroBackSampleY(posA, backLocalZ, 0.26, 0.16) * kY * baseSc + 0.05;
    var seat = { y: saddleWorldY / baseSc, z: -1.05 / baseSc };
    var riderSeat = { y: seat.y + 0.35 / Math.max(0.01, baseSc), z: -1.05 / baseSc }; /* 小鞍座 0.35m（非高塔）+ 骑手放大 1.65，露出颈盾上方躯干/手臂/头 */
    var rig = {
      model: mesh, holder: null, wrap: wrap, mesh: sm, skeleton: skel, bones: bones, mixer: null, actions: {},
      current: "idle", currentAction: null, animTime: 0, lastT: null, oneShot: null, tiredAnim: null,
      dims: dims, k: kY, sx: kX, sy: kY, sz: kZ, stage: 2, plan: plan,
      boneList: { head: bones.head, spine: bones.chest, hips: bones.hips, tail: bones.tail1, tailChain: [bones.tail1, bones.tail2, bones.tail3], foldLegs: [], flyWings: [], rings: [] },
      chain: [], decor: null, gearRoot: null, gearSlots: null,
      hero: true, heroTrex: false, heroTricera: true, jawBone: null, seat: seat, riderSeat: riderSeat,
      topBins: null, gearScale: 1, headBoost: 1,
      triPhase: 0, triGait: "idle", triT: 0, triDims: dims
    };
    u.rigged = rig; u.heroTricera = true; u.real = true; u.stage = 2; u.plan = plan;
    markNoCull(rootObj);
    return rig;
  }
  function resetTriBones(r) {
    var b = r.bones;
    for (var k in b) { if (!b[k] || !b[k].userData) continue; var bn = b[k]; bn.position.copy(bn.userData.restPos); bn.quaternion.copy(bn.userData.restQuat); }
    r.wrap.position.set(0, 0, 0);
  }
  function setTriLegPose(r, key, ph, amp, lift) {
    var b = r.bones; var up = b["leg" + key + "_upper"], low = b["leg" + key + "_lower"], foot = b["leg" + key + "_foot"];
    if (!up || !low || !foot) return;
    var sw = Math.sin(ph), cs = Math.cos(ph);
    up.rotation.x = -sw * amp;
    /* v196 修复：只在摆动相（cos>0 前摆）抬脚，且只屈膝/肘很小角度；支撑相保持承重伸直，避免前肢折叠贴地/交叉 */
    var swing = Math.max(0, cs);
    var knee = swing * lift + Math.max(0, -sw) * lift * 0.08;
    low.rotation.x = knee;
    foot.rotation.x = -(up.rotation.x + low.rotation.x) * 0.62;
  }
  function poseHeroTricera(r, dt, moving, speed, tired) {
    var run = false, gait = "idle";
    if (moving && !tired) { run = Number(speed) > 1.85; gait = run ? "run" : "walk"; }
    var period = gait === "run" ? 0.78 : 1.4; /* P0：Walk 1.4s、Run 0.78s */
    /* v197：Sprint 共用相位缩放——按实际速度/基准 Run 速度缩放推进（三角龙基准 Run 2.55；2.9 时 ×1.137） */
    if (gait === "idle") r.triPhase += dt * 1.3;
    else if (gait === "walk") r.triPhase += dt * (Math.PI * 2 / 1.4);
    else r.triPhase += dt * (Math.PI * 2 / 0.78) * clamp((Number(speed) || 2.55) / 2.55, 0.55, 1.5);
    if (r.triPhase > Math.PI * 200) r.triPhase -= Math.PI * 2;
    r.triGait = gait; r.current = gait;
    resetTriBones(r);
    var b = r.bones, ph = r.triPhase;
    if (gait === "idle") {
      r.wrap.position.y = Math.sin(ph) * 0.012;
      if (b.chest) { b.chest.rotation.x = Math.sin(ph) * 0.014; b.chest.rotation.y = Math.sin(ph * 0.5) * 0.014; }
      if (b.neck) b.neck.rotation.x = Math.sin(ph + 0.5) * 0.026;
      if (b.head) { b.head.rotation.x = Math.sin(ph + 0.9) * 0.022; b.head.rotation.y = Math.sin(ph * 0.55) * 0.04; }
      if (b.tail1) { b.tail1.rotation.y = Math.sin(ph * 0.85) * 0.09; b.tail2.rotation.y = Math.sin(ph * 0.85 - 0.55) * 0.12; b.tail3.rotation.y = Math.sin(ph * 0.85 - 1.1) * 0.15; }
    } else {
      /* P0-2 修复：Walk amp .40/lift .14，Run amp .48/lift .20；支撑相腿伸直承重，不伏身、不折叠拖行、不交叉 */
      var amp = run ? 0.345 : 0.29, lift = run ? 0.16 : 0.12; /* P0-2 步幅-速度匹配：v*T/(4R) → walk≈0.27/run≈0.34，估算支撑相滑移 ≤5cm */
      setTriLegPose(r, "FL", ph, amp, lift); setTriLegPose(r, "HR", ph, amp, lift);
      setTriLegPose(r, "FR", ph + Math.PI, amp, lift); setTriLegPose(r, "HL", ph + Math.PI, amp, lift);
      r.wrap.position.y = (run ? 0.060 : 0.035) * Math.abs(Math.sin(ph)) + (run ? 0.010 : -0.012); /* Run 重心始终高于 Walk */
      if (b.chest) { b.chest.rotation.x = (run ? -0.012 : 0.014) + Math.sin(ph * 2) * 0.015; b.chest.rotation.z = Math.sin(ph) * (run ? 0.024 : 0.018); }
      if (b.hips) b.hips.rotation.y = Math.sin(ph) * (run ? 0.025 : 0.016);
      if (b.neck) b.neck.rotation.x = (run ? -0.015 : -0.008) + Math.sin(ph * 2 + 0.4) * (run ? 0.022 : 0.018);
      if (b.head) b.head.rotation.x = Math.sin(ph * 2 + 0.8) * (run ? 0.02 : 0.016);
      if (b.tail1) { b.tail1.rotation.y = Math.sin(ph - 0.4) * (run ? 0.18 : 0.13); b.tail1.rotation.x = run ? 0.03 : 0.015; }
      if (b.tail2) b.tail2.rotation.y = Math.sin(ph - 0.9) * (run ? 0.22 : 0.16);
      if (b.tail3) b.tail3.rotation.y = Math.sin(ph - 1.4) * (run ? 0.26 : 0.19);
    }
  }
  /* ---------- v197：Grab3D 剑龙高模专用 loader / 自动绑骨（背板+尾刺刚性）/ 程序步态 ---------- */
  function prepareHeroStegoTemplate(gltf) {
    if (!gltf || !gltf.scene) return;
    gltf.scene.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      var ms = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (!m) continue; m.skinning = true; m.side = T.DoubleSide; m.needsUpdate = true; }
    });
  }
  function loadHeroStegoModel() {
    if (heroStegoTpl) return Promise.resolve(heroStegoTpl);
    if (heroStegoBroken) return Promise.reject(heroStegoBroken);
    if (heroStegoPending) return heroStegoPending;
    heroStegoPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) { heroStegoBroken = new Error("hero stego unavailable"); heroStegoPending = null; reject(heroStegoBroken); return; }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_STEGO_FILE, function (gltf) {
          try { prepareHeroStegoTemplate(gltf); } catch (ePrep) {}
          heroStegoTpl = gltf; heroStegoPending = null; resolve(gltf);
        }, undefined, function (err) { heroStegoBroken = err || new Error("hero stego load failed"); heroStegoPending = null; reject(heroStegoBroken); });
      } catch (e) { heroStegoBroken = e || new Error("hero stego load threw"); heroStegoPending = null; reject(heroStegoBroken); }
    });
    return heroStegoPending;
  }
  function loadHeroStegoLodModel() {
    if (heroStegoLodTpl) return Promise.resolve(heroStegoLodTpl);
    if (heroStegoLodBroken) return Promise.reject(heroStegoLodBroken);
    if (heroStegoLodPending) return heroStegoLodPending;
    heroStegoLodPending = new Promise(function (resolve, reject) {
      if (!canUseModels()) { heroStegoLodBroken = new Error("hero stego lod unavailable"); heroStegoLodPending = null; reject(heroStegoLodBroken); return; }
      try {
        new T.GLTFLoader().load(MODEL_DIR + HERO_STEGO_LOD_FILE, function (gltf) {
          try { prepareHeroStegoTemplate(gltf); } catch (ePrep) {}
          heroStegoLodTpl = gltf; heroStegoLodPending = null; resolve(gltf);
        }, undefined, function (err) { heroStegoLodBroken = err || new Error("hero stego lod load failed"); heroStegoLodPending = null; reject(heroStegoLodBroken); });
      } catch (e) { heroStegoLodBroken = e || new Error("hero stego lod load threw"); heroStegoLodPending = null; reject(heroStegoLodBroken); }
    });
    return heroStegoLodPending;
  }
  function stegoWeights(x, y, z) {
    var ax = Math.abs(x), sideKey = x >= 0 ? "R" : "L";
    /* 背板刚性：高背、|x|窄（板状）→ 单骨 hips/chest，不混合，避免背板撕裂 */
    if (y > 2.32 && ax < 0.34 && z > -2.55 && z < 1.95) { var pw = {}; if (z > -0.35) pw.chest = 1; else pw.hips = 1; return pw; }
    /* 尾刺/尾锤刚性：z<-3.45 且外露（y>0.85 或 |x|>0.28）→ 单骨 tail3，不弯刺/不穿地 */
    if (z < -3.45 && (y > 0.85 || ax > 0.28)) { var tw = {}; tw.tail3 = 1; return tw; }
    var body = {}, anchors = [["tail3", -4.15], ["tail2", -3.25], ["tail1", -2.25], ["hips", -0.85], ["chest", 0.85], ["neck", 2.85], ["head", 3.85]];
    var zz = z, found = false;
    for (var i = 0; i < anchors.length - 1; i++) { var a = anchors[i], b = anchors[i + 1]; if (zz >= a[1] && zz <= b[1]) { var t = (zz - a[1]) / (b[1] - a[1]); body[a[0]] = 1 - t; body[b[0]] = t; found = true; break; } }
    if (!found) body[zz < anchors[0][1] ? "tail3" : (zz > anchors[anchors.length - 1][1] ? "head" : "hips")] = 1;
    var isFront = z > 0.55, key = isFront ? (sideKey === "R" ? "FL" : "FR") : (sideKey === "R" ? "HL" : "HR");
    var legF = _tcSstep(0.20, 0.44, ax) * _tcSstep(1.85, 1.25, y) * (isFront ? _tcSstep(0.15, 0.65, z) * (1 - _tcSstep(3.25, 3.75, z)) : (_tcSstep(-2.35, -1.95, z) * (1 - _tcSstep(0.35, 0.85, z))));
    if (legF > 0.001) {
      var foot = 1 - _tcSstep(0.34, 0.72, y), upper = _tcSstep(1.05, 1.48, y), lower = Math.max(0, 1 - foot - upper);
      for (var k in body) body[k] = body[k] * (1 - legF * 0.86);
      var lw = {}; lw["leg" + key + "_upper"] = upper * legF; lw["leg" + key + "_lower"] = lower * legF; lw["leg" + key + "_foot"] = foot * legF;
      for (var k2 in lw) if (lw[k2] > 1e-4) body[k2] = lw[k2];
    }
    return body;
  }
  function makeHeroStegoRig(rootObj, gltf, opts) {
    opts = opts || {};
    var u = rootObj && rootObj.userData; if (!u || !gltf || !gltf.scene) return null;
    var plan = "steg";
    var oldRig = u.rigged;
    if (oldRig && oldRig.wrap && oldRig.wrap.parent === rootObj) { try { rootObj.remove(oldRig.wrap); } catch (eOld) {} }
    var model = T.SkeletonUtils && T.SkeletonUtils.clone ? T.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    model.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3());
    var baseSc = Number(opts.scale) || 1;
    var kY = HERO_STEGO_TARGET_H / Math.max(0.01, size.y * baseSc);
    var kX = kY, kZ = HERO_STEGO_TARGET_D / Math.max(0.01, size.z * baseSc);
    var mesh = null; model.traverse(function (o) { if (!mesh && o.isMesh) mesh = o; });
    if (!mesh || !T.SkinnedMesh) return null;
    var geo = mesh.geometry.clone();
    var bones = {}, allBones = [];
    function mkBone(name, parent, wp) {
      var b = new T.Bone(); b.name = name;
      var pp = parent && parent.userData && parent.userData.wp ? parent.userData.wp : [0, 0, 0];
      b.position.set(wp[0] - pp[0], wp[1] - pp[1], wp[2] - pp[2]);
      b.userData = { wp: wp.slice(), restPos: b.position.clone(), restQuat: b.quaternion.clone() };
      if (parent) parent.add(b);
      bones[name] = b; allBones.push(b); return b;
    }
    var rootBone = mkBone("root", null, [0, 2.0, 0]);
    var defs = [
      ["hips", "root", [0, 2.0, -0.85]], ["chest", "hips", [0, 2.05, 0.85]], ["neck", "chest", [0, 2.1, 2.85]], ["head", "neck", [0, 2.15, 3.85]],
      ["tail1", "hips", [0, 2.0, -1.6]], ["tail2", "tail1", [0, 1.85, -2.75]], ["tail3", "tail2", [0, 1.6, -3.8]],
      ["legFL_upper", "chest", [0.56, 1.7, 2.25]], ["legFL_lower", "legFL_upper", [0.56, 0.98, 2.25]], ["legFL_foot", "legFL_lower", [0.56, 0.3, 2.25]],
      ["legFR_upper", "chest", [-0.56, 1.7, 2.25]], ["legFR_lower", "legFR_upper", [-0.56, 0.98, 2.25]], ["legFR_foot", "legFR_lower", [-0.56, 0.3, 2.25]],
      ["legHL_upper", "hips", [0.55, 1.72, -0.75]], ["legHL_lower", "legHL_upper", [0.55, 0.98, -0.75]], ["legHL_foot", "legHL_lower", [0.55, 0.3, -0.75]],
      ["legHR_upper", "hips", [-0.55, 1.72, -0.75]], ["legHR_lower", "legHR_upper", [-0.55, 0.98, -0.75]], ["legHR_foot", "legHR_lower", [-0.55, 0.3, -0.75]]
    ];
    for (var di = 0; di < defs.length; di++) { var d = defs[di]; mkBone(d[0], d[1] === "root" ? rootBone : bones[d[1]], d[2]); }
    var posA = geo.attributes.position, nV = posA.count;
    var si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
    var idxOf = {}; allBones.forEach(function (b, i) { idxOf[b.name] = i; });
    for (var vi = 0; vi < nV; vi++) {
      var w = stegoWeights(posA.getX(vi), posA.getY(vi), posA.getZ(vi)), arr = [];
      for (var bn in w) { if (w[bn] > 1e-4 && idxOf[bn] != null) arr.push([idxOf[bn], w[bn]]); }
      arr.sort(function (a, b) { return b[1] - a[1]; });
      var sum = 0, m = Math.min(4, arr.length); for (var j = 0; j < m; j++) sum += arr[j][1];
      if (sum <= 1e-6) { arr = [[idxOf.root || 0, 1]]; sum = 1; m = 1; }
      for (var j2 = 0; j2 < 4; j2++) { if (j2 < m) { si[vi * 4 + j2] = arr[j2][0]; sw[vi * 4 + j2] = arr[j2][1] / sum; } else { si[vi * 4 + j2] = 0; sw[vi * 4 + j2] = 0; } }
    }
    geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new T.Float32BufferAttribute(sw, 4));
    var mat = mesh.material && mesh.material.clone ? mesh.material.clone() : mesh.material;
    if (mat) { mat.skinning = true; mat.side = T.DoubleSide; mat.needsUpdate = true; }
    var wrap = new T.Group(); wrap.scale.set(kX, kY, kZ); wrap.add(rootBone); wrap.updateMatrixWorld(true);
    var sm = new T.SkinnedMesh(geo, mat); sm.frustumCulled = false; wrap.add(sm); wrap.updateMatrixWorld(true);
    var skel = new T.Skeleton(allBones); sm.bind(skel); sm.updateMatrixWorld(true);
    if (u.inner) u.inner.visible = false;
    try {
      for (var ci = 0; ci < rootObj.children.length; ci++) {
        var ch = rootObj.children[ci];
        if (ch && ch.isMesh && ch.material === blobMat) { ch.scale.set(1.12, 1.12, 1.12); break; }
      }
    } catch (eSh3) {}
    rootObj.add(wrap);
    try {
      for (var oi = 0; oi < rootObj.children.length; oi++) {
        var oc = rootObj.children[oi];
        if (!oc || oc === wrap) continue;
        if (oc.isMesh && oc.material === blobMat) continue;
        /* v199 P0：保留已挂载的小探险家 humanObj，不被旧底座隐藏 */
        if (oc.userData && oc.userData.clay && oc.userData.rig) { oc.visible = true; continue; }
        oc.visible = false;
      }
    } catch (eHideOld2) {}
    rootObj.scale.setScalar(baseSc);
    var dims = { w: size.x * kX * baseSc, h: size.y * kY * baseSc, d: size.z * kZ * baseSc };
    /* v198 最终：鞍具贴颈根低背（世界 z=+2.65），厚鞍垫桥接到骑手；骑手髋部抬到背板顶(≈3.0m)之上≈3.12m */
    var backLocalZs = 2.65 / Math.max(0.01, kZ * baseSc);
    var saddleWorldYs = heroBackSampleY(posA, backLocalZs, 0.26, 0.16) * kY * baseSc + 0.05;
    var seat = { y: saddleWorldYs / baseSc, z: 2.65 / baseSc };
    var riderSeat = { y: seat.y + 0.55 / Math.max(0.01, baseSc), z: 2.65 / baseSc }; /* 小鞍座 0.55m + 骑手放大 1.75，露出背板顶上方躯干/手臂/头 */
    var rig = {
      model: mesh, holder: null, wrap: wrap, mesh: sm, skeleton: skel, bones: bones, mixer: null, actions: {},
      current: "idle", currentAction: null, animTime: 0, lastT: null, oneShot: null, tiredAnim: null,
      dims: dims, k: kY, sx: kX, sy: kY, sz: kZ, stage: 2, plan: plan,
      boneList: { head: bones.head, spine: bones.chest, hips: bones.hips, tail: bones.tail1, tailChain: [bones.tail1, bones.tail2, bones.tail3], foldLegs: [], flyWings: [], rings: [] },
      chain: [], decor: null, gearRoot: null, gearSlots: null,
      hero: true, heroTrex: false, heroTricera: false, heroStego: true, jawBone: null, seat: seat, riderSeat: riderSeat,
      topBins: null, gearScale: 1, headBoost: 1,
      stegoPhase: 0, stegoGait: "idle", stegoT: 0, stegoDims: dims
    };
    u.rigged = rig; u.heroStego = true; u.real = true; u.stage = 2; u.plan = plan;
    markNoCull(rootObj);
    return rig;
  }
  function poseHeroStego(r, dt, moving, speed, tired) {
    var run = false, gait = "idle";
    if (moving && !tired) { run = Number(speed) > 1.85; gait = run ? "run" : "walk"; }
    r.stegoGait = gait; r.current = gait;
    /* v197：Walk 1.4s / Run 0.78s；Sprint 共用相位缩放——按实际速度/基准 Run 2.5 缩放（2.6 → ×1.04） */
    if (gait === "idle") r.stegoPhase += dt * 1.2;
    else if (gait === "walk") r.stegoPhase += dt * (Math.PI * 2 / 1.4);
    else r.stegoPhase += dt * (Math.PI * 2 / 0.78) * clamp((Number(speed) || 2.5) / 2.5, 0.55, 1.5);
    if (r.stegoPhase > Math.PI * 200) r.stegoPhase -= Math.PI * 2;
    resetTriBones(r);
    var b = r.bones, ph = r.stegoPhase;
    if (gait === "idle") {
      r.wrap.position.y = Math.sin(ph) * 0.010;
      if (b.chest) { b.chest.rotation.x = Math.sin(ph) * 0.012; b.chest.rotation.y = Math.sin(ph * 0.55) * 0.012; }
      if (b.neck) b.neck.rotation.x = Math.sin(ph + 0.5) * 0.02;
      if (b.head) { b.head.rotation.x = Math.sin(ph + 0.9) * 0.018; b.head.rotation.y = Math.sin(ph * 0.6) * 0.035; }
      if (b.tail1) { b.tail1.rotation.y = Math.sin(ph * 0.9) * 0.06; b.tail2.rotation.y = Math.sin(ph * 0.9 - 0.55) * 0.08; b.tail3.rotation.y = Math.sin(ph * 0.9 - 1.1) * 0.10; }
    } else {
      /* 沿用三角龙过线参数：Walk amp .29/lift .12；Run amp .345/lift .16；支撑相伸直承重、仅摆动相小幅屈膝 */
      var amp = run ? 0.345 : 0.29, lift = run ? 0.16 : 0.12;
      setTriLegPose(r, "FL", ph, amp, lift); setTriLegPose(r, "HR", ph, amp, lift);
      setTriLegPose(r, "FR", ph + Math.PI, amp, lift); setTriLegPose(r, "HL", ph + Math.PI, amp, lift);
      r.wrap.position.y = (run ? 0.060 : 0.035) * Math.abs(Math.sin(ph)) + (run ? 0.010 : -0.012);
      if (b.chest) { b.chest.rotation.x = (run ? -0.010 : 0.012) + Math.sin(ph * 2) * 0.014; b.chest.rotation.z = Math.sin(ph) * (run ? 0.022 : 0.016); }
      if (b.hips) b.hips.rotation.y = Math.sin(ph) * (run ? 0.022 : 0.014);
      /* Run 时头颈略抬 5–8°（负 X 抬升），避免低垂拖感 */
      if (b.neck) b.neck.rotation.x = (run ? -0.095 : -0.020) + Math.sin(ph * 2 + 0.4) * (run ? 0.020 : 0.016);
      if (b.head) b.head.rotation.x = (run ? -0.045 : -0.005) + Math.sin(ph * 2 + 0.8) * (run ? 0.018 : 0.014);
      if (b.tail1) { b.tail1.rotation.y = Math.sin(ph - 0.4) * (run ? 0.15 : 0.11); b.tail1.rotation.x = run ? 0.025 : 0.012; }
      if (b.tail2) b.tail2.rotation.y = Math.sin(ph - 0.9) * (run ? 0.19 : 0.14);
      if (b.tail3) b.tail3.rotation.y = Math.sin(ph - 1.4) * (run ? 0.23 : 0.17);
    }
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
  /* ---------- v193：写实 PBR 恐龙皮肤（程序化细鳞/皱褶贴图 + 盒投影 UV + 反荫蔽/条纹顶点色 + 湿眼） ---------- */
  var realTexCache = {};
  /* v193b：写实皮肤高分辨率程序化贴图（512 albedo + normal + roughness；按物种：鳞片/皱褶/骨甲/皮革/绒羽） */
  function realTexN() { return 512; }
  function realTexHash(seed) {
    var s0 = seed >>> 0;
    return function (x, y) {
      var n = Math.sin(x * 127.1 + y * 311.7 + s0 * 0.000137) * 43758.5453123;
      return n - Math.floor(n);
    };
  }
  function realTexNoise(h, x, y, period) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    function hh(ix, iy) { if (period) { ix = ((ix % period) + period) % period; iy = ((iy % period) + period) % period; } return h(ix, iy); }
    var a = hh(xi, yi), b = hh(xi + 1, yi), c = hh(xi, yi + 1), d = hh(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function realTexFbm(h, x, y, oct, period) {
    var v = 0, amp = 0.5, f = 1, norm = 0;
    for (var i = 0; i < oct; i++) { v += amp * realTexNoise(h, x * f, y * f, period ? Math.round(period * f) : 0); norm += amp; amp *= 0.5; f *= 2; }
    return v / norm;
  }
  function realSkinTextures(plan) {
    if (realTexCache[plan] !== undefined) return realTexCache[plan];
    try {
      if (!GLOBAL.document || !GLOBAL.document.createElement) { realTexCache[plan] = null; return null; }
      var doc = GLOBAL.document, N = realTexN(), doc2 = doc;
      var kind = plan === "pter_wing" ? "wing" : (plan === "horn" ? "horn" : (plan === "feather" ? "feather" : (plan === "pter" ? "pter" : "skin")));
      var planKey = plan === "pter_wing" ? "pter" : (plan === "horn" ? "horn" : (plan === "feather" ? "pter" : plan));
      var seed = hashStr("real-skin-v193b|" + plan + "|" + kind) >>> 0;
      var h = realTexHash(seed);
      var height = new Float32Array(N * N), alb = new Uint8ClampedArray(N * N * 4), rgh = new Uint8ClampedArray(N * N * 4);
      /* 物种参数：鳞片频率（每 512px 的格数）、鳞片强度、皱褶/斑驳强度、主色调偏移 */
      var cfg = {
        ther: { cell: 42, scaleK: 1.05, wrinkle: 0.34, mott: 0.20, crisp: 1.35, warm: 1.0, rough: 0.80 },
        cera: { cell: 34, scaleK: 0.92, wrinkle: 0.44, mott: 0.26, crisp: 1.20, warm: 0.98, rough: 0.86 },
        steg: { cell: 28, scaleK: 0.86, wrinkle: 0.32, mott: 0.24, crisp: 1.10, warm: 0.96, rough: 0.84 },
        rapt: { cell: 64, scaleK: 1.10, wrinkle: 0.22, mott: 0.16, crisp: 1.25, warm: 1.04, rough: 0.74 },
        anky: { cell: 26, scaleK: 0.82, wrinkle: 0.28, mott: 0.22, crisp: 1.0, warm: 0.94, rough: 0.88 },
        spin: { cell: 54, scaleK: 1.12, wrinkle: 0.30, mott: 0.22, crisp: 1.20, warm: 0.98, rough: 0.78 },
        saur: { cell: 38, scaleK: 1.02, wrinkle: 0.40, mott: 0.26, crisp: 1.15, warm: 0.98, rough: 0.84 },
        pter: { cell: 58, scaleK: 0.88, wrinkle: 0.26, mott: 0.26, crisp: 1.0, warm: 1.02, rough: 0.80 },
        wing: { cell: 20, scaleK: 0.34, wrinkle: 0.72, mott: 0.30, crisp: 0.55, warm: 1.02, rough: 0.70 },
        horn: { cell: 18, scaleK: 0.22, wrinkle: 0.40, mott: 0.18, crisp: 0.6, warm: 1.02, rough: 0.48 },
        feather: { cell: 28, scaleK: 0.44, wrinkle: 0.22, mott: 0.16, crisp: 0.5, warm: 1.0, rough: 0.64 }
      }[kind] || { cell: 40, scaleK: 1.0, wrinkle: 0.32, mott: 0.22, crisp: 1.15, warm: 1.0, rough: 0.80 };
      var C = cfg.cell, scaleK = cfg.scaleK, wrinkleK = cfg.wrinkle, mottK = cfg.mott, crisp = cfg.crisp;
      var P = Math.max(4, Math.round(C));
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          var u = x / N * P, v = y / N * P;
          var ix = Math.floor(u), iy = Math.floor(v);
          /* 周期 Voronoi：鳞片/皮内成骨/皮纹单元 */
          var f1 = 9, f2 = 9, cid = 0;
          for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
            var cx = ix + ox, cy = iy + oy;
            var jx = ((cx % P) + P) % P, jy = ((cy % P) + P) % P;
            var px = cx + 0.16 + 0.68 * realTexNoise(h, jx * 1.37 + 0.5, jy * 1.13 + 2.1, P);
            var py = cy + 0.16 + 0.68 * realTexNoise(h, jx * 0.91 + 5.2, jy * 1.51 + 0.7, P);
            var ddx = px - u, ddy = py - v, d = ddx * ddx + ddy * ddy;
            if (d < f1) { f2 = f1; f1 = d; cid = jx * 131 + jy * 17; } else if (d < f2) f2 = d;
          }
          f1 = Math.sqrt(f1); f2 = Math.sqrt(f2);
          var edge = Math.min(1, (f2 - f1) * 2.2);
          var dome = 0.40 + 0.60 * Math.pow(edge, 0.55);
          var cellTone = realTexNoise(h, (cid % 97) * 1.71 + 0.3, Math.floor(cid / 97) * 1.29 + 0.8, 0);
          var nBig = realTexFbm(h, x / N * 6, y / N * 6, 4, 6);
          var nMid = realTexFbm(h, x / N * 20, y / N * 20, 3, 20);
          var nFine = realTexFbm(h, x / N * 78, y / N * 78, 2, 78);
          var hgt;
          if (kind === "wing") {
            /* 翼膜：拉伸皱褶 + 细血管/皮纹，边厚内薄 */
            var ang = (x * 0.55 + y * 0.83) / N * 10.0 + realTexFbm(h, x / N * 7, y / N * 7, 3, 7) * 2.4;
            var fold = 0.5 + 0.5 * Math.sin(ang * Math.PI * 2);
            var vein = Math.pow(0.5 + 0.5 * Math.sin((x / N * 5.0 - y / N * 3.0) * Math.PI * 2 + nBig * 2.0), 8);
            hgt = 0.44 + 0.32 * fold + 0.18 * nFine + 0.10 * nMid - 0.22 * vein;
          } else if (kind === "horn") {
            var growth = 0.5 + 0.5 * Math.sin((y / N * 20 + realTexFbm(h, x / N * 4, y / N * 4, 3, 4) * 1.6) * Math.PI * 2);
            var crack = Math.pow(1 - Math.abs(realTexFbm(h, x / N * 10, y / N * 30, 3, 10) * 2 - 1), 5);
            hgt = 0.50 + 0.26 * growth + 0.16 * nFine - 0.26 * crack + 0.08 * nMid;
          } else if (kind === "feather") {
            var barb = 0.5 + 0.5 * Math.sin((x * 0.92 + y * 0.38) / N * 120 + nMid * 4.0);
            hgt = 0.48 + 0.24 * barb + 0.20 * nMid + 0.10 * nFine - 0.12 * (1 - edge);
          } else {
            var scalePart = Math.pow(dome, crisp) * scaleK;
            var wr = nBig * 0.7 + nMid * 0.3;
            /* 皱褶：沿体表方向的沟纹（中频） */
            var wrinkle = Math.pow(Math.abs(realTexFbm(h, x / N * 9 + 0.3, y / N * 26 + 0.8, 3, 9) * 2 - 1), 2.4);
            hgt = 0.34 + 0.34 * scalePart + 0.26 * (wr - 0.45) - wrinkleK * 0.22 * wrinkle + 0.12 * (nFine - 0.5) + 0.16 * (cellTone - 0.5) * mottK * 2.0;
          }
          hgt = Math.max(0, Math.min(1, hgt));
          height[y * N + x] = hgt;
          /* albedo：中性偏暖的亮灰（由顶点色乘出物种色），鳞缝/皱褶压暗、凸起提亮 */
          var vv = 190 + (hgt - 0.5) * 90 + (nFine - 0.5) * 26 + (cellTone - 0.5) * 30 * mottK;
          vv = Math.max(70, Math.min(246, vv));
          var warmT = kind === "wing" ? 1.06 : (kind === "horn" ? 1.05 : cfg.warm);
          var rr = Math.min(255, vv * 1.03 * warmT), gg = Math.min(255, vv * 0.985), bb = Math.min(255, vv * 0.90 / (warmT > 1.03 ? 1.05 : 1));
          var di = (y * N + x) * 4;
          alb[di] = rr; alb[di + 1] = gg; alb[di + 2] = bb; alb[di + 3] = 255;
          var ro = 150 + hgt * 70 - (nBig - 0.5) * 30 + (kind === "wing" ? -10 : 0);
          ro = Math.max(90, Math.min(250, ro));
          rgh[di] = ro; rgh[di + 1] = ro; rgh[di + 2] = ro; rgh[di + 3] = 255;
        }
      }
      var cA = doc.createElement("canvas"); cA.width = cA.height = N; var xA = cA.getContext("2d");
      var imA = xA.createImageData(N, N); imA.data.set(alb); xA.putImageData(imA, 0, 0);
      var cR = doc.createElement("canvas"); cR.width = cR.height = N; var xR = cR.getContext("2d");
      var imR = xR.createImageData(N, N); imR.data.set(rgh); xR.putImageData(imR, 0, 0);
      var cN = doc.createElement("canvas"); cN.width = cN.height = N; var xN = cN.getContext("2d");
      var imN = xN.createImageData(N, N), nd = imN.data;
      var nStr = kind === "horn" ? 1.8 : (kind === "wing" ? 2.0 : 2.2);
      for (var yy = 0; yy < N; yy++) for (var xx = 0; xx < N; xx++) {
        var xl = height[yy * N + ((xx - 1 + N) % N)], xr = height[yy * N + ((xx + 1) % N)];
        var yu = height[((yy - 1 + N) % N) * N + xx], yd = height[((yy + 1) % N) * N + xx];
        var ddx2 = (xl - xr) * nStr, ddy2 = (yu - yd) * nStr, dz2 = 1.0, il = 1 / Math.sqrt(ddx2 * ddx2 + ddy2 * ddy2 + dz2 * dz2);
        var ni = (yy * N + xx) * 4;
        nd[ni] = Math.round((ddx2 * il * 0.5 + 0.5) * 255); nd[ni + 1] = Math.round((ddy2 * il * 0.5 + 0.5) * 255); nd[ni + 2] = Math.round((dz2 * il * 0.5 + 0.5) * 255); nd[ni + 3] = 255;
      }
      xN.putImageData(imN, 0, 0);
      var map = new T.CanvasTexture(cA); if (T.sRGBEncoding != null) map.encoding = T.sRGBEncoding;
      map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 4; map.needsUpdate = true;
      var nmap = new T.CanvasTexture(cN); nmap.wrapS = nmap.wrapT = T.RepeatWrapping; nmap.anisotropy = 4; nmap.needsUpdate = true;
      var rmap = new T.CanvasTexture(cR); rmap.wrapS = rmap.wrapT = T.RepeatWrapping; rmap.needsUpdate = true;
      realTexCache[plan] = { map: map, normalMap: nmap, roughnessMap: rmap, size: N };
    } catch (e) { realTexCache[plan] = null; }
    return realTexCache[plan];
  }
  var realMatCache = {};
  function realProcMatFor(plan, kind) {
    var key = String(plan) + "|" + String(kind || "skin");
    if (realMatCache[key]) return realMatCache[key];
    var tkey = kind === "wing" ? "pter_wing" : (kind === "horn" ? "horn" : (kind === "feather" ? "feather" : plan));
    var tex = realSkinTextures(tkey);
    var m = new T.MeshStandardMaterial({
      vertexColors: true,
      map: tex ? tex.map : null,
      normalMap: tex ? tex.normalMap : null,
      normalScale: tex ? new T.Vector2(kind === "horn" ? 0.55 : (kind === "wing" ? 1.15 : 1.05), kind === "horn" ? 0.55 : (kind === "wing" ? 1.15 : 1.05)) : null,
      roughnessMap: tex && tex.roughnessMap && kind !== "horn" && kind !== "feather" ? tex.roughnessMap : null,
      roughness: kind === "horn" ? 0.46 : (kind === "feather" ? 0.64 : (kind === "wing" ? 0.72 : 0.78)),
      metalness: 0
    });
    if (kind === "double" || kind === "wing" || kind === "feather") m.side = T.DoubleSide;
    realMatCache[key] = m;
    return m;
  }
  function realHornMat() { return realProcMatFor("horn", "horn"); }
  function realFeatherMat() { return realProcMatFor("pter", "feather"); }
  function realRoleColor(plan, mname, pal) {
    var nm = String(mname || "").toLowerCase();
    if (plan === "ther") {
      if (/lightyellow/.test(nm)) return { col: pal.horn, role: "horn" };
      if (/lightgreen/.test(nm)) return { col: pal.belly, role: "belly" };
      if (/black/.test(nm)) return { col: pal.dark, role: "dark" };
      if (/red/.test(nm)) return { col: pal.accent, role: "accent" };
      return { col: pal.body, role: "body" };
    }
    if (plan === "cera") {
      if (/^brown$/.test(nm)) return { col: pal.horn, role: "horn" };
      if (/lightbrown/.test(nm)) return { col: mixHex(pal.body, pal.belly, 0.35), role: "body" };
      return { col: pal.body, role: "body" };
    }
    if (plan === "steg") {
      if (/lightbrown/.test(nm)) return { col: pal.belly, role: "body" };
      if (/darkbrown/.test(nm)) return { col: pal.body, role: "body" };
      if (/^brown$/.test(nm)) return { col: pal.body, role: "body" };
      return { col: pal.body, role: "body" };
    }
    if (plan === "rapt") {
      if (/brown/.test(nm) && !/light/.test(nm)) return { col: pal.accent, role: "accent" };
      if (/black/.test(nm)) return { col: pal.dark, role: "dark" };
      return { col: pal.body, role: "body" };
    }
    if (plan === "saur") {
      if (/brown/.test(nm)) return { col: pal.belly, role: "belly" };
      return { col: pal.body, role: "body" };
    }
    if (/black/.test(nm)) return { col: pal.dark, role: "dark" };
    if (/red/.test(nm)) return { col: pal.accent, role: "accent" };
    return { col: pal.body, role: "body" };
  }
  function realSubdivideGeometry(geo) {
    try {
      if (!geo || !geo.attributes || !geo.attributes.position || !geo.attributes.normal) return geo;
      var pos = geo.attributes.position, nor = geo.attributes.normal;
      var uv = geo.attributes.uv, col = geo.attributes.color, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      var idx = geo.index ? geo.index.array : null;
      var triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.count / 3);
      if (!triCount || triCount > 30000) return geo;
      var outVerts = triCount * 12;
      var oPos = new Float32Array(outVerts * 3), oNor = new Float32Array(outVerts * 3);
      var oUv = uv ? new Float32Array(outVerts * 2) : null;
      var oCol = col ? new Float32Array(outVerts * 3) : null;
      var isU16 = si && si.array && si.array.BYTES_PER_ELEMENT === 2;
      var oSi = si ? (isU16 ? new Uint16Array(outVerts * 4) : new Uint16Array(outVerts * 4)) : null;
      var oSw = sw ? new Float32Array(outVerts * 4) : null;
      var vi = 0;
      function putV(p, n, u0, u1, c0, c1, c2, skI, skW) {
        oPos[vi * 3] = p[0]; oPos[vi * 3 + 1] = p[1]; oPos[vi * 3 + 2] = p[2];
        oNor[vi * 3] = n[0]; oNor[vi * 3 + 1] = n[1]; oNor[vi * 3 + 2] = n[2];
        if (oUv) { oUv[vi * 2] = u0; oUv[vi * 2 + 1] = u1; }
        if (oCol) { oCol[vi * 3] = c0; oCol[vi * 3 + 1] = c1; oCol[vi * 3 + 2] = c2; }
        if (oSi) { for (var k = 0; k < 4; k++) { oSi[vi * 4 + k] = skI[k]; oSw[vi * 4 + k] = skW[k]; } }
        vi++;
      }
      function vdata(i) {
        var swv = [1, 0, 0, 0];
        if (sw) { swv = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)]; var sm = swv[0] + swv[1] + swv[2] + swv[3]; if (sm > 0) { swv[0] /= sm; swv[1] /= sm; swv[2] /= sm; swv[3] /= sm; } }
        return {
          p: [pos.getX(i), pos.getY(i), pos.getZ(i)],
          n: [nor.getX(i), nor.getY(i), nor.getZ(i)],
          u0: uv ? uv.getX(i) : 0, u1: uv ? uv.getY(i) : 0,
          c: col ? [col.getX(i), col.getY(i), col.getZ(i)] : [1, 1, 1],
          si: si ? [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)] : [0, 0, 0, 0],
          sw: swv
        };
      }
      function mid(a, b) {
        var p = [(a.p[0] + b.p[0]) * 0.5, (a.p[1] + b.p[1]) * 0.5, (a.p[2] + b.p[2]) * 0.5];
        var n = [a.n[0] + b.n[0], a.n[1] + b.n[1], a.n[2] + b.n[2]];
        var nl = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1; n = [n[0] / nl, n[1] / nl, n[2] / nl];
        var swB = [0, 0, 0, 0], siB = [a.si[0], a.si[1], a.si[2], a.si[3]];
        if (si) {
          var acc = {}, order = [];
          for (var k = 0; k < 4; k++) {
            if (a.sw[k] > 1e-6) { var ka = a.si[k]; if (acc[ka] == null) { acc[ka] = 0; order.push(ka); } acc[ka] += a.sw[k] * 0.5; }
            if (b.sw[k] > 1e-6) { var kb = b.si[k]; if (acc[kb] == null) { acc[kb] = 0; order.push(kb); } acc[kb] += b.sw[k] * 0.5; }
          }
          order.sort(function (x, y) { return acc[y] - acc[x]; });
          var tot = 0; for (var t = 0; t < 4 && t < order.length; t++) { siB[t] = order[t]; swB[t] = acc[order[t]]; tot += swB[t]; }
          if (tot > 0) for (var t2 = 0; t2 < 4; t2++) swB[t2] = swB[t2] / tot;
        }
        return { p: p, n: n, u0: (a.u0 + b.u0) * 0.5, u1: (a.u1 + b.u1) * 0.5, c: [(a.c[0] + b.c[0]) * 0.5, (a.c[1] + b.c[1]) * 0.5, (a.c[2] + b.c[2]) * 0.5], si: siB, sw: swB };
      }
      for (var t = 0; t < triCount; t++) {
        var ia = idx ? idx[t * 3] : t * 3, ib = idx ? idx[t * 3 + 1] : t * 3 + 1, ic = idx ? idx[t * 3 + 2] : t * 3 + 2;
        var a = vdata(ia), b = vdata(ib), c = vdata(ic);
        var ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        putV(a.p, a.n, a.u0, a.u1, a.c[0], a.c[1], a.c[2], a.si, a.sw);
        putV(ab.p, ab.n, ab.u0, ab.u1, ab.c[0], ab.c[1], ab.c[2], ab.si, ab.sw);
        putV(ca.p, ca.n, ca.u0, ca.u1, ca.c[0], ca.c[1], ca.c[2], ca.si, ca.sw);
        putV(ab.p, ab.n, ab.u0, ab.u1, ab.c[0], ab.c[1], ab.c[2], ab.si, ab.sw);
        putV(b.p, b.n, b.u0, b.u1, b.c[0], b.c[1], b.c[2], b.si, b.sw);
        putV(bc.p, bc.n, bc.u0, bc.u1, bc.c[0], bc.c[1], bc.c[2], bc.si, bc.sw);
        putV(ca.p, ca.n, ca.u0, ca.u1, ca.c[0], ca.c[1], ca.c[2], ca.si, ca.sw);
        putV(bc.p, bc.n, bc.u0, bc.u1, bc.c[0], bc.c[1], bc.c[2], bc.si, bc.sw);
        putV(c.p, c.n, c.u0, c.u1, c.c[0], c.c[1], c.c[2], c.si, c.sw);
        putV(ab.p, ab.n, ab.u0, ab.u1, ab.c[0], ab.c[1], ab.c[2], ab.si, ab.sw);
        putV(bc.p, bc.n, bc.u0, bc.u1, bc.c[0], bc.c[1], bc.c[2], bc.si, bc.sw);
        putV(ca.p, ca.n, ca.u0, ca.u1, ca.c[0], ca.c[1], ca.c[2], ca.si, ca.sw);
      }
      var ng = new T.BufferGeometry();
      ng.setAttribute("position", new T.Float32BufferAttribute(oPos, 3));
      ng.setAttribute("normal", new T.Float32BufferAttribute(oNor, 3));
      if (oUv) ng.setAttribute("uv", new T.Float32BufferAttribute(oUv, 2));
      if (oCol) ng.setAttribute("color", new T.Float32BufferAttribute(oCol, 3));
      if (oSi) { ng.setAttribute("skinIndex", new T.Uint16BufferAttribute(oSi, 4)); ng.setAttribute("skinWeight", new T.Float32BufferAttribute(oSw, 4)); }
      ng.__owned = true;
      return ng;
    } catch (e) { return geo; }
  }
  function realSkinGeometry(mesh, plan, pal, baseMat) { return realSkinGeometryImpl(mesh, plan, pal, baseMat, arguments[4]); }
  function realSkinGeometryImpl(mesh, plan, pal, baseMat, opts) {
    try {
      var geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return false;
      if (mesh.__realGeoPrepared) return true;
      var g = geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      smoothClayGeometryNormals(g);
      var pos = g.attributes.position, nor = g.attributes.normal, count = pos.count;
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, minz = 1e9, maxz = -1e9;
      for (var bi = 0; bi < count; bi++) {
        var bx = pos.getX(bi), by = pos.getY(bi), bz = pos.getZ(bi);
        if (bx < minx) minx = bx; if (bx > maxx) maxx = bx;
        if (by < miny) miny = by; if (by > maxy) maxy = by;
        if (bz < minz) minz = bz; if (bz > maxz) maxz = bz;
      }
      var spanX = Math.max(0.001, maxx - minx), spanY = Math.max(0.001, maxy - miny), spanZ = Math.max(0.001, maxz - minz);
      var tile = Math.max(0.10, Math.max(spanX, spanY, spanZ) / (plan === "ther" ? 2.2 : 2.5));
      var uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      var rc = realRoleColor(plan, baseMat && baseMat.name, pal);
      var cRole = clayLinHex(rc.col), cBody = clayLinHex(pal.body), cBelly = clayLinHex(pal.belly), cAccent = clayLinHex(pal.accent), cHorn = clayLinHex(pal.horn), cDark = clayLinHex(pal.dark || mixHex(pal.body, 0x1c1b15, 0.55));
      var role = rc.role;
      var tmp = new T.Color(), tmp2 = new T.Color();
      var bandFreq = plan === "ther" ? 7.5 : (plan === "rapt" ? 6.8 : (plan === "spin" ? 7.2 : (plan === "steg" ? 5.2 : (plan === "saur" ? 4.2 : 5.6))));
      var bandAmt = plan === "ther" ? 0.50 : (plan === "rapt" ? 0.40 : (plan === "spin" ? 0.40 : (plan === "steg" ? 0.22 : (plan === "saur" ? 0.14 : 0.24))));
      for (var v = 0; v < count; v++) {
        var px = pos.getX(v), py = pos.getY(v), pz = pos.getZ(v);
        var nx = nor.getX(v), ny = nor.getY(v), nz = nor.getZ(v);
        var ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        if (ay >= ax && ay >= az) { uv[v * 2] = px / tile; uv[v * 2 + 1] = pz / tile; }
        else if (ax >= az) { uv[v * 2] = pz / tile; uv[v * 2 + 1] = py / tile; }
        else { uv[v * 2] = px / tile; uv[v * 2 + 1] = py / tile; }
        tmp.copy(cRole);
        var rcol = role;
        if (plan === "pter" && role === "body") {
          var ux = (px - minx) / spanX, uy = (py - miny) / spanY, uz = (pz - minz) / spanZ;
          var axp = Math.abs(px) / spanX;
          if (axp > 0.19) { tmp.copy(cAccent); tmp.lerp(cBody, 0.35); rcol = "wing"; }
          else if (uz > 0.76 && axp < 0.16) { tmp.copy(cHorn); rcol = "horn"; }
        }
        var dorsal = clamp(0.5 + ny * 0.58, 0, 1);
        if (rcol === "wing") {
          if (dorsal > 0.55) { tmp2.copy(cDark); tmp.lerp(tmp2, (dorsal - 0.55) * 0.55); }
          else { tmp2.copy(cBelly); tmp.lerp(tmp2, (0.55 - dorsal) * 0.35); }
          var vein = 0.5 + 0.5 * Math.sin(px * 5.3 + pz * 7.7 + py * 3.1);
          tmp2.copy(cDark); tmp.lerp(tmp2, vein * 0.14);
        } else if (rcol === "body") {
          if (dorsal > 0.50) { tmp2.copy(cDark); tmp.lerp(tmp2, clamp((dorsal - 0.50) / 0.42, 0, 1) * 0.88); }
          else if (dorsal < 0.42) { tmp2.copy(cBelly); tmp.lerp(tmp2, clamp((0.42 - dorsal) / 0.42, 0, 1) * 0.88); }
          if (plan === "ther" || plan === "rapt" || plan === "steg" || plan === "saur" || plan === "spin") {
            var band = 0.5 + 0.5 * Math.sin(((pz - minz) / spanZ) * Math.PI * 2 * bandFreq + Math.cos(px * 3.7 + py * 2.3) * 0.7);
            var bamt = Math.pow(band, 4) * bandAmt * clamp((dorsal - 0.16) * 1.7, 0, 1);
            tmp2.copy(cDark); tmp.lerp(tmp2, bamt);
          }
          if (plan === "cera" || plan === "anky" || plan === "spino" || plan === "spin") {
            var mott = 0.5 + 0.5 * Math.sin(px * 8.1 + py * 5.7 + pz * 5.3) * Math.sin(pz * 9.1 - px * 3.3 + py * 2.1);
            tmp2.copy(cDark); tmp.lerp(tmp2, mott * 0.26);
          }
        } else if (rcol === "belly" || rcol === "dark") {
          if (dorsal > 0.62) { tmp2.copy(cDark); tmp.lerp(tmp2, (dorsal - 0.62) * 0.9); }
        } else if (rcol === "horn" || rcol === "accent") {
          var wear = 0.5 + 0.5 * Math.sin(px * 9.1 + py * 7.7 + pz * 6.1);
          tmp2.copy(cBody); tmp.lerp(tmp2, wear * 0.16);
          if (rcol === "horn") { var ring = 0.5 + 0.5 * Math.sin(py * 46 + pz * 9 + px * 5); tmp2.copy(cDark); tmp.lerp(tmp2, ring * 0.16); }
        }
        var fine = 0.92 + 0.16 * (0.5 + 0.5 * Math.sin(px * 23.1 + py * 17.3 + pz * 19.7));
        tmp.multiplyScalar(fine);
        col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
      }
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      if (opts && opts.detail !== false && !mesh.__noRealSubdiv) g = realSubdivideGeometry(g);
      g.__owned = true;
      mesh.geometry = g;
      mesh.__realGeoPrepared = true;
      return true;
    } catch (e) { return false; }
  }
  function realMaterialFor(mesh, plan, pal, baseMat, opts) {
    var base = baseMat || {};
    if (false && base.map) {
      /* v193：Gobkit 卡通贴图（橙黄翼龙/绿色甲龙/黄色棘龙）不对版写实，默认全部走程序化写实皮肤；保留分支仅作回滚说明 */
      var nm = new T.MeshStandardMaterial({ map: base.map, color: mixHex(0xffffff, pal.body, 0.22), roughness: 0.72, metalness: 0 });
      if (base.side != null) nm.side = base.side;
      if (base.alphaTest) nm.alphaTest = base.alphaTest;
      if (base.transparent) { nm.transparent = true; nm.opacity = base.opacity != null ? base.opacity : 1; }
      nm.skinning = true; nm.__owned = true; nm.name = base.name || "realSkin";
      return nm;
    }
    var tex = realSkinTextures(plan);
    var ok = realSkinGeometry(mesh, plan, pal, base, opts);
    var rm;
    if (ok) {
      rm = new T.MeshStandardMaterial({
        map: tex ? tex.map : null, normalMap: tex ? tex.normalMap : null,
        normalScale: tex ? new T.Vector2(1.15, 1.15) : null,
        roughnessMap: tex && tex.roughnessMap ? tex.roughnessMap : null,
        vertexColors: true, roughness: 0.80, metalness: 0
      });
    } else {
      rm = new T.MeshStandardMaterial({ color: clayLinHex(pal.body), roughness: 0.80, metalness: 0 });
    }
    if (base.side != null) rm.side = base.side;
    rm.skinning = true; rm.__owned = true; rm.name = base.name ? "real-" + base.name : "realSkin";
    return rm;
  }
  function realBoxUVGeo(geo, tile) {
    try {
      if (!geo || !geo.attributes || !geo.attributes.position) return geo;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      var pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
      if (!nor || !n) return geo;
      if (!tile) {
        var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
        for (var i = 0; i < n; i++) { var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; if (z < mnz) mnz = z; if (z > mxz) mxz = z; }
        tile = Math.max(0.08, Math.max(mxx - mnx, mxy - mny, mxz - mnz) / 2.6);
      }
      var uv = new Float32Array(n * 2);
      for (var v = 0; v < n; v++) {
        var px = pos.getX(v), py = pos.getY(v), pz = pos.getZ(v);
        var nx = Math.abs(nor.getX(v)), ny = Math.abs(nor.getY(v)), nz = Math.abs(nor.getZ(v));
        if (ny >= nx && ny >= nz) { uv[v * 2] = px / tile; uv[v * 2 + 1] = pz / tile; }
        else if (nx >= nz) { uv[v * 2] = pz / tile; uv[v * 2 + 1] = py / tile; }
        else { uv[v * 2] = px / tile; uv[v * 2 + 1] = py / tile; }
      }
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.__owned = true;
    } catch (e) {}
    return geo;
  }
  function realPterMat() {
    if (realPterMat._m) return realPterMat._m;
    var tex = realSkinTextures("pter");
    var m = new T.MeshStandardMaterial({
      vertexColors: true, map: tex ? tex.map : null, normalMap: tex ? tex.normalMap : null,
      normalScale: tex ? new T.Vector2(0.85, 0.85) : null,
      roughness: 0.76, metalness: 0, side: T.DoubleSide
    });
    m.__owned = false;
    realPterMat._m = m;
    return m;
  }
  function realMembraneGeo(lead, trail, NV, NU, wingC, wingDark, wingLight, span) {
    var pos = [], col = [], uv = [], idx = [];
    function lerpPts(arr, t) {
      var f = clamp(t, 0, 1) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), u = f - i;
      return [arr[i][0] + (arr[i + 1][0] - arr[i][0]) * u, arr[i][1] + (arr[i + 1][1] - arr[i][1]) * u, arr[i][2] + (arr[i + 1][2] - arr[i][2]) * u];
    }
    var cTmp = new T.Color();
    for (var iv = 0; iv <= NV; iv++) {
      var v = iv / NV;
      var L = lerpPts(lead, v), Tr = lerpPts(trail, v);
      /* 后缘扇贝：沿翼展 5 个浅弧，翼尖收拢 */
      Tr[2] += Math.max(0, Math.sin(v * Math.PI * 5.0)) * 0.055 * (1 - v * 0.35);
      Tr[1] += Math.sin(v * Math.PI * 4.0) * 0.018 * (1 - v * 0.3);
      for (var iu = 0; iu <= NU; iu++) {
        var u = iu / NU;
        var x = L[0] + (Tr[0] - L[0]) * u, y = L[1] + (Tr[1] - L[1]) * u, z = L[2] + (Tr[2] - L[2]) * u;
        var camber = Math.sin(u * Math.PI);
        z -= camber * 0.075 * (0.35 + 0.65 * (1 - v * 0.55));
        y += camber * 0.022 * (1 - v * 0.4) - Math.pow(v, 2.2) * 0.04;
        pos.push(x, y, z); uv.push(0.05 + v * span * 0.25, u * 0.9);
        /* 翼膜色彩：前缘深、翼面锈褐、腹侧/后缘略浅，带轻微斑驳与翼尖加深 */
        var edgeD = (u < 0.10 ? 1 - u / 0.10 : 0) * 0.42;
        var tipD = Math.pow(v, 3.0) * 0.30;
        var mott = 0.5 + 0.5 * Math.sin(x * 7.1 + v * 23.0 + u * 13.0) * Math.sin(y * 15.0 + v * 11.0 + 1.3);
        cTmp.setHex(wingC);
        var cL = new T.Color(wingLight), cD = new T.Color(wingDark);
        if (camber > 0.55) cTmp.lerp(cL, (camber - 0.55) * 0.35);
        cTmp.lerp(cD, clamp(edgeD + tipD + mott * 0.16 + v * 0.12, 0, 0.72));
        col.push(cTmp.r, cTmp.g, cTmp.b);
      }
    }
    for (var r = 0; r < NV; r++) for (var c = 0; c < NU; c++) {
      var a0 = r * (NU + 1) + c, b0 = a0 + 1, c0 = a0 + (NU + 1), d0 = c0 + 1;
      idx.push(a0, c0, b0, b0, c0, d0);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.__owned = true;
    return g;
  }
  function buildRealPterosaur(plan, opts, pal, s, sp) {
    opts = opts || {};
    var sid = clayBSpecies(opts.seed);
    var longCrest = sid === "pteranodon" || sid === "quetzal";
    var isBabyP = !!opts._baby, isUltP = !!opts._ultimate;
    var bodyC = pal.body, bellyC = pal.belly, accentC = pal.accent, hornC = pal.horn, darkC = pal.dark || mixHex(pal.body, 0x1c1b15, 0.55);
    var wingC = mixHex(pal.accent, pal.body, 0.28), wingDark = mixHex(pal.accent, darkC, 0.48), wingLight = mixHex(pal.accent, pal.belly, 0.46);
    var creamC = mixHex(bellyC, 0xffffff, 0.12), cBone = mixHex(hornC, 0xd7cbb0, 0.25), cRust = mixHex(accentC, bodyC, 0.25);
    var root = new T.Group(), inner = new T.Group(); inner.scale.setScalar((s || 1) * (isBabyP ? 0.72 : (isUltP ? 1.22 : 1))); root.add(inner);
    var headGroup = new T.Group(), tailGroup = new T.Group(), wings = [], legs = [];
    var skinMat = realProcMatFor("pter", "double"), wingMat = realProcMatFor("pter", "wing");
    /* ---- 躯干（紧凑流线，覆绒羽，不是圆鸡身） ---- */
    var bodyParts = [];
    bodyParts.push({ g: prim.sph(1, 16, 12), c: bodyC, p: [0, 1.06, -0.04], s: [0.27, 0.27, 0.50] });
    bodyParts.push({ g: prim.sph(1, 14, 10), c: mixHex(bodyC, bellyC, 0.25), p: [0, 1.15, 0.22], s: [0.235, 0.225, 0.27] });
    bodyParts.push({ g: prim.sph(1, 13, 9), c: bellyC, p: [0, 0.97, 0.12], s: [0.225, 0.20, 0.38] });
    bodyParts.push({ g: prim.sph(1, 11, 8), c: mixHex(bodyC, darkC, 0.35), p: [0, 1.30, -0.20], s: [0.19, 0.085, 0.26] });
    /* 颈背深色羽带 */
    for (var bi = 0; bi < 4; bi++) bodyParts.push({ g: prim.sph(1, 9, 6), c: mixHex(bodyC, darkC, 0.28), p: [0, 1.31 - bi * 0.045, -0.36 - bi * 0.10], s: [0.15 - bi * 0.02, 0.04, 0.075] });
    /* 绒毛领（多层小软羽片，不是光鸡脖子） */
    for (var fi = 0; fi < 14; fi++) {
      var fa = fi / 14 * Math.PI * 2, fr = 0.22;
      bodyParts.push({ g: prim.sph(1, 8, 5), c: fi % 3 === 0 ? bellyC : mixHex(bodyC, creamC, 0.35), p: [Math.cos(fa) * fr * 0.9, 1.31 + (fi % 2) * 0.03, 0.26 + Math.sin(fa) * fr * 0.72], s: [0.075, 0.06, 0.085], r: [0, -fa, 0.2] });
    }
    /* 长颈（连续平滑） */
    mythChain(bodyParts, [[0, 1.24, 0.28], [0, 1.38, 0.39], [0, 1.50, 0.49], [0, 1.58, 0.56]], [0.115, 0.105, 0.095, 0.09], [bodyC, bodyC, mixHex(bodyC, bellyC, 0.3), bodyC], 10);
    for (var nb = 0; nb < 5; nb++) bodyParts.push({ g: prim.sph(1, 8, 6), c: mixHex(bodyC, bellyC, 0.5), p: [0, 1.26 + nb * 0.065, 0.32 + nb * 0.055], s: [0.085, 0.07, 0.10] });
    /* ---- 头（长无齿喙 + 连续后掠长冠 + 写实小眼/眼睑/鼻孔） ---- */
    var hp = [], eyeParts = [], darkParts = [];
    hp.push({ g: prim.sph(1, 16, 12), c: bodyC, p: [0, 0.01, 0.0], s: [0.205, 0.185, 0.25] });
    hp.push({ g: prim.sph(1, 13, 9), c: mixHex(bodyC, bellyC, 0.4), p: [0, -0.06, 0.12], s: [0.16, 0.12, 0.18] });
    /* 上喙：连续渐细（8 段重叠椭球，自皮肤过渡到角质骨色，微下弯） */
    for (var bk = 0; bk < 9; bk++) {
      var bt = bk / 8;
      var bz = 0.16 + bt * 0.84, by = -0.015 - bt * 0.115 - bt * bt * 0.015;
      var bw = 0.115 * (1 - bt * 0.74) + 0.018, bh = 0.088 * (1 - bt * 0.66) + 0.015;
      var bc = bt < 0.32 ? mixHex(bodyC, cBone, bt / 0.32 * 0.55) : mixHex(cBone, cRust, 0.12 + bt * 0.30);
      hp.push({ g: prim.sph(1, 10, 7), c: bc, p: [0, by, bz], s: [bw, bh, 0.135 - bt * 0.05], r: [0.10 + bt * 0.08, 0, 0] });
    }
    /* 下喙：稍细短 */
    for (var lk = 0; lk < 7; lk++) {
      var lt = lk / 6, lz = 0.16 + lt * 0.74, ly = -0.088 - lt * 0.088;
      hp.push({ g: prim.sph(1, 9, 6), c: mixHex(cBone, bellyC, 0.28 + lt * 0.12), p: [0, ly, lz], s: [0.090 * (1 - lt * 0.70) + 0.014, 0.050 * (1 - lt * 0.68) + 0.010, 0.13 - lt * 0.045], r: [0.08, 0, 0] });
    }
    /* 连续后掠头冠：16 段高度重叠椭球，沿上凸后掠曲线，皮纹+角质渐变（不是香肠节） */
    var crestK = (longCrest ? 1.0 : 0.50) * (isBabyP ? 0.42 : (isUltP ? 1.26 : 1));
    var cC0 = mixHex(accentC, bodyC, 0.24), cC1 = mixHex(accentC, hornC, 0.26), cC2 = mixHex(accentC, darkC, 0.30);
    var cN = 18;
    for (var ci = 0; ci < cN; ci++) {
      var ct = ci / (cN - 1);
      var cy2 = 0.085 + 0.56 * Math.pow(ct, 1.22) * crestK;
      var cz2 = -0.05 - 0.98 * ct * crestK;
      var cTh = 0.036 * (1 - ct * 0.72) + 0.012;
      var cWd = 0.085 * (1 - ct * 0.60) + 0.020;
      var cLen = 0.075 * (1 - ct * 0.30) + 0.030;
      var tang = Math.atan2(-0.98 * crestK, 0.56 * 1.22 * Math.pow(Math.max(ct, 0.08), 0.22) * crestK);
      var cc = ct < 0.25 ? mixHex(cC0, bodyC, 0.2) : (ct < 0.72 ? cC1 : mixHex(cC1, cC2, (ct - 0.72) / 0.28));
      hp.push({ g: prim.sph(1, 10, 6), c: cc, p: [0, cy2, cz2], s: [cTh, cWd, cLen], r: [tang, 0, 0] });
      /* 冠面纵脊（贴冠面，增强骨质层次） */
      if (ci % 2 === 0) hp.push({ g: prim.sph(1, 7, 5), c: mixHex(cc, cBone, 0.35), p: [0, cy2 + 0.018, cz2 - 0.012], s: [cTh * 0.45, cWd * 0.42, cLen * 0.86], r: [tang, 0, 0] });
    }
    /* 鼻孔、嘴线、眶前孔、颊部短绒 */
    darkParts.push({ g: prim.sph(0.018, 6, 5), c: 0x1a1410, p: [0.055, -0.012, 0.30], s: [1, 0.7, 1.5] });
    darkParts.push({ g: prim.sph(0.018, 6, 5), c: 0x1a1410, p: [-0.055, -0.012, 0.30], s: [1, 0.7, 1.5] });
    darkParts.push({ g: prim.sph(1, 10, 5), c: 0x2b1a17, p: [0, -0.075, 0.44], s: [0.075, 0.022, 0.34], r: [0.10, 0, 0] });
    for (var hf2 = 0; hf2 < 6; hf2++) hp.push({ g: prim.sph(1, 8, 5), c: mixHex(bodyC, creamC, 0.35), p: [(hf2 % 2 ? 1 : -1) * 0.17, -0.08 - (hf2 % 3) * 0.01, -0.04 - Math.floor(hf2 / 2) * 0.04], s: [0.055, 0.07, 0.09], r: [0.2, 0, 0] });
    /* 写实小眼：暗色眼睑/眼窝 + 琥珀虹膜 + 黑瞳 + 小高光，眉脊 */
    for (var es = -1; es <= 1; es += 2) {
      var ex = es * 0.172, ey = 0.048, ez = 0.145, er = 0.048;
      hp.push({ g: prim.sph(1, 9, 7), c: mixHex(bodyC, darkC, 0.45), p: [ex, ey + er * 0.58, ez + 0.02], s: [er * 1.25, er * 0.50, er * 0.8], r: [-0.15, 0, es * 0.12] });
      hp.push({ g: prim.sph(1, 8, 6), c: mixHex(bodyC, darkC, 0.38), p: [ex, ey - er * 0.55, ez + 0.02], s: [er * 1.12, er * 0.38, er * 0.72], r: [0.12, 0, es * 0.08] });
      hp.push({ g: prim.sph(1, 9, 7), c: mixHex(bodyC, darkC, 0.32), p: [ex, ey + er * 1.30, ez + 0.01], s: [er * 1.55, er * 0.42, er * 0.95], r: [-0.35, es * 0.10, es * 0.18] });
      eyeParts.push({ g: prim.sph(1, 10, 8), c: 0x17110d, p: [ex, ey, ez - 0.006], s: [er * 1.14, er * 1.22, er * 0.56] });
      eyeParts.push({ g: prim.sph(1, 10, 8), c: 0x6a451d, p: [ex, ey, ez + 0.016], s: [er * 0.82, er * 0.90, er * 0.45] });
      eyeParts.push({ g: prim.sph(1, 9, 7), c: 0x070605, p: [ex - es * 0.004, ey, ez + 0.038], s: [er * 0.42, er * 0.50, er * 0.23] });
      eyeParts.push({ g: prim.sph(1, 6, 5), c: 0xf0ece2, p: [ex - es * er * 0.20, ey + er * 0.24, ez + 0.054], s: [er * 0.16, er * 0.16, er * 0.10] });
    }
    var hgeo = merge(hp, { linear: true }); realBoxUVGeo(hgeo, 0.44); headGroup.add(new T.Mesh(hgeo, skinMat));
    if (darkParts.length) { var dgeo = merge(darkParts, { linear: true }); realBoxUVGeo(dgeo, 0.3); headGroup.add(new T.Mesh(dgeo, skinMat)); }
    var heGeo = merge(eyeParts, { linear: true }); headGroup.add(new T.Mesh(heGeo, realEyeMat));
    if (isUltP) {
      /* 究极自然巨兽：骨质头冠棘 + 翼缘自然浅色生物光带（无粉彩/星冠/光翼） */
      var ultH = [];
      for (var uh = -1; uh <= 1; uh += 2) { addSeg(ultH, 0, 0.16, -0.08, uh * 0.10, 0.44, -0.34, 0.045, 0.022, cBone, 8); ultH.push({ g: prim.cone(0.045, 0.15, 6), c: mixHex(cBone, cRust, 0.22), p: [uh * 0.115, 0.49, -0.39], r: [-0.95, 0, uh * 0.35] }); }
      var uhGeo = merge(ultH, { linear: true }); realBoxUVGeo(uhGeo, 0.28); headGroup.add(new T.Mesh(uhGeo, realHornMat()));
    }
    headGroup.position.set(0, 1.60, 0.60); headGroup.scale.setScalar(isBabyP ? 1.34 : 1.0); inner.add(headGroup);
    /* ---- 双翼（局部 +x；大翼膜连续网格 + 清晰翼骨/翼指骨/腕爪 + 4 条翼脉） ---- */
    var leadPts = [[0.0, 0.02, 0.02], [0.26, 0.09, 0.03], [0.50, 0.17, 0.02], [0.72, 0.25, 0.01], [0.98, 0.32, -0.02], [1.26, 0.38, -0.05], [1.56, 0.43, -0.09], [1.84, 0.46, -0.12], [2.06, 0.47, -0.15]];
    var trailPts = [[0.02, -0.10, -0.44], [0.32, -0.24, -0.68], [0.68, -0.31, -0.74], [1.02, -0.28, -0.67], [1.34, -0.19, -0.57], [1.62, -0.06, -0.45], [1.86, 0.12, -0.34], [2.06, 0.47, -0.15]];
    var memGeo = realMembraneGeo(leadPts, trailPts, 20, 8, wingC, wingDark, wingLight, 2.06);
    var wBoneParts = [], wVeinParts = [];
    function wpAt(arr, t) { var f = clamp(t, 0, 1) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), u = f - i; return [arr[i][0] + (arr[i + 1][0] - arr[i][0]) * u, arr[i][1] + (arr[i + 1][1] - arr[i][1]) * u, arr[i][2] + (arr[i + 1][2] - arr[i][2]) * u]; }
    /* 肱骨/桡尺骨（0→0.52）与翼指骨（0.52→1） */
    for (var bi2 = 0; bi2 < 12; bi2++) {
      var t0 = bi2 / 12 * 0.52, t1 = (bi2 + 1) / 12 * 0.52;
      var p0 = wpAt(leadPts, t0), p1 = wpAt(leadPts, t1);
      var r0 = 0.070 - (t0 / 0.52) * 0.026, r1 = 0.070 - (t1 / 0.52) * 0.026;
      var bc2 = bi2 < 4 ? mixHex(bodyC, cBone, 0.25 + bi2 * 0.08) : mixHex(bodyC, cBone, 0.55 + bi2 * 0.03);
      addSeg(wBoneParts, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], r0, r1, bc2, 8);
      if (bi2 === 0 || bi2 === 6 || bi2 === 11) wBoneParts.push({ g: prim.sph(1, 9, 7), c: mixHex(bodyC, cBone, 0.45), p: [p1[0], p1[1], p1[2] + 0.012], s: [r1 * 1.18, r1 * 1.18, r1 * 1.25] });
    }
    for (var fi2 = 0; fi2 < 10; fi2++) {
      var u0 = 0.52 + fi2 / 10 * 0.48, u1 = 0.52 + (fi2 + 1) / 10 * 0.48;
      var q0 = wpAt(leadPts, u0), q1 = wpAt(leadPts, u1);
      var rr0 = 0.036 * (1 - (u0 - 0.52) / 0.48 * 0.72) + 0.008, rr1 = 0.036 * (1 - (u1 - 0.52) / 0.48 * 0.72) + 0.008;
      addSeg(wBoneParts, q0[0], q0[1], q0[2], q1[0], q1[1], q1[2], rr0, rr1, mixHex(cBone, cRust, 0.28 + (u0 - 0.52) * 0.4), 7);
      if (fi2 === 0 || fi2 === 4 || fi2 === 9) wBoneParts.push({ g: prim.sph(1, 8, 6), c: mixHex(cBone, cRust, 0.35), p: [q1[0], q1[1], q1[2] + 0.006], s: [rr1 * 1.35, rr1 * 1.25, rr1 * 1.15] });
    }
    /* 腕爪（小钩爪） */
    wBoneParts.push({ g: prim.sph(1, 7, 5), c: cBone, p: [0.72, 0.26, 0.08], s: [0.032, 0.030, 0.070] });
    wBoneParts.push({ g: prim.cone(0.026, 0.13, 6), c: mixHex(cBone, cRust, 0.22), p: [0.76, 0.30, 0.15], r: [0.65, 0.25, -0.5] });
    /* 翼脉：自腕部向后缘 4 条细分支 */
    var wrist = wpAt(leadPts, 0.52);
    var veinEnds = [0.30, 0.50, 0.68, 0.82];
    for (var vi2 = 0; vi2 < veinEnds.length; vi2++) {
      var vt = veinEnds[vi2], te = wpAt(trailPts, vt);
      var mid = [wrist[0] + (te[0] - wrist[0]) * 0.5 + 0.04, wrist[1] + (te[1] - wrist[1]) * 0.5 + 0.05, wrist[2] + (te[2] - wrist[2]) * 0.5 - 0.035];
      addSeg(wVeinParts, wrist[0], wrist[1], wrist[2] + 0.012, mid[0], mid[1], mid[2] + 0.012, 0.013, 0.008, wingDark, 5);
      addSeg(wVeinParts, mid[0], mid[1], mid[2] + 0.012, te[0], te[1], te[2] + 0.015, 0.008, 0.003, wingDark, 5);
    }
    var wbGeo = merge(wBoneParts, { linear: true }); realBoxUVGeo(wbGeo, 0.42);
    var wvGeo = merge(wVeinParts, { linear: true }); realBoxUVGeo(wvGeo, 0.42);
    var wl = new T.Group(), wr = new T.Group(); var wscale = isBabyP ? 0.70 : (isUltP ? 1.16 : 1.0);
    wl.position.set(-0.235, 1.16, 0.02); wl.scale.set(-wscale, wscale, wscale);
    wr.position.set(0.235, 1.16, 0.02); wr.scale.setScalar(wscale);
    [wl, wr].forEach(function (wg) {
      wg.add(new T.Mesh(memGeo, wingMat));
      wg.add(new T.Mesh(wbGeo, skinMat));
      wg.add(new T.Mesh(wvGeo, skinMat));
    });
    wings = [wl, wr]; inner.add(wl); inner.add(wr);
    /* ---- 小型后肢（暗灰褐细腿 + 三趾带蹼，不黄脚） ---- */
    for (var ls = -1; ls <= 1; ls += 2) {
      var lg = new T.Group(); lg.position.set(ls * 0.135, 0.70, -0.12);
      var lp = [];
      lp.push({ g: prim.sph(1, 9, 7), c: mixHex(bodyC, darkC, 0.25), p: [0, 0.02, 0], s: [0.090, 0.125, 0.105] });
      addSeg(lp, 0, 0.0, 0, 0, -0.20, 0.015, 0.070, 0.042, mixHex(bodyC, darkC, 0.32), 8);
      lp.push({ g: prim.sph(1, 8, 6), c: mixHex(bodyC, darkC, 0.35), p: [0, -0.20, 0.015], s: [0.052, 0.060, 0.055] });
      addSeg(lp, 0, -0.20, 0.015, 0, -0.38, 0.055, 0.042, 0.030, mixHex(bodyC, darkC, 0.38), 8);
      lp.push({ g: prim.sph(1, 9, 6), c: mixHex(bodyC, creamC, 0.22), p: [0, -0.42, 0.075], s: [0.095, 0.040, 0.135] });
      for (var tt = -1; tt <= 1; tt++) lp.push({ g: prim.sph(0.032, 7, 5), c: mixHex(cBone, cRust, 0.35), p: [tt * 0.060, -0.445, 0.185], s: [0.85, 0.65, 1.35] });
      lp.push({ g: prim.sph(0.028, 6, 4), c: mixHex(bodyC, darkC, 0.4), p: [0.10, -0.40, 0.09], s: [0.45, 0.3, 1.5], r: [0, 0.3, 0] });
      var lgGeo = merge(lp, { linear: true }); realBoxUVGeo(lgGeo, 0.38);
      lg.add(new T.Mesh(lgGeo, skinMat)); legs.push(lg); inner.add(lg);
    }
    /* ---- 短尾（带小绒羽扇） ---- */
    var tp = [];
    mythChain(tp, [[0, 0, 0], [0, -0.02, -0.16], [0, -0.01, -0.30], [0, 0.01, -0.40]], [0.105, 0.085, 0.055, 0.022], [bodyC, bodyC, mixHex(bodyC, bellyC, 0.35), mixHex(bodyC, darkC, 0.25)], 9);
    for (var tf = 0; tf < 5; tf++) tp.push({ g: prim.sph(1, 7, 4), c: tf % 2 ? mixHex(bodyC, creamC, 0.35) : mixHex(bodyC, darkC, 0.25), p: [(tf - 2) * 0.055, 0.03, -0.46], s: [0.036, 0.030, 0.12], r: [0.1, (tf - 2) * 0.26, 0] });
    var tgeo = merge(tp, { linear: true }); realBoxUVGeo(tgeo, 0.34);
    tailGroup.position.set(0, 1.03, -0.48); tailGroup.add(new T.Mesh(tgeo, skinMat)); inner.add(tailGroup);
    /* 躯干网格 */
    var bgeo = merge(bodyParts, { linear: true }); realBoxUVGeo(bgeo, 0.66);
    inner.add(new T.Mesh(bgeo, skinMat));
    /* 软影 */
    var sh = new T.Mesh(prim.circle(0.60, 18), blobMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(1.05, 1.15, 1); sh.position.y = 0.02; root.add(sh);
    root.userData = { dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: wings, phase: 0, stage: isBabyP ? 1 : (isUltP ? 4 : 2), seed: opts.seed, plan: plan, clay: false, real: true, organic: isBabyP || isUltP, height: isBabyP ? 1.1 : (isUltP ? 2.0 : 1.7), renderScale: 1.2, worldHeight: isBabyP ? 1.15 : (isUltP ? 2.1 : 1.85) };
    markNoCull(root);
    return root;
  }
  function addRealRigEyes(rootObj, rig, plan, pal, opts) {
    if (!rig || !rig.dims) return;
    if (plan !== "ther" && plan !== "cera" && plan !== "steg" && plan !== "rapt" && plan !== "pter" && plan !== "anky" && plan !== "spin" && plan !== "saur") return;
    var dims = rig.dims;
    var headBone = rig.boneList && rig.boneList.head;
    var headPos = headBone ? boneWrapPos(rig, headBone) : null;
    if (!headPos) headPos = new T.Vector3(0, dims.h * 0.82, dims.d * 0.2);
    var rs = new T.Vector3(); rootObj.getWorldScale(rs);
    var rsy = Math.max(0.05, Math.abs(rs.y) || 1);
    var anchor = rigClayAnchor(rootObj, rig, headBone, headPos);
    if (!anchor) { anchor = new T.Group(); rootObj.add(anchor); }
    var parts = [];
    for (var side = -1; side <= 1; side += 2) {
      var ec;
      if (plan === "ther") ec = new T.Vector3(headPos.x + side * dims.w * 0.185, headPos.y + dims.h * 0.062, headPos.z + dims.d * 0.062);
      else if (plan === "cera") ec = new T.Vector3(headPos.x + side * dims.w * 0.226, headPos.y + dims.h * 0.052, headPos.z + dims.d * 0.046);
      else if (plan === "steg") ec = new T.Vector3(headPos.x + side * dims.w * 0.18, headPos.y + dims.h * 0.050, headPos.z + dims.d * 0.006);
      else if (plan === "pter") ec = new T.Vector3(headPos.x + side * dims.h * 0.150, headPos.y + dims.h * 0.220, headPos.z + dims.d * 0.272);
      else if (plan === "anky") ec = new T.Vector3(headPos.x + side * dims.w * 0.275, headPos.y - 0.175, headPos.z + 0.57);
      else if (plan === "spin") ec = new T.Vector3(headPos.x + side * dims.w * 0.170, headPos.y + dims.h * 0.075, headPos.z + dims.d * 0.275);
      else if (plan === "saur") ec = new T.Vector3(headPos.x + side * dims.w * 0.080, headPos.y + dims.h * 0.022, headPos.z + dims.d * 0.042);
      else ec = new T.Vector3(headPos.x + side * dims.w * 0.22, headPos.y + dims.h * 0.060, headPos.z + dims.d * 0.022);
      var rEye = Math.max(0.014, dims.h * rsy * (plan === "ther" ? 0.020 : (plan === "cera" ? 0.0155 : (plan === "pter" ? 0.028 : (plan === "steg" ? 0.024 : (plan === "anky" ? 0.026 : (plan === "spin" ? 0.020 : (plan === "saur" ? 0.017 : 0.026))))))));
      var rl = new T.Vector3(ec.x - headPos.x, ec.y - headPos.y, ec.z - headPos.z).multiplyScalar(rsy);
      /* 暗色眼睑 + 深褐/琥珀虹膜 + 黑瞳 + 小高光（无白圆眼） */
      parts.push({ g: prim.sph(1, 10, 8), c: 0x1c1510, p: [rl.x, rl.y, rl.z - rEye * 0.10], s: [rEye * 1.18, rEye * 1.28, rEye * 0.55] });
      parts.push({ g: prim.sph(1, 10, 8), c: (plan === "ther" || plan === "rapt" ? 0x6a431c : 0x5a3a18), p: [rl.x, rl.y, rl.z + rEye * 0.04], s: [rEye * 0.82, rEye * 0.90, rEye * 0.46] });
      parts.push({ g: prim.sph(1, 9, 7), c: 0x080706, p: [rl.x - side * rEye * 0.02, rl.y, rl.z + rEye * 0.22], s: [rEye * 0.45, rEye * 0.55, rEye * 0.24] });
      parts.push({ g: prim.sph(1, 6, 5), c: 0xf2efe6, p: [rl.x - side * rEye * 0.20, rl.y + rEye * 0.24, rl.z + rEye * 0.38], s: [rEye * 0.17, rEye * 0.17, rEye * 0.10] });
    }
    var mesh = new T.Mesh(merge(parts, { linear: true }), realEyeMat);
    anchor.add(mesh);
    if (!rig.realEyes) rig.realEyes = [];
    rig.realEyes.push(mesh);
  }
  /* v193b：从实际蒙皮顶点采样背部表面高度（wrap 坐标），特征件贴合体表不悬浮 */
  function realSurfaceProfileNow(rootObj, rig) {
    if (rig._realSurf) return rig._realSurf;
    var bins = {}, wrap = rig.wrap, sk = [];
    try {
      rootObj.updateMatrixWorld(true);
      rootObj.traverse(function (o) { if (o.isSkinnedMesh && !o.__realSurfSkip) sk.push(o); });
      var v = new T.Vector3(), wv = new T.Vector3();
      sk.forEach(function (o) {
        var g = o.geometry, pa = g && g.attributes && g.attributes.position; if (!pa) return;
        var step = Math.max(1, Math.floor(pa.count / 800));
        for (var i = 0; i < pa.count; i += step) {
          try { if (o.boneTransform) o.boneTransform(i, v); else v.set(pa.getX(i), pa.getY(i), pa.getZ(i)); } catch (e) { continue; }
          wv.copy(v).applyMatrix4(o.matrixWorld); wrap.worldToLocal(wv);
          var k = Math.round(wv.z * 5) / 5, b = bins[k] || (bins[k] = { top: -9, bot: 9, xmax: 0 });
          if (wv.y > b.top) b.top = wv.y; if (wv.y < b.bot) b.bot = wv.y; if (Math.abs(wv.x) > b.xmax) b.xmax = Math.abs(wv.x);
        }
      });
    } catch (e) {}
    function topAt(z) {
      var k = Math.round(z * 5) / 5;
      if (bins[k]) return bins[k].top;
      for (var d = 0.2; d <= 1.4; d += 0.2) {
        var k1 = Math.round((k + d) * 5) / 5, k2 = Math.round((k - d) * 5) / 5;
        if (bins[k1]) return bins[k1].top; if (bins[k2]) return bins[k2].top;
      }
      return null;
    }
    rig._realSurf = { bins: bins, topAt: topAt };
    return rig._realSurf;
  }
  /* v193b：写实物种特征件（牙列/口腔/唇龈/眼睑/眉脊/鼻孔/耳孔 + 三角盾角鳞盾/剑龙圆骨板/甲龙骨甲尾锤/棘龙帆/迅猛龙羽毛/长颈龙背甲），挂骨骼随动画 */
  function addRealRigFeatures(rootObj, rig, plan, pal, opts) {
    if (!rig || !rig.dims || (opts && opts.clay) || (opts && opts._noFeat)) return;
    /* 世界野龙/牧场远景走轻量：跳过细节特征件，保住 draw calls/三角预算；主角/坐骑/打样仍完整写实 */
    if (opts && opts.detail === false) return;
    var dims = rig.dims, bl = rig.boneList || {};
    var sp = speciesInfo(opts && opts.seed);
    var P = (opts && opts.p) || (sp && sp.p) || {}, F = (opts && opts.flags) || (sp && sp.flags) || {};
    var headBone = bl.head, spineBone = bl.spine || bl.back || bl.hips, tailBone = bl.tail;
    var handL = bl.handL || bl.frontL || bl.spine, handR = bl.handR || bl.frontR || bl.spine;
    var headPos = headBone ? boneWrapPos(rig, headBone) : new T.Vector3(0, dims.h * 0.82, dims.d * 0.2);
    var spinePos = spineBone ? boneWrapPos(rig, spineBone) : new T.Vector3(0, dims.h * 0.6, 0);
    var tailPos = tailBone ? boneWrapPos(rig, tailBone) : new T.Vector3(0, dims.h * 0.55, -dims.d * 0.3);
    var handLPos = handL ? boneWrapPos(rig, handL) : new T.Vector3(0.2, dims.h * 0.55, dims.d * 0.1);
    var handRPos = handR ? boneWrapPos(rig, handR) : new T.Vector3(-0.2, dims.h * 0.55, dims.d * 0.1);
    var anchors = {};
    function getAnchor(key, bone, origin) {
      if (anchors[key]) return anchors[key];
      var a = bone ? rigClayAnchor(rootObj, rig, bone, origin) : null;
      if (!a) { a = new T.Group(); rootObj.add(a); }
      anchors[key] = a; anchors[key].__origin = origin; return a;
    }
    var aHead = getAnchor("head", headBone, headPos);
    var aSpine = getAnchor("spine", spineBone, spinePos);
    var aTail = getAnchor("tail", tailBone, tailPos);
    var aHandL = getAnchor("handL", handL, handLPos), aHandR = getAnchor("handR", handR, handRPos);
    function off(origin, x, y, z) { return [x - origin.x, y - origin.y, z - origin.z]; }
    function E(parts, origin, col, x, y, z, sx, sy, sz, rx, ry, rz, seg) {
      parts.push({ g: prim.sph(1, seg || 9, Math.max(5, Math.round((seg || 9) * 0.68))), c: col, p: off(origin, x, y, z), s: [sx, sy, sz], r: [rx || 0, ry || 0, rz || 0] });
    }
    function C(parts, origin, col, x, y, z, r, h, rx, ry, rz, seg) {
      parts.push({ g: prim.cone(r, h, seg || 6), c: col, p: off(origin, x, y, z), s: [1, 1, 1], r: [rx || 0, ry || 0, rz || 0] });
    }
    function Seg(parts, origin, ax, ay, az, bx, by, bz, rA, rB, col, seg) {
      var pa = off(origin, ax, ay, az), pb = off(origin, bx, by, bz);
      addSeg(parts, pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], rA, rB, col, seg || 7);
    }
    function build(anchor, parts, kind, tile, planKey) {
      if (!parts || !parts.length) return null;
      try {
        var geo = merge(parts, { linear: true });
        realBoxUVGeo(geo, tile || 0.72);
        var mat = kind === "horn" ? realHornMat() : (kind === "feather" ? realFeatherMat() : realProcMatFor(planKey || plan, kind === "wing" ? "wing" : "skin"));
        var m = new T.Mesh(geo, mat); m.name = 'realFeat-' + plan + '-' + kind; m.userData.realFeature = true; anchor.add(m); return m;
      } catch (e) { return null; }
    }
    function lidParts(skin, origin, side, x, y, z, rEye, colLid, colBrow) {
      E(skin, origin, colLid, x, y + rEye * 0.62, z + rEye * 0.10, rEye * 1.15, rEye * 0.50, rEye * 0.72, -0.12, 0, side * 0.08, 8);
      E(skin, origin, colLid, x, y - rEye * 0.62, z + rEye * 0.08, rEye * 1.05, rEye * 0.36, rEye * 0.60, 0.10, 0, side * 0.06, 8);
      E(skin, origin, colBrow, x, y + rEye * 1.42, z + rEye * 0.10, rEye * 1.55, rEye * 0.42, rEye * 0.95, -0.30, side * 0.15, side * 0.16, 9);
    }
    var cBody = pal.body, cBelly = pal.belly, cAcc = pal.accent, cHorn = pal.horn, cDark = pal.dark || mixHex(pal.body, 0x1c1b15, 0.55);
    var cBone = mixHex(cHorn, 0xd9cdb0, 0.35);
    var cIvory = 0xe6dcc0, cMouth = 0x4b2622, cGum = 0x7b4034, cClaw = 0x2f2922;
    var _surf = null; try { _surf = realSurfaceProfileNow(rootObj, rig); } catch (eSf) {}
    function topAt(z) { return _surf ? _surf.topAt(z) : null; }

    if (plan === "ther") {
      var skinH = [], hornH = [], darkH = [], skinB = [];
      var eyeR = Math.max(0.03, dims.h * 0.020);
      var eyeC = [[-0.222, 1.58, 1.39], [0.142, 1.58, 1.39]];
      for (var ei = 0; ei < 2; ei++) lidParts(skinH, headPos, ei === 0 ? -1 : 1, eyeC[ei][0], eyeC[ei][1], eyeC[ei][2], eyeR, mixHex(cDark, cBody, 0.35), mixHex(cDark, cBody, 0.25));
      /* 口腔深色、舌、上下牙列、唇龈 */
      E(darkH, headPos, cMouth, -0.04, 1.40, 1.48, 0.12, 0.045, 0.25);
      E(skinH, headPos, 0x8a4a44, -0.04, 1.375, 1.44, 0.075, 0.025, 0.15);
      for (var side = -1; side <= 1; side += 2) {
        var xB = side < 0 ? -0.04 : -0.04;
        /* 唇线 */
        Seg(skinH, headPos, xB + side * 0.148, 1.495, 1.28, xB + side * 0.095, 1.475, 1.56, 0.015, 0.013, cDark, 6);
        Seg(skinH, headPos, xB + side * 0.095, 1.475, 1.56, xB + side * 0.045, 1.452, 1.78, 0.013, 0.009, cDark, 6);
        for (var ti = 0; ti < 8; ti++) {
          var tz = 1.30 + ti * 0.063, tx = xB + side * (0.132 - ti * 0.0115), tyU = 1.475 - ti * 0.009, tyL = 1.375 - ti * 0.007 + (ti > 5 ? 0.012 : 0);
          var tlen = 0.048 + (ti === 1 || ti === 2 ? 0.018 : 0) - (ti > 5 ? 0.012 : 0);
          C(hornH, headPos, cIvory, tx, tyU - tlen * 0.35, tz, 0.0155, tlen, Math.PI + 0.10, 0, side * 0.06, 5);
          if (ti < 7) C(hornH, headPos, mixHex(cIvory, cHorn, 0.35), tx - side * 0.008, tyL + 0.018, tz - 0.02, 0.0125, tlen * 0.72, 0.06, 0, side * 0.04, 5);
        }
        /* 眉脊/鼻翼/耳孔/咬肌 */
        E(skinH, headPos, mixHex(cBody, cDark, 0.42), xB + side * 0.135, 1.69, 1.36, 0.065, 0.040, 0.17, -0.18, side * 0.18, side * 0.22, 9);
        E(skinH, headPos, cBody, xB + side * 0.04, 1.605, 1.735, 0.026, 0.018, 0.045, -0.1, 0, 0, 7);
        E(darkH, headPos, 0x1a1410, xB + side * 0.045, 1.603, 1.758, 0.014, 0.010, 0.022, 0, 0, 0, 6);
        E(darkH, headPos, 0x1c1511, xB + side * 0.185, 1.56, 1.255, 0.022, 0.055, 0.042, 0, 0, 0, 7);
        E(skinH, headPos, mixHex(cBody, cDark, 0.22), xB + side * 0.205, 1.45, 1.20, 0.075, 0.125, 0.17, 0.10, side * -0.12, 0, 10);
      }
      /* 颈背/背部成对小型骨化皮内成骨 & 尾根过渡（按真实背部高度贴合） */
      var scZ = [0.92, 0.66, 0.38, 0.08, -0.24, -0.58, -0.92, -1.26, -1.60, -1.90];
      for (var si = 0; si < scZ.length; si++) {
        var sy0 = topAt(scZ[si]); if (sy0 == null) sy0 = 1.4 - si * 0.08;
        E(skinB, spinePos, mixHex(cDark, cBody, 0.32), 0, sy0 - 0.012, scZ[si], 0.052, 0.032, 0.09, 0.15, 0, 0, 7);
        if (si > 0 && si < 7) for (var sx2 = -1; sx2 <= 1; sx2 += 2) E(skinB, spinePos, mixHex(cDark, cBody, 0.38), sx2 * 0.10, sy0 - 0.075, scZ[si] - 0.03, 0.044, 0.026, 0.078, 0.2, sx2 * 0.32, 0, 6);
      }
      build(aHead, skinH, "skin", 0.7, "ther"); build(aHead, hornH, "horn", 0.28, "ther"); build(aHead, darkH, "skin", 0.55, "ther"); build(aSpine, skinB, "skin", 0.6, "ther");
    } else if (plan === "cera") {
      var skinH2 = [], hornH2 = [], skinB2 = [];
      var eyeCh = [[-0.130, 0.97, 0.576], [0.090, 0.97, 0.576]];
      for (var e2 = 0; e2 < 2; e2++) lidParts(skinH2, headPos, e2 === 0 ? -1 : 1, eyeCh[e2][0], eyeCh[e2][1], eyeCh[e2][2], Math.max(0.024, dims.h * 0.0155), mixHex(cDark, cBody, 0.3), mixHex(cDark, cBody, 0.22));
      /* 宽颈盾：分段盾板（深色后衬 + 主盾面 + 珊瑚/锈色缘 + 盾缘骨突）；盖住旧小盾 */
      var frC = [0, 1.27, 0.27], frRx = -0.40;
      E(skinH2, headPos, mixHex(cAcc, cDark, 0.34), frC[0], frC[1] - 0.02, frC[2] - 0.070, 0.415, 0.335, 0.055, frRx, 0, 0, 14);
      E(skinH2, headPos, mixHex(cBody, cAcc, 0.18), frC[0], frC[1], frC[2], 0.385, 0.305, 0.075, frRx, 0, 0, 14);
      for (var fs = 0; fs < 11; fs++) {
        var fa = -0.12 + fs * (Math.PI + 0.24) / 10;
        var fx = Math.cos(fa) * 0.375, fy = Math.sin(fa) * 0.295, fz = 0.035;
        var cy = Math.cos(frRx), sy = Math.sin(frRx);
        var wy = fy * cy - fz * sy, wz = fy * sy + fz * cy;
        E(hornH2, headPos, cBone, frC[0] + fx, frC[1] + wy, frC[2] + wz, 0.032, 0.036, 0.036, 0, 0, 0, 6);
        C(hornH2, headPos, mixHex(cBone, cHorn, 0.25), frC[0] + fx * 1.10, frC[1] + wy * 1.10, frC[2] + wz * 1.14, 0.026, 0.085, frRx + (fa - Math.PI / 2) * 0.15, -fa + Math.PI / 2, 0, 5);
        if (fs % 2 === 0) E(skinH2, headPos, mixHex(cAcc, cBone, 0.42), frC[0] + fx * 0.78, frC[1] + wy * 0.78, frC[2] + wz * 0.78 + 0.055, 0.045, 0.052, 0.025, frRx, 0, 0, 7);
      }
      /* 三只角：角质环纹分节（深色环带）+ 圆钝尖端，骨色不橘红 */
      for (var hs = -1; hs <= 1; hs += 2) {
        var hx = hs * 0.095, hpth = [[1.055, 0.635], [1.145, 0.705], [1.235, 0.775], [1.310, 0.835], [1.355, 0.875]];
        for (var hk = 0; hk < hpth.length - 1; hk++) {
          var r0 = 0.050 - hk * 0.009, r1 = 0.050 - (hk + 1) * 0.009 + 0.004;
          var colRing = hk % 2 === 0 ? mixHex(cBone, cHorn, 0.15) : mixHex(cBone, cDark, 0.20);
          Seg(hornH2, headPos, hx + hs * hk * 0.010, hpth[hk][0], hpth[hk][1], hx + hs * (hk + 1) * 0.010, hpth[hk + 1][0], hpth[hk + 1][1], r0, hk === hpth.length - 2 ? 0.008 : r1, colRing, 8);
          E(hornH2, headPos, mixHex(cBone, cDark, 0.12), hx + hs * hk * 0.010, hpth[hk][0], hpth[hk][1], r0 * 1.06, r0 * 0.56, r0 * 1.06, Math.PI / 2, 0, 0, 8);
        }
        C(hornH2, headPos, mixHex(cBone, cDark, 0.30), hx + hs * 0.036, 1.375, 0.885, 0.017, 0.085, 0.12, -0.2, -hs * 0.12, 6);
      }
      var noseH = [[0.895, 0.72], [0.965, 0.79], [1.025, 0.84], [1.055, 0.868]];
      for (var nk = 0; nk < noseH.length - 1; nk++) Seg(hornH2, headPos, 0, noseH[nk][0], noseH[nk][1], 0, noseH[nk + 1][0], noseH[nk + 1][1], 0.052 - nk * 0.010, nk === 2 ? 0.009 : 0.044 - nk * 0.010, nk % 2 ? mixHex(cBone, cDark, 0.16) : mixHex(cBone, cHorn, 0.15), 8);
      C(hornH2, headPos, mixHex(cBone, cDark, 0.28), 0, 0.86, 0.79, 0.065, 0.16, Math.PI / 2 - 0.22, 0, 0, 6);
      E(hornH2, headPos, mixHex(cBone, cDark, 0.3), 0, 0.852, 0.875, 0.052, 0.036, 0.094, 0.22, 0, 0, 8);
      /* 颈盾后缘/肩部皮内成骨 */
      for (var bi2 = 0; bi2 < 5; bi2++) E(skinB2, spinePos, mixHex(cDark, cBody, 0.45), 0, 1.06 - bi2 * 0.04, 0.1 - bi2 * 0.16, 0.055, 0.035, 0.09, 0.1, 0, 0, 6);
      build(aHead, skinH2, "skin", 0.68, "cera"); build(aHead, hornH2, "horn", 0.26, "cera"); build(aSpine, skinB2, "skin", 0.55, "cera");
      try { var sh = rootObj.userData && rootObj.userData.inner; if (sh && sh.parent) { /* noop */ } } catch (eSh) {}
    } else if (plan === "steg") {
      var plateH = [], plateSkin = [], tailH = [];
      var plateZ = [0.66, 0.40, 0.14, -0.12, -0.38, -0.64, -0.90, -1.16, -1.42, -1.68];
      var plateHt = [0.26, 0.38, 0.48, 0.56, 0.58, 0.54, 0.46, 0.38, 0.30, 0.22];
      var plateW = [0.22, 0.28, 0.33, 0.36, 0.36, 0.34, 0.30, 0.26, 0.21, 0.17];
      for (var pi = 0; pi < plateZ.length; pi++) {
        var pxp = (pi % 2 ? -1 : 1) * 0.060, pz = plateZ[pi], ph = plateHt[pi], pw = plateW[pi];
        var baseTop = topAt(pz); if (baseTop == null) baseTop = 1.16 - Math.max(0, -pz) * 0.32;
        var baseY = baseTop - 0.05;
        var cPlate = mixHex(cBone, cBody, 0.20 + (pi % 3) * 0.04);
        E(plateSkin, spinePos, mixHex(cBody, cDark, 0.3), pxp, baseY - 0.01, pz, pw * 0.55, 0.055, pw * 0.34, 0.12, 0, 0, 8);
        E(plateH, spinePos, cPlate, pxp, baseY + ph * 0.46, pz, 0.045 + ph * 0.030, ph * 0.56, pw * 0.52, 0.12, 0, pi % 2 ? -0.08 : 0.08, 12);
        E(plateH, spinePos, mixHex(cPlate, cBone, 0.35), pxp + (pi % 2 ? -0.010 : 0.010), baseY + ph * 0.68, pz - 0.018, 0.032, ph * 0.28, pw * 0.34, 0.12, 0, 0, 10);
        E(plateH, spinePos, mixHex(cAcc, cDark, 0.36), pxp, baseY + ph * 0.18, pz, 0.038, ph * 0.12, pw * 0.44, 0.12, 0, 0, 9);
      }
      /* 覆盖旧背板根部的背脊皮肤带 */
      for (var rdz = 0.74; rdz >= -1.78; rdz -= 0.20) {
        var rdt = topAt(rdz); if (rdt == null) rdt = 1.16 - Math.max(0, -rdz) * 0.30;
        E(plateSkin, spinePos, mixHex(cBody, cDark, 0.28), 0, rdt - 0.035, rdz, 0.16, 0.085, 0.15, 0.10, 0, 0, 8);
      }
      for (var tsi = 0; tsi < 4; tsi++) {
        var tside = tsi < 2 ? -1 : 1, tz0 = -1.55 - (tsi % 2 === 0 ? 0 : 0.18), ty0 = 0.86 - tsi * 0.03;
        var tx0 = tside * 0.16, tx1 = tside * (0.34 + (tsi % 2) * 0.06), tz1 = tz0 - 0.24;
        Seg(tailH, tailPos, tx0, ty0, tz0, tx1, ty0 + 0.05, tz1, 0.055, 0.032, mixHex(cBone, cHorn, 0.2), 8);
        C(tailH, tailPos, mixHex(cBone, cDark, 0.28), tx1, ty0 + 0.06, tz1 - 0.05, 0.032, 0.14, -1.35, tside * -0.70, 0, 6);
        E(tailH, tailPos, mixHex(cAcc, cDark, 0.35), tx0, ty0, tz0, 0.060, 0.060, 0.065, 0, 0, 0, 7);
      }
      for (var tpl = 0; tpl < 4; tpl++) E(plateSkin, tailPos, mixHex(cBody, cDark, 0.25), (tpl % 2 ? -1 : 1) * 0.06, 0.76 - tpl * 0.04, -1.38 - tpl * 0.13, 0.08, 0.07, 0.12, 0.1, 0, 0, 7);
      build(aSpine, plateH, "horn", 0.32, "steg"); build(aSpine, plateSkin, "skin", 0.55, "steg"); build(aTail, tailH, "horn", 0.28, "steg");
    } else if (plan === "rapt") {
      var featParts = [], skinH3 = [], hornH3 = [];
      var eyeRr = Math.max(0.024, dims.h * 0.020);
      var eyeCr = [[-0.130, 1.135, 0.915], [0.070, 1.135, 0.915]];
      for (var er = 0; er < 2; er++) lidParts(skinH3, headPos, er === 0 ? -1 : 1, eyeCr[er][0], eyeCr[er][1], eyeCr[er][2], eyeRr, mixHex(cDark, cBody, 0.35), mixHex(cDark, cBody, 0.25));
      /* 头部冠羽（向后上方后掠，不是竖耳）+ 颈后绒羽 */
      for (var hf = 0; hf < 7; hf++) {
        var hfx = -0.035 + (hf % 3 - 1) * 0.035, hfy = 1.115 + (hf > 3 ? 0.025 : 0), hfz = 0.875;
        var hlen = 0.34 - (hf % 3) * 0.04, hcol = hf % 3 === 0 ? mixHex(cAcc, cDark, 0.28) : (hf % 3 === 1 ? mixHex(cAcc, cHorn, 0.35) : mixHex(cBone, cAcc, 0.40));
        E(featParts, headPos, hcol, hfx, hfy + hlen * 0.10, hfz - hlen * 0.42, 0.028, 0.042, hlen * 0.54, -2.62 - (hf % 2) * 0.08, 0, (hf % 3 - 1) * 0.22, 8);
      }
      /* 牙列与口腔 */
      E(skinH3, headPos, cMouth, -0.035, 1.00, 1.02, 0.055, 0.025, 0.16);
      for (var rs = -1; rs <= 1; rs += 2) for (var rt = 0; rt < 6; rt++) {
        var rz = 0.90 + rt * 0.048, rx = -0.035 + rs * (0.060 - rt * 0.004), ry = 1.00 - rt * 0.006;
        C(hornH3, headPos, cIvory, rx, ry - 0.005, rz, 0.010, 0.040, Math.PI + 0.1, 0, rs * 0.05, 5);
      }
      /* 前臂羽翼（挂 handL/handR）：6 根飞羽 + 覆羽，自然锈褐/奶油/深褐横斑 */
      function addWingFeathers(anchor, origin, side) {
        var fp = [];
        for (var k = 0; k < 9; k++) {
          var len = 0.42 + k * 0.040, spread = side * (0.10 + k * 0.055);
          var col = k % 3 === 0 ? mixHex(cAcc, cDark, 0.36) : (k % 3 === 1 ? mixHex(cAcc, cHorn, 0.40) : mixHex(cBone, cAcc, 0.32));
          var cx = origin.x + side * (0.035 + k * 0.015), cy = origin.y + 0.045 + k * 0.010, cz = origin.z - 0.10 - len * 0.40;
          E(fp, origin, col, cx, cy, cz, 0.025, 0.048, len * 0.54, -0.12, spread * 0.5, side * 0.14, 7);
          E(fp, origin, mixHex(col, cBone, 0.35), cx - side * 0.01, cy + 0.018, cz + len * 0.20, 0.032, 0.040, len * 0.30, -0.12, spread * 0.5, side * 0.14, 6);
        }
        build(anchor, fp, "feather", 0.42, "rapt");
      }
      addWingFeathers(aHandL, handLPos, 1);
      addWingFeathers(aHandR, handRPos, -1);
      /* 尾羽扇（挂 tail） */
      var tailFe = [];
      for (var tf = 0; tf < 9; tf++) {
        var sideT = tf % 2 === 0 ? 1 : -1, spread = (tf - 4) * 0.12;
        var tlen = 0.58 - Math.abs(tf - 4) * 0.04, tz = -1.08 - Math.abs(tf - 4) * 0.02;
        var tcol = tf % 3 === 0 ? mixHex(cAcc, cDark, 0.35) : (tf % 3 === 1 ? mixHex(cAcc, cHorn, 0.36) : mixHex(cBone, cAcc, 0.35));
        E(tailFe, tailPos, tcol, spread * 0.62, 0.72 + (tf % 2) * 0.025, tz - tlen * 0.34, 0.030, 0.052, tlen * 0.54, 0.05, spread, 0, 7);
        E(tailFe, tailPos, mixHex(tcol, cDark, 0.30), spread * 0.50, 0.735 + (tf % 2) * 0.025, tz, 0.042, 0.060, tlen * 0.26, 0.05, spread, 0, 7);
      }
      for (var tb = 0; tb < 5; tb++) E(tailFe, tailPos, mixHex(cAcc, cHorn, 0.30), 0, 0.80 - tb * 0.03, -0.45 - tb * 0.22, 0.055, 0.045, 0.14, 0.15, 0, 0, 7);
      /* 颈背/背部小羽片 */
      var backFe = [];
      for (var bf = 0; bf < 10; bf++) {
        var bz2 = 0.62 - bf * 0.12, by2 = 0.88 - Math.max(0, bf - 5) * 0.05, bcol = bf % 2 ? mixHex(cAcc, cHorn, 0.35) : mixHex(cAcc, cDark, 0.25);
        E(backFe, spinePos, bcol, (bf % 2 ? -1 : 1) * 0.08, by2, bz2, 0.06, 0.055, 0.14, 0.35, 0, (bf % 2 ? 0.15 : -0.15), 7);
      }
      build(aTail, tailFe, "feather", 0.42, "rapt"); build(aSpine, backFe, "feather", 0.42, "rapt");
      build(aHead, skinH3, "skin", 0.55, "rapt"); build(aHead, hornH3, "horn", 0.25, "rapt"); build(aHead, featParts, "feather", 0.42, "rapt");
    } else if (plan === "anky") {
      var aSkinH = [], aBoneH = [], aSkinB = [], aBoneB = [], aTailS = [], aClub = [];
      var eyeA = [[-0.33, 0.80, 0.69], [0.33, 0.80, 0.69]];
      for (var ea = 0; ea < 2; ea++) lidParts(aSkinH, headPos, ea === 0 ? -1 : 1, eyeA[ea][0], eyeA[ea][1], eyeA[ea][2], Math.max(0.028, dims.h * 0.026), mixHex(cDark, cBody, 0.35), mixHex(cDark, cBody, 0.25));
      /* 头部装甲：鼻角、颊角、头顶小骨甲 */
      for (var ah = -1; ah <= 1; ah += 2) { C(aBoneH, headPos, mixHex(cBone, cHorn, 0.2), ah * 0.28, 0.96, 0.38, 0.075, 0.26, -0.55, 0, ah * 0.72, 6); C(aBoneH, headPos, mixHex(cBone, cDark, 0.25), ah * 0.38, 0.86, 0.50, 0.055, 0.17, -0.85, 0, ah * 0.95, 6); }
      E(aSkinH, headPos, mixHex(cBody, cDark, 0.25), 0, 1.04, 0.38, 0.26, 0.10, 0.30, 0.15, 0, 0, 9);
      E(aBoneH, headPos, mixHex(cBone, cBody, 0.3), 0, 0.90, 0.88, 0.14, 0.07, 0.14, 0.2, 0, 0, 8);
      /* 背甲：4 列圆润骨甲片 + 侧缘骨刺，贴合真实背部高度，覆盖旧低模甲片 */
      for (var row = 0; row < 8; row++) {
        var az = 0.66 - row * 0.26, rowTop = topAt(az); if (rowTop == null) rowTop = 0.98 - Math.abs(az) * 0.12;
        rowTop -= 0.035;
        var aw = 1 - Math.abs(az) * 0.10;
        for (var col = -2; col <= 2; col++) {
          if (Math.abs(col) === 2 && row % 2 === 1) continue;
          var axx = col * 0.170 * aw, ay = rowTop - Math.abs(col) * 0.070, asz = 0.118 - Math.abs(col) * 0.012;
          var acol = mixHex(cBone, cBody, 0.42 + ((row + col) & 1) * 0.12);
          E(aSkinB, spinePos, acol, axx, ay, az, asz * 1.05, 0.052, asz * 1.18, 0.18, col * 0.22, 0, 8);
          E(aSkinB, spinePos, mixHex(cDark, cBody, 0.30), axx, ay + 0.036, az, asz * 0.50, 0.030, asz * 0.62, 0.18, col * 0.22, 0, 7);
        }
        if (row > 0 && row < 7) for (var sps = -1; sps <= 1; sps += 2) C(aBoneB, spinePos, mixHex(cBone, cDark, 0.22), sps * 0.46, rowTop - 0.22, az, 0.048, 0.16, 0.35, 0, sps * -1.05, 6);
      }
      /* 尾锤：骨柄 + 大骨球 + 环状骨突 */
      var tEndZ = -1.16;
      E(aTailS, tailPos, mixHex(cBody, cDark, 0.25), 0, 0.53, -0.72, 0.115, 0.105, 0.30, 0.1, 0, 0, 9);
      E(aClub, tailPos, cBone, 0, 0.54, tEndZ, 0.220, 0.165, 0.235, 0.08, 0, 0, 12);
      E(aClub, tailPos, mixHex(cBone, cDark, 0.16), 0, 0.615, tEndZ, 0.155, 0.085, 0.170, 0.08, 0, 0, 10);
      for (var kb = 0; kb < 7; kb++) {
        var ka = -Math.PI * 0.92 + kb * Math.PI * 0.307;
        E(aClub, tailPos, mixHex(cBone, cHorn, 0.25), Math.cos(ka) * 0.165, 0.54 + Math.sin(ka) * 0.115, tEndZ, 0.062, 0.060, 0.070, 0, 0, 0, 7);
      }
      for (var ts2 = 0; ts2 < 5; ts2++) for (var tss = -1; tss <= 1; tss += 2) E(aTailS, tailPos, mixHex(cBone, cBody, 0.35), tss * 0.11, 0.66 - ts2 * 0.025, -0.42 - ts2 * 0.16, 0.085, 0.050, 0.10, 0.1, 0, 0, 7);
      build(aHead, aSkinH, "skin", 0.58, "anky"); build(aHead, aBoneH, "horn", 0.27, "anky"); build(aSpine, aSkinB, "skin", 0.58, "anky"); build(aSpine, aBoneB, "horn", 0.27, "anky"); build(aTail, aClub, "horn", 0.30, "anky"); build(aTail, aTailS, "skin", 0.58, "anky");
    } else if (plan === "spin") {
      var sSail = [], sSkinH = [], sHornH = [], sDarkH = [], sHornB = [], sSkinB = [];
      var eyeS = [[-0.157, 1.32, 1.03], [0.157, 1.32, 1.03]];
      for (var es = 0; es < 2; es++) lidParts(sSkinH, headPos, es === 0 ? -1 : 1, eyeS[es][0], eyeS[es][1], eyeS[es][2], Math.max(0.026, dims.h * 0.020), mixHex(cDark, cBody, 0.35), mixHex(cDark, cBody, 0.25));
      /* 头部：细长吻端、鼻孔/眶前脊、唇线、上下牙列 */
      E(sSkinH, headPos, cBody, 0, 1.19, 1.62, 0.15, 0.105, 0.30, -0.02, 0, 0, 10);
      E(sSkinH, headPos, mixHex(cBody, cDark, 0.30), 0, 1.30, 1.38, 0.065, 0.045, 0.22, 0.06, 0, 0, 9);
      E(sDarkH, headPos, 0x1a1410, 0.06, 1.27, 1.74, 0.018, 0.012, 0.026, 0, 0, 0, 6);
      E(sDarkH, headPos, 0x1a1410, -0.06, 1.27, 1.74, 0.018, 0.012, 0.026, 0, 0, 0, 6);
      E(sSkinH, headPos, cMouth, 0, 1.14, 1.48, 0.085, 0.032, 0.26, 0, 0, 0, 8);
      for (var ss = -1; ss <= 1; ss += 2) {
        Seg(sSkinH, headPos, ss * 0.115, 1.205, 1.28, ss * 0.060, 1.185, 1.76, 0.014, 0.009, cDark, 6);
        for (var st = 0; st < 9; st++) {
          var sz = 1.30 + st * 0.05, sxx = ss * (0.105 - st * 0.007), syy = 1.195 - st * 0.004;
          C(sHornH, headPos, cIvory, sxx, syy - 0.012, sz, 0.012, 0.050, Math.PI + 0.06, 0, ss * 0.04, 5);
          if (st < 8) C(sHornH, headPos, mixHex(cIvory, cHorn, 0.35), sxx - ss * 0.008, syy - 0.060, sz - 0.02, 0.010, 0.038, 0.06, 0, ss * 0.04, 5);
        }
        E(sSkinH, headPos, mixHex(cBody, cDark, 0.35), ss * 0.115, 1.40, 1.10, 0.055, 0.035, 0.15, -0.12, ss * 0.15, ss * 0.18, 8);
      }
      /* 高大神经棘帆：连续膜质帆面 + 深色竖带 + 背缘骨棘杆，贴合背部 */
      var sailZ = [0.64, 0.47, 0.30, 0.13, -0.04, -0.21, -0.38, -0.55, -0.72, -0.89, -1.06, -1.22];
      var sailHt = [0.42, 0.68, 0.90, 1.06, 1.16, 1.20, 1.16, 1.06, 0.90, 0.72, 0.52, 0.34];
      var sailBase = 1.10;
      for (var sl = 0; sl < sailZ.length; sl++) {
        var shh = sailHt[sl], szz = sailZ[sl];
        var scol = sl % 2 === 0 ? mixHex(cAcc, cBody, 0.38) : mixHex(cAcc, cDark, 0.30);
        E(sSail, spinePos, scol, 0, sailBase + shh * 0.44, szz, 0.040, shh * 0.46, 0.165, 0.03, 0, 0, 9);
        E(sSail, spinePos, mixHex(cAcc, cBody, 0.16), 0, sailBase + shh * 0.64, szz, 0.026, shh * 0.30, 0.125, 0.03, 0, 0, 8);
        if (sl % 2 === 0) E(sHornB, spinePos, mixHex(cBone, cAcc, 0.25), 0, sailBase + shh * 0.92, szz, 0.030, 0.10, 0.050, 0.10, 0, 0, 6);
      }
      Seg(sHornB, spinePos, 0, sailBase + 0.42, 0.64, 0, sailBase + 1.16, 0.13, 0.024, 0.020, mixHex(cBone, cAcc, 0.35), 6);
      Seg(sHornB, spinePos, 0, sailBase + 1.16, 0.13, 0, sailBase + 1.22, -0.38, 0.020, 0.016, mixHex(cBone, cAcc, 0.35), 6);
      Seg(sHornB, spinePos, 0, sailBase + 1.22, -0.38, 0, sailBase + 0.55, -1.20, 0.016, 0.010, mixHex(cBone, cAcc, 0.35), 6);
      /* 背部/颈后皮肤皱褶（贴合体表） */
      for (var sn = 0; sn < 4; sn++) { var sny = topAt(0.92 - sn * 0.16); if (sny != null) E(sSkinB, spinePos, mixHex(cBody, cDark, 0.26), 0, sny - 0.025, 0.92 - sn * 0.16, 0.17, 0.045, 0.11, 0.2, 0, 0, 7); }
      build(aHead, sSkinH, "skin", 0.58, "spin"); build(aHead, sHornH, "horn", 0.26, "spin"); build(aHead, sDarkH, "skin", 0.5, "spin"); build(aSpine, sSail, "skin", 0.62, "spin"); build(aSpine, sHornB, "horn", 0.28, "spin"); build(aSpine, sSkinB, "skin", 0.58, "spin");
    } else if (plan === "saur") {
      var pSkinH = [], pHornH = [], pDarkH = [], pSkinB = [], pSkinT = [];
      var eyeP = [[headPos.x - 0.062, headPos.y + 0.035, headPos.z + 0.28], [headPos.x + 0.062, headPos.y + 0.035, headPos.z + 0.28]];
      for (var ep = 0; ep < 2; ep++) lidParts(pSkinH, headPos, ep === 0 ? -1 : 1, eyeP[ep][0], eyeP[ep][1], eyeP[ep][2], Math.max(0.020, dims.h * 0.016), mixHex(cDark, cBody, 0.35), mixHex(cDark, cBody, 0.25));
      /* 鼻孔、喙/唇、眉脊 */
      E(pDarkH, headPos, 0x1a1410, headPos.x - 0.032, headPos.y + 0.115, headPos.z + 0.43, 0.014, 0.010, 0.020, 0, 0, 0, 6);
      E(pDarkH, headPos, 0x1a1410, headPos.x + 0.032, headPos.y + 0.115, headPos.z + 0.43, 0.014, 0.010, 0.020, 0, 0, 0, 6);
      E(pHornH, headPos, mixHex(cBone, cDark, 0.25), headPos.x, headPos.y - 0.04, headPos.z + 0.47, 0.055, 0.038, 0.085, 0.30, 0, 0, 8);
      E(pSkinH, headPos, mixHex(cBody, cDark, 0.28), headPos.x, headPos.y + 0.105, headPos.z + 0.34, 0.070, 0.032, 0.13, 0.10, 0, 0, 8);
      Seg(pSkinH, headPos, headPos.x - 0.05, headPos.y - 0.01, headPos.z + 0.39, headPos.x - 0.040, headPos.y - 0.02, headPos.z + 0.50, 0.009, 0.006, cDark, 5);
      Seg(pSkinH, headPos, headPos.x + 0.05, headPos.y - 0.01, headPos.z + 0.39, headPos.x + 0.040, headPos.y - 0.02, headPos.z + 0.50, 0.009, 0.006, cDark, 5);
      /* 颈背/背脊小骨化皮内成骨（前段挂体、后段挂尾） */
      for (var ps = 0; ps < 12; ps++) {
        var pz2 = 2.15 - ps * 0.40, pt = topAt(pz2); if (pt == null) pt = 1.4 - Math.max(0, Math.abs(pz2 - 1)) * 0.28;
        if (pz2 > -0.7) E(pSkinB, spinePos, mixHex(cBone, cBody, 0.38), 0, pt - 0.025, pz2, 0.062, 0.036, 0.095, 0.12, 0, 0, 6);
        else E(pSkinT, tailPos, mixHex(cBone, cBody, 0.38), 0, pt - 0.025, pz2, 0.062, 0.036, 0.095, 0.12, 0, 0, 6);
      }
      build(aHead, pSkinH, "skin", 0.55, "saur"); build(aHead, pHornH, "horn", 0.26, "saur"); build(aHead, pDarkH, "skin", 0.5, "saur"); build(aSpine, pSkinB, "skin", 0.62, "saur"); build(aTail, pSkinT, "skin", 0.62, "saur");
    }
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
    /* v193：默认写实 PBR 皮肤（去黏土）；保留 clay 分支作为回滚开关 */
    return realMaterialFor(mesh, plan, pal, m, opts);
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
      if (!opts.clay && plan === "steg" && o.material && !Array.isArray(o.material) && /^Brown$/i.test(String(o.material.name || ""))) { o.visible = false; o.__realSurfSkip = true; return; }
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
    else {
      try { addRealRigEyes(rootObj, rig, plan, pal, opts); } catch (eRealEyes) {}
      try { addRealRigFeatures(rootObj, rig, plan, pal, opts); } catch (eRealFeat) {}
    }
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
    var dec = { root: null, pins: [], anchors: [] };
    /* v193：写实模式不再挂旧黏土风追加装饰（骨锚巨物/背刺/假角）；原型特征由写实 GLB + 写实特征件负责 */
    if (!opts.clay) { rig.decor = dec; return; }
    var grp = new T.Group();
    rootObj.add(grp);
    var decorMat = (opts.clay && rig.clay) ? clayMat : vcMat;
    dec.root = grp;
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
    return { available: canUseModels(), loaded: Object.keys(modelTpl), pending: Object.keys(modelPending), failed: Object.keys(modelBroken), defs: Object.keys(MODEL_DEF), heroLoaded: !!heroTrexTpl, heroFailed: !!heroTrexBroken, heroTriceraLoaded: !!heroTriceraTpl, heroTriceraFailed: !!heroTriceraBroken, heroStegoLoaded: !!heroStegoTpl, heroStegoFailed: !!heroStegoBroken, heroTrexLodLoaded: !!heroTrexLodTpl, heroTrexLodFailed: !!heroTrexLodBroken, heroTriceraLodLoaded: !!heroTriceraLodTpl, heroTriceraLodFailed: !!heroTriceraLodBroken, heroStegoLodLoaded: !!heroStegoLodTpl, heroStegoLodFailed: !!heroStegoLodBroken, realStage3D: REAL_STAGE3D };
  };
  G3D.modelReady = function (plan) { return !!modelTpl[plan]; };
  G3D.preloadHeroTrex = function () {
    if (!canUseModels()) return Promise.resolve(null);
    return loadHeroTrexModel().then(function (g) { return g; }, function () { return null; });
  };
  G3D.heroTrexReady = function () { return !!heroTrexTpl; };
  G3D.preloadHeroTrexLod = function () { if (!canUseModels()) return Promise.resolve(null); return loadHeroTrexLodModel().then(function (g) { return g; }, function () { return null; }); };
  G3D.heroTrexLodReady = function () { return !!heroTrexLodTpl; };
  /* v196：三角龙高模专用 loader / 自动绑骨 / 程序步态导出 */
  G3D.preloadHeroTricera = function () {
    if (!canUseModels()) return Promise.resolve(null);
    return loadHeroTriceraModel().then(function (g) { return g; }, function () { return null; });
  };
  G3D.heroTriceraReady = function () { return !!heroTriceraTpl; };
  G3D.preloadHeroTriceraLod = function () { if (!canUseModels()) return Promise.resolve(null); return loadHeroTriceraLodModel().then(function (g) { return g; }, function () { return null; }); };
  G3D.heroTriceraLodReady = function () { return !!heroTriceraLodTpl; };
  G3D.heroTriceraInfo = function (rootObj) {
    var r = rootObj && rootObj.userData && rootObj.userData.rigged;
    if (!r || !r.heroTricera) return null;
    return { heroTricera: true, gait: r.triGait, phase: r.triPhase, period: r.triGait === 'run' ? 0.78 : (r.triGait === 'walk' ? 1.4 : 0), dims: r.dims, seat: r.seat, tris: 26000, bones: Object.keys(r.bones).length };
  };
  G3D.upgradeHeroTricera = function (rootObj, opts) {
    var useLod = !!(opts && opts.lod);
    var tplT2 = useLod ? (heroTriceraLodTpl || heroTriceraTpl) : heroTriceraTpl;
    if (!rootObj || !rootObj.userData || !tplT2) return false;
    var r0 = rootObj.userData.rigged;
    if (r0 && r0.heroTricera) return true;
    try {
      var sc = (rootObj.scale && rootObj.scale.x) || 1;
      var o = Object.assign({}, opts || {}); o.scale = sc;
      makeHeroTriceraRig(rootObj, tplT2, o);
      rootObj.userData._heroUpgraded = true;
      return true;
    } catch (eUp2) { return false; }
  };
  /* v194 比例 C：将已存在的旧野生霸王龙根对象原地升级为真高模（保留位置/缩放/朝向；失败返回 false 保持旧低模 LOD） */
  G3D.upgradeHeroTrex = function (rootObj, opts) {
    var useLod = !!(opts && opts.lod);
    var tplT = useLod ? (heroTrexLodTpl || heroTrexTpl) : heroTrexTpl;
    if (!rootObj || !rootObj.userData || !tplT) return false;
    var r0 = rootObj.userData.rigged;
    if (r0 && r0.heroTrex) return true;
    try {
      var sc = (rootObj.scale && rootObj.scale.x) || 1;
      var o = Object.assign({}, opts || {}); o.scale = sc;
      makeHeroTrexRig(rootObj, tplT, o);
      rootObj.userData._heroUpgraded = true;
      return true;
    } catch (eUp) { return false; }
  };
  G3D.preloadHeroStego = function () {
    if (!canUseModels()) return Promise.resolve(null);
    return loadHeroStegoModel().then(function (g) { return g; }, function () { return null; });
  };
  G3D.heroStegoReady = function () { return !!heroStegoTpl; };
  G3D.preloadHeroStegoLod = function () { if (!canUseModels()) return Promise.resolve(null); return loadHeroStegoLodModel().then(function (g) { return g; }, function () { return null; }); };
  G3D.heroStegoLodReady = function () { return !!heroStegoLodTpl; };
  G3D.heroStegoInfo = function (rootObj) {
    var r = rootObj && rootObj.userData && rootObj.userData.rigged;
    if (!r || !r.heroStego) return null;
    return { heroStego: true, gait: r.stegoGait, phase: r.stegoPhase, period: r.stegoGait === 'run' ? 0.78 : (r.stegoGait === 'walk' ? 1.4 : 0), dims: r.dims, seat: r.seat, tris: 27000, bones: Object.keys(r.bones).length };
  };
  G3D.upgradeHeroStego = function (rootObj, opts) {
    var useLod = !!(opts && opts.lod);
    var tplT3 = useLod ? (heroStegoLodTpl || heroStegoTpl) : heroStegoTpl;
    if (!rootObj || !rootObj.userData || !tplT3) return false;
    var r0 = rootObj.userData.rigged;
    if (r0 && r0.heroStego) return true;
    try {
      var sc = (rootObj.scale && rootObj.scale.x) || 1;
      var o = Object.assign({}, opts || {}); o.scale = sc;
      makeHeroStegoRig(rootObj, tplT3, o);
      rootObj.userData._heroUpgraded = true;
      return true;
    } catch (eUp3) { return false; }
  };
  G3D.setRealStage3D = function (v) { REAL_STAGE3D = !!v; };
  G3D.realStage3D = function () { return REAL_STAGE3D; };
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
  /* ===== v193b：写实三阶段（幼年/机甲/究极）——全部独立建模，不退回旧卡通大眼/粉彩光翼 ===== */
  function realMechaMat() {
    if (realMechaMat._m) return realMechaMat._m;
    var m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.58 });
    realMechaMat._m = m; return m;
  }
  function realBioMat() {
    if (realBioMat._m) return realBioMat._m;
    var m = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.52, depthWrite: false });
    realBioMat._m = m; return m;
  }
  function realProcDims(rootObj) { try { return procDims(rootObj); } catch (e) { return { w: 1, h: 1.4, d: 1.6 }; } }
  function realOrganicMesh(group, parts, kind, tile, planKey) {
    if (!parts || !parts.length) return null;
    try {
      var geo = merge(parts, { linear: true });
      realBoxUVGeo(geo, tile || 0.58);
      var mat = kind === "horn" ? realHornMat() : (kind === "feather" ? realFeatherMat() : (kind === "eye" ? realEyeMat : (kind === "bio" ? realBioMat() : (kind === "mech" ? realMechaMat() : (kind === "eyeGlow" ? realBioMat() : realProcMatFor(planKey || "ther", "skin"))))));
      var m = new T.Mesh(geo, mat); group.add(m); return m;
    } catch (e) { return null; }
  }
  function buildRealBaby(plan, opts, pal, s, sp) { return buildRealOrganic(plan, opts, pal, s, sp, "baby"); }
  function buildRealUltimate(plan, opts, pal, s, sp) { return buildRealOrganic(plan, opts, pal, s, sp, "ultimate"); }
  function buildRealOrganic(plan, opts, pal, s, sp, mode) {
    opts = opts || {};
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var baby = mode === "baby", ult = mode === "ultimate";
    var speciesScale = clamp(P.s || 1, 0.78, 1.18);
    var bodyC = mixHex(pal.body, pal.belly, baby ? 0.16 : 0.0), bellyC = pal.belly, accC = pal.accent, hornC = pal.horn, darkC = pal.dark || mixHex(pal.body, 0x1c1b15, 0.55);
    var cBone = mixHex(hornC, 0xd8ccb0, 0.30), cIvory = 0xe4dabd, cClaw = 0x2e2822, cBio = mixHex(hornC, 0x7fe0d0, 0.48);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var skin = [], horn = [], feather = [], bio = [], eyes = [], tailSkin = [], tailHorn = [], tailFeather = [], legs = [];
    function E(arr, col, x, y, z, sx, sy, sz, rx, ry, rz, seg) { arr.push({ g: prim.sph(1, seg || 10, Math.max(5, Math.round((seg || 10) * 0.68))), c: col, p: [x, y, z], s: [sx, sy, sz], r: [rx || 0, ry || 0, rz || 0] }); }
    function C(arr, col, x, y, z, r, h, rx, ry, rz, seg) { arr.push({ g: prim.cone(r, h, seg || 7), c: col, p: [x, y, z], r: [rx || 0, ry || 0, rz || 0] }); }
    function Seg(arr, col, ax, ay, az, bx, by, bz, rA, rB, seg) { addSeg(arr, ax, ay, az, bx, by, bz, rA, rB, col, seg || 8); }
    function Fth(arr, col, x, y, z, sx, sy, len, rx, ry, rz) { E(arr, col, x, y, z, sx, sy, len, rx, ry, rz, 8); E(arr, mixHex(col, cBone, 0.35), x, y + 0.008, z + len * 0.34, sx * 1.2, sy * 1.1, len * 0.44, rx, ry, rz, 7); }
    function eyeAt(ax, ay, az, r, iris) {
      E(skin, mixHex(darkC, bodyC, 0.28), ax, ay + r * 0.72, az + r * 0.1, r * 1.22, r * 0.52, r * 0.78, -0.15, 0, 0.1, 8);
      E(skin, mixHex(darkC, bodyC, 0.22), ax, ay - r * 0.72, az + r * 0.1, r * 1.10, r * 0.42, r * 0.68, 0.12, 0, 0.06, 8);
      E(skin, mixHex(darkC, bodyC, 0.16), ax, ay + r * 1.52, az + r * 0.06, r * 1.60, r * 0.44, r * 0.95, -0.35, 0, 0.14, 9);
      eyes.push({ g: prim.sph(1, 10, 8), c: 0x17110d, p: [ax, ay, az - r * 0.10], s: [r * 1.16, r * 1.25, r * 0.56] });
      eyes.push({ g: prim.sph(1, 10, 8), c: iris || 0x67431c, p: [ax, ay, az + r * 0.03], s: [r * 0.84, r * 0.92, r * 0.46] });
      eyes.push({ g: prim.sph(1, 9, 7), c: 0x070605, p: [ax, ay, az + r * 0.22], s: [r * 0.44, r * 0.54, r * 0.24] });
      eyes.push({ g: prim.sph(1, 6, 5), c: 0xf1ede3, p: [ax - r * 0.20, ay + r * 0.26, az + r * 0.36], s: [r * 0.16, r * 0.16, r * 0.10] });
    }
    function buildAt(group, arr, kind, tile, planKey) { if (!arr || !arr.length) return; try { var geo = merge(arr, { linear: true }); realBoxUVGeo(geo, tile || 0.55); var mat = kind === "horn" ? realHornMat() : kind === "feather" ? realFeatherMat() : kind === "eye" ? realEyeMat : kind === "bio" ? realBioMat() : realProcMatFor(planKey || plan, "skin"); group.add(new T.Mesh(geo, mat)); } catch (e) {} }
    function legGroup(x, y, z, skinParts, hornParts) {
      var lg = new T.Group(); lg.position.set(x, y, z); buildAt(lg, skinParts, "skin", 0.5, plan); buildAt(lg, hornParts, "horn", 0.26, plan); legs.push(lg); inner.add(lg);
    }
    function simpleLeg(x, y, z, thick, long, claws) {
      var sp = [], hp = [];
      E(sp, bodyC, 0, 0, 0, 0.125 * thick, 0.16 * long, 0.14 * thick);
      E(sp, mixHex(bodyC, darkC, 0.10), 0, -0.20 * long, 0.015, 0.085 * thick, 0.19 * long, 0.09 * thick);
      E(sp, bellyC, 0, -0.39 * long, 0.045, 0.105 * thick, 0.046, 0.145 * thick);
      if (claws !== false) for (var t = -1; t <= 1; t++) C(hp, mixHex(cClaw, cBone, 0.22), t * 0.058 * thick, -0.41 * long, 0.145, 0.026 * thick, 0.07, 0.55, 0, 0, 5);
      legGroup(x, y, z, sp, hp);
    }
    var headPivot = [0, 0.92, 0.42], tailPivot = [0, 0.62, -0.42], bodyY = 0.68, biped = false, legY = 0.55;
    function HX(v) { return headPivot[0] + v; } function HY(v) { return headPivot[1] + v; } function HZ(v) { return headPivot[2] + v; }
    function tailChain(pts, radii, cols) {
      var arr = [];
      mythChain(arr, pts, radii, cols, 10);
      for (var i = 0; i < arr.length; i++) tailSkin.push(arr[i]);
    }
    function headE(col, lx, ly, lz, sx, sy, sz, rx, ry, rz, seg) { E(skin, col, HX(lx), HY(ly), HZ(lz), sx, sy, sz, rx, ry, rz, seg); }
    function headC(col, lx, ly, lz, r, h, rx, ry, rz, seg) { C(horn, col, HX(lx), HY(ly), HZ(lz), r, h, rx, ry, rz, seg); }
    function headSeg(col, ax, ay, az, bx, by, bz, rA, rB) { Seg(horn, col, HX(ax), HY(ay), HZ(az), HX(bx), HY(by), HZ(bz), rA, rB, 8); }
    var hs = baby ? 1.20 : 1.0;
    if (plan === "ther") {
      biped = true; bodyY = baby ? 0.66 : 0.78; headPivot = [0, bodyY + 0.24, 0.40]; legY = bodyY - 0.12;
      E(skin, bodyC, 0, bodyY, 0, baby ? 0.36 : 0.34, baby ? 0.36 : 0.34, baby ? 0.46 : 0.55);
      E(skin, bodyC, 0, bodyY + 0.06, 0.26, baby ? 0.30 : 0.28, baby ? 0.29 : 0.29, 0.30);
      E(skin, bellyC, 0, bodyY - 0.10, 0.14, baby ? 0.29 : 0.26, baby ? 0.27 : 0.25, baby ? 0.35 : 0.43);
      E(skin, mixHex(bodyC, darkC, 0.30), 0, bodyY + 0.27, -0.06, 0.20, 0.065, 0.35);
      Seg(skin, bodyC, 0, bodyY + 0.14, 0.34, 0, headPivot[1] - 0.04, headPivot[2] - 0.15, 0.17, 0.14, 10);
      for (var s1 = -1; s1 <= 1; s1 += 2) { E(skin, bodyC, s1 * 0.25, bodyY + 0.06, 0.33, 0.072, 0.10, 0.10, 0.4, 0, 0); E(skin, bodyC, s1 * 0.285, bodyY - 0.02, 0.42, 0.052, 0.07, 0.085, 0.2, 0, 0); E(horn, cClaw, s1 * 0.295, bodyY - 0.08, 0.495, 0.032, 0.032, 0.04, 0.6, 0, 0, 6); simpleLeg(s1 * (baby ? 0.20 : 0.24), legY, 0, baby ? 1.0 : 1.08, baby ? 0.92 : 1.05); }
      headE(bodyC, 0, 0.06, 0.12, 0.27 * hs, 0.25 * hs, 0.31 * hs);
      headE(bodyC, 0, 0.02, 0.36, 0.20 * hs, 0.17 * hs, 0.26 * hs);
      headE(bellyC, 0, -0.065, 0.34, 0.16 * hs, 0.105 * hs, 0.24 * hs);
      for (var es = -1; es <= 1; es += 2) {
        eyeAt(HX(es * 0.155 * hs), HY(0.10 * hs), HZ(0.295 * hs), baby ? 0.054 : 0.040, 0x73491d);
        headE(mixHex(bodyC, darkC, 0.25), es * 0.165 * hs, 0.19 * hs, 0.20 * hs, 0.065, 0.032, 0.12, -0.22, es * 0.12, es * 0.18, 9);
        headE(mixHex(bodyC, darkC, 0.18), es * 0.20 * hs, -0.04, 0.02, 0.065, 0.12, 0.15, 0.12, 0, 0, 9);
        headE(0x1a1410, es * 0.055, 0.135 * hs, 0.43 * hs, 0.020, 0.014, 0.026, 0, 0, 0, 6);
        for (var t1 = 0; t1 < 6; t1++) { var tz1 = 0.30 + t1 * 0.045, tx1 = es * (0.155 - t1 * 0.014); headC(cIvory, tx1, -0.058, tz1, 0.016, baby ? 0.045 : 0.060, Math.PI + 0.1, 0, es * 0.05, 5); headC(mixHex(cIvory, hornC, 0.35), tx1 - es * 0.008, -0.128, tz1 - 0.012, 0.012, baby ? 0.035 : 0.045, 0.06, 0, es * 0.04, 5); }
      }
      E(skin, 0x4a2622, 0, HY(-0.035), HZ(0.38), 0.13 * hs, 0.045, 0.22);
      if (ult) {
        for (var s2 = -1; s2 <= 1; s2 += 2) { heroHorn(headPivot, s2 * 0.16, 0.20, 0.12, s2 * 0.23, 0.46, -0.10, 0.070, 0.042, 8); headC(mixHex(cBone, accC, 0.25), s2 * 0.24, 0.50, -0.14, 0.040, 0.16, -0.45, 0, s2 * 0.30, 6); headC(mixHex(cBone, darkC, 0.25), s2 * 0.20, 0.02, -0.06, 0.045, 0.20, -1.0, 0, s2 * -0.55, 6); }
        for (var uf = 0; uf < 9; uf++) Fth(feather, uf % 3 === 0 ? mixHex(accC, cBone, 0.35) : uf % 3 === 1 ? mixHex(accC, darkC, 0.3) : mixHex(bodyC, accC, 0.45), 0, bodyY + 0.35 - uf * 0.02, 0.16 - uf * 0.085, 0.055, 0.045, 0.16, -0.55, 0, 0);
        for (var ub = 0; ub < 7; ub++) E(bio, cBio, (ub % 2 ? 1 : -1) * (0.29 - ub * 0.01), bodyY + 0.14 - ub * 0.055, 0.26 - ub * 0.085, 0.022, 0.050, 0.075, 0.2, 0, ub % 2 ? 0.2 : -0.2, 6);
      }
      tailPivot = [0, bodyY - 0.02, -0.44];
      var tl1 = baby ? 0.62 : 1.05; tailChain([[0, 0, 0], [0, -0.05, -tl1 * 0.35], [0, -0.10, -tl1 * 0.68], [0, -0.12, -tl1]], [0.21, 0.16, 0.10, 0.035], [bodyC, bodyC, mixHex(bodyC, darkC, 0.2), mixHex(bodyC, darkC, 0.3)]);
    } else if (plan === "cera") {
      bodyY = baby ? 0.58 : 0.64; headPivot = [0, bodyY + 0.24, 0.46]; legY = bodyY - 0.12;
      E(skin, bodyC, 0, bodyY, 0, baby ? 0.36 : 0.37, baby ? 0.32 : 0.35, baby ? 0.46 : 0.56);
      E(skin, bellyC, 0, bodyY - 0.10, 0.12, 0.30, 0.24, 0.42);
      E(skin, mixHex(bodyC, darkC, 0.25), 0, bodyY + 0.26, -0.06, 0.24, 0.075, 0.38);
      for (var lq = -1; lq <= 1; lq += 2) for (var lz = -1; lz <= 1; lz += 2) simpleLeg(lq * 0.235, legY - 0.02, lz * 0.28 - 0.02, 0.95, 0.82, true);
      headE(bodyC, 0, 0.08, 0.06, 0.24 * hs, 0.215 * hs, 0.27 * hs);
      headE(bodyC, 0, 0.02, 0.28, 0.165 * hs, 0.14 * hs, 0.22 * hs);
      headC(mixHex(cBone, cIvory, 0.25), 0, -0.03, 0.46, 0.10 * hs, 0.17 * hs, Math.PI / 2 - 0.08, 0, 0, 8);
      headE(mixHex(cBone, cIvory, 0.2), 0, -0.035, 0.50, 0.085, 0.060, 0.075);
      for (var es2 = -1; es2 <= 1; es2 += 2) {
        eyeAt(HX(es2 * 0.145 * hs), HY(0.13), HZ(0.255 * hs), baby ? 0.048 : 0.038, 0x5d3c18);
        headE(mixHex(bodyC, darkC, 0.25), es2 * 0.145 * hs, 0.225, 0.18 * hs, 0.06, 0.030, 0.11, -0.25, 0, es2 * 0.16, 9);
      }
      var frR = baby ? 0.28 : (ult ? 0.56 : 0.48), frY = 0.18, frZ = -0.10;
      headE(mixHex(accC, darkC, 0.3), 0, frY - 0.02, frZ - 0.06, frR * 1.07, frR * 0.84, 0.065, -0.42, 0, 0, 14);
      headE(mixHex(bodyC, accC, 0.18), 0, frY, frZ, frR, frR * 0.78, 0.085, -0.42, 0, 0, 14);
      var studN = baby ? 7 : ult ? 15 : 11;
      for (var fs2 = 0; fs2 < studN; fs2++) {
        var fa2 = -0.15 + fs2 * (Math.PI + 0.30) / (studN - 1), fx2 = Math.cos(fa2) * frR * 0.98, fy2 = Math.sin(fa2) * frR * 0.78;
        headE(cBone, fx2, frY + fy2 * 0.91 + 0.03, frZ + fy2 * -0.41 + 0.06, baby ? 0.034 : 0.048, baby ? 0.038 : 0.055, 0.042, 0, 0, 0, 7);
        if (ult && fs2 % 2 === 0) headC(mixHex(cBone, accC, 0.25), fx2 * 1.12, frY + fy2 * 0.95 + 0.05, frZ + fy2 * 0.22 + 0.06, 0.040, 0.15, -0.4, -fa2 + Math.PI / 2, 0, 6);
      }
      var hornL = baby ? 0.20 : ult ? 0.56 : 0.40;
      for (var hs2 = -1; hs2 <= 1; hs2 += 2) {
        var bx3 = hs2 * 0.115 * hs, by3 = 0.23, bz3 = 0.17, segN = baby ? 2 : 4;
        for (var hk2 = 0; hk2 < segN; hk2++) {
          var t0 = hk2 / segN, t1 = (hk2 + 1) / segN, r0 = (baby ? 0.040 : 0.060) * (1 - t0 * 0.72), r1 = (baby ? 0.040 : 0.060) * (1 - t1 * 0.72);
          headSeg(hk2 % 2 ? mixHex(cBone, hornC, 0.18) : mixHex(cBone, darkC, 0.16), bx3 + hs2 * t0 * 0.045, by3 + hornL * t0 * 0.94, bz3 + hornL * t0 * 0.34 - (ult ? t0 * t0 * 0.1 : 0), bx3 + hs2 * t1 * 0.045, by3 + hornL * t1 * 0.94, bz3 + hornL * t1 * 0.34 - (ult ? t1 * t1 * 0.1 : 0), r0, hk2 === segN - 1 ? 0.007 : r1);
          if (hk2 === 0) headE(mixHex(cBone, bodyC, 0.22), bx3, by3, bz3, 0.060, 0.055, 0.062, 0, 0, 0, 8);
        }
        headC(mixHex(cBone, darkC, 0.28), bx3 + hs2 * 0.045, by3 + hornL * 0.99, bz3 + hornL * 0.35 - (ult ? 0.1 : 0), 0.018, 0.085, 0.2, -0.1, 0, 6);
      }
      var noseL = baby ? 0.12 : ult ? 0.30 : 0.22;
      headSeg(mixHex(cBone, darkC, 0.15), 0, 0.14, 0.33, 0, 0.14 + noseL * 0.82, 0.43 * hs + noseL * 0.2, 0.050, 0.022);
      headC(mixHex(cBone, darkC, 0.25), 0, 0.14 + noseL * 0.86, 0.43 * hs + noseL * 0.22, 0.022, 0.08, 0.2, 0, 0, 6);
      if (ult) for (var sh2 = -1; sh2 <= 1; sh2 += 2) { C(horn, cBone, sh2 * 0.32, bodyY + 0.25, -0.10, 0.075, 0.30, -0.5, 0, sh2 * 1.05, 6); E(bio, cBio, sh2 * 0.33, bodyY + 0.06, 0.16, 0.022, 0.045, 0.12, 0.4, 0, sh2 * 0.2, 6); }
      tailPivot = [0, bodyY - 0.02, -0.46]; tailChain([[0, 0, 0], [0, -0.03, -0.34], [0, -0.06, -0.62], [0, -0.08, -0.86]], [0.22, 0.16, 0.10, 0.035], [bodyC, bodyC, mixHex(bodyC, darkC, 0.22), mixHex(bodyC, darkC, 0.3)]);
    } else if (plan === "steg") {
      bodyY = baby ? 0.58 : 0.66; headPivot = [0, bodyY - 0.02, 0.52]; legY = bodyY - 0.10;
      E(skin, bodyC, 0, bodyY, 0, 0.33, baby ? 0.33 : 0.36, 0.56);
      E(skin, bodyC, 0, bodyY + 0.10, 0.20, 0.28, 0.30, 0.32);
      E(skin, bellyC, 0, bodyY - 0.11, 0.10, 0.28, 0.25, 0.48);
      Seg(skin, bodyC, 0, bodyY - 0.02, 0.48, 0, headPivot[1] - 0.04, headPivot[2] - 0.10, 0.16, 0.115, 10);
      for (var lq3 = -1; lq3 <= 1; lq3 += 2) for (var lz3 = -1; lz3 <= 1; lz3 += 2) simpleLeg(lq3 * (lz3 > 0 ? 0.21 : 0.22), legY, lz3 * 0.30 - 0.02, 0.90, 0.90, true);
      headE(bodyC, 0, 0.02, 0.08, 0.17 * hs, 0.15 * hs, 0.22 * hs);
      headE(bodyC, 0, -0.01, 0.25, 0.115 * hs, 0.10 * hs, 0.17 * hs);
      headE(bellyC, 0, -0.06, 0.26, 0.09, 0.055, 0.14);
      for (var es3 = -1; es3 <= 1; es3 += 2) eyeAt(HX(es3 * 0.115 * hs), HY(0.075), HZ(0.215 * hs), baby ? 0.040 : 0.032, 0x5a3a18);
      var pn3 = baby ? 6 : 9;
      for (var p3 = 0; p3 < pn3; p3++) {
        var pt3 = pn3 === 1 ? 0.5 : p3 / (pn3 - 1), pz3 = (baby ? 0.32 : 0.44) - pt3 * (baby ? 0.66 : 1.08);
        var ph3 = (baby ? 0.10 : 0.20) + Math.sin(pt3 * Math.PI) * (baby ? 0.10 : ult ? 0.38 : 0.26), pw3 = (baby ? 0.09 : 0.17) + Math.sin(pt3 * Math.PI) * (baby ? 0.025 : 0.06), pxx = (p3 % 2 ? -1 : 1) * 0.065, py3 = bodyY + 0.27 + ph3 * 0.42;
        E(horn, mixHex(cBone, bodyC, 0.28), pxx, py3, pz3, 0.042 + ph3 * 0.05, ph3 * 0.68, pw3, 0.10, 0, 0, 12);
        E(horn, mixHex(cBone, cIvory, 0.35), pxx, py3 + ph3 * 0.32, pz3 - 0.012, 0.028, ph3 * 0.30, pw3 * 0.62, 0.10, 0, 0, 9);
        E(horn, mixHex(accC, darkC, 0.35), pxx, py3 - ph3 * 0.34, pz3, 0.035, ph3 * 0.12, pw3 * 0.85, 0.10, 0, 0, 8);
        if (ult) E(bio, cBio, pxx, py3 + ph3 * 0.10, pz3, 0.014, ph3 * 0.30, pw3 * 0.12, 0.10, 0, 0, 5);
      }
      tailPivot = [0, bodyY - 0.02, -0.48]; var tl3 = baby ? 0.72 : 1.0; tailChain([[0, 0, 0], [0, 0.02, -tl3 * 0.38], [0, 0.04, -tl3 * 0.72], [0, 0.06, -tl3]], [0.20, 0.14, 0.085, 0.028], [bodyC, bodyC, mixHex(bodyC, darkC, 0.25), mixHex(bodyC, darkC, 0.3)]);
      for (var t4 = 0; t4 < 4; t4++) { var tsx = t4 < 2 ? -1 : 1, tz4 = -tl3 * 0.78 - (t4 % 2) * 0.13; Seg(tailHorn, cBone, tsx * 0.06, 0.12, tz4, tsx * (0.16 + (t4 % 2) * 0.04), 0.18, tz4 - 0.16, baby ? 0.022 : 0.040, 0.010); tailHorn.push({ g: prim.cone(baby ? 0.020 : 0.034, baby ? 0.075 : 0.14, 6), c: mixHex(cBone, darkC, 0.25), p: [tsx * (0.16 + (t4 % 2) * 0.04), 0.19, tz4 - 0.18], r: [-1.35, tsx * -0.55, 0] }); }
    } else if (plan === "rapt") {
      biped = true; bodyY = baby ? 0.55 : 0.66; headPivot = [0, bodyY + 0.24, 0.38]; legY = bodyY - 0.11;
      E(skin, bodyC, 0, bodyY, 0, baby ? 0.25 : 0.24, baby ? 0.26 : 0.27, baby ? 0.36 : 0.43);
      E(skin, bodyC, 0, bodyY + 0.02, 0.22, 0.21, 0.22, 0.24);
      E(skin, bellyC, 0, bodyY - 0.08, 0.12, 0.20, 0.19, 0.35);
      E(skin, mixHex(bodyC, darkC, 0.3), 0, bodyY + 0.19, -0.02, 0.13, 0.05, 0.30);
      Seg(skin, bodyC, 0, bodyY + 0.10, 0.30, 0, headPivot[1] - 0.02, headPivot[2] - 0.10, 0.11, 0.085, 9);
      for (var l4 = -1; l4 <= 1; l4 += 2) simpleLeg(l4 * 0.16, legY, -0.02, 0.78, 1.18, true);
      headE(bodyC, 0, 0.07, 0.06, 0.19 * hs, 0.17 * hs, 0.22 * hs);
      headE(bodyC, 0, 0.035, 0.24, 0.105 * hs, 0.085 * hs, 0.19 * hs);
      headE(bellyC, 0, -0.01, 0.22, 0.085, 0.05, 0.16);
      for (var es4 = -1; es4 <= 1; es4 += 2) { eyeAt(HX(es4 * 0.115 * hs), HY(0.115), HZ(0.20 * hs), baby ? 0.042 : 0.032, 0x6d441b); headE(mixHex(bodyC, darkC, 0.25), es4 * 0.12 * hs, 0.20, 0.12 * hs, 0.045, 0.026, 0.085, -0.3, 0, es4 * 0.16, 8); for (var t5 = 0; t5 < 4; t5++) headC(cIvory, es4 * (0.085 - t5 * 0.012), -0.04, 0.20 + t5 * 0.04, 0.010, 0.032, Math.PI + 0.1, 0, es4 * 0.05, 5); }
      var fCols = [mixHex(accC, darkC, 0.34), mixHex(accC, cBone, 0.36), mixHex(cBone, bodyC, 0.30), mixHex(bodyC, darkC, 0.30)];
      var crestN = baby ? 5 : ult ? 8 : 6;
      for (var cf = 0; cf < crestN; cf++) Fth(feather, fCols[cf % 4], HX((cf - (crestN - 1) / 2) * 0.045), HY(0.17 + (cf % 2) * 0.015), HZ(0.02 - cf * 0.012), 0.026, 0.038, (baby ? 0.14 : 0.20) + (cf % 3) * 0.03, -2.62, (cf - (crestN - 1) / 2) * 0.18, 0);
      for (var ars = -1; ars <= 1; ars += 2) { var armN = baby ? 5 : ult ? 10 : 8; for (var af = 0; af < armN; af++) Fth(feather, fCols[(af + (ars > 0 ? 1 : 0)) % 4], ars * (0.25 + af * 0.012), bodyY + 0.06 + af * 0.012, 0.14 - af * 0.03, 0.024, 0.036, (baby ? 0.20 : ult ? 0.38 : 0.30) + af * 0.018, -0.08, ars * (0.16 + af * 0.05), ars * 0.12); }
      var tfN = baby ? 5 : ult ? 11 : 8;
      for (var tf4 = 0; tf4 < tfN; tf4++) { var sp4 = (tf4 - (tfN - 1) / 2) / Math.max(1, (tfN - 1) / 2); Fth(tailFeather, fCols[tf4 % 4], sp4 * 0.10, 0.05 + Math.abs(sp4) * 0.02, -0.78 - Math.abs(sp4) * 0.06, 0.026, 0.036, (baby ? 0.20 : 0.34) - Math.abs(sp4) * 0.06, 0.05, sp4 * 0.35, 0); }
      for (var hs4 = -1; hs4 <= 1; hs4 += 2) { Seg(horn, cClaw, hs4 * 0.22, bodyY - 0.16, 0.05, hs4 * 0.24, bodyY - 0.30, 0.12, 0.022, 0.010, 7); horn.push({ g: prim.cone(0.018, 0.11, 6), c: cClaw, p: [hs4 * 0.245, bodyY - 0.34, 0.17], r: [0.8, 0, 0] }); }
      tailPivot = [0, bodyY - 0.04, -0.40]; var tl4 = baby ? 0.72 : ult ? 1.30 : 1.05;
      tailChain([[0, 0, 0], [0, 0.01, -tl4 * 0.36], [0, 0.03, -tl4 * 0.68], [0, 0.05, -tl4]], [0.16, 0.11, 0.065, 0.02], [bodyC, bodyC, mixHex(bodyC, darkC, 0.22), mixHex(bodyC, darkC, 0.28)]);
      if (ult) for (var bf5 = 0; bf5 < 6; bf5++) E(bio, cBio, (bf5 % 2 ? 1 : -1) * 0.23, bodyY + 0.10 - bf5 * 0.045, 0.20 - bf5 * 0.075, 0.020, 0.040, 0.07, 0.3, 0, 0, 6);
    } else if (plan === "anky") {
      bodyY = baby ? 0.50 : 0.56; headPivot = [0, bodyY + 0.06, 0.50]; legY = bodyY - 0.13;
      E(skin, bodyC, 0, bodyY, 0, 0.39, baby ? 0.30 : 0.33, 0.54);
      E(skin, mixHex(bodyC, bellyC, 0.25), 0, bodyY + 0.06, 0.26, 0.32, 0.28, 0.32);
      E(skin, bellyC, 0, bodyY - 0.12, 0.08, 0.34, 0.22, 0.48);
      for (var l5 = -1; l5 <= 1; l5 += 2) for (var lz5 = -1; lz5 <= 1; lz5 += 2) simpleLeg(l5 * 0.225, legY, lz5 * 0.28, 0.85, 0.72, false);
      headE(bodyC, 0, 0.04, 0.04, 0.17 * hs, 0.14 * hs, 0.19 * hs);
      headE(bodyC, 0, 0.005, 0.22, 0.12 * hs, 0.095 * hs, 0.17 * hs);
      headC(mixHex(cBone, cIvory, 0.3), 0, -0.03, 0.36, 0.075, 0.13, Math.PI / 2 - 0.05, 0, 0, 7);
      for (var es5 = -1; es5 <= 1; es5 += 2) {
        eyeAt(HX(es5 * 0.125 * hs), HY(0.055), HZ(0.205 * hs), baby ? 0.040 : 0.034, 0x5a3a18);
        headC(mixHex(cBone, darkC, 0.22), es5 * 0.28 * hs, 0.05, 0.02, baby ? 0.035 : 0.055, baby ? 0.10 : 0.19, -0.55, 0, es5 * 0.75, 6);
        headC(mixHex(cBone, hornC, 0.2), es5 * 0.34 * hs, -0.03, 0.14, baby ? 0.028 : 0.045, baby ? 0.075 : 0.14, -0.85, 0, es5 * 0.95, 6);
      }
      var rows5 = baby ? 4 : 7, cols5 = baby ? 3 : 5, sz5 = baby ? 0.17 : 0.22, sr5 = baby ? 0.085 : ult ? 0.135 : 0.115;
      for (var r5 = 0; r5 < rows5; r5++) for (var c5 = 0; c5 < cols5; c5++) {
        var u5 = c5 - (cols5 - 1) / 2, v5 = r5 - (rows5 - 1) / 2, x5 = u5 * (baby ? 0.155 : 0.175), z5 = v5 * sz5, y5 = bodyY + 0.27 - Math.abs(u5) * 0.07 - Math.abs(v5) * 0.030;
        E(skin, mixHex(cBone, bodyC, 0.42 + ((r5 + c5) & 1) * 0.10), x5, y5, z5, sr5 * 1.05, baby ? 0.045 : 0.062, sr5 * 1.15, 0.16, -u5 * 0.08, 0, 10);
        E(horn, mixHex(cBone, cIvory, 0.28), x5, y5 + (baby ? 0.025 : 0.036), z5, sr5 * 0.50, baby ? 0.028 : 0.036, sr5 * 0.56, 0.16, -u5 * 0.08, 0, 8);
        if (ult && Math.abs(u5) > 1.4) C(horn, mixHex(cBone, darkC, 0.22), x5, y5 - 0.03, z5, 0.05, 0.18, 0.35, 0, -Math.sign(u5) * 1.05, 6);
      }
      tailPivot = [0, bodyY - 0.05, -0.48]; tailChain([[0, 0, 0], [0, -0.02, -0.34], [0, 0, -0.64], [0, 0.02, -0.90]], [0.20, 0.15, 0.10, 0.055], [bodyC, bodyC, mixHex(bodyC, darkC, 0.22), mixHex(bodyC, darkC, 0.3)]);
      var clubR5 = baby ? 0.13 : ult ? 0.25 : 0.20;
      E(tailHorn, cBone, 0, 0.08, -0.66, clubR5, clubR5 * 0.75, clubR5 * 1.08, 0.08, 0, 0, 12);
      E(tailHorn, mixHex(cBone, darkC, 0.18), 0, 0.13, -0.66, clubR5 * 0.68, clubR5 * 0.42, clubR5 * 0.76, 0.08, 0, 0, 10);
      for (var kn6 = 0; kn6 < 7; kn6++) { var ak6 = kn6 / 7 * Math.PI * 2; E(tailHorn, mixHex(cBone, hornC, 0.25), Math.cos(ak6) * clubR5 * 0.82, 0.08 + Math.sin(ak6) * clubR5 * 0.55, -0.66, clubR5 * 0.30, clubR5 * 0.28, clubR5 * 0.32, 0, 0, 0, 7); }
      if (ult) for (var k6 = 0; k6 < 3; k6++) E(bio, cBio, 0, bodyY + 0.40 - k6 * 0.08, 0.30 - k6 * 0.20, 0.055, 0.028, 0.10, 0.15, 0, 0, 6);
    } else if (plan === "spin") {
      biped = true; bodyY = baby ? 0.62 : 0.72; headPivot = [0, bodyY + 0.22, 0.42]; legY = bodyY - 0.12;
      E(skin, bodyC, 0, bodyY, 0, baby ? 0.29 : 0.28, baby ? 0.31 : 0.32, baby ? 0.42 : 0.52);
      E(skin, bodyC, 0, bodyY + 0.03, 0.26, 0.24, 0.25, 0.27);
      E(skin, bellyC, 0, bodyY - 0.09, 0.14, 0.23, 0.24, 0.38);
      Seg(skin, bodyC, 0, bodyY + 0.12, 0.34, 0, headPivot[1] - 0.02, headPivot[2] - 0.12, 0.15, 0.12, 10);
      for (var l6 = -1; l6 <= 1; l6 += 2) simpleLeg(l6 * (baby ? 0.18 : 0.21), legY, 0, baby ? 0.95 : 1.06, baby ? 0.90 : 1.02, true);
      for (var ar6 = -1; ar6 <= 1; ar6 += 2) { E(skin, bodyC, ar6 * 0.23, bodyY + 0.04, 0.30, 0.07, 0.10, 0.10, 0.35, 0, 0); E(skin, bodyC, ar6 * 0.25, bodyY - 0.03, 0.40, 0.05, 0.065, 0.085); C(horn, cClaw, ar6 * 0.26, bodyY - 0.09, 0.47, 0.028, 0.075, 0.6, 0, 0, 6); }
      headE(bodyC, 0, 0.04, 0.05, 0.18 * hs, 0.16 * hs, 0.26 * hs);
      headE(bodyC, 0, 0.005, 0.30, 0.115 * hs, 0.085 * hs, 0.25 * hs);
      headE(bellyC, 0, -0.035, 0.28, 0.095, 0.05, 0.22);
      for (var es6 = -1; es6 <= 1; es6 += 2) { eyeAt(HX(es6 * 0.125 * hs), HY(0.085), HZ(0.21 * hs), baby ? 0.042 : 0.032, 0x65421c); headE(mixHex(bodyC, darkC, 0.25), es6 * 0.13 * hs, 0.16, 0.12 * hs, 0.05, 0.028, 0.09, -0.3, 0, es6 * 0.15, 8); headE(0x1a1410, es6 * 0.045, 0.125, 0.50 * hs, 0.018, 0.013, 0.024, 0, 0, 0, 6); for (var th6 = 0; th6 < 6; th6++) headC(cIvory, es6 * (0.095 - th6 * 0.010), -0.015, 0.19 + th6 * 0.045, 0.011, 0.045, Math.PI + 0.06, 0, es6 * 0.04, 5); }
      var sailN = baby ? 5 : 11, sailL = baby ? 0.50 : 1.08, sailH = baby ? 0.16 : ult ? 0.48 : 0.36;
      for (var sf6 = 0; sf6 < sailN; sf6++) { var st6 = sf6 / (sailN - 1), sz6 = (baby ? 0.22 : 0.46) - st6 * sailL, sh6 = Math.sin(st6 * Math.PI) * sailH + (baby ? 0.05 : 0.11); E(feather, sf6 % 2 ? mixHex(accC, bodyC, 0.34) : mixHex(accC, darkC, 0.32), 0, bodyY + 0.25 + sh6 * 0.45, sz6, 0.035, sh6 * 0.62, baby ? 0.095 : 0.135, 0.03, 0, 0, 9); if (sf6 % 2 === 0 || ult) C(horn, mixHex(cBone, accC, 0.25), 0, bodyY + 0.28 + sh6 * 0.92, sz6, 0.028, baby ? 0.10 : 0.13, 0.10, 0, 0, 6); }
      tailPivot = [0, bodyY - 0.02, -0.46]; var tl6 = baby ? 0.76 : 1.0; tailChain([[0, 0, 0], [0, -0.02, -tl6 * 0.36], [0, -0.03, -tl6 * 0.70], [0, -0.03, -tl6]], [0.21, 0.16, 0.10, 0.035], [bodyC, bodyC, mixHex(bodyC, darkC, 0.22), mixHex(bodyC, darkC, 0.3)]);
      if (ult) for (var b6 = 0; b6 < 7; b6++) E(bio, cBio, (b6 % 2 ? 1 : -1) * 0.25, bodyY + 0.10 - b6 * 0.05, 0.28 - b6 * 0.085, 0.018, 0.042, 0.085, 0.25, 0, 0, 6);
    } else if (plan === "saur") {
      bodyY = baby ? 0.62 : 0.72; headPivot = [0, baby ? 1.10 : 1.32, baby ? 0.62 : 0.80]; legY = bodyY - 0.10;
      E(skin, bodyC, 0, bodyY, 0, baby ? 0.33 : 0.32, baby ? 0.31 : 0.32, baby ? 0.44 : 0.50);
      E(skin, bellyC, 0, bodyY - 0.12, 0.10, 0.27, 0.22, 0.42);
      var npts = [[0, bodyY + 0.12, 0.34], [0, bodyY + 0.28, 0.42], [0, bodyY + 0.44, 0.50], [0, headPivot[1] - 0.08, headPivot[2] - 0.20], [0, headPivot[1] - 0.04, headPivot[2] - 0.06]];
      mythChain(skin, npts, [0.20, 0.17, 0.145, 0.12, 0.10], [bodyC, bodyC, bodyC, mixHex(bodyC, bellyC, 0.2), bodyC], 10);
      for (var nc = 0; nc < 4; nc++) E(skin, mixHex(bodyC, darkC, 0.22), 0, bodyY + 0.34 + nc * 0.15, 0.40 + nc * 0.12, 0.09, 0.035, 0.085, 0.2, 0, 0, 7);
      for (var l7 = -1; l7 <= 1; l7 += 2) for (var lz7 = -1; lz7 <= 1; lz7 += 2) simpleLeg(l7 * (baby ? 0.20 : 0.22), legY, lz7 * 0.30 - 0.02, 0.9, 1.0, false);
      headE(bodyC, 0, 0.04, 0.08, 0.135 * hs, 0.12 * hs, 0.17 * hs);
      headE(bodyC, 0, 0.015, 0.23, 0.085 * hs, 0.07 * hs, 0.13 * hs);
      headC(mixHex(cBone, cIvory, 0.25), 0, -0.005, 0.34, 0.055, 0.08, Math.PI / 2 + 0.15, 0, 0, 7);
      for (var es7 = -1; es7 <= 1; es7 += 2) { eyeAt(HX(es7 * 0.095 * hs), HY(0.075), HZ(0.195 * hs), baby ? 0.036 : 0.026, 0x5a3a18); headE(0x1a1410, es7 * 0.032, 0.128, 0.27 * hs, 0.013, 0.010, 0.018, 0, 0, 0, 6); }
      for (var ce7 = 0; ce7 < (baby ? 0 : 5); ce7++) E(skin, mixHex(bodyC, darkC, 0.25), 0, bodyY + 0.15 - ce7 * 0.02, 0.20 - ce7 * 0.13, 0.085, 0.035, 0.09, 0.1, 0, 0, 7);
      for (var sd7 = 0; sd7 < (baby ? 4 : 9); sd7++) { var sz7 = 0.42 - sd7 * 0.17; E(horn, mixHex(cBone, bodyC, 0.40), 0, bodyY + 0.30 - Math.max(0, sd7 - 2) * 0.03, sz7, baby ? 0.045 : 0.065, baby ? 0.025 : 0.038, baby ? 0.07 : 0.095, 0.12, 0, 0, 7); }
      tailPivot = [0, bodyY - 0.04, -0.46]; var tl7 = baby ? 0.78 : 1.10; tailChain([[0, 0, 0], [0, -0.02, -tl7 * 0.38], [0, -0.04, -tl7 * 0.72], [0, -0.04, -tl7]], [0.21, 0.15, 0.09, 0.028], [bodyC, bodyC, mixHex(bodyC, darkC, 0.22), mixHex(bodyC, darkC, 0.3)]);
      if (ult) { for (var sf7 = 0; sf7 < 5; sf7++) { var sz8 = 0.58 - sf7 * 0.16; Fth(feather, sf7 % 2 ? mixHex(accC, cBone, 0.35) : mixHex(accC, darkC, 0.3), (sf7 % 2 ? 1 : -1) * 0.07, bodyY + 0.32, sz8, 0.07, 0.16, 0.11, -0.3, 0, 0); } for (var b7 = 0; b7 < 6; b7++) E(bio, cBio, 0, bodyY + 0.17 - b7 * 0.055, 0.30 - b7 * 0.11, 0.065, 0.020, 0.085, 0.15, 0, 0, 6); }
    }
    function heroHorn(origin, ax, ay, az, bx, by, bz, rA, rB, seg) { Seg(horn, cBone, origin[0] + ax, origin[1] + ay, origin[2] + az, origin[0] + bx, origin[1] + by, origin[2] + bz, rA, rB, seg); }
    /* 眼睛（静态并入 body，但材质保持湿润眼；头组保留空 pivot 供动画兼容） */
    var bodySkinArr = skin.slice();
    buildAt(inner, bodySkinArr, "skin", 0.55, plan);
    buildAt(inner, horn, "horn", 0.28, plan);
    buildAt(inner, feather, "feather", 0.42, plan);
    buildAt(inner, bio, "bio", 0.5, plan);
    buildAt(inner, eyes, "eye", 0.3, plan);
    var headGroup = new T.Group(); headGroup.position.set(headPivot[0], headPivot[1], headPivot[2]); inner.add(headGroup);
    var tailGroup = new T.Group(); tailGroup.position.set(tailPivot[0], tailPivot[1], tailPivot[2]);
    buildAt(tailGroup, tailSkin, "skin", 0.5, plan); buildAt(tailGroup, tailHorn, "horn", 0.28, plan); buildAt(tailGroup, tailFeather, "feather", 0.42, plan); inner.add(tailGroup);
    var sh = new T.Mesh(prim.circle(baby ? 0.55 : 0.74, 18), blobMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.0, 1.15, 1); sh.position.y = 0.025; root.add(sh);
    var dms = realProcDims(inner);
    var finalScale = s * speciesScale * (baby ? 0.84 : 1.26);
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: [],
      plan: plan, scale: finalScale, stage: baby ? 1 : 4, tired: !!opts.tired,
      phase: (hashStr(String(plan || "d") + (opts.seed || "")) % 100) / 17,
      gear: null, aura: null, _gearSlots: {}, _auraHex: null, _procAnim: true, speciesPlan: plan,
      glowParts: [], halo: null, real: true, clay: false, organic: true, mode: mode,
      rigged: { dims: dms }, height: baby ? 1.15 : 1.95, renderScale: 1.2, worldHeight: baby ? 1.2 : 2.0
    };
    return root;
  }
  function buildRealMecha(plan, opts, pal, s, sp) {
    opts = opts || {};
    var P = opts.p || (sp && sp.p) || {}, F = opts.flags || (sp && sp.flags) || {};
    var biped = (plan === "ther" || plan === "rapt" || plan === "spin");
    var steel = 0x4a535b, steelD = 0x2a3036, steelL = 0x8f989d, ceramic = 0xd1ccbd, gun = 0x22272c, brass = mixHex(0x8b6d45, pal.accent, 0.25), accent = mixHex(pal.body, 0x6d756c, 0.45), dark = 0x15191d, optic = 0xffb347, optic2 = 0x7fe0ff;
    var speciesScale = clamp(P.s || 1, 0.78, 1.18);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var parts = [], glow = [], legs = [], wings = [], headGroup = new T.Group(), tailGroup = new T.Group();
    function Bx(col, x, y, z, sx, sy, sz, rx, ry, rz) { parts.push({ g: prim.box(sx, sy, sz), c: col, p: [x, y, z], r: [rx || 0, ry || 0, rz || 0] }); }
    function Cy(col, x, y, z, rt, rb, h, rx, ry, rz, seg) { parts.push({ g: prim.cyl(rt, rb, h, seg || 10), c: col, p: [x, y, z], r: [rx || 0, ry || 0, rz || 0] }); }
    function Sp(col, x, y, z, sx, sy, sz, rx, ry, rz, seg) { parts.push({ g: prim.sph(1, seg || 10, Math.max(5, Math.round((seg || 10) * 0.65))), c: col, p: [x, y, z], s: [sx, sy, sz], r: [rx || 0, ry || 0, rz || 0] }); }
    function Cn(col, x, y, z, r, h, rx, ry, rz, seg) { parts.push({ g: prim.cone(r, h, seg || 7), c: col, p: [x, y, z], r: [rx || 0, ry || 0, rz || 0] }); }
    function Seg(col, ax, ay, az, bx, by, bz, rA, rB, seg) { addSeg(parts, ax, ay, az, bx, by, bz, rA, rB, col, seg || 8); }
    function Panel(col, x, y, z, sx, sy, sz, rx, ry, rz) {
      Bx(col, x, y, z, sx, sy, sz, rx, ry, rz);
      Bx(steelD, x, y + sy * 0.5 + 0.006, z, sx * 0.86, 0.014, sz * 0.92, rx, ry, rz);
      Bx(steelD, x, y - sy * 0.5 - 0.006, z, sx * 0.86, 0.014, sz * 0.92, rx, ry, rz);
      for (var sx2 = -1; sx2 <= 1; sx2 += 2) for (var sz2 = -1; sz2 <= 1; sz2 += 2) Sp(steelL, x + sx2 * sx * 0.38, y, z + sz2 * sz * 0.38, 0.012, 0.012, 0.012, 0, 0, 0, 5);
    }
    var bodyY = biped ? 0.86 : 0.62, bodyLen = 0.50, bodyW = biped ? 0.34 : 0.40;
    /* 躯干核心装甲（分块 + 接缝 + 铆钉 + 液压杆） */
    Panel(steel, 0, bodyY, 0.05, bodyW, 0.32, bodyLen);
    Panel(ceramic, 0, bodyY + 0.16, 0.20, bodyW * 0.78, 0.14, 0.30, -0.06, 0, 0);
    Panel(accent, 0, bodyY - 0.12, 0.18, bodyW * 0.86, 0.20, 0.26, 0.08, 0, 0);
    Bx(gun, 0, bodyY, 0.05, bodyW * 1.05, 0.05, bodyLen * 0.86);
    Cy(optic2, 0, bodyY + 0.08, 0.36, 0.045, 0.045, 0.05, Math.PI / 2, 0, 0, 10);
    Sp(gun, 0, bodyY + 0.08, 0.39, 0.07, 0.07, 0.025, 0, 0, 0, 9);
    for (var sh = -1; sh <= 1; sh += 2) {
      Panel(steelL, sh * (bodyW + 0.06), bodyY + 0.15, 0.10, 0.16, 0.22, 0.28, 0, 0, sh * 0.15);
      Cy(steelD, sh * (bodyW + 0.13), bodyY + 0.10, 0.05, 0.09, 0.09, 0.14, 0, 0, Math.PI / 2, 10);
      Seg(steelL, sh * (bodyW + 0.06), bodyY + 0.25, 0.18, sh * (bodyW + 0.08), bodyY - 0.06, 0.28, 0.022, 0.018, 7);
      if (plan === "cera" || plan === "steg" || plan === "anky") Cn(steelL, sh * (bodyW + 0.16), bodyY + 0.30, 0.06, 0.055, 0.24, 0, 0, sh * -0.55, 6);
    }
    /* 物种个体差异件（同骨架不同物种的装甲鳍片/天线数量不同，避免千篇一律） */
    var seedVarN = (hashStr(String(opts.seed || plan) + "|mecha") % 3) + 1;
    for (var sv = 0; sv < seedVarN; sv++) Bx(sv % 2 ? accent : ceramic, (sv % 2 ? 1 : -1) * (bodyW * 0.55 + 0.03), bodyY + 0.31 + sv * 0.025, -0.16 - sv * 0.11, 0.045, 0.11 + sv * 0.02, 0.10, -0.28, 0, (sv % 2 ? 1 : -1) * 0.20);
    /* 颈 / 头座 */
    var neckY = plan === "saur" ? bodyY + 0.44 : bodyY + 0.30, headY = plan === "saur" ? bodyY + 0.68 : bodyY + 0.44, headZ = plan === "saur" ? 0.66 : 0.44;
    if (plan === "saur") {
      for (var nk = 0; nk < 5; nk++) { var nf = nk / 4; Sp(steel, 0, bodyY + 0.18 + nf * 0.48, 0.30 + nf * 0.32, 0.17 - nf * 0.05, 0.17 - nf * 0.05, 0.14, 0.35, 0, 0, 10); Bx(steelD, 0, bodyY + 0.20 + nf * 0.48, 0.31 + nf * 0.32, (0.17 - nf * 0.05) * 2.05, 0.035, 0.15, 0.35, 0, 0); }
    } else {
      Seg(steelD, 0, bodyY + 0.20, 0.26, 0, headY - 0.12, headZ - 0.06, 0.16, 0.12, 10);
      Cy(steelL, 0, bodyY + 0.30, 0.30, 0.185, 0.165, 0.08, 0.35, 0, 0, 10);
    }
    /* 头组（局部坐标） */
    var hp = [], hglow = [];
    hp.push({ g: prim.box(0.34, 0.26, 0.38), c: steel, p: [0, 0.02, 0.10], r: [0, 0, 0] });
    hp.push({ g: prim.box(0.28, 0.10, 0.32), c: ceramic, p: [0, 0.16, 0.08] });
    hp.push({ g: prim.box(0.20, 0.17, 0.30), c: accent, p: [0, -0.02, 0.36] });
    hp.push({ g: prim.box(0.26, 0.05, 0.34), c: gun, p: [0, -0.13, 0.28] });
    hp.push({ g: prim.box(0.36, 0.035, 0.20), c: steelD, p: [0, 0.10, 0.28], r: [0.18, 0, 0] });
    /* 小光学眼（护目镜后，非白圆眼） */
    for (var eo = -1; eo <= 1; eo += 2) {
      hp.push({ g: prim.box(0.075, 0.055, 0.05), c: dark, p: [eo * 0.135, 0.08, 0.29] });
      hglow.push({ g: prim.box(0.042, 0.030, 0.025), c: optic, p: [eo * 0.135, 0.08, 0.318] });
    }
    /* 物种特征（装甲化）：牙/角/喙/冠 */
    if (plan === "ther" || plan === "rapt" || plan === "spin") {
      for (var eo2 = -1; eo2 <= 1; eo2 += 2) for (var mt = 0; mt < 6; mt++) hp.push({ g: prim.cone(0.016, 0.055, 5), c: plan === "ther" ? ceramic : steelL, p: [eo2 * (0.085 - mt * 0.008), -0.12, 0.30 + mt * 0.045], r: [Math.PI, 0, 0] });
    }
    if (plan === "ther" || plan === "spin") {
      for (var eo3 = -1; eo3 <= 1; eo3 += 2) hp.push({ g: prim.box(0.055, 0.11, 0.26), c: gun, p: [eo3 * 0.16, 0.17, 0.16], r: [-0.12, 0, eo3 * 0.12] });
      if (plan === "spin") hp.push({ g: prim.cyl(0.085, 0.10, 0.30, 10), c: steel, p: [0, -0.035, 0.53], r: [Math.PI / 2, 0, 0] });
    } else if (plan === "cera") {
      for (var eo4 = -1; eo4 <= 1; eo4 += 2) {
        for (var hk3 = 0; hk3 < 3; hk3++) hp.push({ g: prim.cyl(0.045 - hk3 * 0.008, 0.055 - hk3 * 0.008, 0.16, 8), c: hk3 % 2 ? brass : steelL, p: [eo4 * 0.13, 0.23 + hk3 * 0.16, 0.18 + hk3 * 0.06], r: [-0.38, 0, eo4 * -0.10] });
        hp.push({ g: prim.cone(0.030, 0.14, 6), c: ceramic, p: [eo4 * 0.13, 0.66, 0.34], r: [-0.38, 0, 0] });
      }
      hp.push({ g: prim.cone(0.060, 0.22, 7), c: ceramic, p: [0, 0.12, 0.40], r: [0.9, 0, 0] });
      hp.push({ g: prim.sph(1, 12, 8), c: ceramic, p: [0, 0.06, -0.18], s: [0.42, 0.32, 0.06], r: [-0.35, 0, 0] });
      for (var fsh = 0; fsh < 7; fsh++) { var fa3 = 0.2 + fsh * 0.42; hp.push({ g: prim.box(0.14, 0.10, 0.07), c: fsh % 2 ? steel : accent, p: [Math.cos(fa3) * 0.36, 0.06 + Math.sin(fa3) * 0.28, -0.22], r: [-0.35, 0, fa3 - Math.PI / 2] }); }
    } else if (plan === "steg") {
      for (var pg = 0; pg < 5; pg++) hp.push({ g: prim.box(0.06, 0.20, 0.24), c: pg % 2 ? steelL : accent, p: [0, 0.20 + (pg % 2) * 0.03, 0.02 - pg * 0.075], r: [0.16, 0, 0] });
    } else if (plan === "anky") {
      for (var eo5 = -1; eo5 <= 1; eo5 += 2) hp.push({ g: prim.cone(0.050, 0.19, 6), c: ceramic, p: [eo5 * 0.22, 0.05, -0.02], r: [0, 0, eo5 * -0.75] });
      hp.push({ g: prim.box(0.32, 0.10, 0.34), c: ceramic, p: [0, 0.14, 0.10] });
    } else if (plan === "rapt") {
      for (var rf = 0; rf < 4; rf++) hp.push({ g: prim.box(0.035, 0.20, 0.07), c: rf % 2 ? steelL : accent, p: [0, 0.22, 0.05 - rf * 0.065], r: [-0.55, 0, 0] });
    } else if (plan === "saur") {
      hp.push({ g: prim.box(0.18, 0.06, 0.20), c: steelL, p: [0, 0.16, 0.0] });
    }
    realOrganicMesh(headGroup, hp, "mech", 0.4, plan);
    if (hglow.length) realOrganicMesh(headGroup, hglow, "eyeGlow", 0.3, plan, true);
    headGroup.position.set(0, headY, headZ); inner.add(headGroup);
    /* 机械眼发光：用 Basic 材质单独挂头组 */
    if (hglow.length) { try { var gg = merge(hglow, { linear: true }); var em = new T.Mesh(gg, new T.MeshBasicMaterial({ color: 0xffb347 })); headGroup.add(em); } catch (eGl) {} }
    /* 背部/物种机械装饰 */
    if (plan === "ther") { for (var bp1 = 0; bp1 < 5; bp1++) { Bx(steelL, 0, bodyY + 0.27 - bp1 * 0.03, 0.20 - bp1 * 0.13, 0.12, 0.07, 0.10, 0.12, 0, 0); Cn(steelL, 0, bodyY + 0.36 - bp1 * 0.03, 0.20 - bp1 * 0.13, 0.045, 0.16, -0.35, 0, 0, 6); } }
    else if (plan === "steg") { for (var bp2 = 0; bp2 < 6; bp2++) { var sz3 = 0.34 - bp2 * 0.15; Bx(bp2 % 2 ? steelL : accent, 0, bodyY + 0.36 + (bp2 % 2) * 0.04, sz3, 0.07, 0.22, 0.25, 0.16, 0, 0); Bx(steelD, 0, bodyY + 0.40 + (bp2 % 2) * 0.04, sz3, 0.09, 0.05, 0.28, 0.16, 0, 0); } }
    else if (plan === "anky") { for (var r8 = 0; r8 < 5; r8++) for (var c8 = 0; c8 < 4; c8++) Bx((r8 + c8) % 2 ? steelL : accent, (c8 - 1.5) * 0.19, bodyY + 0.26 - Math.abs(c8 - 1.5) * 0.045, 0.24 - r8 * 0.18, 0.17, 0.07, 0.20, 0.12, 0, 0); }
    else if (plan === "spin") { for (var sf8 = 0; sf8 < 5; sf8++) { Bx(sf8 % 2 ? steelL : accent, 0, bodyY + 0.42 + (sf8 === 2 ? 0.07 : 0), 0.26 - sf8 * 0.15, 0.065, 0.44, 0.22, 0.05, 0, 0); Cn(steelD, 0, bodyY + 0.64, 0.26 - sf8 * 0.15, 0.04, 0.16, 0, 0, 0, 6); } }
    else if (plan === "saur") { for (var bp3 = 0; bp3 < 5; bp3++) Bx(bp3 % 2 ? steelL : accent, 0, bodyY + 0.28, 0.28 - bp3 * 0.18, 0.42 - bp3 * 0.035, 0.08, 0.17, 0.10, 0, 0); }
    else if (plan === "rapt") { for (var bp4 = 0; bp4 < 4; bp4++) Bx(bp4 % 2 ? steelL : accent, 0, bodyY + 0.24, 0.18 - bp4 * 0.13, 0.07, 0.07, 0.22, -0.2, 0, 0); }
    /* 腿：机械髋+大腿甲+小腿+液压+金属爪 */
    function addLeg(x, z, front, scaleLeg) {
      var lg = new T.Group(); lg.position.set(x, (biped ? bodyY - 0.16 : bodyY - 0.14), z); var lp = [];
      lp.push({ g: prim.sph(1, 10, 7), c: steelD, p: [0, 0, 0], s: [0.11, 0.10, 0.11] });
      lp.push({ g: prim.box(0.14 * scaleLeg, 0.25, 0.17 * scaleLeg), c: steel, p: [0, -0.01, 0] });
      lp.push({ g: prim.box(0.16 * scaleLeg, 0.17, 0.055), c: ceramic, p: [0, 0.02, 0.065 * scaleLeg] });
      lp.push({ g: prim.cyl(0.08, 0.08, 0.11, 10), c: steelD, p: [0, -0.17, 0.01], r: [0, 0, Math.PI / 2] });
      lp.push({ g: prim.box(0.105 * scaleLeg, 0.27, 0.125 * scaleLeg), c: steel, p: [0, -0.30, 0.015] });
      addSeg(lp, 0.075, -0.04, -0.05, 0.06, -0.26, -0.02, 0.018, 0.015, steelL, 6);
      lp.push({ g: prim.box(0.145, 0.06, 0.20), c: steelD, p: [0, -0.44, 0.03] });
      for (var tt8 = -1; tt8 <= 1; tt8++) lp.push({ g: prim.cone(0.030, 0.09, 6), c: ceramic, p: [tt8 * 0.052, -0.46, 0.14], r: [1.25, 0, 0] });
      try { var geo = merge(lp, { linear: true }); realBoxUVGeo(geo, 0.3); lg.add(new T.Mesh(geo, realMechaMat())); } catch (e) {}
      legs.push(lg); inner.add(lg);
    }
    if (biped) { addLeg(-0.19, 0.0, false, 1.0); addLeg(0.19, 0.0, false, 1.0); }
    else { addLeg(-0.22, 0.28, true, 0.9); addLeg(0.22, 0.28, true, 0.9); addLeg(-0.23, -0.27, false, 1.0); addLeg(0.23, -0.27, false, 1.0); }
    /* 尾：分节装甲 + 物种武器 */
    var tailLen = babyLength(plan), tailY = biped ? bodyY + 0.02 : bodyY;
    var tailRootPos = [0, tailY, -0.46];
    for (var ti8 = 0; ti8 < 7; ti8++) {
      var tf8 = ti8 / 6, tz8 = -0.52 - tf8 * tailLen * 0.82, ty8 = bodyY - 0.05 - tf8 * 0.10, tr8 = 0.18 * (1 - tf8 * 0.72);
      parts.push({ g: prim.box(tr8 * 1.7, tr8 * 1.55, 0.17), c: ti8 % 2 ? steel : steelD, p: [0, ty8, tz8], r: [0, 0, 0] });
      parts.push({ g: prim.box(tr8 * 1.25, 0.04, 0.13), c: ti8 % 2 ? steelL : accent, p: [0, ty8 + tr8 * 0.82, tz8] });
      if (ti8 === 6) {
        if (plan === "anky") { Sp(ceramic, 0, ty8, tz8 - 0.12, 0.20, 0.16, 0.21, 0, 0, 0, 12); for (var k8 = 0; k8 < 6; k8++) { var ka8 = k8 / 6 * Math.PI * 2; Sp(steelL, Math.cos(ka8) * 0.17, ty8 + Math.sin(ka8) * 0.12, tz8 - 0.12, 0.05, 0.05, 0.05, 0, 0, 0, 6); } }
        else if (plan === "steg") { for (var st8 = 0; st8 < 4; st8++) { var ss8 = st8 < 2 ? -1 : 1; Seg(ceramic, ss8 * 0.06, ty8 + 0.05, tz8, ss8 * 0.21, ty8 + 0.10, tz8 - 0.20, 0.035, 0.012, 7); } }
        else if (plan === "ther" || plan === "spin" || plan === "rapt") { for (var tfin = 0; tfin < 3; tfin++) Bx(steelL, 0, ty8 + 0.07 + tfin * 0.035, tz8 - 0.10 + tfin * 0.05, 0.045, 0.11, 0.20, 0.25, 0, 0); }
        else if (plan === "saur") { Sp(steelD, 0, ty8, tz8 - 0.06, 0.07, 0.07, 0.20, 0, 0, 0, 9); }
      }
    }
    /* 翼龙机械翼（金属翼梁 + 深色翼膜面板） */
    if (plan === "pter") {
      var leadPts = [[0, 0.02, 0.02], [0.26, 0.09, 0.03], [0.50, 0.17, 0.02], [0.72, 0.25, 0.01], [0.98, 0.32, -0.02], [1.26, 0.38, -0.05], [1.56, 0.43, -0.09], [1.84, 0.46, -0.12], [2.06, 0.47, -0.15]];
      var trailPts = [[0.02, -0.10, -0.44], [0.32, -0.24, -0.68], [0.68, -0.31, -0.74], [1.02, -0.28, -0.67], [1.34, -0.19, -0.57], [1.62, -0.06, -0.45], [1.86, 0.12, -0.34], [2.06, 0.47, -0.15]];
      var mem = realMembraneGeo(leadPts, trailPts, 16, 6, 0x43494f, 0x23282d, 0x6b7176, 2.06);
      var wb = [];
      for (var wi8 = 0; wi8 < 14; wi8++) { var tt8 = wi8 / 14, t9 = (wi8 + 1) / 14; var a8 = wpArr(leadPts, tt8), b8 = wpArr(leadPts, t9); var rr8 = 0.055 - tt8 * 0.042; addSeg(wb, a8[0], a8[1], a8[2], b8[0], b8[1], b8[2], rr8 + 0.01, rr8 - tt8 * 0.002 + 0.006, wi8 % 3 === 0 ? ceramic : steelL, 7); if (wi8 === 0 || wi8 === 6 || wi8 === 13) wb.push({ g: prim.sph(0.05, 8, 6), c: steelD, p: [b8[0], b8[1], b8[2] + 0.01] }); }
      var wgeo = merge(wb, { linear: true }); realBoxUVGeo(wgeo, 0.35); var wmat = realMechaMat();
      var wl = new T.Group(), wr = new T.Group(); wl.position.set(-0.23, bodyY + 0.28, 0.02); wl.scale.x = -1; wr.position.set(0.23, bodyY + 0.28, 0.02);
      [wl, wr].forEach(function (wg) { wg.add(new T.Mesh(mem, wmat)); wg.add(new T.Mesh(wgeo, wmat)); });
      wings = [wl, wr]; inner.add(wl); inner.add(wr);
      try { var hb = []; hb.push({ g: prim.cone(0.10, 0.55, 6), c: steel, p: [0, 0.0, 0.56], r: [Math.PI / 2, 0, 0] }); hb.push({ g: prim.box(0.06, 0.30, 0.42), c: ceramic, p: [0, 0.28, -0.16], r: [-0.35, 0, 0] }); realOrganicMesh(headGroup, hb, "mech", 0.35, plan); } catch (eHb) {}
    }
    try { var bgeo = merge(parts, { linear: true }); realBoxUVGeo(bgeo, 0.32); inner.add(new T.Mesh(bgeo, realMechaMat())); } catch (eMb) {}
    var sh = new T.Mesh(prim.circle(0.74, 18), blobMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.05, 1.25, 1); sh.position.y = 0.025; root.add(sh);
    var dms = realProcDims(inner);
    var finalScale = s * speciesScale * 1.04;
    root.scale.setScalar(finalScale);
    root.userData = {
      dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs, wings: wings,
      plan: plan, scale: finalScale, stage: 3, tired: !!opts.tired,
      phase: (hashStr(String(plan || "d") + (opts.seed || "")) % 100) / 17,
      gear: null, aura: null, _gearSlots: {}, _auraHex: null, _procAnim: true, speciesPlan: plan,
      glowParts: [], halo: null, real: true, clay: false, mecha: true, rigged: { dims: dms }, height: 1.8, renderScale: 1.2, worldHeight: 1.9
    };
    return root;
  }
  function wpArr(arr, t) { var f = clamp(t, 0, 1) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), u = f - i; return [arr[i][0] + (arr[i + 1][0] - arr[i][0]) * u, arr[i][1] + (arr[i + 1][1] - arr[i][1]) * u, arr[i][2] + (arr[i + 1][2] - arr[i][2]) * u]; }
  function babyLength(plan) { return plan === "saur" || plan === "rapt" || plan === "spin" ? 0.95 : 0.82; }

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
      hat: look.hat === "sun" ? 0xd8c39a : look.hat === "snow" ? 0xcfdfe6 : look.hat === "lamp" ? 0xdcc39a : 0xcbb58c,
      hat2: look.hat === "sun" ? 0xc8b084 : look.hat === "snow" ? 0xb6cbd4 : look.hat === "lamp" ? 0xc8ae82 : 0xb9a279,
      hatBand: look.hat === "sun" ? 0x8a6a45 : look.hat === "snow" ? 0x6f92a2 : 0x6e573e,
      scarf: look.scarf === "sky" ? 0x6fc1de : look.scarf === "lakeside" ? 0x4fae9a : look.scarf === "green" ? 0x6fbf9a : 0xe8782f,
      scarf2: look.scarf === "sky" ? 0x4ea6c8 : look.scarf === "lakeside" ? 0xf2f8ee : look.scarf === "green" ? 0x4f9f7c : 0xc95f22,
      shirt: 0xece0c8,
      vest: look.vest === "overall" ? 0x5f7d99 : 0x6f7447,
      vest2: look.vest === "overall" ? 0x4b657e : 0x575c37,
      pants: look.vest === "overall" ? 0x506a86 : 0x4b5238,
      pack: look.backpack === "gather" ? 0x6f8246 : look.backpack === "lamp" ? 0x375442 : 0x876442,
      pack2: look.backpack === "gather" ? 0x556633 : look.backpack === "lamp" ? 0x2a4033 : 0x644a30,
      packLamp: 0xffdf8a,
      shoe: look.shoes === "grip" ? 0x434f56 : look.shoes === "stream" ? 0x3a8984 : 0x6b4a32,
      sole: look.shoes === "grip" ? 0x2a3338 : look.shoes === "stream" ? 0xbfe8e6 : 0x3f3226,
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
    var SKIN = 0xe8bb92, SKIN2 = 0xd6a57b, HAIR = 0x3f2e22, SHIRT = C.shirt,
        EYE = 0x2a2420, WHITE = 0xf4efe6, BLUSH = 0xd9977f;
    var HIP = 0.42;
    var mVC = clayMat || vcMat;
    var NB = function () { return (G3D.batchLinear ? G3D.batchLinear() : G3D.batch()); };
    function partMesh(batch) { return new T.Mesh(batch.geometry(), mVC); }
    function makeLeg(side) {
      var g = new T.Group(); var b = NB();
      b.add(G3D.prim.sph(1, 8, 6), C.pants, [0, -0.05, 0], null, [0.085, 0.10, 0.095]);
      if (look.vest === "overall") b.add(G3D.prim.cyl(0.072, 0.082, 0.11, 8), C.pants, [0, -0.13, 0]);
      else b.add(G3D.prim.cyl(0.062, 0.074, 0.085, 8), C.pants, [0, -0.115, 0]);
      b.add(G3D.prim.cyl(0.042, 0.05, 0.16, 8), SKIN, [0, -0.20, 0]);
      if (look.shoes === "stream") {
        /* 溯溪靴（v203f）：高筒防水靴（过小腿肚）+ 蓝灰底/包头 + 奶油双绑带 + 排水孔 + 后提环 */
        b.add(G3D.prim.cyl(0.058, 0.070, 0.215, 9), C.shoe, [0, -0.232, 0]);
        b.add(G3D.prim.cyl(0.064, 0.064, 0.026, 9), C.cape2, [0, -0.132, 0]);
        b.add(G3D.prim.cyl(0.066, 0.070, 0.024, 9), C.cape2, [0, -0.196, 0]);
        b.add(G3D.prim.cyl(0.069, 0.073, 0.024, 9), C.cape2, [0, -0.268, 0]);
        b.add(G3D.prim.box(0.03, 0.03, 0.014), 0xf2f8ee, [0.052, -0.196, 0.037]);
        b.add(G3D.prim.box(0.03, 0.03, 0.014), 0xf2f8ee, [0.052, -0.268, 0.040]);
        b.add(G3D.prim.sph(0.014, 6, 4), 0x2e6d68, [0.058, -0.158, 0.022]);
        b.add(G3D.prim.sph(0.014, 6, 4), 0x2e6d68, [0.060, -0.176, 0.012]);
        b.add(G3D.prim.sph(0.014, 6, 4), 0x2e6d68, [0.058, -0.222, 0.028]);
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.35, 0.028], null, [0.074, 0.058, 0.125]);
        b.add(G3D.prim.sph(1, 7, 5), 0xbfe8e6, [0, -0.372, 0.125], null, [0.058, 0.04, 0.045]);
        b.add(G3D.prim.box(0.14, 0.036, 0.225), C.sole, [0, -0.402, 0.036]);
        b.add(G3D.prim.box(0.11, 0.016, 0.03), 0x2e6d68, [0, -0.416, -0.02]);
        b.add(G3D.prim.box(0.11, 0.016, 0.03), 0x2e6d68, [0, -0.416, 0.09]);
        b.add(G3D.prim.sph(0.016, 6, 4), C.cape2, [0, -0.128, -0.062]);
      } else if (look.shoes === "grip") {
        /* 防滑靴（v203f）：中筒靴 + 奶油靴口 + 双搭扣绑带 + 厚齿底 + 包头 */
        b.add(G3D.prim.cyl(0.060, 0.070, 0.165, 9), C.shoe, [0, -0.252, 0]);
        b.add(G3D.prim.cyl(0.066, 0.068, 0.03, 9), C.cape2, [0, -0.176, 0]);
        b.add(G3D.prim.cyl(0.065, 0.067, 0.022, 9), 0x2a3338, [0, -0.222, 0]);
        b.add(G3D.prim.cyl(0.068, 0.071, 0.024, 9), 0x2a3338, [0, -0.282, 0]);
        b.add(G3D.prim.box(0.032, 0.032, 0.016), 0xc9a45a, [0.054, -0.222, 0.036]);
        b.add(G3D.prim.box(0.032, 0.032, 0.016), 0xc9a45a, [0.057, -0.282, 0.040]);
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.352, 0.026], null, [0.077, 0.058, 0.122]);
        b.add(G3D.prim.sph(1, 7, 5), C.shoe, [0, -0.365, 0.118], null, [0.064, 0.044, 0.05]);
        b.add(G3D.prim.box(0.142, 0.046, 0.222), C.sole, [0, -0.399, 0.036]);
        b.add(G3D.prim.box(0.132, 0.022, 0.035), 0x1c2226, [0, -0.413, -0.04]);
        b.add(G3D.prim.box(0.132, 0.022, 0.035), 0x1c2226, [0, -0.413, 0.04]);
        b.add(G3D.prim.box(0.132, 0.022, 0.035), 0x1c2226, [0, -0.413, 0.12]);
      } else if (look.shoes === "none") {
        b.add(G3D.prim.sph(1, 8, 6), SKIN, [0, -0.365, 0.03], null, [0.066, 0.05, 0.11]);
      } else {
        /* 跑鞋（v203f）：低帮跑鞋 + 奶油鞋口/三道白鞋带 + 白底 + 橙尾标/侧条 + 鞋头包边 */
        b.add(G3D.prim.cyl(0.054, 0.058, 0.044, 9), 0xdccfb6, [0, -0.268, 0]);
        b.add(G3D.prim.sph(1, 8, 6), C.shoe, [0, -0.352, 0.026], null, [0.073, 0.058, 0.122]);
        b.add(G3D.prim.sph(1, 7, 5), 0xe2d4b8, [0, -0.372, 0.118], null, [0.052, 0.036, 0.034]);
        b.add(G3D.prim.box(0.134, 0.032, 0.215), C.sole, [0, -0.401, 0.035]);
        b.add(G3D.prim.box(0.09, 0.012, 0.016), 0xffffff, [0, -0.328, 0.072], [0.35, 0, 0]);
        b.add(G3D.prim.box(0.084, 0.012, 0.016), 0xffffff, [0, -0.312, 0.052], [0.35, 0, 0]);
        b.add(G3D.prim.box(0.078, 0.012, 0.016), 0xffffff, [0, -0.296, 0.032], [0.35, 0, 0]);
        b.add(G3D.prim.box(0.02, 0.05, 0.03), 0xe8782f, [0, -0.318, -0.078]);
        b.add(G3D.prim.sph(0.018, 6, 4), 0xe8782f, [0.062, -0.352, 0.03], null, [0.5, 1, 1.6]);
        b.add(G3D.prim.sph(0.018, 6, 4), 0xe8782f, [-0.062, -0.352, 0.03], null, [0.5, 1, 1.6]);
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
      /* v203f 卡其背心：开襟（中间露衬衫）+ 翻领 + 两贴袋 + 三颗铜扣 + 下摆 + 扣带 */
      bb.add(G3D.prim.box(0.33, 0.28, 0.05), C.vest, [0, 0.265, -0.125]);
      bb.add(G3D.prim.box(0.115, 0.265, 0.055), C.vest, [0.108, 0.265, 0.112]);
      bb.add(G3D.prim.box(0.115, 0.265, 0.055), C.vest, [-0.108, 0.265, 0.112]);
      bb.add(G3D.prim.box(0.05, 0.24, 0.06), C.vest, [0.165, 0.265, 0.06]);
      bb.add(G3D.prim.box(0.05, 0.24, 0.06), C.vest, [-0.165, 0.265, 0.06]);
      bb.add(G3D.prim.box(0.10, 0.05, 0.032), C.vest2, [0.085, 0.385, 0.142], [0, 0, -0.25]);
      bb.add(G3D.prim.box(0.10, 0.05, 0.032), C.vest2, [-0.085, 0.385, 0.142], [0, 0, 0.25]);
      bb.add(G3D.prim.box(0.10, 0.085, 0.032), C.vest2, [0.10, 0.225, 0.143]);
      bb.add(G3D.prim.box(0.10, 0.085, 0.032), C.vest2, [-0.10, 0.225, 0.143]);
      bb.add(G3D.prim.box(0.105, 0.02, 0.036), 0x575c37, [0.10, 0.262, 0.146]);
      bb.add(G3D.prim.box(0.105, 0.02, 0.036), 0x575c37, [-0.10, 0.262, 0.146]);
      bb.add(G3D.prim.sph(0.018, 6, 4), 0xf0c965, [0, 0.335, 0.142]);
      bb.add(G3D.prim.sph(0.018, 6, 4), 0xf0c965, [0, 0.275, 0.142]);
      bb.add(G3D.prim.sph(0.018, 6, 4), 0xf0c965, [0, 0.215, 0.142]);
      bb.add(G3D.prim.box(0.36, 0.032, 0.075), C.vest2, [0, 0.13, 0.06]);
      bb.add(G3D.prim.box(0.07, 0.05, 0.03), 0xf0c965, [0, 0.13, 0.12]);
    } else if (look.vest === "overall") {
      /* v203f 工装背带裤：背带（前后）+ 胸兜 + 铜扣 + 侧工具环 + 腰带 */
      bb.add(G3D.prim.box(0.32, 0.26, 0.05), C.vest, [0, 0.27, -0.125]);
      bb.add(G3D.prim.box(0.24, 0.19, 0.045), C.vest, [0, 0.275, 0.126]);
      bb.add(G3D.prim.box(0.10, 0.075, 0.03), C.vest2, [0, 0.262, 0.152]);
      bb.add(G3D.prim.box(0.06, 0.018, 0.034), 0xf0c965, [0, 0.292, 0.154]);
      bb.add(G3D.prim.box(0.048, 0.26, 0.034), C.vest, [0.095, 0.355, 0.128]);
      bb.add(G3D.prim.box(0.048, 0.26, 0.034), C.vest, [-0.095, 0.355, 0.128]);
      bb.add(G3D.prim.box(0.048, 0.26, 0.034), C.vest, [0.095, 0.355, -0.13]);
      bb.add(G3D.prim.box(0.048, 0.26, 0.034), C.vest, [-0.095, 0.355, -0.13]);
      bb.add(G3D.prim.box(0.06, 0.06, 0.034), C.vest2, [0.095, 0.405, 0.132]);
      bb.add(G3D.prim.box(0.06, 0.06, 0.034), C.vest2, [-0.095, 0.405, 0.132]);
      bb.add(G3D.prim.sph(0.022, 6, 4), 0xf0c965, [0.095, 0.398, 0.146]);
      bb.add(G3D.prim.sph(0.022, 6, 4), 0xf0c965, [-0.095, 0.398, 0.146]);
      bb.add(G3D.prim.sph(0.02, 6, 4), 0xf0c965, [0.095, 0.26, 0.14]);
      bb.add(G3D.prim.sph(0.02, 6, 4), 0xf0c965, [-0.095, 0.26, 0.14]);
      bb.add(G3D.prim.box(0.045, 0.09, 0.03), 0x8a6a45, [0.16, 0.19, 0.05]);
      bb.add(G3D.prim.box(0.36, 0.032, 0.285), C.vest2, [0, 0.155, 0]);
    }
    if (look.backpack === "brown") {
      /* v203f 棕帆布包：包体 + 翻盖 + 铜扣 + 侧袋 + 肩带 + 包顶米/卡其卷垫（不再蓝圈尾巴） */
      bb.add(G3D.prim.sph(1, 9, 7), C.pack, [0, 0.27, -0.178], null, [0.13, 0.155, 0.070]);
      bb.add(G3D.prim.box(0.20, 0.085, 0.03), C.pack2, [0, 0.325, -0.243]);
      bb.add(G3D.prim.box(0.06, 0.028, 0.02), 0xc9a45a, [0, 0.30, -0.262]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [0.135, 0.225, -0.175], null, [0.038, 0.06, 0.045]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [-0.135, 0.225, -0.175], null, [0.038, 0.06, 0.045]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), C.pack2, [0.10, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), C.pack2, [-0.10, 0.30, 0.108]);
      /* v203f：包顶米/卡其卷垫（横放贴顶，不翘成蓝圈尾巴） */
      bb.add(G3D.prim.cyl(0.052, 0.052, 0.235, 10), 0xd9c49a, [0, 0.452, -0.18], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.055, 0.055, 0.02, 10), 0x6b4f33, [0.068, 0.452, -0.18], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.055, 0.055, 0.02, 10), 0x6b4f33, [-0.068, 0.452, -0.18], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.055, 0.055, 0.02, 10), 0x8a6f4c, [0, 0.452, -0.18], [0, 0, Math.PI / 2]);
    } else if (look.backpack === "gather") {
      /* v203f 大采集包：更大包体 + 翻盖 + 顶卷垫 + 双侧袋 + 水壶 + 橙色补丁 + 下袋 */
      bb.add(G3D.prim.sph(1, 9, 7), C.pack, [0, 0.275, -0.19], null, [0.155, 0.185, 0.085]);
      bb.add(G3D.prim.box(0.25, 0.10, 0.03), C.pack2, [0, 0.335, -0.268]);
      bb.add(G3D.prim.box(0.07, 0.03, 0.02), 0xc9a45a, [0, 0.308, -0.286]);
      bb.add(G3D.prim.cyl(0.04, 0.04, 0.255, 8), 0xc9a46e, [0, 0.47, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.043, 0.043, 0.02, 8), 0x5d7038, [0.075, 0.47, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.043, 0.043, 0.02, 8), 0x5d7038, [-0.075, 0.47, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [0.17, 0.20, -0.175], null, [0.055, 0.08, 0.05]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [-0.17, 0.20, -0.175], null, [0.055, 0.08, 0.05]);
      bb.add(G3D.prim.sph(1, 7, 5), C.pack2, [0.19, 0.245, -0.19], null, [0.04, 0.075, 0.04]);
      bb.add(G3D.prim.cyl(0.036, 0.038, 0.16, 8), 0x7b8f9a, [-0.205, 0.235, -0.18]);
      bb.add(G3D.prim.cyl(0.022, 0.026, 0.045, 8), 0x4a5a62, [-0.205, 0.325, -0.18]);
      bb.add(G3D.prim.cyl(0.040, 0.040, 0.018, 8), 0xe8dcc2, [-0.205, 0.29, -0.18]);
      bb.add(G3D.prim.box(0.075, 0.045, 0.02), 0xe8782f, [-0.09, 0.165, -0.225]);
      bb.add(G3D.prim.box(0.10, 0.10, 0.04), C.pack2, [0, 0.24, -0.272]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), 0x5d7038, [0.105, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), 0x5d7038, [-0.105, 0.30, 0.108]);
    } else if (look.backpack === "lamp") {
      /* v203f 墨绿夜灯包：包体 + 翻盖 + 顶卷垫 + 侧挂小夜灯（灯罩/暖芯/提杆/底盖）+ 暖光点 */
      bb.add(G3D.prim.sph(1, 9, 7), 0x375442, [0, 0.275, -0.188], null, [0.148, 0.178, 0.082]);
      bb.add(G3D.prim.box(0.24, 0.095, 0.03), 0x2a4033, [0, 0.33, -0.262]);
      bb.add(G3D.prim.box(0.066, 0.028, 0.02), 0xc9a45a, [0, 0.303, -0.280]);
      bb.add(G3D.prim.cyl(0.04, 0.04, 0.24, 8), 0x4f6a52, [0, 0.452, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.043, 0.043, 0.02, 8), 0x2a4033, [0.07, 0.452, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.043, 0.043, 0.02, 8), 0x2a4033, [-0.07, 0.452, -0.185], [0, 0, Math.PI / 2]);
      bb.add(G3D.prim.cyl(0.012, 0.012, 0.075, 6), 0x8a7a55, [0.125, 0.30, -0.235], [0, 0, 0.30]);
      bb.add(G3D.prim.cyl(0.034, 0.04, 0.026, 8), 0x3a3a32, [0.152, 0.262, -0.262], [0, 0, 0.12]);
      bb.add(G3D.prim.cyl(0.042, 0.036, 0.03, 8), 0x4a4a40, [0.16, 0.232, -0.268], [0, 0, 0.12]);
      bb.add(G3D.prim.sph(0.062, 8, 6), C.packLamp, [0.162, 0.185, -0.272]);
      bb.add(G3D.prim.sph(0.032, 6, 5), 0xfff6c8, [0.162, 0.18, -0.328]);
      bb.add(G3D.prim.cyl(0.04, 0.045, 0.02, 8), 0x3a3a32, [0.16, 0.148, -0.272], [0, 0, 0.12]);
      bb.add(G3D.prim.sph(0.026, 6, 4), 0xffe08a, [-0.10, 0.20, -0.245]);
      bb.add(G3D.prim.sph(0.022, 6, 4), 0xffe08a, [-0.13, 0.30, -0.24]);
      bb.add(G3D.prim.sph(0.03, 6, 4), 0xffe08a, [0.105, 0.465, -0.24]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), 0x2a4033, [0.10, 0.30, 0.108]);
      bb.add(G3D.prim.box(0.034, 0.27, 0.03), 0x2a4033, [-0.10, 0.30, 0.108]);
    }
    /* v198 半写实 B：腰带+指南针+工具袋（随躯干同批，不增 draw call） */
    bb.add(G3D.prim.box(0.36, 0.045, 0.285), 0x6b4a2f, [0, 0.128, 0]);
    bb.add(G3D.prim.box(0.065, 0.052, 0.035), 0xc9a45a, [0, 0.128, 0.148]);
    bb.add(G3D.prim.cyl(0.046, 0.046, 0.022, 12), 0xc9a45a, [0.105, 0.125, 0.148], [Math.PI / 2, 0, 0]);
    bb.add(G3D.prim.cyl(0.036, 0.036, 0.026, 12), 0xe6dcc4, [0.105, 0.125, 0.151], [Math.PI / 2, 0, 0]);
    bb.add(G3D.prim.box(0.11, 0.115, 0.065), 0x7b5a3a, [-0.155, 0.075, 0.075]);
    bb.add(G3D.prim.box(0.115, 0.035, 0.07), 0x5d432b, [-0.155, 0.118, 0.078]);
    /* v203f：护目镜从下巴移到领口/胸前挂（颈带绕颈 + 领下双镜片 + 高光，不再像小胡子） */
    bb.add(G3D.prim.torus(0.10, 0.011, 5, 16), 0x4a3a2a, [0, 0.462, 0.012], [Math.PI / 2, 0, 0]);
    bb.add(G3D.prim.box(0.026, 0.10, 0.02), 0x4a3a2a, [0.076, 0.415, 0.134], [0.28, 0, 0]);
    bb.add(G3D.prim.box(0.026, 0.10, 0.02), 0x4a3a2a, [-0.076, 0.415, 0.134], [0.28, 0, 0]);
    bb.add(G3D.prim.box(0.10, 0.022, 0.02), 0x4a3a2a, [0, 0.352, 0.162]);
    bb.add(G3D.prim.torus(0.042, 0.012, 5, 12), 0xcaa45a, [0.06, 0.325, 0.166], [0, 0, 0]);
    bb.add(G3D.prim.torus(0.042, 0.012, 5, 12), 0xcaa45a, [-0.06, 0.325, 0.166], [0, 0, 0]);
    bb.add(G3D.prim.cyl(0.034, 0.034, 0.016, 10), 0x6a8a8c, [0.06, 0.325, 0.168], [Math.PI / 2, 0, 0]);
    bb.add(G3D.prim.cyl(0.034, 0.034, 0.016, 10), 0x6a8a8c, [-0.06, 0.325, 0.168], [Math.PI / 2, 0, 0]);
    bb.add(G3D.prim.sph(0.009, 6, 4), 0xdff4f6, [0.048, 0.336, 0.177]);
    bb.add(G3D.prim.sph(0.009, 6, 4), 0xdff6f8, [-0.072, 0.336, 0.177]);
    bb.add(G3D.prim.box(0.085, 0.065, 0.022), 0xcaa45a, [-0.155, 0.30, 0.12]);   /* 侧袋工具扣/铜标 */
    if (look.scarf !== "none") {
      /* v203f 围巾：颈圈 + 侧后结 + 胸前静态短垂片（带条纹/图腾）+ 动态长垂片在 scarfTail 组 */
      bb.add(G3D.prim.cyl(0.136, 0.152, 0.075, 12), C.scarf, [0, 0.445, 0]);
      bb.add(G3D.prim.sph(0.05, 7, 5), C.scarf, [0.105, 0.435, -0.075]);
      bb.add(G3D.prim.box(0.082, 0.14, 0.03), C.scarf, [-0.082, 0.375, 0.160], [0.06, 0, -0.06]);
      bb.add(G3D.prim.box(0.066, 0.028, 0.034), C.scarf2, [-0.080, 0.312, 0.165], [0.06, 0, -0.06]);
      if (look.scarf === "lakeside") {
        bb.add(G3D.prim.cyl(0.144, 0.158, 0.022, 12), C.scarf2, [0, 0.482, 0]);
        bb.add(G3D.prim.sph(0.032, 6, 4), C.scarf2, [0.102, 0.472, -0.078]);
        bb.add(G3D.prim.box(0.074, 0.018, 0.034), C.scarf2, [-0.083, 0.402, 0.162], [0.06, 0, -0.06]);
        bb.add(G3D.prim.box(0.074, 0.018, 0.034), C.scarf2, [-0.081, 0.352, 0.163], [0.06, 0, -0.06]);
        bb.add(G3D.prim.sph(0.026, 6, 4), 0x9fe0d6, [-0.08, 0.377, 0.178]);
      } else if (look.scarf === "sky") {
        bb.add(G3D.prim.cyl(0.142, 0.156, 0.02, 12), C.scarf2, [0, 0.478, 0]);
        bb.add(G3D.prim.sph(0.028, 7, 5), 0xf2fbff, [-0.08, 0.385, 0.178]);
        bb.add(G3D.prim.sph(0.019, 6, 4), 0xf2fbff, [-0.05, 0.382, 0.174]);
        bb.add(G3D.prim.sph(0.019, 6, 4), 0xf2fbff, [-0.11, 0.382, 0.174]);
        bb.add(G3D.prim.box(0.07, 0.016, 0.03), C.scarf2, [-0.082, 0.345, 0.164], [0.06, 0, -0.06]);
      } else {
        bb.add(G3D.prim.sph(0.026, 6, 4), C.scarf2, [-0.08, 0.368, 0.176]);
        bb.add(G3D.prim.box(0.07, 0.018, 0.032), C.scarf2, [-0.083, 0.408, 0.162], [0.06, 0, -0.06]);
        bb.add(G3D.prim.box(0.07, 0.018, 0.032), C.scarf2, [-0.081, 0.35, 0.164], [0.06, 0, -0.06]);
      }
    }
    body.add(partMesh(bb));
    /* v203f 围巾垂片（随奔跑摆动，挂在身体前侧 z>0，摆动时不穿胸）：橙=条纹+流苏 / 天青=菱形图腾+流苏 / 湖畔=浪纹+流苏 */
    var scarfTail1 = new T.Group(); scarfTail1.position.set(0.158, 0.438, 0.058);
    var scarfTail2 = new T.Group(); scarfTail2.position.set(-0.152, 0.438, 0.062); scarfTail2.rotation.z = -0.25; scarfTail2.rotation.y = -0.22;
    if (look.scarf !== "none") {
      var sb1 = NB();
      sb1.add(G3D.prim.box(0.075, 0.25, 0.034), C.scarf, [0, -0.125, 0.0]);
      if (look.scarf === "lakeside") {
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.05, 0.0]);
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.12, 0.0]);
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.19, 0.0]);
        sb1.add(G3D.prim.sph(0.03, 6, 4), 0x9fe0d6, [0, -0.155, 0.024]);
      } else if (look.scarf === "sky") {
        sb1.add(G3D.prim.box(0.079, 0.02, 0.038), C.scarf2, [0, -0.06, 0.0]);
        sb1.add(G3D.prim.sph(0.03, 6, 4), 0xf2fbff, [0, -0.17, 0.024]);                 /* 菱形图腾 */
        sb1.add(G3D.prim.oct(0.034), 0xf2fbff, [0, -0.17, 0.022], [0, 0, Math.PI / 4]);
        sb1.add(G3D.prim.box(0.079, 0.018, 0.038), C.scarf2, [0, -0.23, 0.0]);
      } else {
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.055, 0.0]);
        sb1.add(G3D.prim.box(0.079, 0.022, 0.038), C.scarf2, [0, -0.175, 0.0]);
        sb1.add(G3D.prim.sph(0.026, 6, 4), C.scarf2, [0, -0.115, 0.022]);
      }
      /* 末端流苏（3 根） */
      sb1.add(G3D.prim.box(0.016, 0.055, 0.028), C.scarf2, [-0.026, -0.275, 0.0]);
      sb1.add(G3D.prim.box(0.016, 0.06, 0.028), C.scarf2, [0, -0.278, 0.0]);
      sb1.add(G3D.prim.box(0.016, 0.05, 0.028), C.scarf2, [0.026, -0.272, 0.0]);
      scarfTail1.add(partMesh(sb1));
      var sb2 = NB();
      sb2.add(G3D.prim.box(0.062, 0.19, 0.03), C.scarf, [0, -0.095, 0.0]);
      sb2.add(G3D.prim.box(0.065, 0.02, 0.034), C.scarf2, [0, -0.05, 0.0]);
      sb2.add(G3D.prim.box(0.065, 0.02, 0.034), C.scarf2, [0, -0.14, 0.0]);
      sb2.add(G3D.prim.box(0.014, 0.045, 0.026), C.scarf2, [-0.02, -0.205, 0.0]);
      sb2.add(G3D.prim.box(0.014, 0.05, 0.026), C.scarf2, [0.0, -0.208, 0.0]);
      sb2.add(G3D.prim.box(0.014, 0.042, 0.026), C.scarf2, [0.02, -0.203, 0.0]);
      scarfTail2.add(partMesh(sb2));
    }
    body.add(scarfTail1); body.add(scarfTail2);
    /* v203f 披风（后移到背包之后，宽一点；4 款主片/领/纹样明显不同；独立 1 个 mesh 挂在背后，轻微摆动） */
    var cape = null;
    if (look.cape) {
      cape = new T.Group(); cape.position.set(0, 0.40, -0.235);
      var cb = NB();
      if (look.cape === "light") {
        /* 轻便披风：短款到腰 + 领扣 + 浅色滚边 + 小扣饰 */
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.09, -0.03], null, [0.195, 0.155, 0.030]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.215, -0.05], null, [0.215, 0.085, 0.028]);
        cb.add(G3D.prim.box(0.36, 0.03, 0.036), C.cape2, [0, -0.275, -0.062]);
        cb.add(G3D.prim.sph(0.032, 6, 4), C.cape2, [0.085, 0.012, -0.004]);
        cb.add(G3D.prim.sph(0.032, 6, 4), C.cape2, [-0.085, 0.012, -0.004]);
        cb.add(G3D.prim.sph(0.026, 6, 4), C.cape2, [0.10, -0.10, -0.062]);
        cb.add(G3D.prim.sph(0.022, 6, 4), C.cape2, [-0.12, -0.19, -0.076]);
      } else if (look.cape === "rain") {
        /* 雨披：长款到膝 + 后折兜帽/帽里 + 防水亮边 + 抽绳 + 雨滴 */
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.09, -0.03], null, [0.20, 0.16, 0.031]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.25, -0.052], null, [0.225, 0.15, 0.030]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.385, -0.068], null, [0.235, 0.09, 0.026]);
        cb.add(G3D.prim.sph(1, 9, 6), C.cape, [0, 0.085, -0.03], [0.18, 0, 0], [0.195, 0.10, 0.085]);
        cb.add(G3D.prim.sph(1, 9, 6), C.cape2, [0, 0.075, -0.10], [0.12, 0, 0], [0.14, 0.075, 0.05]);
        cb.add(G3D.prim.box(0.42, 0.026, 0.036), C.cape2, [0, -0.438, -0.078]);
        cb.add(G3D.prim.box(0.028, 0.30, 0.018), C.cape2, [0.07, -0.16, -0.072], [0.02, 0, 0]);
        cb.add(G3D.prim.box(0.028, 0.28, 0.018), C.cape2, [-0.07, -0.15, -0.074], [0.02, 0, 0]);
        cb.add(G3D.prim.sph(0.028, 6, 4), C.cape2, [0.072, -0.318, -0.078]);
        cb.add(G3D.prim.sph(0.028, 6, 4), C.cape2, [-0.072, -0.30, -0.080]);
        cb.add(G3D.prim.sph(0.026, 6, 4), 0xe8f6fb, [0.13, -0.18, -0.082]);
        cb.add(G3D.prim.sph(0.02, 6, 4), 0xe8f6fb, [-0.12, -0.33, -0.094]);
      } else if (look.cape === "winter") {
        /* 冬披风：大毛领（三团）+ 毛下摆 + 暖橙内衬条 + 毛球 + 厚主片 */
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.09, -0.028], null, [0.205, 0.165, 0.036]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.26, -0.052], null, [0.23, 0.155, 0.034]);
        cb.add(G3D.prim.sph(1, 9, 6), C.cape2, [0, 0.045, -0.015], null, [0.225, 0.07, 0.06]);
        cb.add(G3D.prim.sph(0.055, 7, 5), C.cape2, [0.16, 0.06, -0.01]);
        cb.add(G3D.prim.sph(0.055, 7, 5), C.cape2, [-0.16, 0.06, -0.01]);
        cb.add(G3D.prim.sph(1, 10, 6), C.cape2, [0, -0.385, -0.068], null, [0.225, 0.06, 0.042]);
        cb.add(G3D.prim.sph(0.05, 7, 5), 0xf3e4cf, [0.135, -0.39, -0.065]);
        cb.add(G3D.prim.sph(0.05, 7, 5), 0xf3e4cf, [-0.135, -0.39, -0.065]);
        cb.add(G3D.prim.box(0.06, 0.30, 0.018), C.capeWarm, [0, -0.20, -0.074], [0.02, 0, 0]);
        cb.add(G3D.prim.sph(0.036, 6, 4), C.cape2, [0, 0.10, -0.03]);
      } else {
        /* 星纹披风：长款到膝 + 大五角星徽 + 星点 + 金边 */
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.09, -0.03], null, [0.20, 0.16, 0.031]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.26, -0.054], null, [0.225, 0.155, 0.030]);
        cb.add(G3D.prim.sph(1, 10, 7), C.cape, [0, -0.385, -0.068], null, [0.23, 0.075, 0.026]);
        cb.add(G3D.prim.box(0.41, 0.024, 0.034), C.cape2, [0, -0.432, -0.078]);
        cb.add(G3D.prim.sph(0.052, 7, 5), C.cape2, [0, -0.20, -0.082]);
        for (var spi = 0; spi < 5; spi++) {
          var spa = spi * Math.PI * 2 / 5 - Math.PI / 2;
          cb.add(G3D.prim.sph(0.026, 6, 4), C.cape2, [Math.cos(spa) * 0.085, -0.20 + Math.sin(spa) * 0.085, -0.080]);
        }
        cb.add(G3D.prim.sph(0.028, 6, 4), C.cape2, [0.11, -0.07, -0.06]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [-0.12, -0.10, -0.064]);
        cb.add(G3D.prim.sph(0.024, 6, 4), C.cape2, [0.13, -0.30, -0.086]);
        cb.add(G3D.prim.sph(0.022, 6, 4), C.cape2, [-0.11, -0.34, -0.092]);
        cb.add(G3D.prim.sph(0.02, 6, 4), C.cape2, [0, -0.32, -0.10]);
        cb.add(G3D.prim.sph(0.02, 6, 4), 0xffffff, [0.05, -0.12, -0.07]);
      }
      cb.add(G3D.prim.sph(0.05, 7, 5), C.cape2, [0, 0.01, -0.01]);
      cape.add(partMesh(cb)); body.add(cape);
    }
    function makeArm(side) {
      var g = new T.Group();
      var b = NB();
      /* v203f：连续袖管（小肩帽 → 袖筒 → 袖口 → 前臂）+ 手掌 + 拇指/三指（不再两个白球） */
      b.add(G3D.prim.sph(1, 8, 6), SHIRT, [0, -0.004, 0], null, [0.050, 0.048, 0.054]);
      b.add(G3D.prim.cyl(0.042, 0.054, 0.14, 8), SHIRT, [0, -0.09, 0]);
      b.add(G3D.prim.cyl(0.048, 0.052, 0.02, 8), 0xd9ccb2, [0, -0.162, 0]);
      b.add(G3D.prim.cyl(0.034, 0.043, 0.11, 8), SKIN, [0, -0.218, 0]);
      b.add(G3D.prim.sph(0.045, 8, 6), SKIN2, [0, -0.292, 0.006]);
      b.add(G3D.prim.sph(0.018, 6, 4), SKIN2, [side * 0.038, -0.278, 0.018]);
      b.add(G3D.prim.box(0.014, 0.048, 0.022), SKIN2, [0.016, -0.338, 0.012]);
      b.add(G3D.prim.box(0.014, 0.054, 0.022), SKIN2, [0.0, -0.342, 0.014]);
      b.add(G3D.prim.box(0.014, 0.046, 0.022), SKIN2, [-0.016, -0.336, 0.012]);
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
    hb.add(G3D.prim.sph(0.022, 6, 4), BLUSH, [0.115, -0.035, 0.145], null, [1, 0.55, 0.30]);
    hb.add(G3D.prim.sph(0.022, 6, 4), BLUSH, [-0.115, -0.035, 0.145], null, [1, 0.55, 0.30]);
    hb.add(G3D.prim.box(0.05, 0.012, 0.02), 0x9a5648, [0, -0.07, 0.172]);
    hb.add(G3D.prim.sph(0.19, 12, 8), HAIR, [0, 0.05, -0.035], null, [0.98, 0.88, 0.95]);
    hb.add(G3D.prim.sph(1, 14, 8), HAIR, [0, 0.118, 0.038], null, [0.172, 0.04, 0.108]);
    /* v203f：刘海发束 + 鬓角 + 后脑发量（低模自然一点，不挡眼睛/帽檐） */
    hb.add(G3D.prim.sph(1, 7, 5), HAIR, [0.075, 0.108, 0.140], [0.25, 0, 0.25], [0.052, 0.026, 0.03]);
    hb.add(G3D.prim.sph(1, 7, 5), HAIR, [0.0, 0.114, 0.152], [0.22, 0, 0], [0.062, 0.026, 0.028]);
    hb.add(G3D.prim.sph(1, 7, 5), HAIR, [-0.075, 0.108, 0.140], [0.25, 0, -0.25], [0.052, 0.026, 0.03]);
    hb.add(G3D.prim.sph(1, 7, 5), HAIR, [0.16, 0.03, 0.012], null, [0.022, 0.05, 0.044]);
    hb.add(G3D.prim.sph(1, 7, 5), HAIR, [-0.16, 0.03, 0.012], null, [0.022, 0.05, 0.044]);
    hb.add(G3D.prim.sph(1, 9, 6), HAIR, [0, -0.015, -0.082], null, [0.14, 0.085, 0.072]);
    if (look.hat === "cream") {
      /* v203f 奶油帽：圆顶 + 小檐 + 深棕帽带 + 顶扣 + 侧结飘带 + 铜扣 + 檐边滚条 */
      hb.add(G3D.prim.cyl(0.285, 0.285, 0.032, 16), C.hat2, [0, 0.155, 0.01], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.292, 0.292, 0.014, 16), 0x9a835f, [0, 0.142, 0.012], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.172, 0.19, 0.05, 14), C.hatBand, [0, 0.188, 0]);
      hb.add(G3D.prim.cyl(0.155, 0.185, 0.15, 14), C.hat, [0, 0.275, 0]);
      hb.add(G3D.prim.sph(1, 10, 6), C.hat, [0, 0.352, 0], null, [0.15, 0.035, 0.15]);
      hb.add(G3D.prim.sph(0.028, 6, 4), C.hatBand, [0, 0.378, 0]);
      hb.add(G3D.prim.sph(0.035, 6, 4), 0xf0c965, [0.135, 0.26, 0.105]);
      hb.add(G3D.prim.sph(0.032, 6, 4), C.hatBand, [0.168, 0.2, 0.055]);
      hb.add(G3D.prim.box(0.04, 0.085, 0.022), C.hatBand, [0.178, 0.155, 0.065], [0, 0, -0.22]);
      hb.add(G3D.prim.box(0.04, 0.07, 0.022), C.hatBand, [0.192, 0.16, 0.028], [0, 0, -0.34]);
    } else if (look.hat === "sun") {
      /* v203f 遮阳帽：宽檐（下翻）+ 浅圆帽顶 + 珊瑚帽带 + 侧蝴蝶结 + 帽檐滚边 + 两侧防风垂绳/珠 */
      hb.add(G3D.prim.cyl(0.305, 0.315, 0.026, 16), C.hat, [0, 0.15, 0.015], [0.06, 0, 0], [1, 1, 1.1]);
      hb.add(G3D.prim.cyl(0.332, 0.332, 0.014, 16), 0xeadcc0, [0, 0.141, 0.017], [0.06, 0, 0], [1, 1, 1.1]);
      hb.add(G3D.prim.cyl(0.18, 0.205, 0.045, 14), C.hatBand, [0, 0.18, 0]);
      hb.add(G3D.prim.cyl(0.16, 0.185, 0.115, 14), C.hat, [0, 0.25, 0]);
      hb.add(G3D.prim.sph(1, 10, 6), C.hat, [0, 0.31, 0], null, [0.15, 0.035, 0.15]);
      hb.add(G3D.prim.sph(0.022, 6, 4), C.hatBand, [0, 0.332, 0]);
      hb.add(G3D.prim.sph(0.04, 6, 4), C.hatBand, [0.165, 0.195, 0.05]);
      hb.add(G3D.prim.sph(0.036, 6, 4), C.hatBand, [0.185, 0.202, 0.03]);
      hb.add(G3D.prim.box(0.05, 0.085, 0.024), C.hatBand, [0.19, 0.15, 0.01], [0, 0, -0.3]);
      hb.add(G3D.prim.cyl(0.008, 0.008, 0.14, 5), 0xc8b084, [0.263, 0.06, 0.03], [0, 0, 0.06]);
      hb.add(G3D.prim.cyl(0.008, 0.008, 0.14, 5), 0xc8b084, [-0.263, 0.06, 0.03], [0, 0, -0.06]);
      hb.add(G3D.prim.sph(0.02, 6, 4), 0xead9b4, [0.267, -0.012, 0.03]);
      hb.add(G3D.prim.sph(0.02, 6, 4), 0xead9b4, [-0.267, -0.012, 0.03]);
    } else if (look.hat === "snow") {
      /* v203f 防风雪帽：圆顶毛帽 + 厚毛边一圈 + 护耳片（毛尖）+ 大绒球 + 针织罗纹 + 侧系带 */
      hb.add(G3D.prim.sph(1, 12, 9), C.hat, [0, 0.19, -0.005], null, [0.205, 0.155, 0.195]);
      hb.add(G3D.prim.cyl(0.205, 0.21, 0.055, 14), C.hatBand, [0, 0.125, 0], [0.08, 0, 0]);
      hb.add(G3D.prim.torus(0.196, 0.042, 6, 16), 0xf7efe2, [0, 0.128, -0.003], [Math.PI / 2 + 0.08, 0, 0]);
      hb.add(G3D.prim.sph(1, 8, 6), C.hat, [0.185, 0.045, -0.01], null, [0.058, 0.125, 0.088]);
      hb.add(G3D.prim.sph(1, 8, 6), C.hat, [-0.185, 0.045, -0.01], null, [0.058, 0.125, 0.088]);
      hb.add(G3D.prim.sph(0.036, 6, 4), 0xf7efe2, [0.188, -0.036, -0.008]);
      hb.add(G3D.prim.sph(0.036, 6, 4), 0xf7efe2, [-0.188, -0.036, -0.008]);
      hb.add(G3D.prim.sph(0.066, 8, 6), 0xf7efe2, [0, 0.35, -0.01]);
      hb.add(G3D.prim.sph(0.03, 6, 4), 0xffffff, [0.022, 0.372, 0.022]);
      hb.add(G3D.prim.torus(0.17, 0.012, 4, 14), 0xb6cbd4, [0, 0.24, -0.004], [Math.PI / 2, 0, 0]);
      hb.add(G3D.prim.torus(0.135, 0.011, 4, 14), 0xb6cbd4, [0, 0.29, -0.004], [Math.PI / 2, 0, 0]);
      hb.add(G3D.prim.sph(0.04, 6, 4), 0x7fa6b8, [0, 0.19, 0.165]);
      hb.add(G3D.prim.sph(0.024, 6, 4), 0x7fa6b8, [0.16, 0.07, 0.1]);
      hb.add(G3D.prim.sph(0.024, 6, 4), 0x7fa6b8, [-0.16, 0.07, 0.1]);
    } else if (look.hat === "lamp") {
      /* v203f 矿灯帽：硬檐圆帽 + 帽带 + 帽前矿灯（灯罩/反光碗/暖黄镜片/高光）+ 侧电池盒与导线 + 顶钩 */
      hb.add(G3D.prim.cyl(0.285, 0.285, 0.03, 16), C.hat2, [0, 0.155, 0.01], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.292, 0.292, 0.014, 16), 0x9a835f, [0, 0.142, 0.012], null, [1, 1, 1.06]);
      hb.add(G3D.prim.cyl(0.158, 0.185, 0.14, 14), C.hat, [0, 0.27, 0]);
      hb.add(G3D.prim.cyl(0.166, 0.186, 0.042, 14), C.hatBand, [0, 0.202, 0]);
      hb.add(G3D.prim.box(0.12, 0.04, 0.03), 0x4a4a40, [0, 0.262, 0.168]);           /* 灯座 */
      hb.add(G3D.prim.cyl(0.048, 0.052, 0.06, 10), 0x4a4a40, [0, 0.262, 0.2], [Math.PI / 2, 0, 0]);
      hb.add(G3D.prim.torus(0.044, 0.012, 5, 14), 0xc9a45a, [0, 0.262, 0.228], [0, 0, 0]);
      hb.add(G3D.prim.cyl(0.038, 0.038, 0.02, 10), 0xfff2b8, [0, 0.262, 0.232], [Math.PI / 2, 0, 0]);
      hb.add(G3D.prim.sph(0.014, 6, 4), 0xffffff, [0.016, 0.274, 0.243]);
      hb.add(G3D.prim.box(0.05, 0.07, 0.05), 0x4a4a40, [0.148, 0.272, 0.02]);          /* 侧电池盒 */
      hb.add(G3D.prim.box(0.054, 0.022, 0.054), 0xc9a45a, [0.148, 0.305, 0.02]);
      hb.add(G3D.prim.cyl(0.01, 0.01, 0.13, 5), 0x3a3a32, [0.105, 0.28, 0.11], [0.3, 0, 1.05]); /* 导线 */
      hb.add(G3D.prim.torus(0.05, 0.012, 5, 12), 0xc9a45a, [0, 0.345, -0.005], [Math.PI / 2, 0, 0]); /* 顶提环 */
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
      eyeParts.push({ g: G3D.prim.sph(0.024, 8, 6), c: EYE, p: [es * 0.066, 0.032, 0.160] });
      eyeParts.push({ g: G3D.prim.sph(0.0072, 6, 5), c: WHITE, p: [es * 0.066 - 0.008, 0.042, 0.182] });
      eyeParts.push({ g: G3D.prim.sph(0.0038, 5, 4), c: WHITE, p: [es * 0.066 - 0.001, 0.032, 0.184] });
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
        /* v203f 风羽：只留肩侧两对羽翼（不挡背包/卷垫）+ 小风环降到腰后/臀下 → 背包、披风、风环三层不堆叠 */
        for (var wi = -1; wi <= 1; wi += 2) {
          kb.add(G3D.prim.sph(1, 8, 5), C.skill, [wi * 0.225, 0.405, -0.115], [0, wi * 0.25, wi * -0.72], [0.052, 0.135, 0.028]);
          kb.add(G3D.prim.sph(1, 8, 5), C.skill2, [wi * 0.27, 0.36, -0.13], [0, wi * 0.3, wi * -0.95], [0.044, 0.12, 0.026]);
          kb.add(G3D.prim.sph(1, 7, 5), C.skill2, [wi * 0.24, 0.47, -0.09], [0, wi * 0.2, wi * -0.5], [0.036, 0.085, 0.024]);
        }
        kb.add(G3D.prim.torus(0.115, 0.014, 5, 16), C.skill2, [0, 0.052, -0.21], [0.16, 0, 0]);
        kb.add(G3D.prim.sph(0.028, 6, 4), C.skill2, [0.135, 0.08, -0.19]);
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
    /* v201c：在保持总 local 高≈1.3、HUMAN_SCALE 不变前提下重排约 5.5–6 头身童体：腿加长（髋 0.52）、躯干自然、头缩小上移、手臂略长；配件随 body/head 对位。
       sandbox.humanHipBase 动态读取 legL.position.y，故站立/骑乘挂载会自动用新髋高 0.52。 */
    /* v203：约 5.5 头身（头高≈0.27、总 local 高≈1.5）：髋 0.56、腿 1.333×、头 0.70 上移、手臂略长；脚仍落 y=0；配件随 body/head 对位。
       需后端同步：height 1.5 / worldHeight 1.8（HUMAN_SCALE 1.2 不变）；rideSc 仍可 1.65/1.75，humanHipBase 动态读 0.56。 */
    var HIP_NEW = 0.56, LEG_STRETCH = HIP_NEW / HIP; /* 0.56/0.42≈1.333 */
    legL.scale.set(0.96, LEG_STRETCH, 0.96); legR.scale.set(0.96, LEG_STRETCH, 0.96);
    legL.position.set(0.10, HIP_NEW, 0); legR.position.set(-0.10, HIP_NEW, 0);
    body.position.set(0, HIP_NEW, 0);
    body.scale.set(1.04, 1.07, 1.02);
    head.scale.setScalar(0.70); head.position.set(0, 0.58, 0);
    armL.scale.set(0.92, 1.08, 0.92); armR.scale.set(0.92, 1.08, 0.92);
    armL.position.set(0.235, 0.45, 0); armR.position.set(-0.235, 0.45, 0);
    root.userData = { rig: { rig: rig, body: body, head: head, armL: armL, armR: armR, legL: legL, legR: legR, scarfTail1: scarfTail1, scarfTail2: scarfTail2, cape: cape, skillMesh: skillMesh, look: look }, height: 1.5, renderScale: 1.2, worldHeight: 1.8, clay: true, look: look };
    markNoCull(root);
    return root;
  };

  G3D.dino = function (plan, opts) {
    opts = opts || {};
    var pal = opts.pal || (opts.clay ? clayPaletteFor(plan, opts.seed, opts.hue) : realPaletteFor(plan, opts.seed, opts.hue));
    var s = opts.scale || 1;
    var stage = Math.max(0, Math.min(4, opts.stage == null ? 2 : (opts.stage | 0)));
    var sp = speciesInfo(opts.seed);
    if (stage === 0) return markNoCull(buildEgg(plan, opts, pal, s, sp));
    /* v194：旧 3D 幼年/机甲/究极默认隐藏（回退成年 stage2 写实/旧低模），不误伤蛋与成年玩法；REAL_STAGE3D=true 可回滚 */
    if (!opts.clay && !REAL_STAGE3D && stage !== 2) {
      opts = Object.assign({}, opts, { stage: 2, _stage3dHidden: stage });
      stage = 2;
    }
    if (opts.clay && stage >= 1 && stage <= 4) {
      var mythSid0 = clayBSpecies(opts.seed);
      if (mythSid0 === "qinglong" || mythSid0 === "zhuque" || mythSid0 === "xuanwu" || mythSid0 === "baihu") return markNoCull(buildClayMyth(plan, opts, pal, s, sp, mythSid0, stage));
    }
    /* v193：写实无齿翼龙（Gobkit 翼龙 GLB 为卡通橙黄大眼、无长冠/长喙/展开翼膜，不对版；写实模式改用程序化写实翼龙，保留拍翼/收腿飞行） */
    if (!opts.clay && plan === "pter" && stage === 2) return markNoCull(buildRealPterosaur(plan, opts, pal, s, sp));
    /* v194：成年霸王龙（plan=ther + 物种 tyranno）玩家坐骑/已驯服跟随走 AnimalAnimator 真高模；独立 loader，失败回退旧 GLB */
    if (!opts.clay && stage === 2 && HERO_TREX_ENABLED && opts.heroModel && !opts._heroBase && plan === "ther" && (opts.heroTyranno === true || opts.heroTyranno == null && clayBSpecies(opts.seed) === "tyranno") && canUseModels()) {
      var heroBaseOpts = Object.assign({}, opts, { heroModel: false, _heroBase: true, model: false });
      var heroRoot = G3D.dino(plan, heroBaseOpts);
      var fallbackHero = function () {
        if (!heroRoot || (heroRoot.userData && heroRoot.userData._disposed)) return;
        if (heroRoot.userData && heroRoot.userData.rigged && heroRoot.userData.rigged.mixer) return;
        try { queueModelUpgrade(heroRoot, plan, heroBaseOpts, pal); } catch (eFb) {}
      };
      if (heroTrexTpl) {
        try { makeHeroTrexRig(heroRoot, heroTrexTpl, opts); } catch (eHero0) { fallbackHero(); }
      } else {
        loadHeroTrexModel().then(function (gltf) {
          if (!heroRoot || (heroRoot.userData && heroRoot.userData._disposed)) return;
          try { makeHeroTrexRig(heroRoot, gltf, opts); } catch (eHero1) { fallbackHero(); }
        }).catch(function () { fallbackHero(); });
      }
      return heroRoot;
    }
    /* v196：成年三角龙（speciesId=tricera）玩家坐骑/已驯养/近距野生走 Grab3D 减面高模；专用 loader/自动蒙皮/程序步态，失败回退旧 GLB */
    if (!opts.clay && stage === 2 && HERO_TRICERA_ENABLED && opts.heroModel && !opts._heroBase && plan === "cera" && (opts.heroTricera === true || (opts.heroTricera == null && String(opts.seed || "") === "tricera")) && canUseModels()) {
      var tcBaseOpts = Object.assign({}, opts, { heroModel: false, _heroBase: true, model: false });
      var tcRoot = G3D.dino(plan, tcBaseOpts);
      var tcFallback = function () {
        if (!tcRoot || (tcRoot.userData && tcRoot.userData._disposed)) return;
        if (tcRoot.userData && tcRoot.userData.rigged && tcRoot.userData.rigged.heroTricera) return;
        try { queueModelUpgrade(tcRoot, plan, tcBaseOpts, pal); } catch (eTf) {}
      };
      if (heroTriceraTpl) {
        try { makeHeroTriceraRig(tcRoot, heroTriceraTpl, opts); } catch (eTc0) { tcFallback(); }
      } else {
        loadHeroTriceraModel().then(function (gltf) {
          if (!tcRoot || (tcRoot.userData && tcRoot.userData._disposed)) return;
          try { makeHeroTriceraRig(tcRoot, gltf, opts); } catch (eTc1) { tcFallback(); }
        }).catch(function () { tcFallback(); });
      }
      return tcRoot;
    }
    /* v197：成年剑龙（speciesId=stego）玩家坐骑/已驯养/近距野生走 Grab3D 降饱和高模；专用 loader/自动蒙皮（背板+尾刺刚性）/程序步态，失败回退旧 GLB */
    if (!opts.clay && stage === 2 && HERO_STEGO_ENABLED && opts.heroModel && !opts._heroBase && plan === "steg" && (opts.heroStego === true || (opts.heroStego == null && String(opts.seed || "") === "stego")) && canUseModels()) {
      var stBaseOpts = Object.assign({}, opts, { heroModel: false, _heroBase: true, model: false });
      var stRoot = G3D.dino(plan, stBaseOpts);
      var stFallback = function () {
        if (!stRoot || (stRoot.userData && stRoot.userData._disposed)) return;
        if (stRoot.userData && stRoot.userData.rigged && stRoot.userData.rigged.heroStego) return;
        try { queueModelUpgrade(stRoot, plan, stBaseOpts, pal); } catch (eSf) {}
      };
      if (heroStegoTpl) {
        try { makeHeroStegoRig(stRoot, heroStegoTpl, opts); } catch (eSt0) { stFallback(); }
      } else {
        loadHeroStegoModel().then(function (gltf) {
          if (!stRoot || (stRoot.userData && stRoot.userData._disposed)) return;
          try { makeHeroStegoRig(stRoot, gltf, opts); } catch (eSt1) { stFallback(); }
        }).catch(function () { stFallback(); });
      }
      return stRoot;
    }
    if (stage === 1) return markNoCull(opts.clay ? buildJuvenile(plan, opts, pal, s, sp) : (plan === "pter" ? buildRealPterosaur(plan, Object.assign({}, opts, { _baby: true }), pal, s, sp) : buildRealBaby(plan, opts, pal, s, sp)));
    if (stage === 3) return markNoCull(opts.clay ? buildClayMecha(plan, opts, pal, s, sp) : buildRealMecha(plan, opts, pal, s, sp));
    if (stage === 4) return markNoCull(opts.clay ? buildClayUltimate(plan, opts, pal, s, sp) : (plan === "pter" ? buildRealPterosaur(plan, Object.assign({}, opts, { _ultimate: true }), pal, s, sp) : buildRealUltimate(plan, opts, pal, s, sp)));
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
    var clayProcOnly = opts.clay && (plan === "anky" || clayProcBase === "baryonyx" || clayProcBase === "dilopho" || clayProcBase === "tuojiang" || clayProcBase === "pachy" || clayProcBase === "proto" || clayProcBase === "tricera" || clayProcBase === "stego" || clayProcBase === "raptor" || clayProcBase === "pterodactyl" || clayProcBase === "tyranno" || clayProcBase === "pteranodon" || clayProcBase === "qinglong" || clayProcBase === "zhuque" || clayProcBase === "xuanwu" || clayProcBase === "baihu");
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

  /* ---------- v192：神兽四象黏土体（青龙/朱雀/玄武/白虎 × 幼/真/神/至；哑光黏土、大圆眼双高光、圆钝牙爪、无吓人元素） ---------- */
  function mythRotOff(rot, dx, dy, dz) {
    var v = new T.Vector3(dx, dy, dz).applyEuler(new T.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    return [v.x, v.y, v.z];
  }
  function mythEye(eyeParts, es, ex, ey, ez, r, blushC) {
    var kr = r / 0.095;
    eyeParts.push({ g: prim.sph(r, 10, 8), c: 0xffffff, p: [es * ex, ey, ez], s: [0.74, 1, 0.58] });
    eyeParts.push({ g: prim.sph(r * 0.63, 9, 7), c: 0x1a1418, p: [es * (ex - 0.005 * kr), ey - 0.005 * kr, ez + 0.045 * kr], s: [0.8, 1, 0.55] });
    eyeParts.push({ g: prim.sph(r * 0.23, 6, 5), c: 0xffffff, p: [es * (ex - 0.020 * kr), ey + 0.028 * kr, ez + 0.070 * kr] });
    eyeParts.push({ g: prim.sph(r * 0.115, 5, 4), c: 0xffffff, p: [es * (ex - 0.008 * kr), ey + 0.014 * kr, ez + 0.072 * kr] });
    if (blushC != null) eyeParts.push({ g: prim.sph(0.052 * kr, 7, 5), c: blushC, p: [es * (ex + 0.085 * kr), ey - 0.12 * kr, ez - 0.09 * kr], s: [0.8, 0.55, 0.35] });
  }
  function mythTinyEyes(parts, cx, cy, cz, half, r, blushC) {
    for (var es = -1; es <= 1; es += 2) {
      parts.push({ g: prim.sph(r, 8, 6), c: 0xffffff, p: [cx + es * half, cy, cz], s: [0.8, 1, 0.6] });
      parts.push({ g: prim.sph(r * 0.64, 8, 6), c: 0x1a1418, p: [cx + es * half * 0.98, cy - 0.005, cz + r * 0.52] });
      parts.push({ g: prim.sph(r * 0.24, 6, 5), c: 0xffffff, p: [cx + es * half - 0.012, cy + r * 0.30, cz + r * 0.82] });
      parts.push({ g: prim.sph(r * 0.12, 5, 4), c: 0xffffff, p: [cx + es * half - 0.004, cy + r * 0.14, cz + r * 0.84] });
    }
    if (blushC != null) {
      parts.push({ g: prim.sph(r * 0.5, 7, 5), c: blushC, p: [cx + half * 1.55, cy - r * 0.6, cz - r * 0.5], s: [0.8, 0.55, 0.35] });
      parts.push({ g: prim.sph(r * 0.5, 7, 5), c: blushC, p: [cx - half * 1.55, cy - r * 0.6, cz - r * 0.5], s: [0.8, 0.55, 0.35] });
    }
  }
  function mythCloud(parts, x, y, z, sc, c1, c2, goldC, rz) {
    rz = rz || 0;
    var cr = Math.cos(rz), sr = Math.sin(rz);
    function P(dx, dy) { return [x + dx * cr - dy * sr, y + dx * sr + dy * cr, z]; }
    parts.push({ g: prim.sph(1, 10, 7), c: c1, p: P(0, 0), s: [0.17 * sc, 0.13 * sc, 0.11 * sc], r: [0, 0, rz] });
    parts.push({ g: prim.sph(1, 9, 6), c: c1, p: P(-0.14 * sc, -0.02 * sc), s: [0.12 * sc, 0.10 * sc, 0.10 * sc], r: [0, 0, rz] });
    parts.push({ g: prim.sph(1, 9, 6), c: c1, p: P(0.14 * sc, -0.02 * sc), s: [0.12 * sc, 0.10 * sc, 0.10 * sc], r: [0, 0, rz] });
    parts.push({ g: prim.sph(1, 8, 5), c: c2, p: P(0.02 * sc, 0.07 * sc), s: [0.095 * sc, 0.085 * sc, 0.09 * sc], r: [0, 0, rz] });
    if (goldC != null) {
      parts.push({ g: prim.torus(0.085 * sc, 0.028 * sc, 5, 14), c: goldC, p: P(0.075 * sc, -0.005 * sc), r: [0, 0, rz] });
      parts.push({ g: prim.sph(0.032 * sc, 7, 5), c: goldC, p: P(-0.02 * sc, 0.01 * sc) });
    }
  }
  function mythFlame(parts, x, y, z, sc, c1, c2, goldC, rz) {
    rz = rz || 0; var cr = Math.cos(rz), sr = Math.sin(rz);
    function P(dx, dy, dz) { return [x + dx * cr - dy * sr, y + dx * sr + dy * cr, z + (dz || 0)]; }
    parts.push({ g: prim.sph(1, 9, 6), c: c1, p: P(0, 0, 0), s: [0.11 * sc, 0.15 * sc, 0.075 * sc], r: [0, 0, rz] });
    parts.push({ g: prim.sph(1, 9, 6), c: c1, p: P(0.055 * sc, 0.13 * sc, 0), s: [0.065 * sc, 0.14 * sc, 0.055 * sc], r: [0, 0, rz - 0.35] });
    parts.push({ g: prim.sph(1, 9, 6), c: c2, p: P(-0.065 * sc, 0.10 * sc, 0.01), s: [0.055 * sc, 0.125 * sc, 0.05 * sc], r: [0, 0, rz + 0.42] });
    if (goldC != null) parts.push({ g: prim.sph(0.042 * sc, 7, 5), c: goldC, p: P(0.01 * sc, 0.21 * sc, 0.01) });
  }
  function mythWingLobe(parts, x, y, z, len, wid, thick, rz, ry, cMain, cInner, cTip, tipR) {
    ry = ry || 0;
    parts.push({ g: prim.sph(1, 10, 7), c: cMain, p: [x, y, z], s: [len, wid, thick], r: [0, ry, rz] });
    if (cInner != null) {
      var iv = mythRotOff([0, ry, rz], len * 0.12, 0, thick * 0.38);
      parts.push({ g: prim.sph(1, 8, 5), c: cInner, p: [x + iv[0], y + iv[1], z + iv[2]], s: [len * 0.58, wid * 0.55, thick * 0.72], r: [0, ry, rz] });
    }
    if (cTip != null) {
      var tv = mythRotOff([0, ry, rz], len * 0.86, 0, 0);
      parts.push({ g: prim.sph(tipR || Math.min(wid * 0.62, 0.095), 8, 6), c: cTip, p: [x + tv[0], y + tv[1], z + tv[2]], s: [1, 1.1, 0.82] });
    }
  }
  function mythFeather(parts, x, y, z, len, wid, thick, rx, rz, cMain, cInner, cTip, tipR) {
    var rot = [rx, 0, rz];
    parts.push({ g: prim.sph(1, 10, 7), c: cMain, p: [x, y, z], s: [wid, len, thick], r: rot });
    if (cInner != null) {
      var iv = mythRotOff(rot, 0, 0, thick * 0.42);
      parts.push({ g: prim.sph(1, 8, 5), c: cInner, p: [x + iv[0], y + iv[1], z + iv[2]], s: [wid * 0.55, len * 0.72, thick * 0.7], r: rot });
    }
    if (cTip != null) {
      var tv = mythRotOff(rot, 0, len * 0.86, 0);
      parts.push({ g: prim.sph(tipR || Math.min(wid * 0.66, 0.09), 8, 6), c: cTip, p: [x + tv[0], y + tv[1], z + tv[2]], s: [1, 1.15, 0.85] });
    }
  }
  function mythChain(parts, pts, radii, cols, segN) {
    for (var i = 0; i < pts.length; i++) {
      parts.push({ g: prim.sph(radii[i], 9, 7), c: cols[i % cols.length], p: pts[i] });
      if (i < pts.length - 1) {
        addSeg(parts, pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], radii[i], radii[i + 1], cols[i % cols.length], segN || 8);
      }
    }
  }
  function mythRibbon(parts, pts, w, cols, goldC, tipStar) {
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], wi = w * (1 - i * 0.13), wj = w * (1 - (i + 1) * 0.13);
      addSeg(parts, a[0], a[1], a[2], b[0], b[1], b[2], wi, wj, cols[i % cols.length], 7);
      if (i > 0) parts.push({ g: prim.sph(1, 8, 5), c: cols[i % cols.length], p: b, s: [wj * 1.25, wj * 1.25, wj * 1.0] });
    }
    var L = pts[pts.length - 1];
    if (tipStar) clayStarParts(parts, L[0], L[1], L[2], tipStar, goldC, tipStar * 0.34);
    else parts.push({ g: prim.sph(w * 0.85, 8, 6), c: goldC, p: L });
  }
  function mythPackage(root, inner, bodyParts, armorParts, auraParts, eyeParts, headGroup, tailGroup, wings, legs, opts, plan, stage, heightBase) {
    inner.add(new T.Mesh(merge(bodyParts, { linear: true }), clayMat));
    if (armorParts && armorParts.length) inner.add(new T.Mesh(merge(armorParts, { linear: true }), clayArmorMat));
    var auraMesh = null;
    if (auraParts && auraParts.length) { auraMesh = new T.Mesh(merge(auraParts, { linear: true }), clayAuraMat); inner.add(auraMesh); }
    if (headGroup) inner.add(headGroup);
    if (tailGroup) inner.add(tailGroup);
    (wings || []).forEach(function (w) { if (w) inner.add(w); });
    (legs || []).forEach(function (l) { if (l) inner.add(l); });
    root.userData = { dino: true, inner: inner, head: headGroup, tail: tailGroup, legs: legs || [], wings: wings || [], phase: 0, stage: stage, seed: opts.seed, plan: plan, clay: true, clayMyth: true, aura: auraMesh, height: stage === 1 ? 1.15 : 1.85, renderScale: 1.2, worldHeight: (heightBase || (stage === 1 ? 1.15 : 2.0)) };
    markNoCull(root);
    return root;
  }
  function buildClayMyth(plan, opts, pal, s, sp, sid, stage) {
    if (sid === "qinglong") return buildClayMythQinglong(plan, opts, pal, s, sp, stage);
    if (sid === "zhuque") return buildClayMythZhuque(plan, opts, pal, s, sp, stage);
    if (sid === "xuanwu") return buildClayMythXuanwu(plan, opts, pal, s, sp, stage);
    if (sid === "baihu") return buildClayMythBaihu(plan, opts, pal, s, sp, stage);
    return G3D.dino(plan, Object.assign({}, opts, { stage: 2 }));
  }
  function buildClayMythZhuque(plan, opts, pal, s, sp, stage) {
    opts = opts || {};
    var baby = stage === 1;
    var P = baby ? stagePalette(pal, 1) : pal;
    var bodyC = P.body, bellyC = P.belly, accentC = P.accent, hornC = P.horn;
    var creamC = mixHex(bellyC, 0xffffff, 0.28);
    var goldC = 0xF2C35B, goldHi = 0xFFD36B, goldDeep = 0xD5A13F;
    var flameC = mixHex(0xF6A57E, bodyC, 0.25);
    var coralDeep = mixHex(bodyC, 0x7a2c2c, 0.35);
    var paleCoral = mixHex(0xFFC2A2, bodyC, 0.18), palePeach = 0xFFD9BC, paleCream = 0xFFF0D8, paleGold = 0xFFE3A8;
    var blushC = mixHex(bellyC, 0xef8f93, 0.55);
    var deepC = mixHex(bodyC, 0x5a2420, 0.42);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var bodyParts = [], armorParts = [], auraParts = [], eyeParts = [], tailAuraParts = [];
    var headGroup = new T.Group(), tailGroup = new T.Group(), wings = [], legs = [];
    var hp = [], tp = [];
    if (baby) {
      bodyParts.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.64, -0.04], s: [0.44, 0.42, 0.46] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.57, 0.19], s: [0.35, 0.33, 0.33] });
      mythFlame(bodyParts, 0, 0.74, 0.42, 0.62, flameC, paleCream, goldHi);
      mythCloud(bodyParts, 0.36, 0.30, 0.06, 0.46, paleCream, creamC, null);
      mythCloud(bodyParts, -0.34, 0.28, -0.10, 0.42, paleCream, creamC, null);
      [[0.17, 0.34, 0.04], [-0.17, 0.34, 0.04]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.cyl(0.055, 0.065, 0.16, 8), c: goldC, p: [0, -0.10, 0] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.21, 0.05], s: [0.13, 0.075, 0.17] });
        for (var tt = -1; tt <= 1; tt++) lparts.push({ g: prim.sph(0.042, 6, 5), c: goldHi, p: [tt * 0.07, -0.235, 0.17], s: [1, 0.85, 1.2] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      var bwgeo = [];
      mythWingLobe(bwgeo, 0.20, 0.10, 0, 0.22, 0.11, 0.07, 0.55, 0.05, bodyC, flameC, goldC, 0.06);
      mythWingLobe(bwgeo, 0.24, 0.00, 0, 0.20, 0.10, 0.06, 0.25, 0.08, flameC, creamC, goldHi, 0.055);
      bwgeo.push({ g: prim.sph(1, 8, 6), c: creamC, p: [0.10, 0.08, 0.02], s: [0.12, 0.09, 0.09] });
      var bwgMat = merge(bwgeo, { linear: true });
      for (var bws = -1; bws <= 1; bws += 2) {
        var bwg = new T.Group(); bwg.position.set(bws * 0.30, 0.82, -0.08);
        if (bws < 0) bwg.scale.x = -1;
        bwg.add(new T.Mesh(bwgMat, clayMat)); wings.push(bwg);
      }
      headGroup.position.set(0, 1.02, 0.20);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.0, 0], s: [0.43, 0.41, 0.41] });
      for (var bc = -1; bc <= 1; bc += 2) {
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [bc * 0.33, -0.04, 0.05], s: [0.14, 0.14, 0.12] });
        hp.push({ g: prim.sph(1, 9, 6), c: bodyC, p: [bc * 0.37, 0.05, 0.00], s: [0.07, 0.12, 0.10], r: [0, 0, bc * 0.5] });
      }
      hp.push({ g: prim.sph(1, 11, 7), c: goldC, p: [0, -0.015, 0.38], s: [0.12, 0.09, 0.16] });
      hp.push({ g: prim.sph(1, 10, 7), c: goldHi, p: [0, -0.075, 0.47], s: [0.065, 0.065, 0.09] });
      hp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [0, -0.10, 0.34], s: [0.10, 0.06, 0.14] });
      mythFeather(hp, 0, 0.36, -0.04, 0.24, 0.075, 0.05, -0.50, 0, bodyC, flameC, goldC, 0.05);
      mythFeather(hp, 0.10, 0.34, -0.05, 0.20, 0.065, 0.045, -0.55, 0.28, goldC, flameC, creamC, 0.045);
      mythFeather(hp, -0.10, 0.34, -0.05, 0.20, 0.065, 0.045, -0.55, -0.28, flameC, bodyC, goldC, 0.045);
      mythFlame(hp, 0, 0.19, 0.34, 0.55, goldHi, flameC, null);
      mythEye(eyeParts, 1, 0.22, 0.08, 0.28, 0.108, blushC);
      mythEye(eyeParts, -1, 0.22, 0.08, 0.28, 0.108, blushC);
      tailGroup.position.set(0, 0.58, -0.34);
      mythFeather(tp, 0, 0.06, -0.22, 0.24, 0.10, 0.06, -1.15, 0, bodyC, flameC, goldC, 0.055);
      mythFeather(tp, 0.11, 0.04, -0.20, 0.21, 0.085, 0.055, -1.15, 0.26, flameC, creamC, goldHi, 0.05);
      mythFeather(tp, -0.11, 0.04, -0.20, 0.21, 0.085, 0.055, -1.15, -0.26, goldC, flameC, creamC, 0.05);
      mythFlame(tp, 0, 0.04, -0.08, 0.62, flameC, paleCream, goldHi);
    } else {
      /* 真/神/至：朱雀——蓝本为圆润鸟身，羽翼+凤尾羽（眼斑）+柔焰纹，保留圆喙大眼 */
      bodyParts.push({ g: prim.sph(1, 14, 11), c: bodyC, p: [0, 1.05, -0.02], s: [0.43, 0.48, 0.45] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 1.00, 0.19], s: [0.34, 0.42, 0.31] });
      bodyParts.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0, 1.31, 0.12], s: [0.26, 0.14, 0.19] });
      bodyParts.push({ g: prim.sph(1, 9, 6), c: flameC, p: [0.17, 1.25, 0.21], s: [0.12, 0.12, 0.10] });
      bodyParts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [-0.17, 1.25, 0.21], s: [0.12, 0.12, 0.10] });
      mythChain(bodyParts, [[0, 1.32, 0.05], [0, 1.56, 0.11], [0, 1.74, 0.17]], [0.21, 0.18, 0.155], [bodyC, bodyC, bodyC], 9);
      bodyParts.push({ g: prim.sph(1, 9, 6), c: bellyC, p: [0, 1.44, 0.26], s: [0.12, 0.15, 0.10] });
      bodyParts.push({ g: prim.sph(1, 9, 6), c: bellyC, p: [0, 1.64, 0.29], s: [0.10, 0.12, 0.085] });
      /* 柔焰纹（胸口/肩） */
      mythFlame(bodyParts, 0, 1.08, 0.44, 0.85, flameC, goldHi, goldC);
      mythFlame(bodyParts, 0.30, 1.24, 0.14, 0.66, flameC, paleCream, goldHi, 0.4);
      mythFlame(bodyParts, -0.30, 1.24, 0.14, 0.66, flameC, paleCream, goldHi, -0.4);
      /* 双足 */
      [[0.17, 0.43, 0.04], [-0.17, 0.43, 0.04]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.10, 0], s: [0.115, 0.20, 0.12] });
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.22, 0.02], s: [0.085, 0.14, 0.09] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.35, 0.07], s: [0.16, 0.085, 0.21] });
        for (var tt2 = -1; tt2 <= 1; tt2++) lparts.push({ g: prim.sph(0.050, 7, 5), c: goldHi, p: [tt2 * 0.08, -0.37, 0.22], s: [1, 0.85, 1.2] });
        if (stage >= 3) {
          lparts.push({ g: prim.torus(0.095, 0.026, 5, 14), c: goldC, p: [0, -0.19, 0.02], r: [Math.PI / 2, 0, 0] });
          lparts.push({ g: prim.torus(0.10, 0.024, 5, 14), c: goldHi, p: [0, -0.30, 0.05], r: [Math.PI / 2, 0, 0] });
        }
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      /* 头 */
      headGroup.position.set(0, 1.86, 0.20);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.36, 0.34, 0.34] });
      for (var hc = -1; hc <= 1; hc += 2) {
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [hc * 0.29, -0.04, 0.06], s: [0.13, 0.14, 0.12] });
        hp.push({ g: prim.sph(1, 8, 6), c: flameC, p: [hc * 0.34, 0.05, 0.01], s: [0.06, 0.13, 0.10], r: [0, 0, hc * 0.55] });
      }
      hp.push({ g: prim.sph(1, 11, 8), c: goldC, p: [0, -0.015, 0.35], s: [0.13, 0.10, 0.18] });
      hp.push({ g: prim.sph(1, 10, 7), c: goldHi, p: [0, -0.08, 0.49], s: [0.07, 0.075, 0.09] });
      hp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [0, -0.105, 0.32], s: [0.10, 0.065, 0.14] });
      hp.push({ g: prim.sph(0.022, 6, 4), c: deepC, p: [0.055, 0.015, 0.49] });
      hp.push({ g: prim.sph(0.022, 6, 4), c: deepC, p: [-0.055, 0.015, 0.49] });
      /* 凤冠羽（5 枚） */
      mythFeather(hp, 0, 0.46, -0.10, 0.30, 0.085, 0.055, -0.55, 0, goldC, creamC, goldHi, 0.06);
      mythFeather(hp, 0.11, 0.43, -0.08, 0.27, 0.08, 0.050, -0.62, 0.26, bodyC, flameC, goldC, 0.055);
      mythFeather(hp, -0.11, 0.43, -0.08, 0.27, 0.08, 0.050, -0.62, -0.26, bodyC, flameC, goldC, 0.055);
      mythFeather(hp, 0.07, 0.37, -0.17, 0.22, 0.072, 0.045, -0.88, 0.42, flameC, creamC, goldHi, 0.05);
      mythFeather(hp, -0.07, 0.37, -0.17, 0.22, 0.072, 0.045, -0.88, -0.42, flameC, creamC, goldHi, 0.05);
      mythFlame(hp, 0, 0.20, 0.30, 0.82, goldHi, flameC, goldC);
      hp.push({ g: prim.torus(0.07, 0.024, 5, 14), c: goldC, p: [0, 0.16, 0.36] });
      hp.push({ g: prim.sph(0.036, 7, 5), c: flameC, p: [0, 0.16, 0.39] });
      mythEye(eyeParts, 1, 0.185, 0.065, 0.255, 0.096, blushC);
      mythEye(eyeParts, -1, 0.185, 0.065, 0.255, 0.096, blushC);
      /* 羽翼（挂到左右翼组，随翼拍动） */
      var wgeo = [], wageo = [];
      mythWingLobe(wgeo, 0.30, 0.20, 0, 0.34, 0.13, 0.075, 0.86, 0.04, bodyC, goldC, goldHi);
      mythWingLobe(wgeo, 0.46, 0.13, 0, 0.46, 0.14, 0.080, 0.62, 0.06, flameC, creamC, goldC);
      mythWingLobe(wgeo, 0.50, -0.01, 0, 0.48, 0.14, 0.080, 0.32, 0.08, bodyC, flameC, goldHi);
      mythWingLobe(wgeo, 0.42, -0.15, 0, 0.38, 0.12, 0.070, 0.06, 0.10, coralDeep, creamC, goldC);
      mythWingLobe(wgeo, 0.14, 0.11, 0.03, 0.16, 0.10, 0.07, 0.45, 0.02, creamC, flameC, goldC, 0.05);
      mythFlame(wgeo, 0.14, 0.02, 0.04, 0.62, flameC, goldHi, goldC, 0.3);
      if (stage >= 3) {
        mythWingLobe(wgeo, 0.50, 0.25, 0, 0.40, 0.10, 0.065, 0.98, 0.05, goldC, creamC, goldHi);
        wgeo.push({ g: prim.torus(0.105, 0.028, 5, 14), c: goldC, p: [0.14, 0.11, 0.085] });
        wgeo.push({ g: prim.sph(0.045, 7, 5), c: goldHi, p: [0.24, 0.20, 0.075] });
        wgeo.push({ g: prim.sph(0.038, 7, 5), c: goldHi, p: [0.42, 0.20, 0.065] });
        wgeo.push({ g: prim.sph(0.034, 7, 5), c: goldC, p: [0.62, 0.08, 0.055] });
      }
      if (stage >= 4) {
        mythWingLobe(wgeo, 0.46, 0.34, -0.02, 0.44, 0.145, 0.07, 1.08, 0.05, paleCoral, paleCream, goldHi);
        mythWingLobe(wgeo, 0.66, 0.22, -0.02, 0.54, 0.155, 0.075, 0.78, 0.07, palePeach, paleCream, goldC);
        mythWingLobe(wgeo, 0.74, 0.02, -0.02, 0.56, 0.155, 0.075, 0.48, 0.09, paleCoral, paleCream, goldHi);
        mythWingLobe(wgeo, 0.66, -0.18, -0.01, 0.46, 0.135, 0.07, 0.18, 0.11, paleCream, palePeach, goldC);
        mythWingLobe(wgeo, 0.50, 0.44, -0.03, 0.32, 0.11, 0.06, 1.26, 0.04, paleGold, paleCream, goldHi);
        mythWingLobe(wageo, 0.48, 0.36, -0.11, 0.52, 0.17, 0.06, 1.10, 0.05, paleCoral, null, null);
        mythWingLobe(wageo, 0.70, 0.24, -0.11, 0.62, 0.18, 0.06, 0.80, 0.07, palePeach, null, null);
        mythWingLobe(wageo, 0.78, 0.02, -0.11, 0.64, 0.18, 0.06, 0.48, 0.09, paleCoral, null, null);
        mythWingLobe(wageo, 0.70, -0.20, -0.10, 0.54, 0.16, 0.06, 0.16, 0.11, paleGold, null, null);
        mythWingLobe(wageo, 0.52, 0.46, -0.12, 0.38, 0.13, 0.055, 1.28, 0.04, paleGold, null, null);
      }
      var wgMat = merge(wgeo, { linear: true });
      var waMat = wageo.length ? merge(wageo, { linear: true }) : null;
      for (var ws = -1; ws <= 1; ws += 2) {
        var wg = new T.Group(); wg.position.set(ws * 0.30, 1.24, -0.02);
        if (ws < 0) wg.scale.x = -1;
        wg.add(new T.Mesh(wgMat, clayMat));
        if (waMat) wg.add(new T.Mesh(waMat, clayAuraMat));
        wings.push(wg);
      }
      /* 凤羽尾（长尾羽 5 枚 + 眼斑 + 柔焰） */
      tailGroup.position.set(0, 1.04, -0.38);
      mythFeather(tp, 0, 0.02, -0.16, 0.30, 0.115, 0.065, -1.28, 0, bodyC, flameC, goldC, 0.06);
      mythFeather(tp, 0, 0.15, -0.66, 0.33, 0.120, 0.065, -1.15, 0, flameC, creamC, goldC, 0.07);
      mythFeather(tp, 0, 0.30, -1.04, 0.28, 0.110, 0.060, -0.92, 0, bodyC, goldC, goldHi, 0.07);
      tp.push({ g: prim.torus(0.105, 0.028, 5, 16), c: goldC, p: [0, 0.43, -1.285] });
      tp.push({ g: prim.sph(1, 9, 6), c: goldHi, p: [0, 0.43, -1.30], s: [0.10, 0.10, 0.040] });
      tp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [0, 0.43, -1.27], s: [0.068, 0.068, 0.034] });
      tp.push({ g: prim.sph(1, 7, 5), c: bodyC, p: [0, 0.43, -1.245], s: [0.038, 0.038, 0.024] });
      for (var ts = -1; ts <= 1; ts += 2) {
        mythFeather(tp, ts * 0.13, 0.03, -0.16, 0.28, 0.105, 0.060, -1.32, ts * 0.20, flameC, bodyC, goldC, 0.055);
        mythFeather(tp, ts * 0.20, 0.13, -0.62, 0.31, 0.110, 0.060, -1.22, ts * 0.28, bodyC, flameC, goldC, 0.06);
        mythFeather(tp, ts * 0.28, 0.25, -0.98, 0.26, 0.100, 0.055, -1.02, ts * 0.34, creamC, flameC, goldHi, 0.065);
        tp.push({ g: prim.torus(0.085, 0.024, 5, 14), c: goldC, p: [ts * 0.33, 0.36, -1.165] });
        tp.push({ g: prim.sph(1, 9, 6), c: goldHi, p: [ts * 0.33, 0.36, -1.18], s: [0.082, 0.082, 0.036] });
        tp.push({ g: prim.sph(1, 8, 5), c: creamC, p: [ts * 0.33, 0.36, -1.15], s: [0.055, 0.055, 0.030] });
        tp.push({ g: prim.sph(1, 7, 5), c: bodyC, p: [ts * 0.33, 0.36, -1.13], s: [0.030, 0.030, 0.022] });
        /* 上层短尾羽 */
        mythFeather(tp, ts * 0.22, 0.28, -0.10, 0.26, 0.085, 0.052, -0.78, ts * 0.48, goldC, flameC, goldHi, 0.05);
      }
      tp.push({ g: prim.torus(0.155, 0.032, 5, 16), c: goldC, p: [0, 0.02, -0.10], r: [Math.PI / 2 - 0.6, 0, 0] });
      mythFlame(tp, 0, 0.06, -0.12, 0.9, flameC, goldHi, goldC);
      if (stage >= 3) {
        /* 神饰：金凤冠/额星、金羽领+胸徽、金羽环、金眼斑框、焰轮光晕 */
        hp.push({ g: prim.torus(0.21, 0.036, 6, 18), c: goldC, p: [0, 0.27, 0.01], r: [0.35, 0, 0] });
        clayStarParts(hp, 0, 0.43, 0.12, 0.12, goldC, 0.034);
        hp.push({ g: prim.sph(0.048, 8, 6), c: bodyC, p: [0, 0.43, 0.16], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.18, 0.34, 0.10, 0.065, goldHi, 0.025);
        clayStarParts(hp, -0.18, 0.34, 0.10, 0.065, goldHi, 0.025);
        for (var cc = -1; cc <= 1; cc += 2) hp.push({ g: prim.sph(0.038, 7, 5), c: goldC, p: [cc * 0.30, -0.03, 0.15] });
        /* 金羽领 / 肩饰 / 胸徽 */
        armorParts.push({ g: prim.torus(0.31, 0.046, 6, 20), c: goldC, p: [0, 1.39, 0.04], r: [Math.PI / 2 - 0.22, 0, 0] });
        for (var cf = -2; cf <= 2; cf++) {
          var cfa = cf * 0.42;
          armorParts.push({ g: prim.sph(1, 9, 6), c: (cf % 2 ? goldHi : creamC), p: [Math.sin(cfa) * 0.28, 1.34 - Math.abs(cf) * 0.02, 0.20 + Math.cos(cfa) * 0.10], s: [0.075, 0.15, 0.055], r: [-0.35, 0, -cfa * 0.8] });
        }
        for (var cs = -1; cs <= 1; cs += 2) {
          mythFlame(armorParts, cs * 0.35, 1.34, 0.09, 0.75, goldC, goldHi, null, cs * 0.5);
          armorParts.push({ g: prim.torus(0.10, 0.028, 5, 14), c: goldHi, p: [cs * 0.36, 1.27, 0.13], r: [0.2, 0, cs * 0.4] });
        }
        armorParts.push({ g: prim.torus(0.14, 0.042, 6, 18), c: goldC, p: [0, 1.12, 0.46], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.sph(0.07, 8, 6), c: bodyC, p: [0, 1.12, 0.49], s: [1, 1, 0.62] });
        mythFlame(armorParts, 0, 1.19, 0.50, 0.55, goldHi, paleCream, null);
        /* 尾眼斑金框 + 尾根金环 + 金尾羽 */
        for (var tg = -1; tg <= 1; tg += 2) {
          mythFeather(tp, tg * 0.32, 0.05, -0.25, 0.29, 0.095, 0.055, -1.12, tg * 0.50, goldC, creamC, goldHi, 0.055);
          tp.push({ g: prim.torus(0.125, 0.028, 5, 16), c: goldC, p: [tg * 0.33, 0.36, -1.15] });
        }
        tp.push({ g: prim.torus(0.125, 0.026, 5, 16), c: goldC, p: [0, 0.43, -1.26] });
        tp.push({ g: prim.torus(0.20, 0.032, 5, 16), c: goldC, p: [0, 0.12, -0.58], r: [Math.PI / 2 - 0.8, 0, 0] });
        /* 焰轮光晕（金+柔焰，圆润不灼人） */
        armorParts.push({ g: prim.torus(0.82, 0.048, 6, 26), c: goldC, p: [0, 1.55, -0.58] });
        armorParts.push({ g: prim.torus(0.68, 0.028, 5, 24), c: goldHi, p: [0, 1.55, -0.56] });
        for (var hf = 0; hf < 8; hf++) {
          var fa2 = hf * Math.PI / 4;
          armorParts.push({ g: prim.sph(1, 9, 6), c: (hf % 2 ? flameC : goldHi), p: [Math.cos(fa2) * 0.84, 1.55 + Math.sin(fa2) * 0.84, -0.57], s: [0.07, 0.17, 0.055], r: [0, 0, fa2 - Math.PI / 2] });
          armorParts.push({ g: prim.sph(1, 8, 5), c: paleCream, p: [Math.cos(fa2) * 0.68, 1.55 + Math.sin(fa2) * 0.68, -0.55], s: [0.06, 0.11, 0.045], r: [0, 0, fa2 - Math.PI / 2] });
        }
        auraParts.push({ g: prim.torus(0.93, 0.062, 6, 26), c: flameC, p: [0, 1.55, -0.64] });
        auraParts.push({ g: prim.torus(0.74, 0.042, 5, 24), c: paleGold, p: [0, 1.55, -0.66] });
        mythFlame(auraParts, 0.58, 1.42, -0.20, 0.9, flameC, flameC, null, 0.5);
        mythFlame(auraParts, -0.60, 1.36, -0.26, 0.8, flameC, goldHi, null, -0.5);
      }
      if (stage >= 4) {
        /* 至：流光焰羽翼（粉彩珊瑚/桃/奶油/金）+ 焰日星环 + 飘带 + 星冠 + 珠光 */
        armorParts.push({ g: prim.torus(1.04, 0.052, 6, 28), c: goldC, p: [0, 1.60, -0.74] });
        armorParts.push({ g: prim.torus(0.88, 0.032, 5, 26), c: paleCoral, p: [0, 1.60, -0.72] });
        armorParts.push({ g: prim.torus(0.72, 0.026, 5, 24), c: goldHi, p: [0, 1.60, -0.70] });
        auraParts.push({ g: prim.torus(1.16, 0.074, 6, 28), c: paleCoral, p: [0, 1.60, -0.80] });
        auraParts.push({ g: prim.torus(0.94, 0.050, 5, 26), c: paleGold, p: [0, 1.60, -0.82] });
        for (var sr = 0; sr < 10; sr++) {
          var sra = sr * Math.PI / 5;
          armorParts.push({ g: prim.sph(1, 9, 6), c: (sr % 2 ? paleCoral : goldHi), p: [Math.cos(sra) * 1.06, 1.60 + Math.sin(sra) * 1.06, -0.73], s: [0.08, 0.20, 0.055], r: [0, 0, sra - Math.PI / 2] });
          if (sr % 2 === 0) clayStarParts(armorParts, Math.cos(sra) * 0.88, 1.60 + Math.sin(sra) * 0.88, -0.63, 0.085, (sr % 4 === 0 ? goldHi : paleCream), 0.028);
        }
        /* 星冠 + 小星环 */
        clayStarParts(hp, 0, 0.47, 0.06, 0.17, goldHi, 0.040);
        hp.push({ g: prim.sph(0.060, 8, 6), c: paleCoral, p: [0, 0.47, 0.105], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.24, 0.37, 0.03, 0.09, paleCoral, 0.028);
        clayStarParts(hp, -0.24, 0.37, 0.03, 0.09, goldC, 0.028);
        hp.push({ g: prim.torus(0.33, 0.034, 5, 22), c: goldC, p: [0, 0.60, -0.04], r: [0.24, 0, 0] });
        auraParts.push({ g: prim.torus(0.39, 0.048, 6, 22), c: paleGold, p: [0, 0.60, -0.07], r: [0.24, 0, 0] });
        /* 飘带（珊瑚/桃/金，星尾） */
        for (var rb = -1; rb <= 1; rb += 2) {
          mythRibbon(armorParts, [[rb * 0.38, 1.36, -0.48], [rb * 0.62, 1.14, -0.88], [rb * 0.80, 0.78, -1.20], [rb * 0.90, 0.44, -1.38]], 0.075, [paleCoral, paleCream, goldHi], goldC, 0.11);
          mythRibbon(auraParts, [[rb * 0.40, 1.38, -0.54], [rb * 0.64, 1.16, -0.94], [rb * 0.82, 0.80, -1.26], [rb * 0.92, 0.46, -1.44]], 0.10, [paleCoral, palePeach, paleGold], goldHi, 0);
        }
        /* 珠光 + 尾端星/柔焰 */
        armorParts.push({ g: prim.sph(0.115, 10, 8), c: paleCream, p: [0.38, 1.76, 0.48], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.125, 0.024, 5, 16), c: goldC, p: [0.38, 1.76, 0.50], r: [0.2, 0.3, 0] });
        armorParts.push({ g: prim.sph(0.080, 9, 7), c: paleCoral, p: [-0.40, 1.86, 0.24], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.090, 0.020, 5, 16), c: goldHi, p: [-0.40, 1.86, 0.26], r: [0.2, -0.3, 0] });
        clayStarParts(tp, 0, 0.43, -1.24, 0.11, goldHi, 0.03);
        tp.push({ g: prim.sph(0.05, 8, 6), c: paleCoral, p: [0, 0.43, -1.205], s: [1, 1, 0.6] });
        /* 尾羽粉彩柔光层 + 珠光 */
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: paleCoral, p: [0, 0.05, -0.24], s: [0.16, 0.38, 0.07], r: [-1.28, 0, 0] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: palePeach, p: [0, 0.18, -0.74], s: [0.17, 0.42, 0.07], r: [-1.15, 0, 0] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: paleGold, p: [0, 0.34, -1.12], s: [0.16, 0.38, 0.07], r: [-0.92, 0, 0] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: paleCoral, p: [0.20, 0.06, -0.24], s: [0.14, 0.34, 0.06], r: [-1.32, 0, 0.20] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: palePeach, p: [-0.20, 0.06, -0.24], s: [0.14, 0.34, 0.06], r: [-1.32, 0, -0.20] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: paleCream, p: [0.34, 0.36, -1.14], s: [0.12, 0.30, 0.06], r: [-1.02, 0, 0.34] });
        tailAuraParts.push({ g: prim.sph(1, 10, 7), c: paleCream, p: [-0.34, 0.36, -1.14], s: [0.12, 0.30, 0.06], r: [-1.02, 0, -0.34] });
        auraParts.push({ g: prim.sph(0.20, 9, 7), c: paleCoral, p: [0.40, 1.78, 0.44], s: [1, 1, 0.5] });
        mythFlame(auraParts, 0.74, 1.60, -0.30, 0.95, paleCoral, paleCream, null, 0.4);
        mythFlame(auraParts, -0.72, 1.54, -0.34, 0.90, paleGold, paleCream, null, -0.4);
      }
    }
    headGroup.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
    headGroup.add(new T.Mesh(merge(eyeParts, { linear: true }), clayGlossVC));
    tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
    if (tailAuraParts.length) tailGroup.add(new T.Mesh(merge(tailAuraParts, { linear: true }), clayAuraMat));
    return mythPackage(root, inner, bodyParts, armorParts, auraParts, eyeParts, headGroup, tailGroup, wings, legs, opts, plan, stage, baby ? 1.15 : 2.05);
  }
  function buildClayMythXuanwu(plan, opts, pal, s, sp, stage) {
    opts = opts || {};
    var baby = stage === 1;
    var P = baby ? stagePalette(pal, 1) : pal;
    var bodyC = P.body, bellyC = P.belly, accentC = P.accent, hornC = P.horn;
    var creamC = mixHex(bellyC, 0xffffff, 0.28);
    var goldC = 0xF2C35B, goldHi = 0xFFD36B, goldDeep = 0xD5A13F;
    var shellDark = mixHex(bodyC, 0x243f4a, 0.42);
    var shellMid = mixHex(bodyC, 0x8fb4bf, 0.40);
    var shellLight = mixHex(0xCFE6E8, bodyC, 0.35);
    var mossC = mixHex(0x9FC49E, bodyC, 0.28);
    var paleBlue = 0xA9DBEA, paleCream = 0xFFF0D8, paleGold = 0xFFE3A8;
    var snakeC = mixHex(0xA7C49B, bodyC, 0.22);
    var snakeLight = mixHex(snakeC, creamC, 0.42);
    var blushC = mixHex(bellyC, 0xef8f93, 0.55);
    var deepC = mixHex(bodyC, 0x233c46, 0.45);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var bodyParts = [], armorParts = [], auraParts = [], eyeParts = [], tailAuraParts = [];
    var headGroup = new T.Group(), tailGroup = new T.Group(), wings = [], legs = [];
    var hp = [], tp = [];
    function addScuteSurf(parts, cx, cy, cz, rxR, ryR, rzR, ux, uy, uz, sx, sy, sz, col) {
      var ln = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      ux /= ln; uy /= ln; uz /= ln;
      var px = cx + rxR * ux, py = cy + ryR * uy, pz = cz + rzR * uz;
      var ax = Math.atan2(uz, uy), az = -Math.atan2(ux, Math.sqrt(uy * uy + uz * uz));
      var rot = [ax, 0, az];
      var nb = mythRotOff(rot, 0, -0.012, 0), ni = mythRotOff(rot, 0, 0.010, 0), ng = mythRotOff(rot, 0, sy * 0.86, 0);
      parts.push({ g: prim.sph(1, 10, 7), c: creamC, p: [px + nb[0], py + nb[1], pz + nb[2]], s: [sx * 1.16, sy * 0.80, sz * 1.16], r: rot });
      parts.push({ g: prim.sph(1, 10, 7), c: col, p: [px + ni[0], py + ni[1], pz + ni[2]], s: [sx, sy, sz], r: rot });
      parts.push({ g: prim.sph(0.040, 7, 5), c: goldC, p: [px + ng[0], py + ng[1], pz + ng[2]] });
    }
    if (baby) {
      bodyParts.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.64, -0.08], s: [0.50, 0.42, 0.56] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.55, 0.20], s: [0.40, 0.32, 0.34] });
      /* 小龟壳 + 奶油边 + 圆角小盾片 */
      bodyParts.push({ g: prim.sph(1, 13, 9), c: shellDark, p: [0, 0.86, -0.16], s: [0.58, 0.44, 0.54] });
      bodyParts.push({ g: prim.torus(0.52, 0.070, 7, 22), c: creamC, p: [0, 0.62, -0.16], r: [Math.PI / 2, 0, 0], s: [1.05, 1.14, 1] });
      for (var bs = 0; bs < 6; bs++) {
        var bsa = bs * Math.PI / 3 + 0.3;
        bodyParts.push({ g: prim.sph(0.052, 7, 5), c: (bs % 2 ? goldC : goldHi), p: [Math.cos(bsa) * 0.55, 0.62, -0.16 + Math.sin(bsa) * 0.60] });
      }
      addScuteSurf(bodyParts, 0, 0.86, -0.16, 0.58, 0.44, 0.54, 0, 1, 0, 0.24, 0.062, 0.22, shellLight);
      addScuteSurf(bodyParts, 0, 0.86, -0.16, 0.58, 0.44, 0.54, 0, 0.72, 0.69, 0.17, 0.052, 0.15, shellMid);
      addScuteSurf(bodyParts, 0, 0.86, -0.16, 0.58, 0.44, 0.54, 0.62, 0.68, 0.38, 0.15, 0.052, 0.13, mossC);
      addScuteSurf(bodyParts, 0, 0.86, -0.16, 0.58, 0.44, 0.54, -0.62, 0.68, 0.38, 0.15, 0.052, 0.13, shellLight);
      addScuteSurf(bodyParts, 0, 0.86, -0.16, 0.58, 0.44, 0.54, 0, 0.64, -0.77, 0.16, 0.052, 0.14, mossC);
      /* 小云气/水纹 */
      mythCloud(bodyParts, 0.54, 0.28, 0.26, 0.55, paleBlue, paleCream, null);
      mythCloud(bodyParts, -0.50, 0.26, -0.46, 0.50, paleBlue, paleCream, null);
      mythCloud(bodyParts, 0, 1.16, -0.16, 0.46, paleBlue, paleCream, goldC);
      /* 四条小短腿 */
      [[0.32, 0.27, 0.16], [-0.32, 0.27, 0.16], [0.30, 0.27, -0.36], [-0.30, 0.27, -0.36]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 9, 6), c: bodyC, p: [0, -0.05, 0], s: [0.15, 0.17, 0.16] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.14, 0.04], s: [0.16, 0.09, 0.19] });
        for (var tt = -1; tt <= 1; tt++) lparts.push({ g: prim.sph(0.045, 6, 5), c: goldC, p: [tt * 0.075, -0.165, 0.16], s: [1, 0.8, 1.15] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      /* 小蛇盘尾探头（圆钝可爱，无吓人） */
      mythChain(bodyParts, [[-0.26, 0.48, -0.42], [-0.48, 0.64, -0.32], [-0.52, 0.84, -0.12], [-0.34, 1.00, 0.05], [-0.04, 1.08, 0.12], [0.26, 1.06, 0.10]], [0.085, 0.090, 0.085, 0.080, 0.070, 0.062], [snakeC, snakeC, snakeLight, snakeC, snakeC, snakeC], 8);
      bodyParts.push({ g: prim.sph(0.168, 10, 8), c: snakeC, p: [0.33, 1.05, 0.10], s: [1.05, 0.95, 1.0] });
      bodyParts.push({ g: prim.sph(1, 9, 7), c: creamC, p: [0.43, 1.00, 0.18], s: [0.10, 0.075, 0.10] });
      bodyParts.push({ g: prim.sph(0.026, 6, 4), c: goldC, p: [0.47, 1.02, 0.26], s: [1.2, 0.8, 0.8] });
      bodyParts.push({ g: prim.sph(0.030, 6, 5), c: deepC, p: [0.39, 1.00, 0.275], s: [1, 0.8, 0.8] });
      bodyParts.push({ g: prim.sph(0.030, 6, 5), c: deepC, p: [0.47, 0.985, 0.255], s: [1, 0.8, 0.8] });
      mythTinyEyes(bodyParts, 0.365, 1.105, 0.225, 0.068, 0.046, blushC);
      bodyParts.push({ g: prim.sph(0.040, 7, 5), c: goldHi, p: [0.33, 1.23, 0.10] });
      bodyParts.push({ g: prim.sph(0.035, 7, 5), c: paleBlue, p: [0.33, 1.29, 0.10] });
      headGroup.position.set(0, 1.00, 0.30);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.43, 0.40, 0.40] });
      hp.push({ g: prim.sph(1, 12, 8), c: bellyC, p: [0, -0.07, 0.31], s: [0.25, 0.18, 0.23] });
      hp.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0, -0.02, 0.42], s: [0.12, 0.09, 0.10] });
      hp.push({ g: prim.sph(0.028, 6, 4), c: deepC, p: [0.06, 0.005, 0.50], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.028, 6, 4), c: deepC, p: [-0.06, 0.005, 0.50], s: [1, 0.8, 0.8] });
      for (var hb = -1; hb <= 1; hb += 2) {
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [hb * 0.34, -0.03, 0.04], s: [0.12, 0.12, 0.10] });
        mythCloud(hp, hb * 0.34, 0.10, -0.06, 0.42, paleBlue, paleCream, null);
      }
      mythFlame(hp, 0, 0.32, -0.02, 0.55, paleBlue, paleCream, goldHi);
      mythEye(eyeParts, 1, 0.21, 0.07, 0.28, 0.108, blushC);
      mythEye(eyeParts, -1, 0.21, 0.07, 0.28, 0.108, blushC);
      tailGroup.position.set(0, 0.56, -0.52);
      mythChain(tp, [[0, 0, 0], [0.01, -0.04, -0.14], [0, 0, -0.26]], [0.12, 0.09, 0.06], [bodyC, bodyC, creamC], 8);
      tp.push({ g: prim.torus(0.095, 0.026, 5, 14), c: goldC, p: [0, -0.02, -0.10] });
    } else {
      /* 真/神/至：玄武——稳重圆身龟甲（圆角盾片）+ 蛇尾盘绕/蛇首探头 + 四足 + 云气水纹 */
      bodyParts.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.95, 0], s: [0.64, 0.44, 0.82] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.78, 0.12], s: [0.52, 0.30, 0.66] });
      bodyParts.push({ g: prim.sph(1, 11, 8), c: bodyC, p: [0, 1.04, 0.52], s: [0.45, 0.35, 0.36] });
      bodyParts.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, 0.95, 0.63], s: [0.34, 0.28, 0.22] });
      bodyParts.push({ g: prim.sph(1, 13, 10), c: shellDark, p: [0, 1.20, -0.10], s: [0.82, 0.62, 0.92] });
      /* 龟壳边缘：奶油厚边 + 金线 + 金钉 */
      bodyParts.push({ g: prim.torus(0.74, 0.085, 8, 24), c: creamC, p: [0, 0.88, -0.10], r: [Math.PI / 2, 0, 0], s: [1.08, 1.12, 1] });
      for (var rs = 0; rs < 8; rs++) {
        var rsa = rs * Math.PI / 4 + 0.2;
        bodyParts.push({ g: prim.sph(0.060, 7, 5), c: (rs % 2 ? goldC : goldHi), p: [Math.cos(rsa) * 0.74 * 1.08, 0.88, -0.10 + Math.sin(rsa) * 0.74 * 1.12] });
      }
      /* 圆角盾片（奶油边 + 壳青/苔绿） */
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0, 1, 0, 0.27, 0.072, 0.25, shellLight);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0, 0.76, 0.65, 0.20, 0.060, 0.18, mossC);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0.52, 0.66, 0.54, 0.17, 0.056, 0.15, shellLight);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, -0.52, 0.66, 0.54, 0.17, 0.056, 0.15, shellMid);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0.88, 0.42, 0.22, 0.17, 0.056, 0.15, mossC);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, -0.88, 0.42, 0.22, 0.17, 0.056, 0.15, shellLight);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0.55, 0.64, -0.54, 0.17, 0.056, 0.15, shellMid);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, -0.55, 0.64, -0.54, 0.17, 0.056, 0.15, mossC);
      addScuteSurf(bodyParts, 0, 1.20, -0.10, 0.82, 0.62, 0.92, 0, 0.68, -0.73, 0.19, 0.060, 0.17, shellLight);
      /* 头/颈 */
      mythChain(bodyParts, [[0, 1.06, 0.54], [0, 1.14, 0.68], [0, 1.21, 0.78]], [0.26, 0.24, 0.22], [bodyC, bodyC, bodyC], 9);
      bodyParts.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, 1.08, 0.72], s: [0.17, 0.16, 0.10] });
      headGroup.position.set(0, 1.24, 0.80);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.35, 0.33, 0.35] });
      hp.push({ g: prim.sph(1, 12, 8), c: bellyC, p: [0, -0.07, 0.30], s: [0.24, 0.17, 0.22] });
      hp.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0, -0.02, 0.41], s: [0.13, 0.095, 0.11] });
      hp.push({ g: prim.sph(1, 10, 6), c: creamC, p: [0, -0.095, 0.34], s: [0.11, 0.06, 0.11] });
      hp.push({ g: prim.sph(0.026, 6, 4), c: deepC, p: [0.055, 0.015, 0.50], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.026, 6, 4), c: deepC, p: [-0.055, 0.015, 0.50], s: [1, 0.8, 0.8] });
      for (var hc = -1; hc <= 1; hc += 2) {
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [hc * 0.30, -0.04, 0.04], s: [0.12, 0.13, 0.11] });
        mythCloud(hp, hc * 0.30, 0.09, -0.06, 0.46, paleBlue, paleCream, null);
      }
      /* 头顶小水纹/云气角 */
      mythFlame(hp, 0, 0.32, -0.02, 0.62, paleBlue, paleCream, goldC);
      hp.push({ g: prim.torus(0.07, 0.024, 5, 14), c: goldC, p: [0, 0.14, 0.34] });
      hp.push({ g: prim.sph(0.038, 7, 5), c: paleBlue, p: [0, 0.14, 0.37] });
      mythEye(eyeParts, 1, 0.19, 0.065, 0.27, 0.096, blushC);
      mythEye(eyeParts, -1, 0.19, 0.065, 0.27, 0.096, blushC);
      /* 四足 */
      [[0.48, 0.60, 0.36], [-0.48, 0.60, 0.36], [0.44, 0.60, -0.48], [-0.44, 0.60, -0.48]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [0, -0.12, 0], s: [0.19, 0.24, 0.21] });
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.34, 0.02], s: [0.14, 0.19, 0.15] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.50, 0.07], s: [0.21, 0.12, 0.25] });
        for (var tt2 = -1; tt2 <= 1; tt2++) lparts.push({ g: prim.sph(0.060, 7, 5), c: goldC, p: [tt2 * 0.10, -0.53, 0.22], s: [1, 0.82, 1.15] });
        if (stage >= 3) lparts.push({ g: prim.torus(0.145, 0.03, 5, 14), c: goldC, p: [0, -0.36, 0.02], r: [Math.PI / 2, 0, 0] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      /* 短龟尾 */
      tailGroup.position.set(0, 0.74, -0.84);
      mythChain(tp, [[0, 0, 0], [0, -0.03, -0.15], [0, 0.01, -0.27]], [0.14, 0.10, 0.07], [bodyC, bodyC, creamC], 8);
      tp.push({ g: prim.torus(0.10, 0.026, 5, 14), c: goldC, p: [0, -0.02, -0.13] });
      mythCloud(tp, 0, 0.14, -0.32, 0.55, paleBlue, paleCream, goldC);
      /* 蛇身盘绕龟壳 + 蛇首（从壳右前探出，圆钝可爱） */
      var sn = [[-0.30, 0.54, -0.94], [-0.60, 0.64, -0.78], [-0.84, 0.84, -0.50], [-0.92, 1.12, -0.12], [-0.78, 1.40, 0.22], [-0.48, 1.62, 0.44], [-0.12, 1.77, 0.52], [0.24, 1.80, 0.48], [0.46, 1.76, 0.38]];
      var snR = [0.15, 0.15, 0.145, 0.14, 0.135, 0.13, 0.125, 0.12, 0.11];
      mythChain(bodyParts, sn, snR, [snakeC, snakeC, snakeLight, snakeC, snakeC, snakeLight, snakeC, snakeC, snakeC], 9);
      for (var sb = 1; sb < sn.length - 1; sb += 2) {
        bodyParts.push({ g: prim.torus(snR[sb] + 0.012, 0.024, 5, 14), c: goldC, p: sn[sb], r: [Math.PI / 2 - 0.3 * sb, 0, 0.25 * sb] });
        bodyParts.push({ g: prim.sph(1, 8, 5), c: paleBlue, p: [sn[sb][0] - 0.02, sn[sb][1] + snR[sb] + 0.04, sn[sb][2]], s: [0.075, 0.10, 0.075] });
      }
      /* 蛇首（朝前 +z） */
      bodyParts.push({ g: prim.sph(1, 12, 9), c: snakeC, p: [0.52, 1.74, 0.40], s: [0.23, 0.21, 0.21] });
      bodyParts.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0.52, 1.67, 0.57], s: [0.145, 0.11, 0.13] });
      bodyParts.push({ g: prim.sph(0.030, 6, 4), c: deepC, p: [0.47, 1.70, 0.675], s: [1, 0.8, 0.8] });
      bodyParts.push({ g: prim.sph(0.030, 6, 4), c: deepC, p: [0.57, 1.70, 0.675], s: [1, 0.8, 0.8] });
      mythTinyEyes(bodyParts, 0.52, 1.79, 0.585, 0.082, 0.056, blushC);
      /* 蛇信（极短圆润黄绿小舌）与小圆角/云纹 */
      bodyParts.push({ g: prim.sph(1, 8, 5), c: snakeLight, p: [0.52, 1.64, 0.70], s: [0.045, 0.030, 0.065] });
      bodyParts.push({ g: prim.sph(0.065, 8, 6), c: goldHi, p: [0.52, 1.99, 0.40] });
      bodyParts.push({ g: prim.sph(0.045, 7, 5), c: paleBlue, p: [0.52, 2.06, 0.40] });
      for (var sh = -1; sh <= 1; sh += 2) {
        bodyParts.push({ g: prim.sph(1, 8, 6), c: creamC, p: [0.52 + sh * 0.21, 1.83, 0.44], s: [0.075, 0.095, 0.10] });
        bodyParts.push({ g: prim.sph(0.038, 7, 5), c: goldC, p: [0.52 + sh * 0.24, 1.88, 0.42] });
      }
      /* 云气水纹（壳底/侧） */
      mythCloud(bodyParts, 0.62, 0.25, 0.44, 0.68, paleBlue, paleCream, goldC);
      mythCloud(bodyParts, -0.56, 0.24, -0.30, 0.62, paleBlue, paleCream, null);
      mythCloud(bodyParts, 0, 0.22, -0.86, 0.58, paleBlue, paleCream, null);
      mythCloud(bodyParts, -0.48, 0.26, 0.42, 0.54, paleCream, paleBlue, null);
      /* 神阶段：金壳缘/盾片金钉+壳心珠、云肩+胸徽、头顶金冠、蛇首金饰、水纹光环 */
      if (stage >= 3) {
        armorParts.push({ g: prim.torus(0.76, 0.052, 7, 26), c: goldC, p: [0, 0.91, -0.10], r: [Math.PI / 2, 0, 0], s: [1.08, 1.12, 1] });
        armorParts.push({ g: prim.torus(0.74, 0.030, 6, 24), c: goldHi, p: [0, 0.955, -0.10], r: [Math.PI / 2, 0, 0], s: [1.06, 1.10, 1] });
        /* 壳顶金心珠 + 水纹 */
        armorParts.push({ g: prim.torus(0.22, 0.045, 6, 20), c: goldC, p: [0, 1.83, -0.10], r: [Math.PI / 2 - 0.05, 0, 0] });
        armorParts.push({ g: prim.sph(1, 10, 7), c: paleBlue, p: [0, 1.85, -0.10], s: [0.16, 0.09, 0.15] });
        armorParts.push({ g: prim.sph(0.07, 8, 6), c: goldHi, p: [0, 1.93, -0.10] });
        for (var sc2 = 0; sc2 < 4; sc2++) {
          var sca = 0.6 + sc2 * Math.PI / 2;
          armorParts.push({ g: prim.sph(0.075, 8, 6), c: paleBlue, p: [Math.cos(sca) * 0.56, 1.60 + Math.sin(sca) * 0.10, -0.10 + Math.sin(sca) * 0.56], s: [1, 0.65, 1] });
        }
        /* 云肩/前腿护肩（圆润云朵+金环+青玉，不机甲） */
        for (var cg = -1; cg <= 1; cg += 2) {
          mythCloud(armorParts, cg * 0.57, 1.12, 0.42, 0.92, paleBlue, paleCream, goldC);
          mythCloud(armorParts, cg * 0.65, 0.99, 0.36, 0.68, paleCream, paleBlue, goldC);
          armorParts.push({ g: prim.torus(0.16, 0.036, 6, 18), c: goldC, p: [cg * 0.57, 1.12, 0.52], r: [0.25, 0, cg * 0.2] });
          armorParts.push({ g: prim.sph(0.06, 8, 6), c: paleBlue, p: [cg * 0.57, 1.12, 0.56], s: [1, 1, 0.65] });
          armorParts.push({ g: prim.sph(0.036, 7, 5), c: goldHi, p: [cg * 0.73, 1.17, 0.47] });
        }
        /* 胸前水纹金徽 + 颈圈 */
        armorParts.push({ g: prim.torus(0.29, 0.046, 6, 20), c: goldC, p: [0, 1.14, 0.68], r: [Math.PI / 2 - 0.25, 0, 0] });
        armorParts.push({ g: prim.torus(0.14, 0.042, 6, 18), c: goldC, p: [0, 0.98, 0.82], r: [0.05, 0, 0] });
        armorParts.push({ g: prim.torus(0.085, 0.028, 5, 16), c: goldHi, p: [0, 0.98, 0.86] });
        armorParts.push({ g: prim.sph(0.062, 8, 6), c: paleBlue, p: [0, 0.98, 0.87], s: [1, 1, 0.62] });
        /* 头顶金冠/额星 */
        hp.push({ g: prim.torus(0.25, 0.034, 6, 18), c: goldC, p: [0, 0.30, 0.02], r: [0.42, 0, 0] });
        clayStarParts(hp, 0, 0.45, 0.10, 0.12, goldC, 0.034);
        hp.push({ g: prim.sph(0.052, 8, 6), c: paleBlue, p: [0, 0.45, 0.145], s: [1, 1, 0.6] });
        for (var hh = -1; hh <= 1; hh += 2) hp.push({ g: prim.sph(0.038, 7, 5), c: goldHi, p: [hh * 0.20, 0.30, 0.14] });
        /* 蛇首金冠/金珠 + 金颈环 */
        clayStarParts(bodyParts, 0.52, 2.06, 0.44, 0.085, goldC, 0.028);
        bodyParts.push({ g: prim.sph(0.042, 7, 5), c: paleBlue, p: [0.52, 2.06, 0.48], s: [1, 1, 0.6] });
        bodyParts.push({ g: prim.torus(0.15, 0.030, 5, 14), c: goldC, p: [0.47, 1.77, 0.39], r: [Math.PI / 2 - 0.2, 0.3, 0] });
        /* 水纹神环（背/身周，金+水蓝+水滴） */
        armorParts.push({ g: prim.torus(0.94, 0.046, 6, 26), c: goldC, p: [0, 1.54, -0.68], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.79, 0.028, 5, 24), c: paleBlue, p: [0, 1.54, -0.66], r: [0.08, 0, 0] });
        for (var wd = 0; wd < 4; wd++) {
          var wda = 0.4 + wd * Math.PI / 2;
          armorParts.push({ g: prim.sph(1, 9, 6), c: (wd % 2 ? paleBlue : goldHi), p: [Math.cos(wda) * 0.94, 1.54 + Math.sin(wda) * 0.94, -0.64], s: [0.095, 0.16, 0.06], r: [0, 0, wda - Math.PI / 2] });
          mythCloud(armorParts, Math.cos(wda + 0.6) * 0.94, 1.54 + Math.sin(wda + 0.6) * 0.94, -0.62, 0.55, paleBlue, paleCream, goldC);
        }
        auraParts.push({ g: prim.torus(1.04, 0.062, 6, 26), c: paleBlue, p: [0, 1.54, -0.74], r: [0.08, 0, 0] });
        mythCloud(auraParts, 0.70, 0.86, 0.30, 0.9, paleBlue, paleBlue, null);
        mythCloud(auraParts, -0.68, 1.70, -0.22, 0.85, paleBlue, paleCream, null);
      }
      if (stage >= 4) {
        /* 至：水波光翼 + 星环/背光 + 星冠 + 飘带 + 珠光（粉蓝天青/奶油/金） */
        var wgeo = [], wageo = [];
        mythWingLobe(wgeo, 0.42, 0.28, 0.00, 0.48, 0.16, 0.085, 0.78, 0.06, paleBlue, paleCream, goldC);
        mythWingLobe(wgeo, 0.60, 0.12, 0.00, 0.58, 0.17, 0.085, 0.48, 0.10, paleCream, paleBlue, goldHi);
        mythWingLobe(wgeo, 0.58, -0.10, -0.01, 0.54, 0.16, 0.080, 0.18, 0.14, paleBlue, paleCream, goldC);
        mythWingLobe(wgeo, 0.42, -0.30, -0.02, 0.44, 0.14, 0.075, -0.12, 0.18, paleGold, paleCream, goldHi);
        mythCloud(wgeo, 0.18, 0.08, 0.03, 0.65, paleBlue, paleCream, goldC);
        mythWingLobe(wageo, 0.44, 0.30, -0.09, 0.54, 0.19, 0.06, 0.80, 0.06, paleBlue, null, null);
        mythWingLobe(wageo, 0.64, 0.12, -0.09, 0.64, 0.20, 0.06, 0.48, 0.10, paleCream, null, null);
        mythWingLobe(wageo, 0.62, -0.12, -0.10, 0.60, 0.18, 0.06, 0.16, 0.14, paleBlue, null, null);
        mythWingLobe(wageo, 0.44, -0.34, -0.10, 0.48, 0.16, 0.055, -0.14, 0.18, paleGold, null, null);
        var wgMat = merge(wgeo, { linear: true });
        var waMat = merge(wageo, { linear: true });
        for (var wsx = -1; wsx <= 1; wsx += 2) {
          var wg = new T.Group(); wg.position.set(wsx * 0.58, 1.36, -0.22);
          if (wsx < 0) wg.scale.x = -1;
          wg.add(new T.Mesh(wgMat, clayMat)); wg.add(new T.Mesh(waMat, clayAuraMat)); wings.push(wg);
        }
        armorParts.push({ g: prim.torus(1.12, 0.052, 6, 28), c: goldC, p: [0, 1.56, -0.82], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.96, 0.034, 5, 26), c: paleBlue, p: [0, 1.56, -0.80], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.80, 0.026, 5, 24), c: goldHi, p: [0, 1.56, -0.78], r: [0.08, 0, 0] });
        auraParts.push({ g: prim.torus(1.22, 0.074, 6, 28), c: paleBlue, p: [0, 1.56, -0.88], r: [0.08, 0, 0] });
        auraParts.push({ g: prim.torus(0.90, 0.050, 5, 26), c: paleGold, p: [0, 1.56, -0.86], r: [0.08, 0, 0] });
        for (var ss = 0; ss < 5; ss++) {
          var sa2 = 0.45 + ss * (Math.PI * 2 / 5);
          clayStarParts(armorParts, Math.cos(sa2) * 1.12, 1.56 + Math.sin(sa2) * 1.12, -0.72, 0.10, (ss % 2 ? paleBlue : goldHi), 0.03);
        }
        /* 星冠 + 小星环 */
        clayStarParts(hp, 0, 0.48, 0.06, 0.17, goldHi, 0.04);
        hp.push({ g: prim.sph(0.060, 8, 6), c: paleBlue, p: [0, 0.48, 0.105], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.25, 0.37, 0.02, 0.09, paleBlue, 0.028);
        clayStarParts(hp, -0.25, 0.37, 0.02, 0.09, goldC, 0.028);
        hp.push({ g: prim.torus(0.33, 0.034, 5, 22), c: goldC, p: [0, 0.60, -0.04], r: [0.24, 0, 0] });
        auraParts.push({ g: prim.torus(0.39, 0.048, 6, 22), c: paleBlue, p: [0, 0.60, -0.07], r: [0.24, 0, 0] });
        /* 蛇首星佩/珠光 */
        clayStarParts(bodyParts, 0.52, 2.10, 0.44, 0.10, goldHi, 0.032);
        bodyParts.push({ g: prim.sph(0.050, 8, 6), c: paleBlue, p: [0.52, 2.10, 0.485], s: [1, 1, 0.6] });
        bodyParts.push({ g: prim.torus(0.17, 0.028, 5, 14), c: goldC, p: [0.52, 1.74, 0.38], r: [Math.PI / 2 - 0.2, 0.2, 0] });
        /* 飘带（水蓝/奶油/金，星尾） */
        for (var rb = -1; rb <= 1; rb += 2) {
          mythRibbon(armorParts, [[rb * 0.66, 1.30, -0.50], [rb * 0.90, 1.08, -0.86], [rb * 1.06, 0.72, -1.14], [rb * 1.14, 0.40, -1.30]], 0.075, [paleBlue, paleCream, goldHi], goldC, 0.11);
          mythRibbon(auraParts, [[rb * 0.68, 1.32, -0.56], [rb * 0.92, 1.10, -0.92], [rb * 1.08, 0.74, -1.20], [rb * 1.16, 0.42, -1.36]], 0.10, [paleBlue, paleBlue, paleGold], goldHi, 0);
        }
        /* 珠光/水珠 */
        armorParts.push({ g: prim.sph(0.115, 10, 8), c: paleCream, p: [0.42, 1.52, 0.58], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.125, 0.024, 5, 16), c: goldC, p: [0.42, 1.52, 0.60], r: [0.2, 0.3, 0] });
        armorParts.push({ g: prim.sph(0.085, 9, 7), c: paleBlue, p: [-0.42, 1.72, 0.30], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.095, 0.022, 5, 16), c: goldHi, p: [-0.42, 1.72, 0.32], r: [0.2, -0.3, 0] });
        clayStarParts(tp, 0, 0.28, -0.34, 0.13, goldHi, 0.036);
        tp.push({ g: prim.sph(0.06, 8, 6), c: paleBlue, p: [0, 0.28, -0.30], s: [1, 1, 0.6] });
        auraParts.push({ g: prim.sph(1, 10, 7), c: paleBlue, p: [0, 0.16, -0.36], s: [0.25, 0.20, 0.10] });
        auraParts.push({ g: prim.sph(0.20, 9, 7), c: paleBlue, p: [0.42, 1.54, 0.54], s: [1, 1, 0.5] });
        mythCloud(auraParts, 0.74, 0.72, -0.44, 0.95, paleBlue, paleBlue, null);
        mythCloud(auraParts, -0.68, 0.78, -0.58, 0.88, paleGold, paleCream, null);
      }
    }
    headGroup.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
    headGroup.add(new T.Mesh(merge(eyeParts, { linear: true }), clayGlossVC));
    tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
    if (tailAuraParts.length) tailGroup.add(new T.Mesh(merge(tailAuraParts, { linear: true }), clayAuraMat));
    return mythPackage(root, inner, bodyParts, armorParts, auraParts, eyeParts, headGroup, tailGroup, wings, legs, opts, plan, stage, baby ? 1.15 : 1.95);
  }
  function buildClayMythBaihu(plan, opts, pal, s, sp, stage) {
    opts = opts || {};
    var baby = stage === 1;
    var P = baby ? stagePalette(pal, 1) : pal;
    var bodyC = P.body, bellyC = P.belly, accentC = P.accent, hornC = P.horn;
    var creamC = mixHex(bellyC, 0xffffff, 0.25);
    var goldC = 0xF2C35B, goldHi = 0xFFD36B, goldDeep = 0xD5A13F;
    var stripeC = mixHex(0x6f8fa4, bodyC, 0.18);
    var cloudBlue = 0xA4D5E8, paleBlue = 0xA9DDF0, paleCream = 0xFFF0D8, paleGold = 0xFFE3A8;
    var pinkC = 0xE5A09C, blushC = mixHex(bellyC, 0xef8f8f, 0.55);
    var deepC = mixHex(bodyC, 0x33424a, 0.5);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var bodyParts = [], armorParts = [], auraParts = [], eyeParts = [], tailAuraParts = [];
    var headGroup = new T.Group(), tailGroup = new T.Group(), wings = [], legs = [];
    var hp = [], tp = [];
    if (baby) {
      bodyParts.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.60, -0.05], s: [0.44, 0.40, 0.48] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.53, 0.19], s: [0.34, 0.31, 0.31] });
      bodyParts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, 0.80, 0.22], s: [0.18, 0.11, 0.11] });
      /* 小虎斑（蓝灰圆钝条） */
      bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [0, 0.955, 0.04], s: [0.19, 0.048, 0.055] });
      bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [0, 0.935, -0.20], s: [0.17, 0.045, 0.050] });
      for (var bst = -1; bst <= 1; bst += 2) {
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bst * 0.36, 0.74, 0.10], s: [0.050, 0.13, 0.060], r: [0, 0, bst * -0.25] });
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bst * 0.36, 0.70, -0.14], s: [0.048, 0.12, 0.055], r: [0, 0, bst * -0.25] });
      }
      [[0.25, 0.28, 0.20], [-0.25, 0.28, 0.20], [0.24, 0.28, -0.26], [-0.24, 0.28, -0.26]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 9, 6), c: bodyC, p: [0, -0.05, 0], s: [0.14, 0.15, 0.15] });
        lparts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [0, -0.04, 0.10], s: [0.075, 0.040, 0.035] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.14, 0.04], s: [0.16, 0.09, 0.19] });
        for (var tt = -1; tt <= 1; tt++) lparts.push({ g: prim.sph(0.045, 6, 5), c: goldC, p: [tt * 0.075, -0.165, 0.16], s: [1, 0.8, 1.15] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      var bwgeo = [];
      mythWingLobe(bwgeo, 0.20, 0.10, 0, 0.22, 0.11, 0.065, 0.62, 0.04, cloudBlue, creamC, goldC, 0.055);
      mythWingLobe(bwgeo, 0.24, 0.00, 0, 0.20, 0.10, 0.060, 0.28, 0.07, creamC, cloudBlue, goldHi, 0.05);
      mythCloud(bwgeo, 0.10, 0.07, 0.03, 0.55, cloudBlue, paleCream, null);
      var bwgMat = merge(bwgeo, { linear: true });
      for (var bws = -1; bws <= 1; bws += 2) {
        var bwg = new T.Group(); bwg.position.set(bws * 0.28, 0.80, -0.10);
        if (bws < 0) bwg.scale.x = -1;
        bwg.add(new T.Mesh(bwgMat, clayMat)); wings.push(bwg);
      }
      mythCloud(bodyParts, 0.40, 0.16, 0.28, 0.50, cloudBlue, creamC, null);
      mythCloud(bodyParts, -0.36, 0.16, -0.30, 0.46, cloudBlue, creamC, null);
      headGroup.position.set(0, 0.98, 0.20);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.44, 0.41, 0.40] });
      for (var be = -1; be <= 1; be += 2) {
        hp.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [be * 0.30, 0.34, -0.02], s: [0.14, 0.14, 0.09] });
        hp.push({ g: prim.sph(1, 8, 6), c: pinkC, p: [be * 0.30, 0.34, 0.045], s: [0.085, 0.085, 0.05] });
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [be * 0.33, -0.06, 0.04], s: [0.14, 0.14, 0.12] });
        hp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [be * 0.34, 0.10, 0.13], s: [0.055, 0.10, 0.05], r: [0, 0, be * -0.25] });
        hp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [be * 0.35, 0.00, 0.15], s: [0.052, 0.09, 0.045], r: [0, 0, be * -0.25] });
      }
      hp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [0, -0.08, 0.33], s: [0.24, 0.17, 0.19] });
      hp.push({ g: prim.sph(1, 9, 6), c: pinkC, p: [0, -0.02, 0.455], s: [0.070, 0.050, 0.050] });
      hp.push({ g: prim.sph(0.022, 6, 4), c: deepC, p: [0.04, -0.035, 0.485], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.022, 6, 4), c: deepC, p: [-0.04, -0.035, 0.485], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(1, 8, 5), c: 0xfff8e8, p: [0.075, -0.135, 0.41], s: [0.042, 0.075, 0.042] });
      hp.push({ g: prim.sph(1, 8, 5), c: 0xfff8e8, p: [-0.075, -0.135, 0.41], s: [0.042, 0.075, 0.042] });
      hp.push({ g: prim.sph(1, 7, 5), c: 0xfff8e8, p: [0.045, -0.16, 0.39], s: [0.030, 0.045, 0.030] });
      hp.push({ g: prim.sph(1, 7, 5), c: 0xfff8e8, p: [-0.045, -0.16, 0.39], s: [0.030, 0.045, 0.030] });
      for (var bf = -1; bf <= 1; bf++) hp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bf * 0.11, 0.31, 0.10], s: [0.036, 0.085, 0.045] });
      mythEye(eyeParts, 1, 0.21, 0.07, 0.28, 0.108, blushC);
      mythEye(eyeParts, -1, 0.21, 0.07, 0.28, 0.108, blushC);
      tailGroup.position.set(0, 0.58, -0.46);
      mythChain(tp, [[0, 0, 0], [0, 0.04, -0.16], [0, 0.20, -0.28], [0, 0.34, -0.32]], [0.11, 0.10, 0.08, 0.06], [bodyC, bodyC, bodyC, bodyC], 8);
      tp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [0, 0.06, -0.20], s: [0.085, 0.045, 0.045], r: [-0.8, 0, 0] });
      tp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [0, 0.25, -0.30], s: [0.070, 0.040, 0.040], r: [-0.8, 0, 0] });
      mythCloud(tp, 0, 0.40, -0.33, 0.60, cloudBlue, creamC, goldC);
    } else {
      /* 真/神/至：白虎——四足守护虎，白/银灰身+蓝灰虎斑+圆钝虎牙+短云翼/云气 + 金/青点缀 */
      bodyParts.push({ g: prim.sph(1, 14, 11), c: bodyC, p: [0, 1.02, -0.06], s: [0.52, 0.47, 0.86] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 1.14, 0.42], s: [0.50, 0.45, 0.46] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bodyC, p: [0, 1.06, -0.60], s: [0.47, 0.43, 0.44] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.86, 0.10], s: [0.42, 0.38, 0.70] });
      bodyParts.push({ g: prim.sph(1, 14, 9), c: creamC, p: [0, 1.34, 0.55], s: [0.25, 0.21, 0.20] });
      mythChain(bodyParts, [[0, 1.38, 0.52], [0, 1.50, 0.59]], [0.28, 0.25], [bodyC, bodyC], 10);
      /* 背部/体侧虎斑（蓝灰圆钝条，清楚可数） */
      var tbZ = [0.40, 0.15, -0.10, -0.35, -0.60];
      for (var bt = 0; bt < tbZ.length; bt++) {
        var tz = tbZ[bt], off = Math.abs(tz + 0.06) / 0.86;
        var ty = 1.02 + 0.47 * Math.sqrt(Math.max(0.1, 1 - off * off)) - 0.015;
        bodyParts.push({ g: prim.sph(1, 9, 6), c: stripeC, p: [0, ty, tz], s: [0.25, 0.048, 0.060] });
      }
      for (var bs = -1; bs <= 1; bs += 2) {
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bs * 0.49, 1.12, 0.18], s: [0.052, 0.17, 0.060], r: [0, 0, bs * -0.12] });
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bs * 0.49, 1.08, -0.12], s: [0.052, 0.17, 0.060], r: [0, 0, bs * -0.12] });
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bs * 0.47, 1.10, -0.42], s: [0.050, 0.16, 0.058], r: [0, 0, bs * -0.12] });
        bodyParts.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [bs * 0.45, 1.26, 0.36], s: [0.050, 0.14, 0.055], r: [0, 0, bs * -0.2] });
      }
      /* 四足（粗壮圆爪） */
      [[0.38, 0.86, 0.36], [-0.38, 0.86, 0.36], [0.35, 0.86, -0.54], [-0.35, 0.86, -0.54]].forEach(function (lp) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [0, -0.12, 0], s: [0.20, 0.24, 0.22] });
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.38, 0.02], s: [0.15, 0.20, 0.16] });
        lparts.push({ g: prim.sph(1, 9, 6), c: stripeC, p: [0, -0.22, 0.12], s: [0.14, 0.042, 0.040] });
        lparts.push({ g: prim.sph(1, 9, 6), c: stripeC, p: [0, -0.40, 0.11], s: [0.11, 0.040, 0.035] });
        lparts.push({ g: prim.sph(1, 10, 7), c: creamC, p: [0, -0.68, 0.06], s: [0.21, 0.12, 0.27] });
        for (var tt2 = -1; tt2 <= 1; tt2++) lparts.push({ g: prim.sph(0.062, 7, 5), c: goldC, p: [tt2 * 0.115, -0.715, 0.23], s: [1, 0.82, 1.15] });
        if (stage >= 3) lparts.push({ g: prim.torus(0.15, 0.030, 5, 14), c: goldC, p: [0, -0.53, 0.03], r: [Math.PI / 2, 0, 0] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      /* 尾（长尾上卷 + 蓝灰环斑 + 云尾） */
      tailGroup.position.set(0, 1.06, -0.84);
      mythChain(tp, [[0, 0, 0], [0, -0.06, -0.28], [0, 0.00, -0.54], [0, 0.16, -0.78], [0, 0.34, -0.98], [0, 0.48, -1.12]], [0.20, 0.18, 0.16, 0.13, 0.10, 0.08], [bodyC, bodyC, bodyC, bodyC, bodyC, bodyC], 9);
      tp.push({ g: prim.torus(0.195, 0.038, 5, 16), c: stripeC, p: [0, -0.05, -0.24], r: [0.2, 0, 0] });
      tp.push({ g: prim.torus(0.165, 0.036, 5, 16), c: stripeC, p: [0, 0.00, -0.52], r: [0.25, 0, 0] });
      tp.push({ g: prim.torus(0.135, 0.034, 5, 16), c: stripeC, p: [0, 0.15, -0.77], r: [0.55, 0, 0] });
      tp.push({ g: prim.torus(0.105, 0.032, 5, 16), c: stripeC, p: [0, 0.33, -0.98], r: [0.75, 0, 0] });
      mythCloud(tp, 0, 0.56, -1.14, 0.90, cloudBlue, creamC, goldC);
      /* 云翼（短；挂左右翼组，随翼拍动） */
      var wgeo = [], wageo = [];
      mythWingLobe(wgeo, 0.26, 0.16, 0, 0.32, 0.13, 0.075, 0.76, 0.04, cloudBlue, creamC, goldC);
      mythWingLobe(wgeo, 0.38, 0.04, 0, 0.36, 0.13, 0.075, 0.42, 0.07, creamC, cloudBlue, goldC);
      mythWingLobe(wgeo, 0.32, -0.10, 0, 0.26, 0.11, 0.065, 0.10, 0.10, cloudBlue, creamC, goldHi);
      mythCloud(wgeo, 0.12, 0.10, 0.03, 0.62, cloudBlue, paleCream, null);
      if (stage >= 3) {
        mythWingLobe(wgeo, 0.36, 0.22, 0, 0.34, 0.10, 0.060, 0.96, 0.04, goldC, creamC, goldHi);
        wgeo.push({ g: prim.torus(0.095, 0.026, 5, 14), c: goldC, p: [0.12, 0.10, 0.08] });
        wgeo.push({ g: prim.sph(0.045, 7, 5), c: goldHi, p: [0.24, 0.20, 0.07] });
        wgeo.push({ g: prim.sph(0.036, 7, 5), c: goldC, p: [0.44, 0.16, 0.06] });
      }
      if (stage >= 4) {
        mythWingLobe(wgeo, 0.44, 0.34, -0.02, 0.44, 0.15, 0.070, 1.08, 0.05, paleBlue, paleCream, goldHi);
        mythWingLobe(wgeo, 0.62, 0.22, -0.02, 0.54, 0.16, 0.075, 0.78, 0.07, paleCream, paleBlue, goldC);
        mythWingLobe(wgeo, 0.68, 0.02, -0.02, 0.56, 0.16, 0.075, 0.48, 0.09, paleBlue, paleCream, goldHi);
        mythWingLobe(wgeo, 0.58, -0.18, -0.01, 0.46, 0.14, 0.070, 0.16, 0.11, paleGold, paleCream, goldC);
        mythWingLobe(wgeo, 0.44, 0.44, -0.03, 0.34, 0.12, 0.060, 1.24, 0.04, paleBlue, paleCream, goldHi);
        mythWingLobe(wageo, 0.46, 0.36, -0.11, 0.52, 0.17, 0.060, 1.10, 0.05, paleBlue, null, null);
        mythWingLobe(wageo, 0.66, 0.24, -0.11, 0.62, 0.18, 0.060, 0.80, 0.07, paleCream, null, null);
        mythWingLobe(wageo, 0.72, 0.02, -0.11, 0.64, 0.18, 0.060, 0.48, 0.09, paleBlue, null, null);
        mythWingLobe(wageo, 0.62, -0.20, -0.10, 0.54, 0.16, 0.060, 0.16, 0.11, paleGold, null, null);
        mythWingLobe(wageo, 0.46, 0.46, -0.12, 0.38, 0.13, 0.055, 1.26, 0.04, paleGold, null, null);
      }
      var wgMat = merge(wgeo, { linear: true });
      var waMat = wageo.length ? merge(wageo, { linear: true }) : null;
      for (var ws = -1; ws <= 1; ws += 2) {
        var wg = new T.Group(); wg.position.set(ws * 0.30, 1.44, -0.16);
        if (ws < 0) wg.scale.x = -1;
        wg.add(new T.Mesh(wgMat, clayMat));
        if (waMat) wg.add(new T.Mesh(waMat, clayAuraMat));
        wings.push(wg);
      }
      /* 云气（足下/背/尾侧） */
      mythCloud(bodyParts, 0.56, 0.24, 0.38, 0.70, cloudBlue, creamC, goldC);
      mythCloud(bodyParts, -0.54, 0.24, -0.46, 0.64, cloudBlue, creamC, null);
      mythCloud(bodyParts, 0.48, 0.26, -0.74, 0.58, cloudBlue, creamC, null);
      mythCloud(bodyParts, -0.48, 0.28, 0.42, 0.56, cloudBlue, creamC, goldC);
      /* 头 */
      headGroup.position.set(0, 1.62, 0.62);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.39, 0.36, 0.36] });
      for (var he = -1; he <= 1; he += 2) {
        hp.push({ g: prim.sph(1, 10, 7), c: bodyC, p: [he * 0.26, 0.35, -0.03], s: [0.14, 0.14, 0.09] });
        hp.push({ g: prim.sph(1, 8, 6), c: pinkC, p: [he * 0.26, 0.35, 0.045], s: [0.085, 0.085, 0.05] });
        hp.push({ g: prim.sph(1, 9, 6), c: creamC, p: [he * 0.33, -0.06, 0.07], s: [0.15, 0.16, 0.14] });
        hp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [he * 0.335, 0.08, 0.13], s: [0.060, 0.12, 0.055], r: [0, 0, he * -0.25] });
        hp.push({ g: prim.sph(1, 8, 5), c: stripeC, p: [he * 0.35, -0.02, 0.14], s: [0.055, 0.10, 0.050], r: [0, 0, he * -0.25] });
        if (stage >= 3) hp.push({ g: prim.torus(0.085, 0.024, 5, 14), c: goldC, p: [he * 0.26, 0.315, -0.03], r: [Math.PI / 2 - 0.2, 0, he * 0.25] });
      }
      hp.push({ g: prim.sph(1, 11, 8), c: creamC, p: [0, -0.075, 0.34], s: [0.22, 0.165, 0.19] });
      hp.push({ g: prim.sph(1, 9, 6), c: pinkC, p: [0, -0.02, 0.46], s: [0.075, 0.055, 0.050] });
      hp.push({ g: prim.sph(0.024, 6, 4), c: deepC, p: [0.045, -0.035, 0.495], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.024, 6, 4), c: deepC, p: [-0.045, -0.035, 0.495], s: [1, 0.8, 0.8] });
      /* 圆钝虎牙（上下各一对，小乳牙圆润不吓人） */
      hp.push({ g: prim.sph(1, 9, 6), c: 0xfff8e8, p: [0.085, -0.145, 0.42], s: [0.045, 0.085, 0.045] });
      hp.push({ g: prim.sph(1, 9, 6), c: 0xfff8e8, p: [-0.085, -0.145, 0.42], s: [0.045, 0.085, 0.045] });
      hp.push({ g: prim.sph(1, 8, 5), c: 0xfff8e8, p: [0.055, -0.175, 0.40], s: [0.032, 0.048, 0.032] });
      hp.push({ g: prim.sph(1, 8, 5), c: 0xfff8e8, p: [-0.055, -0.175, 0.40], s: [0.032, 0.048, 0.032] });
      for (var hf = -1; hf <= 1; hf++) hp.push({ g: prim.sph(1, 9, 6), c: stripeC, p: [hf * 0.115, 0.27, 0.10], s: [0.040, 0.11, 0.055] });
      /* 额前金纹（守护印记） */
      hp.push({ g: prim.torus(0.060, 0.022, 5, 12), c: goldC, p: [0, 0.20, 0.345] });
      hp.push({ g: prim.sph(0.030, 7, 5), c: cloudBlue, p: [0, 0.20, 0.37] });
      mythEye(eyeParts, 1, 0.20, 0.065, 0.29, 0.098, blushC);
      mythEye(eyeParts, -1, 0.20, 0.065, 0.29, 0.098, blushC);
      /* 金项圈 + 金铃（真形已有守护感） */
      bodyParts.push({ g: prim.torus(0.31, 0.048, 6, 20), c: goldC, p: [0, 1.40, 0.50], r: [Math.PI / 2 - 0.22, 0, 0], s: [1.05, 1, 0.95] });
      bodyParts.push({ g: prim.sph(0.080, 9, 7), c: goldHi, p: [0, 1.25, 0.68] });
      bodyParts.push({ g: prim.sph(0.038, 7, 5), c: cloudBlue, p: [0, 1.25, 0.745] });
      /* 神阶段：金冠/光肩甲（云形）+ 胸星徽 + 金铃升级 + 金斑纹 + 云光环 + 云翼金饰 */
      if (stage >= 3) {
        hp.push({ g: prim.torus(0.24, 0.034, 6, 18), c: goldC, p: [0, 0.30, 0.02], r: [0.40, 0, 0] });
        clayStarParts(hp, 0, 0.45, 0.11, 0.12, goldC, 0.034);
        hp.push({ g: prim.sph(0.052, 8, 6), c: cloudBlue, p: [0, 0.45, 0.15], s: [1, 1, 0.6] });
        for (var hh = -1; hh <= 1; hh += 2) hp.push({ g: prim.sph(0.038, 7, 5), c: goldHi, p: [hh * 0.20, 0.30, 0.14] });
        for (var cg = -1; cg <= 1; cg += 2) {
          mythCloud(armorParts, cg * 0.50, 1.42, 0.34, 0.92, cloudBlue, creamC, goldC);
          mythCloud(armorParts, cg * 0.60, 1.30, 0.28, 0.68, creamC, cloudBlue, goldC);
          armorParts.push({ g: prim.torus(0.16, 0.036, 6, 18), c: goldC, p: [cg * 0.50, 1.42, 0.44], r: [0.25, 0, cg * 0.2] });
          armorParts.push({ g: prim.sph(0.060, 8, 6), c: cloudBlue, p: [cg * 0.50, 1.42, 0.48], s: [1, 1, 0.65] });
          armorParts.push({ g: prim.sph(0.036, 7, 5), c: goldHi, p: [cg * 0.66, 1.48, 0.40] });
          armorParts.push({ g: prim.sph(1, 8, 5), c: goldC, p: [cg * 0.49, 1.27, 0.22], s: [0.040, 0.13, 0.050], r: [0, 0, cg * -0.12] });
        }
        armorParts.push({ g: prim.torus(0.34, 0.046, 6, 20), c: goldC, p: [0, 1.38, 0.50], r: [Math.PI / 2 - 0.22, 0, 0], s: [1.05, 1, 0.95] });
        armorParts.push({ g: prim.torus(0.15, 0.042, 6, 18), c: goldC, p: [0, 1.10, 0.74], r: [0.08, 0, 0] });
        clayStarParts(armorParts, 0, 1.10, 0.78, 0.105, goldHi, 0.03);
        armorParts.push({ g: prim.sph(0.05, 8, 6), c: cloudBlue, p: [0, 1.10, 0.805], s: [1, 1, 0.6] });
        armorParts.push({ g: prim.torus(0.078, 0.028, 5, 14), c: goldHi, p: [0, 1.25, 0.70] });
        armorParts.push({ g: prim.sph(0.048, 7, 5), c: cloudBlue, p: [0, 1.25, 0.76] });
        /* 尾云金饰 + 金环 */
        tp.push({ g: prim.torus(0.17, 0.034, 5, 16), c: goldC, p: [0, 0.50, -1.07], r: [0.7, 0, 0] });
        clayStarParts(tp, 0, 0.67, -1.14, 0.11, goldHi, 0.03);
        tp.push({ g: prim.sph(0.05, 8, 6), c: cloudBlue, p: [0, 0.67, -1.10], s: [1, 1, 0.6] });
        /* 云光环（金+云蓝） */
        armorParts.push({ g: prim.torus(0.88, 0.046, 6, 26), c: goldC, p: [0, 1.54, -0.60], r: [0.12, 0, 0] });
        armorParts.push({ g: prim.torus(0.74, 0.028, 5, 24), c: cloudBlue, p: [0, 1.54, -0.58], r: [0.12, 0, 0] });
        for (var cw = 0; cw < 4; cw++) {
          var cwa = 0.35 + cw * Math.PI / 2;
          mythCloud(armorParts, Math.cos(cwa) * 0.88, 1.54 + Math.sin(cwa) * 0.88, -0.55, 0.60, cloudBlue, creamC, goldC);
          clayStarParts(armorParts, Math.cos(cwa + 0.7) * 0.88, 1.54 + Math.sin(cwa + 0.7) * 0.88, -0.52, 0.075, goldHi, 0.025);
        }
        auraParts.push({ g: prim.torus(0.98, 0.062, 6, 26), c: cloudBlue, p: [0, 1.54, -0.66], r: [0.12, 0, 0] });
        mythCloud(auraParts, 0.66, 0.80, -0.30, 0.9, cloudBlue, cloudBlue, null);
        mythCloud(auraParts, -0.62, 0.84, 0.32, 0.85, cloudBlue, paleCream, null);
      }
      if (stage >= 4) {
        /* 至：云光翼（粉彩蓝/奶油/金）+ 星环/背光 + 星冠 + 飘带 + 珠光 */
        armorParts.push({ g: prim.torus(1.06, 0.052, 6, 28), c: goldC, p: [0, 1.58, -0.78], r: [0.10, 0, 0] });
        armorParts.push({ g: prim.torus(0.90, 0.034, 5, 26), c: paleBlue, p: [0, 1.58, -0.76], r: [0.10, 0, 0] });
        armorParts.push({ g: prim.torus(0.74, 0.026, 5, 24), c: goldHi, p: [0, 1.58, -0.74], r: [0.10, 0, 0] });
        auraParts.push({ g: prim.torus(1.16, 0.072, 6, 28), c: paleBlue, p: [0, 1.58, -0.84], r: [0.10, 0, 0] });
        auraParts.push({ g: prim.torus(0.86, 0.050, 5, 26), c: paleGold, p: [0, 1.58, -0.82], r: [0.10, 0, 0] });
        for (var ss = 0; ss < 5; ss++) {
          var sa2 = 0.42 + ss * (Math.PI * 2 / 5);
          clayStarParts(armorParts, Math.cos(sa2) * 1.06, 1.58 + Math.sin(sa2) * 1.06, -0.69, 0.10, (ss % 2 ? paleBlue : goldHi), 0.03);
        }
        for (var cc2 = 0; cc2 < 3; cc2++) {
          var cca = 0.9 + cc2 * Math.PI * 2 / 3;
          mythCloud(armorParts, Math.cos(cca) * 1.06, 1.58 + Math.sin(cca) * 1.06, -0.66, 0.62, paleBlue, paleCream, goldC);
        }
        /* 星冠 + 小星环 */
        clayStarParts(hp, 0, 0.47, 0.06, 0.17, goldHi, 0.04);
        hp.push({ g: prim.sph(0.060, 8, 6), c: paleBlue, p: [0, 0.47, 0.105], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.25, 0.37, 0.02, 0.09, paleBlue, 0.028);
        clayStarParts(hp, -0.25, 0.37, 0.02, 0.09, goldC, 0.028);
        hp.push({ g: prim.torus(0.33, 0.034, 5, 22), c: goldC, p: [0, 0.60, -0.04], r: [0.22, 0, 0] });
        auraParts.push({ g: prim.torus(0.39, 0.048, 6, 22), c: paleBlue, p: [0, 0.60, -0.07], r: [0.22, 0, 0] });
        /* 飘带（云蓝/奶油/金，星尾；从肩后向外下飘，不挡身） */
        for (var rb = -1; rb <= 1; rb += 2) {
          mythRibbon(armorParts, [[rb * 0.42, 1.42, -0.42], [rb * 0.66, 1.18, -0.78], [rb * 0.82, 0.82, -1.08], [rb * 0.90, 0.48, -1.26]], 0.075, [paleBlue, paleCream, goldHi], goldC, 0.11);
          mythRibbon(auraParts, [[rb * 0.44, 1.44, -0.48], [rb * 0.68, 1.20, -0.84], [rb * 0.84, 0.84, -1.14], [rb * 0.92, 0.50, -1.32]], 0.10, [paleBlue, paleBlue, paleGold], goldHi, 0);
        }
        /* 珠光/星 */
        armorParts.push({ g: prim.sph(0.115, 10, 8), c: paleCream, p: [0.40, 1.74, 0.48], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.125, 0.024, 5, 16), c: goldC, p: [0.40, 1.74, 0.50], r: [0.2, 0.3, 0] });
        armorParts.push({ g: prim.sph(0.085, 9, 7), c: paleBlue, p: [-0.40, 1.86, 0.24], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.095, 0.022, 5, 16), c: goldHi, p: [-0.40, 1.86, 0.26], r: [0.2, -0.3, 0] });
        clayStarParts(tp, 0, 0.70, -1.14, 0.15, goldHi, 0.04);
        tp.push({ g: prim.sph(0.06, 8, 6), c: paleBlue, p: [0, 0.70, -1.10], s: [1, 1, 0.6] });
        auraParts.push({ g: prim.sph(1, 10, 7), c: paleBlue, p: [0, 0.57, -1.18], s: [0.26, 0.20, 0.10] });
        auraParts.push({ g: prim.sph(0.20, 9, 7), c: paleBlue, p: [0.40, 1.76, 0.44], s: [1, 1, 0.5] });
        mythCloud(auraParts, 0.76, 0.68, -0.42, 0.95, paleBlue, paleBlue, null);
        mythCloud(auraParts, -0.68, 0.74, -0.58, 0.88, paleGold, paleCream, null);
      }
    }
    headGroup.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
    headGroup.add(new T.Mesh(merge(eyeParts, { linear: true }), clayGlossVC));
    tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
    if (tailAuraParts.length) tailGroup.add(new T.Mesh(merge(tailAuraParts, { linear: true }), clayAuraMat));
    return mythPackage(root, inner, bodyParts, armorParts, auraParts, eyeParts, headGroup, tailGroup, wings, legs, opts, plan, stage, baby ? 1.10 : 1.95);
  }
  function buildClayMythQinglong(plan, opts, pal, s, sp, stage) {
    opts = opts || {};
    var baby = stage === 1;
    var P = baby ? stagePalette(pal, 1) : pal;
    var bodyC = P.body, bellyC = P.belly, accentC = P.accent, hornC = P.horn;
    var creamC = mixHex(bellyC, 0xffffff, 0.25);
    var goldC = 0xF2C35B, goldHi = 0xFFD36B, goldDeep = 0xD5A13F;
    var cloudC = mixHex(0x8FCFD2, bodyC, 0.25);
    var cloudDeep = mixHex(cloudC, bodyC, 0.40);
    var deepC = mixHex(bodyC, 0x24536a, 0.35);
    var blushC = mixHex(bellyC, 0xef8f93, 0.55);
    var root = new T.Group(), inner = new T.Group(); root.add(inner);
    var bodyParts = [], armorParts = [], auraParts = [], eyeParts = [];
    var headGroup = new T.Group(), tailGroup = new T.Group(), wings = [], legs = [];
    var hp = [], tp = [];
    if (baby) {
      bodyParts.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.68, -0.08], s: [0.46, 0.43, 0.52] });
      bodyParts.push({ g: prim.sph(1, 12, 9), c: bellyC, p: [0, 0.60, 0.20], s: [0.38, 0.34, 0.34] });
      bodyParts.push({ g: prim.torus(0.09, 0.030, 5, 14), c: goldC, p: [0, 0.62, 0.49] });
      mythCloud(bodyParts, 0, 1.12, -0.20, 0.72, cloudC, creamC, goldC);
      mythCloud(bodyParts, 0, 0.99, -0.52, 0.56, cloudC, creamC, null);
      [[0.27, 0.34, 0.22], [-0.27, 0.34, 0.22], [0.26, 0.34, -0.30], [-0.26, 0.34, -0.30]].forEach(function (lp, li) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 9, 6), c: bodyC, p: [0, -0.08, 0], s: [0.15, 0.18, 0.16] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.20, 0.05], s: [0.16, 0.10, 0.19] });
        for (var tt = -1; tt <= 1; tt++) lparts.push({ g: prim.sph(0.048, 6, 5), c: goldC, p: [tt * 0.075, -0.245, 0.18], s: [1, 0.8, 1.15] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      headGroup.position.set(0, 1.05, 0.30);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0.02, 0], s: [0.44, 0.41, 0.42] });
      hp.push({ g: prim.sph(1, 12, 8), c: bodyC, p: [0, -0.07, 0.28], s: [0.30, 0.21, 0.26] });
      hp.push({ g: prim.sph(1, 11, 7), c: creamC, p: [0, -0.13, 0.33], s: [0.25, 0.13, 0.22] });
      hp.push({ g: prim.sph(0.030, 6, 4), c: deepC, p: [0.085, -0.035, 0.49], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.030, 6, 4), c: deepC, p: [-0.085, -0.035, 0.49], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.038, 7, 5), c: 0xfff8e8, p: [0.105, -0.155, 0.455] });
      hp.push({ g: prim.sph(0.038, 7, 5), c: 0xfff8e8, p: [-0.105, -0.155, 0.455] });
      for (var qa = -1; qa <= 1; qa += 2) {
        hp.push({ g: prim.cyl(0.040, 0.052, 0.15, 7), c: hornC, p: [qa * 0.16, 0.40, -0.02], r: [0.1, 0, qa * -0.18] });
        hp.push({ g: prim.sph(0.055, 7, 5), c: creamC, p: [qa * 0.185, 0.48, 0.00] });
        hp.push({ g: prim.sph(1, 7, 5), c: hornC, p: [qa * 0.23, 0.51, -0.04], s: [0.055, 0.09, 0.05], r: [0.2, 0, qa * -0.6] });
        hp.push({ g: prim.sph(1, 7, 5), c: hornC, p: [qa * 0.135, 0.53, 0.05], s: [0.05, 0.085, 0.05], r: [0.2, 0, qa * 0.35] });
        hp.push({ g: prim.torus(0.062, 0.022, 5, 12), c: goldC, p: [qa * 0.163, 0.365, -0.01], r: [Math.PI / 2 - 0.1, 0, qa * 0.18] });
        mythChain(hp, [[qa * 0.22, -0.06, 0.42], [qa * 0.40, -0.02, 0.44], [qa * 0.52, 0.05, 0.34]], [0.026, 0.022, 0.018], [goldC, creamC, goldC], 6);
        hp.push({ g: prim.sph(0.04, 7, 5), c: goldC, p: [qa * 0.55, 0.06, 0.31] });
        mythCloud(hp, qa * 0.36, -0.03, -0.02, 0.55, cloudC, creamC, null);
      }
      hp.push({ g: prim.torus(0.07, 0.026, 5, 14), c: goldC, p: [0, 0.20, 0.36] });
      hp.push({ g: prim.sph(0.038, 7, 5), c: cloudC, p: [0, 0.20, 0.39] });
      mythEye(eyeParts, 1, 0.225, 0.08, 0.30, 0.108, blushC);
      mythEye(eyeParts, -1, 0.225, 0.08, 0.30, 0.108, blushC);
      tailGroup.position.set(0, 0.64, -0.48);
      mythChain(tp, [[0, 0, 0], [0.05, 0.03, -0.18], [0.02, 0.16, -0.30], [-0.06, 0.28, -0.34]], [0.17, 0.145, 0.115, 0.09], [bodyC, bodyC, cloudDeep, bodyC], 8);
      tp.push({ g: prim.torus(0.115, 0.030, 5, 14), c: goldC, p: [0.03, 0.09, -0.26], r: [0.7, 0, 0] });
      mythCloud(tp, -0.07, 0.39, -0.35, 0.68, cloudC, creamC, goldC);
    } else {
      /* 真/神/至：长青龙身 S 形，4 足，鹿角+长须+云纹+云气 */
      /* 长身（7 节光滑龙身，S 弯） */
      var sp1 = [[0, 1.16, 0.34], [0.10, 1.03, 0.08], [0.06, 0.95, -0.22], [-0.10, 0.93, -0.54], [-0.06, 0.93, -0.84], [0.08, 0.92, -1.10]];
      mythChain(bodyParts, sp1, [0.36, 0.37, 0.35, 0.32, 0.28, 0.24], [bodyC, bodyC, bodyC, bodyC, bodyC, bodyC], 10);
      /* 奶油腹（前/下可见） */
      bodyParts.push({ g: prim.sph(1, 12, 8), c: bellyC, p: [0, 1.04, 0.44], s: [0.27, 0.26, 0.20] });
      bodyParts.push({ g: prim.sph(1, 11, 8), c: bellyC, p: [0.10, 0.92, 0.12], s: [0.25, 0.20, 0.22] });
      bodyParts.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0.06, 0.84, -0.20], s: [0.22, 0.16, 0.20] });
      bodyParts.push({ g: prim.sph(1, 9, 6), c: bellyC, p: [-0.09, 0.82, -0.52], s: [0.17, 0.13, 0.17] });
      /* 背脊云纹鬃毛（5 朵云 + 金珠） */
      var maneZ = [0.18, -0.10, -0.38, -0.66, -0.94], maneY = [1.34, 1.32, 1.27, 1.22, 1.16], maneX = [0.06, 0.11, 0.03, -0.10, -0.04], maneS = [0.72, 0.80, 0.76, 0.68, 0.58];
      for (var mi = 0; mi < 5; mi++) mythCloud(bodyParts, maneX[mi], maneY[mi], maneZ[mi], maneS[mi], (mi % 2 ? cloudC : creamC), (mi % 2 ? creamC : cloudC), goldC);
      /* 颈 */
      mythChain(bodyParts, [[0, 1.20, 0.36], [0, 1.48, 0.46], [0, 1.70, 0.54]], [0.27, 0.23, 0.20], [bodyC, bodyC, bodyC], 9);
      bodyParts.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, 1.36, 0.61], s: [0.15, 0.18, 0.12] });
      bodyParts.push({ g: prim.sph(1, 10, 7), c: bellyC, p: [0, 1.58, 0.67], s: [0.13, 0.15, 0.10] });
      /* 四足 */
      [[0.36, 0.82, 0.26], [-0.36, 0.82, 0.26], [0.32, 0.80, -0.64], [-0.32, 0.80, -0.64]].forEach(function (lp, li) {
        var lg = new T.Group(); lg.position.set(lp[0], lp[1], lp[2]);
        var lparts = [];
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.12, 0], s: [0.16, 0.23, 0.18] });
        lparts.push({ g: prim.sph(1, 9, 7), c: bodyC, p: [0, -0.36, 0.02], s: [0.125, 0.22, 0.13] });
        lparts.push({ g: prim.sph(1, 9, 6), c: creamC, p: [0, -0.66, 0.07], s: [0.175, 0.11, 0.23] });
        for (var tt2 = -1; tt2 <= 1; tt2++) lparts.push({ g: prim.sph(0.055, 7, 5), c: goldC, p: [tt2 * 0.085, -0.695, 0.21], s: [1, 0.82, 1.15] });
        if (stage >= 3) lparts.push({ g: prim.torus(0.13, 0.030, 5, 14), c: goldC, p: [0, -0.52, 0.02], r: [Math.PI / 2, 0, 0] });
        lg.add(new T.Mesh(merge(lparts, { linear: true }), clayMat)); legs.push(lg);
      });
      /* 头（局部坐标，头心为原点） */
      headGroup.position.set(0, 1.82, 0.60);
      hp.push({ g: prim.sph(1, 14, 10), c: bodyC, p: [0, 0, 0], s: [0.38, 0.36, 0.36] });
      hp.push({ g: prim.sph(1, 12, 8), c: bodyC, p: [0, -0.07, 0.29], s: [0.28, 0.19, 0.27] });
      hp.push({ g: prim.sph(1, 11, 7), c: bellyC, p: [0, -0.14, 0.33], s: [0.24, 0.13, 0.23] });
      hp.push({ g: prim.sph(0.032, 6, 4), c: deepC, p: [0.085, -0.03, 0.53], s: [1, 0.8, 0.8] });
      hp.push({ g: prim.sph(0.032, 6, 4), c: deepC, p: [-0.085, -0.03, 0.53], s: [1, 0.8, 0.8] });
      /* 圆钝小牙 + 龙须（长胡须） */
      hp.push({ g: prim.sph(0.036, 7, 5), c: 0xfff8e8, p: [0.10, -0.155, 0.47] });
      hp.push({ g: prim.sph(0.036, 7, 5), c: 0xfff8e8, p: [-0.10, -0.155, 0.47] });
      hp.push({ g: prim.sph(0.032, 7, 5), c: 0xfff8e8, p: [0.04, -0.165, 0.52] });
      hp.push({ g: prim.sph(0.032, 7, 5), c: 0xfff8e8, p: [-0.04, -0.165, 0.52] });
      for (var qs = -1; qs <= 1; qs += 2) {
        /* 鹿角：主干 + 两叉，圆润奶油/金 */
        mythChain(hp, [[qs * 0.14, 0.28, 0.02], [qs * 0.17, 0.44, -0.02], [qs * 0.21, 0.60, -0.06], [qs * 0.26, 0.74, -0.08]], [0.060, 0.052, 0.044, 0.034], [hornC, hornC, hornC, creamC], 8);
        mythChain(hp, [[qs * 0.17, 0.45, -0.02], [qs * 0.30, 0.53, 0.10], [qs * 0.37, 0.63, 0.14]], [0.048, 0.038, 0.028], [hornC, hornC, creamC], 7);
        mythChain(hp, [[qs * 0.20, 0.58, -0.05], [qs * 0.33, 0.65, -0.20], [qs * 0.38, 0.73, -0.24]], [0.044, 0.035, 0.026], [hornC, hornC, creamC], 7);
        hp.push({ g: prim.torus(0.082, 0.028, 5, 14), c: goldC, p: [qs * 0.145, 0.31, 0.01], r: [Math.PI / 2 - 0.15, 0, qs * 0.16] });
        if (stage >= 3) {
          hp.push({ g: prim.torus(0.060, 0.022, 5, 12), c: goldHi, p: [qs * 0.19, 0.53, -0.04], r: [Math.PI / 2 - 0.25, 0, qs * 0.2] });
          hp.push({ g: prim.sph(0.045, 7, 5), c: goldHi, p: [qs * 0.26, 0.78, -0.08] });
          hp.push({ g: prim.sph(0.034, 7, 5), c: goldC, p: [qs * 0.38, 0.66, 0.15] });
        }
        /* 龙须：长须从吻侧向后上卷，金/奶油 */
        mythChain(hp, [[qs * 0.20, -0.07, 0.44], [qs * 0.42, -0.06, 0.52], [qs * 0.63, 0.00, 0.44], [qs * 0.77, 0.12, 0.24], [qs * 0.80, 0.25, 0.04]], [0.030, 0.027, 0.024, 0.020, 0.016], [creamC, goldC, creamC, goldC, creamC], 6);
        hp.push({ g: prim.sph(0.046, 7, 5), c: goldC, p: [qs * 0.80, 0.27, 0.01] });
        /* 颊部云纹鬓毛 */
        mythCloud(hp, qs * 0.36, -0.01, -0.05, 0.72, cloudC, creamC, goldC);
        hp.push({ g: prim.sph(1, 9, 6), c: cloudC, p: [qs * 0.28, 0.12, -0.18], s: [0.10, 0.15, 0.16], r: [0.2, 0, qs * 0.5] });
      }
      mythCloud(hp, 0, 0.30, -0.12, 0.82, cloudC, creamC, goldC);
      mythCloud(hp, 0, 0.16, -0.28, 0.64, cloudC, creamC, null);
      hp.push({ g: prim.torus(0.075, 0.026, 5, 14), c: goldC, p: [0, 0.16, 0.36] });
      hp.push({ g: prim.sph(0.042, 7, 5), c: cloudC, p: [0, 0.16, 0.39] });
      mythEye(eyeParts, 1, 0.20, 0.06, 0.29, 0.102, blushC);
      mythEye(eyeParts, -1, 0.20, 0.06, 0.29, 0.102, blushC);
      /* 尾：长尾上卷 + 云尾 */
      tailGroup.position.set(0, 0.92, -1.12);
      mythChain(tp, [[0, 0, 0], [0.12, -0.04, -0.26], [0.26, 0.04, -0.52], [0.22, 0.20, -0.78], [0.06, 0.34, -0.96], [-0.10, 0.40, -1.08]], [0.22, 0.20, 0.18, 0.15, 0.12, 0.10], [bodyC, bodyC, bodyC, bodyC, cloudDeep, bodyC], 9);
      tp.push({ g: prim.torus(0.205, 0.032, 5, 16), c: goldC, p: [0.06, -0.02, -0.14], r: [Math.PI / 2, 0, 0] });
      tp.push({ g: prim.torus(0.165, 0.030, 5, 16), c: goldC, p: [0.22, 0.14, -0.68], r: [Math.PI / 2 - 0.5, 0, 0] });
      mythCloud(tp, -0.12, 0.49, -1.10, 0.95, cloudC, creamC, goldC);
      /* 肩/背 云气 */
      mythCloud(bodyParts, 0.55, 1.16, -0.12, 0.62, cloudC, creamC, null);
      mythCloud(bodyParts, -0.50, 1.10, -0.48, 0.56, cloudC, creamC, null);
      mythCloud(bodyParts, 0.42, 0.30, 0.55, 0.48, cloudC, creamC, null);
      /* 神阶段（神饰/轻甲/冠/光环/云纹） */
      if (stage >= 3) {
        /* 云肩轻甲（圆润云朵+金环+青玉） */
        for (var qg = -1; qg <= 1; qg += 2) {
          mythCloud(armorParts, qg * 0.36, 1.32, 0.20, 0.90, cloudC, creamC, goldC);
          mythCloud(armorParts, qg * 0.48, 1.20, 0.14, 0.66, creamC, cloudC, goldC);
          armorParts.push({ g: prim.torus(0.16, 0.038, 6, 18), c: goldC, p: [qg * 0.36, 1.32, 0.30], r: [0.2, 0, qg * 0.2] });
          armorParts.push({ g: prim.sph(0.060, 8, 6), c: cloudC, p: [qg * 0.36, 1.32, 0.34], s: [1, 1, 0.65] });
          armorParts.push({ g: prim.sph(0.036, 7, 5), c: goldHi, p: [qg * 0.52, 1.38, 0.24] });
        }
        /* 胸前云纹金徽 + 颈圈 */
        armorParts.push({ g: prim.torus(0.15, 0.045, 6, 18), c: goldC, p: [0, 1.10, 0.62], r: [0.15, 0, 0] });
        armorParts.push({ g: prim.torus(0.085, 0.030, 5, 16), c: goldHi, p: [0, 1.10, 0.67] });
        armorParts.push({ g: prim.sph(0.070, 8, 6), c: cloudC, p: [0, 1.10, 0.68], s: [1, 1, 0.6] });
        armorParts.push({ g: prim.torus(0.36, 0.050, 6, 20), c: goldC, p: [0, 1.46, 0.36], r: [Math.PI / 2 - 0.25, 0, 0], s: [1.05, 1, 0.95] });
        for (var cn = -1; cn <= 1; cn += 2) armorParts.push({ g: prim.sph(0.062, 8, 6), c: goldHi, p: [cn * 0.24, 1.37, 0.53] });
        /* 额前金云冠/星 */
        clayStarParts(hp, 0, 0.45, 0.10, 0.13, goldC, 0.036);
        hp.push({ g: prim.sph(0.055, 8, 6), c: cloudC, p: [0, 0.45, 0.145], s: [1, 1, 0.6] });
        hp.push({ g: prim.torus(0.25, 0.032, 5, 18), c: goldC, p: [0, 0.40, -0.02], r: [0.5, 0, 0] });
        /* 尾云金冠 */
        tp.push({ g: prim.torus(0.17, 0.034, 5, 16), c: goldC, p: [-0.06, 0.39, -0.95], r: [1.1, 0, 0] });
        clayStarParts(tp, -0.12, 0.57, -1.10, 0.10, goldHi, 0.03);
        /* 神光云轮（背/身周光轮 + 低亮柔光） */
        armorParts.push({ g: prim.torus(1.02, 0.046, 6, 26), c: goldC, p: [0, 1.54, -0.62], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.86, 0.028, 5, 24), c: goldHi, p: [0, 1.54, -0.60], r: [0.08, 0, 0] });
        for (var cr2 = 0; cr2 < 4; cr2++) {
          var cra = 0.35 + cr2 * Math.PI / 2;
          mythCloud(armorParts, Math.cos(cra) * 1.02, 1.54 + Math.sin(cra) * 1.02, -0.57, 0.66, cloudC, creamC, goldC);
        }
        auraParts.push({ g: prim.torus(1.12, 0.066, 6, 26), c: cloudC, p: [0, 1.54, -0.68], r: [0.08, 0, 0] });
        auraParts.push({ g: prim.torus(0.94, 0.045, 5, 24), c: cloudC, p: [0, 1.54, -0.72], r: [0.08, 0, 0] });
        mythCloud(auraParts, 0.68, 0.84, 0.30, 0.9, cloudC, cloudC, null);
        mythCloud(auraParts, -0.62, 1.66, -0.26, 0.8, cloudC, cloudC, null);
      }
      /* 至阶段：云光翼 + 飘带 + 星冠/星环 + 珠光（粉彩青/奶油/金，低亮柔光） */
      if (stage >= 4) {
        var pastelCyan = 0xA6DFEE, pastelSky = 0xC4E9F4, pastelCream = 0xFFF0D8, pastelGold = 0xFFE2A0;
        var wgeo = [], wageo = [];
        /* 云光翼（每翼 4 片圆润云羽 + 粉彩内芯 + 金尖） */
        mythWingLobe(wgeo, 0.44, 0.22, 0.00, 0.50, 0.16, 0.085, 0.72, 0.06, pastelCyan, pastelCream, goldC);
        mythWingLobe(wgeo, 0.62, 0.04, 0.00, 0.60, 0.17, 0.085, 0.42, 0.10, pastelCream, pastelCyan, goldHi);
        mythWingLobe(wgeo, 0.58, -0.16, -0.01, 0.54, 0.15, 0.080, 0.12, 0.14, pastelSky, pastelCream, goldC);
        mythWingLobe(wgeo, 0.40, -0.34, -0.02, 0.42, 0.13, 0.075, -0.16, 0.18, pastelCyan, pastelCream, goldHi);
        mythCloud(wgeo, 0.18, 0.10, 0.03, 0.70, pastelCyan, pastelCream, goldC);
        mythWingLobe(wageo, 0.46, 0.24, -0.09, 0.56, 0.19, 0.06, 0.74, 0.06, pastelCyan, null, null);
        mythWingLobe(wageo, 0.66, 0.04, -0.09, 0.66, 0.20, 0.06, 0.42, 0.10, pastelCream, null, null);
        mythWingLobe(wageo, 0.62, -0.18, -0.10, 0.60, 0.18, 0.06, 0.10, 0.14, pastelSky, null, null);
        mythWingLobe(wageo, 0.42, -0.38, -0.10, 0.46, 0.16, 0.055, -0.18, 0.18, pastelGold, null, null);
        var wgMat = merge(wgeo, { linear: true });
        var waMat = merge(wageo, { linear: true });
        for (var wsx = -1; wsx <= 1; wsx += 2) {
          var wg = new T.Group();
          wg.position.set(wsx * 0.24, 1.36, -0.22);
          if (wsx < 0) wg.scale.x = -1;
          wg.add(new T.Mesh(wgMat, clayMat));
          wg.add(new T.Mesh(waMat, clayAuraMat));
          wings.push(wg);
        }
        /* 大星环/背光（金+天青，双层星钉） */
        armorParts.push({ g: prim.torus(1.14, 0.050, 6, 28), c: goldC, p: [0, 1.60, -0.80], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.98, 0.032, 5, 26), c: pastelCyan, p: [0, 1.60, -0.78], r: [0.08, 0, 0] });
        armorParts.push({ g: prim.torus(0.82, 0.026, 5, 24), c: goldHi, p: [0, 1.60, -0.76], r: [0.08, 0, 0] });
        auraParts.push({ g: prim.torus(1.24, 0.072, 6, 28), c: pastelCyan, p: [0, 1.60, -0.86], r: [0.08, 0, 0] });
        auraParts.push({ g: prim.torus(0.92, 0.050, 5, 26), c: pastelGold, p: [0, 1.60, -0.84], r: [0.08, 0, 0] });
        for (var ss = 0; ss < 5; ss++) {
          var sa2 = 0.4 + ss * (Math.PI * 2 / 5);
          clayStarParts(armorParts, Math.cos(sa2) * 1.14, 1.60 + Math.sin(sa2) * 1.14, -0.70, 0.10, (ss % 2 ? pastelCyan : goldHi), 0.03);
        }
        /* 星冠 + 小星环 */
        clayStarParts(hp, 0, 0.58, 0.04, 0.17, goldHi, 0.04);
        hp.push({ g: prim.sph(0.062, 8, 6), c: pastelCyan, p: [0, 0.58, 0.09], s: [1, 1, 0.6] });
        clayStarParts(hp, 0.26, 0.48, 0.00, 0.09, pastelCyan, 0.028);
        clayStarParts(hp, -0.26, 0.48, 0.00, 0.09, goldC, 0.028);
        hp.push({ g: prim.torus(0.34, 0.035, 5, 22), c: goldC, p: [0, 0.64, -0.06], r: [0.22, 0, 0] });
        auraParts.push({ g: prim.torus(0.40, 0.050, 6, 22), c: pastelCyan, p: [0, 0.64, -0.09], r: [0.22, 0, 0] });
        /* 飘带（青/奶油/金，星尾） */
        for (var rb = -1; rb <= 1; rb += 2) {
          mythRibbon(armorParts, [[rb * 0.42, 1.36, -0.48], [rb * 0.66, 1.12, -0.86], [rb * 0.82, 0.76, -1.16], [rb * 0.90, 0.44, -1.34]], 0.075, [pastelCyan, pastelCream, goldHi], goldC, 0.11);
          mythRibbon(auraParts, [[rb * 0.44, 1.38, -0.54], [rb * 0.68, 1.14, -0.92], [rb * 0.84, 0.78, -1.22], [rb * 0.92, 0.46, -1.40]], 0.10, [pastelCyan, pastelCyan, pastelGold], goldHi, 0);
          /* 披肩长飘带（前侧短带） */
          mythRibbon(armorParts, [[rb * 0.34, 1.28, 0.32], [rb * 0.52, 1.04, 0.42], [rb * 0.62, 0.78, 0.36]], 0.060, [pastelCream, pastelCyan, goldC], goldHi, 0.08);
        }
        /* 珠光：大珍珠 + 云光珠 */
        armorParts.push({ g: prim.sph(0.12, 10, 8), c: pastelCream, p: [0.36, 1.74, 0.58], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.13, 0.026, 5, 16), c: goldC, p: [0.36, 1.74, 0.60], r: [0.2, 0.3, 0] });
        armorParts.push({ g: prim.sph(0.085, 9, 7), c: pastelCyan, p: [-0.42, 1.86, 0.30], s: [1, 1, 0.9] });
        armorParts.push({ g: prim.torus(0.095, 0.022, 5, 16), c: goldHi, p: [-0.42, 1.86, 0.32], r: [0.2, -0.3, 0] });
        /* 尾端星/云光 */
        clayStarParts(tp, -0.12, 0.60, -1.10, 0.15, goldHi, 0.04);
        tp.push({ g: prim.sph(0.065, 8, 6), c: pastelCyan, p: [-0.12, 0.60, -1.06], s: [1, 1, 0.6] });
        auraParts.push({ g: prim.sph(1, 10, 7), c: pastelCyan, p: [-0.12, 0.51, -1.14], s: [0.26, 0.22, 0.12] });
        auraParts.push({ g: prim.sph(1, 10, 7), c: pastelGold, p: [0.38, 1.76, 0.54], s: [0.20, 0.20, 0.10] });
        mythCloud(auraParts, 0.74, 0.68, -0.42, 0.95, pastelCyan, pastelCyan, null);
        mythCloud(auraParts, -0.66, 0.74, -0.60, 0.85, pastelGold, pastelCream, null);
      }
    }
    headGroup.add(new T.Mesh(merge(hp, { linear: true }), clayMat));
    headGroup.add(new T.Mesh(merge(eyeParts, { linear: true }), clayGlossVC));
    tailGroup.add(new T.Mesh(merge(tp, { linear: true }), clayMat));
    return mythPackage(root, inner, bodyParts, armorParts, auraParts, eyeParts, headGroup, tailGroup, wings, legs, opts, plan, stage, baby ? 1.05 : 2.2);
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
    /* v196：三角龙自动骨架程序步态（不走 AnimationMixer；Walk 1.4s / Run 0.78s） */
    if (u.rigged && u.rigged.heroTricera) {
      var tr = u.rigged;
      var dtT = tr.lastT == null ? 0.016 : Math.min(0.1, Math.max(0, t - tr.lastT));
      tr.lastT = t; tr.animTime += dtT;
      try { poseHeroTricera(tr, dtT, moving && !fly, speed, u.tired); } catch (eTrPose) {}
      if (tr.gearRoot) updateRigGear(rootObj);
      if (tr.decor) updateRigDecor(rootObj);
      return;
    }
    if (u.rigged && u.rigged.heroStego) {
      var sr = u.rigged;
      var dtS = sr.lastT == null ? 0.016 : Math.min(0.1, Math.max(0, t - sr.lastT));
      sr.lastT = t; sr.animTime += dtS;
      try { poseHeroStego(sr, dtS, moving && !fly, speed, u.tired); } catch (eStPose) {}
      if (sr.gearRoot) updateRigGear(rootObj);
      if (sr.decor) updateRigDecor(rootObj);
      return;
    }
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
      if (r.heroTrex) applyHeroTrexTweaks(r);
      if (fly && !u.tired && !r.heroTrex) applyRiggedFly(rootObj, u, r, t, moving, speed, opts, dt);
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
