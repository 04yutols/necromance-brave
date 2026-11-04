import {fileURLToPath} from 'node:url';
if(!process.env.QUALITY_AUDIT_DIR)throw new Error('Set QUALITY_AUDIT_DIR to a new evidence directory');
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const base=fileURLToPath(new URL('../../../../',import.meta.url)).slice(0,-1);
const require=createRequire(base+'/package.json');
const {chromium}=require('@playwright/test');
const {GameRuntime,createGameSave,CombatSession}=await import(base+'/packages/core-runtime/dist/index.js');
const {SeededPRNG}=await import(base+'/packages/cardinal-engine/dist/index.js');
const root=process.env.QUALITY_AUDIT_DIR;await mkdir(root+'/screens',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const records=[],errors=[];
async function settle(page){await page.waitForTimeout(350);await page.locator('#zone-stage').evaluate(el=>el.scrollTop=0);}
async function capture(page,name,size){await settle(page);const record=await page.evaluate(()=>{
 const stage=document.querySelector('#zone-stage'),app=document.querySelector('#app-viewport'),r=stage.getBoundingClientRect();
 const visible=e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return b.width>0&&b.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
 const controls=[...stage.querySelectorAll('button,input,select,summary')].filter(visible).map(e=>{const b=e.getBoundingClientRect();return{label:(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,65),x:b.x,y:b.y,w:b.width,h:b.height,below:b.bottom>r.bottom+1,disabled:e.disabled??false};});
 const small=[...stage.querySelectorAll('p,small,span,dt,dd,label,button,summary')].filter(visible).filter(e=>e.textContent.trim()&&e.children.length===0&&Number.parseFloat(getComputedStyle(e).fontSize)<12).map(e=>({text:e.textContent.trim().slice(0,45),font:getComputedStyle(e).fontSize}));
 return {viewport:{w:innerWidth,h:innerHeight},appWidth:app.clientWidth,stage:{height:stage.clientHeight,scrollHeight:stage.scrollHeight,width:stage.clientWidth,scrollWidth:stage.scrollWidth},scrollScreens:Number((stage.scrollHeight/stage.clientHeight).toFixed(2)),heading:[...stage.querySelectorAll('h1,h2')].map(x=>x.textContent).slice(0,8),controls:controls.length,controlsBelowFold:controls.filter(c=>c.below).length,smallTargets:controls.filter(c=>c.w<43.5||c.h<43.5),smallText:small,console:[...document.querySelectorAll('#zone-console button')].map(e=>{const b=e.getBoundingClientRect();return {label:e.textContent.trim(),w:b.width,h:b.height,bottom:b.bottom};})};
 });record.name=name;record.size=size;records.push(record);await page.locator('#app-viewport').screenshot({path:root+'/screens/'+name+'-'+size+'.png'});await writeFile(root+'/screen-metrics.json',JSON.stringify({referenceAuditBuild:'e0e5d17207f4',build:'REPRODUCTION_CHECK_CURRENT_HEAD',scope:'LOCAL_PRODUCTION_CHROME_EMULATION_FRESH_AND_ISOLATED_FIXTURE',records,errors},null,2)+'\n');console.log(name,size,record.scrollScreens,record.controlsBelowFold+'/'+record.controls);
}
async function install(page,save){await page.evaluate(async save=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});await new Promise((res,rej)=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.clear();s.put(save,'current');t.oncomplete=res;t.onerror=()=>rej(t.error);});db.close();},save);await page.reload();await page.locator('[data-town-hub], [data-battle-scene], [data-expedition]').first().waitFor({timeout:30000});}
for(const [w,h]of [[320,568],[390,645],[390,844],[430,932]]){
 const size=w+'x'+h,context=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),page=await context.newPage();page.on('pageerror',e=>errors.push({size,message:e.message}));
 await page.goto('http://127.0.0.1:4173/');await page.locator('#player-name').waitFor();await capture(page,'registration',size);
 await page.locator('[data-action="register"]').click();await page.locator('[data-action="confirm-party"]').waitFor();await capture(page,'scout',size);
 await page.locator('[data-action="confirm-party"]').click();await page.locator('[data-town-hub]').waitFor();await capture(page,'town-new',size);
 const fresh=new GameRuntime(createGameSave(76544,undefined,{campaign:true,partyQuests:'STANDARD'}));await install(page,fresh.save);await capture(page,'town',size);
 for(const [name,selector]of [['quests','[data-action="town-tab"][data-value="quests"]'],['skills','[data-action="town-tab"][data-value="skills"]'],['broker','[data-action="town-tab"][data-value="broker"]'],['party','[data-action="town-tab"][data-value="party"]'],['equipment','[data-action="town-tab"][data-value="equipment"]'],['forge','[data-action="town-tab"][data-value="forge"]'],['shop','[data-action="town-tab"][data-value="shop"]'],['save','[data-action="town-tab"][data-value="cloud"]']]){
  await page.reload();await page.locator('[data-town-hub]').waitFor();await page.locator(selector).first().click();await capture(page,name,size);
 }
 for(const [name,selector]of [['soul','[data-action="navigate"][data-value="lab"]'],['journal','[data-action="navigate"][data-value="journal"]'],['map','[data-action="navigate"][data-value="map"]']]){await page.reload();await page.locator('[data-town-hub]').waitFor();await page.locator(selector).first().click();await capture(page,name,size);}
 await page.locator('[data-action="spot"][data-value="1"]').click();await capture(page,'exploration',size);
 const g=new GameRuntime(createGameSave(76544,undefined,{campaign:true,partyQuests:'STANDARD'}));g.save.run.activeSpotId='SPOT_02_FIELD';g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(76544));g.combat.party.forEach((a,i)=>a.waitCount=i*30);g.combat.enemy.waitCount=200;await g.persist();
 await page.goto('http://127.0.0.1:4173/');await page.evaluate(async save=>{const db=await new Promise(res=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>res(r.result);});await new Promise(res=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.clear();s.put(save,'current');t.oncomplete=res;});db.close();},g.save);await page.reload();await page.locator('[data-battle-scene][data-ready="true"]').waitFor();await capture(page,'battle',size);
 await context.close();
}
await writeFile(root+'/screen-metrics.json',JSON.stringify({referenceAuditBuild:'e0e5d17207f4',build:'REPRODUCTION_CHECK_CURRENT_HEAD',scope:'LOCAL_PRODUCTION_CHROME_EMULATION_FRESH_AND_ISOLATED_FIXTURE',records,errors},null,2)+'\n');await browser.close();
