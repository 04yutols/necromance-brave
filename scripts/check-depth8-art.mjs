// Run with Node 24 after building cardinal-engine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ui = new URL('../packages/ui-client/src/necromance/', import.meta.url);
const workspacePackages = {
  '@necromance/cardinal-engine': new URL('../packages/cardinal-engine/dist/index.js', import.meta.url).href,
  '@necromance/core-runtime': new URL('../packages/core-runtime/dist/index.js', import.meta.url).href,
};
registerHooks({
  resolve(id, context, next) {
    if (Object.hasOwn(workspacePackages, id)) {
      return next(workspacePackages[id], context);
    }
    if (context.parentURL?.startsWith(ui.href) && id.startsWith('.') && id.endsWith('.js')) {
      return next(id.slice(0, -3) + '.ts', context);
    }
    return next(id, context);
  },
});
const load = name => import(new URL(name + '.ts', ui));
const map = await load('MapArtCatalog');
const battle = await load('BattleEnvCatalog');
const enemy = await load('EnemyArtCatalog');
const skills = await load('SkillIconCatalog');
const equipment = await load('EquipmentIconCatalog');
const { depth8MapArtData: layers } = await load('art/depth8MapArtData');
const { depth8EquipmentIconData: icons } = await load('art/depth8EquipmentIconData');
const urls = new Set();
function check(actual, expected, key) {
  assert.ok(actual?.startsWith('data:image/webp;base64,') && actual === expected, key);
  assert.ok(!urls.has(actual), key);
  urls.add(actual);
}
const world = map.depthMaps.find(m => m.depth === 8)
  ?? map.buildDepthMap(JSON.parse(readFileSync(
    new URL('../packages/cardinal-engine/src/execution/depths/depth-8/depth.json', import.meta.url),
    'utf8',
  )));
assert.ok(world, 'depth 8 map');
for (const key of ['base', 'fog', 'unexplored']) check(world[key], layers[key].url, key);
check(world.entrance.url, layers.entrance.url, 'entrance');
check(world.paths[0].url, layers.route.url, 'route');
check(map.depthBossPinArt(8), layers.depthBossPin.url, 'gate');
check(map.registeredRegionArt(world.slots[0].id).pinIcons.currentPin, layers.regionPin.url, 'pin');
assert.equal(world.slots.length, 4);
for (const { id } of world.slots) {
  const region = map.registeredRegionArt(id);
  assert.ok(region, id);
  assert.ok(world.paths.some(p => p.to === id && p.url === layers.route.url));
  for (const state of ['locked', 'current', 'unlocked', 'cleared']) {
    assert.ok(region.pinIcons[state + 'Pin'] === layers.regionPin.url);
  }
  check(region.territory.url, region.territory.url, id);
  check(map.regionEmblemArt(id), region.emblem, id);
  assert.equal(Object.keys(region.skills).length, 2);
  for (const [key, url] of Object.entries(region.skills)) check(skills.resolveAdoptedSkillIcon(key), url, key);
  for (let i = 1; i <= 7; i++) {
    const key = id.slice(3) + '_AREA_0' + i;
    const area = region.areas[key];
    const enc = 'ENC_' + key + '_BOSS';
    check(enemy.resolveAdoptedArtForEncounter(enc)?.url, area.boss.url, enc);
    check(battle.resolveBattleBackgroundByEncounterId(enc)?.url, area.background.url, key);
    assert.ok(battle.resolveBattleBackgroundByAreaId(key)?.url === area.background.url);
    check(map.areaSceneryArt(key), area.scenery, key);
  }
}
const gate = 'ENC_DV_DEPTH_8_REQUISITION_OFFICER';
const valley = map.registeredRegionArt('NR_DISCARD_VALLEY');
check(enemy.resolveAdoptedArtForEncounter(gate)?.url, valley.depthBoss.boss.url, gate);
// Depth 8 depth boss has dedicated background art, not the area 07 background.
check(battle.resolveBattleBackgroundByEncounterId(gate)?.url, valley.depthBoss.background.url, gate + '.background');
assert.ok(valley.depthBoss.background.url !== valley.areas.DISCARD_VALLEY_AREA_07.background.url);
const weapons = { sword: 'BASTION', staff: 'WARDEN', bow: 'GALE', axe: 'EXECUTIONER', spear: 'AEGIS', dagger: 'ASSASSIN' };
assert.equal(Object.keys(icons).length, 30);
for (const icon of Object.values(icons)) {
  const archetype = weapons[icon.kind];
  const slot = archetype ? 'WEAPON' : icon.kind === 'leg' ? 'ACCESSORY' : icon.kind.toUpperCase();
  const item = { slot, archetype, rarity: icon.rarity };
  check(equipment.resolveAdoptedEquipmentIcon({ ...item, depth: 8 }).url, icon.url, icon.key);
  assert.ok(equipment.resolveAdoptedEquipmentIcon({ ...item, depth: 7 }).url !== icon.url);
}
assert.equal(urls.size, 139);
console.log('Depth 8 artwork verified', urls.size);
