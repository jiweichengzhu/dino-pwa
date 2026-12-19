/* ===== 学院：拼音拼读 · 听力闯关 · 数学乐园 =====
 * 学习是核心；学习判定通过 → Judge.grantPass（唯一发奖入口）。
 * 拼读练习 = 孩子读 → 听标准音对比 → 诚实自评（家长可陪伴核对）
 * 听力闯关 = 客观判定（听词语选拼音，离线可判）
 * 数学乐园 = 客观判定（算对才发奖，20 以内 → 100 以内进阶）
 */
(function (root) {
  "use strict";
  var D = window.DATA, S = window.Store, J = window.Judge, SFX = window.SFX,
      Speak = window.Speak, Dino = window.Dino, App = null;

  function setApp(a) { App = a; }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* v176b：功能图标统一用 UI.icon 圆润 SVG（插画/奖励 emoji 保留） */
  function ic(name, fb) {
    try { if (window.UI && typeof window.UI.icon === "function") return window.UI.icon(name); } catch (e) {}
    return fb || "";
  }

  /* ---------- 主面板 ---------- */
  function render() {
    var st = S.state;
    var mastered = S.masteryCount();
    var total = D.SYLLABLES.length;
    var pct = Math.min(100, Math.round(mastered / total * 100));
    var lvl = st.mathLevel;
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<div class="card">' +
        '<h2>' + ic("book", "📖") + ' 学习学院</h2>' +
        '<div class="sub">一年级 · 每学会一样，恐龙就变强一点（当前：' + esc(D.stageName(S.getActive().stage)) + '）</div>' +
        '<div class="bar-label"><span>已掌握音节</span><b>' + mastered + ' / ' + total + '</b></div>' +
        '<div class="bar green"><i style="width:' + pct + '%"></i></div>' +
        '<div class="sub acad-stats" style="margin-top:6px"><span class="acad-stat">' + ic("ear", "👂") + ' 听力 <b>' + st.listen.ok + '</b></span><span class="acad-stat">' + ic("numbers", "🔢") + ' 数学 <b>' + st.math.ok + '</b></span><span class="acad-stat">' + ic("pencil", "✏") + ' 识字 <b>' + S.charMasteryCount() + '</b></span><span class="acad-stat">' + ic("book", "📖") + ' 阅读 <b>' + S.readingCount() + '</b></span><span class="acad-stat">今日进步 <b>' + st.today.ok + '</b> 次</span></div>' +
      '</div>' +
      '<div class="section-title">今天学什么？</div>' +
      '<div class="academy-grid">' +
        modeCard("speaker", "拼读练习", "看拼音大声读", "btnRead", "已掌握 " + mastered + "/" + total) +
        modeCard("ear", "听力闯关", "听音选拼音", "btnListen", "答对 " + st.listen.ok + " 次") +
        modeCard("character", "识字乐园", "看字认拼音", "btnChar", "已认 " + S.charMasteryCount() + " 字") +
        modeCard("numbers", "数学乐园", lvl === 1 ? "20 以内加减" : "100 以内加减", "btnMath", (lvl === 1 ? "20 以内" : "100 以内") + " · 答对 " + st.math.ok + " 次") +
        modeCard("keyboard", "拼音输入", "自己拼写并判定", "btnSpell", "自己拼写") +
        modeCard("mic", "朗读判定", "读出来，AI 听", "btnSpeakCheck", "读出来听") +
      "</div>" +
      '<button class="btn purple block" id="btnReadBook" style="margin-top:10px"><span class="ui-btn-ico">' + ic("book", "📖") + '</span> 阅读闯关<br><small style="font-weight:600;opacity:.8">读短文，回答问题，练阅读与思考</small></button>' +
      '<div id="acadLibSlot"></div>' +
            '</div>';
    view.querySelector("#btnRead").addEventListener("click", readStart);
    view.querySelector("#btnListen").addEventListener("click", listenStart);
    view.querySelector("#btnChar").addEventListener("click", charStart);
    view.querySelector("#btnMath").addEventListener("click", mathStart);
    view.querySelector("#btnReadBook").addEventListener("click", readingStart);
    view.querySelector("#btnSpell").addEventListener("click", spellStart);
    view.querySelector("#btnSpeakCheck").addEventListener("click", speakCheckStart);
    mountLibraryCard(view);
  }
  function modeCard(ico, name, desc, id, meta) {
    return '<div class="mode-card" id="' + id + '" role="button" tabindex="0"><div class="mi" aria-hidden="true">' + ic(ico, "") + "</div><b>" + esc(name) + "</b><span>" + esc(desc) + "</span>" +
      (meta ? '<span class="mc-meta">' + esc(meta) + "</span>" : "") + '<span class="mc-go">去练习 ›</span></div>';
  }

  /* ---------- 拼读练习 ---------- */
  var readQ = null;
  function readStart() {
    var st = S.state;
    // 优先挑没掌握过的音节
    var idxs = D.SYLLABLES.map(function (_, i) { return i; });
    idxs.sort(function (a, b) {
      var ma = (st.mastery[D.SYLLABLES[a].s] || 0) + (Math.random() * 0.5);
      var mb = (st.mastery[D.SYLLABLES[b].s] || 0) + (Math.random() * 0.5);
      return ma - mb;
    });
    readQ = { idx: idxs[0], streak: 0 };
    readView();
  }
  function readView() {
    var syl = D.SYLLABLES[readQ.idx];
    var sp = D.splitSyl(syl.s);
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="readBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">先自己拼一拼，再大声读出来！</div>' +
        '<div class="syl-big tone' + syl.t + '">' + esc(syl.s) + "</div>" +
        '<div style="margin:10px 0">' +
          (sp.initial ? '<span class="chip ini">声母 ' + esc(sp.initial) + "</span> " : "") +
          '<span class="chip fin">韵母 ' + esc(syl.f) + "</span>" +
          '<span class="chip" style="background:#2b2108;color:#ffc94d;border-color:#6b5320">' + (syl.t ? "第" + syl.t + "声" : "轻声") + "</span>" +
        "</div>" +
        '<div class="char-big">' + esc(syl.c) + '</div><div class="word-big">' + esc(syl.w) + "</div>" +
        (readQ.streak >= 3 ? '<div class="sub" style="margin-top:8px;color:var(--gold)">🔥 连续读对 ' + readQ.streak + " 个！</div>" : "") +
      "</div>" +
      '<div class="btn-row">' +
        '<button class="btn blue" id="readSay">' + ic("speaker", "🔊") + ' 听标准音</button>' +
        '<button class="btn ghost" id="readNext">换一个</button>' +
      "</div>" +
      '<div class="btn-row" style="margin-top:10px">' +
        '<button class="btn green" id="readOk">' + ic("check", "✅") + ' 我读对了！</button>' +
        '<button class="btn ghost" id="readNo">' + ic("eye", "🙈") + ' 还不太会</button>' +
      "</div>" +
      '<div class="sub" style="text-align:center;margin-top:12px">读对 +1 ⭐ · 由孩子诚实自评，家长可在旁核对</div>' +
      "</div>";
    view.querySelector("#readBack").addEventListener("click", render);
    view.querySelector("#readSay").addEventListener("click", function () {
      SFX.click();
      Speak.speak(syl.w + "。" + syl.c + "，" + syl.w + "。", {
        onFail: function () { App.toast("没有听到声音？请检查手机静音开关或系统中文语音包"); }
      });
    });
    view.querySelector("#readNext").addEventListener("click", function () {
      SFX.click();
      readQ.idx = D.rnd(0, D.SYLLABLES.length - 1);
      readView();
    });
    view.querySelector("#readOk").addEventListener("click", function () {
      J.grantPass(1, 3, "拼读练习·读对「" + syl.s + "」");
      S.bumpMastery(syl.s);
      S.recordAnswer("pinyin", true);
      S.addGrowth("大声读对了「" + syl.w + "」", "🗣️");
      SFX.correct();
      App.floatXP("+3 XP");
      readQ.streak++;
      App.starBurst();
      App.toast("太棒了！+" + 1 + " ⭐");
      readQ.idx = D.rnd(0, D.SYLLABLES.length - 1);
      readView();
    });
    view.querySelector("#readNo").addEventListener("click", function () {
      SFX.click();
      App.toast("没关系，点「听标准音」再听一遍，多读几次就会啦！");
      Speak.speak(syl.w + "。" + syl.c);
    });
  }

  /* ---------- 听力闯关 ---------- */
  var lis = null;
  function listenStart() {
    lis = { round: 0, ok: 0, idx: D.rnd(0, D.SYLLABLES.length - 1), busy: false };
    listenView();
  }
  function listenView() {
    var syl = D.SYLLABLES[lis.idx];
    var opts = D.makeOptions(lis.idx, 4);
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="lisBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">第 ' + (lis.round + 1) + " / 10 题 · 听词语，选拼音</div>" +
        '<button class="btn blue" id="lisSay" style="font-size:22px;padding:14px 26px">' + ic("speaker", "🔊") + ' 听一听</button>' +
        '<div class="sub" style="margin-top:10px">例字提示：<b style="font-size:26px;color:var(--gold)">' + esc(syl.c) + "</b></div>" +
      "</div>" +
      '<div class="opt-grid">' +
        opts.map(function (i) {
          return '<button class="opt" data-i="' + i + '">' + esc(D.SYLLABLES[i].s) + "</button>";
        }).join("") +
      "</div>" +
      "</div>";
    view.querySelector("#lisBack").addEventListener("click", render);
    view.querySelector("#lisSay").addEventListener("click", function () {
      SFX.click();
      Speak.speak(syl.w + "。" + syl.w, {
        onFail: function () { App.toast("没有听到声音？请检查手机静音开关或系统中文语音包"); }
      });
    });
    view.querySelectorAll(".opt").forEach(function (b) {
      b.addEventListener("click", function () {
        if (lis.busy) return;
        lis.busy = true;
        var pick = parseInt(b.getAttribute("data-i"), 10);
        var right = pick === lis.idx;
        if (right) {
          b.classList.add("right");
          SFX.correct();
          S.recordListen(true);
          S.recordAnswer("pinyin", true);
          S.addGrowth("听对了「" + syl.s + "」", "👂");
          J.grantPass(1, 2, "听力闯关·选对「" + syl.s + "」");
          App.floatXP("+2 XP");
          App.starBurst();
          lis.ok++;
          setTimeout(function () { nextListen(); }, 700);
        } else {
          b.classList.add("wrong");
          SFX.wrong();
          S.recordListen(false);
          S.recordAnswer("pinyin", false);
          view.querySelector('.opt[data-i="' + lis.idx + '"]').classList.add("right");
          App.toast("正确是 " + syl.s + "，听一听再试试下一题～");
          setTimeout(function () { nextListen(); }, 1300);
        }
      });
    });
  }
  function nextListen() {
    if (lis.round + 1 >= 10) {
      var view = document.getElementById("view");
      view.innerHTML =
        '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>" + ic("ear", "👂") + " 本轮完成！</h2>" +
          '<div class="char-big">' + lis.ok + " / 10</div>" +
          '<div class="sub">听得越认真，耳朵越厉害！</div>' +
          (lis.ok >= 8 ? '<div class="sub" style="color:var(--gold)">🎉 太厉害了，继续加油！</div>' : "") +
        "</div>" +
        '<button class="btn block" id="lisAgain">再来一轮</button>' +
        '<button class="btn ghost block" id="lisDone" style="margin-top:10px">回学院</button>' +
        "</div>";
      view.querySelector("#lisAgain").addEventListener("click", listenStart);
      view.querySelector("#lisDone").addEventListener("click", render);
      return;
    }
    lis.round++;
    lis.idx = D.rnd(0, D.SYLLABLES.length - 1);
    listenView();
  }

  /* ---------- 数学乐园 ---------- */
  var mat = null;
  function mathStart() {
    mat = { round: 0, ok: 0, input: "", busy: false };
    mathView();
  }
  function mathView() {
    var st = S.state;
    var prob = D.makeMath(st.mathLevel, false);
    mat.ans = prob.ans;
    mat.q = prob.q;
    mat.input = "";
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="matBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">第 ' + (mat.round + 1) + " / 10 题 · " + (st.mathLevel === 1 ? "20 以内" : "100 以内") + "</div>" +
        '<div style="font-size:44px;font-weight:900;letter-spacing:2px;margin:12px 0">' +
          prob.a + ' <span style="color:var(--gold)">' + prob.op + "</span> " + prob.b + " = <span id=\"matAns\" style=\"color:var(--gold)\">?</span>" +
        "</div>" +
      "</div>" +
      '<div class="numpad">' +
        [1,2,3,4,5,6,7,8,9,"⌫",0,"OK"].map(function (k) {
          return '<button class="btn ' + (k === "OK" ? "green" : "ghost") + '" data-k="' + k + '">' + k + "</button>";
        }).join("") +
      "</div>" +
      '<div class="sub" style="text-align:center;margin-top:12px">算对 +1 ⭐ · 数学是拼音之后的第二学科</div>' +
      "</div>";
    view.querySelector("#matBack").addEventListener("click", render);
    view.querySelectorAll(".numpad .btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-k");
        if (k === "OK") {
          if (mat.busy || mat.input === "") return;
          mat.busy = true;
          var val = parseInt(mat.input, 10);
          var ok = val === mat.ans;
          var ansEl = view.querySelector("#matAns");
          if (ok) {
            ansEl.textContent = mat.ans;
            SFX.correct();
            S.recordMath(true);
            S.recordAnswer("math", true);
            S.addGrowth("算对了 " + mat.q + " = " + mat.ans, "🔢");
            J.grantPass(1, 2, "数学乐园·算对「" + mat.q + "=" + mat.ans + "」");
            App.floatXP("+2 XP");
            App.starBurst();
            mat.ok++;
            setTimeout(function () { nextMath(); }, 800);
          } else {
            ansEl.textContent = "✗";
            ansEl.style.color = "var(--red)";
            SFX.wrong();
            S.recordMath(false);
            S.recordAnswer("math", false);
            App.toast("再想想～答案是 " + mat.ans + "，下次一定行！");
            setTimeout(function () { nextMath(); }, 1500);
          }
        } else if (k === "⌫") {
          mat.input = mat.input.slice(0, -1);
        } else {
          if (mat.input.length >= 3) return;
          mat.input += k;
        }
        var show = mat.input === "" ? "?" : mat.input;
        if (view.querySelector("#matAns") && view.querySelector("#matAns").textContent !== "✗") {
          view.querySelector("#matAns").textContent = show;
        }
      });
    });
  }
  function nextMath() {
    if (mat.round + 1 >= 10) {
      var view = document.getElementById("view");
      view.innerHTML =
        '<div class="view">' +
        '<div class="card" style="text-align:center">' +
          "<h2>" + ic("numbers", "🔢") + " 本轮完成！</h2>" +
          '<div class="char-big">' + mat.ok + " / 10</div>" +
          '<div class="sub">每天算一算，头脑更灵活！</div>' +
          (mat.ok >= 8 ? '<div class="sub" style="color:var(--gold)">🎉 数学小达人！</div>' : "") +
        "</div>" +
        '<button class="btn block" id="matAgain">再来一轮</button>' +
        '<button class="btn ghost block" id="matDone" style="margin-top:10px">回学院</button>' +
        "</div>";
      view.querySelector("#matAgain").addEventListener("click", mathStart);
      view.querySelector("#matDone").addEventListener("click", render);
      return;
    }
    mat.round++;
    mathView();
  }

  /* ---------- 识字乐园（看字认拼音 / 选词 / 听音选字） ---------- */
  var chq = null;
  function charStart() {
    chq = { round: 0, ok: 0, busy: false, q: null, hadWrong: false };
    charNext();
  }
  function charNext() {
    if (chq.round >= 10) {
      var view = document.getElementById("view");
      view.innerHTML =
        '<div class="view"><div class="card" style="text-align:center">' +
        "<h2>" + ic("character", "🈶") + " 识字完成！</h2><div class=\"char-big\">" + chq.ok + " / 10</div>" +
        '<div class="sub">认得越多字，读故事就越轻松！</div>' +
        (chq.ok >= 8 ? '<div class="sub" style="color:var(--gold)">🎉 识字小能手！</div>' : "") +
        "</div>" +
        '<button class="btn block" id="chAgain">再来一轮</button>' +
        '<button class="btn ghost block" id="chDone" style="margin-top:10px">回学院</button></div>';
      view.querySelector("#chAgain").addEventListener("click", charStart);
      view.querySelector("#chDone").addEventListener("click", render);
      return;
    }
    var grade = S.state.gradeLevel || 1;
    var kinds = ["char_pinyin", "char_word", "char_listen"];
    var q = null;
    for (var i = 0; i < 6 && !q; i++) q = window.Quiz.make(kinds[D.rnd(0, kinds.length - 1)], grade, S.state.allowAdvance);
    if (!q) { App.toast("题库加载中，请稍后再试"); render(); return; }
    chq.q = q;
    chq.hadWrong = false;
    charView(q);
  }
  function charView(q) {
    var view = document.getElementById("view");
    var show = q.kind === "char_word" ? "❓" : q.show;
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="chBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">第 ' + (chq.round + 1) + " / 10 题 · 识字挑战</div>" +
        '<div class="q-prompt">' + esc(q.prompt) + "</div>" +
        (show === "❓" ? "" : '<div class="char-big">' + esc(show) + "</div>") +
        (q.speak ? '<button class="btn blue' + (q.kind === "char_listen" ? "" : " sm") + '" id="chSay" style="margin-top:8px">' + ic("speaker", "🔊") + ' 听一听</button>' + (q.kind === "char_listen" ? '<div class="sub tiny-note">点喇叭听读音，再选是哪个字</div>' : "") : "") +
      "</div>" +
      '<div class="opt-grid">' + q.opts.map(function (o, i) {
        return '<button class="opt big" data-o="' + i + '">' + esc(o.text) + "</button>";
      }).join("") + "</div>" +
      '<div id="chFb"></div>' +
      "</div>";
    view.querySelector("#chBack").addEventListener("click", render);
    var say = view.querySelector("#chSay");
    if (say && q.speak) say.addEventListener("click", function () { SFX.click(); Speak.speak(q.speak, { onFail: function () { App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } }); });
    if ((q.kind === "char_pinyin" || q.kind === "char_listen") && S.state.tts && q.speak) { try { Speak.speak(q.speak); } catch (e) {} }
    view.querySelectorAll(".opt").forEach(function (b) {
      b.addEventListener("click", function () {
        if (chq.busy) return;
        chq.busy = true;
        var o = q.opts[parseInt(b.getAttribute("data-o"), 10)];
        var ok = !!o.ok;
        if (ok) {
          b.classList.add("right");
          SFX.correct();
          S.recordAnswer("char", true);
          S.bumpChar(q.show || "", !chq.hadWrong);
          S.addGrowth("认识了一个新字：" + (q.speak || q.show), "🈶");
          J.grantPass(1, 2, "识字乐园·答对");
          App.floatXP("+2 XP");
          chq.ok++;
        } else {
          b.classList.add("wrong");
          chq.hadWrong = true;
          SFX.wrong();
          S.recordAnswer("char", false);
          q.opts.forEach(function (oo, i) {
            if (oo.ok) {
              var el = view.querySelector('.opt[data-o="' + i + '"]');
              if (el) el.classList.add("right");
            }
          });
        }
        var fb = view.querySelector("#chFb");
        if (fb) fb.innerHTML = feedbackHTML(ok, q.explain);
        setTimeout(function () { chq.round++; chq.busy = false; charNext(); }, ok ? 800 : 1600);
      });
    });
  }

  /* ---------- 阅读闯关（读短文 → 理解题） ---------- */
  var rdq = null;
  function readingStart() {
    rdq = { idx: 0, qIdx: 0, ok: 0, busy: false };
    var list = (D.READINGS || []).filter(function (r) { return r.grade <= (S.state.gradeLevel || 1) + (S.state.allowAdvance ? 2 : 0); });
    if (!list.length) list = D.READINGS || [];
    rdq.list = list.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3);
    if (!rdq.list.length) { App.toast("阅读题加载中…"); render(); return; }
    readingView();
  }
  function readingView() {
    var r = rdq.list[rdq.idx];
    if (!r) { readingSummary(); return; }
    var q = r.qs[rdq.qIdx];
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="rdBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">阅读第 ' + (rdq.idx + 1) + " / " + rdq.list.length + " 篇 · " + esc(r.title) + "</div>" +
        '<div class="passage"><div class="pt">' + ic("book", "📖") + ' ' + esc(r.title) + ' <span class="pt-hint">· 点一下听</span></div>' + esc(r.text) + "</div>" +
        '<div class="q-prompt" style="margin-top:6px">' + esc(q.q) + "</div>" +
        '<button class="btn blue sm" id="rdRead" style="margin-top:6px">' + ic("speaker", "🔊") + ' 读短文和题目</button>' +
      "</div>" +
      '<div class="opt-grid">' + q.opts.map(function (o, i) {
        return '<button class="opt" data-o="' + i + '">' + esc(o) + "</button>";
      }).join("") + "</div>" +
      '<div id="rdFb"></div>' +
      "</div>";
    view.querySelector("#rdBack").addEventListener("click", render);
    /* v127：阅读短文可朗读——不认识字的孩子也能听故事做题 */
    function rdSpeak(txt) { if (window.Speak) Speak.speak(txt, { onFail: function () { App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } }); }
    var rdRead = view.querySelector("#rdRead");
    if (rdRead) rdRead.addEventListener("click", function () {
      var fbTxt = r.title + "。" + r.text + "。" + q.q + "。" + q.opts.join("，");
      var qObj = { kind: "reading", title: r.title, passage: r.text, prompt: q.q, opts: q.opts.map(function (t) { return { text: t }; }) };
      var parts = (window.Quiz && window.Quiz.readParts) ? window.Quiz.readParts(qObj) : [];
      var failOpt = { onFail: function () { App.toast("没有声音？检查静音开关或系统中文语音包；家长也可以读一读。"); } };
      if (window.Speak && window.Speak.speakParts && parts.length) window.Speak.speakParts(parts, fbTxt, failOpt);
      else rdSpeak(fbTxt);
    });
    view.querySelectorAll(".passage,.q-prompt").forEach(function (el) {
      el.style.cursor = "pointer";
      el.addEventListener("click", function () { rdSpeak(el.textContent); });
    });
    view.querySelectorAll(".opt").forEach(function (b) {
      b.addEventListener("click", function () {
        if (rdq.busy) return;
        rdq.busy = true;
        var txt = q.opts[parseInt(b.getAttribute("data-o"), 10)];
        var ok = txt === q.ans;
        if (ok) {
          b.classList.add("right");
          SFX.correct();
          S.recordAnswer("reading", true);
          J.grantPass(3, 3, "阅读闯关·答对");
          App.floatXP("+3 XP");
          rdq.ok++;
        } else {
          b.classList.add("wrong");
          SFX.wrong();
          S.recordAnswer("reading", false);
          q.opts.forEach(function (o, i) {
            if (o === q.ans) {
              var el = view.querySelector('.opt[data-o="' + i + '"]');
              if (el) el.classList.add("right");
            }
          });
        }
        var fb = view.querySelector("#rdFb");
        if (fb) fb.innerHTML = feedbackHTML(ok, q.exp);
        setTimeout(function () {
          rdq.busy = false;
          rdq.qIdx++;
          if (rdq.qIdx >= r.qs.length) { S.markReading(r.id); rdq.idx++; rdq.qIdx = 0; }
          readingView();
        }, ok ? 1300 : 2200);
      });
    });
  }
  function readingSummary() {
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view"><div class="card" style="text-align:center">' +
      "<h2>" + ic("book", "📖") + " 阅读完成！</h2><div class=\"char-big\">" + rdq.ok + "</div>" +
      '<div class="sub">读得越多，越会思考，恐龙也跟着变强了！</div>' +
      '<div class="sub" style="color:var(--good,#7fd6a4)">已读短文：' + S.readingCount() + " 篇</div>" +
      "</div>" +
      '<button class="btn block" id="rdAgain">再读几篇</button>' +
      '<button class="btn ghost block" id="rdDone" style="margin-top:10px">回学院</button></div>';
    view.querySelector("#rdAgain").addEventListener("click", readingStart);
    view.querySelector("#rdDone").addEventListener("click", render);
  }
  function feedbackHTML(ok, explain) {
    return '<div class="feedback ' + (ok ? "ok" : "no") + '">' +
      (ok ? ic("check", "✅") + " 答对啦！" : ic("bulb", "💡") + " 再想想～") + (explain ? " " + esc(explain) : "") + "</div>";
  }

  /* ---------- 拼音输入判定：孩子自己拼写，系统判定拼写 + 声调 ---------- */
  var spq = null;
  function pickSyl() {
    var st = S.state, best = null, bestScore = 1e9;
    for (var i = 0; i < 12; i++) {
      var idx = D.rnd(0, D.SYLLABLES.length - 1);
      var score = (st.mastery[D.SYLLABLES[idx].s] || 0) + Math.random() * 2;
      if (score < bestScore) { bestScore = score; best = idx; }
    }
    return best;
  }
  function spellStart() {
    spq = { round: 0, ok: 0, busy: false };
    spellNext();
  }
  function spellNext() {
    if (spq.round >= 10) {
      var view = document.getElementById("view");
      view.innerHTML =
        '<div class="view"><div class="card" style="text-align:center">' +
        "<h2>" + ic("keyboard", "⌨️") + " 拼音输入完成！</h2><div class=\"char-big\">" + spq.ok + " / 10</div>" +
        '<div class="sub">拼写和声调都练到了，读拼音也会更准！</div></div>' +
        '<button class="btn block" id="spAgain">再来一轮</button>' +
        '<button class="btn ghost block" id="spDone" style="margin-top:10px">回学院</button></div>';
      view.querySelector("#spAgain").addEventListener("click", spellStart);
      view.querySelector("#spDone").addEventListener("click", render);
      return;
    }
    var syl = D.SYLLABLES[pickSyl()];
    spq.cur = syl;
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="spBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">第 ' + (spq.round + 1) + ' / 10 题 · 拼写挑战</div>' +
        '<div class="word-big" style="font-size:30px;color:var(--txt);letter-spacing:2px">' + esc(syl.w) + "</div>" +
        '<div class="char-big">' + esc(syl.c) + "</div>" +
        '<div class="sub">请为「' + esc(syl.c) + '」输入拼音（可以写声调，如 bà，也可以写数字，如 ba4）</div>' +
        '<button class="btn blue sm" id="spSay">' + ic("speaker", "🔊") + ' 听一听</button>' +
        '<input id="spInput" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" ' +
          'placeholder="在这里输入拼音…" style="margin-top:10px;text-align:center;font-size:22px;letter-spacing:2px">' +
        '<button class="btn green block" id="spOk" style="margin-top:10px">判定我的拼音</button>' +
        '<div id="spFb"></div>' +
      "</div></div>";
    view.querySelector("#spBack").addEventListener("click", render);
    view.querySelector("#spSay").addEventListener("click", function () {
      SFX.click();
      Speak.speak(syl.w + "。" + syl.c + "，" + syl.w + "。");
    });
    var input = view.querySelector("#spInput");
    var submit = function () {
      if (spq.busy) return;
      var val = input && input.value;
      if (!val || !String(val).trim()) { App.toast("先输入拼音再判定哦"); return; }
      spq.busy = true;
      var r = window.Speech.checkPinyin(syl.s, val);
      var fb = view.querySelector("#spFb");
      if (r.ok) {
        if (fb) fb.innerHTML = feedbackHTML(true, "完全正确！" + syl.c + " 读 " + syl.s + "。");
        SFX.correct();
        S.recordAnswer("pinyin", true);
        S.bumpMastery(syl.s);
        S.addGrowth("自己拼写出「" + syl.s + "」", "⌨️");
        J.grantPass(1, 3, "拼音输入·拼对「" + syl.s + "」");
        App.floatXP("+3 XP");
        spq.ok++;
        setTimeout(function () { spq.round++; spq.busy = false; spellNext(); }, 1000);
      } else {
        if (fb) fb.innerHTML = feedbackHTML(false, r.tip + "（正确写法：" + syl.s + "）");
        SFX.wrong();
        S.recordAnswer("pinyin", false);
        setTimeout(function () { spq.round++; spq.busy = false; spellNext(); }, 2200);
      }
    };
    view.querySelector("#spOk").addEventListener("click", submit);
    if (input && input.addEventListener) {
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
    }
    if (S.state.tts) setTimeout(function () { try { Speak.speak(syl.w + "。" + syl.w); } catch (e) {} }, 350);
  }

  /* ---------- 朗读判定：麦克风识别孩子读的词，自动判断读得对不对 ---------- */
  var skq = null;
  function speakCheckStart() {
    skq = { round: 0, ok: 0, busy: false };
    speakCheckNext();
  }
  function speakCheckNext() {
    if (skq.round >= 8) {
      var view = document.getElementById("view");
      view.innerHTML =
        '<div class="view"><div class="card" style="text-align:center">' +
        "<h2>" + ic("mic", "🎤") + " 朗读判定完成！</h2><div class=\"char-big\">" + skq.ok + " / 8</div>" +
        '<div class="sub">读得越多，口齿越清楚，拼音也会越来越准！</div></div>' +
        '<button class="btn block" id="skAgain">再来一轮</button>' +
        '<button class="btn ghost block" id="skDone" style="margin-top:10px">回学院</button></div>';
      view.querySelector("#skAgain").addEventListener("click", speakCheckStart);
      view.querySelector("#skDone").addEventListener("click", render);
      return;
    }
    var syl = D.SYLLABLES[pickSyl()];
    skq.cur = syl;
    var supported = window.Speech && window.Speech.supported();
    var view = document.getElementById("view");
    view.innerHTML =
      '<div class="view">' +
      '<button class="btn ghost sm" id="skBack">' + ic("arrowLeft", "←") + ' 返回学院</button>' +
      '<div class="card" style="text-align:center;margin-top:10px">' +
        '<div class="sub">第 ' + (skq.round + 1) + ' / 8 轮 · 朗读判定</div>' +
        '<div class="word-big" style="font-size:30px;color:var(--txt)">' + esc(syl.w) + "</div>" +
        '<div class="char-big">' + esc(syl.c) + "</div>" +
        '<div class="sub">先听标准音，再点麦克风大声读出来</div>' +
        '<button class="btn blue sm" id="skSay">' + ic("speaker", "🔊") + ' 听标准音</button>' +
        (supported
          ? '<button class="btn block" id="skMic" style="margin-top:12px;font-size:18px">' + ic("mic", "🎤") + ' 点我后大声读</button>' +
            '<div class="sub" id="skStatus" style="margin-top:6px">读完会自动判断（需要麦克风权限/联网）</div>'
          : '<div class="feedback no" style="margin-top:10px">这台设备浏览器不支持语音识别，可用下面的「诚实自评」，或让家长核对。</div>') +
        '<div class="btn-row" style="margin-top:10px">' +
          '<button class="btn green" id="skSelfOk">' + ic("check", "✅") + ' 我读对了（家长核对）</button>' +
          '<button class="btn ghost" id="skSkip">' + ic("eye", "🙈") + ' 再练练</button>' +
        "</div>" +
      "</div></div>";
    view.querySelector("#skBack").addEventListener("click", render);
    view.querySelector("#skSay").addEventListener("click", function () {
      SFX.click();
      Speak.speak(syl.w + "。" + syl.c + "，" + syl.w + "。");
    });
    function pass(msg) {
      SFX.correct();
      S.recordAnswer("pinyin", true);
      S.bumpMastery(syl.s);
      S.addGrowth("朗读正确：「" + syl.w + "」", "🎤");
      J.grantPass(1, 3, "朗读判定·读对「" + syl.w + "」");
      App.floatXP("+3 XP");
      skq.ok++;
      App.toast(msg || "读得真棒！+1 ⭐");
      setTimeout(function () { skq.round++; skq.busy = false; speakCheckNext(); }, 1200);
    }
    view.querySelector("#skSelfOk").addEventListener("click", function () {
      if (skq.busy) return;
      skq.busy = true;
      pass("诚实自评：读对了！");
    });
    view.querySelector("#skSkip").addEventListener("click", function () {
      if (skq.busy) return;
      skq.busy = true;
      S.recordAnswer("pinyin", false);
      App.toast("没关系，再听一遍标准音，多读几次就会啦～");
      setTimeout(function () { skq.round++; skq.busy = false; speakCheckNext(); }, 1200);
    });
    var mic = view.querySelector("#skMic");
    if (mic) {
      mic.addEventListener("click", function () {
        if (skq.busy) return;
        skq.busy = true;
        SFX.click();
        var status = view.querySelector("#skStatus");
        if (status) status.textContent = "正在听……请大声读「" + syl.w + "」";
        mic.disabled = true;
        window.Speech.listenOnce({ lang: "zh-CN", timeout: 9000 }).then(function (res) {
          if (mic) mic.disabled = false;
          skq.busy = false;
          if (!res.supported) { if (status) status.textContent = "设备不支持语音识别，请用下面的诚实自评。"; return; }
          if (!res.text) {
            if (status) status.textContent = "没有听到声音（" + (res.error || "再试一次") + "）。请靠近手机、大声一点再读，或用诚实自评。";
            return;
          }
          var m = window.Speech.matchText(syl.w, res.text);
          if (status) status.textContent = "识别到：「" + res.text + "」 · 匹配度 " + m.score + "%";
          if (m.ok) { pass("识别正确：「" + res.text + "」，+1 ⭐"); }
          else {
            SFX.wrong();
            S.recordAnswer("pinyin", false);
            if (status) status.textContent = "识别到「" + res.text + "」，和「" + syl.w + "」还差一点，再读一遍试试～";
          }
        });
      });
    }
    if (S.state.tts) setTimeout(function () { try { Speak.speak(syl.w + "。" + syl.w); } catch (e) {} }, 350);
  }

  /* 图书馆并入学院：从学院页直接进阅读与古诗，不需要单独的底部入口 */
  function libraryCardHTML() {
    var poems = (D.POEMS || []).length;
    var reads = (D.READINGS || []).length;
    return '<div class="card" style="text-align:center;margin-top:10px">' +
      '<div class="acad-lib-ico" aria-hidden="true">' + ic("library", "🏛️") + '</div><h3>图书馆 · 古诗与阅读</h3>' +
      '<div class="sub">' + poems + ' 首古诗 · ' + reads + ' 篇阅读 · 按年级开放，读对得星</div>' +
      '<button class="btn purple block" id="toLibrary" style="margin-top:8px">' + ic("arrowRight", "") + ' 进入图书馆</button>' +
      "</div>";
  }
  function mountLibraryCard(view) {
    var host = view.querySelector("#acadLibSlot");
    if (!host) return;
    host.innerHTML = libraryCardHTML();
    var b = host.querySelector("#toLibrary");
    if (b) b.addEventListener("click", function () {
      if (window.SFX) SFX.click();
      if (window.App && App.go) App.go("library");
    });
  }

  window.Academy = { render: render, setApp: setApp };
})(this);
