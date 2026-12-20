'use strict';
// World palettes and sky settings. Colours are linear-ish sRGB 0..1 (no gamma pipeline; tuned by eye).

function hex(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const WORLDS = [
  null,
  {
    name: 'Sunset Candy',
    zenith: hex('#6c4a9a'), upper: hex('#d873a6'), horizon: hex('#ffad86'), below: hex('#e49ac0'), deep: hex('#8a5c9c'),
    sunCol: hex('#ffe3ad'), sunEl: 0.07, sunAz: 0.26, sunSize: 0.075, glow: 1.0,
    cloudCol: hex('#ffd3e2'), cloudShade: hex('#b083c4'),
    tileBase: hex('#fff3e2'), tileAccent: hex('#f0627f'), tileSeam: hex('#b9506c'),
    memCol: hex('#ff5f93'), memDone: hex('#ffe28a'),
    islandTop: hex('#fff0f3'), islandRock: hex('#d58fb8'), islandRock2: hex('#8a64a6'),
    fog: [26, 150],
    stars: 0.35, aurora: 0.0, specks: 0.0, lightning: 0.0,
  },
];

// Sun direction from elevation and azimuth (azimuth 0 = straight ahead along +z, positive = to the right (-x)).
function sunDirection(el, az, out) {
  const ce = Math.cos(el);
  out[0] = -Math.sin(az) * ce; out[1] = Math.sin(el); out[2] = Math.cos(az) * ce;
  return out;
}
