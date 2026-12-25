import { NecromanceRules as F, NecromanceExecutionRules as R, NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO, isNecromanceWorldVersion, hasNecromanceStoryAwakening, hasNecromanceDemonFormInterrupt, necromanceFormInterruptPolicyForVersion, necromanceFormTuningForVersion, validateNecromanceFormStateForVersion, resolveNecromanceAbility, necromanceDemonFormJobSkillsForJob } from '@necromance/cardinal-engine';
import type { DemonFormJobSkillEntry } from '@necromance/cardinal-engine';
import type { NecromanceSave, Command, Participant, FormActivationWindowTrigger } from './NecromanceState.js';
import { fail, member } from './NecromanceValidation.js';
import { stableId, emitNecromanceEvent as emit } from './NecromanceRuntime.js';
export const hasFormRuntime = (s: NecromanceSave) => ['NB-FORM-1.0.0', 'NB-AUDIT-1.0.0', 'NB-OPENING-1.0.0', 'NB-NARRATIVE-1.0.0'].includes(s.rules.rulesetVersion) || isNecromanceWorldVersion(s.rules.rulesetVersion);
export const hasFormInterruptRuntime = (s: NecromanceSave) => hasFormRuntime(s) && hasNecromanceDemonFormInterrupt(s.rules.rulesetVersion);
export function learnFormForAudit(s: NecromanceSave, c: Command, scenarioId: string) {
  if (!hasFormRuntime(s) || hasNecromanceStoryAwakening(s.rules.rulesetVersion) || s.receipts.initial.purpose !== 'AUDIT') fail('AUDIT_SCOPE_REQUIRED');
  if (scenarioId !== NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO || s.progression.formLearning) fail('INVALID_LEARNING_RESULT');
  const sourceResultId = stableId('audit_cooperation', s.worldId);
  s.progression.formLearning = { sourceResultId, scope: 'AUDIT_NOT_STORY_PROGRESS' };
  emit(s, c, 'AUDIT_FORM_LEARNED', { sourceResultId, scope: 'AUDIT_NOT_STORY_PROGRESS' });
}
export function beginFormBattle(s: NecromanceSave) {
  const ctrl = s.combat!.control!; ctrl.binding = null;
  ctrl.form = {
    state: { kind: 'UNLEARNED' }, periodSerial: 0, lastDismissedCommandId: null, sources: {},
    ...(hasFormInterruptRuntime(s) ? {
      interruptWindow: null,
      pendingInterrupt: null,
      consumedPeriodIds: [],
      consumedOmenIds: [],
      consumedFollowUpOmenIds: [],
      omenDelayCounts: {},
    } : {}),
  };
  resetFormBattle(s);
}
export function resetFormBattle(s: NecromanceSave) {
  const ctrl = s.combat!.control!, form = ctrl.form!; ctrl.binding = null;
  form.state = s.progression.formLearning ? newPreparation(s) : { kind: 'UNLEARNED' };
  if (hasFormInterruptRuntime(s)) {
    form.interruptWindow = null;
    form.pendingInterrupt = null;
    form.consumedPeriodIds = [];
    form.consumedOmenIds = [];
    form.consumedFollowUpOmenIds = [];
    form.omenDelayCounts = {};
    if ('aegisOmenCasts' in form) delete form.aegisOmenCasts;
    if ('demonJobFollowUp' in ctrl) ctrl.demonJobFollowUp = null;
  }
  ctrl.effects = ctrl.effects.filter(e => e.scope !== 'FORM_BOUND' && !e.sourceAbilityId.startsWith('NRA_DEMON_JOB_'));
}
function newPreparation(s: NecromanceSave) {
  const form = s.combat!.control!.form!;
  return { kind: 'PREPARING' as const, periodId: stableId('preparation', s.combat!.encounterId, ++form.periodSerial), heroActionId: null, necromancyActionId: null };
}
export function formAllowsDemon(s: NecromanceSave, mode: string) {
  const state = s.combat?.control?.form?.state;
  return state?.kind === 'ACTIVE' && mode !== 'DISMISS' || state?.kind === 'READY' && mode === 'ACTIVATE';
}
export function formActionUnavailable(s: NecromanceSave, mode: 'NONE' | 'ACTIVATE' | 'DISMISS', abilityId: string) {
  if (mode === 'NONE') return null;
  const form = s.combat?.control?.form;
  if (!form) return 'FORM_RUNTIME_REQUIRED';
  R.assertAbilityForVersion(s.rules.rulesetVersion, abilityId);
  if (mode === 'DISMISS') return form.state.kind !== 'ACTIVE' || resolveNecromanceAbility(abilityId, s.rules.rulesetVersion).source === 'DEMON_FORM' ? 'INVALID_DISMISSAL' : null;
  if (hasFormInterruptRuntime(s)) return 'USE_FORM_ACTIVATE';
  if (form.state.kind !== 'READY') return 'FORM_NOT_READY';
  const cost = necromanceFormTuningForVersion(s.rules.rulesetVersion).activationSp + resolveNecromanceAbility(abilityId, s.rules.rulesetVersion).spCost;
  return s.inventory.resourcesByOwner[s.identity.protagonistId].sp < cost ? 'INSUFFICIENT_COMBINED_SP' : null;
}
export function applyFormModifier(s: NecromanceSave, c: Command, mode: string, abilityId: string) {
  member(mode, ['NONE', 'ACTIVATE', 'DISMISS']);
  const reason = formActionUnavailable(s, mode as 'NONE' | 'ACTIVATE' | 'DISMISS', abilityId);
  if (reason) fail(reason);
  const form = s.combat?.control?.form;
  if (!form) return;
  const before = structuredClone(form.state), tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
  if (mode === 'ACTIVATE') {
    const resource = s.inventory.resourcesByOwner[s.identity.protagonistId];
    resource.sp -= tuning.activationSp; s.combat!.control!.metrics.spSpent += tuning.activationSp;
    form.state = { kind: 'ACTIVE', activationResultId: stableId('activation', c.commandId), remainingOpportunities: tuning.opportunities };
  } else if (mode === 'DISMISS') {
    form.state = { kind: 'RECOVERING', remainingNormalActions: tuning.recoveryNormalActions }; form.lastDismissedCommandId = c.commandId;
    s.combat!.control!.effects = s.combat!.control!.effects.filter(e => e.boundOmenId ? true : (e.scope !== 'FORM_BOUND' && !e.sourceAbilityId.startsWith('NRA_DEMON_JOB_')));
    if ('demonJobFollowUp' in s.combat!.control!) s.combat!.control!.demonJobFollowUp = null;
  }
  if (mode !== 'NONE') emit(s, c, 'FORM_CHANGED', { before, after: structuredClone(form.state), sourceCommandId: c.commandId });
}
export function registerFormSource(s: NecromanceSave, c: Command, actor: Participant, abilityId: string) {
  const form = s.combat?.control?.form, a = resolveNecromanceAbility(abilityId, s.rules.rulesetVersion); if (!form || !a.preparationSource) return;
  form.sources[c.commandId] = { source: a.preparationSource, actorId: actor.id, opportunitySeq: actor.opportunitySeq,
    periodId: form.state.kind === 'PREPARING' ? form.state.periodId : null };
}
export function acceptFormContribution(s: NecromanceSave, c: Command, sourceActionId: string) {
  const form = s.combat?.control?.form; if (!form || form.state.kind !== 'PREPARING') return;
  const source = form.sources[sourceActionId], state = form.state;
  if (!source || source.periodId !== state.periodId || state.heroActionId === sourceActionId || state.necromancyActionId === sourceActionId) return;
  if (source.source === 'HERO' && state.heroActionId || source.source === 'NECROMANCY' && state.necromancyActionId) return;
  if (source.source === 'HERO' && !state.heroActionId) state.heroActionId = sourceActionId;
  if (source.source === 'NECROMANCY' && !state.necromancyActionId) state.necromancyActionId = sourceActionId;
  emit(s, c, 'FORM_CONTRIBUTION', { sourceActionId, source: source.source, periodId: state.periodId, actorId: source.actorId, opportunitySeq: source.opportunitySeq });
  if (state.heroActionId && state.necromancyActionId) form.state = { ...state, kind: 'READY', heroActionId: state.heroActionId, necromancyActionId: state.necromancyActionId };
}
export function finishFormOpportunity(s: NecromanceSave, c: Command, actor: Participant, skipped: boolean) {
  const form = s.combat?.control?.form; if (!form || actor.role !== 'PROTAGONIST') return;
  const before = structuredClone(form.state);
  if (form.state.kind === 'ACTIVE') {
    if (--form.state.remainingOpportunities === 0) {
      form.state = { kind: 'RECOVERING', remainingNormalActions: necromanceFormTuningForVersion(s.rules.rulesetVersion).recoveryNormalActions };
      s.combat!.control!.effects = s.combat!.control!.effects.filter(e => e.scope !== 'FORM_BOUND');
    }
  } else if (form.state.kind === 'RECOVERING' && !skipped && form.lastDismissedCommandId !== c.commandId) {
    if (--form.state.remainingNormalActions === 0) form.state = newPreparation(s);
  }
  validateNecromanceFormStateForVersion(form.state, s.rules.rulesetVersion);
  if (JSON.stringify(before) !== JSON.stringify(form.state)) emit(s, c, 'FORM_CHANGED', { before, after: structuredClone(form.state), sourceCommandId: c.commandId });
}

export interface ActiveFormActivationWindow {
  readonly windowId: string;
  readonly trigger: FormActivationWindowTrigger;
  readonly periodId: string;
  readonly omenId: string | null;
  readonly upcomingActorId: string;
  readonly upcomingAt: number;
  readonly isInterrupt: boolean;
}

export function isProtagonistIncapacitated(s: NecromanceSave): boolean {
  const b = s.combat, ctrl = b?.control;
  if (!b || !ctrl) return true;
  const heroId = s.identity.protagonistId;
  if ((s.inventory.resourcesByOwner[heroId]?.hp ?? 0) <= 0) return true;
  if (ctrl.skipActorId === heroId) return true;
  return ctrl.statuses.some(e => e.kind === 'STUN' && e.targetId === heroId && e.remainingOpportunities > 0);
}

function hasLegalHeroActionAfterActivation(s: NecromanceSave): boolean {
  const b = s.combat;
  if (!b || b.phase === 'SETTLED') return false;
  const heroId = s.identity.protagonistId;
  if ((s.inventory.resourcesByOwner[heroId]?.hp ?? 0) <= 0) return false;
  return b.participants.some(p => p.role === 'ENEMY' && (s.inventory.resourcesByOwner[p.id]?.hp ?? 0) > 0);
}

export function activeFormActivationWindow(s: NecromanceSave): ActiveFormActivationWindow | null {
  if (!hasFormInterruptRuntime(s)) return null;
  const b = s.combat, ctrl = b?.control, form = ctrl?.form;
  if (!b || !ctrl || !form || b.phase === 'SETTLED' || b.outcome !== null) return null;
  if (b.phase === 'FORM_WINDOW' && form.interruptWindow) {
    return { ...form.interruptWindow, isInterrupt: true };
  }
  const heroId = s.identity.protagonistId;
  if (b.phase === 'WAITING_INPUT' && b.activeId === heroId && form.state.kind === 'READY' && !isProtagonistIncapacitated(s)) {
    const hero = b.participants.find(p => p.id === heroId);
    if (!hero) return null;
    return {
      windowId: stableId('form_window', b.encounterId, form.state.periodId, 'HERO_TURN', hero.opportunitySeq),
      trigger: 'HERO_TURN',
      periodId: form.state.periodId,
      omenId: null,
      upcomingActorId: heroId,
      upcomingAt: b.count,
      isInterrupt: false,
    };
  }
  return null;
}

export function formActivateUnavailable(s: NecromanceSave, windowId?: string): string | null {
  if (!hasFormInterruptRuntime(s)) return 'CAPABILITY_UNAVAILABLE';
  const b = s.combat, ctrl = b?.control, form = ctrl?.form;
  if (!b || !ctrl || !form || b.phase === 'SETTLED' || b.outcome !== null) return 'COMBAT_NOT_ACTIVE';
  if (s.world?.manualPause) return 'WORLD_MANUALLY_PAUSED';
  if (s.presentation?.narrative?.cursor) return 'WORLD_READING_PAUSED';
  if (isProtagonistIncapacitated(s)) return 'HERO_INCAPACITATED';
  if (form.state.kind !== 'READY') return 'FORM_NOT_READY';
  const win = activeFormActivationWindow(s);
  if (!win) return 'FORM_WINDOW_UNAVAILABLE';
  if (windowId !== undefined && windowId !== win.windowId) return 'INVALID_FORM_WINDOW';
  const tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
  const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
  if (!heroRes || heroRes.sp < tuning.activationSp) return 'INSUFFICIENT_ACTIVATION_SP';
  if (!hasLegalHeroActionAfterActivation(s)) return 'NO_LEGAL_ACTION_AFTER_ACTIVATION';
  return null;
}

export function formPassUnavailable(s: NecromanceSave, windowId?: string): string | null {
  if (!hasFormInterruptRuntime(s)) return 'CAPABILITY_UNAVAILABLE';
  const b = s.combat, ctrl = b?.control, form = ctrl?.form;
  if (!b || !ctrl || !form || b.phase === 'SETTLED' || b.outcome !== null) return 'COMBAT_NOT_ACTIVE';
  if (s.world?.manualPause) return 'WORLD_MANUALLY_PAUSED';
  if (s.presentation?.narrative?.cursor) return 'WORLD_READING_PAUSED';
  if (b.phase !== 'FORM_WINDOW' || !form.interruptWindow) return 'FORM_WINDOW_UNAVAILABLE';
  if (windowId !== undefined && windowId !== form.interruptWindow.windowId) return 'INVALID_FORM_WINDOW';
  return null;
}

export function canActivateForm(s: NecromanceSave, windowId?: string): boolean {
  return formActivateUnavailable(s, windowId) === null;
}

export function isFormInterruptSkillPending(s: NecromanceSave): boolean {
  return Boolean(s.combat && s.combat.phase === 'WAITING_INPUT' && s.combat.control?.form?.pendingInterrupt);
}

export function maybeOpenFormInterruptWindow(s: NecromanceSave, c: Command, next: Participant): boolean {
  if (!hasFormInterruptRuntime(s)) return false;
  const policy = necromanceFormInterruptPolicyForVersion(s.rules.rulesetVersion);
  if (!policy.enabled) return false;
  const b = s.combat!, ctrl = b.control!, form = ctrl.form;
  if (!form || form.state.kind !== 'READY') return false;
  if (next.role === 'PROTAGONIST' || next.role === 'RESCUE') return false;
  if (isProtagonistIncapacitated(s)) return false;
  const tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
  const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
  if (!heroRes || heroRes.sp < tuning.activationSp) return false;
  if (!hasLegalHeroActionAfterActivation(s)) return false;

  const periodId = form.state.periodId;
  const consumedPeriods = form.consumedPeriodIds ?? [];
  const consumedOmens = form.consumedOmenIds ?? [];

  const intent = ctrl.enemyIntent;
  const omenId = next.role === 'ENEMY' && intent && !intent.broken ? (intent.omenId ?? null) : null;
  const canOmenTrigger = Boolean(
    omenId &&
    policy.windowTriggers.includes('OMEN_BEFORE_RESOLVE') &&
    !consumedOmens.includes(omenId),
  );
  const canReadyTrigger = Boolean(
    policy.windowTriggers.includes('READY_BEFORE_AUTO') &&
    !consumedPeriods.includes(periodId),
  );

  if (!canOmenTrigger && !canReadyTrigger) return false;

  const trigger: 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE' = canOmenTrigger ? 'OMEN_BEFORE_RESOLVE' : 'READY_BEFORE_AUTO';
  const windowOmenId = trigger === 'OMEN_BEFORE_RESOLVE' ? omenId : null;
  const windowId = stableId('form_window', b.encounterId, periodId, trigger, windowOmenId ?? next.id, next.nextAt, b.actionCount);
  form.interruptWindow = {
    windowId,
    trigger,
    periodId,
    omenId: windowOmenId,
    upcomingActorId: next.id,
    upcomingAt: next.nextAt,
  };
  b.activeId = next.id;
  b.phase = 'FORM_WINDOW';
  emit(s, c, 'FORM_WINDOW_OPENED', { ...form.interruptWindow });
  return true;
}

export function applyFormActivate(s: NecromanceSave, c: Command, windowId: string) {
  const reason = formActivateUnavailable(s, windowId);
  if (reason) fail(reason);
  const b = s.combat!, ctrl = b.control!, form = ctrl.form!;
  const win = activeFormActivationWindow(s)!;
  const before = structuredClone(form.state);
  const tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
  const heroId = s.identity.protagonistId;
  const hero = b.participants.find(p => p.id === heroId)!;
  const resource = s.inventory.resourcesByOwner[heroId];

  resource.sp -= tuning.activationSp;
  ctrl.metrics.spSpent += tuning.activationSp;
  form.state = {
    kind: 'ACTIVE',
    activationResultId: stableId('activation', c.commandId),
    remainingOpportunities: tuning.opportunities,
  };

  const consumedPeriods = (form.consumedPeriodIds ??= []);
  if (!consumedPeriods.includes(win.periodId)) consumedPeriods.push(win.periodId);
  if (win.omenId) {
    const consumedOmens = (form.consumedOmenIds ??= []);
    if (!consumedOmens.includes(win.omenId)) consumedOmens.push(win.omenId);
  }
  form.interruptWindow = null;

  if (win.isInterrupt) {
    // Provisional P0 turn order (BORROW_NEXT_HERO_TURN):
    // Borrow the protagonist's next scheduled turn without adding a duplicate opportunity.
    hero.opportunitySeq++;
    ctrl.effects = ctrl.effects.filter(e => e.ownerId !== hero.id || e.expiresAtOpportunity > hero.opportunitySeq);
    if (ctrl.demonJobFollowUp && ctrl.demonJobFollowUp.ownerId === hero.id && ctrl.demonJobFollowUp.expiresAtOpportunity <= hero.opportunitySeq) {
      ctrl.demonJobFollowUp = null;
    }
    ctrl.metrics.heroOpportunities++;
    form.pendingInterrupt = {
      windowId: win.windowId,
      trigger: win.trigger as 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE',
      interruptedActorId: win.upcomingActorId,
      originalHeroNextAt: hero.nextAt,
    };
    b.activeId = hero.id;
    b.phase = 'WAITING_INPUT';
  }

  validateNecromanceFormStateForVersion(form.state, s.rules.rulesetVersion);
  emit(s, c, 'FORM_CHANGED', {
    before,
    after: structuredClone(form.state),
    sourceCommandId: c.commandId,
    interrupted: win.isInterrupt,
    windowId: win.windowId,
    trigger: win.trigger,
  });
}

export function applyFormPass(s: NecromanceSave, c: Command, windowId: string) {
  const reason = formPassUnavailable(s, windowId);
  if (reason) fail(reason);
  const form = s.combat!.control!.form!;
  const win = form.interruptWindow!;
  const consumedPeriods = (form.consumedPeriodIds ??= []);
  if (!consumedPeriods.includes(win.periodId)) consumedPeriods.push(win.periodId);
  if (win.omenId) {
    const consumedOmens = (form.consumedOmenIds ??= []);
    if (!consumedOmens.includes(win.omenId)) consumedOmens.push(win.omenId);
  }
  form.interruptWindow = null;
  emit(s, c, 'FORM_WINDOW_PASSED', {
    windowId: win.windowId,
    trigger: win.trigger,
    periodId: win.periodId,
    omenId: win.omenId,
    upcomingActorId: win.upcomingActorId,
  });
}

export const COMMON_DEMON_FORM_ABILITIES = ['NRA_DEMON_STRIKE', 'NRA_DEMON_GUARD', 'NRA_DEMON_SUPPORT'] as const;

export function currentJobDemonFormSkills(s: NecromanceSave): readonly DemonFormJobSkillEntry[] {
  if (!hasFormInterruptRuntime(s) || !s.progression.formLearning || !s.progression.jobs) return [];
  return necromanceDemonFormJobSkillsForJob(s.rules.rulesetVersion, s.progression.jobs.current);
}

export function allowedDemonFormAbilitiesForSave(s: NecromanceSave): string[] {
  if (!hasFormRuntime(s) || !s.progression.formLearning) return [];
  const jobIds = currentJobDemonFormSkills(s).map(skill => skill.abilityId);
  return [...jobIds, ...COMMON_DEMON_FORM_ABILITIES];
}

export function currentActiveDemonFormAbilities(s: NecromanceSave): string[] {
  return s.combat?.control?.form?.state.kind === 'ACTIVE' ? allowedDemonFormAbilitiesForSave(s) : [];
}
