import {test,expect,type Page} from '@playwright/test';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../docs/design/loadout-quality/',import.meta.url));
async function review(page:Page){return page.locator('#loadout-quality').evaluate(el=>JSON.parse((el as HTMLElement).dataset.review!));}
test('four axe roles stay readable on three real backgrounds and keep every target contact',async({page})=>{
 test.setTimeout(120000);await mkdir(root,{recursive:true});const errors:string[]=[],records:any[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1100,height:880});await page.goto('/loadout-quality-lab.html');await expect(page.locator('#loadout-quality')).toHaveAttribute('data-ready','true');
 for(const actor of ['PLAYER','DPS','TANK','HEAL']){
  await page.locator('#actor').selectOption(actor);
  for(const background of ['0','1','2']){
   await page.locator('#background').selectOption(background);const r=await review(page);expect(r.time).toBe(0);expect(r.recipes.map((v:any)=>v.characterVersion)).toEqual(['character-presentation-1','character-presentation-2']);
   for(const key of ['hand','head','hips','rearFoot','frontFoot'])expect(r.frames[1].geometry[key]).toEqual(r.frames[0].geometry[key]);
   for(const id of ['before','after'])await page.locator(`#${id}`).screenshot({path:`${root}${actor.toLowerCase()}-${r.environment.theme.toLowerCase()}-${id}.png`});records.push(r);
  }
 }
 await page.locator('#actor').selectOption('DPS');await page.locator('#background').selectOption('0');
 for(const enemy of ['SLIME','WOLF','GOLEM']){
  await page.locator('#enemy').selectOption(enemy);
  for(const phase of ['idle','windup','contact','follow','done']){
   await page.locator(`[data-phase="${phase}"]`).click();const r=await review(page);records.push({phase,...r});
   if(phase==='contact'){
    expect(r.frames[1]).toEqual(r.frames[0]);expect(await page.locator('#before').evaluate((el:any)=>el.toDataURL())).toBe(await page.locator('#after').evaluate((el:any)=>el.toDataURL()));
   }
   await page.locator('#after').screenshot({path:`${root}dps-${enemy.toLowerCase()}-${phase}.png`});
  }
 }
 await page.locator('[data-phase="idle"]').click();await page.locator('#comparisons').screenshot({path:`${root}lab-comparison.png`});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`${root}lab-390.png`});
 expect(errors).toEqual([]);await writeFile(`${root}BACKGROUNDS.json`,JSON.stringify({viewport:{width:1100,height:880},errors,records},null,2)+'\n');
});

test('comparison controls and export use actual gear identities without creating a game save',async({page})=>{
 await page.goto('/loadout-quality-lab.html');await expect(page.locator('#loadout-quality')).toHaveAttribute('data-ready','true');
 await page.locator('#actor').selectOption('HEAL');await page.locator('#weapon').selectOption('RAPIER');await page.locator('#sub').selectOption('SHIELD');await page.locator('#enemy').selectOption('GOLEM');await page.locator('[data-phase="contact"]').click();
 const pending=page.waitForEvent('download');await page.locator('#export').click();const file=await(await pending).path(),data=JSON.parse(await readFile(file!,'utf8')),r=await review(page);
 expect(data.recipes).toEqual(r.recipes);expect(data.environment).toEqual(r.environment);expect(data.recipes[1].character).toMatchObject({actor:'HEAL',weapon:'RAPIER',itemId:'audit/main/RAPIER',subEquipment:'SHIELD',subItemId:'audit/sub/SHIELD'});expect(data.brief.version).toBe('character-presentation-2');
 expect(await page.evaluate(async()=>({storage:localStorage.length,databases:(await indexedDB.databases()).map(d=>d.name)}))).toEqual({storage:0,databases:[]});
});

test('offline review renders every comparison image and selected atlas without a server',async({page})=>{
 await page.setViewportSize({width:1100,height:880});await page.goto(new URL('../../../docs/design/loadout-quality/preview.html',import.meta.url).href);
 await expect.poll(()=>page.locator('img').evaluateAll(images=>images.every(i=>i.complete&&i.naturalWidth>0))).toBe(true);
 for(const role of ['player','dps','tank','heal'])for(const background of ['ashlar_hall','cavern','overgrown_ruins']){
  await page.locator('#role').selectOption(role);await page.locator('#background').selectOption(background);await expect.poll(()=>page.locator('#after').evaluate((i:HTMLImageElement)=>i.complete&&i.naturalWidth>0)).toBe(true);
 }
 await page.locator('#role').selectOption('dps');await page.locator('#background').selectOption('ashlar_hall');
 await expect.poll(()=>page.locator('#after').evaluate((i:HTMLImageElement)=>i.complete&&i.naturalWidth>0)).toBe(true);await page.screenshot({path:`${root}preview-1100.png`});
 const main=await page.locator('#tile-after').screenshot();await page.locator('#secondary').selectOption('6');expect((await page.locator('#tile-after').screenshot()).equals(main)).toBe(false);
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`${root}preview-390.png`});
});
