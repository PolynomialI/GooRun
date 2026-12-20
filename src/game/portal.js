'use strict';
// Every portal call goes through this one small adapter (brief rule 6). With no portal SDK on the
// page it is a stub: no ads, nothing to wait for. Poki and CrazyGames are detected only if the page
// loaded their SDK (the portal builds add that one script tag); the game itself loads nothing from
// outside. Calls follow each portal's docs (checked Dec 20, 2026):
//   Poki: sdk.poki.com/html5 (init, gameLoadingFinished, gameplayStart/Stop, commercialBreak, rewardedBreak)
//   CrazyGames v3: docs.crazygames.com/sdk/html5-v3 (init, game.loadingStart/Stop, game.gameplayStart/Stop, ad.requestAd)
// hooks: { mute(on) } silences the game while an ad actually plays; { block(on) } stops input
// while a break is requested or playing. A break always ends, even if the SDK never answers.

const AD_TIMEOUT = 45; // seconds: a break that never reports back is treated as finished

function makePortal(win, hooks, timeoutSec) {
  hooks = hooks || {};
  const timeout = (timeoutSec || AD_TIMEOUT) * 1000;
  const P = { kind: 'stub', ready: false, playing: false, inBreak: false, log: [] };
  const poki = win.PokiSDK, cg = win.CrazyGames && win.CrazyGames.SDK;
  if (poki && typeof poki.init === 'function') P.kind = 'poki';
  else if (cg && typeof cg.init === 'function') P.kind = 'crazygames';
  const note = (s) => { P.log.push(s); if (P.log.length > 50) P.log.shift(); };
  const safe = (fn) => { try { return fn(); } catch (e) { note('error ' + (e && e.message)); return undefined; } };

  // Start the SDK; always resolves (a failed SDK must not stop the game).
  P.init = () => {
    let p;
    if (P.kind === 'poki') p = safe(() => poki.init());
    else if (P.kind === 'crazygames') p = safe(() => cg.init());
    return Promise.resolve(p).catch(() => note('init failed')).then(() => {
      P.ready = true;
      if (P.kind === 'crazygames') safe(() => cg.game.loadingStart());
      note('init ' + P.kind);
    });
  };
  P.loadingDone = () => {
    if (P.kind === 'poki') safe(() => poki.gameLoadingFinished());
    else if (P.kind === 'crazygames') safe(() => cg.game.loadingStop());
    note('loadingDone');
  };
  P.gameplayStart = () => {
    if (P.playing || P.inBreak) return;
    P.playing = true;
    if (P.kind === 'poki') safe(() => poki.gameplayStart());
    else if (P.kind === 'crazygames') safe(() => cg.game.gameplayStart());
    note('gameplayStart');
  };
  P.gameplayStop = () => {
    if (!P.playing) return;
    P.playing = false;
    if (P.kind === 'poki') safe(() => poki.gameplayStop());
    else if (P.kind === 'crazygames') safe(() => cg.game.gameplayStop());
    note('gameplayStop');
  };
  // Rewarded ads exist only on a portal (the stub never offers one).
  P.canReward = () => P.kind !== 'stub';

  // One ad break; resolves to true if a rewarded ad played to the end.
  function brk(type) {
    if (P.inBreak) return Promise.resolve(false);
    P.gameplayStop();
    P.inBreak = true;
    if (hooks.block) hooks.block(true);
    let muted = false;
    const started = () => { if (!muted) { muted = true; if (hooks.mute) hooks.mute(true); note(type + ' started'); } };
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return; done = true;
        clearTimeout(timer);
        if (muted && hooks.mute) hooks.mute(false);
        if (hooks.block) hooks.block(false);
        P.inBreak = false;
        note(type + ' ended ' + (ok ? 'rewarded' : 'no reward'));
        resolve(!!ok);
      };
      const timer = setTimeout(() => finish(false), timeout);
      if (P.kind === 'poki') {
        const p = type === 'rewarded' ? safe(() => poki.rewardedBreak({ size: 'small', onStart: started })) : safe(() => poki.commercialBreak(started));
        Promise.resolve(p).then((r) => finish(type === 'rewarded' && r === true), () => finish(false));
      } else if (P.kind === 'crazygames') {
        const r = safe(() => cg.ad.requestAd(type === 'rewarded' ? 'rewarded' : 'midgame', {
          adStarted: started, adFinished: () => finish(type === 'rewarded'), adError: () => finish(false),
        }));
        if (r && typeof r.then === 'function') r.catch(() => finish(false));
      } else finish(false);
    });
  }
  // A break between levels (the portal decides whether an ad really plays).
  P.commercialBreak = () => brk('midgame');
  P.rewardedBreak = () => brk('rewarded');
  return P;
}
