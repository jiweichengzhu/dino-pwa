/* ===== 应用主控：路由 / 首页成长中心 / 顶栏 / 特效 / 进化庆祝 / PWA 安装提示 =====
 * 设计原则（蒙台梭利 + 游戏化）：
 *  1. 孩子自主选择（今天想做什么 / 推荐下一步）
 *  2. 每一次学习都有即时反馈（+XP 飘字 / 成长条 / 恐龙反应）
 *  3. 一点点进步 → 恐龙变强 → 外观进化（蛋→幼年→成年→机甲→究极）
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, SFX = window.SFX,
      Dino = window.Dino, Academy = window.Academy, Library = window.Library,
      Gacha = window.Gacha, Battle = window.Battle, Parent = window.Parent;

  /* v193：恐龙默认写实——默认停用黏土精灵（CLAY_ART_DEFAULT=true 可回滚 v192 黏土）；2D 走项目现有写实图：
     v193b 默认改走 assets/real/ 透明写实图（512 WebP，清底去水印；3 只打样与四象为写实 3D 离线渲染）；
     旧 sprite-opt 保留作最后回退；绝不默认回退 cute_sp / clay / 矢量。 */
  var CLAY_ART_DEFAULT = false;
  var SP_REAL_ADULT = { allosaur: 1, ankylo: 1, apato: 1, baryonyx: 1, brachio: 1, bronto: 1, camara: 1, carchar: 1, carnotaur: 1, centrosaur: 1, cerato: 1, chasmo: 1, compsognath: 1, deinonych: 1, dilopho: 1, diplodocus: 1, euoplo: 1, giganto: 1, gigantspino: 1, gorgosaur: 1, huayang: 1, irritator: 1, kentro: 1, lexovi: 1, mamenchi: 1, micro: 1, mononyk: 1, nodosaur: 1, nycto: 1, ornitho: 1, oviraptor: 1, pachy: 1, pentacera: 1, pinaco: 1, polacanth: 1, proto: 1, ptera: 1, pteranodon: 1, pterodactyl: 1, pyroraptor: 1, quetzal: 1, raptor: 1, saichania: 1, sinocera: 1, spino: 1, stego: 1, styraco: 1, sucho: 1, tarbosaur: 1, therizino: 1, tricera: 1, tuojiang: 1, tyranno: 1, utahraptor: 1, yongchuan: 1 };
  var CLAY_ASSET_SPECIES = { tricera: 1, stego: 1, raptor: 1, ankylo: 1, pterodactyl: 1, tyranno: 1, pteranodon: 1, baryonyx: 1, dilopho: 1, tuojiang: 1, pachy: 1, proto: 1, qinglong: 1, zhuque: 1, xuanwu: 1, baihu: 1 };
  var CLAY_STAGE34_SPECIES = { tyranno: 1, tricera: 1, stego: 1, raptor: 1, ankylo: 1, pteranodon: 1, pterodactyl: 1, baryonyx: 1, dilopho: 1, tuojiang: 1, pachy: 1, proto: 1, qinglong: 1, zhuque: 1, xuanwu: 1, baihu: 1 };
  function claySpriteUrl(speciesId, stage) {
    var sid = String(speciesId == null ? "" : speciesId);
    var st = Number(stage);
    if (!CLAY_ASSET_SPECIES[sid]) return "";
    if (st === 1) return "assets/clay/" + sid + "_juvenile.webp";
    if (st === 2) return "assets/clay/" + sid + "_adult.webp";
    if (st === 3 && CLAY_STAGE34_SPECIES[sid]) return "assets/clay/" + sid + "_mecha.webp";
    if (st === 4 && CLAY_STAGE34_SPECIES[sid]) return "assets/clay/" + sid + "_ultimate.webp";
    return "";
  }
  function clayPartnerSprite(speciesId, stage) { return claySpriteUrl(speciesId, stage); }
  /* v193b：写实图清底/去水印转向 assets/real/（512 透明 WebP）：
     54 物种 sp_<id>_adult.webp + 8 套 plan <plan>_{juvenile,adult,mecha,ultimate}.webp + egg.webp；
     霸王龙/三角龙/无齿翼龙 5 阶段与四象 4×4 阶段是写实 3D 离线渲染透明图（与 3D 同源、无水印）；
     其余旧图已清底去水印（保留本地 sprite-opt 作为最后回退，不退回黏土/cute_sp/矢量）。 */
  var REAL_NEW_DEFAULT = true;
  var REAL_NEW_DIR = "assets/real/";
  var REAL_NEW_MYTH = { qinglong: 1, zhuque: 1, xuanwu: 1, baihu: 1 };
  function realNewDir() { return REAL_NEW_DEFAULT ? REAL_NEW_DIR : "assets/sprite-opt/"; }
  function realNewExt() { return REAL_NEW_DEFAULT ? ".webp" : ".jpg"; }
  function realSpriteChain(speciesId, stage) {
    var sid = String(speciesId == null ? "" : speciesId);
    var sp = (D && D.SPECIES && D.SPECIES[sid]) || {};
    var plan = sp.plan || "ther";
    var st = Number(stage) || 0;
    var list = [];
    function add(u) { if (u && list.indexOf(u) < 0) list.push(u); }
    var dir = realNewDir(), ext = realNewExt();
    if (st <= 0) {
      if (REAL_NEW_DEFAULT) add("assets/real/egg.webp");
      add("assets/sprite-opt/egg.jpg");
    } else if (REAL_NEW_MYTH[sid]) {
      var sufM = st === 1 ? "juvenile" : (st === 2 ? "adult" : (st === 3 ? "mecha" : "ultimate"));
      if (REAL_NEW_DEFAULT) { add("assets/real/" + sid + "_" + sufM + ".webp"); add("assets/real/" + plan + "_" + sufM + ".webp"); }
      add("assets/sprite-opt/" + plan + "_" + sufM + ".jpg");
      add("assets/sprite-opt/" + plan + "_adult.jpg");
    } else if (st === 2) {
      if (SP_REAL_ADULT[sid]) {
        if (REAL_NEW_DEFAULT) add("assets/real/sp_" + sid + "_adult.webp");
        add("assets/sprite-opt/sp_" + sid + "_adult.jpg");
      }
      if (REAL_NEW_DEFAULT) add("assets/real/" + plan + "_adult.webp");
      add("assets/sprite-opt/" + plan + "_adult.jpg");
    } else {
      var suf = st === 1 ? "juvenile" : (st === 3 ? "mecha" : "ultimate");
      if (REAL_NEW_DEFAULT) add("assets/real/" + plan + "_" + suf + ".webp");
      add("assets/sprite-opt/" + plan + "_" + suf + ".jpg");
      if (REAL_NEW_DEFAULT) add("assets/real/" + plan + "_adult.webp");
      add("assets/sprite-opt/" + plan + "_adult.jpg");
      if (SP_REAL_ADULT[sid]) {
        if (REAL_NEW_DEFAULT) add("assets/real/sp_" + sid + "_adult.webp");
        add("assets/sprite-opt/sp_" + sid + "_adult.jpg");
      }
    }
    return list;
  }
  function realSpriteUrl(speciesId, stage) { var c = realSpriteChain(speciesId, stage); return c[0] || ""; }
  function artSpriteChain(speciesId, stage) {
    if (CLAY_ART_DEFAULT) { var cu = claySpriteUrl(speciesId, stage); return cu ? [cu] : []; }
    return realSpriteChain(speciesId, stage);
  }
  function artSpriteUrl(speciesId, stage) { var c = artSpriteChain(speciesId, stage); return c[0] || ""; }
  function artModeCls() { return CLAY_ART_DEFAULT ? "clay-partner-mode" : "real-partner-mode"; }
  function artImgLabel() { return CLAY_ART_DEFAULT ? " 黏土形象" : " 写实形象"; }
  function applyArtToMountElement(el, speciesId, stage) {
    if (!el) return false;
    var rd = el;
    if (!(rd.classList && rd.classList.contains("rdino"))) rd = el.querySelector ? el.querySelector(".rdino") : null;
    if (!rd) return false;
    var chain = artSpriteChain(speciesId, stage);
    if (!chain.length) return false;
    var img = rd.querySelector(".rdino-img");
    if (!img) return false;
    var failAttr = CLAY_ART_DEFAULT ? "data-clay-failed" : "data-real-failed";
    if (img.getAttribute(failAttr) === "1") return false;
    if (img.getAttribute("data-clay-orig-src") == null) {
      img.setAttribute("data-clay-orig-src", img.getAttribute("src") || "");
      img.setAttribute("data-clay-orig-alt", img.getAttribute("alt") || "");
    }
    var spName = (D && D.SPECIES && D.SPECIES[speciesId] && D.SPECIES[speciesId].name) || "";
    rd.classList.remove("clay-partner-mode", "real-partner-mode");
    rd.classList.add(artModeCls());
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = (spName || img.alt || "恐龙伙伴") + artImgLabel();
    var idx = 1;
    img.onerror = function () {
      if (idx < chain.length) { img.src = chain[idx++]; return; }
      img.onerror = null;
      img.setAttribute(failAttr, "1");
      if (!CLAY_ART_DEFAULT) img.setAttribute("data-clay-failed", "1");
      rd.classList.remove("clay-partner-mode", "real-partner-mode");
      var orig = img.getAttribute("data-clay-orig-src") || "";
      if (orig) img.src = orig;
      var oa = img.getAttribute("data-clay-orig-alt") || "";
      img.alt = oa;
    };
    img.setAttribute("data-clay-src", chain[0]);
    img.setAttribute("data-art-src", chain[0]);
    img.src = chain[0];
    return true;
  }
  function applyClayToMountElement(el, speciesId, stage) { return applyArtToMountElement(el, speciesId, stage); }
  /* 统一拦截所有静态 Dino.mount（伙伴页、图鉴、神兽阁、装扮/档案预览、战斗/同行等）：默认换成写实立绘，失败按写实回退链→原图（不退回矢量） */
  if (Dino && typeof Dino.mount === "function" && !Dino.__clayPatched) {
    var __clayOrigMount = Dino.mount;
    Dino.mount = function (container, opts) {
      var m = __clayOrigMount.apply(this, arguments);
      try {
        if (m && m.wrap && !m.enemy && opts && !opts.enemy) {
          var st = opts.stage != null ? opts.stage : 1;
          applyArtToMountElement(m.wrap, opts.spec || opts.speciesId || "", st);
        }
      } catch (eClayMount) {}
      return m;
    };
    Dino.__clayPatched = true;
  }
  var TABS = ["home", "world", "academy", "battle", "gacha", "library", "parent"];
  var curTab = "home";
  var toastTimer = 0;
  /* 进化庆祝是全局覆盖层：任何其它弹窗（宝箱/盲盒/家长面板）正开着时不能直接写，
     否则会把那个弹窗冲掉、按钮消失、游戏卡在弹窗状态。先排队，等弹窗关掉再补播。 */
  var pendingEvo = null;
  /* v159：恐龙大世界（世界融合）状态 */
  var worldMode = false, worldAtWorld = false, worldLaunching = false, worldOverlay = false, worldReturnCam = null;

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176a：统一圆润 SVG 图标（2.2 线 + 软填色，24/28；导航/关闭/书本/地图/问号/锁） */
  var UI_ICONS = {
    home: '<path d="M4 11.4 12 4.8l8 6.6V20a1 1 0 0 1-1 1h-4.4v-5.6H9.4V21H5a1 1 0 0 1-1-1z"/>',
    book: '<path d="M5 5.2A2.2 2.2 0 0 1 7.2 3H20v15.6H7.2A2.2 2.2 0 0 0 5 20.8z"/><path d="M5 18.6A2.2 2.2 0 0 1 7.2 16.4H20"/>',
    sword: '<path d="M14.6 4H20v5.4L10.2 19.2l-3-3z"/><path d="M6.2 18.8 4 21M11.6 8.4l4 4"/>',
    egg: '<path d="M12 3.2c3.9 0 7 5.7 7 10.6a7 7 0 0 1-14 0c0-4.9 3.1-10.6 7-10.6z"/><path d="M9.6 13.8c.4 1.4 1.3 2.4 2.4 2.4"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.6 2.3 4 5.3 4 8.6s-1.4 6.3-4 8.6c-2.6-2.3-4-5.3-4-8.6s1.4-6.3 4-8.6z"/>',
    users: '<circle cx="9" cy="8.2" r="3.1"/><path d="M3.4 19.6c.4-2.8 2.6-4.6 5.6-4.6s5.2 1.8 5.6 4.6"/><path d="M15.4 5.6a2.9 2.9 0 0 1 0 5.4M17.2 15.4c1.9.5 3.2 1.8 3.6 3.8"/>',
    map: '<path d="M3.6 6.8 9 4.4l6 2.4 5.4-2.4v12.8L15 19.6l-6-2.4-5.4 2.4z"/><path d="M9 4.4v12.8M15 6.8v12.8"/>',
    quiz: '<circle cx="12" cy="12" r="8.6"/><path d="M9.4 9.4a2.7 2.7 0 1 1 4.1 2.1c-.9.6-1.5 1.2-1.5 2.3"/><circle cx="12" cy="17" r=".9"/>',
    lock: '<rect x="5.2" y="10.4" width="13.6" height="9.6" rx="2.4"/><path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    play: '<path d="M8.4 5.4v13.2L19 12z"/>',
    star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4 1 5.7L12 16.7l-5.2 2.7 1-5.7-4.2-4 5.8-.8z"/>',
    check: '<path d="M5 12.6l4.4 4.4L19 7.6"/>',
    layers: '<path d="M12 4 3.6 8.4 12 12.8l8.4-4.4z"/><path d="M4.2 12.4 12 16.6l7.8-4.2M4.2 16.2 12 20.4l7.8-4.2"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.2"/>',
    eye: '<path d="M3.4 12s3.2-5.3 8.6-5.3S20.6 12 20.6 12s-3.2 5.3-8.6 5.3S3.4 12 3.4 12z"/><circle cx="12" cy="12" r="2.6"/>',
    speaker: '<path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/><path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.6a7.8 7.8 0 0 1 0 10.8"/>',
    ear: '<path d="M7.4 9.2a4.6 4.6 0 0 1 9.2.3c0 2.5-2 3.4-2.8 5.1-.5 1-.3 2.3-1.3 3.2-1.3 1.1-3.3.8-4.4-.4"/><path d="M10.2 9.5a2 2 0 0 1 3.8.6c0 1.3-1.2 1.8-1.6 2.8"/>',
    character: '<text x="12" y="16.4" text-anchor="middle" font-size="14" font-weight="800" font-family="PingFang SC,Microsoft YaHei,sans-serif" fill="currentColor" fill-opacity="1" stroke="none">字</text>',
    numbers: '<path d="M5 7.4h14M5 12h14M5 16.6h14"/><circle cx="8" cy="7.4" r="1.5"/><circle cx="13.6" cy="12" r="1.5"/><circle cx="16" cy="16.6" r="1.5"/>',
    keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2.5"/><path d="M6.6 10h1M10 10h1M13.4 10h1M16.8 10h1M8 14h8"/>',
    mic: '<rect x="9" y="3.5" width="6" height="10" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21M9 21h6"/>',
    gamepad: '<path d="M7.2 7.5h9.6a4 4 0 0 1 3.9 4.6l-.6 3.2a2.2 2.2 0 0 1-3.8 1.1l-1.6-1.7H9.3l-1.6 1.7a2.2 2.2 0 0 1-3.8-1.1l-.6-3.2a4 4 0 0 1 3.9-4.6z"/><path d="M7.8 10.4v3M6.3 11.9h3"/><circle cx="15.3" cy="10.8" r=".9"/><circle cx="17.2" cy="13" r=".9"/>',
    library: '<path d="M3.5 9.2 12 4l8.5 5.2"/><path d="M5.5 9.5v9M9.8 9.5v9M14.2 9.5v9M18.5 9.5v9M3.5 20h17"/>',
    island: '<path d="M3 18.5c2.8-2.6 6.2-3.6 9.5-3.2 3.4.4 6.3 1.5 8.5 3.2z"/><path d="M13.2 15.4c-.6-3.3.3-6.1 2.6-8.3"/><path d="M15.6 7c2.2-.2 3.9.9 4.7 2.9-2 .7-3.8.1-4.7-2.9zM15.4 7.4c-2.3-.4-4.1.4-5.2 2.2 2 .9 3.9.6 5.2-2.2z"/>',
    dino: '<path d="M4.2 16.4c1.4-2.8 3.9-4.1 6.6-4l1.5-3.2c.5-1 1.8-1.2 2.3-.2.4.9.1 2.1-.5 3.1l2.4.6c2.5.6 4 2.3 4 4.4 0 2.2-1.6 3.5-4 3.5H7.6c-2 0-3.6-.8-3.4-2.4z"/><circle cx="9.6" cy="12" r=".8" fill-opacity="1"/>',
    box: '<path d="M4 8.2 12 4l8 4.2v7.6L12 20l-8-4.2z"/><path d="M4 8.2 12 12.4l8-4.2M12 12.4V20"/>',
    story: '<path d="M5 5.2A2.2 2.2 0 0 1 7.2 3H20v15.6H7.2A2.2 2.2 0 0 0 5 20.8z"/><path d="M5 18.6A2.2 2.2 0 0 1 7.2 16.4H20"/><path d="M12.6 6.2l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.8-1.6.8.3-1.8-1.3-1.2 1.8-.3z"/>',
    ruler: '<rect x="3.2" y="8" width="17.6" height="8" rx="2"/><path d="M7.2 8v2.6M11 8v1.8M14.8 8v2.6M18.2 8v1.8"/>',
    compass: '<circle cx="12" cy="12" r="8.6"/><path d="M14.8 9.2 13 13l-3.8 1.8L11 11z"/>',
    search: '<circle cx="10.6" cy="10.6" r="6.1"/><path d="M15.2 15.2 20 20"/>',
    puzzle: '<path d="M9.8 4.4h2.4a1.5 1.5 0 0 1 0 3h-.5v2.2h2.2v-.5a1.5 1.5 0 0 1 3 0v2.4h2.5v8.1h-8.1v-2.5H9a1.5 1.5 0 0 1 0-3h.6V9.6H7.4V8.2a1.6 1.6 0 0 1 2.4-1.4z"/>',
    link: '<path d="M10 14a3.8 3.8 0 0 0 5.4 0l2.8-2.8a3.8 3.8 0 0 0-5.4-5.4l-1.3 1.3"/><path d="M14 10a3.8 3.8 0 0 0-5.4 0l-2.8 2.8a3.8 3.8 0 0 0 5.4 5.4l1.3-1.3"/>',
    bone: '<path d="M7 12h10"/><circle cx="6" cy="10" r="2"/><circle cx="6" cy="14" r="2"/><circle cx="18" cy="10" r="2"/><circle cx="18" cy="14" r="2"/>',
    run: '<circle cx="14.6" cy="5.2" r="1.9"/><path d="M13 8.2 9.8 11l3 1.6-1.4 4.2-2.8 2.4M13 8.2l3.4 2.2 2.4-.6M12.8 12.6l3.2 3.4 1.6 3.6M9.8 11 6.4 9.6"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.2"/><circle cx="8.4" cy="8.4" r="1"/><circle cx="15.6" cy="8.4" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="8.4" cy="15.6" r="1"/><circle cx="15.6" cy="15.6" r="1"/>',
    gomoku: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/><circle cx="9.3" cy="9.3" r="1.7"/><circle cx="14.7" cy="14.7" r="1.7"/>',
    shirt: '<path d="M8.6 4.2 5 6.4l2 3.5 1.8-1V20h6.4V8.9l1.8 1 2-3.5-3.6-2.2a3 3 0 0 1-6.8 0z"/>',
    target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1" fill-opacity="1"/>',
    sparkle: '<path d="M12 3.5 14 9.4l5.9 2-5.9 2-2 5.9-2-5.9-5.9-2 5.9-2z"/>',
    flame: '<path d="M12 3.6c1.2 3 4.8 4.9 4.8 9.2A4.8 4.8 0 0 1 12 17.6a4.8 4.8 0 0 1-4.8-4.8c0-2 .9-3.4 2-4.7.4 1.3.9 2 1.7 2.5-.3-2.5.3-4.7 1.1-7z"/><path d="M9.4 18.4h5.2"/>',
    pencil: '<path d="M4.5 19.5l4.3-1 9.8-9.8-3.3-3.3-9.8 9.8z"/><path d="M13.8 6.9l3.3 3.3M4.5 19.5l.9-3.9"/>',
    seedling: '<path d="M12 20v-8.2"/><path d="M12 13.2c-3.2.2-5.3-1.5-5.8-4.6 3-.1 5.2 1.4 5.8 4.6zM12 11.4c2.7-.2 4.6-1.7 5.2-4.4-2.7-.1-4.6 1.3-5.2 4.4z"/>',
    bulb: '<path d="M9.2 17.2h5.6M10.2 20h3.6M12 3.8a5.5 5.5 0 0 0-3.4 9.8c.6.5 1 1.2 1.2 2h4.4c.2-.8.6-1.5 1.2-2A5.5 5.5 0 0 0 12 3.8z"/>',
    restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 5v4.5H9"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
    upload: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 20h14"/>',
    chart: '<path d="M4 20V5M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    step: '<path d="M7 5v14M10.5 12l8.5-6v12z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    trash: '<path d="M5.5 7h13M9.5 7V4.8h5V7M7.2 7l.9 12.2h7.8L16.8 7M10.2 10.2v6M13.8 10.2v6"/>'
  };
  UI_ICONS.talk = UI_ICONS.mic; UI_ICONS.chest = UI_ICONS.box; UI_ICONS.reading = UI_ICONS.book;
  /* v182b：装扮槽位 + 技能形态 SVG 图标（不用 emoji） */
  (function () {
    var extra = {
      hat: '<path d="M4 14.2c2.2-1.2 4.8-1.8 8-1.8s5.8.6 8 1.8"/><path d="M7 13.2V8.8c0-1.1.9-2 2-2h6c1.1 0 2 .9 2 2v4.4"/><path d="M12 6.8V4.6"/>',
      scarf: '<path d="M5 8.2c2.2 1 4.5 1.5 7 1.5s4.8-.5 7-1.5"/><path d="M7 9.6c1.8.6 3.3 1.9 3.8 3.7l1 4.3-3.4.8-1.1-4.6c-.3-1.5-.5-3-.3-4.2z"/><path d="M17 10.4l1.2 6.4-2.8.5-1.4-4.8"/>',
      backpack: '<rect x="6" y="8" width="12" height="12" rx="4"/><path d="M9 8V6.8a3 3 0 0 1 6 0V8"/><path d="M9 13.2h6v4H9z"/><path d="M9 11.2h6"/>',
      shoes: '<path d="M4 15.2c2.7 0 4.1-1 5.6-3l1.1 1.7c1.8 2.5 4.3 2.9 7.1 2.9 1.2 0 2.2.8 2.2 1.9v1.1H4z"/><path d="M4.6 18.6h15"/>',
      cape: '<path d="M8 4.4c4 1.2 8 1.2 12 0l1.4 13.4c-2.5 1.4-5 1.8-7.8 1.8s-5.3-.4-7.8-1.8z"/><path d="M9.4 6c1.7 1.6 3.4 2.2 5.4 2.2"/>',
      wind: '<path d="M4 9h9a2.6 2.6 0 1 0-2.4-3.6"/><path d="M4 13h13a2.6 2.6 0 1 1-2.4 3.6"/><path d="M4 17h5.5"/>',
      fire: UI_ICONS.flame,
      tide: '<path d="M12 3.5c3.2 4.2 5 7 5 9.6a5 5 0 0 1-10 0c0-2.6 1.8-5.4 5-9.6z"/><path d="M9 14.6c.6 1.2 1.6 1.8 3 1.8"/>',
      rock: '<path d="M5 16.2 8 8l5-3 5 4 1 7-4 3H9z"/><path d="M8 8l4 4 6-3"/>',
      nature: '<path d="M12 20v-8"/><path d="M12 13c-3.2.2-5.3-1.5-5.8-4.6 3-.1 5.2 1.4 5.8 4.6zM12 11c2.7-.2 4.6-1.7 5.2-4.4-2.7-.1-4.6 1.3-5.2 4.4z"/>'
    };
    Object.keys(extra).forEach(function (k) { UI_ICONS[k] = extra[k]; });
    UI_ICONS.vest = UI_ICONS.shirt;
  })();
  function uiIcon(name) {
    var body = UI_ICONS[name] || UI_ICONS.quiz;
    return '<svg class="ui-svg" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + "</svg>";
  }
  /* v176c：蛋阶段暖底黏土风 SVG 蛋（伙伴页 + 顶栏头像）；v177 再统一替换全部阶段资产 */
  function clayEggSVG(idSuffix) {
    var gid = "clayEggGrad" + (idSuffix || "A");
    return '<svg class="clay-egg-art" viewBox="0 0 160 160" role="img" aria-label="恐龙蛋">' +
      '<defs><radialGradient id="' + gid + '" cx="38%" cy="26%" r="82%"><stop offset="0" stop-color="#FFFDF8"/><stop offset="0.52" stop-color="#FFEBD6"/><stop offset="0.86" stop-color="#FFD2AE"/><stop offset="1" stop-color="#F3B58A"/></radialGradient></defs>' +
      '<ellipse cx="80" cy="141" rx="46" ry="10" fill="rgba(138,80,40,.18)"/>' +
      '<path d="M80 19c27 0 48 38 48 71 0 27-21 45-48 45s-48-18-48-45c0-33 21-71 48-71z" fill="url(#' + gid + ')" stroke="#D98E5C" stroke-width="3.2"/>' +
      '<path d="M52 67c6-22 17-36 28-40" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" fill="none" opacity=".85"/>' +
      '<circle cx="63" cy="94" r="9" fill="#FFB287" opacity=".8"/><circle cx="96" cy="76" r="7" fill="#FFC8A3" opacity=".9"/><circle cx="102" cy="108" r="10" fill="#F7A374" opacity=".75"/><circle cx="58" cy="118" r="5" fill="#FFD3B2"/>' +
      '<path d="M66 128c5 4 11 6 14 6s9-2 14-6" stroke="#B97145" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55"/>' +
    '</svg>';
  }
  window.UI = { icon: uiIcon, icons: UI_ICONS, clayEgg: clayEggSVG };
  function applyUiChrome() {
    var map = { home: "home", world: "map", academy: "book", battle: "sword", gacha: "egg" };
    var tabs = document.querySelectorAll("#tabbar .tab");
    Array.prototype.forEach.call(tabs, function (tab) {
      var k = tab.getAttribute("data-tab");
      var ico = tab.querySelector(".tab-ico");
      if (ico && map[k] && !ico.querySelector("svg")) ico.innerHTML = uiIcon(map[k]);
    });
    var lock = document.getElementById("btnParent");
    if (lock && !lock.querySelector("svg")) lock.innerHTML = uiIcon("lock");
  }
  function stageInfo(stage) { return D.STAGES[stage] || D.STAGES[0]; }
  function pct(a, b) { return b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0; }

  function ensureWorldHomeBtn() {
    var b = document.getElementById("worldHomeBtn");
    if (b) return b;
    if (!document.body || !document.createElement) return null;
    b = document.createElement("button");
    b.id = "worldHomeBtn";
    b.type = "button";
    b.className = "world-home-btn";
    b.hidden = true;
    b.setAttribute("aria-label", "回大世界");
    b.textContent = "← 回大世界";
    try { b.style.minHeight = "44px"; b.style.minWidth = "44px"; b.style.zIndex = "9999"; } catch (eBtnS) {}
    b.addEventListener("click", function () {
      try { if (window.SFX) SFX.click(); } catch (e) {}
      if (worldMode) App.returnToWorld();
    });
    document.body.appendChild(b);
    return b;
  }
  function worldSyncChrome() {
    var bar = document.getElementById("tabbar");
    if (bar) bar.style.display = worldMode ? "none" : "";
    if (!worldMode) {
      try { if (window.Sandbox && typeof window.Sandbox._exitWorldFullscreen === "function") window.Sandbox._exitWorldFullscreen(); } catch (eFsX) {}
      try {
        if (document.documentElement && document.documentElement.classList) { document.documentElement.classList.remove("world-immersive"); document.documentElement.classList.remove("world-fs-native"); }
        if (document.body && document.body.classList) { document.body.classList.remove("world-immersive"); document.body.classList.remove("world-fs-native"); }
      } catch (eFsY) {}
    }
    var btn = ensureWorldHomeBtn();
    var showHome = !!(worldMode && !worldAtWorld && !worldLaunching);
    if (btn) btn.hidden = !showHome;
    var body = document.body;
    if (body && body.classList) {
      body.classList.toggle("world-mode", !!worldMode);
      body.classList.toggle("world-subgame", !!(showHome && !worldOverlay));
    }
  }
  function worldCleanupSubgames() {
    var w = window;
    try { if (Battle && typeof Battle.cleanup === "function") Battle.cleanup(); } catch (e) {}
    try { if (w.Command && w.Command.cleanup) w.Command.cleanup(); } catch (e1) {}
    try { if (w.CodeMaze && w.CodeMaze.stop) w.CodeMaze.stop(); } catch (e2) {}
    try { if (w.Monopoly && w.Monopoly.stop) w.Monopoly.stop(); } catch (e3) {}
    try { if (w.Gomoku && w.Gomoku.stop) w.Gomoku.stop(); } catch (e4) {}
    try { if (w.Dungeon && w.Dungeon.exit) w.Dungeon.exit(); } catch (e5) {}
    try { if (w.Island && w.Island.exit) w.Island.exit(); } catch (e6) {}
    try { if (w.EatGame && w.EatGame.exit) w.EatGame.exit(); } catch (e7) {}
    try { if (w.Dino && w.Dino.stopAll) w.Dino.stopAll(); } catch (e8) {}
    try { if (w.Olympic && w.Olympic.cleanup) w.Olympic.cleanup(); else if (w.Olympic && w.Olympic.exit) w.Olympic.exit(); } catch (e9) {}
    try { if (w.Express && w.Express.stop) w.Express.stop(); } catch (e10) {}
    try { if (w.StoryMath && w.StoryMath.stop) w.StoryMath.stop(); } catch (e11) {}
    try { if (w.FoodWeb && w.FoodWeb.stop) w.FoodWeb.stop(); } catch (e12) {}
    try { if (w.Fossil && w.Fossil.stop) w.Fossil.stop(); } catch (e13) {}
    try { if (w.Myth && w.Myth.stop) w.Myth.stop(); } catch (e14) {}
    try { if (w.Gacha && w.Gacha.close) w.Gacha.close(); } catch (e15) {}
  }

  var App = {
    go: function (tab) {
      /* v195：大世界成为唯一游戏主入口；底部只留「大世界」「我的」；旧学院/冒险/孵化/图书馆路由重定向到大世界 */
      if (tab === "world") { App.openWorld({ gesture: true }); return; }
      /* v195：子游戏内旧模块的返回/旧页跳转统一回大世界原地，不再落到旧独立页 */
      if (worldMode && !worldLaunching && !worldAtWorld) { App.returnToWorld(); return; }
      if (tab === "academy" || tab === "battle" || tab === "gacha" || tab === "library") { App.openWorldAt(tab); return; }
      if (tab !== "home" && tab !== "parent" && tab !== "partner") return;
      if (worldMode && !worldLaunching) { App.returnToWorld(); return; }
      curTab = tab;
      worldCleanupSubgames();
      if (window.Sandbox && window.Sandbox.stop) window.Sandbox.stop();
      Dino.stopAll();
      if (tab === "partner") { App.openPartner(); return; }
      var bar = document.getElementById("tabbar");
      if (bar && bar.querySelectorAll) bar.querySelectorAll(".tab").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === (tab === "parent" ? "home" : tab)); });
      var fn = { home: renderHome, parent: Parent.render }[tab];
      fn();
      worldSyncChrome();
      window.scrollTo(0, 0);
    },

    /* v195：旧路由/入口收口——重定向到大世界对应建筑/入口；无世界环境时给引导卡 */
    openWorldAt: function (tab) {
      var map = { academy: "academy", library: "academy_library", battle: "training", gacha: "hatchery", training: "training", hatchery: "hatchery" };
      var key = map[tab] || tab;
      if (!window.Sandbox || typeof window.Sandbox.render !== "function" || !window.G3D || !window.G3D.ready) { App.showWorldGuide(tab); return; }
      window.__sbPendingFocus = key;
      App.openWorld({ auto: true });
    },
    showWorldGuide: function (tab) {
      var names = { academy: "学院屋", library: "学院屋 · 图书馆", battle: "训练场", gacha: "孵化园", training: "训练场", hatchery: "孵化园" };
      var nm = names[tab] || "大世界";
      var el = document.getElementById("view");
      if (!el) return;
      worldMode = false; worldAtWorld = false; worldLaunching = false; worldOverlay = false; worldSyncChrome();
      el.innerHTML = '<div class="view home-v175"><div class="card" style="text-align:center;padding:24px 16px">' +
        '<div style="font-size:40px">🌍</div><h2>已搬到大世界 · ' + esc(nm) + '</h2>' +
        '<div class="sub">这个入口已经整合进恐龙大世界啦！所有学习、养成、冒险和玩法都在大世界里的建筑/点位里。</div>' +
        '<button class="btn blue block" id="btnGuideWorld" type="button" style="margin-top:14px">🌍 进入大世界</button></div></div>';
      var b = document.getElementById("btnGuideWorld");
      if (b) b.addEventListener("click", function () { SFX.click(); App.openWorld({ gesture: true }); });
      window.scrollTo(0, 0);
    },

    /* ---------- v175：伙伴 / 我的恐龙（原恐龙成长中心迁入） ---------- */
    openPartner: function () {
      Battle.cleanup();
      if (window.Command && window.Command.cleanup) window.Command.cleanup();
      if (window.CodeMaze && window.CodeMaze.stop) window.CodeMaze.stop();
      if (window.Monopoly && window.Monopoly.stop) window.Monopoly.stop();
      if (window.Sandbox && window.Sandbox.stop) window.Sandbox.stop();
      if (window.Gomoku && window.Gomoku.stop) window.Gomoku.stop();
      if (window.Dungeon && window.Dungeon.exit) window.Dungeon.exit();
      if (window.Island && window.Island.exit) window.Island.exit();
      if (window.EatGame && window.EatGame.exit) window.EatGame.exit();
      Dino.stopAll();
      if (!worldMode) { worldMode = false; worldAtWorld = false; worldOverlay = false; worldLaunching = false; worldSyncChrome(); }
      curTab = "partner";
      var bar = document.getElementById("tabbar");
      if (bar && bar.querySelectorAll) bar.querySelectorAll(".tab").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === "home"); });
      renderPartner();
      worldSyncChrome();
      try { window.scrollTo(0, 0); } catch (e) {}
      return true;
    },

    /* ---------- v159：恐龙大世界（唯一世界入口） ---------- */
    openWorld: function (opts) {
      opts = opts || {};
      if (!window.Sandbox || typeof window.Sandbox.render !== "function") { App.toast("大世界暂时打不开，请刷新再试"); return; }
      worldMode = true; worldAtWorld = true; worldLaunching = false; worldOverlay = false;
      curTab = "home";
      /* v195：默认启动自动进大世界不强求原生全屏（仅用户手势时请求）；始终开启沉浸模式；世界内显示全屏按钮 */
      try { if (window.Sandbox._enterWorldFullscreen) window.Sandbox._enterWorldFullscreen({ requestNative: !!opts.gesture }); } catch (eFs) {}
      worldSyncChrome();
      try {
        window.Sandbox.render();
      } catch (e) {
        worldMode = false; worldAtWorld = false; worldSyncChrome();
        throw e;
      }
      try { window.scrollTo(0, 0); } catch (e2) {}
    },
    closeWorld: function () {
      if (window.Sandbox && window.Sandbox.stop) { try { window.Sandbox.stop(); } catch (e) {} }
      worldCleanupSubgames();
      worldMode = false; worldAtWorld = false; worldLaunching = false; worldOverlay = false;
      worldSyncChrome();
      App.go("home");
    },
    launchWorldGame: function (fn) {
      if (typeof fn !== "function") return;
      /* v195：保存进子游戏前的大世界镜头，退出回世界时恢复原地/原镜头 */
      if (!worldReturnCam) { try { worldReturnCam = (window.Sandbox && window.Sandbox._cam) ? window.Sandbox._cam() : null; } catch (eCam0) {} }
      /* 启动前确保世界状态已保存、世界 3D/计时器已停 */
      if (window.Sandbox && window.Sandbox.stop) { try { window.Sandbox.stop(); } catch (e0) {} }
      worldCleanupSubgames();
      worldMode = true; worldAtWorld = false; worldOverlay = false; worldLaunching = true;
      worldSyncChrome();
      var finishLaunch = function () {
        worldLaunching = false;
        var ov = document.getElementById("overlayRoot");
        var view = document.getElementById("view");
        var hasOverlay = !!(ov && String(ov.innerHTML || "").trim());
        var stillWorld = !!(view && view.querySelector && view.querySelector(".sb3d-wrap"));
        if (stillWorld && hasOverlay) {
          worldOverlay = true;
          worldSyncChrome();
        } else if (stillWorld) {
          worldOverlay = false;
          App.returnToWorld();
          return;
        } else {
          worldOverlay = false;
          worldSyncChrome();
        }
        try { window.scrollTo(0, 0); } catch (e2) {}
      };
      var ret = null, thrown = null;
      try { ret = fn(); } catch (e) { thrown = e; }
      if (thrown) {
        if (window.console && console.warn) console.warn("world launch:", thrown && thrown.message);
        App.returnToWorld();
        return;
      }
      /* 异步模块（返回 Promise）：等它落定再判断；启动期间保持 worldLaunching，不回滚大世界 */
      if (ret && typeof ret.then === "function") {
        worldLaunching = true;
        worldSyncChrome();
        ret.then(function () { finishLaunch(); }, function (err) {
          if (window.console && console.warn) console.warn("world launch async:", err && err.message);
          finishLaunch();
        });
        return;
      }
      finishLaunch();
    },
    returnToWorld: function () {
      /* 清理：Battle.cleanup / Command.cleanup / CodeMaze.stop / Monopoly.stop / Gomoku.stop / Dungeon.exit / Island.exit / EatGame.exit / Dino.stopAll */
      worldCleanupSubgames();
      if (worldOverlay) {
        var ov = document.getElementById("overlayRoot");
        if (ov) { try { ov.innerHTML = ""; } catch (e) {} }
      }
      worldOverlay = false; worldLaunching = false;
      worldMode = true; worldAtWorld = true;
      curTab = "home";
      worldSyncChrome();
      if (window.Sandbox && typeof window.Sandbox.render === "function") {
        try {
          window.Sandbox.render();
        } catch (e1) {
          worldMode = false; worldAtWorld = false; worldSyncChrome();
          try { App.go("home"); } catch (e2) {}
          return;
        }
        var camR = worldReturnCam; worldReturnCam = null;
        if (camR && window.Sandbox._setCam) {
          setTimeout(function () { try { if (worldMode && window.Sandbox && window.Sandbox._setCam) window.Sandbox._setCam(camR); } catch (eCamR) {} }, 650);
        }
      }
      try { window.scrollTo(0, 0); } catch (e3) {}
    },
    /* v195：伙伴/我的恐龙在孵化园内以统一外壳展示（不再回到旧独立页） */
    openPartnerInWorld: function () {
      worldCleanupSubgames();
      if (window.Sandbox && window.Sandbox.stop) { try { window.Sandbox.stop(); } catch (e0) {} }
      worldMode = true; worldAtWorld = false; worldOverlay = false; worldLaunching = false; curTab = "partner";
      renderPartner();
      worldSyncChrome();
      try { window.scrollTo(0, 0); } catch (eP) {}
      return true;
    },

    _worldState: function () { return { mode: worldMode, atWorld: worldAtWorld, overlay: worldOverlay, launching: worldLaunching }; },
    _homeInfo: function () { return homeInfo(); },
    _openPartner: function () { return App.openPartner(); },
    openAdvDress: openAdvDress,
    closeAdvDress: closeAdvDress,
    refreshAdventurerLook: refreshAdventurerLook,
    _advDressOpen: function () { return advDressOpenFlag && !!document.getElementById("advDressOverlay"); },
    _advDressSlot: function () { return advDressSlot; },

    toast: function (msg) {
      var t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
    },

    refreshHeader: function () {
      var st = S.state;
      document.getElementById("hdrStarsNum").textContent = st.stars;
      document.getElementById("hdrLayerNum").textContent = st.layer;
      var a = S.getActive();
      var icons = ["🥚", "🐣", "🦖", "🤖", "🌟"];
      var brandEmoji = document.getElementById("brandEmoji");
      if (brandEmoji) {
        var shownSt = a ? S.shownStage(a) : 0;
        var brandChain = a ? artSpriteChain(a.id, shownSt) : [];
        var brandUrl = brandChain[0] || "";
        var brandCls = CLAY_ART_DEFAULT ? "clay-brand-art" : "real-brand-art";
        var brandWrapCls = CLAY_ART_DEFAULT ? "brand-emoji-clay" : "brand-emoji-real";
        if (brandUrl) {
          brandEmoji.classList.remove("brand-emoji-egg", "brand-emoji-clay", "brand-emoji-real");
          brandEmoji.classList.add(brandWrapCls);
          brandEmoji.innerHTML = '<img class="' + brandCls + '" src="' + brandUrl + '" alt="' + esc((D.SPECIES[a.id] && D.SPECIES[a.id].name) || "恐龙伙伴") + artImgLabel() + '">';
          var cbImg = brandEmoji.querySelector("." + brandCls);
          if (cbImg) cbImg.addEventListener("error", function () {
            brandEmoji.classList.remove("brand-emoji-clay", "brand-emoji-real");
            if (shownSt === 0) { brandEmoji.innerHTML = clayEggSVG("Brand"); brandEmoji.classList.add("brand-emoji-egg"); }
            else { brandEmoji.textContent = icons[shownSt] || "🦖"; }
          });
        } else if (shownSt === 0) {
          brandEmoji.classList.remove("brand-emoji-clay", "brand-emoji-real");
          brandEmoji.innerHTML = clayEggSVG("Brand");
          brandEmoji.classList.add("brand-emoji-egg");
        } else {
          brandEmoji.classList.remove("brand-emoji-egg", "brand-emoji-clay", "brand-emoji-real");
          brandEmoji.textContent = icons[shownSt] || "🦖";
        }
      }
      var sub = document.querySelector(".brand-text small");
      if (sub) sub.textContent = "冒险家 · 恐龙生态 · 探索成长" + (st.godMode ? " · 🧪调试" : "");
    },

    starBurst: function () {
      var fx = document.getElementById("fxLayer");
      var star = document.createElement("div");
      star.className = "fx-star";
      star.textContent = "⭐";
      star.style.left = (30 + Math.random() * 40) + "vw";
      star.style.top = (40 + Math.random() * 20) + "vh";
      fx.appendChild(star);
      setTimeout(function () { if (star.parentNode) star.parentNode.removeChild(star); }, 1100);
      var pill = document.getElementById("hdrStars");
      pill.classList.remove("bump");
      void pill.offsetWidth;
      pill.classList.add("bump");
      this.refreshHeader();
    },

    /** 即时反馈：在学习位置飘出 +XP */
    floatXP: function (text, el) {
      try {
        var host = el || document.getElementById("homeDino") || document.getElementById("dinoHit") || document.body;
        var r = host.getBoundingClientRect ? host.getBoundingClientRect() : { left: window.innerWidth / 2, top: 200, width: 0 };
        var fx = document.getElementById("fxLayer");
        var d = document.createElement("div");
        d.className = "xp-float";
        d.textContent = text;
        d.style.left = (r.left + (r.width || 120) / 2 - 20 + (Math.random() * 30 - 15)) + "px";
        d.style.top = (r.top + 12) + "px";
        fx.appendChild(d);
        setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1000);
      } catch (e) {}
    },

    /** 进化庆祝（全局覆盖层）：阶段升级时调用 */
    evoCelebrate: function (dino, fromStage, toStage) {
      var to = stageInfo(toStage), from = stageInfo(fromStage);
      var ov = document.getElementById("overlayRoot");
      // 已经有别的弹窗开着：排队，别覆盖它（否则那个弹窗的按钮会消失，孩子被卡住）
      if (ov && String(ov.innerHTML || "").trim()) { pendingEvo = [dino, fromStage, toStage]; return; }
      var praise = [
        "每一道题的努力，都在让 {n} 变强！",
        "{n} 听见了你的读书声，长大了一点点！",
        "你坚持思考，{n} 也进化了！",
        "小小的进步累积起来，就是了不起的成长！"
      ];
      var name = dino && dino.name ? dino.name : "你的恐龙";
      var line = praise[Math.min(praise.length - 1, toStage % praise.length)].replace("{n}", name);
      ov.innerHTML =
        '<div class="evo-overlay"><div class="evo-card">' +
          '<div class="evo-ico">' + (to.icon || "🌟") + "</div>" +
          "<h2>🎉 进化成功！</h2>" +
          '<div class="evo-path"><span class="old">' + (from.icon || "") + " " + from.name + '</span><span class="arrow">→</span><span class="new">' + (to.icon || "") + " " + to.name + "</span></div>" +
          '<div class="evo-sub">' + esc(line) + "</div>" +
          '<div class="evo-reward">' + (S.stageNeed(toStage) == null ? "🌈 已到达最终形态：究极进化体！" : "下一形态需累计 " + S.stageNeed(toStage) + " XP") + "</div>" +
          '<button class="btn block evo-close" id="evoOk">太棒了！</button>' +
        "</div></div>";
      var flash = document.createElement("div");
      flash.className = "evo-flash";
      document.getElementById("fxLayer").appendChild(flash);
      setTimeout(function () { if (flash.parentNode) flash.parentNode.removeChild(flash); }, 700);
      App.confetti();
      try { SFX.win(); } catch (e) {}
      var close = function () {
        document.getElementById("overlayRoot").innerHTML = "";
        /* v153：只有当前真的停在首页才重画首页；在小岛/大吃小/沙盒等子页面时关掉进化卡不能把人踢回首页 */
        var hv = document.querySelector ? document.querySelector("#view .home-v175, #view .home-v144") : null;
        if (curTab === "home" && hv) renderHome();
        else if (curTab === "partner") renderPartner();
      };
      var b = document.getElementById("evoOk");
      if (b) b.addEventListener("click", close);
      /* v113：6 秒兜底只关「自己这张卡」。原来只查 #evoOk 是否存在——
       * 若 6 秒内又进化一次，旧定时器会把新卡片提前关掉，孩子看不到第二次进化的内容。 */
      setTimeout(function () { if (b && b.isConnected) close(); }, 6000);
    },

    /** 弹窗关闭后补播排队的进化庆祝（宝箱/盲盒关闭时调用） */
    flushPendingOverlay: function () {
      if (!pendingEvo) return;
      var a = pendingEvo;
      pendingEvo = null;
      App.evoCelebrate(a[0], a[1], a[2]);
    },

    hearts: function () {
      var fx = document.getElementById("fxLayer");
      var icons = ["❤️", "💛", "💚", "💙", "💜"];
      for (var i = 0; i < 6; i++) {
        var h = document.createElement("div");
        h.className = "fx-heart";
        h.textContent = icons[i % icons.length];
        h.style.left = (28 + Math.random() * 44) + "vw";
        h.style.top = (28 + Math.random() * 28) + "vh";
        fx.appendChild(h);
        (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1500); })(h);
      }
    },

    confetti: function () {
      var fx = document.getElementById("fxLayer");
      var colors = ["#ffc94d", "#5edb8a", "#5aa7ff", "#ff6b76", "#b06bff", "#ff9d2e", "#ff8ae2"];
      for (var i = 0; i < 26; i++) {
        var c = document.createElement("div");
        c.className = "fx-confetti";
        c.style.left = (Math.random() * 100) + "vw";
        c.style.top = "-20px";
        c.style.background = colors[i % colors.length];
        c.style.animationDelay = (Math.random() * 0.5) + "s";
        fx.appendChild(c);
        (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600); })(c);
      }
    }
  };

  /* ---------- 首页成长中心 ---------- */
  function growthRoad(stage, xp, speciesId) {
    var html = '<div class="growth-road">';
    D.STAGES.forEach(function (s, i) {
      var cls = i < stage ? "done" : (i === stage ? "current" : "future");
      var gsCl = speciesId ? artSpriteUrl(speciesId, i) : "";
      var icoCls = CLAY_ART_DEFAULT ? "gs-clay-ico" : "gs-real-ico";
      var icoHtml = gsCl
        ? '<img class="' + icoCls + '" src="' + gsCl + '" alt="' + esc(s.name) + (CLAY_ART_DEFAULT ? "黏土形象" : "写实形象") + '" data-gs-fb="' + esc(s.icon) + '" loading="lazy" decoding="async">'
        : s.icon;
      html += '<div class="growth-stage ' + cls + '"><span class="gs-ico">' + icoHtml + "</span>" + s.name + "</div>";
    });
    html += "</div>";
    var cur = stageInfo(stage), need = S.stageNeed(stage);
    var prev = stage > 0 ? (S.stageNeed(stage - 1) || 0) : 0;
    var p = need ? pct(Math.max(0, xp - prev), Math.max(1, need - prev)) : 100;
    html += '<div class="growth-xp"><div class="bar"><i style="width:' + p + '%"></i></div><small>' +
      (need ? "进化还需 " + Math.max(0, need - xp) + " XP" : "最终形态 ✨") + "</small></div>";
    return html;
  }

  function domainRows() {
    var defs = [
      { k: "pinyin", n: "拼音", ic: uiIcon("speaker") },
      { k: "char", n: "识字", ic: uiIcon("character") },
      { k: "poem", n: "古诗", ic: uiIcon("story") },
      { k: "reading", n: "阅读", ic: uiIcon("book") },
      { k: "math", n: "数学", ic: uiIcon("numbers") }
    ];
    return defs.map(function (d) {
      var st = (S.state.stats || {})[d.k] || { ok: 0, no: 0 };
      var n = st.ok + st.no;
      var p = n ? Math.round(st.ok / n * 100) : 0;
      return '<div class="mastery-row"><span class="mn">' + d.ic + " " + d.n + '</span><div class="bar ' +
        (p >= 80 ? "green" : p >= 50 ? "blue" : "") + '"><i style="width:' + p + '%"></i></div><span class="mv">' + (n ? p + "%" : "—") + "</span></div>";
    }).join("");
  }

  function suggestNext() {
    var st = S.state;
    var total = S.totalAnswers();
    if (total < 6) return '先从 <b>学院 · 拼音拼读</b> 开始吧——每读对一个音，恐龙就会长大一点点。';
    var defs = [
      { k: "char", n: "识字", tab: "academy" },
      { k: "reading", n: "阅读", tab: "library" },
      { k: "poem", n: "古诗", tab: "library" },
      { k: "pinyin", n: "拼音", tab: "academy" },
      { k: "math", n: "数学", tab: "academy" }
    ];
    var worst = null, worstP = 101;
    defs.forEach(function (d) {
      var s = (st.stats || {})[d.k] || { ok: 0, no: 0 };
      var n = s.ok + s.no;
      if (n < 3) return;
      var p = Math.round(s.ok / n * 100);
      if (p < worstP) { worstP = p; worst = d; }
    });
    if (!worst) return "保持好奇，自由选择想学的：<b>拼音、识字、古诗、阅读、数学</b>都可以。";
    return "你今天" + worst.n + "的正确率是 <b>" + worstP + "%</b>，再练一小会儿，恐龙会更强大。";
  }

  /* ---------- v175：冒险家主页 + 伙伴页 ---------- */
  /* v182：冒险家装扮（6 槽）—— 3D 外观由 engine3d.advLook 统一解析，首页/伙伴页 SVG 共用同一份外观与装备数据 */
  var ADV_SLOT_FALLBACK = [{ id: "hat", name: "帽子", icon: "🎩" }, { id: "scarf", name: "围巾", icon: "🧣" }, { id: "vest", name: "背心", icon: "🦺" }, { id: "backpack", name: "背包", icon: "🎒" }, { id: "shoes", name: "鞋子", icon: "👟" }, { id: "cape", name: "披风", icon: "🧥" }];
  function advUiSvg(name, fb) { try { if (window.UI && typeof UI.icon === "function") return UI.icon(name); } catch (e) {} return '<span aria-hidden="true">' + (fb || "•") + '</span>'; }
  function advSlotSvg(slot, fb) { return advUiSvg(({ hat: "hat", scarf: "scarf", vest: "vest", backpack: "backpack", shoes: "shoes", cape: "cape" })[slot] || "shirt", fb || "•"); }
  function advSkillSvg(id, fb) { return advUiSvg(({ wind: "wind", fire: "flame", tide: "tide", rock: "rock", nature: "nature" })[id] || "sparkle", fb || "✦"); }
  function advLookSafe(gear, skill) {
    if (window.G3D && typeof window.G3D.advLook === "function") { try { return window.G3D.advLook(gear, skill); } catch (e) {} }
    var sk = String(skill || "").toLowerCase(); if (["wind", "fire", "tide", "rock", "nature"].indexOf(sk) === -1) sk = "";
    function gid(slot, d) { try { var v = gear && gear[slot]; return v ? String(typeof v === "object" ? (v.id || v.itemId || "") : v).toLowerCase() : d; } catch (e0) { return d; } }
    function has(id, ks) { for (var i = 0; i < ks.length; i++) if (String(id || "").indexOf(ks[i]) >= 0) return true; return false; }
    var hatId = gid("hat", "cream_hat"), scarfId = gid("scarf", "orange_scarf"), packId = gid("backpack", "brown_backpack"), shoesId = gid("shoes", "run_shoes"), capeId = gid("cape", "");
    var hat = has(hatId, ["miner", "矿灯", "lamp"]) ? "lamp" : (has(hatId, ["sun", "遮阳"]) ? "sun" : (has(hatId, ["snow", "雪", "护耳", "winter"]) ? "snow" : (hatId ? "cream" : "none")));
    var scarf = has(scarfId, ["lakeside", "湖畔", "浪"]) ? "lakeside" : (has(scarfId, ["sky", "天青", "蓝"]) ? "sky" : (has(scarfId, ["green", "湖绿", "草绿"]) ? "green" : (scarfId ? "orange" : "none")));
    var vest = has(gid("vest", "khaki_vest"), ["overall", "背带", "工装"]) ? "overall" : (gear && gear.vest !== null ? "khaki" : "none");
    var backpack = has(packId, ["glow", "夜灯", "lamp"]) ? "lamp" : (has(packId, ["gather", "采集"]) ? "gather" : (packId ? "brown" : "none"));
    var shoes = has(shoesId, ["stream", "溯溪"]) ? "stream" : (has(shoesId, ["grip", "防滑", "靴"]) ? "grip" : (shoesId ? "run" : "none"));
    var cape = has(capeId, ["rain", "雨披", "poncho"]) ? "rain" : (has(capeId, ["star", "星"]) ? "star" : (has(capeId, ["winter", "冬", "毛"]) ? "winter" : (capeId ? "light" : "")));
    return { hat: hat, scarf: scarf, vest: vest, backpack: backpack, shoes: shoes, cape: cape, skill: sk, colors: {
      hat: hat === "sun" ? 0xf3dfa8 : hat === "snow" ? 0xd9e7ee : hat === "lamp" ? 0xe9d2a6 : 0xf0dfc0,
      hat2: hat === "sun" ? 0xe6c77c : hat === "snow" ? 0xc4d8e2 : 0xe4cfa9,
      hatBand: hat === "sun" ? 0xd9784e : hat === "snow" ? 0x7fa6b8 : 0x8a6a45,
      scarf: scarf === "sky" ? 0x6fc1de : scarf === "lakeside" ? 0x4fae9a : scarf === "green" ? 0x6fbf9a : 0xe8782f,
      scarf2: scarf === "sky" ? 0x4ea6c8 : scarf === "lakeside" ? 0xf2f8ee : scarf === "green" ? 0x4f9f7c : 0xc95f22,
      shirt: 0xf6ecd8, vest: vest === "overall" ? 0x6b8aa8 : 0xc9a46e, vest2: vest === "overall" ? 0x52708e : 0xa9854f, pants: vest === "overall" ? 0x5a7694 : 0x566a4b,
      pack: backpack === "gather" ? 0x7a8f4e : backpack === "lamp" ? 0x3f5f4a : 0x8a5a34,
      pack2: backpack === "gather" ? 0x5d7038 : backpack === "lamp" ? 0x2f4b3a : 0x6d4527, packLamp: 0xffdf8a,
      shoe: shoes === "grip" ? 0x4a5a63 : shoes === "stream" ? 0x3f9a94 : 0x6d4a32,
      sole: shoes === "grip" ? 0x2f3a40 : shoes === "stream" ? 0xc8f1ef : 0xe8dcc0,
      cape: cape === "star" ? 0x3f5580 : cape === "winter" ? 0xb46a4a : cape === "rain" ? 0x8fc6e2 : 0x7fb7a6,
      cape2: cape === "star" ? 0xf0d27a : cape === "winter" ? 0xf3e4cf : cape === "rain" ? 0xe8f6fb : 0xead9b4, capeWarm: 0xf2a35e,
      skill: sk === "fire" ? 0xf08a45 : sk === "tide" ? 0x3f9ee6 : sk === "rock" ? 0x8b7058 : sk === "nature" ? 0x5fc457 : 0x69bfe0,
      skill2: sk === "fire" ? 0xffd18a : sk === "tide" ? 0xd6f5ff : sk === "rock" ? 0xe6d6bd : sk === "nature" ? 0xb6ef8e : 0xd8f4ff,
      skill3: sk === "tide" ? 0x45c7a2 : sk === "rock" ? 0x5c5044 : sk === "nature" ? 0xffd2de : 0xffffff } };
  }
  function advEquippedRawForSvg() {
    try { var sb = S.state && S.state.sandbox; if (sb && sb.adventurer && sb.adventurer.equipped) return sb.adventurer.equipped; } catch (e) {}
    return null;
  }
  function advSkillRawForSvg() {
    try { var sb = S.state && S.state.sandbox; return (sb && sb.skills && sb.skills.active) || "wind"; } catch (e) {}
    return "wind";
  }
  function advEquippedCountNow() {
    var eq = advEquippedRawForSvg(); if (!eq) return 5;
    var n = 0; ADV_SLOT_FALLBACK.forEach(function (s) { if (eq[s.id]) n++; }); return n;
  }
  function explorerSvg(gear, skill, opts) {
    opts = opts || {};
    var look = advLookSafe(gear, skill);
    var C = look.colors;
    function hx(n) { return "#" + ("000000" + (Number(n) || 0).toString(16)).slice(-6); }
    var p = [];
    p.push('<div class="' + (opts.className || "explorer-art") + '" id="' + (opts.id || "homeExplorer") + '" aria-hidden="true">');
    p.push('<svg viewBox="0 0 160 170" role="img" aria-label="小小探险家">');
    p.push('<ellipse cx="80" cy="160" rx="47" ry="7" fill="rgba(60,45,20,.16)"/>');
    if (look.cape) {
      p.push('<path d="M54 88 Q80 78 106 88 L116 142 Q98 149 80 147 Q62 149 44 142 Z" fill="' + hx(C.cape) + '" stroke="' + hx(C.cape2) + '" stroke-width="3"/>');
      if (look.cape === "winter") {
        p.push('<path d="M50 84 Q80 74 110 84 L108 94 Q80 85 52 94 Z" fill="' + hx(C.cape2) + '"/>');
        p.push('<path d="M78 90 L82 90 L83 142 L77 142 Z" fill="' + hx(C.capeWarm || 0xf2a35e) + '"/>');
        p.push('<circle cx="53" cy="87" r="5" fill="' + hx(C.cape2) + '"/><circle cx="107" cy="87" r="5" fill="' + hx(C.cape2) + '"/>');
      }
      if (look.cape === "star") {
        p.push('<circle cx="66" cy="114" r="3" fill="' + hx(C.cape2) + '"/><circle cx="92" cy="126" r="2.6" fill="' + hx(C.cape2) + '"/><circle cx="98" cy="104" r="2.2" fill="' + hx(C.cape2) + '"/>');
        p.push('<path d="M80 106 l4 8 8 1 -6 6 1.5 8 -7.5 -4 -7.5 4 1.5 -8 -6 -6 8 -1z" fill="' + hx(C.cape2) + '"/>');
      }
      if (look.cape === "rain") {
        p.push('<path d="M58 86 Q80 74 102 86 Q106 78 98 72 Q80 64 62 72 Q54 78 58 86 Z" fill="' + hx(C.cape) + '" stroke="' + hx(C.cape2) + '" stroke-width="2.5"/>');
        p.push('<path d="M70 80 Q80 76 90 80" stroke="' + hx(C.cape2) + '" stroke-width="3" fill="none" stroke-linecap="round"/>');
        p.push('<path d="M72 92 L70 104M88 92 L90 104" stroke="' + hx(C.cape2) + '" stroke-width="2.4" stroke-linecap="round"/>');
        p.push('<path d="M64 120 q3 5 0 8M98 126 q3 5 0 8" stroke="#e8f6fb" stroke-width="3" fill="none" stroke-linecap="round"/>');
      }
    }
    if (look.backpack === "brown") {
      p.push('<ellipse cx="123" cy="112" rx="23" ry="31" fill="' + hx(C.pack) + '"/><ellipse cx="128" cy="108" rx="12" ry="18" fill="' + hx(C.pack2) + '"/>');
    } else if (look.backpack === "gather" || look.backpack === "lamp") {
      p.push('<ellipse cx="126" cy="110" rx="26" ry="34" fill="' + hx(C.pack) + '"/><ellipse cx="131" cy="106" rx="13" ry="18" fill="' + hx(C.pack2) + '"/>');
      p.push('<rect x="110" y="74" width="34" height="12" rx="6" fill="#c9a46e"/><circle cx="117" cy="130" r="7" fill="' + hx(C.pack2) + '"/>');
      if (look.backpack === "lamp") {
        p.push('<rect x="134" y="82" width="12" height="5" rx="2" fill="#3a3a32"/><circle cx="140" cy="95" r="8" fill="#ffdf8a" stroke="#e0ae55" stroke-width="2"/><circle cx="138" cy="93" r="2.4" fill="#fff6c8"/>');
      }
    }
    p.push('<rect x="63" y="108" width="13" height="37" rx="6" fill="' + hx(C.pants) + '"/><rect x="84" y="108" width="13" height="37" rx="6" fill="' + hx(C.pants) + '"/>');
    if (look.shoes === "stream") {
      p.push('<rect x="60" y="137" width="20" height="17" rx="6" fill="' + hx(C.shoe) + '"/><rect x="81" y="137" width="20" height="17" rx="6" fill="' + hx(C.shoe) + '"/>');
      p.push('<rect x="60" y="137" width="20" height="5" rx="2.5" fill="' + hx(C.sole) + '"/><rect x="81" y="137" width="20" height="5" rx="2.5" fill="' + hx(C.sole) + '"/>');
      p.push('<path d="M63 146 L77 151M98 146 L84 151" stroke="' + hx(C.cape2) + '" stroke-width="3" stroke-linecap="round"/>');
      p.push('<rect x="59" y="152" width="22" height="6" rx="3" fill="' + hx(C.sole) + '"/><rect x="80" y="152" width="22" height="6" rx="3" fill="' + hx(C.sole) + '"/>');
      p.push('<circle cx="70" cy="159" r="2.2" fill="#e8fbff"/><circle cx="93" cy="159" r="2" fill="#e8fbff"/>');
    } else if (look.shoes === "grip") {
      p.push('<rect x="60" y="136" width="19" height="20" rx="6" fill="' + hx(C.shoe) + '"/><rect x="81" y="136" width="19" height="20" rx="6" fill="' + hx(C.shoe) + '"/>');
      p.push('<rect x="60" y="136" width="19" height="5" rx="2" fill="' + hx(C.cape2) + '"/><rect x="81" y="136" width="19" height="5" rx="2" fill="' + hx(C.cape2) + '"/>');
      p.push('<path d="M61 152 Q70 157 79 152 L79 157 Q70 162 61 157 Z" fill="' + hx(C.sole) + '"/><path d="M82 152 Q91 157 100 152 L100 157 Q91 162 82 157 Z" fill="' + hx(C.sole) + '"/>');
    } else if (look.shoes === "run") {
      p.push('<rect x="60" y="141" width="20" height="14" rx="6" fill="' + hx(C.shoe) + '"/><rect x="81" y="141" width="20" height="14" rx="6" fill="' + hx(C.shoe) + '"/>');
      p.push('<rect x="60" y="151" width="20" height="6" rx="3" fill="' + hx(C.sole) + '"/><rect x="81" y="151" width="20" height="6" rx="3" fill="' + hx(C.sole) + '"/>');
    }
    p.push('<path d="M56 86 Q80 76 104 86 L108 124 Q80 135 52 124 Z" fill="' + hx(C.shirt) + '"/>');
    if (look.vest === "khaki") {
      p.push('<path d="M62 86 L62 123 Q76 128 80 128 L80 82 Z" fill="' + hx(C.vest) + '"/><path d="M98 86 L98 123 Q88 127 80 128 L80 82 Z" fill="' + hx(C.vest) + '"/>');
      p.push('<path d="M52 124 Q80 136 108 124 L106 132 Q80 143 54 132 Z" fill="' + hx(C.vest2) + '"/>');
      p.push('<rect x="66" y="104" width="10" height="10" rx="2" fill="' + hx(C.vest2) + '"/><rect x="84" y="104" width="10" height="10" rx="2" fill="' + hx(C.vest2) + '"/>');
    } else if (look.vest === "overall") {
      p.push('<path d="M64 90 Q80 84 96 90 L97 126 Q80 133 63 126 Z" fill="' + hx(C.vest) + '"/>');
      p.push('<path d="M68 90 L68 80 L76 78 L76 88 Z" fill="' + hx(C.vest) + '"/><path d="M92 90 L92 80 L84 78 L84 88 Z" fill="' + hx(C.vest) + '"/>');
      p.push('<rect x="70" y="104" width="20" height="14" rx="3" fill="' + hx(C.vest2) + '"/>');
      p.push('<circle cx="72" cy="90" r="2.3" fill="#f0c965"/><circle cx="88" cy="90" r="2.3" fill="#f0c965"/>');
    }
    p.push('<path d="M54 88 Q36 98 32 120" stroke="#f2c69d" stroke-width="12" stroke-linecap="round" fill="none"/><circle cx="32" cy="122" r="8" fill="#f2c69d"/>');
    p.push('<path d="M106 88 Q124 96 128 112" stroke="#f2c69d" stroke-width="12" stroke-linecap="round" fill="none"/><circle cx="128" cy="114" r="8" fill="#f2c69d"/>');
    p.push('<circle cx="80" cy="57" r="30" fill="#f2c69d"/><path d="M52 52 Q54 26 80 25 Q106 26 108 52 Q96 43 80 43 Q64 43 52 52 Z" fill="#4a3323"/>');
    p.push('<circle cx="69" cy="58" r="3.6" fill="#1c1a1a"/><circle cx="91" cy="58" r="3.6" fill="#1c1a1a"/><circle cx="70.3" cy="56.7" r="1.2" fill="#fff"/><circle cx="92.3" cy="56.7" r="1.2" fill="#fff"/>');
    p.push('<ellipse cx="62" cy="67" rx="5.5" ry="3.2" fill="#f0a58f" opacity=".8"/><ellipse cx="98" cy="67" rx="5.5" ry="3.2" fill="#f0a58f" opacity=".8"/>');
    p.push('<path d="M72 70 Q80 77 88 70" stroke="#8a4a30" stroke-width="3" stroke-linecap="round" fill="none"/>');
    if (look.scarf !== "none") {
      p.push('<path d="M56 72 Q80 86 104 72 L106 82 Q80 97 54 82 Z" fill="' + hx(C.scarf) + '"/><path d="M103 79 Q121 88 127 106 L118 109 Q112 94 99 87 Z" fill="' + hx(C.scarf) + '"/><path d="M122 105 L130 107 L127 113 Z" fill="' + hx(C.scarf2) + '"/>');
      if (look.scarf === "lakeside") {
        p.push('<path d="M55 80 Q80 94 105 80" stroke="' + hx(C.scarf2) + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>');
        p.push('<path d="M107 90 Q118 96 123 107" stroke="' + hx(C.scarf2) + '" stroke-width="3" fill="none" stroke-linecap="round"/>');
        p.push('<circle cx="62" cy="84" r="2" fill="' + hx(C.scarf2) + '"/><circle cx="83" cy="90" r="2" fill="' + hx(C.scarf2) + '"/>');
      }
    }
    if (look.hat === "cream") {
      p.push('<ellipse cx="80" cy="36" rx="39" ry="10" fill="' + hx(C.hat2) + '"/><path d="M54 35 Q56 10 80 9 Q104 10 106 35 Z" fill="' + hx(C.hat) + '"/><path d="M54 32 Q80 40 106 32 L105 38 Q80 46 55 38 Z" fill="' + hx(C.hatBand) + '"/>');
    } else if (look.hat === "sun") {
      p.push('<ellipse cx="80" cy="37" rx="48" ry="11" fill="' + hx(C.hat) + '"/><path d="M56 35 Q60 14 80 13 Q100 14 104 35 Q80 42 56 35 Z" fill="' + hx(C.hat) + '"/><path d="M57 31 Q80 39 103 31 L102 37 Q80 45 58 37 Z" fill="' + hx(C.hatBand) + '"/>');
    } else if (look.hat === "snow") {
      p.push('<path d="M52 56 Q50 22 80 20 Q110 22 108 56 Q80 45 52 56 Z" fill="' + hx(C.hat) + '"/>');
      p.push('<path d="M50 40 Q80 51 110 40 L109 49 Q80 60 51 49 Z" fill="' + hx(C.hatBand) + '"/>');
      p.push('<rect x="49" y="50" width="13" height="22" rx="6" fill="' + hx(C.hat) + '"/><rect x="98" y="50" width="13" height="22" rx="6" fill="' + hx(C.hat) + '"/>');
      p.push('<circle cx="80" cy="17" r="7" fill="#f7efe2"/>');
    } else if (look.hat === "lamp") {
      p.push('<ellipse cx="80" cy="36" rx="39" ry="10" fill="' + hx(C.hat2) + '"/><path d="M56 35 Q60 11 80 10 Q100 11 104 35 Z" fill="' + hx(C.hat) + '"/><path d="M56 32 Q80 40 104 32 L103 38 Q80 46 57 38 Z" fill="' + hx(C.hatBand) + '"/>');
      p.push('<rect x="71" y="22" width="18" height="10" rx="4" fill="#5a5348"/><circle cx="80" cy="30" r="7" fill="#ffe07a" stroke="#d9a94e" stroke-width="2"/><circle cx="78" cy="28" r="2.2" fill="#fff6c8"/>');
    }
    /* v182b：首页/2D 试穿只画装扮本身，形态外观只在大世界 3D 展示 */
    p.push('</svg></div>');
    return p.join("");
  }

  /* ---------- v182：冒险家装扮弹层（伙伴页入口；2D 分层试穿即时预览；不跑额外 3D） ---------- */
  var advDressSlot = "hat", advDressOpenFlag = false;
  function advSnapshotForPanel() {
    try { if (window.Sandbox && typeof window.Sandbox._advDressInfo === "function") { var r = window.Sandbox._advDressInfo(); if (r && r.items) return r; } } catch (e0) {}
    try {
      var st = S.state && S.state.sandbox, C = window.SandboxCore;
      if (st && C && typeof C.adventurerSnapshot === "function") { var sn = C.adventurerSnapshot(st); if (sn && sn.gear && sn.gear.items) return Object.assign({ skill: sn.skills && sn.skills.active }, sn.gear); }
    } catch (e1) {}
    return null;
  }
  function advDressLackText(item, info) {
    var out = [];
    var cost = item.cost || {};
    var craft = cost.craft || cost.items || cost.materials || null;
    var priceCoins = cost.coins != null ? Number(cost.coins) : (cost.buyCoins != null ? Number(cost.buyCoins) : 0);
    if (!craft && !priceCoins) {
      var tmp = {}, any = false;
      Object.keys(cost).forEach(function (k) { if (k !== "craft" && k !== "coins" && k !== "buyCoins" && typeof cost[k] === "number") { tmp[k] = cost[k]; any = true; } });
      if (any) craft = tmp;
    }
    if (craft) {
      var lack = [];
      Object.keys(craft).forEach(function (k) {
        var need = Number(craft[k]) || 0, have = Number(info.inv && info.inv[k]) || 0;
        if (have < need) {
          var it = (window.SandboxCore && SandboxCore.ITEMS && SandboxCore.ITEMS[k]) || null;
          lack.push((it ? it.icon + it.name : k) + " " + have + "/" + need);
        }
      });
      if (lack.length) out.push("材料不够：" + lack.join("、"));
    }
    var coins = priceCoins || 0;
    if (coins && (Number(info.coins) || 0) < coins) out.push("贝壳币不足：还差 " + (coins - (Number(info.coins) || 0)) + " 🐚");
    return out.join("；");
  }
  function renderAdvDressPanel() {
    var ov = document.getElementById("advDressOverlay"); if (!ov) return false;
    var info = advSnapshotForPanel();
    if (!info) { ov.innerHTML = '<div class="advd-panel"><div class="advd-head"><b>冒险家装扮</b><button type="button" class="advd-close" id="advDressClose">关闭</button></div><div class="advd-empty">大世界还没准备好，稍后再来看看吧～</div></div>'; return false; }
    var slots = info.slots && info.slots.length ? info.slots : ADV_SLOT_FALLBACK;
    var items = info.items || [];
    if (!slots.some(function (s) { return s.id === advDressSlot; })) advDressSlot = slots[0].id;
    var eq = info.equipped || {};
    var skill = info.skill || advSkillRawForSvg();
    var list = items.filter(function (it) { return it.slot === advDressSlot; });
    var slotTabs = slots.map(function (s) {
      var all = items.filter(function (it) { return it.slot === s.id; });
      var own = all.filter(function (it) { return it.owned; }).length;
      return '<button type="button" class="advd-tab' + (s.id === advDressSlot ? " on" : "") + '" data-adv-slot="' + s.id + '" aria-label="' + s.name + '，已拥有 ' + own + '/' + all.length + '">' +
        '<i>' + advSlotSvg(s.id) + '</i><span>' + s.name + '</span><small>' + own + '/' + all.length + '</small></button>';
    }).join("");
    var listHtml = list.map(function (it) {
      var eqd = eq[it.slot] === it.id;
      var lack = !it.owned ? advDressLackText(it, info) : "";
      var btns = [];
      if (it.owned) {
        if (eqd) btns.push('<button type="button" class="advd-btn ghost" data-adv-action="unequip" data-adv-id="' + it.id + '">脱下</button>');
        else btns.push('<button type="button" class="advd-btn ok" data-adv-action="equip" data-adv-id="' + it.id + '">穿上</button>');
      } else {
        var cost = it.cost || {};
        var hasCraft = !!(cost.craft || cost.items || cost.materials);
        var buyPrice = cost.buyCoins != null ? Number(cost.buyCoins) : (cost.coins != null ? Number(cost.coins) : 0);
        if (hasCraft) btns.push('<button type="button" class="advd-btn make" data-adv-action="craft" data-adv-id="' + it.id + '">制作</button>');
        if (buyPrice) btns.push('<button type="button" class="advd-btn buy" data-adv-action="buy" data-adv-id="' + it.id + '">购买 🐚' + buyPrice + '</button>');
        if (!btns.length && !it.owned) btns.push('<button type="button" class="advd-btn ghost" data-adv-action="grant" data-adv-id="' + it.id + '">探索获取</button>');
      }
      return '<div class="advd-item' + (eqd ? " on" : "") + '" data-adv-item="' + it.id + '">' +
        '<div class="advd-ico" aria-hidden="true">' + advSlotSvg(it.slot, it.icon) + '</div>' +
        '<div class="advd-info"><b>' + esc(it.name) + (eqd ? ' <span class="advd-on">已穿</span>' : (it.owned ? ' <span class="advd-owned">已拥有</span>' : '')) + '</b>' +
          '<div class="advd-desc">' + esc(it.desc || "") + '</div>' +
          '<div class="advd-meta"><span class="advd-attr">' + esc(it.attrsText || "纯外观") + '</span><span class="advd-unlock">获取：' + esc(it.unlock || it.costText || "") + '</span></div>' +
          (lack ? '<div class="advd-lack">' + esc(lack) + '</div>' : '') +
        '</div>' +
        '<div class="advd-acts">' + btns.join("") + '</div>' +
      '</div>';
    }).join("");
    var attrsText = (info.attrs && info.attrs.labels && info.attrs.labels.length) ? info.attrs.labels.join(" · ") : "纯外观（不改变数值）";
    ov.innerHTML = '<div class="advd-panel" role="dialog" aria-modal="true" aria-label="冒险家装扮">' +
      '<div class="advd-head"><b>🧵 冒险家装扮</b><span class="advd-count" id="advDressCount">已收集 ' + (info.ownedCount || 0) + '/' + (info.total || items.length) + '</span><button type="button" class="advd-close" id="advDressClose" aria-label="关闭冒险家装扮">关闭</button></div>' +
      '<div class="advd-top">' +
        '<div class="advd-preview"><div class="advd-preview-tag">2D 试穿示意</div>' + explorerSvg(eq, skill, { id: "advDressPreviewArt", className: "explorer-art advd-preview-art" }) +
          '<div class="advd-preview-cap">已穿 ' + (info.equippedCount || 0) + '/6 · 🐚 ' + (info.coins != null ? info.coins : 20) + '<span class="advd-preview-note">图里只画装扮 · 实际样子与形态外观看大世界 3D</span></div></div>' +
        '<div class="advd-side"><div class="advd-attrs"><b>小帮助</b><br>' + esc(attrsText) + '</div>' +
          '<div class="advd-note">装扮只改外观和小帮助，不锁主线、不加战斗数值、没有耐久。制作或购买一次就永久拥有。</div></div>' +
      '</div>' +
      '<div class="advd-tabs" role="tablist">' + slotTabs + '</div>' +
      '<div class="advd-list">' + (listHtml || '<div class="advd-empty">这个槽位还没有装备。</div>') + '</div>' +
      '<div class="advd-foot">共 ' + (info.total || items.length) + ' 件装扮；工坊材料在营地背包里查看，贝壳币在营地集市获得。</div>' +
    '</div>';
    return true;
  }
  function onAdvDressClick(e) {
    var ov = document.getElementById("advDressOverlay"); if (!ov) return;
    var t = e.target;
    if (t === ov || (t && t.closest && (t.closest("#advDressClose") || t.closest(".advd-close")))) { closeAdvDress(); return; }
    var tab = t && t.closest ? t.closest("[data-adv-slot]") : null;
    if (tab) { advDressSlot = tab.getAttribute("data-adv-slot") || "hat"; if (window.SFX) { try { SFX.click(); } catch (eT) {} } renderAdvDressPanel(); return; }
    var b = t && t.closest ? t.closest("[data-adv-action]") : null;
    if (!b) return;
    var act = b.getAttribute("data-adv-action"), id = b.getAttribute("data-adv-id"), res = null;
    try {
      if (act === "equip") res = window.Sandbox && Sandbox._equipGear ? Sandbox._equipGear(advDressSlot, id) : null;
      else if (act === "unequip") res = window.Sandbox && Sandbox._unequipGear ? Sandbox._unequipGear(advDressSlot) : null;
      else if (act === "craft") res = window.Sandbox && Sandbox._craftGear ? Sandbox._craftGear(id) : null;
      else if (act === "buy") res = window.Sandbox && Sandbox._buyGear ? Sandbox._buyGear(id) : null;
      else if (act === "grant") res = window.Sandbox && Sandbox._advGrant ? Sandbox._advGrant(id, "explore") : null;
    } catch (eA) { res = { ok: false, reason: "error" }; }
    if (res && res.ok) {
      if (act === "equip") App.toast("✨ 穿上了新装扮！");
      else if (act === "unequip") App.toast("已脱下这个槽位");
      else if (act === "craft") App.toast("🧵 制作成功，已放进装扮衣柜！");
      else if (act === "buy") App.toast("🛍️ 购买成功，已放进装扮衣柜！");
      else if (act === "grant") App.toast("🎁 获得新装扮！");
    } else {
      var reason = res && res.reason;
      if (reason === "missing") App.toast("材料不够：先在大世界采集纤维/木头，再回来制作吧～");
      else if (reason === "poor" || reason === "not_enough_coins") App.toast("贝壳币不够：去营地集市卖点东西或完成订单吧～");
      else if (reason === "owned" || reason === "already_owned") App.toast("已经拥有这件装扮啦～");
      else if (reason === "not_craftable" || reason === "not_for_sale") App.toast("这件装扮需要探索/观察获得，或去集市看看～");
      else if (reason === "need_market") App.toast("先去大世界营地集市逛一逛，就可以购买啦～");
      else if (reason === "cooldown") App.toast("稍等一小下再试试～");
      else App.toast("现在还不能操作，稍后再试");
    }
    refreshAdventurerLook();
    renderAdvDressPanel();
  }
  function openAdvDress(slot) {
    if (slot) advDressSlot = slot;
    var ov = document.getElementById("advDressOverlay");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "advDressOverlay"; ov.className = "advd-overlay";
      document.body.appendChild(ov);
      ov.addEventListener("click", onAdvDressClick);
    }
    advDressOpenFlag = true;
    renderAdvDressPanel();
    return { ok: true, slot: advDressSlot };
  }
  function closeAdvDress() {
    var ov = document.getElementById("advDressOverlay"); if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    advDressOpenFlag = false; return true;
  }
  function refreshAdventurerLook() {
    try {
      var look = advLookSafe(advEquippedRawForSvg(), advSkillRawForSvg());
      function replaceArt(oldEl, html) {
        if (!oldEl || !oldEl.parentNode) return;
        var tmp = document.createElement("div"); tmp.innerHTML = html;
        var fresh = tmp.firstChild || tmp.firstElementChild;
        if (fresh) { try { oldEl.parentNode.replaceChild(fresh, oldEl); } catch (eR) { oldEl.parentNode.innerHTML = html; } }
      }
      var home = document.querySelector("#homeExplorer");
      if (home) replaceArt(home, explorerSvg(advEquippedRawForSvg(), advSkillRawForSvg(), { id: "homeExplorer", className: "explorer-art" }));
      var prev = document.getElementById("advDressPreviewArt");
      if (prev) replaceArt(prev, explorerSvg((advSnapshotForPanel() || {}).equipped || advEquippedRawForSvg(), advSkillRawForSvg(), { id: "advDressPreviewArt", className: "explorer-art advd-preview-art" }));
      var cnt = document.getElementById("advDressCount");
      if (cnt) { var info = advSnapshotForPanel(); if (info) { cnt.textContent = "已收集 " + (info.ownedCount || 0) + "/" + (info.total || 0); } }
    } catch (e) {}
  }
  function seasonMetaOf(name) {
    var map = { "春": ["🌱", "spring"], "夏": ["☀️", "summer"], "秋": ["🍂", "autumn"], "冬": ["❄️", "winter"] };
    return map[String(name || "春").replace(/季$/, "")] || ["🌱", "spring"];
  }
  function weatherMetaOf(type) {
    var t = String(type || "sunny").toLowerCase();
    if (t === "rain" || t === "rainy") return ["🌧️", "雨", "rain"];
    if (t === "snow" || t === "snowy") return ["❄️", "雪", "snow"];
    if (t === "fog" || t === "foggy") return ["🌫️", "雾", "fog"];
    return ["☀️", "晴", "sunny"];
  }
  function homeInfo() {
    var st = S.state || {};
    var sb = (st.sandbox && typeof st.sandbox === "object") ? st.sandbox : null;
    var C = window.SandboxCore;
    var eco = sb && sb.eco ? sb.eco : null, clock = null, sm = null;
    if (sb && C) {
      try { if (typeof C.ensureEco === "function") { var er = C.ensureEco(sb, Date.now()); var e2 = er && er.eco ? er.eco : (er && er.v ? er : sb.eco); if (e2 && e2 !== sb.eco) sb.eco = e2; eco = sb.eco || e2 || eco; } } catch (e0) {}
      try { if (typeof C.applyOfflineEco === "function") C.applyOfflineEco(sb, Date.now()); } catch (eOff) {}
      try { if (typeof C.ecoClock === "function") clock = C.ecoClock(sb, Date.now()); } catch (e1) {}
      try { if (typeof C.explorationSummary === "function") sm = C.explorationSummary(sb); } catch (e2) {}
    }
    var seasons = ["春", "夏", "秋", "冬"];
    var day = 0, timeMs = 0, seasonIndex = 0, dayInSeason = 1, dayPhase = "上午", weatherType = "sunny", regionId = "forest";
    if (eco) {
      if (isFinite(eco.day)) day = Number(eco.day);
      else if (isFinite(eco.timeMs)) day = Math.floor(Number(eco.timeMs) / (8 * 60 * 1000));
      timeMs = isFinite(eco.timeMs) ? Number(eco.timeMs) : 0;
      if (isFinite(eco.seasonIndex)) seasonIndex = Number(eco.seasonIndex);
    }
    dayInSeason = (day % 5) + 1; seasonIndex = Math.floor(day / 5) % 4;
    var seasonName = seasons[seasonIndex] || "春";
    if (clock) {
      var sRaw = clock.seasonName || clock.season || (clock.seasonId != null ? ({spring:"春",summer:"夏",autumn:"秋",winter:"冬"})[clock.seasonId] : "");
      if (sRaw) seasonName = String(sRaw).replace(/季$/, "");
      if (clock.dayOfSeason != null && isFinite(clock.dayOfSeason)) dayInSeason = Number(clock.dayOfSeason);
      else if (clock.dayInSeason != null && isFinite(clock.dayInSeason)) dayInSeason = Number(clock.dayInSeason) + 1;
      else if (clock.day != null && isFinite(clock.day)) dayInSeason = (Number(clock.day) % 5) + 1;
      if (clock.dayPhase) dayPhase = String(clock.dayPhase);
      else if (clock.timeOfDay) dayPhase = String(clock.timeOfDay);
      if (clock.seasonIndex != null && isFinite(clock.seasonIndex)) seasonIndex = Number(clock.seasonIndex);
      if (clock.regionId) regionId = clock.regionId;
      if (clock.weather && typeof clock.weather === "object" && clock.weather.type) weatherType = clock.weather.type;
    }
    if (sb && C && typeof C.zoneOf === "function") { try { var z0 = C.zoneOf(Number(sb.px) || 0, Number(sb.pz) || 0); if (z0) regionId = z0; } catch (e3) {} }
    if (weatherType === "sunny" && eco && eco.weather) {
      var w = eco.weather[regionId] || eco.weather[Object.keys(eco.weather)[0]];
      if (typeof w === "string") weatherType = w; else if (w && w.type) weatherType = w.type;
    }
    var wMeta = weatherMetaOf(weatherType), sMeta = seasonMetaOf(seasonName);
    var regions = (C && C.REGIONS) || [];
    var regObj = null;
    for (var ri = 0; ri < regions.length; ri++) if (regions[ri].id === regionId) { regObj = regions[ri]; break; }
    var regionName = regObj ? regObj.name : (regionId === "forest" ? "森林" : regionId);
    var regionIcon = regObj ? (regObj.icon || "🌲") : "🌲";
    var landAll = (C && C.LANDMARKS) || [];
    var dm = (sb && sb.seen && sb.seen.landmarks) || {};
    var lmFound = 0, recentName = "";
    for (var li = 0; li < landAll.length; li++) if (dm[landAll[li].id]) { lmFound++; recentName = landAll[li].name || landAll[li].id; }
    if (!landAll.length) Object.keys(dm).forEach(function (k) { if (dm[k]) lmFound++; });
    var stamps = (sb && sb.seen && sb.seen.zoneStamps) || {};
    var stampN = Object.keys(stamps).length;
    if (sm && sm.zonesStamped != null) stampN = Math.max(stampN, sm.zonesStamped);
    var chests = (sb && sb.seen && sb.seen.chests) || {};
    var chestN = 0; Object.keys(chests).forEach(function (k) { if (chests[k] && chests[k].opened) chestN++; });
    var pct = (sm && sm.pct != null) ? sm.pct : 0;
    var tracked = null, tr = sb && sb.seen && sb.seen.tracked;
    if (tr && tr.kind && tr.id != null) {
      var defs = tr.kind === "landmark" ? ((C && C.LANDMARKS) || []) : (tr.kind === "chest" ? ((C && C.CHESTS) || []) : ((C && C.LOOKOUTS) || []));
      var nm = tr.id, tx = null, tz = null;
      for (var ti = 0; ti < defs.length; ti++) if (String(defs[ti].id) === String(tr.id)) { nm = defs[ti].name || nm; tx = defs[ti].x; tz = defs[ti].z; break; }
      tracked = { kind: tr.kind, id: tr.id, name: nm, x: tx, z: tz };
    }
    var walletCoins = 20;
    try {
      var MCw = window.MarketCore;
      if (sb && MCw && typeof MCw.ensureMarket === "function") {
        var wm = MCw.ensureMarket(sb, Date.now());
        var wmm = (sb.market && typeof sb.market === "object") ? sb.market : ((wm && wm.market) ? wm.market : (wm && wm.coins != null ? wm : null));
        if (wmm && wmm.coins != null && isFinite(Number(wmm.coins))) walletCoins = Math.max(0, Math.floor(Number(wmm.coins)));
      }
    } catch (eW) {}
    var active = S.getActive ? S.getActive() : null;
    var pSpec = active ? (D.SPECIES[active.id] || {}) : {};
    return {
      wallet: { coins: walletCoins, icon: "🐚", name: "贝壳币" },
      name: "小小探险家", seasonName: seasonName, seasonIcon: sMeta[0], seasonKey: sMeta[1], seasonIndex: seasonIndex,
      day: day, dayInSeason: dayInSeason, year: clock && clock.year != null ? clock.year : (Math.floor(day / 20) + 1),
      dayPhase: dayPhase, timeOfDay: (clock && clock.timeOfDay) || dayPhase, clockText: (clock && (clock.clockText || clock.timeText)) || "",
      weatherType: wMeta[2], weatherIcon: wMeta[0], weatherName: wMeta[1], weatherSummary: wMeta[0] + " " + wMeta[1],
      regionId: regionId, regionName: regionName, regionIcon: regionIcon,
      explore: { pct: pct, landmarksFound: lmFound, landmarksTotal: landAll.length || 9, stamps: stampN, zonesTotal: (C && C.REGIONS) ? C.REGIONS.length : 9, chests: chestN, chestsTotal: (C && C.CHESTS) ? C.CHESTS.length : 8 },
      tracked: tracked, recentFind: recentName,
      partner: active ? { id: active.id, name: active.nick || pSpec.name || active.id, speciesName: pSpec.name || active.id, stageName: D.stageName ? D.stageName(active.stage || 0) : "" } : null
    };
  }

  /* v195：「我的」页——只保留档案/成长/最近发现/追踪、伙伴入口（指向大世界·孵化园）、家长锁/设置/存档/帮助；所有玩法入口收口到大世界 */
  function renderHome() {
    var st = S.state;
    var d = S.getActive();
    var spec = D.SPECIES[d.id] || {};
    var info = homeInfo();
    var ic = info.tracked ? (uiIcon("target") + " 追踪：" + esc(info.tracked.name) + " · 在「大世界」里看方向") : (info.recentFind ? (uiIcon("sparkle") + " 最近发现：" + esc(info.recentFind)) : (uiIcon("sparkle") + " 还没有发现地标，去大世界逛逛吧"));
    var timeChip = info.seasonIcon + " " + info.seasonName + " · 第 " + info.dayInSeason + " 日 · " + info.dayPhase;
    var weatherChip = info.weatherIcon + " " + info.weatherName;
    var regionChip = (info.regionIcon || "") + " " + info.regionName;
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view home-v175 my-v195">' +
      '<div class="card explorer-hero">' +
        '<div class="explorer-top">' +
          '<div class="explorer-art explorer-art-photo" id="homeExplorerArt">' +
            '<span class="explorer-photo-glow" aria-hidden="true"></span>' +
            '<img class="char-photo char-photo-hero" src="assets/char/hero_explorer.webp" alt="冒险家" decoding="async" loading="eager" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'photo-failed\')">' +
            '<div class="char-photo-fallback">' + explorerSvg(advEquippedRawForSvg(), advSkillRawForSvg()) + '</div>' +
          '</div>' +
          '<div class="explorer-main">' +
            '<div class="hero-kicker"><img class="char-avatar-mini" src="assets/char/avatar_explorer.webp" alt="" decoding="async" loading="lazy" onerror="this.style.display=\'none\'"> 我的冒险家</div>' +
            '<h2 class="explorer-name">' + esc(info.name) + '</h2>' +
            '<div class="explorer-role">大世界唯一主入口 · 所有玩法都在恐龙大世界等你</div>' +
          '</div>' +
        '</div>' +
        '<div class="eco-chips explorer-chips" id="homeEcoClock" aria-label="当前季节、天气与区域">' +
          '<span class="eco-chip season">' + esc(timeChip) + '</span>' +
          '<span class="eco-chip weather">' + esc(weatherChip) + '</span>' +
          '<span class="eco-chip region">' + esc(regionChip) + '</span>' +
        '</div>' +
        '<div class="explorer-progress" id="homeExploreInfo">' +
          '<div class="ep-row"><span>' + uiIcon("compass") + ' 大世界探索</span><span class="ep-right"><span class="home-wallet-chip" id="homeWallet" aria-label="贝壳币余额"><span aria-hidden="true">🐚</span> <b>' + (info.wallet ? info.wallet.coins : 20) + '</b></span><b class="ep-pct">' + (info.explore.pct || 0) + '%</b></span></div>' +
          '<div class="ep-bar"><i style="width:' + Math.max(0, Math.min(100, info.explore.pct || 0)) + '%"></i></div>' +
          '<div class="ep-stats">' +
            '<span class="ep-stat">发现 ' + info.explore.landmarksFound + '/' + info.explore.landmarksTotal + ' 地标</span>' +
            '<span class="ep-stat">区域印章 ' + info.explore.stamps + '/' + info.explore.zonesTotal + '</span>' +
            '<span class="ep-stat">宝箱 ' + info.explore.chests + '/' + info.explore.chestsTotal + '</span>' +
          '</div>' +
          '<div class="ep-target">' + ic + '</div>' +
        '</div>' +
        '<button class="world-cta-btn" id="btnMyWorld" type="button" aria-label="🌍 进入大世界">' +
          '<span class="wc-ico">' + uiIcon("map") + '</span>' +
          '<span class="wc-txt"><b>🌍 进入恐龙大世界</b><small>探索 · 观察 · 建造 · 学习 · 玩法都在这里</small></span>' +
          '<span class="wc-arrow" aria-hidden="true">→</span>' +
        '</button>' +
        '<div class="explorer-actions">' +
          '<button class="btn ghost explorer-btn" id="btnPartner" type="button"><span class="ex-ico ex-ico-blue">' + uiIcon("users") + '</span><span class="ex-txt"><b>伙伴 / 我的恐龙</b><small>大世界 · 孵化园</small></span></button>' +
          '<button class="btn ghost explorer-btn" id="btnMyParent" type="button"><span class="ex-ico ex-ico-warm">' + uiIcon("lock") + '</span><span class="ex-txt"><b>家长中心</b><small>家长锁 · 设置 · 存档 · 帮助</small></span></button>' +
        '</div>' +
      '</div>' +
      '<div class="section-title">' + uiIcon("seedling") + ' 我的成长统计</div>' +
      '<div class="card" style="padding:12px">' +
        '<div class="dash-grid">' +
          dashCell(uiIcon("pencil"), S.totalAnswers() + " 题", "累计练习") +
          dashCell(uiIcon("target"), st.today.ok + " / " + (S.settings ? S.settings().dailyGoal : 20), "今日答对") +
          dashCell(uiIcon("flame"), "第 " + st.layer + " 层", "冒险进度") +
        "</div>" +
        '<div class="mastery-list">' + domainRows() + "</div>" +
        '<div class="suggest">💡 <b>下一步建议：</b>' + suggestNext() + "</div>" +
      "</div>" +
      '<div class="card" style="padding:12px 14px">' +
        '<div class="section-title" style="margin-top:0">' + uiIcon("compass") + ' 最近发现与追踪</div>' +
        '<div class="sub" style="text-align:left;margin:0">' + ic + "</div>" +
        '<div class="sub" style="text-align:left;margin:6px 0 0">所有学习/玩法/养成/冒险入口已收进大世界：营地 5 建筑 + 世界 7 点位（神兽阁/地下城/化石工坊/生态站/远航码头/森林猎场/游园车）。</div>' +
      "</div>" +
      '<div class="growth-feed">' + feedHTML() + "</div>" +
      "</div>";
    var worldBtn = view.querySelector("#btnMyWorld");
    if (worldBtn) worldBtn.addEventListener("click", function () { SFX.click(); App.openWorld({ gesture: true }); });
    var partnerBtn = view.querySelector("#btnPartner");
    if (partnerBtn) partnerBtn.addEventListener("click", function () { SFX.click(); App.openWorldAt("hatchery"); });
    var parentBtn = view.querySelector("#btnMyParent");
    if (parentBtn) parentBtn.addEventListener("click", function () { SFX.click(); App.go("parent"); });
    App.refreshHeader();
  }

  function renderPartner() {
    var st = S.state;
    var d = S.getActive();
    var spec = D.SPECIES[d.id] || {};
    var stage = d.stage || 0;
    var stageBadge = '<span class="stage-badge s' + stage + '">' + stageInfo(stage).icon + " " + stageInfo(stage).name + "</span>";
    var eqCount = Object.keys(d.equip || {}).length;
    var topRarity = 0;
    Object.keys(d.equip || {}).forEach(function (slot) {
      var it = D.gearById && D.gearById(d.equip[slot]);
      if (it && it.tier > topRarity) topRarity = it.tier;
    });
    if (eqCount >= 2 || topRarity >= 3) stageBadge += ' <span class="stage-badge s3" style="border-color:#e8a25a;color:#b2530b">🛡 战甲形态</span>';
    var dinos = (st.dinos && st.dinos.length) ? st.dinos : [d];
    var rows = dinos.map(function (x) {
      var sp = D.SPECIES[x.id] || {};
      var active = x.id === d.id;
      var stg = stageInfo(x.stage || 0);
      var rowArt = artSpriteUrl(x.id, x.stage || 0);
      var rowIcoCls = CLAY_ART_DEFAULT ? "pr-ico-clay" : "pr-ico-real";
      var rowImgCls = CLAY_ART_DEFAULT ? "pr-clay-ico" : "pr-real-ico";
      var rowIco = rowArt
        ? '<span class="pr-ico ' + rowIcoCls + '" data-pr-fb="' + esc(stg.icon || "🦖") + '"><img class="' + rowImgCls + '" src="' + rowArt + '" alt="' + esc((sp.name || x.id) + " " + stg.name + artImgLabel()) + '" loading="lazy" decoding="async"></span>'
        : '<span class="pr-ico">' + (stg.icon || "🦖") + '</span>';
      return '<div class="partner-row' + (active ? " on" : "") + '">' + rowIco +
        '<div class="pr-info"><b>' + esc(x.nick || sp.name || x.id) + '</b><small>' + esc(sp.name || x.id) + " · " + esc(stg.name) + " · " + (x.xp || 0) + ' XP</small></div>' +
        (active ? '<span class="pr-now">当前同行</span>' : '<button type="button" class="btn ghost sm pr-use" data-partner-id="' + esc(x.id) + '">选为同行</button>') + "</div>";
    }).join("");
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view partner-v175">' +
      '<div class="card partner-head">' +
        '<div class="partner-head-row"><button class="btn ghost sm" id="btnPartnerBack">' + uiIcon("arrowLeft") + ' ' + (worldMode ? '回大世界' : '回我的') + '</button><h2>' + uiIcon("users") + ' 伙伴 / 我的恐龙</h2></div>' +
        '<div class="partner-char-wrap"><img class="char-photo char-photo-partner" src="assets/char/partner_explorer.webp" alt="冒险家" decoding="async" loading="lazy" onerror="this.style.display=\'none\'"></div>' +
        '<div class="sub">这里是你和恐龙伙伴的成长中心：抚摸、喂养、进化与属性都在这里。「同行伙伴」只在进入战斗/地下城时使用，首页不再摆恐龙数值。</div>' +
      '</div>' +
      '<div class="card home-hero partner-hero" style="text-align:center">' +
        '<div class="hero-kicker">我的伙伴 · ' + (d.nick ? '<span class="partner-nick">' + esc(d.nick) + "</span> · " + esc(spec.name) : esc(spec.name)) + " · " + esc(D.TIERS[d.tier].name) + "</div>" +
        '<div class="hit-target" id="homeDino" style="max-width:190px;margin:0 auto"></div>' +
        stageBadge +
        growthRoad(stage, d.xp, d.id) +
        '<div class="sub tiny-note">' + esc(stageInfo(stage).desc) + "</div>" +
        '<div class="partner-hero-actions">' +
          '<button class="btn ghost sm" id="btnProfile" style="margin-top:8px">' + uiIcon("book") + ' 恐龙档案 <small>可朗读</small></button>' +
          '<button class="btn ghost sm" id="btnPartnerWardrobe" style="margin-top:8px">' + uiIcon("shirt") + ' 装扮 <small>已穿 ' + eqCount + "/7 件</small></button>" +
          '<button class="btn ghost sm" id="btnAdvDress" style="margin-top:8px">' + uiIcon("shirt") + ' 冒险家装扮 <small>已穿 ' + advEquippedCountNow() + "/6 件</small></button>" +
        "</div>" +
        renderTag() +
      "</div>" +
      '<div class="card partner-team">' +
        '<div class="section-title" style="margin-top:0">' + uiIcon("users") + ' 同行伙伴</div>' +
        '<div class="sub" style="text-align:left">进入战斗 / 地下城 / 经典副本时，会用这里的当前同行伙伴。点下面可以把其他恐龙换为同行。</div>' +
        '<div class="partner-list">' + rows + "</div>" +
      "</div>" +
      '<div class="card partner-quick">' +
        '<button class="btn ghost block" id="btnPartnerWorld">' + uiIcon("map") + ' 去大世界</button>' +
      "</div>" +
      "</div>";
    var back = view.querySelector("#btnPartnerBack");
    if (back) back.addEventListener("click", function () { SFX.click(); if (worldMode && App.returnToWorld) App.returnToWorld(); else App.go("home"); });
    var profBtn = view.querySelector("#btnProfile");
    if (profBtn) profBtn.addEventListener("click", function () { SFX.click(); if (window.SpeciesUI) window.SpeciesUI.render(d.id, { from: "partner" }); });
    var wb = view.querySelector("#btnPartnerWardrobe");
    if (wb) wb.addEventListener("click", function () { SFX.click(); if (window.Gacha && window.Gacha.openWardrobe) window.Gacha.openWardrobe(); });
    var advBtn = view.querySelector("#btnAdvDress");
    if (advBtn) advBtn.addEventListener("click", function () { SFX.click(); openAdvDress("hat"); });
    var pworld = view.querySelector("#btnPartnerWorld");
    if (pworld) pworld.addEventListener("click", function () { SFX.click(); App.openWorld({ gesture: true }); });
    view.querySelectorAll("[data-partner-id]").forEach(function (b) {
      b.addEventListener("click", function () {
        SFX.click();
        var id = b.getAttribute("data-partner-id");
        if (S.setActiveDino) S.setActiveDino(id);
        App.refreshHeader();
        App.toast("🐾 已设为同行伙伴！");
        renderPartner();
      });
    });
    // 伙伴页保留抚摸/部位互动（原首页互动迁到这里）
    var box = view.querySelector("#homeDino");
    var lastTap = 0;
    var mountStage = S.shownStage(d);
    var homeMount = Dino.mount(box, {
      spec: d.id, tier: d.tier, stage: mountStage, equip: d.equip, interactive: true,
      onPart: function (part) {
        var now = Date.now();
        var msgs = { head: "嗷呜～", body: "咚咚！", tail: "啪！", legs: "咚！咚！", arms: "咔嚓！", egg: "笃笃笃…" };
        if (stage === 0) { App.toast("🥚 蛋里传来声音：再答对几道题，我就要破壳啦！"); return; }
        if (now - lastTap < 400) {
          var praise = ["好开心！", "再摸一下～", "嘻嘻！", "最喜欢你啦！", "摸摸头，真乖～"];
          App.toast(praise[D.rnd(0, praise.length - 1)]);
          Dino.jump(homeMount);
          App.hearts();
          lastTap = 0;
        } else {
          App.toast(msgs[part] || "～");
          lastTap = now;
        }
      }
    });
    /* v180：支持的物种/阶段在 Dino.mount 后自动换黏土精灵；这里再确认一次并绑定同行列表/进化预览的缺图回退 */
    try { applyArtToMountElement(box, d.id, mountStage); } catch (eClay) {}
    Array.prototype.forEach.call(view.querySelectorAll(".pr-ico-clay img, .pr-ico-real img"), function (im) {
      im.addEventListener("error", function () {
        var par = im.parentNode; if (!par) return;
        par.classList.remove("pr-ico-clay", "pr-ico-real");
        par.textContent = par.getAttribute("data-pr-fb") || "🦖";
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll(".gs-clay-ico, .gs-real-ico"), function (im) {
      im.addEventListener("error", function () {
        var par = im.parentNode; if (!par) return;
        par.textContent = im.getAttribute("data-gs-fb") || "🥚";
      });
    });
    if (mountStage === 0 && CLAY_ART_DEFAULT) {
      try {
        var rdEgg = box.querySelector(".rdino");
        if (rdEgg) rdEgg.classList.add("clay-egg-mode");
        var zoomEgg = box.querySelector(".rdino-zoom");
        if (zoomEgg) {
          var clayWrap = document.createElement("div");
          clayWrap.className = "clay-egg-wrap";
          clayWrap.setAttribute("aria-hidden", "true");
          clayWrap.innerHTML = clayEggSVG("Partner");
          zoomEgg.insertBefore(clayWrap, zoomEgg.firstChild);
        }
      } catch (eEgg) {}
    }
    updateRenderTag();
    App.refreshHeader();
  }

  function dashCell(ico, big, small) {
    return '<div class="dash-cell"><div class="di">' + ico + "</div><b>" + big + "</b><span>" + small + "</span></div>";
  }
  function feedHTML() {
    var g = S.state.growth || [];
    if (!g.length) return '<div class="sub" style="font-size:12px">这里会记录你的每一次小进步 ✨</div>';
    return g.slice(0, 5).map(function (x) {
      return '<div class="feed-item"><span class="fi">' + x.icon + "</span><em>" + esc(x.t) + "</em></div>";
    }).join("");
  }

  /* 渲染引擎指示灯 */
  /* 渲染引擎指示灯：这是给家长排查用的，孩子读不懂，所以只在调试模式里出现（v94） */
  function renderTag() {
    if (!(S.state && S.state.godMode)) return "";
    return '<div class="render-tag" id="renderTag">🎨 渲染中…</div>';
  }
  function updateRenderTag() {
    var el = document.getElementById("renderTag");
    if (!el) return;
    var eng = (typeof window !== "undefined" && window.__RENDER_ENGINE) || "unknown";
    var stats = (typeof window !== "undefined" && window.__RENDER_STATS) || null;
    var fails = stats ? ((stats.fails.realistic || 0) + (stats.fails.bitmap || 0)) : 0;
    var txt, cls;
    if (eng === "realistic") { txt = "🦖 写实恐龙立绘"; cls = "render-tag ok"; }
    else if (eng === "bitmap") { txt = "🖌️ 兜底位图渲染"; cls = "render-tag warn"; }
    else { txt = "🎨 渲染中…"; cls = "render-tag"; }
    try { el.className = cls; } catch (e) {}
    el.innerHTML = txt + (fails > 0 ? "（渲染层降级 " + fails + " 次）" : "");
  }
  /* 玩法入口方块：图标 + 名字 + 一行说明，整块都能点（≥56px 高，手指好按）*/
  /* 家长在面板里可以藏起某个玩法：藏了就当它不存在（tile 返回空串） */
  /* 只数"恐龙图鉴"里的 118 只：神话生物也住在 dinos 里，但不算在图鉴里（否则会数出 119/118） */
  function T(id, ico, name, sub, cls, wide, go) {
    if (id && S.isHidden && S.isHidden(id)) return "";
    return tile(id, ico, name, sub, cls, wide, go);
  }
  function tile(id, ico, name, sub, cls, wide, go) {
    var icoHtml = (ico && UI_ICONS[ico]) ? uiIcon(ico) : ico;
    return '<button class="btn tile ' + cls + (wide ? " wide" : "") + '"' +
      (id ? ' id="' + id + '"' : "") + (go ? ' data-go="' + go + '"' : "") + ">" +
      '<span class="t-ico">' + icoHtml + "</span>" +
      '<span class="t-name">' + name + "</span>" +
      '<span class="t-sub">' + sub + "</span></button>";
  }

  /* ---------- 安装提示 ---------- */
  /* v95：原来是一条常驻在首页最顶上的 13px 说明条 —— 那是写给家长的，孩子读不懂，
   * 还占掉小屏第一屏的空间。改成首访 3 秒后的一次 toast，看过就记住不再打扰。 */
  function maybeInstallToast() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
      if (localStorage.getItem("dino-install-hint-hide") === "1") return;
      localStorage.setItem("dino-install-hint-hide", "1");
    } catch (e) { return; }
    setTimeout(function () {
      if (App && App.toast) App.toast("📲 点分享 → 添加到主屏幕，离线也能玩");
    }, 3000);
  }

  /* ---------- 事件绑定 & 启动 ---------- */
  function boot() {
    var sp = document.getElementById("bootSplash");
    if (sp && sp.remove) sp.remove();   // v137：bundle 就绪，撤加载splash
    S.load();
    SFX.setEnabled(S.state.sfx);
    Academy.setApp(App);
    Library.setApp(App);
    Gacha.setApp(App);
    Battle.setApp(App);
    if (window.Dungeon) window.Dungeon.setApp(App);
    if (window.Island) window.Island.setApp(App);
    if (window.PaintShop && window.PaintShop.setApp) window.PaintShop.setApp(App);
    if (window.CodeMaze && window.CodeMaze.setApp) window.CodeMaze.setApp(App);
    if (window.Monopoly && window.Monopoly.setApp) window.Monopoly.setApp(App);
    if (window.Gomoku && window.Gomoku.setApp) window.Gomoku.setApp(App);
    if (window.Sandbox && window.Sandbox.setApp) window.Sandbox.setApp(App);
    if (window.FoodWeb && window.FoodWeb.setApp) window.FoodWeb.setApp(App);
    if (window.Olympic && window.Olympic.setApp) window.Olympic.setApp(App);
    if (window.Fossil && window.Fossil.setApp) window.Fossil.setApp(App);
    if (window.EatGame && window.EatGame.setApp) window.EatGame.setApp(App);
    Parent.setApp(App);
    if (window.Express && window.Express.setApp) window.Express.setApp(App);
    if (window.SpeciesUI) window.SpeciesUI.setApp(App);

    ensureWorldHomeBtn();
    worldSyncChrome();
    try { applyUiChrome(); } catch (eUi) {}
    /* 从大世界用弹层方式打开的玩法（如装扮）：弹层一关就回大世界原地 */
    document.addEventListener("click", function () {
      if (!worldOverlay || !worldMode) return;
      setTimeout(function () {
        if (!worldOverlay || !worldMode) return;
        var ov = document.getElementById("overlayRoot");
        if (!ov || !String(ov.innerHTML || "").trim()) {
          worldOverlay = false;
          App.returnToWorld();
        }
      }, 30);
    }, true);
    document.getElementById("tabbar").querySelectorAll(".tab").forEach(function (b) {
      b.addEventListener("click", function () {
        SFX.click();
        App.go(b.getAttribute("data-tab"));
      });
    });
    document.getElementById("hdrStars").addEventListener("click", function () { SFX.click(); App.go("gacha"); });
    document.getElementById("hdrLayer").addEventListener("click", function () { SFX.click(); App.go("battle"); });
    var lockBtn = document.getElementById("btnParent");
    if (lockBtn) lockBtn.addEventListener("click", function () { SFX.click(); App.go("parent"); });

    if (window.Dino6 && window.Dino6.preloadAll) { try { window.Dino6.preloadAll(); } catch (e) {} }

    S.on("stars", function (info) {
      App.refreshHeader();
      App.toast("+" + info.n + " ⭐ " + (info.reason ? "（" + info.reason + "）" : ""));
    });
    S.on("xp", function (info) {
      if (info && info.n > 0) {
        App.floatXP("+" + info.n + " XP");
        App.refreshHeader();
      }
    });
    S.on("stageup", function (info) {
      var d = info && info.dino;
      if (!d) return;
      var from = Math.max(0, d.stage - (info.ups || 1));
      S.addGrowth(d.name + " 进化成「" + stageInfo(d.stage).name + "」！", "🎉");
      setTimeout(function () { App.evoCelebrate(d, from, d.stage); }, 120);
    });

    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      /* 有新版本接手的瞬间刷新一次：不刷会出现"旧外壳 + 新资源"的半残页面
       * （页面还拿着上一版的脚本，新功能点了没反应）。只刷一次，不会循环。 */
      try {
        var hadController = !!navigator.serviceWorker.controller;
        if (typeof navigator.serviceWorker.addEventListener === "function") {
          navigator.serviceWorker.addEventListener("controllerchange", function () {
            if (!hadController) return;
            try {
              if (sessionStorage.getItem("dp-sw-reloaded")) return;
              sessionStorage.setItem("dp-sw-reloaded", "1");
            } catch (e) { return; }
            location.reload();
          });
        }
      } catch (e) {}
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }

    try {
      /* v195：默认直接进入大世界（启动非手势不请求原生全屏）；没有沙盒环境时退回「我的」 */
      try {
        if (window.Sandbox && typeof window.Sandbox.render === "function" && window.G3D && window.G3D.ready) App.openWorld({ auto: true });
        else App.go("home");
      } catch (eBootWorld) { try { App.go("home"); } catch (eBootHome) {} }
      document.addEventListener("keydown", function (ev) {
        if (!ev || (ev.key !== "Escape" && ev.key !== "Esc")) return;
        if (worldMode && !worldAtWorld && !worldLaunching) { try { ev.preventDefault(); } catch (eK) {} App.returnToWorld(); }
      }, false);
      window.addEventListener("popstate", function () { if (worldMode && !worldAtWorld && !worldLaunching) { try { App.returnToWorld(); } catch (ePop) {} } });
      try { window.dispatchEvent(new Event("dp-sprites")); } catch (e) {}
      if (S._recovered) App.toast("⚠️ 上次的存档没写完整，已经用备份恢复到最近一次");
      maybeInstallToast();
    } catch (e) {
      try {
        var v = document.getElementById("view");
        v.innerHTML = '<div class="card" style="text-align:center">' +
          "<h2>⚠️ 页面加载出错了</h2>" +
          '<div class="sub">' + String(e && e.message) + "</div>" +
          '<button class="btn block" onclick="location.reload()">刷新重试</button></div>';
      } catch (e2) {}
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.App = App;
})(this);
