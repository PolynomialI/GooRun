'use strict';
// World palettes and sky settings. Colours are linear-ish sRGB 0..1 (no gamma pipeline; tuned by eye).
// Each world has a base look (a level with sky time=0.5) plus "early" and "late" looks; a level's
// `sky time=…` blends towards them (0 = early, 1 = late), and `clouds=…` sets the cloud cover.

function hex(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// moon: 0 sun, 1 full moon, 2 crescent moon, 3 no disc (a storm hides it)
// tileStyle: [glass (sky reflection), edge glow]; islands: [squash min, squash max, size, distance]
const WORLDS = [
  null,
  {
    name: 'Sunset Candy',
    bloom: [0.22, 0.3], bloomKnee: 0.88, rays: 0.35, // glow strength (near, wide) and how bright a pixel must be to glow (post.js)
    zenith: hex('#6c4a9a'), upper: hex('#d873a6'), horizon: hex('#ffad86'), below: hex('#e49ac0'), deep: hex('#8a5c9c'),
    sunCol: hex('#ffe3ad'), sunEl: 0.07, sunAz: 0.26, sunSize: 0.075, glow: 1.0,
    cloudCol: hex('#ffd3e2'), cloudShade: hex('#b083c4'),
    tileBase: hex('#fff3e2'), tileAccent: hex('#f0627f'), tileSeam: hex('#b9506c'), tileStyle: [0, 0],
    memCol: hex('#ff5f93'), memDone: hex('#ffe28a'),
    islandTop: hex('#fff0f3'), islandRock: hex('#d58fb8'), islandRock2: hex('#8a64a6'), islands: [0.8, 1.3, 1, 1],
    fog: [26, 150],
    stars: 0.35, aurora: 0.0, specks: 0.0, lightning: 0.0, moon: 0, bands: 0,
    early: { zenith: hex('#5f62b0'), upper: hex('#e58fb8'), horizon: hex('#ffc79a'), sunEl: 0.2, sunCol: hex('#fff0cc'), stars: 0.1 },
    late: { zenith: hex('#4a2f7a'), upper: hex('#c45a98'), horizon: hex('#ff8f70'), sunEl: 0.0, sunCol: hex('#ffc890'), stars: 0.6 },
  },
  {
    name: 'Lagoon Dusk',
    bloom: [0.35, 0.4], bloomKnee: 0.8, rays: 0.22, // glow strength (near, wide) and how bright a pixel must be to glow (post.js)
    zenith: hex('#2c2266'), upper: hex('#6448a6'), horizon: hex('#46cbbd'), below: hex('#3a8fa6'), deep: hex('#262a68'),
    sunCol: hex('#f0fff2'), sunEl: 0.13, sunAz: -0.32, sunSize: 0.055, glow: 0.62,
    cloudCol: hex('#a3e8de'), cloudShade: hex('#5a55a8'),
    tileBase: hex('#aef0ff'), tileAccent: hex('#ff8a8a'), tileSeam: hex('#ff6f8e'), tileStyle: [0, 0],
    memCol: hex('#ff7f6e'), memDone: hex('#fff0a8'),
    islandTop: hex('#cdf4e8'), islandRock: hex('#5a78b8'), islandRock2: hex('#38387e'), islands: [1.6, 2.6, 0.75, 1],
    fog: [24, 145],
    stars: 0.55, aurora: 0.0, specks: 1.0, lightning: 0.0, moon: 1, bands: 0,
    early: { zenith: hex('#3d3488'), upper: hex('#7a62bc'), horizon: hex('#63dccb'), sunEl: 0.2, stars: 0.3 },
    late: { zenith: hex('#1d1650'), upper: hex('#4f3690'), horizon: hex('#2fb1a8'), sunEl: 0.08, stars: 0.8 },
  },
  {
    name: 'Aurora Night',
    bloom: [0.45, 0.55], bloomKnee: 0.72, rays: 0.12, // glow strength (near, wide) and how bright a pixel must be to glow (post.js)
    zenith: hex('#060a22'), upper: hex('#11204e'), horizon: hex('#2e4f8e'), below: hex('#1d2d62'), deep: hex('#0a1030'),
    sunCol: hex('#dfe9ff'), sunEl: 0.3, sunAz: 0.42, sunSize: 0.045, glow: 0.45,
    cloudCol: hex('#6a84c4'), cloudShade: hex('#1f2d60'),
    tileBase: hex('#b4cdee'), tileAccent: hex('#eef6ff'), tileSeam: hex('#4a68a6'), tileStyle: [0, 0],
    memCol: hex('#7af0c8'), memDone: hex('#f0a8ff'),
    islandTop: hex('#f6f9ff'), islandRock: hex('#4a5f8f'), islandRock2: hex('#222d58'), islands: [1.4, 2.2, 1, 1],
    fog: [24, 140],
    stars: 1.0, aurora: 1.0, specks: 0.0, lightning: 0.0, moon: 2, bands: 0,
    early: { horizon: hex('#3c62a4'), upper: hex('#16285c'), aurora: 0.7, stars: 0.8 },
    late: { horizon: hex('#22407a'), upper: hex('#0c1940'), aurora: 1.25, stars: 1.2 },
  },
  {
    name: 'Citrus Noon',
    bloom: [0.2, 0.28], bloomKnee: 0.9, rays: 0.4, // glow strength (near, wide) and how bright a pixel must be to glow (post.js)
    zenith: hex('#2a7fe0'), upper: hex('#52b0ff'), horizon: hex('#ffe08a'), below: hex('#c4e6ff'), deep: hex('#78b2ea'),
    sunCol: hex('#fff7dc'), sunEl: 0.5, sunAz: 0.18, sunSize: 0.035, glow: 0.75,
    cloudCol: hex('#ffffff'), cloudShade: hex('#9cc6ee'),
    tileBase: hex('#ffe08a'), tileAccent: hex('#ff9a3c'), tileSeam: hex('#d0662a'), tileStyle: [0, 0],
    memCol: hex('#8fd94a'), memDone: hex('#ff9a3c'),
    islandTop: hex('#a3e374'), islandRock: hex('#e8c27c'), islandRock2: hex('#b38a52'), islands: [0.7, 1.1, 1.45, 0.72],
    fog: [32, 175],
    stars: 0.0, aurora: 0.0, specks: 0.0, lightning: 0.0, moon: 0, bands: 0,
    early: { zenith: hex('#3d93ec'), horizon: hex('#fff0b0'), sunEl: 0.36 },
    late: { zenith: hex('#1f78d8'), horizon: hex('#ffd36e'), sunEl: 0.62 },
  },
  {
    name: 'Neon Storm',
    bloom: [0.55, 0.42], bloomKnee: 0.68, rays: 0.12, // glow strength (near, wide) and how bright a pixel must be to glow (post.js)
    zenith: hex('#170a2c'), upper: hex('#5c1c74'), horizon: hex('#ff4fb2'), below: hex('#1f5c88'), deep: hex('#0a0e28'),
    sunCol: hex('#ff9be6'), sunEl: 0.16, sunAz: -0.28, sunSize: 0.0, glow: 0.45,
    cloudCol: hex('#6a46a0'), cloudShade: hex('#1c1236'),
    tileBase: hex('#2c2644'), tileAccent: hex('#3ff0ff'), tileSeam: hex('#ff4fd8'), tileStyle: [0.8, 1],
    memCol: hex('#3ff0ff'), memDone: hex('#ff4fd8'),
    islandTop: hex('#3c2c5e'), islandRock: hex('#2a1f46'), islandRock2: hex('#120c24'), islands: [1.8, 3.0, 1, 1],
    fog: [22, 135],
    stars: 0.2, aurora: 0.0, specks: 0.0, lightning: 1.0, moon: 3, bands: 1,
    early: { horizon: hex('#ff6fc2'), lightning: 0.6 },
    late: { horizon: hex('#e0369a'), zenith: hex('#10061f'), lightning: 1.4 },
  },
];

// The world a level belongs to: w<n>/… levels by name, others by `sky world=n` (default 1).
function worldOf(level) {
  const m = /^w(\d)\//.exec(level && level.name || '');
  if (m) return +m[1];
  const w = level && level.sky && +level.sky.world;
  return w >= 1 && w <= 5 ? w : 1;
}

// The look for one level: the world's base blended towards its early or late look by sky time.
function worldLook(n, sky) {
  const W = WORLDS[n] || WORLDS[1];
  const t = sky && sky.time != null && isFinite(+sky.time) ? Math.min(1, Math.max(0, +sky.time)) : 0.5;
  const tgt = t < 0.5 ? W.early : W.late, k = Math.abs(t - 0.5) * 2;
  const out = Object.assign({}, W, { index: n });
  for (const key in tgt) {
    const a = W[key], b = tgt[key];
    out[key] = Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k;
  }
  return out;
}

// Blend two looks (endless mode moving between worlds): numbers and colours mix, the rest switches halfway.
function lerpWorld(a, b, t) {
  const out = {};
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number' && typeof x === 'number') out[k] = x + (y - x) * t;
    else if (Array.isArray(y) && Array.isArray(x) && typeof y[0] === 'number') out[k] = y.map((v, i) => x[i] + (v - x[i]) * t);
    else out[k] = t < 0.5 ? x : y;
  }
  // the moon kind is a switch, not a number to blend
  out.moon = t < 0.5 ? a.moon : b.moon;
  return out;
}

// Sun direction from elevation and azimuth (azimuth 0 = straight ahead along +z, positive = to the right (-x)).
function sunDirection(el, az, out) {
  const ce = Math.cos(el);
  out[0] = -Math.sin(az) * ce; out[1] = Math.sin(el); out[2] = Math.cos(az) * ce;
  return out;
}
