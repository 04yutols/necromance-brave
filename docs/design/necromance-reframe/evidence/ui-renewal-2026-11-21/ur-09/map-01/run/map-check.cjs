const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, expect, webkit } = require('@playwright/test');

async function main() {
  const [origin, output, engine] = process.argv.slice(2);
  const url = new URL('/necromance-opening.html', origin).href;
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const audit = await import(pathToFileURL(path.resolve('packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js')).href);
  await fs.mkdir(output);
  const browser = await { chromium, webkit }[engine].launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    const errors = [];
    const checks = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const draw = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = array => {
        if (array instanceof Uint32Array && array.length === 1) { array[0] = 42; return array; }
        return draw(array);
      };
    });
    const root = page.locator('#nb-opening');
    const stage = root.locator('[data-opening-stage]');
    const stageScreen = id => root.locator(`[data-screen="${id}"]`);
    const openMap = () => stageScreen('home').getByRole('button', { name: 'マップ', exact: true }).tap();
    const map = root.getByRole('region', { name: 'マップ', exact: true });
    const selection = map.getByRole('region', { name: '選んだ行き先', exact: true });
    const entry = map.locator('[data-map-destination="D1_ENTRY"]');
    const depart = root.getByRole('button', { name: '出発する', exact: true });
    const back = root.getByRole('button', { name: 'マップへ戻る', exact: true });
    const choose = id => root.locator(`[data-route-choice="${id}"]`).tap();

    const saved = () => page.evaluate(database => new Promise((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('save', 'readonly');
        const request = tx.objectStore('save').get('current');
        tx.oncomplete = () => { db.close(); resolve(request.result.current); };
        tx.onerror = () => reject(tx.error);
      };
    }), runtime.NECROMANCE_DATABASE);
    const game = async () => runtime.decodeNecromanceSave(await saved());
    async function capture(name, button) {
      const bounds = await button.boundingBox();
      assert(bounds && bounds.height >= 44 && bounds.y >= 0 && bounds.y + bounds.height <= page.viewportSize().height + 1, name);
      assert(await stage.evaluate(el => el.scrollWidth <= el.clientWidth), name);
      assert(await root.locator('.nb-frame-header').evaluate(header => {
        const items = Array.from(header.children, element => element.getBoundingClientRect());
        return items.every((a, index) => items.slice(index + 1).every(b =>
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
      }), name);
      await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
    }
    async function finishBattle() {
      for (let steps = 0; steps < 36; steps++) {
        await root.locator('[data-phase="WAITING_INPUT"]').or(stageScreen('explore')).first().waitFor();
        const state = JSON.parse(await saved());
        if (state.combat.phase === 'SETTLED') {
          assert.equal(state.combat.outcome, 'VICTORY');
          return;
        }
        const operation = audit.chooseOpeningAuditInput(state);
        assert.equal(operation.kind, 'ACT_TACTICAL');
        await root.locator(`[data-command="${operation.abilityId}"]`).tap();
        await expect.poll(async () => JSON.parse(await saved()).revision).toBeGreaterThan(state.revision);
      }
      throw new Error('First battle did not settle');
    }

    await page.goto(url);
    await root.locator('[data-start]').tap();
    await stageScreen('home').waitFor();
    await capture('hub-320', stageScreen('home').getByRole('button', { name: 'マップ', exact: true }));
    const atHub = await saved();
    await openMap();
    await map.waitFor();
    assert.equal(await saved(), atHub);
    assert.equal(await map.locator('[data-map-destination]').count(), 0);
    await choose('begin');
    await entry.waitFor();
    assert(await depart.isDisabled());
    assert.match(await entry.textContent(), /未踏/);
    assert.equal(await map.locator('[data-map-destination]').count(), 1);
    const beforeSelecting = await saved();
    await entry.tap();
    assert.equal(await entry.getAttribute('aria-pressed'), 'true');
    assert.match(await selection.textContent(), /危険\s*未確認/);
    assert.match(await selection.textContent(), /主人公のみ/);
    assert.equal(await saved(), beforeSelecting);
    await capture('map-320', depart);
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    await capture('map-320-text-200', depart);
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    checks.push('hub-and-map-browsing-are-read-only-and-unrevealed-routes-stay-hidden');
    checks.push('departure-remains-visible-with-200-percent-text-at-320');

    await map.getByRole('button', { name: '武具・道具', exact: true }).tap();
    await stageScreen('prep').waitFor();
    assert.equal(await stageScreen('prep').getByRole('combobox', { name: '準備のカテゴリ', exact: true }).inputValue(), 'equipment');
    await back.tap();
    assert.equal(await entry.getAttribute('aria-pressed'), 'true');
    assert(await entry.evaluate(el => document.activeElement === el));
    assert.equal(await saved(), beforeSelecting);
    checks.push('equipment-browsing-returns-to-the-same-destination-and-focus');

    await depart.tap();
    await stageScreen('explore').locator('[data-route-choice="NBO_ENCOUNTER_FIRST"]').waitFor();
    const after = await game();
    const initial = runtime.decodeNecromanceSave(beforeSelecting);
    assert.equal(after.expedition.siteId, 'D1_ENTRY');
    assert.equal(after.revision, initial.revision + 1);
    assert.deepEqual(after.receipts.commands.at(-1).operation, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    assert.equal(after.combat, null);
    await page.reload();
    await stageScreen('explore').locator('[data-route-choice="NBO_ENCOUNTER_FIRST"]').waitFor();
    assert.deepEqual(await game(), after);
    checks.push('one-confirmed-departure-persists-across-reload');

    await choose('NBO_ENCOUNTER_FIRST');
    await root.locator('[data-phase="WAITING_INPUT"]').waitFor();
    await finishBattle();
    const victory = await game();
    const opportunity = victory.ownership.opportunities.find(item => item.choice === null);
    assert(opportunity);
    const bodyChoices = root.locator('[data-choice-kind="身体の扱い"]');
    const footerBounds = await root.locator('.nb-frame-footer').boundingBox();
    assert.equal(await bodyChoices.count(), 3);
    for (const bodyChoice of await bodyChoices.all()) {
      const bounds = await bodyChoice.boundingBox();
      assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= footerBounds.y);
    }
    await capture('field-body-320', bodyChoices.last());
    checks.push('the-three-body-choices-fit-on-the-field-screen-at-320');
    await choose(opportunity.opportunityId + '_ACQUIRE');
    await root.locator('[data-route-choice="return"]').waitFor();
    const field = await saved();
    await root.locator('nav [data-tab="home"]').tap();
    await stageScreen('home').getByRole('heading', { name: '現在は遠征中です', exact: true }).waitFor();
    assert.equal(await stageScreen('home').getByRole('button', { name: 'マップ', exact: true }).count(), 0);
    assert.equal(await saved(), field);
    await root.getByRole('button', { name: '拠点へ帰還する', exact: true }).tap();
    await stageScreen('home').getByRole('button', { name: 'マップ', exact: true }).waitFor();
    const returned = await game();
    assert.equal(returned.expedition.siteId, 'B0');
    assert.deepEqual(returned.receipts.commands.at(-1).operation, { kind: 'RETURN' });
    checks.push('viewing-the-hub-from-the-field-is-distinct-from-returning');

    await page.setViewportSize({ width: 390, height: 844 });
    await openMap();
    assert.match(await entry.textContent(), /訪問済み/);
    await entry.tap();
    assert.match(await selection.textContent(), /魔狼との遭遇を確認済み/);
    await map.getByRole('button', { name: '死霊の編成', exact: true }).tap();
    await stageScreen('roster').waitFor();
    const individualId = returned.ownership.ownedIds[0];
    assert(individualId);
    await root.locator(`[data-roster-inspect="${individualId}"]`).tap();
    const add = root.locator(`[data-roster-action="add"][data-actor-id="${individualId}"]`);
    if (await add.count()) await add.tap();
    else {
      await root.locator(`[data-roster-action="remove"][data-actor-id="${individualId}"]`).tap();
      await add.tap();
    }
    await add.waitFor({ state: 'detached' });
    const prepared = await game();
    assert.deepEqual(prepared.ownership.deployedIds, [individualId]);
    assert.notEqual(prepared.revision, returned.revision);
    const preparedRecord = await saved();
    await back.tap();
    assert.match(await selection.textContent(), new RegExp(prepared.actors.undeadById[individualId].name));
    assert.equal(await entry.getAttribute('aria-pressed'), 'true');
    assert.equal(await saved(), preparedRecord);
    await capture('map-390-prepared', depart);
    await depart.tap();
    await root.locator('[data-route-choice="NBO_ENCOUNTER_WOLF_REVISIT"]').waitFor();
    const second = await game();
    assert.deepEqual(second.ownership.deployedIds, [individualId]);
    assert.equal(second.revision, prepared.revision + 1);
    assert.deepEqual(second.receipts.commands.at(-1).operation, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    checks.push('formation-commit-updates-the-selected-map-and-keeps-the-same-individual-on-departure');

    assert.deepEqual(errors, []);
    const report = { passed: true, engine, checks, errors, revisions: {
      firstDeparture: after.revision, returned: returned.revision, prepared: prepared.revision, secondDeparture: second.revision,
    }};
    await fs.writeFile(path.join(output, 'map-check.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
