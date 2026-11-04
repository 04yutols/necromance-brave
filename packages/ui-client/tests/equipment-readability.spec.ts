import {test,expect,type Page} from '@playwright/test';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../docs/design/equipment-readability/',import.meta.url));
const review=(page:Page)=>page.locator('#loadout-quality').evaluate(el=>JSON.parse((el as HTMLElement).dataset.review!));
test('four roles keep their body and contact while the large secondary pose changes',async({page})=>{
 test.setTimeout(90000);await mkdir(root,{recursive:true});await page.setViewportSize({width:1100,height:880});await page.goto('/loadout-quality-lab.html?review=equipment');await expect(page.locator('#loadout-quality')).toHaveAttribute('data-ready','true');const records:any[]=[];
 for(const actor of ['PLAYER','DPS','TANK','HEAL'])for(const sub of ['AXE_2H','SCYTHE']){
  await page.locator('#actor').selectOption(actor);await page.locator('#sub').selectOption(sub);
  for(const phase of ['idle','windup','contact','follow','done']){
   await page.locator(`[data-phase="${phase}"]`).click();const r=await review(page);expect(r.recipes.map((r:any)=>r.characterVersion)).toEqual(['character-presentation-2','character-presentation-3']);
   expect(r.frames[1].contact).toEqual(r.frames[0].contact);for(const key of ['hand','head','hips','rearFoot','frontFoot','tip'])expect(r.frames[1].geometry[key]).toEqual(r.frames[0].geometry[key]);
   records.push({actor,sub,phase,...r});if(phase==='idle')for(const id of ['before','after'])await page.locator(`#${id}`).screenshot({path:`${root}idle-${actor.toLowerCase()}-${sub.toLowerCase()}-${id}.png`});
  }
 }
 await writeFile(`${root}SECONDARY.json`,JSON.stringify({records},null,2)+'\n');
});

test('thin blades render at reduced scales on three backgrounds and export those conditions',async({page})=>{
 test.setTimeout(90000);await mkdir(root,{recursive:true});const errors:string[]=[],records:any[]=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1100,height:880});await page.goto('/loadout-quality-lab.html?review=equipment');await expect(page.locator('#loadout-quality')).toHaveAttribute('data-ready','true');await page.locator('#sub').selectOption('EMPTY');
 for(const weapon of ['RAPIER','KATANA'])for(const background of ['0','1','2'])for(const scale of ['0.613','0.45']){
  await page.locator('#weapon').selectOption(weapon);await page.locator('#background').selectOption(background);await page.locator('#scale').selectOption(scale);const r=await review(page);expect(r.scale).toBe(Number(scale));expect(r.frames[1]).toEqual(r.frames[0]);
  for(const id of ['before','after'])await page.locator(`#${id}`).screenshot({path:`${root}${weapon.toLowerCase()}-${r.environment.theme.toLowerCase()}-${scale}-${id}.png`});records.push(r);
 }
 await page.locator('#sub').selectOption('SCYTHE');await page.locator('#skill').selectOption('THUNDER_THRUST');await page.locator('[data-phase="contact"]').click();const expected=await review(page),pending=page.waitForEvent('download');await page.locator('#export').click();const data=JSON.parse(await readFile((await(await pending).path())!,'utf8'));
 expect(data.recipes).toEqual(expected.recipes);expect(data.scale).toBe(.45);expect(data.brief.parts).toBe('character-equipment-parts-2');expect(data.brief.secondaryPoses.SCYTHE.grip.version).toBe('secondary-grip-1');expect(data.recipes[1].skill).toBe('THUNDER_THRUST');
 expect(await page.evaluate(async()=>({storage:localStorage.length,databases:(await indexedDB.databases()).map(d=>d.name)}))).toEqual({storage:0,databases:[]});expect(errors).toEqual([]);await writeFile(`${root}SCALES.json`,JSON.stringify({errors,records,export:data},null,2)+'\n');
});

test('offline equipment comparison shows the saved variants at desktop and mobile widths',async({page})=>{
 const manifest=JSON.parse(await readFile(`${root}REVIEW.json`,'utf8'));for(const motion of manifest.motions){const bytes=await readFile(`${root}${motion.file}`),control=bytes.indexOf(Buffer.from('acTL'));expect(control).toBeGreaterThan(0);expect(bytes.readUInt32BE(control+4)).toBe(motion.times.length);expect(motion.times.length).toBeGreaterThan(2);}
 await page.goto(new URL('../../../docs/design/equipment-readability/preview.html',import.meta.url).href);await page.setViewportSize({width:1100,height:880});await expect.poll(()=>page.locator('img').evaluateAll(images=>images.every(i=>i.complete&&i.naturalWidth>0))).toBe(true);
 const before=await page.locator('#native-after').screenshot();await page.locator('#sub').selectOption('AXE_2H');await page.locator('#role').selectOption('heal');expect((await page.locator('#native-after').screenshot()).equals(before)).toBe(false);
 await page.locator('#role').selectOption('dps');await page.locator('#sub').selectOption('SCYTHE');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`${root}preview-1100.png`});
 await page.locator('#weapon').selectOption('katana');await page.locator('#background').selectOption('overgrown_ruins');await page.locator('#scale').selectOption('0.45');await expect.poll(()=>page.locator('#scale-after').evaluate((i:HTMLImageElement)=>i.complete&&i.naturalWidth>0)).toBe(true);
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`${root}preview-390.png`});
});
