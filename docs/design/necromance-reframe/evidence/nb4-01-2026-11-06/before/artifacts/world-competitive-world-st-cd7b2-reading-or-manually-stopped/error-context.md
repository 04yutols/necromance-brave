# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: world.spec.ts >> competitive world starts separately, accepts personal quests and pauses while reading or manually stopped
- Location: tests/world.spec.ts:7:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  locator('[data-action="world-open"]')
Expected: visible
Received: hidden
Timeout:  15000ms

Call log:
  - Expect "toBeVisible" locator('[data-action="world-open"]') with timeout 15000ms
  - waiting for locator('[data-action="world-open"]')
    25 × locator resolved to <button data-value="" class="full primary" data-action="world-open">生成した四人で競争世界を始める</button>
       - unexpected value "hidden"

```

```yaml
- banner: NECROMANCE BRAVE 0 Col
- main "冒険画面":
  - text: ネクロマンスブレイブ 冒険者登録
  - heading "冥府へ、名を刻め。" [level=1]: 冥府へ、 名を刻め。
  - paragraph: 冒険者の名前を決めて、三人の仲間と出発します。
  - figure
  - region "冒険者名の設定":
    - text: 冒険者名
    - textbox "冒険者名": ヴルアス
    - paragraph: 候補の名前を使うか、4〜6文字で入力してください。
    - button "名前を再生成"
  - group: 保存ファイルから再開する
  - group: 競争世界について
- status
- contentinfo "冒険の開始":
  - text: 冒険者登録
  - strong: 1 / 2
  - button "この名前で登録する"
```

# Test source

```ts
  1  | import {test,expect,type Page} from '@playwright/test';
  2  | import {createGameSave,createWorldSave,WorldRuntime,type WorldSaveV3,type WorldCommand} from '@necromance/core-runtime';
  3  | 
  4  | async function put(page:Page,name:string,save:unknown){await page.evaluate(async({name,save})=>{await new Promise<void>((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('save');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put(save,'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});},{name,save});}
  5  | async function read(page:Page,name='necromance-brave-world'):Promise<any>{return page.evaluate(async name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),get=tx.objectStore('save').get('current');get.onsuccess=()=>{resolve(get.result);db.close();};get.onerror=()=>reject(get.error);};r.onerror=()=>reject(r.error);}),name);}
  6  | 
  7  | test('competitive world starts separately, accepts personal quests and pauses while reading or manually stopped',async({page})=>{
> 8  |   await page.goto('/');await expect(page.locator('[data-action="world-open"]')).toBeVisible();
     |                                                                                 ^ Error: expect(locator).toBeVisible() failed
  9  |   await put(page,'necromance-brave',createGameSave(44001,undefined,{campaign:true}));await page.reload();
  10 |   await expect(page.locator('[data-action="world-open"]')).toBeVisible();const legacy=await read(page,'necromance-brave');
  11 |   await page.locator('[data-action="world-open"]').click();await expect(page.locator('[data-world-screen]')).toBeVisible();
  12 |   const quest=page.locator('[data-world-quest]').first();await quest.getByRole('button',{name:'パーティーで受注する',exact:true}).click();await expect(quest).toContainText('受注中');
  13 |   await page.locator('[data-action="world-reading"]').click();await expect(page.getByRole('heading',{name:'依頼と冒険の記録',exact:true})).toBeVisible();
  14 |   const clock=await page.locator('[data-world-clock]').textContent();await page.waitForTimeout(1200);await expect(page.locator('[data-world-clock]')).toHaveText(clock!);
  15 |   await page.locator('[data-action="world-reading"]').click();await page.locator('[data-action="world-pause"]').click();
  16 |   const saved=await read(page);await page.waitForTimeout(1200);expect((await read(page)).world.tick).toBe(saved.world.tick);
  17 |   await page.locator('#zone-stage').evaluate(el=>{el.scrollTop=0;});await page.screenshot({path:'test-results/autonomous-world.png'});
  18 |   await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();await page.locator('[data-action="world-pause"]').click();
  19 |   const restored=await read(page);expect(restored.parties.P0000.quests).toEqual(saved.parties.P0000.quests);expect(restored.parties.P0000.inventory).toEqual(saved.parties.P0000.inventory);expect(await read(page,'necromance-brave')).toEqual(legacy);
  20 |   await page.locator('[data-action="world-exit"]').click();await expect(page.locator('[data-action="world-open"]')).toHaveText('競争世界を再開する');
  21 | });
  22 | 
  23 | test('a world combat resumes offline without healing and a manual action runs through the world queue',async({page,context})=>{
  24 |   const runtime=new WorldRuntime(createWorldSave(44002,{worldId:'browser-world',cpuParties:1}));
  25 |   const dispatch=async(command:WorldCommand)=>{const p=runtime.snapshot().parties.P0000;await runtime.dispatch({worldId:runtime.worldId,partyId:'P0000',clientCommandId:`browser/${p.actionSeq}`,expectedRevision:runtime.revision,expectedPartyActionSeq:p.actionSeq,command});};
  26 |   await dispatch({kind:'START_SPOT',spot:1});await runtime.advanceTicks(6);
  27 |   for(let i=0;i<5&&!runtime.getPartyView().runtime.combat;i++){
  28 |     const g=runtime.getPartyView().runtime;
  29 |     if(g.save.run.pendingCamp)await dispatch({kind:'COOK',grade:'BASIC'});
  30 |     else if(g.save.run.pendingChest)await dispatch({kind:'RESOLVE_CHEST',choice:'DISARM'});
  31 |     else await dispatch({kind:'SELECT_NODE',nodeId:g.routeCards()[0].node.id});
  32 |     await runtime.advanceTicks(4);
  33 |   }
  34 |   const initial=runtime.snapshot();expect(initial.parties.P0000.run.combatSnapshot).toBeTruthy();
  35 |   await page.goto('/');await expect(page.locator('[data-action="world-open"]')).toBeVisible();await put(page,'necromance-brave-world',initial);
  36 |   await page.evaluate(()=>sessionStorage.setItem('necromance-world-active','1'));await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();
  37 |   const before=await read(page);expect(before.parties.P0000.run.combatSnapshot).toEqual(initial.parties.P0000.run.combatSnapshot);
  38 |   await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});
  39 |   await context.setOffline(true);await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();
  40 |   expect((await read(page)).parties.P0000.run.combatSnapshot).toEqual(initial.parties.P0000.run.combatSnapshot);
  41 |   await page.getByRole('button',{name:'通常攻撃',exact:true}).click();
  42 |   await expect.poll(async()=>{const save:WorldSaveV3=await read(page);return save.parties.P0000.run.combatSnapshot?.actions??100;}).toBeGreaterThan(initial.parties.P0000.run.combatSnapshot!.actions);
  43 | });
  44 | 
```