# One-off (Dec 21): the owner asked for no square tunnels (pentagon at the least) and an octagon
# first level. 12-column square rows are kept as they are in a hexagon (also 12 columns); the
# first level and the menu levels are widened to the octagon's 16 columns. Bends that went to a
# hexagon now go to the round 12-sided tunnel, so the change of shape still shows.
import re, sys, glob
ROW = re.compile(r"^([#.\^>~*\[\]%ABmo:'gGrbLhHq ]+?)(\s+x\d+)?(\s*//.*)?$")
ITEM_BASE = {'o': '#', 'g': '#', 'r': '#', 'b': '#', 'L': '#', 'h': '#', ':': '.', "'": '.', 'G': '.', 'H': '.', 'q': '%'}
def widen(chars):  # 12 -> 16 columns: each face's first lane doubles
    out = []
    for j in range(16):
        src = j * 12 // 16
        ch = chars[src]
        first = (j == 0) or ((j - 1) * 12 // 16 != src)
        out.append(ch if first else ITEM_BASE.get(ch, ch))
    s = ''.join(out)
    return ' '.join(s[i:i + 2] for i in range(0, 16, 2))
def colmap(c): return min(15, round(int(c) * 16 / 12 + (0 if int(c) % 3 == 0 else 0)))  # src c -> first dst col
def colmap(c):
    c = int(c)
    return next(j for j in range(16) if j * 12 // 16 == c)
def convert(path, to_oct):
    lines = open(path).read().split('\n')
    base_square = any(re.match(r'^shape\s+square', l) for l in lines)
    if not base_square: return False
    out = []
    in_dir = False
    for l in lines:
        st = l.strip()
        if re.match(r'^shape\s+square', st): out.append(re.sub('square', 'oct' if to_oct else 'hex', l)); continue
        if st.startswith('!morph hex') and not to_oct: out.append(l.replace('!morph hex', '!morph round12')); continue
        if st.startswith('!morph square'): out.append(l.replace('!morph square', '!morph oct' if to_oct else '!morph hex')); continue
        if st.startswith('!shape square'): out.append(l.replace('!shape square', '!shape oct' if to_oct else '!shape hex')); continue
        if to_oct:
            if st.startswith('!morph'): raise SystemExit(f'{path}: a 12-column bend in a level going to the octagon: {st}')
            if re.match(r'^(start|!check)\b', st): out.append(re.sub(r'col=(\d+)', lambda m: 'col=%d' % colmap(m.group(1)), l)); continue
            m = ROW.match(st)
            if m and st and not st.startswith('!') and not re.match(r'^(title|speed|sky|shape|start|pattern|run|wear)\b', st):
                chars = m.group(1).replace(' ', '')
                if len(chars) == 12:
                    ind = l[:len(l) - len(l.lstrip())]
                    out.append(ind + widen(chars) + (m.group(2) or '') + (m.group(3) or '')); continue
        out.append(l)
    open(path, 'w').write('\n'.join(out))
    return True
oct_levels = ["levels/menu/closet.txt"]
n = 0
for p in oct_levels:
    if convert(p, p in oct_levels): n += 1
print('converted', n)
