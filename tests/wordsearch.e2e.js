const { chromium } = require('playwright');
const BASE=process.env.BASE||'http://localhost:8766/hachagim-sheli/stories/word-search/';
const S=process.argv[2]||'/tmp'; let fails=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c)fails++;};
const cell=(p,r,c)=>p.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
async function center(p,r,c){const b=await cell(p,r,c).boundingBox(); return {x:b.x+b.width/2,y:b.y+b.height/2};}
async function newPage(b,vw,vh,mobile){
  const ctx=await b.newContext({viewport:{width:vw,height:vh},isMobile:!!mobile,hasTouch:!!mobile}); const p=await ctx.newPage(); p.errs=[];
  p.on('pageerror',e=>p.errs.push('JS '+e)); p.on('console',m=>{if(m.type()==='error')p.errs.push('console '+m.text())}); p.on('response',r=>{if(r.status()>=400)p.errs.push(r.status()+' '+r.url())});
  await p.goto(BASE); return p;
}
async function startLevel(p,lv){ await p.check(`input[name=level][value="${lv}"]`,{force:true}); await p.click('#start'); await p.waitForSelector('.ws-stage.open .cell'); }
// read grid + chip words from the DOM, and locate each word with the page's own engine
async function solveInfo(p){ return p.evaluate(()=>{
  const n=Math.sqrt(document.querySelectorAll('.cell').length); const g=[...Array(n)].map(()=>[]);
  document.querySelectorAll('.cell').forEach(c=>{g[+c.dataset.r][+c.dataset.c]=c.textContent});
  const words=[...document.querySelectorAll('.chip')].map(c=>c.textContent);
  return {n,g,words,res:words.map(w=>{const o=WordSearch.findAll(g,WordSearch.normalize(w))[0]; const L=WordSearch.normalize(w).length; return o?{w,r0:o.r,c0:o.c,r1:o.r+o.dr*(L-1),c1:o.c+o.dc*(L-1)}:null})};});}
async function drag(p,a,b){ const s=await center(p,a[0],a[1]), e=await center(p,b[0],b[1]); await p.mouse.move(s.x,s.y); await p.mouse.down(); await p.mouse.move((s.x+e.x)/2,(s.y+e.y)/2,{steps:4}); await p.mouse.move(e.x,e.y,{steps:4}); await p.mouse.up(); }
async function tap2(p,a,b){ await cell(p,a[0],a[1]).click(); await cell(p,b[0],b[1]).click(); }
const state=p=>p.evaluate(()=>({found:document.querySelectorAll('.chip.found').length,cnt:+document.getElementById('cnt').textContent,lit:document.querySelectorAll('#menorah .mf.on').length,pills:document.querySelectorAll('.pills .pill:not(.sel):not(.bad)').length}));
(async()=>{
  const b=await chromium.launch();
  let p=await newPage(b,360,640,true);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'menu: no horizontal scroll at 360px'); await p.screenshot({path:S+'/ws_menu.png',fullPage:true});
  for(const [lv,N,W] of [[1,8,6],[2,12,10],[3,15,15]]){
    await startLevel(p,lv);
    const cells=await p.locator('.cell').count(), chips=await p.locator('.chip').count();
    ok(cells===N*N&&chips===W,`level ${lv}: ${N}x${N} board, ${W} words (cells ${cells}, chips ${chips})`);
    const bb=await p.locator('#board').boundingBox(); const vp=p.viewportSize();
    ok(bb.x>=0&&bb.x+bb.width<=vp.width+1,`level ${lv}: board fits 360px width (board ${Math.round(bb.width)}px)`);
    ok(await p.evaluate(()=>document.getElementById('stage').scrollWidth<=document.getElementById('stage').clientWidth),`level ${lv}: no horizontal scroll in game`);
    await p.screenshot({path:S+`/ws_l${lv}_start.png`});
    await p.click('#btn-menu');
  }
  // ---- full play on level 2: mixed drag + tap, hint, wrong move, win ----
  await startLevel(p,2);
  let info=await solveInfo(p); ok(info.res.every(Boolean),'level 2: every listed word is findable in the DOM grid');
  // hint
  await p.click('#btn-hint'); ok(await p.locator('.cell.hint').count()===1&&await p.locator('.chip.hinted').count()===1,'hint marks one first-letter cell and its word');
  const hintedWord=await p.locator('.chip.hinted').textContent(); const hr=info.res.find(x=>x.w===hintedWord);
  const hc=await p.locator('.cell.hint').getAttribute('data-r'), hcc=await p.locator('.cell.hint').getAttribute('data-c');
  ok(+hc===hr.r0&&+hcc===hr.c0||(+hc===hr.r1&&+hcc===hr.c1),'hint cell is the first letter of the hinted word');
  // wrong selection (adjacent cells that are not a word)
  await drag(p,[0,0],[0,1]); await p.waitForTimeout(100); let s0=await state(p); ok(s0.found===0,'wrong drag: nothing found');
  await p.waitForTimeout(600); ok(await p.locator('.pill.bad').count()===0,'wrong drag: red marker disappears');
  // tap mode: first and last letter
  await tap2(p,[info.res[0].r0,info.res[0].c0],[info.res[0].r1,info.res[0].c1]); let s1=await state(p); ok(s1.found===1&&s1.cnt===1,'tap first+last letter marks the word');
  ok(await p.locator('#fact.show').count()===1,'fact toast appears after finding a word');
  // drag mode, in reverse direction (end -> start)
  await drag(p,[info.res[1].r1,info.res[1].c1],[info.res[1].r0,info.res[1].c0]); s1=await state(p); ok(s1.found===2,'drag from last to first letter also works');
  // tapping an already found word again does nothing new
  await tap2(p,[info.res[1].r0,info.res[1].c0],[info.res[1].r1,info.res[1].c1]); s1=await state(p); ok(s1.found===2,'already found word is not counted twice');
  ok(s1.lit>=1&&s1.lit<=8,`menorah partly lit (${s1.lit} lights after 2/10)`);
  ok(await p.locator('.chip.found').first().evaluate(e=>getComputedStyle(e).backgroundColor)!==await p.locator('.chip.found').nth(1).evaluate(e=>getComputedStyle(e).backgroundColor),'different words get different colours');
  await p.screenshot({path:S+'/ws_l2_mid.png'});
  // time keeps running with no limit
  const t1=await p.textContent('#time'); await p.waitForTimeout(1300); ok((await p.textContent('#time'))!==t1,'timer counts up');
  // finish all remaining words
  for(let i=2;i<info.res.length;i++){ const x=info.res[i]; if(i%2) await drag(p,[x.r0,x.c0],[x.r1,x.c1]); else await tap2(p,[x.r0,x.c0],[x.r1,x.c1]); }
  await p.waitForSelector('#ov-end.show',{timeout:5000}); const st=await state(p);
  ok(st.found===10&&st.lit===9,`win: all 10 words found and all 9 lights lit (lit ${st.lit})`);
  ok((await p.textContent('#end-words')).includes('10')&&/\d\d:\d\d/.test(await p.textContent('#end-time')),'end screen shows words found and play time');
  ok(await p.locator('#learned dt').count()>0,'end screen lists the explanations learned');
  await p.screenshot({path:S+'/ws_end.png'});
  const gridBefore=await p.evaluate(()=>[...document.querySelectorAll('.cell')].map(c=>c.textContent).join(''));
  await p.click('#e-again'); await p.waitForSelector('.cell'); const gridAfter=await p.evaluate(()=>[...document.querySelectorAll('.cell')].map(c=>c.textContent).join(''));
  ok(gridBefore!==gridAfter&&await p.locator('.chip.found').count()===0,'"new puzzle" generates a fresh board and resets state');
  await p.click('#btn-menu'); await p.click('#start'); ok(await p.locator('.cell').count()===144,'level can be changed/restarted from the menu');
  // mute toggle
  await p.click('#btn-mute'); ok(await p.getAttribute('#btn-mute','aria-pressed')==='true','mute toggles on'); await p.click('#btn-mute');
  ok(p.errs.length===0,'no JS errors / 404s so far '+JSON.stringify(p.errs));
  // ---- touch drag via CDP on level 3 (reversed words, all 8 directions) ----
  await p.click('#btn-menu'); await startLevel(p,3); info=await solveInfo(p);
  const cdp=await p.context().newCDPSession(p);
  const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const scroll0=await p.evaluate(()=>document.getElementById('stage').scrollTop);
  let x=info.res[0]; const s=await center(p,x.r0,x.c0), e=await center(p,x.r1,x.c1);
  await touch('touchStart',s.x,s.y); for(let k=1;k<=8;k++) await touch('touchMove',s.x+(e.x-s.x)*k/8,s.y+(e.y-s.y)*k/8); await touch('touchEnd');
  await p.waitForTimeout(150); ok((await state(p)).found===1,'level 3: touch drag selects a word'); ok(await p.evaluate(()=>document.getElementById('stage').scrollTop)===scroll0,'no page scroll while dragging on the board');
  // solve all 15 incl. reversed & multi-word phrases via touch taps
  for(let i=1;i<info.res.length;i++){ const y=info.res[i]; const a=await center(p,y.r0,y.c0), z=await center(p,y.r1,y.c1); await p.touchscreen.tap(a.x,a.y); await p.touchscreen.tap(z.x,z.y); }
  await p.waitForSelector('#ov-end.show',{timeout:5000}); ok((await state(p)).found===15,'level 3: all 15 words found with touch (incl. phrases/reversed)');
  await p.screenshot({path:S+'/ws_l3_end.png'});
  // ---- level 1 quick + layouts ----
  await p.click('#e-menu'); await startLevel(p,1); info=await solveInfo(p); ok(info.res.every(Boolean),'level 1: all words findable');
  await p.screenshot({path:S+'/ws_l1_play.png'});
  ok(p.errs.length===0,'mobile session: no JS errors / 404s '+JSON.stringify(p.errs));
  await p.context().close();
  for(const [vw,vh,name] of [[740,360,'land'],[1280,800,'desk'],[820,1100,'tab']]){
    p=await newPage(b,vw,vh,vw<800&&vh<500); await startLevel(p,3); const bb=await p.locator('#board').boundingBox();
    ok(bb.width>=220&&bb.x>=0&&bb.x+bb.width<=vw,`${name} ${vw}x${vh}: board fits (${Math.round(bb.width)}px)`);
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: no horizontal scroll`);
    await p.screenshot({path:S+`/ws_${name}.png`}); ok(p.errs.length===0,`${name}: no errors`); await p.context().close();
  }
  console.log(fails?('FAILURES: '+fails):'ALL PASSED'); await b.close();
})();
