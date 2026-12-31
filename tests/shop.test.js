// Drives the shop window page. Run: node tests/shop.test.js   (SHOTS=<folder> saves pictures)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS;
const types = { '.html': 'text/html', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
let passed = 0, failed = 0, list = [];
const check = (name, ok, extra = '') => { ok ? passed++ : failed++; if (!ok) console.log('FAIL', name, extra); };
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p === '/shop/skips.json') { if (!list) { res.writeHead(500); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ skips: list })); }
  fs.readFile(path.join(root, p.replace(/\/$/, '/index.html')), (e, d) => { res.writeHead(e ? 404 : 200, { 'Content-Type': types[path.extname(p)] || 'text/html' }); res.end(d); });
});
(async () => {
  const real = JSON.parse(fs.readFileSync(path.join(root, 'shop/skips.json'), 'utf8')).skips;
  check('the published list is valid', Array.isArray(real) && real.length <= 100 && real.every(s => ['drink', 'food', 'shopping', 'transport', 'fun', 'other'].includes(s.kind) && s.price > 0 && Object.keys(s).length === 2));
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`, browser = await chromium.launch(), errors = [], outside = [];
  for (const [w, h] of [[390, 844], [360, 640], [1280, 720]]) {
    const at = ' ' + w;
    const open = async (query = '', still) => {
      const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: still ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
      await c.route(u => !u.href.startsWith(base), r => { if (!/fonts\./.test(r.request().url())) outside.push(r.request().url()); r.abort(); });
      const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + 'shop/' + query); await p.waitForTimeout(400); return p;
    };
    const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, `${n}-${w}.png`), fullPage: true }); };
    const items = p => p.locator('.spot img').count(), left = p => p.innerText('#left');
    const fits = async (p, n) => check(n + ' fits' + at, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('button, .link, .fields input, fieldset label')].every(b => { const r = b.getBoundingClientRect(); return !r.width || (r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth); })));
    list = [];
    let p = await open();
    check('opens full' + at, await items(p) === 100 && (await left(p)).includes('100'));
    check('every kind is in the window' + at, await p.evaluate(() => new Set(spots.map(s => s.kind)).size === 6 && new Set(spots.map(s => s.order)).size === 100));
    check('the shop is a photograph' + at, await p.evaluate(async () => (await Promise.all(['.front', '.shutter', '.step'].map(s => { const i = new Image(); i.src = getComputedStyle(document.querySelector(s)).backgroundImage.slice(5, -2); return i.decode().then(() => i.naturalWidth > 800, () => false); }))).every(Boolean)));
    check('every item stands inside the window' + at, await p.evaluate(() => { const w = document.getElementById('window').getBoundingClientRect(); return [...document.querySelectorAll('.spot img')].every(i => { const b = i.getBoundingClientRect(); return b.left >= w.left - 2 && b.right <= w.right + 2 && b.top >= w.top && b.bottom <= w.bottom + 6; }); }));
    await p.waitForTimeout(1600); check('the lights come on' + at, await p.evaluate(() => getComputedStyle(document.querySelector('.dark')).opacity === '0'));
    await fits(p, 'window'); await shot(p, 'full');
    await p.click('#open'); await fits(p, 'form'); await shot(p, 'form');
    await p.click('#form .main'); check('an empty form goes nowhere' + at, await p.isVisible('#form') && await items(p) === 100);
    await p.fill('#what', '   '); await p.fill('#price', '20'); await p.click('#form .main'); check('spaces are not a skip' + at, await items(p) === 100);
    await p.check('[value=fun]', { force: true }); await p.fill('#what', '<b>כרטיס</b>'); await p.fill('#price', '45.5'); await p.click('#form .main');
    await p.waitForTimeout(1300);
    check('one item fell, of the kind chosen' + at, await items(p) === 99 && await p.evaluate(() => spots.find(s => s.gone).kind === 'fun') && (await left(p)).includes('99'));
    check('the words are shown as typed' + at, (await p.innerText('#line')).includes('<b>כרטיס</b> ב־45.5 ₪'));
    await fits(p, 'done'); await shot(p, 'done');
    await p.click('#copy'); check('the comment is copied' + at, await p.evaluate(() => navigator.clipboard.readText()) === await p.innerText('#line'));
    await p.reload(); await p.waitForTimeout(300); check('a visit leaves nothing behind' + at, await items(p) === 100 && await p.evaluate(() => localStorage.length === 0));
    await p.context().close();

    list = Array.from({ length: 30 }, () => ({ kind: 'drink', price: 16 }));
    p = await open(); check('everyone sees the shared skips' + at, await items(p) === 70 && (await left(p)).includes('70'));
    check('the price tags can be read' + at, await p.evaluate(() => { const w = document.getElementById('window').getBoundingClientRect(); return [...document.querySelectorAll('.spot i')].every(i => { const b = i.getBoundingClientRect(); return b.bottom <= w.bottom + 1 && parseFloat(getComputedStyle(i).fontSize) >= 10; }); }));
    if (shots) await p.waitForTimeout(1600); await shot(p, 'thirty'); await p.context().close();
    list = Array.from({ length: 99 }, () => ({ kind: 'food', price: 60 }));
    p = await open(); check('one left reads right' + at, await left(p) === 'נשאר פריט אחד'); check('still open at 99' + at, await p.isVisible('#open')); await p.context().close();
    list.push({ kind: 'food', price: 60 }, { kind: 'food', price: 60 });
    p = await open(); await p.waitForTimeout(2600);
    check('closes at 100' + at, await items(p) === 0 && await left(p) === 'סגור' && await p.innerText('#sum') === '₪6,000' && !await p.isVisible('#open'));
    check('the shutter covers the window' + at, await p.evaluate(() => { const a = shutter.getBoundingClientRect(), b = $('shelves').getBoundingClientRect(); return a.top <= b.top && a.bottom >= b.bottom; }));
    await shot(p, 'closed'); await p.context().close();
    list = null; p = await open(); check('no list, still a window' + at, await items(p) === 100); await p.context().close();
    list = []; p = await open('?demo', true); check('the demo says so' + at, await p.isVisible('#demo'));
    await p.waitForFunction(() => document.getElementById('front').classList.contains('shut'), null, { timeout: 30000 }); check('the demo reaches the end' + at, await left(p) === 'סגור'); await p.context().close();
  }
  check('nothing is sent out', !outside.length, outside.join(' ')); check('no page errors', !errors.length, errors.join(' | '));
  console.log(`${passed} passed, ${failed} failed`);
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
