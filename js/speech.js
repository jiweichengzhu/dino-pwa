/* ===== 语音识别 + 拼音判定 =====
 * 1) 拼音输入判定：孩子输入拼音（可带声调符号，也可用数字 1-4），判断拼写/声调是否正确；
 * 2) 朗读识别：使用浏览器内置 SpeechRecognition（iOS Safari 支持 webkitSpeechRecognition，可能需联网/麦克风权限），
 *    识别孩子读出的文字，与目标词语/诗句比对；设备不支持时返回 {supported:false}，由上层回退为诚实自评。
 */
(function (root) {
  "use strict";

  var TONE_MAP = {
    "ā":1,"á":2,"ǎ":3,"à":4,"ē":1,"é":2,"ě":3,"è":4,
    "ī":1,"í":2,"ǐ":3,"ì":4,"ō":1,"ó":2,"ǒ":3,"ò":4,
    "ū":1,"ú":2,"ǔ":3,"ù":4,"ǖ":1,"ǘ":2,"ǚ":3,"ǜ":4
  };
  var DIGIT_TONE = { "1":1, "2":2, "3":3, "4":4, "5":0, "0":0 };
  function stripTone(s) {
    return String(s || "").toLowerCase()
      .replace(/[āáǎà]/g, "a").replace(/[ēéěè]/g, "e").replace(/[īíǐì]/g, "i")
      .replace(/[ōóǒò]/g, "o").replace(/[ūúǔù]/g, "u").replace(/[ǖǘǚǜü]/g, "v");
  }
  function toneOf(s) {
    s = String(s || "");
    for (var i = 0; i < s.length; i++) if (TONE_MAP[s[i]]) return TONE_MAP[s[i]];
    return 0;
  }
  /* 解析孩子的拼音输入：支持 "bà" / "ba4" / "ba 4" / "ba" */
  function parsePinyinInput(input) {
    var raw = String(input || "").trim().toLowerCase();
    var tone = 0;
    var m = /([1-5])\s*$/.exec(raw);
    if (m) { tone = DIGIT_TONE[m[1]] || 0; raw = raw.slice(0, m.index); }
    var markTone = toneOf(raw);
    var bare = stripTone(raw).replace(/[^a-zv]/g, "");
    bare = bare.replace(/v/g, "ü");
    if (!tone) tone = markTone;
    return { bare: bare, tone: tone };
  }
  /* 判断拼音输入是否正确：
   * - 基础：去掉声调后拼写一致（大小写/空格不敏感）
   * - 声调：孩子写了声调（符号或数字）时才核对；没写声调视为「拼写正确，声调待练」
   */
  function checkPinyin(expected, input) {
    var expBare = stripTone(expected).replace(/[^a-zv]/g, "").replace(/v/g, "ü");
    var expTone = toneOf(expected);
    var got = parsePinyinInput(input);
    var spellingOk = got.bare === expBare;
    var toneGiven = got.tone > 0;
    var toneOk = toneGiven ? got.tone === expTone : null;
    var ok = spellingOk && (toneOk !== false);
    return {
      ok: ok, spellingOk: spellingOk, toneOk: toneOk, toneGiven: toneGiven,
      expected: expected, expectedBare: expBare, expectedTone: expTone,
      gotBare: got.bare, gotTone: got.tone,
      tip: !spellingOk ? "拼写不对：正确是 " + expBare : (toneOk === false ? "拼写对啦，声调应该是第 " + expTone + " 声" : "完全正确！")
    };
  }

  /* ---------- 朗读识别 ---------- */
  function recognitionCtor() {
    return (typeof window !== "undefined") && (window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  function supported() { return !!recognitionCtor(); }

  function listenOnce(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var Ctor = recognitionCtor();
      if (!Ctor) { resolve({ supported: false, text: "", error: "unsupported" }); return; }
      var rec;
      try { rec = new Ctor(); } catch (e) { resolve({ supported: false, text: "", error: "init" }); return; }
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        try { rec.stop(); } catch (e) {}
        resolve({ supported: true, text: "", error: "timeout" });
      }, opts.timeout || 9000);
      rec.lang = opts.lang || "zh-CN";
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.continuous = false;
      rec.onresult = function (ev) {
        if (done) return;
        done = true; clearTimeout(timer);
        var texts = [];
        try {
          for (var i = 0; i < ev.results.length; i++) {
            for (var j = 0; j < ev.results[i].length; j++) texts.push(ev.results[i][j].transcript || "");
          }
        } catch (e) {}
        resolve({ supported: true, text: (texts[0] || "").replace(/[\s，。！？、,.!?]/g, ""), alternatives: texts });
      };
      rec.onerror = function (ev) {
        if (done) return;
        done = true; clearTimeout(timer);
        resolve({ supported: true, text: "", error: (ev && ev.error) || "error" });
      };
      rec.onend = function () {
        if (done) return;
        done = true; clearTimeout(timer);
        resolve({ supported: true, text: "", error: "no-speech" });
      };
      try { rec.start(); } catch (e) {
        done = true; clearTimeout(timer);
        resolve({ supported: true, text: "", error: "start" });
      }
    });
  }

  /* 朗读结果比对：目标文字 vs 识别文字（字符级重合率） */
  function matchText(expected, heard) {
    var exp = String(expected || "").replace(/[\s，。！？、,.!?\u3000]/g, "");
    var got = String(heard || "").replace(/[\s，。！？、,.!?\u3000]/g, "");
    if (!exp || !got) return { score: 0, ok: false, expected: exp, heard: got };
    var expChars = Array.from(exp), gotChars = Array.from(got);
    var used = {}, hit = 0;
    expChars.forEach(function (ch) {
      for (var i = 0; i < gotChars.length; i++) {
        if (!used[i] && gotChars[i] === ch) { used[i] = 1; hit++; break; }
      }
    });
    var score = hit / Math.max(expChars.length, 1);
    // 识别文本可能包含整句拓展，若目标整串包含在识别结果中则满分
    if (got.indexOf(exp) !== -1) score = 1;
    return { score: Math.round(score * 100), ok: score >= 0.6, expected: exp, heard: got };
  }

  var API = {
    supported: supported,
    listenOnce: listenOnce,
    checkPinyin: checkPinyin,
    parsePinyinInput: parsePinyinInput,
    matchText: matchText,
    stripTone: stripTone,
    toneOf: toneOf
  };
  if (typeof window !== "undefined") { window.Speech = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
