/* ===== 恐龙拼音大冒险 · 数据层 =====
 * 纯静态数据：拼音库 / 古诗词 / 恐龙物种 / 怪兽 / 装备 / 稀有度
 * 无任何第三方依赖。
 */
(function (root) {
  "use strict";

  /* ---------- 音节工具 ---------- */
  var INITIALS = ["zh","ch","sh","b","p","m","f","d","t","n","l","g","k","h","j","q","x","r","z","c","s","y","w"];
  var TONE_MAP = {
    "ā":1,"á":2,"ǎ":3,"à":4,"ē":1,"é":2,"ě":3,"è":4,
    "ī":1,"í":2,"ǐ":3,"ì":4,"ō":1,"ó":2,"ǒ":3,"ò":4,
    "ū":1,"ú":2,"ǔ":3,"ù":4,"ǖ":1,"ǘ":2,"ǚ":3,"ǜ":4
  };
  function toneOf(syl) {
    for (var i = 0; i < syl.length; i++) {
      var t = TONE_MAP[syl[i]];
      if (t) return t;
    }
    return 0; // 轻声
  }
  function splitSyl(syl) {
    var lower = syl.toLowerCase();
    for (var k = 0; k < INITIALS.length; k++) {
      var ini = INITIALS[k];
      if (lower.indexOf(ini) === 0) {
        var rest = syl.slice(ini.length);
        // y/w 当韵母没有剩余时归入整体认读
        return { initial: ini, final: rest, whole: (ini === "y" || ini === "w") && rest.length === 0 };
      }
    }
    return { initial: "", final: syl, whole: false };
  }
  function bareOf(syl) {
    // 去声调，用于"同声母/同韵母"干扰项
    var out = "";
    for (var i = 0; i < syl.length; i++) {
      var c = syl[i];
      for (var t in TONE_MAP) {
        if (t === c) { c = t.replace(/[āáǎà]/,"a").replace(/[ēéěè]/,"e").replace(/[īíǐì]/,"i").replace(/[ōóǒò]/,"o").replace(/[ūúǔùǖǘǚǜ]/,"u"); break; }
      }
      out += c;
    }
    return out;
  }

  /* ---------- 拼音库（音节, 例字, 例词） ---------- */
  var SYL_ROWS = [
    ["bā","八","爸爸"],["bá","拔","拔河"],["bǎ","把","把手"],["bà","爸","爸爸"],["bō","波","波浪"],
    ["bǐ","笔","铅笔"],["bù","不","不是"],["bēi","杯","杯子"],["bái","白","白色"],["bān","班","班级"],
    ["bāng","帮","帮忙"],["bīng","冰","冰块"],["pō","坡","山坡"],["pí","皮","皮球"],["pù","瀑","瀑布"],
    ["pǎo","跑","跑步"],["péng","朋","朋友"],["mā","妈","妈妈"],["mǎ","马","小马"],["mǐ","米","大米"],
    ["mù","木","木头"],["mén","门","大门"],["máo","猫","小猫"],["miàn","面","面条"],["míng","明","明天"],
    ["fù","父","父亲"],["fēng","风","大风"],["fēi","飞","飞机"],["fēn","分","分钟"],["fāng","方","方向"],
    ["dà","大","大象"],["dì","地","土地"],["dú","读","读书"],["dōng","冬","冬天"],["dēng","灯","台灯"],
    ["dòu","豆","豆子"],["diàn","电","电话"],["tā","他","他们"],["tǔ","土","土地"],["tiān","天","天空"],
    ["tài","太","太阳"],["tīng","听","听见"],["tù","兔","兔子"],["táo","桃","桃子"],["ná","拿","拿走"],
    ["nǐ","你","你好"],["niú","牛","小牛"],["niǎo","鸟","小鸟"],["nán","男","男生"],["néng","能","能力"],
    ["lā","拉","拉手"],["lǐ","李","李子"],["lù","路","马路"],["lǜ","绿","绿色"],["lán","蓝","蓝色"],
    ["liù","六","六个"],["lín","林","树林"],["lóng","龙","恐龙"],["liǎng","两","两个"],["luò","落","落叶"],
    ["gē","哥","哥哥"],["gāo","高","高兴"],["guā","瓜","西瓜"],["guó","国","国家"],["gǒu","狗","小狗"],
    ["guāng","光","阳光"],["kē","颗","颗粒"],["kǒu","口","门口"],["kāi","开","开门"],["kuài","快","快乐"],
    ["kàn","看","看见"],["kōng","空","天空"],["hé","河","小河"],["huā","花","花朵"],["huǒ","火","火车"],
    ["hóng","红","红色"],["hái","孩","孩子"],["hēi","黑","黑色"],["hòu","后","后面"],["jī","鸡","小鸡"],
    ["jiā","家","家人"],["jiǔ","九","九个"],["jiàn","见","见面"],["jīn","金","金色"],["jīng","京","北京"],
    ["jú","菊","菊花"],["qī","七","七个"],["qì","气","气球"],["qiū","秋","秋天"],["qián","前","前面"],
    ["qīng","青","青色"],["qún","群","群体"],["xī","西","西瓜"],["xià","下","下面"],["xiǎo","小","小鸟"],
    ["xīn","心","爱心"],["xīng","星","星星"],["xué","学","学习"],["xiě","写","写字"],["xiào","笑","微笑"],
    ["xuě","雪","雪花"],["zhī","只","一只"],["zhǐ","纸","白纸"],["zhōng","中","中间"],["zhù","住","住下"],
    ["zhuō","桌","桌子"],["zhuǎ","爪","爪子"],["zhǎo","找","找到"],["chī","吃","吃饭"],["chē","车","汽车"],
    ["chūn","春","春天"],["cháng","长","长短"],["chuān","穿","穿衣"],["chéng","城","城市"],["shí","十","十个"],
    ["shān","山","大山"],["shuǐ","水","喝水"],["shǒu","手","小手"],["shū","书","书本"],["shēng","生","生日"],
    ["shàng","上","上面"],["shuō","说","说话"],["rì","日","生日"],["rén","人","人们"],["rè","热","热闹"],
    ["ròu","肉","肉肉"],["rú","如","如果"],["zì","字","写字"],["zǎo","早","早上"],["zǒu","走","走路"],
    ["zuò","坐","坐下"],["zuì","最","最好"],["zǐ","子","孩子"],["cí","词","词语"],["cǎo","草","小草"],
    ["cài","菜","蔬菜"],["cūn","村","村子"],["cōng","葱","大葱"],["sì","四","四个"],["sān","三","三个"],
    ["sēn","森","森林"],["sòng","送","送给"],["sù","速","速度"],["sī","丝","丝绸"],["yī","一","一个"],
    ["yú","鱼","小鱼"],["yè","叶","树叶"],["yuè","月","月亮"],["yuán","圆","圆圈"],["yīn","音","音乐"],
    ["yún","云","白云"],["yīng","鹰","老鹰"],["yáng","羊","山羊"],["yǒu","有","没有"],["yòu","右","右边"],
    ["yǔ","雨","下雨"],["wǔ","五","五个"],["wǒ","我","我们"],["wán","玩","玩具"],["wén","文","文字"],
    ["wài","外","外面"],["wū","屋","屋子"],["ér","耳","耳朵"],["ài","爱","爱心"],["ān","安","安全"]
  ];
  var SYLLABLES = SYL_ROWS.map(function (r) {
    var sp = splitSyl(r[0]);
    return { s: r[0], c: r[1], w: r[2], i: sp.initial, f: sp.final, t: toneOf(r[0]) };
  });

  /* 干扰项生成：同声母 / 同韵母 / 随机，保证不重复 */
  function makeOptions(correctIdx, n) {
    var correct = SYLLABLES[correctIdx];
    var pool = [];
    SYLLABLES.forEach(function (syl, idx) {
      if (idx === correctIdx) return;
      var sameI = syl.i === correct.i && syl.s !== correct.s;
      var sameF = bareOf(syl.f) === bareOf(correct.f) && syl.s !== correct.s;
      pool.push({ idx: idx, sameI: sameI, sameF: sameF });
    });
    var sameIs = pool.filter(function (p) { return p.sameI; });
    var sameFs = pool.filter(function (p) { return p.sameF; });
    var rest = pool.filter(function (p) { return !p.sameI && !p.sameF; });
    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    var picks = [];
    shuffle(sameIs); shuffle(sameFs); shuffle(rest);
    var want = n - 1;
    while (want > 0 && (sameIs.length || sameFs.length || rest.length)) {
      var src = null;
      var r = Math.random();
      if (r < 0.45 && sameIs.length) src = sameIs;
      else if (r < 0.85 && sameFs.length) src = sameFs;
      else if (rest.length) src = rest;
      else if (sameIs.length) src = sameIs;
      else src = sameFs;
      var p = src.pop();
      if (p.idx === correctIdx) continue;
      var dup = picks.some(function (q) { return q === p.idx; });
      if (!dup) { picks.push(p.idx); want--; }
    }
    var all = [correctIdx].concat(picks);
    return shuffle(all);
  }

  /* ---------- 数学出题 ---------- */
  function makeMath(level, hard) {
    var a, b, op, ans;
    if (level <= 1) {
      // 20 以内
      op = Math.random() < 0.55 ? "+" : "-";
      if (op === "+") { a = rnd(2, 9); b = rnd(2, 9); ans = a + b; }
      else { a = rnd(2, 20); b = rnd(1, a); ans = a - b; }
      if (hard && Math.random() < 0.4) { a = rnd(10, 19); b = rnd(1, 10); op = a - b >= 0 ? "+" : "+"; }
    } else {
      // 100 以内
      op = Math.random() < 0.5 ? "+" : "-";
      if (op === "+") { a = rnd(10, 60); b = rnd(10, 90 - a); ans = a + b; }
      else { a = rnd(20, 100); b = rnd(10, a); ans = a - b; }
    }
    return { q: a + " " + op + " " + b + " = ?", ans: ans, a: a, b: b, op: op };
  }
  function rnd(lo, hi) { return Math.floor(Math.random() * (hi - lo + 1)) + lo; }
  /* v114：共享整数随机（含 hi<lo 收敛），各玩法不再各自拷贝 */
  function ri(rnd, lo, hi) { if (hi < lo) hi = lo; return lo + Math.floor(rnd() * (hi - lo + 1)); }

  /* ---------- 古诗词（小学生必背，带逐字拼音） ---------- */
  var POEMS = [
    { id:"jys", title:"静夜思", author:"李白", dynasty:"唐", motif:"🌙",
      lines:[
        {t:"床前明月光", p:"chuáng qián míng yuè guāng"},
        {t:"疑是地上霜", p:"yí shì dì shàng shuāng"},
        {t:"举头望明月", p:"jǔ tóu wàng míng yuè"},
        {t:"低头思故乡", p:"dī tóu sī gù xiāng"}
      ]},
    { id:"cx", title:"春晓", author:"孟浩然", dynasty:"唐", motif:"🌸",
      lines:[
        {t:"春眠不觉晓", p:"chūn mián bù jué xiǎo"},
        {t:"处处闻啼鸟", p:"chù chù wén tí niǎo"},
        {t:"夜来风雨声", p:"yè lái fēng yǔ shēng"},
        {t:"花落知多少", p:"huā luò zhī duō shǎo"}
      ]},
    { id:"ye", title:"咏鹅", author:"骆宾王", dynasty:"唐", motif:"🦢",
      lines:[
        {t:"鹅，鹅，鹅", p:"é é é"},
        {t:"曲项向天歌", p:"qū xiàng xiàng tiān gē"},
        {t:"白毛浮绿水", p:"bái máo fú lǜ shuǐ"},
        {t:"红掌拨清波", p:"hóng zhǎng bō qīng bō"}
      ]},
    { id:"mn", title:"悯农", author:"李绅", dynasty:"唐", motif:"🌾",
      lines:[
        {t:"锄禾日当午", p:"chú hé rì dāng wǔ"},
        {t:"汗滴禾下土", p:"hàn dī hé xià tǔ"},
        {t:"谁知盘中餐", p:"shuí zhī pán zhōng cān"},
        {t:"粒粒皆辛苦", p:"lì lì jiē xīn kǔ"}
      ]},
    { id:"dgql", title:"登鹳雀楼", author:"王之涣", dynasty:"唐", motif:"⛰️",
      lines:[
        {t:"白日依山尽", p:"bái rì yī shān jìn"},
        {t:"黄河入海流", p:"huáng hé rù hǎi liú"},
        {t:"欲穷千里目", p:"yù qióng qiān lǐ mù"},
        {t:"更上一层楼", p:"gèng shàng yī céng lóu"}
      ]},
    { id:"wls", title:"望庐山瀑布", author:"李白", dynasty:"唐", motif:"🌊",
      lines:[
        {t:"日照香炉生紫烟", p:"rì zhào xiāng lú shēng zǐ yān"},
        {t:"遥看瀑布挂前川", p:"yáo kàn pù bù guà qián chuān"},
        {t:"飞流直下三千尺", p:"fēi liú zhí xià sān qiān chǐ"},
        {t:"疑是银河落九天", p:"yí shì yín hé luò jiǔ tiān"}
      ]},
    { id:"zfbdc", title:"早发白帝城", author:"李白", dynasty:"唐", motif:"🚢",
      lines:[
        {t:"朝辞白帝彩云间", p:"zhāo cí bái dì cǎi yún jiān"},
        {t:"千里江陵一日还", p:"qiān lǐ jiāng líng yī rì huán"},
        {t:"两岸猿声啼不住", p:"liǎng àn yuán shēng tí bù zhù"},
        {t:"轻舟已过万重山", p:"qīng zhōu yǐ guò wàn chóng shān"}
      ]},
    { id:"jj", title:"绝句", author:"杜甫", dynasty:"唐", motif:"🍃",
      lines:[
        {t:"两个黄鹂鸣翠柳", p:"liǎng gè huáng lí míng cuì liǔ"},
        {t:"一行白鹭上青天", p:"yī háng bái lù shàng qīng tiān"},
        {t:"窗含西岭千秋雪", p:"chuāng hán xī lǐng qiān qiū xuě"},
        {t:"门泊东吴万里船", p:"mén bó dōng wú wàn lǐ chuán"}
      ]},
    { id:"jx", title:"江雪", author:"柳宗元", dynasty:"唐", motif:"❄️",
      lines:[
        {t:"千山鸟飞绝", p:"qiān shān niǎo fēi jué"},
        {t:"万径人踪灭", p:"wàn jìng rén zōng miè"},
        {t:"孤舟蓑笠翁", p:"gū zhōu suō lì wēng"},
        {t:"独钓寒江雪", p:"dú diào hán jiāng xuě"}
      ]},
    { id:"yzy", title:"游子吟", author:"孟郊", dynasty:"唐", motif:"🧵",
      lines:[
        {t:"慈母手中线", p:"cí mǔ shǒu zhōng xiàn"},
        {t:"游子身上衣", p:"yóu zǐ shēn shàng yī"},
        {t:"临行密密缝", p:"lín xíng mì mì féng"},
        {t:"意恐迟迟归", p:"yì kǒng chí chí guī"},
        {t:"谁言寸草心", p:"shuí yán cùn cǎo xīn"},
        {t:"报得三春晖", p:"bào dé sān chūn huī"}
      ]},
    { id:"zwl", title:"赠汪伦", author:"李白", dynasty:"唐", motif:"🚤",
      lines:[
        {t:"李白乘舟将欲行", p:"lǐ bái chéng zhōu jiāng yù xíng"},
        {t:"忽闻岸上踏歌声", p:"hū wén àn shàng tà gē shēng"},
        {t:"桃花潭水深千尺", p:"táo huā tán shuǐ shēn qiān chǐ"},
        {t:"不及汪伦送我情", p:"bù jí wāng lún sòng wǒ qíng"}
      ]},
    { id:"cyxy", title:"春夜喜雨", author:"杜甫", dynasty:"唐", motif:"🌧️",
      lines:[
        {t:"好雨知时节", p:"hǎo yǔ zhī shí jié"},
        {t:"当春乃发生", p:"dāng chūn nǎi fā shēng"},
        {t:"随风潜入夜", p:"suí fēng qián rù yè"},
        {t:"润物细无声", p:"rùn wù xì wú shēng"}
      ]}
  ];

  /* ---------- 合并《小学生必背古诗词 75 首》扩展（js/poems-75.js 提供其余 63 首） ---------- */
  if (typeof window !== "undefined" && window.POEMS75) {
    POEMS = POEMS.concat(window.POEMS75);
  } else if (typeof require === "function") {
    try {
      var _extra = require("./poems-75.js");
      if (_extra && _extra.length) POEMS = POEMS.concat(_extra);
    } catch (e) {}
  }
  /* ---------- 再合并 40 首拓展古诗词（js/poems-extra.js） ---------- */
  if (typeof window !== "undefined" && window.POEMS_EXTRA) {
    POEMS = POEMS.concat(window.POEMS_EXTRA);
  } else if (typeof require === "function") {
    try {
      var _extra2 = require("./poems-extra.js");
      if (_extra2 && _extra2.length) POEMS = POEMS.concat(_extra2);
    } catch (e) {}
  }

  /* ---------- 古诗年级（与小学语文教材大致对应，用于按年级限制难度） ---------- */
  var POEM_GRADE = {
    jys:1, cx:1, ye:1, mn:1, dgql:2, wls:2, zfbdc:2, jj:2, jx:2, yzy:1, zwl:2, cyxy:2,
    jn:1, cgx:3, clg:2, f:2, yl:2, hxos:2, lzc1:3, lzc2:3, cs:4, frl:3, lz:2, syesa:3,
    jyj:2, glyx:1, hhl:2, wtms:2, bdd:3, jj2:2, jpdx:2, fqyb:3, czxj:3, zcsb:4, ygz:2,
    sxs:3, wdt:3, lts:4, fdg:2, cs2:2, yjn:2, xecd:1, mn2:2, xyzb:2, sx:2, qm:2, jnc:3,
    f2:3, jysz:3, yr:2, bcgz:3, shx:4, lyys:3, yhs:3, hccj:2, txlb:2, xrjj:3, sqdz:3,
    se:3, qyjx:5, styx25:4, styx31:3, xc:2, xczs:2, cr:3, gsys:3, tla:4, yybz:3, xcsy:3,
    mh:3, shy:3, zs:3, sj:1, cj:1, jhz:5,
    zyssj:2, yss:1, qx:3, qq:2, ce:4, cyltwd:4, yhs2:2, hj:2, tdcnz:2, jj3:2, cyh:2,
    bld:3, dydszy:4, gsyg2:3, qx2:3, mrg:2, yx:1, nmgj:2, dzjts:2, qpg:2, wlj:2, yas:2,
    cw:2, sckdz:2, sxsxgd:2, zznb:2, qs:2, hua:1, zgar:2, qplcj:4, xjy:5, croc:3, xm:3,
    cjx:3, jnflgn:4, hs:4, syyw:3, ms:4, cwjx:5
  };
  POEMS.forEach(function (p) { p.g = POEM_GRADE[p.id] || 2; });
  /* 按年级拿古诗：默认当前年级，允许超前时最多多看一个年级 */
  function poemsFor(grade, advance) {
    var g = grade || 1;
    var max = g + (advance ? 1 : 0);
    var list = POEMS.filter(function (p) { return (p.g || 2) <= max; });
    return list.length >= 6 ? list : POEMS;
  }

  /* ---------- 稀有度（恐龙） ---------- */
  var TIERS = {
    1: { name:"普通", pal:{ base:"#7d8f79", dark:"#5a6b56", light:"#a2b49e", armor:"#3f4d46", glow:"#8fd08a", skin:"#86a37d" } },
    2: { name:"稀有", pal:{ base:"#6a7fb5", dark:"#49597f", light:"#93a8d6", armor:"#33405e", glow:"#7fd0f0", skin:"#7d94c4" } },
    3: { name:"史诗", pal:{ base:"#b58a3f", dark:"#80602c", light:"#d9b46a", armor:"#5a421e", glow:"#ffd86a", skin:"#c49a4e" } },
    4: { name:"传说", pal:{ base:"#9c4650", dark:"#6e2f38", light:"#c96a70", armor:"#4d212a", glow:"#ff9d6a", skin:"#a8525c" } }
  };
  /* 恐龙也有极小概率的「神话」色 —— 盲盒约 0.5% */
  var MYTHIC_SPECIES_RATE = 0.005;
  var MYTHIC_SPECIES = ["tyranno", "quetzal", "brachio", "pentacera", "therizino", "giganto", "carchar"];

  /* ---------- 恐龙物种定义（54 只 · 参数化机甲恐龙） ----------
   * 每只恐龙 = 8 种骨架之一 + 体型参数 + 独立配色(色相) + 特征 + 花纹；
   * 由 js/dino.js 的骨架构建器生成低多边形机甲造型（渐变/描边/花纹/进化装甲）。
   * 条目：[id, 中文名, 稀有度1-4, 主色相hue, 骨架, 参数p, 特征flags, 花纹0-3]
   * 参数 p：s 整体比例 / head 头大小 / tail 尾长 / leg 腿高 / arm 臂长 / 附加(frill,sail,wing,neckLen)
   * 花纹：0 无 / 1 条纹 / 2 斑点 / 3 菱形
   */
  var SPECIES_DEFS = [
    // —— 兽脚类（霸王龙骨架） ——
    ["tyranno", "霸王龙", 4, 8, "ther", { s: 1.04, head: 1.06, tail: 1, leg: 1, arm: 0.5 }, { brow: 1, spikes: 1 }, 1],
    ["carnotaur", "食肉牛龙", 3, 12, "ther", { s: 0.98, head: 0.84, tail: 1.08, leg: 1.02, arm: 0.4 }, { brow: 1, horn: 1 }, 0],
    ["allosaur", "异特龙", 2, 150, "ther", { s: 1, head: 1.12, tail: 1.12, leg: 0.95, arm: 0.62 }, { brow: 1, crest: 1, spikes: 1 }, 2],
    ["yongchuan", "永川龙", 3, 25, "ther", { s: 0.95, head: 0.95, tail: 1.02, leg: 1.05, arm: 0.5 }, { brow: 1, spikes: 2 }, 1],
    ["dilopho", "双脊龙", 1, 55, "ther", { s: 0.9, head: 0.82, tail: 0.9, leg: 1, arm: 0.58 }, { crest: 2 }, 3],
    ["carchar", "鲨齿龙", 4, 200, "ther", { s: 1.06, head: 1.26, tail: 0.95, leg: 1, arm: 0.48 }, { brow: 1, crest: 1 }, 1],
    ["giganto", "南方巨兽龙", 4, 240, "ther", { s: 1.08, head: 1.3, tail: 1, leg: 1, arm: 0.5 }, { brow: 1, crest: 1, spikes: 2 }, 2],
    ["tarbosaur", "特暴龙", 2, 30, "ther", { s: 0.97, head: 1.05, tail: 0.9, leg: 1.02, arm: 0.48 }, { brow: 1, spikes: 1 }, 0],
    ["cerato", "角鼻龙", 1, 340, "ther", { s: 0.92, head: 1, tail: 1.02, leg: 0.98, arm: 0.55 }, { horn: 1, spikes: 1 }, 2],
    ["gorgosaur", "蛇发女怪龙", 3, 265, "ther", { s: 1, head: 1.15, tail: 1.05, leg: 1, arm: 0.5 }, { brow: 1, crest: 2 }, 3],
    // —— 迅猛龙骨架 ——
    ["raptor", "迅猛龙", 1, 115, "rapt", { s: 0.95, head: 1, tail: 1, leg: 1, arm: 1 }, { feather: 1, sickle: 1 }, 1],
    ["deinonych", "恐爪龙", 2, 170, "rapt", { s: 1, head: 1.05, tail: 1.06, leg: 1, arm: 1 }, { feather: 1, sickle: 2 }, 0],
    ["utahraptor", "犹他盗龙", 3, 205, "rapt", { s: 1.08, head: 1.1, tail: 1, leg: 1.04, arm: 1.05 }, { feather: 2, sickle: 1 }, 2],
    ["micro", "小盗龙", 1, 320, "rapt", { s: 0.8, head: 0.9, tail: 0.96, leg: 0.95, arm: 1.05 }, { feather: 3 }, 3],
    ["oviraptor", "窃蛋龙", 1, 45, "rapt", { s: 0.9, head: 0.86, tail: 0.9, leg: 0.98, arm: 1 }, { crest: 2, feather: 1 }, 0],
    ["ornitho", "似鸟龙", 2, 90, "rapt", { s: 0.96, head: 0.88, tail: 1.18, leg: 1.1, arm: 0.95 }, { feather: 2, crest: 1 }, 1],
    ["therizino", "镰刀龙", 4, 130, "rapt", { s: 1.05, head: 0.95, tail: 0.85, leg: 1, arm: 1.28 }, { claw: 1, feather: 2 }, 2],
    ["compsognath", "美颌龙", 1, 60, "rapt", { s: 0.78, head: 0.85, tail: 1.02, leg: 0.96, arm: 0.95 }, { feather: 1 }, 3],
    ["pyroraptor", "火盗龙", 3, 15, "rapt", { s: 0.98, head: 1, tail: 1.02, leg: 1, arm: 1 }, { feather: 3, sickle: 2 }, 1],
    ["mononyk", "单爪龙", 1, 190, "rapt", { s: 0.86, head: 0.94, tail: 0.96, leg: 1, arm: 1.12 }, { claw: 2, feather: 1 }, 0],
    // —— 角龙骨架 ——
    ["tricera", "三角龙", 3, 140, "cera", { s: 1.05, head: 1, tail: 0.95, leg: 1, arm: 1, frill: 1 }, { horns: 3 }, 0],
    ["pentacera", "五角龙", 4, 250, "cera", { s: 1.08, head: 1.05, tail: 0.95, leg: 1, arm: 1, frill: 1.25 }, { horns: 3 }, 1],
    ["styraco", "戟龙", 2, 330, "cera", { s: 0.98, head: 0.95, tail: 1, leg: 1, arm: 1, frill: 1.05 }, { horns: 1, spikes: 2 }, 2],
    ["chasmo", "开角龙", 1, 165, "cera", { s: 1, head: 1, tail: 1, leg: 0.98, arm: 1, frill: 1.38 }, { horns: 2 }, 0],
    ["proto", "原角龙", 1, 200, "cera", { s: 0.88, head: 0.95, tail: 0.9, leg: 0.95, arm: 1, frill: 0.62 }, { horns: 1 }, 0],
    ["pachy", "肿头龙", 2, 300, "cera", { s: 0.92, head: 0.94, tail: 1, leg: 1, arm: 1, frill: 0.22 }, { horns: 0, crest: 1 }, 3],
    ["centrosaur", "尖角龙", 1, 42, "cera", { s: 0.95, head: 0.95, tail: 0.95, leg: 1, arm: 1, frill: 0.92 }, { horns: 2 }, 1],
    ["sinocera", "中国角龙", 3, 275, "cera", { s: 1.02, head: 1.05, tail: 0.9, leg: 1, arm: 1, frill: 1.12 }, { horns: 2, spikes: 1 }, 2],
    // —— 剑龙骨架 ——
    ["stego", "剑龙", 2, 90, "steg", { s: 1, head: 1, tail: 1.04, leg: 1, arm: 1 }, { plates: 5, plateStyle: 0 }, 0],
    ["kentro", "肯氏龙", 1, 35, "steg", { s: 0.97, head: 1, tail: 1.02, leg: 1, arm: 1 }, { plates: 6, plateStyle: 1, spikes: 2 }, 1],
    ["tuojiang", "沱江龙", 1, 130, "steg", { s: 0.98, head: 1.05, tail: 0.95, leg: 0.98, arm: 1 }, { plates: 6, plateStyle: 0 }, 0],
    ["huayang", "华阳龙", 2, 290, "steg", { s: 0.94, head: 0.95, tail: 1, leg: 0.98, arm: 1 }, { plates: 4, plateStyle: 1 }, 2],
    ["gigantspino", "巨棘龙", 3, 220, "steg", { s: 1.06, head: 1.05, tail: 0.95, leg: 1, arm: 1 }, { plates: 6, plateStyle: 2, spikes: 2 }, 1],
    ["lexovi", "肋盾龙", 1, 105, "steg", { s: 0.95, head: 1, tail: 1.05, leg: 1, arm: 1 }, { plates: 5, plateStyle: 0 }, 3],
    // —— 甲龙骨架 ——
    ["ankylo", "甲龙", 1, 145, "anky", { s: 1, head: 1, tail: 1.04, leg: 1, arm: 1 }, { club: 1, spikes: 2 }, 0],
    ["euoplo", "包头龙", 2, 30, "anky", { s: 1.04, head: 1, tail: 0.96, leg: 1, arm: 1 }, { club: 1, spikes: 0 }, 1],
    ["nodosaur", "结节龙", 1, 95, "anky", { s: 0.98, head: 0.95, tail: 1, leg: 1, arm: 1 }, { club: 0, spikes: 4 }, 2],
    ["polacanth", "多刺甲龙", 3, 260, "anky", { s: 1.04, head: 1, tail: 1, leg: 1, arm: 1 }, { club: 1, spikes: 4 }, 0],
    ["pinaco", "绘龙", 1, 55, "anky", { s: 0.96, head: 1.05, tail: 0.9, leg: 1, arm: 1 }, { club: 0, spikes: 2 }, 3],
    ["saichania", "赛查甲龙", 2, 175, "anky", { s: 1, head: 1, tail: 1.05, leg: 1, arm: 1 }, { club: 1, spikes: 3 }, 1],
    // —— 蜥脚类骨架 ——
    ["brachio", "腕龙", 4, 20, "saur", { s: 1.04, head: 1, tail: 1, leg: 1.06, arm: 1, neckLen: 1.12 }, { crest: 1 }, 0],
    ["diplodocus", "梁龙", 2, 85, "saur", { s: 1, head: 0.9, tail: 1.38, leg: 0.95, arm: 1, neckLen: 1.28 }, { crest: 0, spikes: 1 }, 1],
    ["bronto", "雷龙", 3, 200, "saur", { s: 1.1, head: 0.96, tail: 1.08, leg: 1.05, arm: 1, neckLen: 1.12 }, { crest: 0, spikes: 2 }, 2],
    ["mamenchi", "马门溪龙", 3, 155, "saur", { s: 1.06, head: 0.86, tail: 1.15, leg: 1, arm: 1, neckLen: 1.5 }, { crest: 0, spikes: 1 }, 0],
    ["camara", "圆顶龙", 1, 270, "saur", { s: 0.96, head: 1.02, tail: 0.95, leg: 0.98, arm: 1, neckLen: 0.92 }, { crest: 1 }, 1],
    ["apato", "迷惑龙", 2, 120, "saur", { s: 1.04, head: 0.98, tail: 1.24, leg: 1, arm: 1, neckLen: 1.08 }, { crest: 0, spikes: 2 }, 3],
    // —— 翼龙骨架 ——
    ["ptera", "翼龙", 2, 190, "pter", { s: 0.95, head: 1, tail: 1, leg: 1, arm: 1, wing: 1 }, { crest: 1 }, 0],
    ["quetzal", "风神翼龙", 4, 40, "pter", { s: 1.14, head: 1.12, tail: 0.95, leg: 1, arm: 1, wing: 1.32 }, { crest: 2 }, 1],
    ["pterodactyl", "翼手龙", 1, 310, "pter", { s: 0.84, head: 0.94, tail: 1, leg: 0.98, arm: 1, wing: 0.86 }, { crest: 1 }, 2],
    ["nycto", "夜翼龙", 1, 225, "pter", { s: 0.98, head: 1, tail: 1.06, leg: 1, arm: 1, wing: 1.12 }, { crest: 1 }, 3],
    // —— 棘龙骨架 ——
    ["spino", "棘龙", 3, 255, "spin", { s: 1.06, head: 1, tail: 1.06, leg: 1, arm: 0.55, sail: 1.15 }, { crest: 1, spikes: 1 }, 0],
    ["sucho", "似鳄龙", 2, 160, "spin", { s: 1, head: 1.1, tail: 1.08, leg: 1, arm: 0.55, sail: 0.82 }, { crest: 1, spikes: 0 }, 1],
    ["baryonyx", "重爪龙", 2, 205, "spin", { s: 0.98, head: 1.16, tail: 1, leg: 0.98, arm: 0.62, sail: 0.62 }, { crest: 1, claw: 1 }, 2],
    ["irritator", "激龙", 1, 100, "spin", { s: 0.94, head: 1.06, tail: 0.95, leg: 1, arm: 0.55, sail: 0.92 }, { crest: 1, spikes: 2 }, 3]
  ];

  /* ---------- v35：物种扩充 54 → 108 ----------
   * 新物种没有专属 AI 立绘，渲染时回退到同骨架的 Q 版形象，并用「独立色相 + 花纹」
   * 做程序化区分（见 render6.js 的 imgFilter）。补齐专属立绘后可逐个替换。
   */
  var SPECIES_EXT = [
    // —— 兽脚类（霸王龙骨架） ——
    ["megalosaur", "斑龙", 3, "ther", { s: 1.02, head: 1.02, tail: 1.04, leg: 1, arm: 0.52 }, { brow: 1, crest: 1 }, 0],
    ["torvo", "蛮龙", 4, "ther", { s: 1.06, head: 1.14, tail: 1, leg: 1.02, arm: 0.5 }, { brow: 1, spikes: 2 }, 1],
    ["mapusaur", "马普龙", 4, "ther", { s: 1.1, head: 1.18, tail: 0.96, leg: 1, arm: 0.46 }, { brow: 1, crest: 1, spikes: 1 }, 2],
    ["coelophysis", "腔骨龙", 1, "ther", { s: 0.82, head: 0.82, tail: 1.18, leg: 1.05, arm: 0.62 }, { crest: 1 }, 3],
    ["herrera", "艾雷拉龙", 2, "ther", { s: 0.88, head: 0.9, tail: 1.12, leg: 1, arm: 0.6 }, { brow: 1, horn: 1 }, 0],
    ["cryolopho", "冰脊龙", 3, "ther", { s: 0.96, head: 0.98, tail: 1, leg: 1.02, arm: 0.52 }, { crest: 2 }, 1],
    ["abelisaur", "阿贝力龙", 3, "ther", { s: 0.96, head: 1.04, tail: 1.02, leg: 1, arm: 0.42 }, { horn: 1, brow: 1 }, 2],
    ["megaraptor", "大盗龙", 3, "ther", { s: 1, head: 1.06, tail: 1.06, leg: 1, arm: 0.86 }, { crest: 1, spikes: 1 }, 3],
    ["lilienstern", "理理恩龙", 2, "ther", { s: 0.94, head: 0.92, tail: 1.14, leg: 1.02, arm: 0.58 }, { crest: 1, spikes: 1 }, 0],
    ["ornitholest", "嗜鸟龙", 1, "ther", { s: 0.84, head: 0.86, tail: 1.16, leg: 1.06, arm: 0.64 }, { crest: 1 }, 1],
    ["procerato", "原角鼻龙", 2, "ther", { s: 0.86, head: 0.9, tail: 1.08, leg: 1, arm: 0.55 }, { horn: 1 }, 2],
    ["monolopho", "单脊龙", 2, "ther", { s: 0.94, head: 0.98, tail: 1.02, leg: 1, arm: 0.52 }, { crest: 1, horn: 1 }, 3],
    ["sinraptor", "中华盗龙", 3, "ther", { s: 1, head: 1.08, tail: 1.08, leg: 0.98, arm: 0.54 }, { brow: 1, spikes: 1 }, 0],
    ["eustrepto", "真鳄龙", 2, "ther", { s: 1.02, head: 1.1, tail: 1.08, leg: 0.96, arm: 0.56 }, { crest: 1, spikes: 2 }, 1],
    // —— 迅猛龙骨架 ——
    ["troodon", "伤齿龙", 2, "rapt", { s: 0.94, head: 1.08, tail: 1.04, leg: 1.04, arm: 1.02 }, { feather: 1, crest: 1 }, 2],
    ["sinornitho", "中国鸟龙", 2, "rapt", { s: 0.9, head: 0.94, tail: 1.08, leg: 1, arm: 0.98 }, { feather: 3, sickle: 1 }, 3],
    ["achillobator", "阿基里斯龙", 3, "rapt", { s: 1.06, head: 1.04, tail: 1.02, leg: 1.04, arm: 1.02 }, { feather: 2, sickle: 2 }, 0],
    ["dromaeo", "驰龙", 2, "rapt", { s: 0.94, head: 0.98, tail: 1.04, leg: 1, arm: 1 }, { feather: 2, sickle: 1 }, 1],
    ["bambiraptor", "小猎龙", 1, "rapt", { s: 0.82, head: 0.92, tail: 1, leg: 0.98, arm: 1 }, { feather: 2 }, 2],
    ["caudipteryx", "尾羽龙", 2, "rapt", { s: 0.88, head: 0.86, tail: 1.12, leg: 1, arm: 0.95 }, { feather: 3, crest: 1 }, 3],
    ["yiqi", "奇翼龙", 2, "rapt", { s: 0.82, head: 0.9, tail: 0.98, leg: 1, arm: 1.2 }, { feather: 2, claw: 1 }, 0],
    ["sinovenator", "中国猎龙", 1, "rapt", { s: 0.86, head: 0.94, tail: 1.02, leg: 1, arm: 0.98 }, { feather: 1, crest: 1 }, 1],
    // —— 角龙骨架 ——
    ["einiosaur", "野牛龙", 2, "cera", { s: 0.95, head: 0.95, tail: 0.96, leg: 1, arm: 1, frill: 0.85 }, { horns: 1 }, 1],
    ["achelousaur", "河神龙", 3, "cera", { s: 1.02, head: 1.02, tail: 0.95, leg: 0.98, arm: 1, frill: 1 }, { horns: 2 }, 3],
    ["psittaco", "鹦鹉嘴龙", 1, "cera", { s: 0.8, head: 1.02, tail: 1.05, leg: 1.04, arm: 0.95, frill: 0.25 }, { horns: 0, crest: 1 }, 0],
    ["microceratus", "微角龙", 1, "cera", { s: 0.78, head: 0.92, tail: 1.12, leg: 1.02, arm: 1, frill: 0.3 }, { horns: 0, crest: 1 }, 1],
    ["montanocera", "蒙大拿角龙", 3, "cera", { s: 0.98, head: 1.04, tail: 0.92, leg: 1, arm: 1, frill: 0.9 }, { horns: 2 }, 0],
    ["kosmocera", "科斯莫角龙", 3, "cera", { s: 1, head: 0.98, tail: 0.94, leg: 1.02, arm: 1, frill: 1.05 }, { horns: 3 }, 1],
    ["diablocera", "恶魔角龙", 3, "cera", { s: 1, head: 1.02, tail: 0.92, leg: 1, arm: 1, frill: 0.95 }, { horns: 2, spikes: 2 }, 2],
    ["anchicera", "安琪角龙", 2, "cera", { s: 0.96, head: 0.98, tail: 0.98, leg: 1.02, arm: 1, frill: 1 }, { horns: 1 }, 3],
    ["regaliceratops", "皇家角龙", 4, "cera", { s: 1.06, head: 1.04, tail: 0.95, leg: 1, arm: 1, frill: 1.35 }, { horns: 2 }, 0],
    ["torosaur", "牛角龙", 4, "cera", { s: 1.1, head: 1.08, tail: 0.94, leg: 1, arm: 1, frill: 1.4 }, { horns: 3 }, 2],
    // —— 剑龙骨架 ——
    ["miragaia", "米拉加亚龙", 3, "steg", { s: 1.04, head: 0.96, tail: 1.12, leg: 1.05, arm: 1, neckLen: 1.2 }, { plates: 5, plateStyle: 1 }, 0],
    ["scutello", "小盾龙", 1, "steg", { s: 0.84, head: 0.9, tail: 1.14, leg: 0.95, arm: 1 }, { plates: 4, plateStyle: 2 }, 1],
    ["wuerhosaur", "乌尔禾龙", 3, "steg", { s: 1.02, head: 1, tail: 0.98, leg: 1.02, arm: 1 }, { plates: 6, plateStyle: 1 }, 2],
    ["chialingosaur", "嘉陵龙", 2, "steg", { s: 0.92, head: 0.98, tail: 1.02, leg: 0.96, arm: 1 }, { plates: 5, plateStyle: 2 }, 3],
    // —— 甲龙骨架 ——
    ["minmi", "敏迷龙", 1, "anky", { s: 0.82, head: 0.94, tail: 1.05, leg: 1.02, arm: 1 }, { club: 0, spikes: 1 }, 0],
    ["edmontonia", "埃德蒙顿甲龙", 3, "anky", { s: 1, head: 0.98, tail: 1, leg: 0.98, arm: 1 }, { club: 0, spikes: 4 }, 1],
    ["tarchia", "多智龙", 3, "anky", { s: 1.06, head: 1.02, tail: 1.08, leg: 1, arm: 1 }, { club: 1, spikes: 1 }, 2],
    ["tsagantegia", "察干甲龙", 2, "anky", { s: 0.98, head: 1.06, tail: 0.94, leg: 1.02, arm: 1 }, { club: 1, spikes: 0 }, 3],
    ["shamosaur", "沙漠龙", 2, "anky", { s: 0.96, head: 0.94, tail: 1.02, leg: 1.04, arm: 1 }, { club: 0, spikes: 3 }, 0],
    ["cedarpelta", "雪松甲龙", 3, "anky", { s: 1.08, head: 1, tail: 1.06, leg: 0.96, arm: 1 }, { club: 1, spikes: 3 }, 1],
    // —— 蜥脚类骨架 ——
    ["argentino", "阿根廷龙", 4, "saur", { s: 1.18, head: 0.92, tail: 1.12, leg: 1.08, arm: 1, neckLen: 1.25 }, { crest: 0, spikes: 1 }, 2],
    ["supersaurus", "超龙", 4, "saur", { s: 1.14, head: 0.94, tail: 1.32, leg: 1.04, arm: 1, neckLen: 1.32 }, { crest: 0, spikes: 2 }, 3],
    ["alamosaur", "阿拉摩龙", 3, "saur", { s: 1.12, head: 0.98, tail: 1.16, leg: 1.02, arm: 1, neckLen: 0.98 }, { crest: 1, spikes: 1 }, 0],
    ["saltasaur", "萨尔塔龙", 3, "saur", { s: 0.94, head: 0.9, tail: 0.94, leg: 0.92, arm: 1, neckLen: 1.05 }, { crest: 0, spikes: 4 }, 1],
    ["nigersaur", "尼日尔龙", 2, "saur", { s: 0.9, head: 1.06, tail: 1.02, leg: 0.94, arm: 1, neckLen: 0.95 }, { crest: 0, spikes: 3 }, 2],
    ["europasaur", "欧罗巴龙", 1, "saur", { s: 0.82, head: 0.92, tail: 0.96, leg: 0.92, arm: 1, neckLen: 0.86 }, { crest: 1 }, 3],
    ["plateosaur", "板龙", 1, "saur", { s: 0.92, head: 0.86, tail: 1.24, leg: 1.02, arm: 0.9, neckLen: 1.08 }, { crest: 0, spikes: 1 }, 0],
    ["riojasaur", "里奥哈龙", 2, "saur", { s: 0.94, head: 0.9, tail: 1.18, leg: 1, arm: 0.95, neckLen: 1.1 }, { crest: 0, spikes: 2 }, 1],
    ["shunosaurus", "蜀龙", 2, "saur", { s: 0.9, head: 0.94, tail: 1.08, leg: 0.96, arm: 1, neckLen: 0.88 }, { club: 1, spikes: 2 }, 2],
    ["omeisaurus", "峨眉龙", 3, "saur", { s: 1.02, head: 0.94, tail: 1.14, leg: 1.02, arm: 1, neckLen: 1.24 }, { crest: 1, spikes: 1 }, 3],
    ["vulcanodon", "火山齿龙", 2, "saur", { s: 0.88, head: 0.88, tail: 1.1, leg: 1, arm: 0.95, neckLen: 0.98 }, { crest: 0, spikes: 3 }, 0],
    ["dicraeosaur", "叉龙", 2, "saur", { s: 0.98, head: 0.92, tail: 1.28, leg: 0.96, arm: 1, neckLen: 0.8 }, { crest: 0, spikes: 4 }, 1],
    ["amargasaur", "阿马加龙", 3, "saur", { s: 1, head: 0.94, tail: 1.22, leg: 0.98, arm: 1, neckLen: 1.32 }, { crest: 0, spikes: 5 }, 2],
    ["cetiosaur", "鲸龙", 3, "saur", { s: 1.06, head: 0.96, tail: 1.2, leg: 1.04, arm: 1, neckLen: 1.06 }, { crest: 0, spikes: 1 }, 3],
    // —— 翼龙骨架 ——
    ["rhampho", "喙嘴翼龙", 1, "pter", { s: 0.88, head: 0.96, tail: 1.22, leg: 0.96, arm: 1, wing: 0.9 }, { crest: 0, spikes: 1 }, 0],
    ["pteranodon", "无齿翼龙", 2, "pter", { s: 1.06, head: 1.06, tail: 0.92, leg: 1, arm: 1, wing: 1.22 }, { crest: 2 }, 1],
    ["dimorpho", "双型齿翼龙", 1, "pter", { s: 0.78, head: 0.9, tail: 1.14, leg: 0.95, arm: 1, wing: 0.8 }, { crest: 1 }, 2],
    ["tapejara", "古神翼龙", 2, "pter", { s: 1, head: 1.08, tail: 1, leg: 1, arm: 1, wing: 1.1 }, { crest: 2 }, 3],
    ["dsungari", "准噶尔翼龙", 2, "pter", { s: 0.98, head: 1.02, tail: 0.98, leg: 1, arm: 1, wing: 1.05 }, { crest: 1 }, 0],
    ["anhanguera", "古魔翼龙", 3, "pter", { s: 1.04, head: 1.04, tail: 1.02, leg: 1, arm: 1, wing: 1.18 }, { crest: 1 }, 1],
    // —— 棘龙骨架 ——
    ["oxalaia", "奥沙拉龙", 3, "spin", { s: 1.08, head: 1.04, tail: 1.04, leg: 1, arm: 0.52, sail: 1.05 }, { crest: 1, spikes: 1 }, 0],
    ["ichthyovenator", "鱼猎龙", 3, "spin", { s: 1, head: 1.02, tail: 1.1, leg: 1, arm: 0.58, sail: 0.72 }, { crest: 1, spikes: 2 }, 1]
  ];
  (function extendSpecies() {
    SPECIES_EXT.forEach(function (e, i) {
      // 色相按黄金角分散，保证同骨架的物种之间颜色差异明显
      var hue = (i * 137.5) % 360;
      SPECIES_DEFS.push([e[0], e[1], e[2], hue, e[3], e[4] || {}, e[5] || {}, e[6] == null ? (i % 4) : e[6]]);
    });
  })();

  var SPECIES = {};
  SPECIES_DEFS.forEach(function (d) {
    SPECIES[d[0]] = {
      name: d[1], tier: d[2], hue: d[3], plan: d[4],
      p: d[5] || {}, flags: d[6] || {}, pattern: d[7] || 0
    };
  });
  var SPECIES_LIST = SPECIES_DEFS.map(function (d) { return d[0]; });
  /* 按稀有度分池（盲盒抽取用） */
  var SPECIES_BY_TIER = { 1: [], 2: [], 3: [], 4: [] };
  SPECIES_DEFS.forEach(function (d) { SPECIES_BY_TIER[d[2]].push(d[0]); });

  /* ---------- 神话生物（v91）：四象 / 龙生九子 / 上古凶兽 ----------
   * 十九只，每只四个阶段（幼灵 / 真形 / 神威 / 至尊）都有专属立绘。
   * 它们**不进** SPECIES_LIST（不参与盲盒抽取、不占恐龙的 118 只图鉴），
   * 但注册在 SPECIES 里 —— 这样渲染器、装备、战力、形象选择全都能直接复用。
   * 获取方式：在「神兽阁」完成对应任务后唤醒（凶兽要靠实力与积累）。
   */
  var MYTH_DEFS = [
    // [id, 中文名, 分组, 一句定位, 配色色相, 骨架（兜底用）, 取得任务说明]
    ["qinglong", "青龙", "四象", "东方之神 · 春与木，行云布雨的祥瑞", 205, "spin", "读题三关会了 6 类题型"],
    ["zhuque", "朱雀", "四象", "南方之神 · 火与夏，声音清亮的祥瑞", 12, "pter", "谁在说谎会了 3 档"],
    ["xuanwu", "玄武", "四象", "北方之神 · 水与冬，稳重长寿的祥瑞", 190, "anky", "指挥官会了 5 档"],
    ["baihu", "白虎", "四象", "西方之神 · 金与秋，守护平安的祥瑞", 210, "ther", "冒险层数到 10 层"],
    ["qiuniu", "囚牛", "龙子", "龙的长子 · 爱听音乐，蹲在琴头上", 38, "saur", "古诗读过 15 首"],
    ["yazi", "睚眦", "龙子", "龙的次子 · 好斗，刻在刀剑上", 218, "ther", "战斗胜利 20 场"],
    ["chaofeng", "嘲风", "龙子", "龙的第三子 · 好险，站在屋檐上望远处", 175, "pter", "运动营科学问答答对 12 次（旧猜对计入）"],
    ["pulao", "蒲牢", "龙子", "龙的第四子 · 好鸣，做钟上的纽", 160, "spin", "拼音音节掌握 20 个"],
    ["suanni", "狻猊", "龙子", "龙的第五子 · 好烟火，蹲在香炉上", 42, "saur", "识字掌握 60 个字"],
    ["baxia", "霸下", "龙子", "龙的第六子 · 好负重，驮着石碑走", 120, "anky", "化石拼图拼好 4 副"],
    ["bian", "狴犴", "龙子", "龙的第七子 · 好公正，守在门边", 225, "ther", "打包成十会了 8 类"],
    ["fuxi", "负屃", "龙子", "龙的第八子 · 好文章，盘在碑顶", 150, "spin", "故事算术会了 8 类"],
    ["chiwen", "螭吻", "龙子", "龙的第九子 · 好吞，站在屋脊上镇火", 200, "spin", "编程训练营主线通过 5 关"],
    ["hundun", "混沌", "凶兽", "上古凶兽 · 没有五官，却听得见所有声音", 220, "saur", "数学三关合计会了 25 类"],
    ["qiongqi", "穷奇", "凶兽", "上古凶兽 · 有翅的虎，只服比它强的孩子", 28, "ther", "大吃小毕业 4 片原野"],
    ["taotie", "饕餮", "凶兽", "上古凶兽 · 只吃不藏，肚里装得下整片草原", 95, "anky", "累计答对 500 题"],
    ["taowu", "梼杌", "凶兽", "上古凶兽 · 倔强不服输，越难它越要来", 18, "ther", "冒险层数到 20 层"],
    ["xiangliu", "相柳", "凶兽", "上古凶兽 · 九头的水蛇，能听懂每一种方言", 130, "spin", "阅读与读题合计会了 12 类"],
    ["jiuying", "九婴", "凶兽", "上古凶兽 · 九头的小龙，水火都拿手", 25, "spin", "每个玩法都至少练过一轮"]
  ];
  /* v151：神话生物的 3D/2D 体态与特征（复用现有 p/flags 字段，不新增存档键） */
  var MYTH_TRAITS = {
    qinglong: { p: { s: 1.12, head: 1.12, tail: 1.38, leg: 1.02, arm: 0.5, sail: 1.08 }, flags: { crest: 2, spikes: 2, horn: 1 }, pattern: 3 },
    zhuque: { p: { s: 1.08, head: 1.06, tail: 1.22, leg: 1, arm: 1, wing: 1.34 }, flags: { crest: 2, feather: 3 }, pattern: 1 },
    xuanwu: { p: { s: 1.12, head: 0.94, tail: 1.16, leg: 0.95, arm: 1 }, flags: { club: 1, spikes: 4 }, pattern: 3 },
    baihu: { p: { s: 1.06, head: 1.05, tail: 1.1, leg: 1.04, arm: 0.55 }, flags: { brow: 1, spikes: 2 }, pattern: 1 },
    qiuniu: { p: { s: 0.96, head: 1, tail: 1.1, leg: 1, arm: 1, neckLen: 0.92 }, flags: { crest: 1 }, pattern: 0 },
    yazi: { p: { s: 1.02, head: 1.06, tail: 1, leg: 1, arm: 0.58 }, flags: { brow: 1, horn: 1, spikes: 1 }, pattern: 2 },
    chaofeng: { p: { s: 1, head: 1, tail: 1.06, leg: 1, arm: 1, wing: 1.16 }, flags: { crest: 2, feather: 1 }, pattern: 3 },
    pulao: { p: { s: 1, head: 1.06, tail: 1, leg: 1, arm: 0.58, sail: 0.88 }, flags: { crest: 1, spikes: 1 }, pattern: 1 },
    suanni: { p: { s: 1.06, head: 1.08, tail: 1.04, leg: 1.04, arm: 1, neckLen: 0.94 }, flags: { crest: 1, spikes: 2 }, pattern: 2 },
    baxia: { p: { s: 1.14, head: 0.96, tail: 0.92, leg: 0.94, arm: 1 }, flags: { club: 0, spikes: 4 }, pattern: 2 },
    bian: { p: { s: 1.04, head: 1.1, tail: 1.06, leg: 1, arm: 0.52 }, flags: { brow: 1, crest: 1, spikes: 1 }, pattern: 3 },
    fuxi: { p: { s: 1.02, head: 1, tail: 1.24, leg: 1, arm: 0.5, sail: 0.78 }, flags: { crest: 1, spikes: 3 }, pattern: 3 },
    chiwen: { p: { s: 1.08, head: 1.18, tail: 1.1, leg: 1.02, arm: 0.5, sail: 0.72 }, flags: { crest: 2, spikes: 1 }, pattern: 2 },
    hundun: { p: { s: 1.12, head: 0.78, tail: 1.12, leg: 0.96, arm: 1, neckLen: 0.82 }, flags: { crest: 0, spikes: 1 }, pattern: 3 },
    qiongqi: { p: { s: 1.08, head: 1.08, tail: 1.12, leg: 1.02, arm: 0.6 }, flags: { brow: 1, spikes: 2, feather: 2 }, pattern: 1 },
    taotie: { p: { s: 1.1, head: 1.18, tail: 0.96, leg: 0.96, arm: 1 }, flags: { club: 1, spikes: 2, horn: 1 }, pattern: 1 },
    taowu: { p: { s: 1.06, head: 1.12, tail: 1.04, leg: 1, arm: 0.54 }, flags: { brow: 1, horn: 1, spikes: 2 }, pattern: 3 },
    xiangliu: { p: { s: 1.1, head: 1.16, tail: 1.32, leg: 0.98, arm: 0.48, sail: 0.8 }, flags: { crest: 2, spikes: 4 }, pattern: 0 },
    jiuying: { p: { s: 1.06, head: 1.14, tail: 1.28, leg: 1, arm: 0.52, sail: 0.7 }, flags: { crest: 1, spikes: 4, horn: 1 }, pattern: 1 },
  };
  var MYTH_LIST = MYTH_DEFS.map(function (d) { return d[0]; });
  var MYTH = {};
  MYTH_DEFS.forEach(function (d) {
    MYTH[d[0]] = { id: d[0], name: d[1], group: d[2], tagline: d[3], hue: d[4], plan: d[5], need: d[6] };
    /* 注册到 SPECIES：渲染器 / 战力 / 装扮 / 形象选择全部复用；但**不进** SPECIES_LIST */
    var mt = MYTH_TRAITS[d[0]] || { p: {}, flags: {}, pattern: 0 };
    SPECIES[d[0]] = {
      name: d[1], tier: 4, hue: d[4], plan: d[5], p: mt.p, flags: mt.flags, pattern: mt.pattern, myth: d[2]
    };
  });

  /* ---------- 神话生物的故事（v92）----------
   * 要求：把他们的故事丰富些、还原一些，用孩子能理解的方式呈现。
   * 每条三样东西：
   *   src   出处（都是孩子以后会在课本、图书馆遇见的古书）
   *   lines 故事本体：3~5 句，一句一行，一行只说一件事（顺口，念出来能听懂）
   *   why   古人的小心思：为什么把它刻在那儿 / 这个故事到底想说什么
   * 凶兽在古籍里本来就有两三种说法（混沌在《庄子》里是一位帝，《神异经》里又被记成没有五官的凶兽），
   * 这里照实写“另有一种说法”，不替孩子编一个假的。
   */
  var MYTH_STORY = {
    qinglong: {
      src: "《淮南子·天文训》《礼记·月令》",
      lines: [
        "很久以前，古人抬头看夜空，看见东边有七颗星，连起来像一条带角的长龙。",
        "这条星龙的角，冬天藏在地平线下面，一到春天先冒出来 —— 所以有句老话叫“二月二，龙抬头”。",
        "龙一抬头，雨就该来了。所以它管东方、管春天，也管下雨。",
        "庄稼人看见它抬头，就知道该下地了。"
      ],
      why: "皇帝把龙绣在衣服上，借的是它“该下雨就下雨”的信用。"
    },
    zhuque: {
      src: "《淮南子·天文训》《山海经·南山经》",
      lines: [
        "南边的夜空也有七颗星，连起来像一只站起来的大鸟，古人叫它朱雀。",
        "南方热，属火，朱雀就是夏天的鸟。它一叫，暑天就到了。",
        "传说它不落在凡人的地上，只往很高的天上飞。",
        "它飞过的地方，草长得格外旺 —— 古人说，那是它把火气收走了一些。"
      ],
      why: "南方的屋瓦上常画一只鸟，是请它看着夏天，也提醒人：天热，要多喝水。"
    },
    xuanwu: {
      src: "《淮南子·天文训》《楚辞·远游》",
      lines: [
        "北边的七颗星像一只趴着的龟，龟背上还绕着一条蛇，这就是玄武。",
        "北方冷，属水，玄武是冬天的神。",
        "它走得最慢，可它一次也没迟到过春天。",
        "传说它背着北海，一动也不动 —— 所以古书里说“稳如玄武”。"
      ],
      why: "玄是黑，武是勇武。龟壳硬，蛇身软，一硬一软都拿得住，才叫“武”。"
    },
    baihu: {
      src: "《淮南子·天文训》《山海经·西次四经》",
      lines: [
        "西边的七颗星像一只蹲着的老虎，古人叫它白虎。",
        "西方属金，是秋天。粮食收回来了，得有人守着晒场和粮仓。",
        "白虎就是那个守夜的人：一整夜不合眼，谁也别想动走一粒谷子。",
        "它也提醒人：刀剑是做来守住东西的，不是做来伤人的。"
      ],
      why: "古代调兵要用“虎符” —— 两半合在一起才能发兵，就是让白虎管着“什么时候才该动”。"
    },
    qiuniu: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "龙有九个儿子，老大叫囚牛。它不爱争斗，也不爱钱财，只爱听音乐。",
        "哪里有琴声，它就悄悄蹲在旁边，一动不动，听见好听的调子还会跟着点头。",
        "所以古琴的琴头上都刻着一条小龙 —— 那就是它，在守着这段音乐。"
      ],
      why: "刻在琴头，意思是：这把琴是弹给它听的，弹的人得对得起它。"
    },
    yazi: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老二叫睚眦，脾气最硬，眼睛一瞪就让人心里发慌。",
        "可它只对欺负人的家伙瞪眼。谁以大欺小，它就挡在中间。",
        "所以刀剑的柄上都刻着它。"
      ],
      why: "不是叫人去打人，是叫人拿得住自己 —— 真本事要用来护着比自己弱的。"
    },
    chaofeng: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老三叫嘲风，最好奇，最爱站在高地方往远处看。",
        "它一站上屋角，风先吹到它身上，它就知道天要变、路要远。",
        "所以宫殿屋脊的角上，第一个站着的走兽就是它。"
      ],
      why: "古人让它站在角上：看得远的人，先替大家把路看清。"
    },
    pulao: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老四叫蒲牢，最爱叫，声音能传出很远。它住在海边上。",
        "它天不怕地不怕，偏偏怕鲸鱼。一看见鲸鱼，就吓得大声喊。",
        "所以大钟上面的钮做成它的样子，撞钟的木头做成鲸鱼的样子 —— 一撞，它就开嗓。"
      ],
      why: "这是古人玩的聪明：它怕什么，就用什么去叫它。"
    },
    suanni: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老五叫狻猊，长得像一头小狮子，最爱安静地蹲着，闻香炉里的烟。",
        "它不喜欢热闹。哪儿有烟、有安静，它就在哪儿。",
        "所以香炉的盖上、佛座的角上，蹲着的都是它。"
      ],
      why: "烟一起，它就来了。古人管这叫“静里有个伴”。"
    },
    baxia: {
      src: "明·李东阳《怀麓堂集》及民间传说",
      lines: [
        "老六叫霸下，又叫赑屃，力气最大，背得动山。",
        "传说大禹治水的时候，它背着山，帮着把河开出来。",
        "水治好了，它还想接着背点什么。大禹就让它驮一块碑，碑上写着谁的功劳。",
        "它就一直驮到今天。"
      ],
      why: "你去老庙里看，碑底下那只乌龟就是它 —— 它驮的不是石头，是别人的好事。"
    },
    bian: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老七叫狴犴，长得像虎，最爱讲公道。",
        "它蹲在衙门大门两边，两只耳朵不闲着：左边的话、右边的话，它都听完才动。",
        "所以古代的牢门、官衙上都刻着它。"
      ],
      why: "它的本事不是凶，是“两边都听”。只听一边，公道就歪了。"
    },
    fuxi: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老八叫负屃，最喜欢文章。",
        "它不爱碑身，只爱碑上的字。一篇好文章，它能盘在碑顶读上几百年。",
        "所以碑顶上盘着的花纹，就是它。"
      ],
      why: "它读得慢，也读得久。古人说：好文章不怕旧，就怕没人读。"
    },
    chiwen: {
      src: "明·李东阳《怀麓堂集》",
      lines: [
        "老九叫螭吻，最会吞东西，也最会喷水。",
        "古人把木房子最怕的东西交给了它：火。",
        "所以屋脊两头那两条翘起来的大鱼尾，就是它 —— 它张着嘴，随时准备把火吞下去。"
      ],
      why: "屋脊两头尖尖翘起来的样子，就是它吞火的姿势。"
    },
    hundun: {
      src: "《庄子·应帝王》，另见《神异经》",
      lines: [
        "传说天地中央有一位帝，名叫混沌。它没有眼睛，没有耳朵，也没有嘴。",
        "可它待客最好。两位客人住了很久，想报答它，说：人都有七窍，我们也给你凿几个吧。",
        "他们一天凿一个。第七天，七窍全通了，混沌却死了。",
        "另一种古书里，它被记成一只没有五官的凶兽，看不见，却听得见所有声音。"
      ],
      why: "庄子讲这个故事，不是叫人别帮忙，是叫人先问一句：你要的，是不是这个？"
    },
    qiongqi: {
      src: "《山海经·西山经》《神异经》",
      lines: [
        "西边的邽山上有一种兽叫穷奇：老虎的身子，背上长着一对翅膀，叫起来像狗。",
        "它只挑比自己弱的欺负。",
        "可它有个规矩：一碰见比自己强的，立刻服气，绝不嘴硬。",
        "所以想让它听你的，只有一个办法 —— 比它强，而且不欺负人。"
      ],
      why: "古人把它画在门上，想说：真正厉害的人，不用厉害去欺负人。"
    },
    taotie: {
      src: "《山海经·北山经》《左传·文公十八年》",
      lines: [
        "传说有一种兽叫饕餮，见什么吃什么，从来不停嘴。",
        "它吃掉了山上的草、河里的鱼、路边的车，最后连自己的身子也吃掉了，只剩一张大嘴。",
        "古人把它刻在鼎上 —— 鼎是煮饭的锅。吃饭的人一抬头，就看见它。"
      ],
      why: "老青铜鼎上那双大眼睛就是它，盯着你的碗，提醒一句：够吃就好。"
    },
    taowu: {
      src: "《神异经·西荒经》《左传·文公十八年》",
      lines: [
        "西边还有一种兽叫梼杌：老虎的身子、野猪的牙，脾气最倔。",
        "谁劝它，它都不听；撞了墙也不回头，非要再撞一次。",
        "可它也有个好处：越难的事，它越要来。"
      ],
      why: "古人说它“傲狠”。它认的孩子也是这样的：不肯认输，但肯改一点点。"
    },
    xiangliu: {
      src: "《山海经·海外北经》",
      lines: [
        "共工有一个臣子叫相柳，青色的身子，九个脑袋，一次能吃光九座山的草。",
        "九个脑袋各有主意：一个说要往东，一个说要往西，走两步就自己绊自己。",
        "大禹治水的时候跟它打过一场，它输在自己的脑袋不听话上。",
        "后来九个头学会轮流说话、一起用力，才成了一条真本事。"
      ],
      why: "所以它认读书多的孩子：一句话里有几种意思，它九个脑袋都听得懂。"
    },
    jiuying: {
      src: "《淮南子·本经训》",
      lines: [
        "上古有一只九头怪叫九婴：一半脑袋吐水，一半脑袋喷火，叫起来像小婴儿哭。",
        "水火一起来，谁也接不住。",
        "后羿跟它打了很久，最后一样一样来：先挡水，再挡火。",
        "九婴服了 —— 它认的是那个“不慌”的人。"
      ],
      why: "古人记下它，是想说：一件事一件事地办，水火也能收拾。"
    }
  };

  /* ---------- 怪兽 / Boss ---------- */
  var ENEMIES = {
    rock: {
      name: "岩石兽", boss: false,
      parts: [
        { pts: [[60,120],[92,76],[148,62],[188,88],[172,140],[92,150]], s: 0 },
        { pts: [[96,78],[110,30],[124,76]], s: 2 }, { pts: [[126,70],[146,44],[158,70]], s: 2 },
        { pts: [[160,76],[178,56],[186,78]], s: 1 },
        { pts: [[136,96],[152,96],[148,108],[132,108]], s: 3 }
      ],
      eyes: [[128,90],[160,90]], glow: "#ffd86a"
    },
    flame: {
      name: "烈焰龙", boss: false,
      parts: [
        { pts: [[46,104],[98,72],[146,72],[188,98],[158,132],[88,136]], s: 0 },
        { pts: [[146,72],[156,52],[196,56],[208,78],[186,90],[158,84]], s: 2 },
        { pts: [[158,84],[186,88],[180,100],[154,96]], s: 1 },
        { pts: [[92,74],[70,36],[86,30],[104,60]], s: 2 },
        { pts: [[44,102],[30,84],[16,96],[30,108]], s: 3 },
        { pts: [[196,54],[208,42],[200,58]], s: 3 }, { pts: [[190,60],[204,52],[194,64]], s: 3 }
      ],
      eyes: [[180,64],[192,64]], glow: "#ff9d2e"
    },
    shadow: {
      name: "暗影魔龙", boss: true,
      parts: [
        { pts: [[40,108],[96,70],[152,68],[196,94],[162,138],[86,142]], s: 0 },
        { pts: [[152,68],[164,44],[200,48],[214,74],[192,88],[164,82]], s: 2 },
        { pts: [[164,82],[192,86],[186,100],[160,96]], s: 1 },
        { pts: [[96,72],[70,24],[56,14],[42,18],[52,42],[84,62]], s: 1 },
        { pts: [[42,18],[52,42],[44,64]], s: 2 },
        { pts: [[200,46],[214,34],[206,52]], s: 3 }, { pts: [[192,52],[208,44],[196,58]], s: 3 },
        { pts: [[120,30],[140,14],[150,30]], s: 3 }
      ],
      eyes: [[186,62],[198,62]], glow: "#b06bff"
    }
  };

  /* ---------- 成长阶段（蒙台梭利式「小步成长 → 及时反馈」） ----------
   * need = 从本阶段升到下一阶段所需 XP；atk/hp 为基础战力
   */
  var STAGES = [
    { id: 0, name: "恐龙蛋",     short: "蛋",   icon: "🥚", need: 12,  atk: 6,  hp: 42,  desc: "在蛋壳里，听得见外面的读书声" },
    { id: 1, name: "幼年期",     short: "幼年", icon: "🐣", need: 45,  atk: 11, hp: 66,  desc: "刚刚破壳，好奇地看着世界" },
    { id: 2, name: "成年体",     short: "成年", icon: "🦖", need: 120, atk: 18, hp: 96,  desc: "身体强壮了，能保护身边的小伙伴" },
    { id: 3, name: "机甲形态",   short: "机甲", icon: "⚙️", need: 300, atk: 28, hp: 132, desc: "穿上银白机甲，能量在体内奔涌" },
    { id: 4, name: "究极进化体", short: "究极", icon: "🌟", need: null, atk: 42, hp: 180, desc: "传说中与光同行的最终形态" }
  ];
  function stageNeed(stage) { return (STAGES[stage] && STAGES[stage].need) ? STAGES[stage].need : null; }
  function stageName(stage) { return (STAGES[stage] && STAGES[stage].name) || "未知"; }

  /* ---------- 装备稀有度（数量与稀有度成反比） ---------- */
  var RARITIES = [
    { id: 1, name: "普通", cls: "common", color: "#9db099", glow: "#8fd08a", rate: 0.58,  count: 10, power: 1,  hpv: 2,  desc: "朴素但可靠" },
    { id: 2, name: "稀有", cls: "rare",   color: "#8ba5e6", glow: "#7fd0f0", rate: 0.27,  count: 7,  power: 2,  hpv: 5,  desc: "泛着微光" },
    { id: 3, name: "史诗", cls: "epic",   color: "#c99bff", glow: "#b06bff", rate: 0.11,  count: 5,  power: 4,  hpv: 9,  desc: "蕴含强大能量" },
    { id: 4, name: "传说", cls: "legend", color: "#ffd86a", glow: "#ff9d2e", rate: 0.032, count: 3,  power: 7,  hpv: 15, desc: "传说中的至宝" },
    { id: 5, name: "神话", cls: "myth",   color: "#ff8ae2", glow: "#ff5fd2", rate: 0.008, count: 1,  power: 12, hpv: 26, desc: "神话时代的唯一遗物" }
  ];
  var RARITY_RATES = RARITIES.map(function (r) { return r.rate; });

  /* ---------- 装备（7 槽 × 5 档；每档数量：10/7/5/3/1，越高级越稀有） ---------- */
  var GEAR_SLOTS = [
    { id:"headwear", name:"头饰", icon:"👑" },
    { id:"weapon",   name:"武器", icon:"⚔️" },
    { id:"back",     name:"背饰", icon:"🎒" },
    { id:"tail",     name:"尾巴", icon:"🌀" },
    { id:"aura",     name:"光环", icon:"✨" },
    { id:"badge",    name:"纹章", icon:"🛡️" },
    { id:"handheld", name:"手持", icon:"🎈" }
  ];
  /* 名称表：每槽 [普通10, 稀有7, 史诗5, 传说3, 神话1] */
  var GEAR_NAMES = {
    headwear: [
      ["安全帽","布头巾","草编帽","羽毛头带","木盔","贝壳头饰","兽骨小盔","青铜护额","花环","皮帽"],
      ["骑士盔","银月头冠","冰晶额饰","风灵羽冠","虎纹战盔","星纹头环","玉石头饰"],
      ["王者之冠","熔岩战盔","雷霆头冠","暗夜面甲","水晶王冠"],
      ["龙角战盔","凤凰羽冠","泰坦头铠"],
      ["混沌神冠"]
    ],
    weapon: [
      ["木剑","竹刀","弹弓","木锤","石斧","树枝法杖","小匕首","藤鞭","铁尺","飞石"],
      ["火焰剑","铁剑","长枪","冰霜匕首","猎人弓","流星锤","风刃"],
      ["雷电锤","月光长弓","熔岩巨斧","暗影双刃","水晶法杖"],
      ["龙神炮","星辰大剑","裂空神枪"],
      ["创世之剑"]
    ],
    back: [
      ["小书包","斗篷","草篓","布披风","木盾","藤甲背甲","羽毛披肩","竹篓","兽皮背包","小旗"],
      ["喷气背包","银翅披风","冰雪斗篷","铁甲背甲","风之翼","夜空披风","岩石背包"],
      ["机械双翼","熔岩背甲","雷霆翼膜","暗影披风","水晶翼"],
      ["星辰披风","凤凰之翼","龙魂背甲"],
      ["天穹之翼"]
    ],
    tail: [
      ["尾环","绒球尾饰","藤环","铃铛尾","贝壳尾饰","羽毛尾结","木珠尾环","布条尾饰","小旗尾","石头坠"],
      ["流星锤尾","冰晶尾饰","风铃尾环","铁刺尾甲","月光尾饰","虎尾环","银铃"],
      ["火焰尾刃","雷霆尾锤","暗影尾刃","水晶尾饰","熔岩尾甲"],
      ["龙晶尾饰","凤凰尾羽","泰坦尾锤"],
      ["混沌尾刃"]
    ],
    aura: [
      ["微风光环","尘光","小星环","草叶光环","萤火光环","水汽光环","暖阳光环","蒲公英光环","云朵光环","烛火光环"],
      ["冰晶光环","风灵光环","月光光环","雷电光环","翠绿光环","海蓝光环","火焰光环"],
      ["黄金光环","紫电光环","熔岩光环","星辰光环","暗影光环"],
      ["彩虹光环","凤凰光环","龙威光环"],
      ["创世神环"]
    ],
    badge: [
      ["勇敢徽章","好学徽章","小星星章","笑脸章","小叶子章","太阳章","月亮章","小盾章","书本章","铅笔章"],
      ["智慧徽章","火焰徽章","冰晶徽章","风纹徽章","雷电徽章","森林徽章","海洋徽章"],
      ["王者徽章","雷霆徽章","星辰徽章","龙纹徽章","暗影徽章"],
      ["传说徽章","凤凰徽章","泰坦徽章"],
      ["神话之章"]
    ],
    handheld: [
      ["小皮球","木剑玩具","布娃娃","小风车","弹珠","树枝","小石头","纸飞机","小鼓","铃铛"],
      ["魔法书","小水晶","风铃","罗盘","望远镜","小灯笼","音乐盒"],
      ["能量水晶","火焰宝珠","冰霜宝珠","雷电图腾","星辰碎片"],
      ["恐龙蛋玩具","龙神之心","星辰权杖"],
      ["创世原石"]
    ]
  };
  var GEAR_PREFIX = { headwear: "h", weapon: "w", back: "b", tail: "t", aura: "a", badge: "d", handheld: "k" };
  var GEAR_ITEMS = {};
  var GEAR_BY_ID = {};
  GEAR_SLOTS.forEach(function (slot) {
    var prefix = GEAR_PREFIX[slot.id];
    var arr = [], n = 0;
    GEAR_NAMES[slot.id].forEach(function (names, ri) {
      var r = RARITIES[ri];
      names.forEach(function (name) {
        n++;
        var it = {
          id: prefix + n, slot: slot.id, name: name, tier: r.id, rarity: r.name, cls: r.cls,
          power: r.power || 1, hpv: r.hpv || 0, color: r.color, glow: r.glow,
          desc: r.desc + " · 战力+" + (r.power || 1)
        };
        arr.push(it);
        GEAR_BY_ID[it.id] = it;
      });
    });
    GEAR_ITEMS[slot.id] = arr;
  });
  function gearById(id) { return GEAR_BY_ID[id] || null; }
  function gearStats(equip) {
    var atk = 0, hp = 0, crit = 0, count = 0;
    if (!equip) return { atk: 0, hp: 0, crit: 0, count: 0 };
    GEAR_SLOTS.forEach(function (slot) {
      var it = gearById(equip[slot.id]);
      if (!it) return;
      count++;
      var p = it.power || 1;
      if (slot.id === "weapon" || slot.id === "headwear" || slot.id === "handheld") atk += p;
      else if (slot.id === "aura") { atk += Math.ceil(p / 2); crit += 0.01 * p; }
      else hp += (it.hpv || p * 2);
    });
    return { atk: atk, hp: hp, crit: crit, count: count };
  }
  function rarityClass(tier) {
    var r = RARITIES[(tier || 1) - 1];
    return r ? "tier-" + r.cls : "tier-common";
  }

  /* 装备外观锚点绘制（相对于锚点坐标的小图形路径） */
  function gearShape(slotId, tier) {
    var c = TIERS[tier] ? TIERS[tier].pal.glow : "#8fd08a";
    var shapes = {
      headwear: '<path d="M-14,-2 Q0,-20 14,-2 Z" fill="' + c + '" stroke="#0c1226" stroke-width="2"/>',
      weapon:   '<rect x="-3" y="-26" width="6" height="30" rx="3" fill="#dfe6f5" stroke="#0c1226" stroke-width="2"/><path d="M-9,-38 L0,-26 L9,-38 L0,-34 Z" fill="' + c + '"/>',
      back:     '<path d="M-16,-6 Q0,-18 16,-6 Q0,-2 -16,-6 Z" fill="' + c + '" stroke="#0c1226" stroke-width="2"/>',
      tail:     '<circle cx="0" cy="0" r="9" fill="' + c + '" stroke="#0c1226" stroke-width="2.5"/><path d="M-5,0 L5,0 M0,-5 L0,5" stroke="#0c1226" stroke-width="2"/>',
      aura:     '<ellipse cx="0" cy="0" rx="26" ry="13" fill="none" stroke="' + c + '" stroke-width="4" opacity=".75"/>',
      badge:    '<path d="M0,-11 L8,-5 L6,6 L0,10 L-6,6 L-8,-5 Z" fill="' + c + '" stroke="#0c1226" stroke-width="2"/>',
      handheld: '<circle cx="0" cy="0" r="8" fill="' + c + '" stroke="#0c1226" stroke-width="2.5"/>'
    };
    return shapes[slotId] || "";
  }

  /* ---------- 识字 / 阅读数据（js/char-data.js / reading-data.js 提供） ---------- */
  var CHARS = (typeof window !== "undefined" && window.CHARS) ? window.CHARS.slice() : [];
  var READINGS = (typeof window !== "undefined" && window.READINGS) ? window.READINGS.slice() : [];
  if (typeof require === "function") {
    try { if (!CHARS.length) CHARS = require("./char-data.js"); } catch (e) {}
    try { if (!READINGS.length) READINGS = require("./reading-data.js"); } catch (e) {}
  }
  /* 扩充包：识字 +60 字、阅读 +12 篇（浏览器由 char-extra/reading-extra 载入，node 侧 require） */
  (function mergeExtras() {
    var extraChars = (typeof window !== "undefined" && window.CHARS_EXTRA) || null;
    if (!extraChars && typeof require === "function") {
      try { extraChars = require("./char-extra.js"); } catch (e) { extraChars = null; }
    }
    if (extraChars && extraChars.length) {
      var seen = {};
      CHARS.forEach(function (r) { seen[r[0]] = 1; });
      extraChars.forEach(function (r) { if (!seen[r[0]]) { seen[r[0]] = 1; CHARS.push(r); } });
    }
    var extraReadings = (typeof window !== "undefined" && window.READINGS_EXTRA) || null;
    if (!extraReadings && typeof require === "function") {
      try { extraReadings = require("./reading-extra.js"); } catch (e) { extraReadings = null; }
    }
    if (extraReadings && extraReadings.length) {
      var ids = {};
      READINGS.forEach(function (r) { ids[r.id] = 1; });
      extraReadings.forEach(function (r) { if (!ids[r.id]) { ids[r.id] = 1; READINGS.push(r); } });
    }
  })();

  /* ---------- 物种专长（小岛跟随队伍的实际作用） ----------
   * 按骨架分配，三组覆盖全部 8 类；队伍里只要有任一专家就触发效果。 */
  var EXPERTISE = {
    sniff: { key: "sniff", name: "嗅探", icon: "🔍", plans: ["pter", "rapt", "spin"],
             desc: "小地图范围扩大，宝箱和化石提前出现" },
    dig: { key: "dig", name: "挖掘", icon: "⛏", plans: ["saur", "anky", "steg"],
           desc: "化石复活少答一题" },
    soothe: { key: "soothe", name: "安抚", icon: "🎵", plans: ["ther", "cera"],
              desc: "安抚野龙时可以答错一次" }
  };
  function expertiseOf(speciesId) {
    var sp = SPECIES[speciesId];
    if (!sp) return null;
    var keys = Object.keys(EXPERTISE);
    for (var i = 0; i < keys.length; i++) {
      if (EXPERTISE[keys[i]].plans.indexOf(sp.plan) !== -1) return EXPERTISE[keys[i]];
    }
    return EXPERTISE.soothe;
  }

  var DATA = {
    SYLLABLES: SYLLABLES,
    POEMS: POEMS,
    POEM_GRADE: POEM_GRADE,
    poemsFor: poemsFor,
    TIERS: TIERS,
    MYTHIC_SPECIES_RATE: MYTHIC_SPECIES_RATE,
    MYTHIC_SPECIES: MYTHIC_SPECIES,
    STAGES: STAGES,
    stageNeed: stageNeed,
    stageName: stageName,
    RARITIES: RARITIES,
    RARITY_RATES: RARITY_RATES,
    SPECIES: SPECIES,
    ENEMIES: ENEMIES,
    GEAR_SLOTS: GEAR_SLOTS,
    GEAR_ITEMS: GEAR_ITEMS,
    gearById: gearById,
    gearStats: gearStats,
    rarityClass: rarityClass,
    CHARS: CHARS,
    READINGS: READINGS,
    gearShape: gearShape,
    toneOf: toneOf,
    splitSyl: splitSyl,
    bareOf: bareOf,
    makeOptions: makeOptions,
    makeMath: makeMath,
    rnd: rnd,
    ri: ri,
    SPECIES_LIST: SPECIES_LIST, SPECIES_BY_TIER: SPECIES_BY_TIER,
    MYTH_DEFS: MYTH_DEFS, MYTH_LIST: MYTH_LIST, MYTH: MYTH, MYTH_STORY: MYTH_STORY,
    EXPERTISE: EXPERTISE, expertiseOf: expertiseOf
  };

  if (typeof window !== "undefined") { window.DATA = DATA; }
  if (typeof module !== "undefined" && module.exports) { module.exports = DATA; }
})(this);
