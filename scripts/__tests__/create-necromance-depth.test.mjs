import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI_PATH = resolve('scripts/create-necromance-depth.mjs');
const DEPTHS_INDEX = resolve('packages/cardinal-engine/src/execution/depths/index.ts');
const PROVENANCE_PATH = resolve('docs/specs/necromance_provenance_registry.json');

const HAS_PILLOW = spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }).status === 0;
const assetsTest = HAS_PILLOW ? test : (name, fn) => test(name, { skip: 'python3/Pillow not available in this environment' }, fn);

function runCli(args, env) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
  });
}

test('validateDepthDefinitionShape enforces unnamed unexplored slots, unlock kinds, and text governance', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const depth1 = engine.getRegisteredDepth(1);
  assert.ok(depth1, 'DEPTH_1 should be registered');
  assert.equal(engine.validateDepthDefinitionShape(depth1).valid, true);

  // Unexplored slot (regionId: null) must not carry a name or preview
  const leakedName = structuredClone(depth1);
  leakedName.map.slots[1] = { ...leakedName.map.slots[1], regionId: null, label: '秘密の町' };
  const leakedResult = engine.validateDepthDefinitionShape(leakedName);
  assert.equal(leakedResult.valid, false);
  assert.ok(leakedResult.errors.some(e => e.includes('must not define label')));

  // Emoji rejection
  const emojiLabel = structuredClone(depth1);
  emojiLabel.label = '深度1\u{1F525}';
  const emojiResult = engine.validateDepthDefinitionShape(emojiLabel);
  assert.equal(emojiResult.valid, false);
  assert.ok(emojiResult.errors.some(e => e.includes('must not contain emojis')));

  // Unexplored slot (regionId: null) cannot set planned: true
  const plannedNull = structuredClone(depth1);
  plannedNull.map.slots[1] = { ...plannedNull.map.slots[1], regionId: null, planned: true };
  const plannedNullResult = engine.validateDepthDefinitionShape(plannedNull);
  assert.equal(plannedNullResult.valid, false);
  assert.ok(plannedNullResult.errors.some(e => e.includes('cannot set planned: true when regionId is null')));

  // Depth > 1 cannot use INITIAL unlock
  const invalidDepth2 = structuredClone(depth1);
  invalidDepth2.depth = 2;
  invalidDepth2.depthId = 'DEPTH_2';
  invalidDepth2.definitionVersion = 'NB-DEPTH-2-1.0.0';
  const depth2Result = engine.validateDepthDefinitionShape(invalidDepth2);
  assert.equal(depth2Result.valid, false);
  assert.ok(depth2Result.errors.some(e => e.includes('cannot be INITIAL')));
});

test('DEPTH_1 definition matches registered runtime regions, depthBoss, levelCap, and skill schedule', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const depth1 = engine.getRegisteredDepth(1);
  assert.ok(depth1);

  const depth1Regions = engine.getRegisteredRegions().filter(entry => entry.region.depth === 1);
  assert.equal(depth1Regions.length, 3);
  for (const entry of depth1Regions) {
    const slot = depth1.map.slots.find(s => s.regionId === entry.region.regionId);
    assert.ok(slot, `slot missing for ${entry.region.regionId}`);
    assert.equal(slot.unlock?.kind, 'REGION_CLEAR');
    assert.equal(slot.unlock?.regionId, entry.region.unlock.requiresRegionClear);
  }

  const fpArea07 = engine.getRegisteredRegion('NR_STOPPED_FUNERAL_PROCESSION')?.areasById['STOPPED_FUNERAL_PROCESSION_AREA_07'];
  assert.ok(fpArea07?.depthBoss);
  assert.equal(depth1.depthBoss?.regionId, 'NR_STOPPED_FUNERAL_PROCESSION');
  assert.equal(depth1.depthBoss?.areaId, 'STOPPED_FUNERAL_PROCESSION_AREA_07');
  assert.equal(depth1.depthBoss?.encounterId, fpArea07.depthBoss.encounterId);
  assert.equal(depth1.depthBoss?.necromancyRate, fpArea07.depthBoss.bindingChanceBps / 10000);

  const latest = 'NB-SUPPLY-CONTACT-1.41.0';
  assert.equal(depth1.growth.levelCap, engine.getEditionLevelCap(latest));
  assert.equal(engine.equipmentSetForDepth(latest, 1), 'NRE_DEPTH_1');
  assert.equal(engine.equipmentSetForDepth(latest, 2), undefined);
  assert.deepEqual(engine.depthGrowthForVersion(latest), []);
  const expectedSkills = engine.necromanceSkillLearnSchedule(latest).map(({ level, abilityId }) => ({ level, abilityId }));
  assert.deepEqual(depth1.growth.skills, expectedSkills);
});

test('DEPTH_2 definition registers the four linked regions, separate boss and growth', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const depth2 = engine.getRegisteredDepth(2);
  assert.ok(depth2, 'DEPTH_2 should be registered');
  assert.equal(engine.validateDepthDefinitionShape(depth2).valid, true);
  assert.equal(depth2.map.slots.length, 4);
  assert.equal(depth2.map.slots[0].regionId, 'NR_BOTTOMLESS_WELL_TOWN');
  const latest = engine.NECROMANCE_LATEST_EXECUTION_VERSION;
  assert.equal(depth2.map.slots[0].unlock.kind, 'DEPTH_BOSS_VICTORY');
  for (const [index, slot] of depth2.map.slots.entries()) {
    const entry = engine.getRegisteredRegion(slot.regionId);
    assert.equal(slot.planned, undefined);
    assert.equal(entry.implementedAreaIds.length, 7);
    assert.equal(engine.getRegisteredRegionQuests(slot.regionId, latest).length, 6);
    assert.equal(entry.region.levelBand.entryLevel, 29 + index * 7);
    if (index) {
      const regionId = depth2.map.slots[index - 1].regionId;
      assert.deepEqual(slot.unlock, { kind: 'REGION_CLEAR', regionId });
      assert.deepEqual(slot.routeFrom, { kind: 'REGION', regionId });
      assert.equal(entry.region.unlock.requiresRegionClear, regionId);
    }
  }
  const area = engine.getRegisteredRegionArea(depth2.depthBoss.areaId).area;
  assert.equal(area.depthBoss.encounterId, 'ENC_BC_DEPTH_2_JUDGE');
  assert.equal(area.depthBoss.bindingChanceBps, 1000);
  assert.notEqual(area.boss.encounterId, area.depthBoss.encounterId);
  const depth3 = engine.getRegisteredDepth(3);
  assert.ok(depth3, 'DEPTH_3 should be registered');
  const depth4 = engine.getRegisteredDepth(4);
  assert.ok(depth4, 'DEPTH_4 should be registered');
  const depth5 = engine.getRegisteredDepth(5);
  assert.ok(depth5, 'DEPTH_5 should be registered');
  const depth6 = engine.getRegisteredDepth(6);
  assert.ok(depth6, 'DEPTH_6 should be registered');
  assert.equal(depth6.depthBoss.encounterId, 'ENC_RG_DEPTH_6_REGISTRAR');
  assert.equal(depth6.depthBoss.targetWinRate, 0.15);
  const depth7 = engine.getRegisteredDepth(7);
  assert.ok(depth7, 'DEPTH_7 should be registered');
  assert.equal(depth7.depthBoss.encounterId, 'ENC_CN_DEPTH_7_MOTHER');
  assert.equal(depth7.depthBoss.targetWinRate, 0.15);
  const depth8 = engine.getRegisteredDepth(8);
  assert.ok(depth8, 'DEPTH_8 should be registered');
  assert.equal(depth8.depthBoss.encounterId, 'ENC_DV_DEPTH_8_REQUISITION_OFFICER');
  assert.equal(depth8.depthBoss.targetWinRate, 0.15);
  const depth9 = engine.getRegisteredDepth(9);
  assert.ok(depth9, 'DEPTH_9 should be registered');
  assert.equal(depth9.depthBoss.encounterId, 'ENC_EC_DEPTH_9_SHADOW_KEEPER');
  assert.equal(depth9.depthBoss.targetWinRate, 0.15);
  const depth10 = engine.getRegisteredDepth(10);
  assert.ok(depth10, 'DEPTH_10 should be registered');
  assert.equal(depth10.depthBoss.encounterId, 'ENC_DB_DEPTH_10_BLOCKADE_WARDEN');
  assert.equal(depth10.depthBoss.targetWinRate, 0.12);
  assert.equal(engine.getEditionLevelCap(latest), 225);
  assert.equal(engine.equipmentSetForDepth(latest, 6), 'NRE_DEPTH_6');
  assert.equal(engine.equipmentSetForDepth(latest, 7), 'NRE_DEPTH_7');
  assert.equal(engine.equipmentSetForDepth(latest, 8), 'NRE_DEPTH_8');
  assert.equal(engine.equipmentSetForDepth(latest, 9), 'NRE_DEPTH_9');
  assert.equal(engine.equipmentSetForDepth(latest, 10), 'NRE_DEPTH_10');
  const trial = 'NB-SUPPLY-CONTACT-1.92.0';
  assert.equal(engine.getEditionLevelCap(trial), 120);
  assert.equal(engine.equipmentSetForDepth(latest, 1), 'NRE_DEPTH_1');
  assert.equal(engine.equipmentSetForDepth(latest, 2), 'NRE_DEPTH_2');
  assert.deepEqual(engine.depthGrowthForVersion(trial), [
    { depth: 2, ...depth2.growth },
    { depth: 3, ...depth3.growth },
    { depth: 4, ...depth4.growth },
    { depth: 5, ...depth5.growth },
  ]);
});

test('create-necromance-depth check --depth 2 passes all checks including rulesDigest invariance', () => {
  const res = runCli(['check', '--depth', '2', '--json']);
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const report = JSON.parse(res.stdout);
  assert.equal(report.valid, true);
  assert.equal(report.depthId, 'DEPTH_2');
  for (const item of report.checks) {
    assert.equal(item.status, 'PASS', `${item.id}: ${item.details.join('; ')}`);
  }
});

test('create-necromance-depth check --depth 1 passes all checks including rulesDigest invariance', () => {
  const res = runCli(['check', '--depth', '1', '--json']);
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const report = JSON.parse(res.stdout);
  assert.equal(report.valid, true);
  assert.equal(report.depthId, 'DEPTH_1');
  for (const item of report.checks) {
    assert.equal(item.status, 'PASS', `${item.id}: ${item.details.join('; ')}`);
  }
});

test('create-necromance-depth scaffold, register, and two-step undo round-trip cleanly on a new depth', () => {
  // Run against a scratch copy: mutating the real tree races the provenance
  // tests that scan the same source inventory in parallel.
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-cli-'));
  const scratchIndex = join(scratch, 'packages/cardinal-engine/src/execution/depths/index.ts');
  const scratchProv = join(scratch, 'docs/specs/necromance_provenance_registry.json');
  mkdirSync(dirname(scratchIndex), { recursive: true });
  mkdirSync(dirname(scratchProv), { recursive: true });
  copyFileSync(DEPTHS_INDEX, scratchIndex);
  copyFileSync(PROVENANCE_PATH, scratchProv);
  const env = { NB_DEPTH_CLI_ROOT: scratch };
  const run = args => runCli(args, env);
  const tempDepthDir = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-99');
  const beforeIndex = readFileSync(scratchIndex, 'utf8');
  const beforeProv = readFileSync(scratchProv, 'utf8');
  assert.equal(existsSync(tempDepthDir), false, 'depth-99 should not exist before test');

  try {
    // 1. scaffold dry-run writes nothing
    const dryScaffold = run([
      'scaffold', '--depth', '99',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
    ]);
    assert.equal(dryScaffold.status, 0, dryScaffold.stderr);
    assert.match(dryScaffold.stdout, /DRY RUN/);
    assert.equal(existsSync(tempDepthDir), false);

    // 2. scaffold --write creates unnamed unexplored slots
    const writeScaffold = run([
      'scaffold', '--depth', '99',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      '--write',
    ]);
    assert.equal(writeScaffold.status, 0, writeScaffold.stderr);
    const created = JSON.parse(readFileSync(resolve(tempDepthDir, 'depth.json'), 'utf8'));
    assert.equal(created.depthId, 'DEPTH_99');
    assert.equal(created.map.slots.length, 4);
    assert.ok(created.map.slots.every(s => s.regionId === null));
    assert.equal(created.growth.equipmentSet, null);

    // 3. register dry-run leaves index/provenance untouched
    const dryRegister = run(['register', '--depth', '99']);
    assert.equal(dryRegister.status, 0, dryRegister.stderr);
    assert.equal(readFileSync(scratchIndex, 'utf8'), beforeIndex);
    assert.equal(readFileSync(scratchProv, 'utf8'), beforeProv);

    // 4. register --write updates index + provenance + .register-state
    const writeRegister = run(['register', '--depth', '99', '--write']);
    assert.equal(writeRegister.status, 0, writeRegister.stderr);
    assert.match(readFileSync(scratchIndex, 'utf8'), /depthCli_depth_99/);
    assert.match(readFileSync(scratchProv, 'utf8'), /depth-99\/depth\.json/);

    // 5. undo (step 1: unregister)
    const undoReg = run(['undo', '--depth', '99', '--write']);
    assert.equal(undoReg.status, 0, undoReg.stderr);
    assert.equal(readFileSync(scratchIndex, 'utf8'), beforeIndex);
    assert.equal(readFileSync(scratchProv, 'utf8'), beforeProv);

    // 6. undo (step 2: remove unedited scaffold)
    const undoScaf = run(['undo', '--depth', '99', '--write']);
    assert.equal(undoScaf.status, 0, undoScaf.stderr);
    assert.equal(existsSync(tempDepthDir), false);
  } finally {
    if (existsSync(resolve(tempDepthDir, '.register-state'))) {
      run(['undo', '--depth', '99', '--write']);
    }
    if (existsSync(resolve(tempDepthDir, '.scaffold-state'))) {
      run(['undo', '--depth', '99', '--write']);
    }
    rmSync(scratch, { recursive: true, force: true });
  }
});

function makeSyntheticPng(outPath, mode = 'clean') {
  const py = `
import sys
from PIL import Image
out_path, mode = sys.argv[1], sys.argv[2]
im = Image.new('RGBA', (8, 8), (0, 0, 0, 0))
if mode == 'purple':
    for y in range(2, 6):
        for x in range(2, 6):
            im.putpixel((x, y), (140, 40, 200, 255))
elif mode == 'faint-purple':
    for y in range(1, 7):
        for x in range(1, 7):
            a = 128 if (x + y) % 2 == 0 else 255
            im.putpixel((x, y), (110, 96, 80, a))
    im.putpixel((0, 0), (42, 28, 56, 18))
elif mode == 'large':
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    for y in range(4, 28):
        for x in range(4, 28):
            im.putpixel((x, y), (110, 96, 80, 255))
else:
    for y in range(1, 7):
        for x in range(1, 7):
            a = 128 if (x + y) % 2 == 0 else 255
            im.putpixel((x, y), (110, 96, 80, a))
im.save(out_path, format='PNG')
`;
  const res = spawnSync('python3', ['-c', py, outPath, mode], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);
}

assetsTest('create-necromance-depth assets and undo-assets round-trip cleanly without a registered region', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-assets-'));
  const scratchIndex = join(scratch, 'packages/cardinal-engine/src/execution/depths/index.ts');
  const scratchProv = join(scratch, 'docs/specs/necromance_provenance_registry.json');
  const scratchArt = join(scratch, 'packages/ui-client/src/necromance/art/depthMapArtData.ts');
  const realArt = resolve('packages/ui-client/src/necromance/art/depthMapArtData.ts');
  mkdirSync(dirname(scratchIndex), { recursive: true });
  mkdirSync(dirname(scratchProv), { recursive: true });
  mkdirSync(dirname(scratchArt), { recursive: true });
  copyFileSync(DEPTHS_INDEX, scratchIndex);
  copyFileSync(PROVENANCE_PATH, scratchProv);
  copyFileSync(realArt, scratchArt);

  const pngDir = join(scratch, 'pngs');
  mkdirSync(pngDir, { recursive: true });
  const basePng = join(pngDir, 'base.png');
  const fogPng = join(pngDir, 'fog.png');
  makeSyntheticPng(basePng, 'clean');
  makeSyntheticPng(fogPng, 'clean');
  const manifestPath = join(pngDir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify({
    depthId: 'DEPTH_98',
    layers: { base: 'base.png', fog: 'fog.png' },
  }, null, 2));

  const env = { NB_DEPTH_CLI_ROOT: scratch };
  const run = args => runCli(args, env);
  const beforeArt = readFileSync(scratchArt, 'utf8');
  const tempDepthDir = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-98');

  try {
    // Scaffold a depth with no regions registered
    const scaf = run([
      'scaffold', '--depth', '98',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      '--write',
    ]);
    assert.equal(scaf.status, 0, scaf.stderr);

    // 1. dry-run does not mutate art file or write .assets-state
    const dry = run(['assets', '--depth', '98', '--from', manifestPath]);
    assert.equal(dry.status, 0, dry.stderr || dry.stdout);
    assert.match(dry.stdout, /DRY RUN/);
    assert.match(dry.stdout, /alphaExact=true/);
    assert.match(dry.stdout, /textContaminationCheck: skipped/);
    assert.equal(readFileSync(scratchArt, 'utf8'), beforeArt);
    assert.equal(existsSync(join(tempDepthDir, '.assets-state')), false);

    // 2. --write writes data:image/webp;base64,... and .assets-state
    const write = run(['assets', '--depth', '98', '--from', manifestPath, '--write']);
    assert.equal(write.status, 0, write.stderr || write.stdout);
    assert.match(write.stdout, /WRITE/);
    const updatedArt = readFileSync(scratchArt, 'utf8');
    assert.match(updatedArt, /"DEPTH_98"/);
    assert.match(updatedArt, /data:image\/webp;base64,/);
    assert.equal(existsSync(join(tempDepthDir, '.assets-state')), true);

    // 3. Re-running assets without undo-assets is rejected
    const dup = run(['assets', '--depth', '98', '--from', manifestPath]);
    assert.notEqual(dup.status, 0);
    assert.match(dup.stderr, /Already|already registered/);

    // 4. undo-assets dry-run preserves files
    const dryUndo = run(['undo-assets', '--depth', '98']);
    assert.equal(dryUndo.status, 0, dryUndo.stderr || dryUndo.stdout);
    assert.match(dryUndo.stdout, /DRY RUN/);
    assert.equal(readFileSync(scratchArt, 'utf8'), updatedArt);

    // 5. undo-assets --write restores exact original art file
    const doUndo = run(['undo-assets', '--depth', '98', '--write']);
    assert.equal(doUndo.status, 0, doUndo.stderr || doUndo.stdout);
    assert.equal(readFileSync(scratchArt, 'utf8'), beforeArt);
    assert.equal(existsSync(join(tempDepthDir, '.assets-state')), false);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

assetsTest('create-necromance-depth assets rejects purple-contaminated and alpha-mismatched PNGs', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-assets-reject-'));
  const scratchIndex = join(scratch, 'packages/cardinal-engine/src/execution/depths/index.ts');
  const scratchProv = join(scratch, 'docs/specs/necromance_provenance_registry.json');
  const scratchArt = join(scratch, 'packages/ui-client/src/necromance/art/depthMapArtData.ts');
  const realArt = resolve('packages/ui-client/src/necromance/art/depthMapArtData.ts');
  mkdirSync(dirname(scratchIndex), { recursive: true });
  mkdirSync(dirname(scratchProv), { recursive: true });
  mkdirSync(dirname(scratchArt), { recursive: true });
  copyFileSync(DEPTHS_INDEX, scratchIndex);
  copyFileSync(PROVENANCE_PATH, scratchProv);
  copyFileSync(realArt, scratchArt);

  const pngDir = join(scratch, 'pngs');
  mkdirSync(pngDir, { recursive: true });
  const purplePng = join(pngDir, 'purple.png');
  const cleanPng = join(pngDir, 'clean.png');
  makeSyntheticPng(purplePng, 'purple');
  makeSyntheticPng(cleanPng, 'clean');

  const purpleManifest = join(pngDir, 'manifest-purple.json');
  writeFileSync(purpleManifest, JSON.stringify({ base: 'purple.png' }));
  const cleanManifest = join(pngDir, 'manifest-clean.json');
  writeFileSync(cleanManifest, JSON.stringify({ base: 'clean.png' }));

  const env = { NB_DEPTH_CLI_ROOT: scratch };
  try {
    const scaf = runCli([
      'scaffold', '--depth', '97',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      '--write',
    ], env);
    assert.equal(scaf.status, 0, scaf.stderr);

    // 1. Purple contamination rejected
    const badPurple = runCli(['assets', '--depth', '97', '--from', purpleManifest, '--write'], env);
    assert.notEqual(badPurple.status, 0);
    assert.match(badPurple.stderr, /purple contamination detected/);

    // 2. Alpha mismatch rejected (simulated via PATH shim returning ALPHA_MISMATCH)
    const binDir = join(scratch, 'fakebin');
    mkdirSync(binDir, { recursive: true });
    const shim = join(binDir, 'python3');
    writeFileSync(shim, `#!/bin/sh
echo '{"ok":false,"error":"ALPHA_MISMATCH","layer":"base","width":8,"height":8,"decodedSize":[8,8],"mismatchedPixels":3}'
`);
    chmodSync(shim, 0o755);
    const badAlpha = runCli(['assets', '--depth', '97', '--from', cleanManifest, '--write'], {
      NB_DEPTH_CLI_ROOT: scratch,
      PATH: `${binDir}:${process.env.PATH ?? ''}`,
    });
    assert.notEqual(badAlpha.status, 0);
    assert.match(badAlpha.stderr, /alpha channel does not match/);
    assert.match(badAlpha.stderr, /3 mismatched pixels/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

assetsTest('create-necromance-depth assets accepts faint 1px purple, resize/quality options, and territory keys', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-assets-opts-'));
  const scratchIndex = join(scratch, 'packages/cardinal-engine/src/execution/depths/index.ts');
  const scratchProv = join(scratch, 'docs/specs/necromance_provenance_registry.json');
  const scratchArt = join(scratch, 'packages/ui-client/src/necromance/art/depthMapArtData.ts');
  const realArt = resolve('packages/ui-client/src/necromance/art/depthMapArtData.ts');
  mkdirSync(dirname(scratchIndex), { recursive: true });
  mkdirSync(dirname(scratchProv), { recursive: true });
  mkdirSync(dirname(scratchArt), { recursive: true });
  copyFileSync(DEPTHS_INDEX, scratchIndex);
  copyFileSync(PROVENANCE_PATH, scratchProv);
  copyFileSync(realArt, scratchArt);

  const pngDir = join(scratch, 'pngs');
  mkdirSync(pngDir, { recursive: true });
  makeSyntheticPng(join(pngDir, 'faint.png'), 'faint-purple');
  makeSyntheticPng(join(pngDir, 'large.png'), 'large');
  makeSyntheticPng(join(pngDir, 'cap.png'), 'clean');
  makeSyntheticPng(join(pngDir, 'road.png'), 'clean');

  const manifestPath = join(pngDir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify({
    depthId: 'DEPTH_96',
    layers: {
      route: 'faint.png',
      base: { path: 'large.png', width: 16, height: 16, quality: 82 },
      capitalTerritory: 'cap.png',
      roadTerritory: 'road.png',
    },
  }, null, 2));

  const env = { NB_DEPTH_CLI_ROOT: scratch };
  try {
    const scaf = runCli([
      'scaffold', '--depth', '96',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      '--write',
    ], env);
    assert.equal(scaf.status, 0, scaf.stderr);

    const dry = runCli(['assets', '--depth', '96', '--from', manifestPath], env);
    assert.equal(dry.status, 0, dry.stderr || dry.stdout);
    assert.match(dry.stdout, /route: 8x8 webp lossless .*purple=1, strongPurple=0/);
    assert.match(dry.stdout, /base: 16x16 webp q=82/);
    assert.match(dry.stdout, /capitalTerritory: 8x8 webp lossless/);
    assert.match(dry.stdout, /roadTerritory: 8x8 webp lossless/);
    assert.match(dry.stdout, /alphaExact=true/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('create-necromance-depth check mapLayout detects out-of-bounds pins, overlapping pins, entry overlap, and out-of-bounds territory', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-cli-layout-'));
  try {
    const depthPath = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-2/depth.json');
    const artPath = join(scratch, 'packages/ui-client/src/necromance/art/registeredRegionArt/NR_BOTTOMLESS_WELL_TOWN.json');
    const provPath = join(scratch, 'docs/specs/necromance_provenance_registry.json');
    mkdirSync(dirname(depthPath), { recursive: true });
    mkdirSync(dirname(artPath), { recursive: true });
    mkdirSync(dirname(provPath), { recursive: true });
    copyFileSync(PROVENANCE_PATH, provPath);
    const realDepth2 = resolve('packages/cardinal-engine/src/execution/depths/depth-2/depth.json');
    const original = JSON.parse(readFileSync(realDepth2, 'utf8'));
    writeFileSync(depthPath, JSON.stringify(original, null, 2) + '\n');

    const env = { NB_DEPTH_CLI_ROOT: scratch };
    const runCheckJson = () => {
      const res = runCli(['check', '--depth', '2', '--json'], env);
      const parsed = JSON.parse(res.stdout);
      const mapLayout = parsed.checks.find(c => c.id === 'mapLayout');
      return { res, mapLayout };
    };

    // 1. Out-of-bounds pin
    const oob = structuredClone(original);
    oob.map.slots[1].pin = { x: 1.2, y: 0.46 };
    writeFileSync(depthPath, JSON.stringify(oob, null, 2) + '\n');
    const oobOut = runCheckJson();
    assert.notEqual(oobOut.res.status, 0);
    assert.equal(oobOut.mapLayout.status, 'FAIL');
    assert.ok(oobOut.mapLayout.details.some(d => d.includes('out of bounds')));

    // 2. Overlapping pins (distance < 0.16)
    const overlap = structuredClone(original);
    overlap.map.slots[1].pin = { x: 0.25, y: 0.42 }; // near slot 1 (0.22, 0.4)
    writeFileSync(depthPath, JSON.stringify(overlap, null, 2) + '\n');
    const overlapOut = runCheckJson();
    assert.notEqual(overlapOut.res.status, 0);
    assert.equal(overlapOut.mapLayout.status, 'FAIL');
    assert.ok(overlapOut.mapLayout.details.some(d => d.includes('too close')));

    // 3. Entry and pin too close
    const entryOverlap = structuredClone(original);
    entryOverlap.map.slots[0].pin = { x: 0.56, y: 0.08 }; // near entry (0.56, 0.01)
    writeFileSync(depthPath, JSON.stringify(entryOverlap, null, 2) + '\n');
    const entryOut = runCheckJson();
    assert.notEqual(entryOut.res.status, 0);
    assert.equal(entryOut.mapLayout.status, 'FAIL');
    assert.ok(entryOut.mapLayout.details.some(d => d.includes('entry and') && d.includes('too close')));

    // 4. Out-of-bounds territory in registeredRegionArt/NR_BOTTOMLESS_WELL_TOWN.json
    writeFileSync(depthPath, JSON.stringify(original, null, 2) + '\n');
    writeFileSync(artPath, JSON.stringify({
      pin: { x: 0.22, y: 0.4 },
      territory: { x: -0.05, y: 0.36, width: 0.49 },
    }, null, 2) + '\n');
    const terrOut = runCheckJson();
    assert.notEqual(terrOut.res.status, 0);
    assert.equal(terrOut.mapLayout.status, 'FAIL');
    assert.ok(terrOut.mapLayout.details.some(d => d.includes('territory out of bounds')));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('create-necromance-depth add-region handles dry-run, write, planned toggle, order, overwrite, and depth mismatch', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-add-region-'));
  const env = { NB_DEPTH_CLI_ROOT: scratch };
  const run = args => runCli(args, env);
  const depth99Path = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-99/depth.json');
  const depth1Path = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-1/depth.json');

  try {
    mkdirSync(join(scratch, 'packages/cardinal-engine/src/execution/depths'), { recursive: true });
    // Prepare depth-99 via scaffold --write
    const scaf = run([
      'scaffold', '--depth', '99',
      '--requires-region', 'NR_STOPPED_FUNERAL_PROCESSION',
      '--requires-area', 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      '--write',
    ]);
    assert.equal(scaf.status, 0, scaf.stderr);
    const before99 = readFileSync(depth99Path, 'utf8');

    // 1. dry-run on slot 1 writes nothing and shows guidance
    const dry1 = run(['add-region', '--depth', '99', '--slot', '1', '--id', 'NR_TEST_UNREGISTERED_A']);
    assert.equal(dry1.status, 0, dry1.stderr);
    assert.match(dry1.stdout, /DRY RUN/);
    assert.match(dry1.stdout, /planned:\s+false -> true/);
    assert.match(dry1.stdout, /create-necromance-region\.mjs scaffold --id test-unregistered-a --name <name> --areas <count> --level-band <entry-cap> --depth 99 --requires-region-clear NR_STOPPED_FUNERAL_PROCESSION --write/);
    assert.match(dry1.stdout, /git checkout --/);
    assert.equal(readFileSync(depth99Path, 'utf8'), before99);

    // 2. --write on slot 1 inserts planned region inheriting depth.unlock + ENTRANCE
    const w1 = run(['add-region', '--depth', '99', '--slot', '1', '--id', 'NR_TEST_UNREGISTERED_A', '--write']);
    assert.equal(w1.status, 0, w1.stderr);
    const d99After1 = JSON.parse(readFileSync(depth99Path, 'utf8'));
    assert.equal(d99After1.map.slots[0].regionId, 'NR_TEST_UNREGISTERED_A');
    assert.equal(d99After1.map.slots[0].planned, true);
    assert.deepEqual(d99After1.map.slots[0].unlock, d99After1.unlock);
    assert.deepEqual(d99After1.map.slots[0].routeFrom, { kind: 'ENTRANCE' });

    // 3. Idempotent re-run on planned slot 1 with same unregistered ID makes no change
    const idem = run(['add-region', '--depth', '99', '--slot', '1', '--id', 'NR_TEST_UNREGISTERED_A', '--write']);
    assert.equal(idem.status, 0, idem.stderr);
    assert.match(idem.stdout, /\(no changes\)/);

    // 4. Overwriting planned slot 1 with a different ID fails
    const overwritePlanned = run(['add-region', '--depth', '99', '--slot', '1', '--id', 'NR_OTHER', '--write']);
    assert.notEqual(overwritePlanned.status, 0);
    assert.match(overwritePlanned.stderr, /overwriting is forbidden/);

    // 5. Skipping slot 2 and inserting into slot 3 fails
    const skip = run(['add-region', '--depth', '99', '--slot', '3', '--id', 'NR_TEST_UNREGISTERED_C', '--write']);
    assert.notEqual(skip.status, 0);
    assert.match(skip.stderr, /previous slot 2 is unexplored/);

    // 6. --write on slot 2 sets REGION_CLEAR and REGION referencing slot 1
    const w2 = run(['add-region', '--depth', '99', '--slot', '2', '--id', 'NR_TEST_UNREGISTERED_B', '--write']);
    assert.equal(w2.status, 0, w2.stderr);
    const d99After2 = JSON.parse(readFileSync(depth99Path, 'utf8'));
    assert.equal(d99After2.map.slots[1].regionId, 'NR_TEST_UNREGISTERED_B');
    assert.equal(d99After2.map.slots[1].planned, true);
    assert.deepEqual(d99After2.map.slots[1].unlock, { kind: 'REGION_CLEAR', regionId: 'NR_TEST_UNREGISTERED_A' });
    assert.deepEqual(d99After2.map.slots[1].routeFrom, { kind: 'REGION', regionId: 'NR_TEST_UNREGISTERED_A' });

    // 7. Depth mismatch (depth-1 registered region into depth-99) fails
    const mismatch = run(['add-region', '--depth', '99', '--slot', '3', '--id', 'NR_STOPPED_FUNERAL_PROCESSION', '--write']);
    assert.notEqual(mismatch.status, 0);
    assert.match(mismatch.stderr, /registered at depth 1, expected depth 99/);

    // 8. Clearing planned on a registered region at matching depth
    mkdirSync(dirname(depth1Path), { recursive: true });
    const d1Real = JSON.parse(readFileSync(resolve(process.cwd(), 'packages/cardinal-engine/src/execution/depths/depth-1/depth.json'), 'utf8'));
    const slotWithReg = d1Real.map.slots.find(s => s.regionId === 'NR_STOPPED_FUNERAL_PROCESSION');
    assert.ok(slotWithReg, 'expected NR_STOPPED_FUNERAL_PROCESSION in depth-1 depth.json');
    const d1Copy = structuredClone(d1Real);
    d1Copy.map.slots.find(s => s.regionId === 'NR_STOPPED_FUNERAL_PROCESSION').planned = true;
    writeFileSync(depth1Path, JSON.stringify(d1Copy, null, 2) + '\n');

    const clearPlan = run(['add-region', '--depth', '1', '--slot', String(slotWithReg.slotIndex), '--id', 'NR_STOPPED_FUNERAL_PROCESSION', '--write']);
    assert.equal(clearPlan.status, 0, clearPlan.stderr);
    const d1After = JSON.parse(readFileSync(depth1Path, 'utf8'));
    assert.equal(Object.hasOwn(d1After.map.slots.find(s => s.regionId === 'NR_STOPPED_FUNERAL_PROCESSION'), 'planned'), false);

    // 9. Overwriting non-planned registered slot with different ID fails
    const overwriteReg = run(['add-region', '--depth', '1', '--slot', String(slotWithReg.slotIndex), '--id', 'NR_OTHER', '--write']);
    assert.notEqual(overwriteReg.status, 0);
    assert.match(overwriteReg.stderr, /overwriting is forbidden/);

    // 10. Invalid --slot fails
    const badSlot0 = run(['add-region', '--depth', '99', '--slot', '0', '--id', 'NR_TEST_UNREGISTERED_D']);
    assert.notEqual(badSlot0.status, 0);
    const badSlot5 = run(['add-region', '--depth', '99', '--slot', '5', '--id', 'NR_TEST_UNREGISTERED_D']);
    assert.notEqual(badSlot5.status, 0);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('create-necromance-depth check unlockChain rejects broken slot order, gaps, unlocks, routeFrom, and planned flags', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-depth-unlock-chain-'));
  const env = { NB_DEPTH_CLI_ROOT: scratch };
  const depth1Path = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-1/depth.json');
  const depth2Path = join(scratch, 'packages/cardinal-engine/src/execution/depths/depth-2/depth.json');
  const realDepth1 = JSON.parse(readFileSync(resolve(process.cwd(), 'packages/cardinal-engine/src/execution/depths/depth-1/depth.json'), 'utf8'));
  const realDepth2 = JSON.parse(readFileSync(resolve(process.cwd(), 'packages/cardinal-engine/src/execution/depths/depth-2/depth.json'), 'utf8'));

  const runCheckJson = (depth) => {
    const res = runCli(['check', '--depth', String(depth), '--json'], env);
    const parsed = JSON.parse(res.stdout);
    const unlockChain = parsed.checks.find(c => c.id === 'unlockChain');
    assert.ok(unlockChain, 'expected unlockChain check in JSON output');
    return { res, unlockChain };
  };

  try {
    const artPath = join(scratch, 'packages/ui-client/src/necromance/art/registeredRegionArt/NR_BOTTOMLESS_WELL_TOWN.json');
    const provPath = join(scratch, 'docs/specs/necromance_provenance_registry.json');
    mkdirSync(dirname(depth1Path), { recursive: true });
    mkdirSync(dirname(depth2Path), { recursive: true });
    mkdirSync(dirname(artPath), { recursive: true });
    mkdirSync(dirname(provPath), { recursive: true });
    copyFileSync(PROVENANCE_PATH, provPath);

    // 1. Broken slotIndex order
    const badIndex = structuredClone(realDepth2);
    badIndex.map.slots[1].slotIndex = 3;
    badIndex.map.slots[2].slotIndex = 2;
    writeFileSync(depth2Path, JSON.stringify(badIndex, null, 2) + '\n');
    const idxOut = runCheckJson(2);
    assert.notEqual(idxOut.res.status, 0);
    assert.equal(idxOut.unlockChain.status, 'FAIL');
    assert.ok(idxOut.unlockChain.details.some(d => d.includes('slotIndex must be')));

    // 2. Gap between occupied slots (planned counts as occupied)
    const gap = structuredClone(realDepth2);
    Object.assign(gap.map.slots[1], { regionId: null, unlock: null, routeFrom: null });
    gap.map.slots[2].regionId = 'NR_TEST_GAP_REGION';
    gap.map.slots[2].planned = true;
    gap.map.slots[2].unlock = { kind: 'REGION_CLEAR', regionId: 'NR_BOTTOMLESS_WELL_TOWN' };
    gap.map.slots[2].routeFrom = { kind: 'REGION', regionId: 'NR_BOTTOMLESS_WELL_TOWN' };
    writeFileSync(depth2Path, JSON.stringify(gap, null, 2) + '\n');
    const gapOut = runCheckJson(2);
    assert.notEqual(gapOut.res.status, 0);
    assert.equal(gapOut.unlockChain.status, 'FAIL');
    assert.ok(gapOut.unlockChain.details.some(d => d.includes('gaps not allowed')));

    // 3. REGION_CLEAR referencing a later slot (not preceding)
    const forwardRef = structuredClone(realDepth2);
    forwardRef.map.slots[1].regionId = 'NR_TEST_B';
    forwardRef.map.slots[1].planned = true;
    forwardRef.map.slots[1].unlock = { kind: 'REGION_CLEAR', regionId: 'NR_TEST_C' };
    forwardRef.map.slots[1].routeFrom = { kind: 'REGION', regionId: 'NR_BOTTOMLESS_WELL_TOWN' };
    forwardRef.map.slots[2].regionId = 'NR_TEST_C';
    forwardRef.map.slots[2].planned = true;
    forwardRef.map.slots[2].unlock = { kind: 'REGION_CLEAR', regionId: 'NR_TEST_B' };
    forwardRef.map.slots[2].routeFrom = { kind: 'REGION', regionId: 'NR_TEST_B' };
    writeFileSync(depth2Path, JSON.stringify(forwardRef, null, 2) + '\n');
    const fwdOut = runCheckJson(2);
    assert.notEqual(fwdOut.res.status, 0);
    assert.equal(fwdOut.unlockChain.status, 'FAIL');
    assert.ok(fwdOut.unlockChain.details.some(d => d.includes('unlock.REGION_CLEAR references NR_TEST_C')));

    // 4. DEPTH_BOSS_VICTORY referencing same depth
    const sameDepthBoss = structuredClone(realDepth2);
    sameDepthBoss.map.slots[0].unlock = {
      kind: 'DEPTH_BOSS_VICTORY',
      depthId: 'DEPTH_2',
      regionId: 'NR_STOPPED_FUNERAL_PROCESSION',
      areaId: 'STOPPED_FUNERAL_PROCESSION_AREA_07',
    };
    writeFileSync(depth2Path, JSON.stringify(sameDepthBoss, null, 2) + '\n');
    const selfBossOut = runCheckJson(2);
    assert.notEqual(selfBossOut.res.status, 0);
    assert.equal(selfBossOut.unlockChain.status, 'FAIL');
    assert.ok(selfBossOut.unlockChain.details.some(d => d.includes('cannot reference same depth (DEPTH_2)')));

    // 5. Slot 1 unlock conflicts with depth unlock
    const mismatchSlot1 = structuredClone(realDepth2);
    mismatchSlot1.map.slots[0].unlock = { kind: 'INITIAL' };
    writeFileSync(depth2Path, JSON.stringify(mismatchSlot1, null, 2) + '\n');
    const slot1Out = runCheckJson(2);
    assert.notEqual(slot1Out.res.status, 0);
    assert.equal(slot1Out.unlockChain.status, 'FAIL');
    assert.ok(slot1Out.unlockChain.details.some(d => d.includes('slot 1 unlock conflicts with depth unlock')));

    // 6. routeFrom.REGION referencing region outside depth slots
    const badRoute = structuredClone(realDepth2);
    badRoute.map.slots[1].regionId = 'NR_TEST_B';
    badRoute.map.slots[1].planned = true;
    badRoute.map.slots[1].unlock = { kind: 'REGION_CLEAR', regionId: 'NR_BOTTOMLESS_WELL_TOWN' };
    badRoute.map.slots[1].routeFrom = { kind: 'REGION', regionId: 'NR_RUSTED_TRIUMPHAL_ROAD' };
    writeFileSync(depth2Path, JSON.stringify(badRoute, null, 2) + '\n');
    const badRouteOut = runCheckJson(2);
    assert.notEqual(badRouteOut.res.status, 0);
    assert.equal(badRouteOut.unlockChain.status, 'FAIL');
    assert.ok(badRouteOut.unlockChain.details.some(d => d.includes('routeFrom.REGION references NR_RUSTED_TRIUMPHAL_ROAD')));

    // 7. routeFrom.REGION referencing itself
    const selfRoute = structuredClone(realDepth2);
    selfRoute.map.slots[0].routeFrom = { kind: 'REGION', regionId: 'NR_BOTTOMLESS_WELL_TOWN' };
    writeFileSync(depth2Path, JSON.stringify(selfRoute, null, 2) + '\n');
    const selfRouteOut = runCheckJson(2);
    assert.notEqual(selfRouteOut.res.status, 0);
    assert.equal(selfRouteOut.unlockChain.status, 'FAIL');
    assert.ok(selfRouteOut.unlockChain.details.some(d => d.includes('cannot reference itself')));

    // 8. routeFrom.ENTRANCE when map.entry is null
    const noEntry = structuredClone(realDepth1);
    noEntry.map.slots[0].routeFrom = { kind: 'ENTRANCE' };
    writeFileSync(depth1Path, JSON.stringify(noEntry, null, 2) + '\n');
    const noEntryOut = runCheckJson(1);
    assert.notEqual(noEntryOut.res.status, 0);
    assert.equal(noEntryOut.unlockChain.status, 'FAIL');
    assert.ok(noEntryOut.unlockChain.details.some(d => d.includes('routeFrom.ENTRANCE requires map.entry')));

    // 9. planned: true on an already registered region
    const stalePlanned = structuredClone(realDepth1);
    stalePlanned.map.slots[3].planned = true;
    writeFileSync(depth1Path, JSON.stringify(stalePlanned, null, 2) + '\n');
    const plannedOut = runCheckJson(1);
    assert.notEqual(plannedOut.res.status, 0);
    assert.equal(plannedOut.unlockChain.status, 'FAIL');
    assert.ok(plannedOut.unlockChain.details.some(d => d.includes('has planned: true, but the region is already registered')));

    // 10. REGION_CLEAR slot unlock conflicts with registered region requiresRegionClear
    const conflictPrereq = structuredClone(realDepth1);
    conflictPrereq.map.slots[2].unlock = { kind: 'REGION_CLEAR', regionId: 'NR_FALLEN_CAPITAL' };
    writeFileSync(depth1Path, JSON.stringify(conflictPrereq, null, 2) + '\n');
    const conflictOut = runCheckJson(1);
    assert.notEqual(conflictOut.res.status, 0);
    assert.equal(conflictOut.unlockChain.status, 'FAIL');
    assert.ok(conflictOut.unlockChain.details.some(d => d.includes('conflicts with region definition requiresRegionClear')));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

function stageFourCopy(t) {
  const root = mkdtempSync(join(tmpdir(), 'nb-depth-growth-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const base = 'packages/cardinal-engine/src/execution';
  const path = depth => base + '/depths/depth-' + depth + '/depth.json';
  const editions = base + '/regions/editions.json';
  for (const file of [path(1), path(2), editions, 'docs/specs/necromance_provenance_registry.json']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(file, join(root, file));
  }
  return {
    run: (...args) => runCli(args, { NB_DEPTH_CLI_ROOT: root }),
    edit(depth, change) {
      const data = JSON.parse(readFileSync(path(depth), 'utf8'));
      change(data);
      writeFileSync(join(root, path(depth)), JSON.stringify(data));
    },
    manifest: () => readFileSync(join(root, editions), 'utf8'),
  };
}

test('version plans all families, refuses unpublished dependencies and preserves registered editions', t => {
  const { run, edit, manifest } = stageFourCopy(t);
  const original = manifest();
  const plan = run('version', '--depth', '2');
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /DRY RUN/);
  assert.match(plan.stdout, /no changes/);
  assert.match(plan.stdout, /create-necromance-region.mjs version/);
  for (const parent of Object.values(JSON.parse(original).editions.find(e => e.depthGrowth?.depth === 2).parents)) assert.ok(plan.stdout.includes(parent));
  for (const id of ['NRE_DEPTH_2', 'NRA_ECHO_WEDGE', 'NRA_HAUL_ORDER', '"levelCap": 57', '"level": 32', '"level": 35']) {
    assert.ok(plan.stdout.includes(id));
  }
  assert.equal(run('version', '--depth', '2').stdout, plan.stdout);
  edit(2, d => { d.growth.skills[0] = { level: 32, abilityId: 'NRA_PENDING', planned: true }; });
  const blocked = run('version', '--depth', '2', '--write');
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /Published growth cannot be planned/);
  for (let i = 0; i < 2; i++) {
    const existing = run('version', '--depth', '1', '--write');
    assert.equal(existing.status, 0, existing.stderr);
    assert.match(existing.stdout, /no changes/);
    assert.match(existing.stdout, /NRE_DEPTH_1/);
  }
  assert.equal(manifest(), original);
});

test('growth validation enforces the previous cap, skill order, identifiers and planned references', t => {
  const { run, edit } = stageFourCopy(t);
  for (const [change, expected] of [
    [g => { g.levelCap = 28; g.skills = []; }, /below previous/],
    [g => { g.skills.reverse(); }, /strictly increasing/],
    [g => { g.skills[1].level = 32; }, /strictly increasing/],
    [g => { g.skills.at(-1).level = 58; }, /exceeds/],
    [g => { g.skills[0].level = 29; }, /earlier depth/],
    [g => { g.skills[1].abilityId = g.skills[0].abilityId; }, /Duplicate abilityId/],
    [g => { g.skills[0].abilityId = 'bad'; }, /NRA_/],
    [g => { g.skills[0].abilityId = 'NRA_MISSING'; }, /Unregistered abilityId/],
    [g => { g.skills[0].planned = true; }, /stale planned/],
    [g => { g.equipmentSet = 'bad'; }, /Invalid growth.equipmentSet/],
    [g => { g.equipmentSet = 'NRE_UNKNOWN'; }, /Unregistered equipmentSet/],
    [g => { g.equipmentSet = 'NRE_DEPTH_1'; }, /equipment depth/],
  ]) {
    edit(2, d => change(d.growth));
    const result = run('check', '--depth', '2', '--json');
    assert.notEqual(result.status, 0);
    const check = JSON.parse(result.stdout).checks.find(c => c.id === 'growth');
    assert.equal(check.status, 'FAIL');
    assert.match(check.details.join(' '), expected);
  }
  edit(1, d => { d.growth.skills.pop(); });
  assert.match(run('version', '--depth', '1').stderr, /does not match/);
});

test('measure emits repeatable Actions input and rejects missing or inconsistent targets', async t => {
  const { run, edit } = stageFourCopy(t);
  const { normalizeBatchSpec } = await import('../lib/measure-boss-batch.mjs');
  const first = run('measure', '--depth', '1', '--json');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(run('measure', '--depth', '1', '--json').stdout, first.stdout);
  const batch = JSON.parse(first.stdout);
  assert.doesNotThrow(() => normalizeBatchSpec(batch));
  assert.equal(batch.targets[0].encounterId, 'ENC_FP_DEPTH_1_GATEKEEPER');
  assert.equal(batch.targets[0].bandPreset, 'depth');
  assert.deepEqual([batch.stage.trialCount, batch.stage.confirmCount], [24, 96]);
  assert.match(run('measure', '--depth', '1').stdout, /25-35%/);
  const second = JSON.parse(run('measure', '--depth', '2', '--json').stdout);
  assert.equal(second.targets[0].encounterId, 'ENC_BC_DEPTH_2_JUDGE');
  assert.doesNotThrow(() => normalizeBatchSpec(second));
  edit(2, d => { d.depthBoss = null; });
  assert.match(run('measure', '--depth', '2').stdout, /未設定/);
  assert.notEqual(run('measure', '--depth', '2', '--json').status, 0);
  assert.notEqual(run('measure', '--depth', '1', '--write').status, 0);
  edit(1, d => { d.depthBoss.targetWinRate = 0.7; });
  assert.match(run('measure', '--depth', '1').stderr, /targetWinRate/);
  edit(1, d => { d.depthBoss.encounterId = 'ENC_OTHER'; });
  assert.match(run('measure', '--depth', '1').stderr, /differs/);
});

test('persisted first gate victory survives reload, returns and folded checkpoints never replay it', async () => {
  const { firstDepthBossVictory, hasPendingDepthNotice } = await import('@necromance/core-runtime');
  const definitionId = 'ENC_FP_DEPTH_1_GATEKEEPER';
  const victory = (id, occurrence) => ({ instanceId: id, occurrence, definitionId, outcome: 'VICTORY' });
  const settled = encounterId => ({ kind: 'COMBAT_SETTLED', payload: { encounterId, outcome: 'VICTORY' } });
  const oldSave = { story: { encounters: { first: victory('first', 1) } }, events: { outbox: [settled('first')] } };
  const pending = () => hasPendingDepthNotice(JSON.parse(JSON.stringify(oldSave)), definitionId);
  assert.equal(pending(), true);
  oldSave.events.outbox.push({ kind: 'BASE_RECOVERED' });
  assert.equal(pending(), false);
  oldSave.events.outbox = [];
  assert.equal(pending(), false);
  oldSave.story.encounters.rematch = victory('rematch', 2);
  oldSave.events.outbox.push(settled('rematch'));
  assert.equal(pending(), false);
  assert.equal(firstDepthBossVictory(oldSave, definitionId).instanceId, 'first');
});
