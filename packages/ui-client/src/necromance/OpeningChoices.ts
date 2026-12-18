import { NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, getRegisteredRegions, isDefinitionAreaEnabledForVersion } from '@necromance/cardinal-engine';
import { NecromanceOpeningRules, NecromanceRules, necromanceCombatTuning, isNecromanceSupplyContactVersion, hasNecromanceCycleRewards,
  NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_REQUEST_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION, necromanceOldSluiceAreaRules,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION, necromanceOldTownGuardhouseAreaRules,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION, necromanceBellTowerRuinsAreaRules,
  NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION, necromanceCollapsedBarracksAreaRules,
  NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION, necromanceInnerOssuaryAreaRules,
  NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION, necromanceExecutionHallAreaRules,
  NECROMANCE_EQUIPMENT_CYCLE_VERSION, isNecromanceCampaignVersion, hasNecromanceGuardhouseCampaign,
  campaignCycleVersionFor, canUpgradeNecromanceCampaign } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, getDefinitionRegionAreaStatus, getNecromanceBellTowerRuinsStatus, getNecromanceCollapsedBarracksStatus, getNecromanceExecutionHallStatus, getNecromanceInnerOssuaryStatus, getNecromanceOldSluiceStatus, getNecromanceOldTownGuardhouseStatus, getNecromanceOpeningBoard, getNecromanceOpeningProgress, getNecromanceRegionClear, hasNecromanceOpeningBoard, hasNecromanceOpeningFlow,
  projectNecromanceCampaign } from '@necromance/core-runtime';
import type { OpeningSiteId } from '@necromance/cardinal-engine';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';

export const legacyCampaignStorageKey = 'necromance-dev-legacy-campaign';

export function trialRestrictionReason(operation: Operation | undefined, allowLegacyCampaign = false): string {
  if (allowLegacyCampaign || !operation) return '';
  if (operation.kind === 'CAMPAIGN_ENTER') {
    return 'この試遊版では深度1のエリアのみ出撃できます。旧連絡路への出発・再開は制限されています。';
  }
  if (operation.kind === 'CAMPAIGN_DESCEND') {
    return 'この試遊版では深度2以降への移動は制限されています。進行と所持品を保ったまま拠点へ帰還できます。';
  }
  if (operation.kind === 'CAMPAIGN_SURVEY' || operation.kind === 'CAMPAIGN_HUNT' ||
      operation.kind === 'CAMPAIGN_CONTACT' || operation.kind === 'CAMPAIGN_CONFRONT' ||
      operation.kind === 'CAMPAIGN_REFIT') {
    return 'この試遊版では旧連絡路の探索は制限されています。進行と所持品を保ったまま拠点へ帰還できます。';
  }
  if (operation.kind === 'UPGRADE_EXECUTION' &&
      isNecromanceCampaignVersion(operation.rulesetVersion) &&
      operation.rulesetVersion !== NECROMANCE_EQUIPMENT_CYCLE_VERSION &&
      !hasNecromanceGuardhouseCampaign(operation.rulesetVersion)) {
    return 'この試遊版では旧連絡路への切り替えは制限されています。';
  }
  return '';
}

const producerId = 'OPENING_UI';
const openingSites = NecromanceOpeningRules.snapshot();
export const openingAreaName = '崩落街道';
const areaMilestones = ['NBO_FIRST', 'NBO_SURVEY', 'NBO_SHELL', 'NBO_WISP', 'NBO_PASSAGE'] as const;
const streetSurvey = NecromanceOpeningRules.investigation('SURVEY_STREET');
const surveyFacts = new Set<string>(NecromanceOpeningRules.event(streetSurvey.eventId).grants);
const streetSites = new Set<OpeningSiteId>([streetSurvey.siteId, ...openingSites.edges.flatMap(edge => {
  if (!surveyFacts.has(edge.requiresFact)) return [];
  if (edge.a === streetSurvey.siteId) return [edge.b];
  if (edge.b === streetSurvey.siteId) return [edge.a];
  return [];
})]);

export function openingAreaProgress(save: NecromanceSave) {
  const board = getNecromanceOpeningBoard(save);
  if (board) return { done: Math.min(board.clues.length, board.requiredClues), total: board.requiredClues };
  return { done: areaMilestones.filter(event => save.story?.results[event]).length, total: areaMilestones.length };
}

export function streetFootprint(save: NecromanceSave, site: OpeningSiteId) {
  if (!save.story?.results[streetSurvey.eventId] || !streetSites.has(site)) return undefined;
  const visited = new Set(save.expedition.visitedSiteIds);
  return { done: [...streetSites].filter(id => visited.has(id)).length, total: streetSites.size };
}

export function openingArrival(save: NecromanceSave) {
  const events = save.events.outbox;
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index];
    if (event.kind !== 'ROUTE_REACHED') continue;
    if (event.payload.destinationId === save.expedition.siteId) {
      return openingSites.sites.find(site => site.id === event.payload.from);
    }
    break;
  }
  return undefined;
}

export function openingReturnStops(save: NecromanceSave) {
  const current = save.expedition.siteId;
  if (!current || current === 'B0') return [];
  const visited = new Set(save.expedition.visitedSiteIds);
  const seen = new Set<OpeningSiteId>([current]);
  const queue: { site: OpeningSiteId; stops: OpeningSiteId[] }[] = [{ site: current, stops: [] }];
  for (const { site, stops } of queue) {
    if (site === 'B0') return stops.map(id => NecromanceOpeningRules.site(id).label);
    for (const edge of openingSites.edges) {
      const next = edge.a === site ? edge.b : edge.b === site ? edge.a : null;
      if (!next || !save.story?.facts[edge.requiresFact] || !visited.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push({ site: next, stops: [...stops, next] });
    }
  }
  return [];
}
export const individualNumber = (save: NecromanceSave, id: string) => '#' + String(save.ownership.ownedIds.indexOf(id) + 1).padStart(2, '0');

export function openingCommand(save: NecromanceSave, operation: Operation) {
  const actionSeq = (save.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
  return { producerId, actionSeq, commandId: (save.openingProgress ? 'E' + (save.receipts.base?.epoch ?? 0) + '_' : '') + producerId + '_' + actionSeq, expectedRevision: save.revision, operation };
}

const errors: Record<string, string> = {
  SAFE_POINT_REQUIRED: '安全点で操作できます。',
  RECONSTRUCTION_REQUIRED: '離散した死霊を再構成するか、出撃から外してください。',
  RECOVERY_REQUIRED: '出発する前に主人公を回復してください。',
  GROWTH_REQUIRED: '勇者と死霊術の両方が Lv.' + necromanceCombatTuning.learnedMinimumLevel + ' に達すると学べます。',
  ACQUISITION_CHOICE_REQUIRED: '先に残された身体の扱いを選んでください。',
  INVALID_FORMATION: '出撃枠の上限を超えています。',
  RETURN_ROUTE_UNKNOWN: '拠点へ続く帰還経路を確かめてください。',
  OPENING_REQUEST_REQUIRES_BASE: '拠点で依頼を受注できます。',
  OPENING_REQUEST_UNAVAILABLE: '今はこの依頼を受注できません。',
  OPENING_AREA_UNAVAILABLE: 'このエリアにはまだ出発できません。',
  UNSUPPORTED_AREA_BOARD_VERSION: 'この盤面版には対応していません。',
  DUPLICATE_LOADOUT: '別の枠に装着されています。元の枠を先に空けてください。',
  WORLD_MANUALLY_PAUSED: '「中断中」から冒険を再開してください。',
  WORLD_READING_PAUSED: '読んでいる物語を閉じてください。',
  WORLD_HIDDEN_PAUSED: '画面を表示してから操作してください。',
  WORLD_UPGRADE_REQUIRES_B0: '縁辺の拠点へ帰還してから世界時計へ切り替えてください。',
  CAMPAIGN_OPENING_RETURN_REQUIRED: '序盤の調査を終え、縁辺の拠点に帰還してください。',
  CAMPAIGN_PASSAGE_UNCONFIRMED: '下り道を調べると進めます。',
  SUPPLY_CONTACT_UNAVAILABLE: 'いま聞ける報告はありません。',
  SUPPLY_TRADE_UNAVAILABLE: '補給隊の報告を読んだ後、縁辺の拠点で取引できます。',
  SUPPLY_MEDICINE_SOLD_OUT: '携行薬は売り切れです。',
  SUPPLY_MEDICINE_REQUIRED: '携行薬を持っていません。',
  SUPPLY_INSUFFICIENT_COL: '所持金が足りません。',
  SUPPLY_TREATMENT_UNAVAILABLE: '遠征中、戦闘の合間に負傷した主人公に使えます。',
  OPTIONAL_CLAIM_UNAVAILABLE: '今は共有の回収場へ向かえません。',
  NO_NEW_SUPPLY_REPORT: '新しい報告はありません。',
  STORAGE_CONFLICT: '別のタブで進行が更新されました。',
  STORE_STOPPED: '保存を読み直してください。',
  EQUIPMENT_SYSTEM_REQUIRED: '武具システムに対応していません。',
  EQUIPMENT_NOT_FOUND: '指定された装備が見つかりません。',
  EQUIPMENT_EQUIPPED_PROTECTED: '装着中の装備は分解できません。',
  EQUIPMENT_MAX_PLUS: '強化上限に達しています。',
  EQUIPMENT_INVENTORY_FULL: '武具の所持上限（25点）に達しています。鍛冶で分解して空きを作ってください。',
  SHOP_REQUIRES_BASE: '縁辺の拠点へ帰還すると店で購入できます。',
  SHOP_SLOT_LOCKED: 'この部位はまだ店に並んでいません。対応するボスを倒すと解放されます。',
  INVALID_EQUIPMENT_SLOT: '装備部位の指定が正しくありません。',
  INVALID_EQUIPMENT_ARCHETYPE: '装備の型の指定が正しくありません。',
  INSUFFICIENT_COL: '所持金が足りません。',
  INSUFFICIENT_REMNANTS: '研究残滓が足りません。',
  LINK_POINTS_MISMATCH: '連結補正の配分が正しくありません。',
  EQUIPMENT_SLOT_MISMATCH: '装備枠が一致しません。',
};
export const diagnostic = (error: unknown) => (error as { diagnostic?: { code?: string } })?.diagnostic?.code ?? '';
export const openingError = (error: unknown) => errors[diagnostic(error)] ?? '操作を確定できませんでした。状態を確認してください。';

export function unavailable(save: NecromanceSave, operation: Operation, allowLegacyCampaign = false) {
  const restricted = trialRestrictionReason(operation, allowLegacyCampaign);
  if (restricted) return restricted;
  try {
    applyNecromanceCommand(save, openingCommand(save, operation));
    return '';
  } catch (error) {
    return openingError(error);
  }
}

const milestones = [
  ['NBO_BEGIN', '旅の目的を確かめる'],
  ['NBO_EDGE', '王都の入口へ向かう'],
  ['NBO_FIRST', '入口の魔狼を退ける'],
  ['NBO_DECIDE', '残された身体の扱いを決める'],
  ['NBO_PREPARE', '街道の退避場所を確保する'],
  ['NBO_SURVEY', '崩落した街道を調べる'],
  ['NBO_GUARDIAN', '街道の奥の番獣を退ける'],
  ['NBO_REMNANT', '亡骸を調べる'],
  ['NBO_BANDIT', '周囲を見渡す'],
  ['NBO_PASSAGE', '街道の先を確かめる'],
  ['NBO_RETURN', '縁辺の拠点へ帰る'],
] as const;
export function objective(save: NecromanceSave, allowLegacyCampaign = false) {
  const board = getNecromanceOpeningBoard(save);
  const regionClear = getNecromanceRegionClear(save);
  if (board?.unitedFlow) {
    if (regionClear && save.expedition.siteId === 'B0') return `${regionClear.regionLabel}を制覇済み。拠点で準備を整え、各エリアを再訪できます。`;
    if (save.story?.results.NBO_RETURN && save.expedition.siteId === 'B0') return 'マップから次のエリアを選ぶ。';
    if (board.current === 'deepest' && board.cleared) return '街道出口から拠点へ帰還する。';
    if (!save.story?.results.NBO_EDGE) return '崩落街道へ出発する。';
  }
  if (save.story?.results.NBO_PREPARE && !save.story.results.NBO_GUARDIAN && board?.unlocked === false) {
    if ('growthGate' in board && board.growthGate && board.allClues) return '戦闘で勇者の累積XPを上げ、最奥への道を開く。';
    return '別々の道で最奥への手掛かりを集める';
  }
  return milestones.find(([id]) => !save.story!.results[id])?.[1] ??
  (save.expedition.siteId !== 'B0' ? '序盤の調査は完了。帰還して次の地域への準備を整えられます。' :
    !allowLegacyCampaign ? (getNecromanceOldSluiceStatus(save).available ? 'マップから深度1のエリアを選ぶ。' : 'マップから崩落街道を選ぶ。') :
    save.campaign ? '確保した連絡路の深度 ' + save.campaign.connectedThrough + ' から探索を再開する。' : '幽霊都市への連絡路を開く。');
}
export const completedObjectives = (save: NecromanceSave) =>
  [...milestones, ['NBO_SHELL', '殻の跡が続く横道を調べた'], ['NBO_WISP', '灯の浮かぶ回廊を調べた']]
    .filter(([id]) => Boolean(save.story?.results[id]) && (!hasNecromanceOpeningFlow(save) || !['NBO_REMNANT', 'NBO_BANDIT', 'NBO_PASSAGE'].includes(id)))
    .map(([id, title]) => ({ id, title }));

export interface Choice {
  id: string;
  title: string;
  description: string;
  label: string;
  operation: Operation;
}

export const atDepartureHub = (save: NecromanceSave) => save.expedition.siteId === 'B0' && !save.campaign?.active;

export const isDepartureDestination = (choice: Choice) =>
  choice.operation.kind === 'OPENING_MOVE' || choice.operation.kind === 'OPENING_ENTER_AREA' || choice.operation.kind === 'CAMPAIGN_ENTER';

export function departureDestinationTitle(save: NecromanceSave, choice: Choice) {
  return choice.operation.kind === 'CAMPAIGN_ENTER' && save.campaign ?
    hasNecromanceOpeningFlow(save) && save.campaign.connectedThrough === 1 ? '幽霊都市への連絡路' :
      '連絡路 深度 ' + save.campaign.connectedThrough : choice.title;
}
const routes: Record<string, string> = {
  B0: '出発した拠点。回復や編成の見直しができます。',
  D1_ENTRY: '王都へ続く入口。魔狼の縄張りです。',
  D1_SAFE: '街道の安全点。回復、編成、訓練ができます。',
  D1_STREET: '街道を塞ぐ瓦礫。その先に道が続いています。',
  D1_SIDE_SHELL: '地面に硬い殻を引きずった跡。',
  D1_SIDE_WISP: '奥で淡い灯が揺れています。',
  D1_GATE: '石畳が王都の方へ延びています。',
};
const labels = { ACQUIRE: '死霊にする', MATERIAL: '素材を採る', PASS: '見送る' } as const;
const choiceNotes = { ACQUIRE: '残滓から新しい個体を結びます。費用なし。', MATERIAL: '研究素材を採ります。個体は増えません。', PASS: '何も採らずに先へ進みます。' } as const;

export function explorationChoices(save: NecromanceSave, allowLegacyCampaign = false): Choice[] {
  const view = getNecromanceOpeningProgress(save);
  if (view.pendingAcquisitions.length) {
    return view.pendingAcquisitions.flatMap(pending => {
      const body = save.ownership.opportunities.find(item => item.opportunityId === pending.opportunityId)!;
      return pending.choices.map(value => {
        const choice = value;
        return { id: pending.opportunityId + '_' + choice, title: labels[choice],
          description: NecromanceRules.species(body.speciesId).skeletonDefinition.nameJa + 'の身体。' + choiceNotes[choice],
          label: labels[choice], operation: { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice } };
      });
    });
  }
  if (view.canBegin) return [{ id: 'begin', title: '王都への旅', description: '旅を始めると、ここから王都の入口へ出発できます。', label: '王都への旅を始める', operation: { kind: 'OPENING_BEGIN' } }];
  const investigations = view.investigations.map(i => ({ id: i.id, title: i.label, description: '現在地で調査します。結果は依頼の記録に残ります。', label: i.id === 'SURVEY_STREET' ? '瓦礫を調べる' : i.label, operation: { kind: 'OPENING_INVESTIGATE', investigationId: i.id } } as const));
  const encounters = view.encounters.map(e => {
    const definition = NecromanceOpeningRules.encounter(e.id);
    const title = definition.origin === 'UNKNOWN' ? '番獣' : NecromanceRules.species(definition.speciesId).skeletonDefinition.nameJa;
    return { id: e.id, title,
      description: definition.origin === 'UNKNOWN' ? '強敵。事前に安全点で準備できます。' : '通常戦。勝利すると身体の扱いを選べます。',
      label: title + 'に近づく', operation: { kind: 'OPENING_ENCOUNTER', definitionId: e.id } } as const;
  });
  const moves = view.moves.map(site => ({
    id: site.id,
    title: site.label,
    description: routes[site.id],
    label: site.label + 'へ進む',
    operation: site.id === 'D1_ENTRY' && view.location.id === 'B0' && hasNecromanceOpeningBoard(save)
      ? { kind: 'OPENING_MOVE' as const, destinationId: site.id, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION }
      : { kind: 'OPENING_MOVE' as const, destinationId: site.id },
  }));
  if (view.location.id !== 'B0') moves.sort((a, b) => Number(b.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(b.id)) - Number(a.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(a.id)));
  const context: Choice[] = [];
  if (view.location.id === 'B0' && getNecromanceOldSluiceStatus(save).available) {
    context.push({
      id: necromanceOldSluiceAreaRules.id,
      title: necromanceOldSluiceAreaRules.label,
      description: '崩落街道の先にある古い水門。手前で強化素材を回収するか、奥の怨霊とボスへ挑めます。',
      label: necromanceOldSluiceAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceOldSluiceAreaRules.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION },
    });
  }
  if (view.location.id === 'B0' && getNecromanceOldTownGuardhouseStatus(save).available) {
    context.push({
      id: necromanceOldTownGuardhouseAreaRules.id,
      title: necromanceOldTownGuardhouseAreaRules.label,
      description: '旧水門跡の先にある旧市街の番所。見張り場の戦闘後、消耗に合わせて三つの進路を選べます。',
      label: necromanceOldTownGuardhouseAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceOldTownGuardhouseAreaRules.id, boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION },
    });
  }
  if (view.location.id === 'B0' && getNecromanceBellTowerRuinsStatus(save).available) {
    context.push({
      id: necromanceBellTowerRuinsAreaRules.id,
      title: necromanceBellTowerRuinsAreaRules.label,
      description: '旧市街の番所の先にある鐘楼跡。表と裏の経路で鐘の銘板を3枚集めると、頂上の中ボスへ挑めます。',
      label: necromanceBellTowerRuinsAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceBellTowerRuinsAreaRules.id, boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION },
    });
  }
  if (view.location.id === 'B0' && getNecromanceCollapsedBarracksStatus(save).available) {
    context.push({
      id: necromanceCollapsedBarracksAreaRules.id,
      title: necromanceCollapsedBarracksAreaRules.label,
      description: '鐘楼跡の先にある崩れた兵舎。警備当番表と詰所前の手掛かりをそろえると、骸骨隊長へ挑めます。',
      label: necromanceCollapsedBarracksAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceCollapsedBarracksAreaRules.id, boardVersion: NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION },
    });
  }
  if (view.location.id === 'B0' && getNecromanceInnerOssuaryStatus(save).available) {
    context.push({
      id: necromanceInnerOssuaryAreaRules.id,
      title: necromanceInnerOssuaryAreaRules.label,
      description: '崩れた兵舎の先にある王都内郭の納骨路。送り路の刻印と納骨門の手掛かりをそろえると、重殻蟲へ挑めます。',
      label: necromanceInnerOssuaryAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceInnerOssuaryAreaRules.id, boardVersion: NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION },
    });
  }
  if (view.location.id === 'B0' && getNecromanceExecutionHallStatus(save).available) {
    context.push({
      id: necromanceExecutionHallAreaRules.id,
      title: necromanceExecutionHallAreaRules.label,
      description: '王都内郭の納骨路の先にある執行の間。封印台で通行鍵を得て、地域ボス「深淵執行者」へ挑めます。',
      label: necromanceExecutionHallAreaRules.label + 'へ入る',
      operation: { kind: 'OPENING_ENTER_AREA', areaId: necromanceExecutionHallAreaRules.id, boardVersion: NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION },
    });
  }
  if (view.location.id === 'B0') {
    for (const entry of getRegisteredRegions()) {
      for (const areaId of entry.implementedAreaIds) {
        if (!isDefinitionAreaEnabledForVersion(areaId, save.rules.rulesetVersion)) continue;
        if (!getDefinitionRegionAreaStatus(save, entry.region.regionId, areaId).available) continue;
        const area = entry.areasById[areaId];
        context.push({
          id: area.areaId,
          title: area.label,
          description: area.texts.description,
          label: area.label + 'へ入る',
          operation: { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion },
        });
      }
    }
  }
  const board = getNecromanceOpeningBoard(save);
  for (const tile of board?.tiles ?? []) if (tile.status === 'open') context.push({
    id: 'board-' + tile.id, title: tile.label, description: '', label: tile.label + 'へ進む',
    operation: { kind: 'OPENING_BOARD_STEP', tileId: tile.id },
  });
  const targetVersion = save.rules.rulesetVersion === NECROMANCE_OPENING_BOSS_BREAK_VERSION
    ? NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION
    ? NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_VERSION
    ? NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION
    ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION
    ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION
    ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION
    : save.rules.rulesetVersion === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION
    ? NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION
    : campaignCycleVersionFor(save.rules.rulesetVersion);

  if (view.location.id !== 'B0') context.push({id:'return',title:'拠点へ帰還',label:'拠点へ帰還する',
    description:hasNecromanceCycleRewards(save.rules.rulesetVersion) ? '拠点に着くとHP・SPが回復します。' : '確かめた帰路を使って戻ります。帰還後は準備から回復できます。',operation:{kind:'RETURN'}});
  if (view.location.id === 'B0' && save.rules.rulesetVersion === NECROMANCE_OPENING_CYCLE_VERSION) {
    context.push({ id: 'board-enable', title: '区画タイル探索', label: '探索盤面を更新する',
      description: '切替前の保存を保管し、深度1の探索を区画タイル方式へ更新します。',
      operation: { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_REQUEST_VERSION } });
  }
  if (allowLegacyCampaign) {
    if (view.location.id === 'B0' && view.complete && isNecromanceSupplyContactVersion(save.rules.rulesetVersion)) {
      context.push({id:'campaign-enable',title:'幽霊都市への連絡路',label:'幽霊都市への連絡路を開く',
        description:'序盤の調査記録と個体を保ち、次の地域への経路を開きます。',operation:{kind:'UPGRADE_EXECUTION',rulesetVersion:targetVersion}});
    } else if (save.campaign && projectNecromanceCampaign(save).canEnter) {
      context.push({id:'campaign-enter',title:'前回の続きへ',label:'連絡路へ向かう',
        description:'接続済みの連絡路から冒険を再開します。',operation:{kind:'CAMPAIGN_ENTER'}});
      if (canUpgradeNecromanceCampaign(save.rules.rulesetVersion,targetVersion)) context.push({id:'campaign-update',
        title:'接続済みの物語を更新',label:'物語の最新版へ切り替える',description:'保存を保管して、対応する物語の経路へ更新します。',
        operation:{kind:'UPGRADE_EXECUTION',rulesetVersion:targetVersion}});
    }
  }
  return [...investigations, ...encounters, ...moves, ...context];
}

export function explorationKind(save: NecromanceSave, item: Choice) {
  const op=item.operation;
  if(op.kind==='OPENING_MOVE')return op.destinationId==='B0'?'帰路':op.destinationId.startsWith('D1_SIDE_')?'寄り道':'移動';
  if(op.kind==='OPENING_ENCOUNTER'){
    const e=NecromanceOpeningRules.encounter(op.definitionId);
    return e.eventId&&!save.story?.results[e.eventId]?'遭遇':'任意の再戦';
  }
  if(op.kind==='OPENING_INVESTIGATE')return '調査';
  if(op.kind==='ACQUIRE')return '身体の扱い';
  if(op.kind==='RETURN')return '帰還';
  if(op.kind==='OPENING_BEGIN')return '目的';
  if(op.kind==='UPGRADE_EXECUTION'||op.kind==='CAMPAIGN_ENTER')return '次の地域';
  return '報告・接触';
}

export function recommendedExplorationChoice(save: NecromanceSave, items=explorationChoices(save)) {
  if(getNecromanceOpeningProgress(save).pendingAcquisitions.length)return undefined;
  const done=(id:string)=>Boolean(save.story?.results[id]);
  const nextId=!done('NBO_BEGIN')?'begin':!done('NBO_EDGE')?'D1_ENTRY':!done('NBO_FIRST')?'NBO_ENCOUNTER_FIRST':
    !done('NBO_PREPARE')?'D1_SAFE':!done('NBO_SURVEY')?(items.some(i=>i.id==='SURVEY_STREET')?'SURVEY_STREET':'D1_STREET'):
    !done('NBO_GUARDIAN')?'NBO_ENCOUNTER_GUARDIAN':!done('NBO_REMNANT')?'OBSERVE_REMAINS':
    !done('NBO_BANDIT')?'LOOK_AROUND':!done('NBO_PASSAGE')?'CONFIRM_PASSAGE':!done('NBO_RETURN')?'return':
    save.expedition.siteId!=='B0'?'return':save.campaign?'campaign-enter':'campaign-enable';
  const direct=items.find(i=>i.id===nextId);
  if(direct)return direct;
  if(['NBO_ENCOUNTER_GUARDIAN','OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'].includes(nextId)) {
    const forward=items.find(i=>i.id==='D1_GATE');if(forward)return forward;
  }
  return items.find(i=>i.operation.kind==='OPENING_MOVE'&&i.operation.destinationId!=='B0'&&!i.operation.destinationId.startsWith('D1_SIDE_'));
}

export function explorationPreview(save:NecromanceSave, operation:Operation) {
  try {
    const after=applyNecromanceCommand(save,openingCommand(save,operation)).save;
    return {reason:'',ticks:save.world&&after.world&&!['OPENING_ENCOUNTER','CAMPAIGN_HUNT','CAMPAIGN_CONFRONT'].includes(operation.kind)
      ?after.world.tick-save.world.tick:null};
  }catch(error){return {reason:openingError(error),ticks:null};}
}
