/* ═══════════════════════════════════════════════
   Study Tree — tree.js
   Procedural SVG tree that reflects study health.

   State (localStorage "examtracker_tree"):
     level    0–5
     health   0–100
     xp       0–100
     overdueAppliedDate  "YYYY-MM-DD" (so overdue damage only applies once/day)
     overdueAppliedCount number of chapters already penalised today

   Level names:
     0 Seedling  1 Sprout  2 Sapling
     3 Young Tree  4 Tree  5 Ancient Tree

   XP thresholds to level up: 100 xp always.
   Health thresholds:
     ≤ 0  → lose a level (health reset to 30)
     100  → tree healed; green and lush
═══════════════════════════════════════════════ */

const TREE_KEY = "examtracker_tree";

const LEVEL_NAMES = ["Seedling", "Sprout", "Sapling", "Young Tree", "Tree", "Ancient Tree"];
const MAX_LEVEL   = 5;
const XP_PER_LEVEL = 100;

// ── Load / save ───────────────────────────────────
function treeLoad() {
  try {
    const t = JSON.parse(localStorage.getItem(TREE_KEY));
    if (t && typeof t.level === "number") return t;
  } catch {}
  return { level: 0, health: 60, xp: 0, overdueAppliedDate: "", overdueAppliedCount: 0 };
}
function treeSave(t) { localStorage.setItem(TREE_KEY, JSON.stringify(t)); }

let treeState = treeLoad();

// ── Public API ────────────────────────────────────
// Called by app.js when a task is ticked done
function treeHeal(amount = 8, xpAmount = 5) {
  treeState.health = Math.min(100, treeState.health + amount);
  treeState.xp     = treeState.xp + xpAmount;

  let leveledUp = false;
  while (treeState.xp >= XP_PER_LEVEL && treeState.level < MAX_LEVEL) {
    treeState.xp -= XP_PER_LEVEL;
    treeState.level++;
    leveledUp = true;
  }
  if (treeState.level >= MAX_LEVEL) treeState.xp = Math.min(treeState.xp, XP_PER_LEVEL - 1);

  treeSave(treeState);
  treeRender();
  treeShowStatus(leveledUp ? `🌳 Level up! ${LEVEL_NAMES[treeState.level]}!` : "💧 Task done — tree watered!", leveledUp ? "level" : "heal");
  treeAnimateWater();
}

// Called by app.js when overdue damage should be applied
function treeApplyOverdueDamage(overdueCount) {
  if (overdueCount <= 0) return;
  const today = treeDateStr(new Date());
  const alreadyApplied = treeState.overdueAppliedDate === today ? (treeState.overdueAppliedCount || 0) : 0;
  const newOnes = Math.max(0, overdueCount - alreadyApplied);
  if (newOnes === 0) return;

  const damage = Math.min(30, newOnes * 10);
  treeState.health -= damage;
  treeState.overdueAppliedDate  = today;
  treeState.overdueAppliedCount = overdueCount;

  if (treeState.health <= 0) {
    treeState.health = 30;
    if (treeState.level > 0) {
      treeState.level--;
      treeState.xp = Math.floor(XP_PER_LEVEL * 0.6);
      treeShowStatus(`💀 Tree lost a level — now ${LEVEL_NAMES[treeState.level]}`, "hurt");
    } else {
      treeShowStatus("🥀 Tree is barely alive…", "hurt");
    }
    treeAnimateShake();
  } else {
    treeShowStatus(`🍂 ${newOnes} overdue task${newOnes > 1 ? "s" : ""} — tree lost ${damage}hp`, "hurt");
    treeAnimateShake();
  }

  treeSave(treeState);
  treeRender();
}

// ── Date helper ───────────────────────────────────
function treeDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// ── Status message ────────────────────────────────
let statusTimer = null;
function treeShowStatus(msg, type = "") {
  const el = document.getElementById("tree-status-msg");
  if (!el) return;
  el.textContent = msg;
  el.className   = "tree-status-msg " + type;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    el.textContent = treeStatusIdle();
    el.className   = "tree-status-msg";
  }, 3000);
}

function treeStatusIdle() {
  const h = treeState.health;
  if (h >= 90) return "Your tree is thriving! 🌳";
  if (h >= 60) return "Looking healthy — keep studying!";
  if (h >= 35) return "A bit stressed — complete some tasks.";
  if (h >= 15) return "⚠️ Tree is wilting — catch up!";
  return "🥀 Critical — complete tasks to save it!";
}

// ── UI update (health bar, labels) ───────────────
function treeUpdateUI() {
  const { level, health, xp } = treeState;

  document.getElementById("tree-level-label").textContent = `Level ${level}`;
  document.getElementById("tree-name-label").textContent  = LEVEL_NAMES[level];
  document.getElementById("tree-xp-label").textContent    =
    level < MAX_LEVEL ? `${xp}/${XP_PER_LEVEL} xp to next level` : "Max level 🏆";

  const fill = document.getElementById("tree-health-fill");
  fill.style.width = health + "%";
  // colour: green → yellow → red
  const hue = Math.round(health * 1.2); // 0→0(red) 100→120(green)
  fill.style.background = `hsl(${hue},75%,45%)`;

  document.getElementById("tree-health-num").textContent = health + "hp";
  document.getElementById("tree-health-icon").textContent =
    health >= 70 ? "🌿" : health >= 35 ? "🍃" : "🍂";

  const el = document.getElementById("tree-status-msg");
  if (el && !el.textContent) el.textContent = treeStatusIdle();
}

// ══════════════════════════════════════════════════
//  SVG TREE RENDERER
// ══════════════════════════════════════════════════

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/*
  Tree is drawn bottom-up in a 320×280 viewBox.
  Origin: trunk base at (160, 275).

  Level controls:
    0 → just a small stem + 2 tiny leaves
    1 → taller stem + small crown
    2 → trunk + 2 branch pairs + moderate crown
    3 → wider trunk + 3 branch pairs + fuller crown
    4 → thick trunk + 4 branch pairs + dense crown
    5 → ancient: thick trunk + 5 branch pairs + huge crown + roots
*/

function treeRender() {
  treeUpdateUI();
  const svg = document.getElementById("tree-svg");
  if (!svg) return;
  svg.innerHTML = "";

  const { level, health } = treeState;
  const vitality = health / 100;    // 0–1
  const wilt     = 1 - vitality;    // 0=healthy 1=dead

  // ── colour palette driven by health ──
  const trunkLight = `hsl(30,${40 + vitality*20}%,${28 + vitality*8}%)`;
  const trunkDark  = `hsl(28,${35 + vitality*15}%,${18 + vitality*5}%)`;
  const leafHue    = Math.round(60 + vitality * 60);  // yellow(60)→green(120)
  const leafSat    = Math.round(40 + vitality * 45);
  const leafLight  = Math.round(28 + vitality * 22);
  const leafColor  = `hsl(${leafHue},${leafSat}%,${leafLight}%)`;
  const leafColor2 = `hsl(${leafHue+8},${leafSat-10}%,${leafLight+8}%)`;
  const leafEdge   = `hsl(${leafHue-10},${leafSat+10}%,${leafLight-8}%)`;

  // defs: gradients + filters
  const defs = svgEl("defs", {});

  // trunk gradient
  const tg = svgEl("linearGradient", { id:"tg", x1:"0%", y1:"0%", x2:"100%", y2:"0%" });
  tg.appendChild(Object.assign(svgEl("stop",{}), { }));
  const tgS1 = svgEl("stop", { offset:"0%",   "stop-color": trunkDark  });
  const tgS2 = svgEl("stop", { offset:"50%",  "stop-color": trunkLight });
  const tgS3 = svgEl("stop", { offset:"100%", "stop-color": trunkDark  });
  tg.appendChild(tgS1); tg.appendChild(tgS2); tg.appendChild(tgS3);
  defs.appendChild(tg);

  // leaf radial gradient
  const lg = svgEl("radialGradient", { id:"lg", cx:"40%", cy:"35%", r:"60%" });
  const lgS1 = svgEl("stop", { offset:"0%",   "stop-color": leafColor2 });
  const lgS2 = svgEl("stop", { offset:"100%", "stop-color": leafEdge   });
  lg.appendChild(lgS1); lg.appendChild(lgS2);
  defs.appendChild(lg);

  // subtle glow filter for healthy trees
  if (vitality > 0.5) {
    const filter = svgEl("filter", { id:"glow", x:"-20%", y:"-20%", width:"140%", height:"140%" });
    const blur   = svgEl("feGaussianBlur", { stdDeviation: String(vitality * 2), result:"blur" });
    const merge  = svgEl("feMerge", {});
    const mn1    = svgEl("feMergeNode", { in:"blur" });
    const mn2    = svgEl("feMergeNode", { in:"SourceGraphic" });
    merge.appendChild(mn1); merge.appendChild(mn2);
    filter.appendChild(blur); filter.appendChild(merge);
    defs.appendChild(filter);
  }

  svg.appendChild(defs);

  // ── Ground patch ──
  const ground = svgEl("ellipse", {
    cx:"160", cy:"275", rx:String(50 + level*8), ry:"6",
    fill: `hsl(100,${20+vitality*25}%,${10+vitality*8}%)`, opacity:"0.6"
  });
  svg.appendChild(ground);

  // ── Draw by level ──
  if (level === 0) drawSeedling(svg, vitality, leafColor);
  else             drawTree(svg, level, vitality, wilt, leafColor, leafEdge);
}

// ── Level 0: seedling ─────────────────────────────
function drawSeedling(svg, vitality, leafColor) {
  const h = 20 + vitality * 15;
  // stem
  const stem = svgEl("line", {
    x1:"160", y1:"275", x2:"160", y2:String(275 - h),
    stroke: "hsl(30,45%,30%)", "stroke-width":"3", "stroke-linecap":"round"
  });
  svg.appendChild(stem);

  // two tiny leaves
  const lx = 160, ly = 275 - h;
  [[-1,1],[1,-1]].forEach(([dx, side], i) => {
    const lw = 10 + vitality * 8;
    const lh = 7  + vitality * 5;
    const leaf = svgEl("ellipse", {
      cx: String(lx + dx * lw * 0.5),
      cy: String(ly - 3),
      rx: String(lw), ry: String(lh),
      fill: leafColor,
      transform: `rotate(${side * 30} ${lx + dx * lw * 0.5} ${ly - 3})`,
      class: "tree-sway tree-leaf-pop",
      style: `animation-delay:${i*0.15}s`
    });
    svg.appendChild(leaf);
  });

  // soil bump
  const bump = svgEl("ellipse", { cx:"160", cy:"274", rx:"6", ry:"3",
    fill:"hsl(28,40%,22%)" });
  svg.appendChild(bump);
}

// ── Level 1–5: tree ───────────────────────────────
function drawTree(svg, level, vitality, wilt, leafColor, leafEdge) {
  const cx = 160;
  const baseY = 275;

  // config per level
  const cfg = [
    null, // level 0 handled above
    { trunkH:55, trunkW:7,  branchPairs:1, crownR:30, leafCount:14, depth:1 },
    { trunkH:80, trunkW:10, branchPairs:2, crownR:40, leafCount:22, depth:2 },
    { trunkH:100,trunkW:13, branchPairs:3, crownR:50, leafCount:32, depth:2 },
    { trunkH:120,trunkW:16, branchPairs:4, crownR:60, leafCount:45, depth:3 },
    { trunkH:138,trunkW:20, branchPairs:5, crownR:70, leafCount:60, depth:3 },
  ][level];

  const trunkH = cfg.trunkH * (0.75 + vitality * 0.25);
  const trunkTopY = baseY - trunkH;

  // ── Roots (level ≥ 3) ──
  if (level >= 3) {
    const rootCount = 2 + (level - 3);
    for (let i = 0; i < rootCount; i++) {
      const side  = (i % 2 === 0) ? -1 : 1;
      const spread = 18 + i * 7;
      const root = svgEl("path", {
        d: `M ${cx} ${baseY - 4} Q ${cx + side*spread*0.5} ${baseY + 4} ${cx + side*spread} ${baseY + 2}`,
        stroke: "url(#tg)", fill:"none",
        "stroke-width": String(4 - i * 0.5),
        "stroke-linecap":"round", opacity:"0.7"
      });
      svg.appendChild(root);
    }
  }

  // ── Trunk ──
  const trunkPath = svgEl("path", {
    d: `M ${cx - cfg.trunkW} ${baseY}
        C ${cx - cfg.trunkW * 0.8} ${baseY - trunkH*0.4}
          ${cx - cfg.trunkW * 0.4} ${baseY - trunkH*0.7}
          ${cx} ${trunkTopY}
        C ${cx + cfg.trunkW * 0.4} ${baseY - trunkH*0.7}
          ${cx + cfg.trunkW * 0.8} ${baseY - trunkH*0.4}
          ${cx + cfg.trunkW} ${baseY} Z`,
    fill: "url(#tg)",
    class: wilt > 0.6 ? "tree-shake" : ""
  });
  svg.appendChild(trunkPath);

  // ── Bark lines ──
  for (let i = 0; i < 3; i++) {
    const by = baseY - trunkH * (0.2 + i * 0.22);
    const bw = cfg.trunkW * (0.6 - i * 0.1);
    const bark = svgEl("path", {
      d: `M ${cx - bw} ${by} Q ${cx} ${by - 3} ${cx + bw} ${by}`,
      stroke: "hsl(28,30%,15%)", fill:"none",
      "stroke-width":"1", opacity:"0.5"
    });
    svg.appendChild(bark);
  }

  // ── Branch group ──
  const branchGroup = svgEl("g", { class: wilt > 0.4 ? "tree-droop" : "tree-sway-slow" });

  // draw recursive branches + leaves
  drawBranch(
    branchGroup, cx, trunkTopY,
    -90, // straight up in SVG coords (angle from positive-x axis)
    trunkH * 0.45,
    cfg.trunkW * 0.55,
    cfg.depth,
    cfg.branchPairs,
    vitality, wilt, leafColor, leafEdge,
    cfg.leafCount, 0
  );

  svg.appendChild(branchGroup);
}

/*
  Recursive branch drawer.
  x,y       : start point
  angle     : degrees from positive-x, -90=up
  length    : branch length in px
  width     : stroke width
  depth     : recursion depth remaining
  pairsLeft : how many side-branch pairs to sprout
  vitality  : 0–1 health
  wilt      : 0–1 droopiness
*/
function drawBranch(parent, x, y, angle, length, width, depth, pairsLeft, vitality, wilt, leafColor, leafEdge, leafCount, seed) {
  if (length < 6 || depth < 0) {
    // terminal: draw a leaf cluster
    drawLeafCluster(parent, x, y, leafCount > 20 ? 3 : 2, vitality, leafColor, leafEdge, seed);
    return;
  }

  // wilt makes branches droop (angle drifts toward 0°)
  const wiltDroop = wilt * 25;
  const effectiveAngle = angle + (angle < -60 ? wiltDroop : -wiltDroop * 0.3);

  const rad = effectiveAngle * Math.PI / 180;
  const ex  = x + Math.cos(rad) * length;
  const ey  = y + Math.sin(rad) * length;

  // slight curve: control point offset
  const cpx = x + Math.cos(rad) * length * 0.5 + Math.sin(rad) * (width * 1.5);
  const cpy = y + Math.sin(rad) * length * 0.5 - Math.cos(rad) * (width * 1.5);

  const branchEl = svgEl("path", {
    d: `M ${x} ${y} Q ${cpx} ${cpy} ${ex} ${ey}`,
    stroke: `hsl(${25 + vitality*8},${38 + vitality*12}%,${22 + vitality*10}%)`,
    fill: "none",
    "stroke-width": String(width),
    "stroke-linecap": "round"
  });
  parent.appendChild(branchEl);

  if (depth === 0) {
    drawLeafCluster(parent, ex, ey, 2 + Math.floor(vitality * 2), vitality, leafColor, leafEdge, seed);
    return;
  }

  // spawn side branches
  if (pairsLeft > 0) {
    const spread  = 28 + (1 - vitality) * 10; // droopier = more spread
    const midX    = x + Math.cos(rad) * length * 0.55;
    const midY    = y + Math.sin(rad) * length * 0.55;
    const sideLen = length * (0.62 + vitality * 0.08);
    const sideW   = width * 0.68;

    drawBranch(parent, midX, midY, effectiveAngle - spread, sideLen, sideW,
               depth - 1, pairsLeft - 1, vitality, wilt, leafColor, leafEdge, leafCount, seed + 1);
    drawBranch(parent, midX, midY, effectiveAngle + spread, sideLen, sideW,
               depth - 1, pairsLeft - 1, vitality, wilt, leafColor, leafEdge, leafCount, seed + 2);
  }

  // recurse upward
  const continueLen = length * (0.72 + vitality * 0.06);
  drawBranch(parent, ex, ey, effectiveAngle - 5, continueLen, width * 0.72,
             depth - 1, Math.max(0, pairsLeft - 1), vitality, wilt, leafColor, leafEdge, leafCount, seed + 3);
}

// ── Leaf cluster ──────────────────────────────────
function drawLeafCluster(parent, cx, cy, count, vitality, leafColor, leafEdge, seed) {
  const rng = seededRng(seed);
  const r   = 10 + vitality * 8;

  for (let i = 0; i < count; i++) {
    const angle  = (i / count) * Math.PI * 2 + rng() * 0.8;
    const dist   = r * (0.3 + rng() * 0.7);
    const lx     = cx + Math.cos(angle) * dist;
    const ly     = cy + Math.sin(angle) * dist;
    const rx     = 7  + rng() * 7 + vitality * 4;
    const ry     = 5  + rng() * 5 + vitality * 3;
    const rot    = rng() * 60 - 30;
    const opacity = 0.7 + vitality * 0.3;
    const fill   = rng() > 0.5 ? leafColor : leafEdge;
    const delay  = rng() * 0.5;

    const leaf = svgEl("ellipse", {
      cx: String(lx), cy: String(ly),
      rx: String(rx), ry: String(ry),
      fill, opacity: String(opacity),
      transform: `rotate(${rot} ${lx} ${ly})`,
      class: `tree-sway tree-leaf-pop`,
      style: `animation-delay:${delay}s; animation-duration:${3+rng()*2}s`
    });
    parent.appendChild(leaf);
  }
}

// ── Deterministic seeded RNG (mulberry32) ─────────
function seededRng(seed) {
  let s = (seed + 1) * 2654435761 >>> 0;
  return function() {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ── Water drop animation ──────────────────────────
function treeAnimateWater() {
  const svg = document.getElementById("tree-svg");
  if (!svg) return;
  for (let i = 0; i < 4; i++) {
    const drop = svgEl("ellipse", {
      cx: String(130 + Math.random() * 60),
      cy: String(100 + Math.random() * 60),
      rx: "2.5", ry: "4",
      fill: "#7dd3fc", opacity: "0.8",
      class: "tree-water-drop",
      style: `animation-delay:${i * 0.18}s`
    });
    svg.appendChild(drop);
    setTimeout(() => { try { svg.removeChild(drop); } catch {} }, 1200 + i * 180);
  }
}

// ── Shake animation (damage) ──────────────────────
function treeAnimateShake() {
  const svg = document.getElementById("tree-svg");
  if (!svg) return;
  svg.classList.add("tree-shake");
  setTimeout(() => svg.classList.remove("tree-shake"), 600);
}

// ══════════════════════════════════════════════════
//  INTEGRATION WITH app.js
// ══════════════════════════════════════════════════

/*
  Called once after app.js boots.
  1. Checks for overdue chapters across all subjects.
  2. Initial render.
*/
function treeInit() {
  // count overdue chapters: type=chapter, not done, exam not yet passed, daysUntil < 0
  // We use the same helpers from app.js (pad, daysUntil, etc.)
  let overdueCount = 0;
  if (typeof state !== "undefined") {
    state.subjects.forEach(subject => {
      (subject.chapters || []).forEach(ch => {
        if (ch.type === "chapter" && !ch.done) {
          // a chapter is "overdue" if the exam day has passed
          const examDays = daysUntil(subject.date);
          if (examDays < 0) overdueCount++;
        }
      });
    });
  }
  treeApplyOverdueDamage(overdueCount);
  treeRender();
  document.getElementById("tree-status-msg").textContent = treeStatusIdle();
}

/*
  Patch app.js's toggleStudyTask / toggleChapter / toggleSubtopic
  to call treeHeal() after a successful completion.
  We do this by wrapping saveState: whenever state changes and a task
  transitions to done, we award health.

  Simpler approach: expose treeHeal() globally and call it from the
  relevant spots in app.js — but to keep tree.js self-contained we
  monkey-patch the functions after they are defined.
*/
document.addEventListener("DOMContentLoaded", () => {
  // Wait for app.js to fully execute, then patch
  setTimeout(() => {
    // Patch toggleStudyTask
    const origToggleStudyTask = window.toggleStudyTask;
    if (typeof origToggleStudyTask === "function") {
      window.toggleStudyTask = function(task) {
        const wasDone = getTaskDoneState(task);
        origToggleStudyTask(task);
        const isDone = getTaskDoneState(task);
        if (!wasDone && isDone) treeHeal(8, 5);
        if (wasDone && !isDone) treeHurt(4); // un-ticking a task hurts slightly
      };
    }

    // Patch toggleChapter
    const origToggleChapter = window.toggleChapter;
    if (typeof origToggleChapter === "function") {
      window.toggleChapter = function(subjectId, chapterId) {
        const subject = state.subjects.find(s => s.id === subjectId);
        const ch = subject ? subject.chapters.find(c => c.id === chapterId) : null;
        const wasDone = ch ? ch.done : false;
        origToggleChapter(subjectId, chapterId);
        const chAfter = state.subjects.find(s => s.id === subjectId)?.chapters.find(c => c.id === chapterId);
        if (chAfter && !wasDone && chAfter.done) treeHeal(8, 5);
        if (chAfter && wasDone && !chAfter.done) treeHurt(4);
      };
    }

    // Patch toggleSubtopic
    const origToggleSubtopic = window.toggleSubtopic;
    if (typeof origToggleSubtopic === "function") {
      window.toggleSubtopic = function(subjectId, chapterId, subtopicId) {
        const subject = state.subjects.find(s => s.id === subjectId);
        const ch = subject?.chapters.find(c => c.id === chapterId);
        const st = ch?.subtopics?.find(s => s.id === subtopicId);
        const wasDone = st ? st.done : false;
        origToggleSubtopic(subjectId, chapterId, subtopicId);
        const stAfter = state.subjects.find(s => s.id === subjectId)
          ?.chapters.find(c => c.id === chapterId)
          ?.subtopics?.find(s => s.id === subtopicId);
        if (stAfter && !wasDone && stAfter.done) treeHeal(5, 3);
        if (stAfter && wasDone && !stAfter.done) treeHurt(2);
      };
    }

    treeInit();
  }, 0);
});

function getTaskDoneState(task) {
  const subject = state.subjects.find(s => s.id === task.subjectId);
  if (!subject) return false;
  const ch = subject.chapters.find(c => c.id === task.chapterId);
  if (!ch) return false;
  if (task.subtopicId) {
    const st = (ch.subtopics || []).find(s => s.id === task.subtopicId);
    return st ? st.done : false;
  }
  return ch.done;
}

function treeHurt(amount) {
  treeState.health = Math.max(0, treeState.health - amount);
  if (treeState.health <= 0) {
    treeState.health = 30;
    if (treeState.level > 0) { treeState.level--; treeState.xp = 60; }
    treeShowStatus("💀 Tree lost a level!", "hurt");
    treeAnimateShake();
  }
  treeSave(treeState);
  treeRender();
}
