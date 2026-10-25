import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
// Keep prohibited vocabulary in one enforcement registry, never in generated content.
export const FORBIDDEN_TERMS = [
  '\u30ad\u30ea\u30c8', '\u30a2\u30b9\u30ca', '\u30af\u30e9\u30a4\u30f3', '\u30b7\u30ea\u30ab', '\u30ea\u30ba\u30d9\u30c3\u30c8', '\u30a8\u30ae\u30eb', '\u30d2\u30fc\u30b9\u30af\u30ea\u30d5', '\u30ea\u30fc\u30d5\u30a1', '\u30b7\u30ce\u30f3', '\u30e6\u30fc\u30b8\u30aa', '\u30a2\u30ea\u30b9',
  'kirito', 'asuna', 'klein', 'silica', 'lisbeth', 'agil', 'heathcliff', 'leafa', 'sinon', 'eugeo', 'alice',
  '\u30b9\u30bf\u30fc\u30d0\u30fc\u30b9\u30c8\u30fb\u30b9\u30c8\u30ea\u30fc\u30e0', '\u30b8\u30fb\u30a4\u30af\u30ea\u30d7\u30b9', '\u30de\u30b6\u30fc\u30ba\u30fb\u30ed\u30b6\u30ea\u30aa', 'starburst stream', 'the eclipse', "mother's rosario"
] as const;
export const TEXT_VARIABLES = ['player_name', 'player_weapon', 'player_weapon_type', 'ally_dps', 'ally_dps_weapon', 'ally_tank', 'ally_tank_weapon', 'ally_heal', 'floor', 'tier_theme', 'boss_name', 'gimmick_name', 'sub_dungeon_name', 'unique_weapon', 'tier_low_ore', 'tier_high_ore'] as const;
export type TextVariable = typeof TEXT_VARIABLES[number];
export type TextContextVariables = Record<TextVariable, string | number>;
export const ANCHORS = ['ANC_01_ARRIVAL', 'ANC_02_OUTPOST_CRISIS', 'ANC_03_GIMMICK_SEAL', 'ANC_04_BOSS_ENCOUNTER', 'ANC_05_AFTERMATH_LORE'] as const;
export interface FloorNarrativeBundle {
  floor: number; anchors: Record<typeof ANCHORS[number], string>;
  bossEncounter: { sealed: string; unsealed: string; phase2: string };
  rumors: string[]; gazette: { headline: string; body: string }; monoliths: string[];
  allyDialogue: { DPS: string; TANK: string; HEAL: string };
}
export function containsEmoji(value: string): boolean {
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(value);
}
export function forbiddenMatches(value: string): string[] {
  const normalized = value.normalize('NFKC').toLowerCase();
  return FORBIDDEN_TERMS.filter(term => normalized.includes(term));
}
export function loreProbability(floor: number, conquered = false): number {
  CardinalFloorScaler.assertFloor(floor);
  return floor === 100 && conquered ? 1 : floor >= 90 ? 0.4 : floor >= 50 ? 0.15 : 0.03;
}
export function validateNarrative(floor: number, payload: unknown, requireBundle = false) {
  CardinalFloorScaler.assertFloor(floor);
  const emojiViolations: string[] = [], blacklistViolations: string[] = [], missingPlaceholders: string[] = [], structuralViolations: string[] = [];
  const used = new Set<string>();
  function visit(value: unknown, path: string) {
    if (typeof value === 'string') {
      if (containsEmoji(value)) emojiViolations.push(path);
      if (forbiddenMatches(value).length) blacklistViolations.push(path);
      for (const match of value.matchAll(/\{([^{}]+)\}/g)) {
        if (!(TEXT_VARIABLES as readonly string[]).includes(match[1])) missingPlaceholders.push(`${path}: unknown {${match[1]}}`);
        else used.add(match[1]);
      }
      if (/[{}]/.test(value.replace(/\{[^{}]+\}/g, ''))) missingPlaceholders.push(`${path}: malformed placeholder`);
    } else if (Array.isArray(value)) value.forEach((v, i) => visit(v, `${path}[${i}]`));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => visit(v, `${path}.${k}`));
  }
  visit(payload, '$');
  if (requireBundle) {
    const nonempty = (value: unknown): boolean => typeof value === "string" && value.trim().length > 0;
    const bundle = payload as Partial<FloorNarrativeBundle> | null;
    if (!bundle || bundle.floor !== floor) structuralViolations.push('Narrative floor mismatch');
    for (const id of ANCHORS) if (!nonempty(bundle?.anchors?.[id])) structuralViolations.push(`Missing ${id}`);
    for (const k of ['sealed', 'unsealed', 'phase2'] as const) if (!nonempty(bundle?.bossEncounter?.[k])) structuralViolations.push(`Missing bossEncounter.${k}`);
    for (const k of ['DPS', 'TANK', 'HEAL'] as const) if (!nonempty(bundle?.allyDialogue?.[k])) structuralViolations.push(`Missing allyDialogue.${k}`);
    if (!bundle?.rumors?.length || !bundle.gazette?.body || !bundle.gazette.headline || !bundle.monoliths?.length) structuralViolations.push('Missing rumors, gazette or monoliths');
    for (const k of ['player_name', 'ally_dps', 'ally_tank', 'ally_heal']) if (!used.has(k)) missingPlaceholders.push(`Missing {${k}}`);
    // Early tower references belong to inscriptions and relics only.
    if (floor < 50 && bundle) {
      const { monoliths: _monoliths, ...ordinary } = bundle;
      if (/天空の巨塔|青き天蓋|白き螺旋/.test(JSON.stringify(ordinary))) structuralViolations.push('Early spire lore must be confined to monoliths');
    }
  }
  return { valid: !emojiViolations.length && !blacklistViolations.length && !missingPlaceholders.length && !structuralViolations.length,
    emojiViolations, blacklistViolations, missingPlaceholders, structuralViolations, usedPlaceholders: [...used], loreProbability: loreProbability(floor) };
}
export function bindText(template: string, variables: TextContextVariables): string {
  return template.replace(/\{([^{}]+)\}/g, (_, key: string) => {
    if (!(TEXT_VARIABLES as readonly string[]).includes(key) || variables[key as TextVariable] === undefined) throw new Error(`Unbound variable: ${key}`);
    return String(variables[key as TextVariable]);
  });
}
