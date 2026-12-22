'use strict';
// Sound and music, all made in the browser with WebAudio (no sound files). Kept minimal, as the brief
// asks: in a round only a soft landing splat, a pad boing, a fall whoosh, the finish, and a short
// golden-drop chime; menus add a soft tap. Music: seven tracks in different styles (bouncy menu
// tune, candy pop, lo-fi, dreamy ambient, house, synthwave, and a hype track with build-ups and
// drops for endless mode and the 4th and 8th level of each world), each made of sections.
// Nothing starts until the first tap or key press (browsers require that), and everything can be
// muted at once for ads or a hidden tab.

// master level: the sound check (tools/scenarios/sound.mjs) puts the loudest sound (the finish)
// near -11 dBFS peak and the music near -25 dBFS loudness at the default sliders
const MASTER = 3.2;
const MIDI = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Music: each track is a style (a function that books one bar), a tempo, a swing amount and a chord
// loop (MIDI notes, root first). Tracks run through a form of sections (intro, verse, build, drop...).
// 0 menus, 1-5 the worlds, 6 the hype track.
const TRACKS = [
  { name: 'bounce', vol: 1.05, bpm: 104, swing: 0.06, form: ['a', 'a', 'a', 'a', 'b', 'b', 'b', 'b'],
    chords: [[48, 60, 64, 67, 72], [45, 60, 64, 69, 72], [41, 60, 65, 69, 72], [43, 59, 62, 67, 71]] },
  { name: 'pop', vol: 1.39, bpm: 112, swing: 0, form: ['intro', 'intro', 'verse', 'verse', 'verse', 'verse', 'chorus', 'chorus', 'chorus', 'chorus'],
    chords: [[41, 60, 65, 69, 72], [43, 59, 62, 67, 71], [45, 60, 64, 69, 72], [40, 59, 64, 67, 71]] },
  { name: 'lofi', vol: 0.85, bpm: 82, swing: 0.16, form: ['a', 'a', 'a', 'b', 'a', 'a', 'a', 'b'],
    chords: [[38, 60, 65, 69, 72], [43, 59, 62, 65, 69], [36, 59, 64, 67, 71], [45, 60, 64, 67, 72]] },
  { name: 'dream', vol: 0.84, bpm: 70, swing: 0, form: ['a', 'a', 'b', 'b', 'b', 'b', 'a', 'a'], echo: 0.45,
    chords: [[40, 59, 62, 66, 71], [36, 55, 60, 64, 71], [43, 55, 59, 62, 66], [38, 57, 62, 66, 69]] },
  { name: 'house', vol: 2.37, bpm: 122, swing: 0, form: ['intro', 'intro', 'groove', 'groove', 'groove', 'groove', 'break', 'groove', 'groove', 'groove', 'groove'],
    chords: [[45, 60, 64, 67, 72], [41, 60, 65, 69, 72], [43, 59, 62, 67, 71], [43, 59, 62, 67, 71]] },
  { name: 'synthwave', vol: 2.09, bpm: 100, swing: 0, form: ['intro', 'intro', 'drive', 'drive', 'drive', 'drive', 'drive', 'drive', 'hush', 'hush'], echo: 0.3,
    chords: [[45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [36, 55, 60, 64, 67], [43, 55, 59, 62, 67]] },
  { name: 'hype', vol: 0.89, bpm: 128, swing: 0, form: ['intro', 'intro', 'intro', 'intro', 'build', 'build', 'build', 'build', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop',
    'break', 'break', 'break', 'break', 'build', 'build', 'build', 'build', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop'], loopFrom: 16,
    chords: [[45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [36, 55, 60, 64, 67], [43, 55, 59, 62, 67]] },
];
const SONGS = TRACKS; // (older name, used by the sound check)
// Which track a level plays: the world's own, and the hype track on each world's 4th and 8th level.
function trackFor(level) {
  const m = /^w(\d)\/(\d)$/.exec(level && level.name || '');
  if (m && (m[2] === '4' || m[2] === '8')) return 6;
  return worldOf(level);
}

function makeAudio() {
  const A = { ctx: null, master: null, musicBus: null, sfxBus: null, verb: null, settings: { music: 0.6, sfx: 0.8 },
    muteReasons: new Set(), song: -1, nextBar: 0, bar: 0, timer: 0, wantSong: -1, seed: 1 };

  // the first tap or key press makes the AudioContext (browsers block sound before one)
  A.unlock = () => {
    if (A.ctx) { if (A.ctx.state === 'suspended' && !A.muteReasons.size) A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let c;
    try { c = new AC(); } catch (e) { return; }
    A.attach(c, false);
  };
  // Build the mixing graph on a context (an OfflineAudioContext in the sound check).
  A.attach = (c, offline) => {
    A.ctx = c; A.offline = offline;
    A.master = c.createGain(); A.master.gain.value = MASTER; A.master.connect(c.destination);
    A.musicBus = c.createGain(); A.sfxBus = c.createGain();
    // a soft room: a short generated impulse response, shared by music and sounds
    A.verb = c.createConvolver(); A.verb.buffer = impulse(c, 2.2);
    const wet = c.createGain(); wet.gain.value = 0.32; A.verb.connect(wet); wet.connect(A.master);
    A.musicBus.connect(A.master); A.sfxBus.connect(A.master);
    A.musicBus.connect(A.verb); A.sfxBus.connect(A.verb);
    A.setVolumes(A.settings);
    A.applyMute();
    if (A.wantSong >= 0) A.music(A.wantSong);
  };
  // the sound check: book music up to `sec` without the timer
  A.scheduleUntil = (sec) => schedule(sec);

  A.setVolumes = (s) => {
    A.settings = { music: s.music, sfx: s.sfx };
    if (!A.ctx) return;
    // perceived loudness: square the slider; the music sits low under everything
    A.musicBus.gain.setTargetAtTime(0.32 * s.music * s.music, A.ctx.currentTime, 0.05);
    A.sfxBus.gain.setTargetAtTime(0.9 * s.sfx * s.sfx, A.ctx.currentTime, 0.02);
  };

  // reasons: 'ad', 'hidden', 'pause'. Muted while any reason holds.
  A.mute = (reason, on) => { if (on) A.muteReasons.add(reason); else A.muteReasons.delete(reason); A.applyMute(); };
  A.applyMute = () => {
    if (!A.ctx) return;
    const off = A.muteReasons.size > 0;
    A.master.gain.setTargetAtTime(off ? 0 : MASTER, A.ctx.currentTime, 0.03);
    if (A.offline) return;
    if (A.muteReasons.has('ad') || A.muteReasons.has('hidden')) { if (A.ctx.state === 'running') setTimeout(() => { if (A.muteReasons.size && A.ctx.state === 'running') A.ctx.suspend(); }, 260); }
    else if (A.ctx.state === 'suspended') A.ctx.resume();
  };
  A.isMuted = () => !A.ctx || A.muteReasons.size > 0 || A.ctx.state !== 'running';

  // ---- music: a look-ahead scheduler (every 100 ms it books the next half second of notes)
  A.music = (n) => {
    A.wantSong = n;
    if (!A.ctx || n === A.song) return;
    const c = A.ctx, now = c.currentTime;
    if (A.songGain) { const g = A.songGain; g.gain.setTargetAtTime(0, now, 0.6); setTimeout(() => g.disconnect(), 3000); }
    A.song = n;
    if (n < 0) return;
    A.songGain = c.createGain(); A.songGain.gain.value = 0; A.songGain.connect(A.musicBus);
    A.songGain.gain.setTargetAtTime(TRACKS[n].vol || 1, now + 0.2, 0.8);
    // chords and pads go through a pump (ducks on each beat in the dance sections, like a sidechain)
    A.pump = c.createGain(); A.pump.connect(A.songGain);
    const S = TRACKS[n];
    if (S.echo) {
      const d = c.createDelay(1.5), fb = c.createGain(), mix = c.createGain();
      d.delayTime.value = 60 / S.bpm * 0.75; fb.gain.value = S.echo; mix.gain.value = 0.35;
      A.songGain.connect(d); d.connect(fb); fb.connect(d); d.connect(mix); mix.connect(A.musicBus);
    }
    A.nextBar = now + 0.25; A.bar = 0;
    if (!A.timer && !A.offline) A.timer = setInterval(() => schedule(), 100);
  };
  function schedule(until) {
    if (!A.ctx || A.song < 0 || (!A.offline && A.ctx.state !== 'running')) return;
    const c = A.ctx, S = TRACKS[A.song], beat = 60 / S.bpm, barLen = beat * 4;
    while (A.nextBar < (until != null ? until : c.currentTime + 0.6)) {
      const t = A.nextBar, i = A.bar, F = S.form;
      const fi = i < F.length ? i : (S.loopFrom || 0) + (i - F.length) % (F.length - (S.loopFrom || 0));
      const sec = F[fi], next = F[fi + 1] || F[S.loopFrom || 0], inSec = sectionBar(F, fi);
      const ch = S.chords[i % S.chords.length];
      const B = { t, beat, bar: i, sec, next, inSec, ch, S,
        st: (k) => t + k * beat / 4 + (k % 2 ? S.swing * beat / 2 : 0) }; // 16th-note step time, swung
      STYLE[S.name](B);
      A.nextBar += barLen; A.bar++;
    }
  }
  // how many bars into its section this bar is
  function sectionBar(F, fi) { let k = 0; while (fi - k - 1 >= 0 && F[fi - k - 1] === F[fi]) k++; return k; }

  // ---- styles: each books one bar
  const pat = (str, fn, B) => { for (let k = 0; k < 16; k++) if (str[k] === 'x' || str[k] === 'X') fn(B.st(k), str[k] === 'X' ? 1 : 0.7, k); };
  const STYLE = {
    bounce(B) {
      const { ch } = B;
      pat('x.......x.......', (t) => kick(t, 0.13), B);
      pat('....x.......x...', (t) => clap(t, 0.05), B);
      pat('..x...x...x...x.', (t) => pluckChord(t, ch.slice(1, 4), B.beat * 0.4, 0.028), B);
      bass(B.st(0), B.beat * 1.5, ch[0], 'sine', 0.15); bass(B.st(10), B.beat * 0.9, ch[0] + 12, 'sine', 0.1);
      if (B.sec === 'b') { pat('x.x.x.x.x.x.x.x.', (t, v) => hat(t, 0.022 * v), B); arp(B, ch, 'x..x..x.x..x..x.', 12, 0.035); }
      pad(B.t, B.beat * 4.1, ch.slice(1), 'triangle', 900, 0.018);
    },
    pop(B) {
      const { ch, sec } = B;
      pad(B.t, B.beat * 4.1, ch.slice(1), 'triangle', sec === 'chorus' ? 2200 : 1400, 0.03);
      if (sec === 'intro') { arp(B, ch, 'x.x.x.x.x.x.x.x.', 12, 0.03); if (B.inSec === 1) riser(B.t + B.beat * 2, B.beat * 2, 0.04); return; }
      pat(sec === 'chorus' ? 'x...x...x...x...' : 'x.......x.x.....', (t) => kick(t, 0.2), B);
      pat('....x.......x...', (t) => clap(t, 0.09), B);
      pat(sec === 'chorus' ? '..x...x...x...x.' : 'x.x.x.x.x.x.x.x.', (t, v) => hat(t, sec === 'chorus' ? 0.04 : 0.02 * v, sec === 'chorus'), B);
      pat('x.x.x.x.x.x.x.x.', (t) => bass(t, B.beat * 0.45, B.ch[0], 'square', 0.06, 700), B);
      if (sec === 'chorus') lead(B, ch, [0, 2, 3, 2, 1, 3, 2, 0], 'triangle', 0.045);
      else pat('..x...x...x...x.', (t) => pluckChord(t, ch.slice(1, 4), B.beat * 0.35, 0.025), B);
    },
    lofi(B) {
      const { ch, sec } = B;
      keys(B.st(0), B.beat * 3.6, ch.slice(1), 0.03);
      if (sec === 'b') keys(B.st(14), B.beat * 0.5, ch.slice(2), 0.018);
      pat('x.....x...x.....', (t) => kick(t, 0.16, 70), B);
      pat('....x.......x..x', (t, v, k) => snare(t, k === 15 ? 0.03 : 0.07, 2400), B);
      pat('x.xxx.xxx.xxx.xx', (t, v) => hat(t, 0.012 + 0.008 * v), B);
      bass(B.st(0), B.beat * 1.8, ch[0], 'sine', 0.17); bass(B.st(10), B.beat * 1.2, ch[0] + (B.bar % 2 ? 7 : 12), 'sine', 0.12);
      if (B.bar % 2 === 1) bell(B.st(6), MIDI(ch[3] + 12), 0.025);
    },
    dream(B) {
      const { ch, sec } = B;
      pad(B.t, B.beat * 4.4, ch.slice(1), 'sine', 1100, 0.045, 1.4);
      bass(B.st(0), B.beat * 3.5, ch[0], 'sine', 0.12);
      for (let k = 0; k < 8; k++) {
        const r = hash01(B.bar * 17 + k * 5 + 303);
        if (r > (sec === 'b' ? 0.55 : 0.3)) continue;
        bell(B.st(k * 2), MIDI(ch[1 + ((k * 3 + B.bar) % (ch.length - 1))] + 12), 0.035 + 0.02 * r);
      }
      if (sec === 'b') { pat('x.......x.......', (t) => kick(t, 0.09, 55), B); pat('x.x.x.x.x.x.x.x.', (t) => shaker(t, 0.012), B); }
    },
    house(B) {
      const { ch, sec } = B;
      if (sec !== 'break') pat('x...x...x...x...', (t) => { kick(t, 0.22); }, B);
      if (sec === 'groove') { pump(B, 0.45); pat('....x.......x...', (t) => clap(t, 0.08), B); pat('..x...x...x...x.', (t) => hat(t, 0.05, true), B); pat('xxxxxxxxxxxxxxxx', (t, v, k) => hat(t, k % 2 ? 0.012 : 0.02), B); }
      else pat('..x...x...x...x.', (t) => hat(t, 0.025, true), B);
      pat('..x...x...x...x.', (t, v, k) => bass(t, B.beat * 0.4, ch[0] + (k === 10 ? 12 : 0), 'sawtooth', 0.07, 600), B);
      pat('...x..x....x..x.', (t) => stab(t, ch.slice(1, 4), B.beat * 0.3, sec === 'break' ? 0.02 : 0.035), B);
      if (sec === 'break') pad(B.t, B.beat * 4.1, ch.slice(1), 'sawtooth', 700, 0.02);
    },
    synthwave(B) {
      const { ch, sec } = B;
      pad(B.t, B.beat * 4.1, ch.slice(1), 'sawtooth', sec === 'hush' ? 600 : 1100, 0.022);
      if (sec !== 'hush') pat('xxxxxxxxxxxxxxxx', (t, v, k) => bass(t, B.beat * 0.22, ch[0] + (k % 4 === 2 ? 12 : 0), 'sawtooth', 0.06, sec === 'intro' ? 400 + B.inSec * 300 : 1000), B);
      if (sec === 'drive') {
        pat('x.......x.......', (t) => kick(t, 0.2), B);
        pat('....x.......x...', (t) => snare(t, 0.1, 1800, 0.35), B);
        pat('x.x.x.x.x.x.x.x.', (t) => hat(t, 0.018), B);
        if (B.inSec >= 2) lead(B, ch, [3, -1, 2, -1, 1, 2, 3, 4], 'square', 0.03);
      }
    },
    hype(B) {
      const { ch, sec, inSec } = B;
      if (sec === 'intro') {
        pad(B.t, B.beat * 4.1, ch.slice(1), 'sawtooth', 500 + inSec * 250, 0.03);
        pat('..x...x...x...x.', (t) => hat(t, 0.02 + inSec * 0.006, true), B);
        if (inSec >= 2) pat('x...x...x...x...', (t) => kick(t, 0.1), B);
        arp(B, ch, 'x.x.x.x.x.x.x.x.', 12, 0.02 + inSec * 0.006);
      } else if (sec === 'build') {
        // snare roll speeding up, filter opening, a rising sweep, then a beat of silence before the drop
        const roll = inSec < 2 ? 'x...x...x...x...' : inSec < 3 ? 'x.x.x.x.x.x.x.x.' : 'xxxxxxxxxxxx....';
        pat(roll, (t, v, k) => snare(t, 0.03 + 0.05 * ((inSec * 16 + k) / 64), 2200), B);
        stab(B.t, ch.slice(1), B.beat * 3.6, 0.03, 600 + inSec * 900);
        bass(B.t, B.beat * 3.5, ch[0], 'sine', 0.08 + inSec * 0.02);
        if (inSec === 0) riser(B.t, B.beat * 16, 0.06);
        if (inSec === 3) { pat('x...x...x.......', (t) => kick(t, 0.12), B); }
      } else if (sec === 'drop') {
        if (inSec === 0) impact(B.t, 0.22);
        pump(B, 0.75);
        pat('x...x...x...x...', (t) => kick(t, 0.27, 52), B);
        pat('....x.......x...', (t) => clap(t, 0.11), B);
        pat('..x...x...x...x.', (t) => hat(t, 0.05, true), B);
        pat('xxxxxxxxxxxxxxxx', (t, v, k) => hat(t, k % 2 ? 0.01 : 0.018), B);
        // chords as a rhythm: future-bass style stabs on the off-beats
        pat('x..x..x...x..x..', (t) => stab(t, ch.slice(1), B.beat * 0.55, 0.05, 2600), B);
        pat('x.......x.......', (t) => bass(t, B.beat * 1.8, ch[0], 'sine', 0.2), B);
        lead(B, ch, inSec % 2 ? [4, 3, 2, 3, 4, 3, 1, 2] : [2, 3, 4, -1, 4, 3, 2, 1], 'square', 0.035);
      } else { // break: just the chords and a soft melody, so the next drop lands
        pad(B.t, B.beat * 4.2, ch.slice(1), 'triangle', 1600, 0.04);
        lead(B, ch, [2, -1, 3, -1, 4, -1, 3, -1], 'sine', 0.035);
        bass(B.t, B.beat * 3.8, ch[0], 'sine', 0.1);
      }
    },
  };

  // ---- instruments
  function voice(type, f, detune) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune; return o; }
  function env(g, t, peak, att, len, rel) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(0, t + Math.max(att, len), rel); }
  function note(t, len, f, type, vol, cut, att, rel, dest) { // two detuned voices, low-passed
    const c = A.ctx, o = voice(type, f), o2 = voice(type, f, 7), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.3;
    env(g, t, vol, att, len - rel * 0.5, rel / 3);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(dest || A.songGain);
    o.start(t); o2.start(t); o.stop(t + len + rel * 2); o2.stop(t + len + rel * 2);
  }
  function pad(t, len, notes, type, cut, vol, att) { for (const n of notes) note(t, len, MIDI(n), type, vol, cut, att || 0.5, 0.9, A.pump); }
  function stab(t, notes, len, vol, cut) { for (const n of notes) note(t, len, MIDI(n), 'sawtooth', vol, cut || 2000, 0.005, Math.min(0.25, len), A.pump); }
  function pluckChord(t, notes, len, vol) { for (const n of notes) note(t, len, MIDI(n), 'triangle', vol, 2400, 0.004, 0.18, A.pump); }
  function keys(t, len, notes, vol) { // an electric-piano feel: sine with a bell-like overtone, slow decay
    for (const n of notes) { note(t, len, MIDI(n), 'sine', vol, 3000, 0.01, 0.8); bell(t, MIDI(n) * 2, vol * 0.25); }
  }
  function bass(t, len, n, type, vol, cut) { note(t, len, MIDI(n), type, vol, cut || 500, 0.01, Math.min(0.3, len * 0.5)); }
  function arp(B, ch, str, up, vol) { let j = 0; pat(str, (t) => { const n = ch[1 + (j++ % (ch.length - 1))] + up; note(t, B.beat * 0.3, MIDI(n), 'triangle', vol, 3000, 0.004, 0.15); }, B); }
  function lead(B, ch, steps, type, vol) { // eighth notes picked from the chord (index into it; -1 rests)
    steps.forEach((s, k) => { if (s < 0) return; const n = ch[1 + (s % (ch.length - 1))] + (s >= ch.length - 1 ? 24 : 12); note(B.st(k * 2), B.beat * 0.45, MIDI(n), type, vol, 2800, 0.006, 0.12); });
  }
  function pump(B, depth) { // duck the chords on each beat and let them swell back
    const g = A.pump.gain;
    for (let k = 0; k < 4; k++) { const t = B.t + k * B.beat; g.setValueAtTime(1 - depth, t); g.linearRampToValueAtTime(1, t + B.beat * 0.8); }
  }
  function kick(t, vol, f0) {
    const c = A.ctx, o = voice('sine', 150), g = c.createGain();
    o.frequency.setValueAtTime(f0 ? f0 * 3 : 150, t); o.frequency.exponentialRampToValueAtTime(f0 || 45, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(A.songGain); o.start(t); o.stop(t + 0.35);
  }
  function noiseHit(t, vol, type, f, q, dec, dest) {
    const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf(c); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + 0.004, dec);
    s.connect(fl); fl.connect(g); g.connect(dest || A.songGain); s.start(t, Math.random() * 0.5, dec * 6);
  }
  function snare(t, vol, f, verb) {
    noiseHit(t, vol, 'bandpass', f || 2000, 0.9, 0.06);
    const c = A.ctx, o = voice('triangle', 190), g = c.createGain();
    o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    g.gain.setValueAtTime(vol * 0.8, t); g.gain.setTargetAtTime(0, t + 0.004, 0.04);
    o.connect(g); g.connect(A.songGain); o.start(t); o.stop(t + 0.2);
    if (verb) noiseHit(t + 0.01, vol * verb, 'bandpass', 1400, 0.5, 0.25);
  }
  function clap(t, vol) { for (let k = 0; k < 3; k++) noiseHit(t + k * 0.011, vol * (k === 2 ? 1 : 0.6), 'bandpass', 1500, 1.1, k === 2 ? 0.07 : 0.012); }
  function hat(t, vol, open) { noiseHit(t, vol, 'highpass', 7500, 0.5, open ? 0.08 : 0.02); }
  function bell(t, f, vol) {
    const c = A.ctx, o = voice('sine', f), o2 = voice('sine', f * 2.76), g = c.createGain(), g2 = c.createGain();
    g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setTargetAtTime(0, t + 0.01, 0.35);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(A.songGain || A.sfxBus);
    o.start(t); o2.start(t); o.stop(t + 2); o2.stop(t + 2);
  }
  function shaker(t, vol) { noiseHit(t, vol, 'bandpass', 6000, 1.5, 0.03); }
  function riser(t, dur, vol) { // noise sweeping up into the drop
    const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf(c); s.loop = true; fl.type = 'bandpass'; fl.Q.value = 2;
    fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(fl); fl.connect(g); g.connect(A.songGain); s.start(t); s.stop(t + dur + 0.05);
  }
  function impact(t, vol) { kick(t, vol, 40); noiseHit(t, vol * 0.4, 'lowpass', 3000, 0.3, 0.4); }
  // ---- sounds
  A.play = (name, k, at) => {
    if (!A.ctx || (!A.offline && A.ctx.state !== 'running')) return;
    const c = A.ctx, t = at != null ? at : c.currentTime + 0.005;
    switch (name) {
      case 'land': { // a soft splat: filtered noise and a low thump, varied each time
        const s = Math.min(1, Math.max(0.15, k || 0.5));
        const n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
        n.buffer = noiseBuf(c); bp.type = 'bandpass'; bp.frequency.value = 500 + Math.random() * 500; bp.Q.value = 1.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11 * s, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        n.connect(bp); bp.connect(g); g.connect(A.sfxBus); n.start(t, Math.random() * 0.4, 0.15);
        thump(t, 110 + Math.random() * 30, 0.1 * s);
        break;
      }
      case 'boing': {
        const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.18); o.frequency.exponentialRampToValueAtTime(380, t + 0.4);
        lfo.frequency.value = 16; lg.gain.value = 14; lfo.connect(lg); lg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g); g.connect(A.sfxBus); o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
        break;
      }
      case 'gold': chime(t, [91, 96], 0.06, 0.04); break;
      case 'finish': chime(t, [79, 84, 88], 0.09, 0.07); break;
      case 'fall': { // a soft whoosh down and away
        const n = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
        n.buffer = noiseBuf(c); lp.type = 'lowpass'; lp.Q.value = 3;
        lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.7);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
        n.connect(lp); lp.connect(g); g.connect(A.sfxBus); n.start(t, 0, 0.8);
        break;
      }
      case 'pop': { // back at the checkpoint: a wet blip that rises, under the splash
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.09);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + 0.2);
        thump(t + 0.02, 150, 0.05);
        break;
      }
      case 'tap': {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.05);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + 0.1);
        break;
      }
    }
  };
  function thump(t, f, vol) {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + 0.15);
  }
  function chime(t, notes, step, vol) {
    notes.forEach((n, i) => {
      const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(), tt = t + i * step;
      o.type = 'sine'; o.frequency.value = MIDI(n); o2.type = 'sine'; o2.frequency.value = MIDI(n) * 3.01; g2.gain.value = 0.18;
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(vol, tt + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.9);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(A.sfxBus); o.start(tt); o2.start(tt); o.stop(tt + 1); o2.stop(tt + 1);
    });
  }
  let _noise = null;
  function noiseBuf(c) {
    if (_noise) return _noise;
    _noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = _noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return _noise;
  }
  return A;
}

// A soft room: decaying stereo noise.
function impulse(c, sec) {
  const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  return b;
}
