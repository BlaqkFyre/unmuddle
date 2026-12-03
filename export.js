// Unmuddle export helpers: light Markdown parsing, HTML preview, Markdown and Word (.docx) files.
// No libraries: the .docx is built by hand and zipped with a small store-only ZIP writer below.
"use strict";
const Exporter = (() => {
  // ---------- Light Markdown ----------
  // Blocks: headings (#, ##, ###), bullets (- or * or •), numbered (1. or 1)), and paragraphs.
  // Single line breaks inside a paragraph are kept.
  function parseText(text) {
    const out = [];
    for (const para of String(text).replace(/\r/g, "").split(/\n\s*\n/)) {
      let buf = [];
      const flush = () => { if (buf.length) { out.push({ t: "p", text: buf.join("\n") }); buf = []; } };
      for (const ln of para.split("\n")) {
        let m;
        if ((m = ln.match(/^\s*(#{1,3})\s+(.*)$/))) { flush(); out.push({ t: "h", level: m[1].length, text: m[2] }); }
        else if ((m = ln.match(/^\s*[-*•]\s+(.*)$/))) { flush(); out.push({ t: "li", text: m[1] }); }
        else if ((m = ln.match(/^\s*(\d+)[.)]\s+(.*)$/))) { flush(); out.push({ t: "ol", n: m[1], text: m[2] }); }
        else if (ln.trim() || buf.length) buf.push(ln);
      }
      flush();
    }
    return out;
  }
  // Inline **bold**, *italic* and _italic_. Single * and _ only count at word edges,
  // so snake_case, __names__ and 2*3*4 stay as they are.
  function inline(text) {
    const runs = [], re = /\*\*([^*\n]+)\*\*|(?<![\p{L}\p{N}*])\*([^*\s][^*\n]*?)\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_([^_\s][^_\n]*?)_(?![\p{L}\p{N}_])/gu;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) runs.push({ text: text.slice(last, m.index) });
      if (m[1] != null) runs.push({ text: m[1], b: true }); else runs.push({ text: m[2] ?? m[3], i: true });
      last = re.lastIndex;
    }
    if (last < text.length) runs.push({ text: text.slice(last) });
    return runs;
  }

  // The finished document as a list of blocks: title, then section headings and the pieces in draft order.
  // Headings written inside a piece sit one level below section headings.
  // Footnotes (copyright / source lines) from the pieces come last, under "Sources", each once.
  function compile(title, items, sources = []) {
    const doc = [{ t: "title", text: title }];
    for (const it of items) {
      if (it.kind === "heading") doc.push({ t: "h", level: 1, text: it.text });
      else for (const b of parseText(it.text)) doc.push(b.t === "h" ? { ...b, level: Math.min(b.level + 1, 3) } : b);
    }
    if (sources.length) { doc.push({ t: "h", level: 1, text: "Sources" }); for (const s of sources) doc.push({ t: "src", text: s }); }
    return doc;
  }

  // ---------- HTML (read view) ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inlineHTML = text => inline(text).map(r => {
    const t = esc(r.text).replace(/\n/g, "<br>");
    return r.b ? `<strong>${t}</strong>` : r.i ? `<em>${t}</em>` : t;
  }).join("");
  function toHTML(doc) {
    let html = "", list = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const b of doc) {
      const tag = b.t === "li" ? "ul" : b.t === "ol" ? "ol" : null;
      if (tag !== list) { close(); if (tag) { html += `<${tag}>`; list = tag; } }
      if (b.t === "title") html += `<h1>${inlineHTML(b.text)}</h1>`;
      else if (b.t === "h") html += `<h${b.level + 1}>${inlineHTML(b.text)}</h${b.level + 1}>`;
      else if (tag) html += `<li>${inlineHTML(b.text)}</li>`;
      else if (b.t === "src") html += `<p class="src">${esc(b.text)}</p>`;
      else html += `<p>${inlineHTML(b.text)}</p>`;
    }
    close();
    return html;
  }

  // ---------- Markdown ----------
  function toMarkdown(title, items, sources = []) {
    const parts = [`# ${title}`];
    for (const it of items) parts.push(it.kind === "heading" ? `## ${it.text}` : it.text);
    if (sources.length) parts.push("## Sources", sources.map(s => `- ${s}`).join("\n"));
    return parts.join("\n\n") + "\n";
  }

  // ---------- Plain text (clipboard) ----------
  function toPlain(title, items, sources = []) {
    return [title, ...items.map(it => it.text), ...(sources.length ? ["Sources", sources.join("\n")] : [])].join("\n\n") + "\n";
  }

  // ---------- Word (.docx) ----------
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  // Remove characters XML can't hold, then escape.
  const xml = s => String(s).replace(/[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function runsXML(text) {
    return inline(text).map(r => {
      const rpr = r.b ? "<w:rPr><w:b/></w:rPr>" : r.i ? "<w:rPr><w:i/></w:rPr>" : "";
      return r.text.split("\n").map((piece, k) =>
        (k ? `<w:r>${rpr}<w:br/></w:r>` : "") + (piece ? `<w:r>${rpr}<w:t xml:space="preserve">${xml(piece)}</w:t></w:r>` : "")
      ).join("");
    }).join("");
  }
  const para = (style, inner, ppr = "") => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${ppr}</w:pPr>${inner}</w:p>`;
  function documentXML(doc) {
    const body = doc.map(b => {
      if (b.t === "title") return para("Title", runsXML(b.text));
      if (b.t === "h") return para("Heading" + b.level, runsXML(b.text));
      if (b.t === "li") return para("", `<w:r><w:t xml:space="preserve">•\t</w:t></w:r>` + runsXML(b.text), `<w:spacing w:after="60"/><w:ind w:left="720" w:hanging="360"/>`);
      if (b.t === "ol") return para("", `<w:r><w:t xml:space="preserve">${xml(b.n)}.\t</w:t></w:r>` + runsXML(b.text), `<w:spacing w:after="60"/><w:ind w:left="720" w:hanging="360"/>`);
      if (b.t === "src") return para("", `<w:r><w:rPr><w:color w:val="555555"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t xml:space="preserve">${xml(b.text)}</w:t></w:r>`, `<w:spacing w:after="40"/>`);
      return para("", runsXML(b.text));
    }).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  }
  const heading = (id, name, lvl, size, before) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="120"/><w:outlineLvl w:val="${lvl}"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3A3D"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="${W}">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-AU"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:color w:val="0F6B6D"/><w:sz w:val="48"/><w:szCs w:val="48"/></w:rPr></w:style>` +
    heading("Heading1", "heading 1", 0, 32, 360) + heading("Heading2", "heading 2", 1, 26, 240) + heading("Heading3", "heading 3", 2, 23, 200) +
    `</w:styles>`;
  const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const core = title => {
    const d = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>Unmuddle</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${d}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${d}</dcterms:modified></cp:coreProperties>`;
  };
  function toDocx(title, items, sources = []) {
    const enc = new TextEncoder();
    return new Blob([zip([
      ["[Content_Types].xml", CONTENT_TYPES],
      ["_rels/.rels", ROOT_RELS],
      ["docProps/core.xml", core(title)],
      ["word/_rels/document.xml.rels", DOC_RELS],
      ["word/styles.xml", STYLES],
      ["word/document.xml", documentXML(compile(title, items, sources))],
    ].map(([name, text]) => [name, enc.encode(text)]))], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }

  // ---------- Store-only ZIP ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = bytes => { let c = 0xFFFFFFFF; for (const b of bytes) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const [name, data] of files) {
      const nb = enc.encode(name), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true);
      ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + data.length;
    }
    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)]);
  }

  return { parseText, compile, toHTML, toMarkdown, toPlain, toDocx };
})();
