"""Press Start 2P's accented letters with full-size bodies: each is the plain letter, untouched, plus a pixel
accent above it (or a cedilla below). Writes a small font with only these letters (src/fonts/…-accents.woff2)."""
import sys, unicodedata
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools import subset
SRC, OUT = sys.argv[1], sys.argv[2]
U = 125  # one pixel in font units
# accent shapes on a 7-column grid: rows listed top to bottom, '#' = pixel
ACC = {
  'acute':      ['....#..', '...#...'],
  'grave':      ['..#....', '...#...'],
  'circumflex': ['...#...', '..#.#..'],
  'diaeresis':  ['..#.#..'],
  'tilde':      ['..##.#.', '.#.##..'],
}
MARK = {'́': 'acute', '̀': 'grave', '̂': 'circumflex', '̈': 'diaeresis', '̃': 'tilde'}
t = TTFont(SRC); gs = t.getGlyphSet(); cm = t.getBestCmap(); glyf = t['glyf']
done = []
targets = 'ÀÁÂÃÄÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝŸàáâãäèéêëìíîïñòóôõöùúûüýÿÇç'
for ch in targets:
    if ord(ch) not in cm: continue
    d = unicodedata.normalize('NFD', ch); base, marks = d[0], d[1:]
    if base == 'i': base = 'ı'                       # accents replace the dot
    if ord(base) not in cm: continue
    rec = DecomposingRecordingPen(gs); gs[cm[ord(base)]].draw(rec)
    pen = TTGlyphPen(None); rec.replay(pen)
    def px(x, y):                                    # pixel column x, pixel row y (row 0 = 0..125 units)
        pen.moveTo((x * U, y * U)); pen.lineTo((x * U, (y + 1) * U)); pen.lineTo(((x + 1) * U, (y + 1) * U)); pen.lineTo(((x + 1) * U, y * U)); pen.closePath()
    top = 9 if base.isupper() else 7                 # caps reach row 7, lowercase row 5; one empty row, then the accent
    shift = 0 if base not in 'IıY' else 0
    for m in marks:
        if m == '̧':                            # cedilla, under the letter
            px(3, 0); px(2, -1); px(3, -1)
            continue
        rows = ACC[MARK[m]]
        for k, row in enumerate(rows):
            y = top + len(rows) - 1 - k
            for x, c in enumerate(row):
                if c == '#': px(x + shift, y)
    name = cm[ord(ch)]
    glyf[name] = pen.glyph(); done.append(ch)
t['head'].yMax = max(t['head'].yMax, 11 * U)
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = []; opts.name_IDs = ['*']; opts.notdef_outline = True
sub = subset.Subsetter(opts); sub.populate(unicodes=[ord(c) for c in done]); sub.subset(t)
for rec in t['name'].names:
    if rec.nameID in (1, 4, 16): rec.string = 'Press Start 2P Accents'
    if rec.nameID == 6: rec.string = 'PressStart2P-Accents'
t.flavor = 'woff2'; t.save(OUT)
print(len(done), 'letters:', ''.join(done))
