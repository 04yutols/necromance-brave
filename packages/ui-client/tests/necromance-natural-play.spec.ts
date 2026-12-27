import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_LATEST_EXECUTION_VERSION, sha256 } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, NECROMANCE_DATABASE, projectNecromanceResults } from '@necromance/core-runtime';

test.use({actionTimeout:15000});
type Input = { index: number; elapsedMs: number; section: string; kind: 'open' | 'click' | 'select' | 'reload'; control: string; value?: string };
const stage = (page: Page) => page.locator('[data-opening-stage]');
const phase = (page: Page) => page.locator('[data-phase]');
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: '冒険の画面' }).getByRole('button', { name: name === '探索' ? /^(探索|マップ)$/ : name, exact: true });
const battleTab = (page: Page, name: string) => page.getByRole('group', { name: '戦闘の表示' }).getByRole('button', { name, exact: true });
const command = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const run = (page: Page, id: string) => page.locator(`[data-run="${id}"]`);
const choice = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });

async function durable(page: Page) {
  return page.evaluate(name => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('save', 'readonly'), read = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(read.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE);
}

class VisiblePlayer {
  readonly inputs: Input[] = [];
  readonly started = performance.now();
  section = 'introduction';
  constructor(readonly page: Page) {}
  private record(kind: Input['kind'], control: string, value?: string) {
    this.inputs.push({ index: this.inputs.length + 1, elapsedMs: Math.round(performance.now() - this.started),
      section: this.section, kind, control, ...(value === undefined ? {} : { value }) });
  }
  async open() {
    await this.page.goto('/');
    this.record('open', 'タイトル');
  }
  async click(locator: Locator) {
    const label = (await locator.innerText()).trim().replace(/\s+/g, ' ');
    await locator.click();
    this.record('click', label);
    // Preserve a readable cadence in the recording without changing the game's clock.
    await this.page.waitForTimeout(160);
  }
  async select(label: string, option: { value: string } | { label: string } | { index: number }) {
    const field = choice(this.page, label);
    const values = await field.selectOption(option);
    const actual = await field.locator('option:checked').innerText();
    this.record('select', label, actual || values[0]);
    await this.page.waitForTimeout(160);
  }
  async reload(label: string) {
    await this.page.reload();
    this.record('reload', label);
  }
  async explore(value: string) {
    const regions = this.page.locator('[data-map-level="world"] [data-map-region]');
    if (await regions.count()) await this.click(value === 'campaign-enter' ? regions.last() : regions.first());
    const target = this.page.locator(value === 'return'
      ? '[data-route-detail="return"]' : `[data-route-choice="${value}"], [data-run="${value}"]`);
    const fromMap = await target.getAttribute('data-map-destination');
    const districtTile = await target.getAttribute('data-district-tile');
    await this.click(target);
    if (districtTile) await this.click(this.page.locator(`[data-district-confirm="${value}"]`));
    if (fromMap) await this.click(this.page.getByRole('button', { name: 'エリアに入る', exact: true }));
    if (value === 'return') await this.click(this.page.locator('[data-confirm-route="return"]'));
  }
  async readStory() {
    const page = this.page;
    await this.click(tab(page, '依頼'));
    await this.select('依頼のカテゴリ', { label: '見聞きした物語' });
    await this.click(run(page, 'open-story'));
    for (let i = 0; i < 12 && await run(page, 'next-story').isVisible(); i++) await this.click(run(page, 'next-story'));
    await expect(run(page, 'next-story')).toHaveCount(0);
    await this.click(tab(page, '探索'));
  }
  async recover() {
    const page = this.page;
    await this.click(tab(page, '施設'));
    await this.click(page.locator('main [data-prep-category="recovery"]'));
    await this.click(button(page, '回復する'));
    await this.click(tab(page,'死霊'));
    const chips=this.page.locator('[data-roster-inspect]');
    for(let i=0;i<await chips.count();i++){
      const chip=chips.nth(i);if(!(await chip.innerText()).includes('離散'))continue;
      await this.click(chip);
      await this.click(run(page,'reconstruct'));
    }
    await this.click(tab(page, '探索'));
  }
  async fight(allowDefeat = false) {
    const page = this.page;
    const battleFrame = () => phase(page).evaluateAll(([current]) => ({
      phase: current?.getAttribute('data-phase'),
      revision: current?.getAttribute('data-revision'),
    }));
    for (let action = 0; action < 100; action++) {
      await expect.poll(async () => (await battleFrame()).phase).not.toBe('AUTO_PENDING');
      const current = await battleFrame();
      if (!current.phase || current.phase === 'SETTLED') {
        await expect(page.locator('[data-screen="explore"]')).toBeVisible();
        const ended=decodeNecromanceSave(await durable(page)).combat!;
        expect(['VICTORY',...(allowDefeat?['DEFEAT']:[])]).toContain(ended.outcome);
        await expect(stage(page)).toContainText(ended.outcome==='VICTORY'?'勝利':'敗北');
        return ended.outcome;
      }
      await this.heroDecision();
      await expect.poll(async () => (await battleFrame()).revision).not.toBe(current.revision);
    }
    throw new Error('The visible-input battle did not settle within 100 opportunities.');
  }
  private async heroDecision() {
    const page = this.page;
    const targetName = (await page.locator('[data-intent-target]').allTextContents())[0];
    if (targetName) {
      await this.click(battleTab(page, '状態'));
      const canInterrupt = !await page.locator('[data-intent-immune]').isVisible();
      const status = choice(page, '状態を確認する対象');
      const options = await status.locator('option').allTextContents();
      if (targetName !== '主人公' && options.includes(targetName)) await this.select('状態を確認する対象', { label: targetName });
      const guarded = /防護/.test(await page.locator('[data-battle-detail="status"] p').first().innerText());
      await this.click(battleTab(page, '行動'));
      const bind = command(page, 'NRA_BIND'), guard = command(page, 'NRA_HERO_GUARD');
      if (canInterrupt && await bind.isEnabled()) { await this.click(bind); return; }
      if (!guarded) {
        const picker = page.locator('[data-battle-target-skill="NRA_HERO_GUARD"]');
        if (await picker.isVisible() && await picker.isEnabled()) {
          await this.click(picker);
          if ((await choice(page,'技の対象').locator('option').allTextContents()).includes(targetName)) {
            await this.select('技の対象', { label: targetName });
            await this.click(guard);
            return;
          }
          await this.click(battleTab(page,'行動'));
        } else if (await guard.isVisible() && await guard.isEnabled() && targetName === '主人公') {
          await this.click(guard);
          return;
        }
      }
    }
    const heroSp = Number((await page.locator('[data-status-role="PROTAGONIST"] [data-primary-vitals]').innerText()).match(/SP\s+(\d+)/)?.[1] ?? '0');
    const heavy = command(page, 'NRA_HERO_BREAK');
    if (heroSp >= 35 && await heavy.isVisible() && await heavy.isEnabled()) { await this.click(heavy); return; }
    await this.click(command(page, 'NRA_HERO_ATTACK'));
  }
}

const runs = [
  { id: 'main', width: 390, height: 844, branch: false },
  { id: 'detour', width: 320, height: 568, branch: true },
] as const;

// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
for (const route of runs) test.fixme(`normal opening journey ${route.id}`, async ({ browser, baseURL }, info) => {
  test.setTimeout(300000);
  const size = { width: route.width, height: route.height };
  const context = await browser.newContext({ baseURL, viewport: size, recordVideo: { dir: info.outputPath('recording'), size } });
  // Use the normal start flow with the same successful binding rolls on both routes.
  await context.addInitScript(() => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = array => {
      if (array instanceof Uint32Array && array.length === 1) {
        array[0] = 42;
        return array;
      }
      return getRandomValues(array);
    };
  });
  const page = await context.newPage();
  const video = page.video()!;
  const player = new VisiblePlayer(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const checkpoints: { label: string; revision: number; digest: string }[] = [];
  const reload = async (label: string, visible: Locator) => {
    const before = await durable(page);
    await player.reload(label);
    await expect(visible).toBeVisible();
    expect(await durable(page)).toBe(before);
    checkpoints.push({ label, revision: decodeNecromanceSave(before).revision, digest: sha256(before) });
  };
  let summary: Record<string, unknown> | undefined;
  try {
    await player.open();
    await player.click(page.getByRole('link', { name: '魔界の序盤を始める・再開する' }));
    await player.click(page.locator('[data-start]'));
    await expect(page.locator('[data-intro-skip]')).toBeEnabled();
    await player.click(page.locator('[data-intro-skip]'));
    await expect(stage(page)).toContainText('現在の目的');
    const initial = decodeNecromanceSave(await durable(page));
    expect(initial.rules.rulesetVersion).toBe(NECROMANCE_LATEST_EXECUTION_VERSION);
    expect(initial.ownership.ownedIds).toEqual([]);
    expect(initial.receipts.commands.map(c => c.operation.kind)).toEqual(['OPENING_DISMISS_PROLOGUE']);
    expect(initial.progression.hero.level).toBe(1);
    expect(initial.progression.necromancy.level).toBe(1);
    expect(initial.progression.formLearning).toBeNull();
    await player.click(page.locator('[data-session-settings]'));
    const settings = page.getByRole('dialog', { name: '中断・設定' });
    await expect(settings).toBeVisible();
    const paused = await durable(page);
    expect(decodeNecromanceSave(paused).world?.manualPause).toBe(true);
    await player.select('演出の動き', { label: 'なし' });
    expect(await durable(page)).toBe(paused);
    await player.click(settings.getByRole('button', { name: '冒険を再開' }));
    await expect(settings).toHaveCount(0);
    expect(decodeNecromanceSave(await durable(page)).world?.manualPause).toBe(false);
    await player.readStory();

    player.section = 'first-encounter';
    await player.explore('D1_ENTRY');
    await player.explore('board-wolf');
    await expect(phase(page)).toBeVisible();
    // Reload with at least one resolved action, not at the unopened encounter boundary.
    await player.click(command(page, 'NRA_HERO_ATTACK'));
    await expect(phase(page)).toHaveAttribute('data-phase', 'WAITING_INPUT');
    await reload('戦闘途中', page.getByText('保存した行動順で再開。'));
    await expect(page.locator('#nb-opening')).toHaveAttribute('data-session-motion-enabled', 'false');
    await player.fight();
    await player.click(page.locator('[data-route-choice$="_ACQUIRE"]'));
    await player.explore('board-refuge');

    player.section = 'preparation';
    await player.click(tab(page, '死霊'));
    await player.click(page.locator('[data-roster-open-swap="1"]'));
    await player.click(page.locator('[data-run="swap-commit"]'));
    await player.click(tab(page, '拠点'));
    await player.click(page.locator('[data-home-tile="skills"]'));
    await player.click(page.locator('[data-skill-pick-slot="2"]'));
    await player.click(page.locator('[data-skill-pick-candidate="NRA_HERO_BREAK"]'));
    await player.click(page.locator('[data-skill-open-confirm="true"]'));
    await player.click(page.locator('[data-run="equip-slot"]'));
    await player.recover();

    if (route.branch) {
      player.section = 'detour';
      await player.explore('board-barracks');
      await player.click(battleTab(page, '指示'));
      await player.select('任意指示', { index: 1 });
      await player.select('指示する技', { value: 'NRA_UNDEAD_GUARD' });
      await player.click(battleTab(page, '行動'));
      await expect(page.locator('[data-directive-draft]')).toContainText('未確定');
      await player.click(command(page, 'NRA_HERO_ATTACK'));
      await player.fight();
      await player.click(page.locator('[data-route-choice$="_ACQUIRE"]'));
      await player.explore('board-chapel');
      await player.explore('board-exit');
      await player.click(tab(page, '死霊'));
      await player.select('一覧のカテゴリ', { value: 'reserve' });
      await player.select('比較対象', { index: 1 });
      await expect(page.locator('.nc-prep-table')).toBeVisible();
      await expect(button(page, '出撃に加える')).toBeDisabled();
      expect(decodeNecromanceSave(await durable(page)).ownership.ownedIds).toHaveLength(2);
      await player.recover();
    } else {
      await player.explore('board-canal');
      await player.explore('board-chapel');
      await player.explore('board-exit');
    }

    const redeploy = async () => {
      await player.click(tab(page, '探索'));
      await player.explore('D1_ENTRY');
      await player.explore('board-wolf');
      if (await phase(page).isVisible()) {
        await player.fight();
        await player.click(page.locator('[data-route-choice$="_PASS"]'));
      }
      await player.explore('board-refuge');
      await player.recover();
    };
    player.section = 'second-sortie';
    await redeploy();
    await player.explore(route.branch ? 'board-wagon' : 'board-barracks');
    if (!route.branch) {
      await player.fight();
      await player.click(page.locator('[data-route-choice$="_PASS"]'));
    }
    await expect(page.locator('[data-guardian-gate-status]')).toContainText('手掛かり 残り 1 件');
    await player.explore(route.branch ? 'board-cistern' : 'board-chapel');
    let growthSorties = 0;
    while (await page.locator('[data-guardian-gate-status]').count()) {
      expect(++growthSorties).toBeLessThanOrEqual(4);
      await player.explore('board-exit');
      await redeploy();
      const collectCanalClue = route.branch && growthSorties === 1;
      await player.explore(collectCanalClue ? 'board-canal' : 'board-wagon');
      await player.explore('board-cistern');
    }
    await expect(page.locator('.nc-district [data-district-clues]')).toHaveText('最奥開通');
    player.section = 'guardian';
    let guardianRecoveries=0;
    await player.explore('board-deepest');
    const allies = page.locator('[data-status-role="UNDEAD"] [data-companion-vitals]');
    await expect(allies).toHaveCount(1);
    for (const vital of await allies.all()) await expect(vital).toContainText(/HP \d+/);
    while(await player.fight(true)==='DEFEAT'){
      expect(++guardianRecoveries,'Normal random starts must recover within two visible preparation attempts').toBeLessThanOrEqual(2);
      player.section='guardian-recovery';
      await player.recover();
      await player.explore('return');
      await redeploy();
      await player.explore('board-wagon');
      await player.explore('board-cistern');
      player.section='guardian';
      await player.explore('board-deepest');
    }
    const firstClearConfirm = page.locator('[data-settlement-continue]');
    if (await firstClearConfirm.count()) await player.click(firstClearConfirm);
    await expect(page.locator('[data-district-clues]')).toHaveText('崩落街道を突破');
    await expect(button(page, /亡骸を調べる|周囲を見渡す|街道の先を確かめる/)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('guardian-clear.png') });

    player.section = 'return';
    await player.explore('board-exit');
    const returnedRaw = await durable(page);
    const returned = decodeNecromanceSave(returnedRaw);
    const journey = projectNecromanceResults(returned).journeys.at(-1)!;
    expect(returned.expedition.siteId).toBe('B0');
    expect(journey).toMatchObject({ status: 'RETURNED', openingComplete: true });
    const heroId = returned.identity.protagonistId;
    const heroRecovery = journey.baseRecovery?.find(entry => entry.ownerId === heroId);
    expect(heroRecovery?.after).toEqual(returned.inventory.resourcesByOwner[heroId]);
    const result = page.getByRole('region', { name: '冒険の成果' });
    await expect(result).toBeVisible();
    await expect(result).toContainText('崩落街道を突破しました。');
    await expect(button(page, '次のエリアを選ぶ')).toBeVisible();
    await player.click(result.locator('[data-journey-detail] > summary'));
    await expect(result.locator('[data-base-recovered]')).toBeVisible();
    await expect(result.locator('[data-result-wallet]')).toContainText('収入 +' + journey.colGained + ' Col');
    for (const id of returned.ownership.ownedIds) {
      await expect(result).toContainText(returned.actors.undeadById[id].name);
    }
    expect(await durable(page)).toBe(returnedRaw);
    await page.screenshot({ path: info.outputPath('return-results.png') });
    await player.click(button(page, '次のエリアを選ぶ'));
    await expect(page.locator('[data-map-level="region"] [data-map-destination="OLD_SLUICE"]')).toBeVisible();
    await expect(page.locator('[data-map-level="region"] [data-route-choice="campaign-enter"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'エリアに入る', exact: true })).toBeDisabled();
    expect(await durable(page)).toBe(returnedRaw);
    await player.click(tab(page, '依頼'));
    await player.select('依頼のカテゴリ', { label: '見聞きした物語' });
    await player.click(run(page, 'open-story'));
    await reload('物語の途中', button(page, '一覧へ戻る'));
    await player.click(button(page, '一覧へ戻る'));
    await player.click(tab(page, '拠点'));
    await expect(page.locator('main[data-screen="home"]')).toBeVisible({ timeout: 30000 });
    await player.click(button(page, '今回の成果・消耗を確認'));
    await player.click(result.locator('[data-journey-detail] > summary'));
    await player.click(result.locator('[data-result-go="formation"]'));
    await player.click(button(page, '出撃から外す').first());
    await player.click(button(page, '出撃に加える'));

    player.section = 'redeploy';
    await player.click(tab(page, '探索'));
    await player.explore('D1_ENTRY');
    await reload('再出撃後', page.locator('[data-screen="explore"]'));
    const raw = await durable(page), final = decodeNecromanceSave(raw);
    const battles = Object.values(final.story!.encounters);
    expect(final.story!.results.NBO_RETURN).toBeTruthy();
    expect(final.expedition.siteId).toBe('D1_ENTRY');
    expect(final.expedition.id).not.toBeNull();
    expect(final.progression.formLearning).toBeNull();
    expect(final.ownership.ownedIds).toHaveLength(route.branch ? 2 : 1);
    expect(new Set(final.ownership.deployedIds)).toEqual(new Set(final.ownership.ownedIds));
    expect(battles).toHaveLength(4 + growthSorties + guardianRecoveries * 2);
    expect(battles.filter(battle => battle.definitionId === 'NBO_ENCOUNTER_SHELL')).toHaveLength(1);
    expect(battles.filter(battle=>battle.outcome==='DEFEAT')).toHaveLength(guardianRecoveries);
    expect(battles.every(battle=>battle.outcome==='VICTORY'||battle.definitionId==='NBO_ENCOUNTER_GUARDIAN'&&battle.outcome==='DEFEAT')).toBe(true);
    expect(battles.at(-1)!.outcome).toBe('VICTORY');
    expect(final.receipts.initial.purpose).toBeUndefined();
    expect(final.receipts.commands.every(command => command.producerId === 'OPENING_UI' && !command.operation.kind.startsWith('AUDIT_'))).toBe(true);
    expect(final.receipts.commands.slice(returned.receipts.commands.length).some(command => command.operation.kind === 'RECOVER')).toBe(false);
    expect(errors).toEqual([]);
    const actions = final.receipts.commands.map(command => command.operation.kind);
    const repeats = [...new Set(actions)].map(kind => ({ kind, count: actions.filter(action => action === kind).length }));
    const browserInputs = player.inputs.filter(input => input.kind === 'click' || input.kind === 'select').length;
    summary = {
      scope: 'SCRIPTED_VISIBLE_INPUTS_NORMAL_START_NOT_HUMAN_REVIEW', route: route.id, viewport: size,
      seed: final.receipts.initial.seed, worldId: final.worldId, rulesetVersion: final.rules.rulesetVersion,
      guardianRecoveries, preparationRevisits:guardianRecoveries, browserInputs, clickInputs: player.inputs.filter(input => input.kind === 'click').length,
      selectInputs: player.inputs.filter(input => input.kind === 'select').length, reloads: checkpoints,
      elapsedMs: Math.round(performance.now() - player.started), commandCount: actions.length,
      automaticAdvances: actions.filter(action => action === 'ADVANCE').length,
      repeatedCommands: repeats, battles: battles.map(battle => ({ id: battle.definitionId, outcome: battle.outcome })),
      combatInputs: actions.filter(action => action.startsWith('ACT')).length,
      owned: final.ownership.ownedIds.length, deployed: final.ownership.deployedIds.length,
      returned: true, returnResults: { id: journey.id, revision: returned.revision, digest: sha256(returnedRaw),
        colGained: journey.colGained, baseRecovery: journey.baseRecovery },
      redeployedSite: final.expedition.siteId, checkpointDigest: sha256(raw), errors,
      notExecuted: ['First-time human play', 'Physical device', 'Story acquisition of form']
    };
    await writeFile(info.outputPath('checkpoint.json'), raw + '\n');
    await writeFile(info.outputPath('commands.json'), JSON.stringify({ initial: final.receipts.initial, commands: final.receipts.commands }, null, 2) + '\n');
    await page.screenshot({ path: info.outputPath('redeployed.png') });
    if (!route.branch) {
      await player.explore('return');
      await player.click(tab(page, '探索'));
      await openNextArea(player);
      await expect(page.getByRole('region', { name: '旧水門跡の区画タイル' })).toBeVisible();
      expect(decodeNecromanceSave(await durable(page)).campaign?.active).toBe(false);
    }
    await page.waitForTimeout(700);
  } finally {
    try{await writeFile(info.outputPath('last-save.json'),await durable(page));await page.screenshot({path:info.outputPath('last-frame.png')});}catch{}
    await writeFile(info.outputPath('input-log.json'), JSON.stringify(player.inputs, null, 2) + '\n');
    await context.close();
    await video.saveAs(info.outputPath('journey.webm'));
    await video.delete();
  }
  await writeFile(info.outputPath('journey.json'), JSON.stringify(summary, null, 2) + '\n');
});

async function openNextArea(player: VisiblePlayer) {
  const { page } = player;
  const regions = page.locator('[data-map-level="world"] [data-map-region]');
  if (await regions.count()) await player.click(regions.first());
  await expect(button(page, '幽霊都市への連絡路を開く')).toHaveCount(0);
  await expect(page.locator('[data-route-choice="campaign-enter"]')).toHaveCount(0);
  await expect(page.locator('[data-map-destination="OLD_SLUICE"]')).toBeVisible();
  await player.explore('OLD_SLUICE');
}
