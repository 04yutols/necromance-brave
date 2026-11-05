import { canonicalJson, sha256 } from '../../floors/CanonicalDigest.js';
import { NecromanceFoundation } from '../../necromance/NecromanceFoundation.js';
import { NecromanceRules, necromanceFail } from '../../necromance/NecromanceRules.js';
import { NecromanceContractError } from '../../necromance/NecromanceTypes.js';
import type { NecromanceDiagnostic } from '../../necromance/NecromanceTypes.js';
import { SeededPRNG } from '../../prng/SeededPRNG.js';
import { SyllableNameGenerator } from '../../naming/SyllableNameGenerator.js';
import { authoringCatalog as C, authoringPresentation as P, authoringBindings as B, authoringProvenance, NECROMANCE_AUTHORING_MANIFEST } from './AuthoringCatalog.js';
import { NECROMANCE_AUTHORING_VERSION, parseNecromanceAuthoringIntent, authoringJson } from './AuthoringInput.js';
import { validateAuthoringIntent } from './AuthoringGovernance.js';
import { projectAuthoringNarrative } from './AuthoringProjection.js';

const checks = ['STRICT_VERSION_AND_JSON', 'CHAPTER_REGION_DEPTH', 'CANONICAL_FOUNDATION_AND_ABILITIES', 'EVENT_OWNER_AND_FIXED_CAUSALITY', 'ACYCLIC_EVENT_AND_FACT_REFERENCES', 'NARRATIVE_KNOWLEDGE_AND_PHASE', 'EXPLICIT_VARIABLE_AND_ABSENT_ACTOR_BINDINGS', 'SHARED_TEXT_GOVERNANCE', 'ISOLATED_FACTION_DEFINITIONS'] as const;
const named = (seed: number, id: string) => SyllableNameGenerator.generateCharacterName(new SeededPRNG(Number.parseInt(sha256(canonicalJson({ domain: 'NB_AUTHORING_FACTION_NAME', seed, id })).slice(0, 8), 16)));
const sorted = <T extends { id: string }>(items: T[]) => items.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function compile(value: unknown) {
  const intent = parseNecromanceAuthoringIntent(value), chapter = validateAuthoringIntent(intent);
  const foundation = NecromanceFoundation.generate(intent.foundation); intent.foundation = foundation.input;
  intent.abilityIds.sort(); intent.externalFacts.sort(); sorted(intent.events); sorted(intent.factions); sorted(intent.terms);
  for (const e of intent.events) { e.requiresEventIds.sort(); e.requiresFacts.sort(); e.grantsFacts.sort(); }
  for (const f of intent.factions) { sorted(f.members); f.knownDepths.sort((a, b) => a - b); }
  for (const t of intent.terms) t.requiresFacts.sort();
  for (const n of intent.narrative) { n.requiresFacts.sort(); n.usesFacts.sort(); n.bindings = Object.fromEntries(Object.entries(n.bindings).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)); }
  const definition = {
    location: { ...intent.location, regionLabel: intent.location.depth === null ? C.hub.regionLabel : chapter.regionLabel, chapterOrder: chapter.order,
      encounterScaling: intent.location.depth === null ? C.hub.encounterScaling : chapter.encounterScaling, encounterComparison: intent.location.depth === null || chapter.id === 'EX' ? null : foundation.scaling.snapshot },
    foundationPurpose: 'ACTOR_CALCULATION_COMPARISON_NOT_ACQUISITION_OR_EX_ENCOUNTER' as const, foundation,
    abilities: intent.abilityIds.map(id => ({ definition: NecromanceRules.ability(id), presentation: structuredClone(P.entries.find(p => p.abilityId === id)!) })),
    events: structuredClone(intent.events), terms: structuredClone(intent.terms), narrative: structuredClone(intent.narrative),
    factions: intent.factions.map(f => ({ ...structuredClone(f), members: f.members.map(m => ({ ...m, name: named(intent.seed, m.id) })), capabilityIds: [...C.factionTemplate.capabilityIds],
      copiesProtagonistIdentity: false as const, personalStoryAccess: false as const, resourceStatus: 'AUTHORING_INITIAL_CONDITIONS_NOT_RUNTIME_DELIVERY' as const })),
  };
  const payload = { kind: 'NECROMANCE_AUTHORING_COMPILED' as const, schemaVersion: '1.0.0' as const, authoringVersion: NECROMANCE_AUTHORING_VERSION,
    usage: 'AUTHORING_ONLY_NOT_SAVE' as const, rulesetVersion: null, gameRuntimeAvailable: false as const,
    intent, definition, provenance: structuredClone(authoringProvenance),
    validation: { scope: 'STATIC_STRUCTURE_REFERENCES_AND_GOVERNANCE' as const, checks: [...checks], freeProseSemanticReview: 'AGENT_OR_HUMAN_SOURCE_REVIEW_REQUIRED' as const } };
  const result = { ...payload, digest: sha256(canonicalJson(payload)) };
  authoringJson(result); return result;
}
function seal(compiled: ReturnType<typeof compile>) {
  const { digest: compiledDigest, ...data } = compiled;
  const payload = { ...data, kind: 'NECROMANCE_AUTHORING_PACKAGE' as const,
    validation: { ...data.validation, compiledDigest, canonicalRegeneration: true as const } };
  const result = { ...payload, digest: sha256(canonicalJson(payload)) }; authoringJson(result); return result;
}
function canonical(value: unknown) {
  authoringJson(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) necromanceFail('INVALID_AUTHORING_ARTIFACT', '$', 'AUTH-02', 'Expected an authoring artifact');
  const v = value as Record<string, unknown>;
  if (v.authoringVersion !== NECROMANCE_AUTHORING_VERSION || v.schemaVersion !== '1.0.0') necromanceFail('UNSUPPORTED_AUTHORING_VERSION', '$.authoringVersion', 'AUTH-02', 'Unsupported authoring artifact version');
  if (!['NECROMANCE_AUTHORING_COMPILED', 'NECROMANCE_AUTHORING_PACKAGE'].includes(v.kind as string)) necromanceFail('INVALID_AUTHORING_ARTIFACT', '$.kind', 'AUTH-02', 'Foundation, legacy saves and unknown kinds are not authoring packages');
  const compiled = compile(v.intent), expected = v.kind === 'NECROMANCE_AUTHORING_COMPILED' ? compiled : seal(compiled);
  if (canonicalJson(value) !== canonicalJson(expected)) necromanceFail('AUTHORING_ARTIFACT_DRIFT', '$', 'GOV-04', 'Artifact, input, validation, provenance or digest differs from canonical regeneration');
  return expected;
}
export class NecromanceAuthoring {
  static compile = compile;
  static validate(value: unknown) {
    try { const expected = canonical(value); return { valid: true as const, authoringVersion: NECROMANCE_AUTHORING_VERSION, artifactDigest: expected.digest, diagnostics: [] as NecromanceDiagnostic[] }; }
    catch (error) {
      if (!(error instanceof NecromanceContractError)) throw error;
      return { valid: false as const, authoringVersion: NECROMANCE_AUTHORING_VERSION, artifactDigest: null, diagnostics: [error.diagnostic] };
    }
  }
  static bake(value: unknown) {
    const expected = canonical(value);
    if (expected.kind !== 'NECROMANCE_AUTHORING_COMPILED') necromanceFail('INVALID_AUTHORING_STAGE', '$.kind', 'AUTH-02', 'Bake requires an unchanged compiled definition');
    return seal(expected);
  }
  static project(value: unknown, view: unknown) {
    const expected = canonical(value);
    if (expected.kind !== 'NECROMANCE_AUTHORING_PACKAGE') necromanceFail('INVALID_AUTHORING_STAGE', '$.kind', 'GOV-03', 'Projection requires a validated baked authoring package');
    return projectAuthoringNarrative(expected, view);
  }
  static resources() { return { manifest: structuredClone(NECROMANCE_AUTHORING_MANIFEST), catalog: structuredClone(C), abilities: structuredClone(P), bindings: structuredClone(B), provenance: structuredClone(authoringProvenance) }; }
}
export type NecromanceAuthoringCompiled = ReturnType<typeof compile>;
export type NecromanceAuthoringPackage = ReturnType<typeof seal>;
