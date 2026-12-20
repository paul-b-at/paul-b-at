"""Export ASCII pieces from the portfolio site as SVGs for this README.

Run once, by hand, when the art changes on the site:

    python3 tools/export-art.py <portfolio>/src/components/site/patch-art.ts \
        <path to geist-mono-latin.woff2> crane koi hummingbirds

The pieces are taken as finished from the site; nothing is re-drawn. Each SVG
embeds Geist Mono 600 (SIL Open Font License), cut down to the characters the
pieces use, so the art looks the same as on paulbreburda.at.
"""

import base64
import html
import io
import json
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ADVANCE, PITCH, SIZE = 6, 8, 10  # cell width, row height, font size (px)
INK = {"light": "#111110", "dark": "#babab4"}  # same ink as the site

art_file, font_file, *names = sys.argv[1:]
source = pathlib.Path(art_file).read_text()
pieces = json.loads(re.search(r"export const ART = (\{.*\}) as const;", source, re.S).group(1))

text = "".join(pieces[n][k] for n in names for k in ("art", "dark"))
font = instancer.instantiateVariableFont(TTFont(font_file), {"wght": 600})
options = subset.Options()
options.flavor = "woff2"
options.layout_features = []
subsetter = subset.Subsetter(options)
subsetter.populate(text=text.replace("\n", "") + " ")
subsetter.subset(font)
buffer = io.BytesIO()
font.flavor = "woff2"
font.save(buffer)
face = base64.b64encode(buffer.getvalue()).decode()


def svg(lines: list[str], cols: int, ink: str) -> str:
    width, height = cols * ADVANCE, len(lines) * PITCH
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">',
        "<style>"
        f"@font-face{{font-family:GM;font-weight:600;src:url(data:font/woff2;base64,{face}) format('woff2')}}"
        f"text{{font:600 {SIZE}px GM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:{ink};white-space:pre}}"
        "</style>",
    ]
    for row, line in enumerate(lines):
        if not line.strip():
            continue
        lead = len(line) - len(line.lstrip(" "))
        body = line[lead:].rstrip(" ")
        out.append(
            f'<text x="{lead * ADVANCE}" y="{row * PITCH + 7.55:.2f}" textLength="{len(body) * ADVANCE}" '
            f'lengthAdjust="spacing" xml:space="preserve">{html.escape(body, quote=False)}</text>'
        )
    out.append("</svg>")
    return "\n".join(out) + "\n"


target = pathlib.Path(__file__).resolve().parent.parent / "art"
target.mkdir(exist_ok=True)
for name in names:
    piece = pieces[name]
    for theme, key in (("light", "art"), ("dark", "dark")):
        path = target / f"{name}-{theme}.svg"
        path.write_text(svg(piece[key].split("\n"), piece["cols"], INK[theme]))
        print(path.name, piece["cols"], "x", piece["rows"], path.stat().st_size, "bytes")
