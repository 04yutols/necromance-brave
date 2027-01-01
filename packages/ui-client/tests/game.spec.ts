import { test, expect, type Page } from '@playwright/test';
import { createGameSave, GameRuntime, CombatSession, createActor } from '@necromance/core-runtime';
import { CardinalReachableCombatRules, CardinalEncounterRules, CardinalMonsterAndSoulGenerator, CardinalTownEconomyGenerator, CardinalUniqueSkillSynthesizer, CardinalDungeonDAGGenerator, CardinalProgressionRules, CardinalEconomyRules, CardinalTelemetrySynthesizer, SeededPRNG } from '@necromance/cardinal-engine';

// Domain flow checks use reduced motion; live-battle.spec.ts verifies full playback.
test.use({reducedMotion:'reduce'});

async function openBattleTab(page:Page,label:'スキル'|'道具'|'作戦'|'記録'){
 const key={スキル:'skills',道具:'items',作戦:'tactics',記録:'log'}[label],tab=page.getByRole('tab',{name:label,exact:true});if(await tab.isVisible())await tab.click();else{const opener=page.locator(`[data-battle-open="${key}"]`);if(await opener.count())await opener.click();else{await page.getByRole('button',{name:'作戦を開く',exact:true}).click();await tab.click();}}await expect(page.getByRole('dialog')).toBeVisible();
}

async function finishCombat(page: Page) {
  for (let turn = 0; turn < 100; turn++) {
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    const chest = page.getByRole('button', { name: '罠解除を試みる', exact: true });
    if (await chest.count()) { await chest.click(); continue; }
    const cook = page.locator('[data-action="cook"][data-value="BASIC"]');
    if (await cook.count()) { await cook.click(); continue; }
    const normal = page.locator('[data-action="act"][data-value="NORMAL"]');
    if (!await normal.count()) return;
    const parry = page.locator('[data-action="act"][data-value="PARRY"]');
    if (await parry.isEnabled()) await parry.click();
    else if (await normal.isEnabled()) await normal.click();
    else await page.locator('[data-action="wait"]').click();
  }
  throw new Error('Combat did not finish');
}

test('registration, scout, exploration, combat, return and IndexedDB reload', async ({ page }) => {
  // Stateful end-to-end flow (registration -> combat -> two reloads) that
  // cannot be split without losing the reload-continuity check. It measured
  // 16.4s on Verify #403 but crossed the default 30s budget on the slow
  // Verify #411 runner; give it the same 90s budget sibling flow tests use.
  test.setTimeout(90_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.getByRole('button', { name: 'この名前で登録する' }).click();
  await expect(page.getByRole('heading', { name: '道を拓く、四人。' })).toBeVisible();
  await page.getByRole('button', { name: 'この三人と出発する' }).click();
  await page.getByRole('button', { name: '地図', exact: true }).click();
  await page.locator('[data-action="spot"][data-value="1"]').click();
  await expect(page.locator('.route-card')).toHaveCount(3);
  // Choose a route, then exercise actual player inputs until that battle resolves.
  await page.locator('.route-card').first().click();
  await finishCombat(page);
  await page.reload();
  const back = page.getByRole('button', { name: '街へ帰還する', exact: true });
  if (await back.count()) await back.click();
  else {
    await finishCombat(page);
    if (await back.count()) await back.click();
  }
  await page.getByRole('button', { name: 'ソウル', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ソウルラボ' })).toBeVisible();
  await page.getByRole('button', { name: '手帳', exact: true }).click();
  await expect(page.getByRole('heading', { name: '四人の足跡' })).toBeVisible();
  await page.reload(); await expect(page.getByRole('heading', { name: '自由都市はじまりの街' })).toBeVisible();
  expect(errors).toEqual([]);
});
test('mobile fixed zones fit short and tall viewports and preserve 6/80/14 ratios', async ({ page }) => {
  await page.goto('/');
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    const dims = await page.evaluate(() => {
      const app = document.querySelector('#app-viewport')!.getBoundingClientRect();
      return { bodyWidth: document.body.scrollWidth, viewportWidth: innerWidth, appHeight: app.height, innerHeight, header: document.querySelector('#zone-header')!.getBoundingClientRect().height, stage: document.querySelector('#zone-stage')!.getBoundingClientRect().height, console: document.querySelector('#zone-console')!.getBoundingClientRect().height };
    });
    expect(dims.bodyWidth).toBeLessThanOrEqual(dims.viewportWidth);
    expect(dims.appHeight).toBe(dims.innerHeight);
    expect(dims.header / dims.appHeight).toBeCloseTo(0.06, 2);
    expect(dims.stage / dims.appHeight).toBeCloseTo(0.8, 2);
    expect(dims.console / dims.appHeight).toBeCloseTo(0.14, 2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('registration-mobile.png'), fullPage: true });
});
test('primary battle commands stay reachable while scrolling a short mobile stage',async({page})=>{
 const g=new GameRuntime(createGameSave(76544));g.save.run.activeSpotId='SPOT_02_FIELD';
 g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(76544));
 g.combat.party.forEach((a,i)=>{a.waitCount=i*30;});g.combat.enemy.waitCount=200;await g.persist();
 await page.setViewportSize({width:320,height:568});await installEconomySave(page,g.save);
 const commands=page.locator('#zone-console');await expect(commands).toHaveAttribute('data-layout','combat');
 await expect(page.locator('[data-action="act"][data-value="NORMAL"]')).toHaveCount(1);
 for(const bottom of [false,true]){
  await page.locator('#zone-stage').evaluate((el,bottom)=>{el.scrollTop=bottom?el.scrollHeight:0;},bottom);
  for(const command of ['[data-value="NORMAL"]','[data-value="PARRY"]','[data-action="switch"]'])await expect(commands.locator(command)).toBeInViewport({ratio:1});
 }
 const before=(await readEconomySave(page)).run.combatSnapshot!.actions;
 await commands.locator('[data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 expect((await readEconomySave(page)).run.combatSnapshot!.actions).toBeGreaterThan(before);
});

test('soul lab displays real effects and socket, rank and extraction survive IndexedDB reload without stacking', async ({ page }) => {
  const save = createGameSave(33);
  const soul = structuredClone(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(6, 42).souls[7]);
  save.inventory.playerSoulInventory.push(soul); save.inventory.playerWallet.col = 1e6; save.inventory.playerWallet.soulDust = 2000;
  await page.goto('/');
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    await new Promise<void>((resolve, reject) => { const t = db.transaction('save', 'readwrite'); t.objectStore('save').put(save, 'current'); t.objectStore('save').delete('local-meta'); t.objectStore('save').delete('local-backups'); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); }); db.close();
  }, save);
  const read = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); });
    try { return await new Promise<any>(resolve => { const r = db.transaction('save').objectStore('save').get('current'); r.onsuccess = () => resolve(r.result); }); } finally { db.close(); }
  });
  await page.reload(); await page.getByRole('button', { name: 'ソウル', exact: true }).click();
  await expect(page.getByText('敏捷 +15 / スイッチ威力 +18%', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '憑依', exact: true }).click();
  await page.locator('.lab-slots summary').click();await expect(page.getByRole('button', { name: '抽出', exact: true })).toBeEnabled();
  expect((await read()).inventory.player.stats.AGI).toBe(23);
  await page.locator('[data-lab-mode="fusion"]').click();await page.getByRole('button', { name: '限界突破', exact: true }).click();
  await expect(page.getByText('敏捷 +18 / スイッチ威力 +22.5%', { exact: false })).toBeVisible();
  expect((await read()).inventory.player.stats.AGI).toBe(26);
  await page.reload(); expect((await read()).inventory.player.stats.AGI).toBe(26);
  await page.getByRole('button', { name: 'ソウル', exact: true }).click();
  await page.locator('.lab-slots summary').click();await page.getByRole('button', { name: '抽出', exact: true }).click();
  await expect(page.getByRole('button', { name: '憑依', exact: true })).toBeEnabled();
  const final = await read(); expect(final.inventory.player.stats.AGI).toBe(8); expect(final.inventory.player.baseStats.AGI).toBe(8); expect(final.inventory.player.soulBurst).toBeUndefined();
});
test('earned XP and its floor cap are visible and survive IndexedDB reload', async ({ page }) => {
  const save = createGameSave(304); save.inventory.player.experience = 75;
  await page.goto('/');
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); });
    await new Promise<void>((resolve, reject) => { const t = db.transaction('save', 'readwrite'); t.objectStore('save').put(save, 'current'); t.objectStore('save').delete('local-meta'); t.objectStore('save').delete('local-backups'); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); }); db.close();
  }, save);
  await page.reload(); await expect(page.locator('.experience')).toHaveText('XP 75 / 100 ・ Lv上限 8');
  await page.reload(); await expect(page.locator('.experience')).toHaveText('XP 75 / 100 ・ Lv上限 8');
});
for (const { floor, effect } of [{ floor: 31, effect: '暗闇' }, { floor: 11, effect: '凍結' }]) test(`chest choice and ${effect} survive reload without duplicate loot or a frozen UI`, async ({ page }) => {
  // Seed search plus four IndexedDB reloads is inherently long; under parallel CI load it
  // exceeded the default 30s test timeout while passing locally. slow() triples the budget
  // for this test only, without weakening assertions or hiding it behind fixme.
  test.slow();
  let fixture: { save: ReturnType<typeof createGameSave>; nextLane: number } | undefined;
  for (let seed = 0; seed < 200; seed++) {
    const rows = CardinalDungeonDAGGenerator.generate(floor, 'SPOT_02_FIELD', seed);
    const chest = rows[0].find(n => n.type === 'NODE_03_TRAP_CHEST'), normal = rows[1].find(n => n.type === 'NODE_01_NORMAL');
    if (!chest || !normal) continue;
    const save = createGameSave(402); save.profile.masterSeed = seed; save.profile.currentActiveFloor = floor;save.profile.highestFloorReached=floor;
    const level = floor * 10;
    save.inventory.player = createActor('PLAYER', 'PLAYER', level, CardinalProgressionRules.expectedStats('PLAYER', level), save.inventory.playerEquippedWeapon.atk);
    save.profile.playerLevel = level; save.profile.playerBaseStats = { ...save.inventory.player.stats };
    for (const ally of save.inventory.allies) { const role = ally.actor.role as 'DPS' | 'TANK' | 'HEAL'; ally.actor = createActor(role, role, level, CardinalProgressionRules.expectedStats(role, level), ally.equippedWeapon.atk); }
    const g = new GameRuntime(save); g.startSpot('SPOT_02_FIELD'); g.chooseNode(chest.lane);
    if (new SeededPRNG(g.random.getState()).nextFloat() < 0.3) continue;
    await g.persist(); fixture = { save: g.save, nextLane: normal.lane }; break;
  }
  expect(fixture).toBeDefined();
  await page.goto('/');
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error('IndexedDB open blocked')); });
    await new Promise<void>((resolve, reject) => { const t = db.transaction('save', 'readwrite'); t.objectStore('save').put(save, 'current'); t.objectStore('save').delete('local-meta'); t.objectStore('save').delete('local-backups'); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); }); db.close();
  }, fixture!.save);
  const read = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error('IndexedDB open blocked')); });
    try { return await new Promise<any>((resolve, reject) => { const r = db.transaction('save').objectStore('save').get('current'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); } finally { db.close(); }
  });
  await page.reload(); await expect(page.getByRole('heading', { name: '封印された宝箱', exact: true })).toBeVisible();
  expect((await read()).run.unappraisedLoot).toHaveLength(0);
  await page.reload(); await expect(page.getByRole('button', { name: '罠解除を試みる', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'そのまま開ける', exact: true }).click();
  await expect(page.locator('.trap-warning')).toHaveText(`次の戦闘：${effect} / 開幕30カウント`);
  expect((await read()).run.unappraisedLoot).toHaveLength(1);
  await page.reload(); await expect(page.locator('.trap-warning')).toHaveText(`次の戦闘：${effect} / 開幕30カウント`);
  await page.locator(`.route-card[data-value="${fixture!.nextLane}"]`).click();
  await expect(page.locator('.actor-card').first()).toContainText(`${effect} 30c`);
  await page.reload(); await expect(page.locator('.actor-card').first()).toContainText(`${effect} 30c`);
  const after = await read(); expect(after.run.pendingTrapEffects).toBeUndefined(); expect(after.run.unappraisedLoot).toHaveLength(1); expect(after.inventory.player.trapConditions.remaining).toBe(30);
  if (effect === '凍結') {
    await expect(page.getByRole('button', { name: '次の行動へ', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: '次の行動へ', exact: true }).click();
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    expect((await read()).run.combatSnapshot.count).toBeGreaterThan(0);
  }
});

test('saved counter window accepts out-of-turn parry during BREAK resistance and survives reload', async ({ page }) => {
  test.slow();
  const game = new GameRuntime(createGameSave(10));
  const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters[7];
  const session = new CombatSession(game.party, boss, 2, new SeededPRNG(10));
  game.combat = session; game.save.run.activeSpotId = 'SPOT_06_LABYRINTH';
  game.party.forEach(a => a.waitCount = 50);
  session.enemy.charging = session.enemy.definition.behaviorNodes.find(n => n.isTelegraphedSkill)!;
  session.enemy.waitCount = 5; session.enemy.breakRecoveryRemaining = 15;
  game.party[0].sp = 50;
  const hp = game.party[0].hp;
  await game.persist();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('necromance-brave', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('save', 'readwrite');
      transaction.objectStore('save').put(save, 'current');
      transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, game.save);
  await page.reload();
  await expect(page.getByText('崩し耐性 15カウント', { exact: true })).toBeVisible();
  await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'そのまま進む', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '受け流し', exact: true }).click();
  await expect(page.getByText('崩し耐性 10カウント', { exact: true })).toBeVisible();
  const player = page.locator('[data-battle-actor="PLAYER"]');
  await expect(player).toContainText(`HP ${hp} / ${hp} ・ SP 75`);
  await openBattleTab(page,'記録');await expect(page.getByRole('log')).toContainText('受け流しに成功');
  await expect(page.locator('[data-value="NORMAL"]')).toBeEnabled();
  await page.reload();
  await expect(page.getByText('崩し耐性 10カウント', { exact: true })).toBeVisible();
  await expect(player).toContainText(`HP ${hp} / ${hp} ・ SP 75`);
});

test('production app reopens offline from its service worker cache', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })); });
  await context.setOffline(true);
  await page.goto('/?resume=1');
  await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.getByRole('button', { name: 'この名前で登録する' }).click();
  await expect(page.getByRole('heading', { name: '道を拓く、四人。' })).toBeVisible();
});

async function installEconomySave(page: Page, save: ReturnType<typeof createGameSave>) {
  await page.goto('/');
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); });
    try { await new Promise<void>((resolve, reject) => { const t = db.transaction('save', 'readwrite'); t.objectStore('save').put(save, 'current'); t.objectStore('save').delete('local-meta'); t.objectStore('save').delete('local-backups'); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); }); } finally { db.close(); }
  }, save);
  await page.reload();
}
async function readEconomySave(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('necromance-brave', 1); r.onsuccess = () => resolve(r.result); });
    try { return await new Promise<ReturnType<typeof createGameSave>>(resolve => { const r = db.transaction('save').objectStore('save').get('current'); r.onsuccess = () => resolve(r.result); }); } finally { db.close(); }
  });
}
test('paid intel, potion purchase and recovery settle once and persist their prices through the real town UI', async ({ page }) => {
  const save = createGameSave(520); save.inventory.playerWallet.col = 10000;
  const item = { ...structuredClone(save.inventory.playerEquippedWeapon), id: 'recovered_browser' };
  save.inventory.recoveryParcels = [{ id: 'browser_parcel', floor: 1, items: [item] }];
  await installEconomySave(page, save); await page.getByRole('button', { name: '情報屋', exact: true }).click();
  const recon = page.locator('[data-action="buy-intel"][data-value="RECON"]'); await recon.click(); await expect(recon).toBeDisabled();
  await page.getByRole('button', { name: '回収を依頼', exact: true }).click(); await expect(page.getByRole('button', { name: '回収を依頼', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '武具店', exact: true }).click(); await page.getByRole('button', { name: '回復薬を購入', exact: true }).click();
  await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
  const loaded = await readEconomySave(page); expect(loaded.inventory.playerWallet.col).toBe(10000 - CardinalEconomyRules.intel(1, 'RECON').col - CardinalEconomyRules.recovery(1, 1) - CardinalEconomyRules.col(1, .15));
  expect(loaded.inventory.playerWeaponArsenal.map(w => w.id)).toEqual([item.id]); expect(loaded.inventory.recoveryParcels).toEqual([]); expect(loaded.floors[0].purchasedIntelFlags).toBe(4);
  await page.reload(); await page.getByRole('button', { name: '情報屋', exact: true }).click(); await expect(page.locator('[data-action="buy-intel"][data-value="RECON"]')).toBeDisabled();
});
test('camp meal choice resumes after reload, consumes exact ingredients, replaces the route and clears on return', async ({ page }) => {
  let game: GameRuntime | undefined;
  for (let seed = 0; seed < 500; seed++) {
    const node = CardinalDungeonDAGGenerator.generate(1, 'SPOT_02_FIELD', seed)[0].find(n => n.type === 'NODE_05_SAFE_CAMP'); if (!node) continue;
    const save = createGameSave(521); save.profile.masterSeed = seed; game = new GameRuntime(save); game.startSpot('SPOT_02_FIELD'); game.chooseNode(node.lane); break;
  }
  if (!game) throw new Error('No camp fixture'); game.save.inventory.playerIngredients = { meat: 2, herb: 1, rabbit: 0 }; game.party.forEach(a => a.hp = 1); await game.persist();
  await installEconomySave(page, game.save); await expect(page.getByRole('heading', { name: '火を囲み、次の道へ' })).toBeVisible(); await expect(page.locator('[data-action="cook"][data-value="PREMIUM"]')).toBeDisabled();
  await page.reload(); await page.locator('[data-action="cook"][data-value="MID"]').click(); await expect(page.locator('.route-card')).toHaveCount(3);
  const cooked = await readEconomySave(page); expect(cooked.run.pendingCamp).toBeUndefined(); expect(cooked.run.activeCampMealBuff).toBe('MID'); expect(cooked.inventory.playerIngredients!.meat).toBe(0); expect(cooked.inventory.player.hp).toBeGreaterThan(1);
  await page.reload(); expect((await readEconomySave(page)).inventory.player.hp).toBe(cooked.inventory.player.hp);
  await page.getByRole('button', { name: '街へ帰還する', exact: true }).click(); await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false'); expect((await readEconomySave(page)).run.activeCampMealBuff).toBeUndefined();
});
test('ordinary soul fusion charges Col and an unmounted duplicate through the soul lab and survives reload', async ({ page }) => {
  const save = createGameSave(522), source = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).souls[0]; save.inventory.playerWallet.col = 10000;
  save.inventory.playerSoulInventory = ['target_browser', 'donor_browser'].map(id => ({ ...structuredClone(source), id }));
  save.inventory.playerEquippedWeapon.sockets[0] = 'target_browser'; await installEconomySave(page, save); await page.getByRole('button', { name: 'ソウル', exact: true }).click();
  await page.locator('[data-lab-mode="fusion"]').click();await page.locator('[data-action="limit"][data-value="target_browser"]').click(); await expect(page.locator('.lab-rank')).toContainText('ランク 2');
  const result = await readEconomySave(page); expect(result.inventory.playerSoulInventory.length).toBe(1); expect(result.inventory.playerWallet.col).toBe(10000 - CardinalEconomyRules.col(1, .5));
  await page.reload(); await page.getByRole('button', { name: 'ソウル', exact: true }).click(); await expect(page.locator('.lab-rank')).toContainText('ランク 2');
});

test('journal shows all ten counters and their next thresholds without creating ranks on reload',async({page})=>{
 const save=createGameSave(823);save.profile.combatTelemetry.PARRY_MASTER=500;save.profile.synthesizedTier1Skills.push(CardinalTelemetrySynthesizer.synthesizeTier1('PARRY_MASTER','STR',1));
 await installEconomySave(page,save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.getByRole('heading',{name:'戦技の積み重ね'})).toBeVisible();
 await expect(page.getByText('受け流し成功',{exact:true})).toBeVisible();await expect(page.getByText('500 / 1,500',{exact:true})).toBeVisible();await expect(page.getByText('二重弱点攻撃',{exact:true})).toBeVisible();
 await page.reload();const loaded=await readEconomySave(page);expect(loaded.profile.combatTelemetry.PARRY_MASTER).toBe(500);expect(loaded.profile.synthesizedTier1Skills.length).toBe(1);
});

test('all twelve learned sword skills are individually selectable and survive a saved cast', async ({ page }) => {
 const save=createGameSave(202602),g=new GameRuntime(save),p=save.inventory.player;p.proficiency=1000;p.sp=p.maxSp=1000;
 const enemy=structuredClone(g.ecosystem.monsters[0]);enemy.hp=1000000;enemy.maxBreak=1000000;
 const combat=new CombatSession(g.party,enemy,2,new SeededPRNG(50));g.party.forEach(a=>a.waitCount=a===p?0:100);
 g.combat=combat;save.run.activeSpotId='SPOT_02_FIELD';save.profile.proficiencyMap[p.weaponType]=1000;save.run.combatSerial=1;await g.persist();
 await installEconomySave(page,save);await openBattleTab(page,'スキル');const buttons=page.locator('[data-action="skill"]');await expect(buttons).toHaveCount(12);await page.locator('#skill-tier').selectOption('1');await expect(buttons).toHaveCount(4);await page.locator('#skill-tier').selectOption('0');await expect(buttons).toHaveCount(12);
 const id=await buttons.last().getAttribute('data-value');await buttons.last().click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 await expect(page.getByRole('dialog')).toBeHidden();await openBattleTab(page,'スキル');expect(await page.locator('#battle-panel-skills').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);const loaded=await readEconomySave(page);expect(loaded.run.combatSnapshot?.log.join(' ')).toContain('の');expect(loaded.inventory.player.sp).toBeLessThan(1000);expect(loaded.inventory.player.skillMastery?.[id!]).toBeGreaterThan(0);
 await page.reload();await expect(page.locator(`[data-action="skill"][data-value="${id}"]`)).toHaveCount(1);
});

test('the broker opens an isolated solo trial and its ultimate, saved SP and retreat work through the UI', async ({ page }) => {
 const save=createGameSave(40404),stats={STR:700,VIT:700,AGI:1000,DEX:700};save.profile.currentActiveFloor=100;save.profile.highestFloorReached=100;save.profile.playerLevel=save.inventory.player.level=1000;save.profile.playerBaseStats=stats;save.inventory.player.baseStats={...stats};save.profile.proficiencyMap=Object.fromEntries(Object.keys(save.profile.proficiencyMap).map(w=>[w,1000]));save.profile.flawlessLateWins=30;save.profile.combatTelemetry={PARRY_MASTER:3000};save.profile.synthesizedTier1Skills=(['CLUTCH_HP10','PARRY_MASTER','SWITCH_CHAIN','BREAK_CRUSHER','SKILL_SEEKER','CRISIS_EDGE'] as const).map(t=>CardinalTelemetrySynthesizer.synthesizeTier1(t,'STR',1));save.inventory.playerWallet.col=1e9;
 const g=new GameRuntime(save);g.refreshEquipment();const hp=save.inventory.player.hp;await installEconomySave(page,save);
 await page.getByRole('button',{name:'情報屋',exact:true}).click();await page.getByRole('button',{name:'権能候補を準備',exact:true}).click();await page.getByRole('button',{name:'秘匿道標を購入',exact:true}).click();await page.getByRole('button',{name:'古祠へ転移して試練に挑む',exact:true}).click();
 await expect(page.locator('.actor-card')).toHaveCount(1);await openBattleTab(page,'スキル');await expect(page.locator('[data-value="ULTIMATE"]')).toBeEnabled();await page.locator('[data-value="ULTIMATE"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 const mid=await readEconomySave(page);expect(mid.inventory.player.hp).toBe(hp);expect(mid.inventory.player.sp).toBe(100);expect(mid.profile.authorityTrial?.battle?.party[0].sp).toBeLessThan(100);expect(mid.run.combatSnapshot).toBeUndefined();
 await page.reload();await expect(page.locator('.actor-card')).toHaveCount(1);await openBattleTab(page,'作戦');await page.getByRole('button',{name:'試練を中断して帰還',exact:true}).click();const ended=await readEconomySave(page);expect(ended.profile.authority).toBeUndefined();expect(ended.profile.authorityTrial?.status).toBe('FAILED');expect(ended.inventory.player.hp).toBe(hp);
});
test('an awarded dual off-hand accepts a soul and forge upgrades through its selected weapon controls',async({page})=>{
 const save=createGameSave(40405),stock=CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1,0,42).stock,sub=structuredClone(stock.find(w=>w.weaponType==='RAPIER')!);sub.id='browser_dual_sub';save.inventory.playerOffHand=sub;
 save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority('SWORD_1H','RAPIER',{STR:700,AGI:1000,VIT:700,DEX:700});save.inventory.playerWallet.col=1e7;save.inventory.playerWallet.lowOre=99;
 const soul=structuredClone(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(2,42).souls[0]);save.inventory.playerSoulInventory=[soul];const g=new GameRuntime(save);g.refreshEquipment();await installEconomySave(page,save);
 await page.getByRole('button',{name:'ソウル',exact:true}).click();await page.locator('#lab-weapon').selectOption(sub.id);await page.locator('[data-action="socket"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 let loaded=await readEconomySave(page);expect((loaded.inventory.playerOffHand as typeof sub).sockets[0]).toBe(soul.id);expect(loaded.inventory.playerEquippedWeapon.sockets[0]).toBeNull();
 await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'鍛冶',exact:true}).click();await page.locator('#smith-weapon').selectOption(sub.id);await page.getByRole('button',{name:'武器を強化する',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 loaded=await readEconomySave(page);expect(loaded.inventory.playerOffHand?.plusLevel).toBe(1);await page.reload();expect((await readEconomySave(page)).inventory.playerOffHand?.plusLevel).toBe(1);
});
test('broker displays exact shrine progress and rewards and retains overflow supplies after partial claiming',async({page})=>{
 const save=createGameSave(50505);save.floors[0].counters.PARRY_COUNT=2;save.inventory.milestonePotionReserve=3;save.inventory.player.potions.cleanse=97;await installEconomySave(page,save);
 await page.getByRole('button',{name:'情報屋',exact:true}).click();await expect(page.locator('[data-milestone="2"]')).toContainText('パリィ成功 2 / 3回');await expect(page.locator('[data-milestone="2"]')).toContainText('魂の粉塵50');await page.getByRole('button',{name:'浄化薬を受け取る',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 const after=await readEconomySave(page);expect(after.inventory.player.potions.cleanse).toBe(99);expect(after.inventory.milestonePotionReserve).toBe(1);await page.reload();await page.getByRole('button',{name:'情報屋',exact:true}).click();await expect(page.getByRole('button',{name:'浄化薬を受け取る',exact:true})).toBeDisabled();await expect(page.getByRole('heading',{name:'受取待ちの浄化薬 1個',exact:true})).toBeVisible();
});
test('settling a restored shrine victory completes its remaining requirement and grants dust once',async({page})=>{
 const save=createGameSave(50506),g=new GameRuntime(save);save.floors[0].counters.PARRY_COUNT=2;save.run.activeSpotId='SPOT_05_SHRINE';save.run.currentDepth=1;save.run.pendingNode=CardinalDungeonDAGGenerator.generate(1,'SPOT_05_SHRINE',save.profile.masterSeed)[0][0];save.run.combatSerial=1;
 const c=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(50506));c.telemetry.counts.PARRY_MASTER=1;c.enemy.hp=0;g.combat=c;await g.persist();await installEconomySave(page,save);await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
 const won=await readEconomySave(page);expect(won.floors[0].milestoneFlags&4).toBe(4);expect(won.floors[0].counters.PARRY_COUNT).toBe(3);expect(won.inventory.playerWallet.soulDust).toBe(50);await page.reload();expect((await readEconomySave(page)).inventory.playerWallet.soulDust).toBe(50);
});

async function specialRouteSave(type:string,floor=1){
 for(let seed=0;seed<1000;seed++){const node=CardinalDungeonDAGGenerator.generate(floor,'SPOT_02_FIELD',seed).flat().find(n=>n.type===type&&!n.terminal);if(!node)continue;const save=createGameSave(60601);save.profile.masterSeed=seed;save.profile.currentActiveFloor=floor;save.run.activeSpotId='SPOT_02_FIELD';save.run.currentDepth=node.depth;return{g:new GameRuntime(save),node};}throw new Error('Missing browser special route');
}
test('recon reveals a fixed golden-bug encounter and its escape clock survives reload',async({page})=>{
 let chosen:{seed:number;lane:number}|undefined;for(let seed=0;seed<2000&&!chosen;seed++)for(const node of CardinalDungeonDAGGenerator.generate(1,'SPOT_02_FIELD',seed)[0])if(CardinalEncounterRules.plan(1,'SPOT_02_FIELD',node,seed,0)==='GOLDEN_BUG'){chosen={seed,lane:node.lane};break;}expect(chosen).toBeDefined();
 const save=createGameSave(60602);save.profile.masterSeed=chosen!.seed;save.inventory.player.baseStats={...save.inventory.player.stats,DEX:1000};save.profile.playerBaseStats={...save.inventory.player.baseStats};const g=new GameRuntime(save);g.refreshEquipment();g.startSpot('SPOT_02_FIELD');await g.persist();await installEconomySave(page,save);const card=page.locator(`[data-action="node"][data-value="${chosen!.lane}"]`);await expect(card).toContainText('黄金結晶虫の気配');await page.reload();await expect(card).toContainText('黄金結晶虫の気配');await card.click();await expect(page.getByRole('heading',{name:'黄金結晶虫',exact:true})).toBeVisible();await expect(page.getByText('逃走まであと25カウント',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('逃走まであと25カウント',{exact:true})).toBeVisible();
});
test('the back-row seal core disables front-only skills while normal attacks damage the selected core',async({page})=>{
 const save=createGameSave(60603),g=new GameRuntime(save);save.run.activeSpotId='SPOT_02_FIELD';save.run.combatSerial=1;const c=new CombatSession(g.party,g.ecosystem.monsters[4],0,g.random,undefined,'RULE_A_SEAL_CORE');c.rules!.state.targets[0].hp=c.rules!.state.targets[0].maxHp=1000000;g.combat=c;await g.persist();await installEconomySave(page,save);await openBattleTab(page,'スキル');await expect(page.locator('[data-action="target"][data-value="SEAL_CORE"]')).toContainText('後衛');await expect(page.locator('[data-action="skill"][data-value="SK_SW1_01"]')).toBeDisabled();await page.keyboard.press('Escape');await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const saved=await readEconomySave(page);expect(saved.run.combatSnapshot?.ruleState?.targets[0].hp).toBeLessThan(1000000);expect(saved.run.combatSnapshot?.enemy.damageImmune).toBe(true);await page.reload();await expect(page.locator('[data-action="target"][data-value="SEAL_CORE"]')).toContainText('後衛');
});
test('the normal ambush uses a player paper doll and preserves its visible parry stance',async({page})=>{
 const{g,node}=await specialRouteSave('NODE_07_RED_AMBUSH');g.chooseNode(node.lane);g.combat!.enemy.parryRemaining=6;await g.persist();await installEconomySave(page,g.save);await expect(page.locator('.enemy-stage .paper-doll')).toHaveCount(1);await expect(page.getByText('敵が受け流しの構え（あと6カウント）',{exact:true})).toBeVisible();await expect(page.locator('.actor-card')).toHaveCount(4);await page.reload();await expect(page.locator('.enemy-stage .paper-doll')).toHaveCount(1);await expect(page.getByText('敵が受け流しの構え（あと6カウント）',{exact:true})).toBeVisible();
});
test('monolith environmental protection persists during exploration and clears on town return',async({page})=>{
 const{g,node}=await specialRouteSave('NODE_08_MONOLITH');g.chooseNode(node.lane);await g.persist();await installEconomySave(page,g.save);await expect(page.getByText('石碑の加護',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('石碑の加護',{exact:true})).toBeVisible();await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();const saved=await readEconomySave(page);expect(saved.run.environmentWard).toBeUndefined();expect(saved.inventory.player.environmentWard).toBeUndefined();
});
test('a saved VIP defeat returns safely without completing the rescue milestone',async({page})=>{
 const{g,node}=await specialRouteSave('NODE_06_VIP_RESCUE');g.chooseNode(node.lane);g.combat!.rules!.state.vip!.hp=0;await g.persist();await installEconomySave(page,g.save);await page.reload();await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const saved=await readEconomySave(page);expect(saved.floors[0].milestoneFlags&32).toBe(0);expect(saved.run.activeSpotId).toBe('SPOT_01_TOWN');expect(saved.inventory.player.hp).toBe(saved.inventory.player.maxHp);
});

test('engraved paper dolls retain equipment floors, identity and smooth transparent rasters',async({page})=>{
 const save=createGameSave(70707),sub=structuredClone(CardinalTownEconomyGenerator.generateTownMarketAndRecipes(21,0,42).stock.find(w=>w.weaponType==='RAPIER')!);sub.id='raster_sub';save.inventory.playerOffHand=sub;
 save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority('SWORD_1H','RAPIER',{STR:700,AGI:1000,VIT:700,DEX:700});
 await installEconomySave(page,save);
 const hero=page.locator('.hero canvas.paper-doll');await expect(hero).toHaveAttribute('data-rendered','true');await expect(hero).toHaveAttribute('data-floor','1');await expect(hero).toHaveAttribute('data-sub-floor','21');await expect(hero).toHaveAttribute('data-sub','RAPIER');
 await expect(page.locator('svg.paper-doll')).toHaveCount(0);await expect(page.locator('canvas.paper-doll[data-rendered="true"]')).toHaveCount(4);
 const pixels=await hero.evaluate((c:HTMLCanvasElement)=>{const data=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data,colors=new Set();let transparent=0,partial=0;for(let i=0;i<data.length;i+=4){if(data[i+3]===0)transparent++;else if(data[i+3]!==255)partial++;else colors.add(Array.from(data.slice(i,i+3)).join(','));}return{width:c.width,height:c.height,colors:colors.size,transparent,partial,smoothing:getComputedStyle(c).imageRendering};});
 expect(pixels.width).toBe(240);expect(pixels.height).toBe(320);expect(pixels.colors).toBeGreaterThan(16);expect(pixels.transparent).toBeGreaterThan(30000);expect(pixels.partial).toBeGreaterThan(0);expect(pixels.smoothing).toBe('auto');
 const identity=JSON.parse((await hero.getAttribute('data-identity'))!);expect(identity.seed).toBe(save.profile.masterSeed);expect(identity.mainItemId).toBe(save.inventory.playerEquippedWeapon.id);expect(identity.subItemId).toBe(sub.id);
 await page.reload();await expect(hero).toHaveAttribute('data-rendered','true');await expect(hero).toHaveAttribute('data-sub-floor','21');
});

test('equipping another weapon keeps the actual weapon after visiting the map and reloading',async({page})=>{
 const save=createGameSave(76543),weapon=structuredClone(CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1,0,76543).stock.find(w=>w.weaponType==='KATANA')!);
 save.inventory.playerWeaponArsenal.push(weapon);await installEconomySave(page,save);
 await page.getByRole('button',{name:'装備の比較',exact:true}).click();
 await page.locator(`[data-equipment-preview="${weapon.id}"]`).click();await page.locator('#gear-equip').click();await page.locator('.ui-tabs [data-value="hub"]').click();
 const hero=page.locator('.town-hero canvas.paper-doll');await expect(hero).toHaveAttribute('data-main','KATANA');
 await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.locator('[data-floor-map]')).toBeVisible();await page.getByRole('button',{name:'主街',exact:true}).click();await expect(hero).toHaveAttribute('data-main','KATANA');
 expect(JSON.parse((await hero.getAttribute('data-identity'))!).mainItemId).toBe(weapon.id);
 await page.reload();await expect(hero).toHaveAttribute('data-main','KATANA');await expect(hero).toHaveAttribute('data-rendered','true');
});

test('authenticated HTTP sync reconnects offline changes and lets a second device restore with a local backup',async({page,browser,baseURL})=>{
 test.setTimeout(90000);const {fileURLToPath}=await import('node:url'),{mkdir}=await import('node:fs/promises');const reviewRoot=fileURLToPath(new URL(`../../../docs/design/save-quality/${process.env.SAVE_STAGE==='before'?'before':'after'}/`,import.meta.url));await mkdir(reviewRoot,{recursive:true});const review=async(target:Page,name:string,conflict=false)=>{await target.getByRole('heading',{name:conflict?'使用する保存を選択':'クラウド保存',exact:true}).evaluate(e=>e.scrollIntoView({block:'start'}));await target.locator('#app-viewport').screenshot({path:`${reviewRoot}${name}-390.png`});};
 const {startSyncServer,hashToken}=await import('../../sync-server/dist/server.js');const {mkdtemp,rm}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');
 const origin=new URL(baseURL??'http://127.0.0.1:4183').origin;
 const dir=await mkdtemp(join(tmpdir(),'necromance-browser-cloud-')),token='c'.repeat(43),service=await startSyncServer({dataDir:dir,accounts:[{accountId:'browser',tokenHash:hashToken(token)}],port:0,allowedOrigins:[origin]});
 const other=await browser.newContext({baseURL,viewport:{width:390,height:844}});
 try{
  const save=createGameSave(80880);save.inventory.playerWallet.col=10000;await installEconomySave(page,save);await page.getByRole('button',{name:'保存同期',exact:true}).click();
  await page.locator('#cloud-endpoint').fill(service.url);await page.locator('#cloud-token').fill(token);await page.getByRole('button',{name:'接続して同期',exact:true}).click();await expect(page.locator('#cloud-status')).toHaveText('同期先に接続済み');await expect(page.locator('#cloud-token')).toHaveValue('');await review(page,'connected');
  await page.context().setOffline(true);await page.getByRole('button',{name:'武具店',exact:true}).click();await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const local=await readEconomySave(page);expect(local.inventory.playerWallet.col).toBeLessThan(10000);
  await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.locator('#cloud-status')).toContainText('端末保存済み');await page.reload();await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.locator('#cloud-status')).toContainText('端末保存済み');
  await review(page,'offline');await page.context().setOffline(false);await page.getByRole('button',{name:'再送する',exact:true}).click();await expect(page.locator('#cloud-status')).toHaveText('同期先に接続済み');
  const second=await other.newPage();await installEconomySave(second,createGameSave(80881));await second.getByRole('button',{name:'保存同期',exact:true}).click();await second.locator('#cloud-endpoint').fill(service.url);await second.locator('#cloud-token').fill(token);await second.getByRole('button',{name:'接続して同期',exact:true}).click();await expect(second.getByRole('heading',{name:'使用する保存を選択',exact:true})).toBeVisible();await review(second,'cloud-conflict',true);
  await second.getByRole('button',{name:'クラウドを採用',exact:true}).click();let restored=await readEconomySave(second);expect(restored.profile.accountId).toBe(80880);expect(restored.inventory.playerWallet.col).toBe(local.inventory.playerWallet.col);await expect(second.getByRole('button',{name:'端末バックアップへ戻す',exact:true})).toBeVisible();await review(second,'cloud-restored');
  await second.getByRole('button',{name:'端末バックアップへ戻す',exact:true}).click();restored=await readEconomySave(second);expect(restored.profile.accountId).toBe(80881);
  const authState=await second.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('cloud');r.onsuccess=()=>resolve(r.result);});}finally{db.close();}});expect(authState.config.token).toBe(token);expect(JSON.stringify(restored)).not.toContain(token);
 }finally{await page.context().setOffline(false).catch(()=>{});await other.close();await service.close();await rm(dir,{recursive:true,force:true});}
});

test('the skill book lists twelve branches per weapon with unlock and per-skill mastery progress after reload',async({page})=>{
 const save=createGameSave(84084);save.inventory.player.skillMastery={SK_SW1_07:150};save.profile.proficiencyMap.SWORD_1H=100;await installEconomySave(page,save);await page.getByRole('button',{name:'剣技手帳',exact:true}).click();
 const trained=page.locator('[data-skill-book="SK_SW1_07"]'),locked=page.locator('[data-skill-book="SK_SW1_12"]');
 await expect(page.locator('[data-skill-book]')).toHaveCount(12);await trained.getByText('技熟練と成長',{exact:true}).click();
 await expect(trained.locator('dl').getByText('150 / 200',{exact:true})).toBeVisible();await expect(trained).toHaveAttribute('data-learned','true');
 await expect(locked).toHaveAttribute('data-learned','false');await expect(locked.locator('.support-state')).toHaveText('武器熟練 850で習得 / あと750');
 await page.locator('#skillbook-weapon').selectOption('DAGGER');await expect(page.locator('[data-skill-book]')).toHaveCount(12);expect(await page.locator('[data-skill-book]').evaluateAll(els=>els.every(el=>el.getAttribute('data-skill-book')!.startsWith('SK_DAG_')))).toBe(true);
 await page.reload();await page.getByRole('button',{name:'剣技手帳',exact:true}).click();await trained.getByText('技熟練と成長',{exact:true}).click();await expect(trained.locator('dl').getByText('150 / 200',{exact:true})).toBeVisible();
 expect((await readEconomySave(page)).inventory.player.skillMastery.SK_SW1_07).toBe(150);
});

test('modern opening resistance and its chain counter remain visible after restoring a battle',async({page})=>{
 const game=new GameRuntime(createGameSave(99006));
 game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));
 game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
 await installEconomySave(page,game.save);
 await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
});

test('authored enemy initiative is announced and player input stays disabled across reload',async({page})=>{
 const game=new GameRuntime(createGameSave(99009));
 const definition=CardinalReachableCombatRules.apply(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],true,{damageBps:10000,waitBps:10000,openingPartyWaitCounts:1});
 game.combat=new CombatSession(game.party,definition,2,new SeededPRNG(42));game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
 await installEconomySave(page,game.save);await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();await expect(page.getByText('敵が先に動きます',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'次の行動へ',exact:true})).toBeEnabled();const before=await readEconomySave(page);
 await page.reload();await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();expect((await readEconomySave(page)).run.combatSnapshot).toEqual(before.run.combatSnapshot);await page.getByRole('button',{name:'次の行動へ',exact:true}).click();await expect(page.getByText('敵が先制',{exact:true})).toHaveCount(0);
});

test('new registrations use long campaign quests and the quest book retains reports after reload',async({page})=>{
 test.slow();
 await page.goto('/');await page.getByRole('button',{name:'この名前で登録する'}).click();await page.getByRole('button',{name:'この三人と出発する'}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(12);
 const created=await readEconomySave(page);expect(created.profile.campaignRulesetVersion).toBe('1.0.0');
 const save=createGameSave(99101,undefined,{campaign:true});save.floors[0].spotExplorePct[1]=80;save.floors[0].counters.QUEST_NORMAL_WINS=60;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();
 const quest=page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');await quest.getByRole('button',{name:'街で報告する',exact:true}).click();await expect(quest.getByText('報告後の記録',{exact:true})).toBeVisible();await expect(quest.getByRole('button',{name:'報告済み',exact:true})).toBeDisabled();
 await page.reload();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(quest).toContainText('報告済み');const stored=await readEconomySave(page);expect(stored.floors[0].questClaims).toEqual(['Q_F001_SUPPLY_1']);
});

test('party quest acceptance is required and persists independently from reporting', async ({ page }) => {
  const save = createGameSave(42110, undefined, { partyQuests: 'STANDARD' });
  save.floors[0].spotExplorePct[1] = 80;
  save.floors[0].counters.QUEST_NORMAL_WINS = 100;
  await installEconomySave(page, save);
  await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  const quest = page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');
  await expect(quest).toContainText('未受注');
  await quest.getByRole('button', { name: '受注する', exact: true }).click();
  await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
  await expect(quest).toContainText('目標達成');
  await expect(quest.getByRole('button',{name:'街で報告する',exact:true})).toBeEnabled();
  expect((await readEconomySave(page)).profile.partyQuests!.instances.Q_F001_SUPPLY_1.status).toBe('ACCEPTED');
  expect((await readEconomySave(page)).floors[0].questClaims ?? []).not.toContain('Q_F001_SUPPLY_1');
  await page.reload();
  await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  await expect(quest).toContainText('目標達成');
  await expect(quest.getByRole('button',{name:'街で報告する',exact:true})).toBeEnabled();
  expect((await readEconomySave(page)).profile.partyQuests!.instances.Q_F001_SUPPLY_1.status).toBe('ACCEPTED');
  expect((await readEconomySave(page)).floors[0].questClaims ?? []).not.toContain('Q_F001_SUPPLY_1');
  await quest.getByRole('button', { name: '街で報告する', exact: true }).click();
  await expect(quest).toContainText('報告済み');
  const restored = await readEconomySave(page);
  expect(restored.profile.partyQuests!.instances.Q_F001_SUPPLY_1.status).toBe('CLAIMED');
});
test('legacy campaigns opt in explicitly and unexplored campaign preparations keep the boss button disabled',async({page})=>{
 const save=createGameSave(99102);save.floors[0].milestoneFlags=256;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await page.getByRole('button',{name:'長編依頼に参加する',exact:true}).click();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'階層主の大扉',exact:true})).toBeDisabled();await expect(page.getByText('決戦準備の依頼が残っています。街の依頼手帳で進捗を確かめよう。',{exact:true})).toBeVisible();
});
test('cleared campaigns revisit earlier quest books and keep bosses defeated through reload',async({page})=>{
 const save=createGameSave(99103,undefined,{campaign:true});save.profile.highestFloorReached=100;save.profile.currentActiveFloor=100;for(const f of save.floors){f.bossRoomState=2;f.milestoneFlags=256;}await installEconomySave(page,save);
 await expect(page.getByRole('heading',{name:'第100層攻略記録',exact:true})).toBeVisible();await page.getByRole('combobox',{name:'到達済み階層',exact:true}).selectOption('5');await page.getByRole('button',{name:'この階層の街へ',exact:true}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(16);await expect(page.getByRole('heading',{name:'依頼手帳',exact:true})).toBeVisible();await expect(page.locator('.support-heading')).toContainText('第5層');expect((await readEconomySave(page)).profile.currentActiveFloor).toBe(5);
 await page.reload();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'守護者討伐済',exact:true})).toBeDisabled();expect((await readEconomySave(page)).floors[4].bossRoomState).toBe(2);
});
test('counter support and the manual recovery window allow a saved three-stage player chain',async({page})=>{
 const game=new GameRuntime(createGameSave(99204));game.save.run.activeSpotId='SPOT_06_LABYRINTH';game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));await game.persist();await installEconomySave(page,game.save);
 await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'防御',exact:true})).toBeEnabled();await openBattleTab(page,'作戦');await page.getByRole('button',{name:'反撃支援を頼む',exact:true}).click();await openBattleTab(page,'スキル');await page.locator('[data-action="skill"][data-value="SK_SW1_01"]').click();await expect(page.getByRole('button',{name:'交代',exact:true})).toBeEnabled();await page.getByRole('button',{name:'交代',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();
 const stored=await readEconomySave(page);expect(stored.run.combatSnapshot?.telemetry.tripleChains).toBe(1);expect(stored.profile.counterSupport).toBe(true);expect(stored.profile.flawlessLateWins).toBeUndefined();await page.reload();await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'反撃支援をやめる',exact:true})).toBeVisible();await page.getByRole('button',{name:'反撃支援をやめる',exact:true}).click();expect((await readEconomySave(page)).profile.counterSupport).toBeUndefined();
});

async function localArchives(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any[]>(resolve=>{const s=db.transaction('save').objectStore('save'),keys=s.getAllKeys(),values=s.getAll();values.onsuccess=()=>resolve(values.result.filter((_,i)=>String(keys.result[i]).startsWith('archive:')));});}finally{db.close();}});}
test('corrupt current data opens recovery, retains the original and restores a backup without healing',async({page})=>{
 const save=createGameSave(81401);save.inventory.playerWallet.col=10000;save.inventory.player.hp=7;await installEconomySave(page,save);await page.getByRole('button',{name:'武具店',exact:true}).click();await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();
 await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=-1;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});
 await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'この名前で登録する',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(-1);await page.getByRole('button',{name:'保存版0を復元',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(10000);expect((await readEconomySave(page)).inventory.player.hp).toBe(7);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(-1);
});
test('JSON import and export preserve local progress and reject invalid files without replacing it',async({page})=>{
 await page.goto('/');const save=createGameSave(81402);save.inventory.playerWallet.col=321;save.inventory.player.hp=23;await page.locator('#local-save-file').setInputFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});await expect(page.getByRole('button',{name:'保存同期',exact:true})).toBeVisible();await page.getByRole('button',{name:'保存同期',exact:true}).click();
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'この画面の進行を退避',exact:true}).click();const download=await downloadPromise,stream=await download.createReadStream();if(!stream)throw new Error('Missing backup download');const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));const exported=JSON.parse(Buffer.concat(chunks).toString());expect(exported.inventory.playerWallet.col).toBe(321);expect(exported.inventory.player.hp).toBe(23);expect(exported.cloud).toBeUndefined();
 await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click(); const invalid=structuredClone(save);invalid.inventory.playerWallet.col=-99;await page.locator('#local-save-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(321);
});
test('two real tabs reject stale writes and adopt the latest world only after an explicit reload',async({page,context})=>{
 const save=createGameSave(81403);save.profile.unallocatedStatPoints=2;await installEconomySave(page,save);const other=await context.newPage();await other.goto('/');await expect(other.getByRole('button',{name:/^VIT \d+ \+$/})).toBeVisible();await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await other.getByRole('button',{name:/^VIT \d+ \+$/}).click();await expect(other.getByRole('heading',{name:'別のタブで進行が更新されました',exact:true})).toBeVisible();const current=await readEconomySave(page);expect(current.inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);expect(current.inventory.player.baseStats!.VIT).toBe(save.inventory.player.stats.VIT);await expect(other.getByRole('button',{name:'地図',exact:true})).toBeDisabled();await other.getByRole('button',{name:'最新の端末保存を読み直す',exact:true}).click();await expect(other.getByRole('button',{name:new RegExp(`^STR ${current.inventory.player.baseStats!.STR} \\+$`)})).toBeVisible();await other.close();
});
test('a valid old-client write can be adopted explicitly while archiving the inconsistent original',async({page})=>{
 const save=createGameSave(81404);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=777;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await page.getByRole('button',{name:'原本を検証して採用',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(777);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(777);
});
test('quota failure rolls back the IDB transaction, retains unsaved progress and permits retry',async({page})=>{
 const save=createGameSave(81405);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;(window as any).__localPut=original;IDBObjectStore.prototype.put=function(value:any,key?:IDBValidKey){if(key==='local-meta')throw new DOMException('quota','QuotaExceededError');return original.call(this,value,key);};});await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('alert')).toContainText('端末保存に失敗しました');expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(1);await page.evaluate(()=>{IDBObjectStore.prototype.put=(window as any).__localPut;});await page.getByRole('button',{name:'地図から探索へ',exact:true}).click();await expect(page.getByRole('alert')).toHaveCount(0);expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(0);expect((await readEconomySave(page)).inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);
});

test('keyboard focus, expanded text and reduced motion keep mobile controls usable',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:320,height:568});await page.goto('/');
 await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute('content',/user-scalable=no|maximum-scale=1/);
 await page.locator('[data-action="reroll-player"]').focus();await page.keyboard.press('Enter');await expect(page.locator('[data-action="reroll-player"]')).toBeFocused();
 await page.getByRole('button',{name:'この名前で登録する',exact:true}).click();await page.getByRole('button',{name:'この三人と出発する',exact:true}).click();
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.getByRole('button',{name:'地図',exact:true}).click();
 await expect(page.getByRole('main')).toBeFocused();await expect(page.locator('#zone-console')).toHaveAttribute('data-layout','map');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'剣技手帳',exact:true}).click();await expect(page.locator('#skillbook-weapon')).toBeVisible();
 await page.locator('#skillbook-weapon').focus();await page.locator('#skillbook-weapon').selectOption('KATANA');await expect(page.locator('#skillbook-weapon')).toBeFocused();
 expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:test.info().outputPath('mobile-expanded.png')});
 await page.evaluate(()=>{const el=document.createElement('button');el.className='pulse';el.id='motion-probe';document.body.append(el);});expect(await page.locator('#motion-probe').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});

test('authored floor package reaches town, quests, market, live sub boss rule and offline resume',async({page,context})=>{
 test.slow();
 const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine');
 const m=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters,intent={floor:1,masterSeed:42,storyThemeTitle:'接続の確認',spotNames:['検証の街','検証の外縁','検証の前線','検証の封印機構','検証の祠','検証の迷宮'],selectedSkeletons:{fieldMobs:[m[0].skeleton,m[1].skeleton],subDungeonMob:m[2].skeleton,labyrinthMob:m[3].skeleton,eliteA:'SKEL_WOLF',eliteB:m[5].skeleton,subBoss:m[6].skeleton,floorBoss:m[7].skeleton},subDungeonCombatRule:'RULE_C_VIP_RESCUE' as const,bossPhase2Concept:'守護者は次の構えへ移る'},pack=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42,intent);
 await installEconomySave(page,createGameSave(123,undefined,{campaign:true}));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'floor.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await expect(page.locator('#status-message')).not.toHaveText('');await expect(page.locator('#hdr-floor')).toContainText('検証の街');
 await page.getByRole('button',{name:'主街へ戻る',exact:true}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.getByRole('main')).toContainText('検証の封印機構');await page.getByRole('button',{name:'主街へ戻る',exact:true}).click();await page.getByRole('button',{name:'武具店',exact:true}).click();await expect(page.getByRole('main')).toContainText(pack.economy.recipes[0].name);
 const saved=await readEconomySave(page),g=new GameRuntime(saved);g.state.milestoneFlags=1;g.startSpot(SPOTS[3]);g.save.run.currentDepth=10;await g.persist();await installEconomySave(page,g.save);await page.locator('[data-action="node"]').first().click();await expect(page.getByRole('main')).toContainText('護衛対象のHP');const before=await readEconomySave(page);expect(before.run.combatSnapshot.ruleState.rule).toBe('RULE_C_VIP_RESCUE');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await expect(page.getByRole('main')).toContainText('護衛対象のHP');expect(await readEconomySave(page)).toEqual(before);
});

test('the real package file input rejects altered numeric data and keeps the durable save',async({page})=>{
 const {CardinalFloorPackage:Pack,TIER1_STORIES}=await import('@necromance/cardinal-engine');await installEconomySave(page,createGameSave(81309));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const before=await readEconomySave(page),bad=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42);bad.ecosystem.monsters[7].hp++;
 await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await expect(page.locator('#status-message')).toContainText('canonical definitions');expect(await readEconomySave(page)).toEqual(before);await expect(page.locator('#hdr-floor')).toContainText('自由都市はじまりの街');
});

test('authored inscriptions, companion dialogue and selected item lore are readable and survive offline reload',async({page,context})=>{
 const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine'),n=structuredClone(TIER1_STORIES[0]);n.monoliths=['検証用の碑文。{player_name}は古い道筋を写した。'];n.allyDialogue.DPS='{ally_dps}「検証用の会話だ。{ally_dps_weapon}は自分で整えてきた」';
 const g=new GameRuntime(createGameSave(81331,undefined,{campaign:true}));g.installFloorPackage(Pack.bakeFloorPackage(1,n,42));g.startSpot(SPOTS[1]);const node=CardinalDungeonDAGGenerator.generate(1,SPOTS[1],g.save.profile.masterSeed,true).flat().find(n=>n.type==='NODE_08_MONOLITH')!;g.save.run.currentDepth=node.depth;await g.persist();await installEconomySave(page,g.save);
 await page.locator('[data-action="node"][data-value="'+node.lane+'"]').click();await expect(page.locator('#status-message')).toContainText('検証用の碑文');await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.locator('[data-story-kind="MONOLITH"]')).toContainText(g.save.profile.playerName);
 await page.getByRole('button',{name:'探索',exact:true}).click();await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();await page.getByRole('button',{name:'主街',exact:true}).click();await page.locator('[data-action="talk"][data-value="DPS"]').click();await expect(page.locator('#status-message')).toContainText('検証用の会話');await page.locator('[data-action="talk"][data-value="DPS"]').click();
 const before=await readEconomySave(page);await page.getByRole('button',{name:'鍛冶',exact:true}).click();await page.getByRole('button',{name:'武具の記録を読む',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);const after=await readEconomySave(page);expect(after.run.randomState).toBe(before.run.randomState);expect(after.inventory).toEqual(before.inventory);expect(after.profile.narrative.entries.filter((e:any)=>e.kind==='DIALOGUE')).toHaveLength(3);
 await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);await expect(page.getByRole('heading',{name:'四人の足跡',exact:true})).toBeVisible();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await page.screenshot({path:test.info().outputPath('narrative-handbook.png')});
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);expect((await readEconomySave(page)).profile.narrative).toEqual(after.profile.narrative);
});

test('headless independent unique awards appear once in the real journal with all four owners',async({page})=>{
 const {CardinalLootResolver}=await import('@necromance/core-runtime');const g=new GameRuntime(createGameSave(81332));g.startSpot('SPOT_02_FIELD');(g as any).encounter(g.ecosystem.monsters[0]);g.combat!.enemy.hp=0;const roll=CardinalLootResolver.resolveEnemyDrop;CardinalLootResolver.resolveEnemyDrop=()=>[true,true,true,true];try{g.advance();}finally{CardinalLootResolver.resolveEnemyDrop=roll;}await g.persist();await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);for(const a of g.party)await expect(page.locator('[data-story-kind="GAZETTE"]').filter({hasText:a.name})).toHaveCount(1);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);
});

test('a long story archive renders bounded pages and retrieves every older record without changing it',async({page})=>{
 const g=new GameRuntime(createGameSave(81333));for(let i=0;i<53;i++)g.narrative.monolith('ARCHIVE_'+i);const ids=g.narrative.entries.map(e=>e.id);for(let i=0;i<23;i++){const w=structuredClone(g.save.inventory.playerEquippedWeapon);w.id='ARCHIVE_WEAPON_'+i;g.save.inventory.playerWeaponArsenal.push(w);g.narrative.weaponLore(w.id);}await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(20);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[52]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[32]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(13);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[12]);await expect(page.getByRole('button',{name:'古い物語',exact:true})).toBeDisabled();expect((await readEconomySave(page)).profile.narrative.entries.map((e:any)=>e.id)).toEqual(ids);await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(20);await page.getByRole('button',{name:'古い武具',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(3);await expect(page.getByRole('button',{name:'古い武具',exact:true})).toBeDisabled();expect(Object.keys((await readEconomySave(page)).profile.narrative.weaponLore)).toHaveLength(23);
});
