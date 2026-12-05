# Unmuddle: plan and progress

## Agreed decisions (Dec 2026)
- **Note sizes** are shares of a fixed 1200px reference width: S 20% (240px), M 30% (360px), L 40% (480px), XL 50% (600px). New notes are M; notes from before sizes existed became S.
- **Phones (≤700px wide):** the board doesn't scroll sideways. Notes flow in a 6-unit grid in reading order (top-to-bottom, then left-to-right of the PC layout): XL = 1 per row, L and M = 2 per row, S = 3 per row. Sizes are the same data on PC and phone.
- **Note header:** tags on top, then controls, then the text, on both Mise snippets and board notes.
- **Tags:** added in a tag field only. A `#` in the text is just text.
- **Word cloud:** a panel that slides open above the Scatterboard. On by default for every note. Each note and each tag can be turned off; **a tag turned off wins** over the note's own setting. Clicking a word runs Sift for it.
- **Unmuddle tag filter** and "Add all tagged": on by default; if turned off, that's remembered (`S.prefs.umTagFilter`).
- **Smart number spacing:** on paste and on Add in Mise (not while typing), put a space after a number glued to a word ("4I" → "4 I", "5For" → "5 For") unless the letters are a known unit or suffix (km, ltr, ml, kg, 1st, 2nd, 5pm, 1990s, 3D, 4K, 2x, 16a…). Numbers after letters (MP3) are left alone. Toast with Undo. Can be switched off.

## Phases
1. [x] **Tags, tag filters and the new note header.** Tag field per snippet with suggestions, tags for new snippets in the Mise composer, tag filter bar (Any / All) on Mise and the board, tag filter in Unmuddle Pieces with "Add all tagged". Size buttons (S/M/L/XL). Phone board flows in columns.
2. [x] **Sift highlighting:** glow on matching notes, highlight the word inside the note (in Mise, show highlighted text while sifting, click to edit), match count with ‹ › to jump between matches (Enter / Shift+Enter), whole-word toggle. Also fixed: `_` and `*` inside words (snake_case, `__name__`, 2*3*4) are no longer turned into italics.
3. [x] **Smart number spacing** (see decisions). `fixNumberSpacing()` and the `NUM_KEEP` list in app.js. Runs on Add in Mise and on paste into the Mise box, snippet boxes, board notes and draft pieces. The switch is "Space after verse numbers" in the Mise composer, saved in `S.prefs.numberSpacing`. Existing snippets aren't changed.
4. [x] **Resizing:** corner drag-resize that snaps to the 24px grid (live size badge; height only fixed when dragged up/down; double-click the corner to fit height to the text), Resize all (all or filtered notes, with Undo), smarter Tidy that packs mixed sizes (skyline masonry, `packNotes()`). Also a design pass: 12px padding all round, 24px header controls, equal space around the divider, notes snap to the board grid.
5. [x] **Word cloud** (see decisions), with stop words (incl. older Bible English), verse-number stripping and a project ignore list. `cloudWords()`, `cloudReason()`, `cloudHTML()` in app.js. Panel open/closed is remembered (`S.prefs.cloudOpen`); per-note `card.cloud`, per-project `cloudOffTags` and `cloudIgnore`. Phones show the top 30 words without inner scrolling.

All five phases are done.

**Also done:** six colour styles matching Bridging Terms (Bubblegum, Periscope, ArcticSpring, Sunflower Field, Olive Grove, Midnight Gold), picked from "Style" in the top bar (`S.prefs.style`; `data-theme` = style, `data-tone` = light/dark). The word cloud panel and button use `--raised`, a surface a little lighter than the page.

**Also done:** word cloud for Greek and Hebrew. Words keep accents and vowel points; accent-insensitive counting (`foldWord`) and Sift; Greek and Hebrew function words skipped; English meaning on hover and in a selected-word bar, from STEPBible data (`data/greek.js`, `data/hebrew.js`, built by `tools/build_lexicon.py`, loaded only when needed). The selected-word bar has **Hide from cloud** (with Undo). Greek/Hebrew letters only, no English-letter transliterations (decided Dec 2026). Where several Hebrew words share the same consonants, the most frequent meaning is shown.

**Also done:** word cloud as a right-hand sidebar on PC (`S.prefs.cloudSide` "top"/"right", `cloudSide()`), board narrows to fit; cloud and board each scroll on their own (`overscroll-behavior: contain`), and the cloud keeps its scroll position through redraws. Clearing a cloud word puts Whole word back how it was. Words used only once are left out (`CLOUD_MIN` 2). In the sidebar, Options are pinned to the bottom and open upward; only the words area scrolls. On a PC the board view fills the screen exactly (`#app:has(.view-board)` flex column), so the page doesn't scroll.

**Also done:** drag notes on the phone board by their ⠿ grip (`setupPhoneDrag()`), with the others sliding aside live. On drop, `moveInReadingOrder()` keeps the PC board in the same order with the least change: the note joins the row of the note it now precedes, the rest of that row slides right, and if needed the rows below drop by whole 120px bands (so their order holds). Undo is offered. Stress-tested on 15,000 random moves. Narrow phone notes: size buttons get their own full-width line, and "+ tag" stays on one line.

**Also done:** Greek/Hebrew forms grouped under their dictionary word in the cloud (`cloudWords` entries carry `forms` and `lemmas`), with the spellings in the tooltip and selected-word bar; clicking an entry searches all its spellings (`ui.siftGroup`). Function words skipped by dictionary word (more Greek: εἴτε, πλήν, ἑαυτοῦ…, and "say"/"be" verbs to match English). Per-project option `cloudByMeaning`: Greek/Hebrew join English words of the same meaning (`meaningOf()`), labelled by the English word used in the notes, else the first word of the gloss.

**Also done:** translation partners outlined (`mark.alt`) when a cloud word is selected (`partnersOf()`, `altRegex()`), only in notes that match. Footnotes (`isFootLine()`, `splitFoot()`): kept in the snippet text, shown in `.note-foot`, skipped by the cloud and Sift, attached to the snippet above on split (`attachFootnotes()`), exported once each as Sources (`draftSources()`; `Exporter.compile/toMarkdown/toDocx/toPlain` take `sources`). Per-project `cloudMin` (2/3/4) in Options. Sidebar: the words area keeps at least 120px; on short screens with a word selected, Options scrolls within itself.

**Also done:** styles Club Room (id `boardroom`, mahogany and green leather) and Pine Terminal (id `techoffice`, deep pine green with mint; was near-black, changed to a coloured background). Sidebar: the selected-word bar collapses to one line while Options are open (`.sel-short`, details in its tooltip). STEP Bible credit moved from Options to the home page (`.credits`) and the meaning's tooltip.

**Also done:** **Gleanings** (decided Dec 2026: one board with a Show switch, not a separate board). Select words in a note (board, or a Mise snippet's box) → **❝ Glean** (`gleanSelection()`, `addGlean()`). Stored on the card: `card.gleans = [{id, text, note, nth, open, created}]` (`nth` = which occurrence of the words). Shown between the note's header and its text, open as a small note or folded to a pill (`gleansHTML()`); words underlined in the snippet (`.gleaned`, via `highlightHTML(…, gleans)`), click to open; ↩ back to the source (`showGleanSource()`). Show: All / Snippets / Gleanings (`S.prefs.boardShow`; Gleanings = a grid of `.glean-card`s, Sift searches words + note). Draft item `{kind:"glean", card, glean}`: exported as the words then the note; Sources from its snippet. Word cloud: snippets only. Board note text is now selectable, so notes drag by header/grip/edges.

## To do
- (nothing open)

## Ideas for later
- Rename or merge a tag across a whole project.
- In the Pieces panel, long snippets are cut off at about 5 lines; maybe expand on click.
- Gleanings: tags of their own (they use their snippet's for now); "Add all" in Pieces covers snippets only; show the gleaned words underlined in Mise too (Mise edits in a plain text box, so only the pills/notes show there).
