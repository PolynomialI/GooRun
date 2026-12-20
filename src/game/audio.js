'use strict';
// Sound and music, all made in the browser with WebAudio (no sound files). Kept minimal, as the brief
// asks: in a round only a soft landing splat, a pad boing, a checkpoint chime, a fall whoosh, the
// finish, and a golden-drop chime; menus add a soft tap. Each world has its own calm music loop.
// Nothing starts until the first tap or key press (browsers require that), and everything can be
// muted at once for ads or a hidden tab.

// master level: the sound check (tools/scenarios/sound.mjs) puts the loudest sound (the finish)
// near -11 dBFS peak and the music near -25 dBFS loudness at the default sliders
const MASTER = 3.2;
const MIDI = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Music per world: tempo, 4 chords (MIDI notes, root first), pad timbre, and how busy the bells are.
// 0 is the menus (a little livelier), 1-5 the worlds.
const SONGS = [
  { bpm: 84, chords: [[48, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67]], pad: 'triangle', cut: 1400, bells: 0.75, hat: 0 },
  { bpm: 72, chords: [[41, 57, 60, 64, 69], [45, 57, 60, 64, 67], [46, 58, 62, 65, 69], [48, 55, 60, 64, 67]], pad: 'triangle', cut: 1200, bells: 0.5, hat: 0 },
  { bpm: 66, chords: [[38, 57, 60, 64, 65], [43, 55, 59, 62, 64], [36, 55, 60, 62, 64], [41, 57, 60, 64, 65]], pad: 'sine', cut: 1000, bells: 0.45, hat: 0, echo: 0.42 },
  { bpm: 60, chords: [[40, 59, 62, 66, 67], [36, 55, 60, 64, 66], [43, 55, 59, 62, 66], [38, 57, 62, 66, 69]], pad: 'sine', cut: 900, bells: 0.35, hat: 0, echo: 0.5 },
  { bpm: 92, chords: [[43, 59, 62, 67, 71], [40, 55, 59, 64, 67], [36, 55, 60, 64, 67], [38, 57, 62, 66, 69]], pad: 'triangle', cut: 1800, bells: 0.7, hat: 0.35 },
  { bpm: 100, chords: [[45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67], [40, 55, 59, 64, 67]], pad: 'sawtooth', cut: 900, bells: 0.55, hat: 0.5, echo: 0.3 },
];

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
    if (A.muteReasons.has('ad') || A.muteReasons.has('hidden')) { if (A.ctx.state === 'running') setTimeout(() => { if (A.muteReasons.size && A.ctx.state === 'running') A.ctx.suspend(); }, 150); }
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
    A.songGain.gain.setTargetAtTime(1, now + 0.2, 0.8);
    const S = SONGS[n];
    if (S.echo) {
      const d = c.createDelay(1.5), fb = c.createGain(), mix = c.createGain();
      d.delayTime.value = 60 / S.bpm * 0.75; fb.gain.value = S.echo; mix.gain.value = 0.35;
      A.songGain.connect(d); d.connect(fb); fb.connect(d); d.connect(mix); mix.connect(A.musicBus);
      A.songEcho = d;
    }
    A.nextBar = now + 0.25; A.bar = 0;
    if (!A.timer && !A.offline) A.timer = setInterval(() => schedule(), 100);
  };
  function schedule(until) {
    if (!A.ctx || A.song < 0 || (!A.offline && A.ctx.state !== 'running')) return;
    const c = A.ctx, S = SONGS[A.song], beat = 60 / S.bpm, barLen = beat * 4;
    while (A.nextBar < (until != null ? until : c.currentTime + 0.6)) {
      const t = A.nextBar, ch = S.chords[A.bar % S.chords.length];
      // pad: the chord, soft attack and release over the bar
      for (let i = 1; i < ch.length; i++) note(t, barLen * 1.05, MIDI(ch[i]), S.pad, 0.05, S.cut, 0.6, 0.9);
      // bass: root on beats 1 and 3
      note(t, beat * 1.6, MIDI(ch[0]), 'sine', 0.16, 500, 0.02, 0.5);
      note(t + beat * 2, beat * 1.4, MIDI(ch[0]), 'sine', 0.12, 500, 0.02, 0.5);
      // bells: an eighth-note pattern from the chord, sparser in calm worlds (seeded, so it loops)
      for (let k = 0; k < 8; k++) {
        const r = hash01(A.bar * 17 + k * 5 + A.song * 101);
        if (r > S.bells) continue;
        const pitch = ch[1 + ((k * 3 + A.bar) % (ch.length - 1))] + 12;
        bell(t + k * beat / 2, MIDI(pitch), 0.045 + 0.02 * r);
      }
      if (S.hat) for (let k = 0; k < 8; k++) if (k % 2 === 1) hat(t + k * beat / 2, 0.035 * S.hat);
      A.nextBar += barLen; A.bar++;
    }
  }
  function note(t, len, f, type, vol, cut, att, rel) {
    const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type; o2.type = type; o.frequency.value = f; o2.frequency.value = f; o2.detune.value = 7;
    lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setTargetAtTime(0, t + len - rel * 0.5, rel / 3);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(A.songGain);
    o.start(t); o2.start(t); o.stop(t + len + rel * 2); o2.stop(t + len + rel * 2);
  }
  function bell(t, f, vol) {
    const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76; g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setTargetAtTime(0, t + 0.01, 0.35);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(A.songGain || A.sfxBus);
    o.start(t); o2.start(t); o.stop(t + 2); o2.stop(t + 2);
  }
  function hat(t, vol) {
    const c = A.ctx, s = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf(c); hp.type = 'highpass'; hp.frequency.value = 7000;
    g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + 0.005, 0.02);
    s.connect(hp); hp.connect(g); g.connect(A.songGain); s.start(t, Math.random() * 0.5, 0.1);
  }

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
      case 'check': chime(t, [79, 84, 88], 0.09, 0.07); break;
      case 'gold': chime(t, [88, 91, 96], 0.07, 0.05); break;
      case 'finish': chime(t, [72, 76, 79, 84, 88], 0.1, 0.09); break;
      case 'fall': { // a soft whoosh down and away
        const n = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
        n.buffer = noiseBuf(c); lp.type = 'lowpass'; lp.Q.value = 3;
        lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.7);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
        n.connect(lp); lp.connect(g); g.connect(A.sfxBus); n.start(t, 0, 0.8);
        break;
      }
      case 'tap': {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.05);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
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
