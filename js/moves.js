/* ===== 恐龙招式库：每种骨架的普通攻击方式 + 必杀技 =====
 * 普通攻击有：咬、爪、尾、头撞、冲撞、踩踏、翅膀、长颈、角撞等
 * 必杀技按骨架不同，名字用「物种名·必杀名」在战斗中显示
 */
(function (root) {
  "use strict";
  var PLAN_MOVES = {
    ther: {
      role: "bite",
      normal: [
        { id: "bite", name: "撕咬", type: "bite", fx: "slash", sfx: "bite" },
        { id: "claw", name: "利爪撕裂", type: "claw", fx: "claw", sfx: "claw" },
        { id: "tail", name: "尾锤横扫", type: "tail", fx: "sweep", sfx: "tail" },
        { id: "charge", name: "猛兽冲撞", type: "charge", fx: "impact", sfx: "charge" }
      ],
      ult: { id: "ult_ther", name: "王者怒吼", type: "roar", fx: "ultimate", sfx: "ult" }
    },
    rapt: {
      role: "claw",
      normal: [
        { id: "claw", name: "镰刀爪击", type: "claw", fx: "claw", sfx: "claw" },
        { id: "bite", name: "锁喉撕咬", type: "bite", fx: "slash", sfx: "bite" },
        { id: "pounce", name: "飞扑", type: "charge", fx: "impact", sfx: "charge" },
        { id: "tail", name: "尾鞭", type: "tail", fx: "sweep", sfx: "tail" }
      ],
      ult: { id: "ult_rapt", name: "疾影猎杀", type: "charge", fx: "ultimate", sfx: "ult" }
    },
    cera: {
      role: "horn",
      normal: [
        { id: "horn", name: "尖角冲撞", type: "horn", fx: "impact", sfx: "charge" },
        { id: "head", name: "铁头撞击", type: "head", fx: "impact2", sfx: "head" },
        { id: "stomp", name: "重踏", type: "stomp", fx: "crack", sfx: "stomp" },
        { id: "tail", name: "甩尾", type: "tail", fx: "sweep", sfx: "tail" }
      ],
      ult: { id: "ult_cera", name: "三角破城", type: "horn", fx: "ultimate", sfx: "ult" }
    },
    steg: {
      role: "tail",
      normal: [
        { id: "tail", name: "尾刺突袭", type: "tail", fx: "sweep", sfx: "tail" },
        { id: "stomp", name: "震地踩踏", type: "stomp", fx: "crack", sfx: "stomp" },
        { id: "plate", name: "骨板冲撞", type: "head", fx: "impact2", sfx: "head" },
        { id: "head", name: "低头顶撞", type: "head", fx: "impact", sfx: "head" }
      ],
      ult: { id: "ult_steg", name: "尾刺风暴", type: "tail", fx: "ultimate", sfx: "ult" }
    },
    anky: {
      role: "stomp",
      normal: [
        { id: "tailclub", name: "尾锤重击", type: "tail", fx: "sweep", sfx: "tail" },
        { id: "stomp", name: "大地踩踏", type: "stomp", fx: "crack", sfx: "stomp" },
        { id: "shoulder", name: "肩甲撞击", type: "head", fx: "impact2", sfx: "head" },
        { id: "head", name: "低头撞", type: "head", fx: "impact", sfx: "head" }
      ],
      ult: { id: "ult_anky", name: "大地重锤", type: "stomp", fx: "ultimate", sfx: "ult" }
    },
    saur: {
      role: "neck",
      normal: [
        { id: "neck", name: "长颈横扫", type: "neck", fx: "wave", sfx: "wave" },
        { id: "tail", name: "长尾拍击", type: "tail", fx: "sweep", sfx: "tail" },
        { id: "stomp", name: "柱腿重踏", type: "stomp", fx: "crack", sfx: "stomp" },
        { id: "head", name: "头锤", type: "head", fx: "impact", sfx: "head" }
      ],
      ult: { id: "ult_saur", name: "巨颈天崩", type: "neck", fx: "ultimate", sfx: "ult" }
    },
    pter: {
      role: "wing",
      normal: [
        { id: "peck", name: "尖喙啄击", type: "bite", fx: "slash", sfx: "bite" },
        { id: "wing", name: "翼刃横切", type: "wing", fx: "wind", sfx: "wave" },
        { id: "dive", name: "俯冲", type: "charge", fx: "impact", sfx: "charge" },
        { id: "claw", name: "利爪抓击", type: "claw", fx: "claw", sfx: "claw" }
      ],
      ult: { id: "ult_pter", name: "苍穹俯冲", type: "charge", fx: "ultimate", sfx: "ult" }
    },
    spin: {
      role: "bite",
      normal: [
        { id: "bite", name: "鳄口撕咬", type: "bite", fx: "slash", sfx: "bite" },
        { id: "claw", name: "巨爪猛击", type: "claw", fx: "claw", sfx: "claw" },
        { id: "tail", name: "桨尾拍击", type: "tail", fx: "sweep", sfx: "tail" },
        { id: "charge", name: "激流冲撞", type: "charge", fx: "impact", sfx: "charge" }
      ],
      ult: { id: "ult_spin", name: "怒涛撕咬", type: "bite", fx: "ultimate", sfx: "ult" }
    }
  };

  /* 招式（含物种名）：普通攻击 "物种·招式"，必杀 "物种·必杀" */
  function movesFor(specId) {
    var spec = window.DATA && window.DATA.SPECIES ? window.DATA.SPECIES[specId] : null;
    if (!spec) return null;
    var plan = spec.plan;
    var m = PLAN_MOVES[plan] || PLAN_MOVES.ther;
    return {
      normal: m.normal.map(function (x) {
        return { id: x.id, name: (spec.name || "") + "·" + x.name, type: x.type, fx: x.fx, sfx: x.sfx };
      }),
      ult: { id: m.ult.id, name: (spec.name || "") + "·" + m.ult.name, type: m.ult.type, fx: m.ult.fx, sfx: m.ult.sfx },
      role: m.role
    };
  }
  function randomNormal(specId) {
    var m = movesFor(specId);
    if (!m) return null;
    return m.normal[window.DATA.rnd(0, m.normal.length - 1)];
  }
  function ultimate(specId) {
    var m = movesFor(specId);
    return m ? m.ult : null;
  }

  var API = { PLAN_MOVES: PLAN_MOVES, movesFor: movesFor, randomNormal: randomNormal, ultimate: ultimate };
  if (typeof window !== "undefined") { window.MOVES = API; }
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
})(this);
