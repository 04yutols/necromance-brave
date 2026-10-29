import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ready=async(page:import('@playwright/test').Page)=>expect(page.locator('#digest')).toHaveText(/^[a-f0-9]{64}$/);
const scrub=async(page:import('@playwright/test').Page,time:number)=>page.locator('#time').evaluate((e,t)=>{const input=e as HTMLInputElement;input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));},time);

test('the part studio links to three signature skills without automatic motion or mobile overflow',async({page})=>{
 await page.goto('/pixel-lab.html');await ready(page);await page.getByRole('link',{name:'代表スキルの確認へ'}).click();await expect(page).toHaveURL(/skill-lab.html$/);await ready(page);await expect(page.locator('#signature option')).toHaveCount(3);await expect(page.locator('#phase')).toHaveText('予兆');await expect(page.locator('#skill-stages [data-active=true]')).toHaveText('予兆');
 const first=await page.locator('#digest').textContent();await page.waitForTimeout(250);await expect(page.locator('#digest')).toHaveText(first!);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('#seed').fill('-1');await page.locator('#seed').dispatchEvent('change');await expect(page.locator('#status')).toContainText('Invalid');await expect(page.locator('#export')).toBeDisabled();await expect(page.locator('#digest')).toHaveText(first!);await page.locator('#seed').fill('7');await page.locator('#seed').dispatchEvent('change');await expect(page.locator('#export')).toBeEnabled();
});

test('every signature and enemy preserves contact stages, effects and the same small scene',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/skill-lab.html');await ready(page);
 for(const skill of ['FIRE_SWEEP','THUNDER_THRUST','HEAVY_CLEAVE'])for(const enemy of ['SLIME','WOLF','GOLEM']){
  await page.selectOption('#signature',skill);await page.selectOption('#enemy',enemy);const r=JSON.parse((await page.locator('#recipe').textContent())!).recipe;
  await scrub(page,r.impactAt-1);await expect(page.locator('#phase')).toHaveText('発動');await scrub(page,r.impactAt);await expect(page.locator('#phase')).toHaveText('命中');await expect(page.locator('#skill-stages [data-active=true]')).toHaveText('命中');const first=await page.locator('#digest').textContent();
  const images=await page.evaluate(()=>['actor','compact'].map(id=>(document.getElementById(id) as HTMLCanvasElement).toDataURL()));expect(images[0]).toBe(images[1]);await page.locator('#effects').uncheck();await expect(page.locator('#digest')).not.toHaveText(first!);await page.locator('#effects').check();await expect(page.locator('#digest')).toHaveText(first!);
  await scrub(page,r.impactAt+r.stop-1);await expect(page.locator('#phase')).toHaveText('命中');await scrub(page,r.impactAt+r.stop);await expect(page.locator('#phase')).toHaveText('余韻');await scrub(page,r.duration);await expect(page.locator('#phase')).toHaveText('待機');
 }
 expect(errors).toEqual([]);
});

test('signature view downloads and restores an exact frame while changed cues and versions are rejected',async({page})=>{
 await page.goto('/skill-lab.html');await ready(page);await page.selectOption('#signature','THUNDER_THRUST');await page.selectOption('#tier','3');await page.selectOption('#speed','0.5');await scrub(page,310);await ready(page);
 const before=await page.locator('#digest').textContent(),view=JSON.parse((await page.locator('#recipe').textContent())!);const pending=page.waitForEvent('download');await page.locator('#export').click();const download=await pending,content=await readFile((await download.path())!,'utf8');expect(JSON.parse(content)).toEqual(view);
 await page.selectOption('#signature','HEAVY_CLEAVE');await page.locator('#recipe-file').setInputFiles({name:'skill.json',mimeType:'application/json',buffer:Buffer.from(content)});await expect(page.locator('#signature')).toHaveValue('THUNDER_THRUST');await expect(page.locator('#tier')).toHaveValue('3');await expect(page.locator('#speed')).toHaveValue('0.5');await expect(page.locator('#digest')).toHaveText(before!);await expect(page.locator('#time-label')).toHaveText('310 ms');
 for(const bad of [{...view,recipe:{...view.recipe,cues:[]}},{...view,recipe:{...view.recipe,libraryDigest:'changed'}}]){await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await expect(page.locator('#status')).toContainText('does not match');await expect(page.locator('#digest')).toHaveText(before!);}
 await page.locator('#recipe-file').setInputFiles({name:'future.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...view,version:'future'}))});await expect(page.locator('#status')).toContainText('未対応');await expect(page.locator('#digest')).toHaveText(before!);
});

test('the signature preview runs from a portable file with no network and supports deliberate one-shot playback',async({page})=>{
 const requests:string[]=[];page.on('request',r=>{if(r.url().startsWith('http'))requests.push(r.url());});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(pathToFileURL(fileURLToPath(new URL('../../../docs/design/skill-director/preview.html',import.meta.url))).href);await ready(page);const first=await page.locator('#digest').textContent();await page.waitForTimeout(200);await expect(page.locator('#digest')).toHaveText(first!);
 await page.selectOption('#signature','FIRE_SWEEP');await page.selectOption('#speed','2');await page.getByRole('button',{name:'1回発動',exact:true}).click();await expect(page.getByRole('button',{name:'停止',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'連続再生',exact:true})).toBeVisible({timeout:5000});await expect(page.locator('#phase')).toHaveText('待機');expect(requests).toEqual([]);
 await scrub(page,500);await page.setViewportSize({width:1280,height:1000});await page.locator('.workbench').screenshot({path:fileURLToPath(new URL('../../../docs/verification/skill-director-lab.png',import.meta.url))});
});

test('the game service worker can reopen signature skills offline after their first visit',async({page,context})=>{
 await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await page.goto('/skill-lab.html');await ready(page);await page.selectOption('#signature','HEAVY_CLEAVE');await scrub(page,700);
 await context.setOffline(true);await page.reload();await ready(page);await page.selectOption('#signature','THUNDER_THRUST');await scrub(page,280);await expect(page.locator('#phase')).toHaveText('命中');
});

test('full body motion compares exact frames and imports archived recipes with their original motion',async({page})=>{
 await page.goto('/skill-lab.html');await ready(page);await expect(page.locator('#edition')).toHaveValue('FULL_BODY');await page.locator('#effects').uncheck();await scrub(page,820);
 const images=await page.evaluate(()=>['actor','before','after'].map(id=>(document.getElementById(id) as HTMLCanvasElement).toDataURL()));expect(images[0]).toBe(images[2]);expect(images[1]).not.toBe(images[2]);
 const archived=JSON.parse(await readFile(fileURLToPath(new URL('../../../docs/design/skill-director/v1/recipes.json',import.meta.url)),'utf8')),view={version:'signature-view-1',recipe:archived.clips[0].recipe,time:500,effects:true,speed:.5};
 await page.locator('#recipe-file').setInputFiles({name:'archived.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(view))});await expect(page.locator('#edition')).toHaveValue('ORIGINAL');await expect(page.locator('#digest')).toHaveText(archived.clips[0].hashes.find((f:{time:number})=>f.time===500).sha256);
 await page.selectOption('#edition','FULL_BODY');await scrub(page,820);await expect(page.locator('#recipe')).toContainText('sword-motion-4.0.0');await page.setViewportSize({width:1280,height:1000});await page.locator('.skill-compare').screenshot({path:fileURLToPath(new URL('../../../docs/verification/skill-body-comparison.png',import.meta.url))});
});
