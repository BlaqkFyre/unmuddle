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
  const before = others(), prefBefore = S.prefs.umTagFilter, spacingBefore = S.prefs.numberSpacing;
  let p;
  try {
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

    // ---------- Project ----------
    await go("#/");
    const f = q('[data-form="new-project"]'); f.name.value = "__smoke__"; f.requestSubmit(); await wait(100);
    p = S.projects.find(x => x.name === "__smoke__");
    check("create project", p && location.hash.includes(p.id));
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
    const rows = qa(".note .card-head")[0].querySelectorAll(".head-row");
    check("note header: grip first, top left", rows[0].firstElementChild?.classList.contains("grip"));
    check("note header: controls flush left", !qa(".note .head-row .spacer, .snip .head-row .spacer").length
      && Math.abs(rows[1].firstElementChild.getBoundingClientRect().left - rows[0].getBoundingClientRect().left) < 2);
    const n = q(`.note[data-card="${a.id}"]`), r = n.getBoundingClientRect(), x0 = a.x, y0 = a.y;
    ptr(n, "pointerdown", r.x + 20, r.bottom - 10); ptr(window, "pointermove", r.x + 120, r.bottom + 40); ptr(window, "pointerup", r.x + 120, r.bottom + 40);
    check("drag note", Math.round(a.x - x0) === Math.round(100 / ui.zoom) && Math.round(a.y - y0) === Math.round(50 / ui.zoom), `${x0},${y0} → ${a.x},${a.y}`);
    const dragged = [a.x, a.y];
    q('[data-act="tidy"]').click(); await wait();
    check("tidy", a.x !== dragged[0] || a.y !== dragged[1]);
    q("#toast-undo").click(); await wait(); refresh();
    check("undo tidy", a.x === dragged[0] && a.y === dragged[1]);
    q(`.note[data-card="${b.id}"] [data-act="size"][data-size="XL"]`).click();
    check("board resize note", q(`.note[data-card="${b.id}"]`).style.width === "600px");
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
    paste(ne, " 9Lastly"); ne.blur(); await wait();
    check("number spacing on paste into a board note", p.cards.find(c => c.id === ns.id).text.endsWith(" 9 Lastly"));

    // ---------- Sift ----------
    if (window.unmuddleSmokeSift) await window.unmuddleSmokeSift({ p, a, b, g, q, qa, check, go, key, type, wait, visible });
  } catch (err) {
    check("no errors", false, err && err.stack || err);
  } finally {
    S.projects = S.projects.filter(x => x.name !== "__smoke__");
    S.prefs.umTagFilter = prefBefore; S.prefs.numberSpacing = spacingBefore;
    save();
    await go("#/");
    check("other projects untouched", others() === before);
  }
  const failed = results.filter(r => !r.ok).length;
  results.push({ check: "TOTAL", ok: !failed, info: `${results.length - failed}/${results.length} passed` });
  return results;
};
