import { depthTwoSkills } from './DisplayBattle.js';
import { NECROMANCE_EXECUTION_REGISTRY, funeralPressureBps, pressureLabel } from '@necromance/cardinal-engine';
import { hasNecromanceOpeningPreparation } from '@necromance/cardinal-engine';
import { adoptedSkillIconImg } from './SkillIconCatalog.js';
import { hasNecromanceBattleRedesignStage2, necromancePotencyTierLabel, necromanceSkillBasisLabel, necromanceUndeadTacticsRules } from '@necromance/cardinal-engine';
import type { NecromanceTacticBias } from '@necromance/cardinal-engine';
import {openingScene} from './OpeningScenery.js';
import { allRegisteredDemonFormJobSkills, campaignCommanderRules, campaignFinaleRules, hasNecromanceBattleRedesignStage1, hasNecromanceBossBreak, hasNecromanceDemonFormInterrupt, hasNecromanceMonsterVarietyVersion, isBellTowerMidbossEncounterId, necromanceAbilityDescriptionOverride, necromanceBellTowerMidbossRules, necromanceBattleRedesignStage1Rules, necromanceBossBreakRules, necromanceBreakGaugeStage, necromanceBreakGaugeStageLabel, necromanceDemonFormJobSkillSpec, necromanceEffectiveAbilityTarget, necromanceFormTuningForVersion, NecromanceAuthoring, NecromanceRules as Rules, openingEncounterDefinitionForLegacy, resolveNecromanceAbility, resolveNecromanceEncounterDefinition, executionTuning, NecromanceExecutionRules } from '@necromance/cardinal-engine';
import type { NecromancePolicy } from '@necromance/cardinal-engine';
import { abilityUnavailable, activeFormActivationWindow, allowedDemonFormAbilitiesForSave, canActivateForm, canReleaseNecromanceBinding, currentJobDemonFormSkills, equippedHeroAbilities, formActionUnavailable, formAllowsDemon, formPassUnavailable,
  hasEquipmentStats, hasOpeningRuntime, isFormInterruptSkillPending, getNecromanceOpeningBoard, getNecromanceOpeningProgress, openingEncounterCombatRules, openingRescueCombatRules, projectNecromanceCampaign, predictNecromanceUndeadAction, necromanceIntentBreakRemaining, necromanceOpeningShellState, previewNecromanceCombatOrder, previewNecromanceFormActivation, previewNecromanceTacticalAction } from '@necromance/core-runtime';
import type { Directive, NecromanceSave, NecromanceTacticalAction, Operation, Participant } from '@necromance/core-runtime';
import { battleArtwork, battleEnemyHud, battleFace, battleGround, battlePartyHud } from './BattleArtwork.js';
import { resolveBattleBackgroundForSave } from './BattleEnvCatalog.js';
import { individualNumber } from './OpeningChoices.js';
import type { BattlePlayback } from './BattlePlayback.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import { ActionDeckComponent } from './components/index.js';
import type { ActionCardItem, ActionCardKind } from './components/index.js';

const presentation = NecromanceAuthoring.resources().abilities;
const abilityPresentation = [...presentation.entries, ...presentation.heroSkillsLv10To13, ...presentation.heroSkillsLv17To20, ...presentation.funeralSkills, ...depthTwoSkills];
const demonJobSkills = allRegisteredDemonFormJobSkills();
const labels = new Map([
  ...abilityPresentation.map(entry => [entry.abilityId, entry.name] as const),
  ...demonJobSkills.map(entry => [entry.abilityId, entry.name] as const),
]);
const descriptions = new Map([
  ...abilityPresentation.map(entry => [entry.abilityId, entry.description] as const),
  ...demonJobSkills.map(entry => [entry.abilityId, entry.description] as const),
]);
export const abilityName = (id: string) => labels.get(id) ?? id;
export const abilityDescription = (id: string, rulesetVersion?: string) => necromanceAbilityDescriptionOverride(id, rulesetVersion) ?? descriptions.get(id) ?? '';
export const policyNames = { ASSAULT: '攻勢', GUARD: '防護', DISRUPT: '妨害' };
export const sourceNames = { HERO: '勇者', NECROMANCY: '死霊術', WEAPON: '武器', RESONANCE: '共鳴', DEMON_FORM: '魔神化', UNDEAD: '死霊' };
export const effectNames = { DAMAGE: '攻撃', GUARD: '防護', INTERRUPT: '妨害', BIND: '拘束', SUPPORT: '支援' };
export const coreNames = { DOMINION: '統御', BINDING: '束縛', WARD: '護り' };
const reasons: Record<string, string> = {
  INSUFFICIENT_OWN_SP: 'SP不足', INSUFFICIENT_COMBINED_SP: '起動と技能の合計SP不足',
  TARGET_UNAVAILABLE: '対象なし', INVALID_TARGET: '対象外', WRONG_CORE: '中核が異なる',
  NOT_LEARNED: '未習得', NOT_EQUIPPED: '未装着', FORM_REQUIRED: '魔神化が必要',
  INVALID_DISMISSAL: '解除には通常技を選ぶ', FORM_NOT_READY: '準備が必要',
  WRONG_JOB: '現在の職業では使えない', FORM_WINDOW_UNAVAILABLE: '割込窓が開いていない',
  INSUFFICIENT_ACTIVATION_SP: '起動SPが不足', USE_FORM_ACTIVATE: '魔神化ボタンから起動',
  NO_EFFECTIVE_POLICY_ACTION: '方針に合う有効な行動がない',
  OMEN_DISRUPTION_USED: 'この予兆は妨害済み',
  INTERRUPT_IMMUNE: '耐性中',
  OMEN_ALREADY_BROKEN: '予兆は破壊済み',
  OMEN_REQUIRED: '予兆中のみ使用可',
  FRENZY_DELAY_BLOCKED: '狂暴化で遅延不可',
  DISRUPTION_NO_EFFECT: '妨害効果なし',
  OMEN_AEGIS_ALREADY_CAST: 'この予兆の同対象には詠唱済み',
};

type Option = readonly [string, string];
export type BattleChoices = Record<string, string>;

export interface BattleSkillValidityNote {
  readonly kind: 'omen-disruption-used' | 'weak-point-consume' | 'direct-no-break';
  readonly text: string;
}

export function resolveBattleSkillValidityNote(
  save: NecromanceSave,
  abilityId: string,
  reasonCode?: string | null,
): BattleSkillValidityNote | undefined {
  const battle = save.combat;
  const ctrl = battle?.control;
  if (!battle || !ctrl || battle.phase === 'SETTLED') return undefined;
  const ability = resolveNecromanceAbility(abilityId, save.rules.rulesetVersion);
  const intent = ctrl.enemyIntent;
  const omenDisrupted = Boolean(
    intent && !intent.broken && (
      intent.disruptionUsed ||
      (intent.omenId && (ctrl.form?.omenDelayCounts?.[intent.omenId] ?? 0) >= 1)
    ),
  );
  if ((ability.effect === 'BIND' || ability.effect === 'INTERRUPT') && (omenDisrupted || reasonCode === 'OMEN_DISRUPTION_USED')) {
    return { kind: 'omen-disruption-used', text: 'この予兆の妨害枠は使用済み' };
  }
  if (ctrl.breakWeakPoint) {
    return { kind: 'weak-point-consume', text: '弱点は次の味方行動1回で消費' };
  }
  const hasBossBreakUi = hasNecromanceBossBreak(save.rules.rulesetVersion);
  const jobSkillSpec = necromanceDemonFormJobSkillSpec(save.rules.rulesetVersion, abilityId);
  const isBreakSkill = abilityId === 'NRA_HERO_BREAK'
    || abilityId === 'NRA_DEMON_STRIKE'
    || Boolean(jobSkillSpec && (jobSkillSpec.breakBonusBps ?? 0) > 0)
    || ((ability.effect === 'BIND' || ability.effect === 'INTERRUPT') && (ability.gaugePowerBps ?? 0) > 0);
  if (hasBossBreakUi && !intent && isBreakSkill) {
    return { kind: 'direct-no-break', text: '直撃はブレイク不可' };
  }
  return undefined;
}
export function selectField(key: string, label: string, options: readonly Option[], value: string) {
  return `<select data-select="${esc(key)}" aria-label="${esc(label)}">${options.map(([id, title]) =>
    `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>`;
}
export function selectedValue(options: readonly Option[], value?: string) {
  return options.find(([id]) => id === value)?.[0] ?? options[0]?.[0] ?? '';
}

function upcomingTurns(save: NecromanceSave, scheduled: ReturnType<typeof previewNecromanceCombatOrder>) {
  const actors = new Map(save.combat!.participants.map(actor => [actor.id, actor]));
  const queue = scheduled.map(turn => {
    const actor = actors.get(turn.id)!;
    // Beyond the scheduled turn, project the rhythm of a standard action.
    const baseWait = turn.role === 'ENEMY' ? executionTuning.enemyWait
      : Rules.ability(turn.role === 'UNDEAD' ? 'NRA_UNDEAD_ATTACK' : 'NRA_HERO_ATTACK').nextWait;
    return { turn, tieKey: actor.tieKey, wait: NecromanceExecutionRules.wait(baseWait, actor.stats.agi), repeated: false };
  });
  const turns = [];
  while (queue.length && turns.length < 6) {
    queue.sort((a, b) => a.turn.nextAt - b.turn.nextAt || a.tieKey - b.tieKey);
    const { turn, tieKey, wait, repeated } = queue.shift()!;
    turns.push({ ...turn, repeated });
    queue.push({ turn: { ...turn, nextAt: turn.nextAt + wait, active: false, previewed: false, interrupted: false }, tieKey, wait, repeated: true });
  }
  return turns;
}

function formSummary(save: NecromanceSave) {
  const state = save.combat!.control!.form?.state;
  if (!state || state.kind === 'UNLEARNED') return '未習得。序盤では発動できません。';
  const formTuning = necromanceFormTuningForVersion(save.rules.rulesetVersion);
  switch (state.kind) {
    case 'PREPARING': return `準備中。勇者 ${state.heroActionId ? '成立' : '未成立'}／死霊術 ${state.necromancyActionId ? '成立' : '未成立'}。`;
    case 'READY': return `発動可能。起動 ${formTuning.activationSp} SP＋技の費用。本人 ${formTuning.opportunities} 機会。`;
    case 'ACTIVE': return `発動中。本人の残り ${state.remainingOpportunities} 機会。通常技に解除を添えられます。`;
    case 'RECOVERING': return `回復中。通常行動あと ${state.remainingNormalActions} 回。`;
  }
}

export function timelinePreviewSkill(element: EventTarget | null): string | undefined {
  const button = element instanceof Element
    ? element.closest<HTMLButtonElement>('.nc-command-card, .nc-skill-sheet-row, .nc-battle-btn[data-command], .nc-battle-sheet footer button[data-command]')
    : null;
  if (!button || button.disabled) return undefined;
  const id = button.dataset.command ?? button.dataset.battleTargetSkill ?? button.dataset.battleSelectSkill;
  return id && id !== 'retreat' && id !== 'advance' && id !== 'world-pause' && id !== 'form-activate' && id !== 'form-pass' ? id : undefined;
}

const suppressedFocusRoots = new WeakSet<HTMLElement>();

export function restoreFocusWithoutTimelinePreview(
  root: HTMLElement,
  element: HTMLElement | null | undefined,
  options?: FocusOptions,
) {
  if (!element) return;
  suppressedFocusRoots.add(root);
  try {
    element.focus(options);
  } finally {
    suppressedFocusRoots.delete(root);
  }
}

export function bindBattleTimelinePreview(
  root: HTMLElement,
  getState: () => { save: NecromanceSave | undefined; choice: BattleChoices; resumed: boolean; playback: BattlePlayback; automatic: boolean; active: boolean },
) {
  let suppressedClickPos: { x: number; y: number } | null = null;
  const refresh = () => {
    const state = getState();
    if (!state.active || !state.save) return;
    const order = root.querySelector<HTMLElement>('.nc-battle .nb-order');
    if (!order) return;
    order.outerHTML = tacticalBattle(state.save, state.choice, state.resumed, state.playback, state.automatic).timelineHtml;
  };
  const setPreview = (nextSkill?: string) => {
    const state = getState();
    if (!state.active) return;
    const prev = state.choice.battlePreviewSkill;
    if ((prev || undefined) === (nextSkill || undefined)) return;
    if (nextSkill) state.choice.battlePreviewSkill = nextSkill;
    else delete state.choice.battlePreviewSkill;
    refresh();
  };
  root.addEventListener('click', event => {
    if (event.detail > 0 && timelinePreviewSkill(event.target)) {
      suppressedClickPos = { x: event.clientX, y: event.clientY };
    } else {
      suppressedClickPos = null;
    }
  }, true);
  root.addEventListener('mousemove', event => {
    if (!suppressedClickPos) return;
    if (event.clientX === suppressedClickPos.x && event.clientY === suppressedClickPos.y) return;
    suppressedClickPos = null;
    const nextSkill = timelinePreviewSkill(event.target);
    if (nextSkill) setPreview(nextSkill);
  });
  root.addEventListener('mouseover', event => {
    if (suppressedClickPos) {
      if (event.clientX === suppressedClickPos.x && event.clientY === suppressedClickPos.y) return;
      suppressedClickPos = null;
    }
    const nextSkill = timelinePreviewSkill(event.target);
    if (nextSkill) setPreview(nextSkill);
  });
  root.addEventListener('mouseout', event => {
    const state = getState();
    if (!state.active || !state.choice.battlePreviewSkill) return;
    const card = event.target instanceof Element ? event.target.closest('.nc-command-card, .nc-skill-sheet-row, .nc-battle-btn[data-command], .nc-battle-sheet footer button[data-command]') : null;
    if (!card) return;
    const related = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.nc-command-card, .nc-skill-sheet-row, .nc-battle-btn[data-command], .nc-battle-sheet footer button[data-command]') : null;
    if (related === card) return;
    setPreview(timelinePreviewSkill(event.relatedTarget));
  });
  root.addEventListener('focusin', event => {
    if (suppressedFocusRoots.has(root)) return;
    const nextSkill = timelinePreviewSkill(event.target);
    if (nextSkill) setPreview(nextSkill);
  });
  root.addEventListener('focusout', event => {
    const state = getState();
    if (!state.active || !state.choice.battlePreviewSkill) return;
    const card = event.target instanceof Element ? event.target.closest('.nc-command-card, .nc-skill-sheet-row, .nc-battle-btn[data-command], .nc-battle-sheet footer button[data-command]') : null;
    if (!card) return;
    setPreview(timelinePreviewSkill(event.relatedTarget));
  });
}

export function tacticalBattle(save: NecromanceSave, choice: BattleChoices, resumed: boolean, playback: BattlePlayback, automatic = false) {
  const formTuning = necromanceFormTuningForVersion(save.rules.rulesetVersion);
  const battle = save.combat!, ctrl = battle.control!, hero = save.identity.protagonistId;
  const protagonist = battle.participants.find(actor => actor.role === 'PROTAGONIST')!;
  const enemy = battle.participants.find(actor => actor.role === 'ENEMY')!;
  const active = battle.participants.find(actor => actor.id === battle.activeId);
  const paused = Boolean(save.world?.manualPause);
  const ready = battle.phase === 'WAITING_INPUT' && !paused;
  const tabs: Option[] = [['actions','行動'],['directive','指示'],['status','状態'],['form','魔神化'],['media','演出']];
  if (automatic) {
    tabs.splice(1,0,['skills','スキル']);
    tabs.push(['more','その他']);
  }
  const field = selectedValue(tabs, choice.battlePanel);
  let highlightedTarget = '';
  const alive = battle.participants.filter(actor => save.inventory.resourcesByOwner[actor.id].hp > 0);
  const undead = alive.filter(actor => actor.role === 'UNDEAD');
  const encounter = save.story?.encounters[battle.encounterId];
  const guardianHint = encounter?.definitionId === 'NBO_ENCOUNTER_GUARDIAN' && getNecromanceOpeningBoard(save)?.allClues;
  const encounterDef = encounter
    ? (hasNecromanceMonsterVarietyVersion(save.rules.rulesetVersion)
      ? resolveNecromanceEncounterDefinition(encounter.definitionId)
      : openingEncounterDefinitionForLegacy(encounter.definitionId))
    : undefined;
  const encounterTuning = openingEncounterCombatRules(save, encounter?.definitionId);
  const intentLabel = encounterTuning?.intentLabel;
  const directAttackLabel = encounterTuning?.directAttackLabel;
  const customEnemy = encounterDef && 'label' in encounterDef
    ? `${encounterDef.label}${'level' in encounterDef ? ` Lv.${encounterDef.level}` : ''}`
    : undefined;
  const resolvedEnemy = NecromanceExecutionRules.resolveEnemyTarget(battle.definition.enemyTarget ?? battle.definition.speciesId, save.rules.rulesetVersion);
  const enemyLabel = battle.storyActor?.label ?? customEnemy ?? (encounterDef?.origin === 'UNKNOWN' && resolvedEnemy.kind === 'SPECIES' ? '番獣' : resolvedEnemy.label);
  const undeadNames = battle.participants.filter(actor => actor.role === 'UNDEAD').map(actor => save.actors.undeadById[actor.id].name);
  const duplicateNames = new Set(undeadNames.filter((label, index) => undeadNames.indexOf(label) !== index));
  const actorNumber = (actor: Participant) => actor.role === 'UNDEAD' && duplicateNames.has(save.actors.undeadById[actor.id].name)
    ? individualNumber(save, actor.id) : '';
  const actorLabel = (actor: Participant) => {
    if (actor.role === 'PROTAGONIST') return '主人公';
    if (actor.role === 'ENEMY') return battle.storyActor?.label ?? '敵';
    if (actor.role === 'RESCUE') return '救援対象';
    const label = save.actors.undeadById[actor.id].name;
    const number = actorNumber(actor);
    return number ? `${number} ${label}` : label;
  };
  const name = (id: string) => {
    const actor = battle.participants.find(actor => actor.id === id);
    return actor ? actorLabel(actor) : '対象なし';
  };
  const targets = (id: string, abilityId: string): Option[] => alive
    .filter(actor => !abilityUnavailable(save, id, abilityId, actor.id, false, true))
    .map(actor => [actor.id, actorLabel(actor)]);
  const commands = new Map<string, Operation>();
  const hasInterrupt = hasNecromanceDemonFormInterrupt(save.rules.rulesetVersion);
  const formWindow = hasInterrupt ? activeFormActivationWindow(save) : null;
  const isFormWindow = hasInterrupt && battle.phase === 'FORM_WINDOW' && Boolean(formWindow?.isInterrupt);
  const canFormActivate = hasInterrupt && !paused && Boolean(formWindow && canActivateForm(save, formWindow.windowId));
  const canFormPass = isFormWindow && !paused && formPassUnavailable(save, formWindow!.windowId) === null;
  const interruptPending = hasInterrupt && isFormInterruptSkillPending(save);
  const formActivatePreview = canFormActivate ? previewNecromanceFormActivation(save, formWindow?.windowId) : undefined;
  if (battle.phase === 'AUTO_PENDING' && !paused && !automatic) commands.set('advance', { kind: 'ADVANCE' });
  if (canFormActivate && formWindow) commands.set('form-activate', { kind: 'FORM_ACTIVATE', windowId: formWindow.windowId });
  if (canFormPass && formWindow) commands.set('form-pass', { kind: 'FORM_PASS', windowId: formWindow.windowId });
  if (save.world) commands.set('world-pause', { kind: 'WORLD_SET_PAUSE', paused: !paused });
  if (ready) commands.set('retreat', { kind: 'RETREAT' });

  const intent = ctrl.enemyIntent;
  const commanderDuel = battle.storyActor?.origin.sourceId === campaignCommanderRules.encounter.origin.sourceId;
  const monarchBattle = battle.storyActor?.origin.sourceId === campaignFinaleRules.encounter.origin.sourceId;
  const duelProgress = commanderDuel ? '<p class="nb-intent" data-duel-progress>構えの妨害 ' +
    (ctrl.metrics.interrupts >= campaignCommanderRules.resolution.interrupts ? '済' : '未') + ' / 主人公の一撃 ' +
    (ctrl.metrics.heroDamage >= campaignCommanderRules.resolution.heroDamage ? '済' : '未') + '</p>' : '';
  const pending = ctrl.pendingDirective;
  const vital = (actor: Participant) => {
    const current = save.inventory.resourcesByOwner[actor.id];
    const down = current.hp === 0 ? actor.role === 'UNDEAD' ? ' / 離散' : ' / 戦闘不能' : '';
    return `<div class="nt-vital" data-actor-id="${esc(actor.id)}"><b>${esc(actor.role === 'ENEMY' ? enemyLabel : actorLabel(actor))}${down}</b>
      <span>HP ${current.hp}/${actor.stats.maxHp}</span>${actor.role !== 'ENEMY' ? '<span>SP ' + current.sp + '/' + actor.stats.maxSp + '</span>' : ''}</div>`;
  };

  const hasHeroInterrupt = hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion);
  const orderOptions: Option[] = [['keep', pending ? '現在の予約を維持' : '指示なし']];
  if (pending) orderOptions.push(['cancel', '現在の予約を取消']);
  if (hasHeroInterrupt) orderOptions.push([hero, '割り込み　' + actorLabel(protagonist)]);
  orderOptions.push(...undead.map(actor => [actor.id, '指示先　' + actorLabel(actor)] as const));
  const reservation = selectedValue(orderOptions, choice.battleDirective);
  const receiver = undead.find(actor => actor.id === reservation);
  const interruptReceiver = hasHeroInterrupt && reservation === hero ? protagonist : null;
  const hasTactics = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const policyActors: Option[] = [['', '方針変更なし'], ...undead.map(actor => [actor.id, '方針　' + actorLabel(actor)] as const)];
  const policyActor = selectedValue(policyActors, choice.battlePolicyActor);
  const currentPolicy = ctrl.policies[policyActor];
  const policy = selectedValue(Object.entries(policyNames), choice['battlePolicy-' + policyActor] ?? currentPolicy) as NecromancePolicy;
  let directive: Directive | 'CANCEL' | null = reservation === 'cancel' ? 'CANCEL' : null;
  const policyChanges: Record<string, NecromancePolicy> = {};
  if (!hasTactics && policyActor && policy !== currentPolicy) policyChanges[policyActor] = policy;
  let directiveFields = '';
  if (receiver) {
    const individual = save.actors.undeadById[receiver.id];
    const abilities = ['NRA_UNDEAD_ATTACK', 'NRA_UNDEAD_GUARD', Rules.species(individual.origin.speciesId).abilityId];
    const options: Option[] = abilities.map(id => [id, abilityName(id) + ' / ' + Rules.ability(id).spCost + ' SP']);
    const abilityId = selectedValue(options, choice['directiveAbility-' + receiver.id]);
    const candidates = targets(receiver.id, abilityId);
    const targetId = selectedValue(candidates, choice['directiveTarget-' + receiver.id + '-' + abilityId]);
    if (targetId) directive = { actorId: receiver.id, abilityId, targetId };
    if (field === 'directive' && choice.battleOrders !== 'policy') highlightedTarget = targetId;
    const costReason = targetId && abilityUnavailable(save, receiver.id, abilityId, targetId);
    directiveFields = `<div class="no-controls">${selectField('directiveAbility-' + receiver.id, '指示する技', options, abilityId)}
      ${selectField('directiveTarget-' + receiver.id + '-' + abilityId, '指示の対象', candidates, targetId)}</div>
      <p>${!targetId ? '対象を選べる技に変更してください。' : costReason ? '現在は' + (reasons[costReason] ?? '実行不可') + '。実行時に使えなければ自律行動へ移ります。' : '本人の行動に添え、死霊の次手番に実行。'}</p>`;
  } else if (interruptReceiver) {
    const loadout = save.progression.training!.loadout;
    const demonActive = formAllowsDemon(save, 'NONE');
    const abilities = [...new Set(['NRA_HERO_ATTACK', ...equippedHeroAbilities(loadout),
      ...(demonActive ? allowedDemonFormAbilitiesForSave(save) : [])])];
    const options: Option[] = abilities.map(id => [id, abilityName(id) + ' / ' + resolveNecromanceAbility(id, save.rules.rulesetVersion).spCost + ' SP']);
    const abilityId = selectedValue(options, choice['directiveAbility-' + hero]);
    const candidates = targets(hero, abilityId);
    const targetId = selectedValue(candidates, choice['directiveTarget-' + hero + '-' + abilityId]);
    if (targetId) directive = { actorId: hero, abilityId, targetId };
    if (field === 'directive' && choice.battleOrders !== 'policy') highlightedTarget = targetId;
    const costReason = targetId && abilityUnavailable(save, hero, abilityId, targetId);
    directiveFields = `<div class="no-controls">${selectField('directiveAbility-' + hero, '割り込む技', options, abilityId)}
      ${selectField('directiveTarget-' + hero + '-' + abilityId, '割り込みの対象', candidates, targetId)}</div>
      <p>${!targetId ? '対象を選べる技に変更してください。' : costReason ? '現在は' + (reasons[costReason] ?? '実行不可') + '。実行時に使えなければ失効します。' : '次の敵手番の直前に割り込んで実行。'}</p>`;
  }
  const pendingLabel = pending ? `${pending.actorId === hero ? '割り込み予約：' : ''}${name(pending.actorId)}・${abilityName(pending.abilityId)} → ${name(pending.targetId)}` : 'なし';
  const forecastActor = active?.role === 'UNDEAD' ? active : receiver ?? undead.find(actor => actor.id === policyActor) ?? undead[0];
  const forecast = !hasTactics && forecastActor && ctrl.skipActorId !== forecastActor.id ? predictNecromanceUndeadAction(save, forecastActor.id) : null;
  const statusText = ctrl.skipActorId ? `${name(ctrl.skipActorId)}は今回行動不能。` : '';
  const statusOptions: Option[] = battle.participants.map(actor => [actor.id, actorLabel(actor)]);
  const statusId = selectedValue(statusOptions, choice.battleStatus);
  const statusActor = battle.participants.find(actor => actor.id === statusId)!;
  const statuses = ctrl.statuses.filter(status => status.targetId === statusId).map(status =>
    (status.kind === 'POISON' ? '毒' : '行動阻害') + ' 残り ' + status.remainingOpportunities + ' 機会');
  const effects = ctrl.effects.filter(effect => effect.targetId === statusId).map(effect =>
    effect.boundOmenId && effect.omenReductionBps
      ? `${abilityName(effect.sourceAbilityId)}（この予兆の大技 ${Math.round(effect.omenReductionBps / 100)}% 軽減・1回・汎用護りと非加算）`
      : effect.consumeOnAttack && effect.attackBonusBps
        ? `${abilityName(effect.sourceAbilityId)}（次回攻撃 +${Math.round(effect.attackBonusBps / 100)}% / ${name(effect.ownerId)}の機会 ${effect.expiresAtOpportunity} で終了）`
        : (effect.kind === 'GUARD' ? '防護' : '支援') + ' ' + (effect.remainingPool ?? effect.power) +
          ' / ' + name(effect.ownerId) + 'の機会 ' + effect.expiresAtOpportunity + ' で終了');
  const activeEnemyGuard = battle.phase !== 'SETTLED' ? ctrl.enemyGuard?.active ?? null : null;
  if (activeEnemyGuard && statusId === enemy.id) {
    effects.push(`自己防護（被ダメージ ${Math.round(activeEnemyGuard.reductionBps / 100)}% 軽減）`);
  }
  const activeBossFrenzy = battle.phase !== 'SETTLED' && ctrl.bossFrenzy && ctrl.bossFrenzy.stage > 0 ? ctrl.bossFrenzy : null;
  const frenzyDelayBlocked = Boolean(activeBossFrenzy && activeBossFrenzy.bindDelayScaleBps !== undefined && activeBossFrenzy.bindDelayScaleBps <= 0);
  if (activeBossFrenzy && statusId === enemy.id) {
    const dmgPct = Math.round(activeBossFrenzy.directAttackPowerBonusBps / 100);
    effects.push(`狂暴化（段階${activeBossFrenzy.stage}/${activeBossFrenzy.maxStage}・直撃+${dmgPct}%・溜め短縮-${activeBossFrenzy.windupReductionCounts}${frenzyDelayBlocked ? '・狂暴化で遅延不可' : ''}）`);
  }
  const hasBossBreakUi = hasNecromanceBossBreak(save.rules.rulesetVersion);
  const breakIntent = battle.phase !== 'SETTLED' && hasBossBreakUi && intent?.breakThreshold !== undefined ? intent : null;
  const omenDisrupted = Boolean(intent && !intent.broken && (intent.disruptionUsed || (intent.omenId && (ctrl.form?.omenDelayCounts?.[intent.omenId] ?? 0) >= 1)));
  if (breakIntent && statusId === enemy.id) {
    const current = breakIntent.breakGauge ?? 0;
    const threshold = breakIntent.breakThreshold!;
    const remaining = necromanceIntentBreakRemaining(breakIntent)!;
    const stage = necromanceBreakGaugeStage(current, threshold);
    effects.push(`ブレイクゲージ 残り ${remaining}/${threshold}（${necromanceBreakGaugeStageLabel(stage)}）`);
    if (omenDisrupted) effects.push('妨害済み');
  }
  if (battle.phase !== 'SETTLED' && ctrl.breakWeakPoint?.targetId === statusId) {
    effects.push('弱点露出（次の味方行動のダメージ増加）');
  }
  if (ctrl.binding?.targetId === statusId) effects.push('拘束中');
  const form = ctrl.form?.state;
  const modeOptions: Option[] = [['NONE', '形態を維持']];
  if (!hasInterrupt && form?.kind === 'READY') modeOptions.push(['ACTIVATE', '魔神化を起動']);
  if (form?.kind === 'ACTIVE') modeOptions.push(['DISMISS', '魔神化を解除']);
  const mode = selectedValue(modeOptions, choice.battleForm) as 'NONE' | 'ACTIVATE' | 'DISMISS';
  const demon = hasInterrupt ? form?.kind === 'ACTIVE' && mode !== 'DISMISS' : formAllowsDemon(save, mode);
  const training = save.progression.training!.loadout;
  const equipped = equippedHeroAbilities(training);
  const equippedInterrupt = equipped.find(id => ['BIND', 'INTERRUPT'].includes(resolveNecromanceAbility(id, save.rules.rulesetVersion).effect)) ?? null;
  const heroBasicAbilities = hasHeroInterrupt ? ['NRA_HERO_ATTACK'] : ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND'];
  const jobDemonIds = hasInterrupt && demon ? currentJobDemonFormSkills(save).map(skill => skill.abilityId) : [];
  const commonDemonIds = demon ? allowedDemonFormAbilitiesForSave(save).filter(id => !jobDemonIds.includes(id)) : [];
  const skillIds = [...new Set([...jobDemonIds, ...heroBasicAbilities, equippedInterrupt ?? null, ...equipped,
    ...commonDemonIds].filter((id): id is string => id !== null))];
  const canChooseAllies = skillIds.some(id => ['ALLY', 'DEPLOYED_UNDEAD'].includes(necromanceEffectiveAbilityTarget(resolveNecromanceAbility(id, save.rules.rulesetVersion), save.rules.rulesetVersion)));
  const allyOptions: Option[] = alive.filter(actor => actor.role !== 'ENEMY').map(actor => [actor.id, actorLabel(actor)]);
  const ally = selectedValue(allyOptions, choice.battleAlly ?? (monarchBattle ? intent?.targetId : undefined) ?? hero);
  const bindingTarget = ctrl.binding?.targetId ?? '';
  const binding = canReleaseNecromanceBinding(save, 'NRA_DEMON_STRIKE', bindingTarget);
  const isRelease = choice.battleBinding === 'RELEASE' && binding && demon;
  const allyTarget = ready && canChooseAllies ? '<div class="no-controls">' +
    selectField('battleAlly', '味方を対象にする技の対象', allyOptions, ally) + '</div>' : '';

  const cueText = playback.cues.map(cue => playback.description(cue, name, abilityName, intentLabel, directAttackLabel));
  const cueMarkup = playback.cues.length ? `<p class="nt-cue" role="status">${playback.cues.map((cue, index) =>
    `<span data-cue-kind="${cue.kind}"${cue.detail ? ` data-cue-detail="${esc(cue.detail)}"` : ''} data-cue-id="${esc(cue.eventId)}">${esc(cueText[index])}</span>`).join('')}</p>` : '';
  const preference = (key: 'motion' | 'sound' | 'haptics', label: string) =>
    '<div class="no-controls">' + selectField('media-' + key, label, [['off', label + 'なし'], ['on', label + 'あり']], playback[key] ? 'on' : 'off') + '</div>';
  const showPolicies = !hasTactics && choice.battleOrders === 'policy';
  const biasControls = ready && undead.length && hasTactics
    ? '<div class="no-controls" role="group" aria-label="作戦の寄せ">' +
      (Object.entries(necromanceUndeadTacticsRules.biases) as [NecromanceTacticBias, string][]).map(([bias, label]) => {
        const id = 'tactic-bias-' + bias;
        const current = bias === (ctrl.tacticBias ?? 'LIST');
        if (!current) commands.set(id, { kind: 'SET_TACTIC_BIAS', bias });
        return `<button type="button" data-command="${id}" aria-pressed="${current}" ${current ? 'disabled' : ''}>${label}</button>`;
      }).join('') + '</div>' : '';
  const guardCaps = hasBossBreakUi ? necromanceBossBreakRules : necromanceBattleRedesignStage1Rules;
  const guardLimit = hasHeroInterrupt
    ? `防護の軽減上限：通常 ${guardCaps.guardAbsorbCapBps / 100}%／大技 ${guardCaps.guardAbsorbCapHeavyBps / 100}%` : '';
  const statusRoleLabels = { PROTAGONIST: '味方', UNDEAD: '味方', RESCUE: '生者', ENEMY: '敵' } as const;
  const statusRes = save.inventory.resourcesByOwner[statusActor.id];
  const statusDisplayName = statusActor.role === 'ENEMY' ? enemyLabel : actorLabel(statusActor);
  const statusTurnNote = statusActor.id === battle.activeId
    ? '現在の手番です。'
    : statusRes.hp === 0
      ? (statusActor.role === 'UNDEAD' ? '離散中です。' : '行動不能です。')
      : '行動可能です。';
  const unitPickerChips = `<div class="nc-unit-picker-chips" role="group" aria-label="確認するユニットを切替">${battle.participants.map(actor => {
    const label = actor.role === 'ENEMY' ? enemyLabel : actorLabel(actor);
    return `<button type="button" class="nc-unit-chip" data-battle-inspect-actor="${esc(actor.id)}" data-role="${actor.role}" aria-pressed="${actor.id === statusId}">${esc(label)}</button>`;
  }).join('')}</div>`;
  const unitDetailCard = `<div class="nc-unit-detail-card" data-unit-detail-actor="${esc(statusActor.id)}" data-unit-detail-role="${statusActor.role}">
    <div class="nc-unit-detail-portrait">${battleFace(save, statusActor)}</div>
    <div class="nc-unit-detail-body">
      <div class="nc-unit-detail-head"><strong>${esc(statusDisplayName)}</strong><small>${statusRoleLabels[statusActor.role]}</small></div>
      <div class="nc-unit-detail-vitals"><span>HP ${statusRes.hp} / ${statusActor.stats.maxHp}</span>${statusActor.role !== 'ENEMY' && statusActor.role !== 'RESCUE' ? `<b>SP ${statusRes.sp} / ${statusActor.stats.maxSp}</b>` : ''}</div>
      <p class="nc-unit-detail-note">${esc(statusTurnNote)}</p>
    </div>
  </div>`;
  const heroResource = save.inventory.resourcesByOwner[hero];
  const panels: Record<string, string> = {
    directive: `<p>実行待ち　${esc(pendingLabel)}</p>
      ${biasControls}
      ${ready && (undead.length || hasHeroInterrupt) ? '<div class="no-controls">' + (!hasTactics && undead.length ? selectField('battleOrders', '指示画面の項目', [['directive','任意指示'],['policy','自律方針']], showPolicies ? 'policy' : 'directive') : '') +
        (showPolicies && undead.length ? selectField('battlePolicyActor', '方針を変える死霊', policyActors, policyActor) : selectField('battleDirective', '任意指示', orderOptions, reservation)) + '</div>' +
        (showPolicies && undead.length ? (policyActor ? '<div class="no-controls">' + selectField('battlePolicy-' + policyActor, 'この戦闘の自律方針', Object.entries(policyNames), policy) + '</div>' : '') : directiveFields)
        : '<p>' + (ready ? '出撃中の死霊はいません。' : '主人公の手番で指示できます。') + '</p>'}
      ${hasTactics ? '' : forecast && forecastActor ? `<p>現時点の見通し　${esc(actorLabel(forecastActor))}・${policyNames[ctrl.policies[forecastActor.id]]}。
      ${esc(abilityName(forecast.abilityId))} → ${esc(name(forecast.targetId))}${forecast.fallbackReason ? '（' + esc(reasons[forecast.fallbackReason] ?? '自律行動') + '）' : ''}。</p>` : '<p>行動を予測できる死霊はいません。</p>'}
      ${showPolicies && undead.length ? '<p>方針は主人公の行動に添えて変更します。</p>' : (receiver || interruptReceiver) ? '' : '<p>指示は編成で一件。主人公の行動に添えて確定します。</p>'}`,
    status: `${automatic ? unitDetailCard + unitPickerChips : vital(statusActor)}
      ${automatic ? '' : `<div class="no-controls nc-compat-select">${selectField('battleStatus', '状態を確認する対象', statusOptions, statusId)}</div>`}
      <p class="nc-status-effects">${esc([...statuses, ...effects].join('。') || '持続中の効果・状態異常はありません。')}</p>
      ${guardLimit ? `<p class="nc-status-note">${esc(guardLimit)}</p>` : ''}
      <p class="nc-status-note">${ctrl.interruptImmuneUntil > battle.count ? '敵は中断耐性中です。' : hasBossBreakUi ? 'ボスの構えは攻撃や拘束でゲージを削りきると止められます。削りきれない時は防護で被害を抑えられます。' : '構えには拘束や防護で対処できます。'}</p>`,
    media: `${preference('motion', '動き')}${preference('sound', '効果音')}${preference('haptics', '振動')}
      ${save.world && !paused ? '<div class="no-controls"><button type="button" data-command="world-pause">世界時間を停止</button></div>' : ''}
      <p>消音時も結果は文字で確認できます。端末の動きを減らす設定を優先します。</p>`,
    form: `<p><strong>主人公の魔神化</strong>　${esc(formSummary(save))}</p>
      <p>勇者の技は主人公の行動。同居する親友と協力して、主人公自身が変容します。</p>
      ${ready && modeOptions.length > 1 ? '<div class="no-controls">' + selectField('battleForm', '行動に添える形態操作', modeOptions, mode) + '</div>' : ''}
      ${ready && binding && demon ? '<div class="no-controls">' + selectField('battleBinding', '魔神技での拘束の扱い', [['KEEP','拘束を維持'],['RELEASE','魔神の打撃で拘束を放出']], isRelease ? 'RELEASE' : 'KEEP') + '</div>' : ''}
      ${mode !== 'NONE' ? automatic ? '<button type="button" data-battle-panel="actions" data-form-choose-action>' +
        (mode === 'ACTIVATE' ? '魔神化して使う技を選ぶ' : '解除して使う技を選ぶ') + '</button>' : '<p>行動画面で技を選ぶと確定します。</p>' : ''}`,
    more: ready ? '<button type="button" class="nc-retreat" data-command="retreat">戦闘から撤退する</button>' : '',
  };
  const board = getNecromanceOpeningBoard(save);
  const boardLocation = board?.unitedFlow && board.tiles.find(tile => tile.id === board.current)?.label;
  const where = encounter && isBellTowerMidbossEncounterId(encounter.definitionId) ? necromanceBellTowerMidbossRules.areaLabel :
    save.campaign?.active ? projectNecromanceCampaign(save).label : hasOpeningRuntime(save) ? boardLocation || getNecromanceOpeningProgress(save).location.label :
    ctrl.objective === 'RESCUE' ? '救援の検証戦' : '魔神化の検証戦';
  const skillTargetStep = automatic && field === 'skills' && choice.battleSkillPicked === '1';
  const skillId = selectedValue(skillIds.map(id => [id, abilityName(id)]), choice.battleSkill);
  let skillPanel = '';
  let skillConfirm = '';
  let skillConfirmLabel = '';
  let skillConfirmDisabled = true;
  let skillCost = '';
  let skillAfterSpNote = '';
  let selectedPreview: ReturnType<typeof previewNecromanceTacticalAction>;
  let targetCandidates: string[] = [];

  const currentOrder = previewNecromanceCombatOrder(save);
  const priorLanding = currentOrder.findIndex(entry => entry.id === enemy.id);
  const liveIntent = intent && !intent.broken ? intent : null;
  let standardNextAt: number | undefined;
  const forecastText = (preview: NonNullable<ReturnType<typeof previewNecromanceTacticalAction>>, compact = false) => {
    if (preview.outcome) return 'この一手で戦闘終了';
    const heroPosition = preview.order.findIndex(entry => entry.id === hero);
    const landing = preview.intent && !preview.intent.broken
      ? preview.order.findIndex(entry => entry.id === enemy.id) : -1;
    const newlyBefore = liveIntent && landing >= 0
      ? preview.order.slice(0, landing).filter(entry => entry.id === hero ||
          currentOrder.findIndex(turn => turn.id === entry.id) > priorLanding)
      : [];
    const remaining = preview.breakRemaining;
    const guard = preview.omenGuard;
    const result = preview.interrupted ? 'この一手で中断'
      : preview.effectTooLate ? '妨害が大技の発動に間に合わない'
      : preview.immune ? '中断耐性中のため妨害は効かない'
      : guard === 'COVERS' ? '大技は止まらないが被害を抑える'
      : guard === 'EXPIRES' ? '大技の前に護りが切れる'
      : guard === 'OTHER_TARGET' ? '大技の対象を護れない'
      : guard === 'NO_EFFECT' ? '大技への護りは強まらない'
      : newlyBefore.length ? `${newlyBefore.map(entry => name(entry.id)).join('、')}が大技の前に行動予定`
      : landing === 0 && remaining !== undefined && remaining > 0 ? '次の味方手番は大技に間に合わない'
      : preview.delayCapped ? 'この予兆は妨害済み'
      : preview.frenzyDelayBlocked && !preview.delayedCounts ? '狂暴化で遅延不可'
      : preview.delayedCounts ? `大技を${preview.delayedCounts}遅らせる`
      : liveIntent && preview.intent && preview.intent.resolveAt > liveIntent.resolveAt ? '大技を遅らせる'
      : '';
    return [
      heroPosition >= 0 ? `${compact ? '次手番' : '主人公の次手番は'}${heroPosition + 1}番目` : '',
      preview.healed ? `HP +${preview.healed} 回復` : '',
      preview.aegisOmenBound ? `予兆結界 ${Math.round((preview.omenReductionBps ?? 5500) / 100)}%軽減` : '',
      preview.brokenBonusTriggeredBps ? `ブレイク追撃 +${Math.round(preview.brokenBonusTriggeredBps / 100)}%` : '',
      preview.oathLinkTriggered ? '死霊連携成立' : '',
      remaining !== undefined && preview.breakRemoved !== undefined ? `ブレイク ${preview.breakRemoved}削り・残り${remaining}` : '',
      preview.riftFollowUpGranted ? '次攻撃強化' : '',
      !guard && !preview.interrupted && !preview.immune && remaining !== undefined && remaining > 0 ? '削りが足りない' : '',
      result,
      compact && standardNextAt !== undefined && heroPosition >= 0 && preview.order[heroPosition].nextAt > standardNextAt
        ? '攻撃より手番が遅い' : '',
      compact ? `使用後SP ${preview.spAfter}` : '',
    ].filter(Boolean).join('。');
  };
  const directSkills = new Set<string>();
  let instantTarget = false;
  const skillForecasts = new Map<string, string>();
  const skillValidityNotes = new Map<string, BattleSkillValidityNote>();
  const deckCards: ActionCardItem[] = skillIds.map(id => {
    const a = resolveNecromanceAbility(id, save.rules.rulesetVersion);
    const jobSkillSpec = hasInterrupt ? necromanceDemonFormJobSkillSpec(save.rules.rulesetVersion, id) : undefined;
    const possible = targets(hero, id);
    const partyOrder = ['NRA_FUNERAL_ORDER', 'NRA_HAUL_ORDER', 'NRA_NAME_ORDER', 'NRA_ALL_NAMES_ORDER'].includes(id);
    const chooseTarget = !partyOrder && automatic && possible.length > 1;
    const targetKey = 'battleTarget-' + id;
    const guardTarget = a.effect === 'GUARD' && possible.some(([candidate]) => candidate === liveIntent?.targetId)
      ? liveIntent!.targetId : undefined;
    const targetId = skillTargetStep && skillId === id
      ? selectedValue(possible, choice[targetKey] ?? guardTarget ?? possible[0]?.[0])
      : chooseTarget
        ? selectedValue([['','対象を選ぶ'],...possible], choice[targetKey])
        : selectedValue(possible, automatic || a.target === 'DEPLOYED_UNDEAD' && ally === hero ? undefined : ally);
    const fallbackReasonTarget = a.target === 'ALLY'
      ? (liveIntent?.targetId && alive.some(actor => actor.id === liveIntent.targetId) ? liveIntent.targetId : hero)
      : a.target === 'ENEMY'
        ? enemy.id
        : a.target === 'SELF'
          ? hero
          : '';
    const reasonCode = abilityUnavailable(save, hero, id, targetId || possible[0]?.[0] || fallbackReasonTarget, true, demon) ?? formActionUnavailable(save, mode, id);
    const reason = reasonCode ? reasons[reasonCode] ?? '現在は使用不可' : receiver && !directive ? '指示の対象なし' : '';
    const validityNote = resolveBattleSkillValidityNote(save, id, reasonCode);
    if (validityNote) skillValidityNotes.set(id, validityNote);
    const actionForTarget = (targetId: string): NecromanceTacticalAction => ctrl.form
      ? {kind:'ACT_FORM',abilityId:id,targetId,mode,directive,policyChanges,
          strikeBinding:isRelease&&id==='NRA_DEMON_STRIKE'&&targetId===bindingTarget?'RELEASE':'KEEP'}
      : {kind:'ACT_TACTICAL',abilityId:id,targetId,directive,policyChanges};
    if (ready && targetId && !reason && (!chooseTarget || field === 'skills' && skillId === id)) {
      commands.set(id, actionForTarget(targetId));
    }
    if (ready && field === 'skills' && !skillTargetStep && !reason) {
      const forecastTarget = guardTarget || targetId || possible[0]?.[0];
      const preview = forecastTarget ? previewNecromanceTacticalAction(save, actionForTarget(forecastTarget)) : undefined;
      if (preview && !partyOrder && possible.length === 1 && commands.has(id)) directSkills.add(id);
      if (preview && id === 'NRA_HERO_ATTACK') standardNextAt = preview.order.find(entry => entry.id === hero)?.nextAt;
      if (preview && liveIntent) skillForecasts.set(id, (chooseTarget ? `${name(forecastTarget)}に使用時。` : '') + forecastText(preview, true));
    }
    const cost = a.spCost + (mode === 'ACTIVATE' ? formTuning.activationSp : 0);
    const waitLabel = '選択時に手番の並びを予告';
    const tierLabel = hasTactics ? necromancePotencyTierLabel(a.effect, a.potencyBps, save.rules.rulesetVersion) : undefined;
    const basisLabel = hasTactics ? necromanceSkillBasisLabel(a, hasEquipmentStats(save), save.rules.rulesetVersion) : undefined;
    const skillDesc = abilityDescription(id, save.rules.rulesetVersion);
    if (field === 'skills' && skillId === id) {
      highlightedTarget = skillTargetStep ? targetId : '';
      if (ready && skillTargetStep) targetCandidates = possible.map(([candidateId]) => candidateId);
      const action = skillTargetStep ? commands.get(id) as NecromanceTacticalAction | undefined : undefined;
      selectedPreview = action ? previewNecromanceTacticalAction(save, action) : undefined;
      skillAfterSpNote = selectedPreview
        ? `使用後 SP ${heroResource.sp} → ${selectedPreview.spAfter} / ${protagonist.stats.maxSp}`
        : `SP ${heroResource.sp} / ${protagonist.stats.maxSp}`;
      skillCost = skillTargetStep
        ? `${abilityName(id)} · SP ${cost}${directive === 'CANCEL' ? ' · 指示を取消' : directive ? ' · 指示あり' : ''}`
        : `SP ${heroResource.sp} / ${protagonist.stats.maxSp}${directive === 'CANCEL' ? ' · 指示を取消' : directive ? ' · 指示あり' : ''}`;
      instantTarget = skillTargetStep && chooseTarget;
      const targetCards = partyOrder ? '<p>対象 · 出撃中の死霊全員</p>' : skillTargetStep ? `<div class="nc-target-cards" data-target-picker-cards role="group" aria-label="スキル対象を選択">${possible.map(([candidateId, candidateName]) => {
        const candidateActor = battle.participants.find(actor => actor.id === candidateId);
        const candidateRes = save.inventory.resourcesByOwner[candidateId];
        const displayTargetName = candidateActor?.role === 'ENEMY' ? enemyLabel : candidateName;
        const selected = candidateId === targetId;
        const candidate = actionForTarget(candidateId);
        const prediction = ready && (!receiver || directive) && !formActionUnavailable(save, mode, id)
          && !abilityUnavailable(save, hero, id, candidateId, true, demon)
          ? previewNecromanceTacticalAction(save, candidate) : undefined;
        const key = `target:${save.revision}:${id}:${candidateId}`;
        if (prediction && instantTarget) commands.set(key, candidate);
        return `<button type="button" class="nc-target-card nc-ink-frame"${instantTarget ? prediction ? ` data-command="${esc(key)}"` : ' disabled' : ''} data-battle-choose-target="${esc(candidateId)}" data-battle-target-key="${esc(targetKey)}" aria-pressed="${selected}">
          ${candidateActor ? `<span class="nc-target-card-face">${battleFace(save, candidateActor)}</span>` : ''}
          <span class="nc-target-card-info"><strong>${esc(displayTargetName)}</strong>${candidateActor && candidateRes && candidateActor.role !== 'ENEMY' ? `<small>HP ${candidateRes.hp} / ${candidateActor.stats.maxHp} · SP ${candidateRes.sp}</small>` : ''}</span>
          <b class="nc-target-card-badge">${instantTarget ? prediction ? esc(forecastText(prediction, true)) : '使用不可' : selected ? '選択中' : ''}</b>
        </button>`;
      }).join('')}</div>` : '';
      const selectedTargetActor = battle.participants.find(actor => actor.id === targetId);
      const selectedTargetName = partyOrder ? '死霊全員' : targetId ? (selectedTargetActor?.role === 'ENEMY' ? enemyLabel : name(targetId)) : '';
      skillPanel = skillTargetStep ? `${targetCards}
        <div class="nc-skill-detail-box" data-skill-detail-box="${esc(id)}">
          <p>${esc(skillDesc || effectNames[a.effect])}${tierLabel ? `（${esc(tierLabel)}）` : ''}</p>
          ${validityNote ? `<p class="nc-skill-validity-note" data-skill-validity-note="${validityNote.kind}">${esc(validityNote.text)}</p>` : ''}
          ${reason ? `<p class="nc-skill-detail-reason">${esc(reason)}</p>` : ''}
        </div>` : '';
      skillConfirmLabel = selectedTargetName ? `${selectedTargetName}に使う` : `${abilityName(id)}を使う`;
      skillConfirmDisabled = !ready || !targetId || Boolean(reason);
      skillConfirm = ready ? `<button type="button" data-command="${esc(id)}" ${skillConfirmDisabled ? 'disabled' : ''}>${adoptedSkillIconImg(id)}${esc(skillConfirmLabel)}</button>` : '';
    }
    const kind: ActionCardKind = demon && id.startsWith('NRA_DEMON') ? 'demon' :
      a.source === 'NECROMANCY' ? 'spell' :
      a.effect === 'GUARD' || a.effect === 'INTERRUPT' ? 'tactic' : 'normal';
    return {
      id,
      commandId: id,
      title: abilityName(id),
      reserved: pending?.actorId === hero && pending.abilityId === id,
      kind,
      tierLabel,
      basisLabel,
      description: skillDesc,
      shortDescription: jobSkillSpec?.shortDescription ?? (id === 'NRA_HERO_ATTACK' ? '標準の速さ' :
        id === 'NRA_HERO_DEFEND' ? guardLimit ? '軽減は最大七割' : '自分への攻撃に備える' :
        hasBossBreakUi && a.effect === 'GUARD' ? '味方単体・大技の被害を軽減' :
        hasBossBreakUi && (a.effect === 'BIND' || a.effect === 'INTERRUPT') ? '敵単体・着弾遅延＋ゲージを削る' :
        hasBossBreakUi && a.effect === 'DAMAGE' ? '敵単体・通常攻撃よりゲージを削る' :
        id === 'NRA_BIND' && hasHeroInterrupt ? '敵の構えを崩す' : {
          DAMAGE: '敵を攻める', GUARD: '味方を護る', INTERRUPT: '敵の行動を妨げる',
          BIND: '敵の動きを拘束する', SUPPORT: '味方の働きを支える',
        }[a.effect]),
      targetLabel:partyOrder ? '死霊全員' : chooseTarget?'対象を選ぶ':targetId?name(targetId):'対象なし',
      waitLabel,
      chooseTarget,
      spCost: cost,
      costLabel: automatic ? `${cost} SP` : `${sourceNames[a.source]} / ${cost} SP`,
      disabled: Boolean(reason),
      reason: reason || undefined,
    };
  });

  const draft = [directive === 'CANCEL' ? '予約を取消' : directive ?
    name(directive.actorId)+'・'+abilityName(directive.abilityId)+' → '+name(directive.targetId)+'（'+resolveNecromanceAbility(directive.abilityId, save.rules.rulesetVersion).spCost+(directive.actorId === hero ? ' SPは敵手番直前に実行時支払い' : ' SPは死霊が実行時に支払う')+'）'+(pending?' / 前の予約を置換':'') : '',
    ...Object.entries(policyChanges).map(([id,p])=>name(id)+'の方針を'+policyNames[p]+'へ変更'),
    mode==='ACTIVATE'?'魔神化を起動（起動 '+formTuning.activationSp+' SPを各技の表示費用に含む）':mode==='DISMISS'?'魔神化を解除':''].filter(Boolean).join('。');
  const interruptImmune = ctrl.interruptImmuneUntil > battle.count;
  // Older checkpoints may have folded away every previous break event.
  const guideBind = ready && intent && !intent.broken && !interruptImmune &&
    !save.progression.firstBreakSucceeded &&
    NECROMANCE_EXECUTION_REGISTRY[save.receipts.initial.rulesetVersion]?.includes('FIRST_ENCOUNTER_BREAK') &&
    equipped.includes('NRA_BIND') && !abilityUnavailable(save, hero, 'NRA_BIND', enemy.id);
  const interruptible = Boolean(intent && !interruptImmune);
  const tunedRescue = ctrl.objective === 'RESCUE' && openingRescueCombatRules(save, save.story?.encounters[battle.encounterId]?.definitionId);
  const interruptUnavailable = equippedInterrupt ? abilityUnavailable(save, hero, equippedInterrupt, enemy.id) : 'NOT_EQUIPPED';
  const targetActor = intent ? battle.participants.find(actor => actor.id === intent.targetId) : undefined;
  const heroDefendWait = NecromanceExecutionRules.wait(Rules.ability('NRA_HERO_DEFEND').nextWait, protagonist.stats.agi);
  const heroDefendCovers = Boolean(!hasHeroInterrupt && intent && intent.targetId === hero && battle.count + heroDefendWait > intent.resolveAt);
  const allyGuardId = intent && (hasHeroInterrupt || intent.targetId !== hero)
    ? skillIds.find(id => {
        const a = resolveNecromanceAbility(id, save.rules.rulesetVersion);
        return a.effect === 'GUARD' && (a.target === 'ALLY' || a.target === 'DEPLOYED_UNDEAD') &&
          !abilityUnavailable(save, hero, id, intent.targetId, true, demon) &&
          battle.count + NecromanceExecutionRules.wait(a.nextWait, protagonist.stats.agi) > intent.resolveAt;
      })
    : undefined;
  const targetCanSelfGuard = Boolean(
    intent && targetActor && targetActor.role === 'UNDEAD' &&
    (targetActor.nextAt < intent.resolveAt || (targetActor.nextAt === intent.resolveAt && targetActor.tieKey < enemy.tieKey)) &&
    targetActor.nextAt + NecromanceExecutionRules.wait(Rules.ability('NRA_UNDEAD_GUARD').nextWait, targetActor.stats.agi) > intent.resolveAt
  );
  const bellDefenseHint = !intent ? '' :
    !hasHeroInterrupt && intent.targetId === hero
      ? (heroDefendCovers ? '身構え（0 SP）で軽減' : '発動直前の手番で身構えが有効')
      : allyGuardId ? `${abilityName(allyGuardId)}で${name(intent.targetId)}を防護`
      : targetCanSelfGuard ? `${name(intent.targetId)}へ「指示」で防御を予約可能`
      : hasHeroInterrupt ? `${name(intent.targetId)}への防護は間に合わない` : `${name(intent.targetId)}への防護は間に合わない（身構えは主人公専用）`;
  const breakRemaining = necromanceIntentBreakRemaining(breakIntent) ?? 0;
  const breakStage = breakIntent ? necromanceBreakGaugeStage(breakIntent.breakGauge ?? 0, breakIntent.breakThreshold!) : null;
  const weakPointOpen = battle.phase !== 'SETTLED' && Boolean(ctrl.breakWeakPoint);
  const countermeasure = breakIntent ?
    (breakIntent.broken
      ? (weakPointOpen ? '大技を止めた。次の味方行動で弱点を突けます。' : '大技を止めた。追撃やSP回復の好機です。') :
      interruptible && equippedInterrupt && !interruptUnavailable
        ? `攻撃や${abilityName(equippedInterrupt)}でブレイクゲージを削り、ゼロで大技を阻止。`
        : '攻撃でブレイクゲージを削り、ゼロで大技を阻止。削りきれない時は防護で軽減。') :
    tunedRescue && intent ?
    !abilityUnavailable(save, hero, 'NRA_HERO_GUARD', intent.targetId) ? '強撃が来る直前に避難者を防護。' : '' :
    interruptible && equippedInterrupt && !interruptUnavailable ?
    abilityName(equippedInterrupt)+'で構えを崩せます。' :
    interruptImmune ? `中断耐性中・${intentLabel ? bellDefenseHint : '防護が有効'}` :
    intentLabel ? `拘束不可（${reasons[interruptUnavailable ?? ''] ?? '未装着'}）・${bellDefenseHint}` : '狙われた味方を防護';
  const response = !intent ? '敵の構えはまだ公開されていません。' : !ready ? '次の主人公手番で対処を選びます。' :
    breakIntent ? (breakIntent.broken ? '大技を止めました。' : `${necromanceBreakGaugeStageLabel(breakStage!)}（ブレイク残り ${breakRemaining}/${breakIntent.breakThreshold}）。`) :
    intentLabel ? countermeasure + (!hasBossBreakUi && interruptible && equippedInterrupt && !interruptUnavailable ? ' ' + bellDefenseHint + '。' : '') :
    hasBossBreakUi ? countermeasure :
    countermeasure + (intent.kind==='HEX' && !intent.weakened ? ' 防護で被害を減らせます。状態異常は受けます。' : ' 防護で被害を減らせます。');
  const basicMainIds = hasHeroInterrupt ? ['NRA_HERO_ATTACK'] : ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND'];
  const jobDemonCards = deckCards.filter(card => jobDemonIds.includes(card.id));
  const otherCards = deckCards.filter(card => !jobDemonIds.includes(card.id));
  const orderedOtherCards = automatic ? basicMainIds.map(id => otherCards.find(card => card.id === id)!).filter(Boolean)
    .concat(otherCards.filter(card => !basicMainIds.includes(card.id))) : otherCards;
  const mainCards = [...jobDemonCards, ...orderedOtherCards];
  const attackCard = deckCards.find(card => card.id === 'NRA_HERO_ATTACK')!;
  const nonAttackSkills = mainCards.filter(card => card.id !== 'NRA_HERO_ATTACK');
  const skillSheetCards = (hasInterrupt && form?.kind === 'ACTIVE') || liveIntent || !nonAttackSkills.length ? mainCards : nonAttackSkills;
  const actionDeckHtml = ActionDeckComponent.render({
    isCommandStop:ready, isDemonAwakened:demon, retreatAvailable:ready && !automatic,
    showNotes: !automatic,
    compact: automatic,
    commandHelp:'監査用：技を実行後、次の行動を一つずつ解決します。',
    cards:ready ? mainCards : automatic ? mainCards.map(card => ({...card, disabled:true, reason:undefined})) : [],
    primaryCta: !ready && !automatic && commands.has('advance') ? {id:'study-advance',label:'監査用：次の行動を解決',commandId:'advance'} : undefined,
    detailHtml: field!=='actions' ? `<section class="nt-panel" data-battle-detail="${esc(field)}">${panels[field]}
      ${ready?'<p class="nc-command-help">選択だけでは未確定です。「行動」で技を押すと、一緒に確定します。</p>':''}</section>` :
      !ready && !automatic ? '<p class="nc-command-help">監査画面では一行動ずつ解決します。</p>' : undefined,
  });
  const companions=battle.participants.filter(a=>a.role==='UNDEAD'||a.role==='RESCUE');
  const allies = battle.participants.filter(actor => actor.role !== 'ENEMY');
  if (field === 'status') highlightedTarget = statusId;
  const optionPanels = ['more','form','media'];
  const visibleTabs = automatic ? tabs.filter(([id]) => {
    if (id === 'actions' || id === 'skills') return false;
    if (id === 'form') return form && form.kind !== 'UNLEARNED';
    if (optionPanels.includes(field)) return optionPanels.includes(id);
    return id !== 'media';
  }) : tabs;
  const preparation = form?.kind === 'PREPARING' && save.progression.jobs?.gate && save.progression.jobs.gate >= 2
    ? `<small data-form-preparation>勇${form.heroActionId ? '済' : '未'}・霊${form.necromancyActionId ? '済' : '未'}</small>` : '';
  const tabsHtml = `<div class="nt-tabs" role="group" aria-label="戦闘の表示">${visibleTabs.map(([id,title])=>`<button type="button" data-battle-panel="${id}" aria-pressed="${field===id}">${title}${id === 'form' ? preparation : ''}</button>`).join('')}</div>`;
  const directions = `<section class="nc-order-summary" aria-label="指示と同時確定" data-order-empty="${!pending && !draft}"${pending?.actorId === hero ? ` data-hero-interrupt="${esc(pending.abilityId)}"` : ''}>
    <p data-confirmed-directive>実行待ちの指示：${esc(pendingLabel)}</p>
    ${draft?'<p data-directive-draft>未確定：'+esc(draft)+'</p>':''}</section>`;
  const companionHtml = companions.length ? `<details class="nc-companion-resources"><summary>死霊・救援の資源と状態（${companions.length}体）</summary>${companions.map(vital).join('')}</details>` : '';
  const skillListHtml = field === 'skills' && !skillTargetStep ? `<div class="nc-skill-sheet-list" data-skill-sheet-list role="group" aria-label="戦闘スキル一覧">${skillSheetCards.map(card => {
    const selected = card.id === skillId && choice.battleSkill === card.id;
    const forecast = skillForecasts.get(card.id);
    const validity = skillValidityNotes.get(card.id);
    const isJobDemon = jobDemonIds.includes(card.id);
    const directExecute = directSkills.has(card.id);
    const spText = card.disabled && card.reason === 'SP不足' ? `SP ${card.spCost ?? 0} · 不足` : `SP ${card.spCost ?? 0}`;
    return `<button type="button" class="nc-skill-sheet-row nc-ink-frame" data-battle-select-skill="${esc(card.id)}"${directExecute ? ` data-command="${esc(card.id)}" data-battle-direct-skill="${esc(card.id)}"` : ''} data-skill-kind="${card.kind}"${isJobDemon ? ' data-demon-job-skill="true"' : ''} aria-pressed="${selected}"${card.disabled ? ' disabled data-skill-unavailable="true"' : ''}>
      ${adoptedSkillIconImg(card.id)}
      <span class="nc-skill-sheet-main"><strong>${isJobDemon ? '<em class="nc-demon-job-pill">専用</em> ' : ''}${esc(card.title)}${card.tierLabel ? ` <em class="nc-skill-tier-pill">${esc(card.tierLabel)}</em>` : ''}</strong><small${forecast ? ' data-omen-option' : ''}>${esc(card.disabled && card.reason && card.reason !== 'SP不足' ? card.reason : (forecast ?? card.shortDescription ?? card.description ?? ''))}</small>${validity ? `<span class="nc-skill-validity-note" data-skill-validity-note="${validity.kind}">${esc(validity.text)}</span>` : ''}</span>
      <b class="nc-skill-sheet-cost">${esc(spText)}</b>
    </button>`;
  }).join('')}</div>` : '';
  const sheetTitle = field === 'skills'
    ? (skillTargetStep ? (['NRA_FUNERAL_ORDER', 'NRA_HAUL_ORDER', 'NRA_NAME_ORDER', 'NRA_ALL_NAMES_ORDER'].includes(skillId ?? '') ? '号令を確認' : '対象を選択') : (hasInterrupt && form?.kind === 'ACTIVE' ? '魔神化スキル' : 'スキル'))
    : field === 'status' ? 'ユニット詳細' : tabs.find(([id]) => id === field)![1];
  const formRemainMeta = form?.kind === 'ACTIVE' ? ` · 残り ${form.remainingOpportunities} 手` : '';
  const sheetMeta = field === 'skills'
    ? (skillTargetStep ? `${skillCost}${formRemainMeta}` : `SP ${heroResource.sp} / ${protagonist.stats.maxSp}${formRemainMeta}`)
    : field === 'status' ? statusRoleLabels[statusActor.role] : '';
  const sheetOpen = automatic && field !== 'actions';
  const sheetHtml = sheetOpen ? `<section class="nc-battle-sheet nc-ink-frame" aria-label="${esc(sheetTitle)}" data-battle-detail="${esc(field)}"${skillTargetStep ? ' data-battle-target-sheet="true"' : ''}>
    <header><div><h2 tabindex="-1">${esc(sheetTitle)}</h2></div>${sheetMeta ? `<p class="nc-battle-skill-cost">${esc(sheetMeta)}</p>` : ''}</header>
    <div class="nc-battle-sheet-body">${field === 'skills' ? (skillTargetStep ? skillPanel : skillListHtml) : panels[field]}
      ${field === 'directive' ? directions : ''}${field === 'status' && cueText.length ? `<p class="nc-status-note">${esc(cueText.join('。'))}</p>` : ''}</div>
    </section>` : '';
  const outcome = battle.phase === 'SETTLED' && battle.outcome ? { VICTORY: '勝利', DEFEAT: '敗北', RETREAT: '撤退' }[battle.outcome] : '';
  const rescue = automatic && ctrl.objective === 'RESCUE';
  const formBadge = !outcome && (form?.kind === 'READY' ? (hasInterrupt && !canFormActivate ? '魔神化可能・次の割込で発動' : '魔神化可能') :
    form?.kind === 'ACTIVE' ? '魔神化中・残り' + form.remainingOpportunities + '手' : '');
  const formWindowTriggerLabel = formWindow?.trigger === 'OMEN_BEFORE_RESOLVE'
    ? '大技直前'
    : formWindow ? `${name(formWindow.upcomingActorId)}直前` : '';
  const decisionHeading = skillTargetStep && !outcome
    ? `<span data-sp-after-preview>${esc(skillAfterSpNote)}</span>`
    : outcome
      ? `<span class="nc-battle-outcome" role="status" data-battle-outcome="${battle.outcome}">${outcome}</span>`
      : paused
        ? '世界時間は停止中'
        : isFormWindow
          ? `<span data-form-window-heading>魔神化 割込</span><small class="nc-form-window-note" data-form-window-trigger="${esc(formWindow!.trigger)}">${esc(formWindowTriggerLabel)} · ${formActivatePreview?.activationSp ?? formTuning.activationSp}SP</small>`
          : ready
            ? (interruptPending ? '魔神化 割込行動' : '主人公の手番')
            : esc(name(battle.activeId ?? '')) + 'の行動';
  const decision = `<section class="nb-decision nc-battle-decision"${ready ? ' data-ready="true"' : ''}${isFormWindow ? ' data-form-window="true"' : ''}>
        <div class="nc-decision-row">
          <h2>${decisionHeading}${automatic && formBadge && !skillTargetStep && !isFormWindow ? `<span class="nc-form-badge" data-form-badge data-form-state="${form?.kind ?? ''}">${formBadge}</span>` : ''}</h2>
          ${automatic && !outcome && !skillTargetStep ? `<span class="nc-decision-sp" data-hero-sp-readout>SP ${heroResource.sp} / ${protagonist.stats.maxSp}</span>` : ''}
        </div>
        ${rescue && !outcome ? '<p class="nc-rescue-objective" data-rescue-objective>避難者を守り、魔物を退ける</p>' : ''}
        ${resumed?'<p class="nb-resume">保存した行動順で再開。</p>':''}${statusText?'<p>'+esc(statusText)+'</p>':''}
        ${paused?'<button type="button" data-command="world-pause">世界時間を再開</button>':''}
      </section>`;
  const showDemonActionBtn = hasInterrupt && form && form.kind !== 'UNLEARNED' && form.kind !== 'ACTIVE';
  const liveActionButtons = isFormWindow && !sheetOpen
    ? `<div class="nc-battle-actions nc-form-window-actions" role="group" aria-label="魔神化割込の選択" data-form-window-controls="true">
        <button type="button" class="nc-battle-btn nc-battle-btn-demon nc-ink-frame" data-command="form-activate" data-demon-ready="${canFormActivate}" data-form-window-activate="true"${!canFormActivate ? ' disabled' : ''}>魔神化</button>
        <button type="button" class="nc-battle-btn nc-battle-btn-soft nc-ink-frame" data-command="form-pass" data-form-window-pass="true"${!canFormPass ? ' disabled' : ''}>そのまま進む</button>
      </div>`
    : field === 'actions'
    ? `<div class="nc-battle-actions" role="group" aria-label="主人公の行動">
        <button type="button" class="nc-battle-btn nc-battle-btn-main nc-ink-frame" data-command="NRA_HERO_ATTACK"${!ready || attackCard.disabled ? ' disabled' : ''}>攻撃</button>
        <button type="button" class="nc-battle-btn ${hasInterrupt && form?.kind === 'ACTIVE' ? 'nc-battle-btn-demon' : 'nc-battle-btn-soft'} nc-ink-frame" data-battle-panel="skills"${hasInterrupt && form?.kind === 'ACTIVE' ? ' data-demon-skills-btn="true"' : ''}${guideBind ? ' data-guide-bind' : ''}${!ready ? ' disabled' : ''}>${hasInterrupt && form?.kind === 'ACTIVE' ? '専用技' : 'スキル'}</button>
        ${showDemonActionBtn ? `<button type="button" class="nc-battle-btn nc-battle-btn-demon nc-ink-frame" data-command="form-activate" data-demon-ready="${canFormActivate}"${!canFormActivate ? ' disabled' : ''}>魔神化</button>` : ''}
      </div>`
    : skillTargetStep
      ? `<div class="nc-battle-actions" role="group" aria-label="スキルの実行">
          <button type="button" class="nc-battle-btn nc-battle-btn-soft nc-ink-frame" data-battle-skill-back>戻る</button>
          ${instantTarget ? '<button type="button" class="nc-battle-btn nc-battle-btn-soft nc-ink-frame" data-battle-close data-battle-panel="actions">閉じる</button>' : `<button type="button" class="nc-battle-btn nc-battle-btn-main nc-ink-frame" data-command="${esc(skillId)}"${skillConfirmDisabled ? ' disabled' : ''}>${adoptedSkillIconImg(skillId)}${esc(skillConfirmLabel)}</button>`}
        </div>`
      : `<div class="nc-battle-actions" role="group" aria-label="閉じる">
          <button type="button" class="nc-battle-btn nc-battle-btn-soft nc-ink-frame" data-battle-close data-battle-panel="actions">${field === 'status' ? '戦闘に戻る' : '閉じる'}</button>
        </div>`;
  const controlsHtml = automatic
    ? `${pending || draft ? directions : ''}${decision}${liveActionButtons}${tabsHtml}`
    : `${tabsHtml}${directions}${allyTarget}${actionDeckHtml}${companionHtml}`;
  const threatTitle = intent ? (intent.kind === 'HEAVY' ? (intentLabel ?? '強撃') : commanderDuel ? '崩しの一撃' : '呪詛') : '';
  const enemyGuardRemaining = activeEnemyGuard ? Math.max(0, activeEnemyGuard.expiresAtCount - battle.count) : 0;
  const enemyGuardPct = activeEnemyGuard ? Math.round(activeEnemyGuard.reductionBps / 100) : 0;
  const enemyGuardBanner = activeEnemyGuard
    ? `<p data-enemy-guard="true" data-enemy-guard-remaining="${enemyGuardRemaining}" data-enemy-guard-expires="${activeEnemyGuard.expiresAtCount}"><strong>敵が防護中（被ダメージ ${enemyGuardPct}% 軽減）</strong></p>`
    : '';
  const bossFrenzyBanner = activeBossFrenzy
    ? `<p data-boss-frenzy="true" data-boss-frenzy-stage="${activeBossFrenzy.stage}"><strong>狂暴化（段階${activeBossFrenzy.stage}/${activeBossFrenzy.maxStage}・直撃+${Math.round(activeBossFrenzy.directAttackPowerBonusBps / 100)}%・溜め短縮-${activeBossFrenzy.windupReductionCounts}）</strong></p>`
    : '';
  let breakGaugeBanner = '';
  if (breakIntent && breakStage) {
    const current = breakIntent.breakGauge ?? 0;
    const threshold = breakIntent.breakThreshold!;
    const remaining = necromanceIntentBreakRemaining(breakIntent)!;
    const pct = breakIntent.broken || threshold <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(remaining * 100 / threshold)));
    const stageLabel = necromanceBreakGaugeStageLabel(breakStage);
    breakGaugeBanner = `<div class="nc-break-gauge" data-break-gauge-stage="${breakStage}" data-break-gauge-current="${current}" data-break-gauge-remaining="${remaining}" data-break-gauge-threshold="${threshold}" data-break-gauge-pct="${pct}">
      <div class="nc-break-gauge-head"><strong>ブレイク ${remaining}/${threshold}</strong><span>${esc(stageLabel)}</span></div>
      <div class="nc-break-gauge-bar" role="progressbar" aria-label="ブレイクゲージ" aria-valuemin="0" aria-valuemax="${threshold}" aria-valuenow="${remaining}"><i style="width:${pct}%"></i></div>
    </div>`;
  }
  const intentIcon = `<svg class="nc-intent-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${intent?.broken || intent?.weakened ? 'M4 6l6 6 6-6m-9 7 3 3 3-3' : intent?.kind === 'HEX' ? 'M10 2l7 8-7 8-7-8zM10 6v5m0 2v1' : 'M5 15L15 5l2-2-1 6-8 8M4 12l5 5m-5 0-2 2'}"/></svg>`;
  const activeOmenWard = intent && !intent.broken
    ? ctrl.effects.find(e => e.boundOmenId && e.boundOmenId === intent.omenId && (e.omenReductionBps ?? 0) > 0)
    : undefined;
  const omenFlagItems: string[] = [];
  if (omenDisrupted) omenFlagItems.push('<span class="nc-omen-flag is-disrupted" data-omen-disrupted="true">妨害済み</span>');
  if (interruptImmune) omenFlagItems.push('<span class="nc-omen-flag is-immune" data-omen-immune="true">耐性中</span>');
  if (frenzyDelayBlocked && intent && !intent.broken) omenFlagItems.push('<span class="nc-omen-flag is-frenzy-no-delay" data-omen-frenzy-no-delay="true">狂暴化で遅延不可</span>');
  if (activeOmenWard) {
    const wardLabel = activeOmenWard.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD'
      ? '冥護結界'
      : `${abilityName(activeOmenWard.sourceAbilityId)}結界`;
    omenFlagItems.push(`<span class="nc-omen-flag is-aegis-bound" data-omen-aegis-bound="true">${esc(wardLabel)} ${Math.round(activeOmenWard.omenReductionBps! / 100)}%軽減 → ${esc(name(activeOmenWard.targetId))}</span>`);
  }
  const omenFlagsMarkup = omenFlagItems.length ? `<div class="nc-omen-flags" data-omen-flags>${omenFlagItems.join('')}</div>` : '';
  const tell = intent ? `<p data-intent data-intent-kind="${intent.kind}" data-intent-weakened="${Boolean(intent.weakened)}" data-intent-broken="${Boolean(intent.broken)}"${interruptImmune ? ' data-interrupt-immune="true"' : ''}${omenDisrupted ? ' data-omen-disrupted="true"' : ''}${frenzyDelayBlocked && !intent.broken ? ' data-omen-frenzy-no-delay="true"' : ''}>
    ${intentIcon}<strong>${esc(intent.broken ? threatTitle + 'を止めた' : intent.weakened ? threatTitle + 'が弱まった' : threatTitle)} → <span data-intent-target="${esc(intent.targetId)}">${esc(name(intent.targetId))}</span></strong>
    ${intent.broken ? '<span class="nc-intent-broken" data-intent-broken="true">ブレイク済</span>' : ''}${omenDisrupted ? '<span class="nc-intent-disrupted" data-omen-disrupted="true">妨害済み</span>' : ''}${interruptImmune ? '<span class="nc-intent-immune" data-interrupt-immune="true">耐性中</span>' : ''}${frenzyDelayBlocked && !intent.broken ? '<span class="nc-intent-frenzy-no-delay" data-omen-frenzy-no-delay="true">狂暴化で遅延不可</span>' : ''}</p>` : '';
  const omenPhase: 'charging' | 'broken' | 'idle' = breakIntent
    ? (breakIntent.broken ? 'broken' : 'charging')
    : intent ? 'charging' : 'idle';
  const omenBannerTitle = breakIntent
    ? (breakIntent.broken
      ? 'ブレイク成功'
      : `大技予兆：${threatTitle} → <span data-intent-target="${esc(intent!.targetId)}">${esc(name(intent!.targetId))}</span>`)
    : intent
      ? `大技予兆：${threatTitle} → <span data-intent-target="${esc(intent.targetId)}">${esc(name(intent.targetId))}</span>`
      : '大技予兆なし';
  const omenBadge = breakIntent
    ? (breakIntent.broken ? '大技を阻止' : `残り ${breakRemaining}`)
    : intent
      ? (interruptImmune ? '中断耐性中' : intent.weakened ? '弱体化' : '予兆中')
      : '待機中';
  const shell = necromanceOpeningShellState(save);
  const pressure = funeralPressureBps(save.rules.rulesetVersion, encounter?.definitionId, enemy.opportunitySeq + (intent ? 1 : 0));
  const enemyRule = battle.phase === 'SETTLED' ? '' : pressure !== undefined
    ? `${pressureLabel(encounter?.definitionId)} · 長引くほど大技が強まる（+${pressure / 100}%）`
    : shell
    ? shell.open ? '殻が開いた。今が攻め時。' : '殻が閉じている。強撃の構えで開く。'
    : hasBossBreakUi && isBellTowerMidbossEncounterId(encounter?.definitionId ?? '')
      ? '鐘を鳴らす前にブレイクを削りきる。'
      : battle.definition.speciesId === 'NRS_WOLF' && ctrl.objective !== 'RESCUE' && (!intent || hasBossBreakUi)
        ? equippedInterrupt ? '手番が速い。楔で遅らせる。' : '手番が速い。行動順を見て短い技で攻める。'
        : '';
  const omenHint = breakIntent
    ? (breakIntent.broken ? '大技を止めた。追撃やSP回復の好機です。' : countermeasure)
    : intent
      ? countermeasure
      : activeEnemyGuard
        ? `敵が防護中（被ダメージ ${enemyGuardPct}% 軽減）。通常攻撃でSPを温存できます。`
        : guardianHint
          ? (hasBossBreakUi ? '街道の記録：番獣の構えは攻撃や拘束でゲージを削りきって止め、間に合わない時は防護で抑えられる。' : '街道の記録：番獣の構えには、防護や妨害を使える。')
          : hasBossBreakUi
            ? '予兆中だけ、攻撃でゲージを削れる。'
            : '敵の構えはまだ公開されていません。';
  const idleBreakBar = !breakIntent && hasBossBreakUi
    ? '<div class="nc-break-gauge-bar is-idle" aria-hidden="true"><i style="width:0%"></i></div>'
    : '';
  const liveOmenGauge = `<section class="nc-battle-threat nc-omen-gauge nc-ink-frame" data-omen-panel data-omen-phase="${omenPhase}"${omenDisrupted ? ' data-omen-disrupted="true"' : ''}${interruptImmune ? ' data-omen-immune="true"' : ''}${frenzyDelayBlocked && intent && !intent.broken ? ' data-omen-frenzy-no-delay="true"' : ''}${activeOmenWard ? ' data-omen-aegis-bound="true"' : ''} aria-label="戦況と対処" aria-live="polite">
    <div class="nc-omen-head">
      <strong class="nc-omen-title"${intent ? ` data-intent data-intent-kind="${intent.kind}" data-intent-weakened="${Boolean(intent.weakened)}" data-intent-broken="${Boolean(intent.broken)}"${interruptImmune ? ' data-interrupt-immune="true"' : ''}` : ''}>${omenBannerTitle}</strong>
      <b class="nc-omen-badge">${esc(omenBadge)}</b>
    </div>
    ${omenFlagsMarkup}
    ${breakGaugeBanner || idleBreakBar}
    <p class="nc-omen-hint"${enemyRule ? ' data-enemy-counter-rule' : ''}${intent ? ' data-intent-response' : ''}>${esc(guideBind ? '楔でゲージを削って止めよう' : enemyRule || omenHint)}</p>
    ${duelProgress}
  </section>`;
  const threatDetails = `
        ${guardianHint ? `<p data-district-guardian-hint>${hasBossBreakUi ? '街道の記録：番獣の構えは攻撃や拘束でゲージを削りきって止め、間に合わない時は防護で抑えられる。' : '街道の記録：番獣の構えには、防護や妨害を使える。'}</p>` : ''}
        ${enemyGuardBanner}
        ${bossFrenzyBanner}
        ${breakGaugeBanner}
        ${tell}
        ${intent && ready ? `<p data-intent-response>${esc(response)}</p>` : activeEnemyGuard && ready ? '<p data-enemy-guard-hint>防護中も削りは通ります。通常攻撃でSPを温存できます。</p>' : ''}${duelProgress}
      `.trim();
  const threat = threatDetails ? `<section class="nc-battle-threat" aria-label="戦況と対処">${threatDetails}</section>` : '';
  const resources = `<section class="nc-battle-resources" aria-label="戦闘中の資源">${vital(protagonist)}${vital(enemy)}</section>`;
  const previewSkillId = ready ? (skillTargetStep ? skillId : choice.battlePreviewSkill) : undefined;
  const hoverAction = !skillTargetStep && previewSkillId ? commands.get(previewSkillId) as NecromanceTacticalAction | undefined : undefined;
  const preview = selectedPreview ?? (hoverAction ? previewNecromanceTacticalAction(save, hoverAction) : undefined);
  const scheduled = preview && !preview.outcome ? preview.order : currentOrder;
  // Keep the omen position relative to scheduled turns. Repeated turns assume standard actions.
  const order = automatic && !intent && !preview ? upcomingTurns(save, scheduled) : scheduled.map(entry => ({ ...entry, repeated: false }));
  const isPreview = preview !== undefined;
  const visibleIntent = preview ? preview.outcome ? null : preview.intent : intent;
  const landing = visibleIntent && !visibleIntent.broken ? order.findIndex(entry => entry.id === enemy.id) : -1;
  const actionForecast = preview ? forecastText(preview) : '';
  const actorById = new Map(alive.map(actor => [actor.id, actor]));
  const orderHtml = order.map((entry, index) => {
    const actor = actorById.get(entry.id)!;
    const isNext = index === 0;
    const label = actor.role === 'ENEMY' ? enemyLabel : actorLabel(actor);
    const releases = index === landing;
    const isDemonProtagonist = actor.role === 'PROTAGONIST' && form?.kind === 'ACTIVE';
    const isDemonInterrupt = Boolean(entry.interrupted);
    const roleTag = isDemonInterrupt ? '割込' : releases ? '大技' : isDemonProtagonist ? '魔神' : isNext && !isPreview ? '現在' : actor.role === 'ENEMY' ? (visibleIntent?.broken ? '中断' : (battle.definition.rank === 'ELITE' || Boolean(battle.storyActor)) ? 'ボス' : '敵') : actor.role === 'UNDEAD' ? '死霊' : actor.role === 'RESCUE' ? '生者' : '勇者';
    return `<li data-next-at="${entry.nextAt}" data-active="${entry.active}" data-leading="${isNext}" data-role="${actor.role}" data-actor-id="${esc(actor.id)}"${isDemonProtagonist ? ' data-demon-active="true"' : ''}${isDemonInterrupt ? ' data-demon-interrupt="true"' : ''}${entry.repeated ? ' data-repeat' : ''}${releases ? ' data-omen-landing' : ''}${!entry.repeated && visibleIntent && !visibleIntent.broken && visibleIntent.targetId === actor.id ? ' data-enemy-target="true"' : ''}${!entry.repeated && pending && pending.actorId === actor.id ? ' data-directive-target="true"' : ''}${entry.previewed ? ' data-preview-actor="true"' : ''} title="${esc(label)}">
      <span class="nc-order-tag">${roleTag}</span>
      <div class="nc-order-portrait">${battleFace(save, actor)}${!entry.repeated && actor.role === 'ENEMY' && visibleIntent ? intentIcon : ''}
        ${!entry.repeated && pending?.actorId === actor.id ? '<svg class="nc-order-reserved" viewBox="0 0 16 16" role="img" aria-label="予約中"><path d="M8 1l6 7-6 7-6-7zM8 4v4l2 2"/></svg>' : ''}
      </div><b>${esc(actorNumber(actor) || label)}</b></li>`;
  }).join('');
  const nextUndead = currentOrder.map(entry => actorById.get(entry.id)).find(actor => actor?.role === 'UNDEAD');
  const nextUndeadDecision = hasNecromanceOpeningPreparation(save.rules.rulesetVersion) && nextUndead && ctrl.skipActorId !== nextUndead.id
    ? predictNecromanceUndeadAction(save, nextUndead.id) : null;
  const undeadReasons: Record<string, string> = {
    TACTIC_AGGRESSIVE: '積極攻撃',
    TACTIC_SP_AVAILABLE: '次の1回分のSPが残る',
    TACTIC_SAVE_SP: 'SP温存',
    TACTIC_INSUFFICIENT_SP: '技のSP不足',
    TACTIC_LIST: '作戦の条件を満たした',
    LEGAL_BASIC_ATTACK: '作戦の条件に合う技がない',
    RESERVATION: '指示を実行',
  };
  const undeadActionName = nextUndeadDecision?.abilityId === 'NRA_UNDEAD_ATTACK' ? '通常攻撃'
    : nextUndeadDecision ? abilityName(nextUndeadDecision.abilityId) : '';
  const undeadForecast = nextUndead && nextUndeadDecision
    ? `<span data-undead-forecast>${esc(actorLabel(nextUndead))}・${esc(undeadActionName)}（${esc(undeadReasons[nextUndeadDecision.reason])}）</span>`
    : '';
  const omenOrder = landing >= 0 && visibleIntent
    ? `<span data-omen-order>大技は${landing === 0 ? '次' : `${landing}手後`}・対象 ${esc(name(visibleIntent.targetId))}</span>`
    : '';
  // While the skill list is open each row already carries its forecast; adding the
  // timeline forecast on hover would grow this section and shift the rows under
  // the pointer, so a tap at 320px lands in the gap between rows.
  const timeline = `<section class="nb-order" aria-label="手番の列"${isPreview && previewSkillId ? ` data-preview-skill="${esc(previewSkillId)}"` : ''}>
    <div class="nb-order-head"><span class="nb-order-label">${isPreview ? '手番の予告' : '行動順'}</span><small class="nb-order-note">${isFormWindow ? `魔神化で割込可能（次: ${esc(name(formWindow!.upcomingActorId))}）` : omenOrder || undeadForecast || '左から順に行動'}</small></div><ol>${orderHtml}</ol>${omenOrder ? undeadForecast : ''}
    ${actionForecast && (!automatic || skillTargetStep) ? `<p class="nc-omen-forecast" data-omen-forecast role="status">${esc(actionForecast)}</p>` : ''}</section>`;
  const scene = openingScene(save);
  const boss = battle.definition.rank === 'ELITE' || Boolean(battle.storyActor);
  const battleBg = resolveBattleBackgroundForSave(save);
  const tellNear = boss && intent && priorLanding <= 1;
  const art = `<div class="nc-battle-art nc-ink-frame" data-scene-theme="${scene}"${battleBg ? ` data-battle-bg="${esc(battleBg.key)}"` : ''}${boss ? ' data-boss-arena' : ''}${tellNear ? ' data-abyss-near' : ''}${rescue ? ' data-rescue-battle' : ''}>${battleGround(boss, battleBg)}
      ${battleArtwork(save,id=>id===enemy.id?enemyLabel:name(id),automatic,automatic ? '' : tell,boss && Boolean(intent))}</div>`;
  const enemyHudHtml = automatic ? battleEnemyHud(save, enemy, enemyLabel, boss) : '';
  const partyHudHtml = automatic ? battlePartyHud(save, allies, actorLabel) : '';
  return {ready,commands,cueText,monarchBattle,controlsHtml,sheetHtml,timelineHtml:timeline,highlightedTarget,targetCandidates,sheetOpen,where,count:battle.count,
    get html() { return `<main class="no-stage nt-stage nc-battle"${automatic ? ` data-live-battle data-battle-sheet-open="${sheetOpen}"` : ''}${monarchBattle?' data-monarch-layout':''} data-motion-enabled="${playback.motion}" data-phase="${battle.phase}" data-revision="${save.revision}" data-form="${form?.kind??''}" data-form-window="${isFormWindow}" data-interrupt-pending="${interruptPending}" data-intent-kind="${intent?.kind??'NONE'}">
      ${automatic ? `${timeline}<div class="nc-battle-field-wrap">${art}</div><div class="nc-battle-sheet-host" data-battle-sheet-host>${sheetHtml}</div>${enemyHudHtml}${partyHudHtml}${liveOmenGauge}<div data-battle-controls>${cueMarkup}<div data-battle-inputs>${controlsHtml}</div></div>` :
        `<header class="nb-location nc-battle-location"><h1 tabindex="-1">${esc(where)}</h1><span data-count="${battle.count}" hidden></span></header>
        ${resources}${timeline}${art}<div class="nc-arena-hud">${decision}${threat}</div>${cueMarkup}${controlsHtml}`}
    </main>`; }};
}
