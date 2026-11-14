import {NecromanceEquipmentRules as Equipment,NecromanceRules,NecromanceOpeningRules,NecromanceExecutionRules as Execution,NecromanceAuthoring,CardinalVisualGenerator,SeededPRNG,SyllableNameGenerator,CardinalPixelStudio,renderEnemyFrame,executionTuning} from '../../../../packages/cardinal-engine/dist/index.js';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {encodePixelApng} from '../../../../scripts/lib/pixel-apng.mjs';

// Display-only fixtures. No Runtime command, SaveStore, codec or authoring pack is created.
export async function createMockupData(root){
  const growth={hero:{level:3,xp:0},necromancy:{level:2,xp:0}};
  const starter=Equipment.starterSet('WF05_DISPLAY_ONLY',1),current=starter.items.find(i=>i.slot==='WEAPON');
  const candidate=Equipment.buildItem({id:'WF05_CANDIDATE',slot:'WEAPON',archetype:'WARDEN',rarity:'RARE',depth:2,plusLevel:1});
  const hero=Equipment.heroStats18(growth,starter.items);
  const compared=Equipment.heroStats18(growth,starter.items.map(i=>i.slot==='WEAPON'?candidate:i));
  const upgraded=Equipment.buildItem({...candidate,plusLevel:Equipment.upgradeCost(candidate).nextPlusLevel});
  const upgradedHero=Equipment.heroStats18(growth,starter.items.map(i=>i.slot==='WEAPON'?upgraded:i));
  const enemy=Execution.encounter(1,'NRS_WOLF','NORMAL');
  const damage=Execution.damage(enemy.atk,hero.pdef,10000);
  const abilities=NecromanceAuthoring.resources().abilities.entries;
  const skills=['NRA_HERO_ATTACK','NRA_HERO_DEFEND','NRA_HERO_BREAK','NRA_BIND','NRA_PURSUIT','NRA_RESONANCE'].map(id=>{
    const rule=NecromanceRules.ability(id),entry=abilities.find(e=>e.abilityId===id);
    return {id,name:entry.name,description:entry.description,sp:rule.spCost,wait:Execution.wait(rule.nextWait,hero.agi),source:rule.source};
  });
  const owned=Array.from({length:12},(_,i)=>{
    const speciesId=['NRS_WOLF','NRS_SHELL','NRS_WISP'][i%3],id='WF05_INDIVIDUAL_'+String(i+1).padStart(2,'0');
    const stats=Equipment.undeadStats18(speciesId,2,2,hero);
    return {id,coreId:'WF05_CORE_'+i,speciesId,name:SyllableNameGenerator.generateCharacterName(new SeededPRNG(7300+i)),species:NecromanceRules.species(speciesId).skeletonDefinition.nameJa,level:2,stats:stats.stats18,state:i===4?'DISPERSED':i===0?'DEPLOYED':'RESERVE'};
  });
  const artSource=await readFile(root+'/packages/ui-client/src/renderer/BlackIronArt.ts','utf8');
  const art=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(artSource)).toString('base64'));
  const weaponSvg=item=>{const id='w'+item.id.replace(/[^A-Za-z0-9]/g,''),recipe=CardinalVisualGenerator.weapon('SWORD_1H',item.depth,7,item.id,item.rarity);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 280" role="img" aria-label="${item.name}">${art.ironDefs(id,recipe.aura,recipe.cloth)}${art.ironWeapon(recipe,id)}</svg>`;};
  const catalog=JSON.parse(await readFile(root+'/packages/ui-client/public/pixel-studio/catalog.json','utf8')),studio=new CardinalPixelStudio(catalog);
  const scene=studio.recipe({seed:7,actor:'PLAYER',weapon:'SWORD_1H',enemy:'WOLF',subjectId:'WF05_DISPLAY_HERO',itemId:current.id,enemyId:'WF05_DISPLAY_ENEMY'});
  const trim=(pixels,width=256,height=224)=>{
    let l=width,t=height,r=-1,b=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
    if(r<l)throw Error('Empty native render');
    const w=r-l+1,h=b-t+1,crop=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++)crop.set(pixels.subarray(((t+y)*width+l)*4,((t+y)*width+r+1)*4),y*w*4);
    return 'data:image/png;base64,'+encodePixelApng(w,h,[crop]).toString('base64');
  };
  const shell=renderEnemyFrame('INSECT','IDLE',200,2),wisp=renderEnemyFrame('WRAITH','IDLE',200,0);
  const narrative=JSON.parse(await readFile(root+'/docs/specs/necromance_story_intent.json','utf8'));
  const text=narrative.scenes.find(s=>s.id==='NBO_TEXT_BEGIN');
  // These are declared knowledge examples for visual review, not Runtime projections or saves.
  const opening=NecromanceOpeningRules.snapshot();
  const mapExamples={
    HUB:{current:'B0',visited:['B0'],facts:['NBO_PURPOSE']},
    FIELD_UNSURVEYED:{current:'D1_STREET',visited:['B0','D1_ENTRY','D1_SAFE','D1_STREET'],facts:['NBO_PURPOSE','NBO_BODY_DECIDED','NBO_SAFE_REGISTERED']},
    FIELD_SURVEYED:{current:'D1_STREET',visited:['B0','D1_ENTRY','D1_SAFE','D1_STREET'],facts:['NBO_PURPOSE','NBO_BODY_DECIDED','NBO_SAFE_REGISTERED','NBO_STREET_SURVEYED']},
  };
  const maps=Object.fromEntries(Object.entries(mapExamples).map(([id,e])=>{
    const edges=opening.edges.filter(edge=>e.facts.includes(edge.requiresFact));
    const visible=new Set([e.current,...edges.flatMap(edge=>[edge.a,edge.b])]);
    return [id,{...e,nodes:opening.sites.filter(site=>visible.has(site.id)),edges,source:opening.version,scope:'DECLARED_DISPLAY_KNOWLEDGE_EXAMPLE_NOT_SAVE_OR_RUNTIME_PROJECTION'}];
  }));
  return {
    scope:'STATIC_UI_DISPLAY_FIXTURE_NOT_SAVE_OR_REACHED_GAME_PROGRESS',rulesetVersion:null,normalSaveCreated:false,commandExecution:false,
    numericSources:{equipment:Equipment.version,foundation:NecromanceRules.version,encounter:'NecromanceExecutionRules.encounter',wait:'NecromanceExecutionRules.wait',damage:'NecromanceExecutionRules.damage'},
    assumptions:['成長/所持/習得/装着/資源を想定した独立の表示スナップショット','画像の武器は静止造形案。実装備との部品接続は未制作','戦闘/報酬/到達/事件を実行・認証しない'],
    maps,openingInvestigation:NecromanceOpeningRules.investigation('SURVEY_STREET'),
    growth,hero,resources:{hp:hero.maxHp-damage,sp:hero.maxSp-NecromanceRules.ability('NRA_BIND').spCost},enemy:{...enemy,hp:enemy.maxHp,damageSample:damage},
    owned,current,candidate,comparison:{before:hero,after:compared,upgraded:upgradedHero},upgrade:Equipment.upgradeCost(candidate),dismantle:Equipment.dismantleValue(candidate),
    wallet:{col:Equipment.upgradeCost(candidate).col+enemy.col,remnants:3},rewardSample:{xp:enemy.xp,col:enemy.col,acquiredSpeciesId:'NRS_WOLF',materialAlternative:executionTuning.materialPerBody},
    skills,weaponArt:{current:weaponSvg(current),candidate:weaponSvg(candidate)},nativeArt:{enemy:trim(studio.renderEnemy(scene,'IDLE')),shell:trim(shell.pixels,shell.width,shell.height),wisp:trim(wisp.pixels,wisp.width,wisp.height)},
    story:{sceneId:text.id,title:text.title,lines:text.lines.filter(l=>['PROTAGONIST','COMPANION_SOUL'].includes(l.speaker))},
  };
}
