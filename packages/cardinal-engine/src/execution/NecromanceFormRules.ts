import { NecromanceRules as F, necromanceFail, necromanceInteger } from '../necromance/NecromanceRules.js';
import type { NecromanceFormState } from '../necromance/NecromanceTypes.js';
import { demonFormStage1ForVersion } from './regions/editions.js';

export const necromanceFormTuning = { bindingCounts: 48, releasedStrikePowerBps: 12000 } as const;
export const NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO = 'COOPERATION_LEARNED';

export interface ResolvedNecromanceFormTuning {
  readonly opportunities: number;
  readonly recoveryNormalActions: number;
  readonly activationSp: number;
  readonly strikeBreakBonusBps: number;
}

export function necromanceFormTuningForVersion(version?: string): ResolvedNecromanceFormTuning {
  const base = F.snapshot().tuning.form;
  const stage1 = version ? demonFormStage1ForVersion(version) : undefined;
  return {
    opportunities: stage1?.opportunities ?? base.opportunities,
    recoveryNormalActions: stage1?.recoveryNormalActions ?? base.recoveryNormalActions,
    activationSp: base.activationSp,
    strikeBreakBonusBps: stage1?.strikeBreakBonusBps ?? 0,
  };
}

export function validateNecromanceFormStateForVersion(value: NecromanceFormState, version?: string): NecromanceFormState {
  const tuning = necromanceFormTuningForVersion(version);
  const shape: Record<NecromanceFormState['kind'], string[]> = {
    UNLEARNED: ['kind'],
    PREPARING: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'],
    READY: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'],
    ACTIVE: ['kind', 'activationResultId', 'remainingOpportunities'],
    RECOVERING: ['kind', 'remainingNormalActions'],
  };
  if (!value || !Object.hasOwn(shape, value.kind) || Object.keys(value).sort().join(',') !== [...shape[value.kind]].sort().join(',')) {
    necromanceFail('INVALID_FORM', 'form', 'FORM-01', 'Unknown or inconsistent form state');
  }
  const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
  if ((value.kind === 'PREPARING' || value.kind === 'READY') &&
      (!id(value.periodId) ||
       ![value.heroActionId, value.necromancyActionId].every(v => v === null && value.kind === 'PREPARING' || id(v)) ||
       value.heroActionId !== null && value.heroActionId === value.necromancyActionId ||
       value.kind === 'PREPARING' && value.heroActionId !== null && value.necromancyActionId !== null)) {
    necromanceFail('INVALID_FORM', 'form', 'FORM-01', 'Preparation requires different result sources in one period');
  }
  if (value.kind === 'ACTIVE') {
    if (!id(value.activationResultId)) necromanceFail('INVALID_FORM', 'form.activationResultId', 'FORM-02', 'Activation result required');
    necromanceInteger(value.remainingOpportunities, 1, tuning.opportunities, 'form.remainingOpportunities');
  }
  if (value.kind === 'RECOVERING') {
    necromanceInteger(value.remainingNormalActions, 1, tuning.recoveryNormalActions, 'form.remainingNormalActions');
  }
  return structuredClone(value);
}
