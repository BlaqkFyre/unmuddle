# Unmuddle

**Make scattered things clear.** A small web app for note taking and writing preparation.

Each project goes through three steps:

1. **Mise** (collect): paste or type snippets as they come. Turn on *Split on blank lines* to turn one big paste into several snippets. Ctrl+Enter adds a snippet.
2. **Scatterboard** (arrange): every snippet becomes a sticky note on a board. Drag notes around, change their colour, double-click to edit, add new notes, zoom, or *Tidy* them into a grid.
3. **Unmuddle** (compile): add pieces to the draft, put them in order (drag ⠿ or use the ↑ ↓ buttons), add section headings, and edit. *Read* shows the finished document. Export to **Word (.docx)** or **Markdown (.md)**, or copy it as plain text.

**Gleanings:** pick out just the words you need from a snippet. Select some words in a note on the Scatterboard (or in a snippet in Mise) and tap **❝ Glean**.
- The gleaning sits **on top of its snippet**, under the note's header. It holds the words you picked plus a box for **your own note** about them. Fold it to a small **pill** with ▴, and click the pill to open it again.
- The gleaned words are **underlined in the snippet**. Click them to open their gleaning. **↩** on a gleaning goes the other way: it shows (and on the board, briefly outlines) where the words come from.
- **Show: All / Snippets / Gleanings** on the Scatterboard: *Snippets* hides the gleanings, and *Gleanings* shows only them, as cards in a tidy grid in the board's reading order, each with a ↩ link to its snippet. Sift searches a gleaning's words and note there. Your choice is remembered.
- **+ Draft** puts a gleaning in the Unmuddle draft on its own: its words, then your note. Unplaced gleanings are also listed under **Gleanings** in the Pieces panel. The snippet's footnotes still go into Sources.
- The **word cloud counts snippets only**, never gleanings, so gleaning a word doesn't make it look more used.
- If you edit a snippet so the gleaned words are no longer in it, the gleaning keeps them and says so. Deleting a gleaning (×) has Undo and leaves the snippet as it was.
- On the PC board, a note's text can be selected, so drag a note by its header, grip or edges instead.

**Space after verse numbers:** when you paste or add text, a number stuck to the front of a word gets a space ("4I always" → "4 I always", "5For" → "5 For"). Units and endings that belong next to a number stay as they are (5km, 2ltr, 250ml, 3rd, 5pm, 1990s, 3D, 16a), and so do numbers after letters (MP3, H2O). A message says how many spaces were added, with **Undo**. Turn it off with the checkbox in the Mise composer, and the app remembers.

**Footnotes:** copyright and source lines pasted with Bible text (e.g. *NET2full: Copyright notice at STEPBible.org/version.jsp?version=NET2full*, or lines starting "Copyright" or "©") stay with their snippet. They show small at the bottom of the note, are left out of the word cloud and Sift, stay with the snippet above when you split on blank lines, and are listed once each under **Sources** at the end of Read view and the Word, Markdown and copied text.

**Tags:** every snippet has a header with its tags (click **+ tag**; suggestions come from tags already in the project), its colour and its board size, with the text underneath. Tags typed in the Mise composer go on every new snippet until you remove them. Click tags in the **Tags** bar to filter (**Any** or **All** when you pick more than one). Unmuddle's Pieces list has its own tag filter and **Add all tagged**. You can turn that filter off, and the app remembers.

**Sizes:** S, M, L and XL are 20%, 30%, 40% and 50% of a 1200px-wide board. On a phone the board flows in columns with no sideways scrolling: XL takes the full width, M and L half, S a third.

**Moving notes on a phone:** drag a note by its **⠿** grip to a new place; the others slide aside as you go. The PC board is updated to the same order with as little change as possible: the note joins the row of the note it now sits before, and the rest of that row slides right. Undo is offered.
- **Drag a note's bottom-right corner** to resize it. It snaps to the board's 24px grid, and a badge shows the size as you drag. Dragging up or down fixes the height; double-click the corner to make it fit the text again.
- **Resize all** sets every note (or, when you're filtering, only the notes you can see) to S, M, L or XL, or makes them fit their text. Undo is offered.
- **Tidy** packs notes of mixed sizes neatly, like a brick wall, with even gaps. Draft pieces come first, in draft order.
- Notes snap to the grid when you move them, so edges line up.

**Colour styles:** **Style** in the top bar picks one of eight looks: the six from the Bridging Terms app (Bubblegum, Periscope, ArcticSpring, Sunflower Field, Olive Grove, Midnight Gold) plus Club Room (mahogany and green leather) and Pine Terminal (deep pine green with mint). **Plain** goes back to Auto, Light or Dark. Your choice is remembered.

**Word cloud:** the **☁ Word cloud** button on the Scatterboard slides open a cloud of the most-used words in your notes. Bigger means used more. Click a word to find it on the board, and click it again to clear.
- Only words used **more than once** are shown. **Options › Show words used** can raise that to 3+ or 4+ times (saved per project).
- When a word is selected, its **translation partner in the same note** is outlined in gold: select θεός and the English "God" next to it is outlined (and the other way round). Outlines don't count as matches.
- On a PC, **Above / Side** in the cloud's header puts it above the board or in a sidebar on the right (the board narrows to fit). In the sidebar, **Options** sit at the bottom and open upward, fully readable; the words above them scroll on their own, separately from the board. Your choice is remembered. Phones always show it above.
- On a PC the Scatterboard fills the screen below the toolbar, so the page itself doesn't scroll: only the board (and the cloud) do.
- Every note is in the cloud by default. The **☁** button on a note leaves it out (or puts it back).
- **Options › Tags in the cloud** turns a whole tag off. Its notes are left out even if their own ☁ is on, and the tag shows struck through on those notes.
- **Options › Ignore words** hides words you don't want (e.g. a name that swamps everything). Common filler words, older Bible English (thee, unto, hath…) and numbers are always skipped, and so are Greek and Hebrew function words (καί, ὁ, ἐν, אֵת, אֲשֶׁר, כִּי…).
- **Click a word** and a bar shows how often it's used, with **Hide from cloud** (adds it to Ignore words, with Undo) and **Clear**.
- **Greek and Hebrew forms are grouped under their dictionary word:** θεοῦ, θεόν and θεὸς count as one **θεός** entry, and הָאָרֶץ, וְהָאָרֶץ as **אֶרֶץ**. Hover or select it to see the spellings (e.g. *θεοῦ ×2, θεόν, θεός*); clicking it finds every spelling on the board. Function words are skipped by dictionary word too (all forms of αὐτός, εἴτε, אֲשֶׁר…).
- **Options › Languages › Group by meaning across languages** (saved per project): English "God", θεός and אֱלֹהִים become one **God** entry, χάρις joins "grace", λόγος joins "word". The label is your English word if you've used it, otherwise the English meaning.
- **Greek and Hebrew:** hover over a Greek or Hebrew word (dotted underline), or select it, to see its English meaning, dictionary form and transliteration, e.g. θεοῦ → “God” (θεός, theos), בְּרֵאשִׁית → “beginning” (רֵאשִׁית, reshit). Words as they appear in verses are recognised, including Hebrew words with prefixes. Accents and vowel points don't matter: Sift finds ἀγάπης if you type αγαπης.

**Sift** (the search box) filters snippets in Mise and dims non-matching notes on the Scatterboard. It works together with the tag filter and ignores capitals.
- Matching notes glow and the matched words are highlighted. In Mise, a matching snippet shows highlighted text: click it to edit.
- The count ("3 matches in 2 notes") has **‹ ›** buttons to jump from note to note. **Enter** and **Shift+Enter** in the Sift box do the same.
- **Whole word** makes "grace" match "grace" but not "graceful".

Snippets can use light Markdown, which shows in Read view and in the Word file: `**bold**`, `*italic*`, `# heading`, `- bullet`, `1. numbered`.

## Where your work is saved

- Everything is saved automatically in **this browser on this device** (localStorage). It is not sent anywhere.
- **Download backup** on the home page saves all projects as a `.json` file. **Restore from backup** adds projects from a file and updates any that are newer in the file. Use it to keep a safe copy or to move work to another device.
- You can keep backup files in a GitHub repo for history. **If the repo is public, anyone can read them.**

## Running it

No build step and no dependencies: open `index.html` in a browser, or host the folder on GitHub Pages. It works offline once loaded from a web address (service worker).

## Files

| File | What it is |
|---|---|
| `index.html` | Page shell |
| `app.js` | The app: data, views (home, Mise, Scatterboard, Unmuddle), saving, backup |
| `export.js` | Markdown parsing, Read view HTML, Markdown and Word (.docx) export (hand-built, no libraries) |
| `styles.css` | Styles; Light and Dark modes via `data-theme` on `<html>` |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline and home-screen support |
| `data/greek.js`, `data/hebrew.js` | English meanings for Greek and Hebrew word forms (loaded only when the word cloud needs them) |
| `tools/build_lexicon.py` | Rebuilds the two data files from the STEPBible data: `python -I tools/build_lexicon.py <folder with the TBESG, TBESH, TAGNT and TAHOT files>` |
| `tests/smoke.js` | Smoke test of every main feature (see CLAUDE.md) |

## Credits

Greek and Hebrew meanings: [STEPBible.org](https://www.stepbible.org/) data by Tyndale House ([STEPBible-Data](https://github.com/STEPBible/STEPBible-Data): TBESG, TBESH, TAGNT, TAHOT), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
