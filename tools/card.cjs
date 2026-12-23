// node tools/card.cjs   makes card.png (1200 x 630) from the page itself
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(3300);
  await p.addStyleTag({ content: 'aside{width:372px;justify-content:center;gap:16px}aside>:not(h1):not(p):not(.pad),#say,.bar{display:none!important}h1{font-size:66px}aside p{font-size:21px}' });
  await p.waitForTimeout(200); await p.screenshot({ path: 'card.png' }); await b.close();
})();
