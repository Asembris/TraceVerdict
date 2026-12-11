"""Create the pinned excerpts from the downloaded originals. Uses bs4 and PyMuPDF."""
import hashlib
import json
import re
import sys
from pathlib import Path

import fitz
from bs4 import BeautifulSoup


HERE = Path(__file__).resolve().parent
HEADINGS = {"h2", "h3", "h4"}
# Feature-name fallbacks for release notes that omit the KEP reference.
FEATURE_NAMES = {
    "3973": r"pod replacement policy.*deployments|deployments.*pod replacement policy",
    "4680": r"resource health status",
    "4802": r"graceful node shutdown.*windows|windows.*graceful node shutdown",
}
PDF_RANGES = {
    "B1014": [(3, None, None)],
    "B1028": [(13, "Action Calendar – Public Hearings", None), (14, None, "Information Reports")],
    "B1110": [(6, "Action Calendar – Public Hearings", None), (7, None, None)],
}


def compact(text):
    return " ".join(text.split())


def text_of(tag):
    return compact(tag.get_text())


def clean(lines):
    return [line for raw in lines if (line := compact(raw))]


def council_proposals(soup, items):
    paragraphs = soup.select("main p")
    out = [text_of(soup.select_one("main h1"))]
    for item in items:
        paragraph = next(p for p in paragraphs if re.match(rf"^{item}\.\s*-", text_of(p)))
        for br in paragraph.find_all("br"):
            br.replace_with("\n")
        lines = clean(paragraph.get_text().splitlines())
        end = next((i for i, line in enumerate(lines) if line.startswith("Contact:")), len(lines))
        out.extend(lines[:end])
    return out


def council_actions(path, case):
    out = []
    with fitz.open(path) as pdf:
        for page, lower, upper in PDF_RANGES[case]:
            text = pdf[page - 1].get_text()
            if lower:
                text = text[text.index(lower):]
            if upper:
                text = text[:text.index(upper)]
            out += [f"[Original PDF page {page}]", *clean(text.splitlines())]
    return out


def kubernetes_sections(soup, items, side):
    main = soup.select_one("main")
    heading = main.select_one("h1")
    out = [text_of(heading)]
    found = set()
    # Include a coverage qualifier as published in the initial document or announcement.
    qualifier = re.compile(r"may change before|not (?:a commitment|an exhaustive)|for a full list|full details", re.I)
    out.extend([text_of(p) for p in main.select("p") if qualifier.search(text_of(p))][:3])
    parents = {}
    last_context = None
    for section in main.select("h2, h3, h4"):
        level = int(section.name[1])
        parents = {depth: label for depth, label in parents.items() if depth < level}
        title = text_of(section)
        body = []
        links = []
        for node in section.next_siblings:
            if not getattr(node, "name", None):
                continue
            if node.name in HEADINGS:
                break
            if text := text_of(node):
                body.append(text)
            links.extend(a.get("href", "") for a in node.find_all("a"))
        section_text = " ".join([title, *body, *links])
        ids = set(re.findall(r"(?:KEP[- #]+|enhancements/(?:issues/|pull/)?)\s*(\d+)", section_text, re.I))
        matches = {
            item for item in items if item[4:] in ids or (
                side == "after" and item[4:] in FEATURE_NAMES and re.search(FEATURE_NAMES[item[4:]], title, re.I)
            )
        }
        if matches:
            context = tuple(parents.values())
            if context != last_context:
                out.extend(context)
                last_context = context
            out.extend([title, *body])
            found.update(matches)
        parents[level] = title
    return out, [item for item in items if item not in found]


def capture(case, side, originals):
    url = case[side]
    suffix = "pdf" if url.endswith(".pdf") else "html"
    path = originals / f"{case['id']}-{side}.{suffix}"
    raw = path.read_bytes()
    missing = []
    if suffix == "pdf":
        lines = council_actions(path, case["id"])
    else:
        soup = BeautifulSoup(raw.decode("utf-8"), "html.parser")
        if case["family"] == "berkeley":
            lines = council_proposals(soup, case["items"])
        else:
            lines, missing = kubernetes_sections(soup, case["items"], side)
    if not lines or (missing and side == "before"):
        raise ValueError(f"Incomplete initial selection for {case['id']}: {missing}")
    text = "".join(f"{i:04d} {line}\n" for i, line in enumerate(lines, 1))
    return {
        "source_id": f"{case['id']}-{'S1' if side == 'before' else 'S2'}",
        "url": url,
        "original_sha256": hashlib.sha256(raw).hexdigest(),
        "snapshot_sha256": hashlib.sha256(text.encode()).hexdigest(),
        "unmatched_items": missing,
        "text": text,
    }


if __name__ == "__main__":
    originals = Path(sys.argv[1])
    out = HERE / "sources"
    out.mkdir(exist_ok=True)
    for case in json.loads((HERE / "cases.json").read_text(encoding="utf-8")):
        for side in ("before", "after"):
            record = capture(case, side, originals)
            path = out / f"{case['id']}-{side}.json"
            with path.open("x", encoding="utf-8", newline="\n") as output:
                output.write(json.dumps(record, ensure_ascii=False, indent=2) + "\n")
            print(path.name, len(record["text"]), "characters", record["unmatched_items"])
