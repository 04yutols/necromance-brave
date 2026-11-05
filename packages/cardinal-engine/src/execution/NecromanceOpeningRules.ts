import { necromanceFail } from '../necromance/NecromanceRules.js';

export const NECROMANCE_OPENING_VERSION = 'NB-OPENING-1.0.0';
export type OpeningSiteId = 'B0' | 'D1_ENTRY' | 'D1_SAFE' | 'D1_STREET' | 'D1_SIDE_SHELL' | 'D1_SIDE_WISP' | 'D1_GATE';
const sites = [
  { id: 'B0', label: '魔界縁辺の拠点', depth: null, safe: true },
  { id: 'D1_ENTRY', label: '王都の入口', depth: 1, safe: false },
  { id: 'D1_SAFE', label: '街道の退避場所', depth: 1, safe: true },
  { id: 'D1_STREET', label: '崩落した街道', depth: 1, safe: false },
  { id: 'D1_SIDE_SHELL', label: '殻の跡が続く横道', depth: 1, safe: false },
  { id: 'D1_SIDE_WISP', label: '灯の浮かぶ回廊', depth: 1, safe: false },
  { id: 'D1_GATE', label: '街道の奥', depth: 1, safe: false },
] as const;
const edges = [
  { a: 'B0', b: 'D1_ENTRY', requiresFact: 'NBO_PURPOSE' },
  { a: 'D1_ENTRY', b: 'D1_SAFE', requiresFact: 'NBO_BODY_DECIDED' },
  { a: 'D1_SAFE', b: 'D1_STREET', requiresFact: 'NBO_SAFE_REGISTERED' },
  { a: 'D1_STREET', b: 'D1_SIDE_SHELL', requiresFact: 'NBO_STREET_SURVEYED' },
  { a: 'D1_STREET', b: 'D1_SIDE_WISP', requiresFact: 'NBO_STREET_SURVEYED' },
  { a: 'D1_STREET', b: 'D1_GATE', requiresFact: 'NBO_STREET_SURVEYED' },
] as const;
// Runtime event/qualification authority. NB3-01 remains the unbaked manuscript source.
const events = [
  { id: 'NBO_BEGIN', requires: ['NB_FACT_BOUND_FRIEND'], grants: ['NBO_PURPOSE'] },
  { id: 'NBO_EDGE', requires: ['NBO_PURPOSE'], grants: ['NBO_EDGE_REACHED'] },
  { id: 'NBO_FIRST', requires: ['NBO_EDGE_REACHED'], grants: ['NBO_FIRST_VICTORY'] },
  { id: 'NBO_DECIDE', requires: ['NBO_FIRST_VICTORY'], grants: ['NBO_BODY_DECIDED'] },
  { id: 'NBO_PREPARE', requires: ['NBO_BODY_DECIDED'], grants: ['NBO_SAFE_REGISTERED'] },
  { id: 'NBO_SURVEY', requires: ['NBO_SAFE_REGISTERED'], grants: ['NBO_STREET_SURVEYED'] },
  { id: 'NBO_SHELL', requires: ['NBO_STREET_SURVEYED'], grants: ['NBO_SHELL_VICTORY'] },
  { id: 'NBO_WISP', requires: ['NBO_STREET_SURVEYED'], grants: ['NBO_WISP_VICTORY'] },
  { id: 'NBO_GUARDIAN', requires: ['NBO_STREET_SURVEYED'], grants: ['NBO_GUARDIAN_DEFEATED'] },
  { id: 'NBO_REMNANT', requires: ['NBO_GUARDIAN_DEFEATED'], grants: ['NB_FACT_REMNANT'] },
  { id: 'NBO_BANDIT', requires: ['NB_FACT_REMNANT'], grants: ['NB_FACT_BANDIT_MET'] },
  { id: 'NBO_PASSAGE', requires: ['NB_FACT_REMNANT', 'NB_FACT_BANDIT_MET'], grants: ['NBO_PASSAGE_CONFIRMED'] },
  { id: 'NBO_RETURN', requires: ['NBO_PASSAGE_CONFIRMED'], grants: ['NBO_FIRST_LOOP_RETURNED'] },
] as const;
const encounters = [
  { id: 'NBO_ENCOUNTER_FIRST', siteId: 'D1_ENTRY', speciesId: 'NRS_WOLF', rank: 'NORMAL', origin: 'ECOLOGICAL_MONSTER', eventId: 'NBO_FIRST', once: true, requires: ['NBO_EDGE_REACHED'], objective: 'DEFEAT', hazard: 'NONE' },
  { id: 'NBO_ENCOUNTER_WOLF_REVISIT', siteId: 'D1_ENTRY', speciesId: 'NRS_WOLF', rank: 'NORMAL', origin: 'ECOLOGICAL_MONSTER', eventId: null, once: false, requires: ['NBO_BODY_DECIDED'], objective: 'DEFEAT', hazard: 'NONE' },
  { id: 'NBO_ENCOUNTER_SHELL', siteId: 'D1_SIDE_SHELL', speciesId: 'NRS_SHELL', rank: 'NORMAL', origin: 'ECOLOGICAL_MONSTER', eventId: 'NBO_SHELL', once: false, requires: ['NBO_STREET_SURVEYED'], objective: 'DEFEAT', hazard: 'NONE' },
  { id: 'NBO_ENCOUNTER_WISP', siteId: 'D1_SIDE_WISP', speciesId: 'NRS_WISP', rank: 'NORMAL', origin: 'ECOLOGICAL_MONSTER', eventId: 'NBO_WISP', once: false, requires: ['NBO_STREET_SURVEYED'], objective: 'DEFEAT', hazard: 'NONE' },
  { id: 'NBO_ENCOUNTER_GUARDIAN', siteId: 'D1_GATE', speciesId: 'NRS_SHELL', rank: 'ELITE', origin: 'UNKNOWN', eventId: 'NBO_GUARDIAN', once: true, requires: ['NBO_STREET_SURVEYED'], objective: 'DEFEAT', hazard: 'NONE' },
] as const;
const investigations = [
  { id: 'SURVEY_STREET', siteId: 'D1_STREET', eventId: 'NBO_SURVEY', label: '街道を調べる' },
  { id: 'OBSERVE_REMAINS', siteId: 'D1_GATE', eventId: 'NBO_REMNANT', label: '亡骸を調べる' },
  { id: 'LOOK_AROUND', siteId: 'D1_GATE', eventId: 'NBO_BANDIT', label: '周囲を見渡す' },
  { id: 'CONFIRM_PASSAGE', siteId: 'D1_GATE', eventId: 'NBO_PASSAGE', label: '街道の先を確かめる' },
] as const;
export class NecromanceOpeningRules {
  static snapshot() { return structuredClone({ version: NECROMANCE_OPENING_VERSION, designVersion: 'NB-OPENING-STORY-DESIGN-1.0.0',
    scope: 'HEADLESS_OPENING_PROGRESS_NOT_BAKED_NARRATIVE', saveSchemaVersion: '1.1.0',
    initialFact: 'NB_FACT_BOUND_FRIEND', sites, edges, events, encounters, investigations,
    worldTime: 'UNIMPLEMENTED_NO_TICK_FABRICATION', formLearning: 'NOT_IN_OPENING', upgradeFromPriorExecution: 'UNSUPPORTED_START_EXPLICIT_NEW_GAME' }); }
  static site(id: string) { const value = sites.find(s => s.id === id); if (!value) return necromanceFail('UNKNOWN_OPENING_SITE', '$.destinationId', 'WORLD-01', 'Unknown opening site'); return structuredClone(value); }
  static event(id: string) { const value = events.find(s => s.id === id); if (!value) return necromanceFail('UNKNOWN_OPENING_EVENT', '$.eventId', 'EVENT-02', 'Unknown opening event'); return structuredClone(value); }
  static encounter(id: string) { const value = encounters.find(s => s.id === id); if (!value) return necromanceFail('UNKNOWN_OPENING_ENCOUNTER', '$.definitionId', 'HERO-04', 'Unknown authored encounter'); return structuredClone(value); }
  static investigation(id: string) { const value = investigations.find(s => s.id === id); if (!value) return necromanceFail('UNKNOWN_OPENING_INVESTIGATION', '$.investigationId', 'EVENT-03', 'Unknown investigation'); return structuredClone(value); }
}
