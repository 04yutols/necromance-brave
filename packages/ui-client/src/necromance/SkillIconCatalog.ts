import { registeredSkillIcon } from './MapArtCatalog.js';
import { adoptedSkillIconData } from './art/adoptedSkillIconData.js';

const iconByAbilityId = new Map<string, keyof typeof adoptedSkillIconData>([
  ['NRA_NAME_WEDGE', 'bind'],
  ['NRA_NAME_ORDER', 'order'],
  ['NRA_GRAVE_WEDGE', 'bind'],
  ['NRA_BURIAL_GUARD', 'guard'],
  ['NRA_VERDICT_WEDGE', 'bind'],
  ['NRA_ALL_NAMES_ORDER', 'order'],
  ['NRA_BIND', 'bind'],
  ['NRA_BINDING', 'bind'],
  ['NRA_DOMINION', 'order'],
  ['NRA_TRIUMPH_ORDER', 'order'],
  ['NRA_FOUNDRY_WEDGE', 'bind'],
  ['NRA_FOUNDRY_AEGIS', 'guard'],
  ['NRA_COUNTER_ORDER', 'order'],
  ['NRA_HERO_GUARD', 'guard'],
  ['NRA_WARD', 'guard'],
]);

export function resolveAdoptedSkillIcon(abilityId: string): string | undefined {
  const key = iconByAbilityId.get(abilityId);
  return key === undefined ? registeredSkillIcon(abilityId) : adoptedSkillIconData[key];
}

export function adoptedSkillIconImg(abilityId: string): string {
  const src = resolveAdoptedSkillIcon(abilityId);
  return src ? `<img class="nc-adopted-skill-icon" data-skill-icon="${abilityId}" src="${src}" alt="" draggable="false">` : '';
}
