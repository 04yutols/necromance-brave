import { CardinalFloorScaler, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, campaignEntryRules, campaignFortRules, campaignTempleRules, campaignBasinRules, campaignGatewayRules, campaignForestRules, campaignCastleGateRules, campaignThroneApproachRules, NecromanceRules, NecromanceExecutionRules,
  hasNecromanceEquipmentSystem, necromanceSilhouette, NECROMANCE_EQUIPMENT_SLOTS, NecromanceEquipmentRules, necromanceEquipmentTuning, NecromanceOpeningRules, canUpgradeNecromanceCampaign } from '@necromance/cardinal-engine';
import type { NecromanceCore, NecromancePolicy, NecromanceEquipmentSlot, NecromanceEquipmentItem } from '@necromance/cardinal-engine';
import { actorStats, getNecromanceOpeningProgress, projectNecromanceStory, projectNecromanceWorld, projectNecromanceCampaign, necromanceLessons,
  actorStats18, projectNecromanceResults } from '@necromance/core-runtime';
import type { Loadout, NecromanceSave, Operation, NecromanceResults } from '@necromance/core-runtime';
import {battleResultView,journeyResultCard,resultHistoryView} from './ResultsView.js';
import {openingHeroPortrait,sceneryBanner} from './OpeningScenery.js';
import {equipmentPreparation,rosterPreparation} from './PreparationViews.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import { abilityName, coreNames, effectNames, policyNames, sourceNames, selectField as choice, selectedValue as selected } from './TacticalBattle.js';
import { atDepartureHub, completedObjectives, departureDestinationTitle, explorationChoices, explorationKind, explorationPreview, isDepartureDestination, recommendedExplorationChoice, objective, unavailable } from './OpeningChoices.js';
import { shapes, undeadArtworkSvg } from './BattleArtwork.js';
import { storyConversation, storyTranscript } from './StoryView.js';
import type { ObservedStory } from './StoryView.js';
import {
  AbyssDescentComponent,
} from './components/index.js';
import type {
  RouteChoiceItem,
} from './components/index.js';

export const tabs = { home: '拠点', roster: '死霊', prep: '準備', quests: '依頼', explore: '探索' };
export type Tab = keyof typeof tabs;
export type Selections = Record<string, string>;
type Button = (id: string, label: string, operation: Operation, reason?: string) => string;
type Option = readonly [string, string];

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

export const nav = (id: Tab, label: string, current = false) =>
  `<button type="button" data-tab="${id}" ${current ? 'aria-current="page"' : ''}>${navIconSvg(id)}<span>${esc(label)}</span></button>`;
const panel = (content: string) => '<section class="no-panel">' + content + '</section>';
const controls = (...content: string[]) => '<div class="no-controls">' + content.join('') + '</div>';
const detail = (label: string, value: string) => `<p><small>${esc(label)}</small> ${esc(value)}</p>`;
const goal = (save: NecromanceSave) => '<div class="no-objective">' + detail('現在の目的', objective(save)) + '</div>';
const noFee = '費用なし。安全点で確定できます。';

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
  const slots = [0, 1, 2].map(slotIndex => {
    const actorId = deployed[slotIndex];
    if (actorId && save.actors.undeadById[actorId]) {
      const actor = save.actors.undeadById[actorId];
      return `<div class="nb-hud-slot nb-hud-slot-filled" data-slot="${slotIndex + 1}">
        <span class="nb-hud-slot-idx">枠${slotIndex + 1}</span>
        <div class="nb-hud-slot-art" aria-hidden="true">${undeadArtworkSvg(actor.origin.speciesId, 'deployed')}</div>
        <div class="nb-hud-slot-meta">
          <span class="nb-hud-slot-name">${esc(actor.name)}</span>
          <span class="nb-hud-slot-sub">Lv.${actor.growth.level} / ${policyNames[actor.policy]}</span>
        </div>
      </div>`;
    }
    return `<div class="nb-hud-slot nb-hud-slot-empty" data-slot="${slotIndex + 1}">
      <span class="nb-hud-slot-idx">枠${slotIndex + 1}</span>
      <span class="nb-hud-slot-empty-label">未出撃</span>
    </div>`;
  }).join('');
  return `<div class="nb-roster-hud" aria-label="出撃3スロット配置">${slots}</div>`;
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
  const weaponName=equipped?equipped.name+' +'+equipped.plusLevel:'装備中の主武器';
  return `<section class="nc-home-hero" aria-label="勇者の姿と主武器">${openingHeroPortrait(save)}<div>
    <h2>勇者 Lv.${save.progression.hero.level}</h2><p>${esc(weaponName)}</p>
    <p>武器深度 ${depth} / 死霊術 Lv.${save.progression.necromancy.level}</p>
    <p>比較するだけでは装着は変わりません。装着を確定してから出撃します。</p></div></section>`;
}

function equipmentDiffCard(equipped: NecromanceEquipmentItem, candidate: NecromanceEquipmentItem) {
  const statsList = [
    { label: '物攻', cur: equipped.stats.patk, next: candidate.stats.patk },
    { label: '魔攻', cur: equipped.stats.matk, next: candidate.stats.matk },
    { label: '物防', cur: equipped.stats.pdef, next: candidate.stats.pdef },
    { label: '魔防', cur: equipped.stats.mdef, next: candidate.stats.mdef },
    { label: 'HP', cur: equipped.stats.maxHp, next: candidate.stats.maxHp },
    { label: '速度', cur: equipped.stats.agi, next: candidate.stats.agi },
  ];
  const items = statsList.map(s => {
    const diff = s.next - s.cur;
    const diffText = diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '±0';
    const diffCls = diff > 0 ? 'nb-diff-pos' : diff < 0 ? 'nb-diff-neg' : 'nb-diff-eq';
    return `<div class="nb-equip-diff-item"><dt>${esc(s.label)}</dt><dd>${s.cur} → <b>${s.next}</b> <span class="nb-diff-badge ${diffCls}">${diffText}</span></dd></div>`;
  }).join('');
  const passive = candidate.signaturePassive ? `<p class="nb-equip-passive">固有特性: <b>${esc(candidate.signaturePassive)}</b></p>` : '';
  return `<div class="nb-equip-diff-card" aria-label="武具性能の比較">
    <div class="nb-equip-diff-head">
      <span class="nb-equip-diff-name">${esc(candidate.name)}${candidate.plusLevel > 0 ? ` +${candidate.plusLevel}` : ''}</span>
      <span class="nb-equip-rarity-badge" data-rarity="${candidate.rarity}">${candidate.rarity}</span>
    </div>
    <dl class="nb-equip-diff-grid">${items}</dl>
    ${passive}
  </div>`;
}

function equipmentSlotsBar(save: NecromanceSave, curSlot: NecromanceEquipmentSlot) {
  const eq = save.inventory.equipment;
  if (!eq) return '';
  const slotLabels: Record<NecromanceEquipmentSlot, string> = {
    WEAPON: '主武器', HEAD: '頭防具', BODY: '胴防具', ARM: '腕防具', ACCESSORY: '装飾品'
  };
  const items = NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
    const itemId = eq.equipped[slot];
    const item = eq.items.find(i => i.id === itemId);
    const active = slot === curSlot;
    const name = item ? `${item.name}${item.plusLevel > 0 ? `+${item.plusLevel}` : ''}` : '未装備';
    const rarity = item ? item.rarity : 'COMMON';
    return `<button type="button" class="nb-slot-chip ${active ? 'is-active' : ''}" data-slot-switch="${slot}" data-slot="${slot}" data-rarity="${rarity}">
      <span class="nb-slot-chip-label">${slotLabels[slot]}</span>
      <span class="nb-slot-chip-val">${esc(name)}</span>
    </button>`;
  }).join('');
  return `<div class="nb-equip-slots-bar" role="tablist" aria-label="装備部位一覧">${items}</div>`;
}

function exploreProgressHud(save: NecromanceSave) {
  const campaign = save.campaign?.active ? projectNecromanceCampaign(save) : null;
  const progress = getNecromanceOpeningProgress(save);
  const depth = campaign ? campaign.depth : progress.location.id === 'B0' ? 0 : Math.max(1, save.progression.highestSafeDepth || 1);
  const locationName = campaign ? campaign.label : progress.location.label;
  const isSafe = save.expedition.location === 'SAFE';
  const depthPercent = Math.min(100, Math.max(4, depth));
  return `<div class="nb-explore-hud" aria-label="探索進行状況">
    <div class="nb-explore-hud-top">
      <div class="nb-depth-indicator">
        <span class="nb-depth-label">${depth === 0 ? '拠点' : `深度 ${depth}`}</span>
        <span class="nb-depth-status-badge ${isSafe ? 'is-safe' : 'is-hostile'}">${isSafe ? '安全点' : '危険域'}</span>
      </div>
      <div class="nb-explore-site-name">${esc(locationName)}</div>
    </div>
    <div class="nb-depth-meter" role="progressbar" aria-valuenow="${depth}" aria-valuemin="0" aria-valuemax="100" aria-label="魔界深度">
      <div class="nb-depth-meter-fill" style="width: ${depthPercent}%"></div>
    </div>
  </div>`;
}

function homeClockBanner(save: NecromanceSave) {
  const tick = save.world ? save.world.tick : 0;
  const paused = Boolean(save.world?.manualPause);
  const contact = save.world?.contact ? projectNecromanceWorld(save).contact : null;
  const clockSvg = `<svg class="nb-widget-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><polyline points="12 7 12 12 15 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const supplySvg = `<svg class="nb-widget-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8H19L21 19H3L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 8V6C9 4.3 10.3 3 12 3C13.7 3 15 4.3 15 6V8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
  return `<div class="nb-home-ribbon">
    <div class="nb-world-clock-badge">
      ${clockSvg}
      <span class="nb-clock-title">魔界時間</span>
      <span class="nb-clock-tick">${tick} tick</span>
      <span class="nb-clock-status ${paused ? 'is-paused' : 'is-running'}">${paused ? '停止中' : '稼働中'}</span>
    </div>
    ${contact ? `<div class="nb-supply-badge">
      ${supplySvg}
      <span class="nb-supply-title">補給隊</span>
      <span class="nb-supply-med">薬 ${contact.medicine}個</span>
    </div>` : ''}
  </div>`;
}

function roster(save: NecromanceSave, values: Selections, button: Button) {
  return rosterPreparation(save,values,button);
}

const supplyOutcomes: Record<string, string> = { VICTORY: '回収場の戦闘に勝利', RETREAT: '撤退して帰還', PASSAGE_BLOCKED: '通路が閉塞', PROVISIONS_UNAVAILABLE: '予算不足で出発中止' };

function supplyNotice(save: NecromanceSave, button: Button) {
  if (!save.world?.contact || save.presentation?.narrative?.cursor || !projectNecromanceWorld(save).reportAvailable) return '';
  return '<aside class="no-panel" data-supply-notice><p>補給隊の報告が届きました。</p>' +
    controls(button('world-observe', '補給隊の報告を読む', { kind: 'WORLD_OBSERVE_SUPPLY' })) + '</aside>';
}

function preparation(save: NecromanceSave, values: Selections, button: Button) {
  const categories: Option[] = [['formation', '編成'], ['training', '技と訓練'], ['loadout', '技の装着'], ['weapon', '武器と能力'], ['recovery', '回復'], ['world', '世界時間'], ['equipment', '武具・鍛冶']];
  if (save.world?.contact) categories.push(['supply', '補給']);
  if (hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && save.inventory.equipment) {
    categories.push(['link', '死霊連結']);
  }
  const category = selected(categories, values.prepCategory), training = save.progression.training!;
  const top = controls(choice('prepCategory', '準備のカテゴリ', categories, category));
  if (category === 'equipment') return top+equipmentPreparation(save,values,button);
  if (category === 'link') {
    const necroLevel = save.progression.necromancy.level;
    const availablePoints = NecromanceEquipmentRules.availableLinkPoints(necroLevel);
    const curAllocation = save.progression.linkAllocation ?? NecromanceEquipmentRules.defaultLinkAllocation(necroLevel);
    const presets: Option[] = [
      ['current', `現在の配分 (HP ${curAllocation.hpPoints} / 攻 ${curAllocation.atkPoints} / 防 ${curAllocation.defPoints})`],
      ['balanced', `均等配分 (HP ${necroLevel} / 攻 ${necroLevel} / 防 ${necroLevel})`],
      ['assault', `攻撃特化 (攻 ${availablePoints - 2 * Math.floor(availablePoints * 0.2)} / HP ${Math.floor(availablePoints * 0.2)} / 防 ${Math.floor(availablePoints * 0.2)})`],
      ['guardian', `防壁特化 (防 ${availablePoints - Math.floor(availablePoints * 0.4) - Math.floor(availablePoints * 0.2)} / HP ${Math.floor(availablePoints * 0.4)} / 攻 ${Math.floor(availablePoints * 0.2)})`],
      ['vitality', `生命特化 (HP ${availablePoints - 2 * Math.floor(availablePoints * 0.2)} / 攻 ${Math.floor(availablePoints * 0.2)} / 防 ${Math.floor(availablePoints * 0.2)})`],
    ];
    const presetKey = selected(presets, values.linkPreset ?? 'current');
    let hpPoints = curAllocation.hpPoints, atkPoints = curAllocation.atkPoints, defPoints = curAllocation.defPoints;
    if (presetKey === 'balanced') {
      const p = Math.floor(availablePoints / 3);
      hpPoints = p; atkPoints = p; defPoints = availablePoints - 2 * p;
    } else if (presetKey === 'assault') {
      const p = Math.floor(availablePoints * 0.2);
      hpPoints = p; defPoints = p; atkPoints = availablePoints - 2 * p;
    } else if (presetKey === 'guardian') {
      hpPoints = Math.floor(availablePoints * 0.4);
      atkPoints = Math.floor(availablePoints * 0.2);
      defPoints = availablePoints - hpPoints - atkPoints;
    } else if (presetKey === 'vitality') {
      const p = Math.floor(availablePoints * 0.2);
      atkPoints = p; defPoints = p; hpPoints = availablePoints - 2 * p;
    }
    const isSame = hpPoints === curAllocation.hpPoints && atkPoints === curAllocation.atkPoints && defPoints === curAllocation.defPoints;
    const allocButton = button('allocate-link', '配分を確定する', { kind: 'ALLOCATE_LINK_POINTS', hpPoints, atkPoints, defPoints }, isSame ? '配分方針を選択してください。' : undefined);

    return top + panel('<h2>死霊連結補正の配分</h2>' +
      detail('死霊術レベル', `Lv.${necroLevel}`) +
      detail('利用可能な補正点', `${availablePoints} 点 (全3枠)`) +
      detail('現在配分', `HP補正: ${curAllocation.hpPoints} 点 / 攻撃補正: ${curAllocation.atkPoints} 点 / 防御補正: ${curAllocation.defPoints} 点`) +
      detail('配分後の連結率', `HP +${hpPoints}% / 攻撃 +${atkPoints}% / 防御 +${defPoints}%`) +
      controls(choice('linkPreset', '配分方針', presets, presetKey)) +
      controls(allocButton)) +
      '<div class="no-footer">' + controls(nav('home', '拠点へ戻る')) + '</div>';
  }
  if (category === 'supply') {
    const contact = projectNecromanceWorld(save).contact!;
    const report = contact.report;
    const shop = contact.shop;
    return top + panel('<h2>縁辺拠点の補給</h2>' + detail('携行薬', contact.medicine + ' 個') +
      (report ? detail('補給隊の記録', (supplyOutcomes[String(report.outcome)] ?? '報告あり') + ' / 確認 ' + report.observedAtTick + ' tick') : '') +
      (shop ? detail('在庫と価格', shop.stock + ' 個 / 1個 ' + shop.price + ' COL') +
        detail('所持金', save.inventory.wallet.col + ' COL') + '<p>遠征中、戦闘の合間に主人公のHPを回復できます。</p>' +
        controls(button('world-buy', '携行薬を1個買う', { kind: 'WORLD_BUY_MEDICINE' })) :
        '<p>補給隊の報告を読んだ後、拠点で取引できます。</p>')) + supplyNotice(save, button);
  }
  if (category === 'world') {
    if (!save.world) return top + panel('<h2>世界時計への切り替え</h2><p>縁辺の拠点で切り替えると、この時点から補給隊が動き始めます。切り替え前の保存を保管します。</p>') +
      controls(button('upgrade-world', '世界時計へ切り替える', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION }));
    const view = projectNecromanceWorld(save), paused = save.world.manualPause;
    return top + panel('<h2>世界時間</h2>' + detail('現在', view.tick + ' tick' + (paused ? ' / 停止中' : '')) +
      (view.b0Stock === null ? '' : detail('拠点の回収物在庫', String(view.b0Stock))) +
      (!view.contact && view.report ? detail('確認した報告', (supplyOutcomes[String(view.report.outcome)] ?? '補給隊が報告') + ' / 記録 ' + view.report.observedAtTick + ' tick') : '')) +
      controls(button('world-pause', paused ? '世界時間を再開' : '世界時間を停止', { kind: 'WORLD_SET_PAUSE', paused: !paused }),
        button('world-wait', '3 tick待つ', { kind: 'WORLD_WAIT', ticks: 3 })) +
      (!view.contact && view.reportAvailable ? controls(button('world-observe', '補給隊の報告を読む', { kind: 'WORLD_OBSERVE_SUPPLY' })) : '') +
      (!view.contact && save.expedition.siteId === 'B0' ? controls(button('upgrade-world', '補給隊の取引に対応する', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION })) : '');
  }
  if (category === 'recovery') {
    const dispersed=save.ownership.ownedIds.filter(id=>save.actors.undeadById[id].dispersedExpeditionId!==null);
    return top + panel('<h2>主人公と死霊の回復</h2>' + stats(save, save.identity.protagonistId) +
      '<p>主人公と離散していない死霊のHPとSPを回復します。</p>' + detail('条件', noFee)) +
      (dispersed.length?panel('<h2>離散した死霊の再構成</h2><p>安全点で同じ核・個体から再構成します。同じ遠征への再投入はできません。</p>'+
        dispersed.map(id=>'<p>'+esc(save.actors.undeadById[id].name)+'</p>'+button('recovery-reconstruct-'+id,'この個体を再構成する',{kind:'RECONSTRUCT',individualId:id})).join('')):'')+
      '<div class="no-footer">' + controls(nav('home', '拠点へ戻る'), button('recover', '回復する', { kind: 'RECOVER' })) + '</div>';
  }
  if (category === 'weapon') {
    const depth = save.inventory.weapon.depth;
    const depths = [...new Set([depth, Math.min(depth + 1, 100), Math.min(depth + 2, 100)])].map(value => [String(value), '深度 ' + value + ' の基準'] as const);
    const compared = Number(selected(depths, values.weaponDepth));
    const heroLevel = save.progression.hero.level;
    return top + heroPortraitPanel(save) + controls(choice('weaponDepth', '比較する武器深度', depths, String(compared))) +
      panel('<h2>武器の基準と勇者の攻撃</h2>' +
        detail('現在　深度 ' + depth, '武器基準 ' + CardinalFloorScaler.getWeaponBaseAtk(depth) + ' / 本人攻撃 ' + NecromanceRules.heroStats(heroLevel, depth).atk) +
        detail('比較　深度 ' + compared, '武器基準 ' + CardinalFloorScaler.getWeaponBaseAtk(compared) + ' / 本人攻撃 ' + NecromanceRules.heroStats(heroLevel, compared).atk) +
        '<p>深度別の計算値です。序盤の装備変更は技能の装着から行えます。</p>') +
      '<div class="no-footer">' + controls(nav('home', '拠点へ戻る')) + '</div>';
  }
  if (category === 'loadout') {
    const slots = [['hero1', '勇者枠 1'], ['hero2', '勇者枠 2'], ['necromancy', '死霊術枠'], ['free', '自由枠']] as const;
    const slot = selected(slots, values.slot);
    const currentSlots = { hero1: training.loadout.hero[0], hero2: training.loadout.hero[1],
      necromancy: training.loadout.necromancy, free: training.loadout.free };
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
      candidate && !training.learned.includes(candidate) ? '未習得。技と訓練で学べます。' :
      candidate && NecromanceRules.ability(candidate).requiredCore && NecromanceRules.ability(candidate).requiredCore !== save.progression.core ?
        '中核が異なります。編成で中核を変更してください。' : undefined;
    const describe = (id?: string | null) => {
      if (!id) return '空き';
      const a = NecromanceRules.calculateAbility(id, save.progression, save.inventory.weapon.depth);
      return abilityName(id) + ' / ' + sourceNames[a.source] + ' / ' + effectNames[a.effect] + '基礎 ' + a.rawPower + ' / ' + a.spCost + ' SP';
    };
    return top + controls(choice('slot', '技の装着枠', slots, slot), choice(key, '比較する技', options, candidate)) +
      panel('<h2>装着中と候補を比較</h2>' + detail('装着中', describe(current)) + detail('候補', describe(candidate)) +
        '<p>基礎値は実際の対象・効果で変動する前の値です。</p>') +
      '<div class="no-footer">' + detail('条件', noFee) + controls(nav('home', '拠点へ戻る'),
        button('equip-slot', '装着を確定', { kind: 'PREPARE_TACTICS', loadout, policies: {} }, change)) + '</div>';
  }
  if (category === 'training') {
    const lessonOptions = [['HERO', '勇者'], ['CORE', '死霊術の中核'], ['RESONANCE', '共鳴'], ['WEAPON', '武器']] as const;
    const lessonId = selected(lessonOptions, values.lesson) as keyof typeof necromanceLessons;
    const lessonAbilities = [...necromanceLessons[lessonId]];
    const lessonLabel = lessonOptions.find(([id]) => id === lessonId)![1];
    const learned = lessonAbilities.every(id => training.learned.includes(id));
    const isEquipped = lessonAbilities.every(id => training.loadout.hero.includes(id));
    const learning = button('train-hero', lessonLabel + 'の技を学ぶ', { kind: 'TRAIN', lessonId },
      learned ? '習得済みです。' : undefined);
    const equipping = lessonId === 'HERO' ? button('equip-hero', '習得した技を装着', { kind: 'PREPARE_TACTICS', policies: {}, loadout: { ...training.loadout, hero: lessonAbilities } },
      isEquipped ? '装着済みです。' : !learned ? '先に勇者の技を習得してください。' : undefined) : '';
    return top + controls(choice('lesson', '訓練の種類', lessonOptions, lessonId)) + panel('<h2>' + lessonLabel + 'の技</h2>' + detail('成長', '勇者 Lv.' + save.progression.hero.level + ' / 死霊術 Lv.' + save.progression.necromancy.level) +
      detail('習得対象', lessonAbilities.map(abilityName).join(' / ')) + detail('装着中', training.loadout.hero.map(abilityName).join(' / ') || '追加の勇者技なし') +
      detail('条件', noFee)) + '<div class="no-footer">' + controls(learning, lessonId === 'HERO' ? equipping : '') + controls(nav('home', '拠点へ戻る')) + '</div>';
  }
  const current = save.progression.core, core = (values.core || current) as NecromanceCore;
  const incompatible = [training.loadout.necromancy, training.loadout.free].some(id => {
    const required = id && NecromanceRules.ability(id).requiredCore;
    return required && required !== core;
  });
  return top + panel('<h2>出撃する死霊</h2>' + detail('編成', save.ownership.deployedIds.length + ' / ' + 3) +
    `<p>${esc(save.ownership.deployedIds.map(id => save.actors.undeadById[id].name).join(' / ') || '主人公のみ')}</p>`) +
    panel('<h2>死霊術の中核</h2>' + detail('現在', coreNames[current]) + detail('条件', noFee) +
      controls(choice('core', '変更する中核', Object.entries(coreNames), core),
        button('core', '中核を確定', { kind: 'PREPARE', deployedIds: save.ownership.deployedIds, core }, core === current ? '変更する中核を選んでください。' : incompatible ? '別の中核を要する技を装着枠から外してください。' : undefined))) +
    '<div class="no-footer">' + controls(nav('home', '拠点へ戻る'), nav('roster', '死霊を選ぶ')) + '</div>';
}

function quests(save: NecromanceSave, values: Selections, button: Button, results:NecromanceResults, story: ObservedStory) {
  const categories = [['goal', '現在の目的'], ['completed', '達成した依頼'], ['story', '見聞きした物語'],['results','冒険の記録']] as const;
  const category = selected(categories, values.questCategory);
  const top = controls(choice('questCategory', '依頼のカテゴリ', categories, category));
  if(category==='results')return top+resultHistoryView(save,results,values.journeyResult);
  if (category === 'goal') return top + goal(save) + controls(nav('explore', '探索を開く'));
  if (category === 'completed') {
    const results = completedObjectives(save);
    if (!results.length) return top + panel('<p>達成した依頼はまだありません。</p>');
    const options = results.map(r => [r.id, r.title] as const), id = selected(options, values.result);
    return top + controls(choice('result', '達成した依頼', options, id)) +
      panel(`<h2>${esc(results.find(r => r.id === id)!.title)}</h2>` + detail('状態', '達成済み。主人公の調査記録に保存されています。'));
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

  const slots = [0, 1, 2].map(slotIdx => {
    const slotNum = slotIdx + 1;
    const actorId = deployed[slotIdx];
    const isSelected = selectedSlot === String(slotNum);
    if (actorId && save.actors.undeadById[actorId]) {
      const actor = save.actors.undeadById[actorId];
      return `<button type="button" class="nb-quick-slot nb-quick-undead ${isSelected ? 'is-selected' : ''}" data-quick-slot="${slotNum}" aria-label="死霊枠${slotNum}: ${esc(actor.name)}">
        <span class="nb-quick-role">枠${slotNum}</span>
        <span class="nb-quick-name">${esc(actor.name)}</span>
        <span class="nb-quick-sub">Lv.${actor.growth.level} / ${policyNames[actor.policy]}</span>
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
        <span class="nb-quick-reserve-sub">Lv.${other.growth.level} / ${policyNames[other.policy]}${isDispersed ? ' (離散中)' : ''}</span>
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
        individual.dispersedExpeditionId!==null?'離散中':policyNames[individual.policy]+' / Lv.'+individual.growth.level,
      hp:resource.hp,maxHp:stats.maxHp,sp:resource.sp,maxSp:stats.maxSp};
  });
}

function campaignExploration(save: NecromanceSave, values: Selections, button: Button, resultHtml: string, storyHtml: string) {
  const campaign = projectNecromanceCampaign(save);
  const pending = getNecromanceOpeningProgress(save).pendingAcquisitions[0];
  const destination = campaign.nextDepth ?? campaign.depth + 1;
  const moveTicks = (destination - campaign.depth) * campaignEntryRules.moveTicks;
  const finaleContactLabel = campaign.resistanceObserved ? '天の亀裂を見上げる' :
    campaign.peaceObserved ? '親友の声を聞く' : campaign.monarchObserved ? '玉座の間を見渡す' : '魔王の最期を見届ける';
  const contactLabel = campaign.commanderEncounter ? '軍団長が剣を引くのを見届ける' : campaign.chapterId === 'CH12' ? finaleContactLabel : campaign.chapterId === 'CH11' ? '玉座へ続く通路を確かめる' :
    campaign.chapterId === 'CH10' ? '武具と記録の印を照合する' : campaign.chapterId === 'CH09' ? '親友と進む覚悟を確かめる' : campaign.chapterId === 'CH08' ?
    (campaign.depth === campaignForestRules.traceDepth ? '住人の話を聞き、根の痕跡を調べる' : '先代団長の魂を解放する') : campaign.chapterId === 'CH07' ?
    (campaign.depth === campaignGatewayRules.reunionDepth ? '飛空艇の首領と話す' : '遠くの人影に目を向ける') : campaign.chapterId === 'CH06' ? '総長に取引の記録を届ける' : campaign.chapterId === 'CH05' ? '騎士にとどめを刺し、武具を調べる' : campaign.chapterId === 'CH04' ? '伝承の守り手に話を聞く' :
    campaign.chapterId === 'CH03' ? '若い騎士と追跡を続ける' : '地下拠点で話を聞く';
  const travel = campaign.canSurvey ? button('campaign-survey', campaign.surveyLabel ?? '下り道を調べる', { kind: 'CAMPAIGN_SURVEY' }) :
    campaign.canDescend ? button('campaign-descend', '深度 ' + destination + ' へ進む（' + moveTicks + ' tick）', { kind: 'CAMPAIGN_DESCEND' }) :
    campaign.canConfront ? button('campaign-confront', campaign.commanderEncounter ? '軍団長と剣を交える' : campaign.chapterId === 'CH12' ? '魔王に挑む' : campaign.chapterId === 'CH08' ? '先代団長と対峙する' : '変貌した騎士と戦う', { kind: 'CAMPAIGN_CONFRONT' }) :
    campaign.canContact ? button('campaign-contact', contactLabel, { kind: 'CAMPAIGN_CONTACT' }) : '';
  const upgrade = canUpgradeNecromanceCampaign(save.rules.rulesetVersion, NECROMANCE_CAMPAIGN_COMMANDER_VERSION) && !pending ?
    controls(button('campaign-update', '物語の最新版へ切り替える', { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_COMMANDER_VERSION })) : '';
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
  const choiceHint = blockadeCost != null && campaign.chapterId === 'CH10' ? '保守通路の調査は ' + campaignEntryRules.surveyTicks + ' tick。警備の魔物との戦闘では毒に注意が必要です。' :
    blockadeCost != null && campaign.chapterId === 'CH07' ? '荷揚げ口の調査は ' + campaignEntryRules.surveyTicks + ' tick。巡回路では魔物と戦います。' :
    blockadeCost != null ? '水路は ' + campaignEntryRules.surveyTicks + ' tick。巡回路では魔物と戦います。' : campaign.rescueEncounter ? (campaign.chapterId === 'CH06' ? '記録の調査は ' + campaignEntryRules.surveyTicks + ' tick。救援した場合も、その後に記録を調べます。' :
    '迂回路の調査は ' + campaignEntryRules.surveyTicks + ' tick。救援では避難者を守りながら戦います。') :
    '調査は ' + campaignEntryRules.surveyTicks + ' tick。戦って道を確保すると、勝利後に魔物の身体を扱えます。';
  const patrolLabel = campaign.chapterId === 'CH10' ? (campaign.researchPatrolRank === 'ELITE' ? '警備の強敵を退ける' : '警備の魔物を退ける') :
    campaign.gatewayPatrolRank === 'ELITE' ? '巡回路の強敵を退ける' : '巡回路の魔物を退ける';
  const battleLabel = campaign.throneDefenseEncounter ? '玉座への防備を突破する' : campaign.castleDefenseEncounter ? '城門を守る魔物と戦う' : blockadeCost != null ? patrolLabel + '（' + blockadeCost + ' Col）' : campaign.rescueEncounter ? '避難者を救援する' : campaign.surveyLabel && campaign.canSurvey ? '魔物を退けて道を確保する' : '生息地を探る';
  const recoveryHint = campaign.departureBlock === 'RECOVERY_REQUIRED' ? '準備画面で主人公を回復してから先へ進めます。' :
    campaign.departureBlock === 'RECONSTRUCTION_REQUIRED' ? '死霊画面で離散した死霊を再構成してから先へ進めます。' : '';
  const refitDepth = campaign.refitWeaponDepth;
  const refit = refitDepth ? button('campaign-refit', '予備武器に持ち替える', { kind: 'CAMPAIGN_REFIT' }) : '';
  const heroLevel = save.progression.hero.level;
  const refitHint = refitDepth ? detail('予備武器での本人攻撃',
    NecromanceRules.heroStats(heroLevel, save.inventory.weapon.depth).atk + ' → ' + NecromanceRules.heroStats(heroLevel, refitDepth).atk) : '';
  const inlineStory = campaign.commanderEncounter && campaign.commanderObserved ||
    campaign.monarchObserved && (campaign.chapterId === 'CH12' || campaign.chapterId === 'EX');
  const observedEntry = inlineStory ?
    projectNecromanceStory(save, 'HISTORY').entries.filter(entry => entry.siteId === 'CAMPAIGN_D' + campaign.depth).at(-1) : undefined;
  const hunt = campaign.canHunt || blockadeCost != null && campaign.canSurvey ?
    button('campaign-hunt', battleLabel, { kind: 'CAMPAIGN_HUNT' }, campaign.canHunt ? undefined : '所持金が足りません。') : '';
  const landscape = pending ? '' : AbyssDescentComponent.landscape('CAMPAIGN_D' + campaign.depth, sceneryBanner(save),
    (travel ? AbyssDescentComponent.marker(campaign.canDescend ? 'path' : campaign.canConfront ? 'encounter' : 'inspect', travel) : '') +
    (hunt ? AbyssDescentComponent.marker('encounter', hunt) : ''));
  return '<section class="nc-campaign-exploration">' + landscape + storyHtml + resultHtml + exploreProgressHud(save) + AbyssDescentComponent.resources(expeditionParty(save)) + upgrade + panel('<h2>深度 ' + campaign.depth + '</h2>' +
    (observedEntry ? '<h3>' + esc(observedEntry.title) + '</h3>' + observedEntry.pages.map(page => '<p>' + esc(page.text) + '</p>').join('') :
      '<p>' + description + '</p>') +
    refitHint +
    (recoveryHint ? '<p>' + recoveryHint + '</p>' : '') +
    (campaign.surveyLabel && campaign.canSurvey && (campaign.canHunt || blockadeCost != null) ?
      '<p>' + choiceHint + '</p>' : '')) +
    (pending ? panel('<p>残った身体の扱いを決めてください。</p>' + controls(...pending.choices.map(choice => {
      const label = choice === 'ACQUIRE' ? '死霊にする' : choice === 'MATERIAL' ? '素材を採る' : '見送る';
      return button('campaign-body-' + choice, label, { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: choice as 'ACQUIRE' | 'MATERIAL' | 'PASS' });
    }))) : refit + '<div class="no-footer">' +
      controls(button('campaign-return', '縁辺の拠点へ帰還', { kind: 'CAMPAIGN_RETURN' })) + '</div>') + '</section>';
}

function departureSummary(save: NecromanceSave) {
  if (save.expedition.siteId !== 'B0' || save.campaign?.active || !getNecromanceOpeningProgress(save).complete) return '';
  const hero=save.identity.protagonistId, resource=save.inventory.resourcesByOwner[hero], maximum=actorStats(save,hero);
  const eq=save.inventory.equipment;
  const destination=save.campaign ? '連絡路の深度 '+save.campaign.connectedThrough+' から再開' : '次の地域への連絡路を開く';
  return panel('<section aria-label="再出撃の確認" data-departure-summary><h2>次の冒険へ</h2><p data-departure-destination>'+esc(destination)+'</p>'+
    '<p>主人公 Lv.'+save.progression.hero.level+' / HP '+resource.hp+'/'+maximum.maxHp+' / SP '+resource.sp+'/'+maximum.maxSp+'</p>'+
    '<p>出撃する死霊 '+save.ownership.deployedIds.length+' / 3体。所持 '+save.ownership.ownedIds.length+' / 12体。</p>'+
    (save.ownership.deployedIds.length ? '<ul>'+save.ownership.deployedIds.map(id=>{const u=save.actors.undeadById[id],r=save.inventory.resourcesByOwner[id],st=actorStats(save,id);
      return '<li>'+esc(u.name)+' #'+esc(id.slice(-6))+' / Lv.'+u.growth.level+' / '+esc(policyNames[u.policy])+' / HP '+r.hp+'/'+st.maxHp+(u.dispersedExpeditionId!==null?' / 離散中':'')+'</li>';}).join('')+'</ul>' : '<p>主人公だけで出撃します。待機中の死霊は自動では加わりません。</p>')+
    (eq?'<details><summary>装着中の武具5点</summary><ul>'+NECROMANCE_EQUIPMENT_SLOTS.map(slot=>{const i=eq.items.find(i=>i.id===eq.equipped[slot])!;return '<li>'+esc(i.name)+' +'+i.plusLevel+'</li>';}).join('')+'</ul></details>':'')+
    '<p>回復は準備から行えます。装着・強化・方針と調査の進捗を引き継ぎます。</p>'+controls('<button type="button" data-tab="roster">死霊を見直す</button>','<button type="button" data-tab="prep">回復・武具を見直す</button>')+'</section>');
}

function departureMap(save: NecromanceSave, values: Selections) {
  const progress = getNecromanceOpeningProgress(save);
  const choices = explorationChoices(save);
  const destinations = choices.filter(isDepartureDestination);
  const selected = destinations.find(choice => choice.id === values.mapDestination);
  const title = selected ? departureDestinationTitle(save, selected) : values.mapDestinationName;
  const selectionReason = selected ? unavailable(save, selected.operation) :
    title ? 'この行き先へは今は出発できません。出発できる地点を選んでください。' : '';
  const world = save.world ? projectNecromanceWorld(save) : undefined;
  const travel = selected?.operation.kind === 'OPENING_MOVE' ? selected.operation.destinationId : undefined;
  const visited = (id: string) => save.expedition.visitedSiteIds?.some(site => site === id);
  const [hero, ...party] = expeditionParty(save);
  const details = title ? `<section class="nc-map-selection" aria-label="選んだ行き先">
    <h2>${esc(title)}</h2>
    ${travel ? detail('現地の危険', travel === 'D1_ENTRY' && save.story?.results.NBO_FIRST ? '魔狼との遭遇を確認済み' : '未確認') : ''}
    <p>HP ${hero.hp}/${hero.maxHp} · SP ${hero.sp}/${hero.maxSp}</p>
    <p>${party.length ? '死霊 ' + party.map(undead => esc(undead.name)).join('、') : '主人公のみ'}${world?.contact ? ' · 携行薬 ' + world.contact.medicine + '個' : ''}</p>
    ${party.length ? `<details><summary>死霊のHP・SP</summary><ul>${party.map(undead =>
      `<li data-expedition-actor="${esc(undead.id)}">${esc(undead.name)} · HP ${undead.hp}/${undead.maxHp} · SP ${undead.sp}/${undead.maxSp}</li>`).join('')}</ul></details>` : ''}
    ${selectionReason ? `<p role="status">${esc(selectionReason)}</p>` : ''}
    </section>` : '';
  const preparation = `<div class="nc-map-preparation" aria-label="出発前の準備">
    <button type="button" data-map-preparation="prep">武具・道具</button>
    <button type="button" data-map-preparation="roster">死霊の編成</button></div>`;
  const other = choices.filter(choice => !isDepartureDestination(choice)).map(choice => {
    const reason = unavailable(save, choice.operation);
    return `<button type="button" data-route-choice="${esc(choice.id)}"${reason ? ` disabled aria-description="${esc(reason)}"` : ''}>${esc(choice.label)}</button>
      ${reason ? `<p>${esc(reason)}</p>` : ''}`;
  }).join('');
  const html = `<section class="nc-departure-map" aria-label="マップ">
    <div class="nc-map-landscape">
      ${sceneryBanner(save)}
      <ul class="nc-map-path" aria-label="現在地と行き先">
        <li class="nc-map-here nc-location"><small>現在地</small><strong data-exploration-location>${esc(progress.location.label)}</strong><small>拠点 / 安全点</small></li>
        ${destinations.map(choice => {
          const kind = choice.operation.kind === 'CAMPAIGN_ENTER' ? '確保済み' : visited(choice.id) ? '訪問済み' : '未踏';
          return `<li><button type="button" data-map-destination="${esc(choice.id)}" data-route-choice="${esc(choice.id)}" aria-pressed="${selected?.id === choice.id}">
            <strong>${esc(departureDestinationTitle(save, choice))}</strong><small>${kind}</small></button></li>`;
        }).join('')}
      </ul>
    </div>
    ${details}${preparation}
    ${other ? `<div class="nc-map-actions">${other}</div>` : ''}
    </section>${departureSummary(save)}`;
  const primaryAction: PrimaryAction | undefined = selected && !selectionReason ?
    { id: 'depart-map', label: '出発する', operation: selected.operation } :
    destinations.length || title ? { id: 'depart-map', label: '出発する', disabled: true,
      reason: selectionReason || 'マップで行き先を選んでください。' } : undefined;
  return { html, primaryAction };
}

function exploration(save: NecromanceSave, values: Selections, button: Button, results:NecromanceResults, storyHtml: string) {
  const resultHtml=results.lastBattle?battleResultView(results.lastBattle,save):'';
  if (save.campaign?.active) return campaignExploration(save, values, button, resultHtml, storyHtml);
  const progress = getNecromanceOpeningProgress(save), choices = explorationChoices(save);
  if (progress.location.id === 'D1_STREET') {
    // Match the direction of the four paths shown over the street.
    const layout = ['D1_GATE', 'D1_SIDE_SHELL', 'D1_SIDE_WISP', 'D1_SAFE'];
    choices.sort((a, b) => layout.indexOf(a.id) - layout.indexOf(b.id));
  }
  const routes: RouteChoiceItem[] = choices.map(item => {
    const preview = explorationPreview(save, item.operation);
    const route: RouteChoiceItem = {
      id: item.id, title: item.title, label: item.label, kind: explorationKind(save, item), description: item.description,
      reason: preview.reason,
      timeLabel: preview.ticks === null ? '' : preview.ticks > 0 ? '世界時間 +' + preview.ticks + ' tick' : '世界時間の経過なし',
    };
    if (item.operation.kind === 'OPENING_MOVE') {
      route.marker = 'path';
      route.label = item.title;
      route.discovery = save.expedition.visitedSiteIds?.some(siteId => siteId === item.id) ? '訪問済み' : '未踏';
    } else if (item.operation.kind === 'OPENING_INVESTIGATE') {
      route.marker = 'inspect';
      if (item.id === 'SURVEY_STREET') route.label = '瓦礫を調べる';
    } else if (item.operation.kind === 'OPENING_ENCOUNTER') {
      const encounter = NecromanceOpeningRules.encounter(item.operation.definitionId);
      const speciesId = encounter.origin === 'UNKNOWN' ? undefined : encounter.speciesId;
      const shape = necromanceSilhouette('ENEMY', speciesId);
      route.marker = 'encounter';
      route.label = item.title + 'に近づく';
      route.art = '<svg class="nc-field-enemy" viewBox="0 0 72 68" aria-hidden="true">' + shapes[shape] + '</svg>';
    }
    return route;
  });
  const party = expeditionParty(save);
  const known=new Set([...(save.expedition.visitedSiteIds??[]),progress.location.id,...progress.moves.map(m=>m.id)]);
  const knownEdges=NecromanceOpeningRules.snapshot().edges
    .filter(e=>known.has(e.a)&&known.has(e.b)&&save.story?.facts[e.requiresFact])
    .map(e=>({from:NecromanceOpeningRules.site(e.a).label,to:NecromanceOpeningRules.site(e.b).label}));
  const world=save.world?projectNecromanceWorld(save):undefined;
  const fieldReport=world?.contact?.fieldReport;
  const contextHtml=(progress.pendingAcquisitions.length?'<p class="nc-advice">所持 '+save.ownership.ownedIds.length+' / 12体。身体の扱いは一つだけ選べます。選択後に前進・帰還ができます。</p>':'')+
    (progress.location.safe?'<p class="nc-advice">ここは安全点です。準備で回復・編成できます。移動や再読込だけでは回復しません。</p>':'')+
    (fieldReport?panel('<h2>補給隊から聞いた話</h2><p>'+esc(fieldReport.recovered?'回収は補給隊が済ませました。':
      fieldReport.passage==='BLOCKED'?'脇道は塞がっているとの報告です。':'回収場への脇道を確認したとの報告です。')+'</p>'+detail('確認時刻',fieldReport.observedAtTick+' tick')):'')+
    (world?.optional?'<p class="nc-advice" data-salvage-result>共有の回収場：'+esc(world.optional.status==='WON'?'物資 '+world.optional.quantity+' 個を確保しました。':
      world.optional.status==='EXPIRED'?'回収の期限が過ぎました。':'物資は先に回収されていました。')+'</p>':'')+
    (world?.contact?'<p class="nc-advice">携行薬 '+world.contact.medicine+' 個。戦闘の合間の手当てに使えます。</p>':'');
  return AbyssDescentComponent.render({siteId:progress.location.id,location:progress.location.label,depth:progress.location.depth,safe:progress.location.safe,
    scenery:sceneryBanner(save),time:world?'世界時間 '+world.tick+' tick'+(world.pauseReasons.length?' / 停止中':''):'世界時計はこの保存では未対応',
    party,routes,knownEdges,contextHtml,resultHtml,storyHtml});
}

export function openingView(save: NecromanceSave, tab: Tab, values: Selections, notice: string, results=projectNecromanceResults(save)) {
  const commands = new Map<string, Operation>();
  const button: Button = (id, label, operation, reason = unavailable(save, operation)) => {
    if (!reason) commands.set(id, operation);
    return `<div class="no-action"><button type="button" data-run="${id}" ${reason ? 'disabled aria-description="' + esc(reason) + '"' : ''}>${esc(label)}</button>${reason ? '<small>' + esc(reason) + '</small>' : ''}</div>`;
  };
  const progress = getNecromanceOpeningProgress(save);
  const campaign = save.campaign?.active ? projectNecromanceCampaign(save) : undefined;
  const site = campaign?.label ?? progress.location.label;
  const siteId = campaign ? 'CAMPAIGN_D' + campaign.depth : progress.location.id;
  const story = projectNecromanceStory(save, 'HISTORY');
  const readEntry = story.entries.find(entry => entry.entryId === story.cursor?.entryId);
  const atScene = readEntry?.siteId === siteId && tab === (atDepartureHub(save) ? 'home' : 'explore');
  const cursor = story.cursor;
  let content: string;
  let primaryAction: PrimaryAction | undefined;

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

  switch (tab) {
    case 'roster': {
      content = roster(save, values, button);
      primaryAction = values.returnToMap && atDepartureHub(save) ?
        { id: 'primary-back-to-map', label: 'マップへ戻る', tab: 'explore' } :
        { id: 'primary-prep-cta', label: '出撃準備を整える', tab: 'prep' };
      break;
    }
    case 'prep': {
      content = preparation(save, values, button);
      if (values.returnToMap && atDepartureHub(save)) {
        primaryAction = { id: 'primary-back-to-map', label: 'マップへ戻る', tab: 'explore' };
      } else if (values.prepCategory === 'recovery') {
        primaryAction = { id: 'primary-recover', label: '主人公と死霊を全回復', operation: { kind: 'RECOVER' } };
      } else {
        primaryAction = { id: 'primary-explore-cta', label: atDepartureHub(save) ? 'マップを開く' : '探索へ戻る', tab: 'explore' };
      }
      break;
    }
    case 'quests': {
      content = quests(save, values, button, results, story);
      if(values.questCategory==='results'){
        primaryAction={id:'primary-result-prep',label:'出撃準備を整える',tab:'prep'};
      }
      break;
    }
    case 'explore': {
      if (atDepartureHub(save)) {
        const map = departureMap(save, values);
        content = map.html;
        primaryAction = map.primaryAction;
        break;
      }
      content = exploration(save, values, button, results, localStory(story, siteId, button));
      if (save.campaign?.active) {
        const campaign = projectNecromanceCampaign(save);
        const pending = getNecromanceOpeningProgress(save).pendingAcquisitions[0];
        if (pending) {
          const choice = pending.choices[0];
          const label = choice === 'ACQUIRE' ? '死霊にする' : choice === 'MATERIAL' ? '素材を採る' : '見送る';
          primaryAction = {
            id: 'primary-campaign-body-' + choice,
            label,
            operation: { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: choice as any },
          };
        } else if (campaign.canSurvey) {
          primaryAction = {
            id: 'primary-campaign-survey',
            label: campaign.surveyLabel ?? '下り道を調べる',
            operation: { kind: 'CAMPAIGN_SURVEY' },
          };
        } else if (campaign.canDescend) {
          const dest = campaign.nextDepth ?? campaign.depth + 1;
          primaryAction = {
            id: 'primary-campaign-descend',
            label: `深度 ${dest} へ進む`,
            operation: { kind: 'CAMPAIGN_DESCEND' },
          };
        } else if (campaign.canConfront) {
          primaryAction = {
            id: 'primary-campaign-confront',
            label: campaign.commanderEncounter ? '軍団長と戦う' : '対峙する',
            operation: { kind: 'CAMPAIGN_CONFRONT' },
          };
        } else if (campaign.canContact) {
          primaryAction = {
            id: 'primary-campaign-contact',
            label: '接触する',
            operation: { kind: 'CAMPAIGN_CONTACT' },
          };
        } else if (campaign.canHunt) {
          primaryAction = {
            id: 'primary-campaign-hunt',
            label: '生息地を探る',
            operation: { kind: 'CAMPAIGN_HUNT' },
          };
        }
      } else {
        const choices = explorationChoices(save);
        const selection = recommendedExplorationChoice(save, choices);
        if (selection) {
          primaryAction = {id:'primary-explore',label:selection.label,operation:selection.operation};
        } else {
          primaryAction = {id:'choose-exploration-action',label:progress.pendingAcquisitions.length?'身体の扱いを選んでください':'行動を選んでください',disabled:true};
        }
      }
      break;
    }
    case 'home': {
      const away = !atDepartureHub(save);
      const returnAction: Operation = save.campaign?.active ? { kind: 'CAMPAIGN_RETURN' } : { kind: 'RETURN' };
      const returnReason = away ? unavailable(save, returnAction) : '';
      const awayNotice = away ? panel('<h2>現在は遠征中です</h2><p>拠点の表示を開いています。帰還はまだ確定していません。</p>' +
        (returnReason ? '<p>' + esc(returnReason) + '</p>' : '') + '<button type="button" data-tab="explore">冒険へ戻る</button>') : '';
      const hero=save.identity.protagonistId, hp=save.inventory.resourcesByOwner[hero], max=actorStats(save,hero);
      content = away ? awayNotice : `<section class="nc-home" aria-label="拠点での準備">
        ${goal(save)}
        <div class="nc-home-actions"><button type="button" data-tab="explore" data-hub-action="descent">マップ</button>
          <button type="button" data-tab="prep">武具・道具</button><button type="button" data-tab="roster">死霊の編成</button></div>
        ${localStory(story, siteId, button)}
        ${sceneryBanner(save)}
        <div class="nc-home-hero">${openingHeroPortrait(save)}<div><h2>魔族の勇者</h2>
          <p>勇者 Lv.${save.progression.hero.level} / 死霊術 Lv.${save.progression.necromancy.level}</p>
          <p>親友の魂は、主人公と一つの身体に同居しています。</p><p class="nc-home-vitals">HP ${hp.hp}/${max.maxHp}<br>SP ${hp.sp}/${max.maxSp}</p></div></div>
        ${homeClockBanner(save)}${supplyNotice(save,button)}</section>`;
      primaryAction = away ? { id: 'primary-return-home', label: '拠点へ帰還する', operation: returnAction,
        disabled: Boolean(returnReason), reason: returnReason } : undefined;
      break;
    }
  }

  const failed=save.combat?.phase==='SETTLED'&&['DEFEAT','RETREAT'].includes(save.combat.outcome??'');
  const recovery=failed&&['home','explore'].includes(tab)?`<section class="nc-recovery" aria-label="再挑戦の準備">
    <h2>${save.combat!.outcome==='DEFEAT'?'敗北後の立て直し':'撤退後の立て直し'}</h2>
    <p>現在地：${esc(site)} / ${save.expedition.location==='SAFE'?'安全点':'遠征中'}。帰還・再読込だけでは回復しません。</p>
    <p>所持死霊 ${save.ownership.ownedIds.length}体 / ${save.inventory.wallet.col} Col。個体と育成は保存されています。</p>
    ${stats(save,save.identity.protagonistId)}
    <p>${save.expedition.location==='SAFE'?'回復・必要な再構成と準備を済ませ、探索から再挑戦できます。':'戦闘から退いただけで、まだ遠征中です。安全点への帰還を選んでください。'}</p>
    ${controls(save.expedition.location==='FIELD'?button('recovery-return','帰還して準備する',{kind:save.campaign?.active?'CAMPAIGN_RETURN':'RETURN'}):
      '<button type="button" data-recovery-go="recovery">回復・再構成を確認</button>',
      '<button type="button" data-recovery-go="training">技と準備を見直す</button>')}
    </section>`:'';
  const lastJourney=results.journeys.at(-1);
  const reportCard=tab==='home'&&atDepartureHub(save)&&lastJourney?journeyResultCard(lastJourney):'';

  // primaryAction のコマンド登録
  if (primaryAction?.operation) {
    const reason = unavailable(save, primaryAction.operation);
    if (reason) { primaryAction.disabled = true; primaryAction.reason = reason; }
    else commands.set(primaryAction.id, primaryAction.operation);
  }

  return {
    site,
    commands,
    primaryAction,
    html: `<main class="no-stage nb-zero-stage" data-screen="${tab}">
      <header class="nb-stage-header ${tab==='explore'&&progress.pendingAcquisitions.length?'nb-visually-hidden':''}">
        ${tab === 'explore' && atDepartureHub(save) ? '' : `<small class="nb-stage-badge">${tabs[tab]}</small>`}
        <h1 tabindex="-1" class="nb-stage-title">${tab === 'explore' && atDepartureHub(save) ? 'マップ' : esc(site)}</h1>
      </header>
      <div role="status" class="no-notice" ${notice ? '' : 'hidden'}>${esc(notice)}</div>
      ${tab !== 'home' ? recovery : ''}
      ${content}
      ${tab === 'home' ? recovery : ''}
      ${reportCard}
    </main>`,
  };
}
