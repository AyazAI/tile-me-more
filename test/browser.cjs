// Drives the built page in Chrome: samples, drawing, pushing, sharing, saving.
const { chromium } = require('playwright'), path = require('path');
const out = process.argv[2] || '/tmp', url = 'file://' + path.resolve(__dirname, '../index.html');
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (o, u = url) => { const c = await b.newContext({ acceptDownloads: true, ...o }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto(u); return p; };
  const say = p => p.locator('#say').textContent();
  const desk = async () => {
    const p = await open({ viewport: { width: 1400, height: 860 } });
    await p.waitForTimeout(1300); await p.screenshot({ path: out + '/d-loose.png' });
    await p.waitForTimeout(2200); await p.screenshot({ path: out + '/d-cat.png' }); console.log('cat:', await say(p));
    // draw a leaf-like shape with a face
    await p.click('#clear'); const r = await p.locator('#pad').boundingBox();
    const stroke = async pts => { await p.mouse.move(r.x + pts[0][0], r.y + pts[0][1]); await p.mouse.down(); for (const q of pts) await p.mouse.move(r.x + q[0], r.y + q[1], { steps: 2 }); await p.mouse.up(); };
    const pts = []; for (let i = 0; i <= 50; i++) { const a = i / 50 * 6.283, k = 90 + 35 * Math.sin(3 * a) + 15 * Math.cos(2 * a); pts.push([164 + k * Math.cos(a), 160 + k * Math.sin(a)]); }
    const t = Date.now(); await stroke(pts); await stroke([[140, 140], [142, 152]]); await stroke([[180, 140], [182, 152]]); await stroke([[145, 175], [162, 188], [182, 175]]);
    await p.waitForFunction(() => document.querySelectorAll('#ways button').length > 0, null, { timeout: 40000 }); console.log('searched in', Date.now() - t, 'ms'); await p.waitForTimeout(3200);
    await p.screenshot({ path: out + '/d-draw.png' }); console.log('drawn:', await say(p));
    await p.click('#push'); await p.mouse.move(r.x + 164 + 105, r.y + 160); await p.mouse.down(); await p.mouse.move(r.x + 164 + 135, r.y + 150, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(200);
    await p.screenshot({ path: out + '/d-push.png' }); console.log('pushed:', await say(p));
    await p.click('[aria-label="Blank, to colour in"]'); await p.waitForTimeout(200);
    const gaps = () => p.evaluate(() => { const c = document.getElementById('plane'), d = c.getContext('2d').getImageData(372, 0, c.width - 372, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 201 && d[i + 1] === 211 && d[i + 2] === 214) n++; return n; });
    let left = await gaps(); await p.mouse.move(900, 400); await p.mouse.wheel(0, 900); await p.waitForTimeout(600); left += await gaps();
    console.log('gap pixels, normal and zoomed out:', left); if (left) errs.push('gaps left');
    await p.click('#link'); await p.waitForTimeout(100); const link = p.url(); console.log('link length', link.length, await say(p));
    for (const id of ['#png', '#svg']) { const [d] = await Promise.all([p.waitForEvent('download'), p.click(id)]); await d.saveAs(out + '/' + d.suggestedFilename()); }
    const q = await open({ viewport: { width: 1400, height: 860 } }, link); await q.waitForTimeout(3300); console.log('from link:', await say(q)); if (!(await q.evaluate(() => location.hash)).split('!')[4]) errs.push('pushes missing from link'); await q.click('#push'); await q.screenshot({ path: out + '/d-link.png' });
  };
  const phone = async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await p.waitForTimeout(3300); await p.screenshot({ path: out + '/m.png' }); console.log('sideways scroll:', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    await p.click('[aria-label=bird]'); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/m-full.png', fullPage: true });
  };
  await Promise.all([desk(), phone()]); await b.close();
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no page errors'); process.exit(errs.length ? 1 : 0);
})();
