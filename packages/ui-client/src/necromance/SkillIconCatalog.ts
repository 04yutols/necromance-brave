import { registeredSkillIcon } from './MapArtCatalog.js';
import { adoptedSkillIconData } from './art/adoptedSkillIconData.js';
import { DEPTH4_SKILL_ICON_FALLBACKS } from './art/depth4PlaceholderCatalog.js';
import { fourthJobSkillIconData } from './art/fourthJobSkillIconData.js';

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
  ['NRA_DEMON_JOB_NETHER_DECREE', 'order'],
  ['NRA_DEMON_JOB_ECLIPSE_WEDGE', 'bind'],
  ['NRA_DEMON_JOB_AEGIS_WARD', 'guard'],
  ['NRA_DEMON_JOB_DEMON_SHIELD', 'guard'],
  ['NRA_DEMON_JOB_NETHER_SANCTUARY', 'guard'],
  ['NRA_DEMON_JOB_CHRONO_CHAINS', 'bind'],
  ['NRA_DEMON_JOB_UNDEAD_COMMAND', 'order'],
  ['NRA_DEMON_JOB_PHANTOM_FORMATION', 'order'],
]);

export function resolveAdoptedSkillIcon(abilityId: string): string | undefined {
  if (Object.hasOwn(fourthJobSkillIconData, abilityId)) {
    return fourthJobSkillIconData[abilityId as keyof typeof fourthJobSkillIconData];
  }
  const key = iconByAbilityId.get(abilityId);
  if (key !== undefined) return adoptedSkillIconData[key];
  const registered = registeredSkillIcon(abilityId);
  if (registered) return registered;
  const depth4 = DEPTH4_SKILL_ICON_FALLBACKS[abilityId];
  return depth4 ? adoptedSkillIconData[depth4.fallback] : undefined;
}

export function adoptedSkillIconImg(abilityId: string): string {
  const src = resolveAdoptedSkillIcon(abilityId);
  return src ? `<img class="nc-adopted-skill-icon" data-skill-icon="${abilityId}" src="${src}" alt="" draggable="false">` : '';
}
