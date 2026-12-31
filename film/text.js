const {chromium}=require('playwright'),fs=require('fs');
const A=fs.readdirSync('f').find(x=>/assistant.*\d$/.test(x));
const b=(s,w)=>'data:font/woff2;base64,'+fs.readFileSync(`f/${A}/package/files/assistant-${s}-${w}-normal.woff2`).toString('base64');
const face=[700,800].map(w=>`@font-face{font-family:A;font-weight:${w};src:url(${b('hebrew',w)});unicode-range:U+0590-05FF,U+20AA}@font-face{font-family:A;font-weight:${w};src:url(${b('latin',w)});unicode-range:U+0000-00FF}`).join('');
(async()=>{const br=await chromium.launch(),p=await br.newPage({viewport:{width:1300,height:900},deviceScaleFactor:2});
await p.setContent(`<style>${face} body{margin:0;background:transparent;font-family:A;direction:rtl}#x{display:inline-block;white-space:nowrap;text-align:center;font-weight:800;line-height:1.15}</style><div id=x></div>`);
const shot=async(n,html,css)=>{await p.evaluate(([h,c])=>{x.style.cssText=c;x.innerHTML=h},[html,css]);await p.evaluate(()=>document.fonts.ready);await p.locator('#x').screenshot({path:`t/${n}.png`,omitBackground:true})};
fs.mkdirSync('t',{recursive:true});
await shot('title','פתחתי חנות.<br>המטרה שלה היא להיסגר.','color:#fff;font-size:84px;padding:30px;text-shadow:0 3px 22px rgba(0,0,0,.65)');
await shot('demo','הדגמה · נתוני דוגמה','color:#fff;font-size:30px;font-weight:700;padding:6px 20px;background:rgba(10,30,24,.62);border-radius:14px');
await shot('brand','SKIPAPP','color:#efe3c4;font-size:120px;letter-spacing:14px;padding:4px 20px');
for(let i=0;i<=100;i++)await shot('n'+i,i>1?`נשארו ${i} פריטים`:i?'נשאר פריט אחד':'נגמר. סוגרים.','color:#efe3c4;font-size:64px;font-weight:700;padding:4px 20px');
for(const n of [16,60,120,35,45,25])await shot('c'+n,`₪${n}`,`color:#23483b;font-size:${n>99?58:70}px;width:170px;height:120px;line-height:120px;background:linear-gradient(#fffdf3,#efe6cf)`);
await shot('neonglow','תודה שלא קניתם','color:#ff5a26;font-size:104px;padding:90px;');
await shot('neon','תודה שלא קניתם','color:#ffe9d2;font-size:104px;padding:90px;');
await shot('sum','100 קניות שלא קרו<br><span style="font-size:112px">₪4,550</span><br>נשארו אצל מי שוויתר','color:#26302e;font-size:46px;padding:34px 60px 40px;background:linear-gradient(170deg,#fffdf4,#ece3cd)');
await br.close()})()
