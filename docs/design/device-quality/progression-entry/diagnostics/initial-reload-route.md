# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: progression-device.spec.ts >> registration to real combat, return and reload preserves save at 320
- Location: tests/progression-device.spec.ts:13:50

# Error details

```
Error: locator.click: Test ended.
Call log:
  - waiting for locator('#progression-measurement')
    - waiting for "http://127.0.0.1:4178/progression-device.html" navigation to finish...
    - navigated to "http://127.0.0.1:4178/progression-device.html"

```

# Test source

```ts
  1  | import {test,expect,type Page} from '@playwright/test';
  2  | import {GameRuntime,type GameSave} from '@necromance/core-runtime';
  3  | import {SPOTS} from '@necromance/cardinal-engine';
  4  | import {mkdir,readFile,writeFile} from 'node:fs/promises';
  5  | import {fileURLToPath} from 'node:url';
  6  | const entry=process.env.PROGRESSION_ENTRY??'/progression-device.html',dbName='necromance-brave-progression-device-v1';
  7  | const evidence=process.env.PROGRESSION_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/progression-entry/preflight/',import.meta.url));
  8  | const done=async(page:Page)=>{await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');await expect.poll(()=>page.locator('[data-portrait-kind="loading"]').count()).toBe(0);};
  9  | async function readSave(page:Page,name=dbName){return page.evaluate(async name=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('save');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});try{return await new Promise<GameSave|undefined>((resolve,reject)=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}},name);}
  10 | async function start(page:Page){await page.goto(entry);await done(page);await page.locator('#progression-probe-continue').click();await page.locator('[data-action="register"]').click();await done(page);await page.locator('[data-action="confirm-party"]').click();await done(page);return (await readSave(page))!;}
> 11 | async function open(page:Page){await page.locator('#progression-measurement').click();}
     |                                                                               ^ Error: locator.click: Test ended.
  12 | async function report(page:Page){const download=page.waitForEvent('download');await page.locator('#progression-probe-export').click();const result=await download;return JSON.parse(await readFile((await result.path())!,'utf8'));}
  13 | for(const [width,height]of [[320,568],[390,844]])test(`registration to real combat, return and reload preserves save at ${width}`,async({page,browserName})=>{
  14 |  test.setTimeout(150000);await page.setViewportSize({width,height});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  15 |  const initial=await start(page),reference=new GameRuntime(structuredClone(initial));expect(initial.inventory.playerWallet.col).toBe(0);await page.locator('#town-depart').click();await done(page);await page.locator('#map-depart').click();await done(page);reference.startSpot(SPOTS[1]);
  16 |  for(let steps=0;!reference.combat&&steps<8;steps++){
  17 |   const card=reference.routeCards().find(c=>c.node.type==='NODE_01_NORMAL'&&!c.encounterKind)??reference.routeCards()[0];expect(card).toBeDefined();reference.chooseNode(card.node.lane);await page.locator(`#route-lane-${card.node.lane}`).click();await done(page);
  18 |   if(reference.save.run.pendingCamp){reference.cook('BASIC');await page.locator('[data-action="cook"][data-value="BASIC"]').click();await done(page);}
  19 |   if(reference.save.run.pendingChest){reference.resolveChest('DISARM');await page.locator('[data-action="chest"][data-value="DISARM"]').click();await done(page);}
  20 |  }
  21 |  expect(reference.combat).toBeDefined();let turns=0;
  22 |  while(reference.combat&&turns++<80){const player=reference.combat.nextActor()?.role==='PLAYER';reference.advance(player?{kind:'NORMAL'}:undefined);await page.locator(player?'#zone-console [data-value="NORMAL"]':'[data-action="wait"]').click();await done(page);}
  23 |  expect(reference.combat).toBeUndefined();reference.checkpoint();const won=(await readSave(page))!;expect(won.run.lastSettledCombatSerial).toBe(reference.save.run.lastSettledCombatSerial);expect(won.run.randomState).toBe(reference.save.run.randomState);expect(won.run.collectedCol).toBe(reference.save.run.collectedCol);if(!reference.atTown){await expect(page.locator('[data-battle-result]')).toBeVisible();await page.locator('[data-result-continue="explore"]').click();await done(page);await page.locator('#expedition-return').click();await done(page);}else await expect(page.locator('[data-return-report]')).toBeVisible();const returned=(await readSave(page))!;expect(returned.run.collectedCol).toBe(0);expect(returned.inventory.playerWallet.col).toBe(won.inventory.playerWallet.col+won.run.collectedCol);
  24 |  await open(page);await page.locator('#progression-probe-check').click();await expect(page.locator('#progression-probe-status')).toHaveText('画面の進行と端末保存が一致しました。');await mkdir(evidence,{recursive:true});await page.screenshot({path:`${evidence}/${browserName}-checkpoint-${width}.png`});await page.locator('#progression-probe-reload').click();await page.waitForLoadState('domcontentloaded');await done(page);await open(page);const result=await report(page);expect(await readSave(page)).toEqual(returned);expect(await readSave(page,'necromance-brave')).toBeUndefined();expect(result.currentBuild.dirty).toBe(false);expect(result.records.some((r:any)=>r.kind==='CHECKPOINT'&&r.reason==='BOOT'&&r.persistedMatchesPreviousPage===true&&r.matches===true)).toBe(true);expect(result.records.filter((r:any)=>r.kind==='ACTION_END'&&r.outcome==='ERROR')).toEqual([]);expect(result.records.filter((r:any)=>r.kind==='PAGE_ERROR'||r.kind==='UNHANDLED_REJECTION')).toEqual([]);expect(result.journalFailure).toBeNull();expect(result.droppedRecords).toBe(0);expect(result.records.some((r:any)=>r.kind==='ACTION_END'&&r.after.save?.lastSettledCombatSerial===1)).toBe(true);expect(JSON.stringify(result)).not.toContain(initial.profile.playerName);expect(errors).toEqual([]);await writeFile(`${evidence}/${browserName}-journey-${width}.json`,JSON.stringify(result,null,2)+'\n');
  25 | });
  26 | test('read-only measurement checkpoint preserves stale-tab conflict protection',async({page,context,browserName})=>{
  27 |  test.setTimeout(90000);await start(page);const other=await context.newPage();await other.goto(entry);await done(other);if(!await other.locator('#progression-probe-continue').isVisible())await open(other);await other.locator('#progression-probe-continue').click();await page.locator('#town-depart').click();await done(page);await page.locator('#map-depart').click();await done(page);const latest=await readSave(page);
  28 |  await open(other);await other.locator('#progression-probe-check').click();await expect(other.locator('#progression-probe-status')).toContainText('確認できません');await other.locator('#progression-probe-continue').click();await other.locator('#town-depart').click();await done(other);await other.locator('#map-depart').click();await done(other);await expect(other.locator('[data-save-recovery]')).toBeVisible();expect(await readSave(other)).toEqual(latest);await open(other);const result=await report(other);expect(result.records.some((r:any)=>r.kind==='CHECKPOINT'&&r.matches===false)).toBe(true);expect(result.records.some((r:any)=>r.kind==='STATE'&&r.state.storageIssue==='CONFLICT')).toBe(true);await mkdir(evidence,{recursive:true});await writeFile(`${evidence}/${browserName}-conflict.json`,JSON.stringify(result,null,2)+'\n');await other.close();
  29 | });
  30 | test('ordinary entry has no measurement controls or session',async({page})=>{
  31 |  test.skip(!!process.env.PROGRESSION_BASE_URL,'The package preserves the isolated replay root; ordinary game remains outside it.');await page.goto('/');await done(page);await expect(page.locator('#progression-measurement')).toHaveCount(0);expect(await page.evaluate(()=>sessionStorage.getItem('necromance-progression-device-session-v1'))).toBeNull();expect(await readSave(page,dbName)).toBeUndefined();
  32 | });
  33 |
```
