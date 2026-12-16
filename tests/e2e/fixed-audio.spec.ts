import {test,expect} from '@playwright/test';
import {fitGame,DESIGN_WIDTH,DESIGN_HEIGHT} from '../../src/components/layout/gameViewport';
import {normalizeAudio} from '../../src/services/audio/gameAudio';
test('fixed audio design ratio and setting validation',()=>{
 for(const [w,h] of [[390,844],[320,568],[1280,720],[844,390],[1080,1920]]){const s=fitGame(w!,h!);expect(DESIGN_WIDTH*s).toBeLessThanOrEqual(w!+.001);expect(DESIGN_HEIGHT*s).toBeLessThanOrEqual(h!+.001);expect(DESIGN_WIDTH/DESIGN_HEIGHT).toBeCloseTo(9/16,8);}
 expect(normalizeAudio({master:-5,music:150,sfx:NaN,ambient:12.6,muted:true})).toEqual({master:0,music:100,sfx:70,ambient:13,muted:true});
});
test('fixed audio viewport scales uniformly across portrait and landscape without reflow',async({page})=>{
 await page.goto('/');const viewport=page.getByTestId('game-viewport'),shell=page.locator('.game-shell'),start=page.getByRole('button',{name:'開始新遊戲',exact:true});
 let reference:{x:number;y:number;w:number;h:number}|undefined;
 for(const [width,height] of [[390,844],[320,568],[1280,720],[844,390],[1080,1920]]){
  await page.setViewportSize({width:width!,height:height!});
  const scale=fitGame(width!,height!);await expect.poll(async()=>{const b=await viewport.boundingBox();return b?Math.max(Math.abs(b.width-DESIGN_WIDTH*scale),Math.abs(b.height-DESIGN_HEIGHT*scale)):Infinity;}).toBeLessThan(.1);
  await expect.poll(async()=>{const frame=await viewport.boundingBox(),b=await start.boundingBox();return frame&&b?Math.abs((b.width/frame.width)-(await start.evaluate(el=>(el as HTMLElement).offsetWidth))/DESIGN_WIDTH):Infinity;}).toBeLessThan(.003);
  const frame=(await viewport.boundingBox())!,b=(await start.boundingBox())!;expect(frame.width).toBeLessThanOrEqual(width!+1);expect(frame.height).toBeLessThanOrEqual(height!+1);expect(Math.abs(frame.x+frame.width/2-width!/2)).toBeLessThan(1.5);expect(Math.abs(frame.y+frame.height/2-height!/2)).toBeLessThan(1.5);
  const current={x:(b.x-frame.x)/frame.width,y:(b.y-frame.y)/frame.height,w:b.width/frame.width,h:b.height/frame.height};if(!reference)reference=current;else for(const k of ['x','y','w','h'] as const)expect(current[k]).toBeCloseTo(reference[k],2);
  expect(await shell.evaluate(el=>[el.clientWidth,el.clientHeight])).toEqual([390,693]);
 }
});
test('fixed audio local assets and persisted independent volume controls',async({page,request})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 for(const file of ['music-menu-1.mp3','music-idle-2.mp3','music-merge-1.mp3','music-puzzle-2.mp3','music-arcade-2.mp3','sfx-click.mp3','sfx-coin.mp3','sfx-error.mp3','wind.ogg','indoor.ogg','water.ogg','grass.ogg']){
  const response=await request.get('assets/audio/'+file);expect(response.ok()).toBe(true);const bytes=await response.body();expect(bytes.length).toBeGreaterThan(200);expect(file.endsWith('.ogg')?bytes.subarray(0,4).toString():bytes.subarray(0,3).toString()).toBe(file.endsWith('.ogg')?'OggS':'ID3');
 }
 await page.getByRole('button',{name:'音量設定',exact:true}).click();const panel=page.getByRole('dialog',{name:'音量設定'});await expect(panel).toBeVisible();
 await expect(panel.getByRole('slider',{name:'主音量'})).toHaveValue('80');
 await panel.getByRole('slider',{name:'背景音樂'}).fill('27');await panel.getByRole('slider',{name:'遊戲音效'}).fill('64');await panel.getByRole('slider',{name:'環境音效'}).fill('12');
 await panel.getByRole('checkbox',{name:'全部靜音'}).check();await panel.getByRole('button',{name:'返回遊戲'}).click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('apocalypse-mart.audio.v1')!))).toEqual({master:80,music:27,sfx:64,ambient:12,muted:true});
 await page.reload();await page.getByRole('button',{name:'音量設定',exact:true}).click();await expect(panel.getByRole('slider',{name:'背景音樂'})).toHaveValue('27');await expect(panel.getByRole('slider',{name:'遊戲音效'})).toHaveValue('64');await expect(panel.getByRole('slider',{name:'環境音效'})).toHaveValue('12');await expect(panel.getByRole('checkbox',{name:'全部靜音'})).toBeChecked();
});
