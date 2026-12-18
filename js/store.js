/* ===== 存档 / 判定 / 经济模块 =====
 * 红线：
 * 1. Judge.grantPass 是唯一发奖入口 —— 星星只从这里进账；
 * 2. 星星守恒：消费端只花星不产星，重复抽奖只给成长碎片（XP），绝不退星；
 * 3. 存档 v1/v2 兼容：老档可进、不清档；export→import 资产恒等。
 */
(function (root) {
  "use strict";
  var D = (typeof window !== "undefined") ? window.DATA : require("./data.js");

  var KEY = "dino-pinyin-save-v2";
  var KEY_BAK = KEY + "-bak";
  var saveTick = 0;
  /* 这份数据"像不像一份存档"：能认出一个都没存过的空对象 */
  function looksLikeSave(x) {
    if (!x || typeof x !== "object" || Array.isArray(x)) return false;
    return x.stars !== undefined || x.v !== undefined || x.dinos !== undefined || x.dex !== undefined;
  }
  var memoryLS = {}; // node 环境下的内存兜底

  function ls() {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage; // 测试环境
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(memoryLS, k) ? memoryLS[k] : null; },
      setItem: function (k, v) { memoryLS[k] = String(v); },
      removeItem: function (k) { delete memoryLS[k]; }
    };
  }

  function defaultState() {
    return {
      v: 2,
      stars: 0,
      eggs: 3,
      layer: 1,
      tts: true, sfx: true, mathLevel: 1, pin: "0000",
      activeDino: "tyranno",
      dinos: [ { id: "tyranno", tier: 1, stage: 0, xp: 0, name: "钢牙", equip: {}, active: true } ],
      gear: [],
      gradeLevel: 1,          // 家长设置的小学年级 1-6
      allowAdvance: true,     // 允许超前挑战（表现好可突破年级）
      challenge: 0,           // 自适应挑战等级：0=本年级，1..3=超前
      stats: { pinyin:{ok:0,no:0}, char:{ok:0,no:0}, math:{ok:0,no:0}, poem:{ok:0,no:0}, reading:{ok:0,no:0} },
      growth: [],             // 最近的成长记录（即时反馈用）
      charMastery: {},        // { 汉字: 掌握次数 }
      readingDone: {},        // { 短文id: 1 }
      poemDone: {},           // { 古诗id: 1 }
      recentQuestions: [],    // 最近做过的题目 key（避免反复抽到同一题）
      godMode: false,         // 家长调试无敌模式
      dex: {},                // 已驯服图鉴 { speciesId: { at, habitat } }
      party: [],              // 岛上跟随队伍（最多 3 个 speciesId）
      palettes: [],           // 涂装工坊保存的配色方案（最多 12 套）
      mastery: {},          // { syllable: 掌握次数 }
      listen: { ok: 0, no: 0 },
      math: { ok: 0, no: 0 },
      poems: {},            // { poemId: 得星 }
      gacha: { dino: 0, gear: 0 },
      battles: { win: 0, lose: 0 },
      today: { date: "", ok: 0 },
      /* 家长可自定义的东西（面板里改）：藏起来的玩法、奖励倍率、每日目标 */
      settings: { hidden: {}, starRate: 1, dailyGoal: 20, allowMount: true },
      lastSave: 0
    };
  }

  function migrate(raw) {
    if (!raw || typeof raw !== "object") return defaultState();
    var s = defaultState();
    // v1 老档兼容：保留能识别的字段，其余走默认（不清档）
    if (raw.v === 1 || raw.v === 2 || raw.stars !== undefined) {
      s.stars = clampNum(raw.stars, s.stars);
      s.eggs = clampNum(raw.eggs, s.eggs);
      s.layer = clampNum(raw.layer, s.layer, 1, 9999);
      s.tts = raw.tts !== false; s.sfx = raw.sfx !== false;
      s.mathLevel = clampNum(raw.mathLevel, 1, 1, 2);
      if (typeof raw.pin === "string" && /^\d{4}$/.test(raw.pin)) s.pin = raw.pin;
      if (raw.dinos && Array.isArray(raw.dinos) && raw.dinos.length) {
        s.dinos = raw.dinos.map(function (d) {
          return {
            id: D.SPECIES[d.id] ? d.id : "tyranno",
            tier: clampNum(d.tier, 1, 1, 4),
            stage: clampNum(d.stage, 1, 0, 4),
            xp: clampNum(d.xp, 0, 0, 999999),
            name: typeof d.name === "string" && d.name ? d.name : "小恐龙",
            equip: d.equip && typeof d.equip === "object" ? d.equip : {},
            active: !!d.active
          };
        });
      }
      if (typeof raw.activeDino === "string" && s.dinos.some(function (d) { return d.id === raw.activeDino; })) {
        s.activeDino = raw.activeDino;
      }
      if (raw.dex && typeof raw.dex === "object") {
        Object.keys(raw.dex).forEach(function (id) {
          if (!D.SPECIES || !D.SPECIES[id]) return;
          var d0 = raw.dex[id] || {};
          s.dex[id] = { at: clampNum(d0.at, 0), habitat: typeof d0.habitat === "string" ? d0.habitat.slice(0, 16) : "" };
        });
      }
      if (Array.isArray(raw.dinos)) {
        s.dinos.forEach(function (d) {
          var src = raw.dinos.filter(function (r) { return r && r.id === d.id; })[0];
          if (!src) return;
          if (src.nick) d.nick = String(src.nick).slice(0, 8);
          /* 来源（岛上驯服 / 化石复活）：白名单保留，贴图徽记靠它区分，刷新不能丢 */
          if (src.from === "island" || src.from === "fossil") d.from = src.from;
          /* 涂装：以前这里没搬，刷新一次颜色就回默认 */
          if (src.paint && typeof src.paint === "object") {
            d.paint = {
              h: clampF(src.paint.h, 0, -180, 180), s: clampF(src.paint.s, 1, 0.2, 2.2),
              b: clampF(src.paint.b, 1, 0.6, 1.5), c: clampF(src.paint.c, 1, 0.7, 1.5)
            };
          }
          /* 选用的形象：只能是自己已经解锁过的阶段（写坏的值按"跟随成长"处理） */
          if (typeof src.form === "number" && isFinite(src.form) &&
              src.form >= 0 && src.form <= d.stage && src.form <= 4) {
            d.form = Math.floor(src.form);
          }
        });
      }
      if (raw.palettes && Array.isArray(raw.palettes)) {
        s.palettes = raw.palettes.slice(0, 12).map(function (p) {
          return { h: clampF(p && p.h, 0, -180, 180), s: clampF(p && p.s, 1, 0.2, 2.2),
                   b: clampF(p && p.b, 1, 0.6, 1.5), c: clampF(p && p.c, 1, 0.7, 1.5) };
        });
      }
      if (raw.party && Array.isArray(raw.party)) {
        s.party = raw.party.filter(function (id) { return id && D.SPECIES && D.SPECIES[id]; }).slice(0, 3);
      }
      if (raw.gear && Array.isArray(raw.gear)) {
        s.gear = raw.gear.filter(function (g) { return g && g.id; }).map(function (g) {
          // 旧版 4 档装备 id（x1..x4）映射到新版 5 档体系
          var m = /^([hwbtadk])([1-4])$/.exec(g.id);
          var newId = g.id;
          if (m) {
            var map = { "1": "1", "2": "11", "3": "18", "4": "23" };
            newId = m[1] + map[m[2]];
          }
          return { id: newId, slot: g.slot };
        });
      }
      if (raw.gradeLevel) s.gradeLevel = clampNum(raw.gradeLevel, 1, 1, 6);
      if (typeof raw.allowAdvance === "boolean") s.allowAdvance = raw.allowAdvance;
      s.challenge = clampNum(raw.challenge, 0, 0, 3);
      if (raw.stats && typeof raw.stats === "object") {
        /* 所有 {ok,no} 统计域都搬（含 dungeon 等后续新增域）；键名做白名单格式校验 */
        Object.keys(raw.stats).forEach(function (k) {
          if (!/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(k)) return;
          var v = raw.stats[k];
          if (!v || typeof v !== "object") return;
          s.stats[k] = { ok: clampNum(v.ok, 0), no: clampNum(v.no, 0) };
        });
      }
      if (raw.growth && Array.isArray(raw.growth)) s.growth = raw.growth.slice(0, 20);
      if (raw.charMastery && typeof raw.charMastery === "object") s.charMastery = raw.charMastery;
      if (raw.readingDone && typeof raw.readingDone === "object") s.readingDone = raw.readingDone;
      if (raw.poemDone && typeof raw.poemDone === "object") s.poemDone = raw.poemDone;
      if (raw.recentQuestions && Array.isArray(raw.recentQuestions)) s.recentQuestions = raw.recentQuestions.slice(-120);
      if (typeof raw.godMode === "boolean") s.godMode = raw.godMode;
      if (raw.mastery && typeof raw.mastery === "object") s.mastery = raw.mastery;
      if (raw.listen && typeof raw.listen === "object") s.listen = { ok: clampNum(raw.listen.ok, 0), no: clampNum(raw.listen.no, 0) };
      if (raw.math && typeof raw.math === "object") s.math = { ok: clampNum(raw.math.ok, 0), no: clampNum(raw.math.no, 0) };
      if (raw.poems && typeof raw.poems === "object") s.poems = raw.poems;
      if (raw.gacha && typeof raw.gacha === "object") s.gacha = { dino: clampNum(raw.gacha.dino, 0), gear: clampNum(raw.gacha.gear, 0) };
      if (raw.battles && typeof raw.battles === "object") s.battles = { win: clampNum(raw.battles.win, 0), lose: clampNum(raw.battles.lose, 0) };
      if (raw.today && typeof raw.today === "object") s.today = { date: raw.today.date || "", ok: clampNum(raw.today.ok, 0) };
      if (raw.settings && typeof raw.settings === "object") {
        var rset = raw.settings;
        if (rset.hidden && typeof rset.hidden === "object" && !Array.isArray(rset.hidden)) {
          Object.keys(rset.hidden).forEach(function (k) {
            if (typeof k === "string" && k.length <= 24 && rset.hidden[k]) s.settings.hidden[k] = 1;
          });
        }
        s.settings.starRate = clampNum(rset.starRate, 1, 0, 2);
        s.settings.dailyGoal = clampNum(rset.dailyGoal, 20, 5, 100);
        s.settings.allowMount = rset.allowMount !== false;
      }
      /* 小游戏各自的存档命名空间：以前这里没搬，刷新一次就等于清档
       * （"我会算了"清单、化石/运动会/迷宫的进度全在各自的命名空间里）。
       * 各模块自己会在读取时校验形状，所以这里原样带过去即可。 */
      ["eatgame", "fossil", "olympic", "codemaze", "foodweb", "place", "story", "numline", "command", "detective", "wordproblem", "myth", "talk", "mythBeaten", "island", "monopoly", "gomoku", "sandbox"].forEach(function (k) {
        if (raw[k] && typeof raw[k] === "object" && !Array.isArray(raw[k])) s[k] = raw[k];
      });
    }
    return s;
  }

  /* 浮点钳制（涂装的饱和度/亮度都是小数，不能用 clampNum 的取整版） */
  function clampF(v, def, lo, hi) {
    var n = typeof v === "number" ? v : parseFloat(v);
    if (!isFinite(n)) return def;
    if (lo !== undefined && n < lo) return lo;
    if (hi !== undefined && n > hi) return hi;
    return Math.round(n * 100) / 100;
  }

  function clampNum(v, def, lo, hi) {
    if (typeof v !== "number" || !isFinite(v)) return def;
    if (lo !== undefined && v < lo) return lo;
    if (hi !== undefined && v > hi) return hi;
    return Math.floor(v);
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  var Store = {
    KEY: KEY,
    state: null,
    _hooks: [],

    load: function () {
      var raw = null;
      try { raw = JSON.parse(ls().getItem(KEY) || "null"); } catch (e) { raw = null; }
      /* 主存档读不出来（被写坏 / 只写了一半）时，拿上一次的备份顶上。
       * 试过"打开就什么都没了"最难受的就是这种：明明存过，却像新装的。 */
      var fromBak = false;
      if (!looksLikeSave(raw)) {
        var bak = null;
        try { bak = JSON.parse(ls().getItem(KEY_BAK) || "null"); } catch (e2) { bak = null; }
        if (looksLikeSave(bak)) { raw = bak; fromBak = true; }
      }
      Store.state = migrate(raw);
      Store._recovered = fromBak;
      if (fromBak) { try { ls().setItem(KEY, JSON.stringify(Store.state)); } catch (e3) {} }
      Store._rollToday();
      return Store.state;
    },
    save: function () {
      Store.state.lastSave = Date.now();
      try {
        var text = JSON.stringify(Store.state);
        ls().setItem(KEY, text);
        /* 每隔十几次写一份备份：不多花时间，但主档被写坏时有东西可退 */
        saveTick += 1;
        if (saveTick % 12 === 1) ls().setItem(KEY_BAK, text);
      } catch (e) {}
    },
    _rollToday: function () {
      var t = todayStr();
      if (Store.state.today.date !== t) Store.state.today = { date: t, ok: 0 };
    },

    /* ---------- 经济入口（唯一发奖通道） ---------- */
    addStars: function (n, reason) {
      n = clampNum(n, 0, 0, 100000);
      var rate = (Store.state.settings && typeof Store.state.settings.starRate === "number") ? Store.state.settings.starRate : 1;
      n = Math.round(n * rate);            // 家长可以在面板里把奖励调成 0 / 2 倍
      Store.state.stars += n;
      Store._rollToday();
      /* 答对次数不受奖励倍率影响：家长把 starRate 调成 0 时，每日目标也照样记 */
      Store.state.today.ok += 1;
      if (n > 0) {
        Store._emit("stars", { n: n, reason: reason || "" });
      }
      Store.save();
      return n;
    },
    /* 只加星星、不记「答对」（v95）：给过关 / 找回 / 阅读自评这类非答题场合用。
     * 以前各玩法直接写 state.stars，家长的「奖励倍率 0 / 双倍」和每日目标全被绕过 ——
     * 面板上的开关对孩子其实不生效，那是承诺问题。现在所有加星都从这里走。 */
    grantStars: function (n, reason) {
      n = clampNum(n, 0, 0, 100000);
      var rate = (Store.state.settings && typeof Store.state.settings.starRate === "number") ? Store.state.settings.starRate : 1;
      n = Math.round(n * rate);
      Store.state.stars += n;
      Store._rollToday();
      if (n > 0) Store._emit("stars", { n: n, reason: reason || "" });
      Store.save();
      return n;
    },
    spendStars: function (n) {
      if (Store.state.stars < n) return false;
      Store.state.stars -= n;
      Store.save();
      return true;
    },
    hasStars: function (n) { return Store.state.stars >= n; },

    /* ---------- 家长自定义 ---------- */
    settings: function () {
      var st = Store.state;
      if (!st.settings || typeof st.settings !== "object") st.settings = { hidden: {}, starRate: 1, dailyGoal: 20, allowMount: true };
      if (!st.settings.hidden || typeof st.settings.hidden !== "object") st.settings.hidden = {};
      if (typeof st.settings.allowMount !== "boolean") st.settings.allowMount = true;
      return st.settings;
    },
    isHidden: function (tileId) {
      var h = Store.settings().hidden;
      return !!(h && h[tileId]);
    },
    setHidden: function (tileId, hidden) {
      var h = Store.settings().hidden;
      if (hidden) h[tileId] = 1; else delete h[tileId];
      Store.save();
    },
    setSetting: function (k, v) {
      Store.settings()[k] = v;
      Store.save();
    },

    /* ---------- 成长 XP（与星星无关的成长值） ---------- */
    addXP: function (n, dinoId) {
      var d = Store.getDino(dinoId || Store.state.activeDino);
      if (!d) return;
      if (n > 0) d.xp += n;
      var stageUps = 0;
      var ST = D.STAGES || [];
      while (d.stage < 4) {
        var need = ST[d.stage] ? ST[d.stage].need : null;
        if (!need || d.xp < need) break;
        d.stage++;
        stageUps++;
      }
      Store.save();
      if (n > 0) Store._emit("xp", { dino: d, n: n, stage: d.stage, need: Store.stageNeed(d.stage) });
      if (stageUps > 0) Store._emit("stageup", { dino: d, ups: stageUps });
    },
    stageNeed: function (stage) {
      var ST = D.STAGES || [];
      return (ST[stage] && ST[stage].need) ? ST[stage].need : null;
    },
    stageName: function (stage) {
      var ST = D.STAGES || [];
      return (ST[stage] && ST[stage].name) ? ST[stage].name : "未知";
    },

    /* ---------- 恐龙 / 装备 ---------- */
    getDino: function (id) {
      return Store.state.dinos.find(function (d) { return d.id === id; }) || null;
    },
    getActive: function () {
      return Store.getDino(Store.state.activeDino) || Store.state.dinos[0];
    },
    /* ---------- 图鉴 / 队伍（小岛驯服系统） ---------- */
    /* 驯服 = 进同一本图鉴（st.dinos 是图鉴页数的那个集合，两本账不能分开） */
    catchSpecies: function (speciesId, habitat, source) {
      if (!D.SPECIES || !D.SPECIES[speciesId]) return false;
      Store.state.dex = Store.state.dex || {};
      if (Store.state.dex[speciesId]) return false;
      Store.state.dex[speciesId] = { at: Date.now(), habitat: habitat || "" };
      // 同步进图鉴收集：没有就加一只幼年体，来源记成 island / fossil
      var inBook = Store.state.dinos.some(function (d) { return d.id === speciesId; });
      if (!inBook) {
        var sp = D.SPECIES[speciesId];
        Store.state.dinos.push({
          id: speciesId, tier: clampNum(sp.tier, 1, 1, 4), stage: 1, xp: 0,
          name: sp.name, equip: {}, active: false, from: source || "island"
        });
        if (!Store.state.activeDino) Store.state.activeDino = speciesId;
      }
      var p = (Store.state.party || []).filter(function (id) { return !!Store.state.dex[id]; });
      if (p.indexOf(speciesId) === -1 && p.length < 3) p.push(speciesId);
      Store.state.party = p.slice(0, 3);
      Store.save();
      return true;
    },
    /* 队伍里已有哪些专长（决定小岛上的实际效果） */
    expertiseSet: function () {
      var out = { sniff: false, dig: false, soothe: false };
      Store.partyList().forEach(function (id) {
        var e = D.expertiseOf ? D.expertiseOf(id) : null;
        if (e && out.hasOwnProperty(e.key)) out[e.key] = true;
      });
      return out;
    },
    /* 队伍手动编辑：在阵就下阵，不在阵且未满就上阵 */
    partyToggle: function (speciesId) {
      if (!Store.isCaught(speciesId)) return false;
      var p = Store.partyList();
      var i = p.indexOf(speciesId);
      if (i >= 0) { p.splice(i, 1); Store.setParty(p); return true; }
      if (p.length >= 3) return false;
      p.push(speciesId);
      Store.setParty(p);
      return true;
    },
    /* 每个栖息地已驯服数量 / 是否解锁研究站（同一地形满 4 只有长期回报） */
    habitatCounts: function () {
      var c = {};
      var dex = Store.state.dex || {};
      Object.keys(dex).forEach(function (id) {
        var h = dex[id].habitat || "";
        if (!h) return;
        c[h] = (c[h] || 0) + 1;
      });
      return c;
    },
    STATION_NEED: 4,
    stationCount: function () {
      var c = Store.habitatCounts(), n = 0;
      Object.keys(c).forEach(function (h) { if (c[h] >= Store.STATION_NEED) n++; });
      return n;
    },
    isStationOpen: function (habitat) {
      if (!habitat) return false;
      return (Store.habitatCounts()[habitat] || 0) >= Store.STATION_NEED;
    },
    isCaught: function (speciesId) { return !!(Store.state.dex && Store.state.dex[speciesId]); },
    dexCount: function () { return Object.keys(Store.state.dex || {}).length; },
    dexList: function () { return Object.keys(Store.state.dex || {}); },
    partyList: function () {
      return (Store.state.party || []).filter(function (id) { return !!(Store.state.dex && Store.state.dex[id]); }).slice(0, 3);
    },
    setParty: function (ids) {
      Store.state.party = (ids || []).filter(function (id) { return !!(Store.state.dex && Store.state.dex[id]); }).slice(0, 3);
      Store.save();
    },
    /* ---------- 名字（v43）：自己起的名 + 学名都保留 ---------- */
    nickOf: function (speciesId) {
      var d = Store.getDino(speciesId);
      return (d && d.nick) || "";
    },
    setNick: function (speciesId, name) {
      var d = Store.getDino(speciesId);
      if (!d) return false;
      var n = String(name == null ? "" : name).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 8);
      if (n) d.nick = n; else delete d.nick;
      Store.save();
      return true;
    },
    /* 展示用：有昵称就「昵称（学名）」，没昵称就是学名 */
    displayName: function (speciesId) {
      var sp = D.SPECIES[speciesId] || {};
      var nick = Store.nickOf(speciesId);
      if (!nick) return sp.name || speciesId;
      return nick + "（" + (sp.name || speciesId) + "）";
    },

    /* ---------- 涂装工坊（v41）：每只恐龙自己的一套配色 ---------- */
    /* ---------- 形象：已解锁的阶段里自己挑一个来用 ---------- */
    formOf: function (speciesId) {
      var d = Store.getDino(speciesId);
      return (d && typeof d.form === "number") ? d.form : null;
    },
    setForm: function (speciesId, stage) {
      var d = Store.getDino(speciesId);
      if (!d) return false;
      if (stage === null || stage === undefined) { delete d.form; Store.save(); return true; }
      stage = Math.floor(Number(stage));
      /* 没解锁的阶段不能选（选了也画不出来） */
      if (!(stage >= 0) || stage > d.stage || stage > 4) return false;
      d.form = stage;
      Store.save();
      return true;
    },
    /* 画面该按哪个阶段画：选了形象就按选的，否则跟着成长走 */
    shownStage: function (d) {
      if (!d) return 0;
      var f = (typeof d.form === "number") ? d.form : null;
      if (f === null || f > d.stage) return d.stage;
      return f;
    },
    /* 这只恐龙已经解锁了哪些形象（0..stage） */
    unlockedForms: function (speciesId) {
      var d = Store.getDino(speciesId);
      if (!d) return [];
      var out = [];
      for (var i = 0; i <= d.stage && i <= 4; i++) out.push(i);
      return out;
    },

    paintOf: function (speciesId) {
      var d = Store.getDino(speciesId);
      return (d && d.paint) || null;
    },
    setPaint: function (speciesId, paint) {
      var d = Store.getDino(speciesId);
      if (!d) return false;
      d.paint = {
        h: clampF(paint.h, 0, -180, 180),
        s: clampF(paint.s, 1, 0.2, 2.2),
        b: clampF(paint.b, 1, 0.6, 1.5),
        c: clampF(paint.c, 1, 0.7, 1.5)
      };
      Store.save();
      return true;
    },
    clearPaint: function (speciesId) {
      var d = Store.getDino(speciesId);
      if (!d || !d.paint) return false;
      delete d.paint;
      Store.save();
      return true;
    },
    /* 配色方案：做好一套可以存下来，再套给别的恐龙 */
    listPalettes: function () {
      return (Store.state.palettes || []).slice();
    },
    savePalette: function (paint) {
      Store.state.palettes = Store.state.palettes || [];
      if (Store.state.palettes.length >= 12) return -1;
      Store.state.palettes.push({
        h: clampF(paint.h, 0, -180, 180), s: clampF(paint.s, 1, 0.2, 2.2),
        b: clampF(paint.b, 1, 0.6, 1.5), c: clampF(paint.c, 1, 0.7, 1.5)
      });
      Store.save();
      return Store.state.palettes.length - 1;
    },
    removePalette: function (idx) {
      var list = Store.state.palettes || [];
      if (idx < 0 || idx >= list.length) return false;
      list.splice(idx, 1);
      Store.save();
      return true;
    },
    applyPalette: function (speciesId, idx) {
      var list = Store.state.palettes || [];
      if (idx < 0 || idx >= list.length) return false;
      return Store.setPaint(speciesId, list[idx]);
    },

    addDino: function (speciesId, tier) {
      var d = { id: speciesId, tier: clampNum(tier, 1, 1, 4), stage: 1, xp: 0,
                name: D.SPECIES[speciesId].name, equip: {}, active: false };
      Store.state.dinos.push(d);
      Store.save();
      return d;
    },
    equipItem: function (dinoId, slotId, gearId) {
      var d = Store.getDino(dinoId);
      if (!d) return false;
      d.equip[slotId] = gearId;
      Store.save();
      return true;
    },

    /* ---------- 学习记录 ---------- */
    /* v114：掌握只累计「第一次就答对」，满 3 次才算会；答错不累计（firstTry=false 直接忽略） */
    bumpMastery: function (syl, firstTry) {
      if (firstTry === false) return;
      if (!Store.state.mastery[syl]) Store.state.mastery[syl] = 0;
      Store.state.mastery[syl]++;
      Store.save();
    },
    masteryCount: function () {
      return Object.keys(Store.state.mastery).filter(function (k) { return Store.state.mastery[k] >= 3; }).length;
    },
    recordListen: function (ok) { Store.state.listen[ok ? "ok" : "no"]++; Store.save(); },
    recordMath: function (ok) { Store.state.math[ok ? "ok" : "no"]++; Store.save(); },
    recordBattle: function (win) { Store.state.battles[win ? "win" : "lose"]++; Store.save(); },
    /* 分领域答题统计（家长面板 / 成长中心 / 自适应难度）
     * countToday=true：答对同时计入「今日答对」（给「过关才发星」的答题玩法逐题记账用；
     * 已经用 addStars 记过今日答对的调用方不要再传，避免重复计数）。 */
    recordAnswer: function (domain, ok, countToday) {
      var st = Store.state.stats || {};
      if (!st[domain]) st[domain] = { ok: 0, no: 0 };
      st[domain][ok ? "ok" : "no"]++;
      Store.state.stats = st;
      Store._rollToday();
      if (countToday && ok) Store.state.today.ok += 1;
      Store.save();
    },
    domainAccuracy: function (domain) {
      var st = (Store.state.stats || {})[domain] || { ok: 0, no: 0 };
      var n = st.ok + st.no;
      return n ? Math.round(st.ok / n * 100) : 0;
    },
    totalAnswers: function () {
      var st = Store.state.stats || {}, n = 0;
      Object.keys(st).forEach(function (k) { n += st[k].ok + st[k].no; });
      return n;
    },
    /* 自适应挑战等级：最近表现好 → 挑战 +1（家长允许超前时生效） */
    updateChallenge: function (correctStreak) {
      if (!Store.state.allowAdvance) { Store.state.challenge = 0; Store.save(); return 0; }
      var c = Store.state.challenge || 0;
      if (correctStreak >= 4 && c < 3) c++;
      if (correctStreak <= -2 && c > 0) c--;
      Store.state.challenge = c;
      Store.save();
      return c;
    },
    /* 成长记录（即时反馈） */
    addGrowth: function (text, icon) {
      var g = Store.state.growth || [];
      g.unshift({ t: text, icon: icon || "✨", at: Date.now() });
      Store.state.growth = g.slice(0, 12);
      Store.save();
    },
    /* 识字掌握 */
    /* v114：识字掌握同口径——只认第一次就答对，满 3 次才算会 */
    bumpChar: function (ch, firstTry) {
      if (!ch || firstTry === false) return;
      Store.state.charMastery[ch] = (Store.state.charMastery[ch] || 0) + 1;
      Store.save();
    },
    charMasteryCount: function () {
      var m = Store.state.charMastery || {};
      return Object.keys(m).filter(function (k) { return m[k] >= 3; }).length;
    },
    markReading: function (id) {
      if (!id) return;
      Store.state.readingDone[id] = 1;
      Store.save();
    },
    readingCount: function () { return Object.keys(Store.state.readingDone || {}).length; },
    markPoem: function (id) {
      if (!id) return;
      Store.state.poemDone[id] = 1;
      Store.save();
    },
    /* 最近题目记忆：同一场/最近几场避免抽到同一题 */
    pushRecent: function (keys) {
      if (!keys) return;
      var list = Store.state.recentQuestions || [];
      list = list.concat(Array.isArray(keys) ? keys : [keys]);
      Store.state.recentQuestions = list.slice(-120);
      Store.save();
    },
    recentSet: function () {
      var s = Object.create(null);
      (Store.state.recentQuestions || []).forEach(function (k) { s[k] = 1; });
      return s;
    },
    poemCount: function () {
      var a = Object.keys(Store.state.poemDone || {});
      var b = Object.keys(Store.state.poems || {});
      var seen = {}, n = 0;
      a.concat(b).forEach(function (k) { if (!seen[k]) { seen[k] = 1; n++; } });
      return n;
    },
    setGrade: function (g) {
      Store.state.gradeLevel = clampNum(g, 1, 1, 6);
      Store.state.challenge = 0;
      Store.save();
      return Store.state.gradeLevel;
    },
    setAllowAdvance: function (on) { Store.state.allowAdvance = !!on; Store.save(); },
    /* 出战恐龙的实际战力（阶段 + 稀有度 + 全部装备加成） */
    dinoPower: function (d) {
      d = d || Store.getActive();
      if (!d) return { atk: 10, hp: 60, crit: 0 };
      var stage = d.stage || 0, tier = d.tier || 1;
      var base = (D.STAGES && D.STAGES[stage]) ? D.STAGES[stage] : { atk: 10, hp: 60 };
      var gs = (D.gearStats ? D.gearStats(d.equip || {}) : { atk: 0, hp: 0, crit: 0 });
      return {
        atk: Math.round((base.atk || 10) + (tier - 1) * 2 + (gs.atk || 0)),
        hp: Math.round((base.hp || 60) + (tier - 1) * 8 + (gs.hp || 0)),
        crit: Math.min(0.6, 0.08 + (tier - 1) * 0.04 + (gs.crit || 0)),
        gear: gs
      };
    },

    /* ---------- 家长面板 ---------- */
    setField: function (key, val) {
      var s = Store.state;
      if (key === "stars") s.stars = clampNum(val, 0, 0, 100000);
      else if (key === "eggs") s.eggs = clampNum(val, 0, 0, 9999);
      else if (key === "layer") s.layer = clampNum(val, 1, 1, 9999);
      else if (key === "mathLevel") s.mathLevel = clampNum(val, 1, 1, 2);
      else if (key === "pin" && /^\d{4}$/.test(String(val))) s.pin = String(val);
      else return false;
      Store.save();
      return true;
    },
    setActiveDino: function (id) {
      if (!Store.getDino(id)) return false;
      Store.state.activeDino = id;
      Store.save();
      return true;
    },
    setDinoStage: function (id, stage) {
      var d = Store.getDino(id);
      if (!d) return false;
      d.stage = clampNum(stage, 1, 0, 4);
      Store.save();
      return true;
    },
    setDinoTier: function (id, tier) {
      var d = Store.getDino(id);
      if (!d) return false;
      d.tier = clampNum(tier, 1, 1, 4);
      Store.save();
      return true;
    },
    resetAll: function () {
      Store.state = defaultState();
      Store.save();
    },
    /* ---------- 家长「无敌模式」：调试/测试用 ----------
     * 开启：全部 54 只恐龙图鉴 + 全部满级（究极进化体）、全部装备解锁、古诗/识字/阅读全解锁、星星充足
     * 关闭：只关闭标记，不删除已解锁数据（方便家长继续测试）
     */
    setGodMode: function (on) {
      var s = Store.state;
      s.godMode = !!on;
      if (on) {
        s.dinos = (D.SPECIES_LIST || []).map(function (id) {
          return { id: id, tier: (D.SPECIES[id] && D.SPECIES[id].tier) || 2, stage: 4, xp: 9999,
                   name: D.SPECIES[id].name, equip: {}, active: false };
        });
        s.gear = [];
        D.GEAR_SLOTS.forEach(function (slot) {
          (D.GEAR_ITEMS[slot.id] || []).forEach(function (it) { s.gear.push({ id: it.id, slot: slot.id }); });
        });
        var first = s.dinos[0];
        if (first) {
          first.active = true;
          first.tier = 4;
          D.GEAR_SLOTS.forEach(function (slot) {
            var list = D.GEAR_ITEMS[slot.id] || [];
            var myth = list[list.length - 1];
            if (myth) first.equip[slot.id] = myth.id;
          });
          s.activeDino = first.id;
        }
        s.stars = 99999;
        s.eggs = 99;
        s.layer = Math.max(s.layer || 1, 10);
        s.gradeLevel = 6;
        s.allowAdvance = true;
        s.challenge = 3;
        s.poems = {};
        s.poemDone = {};
        (D.POEMS || []).forEach(function (p) { s.poems[p.id] = 5; s.poemDone[p.id] = 1; });
        s.charMastery = {};
        (D.CHARS || []).forEach(function (c) { s.charMastery[c.c] = 3; });
        s.readingDone = {};
        (D.READINGS || []).forEach(function (r) { s.readingDone[r.id] = 1; });
        s.mastery = {};
        (D.SYLLABLES || []).forEach(function (y) { s.mastery[y.s] = 3; });
        s.stats = { pinyin:{ok:80,no:10}, char:{ok:80,no:10}, math:{ok:80,no:10}, poem:{ok:60,no:10}, reading:{ok:60,no:10} };
        try { Store.addGrowth("开启无敌调试模式：全图鉴/满级/全装扮", "🧪"); } catch (e) {}
      }
      Store.save();
      return s.godMode;
    },

    /* ---------- 导入导出（资产恒等） ---------- */
    exportJSON: function () { return JSON.stringify(Store.state, null, 2); },
    importJSON: function (text) {
      var raw;
      try { raw = JSON.parse(text); } catch (e) { return { ok: false, msg: "格式不对，请粘贴完整的存档 JSON。" }; }
      if (!raw || typeof raw !== "object") return { ok: false, msg: "内容不是有效存档。" };
      var migrated = migrate(raw);
      // 事务式：全部校验通过才落盘
      Store.state = migrated;
      Store.save();
      return { ok: true, msg: "导入成功！" };
    },

    /* ---------- 事件 ---------- */
    on: function (ev, fn) { Store._hooks.push({ ev: ev, fn: fn }); },
    _emit: function (ev, data) {
      Store._hooks.forEach(function (h) { if (h.ev === ev) { try { h.fn(data); } catch (e) {} } });
    }
  };

  /* ---------- 判定门（唯一发奖入口的语义封装） ---------- */
  var Judge = {
    /* 学习判定通过：发星 + 成长值。所有得星必须经过这里。 */
    grantPass: function (stars, xp, reason) {
      var got = Store.addStars(stars, reason);
      if (xp > 0) Store.addXP(xp);
      return got;
    },
    /* 失败：零资产、零惩罚（红线：不靠失败惩罚延长在线） */
    deny: function (reason) { return 0; }
  };

  if (typeof window !== "undefined") { window.Store = Store; window.Judge = Judge; }
  if (typeof module !== "undefined" && module.exports) { module.exports = { Store: Store, Judge: Judge }; }
})(this);
