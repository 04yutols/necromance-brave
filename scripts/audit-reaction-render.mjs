import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {CardinalEnemySkillPresentation,CardinalEnemyCastPresentation,CardinalEnemyCastTransitions,ENEMY_SKILL_FAMILIES,enemySkillStudyRecipes} from '../packages/cardinal-engine/dist/index.js';
const stage=process.argv[2];if(!['before','after'].includes(stage))throw new Error('Use before or after');
const root=new URL('../docs/design/device-quality/reaction-cost/',import.meta.url),d=new CardinalEnemySkillPresentation(),tr=new CardinalEnemyCastTransitions(),hash=b=>createHash('sha256').update(b).digest('hex');
const records=[],elements=['FIRE','ICE','BOLT','DARK'];
for(const [familyIndex,family] of ENEMY_SKILL_FAMILIES.entries())for(const [rankIndex,rank] of ['NORMAL','ELITE'].entries())for(const scope of [0,1,2])for(const version of ['enemy-skill-1','enemy-skill-2']){
 const element=elements[(familyIndex+rankIndex+scope)%4],base=enemySkillStudyRecipes(76544,family,element,rank)[Math.min(scope,1)],cast=scope===2?new CardinalEnemyCastPresentation().recipe({seed:base.cast.body.seed,definition:{id:base.cast.body.enemyId,skeleton:family,rank,element},node:{id:base.cast.nodeId,name:base.cast.name,targetRule:base.cast.targetRule,isTelegraphedSkill:true,execution:{hitCount:3}}}):base.cast,recipe=d.fromCast(cast,version);
 for(const mode of ['HOLD','CANCEL','DEFEAT','RECOVER']){
  const transition=tr.recipe(recipe.cast,mode),input={width:384,height:320,source:[270,140],targets:[{id:'PLAYER',point:[70,240],ground:[70,285],hits:Array(recipe.cast.hitCount).fill(37),parried:false,evaded:false}],protectedRects:[[40,180,40,36],[220,10,150,80]]};
  for(const time of [0,36,96,140,190,transition.duration-1,transition.duration,transition.duration+1]){
   const effects=d.renderReactionEffects(recipe,transition,time,input),bodies=[true,false].map(react=>{const {pixels,...metadata}=d.renderReactionFrame(recipe,transition,time,react);return{react,pixels:hash(pixels),metadata};});
   records.push({family,rank,scope,version,element,mode,time,bodies,effects:{back:hash(effects.back),front:hash(effects.front)}});
  }
 }
}
const recipe=enemySkillStudyRecipes(76544,'SKEL_WYVERN','DARK','NORMAL')[1],transition=tr.recipe(recipe.cast,'HOLD'),input={width:384,height:320,source:[270,140],targets:[],protectedRects:[[40,180,40,36]]},times=[0,36,96,190,transition.duration],timings=[];
for(let round=0;round<4;round++)for(const time of times){const start=performance.now();d.renderReactionFrame(recipe,transition,time);const bodyMs=performance.now()-start,next=performance.now();d.renderReactionEffects(recipe,transition,time,input);if(round)timings.push({round,time,bodyMs,effectsMs:performance.now()-next});}
const sources={};for(const name of ['CardinalEnemyCastTransitions','CardinalEnemySkillPresentation'])sources[name]=hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url)));
const result={version:'reaction-render-audit-1',scope:'NODE_FIXED_INPUT_PREFLIGHT',records,timings,sources};
await mkdir(new URL(stage+'/',root),{recursive:true});
if(stage==='after')assert.deepEqual(JSON.parse(JSON.stringify(records)),JSON.parse(await readFile(new URL('before/engine.json',root),'utf8')).records);
await writeFile(new URL(stage+'/engine.json',root),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({stage,records:records.length,bodyFrames:records.length*2,pixelAndMetadataParity:stage==='after',meanBodyMs:timings.reduce((n,t)=>n+t.bodyMs,0)/timings.length,meanEffectsMs:timings.reduce((n,t)=>n+t.effectsMs,0)/timings.length}));
