// Drives the whole app in a browser. Run: node tests/screens.test.js
// WIDTH=390 or WIDTH=360 runs one size, so the two can run side by side.
// SHOTS=<folder> also saves a picture of every screen.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
let passed = 0, failed = 0;
const check = (name, ok, extra = '') => { ok ? passed++ : failed++; if (!ok) console.log('FAIL', name, extra); };

const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (err, data) => { res.writeHead(err ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'text/plain' }); res.end(data); });
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  async function open(width, height, data) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
    await context.route(u => !u.href.startsWith(url), r => r.abort());
    if (data) await context.addInitScript(d => { if (!localStorage.skipapp_data) localStorage.skipapp_data = JSON.stringify(d); }, data);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    return page;
  }
  const active = page => page.evaluate(() => document.querySelector('.screen.active').id);
  const go = async (page, id) => { await page.evaluate(i => goTo(i), id); await page.waitForTimeout(700); };
  // The agreed wording, as it is read on the screen.
  const reads = async (page, name, ...texts) => {
    const all = await page.evaluate(() => document.querySelector('.screen.active').innerText + '\n' + document.getElementById('tabs').innerText);
    check(name + ' wording', texts.every(x => all.includes(x)), texts.filter(x => !all.includes(x)).join(' | '));
  };
  const drawnInside = (page, stage) => page.evaluate(id => { const s = document.getElementById(id), b = s.getBoundingClientRect().bottom; return [...s.children].every(c => c.getBoundingClientRect().bottom <= b + 1) && s.querySelector('svg').getBoundingClientRect().bottom <= b - 10; }, stage);
  // The receipt's dates: one line, inside the paper, a gap from the name, and the earlier date first as it is read.
  const oneLine = () => {
    const top = document.querySelector('.paper-top'), span = top.querySelector('span'), a = top.querySelector('b').getBoundingClientRect(), b = span.getBoundingClientRect(), p = top.getBoundingClientRect();
    return b.height < 24 && Math.max(a.left - b.right, b.left - a.right) >= 6 && b.left >= p.left - 0.5 && b.right <= p.right + 0.5 && getComputedStyle(span).direction === (currentLang === 'he' ? 'rtl' : 'ltr');
  };
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  // Nothing sideways, and every visible control big enough and inside the screen.
  const fits = async (page, name) => {
    const bad = await page.evaluate(() => {
      const s = document.querySelector('.screen.active'), out = [];
      if (s.scrollWidth > s.clientWidth + 1) out.push('scrolls sideways');
      const tabs = document.getElementById('tabs');
      if (!tabs.hidden && s.getBoundingClientRect().bottom > tabs.getBoundingClientRect().top + 1) out.push('the bar covers the screen');
      const title = s.querySelector('.scene-title');
      if (title && !title.textContent.trim()) out.push('no title');
      if (title && title.getBoundingClientRect().top < s.getBoundingClientRect().top) out.push('the title is cut off');
      [...s.querySelectorAll('button, summary'), ...tabs.querySelectorAll('button')].forEach(b => {
        const r = b.getBoundingClientRect(), who = b.id || b.className || b.textContent.trim().slice(0, 20);
        if (!r.width || getComputedStyle(b).visibility === 'hidden') return;
        if (r.left < -1 || r.right > innerWidth + 1) out.push('off screen: ' + who);
        if (!b.textContent.trim() && !b.getAttribute('aria-label') && !b.matches('[aria-hidden]')) out.push('no name: ' + who);
        if (r.width < 43.5 || r.height < 43.5) out.push(`small ${r.width | 0}x${r.height | 0}: ` + who);
      });
      return out;
    });
    check(name + ' fits', !bad.length, bad.join('; '));
  };

  const cats = ['drink', 'food', 'shopping', 'transport', 'fun', 'other'], price = { drink: 16, food: 60, shopping: 120, transport: 35, fun: 45, other: 8 };
  const now = Date.now();
  const skips = Array.from({ length: 12 }, (_, i) => ({ id: now - 9e8 + i, type: 'skip', category: cats[i % 6], description: '', amount: price[cats[i % 6]], date: new Date(now - (11 - i) * 7e7).toISOString() }));
  const buy = (category, n, amount) => Array.from({ length: n }, (_, i) => ({ id: category + i, type: 'purchase', category, amount, date: new Date(now - i * 864e5).toISOString() }));
  const purchases = [...buy('drink', 26, 16), ...buy('food', 5, 60), ...buy('shopping', 1, 120), ...buy('transport', 2, 20), ...buy('fun', 3, 45), ...buy('other', 1, 5)];
  const user = { uid: 'me', name: 'Test', email: 'test@example.com', language: 'he', symbol: 'sun' };

  // Every text the page asks for exists in both languages.
  const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const asked = new Set([...source.matchAll(/data-i18n(?:-[a-z]+)?="(\w+)"|\bt\('(\w+)'[,)]/g)].map(m => m[1] || m[2]));
  for (const key of asked) check('text in both languages: ' + key, (source.match(new RegExp('^ {8}' + key + ':', 'gm')) || []).length === 2);

  // Both sizes at once: each has its own browser context.
  const sizes = [[390, 844], [360, 640]].filter(([w]) => !process.env.WIDTH || process.env.WIDTH === String(w));
  await Promise.all(sizes.map(async ([w, h]) => {
    const at = ` ${w}`;
    // ---- Home: first run, price once, repeat, correct, undo
    let page = await open(w, h);
    // ---- Someone new: a short practice on the real screens, kept apart from their data
    const press = text => page.click(`.screen.active button:has-text("${text}"):visible`);
    const kept = () => page.evaluate(() => JSON.parse(localStorage.skipapp_data || '{}'));
    check('a newcomer lands straight in the app' + at, await active(page) === 'dashboard' && await page.isVisible('#tabs') && !await page.isVisible('#tour-bar'));
    const whole = async name => { await fits(page, name + at); check(name + ' fits without scrolling' + at, await page.evaluate(() => { const s = document.querySelector('.screen.active'); return s.scrollHeight <= s.clientHeight + 1; }));
      check(name + ' can be left' + at, await page.isVisible('#tour-bar button') && await page.evaluate(() => document.querySelector('.screen.active').getBoundingClientRect().top >= document.getElementById('tour-bar').getBoundingClientRect().bottom - 1)); };
    await go(page, 'settings-screen'); await press('ניסיון קצר'); await page.waitForTimeout(1400);
    await reads(page, 'practice touch' + at, 'ויתרת על קפה?', 'נוגעים בכוס ומזינים כמה היה עולה.');
    await shot(page, 'tour-touch' + w); await whole('practice touch');
    check('only the cup can be touched' + at, await page.locator('#picks .pick:enabled').count() === 1 && await page.isEnabled('.pick.guide[data-category=drink]') && await page.locator('#tabs button:enabled').count() === 1);
    await page.click('.pick[data-category=drink]'); await shot(page, 'tour-price' + w); await whole('practice price');
    await page.click('#price-pad button:has-text("1")'); await page.click('#price-pad button:has-text("6")'); await page.click('#price-ok');
    await page.waitForTimeout(6000);
    check('practice waits for the twin' + at, await page.isVisible('#tour-tip') && await page.isVisible('#skip-chip') && !await page.isVisible('#picks') && await page.isVisible('#tabs .guide[data-tab=twin-screen]'));
    await reads(page, 'practice twin tip' + at, 'נרשם דילוג · שתייה · ₪16', 'כאן רואים מה היה קורה אילו קנית');
    check('the tip points at the twin' + at, await page.evaluate(() => { const tip = document.getElementById('tour-tip').getBoundingClientRect(), tab = document.querySelector('#tabs .guide').getBoundingClientRect(); return tab.top - tip.bottom >= 0 && tab.top - tip.bottom < 40 && Math.abs(tip.right - tip.width * 0.375 - (tab.left + tab.right) / 2) < 16; }));
    await shot(page, 'tour-twin-tip' + w); await whole('practice twin tip');
    await page.click('#skip-chip button:last-child');
    check('undo in practice asks again' + at, await page.isVisible('.pick.guide') && !await page.isVisible('#tour-tip'));
    await page.click('.pick[data-category=drink]'); await page.click('#price-pad button:has-text("9")'); await page.click('#price-ok');
    await page.click('#tabs [data-tab=twin-screen]'); await page.waitForTimeout(1200);
    check('the twin bought the practice cup' + at, await active(page) === 'twin-screen' && (await page.innerText('#twin-sum')).includes('9') && await page.innerText('.ring-count') === '1\nדילוג' && !await page.isVisible('.tab-item'), await page.innerText('.ring-count'));
    await shot(page, 'tour-twin' + w); await whole('practice twin');
    await press('לקבלה השבועית'); await page.waitForTimeout(2000);
    check('practice ends at the receipt' + at, await active(page) === 'receipt-screen' && !await page.isVisible('#receipt-share'));
    await shot(page, 'tour-receipt' + w); await whole('practice receipt');
    check('nothing of the practice is stored' + at, !(await kept()).skips);
    await press('מתחילים עם הנתונים שלי'); await page.waitForTimeout(300);
    check('then the real, empty app' + at, await active(page) === 'dashboard' && await page.evaluate(() => app.skips.length === 0 && !toTwin && !tour) && !await page.isVisible('#tour-bar') && await page.locator('#picks .pick:enabled').count() === 6 && await page.locator('#tabs button:enabled').count() === 4 && !await page.isVisible('#tour-tip') && !(await kept()).skips.length);
    await page.reload(); await page.waitForTimeout(300);
    check('practice does not use up the guide' + at, await active(page) === 'dashboard' && await page.isVisible('.pick.guide[data-category=drink]') && await page.evaluate(() => !app.guide));
    // Left halfway, by the button or by going back.
    await page.evaluate(() => { localStorage.clear(); }); await page.reload();
    await go(page, 'settings-screen'); await press('ניסיון קצר'); await page.click('#tour-bar button');
    check('practice can be left at once' + at, await active(page) === 'dashboard' && !await page.isVisible('#tour-bar'));
    await go(page, 'settings-screen'); await press('ניסיון קצר'); await page.goBack(); await page.waitForTimeout(150);
    check('practice again from the account, and back leaves it' + at, await active(page) === 'dashboard' && !await page.isVisible('#tour-bar') && await page.evaluate(() => !tour));
    await page.evaluate(() => { localStorage.clear(); }); await page.reload();
    check('opens on home' + at, await active(page) === 'dashboard');
    const noScroll = () => page.evaluate(() => { const s = document.getElementById('dashboard'); return s.scrollHeight <= s.clientHeight + 1; });
    check('first home fits without scrolling' + at, await noScroll());
    check('says what to do' + at, await page.isVisible('#home-title') && await page.isVisible('#home-say'));
    check('a word under every picture' + at, (await page.locator('.pick').allInnerTexts()).every(x => x.trim()));
    check('four named tabs' + at, (await page.locator('#tabs button').allInnerTexts()).filter(x => x.trim()).length === 4);
    await reads(page, 'first home' + at, 'על מה דילגת היום?', 'נוגעים בתמונה ומזינים כמה זה היה עולה.', 'שתייה', 'אוכל', 'קניות', 'תחבורה', 'בילויים', 'אחר', 'דילוג', 'התאום', 'הוצאות', 'חשבון');
    check('only the cup is pointed at' + at, await page.locator('.guide').count() === 1 && await page.isVisible('.pick.guide[data-category=drink]'));
    check('no week yet' + at, !await page.isVisible('#week-bar'));
    check('the only cup is the one to touch' + at, await page.locator('#dashboard img[src*=drink]:visible').count() === 1 && !await page.isVisible('#stack-stage') && !await page.isVisible('#mini-receipt'));
    check('any category can be the first' + at, await page.locator('#picks .pick:enabled').count() === 6);
    check('the pictures fill the first screen' + at, await page.evaluate(() => { const p = document.getElementById('picks').getBoundingClientRect(), say = document.getElementById('home-say').getBoundingClientRect(), tabs = document.getElementById('tabs').getBoundingClientRect(); return p.top >= say.bottom && p.bottom <= tabs.top && p.height >= (tabs.top - say.bottom) * 0.6; }));
    await page.waitForTimeout(1400); await shot(page, 'first' + w); await fits(page, 'first' + at);
    for (const tab of ['twin-screen', 'leak-screen']) {
      await page.click(`#tabs [data-tab=${tab}]`);
      check('empty ' + tab + ' explains itself' + at, await page.isVisible(`#${tab} .empty p`) && !await page.isVisible(`#${tab} .viz`));
      await shot(page, 'empty-' + tab + w); await fits(page, 'empty ' + tab + at);
      await page.click(`#${tab} .empty button`);
      const leads = tab === 'leak-screen' ? 'purchase-form' : 'dashboard';
      check('and leads to ' + leads + at, await active(page) === leads);
    }
    await page.click('#tabs [data-tab=dashboard]');
    await page.click('.pick[data-category=drink]');
    check('pricing hides the tabs' + at, !await page.isVisible('#tabs'));
    await shot(page, 'price' + w); await fits(page, 'price' + at);
    await page.click('#price-pad button:has-text("1")'); await page.click('#price-pad button:has-text("6")');
    await page.click('#price-ok');
    const amounts = () => page.evaluate(() => app.skips.map(s => s.amount).join());
    check('first skip stored' + at, await amounts() === '16');
    await page.click('.pick[data-category=drink]');
    check('the pile takes its place after a skip' + at, await page.isVisible('#stack-stage'));
    check('second skip is one tap' + at, await amounts() === '16,16');
    await reads(page, 'after a skip' + at, 'נרשם דילוג · שתייה · ₪16', 'תיקון', 'ביטול');
    await page.waitForTimeout(700); await shot(page, 'chip' + w); await fits(page, 'chip' + at);
    await page.click('#chip-price'); await page.click('#price-pad button:has-text("9")'); await page.click('#price-ok');
    check('price corrected' + at, await amounts() === '16,9');
    check('the next price is written under the picture' + at, (await page.innerText('.pick[data-category=drink]')).includes('₪9') && !(await page.innerText('.pick[data-category=food]')).includes('₪'));
    await page.click('.pick[data-category=drink]'); await page.click('#skip-chip button:last-child');
    check('skip undone' + at, await amounts() === '16,9');
    await page.reload();
    check('survives reload' + at, await amounts() === '16,9');
    // ---- Spending is about purchases, whatever was skipped
    const openMoney = async () => { await page.click('#tabs [data-tab=leak-screen]'); await page.waitForTimeout(500); };
    const stage = () => page.innerText('#leak-stage');
    await openMoney();
    check('spending opens on purchases' + at, await page.textContent('#leak-heading') === 'הוצאות' && await page.isVisible('#leak-screen .empty') && await page.locator('.leak:visible').count() === 0);
    await reads(page, 'no purchases yet' + at, 'כאן יופיעו הקניות שלך, לפי קטגוריה.', 'הוספת קנייה');
    await shot(page, 'no-purchases' + w); await fits(page, 'no purchases yet' + at);
    check('the switch stays above' + at, await page.evaluate(() => document.getElementById('leak-mode').getBoundingClientRect().bottom <= document.querySelector('#leak-screen .empty').getBoundingClientRect().top));
    await page.click('#leak-mode [data-mode=skipped]'); await page.waitForTimeout(400);
    check('the skips are still one touch away' + at, (await stage()).includes('25') && !await page.isVisible('#leak-screen .empty'));
    await openMoney();
    check('and it opens on purchases again' + at, await page.isVisible('#leak-screen .empty'));
    await page.click('#leak-screen .empty button');
    await reads(page, 'purchase' + at, 'מה קנית?', 'נוגעים בתמונה של מה שקנית.');
    await shot(page, 'buy' + w); await fits(page, 'purchase pictures' + at);
    await page.click('#buy-picks [data-category=drink]');
    check('nothing to save without a price' + at, await page.isDisabled('#buy-save') && !await page.isVisible('#tabs'));
    await page.goBack(); await page.waitForTimeout(100);
    check('back returns to the pictures' + at, await active(page) === 'purchase-form' && await page.isVisible('#buy-picks'));
    await page.click('#buy-picks [data-category=drink]');
    for (const k of ['1', '2', '.', '5', '0', '7']) await page.click(`#buy-pad button:text-is("${k}")`);
    check('agorot, two digits of them' + at, await page.textContent('#buy-value') === '₪12.50');
    for (let i = 0; i < 3; i++) await page.click('#buy-pad button:last-child');
    await shot(page, 'buy-price' + w); await fits(page, 'purchase price' + at);
    check('the price fits without scrolling' + at, await page.evaluate(() => { const s = document.getElementById('purchase-form'); return s.scrollHeight <= s.clientHeight + 1; }));
    await page.fill('#purchase-desc', 'Latte 2'); await page.click('#buy-save'); await page.waitForTimeout(500);
    check('the purchase is stored whole' + at, await page.evaluate(() => app.purchases.length === 1 && app.purchases[0].amount === 12 && app.purchases[0].description === 'Latte 2' && app.purchases[0].category === 'drink'));
    check('its category is named' + at, (await stage()).includes('שתייה'));
    const bought = async name => check(name + at, await active(page) === 'leak-screen' && (await stage()).includes('12') && !(await stage()).includes('25') && await page.getAttribute('#leak-mode [data-mode=spent]', 'aria-pressed') === 'true', await stage());
    await bought('a saved purchase is shown at once');
    await shot(page, 'bought' + w); await fits(page, 'after a purchase' + at);
    await page.click('#leak-mode [data-mode=skipped]');
    await page.click('#tabs [data-tab=dashboard]'); await openMoney();
    await bought('and after leaving and coming back');
    await page.reload(); await openMoney();
    await bought('and after a reload');
    check('the skips were not touched' + at, await amounts() === '16,9');
    // ---- A mistaken entry can be deleted, once confirmed, and stays deleted
    await go(page, 'history-screen'); await shot(page, 'history' + w); await fits(page, 'history' + at);
    check('three entries' + at, await page.locator('.history-del').count() === 3);
    await reads(page, 'history' + at, 'קנייה · ', 'דילוג · ', 'מחיקה');
    await page.click('.history-del[data-type=purchase]'); await page.click('#reauth-cancel');
    check('cancel keeps it' + at, await page.locator('.history-del').count() === 3);
    await page.click('.history-del[data-type=purchase]'); await shot(page, 'history-delete' + w); await page.click('#reauth-confirm'); await page.waitForTimeout(100);
    check('the purchase is gone, the skips are not' + at, await page.evaluate(() => app.purchases.length === 0 && app.removedPurchases.length === 1) && await amounts() === '16,9');
    await page.locator('.history-del[data-type=skip]').first().click(); await page.click('#reauth-confirm'); await page.waitForTimeout(100);
    check('a skip can go too' + at, await amounts() === '16');
    check('a sync does not bring them back' + at, await page.evaluate(async () => {
      const old = { skips: [...app.skips, { id: app.removedSkips.at(-1), amount: 9, date: new Date().toISOString() }], purchases: [{ id: app.removedPurchases[0], amount: 12, date: new Date().toISOString() }, { id: 5, category: 'food', amount: 7, date: new Date().toISOString() }] };
      let sent; const doc = { get: async () => ({ exists: true, data: () => old }), set: async v => { sent = v; } };
      const was = [db, currentUser, isFirebaseReady, window.firebase];
      db = { collection: () => ({ doc: () => doc }) }; currentUser = { uid: 'me' }; isFirebaseReady = () => true;
      window.firebase = { firestore: { FieldValue: { serverTimestamp: () => null } } };
      await pullFromCloud();
      [db, currentUser, isFirebaseReady, window.firebase] = was;
      return app.skips.length === 1 && app.purchases.map(p => p.id).join() === '5' && sent.purchases.length === 1 && sent.removedPurchases.length === 1;
    }));
    await openMoney();
    await page.goBack(); await page.waitForTimeout(100);
    check('back from spending is home' + at, await active(page) === 'dashboard');
    await go(page, 'settings-screen');
    check('guest sees where skips are kept' + at, await page.isVisible('#settings-screen .scene-say.guest-only'));
    await fits(page, 'guest account' + at); await shot(page, 'guest' + w);
    await page.context().close();

    // ---- Someone new is led through their own first skip, once
    const pointed = () => page.evaluate(() => [...document.querySelectorAll('.guide')].map(b => b.dataset.category || b.dataset.tab).join());
    const say = () => page.innerText('#home-say');
    const typeFirst = async item => { await page.click(`.pick[data-category=${item}]`); await page.click('#price-pad button:has-text("9")'); await page.click('#price-ok'); };
    page = await open(w, h);
    await typeFirst('food');
    check('any picture will do, and the twin is next' + at, await pointed() === 'twin-screen' && (await say()).includes('התאום'), await pointed());
    await page.waitForTimeout(700); await shot(page, 'guide-twin' + w); await fits(page, 'guide to the twin' + at);
    check('the guided home fits without scrolling' + at, await noScroll());
    await page.click('#skip-chip button:last-child');
    check('undoing the first skip starts over' + at, await pointed() === 'drink' && await page.evaluate(() => !app.guide));
    await typeFirst('drink'); await page.reload();
    check('a reload keeps the place' + at, await pointed() === 'twin-screen');
    await page.click('#tabs [data-tab=twin-screen]'); await page.waitForTimeout(700);
    check('the twin leads to the receipt' + at, await page.innerText('#twin-next') === 'לקבלה השבועית' && await pointed() === '');
    await shot(page, 'guide-receipt' + w); await fits(page, 'guide to the receipt' + at);
    await page.click('#twin-next');
    check('and the receipt ends it' + at, await active(page) === 'receipt-screen' && await page.evaluate(() => !app.guide && !JSON.parse(localStorage.skipapp_data).guide));
    await page.click('#tabs [data-tab=dashboard]');
    check('home is back to its usual words' + at, await pointed() === '' && await say() === 'כדי לרשום דילוג, נוגעים בתמונה של מה שלא קנית.');
    await page.click('#tabs [data-tab=twin-screen]');
    check('and so is the twin' + at, (await page.innerText('#twin-next')).includes('השקעת'));
    await page.evaluate(() => { app.skips = []; delete app.guide; applyLanguage('en'); goTo('dashboard'); }); await page.waitForTimeout(700);
    await fits(page, 'first home en' + at); check('first home fits in English' + at, await noScroll()); await shot(page, 'first-en' + w);
    await typeFirst('drink'); await page.waitForTimeout(700); await fits(page, 'guide en' + at); check('guided home fits in English' + at, await noScroll());
    await page.context().close();
    // Deleting that only skip from the history starts over too, instead of pointing at an empty twin.
    page = await open(w, h);
    await typeFirst('drink'); await go(page, 'history-screen');
    await page.click('.history-del'); await page.click('#reauth-confirm'); await page.waitForTimeout(100);
    await go(page, 'dashboard');
    check('deleting the only skip starts over' + at, await pointed() === 'drink' && await say() === 'נוגעים בתמונה ומזינים כמה זה היה עולה.' && await page.evaluate(() => !app.guide), await pointed() + ' ' + await say());
    // Someone who signs in to an account with a history turns out not to be new.
    await typeFirst('drink');
    const ledBefore = await pointed();
    await page.evaluate(async old => {
      const doc = { get: async () => ({ exists: true, data: () => ({ skips: old }) }), set: async () => {}, update: async () => {} };
      db = { collection: () => ({ doc: () => doc }) }; currentUser = { uid: 'me' }; isFirebaseReady = () => true;
      window.firebase = { firestore: { FieldValue: { serverTimestamp: () => null } } };
      await pullFromCloud();
    }, skips);
    check('a restored history ends the guide' + at, ledBefore === 'twin-screen' && await page.evaluate(() => app.skips.length) === 13 && await pointed() === '' && await page.evaluate(() => !JSON.parse(localStorage.skipapp_data).guide), await pointed());
    await page.context().close();
    // Whoever already has skips is never led.
    page = await open(w, h, { user, termsAccepted: true, skips: skips.slice(0, 1), purchases: [], streak: 1, lastActivity: null });
    await page.click('.pick[data-category=drink]');
    check('an existing user is not led' + at, await pointed() === '' && await page.evaluate(() => !app.guide));
    await page.context().close();

    // An old invite link just opens the app.
    page = await open(w, h);
    await page.goto(url + '?join=ABC123&c=x&by=y');
    check('old invite just opens the app' + at, await active(page) === 'dashboard' && !page.url().includes('join'));
    await page.context().close();

    // ---- Practice on top of real data, with a server answering in the middle of it
    page = await open(w, h, { user, termsAccepted: true, skips, purchases, streak: 3, lastActivity: null });
    check('someone with data is not welcomed' + at, await active(page) === 'dashboard');
    const stored = await page.evaluate(() => localStorage.skipapp_data);
    await page.evaluate(() => {
      window.sent = []; window.events = [];
      const doc = { get: () => new Promise(r => { window.answer = () => r({ exists: true, data: () => ({ skips: [{ id: 7, category: 'food', amount: 50, date: new Date().toISOString() }] }) }); }), set: async v => { sent.push(v); } };
      db = { collection: () => ({ doc: () => doc }) }; currentUser = { uid: 'me' }; isFirebaseReady = () => true; analytics = { logEvent: name => events.push(name) };
      window.firebase = { firestore: { FieldValue: { serverTimestamp: () => null } } };
      pullFromCloud(); scheduleCloudSync(); goTo('settings-screen'); startTour(); events.length = 0; answer();
    });
    check('the real pile is not in the practice' + at, await page.locator('.pile-item').count() === 0);
    await page.click('.pick[data-category=drink]'); await page.click('#price-pad button:has-text("5")'); await page.click('#price-ok'); await page.waitForTimeout(1500);
    check('practice sends, stores and counts nothing' + at, await page.evaluate(() => sent.length === 0 && events.length === 0 && app.skips.length === 1) && await page.evaluate(() => localStorage.skipapp_data) === stored);
    await page.click('#tour-bar button'); await page.evaluate(() => answer()); await page.waitForTimeout(1500);
    check('the real data returns, and the missed sync runs' + at, await page.evaluate(() => app.skips.length === 13 && app.skips.some(s => s.id === 7) && !app.skips.some(s => s.amount === 5) && app.purchases.length === 38 && sent.length > 0 && sent.every(v => v.skips.length === 13 && v.purchases.length === 38)));
    await page.context().close();

    // ---- The demo: full from the first moment, and apart from the real data
    page = await open(w, h, { user, termsAccepted: true, skips: skips.slice(0, 1), purchases: [], streak: 1, lastActivity: null });
    const real = await page.evaluate(() => localStorage.skipapp_data);
    await page.goto(url + '?demo'); await page.waitForTimeout(500);
    check('the demo says what it is' + at, await page.isVisible('#demo-bar') && (await page.innerText('#demo-bar')).includes('נתוני דוגמה'));
    check('the demo never reaches the server' + at, await page.evaluate(() => !isFirebaseReady() && !auth && !analytics));
    check('this week has eight skips' + at, await page.evaluate(() => weekSkips().length) === 8);
    check('nothing is in the future' + at, await page.evaluate(() => [...app.skips, ...app.purchases].every(r => new Date(r.date) <= new Date())));
    check('demo home fits without scrolling' + at, await page.evaluate(() => { const s = document.getElementById('dashboard'); return s.scrollHeight <= s.clientHeight + 1; }));
    for (const id of ['dashboard', 'twin-screen', 'leak-screen', 'investment-screen', 'receipt-screen', 'settings-screen', 'purchase-form', 'history-screen']) {
      await go(page, id); if (id === 'twin-screen' || id === 'receipt-screen') await page.waitForTimeout(1800);
      await shot(page, 'demo-' + id + w); await fits(page, 'demo ' + id + at);
      check('the demo bar covers nothing on ' + id + at, await page.evaluate(() => document.querySelector('.screen.active').getBoundingClientRect().top >= document.getElementById('demo-bar').getBoundingClientRect().bottom - 1));
      check('no empty screen in the demo: ' + id + at, !await page.isVisible('.screen.active .empty'));
    }
    check('no sign-up inside the demo' + at, await page.locator('.settings-section.guest-only:visible').count() === 0);
    await go(page, 'dashboard');
    await reads(page, 'the demo asks about the coffee' + at, 'ויתרת על קפה ב־₪16?', 'נגיעה בכוס תרשום את הדילוג.');
    check('and points at the cup' + at, await page.locator('.pick.guide').count() === 1 && await page.locator('.pick[data-category=drink].guide').count() === 1);
    await page.click('.pick[data-category=drink]'); await page.waitForTimeout(1000);
    check('the cup waits on the tab of the twin' + at, (await page.getAttribute('#tabs .tab-item', 'src')).includes('drink') && !await page.locator('.pick.guide').count());
    check('a demo skip is one touch' + at, await page.evaluate(() => weekSkips().length) === 9);
    await shot(page, 'demo-skip' + w); await fits(page, 'demo skip' + at);
    await page.reload(); await page.waitForTimeout(300);
    check('and survives a reload' + at, await page.evaluate(() => DEMO && weekSkips().length) === 9);
    // ---- The same cup, followed to the end: the twin, the investment, the receipt
    await page.click('.pick[data-category=drink]'); await page.click('#skip-chip button:last-child');
    check('undo takes it off the tab' + at, await page.locator('#tabs .tab-item').count() === 0);
    await page.click('.pick[data-category=drink]');
    await page.click('#tabs [data-tab=twin-screen]'); await page.waitForTimeout(500);
    check('the twin starts from the old sum' + at, await page.textContent('#twin-sum') === '₪572', await page.textContent('#twin-sum'));
    await page.waitForTimeout(1900);
    check('and the cup raises it' + at, await page.textContent('#twin-sum') === '₪588' && (await page.innerText('.twin-new')).includes('16') && await page.locator('#tabs .tab-item').count() === 0);
    check('the cup is inside the picture' + at, await drawnInside(page, 'twin-stage'));
    await shot(page, 'demo-twin-new' + w); await fits(page, 'twin with the new cup' + at);
    await page.click('#twin-screen > .cta.not-tour'); await page.waitForTimeout(300); await page.click('#invest-receipt'); await page.waitForTimeout(2000);
    check('investing leads to the receipt' + at, await active(page) === 'receipt-screen');
    await reads(page, 'receipt' + at, 'הקבלה שלא קיבלת', 'סה״כ שלא הוצאת השבוע', 'לא נקנה', 'שיתוף');
    check('the receipt adds up to this week alone' + at, await page.evaluate(() => { const n = x => Number(x.textContent.replace(/[^0-9]/g, '')), rows = [...document.querySelectorAll('.paper-row b')].reduce((a, b) => a + n(b), 0); return rows === n(document.querySelector('.paper-sum b')) && rows === weekSkips().reduce((a, s) => a + s.amount, 0); }));
    check('the receipt is dated Sunday to Saturday' + at, await page.evaluate(() => { const a = new Date(weekStart(new Date())), b = new Date(a); b.setDate(b.getDate() + 6); const full = d => [d.getDate(), d.getMonth() + 1, d.getFullYear()].map(n => String(n).padStart(2, '0')).join('.'); return a.getDay() === 0 && b.getDay() === 6 && document.querySelector('.paper-top span').textContent === `מ־${full(a)} עד ${full(b)}`; }));
    check('the dates keep to one line, clear of the name' + at, await page.evaluate(oneLine));
    check('and names its dates in other weeks' + at, await page.evaluate(() => datesText(new Date(2026, 5, 7)) === 'מ־07.06.2026 עד 13.06.2026' && datesText(new Date(2026, 11, 27)) === 'מ־27.12.2026 עד 02.01.2027' && datesText(new Date(2026, 5, 7), new Date(2026, 5, 7)) === '07.06.2026'));
    await shot(page, 'demo-receipt' + w); await fits(page, 'demo receipt' + at);
    await page.click('#receipt-share'); await page.waitForTimeout(600);
    check('the receipt can be shared' + at, await page.evaluate(() => document.getElementById('share-sheet').open && document.getElementById('share-preview').naturalWidth === 1080));
    await shot(page, 'demo-receipt-share' + w);
    await page.click('.share-close');
    await page.goBack(); await page.waitForTimeout(200);
    check('back from the receipt returns to investing' + at, await active(page) === 'investment-screen');
    await page.click('#tabs [data-tab=dashboard]'); await page.waitForTimeout(200); await page.click('#mini-receipt');
    check('the receipt is one touch from home' + at, await active(page) === 'receipt-screen');
    check('the demo bar fits in one row' + at, await page.evaluate(() => { const b = document.getElementById('demo-bar'), s = b.firstElementChild; return b.scrollWidth <= b.clientWidth && s.scrollWidth <= s.clientWidth; }));
    await go(page, 'twin-screen');
    await page.click('#demo-bar button:has-text("התחלה מחדש")'); await page.waitForTimeout(800);
    check('starting over returns home' + at, await active(page) === 'dashboard');
    check('reset starts the demo over' + at, await page.evaluate(() => weekSkips().length) === 8 && await page.isVisible('#demo-bar'));
    await page.click('#demo-bar button:has-text("יציאה מהדגמה")'); await page.waitForTimeout(300);
    await shot(page, 'demo-over' + w);
    check('leaving shows a neutral screen first' + at, await page.evaluate(() => {
      const over = document.getElementById('demo-over'), box = over.getBoundingClientRect();
      const covers = [[5, 5], [innerWidth / 2, 60], [innerWidth / 2, innerHeight - 5]].every(([x, y]) => over.contains(document.elementFromPoint(x, y)));
      return DEMO && covers && box.height >= innerHeight - 1 && over.innerText.replace(/\s+/g, ' ').trim() === 'ההדגמה הסתיימה מעבר לאפליקציה';
    }));
    check('and nothing real was touched' + at, await page.evaluate(() => localStorage.skipapp_data) === real);
    // However the audience's screen is moved on, only the button opens the real data.
    const covered = () => page.evaluate(() => { const over = document.getElementById('demo-over'); return !over.hidden && getComputedStyle(document.documentElement).visibility === 'visible' && [[5, 5], [innerWidth / 2, innerHeight / 2], [innerWidth / 2, innerHeight - 5]].every(([x, y]) => over.contains(document.elementFromPoint(x, y))); });
    await page.reload(); await page.waitForTimeout(500);
    check('a reload stays on the neutral screen' + at, await covered());
    for (let i = 1; i <= 4; i++) { await page.goBack({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); if (page.url() === 'about:blank') break; check('back ' + i + ' shows nothing personal' + at, await covered()); }
    await page.goto(url); await page.waitForTimeout(500);
    check('the plain address is covered after a demo' + at, await covered() && await page.evaluate(() => !DEMO));
    await page.goto(url + '?demo'); await page.waitForTimeout(500);
    check('the link starts a new demo' + at, !await covered() && await page.evaluate(() => weekSkips().length) === 8);
    await page.goto(url); await page.waitForTimeout(500);
    check('leaving mid-demo is covered too' + at, await covered());
    check('and the real data is still untouched' + at, await page.evaluate(() => localStorage.skipapp_data) === real);
    await page.click('#demo-over .cta'); await page.waitForTimeout(800);
    check('the real app stays open after a reload' + at, await page.reload().then(() => page.waitForTimeout(500)).then(covered) === false);
    check('leaving returns to the real data' + at, !await page.isVisible('#demo-bar') && await page.evaluate(() => app.skips.length) === 1 && await page.evaluate(() => localStorage.skipapp_data) === real);
    await page.context().close();

    // ---- The other screens, by the bar
    // The account still belongs to a circle, as existing ones may.
        page = await open(w, h, { user: { ...user, circleId: 'old' }, circleItem: { item: 'drink', week: 'x' }, termsAccepted: true, skips, purchases, streak: 1, lastActivity: null, circlePrivate: true });
    await page.waitForTimeout(500); check('home fits without scrolling' + at, await page.evaluate(() => { const s = document.getElementById('dashboard'); return s.scrollHeight <= s.clientHeight + 1; })); await shot(page, 'home' + w); await fits(page, 'home' + at);
    const week = await page.evaluate(() => countText(weekSkips().length));
    await reads(page, 'week button' + at, 'לצפייה לפי ימים · ' + week + ' השבוע');
    await page.click('#week-toggle'); await page.waitForTimeout(500);
    check('week opens by day' + at, await page.locator('.shelf-day').count() === 7 && await page.isVisible('.shelf-item') && await page.isVisible('#home-share') && !await page.isVisible('#mini-receipt'));
    await shot(page, 'week' + w); await fits(page, 'week' + at);
    await page.click('#week-toggle');
    check('week closes' + at, !await page.isVisible('#home-share'));

    await page.click('#tabs [data-tab=twin-screen]'); await page.waitForTimeout(2500);
    check('bar marks the twin' + at, await page.getAttribute('#tabs [data-tab=twin-screen]', 'aria-current') === 'page');
    check('twin sum' + at, (await page.textContent('#twin-sum')).includes('568'), await page.textContent('#twin-sum'));
    await reads(page, 'twin' + at, 'התאום שלי', 'התאום קנה את כל מה שדילגת עליו.', 'מה היה קורה אילו השקעת את הסכום?');
    check('the twin picture stays in its room' + at, await drawnInside(page, 'twin-stage'));
    await shot(page, 'twin' + w); await fits(page, 'twin' + at);
    await page.click('#twin-screen > .cta.not-tour');
    check('twin opens investing' + at, await active(page) === 'investment-screen');

    check('still under the twin' + at, await page.getAttribute('#tabs [data-tab=twin-screen]', 'aria-current') === 'page');
    await reads(page, 'investing' + at, 'תרחישי השקעה', 'בוחרים מספר שנים ומשווים בין שלוש תשואות אפשריות.');
    await page.waitForTimeout(200); await shot(page, 'invest' + w); await fits(page, 'invest' + at);
    const rates = page.locator('#invest-assume button');
    check('three returns' + at, await rates.count() === 3);
    const tops = await rates.evaluateAll(b => b.map(x => x.getBoundingClientRect().top));
    check('returns do not overlap' + at, tops[1] - tops[0] >= 44 && tops[2] - tops[1] >= 44, tops.join());
    const before = await page.textContent('#invest-value');
    await rates.last().click();
    check('return changes the sum' + at, before !== await page.textContent('#invest-value'));
    check('focus stays on the return' + at, await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')) === 'true');
    const box = await page.locator('#invest-stage').boundingBox();
    await page.mouse.move(box.x + 60, box.y + 80); await page.mouse.down(); await page.mouse.move(box.x + box.width - 70, box.y + 80); await page.mouse.up();
    check('dragging reaches year 20' + at, await page.getAttribute('#invest-stage', 'aria-valuenow') === '20');
    await shot(page, 'invest-loss' + w);

    await page.goBack(); await page.waitForTimeout(100);
    check('phone back returns to the twin' + at, await active(page) === 'twin-screen');
    await page.click('#tabs [data-tab=leak-screen]'); await page.waitForTimeout(700); await shot(page, 'leaks' + w); await fits(page, 'leaks' + at);
    const tiles = await page.$$eval('.leak', b => b.map(x => { const r = x.getBoundingClientRect(), s = x.parentElement.getBoundingClientRect(); return { key: x.dataset.key, img: x.firstChild.getBoundingClientRect().width, l: r.left, r: r.right, t: r.top, b: r.bottom, inside: r.top >= s.top - 1 && r.bottom <= s.bottom + 1 }; }));
    await reads(page, 'spending' + at, 'כאן רואים כמה הוצאת בכל קטגוריה לפי הקניות שרשמת.', 'הוספת קנייה');
    check('six categories' + at, tiles.length === 6);
    check('no overlap' + at, tiles.every((a, i) => tiles.every((b, j) => i >= j || a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1)));
    check('inside the stage' + at, tiles.every(x => x.inside));
    const size = k => tiles.find(x => x.key === k).img;
    check('area follows the sum' + at, Math.abs((size('drink') / size('food')) ** 2 - 416 / 300) < 0.05, `${size('drink')} ${size('food')}`);
    check('smallest is 44' + at, size('other') >= 44);
    await page.click('.leak[data-key=drink]'); await page.waitForTimeout(1000);
    check('opens all 26' + at, await page.locator('.leak-open .art').count() === 26 && (await page.textContent('.leak-open')).includes('416') && (await page.textContent('.leak-open')).includes('26'));
    await shot(page, 'leak-open' + w); await fits(page, 'leak open' + at);
    await page.click('.leak-open');
    check('closes again' + at, await page.locator('.leak').count() === 6);
    await page.click('#leak-mode [data-mode=skipped]'); await page.waitForTimeout(400);
    check('switches to skips' + at, (await page.textContent('#leak-heading')) === 'על מה דילגתי');

    await page.click('#leak-add');
    check('a purchase is added from money' + at, await active(page) === 'purchase-form');
    check('nothing of the circle is left' + at, await page.evaluate(() => !document.querySelector('[id*=circle], [id*=invite]') && !/מעגל/.test(document.body.innerText)));

    // ---- Account
    await page.click('#tabs [data-tab=settings-screen]'); await page.waitForTimeout(400); await shot(page, 'account' + w); await fits(page, 'account' + at);
    check('nothing was lost from the account' + at, await page.locator('.settings-row-btn:visible').count() === 5);
    check('purchases are added only from money' + at, await page.evaluate(() => [...document.querySelectorAll('[onclick*="purchase-form"]')].every(b => b.closest('#leak-screen')) && !!document.querySelector('#leak-screen [onclick*="purchase-form"]')));
    check('delete is offered' + at, await page.isVisible('.account-del button'));
    await reads(page, 'account' + at, 'כאן מנהלים את הפרופיל ואת גיבוי הנתונים.', 'עריכת פרופיל', 'test@example.com');
    await page.click('#settings-screen .extra summary'); await page.waitForTimeout(200);
    check('the profile opens' + at, await page.isVisible('#settings-name'));
    await shot(page, 'profile' + w); await fits(page, 'account details' + at);
    for (const id of ['amounts-screen', 'history-screen', 'goal-screen', 'purchase-form']) { await go(page, id); check(id + at, await active(page) === id); }

    // ---- English and dark
    await page.evaluate(() => { applyLanguage('en'); applyTheme('dark'); });
    for (const id of ['dashboard', 'twin-screen', 'leak-screen', 'investment-screen', 'receipt-screen', 'purchase-form', 'settings-screen']) {
      await go(page, id); if (id === 'receipt-screen') { await page.waitForTimeout(1300); check('the dates read in order in English' + at, await page.evaluate(oneLine)); } await fits(page, id + ' en dark' + at); if (w === 390) await shot(page, 'en-' + id);
      check('no raw keys ' + id + at, !/\b[a-z]+_[a-z_]+\b/.test(await page.evaluate(() => document.querySelector('.screen.active').innerText)));
    }
    await page.evaluate(() => startTour()); await fits(page, 'practice en dark' + at); if (w === 390) await shot(page, 'en-tour-touch');
    await page.click('.pick.guide'); await page.click('#price-pad button:has-text("9")'); await page.click('#price-ok'); await page.waitForTimeout(700);
    await fits(page, 'practice tip en dark' + at); if (w === 390) await shot(page, 'en-tour-twin-tip');
    check('the tip points at the twin in English' + at, await page.evaluate(() => { const tip = document.getElementById('tour-tip').getBoundingClientRect(), tab = document.querySelector('#tabs .guide').getBoundingClientRect(); return tab.top >= tip.bottom && Math.abs(tip.right - tip.width * 0.375 - (tab.left + tab.right) / 2) < 16; }));
    await page.click('#tabs .guide'); await page.click('#twin-screen .tour-only'); await page.waitForTimeout(300); await fits(page, 'practice receipt en dark' + at); if (w === 390) await shot(page, 'en-tour-receipt');
    await page.click('#receipt-screen .tour-only');
    await go(page, 'purchase-form'); await page.click('#buy-picks [data-category=drink]'); await fits(page, 'price en dark' + at); if (w === 390) await shot(page, 'en-buy-price');
    check('last price is offered' + at, await page.textContent('#buy-value') === '₪16');
    await page.context().close();

    // ---- The circle is gone: old accounts still work
    page = await open(w, h, { user: { ...user, circleId: 'c1', nickname: 'Dani' }, termsAccepted: true, skips, purchases, streak: 1, lastActivity: null, circleItem: { item: 'drink', week: '2026-12-27' },
      activityLog: [{ key: 'activity_circle_joined', params: { name: 'Friends' }, date: new Date(now).toISOString() }] });
    check('an account from a circle opens home' + at, await active(page) === 'dashboard');
    await go(page, 'activity-log-screen');
    check('old log entries still read' + at, (await page.textContent('#activity-log-list')).includes('Friends'));
    // Everything the app writes, recorded instead of sent.
    await page.evaluate(() => {
      window.calls = [];
      const ref = path => ({ path, collection: n => ref(path + '/' + n), doc: n => ref(path + '/' + n), where: () => ref(path),
        get: async () => ({ exists: true, data: () => ({}), docs: [{ ref: ref(path + '/post') }] }),
        ...Object.fromEntries(['set', 'update', 'delete'].map(m => [m, async v => { calls.push({ m, path, keys: Object.keys(v || {}) }); }])) });
      const me = { uid: 'me', getIdTokenResult: async () => ({ authTime: new Date().toISOString() }), delete: async () => { calls.push({ m: 'delete', path: 'auth', keys: [] }); throw { code: 'test-stop' }; } };
      db = ref(''); auth = { currentUser: me }; currentUser = me; isFirebaseReady = () => true;
      window.firebase = { firestore: { FieldValue: { arrayRemove: x => x, delete: () => null, serverTimestamp: () => null } } };
      askConfirmation = async () => true;
    });
    await go(page, 'settings-screen');
    await page.evaluate(async () => { document.getElementById('settings-age').value = 36; await saveAccountSettings(); });
    const saved = await page.evaluate(() => calls.splice(0));
    check('nothing is written to a circle' + at, saved.length > 0 && !saved.some(c => c.path.includes('circles')), JSON.stringify(saved));
    check('the stored nickname is left alone' + at, !saved.some(c => c.keys.includes('nickname')) && await page.evaluate(() => app.user.nickname) === 'Dani');
    await page.evaluate(() => deleteAccount());
    const deleted = (await page.evaluate(() => calls)).map(c => c.m + ' ' + c.path);
    check('deleting the account still leaves the circle' + at, ['delete /circles/c1/feed/post', 'delete /circles/c1/members/me', 'update /circles/c1', 'delete /users/me', 'delete auth'].every(x => deleted.includes(x)), deleted.join());
    await page.context().close();
  }));
  // The first address points at the new one, and only there.
  await Promise.all(sizes.map(async ([w, h]) => {
    const at = ' (moved, ' + w + ')';
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
    await context.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname !== 'old.github.io') return r.abort();
      const file = path.join(root, u.pathname.replace('/skip-app/', '/').replace(/\/$/, '/index.html'));
      return fs.existsSync(file) ? r.fulfill({ path: file, contentType: types[path.extname(file)] }) : r.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('https://old.github.io/skip-app/');
    await page.waitForTimeout(600);
    const bar = page.locator('#moved-bar');
    check('the old address says it moved' + at, await bar.isVisible());
    check('it links to the new one' + at, await page.getAttribute('#moved-link', 'href') === 'https://skipapp-il.github.io/');
    check('pictures shared from it carry the new one' + at, await page.evaluate(() => APP_URL) === 'https://skipapp-il.github.io/');
    const clear = () => page.evaluate(() => { const b = document.getElementById('moved-bar').getBoundingClientRect(), s = document.getElementById('dashboard'), r = s.getBoundingClientRect(), t = document.getElementById('tabs').getBoundingClientRect(); return r.top >= b.bottom - 0.5 && (!t.height || r.bottom <= t.top + 0.5) && s.scrollHeight <= s.clientHeight + 1; });
    check('it covers nothing' + at, await clear());
    await shot(page, 'moved-first-' + w);
    await page.locator('#picks button').first().click();
    await page.waitForTimeout(800);
    check('it covers nothing while pricing' + at, await clear());
    await shot(page, 'moved-price-' + w);
    await go(page, 'settings-screen');
    check('it stays off the other screens' + at, !await bar.isVisible());
    await go(page, 'dashboard');
    await page.click('#moved-bar button');
    check('it closes' + at, !await bar.isVisible());
    await page.reload(); await page.waitForTimeout(600);
    check('and stays closed' + at, !await bar.isVisible());
    await context.close();
  }));
  check('no page errors', !errors.length, errors.join(' | '));
  console.log(`${passed} passed, ${failed} failed`);
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
