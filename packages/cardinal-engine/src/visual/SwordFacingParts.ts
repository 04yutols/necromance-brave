import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import type {SwordPart,SwordRig} from './CardinalSwordStudy.js';

type View='SIDE'|'BACK';
export type FacingParts=Record<View,Record<'HEAD'|'TORSO'|'HIPS',SwordPart>>;
const COLORS={hair:[124,60,44],shade:[76,44,28],light:[164,84,52],dark:[36,20,12],cloth:[28,60,60],clothLight:[44,84,84],leather:[92,52,28],edge:[148,92,44],scarf:[132,20,36]} as const;
// Clusters repaint the occluded face and chest. The rear view has hair and a
// back seam; it does not mirror eyes, chest straps or the front belt buckle.
const CLUSTERS={
 HEAD:[['shade',[[25,35],[29,33],[27,42],[24,45],[23,42]]],['light',[[29,27],[33,26],[31,34],[28,37]]],['shade',[[39,34],[42,32],[40,41],[35,46],[37,40]]],['light',[[44,29],[47,28],[45,35],[42,39]]],['shade',[[46,41],[49,37],[49,45],[43,48],[44,45]]]],
 TORSO:[['cloth',[[1,0],[35,0],[35,31],[1,31]]],['clothLight',[[17,8],[27,8],[26,28],[16,26]]],['dark',[[20,7],[22,7],[21,29],[19,29]]],['leather',[[27,1],[31,3],[12,31],[8,29]]],['edge',[[27,2],[28,3],[10,29],[9,28]]],['leather',[[3,1],[12,1],[17,7],[14,14],[4,12]]],['edge',[[3,1],[12,1],[14,4],[5,5]]],['shade',[[5,7],[14,7],[13,12],[5,12]]],['edge',[[4,5],[5,5],[6,11],[5,12]]],['dark',[[26,13],[29,13],[29,23],[25,28],[24,26]]],['clothLight',[[12,18],[15,16],[14,23],[10,26]]]],
 HIPS:[['leather',[[15,0],[26,0],[26,5],[15,5]]],['edge',[[15,1],[26,1],[26,2],[15,2]]],['dark',[[19,7],[21,7],[21,19],[18,19]]],['clothLight',[[13,8],[16,8],[14,14],[12,15]]]]
} as const;
export const SWORD_FACING_DIGEST=sha256(canonicalJson({version:'facing-parts-1',colors:COLORS,clusters:CLUSTERS,sideBoundary:48,backNose:54}));
export function makeSwordFacingParts(rig:SwordRig):FacingParts{
 const nearest=(rgb:readonly number[],pal:number[][])=>{let best=1,error=Infinity;for(let i=1;i<pal.length;i++){const d=rgb.reduce((n,c,j)=>n+(c-pal[i][j])**2,0);if(d<error){error=d;best=i;}}return best;};
 const views={} as FacingParts;
 for(const view of ['SIDE','BACK'] as const){const parts={} as FacingParts[View];
  for(const name of ['HEAD','TORSO','HIPS'] as const){const p=structuredClone(rig.parts[name]),palette=name==='HEAD'?rig.headPalette:rig.palette,original=[...p.pixels];
   const paint=(x:number,y:number,index:number)=>{const n=y*p.width+x;if(original[n]&&!(name==='HEAD'&&view==='SIDE'&&x>=48))p.pixels[n]=index;};
   if(name==='HEAD')for(let y=25;y<51;y++)for(let x=0;x<p.width;x++)if(original[y*p.width+x]){const c=palette[original[y*p.width+x]],skin=c[0]>210&&c[1]>140,eye=c[0]>220&&c[1]>220||c[0]>90&&c[1]<35;if(skin||eye){const sx=Math.max(15,Math.min(42,Math.round(17+(x-18)*.65))),sy=Math.max(10,Math.min(25,Math.round(10+(y-25)*.55))),sample=original[sy*p.width+sx],c=palette[sample];paint(x,y,c[0]>70&&c[0]<195&&c[1]>35?sample:nearest(COLORS.hair,palette));}}
   for(const[color,points]of CLUSTERS[name]){
    const index=nearest(COLORS[color],palette);for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++){
     let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const[a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}if(inside)paint(x,y,index);
    }
   }
   if(name==='HEAD'&&view==='BACK')for(let y=31;y<51;y++)for(let x=(y<40?54:y<46?51:46);x<p.width;x++)p.pixels[y*p.width+x]=0;
   p.clothPixels=p.pixels.flatMap((i,n)=>{const[r,g,b,a]=palette[i];return a&&g>r*1.35&&b>r*1.25?[n]:[];});parts[name]=p;
  }views[view]=parts;
 }return views;
}
