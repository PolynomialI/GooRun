// The loading screen (index.html #load), put back after boot so it can be photographed half-way.
export default {
  sizes: [[1100, 720], [640, 360]],
  async run(A) {
    await A.eval(() => document.body.insertAdjacentHTML('beforeend', '<div id="load"><div class="blob"></div><div class="bar"><i style="width:55%"></i></div></div>'));
    await new Promise((r) => setTimeout(r, 300));
    const f = `${A.size[0]}x${A.size[1]}`;
    await A.page.screenshot({ path: new URL(`../../shots/loading/loading_${f}.jpg`, import.meta.url).pathname, type: 'jpeg', quality: 90 });
    A.log('shot loading ' + f);
  },
};
