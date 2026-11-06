# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: game.spec.ts >> authored floor package reaches town, quests, market, live sub boss rule and offline resume
- Location: tests/game.spec.ts:475:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: '依頼手帳', exact: true })

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - banner [ref=f1e3]:
    - generic [ref=f1e4]: 第1層 / 検証の街
    - generic [ref=f1e5]: 0 Col
  - main "冒険画面" [ref=f1e6]:
    - paragraph [ref=f1e7]: 接続の確認
    - generic [ref=f1e8]:
      - generic [ref=f1e9]:
        - generic [ref=f1e10]:
          - generic [ref=f1e11]: 冒険の備え / 街の施設
          - button "主街へ戻る" [ref=f1e12] [cursor=pointer]
        - heading "保存と同期" [level=1] [ref=f1e16]
        - paragraph [ref=f1e17]: この端末の進行を守り、別の端末へ引き継ぐ。
      - navigation "保存の項目" [ref=f1e18]:
        - link "この端末" [ref=f1e19] [cursor=pointer]:
          - /url: "#save-local"
        - link "クラウド" [ref=f1e20] [cursor=pointer]:
          - /url: "#save-cloud"
      - generic [ref=f1e21]:
        - generic [ref=f1e22]:
          - heading "この端末の保存" [level=2] [ref=f1e23]
          - generic [ref=f1e24]: 冒険の進行
        - paragraph [ref=f1e25]: 探索や戦闘の途中も、この端末の保存から再開できます。ファイルへ退避する内容に認証トークンは含みません。
        - generic [ref=f1e26]:
          - button "この画面の進行を退避" [ref=f1e27] [cursor=pointer]
          - button "最新の端末保存を読み直す" [ref=f1e31] [cursor=pointer]
        - region "端末バックアップ" [ref=f1e35]:
          - heading "端末バックアップ" [level=2] [ref=f1e37]
          - paragraph [ref=f1e38]: 過去の保存版へ戻せます。復元すると、現在の端末保存を保管し、選んだ版の進行へ置き換えます。
          - button "端末バックアップを確認" [ref=f1e39] [cursor=pointer]
        - group [ref=f1e41]:
          - generic "保存ファイル・階層パックの読み込み" [ref=f1e42] [cursor=pointer]
      - generic [ref=f1e43]:
        - heading "クラウド保存" [level=2] [ref=f1e45]
        - status [ref=f1e46]: 同期は未設定です
        - paragraph [ref=f1e47]: 街での成長・装備・資産と、階層主討伐時の進捗を同期します。探索途中の戦闘と未鑑定品は、この端末に残ります。
        - generic [ref=f1e48]:
          - text: 同期サーバー
          - textbox "同期サーバー" [ref=f1e49]:
            - /placeholder: https://save.example.com
            - text: http://127.0.0.1:8787
        - generic [ref=f1e50]:
          - text: 認証トークン
          - textbox "認証トークン" [ref=f1e51]
        - button "接続して同期" [ref=f1e52] [cursor=pointer]
      - generic [ref=f1e54]:
        - button "武具店" [ref=f1e55] [cursor=pointer]
        - button "手帳を開く" [ref=f1e59] [cursor=pointer]
  - status [ref=f1e63]: 第1層のパックを読み込みました
  - contentinfo "主要画面" [ref=f1e64]:
    - button "主街" [ref=f1e65] [cursor=pointer]
    - button "地図" [ref=f1e69] [cursor=pointer]
    - button "探索" [ref=f1e73] [cursor=pointer]
    - button "ソウル" [ref=f1e77] [cursor=pointer]
    - button "手帳" [ref=f1e81] [cursor=pointer]
```

# Test source

```ts
  379 | });
  380 | 
  381 | test('modern opening resistance and its chain counter remain visible after restoring a battle',async({page})=>{
  382 |  const game=new GameRuntime(createGameSave(99006));
  383 |  game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));
  384 |  game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
  385 |  await installEconomySave(page,game.save);
  386 |  await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
  387 |  await page.reload();
  388 |  await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
  389 | });
  390 | 
  391 | test('authored enemy initiative is announced and player input stays disabled across reload',async({page})=>{
  392 |  const game=new GameRuntime(createGameSave(99009));
  393 |  const definition=CardinalReachableCombatRules.apply(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],true,{damageBps:10000,waitBps:10000,openingPartyWaitCounts:1});
  394 |  game.combat=new CombatSession(game.party,definition,2,new SeededPRNG(42));game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
  395 |  await installEconomySave(page,game.save);await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
  396 |  await page.reload();await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
  397 | });
  398 | 
  399 | test('new registrations use long campaign quests and the quest book retains reports after reload',async({page})=>{
  400 |  await page.goto('/');await page.getByRole('button',{name:'この名前で登録する'}).click();await page.getByRole('button',{name:'この三人と出発する'}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(12);
  401 |  const created=await readEconomySave(page);expect(created.profile.campaignRulesetVersion).toBe('1.0.0');
  402 |  const save=createGameSave(99101,undefined,{campaign:true});save.floors[0].spotExplorePct[1]=80;save.floors[0].counters.QUEST_NORMAL_WINS=60;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();
  403 |  const quest=page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');await quest.getByRole('button',{name:'街で報告する',exact:true}).click();await expect(quest.getByText('報告後の記録',{exact:true})).toBeVisible();await expect(quest.getByRole('button',{name:'報告済み',exact:true})).toBeDisabled();
  404 |  await page.reload();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(quest).toContainText('報告済み');const stored=await readEconomySave(page);expect(stored.floors[0].questClaims).toEqual(['Q_F001_SUPPLY_1']);
  405 | });
  406 | 
  407 | test('party quest acceptance is required and persists independently from reporting', async ({ page }) => {
  408 |   const save = createGameSave(42110, undefined, { partyQuests: 'STANDARD' });
  409 |   save.floors[0].spotExplorePct[1] = 80;
  410 |   save.floors[0].counters.QUEST_NORMAL_WINS = 100;
  411 |   await installEconomySave(page, save);
  412 |   await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  413 |   const quest = page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');
  414 |   await expect(quest).toContainText('未受注');
  415 |   await quest.getByRole('button', { name: '受注する', exact: true }).click();
  416 |   await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
  417 |   await expect(quest).toContainText('進行中');
  418 |   await page.reload();
  419 |   await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  420 |   await expect(quest).toContainText('進行中');
  421 |   await quest.getByRole('button', { name: '街で報告する', exact: true }).click();
  422 |   await expect(quest).toContainText('報告済み');
  423 |   const restored = await readEconomySave(page);
  424 |   expect(restored.profile.partyQuests!.instances.Q_F001_SUPPLY_1.status).toBe('CLAIMED');
  425 | });
  426 | test('legacy campaigns opt in explicitly and unexplored campaign preparations keep the boss button disabled',async({page})=>{
  427 |  const save=createGameSave(99102);save.floors[0].milestoneFlags=256;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await page.getByRole('button',{name:'長編依頼に参加する',exact:true}).click();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'階層主の大扉',exact:true})).toBeDisabled();await expect(page.getByText('決戦準備の依頼が残っています。街の依頼手帳で進捗を確かめよう。',{exact:true})).toBeVisible();
  428 | });
  429 | test('cleared campaigns revisit earlier quest books and keep bosses defeated through reload',async({page})=>{
  430 |  const save=createGameSave(99103,undefined,{campaign:true});save.profile.highestFloorReached=100;save.profile.currentActiveFloor=100;for(const f of save.floors){f.bossRoomState=2;f.milestoneFlags=256;}await installEconomySave(page,save);
  431 |  await expect(page.getByRole('heading',{name:'第100層攻略記録',exact:true})).toBeVisible();await page.getByRole('combobox',{name:'到達済み階層',exact:true}).selectOption('5');await page.getByRole('button',{name:'この階層の街へ',exact:true}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(16);await expect(page.getByRole('heading',{name:'第5層の依頼手帳',exact:true})).toBeVisible();
  432 |  await page.reload();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'守護者討伐済',exact:true})).toBeDisabled();expect((await readEconomySave(page)).floors[4].bossRoomState).toBe(2);
  433 | });
  434 | test('counter support and the manual recovery window allow a saved three-stage player chain',async({page})=>{
  435 |  const game=new GameRuntime(createGameSave(99204));game.save.run.activeSpotId='SPOT_06_LABYRINTH';game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));await game.persist();await installEconomySave(page,game.save);
  436 |  await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'防御',exact:true})).toBeEnabled();await openBattleTab(page,'作戦');await page.getByRole('button',{name:'反撃支援を頼む',exact:true}).click();await openBattleTab(page,'スキル');await page.locator('[data-action="skill"][data-value="SK_SW1_01"]').click();await expect(page.getByRole('button',{name:'交代',exact:true})).toBeEnabled();await page.getByRole('button',{name:'交代',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();
  437 |  const stored=await readEconomySave(page);expect(stored.run.combatSnapshot?.telemetry.tripleChains).toBe(1);expect(stored.profile.counterSupport).toBe(true);expect(stored.profile.flawlessLateWins).toBeUndefined();await page.reload();await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'反撃支援をやめる',exact:true})).toBeVisible();await page.getByRole('button',{name:'反撃支援をやめる',exact:true}).click();expect((await readEconomySave(page)).profile.counterSupport).toBeUndefined();
  438 | });
  439 | 
  440 | async function localArchives(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any[]>(resolve=>{const s=db.transaction('save').objectStore('save'),keys=s.getAllKeys(),values=s.getAll();values.onsuccess=()=>resolve(values.result.filter((_,i)=>String(keys.result[i]).startsWith('archive:')));});}finally{db.close();}});}
  441 | test('corrupt current data opens recovery, retains the original and restores a backup without healing',async({page})=>{
  442 |  const save=createGameSave(81401);save.inventory.playerWallet.col=10000;save.inventory.player.hp=7;await installEconomySave(page,save);await page.getByRole('button',{name:'武具店',exact:true}).click();await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();
  443 |  await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=-1;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});
  444 |  await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'この名前で登録する',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(-1);await page.getByRole('button',{name:'保存版0を復元',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(10000);expect((await readEconomySave(page)).inventory.player.hp).toBe(7);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(-1);
  445 | });
  446 | test('JSON import and export preserve local progress and reject invalid files without replacing it',async({page})=>{
  447 |  await page.goto('/');const save=createGameSave(81402);save.inventory.playerWallet.col=321;save.inventory.player.hp=23;await page.locator('#local-save-file').setInputFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});await expect(page.getByRole('button',{name:'保存同期',exact:true})).toBeVisible();await page.getByRole('button',{name:'保存同期',exact:true}).click();
  448 |  const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'この画面の進行を退避',exact:true}).click();const download=await downloadPromise,stream=await download.createReadStream();if(!stream)throw new Error('Missing backup download');const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));const exported=JSON.parse(Buffer.concat(chunks).toString());expect(exported.inventory.playerWallet.col).toBe(321);expect(exported.inventory.player.hp).toBe(23);expect(exported.cloud).toBeUndefined();
  449 |  await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click(); const invalid=structuredClone(save);invalid.inventory.playerWallet.col=-99;await page.locator('#local-save-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(321);
  450 | });
  451 | test('two real tabs reject stale writes and adopt the latest world only after an explicit reload',async({page,context})=>{
  452 |  const save=createGameSave(81403);save.profile.unallocatedStatPoints=2;await installEconomySave(page,save);const other=await context.newPage();await other.goto('/');await expect(other.getByRole('button',{name:/^VIT \d+ \+$/})).toBeVisible();await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await other.getByRole('button',{name:/^VIT \d+ \+$/}).click();await expect(other.getByRole('heading',{name:'別のタブで進行が更新されました',exact:true})).toBeVisible();const current=await readEconomySave(page);expect(current.inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);expect(current.inventory.player.baseStats!.VIT).toBe(save.inventory.player.stats.VIT);await expect(other.getByRole('button',{name:'地図',exact:true})).toBeDisabled();await other.getByRole('button',{name:'最新の端末保存を読み直す',exact:true}).click();await expect(other.getByRole('button',{name:new RegExp(`^STR ${current.inventory.player.baseStats!.STR} \\+$`)})).toBeVisible();await other.close();
  453 | });
  454 | test('a valid old-client write can be adopted explicitly while archiving the inconsistent original',async({page})=>{
  455 |  const save=createGameSave(81404);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=777;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await page.getByRole('button',{name:'原本を検証して採用',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(777);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(777);
  456 | });
  457 | test('quota failure rolls back the IDB transaction, retains unsaved progress and permits retry',async({page})=>{
  458 |  const save=createGameSave(81405);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;(window as any).__localPut=original;IDBObjectStore.prototype.put=function(value:any,key?:IDBValidKey){if(key==='local-meta')throw new DOMException('quota','QuotaExceededError');return original.call(this,value,key);};});await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('alert')).toContainText('端末保存に失敗しました');expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(1);await page.evaluate(()=>{IDBObjectStore.prototype.put=(window as any).__localPut;});await page.getByRole('button',{name:'地図から探索へ',exact:true}).click();await expect(page.getByRole('alert')).toHaveCount(0);expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(0);expect((await readEconomySave(page)).inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);
  459 | });
  460 | 
  461 | test('keyboard focus, expanded text and reduced motion keep mobile controls usable',async({page})=>{
  462 |  await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:320,height:568});await page.goto('/');
  463 |  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute('content',/user-scalable=no|maximum-scale=1/);
  464 |  await page.locator('[data-action="reroll-player"]').focus();await page.keyboard.press('Enter');await expect(page.locator('[data-action="reroll-player"]')).toBeFocused();
  465 |  await page.getByRole('button',{name:'この名前で登録する',exact:true}).click();await page.getByRole('button',{name:'この三人と出発する',exact:true}).click();
  466 |  await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.getByRole('button',{name:'地図',exact:true}).click();
  467 |  await expect(page.getByRole('main')).toBeFocused();await expect(page.locator('#zone-console')).toHaveAttribute('data-layout','map');
  468 |  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  469 |  await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'剣技手帳',exact:true}).click();await expect(page.locator('#skillbook-weapon')).toBeVisible();
  470 |  await page.locator('#skillbook-weapon').focus();await page.locator('#skillbook-weapon').selectOption('KATANA');await expect(page.locator('#skillbook-weapon')).toBeFocused();
  471 |  expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:'test-results/mobile-expanded.png'});
  472 |  await page.evaluate(()=>{const el=document.createElement('button');el.className='pulse';el.id='motion-probe';document.body.append(el);});expect(await page.locator('#motion-probe').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  473 | });
  474 | 
  475 | test('authored floor package reaches town, quests, market, live sub boss rule and offline resume',async({page,context})=>{
  476 |  const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine');
  477 |  const m=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters,intent={floor:1,masterSeed:42,storyThemeTitle:'接続の確認',spotNames:['検証の街','検証の外縁','検証の前線','検証の封印機構','検証の祠','検証の迷宮'],selectedSkeletons:{fieldMobs:[m[0].skeleton,m[1].skeleton],subDungeonMob:m[2].skeleton,labyrinthMob:m[3].skeleton,eliteA:'SKEL_WOLF',eliteB:m[5].skeleton,subBoss:m[6].skeleton,floorBoss:m[7].skeleton},subDungeonCombatRule:'RULE_C_VIP_RESCUE' as const,bossPhase2Concept:'守護者は次の構えへ移る'},pack=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42,intent);
  478 |  await installEconomySave(page,createGameSave(123,undefined,{campaign:true}));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'floor.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await expect(page.locator('#status-message')).not.toHaveText('');await expect(page.locator('#hdr-floor')).toContainText('検証の街');
> 479 |  await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.getByRole('main')).toContainText('検証の封印機構');await page.getByRole('button',{name:'武具店',exact:true}).click();await expect(page.getByRole('main')).toContainText(pack.economy.recipes[0].name);
      |                                                          ^ Error: locator.click: Test timeout of 30000ms exceeded.
  480 |  const saved=await readEconomySave(page),g=new GameRuntime(saved);g.state.milestoneFlags=1;g.startSpot(SPOTS[3]);g.save.run.currentDepth=10;await g.persist();await installEconomySave(page,g.save);await page.locator('[data-action="node"]').first().click();await expect(page.getByRole('main')).toContainText('護衛対象のHP');const before=await readEconomySave(page);expect(before.run.combatSnapshot.ruleState.rule).toBe('RULE_C_VIP_RESCUE');
  481 |  await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await expect(page.getByRole('main')).toContainText('護衛対象のHP');expect(await readEconomySave(page)).toEqual(before);
  482 | });
  483 | 
  484 | test('the real package file input rejects altered numeric data and keeps the durable save',async({page})=>{
  485 |  const {CardinalFloorPackage:Pack,TIER1_STORIES}=await import('@necromance/cardinal-engine');await installEconomySave(page,createGameSave(81309));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const before=await readEconomySave(page),bad=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42);bad.ecosystem.monsters[7].hp++;
  486 |  await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await expect(page.locator('#status-message')).toContainText('canonical definitions');expect(await readEconomySave(page)).toEqual(before);await expect(page.locator('#hdr-floor')).toContainText('自由都市はじまりの街');
  487 | });
  488 | 
  489 | test('authored inscriptions, companion dialogue and selected item lore are readable and survive offline reload',async({page,context})=>{
  490 |  const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine'),n=structuredClone(TIER1_STORIES[0]);n.monoliths=['検証用の碑文。{player_name}は古い道筋を写した。'];n.allyDialogue.DPS='{ally_dps}「検証用の会話だ。{ally_dps_weapon}は自分で整えてきた」';
  491 |  const g=new GameRuntime(createGameSave(81331,undefined,{campaign:true}));g.installFloorPackage(Pack.bakeFloorPackage(1,n,42));g.startSpot(SPOTS[1]);const node=CardinalDungeonDAGGenerator.generate(1,SPOTS[1],g.save.profile.masterSeed,true).flat().find(n=>n.type==='NODE_08_MONOLITH')!;g.save.run.currentDepth=node.depth;await g.persist();await installEconomySave(page,g.save);
  492 |  await page.locator('[data-action="node"][data-value="'+node.lane+'"]').click();await expect(page.locator('#status-message')).toContainText('検証用の碑文');await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.locator('[data-story-kind="MONOLITH"]')).toContainText(g.save.profile.playerName);
  493 |  await page.getByRole('button',{name:'探索',exact:true}).click();await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();await page.getByRole('button',{name:'主街',exact:true}).click();await page.locator('[data-action="talk"][data-value="DPS"]').click();await expect(page.locator('#status-message')).toContainText('検証用の会話');await page.locator('[data-action="talk"][data-value="DPS"]').click();
  494 |  const before=await readEconomySave(page);await page.getByRole('button',{name:'鍛冶',exact:true}).click();await page.getByRole('button',{name:'武具の記録を読む',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);const after=await readEconomySave(page);expect(after.run.randomState).toBe(before.run.randomState);expect(after.inventory).toEqual(before.inventory);expect(after.profile.narrative.entries.filter((e:any)=>e.kind==='DIALOGUE')).toHaveLength(3);
  495 |  await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);await expect(page.getByRole('heading',{name:'四人の足跡',exact:true})).toBeVisible();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await page.screenshot({path:'test-results/narrative-handbook.png'});
  496 |  await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);expect((await readEconomySave(page)).profile.narrative).toEqual(after.profile.narrative);
  497 | });
  498 | 
  499 | test('headless independent unique awards appear once in the real journal with all four owners',async({page})=>{
  500 |  const {CardinalLootResolver}=await import('@necromance/core-runtime');const g=new GameRuntime(createGameSave(81332));g.startSpot('SPOT_02_FIELD');(g as any).encounter(g.ecosystem.monsters[0]);g.combat!.enemy.hp=0;const roll=CardinalLootResolver.resolveEnemyDrop;CardinalLootResolver.resolveEnemyDrop=()=>[true,true,true,true];try{g.advance();}finally{CardinalLootResolver.resolveEnemyDrop=roll;}await g.persist();await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);for(const a of g.party)await expect(page.locator('[data-story-kind="GAZETTE"]').filter({hasText:a.name})).toHaveCount(1);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);
  501 | });
  502 | 
  503 | test('a long story archive renders bounded pages and retrieves every older record without changing it',async({page})=>{
  504 |  const g=new GameRuntime(createGameSave(81333));for(let i=0;i<53;i++)g.narrative.monolith('ARCHIVE_'+i);const ids=g.narrative.entries.map(e=>e.id);for(let i=0;i<23;i++){const w=structuredClone(g.save.inventory.playerEquippedWeapon);w.id='ARCHIVE_WEAPON_'+i;g.save.inventory.playerWeaponArsenal.push(w);g.narrative.weaponLore(w.id);}await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(20);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[52]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[32]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(13);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[12]);await expect(page.getByRole('button',{name:'古い物語',exact:true})).toBeDisabled();expect((await readEconomySave(page)).profile.narrative.entries.map((e:any)=>e.id)).toEqual(ids);await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(20);await page.getByRole('button',{name:'古い武具',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(3);await expect(page.getByRole('button',{name:'古い武具',exact:true})).toBeDisabled();expect(Object.keys((await readEconomySave(page)).profile.narrative.weaponLore)).toHaveLength(23);
  505 | });
  506 | 
```