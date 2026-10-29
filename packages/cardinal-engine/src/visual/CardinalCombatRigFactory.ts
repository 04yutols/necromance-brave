import {extractCombatHead} from './CombatHeadParts.js';
import type {StudioCatalog} from './CardinalPixelStudio.js';
import type {PixelWeapon} from './CardinalPixelPilot.js';
import type {SwordRig} from './CardinalSwordStudy.js';
export const COMBAT_LOADOUTS=[['PLAYER','SWORD_1H'],['DPS','SWORD_1H'],['PLAYER','AXE_2H'],['TANK','AXE_2H'],['PLAYER','SCYTHE'],['TANK','SCYTHE']] as const;

/** Retargets accepted part dimensions, using each role's own head and palette. */
export function createCombatRig(catalog:StudioCatalog,template:SwordRig,actor:string,weapon:PixelWeapon):SwordRig{
 const source=catalog.actors[actor];if(!source||!source.weapons.includes(weapon))throw new RangeError('Unsupported combat loadout');
 const rig=structuredClone(template);rig.binding={actor,weapon};
 if(actor!=='PLAYER'){
  rig.palette=rig.palette.map((c,i)=>{if(!i)return[0,0,0,0];const scarf=c[0]>c[1]*2&&c[0]>c[2]*1.6;let best=c,error=Infinity;for(const p of source.palette){if(!p[3]||scarf&&!(p[2]>p[0]*1.4&&p[2]>p[1]*1.1))continue;const d=(c[0]-p[0])**2+(c[1]-p[1])**2+(c[2]-p[2])**2;if(d<error){error=d;best=p;}}return[...best];});
  if(actor!=='DPS'&&actor!=='TANK')throw new RangeError('Missing reviewed combat head');
  rig.parts.HEAD=extractCombatHead(catalog,actor);rig.headPalette=structuredClone(source.palette);delete rig.secondary;
 }
 if(weapon!=='SWORD_1H'){
  const w=catalog.weapons.layers[weapon],points:{x:number;y:number;distance:number}[]=[];
  for(let y=0;y<w.height;y++)for(let x=0;x<w.width;x++){const c=catalog.weapons.palette[w.pixels[y*w.width+x]];if(c[3]&&Math.max(...c.slice(0,3))>145&&Math.max(...c.slice(0,3))-Math.min(...c.slice(0,3))<90)points.push({x,y,distance:(x-w.pivot[0])**2+(y-w.pivot[1])**2});}
  points.sort((a,b)=>b.distance-a.distance||a.y-b.y||a.x-b.x);if(!points.length)throw new Error('Weapon requires a visible cutting edge');const tip=points[0];
  rig.weapon={...structuredClone(w),tip:[tip.x,tip.y],palette:structuredClone(catalog.weapons.palette)};rig.offhand=[w.pivot[0],Math.min(w.height-1,w.pivot[1]+10)];
 }
 return rig;
}
