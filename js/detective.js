/* ===== 谁在说谎：读一段话，找出对不上的那一句（v87）=====
 *
 * 这个玩法练的是阅读理解里最难替代的那一步：把一句话拿回文章里核对。
 * 孩子做阅读理解时最常见的失败不是"读不懂词"，而是读完就凭印象答 ——
 * 所以这里不给选择题式的"你觉得对不对"，而是给三句话，其中只有一句
 * 在文章里站不住，其余两句文章里真的说了。他必须一句一句回去比对。
 *
 * 错法是一步步加的（蒙台梭利的孤立难点）：
 *   ① 数字对不上 —— 只换数字，其余一字不改
 *   ② 意思反了 —— 只把一个词换成它的反义词（很快 / 很慢、很大 / 很小）
 *   ③ 谁做的 —— 把甲做的事安到乙头上（张冠李戴）
 *   ④ 先和再 —— 把先后顺序掉个个儿
 *   ⑤ 长文章 —— 文章变长，几种错法混在一起（巩固，不是新难点）
 *
 * 蒙台梭利那几条落到做法上：
 *   - 错误控制靠材料：不管点哪一句，都把文章里决定这一句的那一行亮出来，
 *     并把关键词加粗。点错也不训话，材料自己告诉他"文章里是这样写的"。
 *   - 不催不罚：没有倒计时；点错只是少了"第一次就答对"，孩子这边看不到分数。
 *   - 自由选择：五档随便换；"重来"随时可以。
 *   - 由具体到抽象：先认数字（最具体），再认反义词，再认谁做的、谁先谁后。
 *
 * 题库按教材口径写：句子是短句、用一年级认识的字，内容全部是恐龙科普常识，
 * 数字都取常见资料里的保守值（不写有争议的精确数字）。
 *
 * 一句话的"真假"在题库里是怎么保证的：
 *   每行 = 文章原句 t + 一句真话 o（o 只是把 t 缩短，事实不变）。
 *   谎言永远是 o 的机械改动（换一个数字 / 换一个反义词 / 换一个主语 / 颠倒顺序），
 *   所以它一定和 t 冲突。测试里独立复核：o 里的词在 t 里都能找到，
 *   谎言里的新词在 t 里找不到 —— 不信任模块自己的判断。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rndOf(x) {
    if (typeof x === "function") return x;
    var n = Number(x);
    if (!isFinite(n) || n <= 0) n = 1;
    return mulberry32(Math.floor(n) % 4294967296);
  }
  function newSeed() { return Math.floor(Math.random() * 2000000000) + 1; }
  function shuffle(a, rnd) {
    var x = a.slice(), r = rnd || Math.random;
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  /* ---------- 五档 ---------- */
  var LEVELS = [
    { id: 1, icon: "🔢", name: "数字对不上", sub: "12 米被说成 15 米", learn: "把数字拿回文章里核一遍", mode: "num" },
    { id: 2, icon: "🔄", name: "意思反了", sub: "很快 被说成 很慢", learn: "反义词一旦换了，话就反了", mode: "ant" },
    { id: 3, icon: "👤", name: "谁做的", sub: "把甲的事安到乙头上", learn: "看清是哪一只恐龙", mode: "subj" },
    { id: 4, icon: "➡️", name: "先和再", sub: "两件事的先后被颠倒", learn: "分清先发生、后发生", mode: "order" },
    { id: 5, icon: "📜", name: "长文章", sub: "几种错法混在一起", learn: "一整篇读完，再一句一句核", mode: "any" }
  ];
  function levelOf(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  /* ---------- 题库 ----------
   * 每行：t 文章原句；o 真话（只能缩短，不能改事实）；
   *       ant [原话, 反话]；subj [真主语, 假主语]
   * 每篇可选：order { src, lie, pair:[先做的事, 后做的事] }（只对短篇用）
   *
   * 规则（测试会逐条核）：
   *   - ant 的原话必须原样出现在 o 和 t 里，而且 o 里只出现一次
   *   - subj 的真主语出现在 o 和 t 里，假主语不出现在 t 里、但出现在这篇文章别处
   *   - 谎言 = 把 o 里的原话换成反话/假主语，得到的话必须和 t 冲突
   */
  var CARDS = [
    {
      id: "trex", name: "霸王龙", emoji: "🦖",
      lines: [
        { t: "霸王龙体长约 12 米，比一辆公交车还长。", o: "霸王龙体长约 12 米。" },
        { t: "霸王龙的眼睛很小，可它的鼻子很灵。", o: "霸王龙的眼睛很小。", ant: ["很小", "很大"] },
        { t: "三角龙头上长着三只角，硬得像石头。", o: "三角龙头上有三只角。", subj: ["三角龙", "霸王龙"] },
        { t: "霸王龙先张开大嘴，再一口咬下去。", o: "霸王龙先张开大嘴，再咬下去。" }
      ],
      order: { src: 3, lie: "霸王龙先咬下去，再张开大嘴。", pair: ["张开大嘴", "咬下去"] }
    },
    {
      id: "triceratops", name: "三角龙", emoji: "🦏",
      lines: [
        { t: "三角龙体长约 9 米，比一头大象还长。", o: "三角龙体长约 9 米。" },
        { t: "三角龙走得很慢，可它低下头就能顶人。", o: "三角龙走得很慢。", ant: ["很慢", "很快"] },
        { t: "霸王龙只有两条腿走路，跑起来很快。", o: "霸王龙用两条腿走路。", subj: ["霸王龙", "三角龙"] },
        { t: "三角龙先低下头，再冲过去顶敌人。", o: "三角龙先低下头，再冲过去。" }
      ],
      order: { src: 3, lie: "三角龙先冲过去，再低下头。", pair: ["低下头", "冲过去"] }
    },
    {
      id: "stegosaurus", name: "剑龙", emoji: "🦕",
      lines: [
        { t: "剑龙的背上有 17 块骨板，像一排小旗子。", o: "剑龙背上有 17 块骨板。" },
        { t: "剑龙的脑袋很小，比一个苹果大不了多少。", o: "剑龙的脑袋很小。", ant: ["很小", "很大"] },
        { t: "异特龙的牙齿很利，专门咬别的恐龙。", o: "异特龙专门咬别的恐龙。", subj: ["异特龙", "剑龙"] },
        { t: "剑龙先用尾巴扫一下，再把尖刺甩过去。", o: "剑龙先扫一下尾巴，再甩尖刺。" }
      ],
      order: { src: 3, lie: "剑龙先把尖刺甩过去，再扫一下。", pair: ["扫一下", "甩过去"] }
    },
    {
      id: "brachiosaurus", name: "腕龙", emoji: "🦕",
      lines: [
        { t: "腕龙的脖子有 9 米长，抬头就能吃到树叶。", o: "腕龙的脖子有 9 米长。" },
        { t: "腕龙的前腿比后腿长，站着像一座斜塔。", o: "腕龙的前腿比后腿长。", ant: ["比后腿长", "比后腿短"] },
        { t: "梁龙的尾巴又长又细，甩起来像鞭子。", o: "梁龙的尾巴像鞭子。", subj: ["梁龙", "腕龙"] },
        { t: "腕龙先低下头，再慢慢把脖子抬起来。", o: "腕龙先低下头，再抬起头。" }
      ],
      order: { src: 3, lie: "腕龙先慢慢把脖子抬起来，再低下头。", pair: ["低下头", "抬起来"] }
    },
    {
      id: "ankylosaurus", name: "甲龙", emoji: "🦔",
      lines: [
        { t: "甲龙的背上有 8 排小刺，硬得像小钉子。", o: "甲龙背上有 8 排小刺。" },
        { t: "甲龙走得很慢，可它的尾巴很有力。", o: "甲龙走得很慢。", ant: ["很慢", "很快"] },
        { t: "霸王龙的牙齿很利，一口能咬穿骨头。", o: "霸王龙一口能咬穿骨头。", subj: ["霸王龙", "甲龙"] },
        { t: "甲龙先低下身子，再甩尾巴打敌人。", o: "甲龙先低下身子，再甩尾巴。" }
      ],
      order: { src: 3, lie: "甲龙先甩尾巴打敌人，再低下身子。", pair: ["低下身子", "甩尾巴"] }
    },
    {
      id: "velociraptor", name: "伶盗龙", emoji: "🦖",
      lines: [
        { t: "伶盗龙体长约 2 米，还没有一辆小汽车长。", o: "伶盗龙体长约 2 米。" },
        { t: "伶盗龙跑得很快，脚上还有镰刀一样的爪。", o: "伶盗龙跑得很快。", ant: ["很快", "很慢"] },
        { t: "原角龙的嘴巴像鹦鹉的嘴，专门咬断草根。", o: "原角龙的嘴巴像鹦鹉的嘴。", subj: ["原角龙", "伶盗龙"] },
        { t: "伶盗龙先藏进草丛里，再一起冲出来。", o: "伶盗龙先藏进草丛，再冲出来。" }
      ],
      order: { src: 3, lie: "伶盗龙先一起冲出来，再藏进草丛里。", pair: ["藏进草丛", "冲出来"] }
    },
    {
      id: "parasaurolophus", name: "副栉龙", emoji: "🦕",
      lines: [
        { t: "副栉龙头上有一根 1 米长的头冠，里面是空的。", o: "副栉龙的头冠约有 1 米长。" },
        { t: "头冠吹起来声音很低，很远都听得见。", o: "副栉龙的头冠吹起来声音很低。", ant: ["很低", "很高"] },
        { t: "霸王龙的吼声很大，吓跑了别的恐龙。", o: "霸王龙吓跑了别的恐龙。", subj: ["霸王龙", "副栉龙"] },
        { t: "副栉龙先抬起头，再吹响头冠叫伙伴。", o: "副栉龙先抬起头，再吹响头冠。" }
      ],
      order: { src: 3, lie: "副栉龙先吹响头冠，再抬起头。", pair: ["抬起头", "吹响头冠"] }
    },
    {
      id: "maiasaura", name: "慈母龙", emoji: "🦕",
      lines: [
        { t: "慈母龙的窝里有 20 颗蛋，排成一个圆圈。", o: "慈母龙的窝里有 20 颗蛋。" },
        { t: "小恐龙刚出壳时很小，只有大人的手掌那么大。", o: "小恐龙刚出壳时很小。", ant: ["很小", "很大"] },
        { t: "妈妈把树叶铺在窝里，让蛋一直暖暖的。", o: "妈妈把树叶铺在窝里。" },
        { t: "慈母龙先搭窝，再生蛋，然后守在旁边。", o: "慈母龙先搭窝，再生蛋。" }
      ],
      order: { src: 3, lie: "慈母龙先生蛋，再搭窝。", pair: ["搭窝", "生蛋"] }
    },
    {
      id: "spinosaurus", name: "棘龙", emoji: "🦖",
      lines: [
        { t: "棘龙的背上有 2 米高的帆，像一把大扇子。", o: "棘龙背上的帆约有 2 米高。" },
        { t: "棘龙的嘴巴又长又窄，像鳄鱼的嘴。", o: "棘龙的嘴巴又长又窄。", ant: ["又长又窄", "又短又宽"] },
        { t: "水里的小鱼游得很快，可它们躲不开那张长嘴。", o: "小鱼游得很快。" },
        { t: "棘龙先站到浅水里，再低头等鱼游过来。", o: "棘龙先站到浅水里，再低头等鱼。" }
      ],
      order: { src: 3, lie: "棘龙先低头等鱼游过来，再站到浅水里。", pair: ["站到浅水里", "低头"] }
    },
    {
      id: "allosaurus", name: "异特龙", emoji: "🦖",
      lines: [
        { t: "异特龙体长约 9 米，眼睛上方有一块突起的骨头。", o: "异特龙体长约 9 米。" },
        { t: "异特龙的嘴巴张得很大，一口能咬下一大块肉。", o: "异特龙的嘴巴很大。", ant: ["很大", "很小"] },
        { t: "剑龙的尾巴上有四根尖刺，甩一下很疼。", o: "剑龙的尾巴上有四根尖刺。", subj: ["剑龙", "异特龙"] },
        { t: "异特龙先咬住猎物的腿，再把它拖倒。", o: "异特龙先咬住猎物的腿，再拖倒它。" }
      ],
      order: { src: 3, lie: "异特龙先把猎物拖倒，再咬住它的腿。", pair: ["咬住", "拖倒"] }
    },
    {
      id: "pterosaur", name: "翼龙", emoji: "🦅",
      lines: [
        { t: "翼龙的翅膀展开有 7 米宽，能飞过大海。", o: "翼龙的翅膀展开有 7 米宽。" },
        { t: "翼龙的骨头很轻，里面是空的。", o: "翼龙的骨头很轻。", ant: ["很轻", "很重"] },
        { t: "霸王龙不会飞，只能在地上跑。", o: "霸王龙只能在地上跑。", subj: ["霸王龙", "翼龙"] },
        { t: "翼龙先跳到高处，再张开翅膀滑出去。", o: "翼龙先跳到高处，再张开翅膀。" }
      ],
      order: { src: 3, lie: "翼龙先张开翅膀，再跳到高处。", pair: ["跳到高处", "张开翅膀"] }
    },
    {
      id: "dinodino", name: "恐龙蛋", emoji: "🥚",
      lines: [
        { t: "有的恐龙蛋只有 10 厘米长，比鸡蛋大一点。", o: "有的恐龙蛋只有 10 厘米长。" },
        { t: "蛋壳很厚，小恐龙要用力才顶得破。", o: "蛋壳很厚。", ant: ["很厚", "很薄"] },
        { t: "窝里常常放着一些叶子，蛋就不会太冷。", o: "窝里常常放着一些叶子。" },
        { t: "小恐龙先顶破蛋壳，再慢慢站起来。", o: "小恐龙先顶破蛋壳，再站起来。" }
      ],
      order: { src: 3, lie: "小恐龙先慢慢站起来，再顶破蛋壳。", pair: ["顶破蛋壳", "站起来"] }
    },

    {
      id: "dilophosaurus", name: "双脊龙", emoji: "🦖",
      lines: [
        { t: "双脊龙头上有两片薄薄的脊，像两把小扇子。", o: "双脊龙头上有两片薄脊。" },
        { t: "双脊龙的身子很轻，跑起来很快。", o: "双脊龙的身子很轻。", ant: ["很轻", "很重"] },
        { t: "霸王龙体长 12 米，双脊龙只有 6 米长。", o: "双脊龙的身体只有 6 米长。" },
        { t: "双脊龙先竖起头脊，再大声叫。", o: "双脊龙竖起头脊，叫出声来。", subj: ["双脊龙", "霸王龙"] }
      ],
      order: { src: 3, lie: "双脊龙先大声叫，再竖起头脊。", pair: ["竖起头脊", "大声叫"] }
    },
    {
      id: "plateosaurus", name: "板龙", emoji: "🦕",
      lines: [
        { t: "板龙体长约 8 米，是最早的大个子恐龙之一。", o: "板龙体长约 8 米。", subj: ["板龙", "腕龙"] },
        { t: "板龙的前腿比后腿短，低头就能吃到地上的蕨类。", o: "板龙的前腿比后腿短。", ant: ["比后腿短", "比后腿长"] },
        { t: "腕龙的脖子比板龙长得多，能吃到树顶的叶子。", o: "腕龙的脖子比板龙长得多。" },
        { t: "板龙先用前腿撑住，再把身子立起来。", o: "板龙靠前腿撑住，把身子立起来。" }
      ],
      order: { src: 3, lie: "板龙先把身子立起来，再用前腿撑住。", pair: ["前腿撑住", "把身子立起来"] }
    },
    {
      id: "coelophysis", name: "腔骨龙", emoji: "🦖",
      lines: [
        { t: "腔骨龙的骨头里面是空的，所以身子特别轻。", o: "腔骨龙的骨头里面是空的。", ant: ["里面是空的", "里面是实的"] },
        { t: "它体长约 3 米，跑起来像一阵风。", o: "它体长约 3 米。" },
        { t: "很多腔骨龙一起生活，常常一大群一起找吃的。", o: "腔骨龙常常一大群一起找吃的。" },
        { t: "腔骨龙先抬起脖子，再飞快地跑出去。", o: "腔骨龙抬起脖子就跑出去了。" }
      ],
      order: { src: 3, lie: "腔骨龙先飞快地跑出去，再抬起脖子。", pair: ["抬起脖子", "飞快地跑出去"] }
    },
    {
      id: "pachycephalosaurus", name: "肿头龙", emoji: "🦕",
      lines: [
        { t: "肿头龙的头顶有一块 25 厘米厚的骨头。", o: "肿头龙头顶的骨头有 25 厘米厚。" },
        { t: "它用头顶去撞对手，撞完自己也不疼。", o: "它用头顶去撞对手。" },
        { t: "肿头龙吃植物，也吃一些小虫子。", o: "肿头龙吃植物。", ant: ["吃植物", "吃肉"] },
        { t: "肿头龙先退后几步，再低头撞过去。", o: "肿头龙先后退几步，再低头撞过去。" }
      ],
      order: { src: 3, lie: "肿头龙先低头撞过去，再退后几步。", pair: ["退后几步", "低头撞过去"] }
    },
    {
      id: "diplodocus", name: "梁龙", emoji: "🦕",
      lines: [
        { t: "梁龙体长约 27 米，比腕龙还要长。", o: "梁龙体长约 27 米。" },
        { t: "它的脖子很长，可脑袋很小。", o: "梁龙的脑袋很小。", ant: ["很小", "很大"] },
        { t: "梁龙的尾巴甩起来能发出很响的声音。", o: "梁龙把尾巴甩起来能发出很响的声音。" },
        { t: "梁龙先用尾巴扫开树枝，再低头吃叶子。", o: "梁龙先扫开树枝，再低头吃叶子。" }
      ],
      order: { src: 3, lie: "梁龙先低头吃叶子，再扫开树枝。", pair: ["扫开树枝", "低头吃叶子"] }
    },

    /* ---------- 长文章（第五档专用，六句） ---------- */
    {
      id: "long-trex", name: "霸王龙的一天", emoji: "🌅", long: true,
      lines: [
        { t: "天刚亮，霸王龙就从树林里走出来了。", o: "天刚亮，霸王龙从树林里走出来。" },
        { t: "它体长约 12 米，走一步能跨出 4 米远。", o: "它走一步能跨出 4 米远。" },
        { t: "霸王龙的鼻子很灵，隔着很远就能闻到味道。", o: "霸王龙的鼻子很灵。", ant: ["很灵", "很笨"] },
        { t: "三角龙在河边吃草，霸王龙慢慢靠近。", o: "三角龙在河边吃草。" },
        { t: "三角龙先低下头，再把三只角对准它。", o: "三角龙低下头，把三只角对准它。" },
        { t: "霸王龙看了看，转身走开了。", o: "霸王龙转身走开了。", subj: ["霸王龙", "三角龙"] }
      ],
      order: { src: 4, lie: "三角龙先把三只角对准它，再低下头。", pair: ["低下头", "把三只角对准"] }
    },
    {
      id: "long-stego", name: "剑龙的背板", emoji: "🌿", long: true,
      lines: [
        { t: "剑龙的背上有 17 块骨板，从脖子一直排到尾巴。", o: "剑龙背上有 17 块骨板。" },
        { t: "骨板又大又薄，上面还有很多小沟。", o: "剑龙的骨板又大又薄。", ant: ["又大又薄", "又小又厚"] },
        { t: "有的科学家说，骨板能帮它散热。", o: "骨板能帮剑龙散热。" },
        { t: "剑龙的尾巴末端有 4 根尖刺，叫尾刺。", o: "剑龙的尾刺有 4 根。" },
        { t: "异特龙想咬它的背，剑龙就甩尾巴。", o: "异特龙想咬剑龙的背。" },
        { t: "异特龙被扎了一下，只好走开。", o: "异特龙被扎了一下，走开了。", subj: ["异特龙", "剑龙"] }
      ],
      order: { src: 4, lie: "剑龙先甩尾巴，异特龙才想咬它的背。", pair: ["咬它的背", "甩尾巴"] }
    },
    {
      id: "long-brach", name: "腕龙吃树叶", emoji: "🌳", long: true,
      lines: [
        { t: "早上，一群腕龙来到湖边。", o: "早上有一群腕龙来到湖边。" },
        { t: "它们的脖子有 9 米长，能吃到树顶的叶子。", o: "腕龙的脖子有 9 米长。" },
        { t: "腕龙的前腿比后腿长，走路时身子是斜的。", o: "腕龙的前腿比后腿长。", ant: ["比后腿长", "比后腿短"] },
        { t: "一只小腕龙够不到高处的叶子。", o: "小腕龙够不到高处的叶子。", subj: ["小腕龙", "妈妈"] },
        { t: "它先在妈妈腿边转圈，再大声叫。", o: "它在妈妈腿边转着圈叫。" },
        { t: "妈妈低下头，把树叶送到它面前。", o: "妈妈把树叶送到小腕龙面前。" }
      ],
      order: { src: 4, lie: "它先大声叫，再在妈妈腿边转圈。", pair: ["转圈", "大声叫"] }
    },
    {
      id: "long-anky", name: "甲龙的尾巴", emoji: "🛡️", long: true,
      lines: [
        { t: "甲龙的背上盖着硬甲，连眼皮上都有。", o: "甲龙的背上盖着硬甲。" },
        { t: "它的尾巴末端有一个大骨锤，重 30 公斤。", o: "甲龙的尾巴末端有一个重 30 公斤的骨锤。" },
        { t: "霸王龙想从后面咬它，就得多小心。", o: "霸王龙想从后面咬甲龙。" },
        { t: "甲龙先把身子贴到地上，再甩尾巴。", o: "甲龙先贴到地上，再甩尾巴。" },
        { t: "骨锤打在霸王龙的腿上，疼得它跳起来。", o: "骨锤打在霸王龙的腿上。", subj: ["霸王龙", "甲龙"] },
        { t: "甲龙走得很慢，可它很少被吃掉。", o: "甲龙走得很慢。", ant: ["很慢", "很快"] }
      ],
      order: { src: 3, lie: "甲龙先甩尾巴，再贴到地上。", pair: ["贴到地上", "甩尾巴"] }
    },
    {
      id: "long-maias", name: "慈母龙的窝", emoji: "🥚", long: true,
      lines: [
        { t: "慈母龙每年都回到同一个地方下蛋。", o: "慈母龙每年回同一个地方下蛋。" },
        { t: "它们把蛋排成一个圆圈，一共 20 颗左右。", o: "它们把蛋排成一个圆圈，共 20 颗左右。" },
        { t: "小恐龙刚出壳时很小，只有 30 厘米长。", o: "小恐龙刚出壳时很小。", ant: ["很小", "很大"] },
        { t: "妈妈把树叶和果子嚼碎，喂给它们吃。", o: "妈妈把树叶和果子嚼碎喂小恐龙。" },
        { t: "别的大恐龙一走靠近，妈妈就大声叫。", o: "妈妈会大声叫。", subj: ["妈妈", "小恐龙"] },
        { t: "小恐龙先躲在妈妈身后，再一起跑开。", o: "小恐龙先躲到妈妈身后，再一起跑开。" }
      ],
      order: { src: 5, lie: "小恐龙先一起跑开，再躲在妈妈身后。", pair: ["躲在妈妈身后", "一起跑开"] }
    },
    {
      id: "long-rain", name: "小恐龙的第一场雨", emoji: "🌧️", long: true,
      lines: [
        { t: "下午，天忽然黑了下来。", o: "下午天忽然就黑了。" },
        { t: "风越来越大，树叶被吹得直响。", o: "风越来越大。", ant: ["越来越大", "越来越小"] },
        { t: "小恐龙挤到 3 棵大树下面躲雨。", o: "小恐龙挤在 3 棵大树下面。" },
        { t: "它先抖掉身上的水，再靠在大树边。", o: "它抖掉身上的水，再靠着大树。" },
        { t: "雨停以后，太阳又出来了，地上冒着白气。", o: "雨停以后，太阳又出来了。" },
        { t: "妈妈用舌头舔干它的背，它就不冷了。", o: "妈妈用舌头舔干它的背。" }
      ],
      order: { src: 3, lie: "它先靠在大树边，再抖掉身上的水。", pair: ["抖掉身上的水", "靠在大树边"] }
    },
    {
      id: "long-footprint", name: "恐龙脚印", emoji: "👣", long: true,
      lines: [
        { t: "河边的泥地上，印着一串很大的脚印。", o: "泥地上印着一串很大的脚印。" },
        { t: "每个脚印有 60 厘米长，比大人的鞋大三倍。", o: "每个脚印有 60 厘米长。" },
        { t: "脚印是三个脚趾的，说明这是一只吃肉的恐龙。", o: "脚印是三个脚趾的。" },
        { t: "它走得很慢，走两步就停一下。", o: "它走得很慢。", ant: ["很慢", "很快"] },
        { t: "科学家先量脚印之间的距离，再算出它的个子。", o: "科学家量了脚印之间的距离，算出它的个子。" },
        { t: "后来下了一场雨，脚印慢慢被泥填平了。", o: "后来脚印被泥填平了。" }
      ],
      order: { src: 4, lie: "科学家先算出它的个子，再量脚印之间的距离。", pair: ["量脚印之间的距离", "算出它的个子"] }
    },
    {
      id: "long-diet", name: "恐龙吃什么", emoji: "🍃", long: true,
      lines: [
        { t: "有的恐龙吃肉，有的恐龙吃植物。", o: "有的恐龙吃肉，有的吃植物。" },
        { t: "吃植物的恐龙个子往往很大，一天要吃很多树叶。", o: "吃植物的恐龙一天要吃很多树叶。" },
        { t: "腕龙一天大约要吃 200 公斤树叶。", o: "腕龙一天吃的树叶约有 200 公斤。" },
        { t: "吃肉的恐龙牙齿又尖又弯，方便咬住猎物。", o: "吃肉的恐龙牙齿又尖又弯。", ant: ["又尖又弯", "又平又直"] },
        { t: "它们先藏起来，再突然冲出去。", o: "它们藏起来，然后突然冲出去。" },
        { t: "小恐龙吃的东西比妈妈少得多。", o: "小恐龙吃的东西比妈妈少。" }
      ],
      order: { src: 4, lie: "它们先突然冲出去，再藏起来。", pair: ["藏起来", "冲出去"] }
    },
    {
      id: "long-fossil", name: "河边的化石", emoji: "🪨", long: true,
      lines: [
        { t: "有人在河边的石头里发现了恐龙化石。", o: "有人在石头里找到了恐龙化石。" },
        { t: "这块骨头长 1 米，比大人的手臂还粗。", o: "这块骨头长 1 米。" },
        { t: "骨头很重，要三个大人才抬得动。", o: "骨头很重。", ant: ["很重", "很轻"] },
        { t: "科学家先用刷子扫掉泥土，再拍照。", o: "科学家扫掉泥土以后才拍照。" },
        { t: "他们发现骨头上有一道旧伤。", o: "骨头上有一道旧伤。" },
        { t: "这道伤是小的时候留下的，后来慢慢长好了。", o: "这道伤后来慢慢长好了。" }
      ],
      order: { src: 3, lie: "科学家先拍照，再用刷子扫掉泥土。", pair: ["扫掉泥土", "拍照"] }
    }
  ];

  function cardById(id) {
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === id) return CARDS[i];
    return null;
  }
  function digitsOf(s) {
    var out = [], re = /\d+/g, m;
    while ((m = re.exec(String(s)))) out.push({ v: m[0], at: m.index, len: m[0].length });
    return out;
  }
  function passageDigits(card) {
    var set = {}, out = [];
    card.lines.forEach(function (ln) {
      digitsOf(ln.t).forEach(function (d) { if (!set[d.v]) { set[d.v] = 1; out.push(d.v); } });
    });
    return out;
  }
  function passageText(card) {
    return card.lines.map(function (l) { return l.t; }).join("");
  }

  function eligible(card, L) {
    if (L.mode === "any") {
      /* 长文章：六句起步，而且要至少三种错法能出题，才算"混在一起" */
      if (card.lines.length < 5) return false;
      return lieCandidates(card, L).length >= 3;
    }
    if (card.lines.length > 4) return false;   // 前面四档只用短篇：难度只加一样
    if (L.mode === "num") return card.lines.some(function (l) { return digitsOf(l.o).length > 0; });
    if (L.mode === "ant") return card.lines.some(function (l) { return !!l.ant; });
    if (L.mode === "subj") return card.lines.some(function (l) { return !!l.subj; });
    if (L.mode === "order") return !!(card.order && card.order.pair && card.order.lie);
    return false;
  }

  /* 这一档可以拿哪些地方下手：数组里的每一项都能单独生成一句"谎话" */
  function lieCandidates(card, L) {
    var out = [];
    var useNum = (L.mode === "num" || L.mode === "any");
    var useAnt = (L.mode === "ant" || L.mode === "any");
    var useSubj = (L.mode === "subj" || L.mode === "any");
    var useOrder = (L.mode === "order" || L.mode === "any");

    card.lines.forEach(function (ln, i) {
      if (useNum) {
        digitsOf(ln.o).forEach(function (d, k) { out.push({ kind: "num", src: i, from: d.v, at: d.at, len: d.len, nth: k }); });
      }
      if (useAnt && ln.ant) out.push({ kind: "ant", src: i, from: ln.ant[0], to: ln.ant[1] });
      if (useSubj && ln.subj) out.push({ kind: "subj", src: i, from: ln.subj[0], to: ln.subj[1] });
    });
    if (useOrder && card.order) out.push({ kind: "order", src: card.order.src });
    return out;
  }

  /* 换成一个"文章里没出现过"的数字：不能恰好变成另一个真数字。
   * 判"出现过"用整篇文章做子串检查 —— 12 里就含着 2，写成 2 米会让孩子分不清是改错了还是没改。 */
  function newNumber(rnd, from, passage) {
    var v = Number(from);
    if (!isFinite(v)) return null;
    var text = passage || "";
    var cands = [v + 1, v + 2, v + 3, v - 1, v - 2, v - 3, v + 10, v - 10, v * 2, v + 5];
    cands = cands.filter(function (n) {
      if (!(n > 0) || n === v) return false;
      if (n > 9999) return false;
      return text.indexOf(String(n)) === -1;
    });
    if (!cands.length) return null;
    return String(cands[Math.floor(rnd() * cands.length) % cands.length]);
  }

  function buildLie(card, cand, rnd) {
    var ln = card.lines[cand.src];
    if (!ln) return null;
    if (cand.kind === "num") {
      var nd = newNumber(rnd, cand.from, passageText(card));
      if (!nd) return null;
      var text = ln.o.slice(0, cand.at) + nd + ln.o.slice(cand.at + cand.len);
      return {
        kind: "num", src: cand.src, text: text, ev: [cand.from],
        from: cand.from, to: nd,
        why: "文章说的是 " + cand.from + "，这一句改成了 " + nd + "。"
      };
    }
    if (cand.kind === "ant") {
      if (ln.o.indexOf(cand.from) === -1) return null;
      return {
        kind: "ant", src: cand.src, text: ln.o.replace(cand.from, cand.to), ev: [cand.from],
        from: cand.from, to: cand.to,
        why: "文章说的是「" + cand.from + "」，这一句说成了「" + cand.to + "」，意思正好相反。"
      };
    }
    if (cand.kind === "subj") {
      if (ln.o.indexOf(cand.from) === -1) return null;
      return {
        kind: "subj", src: cand.src, text: ln.o.replace(cand.from, cand.to), ev: [cand.from],
        from: cand.from, to: cand.to,
        why: "这件事是" + cand.from + "做的，不是" + cand.to + "做的。"
      };
    }
    if (cand.kind === "order") {
      var od = card.order;
      return {
        kind: "order", src: od.src, text: od.lie, ev: [od.pair[0], od.pair[1]],
        from: od.pair[0], to: od.pair[1],
        why: "文章里是「先" + od.pair[0] + "，再" + od.pair[1] + "」，这一句把先后颠倒了。"
      };
    }
    return null;
  }

  /* ---------- 出一道题 ---------- */
  function makeQ(levelId, seed, cardId) {
    var L = levelOf(levelId);
    var rnd = rndOf(seed);
    var pool = CARDS.filter(function (c) { return eligible(c, L); });
    if (cardId) {
      var one = cardById(cardId);
      if (one && eligible(one, L)) pool = [one];
    }
    if (!pool.length) pool = CARDS.filter(function (c) { return c.lines.length >= 3; });

    var tried = 0, out = null;
    while (!out && tried++ < 24) {
      var card = pool[Math.floor(rnd() * pool.length) % pool.length];
      var cands = lieCandidates(card, L);
      if (!cands.length) continue;
      var cand = cands[Math.floor(rnd() * cands.length) % cands.length];
      var lie = buildLie(card, cand, rnd);
      if (!lie) continue;
      /* 这句谎话不能和文章里任何一句一字不差（那就不叫说谎了） */
      if (passageText(card).indexOf(lie.text) !== -1) continue;
      /* 真话：从另外几行里挑，至少两句 —— 孩子得回去核不止一处 */
      var others = [];
      card.lines.forEach(function (ln, i) { if (i !== lie.src) others.push({ i: i, text: ln.o }); });
      if (others.length < 2) continue;
      others = shuffle(others, rnd).slice(0, 2);
      var opts = others.map(function (o) {
        return { text: o.text, src: o.i, truth: true, why: "" };
      });
      opts.push({
        text: lie.text, src: lie.src, truth: false, why: lie.why,
        kind: lie.kind, ev: lie.ev, from: lie.from, to: lie.to
      });
      opts = shuffle(opts, rnd);

      out = {
        level: L.id, seed: seed, card: card.id, title: card.name, emoji: card.emoji,
        model: L.mode === "any" ? lie.kind : L.mode,     // 这一题实际是哪种错法
        lines: card.lines.map(function (l) { return l.t; }),
        opts: opts, lieAt: -1, evAt: lie.src, evWords: lie.ev,
        learned: L.learn, asked: "下面哪一句和文章对不上？"
      };
      for (var i = 0; i < opts.length; i++) if (!opts[i].truth) out.lieAt = i;
    }
    if (!out) {
      /* 兜底：任何情况下都要出一道站得住的题 */
      var c0 = CARDS[0];
      out = {
        level: L.id, seed: seed, card: c0.id, title: c0.name, emoji: c0.emoji,
        model: "num", lines: c0.lines.map(function (l) { return l.t; }),
        opts: [
          { text: c0.lines[0].o, src: 0, truth: true, why: "" },
          { text: c0.lines[1].o, src: 1, truth: true, why: "" },
          { text: c0.lines[0].o.replace("12", "15"), src: 0, truth: false, kind: "num",
            ev: ["12"], why: "文章说的是 12，这一句改成了 15。" }
        ],
        lieAt: 2, evAt: 0, evWords: ["12"], learned: L.learn, asked: "下面哪一句和文章对不上？"
      };
    }
    return out;
  }

  /* ---------- 存档 ---------- */
  var OK_NEED = 3;      // 同一档"第一次就找对"3 次才打勾
  var WB_MAX = 8;       // 错题本最多 8 道
  var PER_ROUND = 6;

  function rec() {
    var s = S.state || (S.state = {});
    if (!s.detective || typeof s.detective !== "object") s.detective = {};
    var r = s.detective;
    if (typeof r.right !== "number") r.right = 0;
    if (typeof r.wrong !== "number") r.wrong = 0;
    if (!r.done || typeof r.done !== "object") r.done = {};
    if (!r.ok || typeof r.ok !== "object") r.ok = {};
    if (!Array.isArray(r.wb)) r.wb = [];
    return r;
  }
  function save() { if (S.save) S.save(); }
  function okCount(lv) { return rec().ok[lv] || 0; }
  function masteredCount() {
    var r = rec(), n = 0;
    LEVELS.forEach(function (L) { if ((r.ok[L.id] || 0) >= OK_NEED) n += 1; });
    return n;
  }
  function noteOk(lv) {
    var r = rec();
    var before = r.ok[lv] || 0;
    if (before >= OK_NEED) return false;
    r.ok[lv] = before + 1;
    save();
    return r.ok[lv] >= OK_NEED;
  }
  function noteMiss(q) {
    var r = rec();
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed); });
    r.wb.unshift({ lv: q.level, seed: q.seed, card: q.card });
    if (r.wb.length > WB_MAX) r.wb.length = WB_MAX;
    save();
  }
  function clearMiss(q) {
    var r = rec();
    var before = r.wb.length;
    r.wb = r.wb.filter(function (w) { return !(w.lv === q.level && w.seed === q.seed); });
    save();
    return r.wb.length < before;
  }

  /* ---------- 一局 ---------- */
  var live = null;

  /* 这一轮：开头先复习错题本里同档的（最多 2 篇），剩下的新题一篇只出一次。
   * 一轮里不重复同一篇文章 —— 同一篇的句子看两遍就记住了，那考的是记性不是阅读。 */
  function buildRound(levelId) {
    var L = levelOf(levelId), r = rec(), qs = [];
    var used = {};
    r.wb.filter(function (w) { return w.lv === L.id; }).slice(0, 2).forEach(function (w) {
      var q = makeQ(L.id, w.seed, w.card);
      q.review = true;
      qs.push(q);
      used[q.card] = 1;
    });
    var pool = shuffle(CARDS.filter(function (c) { return eligible(c, L) && !used[c.id]; }), Math.random);
    for (var i = 0; qs.length < PER_ROUND && i < 40; i++) {
      var card = pool.length ? pool[i % pool.length] : null;
      var q = card ? makeQ(L.id, newSeed(), card.id) : makeQ(L.id, newSeed());
      if (used[q.card] && pool.length > 2) continue;
      used[q.card] = 1;
      qs.push(q);
    }
    while (qs.length < PER_ROUND) qs.push(makeQ(L.id, newSeed()));
    return qs;
  }

  function start(levelId, qs) {
    var L = levelOf(levelId);
    live = {
      level: L.id, qs: (qs && qs.length ? qs : buildRound(L.id)),
      i: 0, q: null, right: 0, wrong: 0, firstTry: true,
      known: {}, feed: null, phase: "ask"
    };
    live.q = live.qs[0];
    renderQ();
  }

  /* ---------- 画面 ---------- */
  function levelCards() {
    return LEVELS.map(function (L) {
      var n = Math.min(OK_NEED, okCount(L.id));
      var mark = n >= OK_NEED ? '<b style="color:#7be3a9">会了 ✓</b> ' : (n > 0 ? n + "/" + OK_NEED + " " : "没练过 ");
      return '<button class="pk-level" data-lv="' + L.id + '">' +
        "<i>" + L.icon + "</i>" +
        "<div><b>" + esc(L.name) + "</b><span>" + esc(L.sub) + "</span></div>" +
        "<u>" + mark + "</u></button>";
    }).join("");
  }

  function render() {
    var r = rec();
    var view = $("view");
    if (!view) return;
    view.innerHTML =
      '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>🔍 谁在说谎</h2>" +
          '<div class="sub">读一段话，找出对不上的那一句</div>' +
          '<div class="sub" style="font-size:11px">三句里只有一句和文章不一样 —— 要回去一句一句核对</div>' +
          '<div class="sub" style="font-size:11px">找出 <b style="color:var(--gold)">' + r.right + "</b> 句 · 会了 " +
            masteredCount() + "/" + LEVELS.length + " 档" +
            (r.wb.length ? " · 错题本 " + r.wb.length + " 篇" : "") + "</div>" +
        "</div>" +
        '<div class="card pk-levels">' + levelCards() + "</div>" +
        '<div class="sub" style="font-size:10px;text-align:center">点错了不要紧，文章里那句话会亮出来给你看</div>' +
      "</div>";
    Array.prototype.forEach.call(view.querySelectorAll(".pk-level"), function (el) {
      el.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        start(parseInt(el.getAttribute("data-lv"), 10));
      });
    });
  }

  function hi(text, words) {
    var html = esc(text);
    (words || []).forEach(function (w) {
      if (!w) return;
      var e = esc(w);
      if (html.indexOf(e) !== -1) html = html.split(e).join("<b>" + e + "</b>");
    });
    return html;
  }
  /* 亮哪一行，由"孩子点的是哪一句"决定 —— 不是由答案决定。
   * （点真话时去亮答案那一行，等于直接把答案指给他了。） */
  function feedLine() {
    if (!live || !live.feed) return -1;
    return (typeof live.feed.src === "number") ? live.feed.src : -1;
  }
  function passageHTML(q) {
    var ev = feedLine();
    return '<div class="dt-lines">' + q.lines.map(function (t, i) {
      var isEv = (i === ev);
      return '<span class="dt-line' + (isEv ? " is-evidence" : "") + '" data-i="' + i + '">' +
        (isEv ? hi(t, live.feed.words) : esc(t)) + "</span>";
    }).join("") + "</div>";
  }
  function optsHTML(q) {
    return q.opts.map(function (o, i) {
      var cls = "dt-opt";
      if (live.phase === "done" && i === q.lieAt) cls += " is-right";
      if (live.known[i]) cls += " is-known";
      var tag = live.known[i] ? '<i class="dt-tag">文章里说了</i>' : "";
      return '<button class="' + cls + '" data-i="' + i + '">' + tag + esc(o.text) + "</button>";
    }).join("");
  }

  function renderQ() {
    var view = $("view");
    if (!view || !live || !live.q) return;
    var q = live.q;
    var L = levelOf(live.level);
    var feed = "";
    if (live.feed) {
      var evLine = q.lines[feedLine()] || "";
      feed = '<div class="dt-feed' + (live.phase === "done" ? " is-good" : "") + '">' +
        '<div class="dt-feed-t">' + (live.phase === "done" ? "🎉 找到了" : "这句文章里说了") + "</div>" +
        '<div class="dt-feed-e">文章原文：' + hi(evLine, live.feed.words) + "</div>" +
        (live.phase === "done" ? '<div class="dt-feed-w">' + esc(live.feed.why) + "</div>" : "") +
        "</div>";
    }
    view.innerHTML = '<div class="view">' +
      '<div class="card pk-head">' +
        '<div class="pk-progress">第 <b>' + (live.i + 1) + "</b> / " + live.qs.length + " 篇 · " + esc(L.name) +
          (q.review ? " · 📚 上次没找对" : "") + "</div>" +
        '<div class="pk-ask">先读一读这段话</div>' +
      "</div>" +
      '<div class="card dt-passage">' + passageHTML(q) +
        '<div class="c2-foot"><div class="dt-read" id="dtRead">🔊 读一读</div>' +
        '<div class="dt-n">' + q.lines.length + " 句话</div></div></div>" +
      '<div class="card">' +
        '<div class="pk-ask" style="font-size:15px">' + esc(q.asked) + "</div>" +
        '<div class="dt-opts">' + optsHTML(q) + "</div>" + feed +
        (live.phase === "done"
          ? '<button class="btn green block" id="dtNext" style="margin-top:10px">' +
            (live.i + 1 >= live.qs.length ? "看看结果 ▶" : "下一篇 ▶") + "</button>"
          : "") +
      "</div>" +
      '<div class="sub" style="font-size:10px;text-align:center">这一档在练：' + esc(L.learn) + "</div>" +
    "</div>";

    Array.prototype.forEach.call(view.querySelectorAll(".dt-opt"), function (el) {
      el.addEventListener("click", function () { pick(parseInt(el.getAttribute("data-i"), 10)); });
    });
    var rd = view.querySelector("#dtRead");
    if (rd) rd.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      /* 朗读是帮忙，不是压力：读不快也没关系，想听几遍听几遍 */
      if (window.Speak && window.Speak.ok && window.Speak.ok()) window.Speak.speak(q.lines.join(""));
      else if (App && App.toast) App.toast("这台设备没有朗读");
    });
    var nx = view.querySelector("#dtNext");
    if (nx) nx.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (live.i + 1 >= live.qs.length) finishRound();
      else { live.i += 1; live.q = live.qs[live.i]; resetQ(); }
    });
  }

  function resetQ() {
    live.firstTry = true;
    live.known = {};
    live.feed = null;
    live.phase = "ask";
    renderQ();
  }

  /* 点一句：先判断真假，再把文章里决定它的那一行亮出来 —— 材料自己纠错 */
  function pick(i) {
    var q = live.q;
    if (!q || live.phase !== "ask") return;
    var o = q.opts[i];
    if (!o) return;
    if (live.known[i]) return;              // 已经确认是真的，不用再点
    if (o.truth) {
      live.known[i] = 1;
      /* 只亮这一句自己的依据行；答案那一行不能被指出来 */
      live.feed = { why: "", src: o.src, words: [] };
      live.firstTry = false;
      var r = rec();
      r.wrong += 1; live.wrong += 1;
      noteMiss(q);
      save();
      if (window.SFX) SFX.wrong();
      renderQ();
      return;
    }
    /* 找到了说谎的那一句 */
    live.phase = "done";
    live.feed = { why: o.why, src: q.evAt, words: q.evWords };
    var r2 = rec();
    r2.right += 1; live.right += 1;
    if (S.addXP) S.addXP(1);
    if (live.firstTry) {
      var just = noteOk(q.level);
      if (just && App && App.toast) App.toast("✨ 「" + levelOf(q.level).name + "」会了！");
      /* 一次就找对 → 这一篇不用再复习了 */
      clearMiss(q);
    }
    /* 先点错、后来才找到的，仍然留在错题本里：这一篇确实卡过他，下一轮再看一遍 */
    save();
    if (window.SFX) SFX.correct();
    renderQ();
  }

  /* 发星走唯一的发奖通道：家长把奖励调成 0 或双倍时这里跟着变 */
  function award(n) {
    try {
      if (typeof window !== "undefined" && window.Judge && window.Judge.grantPass) {
        return window.Judge.grantPass(n, n * 2, "reading-detective");
      }
    } catch (e) {}
    S.grantStars(n);
    if (S.addXP) S.addXP(n * 2);
    save();
    return n;
  }

  function finishRound() {
    var r = rec();
    var L = levelOf(live.level);
    var first = !r.done[L.id];
    r.done[L.id] = (r.done[L.id] || 0) + 1;
    var got = award(first ? 3 : 1);
    save();
    var view = $("view");
    if (!view) return;
    view.innerHTML = '<div class="view"><div class="card pk-win">' +
      '<div class="pk-win-t">🏁 这一轮读完了</div>' +
      '<div class="pk-win-s">找对 ' + live.right + " / " + live.qs.length + " 篇<br>" +
        "这一档练的是：" + esc(L.learn) + "<br>会了 " + masteredCount() + " / " + LEVELS.length + " 档" +
        (r.wb.length ? "<br>错题本还有 " + r.wb.length + " 篇，下一轮先复习" : "<br>错题本清空了 🎉") + "</div>" +
      '<div class="pk-award">+' + got + " ⭐</div>" +
      '<button class="btn green block" id="dtAgain">再来一轮 ▶</button>' +
        (window.Express ? window.Express.linkHTML("detective") : "") +
      '<button class="btn ghost block" id="dtHome" style="margin-top:8px">换一档</button>' +
    "</div></div>";
    var a = view.querySelector("#dtAgain");
    if (a) a.addEventListener("click", function () { if (window.SFX) SFX.click(); start(live.level); });
    var h = view.querySelector("#dtHome");
    if (h) h.addEventListener("click", function () { if (window.SFX) SFX.click(); render(); });
    if (App && App.toast) App.toast("读完了 +" + got + " ⭐");
  }

  var API = {
    render: render, setApp: setApp, start: start,
    /* 测试出口 */
    _levels: LEVELS, _cards: CARDS, _okNeed: OK_NEED, _perRound: PER_ROUND,
    _make: makeQ, _eligible: eligible, _cands: lieCandidates, _cardById: cardById,
    _digits: digitsOf, _buildLie: buildLie, _rec: rec, _okCount: okCount, _mastered: masteredCount, _noteOk: noteOk,
    _live: function () { return live; }, _pick: pick, _buildRound: buildRound, _finishRound: finishRound,
    _award: award, _passage: passageText
  };
  if (typeof window !== "undefined") window.Detective = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
