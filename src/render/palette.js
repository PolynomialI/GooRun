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
    zenith: hex('#9a5fa6'), upper: hex('#e98aa8'), horizon: hex('#ffc59a'), below: hex('#d690b4'), deep: hex('#7d5592'),
    sunCol: hex('#fff0cf'), sunEl: 0.045, sunAz: 0.28, sunSize: 0.045, glow: 1.0,
    cloudCol: hex('#f7c9dc'), cloudShade: hex('#b58bc4'),
    tileBase: hex('#fbecd9'), tileAccent: hex('#ef5f7d'), tileSeam: hex('#c2667c'),
    fog: [26, 150],
    stars: 0.0, aurora: 0.0, specks: 0.0, lightning: 0.0,
  },
];

// Sun direction from elevation and azimuth (azimuth 0 = straight ahead along +z, positive = to the right (-x)).
function sunDirection(el, az, out) {
  const ce = Math.cos(el);
  out[0] = -Math.sin(az) * ce; out[1] = Math.sin(el); out[2] = Math.cos(az) * ce;
  return out;
}
