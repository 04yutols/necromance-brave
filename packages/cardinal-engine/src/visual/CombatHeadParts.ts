import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import type {StudioCatalog} from './CardinalPixelStudio.js';
import type {SwordPart} from './CardinalSwordStudy.js';

// Reviewed attack artwork: forward gaze and open eyes. Never infer a combat
// expression from whichever idle or hurt rig happens to exist for the role.
export const COMBAT_HEAD_SOURCES={
 DPS:{rig:'ONE_HAND',pose:'STRIKE',crop:[28,0,66,62],pivot:[37,58],outline:[[0,0],[66,0],[66,39],[57,43],[54,48],[32,48],[23,42],[0,42]]},
 TANK:{rig:'TWO_HAND',pose:'STRIKE',crop:[9,-8,66,62],pivot:[37,58],outline:[[0,0],[66,0],[66,36],[60,40],[55,48],[36,48],[29,40],[22,37],[0,37]]}
} as const;
export const COMBAT_HEAD_DIGEST=sha256(canonicalJson({version:'combat-heads-1',sources:COMBAT_HEAD_SOURCES,facing:'RIGHT',expression:'OPEN_EYES'}));

export function extractCombatHead(catalog:StudioCatalog,actor:'DPS'|'TANK'):SwordPart{
 const spec=COMBAT_HEAD_SOURCES[actor],source=catalog.actors[actor],body=source?.rigs[spec.rig]?.[spec.pose];
 if(!body)throw new Error(`Missing reviewed combat head for ${actor}`);
 const[left,top,width,height]=spec.crop,pixels:number[]=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let inside=false;for(let i=0,j=spec.outline.length-1;i<spec.outline.length;j=i++){
   const[a,b]=spec.outline[i],[c,d]=spec.outline[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  const sx=left+x,sy=top+y;pixels.push(inside&&sx>=0&&sy>=0&&sx<body.width&&sy<body.height?body.pixels[sy*body.width+sx]:0);
 }
 return{width,height,pivot:[...spec.pivot],palette:'HEAD',pixels,clothPixels:[]};
}
