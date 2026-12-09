"use strict";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";
const STORAGE_KEY = "fle-coach-v1";
const MOCK_TOTAL_MS = 21600000;

const FIELDS = [
  {
    id: "procurement",
    code: "M1",
    title: "Procurement, Contracts & Project Management",
    detail: "Project scope, procurement, contracts and delivery.",
    icon: [
      ["path", { d: "M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z" }],
      ["path", { d: "M14 2v5h5M9 12h6M9 16h4" }],
    ],
  },
  {
    id: "leadership",
    code: "M2",
    title: "Management & Leadership",
    detail: "Leading teams, diversity and stakeholders.",
    icon: [
      ["circle", { cx: "9", cy: "8", r: "3" }],
      ["circle", { cx: "16.5", cy: "9.5", r: "2.5" }],
      ["path", { d: "M4 19a5 5 0 0 1 10 0M14 19a4 4 0 0 1 6-1" }],
    ],
  },
  {
    id: "finance",
    code: "M3",
    title: "Project Appraisal & Financial Management",
    detail: "Funding, appraisal, financial control and value.",
    icon: [
      ["path", { d: "M3 20h18M6 20V11m6 9V6m6 14v-8" }],
      ["path", { d: "M5 10l7-5 7 4" }],
    ],
  },
  {
    id: "risk",
    code: "M4",
    title: "Health, Safety, Welfare & Risk Assessment",
    detail: "Identifying, assessing and managing risk and safety.",
    icon: [
      ["path", { d: "M12 3l8 3.5v5.5c0 4.8-3.4 8.6-8 10-4.6-1.4-8-5.2-8-10V6.5Z" }],
      ["path", { d: "M12 8.5v4.5M12 16h.01" }],
    ],
  },
  {
    id: "sustainability",
    code: "M5",
    title: "Sustainable Development",
    detail: "Environmental impact, resilience and whole-life thinking.",
    icon: [
      ["path", { d: "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z" }],
      ["path", { d: "M2 21c0-3 1.9-5.4 5.1-6.1C9.6 14.3 12 13 13 12" }],
    ],
  },
];

const MODULE_TO_FIELD = {
  M1: "procurement",
  M2: "leadership",
  M3: "finance",
  M4: "risk",
  M5: "sustainability",
};

const STUDY_PLAN = [
  { start: "2026-11-30", end: "2026-12-06", week: "Week 1", sitting: "2026-spring-telfjordholme", note: "Untimed unaided answers, then grill-me." },
  { start: "2026-12-07", end: "2026-12-13", week: "Week 2", sitting: "2025-autumn-regency-restoration", note: "Current HKT weekly sitting." },
  { start: "2026-12-14", end: "2026-12-20", week: "Week 3", sitting: "2025-spring-withernsea-wwtw", note: "Start TS outline alongside practice." },
  { start: "2026-12-21", end: "2026-12-27", week: "Week 4", sitting: "2024-autumn-cross-bay-link", note: "Keep the TS outline moving." },
  { start: "2026-12-28", end: "2027-01-03", week: "Week 5", sitting: "2024-spring-st-davids-bridge", note: "Recent 5-question format." },
  { start: "2027-01-04", end: "2027-01-10", week: "Week 6", sitting: "2023-autumn-nieuhaven-tidal-barrier", note: "Recent 5-question format." },
  { start: "2027-01-11", end: "2027-01-17", week: "Week 7", sitting: "2023-spring-gautrain", note: "Run TS word counter (400–600 band)." },
  { start: "2027-01-18", end: "2027-01-24", week: "Week 8", sitting: "2022-autumn-wamala-ward", note: "Tighten the TS draft." },
  { start: "2027-01-25", end: "2027-01-31", week: "Week 9", sitting: "2021-autumn-victoria-station", note: "Recent 5-question format." },
  { start: "2027-02-01", end: "2027-02-07", week: "Week 10", sitting: "2021-spring-ppp-island-transport", note: "6-question paper for pacing." },
  { start: "2027-02-08", end: "2027-02-14", week: "Week 11", sitting: "2019-refugee-camp", note: "6-question paper; finish application pack." },
];

const freshLearning = () => ({ fields: [], lesson: "", lessonFields: [], crosscheck: "", sitting: "" });
const freshState = () => ({
  version: 1, attempts: [], topics: [], submission: { evidence: "", criteria: "", draft: "", feedback: "", crosscheck: "" },
  mock: { sitting: "", records: {} }, learning: freshLearning(),
});
function questionCount(sittingId) {
  const sitting = catalog.find((s) => s.id === sittingId);
  const count = Number(sitting?.question_count);
  return Number.isInteger(count) && count >= 1 && count <= 10 ? count : 5;
}
function freshMock(sittingId) {
  return { elapsed: 0, checks: Array(questionCount(sittingId)).fill(false), notes: "", goal: 30 };
}
function alignMockChecks(record, sittingId) {
  const count = questionCount(sittingId);
  if (!Array.isArray(record.checks)) record.checks = [];
  if (record.checks.length === count) return record;
  record.checks = record.checks.slice(0, count);
  while (record.checks.length < count) record.checks.push(false);
  return record;
}

let state;
let catalog = [];
let analysisPack = null;
let currentAttempt = null;
let currentTopic = null;
let showAllAttemptQuestions = false;
const checkedLimbs = new Map();
const aiBoxModes = new Map();
const providerStates = { xai: "unchecked", gemini: "unchecked" };
const clocks = {
  practice: { running: false, last: 0 },
  mock: { running: false, last: 0, session: 0, reminded: false },
};

let noticeTimer = 0;
function notice(message, tone = "info") {
  const wrap = $("notice-wrap");
  const el = $("notice");
  if (!el || !wrap) return;
  clearTimeout(noticeTimer);
  if (!message) {
    el.textContent = "";
    wrap.hidden = true;
    return;
  }
  wrap.dataset.tone = tone;
  el.textContent = message;
  wrap.hidden = false;
  if (tone === "info" || tone === "success") {
    noticeTimer = setTimeout(() => {
      wrap.hidden = true;
      el.textContent = "";
    }, 6000);
  }
}

function validState(data) {
  const text = (value) => typeof value === "string";
  const object = (value) => value && typeof value === "object" && !Array.isArray(value);
  const fieldList = (value) => Array.isArray(value) && value.every((id) => FIELDS.some((field) => field.id === id));
  return object(data) && data.version === 1 && Array.isArray(data.attempts) &&
    data.attempts.every((a) => object(a) && ["id", "sitting", "question", "context", "answer", "evidence", "feedback", "next", "date"].every((key) => text(a[key])) && (a.crosscheck === undefined || text(a.crosscheck)) && (a.fields === undefined || fieldList(a.fields)) && Number.isFinite(a.elapsed) && a.elapsed >= 0) &&
    Array.isArray(data.topics) && data.topics.every((t) => object(t) && ["id", "title", "confidence", "sitting", "question", "notes", "next"].every((key) => text(t[key]))) &&
    object(data.submission) && ["evidence", "criteria", "draft", "feedback"].every((key) => text(data.submission[key])) && (data.submission.crosscheck === undefined || text(data.submission.crosscheck)) &&
    (data.learning === undefined || (object(data.learning) && fieldList(data.learning.fields) && fieldList(data.learning.lessonFields) && ["lesson", "crosscheck", "sitting"].every((key) => text(data.learning[key])))) &&
    object(data.mock) && text(data.mock.sitting) && object(data.mock.records) &&
    Object.values(data.mock.records).every((m) => object(m) && Number.isFinite(m.elapsed) && m.elapsed >= 0 && Array.isArray(m.checks) && m.checks.length >= 1 && m.checks.length <= 10 && m.checks.every((c) => typeof c === "boolean") && text(m.notes) && Number.isFinite(m.goal) && m.goal >= 1 && m.goal <= 360);
}

function setSaveStatus(text) {
  const el = $("attempt-save-status");
  if (el) el.textContent = text;
}

let persistTimer = 0;
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setSaveStatus("Saved locally");
    scheduleDiskSave();
    return true;
  } catch (error) {
    notice(`Could not save to browser storage: ${error.message}. Export a backup now.`, "error");
    return false;
  }
}
function scheduleDiskSave() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => { persistCurrentAttempt(); }, 400);
}
persistCurrentAttempt.noticed = persistCurrentAttempt.noticed || new Set();
async function persistCurrentAttempt() {
  const a = attempt();
  if (!a || !a.sitting) return;
  try {
    const response = await fetch("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...a, status: a.answer.trim() || a.context.trim() ? "in_progress" : "not_started" }),
    });
    const result = await response.json();
    if (!response.ok) {
      notice(result.error || "Could not save this attempt to the sitting folder.", "warn");
      return;
    }
    setSaveStatus("Saved to sitting folder");
    if (result.path && !persistCurrentAttempt.noticed.has(result.path)) {
      persistCurrentAttempt.noticed.add(result.path);
      notice(`Saved to ${result.path}. Keep confidential data out of this public repo.`, "success");
    }
  } catch (error) {
    notice(`Could not save this attempt to the sitting folder: ${error.message}`, "warn");
  }
}
async function deletePersistedAttempt(item) {
  if (!item?.sitting || !item?.id) return;
  try {
    const response = await fetch(`/api/attempts?sitting=${encodeURIComponent(item.sitting)}&id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      notice(result.error || "Could not delete the file copy of this attempt.", "warn");
    }
  } catch (error) {
    notice(`Could not delete the file copy of this attempt: ${error.message}`, "warn");
  }
}

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function createSvgIcon(shapes, className = "module-icon", size = 18) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  }
  return svg;
}
function confidenceBadgeClass(confidence) {
  if (confidence === "Confident") return "confidence-pill badge-confident";
  if (confidence === "Developing") return "confidence-pill badge-developing";
  return "confidence-pill badge-needs-work";
}
function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
function attempt() { return state.attempts.find((a) => a.id === currentAttempt); }
function topic() { return state.topics.find((t) => t.id === currentTopic); }
function learning() {
  if (!state.learning) state.learning = freshLearning();
  return state.learning;
}
function fieldNames(ids) {
  return ids.map((id) => FIELDS.find((field) => field.id === id).title).join(", ");
}
function mock() {
  const key = state.mock.sitting;
  if (!state.mock.records[key]) state.mock.records[key] = freshMock(key);
  return alignMockChecks(state.mock.records[key], key);
}
function titleFor(id) { return catalog.find((s) => s.id === id)?.title || id || "No sitting"; }

function switchMainTab(tabId) {
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab").forEach((tab) => { tab.hidden = tab.id !== tabId; });
  if (tabId === "progress") renderProgress();
  if (tabId === "learn") renderQuickStart();
}

function setPracticeStep(stepName) {
  document.querySelectorAll('[data-practice-step]').forEach((btn) => {
    const active = btn.dataset.practiceStep === stepName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.querySelectorAll('[data-practice-pane]').forEach((pane) => {
    pane.hidden = pane.dataset.practicePane !== stepName;
  });
}

function setSubmissionStep(stepName) {
  document.querySelectorAll('[data-submission-step]').forEach((btn) => {
    const active = btn.dataset.submissionStep === stepName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.querySelectorAll('[data-submission-pane]').forEach((pane) => {
    pane.hidden = pane.dataset.submissionPane !== stepName;
  });
}

function countVisibleWords(raw) {
  let text = String(raw || "").replace(/<!--[\s\S]*?-->/g, " ");
  if (text.startsWith("---")) {
    const end = text.indexOf("\n---", 3);
    if (end !== -1) text = text.slice(end + 4);
  }
  text = text.replace(/^#+\s*/gm, "").replace(/[*_`]+/g, " ");
  const matches = text.match(/\b[A-Za-z0-9_'-]+\b/g);
  return matches ? matches.length : 0;
}

function renderAttemptWordCount() {
  const pill = $("attempt-wordcount");
  if (!pill) return;
  const count = countVisibleWords(attempt()?.answer || "");
  pill.textContent = `${count} ${count === 1 ? "word" : "words"}`;
}

function appendFormattedInline(parent, text) {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) parent.append(document.createTextNode(text.slice(lastIndex, match.index)));
    const token = match[0];
    if (token.startsWith("**")) parent.append(element("strong", token.slice(2, -2)));
    else parent.append(element("code", token.slice(1, -1)));
    lastIndex = tokenRe.lastIndex;
  }
  if (lastIndex < text.length) parent.append(document.createTextNode(text.slice(lastIndex)));
}

function renderMarkdown(container, rawText) {
  container.replaceChildren();
  const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!text) {
    container.append(element("p", "Nothing generated yet — switch to Edit to write or request AI output.", "muted"));
    return;
  }
  const lines = text.split("\n");
  let listEl = null;
  let listType = "";
  let paraLines = [];

  const flushParagraph = () => {
    if (!paraLines.length) return;
    const p = document.createElement("p");
    appendFormattedInline(p, paraLines.join(" "));
    container.append(p);
    paraLines = [];
  };
  const flushList = () => {
    if (listEl) {
      container.append(listEl);
      listEl = null;
      listType = "";
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const tag = headingMatch[1].length <= 2 ? "h3" : "h4";
      const h = document.createElement(tag);
      appendFormattedInline(h, headingMatch[2]);
      container.append(h);
      continue;
    }
    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      flushParagraph();
      if (listType !== "ul") {
        flushList();
        listEl = document.createElement("ul");
        listType = "ul";
      }
      const li = document.createElement("li");
      appendFormattedInline(li, ulMatch[1]);
      listEl.append(li);
      continue;
    }
    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      flushParagraph();
      if (listType !== "ol") {
        flushList();
        listEl = document.createElement("ol");
        listType = "ol";
      }
      const li = document.createElement("li");
      appendFormattedInline(li, olMatch[1]);
      listEl.append(li);
      continue;
    }
    flushList();
    paraLines.push(line);
  }
  flushParagraph();
  flushList();
}

function setAiBoxMode(textareaId, mode) {
  const box = document.querySelector(`[data-ai-box="${textareaId}"]`);
  const textarea = $(textareaId);
  if (!box || !textarea) return;
  const view = box.querySelector(".markdown-view");
  const readBtn = box.querySelector('[data-ai-mode="read"]');
  const editBtn = box.querySelector('[data-ai-mode="edit"]');
  aiBoxModes.set(textareaId, mode);
  const isRead = mode === "read";
  if (isRead) renderMarkdown(view, textarea.value);
  view.hidden = !isRead;
  textarea.hidden = isRead;
  if (readBtn) readBtn.classList.toggle("active", isRead);
  if (editBtn) editBtn.classList.toggle("active", !isRead);
}

function syncAiBox(textareaId, preferReadOnContent = false) {
  const textarea = $(textareaId);
  if (!textarea) return;
  const hasContent = Boolean(textarea.value.trim());
  const nextMode = preferReadOnContent ? (hasContent ? "read" : "edit") : (aiBoxModes.get(textareaId) || (hasContent ? "read" : "edit"));
  setAiBoxMode(textareaId, nextMode);
}

function setupAiOutputBoxes() {
  document.querySelectorAll("[data-ai-box]").forEach((box) => {
    const id = box.dataset.aiBox;
    const actions = box.querySelector(".ai-output-actions");
    const textarea = $(id);
    if (!actions || !textarea) return;
    const readBtn = element("button", "Read", "ai-mode-btn");
    readBtn.type = "button";
    readBtn.dataset.aiMode = "read";
    const editBtn = element("button", "Edit", "ai-mode-btn");
    editBtn.type = "button";
    editBtn.dataset.aiMode = "edit";
    const copyBtn = element("button", "Copy", "ai-mode-btn");
    copyBtn.type = "button";
    readBtn.addEventListener("click", () => setAiBoxMode(id, "read"));
    editBtn.addEventListener("click", () => {
      setAiBoxMode(id, "edit");
      textarea.focus();
    });
    copyBtn.addEventListener("click", async () => {
      if (!textarea.value.trim()) {
        notice("Nothing to copy yet.", "info");
        return;
      }
      try {
        await navigator.clipboard.writeText(textarea.value);
        notice("Copied to clipboard.", "success");
      } catch {
        textarea.hidden = false;
        textarea.select();
        notice("Selected text for copying (clipboard API unavailable).", "info");
      }
    });
    actions.replaceChildren(readBtn, editBtn, copyBtn);
  });
}

function renderCountdown() {
  const el = $("exam-countdown");
  if (!el) return;
  const hktNow = new Date(Date.now() + 8 * 3600000);
  const today = Date.UTC(hktNow.getUTCFullYear(), hktNow.getUTCMonth(), hktNow.getUTCDate());
  const examDay = Date.UTC(2027, 2, 23);
  const days = Math.round((examDay - today) / 86400000);
  const label = element("span", "Target sitting · 23 Mar 2027 HKT", "countdown-label");
  const status = days > 0 ? `${days} day${days === 1 ? "" : "s"} remaining` : (days === 0 ? "Exam day" : "Sitting completed");
  const value = element("strong", status, "countdown-value");
  el.replaceChildren(label, value);
}

function hktTodayIso() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function currentStudyTarget() {
  const today = hktTodayIso();
  const scheduled = STUDY_PLAN.find((item) => today >= item.start && today <= item.end);
  if (scheduled && catalog.some((s) => s.id === scheduled.sitting)) {
    return scheduled;
  }
  const practised = new Set(state.attempts.map((a) => a.sitting));
  const nextSitting = [...catalog].reverse().find((s) => !practised.has(s.id)) || catalog[catalog.length - 1];
  return nextSitting ? { week: "Recommended", sitting: nextSitting.id, note: "Next unpractised sitting." } : null;
}

function renderQuickStart() {
  const planCard = $("quick-plan-card");
  const resumeCard = $("quick-resume-card");
  if (!planCard || !resumeCard) return;

  const target = currentStudyTarget();
  planCard.replaceChildren();
  if (target) {
    const copy = element("div", undefined, "quick-card-copy");
    copy.append(
      element("span", `${target.week.toUpperCase()} STUDY TARGET`, "eyebrow"),
      element("span", titleFor(target.sitting), "quick-card-title"),
      element("span", target.note, "quick-card-meta"),
    );
    const btn = element("button", "Open sitting →", "secondary");
    btn.type = "button";
    btn.addEventListener("click", () => {
      learning().sitting = target.sitting;
      save();
      $("learn-sitting").value = target.sitting;
      showLinks("learn-links", target.sitting, false);
      renderAnalysis("learn-analysis", target.sitting, { mode: "learn" });
      $("learn-paper-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    planCard.append(copy, btn);
  }

  resumeCard.replaceChildren();
  const latest = state.attempts[state.attempts.length - 1];
  const resumeCopy = element("div", undefined, "quick-card-copy");
  if (latest) {
    resumeCopy.append(
      element("span", "CONTINUE WHERE YOU LEFT OFF", "eyebrow"),
      element("span", `${latest.question || "Untitled question"} · ${titleFor(latest.sitting)}`, "quick-card-title"),
      element("span", `${formatTime(latest.elapsed)} logged · ${countVisibleWords(latest.answer)} words drafted`, "quick-card-meta"),
    );
    const btn = element("button", "Resume attempt →");
    btn.type = "button";
    btn.addEventListener("click", () => {
      pause("practice");
      currentAttempt = latest.id;
      renderAttempts();
      renderAttempt();
      switchMainTab("practice");
    });
    resumeCard.append(resumeCopy, btn);
  } else {
    resumeCopy.append(
      element("span", "READY TO START", "eyebrow"),
      element("span", "No attempts yet", "quick-card-title"),
      element("span", "Jump straight to a past paper or pick Q1 from any sitting below.", "quick-card-meta"),
    );
    const btn = element("button", "Browse past papers →", "secondary");
    btn.type = "button";
    btn.addEventListener("click", () => {
      if (!learning().sitting && target) {
        learning().sitting = target.sitting;
        save();
        $("learn-sitting").value = target.sitting;
        showLinks("learn-links", target.sitting, false);
        renderAnalysis("learn-analysis", target.sitting, { mode: "learn" });
      }
      $("learn-paper-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    resumeCard.append(resumeCopy, btn);
  }
}

function analysisSitting(id) {
  if (!analysisPack?.sittings || !id) return null;
  const exact = analysisPack.sittings.find((s) => s.id === id);
  if (exact) return exact;
  if (id === "2019-refugee-camp") return analysisPack.sittings.find((s) => s.id === "2019-pilot-refugee-camp") || null;
  if (id === "2019-pilot-refugee-camp") return analysisPack.sittings.find((s) => s.id === "2019-refugee-camp") || null;
  return null;
}

function parseQuestionNumber(value) {
  const match = String(value || "").match(/\b(\d{1,2})\b/);
  return match ? Number(match[1]) : null;
}

function matchedAnalysisQuestion(sittingId, questionLabel) {
  const sitting = analysisSitting(sittingId);
  const num = parseQuestionNumber(questionLabel);
  if (!sitting || !num) return null;
  return (sitting.questions || []).find((q) => Number(q.number) === num) || null;
}

function openOrCreateAttemptForQuestion(sittingId, questionObj) {
  const qNum = questionObj?.number || 1;
  const targetLabel = `Question ${qNum}`;
  const existing = [...state.attempts].reverse().find(
    (a) => a.sitting === sittingId && parseQuestionNumber(a.question) === qNum,
  );
  if (existing) {
    pause("practice");
    currentAttempt = existing.id;
    showAllAttemptQuestions = false;
    renderAttempts();
    renderAttempt();
    setPracticeStep("write");
    switchMainTab("practice");
    notice(`Opened existing attempt for ${titleFor(sittingId)} · ${targetLabel}.`, "info");
    return;
  }
  const qFields = (questionObj?.syllabus || [])
    .map((code) => MODULE_TO_FIELD[code])
    .filter(Boolean);
  const chosenFields = qFields.length ? qFields : [...learning().fields];
  const rolePrefix = questionObj?.stated_role ? `Role: ${questionObj.stated_role}\n` : "";
  createAttempt(sittingId, chosenFields, targetLabel, rolePrefix);
  setPracticeStep("write");
  switchMainTab("practice");
  notice(`Started ${titleFor(sittingId)} · ${targetLabel}. Write unaided before checking the examiner's report.`, "info");
}

function renderAnalysis(target, sittingId, options = {}) {
  const el = $(target);
  if (!el) return;
  el.replaceChildren();
  const sitting = analysisSitting(sittingId);
  if (!sitting) return;
  const mode = options.mode || "readonly";
  const focusFields = new Set(learning().fields || []);

  const panel = element("div", undefined, "analysis-panel");
  const header = element("div", undefined, "analysis-header");
  header.append(
    element("span", `Local analysis pack (${sitting.question_count} questions)`, "analysis-title"),
    element("span", "Limb labels only; not official question wording.", "analysis-note"),
  );
  const list = element("ol", undefined, "analysis-list");
  (sitting.questions || []).forEach((question, index) => {
    const num = question.number || index + 1;
    const qFieldIds = (question.syllabus || []).map((code) => MODULE_TO_FIELD[code]).filter(Boolean);
    const hasMatch = mode === "learn" && qFieldIds.some((id) => focusFields.has(id));
    const item = element("li", undefined, `analysis-item${hasMatch ? " is-focus-match" : ""}`);

    const main = element("div", undefined, "analysis-item-main");
    const top = element("div", undefined, "analysis-item-top");
    top.append(
      element("span", `Q${num}`, "q-badge"),
      element("span", question.question_text || (question.limbs || []).join("; ")),
    );
    main.append(top);

    if ((question.syllabus && question.syllabus.length) || question.stated_role) {
      const tags = element("div", undefined, "analysis-tags");
      if (question.stated_role) tags.append(element("span", `Role: ${question.stated_role}`, "role-tag"));
      for (const code of question.syllabus || []) {
        const mapped = MODULE_TO_FIELD[code];
        const isMatch = mapped && focusFields.has(mapped);
        tags.append(element("span", code, `tag-pill${isMatch ? " is-match" : ""}`));
      }
      main.append(tags);
    }
    item.append(main);

    if (mode === "learn") {
      const btn = element("button", `Practise Q${num} →`, "secondary q-action-btn");
      btn.type = "button";
      btn.addEventListener("click", () => openOrCreateAttemptForQuestion(sittingId, question));
      item.append(btn);
    } else if (mode === "attempt-select") {
      const btn = element("button", `Select Q${num}`, "secondary q-action-btn");
      btn.type = "button";
      btn.addEventListener("click", () => {
        const a = attempt();
        if (!a) return;
        a.question = `Question ${num}`;
        if (!a.fields?.length && qFieldIds.length) a.fields = [...qFieldIds];
        if (!a.context.trim() && question.stated_role) a.context = `Role: ${question.stated_role}\n`;
        showAllAttemptQuestions = false;
        save();
        renderAttempts();
        renderAttempt();
      });
      item.append(btn);
    }
    list.append(item);
  });
  panel.append(header, list);
  el.append(panel);
}

function fillSelect(id, value) {
  const select = $(id);
  select.replaceChildren(new Option("Select a sitting", ""));
  for (const sitting of catalog) select.add(new Option(`${sitting.year} ${sitting.season || ""} - ${sitting.title}`, sitting.id));
  if (value && !catalog.some((s) => s.id === value)) select.add(new Option(`${value} (not in catalog)`, value));
  select.value = value || "";
}
function showLinks(target, id, includeReport = true) {
  const container = $(target);
  container.replaceChildren();
  const sitting = catalog.find((s) => s.id === id);
  if (!sitting) return;
  for (const [label, doc] of [["Open scenario", sitting.scenario], ["Examiner's report", sitting.examiners_report]]) {
    if (!includeReport && label === "Examiner's report") continue;
    const url = new URL(doc.drive_url);
    if (url.protocol !== "https:" || url.hostname !== "drive.google.com") continue;
    const link = element("a", label);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    container.append(link);
  }
}
function renderLearningStatus() {
  const l = learning();
  $("learn-selection").textContent = l.fields.length ? `Highlighting modules: ${fieldNames(l.fields)}` : "Optional: check any module to highlight matching questions below.";
  if (!l.lessonFields.length) {
    $("lesson-fields").textContent = "";
  } else {
    const changed = l.fields.length !== l.lessonFields.length || l.fields.some((id) => !l.lessonFields.includes(id));
    $("lesson-fields").textContent = `Last generated for: ${fieldNames(l.lessonFields)}${changed ? ". Your selection has changed; create a new lesson if needed." : ""}`;
  }
}
function renderLearning() {
  const l = learning();
  const fields = $("learn-fields");
  fields.replaceChildren();
  for (const field of FIELDS) {
    const label = element("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = l.fields.includes(field.id);
    label.classList.toggle("is-selected", box.checked);
    box.addEventListener("change", () => {
      l.fields = FIELDS.filter((item) => item.id === field.id ? box.checked : l.fields.includes(item.id)).map((item) => item.id);
      label.classList.toggle("is-selected", box.checked);
      save();
      renderLearningStatus();
      renderAnalysis("learn-analysis", l.sitting, { mode: "learn" });
    });
    const top = element("div", undefined, "field-card-top");
    const left = element("div", undefined, "field-card-check");
    left.append(box, element("span", field.code, "module-code"));
    top.append(left, createSvgIcon(field.icon));
    const body = element("div", undefined, "field-card-body");
    body.append(element("span", field.title, "field-title"), element("small", field.detail));
    label.append(top, body);
    fields.append(label);
  }
  $("learn-lesson").value = l.lesson;
  $("learn-crosscheck").value = l.crosscheck;
  syncAiBox("learn-lesson", true);
  syncAiBox("learn-crosscheck", true);
  if ($("learn-lesson-panel") && (l.lesson.trim() || l.crosscheck.trim())) {
    $("learn-lesson-panel").open = true;
  }
  fillSelect("learn-sitting", l.sitting);
  showLinks("learn-links", l.sitting, false);
  renderAnalysis("learn-analysis", l.sitting, { mode: "learn" });
  renderLearningStatus();
  renderQuickStart();
}

function createAttempt(sitting = "", fields = [], question = "", context = "") {
  pause("practice");
  const item = { id: crypto.randomUUID(), sitting, fields: [...fields], question, context, answer: "", evidence: "", feedback: "", crosscheck: "", next: "", elapsed: 0, date: new Date().toISOString() };
  state.attempts.push(item);
  currentAttempt = item.id;
  showAllAttemptQuestions = false;
  save();
  renderAttempts();
  renderAttempt();
}
function practiceMaterial(a) {
  return `Sitting: ${titleFor(a.sitting)}\nStudy focus: ${fieldNames(a.fields || []) || "Not specified"}\nQuestion: ${a.question}\nQuestion and scenario context:\n${a.context}\n\nAnswer:\n${a.answer}\n\nEvidence and references:\n${a.evidence}`;
}
function renderAttempts() {
  const list = $("attempt-list");
  list.replaceChildren();
  if (!state.attempts.length) list.append(element("p", "No attempts yet.", "muted"));
  for (const item of [...state.attempts].reverse()) {
    const button = element("button", undefined, item.id === currentAttempt ? "selected" : "");
    button.type = "button";
    const textWrap = element("span");
    textWrap.append(
      element("span", item.question || "Untitled question"),
      element("span", `${titleFor(item.sitting)} · ${formatTime(item.elapsed)}`, "item-meta"),
    );
    button.append(textWrap);
    button.addEventListener("click", () => {
      pause("practice");
      currentAttempt = item.id;
      showAllAttemptQuestions = false;
      renderAttempts();
      renderAttempt();
      setPracticeStep("write");
    });
    list.append(button);
  }
}

function updateQuestionSuggestions(sittingId) {
  const dl = $("question-suggestions");
  if (!dl) return;
  dl.replaceChildren();
  const count = questionCount(sittingId);
  for (let i = 1; i <= count; i++) dl.append(new Option("", `Question ${i}`));
}

function renderAttemptLimbs() {
  const container = $("attempt-limbs");
  const analysisEl = $("attempt-analysis");
  if (!container) return;
  container.replaceChildren();
  const a = attempt();
  if (!a) return;
  const matched = matchedAnalysisQuestion(a.sitting, a.question);
  if (!matched) {
    if (analysisEl) {
      analysisEl.hidden = false;
      renderAnalysis("attempt-analysis", a.sitting, { mode: "attempt-select" });
    }
    return;
  }

  const head = element("div", undefined, "limb-card-head");
  const leftHead = element("div", undefined, "analysis-tags");
  leftHead.append(element("span", `Q${matched.number} limbs`, "q-badge"));
  if (matched.stated_role) leftHead.append(element("span", `Role: ${matched.stated_role}`, "role-tag"));
  const toggleAll = element("button", showAllAttemptQuestions ? "Hide all questions" : "Show all questions", "mini-link-btn");
  toggleAll.type = "button";
  toggleAll.addEventListener("click", () => {
    showAllAttemptQuestions = !showAllAttemptQuestions;
    renderAttemptLimbs();
  });
  head.append(leftHead, toggleAll);
  container.append(head);

  const list = element("div", undefined, "limb-checklist");
  (matched.limbs || []).forEach((limb, idx) => {
    const key = `${a.id}:${idx}`;
    const label = element("label", undefined, `limb-check${checkedLimbs.get(key) ? " is-done" : ""}`);
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = Boolean(checkedLimbs.get(key));
    box.addEventListener("change", () => {
      checkedLimbs.set(key, box.checked);
      label.classList.toggle("is-done", box.checked);
    });
    label.append(box, element("span", limb));
    list.append(label);
  });
  container.append(list);

  if (analysisEl) {
    if (showAllAttemptQuestions) {
      analysisEl.hidden = false;
      renderAnalysis("attempt-analysis", a.sitting, { mode: "attempt-select" });
    } else {
      analysisEl.hidden = true;
      analysisEl.replaceChildren();
    }
  }
}

function resetExaminerNotesBox(a) {
  const box = $("examiner-notes-box");
  const content = $("examiner-notes-content");
  const btn = $("reveal-examiner-notes");
  const list = $("examiner-notes-list");
  const copyBtn = $("copy-examiner-notes");
  if (!box || !content || !btn || !list) return;
  content.hidden = true;
  list.replaceChildren();
  btn.textContent = "Reveal local examiner-report notes";
  const matched = a ? matchedAnalysisQuestion(a.sitting, a.question) : null;
  const points = matched?.examiner_points || [];
  btn.disabled = !points.length;
  if (!points.length) {
    btn.textContent = "No matched question selected";
  }
  if (copyBtn) copyBtn.hidden = !points.length;
}

function renderAttempt() {
  const a = attempt();
  $("attempt-empty").hidden = !!a;
  $("attempt-editor").hidden = !a;
  if (!a) return;
  fillSelect("attempt-sitting", a.sitting);
  updateQuestionSuggestions(a.sitting);
  $("attempt-fields").textContent = a.fields?.length ? `Study focus: ${fieldNames(a.fields)}` : "";
  for (const key of ["question", "context", "answer", "evidence", "feedback", "crosscheck", "next"]) $(`attempt-${key}`).value = a[key] ?? "";
  syncAiBox("attempt-feedback", true);
  syncAiBox("attempt-crosscheck", true);
  showLinks("document-links", a.sitting);
  renderAttemptLimbs();
  renderAttemptWordCount();
  resetExaminerNotesBox(a);
  renderClocks();
}

function renderTopics() {
  const list = $("topic-list");
  list.replaceChildren();
  if (!state.topics.length) list.append(element("p", "No topics yet.", "muted"));
  for (const item of [...state.topics].reverse()) {
    const button = element("button", undefined, item.id === currentTopic ? "selected" : "");
    button.type = "button";
    const titleSpan = element("span", item.title || "Untitled topic");
    const badge = element("span", item.confidence, confidenceBadgeClass(item.confidence));
    button.append(titleSpan, badge);
    button.addEventListener("click", () => { currentTopic = item.id; renderTopics(); renderTopic(); });
    list.append(button);
  }
}
function renderTopic() {
  const t = topic();
  $("topic-empty").hidden = !!t;
  $("topic-editor").hidden = !t;
  if (!t) return;
  fillSelect("topic-sitting", t.sitting);
  for (const key of ["title", "confidence", "question", "notes", "next"]) $(`topic-${key}`).value = t[key];
}
function renderProgress() {
  const summary = $("progress-summary");
  summary.replaceChildren();
  const practisedIds = new Set(state.attempts.map((a) => a.sitting).filter((id) => catalog.some((s) => s.id === id)));
  const stats = [
    [state.attempts.length, "Attempts"],
    [`${practisedIds.size} / ${catalog.length}`, "Sittings practised"],
    [formatTime(state.attempts.reduce((sum, a) => sum + a.elapsed, 0)), "Practice time"],
    [state.topics.filter((t) => t.confidence === "Needs work").length, "Topics needing work"],
  ];
  for (const [number, label] of stats) {
    const stat = element("div", undefined, "stat");
    stat.append(element("strong", String(number)), element("span", label));
    summary.append(stat);
  }
  const sittingsGrid = $("progress-sittings");
  if (sittingsGrid) {
    sittingsGrid.replaceChildren();
    const counts = new Map();
    for (const a of state.attempts) {
      if (a.sitting) counts.set(a.sitting, (counts.get(a.sitting) || 0) + 1);
    }
    for (const sitting of catalog) {
      const count = counts.get(sitting.id) || 0;
      const chip = element("div", undefined, `sitting-chip${count > 0 ? " is-covered" : ""}`);
      const info = element("div");
      info.append(
        element("span", sitting.title, "sitting-chip-title"),
        element("span", `${sitting.year}${sitting.season ? ` ${sitting.season}` : ""} · ${sitting.question_count} Qs`, "sitting-chip-year"),
      );
      const countBadge = element("span", `${count} ${count === 1 ? "attempt" : "attempts"}`, "sitting-chip-count");
      chip.append(info, countBadge);
      sittingsGrid.append(chip);
    }
  }
  const attempts = $("progress-attempts");
  attempts.replaceChildren();
  if (!state.attempts.length) attempts.append(element("p", "No practice recorded yet.", "muted"));
  for (const a of [...state.attempts].reverse()) {
    const row = element("div", undefined, "progress-item");
    row.append(
      element("span", `${a.date.slice(0, 10)} · ${titleFor(a.sitting)} · ${a.question || "Untitled"}${a.fields?.length ? ` · Focus: ${fieldNames(a.fields)}` : ""}${a.next ? ` · Next: ${a.next}` : ""}`),
      element("span", formatTime(a.elapsed), "muted"),
    );
    attempts.append(row);
  }
  const topics = $("progress-topics");
  topics.replaceChildren();
  const needingWork = state.topics.filter((t) => t.confidence !== "Confident");
  if (!needingWork.length) topics.append(element("p", "No weaknesses recorded yet.", "muted"));
  for (const t of needingWork) {
    const row = element("div", undefined, "progress-item");
    row.append(
      element("span", `${t.title || "Untitled"}${t.next ? ` · Next: ${t.next}` : ""}`),
      element("span", t.confidence, confidenceBadgeClass(t.confidence)),
    );
    topics.append(row);
  }
}

function renderMock() {
  fillSelect("mock-sitting", state.mock.sitting);
  const m = mock();
  $("mock-goal").value = m.goal;
  $("mock-notes").value = m.notes;
  showLinks("mock-links", state.mock.sitting);
  renderAnalysis("mock-analysis", state.mock.sitting, { mode: "readonly" });
  const sittingAnalysis = analysisSitting(state.mock.sitting);
  const list = $("mock-checklist");
  list.replaceChildren();
  m.checks.forEach((checked, index) => {
    const qNum = index + 1;
    const qObj = sittingAnalysis?.questions?.find((q) => Number(q.number) === qNum) || { number: qNum, syllabus: [] };
    const row = element("div", undefined, "mock-check-row");
    const label = element("label", undefined, "check-item");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = checked;
    box.addEventListener("change", () => { mock().checks[index] = box.checked; save(); });
    const textWrap = element("span");
    textWrap.append(element("span", `Question ${qNum} completed`));
    if (qObj.question_text) textWrap.append(element("span", qObj.question_text, "mock-check-snippet"));
    label.append(box, textWrap);
    row.append(label);

    if (state.mock.sitting) {
      const existing = state.attempts.some((a) => a.sitting === state.mock.sitting && parseQuestionNumber(a.question) === qNum);
      const btn = element("button", existing ? `Open Q${qNum} →` : `Write Q${qNum} →`, "secondary q-action-btn");
      btn.type = "button";
      btn.addEventListener("click", () => openOrCreateAttemptForQuestion(state.mock.sitting, qObj));
      row.append(btn);
    }
    list.append(row);
  });
  renderClocks();
}

function renderSubmissionWordCount() {
  const pill = $("submission-wordcount");
  if (!pill) return;
  const count = countVisibleWords(state.submission.draft);
  let band = "below";
  let status = "below band";
  if (count >= 400 && count <= 600) {
    band = "in-band";
    status = "inside band";
  } else if (count > 600) {
    band = "above";
    status = "above band";
  }
  pill.dataset.band = band;
  pill.textContent = `${count} ${count === 1 ? "word" : "words"} · target 400–600 (${status})`;
}
function renderSubmission() {
  for (const key of ["evidence", "criteria", "draft", "feedback", "crosscheck"]) $(`submission-${key}`).value = state.submission[key] ?? "";
  syncAiBox("submission-feedback", true);
  syncAiBox("submission-crosscheck", true);
  renderSubmissionWordCount();
}

function renderClocks() {
  $("practice-time").textContent = formatTime(attempt()?.elapsed || 0);
  $("practice-toggle").textContent = clocks.practice.running ? "Pause timer" : "Start timer";
  const elapsedMock = mock().elapsed;
  const remainingMock = Math.max(0, MOCK_TOTAL_MS - elapsedMock);
  $("mock-time").textContent = formatTime(remainingMock);
  $("mock-session").textContent = `Session: ${formatTime(clocks.mock.session)}`;
  $("mock-toggle").textContent = clocks.mock.running ? "Pause mock" : "Start / resume mock";
  const progressBar = $("mock-progress-fill");
  if (progressBar) progressBar.value = Math.min(100, (elapsedMock / MOCK_TOTAL_MS) * 100);

  const bar = $("active-timer-bar");
  if (bar) {
    if (clocks.mock.running) {
      bar.hidden = false;
      bar.dataset.timerKind = "mock";
      $("active-timer-label").textContent = `Mock exam · ${titleFor(state.mock.sitting)}`;
      $("active-timer-clock").textContent = `${formatTime(remainingMock)} left`;
    } else if (clocks.practice.running && attempt()) {
      bar.hidden = false;
      bar.dataset.timerKind = "practice";
      const a = attempt();
      $("active-timer-label").textContent = `Practice · ${titleFor(a.sitting)} ${a.question || ""}`.trim();
      $("active-timer-clock").textContent = formatTime(a.elapsed);
    } else {
      bar.hidden = true;
    }
  }
}

function tick(name) {
  const clock = clocks[name];
  if (!clock.running) return;
  const now = Date.now();
  const delta = Math.max(0, now - clock.last);
  clock.last = now;
  if (name === "practice" && attempt()) attempt().elapsed += delta;
  if (name === "mock") {
    const remaining = Math.max(0, MOCK_TOTAL_MS - mock().elapsed);
    const counted = Math.min(delta, remaining);
    mock().elapsed += counted;
    clock.session += counted;
    if (!clock.reminded && clock.session >= mock().goal * 60000) {
      clock.reminded = true;
      notice("Session goal reached. You can pause now or keep going.", "success");
    }
    if (mock().elapsed >= MOCK_TOTAL_MS) {
      clock.running = false;
      notice("Six hours of mock working time completed. Review your answers and timing.", "success");
    }
  }
  save();
}
function pause(name) { tick(name); clocks[name].running = false; if (state) renderClocks(); }
function pauseAll() { pause("practice"); pause("mock"); }

function bindFields(prefix, keys, getItem, onChange = () => {}) {
  for (const key of keys) {
    $(`${prefix}-${key}`).addEventListener("input", (event) => {
      const item = getItem();
      if (!item) return;
      item[key] = event.target.value;
      save();
      onChange(key);
    });
  }
}

async function requestFeedback(mode, text, target, buttons, provider = "xai") {
  if (!text.trim()) { notice("Add material before requesting feedback.", "warn"); return; }
  const service = provider === "gemini" ? "Google Gemini" : "xAI";
  if (!confirm(`Send the displayed study material${provider === "gemini" ? " and Grok output" : ""} to ${service}? API charges may apply.`)) return;
  buttons.forEach((button) => { button.disabled = true; });
  notice(`Requesting feedback from ${service}...`, "info");
  try {
    const response = await fetch(provider === "gemini" ? "/api/crosscheck" : "/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, text }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    if (target(result.feedback) === false) return;
    if (save()) notice("AI feedback received. It is not an official assessment.", "success");
  } catch (error) {
    notice(`Feedback failed: ${error.message}`, "error");
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function updateSettingsDot() {
  const dot = $("settings-dot");
  if (!dot) return;
  const states = [providerStates.xai, providerStates.gemini];
  if (states.includes("checking")) dot.dataset.state = "checking";
  else if (states.includes("unavailable")) dot.dataset.state = "unavailable";
  else if (states.includes("available")) dot.dataset.state = "available";
  else dot.dataset.state = "unchecked";
}

async function checkProvider(provider) {
  const gemini = provider === "gemini";
  const status = $(gemini ? "gemini-api-status" : "api-status");
  const name = gemini ? "Gemini" : "Grok";
  status.textContent = `${name}: checking...`;
  status.dataset.state = "checking";
  providerStates[provider] = "checking";
  updateSettingsDot();
  try {
    const response = await fetch(gemini ? "/api/gemini-status" : "/api/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    status.textContent = `${name}: model info accessible (${result.model})`;
    status.dataset.state = "available";
    providerStates[provider] = "available";
  } catch (error) {
    status.textContent = `${name}: unavailable - ${error.message}`;
    status.dataset.state = "unavailable";
    providerStates[provider] = "unavailable";
  }
  updateSettingsDot();
}

async function checkApi() {
  const button = $("api-check");
  button.disabled = true;
  try {
    await Promise.all([checkProvider("xai"), checkProvider("gemini")]);
  } finally {
    button.disabled = false;
  }
}

function setSettingsOpen(open) {
  const drawer = $("settings-drawer");
  const toggle = $("settings-toggle");
  if (!drawer || !toggle) return;
  drawer.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

async function start() {
  renderCountdown();
  setupAiOutputBoxes();
  $("notice-close")?.addEventListener("click", () => notice(""));
  $("settings-toggle")?.addEventListener("click", () => {
    setSettingsOpen($("settings-drawer").hidden);
  });
  $("settings-close")?.addEventListener("click", () => setSettingsOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("settings-drawer").hidden) setSettingsOpen(false);
  });

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    state = stored ? JSON.parse(stored) : freshState();
    if (!validState(state)) throw new Error("Saved data has an invalid format.");
  } catch (error) {
    notice(`Unable to load saved work: ${error.message}. Your saved data has not been overwritten. Import a valid backup to recover.`, "error");
    $("import").addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        if (!validState(imported)) throw new Error("Invalid or unsupported backup format.");
        if (!confirm("Replace the unreadable saved data with this backup?")) return;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
        location.reload();
      } catch (importError) {
        notice(`Import failed: ${importError.message}`, "error");
      } finally {
        event.target.value = "";
      }
    });
    return;
  }

  try {
    const response = await fetch("/api/sittings");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.sittings)) throw new Error("Invalid sitting catalog.");
    catalog = data.sittings;
    const syllabus = data.reference_documents?.find((doc) => doc.id === "syllabus");
    const syllabusUrl = new URL(syllabus.drive_url);
    if (syllabusUrl.protocol !== "https:" || syllabusUrl.hostname !== "drive.google.com") throw new Error("Invalid syllabus link.");
    $("syllabus-link").href = syllabusUrl.href;
    const analysisResponse = await fetch("/api/analysis");
    if (!analysisResponse.ok) throw new Error(`Local analysis pack HTTP ${analysisResponse.status}`);
    const analysisData = await analysisResponse.json();
    if (!Array.isArray(analysisData.sittings) || !analysisData.sittings.length) throw new Error("Invalid local analysis pack.");
    analysisPack = analysisData;
    notice(`Local analysis pack loaded (${analysisData.sittings.length} sittings).`, "info");
  } catch (error) {
    notice(`Could not load the sitting catalog or local analysis pack: ${error.message}. Restart the server and reload.`, "error");
    return;
  }

  document.querySelectorAll("nav button").forEach((button) => {
    button.addEventListener("click", () => switchMainTab(button.dataset.tab));
  });
  document.querySelectorAll("[data-practice-step]").forEach((btn) => {
    btn.addEventListener("click", () => setPracticeStep(btn.dataset.practiceStep));
  });
  document.querySelectorAll("[data-goto-practice-step]").forEach((btn) => {
    btn.addEventListener("click", () => setPracticeStep(btn.dataset.gotoPracticeStep));
  });
  document.querySelectorAll("[data-submission-step]").forEach((btn) => {
    btn.addEventListener("click", () => setSubmissionStep(btn.dataset.submissionStep));
  });
  document.querySelectorAll("[data-goto-submission-step]").forEach((btn) => {
    btn.addEventListener("click", () => setSubmissionStep(btn.dataset.gotoSubmissionStep));
  });

  $("active-timer-pause")?.addEventListener("click", () => {
    const kind = $("active-timer-bar")?.dataset.timerKind;
    if (kind === "mock") pause("mock");
    else if (kind === "practice") pause("practice");
  });
  $("active-timer-jump")?.addEventListener("click", () => {
    const kind = $("active-timer-bar")?.dataset.timerKind;
    if (kind === "mock" || kind === "practice") switchMainTab(kind);
  });

  $("api-check").addEventListener("click", checkApi);
  $("learn-lesson").addEventListener("input", (event) => { learning().lesson = event.target.value; save(); });
  $("learn-crosscheck").addEventListener("input", (event) => { learning().crosscheck = event.target.value; save(); });
  $("learn-sitting").addEventListener("change", (event) => {
    learning().sitting = event.target.value;
    save();
    showLinks("learn-links", learning().sitting, false);
    renderAnalysis("learn-analysis", learning().sitting, { mode: "learn" });
  });
  $("learn-generate").addEventListener("click", () => {
    const l = learning();
    if (!l.fields.length) { notice("Choose at least one module in Step 1 before generating a lesson.", "warn"); return; }
    const selected = [...l.fields];
    const previous = l.lesson;
    requestFeedback("learn", `Selected learning fields:\n${fieldNames(selected)}`, (feedback) => {
      if (state.learning !== l) { notice("The learning session was replaced before the lesson arrived; it was not saved.", "warn"); return false; }
      l.lesson = l.lesson === previous ? feedback : `${l.lesson}\n\n--- New lesson ---\n${feedback}`;
      l.lessonFields = selected;
      $("learn-lesson").value = l.lesson;
      syncAiBox("learn-lesson", true);
      renderLearningStatus();
    }, [$("learn-generate")]);
  });
  $("learn-crosscheck-button").addEventListener("click", () => {
    const l = learning();
    if (!l.lesson.trim()) { notice("Add a lesson before requesting a cross-check.", "warn"); return; }
    const previous = l.crosscheck;
    const fields = l.lessonFields.length ? l.lessonFields : l.fields;
    const text = `Learning fields: ${fieldNames(fields) || "Not specified"}\n\nGrok lesson or learner-edited notes:\n${l.lesson}`;
    requestFeedback("crosscheck", text, (feedback) => {
      if (state.learning !== l) { notice("The learning session was replaced before feedback arrived; it was not saved.", "warn"); return false; }
      l.crosscheck = l.crosscheck === previous ? feedback : `${l.crosscheck}\n\n--- New Gemini cross-check ---\n${feedback}`;
      $("learn-crosscheck").value = l.crosscheck;
      syncAiBox("learn-crosscheck", true);
    }, [$("learn-crosscheck-button")], "gemini");
  });
  $("learn-practice").addEventListener("click", () => {
    const l = learning();
    if (!l.sitting) { notice("Choose a past-paper sitting before starting an attempt.", "warn"); return; }
    createAttempt(l.sitting, l.fields);
    setPracticeStep("write");
    switchMainTab("practice");
    notice("Select a question or open the scenario to begin writing unaided.", "info");
  });

  $("new-attempt").addEventListener("click", () => {
    createAttempt();
    setPracticeStep("write");
  });
  bindFields("attempt", ["sitting", "question", "context", "answer", "evidence", "feedback", "crosscheck", "next"], attempt, (key) => {
    if (key === "sitting") {
      showLinks("document-links", attempt().sitting);
      updateQuestionSuggestions(attempt().sitting);
      renderAttemptLimbs();
      resetExaminerNotesBox(attempt());
    }
    if (key === "question") {
      renderAttemptLimbs();
      resetExaminerNotesBox(attempt());
    }
    if (key === "answer") renderAttemptWordCount();
    if (key === "sitting" || key === "question") renderAttempts();
  });

  $("insert-fle-outline")?.addEventListener("click", () => {
    const a = attempt();
    if (!a) return;
    const outline = "## 1. Context\n- Scenario facts:\n- Named role & client:\n- Every limb & assumptions:\n\n## 2. Options\n- Option A:\n- Option B:\n\n## 3. Recommendation\n- Choice & justification:\n\n## 4. Residual risk\n- Remaining risks, owner & fallback:\n";
    a.answer = a.answer.trim() ? `${a.answer.trimEnd()}\n\n${outline}` : outline;
    $("attempt-answer").value = a.answer;
    save();
    renderAttemptWordCount();
    $("attempt-answer").focus();
  });

  $("reveal-examiner-notes")?.addEventListener("click", () => {
    const a = attempt();
    const matched = a ? matchedAnalysisQuestion(a.sitting, a.question) : null;
    const content = $("examiner-notes-content");
    const list = $("examiner-notes-list");
    const btn = $("reveal-examiner-notes");
    if (!matched || !content || !list) return;
    if (!content.hidden) {
      content.hidden = true;
      btn.textContent = "Reveal local examiner-report notes";
      return;
    }
    list.replaceChildren();
    for (const point of matched.examiner_points || []) {
      list.append(element("li", point));
    }
    content.hidden = false;
    btn.textContent = "Hide local examiner-report notes";
  });

  $("copy-examiner-notes")?.addEventListener("click", () => {
    const a = attempt();
    const matched = a ? matchedAnalysisQuestion(a.sitting, a.question) : null;
    if (!a || !matched?.examiner_points?.length) return;
    const block = `Local analysis examiner points (${titleFor(a.sitting)} Q${matched.number}):\n${matched.examiner_points.map((p) => `- ${p}`).join("\n")}`;
    a.evidence = a.evidence.trim() ? `${a.evidence.trimEnd()}\n\n${block}` : block;
    $("attempt-evidence").value = a.evidence;
    save();
    notice("Added local examiner-report notes to Evidence for review.", "success");
  });

  $("log-weakness")?.addEventListener("click", () => {
    const a = attempt();
    if (!a) return;
    const newTopic = {
      id: crypto.randomUUID(),
      title: a.question ? `${titleFor(a.sitting)} — ${a.question}` : titleFor(a.sitting),
      confidence: "Needs work",
      sitting: a.sitting,
      question: a.question,
      notes: "",
      next: a.next || "",
    };
    state.topics.push(newTopic);
    currentTopic = newTopic.id;
    save();
    renderTopics();
    renderTopic();
    switchMainTab("topics");
    $("topic-title")?.focus();
    notice("Created topic in Syllabus & notes.", "success");
  });

  $("delete-attempt").addEventListener("click", () => {
    if (!confirm("Delete this attempt? This cannot be undone.")) return;
    pause("practice");
    clearTimeout(persistTimer);
    const item = attempt();
    if (item?.sitting && item?.id) {
      persistCurrentAttempt.noticed.delete(`fle/${item.sitting}/attempts/${item.id}.md`);
    }
    state.attempts = state.attempts.filter((a) => a.id !== currentAttempt);
    currentAttempt = null;
    save();
    deletePersistedAttempt(item);
    renderAttempts();
    renderAttempt();
    notice("Attempt deleted.", "info");
  });

  $("practice-toggle").addEventListener("click", () => {
    if (clocks.practice.running) pause("practice");
    else { clocks.practice.running = true; clocks.practice.last = Date.now(); renderClocks(); }
  });
  for (const [id, mode] of [["review", "review"], ["challenge", "challenge"]]) {
    $(id).addEventListener("click", () => {
      const a = attempt();
      if (!a || !a.answer.trim()) { notice("Write an answer before requesting feedback.", "warn"); return; }
      const previousFeedback = a.feedback;
      const text = practiceMaterial(a);
      requestFeedback(mode, text, (feedback) => {
        if (!state.attempts.includes(a)) { notice("The attempt was removed before feedback arrived; feedback was not saved.", "warn"); return false; }
        a.feedback = a.feedback === previousFeedback ? feedback : `${a.feedback}\n\n--- New AI feedback ---\n${feedback}`;
        if (attempt() === a) {
          $("attempt-feedback").value = a.feedback;
          syncAiBox("attempt-feedback", true);
        }
      }, [$("review"), $("challenge")]);
    });
  }
  $("attempt-crosscheck-button").addEventListener("click", () => {
    const a = attempt();
    if (!a || !a.answer.trim() || !a.feedback.trim()) { notice("Add your answer and Grok feedback before requesting a cross-check.", "warn"); return; }
    const previous = a.crosscheck || "";
    const text = `${practiceMaterial(a)}\n\nGrok feedback:\n${a.feedback}`;
    requestFeedback("crosscheck", text, (feedback) => {
      if (!state.attempts.includes(a)) { notice("The attempt was removed before feedback arrived; feedback was not saved.", "warn"); return false; }
      a.crosscheck = (a.crosscheck || "") === previous ? feedback : `${a.crosscheck}\n\n--- New Gemini cross-check ---\n${feedback}`;
      if (attempt() === a) {
        $("attempt-crosscheck").value = a.crosscheck;
        syncAiBox("attempt-crosscheck", true);
      }
    }, [$("attempt-crosscheck-button")], "gemini");
  });

  $("new-topic").addEventListener("click", () => {
    const item = { id: crypto.randomUUID(), title: "", confidence: "Needs work", sitting: "", question: "", notes: "", next: "" };
    state.topics.push(item); currentTopic = item.id; save(); renderTopics(); renderTopic();
  });
  bindFields("topic", ["title", "confidence", "sitting", "question", "notes", "next"], topic, (key) => {
    if (key === "title" || key === "confidence") renderTopics();
  });
  $("delete-topic").addEventListener("click", () => {
    if (!confirm("Delete this topic and its notes?")) return;
    state.topics = state.topics.filter((t) => t.id !== currentTopic); currentTopic = null; save(); renderTopics(); renderTopic();
    notice("Topic deleted.", "info");
  });

  $("mock-sitting").addEventListener("change", (event) => { pause("mock"); state.mock.sitting = event.target.value; clocks.mock.session = 0; clocks.mock.reminded = false; save(); renderMock(); });
  $("mock-goal").addEventListener("change", (event) => {
    const goal = Number(event.target.value);
    if (!Number.isInteger(goal) || goal < 1 || goal > 360) { notice("Session goal must be between 1 and 360 minutes.", "warn"); event.target.value = mock().goal; return; }
    mock().goal = goal; clocks.mock.reminded = false; save();
  });
  $("mock-notes").addEventListener("input", (event) => { mock().notes = event.target.value; save(); });
  $("mock-toggle").addEventListener("click", () => {
    if (clocks.mock.running) pause("mock");
    else if (!state.mock.sitting) notice("Select a sitting before starting the mock.", "warn");
    else if (mock().elapsed >= MOCK_TOTAL_MS) notice("The mock is complete. Reset the timer to start again.", "info");
    else { clocks.mock.running = true; clocks.mock.last = Date.now(); clocks.mock.session = 0; clocks.mock.reminded = false; renderClocks(); }
  });
  $("mock-reset").addEventListener("click", () => {
    if (!confirm("Reset this sitting's mock timer and question checklist? Your attempts and mock review notes are kept.")) return;
    pause("mock"); mock().elapsed = 0; mock().checks = Array(questionCount(state.mock.sitting)).fill(false); clocks.mock.session = 0; save(); renderMock();
    notice("Mock timer and checklist reset.", "info");
  });

  bindFields("submission", ["evidence", "criteria", "draft", "feedback", "crosscheck"], () => state.submission, (key) => {
    if (key === "draft") renderSubmissionWordCount();
  });
  $("submission-review").addEventListener("click", () => {
    const s = state.submission;
    if (!s.evidence.trim() && !s.draft.trim()) { notice("Add project evidence or a draft before requesting feedback.", "warn"); return; }
    const previousFeedback = s.feedback;
    const text = `Project evidence:\n${s.evidence}\n\nRequirements and sources:\n${s.criteria}\n\nDraft:\n${s.draft}`;
    requestFeedback("submission", text, (feedback) => {
      if (state.submission !== s) { notice("The submission was replaced before feedback arrived; feedback was not saved.", "warn"); return false; }
      s.feedback = s.feedback === previousFeedback ? feedback : `${s.feedback}\n\n--- New AI feedback ---\n${feedback}`;
      $("submission-feedback").value = s.feedback;
      syncAiBox("submission-feedback", true);
    }, [$("submission-review")]);
  });
  $("submission-crosscheck-button").addEventListener("click", () => {
    const s = state.submission;
    if ((!s.evidence.trim() && !s.draft.trim()) || !s.feedback.trim()) { notice("Add project evidence or a draft and Grok feedback before requesting a cross-check.", "warn"); return; }
    const previous = s.crosscheck || "";
    const text = `Project evidence:\n${s.evidence}\n\nRequirements and sources:\n${s.criteria}\n\nDraft:\n${s.draft}\n\nGrok feedback:\n${s.feedback}`;
    requestFeedback("crosscheck", text, (feedback) => {
      if (state.submission !== s) { notice("The submission was replaced before feedback arrived; feedback was not saved.", "warn"); return false; }
      s.crosscheck = (s.crosscheck || "") === previous ? feedback : `${s.crosscheck}\n\n--- New Gemini cross-check ---\n${feedback}`;
      $("submission-crosscheck").value = s.crosscheck;
      syncAiBox("submission-crosscheck", true);
    }, [$("submission-crosscheck-button")], "gemini");
  });

  $("export").addEventListener("click", () => {
    tick("practice"); tick("mock");
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `fle-coach-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice("Exported JSON backup.", "success");
  });
  $("import").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      if (!validState(imported)) throw new Error("Invalid or unsupported backup format.");
      if (!confirm("Replace all current browser data with this backup? Export first if needed.")) return;
      pauseAll();
      const previous = state;
      state = imported;
      if (!save()) { state = previous; return; }
      currentAttempt = null; currentTopic = null; clocks.mock.session = 0;
      renderLearning(); renderAttempts(); renderAttempt(); renderTopics(); renderTopic(); renderMock(); renderSubmission(); renderProgress();
      notice("Backup imported.", "success");
    } catch (error) { notice(`Import failed: ${error.message}`, "error"); }
    finally { event.target.value = ""; }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseAll(); });
  window.addEventListener("pagehide", pauseAll);
  setInterval(() => { tick("practice"); tick("mock"); renderClocks(); }, 1000);
  renderLearning(); renderAttempts(); renderAttempt(); renderTopics(); renderTopic(); renderMock(); renderSubmission(); renderProgress();
}
start();
