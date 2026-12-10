/* ===== 讲给我听：小老师讲台（v92）=====
 *
 * 为什么做这个（费曼技巧）：
 *   听懂 ≠ 学会。真正学会的标志，是能用自己的话把它讲出来。所以这里只做一件事：
 *     玩过一关（输入） → 用自己的话讲（提炼） → 对照要点看漏了哪句（发现漏洞） → 回去补那一处（再输入）
 *   这一圈转起来，理解是螺旋上升的：每转一圈，缺的那几句少一点。
 *
 * 交错式：不按玩法排队刷到底。讲题从"最近练过的玩法"里挑，而且尽量不跟上一次同一个玩法 ——
 *   交错着练，比一个模块刷到底记得住（这也是它为什么不像别的玩法那样"选一档一直做题"）。
 *
 * 螺旋：上一次没讲清楚的那道，下一轮先回来补；每道题都记着自己漏过哪几句。
 *
 * 错误控制靠材料，不靠大人打分：
 *   要点是孩子自己对照着点亮的。设备能听写时，识别出来的话会先把讲到的那几条打上勾，
 *   孩子再改 —— 因为"我讲到了"这件事孩子自己说了算，机器只是帮忙听。
 *   不催不罚：不计时、不算错、不给分；没讲全只是"还可以再讲一次"。
 */
(function (root) {
  "use strict";
  var S = (typeof window !== "undefined" && window.Store) ? window.Store : {};
  var App = null;
  function setApp(a) { App = a; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function $(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
  function n(v) { return (typeof v === "number" && isFinite(v)) ? v : 0; }

  /* ---------- 讲题库 ----------
   * 每道题：一个知识点 + 一句"讲给我听"的问句 + 2~3 个要点（要点就是"讲清楚"的标准）
   *   from / fromName 这道题是从哪个玩法来的（交错挑题、回去补课都靠它）
   *   say  这几个词只要说到一个，就算讲到了这条（机器只听词，判断还是孩子自己）
   */
  var ITEMS = [
    {
      id: "place-ten", from: "place", fromName: "打包成十", title: "凑十法",
      ask: "算 8 + 5 的时候，为什么先把 8 补成 10？",
      keys: [
        { t: "从 5 里拿出 2 给 8", say: ["拿2", "借2", "分出2", "给8", "拆成2", "拿走2"] },
        { t: "8 和 2 凑成 10", say: ["凑成10", "凑十", "等于10", "正好10", "十"] },
        { t: "剩下的 3 再加到 10 上，得 13", say: ["剩下3", "还剩3", "10加3", "十三", "13"] }
      ],
      model: "5 可以拆成 2 和 3。先拿 2 给 8，8 + 2 = 10，十最好算；再把剩下的 3 加上去，10 + 3 = 13。所以 8 + 5 = 13。"
    },
    {
      id: "place-ten-unit", from: "place", fromName: "打包成十", title: "十是一个新单位",
      ask: "为什么数到十个一，就要装成新的一笼？",
      keys: [
        { t: "十个一就是十", say: ["十个一", "十个1", "就是十"] },
        { t: "十位上的 1 表示十个", say: ["十位", "表示十", "代表十"] },
        { t: "装满十就换一笼，个位只剩零到九", say: ["换一", "个位", "零到九", "0到9"] }
      ],
      model: "数是按“十”装的：十个一就是十，写在十位上。装满十就换一笼，个位只剩 0 到 9 —— 所以个位上永远不会出现 10。"
    },
    {
      id: "story-cmp", from: "story", fromName: "故事算术", title: "比多少还是合起来",
      ask: "一道题读完，怎么知道它是“合起来”还是“比多少”？",
      keys: [
        { t: "看有没有“多、少、相差”这类比较词", say: ["多", "少", "相差", "比"] },
        { t: "合起来的题会问“一共”", say: ["一共", "合起来", "总共", "全部"] },
        { t: "比多少问的是两个数之间的关系", say: ["两个数", "关系", "相差", "差"] }
      ],
      model: "先分这两类：把两堆东西放到一起，问“一共多少”“合起来多少”，是合起来，用加法；说“谁比谁多”“相差多少”，是比多少，用减法去比。"
    },
    {
      id: "story-two-step", from: "story", fromName: "故事算术", title: "变两次的题",
      ask: "怎么知道一道题要算两步？",
      keys: [
        { t: "题里有两件事先后发生（先…又…）", say: ["先", "又", "再", "两件"] },
        { t: "第一步的答案要拿去算第二次", say: ["第一步", "接着", "再用", "结果"] }
      ],
      model: "读到“先……又……”就是变两次：先算第一次变了多少，把结果记住；这个结果不是答案，它还要拿去算第二次。"
    },
    {
      id: "story-left", from: "story", fromName: "故事算术", title: "还剩多少",
      ask: "“还剩多少”为什么用减法？",
      keys: [
        { t: "东西被拿走了一部分", say: ["拿走", "用掉", "吃掉", "飞走", "少了"] },
        { t: "剩下的 = 原来 − 拿走的", say: ["原来", "减去", "减掉", "剩下的"] }
      ],
      model: "原来有一堆，拿走一部分，问还剩多少，就是“原来 − 拿走的 = 剩下的”。减去的就是被拿走的那部分。"
    },
    {
      id: "wp-order", from: "wordproblem", fromName: "读题三关", title: "读题的三步",
      ask: "拿到一道应用题，先看什么，再看什么？",
      keys: [
        { t: "先看这件事在变多、变少，还是比一比", say: ["变多", "变少", "比一比", "比"] },
        { t: "再看问句问的是哪个数", say: ["问句", "问的是", "求什么"] },
        { t: "最后才挑用哪两个数", say: ["两个数", "用哪", "挑数", "数字"] }
      ],
      model: "第一遍只看事情：变多、变少，还是比一比。第二遍只看问号：问的是一共、还剩，还是相差。第三遍才挑数字 —— 题目里常常多放一个用不上的数。"
    },
    {
      id: "wp-extra", from: "wordproblem", fromName: "读题三关", title: "用不上的那个数",
      ask: "题目里为什么常常有一个数是用不上的？",
      keys: [
        { t: "它只是背景信息", say: ["背景", "不用", "干扰", "多余", "没用"] },
        { t: "哪个数有用，要看问题问什么", say: ["问题", "问句", "需要", "问的"] }
      ],
      model: "真实的事情里信息总是很多。判断哪个数没用，要看问题问什么：问“还剩”，就只用原来的和拿走的，别的数再大也不进算式。"
    },
    {
      id: "wp-part", from: "wordproblem", fromName: "读题三关", title: "其中一部分",
      ask: "题目说“其中一部分是 4，另一部分是多少”，该怎么想？",
      keys: [
        { t: "总数 = 一部分 + 另一部分", say: ["总数", "一部分", "合起来", "一共"] },
        { t: "所以另一部分 = 总数 − 一部分", say: ["减去", "减掉", "另一部分", "减"] }
      ],
      model: "总数由两部分合起来。知道总数、也知道其中一部分，另一部分就是“总数 − 已知的那部分”。"
    },
    {
      id: "nl-jump", from: "numline", fromName: "数轴跳跃", title: "加往前、减往回",
      ask: "在数轴上，加 3 和减 3 分别往哪边走？为什么？",
      keys: [
        { t: "加是变大，往右走", say: ["往右", "右边", "往前", "变大"] },
        { t: "减是变小，往左走", say: ["往左", "左边", "往回", "变小"] },
        { t: "走 3 格就是变了 3", say: ["三格", "3格", "格", "跳"] }
      ],
      model: "数轴上越往右数越大。加是变大，所以往右走；减是变小，所以往左走。加 3 就走 3 格，减 3 就往回走 3 格。"
    },
    {
      id: "nl-diff", from: "numline", fromName: "数轴跳跃", title: "隔几格就是相差多少",
      ask: "两个数在数轴上隔了几格，是什么意思？",
      keys: [
        { t: "隔几格就是它们的差", say: ["差", "相差"] },
        { t: "从小的数走到大的数要走几步", say: ["小的走到大的", "走几步", "走到"] }
      ],
      model: "两个数在数轴上隔几格，就是从小的数走到大的数要走几步，这个步数就是它们的差。"
    },
    {
      id: "dt-check", from: "detective", fromName: "谁在说谎", title: "四把尺子查真假",
      ask: "判断一句话和文章对不上，你会去比哪几样东西？",
      keys: [
        { t: "比数字", say: ["数字", "数"] },
        { t: "比是谁做的这件事", say: ["谁做", "做这件事", "主语", "哪个人"] },
        { t: "比先后顺序", say: ["顺序", "先", "后"] },
        { t: "比意思有没有反", say: ["反", "意思"] }
      ],
      model: "常用的四把尺子：数字对不对、意思是不是反了、做这件事的人对不对、先后顺序有没有颠倒。四样一比，假的那句就露出来了。"
    },
    {
      id: "dt-slow", from: "detective", fromName: "谁在说谎", title: "不能凭感觉",
      ask: "为什么判断真假不能只凭“我觉得像”？",
      keys: [
        { t: "要回到原文那一行找依据", say: ["原文", "依据", "文章里", "那一行"] },
        { t: "假的句子常常只改一个词，读起来很顺", say: ["改", "一个词", "很顺", "熟悉"] }
      ],
      model: "假的句子常常只改了一个数字或一个反义词，读起来很顺口。只有回到原文那一行去对，才能确认它到底哪里不对。"
    },
    {
      id: "cm-words", from: "command", fromName: "指挥官", title: "句子里最重要的三个词",
      ask: "读一句指令时，你会先抓住哪几个词？",
      keys: [
        { t: "谁去做", say: ["谁", "哪只", "哪条"] },
        { t: "做什么", say: ["做什么", "动作", "往前走", "拿"] },
        { t: "几个 / 去哪里", say: ["几个", "几格", "哪里", "哪边"] }
      ],
      model: "先找“谁”，再找“做什么”，最后找“几个”或“哪里”。三个都抓住了，才动手点。"
    },
    {
      id: "eg-bigger", from: "eatgame", fromName: "大吃小", title: "一眼比大小",
      ask: "47 和 71，谁大？你怎么一眼看出来？",
      keys: [
        { t: "先看十位", say: ["十位", "几十"] },
        { t: "十位大的数就大", say: ["七比四大", "7比4", "十位大"] },
        { t: "十位一样才看个位", say: ["个位", "一样", "相同"] }
      ],
      model: "先比十位：71 的十位是 7，47 的十位是 4，7 比 4 大，所以 71 大。只有十位一样的时候，才去看个位。"
    },
    {
      id: "eg-more", from: "eatgame", fromName: "大吃小", title: "你比它多多少",
      ask: "题目问“你比它多多少”，为什么用减法？",
      keys: [
        { t: "问的是多出来的那部分", say: ["多出来", "剩下", "差"] },
        { t: "用大的数减小的数", say: ["大减小", "大的数减", "减去"] }
      ],
      model: "“多多少”问的是两个人的差：把大的数减掉和小的数一样多的那部分，剩下的就是多出来的。"
    },
    {
      id: "fw-chain", from: "foodweb", fromName: "食物链沙盘", title: "一环扣一环",
      ask: "如果草变少了，食草恐龙和食肉恐龙会跟着怎样？",
      keys: [
        { t: "食草的会吃不饱", say: ["吃不饱", "饿", "少"] },
        { t: "食草的少了，食肉的也没得吃", say: ["食肉", "没得吃", "跟着", "也少"] }
      ],
      model: "草少 → 食草恐龙吃不饱、数量下降 → 食肉恐龙的食物也变少，跟着下降。一环扣一环，所以叫食物链。"
    },
    {
      id: "fs-first", from: "fossil", fromName: "化石拼图", title: "先拼哪块骨头",
      ask: "拼一副骨架，你会先拼哪一块？为什么？",
      keys: [
        { t: "先找头骨定方向", say: ["头骨", "头", "脑袋"] },
        { t: "再顺着脊椎一节一节接", say: ["脊椎", "脊柱", "脊"] },
        { t: "四肢按左右对称找", say: ["对称", "左右", "一边"] }
      ],
      model: "先找最有特点的头骨定方向，再顺着脊椎一节一节接下去，最后按左右对称找四肢。这样不用拿着一根骨头到处乱试。"
    },
    {
      id: "mz-plan", from: "codemaze", fromName: "迷宫编程", title: "先想好再点开始",
      ask: "玩迷宫编程，为什么先把一整串指令排好再点开始？",
      keys: [
        { t: "指令是一口气跑完的", say: ["一口气", "一次", "跑完", "自动"] },
        { t: "中间撞墙就停住了", say: ["撞墙", "停下", "失败", "卡住"] },
        { t: "所以要提前把每一步算好", say: ["提前", "想好", "算好", "排好"] }
      ],
      model: "指令排好队一口气执行，中间撞墙就停住。所以要先在脑子里把整条路走一遍，再点开始 —— 这也是电脑做事的方式。"
    },
    {
      id: "ol-first", from: "olympic", fromName: "恐龙运动会", title: "猜之前先看什么",
      ask: "猜谁会赢之前，你会先看什么？",
      keys: [
        { t: "看它擅长什么", say: ["擅长", "长处", "特点", "厉害"] },
        { t: "看这个项目比的是不是它擅长的", say: ["项目", "比什么", "比的是"] }
      ],
      model: "先看每个选手擅长什么，再看这个项目比的是不是它擅长的。擅长的正好对上，赢面就大。"
    },
    {
      id: "ch-huiyi", from: "chars", fromName: "识字", title: "看字形猜意思",
      ask: "“休”这个字，为什么是一个人靠着树？",
      keys: [
        { t: "它是“人”和“木”合起来的", say: ["人和木", "人加木", "木"] },
        { t: "人靠着树，就是歇一歇", say: ["歇", "休息", "靠"] }
      ],
      model: "“休”是“人”和“木”合起来的会意字：一个人靠在树边歇着，就是休息。看字形就能猜出意思。"
    },
    {
      id: "ls-key", from: "listen", fromName: "听力练习", title: "听漏了怎么办",
      ask: "一句话没听清，你会怎么做？",
      keys: [
        { t: "再听一遍", say: ["再听", "重复", "一遍", "重听"] },
        { t: "先抓住关键的词", say: ["关键", "哪个字", "抓"] }
      ],
      model: "没听清就再听一遍，别硬猜。听的时候先抓关键词：说的是谁、做什么 —— 剩下的字听漏一点，也还能听懂。"
    },
    {
      id: "po-feel", from: "poem", fromName: "古诗", title: "诗里的心情",
      ask: "一首诗里，怎么看出诗人是高兴，还是想家？",
      keys: [
        { t: "看它写了什么景物", say: ["景", "月亮", "月", "花", "树", "风"] },
        { t: "看有没有“思、念、归”这类字", say: ["思", "念", "归", "家"] }
      ],
      model: "先看景物：月亮、孤雁、秋风常常和想家连在一起。再看字眼：“思”“念”“归”一出现，多半就是在想家。"
    },
    {
      id: "gen-estimate", from: "place", fromName: "数学", title: "估算还是算准",
      ask: "什么时候用估算，什么时候必须算准？",
      keys: [
        { t: "只想知道大概，就估算", say: ["大概", "差不多", "估"] },
        { t: "要付钱、要对答案，就得算准", say: ["付钱", "算准", "对答案", "准确"] }
      ],
      model: "只想知道“够不够”“差不多多少”，估算就够；要付钱、要对答案，必须算准 —— 估算省时间，算准才不亏。"
    },
    {
      id: "gen-mistake", from: "wordproblem", fromName: "学习习惯", title: "错题为什么值钱",
      ask: "为什么说错题比答对的题更值钱？",
      keys: [
        { t: "答对只说明已经会了", say: ["已经会了", "会了"] },
        { t: "错的地方正好告诉你哪里还没想通", say: ["哪里", "没想通", "没懂", "没学会"] }
      ],
      model: "答对只证明你会了；错的那道题正好指出你哪里还没想通。把那一点补上，才是真的进步。"
    }
  ];

  /* 内部引号用了中文双引号，写进模型答案时不影响显示；这里做一次转义兜底 */

  /* ---------- 存档 ---------- */
  function recAll() {
    var st = (S.state || (S.state = {}));
    if (!st.talk || typeof st.talk !== "object" || Array.isArray(st.talk)) st.talk = {};
    var t = st.talk;
    if (!t.rec || typeof t.rec !== "object" || Array.isArray(t.rec)) t.rec = {};
    if (typeof t.last !== "string") t.last = "";
    if (typeof t.day !== "string") t.day = "";
    if (!n(t.n) && t.n !== 0) t.n = 0;
    return t;
  }
  function recOf(id) {
    var t = recAll();
    var r = t.rec[id];
    if (!r || typeof r !== "object" || Array.isArray(r)) r = t.rec[id] = { n: 0, clear: 0, miss: [], said: "" };
    if (typeof r.n !== "number" || !isFinite(r.n)) r.n = 0;
    if (typeof r.clear !== "number") r.clear = 0;
    if (!Array.isArray(r.miss)) r.miss = [];
    if (typeof r.said !== "string") r.said = "";
    return r;
  }
  function clearedCount() {
    var t = recAll(), c = 0;
    ITEMS.forEach(function (it) { if (t.rec[it.id] && n(t.rec[it.id].clear) > 0) c += 1; });
    return c;
  }
  function triedCount() {
    var t = recAll(), c = 0;
    ITEMS.forEach(function (it) { if (t.rec[it.id] && n(t.rec[it.id].n) > 0) c += 1; });
    return c;
  }
  function backCount() {
    var t = recAll(), c = 0;
    ITEMS.forEach(function (it) {
      var r = t.rec[it.id];
      if (r && n(r.n) > 0 && !n(r.clear)) c += 1;
    });
    return c;
  }
  function todayCount() {
    var t = recAll();
    return t.day === todayStr() ? n(t.n) : 0;
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  /* ---------- 这道题练过没有（决定先挑哪些来讲） ---------- */
  function countTrue(m) {
    if (!m || typeof m !== "object") return 0;
    var c = 0;
    Object.keys(m).forEach(function (k) { if (m[k]) c += 1; });
    return c;
  }
  function touched(from) {
    var st = S.state || {};
    if (from === "chars") return (S.charMasteryCount ? S.charMasteryCount() : 0) > 0;
    if (from === "poem") return (S.poemCount ? S.poemCount() : 0) > 0 || countTrue(st.poemDone) > 0;
    if (from === "listen") return n((st.listen || {}).ok) > 0;
    if (from === "battle") return n((st.battles || {}).win) > 0;
    var r = st[from];
    if (!r || typeof r !== "object") return false;
    if (n(r.right) > 0 || n(r.total) > 0 || n(r.win) > 0) return true;
    if (countTrue(r.ok) > 0 || countTrue(r.done) > 0 || countTrue(r.cleared) > 0 || countTrue(r.grad) > 0) return true;
    return false;
  }
  function fromName(from) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].from === from) return ITEMS[i].fromName;
    return "";
  }

  /* ---------- 挑题：先补没讲清楚的，再挑最近练过的，交错着来 ---------- */
  function pick(rnd) {
    var r = typeof rnd === "function" ? rnd : Math.random;
    var t = recAll();
    var lastFrom = t.last || "";
    // ① 螺旋：上次没讲清楚的先回来补
    var back = ITEMS.filter(function (it) {
      var rec = t.rec[it.id];
      return rec && n(rec.n) > 0 && !n(rec.clear);
    });
    if (back.length) return back[0];
    // ② 交错：在练过的玩法里挑，尽量不跟上一次同一个玩法
    var fresh = ITEMS.filter(function (it) {
      var rec = t.rec[it.id];
      return !rec || n(rec.n) === 0;
    });
    var practiced = fresh.filter(function (it) { return touched(it.from); });
    var pool = practiced.length ? practiced : fresh;
    if (!pool.length) pool = ITEMS;
    var other = pool.filter(function (it) { return it.from !== lastFrom; });
    if (other.length) pool = other;
    return pool[Math.floor(r() * pool.length) % pool.length];
  }

  /* ---------- 讲到了没有：机器只听词，判断还是孩子 ---------- */
  function norm(s) {
    return String(s || "").replace(/[\s，。！？、,.!?\u3000“”‘’"'（）()《》…—－\-]/g, "");
  }
  function keyHit(key, text) {
    var t = norm(text);
    if (!t || !key) return false;
    var say = key.say || [];
    for (var i = 0; i < say.length; i++) {
      var w = norm(say[i]);
      if (w && t.indexOf(w) !== -1) return true;
    }
    return false;
  }
  function autoTicks(item, text) {
    return item.keys.map(function (k) { return keyHit(k, text); });
  }

  /* ---------- 挂到各玩法结算卡上的入口 ----------
   * 原则（第一性原理报告的建议）：不做全局「讲一遍」按钮，也不硬塞进快节奏的玩法中间；
   * 只在**一局结束**的那张卡上放一颗「可跳过」的按钮 —— 孩子想讲就讲，不讲就再来一轮。
   */
  function bestFor(from) {
    var pool = ITEMS.filter(function (it) { return it.from === from; });
    if (!pool.length) return null;
    var un = pool.filter(function (it) { var r = recOf(it.id); return !(n(r.clear) > 0); });
    return (un.length ? un : pool)[0];
  }
  function linkHTML(from) {
    var it = bestFor(from);
    if (!it) return "";
    var done = n(recOf(it.id).clear) > 0;
    return '<button class="btn ghost block tk-link" data-talk="' + from + '" style="margin-top:10px">' +
      (done ? "🎤 再讲一遍" : "🎤 讲一讲刚才这个") + " · " + esc(it.title) + "</button>";
  }
  function openFor(from) {
    var it = bestFor(from);
    if (!it) return false;
    startItem(it);
    live.from = from || "";
    render();
    return true;
  }

  /* ---------- 会话状态（只在内存里，重新渲染不丢孩子打的字） ---------- */
  var live = {
    id: "", phase: "ask", heard: "", typed: "", ticks: [], isVoice: false, voiceNote: "", from: ""
  };
  function current() {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === live.id) return ITEMS[i];
    return null;
  }
  function startItem(item) {
    live.id = item ? item.id : "";
    live.phase = "ask";
    live.heard = ""; live.typed = ""; live.isVoice = false; live.voiceNote = "";
    var it = current();
    live.ticks = it ? it.keys.map(function () { return false; }) : [];
  }
  function nextItem() {
    startItem(pick());
    render();
  }

  /* ---------- 界面 ---------- */
  function render() {
    var view = $("view");
    if (!view) return;
    if (!live.id) startItem(pick());
    var it = current();
    if (!it) return;
    var total = ITEMS.length;
    var cle = clearedCount();
    var backN = backCount();
    var said = live.typed || live.heard || "";
    var allOn = live.ticks.length && live.ticks.every(function (x) { return !!x; });
    var missing = it.keys.filter(function (k, i) { return !live.ticks[i]; });

    var html = '<div class="view">' +
      (live.from ? '<button class="btn ghost sm" id="tkBack">← 回刚才那关</button>' : "") +
      '<div class="card">' +
        "<h2 style=\"margin:0\">🎤 讲给我听</h2>" +
        '<div class="sub">讲得清楚，才是真的懂了</div>' +
        '<div class="tk-stats">' +
          '<span>已讲清楚 <b>' + cle + " / " + total + "</b> 个</span>" +
          '<span>今天讲了 <b>' + todayCount() + "</b> 个</span>" +
        "</div>" +
        (backN ? '<div class="tk-back">🔁 上次有 ' + backN + " 个还没讲清楚，这一轮先补它们</div>" : "") +
      "</div>" +

      '<div class="card tk-q">' +
        '<div class="tk-from">来自 · ' + esc(it.fromName) + "</div>" +
        '<div class="tk-title">' + esc(it.title) + "</div>" +
        '<div class="tk-ask">' + esc(it.ask) + "</div>" +
        '<div class="sub" style="font-size:11px;text-align:left;margin-top:6px">先在心里想一会儿，然后用你自己的话讲 —— 不用背，讲得像给同桌听就行。</div>' +
      "</div>";

    /* ---- 第一步：怎么讲 ---- */
    if (live.phase === "ask") {
      var canVoice = !!(window.Speech && window.Speech.supported && window.Speech.supported());
      html += '<div class="card">' +
        '<div class="tk-btns">' +
          (canVoice ? '<button class="btn red block" id="tkSay">🎤 我讲，你听</button>' : "") +
          '<button class="btn blue block" id="tkType">⌨️ 我打给你看</button>' +
          '<button class="btn ghost block" id="tkPeek">👀 我先看老师的讲法</button>' +
        "</div>" +
        (canVoice ? "" : '<div class="sub" style="font-size:11px;text-align:left;margin-top:6px">这台设备现在不能听写，用打字讲也一样算数。</div>') +
        (live.voiceNote ? '<div class="sub" style="font-size:11px;text-align:left;color:#ffd27a">' + esc(live.voiceNote) + "</div>" : "") +
      "</div>";
    }

    /* ---- 第二步：讲（打字） ---- */
    if (live.phase === "text") {
      html += '<div class="card">' +
        '<div class="sub" style="font-size:11px;text-align:left">用你自己的话写下来（写多少都行，写完点下面的按钮）</div>' +
        '<textarea id="tkArea" class="tk-area" rows="4" placeholder="我觉得……">' + esc(live.typed) + "</textarea>" +
        '<div class="tk-btns">' +
          '<button class="btn green block" id="tkSubmitText">讲完了</button>' +
          '<button class="btn ghost block" id="tkCancel">先不讲</button>' +
        "</div>" +
      "</div>";
    }

    /* ---- 第三步：对照要点（材料说话） ---- */
    if (live.phase === "judge") {
      html += '<div class="card">' +
        (live.heard ? '<div class="sub" style="font-size:11px;text-align:left">🎧 我听到你说：</div><div class="tk-heard">' + esc(live.heard) + "</div>" : "") +
        '<div class="sub" style="font-size:11px;text-align:left;margin-top:8px">你讲到下面这几句了吗？讲到就点亮它（讲漏了也别改，正好知道下次补哪儿）。</div>' +
        '<div class="tk-keys">' +
          it.keys.map(function (k, i) {
            return '<button class="tk-key' + (live.ticks[i] ? " is-on" : "") + '" data-key="' + i + '">' +
              (live.ticks[i] ? "✅ " : "⚪️ ") + esc(k.t) + "</button>";
          }).join("") +
        "</div>" +
        '<div class="tk-btns">' +
          '<button class="btn green block" id="tkJudge">就这样，看结果</button>' +
        "</div>" +
      "</div>";
    }

    /* ---- 结果 ---- */
    if (live.phase === "done") {
      html += '<div class="card">' +
        (allOn
          ? '<div class="tk-good">🎉 讲清楚了！这句话以后就是你的了。</div>'
          : '<div class="tk-bad">还差这几句，下次讲的时候补上就更好：</div><ul class="tk-miss">' +
            missing.map(function (k) { return "<li>" + esc(k.t) + "</li>"; }).join("") + "</ul>") +
        '<div class="tk-model-t">📗 老师的讲法（对照着听一遍）</div>' +
        '<div class="tk-model">' + esc(it.model) + "</div>" +
        '<button class="btn ghost sm" id="tkRead">🔊 听一遍</button>' +
      "</div>" +
      '<div class="card">' +
        '<div class="tk-btns">' +
          (allOn ? "" : '<button class="btn blue block" id="tkAgain">🔁 我再讲一次</button>') +
          '<button class="btn green block" id="tkNext">➡️ 换一个讲</button>' +
          '<button class="btn ghost block" id="tkGoBack">📚 回去补一补 · ' + esc(it.fromName) + "</button>" +
        "</div>" +
      "</div>";
    }

    html += "</div>";
    view.innerHTML = html;

    /* ---- 绑定 ---- */
    var back2 = view.querySelector("#tkBack");
    if (back2) back2.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var f2 = live.from;
      live.from = "";
      goPractice(f2);
    });
    var say = view.querySelector("#tkSay");
    if (say) say.addEventListener("click", onSay);
    var typeBtn = view.querySelector("#tkType");
    if (typeBtn) typeBtn.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      live.phase = "text";
      render();
    });
    var peek = view.querySelector("#tkPeek");
    if (peek) peek.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      /* 先看答案不算讲清楚 —— 但仍然给一次"对照"的机会 */
      live.ticks = it.keys.map(function () { return false; });
      live.phase = "done";
      live.voiceNote = "";
      render();
    });
    var area = view.querySelector("#tkArea");
    if (area) area.addEventListener("input", function () { live.typed = area.value; });
    var subText = view.querySelector("#tkSubmitText");
    if (subText) subText.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (!String(live.typed || "").trim()) {
        if (App) App.toast("先写一句也算讲过 —— 想到什么写什么");
        return;
      }
      live.isVoice = false;
      live.heard = "";
      live.ticks = autoTicks(it, live.typed);
      live.phase = "judge";
      render();
    });
    var cancel = view.querySelector("#tkCancel");
    if (cancel) cancel.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      live.phase = "ask";
      render();
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-key]"), function (b) {
      b.addEventListener("click", function () {
        if (window.SFX) SFX.click();
        var i = parseInt(b.getAttribute("data-key"), 10);
        if (!(i >= 0) || i >= live.ticks.length) return;
        live.ticks[i] = !live.ticks[i];
        render();
      });
    });
    var judge = view.querySelector("#tkJudge");
    if (judge) judge.addEventListener("click", function () { finish(it); });
    var read = view.querySelector("#tkRead");
    if (read) read.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.Speak && window.Speak.speak) {
        window.Speak.speak(it.model, { onFail: function () { if (App) App.toast("没有声音？检查静音开关或系统中文语音包。"); } });
      }
    });
    var again = view.querySelector("#tkAgain");
    if (again) again.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      var keep = it.id;
      startItem(it);
      live.id = keep;
      render();
    });
    var next = view.querySelector("#tkNext");
    if (next) next.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      nextItem();
    });
    var goBack = view.querySelector("#tkGoBack");
    if (goBack) goBack.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      goPractice(it.from);
    });
  }

  /* ---- 语音：说完这一句，把听到的话交给孩子对照 ---- */
  function onSay() {
    var it = current();
    if (!it) return;
    if (!window.Speech || !window.Speech.listenOnce) {
      live.voiceNote = "这台设备现在不能听写，用打字讲也一样算数。";
      render();
      return;
    }
    if (App && App.toast) App.toast("🎙 在听……说完停一下就好");
    var rec = recOf(it.id);
    var got = window.Speech.listenOnce({ timeout: 15000, lang: "zh-CN" });
    got.then(function (r) {
      r = r || {};
      if (!r.supported) {
        live.voiceNote = "这台设备现在不能听写，用打字讲也一样算数。";
        render();
        return;
      }
      if (r.error === "not-allowed" || r.error === "service-not-allowed") {
        live.voiceNote = "麦克风没有开：到 设置 → Safari → 麦克风 里允许一下，或者直接用打字讲。";
        render();
        return;
      }
      var text = String(r.text || "").trim();
      if (!text) {
        live.voiceNote = "这次没听清（可能是周围太吵），再说一次，或者用打字讲。";
        render();
        return;
      }
      live.heard = text;
      live.typed = "";
      live.isVoice = true;
      live.voiceNote = "";
      live.ticks = autoTicks(it, text);
      live.phase = "judge";
      rec.said = text.slice(0, 300);
      if (S.save) S.save();
      render();
    });
    if (got && typeof got.catch === "function") {
      got.catch(function () {
        live.voiceNote = "这次没听清，再说一次或者用打字讲。";
        render();
      });
    }
  }

  /* ---- 判：讲全了才算讲清楚 ---- */
  function finish(it) {
    if (!it) return;
    var t = recAll();
    var r = recOf(it.id);
    var said = String(live.typed || live.heard || "").slice(0, 300);
    var miss = [];
    it.keys.forEach(function (k, i) { if (!live.ticks[i]) miss.push(i); });
    var allOn = miss.length === 0;
    r.n = n(r.n) + 1;
    r.miss = miss;
    if (said) r.said = said;
    t.last = it.from;
    if (allOn && !n(r.clear)) {
      r.clear = 1;
      t.n = n(t.n) + 1;
      t.day = todayStr();
      if (S.addStars) S.addStars(1, "讲清楚：" + it.title);
    } else if (allOn) {
      /* 已经讲清楚过，再讲一遍不再发星 */
    }
    if (S.save) S.save();
    live.phase = "done";
    try {
      if (SFX) { if (allOn && SFX.win) SFX.win(); else if (SFX.click) SFX.click(); }
    } catch (e) {}
    if (App && App.toast) {
      App.toast(allOn ? "🎉 讲得真清楚 —— 这才是真的懂了" : "记下了：这几句下次补上");
    }
    render();
  }

  /* ---- 回去补一补：跳到对应的玩法 ---- */
  function goPractice(from) {
    var map = {
      place: function () { if (window.Place) window.Place.render(); },
      story: function () { if (window.StoryMath) window.StoryMath.render(); },
      numline: function () { if (window.NumLine) window.NumLine.render(); },
      wordproblem: function () { if (window.WordProblem) window.WordProblem.render(); },
      detective: function () { if (window.Detective) window.Detective.render(); },
      command: function () { if (window.Command) window.Command.render(); },
      eatgame: function () { if (window.EatGame) window.EatGame.list(); },
      foodweb: function () { if (window.FoodWeb) window.FoodWeb.render(); },
      fossil: function () { if (window.Fossil) window.Fossil.render(); },
      codemaze: function () { if (window.CodeMaze) window.CodeMaze.render(); },
      olympic: function () { if (window.Olympic) window.Olympic.render(); },
      chars: function () { if (App) App.go("academy"); },
      poem: function () { if (App) App.go("library"); },
      listen: function () { if (App) App.go("academy"); }
    };
    var fn = map[from];
    if (fn) { try { fn(); return; } catch (e) {} }
    if (App) App.go("home");
  }

  /* 一次委托：任何地方只要写 data-talk，就进讲台（模块不用各绑一遍） */
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      for (var i = 0; i < 6 && t && t.getAttribute; i++) {
        var k = t.getAttribute("data-talk");
        if (k) { openFor(k); return; }
        t = t.parentNode;
      }
    });
  }

  var API = {
    render: render, setApp: setApp, next: nextItem, goPractice: goPractice,
    linkHTML: linkHTML, openFor: openFor, bestFor: bestFor,
    /* 测试出口 */
    _items: ITEMS,
    _pick: pick,
    _rec: function () { return recAll(); },
    _recOf: recOf,
    _cleared: clearedCount,
    _tried: triedCount,
    _back: backCount,
    _touched: touched,
    _keyHit: keyHit,
    _autoTicks: autoTicks,
    _finish: finish,
    _live: function () { return live; },
    _start: function (id) {
      var found = null;
      ITEMS.forEach(function (it) { if (it.id === id) found = it; });
      startItem(found);
      return live.id;
    }
  };
  if (typeof window !== "undefined") window.Express = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(this);
