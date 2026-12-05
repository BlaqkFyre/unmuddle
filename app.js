// Unmuddle: make scattered things clear.
// Mise (collect snippets) → Scatterboard (arrange them) → Unmuddle (put them in order and export).
// Everything is saved in this browser's localStorage under KEY. Backups are JSON files.
"use strict";
const KEY = "unmuddle-v1";
const COLORS = ["yellow", "pink", "blue", "green", "purple", "white"];
// Note widths on the board: a share of a 1200px reference width (S 20%, M 30%, L 40%, XL 50%).
const SIZES = { S: 240, M: 360, L: 480, XL: 600 };
// On phones the board is a 6-unit grid: S = 3 per row, M and L = 2 per row, XL = 1 per row.
const PHONE_SPAN = { S: 2, M: 3, L: 3, XL: 6 };
// The board is a 24px grid. Notes snap to it, sit 24px apart, and start 48px from the edge.
const UNIT = 24, MARGIN = 48, GAP = 24;
const NOTE_H = 192; // rough note height, used when finding free space
const snap = v => Math.round(v / UNIT) * UNIT;
// Drag-resize limits. A custom width is kept in card.w; card.size stays the nearest preset (used on phones).
const MIN_W = 168, MAX_W = 1200, MIN_H = 120, MAX_H = 1200;
const nearestSize = w => Object.keys(SIZES).reduce((a, b) => Math.abs(SIZES[b] - w) < Math.abs(SIZES[a] - w) ? b : a);
const presetFor = w => Object.keys(SIZES).find(k => SIZES[k] === w);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const phoneMQ = matchMedia("(max-width: 700px)");
const isPhone = () => phoneMQ.matches;

// ---------- Data ----------
let S; // loaded at the bottom of this file, once every helper is defined
const ui = {
  pid: null, sift: "", wholeWord: false, currentId: null, miseColor: "yellow", split: false, read: false, zoom: 1,
  tags: [], tagMode: "any", // tag filter on Mise and the board (lower-case tag names)
  umTags: [],               // tag filter on Unmuddle's Pieces list
  composeTags: [],          // tags given to new snippets in Mise
};

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { console.error(e); }
  if (!s || !Array.isArray(s.projects)) s = { version: 1, mode: "auto", projects: [] };
  s.projects = s.projects.map(cleanProject).filter(Boolean);
  s.prefs = { umTagFilter: true, numberSpacing: true, cloudOpen: false, cloudSide: "top", style: "", boardShow: "all", ...(s.prefs || {}) };
  if (!["all", "snippets", "gleanings"].includes(s.prefs.boardShow)) s.prefs.boardShow = "all";
  return s;
}
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  if (!S) return; // never overwrite saved work if loading failed
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Couldn't save: this browser's storage may be full. Download a backup now."); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); }
window.addEventListener("pagehide", save);
function touch(p, soon) { p.updated = now(); soon ? saveSoon() : save(); }

const normTag = t => String(t ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
function cleanTags(list) {
  const out = [], seen = new Set();
  for (const t of Array.isArray(list) ? list : []) { const n = normTag(t), k = n.toLowerCase(); if (n && !seen.has(k)) { seen.add(k); out.push(n); } }
  return out;
}
// Makes sure a project (from storage or a backup file) has every field the app expects.
function cleanProject(p) {
  if (!p || typeof p !== "object" || !p.id) return null;
  const cards = (Array.isArray(p.cards) ? p.cards : []).filter(c => c && c.id).map((c, i) => ({
    id: String(c.id), text: String(c.text ?? ""), color: COLORS.includes(c.color) ? c.color : "yellow",
    x: Number.isFinite(c.x) ? c.x : MARGIN + (i % 4) * (SIZES.S + GAP), y: Number.isFinite(c.y) ? c.y : MARGIN + Math.floor(i / 4) * (NOTE_H + GAP),
    z: Number.isFinite(c.z) ? c.z : i + 1, created: Number(c.created) || now(), updated: Number(c.updated) || now(),
    tags: cleanTags(c.tags),
    cloud: c.cloud !== false, // in the word cloud unless turned off
    size: SIZES[c.size] ? c.size : "S", // notes from before sizes existed were about S width
    w: Number.isFinite(c.w) && c.w >= MIN_W && c.w <= MAX_W ? snap(c.w) : null, // custom width from drag-resize
    h: Number.isFinite(c.h) && c.h >= MIN_H && c.h <= MAX_H ? snap(c.h) : null, // fixed height from drag-resize (null = fits the text)
    // Gleanings: words picked out of this snippet. text = the words (as selected), note = your own words about them,
    // nth = which occurrence of those words in the snippet (0 = first), open = shown as a note (false = a pill).
    gleans: (Array.isArray(c.gleans) ? c.gleans : []).filter(g => g && g.id && String(g.text ?? "").trim()).map(g => ({
      id: String(g.id), text: String(g.text), note: String(g.note ?? ""), nth: Number.isInteger(g.nth) && g.nth >= 0 ? g.nth : 0,
      open: g.open !== false, created: Number(g.created) || now() })),
  }));
  const ids = new Set(cards.map(c => c.id)), gleanIds = new Set(cards.flatMap(c => c.gleans.map(g => c.id + "/" + g.id)));
  const draft = (Array.isArray(p.draft) ? p.draft : []).filter(d => d && d.id && (d.kind === "heading" || (d.kind === "card" && ids.has(d.card)) || (d.kind === "glean" && gleanIds.has(d.card + "/" + d.glean))))
    .map(d => d.kind === "heading" ? { id: String(d.id), kind: "heading", text: String(d.text ?? "") }
      : d.kind === "glean" ? { id: String(d.id), kind: "glean", card: String(d.card), glean: String(d.glean) }
      : { id: String(d.id), kind: "card", card: String(d.card) });
  const lowerList = list => [...new Set((Array.isArray(list) ? list : []).map(x => normTag(x).toLowerCase()).filter(Boolean))];
  return { id: String(p.id), name: String(p.name || "Untitled project"), title: String(p.title ?? ""), created: Number(p.created) || now(), updated: Number(p.updated) || now(), cards, draft,
    cloudOffTags: lowerList(p.cloudOffTags), // tags whose notes are left out of the word cloud
    cloudIgnore: lowerList(p.cloudIgnore), // extra words the word cloud skips
    cloudByMeaning: p.cloudByMeaning === true, // word cloud: group Greek/Hebrew with English words of the same meaning
    cloudMin: [2, 3, 4].includes(p.cloudMin) ? p.cloudMin : CLOUD_MIN }; // word cloud: fewest uses a word needs to show (2 = more than once)
}

const getCard = (p, id) => p.cards.find(c => c.id === id);
const placedSet = p => new Set(p.draft.filter(d => d.kind === "card").map(d => d.card));
const maxZ = p => p.cards.reduce((m, c) => Math.max(m, c.z || 0), 0);
const cardW = c => c.w || SIZES[c.size] || SIZES.M;
const draftTitle = p => (p.title || "").trim() || p.name;
// The draft for Read view and export: pieces without their footnotes (a gleaning is its words, then your note)…
const draftItems = p => p.draft.map(d => {
  if (d.kind === "heading") return { kind: "heading", text: d.text.trim() };
  if (d.kind === "glean") { const g = getGlean(p, d.card, d.glean); return { kind: "card", text: g ? [g.text.trim(), g.note.trim()].filter(Boolean).join("\n\n") : "" }; }
  return { kind: "card", text: splitFoot(getCard(p, d.card)?.text || "").body.trim() };
}).filter(it => it.text);
// …and the footnotes of every piece in the draft, each once, in draft order (the Sources list). A gleaning brings its snippet's.
const draftSources = p => [...new Set(p.draft.filter(d => d.kind !== "heading").flatMap(d => splitFoot(getCard(p, d.card)?.text || "").foot))];

// ---------- Gleanings ----------
// Words picked out of a snippet: select them in a note (on the board or in Mise) and tap ❝ Glean.
// A gleaning shows on top of its snippet (as a note, or folded to a pill), its words are marked in the snippet,
// and it can go into the draft on its own. The word cloud counts snippets only, never gleanings.
const gleansOf = c => c.gleans || (c.gleans = []);
const getGlean = (p, cid, gid) => getCard(p, cid)?.gleans?.find(g => g.id === gid);
const gleanCount = p => p.cards.reduce((n, c) => n + (c.gleans?.length || 0), 0);
const gleanPlacedSet = p => new Set(p.draft.filter(d => d.kind === "glean").map(d => d.glean));
// Every start position of `q` in `text`.
function occurrences(text, q) {
  const out = [];
  if (!q) return out;
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) out.push(i);
  return out;
}
// Where a gleaning's words are in a text (already in the same Unicode form): [start, end], or null if they're gone.
function gleanSpanIn(text, q, nth) {
  const hits = occurrences(text, q);
  if (!hits.length) return null;
  const s = hits[Math.min(nth, hits.length - 1)];
  return [s, s + q.length];
}
const gleanSpan = (c, g) => gleanSpanIn(splitFoot(c.text).body.normalize("NFC"), g.text.normalize("NFC"), g.nth);
// A snippet's gleanings in the order their words appear in it (any whose words are gone come last).
const sortedGleans = c => [...gleansOf(c)].map(g => ({ g, at: gleanSpan(c, g)?.[0] ?? Infinity })).sort((a, b) => a.at - b.at || a.g.created - b.g.created).map(x => x.g);
const shortQuote = (s, n = 42) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };

// ---------- Smart number spacing ----------
// Pasted verses often lose the space after the verse number ("4I always…", "5For you…").
// A number glued to the front of a word gets a space, unless the letters are a unit or suffix
// that normally sits right next to a number (5km, 2ltr, 3rd, 5pm, 1990s, 3D, 16a).
// Numbers that follow a letter (MP3, H2O, COVID19) are left alone. Matching is exact, so
// lower-case "in" (5in = inches) is kept but "In" (1In the beginning) gets a space.
const NUM_KEEP = new Set((
  // distance, weight, volume
  "km m cm mm um nm mi yd yds ft in kg g mg mcg ug t lb lbs oz st " +
  "l lt ltr ltrs litre litres liter liters ml cl dl gal pt qt " +
  // time, speed, frequency, data, power, screens
  "ms s sec secs min mins h hr hrs d wk wks mo mos yr yrs y yo am pm " +
  "mph kph kmh kmph hz khz mhz ghz kb mb gb tb kbps mbps gbps px dpi pt em rem vw vh " +
  "w kw kwh mw v mv a ma mah db kcal cal c f " +
  // ordinals, multiples, half-verses and the like
  "nd rd th x k ish a b c e " +
  // capitals
  "D K G M B L V W A F C X KM KG ML MG CM MM KB MB GB TB AM PM BC AD BCE CE HD"
).split(/\s+/));
function fixNumberSpacing(text) {
  let count = 0;
  const out = String(text).replace(/(?<![\p{L}\p{N}])(\d+)(\p{L}+)/gu, (all, num, word) => {
    if (NUM_KEEP.has(word)) return all;
    count++;
    return `${num} ${word}`;
  });
  return { text: out, count };
}

// ---------- Word cloud ----------
// Words that carry little meaning on their own, including older Bible English. Users can add more per project.
const CLOUD_STOP = new Set(`a about above after again against all also am an and any are aren't as at be because been before being below
between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each either even ever every few for from
further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's however i i'd i'll
i'm i've if in into is isn't it it's its itself just let let's may me might more most much must mustn't my myself neither no nor not now of off
on once one only or other ought our ours ourselves out over own same say says said shall shan't she she'd she'll she's should shouldn't so some
such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those though through
thus to too under until up upon us very was wasn't we we'd we'll we're we've were weren't what what's when when's where where's whether which
while who who's whom whose why why's will with within without won't would wouldn't yet you you'd you'll you're you've your yours yourself
yourselves thee thou thy thine ye unto hath doth saith shalt wilt art hast didst canst hither thither whence wherefore therefore yea nay lo`.split(/\s+/));
// Greek and Hebrew function words (articles, "and", prepositions, pronouns, "to be"…), written without accents or vowel points.
const CLOUD_STOP_GR = new Set(`ο η το οι αι τα του τησ των τω τη τοισ ταισ τον την τουσ τασ και δε τε γαρ ουν αλλα αλλ μεν ει εαν ινα οτι ωσ ωστε καθωσ
εν εισ εκ εξ απο δια δι επι επ εφ κατα κατ καθ μετα μετ μεθ παρα παρ περι προσ υπο υπ υφ υπερ συν αντι προ ου ουκ ουχ μη μηδε ουδε ουτε μητε
αυτοσ αυτου αυτω αυτον αυτη αυτησ αυτην αυτο αυτοι αυτων αυτοισ αυτουσ αυται αυτα εγω μου εμου μοι εμοι με εμε ημεισ ημων ημιν ημασ συ σου σοι σε
υμεισ υμων υμιν υμασ οσ ησ ω ην ον ων οισ αισ ουσ ασ α τισ τι τινοσ τινι τινα ουτοσ αυτη τουτο τουτου τουτω τουτον ταυτα τουτων εκεινοσ εκεινου
ειμι ει εστιν εστι εσμεν εστε εισιν ην ησαν ειναι εσται εσομαι ων ουσα ον αν ιδου γε δη ετι ηδη νυν ουτωσ πωσ που ποτε οταν οτε εωσ
ειτε πλην οπωσ διο διοτι καν μηποτε ωσπερ ωσει αρα ουχι ουδεισ ουδεν μηδεισ μηδεν εαυτου εαυτω εαυτον εαυτοισ εαυτων εαυτουσ αλληλων
αλληλουσ αλληλοισ εκεινη εκεινο εκεινων εκεινοι τινεσ τινων τινασ τοιουτοσ τοσουτοσ εμοσ σοσ ημετεροσ υμετεροσ λεγω ειπον φημι`.split(/\s+/));
const CLOUD_STOP_HE = new Set(`את ו ה ב ל מ כ ש על אל מן מ כי אשר לא גם כל כל הוא היא הם המה הן אני אנכי אתה את אתם אנחנו זה זאת אלה
אם או עד עם יש אין לו לי לך לה להם לכם בו בה בם כן הנה ויאמר ויהי ואת וכל ולא כאשר על-כן אך רק אז עתה פן למען אמר היה אנו`.split(/\s+/));
// (λέγω/εἶπον/φημί and אָמַר are "say", היה is "be": skipped like English say/said/is.)
const CLOUD_MAX = 60;
const CLOUD_MIN = 2; // a word has to be used at least this many times to show in the cloud
// A word's key for counting and matching: no accents or vowel points, lower case, Greek final ς as σ.
const foldWord = w => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ");
const isGreek = w => /\p{Script=Greek}/u.test(w);
const isHebrew = w => /\p{Script=Hebrew}/u.test(w);
function isCloudStop(k) {
  if (isGreek(k)) return CLOUD_STOP_GR.has(k);
  if (isHebrew(k)) return [...k].length < 2 || CLOUD_STOP_HE.has(k);
  return [...k].length < 3 || CLOUD_STOP.has(k) || CLOUD_STOP.has(k.replace(/’/g, "'"));
}
// ---------- English meanings for Greek and Hebrew words ----------
// From STEPBible.org data (Tyndale House, CC BY 4.0), built into data/greek.js and data/hebrew.js by
// tools/build_lexicon.py. Each maps a word form (folded like foldWord) to [dictionary form, transliteration, gloss].
// A list is only loaded the first time the cloud shows a word in that script.
const LEX = { greek: null, hebrew: null, loading: {} };
function loadLexicon(lang) {
  if (LEX[lang] || LEX.loading[lang]) return;
  LEX.loading[lang] = true;
  const s = document.createElement("script");
  s.src = `data/${lang}.js?v=2`;
  s.onload = () => { LEX[lang] = window["UNMUDDLE_" + lang.toUpperCase()] || null; const p = route().p; if (p && LEX[lang]) refreshCloud(p); };
  s.onerror = () => { LEX.loading[lang] = false; };
  document.head.append(s);
}
function glossFor(word) {
  const lang = isGreek(word) ? "greek" : isHebrew(word) ? "hebrew" : null;
  if (!lang) return null;
  if (!LEX[lang]) { loadLexicon(lang); return null; }
  const i = LEX[lang].f[foldWord(word).replace(/[^\p{L}]/gu, "")];
  return i == null ? null : LEX[lang].l[i];
}
// e.g. “love” (ἀγάπη, agapē)
const glossText = g => `“${g[2]}”${g[0] ? ` (${g[0]}${g[1] ? ", " + g[1] : ""})` : ""}`;

// Why a note is or isn't in the cloud: "on", "note" (turned off on the note) or the name of a tag that's turned off.
function cloudReason(p, c) {
  const offTag = c.tags.find(t => p.cloudOffTags.includes(t.toLowerCase()));
  if (offTag) return offTag; // a tag turned off wins over the note's own setting
  return c.cloud === false ? "note" : "on";
}
const inCloud = (p, c) => cloudReason(p, c) === "on";
// ---------- Footnotes (copyright / source lines pasted with Bible text) ----------
// e.g. "NET2full: Copyright notice at STEPBible.org/version.jsp?version=NET2full". They stay with the snippet,
// show small at the bottom of a note, are left out of the word cloud and Sift, and go into a Sources list on export.
const FOOT_LINE = /copyright notice at\s|^\s*(?:[\p{L}\p{N}._+-]{1,30}:\s*)?(?:copyright\b|©)/iu;
const isFootLine = line => FOOT_LINE.test(line);
function splitFoot(text) {
  const body = [], foot = [];
  for (const line of String(text).split("\n")) (isFootLine(line) ? foot : body).push(line);
  return { body: body.join("\n").replace(/\s+$/, ""), foot: foot.map(s => s.trim()).filter(Boolean) };
}
// "Split on blank lines": a part that's only footnotes joins the snippet above it (or below, if it comes first).
function attachFootnotes(parts) {
  const out = [];
  let waiting = "";
  for (const part of parts) {
    if (!splitFoot(part).body.trim()) { if (out.length) out[out.length - 1] += "\n" + part; else waiting += (waiting ? "\n" : "") + part; }
    else { out.push(waiting ? part + "\n" + waiting : part); waiting = ""; }
  }
  if (waiting) out.push(waiting); // nothing but footnotes: keep them as a snippet
  return out;
}
const footHTML = foot => foot.length ? `<div class="note-foot">${foot.map(f => `<div>${esc(f)}</div>`).join("")}</div>` : "";
const noteTextHTML = (text, re, alt, gleans) => { const { body, foot } = splitFoot(text); return highlightHTML(body, re, alt, gleans) + footHTML(foot); };

// "more than once" / "3 or more times" / "4 or more times", for the cloud's summary line.
const usedTimes = p => (p.cloudMin || CLOUD_MIN) <= 2 ? "more than once" : `${p.cloudMin} or more times`;
const lemmaKey = g => foldWord(g[0]).replace(/[^\p{L}]/gu, "");
// Group by meaning (optional, per project): the English word a Greek/Hebrew gloss stands for, e.g. “God” → "god".
// Prefers a gloss word that's also used in English in the notes, so θεός joins the English "God" entry.
function meaningOf(gloss, english) {
  const words = (gloss.match(/\p{L}+/gu) || []).filter(t => t.length > 2 && !CLOUD_STOP.has(t.toLowerCase()));
  if (!words.length) return null;
  const inNotes = words.filter(t => english.has(t.toLowerCase())).sort((a, b) => english.get(b.toLowerCase()) - english.get(a.toLowerCase()));
  const label = inNotes[0] || words[0]; // "land: country/planet" → land
  return { key: label.toLowerCase(), label };
}

// Count words across the notes in the cloud. Numbers are skipped (so verse numbers never show),
// "God's" counts as "God", capitals and accents/vowel points don't split a word, and the spelling shown is the most common one.
// Greek and Hebrew words are grouped under their dictionary word (θεοῦ, θεόν → θεός), and function words are skipped
// by their dictionary word too. With p.cloudByMeaning on, they also join English words of the same meaning.
// Each entry: { key, word (label), n, notes, forms: [[spelling, count]…] most used first, lemmas: [[dictionary form, translit, gloss]…] }
function cloudWords(p, min = p.cloudMin || CLOUD_MIN) {
  const notes = p.cards.filter(c => inCloud(p, c)), ignore = new Set(p.cloudIgnore.map(foldWord));
  const items = [], english = new Map();
  for (const c of notes) {
    for (let w of splitFoot(c.text).body.match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu) || []) {
      w = w.replace(/['’]s$/iu, "").normalize("NFC");
      const fk = foldWord(w);
      if (!fk || isCloudStop(fk)) continue;
      const g = glossFor(w), lk = g && lemmaKey(g);
      if (lk && isCloudStop(lk)) continue; // e.g. any form of αὐτός, or אֲשֶׁר with a prefix
      items.push({ c, w, fk, g, lk });
      if (!g && !isGreek(w) && !isHebrew(w)) english.set(fk, (english.get(fk) || 0) + 1);
    }
  }
  const m = new Map();
  for (const it of items) {
    let key = it.lk || it.fk, label = it.g ? it.g[0] : null;
    if (p.cloudByMeaning && it.g) { const mo = meaningOf(it.g[2], english); if (mo) { key = mo.key; label = null; it.meaning = mo.label; } }
    if (ignore.has(key) || ignore.has(it.fk) || (it.lk && ignore.has(it.lk))) continue;
    let e = m.get(key);
    if (!e) m.set(key, e = { key, n: 0, noteSet: new Set(), forms: new Map(), lemmas: new Map(), labels: new Map(), meaning: null });
    e.n++; e.noteSet.add(it.c.id);
    e.forms.set(it.w, (e.forms.get(it.w) || 0) + 1);
    if (it.g) e.lemmas.set(it.g[0], it.g);
    if (label) e.labels.set(label, (e.labels.get(label) || 0) + 1);
    if (it.meaning) e.meaning = e.meaning || it.meaning;
  }
  const byCount = mp => [...mp].sort((a, b) => b[1] - a[1]); // most used first; ties keep the order first seen
  const isLower = s => s === s.toLowerCase();
  const lowerFirst = list => [...list].sort((a, b) => b[1] - a[1] || isLower(b[0]) - isLower(a[0]));
  const words = [...m.values()].map(e => {
    const forms = byCount(e.forms), englishForms = lowerFirst(forms.filter(([f]) => !isGreek(f) && !isHebrew(f)));
    // Label: the English word if there is one (lower case on a tie: "grace" over "Grace"); else the dictionary
    // word; else (by meaning) the English meaning.
    const word = englishForms.length ? englishForms[0][0] : e.labels.size ? byCount(e.labels)[0][0] : e.meaning || forms[0][0];
    return { key: e.key, word, n: e.n, notes: e.noteSet.size, forms, lemmas: [...e.lemmas.values()] };
  }).filter(w => w.n >= min).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)).slice(0, CLOUD_MAX);
  return { words, notes: notes.length };
}

// ---------- Tags ----------
// All tags in a project with how many snippets use each, A–Z.
function projectTags(p) {
  const m = new Map();
  for (const c of p.cards) for (const t of c.tags) { const k = t.toLowerCase(), e = m.get(k); if (e) e.n++; else m.set(k, { name: t, key: k, n: 1 }); }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
// Re-use the spelling already in the project, so "Grace" and "grace" stay one tag.
function canonTag(p, t) {
  t = normTag(t); if (!t) return "";
  const k = t.toLowerCase();
  for (const c of p.cards) for (const x of c.tags) if (x.toLowerCase() === k) return x;
  return t;
}
const hasTag = (c, key) => c.tags.some(x => x.toLowerCase() === key);
const tagMatch = (c, sel, mode) => !sel.length || (mode === "all" ? sel.every(k => hasTag(c, k)) : sel.some(k => hasTag(c, k)));
function addTags(p, c, raw) {
  let added = 0;
  for (const part of String(raw).split(",")) {
    const t = canonTag(p, part);
    if (t && !hasTag(c, t.toLowerCase())) { c.tags.push(t); added++; }
  }
  if (added) { c.updated = now(); touch(p); }
  return added;
}

// First free spot on the board for a note of width w (within the 1200px reference width).
function nextSpot(p, w, taken = []) {
  const boxes = [...p.cards, ...taken];
  for (let row = 0; row < 400; row++) {
    const y = MARGIN + row * UNIT;
    for (let x = MARGIN; x === MARGIN || x + w <= MARGIN + 1200; x += UNIT) {
      if (!boxes.some(c => x < c.x + cardW(c) + GAP && c.x < x + w + GAP && y < c.y + NOTE_H + GAP && c.y < y + NOTE_H + GAP)) return { x, y };
    }
  }
  return { x: MARGIN, y: MARGIN };
}

// ---------- Theme ----------
const mq = matchMedia("(prefers-color-scheme: dark)");
// Six colour styles, the same as the Bridging Terms app. With no style, Auto / Light / Dark decides.
const STYLES = [
  { id: "bubblegum", name: "Bubblegum", note: "bright pink & purple", tone: "light", sw: ["#fff0f7", "#c2185b", "#8e24aa"], bar: "#ffe0ef" },
  { id: "periscope", name: "Periscope", note: "navy, light blue, blue-grey", tone: "dark", sw: ["#0f1b2d", "#1a2a40", "#6cb8ff"], bar: "#0f1b2d" },
  { id: "arcticspring", name: "ArcticSpring", note: "icy blue & spring green", tone: "light", sw: ["#eaf5fb", "#3a9ccf", "#117a55"], bar: "#eaf5fb" },
  { id: "sunflower", name: "Sunflower Field", note: "golden petals, leaf green & warm soil", tone: "light", sw: ["#fff3c4", "#f6b700", "#3f7d20"], bar: "#fff3c4" },
  { id: "olive", name: "Olive Grove", note: "sage olive, terracotta & cream", tone: "light", sw: ["#f4f4ec", "#56692a", "#9a4a26"], bar: "#eef1e2" },
  { id: "midnight", name: "Midnight Gold", note: "deep ink blue with gold", tone: "dark", sw: ["#13151d", "#1d2030", "#f2c14e"], bar: "#12141c" },
  { id: "boardroom", name: "Club Room", note: "mahogany panelling & green leather", tone: "dark", sw: ["#241512", "#4e2a2e", "#4fa97f"], bar: "#241512" },
  { id: "techoffice", name: "Pine Terminal", note: "deep pine green with mint", tone: "dark", sw: ["#143a32", "#1c4a40", "#5eeab0"], bar: "#143a32" },
];
const styleOf = id => STYLES.find(s => s.id === id);
function applyTheme() {
  const m = S.mode || "auto", st = styleOf(S.prefs.style);
  const tone = st ? st.tone : m === "auto" ? (mq.matches ? "dark" : "light") : m;
  document.documentElement.dataset.tone = tone;
  document.documentElement.dataset.theme = st ? st.id : tone;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = st ? st.bar : tone === "dark" ? "#282c30" : "#0f8b8d";
}
mq.addEventListener("change", applyTheme);
phoneMQ.addEventListener("change", () => { if (route().view === "board") render(); });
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
const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" style="fill:var(--accent)"/><rect x="9" y="12" width="14" height="11" rx="2.5" fill="#fff4b8" transform="rotate(-12 16 17.5)"/><rect x="26" y="8" width="13" height="10" rx="2.5" fill="#ffd9e2" transform="rotate(10 32.5 13)"/><rect x="43" y="14" width="12" height="10" rx="2.5" fill="#d6ebff" transform="rotate(-6 49 19)"/><rect x="12" y="34" width="40" height="5" rx="2.5" fill="#fff"/><rect x="12" y="43" width="40" height="5" rx="2.5" fill="#fff" opacity=".85"/><rect x="12" y="52" width="26" height="5" rx="2.5" fill="#fff" opacity=".7"/></svg>`;

function topbar(inner = "") {
  const st = styleOf(S.prefs.style);
  return `<header class="top"><a class="brand" href="#/" title="All projects">${LOGO}<span>Unmuddle</span></a>${inner}
    <span class="top-actions">
      ${st ? "" : `<button class="btn" data-act="mode" title="Colour mode: Auto follows your device">${MODE_LABEL[S.mode || "auto"]}</button>`}
      <span class="menu-wrap"><button class="btn" data-act="style-menu" aria-haspopup="true" aria-expanded="false" title="Colour style">${st ? `<span class="sw-dots">${st.sw.map(c => `<i style="background:${c}"></i>`).join("")}</span><span class="st-name">${esc(st.name)}</span>` : `🎨<span class="st-name"> Style</span>`}</button>
        <div class="menu menu-right style-menu" id="style-menu" role="menu" hidden>
          <p class="menu-title">Colour style</p>
          <button class="style-opt ${st ? "" : "on"}" data-act="set-style" data-style="" role="menuitemradio" aria-checked="${!st}"><span class="sw-dots"><i style="background:#f6f7f8"></i><i style="background:#1d2023"></i><i style="background:#0f8b8d"></i></span><span><b>Plain</b><small>Auto, Light or Dark</small></span></button>
          ${STYLES.map(s => `<button class="style-opt ${st?.id === s.id ? "on" : ""}" data-act="set-style" data-style="${s.id}" role="menuitemradio" aria-checked="${st?.id === s.id}"><span class="sw-dots">${s.sw.map(c => `<i style="background:${c}"></i>`).join("")}</span><span><b>${s.name}</b><small>${s.note}</small></span></button>`).join("")}
        </div></span>
    </span></header>`;
}

function render() {
  applyTheme();
  const r = route(), app = $("#app");
  if (!r.p) { app.innerHTML = homeHTML(); document.title = "Unmuddle"; return; }
  if (ui.pid !== r.p.id) { ui.pid = r.p.id; ui.sift = ""; ui.siftGroup = null; ui.tags = []; ui.umTags = []; ui.composeTags = []; }
  const keys = new Set(projectTags(r.p).map(t => t.key)); // drop filters for tags that no longer exist
  ui.tags = ui.tags.filter(k => keys.has(k)); ui.umTags = ui.umTags.filter(k => keys.has(k));
  const cloudPos = cloudScroll(); // the cloud keeps its own scroll through a redraw
  app.innerHTML = projectHTML(r.p, r.view);
  cloudScroll(cloudPos);
  document.title = `${r.p.name} · Unmuddle`;
  $$(".snip-text, .glean-note").forEach(grow);
  applyFilters();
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
      <div class="step"><b>2 · Scatterboard</b><p>Spread your snippets out like sticky notes. Drag, colour, tag and size them.</p></div>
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
  <p class="credits">Credits: Greek and Hebrew meanings in the word cloud come from <a href="https://www.stepbible.org/" target="_blank" rel="noopener">STEPBible.org</a> data by Tyndale House, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
</main>`;
}
function projectCard(p) {
  const placed = placedSet(p).size, tags = projectTags(p).length;
  return `<article class="project-card">
    <a href="#/p/${p.id}/mise" class="project-open"><h3>${esc(p.name)}</h3>
      <p class="muted small">${plural(p.cards.length, "snippet")} · ${placed} in draft${tags ? ` · ${plural(tags, "tag")}` : ""}</p>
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
  <main class="view view-${view}${view === "board" ? " show-" + S.prefs.boardShow : ""}">${view === "mise" ? miseHTML(p, placed) : view === "board" ? boardHTML(p, placed) : unmuddleHTML(p, placed)}</main>
  <datalist id="tag-options">${projectTags(p).map(t => `<option value="${esc(t.name)}">`).join("")}</datalist>`;
}

// --- Shared pieces ---
const siftHTML = () => `<input type="search" class="sift" id="sift" placeholder="Sift: find snippets…" value="${esc(ui.sift)}" aria-label="Sift: find snippets"><button class="mini ${ui.wholeWord ? "on" : ""}" data-act="whole-word" aria-pressed="${ui.wholeWord}" title="Match whole words only: “grace” won’t match “graceful”">Whole word</button><span class="sift-nav" id="sift-nav" aria-live="polite"></span>`;
const swatches = (cur, act) => `<span class="swatches" role="group" aria-label="Colour">${COLORS.map(c => `<button class="swatch c-${c} ${c === cur ? "on" : ""}" data-act="${act}" data-color="${c}" title="${c}" aria-label="${c}"></button>`).join("")}</span>`;
const cycleBtn = c => `<button class="swatch cycle c-${c.color}" data-act="cycle-color" data-id="${c.id}" title="Change colour" aria-label="Change colour"></button>`;
const inDraft = (c, placed) => placed.has(c.id) ? `<span class="pill" title="This snippet is in the Unmuddle draft">In draft</span>` : "";
const sizeBtns = c => `<span class="sizes" role="group" aria-label="Note size on the board">${Object.keys(SIZES).map(s => `<button class="size-btn ${c.size === s && !c.w ? "on" : ""}" data-act="size" data-size="${s}" data-id="${c.id}" title="Board size ${s}">${s}</button>`).join("")}</span>`;
// A snippet's tags, each removable, plus "+ tag".
const tagOffInCloud = t => !!route().p?.cloudOffTags.includes(t.toLowerCase());
const tagsHTML = c => `<span class="tags" data-tags="${c.id}">${c.tags.map(t => `<span class="tag-chip ${tagOffInCloud(t) ? "cloud-off" : ""}" ${tagOffInCloud(t) ? `title="This tag is turned off in the word cloud"` : ""}>${esc(t)}<button class="tag-x" data-act="tag-remove" data-id="${c.id}" data-tag="${esc(t)}" title="Remove tag" aria-label="Remove tag ${esc(t)}">×</button></span>`).join("")}<button class="tag-add" data-act="tag-add" data-id="${c.id}">+ tag</button></span>`;
const tagsReadOnly = c => c.tags.length ? `<span class="tags">${c.tags.map(t => `<span class="tag-chip ro">${esc(t)}</span>`).join("")}</span>` : "";

// Tag filter bar. scope "main" filters Mise and the board; "um" filters Unmuddle's Pieces.
function tagBarHTML(p, scope) {
  const tags = projectTags(p), sel = scope === "um" ? ui.umTags : ui.tags;
  if (!tags.length) return "";
  return `<div class="tagbar" data-tagbar="${scope}"><span class="muted small">Tags</span>
    ${tags.map(t => `<button class="tag-chip filter ${sel.includes(t.key) ? "on" : ""}" data-act="tag-filter" data-scope="${scope}" data-tag="${esc(t.key)}" aria-pressed="${sel.includes(t.key)}">${esc(t.name)} <span class="n">${t.n}</span></button>`).join("")}
    ${sel.length > 1 ? `<span class="seg"><button class="mini ${ui.tagMode === "any" ? "on" : ""}" data-act="tag-mode" data-mode="any" title="Show snippets with any of these tags">Any</button><button class="mini ${ui.tagMode === "all" ? "on" : ""}" data-act="tag-mode" data-mode="all" title="Show snippets with all of these tags">All</button></span>` : ""}
    ${sel.length ? `<button class="mini" data-act="tag-clear" data-scope="${scope}">Clear</button>` : ""}
  </div>`;
}

// --- Mise ---
function miseHTML(p, placed) {
  const cards = [...p.cards].sort((a, b) => b.created - a.created);
  return `<section class="composer">
    <textarea id="mise-input" placeholder="Paste or type a snippet…  (Ctrl+Enter to add)" aria-label="New snippet"></textarea>
    <div class="composer-row compose-tags">
      <span class="muted small">Tags for new snippets</span>
      <span class="tags" id="compose-tags">${composeChips()}</span>
      <input class="tag-input" id="compose-tag-input" list="tag-options" placeholder="+ tag" maxlength="40" aria-label="Add a tag for new snippets">
    </div>
    <div class="composer-row">
      ${swatches(ui.miseColor, "mise-color")}
      <label class="check"><input type="checkbox" id="mise-split" ${ui.split ? "checked" : ""}> Split on blank lines</label>
      <label class="check" title="When you paste or add text, put a space after a number stuck to a word (4I → 4 I, 5For → 5 For). Units and endings like 5km, 2ltr, 3rd, 5pm, 1990s stay as they are."><input type="checkbox" id="num-space" ${S.prefs.numberSpacing ? "checked" : ""}> Space after verse numbers</label>
      <button class="btn primary" data-act="mise-add">Add to Mise</button>
    </div>
  </section>
  <div class="toolbar">${siftHTML()}<span class="muted small" id="match-count">${plural(cards.length, "snippet")}, newest first</span></div>
  ${tagBarHTML(p, "main")}
  <div class="mise-list">${cards.length ? cards.map(c => miseCard(c, placed)).join("") : `<p class="empty">Nothing here yet. Paste your first snippet above.</p>`}</div>`;
}
// Delete sits top right of a note's first row. It asks "Delete? Yes / No" before anything is removed.
const delBtn = c => `<button class="del-x" data-act="ask-delete" data-id="${c.id}" title="Delete" aria-label="Delete this note">×</button>`;
const delConfirm = c => `<span class="del-confirm" role="group" aria-label="Confirm delete"><span class="small">Delete?</span><button class="mini danger-solid" data-act="delete-card" data-id="${c.id}">Yes</button><button class="mini" data-act="cancel-delete" data-id="${c.id}">No</button></span>`;
const composeChips = () => ui.composeTags.map(t => `<span class="tag-chip">${esc(t)}<button class="tag-x" data-act="compose-tag-remove" data-tag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join("");
const miseCard = (c, placed) => `<article class="snip c-${c.color}" data-card="${c.id}">
  <header class="card-head">
    <div class="head-row top-row">${tagsHTML(c)}${delBtn(c)}</div>
    <div class="head-row">${cycleBtn(c)}${sizeBtns(c)}${cloudBtn(c)}${inDraft(c, placed)}<span class="muted small">${fmtDate(c.created)}</span></div>
  </header>
  ${gleansHTML(c)}
  <textarea class="snip-text" data-edit="${c.id}" rows="1" aria-label="Snippet">${esc(c.text)}</textarea>
  <div class="snip-view" data-act="snip-edit" data-id="${c.id}" title="Click to edit"></div>
</article>`;

// --- Scatterboard ---
function boardSize(p) {
  return {
    w: Math.max(2400, ...p.cards.map(c => c.x + cardW(c) + 600)),
    h: Math.max(1600, ...p.cards.map(c => c.y + NOTE_H + 500)),
  };
}
// Reading order for the phone layout: top to bottom in bands, then left to right.
const BAND = 120;
const band = c => Math.floor(c.y / BAND);
const readingOrder = p => [...p.cards].sort((a, b) => band(a) - band(b) || a.x - b.x);
// Phone drag: put note c just before note `before` in reading order (or last, if before is null),
// changing the PC board as little as possible so both views keep the same order:
//  - c joins `before`'s row (same top), and `before` plus the notes after it in that row slide right to make room;
//  - if c is taller than the space below it, every row underneath moves down by whole bands (so their order holds).
// Nothing else moves. Returns nothing; the caller saves.
function moveInReadingOrder(p, c, before) {
  const others = p.cards.filter(x => x !== c), w = cardW(c);
  if (before) {
    // Which notes slide is decided by reading order, not by x, so notes sharing an x keep their order.
    const order = readingOrder({ cards: others }), at = order.indexOf(before), b = band(before), from = before.x;
    const earlier = order.slice(0, at).filter(n => band(n) === b);
    for (const n of order.slice(at)) if (band(n) === b) n.x += w + GAP;
    const tie = earlier.filter(n => n.x >= from); // a note before it in the row at the same x: sit just right of it
    c.x = tie.length ? Math.max(...tie.map(n => n.x)) + UNIT : from;
    c.y = before.y;
  } else {
    const last = readingOrder({ cards: others }).pop();
    if (last) { c.x = last.x + cardW(last) + GAP; c.y = last.y; } else { c.x = MARGIN; c.y = MARGIN; }
  }
  const bottom = c.y + (c.h || NOTE_H) + GAP; // roughly where c ends on the PC board
  const hit = others.filter(n => band(n) > band(c) && n.y < bottom && n.x < c.x + w + GAP && c.x < n.x + cardW(n) + GAP);
  if (hit.length) {
    const drop = Math.ceil((bottom - Math.min(...hit.map(n => n.y))) / BAND) * BAND;
    for (const n of others) if (band(n) > band(c)) n.y += drop;
  }
}
// Show: All (snippets with their gleanings on top), Snippets (gleanings hidden) or Gleanings (only the gleanings,
// laid out in a tidy grid in the board's reading order). Remembered in S.prefs.boardShow.
const boardShowHTML = p => {
  const s = S.prefs.boardShow, n = gleanCount(p);
  return `<span class="seg board-show" role="group" aria-label="Show on the board">${[["all", "All", "Snippets with their gleanings"], ["snippets", "Snippets", "Snippets only (gleanings hidden)"], ["gleanings", `Gleanings${n ? ` <span class="count">${n}</span>` : ""}`, "Only the gleanings, in a tidy grid"]]
    .map(([k, l, t]) => `<button class="mini ${s === k ? "on" : ""}" data-act="board-show" data-show="${k}" aria-pressed="${s === k}" title="${t}">${l}</button>`).join("")}</span>`;
};
function boardHTML(p, placed) {
  const gleanView = S.prefs.boardShow === "gleanings";
  if (isPhone()) {
    return `<div class="toolbar">${siftHTML()}${gleanView ? "" : `<button class="btn" data-act="board-add">+ Note</button>${resizeAllHTML()}`}${cloudToggleHTML()}${boardShowHTML(p)}</div>
    <div class="board-tags">${tagBarHTML(p, "main")}</div>
    ${cloudHTML(p)}
    ${gleanView ? gleaningsHTML(p) : `<div class="board-flow" id="board-flow">${p.cards.length ? readingOrder(p).map(c => boardNote(c, placed, true)).join("") : `<p class="empty">No notes yet. Add snippets in Mise or tap + Note.</p>`}</div>`}`;
  }
  const { w, h } = boardSize(p), z = ui.zoom;
  return `<div class="toolbar">${siftHTML()}
    ${gleanView ? "" : `<button class="btn" data-act="board-add">+ Note</button>
    ${resizeAllHTML()}
    <button class="btn" data-act="tidy" title="Pack notes neatly: draft order first, then the rest">Tidy</button>`}
    ${cloudToggleHTML()}
    ${boardShowHTML(p)}
    ${gleanView ? "" : `<span class="zoom"><button class="btn sq" data-act="zoom-out" aria-label="Zoom out">−</button><span class="small">${Math.round(z * 100)}%</span><button class="btn sq" data-act="zoom-in" aria-label="Zoom in">+</button></span>`}
  </div>
  <div class="board-tags">${tagBarHTML(p, "main")}</div>
  ${cloudSide() ? "" : cloudHTML(p)}
  <div class="board-area ${cloudSide() ? "with-side" : ""}">
    ${gleanView ? `<div class="glean-wrap" id="glean-wrap">${gleaningsHTML(p)}</div>` : `<div class="board-wrap" id="board-wrap">
      <div class="board" id="board" style="width:${w * z}px;height:${h * z}px;background-size:${UNIT * z}px ${UNIT * z}px;background-position:${-UNIT / 2 * z}px ${-UNIT / 2 * z}px">
        <div class="board-inner" style="width:${w}px;height:${h}px;transform:scale(${z})">${p.cards.map(c => boardNote(c, placed, false)).join("")}</div>
      </div>
    </div>`}
    ${cloudSide() ? cloudHTML(p) : ""}
  </div>`;
}
// --- Gleanings: on top of their snippet (folded ones as pills, open ones as small notes), or on their own in the Gleanings view ---
// The buttons of a gleaning's top row: [↩] [+ Draft or "In draft"] then × (top right, like a note's).
const gleanActs = (c, g, placed, back = true) => `<span class="glean-acts">${back ? `<button class="mini" data-act="glean-source" data-id="${c.id}" data-glean="${g.id}" title="Show these words in the snippet" aria-label="Show these words in the snippet">↩</button>` : ""}${placed.has(g.id) ? `<span class="pill" title="This gleaning is in the Unmuddle draft">In draft</span>` : `<button class="mini" data-act="glean-place" data-id="${c.id}" data-glean="${g.id}" title="Add this gleaning to the end of the Unmuddle draft">+ Draft</button>`}</span><button class="glean-x" data-act="glean-delete" data-id="${c.id}" data-glean="${g.id}" title="Delete this gleaning (the snippet stays as it is)" aria-label="Delete this gleaning">×</button>`;
const gleanLost = (c, g) => gleanSpan(c, g) ? "" : `<p class="glean-lost small">These words aren't in the snippet any more (it was edited). The gleaning keeps them.</p>`;
const gleanNoteBox = (c, g, ph = "Your note…") => `<textarea class="glean-note" data-gnote="${c.id}/${g.id}" rows="1" placeholder="${ph}" aria-label="Your note on this gleaning">${esc(g.note)}</textarea>`;
const gleanPillHTML = (c, g) => `<button class="glean-pill ${gleanSpan(c, g) ? "" : "lost"}" data-act="glean-fold" data-id="${c.id}" data-glean="${g.id}" aria-expanded="false" title="${esc(g.text)}${g.note ? `\n\n✎ ${esc(g.note)}` : ""}\n\nClick to open"><span class="q" aria-hidden="true">❝</span><span class="t">${esc(shortQuote(g.text, 30))}</span>${g.note ? `<span class="has-note" title="Has a note" aria-label="has a note">✎</span>` : ""}</button>`;
const gleanNoteHTML = (c, g, placed) => `<div class="glean" data-glean="${g.id}">
  <div class="glean-row"><button class="glean-fold" data-act="glean-fold" data-id="${c.id}" data-glean="${g.id}" aria-expanded="true" title="Fold to a pill"><span class="q" aria-hidden="true">❝</span><span class="lbl">Gleaning</span><span class="chev" aria-hidden="true">▴</span></button><span class="spacer"></span>${gleanActs(c, g, placed)}</div>
  <blockquote class="glean-quote">${esc(g.text)}</blockquote>
  ${gleanNoteBox(c, g)}${gleanLost(c, g)}
</div>`;
function gleansHTML(c) {
  const p = route().p, list = sortedGleans(c);
  if (!p || !list.length) return "";
  const placed = gleanPlacedSet(p);
  return `<div class="gleans" data-gleans-of="${c.id}">${list.map(g => g.open ? gleanNoteHTML(c, g, placed) : gleanPillHTML(c, g)).join("")}</div>`;
}
// Gleanings view: every gleaning as its own card, in the board's reading order, each with a link back to its snippet.
const gleanCardHTML = (c, g, placed) => `<article class="glean-card c-${c.color}" data-card="${c.id}" data-glean="${g.id}">
  <div class="glean-row"><button class="glean-from" data-act="glean-source" data-id="${c.id}" data-glean="${g.id}" title="Show where this comes from on the board"><span aria-hidden="true">↩</span><span class="t">${esc(shortQuote(splitFoot(c.text).body, 36) || "Empty note")}</span></button><span class="spacer"></span>${gleanActs(c, g, placed, false)}</div>
  <blockquote class="glean-quote">${esc(g.text)}</blockquote>
  ${gleanNoteBox(c, g)}${gleanLost(c, g)}
</article>`;
function gleaningsHTML(p) {
  const placed = gleanPlacedSet(p);
  const cards = readingOrder(p).flatMap(c => sortedGleans(c).map(g => gleanCardHTML(c, g, placed)));
  return `<div class="glean-flow" id="glean-flow">${cards.join("") || `<p class="empty">No gleanings yet. Select some words in a note, then tap <b>❝ Glean</b>.</p>`}</div>`;
}
// Redraw one snippet's gleanings wherever it's shown (Mise or the board), after a change that doesn't need a full redraw.
function refreshGleans(p, c) {
  for (const host of $$(`.snip[data-card="${c.id}"], .note[data-card="${c.id}"]`)) {
    const old = $(".gleans", host), html = gleansHTML(c);
    if (old) old.outerHTML = html || "";
    else if (html) $(".card-head", host)?.insertAdjacentHTML("afterend", html);
    $$(".glean-note", host).forEach(grow);
  }
}
// On a PC the word cloud can sit above the board or in a sidebar on the right (remembered). Phones always use above.
const cloudSide = () => !isPhone() && S.prefs.cloudSide === "right";
const boardNote = (c, placed, flow) => `<div class="note c-${c.color} ${flow ? "span-" + PHONE_SPAN[c.size] : ""} ${!flow && c.h ? "fixed-h" : ""}" data-card="${c.id}" ${flow ? "" : `style="left:${c.x}px;top:${c.y}px;width:${cardW(c)}px;${c.h ? `height:${c.h}px;` : ""}z-index:${c.z}"`}>
  <header class="card-head">
    <div class="head-row top-row"><span class="grip" aria-hidden="true" title="${flow ? "Drag to move this note" : "Drag the note to move it"}">⠿</span>${tagsHTML(c)}${delBtn(c)}</div>
    <div class="head-row">${cycleBtn(c)}${sizeBtns(c)}${cloudBtn(c)}<button class="mini" data-act="edit-note" data-id="${c.id}">Edit</button>${inDraft(c, placed)}</div>
  </header>
  ${gleansHTML(c)}
  <div class="note-text">${noteTextHTML(c.text, null, null, c.gleans)}</div>
  ${flow ? "" : `<span class="resize-handle" title="Drag to resize · double-click to fit height to the text" aria-hidden="true"></span>`}
</div>`;

// "Resize all": a small menu under the toolbar button. Works on the notes you can see (all, or the filtered ones).
const resizeAllHTML = () => `<span class="menu-wrap"><button class="btn" data-act="resize-menu" aria-haspopup="true" aria-expanded="false">Resize all</button>
  <div class="menu" id="resize-menu" role="menu" hidden>
    <p class="menu-title" id="resize-title"></p>
    <div class="sizes big">${Object.keys(SIZES).map(s => `<button class="size-btn" data-act="resize-all" data-size="${s}" title="${Math.round(SIZES[s] / 12)}% of the board">${s}</button>`).join("")}</div>
    <button class="mini" data-act="resize-all" data-size="fit">Fit height to text</button>
  </div></span>`;
// Notes that the current Sift text and tag filter leave visible.
function visibleCards(p) {
  const re = siftRegex();
  return p.cards.filter(c => (!re || countMatches(c.text, re) > 0) && tagMatch(c, ui.tags, ui.tagMode));
}
function closeMenus() { $$(".menu").forEach(m => { m.hidden = true; m.previousElementSibling?.setAttribute("aria-expanded", "false"); }); }

// Which cloud entry is selected: the one whose spellings are being searched, or the plain word in Sift.
function activeCloudKey() {
  if (!ui.wholeWord || !ui.sift.trim()) return "";
  if (ui.siftGroup && ui.sift.trim() === ui.siftGroup.label) return ui.siftGroup.key;
  return foldWord(ui.sift.trim());
}
// --- Word cloud panel (slides open above the board) ---
const cloudToggleHTML = () => `<button class="btn cloud-toggle ${S.prefs.cloudOpen ? "on" : ""}" data-act="cloud-toggle" aria-expanded="${S.prefs.cloudOpen}" aria-controls="cloud-panel">☁ Word cloud</button>`;
function cloudHTML(p) {
  // Phones get the top 30 words at a smaller scale, so the whole cloud fits without scrolling inside it.
  const phone = isPhone(), all = cloudWords(p), notes = all.notes, words = phone ? all.words.slice(0, 30) : all.words;
  const hi = words[0]?.n || 1, lo = words[words.length - 1]?.n || 1, range = phone ? 1.05 : 1.45;
  const active = activeCloudKey();
  const times = w => `${w.n === 1 ? "once" : w.n + " times"} in ${plural(w.notes, "note")}`;
  // "θεός (theos) “God”" for each dictionary word in the entry, and "θεοῦ ×2, θεὸς, θεόν" for its spellings.
  const meanings = w => w.lemmas.map(g => `${g[0]}${g[1] ? ` (${g[1]})` : ""} “${g[2]}”`).join(" · ");
  const breakdown = w => w.forms.length > 1 ? w.forms.map(([f, n]) => n > 1 ? `${f} ×${n}` : f).join(", ") : "";
  const dirOf = word => isHebrew(word) ? ' dir="rtl" lang="he"' : isGreek(word) ? ' lang="grc"' : "";
  // Biggest words in the middle, smaller ones spreading out to both sides.
  const ordered = [];
  words.forEach((w, i) => (i % 2 ? ordered.push(w) : ordered.unshift(w)));
  const cloud = ordered.map(w => {
    const t = hi === lo ? 1 : Math.sqrt((w.n - lo) / (hi - lo)); // 0 (least used) … 1 (most used)
    const tier = t > .66 ? 3 : t > .33 ? 2 : 1;
    const tip = w.lemmas.length
      ? `${w.word} — ${meanings(w)}. ${times(w)}${breakdown(w) ? `: ${breakdown(w)}` : ""}. Click to find it.`
      : `${w.word}: ${times(w)}${breakdown(w) ? ` (${breakdown(w)})` : ""}. Click to find it.`;
    return `<button class="cloud-word w${tier} ${w.key === active ? "on" : ""} ${w.lemmas.length ? "has-gloss" : ""}" style="font-size:${(.85 + t * range).toFixed(2)}rem" data-act="cloud-word" data-key="${esc(w.key)}" data-word="${esc(w.word)}" title="${esc(tip)}"${dirOf(w.word)}>${esc(w.word)}</button>`;
  }).join("");
  // The selected word: how often it's used, its meaning(s), its spellings, and a way to hide it.
  const sel = active && all.words.find(w => w.key === active);
  // In the sidebar with Options open it collapses to one line (CSS: .sel-short / .short); the full details
  // stay in its tooltip. STEP Bible is credited on the meaning (CC BY 4.0).
  const partners = ui.siftGroup?.alt?.length ? ui.siftGroup.alt.join(", ") : "";
  const selTip = sel ? [sel.word + (sel.lemmas.length ? ` — ${meanings(sel)}` : ""), times(sel) + (breakdown(sel) ? `: ${breakdown(sel)}` : ""),
    partners ? `${partners} outlined where they share a note` : ""].filter(Boolean).join(". ") : "";
  const selBar = sel ? `<div class="cloud-selected" role="status" title="${esc(selTip)}">
      <span class="sel-word"${dirOf(sel.word)}>${esc(sel.word)}</span>
      ${sel.lemmas.length ? `<span class="sel-gloss" title="Meaning from STEPBible.org data by Tyndale House (CC BY 4.0)">${esc(meanings(sel))}</span>` : ""}
      <span class="sel-short">${sel.lemmas.length ? `“${esc(sel.lemmas[0][2])}” · ` : ""}${sel.n}×</span>
      <span class="muted small sel-times">${times(sel)}</span>
      ${breakdown(sel) ? `<span class="sel-forms small">${esc(breakdown(sel))}</span>` : ""}
      ${partners ? `<span class="sel-alt small"><mark class="alt">${esc(partners)}</mark> outlined where they share a note</span>` : ""}
      <span class="spacer"></span>
      <button class="mini" data-act="cloud-hide-word" data-word="${esc(sel.key)}" data-label="${esc(sel.word)}" title="Leave this word out of the cloud (undo any time in Options › Ignore words)"><span class="full">Hide from cloud</span><span class="short">Hide</span></button>
      <button class="mini" data-act="cloud-word" data-key="${esc(sel.key)}" data-word="${esc(sel.word)}" aria-label="Clear the selected word"><span class="full">Clear</span><span class="short">×</span></button>
    </div>` : "";
  const tags = projectTags(p), ign = p.cloudIgnore;
  const side = cloudSide();
  const place = phone ? "" : `<span class="seg cloud-place" role="group" aria-label="Where the word cloud sits">
      <button class="mini ${side ? "" : "on"}" data-act="cloud-place" data-place="top" aria-pressed="${!side}" title="Word cloud above the board">Above</button><button class="mini ${side ? "on" : ""}" data-act="cloud-place" data-place="right" aria-pressed="${side}" title="Word cloud in a sidebar on the right">Side</button></span>`;
  return `<section class="cloud-panel ${side ? "side" : ""} ${S.prefs.cloudOpen ? "open" : ""}" id="cloud-panel" aria-label="Word cloud" ${S.prefs.cloudOpen ? "" : "inert"}><div class="cloud-inner"><div class="cloud-card">
    <header class="cloud-head"><h2>Word cloud</h2>${place}<span class="muted small" id="cloud-summary">${words.length ? `${plural(words.length, "word")} used ${usedTimes(p)}, from ${notes} of ${plural(p.cards.length, "note")} · click a word to find it` : ""}</span></header>
    ${selBar}
    <div class="cloud">${cloud || `<p class="empty">${p.cards.length ? `No words used ${usedTimes(p)} yet. Notes may be turned off, or only contain short or common words.` : "Add some notes and their most-used words will show here."}</p>`}</div>
    <details class="cloud-options" ${ui.cloudOpts ? "open" : ""}><summary>Options</summary>
      <div class="opt-row"><span class="opt-label">Tags in the cloud</span>
        ${tags.length ? tags.map(t => { const on = !p.cloudOffTags.includes(t.key); return `<button class="tag-chip filter ${on ? "on" : "struck"}" data-act="cloud-tag" data-tag="${esc(t.key)}" aria-pressed="${on}" title="${on ? "Click to leave this tag's notes out" : "Left out. Click to include"}">${esc(t.name)}</button>`; }).join("") : `<span class="muted small">No tags yet</span>`}</div>
      <div class="opt-row"><span class="opt-label">Ignore words</span>
        ${ign.map(w => `<span class="tag-chip">${esc(w)}<button class="tag-x" data-act="cloud-unignore" data-word="${esc(w)}" aria-label="Stop ignoring ${esc(w)}">×</button></span>`).join("")}
        <input class="tag-input" id="cloud-ignore" placeholder="+ word" maxlength="40" aria-label="Add a word for the cloud to ignore"></div>
      <div class="opt-row"><span class="opt-label">Show words used</span>
        <span class="seg" role="group" aria-label="Fewest uses a word needs to show">${[2, 3, 4].map(n => `<button class="mini ${(p.cloudMin || CLOUD_MIN) === n ? "on" : ""}" data-act="cloud-min" data-min="${n}" aria-pressed="${(p.cloudMin || CLOUD_MIN) === n}" title="${n === 2 ? "Every word used more than once (default)" : `Hide words used fewer than ${n} times`}">${n}+ times</button>`).join("")}</span></div>
      <div class="opt-row"><span class="opt-label">Languages</span>
        <label class="check opt-check" title="English God, θεός and אֱלֹהִים count as one word"><input type="checkbox" id="cloud-by-meaning" ${p.cloudByMeaning ? "checked" : ""}> Group by meaning <span class="muted small">(God · θεός · אֱלֹהִים)</span></label></div>
    </details>
  </div></div></section>`;
}
// ☁ on each note: in the cloud, turned off on the note, or left out because one of its tags is off.
function cloudBtn(c) {
  const p = route().p, why = p ? cloudReason(p, c) : "on";
  const title = why === "on" ? "In the word cloud. Click to leave this note out"
    : why === "note" ? "Left out of the word cloud. Click to include it"
    : `Left out because the tag “${why}” is off in the word cloud`;
  return `<button class="cloud-btn ${why === "on" ? "on" : why === "note" ? "off" : "off by-tag"}" data-act="cloud-note" data-id="${c.id}" aria-pressed="${why === "on"}" title="${esc(title)}" aria-label="${esc(title)}">☁</button>`;
}
// The cloud's own scroll positions (its words area, and the panel as a whole) — read them, or put them back.
const CLOUD_SCROLLERS = ["#cloud-panel .cloud-inner", "#cloud-panel .cloud", "#cloud-panel .cloud-options"];
function cloudScroll(pos) {
  if (!pos) return CLOUD_SCROLLERS.map(sel => $(sel)?.scrollTop || 0);
  CLOUD_SCROLLERS.forEach((sel, i) => { const el = $(sel); if (el) el.scrollTop = pos[i]; });
}
// Redraw the cloud, keeping where its own scroll was (it scrolls separately from the board).
function refreshCloud(p) {
  const panel = $("#cloud-panel");
  if (!panel) return;
  const pos = cloudScroll();
  panel.outerHTML = cloudHTML(p);
  cloudScroll(pos);
}

// --- Unmuddle ---
function unmuddleHTML(p, placed) {
  const tools = `<div class="toolbar">
    <input class="title-input" id="draft-title" value="${esc(draftTitle(p))}" placeholder="Document title" aria-label="Document title">
    <span class="seg"><button class="mini ${ui.read ? "" : "on"}" data-act="read-off">Arrange</button><button class="mini ${ui.read ? "on" : ""}" data-act="read-on">Read</button></span>
    <span class="seg"><button class="mini" data-act="copy">Copy text</button><button class="mini" data-act="export-md">Markdown</button><button class="mini" data-act="export-docx">Word</button></span>
  </div>`;
  if (ui.read) {
    const items = draftItems(p);
    return tools + `<article class="read">${items.length ? Exporter.toHTML(Exporter.compile(draftTitle(p), items, draftSources(p))) : `<h1>${esc(draftTitle(p))}</h1><p class="empty">The draft is empty. Switch to Arrange and add some pieces.</p>`}</article>`;
  }
  const unplaced = p.cards.filter(c => !placed.has(c.id)).sort((a, b) => a.created - b.created);
  const hasTags = projectTags(p).length > 0, useFilter = S.prefs.umTagFilter && hasTags;
  const shown = useFilter ? unplaced.filter(c => tagMatch(c, ui.umTags, ui.tagMode)) : unplaced;
  const filtering = useFilter && ui.umTags.length > 0;
  const addAll = shown.length > (filtering ? 0 : 1)
    ? `<button class="mini" data-act="place-shown">${filtering ? `Add all tagged (${shown.length})` : "Add all"}</button>` : "";
  return tools + `<div class="um-cols">
    <section class="panel um-pieces">
      <header><h2>Pieces</h2><span class="muted small">${unplaced.length} not placed${filtering ? `, ${shown.length} shown` : ""}</span><span class="spacer"></span>
        ${hasTags ? `<button class="mini ${S.prefs.umTagFilter ? "on" : ""}" data-act="um-tag-toggle" title="Show or hide the tag filter">Tag filter ${S.prefs.umTagFilter ? "on" : "off"}</button>` : ""}${addAll}</header>
      ${useFilter ? tagBarHTML(p, "um") : ""}
      ${shown.map(c => `<article class="piece c-${c.color}">${tagsReadOnly(c)}<div class="piece-text">${esc(c.text) || "<em>Empty</em>"}</div><button class="mini primary" data-act="place" data-id="${c.id}">Add to draft →</button></article>`).join("") ||
        `<p class="empty">${!p.cards.length ? "Add snippets in Mise first." : !unplaced.length ? "Every snippet is in the draft." : "No unplaced pieces have these tags."}</p>`}
      ${gleanPiecesHTML(p, useFilter)}
    </section>
    <section class="panel um-draft">
      <header><h2>Draft</h2><span class="muted small">drag ⠿ to reorder</span><span class="spacer"></span><button class="mini" data-act="add-heading">+ Section heading</button></header>
      <ol class="draft-list" id="draft-list">${p.draft.map(d => draftItem(p, d)).join("")}</ol>
      ${p.draft.length ? "" : `<p class="empty">Add pieces from the left, then put them in order. Editing a piece here edits the snippet everywhere.</p>`}
    </section>
  </div>`;
}
// Pieces panel: gleanings not yet in the draft (filtered by their snippet's tags), in the order their snippets were added.
function gleanPiecesHTML(p, useFilter) {
  const placed = gleanPlacedSet(p);
  const items = [...p.cards].sort((a, b) => a.created - b.created).filter(c => !useFilter || tagMatch(c, ui.umTags, ui.tagMode))
    .flatMap(c => sortedGleans(c).filter(g => !placed.has(g.id)).map(g => ({ c, g })));
  if (!items.length) return "";
  return `<h3 class="pieces-sub">Gleanings <span class="muted small">${items.length} not placed</span></h3>` + items.map(({ c, g }) => `<article class="piece glean-piece c-${c.color}">
    <blockquote class="glean-quote">${esc(g.text)}</blockquote>${g.note.trim() ? `<div class="piece-text">${esc(g.note)}</div>` : ""}
    <button class="mini primary" data-act="glean-place" data-id="${c.id}" data-glean="${g.id}">Add to draft →</button></article>`).join("");
}
function draftItem(p, d) {
  const acts = `<span class="d-actions"><button class="mini" data-act="up" data-did="${d.id}" aria-label="Move up">↑</button><button class="mini" data-act="down" data-did="${d.id}" aria-label="Move down">↓</button><button class="mini danger" data-act="unplace" data-did="${d.id}" title="Take out of the draft (${d.kind === "glean" ? "the gleaning stays on its snippet" : "the snippet stays in Mise"})" aria-label="Take out of draft">✕</button></span>`;
  const handle = `<span class="handle" title="Drag to reorder" aria-hidden="true">⠿</span>`;
  if (d.kind === "heading") return `<li class="d-item d-heading" data-did="${d.id}">${handle}<input class="heading-input" data-hedit="${d.id}" value="${esc(d.text)}" placeholder="Section heading" aria-label="Section heading">${acts}</li>`;
  if (d.kind === "glean") { // the words can't be changed here (they're the snippet's); your note can
    const c = getCard(p, d.card), g = getGlean(p, d.card, d.glean);
    return `<li class="d-item d-glean c-${c.color}" data-did="${d.id}">${handle}<div class="d-glean-body">
      <span class="d-glean-label small"><span aria-hidden="true">❝</span> Gleaning from “${esc(shortQuote(splitFoot(c.text).body, 40))}”</span>
      <blockquote class="glean-quote">${esc(g.text)}</blockquote>${gleanNoteBox(c, g, "Your note… (follows the words in the draft)")}</div>${acts}</li>`;
  }
  const c = getCard(p, d.card);
  return `<li class="d-item c-${c.color}" data-did="${d.id}">${handle}<textarea class="snip-text" data-edit="${c.id}" rows="1" aria-label="Piece">${esc(c.text)}</textarea>${acts}</li>`;
}

// ---------- Behaviour ----------
function grow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }

// ---------- Sift ----------
// The search as a regular expression: ignores capitals; with "whole word" on, "grace" doesn't match "graceful".
// Accents and vowel points are ignored, so "αγαπη" finds "ἀγάπης" and "cafe" finds "café".
// The text is searched in decomposed form (letters and marks apart), which looks the same on screen.
// A selected cloud entry searches all its spellings at once (θεός, θεοῦ, θεόν…), while its label shows in the box.
const siftPattern = q => [...foldWord(q)].map(ch => /\s/.test(ch) ? "\\s+" : ch === "σ" ? "[σς]\\p{M}*" : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\p{M}*").join("").replace(/(\\s\+)+/g, "\\s+");
function siftRegex() {
  const q = ui.sift.trim();
  if (!q) return null;
  const group = ui.siftGroup && q === ui.siftGroup.label ? ui.siftGroup.forms : null;
  const safe = group ? `(?:${group.map(siftPattern).sort((a, b) => b.length - a.length).join("|")})` : siftPattern(q);
  return new RegExp(ui.wholeWord ? `(?<![\\p{L}\\p{N}\\p{M}])${safe}(?![\\p{L}\\p{N}\\p{M}])` : safe, "giu");
}
const countMatches = (text, re) => re ? (text.normalize("NFD").match(re) || []).length : 0;
// Text with every match wrapped in <mark>, everything else escaped. `alt` matches (a selected word's
// translation partner in the same note, e.g. "God" for θεός) get an outlined <mark class="alt"> instead.
// Gleaned words (a list of gleanings) are underlined in a <span class="gleaned">, which Sift marks can sit inside.
function highlightHTML(text, re, alt, gleans) {
  if (!re && !gleans?.length) return esc(text);
  text = text.normalize("NFD");
  const spans = [];
  if (re) for (const m of text.matchAll(re)) if (m[0]) spans.push([m.index, m.index + m[0].length, ""]);
  if (re && alt) for (const m of text.matchAll(alt)) {
    const s = m.index, e = s + m[0].length;
    if (m[0] && !spans.some(([a, b]) => s < b && a < e)) spans.push([s, e, "alt"]);
  }
  const marked = (from, to) => { // text from..to with Sift marks
    let out = "", last = from;
    for (const [s, e, cls] of spans) {
      if (e <= from || s >= to) continue;
      const a = Math.max(s, from), b = Math.min(e, to);
      out += esc(text.slice(last, a)) + `<mark${cls ? ` class="${cls}" title="Translation of the selected word"` : ""}>${esc(text.slice(a, b))}</mark>`;
      last = b;
    }
    return out + esc(text.slice(last, to));
  };
  spans.sort((a, b) => a[0] - b[0]);
  const gl = (gleans || []).map(g => { const r = gleanSpanIn(text, g.text.normalize("NFD"), g.nth); return r && [r[0], r[1], g.id]; }).filter(Boolean);
  if (!gl.length) return marked(0, text.length);
  // Cut the text wherever a gleaning starts or ends (gleanings may overlap), and underline each gleaned piece.
  const cuts = [...new Set([0, text.length, ...gl.flatMap(([s, e]) => [s, e])])].sort((a, b) => a - b);
  let out = "";
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1], ids = gl.filter(([s, e]) => s <= a && b <= e).map(x => x[2]);
    out += ids.length ? `<span class="gleaned" data-act="gleaned" data-gleans="${ids.join(" ")}" title="Gleaned · click to show the gleaning">${marked(a, b)}</span>` : marked(a, b);
  }
  return out;
}
// The selected cloud word's translation partners, as a search: English meanings for a Greek/Hebrew word,
// or the Greek/Hebrew spellings for an English word. Only used inside notes that match the selected word.
function altRegex() {
  const alt = ui.siftGroup && ui.sift.trim() === ui.siftGroup.label ? ui.siftGroup.alt : null;
  if (!alt || !alt.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])(?:${alt.map(siftPattern).sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{N}\\p{M}])`, "giu");
}
// Words that a gloss stands for: "land: country/planet" → land, country, planet.
const glossWords = gloss => (gloss.match(/\p{L}+/gu) || []).filter(t => t.length > 2 && !CLOUD_STOP.has(t.toLowerCase()));
// Partners for a cloud entry (see altRegex). In "group by meaning" mode the entry already holds every language.
function partnersOf(p, entry) {
  if (p.cloudByMeaning) return [];
  if (entry.lemmas.length) return [...new Set(entry.lemmas.flatMap(g => glossWords(g[2])))];
  const found = new Set();
  for (const c of p.cards) for (const w of splitFoot(c.text).body.match(/[\p{L}\p{M}]+/gu) || []) {
    if (!isGreek(w) && !isHebrew(w)) continue;
    const g = glossFor(w);
    if (g && glossWords(g[2]).some(t => t.toLowerCase() === entry.key)) found.add(w.normalize("NFC"));
  }
  return [...found];
}

// Sift text and tag filter together: Mise hides non-matching snippets, the board dims them.
// Matching notes glow and the matched words are highlighted.
function applyFilters() {
  const p = route().p;
  if (!p) return;
  const re = siftRegex(), alt = altRegex();
  let shown = 0, total = 0, hitsAll = 0;
  $$(".snip[data-card], .note[data-card]").forEach(el => {
    const c = getCard(p, el.dataset.card);
    if (!c) return;
    const hits = countMatches(splitFoot(c.text).body, re); // footnotes aren't searched
    const ok = (!re || hits > 0) && tagMatch(c, ui.tags, ui.tagMode);
    el.classList.toggle("nomatch", !ok);
    el.classList.toggle("match", !!re && ok);
    el.classList.toggle("current", !!re && ok && c.id === ui.currentId);
    if (re && ok) hitsAll += hits;
    const view = $(".note-text, .snip-view", el);
    if (view) view.innerHTML = noteTextHTML(c.text, ok ? re : null, ok ? alt : null, c.gleans);
    if (el.classList.contains("snip")) { // Mise: show highlighted text instead of the edit box while sifting
      const was = el.classList.contains("sifting"), on = !!re && ok && !el.classList.contains("editing");
      el.classList.toggle("sifting", on);
      if (was && !on) grow($(".snip-text", el));
    }
    total++; if (ok) shown++;
  });
  // Gleanings view: Sift searches a gleaning's words and note; the tag filter uses its snippet's tags.
  $$(".glean-card").forEach(el => {
    const c = getCard(p, el.dataset.card), g = c && getGlean(p, c.id, el.dataset.glean);
    if (!g) return;
    const hits = countMatches(g.text + "\n" + g.note, re), ok = (!re || hits > 0) && tagMatch(c, ui.tags, ui.tagMode);
    el.classList.toggle("nomatch", !ok);
    el.classList.toggle("match", !!re && ok);
    el.classList.toggle("current", !!re && ok && g.id === ui.currentId);
    if (re && ok) hitsAll += hits;
    $(".glean-quote", el).innerHTML = highlightHTML(g.text, ok ? re : null);
    if (ok) shown++;
  });
  const count = $("#match-count");
  if (count) count.textContent = re || ui.tags.length ? `${shown} of ${plural(total, "snippet")} shown` : `${plural(total, "snippet")}, newest first`;
  updateSiftNav(re ? { hits: hitsAll, notes: shown } : null);
}

// "7 matches in 4 notes ‹ ›" next to the Sift box.
function updateSiftNav(info) {
  const nav = $("#sift-nav");
  if (!nav) return;
  if (!info) { nav.innerHTML = ""; return; }
  if (!info.hits) { nav.innerHTML = `<span class="muted small">No matches</span>`; return; }
  const list = matchOrder(), pos = list.findIndex(el => matchKey(el) === ui.currentId);
  nav.innerHTML = `<span class="small">${pos >= 0 ? `<b>${pos + 1}</b> of ${info.notes} · ` : ""}${info.hits === 1 ? "1 match" : info.hits + " matches"}${pos >= 0 ? "" : ` in ${plural(info.notes, "note")}`}</span>`
    + `<button class="btn sq" data-act="sift-prev" title="Previous match (Shift+Enter)" aria-label="Previous match">‹</button><button class="btn sq" data-act="sift-next" title="Next match (Enter)" aria-label="Next match">›</button>`;
}
// Matching notes in reading order: list order in Mise and on the phone, top-left to bottom-right on the PC board.
// Gleaning cards are told apart by their own id (several can come from one snippet), notes by their snippet's.
const matchKey = el => el.dataset.glean || el.dataset.card;
function matchOrder() {
  const p = route().p, els = $$(".snip.match, .note.match, .glean-card.match");
  if (!p || !$(".board-inner")) return els;
  const pos = el => getCard(p, el.dataset.card) || { x: 0, y: 0 };
  return els.sort((a, b) => Math.floor(pos(a).y / 120) - Math.floor(pos(b).y / 120) || pos(a).x - pos(b).x);
}
// Move to the next (dir 1) or previous (dir -1) matching note and bring it into view.
function siftJump(dir) {
  const list = matchOrder();
  if (!list.length) return;
  const at = list.findIndex(el => matchKey(el) === ui.currentId);
  const i = at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length;
  const el = list[i];
  ui.currentId = matchKey(el);
  applyFilters();
  bringIntoView(el, getCard(route().p, el.dataset.card));
}
// Scroll a note into view: on the PC board by scrolling the board itself, elsewhere the page.
function bringIntoView(el, c) {
  const wrap = $("#board-wrap");
  if (wrap && c && wrap.contains(el)) {
    wrap.scrollTo({ left: Math.max(0, c.x * ui.zoom - (wrap.clientWidth - cardW(c) * ui.zoom) / 2), top: Math.max(0, c.y * ui.zoom - wrap.clientHeight / 4), behavior: "smooth" });
  } else el.scrollIntoView({ block: "center", behavior: "smooth" });
}
// A short glow, to show where something is.
function flash(el) {
  if (!el) return;
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  clearTimeout(el._flash); el._flash = setTimeout(() => el.classList.remove("flash"), 1800);
}

function addSnippets(p, raw) {
  const text = raw.replace(/\r/g, "").trim();
  if (!text) return 0;
  const parts = ui.split ? attachFootnotes(text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)) : [text];
  const t = now(), added = [], tags = ui.composeTags.map(x => canonTag(p, x));
  let z = maxZ(p), spaced = 0;
  const originals = new Map(); // card → text before spacing, for Undo (never saved)
  parts.forEach((txt, i) => {
    const pos = nextSpot(p, SIZES.M, added);
    const fix = S.prefs.numberSpacing ? fixNumberSpacing(txt) : { text: txt, count: 0 };
    spaced += fix.count;
    const c = { id: uid(), text: fix.text, color: ui.miseColor, x: pos.x, y: pos.y, z: ++z, created: t + i, updated: t + i, tags: [...tags], size: "M", w: null, h: null, gleans: [] };
    added.push(c); p.cards.push(c);
    if (fix.count) originals.set(c, txt);
  });
  touch(p);
  // Undo puts the text back exactly as typed or pasted (only for snippets not edited since).
  const undoSpacing = spaced ? () => {
    let n = 0;
    for (const [c, orig] of originals) if (p.cards.includes(c) && c.text === fixNumberSpacing(orig).text) { c.text = orig; c.updated = now(); n++; }
    touch(p); render();
    toast(n ? "Number spacing undone" : "Couldn't undo: the snippet has changed");
  } : null;
  return { count: parts.length, spaced, undoSpacing };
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
  $(`.d-item[data-did="${did}"]`)?.scrollIntoView({ block: "nearest" });
}

// After a tag is added or removed: redraw that snippet's tags, the filter bars and the suggestions.
function refreshTags(p, id) {
  const host = $(`[data-tags="${id}"]`), c = getCard(p, id);
  if (host && c) host.outerHTML = tagsHTML(c);
  const all = projectTags(p), keys = new Set(all.map(t => t.key));
  ui.tags = ui.tags.filter(k => keys.has(k));
  $$("[data-tagbar]").forEach(bar => { bar.outerHTML = tagBarHTML(p, bar.dataset.tagbar) || `<div data-tagbar="${bar.dataset.tagbar}" hidden></div>`; });
  $$(".board-tags").forEach(slot => { if (!slot.querySelector("[data-tagbar]")) slot.innerHTML = tagBarHTML(p, "main"); });
  const mise = $(".view-mise .toolbar");
  if (mise && !$(".view-mise [data-tagbar]")) mise.insertAdjacentHTML("afterend", tagBarHTML(p, "main"));
  const dl = $("#tag-options");
  if (dl) dl.innerHTML = all.map(t => `<option value="${esc(t.name)}">`).join("");
  applyFilters();
  refreshCloud(p); // a note's tags decide whether it's in the cloud
  $$(".cloud-btn").forEach(btn => { const c = getCard(p, btn.dataset.id); if (c) btn.outerHTML = cloudBtn(c); });
}
// "+ tag" turns into a small input. Enter or comma adds the tag and keeps it open for another; Esc or clicking away closes it.
function openTagInput(p, id) {
  const c = getCard(p, id), btn = $(`[data-tags="${id}"] .tag-add`);
  if (!c || !btn) return;
  const inp = document.createElement("input");
  inp.className = "tag-input"; inp.setAttribute("list", "tag-options"); inp.placeholder = "tag name"; inp.maxLength = 40; inp.setAttribute("aria-label", "New tag");
  btn.replaceWith(inp); inp.focus();
  let closed = false;
  const finish = reopen => {
    if (closed) return; closed = true;
    addTags(p, c, inp.value);
    refreshTags(p, id);
    if (reopen) openTagInput(p, id);
  };
  inp.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); if (inp.value.trim()) finish(true); else finish(false); }
    else if (e.key === "Escape") { inp.value = ""; finish(false); }
  });
  inp.addEventListener("blur", () => finish(false));
}
function addComposeTag(p, raw) {
  let added = false;
  for (const part of String(raw).split(",")) {
    const t = canonTag(p, part);
    if (t && !ui.composeTags.some(x => x.toLowerCase() === t.toLowerCase())) { ui.composeTags.push(t); added = true; }
  }
  if (added) $("#compose-tags").innerHTML = composeChips();
  return added;
}

function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileName = s => (String(s).replace(/[\\/:*?"<>|\x00-\x1f]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "unmuddle");
const stamp = () => new Date().toISOString().slice(0, 10);

// Tidy: pack notes of mixed sizes like a masonry wall. The board is split into 24px columns and we track
// how far down each column is filled (a "skyline"). Each note, in order, goes where it can sit highest,
// leftmost on a tie, starting only at the edge of a skyline step so notes line up edge to edge.
// Every note ends on the grid with an even 24px gap.
function packNotes(order, width, heightOf) {
  const cols = Math.max(1, Math.floor((width + GAP) / UNIT));
  const sky = new Array(cols).fill(MARGIN);
  for (const c of order) {
    const span = Math.min(cols, Math.ceil((cardW(c) + GAP) / UNIT));
    const h = Math.ceil(heightOf(c) / UNIT) * UNIT;
    let best = 0, bestY = Infinity;
    for (let i = 0; i + span <= cols; i++) {
      if (i > 0 && sky[i - 1] === sky[i]) continue; // only start at a step edge
      let y = 0;
      for (let k = i; k < i + span; k++) y = Math.max(y, sky[k]);
      if (y < bestY) { bestY = y; best = i; }
    }
    c.x = MARGIN + best * UNIT; c.y = bestY;
    for (let k = best; k < best + span; k++) sky[k] = bestY + h + GAP;
  }
}

// Drag a note's bottom-right corner to resize it on the 24px grid. A small badge shows the size as you go.
// Height only becomes fixed once you drag up or down; otherwise it keeps fitting the text.
function resizeNote(p, note, e) {
  e.preventDefault();
  const c = getCard(p, note.dataset.card);
  if (!c) return;
  c.z = maxZ(p) + 1; note.style.zIndex = c.z; // bring to front, like moving does
  const sx = e.clientX, sy = e.clientY, pid = e.pointerId, w0 = cardW(c), h0 = note.offsetHeight;
  let w = w0, h = c.h, fixH = !!c.h;
  const badge = document.createElement("span");
  badge.className = "size-badge";
  note.append(badge); note.classList.add("resizing");
  const show = () => { const k = presetFor(w); badge.textContent = `${k ? k + " · " : ""}${w} × ${fixH ? h : "fit"}`; };
  show();
  const move = ev => {
    if (ev.pointerId !== pid) return;
    const dx = (ev.clientX - sx) / ui.zoom, dy = (ev.clientY - sy) / ui.zoom;
    w = Math.min(MAX_W, Math.max(MIN_W, snap(w0 + dx)));
    if (!fixH && Math.abs(dy) >= UNIT / 2) fixH = true;
    if (fixH) { h = Math.min(MAX_H, Math.max(MIN_H, snap(h0 + dy))); note.style.height = h + "px"; note.classList.add("fixed-h"); }
    note.style.width = w + "px";
    show();
  };
  const up = ev => {
    if (ev.pointerId !== pid) return;
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
    badge.remove(); note.classList.remove("resizing");
    const k = presetFor(w);
    if (k) { c.size = k; c.w = null; } else { c.w = w; c.size = nearestSize(w); }
    if (fixH) c.h = h;
    c.updated = now(); touch(p); render();
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
}

// Phone board: drag a note by its ⠿ grip to a new place in the list. The other notes slide aside as you go;
// on drop, moveInReadingOrder() updates the PC board so both views keep the same order (with Undo).
function setupPhoneDrag(p, flow) {
  flow.addEventListener("pointerdown", e => {
    const grip = e.target.closest(".grip");
    if (!grip || e.button !== 0) return;
    e.preventDefault();
    const note = grip.closest(".note"), pid = e.pointerId, c = getCard(p, note.dataset.card);
    if (!c) return;
    const startNext = note.nextElementSibling;
    note.classList.add("dragging"); flow.classList.add("dragging-active");
    const move = ev => {
      if (ev.pointerId !== pid) return;
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".note");
      if (over && over !== note && flow.contains(over)) {
        const r = over.getBoundingClientRect(), after = ev.clientX > r.left + r.width / 2;
        const ref = after ? over.nextElementSibling : over;
        if (ref !== note && note.nextElementSibling !== ref) flow.insertBefore(note, ref);
      }
      if (ev.clientY < 70) window.scrollBy(0, -16); else if (ev.clientY > innerHeight - 60) window.scrollBy(0, 16);
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      note.classList.remove("dragging"); flow.classList.remove("dragging-active");
      if (note.nextElementSibling === startNext) return; // dropped where it started
      const next = note.nextElementSibling?.classList.contains("note") ? getCard(p, note.nextElementSibling.dataset.card) : null;
      const undo = snapshot(p);
      moveInReadingOrder(p, c, next);
      c.updated = now(); touch(p); render();
      toast("Note moved · the PC board matches", undo);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  });
}

// Board: dragging notes (mouse and touch) and editing in place. On phones notes flow in columns (see setupPhoneDrag).
function setupBoard(p) {
  const inner = $(".board-inner"), flow = $("#board-flow");
  (inner || flow)?.addEventListener("dblclick", e => {
    const n = e.target.closest(".note");
    if (!n || e.target.closest("button, textarea, input, .gleans")) return;
    if (e.target.closest(".resize-handle")) { // double-click the corner: height fits the text again
      const c = getCard(p, n.dataset.card);
      if (c && c.h) { c.h = null; c.updated = now(); touch(p); render(); toast("Height fits the text again"); }
      return;
    }
    editNote(p, n.dataset.card);
  });
  if (flow) setupPhoneDrag(p, flow);
  if (!inner) return;
  const wrap = $("#board-wrap");
  if (ui.boardScroll && ui.boardScroll.id === p.id) { wrap.scrollLeft = ui.boardScroll.x; wrap.scrollTop = ui.boardScroll.y; }
  wrap.addEventListener("scroll", () => { ui.boardScroll = { id: p.id, x: wrap.scrollLeft, y: wrap.scrollTop }; }, { passive: true });
  inner.addEventListener("pointerdown", e => {
    const note = e.target.closest(".note");
    // The text can be selected (to glean words), so a note moves by its header, grip or edges, not its text.
    if (!note || e.button !== 0 || e.target.closest("button, textarea, input, .note-text, .gleans")) return;
    if (e.target.closest(".resize-handle")) { resizeNote(p, note, e); return; }
    const c = getCard(p, note.dataset.card);
    if (!c) return;
    c.z = maxZ(p) + 1; note.style.zIndex = c.z;
    const sx = e.clientX, sy = e.clientY, ox = c.x, oy = c.y, pid = e.pointerId;
    let moved = false;
    const move = ev => {
      if (ev.pointerId !== pid) return;
      const dx = (ev.clientX - sx) / ui.zoom, dy = (ev.clientY - sy) / ui.zoom;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true; note.classList.add("dragging");
      c.x = Math.max(0, Math.round(ox + dx)); c.y = Math.max(0, Math.round(oy + dy));
      note.style.left = c.x + "px"; note.style.top = c.y + "px";
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      note.classList.remove("dragging");
      if (moved) { c.x = snap(c.x); c.y = snap(c.y); note.style.left = c.x + "px"; note.style.top = c.y + "px"; } // settle on the grid
      touch(p);
      if (moved) { // grow the board if a note was dragged near its edge
        const { w, h } = boardSize(p), board = $("#board");
        board.style.width = w * ui.zoom + "px"; board.style.height = h * ui.zoom + "px"; inner.style.width = w + "px"; inner.style.height = h + "px";
      }
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  });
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
    if (!c.text.trim() && !c.tags.length) { p.cards = p.cards.filter(x => x !== c); p.draft = p.draft.filter(d => d.card !== c.id); touch(p); note.remove(); refreshCloud(p); return; }
    const d = document.createElement("div"); d.className = "note-text"; d.textContent = c.text;
    ta.replaceWith(d); touch(p); applyFilters(); refreshCloud(p);
    if (c.gleans?.length) refreshGleans(p, c); // the text changed: gleanings whose words are gone say so
  });
}

// ---------- ❝ Glean: make a gleaning from selected words ----------
// Select words in a note's text (on the board, or a snippet in Mise) and a small ❝ Glean button appears by them.
const gleanBtn = document.createElement("button");
gleanBtn.type = "button"; gleanBtn.className = "glean-btn"; gleanBtn.hidden = true;
gleanBtn.dataset.act = "glean-new"; gleanBtn.title = "Make a gleaning from the selected words";
gleanBtn.innerHTML = `<span aria-hidden="true">❝</span> Glean`;
document.body.append(gleanBtn);
for (const ev of ["pointerdown", "mousedown"]) gleanBtn.addEventListener(ev, e => e.preventDefault()); // keep the selection
let lastPointer = null;
document.addEventListener("pointerup", e => { lastPointer = { x: e.clientX, y: e.clientY }; setTimeout(updateGleanBtn, 0); }, true);
document.addEventListener("keyup", e => { if (e.shiftKey || e.key.startsWith("Arrow")) updateGleanBtn(); });
document.addEventListener("selectionchange", () => { clearTimeout(updateGleanBtn.t); updateGleanBtn.t = setTimeout(updateGleanBtn, 80); });
document.addEventListener("scroll", () => { if (!gleanBtn.hidden) requestAnimationFrame(updateGleanBtn); }, true);

// The selected words, if they're in one snippet's text: { p, c, text, nth, rect }, else null.
// nth says which occurrence was picked when the same words appear more than once.
function gleanSelection() {
  const r = route(), p = r.p;
  if (!p || (r.view !== "board" && r.view !== "mise")) return null;
  let c, raw, prefix, rect;
  const ta = document.activeElement;
  if (ta?.matches?.(".view-mise .snip-text, .note-edit")) { // a snippet being edited: Mise box, or a board note in Edit
    const s = ta.selectionStart, e = ta.selectionEnd;
    if (!(e > s)) return null;
    c = getCard(p, ta.dataset.edit || ta.closest(".note")?.dataset.card);
    raw = ta.value.slice(s, e); prefix = ta.value.slice(0, s);
    const tr = ta.getBoundingClientRect(), lp = lastPointer;
    rect = lp && lp.y > tr.top - 30 && lp.y < tr.bottom + 30 ? { left: lp.x, right: lp.x, top: lp.y - 12, bottom: lp.y + 12 } : { left: tr.left + tr.width / 2, right: tr.left + tr.width / 2, top: tr.top, bottom: tr.top + 24 };
  } else {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0), elOf = n => n.nodeType === 1 ? n : n.parentElement;
    const box = elOf(range.startContainer)?.closest(".note-text, .snip-view");
    if (!box || !box.contains(range.endContainer) || elOf(range.startContainer).closest(".note-foot") || elOf(range.endContainer).closest(".note-foot")) return null;
    c = getCard(p, box.closest("[data-card]")?.dataset.card);
    raw = sel.toString();
    const pre = document.createRange(); pre.setStart(box, 0); pre.setEnd(range.startContainer, range.startOffset);
    prefix = pre.toString();
    const rects = range.getClientRects();
    rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect(); // by the end of the selection
  }
  if (!c) return null;
  const lead = raw.length - raw.trimStart().length, text = raw.trim().normalize("NFC");
  if (!text) return null;
  const body = splitFoot(c.text).body.normalize("NFC"), pos = (prefix + raw.slice(0, lead)).normalize("NFC").length;
  const hits = occurrences(body, text);
  if (!hits.length) return null; // e.g. it runs into a footnote line
  let nth = 0;
  hits.forEach((h, i) => { if (Math.abs(h - pos) < Math.abs(hits[nth] - pos)) nth = i; });
  return { p, c, text, nth, rect };
}
function updateGleanBtn() {
  const info = gleanSelection(), r = info?.rect;
  if (!info || r.bottom < 0 || r.top > innerHeight) { gleanBtn.hidden = true; return; }
  gleanBtn.hidden = false;
  const w = gleanBtn.offsetWidth, h = gleanBtn.offsetHeight;
  let x = (r.left + r.right) / 2 - w / 2, y = r.bottom + 10;
  if (y + h > innerHeight - 8) y = r.top - h - 10;
  gleanBtn.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + "px";
  gleanBtn.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
}
function addGlean({ p, c, text, nth }) {
  getSelection().removeAllRanges();
  document.activeElement?.blur?.(); // finish any edit first (a board note in Edit saves and closes)
  gleanBtn.hidden = true;
  let g = gleansOf(c).find(x => x.text === text && x.nth === nth), fresh = false;
  if (g) g.open = true;
  else { g = { id: uid(), text, note: "", nth, open: true, created: now() }; c.gleans.push(g); c.updated = now(); fresh = true; }
  if (route().view === "board" && S.prefs.boardShow !== "all") S.prefs.boardShow = "all"; // so you can see it
  touch(p); render();
  const el = $(`[data-card="${c.id}"] .glean[data-glean="${g.id}"]`);
  flash(el);
  if (el && !isPhone()) $(".glean-note", el)?.focus({ preventScroll: true }); // ready for your note
  if (!fresh) { toast("Already gleaned"); return; }
  toast("Gleaned · add a note if you like", () => {
    c.gleans = c.gleans.filter(x => x !== g); p.draft = p.draft.filter(d => d.glean !== g.id); touch(p); render();
  });
}
// ↩ on a gleaning: show its words in the snippet (on the board they glow; in Mise they're selected in the box).
function showGleanSource(p, cid, gid) {
  const c = getCard(p, cid), g = getGlean(p, cid, gid);
  if (!c || !g) return;
  const span = gleanSpan(c, g);
  if (route().view === "mise") {
    const snip = $(`.snip[data-card="${cid}"]`), ta = snip && $(".snip-text", snip);
    if (!ta) return;
    snip.classList.add("editing"); snip.classList.remove("sifting"); grow(ta);
    snip.scrollIntoView({ block: "center", behavior: "smooth" });
    const at = gleanSpanIn(ta.value, g.text, g.nth);
    ta.focus({ preventScroll: true });
    if (at) ta.setSelectionRange(at[0], at[1]);
    if (!span) toast("These words aren't in the snippet any more");
    return;
  }
  if (S.prefs.boardShow === "gleanings") { S.prefs.boardShow = "all"; save(); render(); }
  const note = $(`.note[data-card="${cid}"]`);
  if (!note) return;
  bringIntoView(note, c);
  const mark = $(`.gleaned[data-gleans~="${gid}"]`, note), text = $(".note-text", note);
  if (mark && text) text.scrollTop = Math.max(0, mark.offsetTop - text.offsetTop - 40);
  flash(mark || note);
  if (!span) toast("These words aren't in the snippet any more");
}

// Draft: drag the ⠿ handle to reorder (mouse and touch).
function setupDraft(p) {
  const list = $("#draft-list");
  if (!list) return;
  list.addEventListener("pointerdown", e => {
    const handle = e.target.closest(".handle");
    if (!handle || e.button !== 0) return;
    e.preventDefault();
    const item = handle.closest(".d-item"), pid = e.pointerId;
    item.classList.add("dragging");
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
// Close any open "Delete? Yes / No", putting the × back.
function closeDeleteConfirms(except) {
  clearTimeout(closeDeleteConfirms.t);
  $$(".del-confirm").forEach(box => {
    if (box === except) return;
    const id = box.querySelector("[data-id]")?.dataset.id;
    box.outerHTML = delBtn({ id });
  });
}
function askDelete(btn) {
  closeDeleteConfirms();
  const c = { id: btn.dataset.id };
  btn.outerHTML = delConfirm(c);
  const box = $(`.del-confirm [data-act="cancel-delete"][data-id="${c.id}"]`);
  box?.focus({ preventScroll: true }); // "No" has focus, so Enter or Space can't delete by accident
  closeDeleteConfirms.t = setTimeout(() => closeDeleteConfirms(), 6000);
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if ($(".del-confirm")) closeDeleteConfirms();
  if ($(".menu:not([hidden])")) { closeMenus(); $('[data-act="resize-menu"]')?.focus(); }
});

document.addEventListener("click", async e => {
  if (!e.target.closest(".del-confirm") && !e.target.closest('[data-act="ask-delete"]')) closeDeleteConfirms();
  if (!e.target.closest(".menu-wrap")) closeMenus();
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act, r = route(), p = r.p;
  const proj = id => S.projects.find(x => x.id === id);

  switch (act) {
    case "mode": S.mode = { auto: "light", light: "dark", dark: "auto" }[S.mode || "auto"]; save(); render(); break;
    case "style-menu": {
      const menu = $("#style-menu"), open = menu.hidden;
      closeMenus();
      if (!open) break;
      menu.hidden = false; b.setAttribute("aria-expanded", "true");
      menu.querySelector(".style-opt.on")?.focus({ preventScroll: true });
      break;
    }
    case "set-style": S.prefs.style = b.dataset.style; save(); closeMenus(); render(); break;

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
      const tagIn = $("#compose-tag-input");
      if (tagIn?.value.trim()) { addComposeTag(p, tagIn.value); tagIn.value = ""; }
      const input = $("#mise-input"), res = addSnippets(p, input.value), n = res ? res.count : 0;
      if (!n) { input.focus(); toast("Type or paste something first"); break; }
      render(); $("#mise-input").focus();
      const msg = n > 1 ? `Added ${n} snippets` : "Added to Mise";
      if (res.spaced) toast(`${msg} · added a space after ${plural(res.spaced, "number")}`, res.undoSpacing);
      else toast(msg);
      break;
    }
    case "compose-tag-remove": {
      ui.composeTags = ui.composeTags.filter(t => t !== b.dataset.tag);
      $("#compose-tags").innerHTML = composeChips();
      break;
    }
    case "cycle-color": {
      const c = getCard(p, b.dataset.id); if (!c) break;
      c.color = COLORS[(COLORS.indexOf(c.color) + 1) % COLORS.length]; c.updated = now(); touch(p);
      const host = b.closest(".snip, .note");
      [host, b].forEach(el => { el.className = el.className.replace(/\bc-\w+/, "c-" + c.color); });
      break;
    }
    case "size": {
      const c = getCard(p, b.dataset.id); if (!c || (c.size === b.dataset.size && !c.w)) break;
      c.size = b.dataset.size; c.w = null; c.updated = now(); touch(p); // a preset replaces any custom width
      const note = b.closest(".note");
      if (note && !isPhone()) note.style.width = cardW(c) + "px";
      if (note && isPhone()) note.className = note.className.replace(/\bspan-\d\b/, "span-" + PHONE_SPAN[c.size]);
      $$(".size-btn", b.parentElement).forEach(x => x.classList.toggle("on", x === b));
      break;
    }
    case "ask-delete": askDelete(b); break;
    case "cancel-delete": closeDeleteConfirms(); break;
    case "delete-card": {
      clearTimeout(closeDeleteConfirms.t);
      const undo = snapshot(p);
      p.cards = p.cards.filter(c => c.id !== b.dataset.id); p.draft = p.draft.filter(d => d.card !== b.dataset.id);
      touch(p); render(); toast("Snippet deleted", undo);
      break;
    }

    case "whole-word":
      ui.wholeWord = !ui.wholeWord; ui.currentId = null; ui.wholeWordBefore = null;
      b.classList.toggle("on", ui.wholeWord); b.setAttribute("aria-pressed", ui.wholeWord);
      applyFilters();
      break;
    case "sift-next": siftJump(1); break;
    case "sift-prev": siftJump(-1); break;
    case "snip-edit": { // leave the highlighted view and edit this snippet
      const snip = b.closest(".snip"), ta = $(".snip-text", snip);
      snip.classList.add("editing"); snip.classList.remove("sifting");
      grow(ta); ta.focus();
      break;
    }
    case "tag-add": openTagInput(p, b.dataset.id); break;
    case "tag-remove": {
      const c = getCard(p, b.dataset.id); if (!c) break;
      c.tags = c.tags.filter(t => t !== b.dataset.tag); c.updated = now(); touch(p);
      refreshTags(p, c.id);
      break;
    }
    case "tag-filter": {
      const key = b.dataset.tag, um = b.dataset.scope === "um";
      const sel = um ? ui.umTags : ui.tags;
      const next = sel.includes(key) ? sel.filter(k => k !== key) : [...sel, key];
      if (um) ui.umTags = next; else ui.tags = next;
      render();
      break;
    }
    case "tag-mode": ui.tagMode = b.dataset.mode; render(); break;
    case "tag-clear": if (b.dataset.scope === "um") ui.umTags = []; else ui.tags = []; render(); break;
    case "um-tag-toggle": S.prefs.umTagFilter = !S.prefs.umTagFilter; save(); render(); break;

    case "board-add": {
      let x = MARGIN, y = MARGIN;
      const wrap = $("#board-wrap");
      if (wrap) {
        x = Math.round(wrap.scrollLeft / ui.zoom + Math.min(wrap.clientWidth / ui.zoom, 900) / 2 - SIZES.M / 2);
        y = Math.round(wrap.scrollTop / ui.zoom + Math.min(wrap.clientHeight / ui.zoom, 600) / 2 - NOTE_H / 2);
      } else ({ x, y } = nextSpot(p, SIZES.M));
      const c = { id: uid(), text: "", color: ui.miseColor, x: snap(Math.max(0, x)), y: snap(Math.max(0, y)), z: maxZ(p) + 1, created: now(), updated: now(), tags: [], size: "M", w: null, h: null, gleans: [] };
      p.cards.push(c); touch(p); render();
      $(`.note[data-card="${c.id}"]`)?.scrollIntoView({ block: "center" });
      editNote(p, c.id);
      break;
    }
    case "edit-note": editNote(p, b.dataset.id); break;

    // ----- Gleanings -----
    case "glean-new": { const info = gleanSelection(); if (info) addGlean(info); else gleanBtn.hidden = true; break; }
    case "board-show": S.prefs.boardShow = b.dataset.show; save(); ui.currentId = null; render(); break;
    case "glean-fold": { // a pill opens into a note; a note folds back into a pill
      const c = getCard(p, b.dataset.id), g = getGlean(p, b.dataset.id, b.dataset.glean); if (!g) break;
      g.open = !g.open; touch(p); refreshGleans(p, c);
      const host = $(`[data-card="${c.id}"] .gleans`);
      $(`[data-act="glean-fold"][data-glean="${g.id}"]`, host || document)?.focus({ preventScroll: true });
      break;
    }
    case "glean-source": showGleanSource(p, b.dataset.id, b.dataset.glean); break;
    case "gleaned": { // clicked gleaned words in a snippet: open their gleaning (not when the click ended a text selection)
      if (!getSelection().isCollapsed) break;
      const cid = b.closest("[data-card]")?.dataset.card, gid = b.dataset.gleans.split(" ")[0], g = getGlean(p, cid, gid);
      if (!g) break;
      const wasOpen = g.open; g.open = true; touch(p);
      if (r.view === "board" && S.prefs.boardShow === "snippets") { S.prefs.boardShow = "all"; save(); render(); }
      else if (!wasOpen) refreshGleans(p, getCard(p, cid));
      flash($(`[data-card="${cid}"] .glean[data-glean="${gid}"]`));
      break;
    }
    case "glean-place": {
      const g = getGlean(p, b.dataset.id, b.dataset.glean); if (!g || gleanPlacedSet(p).has(g.id)) break;
      p.draft.push({ id: uid(), kind: "glean", card: b.dataset.id, glean: g.id }); touch(p); render();
      if (r.view !== "unmuddle") toast("Gleaning added to the end of the draft");
      break;
    }
    case "glean-delete": {
      const c = getCard(p, b.dataset.id); if (!c) break;
      const undo = snapshot(p);
      c.gleans = gleansOf(c).filter(g => g.id !== b.dataset.glean); c.updated = now();
      p.draft = p.draft.filter(d => d.glean !== b.dataset.glean);
      touch(p); render(); toast("Gleaning deleted", undo);
      break;
    }

    // ----- Word cloud -----
    case "cloud-min": p.cloudMin = Number(b.dataset.min); touch(p); render(); break;
    case "cloud-place": S.prefs.cloudSide = b.dataset.place; save(); render(); break;
    case "cloud-toggle": {
      S.prefs.cloudOpen = !S.prefs.cloudOpen; save();
      const panel = $("#cloud-panel");
      panel.classList.toggle("open", S.prefs.cloudOpen); panel.toggleAttribute("inert", !S.prefs.cloudOpen);
      b.classList.toggle("on", S.prefs.cloudOpen); b.setAttribute("aria-expanded", S.prefs.cloudOpen);
      break;
    }
    case "cloud-word": { // find the word (every spelling of it) on the board; clicking the same word again clears the search
      const key = b.dataset.key, entry = cloudWords(p).words.find(w => w.key === key), same = activeCloudKey() === key;
      // A cloud word searches whole words; clearing it puts Whole word back how you had it.
      if (same || !entry) { ui.sift = ""; ui.siftGroup = null; ui.wholeWord = !!ui.wholeWordBefore; ui.wholeWordBefore = null; }
      else {
        if (ui.wholeWordBefore == null) ui.wholeWordBefore = ui.wholeWord;
        ui.sift = entry.word; ui.wholeWord = true;
        ui.siftGroup = { key, label: entry.word, forms: entry.forms.map(f => f[0]), alt: partnersOf(p, entry) };
      }
      ui.currentId = null;
      render();
      if (!same) siftJump(1);
      break;
    }
    case "cloud-note": {
      const c = getCard(p, b.dataset.id); if (!c) break;
      const why = cloudReason(p, c);
      if (why !== "on" && why !== "note") { toast(`Left out because the tag “${why}” is off. Turn it back on in Word cloud › Options.`); break; }
      c.cloud = why === "note"; c.updated = now(); touch(p);
      b.outerHTML = cloudBtn(c);
      refreshCloud(p);
      break;
    }
    case "cloud-tag": {
      const k = b.dataset.tag, off = p.cloudOffTags.includes(k);
      p.cloudOffTags = off ? p.cloudOffTags.filter(t => t !== k) : [...p.cloudOffTags, k];
      touch(p); render();
      break;
    }
    case "cloud-hide-word": { // add the selected word to this project's ignore list
      const k = b.dataset.word, label = b.dataset.label;
      if (!p.cloudIgnore.includes(k)) p.cloudIgnore.push(k);
      ui.sift = ""; ui.siftGroup = null; ui.currentId = null;
      if (ui.wholeWordBefore != null) { ui.wholeWord = ui.wholeWordBefore; ui.wholeWordBefore = null; }
      touch(p); render();
      toast(`“${label}” hidden from the cloud`, () => { p.cloudIgnore = p.cloudIgnore.filter(w => w !== k); touch(p); render(); });
      break;
    }
    case "cloud-unignore": p.cloudIgnore = p.cloudIgnore.filter(w => w !== b.dataset.word); touch(p); refreshCloud(p); $("#cloud-ignore")?.focus(); break;
    case "resize-menu": {
      const menu = $("#resize-menu"), open = menu.hidden;
      closeMenus();
      if (!open) break;
      const n = visibleCards(p).length, all = n === p.cards.length;
      $("#resize-title").textContent = all ? `Set all ${plural(n, "note")} to` : `Set the ${plural(n, "shown note")} to`;
      menu.hidden = false; b.setAttribute("aria-expanded", "true");
      menu.querySelector("button")?.focus({ preventScroll: true });
      break;
    }
    case "resize-all": {
      const targets = visibleCards(p);
      closeMenus();
      if (!targets.length) { toast("No notes to resize"); break; }
      const undo = snapshot(p), s = b.dataset.size;
      for (const c of targets) { if (s === "fit") c.h = null; else { c.size = s; c.w = null; } c.updated = now(); }
      touch(p); render();
      toast(s === "fit" ? `${plural(targets.length, "note")} now fit their text` : `${plural(targets.length, "note")} set to ${s}`, undo);
      break;
    }
    case "tidy": {
      const undo = snapshot(p), placed = placedSet(p);
      const order = [...p.draft.filter(d => d.kind === "card").map(d => getCard(p, d.card)), ...p.cards.filter(c => !placed.has(c.id)).sort((a, b) => a.created - b.created)];
      const width = Math.max(1200, $("#board-wrap").clientWidth / ui.zoom - 2 * MARGIN);
      packNotes(order, width, c => $(`.note[data-card="${c.id}"]`)?.offsetHeight || NOTE_H);
      touch(p); render(); toast("Notes tidied", undo);
      break;
    }
    case "zoom-in": case "zoom-out": {
      ui.zoom = Math.round(Math.min(1.5, Math.max(0.3, ui.zoom + (act === "zoom-in" ? 0.1 : -0.1))) * 10) / 10;
      render();
      break;
    }

    case "read-on": case "read-off": ui.read = act === "read-on"; render(); break;
    case "place": p.draft.push({ id: uid(), kind: "card", card: b.dataset.id }); touch(p); render(); break;
    case "place-shown": {
      const placed = placedSet(p), useFilter = S.prefs.umTagFilter && projectTags(p).length > 0;
      p.cards.filter(c => !placed.has(c.id) && (!useFilter || tagMatch(c, ui.umTags, ui.tagMode)))
        .sort((a, b) => a.created - b.created).forEach(c => p.draft.push({ id: uid(), kind: "card", card: c.id }));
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
        try { await navigator.clipboard.writeText(Exporter.toPlain(title, items, draftSources(p))); toast("Copied the draft as plain text"); }
        catch { toast("Couldn't copy here. Try Markdown or Word instead."); }
      } else if (act === "export-md") {
        download(`${fileName(title)}.md`, new Blob([Exporter.toMarkdown(title, items, draftSources(p))], { type: "text/markdown;charset=utf-8" }));
        toast("Markdown file downloaded");
      } else {
        download(`${fileName(title)}.docx`, Exporter.toDocx(title, items, draftSources(p)));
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
  const p = cleanProject({ id: uid(), name: name.slice(0, 120) }); // fills in every field a project needs
  S.projects.push(p); save();
  location.hash = `#/p/${p.id}/mise`;
});

document.addEventListener("input", e => {
  const el = e.target, p = route().p;
  if (el.id === "sift") { ui.sift = el.value; ui.currentId = null; ui.wholeWordBefore = null; ui.siftGroup = null; $$(".snip.editing").forEach(s => s.classList.remove("editing")); applyFilters(); return; }
  if (!p) return;
  if (el.dataset.gnote) { const [cid, gid] = el.dataset.gnote.split("/"), g = getGlean(p, cid, gid); if (g) { g.note = el.value; grow(el); touch(p, true); } }
  else if (el.dataset.edit) { const c = getCard(p, el.dataset.edit); if (c) { c.text = el.value; c.updated = now(); grow(el); touch(p, true); } }
  else if (el.dataset.hedit) { const d = p.draft.find(x => x.id === el.dataset.hedit); if (d) { d.text = el.value; touch(p, true); } }
  else if (el.id === "draft-title") { p.title = el.value; touch(p, true); }
});
document.addEventListener("change", e => {
  if (e.target.id === "mise-split") ui.split = e.target.checked;
  if (e.target.id === "num-space") { S.prefs.numberSpacing = e.target.checked; save(); }
  if (e.target.id === "cloud-by-meaning") { // regroup the cloud; a selected word may no longer exist as it was
    const p = route().p; if (!p) return;
    p.cloudByMeaning = e.target.checked;
    if (ui.siftGroup) { ui.sift = ""; ui.siftGroup = null; ui.wholeWord = !!ui.wholeWordBefore; ui.wholeWordBefore = null; }
    touch(p); render();
  }
  if (e.target.id === "draft-title" && !e.target.value.trim()) { e.target.value = route().p?.name || ""; }
  if (e.target.dataset.edit) { // a snippet was edited in Mise: its gleanings say if their words are gone
    const p = route().p, c = p && getCard(p, e.target.dataset.edit);
    const lost = c?.gleans?.filter(g => !gleanSpan(c, g)).length;
    if (c?.gleans?.length && lost !== $$(`.snip[data-card="${c.id}"] :is(.glean-lost, .glean-pill.lost)`).length) refreshGleans(p, c);
  }
});
document.addEventListener("keydown", e => {
  if (e.target.id === "mise-input" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('[data-act="mise-add"]').click(); }
  if (e.target.id === "sift" && e.key === "Enter") { e.preventDefault(); siftJump(e.shiftKey ? -1 : 1); }
  if (e.target.id === "cloud-ignore" && (e.key === "Enter" || e.key === ",")) { // add word(s) for the cloud to skip
    e.preventDefault();
    const p = route().p, add = e.target.value.split(/[,\s]+/).map(w => normTag(w).toLowerCase()).filter(w => w && !p.cloudIgnore.includes(w));
    if (add.length) { p.cloudIgnore.push(...add); touch(p); refreshCloud(p); $("#cloud-ignore")?.focus(); }
    else e.target.value = "";
  }
  if (e.target.id === "compose-tag-input" && (e.key === "Enter" || e.key === ",")) {
    e.preventDefault();
    if (addComposeTag(route().p, e.target.value)) e.target.value = "";
  }
});
document.addEventListener("focusout", e => {
  if (e.target.id === "compose-tag-input" && e.target.value.trim()) { addComposeTag(route().p, e.target.value); e.target.value = ""; }
});
window.addEventListener("resize", () => $$(".snip-text, .glean-note").forEach(grow));
// Remember whether the word cloud's Options are open while you work.
document.addEventListener("toggle", e => { if (e.target.classList?.contains("cloud-options")) ui.cloudOpts = e.target.open; }, true);

// Smart number spacing on paste, in any box where snippet text is written.
// The fixed text is inserted like a normal paste (so Ctrl+Z works too); the toast's Undo swaps the original back in.
function insertText(el, text) {
  el.focus();
  if (document.execCommand && document.execCommand("insertText", false, text)) return;
  const s = el.selectionStart, e = el.selectionEnd;
  el.value = el.value.slice(0, s) + text + el.value.slice(e);
  el.selectionStart = el.selectionEnd = s + text.length;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
document.addEventListener("paste", e => {
  const el = e.target;
  if (!S.prefs.numberSpacing || el.tagName !== "TEXTAREA" || !(el.id === "mise-input" || el.dataset.edit || el.classList.contains("note-edit"))) return;
  const raw = e.clipboardData?.getData("text/plain");
  if (!raw) return;
  const fix = fixNumberSpacing(raw);
  if (!fix.count) return;
  e.preventDefault();
  const start = el.selectionStart;
  insertText(el, fix.text);
  toast(`Pasted · added a space after ${plural(fix.count, "number")}`, () => {
    if (!el.isConnected || el.value.slice(start, start + fix.text.length) !== fix.text) { toast("Couldn't undo: the text has changed"); return; }
    el.setSelectionRange(start, start + fix.text.length);
    insertText(el, raw);
  });
});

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
S = load();
render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
