import depthCli_depth_10 from './depth-10/depth.json' with { type: 'json' };
import depthCli_depth_9 from './depth-9/depth.json' with { type: 'json' };
import depthCli_depth_8 from './depth-8/depth.json' with { type: 'json' };
import depthCli_depth_7 from './depth-7/depth.json' with { type: 'json' };
import depthCli_depth_6 from './depth-6/depth.json' with { type: 'json' };
import depthCli_depth_5 from './depth-5/depth.json' with { type: 'json' };
import depthCli_depth_4 from './depth-4/depth.json' with { type: 'json' };
import depthCli_depth_3 from './depth-3/depth.json' with { type: 'json' };
import depthCli_depth_2 from './depth-2/depth.json' with { type: 'json' };
import depthCli_depth_1 from './depth-1/depth.json' with { type: 'json' };
import { containsEmoji, forbiddenMatches } from '../../text/NarrativeGovernance.js';
import type {
  DepthDefinition,
  DepthMapPoint,
  DepthShapeValidationResult,
  DepthUnlockCondition,
} from './types.js';

export * from './types.js';

const DEPTH_ID_PATTERN = /^DEPTH_[1-9]\d*$/;
const DEPTH_VERSION_PATTERN = /^NB-DEPTH-[1-9]\d*-\d+\.\d+\.\d+$/;

function isFraction(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isMapPoint(value: unknown): value is DepthMapPoint {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return isFraction(candidate.x) && isFraction(candidate.y);
}

function validateTextGovernance(value: string, field: string, errors: string[]): void {
  if (containsEmoji(value)) errors.push(`${field} must not contain emojis`);
  const forbidden = forbiddenMatches(value);
  if (forbidden.length > 0) errors.push(`${field} contains forbidden terms: ${forbidden.join(', ')}`);
}

function validateUnlockCondition(
  value: unknown,
  field: string,
  errors: string[],
): value is DepthUnlockCondition {
  if (!value || typeof value !== 'object') {
    errors.push(`${field} must be an object`);
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (candidate.kind === 'INITIAL') return true;
  if (candidate.kind === 'REGION_CLEAR') {
    if (typeof candidate.regionId !== 'string' || candidate.regionId.trim().length === 0) {
      errors.push(`${field}.regionId must be a non-empty string`);
      return false;
    }
    return true;
  }
  if (candidate.kind === 'DEPTH_BOSS_VICTORY') {
    if (typeof candidate.depthId !== 'string' || !DEPTH_ID_PATTERN.test(candidate.depthId)) {
      errors.push(`${field}.depthId must match DEPTH_<N>`);
      return false;
    }
    if (typeof candidate.regionId !== 'string' || candidate.regionId.trim().length === 0) {
      errors.push(`${field}.regionId must be a non-empty string`);
      return false;
    }
    if (typeof candidate.areaId !== 'string' || candidate.areaId.trim().length === 0) {
      errors.push(`${field}.areaId must be a non-empty string`);
      return false;
    }
    return true;
  }
  errors.push(`${field}.kind must be INITIAL, REGION_CLEAR, or DEPTH_BOSS_VICTORY`);
  return false;
}

export function validateDepthDefinitionShape(raw: unknown): DepthShapeValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Depth definition must be an object'] };
  }
  const def = raw as Record<string, unknown>;

  if (typeof def.depth !== 'number' || !Number.isSafeInteger(def.depth) || def.depth < 1) {
    errors.push('depth must be a positive safe integer');
  }
  const expectedDepthId = typeof def.depth === 'number' ? `DEPTH_${def.depth}` : null;
  if (typeof def.depthId !== 'string' || !DEPTH_ID_PATTERN.test(def.depthId)) {
    errors.push('depthId must match DEPTH_<N>');
  } else if (expectedDepthId && def.depthId !== expectedDepthId) {
    errors.push(`depthId (${def.depthId}) must match depth (${expectedDepthId})`);
  }

  if (typeof def.label !== 'string' || def.label.trim().length === 0) {
    errors.push('label must be a non-empty string');
  } else {
    validateTextGovernance(def.label, 'label', errors);
  }

  if (typeof def.definitionVersion !== 'string' || !DEPTH_VERSION_PATTERN.test(def.definitionVersion)) {
    errors.push('definitionVersion must match NB-DEPTH-<N>-<major>.<minor>.<patch>');
  }

  // Unlock condition
  if (validateUnlockCondition(def.unlock, 'unlock', errors)) {
    const unlock = def.unlock as DepthUnlockCondition;
    if (def.depth === 1 && unlock.kind !== 'INITIAL') {
      errors.push('depth 1 unlock.kind must be INITIAL');
    }
    if (typeof def.depth === 'number' && def.depth > 1 && unlock.kind === 'INITIAL') {
      errors.push('depth > 1 unlock.kind cannot be INITIAL');
    }
    if (unlock.kind === 'DEPTH_BOSS_VICTORY' && typeof def.depthId === 'string' && unlock.depthId === def.depthId) {
      errors.push('unlock.depthId cannot reference the same depth');
    }
  }

  // Map container and slots
  if (!def.map || typeof def.map !== 'object') {
    errors.push('map must be an object');
  } else {
    const map = def.map as Record<string, unknown>;
    for (const artField of ['base', 'fog', 'unexplored'] as const) {
      const value = map[artField];
      if (value !== null && (typeof value !== 'string' || value.trim().length === 0)) {
        errors.push(`map.${artField} must be null or a non-empty string`);
      }
    }
    if (map.entry !== null && map.entry !== undefined) {
      if (typeof map.entry !== 'object') {
        errors.push('map.entry must be null or an object');
      } else {
        const entry = map.entry as Record<string, unknown>;
        if (typeof entry.label !== 'string' || entry.label.trim().length === 0) {
          errors.push('map.entry.label must be a non-empty string');
        } else {
          validateTextGovernance(entry.label, 'map.entry.label', errors);
        }
        if (!isMapPoint(entry.pin)) {
          errors.push('map.entry.pin must have x and y in [0, 1]');
        }
        if (entry.exitArt !== null && (typeof entry.exitArt !== 'string' || entry.exitArt.trim().length === 0)) {
          errors.push('map.entry.exitArt must be null or a non-empty string');
        }
        if (entry.width !== undefined && !isFraction(entry.width)) {
          errors.push('map.entry.width must be in [0, 1]');
        }
      }
    }
    if (!Array.isArray(map.slots) || map.slots.length === 0) {
      errors.push('map.slots must be a non-empty array');
    } else {
      const seenRegions = new Set<string>();
      for (let i = 0; i < map.slots.length; i++) {
        const rawSlot = map.slots[i];
        const prefix = `map.slots[${i}]`;
        if (!rawSlot || typeof rawSlot !== 'object') {
          errors.push(`${prefix} must be an object`);
          continue;
        }
        const slot = rawSlot as Record<string, unknown>;
        if (slot.slotIndex !== i + 1) {
          errors.push(`${prefix}.slotIndex must be ${i + 1}`);
        }
        if (!isMapPoint(slot.pin)) {
          errors.push(`${prefix}.pin must have x and y in [0, 1]`);
        }
        if (slot.regionId === null) {
          // Enforce unnamed unexplored slot invariant at definition level
          for (const forbiddenProp of ['label', 'name', 'title', 'preview'] as const) {
            if (slot[forbiddenProp] !== undefined && slot[forbiddenProp] !== null) {
              errors.push(`${prefix} is unexplored (regionId: null) and must not define ${forbiddenProp}`);
            }
          }
        } else if (typeof slot.regionId === 'string' && slot.regionId.trim().length > 0) {
          if (seenRegions.has(slot.regionId)) {
            errors.push(`Duplicate regionId in map.slots: ${slot.regionId}`);
          }
          seenRegions.add(slot.regionId);
        } else {
          errors.push(`${prefix}.regionId must be null or a non-empty string`);
        }

        if (slot.planned !== undefined && typeof slot.planned !== 'boolean') {
          errors.push(`${prefix}.planned must be a boolean`);
        } else if (slot.planned === true && slot.regionId === null) {
          errors.push(`${prefix} cannot set planned: true when regionId is null`);
        }
        if (slot.unlock !== null && slot.unlock !== undefined) {
          validateUnlockCondition(slot.unlock, `${prefix}.unlock`, errors);
        }
        if (slot.routeFrom !== null && slot.routeFrom !== undefined) {
          if (typeof slot.routeFrom !== 'object') {
            errors.push(`${prefix}.routeFrom must be null or an object`);
          } else {
            const rf = slot.routeFrom as Record<string, unknown>;
            if (rf.kind === 'ENTRANCE') {
              // valid
            } else if (rf.kind === 'REGION') {
              if (typeof rf.regionId !== 'string' || rf.regionId.trim().length === 0) {
                errors.push(`${prefix}.routeFrom.regionId must be a non-empty string`);
              }
            } else {
              errors.push(`${prefix}.routeFrom.kind must be ENTRANCE or REGION`);
            }
          }
        }
      }
    }
  }

  // Depth boss
  if (def.depthBoss !== null && def.depthBoss !== undefined) {
    if (typeof def.depthBoss !== 'object') {
      errors.push('depthBoss must be null or an object');
    } else {
      const boss = def.depthBoss as Record<string, unknown>;
      for (const strField of ['regionId', 'areaId', 'encounterId'] as const) {
        const val = boss[strField];
        if (val !== null && (typeof val !== 'string' || val.trim().length === 0)) {
          errors.push(`depthBoss.${strField} must be null or a non-empty string`);
        }
      }
      if (boss.targetWinRate !== null && (typeof boss.targetWinRate !== 'number' || !Number.isFinite(boss.targetWinRate) || boss.targetWinRate <= 0 || boss.targetWinRate > 1)) {
        errors.push('depthBoss.targetWinRate must be null or a number in (0, 1]');
      }
      if (typeof boss.rematchable !== 'boolean') {
        errors.push('depthBoss.rematchable must be a boolean');
      }
      if (boss.necromancyRate !== null && !isFraction(boss.necromancyRate)) {
        errors.push('depthBoss.necromancyRate must be null or a number in [0, 1]');
      }
      for (const textField of ['notice', 'arrival'] as const) {
        const val = boss[textField];
        if (val !== undefined && val !== null) {
          if (typeof val !== 'string' || val.trim().length === 0) {
            errors.push(`depthBoss.${textField} must be null or a non-empty string`);
          } else {
            validateTextGovernance(val, `depthBoss.${textField}`, errors);
          }
        }
      }
    }
  }

  // Growth transition points
  if (!def.growth || typeof def.growth !== 'object') {
    errors.push('growth must be an object');
  } else {
    const growth = def.growth as Record<string, unknown>;
    if (growth.levelCap !== null && (typeof growth.levelCap !== 'number' || !Number.isSafeInteger(growth.levelCap) || growth.levelCap < 1)) {
      errors.push('growth.levelCap must be null or a positive safe integer');
    }
    if (growth.equipmentSet !== null && (typeof growth.equipmentSet !== 'string' || growth.equipmentSet.trim().length === 0)) {
      errors.push('growth.equipmentSet must be null or a non-empty string');
    }
    if (typeof growth.equipmentSet === 'string' && !/^NRE_[A-Z][A-Z0-9_]*$/.test(growth.equipmentSet)) {
      errors.push('Invalid growth.equipmentSet identifier');
    }
    if (growth.equipmentPlanned !== undefined && (typeof growth.equipmentPlanned !== 'boolean' || !growth.equipmentSet)) {
      errors.push('growth.equipmentPlanned requires a set and a boolean');
    }
    if (!Array.isArray(growth.skills)) {
      errors.push('growth.skills must be an array');
    } else {
      let previousLevel = 0;
      const seenAbilities = new Set<string>();
      for (let i = 0; i < growth.skills.length; i++) {
        const item = growth.skills[i];
        const prefix = `growth.skills[${i}]`;
        if (!item || typeof item !== 'object') {
          errors.push(`${prefix} must be an object`);
          continue;
        }
        const skill = item as Record<string, unknown>;
        if (typeof skill.level !== 'number' || !Number.isSafeInteger(skill.level) || skill.level < 1) {
          errors.push(`${prefix}.level must be a positive safe integer`);
        }
        if (typeof skill.level === 'number') {
          // The original two growth tracks share levels 1, 2 and 3.
          if (skill.level < previousLevel || (skill.level === previousLevel && !(def.depth === 1 && skill.level <= 3))) {
            errors.push(`${prefix}.level must be strictly increasing`);
          }
          if (typeof growth.levelCap !== 'number' || skill.level > growth.levelCap) errors.push(`${prefix}.level exceeds growth.levelCap`);
          previousLevel = skill.level;
        }
        if (skill.planned !== undefined && typeof skill.planned !== 'boolean') errors.push(`${prefix}.planned must be boolean`);
        if (typeof skill.abilityId !== 'string' || !/^NRA_[A-Z][A-Z0-9_]*$/.test(skill.abilityId)) {
          errors.push(`${prefix}.abilityId must be an NRA_ identifier`);
        } else if (seenAbilities.has(skill.abilityId)) {
          errors.push(`Duplicate abilityId in growth.skills: ${skill.abilityId}`);
        } else {
          seenAbilities.add(skill.abilityId);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateRegisteredDepth(raw: unknown): DepthDefinition {
  const result = validateDepthDefinitionShape(raw);
  if (!result.valid) {
    throw new Error(`Invalid depth definition: ${result.errors.join('; ')}`);
  }
  return raw as DepthDefinition;
}

export const NECROMANCE_DEPTH_REGISTRY: Readonly<Record<string, DepthDefinition>> = {
  [depthCli_depth_1.depthId]: validateRegisteredDepth(depthCli_depth_1),
  [depthCli_depth_2.depthId]: validateRegisteredDepth(depthCli_depth_2),
  [depthCli_depth_3.depthId]: validateRegisteredDepth(depthCli_depth_3),
  [depthCli_depth_4.depthId]: validateRegisteredDepth(depthCli_depth_4),
  [depthCli_depth_5.depthId]: validateRegisteredDepth(depthCli_depth_5),
  [depthCli_depth_6.depthId]: validateRegisteredDepth(depthCli_depth_6),
  [depthCli_depth_7.depthId]: validateRegisteredDepth(depthCli_depth_7),
  [depthCli_depth_8.depthId]: validateRegisteredDepth(depthCli_depth_8),
  [depthCli_depth_9.depthId]: validateRegisteredDepth(depthCli_depth_9),
  [depthCli_depth_10.depthId]: validateRegisteredDepth(depthCli_depth_10),
  // depthCli:entries
};

export function getRegisteredDepth(depthOrId: number | string): DepthDefinition | undefined {
  const key = typeof depthOrId === 'number' ? `DEPTH_${depthOrId}` : depthOrId;
  return Object.hasOwn(NECROMANCE_DEPTH_REGISTRY, key) ? NECROMANCE_DEPTH_REGISTRY[key] : undefined;
}

export function getRegisteredDepths(): readonly DepthDefinition[] {
  return Object.values(NECROMANCE_DEPTH_REGISTRY).sort((a, b) => a.depth - b.depth);
}
