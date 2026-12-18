import {test,expect,type Page} from '@playwright/test';
import {newGame,advanceRun} from '../../src/domain/session';
import {products} from '../../src/data/products';
import {settle,currentOrder,changeCart,negotiationMode,negotiationAccepted} from '../../src/domain/checkout';
import {deliver,waitCustomer} from './counterHelpers';
const key='apocalypse-mart:save';
function fixture(){
 for(let seed=0;seed<2000;seed++){
  const g=newGame(undefined,seed);let run=advanceRun(g.run);
  const i=run.trading.orderIds.findIndex((id,j)=>id==='water-pair'&&run.trading.bagOrders?.[j]==='separate');
  if(i<0)continue;
  for(let j=0;j<i;j++)run=settle(run,'reject').run;
  if(!currentOrder(run.trading))continue;
  return {...g,run:{...run,inventory:{level:1,shelfSlots:15,items:products.filter(p=>p.id!=='water').map(p=>({productId:p.id,quantity:1,totalCost:p.baseCost}))}}};
 }throw Error('no generated long order fixture');
}
async function open(page:Page){const game=fixture();await page.goto('/');await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify(game)),{key,game});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();}
async function geometry(page:Page){return page.evaluate(()=>{
 const scene=document.querySelector<HTMLElement>('.customer-scene')!,portrait=scene.querySelector<SVGElement>('.customer-portrait')!,dialogue=scene.querySelector<HTMLElement>('.dialogue-stack')!,wall=document.querySelector<HTMLElement>('.shelf-wall')!,tile=wall.querySelector<HTMLElement>('.shelf-item')!,second=wall.children[3]!;
 const scale=Number(document.documentElement.style.getPropertyValue('--game-scale'))||1;const rect=(el:Element)=>{const b=el.getBoundingClientRect();return {x:b.x/scale,y:b.y/scale,top:b.top/scale,bottom:b.bottom/scale,width:b.width/scale,height:b.height/scale};};
 const s=rect(scene),p=rect(portrait),d=rect(dialogue),w=rect(wall),t=rect(tile),r=rect(second),content=dialogue.querySelector<HTMLElement>('.dialogue-content')!,frame=dialogue.querySelector<HTMLElement>('.speech')!,header=dialogue.querySelector<HTMLElement>('.customer-caption')!,replies=dialogue.querySelector<HTMLElement>('.dialogue-replies')!;
 const box=(el:HTMLElement)=>{const r=rect(el);return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100)};
 return {gap:s.bottom-p.bottom,portraitTop:p.top,portraitHeight:p.height,portraitWidth:p.width,sceneHeight:s.height,dialogueBottom:d.bottom,dialogueLeft:d.x,portraitRight:p.x+p.width,portraitRatio:p.width/(s.width-10),dialogueHeight:content.clientHeight,dialogueScroll:content.scrollHeight,frame:box(frame),header:box(header),replies:box(replies),wallHeight:w.height,wallBottom:w.bottom,tileHeight:t.height,tileWidth:t.width,secondTop:r.top,secondBottom:r.bottom,columns:getComputedStyle(wall).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
 });}
test('customer layout anchors portrait to counter and clips only shelf viewport on long dialogue',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page);
 const scene=page.getByTestId('customer-scene'),wall=page.getByTestId('shelf-wall'),dialogue=scene.locator('.dialogue-stack');
 await expect(page.getByTestId('reject-reply')).toBeVisible();const before=await geometry(page);
 expect(Math.abs(before.gap)).toBeLessThan(2);expect(before.portraitHeight).toBeCloseTo(150,1);expect(before.dialogueLeft).toBeGreaterThanOrEqual(before.portraitRight-1);expect(before.portraitRatio).toBeCloseTo(.35,2);expect(before.tileHeight).toBeCloseTo(96,1);expect(before.columns).toBe(3);expect(before.wallHeight).toBeLessThan(204);expect(before.secondTop).toBeLessThan(before.wallBottom);expect(before.secondBottom).toBeGreaterThan(before.wallBottom);expect(before.overflow).toBe(false);
 await page.getByRole('button',{name:'免費提示'}).click();await expect(scene.locator('.hint')).toBeVisible();
 const hint=await geometry(page);expect(hint.portraitTop).toBeCloseTo(before.portraitTop,0);expect(hint.portraitHeight).toBe(before.portraitHeight);expect(hint.sceneHeight).toBe(before.sceneHeight);expect(hint.tileHeight).toBe(before.tileHeight);expect(hint.tileWidth).toBe(before.tileWidth);expect(hint.frame).toEqual(before.frame);expect(hint.header).toEqual(before.header);expect(hint.replies).toEqual(before.replies);
 // Stress the layout beyond normal dialogue length without altering the game state.
 await dialogue.locator('.dialogue-content').evaluate(el=>{const extra=document.createElement('p');extra.textContent='較長的顧客協商內容。'.repeat(40);el.append(extra);});
 const long=await geometry(page);expect(long.dialogueScroll).toBeGreaterThan(long.dialogueHeight);expect(long.portraitTop).toBeCloseTo(before.portraitTop,0);expect(long.gap).toBeCloseTo(before.gap,0);expect(long.sceneHeight).toBe(before.sceneHeight);expect(long.dialogueLeft).toBeGreaterThanOrEqual(long.portraitRight-1);
 expect(long.frame).toEqual(before.frame);expect(long.header).toEqual(before.header);expect(long.replies).toEqual(before.replies);
 const content=page.getByTestId('dialogue-content');await expect(content).toHaveCSS('scrollbar-width','none');await expect(dialogue).toHaveCSS('overflow-y','visible');await content.evaluate(e=>e.scrollTop=e.scrollHeight);expect(await content.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);expect(await dialogue.evaluate(e=>e.scrollTop)).toBe(0);expect((await geometry(page)).frame).toEqual(before.frame);expect((await geometry(page)).header).toEqual(before.header);expect((await geometry(page)).replies).toEqual(before.replies);await expect(page.getByRole('button',{name:'免費提示'})).toBeInViewport();await expect(page.getByTestId('reject-reply')).toBeInViewport();
 await expect(wall).toHaveCSS('scrollbar-width','none');await wall.getByTestId('vacant-shelf').last().scrollIntoViewIfNeeded();expect(await wall.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);expect((await geometry(page)).tileHeight).toBeCloseTo(96,1);
 await page.getByTestId('reject-reply').click();await expect(page.getByTestId('angry-dialogue')).toBeVisible();
});
test('customer layout narrow viewport keeps full portrait and scrollable shelf dimensions',async({page})=>{
 await page.setViewportSize({width:320,height:568});await page.emulateMedia({reducedMotion:'reduce'});await open(page);const a=await geometry(page);
 expect(a.overflow).toBe(false);expect(Math.abs(a.gap)).toBeLessThan(2);expect(a.portraitHeight).toBeCloseTo(150,1);expect(a.portraitRatio).toBeCloseTo(.35,2);expect(a.dialogueLeft).toBeGreaterThanOrEqual(a.portraitRight-1);expect(a.tileHeight).toBeCloseTo(96,1);expect(a.columns).toBe(3);expect(a.secondTop).toBeLessThan(a.wallBottom);expect(a.secondBottom).toBeGreaterThan(a.wallBottom);
});

test('customer layout keeps torso behind counter at both bounce peaks',async({page})=>{
 await open(page);
 const portrait=page.locator('.customer-portrait');
 // Install the recorder before the real rejection, and wait for animationstart
 // rather than sampling a newly created, pending CSS animation in a mutation callback.
 const enter=await portrait.evaluate(async svg=>{
  async function sample(target:Element,name:string,peak:number){
   // Flush style so the just-applied CSS animation is available.
   const animationName=getComputedStyle(target).animationName;
   const a=target.getAnimations().find(x=>x instanceof CSSAnimation&&x.animationName===name);
   if(!a||!a.effect)throw Error('missing '+name+' (computed '+animationName+')');
   a.pause();await a.ready;
   const duration=Number(a.effect.getTiming().duration);
   const scene=target.closest('.customer-scene')!,art=target.querySelector<SVGSVGElement>('.customer-art')!,body=target.querySelector<SVGGeometryElement>('[data-testid=customer-body]')!;
   const frames=[];
   for(const f of [peak-.05,peak,peak+.05]){
    a.currentTime=duration*f;
    // Chromium may still be presenting the old composited transform in the
    // same task as a seek. Let a rendering opportunity commit the held frame.
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    if(!target.isConnected||a.playState!=='paused'||Math.abs(Number(a.currentTime)-duration*f)>.1)throw Error('animation sample not held at requested time: '+name+' '+String(a.currentTime));
    const s=scene.getBoundingClientRect(),p=target.getBoundingClientRect(),b=body.getBoundingClientRect(),matrix=body.getScreenCTM()!;
    const local=new DOMPoint(p.x+p.width/2,s.bottom-1).matrixTransform(matrix.inverse());
    frames.push({lift:s.bottom-p.bottom,bodyBottom:b.bottom-s.bottom,covered:body.isPointInFill(local),clip:getComputedStyle(scene).overflowY,svgOverflow:getComputedStyle(art).overflowY,wrapperOverflow:getComputedStyle(target).overflowY,time:Number(a.currentTime),transform:getComputedStyle(target).transform});
   }
   const keyframes=(a.effect as KeyframeEffect).getKeyframes().map(x=>x.transform);
   const activeAnimations=target.getAnimations().filter((x):x is CSSAnimation=>x instanceof CSSAnimation).map(x=>x.animationName);
   // Let entry finish normally, so an artificially finished animation cannot
   // influence the subsequent departure on the same layout box.
   if(name==='customer-bounce-in'){a.play();await a.finished;}else a.play();
   return {duration,frames,keyframes,activeAnimations};
  }
  const entry=await sample(svg,'customer-bounce-in',.75);
  function onExit(e:AnimationEvent){
   const outgoing=e.target;
   if(e.animationName!=='customer-bounce-out'||!(outgoing instanceof Element)||!outgoing.matches('.customer-portrait.customer-leaving'))return;
   document.removeEventListener('animationstart',onExit);
   if(outgoing===svg||svg.isConnected){document.body.dataset.bounceExitError='arrival node was reused during departure';return;}
   void sample(outgoing,'customer-bounce-out',.25).then(result=>{document.body.dataset.bounceExit=JSON.stringify(result);},error=>{document.body.dataset.bounceExitError=String(error);});
  }
  document.addEventListener('animationstart',onExit);
  return entry;
 });
 expect(enter.activeAnimations).toEqual(['customer-bounce-in']);expect(enter.duration).toBe(450);expect(enter.keyframes).toContain('translateY(-8px)');expect(enter.frames[1]!.time).toBeCloseTo(337.5,1);expect(enter.frames[1]!.lift).toBeCloseTo(8,0);
 for(const frame of enter.frames){expect(frame.bodyBottom).toBeGreaterThan(0);expect(frame.covered).toBe(true);expect(frame.clip).toBe('hidden');expect(frame.svgOverflow).toBe('visible');expect(frame.wrapperOverflow).toBe('visible');}
 await page.getByTestId('reject-reply').click();
 await page.waitForFunction(()=>!!(document.body.dataset.bounceExit||document.body.dataset.bounceExitError));
 const recorded=await page.evaluate(()=>({value:document.body.dataset.bounceExit,error:document.body.dataset.bounceExitError}));
 expect(recorded.error).toBeUndefined();expect(recorded.value).toBeDefined();
 const exit=JSON.parse(recorded.value!) as typeof enter;expect(exit.activeAnimations).toEqual(['customer-bounce-out']);expect(exit.duration).toBe(500);expect(exit.keyframes).toContain('translateY(-8px)');expect(exit.frames[1]!.time).toBeCloseTo(125,1);expect(exit.frames[1]!.lift).toBeCloseTo(8,0);
 for(const frame of exit.frames){expect(frame.bodyBottom).toBeGreaterThan(0);expect(frame.covered).toBe(true);expect(frame.clip).toBe('hidden');expect(frame.svgOverflow).toBe('visible');expect(frame.wrapperOverflow).toBe('visible');}
});

async function textGeometry(page:Page,testId:string){
 return page.getByTestId(testId).evaluate(el=>{
  const content=el.closest('.dialogue-content')!,clip=content.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(el);
  const rects=Array.from(r.getClientRects()).filter(b=>b.width>0&&b.height>0);
  const inside=rects.length>0&&rects.every(b=>b.top>=clip.top-1&&b.bottom<=clip.bottom+1&&b.left>=clip.left-1&&b.right<=clip.right+1);
  const hit=rects.some(b=>{const x=(Math.max(b.left,clip.left)+Math.min(b.right,clip.right))/2,y=(Math.max(b.top,clip.top)+Math.min(b.bottom,clip.bottom))/2;return b.bottom>clip.top&&b.top<clip.bottom&&content.contains(document.elementFromPoint(x,y));});
  return {inside,hit,client:content.clientHeight,scroll:content.scrollHeight};
 });
}
test('customer layout full readable order and locked shell at actual mobile sizes',async({page},testInfo)=>{
 const g=newGame(undefined,42),run={...advanceRun(g.run),inventory:{level:1,items:[{productId:'water',quantity:4,totalCost:40},{productId:'tea',quantity:4,totalCost:40}]}};
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await page.evaluate(({key,g,run})=>localStorage.setItem(key,JSON.stringify({...g,run})),{key,g,run});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();
 for(const [width,height] of [[524,928],[390,844],[320,568],[1280,720]]){
  await page.setViewportSize({width:width!,height:height!});
  const shell=page.locator('.game-shell');await expect(shell).toHaveCSS('overflow-y','clip');
  await expect.poll(async()=>{const a=await textGeometry(page,'order-dialogue'),b=await textGeometry(page,'dialogue-budget');return a.inside&&a.hit&&b.inside&&b.hit;}).toBe(true);
  const before=await shell.evaluate(el=>({h:el.clientHeight,scroll:el.scrollHeight,top:el.scrollTop,footer:el.querySelector('footer')!.getBoundingClientRect().bottom,bottom:el.getBoundingClientRect().bottom}));
  expect(before.scroll-before.h).toBeLessThanOrEqual(1);expect(before.footer).toBeLessThanOrEqual(before.bottom+1);
  await shell.evaluate(el=>{el.scrollTop=500;});expect(await shell.evaluate(el=>el.scrollTop)).toBe(0);
  const workbench=page.getByTestId('workbench-row');await expect(workbench.getByRole('button').last()).toBeInViewport();
  const wall=page.getByTestId('shelf-wall');await wall.evaluate(el=>el.scrollTop=el.scrollHeight);expect(await wall.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);expect(await shell.evaluate(el=>el.scrollTop)).toBe(0);
  await testInfo.attach('selling-'+width+'x'+height,{body:await page.screenshot(),contentType:'image/png'});
 }
});
test('customer layout auto scrolls new hint, negotiation and rating but preserves manual history',async({page})=>{
 let game=newGame(undefined,42);let run=advanceRun(game.run);let found=false;
 // First customer is fixed onboarding; advance a real generated bag-pair order.
 for(let seed=0;seed<2000&&!found;seed++){
  const g=newGame(undefined,seed);let candidate=advanceRun(g.run);
  const i=candidate.trading.orderIds.findIndex((id,j)=>id==='water-pair'&&candidate.trading.bagOrders?.[j]==='separate');
  if(i<0||i===candidate.trading.orderIds.length-1)continue;
  for(let j=0;j<i;j++)candidate=settle(candidate,'reject').run;
  candidate={...candidate,inventory:{level:1,items:[{productId:'water',quantity:2,totalCost:20}]},bagStock:{quantity:0,purchased:0}};
  const basket=changeCart(changeCart(candidate,'water',true),'water',true);
  if(negotiationMode(basket)!=='package'||!negotiationAccepted(basket))continue;
  game=g;run=candidate;found=true;
 }
 expect(found).toBe(true);expect(run.trading.orderIds[run.trading.index]).toBe('water-pair');
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.evaluate(({key,game,run})=>localStorage.setItem(key,JSON.stringify({...game,run})),{key,game,run});await page.reload();await page.getByRole('button',{name:'繼續遊戲'}).click();
 const content=page.getByTestId('dialogue-content'),shell=page.locator('.game-shell');
 const bottom=()=>content.evaluate(el=>Math.abs(el.scrollHeight-el.clientHeight-el.scrollTop));
 await page.getByRole('button',{name:'免費提示'}).click();await expect.poll(bottom).toBeLessThanOrEqual(1);
 await page.getByTestId('shelf-water').click();await page.getByTestId('shelf-water').click();
 await expect(page.getByTestId('package-reply')).toBeVisible();
 await page.getByTestId('package-reply').click();await expect(page.getByTestId('negotiation-question')).toBeAttached();await expect.poll(bottom).toBeLessThanOrEqual(1);
 expect(await content.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 await content.evaluate(el=>el.scrollTop=0);await page.getByTestId('category-tabs').getByRole('button',{name:'飲品'}).click();expect(await content.evaluate(el=>el.scrollTop)).toBe(0);
 // Keyboard scrolling must also take precedence, not just direct scrollTop writes.
 await content.focus();await content.press('End');await expect.poll(bottom).toBeLessThanOrEqual(1);
 await content.press('Home');await expect.poll(()=>content.evaluate(el=>el.scrollTop)).toBe(0);
 expect(await shell.evaluate(el=>el.scrollTop)).toBe(0);
 await page.getByRole('button',{name:'免費提示'}).click(); // removal must not force the scroll to bottom
 expect(await content.evaluate(el=>el.scrollTop)).toBe(0);
 await page.getByRole('button',{name:'免費提示'}).click();await expect.poll(bottom).toBeLessThanOrEqual(1);
 await deliver(page);await expect(page.getByTestId('customer-response')).toBeAttached();
 await expect.poll(bottom).toBeLessThanOrEqual(1);expect((await textGeometry(page,'customer-response')).hit).toBe(true);
 expect(await shell.evaluate(el=>el.scrollTop)).toBe(0);
 await waitCustomer(page);await expect(page.getByTestId('order-dialogue')).toBeAttached();expect(await content.evaluate(el=>el.scrollTop)).toBe(0);
});
