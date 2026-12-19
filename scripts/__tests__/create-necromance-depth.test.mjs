import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI_PATH = resolve('scripts/create-necromance-depth.mjs');
const DEPTHS_INDEX = resolve('packages/cardinal-engine/src/execution/depths/index.ts');
const PROVENANCE_PATH = resolve('docs/specs/necromance_provenance_registry.json');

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
