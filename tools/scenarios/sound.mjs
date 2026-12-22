// Milestone 6: the sound check. Every sound and each world's music is rendered offline in the page
// (OfflineAudioContext, the same code and mixing graph as the game) and measured: peak and loudness
// in dBFS. Fails if anything is silent or clips. Then checks the live context starts only after a key.
export default {
  sizes: [[1100, 720]],
  query: '',
  async run(A) {
    const before = await A.eval(() => !!GAME.audio.ctx);
    const r = await A.page.evaluate(async () => {
      const sr = 44100, out = [];
      const stats = (buf, from) => {
        let peak = 0, sum = 0, n = 0;
        for (let ch = 0; ch < buf.numberOfChannels; ch++) {
          const d = buf.getChannelData(ch);
          for (let i = Math.floor(from * sr); i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += v * v; n++; }
        }
        const db = (x) => (x > 0 ? 20 * Math.log10(x) : -999);
        return { peak: db(peak), rms: db(Math.sqrt(sum / n)) };
      };
      for (const [name, k] of [['land', 0.3], ['land', 1], ['boing'], ['gold'], ['fall'], ['pop'], ['finish'], ['tap']]) {
        const off = new OfflineAudioContext(2, sr * 2, sr);
        const S = makeAudio(); S.attach(off, true); S.setVolumes({ music: 0.6, sfx: 0.8 });
        S.play(name, k, 0.1);
        out.push(Object.assign({ what: name + (k != null ? ' ' + k : '') }, stats(await off.startRendering(), 0)));
      }
      for (let w = 0; w <= 6; w++) {
        // 45 s, and the main part (after 25 s) on its own, so a quiet intro can't hide a loud song
        const sec = 45;
        const off = new OfflineAudioContext(2, sr * sec, sr);
        const S = makeAudio(); S.attach(off, true); S.setVolumes({ music: 0.6, sfx: 0.8 });
        S.music(w); S.scheduleUntil(sec - 1);
        const buf = await off.startRendering(), all = stats(buf, 3), main = stats(buf, 25);
        out.push({ what: 'music ' + TRACKS[w].name + ' (' + ['menus', 'Sunset Candy', 'Lagoon Dusk', 'Aurora Night', 'Citrus Noon', 'Neon Storm', 'endless and levels 4, 8'][w] + ')', peak: all.peak, rms: all.rms, main: main.rms });
      }
      return out;
    });
    A.log('| Sound | Peak (dBFS) | Loudness, RMS (dBFS) | Music after 25 s, RMS |');
    A.log('| --- | --- | --- | --- |');
    for (const x of r) A.log(`| ${x.what} | ${x.peak.toFixed(1)} | ${x.rms.toFixed(1)} | ${x.main != null ? x.main.toFixed(1) : ''} |`);
    const bad = r.filter((x) => x.peak > -1 || x.peak < -60);
    if (bad.length) throw new Error('silent or clipping: ' + bad.map((x) => x.what).join(', '));
    // the live context: none before input, running after a key press
    await A.page.keyboard.press('KeyA');
    await new Promise((res) => setTimeout(res, 300));
    const after = await A.eval(() => GAME.audio.ctx && GAME.audio.ctx.state);
    A.log(`audio context before any input: ${before ? 'made' : 'none'}; after a key press: ${after}`);
    if (before) throw new Error('audio started before any input');
    // muting (ads, hidden tab) drops the master gain to 0
    await A.eval(() => GAME.audio.mute('ad', true));
    await new Promise((res) => setTimeout(res, 400));
    const g = await A.eval(() => GAME.audio.master.gain.value);
    A.log(`master gain while an ad plays: ${g.toFixed(3)}`);
    await A.eval(() => GAME.audio.mute('ad', false));
    if (g > 0.01) throw new Error('not muted during the ad');
  },
};
