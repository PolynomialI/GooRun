'use strict';
// Menus and HUD as a DOM layer over the canvas: home, world map, blob closet, pause, results, settings.
// Icons, numbers and blob names only: nothing needs reading to play.

const ICON = {
  play: '<path d="M8 5v14l11-7z"/>',
  pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
  restart: '<path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/>',
  map: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  gear: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.6 4.9-1.9-.4a6.9 6.9 0 0 1-.6 1.5l1.1 1.6-1.8 1.8-1.6-1.1c-.5.3-1 .5-1.5.6l-.4 1.9h-2.6l-.4-1.9a6.9 6.9 0 0 1-1.5-.6l-1.6 1.1-1.8-1.8 1.1-1.6c-.3-.5-.5-1-.6-1.5l-1.9-.4v-2.6l1.9-.4c.1-.5.3-1 .6-1.5L5.4 6.5l1.8-1.8 1.6 1.1c.5-.3 1-.5 1.5-.6l.4-1.9h2.6l.4 1.9c.5.1 1 .3 1.5.6l1.6-1.1 1.8 1.8-1.1 1.6c.3.5.5 1 .6 1.5l1.9.4z"/>',
  lock: '<path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z"/>',
  drop: '<path d="M12 2s-7 8-7 13a7 7 0 0 0 14 0c0-5-7-13-7-13z"/>',
  ad: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm6 3.5v7l6-3.5z"/>',
  clock: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 9.4 3.5 2.1-1 1.7L11 13V7h2z"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  up: '<path d="M5 15l7-7 7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  check: '<path d="M5 12l4 4 10-10"/>',
  skip: '<path d="M5 5v14l9-7zM15 5h3v14h-3z"/>',
  music: '<path d="M9 17V5l11-2v12M9 17a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4zM16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13"/>',
  home: '<path d="M3 11l9-8 9 8M6 9v11h12V9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/>',
  next: '<path d="M5 5v14l9-7zM13 5v14l9-7z"/>',
  star: '<path d="M12 2.6l2.85 5.9 6.5.85-4.75 4.5 1.2 6.45L12 17.2l-5.8 3.1 1.2-6.45-4.75-4.5 6.5-.85z"/>',
  flag: '<path d="M6 21V3M6 4h11l-2.5 4L17 12H6" />',
  fall: '<path d="M12 3v11M7.5 10l4.5 4.5 4.5-4.5M5 20h4M15 20h4"/>',
  infinity: '<path d="M7 8.5a3.5 3.5 0 1 0 0 7c2.5 0 3.5-2 5-3.5s2.5-3.5 5-3.5a3.5 3.5 0 1 1 0 7c-2.5 0-3.5-2-5-3.5S9.5 8.5 7 8.5z"/>',
  dist: '<path d="M4 17l4-10 4 6 3-4 5 8z"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  qLow: '<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z"/>',
  qAuto: '<path d="M12 7.2l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5z"/><path d="M20 8.5A9 9 0 1 0 21 13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M22.8 4.8l-1.4 5.2-5-1.8z"/>',
  qHigh: '<path d="M8.5 1.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9zM17.5 10l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4zM8 16l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
};
const STROKE_ICONS = new Set(['left', 'right', 'up', 'down', 'check', 'sound', 'home', 'close', 'music', 'flag', 'fall', 'infinity']);
function icon(name, cls) {
  const st = STROKE_ICONS.has(name) ? 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor"';
  return `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" ${st}>${ICON[name]}</svg>`;
}
// Ability pictograms for the closet (drawn, not written)
const ABILITY_ICON = {
  goob: '<circle cx="12" cy="14" r="6" fill="currentColor"/>',
  frog: '<path d="M12 3l5 6h-3v9h-4V9H7z" fill="currentColor"/><path d="M5 21h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  fox: '<path d="M3 8h8M2 12h10M3 16h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="12" r="4.5" fill="currentColor"/>',
  puffer: '<path d="M4 9a8 6 0 0 1 16 0z" fill="currentColor"/><path d="M5 9l7 9 7-9M12 9v9" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="12" cy="19.5" r="2" fill="currentColor"/>',
  octopus: '<path d="M4 18h7v-6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M14 6h6v4h-6z" fill="currentColor"/><path d="M11 12c1-3 2-5 3-5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  penguin: '<path d="M3 20h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 6h10v4H7z" fill="currentColor"/><ellipse cx="12" cy="16" rx="7" ry="2.6" fill="currentColor"/>',
  bat: '<path d="M6 20l6-7 6 7M6 13l6-7 6 7" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  snail: '<path d="M3 4h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M12 6v8" stroke="currentColor" stroke-width="2" stroke-dasharray="2 2"/><circle cx="12" cy="17" r="4" fill="currentColor"/>',
};
const BLOB_NAMES = { goob: 'Goob', frog: 'Frog', fox: 'Fox', puffer: 'Puffer', octopus: 'Octopus', penguin: 'Penguin', bat: 'Bat', snail: 'Snail' };
// three extra colours per blob (body, belly) on top of its own
const BLOB_COLOURS = {
  goob: [['#ff7ab8', '#ffd0e6'], ['#5ec8ff', '#d2f0ff'], ['#ffd24a', '#fff3c4']],
  frog: [['#2ba9a0', '#d9f6ef'], ['#b0d94a', '#f4ffd6'], ['#ff8f6b', '#ffe3d6']],
  fox: [['#c95a2a', '#ffe8d1'], ['#f2f2f2', '#ffffff'], ['#3d3d52', '#d6d6e6']],
  puffer: [['#ff9ec4', '#ffe4ef'], ['#9ff0d0', '#e6fff6'], ['#ffb15c', '#ffe9d0']],
  octopus: [['#ff6f8f', '#ffd6df'], ['#46c2c7', '#d4f5f6'], ['#f0a64a', '#ffe7c9']],
  penguin: [['#3a5a40', '#ffffff'], ['#6a2f6a', '#ffffff'], ['#1c1c24', '#ffe8a8']],
  bat: [['#3b3f66', '#a9b0e6'], ['#a83b3b', '#f0a7a7'], ['#2f5f3f', '#a8e0b8']],
  snail: [['#c8e0ff', '#eef6ff'], ['#d8ffa8', '#f4ffe6'], ['#ffd27a', '#fff2d0']],
};
const WORLD_TINTS = ['#ff9cc2', '#59d3c9', '#7aa7ff', '#ffd24a', '#d65cff'];
// goo colours for the level and world picks: [highlight, body, shadow]
const LEVEL_GOO = [
  ['#c4f78c', '#5cc23f', '#3a8a26'], ['#ffb8d8', '#f0609c', '#b23a70'], ['#aee6ff', '#3aa8e8', '#1f6fa8'], ['#ffd09a', '#f58a3a', '#b55a1c'],
  ['#dcb4ff', '#9a5ce8', '#6a35a8'], ['#a8f7e4', '#2fc2a3', '#1d8270'], ['#fff3a6', '#eebb22', '#a8800c'], ['#ffa8a8', '#e8434f', '#a8262f'],
];
const WORLD_GOO = [LEVEL_GOO[1], LEVEL_GOO[5], LEVEL_GOO[2], LEVEL_GOO[6], LEVEL_GOO[4]];
function gooColour(el, c) { el.style.setProperty('--c1', c[0]); el.style.setProperty('--c2', c[1]); el.style.setProperty('--c3', c[2]); }

const UI_CSS = `
#ui { position: fixed; inset: 0; pointer-events: none; font-family: "Goo", ui-rounded, "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif; font-weight: 700; color: #fff; -webkit-tap-highlight-color: transparent; }
#ui .scr { position: absolute; inset: 0; visibility: hidden; opacity: 0; transition: opacity .2s ease, visibility 0s linear .2s; }
#ui .scr.on { visibility: visible; opacity: 1; transition: opacity .2s ease; }
#ui .scr:not(.on), #ui .scr:not(.on) * { pointer-events: none !important; } /* a screen fading out takes no taps */
/* menus come in with a little springy pop and go out with a fade (owner, Dec 21) */
#ui .scr .panel, #ui .scr .home-title, #ui .scr .home-play { transition: transform .32s cubic-bezier(.3,1.5,.5,1); transform: scale(.9) translateY(.5em); }
#ui .scr.on .panel, #ui .scr.on .home-title, #ui .scr.on .home-play { transform: none; }
#ui .scr .corner-tl, #ui .scr .corner-tr { transition: transform .3s ease; transform: translateY(-.6em); }
#ui .scr.on .corner-tl, #ui .scr.on .corner-tr { transform: none; }
#ui .ic { width: 1em; height: 1em; display: block; }
#ui button { pointer-events: auto; font: inherit; color: #fff; border: 0; cursor: pointer; outline: none; display: flex; align-items: center; justify-content: center; gap: .3em;
  background: linear-gradient(#ff8fbd, #e2558f); border-radius: 999px; box-shadow: 0 .18em 0 #a8336a, 0 .3em .6em rgba(80,20,60,.35), inset 0 .12em .1em rgba(255,255,255,.45);
  text-shadow: 0 .06em 0 rgba(120,20,70,.5); transition: transform .08s; padding: 0; }
#ui button:active, #ui button.down { transform: translateY(.12em) scale(.97); box-shadow: 0 .06em 0 #a8336a, 0 .15em .3em rgba(80,20,60,.3), inset 0 .12em .1em rgba(255,255,255,.45); }
#ui button:focus-visible { box-shadow: 0 0 0 .18em #fff, 0 .18em 0 #a8336a; }
#ui button.cream { background: linear-gradient(#fffaf2, #f4dcd0); color: #c2456f; text-shadow: none; box-shadow: 0 .18em 0 #c99aa8, 0 .3em .6em rgba(80,20,60,.3), inset 0 .12em .1em #fff; }
#ui button.round { width: 2.6em; height: 2.6em; font-size: var(--s); }
#ui button.big { width: 4.6em; height: 4.6em; font-size: var(--s); }
#ui button.round > .ic { width: 1.15em; height: 1.15em; }
#ui button.big > .ic { width: 2.1em; height: 2.1em; }
#ui .worlds button > span, #ui .lvl button > span { font-size: 1.05em; }
#ui.set .scr.on:not(#ui-settings) .center, #ui.set .scr.on:not(#ui-settings) [class^=corner], #ui.set .scr.on:not(#ui-settings) .hud-tl, #ui.set .scr.on:not(#ui-settings) .hud-tr { visibility: hidden; }
#ui .home-title { position: absolute; left: 0; right: 0; top: .45em; display: flex; justify-content: center; font-size: var(--s); }
@media (max-height: 460px) { #ui .home-title .title { font-size: calc(var(--s) * 2.35); } }
#ui .home-play { position: absolute; left: 0; right: 0; bottom: 1.1em; display: flex; justify-content: center; align-items: center; gap: 1.2em; font-size: var(--s); }
#ui .home-side { width: 2.6em; display: flex; justify-content: center; }
#ui .home-side button[disabled] { opacity: .55; }
#ui .home-side button.ring { position: relative; opacity: .85; filter: none; color: #b98aa3; }
#ui .home-side button.ring::before { content: ''; position: absolute; inset: -.3em; border-radius: 50%;
  background: conic-gradient(#ff6fae var(--p), rgba(255,255,255,.35) 0);
  -webkit-mask: radial-gradient(farthest-side, #0000 calc(100% - .2em), #000 calc(100% - .19em)); mask: radial-gradient(farthest-side, #0000 calc(100% - .2em), #000 calc(100% - .19em)); }
#ui .bignum { font-size: calc(var(--s) * 2.4); line-height: 1; }
#ui button[disabled] { filter: grayscale(.8) brightness(.85); cursor: default; }
#ui .panel { pointer-events: auto; background: linear-gradient(rgba(255,244,250,.92), rgba(255,226,238,.92)); color: #8b3a66; border-radius: 1.2em; box-shadow: 0 .4em 1.4em rgba(60,10,50,.35), inset 0 .15em .2em #fff; }
#ui .row { display: flex; align-items: center; justify-content: center; gap: .7em; }
#ui .pill { display: inline-flex; align-items: center; gap: .3em; background: rgba(60,20,60,.42); border-radius: 999px; padding: .22em .75em; backdrop-filter: blur(4px); font-size: 1.08em; letter-spacing: .02em; }
#ui .shade { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(60,20,60,.15), rgba(40,10,40,.55)); pointer-events: auto; }
#ui .title { font-size: calc(var(--s) * 3.1); white-space: nowrap; letter-spacing: .02em; color: #fff; text-shadow: 0 .06em 0 #d14d86, 0 .12em 0 #a8336a, 0 .25em .5em rgba(60,10,50,.5); line-height: .95; text-align: center; }
#ui .title b { color: #a6f06a; text-shadow: 0 .06em 0 #5cb83a, 0 .12em 0 #3d8a25, 0 .25em .5em rgba(20,60,20,.4); }
#ui .gold { color: #ffd24a; filter: drop-shadow(0 .06em 0 #b8801f); }
#ui .dim { opacity: .3; }
#ui .worlds { display: flex; gap: .55em; justify-content: center; padding: .35em .7em .45em; margin: 0 auto; width: max-content; border-radius: 999px; background: rgba(139,58,102,.12); box-shadow: inset 0 .12em .25em rgba(139,58,102,.18); } /* a tray, so the world tabs don't read as more levels */
#ui .worlds button { width: 2.3em; height: 2.3em; font-size: var(--s); }
#ui .levels { display: grid; grid-template-columns: repeat(4, 1fr); gap: .9em 1.1em; }
#ui .lvl { display: flex; flex-direction: column; align-items: center; gap: .2em; }
#ui .lvl button { width: 2.5em; height: 2.5em; font-size: calc(var(--s) * 1.05); }
/* level picks are goo blobs, each its own colour, wobbling out of step with each other */
#ui button.goo { --c1: #9ff06a; --c2: #4fb43a; --c3: #2f7d22; width: 2.7em; height: 2.5em; font-size: calc(var(--s) * 1.12); position: relative;
  border-radius: 52% 48% 46% 54% / 56% 50% 50% 44%;
  background: radial-gradient(ellipse 30% 22% at 33% 26%, rgba(255,255,255,.85), rgba(255,255,255,0) 100%), radial-gradient(circle at 50% 30%, var(--c1), var(--c2) 78%);
  box-shadow: 0 .2em 0 var(--c3), 0 .38em .6em rgba(60,20,50,.35), inset 0 -.3em .4em rgba(0,0,0,.14), inset 0 .1em .15em rgba(255,255,255,.55);
  text-shadow: 0 .07em 0 var(--c3), 0 0 .2em rgba(0,0,0,.15); animation: goowob 3.2s ease-in-out infinite; }
#ui button.goo::after { content: ''; position: absolute; left: 24%; bottom: -.2em; width: .42em; height: .5em; border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%; background: var(--c2); box-shadow: 0 .12em 0 var(--c3); }
#ui button.goo::before { content: ''; position: absolute; right: 18%; top: 16%; width: .22em; height: .22em; border-radius: 50%; background: rgba(255,255,255,.7); }
#ui button.goo:active, #ui button.goo.down { transform: translateY(.12em) scale(.94, .9); box-shadow: 0 .07em 0 var(--c3), 0 .15em .3em rgba(60,20,50,.3), inset 0 -.3em .4em rgba(0,0,0,.14); }
#ui button.goo[disabled] { --c1: #e6d8e0; --c2: #b9a3b4; --c3: #8a7287; filter: none; color: #fff8; animation: none; }
#ui button.goo.done { box-shadow: 0 .2em 0 var(--c3), 0 0 0 .14em #fff8, 0 .38em .6em rgba(60,20,50,.35), inset 0 -.3em .4em rgba(0,0,0,.14); }
#ui button.goo.next { animation: goowob 3.2s ease-in-out infinite, goopulse 1.1s ease-in-out infinite; }
#ui .worlds button.goo { width: 2.1em; height: 1.95em; font-size: calc(var(--s) * .9); }
@keyframes goowob { 0%, 100% { border-radius: 52% 48% 46% 54% / 56% 50% 50% 44%; } 33% { border-radius: 46% 54% 52% 48% / 49% 56% 44% 51%; } 66% { border-radius: 55% 45% 49% 51% / 52% 45% 55% 48%; } }
@keyframes goopulse { 0%, 100% { scale: 1; } 50% { scale: 1.08; } }
#ui .lvl .g { display: flex; gap: .12em; font-size: calc(var(--s) * .72); color: #8b3a66; }
#ui .swatch { width: 1.6em; height: 1.6em; border-radius: 50%; font-size: var(--s); box-shadow: 0 .12em 0 rgba(0,0,0,.25), inset 0 .1em .1em rgba(255,255,255,.6); }
#ui .swatch.sel { outline: .16em solid #fff; outline-offset: .1em; }
#ui input[type=range] { pointer-events: auto; width: 9em; height: 1.6em; margin: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; }
/* (Dec 22: the browser's own slider was a 3 px line, too thin to hit with a thumb) */
#ui input[type=range]::-webkit-slider-runnable-track { height: .5em; border-radius: 1em; background: linear-gradient(90deg, #ff8fbd, #e2558f); box-shadow: inset 0 .08em .12em rgba(120,20,70,.35); }
#ui input[type=range]::-moz-range-track { height: .5em; border-radius: 1em; background: linear-gradient(90deg, #ff8fbd, #e2558f); box-shadow: inset 0 .08em .12em rgba(120,20,70,.35); }
#ui input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 1.35em; height: 1.35em; margin-top: -.425em; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #fff, #f4dcd0); box-shadow: 0 .12em 0 #c99aa8, 0 .2em .35em rgba(80,20,60,.3); }
#ui input[type=range]::-moz-range-thumb { width: 1.35em; height: 1.35em; border: 0; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #fff, #f4dcd0); box-shadow: 0 .12em 0 #c99aa8, 0 .2em .35em rgba(80,20,60,.3); }
#ui .stars { display: flex; gap: .9em; }
#ui .st { display: flex; flex-direction: column; align-items: center; gap: .25em; }
#ui .st .big { font-size: calc(var(--s) * 2.3); color: #ffd24a; filter: drop-shadow(0 .05em 0 #b8801f); }
#ui .st .big .ic { transition: transform .35s cubic-bezier(.3,1.8,.5,1); }
#ui .st.wait .big .ic { transform: scale(0); }
#ui .st.off .big { color: #8b3a66; filter: none; opacity: .22; }
#ui .st .cond { display: flex; align-items: center; gap: .12em; font-size: calc(var(--s) * 1.05); color: #8b3a66; min-height: 1.2em; }
#ui .st .cond .dim { opacity: .3; }
#ui .lvl .g .on { color: #ffd24a; filter: drop-shadow(0 .06em 0 #b8801f); }
#ui .new { font-size: calc(var(--s) * .9); color: #fff; background: #59c24a; border-radius: 999px; padding: .15em .6em; box-shadow: 0 .12em 0 #3d8a25; }
#ui .hud-tl { position: absolute; left: calc(.6em + env(safe-area-inset-left)); top: .6em; display: flex; gap: .4em; font-size: calc(var(--s) * .9); }
#ui .hud-tr { position: absolute; right: calc(.6em + env(safe-area-inset-right)); top: .6em; font-size: calc(var(--s) * .8); }
#ui .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .9em; font-size: var(--s); }
#ui .corner-tl { position: absolute; left: calc(.8em + env(safe-area-inset-left)); top: .8em; font-size: var(--s); }
#ui .corner-tr { position: absolute; right: calc(.8em + env(safe-area-inset-right)); top: .8em; font-size: var(--s); display: flex; gap: .5em; }
#ui .corner-bl { position: absolute; left: calc(.8em + env(safe-area-inset-left)); bottom: .8em; font-size: var(--s); }
#ui .corner-br { position: absolute; right: calc(.8em + env(safe-area-inset-right)); bottom: .8em; font-size: var(--s); }
#ui .blobname { font-size: calc(var(--s) * 1.7); letter-spacing: .02em; text-shadow: 0 .08em 0 rgba(120,20,70,.6), 0 .2em .4em rgba(60,10,50,.4); }
#ui .cost { font-size: calc(var(--s) * 1.1); }
#ui .abil { width: 2.2em; height: 2.2em; font-size: var(--s); color: #fff; background: rgba(60,20,60,.4); border-radius: 50%; display: flex; align-items: center; justify-content: center; flex: none; }
#ui .abil .ic { width: 1.35em; height: 1.35em; }
#ui .badge { position: absolute; right: -.35em; top: -.35em; width: 1.25em; height: 1.25em; font-size: .7em; border-radius: 50%; background: #fff; color: #e2558f; display: flex; align-items: center; justify-content: center; box-shadow: 0 .08em .2em rgba(60,10,50,.4); }
#ui .badge .ic { width: .8em; height: .8em; }
#ui button.round { position: relative; }
#ui button.offer { height: 2.3em; padding: 0 .9em; font-size: calc(var(--s) * .9); background: linear-gradient(#8fe36a, #4fb43a); box-shadow: 0 .18em 0 #2f7d22, 0 .3em .6em rgba(20,60,20,.3), inset 0 .12em .1em rgba(255,255,255,.45); text-shadow: 0 .06em 0 rgba(20,80,20,.5); }
#ui button.offer .ic { width: 1.1em; height: 1.1em; }
#ui .adcover { position: fixed; inset: 0; z-index: 50; display: none; pointer-events: auto; background: rgba(20,5,20,.35); }
#ui.ad .adcover { display: block; }
@keyframes pop { 0% { transform: scale(.6); opacity: 0 } 60% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
#ui .pop { animation: pop .35s ease-out both; }
`;

function makeUI(G) {
  const st = document.createElement('style'); st.textContent = UI_CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'ui'; document.body.appendChild(root);
  const cover = document.createElement('div'); cover.className = 'adcover'; root.appendChild(cover);
  const U = { root, screens: {}, G, cur: null, closetIx: 0, mapWorld: 1 };
  const scr = (id, html) => { const d = document.createElement('div'); d.className = 'scr'; d.id = 'ui-' + id; d.innerHTML = html; root.appendChild(d); U.screens[id] = d; return d; };
  const $ = (sel, el) => (el || root).querySelector(sel);
  const on = (el, fn) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('down'); });
    el.addEventListener('pointerup', (e) => { el.classList.remove('down'); if (!el.disabled) { G.audioTap && G.audioTap(); fn(e); } });
    el.addEventListener('pointerleave', () => el.classList.remove('down'));
    el.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); fn(e); } });
  };

  // ---- home
  scr('home', `
    <div class="home-title"><div class="title">Goo <b>Run</b></div></div>
    <div class="home-play"><span class="home-side"></span><button class="big" data-a="play">${icon('play')}</button><span class="home-side"><button class="round cream" data-a="endless">${icon('infinity')}</button></span></div>
    <div class="corner-tl"><span class="pill">${icon('drop')}<span data-v="drops">0</span></span> <span class="pill"><span class="gold">${icon('star')}</span><span data-v="stars">0</span></span></div>
    <div class="corner-tr"><button class="round cream" data-a="closet" data-k="blob">${icon('gem')}</button><button class="round cream" data-a="settings">${icon('gear')}</button></div>`);
  on($('[data-a=play]', U.screens.home), () => G.goMap());
  on($('[data-a=endless]', U.screens.home), () => G.startEndless());
  on($('[data-a=closet]', U.screens.home), () => G.goCloset());
  on($('[data-a=settings]', U.screens.home), () => U.showSettings());

  // ---- world map
  scr('map', `
    <div class="shade"></div>
    <div class="center"><div class="panel" style="padding:1em 1.3em"><div class="worlds"></div><div style="height:1em"></div><div class="levels"></div></div></div>
    <div class="corner-tl"><button class="round cream" data-a="home">${icon('home')}</button></div>
    <div class="corner-tr"><span class="pill">${icon('drop')}<span data-v="drops">0</span></span></div>`);
  on($('[data-a=home]', U.screens.map), () => G.goHome());

  // ---- closet
  scr('closet', `
    <div class="corner-tl"><button class="round cream" data-a="back">${icon('home')}</button></div>
    <div class="corner-tr"><span class="pill">${icon('drop')}<span data-v="drops">0</span></span></div>
    <div style="position:absolute;left:0;right:0;top:46%;display:flex;justify-content:space-between;padding:0 calc(1em + env(safe-area-inset-left));font-size:var(--s)">
      <button class="round" data-a="prev">${icon('left')}</button><button class="round" data-a="next">${icon('right')}</button></div>
    <div style="position:absolute;left:0;right:0;bottom:.8em;display:flex;flex-direction:column;align-items:center;gap:.5em;font-size:var(--s)">
      <div class="row"><span class="abil" data-v="abil"></span><span class="blobname" data-v="name"></span></div>
      <div class="row" data-v="swatches"></div>
      <div class="row" data-v="action"></div>
    </div>`);
  on($('[data-a=back]', U.screens.closet), () => G.goHome());
  on($('[data-a=prev]', U.screens.closet), () => U.closetMove(-1));
  on($('[data-a=next]', U.screens.closet), () => U.closetMove(1));

  // ---- play HUD
  scr('hud', `
    <div class="hud-tl"><span class="pill">${icon('drop')}<span data-v="drops">0</span></span><span class="pill" data-v="golds"></span></div>
    <div class="hud-tr"><button class="round cream" data-a="pause">${icon('pause')}</button></div>`);
  on($('[data-a=pause]', U.screens.hud), () => G.pause(true));

  // ---- pause
  scr('pause', `
    <div class="shade"></div>
    <div class="center"><div class="panel row" style="padding:.55em .8em;gap:.55em">
      <button class="round cream" data-a="restart">${icon('restart')}</button><button class="round cream" data-a="map">${icon('map')}</button>
      <button class="big" data-a="resume" style="font-size:calc(var(--s)*.85)">${icon('play')}</button>
      <button class="round cream" data-a="settings">${icon('gear')}</button><button class="round cream" data-a="skip" aria-label="skip">${icon('skip')}<span class="badge" data-v="skipad">${icon('ad')}</span></button>
    </div></div>`);
  on($('[data-a=resume]', U.screens.pause), () => G.pause(false));
  on($('[data-a=restart]', U.screens.pause), () => G.restart());
  on($('[data-a=map]', U.screens.pause), () => G.goMap());
  on($('[data-a=settings]', U.screens.pause), () => U.showSettings());
  on($('[data-a=skip]', U.screens.pause), () => G.skipLevel());

  // ---- endless results
  scr('eresults', `
    <div class="shade"></div>
    <div class="center"><div class="panel" style="padding:1em 1.8em;display:flex;flex-direction:column;align-items:center;gap:.6em">
      <div class="row" style="gap:.35em"><span style="font-size:calc(var(--s)*1.6)">${icon('dist')}</span><span class="bignum" data-v="dist"></span></div>
      <div class="row" style="gap:1.2em;font-size:calc(var(--s)*1.05)">
        <span class="row" style="gap:.25em"><span class="gold">${icon('crown')}</span><span data-v="best"></span></span>
        <span class="row" style="gap:.25em">${icon('drop')}<span data-v="drops"></span></span>
      </div>
      <div class="row" data-v="news"></div>
      <div class="row"><button class="round cream" data-a="home">${icon('home')}</button><button class="big" data-a="again" style="font-size:calc(var(--s)*.8)">${icon('restart')}</button></div>
    </div></div>`);
  on($('[data-a=home]', U.screens.eresults), () => G.goHome());
  on($('[data-a=again]', U.screens.eresults), () => G.startEndless());

  // ---- results
  scr('results', `
    <div class="shade"></div>
    <div class="center"><div class="panel" style="padding:1em 1.6em;display:flex;flex-direction:column;align-items:center;gap:.7em">
      <div class="stars" data-v="stars"></div>
      <div class="row" style="gap:1.2em;font-size:calc(var(--s)*1.1)">
        <span class="row" style="gap:.25em">${icon('clock')}<span data-v="time"></span></span>
        <span class="row" style="gap:.25em">${icon('drop')}<span data-v="drops"></span></span>
      </div>
      <div class="row" data-v="news"></div>
      <button class="offer" data-a="double">${icon('ad')}${icon('drop')}×2</button>
      <div class="row"><button class="round cream" data-a="map">${icon('map')}</button><button class="round cream" data-a="again">${icon('restart')}</button><button class="big" data-a="next" style="font-size:calc(var(--s)*.8)">${icon('next')}</button></div>
    </div></div>`);
  on($('[data-a=map]', U.screens.results), () => G.goMap());
  on($('[data-a=again]', U.screens.results), () => G.restart());
  on($('[data-a=next]', U.screens.results), () => G.nextLevel());
  on($('[data-a=double]', U.screens.results), async (b) => {
    const el = U.screens.results, btn = $('[data-a=double]', el);
    btn.disabled = true;
    const r = await G.doubleDrops();
    if (!r) { btn.disabled = false; return; }
    btn.style.display = 'none';
    U.set('drops', r.drops, el);
    const news = $('[data-v=news]', el);
    news.innerHTML += `<span class="new pop row">${icon('drop')}+${r.dropsGained}</span>`;
    for (const k of r.newBlobs) news.innerHTML += `<span class="new pop row"><svg class="ic" viewBox="0 0 24 24">${ABILITY_ICON[k]}</svg>${BLOB_NAMES[k]}</span>`;
  });

  // ---- settings (an overlay on whatever screen is showing)
  scr('settings', `
    <div class="shade"></div>
    <div class="center"><div class="panel" style="padding:.75em 1em;display:grid;grid-template-columns:auto auto;gap:.55em .7em;align-items:center">
      <span style="font-size:1.2em">${icon('music')}</span><input type="range" min="0" max="1" step="0.05" data-v="music">
      <span style="font-size:1.2em">${icon('sound')}</span><input type="range" min="0" max="1" step="0.05" data-v="sfx">
      <div class="row" data-v="quality" style="grid-column:1/3;gap:.5em"></div>
      <div class="row" style="grid-column:1/3"><button class="round" data-a="close">${icon('check')}</button></div>
    </div></div>`);
  on($('[data-a=close]', U.screens.settings), () => U.hideSettings());
  $('[data-v=music]', U.screens.settings).addEventListener('input', (e) => { G.save.settings.music = +e.target.value; G.applySettings(); });
  $('[data-v=sfx]', U.screens.settings).addEventListener('input', (e) => { G.save.settings.sfx = +e.target.value; G.applySettings(); G.audioTap && G.audioTap(); });

  U.set = (sel, v, el) => { const n = (el || root).querySelectorAll(`[data-v=${sel}]`); n.forEach((x) => { x.textContent = v; }); };

  U.show = (id) => {
    for (const k in U.screens) if (k !== 'settings') U.screens[k].classList.toggle('on', k === id);
    U.cur = id;
    U.refresh();
    const f = U.screens[id] && U.screens[id].querySelector('button:not([disabled])');
    if (f && id !== 'hud') f.focus({ preventScroll: true });
  };
  U.showSettings = () => {
    const s = G.save.settings, el = U.screens.settings;
    $('[data-v=music]', el).value = s.music; $('[data-v=sfx]', el).value = s.sfx;
    const q = $('[data-v=quality]', el);
    q.innerHTML = '';
    // graphics quality: one sparkle (low: fastest), sparkle in a circling arrow (auto: drops the
    // quality when frames run slow), three sparkles (high: sharpest)
    [['low', 'qLow'], ['auto', 'qAuto'], ['high', 'qHigh']].forEach(([k, ic]) => {
      const b = document.createElement('button'); b.className = 'round ' + (s.quality === k ? '' : 'cream');
      b.setAttribute('aria-label', 'quality ' + k);
      b.innerHTML = icon(ic);
      on(b, () => { s.quality = k; G.applySettings(); U.showSettings(); });
      q.appendChild(b);
    });
    el.classList.add('on'); root.classList.add('set');
    const f = el.querySelector('button'); if (f) f.focus({ preventScroll: true });
  };
  U.hideSettings = () => {
    U.screens.settings.classList.remove('on'); root.classList.remove('set'); G.persist();
    const f = U.screens[U.cur] && U.screens[U.cur].querySelector('[data-a=settings]'); if (f) f.focus({ preventScroll: true });
  };

  U.refresh = () => {
    const s = G.save, drops = totalDrops(s);
    U.set('drops', drops, U.screens.home); U.set('drops', drops, U.screens.map); U.set('drops', drops, U.screens.closet);
    U.set('stars', starCount(s), U.screens.home);
    const eb = $('[data-a=endless]', U.screens.home);
    const eo = G.endlessOpen();
    eb.disabled = !eo; eb.innerHTML = eo ? icon('infinity') : icon('lock');
    // locked: a ring round it fills as World 1's levels are cleared (that is what opens it)
    let cleared = 0; for (let n = 1; n <= LEVELS_PER_WORLD; n++) if (levelCleared(s, `w1/${n}`)) cleared++;
    eb.classList.toggle('ring', !eo); eb.style.setProperty('--p', `${(cleared / LEVELS_PER_WORLD) * 360}deg`);
    if (U.cur === 'map') U.buildMap();
    if (U.cur === 'closet') U.buildCloset();
    if (U.cur === 'pause') { $('[data-a=skip]', U.screens.pause).style.display = G.level && canSkip(s, G.level.name) ? '' : 'none'; $('[data-v=skipad]', U.screens.pause).style.display = G.canReward() ? '' : 'none'; }
  };

  U.buildMap = () => {
    const s = G.save, el = U.screens.map, wEl = $('.worlds', el), lEl = $('.levels', el);
    wEl.innerHTML = ''; lEl.innerHTML = '';
    for (let w = 1; w <= WORLDS_N; w++) {
      const open = levelUnlocked(s, `w${w}/1`) && G.hasLevel(`w${w}/1`);
      const b = document.createElement('button');
      b.className = 'goo' + (w === U.mapWorld ? ' done' : '');
      if (open) gooColour(b, WORLD_GOO[w - 1]);
      if (w !== U.mapWorld) { b.style.opacity = '.78'; b.style.scale = '.88'; }
      b.style.animationDelay = `${-w * 0.7}s`;
      b.innerHTML = open ? `<span>${w}</span>` : icon('lock');
      b.disabled = !open;
      on(b, () => { U.mapWorld = w; U.buildMap(); G.mapPreview(w); });
      wEl.appendChild(b);
    }
    let nextSet = false;
    for (let n = 1; n <= LEVELS_PER_WORLD; n++) {
      const name = `w${U.mapWorld}/${n}`, L = s.levels[name];
      const open = levelUnlocked(s, name) && G.hasLevel(name);
      const done = !!(L && (L.done || L.skipped));
      const d = document.createElement('div'); d.className = 'lvl';
      const b = document.createElement('button');
      b.className = 'goo' + (done ? ' done' : '');
      if (open && !done && !nextSet) { b.classList.add('next'); nextSet = true; }
      if (open) gooColour(b, LEVEL_GOO[(n - 1 + (U.mapWorld - 1) * 3) % LEVEL_GOO.length]);
      b.style.animationDelay = `${-((n * 1.37) % 3.2)}s`;
      b.innerHTML = open ? `<span>${n}</span>` : icon('lock');
      b.disabled = !open;
      on(b, () => G.startLevel(name));
      d.appendChild(b);
      const g = document.createElement('div'); g.className = 'g';
      const st = levelStars(s, name);
      g.innerHTML = st.map((on) => `<span class="${on ? 'on' : 'dim'}">${icon('star')}</span>`).join('');
      d.appendChild(g);
      lEl.appendChild(d);
    }
  };

  U.closetMove = (dir) => { U.closetIx = (U.closetIx + dir + CHAR_ORDER.length) % CHAR_ORDER.length; U.buildCloset(); G.closetShow(CHAR_ORDER[U.closetIx]); };
  U.buildCloset = () => {
    const s = G.save, el = U.screens.closet, blob = CHAR_ORDER[U.closetIx];
    const open = blobUnlocked(s, blob);
    U.set('name', open ? BLOB_NAMES[blob] : '?', el);
    $('[data-v=abil]', el).innerHTML = `<svg class="ic" viewBox="0 0 24 24">${ABILITY_ICON[blob]}</svg>`;
    const sw = $('[data-v=swatches]', el); sw.innerHTML = '';
    const act = $('[data-v=action]', el); act.innerHTML = '';
    if (open) {
      const nCol = coloursUnlocked(s, blob), cur = s.colours[blob] || 0;
      const own = BLOB_LOOKS[blob];
      const all = [[own.body, own.belly]].concat(BLOB_COLOURS[blob].map(([a, b]) => [hex(a), hex(b)]));
      all.forEach((c, i) => {
        const b = document.createElement('button'); b.className = 'swatch' + (i === cur ? ' sel' : '');
        const css = (v) => `rgb(${v.map((x) => Math.round(Math.pow(x, 1 / 2.2) * 255)).join(',')})`;
        b.style.background = `linear-gradient(135deg, ${css(c[0])} 55%, ${css(c[1])} 55%)`;
        if (i >= nCol) { b.disabled = true; b.innerHTML = `<span style="font-size:.6em">${icon('lock')}</span>`; }
        on(b, () => { s.colours[blob] = i; G.persist(); U.buildCloset(); G.closetShow(blob); });
        sw.appendChild(b);
      });
      const sel = document.createElement('button');
      sel.className = 'big' + (s.blob === blob ? ' cream' : '');
      sel.style.fontSize = 'calc(var(--s) * .7)';
      sel.innerHTML = icon('check');
      on(sel, () => { s.blob = blob; G.persist(); U.buildCloset(); });
      act.appendChild(sel);
    } else {
      const u = BLOB_UNLOCK[blob];
      act.innerHTML = `<span class="pill cost">${icon('lock')} ${icon('drop')}${u.drops}${u.world ? `&nbsp; ${icon('map')}${u.world}` : ''}</span>`;
    }
  };

  // dist: endless runs show the distance where a level shows its 3 golden-drop slots
  U.hud = (sim, dist) => {
    const el = U.screens.hud;
    const d = sim.drops;
    if (U._d !== d) { U._d = d; U.set('drops', d, el); }
    if (dist != null) {
      if (U._g !== -2) { U._g = -2; $('[data-v=golds]', el).innerHTML = `<span class="row" style="gap:.3em">${icon('dist')}<span data-v="dist">0</span></span>`; }
      if (U._dist !== dist) { U._dist = dist; U.set('dist', dist, el); }
      return;
    }
    const g = sim.golds;
    if (U._g !== g) { U._g = g; $('[data-v=golds]', el).innerHTML = [0, 1, 2].map((i) => `<span class="${i < g ? 'gold' : 'dim'}">${icon('drop')}</span>`).join(''); }
  };
  U.endlessResults = (dist, rec) => {
    const el = U.screens.eresults;
    U.set('dist', dist, el); U.set('best', rec.best, el); U.set('drops', G.save.endless.drops, el);
    const news = $('[data-v=news]', el); news.innerHTML = '';
    if (rec.newBest) news.innerHTML += `<span class="new pop row">${icon('crown')}</span>`;
    for (const b of rec.newBlobs) news.innerHTML += `<span class="new pop row"><svg class="ic" viewBox="0 0 24 24">${ABILITY_ICON[b]}</svg>${BLOB_NAMES[b]}</span>`;
    U.show('eresults');
  };

  U.results = (sim, rec, level) => {
    const el = U.screens.results;
    // three stars: finished / all 3 golden drops (over all runs) / no falls; under each, what it is for
    const conds = [
      icon('flag'),
      G.save.levels[level.name].golds.map((g) => `<span class="${g ? 'gold' : 'dim'}">${icon('drop')}</span>`).join(''),
      `${icon('fall')}<span>${sim.falls}</span>`,
    ];
    const box = $('[data-v=stars]', el);
    box.innerHTML = rec.stars.map((on, i) => `<div class="st ${on ? '' : 'off'}${rec.newStars.includes(i) ? ' wait' : ''}"><span class="big">${icon('star')}</span><span class="cond">${conds[i]}</span></div>`).join('');
    // new stars pop in one after another
    rec.newStars.forEach((i, k) => setTimeout(() => box.children[i].classList.remove('wait'), 250 + k * 260));
    U.set('time', fmtTime(sim.finishTime), el);
    U.set('drops', sim.drops, el);
    const news = $('[data-v=news]', el); news.innerHTML = '';
    if (rec.newBest) news.innerHTML += `<span class="new pop">${icon('clock')}</span>`;
    for (const b of rec.newBlobs) news.innerHTML += `<span class="new pop row"><svg class="ic" viewBox="0 0 24 24">${ABILITY_ICON[b]}</svg>${BLOB_NAMES[b]}</span>`;
    const dbl = $('[data-a=double]', el); dbl.disabled = false; dbl.style.display = G.canReward() && canDouble(G.save, level.name, sim.drops) ? '' : 'none';
    $('[data-a=next]', el).disabled = !(rec.nextLevel && G.hasLevel(rec.nextLevel) && levelUnlocked(G.save, rec.nextLevel));
    U.show('results');
  };

  return U;
}

// 42.3 under a minute, 1:05.3 over it
function fmtTime(t) {
  const m = Math.floor(t / 60), r = t - m * 60;
  return m ? `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}` : r.toFixed(1);
}
