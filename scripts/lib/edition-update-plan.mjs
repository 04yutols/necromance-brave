import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stable } from './necromance-provenance.mjs';

export const EDITION_UPDATE_PLAN_SCHEMA_VERSION = '1.0.0';
const EXECUTION_FAMILIES = ['supply', 'campaign', 'equipment'];
const PLAN_VERSION_KEYS = ['supply', 'campaign', 'equipment', 'balance'];

export const formatJson = value => JSON.stringify(value, null, 2) + '\n';

export function nextMinor(version) {
  const match = /^(NB-[A-Z-]+-\d+\.)(\d+)\.0$/.exec(version);
  if (!match || !Number.isSafeInteger(Number(match[2]) + 1)) {
    throw new Error(`Invalid base version: ${version}`);
  }
  return `${match[1]}${Number(match[2]) + 1}.0`;
}

export function regionIdToSlug(regionId) {
  return regionId.replace(/^NR_/, '').toLowerCase().replaceAll('_', '-');
}

export function parseEditionsManifest(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.editions)) {
    throw new Error('Unexpected editions manifest format');
  }
  const hasLatest = Object.hasOwn(parsed, 'latest');
  const expected = hasLatest
    ? formatJson({ latest: parsed.latest, editions: parsed.editions })
    : formatJson({ editions: parsed.editions });
  // Refuse to reformat existing records. Keep their bytes intact when appending.
  if (expected !== rawText) {
    throw new Error('Unexpected editions manifest format');
  }
  const last = parsed.editions.at(-1);
  const latest = hasLatest ? parsed.latest : (last?.versions.supply ?? null);
  if (hasLatest && (typeof parsed.latest !== 'string' || !parsed.latest.trim())) {
    throw new Error('editions.json latest must be a non-empty version string');
  }
  return {
    hasLatest,
    latest,
    editions: parsed.editions,
  };
}

export function formatEditionsManifest(latest, editions) {
  if (typeof latest !== 'string' || !latest.trim()) {
    throw new Error('editions.json latest must be a non-empty version string');
  }
  return formatJson({ latest, editions });
}

export function resolveBaseVersions(engine, editions) {
  const last = editions.at(-1);
  if (last) {
    return {
      supply: last.versions.supply,
      campaign: last.versions.campaign,
      equipment: last.versions.equipment,
      balance: last.balanceVersion,
    };
  }
  return {
    supply: engine.NECROMANCE_OPENING_BOSS_BREAK_VERSION,
    campaign: engine.NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
    equipment: engine.NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
    balance: engine.openingBalanceBossBreakDefinition.version,
  };
}

export function resolveEditionVersions(engine, supplyVersion) {
  const entry = engine.regionEditionForVersion(supplyVersion);
  if (!entry) return null;
  const { edition } = entry;
  if (edition.versions.supply !== supplyVersion) return null;
  return {
    supply: edition.versions.supply,
    campaign: edition.versions.campaign,
    equipment: edition.versions.equipment,
    balance: edition.balanceVersion,
  };
}

export function validatePlanVersions(raw, label = 'planVersions') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${label} must be an object with supply, campaign, equipment, balance.`);
  }
  const extra = Object.keys(raw).filter(key => !PLAN_VERSION_KEYS.includes(key));
  if (extra.length) {
    throw new Error(`${label} contains unsupported field(s): ${extra.join(', ')}.`);
  }
  const result = {};
  for (const key of PLAN_VERSION_KEYS) {
    const value = raw[key];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`${label}.${key} must be a non-empty version string.`);
    }
    result[key] = value.trim();
  }
  return result;
}

export function assertBindingsMatchPlanVersions(bindings, rawPlanVersions, label = 'planVersions') {
  const planVersions = validatePlanVersions(rawPlanVersions, label);
  const checks = [
    ['supply', bindings?.rulesetVersion, planVersions.supply],
    ['campaign', bindings?.campaignVersion, planVersions.campaign],
    ['equipment', bindings?.equipmentVersion, planVersions.equipment],
    ['balance', bindings?.balanceVersion, planVersions.balance],
  ];
  const mismatches = checks
    .filter(([, actual, expected]) => actual !== expected)
    .map(([key, actual, expected]) => `${key}: expected ${expected}, got ${actual ?? '(missing)'}`);
  if (mismatches.length) {
    throw new Error(`Version mismatch against ${label}: ${mismatches.join('; ')}`);
  }
  return planVersions;
}

function readRegularJson(absPath) {
  const info = lstatSync(absPath);
  if (info.isSymbolicLink() || !info.isFile()) {
    throw new Error(`Expected regular file at ${absPath}`);
  }
  return JSON.parse(readFileSync(absPath, 'utf8'));
}

/**
 * Verifies that a region's on-disk area and quest JSON files match the
 * compiled/registered region entry (catching unregistered quest/area files
 * or stale built entries before planning or writing).
 */
export function inspectRegionDiskConsistency(root, regionDirRel, entry, { requireDir = true } = {}) {
  const regionDirAbs = join(root, regionDirRel);
  if (!existsSync(regionDirAbs)) {
    if (requireDir) throw new Error(`Missing region directory: ${regionDirRel}`);
    return;
  }
  const regionJson = readRegularJson(join(regionDirAbs, 'region.json'));
  if (stable(regionJson) !== stable(entry.region)) {
    throw new Error(`Region source differs from registered entry for ${entry.region.regionId}; register and rebuild first`);
  }

  const areasDir = join(regionDirAbs, 'areas');
  const diskAreaIds = [];
  if (existsSync(areasDir)) {
    for (const name of readdirSync(areasDir).filter(f => f.endsWith('.json')).sort()) {
      const area = readRegularJson(join(areasDir, name));
      diskAreaIds.push(area.areaId);
      if (!Object.hasOwn(entry.areasById, area.areaId)) {
        throw new Error(`Unregistered area file ${regionDirRel}/areas/${name} (${area.areaId}) in ${entry.region.regionId}`);
      }
      if (stable(area) !== stable(entry.areasById[area.areaId])) {
        throw new Error(`Area source differs from registered entry: ${area.areaId} (${regionDirRel}/areas/${name})`);
      }
    }
  }
  if (stable([...diskAreaIds].sort()) !== stable([...entry.implementedAreaIds].sort())) {
    throw new Error(`Registered areas for ${entry.region.regionId} do not match disk files under ${regionDirRel}/areas`);
  }

  const questsDir = join(regionDirAbs, 'quests');
  const diskQuestIds = [];
  const registeredQuestsById = new Map((entry.quests ?? []).map(q => [q.id, q]));
  if (existsSync(questsDir)) {
    for (const name of readdirSync(questsDir).filter(f => f.endsWith('.json')).sort()) {
      const quest = readRegularJson(join(questsDir, name));
      if (!quest?.id) {
        throw new Error(`Invalid quest file without id: ${regionDirRel}/quests/${name}`);
      }
      diskQuestIds.push(quest.id);
      const registered = registeredQuestsById.get(quest.id);
      if (!registered) {
        throw new Error(`Unregistered quest file ${regionDirRel}/quests/${name} (${quest.id}) in ${entry.region.regionId}; register the quest before versioning`);
      }
      if (stable(quest) !== stable(registered)) {
        throw new Error(`Quest source differs from registered entry: ${quest.id} (${regionDirRel}/quests/${name})`);
      }
    }
  }
  const missingOnDisk = [...registeredQuestsById.keys()].filter(id => !diskQuestIds.includes(id));
  if (missingOnDisk.length) {
    throw new Error(`Registered quest(s) missing on disk for ${entry.region.regionId}: ${missingOnDisk.join(', ')}`);
  }
}

export function validateRegionQuestDefinitions(engine, entry, visibleAreas) {
  const seenQuestIds = new Set();
  for (const quest of entry.quests ?? []) {
    if (seenQuestIds.has(quest.id)) {
      throw new Error(`Duplicate quest ID in ${entry.region.regionId}: ${quest.id}`);
    }
    seenQuestIds.add(quest.id);
    if (!Object.hasOwn(entry.areasById, quest.areaId)) {
      throw new Error(`Quest ${quest.id} references unimplemented or unknown areaId ${quest.areaId} in ${entry.region.regionId}`);
    }
    if (visibleAreas && !visibleAreas.has(quest.areaId)) {
      throw new Error(`Quest ${quest.id} targets hidden area ${quest.areaId} in ${entry.region.regionId}`);
    }
    if (quest.kind === 'ELITE_HUNT' && !quest.encounter?.id) {
      throw new Error(`Elite hunt quest ${quest.id} is missing encounter.id`);
    }
    const { afterAreaClear } = quest.requires ?? {};
    if (afterAreaClear && engine.isRegisteredDefinitionAreaId(afterAreaClear) && visibleAreas && !visibleAreas.has(afterAreaClear)) {
      throw new Error(`Quest prerequisite area is hidden for ${quest.id}: ${afterAreaClear}`);
    }
  }
}

export function planAreasForStep(engine, entry, visibleBefore, depthGrowthPending, requested = undefined) {
  if (entry.region.depth > 1) {
    const activeGrowth = depthGrowthPending.find(g => g.depth === entry.region.depth);
    if (!activeGrowth || activeGrowth.levelCap < entry.region.levelBand.levelCap) {
      throw new Error('Register matching depth growth with create-necromance-depth.mjs version before area activation');
    }
  }
  const implemented = entry.region.areas
    .map(area => area.areaId)
    .filter(id => entry.implementedAreaIds.includes(id));
  if (requested !== undefined) {
    if (!requested.length || new Set(requested).size !== requested.length || requested.some(id => !implemented.includes(id))) {
      throw new Error('Choose distinct, implemented area IDs belonging to this region');
    }
  }
  const desired = requested ?? implemented;
  const added = implemented.filter(id => desired.includes(id) && !visibleBefore.has(id));
  const visible = new Set([...visibleBefore, ...added]);
  for (const area of entry.region.areas) {
    if (added.includes(area.areaId) && area.requiresAreaClear && !visible.has(area.requiresAreaClear)) {
      throw new Error(`Area prerequisite is hidden: ${area.requiresAreaClear}`);
    }
  }
  const prerequisite = entry.region.unlock.requiresRegionClear;
  if (prerequisite !== 'NR_FALLEN_CAPITAL' && !visible.has(engine.getRegisteredRegion(prerequisite)?.region.clearAreaId)) {
    throw new Error(`Region prerequisite is hidden: ${prerequisite}`);
  }
  return { desired, added, visible };
}

export function planQuestsForStep(engine, entry, visibleAreas, enabledQuestsBefore, requested = undefined, { allowAlreadyEnabled = false } = {}) {
  const questsInVisibleAreas = (entry.quests ?? []).filter(q => visibleAreas.has(q.areaId));
  const pendingInVisible = questsInVisibleAreas.filter(q => !enabledQuestsBefore.has(q.id));
  let selected;
  if (requested !== undefined) {
    if (!requested.length || new Set(requested).size !== requested.length) {
      throw new Error('Choose distinct, registered quest IDs in visible areas');
    }
    const validIds = new Set((allowAlreadyEnabled ? questsInVisibleAreas : pendingInVisible).map(q => q.id));
    if (requested.some(id => !validIds.has(id))) {
      throw new Error('Choose distinct, registered quest IDs in visible areas that are still disabled');
    }
    selected = requested.filter(id => !enabledQuestsBefore.has(id));
  } else {
    selected = pendingInVisible.map(q => q.id);
  }
  const enabledAfter = new Set([...enabledQuestsBefore, ...selected]);
  for (const quest of questsInVisibleAreas.filter(q => selected.includes(q.id))) {
    const { afterAreaClear, previousRequest } = quest.requires ?? {};
    if ((afterAreaClear && engine.isRegisteredDefinitionAreaId(afterAreaClear) && !visibleAreas.has(afterAreaClear)) ||
        (previousRequest && engine.getRegisteredQuest(previousRequest) && !enabledAfter.has(previousRequest))) {
      throw new Error(`Quest prerequisite is hidden: ${quest.id}`);
    }
  }
  return { added: selected, enabledAfter };
}

export function buildMeasurementTargetsForRegions(regionEntries, visibleAreas, enabledQuests) {
  const targets = [];
  for (const entry of regionEntries) {
    const slug = regionIdToSlug(entry.region.regionId);
    const orderedAreas = [...entry.region.areas]
      .filter(a => visibleAreas.has(a.areaId) && Object.hasOwn(entry.areasById, a.areaId))
      .sort((a, b) => a.order - b.order);
    for (const skeleton of orderedAreas) {
      const area = entry.areasById[skeleton.areaId];
      targets.push({
        id: `${slug}-area-${String(skeleton.order).padStart(2, '0')}`,
        regionId: entry.region.regionId,
        areaId: area.areaId,
        encounterId: area.boss.encounterId,
        kind: 'boss',
        bandPreset: entry.region.depth === 10 ? 'depth10Normal' : entry.region.depth === 9 ? 'depth9Normal' : entry.region.depth === 8 ? 'depth8Normal' : entry.region.depth === 7 ? 'depth7Normal' : entry.region.depth === 6 ? 'depth6Normal' : entry.region.depth === 5 ? 'depth5Normal' : skeleton.order === 1 ? 'entry' : 'normal',
      });
      if (area.depthBoss) {
        targets.push({
          id: `${slug}-depth-${entry.region.depth}-boss`,
          regionId: entry.region.regionId,
          areaId: area.areaId,
          encounterId: area.depthBoss.encounterId,
          kind: 'depth-boss',
          bandPreset: entry.region.depth === 10 ? 'depth10Boss' : entry.region.depth === 9 ? 'depth9Boss' : entry.region.depth === 8 ? 'depth8Boss' : entry.region.depth === 7 ? 'depth7Boss' : entry.region.depth === 6 ? 'depth6Boss' : entry.region.depth === 5 ? 'depth5Boss' : 'depth',
        });
      }
    }
    for (const quest of entry.quests ?? []) {
      if (quest.kind !== 'ELITE_HUNT' || !quest.encounter?.id) continue;
      if (!visibleAreas.has(quest.areaId) || !enabledQuests.has(quest.id)) continue;
      targets.push({
        id: `${slug}-${quest.id.toLowerCase().replaceAll('_', '-')}`,
        regionId: entry.region.regionId,
        areaId: quest.areaId,
        questId: quest.id,
        encounterId: quest.encounter.id,
        kind: 'elite-quest',
        bandPreset: 'normal',
      });
    }
  }
  return targets;
}

function collectEquipmentSets(engine, depthGrowthList, targetDepths) {
  const sets = [];
  const seen = new Set();
  for (const depth of [...new Set(targetDepths)].sort((a, b) => a - b)) {
    if (depth === 1) {
      if (!seen.has('1:NRE_DEPTH_1')) {
        seen.add('1:NRE_DEPTH_1');
        sets.push({ depth: 1, equipmentSet: 'NRE_DEPTH_1' });
      }
      continue;
    }
    const growth = depthGrowthList.find(g => g.depth === depth);
    if (growth?.equipmentSet) {
      const key = `${depth}:${growth.equipmentSet}`;
      if (!seen.has(key)) {
        seen.add(key);
        sets.push({ depth, equipmentSet: growth.equipmentSet });
      }
    }
  }
  return sets;
}

function editionCoversNoopTargets(
  engine,
  supplyVersion,
  {
    targetDepths,
    activeDepthGrowth,
    equipmentSets,
    measurementTargets,
    touchedRegionEntries,
    visibleAreas,
    enabledQuests,
  },
) {
  const resolved = resolveEditionVersions(engine, supplyVersion);
  if (!resolved) return null;
  const latestGrowthList = engine.depthGrowthForVersion(resolved.supply);
  for (const targetDepth of new Set(targetDepths)) {
    if (targetDepth <= 1) continue;
    const tipGrowth = activeDepthGrowth.find(g => g.depth === targetDepth);
    if (!tipGrowth) continue;
    const latestGrowth = latestGrowthList.find(g => g.depth === targetDepth);
    if (stable(latestGrowth) !== stable(tipGrowth)) return null;
  }
  for (const eq of equipmentSets) {
    if (engine.equipmentSetForDepth(resolved.supply, eq.depth) !== eq.equipmentSet ||
        engine.equipmentSetForDepth(resolved.equipment, eq.depth) !== eq.equipmentSet) {
      return null;
    }
  }
  for (const entry of touchedRegionEntries) {
    for (const areaId of entry.implementedAreaIds) {
      if (visibleAreas.has(areaId) && !engine.isDefinitionAreaEnabledForVersion(areaId, resolved.supply)) {
        return null;
      }
    }
    for (const quest of entry.quests ?? []) {
      if (enabledQuests.has(quest.id) && !engine.isDefinitionQuestEnabledForVersion(quest.id, resolved.supply)) {
        return null;
      }
    }
  }
  for (const target of measurementTargets) {
    if (!engine.isDefinitionAreaEnabledForVersion(target.areaId, resolved.supply)) return null;
    if (target.kind === 'elite-quest' && !engine.isDefinitionQuestEnabledForVersion(target.questId, resolved.supply)) {
      return null;
    }
  }
  return resolved;
}

/**
 * Builds a single unified Update Plan covering areas, quests, equipment,
 * depthGrowth, balance version, bossBalance, publish targets, and latest pointer.
 */
export function buildUnifiedUpdatePlan({
  kind,
  root,
  engine,
  manifest,
  depth = null,
  regionSteps = [],
  depthGrowth = null,
  depthGrowthRegionId = null,
  bossBalance = null,
  bossBalanceRegionId = null,
  undoRegionId = null,
  keepLatest = false,
  requireRegionDirs = true,
}) {
  const { editions: existingEditions } = manifest;
  const baseVersions = resolveBaseVersions(engine, existingEditions);
  const latestBefore = manifest.latest ?? baseVersions.supply;

  if (kind === 'undo-version') {
    const last = existingEditions.at(-1);
    if (!last || last.regionId !== undoRegionId) {
      throw new Error('Only the latest generated edition can be undone');
    }
    const remaining = existingEditions.slice(0, -1);
    const nextVersions = resolveBaseVersions(engine, remaining);
    const latestAfter = remaining.some(e => e.versions.supply === latestBefore)
      ? latestBefore
      : nextVersions.supply;
    return {
      schemaVersion: EDITION_UPDATE_PLAN_SCHEMA_VERSION,
      kind,
      scope: {
        depth: engine.getRegisteredRegion(last.regionId)?.region.depth ?? depth,
        regionIds: [last.regionId],
      },
      noop: false,
      baseVersions,
      targetVersions: nextVersions,
      latest: {
        before: latestBefore,
        after: latestAfter,
      },
      editions: [],
      removedEdition: last,
      publishTargets: {
        areas: [],
        quests: [],
        equipmentSets: [],
        depthGrowth: last.depthGrowth ?? null,
        bossBalance: last.bossBalance ?? {},
        measurementTargets: [],
      },
      counts: {
        editionsAdded: 0,
        editionsRemoved: 1,
        areasAdded: 0,
        questsAdded: 0,
        equipmentSets: 0,
        bossBalanceEncounters: Object.keys(last.bossBalance ?? {}).length,
        measurementTargets: 0,
      },
    };
  }

  // Verify parent area/quest parity across all 3 families before planning
  const parentAreasSupply = engine.enabledDefinitionAreaIdsForVersion(baseVersions.supply);
  const parentQuestsSupply = engine.enabledDefinitionQuestIdsForVersion(baseVersions.supply);
  for (const family of EXECUTION_FAMILIES) {
    const familyAreas = engine.enabledDefinitionAreaIdsForVersion(baseVersions[family]);
    if (stable([...familyAreas].sort()) !== stable([...parentAreasSupply].sort())) {
      throw new Error(`Parent area visibility differs: ${baseVersions[family]}`);
    }
    const familyQuests = engine.enabledDefinitionQuestIdsForVersion(baseVersions[family]);
    if (stable([...familyQuests].sort()) !== stable([...parentQuestsSupply].sort())) {
      throw new Error(`Parent quest visibility differs: ${baseVersions[family]}`);
    }
  }

  let cursorParents = {
    supply: baseVersions.supply,
    campaign: baseVersions.campaign,
    equipment: baseVersions.equipment,
  };
  let cursorBalance = baseVersions.balance;
  let visibleAreas = new Set(parentAreasSupply);
  let enabledQuests = new Set(parentQuestsSupply);
  const activeDepthGrowth = [...engine.depthGrowthForVersion(baseVersions.supply)];

  const newEditions = [];
  const plannedAreas = [];
  const plannedQuests = [];
  const touchedRegionEntries = [];
  const touchedRegionIdSet = new Set();

  const pushEdition = (regionId, payload) => {
    const versions = Object.fromEntries(
      EXECUTION_FAMILIES.map(family => [family, nextMinor(cursorParents[family])]),
    );
    for (const version of Object.values(versions)) {
      if (Object.hasOwn(engine.NECROMANCE_EXECUTION_REGISTRY, version)) {
        throw new Error(`Version already exists: ${version}`);
      }
      if (newEditions.some(ed => Object.values(ed.versions).includes(version))) {
        throw new Error(`Duplicate planned version: ${version}`);
      }
    }
    const balanceVersion = nextMinor(cursorBalance);
    const edition = {
      regionId,
      areaIds: payload.areaIds ?? [],
      balanceVersion,
      versions,
      parents: { ...cursorParents },
      ...(payload.depthGrowth ? { depthGrowth: payload.depthGrowth } : {}),
      ...(payload.questIds?.length ? { questIds: payload.questIds } : {}),
      ...(payload.bossBalance && Object.keys(payload.bossBalance).length ? { bossBalance: payload.bossBalance } : {}),
    };
    newEditions.push(edition);
    cursorParents = versions;
    cursorBalance = balanceVersion;
    return edition;
  };

  // 1. Optional depthGrowth edition
  let plannedDepthGrowth = null;
  if (depthGrowth) {
    const alreadyExists = existingEditions.some(item => item.depthGrowth?.depth === depthGrowth.depth);
    if (!alreadyExists) {
      if (!depthGrowthRegionId) {
        throw new Error('depthGrowth requires a primary regionId');
      }
      const primaryEntry = engine.getRegisteredRegion(depthGrowthRegionId);
      if (!primaryEntry) {
        throw new Error(`Unknown primary region for depthGrowth: ${depthGrowthRegionId}`);
      }
      if (!touchedRegionIdSet.has(depthGrowthRegionId)) {
        touchedRegionIdSet.add(depthGrowthRegionId);
        touchedRegionEntries.push(primaryEntry);
      }
      activeDepthGrowth.push(depthGrowth);
      plannedDepthGrowth = depthGrowth;
      pushEdition(depthGrowthRegionId, { areaIds: [], depthGrowth });
    }
  }

  // 2. Region area + quest steps (single region or full depth batch)
  for (const step of regionSteps) {
    const entry = engine.getRegisteredRegion(step.regionId);
    if (!entry) {
      throw new Error(`Region is not registered in cardinal-engine: ${step.regionId}`);
    }
    const regionDirRel = step.regionDirRel ?? `packages/cardinal-engine/src/execution/regions/${regionIdToSlug(step.regionId)}`;
    inspectRegionDiskConsistency(root, regionDirRel, entry, { requireDir: requireRegionDirs });
    if (!touchedRegionIdSet.has(step.regionId)) {
      touchedRegionIdSet.add(step.regionId);
      touchedRegionEntries.push(entry);
    }

    let addedAreas = [];
    if (step.activateAreas !== false) {
      const areaPlan = planAreasForStep(engine, entry, visibleAreas, activeDepthGrowth, step.requestedAreaIds);
      addedAreas = areaPlan.added;
      visibleAreas = areaPlan.visible;
    }

    // Validate quest definitions for this region against visible areas when all implemented areas are visible
    const allImplementedVisible = entry.implementedAreaIds.every(id => visibleAreas.has(id));
    if (step.includeQuests !== false && allImplementedVisible) {
      validateRegionQuestDefinitions(engine, entry, visibleAreas);
    } else if (step.includeQuests !== false) {
      validateRegionQuestDefinitions(engine, entry, null);
    }

    let addedQuests = [];
    if (step.includeQuests !== false) {
      const questPlan = planQuestsForStep(
        engine,
        entry,
        visibleAreas,
        enabledQuests,
        step.requestedQuestIds,
        { allowAlreadyEnabled: step.allowAlreadyEnabledQuests ?? true },
      );
      addedQuests = questPlan.added;
      enabledQuests = questPlan.enabledAfter;
    }

    if (addedAreas.length > 0 || addedQuests.length > 0) {
      pushEdition(step.regionId, {
        areaIds: addedAreas,
        questIds: addedQuests,
      });
      for (const areaId of addedAreas) {
        const area = entry.areasById[areaId];
        plannedAreas.push({
          regionId: step.regionId,
          areaId,
          bossEncounterId: area.boss.encounterId,
          depthBossEncounterId: area.depthBoss?.encounterId ?? null,
        });
      }
      for (const questId of addedQuests) {
        const quest = entry.quests.find(q => q.id === questId);
        plannedQuests.push({
          regionId: step.regionId,
          areaId: quest.areaId,
          questId: quest.id,
          kind: quest.kind,
          encounterId: quest.encounter?.id ?? null,
        });
      }
    }
  }

  // 3. Optional bossBalance edition (bake-boss)
  if (bossBalance && Object.keys(bossBalance).length > 0) {
    if (!bossBalanceRegionId) throw new Error('bossBalance requires bossBalanceRegionId');
    const entry = engine.getRegisteredRegion(bossBalanceRegionId);
    if (entry && !touchedRegionIdSet.has(bossBalanceRegionId)) {
      touchedRegionIdSet.add(bossBalanceRegionId);
      touchedRegionEntries.push(entry);
    }
    pushEdition(bossBalanceRegionId, { areaIds: [], bossBalance });
  }

  const targetDepths = [
    ...(depth !== null ? [depth] : []),
    ...touchedRegionEntries.map(e => e.region.depth),
    ...(plannedDepthGrowth ? [plannedDepthGrowth.depth] : []),
  ];
  const equipmentSets = collectEquipmentSets(engine, activeDepthGrowth, targetDepths);
  const measurementTargets = buildMeasurementTargetsForRegions(touchedRegionEntries, visibleAreas, enabledQuests);

  const cursorVersions = {
    supply: cursorParents.supply,
    campaign: cursorParents.campaign,
    equipment: cursorParents.equipment,
    balance: cursorBalance,
  };
  const noop = newEditions.length === 0;
  // Staged editions may be appended after manifest.latest without promoting latest.
  // A no-op plan must never silently promote latest to an unpromoted staged edition.
  const latestAfter = noop || keepLatest ? latestBefore : cursorVersions.supply;
  const targetVersions = noop && latestBefore && latestBefore !== cursorVersions.supply
    ? (editionCoversNoopTargets(engine, latestBefore, {
        targetDepths,
        activeDepthGrowth,
        equipmentSets,
        measurementTargets,
        touchedRegionEntries,
        visibleAreas,
        enabledQuests,
      }) ?? cursorVersions)
    : cursorVersions;

  return {
    schemaVersion: EDITION_UPDATE_PLAN_SCHEMA_VERSION,
    kind,
    scope: {
      depth: depth ?? (touchedRegionEntries[0]?.region.depth ?? null),
      regionIds: touchedRegionEntries.map(e => e.region.regionId),
    },
    noop,
    baseVersions,
    targetVersions,
    latest: {
      before: latestBefore,
      after: latestAfter,
    },
    editions: newEditions,
    publishTargets: {
      areas: plannedAreas,
      quests: plannedQuests,
      equipmentSets,
      depthGrowth: plannedDepthGrowth,
      bossBalance: bossBalance ?? {},
      measurementTargets,
    },
    counts: {
      editionsAdded: newEditions.length,
      areasAdded: plannedAreas.length,
      questsAdded: plannedQuests.length,
      equipmentSets: equipmentSets.length,
      bossBalanceEncounters: Object.keys(bossBalance ?? {}).length,
      measurementTargets: measurementTargets.length,
    },
  };
}

/**
 * Verifies the staged compiled candidate engine against the Update Plan BEFORE
 * writing editions.json or switching latest. Throws on any mismatch.
 */
export function verifyStagedUpdatePlan({
  baseline,
  candidate,
  plan,
  customVerify = null,
}) {
  const beforeVersions = Object.keys(baseline.NECROMANCE_EXECUTION_REGISTRY);
  const afterVersions = Object.keys(candidate.NECROMANCE_EXECUTION_REGISTRY);

  const affectedVersions = plan.kind === 'undo-version'
    ? Object.values(plan.removedEdition.versions)
    : plan.editions.flatMap(edition => Object.values(edition.versions));

  const expectedRegistryVersions = plan.kind === 'undo-version'
    ? beforeVersions.filter(v => !affectedVersions.includes(v))
    : [...beforeVersions, ...affectedVersions];

  if (stable([...expectedRegistryVersions].sort()) !== stable([...afterVersions].sort())) {
    throw new Error('Staging verification failed: unexpected execution registry changes');
  }

  // 1. Legacy save compatibility: every preserved execution version keeps identical rulesDigest & visibility
  const preservedVersions = plan.kind === 'undo-version' ? afterVersions : beforeVersions;
  for (const version of preservedVersions) {
    const oldDigest = baseline.NecromanceExecutionRules.binding(version).rulesDigest;
    const newDigest = candidate.NecromanceExecutionRules.binding(version).rulesDigest;
    if (oldDigest !== newDigest) {
      throw new Error(`Staging verification failed: existing rulesDigest changed for ${version}`);
    }
    const oldAreas = [...baseline.enabledDefinitionAreaIdsForVersion(version)].sort();
    const newAreas = [...candidate.enabledDefinitionAreaIdsForVersion(version)].sort();
    if (stable(oldAreas) !== stable(newAreas)) {
      throw new Error(`Staging verification failed: existing enabled areas changed for ${version}`);
    }
    const oldQuests = [...baseline.enabledDefinitionQuestIdsForVersion(version)].sort();
    const newQuests = [...candidate.enabledDefinitionQuestIdsForVersion(version)].sort();
    if (stable(oldQuests) !== stable(newQuests)) {
      throw new Error(`Staging verification failed: existing enabled quests changed for ${version}`);
    }
  }

  // 2. Verify latest pointer resolves cleanly in the staged engine
  if (candidate.NECROMANCE_LATEST_EXECUTION_VERSION !== plan.latest.after) {
    throw new Error(
      `Staging verification failed: NECROMANCE_LATEST_EXECUTION_VERSION (${candidate.NECROMANCE_LATEST_EXECUTION_VERSION}) !== plan.latest.after (${plan.latest.after})`,
    );
  }
  if (!Object.hasOwn(candidate.NECROMANCE_EXECUTION_REGISTRY, plan.latest.after)) {
    throw new Error(`Staging verification failed: latest version ${plan.latest.after} is not registered`);
  }

  // 3. Verify each planned edition's IDs, counts, balance, equipment, and visibility
  if (plan.kind !== 'undo-version') {
    let expectedAreas = new Set(baseline.enabledDefinitionAreaIdsForVersion(plan.baseVersions.supply));
    let expectedQuests = new Set(baseline.enabledDefinitionQuestIdsForVersion(plan.baseVersions.supply));
    let totalAreasAdded = 0;
    let totalQuestsAdded = 0;

    for (const edition of plan.editions) {
      const parentAreas = new Set(expectedAreas);
      const parentQuests = new Set(expectedQuests);
      for (const areaId of edition.areaIds) {
        if (expectedAreas.has(areaId)) {
          throw new Error(`Staging verification failed: duplicate area activation ${areaId}`);
        }
        expectedAreas.add(areaId);
        totalAreasAdded++;
      }
      for (const questId of edition.questIds ?? []) {
        if (expectedQuests.has(questId)) {
          throw new Error(`Staging verification failed: duplicate quest activation ${questId}`);
        }
        expectedQuests.add(questId);
        totalQuestsAdded++;
      }

      for (const family of EXECUTION_FAMILIES) {
        const version = edition.versions[family];
        const parent = edition.parents[family];
        if (!candidate.regionEditionForVersion(version)) {
          throw new Error(`Staging verification failed: regionEditionForVersion failed for ${version}`);
        }
        // Ensure binding computes cleanly
        const binding = candidate.NecromanceExecutionRules.binding(version);
        if (!binding?.rulesDigest) {
          throw new Error(`Staging verification failed: missing rulesDigest for ${version}`);
        }
        const actualAreas = candidate.enabledDefinitionAreaIdsForVersion(version);
        if (actualAreas.size !== expectedAreas.size ||
            stable([...actualAreas].sort()) !== stable([...expectedAreas].sort())) {
          throw new Error(`Staging verification failed: area visibility or count mismatch for ${version}`);
        }
        const actualQuests = candidate.enabledDefinitionQuestIdsForVersion(version);
        if (actualQuests.size !== expectedQuests.size ||
            stable([...actualQuests].sort()) !== stable([...expectedQuests].sort())) {
          throw new Error(`Staging verification failed: quest visibility or count mismatch for ${version}`);
        }
        for (const questId of edition.questIds ?? []) {
          const snapshot = candidate.getRegisteredDefinitionRegionsSnapshot(actualAreas, actualQuests);
          if (!snapshot[edition.regionId]?.quests?.some(q => q.id === questId) ||
              candidate.getRegisteredQuest(questId, parent)) {
            throw new Error(`Staging verification failed: unexpected quest activation for ${questId} in ${version}`);
          }
        }
        // Check parent was NOT mutated
        const actualParentAreas = candidate.enabledDefinitionAreaIdsForVersion(parent);
        if (actualParentAreas.size !== parentAreas.size) {
          throw new Error(`Staging verification failed: parent area count drifted for ${parent}`);
        }
        const actualParentQuests = candidate.enabledDefinitionQuestIdsForVersion(parent);
        if (actualParentQuests.size !== parentQuests.size) {
          throw new Error(`Staging verification failed: parent quest count drifted for ${parent}`);
        }

        const balance = candidate.openingBalanceForRegionEdition(version);
        if (!balance || balance.version !== edition.balanceVersion) {
          throw new Error(`Staging verification failed: balanceVersion mismatch for ${version}`);
        }
        for (const [encounterId, bps] of Object.entries(edition.bossBalance ?? {})) {
          for (const [field, value] of Object.entries(bps)) {
            if (balance[field][encounterId] !== value) {
              throw new Error(`Staging verification failed: bossBalance mismatch for ${encounterId}.${field} in ${version}`);
            }
          }
        }

        if (edition.depthGrowth) {
          const { depth, levelCap, equipmentSet, skills } = edition.depthGrowth;
          if (candidate.equipmentSetForDepth(version, depth) !== equipmentSet) {
            throw new Error(`Staging verification failed: equipmentSet mismatch for depth ${depth} in ${version}`);
          }
          if (candidate.getEditionLevelCap(version) !== levelCap) {
            throw new Error(`Staging verification failed: levelCap mismatch for depth ${depth} in ${version}`);
          }
          const schedule = candidate.necromanceSkillLearnSchedule(version);
          for (const skill of skills) {
            if (!schedule.some(s => s.level === skill.level && s.abilityId === skill.abilityId)) {
              throw new Error(`Staging verification failed: skill ${skill.abilityId} missing at Lv.${skill.level} in ${version}`);
            }
          }
        }
      }
    }

    if (totalAreasAdded !== plan.counts.areasAdded || totalQuestsAdded !== plan.counts.questsAdded) {
      throw new Error(
        `Staging verification failed: count mismatch (areas ${totalAreasAdded}/${plan.counts.areasAdded}, quests ${totalQuestsAdded}/${plan.counts.questsAdded})`,
      );
    }

    // 4. Verify targetVersions quad & publishTargets at targetVersions.supply
    const resolvedTarget = resolveEditionVersions(candidate, plan.targetVersions.supply);
    if (!resolvedTarget || stable(resolvedTarget) !== stable(plan.targetVersions)) {
      throw new Error(`Staging verification failed: targetVersions do not resolve cleanly (${JSON.stringify(plan.targetVersions)})`);
    }
    for (const eq of plan.publishTargets.equipmentSets) {
      for (const family of ['supply', 'equipment']) {
        const resolvedSet = candidate.equipmentSetForDepth(plan.targetVersions[family], eq.depth);
        if (resolvedSet !== eq.equipmentSet) {
          throw new Error(`Staging verification failed: equipmentSet for depth ${eq.depth} in ${plan.targetVersions[family]} resolved to ${resolvedSet}, expected ${eq.equipmentSet}`);
        }
      }
    }
    for (const target of plan.publishTargets.measurementTargets) {
      if (!candidate.isDefinitionAreaEnabledForVersion(target.areaId, plan.targetVersions.supply)) {
        throw new Error(`Staging verification failed: measurement target area ${target.areaId} is not enabled in ${plan.targetVersions.supply}`);
      }
      if (target.kind === 'elite-quest' && !candidate.isDefinitionQuestEnabledForVersion(target.questId, plan.targetVersions.supply)) {
        throw new Error(`Staging verification failed: measurement target quest ${target.questId} is not enabled in ${plan.targetVersions.supply}`);
      }
      const regionEntry = candidate.getRegisteredRegion(target.regionId);
      const prereq = regionEntry?.region.unlock.requiresRegionClear;
      if (prereq && prereq !== 'NR_FALLEN_CAPITAL') {
        const prereqClearArea = candidate.getRegisteredRegion(prereq)?.region.clearAreaId;
        if (!prereqClearArea || !candidate.isDefinitionAreaEnabledForVersion(prereqClearArea, plan.targetVersions.supply)) {
          throw new Error(`Staging verification failed: prerequisite region ${prereq} for ${target.regionId} is not enabled in ${plan.targetVersions.supply}`);
        }
      }
    }
  }

  if (customVerify) {
    customVerify(candidate, plan);
  }

  return {
    preservedCount: preservedVersions.length,
    latest: candidate.NECROMANCE_LATEST_EXECUTION_VERSION,
  };
}
