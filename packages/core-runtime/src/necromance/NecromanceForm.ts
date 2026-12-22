import { NecromanceRules as F, NecromanceExecutionRules as R, NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO, isNecromanceWorldVersion, hasNecromanceStoryAwakening, necromanceFormTuningForVersion, validateNecromanceFormStateForVersion } from '@necromance/cardinal-engine';
import type { NecromanceSave, Command, Participant } from './NecromanceState.js';
import { fail, member } from './NecromanceValidation.js';
import { stableId, emitNecromanceEvent as emit } from './NecromanceRuntime.js';
export const hasFormRuntime = (s: NecromanceSave) => ['NB-FORM-1.0.0', 'NB-AUDIT-1.0.0', 'NB-OPENING-1.0.0', 'NB-NARRATIVE-1.0.0'].includes(s.rules.rulesetVersion) || isNecromanceWorldVersion(s.rules.rulesetVersion);
export function learnFormForAudit(s: NecromanceSave, c: Command, scenarioId: string) {
  if (!hasFormRuntime(s) || hasNecromanceStoryAwakening(s.rules.rulesetVersion) || s.receipts.initial.purpose !== 'AUDIT') fail('AUDIT_SCOPE_REQUIRED');
  if (scenarioId !== NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO || s.progression.formLearning) fail('INVALID_LEARNING_RESULT');
  const sourceResultId = stableId('audit_cooperation', s.worldId);
  s.progression.formLearning = { sourceResultId, scope: 'AUDIT_NOT_STORY_PROGRESS' };
  emit(s, c, 'AUDIT_FORM_LEARNED', { sourceResultId, scope: 'AUDIT_NOT_STORY_PROGRESS' });
}
export function beginFormBattle(s: NecromanceSave) {
  const ctrl = s.combat!.control!; ctrl.binding = null;
  ctrl.form = { state: { kind: 'UNLEARNED' }, periodSerial: 0, lastDismissedCommandId: null, sources: {} };
  resetFormBattle(s);
}
export function resetFormBattle(s: NecromanceSave) {
  const ctrl = s.combat!.control!, form = ctrl.form!; ctrl.binding = null;
  form.state = s.progression.formLearning ? newPreparation(s) : { kind: 'UNLEARNED' };
  ctrl.effects = ctrl.effects.filter(e => e.scope !== 'FORM_BOUND');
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
  if (mode === 'DISMISS') return form.state.kind !== 'ACTIVE' || F.ability(abilityId).source === 'DEMON_FORM' ? 'INVALID_DISMISSAL' : null;
  if (form.state.kind !== 'READY') return 'FORM_NOT_READY';
  const cost = necromanceFormTuningForVersion(s.rules.rulesetVersion).activationSp + F.ability(abilityId).spCost;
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
    s.combat!.control!.effects = s.combat!.control!.effects.filter(e => e.scope !== 'FORM_BOUND');
  }
  if (mode !== 'NONE') emit(s, c, 'FORM_CHANGED', { before, after: structuredClone(form.state), sourceCommandId: c.commandId });
}
export function registerFormSource(s: NecromanceSave, c: Command, actor: Participant, abilityId: string) {
  const form = s.combat?.control?.form, a = F.ability(abilityId); if (!form || !a.preparationSource) return;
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
