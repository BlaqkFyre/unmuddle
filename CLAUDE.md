# Unmuddle: guide for Claude (read this first)

A personal web app for note taking and writing preparation. Local folder: `C:\Users\Ruth\Documents\GitHub\unmuddle`. Git repo, pushed to GitHub as `BlaqkFyre/unmuddle` (public; branch `main`).

**Everything for this project stays inside this folder.** Don't touch the other projects in `Documents\GitHub`.

## Naming
- App: **Unmuddle**. Its three steps (the tabs in a project):
  - **Mise** (from *mise en place*, "everything in its place"): quick capture of snippets.
  - **Scatterboard**: free-form board of sticky notes made from the Mise snippets.
  - **Unmuddle**: ordered draft (pieces + section headings), Read view, export.
- Search is called **Sift**. Words picked out of a snippet are **gleanings** (button: ❝ Glean).

## How it's built
- Plain HTML/CSS/JS, no build step, no dependencies (same style as the owner's other apps). See README for the file list.
- Read `TODO.md` for the agreed decisions and the phase plan before starting work.
- Data lives in `localStorage["unmuddle-v1"]`: `{version, mode, prefs:{umTagFilter, numberSpacing, cloudOpen, cloudSide, style, boardShow:"all|snippets|gleanings"}, projects:[{id, name, title, created, updated, cards:[{id, text, color, x, y, z, created, updated, tags:[], size:"S|M|L|XL", w:null|number, h:null|number, cloud:true|false, gleans:[{id, text, note, nth, open, created}]}], cloudOffTags:[], cloudIgnore:[], cloudByMeaning:false, cloudMin:2, draft:[{id, kind:"card", card} | {id, kind:"glean", card, glean} | {id, kind:"heading", text}]}]}`.
- **Gleanings** are words picked out of a snippet (`card.gleans`): `text` is the words as selected (NFC), `nth` which occurrence of them in the snippet's text without footnotes. They're located by searching, never by stored offsets, so editing the snippet elsewhere doesn't break them (`gleanSpan()`). The word cloud must only count `card.text`, never gleanings. A draft item of kind "glean" also carries `card`, so code that removes a card's draft items by `d.card` removes its gleanings' too.
- Tags keep the spelling first used in the project and match ignoring capitals.
- `w` is a custom width from drag-resize (then `size` is the nearest preset, used for phone columns); `h` is a fixed height (null = fits the text). The board is a 24px grid (`UNIT`, `MARGIN` 48, `GAP` 24); positions and sizes snap to it.
- Colours: `data-tone` (light/dark) on <html> sets the base colours and `data-theme` names the style; dark-only tweaks use `[data-tone="dark"]`. Eight styles (`STYLES` in app.js): six match Bridging Terms, plus Club Room (`boardroom`) and Pine Terminal (`techoffice`). Use theme variables (`--bg`, `--panel`, `--raised`, `--accent`…), never fixed colours.
- Design: keep the spacing system in styles.css (`--pad` 12px all round, `--ctl` 24px controls, `--gap`, equal space either side of the note divider). The smoke test measures these.
- `S` is loaded at the bottom of app.js, after every helper is defined. Don't move `load()` back to the top: it runs `cleanProject()`, which needs the helpers, and `save()` refuses to run while `S` is empty so a failed load can't wipe saved work. A snippet is a "card". The same card is shown in Mise, on the board and in the draft, so editing it anywhere edits it everywhere.
- Greek/Hebrew meanings: `data/greek.js` and `data/hebrew.js` are generated (don't edit by hand); rebuild with `tools/build_lexicon.py` from the STEPBible files (download them again from github.com/STEPBible/STEPBible-Data; they are not kept in the repo). Bump the `?v=` in `loadLexicon()` after a rebuild. Word keys everywhere use `foldWord()`; keep the Python `fold()` in step with it.
- `cleanProject()` in app.js checks every project loaded from storage or a backup file. Update it when adding fields.
- Word export is a hand-built .docx (store-only ZIP in export.js). It was checked by opening the file in Microsoft Word. Keep the XML well-formed.
- When changing CSS/JS, bump the `?v=` numbers in index.html (and `CACHE` in sw.js) so browsers don't use old copies.
- **Smoke test:** `tests/smoke.js` clicks through every main feature in a throwaway "__smoke__" project, checks the results, and deletes it (it leaves other projects alone). Run it after every change. In the browser console:
  `const s=document.createElement("script"); s.src="tests/smoke.js?"+Date.now(); document.body.append(s); s.onload=()=>unmuddleSmoke().then(r=>console.table(r))`
  Add checks for each new feature. While developing, refresh cached files first, e.g. `await fetch("app.js?v=3",{cache:"reload"})`, then reload.
- Test with a local server, e.g. `python -m http.server 8791` in this folder. Port 8765 is used by another app. The in-app browser pane blocks service workers, so the "fetching the script" console error there is expected.

## Working with the owner
- They often commit and push themselves (GitHub Desktop), or ask Claude to ("com push"). Give a commit title and short summary with each change.
- Mobile-first, uncluttered, equal-size rounded buttons that wrap. Teal accent; Light/Dark modes.
