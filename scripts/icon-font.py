"""Compile the existing Hugeicons outlines for Android. Requires fonttools and skia-pathops."""
import json
from pathlib import Path
import xml.etree.ElementTree as ET

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import SVGPath

ROOT = Path(__file__).resolve().parents[1]
icons = json.loads((ROOT / 'src/data/hugeicons.json').read_text())
moods = 'happy okay sad worried angry proud tired shy relieved mixed'.split()
dock = 'home chat plan game book'.split()
units = 2400
baseline = 1920


def outline(xml, weight):
    # Stroke subpaths before merging so round caps and open contours survive.
    merged = pathops.Path()
    for element in ET.fromstring('<svg>' + xml + '</svg>'):
        part = pathops.Path()
        SVGPath.fromstring(ET.tostring(element)).draw(part.getPen())
        cap = (pathops.LineCap.SQUARE_CAP if element.get('stroke-linecap') == 'square'
               else pathops.LineCap.ROUND_CAP)
        part = part.transform(100, 0, 0, -100, 0, baseline)
        part.stroke(weight, cap, pathops.LineJoin.ROUND_JOIN, 4)
        part.convertConicsToQuads(0.25)
        merged.addPath(part)
    merged.simplify(clockwise=True)
    pen = TTGlyphPen(None)
    merged.draw(Cu2QuPen(pen, 0.5))
    glyph = pen.glyph()
    glyph.recalcBounds(None)
    return glyph


glyphs = {'.notdef': TTGlyphPen(None).glyph()}
codes = {}
metrics = {'.notdef': (units, 0)}
for width, names in [(190, sorted(icons)), (155, moods), (170, moods), (180, dock), (235, dock)]:
    for name in names:
        key = f'{name}_{width}'
        codes[key] = 0xE000 + len(codes)
        glyphs[key] = outline(icons[name], width)
        metrics[key] = (units, glyphs[key].xMin)

font = FontBuilder(units, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap({code: name for name, code in codes.items()})
font.setupGlyf(glyphs)
font.setupHorizontalMetrics(metrics)
font.setupHorizontalHeader(ascent=baseline, descent=baseline - units)
font.setupNameTable({'familyName': 'NibloftIcons', 'styleName': 'Regular',
                     'copyright': 'Copyright (c) 2025 Hugeicons. MIT license.'})
font.setupOS2(sTypoAscender=baseline, sTypoDescender=baseline - units,
              usWinAscent=baseline, usWinDescent=units - baseline)
font.setupPost()
font.font.recalcTimestamp = False
font.font['head'].created = font.font['head'].modified = 3850070400
font.save(ROOT / 'assets/NibloftIcons.ttf')
(ROOT / 'src/data/icon-codes.json').write_text(json.dumps(codes, indent=2) + '\n', newline='\n')
