/* ===== 音频模块 =====
 * 全部音效由 WebAudio 合成，零外部音频资源；
 * 朗读使用系统内置语音（speechSynthesis，离线可用）。
 */
(function (root) {
  "use strict";
  var ctx = null;
  var sfxOn = true;

  function ac() {
    if (!ctx) {
      var AC = (typeof window !== "undefined") && (window.AudioContext || window.webkitAudioContext);
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") {
      /* v99：resume() 返回 Promise，失败（浏览器不让放声音）会变成未捕获的 Promise 拒绝，
         try/catch 兜不住。真机上见过 "InvalidStateError: Failed to start the audio device"。 */
      try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, when, glideTo) {
    var c = ac(); if (!c || !sfxOn) return;
    var t0 = c.currentTime + (when || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, when, filterFreq) {
    var c = ac(); if (!c || !sfxOn) return;
    var t0 = c.currentTime + (when || 0);
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource(); src.buffer = buf;
    var g = c.createGain(); g.gain.setValueAtTime(vol || 0.25, t0);
    var f = c.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = filterFreq || 1200;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0);
  }

  var SFX = {
    setEnabled: function (on) { sfxOn = !!on; },
    unlock: function () { ac(); },
    click:  function () { tone(660, 0.06, "square", 0.06); tone(990, 0.05, "square", 0.05, 0.05); },
    correct:function () { tone(523, 0.1, "triangle", 0.18); tone(659, 0.1, "triangle", 0.18, 0.09); tone(784, 0.16, "triangle", 0.18, 0.18); },
    wrong:  function () { tone(196, 0.16, "sawtooth", 0.12, 0, 130); tone(147, 0.2, "sawtooth", 0.1, 0.12, 98); },
    star:   function () { tone(880, 0.09, "sine", 0.14); tone(1174, 0.09, "sine", 0.14, 0.07); tone(1568, 0.14, "sine", 0.14, 0.14); },
    /* 五部位音映射：头=吼 / 身=闷响 / 尾=甩鞭 / 腿=跺脚 / 臂=利爪 */
    head:  function () { tone(120, 0.5, "sawtooth", 0.25, 0, 70); noise(0.4, 0.2, 0, 600); tone(90, 0.4, "square", 0.12, 0.06, 55); },
    body:  function () { tone(110, 0.22, "sine", 0.3, 0, 55); noise(0.12, 0.18, 0, 400); },
    tail:  function () { noise(0.14, 0.22, 0, 3000); tone(1800, 0.06, "sawtooth", 0.06, 0.02, 300); },
    legs:  function () { tone(85, 0.25, "sine", 0.32, 0, 45); noise(0.16, 0.2, 0, 300); },
    arms:  function () { tone(2400, 0.07, "square", 0.08); tone(1400, 0.09, "square", 0.07, 0.05, 500); },
    /* 战斗 */
    hit:    function () { noise(0.09, 0.3, 0, 2200); tone(160, 0.14, "square", 0.22, 0, 70); },
    crit:   function () { noise(0.14, 0.34, 0, 1800); tone(120, 0.2, "sawtooth", 0.3, 0, 50); tone(90, 0.28, "square", 0.2, 0.06, 45); },
    win:    function () { [523,659,784,1046].forEach(function (f, i) { tone(f, 0.18, "triangle", 0.2, i * 0.12); }); },
    lose:   function () { [392,330,262,196].forEach(function (f, i) { tone(f, 0.22, "sine", 0.18, i * 0.16); }); },
    gacha:  function () { [660,880,1100,1320,1760].forEach(function (f, i) { tone(f, 0.09, "triangle", 0.14, i * 0.07); }); noise(0.3, 0.1, 0.3, 5000); },
    hatch:  function () { tone(200, 0.3, "triangle", 0.2, 0, 400); noise(0.2, 0.2, 0.3, 1500); tone(880, 0.2, "sine", 0.16, 0.4); }
  };

  /* ---------- v154：离线语音包（阿里云 TTS 生成的 assets/voice/*.m4a） ----------
   * 优先用 HTMLAudioElement 播精确匹配的离线音频；查不到/播放被拒/加载失败/无网络
   * 自动回退到原系统 speechSynthesis。不改变 Speak.speak / stop / ok 的对外用法。 */
  var packMap = null, packRef = null;
  var audioEl = null, audioTok = 0, audioWatch = null;
  function normText(t) {
    return String(t == null ? "" : t).replace(/[\u3000\uFEFF]/g, " ").replace(/\s+/g, " ").trim();
  }
  function packObj() {
    return (typeof window !== "undefined" && window.VOICE_PACK && window.VOICE_PACK.files) ? window.VOICE_PACK : null;
  }
  function packCount() {
    var p = packObj();
    if (!p) return 0;
    if (typeof p.count === "number" && p.count > 0) return p.count;
    var n = 0, fs = p.files || {};
    for (var k in fs) if (Object.prototype.hasOwnProperty.call(fs, k)) n++;
    return n;
  }
  function packMapGet() {
    var p = packObj();
    if (!p) return null;
    if (packRef !== p || !packMap) {
      packMap = {};
      var fs = p.files || {};
      for (var k in fs) {
        if (!Object.prototype.hasOwnProperty.call(fs, k)) continue;
        var nk = normText(k);
        if (nk && !Object.prototype.hasOwnProperty.call(packMap, nk)) packMap[nk] = fs[k];
      }
      packRef = p;
    }
    return packMap;
  }
  function packLookup(text) {
    var p = packObj();
    if (!p) return null;
    var raw = String(text == null ? "" : text);
    if (Object.prototype.hasOwnProperty.call(p.files, raw)) return p.files[raw];
    var map = packMapGet();
    var key = normText(raw);
    if (map && Object.prototype.hasOwnProperty.call(map, key)) return map[key];
    return null;
  }
  function packUrl(file) {
    file = String(file || "");
    if (!file) return "";
    if (/^(?:https?:)?\/\//.test(file) || file.indexOf("assets/") === 0 || file.charAt(0) === "/") return file;
    return "assets/voice/" + file;
  }
  function audioCtor() {
    if (typeof window === "undefined" || !window.document) return null;
    if (typeof window.Audio === "function") return window.Audio;
    if (typeof Audio === "function") return Audio;
    return null;
  }
  function clearAudioWatch() {
    if (audioWatch != null) { try { clearTimeout(audioWatch); } catch (e) {} audioWatch = null; }
  }
  function stopAudio() {
    clearAudioWatch();
    if (!audioEl) return;
    var a = audioEl;
    audioEl = null;
    try {
      a.onended = null; a.onerror = null; a.onplaying = null; a.onloadedmetadata = null;
      a.pause();
      try { if (a.removeAttribute) a.removeAttribute("src"); } catch (e0) {}
      try { if (a.load) a.load(); } catch (e1) {}
    } catch (e2) {}
  }
  function cancelSystemSpeech() {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    try {
      var s = window.speechSynthesis;
      if (s.speaking || s.pending) s.cancel();
    } catch (e) {}
  }
  function speakPack(file, text, opts, ACtor) {
    stopAudio();
    cancelSystemSpeech();
    var tok = ++audioTok;
    var settled = false, fellBack = false;
    var src = packUrl(file);
    var a;
    try { a = new ACtor(src); } catch (e0) { return speakSystem(text, opts); }
    audioEl = a;
    var rate = (opts && typeof opts.rate === "number" && isFinite(opts.rate) && opts.rate > 0 && opts.rate <= 4) ? opts.rate : 1;
    try {
      a.preload = "auto";
      a.volume = 1;
      a.playbackRate = rate;
      if ("defaultPlaybackRate" in a) a.defaultPlaybackRate = rate;
    } catch (e1) {}
    function stopWatchdog() { clearAudioWatch(); }
    function fallback() {
      if (tok !== audioTok || fellBack) return;
      fellBack = true; settled = true;
      stopWatchdog();
      if (audioEl === a) stopAudio();
      speakSystem(text, opts);
    }
    audioWatch = setTimeout(function () {
      audioWatch = null;
      if (tok === audioTok && !settled) fallback();
    }, 4500);
    a.onplaying = function () { if (tok !== audioTok) return; settled = true; stopWatchdog(); };
    a.onended = function () {
      if (tok !== audioTok) return;
      settled = true; stopWatchdog();
      if (audioEl === a) audioEl = null;
    };
    a.onerror = function () { fallback(); };
    a.onloadedmetadata = function () { try { a.playbackRate = rate; } catch (e) {} };
    /* iOS 手势兼容：必须在同一次点击调用栈里立即 play()，不能先 await */
    var pr = null;
    try { pr = a.play(); } catch (e2) { fallback(); return true; }
    if (pr && typeof pr.then === "function") {
      pr.then(function () {
        if (tok === audioTok && !fellBack) { try { a.playbackRate = rate; } catch (e3) {} }
      }, function () { fallback(); });
    }
    return true;
  }

  /* v155：读题按片段顺序播——全部命中才用一个 HTMLAudioElement 逐段换 src 播；否则整体回退系统语音读完整句 */
  function speakPackParts(files, fallbackText, opts, ACtor) {
    stopAudio();
    cancelSystemSpeech();
    var tok = ++audioTok;
    var fellBack = false, idx = 0;
    var rate = (opts && typeof opts.rate === "number" && isFinite(opts.rate) && opts.rate > 0 && opts.rate <= 4) ? opts.rate : 1;
    var a;
    try { a = new ACtor(packUrl(files[0])); } catch (e0) { return speakSystem(fallbackText, opts); }
    audioEl = a;
    try {
      a.preload = "auto";
      a.volume = 1;
      a.playbackRate = rate;
      if ("defaultPlaybackRate" in a) a.defaultPlaybackRate = rate;
    } catch (e1) {}
    function fallback() {
      if (tok !== audioTok || fellBack) return;
      fellBack = true;
      clearAudioWatch();
      if (audioEl === a) stopAudio();
      else { try { a.onended = a.onerror = a.onplaying = a.onloadedmetadata = null; a.pause(); } catch (e) {} }
      speakSystem(fallbackText, opts);
    }
    function arm() {
      clearAudioWatch();
      audioWatch = setTimeout(function () {
        audioWatch = null;
        if (tok === audioTok && !fellBack) fallback();
      }, 4500);
    }
    function startPart(i) {
      if (tok !== audioTok || fellBack) return;
      try { a.src = packUrl(files[i]); } catch (e2) { fallback(); return; }
      try { a.playbackRate = rate; if ("defaultPlaybackRate" in a) a.defaultPlaybackRate = rate; } catch (e3) {}
      arm();
      var pr = null;
      try { pr = a.play(); } catch (e4) { fallback(); return; }
      if (pr && typeof pr.then === "function") {
        pr.then(function () {
          if (tok === audioTok && !fellBack) { try { a.playbackRate = rate; } catch (e5) {} }
        }, function () { fallback(); });
      }
    }
    a.onplaying = function () { if (tok !== audioTok || fellBack) return; clearAudioWatch(); };
    a.onended = function () {
      if (tok !== audioTok || fellBack) return;
      clearAudioWatch();
      idx++;
      if (idx < files.length) startPart(idx);
      else if (audioEl === a) audioEl = null;
    };
    a.onerror = function () { fallback(); };
    a.onloadedmetadata = function () { try { a.playbackRate = rate; } catch (e6) {} };
    startPart(0);
    return true;
  }
  function speakParts(parts, fallbackText, opts) {
    opts = opts || {};
    var arr = [];
    (parts || []).forEach(function (p) {
      if (p == null) return;
      var s = String(p);
      if (s.replace(/[\u3000\uFEFF]/g, " ").trim() === "") return;
      arr.push(s);
    });
    var fbStr = fallbackText == null ? "" : String(fallbackText);
    var fb = fbStr.replace(/[\u3000\uFEFF]/g, " ").trim() !== "" ? fbStr : arr.join("");
    audioTok++;
    stopAudio();
    if (!arr.length) return speakSystem(fb, opts);
    var files = [], allHit = true;
    for (var i = 0; i < arr.length; i++) {
      var f = packLookup(arr[i]);
      if (!f) { allHit = false; break; }
      files.push(f);
    }
    var ACtor = allHit ? audioCtor() : null;
    if (allHit && ACtor) {
      try { return speakPackParts(files, fb, opts, ACtor); } catch (e) {}
    }
    return speakSystem(fb, opts);
  }

  /* ---------- 系统语音朗读（TTS · iOS/安卓兼容增强） ----------
   * iOS Safari 的坑：
   * 1) 必须先由用户手势"预热"一次，否则静默；
   * 2) 紧接着 cancel() 再 speak() 会丢语音 → 只在真的在说时才 cancel；
   * 3) 需要显式挑中文语音；
   * 4) 静音开关打开时 speechSynthesis 无声 → 800ms 静音检测回调提示。
   */
  var PRIMED = false, ttsFailed = false;
  function pickZhVoice() {
    try {
      var vs = window.speechSynthesis.getVoices() || [];
      var zh = vs.filter(function (v) {
        return /zh[-_]?(CN|Hans)|Chinese|中文|普通话|Ting|Mei|Xiaoxiao|Yun|Hui/i.test((v.lang || "") + " " + (v.name || ""));
      });
      /* 亲和力优先：温暖的女声/童声更适合孩子，排在普通男声前面 */
      var warm = zh.filter(function (v) {
        return /Ting|Mei|Xiaoxiao|Yaoyao|Hanhan|Tingting|Female|女|小雨|晓晓|瑶瑶/i.test(v.name || "");
      });
      return warm[0] || zh[0] || null;
    } catch (e) { return null; }
  }
  function primeTTS() {
    if (PRIMED || typeof window === "undefined" || !window.speechSynthesis) return;
    try {
      var s = window.speechSynthesis;
      var u = new SpeechSynthesisUtterance("。");
      u.lang = "zh-CN"; u.volume = 0.01; u.rate = 1.6;
      s.speak(u);
      setTimeout(function () { try { s.cancel(); } catch (e) {} }, 120);
      PRIMED = true;
    } catch (e) {}
  }
  function speakSystem(text, opts) {
    opts = opts || {};
    if (typeof window === "undefined" || !window.speechSynthesis) {
      if (opts.onFail) opts.onFail();
      return false;
    }
    try {
      var s = window.speechSynthesis;
      if (!PRIMED) primeTTS();
      if (s.speaking || s.pending) { try { s.cancel(); } catch (e) {} }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      /* 儿童亲和：语速稍慢、音调略高更温暖，不机械 */
      u.rate = opts.rate || 0.85;
      u.pitch = opts.pitch || 1.12;
      u.volume = 1;
      var v = pickZhVoice();
      if (v) u.voice = v;
      try { var p2 = s.resume(); if (p2 && p2.catch) p2.catch(function () {}); } catch (e) {}
      u.onerror = function () { ttsFailed = true; if (opts.onFail) opts.onFail(); };
      s.speak(u);
      // 静音检测（静音开关 / 缺中文语音包 / 系统策略）
      setTimeout(function () {
        try {
          if (!s.speaking && !s.pending && !ttsFailed) {
            ttsFailed = true;
            if (opts.onFail) opts.onFail();
          }
        } catch (e) {}
      }, 900);
      return true;
    } catch (e) {
      ttsFailed = true;
      if (opts.onFail) opts.onFail();
      return false;
    }
  }
  function speak(text, opts) {
    opts = opts || {};
    /* 新播报开始：先停掉上一个离线音频（token 递增让旧回调/看门狗失效），系统语音在各自分支里处理 */
    audioTok++;
    stopAudio();
    var file = packLookup(text);
    var ACtor = file ? audioCtor() : null;
    if (file && ACtor) {
      try { return speakPack(file, text, opts, ACtor); } catch (e) { /* 任何异常都回退系统语音 */ }
    }
    return speakSystem(text, opts);
  }
  function stopSpeak() {
    audioTok++;
    stopAudio();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }
  function ttsOk() {
    return typeof window !== "undefined" && !!window.speechSynthesis;
  }
  function packInfo() {
    var p = packObj();
    return {
      available: !!p,
      count: packCount(),
      voice: (p && p.voice) || "",
      model: (p && p.model) || "",
      systemVoice: ttsOk(),
      audio: !!audioCtor()
    };
  }

  if (typeof window !== "undefined") {
    window.SFX = SFX;
    window.Speak = { speak: speak, speakParts: speakParts, stop: stopSpeak, ok: function () { return ttsOk() || packCount() > 0; }, prime: primeTTS, lastFailed: function () { return ttsFailed; }, packInfo: packInfo };
    // 首次触摸同时解锁 WebAudio 与语音合成（iOS 必需）
    document.addEventListener("pointerdown", function () { ac(); primeTTS(); }, { once: true, passive: true });
    document.addEventListener("touchstart", function () { ac(); primeTTS(); }, { once: true, passive: true });
    document.addEventListener("click", function () { primeTTS(); }, { once: true, passive: true });
    // 语音列表异步加载完成后预热一次
    try {
      if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
        window.speechSynthesis.addEventListener("voiceschanged", function () { try { pickZhVoice(); } catch (e) {} });
      }
    } catch (e) {}
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = { SFX: SFX, speak: speak, speakParts: speakParts, stop: stopSpeak, packInfo: packInfo }; }
})(this);
