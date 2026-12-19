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
  const expectedSkills = engine.necromanceSkillLearnSchedule(latest).map(({ level, abilityId }) => ({ level, abilityId }));
  assert.deepEqual(depth1.growth.skills, expectedSkills);
});

test('DEPTH_2 definition is registered with planned slot 1 and unnamed unexplored slots 2..4', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const depth2 = engine.getRegisteredDepth(2);
  assert.ok(depth2, 'DEPTH_2 should be registered');
  assert.equal(engine.validateDepthDefinitionShape(depth2).valid, true);
  assert.equal(depth2.map.slots.length, 4);
  assert.equal(depth2.map.slots[0].regionId, 'NR_BOTTOMLESS_WELL_TOWN');
  assert.equal(depth2.map.slots[0].planned, true);
  assert.equal(depth2.map.slots[0].unlock?.kind, 'DEPTH_BOSS_VICTORY');
  for (const slot of depth2.map.slots.slice(1)) {
    assert.equal(slot.regionId, null);
    assert.equal(slot.unlock, null);
    assert.equal(slot.routeFrom, null);
  }
  assert.equal(depth2.depthBoss, null);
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
    const artPath = join(scratch, 'packages/ui-client/src/necromance/art/registeredRegionArt.json');
    const provPath = join(scratch, 'docs/specs/necromance_provenance_registry.json');
    mkdirSync(dirname(depthPath), { recursive: true });
    mkdirSync(dirname(artPath), { recursive: true });
    mkdirSync(dirname(provPath), { recursive: true });
    copyFileSync(PROVENANCE_PATH, provPath);
    const realDepth2 = resolve('packages/cardinal-engine/src/execution/depths/depth-2/depth.json');
    const original = JSON.parse(readFileSync(realDepth2, 'utf8'));
    writeFileSync(depthPath, JSON.stringify(original, null, 2) + '\n');
    writeFileSync(artPath, '{}\n');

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

    // 4. Out-of-bounds territory in registeredRegionArt.json
    writeFileSync(depthPath, JSON.stringify(original, null, 2) + '\n');
    writeFileSync(artPath, JSON.stringify({
      NR_BOTTOMLESS_WELL_TOWN: {
        pin: { x: 0.22, y: 0.4 },
        territory: { x: -0.05, y: 0.36, width: 0.49 },
      },
    }, null, 2) + '\n');
    const terrOut = runCheckJson();
    assert.notEqual(terrOut.res.status, 0);
    assert.equal(terrOut.mapLayout.status, 'FAIL');
    assert.ok(terrOut.mapLayout.details.some(d => d.includes('territory out of bounds')));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
