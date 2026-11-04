import {test,expect,type Page} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=process.env.DEVICE_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/preflight/',import.meta.url));
const key='necromance-device-probe-report-v1';
async function record(page:Page){return page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)!),key);}
async function start(page:Page,speed='NORMAL',repeat=1){await page.goto('/battle-device-lab.html');await page.locator('#speed').selectOption(speed);await page.locator('#repeat').fill(String(repeat));await page.locator('#start').click();}
for(const speed of ['NORMAL','FAST','SKIP'])test(`isolated ${speed} replay exports honest metrics and leaves game data and preferences unchanged`,async({page,browserName})=>{
 test.setTimeout(90000);await mkdir(root,{recursive:true});await page.goto('/');
 const baseline=await page.evaluate(async()=>{localStorage.setItem('necromance-battle-presentation','FAST');const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const save=await new Promise(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return save;});
 await start(page,speed,speed==='SKIP'?2:1);await expect(page.locator('#status')).toContainText('計測が完了',{timeout:60000});const data=await record(page);expect(data.status).toBe('COMPLETE');expect(data.device.kind).toBe('DESKTOP_PREFLIGHT');expect(data.scope).toBe('ISOLATED_BATTLE_REPLAY');expect(data.loadToReadyMs).toBeGreaterThan(0);expect(data.study.version).toBe('battle-study-probe-1');expect(data.code.commit).toMatch(/^[a-f0-9]{40}$/);
 for(const t of data.trials){expect(t.status).toBe('COMPLETE');expect(t.outcomeMatches).toBe(true);expect(t.cleanup).toBe(true);expect(t.viewportStart.width).toBe(390);if(speed==='SKIP'){expect(t.samples).toEqual([]);expect(t.metrics.p95Ms).toBeNull();expect(t.requestToFirstSampleMs).toBeNull();}else{expect(t.samples.length).toBeGreaterThan(2);expect(t.metrics.p95Ms).toBeGreaterThan(0);expect(t.requestToFirstSampleMs).toBeGreaterThan(0);}}
 expect(await page.locator('#probe-frame').getAttribute('src')).toBe('about:blank');
 const after=await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const save=await new Promise(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return{save,speed:localStorage.getItem('necromance-battle-presentation')};});expect(after.save).toEqual(baseline);expect(after.speed).toBe('FAST');
 const download=page.waitForEvent('download');await page.locator('#export').click();const body=await readFile((await(await download).path())!,'utf8');expect(JSON.parse(body)).toEqual(data);await writeFile(`${root}${browserName}-${speed.toLowerCase()}.json`,body+'\n');await page.locator('body').screenshot({path:`${root}${browserName}-${speed.toLowerCase()}.png`});await page.reload();await expect(page.locator('#summary')).toContainText('予定');expect(await record(page)).toEqual(data);
});

for(const route of ['CANCELLED','HIDDEN'] as const)test(`${route} preserves an incomplete run without declaring it successful`,async({page,browserName})=>{
 test.setTimeout(60000);await mkdir(root,{recursive:true});await start(page,'NORMAL',20);await page.frameLocator('#probe-frame').locator('[data-battle-scene]').waitFor();await expect(page.frameLocator('#probe-frame').locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');
 if(route==='CANCELLED'){await page.screenshot({path:`${root}${browserName}-running.png`});await page.locator('#stop').click();}else await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.locator('#status')).toContainText('計測を中断');const data=await record(page);expect(data.status).toBe('INTERRUPTED');expect(data.reason).toBe(route);expect(data.trials.length).toBeLessThan(20);expect(data.trials.at(-1).status).toBe('INTERRUPTED');expect(data.trials.at(-1).reason).toBe(route);expect(await page.locator('#probe-frame').getAttribute('src')).toBe('about:blank');await writeFile(`${root}${browserName}-${route.toLowerCase()}.json`,JSON.stringify(data,null,2)+'\n');
});

test('phone labels require actual device notes and small viewports remain usable',async({page,browserName})=>{
 await mkdir(root,{recursive:true});await page.goto('/battle-device-lab.html');await page.locator('#kind').selectOption('IPHONE_SAFARI');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('機種名');await expect(page.locator('#replay')).toBeHidden();expect(await page.evaluate(k=>sessionStorage.getItem(k),key)).toBeNull();
 for(const [width,height]of [[320,568],[390,844]]){await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);for(const id of ['kind','enemy','speed','model'])expect((await page.locator('#'+id).boundingBox())!.height).toBeGreaterThanOrEqual(44);await page.locator('body').screenshot({path:`${root}${browserName}-form-${width}.png`});}
});

test('an unavailable scene fails explicitly and controls recover',async({page})=>{
 await page.route('**/pixel-studio/catalog.json',r=>r.abort());await start(page);await expect(page.locator('#status')).toContainText('計測を完了できませんでした',{timeout:30000});expect((await record(page)).status).toBe('FAILED');await expect(page.locator('#start')).toBeEnabled();await expect(page.locator('#replay')).toBeHidden();
});

test('cached measurement and a queried battle scene load offline',async({page,context,browserName})=>{
 test.setTimeout(90000);await mkdir(root,{recursive:true});await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});
 await start(page,'SKIP');await expect(page.locator('#status')).toContainText('計測が完了',{timeout:60000});await context.setOffline(true);await start(page,'SKIP');await expect(page.locator('#status')).toContainText('計測が完了',{timeout:60000});const data=await record(page);expect(data.status).toBe('COMPLETE');expect(data.device.online).toBe(false);expect(data.study.batch.events.length).toBeGreaterThan(0);await writeFile(`${root}${browserName}-offline.json`,JSON.stringify(data,null,2)+'\n');
});

test('reloading an active measurement restores an interrupted report',async({page,browserName})=>{
 test.setTimeout(60000);await mkdir(root,{recursive:true});await start(page,'NORMAL',20);await expect(page.frameLocator('#probe-frame').locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');await page.reload();await expect(page.locator('#status')).toContainText('退避した結果');const data=await record(page);expect(data.status).toBe('INTERRUPTED');expect(data.trials.length).toBeLessThan(20);await expect(page.locator('#replay')).toBeHidden();await writeFile(`${root}${browserName}-reload.json`,JSON.stringify(data,null,2)+'\n');
});

test('the probe bridge is opt-in and ordinary playback still saves its chosen speed',async({page})=>{
 await page.goto('/battle-flow-lab.html');await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');expect(await page.evaluate(()=>!!(window as any).necromanceBattleStudy)).toBe(false);await page.getByLabel('戦闘演出の速度').selectOption('SKIP');expect(await page.evaluate(()=>localStorage.getItem('necromance-battle-presentation'))).toBe('SKIP');
});

test('a canonical document location still completes the recorded battle',async({page})=>{
 test.setTimeout(60000);let normalized=0;
 await page.route(url=>url.pathname==='/battle-flow-lab.html',async route=>{normalized++;const response=await page.request.get('/battle-flow-lab.html');const body=(await response.text()).replace('</head>',"<script>history.replaceState(null,'','/battle-flow-lab'+location.search)</script></head>");await route.fulfill({status:200,contentType:'text/html',body});});
 await start(page);await expect(page.locator('#status')).toContainText('計測が完了',{timeout:40000});expect(normalized).toBeGreaterThan(0);expect((await record(page)).trials[0].outcomeMatches).toBe(true);
});
test('an unexpected iframe document fails immediately with a recoverable message',async({page})=>{
 await page.route(url=>url.pathname==='/battle-flow-lab.html',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><body>Not the battle study</body></html>'}));
 await start(page);await expect(page.locator('#status')).toContainText('計測用の戦闘画面を開けませんでした');expect((await record(page)).reason).toBe('FRAME_PAGE_UNEXPECTED');await expect(page.locator('#start')).toBeEnabled();
});

for(const missing of [false,true])test(`a ${missing?'missing':'different'} battle build cannot be accepted as the measuring build`,async({page})=>{
 await page.addInitScript(missing=>{addEventListener('load',()=>{if(window.parent!==window&&window.necromanceBattleStudy){if(missing)delete(window.necromanceBattleStudy as any).build;else window.necromanceBattleStudy.build=()=>({commit:'0'.repeat(40),dirty:false});}});},missing);
 await start(page,'SKIP');await expect(page.locator('#status')).toContainText('版が揃いませんでした');const data=await record(page);expect(data.status).toBe('FAILED');expect(data.reason).toBe('BUILD_VERSION_MISMATCH');expect(data.trials).toEqual([]);await expect(page.locator('#start')).toBeEnabled();
});

test('a document belonging to a different release fails before replay begins',async({page})=>{
 await page.route('**/battle-device-lab.html',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<html ',`<html data-measurement-commit="${'0'.repeat(40)}" `)});});
 await start(page,'SKIP');await expect(page.locator('#status')).toContainText('版が揃いませんでした');const data=await record(page);expect(data.reason).toBe('BUILD_VERSION_MISMATCH');expect(data.trials).toEqual([]);expect(data.loadToReadyMs).toBeNull();
});
