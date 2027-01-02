"""Writes the outlines of the letters in the name to src/site/letters.ts, so that they can be built as solid walls.

Needs fonttools, brotli and skia-pathops. Run it from the project folder: python scripts/letters.py
"""
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

FONT = 'node_modules/@fontsource-variable/hepta-slab/files/hepta-slab-latin-wght-normal.woff2'
WEIGHT = 600

font = instantiateVariableFont(TTFont(FONT), {'wght': WEIGHT})
em = font['head'].unitsPerEm
removeOverlaps(font, [font.getBestCmap()[ord(c)] for c in set('DhruvShah')])
glyphs, names = font.getGlyphSet(), font.getBestCmap()


def outline(letter):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[names[ord(letter)]].draw(pen)
    out = []
    for name, points in pen.value:
        if name == 'qCurveTo':
            # Several curves in a row leave out the points between them.
            *off, end = points
            for i, p in enumerate(off):
                q = end if i == len(off) - 1 else tuple((a + b) / 2 for a, b in zip(p, off[i + 1]))
                out.append(('Q', p, q))
        elif name != 'closePath':
            out.append(({'moveTo': 'M', 'lineTo': 'L', 'curveTo': 'C'}[name], *points))
    return ' '.join(c + ' '.join(f'{v / em:.4f}'.rstrip('0').rstrip('.') for p in points for v in p) for c, *points in out)


letters = sorted(set('DhruvShah'))
body = '\n'.join(f"  {c}: '{outline(c)}'," for c in letters)
with open('src/site/letters.ts', 'w') as f:
    f.write(f'''// Made by scripts/letters.py from Hepta Slab at weight {WEIGHT} (SIL Open Font License). One unit is the size of the type,
// and y = 0 is the line that the letters stand on.
export const letters: Record<string, string> = {{
{body}
}}
''')
print({c: round(glyphs[names[ord(c)]].width / em, 4) for c in letters})
