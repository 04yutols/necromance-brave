import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(resolve(root, p));
const hash = v => createHash('sha256').update(v).digest('hex');
const ledgerPath = 'docs/specs/necromance_legacy_skill_ledger.json';
const l = JSON.parse(read(ledgerPath)), master = JSON.parse(read(l.source.path));
const original = master.weaponArchetypes.flatMap(w => w.skills.map(s => ({ ...s, weaponType: w.weaponType })));
const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const unique = xs => new Set(xs).size === xs.length;
check('source-version-and-identity', l.ledgerSchemaVersion === '1.0.0' && l.scope === 'DESIGN_DECISIONS_NOT_RUNTIME_CONVERSION' && hash(read(l.source.path)) === l.source.sha256, l.source);
const ids = original.map(s => s.skillId).sort();
check('all-84-source-ids-exactly-once', original.length === 84 && l.skills.length === 84 && unique(l.skills.map(s => s.legacySkillId)) && JSON.stringify(ids) === JSON.stringify(l.skills.map(s => s.legacySkillId).sort()), l.skills.length);
const drift = [];
for (const weapon of master.weaponArchetypes) for (const s of weapon.skills) {
  const row = l.skills.find(r => r.legacySkillId === s.skillId);
  if (!row || row.weaponType !== weapon.weaponType || row.legacyCatalogVersion !== s.catalogVersion || row.tier !== s.tier || row.branch !== s.branch || row.legacyUnlockProf !== s.unlockProf || row.legacyTarget !== s.target || row.legacyHits !== s.hits || row.legacyDefinitionSha256 !== hash(JSON.stringify(s)) || JSON.stringify(row.legacyEffectKeys) !== JSON.stringify(Object.keys(s.execution).sort())) drift.push(s.skillId);
}
check('legacy-definition-fields-and-digests', !drift.length, drift);
check('seven-weapons-twelve-each', master.weaponArchetypes.length === 7 && master.weaponArchetypes.every(w => w.skills.length === 12 && l.skills.filter(s => s.weaponType === w.weaponType).length === 12), master.weaponArchetypes.map(w => ({ weapon: w.weaponType, count: w.skills.length })));
const targets = [...l.effectPatterns, ...l.skillCandidates];
check('design-targets-are-not-runtime-ids', unique(targets.map(t => t.designId)) && targets.every(t => /^(NBD|NBE)_/.test(t.designId) && t.status === 'DESIGN_ONLY' && !ids.includes(t.designId) && (!Object.hasOwn(t, 'runtimeAbilityId') || t.runtimeAbilityId === null)), targets.length);
const kinds = { KEEP_AS_WEAPON: 'WEAPON_APPLICATION', REUSE_EFFECT: 'EFFECT_PATTERN', REBUILD_NEW_SKILL: 'NEW_SOURCE_SKILL' };
check('individual-decisions-and-target-references', l.skills.every(s => typeof s.adoptionReason === 'string' && s.adoptionReason.length >= 16 && s.legacyRuntime === 'RETAIN_UNCHANGED' && s.newMastery === 'NO_USAGE_COUNTER_OR_AUTOMATIC_CONVERSION' && (s.disposition === 'LEGACY_ONLY' ? s.successor === null : kinds[s.disposition] && s.successor?.kind === kinds[s.disposition] && s.successor.status === 'DESIGN_ONLY' && s.successor.runtimeAbilityId === null && targets.some(t => t.designId === s.successor.designId))), l.skills.reduce((a,s) => (a[s.disposition]=(a[s.disposition] ?? 0)+1,a), {}));
const refKeys = ['catalog', 'proficiency', 'mastery', 'masteryRuntime', 'ai', 'prediction', 'execution', 'mirror', 'presentation', 'signature', 'handbook', 'preferences', 'save'];
const badReferences = [];
for (const key of refKeys) {
  const r = l.referenceCatalog[key];
  if (!r) { badReferences.push(key); continue; }
  const text = read(r.path).toString();
  if (hash(read(r.path)) !== r.sha256 || !text.split('\n')[r.line - 1]?.includes(r.symbol)) badReferences.push(key);
}
check('live-reference-path-symbol-line-and-hash', badReferences.length === 0 && l.skills.every(s => JSON.stringify([...s.traceRefs].sort()) === JSON.stringify([...refKeys].sort())), badReferences);
const skeletons = JSON.parse(read('docs/specs/cardinal_procedural_generators_config.json')).monsterAndSoulGenerator.speciesSkeletons;
check('all-fourteen-equipment-souls-and-no-conversion', l.souls.length === 14 && unique(l.souls.map(s => s.legacySkeleton)) && skeletons.every(s => l.souls.some(r => r.legacySkeleton === s.code && r.legacyPassive === s.soulPassive && r.disposition === 'LEGACY_EQUIPMENT_SOUL_ONLY' && r.newIndividualConversion === false && r.heroSoulConversion === false)), l.souls.length);
check('soul-taxonomy-and-related-assets', JSON.stringify(l.soulTaxonomy.map(s => s.kind)) === JSON.stringify(['EQUIPMENT_SOUL', 'GENERAL_RESIDUE', 'UNDEAD_CORE', 'PERSONAL_COMPANION_SOUL', 'BOUND_OR_COPIED_PERSONALITY']) && l.soulTaxonomy.find(s => s.kind === 'PERSONAL_COMPANION_SOUL').conversion === 'NEVER' && l.relatedAssets.every(a => read(a.source).length > 0), l.relatedAssets.map(a => a.asset));
const markdown = read('docs/specs/necromance_legacy_skill_ledger_spec.md').toString();
check('human-table-covers-each-id-once', l.skills.every(s => markdown.split('\n').filter(line => line.startsWith('| ' + s.legacySkillId + ' | ')).length === 1 && markdown.includes(s.adoptionReason)), '84 decisions share the same reasons');
const output = { scope: 'LEGACY_ADOPTION_LEDGER_DESIGN_ONLY', passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries([ledgerPath, l.source.path, 'docs/specs/necromance_legacy_skill_ledger_spec.md', ...Object.values(l.referenceCatalog).map(r=>r.path)].map(p => [p, hash(read(p))])),
  notExecuted: ['New skill implementation and acquisition', 'New combat balance', 'New asset conversion or save migration', 'UI/device validation'] };
console.log(JSON.stringify(output, null, 2));
if (!output.passed) process.exitCode = 1;
