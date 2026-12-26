import { journeyGrowth, journeyReceipts } from './ResultGrowthPresentation.js';
import {
  executionTuning,
  NecromanceRules,
  getRegisteredRegion,
  getRegisteredRegionArea,
  hasNecromanceBattleRedesignStage2,
  necromanceNewlyLearnedSkills,
  necromanceSkillSlotLimit,
} from '@necromance/cardinal-engine';
import type {
  NecromanceBattleResult,
  NecromanceJourneyResult,
  NecromanceResults,
  NecromanceSave,
  OpeningRequestView,
} from '@necromance/core-runtime';
import {
  equippedHeroAbilities,
  getNecromanceOpeningRequests,
  hasNecromanceOpeningFlow,
  projectNecromanceCampaign,
  projectNecromanceStory,
} from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { ItemComparisonComponent } from './components/ItemComparisonComponent.js';
import { atDepartureHub, completedObjectives, objective } from './OpeningChoices.js';
import { abilityName } from './TacticalBattle.js';
import { undeadRoleDetail, undeadRoleLabel } from './PreparationViews.js';
import { adoptedBattleBackgroundByKey, resolveBattleBackgroundByAreaId } from './BattleEnvCatalog.js';
import { equipmentIconImg } from './EquipmentIconCatalog.js';
import { finalDropCards } from './FinalVfx.js';
import { equipmentNameWithType, EQUIPMENT_RARITY_RANK, EQUIPMENT_RARITY_LABELS } from './EquipmentPresentation.js';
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

export const bodyChoiceLabels = { ACQUIRE: '死霊にする', MATERIAL: '素材を採る', PASS: '見送る' } as const;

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
  const hasEmptySlot = equippedCount < nextSlots;
  return `<div class="nc-skill-growth-notices" data-skill-growth-notices role="status">${learned.map(id => `<p data-skill-learned="${esc(id)}">${esc(abilityName(id))}を覚えた！</p>`).join('')}${slotGrew ? `<p data-skill-slot-grew="${nextSlots}">持っていける技が増えた！（${nextSlots}枠）</p>` : ''}${hasEmptySlot && learned.length ? `<p data-skill-equip-guide>空き枠があります。費用なしで装着できます。${go('training', '技を選んで装着する')}</p>` : ''}</div>`;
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

export function battleResultView(b: NecromanceBattleResult, save: NecromanceSave) {
  return `<details class="nc-battle-result" data-battle-result="${esc(b.id)}"><summary>直前の戦闘：${esc(battleResultText(b))}${masteryGain(b)}</summary>
    ${growth([b], save)}<p>戦闘のSP支出 ${b.spSpent} / 解決行動 ${b.actions}回。</p>
    ${bodies([b], save)}${drops([b], save)}${b.outcome === 'VICTORY' ? '<p>戦利品と成長は受け取り済みです。</p>' : ''}</details>`;
}

export function battleSettlementView(b: NecromanceBattleResult, save: NecromanceSave, actions: string, chanceBps?: number) {
  const species = NecromanceRules.species(b.body!.speciesId).skeletonDefinition.nameJa;
  const gateVictory = save.story?.encounters[b.encounterId]?.definitionId === 'ENC_FP_DEPTH_1_GATEKEEPER' &&
    b.outcome === 'VICTORY';
  const currentDrops = b.drops.filter(drop => !drop.autoDismantled);
  const loot = currentDrops.map(drop => equipmentNameWithType(drop.item)).join('、');
  const autoDismantledLoot = b.drops.filter(drop => drop.autoDismantled)
    .map(drop => `「${equipmentNameWithType(drop.item)}」は所持上限のため自動分解`).join('、');
  const chance = chanceBps === undefined
    ? ''
    : chanceBps === 10000 ? '<p data-binding-chance="10000">初めての死霊化は必ず成功します。</p>'
    : `<p data-binding-chance="${chanceBps}">死霊化の成功率 ${chanceBps / 100}%。失敗すると身体は失われます。</p>`;
  return `<section class="nc-battle-settlement" data-battle-settlement aria-label="戦利品と身体の扱い">
    <header><h2>勝利</h2><p>${gateVictory ? '底への門番 · ' : ''}${esc(species)}</p></header>
    ${gateVictory ? '<p>深度2への道が開いた。帰還後、魔界の地図から底なしの井戸町へ降りられる。</p>' : ''}
    <section aria-label="獲得した戦利品">
      <h3>戦利品${masteryGain(b)}</h3><p class="nc-settlement-rewards"><span>+${b.col} Col</span><span>+${b.xp} XP</span></p>
      ${skillGrowthNotices([b], save)}
      ${loot ? '<div class="nc-settlement-loot" data-final-drop-cards>' + finalDropCards(currentDrops) + '</div>' : ''}
      ${autoDismantledLoot ? '<p class="nc-settlement-loot" data-auto-dismantled-loot>' + esc(autoDismantledLoot) + '</p>' : ''}
      <details><summary>戦利品と成長の内訳</summary>${growth([b], save)}${drops([b], save)}</details>
    </section>
    <section aria-label="身体の扱い"><h3>身体の扱い <small>所持 ${save.ownership.ownedIds.length} / 12体</small></h3>
      ${chance}${save.ownership.ownedIds.length >= 1 ? (() => {
        const speciesId = b.body!.speciesId;
        const abilityId = NecromanceRules.species(speciesId).abilityId;
        return `<dl class="nc-settlement-compare" data-settlement-compare>
          <div><dt>死霊にする</dt><dd>${chanceBps === undefined ? '成功率は表示されません。' : chanceBps === 10000 ? '必ず成功します。' : `成功率 ${chanceBps / 100}%。失敗すると身体は失われます。`}
            固有技は${esc(abilityName(abilityId))}（役割：${esc(undeadRoleLabel(speciesId))}${undeadRoleDetail(speciesId) ? '。' + esc(undeadRoleDetail(speciesId)) : ''}）。</dd></div>
          <div><dt>素材を採る</dt><dd>研究残滓 +${executionTuning.materialPerBody}。研究残滓は武具の強化に使います。</dd></div>
          <div><dt>見送る</dt><dd>何も受け取りません。</dd></div>
        </dl>`;
      })() : ''}${save.ownership.ownedIds.length >= 12 ? '<p>所持枠がいっぱいです。</p>' : ''}
      <div class="nc-settlement-actions">${actions}</div>
    </section>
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
      <summary>報酬明細</summary>
      <div class="nc-s3-detail-body">
        ${jobs.map(g => `<p>${esc(g.label)} ★${g.before.rank} → ★${g.after.rank}　+${g.gain}pt　${esc(g.effect ?? '')}</p>`).join('')}
        ${unknown ? `<p>職の記録なし +${unknown}pt</p>` : ''}
        ${unlocks.length ? `<p>転職解放　${esc(unlocks.join('・'))}</p>` : ''}
    ${inProgress && bossDefeated ? `<p class="nc-s3-milestone-banner">${esc(areaLabel)}のボスを撃破した。拠点へ戻ると精算される。</p>` : ''}
    ${regionCleared ? `<p class="nc-s3-milestone-banner" data-result-region-clear="${esc(regionCleared.regionId)}">${esc(regionCleared.regionLabel)}を制覇しました。${esc(regionClearText ?? '深淵執行者を退け、この地域の踏破を記録しています。')}</p>` : ''}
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
