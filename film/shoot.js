// Films the app's demo, one exact frame at a time, and draws the captions for the shop part.
// node shoot.js <out.mp4> [still seconds,...]
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const [,, out, stills] = process.argv, here = __dirname, root = process.env.ROOT || path.join(here, '..'), FPS = 30;
const plan = JSON.parse(fs.readFileSync(path.join(here, 'plan.json'))).app;
const only = stills && stills.split(',').map(s => Math.round(s * FPS));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const font = fs.readFileSync(path.join(here, 'film.html'), 'utf8').match(/@font-face.*/g).join('\n').replace(/url\(fonts/g, 'url(/film/fonts');
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
  fs.readFile(p.startsWith('/film/') ? path.join(here, p.slice(6)) : path.join(root, p), (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': types[path.extname(p)] || 'text/plain' }); r.end(d); });
});
// Animations are held and moved by hand, so that every frame shows an exact moment.
const step = now => { for (const a of document.getAnimations()) {
  if (a.__t === undefined) { a.__t = now - (a.currentTime || 0); a.pause(); }
  const end = a.effect.getComputedTiming().endTime, t = now - a.__t;
  if (t >= end) { try { a.finish(); } catch (e) { a.currentTime = t; } } else a.currentTime = t; } };
(async () => {
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`, browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 1080, height: 1920 }, serviceWorkers: 'block', timezoneId: 'Asia/Jerusalem', locale: 'he-IL' });
  await c.route(u => !u.href.startsWith(base), r => r.request().url().includes('fonts.googleapis') ? r.fulfill({ contentType: 'text/css', body: font.replace(/url\(\/film/g, `url(${base}film`), headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  const p = await c.newPage(); p.on('pageerror', e => console.log('page error', e.message));
  await p.clock.install({ time: new Date('2026-12-31T12:00:00+02:00') });
  await p.clock.pauseAt(new Date('2026-12-31T12:00:01+02:00'));
  await p.goto(base + 'film/film.html');
  if (!only) for (const x of JSON.parse(fs.readFileSync(path.join(here, 'mix.json'))).captions) {
    await p.evaluate(text => { document.body.style.background = 'none'; document.getElementById('phone').hidden = true; document.querySelector('#cap span').textContent = text; return document.fonts.ready.then(() => 0); }, x.text);
    await p.screenshot({ path: path.join(here, `cap${x.k}.png`), omitBackground: true });
    await p.evaluate(() => { document.body.style.background = ''; document.getElementById('phone').hidden = false; });
  }
  await p.evaluate(() => { const f = document.getElementById('app'), z = 850 / 375; f.style.cssText = `width:375px;height:${Math.ceil(1392 / z)}px;transform:scale(${z})`; f.src = '/?demo'; });
  await p.waitForTimeout(100);
  const f = await (await p.$('#app')).contentFrame();
  await f.waitForLoadState('load');
  await f.addStyleTag({ content: '*{caret-color:transparent!important}::-webkit-scrollbar{display:none}.demo-bar button{display:none!important}' });
  await p.clock.runFor(1500);
  await Promise.all([p, f].map(x => x.evaluate(() => document.fonts.ready.then(() => 0))));
  const total = Math.round(plan.seconds * FPS), acts = [...plan.acts];
  const ff = only ? null : spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    const t = i / FPS;
    if (i) await p.clock.runFor(i % 3 ? 33 : 34);
    while (acts.length && acts[0].at <= t) { const a = acts.shift(); await f.evaluate(s => document.querySelector(s).click(), a.click); }
    const at = list => (list.filter(x => x.at <= t && t < (x.to ?? 1e9)).pop() || {}).text || '';
    await p.evaluate(([cap, head, end]) => { document.querySelector('#cap span').textContent = cap; document.getElementById('head').textContent = head; document.getElementById('end').hidden = !end; }, [at(plan.captions), at(plan.heads || []), plan.end !== undefined && t >= plan.end]);
    await Promise.all([p, f].map(x => x.evaluate(step, i * 1000 / FPS)));
    if (only) { if (only.includes(i)) await p.screenshot({ path: `${out}-${t.toFixed(1)}.jpg`, type: 'jpeg', quality: 85 }); if (i > Math.max(...only)) break; continue; }
    const b = await p.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r));
  }
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
