import {CardinalEnemyCastTransitions,type EnemyCastTransitionRecipe} from './CardinalEnemyCastTransitions.js';
import {CardinalEnemyPresentation} from './CardinalEnemyPresentation.js';
import {combatBackground,composite} from './CombatPixels.js';
/** Isolated review composition; the transition recipe never advances combat. */
export function renderEnemyCastTransitionStudy(r:EnemyCastTransitionRecipe,time:number,react=true){
 const director=new CardinalEnemyCastTransitions(),body=director.renderFrame(r,time,react),idle=new CardinalEnemyPresentation().renderFrame(r.cast.body,'IDLE',0),scale=1,x=192-(idle.bounds.left+idle.bounds.right)/2*scale,y=248-208*scale,source:[number,number]=[x+body.emitter![0]*scale,y+body.emitter![1]*scale],effects=director.renderEffects(r,time,{width:384,height:288,source,targets:[],protectedRects:[]}),out=combatBackground(384,288,248);
 composite(out,effects.back);for(let yy=0;yy<224;yy++)for(let xx=0;xx<256;xx++){const n=(yy*256+xx)*4,dx=Math.round(x+xx),dy=Math.round(y+yy);if(body.pixels[n+3]&&dx>=0&&dx<384&&dy>=0&&dy<288){const i=(dy*384+dx)*4,a=body.pixels[n+3]/255*body.opacity;for(let c=0;c<3;c++)out.pixels[i+c]=Math.round(body.pixels[n+c]*a+out.pixels[i+c]*(1-a));out.pixels[i+3]=255;}}
 composite(out,effects.front);return{pixels:out.pixels,body,effects,source,width:384,height:288};
}
