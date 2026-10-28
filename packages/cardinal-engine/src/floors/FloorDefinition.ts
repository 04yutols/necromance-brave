import { MASTER_PROVENANCE } from '../data/masters.js';
import { validateNarrative, type FloorNarrativeBundle } from '../text/NarrativeGovernance.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalMonsterAndSoulGenerator } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { COMBAT_RULES } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import type { SemanticFloorIntent } from './CardinalFloorPackage.js';
import { canonicalJson, sha256 } from './CanonicalDigest.js';
export interface AuthoredFloorDefinition { schemaVersion:'1.0.0'; definitionId:string; floor:number; masterDataDigest:string; authoredSeed:number; narrative:FloorNarrativeBundle; intent?:SemanticFloorIntent; }
export function createFloorDefinition(floor:number,authoredSeed:number,narrative:FloorNarrativeBundle,intent?:SemanticFloorIntent):AuthoredFloorDefinition{
 const body={schemaVersion:'1.0.0' as const,floor,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,authoredSeed,narrative:structuredClone(narrative),...(intent?{intent:structuredClone(intent)}:{})};
 const result={...body,definitionId:sha256(canonicalJson(body))};assertFloorDefinition(result);return result;
}
export function assertFloorDefinition(value:unknown):asserts value is AuthoredFloorDefinition {
 const d=value as AuthoredFloorDefinition;if(!d||typeof d!=='object'||d.schemaVersion!=='1.0.0')throw new Error('Unsupported authored floor definition');CardinalFloorScaler.assertFloor(d.floor);
 if(Object.keys(d).some(k=>!['schemaVersion','definitionId','floor','masterDataDigest','authoredSeed','narrative','intent'].includes(k)))throw new Error('Unknown floor definition field');
 if(d.masterDataDigest!==MASTER_PROVENANCE.masterDataDigest&&d.masterDataDigest!==MASTER_PROVENANCE.preWorldMasterDataDigest&&d.masterDataDigest!==MASTER_PROVENANCE.foundationMasterDataDigest)throw new Error('Unsupported floor master digest');if(!Number.isSafeInteger(d.authoredSeed)||d.authoredSeed<0||d.authoredSeed>0xffffffff)throw new Error('Invalid authored floor seed');
 if(d.narrative?.floor!==d.floor||!validateNarrative(d.floor,d.narrative,true).valid)throw new Error('Invalid floor narrative');
 if(d.intent){const i=d.intent;if(Object.keys(i).some(k=>!['floor','masterSeed','storyThemeTitle','spotNames','selectedSkeletons','subDungeonCombatRule','bossPhase2Concept'].includes(k))||i.floor!==d.floor||i.masterSeed!==undefined&&i.masterSeed!==d.authoredSeed||!Array.isArray(i.spotNames)||i.spotNames.length!==6||i.spotNames.some(s=>typeof s!=='string'||!s.trim())||!COMBAT_RULES.includes(i.subDungeonCombatRule)||typeof i.bossPhase2Concept!=='string'||!i.bossPhase2Concept.trim()||typeof i.storyThemeTitle!=='string'||!i.storyThemeTitle.trim()||!validateNarrative(d.floor,i).valid)throw new Error('Invalid semantic floor intent');
  if(!i.selectedSkeletons||Object.keys(i.selectedSkeletons).sort().join(',')!==['fieldMobs','subDungeonMob','labyrinthMob','eliteA','eliteB','subBoss','floorBoss'].sort().join(','))throw new Error('Invalid floor skeleton selection');CardinalMonsterAndSoulGenerator.generateFloorEcosystem(d.floor,d.authoredSeed,i.selectedSkeletons);
 }
 const{definitionId,...body}=d;if(typeof definitionId!=='string'||definitionId!==sha256(canonicalJson(body)))throw new Error('Floor definition identity mismatch');
}
