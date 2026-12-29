import { fieldGrowth } from './ResultGrowthPresentation.js';
import { s2GrowthGauge } from './Stage2UiKit.js';
import { jobProgressionView } from './JobProgressionView.js';
import { necromanceJobs } from '@necromance/core-runtime';
import { equipmentNameWithType } from './EquipmentPresentation.js';
import { hasNecromanceOpeningPreparation, necromanceOpeningPreparationRules } from '@necromance/cardinal-engine';
import { atOpeningRefuge, openingRefugeRecruit } from '@necromance/core-runtime';
import { getRegisteredRegionQuests, getRegisteredRegions, openingBoardRequests } from '@necromance/cardinal-engine';
import { hasNecromanceBattleRedesignStage2, getRegisteredRegion, getRegisteredRegionArea, isDefinitionAreaEnabledForVersion, isRegisteredDefinitionAreaId, resolveOpeningGrowth, necromanceNextSkillSlotUnlock, necromanceNextSkillUnlocks, necromancePotencyTierLabel, necromanceSkillBasisLabel, necromanceSkillRefreshRules, necromanceSkillSlotLimit, necromanceSpeedLabel, necromanceTacticOptionForVersion, necromanceTacticPreset, necromanceUndeadTacticsRules } from '@necromance/cardinal-engine';
import type { NecromanceTacticCondition, NecromanceTacticRow } from '@necromance/cardinal-engine';
import { CardinalFloorScaler, campaignCycleVersionFor, hasNecromanceCycleRewards, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, campaignFortRules, campaignTempleRules, campaignBasinRules, campaignGatewayRules, campaignForestRules, campaignCastleGateRules, campaignThroneApproachRules, NecromanceRules, NecromanceExecutionRules,
  necromanceSilhouette, NECROMANCE_EQUIPMENT_SLOTS, NecromanceEquipmentRules as Equipment, NecromanceOpeningRules, canUpgradeNecromanceCampaign } from '@necromance/cardinal-engine';
import type { NecromanceCore, NecromanceEquipmentSlot } from '@necromance/cardinal-engine';
import { necromanceDeploymentLimit, necromanceEffectiveLevelCap, actorStats, equippedHeroAbilities, hasEquipmentStats, hasReturnedAfterClearingDefinitionArea, isFreeSlotLoadout, learnedHeroAbilities, getDefinitionRegionAreaStatus, getNecromanceBellTowerRuinsStatus, getNecromanceCollapsedBarracksStatus, getNecromanceExecutionHallStatus, getNecromanceInnerOssuaryStatus, getNecromanceOldSluiceStatus, getNecromanceOldTownGuardhouseStatus, getNecromanceOpeningBoard, getNecromanceOpeningProgress, getNecromanceOpeningRequests, getNecromanceRegionClear, projectNecromanceStory, projectNecromanceWorld, projectNecromanceCampaign, necromanceLessons,
  projectNecromanceResults } from '@necromance/core-runtime';
import type { LegacyLoadout, Loadout, NecromanceSave, Operation, NecromanceResults, OpeningRequestView } from '@necromance/core-runtime';
import { executionTuning } from '@necromance/cardinal-engine';
import {battleResultView,battleSettlementView,bindingResultView,bodyChoiceLabels,classifyBattleOutcome,journeyResultCard,resultHistoryView,type BattleFirstClearInfo} from './ResultsView.js';
import {openingHeroPortrait,openingScene,sceneryBanner} from './OpeningScenery.js';
import { availableMaps, depthDoorLabel, campaignMapRegion, definitionRegionUnlockText, departureRegions, lockedMapRegions, openingRegionId } from './OpeningTerrainMap.js';
import { hasNecromanceEquipmentStage2, hasNecromanceEquipmentSystem } from '@necromance/cardinal-engine';
import {gearPreparation,growthPreparation,linkPreparation,rosterPreparation,shopPreparation} from './PreparationViews.js';
import type {GearUpgradeReport} from './PreparationViews.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import { abilityDescription, abilityName, coreNames, effectNames, policyNames, sourceNames, selectField as choice, selectedValue as selected } from './TacticalBattle.js';
import { atDepartureHub, departureDestinationTitle, explorationChoices, explorationKind, individualNumber, isDepartureDestination,
  openingAreaName, openingAreaProgress, openingArrival, openingReturnStops, recommendedExplorationChoice, objective, streetFootprint, unavailable } from './OpeningChoices.js';
import { shapes, undeadArtworkSvg } from './BattleArtwork.js';
import { areaSceneryArt, depthBossPinArt, mapLayerArt, regionEmblemArt, registeredRegionArt } from './MapArtCatalog.js';
import { adoptedBattleBackgroundByKey, resolveBattleBackgroundByAreaId } from './BattleEnvCatalog.js';
import { resolveAdoptedArtForEncounter } from './EnemyArtCatalog.js';
import { s2Header, s2HeroArtImg, s2Icon, s2LevelText, s2Meter, s2SectionHead, s2SkillIcon, s2UndeadArt } from './Stage2UiKit.js';
import { storyConversation, storyTranscript } from './StoryView.js';
import type { ObservedStory } from './StoryView.js';
import { worldEntry, worldWaitTicks } from './WorldPanel.js';
import { openingDistrictBoard, openingDistrictFullMap } from './components/OpeningDistrictBoard.js';
import type { DistrictAutoWalkView, DistrictBoard } from './components/OpeningDistrictAutoWalk.js';
import { isVisitedBoardTile, planDistrictAutoWalk } from './components/OpeningDistrictAutoWalk.js';
import {
  AbyssDescentComponent,
} from './components/index.js';
import type {
  RouteChoiceItem,
} from './components/index.js';

export const navTabs = { home: '拠点', roster: '死霊', quests: '依頼', explore: '探索' } as const;
export const tabs = { ...navTabs, prep: '拠点', tactics: '作戦' } as const;
export type NavTab = keyof typeof navTabs;
export type Tab = keyof typeof tabs;
export type Selections = Record<string, string>;
type Button = (id: string, label: string, operation: Operation, reason?: string) => string;
type Option = readonly [string, string];

export interface PendingSettlementViewState {
  readonly battleId: string;
  readonly firstClear?: BattleFirstClearInfo;
  readonly growthLines?: readonly string[];
  readonly protectionReason?: { readonly code: string; readonly label: string };
}

export interface DistrictBoardUiState {
  readonly selectedTileId?: string;
  readonly fullMapOpen?: boolean;
  readonly fullMapSelectedId?: string;
  readonly autoWalk?: DistrictAutoWalkView;
  readonly dismissedPickup?: string;
  readonly settlement?: PendingSettlementViewState;
}

export interface PrimaryAction {
  id: string;
  label: string;
  operation?: Operation;
  tab?: Tab;
  disabled?: boolean;
  reason?: string;
}

function navIconSvg(id: Tab): string {
  switch (id) {
    case 'home':
      return `<svg class="nb-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V21H9V15H15V21H20V10L12 3L4 10Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 7V10" stroke="currentColor" stroke-width="1.8"/></svg>`;
    case 'tactics':
    case 'roster':
      return `<svg class="nb-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C7.5 3 4 6.5 4 11C4 13.5 5.2 15.8 7 17.2V20H17V17.2C18.8 15.8 20 13.5 20 11C20 6.5 16.5 3 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="11" r="1.5" fill="currentColor"/><circle cx="15" cy="11" r="1.5" fill="currentColor"/><path d="M10 17V20M14 17V20" stroke="currentColor" stroke-width="1.6"/></svg>`;
    case 'prep':
      return `<svg class="nb-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L4 5V11C4 16.5 7.5 21.2 12 22C16.5 21.2 20 16.5 20 11V5L12 2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 7V15M9 10H15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'quests':
      return `<svg class="nb-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 4H7.5C5.5 4 4 5.5 4 7.5S5.5 11 7.5 11H19V20H6C4.5 20 3 18.8 3 17.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M19 4C20.7 4 22 5.3 22 7V17C22 18.7 20.7 20 19 20" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="8" y1="7" x2="15" y2="7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="8" y1="15" x2="15" y2="15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'explore':
      return `<svg class="nb-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><polygon points="12,6 14.5,10.5 19,12 14.5,13.5 12,18 9.5,13.5 5,12 9.5,10.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  }
}

export const nav = (id: Tab, label: string, current = false, hasNotice = false) =>
  `<button type="button" data-tab="${id}" ${current ? 'aria-current="page"' : ''}${hasNotice ? ' data-nav-notice="true"' : ''}>${navIconSvg(id)}<span>${esc(label)}</span>${hasNotice ? '<span class="nb-nav-quest-dot" aria-hidden="true"></span>' : ''}</button>`;
const panel = (content: string) => '<section class="no-panel">' + content + '</section>';
const controls = (...content: string[]) => '<div class="no-controls">' + content.join('') + '</div>';
const detail = (label: string, value: string) => `<p><small>${esc(label)}</small> ${esc(value)}</p>`;
const goal = (save: NecromanceSave, allowLegacyCampaign = false) => '<div class="no-objective">' + detail('現在の目的', objective(save, allowLegacyCampaign)) + '</div>';
const noFee = '費用なし。安全点で確定できます。';
const facilityTitles = {
  jobs: '職', directory: '拠点', equipment: '武具', forge: '武具', shop: '店', training: '技', loadout: '技の装着',
  formation: '死霊術の中核', growth: '成長', link: '死霊連結', recovery: '回復',
  supply: '補給', world: '世界時間', weapon: '武器の能力',
} as const;
type Facility = keyof typeof facilityTitles;
function facilityButton(id: Facility, label: string = facilityTitles[id], description = '', locked = false, lockReason = '') {
  return `<button type="button" class="nc-facility-card${locked ? ' is-locked' : ''}" data-tab="prep" data-prep-category="${id}"${locked ? ' data-facility-locked="true" disabled' : ''}><strong>${esc(label)}</strong><small>${esc(locked && lockReason ? lockReason : description)}</small></button>`;
}

function resolveHomeProgressInfo(save: NecromanceSave, site: string, allowLegacyCampaign: boolean) {
  const away = !atDepartureHub(save);
  const progress = getNecromanceOpeningProgress(save);
  if (away) {
    const board = getNecromanceOpeningBoard(save);
    const areaId = board?.areaId ?? (save.expedition.siteId?.startsWith('D1_') ? 'COLLAPSED_ROAD' : undefined);
    const regArea = areaId ? getRegisteredRegionArea(areaId) : undefined;
    const regionLabel = regArea ? regArea.region.label : save.campaign?.active ? '魔界' : '陥没した王都';
    const areaLabel = regArea ? regArea.area.label : site;
    return {
      eyebrow: `探索中 · ${regionLabel}`,
      title: areaLabel,
      desc: objective(save, allowLegacyCampaign),
      bg: resolveBattleBackgroundByAreaId(areaId) ?? adoptedBattleBackgroundByKey('COLLAPSED_ROAD'),
      canResume: true,
    };
  }
  for (const { region } of [...getRegisteredRegions()].reverse()) {
    for (const { areaId, label } of [...region.areas].reverse()) {
      if (!isDefinitionAreaEnabledForVersion(areaId, save.rules.rulesetVersion)) continue;
      const st = getDefinitionRegionAreaStatus(save, region.regionId, areaId);
      if (st?.available) {
        return {
          eyebrow: `現在の到達 · ${region.label}`,
          title: label,
          desc: objective(save, allowLegacyCampaign),
          bg: resolveBattleBackgroundByAreaId(areaId) ?? adoptedBattleBackgroundByKey('COLLAPSED_ROAD'),
          canResume: false,
        };
      }
    }
  }
  const capitalChecks: readonly [string, string, () => { available?: boolean } | undefined][] = [
    ['EXECUTION_HALL', '執行の間', () => getNecromanceExecutionHallStatus(save)],
    ['INNER_OSSUARY', '王都内郭の納骨路', () => getNecromanceInnerOssuaryStatus(save)],
    ['COLLAPSED_BARRACKS', '崩れた兵舎', () => getNecromanceCollapsedBarracksStatus(save)],
    ['BELL_TOWER_RUINS', '鐘楼跡（仮）', () => getNecromanceBellTowerRuinsStatus(save)],
    ['OLD_TOWN_GUARDHOUSE', '旧市街の番所（仮）', () => getNecromanceOldTownGuardhouseStatus(save)],
    ['OLD_SLUICE', '旧水門跡', () => getNecromanceOldSluiceStatus(save)],
  ];
  for (const [areaId, label, check] of capitalChecks) {
    if (check()?.available) {
      return {
        eyebrow: '現在の到達 · 陥没した王都',
        title: label,
        desc: objective(save, allowLegacyCampaign),
        bg: resolveBattleBackgroundByAreaId(areaId) ?? adoptedBattleBackgroundByKey('COLLAPSED_ROAD'),
        canResume: false,
      };
    }
  }
  return {
    eyebrow: '現在の到達 · 陥没した王都',
    title: '崩落街道',
    desc: progress.canBegin ? '王都の入口を目指す。' : objective(save, allowLegacyCampaign),
    bg: adoptedBattleBackgroundByKey('COLLAPSED_ROAD'),
    canResume: false,
  };
}

function renderHomePreparationGrid(save: NecromanceSave, hasNewQuest: boolean, acceptedQuestCount: number, availQuestCount: number) {
  const equipActive = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);
  const canUnlockEquip = !equipActive && Boolean(save.story?.results.NBO_RETURN);
  const equipLocked = !equipActive && !canUnlockEquip;
  const shopUnlocked = equipActive && hasNecromanceEquipmentStage2(save.rules.rulesetVersion);

  const { jobs } = save.progression;
  const jobsUnlocked = jobs && jobs.gate >= 2;
  const jobsCondition = '深度2クリア後の帰還で解放';

  const deployedCount = save.ownership.deployedIds.length;
  const deployLimit = necromanceDeploymentLimit(save);
  const ownedCount = save.ownership.ownedIds.length;
  const tacticsAvailable = canOpenTactics(save) && ownedCount > 0;
  const tacticsLockReason = !canOpenTactics(save)
    ? (atDepartureHub(save) ? '最新版で利用可' : '拠点で設定')
    : '死霊を獲得で解禁';

  const stage2Skills = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const skillLimit = necromanceSkillSlotLimit(save.progression.hero.level);
  const equippedSkillCount = save.progression.training ? equippedHeroAbilities(save.progression.training.loadout).length : 0;
  const skillMeta = stage2Skills ? `装着 ${equippedSkillCount}/${skillLimit}` : '習得・装着';
  const questMeta = availQuestCount > 0 ? `新着 ${availQuestCount}件` : acceptedQuestCount > 0 ? `進行中 ${acceptedQuestCount}件` : '依頼帳';

  const partyTile = `<button type="button" class="nc-s2-prep-tile" data-tab="roster" data-home-tile="party">
        ${s2Icon('party')}
        <strong>編成</strong>
        <small>死霊 ${deployedCount}/${deployLimit}</small>
      </button>`;
  const tacticsTile = `<button type="button" class="nc-s2-prep-tile${tacticsAvailable ? '' : ' is-locked is-folded'}" data-tab="tactics" data-home-tile="tactics"${tacticsAvailable ? '' : ` data-home-folded="true" disabled aria-description="${esc(tacticsLockReason)}"`}>
        ${s2Icon(tacticsAvailable ? 'tactics' : 'lock')}
        <strong>作戦</strong>
        <small>${esc(tacticsAvailable ? '死霊の行動' : tacticsLockReason)}</small>
      </button>`;
  const gearTile = `<button type="button" class="nc-s2-prep-tile${equipLocked ? ' is-locked is-folded' : ''}" data-tab="prep" data-prep-category="equipment" data-home-tile="gear"${equipLocked ? ' data-facility-locked="true" data-home-folded="true" disabled aria-description="崩落街道を突破して帰還で解放"' : ''}>
        ${s2Icon(equipLocked ? 'lock' : 'gear')}
        <strong>武具</strong>
        <small>${esc(equipLocked ? '突破帰還で解放' : equipActive ? '装備・鍛冶' : 'タップで解放')}</small>
      </button>`;
  const skillsTile = `<button type="button" class="nc-s2-prep-tile" data-tab="prep" data-prep-category="training" data-home-tile="skills">
        ${s2Icon('skills')}
        <strong>スキル</strong>
        <small>${esc(skillMeta)}</small>
      </button>`;
  const shopTile = `<button type="button" class="nc-s2-prep-tile${shopUnlocked ? '' : ' is-locked is-folded'}" data-tab="prep" data-prep-category="shop" data-home-tile="shop"${shopUnlocked ? '' : ' data-facility-locked="true" data-home-folded="true" disabled aria-description="武具を解放すると利用できます"'}>
        ${s2Icon(shopUnlocked ? 'shop' : 'lock')}
        <strong>商店</strong>
        <small>${esc(shopUnlocked ? '武具の購入' : '武具解放後')}</small>
      </button>`;
  const questsTile = `<button type="button" class="nc-s2-prep-tile" data-tab="quests" data-home-tile="quests">
        ${hasNewQuest ? '<span class="nc-s2-prep-tile-dot" aria-hidden="true"></span>' : ''}
        ${s2Icon('quests')}
        <strong>依頼</strong>
        <small>${esc(questMeta)}</small>
      </button>`;
  const jobsTile = `<button type="button" class="nc-s2-prep-tile${jobsUnlocked ? '' : ' is-locked'}" data-tab="prep" data-prep-category="jobs" data-home-tile="jobs"${jobsUnlocked ? '' : ` data-facility-locked="true" disabled aria-description="${jobsCondition}"`}>
        ${s2Icon(jobsUnlocked ? 'skill-order' : 'lock')}
        <strong>職</strong>
        <small>${esc(jobsUnlocked ? necromanceJobs[jobs.current].label : jobsCondition)}</small>
      </button>`;

  const activeTiles = [
    partyTile,
    ...(tacticsAvailable ? [tacticsTile] : []),
    ...(!equipLocked ? [gearTile] : []),
    skillsTile,
    ...(shopUnlocked ? [shopTile] : []),
    questsTile,
  ];
  const foldedLockedTiles = [
    ...(!tacticsAvailable ? [tacticsTile] : []),
    ...(equipLocked ? [gearTile] : []),
    ...(!shopUnlocked ? [shopTile] : []),
  ];

  return `
    ${s2SectionHead('冒険の支度')}
    <div class="nc-s2-prep-grid" aria-label="冒険の支度">
      ${activeTiles.join('\n      ')}
      ${foldedLockedTiles.length ? `<div class="nc-s2-prep-folded" data-home-locked-strip aria-label="未解禁の項目">${foldedLockedTiles.join('\n        ')}</div>` : ''}
      ${jobsTile}
    </div>`;
}

function renderHomeSubFacilities(save: NecromanceSave) {
  const equipActive = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);
  const heroId = save.identity.protagonistId;
  const heroRes = save.inventory.resourcesByOwner[heroId];
  const heroMax = actorStats(save, heroId);
  const anyInjured = heroRes.hp < heroMax.maxHp || heroRes.sp < heroMax.maxSp ||
    save.ownership.ownedIds.some(id => {
      const unit = save.actors.undeadById[id];
      if (unit.dispersedExpeditionId !== null) return false;
      const st = actorStats(save, id), res = save.inventory.resourcesByOwner[id];
      return res.hp < st.maxHp || res.sp < st.maxSp;
    });
  const anyDispersed = save.ownership.ownedIds.some(id => save.actors.undeadById[id].dispersedExpeditionId !== null);
  const recoveryMeta = anyDispersed ? '離散あり' : anyInjured ? '要回復' : '満タン';
  const hasSupply = Boolean(save.world?.contact);
  const worldView = save.world ? projectNecromanceWorld(save) : undefined;
  const worldMeta = !save.world ? '未切替'
    : worldView?.reportAvailable ? '報告あり'
    : hasSupply ? '補給隊が活動中' : '取引未解放';

  return `<div class="nc-s2-sub-facilities" aria-label="その他の拠点施設">
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="recovery"><span>回復</span><small>${esc(recoveryMeta)}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="growth"><span>成長</span><small>Lv.${save.progression.hero.level}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="link"${!equipActive ? ' data-facility-locked="true" disabled' : ''}><span>死霊連結</span><small>${equipActive ? Equipment.availableLinkPoints(save.progression.necromancy.level) + '点' : '未解放'}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="supply"${!hasSupply ? ' data-facility-locked="true" disabled' : ''}><span>補給</span><small>${hasSupply ? `薬${worldView?.contact?.medicine ?? 0}` : '未解放'}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="formation"><span>中核</span><small>${esc(coreNames[save.progression.core])}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="world"><span>世界時間</span><small>${esc(worldMeta)}</small></button>
    <button type="button" class="nc-s2-sub-pill" data-tab="prep" data-prep-category="weapon"><span>武器基準</span><small>深度${save.inventory.weapon.depth}</small></button>
  </div>`;
}

function facilityGrid(save: NecromanceSave) {
  const equipActive = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);
  const canUnlockEquip = !equipActive && Boolean(save.story?.results.NBO_RETURN);
  const equipLocked = !equipActive && !canUnlockEquip;
  const equipDesc = equipActive
    ? (hasNecromanceEquipmentStage2(save.rules.rulesetVersion) ? '装備・鍛冶・店' : '装備・鍛冶')
    : 'タップして解放';

  const heroId = save.identity.protagonistId;
  const heroRes = save.inventory.resourcesByOwner[heroId];
  const heroMax = actorStats(save, heroId);
  const anyInjured = heroRes.hp < heroMax.maxHp || heroRes.sp < heroMax.maxSp ||
    save.ownership.ownedIds.some(id => {
      const unit = save.actors.undeadById[id];
      if (unit.dispersedExpeditionId !== null) return false;
      const st = actorStats(save, id), res = save.inventory.resourcesByOwner[id];
      return res.hp < st.maxHp || res.sp < st.maxSp;
    });
  const anyDispersed = save.ownership.ownedIds.some(id => save.actors.undeadById[id].dispersedExpeditionId !== null);
  const recoveryDesc = anyDispersed ? '離散あり · 再構成' : anyInjured ? '消耗あり · 全回復' : '満タン · 状態確認';

  const hasSupply = Boolean(save.world?.contact);
  const worldView = save.world ? projectNecromanceWorld(save) : undefined;
  const supplyDesc = hasSupply
    ? `薬売り場 · 携行薬 ${worldView?.contact?.medicine ?? 0}個${worldView?.reportAvailable ? ' · 新着報告' : ''}`
    : '';
  const worldDesc = !save.world ? '世界時計へ切替'
    : worldView?.reportAvailable ? '補給隊の報告が届いています'
    : hasSupply ? `補給隊が活動中${save.world.manualPause ? '（停止中）' : ''}` : '補給隊の取引は未解放';

  const stage2Skills = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const skillLimit = necromanceSkillSlotLimit(save.progression.hero.level);
  const equippedSkillCount = save.progression.training ? equippedHeroAbilities(save.progression.training.loadout).length : 0;
  const skillDesc = stage2Skills
    ? (equippedSkillCount < skillLimit ? `装着 ${equippedSkillCount}/${skillLimit} · 空き枠あり` : `装着 ${equippedSkillCount}/${skillLimit}`)
    : '習得・装着';
  return `<div class="nc-facility-grid" aria-label="拠点の施設">
    ${facilityButton('equipment', '武具', equipDesc, equipLocked, '崩落街道を突破して帰還で解放')}
    ${facilityButton('training', '技', skillDesc)}
    ${facilityButton('growth', '成長', `勇者 Lv.${save.progression.hero.level} / 死霊術 Lv.${save.progression.necromancy.level}`)}
    ${facilityButton('link', '死霊連結', `配分枠 ${Equipment.availableLinkPoints(save.progression.necromancy.level)}点`, !equipActive, '武具の解放で利用可能')}
    ${facilityButton('recovery', '回復', recoveryDesc)}
    ${facilityButton('supply', '補給', supplyDesc, !hasSupply, '補給隊の開放で利用可能')}
    ${facilityButton('formation', '死霊術の中核', `現在：${coreNames[save.progression.core]}`)}
    ${facilityButton('world', '世界時間', worldDesc)}
    ${facilityButton('weapon', '武器の能力', `深度 ${save.inventory.weapon.depth} の基準`)}
  </div>`;
}

const statLabels = ['HP', 'SP', '攻撃', '防御', '速度', '技量'];
function statValues(save: NecromanceSave, id: string) {
  const base = actorStats(save, id), current = save.inventory.resourcesByOwner[id];
  return [current.hp + '/' + base.maxHp, current.sp + '/' + base.maxSp, base.atk, base.def, base.agi, base.dex];
}
function stats(save: NecromanceSave, id: string) {
  const values = statValues(save, id);
  return '<dl class="no-stats">' + statLabels.map((label, index) => `<div><dt>${label}</dt><dd>${values[index]}</dd></div>`).join('') + '</dl>';
}
function comparison(save: NecromanceSave, ids: [string, string]) {
  const rows = ids.map(id => `<tr><th scope="row">${esc(save.actors.undeadById[id].name)}</th>
    ${statValues(save, id).slice(0, 5).map(value => `<td>${value}</td>`).join('')}</tr>`).join('');
  return `<table class="no-comparison" aria-label="能力の比較"><thead><tr><th scope="col">個体</th>
    ${statLabels.slice(0, 5).map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
}

function rosterHud(save: NecromanceSave) {
  const deployed = save.ownership.deployedIds;
  const slots = Array.from({length: necromanceDeploymentLimit(save)}, (_, slotIndex) => {
    const actorId = deployed[slotIndex];
    if (actorId && save.actors.undeadById[actorId]) {
      const actor = save.actors.undeadById[actorId];
      return `<div class="nb-hud-slot nb-hud-slot-filled" data-slot="${slotIndex + 1}">
        <span class="nb-hud-slot-idx">枠${slotIndex + 1}</span>
        <div class="nb-hud-slot-art" aria-hidden="true">${undeadArtworkSvg(actor.origin.speciesId, 'deployed')}</div>
        <div class="nb-hud-slot-meta">
          <span class="nb-hud-slot-name">${esc(actor.name)}</span>
          <span class="nb-hud-slot-sub">Lv.${actor.growth.level} / ${(hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '作戦リスト' : policyNames[actor.policy])}</span>
        </div>
      </div>`;
    }
    return `<div class="nb-hud-slot nb-hud-slot-empty" data-slot="${slotIndex + 1}">
      <span class="nb-hud-slot-idx">枠${slotIndex + 1}</span>
      <span class="nb-hud-slot-empty-label">未出撃</span>
    </div>`;
  }).join('');
  return `<div class="nb-roster-hud" aria-label="出撃${necromanceDeploymentLimit(save)}スロット配置">${slots}</div>`;
}

function undeadPortrait(save: NecromanceSave, actorId: string, state: 'deployed' | 'reserve' | 'dispersed') {
  const actor = save.actors.undeadById[actorId];
  const speciesId = actor.origin.speciesId;
  const stateLabels = { deployed: '出撃中', reserve: '待機中', dispersed: '離散中' };
  return `<div class="nb-roster-portrait" data-roster-state="${state}" aria-hidden="true">
    <div class="nb-roster-frame">
      <div class="nb-roster-art-box">${undeadArtworkSvg(speciesId, state)}</div>
      <div class="nb-roster-frame-glimmer" aria-hidden="true"></div>
      <div class="nb-roster-aura" aria-hidden="true"></div>
    </div>
    <div class="nb-roster-state-badge" data-state="${state}">${stateLabels[state]}</div>
  </div>`;
}

function heroPortraitPanel(save: NecromanceSave) {
  const depth=save.inventory.weapon.depth,eq=save.inventory.equipment;
  const equipped=eq?.items.find(i=>i.id===eq.equipped.WEAPON);
  const weaponName=equipped?equipmentNameWithType(equipped)+' +'+equipped.plusLevel:'装備中の主武器';
  return `<section class="nc-home-hero" aria-label="勇者の姿と主武器">${openingHeroPortrait(save)}<div>
    <h2>勇者 Lv.${save.progression.hero.level}</h2><p>${esc(weaponName)}</p>
    <p>武器深度 ${depth} / 死霊術 Lv.${save.progression.necromancy.level}</p>
    <p>比較するだけでは装着は変わりません。装着を確定してから出撃します。</p></div></section>`;
}

function roster(save: NecromanceSave, values: Selections, button: Button) {
  return rosterPreparation(save,values,button);
}

function tacticDisplayName(save: NecromanceSave, id: string): string {
  const unit = save.actors.undeadById[id];
  const sameSpeciesCount = save.ownership.ownedIds.filter(
    other => save.actors.undeadById[other].origin.speciesId === unit.origin.speciesId,
  ).length;
  return sameSpeciesCount > 1 ? `${unit.name} ${individualNumber(save, id)}` : unit.name;
}

function tacticRowsEqual(a: readonly NecromanceTacticRow[], b: readonly NecromanceTacticRow[]): boolean {
  return a.length === b.length && a.every((row, idx) => row.abilityId === b[idx].abilityId && row.condition === b[idx].condition);
}

function tacticsView(save: NecromanceSave, values: Selections, button: Button) {
  if (!canOpenTactics(save)) {
    return `<section class="nc-roster nc-s2-screen" data-s2-screen="tactics" aria-label="死霊の作戦">
      ${s2Header({ eyebrow: '編成 · 自動戦闘', title: '作戦', backAttrs: 'data-tab="roster"', backLabel: '編成に戻る' })}
      <p class="nc-s2-card nc-s2-empty-note">作戦は拠点で、対応した進行版から設定できます。</p>
    </section>`;
  }
  const orderedIds = [
    ...save.ownership.deployedIds.filter(id => save.ownership.ownedIds.includes(id)),
    ...save.ownership.ownedIds.filter(id => !save.ownership.deployedIds.includes(id)),
  ];
  if (!orderedIds.length) {
    return `<section class="nc-roster nc-s2-screen" data-s2-screen="tactics" aria-label="死霊の作戦">
      ${s2Header({ eyebrow: '編成 · 自動戦闘', title: '作戦', backAttrs: 'data-tab="roster"', backLabel: '編成に戻る', metaHtml: '<span>死霊専用</span>' })}
      <article class="nc-s2-card">
        <p class="nc-s2-empty-note" data-tactics-no-undead>所持している死霊はまだいません。探索で魔物を死霊として迎えると作戦を設定できます。</p>
      </article>
      <div class="nc-s2-footer-actions">
        <button type="button" class="nc-s2-btn-secondary" data-tab="roster">編成に戻る</button>
        <button type="button" class="nc-s2-btn-primary" data-tab="explore">魔界の地図へ</button>
      </div>
    </section>`;
  }

  const individualId = orderedIds.includes(values.tacticUnit) ? values.tacticUnit : orderedIds[0];
  const unit = save.actors.undeadById[individualId];
  const unitStats = actorStats(save, individualId);
  const unitRes = save.inventory.resourcesByOwner[individualId];
  const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
  const preset = necromanceTacticPreset(signature);
  const savedRows = unit.tactics ?? preset;
  let draftRows: NecromanceTacticRow[] = savedRows;
  if (values.tacticDraftUnit === individualId && values.tacticDraftJson) {
    try {
      const parsed = JSON.parse(values.tacticDraftJson) as NecromanceTacticRow[];
      if (Array.isArray(parsed)) draftRows = parsed;
    } catch {
      draftRows = savedRows;
    }
  }
  const skillCandidates = [signature, 'NRA_UNDEAD_GUARD'] as const;

  // Peripheral 14: Rule Edit View
  if (values.tacticsView === 'edit') {
    const isNew = values.tacticEditIndex === 'new';
    const editIdx = isNew ? draftRows.length : Math.max(0, Math.min(draftRows.length - 1, Number(values.tacticEditIndex) || 0));
    const existingRow = isNew ? undefined : draftRows[editIdx];
    const selectedSkill = skillCandidates.includes(values.tacticEditSkill as (typeof skillCandidates)[number])
      ? values.tacticEditSkill
      : existingRow?.abilityId ?? signature;
    const selectedOption = necromanceTacticOptionForVersion(selectedSkill, save.rules.rulesetVersion)!;
    const allowedConditions = selectedOption.conditions as readonly NecromanceTacticCondition[];
    const selectedCondition: NecromanceTacticCondition = allowedConditions.includes(values.tacticEditCondition as NecromanceTacticCondition)
      ? (values.tacticEditCondition as NecromanceTacticCondition)
      : existingRow && allowedConditions.includes(existingRow.condition)
        ? existingRow.condition
        : allowedConditions[0];

    const selectedAbility = NecromanceRules.ability(selectedSkill);
    const maxSpInsufficient = unitStats.maxSp < selectedAbility.spCost;

    const nextRows: NecromanceTacticRow[] = isNew
      ? [...draftRows, { abilityId: selectedSkill, condition: selectedCondition }]
      : draftRows.map((row, idx) => idx === editIdx ? { abilityId: selectedSkill, condition: selectedCondition } : row);
    const ruleChanged = isNew
      ? draftRows.length < necromanceUndeadTacticsRules.maxRows
      : !existingRow || existingRow.abilityId !== selectedSkill || existingRow.condition !== selectedCondition || !tacticRowsEqual(draftRows, savedRows);
    const saveBlockedReason = maxSpInsufficient
      ? `最大SPが足りません（必要 ${selectedAbility.spCost} / 最大 ${unitStats.maxSp}）`
      : isNew && draftRows.length >= necromanceUndeadTacticsRules.maxRows
        ? '最大4行まで設定できます。'
        : !ruleChanged
          ? '現在と同じ設定です。'
          : undefined;

    const skillCardsHtml = skillCandidates.map(skillId => {
      const ability = NecromanceRules.ability(skillId);
      const opt = necromanceTacticOptionForVersion(skillId, save.rules.rulesetVersion)!;
      const isSelected = skillId === selectedSkill;
      const cannotAffordMax = unitStats.maxSp < ability.spCost;
      const lowCurrentSp = !cannotAffordMax && unitRes.sp < ability.spCost;
      return `<button type="button"
        class="nc-s2-card nc-s2-rule-option${isSelected ? ' is-selected' : ''}${cannotAffordMax ? ' is-locked' : ''}"
        data-rule-skill="${esc(skillId)}"
        aria-pressed="${isSelected}"
        ${cannotAffordMax ? `disabled aria-description="最大SP不足（必要 ${ability.spCost} / 最大 ${unitStats.maxSp}）"` : ''}>
        ${s2SkillIcon(skillId)}
        <span class="nc-s2-rule-option-body">
          <strong>${esc(abilityName(skillId))}${skillId === signature ? ' <small style="color:var(--s2-gold)">固有</small>' : ''}</strong>
          <small>${esc(opt.description)}${cannotAffordMax ? ` · 最大SP不足（最大 ${unitStats.maxSp}）` : lowCurrentSp ? ' · 現在SP不足（回復後に発動可）' : ''}</small>
        </span>
        <span class="nc-s2-tactic-sp">SP ${ability.spCost}</span>
      </button>`;
    }).join('');

    const allConditions = Object.entries(necromanceUndeadTacticsRules.conditions) as [NecromanceTacticCondition, string][];
    const conditionCardsHtml = allConditions.map(([condKey, condLabel]) => {
      const supported = allowedConditions.includes(condKey);
      const isSelected = supported && condKey === selectedCondition;
      return `<button type="button"
        class="nc-s2-card nc-s2-rule-option is-cond${isSelected ? ' is-selected' : ''}${supported ? '' : ' is-locked'}"
        data-rule-condition="${esc(condKey)}"
        aria-pressed="${isSelected}"
        ${supported ? '' : 'disabled aria-description="このスキルでは選べません"'}>
        <span class="nc-s2-radio-mark" aria-hidden="true">${s2Icon('check')}</span>
        <span class="nc-s2-rule-option-body"><strong>${esc(condLabel)}</strong></span>
        ${supported ? '' : '<small class="nc-s2-rule-locked-tag">非対応</small>'}
      </button>`;
    }).join('');

    return `<section class="nc-roster nc-s2-screen" data-s2-screen="rule-edit" aria-label="作戦ルール編集">
      ${s2Header({
        eyebrow: '編成 · 作戦',
        title: 'ルール編集',
        backAttrs: 'data-tactics-view="list"',
        backLabel: '作戦一覧に戻る',
        metaHtml: `<span>${esc(tacticDisplayName(save, individualId))}</span><strong>Lv.${unit.growth.level}</strong>`,
      })}
      <article class="nc-s2-card nc-s2-rule-actor">
        <div class="nc-s2-rule-actor-art">${s2UndeadArt(unit.origin.speciesId, unit.dispersedExpeditionId !== null ? 'dispersed' : 'deployed', unit.name)}</div>
        <div class="nc-s2-rule-actor-info">
          <strong>${esc(tacticDisplayName(save, individualId))}</strong>
          <small>${isNew ? `新しい行（0${draftRows.length + 1}）` : `行 0${editIdx + 1}（優先順は一覧の上下ボタンで変更）`}</small>
        </div>
        ${!isNew ? `<button type="button" class="nc-s2-sub-pill" data-tactic-delete-row="${editIdx}" aria-label="この行を削除">${s2Icon('trash')}<span>削除</span></button>` : ''}
      </article>
      ${s2SectionHead('実行する行動', `現在のSP ${unitRes.sp} / ${unitStats.maxSp}`)}
      <div class="nc-s2-rule-options" role="radiogroup" aria-label="実行するスキル">${skillCardsHtml}</div>
      ${s2SectionHead('発動条件', '固定5種から選択')}
      <div class="nc-s2-rule-options" role="radiogroup" aria-label="発動条件">${conditionCardsHtml}</div>
      <article class="nc-s2-card nc-s2-rule-summary" data-rule-summary>
        <small>発動の仕組み</small>
        <p>「${esc(necromanceUndeadTacticsRules.conditions[selectedCondition])}」かつ SP ${selectedAbility.spCost} 以上 → <strong>${esc(abilityName(selectedSkill))}</strong></p>
      </article>
      <div class="nc-s2-footer-actions">
        <button type="button" class="nc-s2-btn-secondary" data-tactics-view="list">キャンセル</button>
        ${button('tactic-rule-save', 'ルールを保存', { kind: 'SET_UNDEAD_TACTICS', individualId, rows: nextRows }, saveBlockedReason)}
      </div>
    </section>`;
  }

  // Screen 08: Tactics Overview
  const hasUnsavedDraft = !tacticRowsEqual(draftRows, savedRows);
  const unitTabsHtml = orderedIds.map(id => {
    const u = save.actors.undeadById[id];
    const st = actorStats(save, id);
    const res = save.inventory.resourcesByOwner[id];
    const deployed = save.ownership.deployedIds.includes(id);
    const dispersed = u.dispersedExpeditionId !== null;
    const isSelected = id === individualId;
    return `<button type="button"
      class="nc-s2-card nc-s2-tactics-unit-tab${isSelected ? ' is-selected' : ''}"
      data-tactic-unit="${esc(id)}"
      aria-pressed="${isSelected}">
      <span class="nc-s2-tactics-unit-art">${s2UndeadArt(u.origin.speciesId, dispersed ? 'dispersed' : deployed ? 'deployed' : 'reserve', u.name)}</span>
      <span class="nc-s2-tactics-unit-meta">
        <strong>${esc(tacticDisplayName(save, id))}</strong>
        <small>HP ${res.hp}/${st.maxHp} · SP ${res.sp}/${st.maxSp}</small>
        <small>${deployed ? '出撃中' : dispersed ? '離散中' : '控え'}</small>
      </span>
    </button>`;
  }).join('');

  const rowsHtml = draftRows.length
    ? draftRows.map((row, index) => {
      const ability = NecromanceRules.ability(row.abilityId);
      const condLabel = necromanceUndeadTacticsRules.conditions[row.condition];
      const numStr = String(index + 1).padStart(2, '0');
      return `<li class="nc-s2-card nc-s2-tactic-row" data-tactic-row="${index}">
        <span class="nc-s2-tactic-num">${numStr}</span>
        <button type="button" class="nc-s2-tactic-main" data-tactic-edit-row="${index}" aria-label="作戦 ${numStr} ${esc(abilityName(row.abilityId))} を編集">
          <span class="nc-s2-tactic-cond">${esc(condLabel)}</span>
          <span class="nc-s2-tactic-skill-line">
            <strong>↳ ${esc(abilityName(row.abilityId))}</strong>
            <span class="nc-s2-tactic-sp">SP ${ability.spCost}</span>
          </span>
        </button>
        <div class="nc-s2-tactic-order-btns" role="group" aria-label="作戦 ${numStr} の優先順変更">
          <button type="button" class="nc-s2-move-btn" data-tactic-move="${index}:-1" aria-label="上へ移動"${index === 0 ? ' disabled' : ''}>${s2Icon('up')}</button>
          <button type="button" class="nc-s2-move-btn" data-tactic-move="${index}:1" aria-label="下へ移動"${index + 1 >= draftRows.length ? ' disabled' : ''}>${s2Icon('down')}</button>
        </div>
      </li>`;
    }).join('')
    : `<li class="nc-s2-card nc-s2-empty-note" data-tactic-empty="true">設定された作戦ルールがありません。下の「＋ 条件を追加」または種族プリセットから設定できます。</li>`;

  const fallbackNum = String(draftRows.length + 1).padStart(2, '0');
  const fallbackRowHtml = `<li class="nc-s2-card nc-s2-tactic-row is-fallback" data-tactic-fallback="true">
    <span class="nc-s2-tactic-num">${fallbackNum}</span>
    <div class="nc-s2-tactic-main">
      <span class="nc-s2-tactic-cond">それ以外（条件を満たさない／SP不足のとき）</span>
      <span class="nc-s2-tactic-skill-line"><strong>↳ 通常攻撃</strong></span>
    </div>
    <span class="nc-s2-tactic-fixed-tag">固定</span>
  </li>`;

  const atMaxRows = draftRows.length >= necromanceUndeadTacticsRules.maxRows;
  const openingPresets = hasNecromanceOpeningPreparation(save.rules.rulesetVersion);
  const presetLabels = { AGGRESSIVE: '積極攻撃', SAVE_SP: 'SP温存', CUSTOM: '保存済み作戦' };
  const presetAlreadyApplied = tacticRowsEqual(draftRows, preset) && !hasUnsavedDraft;

  return `<section class="nc-roster nc-s2-screen" data-s2-screen="tactics" aria-label="死霊の作戦">
    ${s2Header({
      eyebrow: '編成 · 自動戦闘',
      title: '作戦',
      backAttrs: atOpeningRefuge(save) ? 'data-tab="explore"' : 'data-tab="roster"',
      backLabel: atOpeningRefuge(save) ? '探索へ戻る' : '編成に戻る',
      metaHtml: `<span>死霊のみ</span><strong>${draftRows.length} / ${necromanceUndeadTacticsRules.maxRows} 行</strong>`,
    })}
    ${s2SectionHead('指示する死霊', '上から順に判定')}
    <div class="nc-s2-tactics-units" role="tablist" aria-label="作戦を編集する死霊">${unitTabsHtml}</div>
    ${openingPresets ? `
      ${s2SectionHead('使う作戦')}
      <div class="nc-s2-tactics-tools" data-opening-presets>
        ${necromanceOpeningPreparationRules.presets.map(preset =>
          button('opening-preset-' + preset, presetLabels[preset],
            { kind: 'SET_OPENING_TACTIC_PRESET', individualId, preset },
            (unit.openingTacticPreset ?? 'CUSTOM') === preset ? '選択中' : undefined)).join('')}
      </div>
      <p class="nc-s2-tactics-note">積極攻撃は${esc(abilityName(signature))}の初期条件を使います。SP温存では、技を使った後に次の1回分のSPが残るときだけ使います。</p>
    ` : ''}
    ${s2SectionHead(openingPresets ? '保存済み作戦の行動順' : '行動の優先順', '最初に合う行動を実行')}
    <ol class="nc-s2-tactics-list">${rowsHtml}${fallbackRowHtml}</ol>
    <p class="nc-s2-tactics-note">上の行から順に確認し、条件を満たしてSPが足りる最初の行を実行します。当てはまる行がなければ通常攻撃を行います。</p>
    <div class="nc-s2-tactics-tools">
      <button type="button" class="nc-s2-sub-pill" data-tactic-preset="true" data-run-preset="${esc(signature)}"${presetAlreadyApplied ? ' disabled' : ''}>種族プリセットを適用（${esc(abilityName(signature))}）</button>
    </div>
    <div class="nc-s2-footer-actions">
      <div class="nc-s2-btn-wrap">
        <button type="button" class="nc-s2-btn-secondary" data-tactic-add="true"${atMaxRows ? ' disabled aria-description="最大4行まで設定できます"' : ''}>${s2Icon('plus')}<span>条件を追加</span></button>
        ${atMaxRows ? '<small class="nc-s2-btn-reason">最大4行まで設定できます</small>' : ''}
      </div>
      ${button('tactics-save', '作戦を保存', { kind: 'SET_UNDEAD_TACTICS', individualId, rows: draftRows }, hasUnsavedDraft ? undefined : '保存済みです。')}
    </div>
  </section>`;
}

export function canOpenTactics(save: NecromanceSave) {
  return hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) && (atDepartureHub(save) || atOpeningRefuge(save));
}

function facilityNavigation(category: Facility, atHub: boolean, stage2Skills = false) {
  if (category === 'directory') return '';
  const nearby = stage2Skills ? '' : category === 'training' ? facilityButton('loadout', '技の装着') :
    category === 'loadout' ? facilityButton('training', '技の習得') : '';
  const back = atHub
    ? '<button type="button" data-tab="home">拠点へ戻る</button>'
    : '<button type="button" data-tab="explore">探索へ戻る</button>';
  return `<div class="nc-facility-nav" role="group" aria-label="施設内の移動">${back}${nearby}</div>`;
}

function preparation(save: NecromanceSave, values: Selections, button: Button, category: Facility, highlightedSlot?: NecromanceEquipmentSlot, upgradeReport?: GearUpgradeReport) {
  const training = save.progression.training!;
  if (category === 'jobs' && save.progression.jobs) {
    const tier3Preview = save.progression.jobs.gate === 2
      && isDefinitionAreaEnabledForVersion('NAMELESS_GRAVE_HILL_AREA_04', save.rules.rulesetVersion)
      && hasReturnedAfterClearingDefinitionArea(save, 'NAMELESS_GRAVE_HILL_AREA_04');
    return jobProgressionView(save.progression.jobs, atDepartureHub(save), { tier3Preview, save });
  }
  if (category === 'directory') {
    return facilityGrid(save);
  }
  if (category === 'shop') {
    return shopPreparation(save, values, button);
  }
  if (category === 'equipment' || category === 'forge') {
    return gearPreparation(save, values, button, highlightedSlot, upgradeReport);
  }
  if (category === 'growth') return growthPreparation(save);
  if (category === 'link') return linkPreparation(save, values, button);
  if (category === 'supply') {
    if (!save.world) {
      return panel('<h2>補給</h2><p>世界時計に切り替えると補給隊と薬売り場を利用できます。</p>');
    }
    const view = projectNecromanceWorld(save);
    const contact = view.contact;
    const shop = contact?.shop;
    const shopHtml = shop
      ? `<section class="no-panel nc-supply-shop" aria-label="薬売り場">
          <h2>薬売り場</h2>
          <dl class="nc-supply-facts">
            <div><dt>所持金</dt><dd>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</dd></div>
            <div><dt>携行薬</dt><dd>${contact.medicine}個</dd></div>
            <div><dt>在庫</dt><dd>${shop.stock}個</dd></div>
            <div><dt>価格</dt><dd>${shop.price} Col / 1個</dd></div>
          </dl>
          <p>携行薬は探索中、戦闘の合間に主人公のHPを手当てする道具です。</p>
          ${button('supply-buy-medicine', `携行薬を1個買う（${shop.price} Col）`, { kind: 'WORLD_BUY_MEDICINE' })}
        </section>`
      : `<section class="no-panel nc-supply-shop" aria-label="薬売り場">
          <h2>薬売り場</h2>
          <p>${contact ? '補給隊の報告を確認すると、拠点の薬売り場で携行薬を購入できます。' : 'この保存では補給隊の取引が未解放です。'}</p>
          ${contact ? `<p>現在の携行薬：${contact.medicine}個</p>` : ''}
        </section>`;
    const reportHtml = `<section class="no-panel nc-supply-report-entry" aria-label="補給隊の報告">
        <h2>補給隊の報告</h2>
        <p>${view.reportAvailable ? '補給隊から新しい報告が届いています。' : '報告の確認や回収場の様子は別画面で確認できます。'}</p>
        <button type="button" class="nc-world-entry" data-open-world-report="supply" aria-haspopup="dialog">
          補給隊の報告を開く${view.reportAvailable ? '<small data-supply-notice>新着報告あり</small>' : ''}
        </button>
      </section>`;
    return shopHtml + reportHtml;
  }
  if (category === 'world') {
    if (!save.world) return panel('<h2>世界時計への切り替え</h2><p>縁辺の拠点で切り替えると、この時点から補給隊が動き始めます。切り替え前の保存を保管します。</p>') +
      controls(button('upgrade-world', '世界時計へ切り替える', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION }));
    const view = projectNecromanceWorld(save), paused = save.world.manualPause;
    const worldHeadline = view.reportAvailable ? '補給隊の報告が届いています。'
      : view.report ? '補給隊は帰還し、報告を確認済みです。'
      : view.contact ? '補給隊が回収の仕事を進めています。'
      : '補給隊との取引はまだ開いていません。';
    return panel('<h2>補給隊と世界時間</h2><p data-world-headline>' + esc(worldHeadline) + '</p>' +
      (view.b0Stock === null ? '' : detail('拠点の回収物在庫', String(view.b0Stock))) +
      (view.contact ? detail('携行薬', view.contact.medicine + '個') : '') +
      '<details><summary>時間の詳細</summary>' + detail('現在', view.tick + ' tick' + (paused ? ' / 停止中' : '')) + '</details>' +
      worldEntry(save, 'prep')) +
      controls(button('world-pause', paused ? '世界時間を再開' : '世界時間を停止', { kind: 'WORLD_SET_PAUSE', paused: !paused }),
        button('world-wait', '補給隊の仕事が進むまで待つ', { kind: 'WORLD_WAIT', ticks: worldWaitTicks })) +
      (!view.contact && save.expedition.siteId === 'B0' ? controls(button('upgrade-world', '補給隊の取引に対応する', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION })) : '');
  }
  if (category === 'recovery') {
    const heroId = save.identity.protagonistId;
    const heroMax = actorStats(save, heroId);
    const heroRes = save.inventory.resourcesByOwner[heroId];
    const heroNeeds = heroRes.hp < heroMax.maxHp || heroRes.sp < heroMax.maxSp;
    const partyCards: string[] = [
      `<article class="nc-recovery-card" data-recovery-actor="hero" data-recovery-state="${heroNeeds ? 'injured' : 'full'}">
        <div class="nc-recovery-card-head">
          <strong>${esc(save.identity.name)}</strong>
          <span class="nc-recovery-badge ${heroNeeds ? 'is-injured' : 'is-full'}">${heroNeeds ? '要回復' : '満タン'}</span>
        </div>
        <p class="nc-recovery-meta">主人公 · 勇者 Lv.${save.progression.hero.level}</p>
        <p class="nc-recovery-vitals">HP ${heroRes.hp} / ${heroMax.maxHp} · SP ${heroRes.sp} / ${heroMax.maxSp}</p>
      </article>`,
    ];
    for (const id of save.ownership.ownedIds) {
      const unit = save.actors.undeadById[id];
      const st = actorStats(save, id);
      const res = save.inventory.resourcesByOwner[id];
      const isDispersed = unit.dispersedExpeditionId !== null;
      const needs = !isDispersed && (res.hp < st.maxHp || res.sp < st.maxSp);
      const badgeClass = isDispersed ? 'is-dispersed' : needs ? 'is-injured' : 'is-full';
      const badgeText = isDispersed ? '離散中' : needs ? '要回復' : '満タン';
      const roleText = save.ownership.deployedIds.includes(id) ? '出撃中' : '待機中';
      partyCards.push(`<article class="nc-recovery-card" data-recovery-actor="${esc(id)}" data-recovery-state="${isDispersed ? 'dispersed' : needs ? 'injured' : 'full'}">
        <div class="nc-recovery-card-head">
          <strong>${esc(unit.name)}</strong>
          <span class="nc-recovery-badge ${badgeClass}">${badgeText}</span>
        </div>
        <p class="nc-recovery-meta">${roleText} · Lv.${unit.growth.level}</p>
        <p class="nc-recovery-vitals">${isDispersed ? '安全点で再構成が必要です' : `HP ${res.hp} / ${st.maxHp} · SP ${res.sp} / ${st.maxSp}`}</p>
      </article>`);
    }
    const dispersed = save.ownership.ownedIds.filter(id => save.actors.undeadById[id].dispersedExpeditionId !== null);
    return panel('<h2>パーティの状態</h2><div class="nc-recovery-cards" aria-label="各キャラクターの回復状態">' +
      partyCards.join('') + '</div><p>下の固定ボタンで主人公と離散していない死霊のHP・SPをまとめて全回復できます。</p>' +
      detail('条件', noFee)) +
      (dispersed.length ? panel('<h2>離散した死霊の再構成</h2><p>安全点で同じ核・個体から再構成します。同じ遠征への再投入はできません。</p>' +
        dispersed.map(id => '<p>' + esc(save.actors.undeadById[id].name) + '</p>' + button('recovery-reconstruct-' + id, 'この個体を再構成する', { kind: 'RECONSTRUCT', individualId: id })).join('')) : '');
  }
  if (category === 'weapon') {
    const depth = save.inventory.weapon.depth;
    const depths = [...new Set([depth, Math.min(depth + 1, 100), Math.min(depth + 2, 100)])].map(value => [String(value), '深度 ' + value + ' の基準'] as const);
    const compared = Number(selected(depths, values.weaponDepth));
    const heroLevel = save.progression.hero.level;
    return heroPortraitPanel(save) + controls(choice('weaponDepth', '比較する武器深度', depths, String(compared))) +
      panel('<h2>武器の基準と勇者の攻撃</h2>' +
        detail('現在　深度 ' + depth, '武器基準 ' + CardinalFloorScaler.getWeaponBaseAtk(depth) + ' / 本人攻撃 ' + NecromanceRules.heroStats(heroLevel, depth).atk) +
        detail('比較　深度 ' + compared, '武器基準 ' + CardinalFloorScaler.getWeaponBaseAtk(compared) + ' / 本人攻撃 ' + NecromanceRules.heroStats(heroLevel, compared).atk) +
        '<p>深度別に武器の基準値と本人の攻撃を比べられます。</p>');
  }
  const stage2Skills = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  if (stage2Skills && (category === 'training' || category === 'loadout')) {
    const heroId = save.identity.protagonistId;
    const heroMax = actorStats(save, heroId);
    const heroRes = save.inventory.resourcesByOwner[heroId];
    const heroLevel = save.progression.hero.level;
    const levelCap = necromanceEffectiveLevelCap(save);
    const equipActive = hasEquipmentStats(save);
    const slotLimit = necromanceSkillSlotLimit(heroLevel);
    const equipped = equippedHeroAbilities(training.loadout);
    const learnedAll = learnedHeroAbilities(save);
    const equippableLearned = learnedAll.filter(id => !necromanceSkillRefreshRules.alwaysAvailable.includes(id));
    const emptySlots = Math.max(0, slotLimit - equipped.length);
    const nextSkills = necromanceNextSkillUnlocks(heroLevel, save.rules.rulesetVersion);
    const nextSlot = necromanceNextSkillSlotUnlock(heroLevel);
    const atHub = atDepartureHub(save);

    const describeSkill = (id: string) => {
      const a = NecromanceRules.ability(id);
      const tier = necromancePotencyTierLabel(a.effect, a.potencyBps, save.rules.rulesetVersion);
      const basis = necromanceSkillBasisLabel(a, equipActive, save.rules.rulesetVersion);
      const speed = necromanceSpeedLabel(a.nextWait);
      return {
        id,
        source: a.source,
        sourceLabel: sourceNames[a.source] ?? '技',
        name: abilityName(id),
        tier,
        basis,
        speed,
        sp: a.spCost,
        desc: abilityDescription(id, save.rules.rulesetVersion),
      };
    };

    const slotOptions: Option[] = Array.from({ length: slotLimit }, (_, index) => ['slot' + (index + 1), '枠 ' + (index + 1)] as const);
    // 初回二択は空き枠に追加する。通常一覧では明示された差し替え先を使う。
    const firstChoiceSlot = heroLevel === 2 && emptySlots > 0
      && ['NRA_HERO_BREAK', 'NRA_DOMINION'].every(id => equippableLearned.includes(id) && !equipped.includes(id))
      ? slotOptions[equipped.length][0] : undefined;
    const slot = selected(slotOptions, values.slot ?? firstChoiceSlot);
    const slotIndex = Math.max(0, Number(slot.replace('slot', '')) - 1);
    const slotNum = slotIndex + 1;
    const current = equipped[slotIndex] ?? '';
    const validCandidates = ['', ...equippableLearned];
    const key = 'loadout-' + slot;
    const rawCandidate = values[key];
    const defaultCandidate = equippableLearned.find(id => !equipped.includes(id)) ?? current;
    const candidate = rawCandidate !== undefined && validCandidates.includes(rawCandidate)
      ? rawCandidate
      : defaultCandidate;

    const slotsDraft: (string | null)[] = Array.from({ length: slotLimit }, (_, index) => equipped[index] ?? null);
    slotsDraft[slotIndex] = candidate || null;
    const nextLoadout: Loadout = { skills: slotsDraft.filter((id): id is string => Boolean(id)) };
    const nextOp: Operation = { kind: 'PREPARE_TACTICS', loadout: nextLoadout, policies: {} };
    const duplicateInOtherSlot = Boolean(candidate) && equipped.some((id, idx) => idx !== slotIndex && id === candidate);
    const changeReason = candidate === current
      ? '変更する技を選ぶと確定できます。'
      : duplicateInOtherSlot
        ? '別の枠に装着されています。'
        : unavailable(save, nextOp);

    const renderSlotCards = (showLocked: boolean) => {
      const count = showLocked ? 4 : slotLimit;
      return Array.from({ length: count }, (_, idx) => {
        const n = idx + 1;
        const unlocked = n <= slotLimit;
        if (!unlocked) {
          const unlockLv = n === 3 ? 3 : 6;
          return `<div class="nc-s2-card nc-s2-skill-slot is-locked" data-skill-slot="${n}" data-skill-slot-locked="true" aria-label="枠${n} Lv.${unlockLv}で解禁">
            <span class="nc-s2-skill-slot-label">枠 ${n}</span>
            <span class="nc-s2-skill-slot-icon">${s2Icon('lock')}</span>
            <strong class="nc-s2-skill-slot-name">未解禁</strong>
            <span class="nc-s2-skill-slot-sp">Lv.${unlockLv}で解禁</span>
          </div>`;
        }
        const id = equipped[idx];
        const isSelected = idx === slotIndex;
        if (!id) {
          return `<button type="button" class="nc-s2-card nc-s2-skill-slot is-empty${isSelected ? ' is-selected' : ''}" data-skill-slot="${n}" data-skill-slot-empty="true" data-skill-pick-slot="${n}" aria-pressed="${isSelected}">
            <span class="nc-s2-skill-slot-label">枠 ${n}</span>
            <span class="nc-s2-skill-slot-icon">${s2Icon('plus')}</span>
            <strong class="nc-s2-skill-slot-name">空き枠</strong>
            <span class="nc-s2-skill-slot-sp">未装着</span>
          </button>`;
        }
        const d = describeSkill(id);
        return `<button type="button" class="nc-s2-card nc-s2-skill-slot${isSelected ? ' is-selected' : ''}" data-skill-slot="${n}" data-skill-pick-slot="${n}" aria-pressed="${isSelected}">
          <span class="nc-s2-skill-slot-label">枠 ${n}</span>
          <span class="nc-s2-skill-slot-icon">${s2SkillIcon(id)}</span>
          <strong class="nc-s2-skill-slot-name">${esc(d.name)}</strong>
          <span class="nc-s2-skill-slot-sp">消費SP ${d.sp}</span>
        </button>`;
      }).join('');
    };

    // Peripheral 15: Skill Swap Confirmation
    if (values.skillView === 'confirm') {
      const beforeDesc = current ? describeSkill(current) : null;
      const afterDesc = candidate ? describeSkill(candidate) : null;
      const affectedTacticRows = current
        ? save.ownership.ownedIds.reduce((sum, actorId) => {
          const rows = save.actors.undeadById[actorId].tactics ?? [];
          return sum + rows.filter(r => r.abilityId === current).length;
        }, 0)
        : 0;
      const usableCountText = !afterDesc
        ? '—'
        : afterDesc.sp <= 0
          ? '消費なし'
          : `${Math.floor(heroRes.sp / afterDesc.sp)}回`;
      const confirmLabel = !candidate
        ? `枠${slotNum}を外す`
        : current
          ? `枠${slotNum}を差し替える`
          : `枠${slotNum}に装備する`;
      return `<section class="nc-s2-screen" data-s2-screen="skill-confirm" aria-label="スキル差し替え確認">
        ${s2Header({
          eyebrow: '拠点 · スキル管理',
          title: '差し替え確認',
          backAttrs: 'data-skill-view="list"',
          backLabel: 'スキル一覧に戻る',
          metaHtml: `<span>${esc(save.identity.name)}</span><strong>${esc(s2LevelText(heroLevel, levelCap))}</strong>`,
        })}
        ${s2SectionHead('装備中のスキル', `現在のSP ${heroRes.sp} / ${heroMax.maxSp}`)}
        <div class="nc-s2-skill-slots" role="group" aria-label="現在の装着枠">${renderSlotCards(false)}</div>
        ${s2SectionHead('変更内容', `変更先 枠${slotNum}`)}
        <article class="nc-s2-card nc-s2-skill-diff-card" data-skill-confirm-diff>
          <div class="nc-s2-skill-diff-pair">
            <span style="display:inline-flex;align-items:center;gap:6px">${beforeDesc ? s2SkillIcon(beforeDesc.id) : s2Icon('plus')}<span>${esc(beforeDesc?.name ?? '空き枠')}</span></span>
            <span class="nc-s2-skill-diff-arrow">→</span>
            <span style="display:inline-flex;align-items:center;gap:6px;color:var(--s2-gold-bright)">${afterDesc ? s2SkillIcon(afterDesc.id) : s2Icon('plus')}<span>${esc(afterDesc?.name ?? '空き枠')}</span></span>
          </div>
          <p class="nc-s2-skill-effect-desc">${esc(afterDesc ? afterDesc.desc : `枠${slotNum}の装着を外して空き枠にします。`)}</p>
          ${afterDesc ? `<p class="nc-s2-empty-note">${esc(afterDesc.tier)} · ${esc(afterDesc.basis)} · 速さ：${esc(afterDesc.speed)}</p>` : ''}
          <div class="nc-s2-skill-diff-metrics">
            <div class="nc-s2-skill-diff-row">
              <span>消費SP</span>
              <b>${beforeDesc ? beforeDesc.sp : '—'} → ${afterDesc ? afterDesc.sp : '—'}</b>
            </div>
            <div class="nc-s2-skill-diff-row">
              <span>現在のSPで使える回数</span>
              <strong>${esc(usableCountText)}</strong>
            </div>
          </div>
        </article>
        <article class="nc-s2-card nc-s2-skill-impact${affectedTacticRows > 0 ? ' is-warning' : ''}" data-skill-tactics-impact="${affectedTacticRows}">
          <strong>◆ 作戦への影響</strong>
          ${affectedTacticRows > 0
            ? `<p>「${esc(beforeDesc?.name ?? '')}」を使う作戦ルールが ${affectedTacticRows} 件あります。差し替え後に作戦を見直してください。</p>`
            : '<p>死霊の作戦ルールへの影響はありません。</p>'}
        </article>
        <div class="nc-s2-footer-actions">
          <button type="button" class="nc-s2-btn-secondary" data-skill-view="list">キャンセル</button>
          ${button('equip-slot', confirmLabel, nextOp, changeReason)}
        </div>
      </section>`;
    }

    // Screen 10: Skills Management
    const alwaysSkillsHtml = necromanceSkillRefreshRules.alwaysAvailable.map(id => {
      const d = describeSkill(id);
      return `<div class="nc-s2-always-skill" data-learned-skill="${esc(id)}">
        <span><strong>${esc(d.name)}</strong> <small>常時使用（枠外） · ${esc(d.tier)} · ${esc(d.basis)} · 速さ：${esc(d.speed)}</small></span>
        <span class="nc-s2-tactic-sp">0 SP</span>
      </div>`;
    }).join('');

    const candidateRowsHtml = [
      ...equippableLearned.map(id => {
        const d = describeSkill(id);
        const isSelected = candidate === id;
        const equippedIdx = equipped.indexOf(id);
        const inThisSlot = equippedIdx === slotIndex;
        const inOtherSlot = equippedIdx >= 0 && equippedIdx !== slotIndex;
        return `<button type="button"
          class="nc-s2-card nc-s2-skill-row${isSelected ? ' is-selected' : ''}"
          data-skill-pick-candidate="${esc(id)}"
          data-learned-skill="${esc(id)}"
          aria-pressed="${isSelected}">
          <span class="nc-s2-skill-row-icon">${s2SkillIcon(id)}</span>
          <span class="nc-s2-skill-row-main">
            <span class="nc-s2-skill-row-meta">${esc(d.sourceLabel)} · ${esc(d.tier)} · ${esc(d.basis)}</span>
            <span class="nc-s2-skill-row-name">
              <strong>${esc(d.name)}</strong>
              ${inThisSlot ? '<span class="nc-s2-pill-badge is-gold">現在装着中</span>' : ''}
              ${inOtherSlot ? `<span class="nc-s2-pill-badge">枠${equippedIdx + 1}に装着中</span>` : ''}
            </span>
          </span>
          <span class="nc-s2-skill-row-right">
            <b>消費SP ${d.sp}</b>
            <small>速さ：${esc(d.speed)}</small>
          </span>
        </button>`;
      }),
      ...(current ? [`<button type="button"
        class="nc-s2-card nc-s2-skill-row${candidate === '' ? ' is-selected' : ''}"
        data-skill-pick-candidate=""
        aria-pressed="${candidate === ''}">
        <span class="nc-s2-skill-row-icon">${s2Icon('back')}</span>
        <span class="nc-s2-skill-row-main">
          <span class="nc-s2-skill-row-meta">装着解除</span>
          <span class="nc-s2-skill-row-name"><strong>枠${slotNum}を空にする</strong></span>
        </span>
        <span class="nc-s2-skill-row-right"><small>空き枠</small></span>
      </button>`] : []),
    ].join('');

    const currentDesc = current ? describeSkill(current) : null;
    const candidateDesc = candidate ? describeSkill(candidate) : null;
    const openConfirmLabel = !candidate
      ? `枠${slotNum}を外す`
      : `枠${slotNum}に装備する`;
    const previewHtml = (nextSkills
      ? `<p data-next-skill-level="${nextSkills.level}">次は Lv.${nextSkills.level} で ${esc(nextSkills.abilityIds.map(abilityName).join('・'))} を覚える</p>`
      : '<p data-next-skill-level="complete">覚えられる技はすべて習得済みです。</p>') +
      (nextSlot ? `<p data-next-slot-level="${nextSlot.minLevel}">Lv.${nextSlot.minLevel} で枠が増える（${nextSlot.slots}枠）</p>` : '') +
      (heroLevel >= levelCap ? `<p data-level-cap-reached="${levelCap}">レベル上限（Lv.${levelCap}）に到達しています。</p>` : '');

    return `<section class="nc-s2-screen" data-s2-screen="skills" aria-label="スキル管理">
      ${s2Header({
        eyebrow: '拠点 · スキル管理',
        title: 'スキル',
        backAttrs: `data-tab="${atHub ? 'home' : 'explore'}"`,
        backLabel: atHub ? '拠点に戻る' : '探索に戻る',
        metaHtml: `<span>${esc(save.identity.name)}</span><strong>${esc(s2LevelText(heroLevel, levelCap))}</strong>`,
      })}
      ${s2SectionHead('装備中', `装着 ${equipped.length} / ${slotLimit}枠`)}
      ${emptySlots > 0 ? `<p class="nc-skill-empty-notice" data-empty-slots="${emptySlots}">空き枠が ${emptySlots} つあります。</p>` : ''}
      <div class="nc-s2-skill-slots" role="group" aria-label="現在の装着枠">${renderSlotCards(true)}</div>
      ${alwaysSkillsHtml}
      ${firstChoiceSlot ? `<section class="nc-s2-card nc-skill-first-choice" data-skill-first-choice data-skill-target-slot="${firstChoiceSlot}" aria-label="最初の技の選択">
        <h3>最初の選択：空き枠にどちらを入れますか</h3>
        <p>費用はかかりません。装着済みの技はそのまま残ります。あとから付け替えもできます。</p>
        <div class="nc-skill-first-choice-grid">
          <button type="button" class="nc-s2-card nc-skill-choice-card" data-skill-pick-candidate="NRA_HERO_BREAK" aria-pressed="${slot === firstChoiceSlot && candidate === 'NRA_HERO_BREAK'}">
            <strong>攻撃寄り：${esc(abilityName('NRA_HERO_BREAK'))}</strong>
            <small>勇者本人で押し切る選択。本人の攻撃で敵一体を攻めます。死霊がいなくても使えます。</small>
          </button>
          <button type="button" class="nc-s2-card nc-skill-choice-card" data-skill-pick-candidate="NRA_DOMINION" aria-pressed="${slot === firstChoiceSlot && candidate === 'NRA_DOMINION'}">
            <strong>支援寄り：${esc(abilityName('NRA_DOMINION'))}</strong>
            <small>死霊術で味方を活かす選択。出撃中の死霊一体の働きを支えます。死霊を配備しているときに活きます。</small>
          </button>
        </div>
        <p class="nc-s2-empty-note">選んだら下の「枠${equipped.length + 1}に装備する」で確認へ進みます。</p>
      </section>` : ''}
      ${s2SectionHead('付け替え候補', `変更先 枠${slotNum}`)}
      <div class="nc-s2-skill-candidates" data-skill-target-slot="${slot}" role="radiogroup" aria-label="覚えた技の一覧">${candidateRowsHtml}</div>
      <article class="nc-s2-card nc-s2-skill-effect-card" data-skill-effect-preview>
        <div class="nc-s2-skill-effect-head">
          <div>
            <small class="nc-s2-eyebrow">変更後の効果</small>
            <strong style="display:block">${esc(candidateDesc?.name ?? '空き枠にする')}</strong>
          </div>
          ${candidateDesc ? `<span class="nc-s2-pill-badge">${esc(candidateDesc.sourceLabel)}</span>` : ''}
        </div>
        <p class="nc-s2-skill-effect-desc">${esc(candidateDesc ? candidateDesc.desc : `枠${slotNum}から「${currentDesc?.name ?? ''}」を外します。`)}</p>
        ${candidateDesc ? `<p class="nc-s2-empty-note">${esc(candidateDesc.tier)} · ${esc(candidateDesc.basis)} · 速さ：${esc(candidateDesc.speed)} · 消費SP ${candidateDesc.sp}</p>` : ''}
        <div class="nc-s2-skill-effect-arrow">
          <span>${esc(currentDesc?.name ?? '空き枠')}</span>
          <span>→</span>
          <strong>${esc(candidateDesc?.name ?? '空き枠')}</strong>
        </div>
      </article>
      <article class="nc-s2-card nc-s2-skill-upcoming" aria-label="次の習得と枠の予告">
        <small class="nc-s2-eyebrow">次の習得予告</small>
        ${previewHtml}
      </article>
      <div class="nc-s2-footer-actions">
        <button type="button" class="nc-s2-btn-secondary" data-tab="${atHub ? 'home' : 'explore'}">キャンセル</button>
        <div class="nc-s2-btn-wrap">
          <button type="button" class="nc-s2-btn-primary" data-skill-open-confirm="true"${changeReason ? ` disabled aria-description="${esc(changeReason)}"` : ''}>${esc(openConfirmLabel)}</button>
          ${changeReason ? `<small class="nc-s2-btn-reason">${esc(changeReason)}</small>` : ''}
        </div>
      </div>
    </section>`;
  }
  const legacyLoadout: LegacyLoadout = isFreeSlotLoadout(training.loadout)
    ? { hero: [], necromancy: null, free: null }
    : training.loadout;
  if (category === 'loadout') {
    const slots = [['hero1', '勇者枠 1'], ['hero2', '勇者枠 2'], ['necromancy', '死霊術枠'], ['free', '自由枠']] as const;
    const slot = selected(slots, values.slot);
    const currentSlots = { hero1: legacyLoadout.hero[0], hero2: legacyLoadout.hero[1],
      necromancy: legacyLoadout.necromancy, free: legacyLoadout.free };
    const current = currentSlots[slot as keyof typeof currentSlots];
    const catalog = [...new Set(['NRA_BIND', ...Object.values(necromanceLessons).flat()])];
    const options: Option[] = [['', '空にする'], ...catalog.filter(id => {
      const a = NecromanceRules.ability(id);
      return slot === 'free' || a.source === (slot === 'necromancy' ? 'NECROMANCY' : 'HERO');
    }).map(id => [id, abilityName(id)] as const)];
    const key = 'loadout-' + slot;
    const candidate = selected(options, values[key] ?? current ?? '');
    const next = { ...currentSlots, [slot]: candidate || null };
    const loadout: Loadout = { hero: [next.hero1, next.hero2].filter((id): id is string => Boolean(id)),
      necromancy: next.necromancy, free: next.free };
    const change = candidate === (current ?? '') ? '比較する技を選ぶと確定できます。' :
      slot === 'hero2' && !currentSlots.hero1 ? '先に勇者枠 1 に装着してください。' :
      candidate && !learnedHeroAbilities(save).includes(candidate) ? '未習得。技と訓練で学べます。' :
      candidate && NecromanceRules.ability(candidate).requiredCore && NecromanceRules.ability(candidate).requiredCore !== save.progression.core ?
        '中核が異なります。編成で中核を変更してください。' : undefined;
    const describe = (id?: string | null) => {
      if (!id) return '空き';
      const a = NecromanceRules.calculateAbility(id, save.progression, save.inventory.weapon.depth);
      return abilityName(id) + ' / ' + sourceNames[a.source] + ' / ' + effectNames[a.effect] + '基礎 ' + a.rawPower + ' / ' + a.spCost + ' SP';
    };
    return controls(choice('slot', '技の装着枠', slots, slot), choice(key, '比較する技', options, candidate)) +
      panel('<h2>装着中と候補を比較</h2>' + detail('装着中', describe(current)) + detail('候補', describe(candidate)) +
        '<p>基礎値は実際の対象・効果で変動する前の値です。</p>') +
      '<div class="no-footer">' + detail('条件', noFee) + controls(
        button('equip-slot', '装着を確定', { kind: 'PREPARE_TACTICS', loadout, policies: {} }, change)) + '</div>';
  }
  if (category === 'training') {
    const lessonOptions = [['HERO', '勇者'], ['CORE', '死霊術の中核'], ['RESONANCE', '共鳴'], ['WEAPON', '武器']] as const;
    const lessonId = selected(lessonOptions, values.lesson) as keyof typeof necromanceLessons;
    const lessonAbilities = [...necromanceLessons[lessonId]];
    const lessonLabel = lessonOptions.find(([id]) => id === lessonId)![1];
    const learned = lessonAbilities.every(id => learnedHeroAbilities(save).includes(id));
    const isEquipped = lessonAbilities.every(id => legacyLoadout.hero.includes(id));
    const learning = button('train-hero', lessonLabel + 'の技を学ぶ', { kind: 'TRAIN', lessonId },
      learned ? '習得済みです。' : undefined);
    const equipping = lessonId === 'HERO' ? button('equip-hero', '習得した技を装着', { kind: 'PREPARE_TACTICS', policies: {}, loadout: { ...legacyLoadout, hero: lessonAbilities } },
      isEquipped ? '装着済みです。' : !learned ? '先に勇者の技を習得してください。' : undefined) : '';
    return controls(choice('lesson', '訓練の種類', lessonOptions, lessonId)) + panel('<h2>' + lessonLabel + 'の技</h2>' + detail('成長', '勇者 Lv.' + save.progression.hero.level + ' / 死霊術 Lv.' + save.progression.necromancy.level) +
      detail('習得対象', lessonAbilities.map(abilityName).join(' / ')) + detail('装着中', legacyLoadout.hero.map(abilityName).join(' / ') || '追加の勇者技なし') +
      detail('条件', noFee)) + '<div class="no-footer">' + controls(learning, equipping) + '</div>';
  }
  const current = save.progression.core, core = (values.core || current) as NecromanceCore;
  const incompatible = !stage2Skills && [legacyLoadout.necromancy, legacyLoadout.free].some(id => {
    const required = id && NecromanceRules.ability(id).requiredCore;
    return required && required !== core;
  });
  return panel('<h2>出撃する死霊</h2>' + detail('編成', save.ownership.deployedIds.length + ' / ' + necromanceDeploymentLimit(save)) +
    `<p>${esc(save.ownership.deployedIds.map(id => save.actors.undeadById[id].name).join(' / ') || '主人公のみ')}</p>`) +
    panel('<h2>死霊術の中核</h2>' + detail('現在', coreNames[current]) + detail('条件', noFee) +
      controls(choice('core', '変更する中核', Object.entries(coreNames), core),
        button('core', '中核を確定', { kind: 'PREPARE', deployedIds: save.ownership.deployedIds, core }, core === current ? '変更する中核を選んでください。' : incompatible ? '別の中核を要する技を装着枠から外してください。' : undefined))) +
    '<div class="no-footer">' + controls(nav('roster', '死霊を選ぶ')) + '</div>';
}

function questKindIconSvg(kind: OpeningRequestView['kind']): string {
  if (kind === 'ELITE_HUNT') {
    // Horned beast face with large sweeping horns and abyssal purple eyes (reserved color on eyes only).
    return '<svg class="nc-q-icon nc-q-icon-elite" data-quest-mark="elite" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="nc-q-mark-body" d="M0.9 1.0 C0.6 7.4 2.8 11.4 5.5 13.5 L6.4 18.0 L8.5 19.5 L9.5 23.0 L11.1 20.0 L12.9 20.0 L14.5 23.0 L15.5 19.5 L17.6 18.0 L18.5 13.5 C21.2 11.4 23.4 7.4 23.1 1.0 C20.4 4.9 17.9 6.8 15.2 7.2 L13.8 5.4 L10.2 5.4 L8.8 7.2 C6.1 6.8 3.6 4.9 0.9 1.0 Z"/>' +
      '<polygon class="nc-q-elite-eye" points="6.6,11.2 10.9,13.0 7.7,14.8"/>' +
      '<polygon class="nc-q-elite-eye" points="17.4,11.2 13.1,13.0 16.3,14.8"/>' +
      '<path class="nc-q-mark-cut" d="M11.0 16.0 L12 14.5 L13.0 16.0 L12 17.2 Z"/>' +
    '</svg>';
  }
  if (kind === 'HUNT') {
    // Standard horned beast face (monochrome line/cutout, no purple).
    return '<svg class="nc-q-icon nc-q-icon-hunt" data-quest-mark="hunt" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="nc-q-mark-body" d="M2.2 2.8 C1.6 7.8 3.8 11.4 6.1 13.1 L6.9 17.5 L8.8 19.0 L9.7 22.6 L11.1 19.7 L12.9 19.7 L14.3 22.6 L15.2 19.0 L17.1 17.5 L17.9 13.1 C20.2 11.4 22.4 7.8 21.8 2.8 C19.8 5.8 17.5 7.3 15.2 7.5 L13.8 6.1 L10.2 6.1 L8.8 7.5 C6.5 7.3 4.2 5.8 2.2 2.8 Z"/>' +
      '<polygon class="nc-q-mark-cut" points="7.1,11.6 10.7,13.1 8.0,14.5"/>' +
      '<polygon class="nc-q-mark-cut" points="16.9,11.6 13.3,13.1 16.0,14.5"/>' +
      '<path class="nc-q-mark-cut" d="M11.1 15.8 L12 14.4 L12.9 15.8 L12 16.9 Z"/>' +
    '</svg>';
  }
  if (kind === 'SIDEPATH') {
    // Fractured stone archway line-art icon.
    return '<svg class="nc-q-icon" data-quest-mark="sidepath" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 20V7.5L8 4H16L20 7.5V20H15.5V11C15.5 9.1 13.9 7.8 12 7.8C10.1 7.8 8.5 9.1 8.5 11V20H4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M7.5 5.2L10 7.6L8.8 9.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
    '</svg>';
  }
  // RESCUE: iron shield / guard lantern line-art icon.
  return '<svg class="nc-q-icon" data-quest-mark="rescue" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M12 3L5 6V11.8C5 16.5 8.1 20.1 12 21.5C15.9 20.1 19 16.5 19 11.8V6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<path d="M12 8.2V14.8M8.8 11.5H15.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';
}

function questLockIconSvg(): string {
  return '<svg class="nc-q-icon nc-q-icon-lock" viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="5" y="11" width="14" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M8.5 11V8C8.5 6.1 10.1 4.5 12 4.5C13.9 4.5 15.5 6.1 15.5 8V11" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
    '<line x1="12" y1="14.5" x2="12" y2="17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';
}

function formatRewardFull(reward: OpeningRequestView['reward']): string {
  const parts: string[] = [];
  if (reward.xp !== null) {
    parts.push(reward.xpSource === 'BATTLE_VICTORY' ? `経験値 ${reward.xp}（初回勝利分）` : `経験値 ${reward.xp}`);
  } else {
    parts.push('経験値（戦闘の勝利分）');
  }
  if (reward.supply) {
    const itemName = reward.supply.item === 'MEDICINE' ? '携行薬' : '研究残滓';
    parts.push(`${itemName} × ${reward.supply.quantity}`);
  }
  return parts.join(' ／ ');
}

function questDestinationId(areaId: OpeningRequestView['areaId']): string {
  return areaId === 'COLLAPSED_ROAD' ? 'D1_ENTRY' : areaId;
}

function questChainStatusText(link: NonNullable<NonNullable<OpeningRequestView['chain']>['next']>): string {
  if (link.status === 'COMPLETED') return '完了';
  if (link.status === 'ACCEPTED') return '進めている';
  if (link.status === 'AVAILABLE') return '受けられる';
  return link.unlockConditionText ?? 'まだ受けられない';
}

const questStatusLabels = { LOCKED: '条件未達', AVAILABLE: '受注可能', ACCEPTED: '受注中', COMPLETED: '完了' } as const;

function questKindLabel(kind: OpeningRequestView['kind']) {
  return kind === 'SIDEPATH' ? '横道調査' : kind === 'RESCUE' ? '救援' : '強敵討伐';
}

function questAddress(request: OpeningRequestView) {
  const definition = getRegisteredRegionArea(request.areaId);
  return `${definition?.region.label ?? '陥没した王都'} · ${request.areaLabel}`;
}

function openingRequestRow(request: OpeningRequestView, selected: boolean): string {
  return `<button type="button" class="nc-s2-card nc-s4-quest-row" data-opening-request="${request.status}"
    data-request-id="${esc(request.id)}" data-quest-select="${esc(request.id)}" aria-pressed="${selected}" data-locked="${request.status === 'LOCKED'}">
    ${questKindIconSvg(request.kind)}
    <span><small>${esc(questAddress(request))}</small><strong>${esc(request.title)}</strong>
      <small>${questKindLabel(request.kind)} · ${stage4Level(request.recommendedLevel)}</small></span>
    <span class="nc-s4-area-state" data-cleared="${request.status === 'COMPLETED'}">${request.status === 'LOCKED' ? questLockIconSvg() : ''}${questStatusLabels[request.status]}</span>
  </button>`;
}

function openingRequestDetail(save: NecromanceSave, button: Button, request: OpeningRequestView, tabsHtml: string, allowLegacyCampaign = false): string {
  const available = request.status === 'AVAILABLE';
  const accepted = request.status === 'ACCEPTED';
  const completed = request.status === 'COMPLETED';
  const statusLabel = questStatusLabels[request.status];
  const enemyLine = request.enemy
    ? (() => {
      const attrs: string[] = [];
      if (request.enemy.speciesName !== request.enemy.label) attrs.push(request.enemy.speciesName);
      if (request.enemy.rank === 'ELITE') attrs.push('強敵');
      const suffix = attrs.length ? `（${attrs.join('・')}）` : '';
      return `<p class="nc-q-detail-enemy"><small>対象</small> ${esc(request.enemy.label)}${esc(suffix)}</p>`;
    })()
    : '';
  const atHub = atDepartureHub(save);
  const destId = questDestinationId(request.areaId);
  const canOpenMap = atHub && request.destinationAvailable &&
    explorationChoices(save, allowLegacyCampaign).some(choice => choice.id === destId && isDepartureDestination(choice));
  const destBlockedText = request.destinationUnlockText ?? `${request.areaLabel}への道が開くと行ける`;
  const destMapControl = available && atHub
    ? (canOpenMap
      ? `<button type="button" class="nc-q-map-btn" data-request-map="${esc(destId)}">行き先をマップで見る</button>`
      : `<p class="nc-q-map-blocked" data-request-map-blocked="${esc(request.id)}">${esc(destBlockedText)}</p>`)
    : '';
  let chainHtml = '';
  if (request.chain) {
    const lines: string[] = [];
    if (request.chain.previous?.status === 'COMPLETED') {
      lines.push(`<p class="nc-q-chain-line">前：<button type="button" class="nc-q-chain-link" data-quest-open="${esc(request.chain.previous.id)}">${esc(request.chain.previous.title)}</button>（完了）</p>`);
    }
    if (request.chain.next) {
      const next = request.chain.next;
      const nextNote = questChainStatusText(next);
      const nextOpenable = next.status === 'AVAILABLE' || next.status === 'ACCEPTED' || next.status === 'COMPLETED';
      lines.push(nextOpenable
        ? `<p class="nc-q-chain-line">次：<button type="button" class="nc-q-chain-link" data-quest-open="${esc(next.id)}">${esc(next.title)}</button>（${esc(nextNote)}）</p>`
        : `<p class="nc-q-chain-line">次：${esc(next.title)}（${esc(nextNote)}）</p>`);
    } else if (request.chain.isChainEnd) {
      lines.push('<p class="nc-q-chain-line nc-q-chain-end">この連なりの最後</p>');
    }
    if (lines.length) {
      chainHtml = `<div class="nc-q-chain" aria-label="依頼の連なり">${lines.join('')}</div>`;
    }
  }
  const primaryActionHtml = available
    ? `<div class="nc-q-detail-actions">${button('opening-request-accept-' + request.id, '受注する', { kind: 'OPENING_ACCEPT_REQUEST', requestId: request.id })}</div>`
    : accepted
      ? `<div class="nc-q-detail-actions">${atHub
        ? (canOpenMap
          ? `<button type="button" class="nc-q-primary-map" data-request-map="${esc(destId)}">行き先をマップで見る</button>`
          : `<p class="nc-q-map-blocked is-primary" data-request-map-blocked="${esc(request.id)}">${esc(destBlockedText)}</p>`)
        : '<button type="button" class="nc-q-primary-map" data-tab="explore">探索に戻る</button>'}</div>`
      : '';
  return `<section class="nc-s4 nc-opening-request" data-opening-request="${request.status}" data-request-id="${esc(request.id)}" aria-label="${esc(request.title)}">
    ${stage4Heading('依頼詳細', '拠点 · 依頼帳', 'data-quest-back')}
    ${tabsHtml}
    <div class="nc-s2-card nc-s4-summary">
      <small>${esc(questAddress(request))} · ${questKindLabel(request.kind)}</small>
      <div class="nc-s4-request-title">${questKindIconSvg(request.kind)}<h2 tabindex="-1">${esc(request.title)}</h2></div>
      <p>${statusLabel}${completed ? ' · 報酬受取済み' : ''} · ${stage4Level(request.recommendedLevel)}</p>
      <p class="nc-q-detail-story">${esc(completed ? request.completionText : request.brief)}</p>
      ${request.unlockConditionText ? `<p class="nc-s4-lock-line">${questLockIconSvg()}${esc(request.unlockConditionText)}</p>` : ''}
    </div>
    <h2>達成条件</h2>
    <div class="nc-s2-card nc-s4-summary">
      <p>${esc(request.objectiveText)}</p>
      <p>${esc(`${request.areaLabel}の${request.approachLabel}から「${request.tileLabel}」へ向かう。`)}</p>
      ${enemyLine}${chainHtml}
    </div>
    <h2>依頼報酬</h2>
    <div class="nc-s2-card nc-s4-summary"><p class="nc-q-num">${esc(formatRewardFull(request.reward))}</p></div>
    ${destMapControl}
    <div class="nc-s4-actions nc-s4-quest-actions"><button type="button" class="nc-s2-btn-secondary" data-quest-back>一覧へ戻る</button>${primaryActionHtml}</div>
  </section>`;
}

function quests(save: NecromanceSave, values: Selections, button: Button, results: NecromanceResults, story: ObservedStory, allowLegacyCampaign = false) {
  const categories = [['journal', '依頼帳'], ['story', '見聞きした物語'], ['results', '冒険の記録']] as const;
  const normalizedCategory = values.questCategory === 'goal' || values.questCategory === 'completed'
    ? 'journal'
    : values.questCategory;
  const category = selected(categories, normalizedCategory);
  const top = `<div class="nc-q-tabs" role="tablist" aria-label="依頼の切り替え">${categories.map(([id, label]) =>
    `<button type="button" role="tab" class="nc-q-tab" data-quest-category="${id}" aria-selected="${category === id}">${esc(label)}</button>`).join('')}</div>`;
  if (category === 'results') return results.journeys.length
    ? resultHistoryView(save, results, values.journeyResult, allowLegacyCampaign, top)
    : resultHistoryView(save, results, values.journeyResult, allowLegacyCampaign) + top;
  if (category === 'journal') {
    const allRequests = getNecromanceOpeningRequests(save);
    const selectedRequest = allRequests.find(request => request.id === values.selectedRequestId);
    if (selectedRequest && values.questDetail) {
      return openingRequestDetail(save, button, selectedRequest, top, allowLegacyCampaign);
    }
    const accepted = allRequests.filter(request => request.status === 'ACCEPTED');
    const available = allRequests.filter(request => request.status === 'AVAILABLE');
    const locked = allRequests.filter(request => request.status === 'LOCKED');
    const completed = allRequests.filter(request => request.status === 'COMPLETED');

    const emptyNotice = available.length === 0
      ? (() => {
        const firstLocked = locked[0];
        let guidance: string;
        if (firstLocked?.id === 'NBQ_CANAL_RESCUE_1') {
          guidance = '今受けられる依頼はない。崩落街道へ出て拠点へ帰ると「水路の救援」が受けられるようになる。';
        } else if (firstLocked?.unlockConditionText) {
          guidance = `今受けられる依頼はない。${firstLocked.unlockConditionText.replace(/と受けられる$/, '')}と「${firstLocked.title}」が受けられるようになる。`;
        } else if (completed.length > 0) {
          guidance = '今受けられる依頼はない。記録された依頼はすべて終えた。';
        } else {
          guidance = '今受けられる依頼はない。探索を進めて拠点へ帰ると依頼が届く。';
        }
        return `<section class="no-panel nc-q-empty" data-quest-empty="true"><p>${esc(guidance)}</p></section>`;
      })()
      : '';

    const visibleRequests = [...accepted, ...available, ...locked, ...completed];
    const current = selectedRequest ?? visibleRequests[0];
    return `<section class="nc-s4" data-quest-list-screen>
      ${stage4Heading('依頼', '拠点 · 依頼帳', 'data-tab="home"')}
      ${top}
      <h2>依頼一覧 <small>受注中 ${accepted.length}件</small></h2>
      ${emptyNotice}
      <div class="nc-s4-list" data-stage4-list aria-label="依頼一覧">${visibleRequests.map(request => openingRequestRow(request, current?.id === request.id)).join('')}</div>
      ${current ? `<section class="nc-s2-card nc-s4-summary" aria-label="依頼内容">
        <small>${questStatusLabels[current.status]} · ${questKindLabel(current.kind)}</small>
        <h2>${esc(current.title)}</h2><p>${esc(current.status === 'COMPLETED' ? current.completionText : current.brief)}</p>
        <p>${esc(current.unlockConditionText ?? current.objectiveText)}</p>
        <p>${current.status === 'COMPLETED' ? '報酬受取済み · ' : '報酬 · '}${esc(formatRewardFull(current.reward))}</p>
      </section>
      <div class="nc-s4-actions"><button type="button" class="nc-s2-btn-primary" data-quest-open="${esc(current.id)}">依頼詳細へ</button></div>` : ''}
    </section>`;
  }
  const options = story.entries.map(e => [e.entryId, e.title] as const).reverse();
  const id = selected(options, values.story), observed = story.entries.find(e => e.entryId === id);
  return top + (!observed ? panel('<p>見聞きした物語がここに記録されます。</p>') :
    controls(choice('story', '見聞きした物語', options, id)) +
    panel(`<h2>${esc(observed.title)}</h2>` + detail('記録', observed.read ? '確認済み' : '未読の台詞あり') +
      `<p>${esc(observed.objective)}</p>` + storyTranscript(observed)) + '<div class="no-footer">' + controls(
      button('open-story', observed.read ? '会話を最初から見る' : observed.pages.some(line => line.seen) ? '続きから読む' : '記録を読む',
        { kind: 'STORY_OPEN', entryId: id, pageIndex: observed.read ? 0 : null }),
      button('skip-story', '既読にする', { kind: 'STORY_SKIP', entryId: id }, observed.read ? '確認済みです。' : undefined)) + '</div>');
}

function localStory(story: ObservedStory, siteId: string, button: Button) {
  const selected = story.entries.find(e => e.entryId === story.cursor?.entryId) ??
    story.entries.filter(e => e.siteId === siteId && !e.read).at(-1);
  if (!story.entries.length) return '';
  const entry = selected?.siteId === siteId ? selected : undefined;
  const open = entry ?
    button('local-story', entry.pages.some(line => line.seen) ? '会話の続きを聞く' : siteId === 'B0' && entry.sceneId === 'NBO_TEXT_BEGIN' ? '序章を読む' : '会話を聞く',
      { kind: 'STORY_OPEN', entryId: entry.entryId, pageIndex: null }) : '';
  return `<section class="nc-story-notice" aria-label="物語">
    ${entry ? `<strong>${esc(entry.title)}</strong>` : ''}<div>
    ${open}<button type="button" data-story-journal>物語の記録</button></div></section>`;
}

function quickRosterDock(save: NecromanceSave, selectedSlot?: string): string {
  const deployed = save.ownership.deployedIds;
  const heroLevel = save.progression.hero.level;
  const heroSlot = `<div class="nb-quick-slot nb-quick-hero" aria-label="主人公: ${esc(save.identity.name)}">
    <span class="nb-quick-role">主</span>
    <span class="nb-quick-name">${esc(save.identity.name)}</span>
    <span class="nb-quick-sub">Lv.${heroLevel}</span>
  </div>`;

  const slots = Array.from({length: necromanceDeploymentLimit(save)}, (_, slotIdx) => {
    const slotNum = slotIdx + 1;
    const actorId = deployed[slotIdx];
    const isSelected = selectedSlot === String(slotNum);
    if (actorId && save.actors.undeadById[actorId]) {
      const actor = save.actors.undeadById[actorId];
      return `<button type="button" class="nb-quick-slot nb-quick-undead ${isSelected ? 'is-selected' : ''}" data-quick-slot="${slotNum}" aria-label="死霊枠${slotNum}: ${esc(actor.name)}">
        <span class="nb-quick-role">枠${slotNum}</span>
        <span class="nb-quick-name">${esc(actor.name)}</span>
        <span class="nb-quick-sub">Lv.${actor.growth.level} / ${(hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '作戦リスト' : policyNames[actor.policy])}</span>
      </button>`;
    }
    return `<button type="button" class="nb-quick-slot nb-quick-empty ${isSelected ? 'is-selected' : ''}" data-quick-slot="${slotNum}" aria-label="死霊枠${slotNum}: 未出撃">
      <span class="nb-quick-role">枠${slotNum}</span>
      <span class="nb-quick-name">+ 未出撃</span>
      <span class="nb-quick-sub">タップで編成</span>
    </button>`;
  }).join('');

  return `<div class="nb-quick-dock" aria-label="出撃中ドック">${heroSlot}${slots}</div>`;
}

function quickSwapDrawer(save: NecromanceSave, selectedSlot: string): string {
  const slotIdx = Number(selectedSlot) - 1;
  const curActorId = save.ownership.deployedIds[slotIdx];
  const curActor = curActorId ? save.actors.undeadById[curActorId] : undefined;

  const currentInfo = curActor ? `
    <div class="nb-quick-drawer-current">
      <span class="nb-quick-drawer-cur-label">現在: <b>${esc(curActor.name)}</b> (Lv.${curActor.growth.level})</span>
      <button type="button" class="nb-quick-action-btn nb-quick-btn-remove" data-quick-action="remove" data-slot="${selectedSlot}">外す</button>
    </div>` : '';

  const reserveIds = save.ownership.ownedIds.filter(id => !save.ownership.deployedIds.includes(id));
  let reserveContent: string;
  if (reserveIds.length === 0) {
    reserveContent = '<p class="nb-quick-drawer-empty">待機中の死霊はいません。探索で新しい個体を獲得できます。</p>';
  } else {
    const cards = reserveIds.map(otherId => {
      const other = save.actors.undeadById[otherId];
      const isDispersed = other.dispersedExpeditionId !== null;
      const art = `<div class="nb-quick-reserve-art" aria-hidden="true">${undeadArtworkSvg(other.origin.speciesId, isDispersed ? 'dispersed' : 'reserve')}</div>`;
      const meta = `<div class="nb-quick-reserve-meta">
        <span class="nb-quick-reserve-name">${esc(other.name)}</span>
        <span class="nb-quick-reserve-sub">Lv.${other.growth.level} / ${(hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '作戦リスト' : policyNames[other.policy])}${isDispersed ? ' (離散中)' : ''}</span>
      </div>`;
      const action = isDispersed ?
        `<button type="button" class="nb-quick-action-btn nb-quick-btn-reconstruct" data-quick-action="reconstruct" data-actor-id="${otherId}">再構成</button>` :
        `<button type="button" class="nb-quick-action-btn nb-quick-btn-deploy" data-quick-action="swap" data-slot="${selectedSlot}" data-actor-id="${otherId}">出撃</button>`;
      return `<div class="nb-quick-reserve-card">${art}${meta}${action}</div>`;
    }).join('');
    reserveContent = `<div class="nb-quick-reserve-list">${cards}</div>`;
  }

  return `<div class="nb-quick-drawer" role="dialog" aria-modal="true" aria-label="出撃枠${selectedSlot}の編成">
    <div class="nb-quick-drawer-head">
      <strong>出撃枠 ${selectedSlot} の編成</strong>
      <button type="button" class="nb-quick-drawer-close" data-quick-close="true" aria-label="閉じる">閉じる</button>
    </div>
    ${currentInfo}
    ${reserveContent}
  </div>`;
}

function expeditionParty(save:NecromanceSave) {
  return [save.identity.protagonistId,...save.ownership.deployedIds].map(id => {
    const hero=id===save.identity.protagonistId, individual=save.actors.undeadById[id];
    const stats=actorStats(save,id), resource=save.inventory.resourcesByOwner[id];
    return {id,name:hero?save.identity.name:individual.name,
      detail:hero?'主人公 / 勇者 Lv.'+save.progression.hero.level+' / 死霊術 Lv.'+save.progression.necromancy.level:
        individual.dispersedExpeditionId!==null?'離散中':(hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '作戦リスト' : policyNames[individual.policy])+' / Lv.'+individual.growth.level,
      hp:resource.hp,maxHp:stats.maxHp,sp:resource.sp,maxSp:stats.maxSp};
  });
}

function campaignExploration(save: NecromanceSave, button: Button, resultHtml: string, storyHtml: string, allowLegacyCampaign = false) {
  const campaign = projectNecromanceCampaign(save);
  const pending = getNecromanceOpeningProgress(save).pendingAcquisitions[0];
  if (!allowLegacyCampaign) {
    const region = campaignMapRegion(campaign.depth);
    const areaTitle = region ? `<p class="nc-area-address"><small>エリア探索</small><span>${esc(region.label)}</span></p>` : '';
    const restrictionContext = `<div class="nc-field-context" data-trial-depth-restriction><h2>深度 ${campaign.depth}</h2>
      <p>この試遊版では深度1のエリアのみ出撃できます。旧連絡路の探索と深度2以降への移動は制限されています。</p>
      <p>進行と所持品を保ったまま拠点へ帰還できます。</p></div>`;
    const field = pending ? restrictionContext : AbyssDescentComponent.field('CAMPAIGN_D' + campaign.depth, sceneryBanner(save), '', restrictionContext, campaign.chapterId === 'CH01' ? 'corridor' : undefined);
    return '<section class="nc-campaign-exploration" data-exploration-mode="area">' + areaTitle + field +
      (pending ? panel('<p>残った身体の扱いを決めてください。</p>' + controls(...pending.choices.map(choice => {
        const label = choice === 'ACQUIRE' ? '死霊にする' : choice === 'MATERIAL' ? '素材を採る' : '見送る';
        return button('campaign-body-' + choice, label, { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: choice as 'ACQUIRE' | 'MATERIAL' | 'PASS' });
      }))) : '<nav class="nc-field-return nc-return-controls" aria-label="帰路">' +
        AbyssDescentComponent.returnButton('campaign-return') + '</nav>') +
      storyHtml + resultHtml + AbyssDescentComponent.resources(expeditionParty(save)) + worldEntry(save, 'field') + '</section>';
  }
  const destination = campaign.nextDepth ?? campaign.depth + 1;
  const finaleContactLabel = campaign.resistanceObserved ? '天の亀裂を見上げる' :
    campaign.peaceObserved ? '親友の声を聞く' : campaign.monarchObserved ? '玉座の間を見渡す' : '魔王の最期を見届ける';
  const contactLabel = campaign.commanderEncounter ? '軍団長が剣を引くのを見届ける' : campaign.chapterId === 'CH12' ? finaleContactLabel : campaign.chapterId === 'CH11' ? '玉座へ続く通路を確かめる' :
    campaign.chapterId === 'CH10' ? '武具と記録の印を照合する' : campaign.chapterId === 'CH09' ? '親友と進む覚悟を確かめる' : campaign.chapterId === 'CH08' ?
    (campaign.depth === campaignForestRules.traceDepth ? '住人の話を聞き、根の痕跡を調べる' : '先代団長の魂を解放する') : campaign.chapterId === 'CH07' ?
    (campaign.depth === campaignGatewayRules.reunionDepth ? '飛空艇の首領と話す' : '遠くの人影に目を向ける') : campaign.chapterId === 'CH06' ? '総長に取引の記録を届ける' : campaign.chapterId === 'CH05' ? '騎士にとどめを刺し、武具を調べる' : campaign.chapterId === 'CH04' ? '伝承の守り手に話を聞く' :
    campaign.chapterId === 'CH03' ? '若い騎士と追跡を続ける' : '地下拠点で話を聞く';
  const travel = campaign.canAwakenForm ? button('campaign-awaken-form', '親友と力を重ねる', { kind: 'CAMPAIGN_CONTACT' }) :
    campaign.canSurvey ? button('campaign-survey', campaign.surveyLabel ?? '下り道を調べる', { kind: 'CAMPAIGN_SURVEY' }) :
    campaign.canDescend ? button('campaign-descend', '深度 ' + destination + ' へ進む', { kind: 'CAMPAIGN_DESCEND' }) :
    campaign.canConfront ? button('campaign-confront', campaign.commanderEncounter ? '軍団長と剣を交える' : campaign.chapterId === 'CH12' ? '魔王に挑む' : campaign.chapterId === 'CH08' ? '先代団長と対峙する' : '変貌した騎士と戦う', { kind: 'CAMPAIGN_CONFRONT' }) :
    campaign.canContact ? button('campaign-contact', contactLabel, { kind: 'CAMPAIGN_CONTACT' }) : '';
  const targetVersion = campaignCycleVersionFor(save.rules.rulesetVersion);
  const upgrade = canUpgradeNecromanceCampaign(save.rules.rulesetVersion, targetVersion) && !pending ?
    controls(button('campaign-update', '物語の最新版へ切り替える', { kind: 'UPGRADE_EXECUTION', rulesetVersion: targetVersion })) : '';
  const fortDescription = campaign.commanderEncounter ? (campaign.commanderStopped ?
    '軍団長が剣を下ろそうとしています。' : '軍団長が砦の通路を塞いでいます。構えを崩し、主人公の一撃を当てると対決を終えられます。') : campaign.depth === campaignFortRules.campDepth ? '安全点です。回復や編成を済ませてから砦へ向かえます。' :
    campaign.depth === campaignFortRules.blockadeDepth ? '砦の正面は封鎖されています。外壁沿いに水路と巡回路が見えます。' :
    campaign.depth === campaignFortRules.traditionDepth ? (campaign.traditionObserved ? '砦で聞いた伝承を記録しました。' : '砦の奥で、伝承の守り手がこちらを見ています。') :
    '魂の行方を聞き、旧神の神殿へ続く道を見つけました。';
  const templeDescription = campaign.depth === campaignTempleRules.campDepth ? '神殿手前の安全点です。回復や死霊の追いつき育成を済ませて奥へ進めます。' :
    campaign.depth === campaignTempleRules.knightDepth ? (campaign.knightObserved ? '騎士との決着と、残された武具の調査を記録しました。' :
      campaign.knightStopped ? '変貌した騎士は動けなくなっています。主人公が決着をつけ、残された武具を調べます。' :
      campaign.knightWitnessed ? '武具の呪いで変わった騎士が、神殿の奥に残っています。' : '致命傷を負った若い騎士の身体が、古い武具の呪いで変わっていきます。') :
    campaign.knightObserved ? '武具の記録を携え、帰路を確かめます。' : '崩れた祭廊の先へ、道を探します。';
  const basinDescription = campaign.depth === campaignBasinRules.campDepth ? '盆地の中継所は安全点です。集落の様子を確かめる前に回復と編成ができます。' :
    campaign.depth === campaignBasinRules.rescueDepth ? (campaign.tradeRecordObserved ? '運び出された荷の記録を確保しました。総長のいる場所へ向かいます。' :
      save.campaign!.huntVictories.includes(campaign.depth) ? '避難者は退避しました。残された荷の記録を確かめます。' :
      '集落の出口で避難者が足止めされています。荷の記録を保管した建物へは脇道からも近づけます。') :
    campaign.tradeOutcomeObserved ? '取引をめぐる事件を記録しました。盆地を抜ける道を確かめます。' :
      '運び出された荷の記録を、ギルド総長に届けます。';
  const gatewayDescription = campaign.depth === campaignGatewayRules.campDepth ? '関門手前の安全点です。回復と編成を済ませてから進めます。' :
    campaign.depth === campaignGatewayRules.reunionDepth ? (campaign.banditReunited ? '首領が、荷揚げ口に近づける道を示しました。' :
      '以前出会った盗賊団の飛空艇が関門のそばに停まっています。') :
    campaign.depth === campaignGatewayRules.blockadeDepth ? '盗賊団の案内で荷揚げ口まで来ました。脇の巡回路には魔物がいます。' :
    campaign.depth === campaignGatewayRules.surveillanceDepth ? (campaign.surveillanceObserved ? '関門を離れるときに見た人影を記録しました。' :
      '関門を離れると、離れた道に人影が見えます。') :
    '関門を越え、腐海の森へ続く道を見つけました。';
  const forestDescription = campaign.depth === campaignForestRules.traceDepth ? (campaign.forestTraceObserved ?
    '根の奥に残る濁りに、砦で聞いた魂の伝承を思い出しました。' : '森に暮らす魔族が、ここで生きる道もあると声を掛けます。根の奥には濁りが残っています。') :
    campaign.depth === campaignForestRules.campDepth ? '根の退避点です。装備と編成を整えてから森の奥へ向かえます。' :
    campaign.forestReleaseObserved ? '先代団長の魂を解放しました。城門へ続く道を確かめます。' :
    campaign.predecessorStopped ? '先代団長の身体が止まりました。根に残る縛りを解きます。' :
    campaign.depth === campaignForestRules.predecessorDepth ? '濁りの奥で、魂を縛られた先代団長が立ちはだかります。' : '濁りを避け、根が重なる斜面の先を調べます。';
  const castleDescription = campaign.depth === campaignCastleGateRules.campDepth ? '城外の安全点です。装備や編成を整えてから、城門へ向かえます。' :
    campaign.depth === campaignCastleGateRules.resolveDepth ? (campaign.heroResolveObserved ?
      '親友と、玉座まで進む覚悟を確かめました。' : '城門が見えてきました。同じ身体にいる親友が、ここまでの犠牲を思い返しています。') :
    campaign.castleDefenseEncounter ? (campaign.castleDefenseCleared ?
      '防備を突破しました。開いた城門から先へ進めます。' : '城門を守る魔物が通路を塞いでいます。撃退すると城門を通れます。') :
    campaign.castleDefenseCleared ? '城門を越え、城の奥へ続く道に出ました。' : '城壁に沿って、外門へ向かう道を探します。';
  const researchDescription = campaign.depth === campaignThroneApproachRules.researchCampDepth ? '城内で確保した安全点です。研究区画へ入る前に回復と編成ができます。' :
    campaign.depth === campaignThroneApproachRules.researchBlockadeDepth ? '研究区画の通路に毒霧が漏れています。保守通路を探すか、警備の魔物を退けて進みます。' :
    campaign.researchTraceObserved ? '武具と同じ印の記録を残しました。城の奥へ向かいます。' : '研究記録に、神殿で見た武具と似た印があります。';
  const throneDescription = campaign.depth === campaignThroneApproachRules.approachStartsAt ? '城内の安全点です。装備と編成を整えてから最後の防備に向かえます。' :
    campaign.throneDefenseEncounter ? (campaign.throneDefenseCleared ? '防備を越えました。玉座前の退避点へ進めます。' : '玉座へ続く通路に、魔物が立ちはだかっています。') :
    campaign.throneApproachObserved ? '玉座への通路と帰路を確かめました。ここで装備と編成を整えられます。' : '玉座の手前に着きました。帰路と最後の通路を確かめます。';
  const finaleDescription = campaign.monarchStopped ? '戦いは決しました。魔王が最後に口を開きます。' : '玉座に魔王が待ち受けています。';
  const description = campaign.chapterId === 'CH12' || campaign.chapterId === 'EX' ? finaleDescription : campaign.chapterId === 'CH11' ? throneDescription : campaign.chapterId === 'CH10' ? researchDescription : campaign.chapterId === 'CH09' ? castleDescription : campaign.chapterId === 'CH08' ? forestDescription : campaign.chapterId === 'CH07' ? gatewayDescription : campaign.chapterId === 'CH06' ? basinDescription : campaign.chapterId === 'CH05' ? templeDescription : campaign.chapterId === 'CH04' ? fortDescription : campaign.chapterId === 'CH01' ? '下り道を確認し、幽霊都市の地下拠点へ向かいます。' :
    campaign.chapterId === 'CH03' ? (campaign.ridgeObserved ? (campaign.canSurvey ? '追ってきた足跡が稜線の先へ続いています。' : '山稜での追跡を記録しました。') : '村の方に煙が見えます。追跡を続けると村から離れます。') :
      campaign.depth === 9 ? (campaign.contactObserved ? '地下拠点での最初の会話を記録しました。' : '地下拠点で道を聞きます。') :
        campaign.rescueEncounter ? (save.campaign!.huntVictories.includes(campaign.depth) ? '避難者は退避しました。先へ進めます。' : '避難区画の出口を魔物が塞いでいます。') :
          '都市の外壁から山稜へ登る道を探します。';
  const blockadeCost = campaign.blockadeCost;
  const choiceHint = blockadeCost != null && campaign.chapterId === 'CH10' ? '保守通路を探せます。警備の魔物との戦闘では毒に注意が必要です。' :
    blockadeCost != null && campaign.chapterId === 'CH07' ? '荷揚げ口を調べて進むか、巡回路の魔物と戦えます。' :
    blockadeCost != null ? '水路を調べて進むか、巡回路の魔物と戦えます。' : campaign.rescueEncounter ? (campaign.chapterId === 'CH06' ?
      '救援に向かった場合も、その後に荷の記録を調べます。' : '救援を選ぶと避難者を守りながら戦います。') :
    '足場を調べるか、魔物を退けると先へ進めます。';
  const patrolLabel = campaign.chapterId === 'CH10' ? (campaign.researchPatrolRank === 'ELITE' ? '警備の強敵を退ける' : '警備の魔物を退ける') :
    campaign.gatewayPatrolRank === 'ELITE' ? '巡回路の強敵を退ける' : '巡回路の魔物を退ける';
  const battleLabel = campaign.throneDefenseEncounter ? '玉座への防備を突破する' : campaign.castleDefenseEncounter ? '城門を守る魔物と戦う' : blockadeCost != null ? patrolLabel + '（' + blockadeCost + ' Col）' : campaign.rescueEncounter ? '避難者を救援する' : campaign.surveyLabel && campaign.canSurvey ? '魔物を退けて道を確保する' : '生息地の魔物と戦う';
  const recoveryHint = campaign.departureBlock === 'RECOVERY_REQUIRED' ? '準備画面で主人公を回復してから先へ進めます。' :
    campaign.departureBlock === 'RECONSTRUCTION_REQUIRED' ? '死霊画面で離散した死霊を再構成してから先へ進めます。' : '';
  const refitDepth = campaign.refitWeaponDepth;
  const refit = refitDepth ? button('campaign-refit', '予備武器に持ち替える', { kind: 'CAMPAIGN_REFIT' }) : '';
  const heroLevel = save.progression.hero.level;
  const refitHint = refitDepth ? detail('予備武器での本人攻撃',
    NecromanceRules.heroStats(heroLevel, save.inventory.weapon.depth).atk + ' → ' + NecromanceRules.heroStats(heroLevel, refitDepth).atk) : '';
  const inlineStory = campaign.commanderEncounter && campaign.commanderObserved ||
    campaign.monarchObserved && (campaign.chapterId === 'CH12' || campaign.chapterId === 'EX');
  const localEntry = save.presentation?.narrative?.entries.filter(entry => entry.siteId === 'CAMPAIGN_D' + campaign.depth).at(-1);
  const learning = save.progression.formLearning;
  const showsAwakening = learning?.scope === 'STORY_COOPERATION' && localEntry?.sourceResultId === learning.sourceResultId;
  const observedEntry = inlineStory || showsAwakening ?
    projectNecromanceStory(save, 'HISTORY').entries.find(entry => entry.entryId === localEntry?.entryId) : undefined;
  const hunt = campaign.canHunt || blockadeCost != null && campaign.canSurvey ?
    button('campaign-hunt', battleLabel, { kind: 'CAMPAIGN_HUNT' }, campaign.canHunt ? undefined : '所持金が足りません。') : '';
  const hasAlternatives = campaign.surveyLabel && campaign.canSurvey && (campaign.canHunt || blockadeCost != null);
  const sceneContext = `<div class="nc-field-context"><h2>深度 ${campaign.depth}</h2>
    ${observedEntry ? '' : '<p>' + esc(description) + '</p>'}
    ${hasAlternatives ? '<p>' + esc(choiceHint) + '</p>' : ''}${recoveryHint ? '<p>' + esc(recoveryHint) + '</p>' : ''}
    </div>`;
  const field = pending ? sceneContext : AbyssDescentComponent.field('CAMPAIGN_D' + campaign.depth, sceneryBanner(save),
    (travel ? AbyssDescentComponent.marker(campaign.canDescend ? 'path' : campaign.canConfront ? 'encounter' : 'inspect', travel,
      hunt && !campaign.canDescend ? 'left' : 'ahead') : '') +
    (hunt ? AbyssDescentComponent.marker('encounter', hunt, travel ? 'right' : 'ahead') : ''),
    sceneContext, campaign.chapterId === 'CH01' ? 'corridor' : undefined);
  const region = campaignMapRegion(campaign.depth);
  const areaTitle = region ? `<p class="nc-area-address"><small>エリア探索</small><span>${esc(region.label)}</span></p>` : '';
  return '<section class="nc-campaign-exploration" data-exploration-mode="area">' + areaTitle + field +
    (observedEntry ? panel('<h3>' + esc(observedEntry.title) + '</h3>' + observedEntry.pages.map(page => '<p>' + esc(page.text) + '</p>').join('') +
      (showsAwakening ? '<p data-form-learned>魔神化を習得しました。戦闘で勇者と死霊術の力が働くと、発動できます。</p>' : '')) :
      '') +
    (refit ? panel(refitHint + refit) : '') +
    (pending ? panel('<p>残った身体の扱いを決めてください。</p>' + controls(...pending.choices.map(choice => {
      const label = choice === 'ACQUIRE' ? '死霊にする' : choice === 'MATERIAL' ? '素材を採る' : '見送る';
      return button('campaign-body-' + choice, label, { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: choice as 'ACQUIRE' | 'MATERIAL' | 'PASS' });
    }))) : '<nav class="nc-field-return nc-return-controls" aria-label="帰路">' +
      AbyssDescentComponent.returnButton('campaign-return') + '</nav>') +
    storyHtml + resultHtml + AbyssDescentComponent.resources(expeditionParty(save)) + worldEntry(save, 'field') + upgrade + '</section>';
}

function openingAreaProgressView(save: NecromanceSave) {
  const board = getNecromanceOpeningBoard(save);
  if (board) return `<p data-district-clues>${board.cleared ? '突破済み' : board.unlocked ? '最奥開通' : '最奥への手掛かり ' + board.clues.length + ' / ' + board.requiredClues}</p>`;
  const { done, total } = openingAreaProgress(save);
  return `<div class="nc-area-progress" data-area-progress>
    <span>エリア探索率</span><strong>${Math.round(100 * done / total)}%</strong>
    <progress max="${total}" value="${done}" aria-label="${openingAreaName}のエリア探索率"></progress>
  </div>`;
}

const capitalAreas = [
  { id: 'COLLAPSED_ROAD', name: openingAreaName, boss: '崩落街道の守護者', description: '王都の入口から崩れた街道へ。', status: (save: NecromanceSave) => ({ cleared: Boolean(getNecromanceOpeningBoard(save)?.cleared || getNecromanceOldSluiceStatus(save).available) }) },
  { id: 'OLD_SLUICE', name: '旧水門跡', boss: '水門を塞ぐ甲殻', description: '崩落街道の先にある古い水門。', status: getNecromanceOldSluiceStatus },
  { id: 'OLD_TOWN_GUARDHOUSE', name: '旧市街の番所', boss: '番所の亡霊長', description: '旧水門跡の先にある旧市街の番所。', status: getNecromanceOldTownGuardhouseStatus },
  { id: 'BELL_TOWER_RUINS', name: '鐘楼跡', boss: '鐘守', description: '旧市街の番所の先にある鐘楼跡。', status: getNecromanceBellTowerRuinsStatus },
  { id: 'COLLAPSED_BARRACKS', name: '崩れた兵舎', boss: '兵舎の亡霊教官', description: '鐘楼跡の先にある崩れた兵舎。', status: getNecromanceCollapsedBarracksStatus },
  { id: 'INNER_OSSUARY', name: '王都内郭の納骨路', boss: '納骨路の番人', description: '崩れた兵舎の先にある王都内郭の納骨路。', status: getNecromanceInnerOssuaryStatus },
  { id: 'EXECUTION_HALL', name: '執行の間', boss: '深淵執行者', description: '王都内郭の納骨路の先にある執行の間。', status: getNecromanceExecutionHallStatus },
] as const;

// Positions for the existing hand-composed world artwork.
function stage4Scenery(id: string) {
  const art = areaSceneryArt(id);
  return `<span class="nc-s4-scenery" aria-hidden="true">${art ? `<img src="${art}" alt="" decoding="async">` : s2Icon('map')}</span>`;
}

function stage4Emblem(id: string) {
  const art = regionEmblemArt(id);
  return art ? `<img class="nc-s4-emblem" src="${art}" alt="" decoding="async">` : '';
}

function stage4Level(from: number, to = from) {
  return `推奨 Lv.${from}${to === from ? '' : '〜' + to}`;
}

function stage4Heading(title: string, context: string, back: string) {
  return `<header class="nc-s4-heading"><button type="button" class="nc-s2-btn-secondary" ${back} aria-label="戻る">‹</button>
    <div><small>${esc(context)}</small><h1 tabindex="-1">${esc(title)}</h1></div></header>`;
}

function departureMap(save: NecromanceSave, values: Selections, allowLegacyCampaign = false) {
  const choices = explorationChoices(save, allowLegacyCampaign);
  const maps = availableMaps(save);
  const map = maps.find(item => String(item.depth) === values.mapDepth) ?? maps[0];
  const regions = departureRegions(save, allowLegacyCampaign, map.depth);
  const board = getNecromanceOpeningBoard(save);
  const progress = getNecromanceOpeningProgress(save);
  const begin = choices.find(choice => choice.id === 'begin');
  const departureChoice = (id: string) => choices.find(choice => choice.id === id && isDepartureDestination(choice));
  const regionViews = regions.map(region => {
    const registered = getRegisteredRegion(region.id);
    const capital = region.id === openingRegionId;
    const areas = registered ? registered.region.areas.filter(area => isDefinitionAreaEnabledForVersion(area.areaId, save.rules.rulesetVersion)).map(area => {
      const definition = registered.areasById[area.areaId];
      const previous = registered.areasById[area.requiresAreaClear ?? ''];
      return {
        id: area.areaId, art: area.areaId, name: area.label, number: String(area.order).padStart(2, '0'),
        level: stage4Level(area.entryLevel, area.targetLevel),
        boss: definition.boss.name, grade: area.kind === 'MIDBOSS' ? '中ボス' : area.kind === 'REGION_BOSS' ? '地域ボス' : '',
        description: definition.texts.description,
        cleared: getDefinitionRegionAreaStatus(save, region.id, area.areaId).cleared,
        choice: departureChoice(area.areaId),
        locked: previous ? `${previous.label}をクリアして拠点へ帰還すると解禁` : definitionRegionUnlockText(registered.region.unlock.requiresRegionClear),
      };
    }) : capital ? capitalAreas.map((area, index) => {
      const choice = index === 0 ? departureChoice('D1_ENTRY') ?? begin : departureChoice(area.id);
      const growth = area.id === 'EXECUTION_HALL' ? undefined : resolveOpeningGrowth(area.id);
      return {
        id: index === 0 ? 'D1_ENTRY' : area.id, art: area.id, name: area.name, number: 'ABCDEFG'[index],
        level: growth ? stage4Level(growth.entryLevel) : '',
        boss: area.boss, grade: index === 3 ? '中ボス' : index === 6 ? '地域ボス' : '',
        description: index > 0 ? choice?.description ?? area.description : area.description,
        cleared: area.status(save).cleared,
        choice, locked: index > 0 ? `${capitalAreas[index - 1].name}をクリアして拠点へ帰還すると解禁` : '王都への道が開くと挑戦できます',
      };
    }) : [];
    const continuation = allowLegacyCampaign && save.campaign ? campaignMapRegion(save.campaign.connectedThrough) : undefined;
    const connection = continuation?.id === region.id ? departureChoice('campaign-enter') : undefined;
    if (connection) areas.push({ id: connection.id, art: '', name: departureDestinationTitle(save, connection), number: '',
      level: '', boss: '', grade: '', description: connection.description, cleared: false, choice: connection, locked: '' });
    const band = registered?.region.levelBand;
    return {
      ...region, areas, boss: areas.find(area => area.grade === '地域ボス')?.boss,
      level: band ? stage4Level(band.entryLevel, band.levelCap)
        : capital ? stage4Level(resolveOpeningGrowth('COLLAPSED_ROAD').entryLevel, resolveOpeningGrowth('INNER_OSSUARY').targetLevel ?? undefined) : '',
      count: `${areas.filter(area => area.cleared).length} / ${areas.length}`,
      description: areas[0]?.description ?? '',
    };
  });
  const region = regionViews.find(item => item.id === values.mapRegion);
  const section = (level: string, html: string) => `<section class="nc-s4 nc-departure-map" aria-label="マップ" data-map-level="${level}">${html}</section>`;
  const pinArt = (regionId: string, state: 'currentPin' | 'unlockedPin' | 'lockedPin' | 'clearedPin') => {
    const art = registeredRegionArt(regionId);
    const gate = (map.depth === 5 || map.depth === 6) && art?.depthBoss && state === 'clearedPin'
      ? depthBossPinArt(map.depth) : undefined;
    return `<img class="nc-s4-pin-art" src="${gate ?? art?.pinIcons[state] ?? mapLayerArt(state)}" alt="" decoding="async">`;
  };
  const pinPosition = (item: { id: string }) => {
    const point = map.slots.find(slot => slot.id === item.id)?.pin;
    return point ? ` style="left:${point.x * 100}%;top:${point.y * 100}%"` : ' data-map-pin-legacy';
  };
  const regionButton = (item: typeof regions[number], selected: boolean) =>
    `<button type="button" class="nc-s4-pin" data-map-region="${esc(item.id)}"${pinPosition(item)}${selected ? ' data-current-region' : ''}>
      ${pinArt(item.id, item.cleared ? 'clearedPin' : selected ? 'currentPin' : 'unlockedPin')}<strong>${esc(item.label)}</strong>
    </button>`;
  const mapLocation = `<small class="nc-location">現在地 <strong data-exploration-location>${esc(progress.location.label)}</strong> · 拠点 / 安全点</small>`;
  if (!region) {
    const last = values[`mapLastRegion${map.depth}`];
    const previews = map.slots.flatMap(slot => slot.preview && !regionViews.some(r => r.id === slot.id)
      ? [{ ...slot, ...slot.preview, cleared: false }] : []);
    const selectable = [...regionViews, ...previews];
    const current = selectable.find(item => item.id === last) ?? selectable.at(-1)!;
    const locked = lockedMapRegions(save, map.depth);
    const unknown = map.legacy ? [] : map.slots.filter(slot => ![...selectable, ...locked].some(item => item.id === slot.id));
    const mapRegions = [...regionViews, ...locked];
    const road = mapRegions.find(item => item.id === map.legacy?.roadId);
    const legacyRoad = road && !registeredRegionArt(road.id);
    const layer = (id: string, url: string) =>
      `<img class="nc-s4-map-layer" data-map-layer="${id}" src="${url}" alt="" decoding="async">`;
    const entrance = map.entrance;
    const paths = map.paths?.filter(path => !registeredRegionArt(path.to)?.route).map(path =>
      `<img class="nc-s4-map-layer" data-map-route="${esc(path.to)}" src="${path.url}" alt=""
        style="left:${path.x * 100}%;top:${path.y * 100}%;width:${path.width * 100}%;height:${path.height! * 100}%;
        transform:translate(-50%,-50%) rotate(${path.angle ?? 0}deg);opacity:${path.faint ? .36 : 1}">`).join('') ?? '';
    const routeLayers = mapRegions.map(item => {
      const route = registeredRegionArt(item.id)?.route;
      if (!route) return '';
      const slotRouteFrom = map.slots.find(slot => slot.id === item.id)?.routeFrom;
      const sourceReady = slotRouteFrom?.kind === 'ENTRANCE'
        ? Boolean(map.entrance)
        : mapRegions.some(source => source.id === route.fromRegionId);
      if (!sourceReady) return '';
      return `<img class="nc-s4-map-layer nc-s4-registered-route" data-map-route="${esc(item.id)}"
        src="${route.url}" alt="" decoding="async" style="left:${route.x * 100}%;top:${route.y * 100}%;
        width:${route.width * 100}%;height:${route.height * 100}%;--route-scale-x:${route.flipX ? -1 : 1}">`;
    }).join('');
    const territoryLayers = [...mapRegions, ...previews].map(item => {
      const territory = registeredRegionArt(item.id)?.territory ?? map.territories?.find(t => t.id === item.id);
      return territory ? `<img class="nc-s4-map-layer nc-s4-territory" data-map-territory="${esc(item.id)}"
        src="${territory.url}" alt="" decoding="async"
        style="left:${territory.x * 100}%;top:${territory.y * 100}%;width:${territory.width * 100}%">` : '';
    }).join('');
    const tabs = maps.length > 1 ? `<div class="nc-depth-tabs" role="group" aria-label="深度">
      ${maps.map(item => `<button type="button" data-map-depth="${item.depth}" aria-pressed="${item === map}">深度${item.depth}</button>`).join('')}
    </div>` : '';
    const preview = 'action' in current ? current : undefined;
    const summary = 'count' in current ? `<small>選択中の地域 · ${esc(current.level)}</small>
        <h2>${esc(current.label)}</h2><p>踏破 ${current.count} ${current.cleared ? ' · 地域制覇済み' : ''}</p>` :
      `<img class="nc-map-emblem" alt="" src="${current.emblem}"><small>選択中の地域</small>
        <h2>${esc(current.label)}</h2><p>${esc(current.description)}</p>`;
    return { html: section('world', `
      ${stage4Heading('魔界の地図', `出発 · 深度${map.depth}`, 'data-tab="home"')}
      ${tabs}
      <div class="nc-s4-map-board" aria-label="地域間の道"${map.legacy ? '' : ` data-centered-pins data-terrain-depth="${map.depth}"`}>
        ${layer('base', map.base)}
        ${paths}
        ${road && map.legacy ? layer('route', map.legacy.route) : ''}
        ${map.legacy ? layer('capitalTerritory', map.legacy.capital) : routeLayers}
        ${legacyRoad && map.legacy ? layer('roadTerritory', map.legacy.road) : ''}
        ${map.legacy ? layer('unexplored', map.unexplored) : ''}
        ${territoryLayers}
        ${unknown.length ? layer('unexplored', map.unexplored) : ''}
        ${unknown.map(slot => `<img class="nc-s4-map-layer nc-s4-territory" data-map-layer="mist" src="${map.fog}" alt=""
          style="left:${slot.pin.x * 100}%;top:${slot.pin.y * 100}%;width:78%">`).join('')}
        ${legacyRoad && locked.some(item => item.id === road.id) ? layer('fog', map.fog) : ''}
        ${map.legacy ? routeLayers : ''}
        ${entrance ? `<img class="nc-s4-map-layer" data-map-entrance src="${entrance.url}" alt="${esc(entrance.label)}"
          style="left:${entrance.x * 100}%;top:${entrance.y * 100}%;width:${entrance.width * 100}%;transform:translateX(-50%)">` : ''}
        <div class="nc-s4-pins">
          ${selectable.map(item => regionButton(item, item.id === current.id)).join('')}
          ${[...locked, ...unknown.map(slot => ({ ...slot, label: '未踏の地' }))].map(item => `<span class="nc-s4-pin" data-map-region-locked="${esc(item.id)}"${pinPosition(item)}>${pinArt(item.id, 'lockedPin')}<strong>${esc(item.label)}</strong></span>`).join('')}
        </div>
      </div>
      <div class="nc-s2-card nc-s4-summary">${summary}${mapLocation}
        ${values.mapArrival && map.gate ? `<p>${esc(values.mapArrival)}</p>` : ''}
        ${locked.map(item => `<p class="nc-s4-lock-line">${questLockIconSvg()}${esc(item.label)} · ${esc(item.unlockText)}</p>`).join('')}
      </div>
      <div class="nc-s4-actions">${preview ? `<button type="button" class="nc-s2-btn-primary" disabled>${esc(preview.action)}</button>`
        : `<button type="button" class="nc-s2-btn-primary" data-map-summary-open="${esc(current.id)}">地域詳細へ</button>`}</div>
      ${worldEntry(save, 'map')}`), primaryAction: undefined };
  }

  const areaState = (area: typeof region.areas[number]) => area.cleared ? '踏破済み' : area.choice ? '挑戦可' : '未解禁';
  const state = (area: typeof region.areas[number]) => `<span class="nc-s4-area-state" data-cleared="${area.cleared}">${area.choice ? '' : questLockIconSvg()}${areaState(area)}</span>`;
  const title = esc(region.label);
  if (!values.mapAreas) {
    return { html: section('detail', `
      ${stage4Heading(region.label, map.depth >= 2 && !registeredRegionArt(region.id) ? '魔界の地図 · 地域詳細（仮素材）' : '魔界の地図 · 地域詳細', 'data-map-world')}
      ${stage4Emblem(region.id)}
      <h2>エリアの進行状況 <small>踏破 ${region.count}</small></h2>
      <ul class="nc-s2-card nc-s4-region-list">${region.areas.map(area => `<li>${stage4Scenery(area.art)}<span>${area.number}</span><strong>${esc(area.name)}</strong>${state(area)}</li>`).join('')}</ul>
      <div class="nc-s2-card nc-s4-summary"><small>${esc(region.level)}</small><p>${esc(region.description)}</p>
        ${region.boss ? `<p><span class="nc-s4-boss">地域ボス</span> ${esc(region.boss)}</p>` : ''}</div>
      <div class="nc-s4-actions"><button type="button" class="nc-s2-btn-secondary" data-map-world>地図へ戻る</button>
        <button type="button" class="nc-s2-btn-primary" data-map-areas>エリアを選ぶ</button></div>`), primaryAction: undefined };
  }

  const selected = region.areas.find(area => area.id === values.mapDestination)
    ?? region.areas.find(area => area.choice && !area.cleared) ?? region.areas.find(area => area.choice);
  const operation = selected?.choice?.operation;
  const reason = operation ? unavailable(save, operation, allowLegacyCampaign) : selected?.locked ?? '出発できるエリアがありません。';
  const areaRequests = selected ? getNecromanceOpeningRequests(save).filter(request =>
    request.areaId === selected.art && (request.status === 'AVAILABLE' || request.status === 'ACCEPTED')) : [];
  const requestLines = (requests: readonly OpeningRequestView[]) => requests.map(request => `<p class="nc-map-quest-line" data-map-quest-status="${request.status}" data-map-quest-id="${esc(request.id)}">
    <span>${request.status === 'ACCEPTED' ? '受注中' : '受注可能'} · ${questKindLabel(request.kind)}<br>${esc(request.title)} · 行き先 ${esc(request.tileLabel)}</span>
    <button type="button" class="nc-s2-btn-secondary" data-request-journal="${esc(request.id)}">依頼を見る</button></p>`).join('');
  const destinationHeading = selected ? `<small>${esc([selected.number, selected.level].filter(Boolean).join(' · '))}</small><h2>${esc(selected.name)}</h2>` : '';
  if (values.mapConfirm && selected && operation) {
    const activeRequests = areaRequests.filter(request => request.status === 'ACCEPTED');
    const party = expeditionParty(save);
    const limit = necromanceDeploymentLimit(save);
    const world = save.world ? projectNecromanceWorld(save) : undefined;
    const equipment = save.inventory.equipment;
    const weapon = equipment?.items.find(item => item.id === equipment.equipped.WEAPON);
    const primaryAction: PrimaryAction = {
      id: selected.choice?.id === 'begin' ? 'begin' : 'depart-map',
      label: '出発する', operation, disabled: Boolean(reason), reason,
    };
    return { primaryAction, html: section('confirm', `
      ${stage4Heading('出発の確認', region.label, 'data-map-cancel')}
      <div class="nc-s2-card nc-s4-destination">${stage4Scenery(selected.art)}<div><small>出発先 · ${title}</small>${destinationHeading}</div></div>
      <h2>出発メンバー</h2>
      <section class="nc-s4-party" data-departure-summary aria-label="出発メンバー" data-map-party>
        ${Array.from({ length: 4 }, (_, index) => {
          const unit = party[index];
          if (unit) return `<div class="nc-s2-card nc-s4-unit" data-expedition-actor="${esc(unit.id)}" data-hero="${index === 0}">
            <small>${index === 0 ? '主人公' : '死霊枠 ' + index}</small><span class="nc-s4-unit-name">
              ${index === 0 ? s2HeroArtImg() : s2UndeadArt(save.actors.undeadById[unit.id].origin.speciesId, 'deployed')}
              <strong>${esc(unit.name)}</strong></span>
            ${s2Meter('hp', unit.hp, unit.maxHp, unit.name + 'のHP')}${s2Meter('sp', unit.sp, unit.maxSp, unit.name + 'のSP')}</div>`;
          return `<div class="nc-s2-card nc-s4-unit" data-slot-locked="${index > limit}"><small>死霊枠 ${index}</small>
            <strong>${index > limit ? questLockIconSvg() + '未解禁' : '空き'}</strong></div>`;
        }).join('')}
      </section>
      ${activeRequests.length ? `<div class="nc-s2-card nc-s4-summary">${requestLines(activeRequests)}</div>` : ''}
      <div class="nc-s2-card nc-s4-summary">
        ${world?.contact ? `<p>携行薬 ${world.contact.medicine}個</p>` : ''}
        ${weapon ? `<p data-map-weapon>主武器 ${esc(equipmentNameWithType(weapon))} +${weapon.plusLevel}</p>` : ''}
        <div class="nc-map-preparation" aria-label="出発前の準備">
          <button type="button" data-map-preparation="prep">武具</button>
          <button type="button" data-map-preparation="roster">編成を変更</button>
          ${canOpenTactics(save) ? '<button type="button" data-tab="tactics">作戦</button>' : ''}
          <button type="button" data-map-preparation="growth">成長</button>
        </div>
      </div>
      ${reason ? `<p role="status">${esc(reason)}</p>` : ''}
      `) };
  }

  const extraActions = choices.filter(choice => choice.id !== 'begin' && !isDepartureDestination(choice) &&
    (choice.id === 'campaign-update' ? region.areas.some(area => area.id === 'campaign-enter') : region.id === openingRegionId)).map(choice => {
    const blocked = unavailable(save, choice.operation, allowLegacyCampaign);
    return `<div><button type="button" data-route-choice="${esc(choice.id)}"${blocked ? ' disabled' : ''}>${esc(choice.label)}</button>
      <p>${esc(blocked || choice.description)}</p></div>`;
  }).join('');
  return { html: section('region', `
    ${stage4Heading('エリア選択', region.label, 'data-map-detail')}
    <h2 class="nc-s4-area-heading"><span>${stage4Emblem(region.id)}${title}</span><small>踏破 ${region.count}</small></h2>
    <div class="nc-s4-list nc-s4-area-list" data-stage4-list aria-label="エリア一覧">${region.areas.map(area => `
      <button type="button" class="nc-s2-card nc-s4-area-row" data-map-area-select="${esc(area.id)}"
        ${area.choice?.id === 'begin' ? 'data-map-area-intro' : area.choice ? `data-map-destination="${esc(area.id)}" data-route-choice="${esc(area.id)}"` : ''}
        aria-pressed="${selected?.id === area.id}" data-locked="${!area.choice}">
        ${stage4Scenery(area.art)}
        <span class="nc-s4-area-copy">
          <span class="nc-s4-area-meta">
            <small>${esc(area.number)}</small>
            ${area.level ? `<small class="nc-s4-area-level">${esc(area.level)}</small>` : ''}
            ${state(area)}
          </span>
          <strong>${esc(area.name)}</strong>
          ${area.grade ? `<small class="nc-s4-boss">${esc(area.grade)}</small>` : ''}
        </span>
      </button>`).join('')}</div>
    <div class="nc-s4-area-footer">
      ${selected ? `<section class="nc-s2-card nc-s4-summary nc-s4-selected-area" aria-label="選んだ行き先">
        <small>選択中${selected.number ? ' · ' + esc(selected.number) : ''}</small>
        <div class="nc-s4-selected-heading"><h2>${esc(selected.name)}</h2>
          ${selected.level ? `<small class="nc-s4-area-level">${esc(selected.level)}</small>` : ''}</div>
        <p>${esc(selected.description)}</p>${selected.boss ? `<p>ボス · ${esc(selected.boss)}</p>` : ''}
        ${selected.id === 'D1_ENTRY' && !board?.unitedFlow ? openingAreaProgressView(save) : ''}
        ${reason ? `<p role="status" class="nc-s4-lock-line">${questLockIconSvg()}${esc(reason)}</p>` : ''}
        ${requestLines(areaRequests)}</section>` : ''}
      <button type="button" class="nc-s2-btn-primary" data-map-confirm="${esc(selected?.id ?? '')}"${reason || !operation ? ' disabled' : ''}>出発の確認へ</button>
    </div>
    ${extraActions ? `<div class="nc-map-actions">${extraActions}</div>` : ''}
    ${worldEntry(save, 'map')}`), primaryAction: undefined };
}

function districtQuestEntrances(save: NecromanceSave, board: DistrictBoard): ReadonlySet<string> {
  const accepted = new Set(getNecromanceOpeningRequests(save)
    .filter(request => request.status === 'ACCEPTED' && request.areaId === board.areaId)
    .map(request => request.id));
  if (!accepted.size) return new Set();
  const visible = new Set(board.tiles.map(tile => tile.id));
  return new Set([...openingBoardRequests, ...getRegisteredRegionQuests(undefined, save.rules.rulesetVersion)]
    .filter(request => accepted.has(request.id) && visible.has(request.tileId))
    .map(request => request.entryFrom));
}

function exploration(save: NecromanceSave, button: Button, results:NecromanceResults, storyHtml: string, allowLegacyCampaign = false, districtUi?: DistrictBoardUiState, fieldContext?: { notice: string; bindingResult: string; recovery: string }) {
  const lastBattle = results.lastBattle;
  const sameSite = lastBattle && save.combat?.encounterId === lastBattle.encounterId && (save.campaign?.active ?
    save.campaign.depth === save.combat.depth : save.story?.encounters[lastBattle.encounterId]?.siteId === save.expedition.siteId);
  const resultHtml = sameSite ? battleResultView(lastBattle, save) : '';
  if (save.campaign?.active) return campaignExploration(save, button, resultHtml, storyHtml, allowLegacyCampaign);
  const progress = getNecromanceOpeningProgress(save);
  const choices = explorationChoices(save, allowLegacyCampaign).filter(choice => choice.id !== 'B0');
  const selectedDistrictTile = districtUi?.autoWalk ? undefined : districtUi?.selectedTileId;
  const board = getNecromanceOpeningBoard(save, undefined, selectedDistrictTile);
  if (board?.current && !progress.pendingAcquisitions.length) {
    const events = board.unitedFlow ? [] : choices.filter(choice => choice.operation.kind === 'OPENING_INVESTIGATE');
    const returnChoice = choices.find(choice => choice.id === 'return');
    const party = expeditionParty(save);
    const medicine = save.world ? projectNecromanceWorld(save).contact?.medicine : undefined;
    const pickupKey = board.pickup ? [board.areaId, board.sortie, board.path.length].join(':') : undefined;
    const exitId = getRegisteredRegionArea(board.areaId)?.area.exitTileId;
    const exitOpen = board.tiles.some(tile => board.next.includes(tile.id) &&
      (tile.kind === 'EXIT' || tile.id === exitId || tile.id === 'exit' || tile.id.endsWith('_exit')));
    const door = getRegisteredRegionArea(board.areaId)?.area.depthBoss;
    const doorAction = door && board.next.includes(door.tileId)
      ? button('depth-boss', depthDoorLabel(save, board.areaId), { kind: 'OPENING_BOARD_STEP', tileId: door.tileId }) : '';
    const recruit = openingRefugeRecruit(save);
    const refugeInfo = atOpeningRefuge(save) ? `<p>ここで費用なしでHPとSPを全回復できます。${recruit ? esc(save.actors.undeadById[recruit].name) + 'を配備すると、次の戦闘から一緒に戦えます。' : ''}</p>` : '';
    const refuge = atOpeningRefuge(save) ? `
      <section data-opening-refuge aria-label="石垣の陰での準備">
        ${recruit ? button('refuge-prepare', '無料で全回復して配備する', { kind: 'PREPARE_FIRST_UNDEAD', individualId: recruit })
          : button('refuge-recover', '無料で全回復する', { kind: 'RECOVER' })}
        ${save.ownership.deployedIds.length ? '<button type="button" class="nc-s2-btn-secondary" data-tab="tactics">死霊の作戦を選ぶ</button>' : ''}
      </section>` : '';
    const autoWalkShortcuts = (() => {
      if (save.world?.manualPause || districtUi?.autoWalk) return '';
      const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
      const destinations = board.tiles
        .filter(tile => tile.id !== board.current && isVisitedBoardTile(tile))
        .map(tile => ({ tile, plan: planDistrictAutoWalk(board, tile.id, byId) }))
        .filter(entry => entry.plan.canAutoWalk && entry.plan.steps >= 2)
        .sort((a, b) => b.plan.steps - a.plan.steps)
        .slice(0, 3);
      if (!destinations.length) return '';
      return `<section class="nc-autowalk-shortcuts" data-autowalk-shortcuts aria-label="踏破済みの道の短縮移動">
        <p>踏破済みの道は自動で歩けます。再出撃の行き直しを短くできます。</p>
        <div>${destinations.map(({ tile, plan }) =>
          `<button type="button" class="nc-s2-sub-pill" data-autowalk-destination="${esc(tile.id)}">${esc(tile.label)}まで自動で歩く（あと${plan.steps}マス）</button>`).join('')}</div>
      </section>`;
    })();
    const eventActions = events.length ? `<div class="nc-choice-list">${events.map(choice => button(choice.id, choice.label, choice.operation)).join('')}</div>` : '';
    const detailsHtml = [
      fieldContext?.notice ? `<p class="no-notice" role="status">${esc(fieldContext.notice)}</p>` : '',
      fieldContext?.bindingResult ?? '', fieldContext?.recovery ?? '', refugeInfo, autoWalkShortcuts, resultHtml, storyHtml,
      AbyssDescentComponent.resources(party), worldEntry(save, 'field'),
    ].join('');
    return `<section class="nc-exploration" data-exploration-mode="district-board" aria-label="区画の探索">
      ${openingDistrictBoard(board, sceneryBanner(save), Boolean(save.world?.manualPause), party, medicine, selectedDistrictTile, districtUi?.autoWalk,
        districtQuestEntrances(save, board), pickupKey === districtUi?.dismissedPickup ? undefined : pickupKey,
        Boolean(returnChoice && !exitOpen), { growth: fieldGrowth(save, lastBattle ?? undefined).map(g => s2GrowthGauge(g, true)).join(''), quickActions: refuge + doorAction + eventActions, details: detailsHtml,
          detailsLabel: fieldContext?.recovery ? '再挑戦の準備' : fieldContext?.bindingResult ? '死霊化・詳細' : '詳細・準備',
          feedback: fieldContext?.bindingResult ? (lastBattle?.body?.bindingAttempt?.success ? '死霊化成功。詳細から結果を確認できます。' : '死霊化失敗。戦利品は受け取り済みです。') : fieldContext?.notice || undefined })}
    </section>`;
  }
  const arrival = openingArrival(save);
  const nextChoiceId = recommendedExplorationChoice(save, choices)?.id;
  const returnStop = openingReturnStops(save)[0];
  const routes: RouteChoiceItem[] = choices.map(item => {
    const reason = unavailable(save, item.operation, allowLegacyCampaign);
    const route: RouteChoiceItem = {
      id: item.id, title: item.title, label: item.label, kind: explorationKind(save, item), description: item.description,
      reason,
      recommended: item.id === nextChoiceId && !reason,
    };
    if (item.operation.kind === 'OPENING_MOVE') {
      route.marker = 'path';
      const visited = save.expedition.visitedSiteIds?.some(siteId => siteId === item.id);
      route.backtrack = item.title === returnStop;
      if (route.backtrack) route.label = item.title + 'へ戻る';
      if (item.id === 'D1_SIDE_SHELL') {
        route.label = '殻の跡をたどる';
        route.position = 'left';
      } else if (item.id === 'D1_SIDE_WISP') {
        route.label = '淡い灯を追う';
        route.position = 'right';
      }
      route.discovery = (route.backtrack ? item.id === arrival?.id ? '来た道' : '帰路' : item.id === 'D1_SAFE' ? '安全点' :
        route.kind === '寄り道' ? '脇道' : progress.location.id === 'D1_STREET' ? '本道' : '道') + (visited ? ' · 訪問済み' : ' · 未踏');
    } else if (item.operation.kind === 'OPENING_INVESTIGATE') {
      route.marker = 'inspect';
      route.description = item.id === 'SURVEY_STREET' ? '瓦礫の先へ抜けられるか探る。' : '';
    } else if (item.operation.kind === 'OPENING_ENCOUNTER') {
      const encounter = NecromanceOpeningRules.encounter(item.operation.definitionId);
      const speciesId = encounter.origin === 'UNKNOWN' ? undefined : encounter.speciesId;
      const shape = necromanceSilhouette('ENEMY', speciesId);
      const adopted = resolveAdoptedArtForEncounter(encounter.id, encounter.speciesId);
      route.marker = 'encounter';
      route.label = item.title + 'と戦う';
      route.discovery = route.kind === '任意の再戦' ? '任意の再戦' : encounter.rank === 'ELITE' ? '強敵' : '';
      route.art = adopted
        ? '<img class="nc-field-enemy nc-field-enemy-img" data-adopted-art="' + esc(adopted.key) + '" src="' + adopted.url + '" alt="" aria-hidden="true" decoding="async">'
        : '<svg class="nc-field-enemy" viewBox="0 0 72 68" aria-hidden="true">' + shapes[shape] + '</svg>';
    }
    return route;
  });
  const party = expeditionParty(save);
  const footprint = streetFootprint(save, progress.location.id);
  const observation = progress.location.id === 'D1_STREET' ? (save.story?.results.NBO_SURVEY ?
    '瓦礫の先に石畳が続く。脇には殻を引きずった跡と、淡い灯が見える。' :
    '瓦礫が街道を塞いでいる。隙間から向こう側が見える。') : '';
  const contextHtml=(progress.pendingAcquisitions.length?'<p class="nc-advice">所持 '+save.ownership.ownedIds.length+' / 12体。身体の扱いは一つだけ選べます。選択後に前進・帰還ができます。</p>':'')+
    (progress.location.safe?'<p class="nc-advice">ここは安全点です。準備で回復・編成できます。移動や再読込だけでは回復しません。</p>':'');
  return AbyssDescentComponent.render({siteId:progress.location.id,location:progress.location.label,depth:progress.location.depth,safe:progress.location.safe,
    scenery:sceneryBanner(save),observation,
    party,routes,arrival: arrival?.label,
    area: { region: campaignMapRegion(progress.location.depth ?? 1)?.label ?? '', name: openingAreaName, progress: openingAreaProgressView(save), footprint },
    contextHtml,resultHtml,storyHtml,worldHtml:worldEntry(save, 'field')});
}

export function openingView(save: NecromanceSave, tab: Tab, values: Selections, notice: string, results=projectNecromanceResults(save), allowLegacyCampaign = false, highlightedSlot?: NecromanceEquipmentSlot, districtState?: string | DistrictBoardUiState, upgradeReport?: GearUpgradeReport) {
  const districtUi: DistrictBoardUiState | undefined = typeof districtState === 'string'
    ? { selectedTileId: districtState }
    : districtState;
  const commands = new Map<string, Operation>();
  const button: Button = (id, label, operation, reason = unavailable(save, operation, allowLegacyCampaign)) => {
    if (!reason) commands.set(id, operation);
    return `<div class="no-action"><button type="button" data-run="${id}" ${reason ? 'disabled aria-description="' + esc(reason) + '"' : ''}>${esc(label)}</button>${reason ? '<small>' + esc(reason) + '</small>' : ''}</div>`;
  };
  const progress = getNecromanceOpeningProgress(save);
  const campaign = save.campaign?.active ? projectNecromanceCampaign(save) : undefined;
  const board = getNecromanceOpeningBoard(save);
  const site = campaign?.label ?? board?.tiles.find(tile => tile.status === 'current')?.label ?? progress.location.label;
  const siteId = campaign ? 'CAMPAIGN_D' + campaign.depth : board?.areaId === 'OLD_SLUICE' ? 'OLD_SLUICE' : board?.areaId === 'OLD_TOWN_GUARDHOUSE' ? 'OLD_TOWN_GUARDHOUSE' : board?.areaId === 'BELL_TOWER_RUINS' ? 'BELL_TOWER_RUINS' : board?.areaId === 'COLLAPSED_BARRACKS' ? 'COLLAPSED_BARRACKS' : board?.areaId === 'INNER_OSSUARY' ? 'INNER_OSSUARY' : board?.areaId === 'EXECUTION_HALL' ? 'EXECUTION_HALL' : board?.areaId && isRegisteredDefinitionAreaId(board.areaId) ? board.areaId : progress.location.id;
  const story = projectNecromanceStory(save, 'HISTORY');
  const readEntry = story.entries.find(entry => entry.entryId === story.cursor?.entryId);
  const atScene = readEntry?.siteId === siteId && tab === (atDepartureHub(save) ? 'home' : 'explore');
  const cursor = story.cursor;
  let content: string;
  let primaryAction: PrimaryAction | undefined;
  const facility = Object.hasOwn(facilityTitles, values.prepCategory) ? values.prepCategory as Facility : 'directory';

  if (cursor && readEntry && (atScene || tab === 'quests' && values.questCategory !== 'results')) {
    const scenery = atScene ? sceneryBanner(save) + openingHeroPortrait(save) : '';
    const pageIndex = cursor.pageIndex;
    const storyActions = `<div class="nc-story-controls">
      ${button('close-story', tab === 'quests' ? '一覧へ戻る' : '閉じる', { kind: 'STORY_CLOSE' })}
      ${button('next-story', pageIndex + 1 < readEntry.pages.length ? '話を続ける' : '読み終える', { kind: 'STORY_NEXT' })}
    </div>`;
    return { site, commands, primaryAction, storyActions,
      html: `<main class="no-stage nb-zero-stage" data-screen="${tab}" data-dialogue-view="${atScene ? 'scene' : 'record'}">
        <h1 class="nb-stage-title" tabindex="-1">${esc(readEntry.title)}</h1>
        ${notice ? `<div role="status" class="no-notice">${esc(notice)}</div>` : ''}
        ${storyConversation(readEntry, pageIndex, scenery)}
      </main>` };
  }

  const failed=save.combat?.phase==='SETTLED'&&['DEFEAT','RETREAT'].includes(save.combat.outcome??'');
  const recovery=failed&&['home','explore'].includes(tab)?`<section class="nc-recovery" aria-label="再挑戦の準備">
    <h2>${save.combat!.outcome==='DEFEAT'?'敗北後の立て直し':'撤退後の立て直し'}</h2>
    <p>現在地：${esc(site)} / ${save.expedition.location==='SAFE'?'安全点':'遠征中'}。${hasNecromanceCycleRewards(save.rules.rulesetVersion) ? '拠点に着くとHPとSPが回復します。' : '帰還・再読込だけでは回復しません。'}</p>
    <p>所持死霊 ${save.ownership.ownedIds.length}体 / ${save.inventory.wallet.col} Col。個体と育成は保存されています。</p>
    ${stats(save,save.identity.protagonistId)}
    <p>${save.expedition.location==='SAFE'?'回復・必要な再構成と準備を済ませ、探索から再挑戦できます。':'戦闘から退いただけで、まだ遠征中です。安全点への帰還を選んでください。'}</p>
    ${controls(save.expedition.location==='FIELD'?button('recovery-return','帰還して準備する',{kind:save.campaign?.active?'CAMPAIGN_RETURN':'RETURN'}):
      '<button type="button" data-recovery-go="recovery">回復・再構成を確認</button>',
      '<button type="button" data-recovery-go="training">技と準備を見直す</button>')}
    </section>`:'';
  const bindingResult = tab === 'explore' && results.lastBattle ? bindingResultView(results.lastBattle, save) : '';

  switch (tab) {
    case 'roster': {
      content = roster(save, values, button);
      if (values.returnToMap && atDepartureHub(save)) primaryAction = { id: 'primary-back-to-map', label: 'マップへ戻る', tab: 'explore' };
      else if (values.prepReturnToResult) primaryAction = { id: 'primary-results', label: '冒険の成果へ戻る', tab: 'quests' };
      break;
    }
    case 'tactics': {
      content = tacticsView(save, values, button);
      break;
    }
    case 'prep': {
      content = preparation(save, values, button, facility, highlightedSlot, upgradeReport);
      if (facility === 'recovery') {
        primaryAction = { id: 'primary-recover', label: '主人公と死霊を全回復', operation: { kind: 'RECOVER' } };
      } else if (values.returnToMap && atDepartureHub(save)) {
        primaryAction = { id: 'primary-back-to-map', label: 'マップへ戻る', tab: 'explore' };
      } else if (values.prepReturnToResult) {
        primaryAction = { id: 'primary-results', label: '冒険の成果へ戻る', tab: 'quests' };
      } else if (!atDepartureHub(save)) {
        primaryAction = { id: 'primary-explore-cta', label: '探索へ戻る', tab: 'explore' };
      }
      break;
    }
    case 'quests': {
      content = quests(save, values, button, results, story, allowLegacyCampaign);
      break;
    }
    case 'explore': {
      if (atDepartureHub(save)) {
        const map = departureMap(save, values, allowLegacyCampaign);
        content = map.html;
        primaryAction = map.primaryAction;
        break;
      }
      const pendingBody = progress.pendingAcquisitions[0];
      const lastBattle = results.lastBattle;
      const settlementCtx = districtUi?.settlement && lastBattle && districtUi.settlement.battleId === lastBattle.id
        ? districtUi.settlement
        : undefined;
      const hasBody = Boolean(pendingBody && lastBattle?.body?.opportunityId === pendingBody.opportunityId);
      const settlementPlan = classifyBattleOutcome(lastBattle, { hasPendingBody: hasBody, firstClear: settlementCtx?.firstClear });
      if (lastBattle && (hasBody || (settlementCtx && settlementPlan.showPanel))) {
        const blocked = save.world?.manualPause ? '冒険を再開してから選べます。' : '';
        const actions = hasBody && pendingBody ? pendingBody.choices.map(bodyChoice => {
          const label = bodyChoice === 'ACQUIRE'
            ? (pendingBody.bindingChanceBps === 10000
              ? '死霊化（確定）'
              : pendingBody.bindingChanceBps !== undefined
                ? `死霊化 ${pendingBody.bindingChanceBps / 100}%`
                : bodyChoiceLabels.ACQUIRE)
            : bodyChoice === 'MATERIAL'
              ? `${bodyChoiceLabels.MATERIAL} +${executionTuning.materialPerBody}`
              : bodyChoiceLabels.PASS;
          const btnClass = bodyChoice === 'ACQUIRE'
            ? 'nc-s2-btn-primary nc-settlement-btn-bind'
            : bodyChoice === 'MATERIAL'
              ? 'nc-s2-btn-secondary nc-settlement-btn-material'
              : 'nc-settlement-btn-pass';
          const operation = { kind: 'ACQUIRE', opportunityId: pendingBody.opportunityId, choice: bodyChoice } as const;
          if (campaign) return button('campaign-body-' + bodyChoice, label, operation, blocked);
          const id = pendingBody.opportunityId + '_' + bodyChoice;
          return '<button type="button" class="' + btnClass + '" data-route-choice="' + esc(id) + '" data-choice-kind="身体の扱い"' +
            (blocked ? ' disabled aria-description="' + esc(blocked) + '"' : '') + '>' + esc(label) + '</button>';
        }).join('') : '';
        content = battleSettlementView(lastBattle, save, actions, hasBody ? pendingBody?.bindingChanceBps : undefined, {
          firstClear: settlementCtx?.firstClear,
          growthLines: settlementCtx?.growthLines,
          paused: Boolean(save.world?.manualPause),
          protectionReason: hasBody ? settlementCtx?.protectionReason : undefined,
        });
        break;
      }
      content = exploration(save, button, results, localStory(story, siteId, button), allowLegacyCampaign, districtUi, { notice, bindingResult, recovery });
      if (!allowLegacyCampaign && save.campaign?.active && !pendingBody) {
        primaryAction = { id: 'primary-return-home', label: '拠点へ帰還する', operation: { kind: 'CAMPAIGN_RETURN' } };
      }
      break;
    }
    case 'home': {
      const away = !atDepartureHub(save);
      const returnAction: Operation = save.campaign?.active ? { kind: 'CAMPAIGN_RETURN' } : { kind: 'RETURN' };
      const returnReason = away ? unavailable(save, returnAction, allowLegacyCampaign) : '';
      const heroId = save.identity.protagonistId;
      const heroRes = save.inventory.resourcesByOwner[heroId];
      const heroMax = actorStats(save, heroId);
      const heroLevel = save.progression.hero.level;
      const levelCap = necromanceEffectiveLevelCap(save);
      const lastJourney = results.journeys.at(-1);
      const regionClear = getNecromanceRegionClear(save);
      const regionClearBanner = regionClear ? `<section class="nc-s2-card nc-region-clear-banner" data-region-cleared="${esc(regionClear.regionId)}" aria-label="地域の制覇記録">
        <small class="nc-s2-eyebrow">地域制覇</small>
        <h2 style="margin:2px 0 4px;font-size:0.96rem;font-family:var(--s2-mincho)">${esc(regionClear.regionLabel)}を制覇した</h2>
        <p class="nc-s2-empty-note">執行の間で深淵執行者を退け、${esc(regionClear.regionLabel)}の制覇を記録しました。</p>
      </section>` : '';
      const deploymentUnlockBanner = !away && lastJourney?.deploymentUnlocked ? `<section class="nc-s2-card nc-s2-unlock-banner" data-home-deployment-unlock="${lastJourney.deploymentUnlocked}" role="status" aria-label="死霊枠の解禁">
        <p>隊を率いる資格を得た。死霊の編成枠が <strong>${lastJourney.deploymentUnlocked}体</strong> に増えました。</p>
        <button type="button" data-tab="roster">編成へ</button>
      </section>` : '';
      const allRequests = getNecromanceOpeningRequests(save);
      const availRequests = allRequests.filter(request => request.status === 'AVAILABLE');
      const acceptedRequests = allRequests.filter(request => request.status === 'ACCEPTED');
      const trackedPool = [...acceptedRequests, ...availRequests];
      const trackedRequests = trackedPool.slice(0, 2);
      const overflowRequests = trackedPool.length - trackedRequests.length;
      const departureDestIds = trackedRequests.length && !away
        ? new Set(explorationChoices(save, allowLegacyCampaign).filter(isDepartureDestination).map(choice => choice.id))
        : new Set<string>();
      const requestSummaryHtml = trackedRequests.length
        ? `<div class="nc-hub-request-strip" aria-label="追跡中の依頼">${trackedRequests.map(req => {
          const isAvail = req.status === 'AVAILABLE';
          const destId = questDestinationId(req.areaId);
          const canGo = req.destinationAvailable && departureDestIds.has(destId);
          const goControl = canGo
            ? `<button type="button" class="nc-hub-request-go" data-request-map="${esc(destId)}" aria-label="${esc(req.title)}の行き先（${esc(req.areaLabel)}）へ行く">行く</button>`
            : `<span class="nc-hub-request-blocked" data-request-map-blocked="${esc(req.id)}">${esc(req.destinationUnlockText ?? `${req.areaLabel}への道が開くと行ける`)}</span>`;
          return `<div class="nc-hub-request-banner ${isAvail ? 'is-available' : 'is-accepted'}${canGo ? '' : ' is-dest-locked'}" data-hub-request-status="${req.status}" data-hub-request-id="${esc(req.id)}">
            <button type="button" class="nc-hub-request-main" data-request-journal="${esc(req.id)}">
              <span class="nc-hub-request-head">
                <small class="nc-hub-request-tag ${isAvail ? 'is-available' : 'is-accepted'}">${isAvail ? '<span class="nc-q-new-bang" aria-hidden="true">!</span><span class="nc-q-new-dot" aria-hidden="true"></span>受けられる' : '進行中'}</small>
                ${req.kind === 'ELITE_HUNT' ? questKindIconSvg(req.kind) : ''}
                <strong>${esc(req.title)}</strong>
              </span>
              <small class="nc-hub-request-progress">${esc(req.objectiveText)}</small>
            </button>
            ${goControl}
          </div>`;
        }).join('')}${overflowRequests > 0 ? `<button type="button" class="nc-hub-request-more" data-tab="quests">依頼帳にあと${overflowRequests}件</button>` : ''}</div>`
        : '';
      const homeProgress = resolveHomeProgressInfo(save, site, allowLegacyCampaign);
      const canResume = homeProgress.canResume || Boolean(save.campaign?.active);
      const departureDestinations = away ? [] : explorationChoices(save, allowLegacyCampaign).filter(isDepartureDestination);
      const firstDepartureDirect = !away && !canResume && departureDestinations.length === 1
        && (departureDestinations[0].id === 'begin' || departureDestinations[0].id === 'D1_ENTRY')
        && !save.story?.results.NBO_RETURN;
      const awayNotice = away ? `<section class="nc-s2-card nc-s2-away-notice" data-home-away-notice aria-label="遠征中の案内">
        <h2 class="nc-s2-away-title">現在は遠征中です</h2>
        <p class="nc-s2-empty-note">帰還はまだ確定していません。${returnReason ? ' ' + esc(returnReason) : ''}</p>
      </section>` : '';
      content = `<section class="nc-home nc-s2-screen" data-s2-screen="home" aria-label="拠点での準備">
        ${s2Header({
          eyebrow: '拠点 · ホーム',
          title: '魔界縁辺の拠点',
          leadingIcon: 'camp',
          metaHtml: `<span>所持金</span><strong>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</strong>`,
        })}
        <article class="nc-s2-card nc-s2-home-hero" data-home-hero>
          <div class="nc-s2-home-scene" data-scene-theme="${openingScene(save)}">
            <img class="nc-s2-home-scene-bg" src="${homeProgress.bg.url}" alt="" aria-hidden="true" decoding="async">
            <div class="nc-s2-home-scene-scrim" aria-hidden="true"></div>
            ${s2HeroArtImg('nc-s2-home-hero-art')}
          </div>
          <div class="nc-s2-home-status">
            <div class="nc-s2-home-identity">
              <div class="nc-s2-home-name-row">
                <strong>${esc(save.identity.name)}</strong>
                <span class="nc-s2-home-lv" data-hero-level="${heroLevel}">${esc(s2LevelText(heroLevel, levelCap))}</span>
              </div>
              <span class="nc-s2-home-sub">墓灯の旅人 · 死霊術 Lv.${save.progression.necromancy.level}</span>
            </div>
            <div class="nc-s2-home-meters">
              ${s2Meter('hp', heroRes.hp, heroMax.maxHp, '主人公のHP')}
              ${s2Meter('sp', heroRes.sp, heroMax.maxSp, '主人公のSP')}
            </div>
          </div>
        </article>
        ${awayNotice}
        ${deploymentUnlockBanner}
        ${values.mapNotice ? `<p class="nc-s2-card" role="status">${esc(values.mapNotice)}</p>` : ''}
        ${regionClearBanner}
        ${renderHomePreparationGrid(save, availRequests.length > 0, acceptedRequests.length, availRequests.length)}
        <article class="nc-s2-card nc-s2-progress-card" data-home-progress>
          <div class="nc-s2-progress-thumb" aria-hidden="true">
            <img src="${homeProgress.bg.url}" alt="" decoding="async">
          </div>
          <div class="nc-s2-progress-body">
            <span class="nc-s2-progress-eyebrow">${esc(homeProgress.eyebrow)}</span>
            <strong class="nc-s2-progress-title">${esc(homeProgress.title)}</strong>
            <p class="nc-s2-progress-desc">${esc(homeProgress.desc)}</p>
          </div>
        </article>
        <div class="nc-s2-footer-actions" data-home-footer-actions>
          <button type="button" class="nc-s2-btn-secondary" data-tab="explore" data-hub-action="descent">${s2Icon('map')}<span>魔界の地図</span></button>
          ${canResume
            ? '<button type="button" class="nc-s2-btn-primary" data-tab="explore" data-home-resume="true">探索を再開</button>'
            : `<button type="button" class="nc-s2-btn-primary" data-tab="explore" data-hub-action="depart"${firstDepartureDirect ? ' data-depart-direct="D1_ENTRY"' : ''}>${firstDepartureDirect ? '崩落街道へ出発' : '冒険に出る'}</button>`}
        </div>
        ${renderHomeSubFacilities(save)}
        ${requestSummaryHtml}
        ${lastJourney && !away ? journeyResultCard(lastJourney) : ''}
        ${!away && save.rules.rulesetVersion === NECROMANCE_SUPPLY_CONTACT_VERSION ? button('upgrade-cycle', '冒険の最新版へ切り替える', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION }) : ''}
        ${!away ? localStory(story, siteId, button) : ''}
      </section>`;
      primaryAction = away ? { id: 'primary-return-home', label: '拠点へ帰還する', operation: returnAction,
        disabled: Boolean(returnReason), reason: returnReason } : undefined;
      break;
    }
  }

  const showingSettlement = tab === 'explore' && content.includes('data-battle-settlement');
  const activeJourney = tab === 'quests' && values.questCategory === 'results'
    ? (results.journeys.find(j => j.id === values.journeyResult) ?? results.journeys.at(-1))
    : undefined;
  const showingJourney = Boolean(activeJourney);
  const showingInProgressJourney = activeJourney?.status === 'IN_PROGRESS';
  const fixedDistrict = tab === 'explore' && content.includes('data-district-fixed');
  const usesS2Header = fixedDistrict || showingSettlement || (tab === 'explore' && atDepartureHub(save)) ||
    (tab === 'quests' && values.questCategory !== 'story' && values.questCategory !== 'results') || tab === 'home' || tab === 'roster' || tab === 'tactics' ||
    (tab === 'quests' && values.questCategory === 'results') ||
    (tab === 'prep' && (facility === 'equipment' || facility === 'forge' || facility === 'shop')) ||
    (tab === 'prep' && (facility === 'training' || facility === 'loadout') && hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion));
  const compactStageTitle = showingSettlement;
  const returnOnHome = tab === 'home' && atDepartureHub(save) && results.journeys.length > 0 && notice.startsWith('拠点へ帰還しました。');
  const redundantStage3Notice =
    (tab === 'prep' && facility === 'equipment' && values.gearView === 'enhance-result' && (notice.includes('強化しました') || notice.includes('作り直しました'))) ||
    (tab === 'prep' && facility === 'shop' && Boolean(values.lastBoughtItemId || values.lastBoughtMedicine) && (notice.includes('購入しました') || notice.includes('買いました')));
  const visibleNotice = returnOnHome || redundantStage3Notice || showingJourney && notice.startsWith('拠点へ帰還しました。') || showingSettlement ? '' : notice;

  // primaryAction のコマンド登録
  if (primaryAction?.operation) {
    const reason = unavailable(save, primaryAction.operation, allowLegacyCampaign);
    if (reason) { primaryAction.disabled = true; primaryAction.reason = reason; }
    else commands.set(primaryAction.id, primaryAction.operation);
  }

  const fullMapHtml = tab === 'explore' && !atDepartureHub(save) && !save.campaign?.active &&
    !showingSettlement && board?.current && districtUi?.fullMapOpen
    ? openingDistrictFullMap(board, Boolean(save.world?.manualPause), districtUi.fullMapSelectedId, districtQuestEntrances(save, board))
    : '';

  return {
    site,
    commands,
    primaryAction,
    fullMapHtml,
    showingSettlement,
    html: `<main class="no-stage nb-zero-stage" data-screen="${tab}"${fixedDistrict ? ' data-mobile-district' : ''}${showingSettlement ? ' data-settlement-active="true"' : ''}${tab === 'prep' ? ` data-prep-view="${facility}"` : ''}>
      ${fixedDistrict ? '<h1 class="nb-visually-hidden" tabindex="-1">探索</h1>' : showingSettlement ? '<h1 class="nb-visually-hidden" tabindex="-1">戦闘結果</h1>' : ''}
      ${usesS2Header ? '' : `<header class="nb-stage-header ${compactStageTitle ? 'nb-visually-hidden' : ''}">
        ${tab === 'prep' || showingJourney || tab === 'explore' && atDepartureHub(save) ? '' : `<small class="nb-stage-badge">${tabs[tab]}</small>`}
        <h1 tabindex="-1" class="nb-stage-title">${showingJourney ? (showingInProgressJourney ? '冒険の記録' : '帰還精算') : tab === 'prep' ? (hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) && facility === 'loadout' ? '技' : facilityTitles[facility]) : tab === 'explore' && atDepartureHub(save) ? 'マップ' : esc(site)}</h1>
        ${tab === 'prep' ? facilityNavigation(facility, atDepartureHub(save), hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion)) : ''}
      </header>`}
      <div role="status" class="no-notice" ${visibleNotice && !fixedDistrict ? '' : 'hidden'}>${esc(visibleNotice)}</div>
      ${fixedDistrict ? '' : bindingResult}
      ${tab !== 'home' && !fixedDistrict ? recovery : ''}
      ${content}
      ${tab === 'home' ? recovery : ''}
    </main>`,
  };
}
