import catalog from '../../generated/necromance/authoring/catalog.json' with { type: 'json' };
import presentation from '../../generated/necromance/authoring/abilities.json' with { type: 'json' };
import bindings from '../../generated/necromance/authoring/bindings.json' with { type: 'json' };
import manifest from '../../generated/necromance/authoring/manifest.json' with { type: 'json' };
import provenance from '../../generated/necromance/authoring/provenance.json' with { type: 'json' };
import { containsEmoji, forbiddenMatches, TEXT_VARIABLES } from '../../text/NarrativeGovernance.js';
import { NecromanceRules, necromanceFail } from '../../necromance/NecromanceRules.js';

export const NECROMANCE_AUTHORING_MANIFEST = manifest;
export const authoringCatalog = catalog;
export const authoringPresentation = presentation;
export const authoringBindings = bindings;
export const authoringProvenance = provenance;
export function authoringText(value: string, facts: readonly string[], path: string): void {
  if (containsEmoji(value) || forbiddenMatches(value).length) necromanceFail('AUTHORING_GOVERNANCE', path, 'GOV-01', 'Text violates shared naming or emoji rules');
  if (/天空の巨塔|三段交代が必須|勇者(?:本人|の魂)?を(?:召喚|服従|売却|素材)|(?:若い騎士|先代団長|副団長).{0,12}(?:復活させ|蘇生させ|通常獲得)/u.test(value)) necromanceFail('AUTHORING_LORE_CONTRADICTION', path, 'HERO-02', 'Legacy lore, commanded hero soul or reversal of a protected personal fate');
  for (const fact of catalog.facts) if (fact.protectedPhrases.some(p => value.includes(p)) && !facts.includes(fact.id)) necromanceFail('UNDECLARED_STORY_FACT', path, 'EVENT-03', 'Protected story wording requires its declared knowledge gate');
}
export function authoringFact(id: string) {
  const fact = catalog.facts.find(f => f.id === id);
  if (!fact) necromanceFail('UNKNOWN_FACT', '$.facts', 'EVENT-03', 'Unknown authored fact'); return fact;
}
export function validateAuthoringCatalog() {
  const rules = NecromanceRules.snapshot(true, true, true);
  const entries = [...presentation.entries, ...presentation.heroSkillsLv10To13, ...presentation.heroSkillsLv17To20, ...presentation.funeralSkills];
  if (entries.length !== rules.abilities.length || new Set(entries.map(p => p.abilityId)).size !== rules.abilities.length) necromanceFail('AUTHORING_CATALOG_DRIFT', '$.abilities', 'SKILL-03', 'Every foundation ability needs exactly one presentation definition');
  for (const p of entries) {
    if (NecromanceRules.ability(p.abilityId).source !== p.source) necromanceFail('AUTHORING_CATALOG_DRIFT', '$.abilities', 'SKILL-03', 'Presentation source differs from canonical Rules');
    authoringText(p.name, [], '$.abilities.name'); authoringText(p.description, [], '$.abilities.description');
  }
  const variables = [...Object.keys(bindings.automatic), ...bindings.undeadNameVariables, ...Object.keys(bindings.termVariables), ...bindings.unavailableVariables];
  if (variables.length !== TEXT_VARIABLES.length || new Set(variables).size !== variables.length || variables.some(v => !(TEXT_VARIABLES as readonly string[]).includes(v))) necromanceFail('AUTHORING_CATALOG_DRIFT', '$.bindings', 'GOV-03', 'All sixteen variable names must have an explicit binding policy');
}
