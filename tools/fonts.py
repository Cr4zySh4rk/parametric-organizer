#!/usr/bin/env python3
"""Writes the TTF subsets in assets/fonts, regular and bold, for the families in src/core/params.js.

Needs fontTools (with brotli, to read woff2) and matplotlib, which ships DejaVu Sans.
The other families come from @fontsource packages: pass their folder as the first argument.
"""
import glob
import sys
from pathlib import Path

import matplotlib
from fontTools import subset
from fontTools.ttLib import TTFont

SOURCE = Path(sys.argv[1] if len(sys.argv) > 1 else "node_modules/@fontsource")
OUT = Path(__file__).resolve().parent.parent / "assets" / "fonts"
# Latin, Greek, and the marks and symbols a parts label is likely to use.
CHARS = [*range(32, 0x180), *range(0x391, 0x3CA), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022,
         0x2032, 0x2033, 0x2190, 0x2191, 0x2192, 0x2193, 0x2300, 0x2264, 0x2265, 0x2B21, 0x2B22, 0x25CF, 0x25CB]
FAMILIES = ["Inter", "Roboto Condensed", "Barlow", "Oswald", "Nunito", "Bitter"]
OFL = "SIL Open Font License 1.1 (https://openfontlicense.org)"


def write(font, name):
    options = subset.Options()
    options.layout_features = []
    options.hinting = False
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=CHARS)
    subsetter.subset(font)
    font.flavor = None
    font.recalcTimestamp = False  # the same input gives the same bytes
    font.save(OUT / name)


OUT.mkdir(parents=True, exist_ok=True)
for weight, dejavu in ((400, "DejaVuSans"), (700, "DejaVuSans-Bold")):
    write(TTFont(f"{matplotlib.get_data_path()}/fonts/ttf/{dejavu}.ttf", recalcTimestamp=False), f"dejavu-sans-{weight}.ttf")

lines = ["# Fonts", "", "Subsets made by `tools/fonts.py`. Each family keeps its own license.", "",
         "| Family | Files | License | Copyright |", "|---|---|---|---|",
         "| DejaVu Sans | `dejavu-sans-400.ttf`, `-700.ttf` | Bitstream Vera license, DejaVu changes public domain "
         "(https://dejavu-fonts.github.io/License.html) | Bitstream, Inc.; DejaVu authors |"]
for family in FAMILIES:
    slug = family.lower().replace(" ", "-")
    for weight in (400, 700):
        found = glob.glob(str(SOURCE / slug / "files" / f"{slug}-latin-{weight}-normal.woff2"))
        if not found:
            sys.exit(f"{family} {weight} not found under {SOURCE}")
        write(TTFont(found[0], recalcTimestamp=False), f"{slug}-{weight}.ttf")
    notice = (SOURCE / slug / "LICENSE").read_text(encoding="utf-8")
    owner = next(line.strip() for line in notice.splitlines() if line.startswith("Copyright"))
    lines.append(f"| {family} | `{slug}-400.ttf`, `-700.ttf` | {OFL} | {owner} |")
dejavu_text = (Path(matplotlib.get_data_path()) / "fonts" / "ttf" / "LICENSE_DEJAVU").read_text(encoding="utf-8")
ofl_text = notice[notice.index("SIL OPEN FONT LICENSE"):]
lines += ["", "## DejaVu license", "", "```", dejavu_text.strip(), "```", "",
          "## SIL Open Font License 1.1 (all other families)", "", "```", ofl_text.strip(), "```"]
(OUT / "LICENSES.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(len(list(OUT.glob("*.ttf"))), "fonts in", OUT)
