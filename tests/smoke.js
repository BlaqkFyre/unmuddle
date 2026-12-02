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
  const before = others(), prefBefore = S.prefs.umTagFilter;
  let p;
  try {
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

    q(`.snip[data-card="${g.id}"] [data-act="delete-card"]`).click(); await wait();
    check("delete snippet", cards().length === 2);
    q("#toast-undo").click(); await wait(); refresh();
    check("undo delete", cards().length === 3 && a && b && g);

    // ---------- Scatterboard ----------
    await go(`#/p/${p.id}/board`);
    check("board shows notes", qa(".note").length === 3, qa(".note").length);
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

    // ---------- Sift ----------
    if (window.unmuddleSmokeSift) await window.unmuddleSmokeSift({ p, a, b, g, q, qa, check, go, key, type, wait, visible });
  } catch (err) {
    check("no errors", false, err && err.stack || err);
  } finally {
    S.projects = S.projects.filter(x => x.name !== "__smoke__");
    S.prefs.umTagFilter = prefBefore;
    save();
    await go("#/");
    check("other projects untouched", others() === before);
  }
  const failed = results.filter(r => !r.ok).length;
  results.push({ check: "TOTAL", ok: !failed, info: `${results.length - failed}/${results.length} passed` });
  return results;
};
