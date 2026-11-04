# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: journey-quality.spec.ts >> one actual expedition, return, preparation and redeparture keeps identity and readable controls at 320
- Location: tests/journey-quality.spec.ts:11:49

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 4

- Array []
+ Array [
+   "/127.0.0.1:4174/pixel-studio/catalog.json due to access control checks.",
+   "/127.0.0.1:4174/pixel-studio/sword/polish-rig.json due to access control checks.",
+ ]
```

# Test source

```ts
  1  | import {test,expect,type Page} from '@playwright/test';
  2  | import {GameRuntime,createGameSave,BlacksmithAndSoulLabEngine as Forge} from '@necromance/core-runtime';
  3  | import {SPOTS,CardinalDungeonDAGGenerator as DAG,CardinalEconomyRules as Economy} from '@necromance/cardinal-engine';
  4  | import {mkdir,writeFile} from 'node:fs/promises';
  5  | import {fileURLToPath} from 'node:url';
  6  | const stage=process.env.JOURNEY_STAGE==='before'?'before':'after',root=process.env.JOURNEY_EVIDENCE_DIR??fileURLToPath(new URL(`../../../docs/design/journey-quality/${stage}/`,import.meta.url));
  7  | function fixture(){const g=new GameRuntime(createGameSave(76544)),cost=Forge.getUpgradeRequirement(1,0);g.save.inventory.playerWallet.col=Economy.col(1,100);g.save.inventory.playerWallet.lowOre=cost.oreCount*4;g.save.inventory.playerSoulInventory=[structuredClone(g.ecosystem.souls[0])];const spare=g.market.stock.find(w=>w.weaponType==='AXE_2H'&&w.rarity==='COMMON')!;g.purchase(spare);g.startSpot(SPOTS[1]);const node=DAG.generate(1,SPOTS[1],g.save.profile.masterSeed)[0].find(n=>n.type==='NODE_01_NORMAL')!;g.save.run.currentDepth=node.depth;return{g,node};}
  8  | async function saved(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const save=await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return save;});}
  9  | async function install(page:Page,g:GameRuntime){await g.persist();await page.goto('/');await page.evaluate(async save=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.put(save,'current');s.delete('local-meta');s.delete('local-backups');t.oncomplete=()=>resolve();});db.close();localStorage.clear();},g.save);await page.reload();await done(page);}
  10 | const done=(page:Page)=>expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');
  11 | for(const[width,height]of [[320,568],[390,844]])test(`one actual expedition, return, preparation and redeparture keeps identity and readable controls at ${width}`,async({browser},testInfo)=>{
  12 |  test.setTimeout(120000);await mkdir(root,{recursive:true});const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',recordVideo:{dir:testInfo.outputPath('video'),size:{width,height}}}),page=await context.newPage(),video=page.video()!,{g,node}=fixture(),records:unknown[]=[],errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  13 |  const capture=async(name:string)=>{await done(page);await expect.poll(()=>page.locator('[data-portrait-kind="loading"]').count()).toBe(0);await page.locator('#zone-stage').evaluate(e=>e.scrollTop=0);const save=await saved(page),info=await page.evaluate(()=>{const stage=document.querySelector<HTMLElement>('#zone-stage')!,box=(e:Element)=>{const r=e.getBoundingClientRect();return[r.x,r.y,r.width,r.height];};return{scene:stage.dataset.scene,layout:document.querySelector<HTMLElement>('#zone-console')?.dataset.layout??'navigation',heading:document.querySelector('#zone-stage h1')?.textContent,headingSize:document.querySelector('#zone-stage h1')?getComputedStyle(document.querySelector('#zone-stage h1')!).fontSize:null,portraits:[...document.querySelectorAll<HTMLElement>('[data-portrait-input]')].map(e=>({input:JSON.parse(e.dataset.portraitInput!),kind:(e.closest('[data-portrait-kind]') as HTMLElement)?.dataset.portraitKind})),controls:[...document.querySelectorAll<HTMLButtonElement>('#zone-console button')].map(e=>({text:e.textContent,disabled:e.disabled,box:box(e),color:getComputedStyle(e).backgroundColor})),overflow:stage.scrollWidth-stage.clientWidth};});expect(info.overflow).toBeLessThanOrEqual(1);for(const control of info.controls){expect(control.box[3]).toBeGreaterThanOrEqual(44);expect(control.box[1]+control.box[3]).toBeLessThanOrEqual(height+1);}for(const portrait of info.portraits.filter(p=>p.input.subjectId==='PLAYER'))expect(portrait.input.itemId).toBe(save.inventory.playerEquippedWeapon.id);await page.locator('#app-viewport').screenshot({path:`${root}${name}-${width}.png`});records.push({name,...info,inventory:save.inventory,run:save.run,floors:save.floors,profile:save.profile});};
  14 |  const readOnly=async(action:()=>Promise<unknown>)=>{const before=JSON.stringify(await saved(page));await action();await done(page);expect(JSON.stringify(await saved(page))).toBe(before);};
  15 |  try{
  16 |   await install(page,g);await capture('exploration');await page.locator(`#route-lane-${node.lane}`).click();await done(page);g.chooseNode(node.lane);await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await capture('battle');let turns=0;
  17 |   while(g.combat&&turns++<30){const action=g.combat.nextActor()?.role==='PLAYER'?{kind:'NORMAL' as const}:undefined;g.advance(action);await page.locator(action?'#zone-console [data-value="NORMAL"]':'[data-action="wait"]').click();await done(page);}expect(g.combat).toBeUndefined();g.checkpoint();await expect(page.locator('[data-battle-result]')).toBeVisible();await capture('result');const won=await saved(page);expect(won.run.collectedCol).toBe(g.save.run.collectedCol);expect(won.run.randomState).toBe(g.save.run.randomState);
  18 |   await readOnly(()=>page.locator('[data-result-continue="explore"]').click());await capture('exploration-after');await page.locator('.expedition-supplies').scrollIntoViewIfNeeded();const returnScroll=await page.locator('#zone-stage').evaluate(e=>e.scrollTop);await readOnly(()=>page.locator('#zone-console [data-value="journal"]').click());await capture('journal');if(stage==='after'){await readOnly(()=>page.locator('[data-journal-return]').click());const restored=await page.locator('#zone-stage').evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));expect(restored.top).toBeCloseTo(Math.min(returnScroll,restored.max),0);await expect(page.locator('.expedition-supplies summary')).toBeInViewport({ratio:1});}else await readOnly(()=>page.locator('#zone-console [data-value="explore"]').click());
  19 |   await page.locator('#expedition-return').click();await done(page);await expect(page.locator('[data-return-report]')).toBeVisible();await capture('return');const returned=await saved(page);expect(returned.inventory.playerWallet.col).toBe(won.inventory.playerWallet.col+won.run.collectedCol);expect(returned.run.collectedCol).toBe(0);await readOnly(()=>page.locator('[data-return-go="hub"]').click());await capture('town');await readOnly(()=>page.getByRole('button',{name:'編成・作戦',exact:true}).click());await capture('party');await readOnly(()=>page.locator('.ui-tabs [data-action="town-tab"][data-value="equipment"]').click());await capture('equipment');await readOnly(()=>page.locator('#gear-to-forge').click());await capture('forge');await readOnly(()=>page.locator('#forge-to-lab').click());await capture('lab');await readOnly(()=>page.locator('#gear-back').click());await readOnly(()=>page.locator('#gear-back').click());await readOnly(()=>page.locator('.ui-tabs [data-action="town-tab"][data-value="hub"]').click());await readOnly(()=>page.getByRole('button',{name:'武具店',exact:true}).click());await capture('shop');await readOnly(()=>page.locator('[data-shop-section="supplies"]').click());await capture('supplies');const beforePurchase=await saved(page);await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();await done(page);const purchased=await saved(page);expect(purchased.inventory.player.potions.hp).toBe(beforePurchase.inventory.player.potions.hp+1);expect(purchased.inventory.playerWallet.col).toBe(beforePurchase.inventory.playerWallet.col-Economy.col(1,Economy.rules.potions.hp));
> 20 |   await readOnly(()=>page.locator('.shop-utilities [data-action="navigate"][data-value="town"]').click());await readOnly(()=>page.locator('#town-last-return').click());await capture('record');await readOnly(()=>page.locator('#flow-record-depart').click());await capture('map');await readOnly(()=>page.locator('#flow-map-back').click());await readOnly(()=>page.locator('#flow-record-depart').click());await page.locator('#map-depart').click();await done(page);await expect(page.locator('.route-card')).toHaveCount(3);await capture('redeparted');const departed=await saved(page);expect(departed.inventory).toEqual(purchased.inventory);expect(departed.run.activeSpotId).toBe(SPOTS[1]);expect(errors).toEqual([]);await writeFile(`${root}journey-${width}.json`,JSON.stringify({width,height,turns,records,final:departed},null,2)+'\n');
     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          ^ Error: expect(received).toEqual(expected) // deep equality
  21 |  }finally{await context.close();await video.saveAs(`${root}journey-${width}.webm`);}
  22 | });
  23 |
```
