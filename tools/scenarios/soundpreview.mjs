// Writes a listening sample (sound-preview.wav, mono 22 kHz): every sound once, then 9 s of each
// world's music. Rendered offline in the page with the game's own audio code.
import fs from 'node:fs';
export default {
  sizes: [[640, 360]],
  query: '',
  async run(A) {
    const b64 = await A.page.evaluate(async () => {
      const sr = 22050, secs = 6 + 6 * 9, off = new OfflineAudioContext(1, sr * secs, sr);
      const S = makeAudio(); S.attach(off, true); S.setVolumes({ music: 0.6, sfx: 0.8 });
      [['land', 0.4], ['land', 1], ['boing'], ['check'], ['gold'], ['fall'], ['finish'], ['tap']].forEach(([n, k], i) => S.play(n, k, 0.2 + i * 0.7));
      // each song gets its own graph starting at its slot
      for (let w = 0; w <= 5; w++) {
        const T = makeAudio(); T.attach(off, true); T.setVolumes({ music: 0.6, sfx: 0.8 });
        const t0 = 6 + w * 9;
        T.music(w); T.nextBar = t0; T.songGain.gain.cancelScheduledValues(0); T.songGain.gain.setValueAtTime(0, 0);
        T.songGain.gain.setValueAtTime(0, t0); T.songGain.gain.linearRampToValueAtTime(1, t0 + 0.8);
        T.songGain.gain.setValueAtTime(1, t0 + 8.2); T.songGain.gain.linearRampToValueAtTime(0, t0 + 8.9);
        T.scheduleUntil(t0 + 8.5);
      }
      const d = (await off.startRendering()).getChannelData(0);
      const pcm = new Int16Array(d.length);
      for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
      let s = ''; const u8 = new Uint8Array(pcm.buffer);
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return btoa(s);
    });
    const data = Buffer.from(b64, 'base64'), sr = 22050;
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28);
    h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
    const dir = '/mnt/project-files/goo-run';
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/sound-preview.wav`, Buffer.concat([h, data]));
    A.log(`wrote ${dir}/sound-preview.wav (${((44 + data.length) / 1024).toFixed(0)} kB)`);
  },
};
