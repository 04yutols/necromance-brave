import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateRegionDirectory } from '../validate-necromance-region.mjs';

const RTR_DIR = resolve('packages/cardinal-engine/src/execution/regions/rusted-triumphal-road');
const CLI_PATH = resolve('scripts/validate-necromance-region.mjs');

test('validate-necromance-region passes all 7 checks on rusted-triumphal-road and reports all seven areas implemented', () => {
  const result = validateRegionDirectory(RTR_DIR);
  assert.equal(result.valid, true, JSON.stringify(result.checks, null, 2));
  assert.equal(result.regionId, 'NR_RUSTED_TRIUMPHAL_ROAD');
  assert.equal(result.checks.length, 7);
  for (const check of result.checks) {
    assert.equal(check.status, 'PASS', `${check.id}: ${check.details.join('; ')}`);
  }
  assert.deepEqual(result.implementedAreas.map(a => a.areaId), [
    'RTR_MILITARY_ROAD_ENTRANCE',
    'RTR_SUPPLY_DEPOT_RUINS',
    'RTR_RUSTED_TRAINING_GROUND',
    'RTR_SIEGE_ENGINE_HILL',
    'RTR_BANNER_AVENUE',
    'RTR_TRIUMPHAL_GATE_FORECOURT',
    'RTR_TRIUMPHAL_GATE',
  ]);
  assert.deepEqual(result.unimplementedAreas, []);

  const cli = spawnSync(process.execPath, [CLI_PATH, RTR_DIR, '--json'], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  const parsed = JSON.parse(cli.stdout);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.implementedAreas.length, 7);
  assert.equal(parsed.unimplementedAreas.length, 0);
});

test('validate-necromance-region detects forbidden text, missing art references, and broken unlock chains', () => {
  const temp = mkdtempSync(join(tmpdir(), 'nb-region-test-'));
  try {
    const region = JSON.parse(readFileSync(join(RTR_DIR, 'region.json'), 'utf8'));
    region.label = 'テスト地域\u{1F525}'; // emoji violation
    region.art = { terrain: 'nonexistent/missing-art.png' }; // missing asset violation
    region.areas[1].requiresAreaClear = 'UNKNOWN_AREA_ID'; // broken unlock chain
    writeFileSync(join(temp, 'region.json'), JSON.stringify(region, null, 2));
    mkdirSync(join(temp, 'areas'), { recursive: true });

    const result = validateRegionDirectory(temp);
    assert.equal(result.valid, false);
    const byId = Object.fromEntries(result.checks.map(c => [c.id, c]));
    assert.equal(byId.textGovernance.status, 'FAIL');
    assert.equal(byId.artAssets.status, 'FAIL');
    assert.equal(byId.unlockChain.status, 'FAIL');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
