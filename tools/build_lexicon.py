"""Build data/greek.js and data/hebrew.js: English meanings for Greek and Hebrew words in the word cloud.

Usage:
    python -I tools/build_lexicon.py <folder with the STEPBible files>

Source: STEPBible-Data by Tyndale House (STEPBible.org), CC BY 4.0
    https://github.com/STEPBible/STEPBible-Data
  * Lexicons/TBESG ... Greek.txt, Lexicons/TBESH ... Hebrew.txt (brief lexicons: dictionary form, transliteration, gloss)
  * Translators Amalgamated OT+NT/TAGNT *.txt (Greek NT) and TAHOT *.txt (Hebrew OT): every word as it appears
    in the text, tagged with its Strong's number, so inflected forms (θεοῦ, ἀγάπης) and Hebrew words with
    prefixes (בְּרֵאשִׁית) find their dictionary entry.

The files are matched by the start of their names (TBESG, TBESH, TAGNT, TAHOT), so any download names work.

Output: window.UNMUDDLE_GREEK / UNMUDDLE_HEBREW = {"l": [[dictionary form, transliteration, gloss], ...],
                                                  "f": {folded word form: index into l, ...}}
A word form is "folded" the same way as foldWord() in app.js: accents, breathings and vowel points removed,
lower case, Greek final ς as σ, letters only. When several entries share a folded form, the one used most
often in the Bible wins.
"""
import collections, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def fold(w):
    w = unicodedata.normalize("NFD", w)
    w = "".join(ch for ch in w if not unicodedata.category(ch).startswith("M"))
    w = w.lower().replace("ς", "σ")
    return "".join(ch for ch in w if unicodedata.category(ch).startswith("L"))


def find(folder, prefix):
    names = sorted(n for n in os.listdir(folder) if n.upper().startswith(prefix))
    if not names:
        sys.exit(f"No {prefix} file found in {folder}")
    return [os.path.join(folder, n) for n in names]


def rows(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            yield line.rstrip("\n").split("\t")


def clean_gloss(g):
    g = re.sub(r"<[^>]+>", "", g).strip().strip(";,")
    return g[:60]


def clean_translit(t, hebrew):
    t = t.strip()
    if hebrew:  # STEP marks syllables with dots: re.shit -> reshit, mi.kha.el -> mikha'el (same as Bridging Terms)
        t = re.sub(r"(?<=[aeiou])\.(?=[aeiou])", "'", t).replace(".", "")
    return t


def read_lexicon(path, letter):
    """eStrong (e.g. G0026, H0001G) -> (dictionary form, transliteration, gloss)."""
    out = {}
    for c in rows(path):
        if len(c) < 7 or not re.match(rf"{letter}\d{{4}}", c[0]):
            continue
        estrong = c[1].split()[0] if c[1].strip() else c[0].strip()
        lemma = re.sub("[֑-֯]", "", c[3].split(",")[0].strip())  # keep vowel points, drop cantillation marks
        lemma = unicodedata.normalize("NFC", lemma)  # standard code points (e.g. Greek oxia → tonos), looks the same
        entry = (lemma, clean_translit(c[4], letter == "H"), clean_gloss(c[6]))
        if not entry[2]:
            continue
        out.setdefault(estrong, entry)
        out.setdefault(c[0].strip()[:5], entry)  # plain Strong's number as a fallback
    return out


def lookup(lex, code):
    code = code.strip()
    return lex.get(code) or lex.get(code[:5])


def build(lex, forms, name, attribution):
    table, index = [], {}

    def idx(entry):
        if entry not in index:
            index[entry] = len(table)
            table.append(list(entry))
        return index[entry]

    best = {}
    for key, counts in forms.items():
        entry, _ = counts.most_common(1)[0]
        best[key] = idx(entry)
    # dictionary forms themselves, where the text didn't already cover them
    for entry in set(lex.values()):
        k = fold(entry[0])
        if k and k not in best:
            best[k] = idx(entry)
    path = os.path.join(ROOT, "data", f"{name}.js")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(f"// English meanings for {name.title()} words in the Unmuddle word cloud.\n")
        f.write(f"// {attribution}\n// Built by tools/build_lexicon.py. Data only.\n")
        f.write(f"window.UNMUDDLE_{name.upper()}=")
        json.dump({"l": table, "f": best}, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"{name}: {len(best):,} word forms, {len(table):,} entries, {os.path.getsize(path) / 1e6:.2f} MB -> {path}")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = sys.argv[1]
    credit = "Source: STEPBible.org data by Tyndale House, CC BY 4.0 (https://github.com/STEPBible/STEPBible-Data)."

    # Greek: TAGNT rows look like  Mat.1.1#01=NKO | Βίβλος (Biblos) | [The] book | G0976=N-NSF | βίβλος=book | ...
    grk = read_lexicon(find(folder, "TBESG")[0], "G")
    forms = collections.defaultdict(collections.Counter)
    for path in find(folder, "TAGNT"):
        for c in rows(path):
            if len(c) < 5 or not re.match(r"\w+\.\d+\.\d+#", c[0]):
                continue
            form = fold(c[1].split(" (")[0])
            entry = lookup(grk, c[3].split("=")[0])
            if form and entry:
                forms[form][entry] += 1
    build(grk, forms, "greek", credit)

    # Hebrew: TAHOT rows look like  Gen.1.1#01=L | בְּ/רֵאשִׁ֖ית | be./re.Shit | in/ beginning | H9003/{H7225G} | ...
    # The {braced} number is the main word; the others are prefixes such as "in", "and", "the".
    heb = read_lexicon(find(folder, "TBESH")[0], "H")
    forms = collections.defaultdict(collections.Counter)
    for path in find(folder, "TAHOT"):
        for c in rows(path):
            if len(c) < 5 or not re.match(r"\w+\.\d+\.\d+#", c[0]):
                continue
            form = fold(c[1].replace("/", "").replace("\\", ""))
            m = re.search(r"\{([^}]+)\}", c[4])
            code = m.group(1) if m else c[4].split("/")[-1]
            entry = lookup(heb, code)
            if form and entry:
                forms[form][entry] += 1
    build(heb, forms, "hebrew", credit)


if __name__ == "__main__":
    main()
