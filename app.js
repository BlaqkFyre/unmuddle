// Unmuddle: make scattered things clear.
// Mise (collect snippets) → Scatterboard (arrange them) → Unmuddle (put them in order and export).
// Everything is saved in this browser's localStorage under KEY. Backups are JSON files.
"use strict";
const KEY = "unmuddle-v1";
const COLORS = ["yellow", "pink", "blue", "green", "purple", "white"];
const NOTE_W = 220, NOTE_H = 170;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---------- Data ----------
let S = load();
const ui = { sift: "", miseColor: "yellow", split: false, read: false, zoom: 1 };

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.projects)) { s.projects = s.projects.map(cleanProject).filter(Boolean); return s; } } catch (e) { console.error(e); }
  return { version: 1, mode: "auto", projects: [] };
}
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Couldn't save: this browser's storage may be full. Download a backup now."); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); }
window.addEventListener("pagehide", save);
function touch(p, soon) { p.updated = now(); soon ? saveSoon() : save(); }

// Makes sure a project (from storage or a backup file) has every field the app expects.
function cleanProject(p) {
  if (!p || typeof p !== "object" || !p.id) return null;
  const cards = (Array.isArray(p.cards) ? p.cards : []).filter(c => c && c.id).map((c, i) => ({
    id: String(c.id), text: String(c.text ?? ""), color: COLORS.includes(c.color) ? c.color : "yellow",
    x: Number.isFinite(c.x) ? c.x : 40 + (i % 5) * 250, y: Number.isFinite(c.y) ? c.y : 40 + Math.floor(i / 5) * 200,
    z: Number.isFinite(c.z) ? c.z : i + 1, created: Number(c.created) || now(), updated: Number(c.updated) || now(),
  }));
  const ids = new Set(cards.map(c => c.id));
  const draft = (Array.isArray(p.draft) ? p.draft : []).filter(d => d && d.id && (d.kind === "heading" || (d.kind === "card" && ids.has(d.card))))
    .map(d => d.kind === "heading" ? { id: String(d.id), kind: "heading", text: String(d.text ?? "") } : { id: String(d.id), kind: "card", card: String(d.card) });
  return { id: String(p.id), name: String(p.name || "Untitled project"), title: String(p.title ?? ""), created: Number(p.created) || now(), updated: Number(p.updated) || now(), cards, draft };
}

const getCard = (p, id) => p.cards.find(c => c.id === id);
const placedSet = p => new Set(p.draft.filter(d => d.kind === "card").map(d => d.card));
const maxZ = p => p.cards.reduce((m, c) => Math.max(m, c.z || 0), 0);
const draftTitle = p => (p.title || "").trim() || p.name;
const draftItems = p => p.draft.map(d => d.kind === "heading" ? { kind: "heading", text: d.text.trim() } : { kind: "card", text: (getCard(p, d.card)?.text || "").trim() }).filter(it => it.text);

// First free spot on the board, in a grid of note-sized cells.
function nextSpot(p, taken = []) {
  const boxes = [...p.cards, ...taken];
  for (let i = 0; i < 2000; i++) {
    const x = 40 + (i % 5) * (NOTE_W + 30), y = 40 + Math.floor(i / 5) * (NOTE_H + 30);
    if (!boxes.some(c => Math.abs(c.x - x) < NOTE_W && Math.abs(c.y - y) < NOTE_H)) return { x, y };
  }
  return { x: 40, y: 40 };
}

// ---------- Theme ----------
const mq = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const m = S.mode || "auto";
  document.documentElement.dataset.theme = m === "auto" ? (mq.matches ? "dark" : "light") : m;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = document.documentElement.dataset.theme === "dark" ? "#282c30" : "#0f8b8d";
}
mq.addEventListener("change", applyTheme);
const MODE_LABEL = { auto: "◐ Auto", light: "☀ Light", dark: "☾ Dark" };

// ---------- Routing ----------
function route() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "p" && h[1]) {
    const p = S.projects.find(x => x.id === h[1]);
    if (p) return { p, view: ["mise", "board", "unmuddle"].includes(h[2]) ? h[2] : "mise" };
  }
  return { p: null };
}
window.addEventListener("hashchange", () => { ui.read = false; render(); window.scrollTo(0, 0); });

// ---------- Rendering ----------
const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0f8b8d"/><rect x="9" y="12" width="14" height="11" rx="2.5" fill="#fff4b8" transform="rotate(-12 16 17.5)"/><rect x="26" y="8" width="13" height="10" rx="2.5" fill="#ffd9e2" transform="rotate(10 32.5 13)"/><rect x="43" y="14" width="12" height="10" rx="2.5" fill="#d6ebff" transform="rotate(-6 49 19)"/><rect x="12" y="34" width="40" height="5" rx="2.5" fill="#fff"/><rect x="12" y="43" width="40" height="5" rx="2.5" fill="#fff" opacity=".85"/><rect x="12" y="52" width="26" height="5" rx="2.5" fill="#fff" opacity=".7"/></svg>`;

function topbar(inner = "") {
  return `<header class="top"><a class="brand" href="#/" title="All projects">${LOGO}<span>Unmuddle</span></a>${inner}<button class="btn mode" data-act="mode" title="Colour mode">${MODE_LABEL[S.mode || "auto"]}</button></header>`;
}

function render() {
  applyTheme();
  const r = route(), app = $("#app");
  if (!r.p) { app.innerHTML = homeHTML(); document.title = "Unmuddle"; return; }
  app.innerHTML = projectHTML(r.p, r.view);
  document.title = `${r.p.name} · Unmuddle`;
  $$(".snip-text").forEach(grow);
  applySift();
  if (r.view === "board") setupBoard(r.p);
  if (r.view === "unmuddle" && !ui.read) setupDraft(r.p);
}

function fmtDate(t) {
  const d = new Date(t), today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function homeHTML() {
  const ps = [...S.projects].sort((a, b) => b.updated - a.updated);
  return topbar() + `<main class="home">
  <section class="hero">
    <h1>Make scattered things clear.</h1>
    <p>Start a project for each piece of writing, then gather your bits and pieces, arrange them, and turn them into something finished.</p>
    <div class="steps">
      <div class="step"><b>1 · Mise</b><p>Paste or jot snippets as they come. Everything in its place, ready to use.</p></div>
      <div class="step"><b>2 · Scatterboard</b><p>Spread your snippets out like sticky notes. Drag, colour and group them.</p></div>
      <div class="step"><b>3 · Unmuddle</b><p>Put the pieces in order, add headings, edit, then export to Word or Markdown.</p></div>
    </div>
    <form class="new-project" data-form="new-project">
      <input name="name" placeholder="Name your new project" maxlength="120" required autocomplete="off">
      <button class="btn primary">Create project</button>
    </form>
  </section>
  <section>
    <h2>Projects</h2>
    ${ps.length ? `<div class="project-grid">${ps.map(projectCard).join("")}</div>` : `<p class="empty">No projects yet. Name one above to start collecting snippets.</p>`}
  </section>
  <section class="backup">
    <h2>Backup</h2>
    <p class="muted">Your work is saved in this browser on this device. Download a backup file to keep a safe copy, move your projects to another device, or store them in GitHub. Restoring adds projects from the file and updates any that are newer in the file.</p>
    <div class="btn-row"><button class="btn" data-act="backup">Download backup</button><button class="btn" data-act="restore">Restore from backup</button></div>
  </section>
</main>`;
}
function projectCard(p) {
  const placed = placedSet(p).size;
  return `<article class="project-card">
    <a href="#/p/${p.id}/mise" class="project-open"><h3>${esc(p.name)}</h3>
      <p class="muted small">${plural(p.cards.length, "snippet")} · ${placed} in draft</p>
      <p class="muted small">Updated ${fmtDate(p.updated)}</p></a>
    <div class="card-actions"><button class="mini" data-act="rename" data-id="${p.id}">Rename</button><button class="mini danger" data-act="delete-project" data-id="${p.id}">Delete</button></div>
  </article>`;
}

function projectHTML(p, view) {
  const placed = placedSet(p);
  const tabs = [
    ["mise", "Mise", "collect", p.cards.length],
    ["board", "Scatterboard", "arrange", ""],
    ["unmuddle", "Unmuddle", "compile", p.cards.length ? `${placed.size}/${p.cards.length}` : ""],
  ];
  return topbar(`<span class="crumb">/</span><button class="proj-name" data-act="rename" data-id="${p.id}" title="Rename project">${esc(p.name)}</button>`) +
    `<nav class="tabs">${tabs.map(([k, l, sub, n]) => `<a href="#/p/${p.id}/${k}" class="tab ${k === view ? "on" : ""}">${l}${n !== "" ? ` <span class="count">${n}</span>` : ""}<small>${sub}</small></a>`).join("")}</nav>
  <main class="view view-${view}">${view === "mise" ? miseHTML(p, placed) : view === "board" ? boardHTML(p, placed) : unmuddleHTML(p, placed)}</main>`;
}

const siftHTML = () => `<input type="search" class="sift" id="sift" placeholder="Sift: find snippets…" value="${esc(ui.sift)}">`;
const swatches = (cur, act) => `<span class="swatches" role="group" aria-label="Colour">${COLORS.map(c => `<button class="swatch c-${c} ${c === cur ? "on" : ""}" data-act="${act}" data-color="${c}" title="${c}" aria-label="${c}"></button>`).join("")}</span>`;
const cycleBtn = c => `<button class="swatch cycle c-${c.color}" data-act="cycle-color" data-id="${c.id}" title="Change colour" aria-label="Change colour"></button>`;
const inDraft = (c, placed) => placed.has(c.id) ? `<span class="pill" title="This snippet is in the Unmuddle draft">In draft</span>` : "";

// --- Mise ---
function miseHTML(p, placed) {
  const cards = [...p.cards].sort((a, b) => b.created - a.created);
  return `<section class="composer">
    <textarea id="mise-input" placeholder="Paste or type a snippet…  (Ctrl+Enter to add)" aria-label="New snippet"></textarea>
    <div class="composer-row">
      ${swatches(ui.miseColor, "mise-color")}
      <label class="check"><input type="checkbox" id="mise-split" ${ui.split ? "checked" : ""}> Split on blank lines</label>
      <button class="btn primary" data-act="mise-add">Add to Mise</button>
    </div>
  </section>
  <div class="toolbar">${siftHTML()}<span class="muted small">${plural(cards.length, "snippet")}, newest first</span></div>
  <div class="mise-list">${cards.length ? cards.map(c => miseCard(c, placed)).join("") : `<p class="empty">Nothing here yet. Paste your first snippet above.</p>`}</div>`;
}
const miseCard = (c, placed) => `<article class="snip c-${c.color}" data-card="${c.id}">
  <textarea class="snip-text" data-edit="${c.id}" rows="1" aria-label="Snippet">${esc(c.text)}</textarea>
  <footer>${inDraft(c, placed)}<span class="muted small">${fmtDate(c.created)}</span><span class="spacer"></span>${cycleBtn(c)}<button class="mini danger" data-act="delete-card" data-id="${c.id}">Delete</button></footer>
</article>`;

// --- Scatterboard ---
function boardSize(p) {
  return {
    w: Math.max(2400, ...p.cards.map(c => c.x + NOTE_W + 600)),
    h: Math.max(1600, ...p.cards.map(c => c.y + NOTE_H + 500)),
  };
}
function boardHTML(p, placed) {
  const { w, h } = boardSize(p), z = ui.zoom;
  return `<div class="toolbar">${siftHTML()}
    <button class="btn" data-act="board-add">+ Note</button>
    <button class="btn" data-act="tidy" title="Line notes up in a grid: draft order first, then the rest">Tidy</button>
    <span class="zoom"><button class="btn sq" data-act="zoom-out" aria-label="Zoom out">−</button><span class="small">${Math.round(z * 100)}%</span><button class="btn sq" data-act="zoom-in" aria-label="Zoom in">+</button></span>
  </div>
  <div class="board-wrap" id="board-wrap">
    <div class="board" id="board" style="width:${w * z}px;height:${h * z}px;background-size:${24 * z}px ${24 * z}px">
      <div class="board-inner" style="width:${w}px;height:${h}px;transform:scale(${z})">${p.cards.map(c => boardNote(c, placed)).join("")}</div>
    </div>
  </div>`;
}
const boardNote = (c, placed) => `<div class="note c-${c.color}" data-card="${c.id}" style="left:${c.x}px;top:${c.y}px;z-index:${c.z}">
  <div class="note-bar"><span class="grip" aria-hidden="true">⠿</span>${inDraft(c, placed)}<span class="spacer"></span>${cycleBtn(c)}<button class="mini" data-act="edit-note" data-id="${c.id}">Edit</button></div>
  <div class="note-text">${esc(c.text)}</div>
</div>`;

// --- Unmuddle ---
function unmuddleHTML(p, placed) {
  const tools = `<div class="toolbar">
    <input class="title-input" id="draft-title" value="${esc(draftTitle(p))}" placeholder="Document title" aria-label="Document title">
    <span class="seg"><button class="mini ${ui.read ? "" : "on"}" data-act="read-off">Arrange</button><button class="mini ${ui.read ? "on" : ""}" data-act="read-on">Read</button></span>
    <span class="seg"><button class="mini" data-act="copy">Copy text</button><button class="mini" data-act="export-md">Markdown</button><button class="mini" data-act="export-docx">Word</button></span>
  </div>`;
  if (ui.read) {
    const items = draftItems(p);
    return tools + `<article class="read">${items.length ? Exporter.toHTML(Exporter.compile(draftTitle(p), items)) : `<h1>${esc(draftTitle(p))}</h1><p class="empty">The draft is empty. Switch to Arrange and add some pieces.</p>`}</article>`;
  }
  const unplaced = p.cards.filter(c => !placed.has(c.id)).sort((a, b) => a.created - b.created);
  return tools + `<div class="um-cols">
    <section class="panel um-pieces">
      <header><h2>Pieces</h2><span class="muted small">${unplaced.length} not placed</span><span class="spacer"></span>${unplaced.length > 1 ? `<button class="mini" data-act="place-all">Add all</button>` : ""}</header>
      ${unplaced.map(c => `<article class="piece c-${c.color}"><div class="piece-text">${esc(c.text) || "<em>Empty</em>"}</div><button class="mini primary" data-act="place" data-id="${c.id}">Add to draft →</button></article>`).join("") ||
        `<p class="empty">${p.cards.length ? "Every snippet is in the draft." : "Add snippets in Mise first."}</p>`}
    </section>
    <section class="panel um-draft">
      <header><h2>Draft</h2><span class="muted small">drag ⠿ to reorder</span><span class="spacer"></span><button class="mini" data-act="add-heading">+ Section heading</button></header>
      <ol class="draft-list" id="draft-list">${p.draft.map(d => draftItem(p, d)).join("")}</ol>
      ${p.draft.length ? "" : `<p class="empty">Add pieces from the left, then put them in order. Editing a piece here edits the snippet everywhere.</p>`}
    </section>
  </div>`;
}
function draftItem(p, d) {
  const acts = `<span class="d-actions"><button class="mini" data-act="up" data-did="${d.id}" aria-label="Move up">↑</button><button class="mini" data-act="down" data-did="${d.id}" aria-label="Move down">↓</button><button class="mini danger" data-act="unplace" data-did="${d.id}" title="Take out of the draft (the snippet stays in Mise)" aria-label="Take out of draft">✕</button></span>`;
  const handle = `<span class="handle" title="Drag to reorder" aria-hidden="true">⠿</span>`;
  if (d.kind === "heading") return `<li class="d-item d-heading" data-did="${d.id}">${handle}<input class="heading-input" data-hedit="${d.id}" value="${esc(d.text)}" placeholder="Section heading" aria-label="Section heading">${acts}</li>`;
  const c = getCard(p, d.card);
  return `<li class="d-item c-${c.color}" data-did="${d.id}">${handle}<textarea class="snip-text" data-edit="${c.id}" rows="1" aria-label="Piece">${esc(c.text)}</textarea>${acts}</li>`;
}

// ---------- Behaviour ----------
function grow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }

function applySift() {
  const q = ui.sift.trim().toLowerCase(), p = route().p;
  if (!p) return;
  $$("[data-card]").forEach(el => {
    const c = getCard(p, el.dataset.card);
    el.classList.toggle("nomatch", !!q && !!c && !c.text.toLowerCase().includes(q));
  });
}

function addSnippets(p, raw) {
  const text = raw.replace(/\r/g, "").trim();
  if (!text) return 0;
  const parts = ui.split ? text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean) : [text];
  const t = now(), added = [];
  let z = maxZ(p);
  parts.forEach((txt, i) => {
    const pos = nextSpot(p, added);
    const c = { id: uid(), text: txt, color: ui.miseColor, x: pos.x, y: pos.y, z: ++z, created: t + i, updated: t + i };
    added.push(c); p.cards.push(c);
  });
  touch(p);
  return parts.length;
}

function snapshot(p) {
  const snap = JSON.stringify({ cards: p.cards, draft: p.draft });
  return () => { Object.assign(p, JSON.parse(snap)); touch(p); render(); };
}

function moveDraft(p, did, dir) {
  const i = p.draft.findIndex(d => d.id === did), j = i + dir;
  if (i < 0 || j < 0 || j >= p.draft.length) return;
  [p.draft[i], p.draft[j]] = [p.draft[j], p.draft[i]];
  touch(p); render();
  $(`[data-did="${did}"] .handle`)?.closest(".d-item")?.scrollIntoView({ block: "nearest" });
}

function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileName = s => (String(s).replace(/[\\/:*?"<>|\x00-\x1f]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "unmuddle");
const stamp = () => new Date().toISOString().slice(0, 10);

// Board: dragging notes (mouse and touch) and editing in place.
function setupBoard(p) {
  const wrap = $("#board-wrap"), inner = $(".board-inner");
  if (ui.boardScroll && ui.boardScroll.id === p.id) { wrap.scrollLeft = ui.boardScroll.x; wrap.scrollTop = ui.boardScroll.y; }
  wrap.addEventListener("scroll", () => { ui.boardScroll = { id: p.id, x: wrap.scrollLeft, y: wrap.scrollTop }; }, { passive: true });
  inner.addEventListener("pointerdown", e => {
    const note = e.target.closest(".note");
    if (!note || e.button !== 0 || e.target.closest("button, textarea")) return;
    const c = getCard(p, note.dataset.card);
    if (!c) return;
    c.z = maxZ(p) + 1; note.style.zIndex = c.z;
    const sx = e.clientX, sy = e.clientY, ox = c.x, oy = c.y;
    let moved = false;
    note.setPointerCapture(e.pointerId);
    const move = ev => {
      const dx = (ev.clientX - sx) / ui.zoom, dy = (ev.clientY - sy) / ui.zoom;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true; note.classList.add("dragging");
      c.x = Math.max(0, Math.round(ox + dx)); c.y = Math.max(0, Math.round(oy + dy));
      note.style.left = c.x + "px"; note.style.top = c.y + "px";
    };
    const up = () => {
      note.removeEventListener("pointermove", move); note.removeEventListener("pointerup", up); note.removeEventListener("pointercancel", up);
      note.classList.remove("dragging");
      touch(p);
      if (moved) { // grow the board if a note was dragged near its edge
        const { w, h } = boardSize(p), board = $("#board");
        board.style.width = w * ui.zoom + "px"; board.style.height = h * ui.zoom + "px"; inner.style.width = w + "px"; inner.style.height = h + "px";
      }
    };
    note.addEventListener("pointermove", move); note.addEventListener("pointerup", up); note.addEventListener("pointercancel", up);
  });
  inner.addEventListener("dblclick", e => { const n = e.target.closest(".note"); if (n && !e.target.closest("button, textarea")) editNote(p, n.dataset.card); });
}
function editNote(p, id) {
  const note = $(`.note[data-card="${id}"]`), c = getCard(p, id);
  const div = note && $(".note-text", note);
  if (!div) return;
  const ta = document.createElement("textarea");
  ta.className = "note-edit"; ta.value = c.text; ta.setAttribute("aria-label", "Note text");
  div.replaceWith(ta); ta.focus(); grow(ta);
  ta.addEventListener("input", () => { c.text = ta.value; c.updated = now(); grow(ta); touch(p, true); });
  ta.addEventListener("keydown", e => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) ta.blur(); });
  ta.addEventListener("blur", () => {
    if (!c.text.trim()) { p.cards = p.cards.filter(x => x !== c); p.draft = p.draft.filter(d => d.card !== c.id); touch(p); note.remove(); return; }
    const d = document.createElement("div"); d.className = "note-text"; d.textContent = c.text;
    ta.replaceWith(d); touch(p); applySift();
  });
}

// Draft: drag the ⠿ handle to reorder (mouse and touch).
function setupDraft(p) {
  const list = $("#draft-list");
  if (!list) return;
  list.addEventListener("pointerdown", e => {
    const handle = e.target.closest(".handle");
    if (!handle || e.button !== 0) return;
    e.preventDefault();
    const item = handle.closest(".d-item");
    item.classList.add("dragging");
    const pid = e.pointerId;
    const move = ev => {
      if (ev.pointerId !== pid) return;
      let before = null;
      for (const it of $$(".d-item", list)) {
        if (it === item) continue;
        const r = it.getBoundingClientRect();
        if (ev.clientY < r.top + r.height / 2) { before = it; break; }
      }
      if (before) { if (item.nextElementSibling !== before) list.insertBefore(item, before); }
      else if (list.lastElementChild !== item) list.appendChild(item);
      if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > innerHeight - 50) window.scrollBy(0, 14);
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      item.classList.remove("dragging");
      const order = $$(".d-item", list).map(x => x.dataset.did);
      p.draft.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      touch(p);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  });
}

// ---------- Events ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act, r = route(), p = r.p;
  const proj = id => S.projects.find(x => x.id === id);

  switch (act) {
    case "mode": S.mode = { auto: "light", light: "dark", dark: "auto" }[S.mode || "auto"]; save(); render(); break;

    case "rename": {
      const pr = proj(b.dataset.id); if (!pr) break;
      const name = prompt("Project name:", pr.name);
      if (name && name.trim()) { pr.name = name.trim().slice(0, 120); touch(pr); render(); }
      break;
    }
    case "delete-project": {
      const pr = proj(b.dataset.id); if (!pr) break;
      if (!confirm(`Delete "${pr.name}" and its ${plural(pr.cards.length, "snippet")}?\n\nThis can't be undone unless you have a backup file.`)) break;
      S.projects = S.projects.filter(x => x !== pr); save(); render(); toast(`Deleted "${pr.name}"`);
      break;
    }
    case "backup": {
      const data = { app: "Unmuddle", version: 1, exported: new Date().toISOString(), projects: S.projects };
      download(`unmuddle-backup-${stamp()}.json`, new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      toast(`Backup downloaded (${plural(S.projects.length, "project")})`);
      break;
    }
    case "restore": $("#restore-file").click(); break;

    case "mise-color": ui.miseColor = b.dataset.color; $$('[data-act="mise-color"]').forEach(x => x.classList.toggle("on", x === b)); $("#mise-input")?.focus(); break;
    case "mise-add": {
      const input = $("#mise-input"), n = addSnippets(p, input.value);
      if (!n) { input.focus(); toast("Type or paste something first"); break; }
      render(); $("#mise-input").focus(); toast(n > 1 ? `Added ${n} snippets` : "Added to Mise");
      break;
    }
    case "cycle-color": {
      const c = getCard(p, b.dataset.id); if (!c) break;
      c.color = COLORS[(COLORS.indexOf(c.color) + 1) % COLORS.length]; c.updated = now(); touch(p);
      const host = b.closest(".snip, .note");
      [host, b].forEach(el => { el.className = el.className.replace(/\bc-\w+/, "c-" + c.color); });
      break;
    }
    case "delete-card": {
      const undo = snapshot(p);
      p.cards = p.cards.filter(c => c.id !== b.dataset.id); p.draft = p.draft.filter(d => d.card !== b.dataset.id);
      touch(p); render(); toast("Snippet deleted", undo);
      break;
    }

    case "board-add": {
      const wrap = $("#board-wrap");
      const x = Math.round(wrap.scrollLeft / ui.zoom + Math.min(wrap.clientWidth / ui.zoom, 900) / 2 - NOTE_W / 2);
      const y = Math.round(wrap.scrollTop / ui.zoom + Math.min(wrap.clientHeight / ui.zoom, 600) / 2 - NOTE_H / 2);
      const c = { id: uid(), text: "", color: ui.miseColor, x: Math.max(0, x), y: Math.max(0, y), z: maxZ(p) + 1, created: now(), updated: now() };
      p.cards.push(c); touch(p); render(); editNote(p, c.id);
      break;
    }
    case "edit-note": editNote(p, b.dataset.id); break;
    case "tidy": {
      const undo = snapshot(p), placed = placedSet(p);
      const order = [...p.draft.filter(d => d.kind === "card").map(d => getCard(p, d.card)), ...p.cards.filter(c => !placed.has(c.id)).sort((a, b) => a.created - b.created)];
      const cols = Math.max(2, Math.min(6, Math.floor(($("#board-wrap").clientWidth / ui.zoom - 40) / (NOTE_W + 30))));
      order.forEach((c, i) => { c.x = 40 + (i % cols) * (NOTE_W + 30); c.y = 40 + Math.floor(i / cols) * (NOTE_H + 70); });
      touch(p); render(); toast("Notes tidied into a grid", undo);
      break;
    }
    case "zoom-in": case "zoom-out": {
      ui.zoom = Math.round(Math.min(1.5, Math.max(0.3, ui.zoom + (act === "zoom-in" ? 0.1 : -0.1))) * 10) / 10;
      render();
      break;
    }

    case "read-on": case "read-off": ui.read = act === "read-on"; render(); break;
    case "place": p.draft.push({ id: uid(), kind: "card", card: b.dataset.id }); touch(p); render(); break;
    case "place-all": {
      const placed = placedSet(p);
      p.cards.filter(c => !placed.has(c.id)).sort((a, b) => a.created - b.created).forEach(c => p.draft.push({ id: uid(), kind: "card", card: c.id }));
      touch(p); render();
      break;
    }
    case "unplace": p.draft = p.draft.filter(d => d.id !== b.dataset.did); touch(p); render(); break;
    case "add-heading": {
      const d = { id: uid(), kind: "heading", text: "" };
      p.draft.push(d); touch(p); render();
      const inp = $(`[data-hedit="${d.id}"]`); inp?.focus(); inp?.scrollIntoView({ block: "center" });
      break;
    }
    case "up": moveDraft(p, b.dataset.did, -1); break;
    case "down": moveDraft(p, b.dataset.did, 1); break;

    case "copy": case "export-md": case "export-docx": {
      const items = draftItems(p), title = draftTitle(p);
      if (!items.length) { toast("The draft is empty. Add some pieces first."); break; }
      if (act === "copy") {
        try { await navigator.clipboard.writeText(Exporter.toPlain(title, items)); toast("Copied the draft as plain text"); }
        catch { toast("Couldn't copy here. Try Markdown or Word instead."); }
      } else if (act === "export-md") {
        download(`${fileName(title)}.md`, new Blob([Exporter.toMarkdown(title, items)], { type: "text/markdown;charset=utf-8" }));
        toast("Markdown file downloaded");
      } else {
        download(`${fileName(title)}.docx`, Exporter.toDocx(title, items));
        toast("Word file downloaded");
      }
      break;
    }
  }
});

document.addEventListener("submit", e => {
  if (e.target.dataset.form !== "new-project") return;
  e.preventDefault();
  const name = new FormData(e.target).get("name").trim();
  if (!name) return;
  const p = { id: uid(), name: name.slice(0, 120), title: "", created: now(), updated: now(), cards: [], draft: [] };
  S.projects.push(p); save();
  location.hash = `#/p/${p.id}/mise`;
});

document.addEventListener("input", e => {
  const el = e.target, p = route().p;
  if (el.id === "sift") { ui.sift = el.value; applySift(); return; }
  if (!p) return;
  if (el.dataset.edit) { const c = getCard(p, el.dataset.edit); if (c) { c.text = el.value; c.updated = now(); grow(el); touch(p, true); } }
  else if (el.dataset.hedit) { const d = p.draft.find(x => x.id === el.dataset.hedit); if (d) { d.text = el.value; touch(p, true); } }
  else if (el.id === "draft-title") { p.title = el.value; touch(p, true); }
});
document.addEventListener("change", e => {
  if (e.target.id === "mise-split") ui.split = e.target.checked;
  if (e.target.id === "draft-title" && !e.target.value.trim()) { e.target.value = route().p?.name || ""; }
});
document.addEventListener("keydown", e => {
  if (e.target.id === "mise-input" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('[data-act="mise-add"]').click(); }
});
window.addEventListener("resize", () => $$(".snip-text").forEach(grow));

// Restore from a backup file: adds new projects and replaces ones that are newer in the file.
$("#restore-file").addEventListener("change", async e => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = (Array.isArray(data) ? data : data.projects || []).map(cleanProject).filter(Boolean);
    if (!incoming.length) throw new Error("no projects");
    let added = 0, updated = 0, kept = 0;
    for (const p of incoming) {
      const i = S.projects.findIndex(x => x.id === p.id);
      if (i < 0) { S.projects.push(p); added++; }
      else if (p.updated > S.projects[i].updated) { S.projects[i] = p; updated++; }
      else kept++;
    }
    save(); render();
    toast(`Restored: ${added} added, ${updated} updated${kept ? `, ${kept} already up to date` : ""}`);
  } catch (err) {
    toast("That file isn't an Unmuddle backup.");
  }
});

// ---------- Toast ----------
function toast(msg, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button class="mini" id="toast-undo">Undo</button>` : ""}`;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), undo ? 7000 : 2600);
  if (undo) $("#toast-undo").onclick = () => { undo(); t.classList.remove("show"); };
}

// ---------- Start ----------
render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
