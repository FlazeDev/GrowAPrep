/* ═══════════════════════════════════════════════
   Board Exam Tracker — app.js
═══════════════════════════════════════════════ */

// ── Storage ──────────────────────────────────────
const STORAGE_KEY = "examtracker_v1";
function loadState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { subjects: [] }; }
  catch { return { subjects: [] }; }
}
function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
let state = loadState();

// ── DOM refs ─────────────────────────────────────
const modalOverlay       = document.getElementById("modal-overlay");
const drawerOverlay      = document.getElementById("drawer-overlay");
const chapterEditOverlay = document.getElementById("chapter-edit-overlay");
const studyOverlay       = document.getElementById("study-overlay");  // mobile only, may be null
const admitOverlay       = document.getElementById("admit-overlay");

const btnOpenModal     = document.getElementById("btn-open-modal");
const btnCancel        = document.getElementById("btn-cancel");
const btnSave          = document.getElementById("btn-save");
const btnCloseDrawer   = document.getElementById("btn-close-drawer");
const btnDeleteSubject = document.getElementById("btn-delete-subject");
const btnOpenStudy     = document.getElementById("btn-open-study");   // null on new layout
const btnCloseStudy    = document.getElementById("btn-close-study");  // null on new layout
const btnOpenAdmit     = document.getElementById("btn-open-admit");
const btnGcal          = document.getElementById("btn-gcal");

const inputSubject           = document.getElementById("input-subject");
const inputDate              = document.getElementById("input-date");
const inputTime              = document.getElementById("input-time");
const inputChapters          = document.getElementById("input-chapters");
const inputPreboard          = document.getElementById("input-preboard");
const inputPracticalDate     = document.getElementById("input-practical-date");
const inputResultDate        = document.getElementById("input-result-date");
const inputPracticalPortions = document.getElementById("input-practical-portions");

const subjectList     = document.getElementById("subject-list");
const emptyState      = document.getElementById("empty-state");
const heroCountdown   = document.getElementById("hero-countdown");
const heroSubjectName = document.getElementById("hero-subject-name");
const nextExamLabel   = document.getElementById("next-exam-label");
const drawerTitle     = document.getElementById("drawer-title");
const drawerCountdown = document.getElementById("drawer-countdown");
const drawerProgressFill  = document.getElementById("drawer-progress-fill");
const drawerProgressLabel = document.getElementById("drawer-progress-label");
const chapterList     = document.getElementById("chapter-list");

const ceditTitle        = document.getElementById("cedit-title");
const ceditSubtopicRows = document.getElementById("cedit-subtopic-rows");
const ceditCancel       = document.getElementById("cedit-cancel");
const ceditSave         = document.getElementById("cedit-save");
const impPicker         = document.getElementById("importance-picker");
const btnAddSubtopicRow = document.getElementById("btn-add-subtopic-row");

// ── Intervals / active state ──────────────────────
let countdownInterval = null;
let drawerInterval    = null;
let activeSubjectId   = null;
let activeDrawerTab   = "chapters";
let editingChapterId  = null;
let selectedImportance = "none";
let studyViewDate     = null; // null = today
const expandedChapters = new Set();

// ── Helpers ──────────────────────────────────────
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function parseExamDateTime(subject) {
  return new Date(`${subject.date}T${subject.time || "10:30"}:00`);
}

function timeLeft(target) {
  const diff = target - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, mins: 0, secs: 0, total: 0 };
  return {
    secs:  Math.floor(diff / 1000) % 60,
    mins:  Math.floor(diff / 60000) % 60,
    hours: Math.floor(diff / 3600000) % 24,
    days:  Math.floor(diff / 86400000),
    total: diff,
  };
}

function pad(n) { return String(n).padStart(2, "0"); }

function formatDate(ds) {
  return new Date(ds + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function daysUntil(ds) {
  return Math.ceil((new Date(ds + "T23:59:59") - Date.now()) / 86400000);
}

function escHtml(str) {
  return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

const IMP_COLOR = { low: "var(--imp-low)", medium: "var(--imp-med)", high: "var(--imp-high)" };
function impDotStyle(level) {
  return (!level || level === "none") ? "" : `background:${IMP_COLOR[level]};`;
}

function dateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}
function localToday() { const d = new Date(); d.setHours(0,0,0,0); return d; }
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate()+n); return r; }

// ── Auto tasks ────────────────────────────────────
function withAutoTasks(rawChapters, examDate, preboardDate) {
  const chapters = rawChapters.map(title => ({
    id: uid(), title: title.trim(), done: false,
    type: "chapter", importance: "none", subtopics: [],
  })).filter(c => c.title !== "");

  const target    = new Date(examDate + "T10:00:00");
  const revDate   = new Date(target); revDate.setDate(revDate.getDate() - 2);
  const finalDate = new Date(target); finalDate.setDate(finalDate.getDate() - 1);

  // If preboard exists, insert a preboard-revision marker
  if (preboardDate) {
    chapters.push({
      id: uid(), title: "📋 Pre-board Exam — revision up to this date",
      done: false, type: "preboard", importance: "none", subtopics: [],
      note: formatDate(preboardDate),
    });
  }

  chapters.push({
    id: uid(), title: "📝 Revision Day — revise all chapters",
    done: false, type: "revision", importance: "none", subtopics: [],
    note: revDate.toLocaleDateString("en-IN",{ day:"numeric", month:"short" }),
  });
  chapters.push({
    id: uid(), title: "✅ Final Day Prep — formulas, quick notes, rest",
    done: false, type: "final", importance: "none", subtopics: [],
    note: finalDate.toLocaleDateString("en-IN",{ day:"numeric", month:"short" }),
  });
  return chapters;
}

// ── Upcoming ─────────────────────────────────────
function upcomingSubjects() {
  return state.subjects.filter(s => parseExamDateTime(s) > Date.now())
    .sort((a, b) => parseExamDateTime(a) - parseExamDateTime(b));
}

// ── Progress ─────────────────────────────────────
function calcProgress(subject) {
  const ch = subject.chapters || [];
  const done = ch.filter(c => c.done).length;
  return { pct: ch.length ? Math.round(done / ch.length * 100) : 0, done, total: ch.length };
}

// ── Subject cards ─────────────────────────────────
function renderSubjects() {
  subjectList.innerHTML = "";
  const sorted = [...state.subjects].sort((a,b) => new Date(a.date)-new Date(b.date));

  if (sorted.length === 0) {
    emptyState.classList.remove("hidden");
    heroCountdown.classList.add("hidden");
    nextExamLabel.textContent = "";
    return;
  }
  emptyState.classList.add("hidden");

  sorted.forEach(subject => {
    const prog = calcProgress(subject);
    const days = daysUntil(subject.date);
    const examPast = days < 0;
    let warning = "";
    if (!examPast && days <= 14 && prog.pct < 60) warning = `⚠️ Only ${days}d left — you're at ${prog.pct}% completion`;
    else if (!examPast && days <= 7) warning = `🚨 Exam in ${days} day${days===1?"":"s"}!`;

    // extra badges
    let badges = "";
    if (subject.practicalDate) badges += `<span class="extra-date-chip chip-practical">🔬 Practical ${formatDate(subject.practicalDate)}</span>`;
    if (subject.resultDate)    badges += `<span class="extra-date-chip chip-result">📊 Result ${formatDate(subject.resultDate)}</span>`;
    if (subject.preboardDate)  badges += `<span class="extra-date-chip chip-preboard">📋 Pre-board ${formatDate(subject.preboardDate)}</span>`;

    const li = document.createElement("li");
    li.className = "subject-card"; li.dataset.id = subject.id;
    li.innerHTML = `
      <div class="card-top">
        <span class="card-subject">${escHtml(subject.subject)}</span>
        <span class="card-meta"><span class="card-date">${formatDate(subject.date)}</span><br>
          ${examPast ? "Exam passed" : days===0 ? "Today!" : `${days}d away`}</span>
      </div>
      ${badges ? `<div class="drawer-extra-dates" style="margin-bottom:8px">${badges}</div>` : ""}
      <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${prog.pct}%"></div></div>
      <span class="progress-label">${prog.done} / ${prog.total} tasks done &nbsp;·&nbsp; ${prog.pct}%</span>
      ${warning ? `<div class="card-warning">${warning}</div>` : ""}`;
    li.addEventListener("click", () => openDrawer(subject.id));
    subjectList.appendChild(li);
  });
}

// ── Hero countdown ────────────────────────────────
function startHeroCountdown() {
  clearInterval(countdownInterval);
  const upcoming = upcomingSubjects();
  const next = upcoming[0] || null;
  const after = upcoming[1] || null;
  const heroNextAfter = document.getElementById("hero-next-after");

  if (!next) {
    heroCountdown.classList.add("hidden");
    nextExamLabel.textContent = state.subjects.length ? "All exams have passed." : "";
    heroNextAfter.classList.add("hidden");
    return;
  }

  heroCountdown.classList.remove("hidden");
  heroSubjectName.textContent = `Next: ${next.subject}`;
  nextExamLabel.textContent = `Next exam on ${formatDate(next.date)}`;

  if (after) {
    const gapDays = Math.round((parseExamDateTime(after)-parseExamDateTime(next))/86400000);
    heroNextAfter.textContent = `Then: ${after.subject} on ${formatDate(after.date)} (${gapDays}d later)`;
    heroNextAfter.className = "hero-next-after" + (gapDays<=3 ? " hero-next-after--tight" : "");
    heroNextAfter.classList.remove("hidden");
  } else { heroNextAfter.classList.add("hidden"); }

  function tick() {
    const t = timeLeft(parseExamDateTime(next));
    document.getElementById("cd-days").textContent  = pad(t.days);
    document.getElementById("cd-hours").textContent = pad(t.hours);
    document.getElementById("cd-mins").textContent  = pad(t.mins);
    document.getElementById("cd-secs").textContent  = pad(t.secs);
    if (t.total <= 0) { clearInterval(countdownInterval); renderSubjects(); startHeroCountdown(); }
  }
  tick();
  countdownInterval = setInterval(tick, 1000);
}

// ── Drawer ────────────────────────────────────────
function openDrawer(id) {
  const subject = state.subjects.find(s => s.id === id);
  if (!subject) return;
  activeSubjectId = id; activeDrawerTab = "chapters";
  drawerTitle.textContent = subject.subject;
  renderDrawerContent(subject);
  switchDrawerTab("chapters");

  // show/hide practical tab
  const practicalTab = document.getElementById("tab-practical");
  if (subject.practicalPortions && subject.practicalPortions.length > 0) {
    practicalTab.classList.remove("hidden");
  } else {
    practicalTab.classList.add("hidden");
  }

  // extra date chips
  const extraEl = document.getElementById("drawer-extra-dates");
  let chips = "";
  if (subject.preboardDate)  chips += `<span class="extra-date-chip chip-preboard">📋 Pre-board ${formatDate(subject.preboardDate)}</span>`;
  if (subject.practicalDate) chips += `<span class="extra-date-chip chip-practical">🔬 Practical ${formatDate(subject.practicalDate)}</span>`;
  if (subject.resultDate)    chips += `<span class="extra-date-chip chip-result">📊 Result ${formatDate(subject.resultDate)}</span>`;
  extraEl.innerHTML = chips;

  drawerOverlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  clearInterval(drawerInterval);
  drawerInterval = setInterval(() => {
    const s = state.subjects.find(s => s.id === id); if (s) updateDrawerCountdown(s);
  }, 1000);
}

function updateDrawerCountdown(subject) {
  const t = timeLeft(parseExamDateTime(subject));
  drawerCountdown.textContent = t.total <= 0 ? "Exam has passed."
    : `${pad(t.days)}d ${pad(t.hours)}h ${pad(t.mins)}m ${pad(t.secs)}s until exam`;
}

function renderDrawerContent(subject) {
  updateDrawerCountdown(subject);
  const prog = calcProgress(subject);
  drawerProgressFill.style.width  = prog.pct + "%";
  drawerProgressLabel.textContent = `${prog.done} of ${prog.total} tasks done — ${prog.pct}% complete`;
  chapterList.innerHTML = "";
  if (activeDrawerTab === "plan")       renderPlan(subject);
  if (activeDrawerTab === "practical")  renderPracticalPanel(subject);

  (subject.chapters || []).forEach(ch => {
    const isExpanded = expandedChapters.has(ch.id);
    const block = document.createElement("li");
    block.className = "chapter-block" + (ch.done?" done":"") + (isExpanded?" expanded":"");
    block.dataset.chapterId = ch.id;

    const dotStyle = ch.importance && ch.importance!=="none" ? `style="${impDotStyle(ch.importance)}"` : "";
    const dotClass = ch.importance && ch.importance!=="none" ? `imp-${ch.importance}` : "imp-none";
    const stCount = (ch.subtopics||[]).length;
    const stDone  = (ch.subtopics||[]).filter(s=>s.done).length;
    const stHint  = stCount>0 ? `<span class="chapter-subtopic-hint">${stDone}/${stCount} sub-topics done</span>` : "";
    let tag = "";
    if (ch.type==="revision")  tag = `<span class="chapter-tag tag-revision">Revision</span>`;
    if (ch.type==="final")     tag = `<span class="chapter-tag tag-final">Final Prep</span>`;
    if (ch.type==="preboard")  tag = `<span class="chapter-tag tag-revision">Pre-board</span>`;

    block.innerHTML = `
      <div class="chapter-row">
        <div class="chapter-check" data-action="toggle">${ch.done?"✓":""}</div>
        <span class="chapter-imp-dot ${dotClass}" ${dotStyle}></span>
        <div class="chapter-name-wrap" data-action="expand">
          <span class="chapter-name">${escHtml(ch.title)}</span>${stHint}
        </div>
        <div class="chapter-row-right">
          ${tag}
          ${ch.type==="chapter" ? `<button class="btn-edit-chapter" data-action="edit" title="Edit">✏️</button>` : ""}
          ${ch.type==="chapter" ? `<span class="chapter-chevron">›</span>` : ""}
        </div>
      </div>
      <ul class="subtopic-panel">${renderSubtopics(ch)}</ul>`;

    block.addEventListener("click", e => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (action==="toggle") { toggleChapter(subject.id, ch.id); return; }
      if (action==="edit")   { e.stopPropagation(); openChapterEdit(subject.id, ch.id); return; }
      if (action==="expand" || e.target.closest(".chapter-chevron")) {
        if (ch.type!=="chapter") return; toggleExpand(ch.id); return;
      }
    });
    chapterList.appendChild(block);
  });
}

function renderSubtopics(ch) {
  const subs = ch.subtopics || [];
  if (subs.length === 0) return `<li class="subtopic-empty">No sub-topics yet — tap ✏️ to add some.</li>`;
  return subs.map(st => {
    const pomos = st.pomodoros || 1;
    return `
      <li class="subtopic-item${st.done?" done":""}" data-subtopic-id="${st.id}">
        <div class="subtopic-check">${st.done?"✓":""}</div>
        <span class="subtopic-name">${escHtml(st.title)}</span>
        <span class="subtopic-pomo-badge">🍅 ×${pomos}</span>
      </li>`;
  }).join("");
}

function toggleExpand(chapterId) {
  expandedChapters.has(chapterId) ? expandedChapters.delete(chapterId) : expandedChapters.add(chapterId);
  const subject = state.subjects.find(s => s.id===activeSubjectId);
  if (subject) renderDrawerContent(subject);
}

function closeDrawer() {
  drawerOverlay.classList.add("hidden");
  document.body.style.overflow = "";
  clearInterval(drawerInterval);
  activeSubjectId = null; activeDrawerTab = "chapters"; expandedChapters.clear();
}

function toggleChapter(subjectId, chapterId) {
  const subject = state.subjects.find(s=>s.id===subjectId); if(!subject) return;
  const ch = subject.chapters.find(c=>c.id===chapterId); if(!ch) return;
  ch.done = !ch.done; saveState(state); renderDrawerContent(subject); renderSubjects();
}

function toggleSubtopic(subjectId, chapterId, subtopicId) {
  const subject = state.subjects.find(s=>s.id===subjectId); if(!subject) return;
  const ch = subject.chapters.find(c=>c.id===chapterId); if(!ch) return;
  const st = (ch.subtopics||[]).find(s=>s.id===subtopicId); if(!st) return;
  st.done = !st.done; saveState(state); renderDrawerContent(subject);
}

// ── Tab switcher ─────────────────────────────────
function switchDrawerTab(tab) {
  activeDrawerTab = tab;
  document.querySelectorAll(".drawer-tab").forEach(btn => btn.classList.toggle("active", btn.dataset.tab===tab));
  document.getElementById("drawer-panel-chapters").classList.toggle("hidden",  tab!=="chapters");
  document.getElementById("drawer-panel-plan").classList.toggle("hidden",      tab!=="plan");
  document.getElementById("drawer-panel-practical").classList.toggle("hidden", tab!=="practical");
  if (tab==="plan" && activeSubjectId) {
    const subject = state.subjects.find(s=>s.id===activeSubjectId);
    if (subject) renderPlan(subject);
  }
  if (tab==="practical" && activeSubjectId) {
    const subject = state.subjects.find(s=>s.id===activeSubjectId);
    if (subject) renderPracticalPanel(subject);
  }
}

// ── Chapter edit panel ────────────────────────────
function openChapterEdit(subjectId, chapterId) {
  const subject = state.subjects.find(s=>s.id===subjectId); if(!subject) return;
  const ch = subject.chapters.find(c=>c.id===chapterId); if(!ch) return;
  activeSubjectId = subjectId; editingChapterId = chapterId;
  ceditTitle.textContent = `Edit: ${ch.title}`;
  selectedImportance = ch.importance || "none";
  updateImpPicker(selectedImportance);
  buildSubtopicRows(ch.subtopics || []);
  chapterEditOverlay.classList.remove("hidden");
}

function buildSubtopicRows(subtopics) {
  ceditSubtopicRows.innerHTML = "";
  subtopics.forEach(st => addSubtopicRow(st.title, st.pomodoros || 1, st.id, st.done));
}

function addSubtopicRow(title = "", pomodoros = 1, id = null, done = false) {
  const rowId = id || uid();
  const row = document.createElement("div");
  row.className = "subtopic-row";
  row.dataset.stId   = rowId;
  row.dataset.stDone = done ? "1" : "0";
  row.innerHTML = `
    <input type="text" class="st-title-input" placeholder="Sub-topic name" value="${escHtml(title)}">
    <div class="pomo-stepper">
      <button class="pomo-stepper-btn" data-action="dec">−</button>
      <span class="pomo-stepper-count"><span class="pomo-stepper-icon">🍅</span> <span class="pomo-count-val">${pomodoros}</span></span>
      <button class="pomo-stepper-btn" data-action="inc">+</button>
    </div>
    <button class="btn-remove-subtopic" title="Remove">✕</button>`;
  row.querySelector("[data-action='dec']").addEventListener("click", () => {
    const el = row.querySelector(".pomo-count-val");
    el.textContent = Math.max(1, parseInt(el.textContent) - 1);
  });
  row.querySelector("[data-action='inc']").addEventListener("click", () => {
    const el = row.querySelector(".pomo-count-val");
    el.textContent = Math.min(20, parseInt(el.textContent) + 1);
  });
  row.querySelector(".btn-remove-subtopic").addEventListener("click", () => row.remove());
  ceditSubtopicRows.appendChild(row);
}

function updateImpPicker(level) {
  document.querySelectorAll(".imp-btn").forEach(btn => {
    btn.className = "imp-btn";
    if (btn.dataset.level === level) btn.classList.add(`selected-${level}`);
  });
}

function saveChapterEdit() {
  const subject = state.subjects.find(s=>s.id===activeSubjectId); if(!subject) return;
  const ch = subject.chapters.find(c=>c.id===editingChapterId); if(!ch) return;
  ch.importance = selectedImportance;
  const existing = ch.subtopics || [];
  ch.subtopics = [];
  ceditSubtopicRows.querySelectorAll(".subtopic-row").forEach(row => {
    const title = row.querySelector(".st-title-input").value.trim();
    if (!title) return;
    const pomodoros = parseInt(row.querySelector(".pomo-count-val").textContent) || 1;
    const stId = row.dataset.stId;
    const prev = existing.find(s => s.id === stId);
    ch.subtopics.push({ id: stId, title, pomodoros, done: prev ? prev.done : false });
  });
  saveState(state); closeChapterEdit();
  const updatedSubject = state.subjects.find(s=>s.id===activeSubjectId);
  if (updatedSubject) { renderDrawerContent(updatedSubject); renderSubjects(); }
}

function closeChapterEdit() {
  chapterEditOverlay.classList.add("hidden"); editingChapterId = null;
}

// ── Delete subject ────────────────────────────────
function deleteSubject(id) {
  if (!confirm("Delete this subject and all its chapters?")) return;
  state.subjects = state.subjects.filter(s=>s.id!==id);
  saveState(state); closeDrawer(); renderSubjects(); startHeroCountdown();
}

// ── Save new subject ──────────────────────────────
function saveSubject() {
  const subject  = inputSubject.value.trim();
  const date     = inputDate.value;
  const time     = inputTime.value || "10:30";
  const preboard = inputPreboard.value || null;
  const practicalDate  = inputPracticalDate.value || null;
  const resultDate     = inputResultDate.value || null;
  const rawChapters    = inputChapters.value.split("\n").map(l=>l.trim()).filter(l=>l!=="");
  const rawPracticals  = inputPracticalPortions.value.split("\n").map(l=>l.trim()).filter(l=>l!=="");

  if (!subject) { shake(inputSubject); return; }
  if (!date)    { shake(inputDate);    return; }

  const chapters = withAutoTasks(rawChapters, date, preboard);
  const practicalPortions = rawPracticals.map(title => ({
    id: uid(), title, done: false, type: "practical", importance: "low", subtopics: [],
  }));

  state.subjects.push({
    id: uid(), subject, date, time,
    preboardDate: preboard,
    practicalDate, resultDate,
    chapters,
    practicalPortions,
  });
  saveState(state); closeModal(); renderSubjects(); startHeroCountdown();
}

function openModal() {
  inputSubject.value=""; inputDate.value=""; inputTime.value="10:30";
  inputChapters.value=""; inputPreboard.value="";
  inputPracticalDate.value=""; inputResultDate.value="";
  inputPracticalPortions.value="";
  modalOverlay.classList.remove("hidden"); document.body.style.overflow="hidden";
  setTimeout(()=>inputSubject.focus(),50);
}
function closeModal() { modalOverlay.classList.add("hidden"); document.body.style.overflow=""; }

function shake(el) {
  el.style.outline = "2px solid var(--danger)";
  el.animate([{transform:"translateX(0)"},{transform:"translateX(-6px)"},{transform:"translateX(6px)"},{transform:"translateX(0)"}],{duration:300})
    .onfinish = () => { el.style.outline=""; };
  el.focus();
}

// ═══════════════════════════════════════════════
//  PLANNER ENGINE
// ═══════════════════════════════════════════════
const IMP_MULT = { high:3, medium:2, low:1, none:1.5 };

function chapterWeight(ch) {
  const base = 1 + (ch.subtopics||[]).length;
  return base * (IMP_MULT[ch.importance] ?? 1.5);
}

/*
  buildPlan respects preboardDate:
  Phase 1: today → preboardDate−1  → schedule new chapters
  Phase 2: preboardDate → examDate−3 → revision-only tasks (no new chapters)
  If no preboardDate, original behaviour.
*/
function buildPlan(subject) {
  const examDate  = new Date(subject.date + "T00:00:00");
  const today     = localToday();

  // effective window end: 3 days before exam
  const windowEnd = addDays(examDate, -3);

  const pending = (subject.chapters||[]).filter(ch=>ch.type==="chapter"&&!ch.done);
  const done    = (subject.chapters||[]).filter(ch=>ch.type==="chapter"&&ch.done);

  if (examDate < today) return { status:"past" };

  // preboard splits the window
  const preboardDate = subject.preboardDate ? new Date(subject.preboardDate + "T00:00:00") : null;

  // study window for new content: today → min(preboardDate−1, windowEnd)
  const contentEnd = preboardDate && preboardDate < windowEnd
    ? addDays(preboardDate, -1)
    : windowEnd;

  const studyDays = [];
  let cursor = new Date(today);
  while (cursor <= contentEnd) { studyDays.push(new Date(cursor)); cursor=addDays(cursor,1); }

  // revision-only days: preboardDate → windowEnd
  const revOnlyDays = [];
  if (preboardDate && preboardDate <= windowEnd) {
    let rc = new Date(preboardDate);
    while (rc <= windowEnd) { revOnlyDays.push(new Date(rc)); rc=addDays(rc,1); }
  }

  if (studyDays.length===0 && pending.length>0) {
    return { status:"tight", pending, done, examDate, revDate:addDays(examDate,-2), finalDate:addDays(examDate,-1), revOnlyDays };
  }
  if (pending.length===0) {
    return { status:"complete", done, examDate, revDate:addDays(examDate,-2), finalDate:addDays(examDate,-1), revOnlyDays };
  }

  pending.sort((a,b) => chapterWeight(b)-chapterWeight(a));
  const totalWeight = pending.reduce((s,ch)=>s+chapterWeight(ch),0);
  const dailyCap    = studyDays.length > 0 ? totalWeight / studyDays.length : totalWeight;
  const schedule    = studyDays.map(d=>({ date:new Date(d), chapters:[] }));
  let dayIdx=0, dayLoad=0;

  for (const ch of pending) {
    const w = chapterWeight(ch);
    schedule[dayIdx].chapters.push({ ch, weight:w });
    dayLoad += w;
    if (dayLoad >= dailyCap && dayIdx < schedule.length-1) { dayIdx++; dayLoad=0; }
  }

  return {
    status:"ok", schedule, done, examDate,
    revDate:addDays(examDate,-2), finalDate:addDays(examDate,-1),
    revOnlyDays, totalWeight, dailyCap, preboardDate,
  };
}

function renderPlan(subject) {
  const out   = document.getElementById("plan-output");
  const plan  = buildPlan(subject);
  const today = localToday();
  out.innerHTML = "";

  if (plan.status==="past") { out.innerHTML=`<div class="plan-empty">📅 This exam has already passed.</div>`; return; }
  if (plan.status==="complete") {
    let html = `<div class="plan-done-banner">🎉 All chapters done! Just revision and final prep left.</div>`;
    if (plan.revOnlyDays && plan.revOnlyDays.length) html += renderRevOnlyDays(plan.revOnlyDays, subject);
    html += renderFixedDays(plan);
    out.innerHTML = html; return;
  }
  if (plan.status==="tight") {
    out.innerHTML=`<div class="plan-overdue-banner">⚠️ Less than 3 days to the exam. Focus on what you can:<br><strong>${plan.pending.map(c=>escHtml(c.title)).join(", ")}</strong></div>${renderFixedDays(plan)}`;
    return;
  }

  let html = "";
  const overdue = plan.schedule.filter(day=>day.date<today&&day.chapters.length>0);
  if (overdue.length>0) {
    const oc = overdue.flatMap(d=>d.chapters);
    html += `<div class="plan-overdue-banner">⚠️ You're behind — ${oc.length} chapter${oc.length>1?"s":""} from past days still pending.</div>`;
  }

  plan.schedule.forEach(day => {
    if (!day.chapters.length) return;
    const ds = dateStr(day.date);
    const isToday = ds===dateStr(today);
    const isPast  = day.date < today;
    const label   = isToday ? "Today" : day.date.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    const labelClass = isToday?"today-label":isPast?"overdue-label":"";

    const taskRows = day.chapters.map(({ch}) => {
      const dotClass = `imp-${ch.importance||"none"}`;
      const subs = ch.subtopics||[];
      const totalPomos = subs.reduce((s,st)=>s+(st.pomodoros||1),0);
      const pillsHtml = subs.length ? `<div class="plan-subtopics">${subs.map(st=>{
        const pomos = st.pomodoros||1;
        return `<span class="plan-subtopic-pill${st.done?" done-pill":""}">${escHtml(st.title)}<span class="plan-subtopic-pomo">🍅×${pomos}</span></span>`;
      }).join("")}</div>` : "";
      const pomoTotal = totalPomos>0 ? `<span style="font-size:.72rem;color:var(--pomo);margin-left:6px">🍅×${totalPomos}</span>` : "";
      return `<li class="plan-task">
        <span class="plan-task-dot ${dotClass}"></span>
        <div class="plan-task-body">
          <span class="plan-task-title">${escHtml(ch.title)}${pomoTotal}</span>${pillsHtml}
        </div></li>`;
    }).join("");

    html += `<div class="plan-day">
      <div class="plan-day-header">
        <span class="plan-day-label ${labelClass}">${escHtml(label)}</span>
        <span class="plan-day-load">${day.chapters.length} chapter${day.chapters.length>1?"s":""}</span>
      </div>
      <ul class="plan-tasks">${taskRows}</ul></div>`;
  });

  if (plan.done.length>0) {
    html += `<div class="plan-day"><div class="plan-day-header"><span class="plan-day-label">✓ Completed</span><span class="plan-day-load">${plan.done.length} done</span></div>
      <ul class="plan-tasks">${plan.done.map(ch=>`<li class="plan-task"><span class="plan-task-dot imp-none"></span><div class="plan-task-body"><span class="plan-task-title done-task">${escHtml(ch.title)}</span></div></li>`).join("")}</ul></div>`;
  }

  // preboard marker
  if (plan.preboardDate) {
    const pbl = plan.preboardDate.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    html += `<div class="plan-day"><div class="plan-day-header" style="background:rgba(108,99,255,.15)">
      <span class="plan-day-label" style="color:var(--accent2)">📋 ${pbl} — Pre-board Exam</span></div></div>`;
  }

  if (plan.revOnlyDays && plan.revOnlyDays.length) html += renderRevOnlyDays(plan.revOnlyDays, subject);
  html += renderFixedDays(plan);
  out.innerHTML = html;
}

function renderRevOnlyDays(days, subject) {
  // After preboard: each day gets "Revise all done chapters"
  return days.map(d => {
    const label = d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    return `<div class="plan-day"><div class="plan-day-header" style="background:rgba(167,139,250,.1)">
      <span class="plan-day-label" style="color:var(--accent2)">${label}</span>
      <span class="plan-day-load">Revision</span></div>
      <ul class="plan-tasks"><li class="plan-task-special">🔄 Revise completed chapters</li></ul></div>`;
  }).join("");
}

function renderFixedDays(plan) {
  const revLabel   = plan.revDate.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
  const finalLabel = plan.finalDate.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
  const examLabel  = plan.examDate.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
  return `
    <div class="plan-day"><div class="plan-day-header"><span class="plan-day-label">${revLabel}</span><span class="plan-day-load">Revision</span></div><ul class="plan-tasks"><li class="plan-task-special">📝 Revise all chapters from start</li></ul></div>
    <div class="plan-day"><div class="plan-day-header"><span class="plan-day-label">${finalLabel}</span><span class="plan-day-load">Final Prep</span></div><ul class="plan-tasks"><li class="plan-task-special">✅ Formulas, quick notes, early rest</li></ul></div>
    <div class="plan-day"><div class="plan-day-header" style="background:rgba(108,99,255,.2)"><span class="plan-day-label" style="color:var(--accent2)">🎓 ${examLabel} — Exam Day</span></div></div>`;
}

// ── Practical plan panel ──────────────────────────
function buildPracticalPlan(subject) {
  const portions = subject.practicalPortions || [];
  if (!subject.practicalDate) return { status: "nodatae" };
  const examDate  = new Date(subject.practicalDate + "T00:00:00");
  const today     = localToday();
  if (examDate < today) return { status: "past" };

  const pending = portions.filter(p=>!p.done);
  const done    = portions.filter(p=>p.done);
  const windowEnd = addDays(examDate, -1);

  const studyDays = [];
  let cursor = new Date(today);
  while (cursor <= windowEnd) { studyDays.push(new Date(cursor)); cursor=addDays(cursor,1); }

  if (studyDays.length===0 || pending.length===0) {
    return { status: pending.length===0 ? "complete" : "tight", pending, done, examDate };
  }

  const dailyCap = pending.length / studyDays.length;
  const schedule = studyDays.map(d=>({ date:new Date(d), portions:[] }));
  let dayIdx=0, dayLoad=0;

  for (const p of pending) {
    schedule[dayIdx].portions.push(p);
    dayLoad++;
    if (dayLoad >= dailyCap && dayIdx < schedule.length-1) { dayIdx++; dayLoad=0; }
  }
  return { status:"ok", schedule, done, examDate };
}

function renderPracticalPanel(subject) {
  const out = document.getElementById("practical-output");
  out.innerHTML = "";

  const portions = subject.practicalPortions || [];

  if (!subject.practicalDate) {
    out.innerHTML = `<div class="plan-empty">No practical exam date set.<br>Edit this subject to add one.</div>`;
    return;
  }

  const plan = buildPracticalPlan(subject);
  const today = localToday();

  out.innerHTML = `<div class="practical-info">
    🔬 <strong>Practical exam: ${formatDate(subject.practicalDate)}</strong><br>
    Priority is always <strong>Low</strong> — focus on main exam first.
  </div>`;

  if (plan.status==="past")     { out.innerHTML += `<div class="plan-empty">Practical exam has passed.</div>`; return; }
  if (plan.status==="nodatae")  { return; }
  if (plan.status==="complete") { out.innerHTML += `<div class="plan-done-banner">🎉 All practicals done!</div>`; return; }
  if (plan.status==="tight")    {
    out.innerHTML += `<div class="plan-overdue-banner">⚠️ Less than 1 day — go through: ${plan.pending.map(p=>escHtml(p.title)).join(", ")}</div>`; return;
  }

  let html = "";
  plan.schedule.forEach(day => {
    if (!day.portions.length) return;
    const ds = dateStr(day.date);
    const isToday = ds===dateStr(today);
    const isPast  = day.date < today;
    const label = isToday ? "Today" : day.date.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    const labelClass = isToday?"today-label":isPast?"overdue-label":"";

    const rows = day.portions.map(p => `
      <li class="plan-task">
        <span class="plan-task-dot imp-low"></span>
        <div class="plan-task-body"><span class="plan-task-title">${escHtml(p.title)}</span></div>
      </li>`).join("");

    html += `<div class="plan-day">
      <div class="plan-day-header">
        <span class="plan-day-label ${labelClass}">${label}</span>
        <span class="plan-day-load">${day.portions.length} portion${day.portions.length>1?"s":""}</span>
      </div>
      <ul class="plan-tasks">${rows}</ul></div>`;
  });

  if (plan.done.length>0) {
    html += `<div class="plan-day"><div class="plan-day-header"><span class="plan-day-label">✓ Done</span></div>
      <ul class="plan-tasks">${plan.done.map(p=>`<li class="plan-task"><span class="plan-task-dot imp-none"></span><div class="plan-task-body"><span class="plan-task-title done-task">${escHtml(p.title)}</span></div></li>`).join("")}</ul></div>`;
  }

  out.innerHTML += html;

  // tick practical portions from the panel
  out.querySelectorAll(".plan-task").forEach((row, i) => {
    const allPortions = plan.schedule.flatMap(d=>d.portions);
    if (i >= allPortions.length) return;
    const portion = allPortions[i];
    row.style.cursor = "pointer";
    row.addEventListener("click", () => {
      const s = state.subjects.find(x=>x.id===activeSubjectId); if(!s) return;
      const pp = (s.practicalPortions||[]).find(x=>x.id===portion.id); if(!pp) return;
      pp.done = !pp.done;
      saveState(state); renderPracticalPanel(s);
    });
  });
}

// ═══════════════════════════════════════════════
//  ADMIT CARD
// ═══════════════════════════════════════════════
const ADMIT_KEY = "examtracker_admit";

function admitLoad() {
  try { return JSON.parse(localStorage.getItem(ADMIT_KEY)) || null; } catch { return null; }
}
function admitSave(data) { localStorage.setItem(ADMIT_KEY, JSON.stringify(data)); }
function admitDelete()   { localStorage.removeItem(ADMIT_KEY); }

function openAdmitOverlay() {
  const stored = admitLoad();
  const uploadArea = document.getElementById("admit-upload-area");
  const storedDiv  = document.getElementById("admit-stored");
  if (stored) {
    uploadArea.classList.add("hidden");
    storedDiv.classList.remove("hidden");
    document.getElementById("admit-filename").textContent = stored.name;
  } else {
    uploadArea.classList.remove("hidden");
    storedDiv.classList.add("hidden");
  }
  admitOverlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeAdmitOverlay() {
  admitOverlay.classList.add("hidden");
  document.body.style.overflow = "";
}

function handleAdmitUpload(file) {
  if (!file || file.type !== "application/pdf") {
    alert("Please upload a PDF file."); return;
  }
  if (file.size > 5 * 1024 * 1024) {
    alert("File is too large (max 5 MB)."); return;
  }
  const reader = new FileReader();
  reader.onload = e => {
    admitSave({ name: file.name, data: e.target.result });
    openAdmitOverlay();
  };
  reader.readAsDataURL(file);
}

// ═══════════════════════════════════════════════
//  GOOGLE CALENDAR — .ics EXPORT
// ═══════════════════════════════════════════════
function icsDate(d) {
  // all-day event date in YYYYMMDD
  return `${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}`;
}

function icsEscape(s) {
  return String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
}

function buildICS() {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BoardExamTracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  const uid_base = Date.now();
  let eventIdx = 0;

  state.subjects.forEach(subject => {
    const plan = buildPlan(subject);

    // study days
    if (plan.status === "ok") {
      plan.schedule.forEach(day => {
        if (!day.chapters.length) return;
        const label = day.chapters.map(e => e.ch.title).join(", ");
        const start = icsDate(day.date);
        const end   = icsDate(addDays(day.date, 1));
        lines.push(
          "BEGIN:VEVENT",
          `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
          `DTSTART;VALUE=DATE:${start}`,
          `DTEND;VALUE=DATE:${end}`,
          `SUMMARY:${icsEscape(`📚 ${subject.subject}: ${day.chapters.length} chapter(s)`)}`,
          `DESCRIPTION:${icsEscape(label)}`,
          "END:VEVENT"
        );
      });

      // revision days after preboard
      if (plan.revOnlyDays) {
        plan.revOnlyDays.forEach(d => {
          const start = icsDate(d);
          const end   = icsDate(addDays(d, 1));
          lines.push(
            "BEGIN:VEVENT",
            `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
            `DTSTART;VALUE=DATE:${start}`,
            `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${icsEscape(`🔄 ${subject.subject}: Revision`)}`,
            `DESCRIPTION:Revise all completed chapters`,
            "END:VEVENT"
          );
        });
      }
    }

    // fixed days
    const examDate  = new Date(subject.date + "T00:00:00");
    const revDate   = addDays(examDate, -2);
    const finalDate = addDays(examDate, -1);
    [
      { d: revDate,   s: `📝 ${subject.subject}: Revision Day`,   desc: "Revise all chapters from start" },
      { d: finalDate, s: `✅ ${subject.subject}: Final Day Prep`,  desc: "Formulas, quick notes, early rest" },
      { d: examDate,  s: `🎓 ${subject.subject} EXAM`,             desc: `Exam at ${subject.time||"10:30"}` },
    ].forEach(ev => {
      lines.push(
        "BEGIN:VEVENT",
        `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
        `DTSTART;VALUE=DATE:${icsDate(ev.d)}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(ev.d,1))}`,
        `SUMMARY:${icsEscape(ev.s)}`,
        `DESCRIPTION:${icsEscape(ev.desc)}`,
        "END:VEVENT"
      );
    });

    // practical
    if (subject.practicalDate) {
      lines.push(
        "BEGIN:VEVENT",
        `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
        `DTSTART;VALUE=DATE:${icsDate(new Date(subject.practicalDate+"T00:00:00"))}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(new Date(subject.practicalDate+"T00:00:00"),1))}`,
        `SUMMARY:${icsEscape(`🔬 ${subject.subject}: Practical Exam`)}`,
        `DESCRIPTION:Practical exam`,
        "END:VEVENT"
      );
    }

    // result
    if (subject.resultDate) {
      lines.push(
        "BEGIN:VEVENT",
        `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
        `DTSTART;VALUE=DATE:${icsDate(new Date(subject.resultDate+"T00:00:00"))}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(new Date(subject.resultDate+"T00:00:00"),1))}`,
        `SUMMARY:${icsEscape(`📊 ${subject.subject}: Result Day`)}`,
        `DESCRIPTION:Result announcement`,
        "END:VEVENT"
      );
    }

    // preboard
    if (subject.preboardDate) {
      lines.push(
        "BEGIN:VEVENT",
        `UID:bex-${uid_base}-${eventIdx++}@examtracker`,
        `DTSTART;VALUE=DATE:${icsDate(new Date(subject.preboardDate+"T00:00:00"))}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(new Date(subject.preboardDate+"T00:00:00"),1))}`,
        `SUMMARY:${icsEscape(`📋 ${subject.subject}: Pre-board / Revision Exam`)}`,
        `DESCRIPTION:Pre-board or revision exam`,
        "END:VEVENT"
      );
    }
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function downloadICS() {
  if (state.subjects.length === 0) {
    showToast("No subjects to export yet."); return;
  }
  const ics  = buildICS();
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = "board_exam_schedule.ics";
  a.click();
  URL.revokeObjectURL(url);

  showToast("📅 .ics file downloaded!\nOpen it to import into Google Calendar, Apple Calendar, or Outlook.");
}

function showToast(msg) {
  const existing = document.querySelector(".gcal-toast");
  if (existing) existing.remove();
  const el = document.createElement("div");
  el.className = "gcal-toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// ═══════════════════════════════════════════════
//  STUDY MODE — DATE BROWSING
// ═══════════════════════════════════════════════
function getViewDate() {
  return studyViewDate || localToday();
}

function setViewDate(d) {
  studyViewDate = new Date(d);
  studyViewDate.setHours(0,0,0,0);
  const inp = document.getElementById("study-date-pick");
  inp.value = dateStr(studyViewDate);
  const isToday = dateStr(studyViewDate) === dateStr(localToday());
  document.getElementById("study-tasks-title").textContent = isToday ? "Today's Tasks" : `Tasks for ${studyViewDate.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"})}`;
  renderStudyTasks();
}

function getTasksForDate(targetDate) {
  const tds  = dateStr(targetDate);
  const tasks = [];

  state.subjects.forEach(subject => {
    const plan = buildPlan(subject);
    if (plan.status !== "ok") return;

    const entry = plan.schedule.find(d => dateStr(d.date) === tds);
    if (!entry) return;

    entry.chapters.forEach(({ ch }) => {
      const subs = ch.subtopics || [];
      if (subs.length === 0) {
        tasks.push({
          subjectId: subject.id, subjectName: subject.subject,
          chapterId: ch.id, subtopicId: null,
          label: ch.title, subLabel: null,
          pomodoros: 1, done: ch.done, importance: ch.importance,
        });
      } else {
        subs.forEach(st => {
          tasks.push({
            subjectId: subject.id, subjectName: subject.subject,
            chapterId: ch.id, subtopicId: st.id,
            label: ch.title, subLabel: st.title,
            pomodoros: st.pomodoros || 1,
            done: st.done, importance: ch.importance,
          });
        });
      }
    });
  });

  return tasks;
}

// keep getTodayTasks for pomodoro goal
function getTodayTasks() { return getTasksForDate(localToday()); }

let focusedTaskKey = null;
function taskKey(t) { return `${t.chapterId}:${t.subtopicId||""}`; }

function openStudyMode() {
  studyViewDate = null;
  const inp = document.getElementById("study-date-pick");
  if (inp) inp.value = dateStr(localToday());
  renderStudyTasks();
  renderGoalWidget();
  if (studyOverlay) {
    studyOverlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }
  pomoReset();
}

function closeStudyMode() {
  if (studyOverlay) {
    studyOverlay.classList.add("hidden");
    document.body.style.overflow = "";
  }
  pomoPause();
  renderSubjects();
}

function renderStudyTasks() {
  const viewDate = getViewDate();
  const tasks    = getTasksForDate(viewDate);
  const listEl   = document.getElementById("study-task-list");
  const countEl  = document.getElementById("study-tasks-count");

  if (tasks.length === 0) {
    listEl.innerHTML = `<div class="study-empty">🎉 Nothing scheduled for this day!<br>Either all done or no plan covers this date.</div>`;
    countEl.textContent = "";
    return;
  }

  const doneCount = tasks.filter(t=>t.done).length;
  countEl.textContent = `${doneCount}/${tasks.length} done`;

  const groups = {};
  tasks.forEach(t => {
    if (!groups[t.subjectId]) groups[t.subjectId] = { name: t.subjectName, tasks: [] };
    groups[t.subjectId].tasks.push(t);
  });

  listEl.innerHTML = "";
  Object.values(groups).forEach(group => {
    const groupEl = document.createElement("div");
    groupEl.className = "study-subject-group";
    const labelEl = document.createElement("div");
    labelEl.className = "study-subject-label";
    labelEl.textContent = group.name;
    groupEl.appendChild(labelEl);

    group.tasks.forEach(t => {
      const key = taskKey(t);
      const isFocused = focusedTaskKey === key;
      const impColor = t.importance && t.importance!=="none" ? IMP_COLOR[t.importance] : "var(--muted)";

      const item = document.createElement("div");
      item.className = "study-task-item" + (t.done?" task-done":"") + (isFocused?" focused":"");
      item.innerHTML = `
        <div class="study-task-check">${t.done?"✓":""}</div>
        <div class="study-task-body">
          <div class="study-task-name">${escHtml(t.label)}</div>
          ${t.subLabel ? `<div class="study-task-sub">${escHtml(t.subLabel)}</div>` : ""}
        </div>
        <div class="study-task-right">
          <span class="study-pomo-count">🍅 ×${t.pomodoros}</span>
          <span class="study-imp-dot" style="background:${impColor}"></span>
        </div>`;

      item.addEventListener("click", e => {
        const checkEl   = item.querySelector(".study-task-check");
        const checkRect = checkEl.getBoundingClientRect();
        if (e.clientX >= checkRect.left && e.clientX <= checkRect.right &&
            e.clientY >= checkRect.top  && e.clientY <= checkRect.bottom) {
          toggleStudyTask(t);
        } else {
          focusedTaskKey = (focusedTaskKey === key) ? null : key;
          renderStudyTasks();
        }
      });
      groupEl.appendChild(item);
    });
    listEl.appendChild(groupEl);
  });
}

function toggleStudyTask(task) {
  const subject = state.subjects.find(s=>s.id===task.subjectId); if(!subject) return;
  const ch = subject.chapters.find(c=>c.id===task.chapterId); if(!ch) return;
  if (task.subtopicId) {
    const st = (ch.subtopics||[]).find(s=>s.id===task.subtopicId); if(!st) return;
    st.done = !st.done;
    if (ch.subtopics.every(s=>s.done)) ch.done = true;
    else ch.done = false;
  } else {
    ch.done = !ch.done;
  }
  saveState(state);
  renderStudyTasks();
}

// ═══════════════════════════════════════════════
//  POMODORO TIMER
// ═══════════════════════════════════════════════
const CIRCUMFERENCE = 2 * Math.PI * 52;

let pomoTimer     = null;
let pomoRunning   = false;
let pomoSession   = 1;
let pomoPhase     = "focus";
let pomoRemaining = 0;
let pomoTotal     = 0;

const pomoRingFill     = document.getElementById("pomo-ring-fill");
const pomoTimeEl       = document.getElementById("pomo-time");
const pomoPhaseEl      = document.getElementById("pomo-phase");
const pomoStartBtn     = document.getElementById("pomo-start");
const pomoResetBtn     = document.getElementById("pomo-reset");
const pomoSessionLabel = document.getElementById("pomo-session-label");

function getFocusMin()     { return Math.max(1, parseInt(document.getElementById("pomo-focus-min").value)||25); }
function getBreakMin()     { return Math.max(1, parseInt(document.getElementById("pomo-break-min").value)||5); }
function getLongBreakMin() { return Math.max(1, parseInt(document.getElementById("pomo-long-min").value)||15); }

function pomoReset() {
  pomoPause();
  pomoPhase = "focus";
  pomoRemaining = getFocusMin() * 60;
  pomoTotal     = pomoRemaining;
  pomoUpdateUI();
}

function pomoStart() {
  if (pomoRunning) { pomoPause(); return; }
  pomoRunning = true;
  pomoStartBtn.textContent = "⏸ Pause";
  pomoTimer = setInterval(pomoTick, 1000);
}

function pomoPause() {
  pomoRunning = false;
  clearInterval(pomoTimer);
  pomoStartBtn.textContent = "▶ Start";
}

function pomoTick() {
  pomoRemaining--;
  if (pomoRemaining <= 0) { pomoAdvancePhase(); return; }
  pomoUpdateUI();
}

function pomoAdvancePhase() {
  pomoPause();
  if (pomoPhase === "focus") {
    setTodayDone(getTodayDone() + 1);
    renderGoalWidget();
    if (pomoSession >= 4) { pomoPhase = "longbreak"; pomoSession = 1; }
    else                  { pomoPhase = "break"; pomoSession++; }
  } else {
    pomoPhase = "focus";
  }
  pomoRemaining = getPhaseSeconds();
  pomoTotal     = pomoRemaining;
  pomoUpdateUI();
  setTimeout(pomoStart, 400);
  if (Notification.permission === "granted") {
    new Notification("⏱ Pomodoro", {
      body: pomoPhase === "focus" ? "Break over — back to work!" : "Focus session done — take a break!",
    });
  }
}

function getPhaseSeconds() {
  if (pomoPhase==="focus")     return getFocusMin() * 60;
  if (pomoPhase==="longbreak") return getLongBreakMin() * 60;
  return getBreakMin() * 60;
}

function pomoUpdateUI() {
  pomoTimeEl.textContent = `${pad(Math.floor(pomoRemaining/60))}:${pad(pomoRemaining%60)}`;
  const isBreak = pomoPhase !== "focus";
  pomoPhaseEl.textContent = pomoPhase==="focus" ? "Focus" : pomoPhase==="longbreak" ? "Long Break" : "Break";
  pomoRingFill.classList.toggle("break-mode", isBreak);
  pomoStartBtn.classList.toggle("break-mode", isBreak && pomoRunning);
  pomoRingFill.style.strokeDashoffset = CIRCUMFERENCE * (1 - (pomoTotal>0 ? pomoRemaining/pomoTotal : 1));
  pomoSessionLabel.textContent = `Session ${pomoSession} · ${4-((pomoSession-1)%4)} until long break`;
}

// ── Daily goal ────────────────────────────────────
function calcMinPomosToday() {
  return Math.max(1, getTodayTasks().reduce((s,t)=>s+(t.pomodoros||1),0));
}
function loadGoalState() {
  try { return JSON.parse(localStorage.getItem("examtracker_pomogoal")) || {}; } catch { return {}; }
}
function saveGoalState(gs) { localStorage.setItem("examtracker_pomogoal", JSON.stringify(gs)); }
let goalState = loadGoalState();

function getTodayDone() {
  const today = dateStr(localToday());
  return goalState.doneDate===today ? (goalState.done||0) : 0;
}
function setTodayDone(n) {
  goalState.doneDate = dateStr(localToday());
  goalState.done = n;
  saveGoalState(goalState);
}
function getDailyGoal(minPomos) {
  const today = dateStr(localToday());
  if (goalState.goalDate!==today || (goalState.goal||0)<minPomos) {
    goalState.goal=minPomos; goalState.goalDate=today; saveGoalState(goalState);
  }
  return goalState.goal;
}
function setDailyGoal(n, minPomos) {
  goalState.goal=Math.max(minPomos,n); goalState.goalDate=dateStr(localToday()); saveGoalState(goalState);
}
function renderGoalWidget() {
  const minPomos = calcMinPomosToday();
  const goal     = getDailyGoal(minPomos);
  const done     = getTodayDone();
  document.getElementById("goal-target").textContent = goal;
  document.getElementById("goal-done").textContent   = done;
  document.getElementById("pomo-goal-min-label").textContent = `min ${minPomos} 🍅 to stay on track`;
  const pct = goal>0 ? Math.min(100,Math.round(done/goal*100)) : 0;
  const barEl = document.getElementById("pomo-goal-bar");
  barEl.style.width = pct+"%";
  const met = done>=goal;
  barEl.classList.toggle("goal-met", met);
  const statusEl = document.getElementById("pomo-goal-status");
  if (met) { statusEl.textContent="🎉 Daily goal reached!"; statusEl.className="pomo-goal-status goal-met-text"; }
  else { statusEl.textContent=`${goal-done} session${goal-done===1?"":" s"} to go`; statusEl.className="pomo-goal-status"; }
}

if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission();
}

// ═══════════════════════════════════════════════
//  EVENT LISTENERS
// ═══════════════════════════════════════════════
btnOpenModal.addEventListener("click", openModal);
btnCancel.addEventListener("click", closeModal);
btnSave.addEventListener("click", saveSubject);
modalOverlay.addEventListener("click", e => { if(e.target===modalOverlay) closeModal(); });

btnCloseDrawer.addEventListener("click", closeDrawer);
drawerOverlay.addEventListener("click", e => { if(e.target===drawerOverlay) closeDrawer(); });
btnDeleteSubject.addEventListener("click", () => { if(activeSubjectId) deleteSubject(activeSubjectId); });

document.querySelector(".drawer-tabs").addEventListener("click", e => {
  const tab = e.target.closest(".drawer-tab"); if(tab) switchDrawerTab(tab.dataset.tab);
});

document.getElementById("chapter-list").addEventListener("click", e => {
  const stItem = e.target.closest(".subtopic-item"); if(!stItem) return;
  const chBlock = stItem.closest(".chapter-block"); if(!chBlock) return;
  toggleSubtopic(activeSubjectId, chBlock.dataset.chapterId, stItem.dataset.subtopicId);
});

ceditCancel.addEventListener("click", closeChapterEdit);
ceditSave.addEventListener("click", saveChapterEdit);
chapterEditOverlay.addEventListener("click", e => { if(e.target===chapterEditOverlay) closeChapterEdit(); });
btnAddSubtopicRow.addEventListener("click", () => addSubtopicRow());

impPicker.addEventListener("click", e => {
  const btn = e.target.closest(".imp-btn"); if(!btn) return;
  selectedImportance = btn.dataset.level; updateImpPicker(selectedImportance);
});

if (btnOpenStudy)  btnOpenStudy.addEventListener("click", openStudyMode);
if (btnCloseStudy) btnCloseStudy.addEventListener("click", closeStudyMode);
if (studyOverlay)  studyOverlay.addEventListener("click", e => { if(e.target===studyOverlay) closeStudyMode(); });

// date navigation
document.getElementById("study-date-prev").addEventListener("click", () => {
  setViewDate(addDays(getViewDate(), -1));
});
document.getElementById("study-date-next").addEventListener("click", () => {
  setViewDate(addDays(getViewDate(), 1));
});
document.getElementById("study-date-today-btn").addEventListener("click", () => {
  studyViewDate = null;
  document.getElementById("study-date-pick").value = dateStr(localToday());
  document.getElementById("study-tasks-title").textContent = "Today's Tasks";
  renderStudyTasks();
});
document.getElementById("study-date-pick").addEventListener("change", e => {
  if (!e.target.value) return;
  const [y,m,d] = e.target.value.split("-").map(Number);
  setViewDate(new Date(y, m-1, d));
});

document.getElementById("goal-dec").addEventListener("click", () => {
  const min = calcMinPomosToday();
  setDailyGoal(getDailyGoal(min)-1, min); renderGoalWidget();
});
document.getElementById("goal-inc").addEventListener("click", () => {
  const min = calcMinPomosToday();
  setDailyGoal(getDailyGoal(min)+1, min); renderGoalWidget();
});

pomoStartBtn.addEventListener("click", () => { if(pomoRemaining===0) pomoReset(); pomoStart(); });
pomoResetBtn.addEventListener("click", pomoReset);
["pomo-focus-min","pomo-break-min","pomo-long-min"].forEach(id => {
  document.getElementById(id).addEventListener("change", () => { if(!pomoRunning) pomoReset(); });
});

// admit card
btnOpenAdmit.addEventListener("click", openAdmitOverlay);
document.getElementById("admit-close-btn").addEventListener("click", closeAdmitOverlay);
admitOverlay.addEventListener("click", e => { if(e.target===admitOverlay) closeAdmitOverlay(); });
document.getElementById("admit-upload-area").addEventListener("click", () => {
  document.getElementById("admit-file-input").click();
});
document.getElementById("admit-file-input").addEventListener("change", e => {
  if (e.target.files[0]) handleAdmitUpload(e.target.files[0]);
});
document.getElementById("admit-view-btn").addEventListener("click", () => {
  const stored = admitLoad(); if(!stored) return;
  const win = window.open();
  win.document.write(`<iframe src="${stored.data}" style="width:100%;height:100vh;border:none"></iframe>`);
});
document.getElementById("admit-download-btn").addEventListener("click", () => {
  const stored = admitLoad(); if(!stored) return;
  const a = document.createElement("a");
  a.href = stored.data; a.download = stored.name; a.click();
});
document.getElementById("admit-delete-btn").addEventListener("click", () => {
  if (!confirm("Remove stored admit card?")) return;
  admitDelete(); openAdmitOverlay();
});

// gcal sync
btnGcal.addEventListener("click", downloadICS);

inputSubject.addEventListener("keydown", e => { if(e.key==="Enter") inputDate.focus(); });
inputDate.addEventListener("keydown",    e => { if(e.key==="Enter") inputTime.focus(); });

// ── Boot ──────────────────────────────────────────
pomoReset();
renderGoalWidget();
renderSubjects();
startHeroCountdown();

// ── Mobile tab bar ────────────────────────────────
(function initMobileTabs() {
  const tabbar = document.getElementById("mobile-tabbar");
  if (!tabbar) return;

  // On desktop the tabbar is hidden via CSS; this logic still runs but
  // .mob-active is set on all columns so desktop sees all three anyway.
  const cols = {
    "col-tree":    document.getElementById("col-tree"),
    "col-pomo":    document.getElementById("col-pomo"),
    "col-planner": document.getElementById("col-planner"),
  };

  function activateMobileTab(panelId) {
    // Only swap visibility on mobile (<900px)
    if (window.innerWidth >= 900) return;
    Object.entries(cols).forEach(([id, el]) => {
      el.classList.toggle("mob-active", id === panelId);
    });
    tabbar.querySelectorAll(".mob-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.panel === panelId);
    });
  }

  tabbar.addEventListener("click", e => {
    const btn = e.target.closest(".mob-tab");
    if (!btn) return;
    activateMobileTab(btn.dataset.panel);
  });

  // On desktop ensure all cols visible; on mobile show planner by default
  function applyLayout() {
    if (window.innerWidth >= 900) {
      Object.values(cols).forEach(el => el.classList.add("mob-active"));
    } else {
      // show planner by default on mobile if none active
      const hasActive = Object.values(cols).some(el => el.classList.contains("mob-active"));
      if (!hasActive) activateMobileTab("col-planner");
    }
  }

  applyLayout();
  window.addEventListener("resize", applyLayout);
})();

// ── Hide mobile-only study overlay (desktop uses inline column) ───────────
// The overlay was kept in HTML only as a fallback; on desktop the col is used.
// On mobile the col is shown via the tab bar, so the floating overlay isn't needed.
// We remove the btn-open-study if it exists (it was removed from HTML already).

