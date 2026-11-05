import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

// Checks design artifacts, never executes growth or gameplay rules.
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const base = 'docs/design/necromance-reframe/';
const evidence = `${base}evidence/nb0-party3-2026-11-05/`;
const read = path => readFileSync(resolve(root, path), 'utf8');
const hash = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const checks = [];
const check = (name, passed, detail) => checks.push({ check: name, passed: Boolean(passed), detail });
const contract = JSON.parse(read(`${evidence}design-contract.json`));
const plan = JSON.parse(read(`${base}agent-tasks.json`));
const design = read(`${base}growth-skill-design.md`);
const manifest = JSON.parse(read(`${base}sources/manifest.json`));
for (const item of manifest.files) check(`source:${item.savedAs}`, hash(`${base}sources/${item.savedAs}`) === item.sha256, item.sha256);
const protectedPaths = [
  `${base}sources/`, `${base}evidence/nb0-01-02-2026-11-04/`, `${base}evidence/nb0-03-2026-11-05/`,
  `${base}abyss-chapter-design.md`, `${base}undead-operation-design.md`, `${base}combat-command-order-design.md`,
  `${base}HANDOFF.md`, `${base}HANDOFF-2026-11-05.md`, `${base}agent-plan-validation.json`, `${base}validate-agent-plan.mjs`,
  'docs/design/quality-audit-2026-11-04/', 'packages/', 'docs/specs/',
];
const protectedChanges = git('diff', 'HEAD', '--name-only', '--', ...protectedPaths);
check('prior-design-evidence-and-game-preserved', !protectedChanges, protectedChanges || 'unchanged against base HEAD');
const preserved = JSON.parse(read(`${evidence}preserved-inputs.json`));
check('historical-evidence-hashes', Object.entries(preserved).every(([path, expected]) => hash(path) === expected), `${Object.keys(preserved).length} preserved files`);
check('hero-identity-and-growth-correction', contract.designId === 'NB0-GROWTH-SKILLS-3' &&
  contract.identity.protagonist === 'DEMON_NECROMANCER_AND_HERO_SAME_ACTOR' &&
  contract.identity.binding === 'HERO_SOUL_BOUND_TO_PROTAGONIST_SOUL' &&
  contract.identity.heroWill === 'INDEPENDENT_NOT_UNDEAD_COMMAND_TARGET' && contract.identity.presentOutsideTransformation === true &&
  contract.growth.baseStats === 'BOTH_AXES_ONE_ACTOR_RULES_DEFINED_NB1' &&
  contract.growth.heroGrowth === 'PROTAGONIST_BODY_NORMAL_WEAPON_ACTIONS_AND_HERO_ABILITIES' &&
  !design.includes('基礎HP・能力・通常行動の基準は死霊術側のレベルと装備。') &&
  plan.decisions.find(item => item.id === 'D-HERO').source === `${base}hero-identity-clarification.md`, contract.identity);
const opportunity = contract.paperActionComparison;
check('normalized-party-action-counts', opportunity.scope === 'NORMALIZED_OPPORTUNITY_COUNTS_NOT_DAMAGE_OR_WINRATE' &&
  opportunity.playerOpportunities === 2 && opportunity.opportunitiesPerUndead === 2 && opportunity.oldUndeadCount === 2 && opportunity.currentUndeadCount === 3 &&
  opportunity.oldUndeadOpportunities === opportunity.oldUndeadCount * opportunity.opportunitiesPerUndead &&
  opportunity.currentUndeadOpportunities === opportunity.currentUndeadCount * opportunity.opportunitiesPerUndead &&
  opportunity.oldPartyOpportunities === opportunity.playerOpportunities + opportunity.oldUndeadOpportunities &&
  opportunity.currentPartyOpportunities === opportunity.playerOpportunities + opportunity.currentUndeadOpportunities &&
  opportunity.playerInputStops === opportunity.playerOpportunities, opportunity);
check('hero-primary-and-necromancy-link', contract.growth.protagonistCombat === 'HERO_POWER_PRIMARY' &&
  contract.growth.undeadLink === 'SPECIES_AND_INDIVIDUAL_BASE_PLUS_ONCE_APPLIED_BOUNDED_MASTER_NECROMANCY_LINK' &&
  plan.decisions.find(item => item.id === 'D-UNDEAD').source === `${base}party-growth-balance-design.md` &&
  plan.decisions.find(item => item.id === 'D-UNDEAD').statement.includes('最大3体') &&
  design.includes('勇者2枠、死霊術1枠、自由1枠'), contract.growth.undeadLink);
check('design-only', contract.scope === 'DESIGN_CONTRACT_NOT_EXECUTABLE_MASTER' && contract.rulesetVersion === null && contract.measuredRuntimeResults === null && plan.rulesetVersion === null, 'No executable new rules or measured gameplay results');
const categories = ['WEAPON', 'UNDEAD_NATIVE', 'NECROMANCY', 'HERO', 'RESONANCE', 'TRANSFORMED'];
check('six-skill-categories', contract.skills.length === 6 && categories.every(category => contract.skills.filter(skill => skill.category === category).length === 1) && contract.skills.every(skill =>
  skill.user && skill.purpose && skill.resource && skill.slot && skill.requires.length && design.includes(`「${skill.exampleName}」`)), categories);
const nodes = new Map(contract.prerequisites.map(node => [node.id, node]));
const errors = [], visited = new Set(), active = new Set();
const visit = id => {
  if (!nodes.has(id)) { errors.push(`unknown:${id}`); return; }
  if (active.has(id)) { errors.push(`cycle:${id}`); return; }
  if (visited.has(id)) return;
  active.add(id);
  nodes.get(id).requires.forEach(visit);
  active.delete(id); visited.add(id);
};
contract.prerequisites.forEach(node => visit(node.id));
contract.skills.forEach(skill => skill.requires.forEach(visit));
check('prerequisite-references-and-dag', !errors.length && nodes.size === contract.prerequisites.length, errors);
const dependencies = (id, seen = new Set()) => {
  if (seen.has(id) || !nodes.has(id)) return seen;
  seen.add(id); nodes.get(id).requires.forEach(parent => dependencies(parent, seen)); return seen;
};
check('soul-skills-do-not-require-weapon-grind', contract.skills.filter(skill => ['NECROMANCY', 'HERO', 'RESONANCE', 'TRANSFORMED'].includes(skill.category)).every(skill =>
  skill.requires.every(id => ![...dependencies(id)].some(dep => dep === 'SHARED_WEAPON_LESSON' || dep === 'OWN_ELIGIBLE_WEAPON' || dep.includes('MASTERY')))), 'Weapon lesson is outside soul-skill prerequisites');
const capacities = contract.capacities;
check('capacity-and-growth-boundaries', capacities.activeUndead === 3 && capacities.ownedUndead === 12 && capacities.pendingDirectives === 1 &&
  JSON.stringify(capacities.protagonistNormalSkills) === JSON.stringify({ necromancy: 1, hero: 2, flexible: 1 }) &&
  contract.growth.perSkillUseMastery === false && contract.growth.reward === 'ONE_RECEIPT_FULL_BASE_TO_BOTH_AXES_AND_PRE_ACQUISITION_ROSTER', capacities);
const task = plan.tasks.find(item => item.id === 'NB0-04');
check('decisions-and-state', ['VERIFYING', 'DONE'].includes(task.status) && ['D-GROWTH', 'D-SKILLS'].every(id => {
  const decision = plan.decisions.find(item => item.id === id);
  return decision.status === 'ADOPTED' && decision.resolutionEvidence.includes(`${base}growth-skill-design.md`);
}), { task: task.status, decisions: contract.decisions });
check('deferred-decisions-open', ['D-TRANSFORM', 'D-TIME', 'D-CHALLENGE', 'D-EVENTS'].every(id => plan.decisions.find(item => item.id === id).status === 'OPEN') &&
  contract.skills.find(skill => skill.category === 'TRANSFORMED').resource === 'DEFERRED_NB0_05', 'NB0-05/06 remain unresolved');
const changed = [...new Set([...git('diff', 'HEAD', '--name-only').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean))].sort();
check('change-scope', changed.every(path => path.startsWith(base) || path === 'docs/design/quality-improvement-roadmap.md'), changed);
const termsPath = '.agents/skills/cardinal-story-weaver/references/forbidden_terms.md';
const terms = read(termsPath).split('\n').filter(line => line.includes('キャラクター名:') || line.includes('固有スキル名:'))
  .flatMap(line => [...line.matchAll(/`([^`]+)`/g)].map(match => match[1].toLowerCase()));
const violations = [], links = [];
for (const path of changed) {
  const content = read(path);
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u20E3]/u.test(content) || terms.some(term => content.toLowerCase().includes(term))) violations.push(path);
  if (path.endsWith('.md')) for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (!/^(https?:|#)/.test(target) && !existsSync(resolve(root, dirname(path), target.split('#')[0]))) links.push({ path, target });
  }
}
check('local-markdown-links', !links.length, links);
check('document-governance', !violations.length, violations);
const diff = spawnSync('git', ['diff', '--check'], { cwd: root, encoding: 'utf8' });
check('git-diff-check', diff.status === 0, diff.stdout + diff.stderr);
const inputs = [...new Set([
  ...changed.filter(path => !path.startsWith(evidence) || ['review.md', 'design-contract.json', 'check-design.mjs', 'preserved-inputs.json'].some(name => path === evidence + name)),
  'AGENTS.md', termsPath, `${base}sources/manifest.json`, ...manifest.files.map(item => `${base}sources/${item.savedAs}`),
  ...protectedPaths.filter(path => !path.endsWith('/')),
  'packages/cardinal-engine/src/scaling/CardinalProgressionRules.ts', 'packages/cardinal-engine/src/skills/CardinalSwordSkillRules.ts',
  'packages/cardinal-engine/src/skills/CardinalSkillMasteryRules.ts', 'packages/core-runtime/src/combat/SkillMasteryManager.ts',
  'packages/core-runtime/src/combat/WeaponProficiencyManager.ts',
])].sort();
process.stdout.write(JSON.stringify({ scope: 'DESIGN_DOCUMENTS_ONLY', baseHead: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'), node: process.version,
  designId: contract.designId, inputSha256: Object.fromEntries(inputs.map(path => [path, hash(path)])), passed: checks.every(item => item.passed), checks }, null, 2) + '\n');
process.exitCode = checks.every(item => item.passed) ? 0 : 1;
