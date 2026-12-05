"""Convert the milestone docx into an RTF .doc Word can open natively."""
from pathlib import Path

from docx import Document

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "Nexlo_Milestone_Status_Report_M1-M4.docx"
OUT = ROOT / "Nexlo_Milestone_Status_Report_M1-M4.doc"


def esc(s: str) -> str:
    out = []
    for ch in s:
        o = ord(ch)
        if ch in ("\\", "{", "}"):
            out.append("\\" + ch)
        elif ch == "\n":
            out.append("\\par ")
        elif o > 127:
            out.append(f"\\u{o}?")
        else:
            out.append(ch)
    return "".join(out)


def para(parts, text, *, bold=False, size=20, center=False, space=100):
    bits = [r"\pard"]
    if center:
        bits.append(r"\qc")
    bits.append(rf"\sa{space}\f0\fs{size}")
    if bold:
        bits.append(r"\b")
    bits.append(" ")
    bits.append(esc(text))
    if bold:
        bits.append(r"\b0")
    bits.append(r"\par")
    parts.append("".join(bits))


def main():
    doc = Document(str(SRC))
    parts = [r"{\rtf1\ansi\deff0{\fonttbl{\f0 Calibri;}}", r"\fs22"]

    for p in doc.paragraphs:
        style = p.style.name if p.style else ""
        text = p.text.strip()
        if not text:
            parts.append(r"\pard\sa60\par")
            continue
        if style.startswith("Heading 1"):
            para(parts, text, bold=True, size=28, space=200)
        elif style.startswith("Heading 2"):
            para(parts, text, bold=True, size=24, space=160)
        elif style.startswith("List"):
            para(parts, "- " + text, size=20, space=80)
        else:
            # Detect title-ish short centered lines from first paragraphs by bold runs
            bold = any(r.bold for r in p.runs if r.text.strip())
            para(parts, text, bold=bold, size=22 if bold else 20, space=100)

    for ti, table in enumerate(doc.tables, 1):
        para(parts, f"Table {ti}", bold=True, size=20)
        for row in table.rows:
            cells = [c.text.replace("\n", " / ").strip() for c in row.cells]
            para(parts, " | ".join(cells), size=16, space=40)
        parts.append(r"\pard\sa120\par")

    parts.append("}")
    OUT.write_bytes("".join(parts).encode("utf-8"))
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
