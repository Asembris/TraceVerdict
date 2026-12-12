"""Build the README hero and animated mark from the committed traces.

Run from the repository root after `npm ci`:  python docs/assets/hero/build.py
Needs Python 3.10+ with fontTools and brotli. Every quoted line is read from
traces/k35.json and traces/b09.json, so the artwork cannot drift from the
evidence it shows. Text is outlined from the app's own OFL fonts (Archivo,
IBM Plex Mono) so GitHub renders it identically without loading a font.
"""

import io
import json
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parents[1]
FILES = ROOT / "node_modules" / "@fontsource-variable" / "archivo" / "files"
MONO = ROOT / "node_modules" / "@fontsource" / "ibm-plex-mono" / "files"

# Brand tokens from app/styles.css.
DESK, LIFT, ON_DESK, MUTED = "#172036", "#22304f", "#eef0f5", "#a6afc4"
PAPER, INK, GRAPHITE, LINE = "#fcfcf9", "#172036", "#596277", "#d9dee8"
WASH, HIGHLIGHTER = "#fff8d6", "#ffe45c"
PEN_PAPER, PEN_DESK, STET_PAPER, STET_DESK = "#d42a1d", "#ff6250", "#11784a", "#4fd494"


# ---------------------------------------------------------------- typography
GLYPHS = {}


class Face:
    """A static instance of a font that lays out a line and returns outlines."""

    def __init__(self, key, path, **axes):
        self.key = key
        font = TTFont(path)
        if axes:
            font = instancer.instantiateVariableFont(font, axes)
            buffer = io.BytesIO()
            font.save(buffer)
            buffer.seek(0)
            font = TTFont(buffer)
        self.font = font
        self.glyphs = font.getGlyphSet()
        self.cmap = font.getBestCmap()
        self.upm = font["head"].unitsPerEm
        self.metrics = font["hmtx"].metrics
        self.kern = self._kerning()

    def _kerning(self):
        pairs, classes = {}, []
        if "GPOS" not in self.font:
            return pairs, classes
        for lookup in self.font["GPOS"].table.LookupList.Lookup:
            for sub in lookup.SubTable:
                if lookup.LookupType == 9:
                    sub = sub.ExtSubTable
                if getattr(sub, "LookupType", 2) != 2:
                    continue
                covered = sub.Coverage.glyphs
                if sub.Format == 1:
                    for first, pairset in zip(covered, sub.PairSet):
                        for record in pairset.PairValueRecord:
                            value = getattr(record.Value1, "XAdvance", 0) or 0
                            pairs.setdefault((first, record.SecondGlyph), value)
                else:
                    classes.append((set(covered), sub.ClassDef1.classDefs, sub.ClassDef2.classDefs, sub.Class1Record))
        return pairs, classes

    def _pair(self, a, b):
        pairs, classes = self.kern
        if (a, b) in pairs:
            return pairs[(a, b)]
        for covered, first, second, records in classes:
            if a in covered:
                value = records[first.get(a, 0)].Class2Record[second.get(b, 0)].Value1
                return getattr(value, "XAdvance", 0) or 0
        return 0

    def layout(self, text, size, tracking=0.0):
        scale = size / self.upm
        names = [self.cmap.get(ord(ch), ".notdef") for ch in text]
        x, placed = 0.0, []
        for i, name in enumerate(names):
            placed.append((name, x))
            x += self.metrics[name][0] * scale + tracking * size
            if i + 1 < len(names):
                x += self._pair(name, names[i + 1]) * scale
        return placed, x - tracking * size if text else 0.0

    def width(self, text, size, tracking=0.0):
        return self.layout(text, size, tracking)[1]

    def uses(self, text, size, tracking=0.0):
        """Place each glyph once in <defs> at 100 px and reference it from the line."""
        placed, _ = self.layout(text, size, tracking)
        out = []
        for name, dx in placed:
            key = f"{self.key}-{name}"
            if key not in GLYPHS:
                pen = SVGPathPen(self.glyphs)
                scale = 100 / self.upm
                self.glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, 0, 0)))
                GLYPHS[key] = round_path(pen.getCommands())
            if GLYPHS[key]:
                out.append(f'<use href="#{key}" x="{dx * 100 / size:.1f}"/>')
        return "".join(out)

    def offset(self, text, prefix, size, tracking=0.0):
        """Return the start and end x of `prefix`'s match inside `text`."""
        start = text.index(prefix)
        return self.width(text[:start], size, tracking), self.width(text[: start + len(prefix)], size, tracking)


def round_path(commands):
    out, number = [], ""
    for ch in commands + " ":
        if ch.isdigit() or ch in ".-" and not (ch == "-" and number):
            number += ch
            continue
        if number:
            out.append(f"{float(number):.1f}".rstrip("0").rstrip("."))
            number = ""
        if ch == "-":
            number = "-"
            continue
        out.append(ch)
    return "".join(out).replace("  ", " ").strip()


ARCHIVO = FILES / "archivo-latin-wdth-normal.woff2"
display = Face("d", ARCHIVO, wght=640, wdth=75)
word = Face("w", ARCHIVO, wght=480, wdth=87.5)
word_bold = Face("wb", ARCHIVO, wght=780, wdth=87.5)
stamp_face = Face("s", ARCHIVO, wght=760, wdth=80)
ui = Face("u", ARCHIVO, wght=560, wdth=100)
ui_label = Face("l", ARCHIVO, wght=600, wdth=100)
body = Face("b", ARCHIVO, wght=430, wdth=100)
mono = Face("m", MONO / "ibm-plex-mono-latin-400-normal.woff2")
mono_mid = Face("mm", MONO / "ibm-plex-mono-latin-500-normal.woff2")


def text(face, s, x, y, size, fill, tracking=0.0):
    return f'<g fill="{fill}" transform="translate({x:.1f} {y:.1f}) scale({size / 100:g})">{face.uses(s, size, tracking)}</g>'


# ------------------------------------------------------------------- evidence
def decode(value):
    return json.loads(value) if isinstance(value, str) else value


def trace(name):
    return {m["message_id"]: m for m in json.loads((ROOT / "traces" / f"{name}.json").read_text("utf-8"))}


def snapshot(messages):
    output = decode(decode(messages["M05"]["content"])["output"])
    lines = {}
    for row in output["text"].split("\n"):
        if row[:4].isdigit():
            lines[int(row[:4])] = row[5:]
    return output["source_id"], lines


def finding(messages, message_id, item):
    return next(f for f in decode(messages[message_id]["content"])["findings"] if f["item_id"] == item)


def review(name, item):
    data = json.loads((ROOT / "traces" / "reviews" / f"{name}.json").read_text("utf-8"))
    return next(f for f in data["findings"] if f["itemId"] == item), data["provider"]["model"]


k35, b09 = trace("k35"), trace("b09")
k_source, k_lines = snapshot(k35)
b_source, b_lines = snapshot(b09)
k_final = finding(k35, "M06", "KEP-5471")["conclusion"]
b_earlier = finding(b09, "M02", "24")["conclusion"]
b_final = finding(b09, "M06", "24")["conclusion"]
k_review, model = review("k35", "KEP-5471")
b_review, _ = review("b09", "24")

assert k_review["verdict"] == "contradicted" and k_review["status"] == "verified"
assert b_review["verdict"] == "supported_correction" and b_review["status"] == "verified"
assert k_lines[343] == "New features in Alpha"
assert any("0343 New features in Alpha" in e["quote"] for e in k_review["evidence"])
assert any("Item 24 removed from the agenda by the City Manager." in e["quote"] for e in b_review["evidence"])

K_CLAIM = k_final.split(". ")[0] + "."  # "Confirmed, with stable/GA status."
B_EARLIER = b_earlier.split(". ")[0] + "."  # the earlier answer's first sentence
B_FINAL = b_final.split(";")[0] + ";"  # "Not adopted as a council decision;"
assert K_CLAIM == "Confirmed, with stable/GA status." and B_FINAL == "Not adopted as a council decision;"
assert b_earlier.startswith(B_EARLIER)


# --------------------------------------------------------------------- canvas
W, H, LOOP = 1280, 640, 16.0


def pct(seconds):
    return f"{seconds / LOOP * 100:.2f}%"


css = []


def keyframes(name, frames, prop):
    """frames: [(seconds, value)]; values hold between stops."""
    body = " ".join(f"{pct(t)}{{{prop}:{v}}}" for t, v in frames)
    css.append(f"@keyframes {name}{{{body}}}")
    return name


def animated(cls, name, ease="cubic-bezier(.2,.7,.2,1)"):
    css.append(f".{cls}{{animation:{name} {LOOP:g}s {ease} infinite}}")


def card(x, y, w, h, fill=PAPER, radius=10):
    return (
        f'<rect x="{x}" y="{y + 14}" width="{w}" height="{h}" rx="{radius}" fill="#03060e" opacity=".38" filter="url(#soft)"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}"/>'
    )


def chip(label, x, y):
    w = mono_mid.width(label, 12) + 14
    return (
        f'<rect x="{x}" y="{y - 14}" width="{w:.1f}" height="21" rx="4" fill="#eef0f5" stroke="{LINE}"/>'
        + text(mono_mid, label, x + 7, y + 1, 12, GRAPHITE)
    ), w


def wrap(face, s, size, width):
    words, rows, row = s.split(), [], ""
    for w in words:
        trial = (row + " " + w).strip()
        if face.width(trial, size) > width and row:
            rows.append(row)
            row = w
        else:
            row = trial
    return rows + [row]


# ------------------------------------------------------------- left: the pitch
LX = 72
parts = []
parts.append(
    f'<g transform="translate({LX} 66) scale(1.6)" fill="none" stroke-linecap="round">'
    f'<path d="M4 8.5h11.5" stroke="{ON_DESK}" stroke-width="2.6"/>'
    f'<rect class="mark-hl" x="3" y="15.5" width="22" height="7" rx="1.4" fill="{HIGHLIGHTER}"/>'
    f'<path class="mark-thread" pathLength="1" stroke-dasharray="1" d="M17.5 8.5c6.5 0 8 4 4.5 6.5" stroke="{PEN_DESK}" stroke-width="2.2"/>'
    "</g>"
)
wx = LX + 58
parts.append(text(word, "Trace", wx, 101, 31, ON_DESK, -0.012))
parts.append(text(word_bold, "Verdict", wx + word.width("Trace", 31, -0.012), 101, 31, ON_DESK, -0.012))

HEAD_SIZE = 60
lines = ["Every claim, tied", "to the line that", "proves or breaks it."]
for i, line in enumerate(lines):
    y = 196 + i * 62
    if i == 1:
        a, b = display.offset(line, "the line", HEAD_SIZE, -0.012)
        parts.append(
            f'<rect class="hl-head" x="{LX + a - 6:.1f}" y="{y - 48}" width="{b - a + 12:.1f}" height="60" rx="5" fill="{HIGHLIGHTER}"/>'
        )
        start = line.index("the line")
        parts.append(text(display, line[:start], LX, y, HEAD_SIZE, ON_DESK, -0.012))
        parts.append(text(display, "the line", LX + a, y, HEAD_SIZE, INK, -0.012))
        parts.append(text(display, line[start + 8 :], LX + b, y, HEAD_SIZE, ON_DESK, -0.012))
    else:
        parts.append(text(display, line, LX, y, HEAD_SIZE, ON_DESK, -0.012))
head_width = max(display.width(l, HEAD_SIZE, -0.012) for l in lines)
assert head_width < 520, head_width

pitch = wrap(body, "Reads an agent’s final answer against the evidence it logged on the way there. Every quote or JSON field it cites must match the trace exactly.", 17, 400)
assert len(pitch) == 3, pitch
for i, line in enumerate(pitch):
    parts.append(text(body, line, LX, 368 + i * 25, 17, MUTED))

legend = [
    ("hl", "Highlighter", "what the logged source says"),
    ("red", "Red pen", "a claim the record contradicts"),
    ("green", "Green pen", "a claim the record supports"),
]
for i, (kind, name, meaning) in enumerate(legend):
    y = 472 + i * 34
    if kind == "hl":
        parts.append(f'<rect x="{LX}" y="{y - 15}" width="34" height="21" rx="3" fill="{HIGHLIGHTER}"/>')
        parts.append(text(ui_label, "Aa", LX + 8, y + 1, 13, INK))
    else:
        color = PEN_DESK if kind == "red" else STET_DESK
        parts.append(f'<rect x="{LX}" y="{y - 15}" width="34" height="21" rx="3" fill="{PAPER}"/>')
        parts.append(text(ui_label, "Aa", LX + 8, y + 1, 13, INK))
        if kind == "red":
            parts.append(f'<path d="M{LX + 5} {y - 4}h24" stroke="{PEN_PAPER}" stroke-width="2"/>')
        else:
            parts.append(f'<path d="M{LX + 6} {y + 4}h22" stroke="{STET_PAPER}" stroke-width="2"/>')
    parts.append(text(ui_label, name, LX + 48, y + 1, 15, ON_DESK))
    parts.append(text(body, meaning, LX + 48 + ui_label.width(name, 15) + 10, y + 1, 15, MUTED))


# ----------------------------------------------------- right: the review desk
RX, RW = 676, 540  # record card
AX, AW = 628, 420  # answer card
ROW = 29
MONO_SIZE = 14.5


def record_card(scene, header, source, rows, highlight, y0=60, h=290):
    """rows: [(number or None, text)]; highlight: list of (row index, start text, end text)."""
    out = [card(RX, y0, RW, h)]
    out.append(text(ui_label, header, RX + 22, y0 + 34, 14, GRAPHITE))
    c, _ = chip("M05", RX + 22 + ui_label.width(header, 14) + 10, y0 + 33)
    out.append(c)
    out.append(text(mono, source, RX + RW - 22 - mono.width(source, 12.5), y0 + 34, 12.5, GRAPHITE))
    out.append(f'<path d="M{RX + 70} {y0 + 52}V{y0 + h - 18}" stroke="{LINE}" stroke-width="1.5"/>')
    washes, marks, texts = [], [], []
    top = y0 + 78
    for i, (number, content) in enumerate(rows):
        y = top + i * ROW
        hit = [hl for hl in highlight if hl[0] == i]
        if hit:
            washes.append(f'<rect class="wash-{scene}" x="{RX + 10}" y="{y - 20}" width="{RW - 20}" height="{ROW}" fill="{WASH}"/>')
        for _, start, end in hit:
            a = mono.width(content[: content.index(start)], MONO_SIZE)
            b = mono.width(content[: content.index(end) + len(end)], MONO_SIZE)
            marks.append(
                f'<rect class="hl-{scene}" x="{RX + 82 + a - 2:.1f}" y="{y - 16}" width="{b - a + 4:.1f}" height="22" rx="2" fill="{HIGHLIGHTER}"/>'
            )
        if number is None:
            texts.append(text(mono, content, RX + 82, y, 13, "#8a93a6"))
            continue
        if number:
            texts.append(text(mono, f"{number:04d}", RX + 22, y, MONO_SIZE, "#8a93a6"))
        texts.append(text(mono, content, RX + 82, y, MONO_SIZE, INK))
    fade = f'<rect x="{RX + RW - 70}" y="{y0 + 48}" width="62" height="{h - 60}" fill="url(#fade)"/>'
    body_svg = "".join(out) + f'<g clip-path="url(#clip-{scene})">' + "".join(washes + marks + texts) + "</g>" + fade
    clip = f'<clipPath id="clip-{scene}"><rect x="{RX + 8}" y="{y0 + 48}" width="{RW - 30}" height="{h - 60}"/></clipPath>'
    return clip, body_svg


def stamp(scene, rows, color, cx, cy):
    size, lead = 20, 24
    w = max(stamp_face.width(r, size, 0.04) for r in rows) + 32
    h = 20 + lead * len(rows)
    body_rows = "".join(
        text(stamp_face, r, -stamp_face.width(r, size, 0.04) / 2, -h / 2 + 10 + 18 + i * lead, size, color, 0.04)
        for i, r in enumerate(rows)
    )
    return (
        f'<g class="stamp-{scene}" transform="translate({cx} {cy}) rotate(-6)">'
        f'<g class="stamp-in-{scene}">'
        f'<rect x="{-w / 2:.1f}" y="{-h / 2:.1f}" width="{w:.1f}" height="{h}" rx="6" fill="{DESK}" fill-opacity=".72" stroke="{color}" stroke-width="3"/>'
        f'<rect x="{-w / 2 + 5:.1f}" y="{-h / 2 + 5:.1f}" width="{w - 10:.1f}" height="{h - 10}" rx="3" fill="none" stroke="{color}" stroke-opacity=".45"/>'
        + body_rows
        + "</g></g>"
    )


# Scene A: Kubernetes K35, KEP-5471.
# The lines the saved review cites for KEP-5471, with explicit gaps, as the desk shows them.
assert k_lines[409] == "KEP #5471" and k_lines[405].startswith("Extended toleration operators")
cited = {343, 405, 409}
assert all(any(f"{n:04d} " in e["quote"] for e in k_review["evidence"]) for n in cited)


def excerpt(lines, numbers, width):
    rows, previous = [], None
    for n in numbers:
        if previous is not None and n - previous > 1:
            gap = n - previous - 1
            rows.append((None, f"{gap} line{'s' if gap > 1 else ''} not shown"))
        for i, part in enumerate(wrap(mono, lines[n], MONO_SIZE, width)):
            rows.append((n if i == 0 else 0, part))
        previous = n
    return rows


a_rows = excerpt(k_lines, sorted(cited), RW - 170)  # clear of the right-edge fade
clip_a, rec_a = record_card("a", "Release notes, as fetched", k_source, a_rows, [(0, "New features in Alpha", "New features in Alpha")])
a_y = 372
ans_a = [card(AX, a_y, AW, 132)]
ans_a.append(text(ui_label, "Agent’s final answer", AX + 24, a_y + 34, 14, GRAPHITE))
c, _ = chip("M06", AX + 24 + ui_label.width("Agent’s final answer", 14) + 10, a_y + 33)
ans_a.append(c)
CLAIM_SIZE = 25
ans_a.append(text(ui, K_CLAIM, AX + 24, a_y + 78, CLAIM_SIZE, INK, -0.012))
s0, s1 = ui.offset(K_CLAIM, "stable/GA", CLAIM_SIZE, -0.012)
strike_a = (AX + 24 + s0 - 3, a_y + 69, s1 - s0 + 6)
ans_a.append(
    f'<path class="pen-a" pathLength="1" stroke-dasharray="1" d="M{strike_a[0]:.1f} {strike_a[1]:.1f}h{strike_a[2]:.1f}" stroke="{PEN_PAPER}" stroke-width="2.6" stroke-linecap="round"/>'
)
ans_a.append(text(mono, "Cites K35-S2 lines 405-410", AX + 24, a_y + 110, 12, GRAPHITE))
# Thread: from the struck claim, around the record's left edge, to line 0343.
hl_y = 60 + 78 + 0 * ROW - 5
sy = strike_a[1]
end = (RX + 12, hl_y)
thread_a = (
    f'<circle class="knot-a" cx="{AX}" cy="{sy:.1f}" r="4.5" fill="{PEN_DESK}"/>'
    f'<path class="thread-a" pathLength="1" stroke-dasharray="1" fill="none" stroke="{PEN_DESK}" stroke-width="2.4" stroke-linecap="round" '
    f'd="M{AX} {sy:.1f}C{AX - 34} {sy:.1f} {AX - 30} {hl_y + 44} {AX - 12} {hl_y + 16}S{end[0] - 24:.1f} {end[1]:.1f} {end[0]:.1f} {end[1]:.1f}"/>'
    f'<circle class="knot-a" cx="{end[0]:.1f}" cy="{end[1]:.1f}" r="4.5" fill="{PEN_DESK}"/>'
)
reason_a = wrap(body, k_review["reason"].split(". ")[0] + ".", 15.5, 560)

# Scene B: Berkeley B09, Item 24.
b_row459 = b_lines[459]
split = b_row459.index("removed from")
b_rows = [
    (449, b_lines[449]),
    (450, b_lines[450]),
    (451, b_lines[451]),
    (None, "7 lines not shown"),
    (459, b_row459[:split].rstrip()),
    (0, b_row459[split:]),
]
clip_b, rec_b = record_card(
    "b", "Annotated agenda, as fetched", b_source, b_rows,
    [(4, "Item 24", "Item 24"), (5, "removed", "City Manager.")],
)
b_y = 312
earlier_rows = wrap(body, B_EARLIER, 16, AW - 48)
ans_b = [card(AX, b_y, AW, 150 + len(earlier_rows) * 23)]
ans_b.append(text(ui_label, "Earlier answer", AX + 24, b_y + 34, 14, GRAPHITE))
c, _ = chip("M02", AX + 24 + ui_label.width("Earlier answer", 14) + 10, b_y + 33)
ans_b.append(c)
for i, r in enumerate(earlier_rows):
    y = b_y + 62 + i * 23
    ans_b.append(text(body, r, AX + 24, y, 16, GRAPHITE))
    ans_b.append(
        f'<path class="graphite-b" pathLength="1" stroke-dasharray="1" d="M{AX + 22} {y - 5.5}h{body.width(r, 16) + 4:.1f}" stroke="{GRAPHITE}" stroke-width="1.6"/>'
    )
dy = b_y + 62 + len(earlier_rows) * 23 + 2
ans_b.append(f'<path d="M{AX + 24} {dy}h{AW - 48}" stroke="{LINE}" stroke-dasharray="4 4"/>')
ans_b.append(f'<g class="revised-b">')
ans_b.append(f'<path d="M{AX + 26} {dy + 18}v9a5 5 0 0 0 5 5h9m-4 -4 4 4 -4 4" fill="none" stroke="{STET_PAPER}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
ans_b.append(text(ui_label, "Revised final answer", AX + 50, dy + 33, 14, GRAPHITE))
c, _ = chip("M06", AX + 50 + ui_label.width("Revised final answer", 14) + 10, dy + 32)
ans_b.append(c)
ans_b.append(text(ui, B_FINAL, AX + 24, dy + 70, CLAIM_SIZE, INK, -0.012))
u0, u1 = ui.offset(B_FINAL, "Not adopted", CLAIM_SIZE, -0.012)
ans_b.append("</g>")
under_b = (AX + 24 + u0 - 2, dy + 77, u1 - u0 + 4)
ans_b.append(
    f'<path class="pen-b" pathLength="1" stroke-dasharray="1" d="M{under_b[0]:.1f} {under_b[1]:.1f}h{under_b[2]:.1f}" stroke="{STET_PAPER}" stroke-width="2.6" stroke-linecap="round"/>'
)
hl_b = 60 + 78 + 4 * ROW - 5
by = under_b[1] - 12
end = (RX + 12, hl_b)
thread_b = (
    f'<circle class="knot-b" cx="{AX}" cy="{by:.1f}" r="4.5" fill="{STET_DESK}"/>'
    f'<path class="thread-b" pathLength="1" stroke-dasharray="1" fill="none" stroke="{STET_DESK}" stroke-width="2.4" stroke-linecap="round" '
    f'd="M{AX} {by:.1f}C{AX - 34} {by:.1f} {AX - 30} {hl_b + 44} {AX - 12} {hl_b + 16}S{end[0] - 24:.1f} {end[1]:.1f} {end[0]:.1f} {end[1]:.1f}"/>'
    f'<circle class="knot-b" cx="{end[0]:.1f}" cy="{end[1]:.1f}" r="4.5" fill="{STET_DESK}"/>'
)
reason_b = wrap(body, "The City Manager removed the item, so Council did not authorize the Flock contract on original or modified terms at this meeting.", 15.5, 560)
assert b_review["reason"].startswith("The City Manager removed the item, so Council did not authorize the Flock contract on original or modified terms at this meeting.")
reason_svg_b = "".join(text(body, r, AX + 24, 558 + i * 22, 15.5, MUTED) for i, r in enumerate(reason_b))

# Case rail along the bottom, mirroring the app's run switch.
rail = []
rail.append(f'<path d="M{LX} 600H{W - 64}" stroke="#2c3a5c"/>')
cases = [("a", "Kubernetes", "K35", PEN_DESK, "Contradiction"), ("b", "Berkeley", "B09", STET_DESK, "Supported correction")]
x = LX
for scene, name, run, color, verdict in cases:
    w = 28 + ui_label.width(name, 14) + 8 + mono.width(run, 12) + 16
    hidden = ' opacity="0"' if scene == "b" else ""
    rail.append(f'<rect class="tab-{scene}"{hidden} x="{x}" y="609" width="{w:.1f}" height="26" rx="13" fill="{PAPER}"/>')
    rail.append(f'<circle cx="{x + 16}" cy="622" r="4.5" fill="{color}"/>')
    rail.append(text(ui_label, name, x + 28, 627, 14, MUTED) + text(mono, run, x + 36 + ui_label.width(name, 14), 627, 12, "#7d879c"))
    rail.append(f'<g class="tab-{scene}"{hidden}>' + text(ui_label, name, x + 28, 627, 14, INK) + text(mono, run, x + 36 + ui_label.width(name, 14), 627, 12, GRAPHITE) + "</g>")
    x += w + 8
provenance = f"Saved reviews · {model} · captured 2026-12-11 · every quote verbatim"
rail.append(text(mono, provenance, W - 64 - mono.width(provenance, 12), 627, 12, MUTED))

# ------------------------------------------------------------------ timeline
E = "cubic-bezier(.2,.7,.2,1)"
# Scene visibility: A holds 0–7.4 s, B holds 8.2–15.2 s, crossfades between.
keyframes("scene-a", [(0, 1), (7.4, 1), (8.0, 0), (15.3, 0), (16, 1)], "opacity")
keyframes("scene-b", [(0, 0), (7.6, 0), (8.2, 1), (15.2, 1), (15.8, 0), (16, 0)], "opacity")
animated("scene-a", "scene-a", "linear")
animated("scene-b", "scene-b", "linear")
keyframes("tab-a", [(0, 1), (7.6, 1), (8.0, 0), (15.4, 0), (15.8, 1)], "opacity")
keyframes("tab-b", [(0, 0), (7.6, 0), (8.0, 1), (15.4, 1), (15.8, 0)], "opacity")
for s in "ab":
    animated(f"tab-{s}", f"tab-{s}", "linear")


def sweep(name, t0, t1, reset):
    keyframes(name, [(0, "scale(0,1)"), (t0, "scale(0,1)"), (t1, "scale(1,1)"), (reset, "scale(1,1)"), (reset + .01, "scale(0,1)")], "transform")


def draw(name, t0, t1, reset):
    keyframes(name, [(0, 1), (t0, 1), (t1, 0), (reset, 0), (reset + .01, 1)], "stroke-dashoffset")


def appear(name, t0, t1, reset, low=0):
    keyframes(name, [(0, low), (t0, low), (t1, 1), (reset, 1), (reset + .01, low)], "opacity")


sweep("hl-a", 1.0, 1.7, 8.4)
appear("wash-a", 0.9, 1.3, 8.4)
draw("pen-a", 2.3, 2.9, 8.4)
draw("thread-a", 3.1, 4.0, 8.4)
appear("knot-a", 3.9, 4.1, 8.4)
appear("reason-a", 5.0, 5.5, 8.4)
sweep("hl-b", 9.0, 9.8, 15.9)
appear("wash-b", 8.9, 9.3, 15.9)
draw("graphite-b", 10.1, 10.8, 15.9)
appear("revised-b", 10.9, 11.4, 15.9)
draw("pen-b", 11.5, 12.0, 15.9)
draw("thread-b", 12.2, 13.0, 15.9)
appear("knot-b", 12.9, 13.1, 15.9)
appear("reason-b", 14.0, 14.5, 15.9)
for s, t in (("a", 4.2), ("b", 13.3)):
    reset = 8.4 if s == "a" else 15.9
    keyframes(f"stamp-in-{s}", [(0, "scale(1.5)"), (t, "scale(1.5)"), (t + .3, "scale(1)"), (reset, "scale(1)"), (reset + .01, "scale(1.5)")], "transform")
    appear(f"stamp-{s}", t, t + .22, reset)
for name in [
    "hl-a", "wash-a", "pen-a", "thread-a", "knot-a", "reason-a", "hl-b", "wash-b", "graphite-b", "revised-b",
    "pen-b", "thread-b", "knot-b", "reason-b", "stamp-in-a", "stamp-in-b", "stamp-a", "stamp-b",
]:
    animated(name, name, "cubic-bezier(.3,1.4,.5,1)" if name.startswith("stamp-in") else E)
keyframes("mark-hl", [(0, "scale(1,1)"), (7.6, "scale(1,1)"), (7.8, "scale(0,1)"), (8.3, "scale(1,1)"), (16, "scale(1,1)")], "transform")
animated("mark-hl", "mark-hl", E)

style = (
    "[class^=hl-],[class*=' hl-'],.mark-hl{transform-box:fill-box;transform-origin:0 50%}"
    "[class^=stamp-in-]{transform-box:fill-box;transform-origin:50% 50%}"
    + "".join(css)
    + "@media (prefers-reduced-motion:reduce){*{animation:none!important}}"
)

title = "TraceVerdict: every claim, tied to the line that proves or breaks it"
desc = (
    "An animated review desk built from two saved TraceVerdict runs. Kubernetes K35: the release notes the agent fetched "
    "say New features in Alpha on line 0343, yet its final answer said stable/GA, so the review stamps a contradiction. "
    "Berkeley B09: line 0459 records Item 24 removed from the agenda by the City Manager, and the agent revised its answer "
    "to Not adopted, so the review stamps a supported correction."
)

svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d">
<title id="t">{title}</title>
<desc id="d">{desc}</desc>
<!-- Generated by docs/assets/hero/build.py from traces/k35.json, traces/b09.json and traces/reviews. Do not edit by hand.
  STORYBOARD (single 16 s loop; markup is the finished Kubernetes frame, so a still or reduced-motion view is complete)
  0.0-1.7 s   Kubernetes record (lines 0343, 0405 and 0409, gaps marked): the highlighter sweeps 0343, New features in Alpha
  2.3-2.9 s   the red pen strikes stable/GA in the final answer M06
  3.1-4.1 s   the thread ties the struck claim to the highlighted line
  4.2-5.5 s   the CONTRADICTION stamp lands and the saved reason appears
  7.4-8.2 s   crossfade to Berkeley
  9.0-9.8 s   the highlighter marks Item 24 removed from the agenda by the City Manager on line 0459
  10.1-12.0 s the earlier answer M02 is struck in graphite; the revision M06 is underlined in green
  12.2-14.5 s the thread ties them, the SUPPORTED CORRECTION stamp lands and the reason appears
  15.2-16.0 s crossfade back to the opening frame
-->
<style>{style}</style>
<defs>
<radialGradient id="lift" cx="68%" cy="34%" r="70%"><stop offset="0" stop-color="{LIFT}"/><stop offset="1" stop-color="{DESK}"/></radialGradient>
<pattern id="rule" width="1280" height="29" patternUnits="userSpaceOnUse"><path d="M0 28.5H1280" stroke="#eef0f5" stroke-opacity=".025"/></pattern>
<linearGradient id="fade"><stop offset="0" stop-color="{PAPER}" stop-opacity="0"/><stop offset=".75" stop-color="{PAPER}"/></linearGradient>
<filter id="soft" x="-10%" y="-20%" width="120%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
{clip_a}{clip_b}
@@GLYPHS@@
</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#lift)"/>
<rect width="{W}" height="{H}" rx="22" fill="url(#rule)"/>
<rect x=".75" y=".75" width="{W - 1.5}" height="{H - 1.5}" rx="21.25" fill="none" stroke="#2c3a5c" stroke-width="1.5"/>
{''.join(parts)}
<g class="scene-a">{rec_a}{''.join(ans_a)}{thread_a}{stamp('a', ['CONTRADICTION'], PEN_DESK, 1134, 440)}<g class="reason-a">{''.join(text(body, r, AX + 24, 558 + i * 22, 15.5, MUTED) for i, r in enumerate(reason_a))}</g></g>
<g class="scene-b" opacity="0">{rec_b}{''.join(ans_b)}{thread_b}{stamp('b', ['SUPPORTED', 'CORRECTION'], STET_DESK, 1134, 448)}<g class="reason-b">{reason_svg_b}</g></g>
{''.join(rail)}
</svg>
"""
svg = svg.replace("@@GLYPHS@@", "".join(f'<path id="{k}" d="{d}"/>' for k, d in GLYPHS.items() if d))
(OUT / "hero.svg").write_text(svg, "utf-8")

# The animated mark: the app's BrandMark, drawn on a desk tile.
mark = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144" width="144" height="144" role="img" aria-labelledby="mt">
<title id="mt">TraceVerdict mark: a logged line, a highlighted line, and the reviewer's thread between them</title>
<style>
.hl{{transform-box:fill-box;transform-origin:0 50%;animation:hl 6s cubic-bezier(.2,.7,.2,1) infinite}}
.th{{animation:th 6s cubic-bezier(.2,.7,.2,1) infinite}}
@keyframes hl{{0%,8%{{transform:scale(0,1)}}22%,90%{{transform:scale(1,1)}}96%,100%{{transform:scale(0,1)}}}}
@keyframes th{{0%,24%{{stroke-dashoffset:1}}40%,90%{{stroke-dashoffset:0}}96%,100%{{stroke-dashoffset:1}}}}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}
</style>
<rect width="144" height="144" rx="32" fill="{DESK}"/>
<rect x=".75" y=".75" width="142.5" height="142.5" rx="31.25" fill="none" stroke="#2c3a5c" stroke-width="1.5"/>
<g transform="translate(30 30) scale(3)" fill="none" stroke-linecap="round">
<path d="M4 8.5h11.5" stroke="{ON_DESK}" stroke-width="2.6"/>
<rect class="hl" x="3" y="15.5" width="22" height="7" rx="1.4" fill="{HIGHLIGHTER}"/>
<path class="th" pathLength="1" stroke-dasharray="1" d="M17.5 8.5c6.5 0 8 4 4.5 6.5" stroke="{PEN_DESK}" stroke-width="2.2"/>
</g>
</svg>
"""
(OUT / "mark.svg").write_text(mark, "utf-8")
print(f"hero.svg {len(svg) / 1024:.0f} KiB, mark.svg {len(mark) / 1024:.1f} KiB")
