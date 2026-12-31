import { undeadCapacity } from '@necromance/cardinal-engine';
import { journeyGrowth, journeyReceipts } from './ResultGrowthPresentation.js';
import {
  executionTuning,
  NecromanceRules,
  getRegisteredDefinitionEncounter,
  getRegisteredRegion,
  getRegisteredRegionArea,
  getRegisteredRegions,
  hasNecromanceBattleRedesignStage2,
  necromanceNewlyLearnedSkills,
  necromanceSkillSlotLimit,
} from '@necromance/cardinal-engine';
import type {
  NecromanceBattleResult,
  NecromanceJourneyResult,
  NecromanceLastDamageKind,
  NecromanceResults,
  NecromanceSave,
  OpeningRequestView,
} from '@necromance/core-runtime';
import {
  equippedHeroAbilities,
  firstDepthBossVictory,
  formatRemainingHpPercent,
  getNecromanceOpeningRequests,
  hasNecromanceOpeningFlow,
  isCloseDefeat,
  jobInheritedBps,
  jobStars,
  necromanceJobs,
  necromanceJobStatLabels,
  projectNecromanceCampaign,
  projectNecromanceStory,
} from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { ItemComparisonComponent } from './components/ItemComparisonComponent.js';
import { atDepartureHub, completedObjectives, objective, unavailable } from './OpeningChoices.js';
import { availableMaps } from './OpeningTerrainMap.js';
import { abilityName } from './TacticalBattle.js';
import { undeadRoleDetail, undeadRoleLabel } from './PreparationViews.js';
import { adoptedBattleBackgroundByKey, resolveBattleBackgroundByAreaId } from './BattleEnvCatalog.js';
import { resolveAdoptedArtForEncounter, resolveAdoptedArtForSpecies } from './EnemyArtCatalog.js';
import { undeadArtworkSvg } from './BattleArtwork.js';
import { equipmentIconImg, resolveAdoptedEquipmentIcon } from './EquipmentIconCatalog.js';
import { acquiredDropItems, finalDropCards } from './FinalVfx.js';
import {
  areEquipmentPassivesActive,
  displayEquipmentItemStats,
  EQUIPMENT_RARITY_LABELS,
  EQUIPMENT_RARITY_RANK,
  EQUIPMENT_SLOT_PRIORITY_STATS,
  EQUIPMENT_STAT_LABELS,
  equipmentNameWithType,
  formatEquipmentPassiveForVersion,
  formatEquipmentStatAmount,
  formatEquipmentStatDelta,
} from './EquipmentPresentation.js';
import { s2Header, s2HeroArtImg, s2Icon, s2GrowthGauge, s2UndeadArt, s2SectionHead } from './Stage2UiKit.js';

const outcomes = { VICTORY: '勝利', DEFEAT: '敗北', RETREAT: '撤退' };
const states = { IN_PROGRESS: '冒険中', RETURNED: '帰還', DEFEAT: '敗北・安全点へ退避' };
const signed = (n: number) => (n >= 0 ? '+' : '') + n;
const ledgerFound = (n: number) => (n > 0 ? '+' + n : '0');
const ledgerUsed = (n: number) => (n > 0 ? String(n) : '0');
const ledgerCarried = (n: number) => (n > 0 ? '+' + n : String(n));

const AREA_META: Readonly<Record<string, { region: string; code: string; label: string; nextUnlock?: string }>> = {
  COLLAPSED_ROAD: { region: '陥没した王都', code: 'A', label: '崩落街道', nextUnlock: '旧水門跡' },
  OLD_SLUICE: { region: '陥没した王都', code: 'B', label: '旧水門跡', nextUnlock: '旧市街の番所' },
  OLD_TOWN_GUARDHOUSE: { region: '陥没した王都', code: 'C', label: '旧市街の番所（仮）', nextUnlock: '鐘楼跡' },
  BELL_TOWER_RUINS: { region: '陥没した王都', code: 'D', label: '鐘楼跡（仮）', nextUnlock: '崩れた兵舎' },
  COLLAPSED_BARRACKS: { region: '陥没した王都', code: 'E', label: '崩れた兵舎', nextUnlock: '王都内郭の納骨路' },
  INNER_OSSUARY: { region: '陥没した王都', code: 'F', label: '王都内郭の納骨路', nextUnlock: '執行の間' },
  EXECUTION_HALL: { region: '陥没した王都', code: 'G', label: '執行の間', nextUnlock: '錆びた凱旋路' },
};

function resolveAreaMeta(journey: NecromanceJourneyResult) {
  if (journey.areaId && AREA_META[journey.areaId]) {
    const base = AREA_META[journey.areaId];
    return {
      region: base.region,
      code: base.code,
      label: journey.areaLabel ?? base.label,
      nextUnlock: base.nextUnlock,
    };
  }
  const registered = journey.areaId ? getRegisteredRegionArea(journey.areaId) : undefined;
  if (registered) {
    const idx = registered.region.areas.findIndex(a => a.areaId === registered.area.areaId);
    const nextArea = idx >= 0 ? registered.region.areas[idx + 1] : undefined;
    return {
      region: registered.region.label,
      code: String(idx + 1).padStart(2, '0'),
      label: journey.areaLabel ?? registered.area.label,
      nextUnlock: nextArea?.label,
    };
  }
  return {
    region: '魔界探索',
    code: `深度 ${journey.highestDepth}`,
    label: journey.areaLabel ?? journey.location,
    nextUnlock: undefined,
  };
}

function formatRequestRewardSummary(reward: OpeningRequestView['reward']): string {
  const parts: string[] = [];
  if (reward.xp !== null) {
    parts.push(`経験値 +${reward.xp}`);
  }
  if (reward.supply) {
    const itemName = reward.supply.item === 'MEDICINE' ? '携行薬' : '研究残滓';
    parts.push(`${itemName} × ${reward.supply.quantity}`);
  }
  return parts.join(' · ') || '達成報酬受け取り済み';
}

function ledgerIconSvg(id: 'remnants' | 'medicine' | 'col') {
  if (id === 'remnants') return s2Icon('remnant', 'nc-ledger-icon nc-ledger-icon-remnant');
  if (id === 'medicine') return s2Icon('potion', 'nc-ledger-icon nc-ledger-icon-medicine');
  return s2Icon('coin', 'nc-ledger-icon nc-ledger-icon-col');
}

export const battleResultText = (b: NecromanceBattleResult) =>
  outcomes[b.outcome] + (b.outcome === 'VICTORY' ? ' +' + b.col + ' Col / 成長 +' + b.xp + ' XP' : ' / 勝利報酬なし');

const go = (id: string, label: string, itemId?: string) =>
  `<button type="button" data-result-go="${id}"${itemId ? ' data-result-item="' + esc(itemId) + '"' : ''}>${esc(label)}</button>`;

export const bodyChoiceLabels = { ACQUIRE: '死霊化', MATERIAL: '素材化', PASS: '見送る' } as const;

export interface BattleFirstClearInfo {
  readonly kind: 'area' | 'region' | 'depth';
  readonly eventId: string;
  readonly areaId?: string;
  readonly title: string;
  readonly subtitle: string;
  readonly bossName: string;
  readonly unlockText: string;
  readonly artUrl?: string;
}

export type BattleSettlementMode = 'auto-explore' | 'unique' | 'boss' | 'body' | 'combined';

export interface BattleSettlementPlan {
  readonly mode: BattleSettlementMode;
  readonly showPanel: boolean;
  readonly requiredTaps: 0 | 1;
  readonly hasBody: boolean;
  readonly hasAcquiredUnique: boolean;
  readonly hasFirstClear: boolean;
}

export interface BattleSettlementViewOptions {
  readonly firstClear?: BattleFirstClearInfo;
  readonly growthLines?: readonly string[];
  readonly paused?: boolean;
  readonly protectionReason?: { readonly code: string; readonly label: string };
}

const DEPTH_BOSS_NAMES: Readonly<Record<string, string>> = {
  ENC_FP_DEPTH_1_GATEKEEPER: '底への門番',
  ENC_BC_DEPTH_2_JUDGE: '底の判決者',
  ENC_DA_DEPTH_3_SUCCESSOR: '継承者',
  ENC_NG_DEPTH_4_ASH_PILGRIM: '灰の巡礼者',
};

const AREA_BOSS_NAMES: Readonly<Record<string, string>> = {
  COLLAPSED_ROAD: '崩落街道の守護者',
  OLD_SLUICE: '水門の怨霊騎士',
  OLD_TOWN_GUARDHOUSE: '番所の重殻蟲',
  BELL_TOWER_RUINS: '鐘守の怨霊',
  COLLAPSED_BARRACKS: '骸骨隊長',
  INNER_OSSUARY: '重殻蟲',
  EXECUTION_HALL: '深淵執行者',
};

function nextRegionLabelAfter(regionId: string): string | undefined {
  return getRegisteredRegions().find(entry => entry.region.unlock.requiresRegionClear === regionId)?.region.label;
}

/**
 * Detect whether the exact battle victory transitioning `before -> after`
 * represents a FIRST clear of an area, region, or depth boss.
 * Uses committed events / first-victory evidence only; rematches return undefined.
 */
export function detectFirstClear(
  before: NecromanceSave,
  after: NecromanceSave,
  battle: NecromanceBattleResult | null | undefined,
): BattleFirstClearInfo | undefined {
  if (!battle || battle.outcome !== 'VICTORY' || after.combat?.phase !== 'SETTLED') return undefined;
  const newEvents = after.events.outbox.slice(before.events.outbox.length);
  const settled = newEvents.find(e => e.kind === 'COMBAT_SETTLED' && e.eventId === battle.id);
  if (!settled) return undefined;

  const defId = after.story?.encounters[battle.encounterId]?.definitionId;
  const regEnc = defId ? getRegisteredDefinitionEncounter(defId) : undefined;
  const isDepthBoss = Boolean(
    defId && ((regEnc?.area.depthBoss && regEnc.area.depthBoss.encounterId === defId) || Object.hasOwn(DEPTH_BOSS_NAMES, defId)),
  );
  if (defId && isDepthBoss && !firstDepthBossVictory(before, defId) && firstDepthBossVictory(after, defId)?.instanceId === battle.encounterId) {
    const beforeMaps = availableMaps(before);
    const newlyOpened = availableMaps(after).find(map => map.gate && !beforeMaps.some(prev => prev.depth === map.depth));
    const bossName = regEnc?.encounter.label ?? DEPTH_BOSS_NAMES[defId] ?? '深度ボス';
    const unlockText = newlyOpened?.gate?.notice
      ?? (defId === 'ENC_FP_DEPTH_1_GATEKEEPER'
        ? '深度2への道が開いた。帰還後、魔界の地図から底なしの井戸町へ降りられる。'
        : '深度ボスを初回撃破しました。帰還すると記録が確定します。');
    return {
      kind: 'depth',
      eventId: settled.eventId,
      areaId: regEnc?.area.areaId,
      title: newlyOpened ? `深度${newlyOpened.depth}への道 開放` : `${bossName} 撃破`,
      subtitle: '深度ボス · 初回撃破',
      bossName,
      unlockText,
      artUrl: resolveAdoptedArtForEncounter(defId, after.combat.definition.speciesId)?.url,
    };
  }

  const areaClearedEvt = newEvents.find(e => e.kind === 'OPENING_AREA_CLEARED');
  if (areaClearedEvt && typeof areaClearedEvt.payload.areaId === 'string') {
    const areaId = areaClearedEvt.payload.areaId;
    const wasClearedBefore = Boolean(before.openingProgress?.clearedAreas.includes(areaId)) ||
      before.events.outbox.some(e => e.kind === 'OPENING_AREA_CLEARED' && e.payload.areaId === areaId);
    if (!wasClearedBefore) {
      const regArea = getRegisteredRegionArea(areaId);
      const isRegionBoss = areaId === 'EXECUTION_HALL' || regArea?.skeleton.kind === 'REGION_BOSS' || regArea?.region.clearAreaId === areaId;
      const meta = AREA_META[areaId];
      const areaLabel = regArea?.area.label ?? meta?.label ?? areaId;
      const regionLabel = regArea?.region.label ?? meta?.region ?? '魔界';
      const bossName = regArea?.area.boss.name ?? AREA_BOSS_NAMES[areaId] ?? 'エリアボス';
      const artUrl = resolveAdoptedArtForEncounter(defId, after.combat.definition.speciesId)?.url;
      if (isRegionBoss) {
        const nextRegion = regArea ? nextRegionLabelAfter(regArea.region.regionId) : meta?.nextUnlock;
        return {
          kind: 'region',
          eventId: areaClearedEvt.eventId,
          areaId,
          title: `${regionLabel} 制覇`,
          subtitle: `${areaLabel} · 地域ボス初回撃破`,
          bossName,
          unlockText: nextRegion
            ? `帰還すると地域制覇が確定し、次の地域「${nextRegion}」への道が開きます。`
            : '帰還すると地域制覇が記録されます。',
          artUrl,
        };
      }
      const nextArea = regArea
        ? regArea.region.areas[regArea.region.areas.findIndex(a => a.areaId === areaId) + 1]?.label
        : meta?.nextUnlock;
      return {
        kind: 'area',
        eventId: areaClearedEvt.eventId,
        areaId,
        title: `${areaLabel} 突破`,
        subtitle: `${regionLabel} · 初回クリア`,
        bossName,
        unlockText: nextArea
          ? `帰還後、次のエリア「${nextArea}」へ出発できます。`
          : 'エリアの最奥を突破しました。帰還口から拠点へ戻れます。',
        artUrl,
      };
    }
  }

  if (!before.story?.results.NBO_GUARDIAN && Boolean(after.story?.results.NBO_GUARDIAN) && hasNecromanceOpeningFlow(after)) {
    const storyEvt = newEvents.find(e => e.kind === 'STORY_RESULT_COMMITTED' && e.payload.definitionId === 'NBO_GUARDIAN');
    return {
      kind: 'area',
      eventId: storyEvt?.eventId ?? settled.eventId,
      areaId: 'COLLAPSED_ROAD',
      title: '崩落街道 突破',
      subtitle: '陥没した王都 · 初回クリア',
      bossName: '崩落街道の守護者',
      unlockText: '帰還後、次のエリア「旧水門跡」へ出発できます。',
      artUrl: resolveAdoptedArtForEncounter('NBO_ENCOUNTER_GUARDIAN')?.url,
    };
  }

  return undefined;
}

export function classifyBattleOutcome(
  battle: NecromanceBattleResult | null | undefined,
  options: { hasPendingBody: boolean; firstClear?: BattleFirstClearInfo },
): BattleSettlementPlan {
  if (!battle || battle.outcome !== 'VICTORY') {
    return { mode: 'auto-explore', showPanel: false, requiredTaps: 0, hasBody: false, hasAcquiredUnique: false, hasFirstClear: false };
  }
  const hasBody = options.hasPendingBody && Boolean(battle.body);
  const hasAcquiredUnique = acquiredDropItems(battle.drops).some(drop => drop.item.rarity === 'FLOOR_UNIQUE');
  const hasFirstClear = Boolean(options.firstClear);
  if (hasBody) {
    return {
      mode: hasAcquiredUnique || hasFirstClear ? 'combined' : 'body',
      showPanel: true,
      requiredTaps: 1,
      hasBody,
      hasAcquiredUnique,
      hasFirstClear,
    };
  }
  if (hasFirstClear) {
    return { mode: 'boss', showPanel: true, requiredTaps: 1, hasBody, hasAcquiredUnique, hasFirstClear };
  }
  if (hasAcquiredUnique) {
    return { mode: 'unique', showPanel: true, requiredTaps: 1, hasBody, hasAcquiredUnique, hasFirstClear };
  }
  return { mode: 'auto-explore', showPanel: false, requiredTaps: 0, hasBody, hasAcquiredUnique, hasFirstClear };
}

/** Combine simultaneous hero Lv-up and job ★ rank-up into one concise toast payload. */
export function battleGrowthToastLines(
  before: NecromanceSave,
  after: NecromanceSave,
  battle?: NecromanceBattleResult | null,
): string[] {
  const lines: string[] = [];
  const prevLv = before.progression.hero.level;
  const nextLv = after.progression.hero.level;
  if (nextLv > prevLv) {
    lines.push(`Lv.${prevLv} → Lv.${nextLv}`);
    if (hasNecromanceBattleRedesignStage2(after.rules.rulesetVersion)) {
      const learned = necromanceNewlyLearnedSkills(prevLv, nextLv, after.rules.rulesetVersion);
      if (learned.length) lines.push(`新技：${learned.map(abilityName).join('・')}`);
      const nextSlots = necromanceSkillSlotLimit(nextLv);
      if (nextSlots > necromanceSkillSlotLimit(prevLv)) lines.push(`技枠 ${nextSlots}枠に拡張`);
    }
  }
  if (before.progression.jobs && after.progression.jobs) {
    const jobId = battle?.mastery?.jobId ?? after.progression.jobs.current;
    const prevStars = jobStars(before.progression.jobs, jobId);
    const nextStars = jobStars(after.progression.jobs, jobId);
    if (nextStars > prevStars) {
      const from = jobInheritedBps(before.progression.jobs);
      const to = jobInheritedBps(after.progression.jobs);
      const bonuses = (Object.keys(to) as (keyof typeof to)[])
        .filter(stat => (to[stat] ?? 0) > (from[stat] ?? 0))
        .map(stat => `継承 ${necromanceJobStatLabels[stat]} +${((to[stat] ?? 0) - (from[stat] ?? 0)) / 100}%`);
      lines.push(`${necromanceJobs[jobId].label} ★${prevStars} → ★${nextStars}${bonuses.length ? '・' + bonuses.join(' ') : ''}`);
    }
  }
  return lines;
}

function skillGrowthNotices(battles: ReturnType<typeof journeyReceipts>, save: NecromanceSave): string {
  if (!hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion)) return '';
  let beforeLevel: number | undefined;
  let afterLevel: number | undefined;
  for (const b of battles) {
    for (const g of b.grants) {
      if (g.track !== 'HERO') continue;
      if (beforeLevel === undefined) beforeLevel = g.before.level;
      afterLevel = g.after.level;
    }
  }
  if (beforeLevel === undefined || afterLevel === undefined || afterLevel <= beforeLevel) return '';
  const learned = necromanceNewlyLearnedSkills(beforeLevel, afterLevel, save.rules.rulesetVersion);
  const nextSlots = necromanceSkillSlotLimit(afterLevel);
  const slotGrew = nextSlots > necromanceSkillSlotLimit(beforeLevel);
  if (!learned.length && !slotGrew) return '';
  const equippedCount = save.progression.training ? equippedHeroAbilities(save.progression.training.loadout).length : 0;
  const loadout = save.progression.training?.loadout;
  const canEquip = equippedCount < nextSlots && learned.length > 0 && loadout
    && save.expedition.location === 'SAFE'
    && !unavailable(save, { kind: 'PREPARE_TACTICS', loadout, policies: {} });
  return `<div class="nc-skill-growth-notices" data-skill-growth-notices role="status">${learned.map(id => `<p data-skill-learned="${esc(id)}">${esc(abilityName(id))}を覚えた！</p>`).join('')}${slotGrew ? `<p data-skill-slot-grew="${nextSlots}">持っていける技が増えた！（${nextSlots}枠）</p>` : ''}${canEquip ? `<p data-skill-equip-guide>空き枠があります。費用なしで装着できます。${go('training', '技を選んで装着する')}</p>` : ''}</div>`;
}

const growth = (battles: ReturnType<typeof journeyReceipts>, save: NecromanceSave) => {
  const rows = new Map<string, { name: string; before: { level: number; xp: number }; after: { level: number; xp: number }; xp: number; discarded: number }>();
  for (const b of battles) {
    for (const g of b.grants) {
      const key = g.recipientId + '_' + g.track;
      const old = rows.get(key);
      rows.set(key, {
        name: g.track === 'HERO' ? '勇者' : g.track === 'NECROMANCY' ? '死霊術' : save.actors.undeadById[g.recipientId]?.name ?? '育成した個体',
        before: old?.before ?? g.before,
        after: g.after,
        xp: (old?.xp ?? 0) + Math.max(0, b.xp - g.discardedXp),
        discarded: (old?.discarded ?? 0) + g.discardedXp,
      });
    }
  }
  return (rows.size
    ? `<ul>${[...rows.values()].map(g => `<li>${esc(g.name)} Lv.${g.before.level} → ${g.after.level} / +${g.xp} XP${g.discarded ? '（上限で破棄 ' + g.discarded + '）' : ''}</li>`).join('')}</ul>`
    : '<p>成長の付与はありません。</p>') + skillGrowthNotices(battles, save);
};

function bodies(battles: NecromanceBattleResult[], save: NecromanceSave) {
  const list = battles.flatMap(b => (b.body ? [b.body] : []));
  return list.length
    ? `<ul>${list.map(body => {
      const unit = body.individualId ? save.actors.undeadById[body.individualId] : undefined;
      return `<li data-result-body="${esc(body.opportunityId)}">${esc(NecromanceRules.species(body.speciesId).skeletonDefinition.nameJa)}：${
        body.bindingAttempt?.success === false
          ? '死霊化できなかった'
          : body.choice === 'ACQUIRE'
            ? esc(unit?.name ?? '獲得した個体') + 'を獲得済み。' + (unit ? (save.ownership.deployedIds.includes(unit.individualId) ? '現在は配備中。' : '現在は待機中。') : '現在は所持していません。')
            : body.choice === 'MATERIAL'
              ? '素材採取済み'
              : body.choice === 'PASS'
                ? '見送り済み'
                : '身体の扱いが未選択'
      }${unit ? go('individual', 'この個体を確認', unit.individualId) : ''}</li>`;
    }).join('')}</ul>`
    : '<p>通常獲得できる身体はありません。</p>';
}

function drops(battles: NecromanceBattleResult[], save: NecromanceSave) {
  const list = battles.flatMap(b => b.drops);
  return list.length
    ? list.map(d => {
      const current = save.inventory.equipment?.items.find(i => i.id === save.inventory.equipment!.equipped[d.item.slot]);
      const owned = save.inventory.equipment?.items.find(i => i.id === d.item.id);
      return `<details data-result-drop="${esc(d.item.id)}" data-rarity="${d.item.rarity}">
        <summary>
          <span class="nc-s3-drop-summary">
            ${equipmentIconImg(d.item, 'nc-s3-equip-icon-sm')}
            <span>${esc(equipmentNameWithType(d.item))}</span>
            <span class="nc-s3-rarity-badge nc-rarity-badge" data-rarity="${d.item.rarity}">${EQUIPMENT_RARITY_LABELS[d.item.rarity]}</span>
            <small>${d.autoDismantled ? '所持上限のため自動分解' : owned ? '獲得済み' : '記録'}</small>
          </span>
        </summary>
        ${d.autoDismantled
          ? `<p data-auto-dismantled="${esc(d.item.id)}">「${esc(equipmentNameWithType(d.item))}」は所持上限のため自動分解しました。+${d.colGained} Col / 研究残滓 +${d.remnantsGained}。通貨計に含まれます。</p>`
          : ItemComparisonComponent.readOnly(current, d.item, save.rules.rulesetVersion) +
            (owned ? go('equipment', '武具を確認', d.item.id) : '<p>獲得時の記録です。再取得は行いません。</p>')}
      </details>`;
    }).join('')
    : '<p>新規武具はありません。</p>';
}

export function bindingResultView(b: NecromanceBattleResult, save: NecromanceSave) {
  const attempt = b.body?.bindingAttempt;
  if (!attempt || save.combat?.encounterId !== b.encounterId) return '';
  const sameSite = save.campaign?.active
    ? save.campaign.depth === save.combat.depth
    : save.story?.encounters[b.encounterId]?.siteId === save.expedition.siteId;
  if (!sameSite) return '';
  const name = b.body?.individualId ? save.actors.undeadById[b.body.individualId]?.name : undefined;
  const receipt = !attempt.success
    ? '死霊化できませんでした。戦利品は受け取り済みです。'
    : name
      ? name + (attempt.chanceBps === 10000 && save.expedition.siteId === 'D1_ENTRY'
        ? 'を死霊として迎えました。次の「石垣の陰」で回復して配備できます。'
        : 'を死霊として迎えました。安全点で配備できます。')
      : '';
  if (!receipt) return '';
  const firstBinding = attempt.success && attempt.chanceBps === 10000 && save.ownership.ownedIds.length === 1 && Boolean(name);
  const conversation = firstBinding ? `<section class="nc-first-binding-talk" data-first-binding-talk aria-label="初めての死霊との会話">
    <div class="nc-story-line" data-story-role="undead"><strong>ロリイン</strong><p>……聞こえる。あんたの声だ。置いていかなかったんだな。</p></div>
    <div class="nc-story-line" data-story-role="hero"><strong>${esc(save.identity.name)}</strong><p>名前は${esc(name!)}。これからは一緒に進む。無理はさせるなよ。</p></div>
    <div class="nc-story-line" data-story-role="undead"><strong>ロリイン</strong><p>任せな。次の戦いから、あんたの隣で働く。</p></div>
  </section>` : '';
  return `<p class="nc-binding-result" data-binding-result role="status">${esc(receipt)}</p>${conversation}`;
}

function masteryGain(b: NecromanceBattleResult) {
  return b.mastery ? `　熟練 +${b.mastery.points} pt（★${b.mastery.stars}）` : '';
}

export function lastDamageHintText(kind: NecromanceLastDamageKind | undefined): string | null {
  switch (kind) {
    case 'OMEN':
      return '予兆大技 — ブレイクの手段や護りの使い方も見直しの候補になります。';
    case 'DIRECT':
      return '直撃 — 護り・HP・火力の配分もあわせて確認してみてください。';
    case 'FRENZY':
      return '狂暴化の継続ダメージ — 手数やSPの配分も見直しの候補になります。';
    case 'RESCUE_LOST':
      return '救援対象の喪失 — 対象への護りの組み立て方も確認してみてください。';
    default:
      return null;
  }
}

export function defeatSummaryView(b: NecromanceBattleResult): string {
  if (b.outcome !== 'DEFEAT') return '';
  const summary = b.summary;
  const close = isCloseDefeat(b);
  const badgeHtml = close
    ? '<p class="nc-defeat-close-badge" data-close-defeat="true">勝利まであと少し</p>'
    : '';
  const hasAnyDetail = Boolean(
    summary && (
      (summary.enemies && summary.enemies.length > 0) ||
      summary.omenCount !== undefined ||
      summary.breakCount !== undefined ||
      summary.heroActions !== undefined ||
      summary.lastDamageKind !== undefined
    ),
  );
  if (!summary || !hasAnyDetail) {
    return `<section class="nc-defeat-summary" data-defeat-summary aria-label="敗北時の戦況記録">${badgeHtml}<p class="nc-defeat-no-detail" data-defeat-no-detail="true">詳細記録なし</p></section>`;
  }

  const enemiesHtml = summary.enemies && summary.enemies.length > 0
    ? `<ul class="nc-defeat-enemies" aria-label="敵の最終HP">${summary.enemies.map(enemy => {
      const pct = formatRemainingHpPercent(enemy.hp, enemy.maxHp);
      const label = enemy.name || '敵';
      return `<li data-defeat-enemy-hp="${enemy.hp}" data-defeat-enemy-max-hp="${enemy.maxHp}" data-defeat-enemy-pct="${esc(pct ?? '')}"><strong>${esc(label)}</strong> <span>残HP ${enemy.hp} / ${enemy.maxHp}${pct ? `（${esc(pct)}）` : ''}</span></li>`;
    }).join('')}</ul>`
    : '<p class="nc-defeat-no-detail" data-defeat-enemy-missing="true">最終敵HP：詳細記録なし</p>';

  const metricsHtml = `<dl class="nc-defeat-metrics" aria-label="戦闘の記録">
    <div><dt>予兆発生</dt><dd data-defeat-metric="omen">${summary.omenCount !== undefined ? `${summary.omenCount}回` : '詳細記録なし'}</dd></div>
    <div><dt>ブレイク成功</dt><dd data-defeat-metric="break">${summary.breakCount !== undefined ? `${summary.breakCount}回` : '詳細記録なし'}</dd></div>
    <div><dt>主人公行動</dt><dd data-defeat-metric="hero-actions">${summary.heroActions !== undefined ? `${summary.heroActions}回` : '詳細記録なし'}</dd></div>
  </dl>`;

  const hint = lastDamageHintText(summary.lastDamageKind);
  const lastDamageHtml = `<p class="nc-defeat-last-damage" data-defeat-last-damage="${esc(summary.lastDamageKind ?? 'UNKNOWN')}"><strong>最後の被害</strong>：${esc(hint ?? '詳細記録なし')}</p>`;

  return `<section class="nc-defeat-summary" data-defeat-summary aria-label="敗北時の戦況記録">${badgeHtml}${enemiesHtml}${metricsHtml}${lastDamageHtml}</section>`;
}

export function battleResultView(b: NecromanceBattleResult, save: NecromanceSave) {
  const acquired = acquiredDropItems(b.drops);
  const dismantledCount = b.drops.length - acquired.length;
  const lootBadge = acquired.length
    ? ` / 装備 ${acquired.length}点`
    : dismantledCount > 0
      ? ` / 自動分解 ${dismantledCount}点`
      : '';
  return `<details class="nc-battle-result" data-battle-result="${esc(b.id)}"><summary>直前の戦闘：${esc(battleResultText(b))}${masteryGain(b)}${esc(lootBadge)}</summary>
    ${b.outcome === 'DEFEAT' ? defeatSummaryView(b) : ''}
    ${growth([b], save)}<p>戦闘のSP支出 ${b.spSpent} / 解決行動 ${b.actions}回。</p>
    ${bodies([b], save)}${drops([b], save)}${b.outcome === 'VICTORY' ? '<p>戦利品と成長は受け取り済みです。</p>' : ''}</details>`;
}

function uniquePrimaryStatLine(save: NecromanceSave, item: NecromanceBattleResult['drops'][number]['item']): string {
  const eq = save.inventory.equipment;
  const current = eq ? eq.items.find(i => i.id === eq.equipped[item.slot]) : undefined;
  const rv = save.rules.rulesetVersion;
  const nextStats = displayEquipmentItemStats(item, rv);
  const curStats = current ? displayEquipmentItemStats(current, rv) : undefined;
  const keys = EQUIPMENT_SLOT_PRIORITY_STATS[item.slot];
  const primaryKey = keys.find(k => nextStats[k] > 0) ?? keys[0];
  const val = formatEquipmentStatAmount(primaryKey, nextStats[primaryKey]);
  const delta = curStats ? nextStats[primaryKey] - curStats[primaryKey] : undefined;
  const deltaHtml = delta !== undefined && delta !== 0
    ? ` <span class="nc-unique-delta ${delta > 0 ? 'is-up' : 'is-down'}">(${formatEquipmentStatDelta(primaryKey, delta)})</span>`
    : '';
  const passiveHtml = item.signaturePassive && areEquipmentPassivesActive(rv)
    ? `<small class="nc-unique-passive">固有特性：${esc(formatEquipmentPassiveForVersion(item.signaturePassive, rv))}</small>`
    : '';
  return `<p class="nc-unique-stat">${esc(EQUIPMENT_STAT_LABELS[primaryKey])} <strong>${esc(val)}</strong>${deltaHtml}</p>${passiveHtml}`;
}

export function battleSettlementView(
  b: NecromanceBattleResult,
  save: NecromanceSave,
  actions: string,
  chanceBps?: number,
  options?: BattleSettlementViewOptions,
) {
  const hasBody = Boolean(b.body && actions);
  const currentDrops = acquiredDropItems(b.drops);
  const dismantledDrops = b.drops.filter(drop => drop.autoDismantled);
  const uniqueDrops = currentDrops.filter(drop => drop.item.rarity === 'FLOOR_UNIQUE');
  const encounterDefId = save.story?.encounters[b.encounterId]?.definitionId;
  const gateVictory = encounterDefId === 'ENC_FP_DEPTH_1_GATEKEEPER' && b.outcome === 'VICTORY';
  const firstClear = options?.firstClear ?? (gateVictory ? {
    kind: 'depth' as const,
    eventId: b.id,
    title: '深度2への道 開放',
    subtitle: '深度ボス · 撃破',
    bossName: '底への門番',
    unlockText: '深度2への道が開いた。帰還後、魔界の地図から底なしの井戸町へ降りられる。',
    artUrl: resolveAdoptedArtForEncounter(encounterDefId)?.url,
  } : undefined);
  const mode: Exclude<BattleSettlementMode, 'auto-explore'> = hasBody
    ? (uniqueDrops.length > 0 || firstClear ? 'combined' : 'body')
    : firstClear
      ? 'boss'
      : uniqueDrops.length > 0
        ? 'unique'
        : 'body';
  const speciesId = b.body?.speciesId;
  const species = speciesId ? NecromanceRules.species(speciesId).skeletonDefinition.nameJa : '';
  const abilityId = speciesId ? NecromanceRules.species(speciesId).abilityId : undefined;
  const ownedCount = save.ownership.ownedIds.length;
  const isFullRoster = ownedCount >= undeadCapacity(save.rules.rulesetVersion);
  const isNewSpecies = Boolean(
    speciesId && !save.ownership.ownedIds.some(id => save.actors.undeadById[id]?.origin.speciesId === speciesId),
  );
  const autoDismantledLoot = dismantledDrops
    .map(drop => `「${equipmentNameWithType(drop.item)}」は所持上限のため自動分解（+${drop.colGained} Col / 残滓 +${drop.remnantsGained}）`)
    .join('、');
  const chance = chanceBps === undefined
    ? ''
    : chanceBps === 10000
      ? '<p class="nc-soul-chance" data-binding-chance="10000"><strong>100%</strong> 初めての死霊化は必ず成功します。</p>'
      : `<p class="nc-soul-chance" data-binding-chance="${chanceBps}">死霊化の成功率 <strong>${chanceBps / 100}%</strong>。失敗すると身体は失われます。</p>`;
  const speciesArt = speciesId ? (() => {
    const adopted = resolveAdoptedArtForEncounter(encounterDefId, speciesId) ?? resolveAdoptedArtForSpecies(speciesId);
    if (adopted) {
      return `<img class="nc-soul-art" data-soul-art data-adopted-art="${esc(adopted.key)}" src="${adopted.url}" alt="${esc(species)}" decoding="async">`;
    }
    return undeadArtworkSvg(speciesId, 'reserve');
  })() : '';

  const growthLinesHtml = options?.growthLines?.length
    ? `<div class="nc-settlement-growth-mini" data-settlement-growth role="status">${esc(options.growthLines.join(' ／ '))}</div>`
    : '';
  const skillNoticesHtml = skillGrowthNotices([b], save);

  const compareHtml = hasBody && speciesId && abilityId && ownedCount >= 1 ? `<dl class="nc-settlement-compare" data-settlement-compare>
    <div><dt>死霊化</dt><dd>${chanceBps === undefined ? '成功率は表示されません。' : chanceBps === 10000 ? '必ず成功します。' : `成功率 ${chanceBps / 100}%。失敗すると身体は失われます。`}
      固有技は${esc(abilityName(abilityId))}（役割：${esc(undeadRoleLabel(speciesId))}${undeadRoleDetail(speciesId) ? '。' + esc(undeadRoleDetail(speciesId)) : ''}）。</dd></div>
    <div><dt>素材化</dt><dd>研究残滓 +${executionTuning.materialPerBody}。研究残滓は武具の強化に使います。</dd></div>
    <div><dt>見送る</dt><dd>何も受け取りません。</dd></div>
  </dl>` : '';

  const detailContentHtml = `<div class="nc-settlement-sheet-detail">
    <section><h3>獲得と成長</h3>${growth([b], save)}${b.mastery ? `<p>熟練 +${b.mastery.points} pt（★${b.mastery.stars}）</p>` : ''}</section>
    <section><h3>武具ドロップ</h3>${drops([b], save)}</section>
    ${compareHtml ? `<section><h3>身体の扱い比較</h3>${compareHtml}</section>` : ''}
  </div>`;

  const eyebrow = hasBody
    ? (firstClear ? `${firstClear.kind === 'region' ? '地域制覇' : firstClear.kind === 'depth' ? '深度突破' : '初回突破'} · 身体の扱い` : uniqueDrops.length ? '勝利 · ユニーク＆身体' : '勝利 · 身体の扱い')
    : firstClear
      ? (firstClear.kind === 'region' ? 'REGION CLEAR' : firstClear.kind === 'depth' ? 'DEPTH CLEAR' : 'AREA CLEAR')
      : '勝利 · 戦利品';
  const heading = hasBody
    ? '勝利'
    : firstClear
      ? firstClear.title
      : 'ユニーク装備獲得';
  const subheading = hasBody
    ? `${firstClear ? firstClear.bossName + ' · ' : ''}${species}`
    : firstClear
      ? `${firstClear.bossName} 撃破`
      : '';

  const featuredUnique = uniqueDrops[0];
  const uniqueHeroHtml = !hasBody && !firstClear && featuredUnique ? (() => {
    const asset = resolveAdoptedEquipmentIcon(featuredUnique.item);
    const otherCount = currentDrops.length - 1;
    return `<article class="nc-s2-card nc-settlement-unique-hero" data-final-drop-cards data-acquired-drop="${esc(featuredUnique.item.id)}" data-rarity="FLOOR_UNIQUE">
      <div class="nc-unique-hero-icon"><img src="${asset.url}" alt="" width="96" height="96"></div>
      <span class="nc-s3-rarity-badge nc-rarity-badge" data-rarity="FLOOR_UNIQUE">UNIQUE · 獲得済み</span>
      <h3>${esc(equipmentNameWithType(featuredUnique.item))}</h3>
      ${uniquePrimaryStatLine(save, featuredUnique.item)}
      ${otherCount > 0 ? `<small class="nc-unique-more">ほか ${otherCount} 点獲得</small>` : ''}
    </article>`;
  })() : '';

  const bossHeroHtml = !hasBody && firstClear ? `<article class="nc-s2-card nc-settlement-boss-hero" data-first-clear="${firstClear.kind}" data-first-clear-event="${esc(firstClear.eventId)}">
    ${firstClear.artUrl ? `<div class="nc-settlement-boss-art"><img src="${firstClear.artUrl}" alt="${esc(firstClear.bossName)}" decoding="async"></div>` : ''}
    <div class="nc-settlement-boss-copy">
      <small>${esc(firstClear.subtitle)}</small>
      <strong>${esc(firstClear.bossName)}</strong>
    </div>
    <p class="nc-settlement-unlock" data-settlement-unlock>${esc(firstClear.unlockText)}</p>
  </article>` : '';

  const compactUnlockHtml = hasBody && firstClear
    ? `<p class="nc-settlement-unlock is-compact" data-first-clear="${firstClear.kind}" data-first-clear-event="${esc(firstClear.eventId)}" data-settlement-unlock>${esc(firstClear.unlockText)}</p>`
    : '';

  const dropListHtml = !uniqueHeroHtml && currentDrops.length
    ? `<div class="nc-settlement-loot" data-final-drop-cards>${finalDropCards(currentDrops)}</div>`
    : '';

  const dismantledHtml = autoDismantledLoot
    ? `<p class="nc-settlement-dismantled" data-auto-dismantled-loot>${esc(autoDismantledLoot)}</p>`
    : '';

  const bodyCardHtml = hasBody && speciesId && abilityId ? `<article class="nc-s2-card nc-soul-card" data-soul-card>
    <div class="nc-soul-art-frame" data-soul-art-frame>${speciesArt}</div>
    <div class="nc-soul-info">
      <div class="nc-soul-tags">
        <span class="nc-soul-tag">${isNewSpecies ? '未獲得種' : '獲得済み種'}</span>
        <span class="nc-soul-slots">所持 ${ownedCount} / ${undeadCapacity(save.rules.rulesetVersion)}体</span>
      </div>
      <h3>${esc(species)}</h3>
      <p class="nc-soul-role">役割：${esc(undeadRoleLabel(speciesId))}</p>
      <p class="nc-soul-skill">固有技：${esc(abilityName(abilityId))}</p>
      ${options?.protectionReason ? `<p class="nc-soul-protected" data-discovery-protected="${esc(options.protectionReason.code)}" role="status">保護により手動確認：${esc(options.protectionReason.label)}</p>` : ''}
      ${isFullRoster ? '<p class="nc-soul-full" role="status">所持枠がいっぱいです。</p>' : chance}
    </div>
  </article>` : '';

  const footerHtml = hasBody
    ? `<section class="nc-settlement-body-section" aria-label="身体の扱い">
        ${isFullRoster ? '<p class="nc-settlement-full-alert" role="status">所持枠が満杯のため死霊化できません。</p>' : ''}
        <div class="nc-settlement-actions${isFullRoster ? ' is-full' : ''}">
          ${isFullRoster ? '<button type="button" class="nc-s2-btn-primary nc-settlement-btn-bind" disabled>死霊化（満杯）</button>' : ''}
          ${actions}
        </div>
      </section>`
    : `<div class="nc-settlement-confirm-row">
        <button type="button" class="nc-s2-btn-secondary" data-settlement-detail="battle" aria-haspopup="dialog">${uniqueDrops.length ? '装備詳細' : '戦闘詳細'}</button>
        <button type="button" class="nc-s2-btn-primary" data-settlement-continue${options?.paused ? ' disabled aria-description="冒険を再開してから進められます。"' : ''}>${firstClear ? '進む' : '探索へ戻る'}</button>
      </div>`;

  return `<section class="nc-battle-settlement" data-battle-settlement data-settlement-mode="${mode}" data-settlement-battle="${esc(b.id)}" aria-label="${hasBody ? '戦利品と身体の扱い' : firstClear ? '初突破の報告' : '戦利品の確認'}">
    <header class="nc-settlement-header">
      <div class="nc-settlement-title-group">
        <small class="nc-s2-eyebrow">${esc(eyebrow)}</small>
        <h2${mode === 'unique' ? ' class="is-unique"' : ''}>${esc(heading)}</h2>
        ${subheading ? `<p class="nc-settlement-sub">${esc(subheading)}</p>` : ''}
      </div>
      <div class="nc-settlement-header-right">
        <p class="nc-settlement-rewards"><span>+${b.col} Col</span><span>+${b.xp} XP</span>${b.mastery ? `<span>熟練 +${b.mastery.points}pt</span>` : ''}</p>
        ${hasBody ? '<button type="button" class="nc-s2-btn-secondary nc-settlement-detail-btn" data-settlement-detail="battle" aria-haspopup="dialog">詳細</button>' : ''}
      </div>
    </header>
    <div class="nc-settlement-body">
      ${b.outcome === 'DEFEAT' ? defeatSummaryView(b) : ''}
      ${bossHeroHtml}
      ${compactUnlockHtml}
      ${uniqueHeroHtml}
      ${dropListHtml}
      ${dismantledHtml}
      ${growthLinesHtml}
      ${skillNoticesHtml}
      ${bodyCardHtml}
    </div>
    <template data-settlement-detail-content>${detailContentHtml}</template>
    <footer class="nc-settlement-footer">${footerHtml}</footer>
  </section>`;
}

export function journeyResultCard(j: NecromanceJourneyResult) {
  return `<section class="nc-result-card" aria-label="冒険の結果">
    <button type="button" data-result-open="${esc(j.id)}" aria-label="今回の成果・消耗を確認">
      <strong>${states[j.status]}の成果</strong><small>深度 ${j.highestDepth} · 収入 +${j.colGained} Col${j.regionCleared ? ' · ' + esc(j.regionCleared.regionLabel) + 'を制覇' : ''}${j.completedRequests?.length ? ' · 依頼完了' : ''}${j.baseRecovery?.length ? ' · HP・SP回復' : ''}</small>
    </button></section>`;
}

function investigationRecordsView(save: NecromanceSave): string {
  const records = completedObjectives(save);
  if (!records.length) return '';
  return `<section class="nc-result-history nc-investigation-records" data-investigation-records aria-label="序盤の調査記録">
    <h3>序盤の調査記録（${records.length}件）</h3>
    <p class="nc-investigation-note">達成済み。主人公の調査記録に保存されています。</p>
    <ul class="nc-investigation-list">${records.map(record =>
      `<li data-investigation-record="${esc(record.id)}"><strong>${esc(record.title)}</strong><small>達成済み</small></li>`).join('')}</ul>
  </section>`;
}

export function resultHistoryView(save: NecromanceSave, results: NecromanceResults, id?: string, allowLegacyCampaign = false, navigation = '') {
  const investigationRecords = investigationRecordsView(save);
  const journey = results.journeys.find(j => j.id === id) ?? results.journeys.at(-1);
  if (!journey) {
    return `<section class="nc-s2-screen nc-s3-screen nc-result-history" data-s3-screen="results" aria-label="冒険の成果">
      ${s2Header({
        eyebrow: '拠点 · 冒険の記録',
        title: '冒険の成果',
        backAttrs: 'data-tab="home"',
        backLabel: '拠点へ戻る',
      })}
      <article class="nc-s2-card"><p class="nc-s3-muted-note">出発後の成果と消耗をここに記録します。</p></article>
      ${investigationRecords}
    </section>`;
  }

  const inProgress = journey.status === 'IN_PROGRESS';
  const atHub = atDepartureHub(save);
  const areaMeta = resolveAreaMeta(journey);
  const areaLabel = areaMeta.label;
  const growthRows = growth(journeyReceipts(journey), save);
  const last = journey.battles.at(-1);
  const resultIds = new Set(journey.storyResults.map(r => r.resultId));
  const definitions = new Set(journey.storyResults.map(r => r.definitionId));
  const achievements = [...new Set([
    ...completedObjectives(save).filter(o => definitions.has(o.id)).map(o => o.title),
    ...projectNecromanceStory(save, 'HISTORY').entries.filter(e => resultIds.has(e.sourceResultId)).map(e => e.title),
  ])];
  const openingFlow = hasNecromanceOpeningFlow(save) && journey.highestDepth === 1;
  const justClearedOpening = !inProgress && openingFlow && definitions.has('NBO_RETURN');
  const wins = journey.battles.filter(b => b.outcome === 'VICTORY').length;
  const bossDefeated = Boolean(journey.areaCleared || journey.bossDefeated);
  const regionCleared = journey.regionCleared;
  const definitionRegion = regionCleared && getRegisteredRegion(regionCleared.regionId);
  const clearArea = definitionRegion && definitionRegion.areasById[definitionRegion.region.clearAreaId];
  const regionClearText = clearArea?.texts.bossCleared;

  const remFound = journey.remnantsGained;
  const remUsed = journey.remnantsSpent;
  const remNet = remFound - remUsed;
  const remCarried = Math.max(0, remNet);
  const remBoard = journey.remnantsFromBoard ?? 0;
  const remBattle = journey.remnantsFromBattle ?? Math.max(0, remFound - remBoard);

  const medFound = journey.medicineFound ?? 0;
  const medUsed = journey.medicineUsed;
  const medNet = medFound - medUsed;
  const medCarried = Math.max(0, medNet);

  const colFound = journey.colGained;
  const colUsed = journey.colSpent;
  const colNet = colFound - colUsed;
  const colCarried = Math.max(0, colNet);
  const colBoard = journey.colFromBoard ?? 0;
  const colBattle = journey.colFromBattle ?? Math.max(0, colFound - colBoard);

  const statusBadge = inProgress
    ? states.IN_PROGRESS
    : journey.status === 'DEFEAT'
      ? states.DEFEAT
      : regionCleared
        ? '地域制覇'
        : journey.areaFirstClear || justClearedOpening
          ? '踏破'
          : bossDefeated
            ? 'ボス撃破'
            : wins === 0 && journey.status === 'RETURNED'
              ? '早帰り'
              : states[journey.status];

  const {xp, jobs, unknown, unlocks} = journeyGrowth(journey);
  const allDrops = journey.battles.flatMap(b => b.drops);
  const acquired = allDrops.filter(d => !d.autoDismantled)
    .sort((a,b) => EQUIPMENT_RARITY_RANK[b.item.rarity] - EQUIPMENT_RARITY_RANK[a.item.rarity]);
  const featured = acquired[0];
  const counts = new Map<string, number>();
  for (const {item} of acquired) {
    const label = EQUIPMENT_RARITY_LABELS[item.rarity];
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const recruits = journey.battles.flatMap(({body}) => body?.choice === 'ACQUIRE' && body.individualId ? [body] : []);
  const recruit = recruits[0];
  const milestones = [
    regionCleared && regionCleared.regionLabel + '制覇',
    journey.areaFirstClear && areaMeta.nextUnlock && areaMeta.nextUnlock + '開放',
    journey.awakeningUnlocked && '死霊覚醒解放・初回1体無料',
    journey.deploymentUnlocked && '編成枠 ' + journey.deploymentUnlocked + '体',
    unlocks.length && '転職解放 ' + unlocks.length + '職',
    journey.jobTierUnlocked && journey.jobTierUnlocked + '次職解放',
    last?.outcome === 'RETREAT' && '撤退',
    journey.completedRequests?.length && '依頼完了 ' + journey.completedRequests?.length + '件',
  ].filter(Boolean);
  const bg = resolveBattleBackgroundByAreaId(journey.areaId) ?? adoptedBattleBackgroundByKey('COLLAPSED_ROAD');

  // Build "獲得したもの" card grid (real data only: drops, remnants, col, medicine)
  const lootCards: string[] = [];
  for (const d of acquired.slice(1)) {
    const isUnique = d.item.rarity === 'FLOOR_UNIQUE';
    lootCards.push(`<article class="nc-s2-card nc-s3-loot-card${isUnique ? ' is-unique' : ''}" data-result-loot-item="${esc(d.item.id)}" data-rarity="${d.item.rarity}">
      <div class="nc-s3-loot-icon" data-rarity="${d.item.rarity}">${equipmentIconImg(d.item, 'nc-s3-equip-icon-md')}</div>
      <strong class="nc-s3-loot-name">${esc(equipmentNameWithType(d.item))}</strong>
      <span class="nc-s3-rarity-badge nc-rarity-badge" data-rarity="${d.item.rarity}">${EQUIPMENT_RARITY_LABELS[d.item.rarity]}</span>
      <small class="nc-s3-loot-qty">× 1</small>
    </article>`);
  }
  if (remFound > 0) {
    lootCards.push(`<article class="nc-s2-card nc-s3-loot-card" data-result-loot-resource="remnants">
      <div class="nc-s3-loot-icon is-remnant">${s2Icon('remnant', 'nc-s3-loot-svg')}</div>
      <strong class="nc-s3-loot-name">研究残滓</strong>
      <small class="nc-s3-loot-qty">× ${remFound}</small>
    </article>`);
  }
  if (colFound > 0) {
    lootCards.push(`<article class="nc-s2-card nc-s3-loot-card" data-result-loot-resource="col">
      <div class="nc-s3-loot-icon is-coin">${s2Icon('coin', 'nc-s3-loot-svg')}</div>
      <strong class="nc-s3-loot-name">Col</strong>
      <small class="nc-s3-loot-qty is-gold">+${colFound.toLocaleString('ja-JP')} Col</small>
    </article>`);
  }
  if (medFound > 0) {
    lootCards.push(`<article class="nc-s2-card nc-s3-loot-card" data-result-loot-resource="medicine">
      <div class="nc-s3-loot-icon is-potion">${s2Icon('potion', 'nc-s3-loot-svg')}</div>
      <strong class="nc-s3-loot-name">携行薬</strong>
      <small class="nc-s3-loot-qty">× ${medFound}</small>
    </article>`);
  }

  // Quest rewards mapping (Q1-Q13)
  const allRequests = getNecromanceOpeningRequests(save);
  const completedReqCards = (journey.completedRequests ?? []).map(title => {
    const matched = allRequests.find(r => r.title === title);
    const rewardText = matched ? formatRequestRewardSummary(matched.reward) : '報酬受け取り済み';
    return `<div class="nc-s3-quest-reward-row" data-result-request>
      <strong>依頼完了「${esc(title)}」</strong>
      <small>${esc(rewardText)}</small>
    </div>`;
  }).join('');

  const rows = [
    { id: 'remnants' as const, name: '研究残滓', usage: '武具を強化する素材', found: remFound, used: remUsed, carried: remCarried, net: remNet, stock: journey.inventory?.remnants, board: remBoard, battle: remBattle },
    { id: 'medicine' as const, name: '携行薬', usage: '探索中の手当て道具', found: medFound, used: medUsed, carried: medCarried, net: medNet, stock: journey.inventory?.medicine, board: medFound, battle: 0 },
    { id: 'col' as const, name: 'Col', usage: '店や強化の費用', found: colFound, used: colUsed, carried: colCarried, net: colNet, stock: journey.inventory?.col, board: colBoard, battle: colBattle },
  ];

  const originsHtml = (r: typeof rows[number]) => {
    const tags = [
      r.board > 0 ? `<span class="nc-origin-tag is-board" data-ledger-source="board">区画 +${r.board}</span>` : '',
      r.battle > 0 ? `<span class="nc-origin-tag is-battle" data-ledger-source="battle">戦闘 +${r.battle}</span>` : '',
    ].filter(Boolean);
    return tags.length ? `<div class="nc-ledger-origins">${tags.join('')}</div>` : '';
  };

  const unlockLine = !inProgress && (journey.areaFirstClear || justClearedOpening) && areaMeta.nextUnlock
    ? `<div class="nc-s3-unlock-divider" data-result-opening><span></span><p>${justClearedOpening ? '崩落街道を突破しました。' : ''}次のエリア「${esc(areaMeta.nextUnlock)}」を開放</p><span></span></div>`
    : justClearedOpening
      ? '<div class="nc-s3-unlock-divider" data-result-opening><span></span><p>崩落街道を突破しました。次のエリアに出発できます。</p><span></span></div>'
      : '';

  const confirmButtons = !atHub
    ? '<button type="button" class="nc-s2-btn-primary nc-settlement-confirm" data-result-go="explore">探索に戻る</button>'
    : justClearedOpening
      ? '<button type="button" class="nc-s2-btn-secondary nc-settlement-secondary" data-result-go="home">拠点へ帰還する</button><button type="button" class="nc-s2-btn-primary nc-settlement-confirm" data-result-go="explore" data-journey-continue>次のエリアを選ぶ</button>'
      : '<button type="button" class="nc-s2-btn-primary nc-settlement-confirm" data-result-go="home">拠点へ帰還する</button>';

  return `<section class="nc-result-history nc-sluice-settlement nc-s2-screen nc-s3-screen" data-s3-screen="results" aria-label="${inProgress ? '冒険の記録' : '冒険の成果'}" data-journey-result="${esc(journey.id)}" data-journey-status="${journey.status}"${inProgress ? '' : ` data-return-settlement="${esc(journey.areaId ?? 'area')}"`}>
    ${s2Header({
      eyebrow: `${areaMeta.region} · ${areaMeta.code}`,
      title: inProgress ? '冒険の記録' : '冒険の成果',
      backAttrs: atHub ? 'data-tab="home"' : 'data-tab="explore"',
      backLabel: atHub ? '拠点へ戻る' : '探索へ戻る',
      metaHtml: `<strong>${esc(areaLabel)}</strong>`,
    })}
    <div class="nc-result-summary">
      <article class="nc-s2-card nc-s3-result-scene-card">
        <div class="nc-s3-result-scene-visual">
          <img class="nc-s3-result-scene-bg" src="${bg.url}" alt="" aria-hidden="true" decoding="async">
          <div class="nc-s3-result-scene-scrim" aria-hidden="true"></div>
          ${s2HeroArtImg('nc-s3-result-scene-hero')}
        </div>
        <div class="nc-s3-result-scene-foot" data-result-area>
          <strong class="nc-s3-result-scene-title">${esc(areaLabel)} · ${esc(statusBadge)}</strong>
          <span class="nc-s3-result-scene-meta">戦闘 ${journey.battles.length}回 · ${wins}戦勝利</span>
        </div>
      </article>
      <article class="nc-s2-card nc-s3-xp-card nc-growth-summary" aria-label="冒険中の成長">
        ${xp ? s2GrowthGauge(xp) : '<span>EXP 記録なし</span>'}
        ${jobs.length ? s2GrowthGauge(jobs[0]) : unknown ? `<span>職の熟練 +${unknown} pt（職の記録なし）</span>` : ''}
      </article>
      ${journey.status === 'DEFEAT' && last?.outcome === 'DEFEAT' ? defeatSummaryView(last) : ''}
      <div class="nc-result-totals">
        <div>${rows.map(r => `<span>${r.name} <b>+${r.found}</b>${r.used ? ' / −' + r.used : ''}</span>`).join('')}</div>
        <p>装備 ${acquired.length}件　${[...counts].map(([label,n]) => label + n).join(' ')}${allDrops.length > acquired.length ? '　自動分解 ' + (allDrops.length - acquired.length) + '件' : ''}</p>
        ${jobs[0]?.effect ? `<p class="nc-result-effect">${esc(jobs[0].effect)}</p>` : ''}
        ${milestones.length ? `<p class="nc-result-milestones">${esc(milestones.join('・'))}</p>` : ''}
      </div>
      ${featured || recruit ? `<div class="nc-result-highlights">
        ${featured ? `<article class="nc-s2-card" data-result-loot-item="${esc(featured.item.id)}" data-rarity="${featured.item.rarity}">
          ${equipmentIconImg(featured.item, 'nc-s3-equip-icon-md')}<div>${EQUIPMENT_RARITY_LABELS[featured.item.rarity]}<strong>${esc(equipmentNameWithType(featured.item))}</strong></div></article>` : ''}
        ${recruit ? `<article class="nc-s2-card">${s2UndeadArt(recruit.speciesId, 'reserve')}<div>新規死霊 ${recruits.length}体<strong>${esc(NecromanceRules.species(recruit.speciesId).skeletonDefinition.nameJa)}</strong></div></article>` : ''}
      </div>` : ''}
    </div>
    <div class="nc-result-panels">
    <details name="journey" data-journey-detail class="nc-s3-disclosure nc-settlement-detail">
      <summary>報酬明細${journey.awakeningGains?.length ? `<span data-awakening-summary>　覚醒 +${journey.awakeningGains.reduce((n,g)=>n+g.points,0)}pt${journey.awakeningGains.some(g=>g.ready) ? '・覚醒可能 ' + journey.awakeningGains.filter(g=>g.ready).length + '体' : ''}</span>` : ''}</summary>
      <div class="nc-s3-detail-body">
        ${jobs.map(g => `<p>${esc(g.label)} ★${g.before.rank} → ★${g.after.rank}　+${g.gain}pt　${esc(g.effect ?? '')}</p>`).join('')}
        ${unknown ? `<p>職の記録なし +${unknown}pt</p>` : ''}
        ${unlocks.length ? `<p>転職解放　${esc(unlocks.join('・'))}</p>` : ''}
    ${inProgress && bossDefeated ? `<p class="nc-s3-milestone-banner">${esc(areaLabel)}のボスを撃破した。拠点へ戻ると精算される。</p>` : ''}
    ${regionCleared ? `<p class="nc-s3-milestone-banner" data-result-region-clear="${esc(regionCleared.regionId)}">${esc(regionCleared.regionLabel)}を制覇しました。${esc(regionClearText ?? '深淵執行者を退け、この地域の踏破を記録しています。')}</p>` : ''}
    ${journey.awakeningUnlocked ? '<p class="nc-s3-milestone-banner" role="status">死霊覚醒を解放　初回は1体無料</p>' : ''}
    ${journey.awakeningGains?.length ? `<section class="nu-awake" data-result-awakening><strong>覚醒pt</strong>
      ${journey.awakeningGains.map(g=>`<p>${esc(g.name)}　+${g.points} pt${g.ready ? '　覚醒可能' : ''}</p>`).join('')}</section>` : ''}
    ${journey.jobTierUnlocked ? `<p class="nc-s3-milestone-banner" data-result-job-unlock role="status">${journey.jobTierUnlocked === 2 ? '新しい1次職と2次職が解放され、魔神化を習得しました。' : '3次職が解放されました。'}拠点の「職」で転職できます。</p>` : ''}
    ${!inProgress && journey.deploymentUnlocked ? `<p class="nc-s3-milestone-banner" data-result-deployment-unlock="${journey.deploymentUnlocked}" role="status">隊を率いる資格を得た。死霊の編成枠が${journey.deploymentUnlocked}体になった。編成で次の死霊を置ける。</p>` : ''}
    ${s2SectionHead('その他の獲得品', lootCards.length ? `${lootCards.length} 種類` : 'なし')}
    ${lootCards.length
      ? `<div class="nc-s3-loot-grid" data-result-loot-grid>${lootCards.join('')}</div>`
      : featured || recruit ? '' : `<article class="nc-s2-card nc-s3-loot-empty"><p class="nc-s3-muted-note">${inProgress ? '現在の獲得品はありません。' : '持ち帰った獲得品はありません。'}</p></article>`}
    ${completedReqCards ? `<section class="nc-s2-card nc-s3-quest-rewards" aria-label="完了した依頼の報酬">${completedReqCards}</section>` : ''}
    ${unlockLine}
        <table class="nc-settlement-ledger" aria-label="物資の収支">
          <thead>
            <tr>
              <th scope="col">品目</th>
              <th scope="col">入手</th>
              <th scope="col">使った</th>
              <th scope="col" class="is-carried-col">${inProgress ? '収支' : '持ち帰り'}</th>
              <th scope="col">所持数</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const delta = inProgress ? r.net : r.carried;
              return `<tr data-ledger-item="${r.id}" class="${delta > 0 ? 'is-carried' : r.used > 0 ? 'is-used' : 'is-zero'}">
                <th scope="row">
                  <span class="nc-ledger-name">${ledgerIconSvg(r.id)}<span>${esc(r.name)}</span></span>
                  ${originsHtml(r)}
                </th>
                <td data-ledger-found>${ledgerFound(r.found)}</td>
                <td data-ledger-used class="${r.used > 0 ? 'is-used-num' : ''}">${ledgerUsed(r.used)}</td>
                <td data-ledger-carried class="is-carried-col${delta > 0 ? ' is-gain' : delta < 0 ? ' is-used-num' : ''}"><strong>${ledgerCarried(delta)}</strong></td>
                <td data-ledger-stock>${r.stock ? `${r.stock.before}→<strong>${r.stock.after}</strong>` : '記録なし'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        <p class="nc-s3-detail-subtotal" data-result-wallet>収入 +${journey.colGained} Col / 支出 ${journey.colSpent} Col / 収支 ${signed(journey.colGained - journey.colSpent)} Col</p>
        ${!openingFlow ? `<p data-result-opening>序盤の調査：${journey.openingComplete ? '達成済み' : '未達。続きの調査が残っています。'}</p>` : ''}
        ${journey.baseRecovery?.length ? '<p data-base-recovered>拠点でHPとSPが回復しました。</p>' : ''}
        ${journey.baseRecovery?.length ? '<ul>' + journey.baseRecovery.map(r => '<li>' + esc(journey.resources.find(owner => owner.ownerId === r.ownerId)?.name ?? '主人公') + '　HP ' + r.before.hp + ' → ' + r.after.hp + ' / SP ' + r.before.sp + ' → ' + r.after.sp + '</li>').join('') + '</ul>' : ''}
        <h3>成長</h3>${growthRows}
        <h3>獲得した武具</h3>${drops(journey.battles, save)}
        <h3>獲得した個体と身体</h3>${bodies(journey.battles, save)}
        <h3>消耗と手当て</h3><p>戦闘のSP支出 ${journey.battles.reduce((n, b) => n + b.spSpent, 0)} / 携行薬 ${journey.medicineUsed}個使用 / 回復 ${journey.recoveries}回${last ? ' / 最後の戦闘は' + outcomes[last.outcome] : ''}。</p>
        <ul>${journey.resources.map(r => `<li>${esc(r.name)}：${r.before ? '出発時 HP ' + r.before.hp + ' / SP ' + r.before.sp : '今回の新規個体'} → ${inProgress ? '現在' : '終了時'} HP ${r.after.hp}/${r.maxHp} / SP ${r.after.sp}/${r.maxSp}${r.dispersed ? ' / 離散' : ''}</li>`).join('')}</ul>
        <details><summary>進行の詳細（${achievements.length}件）</summary>${achievements.length ? '<ul>' + achievements.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul>' : '<p>新しく確定した本人の調査・事件はありません。</p>'}</details>
        <p>現在の次の目的：${esc(save.campaign?.active ? (!allowLegacyCampaign ? '拠点へ帰還して深度1のエリアを選ぶ' : projectNecromanceCampaign(save).label + 'で探索を続ける') : objective(save, allowLegacyCampaign))}</p>
        ${investigationRecords}
        ${navigation}
        <div class="nc-settlement-detail-links">${go('equipment', '武具へ')}${go('formation', '編成へ')}${go('explore', atHub ? 'マップへ' : '探索へ')}${go('recovery', '回復・再構成へ')}</div>
      </div>
    </details>
    ${results.journeys.length > 1 ? `<details name="journey" class="nc-s3-disclosure"><summary>過去の冒険（${results.journeys.length}件）</summary><div class="nc-s3-past-journeys">${[...results.journeys].reverse().map(j => `<button type="button" class="nc-s2-sub-pill" data-result-open="${esc(j.id)}">${states[j.status]} / ${esc(resolveAreaMeta(j).label)} / ${j.battles.length}戦</button>`).join('')}</div></details>` : ''}
    </div>
    <div class="nc-s2-footer-actions nc-s3-footer-actions nc-settlement-confirm-wrap${justClearedOpening && atHub ? '' : ' is-single'}">
      ${confirmButtons}
    </div>
  </section>`;
}
