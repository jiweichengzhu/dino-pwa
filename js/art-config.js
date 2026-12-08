/* ===== 恐龙拼音大冒险 · 艺术配置（v1 · 真实解剖 × 潮玩机甲点缀） =====
 * 消费方：js/render2.js（Canvas 位图渲染器）。读取方式：浅合并 defaults + specs[物种id]。
 * 设计原则（详见 docs/art-spec.md）：
 *  - 配色：低饱和自然色系（灰绿/土棕/褐红/深青/沙黄），参考真实动物皮肤；
 *    accent 机甲只做点缀：普通/稀有/史诗 #ff9a3c 橙，传说(4档) #ffd86a 金。
 *  - 比例：数值为 js/dino.js PLANS 骨架几何的倍率。
 *      兽脚类 ther：头小颈壮后肢粗 head 0.85-0.95 / leg 1.1-1.2；
 *      迅猛龙 rapt：细长 body ≈0.95 / leg 1.1；
 *      剑龙/甲龙 steg|anky：低矮 leg 0.9 / body 1.1；
 *      蜥脚类 saur：颈长 neck 1.1-1.4。
 *  - 花纹：肉食多用 stripes（条纹），草食多用 spots（斑点）或 none。
 *  - 纹理：scale 鳞片大小倍率；density 鳞片密度倍率（甲龙大骨板 scale↑density↓，小兽脚类细鳞 scale↓density↑）。
 * classic scripts（禁 ES module）；window 与 module.exports 双导出。
 */
(function (root) {
  "use strict";

  var ACCENT_ORANGE = "#ff9a3c"; // 普通/稀有/史诗 机甲能量橙
  var ACCENT_GOLD = "#ffd86a";   // 传说档 金色能量

  var defaults = {
    proportions: { head: 1.0, neck: 1.0, leg: 1.0, body: 1.0 },
    palette: {
      bodyTop: "#7a8a72",    // 背部（受光面主色）
      bodyBottom: "#5b6a54", // 侧腹/四肢（暗面）
      belly: "#ccd4c0",      // 腹部亮色
      accent: ACCENT_ORANGE, // 机甲能量点缀
      dark: "#232b20"        // 轮廓/阴影暗色
    },
    pattern: { type: "none", color: "#4a5542" }, // stripes | spots | none
    texture: { scale: 1, density: 1 }
  };

  var specs = {
    /* ================= 兽脚类（霸王龙骨架 · 肉食，条纹为主） ================= */
    tyranno: {
      proportions: { head: 0.9, neck: 0.98, leg: 1.15, body: 1.0 },
      palette: { bodyTop: "#7a5a45", bodyBottom: "#5f4636", belly: "#cbb094", accent: ACCENT_GOLD, dark: "#2b1f18" },
      pattern: { type: "stripes", color: "#4a3527" },
      texture: { scale: 1.05, density: 1.0 }
    },
    carnotaur: {
      proportions: { head: 0.85, neck: 0.95, leg: 1.15, body: 1.0 },
      palette: { bodyTop: "#8a5a4a", bodyBottom: "#6b4437", belly: "#cfa88f", accent: ACCENT_ORANGE, dark: "#2e201a" },
      pattern: { type: "none", color: "#573829" }, // 真实牛龙皮肤为骨质小瘤，无花纹
      texture: { scale: 0.9, density: 1.4 }
    },
    allosaur: {
      proportions: { head: 0.92, neck: 0.98, leg: 1.12, body: 1.0 },
      palette: { bodyTop: "#6f7f62", bodyBottom: "#54624a", belly: "#b8c2a2", accent: ACCENT_ORANGE, dark: "#232b20" },
      pattern: { type: "stripes", color: "#46523c" },
      texture: { scale: 1.0, density: 1.1 }
    },
    yongchuan: {
      proportions: { head: 0.88, neck: 0.98, leg: 1.15, body: 1.0 },
      palette: { bodyTop: "#8a6f4a", bodyBottom: "#6c5638", belly: "#cdb58e", accent: ACCENT_ORANGE, dark: "#2b2215" },
      pattern: { type: "stripes", color: "#57442b" },
      texture: { scale: 1.05, density: 1.0 }
    },
    dilopho: {
      proportions: { head: 0.85, neck: 0.95, leg: 1.1, body: 0.98 },
      palette: { bodyTop: "#7f7a52", bodyBottom: "#615e3d", belly: "#c2b98e", accent: ACCENT_ORANGE, dark: "#262417" },
      pattern: { type: "spots", color: "#54512f" },
      texture: { scale: 0.9, density: 1.2 }
    },
    carchar: {
      proportions: { head: 0.9, neck: 0.98, leg: 1.15, body: 1.02 },
      palette: { bodyTop: "#5f6f7a", bodyBottom: "#48545e", belly: "#aab6be", accent: ACCENT_GOLD, dark: "#1e252b" },
      pattern: { type: "stripes", color: "#3a444c" },
      texture: { scale: 1.05, density: 1.0 }
    },
    giganto: {
      proportions: { head: 0.9, neck: 0.98, leg: 1.15, body: 1.03 },
      palette: { bodyTop: "#5d6478", bodyBottom: "#464c5c", belly: "#a8adbd", accent: ACCENT_GOLD, dark: "#1d212c" },
      pattern: { type: "stripes", color: "#39404f" },
      texture: { scale: 1.05, density: 1.0 }
    },
    tarbosaur: {
      proportions: { head: 0.88, neck: 0.98, leg: 1.15, body: 1.0 },
      palette: { bodyTop: "#8a7552", bodyBottom: "#6b5a3f", belly: "#cbb892", accent: ACCENT_ORANGE, dark: "#282114" },
      pattern: { type: "none", color: "#574830" },
      texture: { scale: 1.05, density: 1.0 }
    },
    cerato: {
      proportions: { head: 0.9, neck: 0.95, leg: 1.1, body: 0.98 },
      palette: { bodyTop: "#7d5f63", bodyBottom: "#60484b", belly: "#bda4a6", accent: ACCENT_ORANGE, dark: "#281d1f" },
      pattern: { type: "spots", color: "#523f42" },
      texture: { scale: 0.95, density: 1.15 }
    },
    gorgosaur: {
      proportions: { head: 0.9, neck: 0.98, leg: 1.12, body: 1.0 },
      palette: { bodyTop: "#6d5f78", bodyBottom: "#53485d", belly: "#ada2b8", accent: ACCENT_ORANGE, dark: "#221d28" },
      pattern: { type: "stripes", color: "#453b4f" },
      texture: { scale: 1.0, density: 1.05 }
    },

    /* ================= 迅猛龙骨架（肉食，细长，条纹/羽纹） ================= */
    raptor: {
      proportions: { head: 0.95, neck: 1.0, leg: 1.1, body: 0.95 },
      palette: { bodyTop: "#6f7d5c", bodyBottom: "#556147", belly: "#bac2a0", accent: ACCENT_ORANGE, dark: "#232b1c" },
      pattern: { type: "stripes", color: "#46523a" },
      texture: { scale: 0.85, density: 1.3 }
    },
    deinonych: {
      proportions: { head: 0.98, neck: 1.0, leg: 1.1, body: 0.95 },
      palette: { bodyTop: "#5f7d74", bodyBottom: "#49615a", belly: "#a8bdb4", accent: ACCENT_ORANGE, dark: "#1f2926" },
      pattern: { type: "none", color: "#3f524b" },
      texture: { scale: 0.85, density: 1.25 }
    },
    utahraptor: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.1, body: 0.97 },
      palette: { bodyTop: "#61707d", bodyBottom: "#4a565f", belly: "#acb6be", accent: ACCENT_ORANGE, dark: "#1f252b" },
      pattern: { type: "stripes", color: "#3c444d" },
      texture: { scale: 0.9, density: 1.25 }
    },
    micro: {
      proportions: { head: 0.92, neck: 1.0, leg: 1.05, body: 0.9 },
      palette: { bodyTop: "#7d6270", bodyBottom: "#604b55", belly: "#bda6ae", accent: ACCENT_ORANGE, dark: "#291f24" },
      pattern: { type: "spots", color: "#523e46" },
      texture: { scale: 0.8, density: 1.4 }
    },
    oviraptor: {
      proportions: { head: 0.9, neck: 1.0, leg: 1.05, body: 0.93 },
      palette: { bodyTop: "#8a7d5c", bodyBottom: "#6b6147", belly: "#ccc0a0", accent: ACCENT_ORANGE, dark: "#2a2518" },
      pattern: { type: "none", color: "#574e33" },
      texture: { scale: 0.85, density: 1.2 }
    },
    ornitho: {
      proportions: { head: 0.9, neck: 1.05, leg: 1.1, body: 0.93 },
      palette: { bodyTop: "#77815f", bodyBottom: "#5b6349", belly: "#bfc5a4", accent: ACCENT_ORANGE, dark: "#242a1c" },
      pattern: { type: "stripes", color: "#4c543b" },
      texture: { scale: 0.85, density: 1.3 }
    },
    therizino: {
      proportions: { head: 0.9, neck: 1.05, leg: 1.1, body: 0.98 },
      palette: { bodyTop: "#6d7d62", bodyBottom: "#53614a", belly: "#b6c2a4", accent: ACCENT_GOLD, dark: "#232b1f" },
      pattern: { type: "spots", color: "#48553f" },
      texture: { scale: 1.0, density: 1.15 }
    },
    compsognath: {
      proportions: { head: 0.9, neck: 1.0, leg: 1.05, body: 0.88 },
      palette: { bodyTop: "#807d58", bodyBottom: "#62603f", belly: "#c3be96", accent: ACCENT_ORANGE, dark: "#272515" },
      pattern: { type: "spots", color: "#55522f" },
      texture: { scale: 0.8, density: 1.4 }
    },
    pyroraptor: {
      proportions: { head: 0.95, neck: 1.0, leg: 1.1, body: 0.95 },
      palette: { bodyTop: "#8a5f4a", bodyBottom: "#6b4736", belly: "#cba88f", accent: ACCENT_ORANGE, dark: "#2d2018" },
      pattern: { type: "stripes", color: "#573a2b" },
      texture: { scale: 0.85, density: 1.3 }
    },
    mononyk: {
      proportions: { head: 0.92, neck: 1.0, leg: 1.05, body: 0.92 },
      palette: { bodyTop: "#5f7a7d", bodyBottom: "#485e61", belly: "#a8bdbd", accent: ACCENT_ORANGE, dark: "#1e2727" },
      pattern: { type: "none", color: "#3f5254" },
      texture: { scale: 0.8, density: 1.3 }
    },

    /* ================= 角龙骨架（草食，斑点为主，头大） ================= */
    tricera: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.0, body: 1.05 },
      palette: { bodyTop: "#6d7d60", bodyBottom: "#536147", belly: "#b6c2a2", accent: ACCENT_ORANGE, dark: "#222b1e" },
      pattern: { type: "spots", color: "#475339" },
      texture: { scale: 1.1, density: 1.0 }
    },
    pentacera: {
      proportions: { head: 1.05, neck: 1.0, leg: 1.0, body: 1.06 },
      palette: { bodyTop: "#616478", bodyBottom: "#4a4c5c", belly: "#a9acbc", accent: ACCENT_GOLD, dark: "#1e202c" },
      pattern: { type: "spots", color: "#3c3e4e" },
      texture: { scale: 1.1, density: 1.0 }
    },
    styraco: {
      proportions: { head: 0.98, neck: 1.0, leg: 1.0, body: 1.04 },
      palette: { bodyTop: "#7d6268", bodyBottom: "#5f4a4f", belly: "#bda6aa", accent: ACCENT_ORANGE, dark: "#281e21" },
      pattern: { type: "spots", color: "#523e42" },
      texture: { scale: 1.1, density: 1.0 }
    },
    chasmo: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.0, body: 1.03 },
      palette: { bodyTop: "#5f7d70", bodyBottom: "#485f56", belly: "#a8bdb2", accent: ACCENT_ORANGE, dark: "#1e2824" },
      pattern: { type: "none", color: "#3f524a" },
      texture: { scale: 1.05, density: 1.0 }
    },
    proto: {
      proportions: { head: 0.95, neck: 1.0, leg: 0.98, body: 1.0 },
      palette: { bodyTop: "#6a757d", bodyBottom: "#525a61", belly: "#b2bac0", accent: ACCENT_ORANGE, dark: "#21262b" },
      pattern: { type: "none", color: "#454c52" },
      texture: { scale: 1.0, density: 1.1 }
    },
    pachy: {
      proportions: { head: 0.9, neck: 1.0, leg: 1.02, body: 1.0 },
      palette: { bodyTop: "#786678", bodyBottom: "#5c4d5c", belly: "#b8aab8", accent: ACCENT_ORANGE, dark: "#252025" },
      pattern: { type: "none", color: "#4e3f4e" },
      texture: { scale: 1.0, density: 1.15 }
    },
    centrosaur: {
      proportions: { head: 0.98, neck: 1.0, leg: 1.0, body: 1.03 },
      palette: { bodyTop: "#87785a", bodyBottom: "#685c44", belly: "#c9bb99", accent: ACCENT_ORANGE, dark: "#292315" },
      pattern: { type: "spots", color: "#564a33" },
      texture: { scale: 1.1, density: 1.0 }
    },
    sinocera: {
      proportions: { head: 1.05, neck: 1.0, leg: 1.0, body: 1.05 },
      palette: { bodyTop: "#696278", bodyBottom: "#504b5d", belly: "#aaa4b8", accent: ACCENT_ORANGE, dark: "#211e28" },
      pattern: { type: "spots", color: "#423d4f" },
      texture: { scale: 1.1, density: 1.0 }
    },

    /* ================= 剑龙骨架（草食，低矮，斑点为主） ================= */
    stego: {
      proportions: { head: 0.98, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#758060", bodyBottom: "#59634a", belly: "#bcc4a4", accent: ACCENT_ORANGE, dark: "#232a1c" },
      pattern: { type: "none", color: "#4a553c" },
      texture: { scale: 1.15, density: 0.95 }
    },
    kentro: {
      proportions: { head: 0.98, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#847354", bodyBottom: "#64583f", belly: "#c2b492", accent: ACCENT_ORANGE, dark: "#272112" },
      pattern: { type: "spots", color: "#52472e" },
      texture: { scale: 1.15, density: 0.95 }
    },
    tuojiang: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.92, body: 1.1 },
      palette: { bodyTop: "#6e7d62", bodyBottom: "#545f4b", belly: "#b6c2a5", accent: ACCENT_ORANGE, dark: "#232b1f" },
      pattern: { type: "none", color: "#48553f" },
      texture: { scale: 1.15, density: 0.95 }
    },
    huayang: {
      proportions: { head: 0.95, neck: 1.0, leg: 0.9, body: 1.08 },
      palette: { bodyTop: "#6f6278", bodyBottom: "#554b5e", belly: "#b0a6b8", accent: ACCENT_ORANGE, dark: "#221e26" },
      pattern: { type: "spots", color: "#473e50" },
      texture: { scale: 1.1, density: 1.0 }
    },
    gigantspino: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.92, body: 1.1 },
      palette: { bodyTop: "#5f6878", bodyBottom: "#48505c", belly: "#a9aebc", accent: ACCENT_ORANGE, dark: "#1e2128" },
      pattern: { type: "spots", color: "#3b424e" },
      texture: { scale: 1.15, density: 0.95 }
    },
    lexovi: {
      proportions: { head: 0.98, neck: 1.0, leg: 0.9, body: 1.08 },
      palette: { bodyTop: "#71805e", bodyBottom: "#566348", belly: "#b9c3a2", accent: ACCENT_ORANGE, dark: "#232b1c" },
      pattern: { type: "none", color: "#4a553c" },
      texture: { scale: 1.1, density: 1.0 }
    },

    /* ================= 甲龙骨架（草食，重甲，大骨板鳞片） ================= */
    ankylo: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#6d7d5f", bodyBottom: "#536149", belly: "#b5c2a1", accent: ACCENT_ORANGE, dark: "#222b1e" },
      pattern: { type: "none", color: "#475339" },
      texture: { scale: 1.35, density: 0.85 }
    },
    euoplo: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#877552", bodyBottom: "#685a3f", belly: "#c9b892", accent: ACCENT_ORANGE, dark: "#282114" },
      pattern: { type: "spots", color: "#55492f" },
      texture: { scale: 1.35, density: 0.85 }
    },
    nodosaur: {
      proportions: { head: 0.98, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#72805f", bodyBottom: "#576348", belly: "#b9c3a3", accent: ACCENT_ORANGE, dark: "#232a1c" },
      pattern: { type: "spots", color: "#4a553b" },
      texture: { scale: 1.3, density: 0.9 }
    },
    polacanth: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#655f78", bodyBottom: "#4d485e", belly: "#a9a4b8", accent: ACCENT_ORANGE, dark: "#201e28" },
      pattern: { type: "none", color: "#423d4f" },
      texture: { scale: 1.35, density: 0.85 }
    },
    pinaco: {
      proportions: { head: 1.02, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#807b53", bodyBottom: "#625e3d", belly: "#c4bd97", accent: ACCENT_ORANGE, dark: "#272415" },
      pattern: { type: "none", color: "#554f30" },
      texture: { scale: 1.35, density: 0.85 }
    },
    saichania: {
      proportions: { head: 1.0, neck: 1.0, leg: 0.9, body: 1.1 },
      palette: { bodyTop: "#5f7d72", bodyBottom: "#485f57", belly: "#a8bdb4", accent: ACCENT_ORANGE, dark: "#1e2825" },
      pattern: { type: "spots", color: "#3f524b" },
      texture: { scale: 1.3, density: 0.9 }
    },

    /* ================= 蜥脚类骨架（草食，颈长 1.1-1.4） ================= */
    brachio: {
      proportions: { head: 1.0, neck: 1.15, leg: 1.05, body: 1.0 },
      palette: { bodyTop: "#87705a", bodyBottom: "#675544", belly: "#c5b096", accent: ACCENT_GOLD, dark: "#292116" },
      pattern: { type: "none", color: "#57442f" },
      texture: { scale: 1.15, density: 0.9 }
    },
    diplodocus: {
      proportions: { head: 0.95, neck: 1.3, leg: 1.0, body: 0.98 },
      palette: { bodyTop: "#76805f", bodyBottom: "#5a6349", belly: "#bdc4a4", accent: ACCENT_ORANGE, dark: "#242a1c" },
      pattern: { type: "spots", color: "#4d553c" },
      texture: { scale: 1.15, density: 0.9 }
    },
    bronto: {
      proportions: { head: 0.98, neck: 1.15, leg: 1.05, body: 1.02 },
      palette: { bodyTop: "#65707a", bodyBottom: "#4d565f", belly: "#afb6be", accent: ACCENT_ORANGE, dark: "#20252b" },
      pattern: { type: "spots", color: "#41484f" },
      texture: { scale: 1.15, density: 0.9 }
    },
    mamenchi: {
      proportions: { head: 0.92, neck: 1.4, leg: 1.0, body: 1.0 },
      palette: { bodyTop: "#6d7f6c", bodyBottom: "#536152", belly: "#b6c2b0", accent: ACCENT_ORANGE, dark: "#222b21" },
      pattern: { type: "none", color: "#485541" },
      texture: { scale: 1.15, density: 0.9 }
    },
    camara: {
      proportions: { head: 0.98, neck: 1.1, leg: 1.0, body: 1.0 },
      palette: { bodyTop: "#6e6478", bodyBottom: "#544c5e", belly: "#afa6b8", accent: ACCENT_ORANGE, dark: "#221e26" },
      pattern: { type: "spots", color: "#463e50" },
      texture: { scale: 1.15, density: 0.9 }
    },
    apato: {
      proportions: { head: 0.98, neck: 1.2, leg: 1.02, body: 1.0 },
      palette: { bodyTop: "#6f7f62", bodyBottom: "#55624a", belly: "#bac2a2", accent: ACCENT_ORANGE, dark: "#232b1f" },
      pattern: { type: "none", color: "#48553f" },
      texture: { scale: 1.15, density: 0.9 }
    },

    /* ================= 翼龙骨架（食鱼，膜翼，细鳞） ================= */
    ptera: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.0, body: 0.95 },
      palette: { bodyTop: "#5f7a7d", bodyBottom: "#485e61", belly: "#a8bcbd", accent: ACCENT_ORANGE, dark: "#1e2627" },
      pattern: { type: "none", color: "#3f5254" },
      texture: { scale: 0.8, density: 1.2 }
    },
    quetzal: {
      proportions: { head: 1.05, neck: 1.05, leg: 1.0, body: 0.95 },
      palette: { bodyTop: "#877a5c", bodyBottom: "#685e44", belly: "#c9be99", accent: ACCENT_GOLD, dark: "#292316" },
      pattern: { type: "stripes", color: "#564c33" },
      texture: { scale: 0.85, density: 1.15 }
    },
    pterodactyl: {
      proportions: { head: 0.95, neck: 1.0, leg: 0.98, body: 0.92 },
      palette: { bodyTop: "#786270", bodyBottom: "#5c4a55", belly: "#b8a6ae", accent: ACCENT_ORANGE, dark: "#251e22" },
      pattern: { type: "spots", color: "#4e3d46" },
      texture: { scale: 0.8, density: 1.2 }
    },
    nycto: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.0, body: 0.95 },
      palette: { bodyTop: "#5f6878", bodyBottom: "#48505c", belly: "#a8aebc", accent: ACCENT_ORANGE, dark: "#1e2128" },
      pattern: { type: "spots", color: "#3b424e" },
      texture: { scale: 0.8, density: 1.2 }
    },

    /* ================= 棘龙骨架（食鱼/肉食，长吻，背帆） ================= */
    spino: {
      proportions: { head: 0.98, neck: 1.0, leg: 1.1, body: 1.0 },
      palette: { bodyTop: "#5f6378", bodyBottom: "#484b5c", belly: "#a8abbc", accent: ACCENT_ORANGE, dark: "#1e2028" },
      pattern: { type: "stripes", color: "#3b3e4e" },
      texture: { scale: 1.0, density: 1.1 }
    },
    sucho: {
      proportions: { head: 1.0, neck: 1.0, leg: 1.1, body: 1.0 },
      palette: { bodyTop: "#5f7d6f", bodyBottom: "#485f54", belly: "#a8bdb1", accent: ACCENT_ORANGE, dark: "#1e2823" },
      pattern: { type: "stripes", color: "#3f5247" },
      texture: { scale: 1.0, density: 1.1 }
    },
    baryonyx: {
      proportions: { head: 1.02, neck: 1.0, leg: 1.08, body: 0.98 },
      palette: { bodyTop: "#61707d", bodyBottom: "#4a545f", belly: "#acb5be", accent: ACCENT_ORANGE, dark: "#1f252b" },
      pattern: { type: "stripes", color: "#3c444d" },
      texture: { scale: 1.0, density: 1.1 }
    },
    irritator: {
      proportions: { head: 0.98, neck: 1.0, leg: 1.05, body: 0.97 },
      palette: { bodyTop: "#728060", bodyBottom: "#576348", belly: "#b9c3a2", accent: ACCENT_ORANGE, dark: "#232b1d" },
      pattern: { type: "spots", color: "#4a553b" },
      texture: { scale: 1.0, density: 1.1 }
    }
  };

  var CFG = { defaults: defaults, specs: specs };

  if (typeof window !== "undefined") { window.ArtConfig = CFG; }
  if (typeof module !== "undefined" && module.exports) { module.exports = CFG; }
})(this);
