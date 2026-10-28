import { CardinalFloorPackage } from './CardinalFloorPackage.js';
import { assertFloorDefinition, type AuthoredFloorDefinition } from './FloorDefinition.js';
import { CardinalMonsterAndSoulGenerator } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { canonicalJson } from './CanonicalDigest.js';
export class AuthoredFloorResolver {
 public static fromPackage(raw:unknown):AuthoredFloorDefinition{
  const p=raw as ReturnType<typeof CardinalFloorPackage.bakeFloorPackage>;if(!p||p.schemaVersion!=='2.16.0')throw new Error('Unsupported floor package version');assertFloorDefinition(p.floorDefinition);
  const d=p.floorDefinition,expected=CardinalFloorPackage.bakeFloorPackage(d.floor,d.narrative,d.authoredSeed,d.intent);
  expected.floorDefinition=structuredClone(d);expected.masterDataDigest=d.masterDataDigest;
  if(canonicalJson(p)!==canonicalJson(expected))throw new Error('Floor package differs from canonical definitions');return structuredClone(d);
 }
 public static validate(definitions:unknown):asserts definitions is AuthoredFloorDefinition[]|undefined{
  if(definitions===undefined)return;if(!Array.isArray(definitions)||definitions.length>100)throw new Error('Invalid floor definition collection');const floors=new Set<number>();for(const d of definitions){assertFloorDefinition(d);if(floors.has(d.floor))throw new Error('Duplicate authored floor');floors.add(d.floor);}
 }
 public static ecosystem(floor:number,seed:number,definition?:AuthoredFloorDefinition){
  if(!definition)return CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,seed);assertFloorDefinition(definition);if(definition.floor!==floor)throw new Error('Floor definition mismatch');return definition.intent?CardinalFloorPackage.semanticEcosystem({...definition.intent,masterSeed:seed}):CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,seed);
 }
}
