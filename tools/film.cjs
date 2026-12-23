// Films the page by stepping its clock: node tools/film.cjs draw|swap|push outdir
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const [clip, dir] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1.2 }), p = await c.newPage();
  await p.addInitScript(() => {
    let q = [], t = 0; window.requestAnimationFrame = f => q.push(f);
    window.step = ms => { t += ms; const r = q; q = []; r.forEach(f => f(t)); };
    addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.id = 'cur'; d.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l15 12-7 1 4 7-3 1.500-4-7-5 5z" fill="#fff" stroke="#000" stroke-width="1.500"/></svg>'; d.style.cssText = 'position:fixed;z-index:99;pointer-events:none;left:-60px;top:0'; document.body.append(d);
      addEventListener('pointermove', e => { d.style.left = e.clientX - 5 + 'px'; d.style.top = e.clientY - 2 + 'px'; }, true); });
  });
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  let n = 0; const shot = async (k = 1) => { for (; k > 0; k--) { await p.evaluate(() => step(1000 / 30)); await p.screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); } };
  const skip = k => p.evaluate(k => { for (let i = 0; i < k; i++) step(1000 / 30); }, k);
  let at = [700, 500]; const move = async (to, k) => { const a = at; for (let i = 1; i <= k; i++) { const t = i / k, e = t * t * (3 - 2 * t); await p.mouse.move(a[0] + (to[0] - a[0]) * e, a[1] + (to[1] - a[1]) * e); await shot(); } at = to; };
  const mid = async s => { const r = await p.locator(s).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const R = await p.locator('#pad').boundingBox(), P = q => [R.x + q[0] * R.width / 400, R.y + q[1] * R.height / 400];
  if (clip === 'draw') {
    const { DOODLES } = await import('../src/doodles.js');
    await skip(200); await p.click('#clear'); await p.waitForTimeout(100); await skip(2); await shot(8);
    const cat = DOODLES.cat, order = [0, 9, 10, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => cat[i]);
    for (const i of order) {
      const s = cat[i], per = i ? 3 : 1 + Math.floor(s.length / 62); at = P(s[0]); await p.mouse.move(...at); await p.mouse.down();
      for (let k = 0; k < s.length; k += 1) { await p.mouse.move(...P(s[k])); if (k % per === 0) await shot(); }
      await p.mouse.up(); at = P(s[s.length - 1]);
    }
    // the search runs in real time; keep about a second of it
    for (let i = 0; i < 300; i++) { const done = await p.evaluate(() => document.querySelectorAll('#ways button').length); if (done) break; if (i < 14) await shot(2); else await p.waitForTimeout(50); }
    await shot(135);
  }
  if (clip === 'swap') {
    await skip(200);
    for (const [name, k] of [['bird', 92], ['dino', 92], ['ghost', 92], ['fish', 92]]) { const m = await mid(`#samples [aria-label=${name}]`); await move(m, 9); await p.mouse.click(...m); await shot(k); }
  }
  if (clip === 'push') {
    await skip(200); let m = await mid('#push'); await move(m, 10); await p.mouse.click(...m); await shot(6);
    await move(P([245, 200]), 12); await p.mouse.down(); await move(P([262, 150]), 26); await shot(6); await move(P([236, 205]), 22); await move(P([256, 165]), 18); await p.mouse.up(); await shot(12);
    for (let i = 0; i < 10; i++) { await p.evaluate(() => { document.querySelector('aside').scrollTop += 40; }); await shot(); }
    for (const i of [2, 3, 4, 1]) { m = await mid(`#inks button:nth-child(${i})`); await move(m, 10); await p.mouse.click(...m); await shot(14); }
    await p.evaluate(() => { document.querySelector('aside').scrollTop = 0; }); await move([780, 430], 12); for (let i = 0; i < 34; i++) { await p.mouse.wheel(0, 18); await shot(); } await shot(40);
  }
  await b.close(); console.log(clip, n, 'frames');
})();
