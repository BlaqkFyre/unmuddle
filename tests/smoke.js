// Unmuddle smoke test: clicks through every main feature in a throwaway project called "__smoke__",
// checks the results, then deletes that project. Your own projects aren't changed.
// Run it in the browser console on a page serving the app (e.g. http://127.0.0.1:8791/):
//   const s = document.createElement("script"); s.src = "tests/smoke.js?" + Date.now(); document.body.append(s);
//   s.onload = () => unmuddleSmoke().then(r => console.table(r));
// Phone layout isn't covered here; check it by hand at a phone width.
window.unmuddleSmoke = async function () {
  const results = [];
  const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
  const check = (name, ok, info = "") => results.push({ check: name, ok: !!ok, info: String(info) });
  const go = async h => { location.hash = h; await wait(80); };
  const key = (el, k, extra = {}) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...extra }));
  const type = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
  const ptr = (target, kind, x, y) => target.dispatchEvent(new PointerEvent(kind, { bubbles: true, pointerId: 7, button: 0, isPrimary: true, clientX: x, clientY: y }));
  const visible = sel => qa(sel).filter(e => !e.classList.contains("nomatch") && e.offsetParent !== null);
  const others = () => JSON.stringify(S.projects.filter(p => p.name !== "__smoke__").map(p => [p.id, p.updated, p.cards.length]));
  const before = others(), showBefore = S.prefs.boardShow || "all", prefBefore = S.prefs.umTagFilter, spacingBefore = S.prefs.numberSpacing, cloudBefore = S.prefs.cloudOpen, styleBefore = S.prefs.style || "", sideBefore = S.prefs.cloudSide || "top";
  let p;
  try {
    S.prefs.boardShow = "all"; // the board tests need the notes on the board (put back at the end)
    // ---------- Smart number spacing: the rule itself ----------
    const spacing = [
      ["4I always thank my God", "4 I always thank my God"],
      ["5For you were made rich", "5 For you were made rich"],
      ["knowledge —\n6just as", "knowledge —\n6 just as"],
      ["1Corinthians 2Tim", "1 Corinthians 2 Tim"],
      ["1In the beginning", "1 In the beginning"],
      ["Jesus.5For", "Jesus.5 For"],
      ["(7so that you", "(7 so that you"],
      ["5km 2ltr 250ml 3kg 2.5kg 6ft 5in", "5km 2ltr 250ml 3kg 2.5kg 6ft 5in"],
      ["1st 2nd 3rd 4th 21st", "1st 2nd 3rd 4th 21st"],
      ["5pm 10am 1990s 3D 4K 2x 5G 100mph", "5pm 10am 1990s 3D 4K 2x 5G 100mph"],
      ["verse 16a and 16b", "verse 16a and 16b"],
      ["MP3 H2O COVID19 A4", "MP3 H2O COVID19 A4"],
      ["2 Peter 3:9 already spaced", "2 Peter 3:9 already spaced"],
      ["12Then 13and", "12 Then 13 and"],
      ["", ""],
    ];
    const bad = spacing.filter(([inp, want]) => fixNumberSpacing(inp).text !== want).map(([inp]) => `${JSON.stringify(inp)} → ${JSON.stringify(fixNumberSpacing(inp).text)}`);
    check("number spacing: examples", !bad.length, bad.join("; ") || `${spacing.length} examples`);
    check("number spacing: counts changes", fixNumberSpacing("4I 5For 5km").count === 2 && fixNumberSpacing("5km").count === 0);

    // ---------- Word cloud: counting ----------
    // Greek/Hebrew grouping needs the word lists, so load them first (results then don't depend on timing).
    loadLexicon("greek"); loadLexicon("hebrew");
    for (let i = 0; i < 80 && !(LEX.greek && LEX.hebrew); i++) await wait(50);
    const wp = cleanProject({ id: "wc", name: "wc", cards: [
      { id: "w1", text: "4I always thank my God for you because of the grace of God.\n5For you were made rich in every way." },
      { id: "w2", text: "God's grace is enough. Grace, grace, GRACE! The 2nd time 5km away." },
      { id: "w3", text: "Unto thee O Lord, hath the Lord's mercy come? Faith-filled hope.", tags: ["Psalms"] },
      { id: "w4", text: "Grace grace grace grace grace", cloud: false },
    ], cloudIgnore: ["rich"] });
    const wc = cloudWords(wp, 1), W = k => wc.words.find(w => w.key === k); // min 1: count every word here
    check("cloud: counts words across notes", W("grace")?.n === 5 && W("grace").notes === 2, JSON.stringify(W("grace")));
    check("cloud: capitals merge, common spelling shown", W("grace").word === "grace" && W("god")?.word === "God" && W("god").n === 3, JSON.stringify(W("god")));
    check("cloud: possessive counts as the word", W("lord")?.n === 2 && !W("lord's") && !W("god's"));
    check("cloud: filler and old English skipped", !["the", "for", "you", "of", "unto", "thee", "hath", "were", "is"].some(W));
    check("cloud: numbers and verse numbers never show", !wc.words.some(w => /\d/.test(w.word)) && !W("i") && !W("nd") && !W("km"));
    check("cloud: hyphenated words kept whole", !!W("faith-filled"));
    check("cloud: ignore list", !W("rich") && !!W("thank"));
    check("cloud: note turned off is left out", wc.notes === 3);
    wp.cloudOffTags = ["psalms"];
    check("cloud: tag turned off leaves its notes out", cloudWords(wp, 1).notes === 2 && !cloudWords(wp, 1).words.some(w => w.key === "lord") && cloudReason(wp, wp.cards[2]) === "Psalms");
    check("cloud: most used first", wc.words[0].key === "grace");
    const wd = cloudWords(wp); // the default: words used only once are left out
    check("cloud: words used only once are left out", !wd.words.some(w => w.n < 2) && !!wd.words.find(w => w.key === "grace") && !wd.words.find(w => w.key === "thank") && !wd.words.find(w => w.key === "faith-filled"), wd.words.map(w => `${w.word} ${w.n}`).join(", "));
    // Greek and Hebrew: accents/vowel points kept and merged, their own function words skipped.
    const gh = cloudWords(cleanProject({ id: "gh", name: "gh", cards: [
      { id: "g1", text: "ἀγάπη καὶ ὁ θεὸς ἀγάπη ἐστίν. αγαπη!" },
      { id: "h1", text: "בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ׃" },
    ] }), 1), GH = k => gh.words.find(w => w.forms.some(([f]) => foldWord(f) === foldWord(k))); // find an entry by any of its spellings
    check("cloud: Greek words counted, accents merged", GH("ἀγάπη")?.n === 3 && GH("ἀγάπη").word === "ἀγάπη" && !!GH("θεὸς"), JSON.stringify(GH("ἀγάπη")));
    check("cloud: Greek function words skipped", !GH("καὶ") && !GH("ὁ") && !GH("ἐστίν"));
    check("cloud: Hebrew words kept whole (vowel points don't split them)", !!GH("בְּרֵאשִׁית") && !!GH("אֱלֹהִים") && GH("אֱלֹהִים").word === "אֱלֹהִים" && !gh.words.some(w => [...w.key].length === 1));
    check("cloud: Hebrew function words skipped", !GH("אֵת") && !GH("וְאֵת"));
    check("cloud: English filler still skipped", !["you", "for", "the", "and"].some(w => cloudWords(cleanProject({ id: "e", name: "e", cards: [{ id: "e1", text: "You and the dog for you" }] })).words.some(x => x.key === w)));

    const tp = S.projects.find(x => x.name === "Test");
    if (tp) check("cloud: real verses (read only)", cloudWords(tp).words.length > 0, cloudWords(tp).words.slice(0, 8).map(w => `${w.word} ${w.n}`).join(", "));

    // ---------- Colour styles (same six as Bridging Terms) ----------
    // Brightness of a computed colour, from "rgb(…)" or "color(srgb …)".
    const lum = s => { const n = (s.match(/[\d.]+/g) || []).map(Number); const [r, g2, b2] = s.startsWith("color(") ? n.map(v => v * 255) : n; return .2126 * r + .7152 * g2 + .0722 * b2; };
    await go("#/");
    q('[data-act="style-menu"]').click(); await wait();
    check("credits: STEP Bible credited on the home page", /STEPBible\.org/.test(q(".credits")?.textContent) && /CC BY 4\.0/.test(q(".credits").textContent));
    check("styles: menu lists Plain + every style", !q("#style-menu").hidden && qa(".style-opt").length === STYLES.length + 1 && STYLES.length === 8, qa(".style-opt b").map(x => x.textContent).join(", "));
    key(document.body, "Escape"); await wait();
    const wantBg = { bubblegum: "#fff0f7", periscope: "#0f1b2d", arcticspring: "#f2f8fb", sunflower: "#fffaea", olive: "#f4f4ec", midnight: "#13151d", boardroom: "#241512", techoffice: "#143a32" };
    const hex = c => "#" + (c.match(/\d+/g) || []).slice(0, 3).map(v => (+v).toString(16).padStart(2, "0")).join("");
    const styleBad = [];
    for (const st of STYLES) {
      q('[data-act="style-menu"]').click(); await wait(10);
      q(`[data-act="set-style"][data-style="${st.id}"]`).click(); await wait(10);
      const html = document.documentElement, bg = hex(getComputedStyle(document.body).backgroundColor);
      if (html.dataset.theme !== st.id || html.dataset.tone !== st.tone || bg !== wantBg[st.id] || S.prefs.style !== st.id || q('[data-act="mode"]')) styleBad.push(`${st.id}: ${html.dataset.theme}/${html.dataset.tone} ${bg}`);
    }
    check("styles: each applies its colours and tone", !styleBad.length, styleBad.join("; ") || `${STYLES.length} styles`);
    check("styles: choice is saved", JSON.parse(localStorage["unmuddle-v1"]).prefs.style === STYLES.at(-1).id);
    q('[data-act="style-menu"]').click(); await wait(10);
    q('[data-act="set-style"][data-style=""]').click(); await wait(10);
    check("styles: Plain goes back to Auto/Light/Dark", !STYLES.some(s => s.id === document.documentElement.dataset.theme) && !!q('[data-act="mode"]'));

    // ---------- Phone drag: moving a note in reading order keeps the PC board in the same order ----------
    {
      const ids = list => list.map(c => c.id).join(",");
      let bad = [], seed = 7;
      const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
      for (let t = 0; t < 300; t++) {
        // a tidy-ish PC board: rows of mixed sizes, plus some notes placed anywhere
        const n = 3 + rnd(9), cards = [];
        for (let i = 0; i < n; i++) cards.push({ id: "m" + i, size: ["S", "M", "L", "XL"][rnd(4)], w: null, h: rnd(3) ? null : 96 + 24 * rnd(15),
          x: 48 + 24 * rnd(50), y: 48 + 24 * rnd(40), tags: [], text: "" });
        const mp = { cards }, order = readingOrder(mp), c = order[rnd(n)], rest = order.filter(x => x !== c);
        const at = rnd(rest.length + 1), want = [...rest.slice(0, at), c, ...rest.slice(at)];
        const untouched = cards.filter(x => x !== c && band(x) < Math.min(band(c), rest[at] ? band(rest[at]) : Infinity)).map(x => [x.id, x.x, x.y]);
        moveInReadingOrder(mp, c, rest[at] || null);
        const got = readingOrder(mp);
        if (ids(got) !== ids(want)) bad.push(`try ${t}: want ${ids(want)} got ${ids(got)}`);
        if (!cards.every(x => x.x % 24 === 0 && x.y % 24 === 0)) bad.push(`try ${t}: off the grid`);
        if (untouched.some(([id, x, y]) => { const k = cards.find(q2 => q2.id === id); return k.x !== x || k.y !== y; })) bad.push(`try ${t}: moved notes in rows above`);
      }
      check("phone drag: order on both views matches (300 random moves)", !bad.length, bad.slice(0, 3).join(" | ") || "300 moves");
      const two = { cards: [{ id: "a", size: "S", x: 48, y: 48, tags: [] }, { id: "b", size: "S", x: 312, y: 48, tags: [] }, { id: "c", size: "XL", x: 48, y: 288, h: 400, tags: [] }] };
      moveInReadingOrder(two, two.cards[2], two.cards[0]);
      check("phone drag: note joins the row, the rest of the row slides right", two.cards[2].x === 48 && two.cards[2].y === 48 && two.cards[0].x === 48 + 600 + 24 && two.cards[1].x === 312 + 624, JSON.stringify(two.cards.map(c => [c.id, c.x, c.y])));
    }

    // ---------- Project ----------
    await go("#/");
    const f = q('[data-form="new-project"]'); f.name.value = "__smoke__"; f.requestSubmit(); await wait(100);
    p = S.projects.find(x => x.name === "__smoke__");
    check("create project", p && location.hash.includes(p.id));
    check("new project has every field", JSON.stringify(Object.keys(p).sort()) === JSON.stringify(Object.keys(cleanProject({ id: "x" })).sort()), Object.keys(p).join(","));
    const cards = () => p.cards;

    // ---------- Mise ----------
    const cb = q("#mise-split"); if (!cb.checked) cb.click();
    const ct = q("#compose-tag-input"); ct.value = "smoke"; key(ct, "Enter"); await wait();
    check("composer tag chip", q("#compose-tags").textContent.includes("smoke"));
    q("#mise-input").value = "Alpha grace one.\n\nBeta graceful two.\n\nGamma faith three, grace again.";
    q('[data-act="mise-add"]').click(); await wait();
    check("split paste into 3 snippets", cards().length === 3, cards().length);
    check("composer tag on new snippets", cards().every(c => c.tags.includes("smoke")));
    check("new snippets are size M", cards().every(c => c.size === "M"));
    // Look cards up by id each time: Undo replaces the card objects with restored copies.
    const ids = [...cards()].sort((x, y) => x.created - y.created).map(c => c.id);
    const card = i => p.cards.find(c => c.id === ids[i]);
    let a = card(0), b = card(1), g = card(2);
    const refresh = () => { a = card(0); b = card(1); g = card(2); };

    const addTag = async (c, t) => {
      q(`[data-tags="${c.id}"] .tag-add`).click(); await wait(10);
      const inp = q(`[data-card="${c.id}"] .tag-input`); inp.value = t; key(inp, "Enter"); await wait(10);
      const again = q(`[data-card="${c.id}"] .tag-input`); if (again) key(again, "Escape"); await wait(10);
    };
    await addTag(a, "Grace"); await addTag(g, "GRACE");
    check("add tag to snippet", a.tags.includes("Grace"));
    check("tag spelling reused", g.tags.includes("Grace") && !g.tags.includes("GRACE"), g.tags);

    q('[data-act="tag-filter"][data-tag="grace"]').click(); await wait();
    check("tag filter (one tag)", visible(".snip").length === 2, visible(".snip").length);
    q('[data-act="tag-clear"]').click(); await wait();
    check("tag filter cleared", visible(".snip").length === 3);

    const col = a.color; q(`.snip[data-card="${a.id}"] [data-act="cycle-color"]`).click();
    check("colour cycle", a.color !== col);
    q(`.snip[data-card="${b.id}"] [data-act="size"][data-size="L"]`).click();
    check("size button", b.size === "L");

    // Sift in Mise: matching snippets show highlighted text; clicking one goes back to editing.
    const ms = q("#sift");
    type(ms, "grace"); await wait();
    check("sift: Mise shows highlighted view", qa(".snip.sifting").length === 3 && qa(".snip-view mark").length === 3, qa(".snip.sifting").length);
    check("sift: Mise edit box hidden while sifting", qa(".snip.sifting .snip-text").every(t => t.offsetParent === null));
    q(`.snip[data-card="${a.id}"] .snip-view mark`).click(); await wait();
    const ta = q(`.snip[data-card="${a.id}"] .snip-text`);
    check("sift: click to edit", document.activeElement === ta && ta.offsetHeight > 10, ta.offsetHeight);
    type(ta, "Alpha grace one, edited."); await wait();
    check("sift: edit while sifting saves", a.text === "Alpha grace one, edited.");
    type(ms, "graceful"); await wait();
    check("sift: new search resets edit mode", qa(".snip.sifting").length === 1 && qa(".snip:not(.nomatch)").length === 1);
    type(ms, ""); await wait();
    check("sift cleared (Mise)", !qa(".snip.sifting, .snip.nomatch").length && qa(".snip-text").every(t => t.offsetHeight > 10));

    // Delete: × top right of row 1, then "Delete? Yes / No". No, Escape or clicking elsewhere keeps the snippet.
    const gRow = q(`.snip[data-card="${g.id}"] .head-row`);
    check("delete ×: top right of row 1", gRow.lastElementChild?.dataset.act === "ask-delete"
      && Math.abs(gRow.lastElementChild.getBoundingClientRect().right - gRow.getBoundingClientRect().right) < 2);
    q(`.snip[data-card="${g.id}"] [data-act="ask-delete"]`).click(); await wait();
    check("delete asks first", cards().length === 3 && !!q(`.snip[data-card="${g.id}"] .del-confirm`) && document.activeElement?.dataset.act === "cancel-delete");
    q(`.snip[data-card="${g.id}"] [data-act="cancel-delete"]`).click(); await wait();
    check("delete: No keeps it", cards().length === 3 && !q(".del-confirm") && !!q(`.snip[data-card="${g.id}"] [data-act="ask-delete"]`));
    q(`.snip[data-card="${g.id}"] [data-act="ask-delete"]`).click(); await wait();
    q("#sift").click(); await wait();
    check("delete: clicking elsewhere cancels", cards().length === 3 && !q(".del-confirm"));
    q(`.snip[data-card="${g.id}"] [data-act="ask-delete"]`).click(); await wait();
    key(document.body, "Escape"); await wait();
    check("delete: Escape cancels", cards().length === 3 && !q(".del-confirm"));
    q(`.snip[data-card="${a.id}"] [data-act="ask-delete"]`).click(); await wait();
    q(`.snip[data-card="${g.id}"] [data-act="ask-delete"]`).click(); await wait();
    check("delete: only one question open at a time", qa(".del-confirm").length === 1 && !!q(`.snip[data-card="${g.id}"] .del-confirm`));
    q(`.snip[data-card="${g.id}"] [data-act="delete-card"]`).click(); await wait();
    check("delete snippet", cards().length === 2);
    q("#toast-undo").click(); await wait(); refresh();
    check("undo delete", cards().length === 3 && a && b && g);

    // ---------- Scatterboard ----------
    await go(`#/p/${p.id}/board`);
    check("board shows notes", qa(".note").length === 3, qa(".note").length);
    // Design: even padding all round, header controls one height, equal space either side of the divider.
    for (const sel of [".note", ".snip"]) {
      if (sel === ".snip") await go(`#/p/${p.id}/mise`);
      const el = q(sel), cs = getComputedStyle(el), head = el.querySelector(".card-head"), hs = getComputedStyle(head);
      const pads = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
      check(`design: even padding (${sel})`, new Set(pads).size === 1, pads.join(" "));
      const hts = [...head.querySelectorAll(".tag-add, .tag-chip, .sizes, .del-x, .mini, .cloud-btn")].map(x => Math.round(x.getBoundingClientRect().height));
      check(`design: header controls same height (${sel})`, hts.length && hts.every(h => h === 24), hts.join(","));
      check(`design: equal space around divider (${sel})`, hs.paddingBottom === hs.marginBottom, `${hs.paddingBottom} / ${hs.marginBottom}`);
      if (sel === ".snip") await go(`#/p/${p.id}/board`);
    }
    const rows = qa(".note .card-head")[0].querySelectorAll(".head-row");
    check("note header: grip first, top left", rows[0].firstElementChild?.classList.contains("grip"));
    check("note header: controls flush left", !qa(".note .head-row .spacer, .snip .head-row .spacer").length
      && Math.abs(rows[1].firstElementChild.getBoundingClientRect().left - rows[0].getBoundingClientRect().left) < 2);
    const n = q(`.note[data-card="${a.id}"]`), r = n.getBoundingClientRect(), x0 = a.x, y0 = a.y;
    ptr(n, "pointerdown", r.x + 20, r.bottom - 10); ptr(window, "pointermove", r.x + 120, r.bottom + 40); ptr(window, "pointerup", r.x + 120, r.bottom + 40);
    const g24 = v => Math.round(v / 24) * 24;
    check("drag note (snaps to 24px grid)", a.x === g24(x0 + 100 / ui.zoom) && a.y === g24(y0 + 50 / ui.zoom) && a.x % 24 === 0 && a.y % 24 === 0, `${x0},${y0} → ${a.x},${a.y}`);
    check("new notes start on the grid", [b, g].every(c => c.x % 24 === 0 && c.y % 24 === 0), [b, g].map(c => `${c.x},${c.y}`).join(" "));
    const dragged = [a.x, a.y];
    q('[data-act="tidy"]').click(); await wait(); refresh();
    check("tidy", a.x !== dragged[0] || a.y !== dragged[1]);
    const rects = qa(".note").map(n => ({ x: parseInt(n.style.left), y: parseInt(n.style.top), w: n.offsetWidth, h: n.offsetHeight }));
    const overlap = (r, s) => r.x < s.x + s.w && s.x < r.x + r.w && r.y < s.y + s.h && s.y < r.y + r.h;
    check("tidy: no overlaps, on the grid", rects.every((r, i) => rects.every((s, j) => i === j || !overlap(r, s))) && rects.every(r => r.x % 24 === 0 && r.y % 24 === 0), JSON.stringify(rects.map(r => [r.x, r.y])));

    // Packing on made-up notes of mixed sizes and heights.
    const fake = [["XL", 120], ["S", 300], ["S", 96], ["M", 144], ["S", 96], ["L", 200], ["S", 96], ["M", 72]].map(([size, h], i) => ({ id: "f" + i, size, w: null, fh: h }));
    packNotes(fake, 1200, c => c.fh);
    const fr = fake.map(c => ({ x: c.x, y: c.y, w: cardW(c), h: Math.ceil(c.fh / 24) * 24 }));
    const noOverlap = fr.every((r, i) => fr.every((s, j) => i === j || !overlap({ ...r, w: r.w + 23, h: r.h + 23 }, s)));
    const tallest = Math.max(...fr.map(r => r.y + r.h)) - 48;
    let rx = 48, ry = 48, rh = 0; for (const r of fr) { if (rx > 48 && rx + r.w > 48 + 1200) { rx = 48; ry += rh + 24; rh = 0; } rx += r.w + 24; rh = Math.max(rh, r.h); }
    const rowsHeight = ry + rh - 48;
    check("tidy packing: no overlaps and at least 24px apart", noOverlap, JSON.stringify(fr.map(r => [r.x, r.y, r.w, r.h])));
    check("tidy packing: everything on the grid, inside the width", fr.every(r => r.x % 24 === 0 && r.y % 24 === 0 && r.x >= 48 && r.x + r.w <= 48 + 1200));
    check("tidy packing: tighter than plain rows", tallest < rowsHeight, `${tallest}px vs ${rowsHeight}px`);
    q("#toast-undo").click(); await wait(); refresh();
    check("undo tidy", a.x === dragged[0] && a.y === dragged[1]);
    q(`.note[data-card="${b.id}"] [data-act="size"][data-size="XL"]`).click();
    check("board resize note", q(`.note[data-card="${b.id}"]`).style.width === "600px");
    // Corner resize: snaps to 24px, matches presets, height only fixed when dragged up/down.
    const resize = async (c, dx, dy) => {
      const hd = q(`.note[data-card="${c.id}"] .resize-handle`), hr = hd.getBoundingClientRect();
      ptr(hd, "pointerdown", hr.x + 8, hr.y + 8); ptr(window, "pointermove", hr.x + 8 + dx, hr.y + 8 + dy); ptr(window, "pointerup", hr.x + 8 + dx, hr.y + 8 + dy); await wait();
      refresh();
    };
    const wA = cardW(a);
    await resize(a, 50 * ui.zoom, 0);
    check("resize: width snaps to grid", a.w === Math.round((wA + 50) / 24) * 24 && a.w % 24 === 0 && !a.h, `w ${a.w}, h ${a.h}`);
    check("resize: custom width keeps nearest size for phones", a.size === (a.w - 360 < 480 - a.w ? "M" : "L"));
    check("resize: no preset lit for a custom width", !q(`.note[data-card="${a.id}"] .size-btn.on`));
    await resize(a, (480 - a.w) * ui.zoom, 0);
    check("resize: landing on a preset width uses the preset", a.size === "L" && a.w === null && q(`.note[data-card="${a.id}"] .size-btn.on`)?.textContent === "L");
    await resize(a, 0, 100 * ui.zoom);
    const na = q(`.note[data-card="${a.id}"]`);
    check("resize: drag down fixes the height", a.h % 24 === 0 && a.h > 0 && na.classList.contains("fixed-h") && Math.round(na.getBoundingClientRect().height / ui.zoom) === a.h, `h ${a.h}`);
    check("resize: saved", JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === p.id).cards.find(c => c.id === a.id).h === a.h);
    q(`.note[data-card="${a.id}"] .resize-handle`).dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await wait(); refresh();
    check("resize: double-click corner fits height to text", a.h === null && !q(`.note[data-card="${a.id}"]`).classList.contains("fixed-h"));
    await resize(a, 30 * ui.zoom, 0);
    q(`.note[data-card="${a.id}"] [data-act="size"][data-size="S"]`).click(); await wait();
    check("resize: preset button clears a custom width", a.size === "S" && a.w === null && q(`.note[data-card="${a.id}"]`).style.width === "240px");

    // Resize all: every note, or only the notes left visible by Sift / tag filter. Undo puts sizes back.
    const sizesNow = () => p.cards.map(c => `${c.size}${c.w ? ":" + c.w : ""}${c.h ? "h" + c.h : ""}`).join(" ");
    q('[data-act="resize-menu"]').click(); await wait();
    check("resize all: menu opens", !q("#resize-menu").hidden && q("#resize-title").textContent === "Set all 3 notes to", q("#resize-title").textContent);
    key(document.body, "Escape"); await wait();
    check("resize all: Escape closes menu", q("#resize-menu").hidden);
    const before3 = sizesNow();
    q('[data-act="resize-menu"]').click(); await wait();
    q('#resize-menu [data-size="L"]').click(); await wait(); refresh();
    check("resize all: all notes set to L", p.cards.every(c => c.size === "L" && !c.w) && qa(".note").every(n => n.style.width === "480px"), sizesNow());
    q("#toast-undo").click(); await wait(); refresh();
    check("resize all: Undo", sizesNow() === before3, sizesNow());
    type(q("#sift"), "faith"); await wait();
    q('[data-act="resize-menu"]').click(); await wait();
    check("resize all: menu says shown notes when filtered", q("#resize-title").textContent === "Set the 1 shown note to", q("#resize-title").textContent);
    q('#resize-menu [data-size="XL"]').click(); await wait(); refresh();
    const exp = before3.split(" "); exp[p.cards.indexOf(g)] = "XL";
    check("resize all: only shown notes change", sizesNow() === exp.join(" "), `${before3} → ${sizesNow()}`);
    q("#toast-undo").click(); await wait(); refresh();
    type(q("#sift"), ""); await wait();
    await resize(a, 0, 80 * ui.zoom);
    q('[data-act="resize-menu"]').click(); await wait();
    q('#resize-menu [data-size="fit"]').click(); await wait(); refresh();
    check("resize all: fit height to text", p.cards.every(c => !c.h) && !q(".note.fixed-h"));
    q('[data-act="resize-menu"]').click(); await wait();
    q("#sift").click(); await wait();
    check("resize all: clicking elsewhere closes menu", q("#resize-menu").hidden);

    // Word cloud panel: opens and closes (remembered), click a word to find it, updates when notes change.
    // The cloud only shows words used more than once, so repeat a few in the test notes.
    a.text += " alpha"; b.text += " beta"; g.text += " faith gamma"; touch(p); render(); await wait();
    if (S.prefs.cloudOpen) q('[data-act="cloud-toggle"]').click();
    check("cloud panel: closed by default", !q("#cloud-panel").classList.contains("open") && q("#cloud-panel").hasAttribute("inert"));
    q('[data-act="cloud-toggle"]').click(); await wait(350);
    check("cloud panel: opens, and that's remembered", q("#cloud-panel").classList.contains("open") && JSON.parse(localStorage["unmuddle-v1"]).prefs.cloudOpen === true && q('[data-act="cloud-toggle"]').classList.contains("on"));
    // Cloud panel and its button sit on a surface a little lighter than the page, in every style.
    const lighter = [];
    for (const st of ["", ...STYLES.map(s => s.id)]) {
      S.prefs.style = st; applyTheme(); await wait(10);
      const page = lum(getComputedStyle(document.body).backgroundColor), card = getComputedStyle(q(".cloud-card")).backgroundColor, btn = getComputedStyle(q('[data-act="cloud-toggle"]')).backgroundColor;
      if (!(lum(card) > page) || card !== btn) lighter.push(`${st || "plain"}: page ${Math.round(page)}, cloud ${Math.round(lum(card))}, button ${btn === card ? "same" : btn}`);
    }
    S.prefs.style = styleBefore; applyTheme();
    check("cloud: panel and button lighter than the page, in every style", !lighter.length, lighter.join("; ") || `${STYLES.length + 1} looks`);
    check("cloud panel: content laid out and usable", q("#cloud-panel .cloud-card").offsetHeight > 60 && !q("#cloud-panel").hasAttribute("inert"), q("#cloud-panel .cloud-card").offsetHeight);
    const cw = k => qa(".cloud-word").find(x => x.dataset.word.toLowerCase() === k);
    check("cloud panel: shows the words", !!cw("grace") && !!cw("faith") && !cw("the"), qa(".cloud-word").map(x => x.textContent).join(" "));
    cw("grace").click(); await wait();
    check("cloud word: click finds it on the board", q("#sift").value === "grace" && ui.wholeWord && qa(".note.match").length === 2 && !!q(".note.current") && cw("grace").classList.contains("on"), q("#sift-nav").textContent);
    cw("grace").click(); await wait();
    check("cloud word: click again clears", q("#sift").value === "" && !q(".note.match") && !cw("grace").classList.contains("on"));
    ui.wholeWord = false; render(); await wait();
    q(`.note[data-card="${b.id}"] [data-act="edit-note"]`).click(); await wait();
    const be = q(".note-edit"); type(be, be.value + " zebra zebra"); be.dispatchEvent(new FocusEvent("blur")); await wait(); // (.blur() does nothing in a background tab)
    check("cloud panel: updates when a note changes", !!cw("zebra") && cw("zebra").title.startsWith("zebra: 2 times in 1 note"), cw("zebra")?.title);

    // Cloud above or in a right-hand sidebar (PC). In the sidebar, cloud and board scroll on their own.
    check("cloud place: above by default, with a switch", !q(".board-area #cloud-panel") && !!q('[data-act="cloud-place"][data-place="right"]') && q('[data-act="cloud-place"][data-place="top"]').classList.contains("on"));
    q('[data-act="cloud-place"][data-place="right"]').click(); await wait(350);
    const area = q(".board-area"), bw = q("#board-wrap"), side = q("#cloud-panel");
    check("cloud side: sidebar to the right of the board, remembered", area.lastElementChild === side && side.classList.contains("side") && JSON.parse(localStorage["unmuddle-v1"]).prefs.cloudSide === "right");
    check("cloud side: board narrows to make room", Math.abs(bw.offsetWidth + side.offsetWidth - area.clientWidth) <= 2 && side.offsetWidth === 360, `board ${bw.offsetWidth} + cloud ${side.offsetWidth} vs ${area.clientWidth}`);
    check("cloud side: same height as the board", Math.abs(side.offsetHeight - bw.offsetHeight) <= 1, `${side.offsetHeight} / ${bw.offsetHeight}`);
    // Options sit at the bottom of the sidebar; opening them grows them upward, fully readable, and the words area shrinks.
    if (q(".cloud-options").open) { q(".cloud-options summary").click(); await wait(); }
    const rect = el => el.getBoundingClientRect(), panelR = () => rect(q("#cloud-panel")), optR = () => rect(q("#cloud-panel .cloud-options"));
    const words0 = q("#cloud-panel .cloud").clientHeight, optTop0 = optR().top;
    window.scrollTo(0, 0); await wait();
    check("board fills the screen exactly (the page doesn't scroll)", Math.abs(rect(q(".board-area")).bottom - innerHeight) <= 1 && document.documentElement.scrollHeight <= innerHeight + 1, `board bottom ${Math.round(rect(q(".board-area")).bottom)}, screen ${innerHeight}, page ${document.documentElement.scrollHeight}`);
    check("cloud side: Options pinned to the bottom", Math.abs(optR().bottom - panelR().bottom) <= 1, `options bottom ${Math.round(optR().bottom)}, sidebar bottom ${Math.round(panelR().bottom)}`);
    q(".cloud-options summary").click(); await wait();
    const op = q("#cloud-panel .cloud-options"), inner = q("#cloud-panel .cloud-inner");
    check("cloud side: Options open upward, still at the bottom", optR().top < optTop0 - 40 && Math.abs(optR().bottom - panelR().bottom) <= 1, `top ${Math.round(optTop0)} → ${Math.round(optR().top)}`);
    check("cloud side: open Options readable without scrolling", op.scrollHeight <= op.clientHeight + 1 && inner.scrollHeight <= inner.clientHeight + 1 && optR().top >= panelR().top, `options ${op.scrollHeight}/${op.clientHeight}, sidebar ${inner.scrollHeight}/${inner.clientHeight}`);
    check("cloud side: words area shrinks to make room", q("#cloud-panel .cloud").clientHeight < words0, `${words0} → ${q("#cloud-panel .cloud").clientHeight}`);
    q(".cloud-options summary").click(); await wait();

    const tall = document.createElement("style"); tall.textContent = ".cloud-panel.side .cloud::after{content:'';flex-basis:100%;height:3000px}"; document.head.append(tall); // test only: lots of words
    await wait();
    const ci = () => q("#cloud-panel .cloud"), pageY0 = scrollY; // in the sidebar only the words area scrolls
    bw.scrollTop = 120; ci().scrollTop = 0; await wait();
    ci().scrollTop = 400; await wait();
    check("cloud side: scrolling the cloud doesn't move the board or page", bw.scrollTop === 120 && ci().scrollTop === 400 && scrollY === pageY0, `board ${bw.scrollTop}, cloud ${ci().scrollTop}, page ${scrollY}`);
    bw.scrollTop = 300; await wait();
    check("cloud side: scrolling the board doesn't move the cloud", ci().scrollTop === 400 && bw.scrollTop === 300);
    check("cloud side: scroll doesn't spill over at the ends", getComputedStyle(ci()).overscrollBehaviorY === "contain" && getComputedStyle(bw).overscrollBehaviorY === "contain");
    check("cloud side: header and Options stay put while words scroll", Math.abs(optR().bottom - panelR().bottom) <= 1 && rect(q("#cloud-panel .cloud-head")).top >= panelR().top - 1 && q("#cloud-panel .cloud-inner").scrollTop === 0);
    cw("faith").click(); await wait();
    check("cloud side: clicking a word keeps the cloud's scroll", ci().scrollTop === 400 && q("#sift").value === "faith", `cloud ${ci().scrollTop}`);
    // With Options open the selected-word bar collapses to one line; details stay in its tooltip.
    const bar = () => q("#cloud-panel .cloud-selected"), shown = el => !!el && el.offsetParent !== null;
    const fullH = bar().offsetHeight;
    check("compact bar: full details while Options are closed", shown(bar().querySelector(".sel-times")) && !shown(bar().querySelector(".sel-short")));
    q(".cloud-options summary").click(); await wait();
    check("compact bar: one line while Options are open", !shown(bar().querySelector(".sel-times")) && shown(bar().querySelector(".sel-short")) && bar().offsetHeight <= 40 && bar().offsetHeight < fullH && /times in/.test(bar().title), `${fullH}px → ${bar().offsetHeight}px · "${bar().querySelector(".sel-short").textContent}"`);
    q(".cloud-options summary").click(); await wait();
    check("compact bar: back to full when Options close", shown(bar().querySelector(".sel-times")) && bar().offsetHeight === fullH);
    cw("faith").click(); await wait();
    check("cloud word: clearing puts Whole word back how it was", ui.wholeWord === false && !q('[data-act="whole-word"]').classList.contains("on"));
    tall.remove();
    q('[data-act="cloud-place"][data-place="top"]').click(); await wait(350);
    check("cloud place: back above the board", !q(".board-area #cloud-panel") && !q("#cloud-panel").classList.contains("side") && S.prefs.cloudSide === "top");

    // ☁ on each note: on by default; turning it off leaves the note's words out.
    check("note ☁: on by default", qa(".note .cloud-btn").length === 3 && qa(".note .cloud-btn").every(x => x.classList.contains("on") && x.getAttribute("aria-pressed") === "true"));
    q(`.note[data-card="${b.id}"] .cloud-btn`).click(); await wait(); refresh();
    check("note ☁: turn off leaves its words out", b.cloud === false && !cw("zebra") && /from 2 of 3 notes/.test(q("#cloud-summary").textContent) && q(`.note[data-card="${b.id}"] .cloud-btn`).classList.contains("off"), q("#cloud-summary").textContent);
    check("note ☁: saved", JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === p.id).cards.find(c => c.id === b.id).cloud === false);
    q(`.note[data-card="${b.id}"] .cloud-btn`).click(); await wait(); refresh();
    check("note ☁: turn back on", b.cloud === true && !!cw("zebra"));
    await go(`#/p/${p.id}/mise`);
    q(`.snip[data-card="${a.id}"] .cloud-btn`).click(); await wait(); refresh();
    check("note ☁: also on Mise snippets", a.cloud === false && q(`.snip[data-card="${a.id}"] .cloud-btn`).classList.contains("off"));
    q(`.snip[data-card="${a.id}"] .cloud-btn`).click(); await wait(); refresh();
    await go(`#/p/${p.id}/board`);

    // Tags in the cloud (Options): a tag turned off leaves its notes out, and wins over the note's own ☁.
    if (!q(".cloud-options").open) q(".cloud-options summary").click();
    await wait();
    check("cloud options: open", q(".cloud-options").open && qa('[data-act="cloud-tag"]').length === 2, qa('[data-act="cloud-tag"]').map(x => x.textContent).join(","));
    q('[data-act="cloud-tag"][data-tag="grace"]').click(); await wait(); refresh();
    check("cloud tag off: its notes are left out", p.cloudOffTags.includes("grace") && /from 1 of 3 notes/.test(q("#cloud-summary").textContent) && !cw("alpha") && !!cw("beta"), q("#cloud-summary").textContent);
    check("cloud tag off: options stay open after the change", q(".cloud-options").open);
    check("cloud tag off: tag struck through on its notes", qa(`.note[data-card="${a.id}"] .tag-chip.cloud-off`).length === 1 && !q(`.note[data-card="${b.id}"] .tag-chip.cloud-off`));
    const aBtn = () => q(`.note[data-card="${a.id}"] .cloud-btn`);
    check("cloud tag off: note ☁ shows it's off because of the tag", aBtn().classList.contains("by-tag") && /tag “Grace”/.test(aBtn().title) && a.cloud === true, aBtn().title);
    aBtn().click(); await wait(); refresh();
    check("cloud tag off: the tag wins (note click explains, changes nothing)", a.cloud === true && /Left out because the tag “Grace” is off/.test(q("#toast").textContent) && inCloud(p, a) === false);
    q('[data-act="cloud-tag"][data-tag="grace"]').click(); await wait(); refresh();
    check("cloud tag back on", !p.cloudOffTags.length && /from 3 of 3 notes/.test(q("#cloud-summary").textContent) && aBtn().classList.contains("on"));

    // Ignore words.
    const ig = q("#cloud-ignore"); ig.value = "faith, Zebra"; key(ig, "Enter"); await wait();
    check("cloud ignore: words added and hidden", p.cloudIgnore.join() === "faith,zebra" && !cw("faith") && !cw("zebra") && qa('[data-act="cloud-unignore"]').length === 2);
    check("cloud ignore: focus stays in the box for the next word", document.activeElement?.id === "cloud-ignore" || !document.hasFocus());
    q('[data-act="cloud-unignore"][data-word="faith"]').click(); await wait();
    check("cloud ignore: remove brings the word back", !!cw("faith") && p.cloudIgnore.join() === "zebra");
    check("cloud settings saved with the project", JSON.stringify(JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === p.id).cloudIgnore) === '["zebra"]');

    // Board delete: × top right, asks first; dragging from the question doesn't delete.
    const bRow = q(`.note[data-card="${b.id}"] .top-row`);
    check("board delete ×: top right of row 1", bRow.lastElementChild?.dataset.act === "ask-delete"
      && Math.abs(bRow.lastElementChild.getBoundingClientRect().right - bRow.getBoundingClientRect().right) < 2);
    q(`.note[data-card="${b.id}"] [data-act="ask-delete"]`).click(); await wait();
    q(`.note[data-card="${b.id}"] [data-act="cancel-delete"]`).click(); await wait();
    check("board delete: No keeps it", p.cards.length === 3 && qa(".note").length === 3);

    // Sift on the board: glow on matching notes, matched words highlighted.
    const sift = q("#sift");
    type(sift, "grace"); await wait();
    check("sift: glow on matches (board)", qa(".note.match").length === 3, qa(".note.match").length);
    check("sift: words highlighted (board)", qa(".note-text mark").length === 3, qa(".note-text mark").map(m => m.textContent).join("|"));
    check("sift: match count", /3 matches in 3 notes/.test(q("#sift-nav").textContent), q("#sift-nav").textContent);
    // Jump between matches: reading order on the board (top-left first), Enter = next, Shift+Enter = previous, wraps round.
    const order = qa(".note.match").map(el => S.projects.find(x => x.id === p.id).cards.find(c => c.id === el.dataset.card))
      .sort((m, n) => Math.floor(m.y / 120) - Math.floor(n.y / 120) || m.x - n.x).map(c => c.id);
    q('[data-act="sift-next"]').click(); await wait();
    check("sift: next goes to first match", q(".note.current")?.dataset.card === order[0] && /1 of 3/.test(q("#sift-nav").textContent), q("#sift-nav").textContent);
    key(sift, "Enter"); await wait();
    check("sift: Enter = next", q(".note.current")?.dataset.card === order[1]);
    key(sift, "Enter", { shiftKey: true }); key(sift, "Enter", { shiftKey: true }); await wait();
    check("sift: Shift+Enter = previous, wraps round", q(".note.current")?.dataset.card === order[2] && qa(".note.current").length === 1);
    type(sift, "grace"); await wait();
    check("sift: new search clears current", !q(".note.current"));
    type(sift, "zzzz"); await wait();
    check("sift: no matches message", /No matches/.test(q("#sift-nav").textContent));
    type(sift, "FAITH"); await wait();
    check("sift: ignores capitals", qa(".note.match").length === 1 && qa(".note.nomatch").length === 2);
    check("sift: highlight keeps original text", q(".note-text mark")?.textContent === "faith");
    // Whole word: "grace" no longer matches "graceful".
    type(sift, "grace"); await wait();
    q('[data-act="whole-word"]').click(); await wait();
    check("sift: whole word on", qa(".note.match").length === 2 && qa(".note-text mark").length === 2 && !qa(`.note[data-card="${b.id}"] mark`).length, q("#sift-nav").textContent);
    q('[data-act="whole-word"]').click(); await wait();
    check("sift: whole word off", qa(".note.match").length === 3 && !q('[data-act="whole-word"]').classList.contains("on"));
    type(sift, "three, grace"); await wait();
    check("sift: phrase with punctuation", qa(".note.match").length === 1);
    type(sift, "(["); await wait();
    check("sift: odd characters don't break", qa(".note.match").length === 0 && qa(".note.nomatch").length === 3);
    type(sift, ""); await wait();
    check("sift cleared (board)", !qa(".note.match, .note.nomatch, .note-text mark").length && !q("#sift-nav").textContent);

    // ---------- Unmuddle ----------
    await go(`#/p/${p.id}/unmuddle`);
    q('[data-act="place-shown"]').click(); await wait();
    check("add all to draft", p.draft.length === 3);
    q('[data-act="add-heading"]').click(); await wait();
    const h = q(".heading-input"); type(h, "Section");
    const hd = p.draft[p.draft.length - 1];
    q(`[data-act="up"][data-did="${hd.id}"]`).click(); await wait();
    check("move heading up", p.draft[2].id === hd.id);
    const last = qa(".d-item").pop(), lastId = last.dataset.did, lh = last.querySelector(".handle"), hr = lh.getBoundingClientRect(), top = q(".d-item").getBoundingClientRect().top;
    ptr(lh, "pointerdown", hr.x + 2, hr.y + 2); ptr(window, "pointermove", hr.x + 2, top + 2); ptr(window, "pointerup", hr.x + 2, top + 2); await wait();
    check("drag reorder draft", p.draft[0].id === lastId, `moved ${lastId}; order ${p.draft.map(d => d.id).join(",")}; handle y ${Math.round(hr.y)}, top ${Math.round(top)}`);
    q('[data-act="read-on"]').click(); await wait();
    check("read view", q(".read h1")?.textContent === "__smoke__" && q(".read h2")?.textContent === "Section");
    q('[data-act="read-off"]').click(); await wait();
    const md = Exporter.toMarkdown(draftTitle(p), draftItems(p));
    check("markdown export", md.startsWith("# __smoke__") && md.includes("## Section"));
    const docx = new Uint8Array(await Exporter.toDocx(draftTitle(p), draftItems(p)).arrayBuffer());
    check("word export", docx[0] === 0x50 && docx[1] === 0x4b && docx.length > 2000, docx.length);
    q('[data-act="um-tag-toggle"]').click(); await wait();
    check("unmuddle tag filter off is saved", JSON.parse(localStorage["unmuddle-v1"]).prefs.umTagFilter === !prefBefore);
    q('[data-act="um-tag-toggle"]').click(); await wait();

    // ---------- Smart number spacing in Mise ----------
    await go(`#/p/${p.id}/mise`);
    const cbs = q("#mise-split"); if (cbs.checked) cbs.click();
    const RAW = "1In the beginning 2God created, 5km away on the 3rd day.";
    q("#mise-input").value = RAW;
    q('[data-act="mise-add"]').click(); await wait();
    const ns = p.cards.find(c => c.text.startsWith("1"));
    check("number spacing on Add", ns?.text === "1 In the beginning 2 God created, 5km away on the 3rd day.", ns?.text);
    check("number spacing toast", /space after 2 numbers/.test(q("#toast").textContent), q("#toast").textContent);
    q("#toast-undo").click(); await wait();
    check("number spacing Undo", p.cards.find(c => c.id === ns.id)?.text === RAW);
    check("Undo text isn't stored in saved data", !localStorage["unmuddle-v1"].includes("_original"));

    // Paste: fixed as it's pasted, at the cursor, and Undo swaps the original back.
    const paste = (el, text) => { const dt = new DataTransfer(); dt.setData("text/plain", text); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); };
    const mi = q("#mise-input"); mi.value = "Intro: "; mi.focus(); mi.setSelectionRange(7, 7);
    paste(mi, "4I always 5For you, 2ltr"); await wait();
    check("number spacing on paste", mi.value === "Intro: 4 I always 5 For you, 2ltr", mi.value);
    check("paste toast", /Pasted · added a space after 2 numbers/.test(q("#toast").textContent));
    q("#toast-undo").click(); await wait();
    check("paste Undo", mi.value === "Intro: 4I always 5For you, 2ltr", mi.value);
    mi.value = "";
    paste(mi, "No numbers here 5km"); await wait();
    check("paste without changes is left to the browser", mi.value === "", "(the app didn't step in)");
    const et = q(`.snip[data-card="${ns.id}"] .snip-text`); et.focus(); et.setSelectionRange(et.value.length, et.value.length);
    paste(et, " 6And so"); await wait();
    check("number spacing on paste into a snippet", p.cards.find(c => c.id === ns.id).text.endsWith(" 6 And so"), p.cards.find(c => c.id === ns.id).text);

    // Switch off: nothing is changed, and the choice is saved.
    const sw = q("#num-space");
    check("spacing switch on by default", sw.checked === S.prefs.numberSpacing);
    if (sw.checked) sw.click();
    check("spacing switch off is saved", JSON.parse(localStorage["unmuddle-v1"]).prefs.numberSpacing === false);
    mi.value = ""; mi.focus();
    paste(mi, "7Now 8then"); await wait();
    check("switch off: paste left alone", !mi.value.includes("7 Now"), mi.value || "(browser paste)");
    mi.value = "7Now 8then"; q('[data-act="mise-add"]').click(); await wait();
    check("switch off: Add left alone", p.cards.some(c => c.text === "7Now 8then"));
    q("#num-space").click();
    check("spacing switch back on", JSON.parse(localStorage["unmuddle-v1"]).prefs.numberSpacing === true);

    // Board note: paste while editing.
    await go(`#/p/${p.id}/board`);
    q(`.note[data-card="${ns.id}"] [data-act="edit-note"]`).click(); await wait();
    const ne = q(".note-edit"); ne.setSelectionRange(ne.value.length, ne.value.length);
    paste(ne, " 9Lastly"); ne.dispatchEvent(new FocusEvent("blur")); await wait();
    check("number spacing on paste into a board note", p.cards.find(c => c.id === ns.id).text.endsWith(" 9 Lastly"));

    // ---------- Word cloud: selected word, Hide from cloud, Greek/Hebrew meanings ----------
    const gp = cleanProject({ id: "smoke-gh", name: "__smoke__", cards: [
      { id: "sg1", text: "ἀγάπη ἀγάπη ἀγάπη θεοῦ θεοῦ χάριτι χάριτι faith faith", x: 48, y: 48 },
      { id: "sg2", text: "בְּרֵאשִׁית בְּרֵאשִׁית בָּרָא אֱלֹהִים אֱלֹהִים faith", x: 432, y: 48 },
      { id: "sg3", text: "θεός θεόν εἴτε εἴτε αὐτοῦ αὐτῷ God God's הָאָרֶץ וְהָאָרֶץ אֶרֶץ", x: 816, y: 48 },
    ] });
    S.projects.push(gp);
    const cloudWas = S.prefs.cloudOpen; S.prefs.cloudOpen = true;
    await go(`#/p/${gp.id}/board`);
    for (let i = 0; i < 60 && !(LEX.greek && LEX.hebrew); i++) await wait(50); // the lists load on first use
    await wait(60);
    const gw = k => qa(".cloud-word").find(x => foldWord(x.dataset.word) === foldWord(k)); // by the label shown
    check("meanings: Greek and Hebrew lists load when needed", !!LEX.greek && !!LEX.hebrew);
    check("meanings: hover shows English (Greek)", /θεός \(theos\) “God”/.test(gw("θεός")?.title) && /“love”/.test(gw("ἀγάπη")?.title) && gw("ἀγάπη").classList.contains("has-gloss"), gw("θεός")?.title);
    check("meanings: hover shows English (Hebrew, with prefix)", /“first: beginning”/.test(gw("רֵאשִׁית")?.title) && /“God”/.test(gw("אֱלֹהִים")?.title) && gw("אֱלֹהִים").getAttribute("dir") === "rtl", gw("רֵאשִׁית")?.title);

    // Grouping: every spelling counts under its dictionary word; function words skipped by dictionary word.
    check("grouping: θεοῦ ×2, θεός, θεόν → one θεός entry of 4", /4 times in 2 notes: θεοῦ ×2, θεός, θεόν/.test(gw("θεός")?.title) && !gw("θεοῦ") && !gw("θεόν"), gw("θεός")?.title);
    check("grouping: Hebrew prefixes don't split a word (הָאָרֶץ, וְהָאָרֶץ, אֶרֶץ)", /3 times in 1 note/.test(gw("אֶרֶץ")?.title) && !gw("הָאָרֶץ") && !gw("וְהָאָרֶץ"), gw("אֶרֶץ")?.title);
    check("grouping: εἴτε and forms of αὐτός skipped", !gw("εἴτε") && !gw("αὐτός") && !gw("αὐτοῦ"));
    check("grouping: English God stays separate by default", /2 times in 1 note/.test(gw("God")?.title) && !gw("God").classList.contains("has-gloss"));
    gw("θεός").click(); await wait();
    check("grouping: clicking finds every spelling", qa(".note-text mark:not(.alt)").length === 4 && qa(".note.match").length === 2 && /θεοῦ ×2, θεός, θεόν/.test(q(".cloud-selected .sel-forms")?.textContent) && gw("θεός").classList.contains("on"), `${qa(".note-text mark:not(.alt)").length} marks; ${q(".cloud-selected")?.textContent.replace(/\s+/g, " ")}`);
    // Translation partners in the same note get an outline (not a fill), and don't count as matches.
    const altIn = id => qa(`.note[data-card="${id}"] .note-text mark.alt`).map(x => x.textContent.normalize("NFC"));
    check("partners: English 'God' outlined in the note that has θεός", altIn("sg3").join() === "God,God" && !altIn("sg1").length && /2 matches|4 matches/.test(q("#sift-nav").textContent) && /God/.test(q(".cloud-selected .sel-alt")?.textContent), `${altIn("sg3")} · ${q("#sift-nav").textContent}`);
    check("partners: outline is a border, not a fill", getComputedStyle(q("mark.alt")).backgroundColor === "rgba(0, 0, 0, 0)" && /inset/.test(getComputedStyle(q("mark.alt")).boxShadow));
    gw("θεός").click(); await wait();
    check("grouping: click again clears", q("#sift").value === "" && !qa(".note-text mark").length && !ui.siftGroup);
    gw("God").click(); await wait();
    check("partners: selecting English 'God' outlines θεός forms in that note", altIn("sg3").join() === "θεός,θεόν" && !altIn("sg1").length && !altIn("sg2").length, `${altIn("sg3")} | ${altIn("sg1")} | ${altIn("sg2")}`);
    gw("God").click(); await wait();

    // Option: show only words used 3+ or 4+ times (default 2+), saved with the project.
    if (!q(".cloud-options").open) { q(".cloud-options summary").click(); await wait(); }
    check("cloud min: 2+ by default", gp.cloudMin === 2 && q('[data-act="cloud-min"][data-min="2"]').classList.contains("on") && !!gw("God") && !!gw("faith"));
    q('[data-act="cloud-min"][data-min="3"]').click(); await wait();
    check("cloud min: 3+ hides words used twice", !gw("God") && !gw("χάρις") && !!gw("faith") && !!gw("θεός") && /used 3 or more times/.test(q("#cloud-summary").textContent), qa(".cloud-word").map(x => x.dataset.word).join(" "));
    q('[data-act="cloud-min"][data-min="4"]').click(); await wait();
    check("cloud min: 4+ hides words used 2 or 3 times", !gw("faith") && !gw("ἀγάπη") && !!gw("θεός") && JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === gp.id).cloudMin === 4, qa(".cloud-word").map(x => x.dataset.word).join(" "));
    q('[data-act="cloud-min"][data-min="2"]').click(); await wait();
    check("cloud min: back to 2+", gp.cloudMin === 2 && !!gw("God") && /used more than once/.test(q("#cloud-summary").textContent));

    // Option: group by meaning across languages (saved with the project).
    if (!q(".cloud-options").open) { q(".cloud-options summary").click(); await wait(); }
    const bm = q("#cloud-by-meaning"); bm.checked = true; bm.dispatchEvent(new Event("change", { bubbles: true })); await wait();
    check("by meaning: God, θεός and אֱלֹהִים become one entry", /8 times in 3 notes/.test(gw("God")?.title) && !gw("θεός") && !gw("אֱלֹהִים") && gp.cloudByMeaning === true, gw("God")?.title);
    check("by meaning: Hebrew 'land' labelled in English", !!gw("land") && /אֶרֶץ/.test(gw("land").title), qa(".cloud-word").map(x => x.dataset.word).join(" "));
    check("by meaning: saved with the project", JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === gp.id).cloudByMeaning === true);
    gw("God").click(); await wait();
    check("by meaning: clicking finds it in every language", qa(".note-text mark").length === 8 && qa(".note.match").length === 3, `${qa(".note-text mark").length} marks`);
    gw("God").click(); await wait();
    const bm2 = q("#cloud-by-meaning"); bm2.checked = false; bm2.dispatchEvent(new Event("change", { bubbles: true })); await wait();
    check("by meaning: off again separates them", !!gw("θεός") && !!gw("אֱלֹהִים") && /2 times/.test(gw("God")?.title) && gp.cloudByMeaning === false);
    check("meanings: English words have none", !gw("faith").classList.contains("has-gloss"));
    gw("ἀγάπη").click(); await wait();
    check("selected word: bar shows word, meaning and count", /ἀγάπη/.test(q(".cloud-selected")?.textContent) && /“love”/.test(q(".cloud-selected .sel-gloss")?.textContent) && /3 times in 1 note/.test(q(".cloud-selected").textContent), q(".cloud-selected")?.textContent.replace(/\s+/g, " "));
    type(q("#sift"), "αγαπη"); ui.wholeWord = true; render(); await wait();
    check("sift ignores accents (αγαπη finds ἀγάπη)", qa(".note.match").length === 1 && qa(".note-text mark").length === 3);
    gw("faith").click(); await wait();
    q('[data-act="cloud-hide-word"]').click(); await wait();
    check("Hide from cloud: word gone, search cleared", !gw("faith") && gp.cloudIgnore.includes("faith") && q("#sift").value === "" && !q(".cloud-selected"));
    q("#toast-undo").click(); await wait();
    check("Hide from cloud: Undo brings it back", !!gw("faith") && !gp.cloudIgnore.includes("faith"));
    S.prefs.cloudOpen = cloudWas; ui.wholeWord = false; ui.sift = "";

    // ---------- Footnotes (copyright / source lines pasted from STEP Bible) ----------
    const NET = "NET2full: Copyright notice at STEPBible.org/version.jsp?version=NET2full", SBL = "SBLG: Copyright notice at STEPBible.org/version.jsp?version=SBLG";
    check("footnotes: recognised", isFootLine(NET) && isFootLine(SBL) && isFootLine("© 2005 Biblical Studies Press") && !isFootLine("He spoke of the copyright of the law.") && !isFootLine("4 I always thank my God"));
    const fp = cleanProject({ id: "smoke-fn", name: "__smoke__" }); S.projects.push(fp);
    await go(`#/p/${fp.id}/mise`);
    const cbx = q("#mise-split"); if (!cbx.checked) cbx.click();
    q("#mise-input").value = `4 I thank God for grace.\n${NET}\n\n5 For grace was given.\n\n${NET}\n${SBL}\n\n6 Grace and peace.`;
    q('[data-act="mise-add"]').click(); await wait();
    const fc = [...fp.cards].sort((x, y) => x.created - y.created);
    check("footnotes: split keeps them with the snippet above", fc.length === 3 && fc[0].text.endsWith(NET) && fc[1].text.endsWith(SBL) && fc[1].text.includes(NET) && !fc[2].text.includes("Copyright"), fc.map(c => c.text.replace(/\n/g, " / ")).join(" || "));
    const fw = cloudWords(fp, 1).words.map(w => w.key);
    check("footnotes: left out of the word cloud", !fw.some(k => /copyright|notice|stepbible|version|net2full/.test(k)) && fw.includes("grace"), fw.join(" "));
    await go(`#/p/${fp.id}/board`);
    const foot1 = q(`.note[data-card="${fc[1].id}"] .note-foot`);
    check("footnotes: shown small at the bottom of the note", foot1?.children.length === 2 && foot1 === q(`.note[data-card="${fc[1].id}"] .note-text`).lastElementChild && parseFloat(getComputedStyle(foot1).fontSize) < 12, foot1?.textContent);
    type(q("#sift"), "notice"); await wait();
    check("footnotes: not searched by Sift", !qa(".note.match").length);
    type(q("#sift"), ""); await wait();
    await go(`#/p/${fp.id}/unmuddle`);
    q('[data-act="place-shown"]').click(); await wait();
    const fmd = Exporter.toMarkdown(draftTitle(fp), draftItems(fp), draftSources(fp));
    check("footnotes: Markdown has a Sources list, each once", fmd.split(NET).length === 2 && fmd.includes(`## Sources\n\n- ${NET}\n- ${SBL}`) && !/Copyright/.test(fmd.split("## Sources")[0]), fmd.replace(/\n/g, " / "));
    q('[data-act="read-on"]').click(); await wait();
    check("footnotes: Read view lists Sources at the end", qa(".read .src").length === 2 && qa(".read h2").pop()?.textContent === "Sources");
    q('[data-act="read-off"]').click(); await wait();
    const fdx = new TextDecoder().decode(new Uint8Array(await Exporter.toDocx(draftTitle(fp), draftItems(fp), draftSources(fp)).arrayBuffer()));
    check("footnotes: Word file has the Sources list, each once", fdx.includes(">Sources<") && fdx.split("NET2full: Copyright").length === 2 && fdx.includes("SBLG: Copyright"));

    // ---------- Gleanings (words picked out of a snippet) ----------
    const cg = cleanProject({ id: "cg", name: "cg", cards: [{ id: "a", text: "x y", gleans: [{ id: "g", text: "y" }, { id: "bad", text: "  " }] }],
      draft: [{ id: "d", kind: "glean", card: "a", glean: "g" }, { id: "e", kind: "glean", card: "a", glean: "nope" }] });
    check("gleanings: kept on load, bad ones dropped", cg.cards[0].gleans.length === 1 && cg.cards[0].gleans[0].open === true && cg.cards[0].gleans[0].nth === 0 && cg.draft.length === 1 && cg.draft[0].kind === "glean");
    const NETg = "NET2full: Copyright notice at STEPBible.org/version.jsp?version=NET2full";
    const glp = cleanProject({ id: "smoke-gl", name: "__smoke__", cards: [
      { id: "s1", text: `Grace and peace to you. Grace upon grace.\n${NETg}`, x: 48, y: 48, size: "M", tags: ["t1"], color: "yellow" },
      { id: "s2", text: "χάριτι γάρ ἐστε σεσῳσμένοι διὰ πίστεως", x: 456, y: 48, size: "M", color: "blue" }] });
    S.projects.push(glp); S.prefs.boardShow = "all";
    await go(`#/p/${glp.id}/board`);
    const glS1 = () => glp.cards[0], gBtn = q(".glean-btn");
    // Select the nth occurrence of some words inside an element (the text may be shown decomposed while sifting).
    const selectWords = (root, words, nth = 0) => {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n, k = 0;
      while ((n = w.nextNode())) {
        const form = n.textContent === n.textContent.normalize("NFC") ? "NFC" : "NFD", ww = words.normalize(form);
        for (let i = n.textContent.indexOf(ww); i >= 0; i = n.textContent.indexOf(ww, i + 1)) if (k++ === nth) {
          const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + ww.length);
          getSelection().removeAllRanges(); getSelection().addRange(rg); updateGleanBtn(); return true;
        }
      }
      return false;
    };
    const cloudBeforeGl = JSON.stringify(cloudWords(glp, 1).words.map(w => [w.key, w.n]));
    selectWords(q('.note[data-card="s1"] .note-text'), "Grace", 1);
    check("glean: button shows by selected words", !gBtn.hidden && gleanSelection()?.text === "Grace" && gleanSelection()?.nth === 1, JSON.stringify(gleanSelection() && { t: gleanSelection().text, n: gleanSelection().nth }));
    gBtn.click(); await wait();
    let gg = glS1().gleans[0];
    check("glean: made from the 2nd 'Grace', shown open on top of the snippet", glS1().gleans.length === 1 && gg.text === "Grace" && gg.nth === 1 && !!q('.note[data-card="s1"] .gleans .glean .glean-quote') && q('.note[data-card="s1"] .gleans').nextElementSibling === q('.note[data-card="s1"] .note-text') && gBtn.hidden);
    const gMark = q('.note[data-card="s1"] .gleaned');
    check("glean: words marked in the snippet (the right occurrence)", gMark?.textContent === "Grace" && /peace to you\. $/.test(gMark.previousSibling?.textContent || ""), gMark?.previousSibling?.textContent);
    check("glean: word cloud counts snippets only", JSON.stringify(cloudWords(glp, 1).words.map(w => [w.key, w.n])) === cloudBeforeGl);
    q("#toast-undo").click(); await wait();
    check("glean: Undo removes it", !glS1().gleans.length && !q(".gleaned"));
    selectWords(q('.note[data-card="s1"] .note-text'), "Grace and peace"); gBtn.click(); await wait();
    gg = glS1().gleans[0];
    type(q(`[data-gnote="s1/${gg.id}"]`), "peace note"); await wait(400); // notes save after a short pause
    check("glean: your note is saved", gg.note === "peace note" && JSON.parse(localStorage["unmuddle-v1"]).projects.find(x => x.id === glp.id).cards[0].gleans[0].note === "peace note");
    selectWords(q('.note[data-card="s1"] .note-text'), "Grace and peace"); gBtn.click(); await wait();
    check("glean: the same words again open the same gleaning", glS1().gleans.length === 1);
    q(`.note[data-card="s1"] [data-act="glean-fold"][data-glean="${gg.id}"]`).click(); await wait();
    check("glean: folds to a pill", !gg.open && !!q('.note[data-card="s1"] .glean-pill') && !q('.note[data-card="s1"] .glean') && /Grace and peace/.test(q(".glean-pill").textContent));
    q(".glean-pill").click(); await wait();
    check("glean: pill opens again", gg.open && !!q('.note[data-card="s1"] .glean'));
    gg.open = false; render(); await wait();
    q('.note[data-card="s1"] .gleaned').click(); await wait();
    check("glean: clicking the marked words opens their gleaning", gg.open && !!q('.note[data-card="s1"] .glean'));
    const foot = q('.note[data-card="s1"] .note-foot');
    selectWords(foot, "Copyright");
    check("glean: footnotes can't be gleaned", !gleanSelection() && (updateGleanBtn(), gBtn.hidden));
    getSelection().removeAllRanges();
    // Board: the text is selectable, so dragging starts from the header, not the text.
    const nS1 = q('.note[data-card="s1"]'), gx0 = glS1().x, tr = q(".note-text", nS1).getBoundingClientRect();
    ptr(q(".note-text", nS1), "pointerdown", tr.left + 10, tr.top + 5); ptr(window, "pointermove", tr.left + 90, tr.top + 60); ptr(window, "pointerup", tr.left + 90, tr.top + 60); await wait();
    check("board: dragging on the text doesn't move the note", glS1().x === gx0 && getComputedStyle(q(".note-text", nS1)).userSelect === "text");
    const ghr = q(".card-head", nS1).getBoundingClientRect();
    ptr(q(".card-head", nS1), "pointerdown", ghr.left + 60, ghr.bottom - 4); ptr(window, "pointermove", ghr.left + 160, ghr.bottom - 4); ptr(window, "pointerup", ghr.left + 160, ghr.bottom - 4); await wait();
    check("board: dragging by the header still moves it", glS1().x === gx0 + 96, `${gx0} → ${glS1().x}`);
    glS1().x = gx0; render(); await wait();
    // Greek, with Sift on (the text is shown decomposed): still finds the words.
    type(q("#sift"), "πιστεως"); await wait();
    selectWords(q('.note[data-card="s2"] .note-text'), "σεσῳσμένοι"); gBtn.click(); await wait();
    const g2 = glp.cards[1].gleans[0];
    check("glean: Greek words while sifting", g2?.text === "σεσῳσμένοι" && g2.text === g2.text.normalize("NFC") && !!gleanSpan(glp.cards[1], g2) && !!q('.note[data-card="s2"] .gleaned'), g2?.text);
    type(q("#sift"), ""); await wait();
    check("design: gleanings use the note's 10px rhythm", getComputedStyle(q(".gleans")).marginBottom === "10px" && getComputedStyle(q(".glean")).paddingTop === "10px" && q(".glean-x").offsetHeight === 24 && q(".glean-row .mini").offsetHeight === 24);
    // Show: All / Snippets / Gleanings
    q('[data-act="board-show"][data-show="snippets"]').click(); await wait();
    check("show snippets: gleanings hidden, marks stay", S.prefs.boardShow === "snippets" && q(".gleans").offsetParent === null && !!q(".gleaned"));
    q('[data-act="board-show"][data-show="gleanings"]').click(); await wait();
    check("show gleanings: one card each, no board", qa(".glean-card").length === 2 && !q("#board-wrap") && !q('[data-act="tidy"]') && /Gleanings\s*2/.test(q('[data-act="board-show"][data-show="gleanings"]').textContent));
    type(q("#sift"), "peace"); await wait();
    check("show gleanings: Sift searches words and notes (\"peace\" is in both)", qa(".glean-card.match").length === 1 && qa(".glean-card.nomatch").length === 1 && /2 matches in 1 note/.test(q("#sift-nav").textContent), q("#sift-nav").textContent);
    type(q("#sift"), ""); await wait();
    q('.glean-card[data-card="s1"] [data-act="glean-source"]').click(); await wait(120);
    check("↩ goes back to the snippet on the board", S.prefs.boardShow === "all" && !!q('.note[data-card="s1"] .gleaned.flash'));
    // Draft and export
    q(`.note[data-card="s1"] [data-act="glean-place"]`).click(); await wait();
    check("glean: + Draft adds it, then shows In draft", glp.draft.length === 1 && glp.draft[0].kind === "glean" && !!q('.note[data-card="s1"] .glean .pill'));
    await go(`#/p/${glp.id}/unmuddle`);
    check("Unmuddle: unplaced gleanings listed in Pieces", qa(".glean-piece").length === 1 && /σεσῳσμένοι/.test(q(".glean-piece").textContent) && !!q(".d-glean .glean-note"));
    const gmd = Exporter.toMarkdown(draftTitle(glp), draftItems(glp), draftSources(glp));
    check("export: a gleaning is its words then your note, with its snippet's Sources", gmd.includes("Grace and peace\n\npeace note") && gmd.includes(`## Sources\n\n- ${NETg}`) && !gmd.includes("upon grace"), gmd.replace(/\n/g, " / "));
    q(".glean-piece [data-act=\"glean-place\"]").click(); await wait();
    check("Unmuddle: Add to draft from Pieces", glp.draft.length === 2 && !q(".glean-piece"));
    // Editing the snippet so the words are gone: the gleaning keeps them and says so.
    await go(`#/p/${glp.id}/board`);
    glS1().text = glS1().text.replace("Grace and peace", "Mercy"); render(); await wait();
    check("glean: words gone from the snippet → it says so", !!q('.note[data-card="s1"] .glean-lost') && !q('.note[data-card="s1"] .gleaned'));
    q('.note[data-card="s1"] [data-act="glean-delete"]').click(); await wait();
    check("glean: delete removes it and its draft piece", !glS1().gleans.length && glp.draft.length === 1);
    q("#toast-undo").click(); await wait();
    check("glean: delete has Undo", glp.cards[0].gleans.length === 1 && glp.draft.length === 2);
    // Mise: select words in a snippet's box.
    await go(`#/p/${glp.id}/mise`);
    const mta = q('.snip[data-card="s1"] .snip-text');
    mta.focus(); const gmi = mta.value.indexOf("upon grace"); mta.setSelectionRange(gmi, gmi + 10); updateGleanBtn();
    check("Mise: button shows for words selected in a snippet", !gBtn.hidden && gleanSelection()?.text === "upon grace");
    gBtn.click(); await wait();
    check("Mise: gleaning made and shown on the snippet", glp.cards[0].gleans.some(g => g.text === "upon grace") && qa('.snip[data-card="s1"] .gleans > *').length === 2);
    q(`.snip[data-card="s1"] [data-act="glean-source"][data-glean="${glp.cards[0].gleans.find(g => g.text === "upon grace").id}"]`).click(); await wait();
    const mta2 = q('.snip[data-card="s1"] .snip-text'); // redrawn since
    check("Mise: ↩ selects the words in the snippet", mta2.value.slice(mta2.selectionStart, mta2.selectionEnd) === "upon grace" && document.activeElement === mta2);
    mta2.blur();
    // Deleting a snippet takes its gleanings out of the draft too.
    glp.cards = glp.cards.filter(c => c.id !== "s2"); glp.draft = glp.draft.filter(d => d.card !== "s2"); touch(glp);
    check("delete snippet: its gleanings leave the draft", glp.draft.length === 1 && cleanProject(JSON.parse(JSON.stringify(glp))).draft.length === 1);
    S.prefs.boardShow = "all";

    // ---------- Sift ----------
    if (window.unmuddleSmokeSift) await window.unmuddleSmokeSift({ p, a, b, g, q, qa, check, go, key, type, wait, visible });
  } catch (err) {
    check("no errors", false, err && err.stack || err);
  } finally {
    S.projects = S.projects.filter(x => x.name !== "__smoke__");
    S.prefs.umTagFilter = prefBefore; S.prefs.numberSpacing = spacingBefore; S.prefs.cloudOpen = cloudBefore; S.prefs.style = styleBefore; S.prefs.cloudSide = sideBefore; S.prefs.boardShow = showBefore; applyTheme();
    ui.sift = ""; ui.wholeWord = false; ui.currentId = null; ui.cloudOpts = false;
    save();
    await go("#/");
    check("other projects untouched", others() === before);
  }
  const failed = results.filter(r => !r.ok).length;
  results.push({ check: "TOTAL", ok: !failed, info: `${results.length - failed}/${results.length} passed` });
  return results;
};
