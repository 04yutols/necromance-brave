import {test,expect} from '@playwright/test';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
const ready=async(page:import('@playwright/test').Page)=>{await expect(page.locator('#digest')).toHaveText(/^[a-f0-9]{64}$/);};

test('pixel lab replays thirty hero combinations with a complete cast and effect gallery on mobile',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/pixel-lab.html');await ready(page);
  await expect(page.locator('#matrix canvas')).toHaveCount(30);await expect(page.locator('#cast canvas')).toHaveCount(6);await expect(page.locator('#enemy-matrix canvas')).toHaveCount(15);await expect(page.locator('#effects-matrix canvas')).toHaveCount(12);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const first=await page.locator('#digest').textContent();await page.selectOption('#weapon','SCYTHE');await page.selectOption('#pose','STRIKE');await expect(page.locator('#digest')).not.toHaveText(first!);
  await page.selectOption('#weapon','SWORD_1H');await page.selectOption('#pose','IDLE');await expect(page.locator('#digest')).toHaveText(first!);await page.reload();await expect(page.locator('#digest')).toHaveText(first!);
  await page.getByRole('button',{name:'連続再生',exact:true}).click();await expect(page.locator('#pose')).not.toHaveValue('IDLE');await page.getByRole('button',{name:'停止',exact:true}).click();
  expect(errors).toEqual([]);
});

test('exported view restores the exact scene and tampered asset versions are rejected',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#weapon','AXE_2H');await page.selectOption('#pose','GUARD');await expect(page.locator('#phase')).toHaveText('防御');
  const digest=await page.locator('#digest').textContent(),expected=JSON.parse((await page.locator('#recipe').textContent())!);
  const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise,content=await readFile((await download.path())!,'utf8');expect(JSON.parse(content)).toEqual(expected);
  await page.selectOption('#character','DPS');await page.selectOption('#enemy','WOLF');await page.locator('#recipe-file').setInputFiles({name:'recipe.json',mimeType:'application/json',buffer:Buffer.from(content)});
  await expect(page.locator('#digest')).toHaveText(digest!);await expect(page.locator('#pose')).toHaveValue('GUARD');await expect(page.locator('#character')).toHaveValue('PLAYER');
  await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...expected,recipe:{...expected.recipe,catalogDigest:'changed'}}))});
  await expect(page.locator('#status')).toContainText('do not match');await expect(page.locator('#digest')).toHaveText(digest!);
});

test('scrubbing, effects and playback all use the same deterministic impact time',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#weapon','AXE_2H');
  const scrub=async(time:number)=>page.locator('#time').evaluate((element,value)=>{const input=element as HTMLInputElement;input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));},time);
  await scrub(495);await expect(page.locator('#phase')).toHaveText('命中');await expect(page.locator('#time-label')).toHaveText('495 ms');
  await expect.poll(async()=>JSON.parse((await page.locator('#recipe').textContent())!).time).toBe(495);
  const first=await page.locator('#digest').textContent();await page.locator('#effects').uncheck();await expect(page.locator('#digest')).not.toHaveText(first!);await page.locator('#effects').check();await expect(page.locator('#digest')).toHaveText(first!);
  await scrub(0);await scrub(495);await expect(page.locator('#digest')).toHaveText(first!);
  await page.getByRole('button',{name:'1回攻撃',exact:true}).click();await page.locator('#effects').uncheck();await expect(page.getByRole('button',{name:'停止',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'連続再生',exact:true})).toBeVisible({timeout:5000});await expect(page.locator('#pose')).toHaveValue('IDLE');
});

test('only compatible grip rigs are offered and invalid seeds preserve the last valid scene',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#character','DPS');await expect(page.locator('#weapon option')).toHaveCount(1);await expect(page.locator('#matrix canvas')).toHaveCount(10);
  await page.selectOption('#character','TANK');await expect(page.locator('#weapon option')).toHaveCount(2);await expect(page.locator('#weapon')).toHaveValue('AXE_2H');await expect(page.locator('#matrix canvas')).toHaveCount(20);
  const before=await page.locator('#digest').textContent();await page.locator('#seed').fill('-1');await page.locator('#seed').dispatchEvent('change');await expect(page.locator('#status')).toContainText('Invalid studio identity');await expect(page.locator('#export')).toBeDisabled();await expect(page.locator('#digest')).toHaveText(before!);
  await page.locator('#seed').fill('7');await page.locator('#seed').dispatchEvent('change');await expect(page.locator('#export')).toBeEnabled();await expect(page.locator('#digest')).toHaveText(before!);
});

test('portable preview runs from a file without network requests or automatic motion',async({page})=>{
  const errors:string[]=[],requests:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().startsWith('http'))requests.push(r.url());});
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto(pathToFileURL(fileURLToPath(new URL('../../../docs/design/pixel-studio/preview.html',import.meta.url))).href);await ready(page);
  const first=await page.locator('#digest').textContent();await page.waitForTimeout(250);await expect(page.locator('#digest')).toHaveText(first!);
  await page.selectOption('#character','TANK');await page.selectOption('#enemy','GOLEM');await page.selectOption('#weapon','SCYTHE');await page.selectOption('#pose','GUARD');await expect(page.locator('#phase')).toHaveText('防御');
  expect(errors).toEqual([]);expect(requests).toEqual([]);
  await page.screenshot({path:fileURLToPath(new URL('../../../docs/verification/pixel-studio-mobile.png',import.meta.url)),fullPage:true});
});

test('game service worker reopens the complete studio offline',async({page,context})=>{
  await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#character','TANK');await page.selectOption('#enemy','GOLEM');await expect(page.locator('#cast canvas')).toHaveCount(6);
  await context.setOffline(true);await page.reload();await ready(page);await page.selectOption('#character','DPS');await page.selectOption('#enemy','WOLF');await expect(page.locator('#matrix canvas')).toHaveCount(10);
});

test('sword reference shares a planted impact hold while preserving a replayable comparison',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await expect(page.locator('#sword-study')).toBeChecked();await expect(page.locator('#comparison canvas')).toHaveCount(2);
  const scrub=async(time:number)=>{await page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);await expect(page.locator('#time-label')).toHaveText(`${time} ms`);};
  const nativeHash=()=>page.locator('#native').evaluate(async node=>{const canvas=node as HTMLCanvasElement,pixels=canvas.getContext('2d')!.getImageData(0,0,256,224).data;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),n=>n.toString(16).padStart(2,'0')).join('');});
  await scrub(320);await expect(page.locator('#phase')).toHaveText('命中');await expect(page.locator('#timing')).toContainText('760 ms');const actor=await nativeHash();
  await scrub(352);expect(await nativeHash()).toBe(actor);await scrub(320);await ready(page);const first=await page.locator('#digest').textContent();
  const view=JSON.parse((await page.locator('#recipe').textContent())!);expect(view.study.version).toBe('sword-study-1.0.0');expect(view.study.rigDigest).toMatch(/^[a-f0-9]{64}$/);
  await page.locator('#sword-study').uncheck();await scrub(305);await expect(page.locator('#timing')).toContainText('640 ms');await expect(page.locator('#digest')).not.toHaveText(first!);
  await page.locator('#recipe-file').setInputFiles({name:'sword.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#sword-study')).toBeChecked();await expect(page.locator('#digest')).toHaveText(first!);
  await page.locator('#recipe-file').setInputFiles({name:'changed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,study:{...view.study,rigDigest:'changed'}}))});await expect(page.locator('#status')).toContainText('do not match');await expect(page.locator('#digest')).toHaveText(first!);
});

test('legacy view recipes retain their original renderer and the reference comparison fits desktop',async({page})=>{
  await page.setViewportSize({width:1280,height:1000});await page.goto('/pixel-lab.html');await ready(page);await page.locator('#sword-study').uncheck();
  await page.locator('#time').evaluate(e=>{const input=e as HTMLInputElement;input.value='305';input.dispatchEvent(new Event('input',{bubbles:true}));});await expect(page.locator('#phase')).toHaveText('命中');await ready(page);
  const before=await page.locator('#digest').textContent(),current=JSON.parse((await page.locator('#recipe').textContent())!),legacy={version:'pixel-studio-view-1',recipe:current.recipe,pose:current.pose,mode:current.mode,time:current.time,effects:current.effects};
  await page.locator('#sword-study').check();await page.locator('#recipe-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});await expect(page.locator('#sword-study')).not.toBeChecked();await expect(page.locator('#digest')).toHaveText(before!);
  await page.locator('#sword-study').check();await page.locator('#time').evaluate(e=>{const input=e as HTMLInputElement;input.value='320';input.dispatchEvent(new Event('input',{bubbles:true}));});await expect(page.locator('#phase')).toHaveText('命中');await ready(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#comparison').screenshot({path:fileURLToPath(new URL('../../../docs/verification/sword-polish-comparison.png',import.meta.url))});
});

test('elemental parts replay their own timing, strength and asset versions',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);
  const scrub=async(time:number)=>page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);
  for(const[family,impact,duration]of [['FIRE',412,960],['LIGHTNING',194,520],['POWER',540,1220]] as const){
    await page.selectOption('#skill',family);await scrub(impact);await expect(page.locator('#phase')).toHaveText('命中');await expect(page.locator('#timing')).toContainText(`${duration} ms`);await expect(page.locator('#parts-summary')).toContainText('AURA / SWEEP / IMPACT / RESIDUE');
    const first=await page.locator('#digest').textContent(),view=JSON.parse((await page.locator('#recipe').textContent())!);expect(view.version).toBe('pixel-studio-view-3');expect(view.vfx.parts).toHaveLength(4);
    await page.selectOption('#skill','NORMAL');await page.locator('#recipe-file').setInputFiles({name:'skill.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#skill')).toHaveValue(family);await expect(page.locator('#digest')).toHaveText(first!);
    await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,vfx:{...view.vfx,libraryDigest:'changed'}}))});await expect(page.locator('#status')).toContainText('does not match');await expect(page.locator('#digest')).toHaveText(first!);
  }
  await page.selectOption('#intensity','3');await scrub(540);const strong=await page.locator('#digest').textContent();await page.selectOption('#intensity','1');await scrub(540);await expect(page.locator('#digest')).not.toHaveText(strong!);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('authored sword motions restore exact curves and reject a mismatched motion recipe',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#motion','THRUST');await page.locator('#motion-polish').uncheck();
  const scrub=async(time:number)=>page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);
  const views=[];
  for(const motion of ['THRUST','CROSSCUT','OVERHEAD']){
    await page.selectOption('#motion',motion);let view=JSON.parse((await page.locator('#recipe').textContent())!);await scrub(view.vfx.impactAt);await expect(page.locator('#phase')).toHaveText('命中');
    const digest=await page.locator('#digest').textContent();view=JSON.parse((await page.locator('#recipe').textContent())!);expect(view.version).toBe('pixel-studio-view-4');expect(view.vfx.sword.motion.style).toBe(motion);views.push(view);
    await page.selectOption('#motion','REFERENCE');await page.locator('#recipe-file').setInputFiles({name:'motion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#motion')).toHaveValue(motion);await expect(page.locator('#digest')).toHaveText(digest!);
    await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,motion:motion==='THRUST'?'CROSSCUT':'THRUST'}))});await expect(page.locator('#status')).toContainText('do not match');await expect(page.locator('#digest')).toHaveText(digest!);
    for(const family of ['FIRE','LIGHTNING','POWER']){await page.selectOption('#skill',family);const recipe=JSON.parse((await page.locator('#recipe').textContent())!).vfx;await scrub(recipe.impactAt-1);await expect(page.locator('#phase')).not.toHaveText('命中');await scrub(recipe.impactAt);await expect(page.locator('#phase')).toHaveText('命中');}
    await page.selectOption('#skill','NORMAL');
  }
  const archive=JSON.parse(await readFile(fileURLToPath(new URL('../../../docs/design/skill-vfx/recipes.json',import.meta.url)),'utf8')),old=archive.clips.find((c:{name:string})=>c.name==='normal').recipe;
  const v3={version:'pixel-studio-view-3',recipe:old.sword.scene,pose:'STRIKE',mode:'ATTACK',time:320,effects:true,study:{version:old.sword.version,rigDigest:old.sword.rigDigest},vfx:old};
  await page.locator('#recipe-file').setInputFiles({name:'v3.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(v3))});await expect(page.locator('#motion')).toHaveValue('REFERENCE');await expect(page.locator('#phase')).toHaveText('命中');await expect(page.locator('#digest')).toHaveText(archive.clips.find((c:{name:string})=>c.name==='normal').hashes.find((c:{time:number})=>c.time===320).sha256);
  await page.selectOption('#character','DPS');await expect(page.locator('#motion')).toBeDisabled();await expect(page.locator('#sword-study')).toBeDisabled();
  await page.selectOption('#character','PLAYER');await page.selectOption('#motion','OVERHEAD');await page.selectOption('#skill','NORMAL');const final=JSON.parse((await page.locator('#recipe').textContent())!);await scrub(final.vfx.impactAt);
  await page.setViewportSize({width:1280,height:1000});await page.locator('.workbench').screenshot({path:fileURLToPath(new URL('../../../docs/verification/sword-motions-lab.png',import.meta.url))});
});

test('polished triple attack has three holds, portable replay and an intact classic comparison',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#motion','TRIPLE');await expect(page.locator('#motion-polish')).toBeChecked();
  const scrub=async(time:number)=>page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);
  const native=()=>page.locator('#native').evaluate(node=>(node as HTMLCanvasElement).toDataURL());
  for(const family of ['NORMAL','FIRE','LIGHTNING','POWER']){
    await page.selectOption('#skill',family);const view=JSON.parse((await page.locator('#recipe').textContent())!);expect(view.version).toBe('pixel-studio-view-5');expect(view.vfx.hits).toHaveLength(3);expect(view.vfx.sword.motion.version).toBe('sword-motion-2.0.0');
    for(const hit of view.vfx.hits){await scrub(hit.at-1);await expect(page.locator('#phase')).not.toHaveText('命中');await scrub(hit.at);await expect(page.locator('#phase')).toHaveText('命中');const first=await native();await scrub(hit.at+hit.stop-1);expect(await native()).toBe(first);}
  }
  const view=JSON.parse((await page.locator('#recipe').textContent())!),digest=await page.locator('#digest').textContent();await page.selectOption('#motion','THRUST');await page.locator('#motion-polish').uncheck();
  await page.locator('#recipe-file').setInputFiles({name:'polished.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#motion')).toHaveValue('TRIPLE');await expect(page.locator('#motion-polish')).toBeChecked();await expect(page.locator('#digest')).toHaveText(digest!);
  await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,vfx:{...view.vfx,hits:[]}}))});await expect(page.locator('#status')).toContainText('does not match');await expect(page.locator('#digest')).toHaveText(digest!);
  await page.selectOption('#motion','OVERHEAD');await page.selectOption('#skill','NORMAL');await expect(page.locator('#comparison')).toBeVisible();const r=JSON.parse((await page.locator('#recipe').textContent())!).vfx;await scrub(r.impactAt+100);await page.locator('#motion-polish').uncheck();expect(JSON.parse((await page.locator('#recipe').textContent())!).version).toBe('pixel-studio-view-4');await page.locator('#motion-polish').check();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.selectOption('#motion','TRIPLE');await page.selectOption('#skill','NORMAL');await scrub(1060);
  await page.setViewportSize({width:1280,height:1000});await page.locator('.workbench').screenshot({path:fileURLToPath(new URL('../../../docs/verification/sword-polish-v2-lab.png',import.meta.url))});
});

test('horizontal sweep restores its projection and remains readable in a small mobile preview',async({page})=>{
  await page.goto('/pixel-lab.html');await ready(page);await page.selectOption('#motion','SWEEP');await expect(page.locator('#motion-polish')).toBeChecked();
  const scrub=async(time:number)=>page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);
  const pixels=(id:string)=>page.locator(id).evaluate(node=>(node as HTMLCanvasElement).toDataURL());
  for(const enemy of ['SLIME','WOLF','GOLEM'])for(const family of ['NORMAL','FIRE','LIGHTNING','POWER']){
    await page.selectOption('#enemy',enemy);await page.selectOption('#skill',family);const view=JSON.parse((await page.locator('#recipe').textContent())!);expect(view.version).toBe('pixel-studio-view-6');expect(view.vfx.sword.motion.version).toBe('sword-motion-3.0.0');const hit=view.vfx.hits[0];
    await scrub(hit.at);await expect(page.locator('#phase')).toHaveText('命中');expect(await pixels('#compact')).toBe(await pixels('#actor'));const native=await pixels('#native');await scrub(hit.at+hit.stop-1);expect(await pixels('#native')).toBe(native);
  }
  const view=JSON.parse((await page.locator('#recipe').textContent())!),digest=await page.locator('#digest').textContent();await page.selectOption('#motion','OVERHEAD');await page.locator('#recipe-file').setInputFiles({name:'sweep.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#motion')).toHaveValue('SWEEP');await expect(page.locator('#digest')).toHaveText(digest!);
  await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,motion:'CROSSCUT'}))});await expect(page.locator('#status')).toContainText('未対応');await expect(page.locator('#digest')).toHaveText(digest!);
  await page.selectOption('#enemy','WOLF');await page.selectOption('#skill','NORMAL');await scrub(340);await expect(page.locator('#comparison figcaption')).toHaveText(['斜め薙ぎ（前版）','横薙ぎ（新）']);
  const box=await page.locator('#compact').boundingBox();expect(box!.width).toBe(194);expect(box!.height).toBe(130);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#compact-review').screenshot({path:fileURLToPath(new URL('../../../docs/verification/sword-horizontal-small.png',import.meta.url))});
  await page.setViewportSize({width:1280,height:1000});await page.locator('.workbench').screenshot({path:fileURLToPath(new URL('../../../docs/verification/sword-horizontal-lab.png',import.meta.url))});
});
