#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  areaBoardValidationProfileForKind,
  containsEmoji,
  forbiddenMatches,
  toAreaBoardDefinition,
  validateAreaDefinitionShape,
  validateNecromanceAreaBoard,
  validateRegionDefinitionShape,
  verifyDefinitionRegionGrowthBudgets,
} from '../packages/cardinal-engine/dist/index.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  let regionDir = '';
  let json = false;
  let rulesetVersion = NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--dir' && i + 1 < argv.length) {
      regionDir = argv[++i];
    } else if (arg === '--ruleset' && i + 1 < argv.length) {
      rulesetVersion = argv[++i];
    } else if (!arg.startsWith('-') && !regionDir) {
      regionDir = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!regionDir) {
    throw new Error('Usage: node scripts/validate-necromance-region.mjs <region-directory> [--json] [--ruleset VERSION]');
  }
  return { regionDir: resolve(regionDir), json, rulesetVersion };
}

function collectTextViolations(value, path, out) {
  if (typeof value === 'string') {
    if (containsEmoji(value)) out.push(`${path}: emoji detected`);
    const forbidden = forbiddenMatches(value);
    if (forbidden.length > 0) out.push(`${path}: forbidden terms (${forbidden.join(', ')})`);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collectTextViolations(item, `${path}[${index}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      collectTextViolations(item, `${path}.${key}`, out);
    }
  }
}

export function validateRegionDirectory(regionDir, rulesetVersion = NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) {
  const checks = [];
  const addCheck = (id, label, passed, details = []) => {
    checks.push({ id, label, status: passed ? 'PASS' : 'FAIL', details });
  };

  const regionJsonPath = join(regionDir, 'region.json');
  if (!existsSync(regionJsonPath)) {
    addCheck('shape', '1. 定義ファイルの形・型・ID一意性', false, [`Missing region.json at ${regionJsonPath}`]);
    return { valid: false, regionDir, regionId: null, checks, implementedAreas: [], unimplementedAreas: [] };
  }

  let rawRegion;
  try {
    rawRegion = JSON.parse(readFileSync(regionJsonPath, 'utf8'));
  } catch (error) {
    addCheck('shape', '1. 定義ファイルの形・型・ID一意性', false, [`Failed to parse region.json: ${error.message}`]);
    return { valid: false, regionDir, regionId: null, checks, implementedAreas: [], unimplementedAreas: [] };
  }

  const regionShape = validateRegionDefinitionShape(rawRegion);
  const shapeErrors = [...regionShape.errors];

  const areasDir = join(regionDir, 'areas');
  const rawAreas = [];
  if (existsSync(areasDir) && statSync(areasDir).isDirectory()) {
    const files = readdirSync(areasDir).filter(name => name.endsWith('.json')).sort();
    for (const file of files) {
      const fullPath = join(areasDir, file);
      try {
        rawAreas.push({ file, path: fullPath, data: JSON.parse(readFileSync(fullPath, 'utf8')) });
      } catch (error) {
        shapeErrors.push(`Failed to parse ${file}: ${error.message}`);
      }
    }
  }

  const areasById = {};
  const boardErrors = [];
  const boardSummaries = [];
  const textViolations = [];
  collectTextViolations(rawRegion, 'region.json', textViolations);

  const region = regionShape.region;
  if (region) {
    const seenAreaIds = new Set();
    for (const entry of rawAreas) {
      collectTextViolations(entry.data, `areas/${entry.file}`, textViolations);
      const areaShape = validateAreaDefinitionShape(entry.data, region, rulesetVersion);
      if (!areaShape.valid) {
        for (const msg of areaShape.errors) {
          if (msg.startsWith('board[')) boardErrors.push(`${entry.file}: ${msg}`);
          else shapeErrors.push(`${entry.file}: ${msg}`);
        }
      }
      if (areaShape.area) {
        if (seenAreaIds.has(areaShape.area.areaId)) {
          shapeErrors.push(`Duplicate area file for areaId ${areaShape.area.areaId}: ${entry.file}`);
        } else {
          seenAreaIds.add(areaShape.area.areaId);
          areasById[areaShape.area.areaId] = areaShape.area;
        }
        const skeleton = region.areas.find(a => a.areaId === areaShape.area.areaId);
        const profile = areaBoardValidationProfileForKind(skeleton.kind);
        const report = validateNecromanceAreaBoard(toAreaBoardDefinition(region, areaShape.area), profile, rulesetVersion);
        boardSummaries.push({
          areaId: areaShape.area.areaId,
          file: entry.file,
          profile,
          valid: report.valid,
          explorationTiles: report.counts.explorationTiles,
          totalTiles: report.counts.totalTiles,
          distinctBranchCount: report.distinctBranchCount,
          diagnostics: report.diagnostics,
        });
        if (!report.valid) {
          for (const diag of report.diagnostics) {
            if (diag.severity === 'ERROR') {
              const entryMsg = `${entry.file}: board[${diag.code}]: ${diag.message}`;
              if (!boardErrors.includes(entryMsg)) boardErrors.push(entryMsg);
            }
          }
        }
      }
    }
  }

  // 1. Shape / types / ID uniqueness / legacy collision
  addCheck('shape', '1. 定義ファイルの形・型・ID一意性・既存衝突', shapeErrors.length === 0, shapeErrors);

  // 2. Board validation
  addCheck(
    'board',
    '2. 盤面の型検証 (validateNecromanceAreaBoard)',
    boardErrors.length === 0,
    boardErrors.length === 0
      ? boardSummaries.map(s => `${s.areaId} (${s.profile}): valid, tiles=${s.totalTiles}, exploration=${s.explorationTiles}, branches=${s.distinctBranchCount}`)
      : boardErrors,
  );

  // 3. Unlock chain reachability
  const unlockErrors = [];
  if (region) {
    const byId = new Map(region.areas.map(a => [a.areaId, a]));
    const reachable = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, item] of byId.entries()) {
        if (reachable.has(id)) continue;
        if (item.requiresAreaClear === null || reachable.has(item.requiresAreaClear)) {
          reachable.add(id);
          changed = true;
        }
      }
    }
    for (const area of region.areas) {
      if (!reachable.has(area.areaId)) {
        unlockErrors.push(`Unreachable area in unlock chain: ${area.areaId}`);
      }
    }
    if (!byId.has(region.clearAreaId)) {
      unlockErrors.push(`clearAreaId "${region.clearAreaId}" does not exist in region.areas.`);
    } else if (!reachable.has(region.clearAreaId)) {
      unlockErrors.push(`clearAreaId "${region.clearAreaId}" is not reachable from entry.`);
    }
  } else {
    unlockErrors.push('Skipped because region.json shape validation failed.');
  }
  addCheck(
    'unlockChain',
    '3. 解放連鎖の到達可能性・制覇条件エリアの実在',
    unlockErrors.length === 0,
    unlockErrors.length === 0 && region ? [`${region.areas.length} areas reachable through clearAreaId=${region.clearAreaId}`] : unlockErrors,
  );

  // 4. XP budget verification
  const growthErrors = [];
  let growthRows = [];
  if (region) {
    try {
      growthRows = verifyDefinitionRegionGrowthBudgets(region, areasById);
    } catch (error) {
      growthErrors.push(error.message);
    }
  } else {
    growthErrors.push('Skipped because region.json shape validation failed.');
  }
  addCheck(
    'growthBudget',
    '4. 経験値予算の目標到達と上限整合',
    growthErrors.length === 0,
    growthErrors.length === 0
      ? growthRows.filter(r => r.implemented).map(r => `${r.areaId}: Lv.${r.entryLevel}->Lv.${r.targetLevel}, budget=${r.budget}, runs=[${r.runs.join(',')}]`)
      : growthErrors,
  );

  // 5. Text governance (zero emojis, zero forbidden anime terms)
  addCheck('textGovernance', '5. 文言の禁止事項（絵文字・特定アニメ固有名詞）', textViolations.length === 0, textViolations);

  // 6. Art asset references existence
  const artErrors = [];
  const artChecked = [];
  const artSource = (region?.art ?? (rawRegion && typeof rawRegion.art === 'object' && !Array.isArray(rawRegion.art) ? rawRegion.art : null));
  if (artSource) {
    for (const [key, refPath] of Object.entries(artSource)) {
      if (typeof refPath !== 'string' || !refPath) continue;
      const candidateFromRoot = resolve(REPO_ROOT, refPath);
      const candidateFromRegion = resolve(regionDir, refPath);
      if (!existsSync(candidateFromRoot) && !existsSync(candidateFromRegion)) {
        artErrors.push(`art.${key} references missing file: ${refPath}`);
      } else {
        artChecked.push(`art.${key}: ${refPath}`);
      }
    }
  }
  addCheck(
    'artAssets',
    '6. 素材参照ファイルの実在確認',
    artErrors.length === 0,
    artErrors.length === 0 ? (artChecked.length ? artChecked : ['No external art asset references declared.']) : artErrors,
  );

  // 7. Implemented vs unimplemented skeleton areas (informational, not error)
  const implementedAreas = [];
  const unimplementedAreas = [];
  if (region) {
    for (const area of [...region.areas].sort((a, b) => a.order - b.order)) {
      if (Object.hasOwn(areasById, area.areaId)) {
        implementedAreas.push({ order: area.order, areaId: area.areaId, label: area.label, kind: area.kind, boardVersion: areasById[area.areaId].boardVersion });
      } else {
        unimplementedAreas.push({ order: area.order, areaId: area.areaId, label: area.label, kind: area.kind, status: '未実装' });
      }
    }
  }
  addCheck(
    'implementationStatus',
    '7. 骨格エリアの実装状況（未実装は報告のみ・エラーにしない）',
    true,
    [
      `実装済み (${implementedAreas.length}): ${implementedAreas.map(a => `${a.areaId}(${a.label})`).join(', ') || 'なし'}`,
      `未実装 (${unimplementedAreas.length}): ${unimplementedAreas.map(a => `${a.areaId}(${a.label})`).join(', ') || 'なし'}`,
    ],
  );

  const valid = checks.every(c => c.status === 'PASS');
  return {
    valid,
    regionDir,
    regionId: region?.regionId ?? null,
    regionLabel: region?.label ?? null,
    definitionVersion: region?.definitionVersion ?? null,
    checks,
    implementedAreas,
    unimplementedAreas,
  };
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    const { regionDir, json, rulesetVersion } = parseArgs(process.argv.slice(2));
    const result = validateRegionDirectory(regionDir, rulesetVersion);
    if (json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Region Validation: ${result.regionId ?? '(unknown)'} (${result.regionLabel ?? ''}) -> ${result.valid ? 'PASS' : 'FAIL'}`);
      for (const check of result.checks) {
        console.log(`  [${check.status}] ${check.label}`);
        for (const detail of check.details) {
          console.log(`    - ${detail}`);
        }
      }
    }
    if (!result.valid) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
