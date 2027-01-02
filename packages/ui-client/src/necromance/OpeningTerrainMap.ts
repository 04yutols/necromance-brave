import { NecromanceOpeningRules, NecromanceRegionalRules, getRegisteredRegion, getRegisteredRegions, isDefinitionAreaEnabledForVersion } from '@necromance/cardinal-engine';
import type { DepthUnlockCondition } from '@necromance/cardinal-engine';
import { firstDepthBossVictory, hasPendingDepthNotice, getNecromanceRegionClear, isDefinitionRegionUnlocked } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { explorationChoices } from './OpeningChoices.js';

import { depthMaps } from './MapArtCatalog.js';

const chapters = NecromanceRegionalRules.snapshot().chapters;
const regionLabels: Readonly<Record<string, string>> = {
  NR_FALLEN_CAPITAL: '陥没した王都', NR_GHOST_CITY: '幽霊都市', NR_FORGOTTEN_RIDGE: '忘却の山稜',
  NR_WAR_FORT: '魔将の砦', NR_OLD_TEMPLE: '旧神の神殿', NR_WAILING_BASIN: '慟哭の堆積盆地',
  NR_DEEP_GATEWAY: '直轄深域の関門', NR_CORRUPT_FOREST: '腐海の森', NR_CASTLE_GATE: '絶望の城門',
  NR_CASTLE_LABS: '魔王城深部', NR_THRONE_APPROACH: '玉座への通路', NR_THRONE: '玉座の間',
};
const openingDepth = NecromanceOpeningRules.site('D1_ENTRY').depth!;
export const openingRegionId = chapters.find(chapter => chapter.minDepth <= openingDepth && openingDepth <= chapter.maxDepth)!.regionId;

export function campaignMapRegion(depth: number) {
  const id = chapters.find(chapter => chapter.minDepth <= depth && depth <= chapter.maxDepth)?.regionId;
  return id ? { id, label: regionLabels[id] ?? '確保済みの連絡路' } : undefined;
}

export function definitionRegionUnlockText(prerequisiteId: string): string {
  const label = getRegisteredRegion(prerequisiteId)?.region.label ?? regionLabels[prerequisiteId] ?? prerequisiteId;
  return `${label}を制覇すると解禁`;
}

export function isDepthBossVictorySatisfied(
  save: NecromanceSave,
  condition: { readonly regionId: string; readonly areaId: string },
): boolean {
  const area = getRegisteredRegion(condition.regionId)?.areasById[condition.areaId];
  return Boolean(area?.depthBoss && isDefinitionAreaEnabledForVersion(area.areaId, save.rules.rulesetVersion) &&
    firstDepthBossVictory(save, area.depthBoss.encounterId));
}

export function isDepthUnlockConditionSatisfied(
  save: NecromanceSave,
  condition: DepthUnlockCondition | null | undefined,
): boolean {
  if (!condition) return false;
  if (condition.kind === 'INITIAL') return true;
  if (condition.kind === 'REGION_CLEAR') {
    return Boolean(getNecromanceRegionClear(save, condition.regionId));
  }
  return isDepthBossVictorySatisfied(save, condition);
}

export function depthUnlockConditionText(condition: DepthUnlockCondition | null | undefined): string {
  if (!condition || condition.kind === 'INITIAL') return '';
  if (condition.kind === 'REGION_CLEAR') {
    return definitionRegionUnlockText(condition.regionId);
  }
  const regionLabel = getRegisteredRegion(condition.regionId)?.region.label ?? regionLabels[condition.regionId] ?? condition.regionId;
  return `${regionLabel}の門番に勝利すると解禁`;
}

function resolveMapSlotUnlock(depth: number, regionId: string): DepthUnlockCondition | null | undefined {
  return depthMaps.find(map => map.depth === depth)?.slots.find(slot => slot.id === regionId)?.unlock;
}

function isMapSlotRegionUnlocked(save: NecromanceSave, depth: number, regionId: string): boolean {
  const slotUnlock = resolveMapSlotUnlock(depth, regionId);
  if (slotUnlock?.kind === 'DEPTH_BOSS_VICTORY' || slotUnlock?.kind === 'INITIAL') {
    const entry = getRegisteredRegion(regionId);
    if (!entry) return false;
    const enabled = entry.implementedAreaIds.some(id => isDefinitionAreaEnabledForVersion(id, save.rules.rulesetVersion));
    return enabled && isDepthUnlockConditionSatisfied(save, slotUnlock);
  }
  return isDefinitionRegionUnlocked(save, regionId);
}

export function availableMaps(save: NecromanceSave) {
  return depthMaps.filter(({ gate, depth, slots }) => !gate ||
    ((depth !== 5 || (save.progression.jobs?.gate ?? 0) >= 3) &&
      isDepthBossVictorySatisfied(save, gate) && (depth < 3 || slots.some(slot =>
      getRegisteredRegion(slot.id)?.implementedAreaIds.some(id => isDefinitionAreaEnabledForVersion(id, save.rules.rulesetVersion))))));
}

export function observeMapUnlock(before: NecromanceSave, after: NecromanceSave, values: Record<string, string>, returned: boolean) {
  const maps = availableMaps(after);
  const newlyOpened = maps.find(map => map.gate && !availableMaps(before).includes(map));
  if (newlyOpened) values.pendingDepth = String(newlyOpened.depth);
  if (returned && !values.pendingDepth) {
    // The return command can fold the outbox. Inspect its persisted input.
    const pending = maps.find(({ gate }) => {
      if (!gate) return false;
      const boss = getRegisteredRegion(gate.regionId)?.areasById[gate.areaId]?.depthBoss;
      return boss && hasPendingDepthNotice(before, boss.encounterId);
    });
    if (pending) values.pendingDepth = String(pending.depth);
  }
  const opened = maps.find(map => String(map.depth) === values.pendingDepth);
  if (returned && opened?.gate) {
    values.mapDepth = values.pendingDepth;
    values.mapArrival = opened.gate.arrival;
    values.mapNotice = opened.gate.notice;
    values[`mapLastRegion${opened.depth}`] = opened.slots[0].id;
    delete values.pendingDepth;
  }
}

export function lockedMapRegions(save: NecromanceSave, depth: number = openingDepth) {
  return getRegisteredRegions().flatMap(({ region, implementedAreaIds }) => {
    if (region.depth !== depth || !implementedAreaIds.some(id => isDefinitionAreaEnabledForVersion(id, save.rules.rulesetVersion))) {
      return [];
    }
    if (isMapSlotRegionUnlocked(save, depth, region.regionId)) return [];
    const slotUnlock = resolveMapSlotUnlock(depth, region.regionId) ?? {
      kind: 'REGION_CLEAR' as const,
      regionId: region.unlock.requiresRegionClear,
    };
    return [{
      id: region.regionId, label: region.label,
      unlockText: depthUnlockConditionText(slotUnlock),
    }];
  });
}

export function departureRegions(save: NecromanceSave, allowLegacyCampaign = false, depth: number = openingDepth): { id: string; label: string; cleared: boolean }[] {
  const first: { id: string; label: string; cleared: boolean } = {
    id: openingRegionId,
    label: regionLabels[openingRegionId],
    cleared: openingRegionId === 'NR_FALLEN_CAPITAL' && Boolean(getNecromanceRegionClear(save, 'NR_FALLEN_CAPITAL')),
  };
  const regions: { id: string; label: string; cleared: boolean }[] = depth === openingDepth ? [first] : [];
  for (const entry of getRegisteredRegions()) {
    if (entry.region.depth !== depth || !isMapSlotRegionUnlocked(save, depth, entry.region.regionId)) continue;
    regions.push({
      id: entry.region.regionId,
      label: entry.region.label,
      cleared: Boolean(getNecromanceRegionClear(save, entry.region.regionId)),
    });
  }
  if (!allowLegacyCampaign || depth !== openingDepth) return regions;
  const campaign = save.campaign && explorationChoices(save, true).some(choice => choice.id === 'campaign-enter') ?
    campaignMapRegion(save.campaign.connectedThrough) : undefined;
  if (campaign && !regions.some(r => r.id === campaign.id)) {
    regions.push({ ...campaign, cleared: false });
  }
  return regions;
}

export function depthDoorLabel(save: NecromanceSave, areaId: string) {
  if (areaId === 'DOUBLE_BLOCKADE_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_DB_DEPTH_10_BLOCKADE_WARDEN') ? '魔将直属の封鎖守に再戦' : '魔将直属の封鎖守に挑む';
  }
  if (areaId === 'EMPTY_COFFIN_CHAPEL_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_EC_DEPTH_9_SHADOW_KEEPER') ? '勇者の影を預かる者に再戦' : '勇者の影を預かる者に挑む';
  }
  if (areaId === 'DISCARD_VALLEY_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_DV_DEPTH_8_REQUISITION_OFFICER') ? '直轄深域の徴用官に再戦' : '直轄深域の徴用官に挑む';
  }
  if (areaId === 'COCOON_NEST_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_CN_DEPTH_7_MOTHER') ? '名簿の外の母に再戦' : '名簿の外の母に挑む';
  }
  if (areaId === 'ROSTER_GRAVEYARD_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_RG_DEPTH_6_REGISTRAR') ? '直轄深域の登録官に再戦' : '直轄深域の登録官に挑む';
  }
  if (areaId === 'WAILING_BASIN_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_WB_DEPTH_5_GATEKEEPER') ? '直轄深域の関門守に再戦' : '直轄深域の関門守に挑む';
  }
  if (areaId === 'NAMELESS_GRAVE_HILL_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_NG_DEPTH_4_ASH_PILGRIM') ? '灰の巡礼者に再戦' : '灰の巡礼者に挑む';
  }
  if (areaId === 'DEMON_ALTAR_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_DA_DEPTH_3_SUCCESSOR') ? '継承者に再戦' : '継承者に挑む';
  }
  if (areaId === 'BOTTOM_COURT_AREA_07') {
    return firstDepthBossVictory(save, 'ENC_BC_DEPTH_2_JUDGE') ? '底の判決者に再戦' : '底の判決者に挑む';
  }
  return availableMaps(save).some(item => item.gate?.areaId === areaId)
    ? '底への扉 · 門番に再戦' : '底への扉を開く · 門番に挑む';
}
