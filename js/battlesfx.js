/* ===== 战斗音效 & 特效（纯 WebAudio 合成，离线可用、无外部素材） =====
 * 吼叫、咬击、爪击、尾扫、踩踏、冲撞、风刃、必杀爆炸等
 * 说明：用振荡器 + 噪声合成，不依赖任何网络音频素材；点击屏幕后首次发声。
 */
(function (root) {
  "use strict";
  var ctx = null;
  function AC() {
    try {
      if (!ctx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
      return ctx;
    } catch (e) { return null; }
  }
  function now() { var c = AC(); return c ? c.currentTime : 0; }
  function noise(dur) {
    var c = AC(); if (!c) return null;
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    return src;
  }
  function env(gain, t0, a, peak, d, end) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    if (end) gain.gain.setValueAtTime(0.0001, t0 + a + d);
  }
  function blastNoise(t0, dur, filterType, freq, peak) {
    var c = AC(); if (!c) return;
    var src = noise(dur); if (!src) return;
    var f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = 0.8;
    var g = c.createGain();
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
    env(g, t0, 0.01, peak, dur * 0.9);
  }
  function tone(t0, type, f0, f1, dur, peak) {
    var c = AC(); if (!c) return;
    var o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    var g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
    env(g, t0, 0.01, peak, dur);
  }

  /* 恐龙吼叫：低沉颤音 + 吼声噪声，不同体型不同音高 */
  function roar(kind) {
    var c = AC(); if (!c) return;
    var t = c.currentTime;
    var base = kind === "ult" ? 58 : (kind === "small" ? 150 : 95);
    var dur = kind === "ult" ? 1.35 : 0.75;
    tone(t, "sawtooth", base, base * 0.72, dur, kind === "ult" ? 0.22 : 0.13);
    tone(t + 0.02, "square", base * 1.5, base * 1.05, dur * 0.8, 0.05);
    // 颤音
    var lfo = c.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 17;
    var lg = c.createGain(); lg.gain.value = kind === "ult" ? 14 : 9;
    var o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = base * 1.02;
    var g = c.createGain();
    lfo.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(c.destination);
    o.start(t + 0.01); lfo.start(t + 0.01); o.stop(t + dur); lfo.stop(t + dur);
    env(g, t + 0.01, 0.03, kind === "ult" ? 0.16 : 0.09, dur * 0.9);
    blastNoise(t, dur, "bandpass", kind === "ult" ? 520 : 380, kind === "ult" ? 0.24 : 0.12);
  }
  function bite() { var t = now(); blastNoise(t, 0.14, "highpass", 1800, 0.22); tone(t, "square", 220, 90, 0.1, 0.1); }
  function claw() {
    var t = now();
    blastNoise(t, 0.1, "highpass", 2600, 0.2);
    blastNoise(t + 0.09, 0.1, "highpass", 3200, 0.16);
  }
  function tail() { var t = now(); var c = AC(); if (!c) return; blastNoise(t, 0.28, "lowpass", 400, 0.28); tone(t, "triangle", 130, 60, 0.26, 0.16); }
  function stomp() { var t = now(); tone(t, "sine", 90, 38, 0.32, 0.3); blastNoise(t, 0.24, "lowpass", 260, 0.3); }
  function charge() { var t = now(); tone(t, "sawtooth", 110, 380, 0.32, 0.12); blastNoise(t, 0.3, "bandpass", 800, 0.16); }
  function wave() { var t = now(); tone(t, "sine", 320, 900, 0.4, 0.12); blastNoise(t, 0.34, "highpass", 1200, 0.1); }
  function hit() { var t = now(); tone(t, "square", 180, 80, 0.12, 0.12); blastNoise(t, 0.1, "highpass", 900, 0.16); }
  function head() { var t = now(); tone(t, "sine", 120, 60, 0.22, 0.22); blastNoise(t, 0.16, "lowpass", 320, 0.2); }
  function ultimate() {
    var c = AC(); if (!c) return;
    var t = c.currentTime;
    tone(t, "sawtooth", 90, 520, 0.9, 0.2);
    tone(t + 0.35, "square", 400, 120, 0.8, 0.16);
    blastNoise(t + 0.2, 1.0, "lowpass", 700, 0.4);
    blastNoise(t + 0.4, 0.7, "highpass", 4200, 0.28);
    tone(t + 0.4, "sine", 60, 30, 0.9, 0.4);
    roar("ult");
  }
  function pickup() { var t = now(); tone(t, "sine", 660, 660, 0.1, 0.12); tone(t + 0.09, "sine", 990, 990, 0.16, 0.12); }
  function win() { var t = now(); [523, 659, 784, 1046].forEach(function (f, i) { tone(t + i * 0.12, "triangle", f, f, 0.22, 0.12); }); }
  function lose() { var t = now(); tone(t, "triangle", 330, 180, 0.5, 0.12); }

  function play(type) {
    try {
      if (type === "bite") bite();
      else if (type === "claw") claw();
      else if (type === "tail" || type === "sweep") tail();
      else if (type === "stomp") stomp();
      else if (type === "charge") charge();
      else if (type === "wave" || type === "wing") wave();
      else if (type === "head") head();
      else if (type === "hit") hit();
      else if (type === "ult") ultimate();
      else if (type === "pickup") pickup();
      else if (type === "roar") roar("big");
      else if (type === "roar-small") roar("small");
      else if (type === "win") win();
      else if (type === "lose") lose();
    } catch (e) {}
  }

  /* 特效元素：在舞台指定位置生成一次性动画元素，自动移除 */
  function spawnFx(stage, cls, xPct, yPct, ms) {
    if (!stage || !document.createElement) return null;
    try {
      var el = document.createElement("div");
      el.className = "fx-burst " + cls;
      el.style.left = (xPct == null ? 60 : xPct) + "%";
      el.style.top = (yPct == null ? 50 : yPct) + "%";
      stage.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 900);
      return el;
    } catch (e) { return null; }
  }
  function floatText(stage, text, cls, xPct, yPct) {
    if (!stage || !document.createElement) return;
    try {
      var el = document.createElement("div");
      el.className = "fx-float " + (cls || "");
      el.textContent = text;
      el.style.left = (xPct == null ? 60 : xPct) + "%";
      el.style.top = (yPct == null ? 45 : yPct) + "%";
      stage.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1000);
    } catch (e) {}
  }
  function shake(stage) {
    if (!stage) return;
    try {
      stage.classList.remove("fx-shake");
      void stage.offsetWidth;
      stage.classList.add("fx-shake");
      setTimeout(function () { stage.classList.remove("fx-shake"); }, 420);
    } catch (e) {}
  }
  function flash(stage) {
    if (!stage) return;
    try {
      stage.classList.remove("fx-flash");
      void stage.offsetWidth;
      stage.classList.add("fx-flash");
      setTimeout(function () { stage.classList.remove("fx-flash"); }, 520);
    } catch (e) {}
  }


  /* 元素色调光效（按攻击方式换颜色） */
  function toneFx(stage, color, isUlt) {
    if (!stage || !document.createElement) return;
    try {
      var el = document.createElement("div");
      el.className = "fx-tone" + (isUlt ? " ult" : "");
      el.style.left = "66%";
      el.style.top = "46%";
      el.style.background = "radial-gradient(circle, " + color + " 0%, transparent 70%)";
      stage.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, isUlt ? 1000 : 600);
    } catch (e) {}
  }

  var API = {
    unlock: function () { AC(); },
    roar: roar, play: play, spawnFx: spawnFx, floatText: floatText, shake: shake, flash: flash, toneFx: toneFx,
    isAvailable: function () { return !!AC(); }
  };
  if (typeof window !== "undefined") { window.FX = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
