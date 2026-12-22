import fs from 'node:fs';
// The loading screen (index.html #load), put back after boot so it can be photographed half-way.
export default {
  sizes: [[1100, 720], [640, 360]],
  async run(A) {
    // the loading screen's own markup, taken from index.html (the page drops it after boot)
    const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8').match(/<div id="load">[\s\S]*?<\/svg><div class="bar"><i><\/i><\/div><\/div>/)[0].replace('<i></i>', '<i style="width:55%"></i>');
    await A.eval((h) => { document.getElementById('load')?.remove(); document.body.insertAdjacentHTML('beforeend', h); }, html);
    await new Promise((r) => setTimeout(r, 300));
    const f = `${A.size[0]}x${A.size[1]}`;
    await A.page.screenshot({ path: new URL(`../../shots/loading/loading_${f}.jpg`, import.meta.url).pathname, type: 'jpeg', quality: 90 });
    A.log('shot loading ' + f);
  },
};
