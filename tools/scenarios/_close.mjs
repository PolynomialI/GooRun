export default { sizes: [[1100, 720]], query: 'level=dev/m1shots', async run(A) {
  const ch = process.env.CH || 'goob';
  await A.eval(([n, c]) => window.__goo.start(n, c), ['dev/m1shots', ch]);
  await A.adv(0.7, null);
  await A.eval(() => GAME.ui.show(null));
  if (process.env.EXPR) { await A.eval(process.env.EXPR); await A.adv(1 / 60, null); }
  for (const [i, c] of [[0, [0, 0.25, 2.2, 40]], [1, [0, 1.6, 1.8, 42, -0.2]]]) { await A.eval((c) => window.__goo.camOverride(c), c); await A.shot('close_' + ch + '_' + i); }
} };
