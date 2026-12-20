# One-off level rework (owner's request, Dec 20): long stretches of plain filler tunnel become
# generated stretches (src/sim/gen.js) with noise-worn fields, wandering routes and breaks, many of
# them in another tunnel shape. Difficulty rises through each world and across worlds.
# Run: python3 tools/regen.py [w1 w2 ...]   (rewrites levels/w*/n.txt in place; git keeps the old ones)
import re, sys, os
ROOT = os.path.join(os.path.dirname(__file__), '..')
# per world: the shapes its generated stretches use (in turn) and the field tile
WORLD = {
  1: dict(shapes=['square', 'hex', 'square', 'round12'], skin='#'),
  2: dict(shapes=['round12', 'hex', 'oct', 'round12'], skin='#'),
  3: dict(shapes=['oct', 'round16', 'hex', 'oct'], skin='*'),
  4: dict(shapes=['pent', 'hex', 'pent', 'oct'], skin='#'),
  5: dict(shapes=['round16', 'pent', 'oct', 'round12'], skin='#'),
}
COLS = {'square': 12, 'hex': 12, 'round12': 12, 'oct': 16, 'round16': 16, 'pent': 10}
FILL_RE = re.compile(r'^(run open x(\d+)|### ### ### ###\s+x(\d+))\s*(//.*)?$')

def params(w, n, slot):
  h = min(1.0, (w - 1) / 5 + (n - 1) / 36 + slot * 0.04)   # 0 at w1/1 .. ~1 at w5/8
  p = dict(
    fill=round(0.64 - 0.30 * h, 2),
    width=3 if h < 0.22 else 2 if h < 0.62 else 1,
    wiggle=round(0.3 + 0.55 * h, 2),
    gaps=round(0.25 + 0.6 * h, 2),
    maxgap=2 if h < 0.35 else 3,
    scale=[3, 2.5, 3.5, 2][(n + slot) % 4],
    drops=4,
  )
  if w in (2, 5) and slot % 2 == 1: p['spiral'] = [1, -1, 2, -2][(n + slot) % 4]   # helix routes
  if w == 2 and slot % 2 == 0: p['fill'] = round(max(0.12, p['fill'] - 0.25), 2)    # thin ribbons over the water
  return p

def convert(path, w, n):
  lines = open(path).read().split('\n')
  if not any(l.startswith('shape') and l.split()[1] == 'square' for l in lines): return 0
  out, slot, in_spot, in_drum, seen_row, prev = [], 0, False, False, False, ''
  for l in lines:
    s = l.strip()
    if s.startswith('!spot'): in_spot = True
    if s.startswith('!endspot'): in_spot = False
    if s.startswith('!drum'): in_drum = True
    if s.startswith('!enddrum'): in_drum = False
    m = FILL_RE.match(s)
    N = int(m.group(2) or m.group(3)) if m else 0
    if m and N >= 16 and seen_row and not in_spot and not in_drum and not prev.startswith('!hint'):
      cfg = WORLD[w]; shape = cfg['shapes'][slot % len(cfg['shapes'])]
      p = params(w, n, slot); seed = w * 1000 + n * 37 + slot * 7 + 1
      kv = ' '.join(f'{k}={v}' for k, v in p.items())
      skin = cfg['skin'] if shape not in ('square',) else '#'
      C = COLS[shape]
      out.append(f'// generated stretch ({shape}): was {s}')
      # the stretch keeps the filler's exact length, so beat tiles and drums later in the level keep
      # their timing; a shape change needs room for its transition rows
      if N < 30: shape = 'square'
      C = COLS[shape]; skin = cfg['skin'] if shape != 'square' else '#'
      if shape == 'square':
        out.append(f'!gen rows={N} seed={seed} {kv}' + (f' skin={skin}' if skin != '#' else ''))
      elif C == 12:
        out += [f'!morph {shape} 6', '############  x6', f'!gen rows={N - 12} seed={seed} {kv}' + (f' skin={skin}' if skin != '#' else ''),
                '!morph square 6', '############  x6']
      else:
        out += ['############  x2', '............', f'!shape {shape}', f'!gen rows={N - 7} seed={seed} {kv}' + (f' skin={skin}' if skin != '#' else ''),
                '.' * C, '!shape square', '############  x3']
      slot += 1
    else:
      out.append(l)
    if s and not s.startswith('//') and not s.startswith('!') and not s.split()[0] in ('title', 'speed', 'sky', 'shape', 'start', 'pattern'):
      seen_row = True
    if s: prev = s
  open(path, 'w').write('\n'.join(out))
  return slot

worlds = [int(a[1:]) for a in sys.argv[1:]] or [1, 2, 3, 4, 5]
for w in worlds:
  for n in range(1, 9):
    p = os.path.join(ROOT, 'levels', f'w{w}', f'{n}.txt')
    print(f'w{w}/{n}: {convert(p, w, n)} stretches')
