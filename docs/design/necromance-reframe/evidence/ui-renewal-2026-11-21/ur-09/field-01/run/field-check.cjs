const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, expect, webkit } = require('@playwright/test');

async function main() {
  const [origin, output, engine] = process.argv.slice(2);
  await fs.mkdir(output);
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const audit = await import(pathToFileURL(path.resolve('packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js')).href);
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
    const fieldView = root.getByRole('region', { name: '冒険の状況', exact: true });
    const field = root.getByRole('region', { name: '現地の風景', exact: true });
    const foot = root.locator('.nb-frame-footer');
    const route = id => field.locator(`[data-route-choice="${id}"]`);
    const choice = id => root.locator(`[data-route-choice="${id}"]`);
    const phase = value => root.locator(`[data-phase="${value}"]`);
    const mapButton = fieldView.getByRole('button', { name: 'マップ', exact: true });
    const map = root.getByRole('dialog', { name: '確認済みの地図と帰路' });
    const saveRaw = () => page.evaluate(database => new Promise((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('save', 'readonly');
        const request = tx.objectStore('save').get('current');
        tx.oncomplete = () => { db.close(); resolve(request.result.current); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    }), runtime.NECROMANCE_DATABASE);
    const save = async () => runtime.decodeNecromanceSave(await saveRaw());
    async function scene(site) {
      await expect(field).toHaveAttribute('data-field-site', site);
      const state = await save();
      assert.equal(state.expedition.siteId, site);
      return state;
    }
    async function capture(name, allTargetsVisible = true) {
      const overflow = await stage.evaluate(el => {
        if (el.scrollWidth <= el.clientWidth) return [];
        const edge = el.getBoundingClientRect().right;
        return [el.scrollWidth, el.clientWidth, ...Array.from(el.querySelectorAll('*'))
          .filter(child => child.getBoundingClientRect().right > edge + 1)
          .map(child => [child.tagName, child.getAttribute('class')])];
      });
      assert.deepEqual(overflow, [], name);
      const footer = await foot.boundingBox();
      const controls = field.locator('button:enabled').or(fieldView.locator('[data-open-known-map], [data-route-choice="return"]:enabled'));
      for (const target of await controls.all()) {
        const box = await target.boundingBox();
        assert(box && box.width >= 44 && box.height >= 44, name);
        if (allTargetsVisible) assert(box.y >= 0 && box.y + box.height <= footer.y, name);
      }
      await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
    }
    async function finishBattle() {
      for (let steps = 0; steps < 36; steps++) {
        if (await fieldView.isVisible()) return;
        await phase('WAITING_INPUT').or(fieldView).first().waitFor();
        const state = JSON.parse(await saveRaw());
        if (state.combat.phase === 'SETTLED') return;
        const operation = audit.chooseOpeningAuditInput(state);
        assert.equal(operation.kind, 'ACT_TACTICAL');
        await root.locator(`[data-command="${operation.abilityId}"]`).tap();
        await expect.poll(async () => JSON.parse(await saveRaw()).revision).toBeGreaterThan(state.revision);
      }
      throw new Error('Opening battle did not settle');
    }

    await page.goto(new URL('/necromance-opening.html', origin).href);
    await root.locator('[data-start]').tap();
    await root.locator('[data-hub-action="descent"]').tap();
    await choice('begin').tap();
    await choice('D1_ENTRY').tap();
    await root.getByRole('button', { name: '出発する', exact: true }).tap();
    const entry = await scene('D1_ENTRY');
    const before = await saveRaw();
    await capture('entrance-320');
    await field.tap({ position: { x: 150, y: 12 } });
    assert.equal(await saveRaw(), before);
    await mapButton.tap();
    await map.waitFor();
    assert.match(await map.textContent(), /現在地\s*王都の入口/);
    assert.doesNotMatch(await map.textContent(), /崩落した街道|灯の浮かぶ回廊/);
    assert.equal(await saveRaw(), before);
    await page.keyboard.press('Escape');
    await expect(map).toHaveCount(0);
    await expect(mapButton).toBeFocused();
    assert.equal(await saveRaw(), before);
    checks.push('empty-ground-and-local-map-are-read-only');

    const monster = route('NBO_ENCOUNTER_FIRST');
    await expect(monster).toContainText('に近づく');
    await monster.tap();
    await phase('WAITING_INPUT').waitFor();
    const encounter = await save();
    assert.equal(encounter.revision, entry.revision + 1);
    assert.deepEqual(encounter.receipts.commands.at(-1).operation, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' });
    assert.equal(await root.getByRole('dialog').count(), 0);
    checks.push('one-tap-on-the-visible-monster-enters-battle');

    await finishBattle();
    await fieldView.locator('[data-choice-kind="身体の扱い"]').first().waitFor();
    const won = await save();
    assert.equal(won.combat.outcome, 'VICTORY');
    assert.equal(won.expedition.siteId, 'D1_ENTRY');
    assert.equal(await field.count(), 0);
    const pending = won.ownership.opportunities.find(item => item.choice === null);
    assert(pending);
    const beforeReload = await saveRaw();
    await page.reload();
    await choice(pending.opportunityId + '_PASS').waitFor();
    assert.equal(await saveRaw(), beforeReload);
    await choice(pending.opportunityId + '_PASS').tap();
    await scene('D1_ENTRY');
    await expect(route('NBO_ENCOUNTER_FIRST')).toHaveCount(0);
    await expect(route('NBO_ENCOUNTER_WOLF_REVISIT')).toBeVisible();
    checks.push('victory-and-reload-return-to-the-same-site-with-one-unresolved-body');

    await route('D1_SAFE').tap();
    const atSafe = await scene('D1_SAFE');
    assert.equal(atSafe.expedition.location, 'SAFE');
    const safeRaw = await saveRaw();
    await page.reload();
    await scene('D1_SAFE');
    assert.equal(await saveRaw(), safeRaw);
    checks.push('reload-opens-a-visited-safe-point-at-its-own-scene');

    await route('D1_STREET').tap();
    const street = await scene('D1_STREET');
    const survey = field.getByRole('button', { name: /瓦礫を調べる/ });
    assert.equal(await route('D1_GATE').count(), 0);
    assert.equal(await route('D1_SIDE_SHELL').count(), 0);
    assert.equal(await route('D1_SIDE_WISP').count(), 0);
    await survey.tap();
    await route('D1_GATE').waitFor();
    const surveyed = await save();
    assert.equal(surveyed.revision, street.revision + 1);
    assert.deepEqual(surveyed.receipts.commands.at(-1).operation, { kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
    assert(surveyed.story.facts.NBO_STREET_SURVEYED);
    const visiblePaths = await field.locator('[data-field-marker="path"] [data-route-choice]').evaluateAll(elements =>
      elements.map(element => element.dataset.routeChoice).sort());
    assert.deepEqual(visiblePaths, runtime.getNecromanceOpeningProgress(surveyed).moves.map(move => move.id).sort());
    assert.deepEqual(visiblePaths, ['D1_GATE', 'D1_SAFE', 'D1_SIDE_SHELL', 'D1_SIDE_WISP']);
    await expect(route('D1_GATE')).toContainText('未踏');
    await expect(route('D1_SAFE')).toContainText('訪問済み');
    await capture('fork-320');
    await page.setViewportSize({ width: 390, height: 844 });
    await capture('fork-390');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    for (const target of await field.locator('button:enabled').all()) await target.click({ trial: true });
    await route('D1_GATE').scrollIntoViewIfNeeded();
    await capture('fork-320-text-200', false);
    assert.deepEqual(await save(), surveyed);
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    checks.push('survey-shows-only-the-four-runtime-paths-within-a-small-screen');

    const detailButton = field.getByRole('button', { name: '街道の奥への経路詳細' });
    await detailButton.tap();
    const gateDetail = root.getByRole('dialog', { name: '街道の奥' });
    await gateDetail.waitFor();
    assert.match(await gateDetail.textContent(), /崩落した街道/);
    assert.deepEqual(await save(), surveyed);
    await page.keyboard.press('Escape');
    await expect(gateDetail).toHaveCount(0);
    await expect(detailButton).toBeFocused();
    assert.deepEqual(await save(), surveyed);
    await route('D1_GATE').tap();
    const gate = await scene('D1_GATE');
    assert.equal(gate.revision, surveyed.revision + 1);
    assert.deepEqual(gate.receipts.commands.at(-1).operation, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
    checks.push('route-details-restore-the-same-sign-and-movement-commits-once');

    await route('NBO_ENCOUNTER_GUARDIAN').tap();
    await phase('WAITING_INPUT').waitFor();
    await root.locator('[data-command="retreat"]').tap();
    await scene('D1_GATE');
    const retreated = await save();
    assert.equal(retreated.combat.outcome, 'RETREAT');
    assert.equal(retreated.ownership.opportunities.filter(item => item.choice === null).length, 0);
    assert.deepEqual(errors, []);
    checks.push('retreat-follows-the-saved-field-location-without-a-victory-choice');

    const report = { passed: true, engine, checks, errors, revisions: {
      entry: entry.revision, encounter: encounter.revision, victory: won.revision, safe: atSafe.revision,
      surveyed: surveyed.revision, gate: gate.revision, retreated: retreated.revision,
    } };
    await fs.writeFile(path.join(output, 'field-check.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
