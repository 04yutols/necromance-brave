import {test,expect,type Page} from '@playwright/test';
import {createGameSave,createWorldSave,WorldRuntime,type WorldSaveV3,type WorldCommand} from '@necromance/core-runtime';

async function put(page:Page,name:string,save:unknown){await page.evaluate(async({name,save})=>{await new Promise<void>((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('save');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put(save,'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});},{name,save});}
async function read(page:Page,name='necromance-brave-world'):Promise<any>{return page.evaluate(async name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),get=tx.objectStore('save').get('current');get.onsuccess=()=>{resolve(get.result);db.close();};get.onerror=()=>reject(get.error);};r.onerror=()=>reject(r.error);}),name);}

test('competitive world starts separately, accepts personal quests and pauses while reading or manually stopped',async({page})=>{
  // 並行Verifyの負荷下では既定30秒を超えるため延長 (Verify #77で35.0秒タイムアウト)。
  test.setTimeout(90000);
  await page.goto('/');await page.getByText('競争世界について',{exact:true}).click();await expect(page.locator('[data-action="world-open"]')).toBeVisible();
  await put(page,'necromance-brave',createGameSave(44001,undefined,{campaign:true}));await page.reload();
  await expect(page.locator('[data-action="world-open"]')).toBeVisible();const legacy=await read(page,'necromance-brave');
  await page.locator('[data-action="world-open"]').click();await expect(page.locator('[data-world-screen]')).toBeVisible();
  const quest=page.locator('[data-world-quest]').first();await quest.getByRole('button',{name:'パーティーで受注する',exact:true}).click();await expect(quest).toContainText('受注中');
  await page.locator('[data-action="world-reading"]').click();await expect(page.getByRole('heading',{name:'依頼と冒険の記録',exact:true})).toBeVisible();
  const clock=await page.locator('[data-world-clock]').textContent();await page.waitForTimeout(1200);await expect(page.locator('[data-world-clock]')).toHaveText(clock!);
  await page.locator('[data-action="world-reading"]').click();await page.locator('[data-action="world-pause"]').click();
  const saved=await read(page);await page.waitForTimeout(1200);expect((await read(page)).world.tick).toBe(saved.world.tick);
  await page.locator('#zone-stage').evaluate(el=>{el.scrollTop=0;});await page.screenshot({path:test.info().outputPath('autonomous-world.png')});
  await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();await page.locator('[data-action="world-pause"]').click();
  const restored=await read(page);expect(restored.parties.P0000.quests).toEqual(saved.parties.P0000.quests);expect(restored.parties.P0000.inventory).toEqual(saved.parties.P0000.inventory);expect(await read(page,'necromance-brave')).toEqual(legacy);
  await page.locator('[data-action="world-exit"]').click();await expect(page.locator('[data-action="world-open"]')).toHaveText('競争世界を再開する');
});

test('a world combat resumes offline without healing and a manual action runs through the world queue',async({page,context})=>{
  const runtime=new WorldRuntime(createWorldSave(44002,{worldId:'browser-world',cpuParties:1}));
  const dispatch=async(command:WorldCommand)=>{const p=runtime.snapshot().parties.P0000;await runtime.dispatch({worldId:runtime.worldId,partyId:'P0000',clientCommandId:`browser/${p.actionSeq}`,expectedRevision:runtime.revision,expectedPartyActionSeq:p.actionSeq,command});};
  await dispatch({kind:'START_SPOT',spot:1});await runtime.advanceTicks(6);
  for(let i=0;i<5&&!runtime.getPartyView().runtime.combat;i++){
    const g=runtime.getPartyView().runtime;
    if(g.save.run.pendingCamp)await dispatch({kind:'COOK',grade:'BASIC'});
    else if(g.save.run.pendingChest)await dispatch({kind:'RESOLVE_CHEST',choice:'DISARM'});
    else await dispatch({kind:'SELECT_NODE',nodeId:g.routeCards()[0].node.id});
    await runtime.advanceTicks(4);
  }
  const initial=runtime.snapshot();expect(initial.parties.P0000.run.combatSnapshot).toBeTruthy();
  await page.goto('/');await page.getByText('競争世界について',{exact:true}).click();await expect(page.locator('[data-action="world-open"]')).toBeVisible();await put(page,'necromance-brave-world',initial);
  await page.evaluate(()=>sessionStorage.setItem('necromance-world-active','1'));await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();
  const before=await read(page);expect(before.parties.P0000.run.combatSnapshot).toEqual(initial.parties.P0000.run.combatSnapshot);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});
  await context.setOffline(true);await page.reload();await expect(page.locator('[data-world-screen]')).toBeVisible();
  expect((await read(page)).parties.P0000.run.combatSnapshot).toEqual(initial.parties.P0000.run.combatSnapshot);
  await page.getByRole('button',{name:'通常攻撃',exact:true}).click();
  await expect.poll(async()=>{const save:WorldSaveV3=await read(page);return save.parties.P0000.run.combatSnapshot?.actions??100;}).toBeGreaterThan(initial.parties.P0000.run.combatSnapshot!.actions);
});
