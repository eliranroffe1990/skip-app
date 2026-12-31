// Lays the narration on a timeline: writes plan.json (what is filmed) and mix.json (what is heard).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const here = f => path.join(__dirname, f), lines = JSON.parse(fs.readFileSync(here('lines.json')));
const len = k => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', here(`voice/${k}.wav`)]));
const say = {}, shown = Object.fromEntries(lines.map(([k, t]) => [k, t.replace('האפליקציה, סקיפ אפ', 'האפליקציה, SKIPAPP').replace('סקיפ אפ', 'SKIPAPP')]));
const SHOP = 14.4, SHUT = 12.6, put = (k, at) => { say[k] = { at, to: at + len(k) }; return say[k].to; };
put('01', 0.3); put('02', Math.max(4.3, say['01'].to + 0.3)); put('03', Math.max(10, say['02'].to + 0.3));
// The app part, counted from the moment the shop is closed.
let t = put('04', SHOP + 0.4); t = put('05', t + 0.4); t = put('06', t + 0.4);
const touch = say['06'].at + (say['06'].to - say['06'].at) * 0.2;
const twin = t + 0.4; t = put('07', twin + 0.3); t = Math.max(t + 0.5, twin + 4);
const receipt = t; t = put('08', receipt + 0.3); t = Math.max(t + 0.9, receipt + 5.6);   // time to read the receipt
const end = t; t = put('09', end + 0.3); const total = Math.max(t + 1.2, end + 3.8);
const caps = (ks, off) => ks.map(k => ({ at: say[k].at - off - 0.05, to: say[k].to - off + 0.25, text: shown[k] })), s = SHOP;
fs.writeFileSync(here('plan.json'), JSON.stringify({
  app: { seconds: total - s, end: end - s, captions: caps(['04', '05', '06', '07', '08', '09'], s),
    acts: [{ at: touch - s, click: '.pick[data-category=drink]' }, { at: twin - s, click: '#tabs [data-tab=twin-screen]' }, { at: receipt - s - 0.03, click: '#tabs [data-tab=dashboard]' }, { at: receipt - s, click: '#mini-receipt' }],
    heads: [{ at: 0, text: 'ויתרתם? נוגעים.' }, { at: twin - s, text: 'התאום קנה הכול' }, { at: receipt - s, text: 'הקבלה שלא קיבלתם' }] }
}, null, 1));
fs.writeFileSync(here('mix.json'), JSON.stringify({ total, lift: SHOP, shut: SHUT, say, captions: ['02', '03'].map(k => ({ k, at: say[k].at - 0.05, to: say[k].to + 0.25, text: shown[k] })) }, null, 1));
const stamp = x => new Date(x * 1000).toISOString().slice(11, 23).replace('.', ',');
fs.writeFileSync(here('shop.srt'), lines.map(([k], i) => `${i + 1}\n${stamp(say[k].at)} --> ${stamp(say[k].to + 0.25)}\n${shown[k]}\n`).join('\n'));
console.log('total', total.toFixed(1));
