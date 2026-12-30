import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NecromanceRules, getRegisteredRegions, undeadAwakeningRules as built, hasUndeadAwakening, regionEditions} from '@necromance/cardinal-engine';

const source = JSON.parse(readFileSync(new URL('../packages/cardinal-engine/src/execution/undead-awakening.json',import.meta.url)));
assert.deepEqual(source,built,'compile the registered edition before validation');
const {speciesProfiles,bossProfiles,awakeningRule,effectTemplates} = source;
assert.equal(source.version,1);
assert.deepEqual(awakeningRule,{points:8,normal:1,firstBoss:3,previousBands:1,lowHpBps:5000});
assert.deepEqual(effectTemplates,{fixedDamageBps:1500,guardAmountBps:2000,selfHealMaxHpBps:800,selfSpGain:4});
const templates = {
  fixedDamageBps:['NO_OMEN','GUARDED'], guardAmountBps:['DIRECT','LOW','HERO_LOW'],
  selfHealMaxHpBps:['SELF_LOW'], selfSpGain:['SUCCESS'],
};
const seen = new Set();
const bosses = new Map();
for (const {areasById} of getRegisteredRegions()) for (const area of Object.values(areasById)) {
  const e = area.encounters.find(e=>e.id===area.depthBoss?.encounterId);
  if (e?.origin==='ECOLOGICAL_MONSTER') bosses.set(e.id,e.speciesId);
}
const seenEncounters = new Set();
for (const p of [...speciesProfiles,...bossProfiles]) {
  assert(!seen.has(p.speciesId)); seen.add(p.speciesId);
  assert.equal(NecromanceRules.species(p.speciesId).abilityId,p.abilityId);
  assert.equal(typeof p.name,'string'); assert(p.name.trim());
  assert(Object.hasOwn(templates,p.effect) && templates[p.effect].includes(p.condition));
  assert(Number.isInteger(p.value) && p.value>0 && p.value<=effectTemplates[p.effect]);
  assert(Number.isInteger(p.limit) && p.limit>=0 && p.limit<=2);
  if (bossProfiles.includes(p)) {
    assert.equal(bosses.get(p.encounter),p.speciesId);
    assert(!seenEncounters.has(p.encounter)); seenEncounters.add(p.encounter);
    assert.equal(p.limit,1);
  } else assert(!Object.hasOwn(p,'encounter'));
}
for (const id of bosses.values()) assert(seen.has(id),id);
assert.equal(speciesProfiles.length,6);
const edition=regionEditions.find(e=>e.undeadAwakening);
assert(edition);
for (const v of Object.values(edition.versions)) assert(hasUndeadAwakening(v));
for (const v of Object.values(edition.parents)) assert(!hasUndeadAwakening(v));
console.log('Verified',seen.size,'profiles,',bosses.size,'capturable depth bosses and all three edition boundaries.');
