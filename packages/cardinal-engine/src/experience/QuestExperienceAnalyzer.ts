import { CardinalWorldRules as Rules, EXPERIENCE_AXES, EXPERIENCE_PREFERENCES, type ExperienceAxis, type WorldMode } from '../world/CardinalWorldRules.js';
import { CardinalPartyQuestGenerator as Quests, type PartyQuestDefinition } from '../quests/CardinalPartyQuestGenerator.js';
import type { FloorEcosystemBundle } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';

export interface QuestExperienceEvidence {
  reachability?: { status: 'PASS' | 'FAIL' | 'UNKNOWN'; evidenceRef: string };
  combat?: { trials: number; wins: number; baselineWins: number; bestWins: number; evidenceRef: string };
  choices?: { outcomes: string[]; evidenceRef: string }[];
  discovery?: { newFacts: string[]; reachableFacts: string[]; answeredQuestions: string[]; resolvableQuestions: string[]; deliveredResponses: string[]; expectedResponses: string[]; evidenceRef: string };
  growth?: { needs: { resource: keyof PartyQuestDefinition['reward']; required: number; owned: number; priority: number }[]; evidenceRef: string };
  pacing?: { routineStreak: number; extraReturns: number; evidenceRef: string };
}
export interface QuestExperienceInput {
  floor: number; seed: number; mode?: WorldMode; ecosystem?: FloorEcosystemBundle;
  history?: PartyQuestDefinition[];
  evidence?: Record<string, QuestExperienceEvidence>;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
function nonnegative(value: number): void { if (!Number.isFinite(value) || value < 0) throw new Error('Invalid experience observation'); }
function reference(value: string): void { if (typeof value !== 'string' || !value.trim() || value.length > 1024) throw new Error('Missing experience evidence reference'); }
function ratio(numerator: string[], denominator: string[]): number | null {
  if (!Array.isArray(numerator) || !Array.isArray(denominator) || numerator.length > 10000 || denominator.length > 10000) throw new Error('Experience fact budget exceeded');
  if ([...numerator, ...denominator].some(v => typeof v !== 'string' || !v || v.length > 512)) throw new Error('Invalid experience fact');
  const all = new Set(denominator), found = new Set(numerator);
  if ([...found].some(id => !all.has(id))) throw new Error('Experience facts are outside the reachable set');
  return all.size ? found.size / all.size : null;
}
function fingerprint(q: PartyQuestDefinition): string[] {
  return q.objectives.map(o => {
    const c = o.condition;
    if (c.kind === 'COUNTER') return `COUNTER/${c.key.startsWith('QUEST_KILL_') ? `SPECIES/${o.targetRole ?? 'UNKNOWN'}` : c.key}`;
    return c.kind === 'EXPLORE' ? `EXPLORE/${c.spot}` : c.kind;
  }).concat(q.prerequisiteId ? 'HAS_PREREQUISITE' : 'CHAIN_START');
}
function similarity(a: string[], b: string[]): number {
  const counts = (values: string[]) => values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>());
  const x = counts(a), y = counts(b); let intersection = 0, union = 0;
  for (const key of new Set([...x.keys(), ...y.keys()])) { intersection += Math.min(x.get(key) ?? 0, y.get(key) ?? 0); union += Math.max(x.get(key) ?? 0, y.get(key) ?? 0); }
  return union ? intersection / union : 1;
}

export class QuestExperienceAnalyzer {
  public static analyze(input: QuestExperienceInput) {
    const definitions = Quests.generate(input.floor, input.seed, input.mode, input.ecosystem);
    const history = input.history ?? [];
    if (history.length > 1000) throw new Error('Experience history exceeds budget');
    history.forEach(q => Quests.assertDefinition(q));
    const ids = new Set(definitions.map(q => q.id));
    if (Object.keys(input.evidence ?? {}).some(id => !ids.has(id))) throw new Error('Experience evidence targets an unknown quest');
    const quests = definitions.map(q => this.quest(q, history, input.evidence?.[q.id]));
    const requirements: Record<string, number> = {};
    for (const q of definitions.filter(q => q.requiredForDeparture)) for (const o of q.objectives) if (o.condition.kind === 'COUNTER') requirements[o.condition.key] = Math.max(requirements[o.condition.key] ?? 0, o.condition.required);
    const reachableIds = new Set(quests.filter(q => q.validity === 'PASS').map(q => q.questId));
    const observations = Object.entries(input.evidence ?? {}).filter(([id]) => reachableIds.has(id)).map(([, observation]) => observation);
    const gate = (profile: string, known: boolean, count: number) => ({ profile, status: !known ? 'INCOMPLETE' : count >= Rules.experience.minimumEvidencePerExperience ? 'PASS' : 'FAIL', opportunityCount: known ? count : null });
    const experienceCoverage = [
      gate('TACTICS', observations.some(o => !!o.combat), observations.filter(o => o.combat && o.combat.bestWins > o.combat.baselineWins).length),
      gate('EXPLORATION', observations.some(o => !!o.choices && !!o.discovery), observations.filter(o => o.choices?.some(c => new Set(c.outcomes).size > 1) && o.discovery?.reachableFacts.length).length),
      gate('GROWTH', observations.some(o => !!o.growth), quests.filter(q => q.validity === 'PASS' && q.axes.rewardFit !== null && q.axes.rewardFit > 0).length),
      gate('STORY', observations.some(o => !!o.discovery), observations.filter(o => o.discovery && o.discovery.reachableFacts.length > 0 && o.discovery.resolvableQuestions.length > 0 && o.discovery.expectedResponses.length > 0).length),
    ];
    return { schemaVersion: '1.0.0', evaluatorVersion: Rules.experience.version, rulesDigest: Rules.digest, inputHash: sha256(canonicalJson(input)), evidenceSource: 'CALLER_SUPPLIED_REFERENCED_OBSERVATIONS', modelStatus: 'DESIGN_HEURISTIC_UNCALIBRATED', floor: input.floor, staticCounterRequirements: { scope: 'MANDATORY_QUESTS_AT_ZERO_PROGRESS', counterMaximums: requirements, combinedBattleCount: null }, experienceCoverage, quests };
  }

  private static quest(q: PartyQuestDefinition, history: PartyQuestDefinition[], evidence?: QuestExperienceEvidence) {
    const x: Record<ExperienceAxis, number | null> = { mastery: null, agency: null, discovery: null, novelty: null, rewardFit: null, pacing: null };
    const refs: string[] = [], use = (ref: string) => { reference(ref); refs.push(ref); };
    const r = Rules.experience;
    const recent = history.slice(-r.noveltyWindow);
    if (recent.length) x.novelty = 1 - Math.max(...recent.map(h => similarity(fingerprint(q), fingerprint(h))));
    if (evidence?.reachability) {
      if (!['PASS', 'FAIL', 'UNKNOWN'].includes(evidence.reachability.status)) throw new Error('Invalid reachability evidence');
      use(evidence.reachability.evidenceRef);
    }
    if (evidence?.combat) {
      const c = evidence.combat; use(c.evidenceRef);
      if (!Number.isSafeInteger(c.trials) || c.trials < 1 || c.trials > 1000000 || [c.wins, c.baselineWins, c.bestWins].some(v => !Number.isSafeInteger(v) || v < 0 || v > c.trials)) throw new Error('Invalid combat experience sample');
      const p = c.wins / c.trials, [a, b, d, e] = r.challengeTrapezoidBps.map(v => v / 10000);
      const fit = p <= a || p >= e ? 0 : p < b ? (p - a) / (b - a) : p <= d ? 1 : (e - p) / (e - d);
      x.mastery = (fit + clamp((c.bestWins - c.baselineWins) / c.trials / (r.strategyEffectFullScaleBps / 10000))) / 2;
    }
    if (evidence?.choices) {
      const choices = evidence.choices;
      if (choices.length > 10000) throw new Error('Choice evidence exceeds budget');
      x.agency = choices.length ? choices.reduce((sum, choice) => {
        use(choice.evidenceRef);
        if (!Array.isArray(choice.outcomes) || !choice.outcomes.length || choice.outcomes.length > 256 || choice.outcomes.some(o => typeof o !== 'string' || !o || o.length > 1024)) throw new Error('Invalid outcome fingerprint');
        return sum + clamp((new Set(choice.outcomes).size - 1) / 3);
      }, 0) / choices.length : 0;
    }
    if (evidence?.discovery) {
      const d = evidence.discovery; use(d.evidenceRef);
      const values = [ratio(d.newFacts, d.reachableFacts), ratio(d.answeredQuestions, d.resolvableQuestions), ratio(d.deliveredResponses, d.expectedResponses)];
      if (values.every(v => v !== null)) x.discovery = (values as number[]).reduce((a, b) => a + b, 0) / 3;
    }
    if (evidence?.growth) {
      const g = evidence.growth; use(g.evidenceRef);
      if (g.needs.length > 16 || new Set(g.needs.map(n => n.resource)).size !== g.needs.length) throw new Error('Invalid growth goal');
      let sum = 0, weights = 0;
      for (const n of g.needs) {
        if (!Object.hasOwn(q.reward, n.resource)) throw new Error('Unknown growth resource');
        [n.required, n.owned, n.priority].forEach(nonnegative);
        if (!Number.isSafeInteger(n.required) || !Number.isSafeInteger(n.owned) || n.priority > 10000) throw new Error('Invalid growth goal bounds');
        const deficit = n.required - n.owned;
        if (deficit > 0 && n.priority > 0) { sum += n.priority * Math.min(q.reward[n.resource], deficit) / deficit; weights += n.priority; }
      }
      if (weights) x.rewardFit = sum / weights;
    }
    if (evidence?.pacing) {
      const p = evidence.pacing; use(p.evidenceRef);
      if (![p.routineStreak, p.extraReturns].every(v => Number.isSafeInteger(v) && v >= 0)) throw new Error('Invalid pacing evidence');
      x.pacing = 1 - 0.6 * clamp((p.routineStreak - r.pacingRoutineGrace) / r.pacingRoutineSpan) - 0.4 * clamp(p.extraReturns / r.pacingExtraReturnsSpan);
    }
    const validity = evidence?.reachability?.status ?? 'UNKNOWN';
    const scores = EXPERIENCE_PREFERENCES.map(preference => {
      const weights = r.profileWeightsBps[preference]; let lower = 0, missing = 0;
      for (const axis of EXPERIENCE_AXES) { const value = x[axis]; if (value === null) missing += weights[axis]; else lower += weights[axis] * value / 100; }
      const status = validity !== 'PASS' ? 'BLOCKED' as const : missing ? 'PARTIAL' as const : 'SCORED' as const;
      return { preference, status, score: status === 'SCORED' ? lower : null, bounds: status === 'BLOCKED' ? null : [lower, lower + missing / 100], coverageBps: 10000 - missing };
    });
    const diagnostics = EXPERIENCE_AXES.flatMap(axis => x[axis] === null ? [{ code: 'EVIDENCE_MISSING', axis }] : x[axis] * 10000 < r.axisFloorBps ? [{ code: 'WEAK_EXPERIENCE_AXIS', axis }] : []);
    if (validity === 'UNKNOWN') diagnostics.push({ code: 'REACHABILITY_UNPROVEN', axis: 'pacing' });
    return { questId: q.id, definitionDigest: q.definitionDigest, validity, axes: x, evidenceRefs: [...new Set(refs)].sort(), modeledSatisfaction: scores, prediction: { status: 'UNTRAINED', independentPlayers: 0 }, diagnostics };
  }
}
