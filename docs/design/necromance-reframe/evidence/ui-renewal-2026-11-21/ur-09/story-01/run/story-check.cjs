const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, expect, webkit } = require('@playwright/test');

async function main() {
  const [origin, output, engine] = process.argv.slice(2);
  await fs.mkdir(output);
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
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
    const act = id => root.locator(`[data-run="${id}"]`);
    const local = act('local-story');
    const close = act('close-story');
    const next = act('next-story');
    const dialogue = root.locator('[data-dialogue-view="scene"]');
    const record = root.locator('[data-dialogue-view="record"]');
    const current = root.locator('[data-current-story-line]');
    const journal = root.getByRole('button', { name: '物語の記録', exact: true });
    const list = root.getByRole('combobox', { name: '見聞きした物語', exact: true });

    const raw = () => page.evaluate(database => new Promise((resolve, reject) => {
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
    const saved = async () => runtime.decodeNecromanceSave(await raw());
    const narrative = save => save.presentation.narrative;
    const projection = save => runtime.projectNecromanceStory(save, 'HISTORY');
    function sameGame(before, after) {
      const parts = ({ revision, receipts, presentation: { narrative, ...presentation }, ...game }) => ({ ...game, presentation });
      assert.deepEqual(parts(after), parts(before));
    }
    async function capture(name) {
      assert(await stage.evaluate(el => el.scrollWidth <= el.clientWidth), name);
      for (const button of [close, next]) {
        const box = await button.boundingBox();
        assert(box && box.width >= 44 && box.height >= 44 && box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1, name);
      }
      await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
    }
    async function line(entry, index) {
      await expect(current).toContainText(entry.pages[index].text);
      const state = await saved();
      assert.deepEqual(narrative(state).cursor, { entryId: entry.entryId, pageIndex: index });
      return state;
    }

    await page.goto(new URL('/necromance-opening.html', origin).href);
    await root.locator('[data-start]').tap();
    await expect(local).toHaveText('序章を読む');
    await expect(root.locator('[data-hub-action="descent"]')).toBeEnabled();
    const initial = await saved();
    assert.equal(initial.revision, 0);
    const [intro] = projection(initial).entries;
    assert.equal(intro.sceneId, 'NBO_TEXT_BEGIN');
    await local.tap();
    await expect(dialogue).toHaveAttribute('data-screen', 'home');
    const opened = await line(intro, 0);
    sameGame(initial, opened);
    assert.equal(opened.revision, initial.revision + 1);
    assert(runtime.projectNecromanceWorld(opened).pauseReasons.includes('READING'));
    const firstRaw = await raw();
    await current.tap();
    const box = await current.boundingBox();
    await page.mouse.move(box.x + 16, box.y + 14);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    assert.equal(await raw(), firstRaw);
    await capture('prologue-320');
    checks.push('explicit-opening-displays-the-observed-prologue-over-the-hub-without-moving');

    await next.tap();
    await line(intro, 1);
    await next.tap();
    const halfway = await line(intro, 2);
    assert.deepEqual(narrative(halfway).seenPages[intro.entryId], [0, 1, 2]);
    assert.equal(await dialogue.locator('.nc-story-line').count(), 3);
    assert.equal(await dialogue.locator('.nc-hero-portrait').count(), 1);
    await expect(current).toHaveAttribute('data-story-role', 'COMPANION_SOUL');
    await expect(current.locator('strong')).toHaveText(intro.pages[2].speaker);
    sameGame(initial, halfway);
    await page.setViewportSize({ width: 390, height: 844 });
    await capture('companion-390');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    await current.scrollIntoViewIfNeeded();
    await capture('companion-320-text-200');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    checks.push('the-conversation-retains-prior-lines-and-the-companion-is-a-speaker');

    await close.tap();
    await expect(local).toHaveText('会話の続きを聞く');
    await expect(local).toBeFocused();
    const closed = await saved();
    assert.equal(narrative(closed).cursor, null);
    assert.equal(narrative(closed).resumePages[intro.entryId], 2);
    assert(!runtime.projectNecromanceWorld(closed).pauseReasons.includes('READING'));
    sameGame(initial, closed);
    await local.tap();
    await line(intro, 2);
    const durable = await raw();
    await page.reload();
    await expect(dialogue).toHaveAttribute('data-screen', 'home');
    await line(intro, 2);
    assert.equal(await raw(), durable);
    checks.push('close-reopen-and-reload-restore-the-canonical-line-in-the-hub');

    await root.locator('[data-session-settings]').tap();
    const resume = root.getByRole('button', { name: '冒険を再開', exact: true });
    await resume.waitFor();
    const paused = await saved();
    assert.deepEqual(runtime.projectNecromanceWorld(paused).pauseReasons, ['MANUAL', 'READING']);
    await resume.tap();
    await expect(resume).toHaveCount(0);
    const resumed = await line(intro, 2);
    assert.deepEqual(runtime.projectNecromanceWorld(resumed).pauseReasons, ['READING']);
    sameGame(initial, resumed);
    checks.push('manual-pause-and-reading-pause-can-be-released-independently');

    await next.tap();
    await line(intro, 3);
    await expect(next).toHaveText('読み終える');
    await next.tap();
    await expect(dialogue).toHaveCount(0);
    await journal.tap();
    await expect(list).toHaveValue(intro.entryId);
    assert.equal(await list.locator('option').count(), 1);
    const finished = await saved();
    assert(projection(finished).entries[0].read);
    assert(!projection(finished).entries[0].skipped);
    sameGame(initial, finished);
    const beforeTranscript = await raw();
    await root.getByText('記録を読み返す', { exact: true }).tap();
    const transcript = root.locator('[data-story-transcript][open]');
    assert.deepEqual(await transcript.locator('.nc-story-line p').allTextContents(), intro.pages.map(line => line.text));
    assert.equal(await raw(), beforeTranscript);
    await page.screenshot({ path: path.join(output, 'journal-320.png'), animations: 'disabled' });
    await act('open-story').tap();
    await expect(record).toBeVisible();
    const replayed = await line(intro, 0);
    sameGame(initial, replayed);
    await page.reload();
    await expect(record).toBeVisible();
    await close.tap();
    await expect(list).toHaveValue(intro.entryId);
    await expect(act('open-story')).toBeFocused();
    checks.push('the-journal-shows-only-observed-scenes-and-a-read-only-continuous-transcript');

    await root.locator('nav [data-tab="home"]').tap();
    await root.locator('[data-hub-action="descent"]').tap();
    await root.locator('[data-route-choice="begin"]').tap();
    await root.locator('[data-map-destination="D1_ENTRY"]').tap();
    await root.getByRole('button', { name: '出発する', exact: true }).tap();
    await root.locator('[data-field-site="D1_ENTRY"]').waitFor();
    const arrived = await saved();
    const observed = projection(arrived).entries.find(entry => entry.sceneId === 'NBO_TEXT_EDGE');
    assert(observed);
    await local.tap();
    await expect(dialogue).toHaveAttribute('data-screen', 'explore');
    await expect(dialogue.locator('[data-scene-theme="ruins"]')).toBeVisible();
    await line(observed, 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await capture('field-conversation-390');
    await page.reload();
    await expect(dialogue).toHaveAttribute('data-screen', 'explore');
    await line(observed, 0);
    await close.tap();
    await root.locator('[data-field-site="D1_ENTRY"]').waitFor();
    const backInField = await saved();
    sameGame(arrived, backInField);
    assert.equal(backInField.combat, null);
    assert.equal(narrative(backInField).cursor, null);
    checks.push('newly-observed-field-dialogue-resumes-at-the-field-and-returns-without-an-encounter');

    await journal.tap();
    await expect(list).toHaveValue(observed.entryId);
    await act('skip-story').tap();
    await expect(act('open-story')).toHaveText('会話を最初から見る');
    const skipped = await saved();
    assert(projection(skipped).entries.find(entry => entry.entryId === observed.entryId).skipped);
    assert(!projection(skipped).entries.find(entry => entry.entryId === intro.entryId).skipped);
    sameGame(arrived, skipped);
    checks.push('skipping-marks-only-the-selected-observed-entry-and-keeps-game-state');

    assert.deepEqual(errors, []);
    const report = { passed: true, engine, checks, errors, revisions: {
      initial: initial.revision, prologueOpened: opened.revision, prologueClosed: closed.revision,
      journalFinished: finished.revision, arrived: arrived.revision, fieldClosed: backInField.revision,
    } };
    await fs.writeFile(path.join(output, 'story-check.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
