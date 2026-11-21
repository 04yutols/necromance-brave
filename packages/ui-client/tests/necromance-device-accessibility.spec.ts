import {writeFile} from 'node:fs/promises';
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {visibleLayout} from './visible-layout.js';
import {start,first,state,raw,route,tab,select,finish,evidence} from './cycle-test-driver.js';
test.use({actionTimeout:15000});
async function bounds(page:Page){return page.locator('#nb-opening').evaluate(root=>{const stage=root.querySelector<HTMLElement>('[data-opening-stage]')!,header=root.querySelector<HTMLElement>('.nb-frame-header')!,footer=root.querySelector<HTMLElement>('.nb-frame-footer')!;return {width:root.getBoundingClientRect().width,height:root.getBoundingClientRect().height,rootWidth:root.clientWidth,rootContent:root.scrollWidth,stageWidth:stage.clientWidth,stageContent:stage.scrollWidth,paddingTop:parseFloat(getComputedStyle(header).paddingTop),paddingBottom:parseFloat(getComputedStyle(footer).paddingBottom)};});}
async function noOverflow(page:Page){const b=await bounds(page);expect(b.rootContent).toBeLessThanOrEqual(b.rootWidth+1);expect(b.stageContent).toBeLessThanOrEqual(b.stageWidth+1);return b;}
async function keyboardTo(page:Page,selector:string){for(let i=0;i<100;i++){if(await page.evaluate(s=>document.activeElement?.matches(s),selector))return;await page.keyboard.press('Tab');}throw new Error('Keyboard could not reach '+selector);}
test('simulated safe areas keep all controls reachable in home preparation and combat',async({page},info)=>{
 test.setTimeout(120000);await start(page);const frames=[];
 for(const [width,height] of [[390,844],[320,568]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>{document.documentElement.style.setProperty('--nb-safe-top','47px');document.documentElement.style.setProperty('--nb-safe-bottom','34px');});
  for(const screen of ['home','prep']){await tab(page,screen).click();const saved=await raw(page),b=await noOverflow(page);expect(b.paddingTop).toBeGreaterThanOrEqual(47);expect(b.paddingBottom).toBeGreaterThanOrEqual(34);const controls=await visibleLayout(page);expect(await raw(page)).toBe(saved);frames.push({width,height,screen,...b,...controls});await page.screenshot({path:info.outputPath(screen+'-safe-'+width+'.png')});}
 }
 await first(page);await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');const saved=await raw(page);const combat=await noOverflow(page);await visibleLayout(page);expect(await raw(page)).toBe(saved);await page.screenshot({path:info.outputPath('combat-safe.png')});
 await evidence(page,info,'CHROME_CSS_SAFE_AREA_SIMULATION_NOT_IPHONE_SAFARI_HARDWARE',{frames,combat,physicalDevice:false});
});
test('viewport height changes and orientation preserve actual state and controls',async({page},info)=>{
 test.setTimeout(90000);await start(page);await first(page);await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');const saved=await raw(page),frames=[];
 for(const [width,height] of [[390,645],[390,585],[390,645],[430,932],[430,860],[430,932],[390,844],[844,390],[390,844]]){
  await page.setViewportSize({width,height});const b=await noOverflow(page);expect(Math.round(b.height)).toBe(height);if(width===844)expect(b.width).toBeGreaterThanOrEqual(470);await visibleLayout(page);expect(await raw(page)).toBe(saved);frames.push({viewport:[width,height],...b});
 }
 await page.reload();await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');expect(await raw(page)).toBe(saved);
 await evidence(page,info,'CHROME_VIEWPORT_RESIZE_SIMULATION_NOT_ANDROID_URL_BAR_OR_OS_ROTATION',{frames,exactSavePreserved:true});
});
test('two hundred percent root text grows and remains operable without horizontal clipping',async({page},info)=>{
 test.setTimeout(120000);await page.setViewportSize({width:320,height:568});await start(page);const before=await page.locator('.nc-home-hero p').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),saved=await raw(page);
 await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});const after=await page.locator('.nc-home-hero p').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize));expect(after).toBeGreaterThanOrEqual(before*1.99);
 const home=await noOverflow(page);await visibleLayout(page);expect(await raw(page)).toBe(saved);await page.screenshot({path:info.outputPath('home-text-200.png')});
 await first(page);await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');const battleSave=await raw(page),combat=await noOverflow(page);await visibleLayout(page);expect(await raw(page)).toBe(battleSave);await page.screenshot({path:info.outputPath('combat-text-200.png')});
 await evidence(page,info,'ROOT_FONT_SIZE_200_PERCENT_NOT_PINCH_ZOOM_OR_PHYSICAL_LARGE_TEXT',{before,after,home,combat,controlsReachable:true});
});
test('keyboard commits real operations and accessible names identify state without color',async({page},info)=>{
 test.setTimeout(120000);await page.setContent('<select aria-label="native-probe"><option value="0">編成</option><option value="1">回復</option></select>');await page.keyboard.press('Tab');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');const nativeArrowKeys=(await page.getByRole('combobox').inputValue())==='1';await writeFile(info.outputPath('native-keyboard-probe.json'),JSON.stringify({nativeArrowKeys,scope:'BARE_HTML_SELECT_SAME_BROWSER_NOT_GAME_UI'},null,2));await page.goto('/necromance-opening.html');await keyboardTo(page,'[data-start]');await page.keyboard.press('Enter');await expect(tab(page,'home')).toBeVisible();
 await keyboardTo(page,'nav [data-tab="prep"]');await page.keyboard.press('Enter');await expect(page.locator('h1')).toBeFocused();await keyboardTo(page,'select[data-select="prepCategory"]');
 const field=select(page,'準備のカテゴリ');if(nativeArrowKeys){for(let i=0;i<4;i++)await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');}else{await field.selectOption('recovery');}await expect(field).toHaveValue('recovery');
 await keyboardTo(page,'[data-run="recover"]');const outline=await page.locator('[data-run="recover"]').evaluate(e=>({style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));expect(outline.style).not.toBe('none');expect(outline.width).toBeGreaterThanOrEqual(2);
 const prior=await state(page);await page.keyboard.press('Space');await expect.poll(async()=>(await state(page)).revision).toBeGreaterThan(prior.revision);expect(await page.evaluate(()=>document.activeElement?.matches('h1,[data-run="recover"]'))).toBe(true);
 await keyboardTo(page,'nav [data-tab="explore"]');await page.keyboard.press('Enter');for(const id of ['begin','D1_ENTRY','NBO_ENCOUNTER_FIRST']){await keyboardTo(page,'[data-route-choice="'+id+'"]');await page.keyboard.press('Enter');if(id==='D1_ENTRY'){await keyboardTo(page,'[data-primary-action="depart-map"]');await page.keyboard.press('Enter');}}
 await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');await keyboardTo(page,'[data-command="NRA_HERO_ATTACK"]');const before=await state(page);await page.keyboard.press('Enter');await expect.poll(async()=>(await state(page)).revision).toBeGreaterThan(before.revision);await expect.poll(async()=>(await state(page)).combat!.phase).toBe('WAITING_INPUT');
 expect((await state(page)).receipts.commands.slice(before.receipts.commands.length).filter(c=>c.operation.kind.startsWith('ACT'))).toHaveLength(1);expect(await page.evaluate(()=>document.activeElement?.matches('h1,[data-command]'))).toBe(true);
 const battleTree=await page.locator('main').ariaSnapshot();expect(battleTree).toContain('主人公の手番');expect(battleTree).toContain('予兆');await finish(page);const body=(await state(page)).ownership.opportunities.find(o=>o.choice===null)!;await route(page,body.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');await tab(page,'roster').click();await expect(page.locator('[data-individual-state="RESERVE"]')).toHaveText('待機中');
 const id=(await state(page)).ownership.ownedIds[0];await page.locator('[data-roster-action="add"][data-actor-id="'+id+'"]').click();await expect(page.locator('[data-individual-state="DEPLOYED"]')).toHaveText('出撃中');await expect(tab(page,'roster')).toHaveAttribute('aria-current','page');
 await evidence(page,info,'CHROME_KEYBOARD_AND_ACCESSIBILITY_TREE_NOT_VOICEOVER_OR_TALKBACK',{outline,battleTree,keyboardStartAndRecoveryAndBattle:true,nativeSelectArrowKeys:nativeArrowKeys?'VERIFIED':'NOT_VERIFIED_BARE_HEADLESS_SELECT_ALSO_UNRESPONSIVE',selectionInput:nativeArrowKeys?'KEYBOARD':'NATIVE_SELECT_AUTOMATION_API',physicalScreenReader:false});
});
