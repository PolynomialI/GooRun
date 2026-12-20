# One-off, after regen.py: the shorter plain stretches (6-15 rows) left between set pieces get worn
# too: a wide safe band round the floor, and the walls and ceiling eaten into by noise. Keeps each
# stretch's exact length. Run: python3 tools/regen3.py [w1 ...]
import re, sys, os
ROOT = os.path.join(os.path.dirname(__file__), '..')
FILL_RE = re.compile(r'^(run open x(\d+)|### ### ### ###\s+x(\d+))\s*(//.*)?$')
def convert(path, w, n):
  lines = open(path).read().split('\n')
  out, k, in_spot, in_drum, seen_row, prev, shape = [], 0, False, False, False, '', 'square'
  for l in lines:
    s = l.strip()
    if s.startswith('shape'): shape = s.split()[1]
    if s.startswith('!shape') or s.startswith('!morph'): shape = s.split()[1]
    if s.startswith('!spot'): in_spot = True
    if s.startswith('!endspot'): in_spot = False
    if s.startswith('!drum'): in_drum = True
    if s.startswith('!enddrum'): in_drum = False
    m = FILL_RE.match(s)
    N = int(m.group(2) or m.group(3)) if m else 0
    if m and 6 <= N < 16 and shape == 'square' and seen_row and not in_spot and not in_drum and not prev.startswith('!hint') and not prev.startswith('!check'):
      h = min(1.0, (w - 1) / 5 + (n - 1) / 36)
      seed = w * 5000 + n * 101 + k * 13 + 5
      out.append(f'!gen rows={N} seed={seed} fill={round(0.72 - 0.2 * h, 2)} width=5 wiggle=0.15 gaps=0 funnel=0 edge=1 scale={[2, 2.5, 3][k % 3]} drops=0   // worn: was {s}')
      k += 1
    else:
      out.append(l)
    if s and not s.startswith('//') and not s.startswith('!') and s.split()[0] not in ('title', 'speed', 'sky', 'shape', 'start', 'pattern'):
      seen_row = True
    if s: prev = s
  open(path, 'w').write('\n'.join(out))
  return k
worlds = [int(a[1:]) for a in sys.argv[1:]] or [1, 2, 3, 4, 5]
for w in worlds:
  print(' '.join(f'w{w}/{n}:{convert(os.path.join(ROOT, "levels", f"w{w}", f"{n}.txt"), w, n)}' for n in range(1, 9)))
