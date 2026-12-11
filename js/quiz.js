/* ===== 题目工厂：拼音之外，加入「识字 / 古诗 / 阅读理解」 =====
 * 统一返回结构（战斗/学院共用）：
 * { kind, key, prompt, show, speak, passage, opts:[{text, ok}], explain }
 * kind: char_pinyin | char_word | char_listen | poem_next | poem_author | poem_title | reading
 */
(function (root) {
  "use strict";
  var D = (typeof window !== "undefined" && window.DATA) ? window.DATA : {};

  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function uniqBy(arr, fn) {
    var seen = Object.create(null), out = [];
    arr.forEach(function (x) { var k = fn(x); if (!seen[k]) { seen[k] = 1; out.push(x); } });
    return out;
  }
  function optSet(correct, pool, n) {
    var texts = [correct];
    var tries = 0;
    while (texts.length < n && tries < 200) {
      tries++;
      var v = pick(pool);
      if (v !== correct && texts.indexOf(v) === -1) texts.push(v);
    }
    var opts = shuffle(texts.map(function (t) { return { text: t, ok: t === correct }; }));
    return opts;
  }

  function charsFor(grade, advance) {
    var g = grade || 1;
    var list = (D.CHARS || []).filter(function (c) { return c.g <= g + (advance ? 2 : 0); });
    if (!list.length) list = D.CHARS || [];
    return uniqBy(list, function (c) { return c.c; });
  }
  function readingsFor(grade, advance) {
    var g = grade || 1;
    var all = D.READINGS || [];
    var list = all.filter(function (r) { return r.grade <= g + (advance ? 2 : 0); });
    if (!list.length) list = all;
    return list;
  }

  function charPinyin(grade, advance) {
    var list = charsFor(grade, advance);
    if (list.length < 4) return null;
    var item = pick(list);
    var pool = list.map(function (c) { return c.p; });
    return {
      kind: "char_pinyin", key: "CP:" + item.c,
      prompt: "这个字读什么？", show: item.c, speak: item.c,
      opts: optSet(item.p, pool, 4),
      explain: item.c + " 读 " + item.p + "，可以组词「" + item.w + "」。"
    };
  }
  function charWord(grade, advance) {
    var list = charsFor(grade, advance);
    if (list.length < 4) return null;
    var item = pick(list);
    var pool = list.map(function (c) { return c.w; });
    return {
      kind: "char_word", key: "CW:" + item.c,
      prompt: "哪个词语里有「" + item.c + "」？", show: item.c, speak: item.c,
      opts: optSet(item.w, pool, 4),
      explain: "「" + item.w + "」里有「" + item.c + "」字。"
    };
  }
  function charListen(grade, advance) {
    var list = charsFor(grade, advance);
    if (list.length < 4) return null;
    var item = pick(list);
    var pool = list.map(function (c) { return c.c; });
    return {
      kind: "char_listen", key: "CL:" + item.c,
      prompt: "听一听，是哪个字？", show: "👂", speak: item.c,
      opts: optSet(item.c, pool, 4),
      explain: "「" + item.w + "」的「" + item.c + "」读 " + item.p + "。"
    };
  }

  function poemList(grade, advance) {
    var all = (D.poemsFor ? D.poemsFor(grade, advance) : (D.POEMS || []));
    return all.filter(function (p) { return p.lines && p.lines.length >= 2; });
  }
  function poemNext(grade, advance) {
    var poems = poemList(grade, advance);
    if (poems.length < 4) return null;
    var poem = pick(poems);
    var i = rnd(poem.lines.length - 1);
    var cur = poem.lines[i].t, next = poem.lines[i + 1].t;
    var pool = [];
    poems.forEach(function (p) {
      p.lines.forEach(function (l) { if (l.t !== next && l.t.length === next.length) pool.push(l.t); });
    });
    return {
      kind: "poem_next", key: "PN:" + poem.id + ":" + i,
      prompt: "「" + cur + "」的下一句是？", show: cur, speak: cur,
      opts: optSet(next, pool, 4),
      explain: "出自" + poem.dynasty + "·" + poem.author + "《" + poem.title + "》。"
    };
  }
  function poemAuthor(grade, advance) {
    var poems = poemList(grade, advance);
    if (poems.length < 4) return null;
    var poem = pick(poems);
    var authors = uniqBy(poems.map(function (p) { return p.author; }), function (x) { return x; });
    var pool = authors.filter(function (a) { return a !== poem.author; });
    return {
      kind: "poem_author", key: "PA:" + poem.id,
      prompt: "《" + poem.title + "》的作者是谁？", show: poem.lines[0].t, speak: poem.lines[0].t,
      opts: optSet(poem.author, pool, 4),
      explain: "《" + poem.title + "》是" + poem.dynasty + "代" + poem.author + "写的。"
    };
  }
  function poemTitle(grade, advance) {
    var poems = poemList(grade, advance);
    if (poems.length < 4) return null;
    var poem = pick(poems);
    var line = pick(poem.lines).t;
    var pool = uniqBy(poems.map(function (p) { return p.title; }), function (x) { return x; });
    return {
      kind: "poem_title", key: "PT:" + poem.id + ":" + line,
      prompt: "「" + line + "」出自哪首诗？", show: line, speak: line,
      opts: optSet(poem.title, pool, 4),
      explain: "这句出自" + poem.dynasty + "·" + poem.author + "《" + poem.title + "》。"
    };
  }
  function reading(grade, advance) {
    var rs = readingsFor(grade, advance);
    if (!rs.length) return null;
    var r = pick(rs);
    var q = pick(r.qs);
    return {
      kind: "reading", key: "R:" + r.id + ":" + q.q,
      title: r.title, prompt: q.q, show: "📖",
      passage: r.text, speak: null,
      opts: shuffle(q.opts.map(function (t) { return { text: t, ok: t === q.ans }; })),
      explain: q.exp
    };
  }

  /* 脑筋急转弯（趣味题）：从 RIDDLES 题库随机抽，答案/干扰项打乱 */
  function riddle(grade, advance) {
    var list = (window.RIDDLES && window.RIDDLES.list) || [];
    if (!list.length) return null;
    var it = list[rnd(list.length)];
    var opts = [{ text: it.ans, ok: true }];
    it.wrong.forEach(function (w) { opts.push({ text: w, ok: false }); });
    opts = shuffle(opts);
    return {
      kind: "quiz", key: "riddle:" + it.q,
      prompt: it.q, show: "🤔", speak: null, passage: null,
      opts: opts, explain: it.exp
    };
  }

  var GENERATORS = {
    char_pinyin: charPinyin, char_word: charWord, char_listen: charListen,
    poem_next: poemNext, poem_author: poemAuthor, poem_title: poemTitle,
    reading: reading, riddle: riddle
  };

  function make(kind, grade, advance) {
    var fn = GENERATORS[kind];
    if (!fn) return null;
    var q = fn(grade, advance);
    if (q && !q.explain) q.explain = "";
    return q;
  }
  /* 随机出一道（用于战斗/学院）：allow 控制题库范围 */
  function any(grade, advance, allow) {
    allow = allow || ["char_pinyin", "char_word", "char_listen", "poem_next", "poem_author", "poem_title", "reading"];
    var bag = allow.slice();
    while (bag.length) {
      var kind = bag.splice(rnd(bag.length), 1)[0];
      var q = make(kind, grade, advance);
      if (q) return q;
    }
    return null;
  }

  var API = {
    make: make, any: any, charPinyin: charPinyin, charWord: charWord, charListen: charListen,
    poemNext: poemNext, poemAuthor: poemAuthor, poemTitle: poemTitle, reading: reading, riddle: riddle,
    charsFor: charsFor, readingsFor: readingsFor
  };
  if (typeof window !== "undefined") { window.Quiz = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
