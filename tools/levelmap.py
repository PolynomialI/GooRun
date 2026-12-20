# Draws a level map from tools/levelmap.mjs's JSON: rows run down in strips, side by side.
import json, sys
from PIL import Image, ImageDraw
j = json.load(open(sys.argv[1]))
rows = j['rows']; N = len(rows)
CELL = 9; STRIP = 120; GAPX = 18
maxc = max(len(r['t']) for r in rows)
W = maxc * CELL
nstrips = (N + STRIP - 1) // STRIP
img = Image.new('RGB', (nstrips * (W + GAPX) + GAPX, min(N, STRIP) * CELL + 30), (40, 26, 51))
d = ImageDraw.Draw(img)
COL = {0: None, 1: (240, 200, 190), 2: (80, 220, 240), 3: (255, 150, 80), 4: (110, 70, 120), 5: (190, 230, 255),
       6: (200, 160, 255), 7: (200, 160, 255), 8: (220, 170, 110), 9: (255, 120, 180), 10: (120, 255, 180), 11: (120, 120, 140)}
def xy(r, c, C):
  s = r // STRIP; y = (r % STRIP) * CELL + 24
  # floor face centred: shift columns so column 0..lanes-1 sits in the middle
  x0 = GAPX + s * (W + GAPX) + (W - C * CELL) // 2
  return x0, y
for r, row in enumerate(rows):
  C = len(row['t']); x0, y = xy(r, 0, C)
  for c, t in enumerate(row['t']):
    cc = (c + C // 2 - row['lanes'] // 2) % C  # floor in the middle
    col = COL.get(t)
    if col: d.rectangle([x0 + cc * CELL, y, x0 + cc * CELL + CELL - 2, y + CELL - 2], fill=col if not row['drum'] else (col[0] // 2 + 60, col[1] // 2 + 60, col[2] // 2 + 100))
  if r == 0 or rows[r - 1]['s'] != row['s']:
    d.text((x0 - 2, y - 10), row['s'], fill=(200, 200, 255))
  for k in range(1, C // row['lanes'] + 1):
    xx = x0 + ((k * row['lanes'] + C // 2 - row['lanes'] // 2) % C) * CELL - 1
    d.line([xx, y, xx, y + CELL - 1], fill=(70, 50, 85))
for (r, c, k) in j['items']:
  C = len(rows[r]['t']); x0, y = xy(r, c, C); cc = (c + C // 2 - rows[r]['lanes'] // 2) % C
  colr = {1: (90, 140, 255), 2: (255, 215, 0), 3: (255, 255, 255), 4: (255, 60, 60), 5: (255, 60, 60)}[k]
  d.ellipse([x0 + cc * CELL + 1, y + 1, x0 + cc * CELL + CELL - 3, y + CELL - 3], fill=colr)
for r in j['checks'] + ([j['finish']] if j['finish'] >= 0 else []):
  C = len(rows[r]['t']); x0, y = xy(r, 0, C)
  d.line([x0, y, x0 + C * CELL, y], fill=(120, 255, 120) if r != j['finish'] else (255, 120, 255), width=2)
for (r, c, g) in j['route']:
  ri = int(r)
  if ri >= N: continue
  C = len(rows[ri]['t']); x0, y = xy(ri, 0, C); cc = (c + C // 2 - rows[ri]['lanes'] // 2) % C
  yy = y + (r - ri) * CELL
  d.point((x0 + cc * CELL, yy), fill=(20, 20, 20) if g else (255, 80, 80))
d.text((6, 4), f"{j['name']}  {j['title']}  {N} rows", fill=(255, 255, 255))
img.save(sys.argv[2])
