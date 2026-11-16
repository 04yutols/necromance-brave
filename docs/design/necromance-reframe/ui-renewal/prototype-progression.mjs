import {NecromanceRules as Rules,NecromanceAuthoring,necromanceCombatTuning} from '../../../../packages/cardinal-engine/dist/index.js';
import {projectNecromanceStory,necromanceLessons} from '../../../../packages/core-runtime/dist/index.js';
import {objective,completedObjectives} from '../../../../packages/ui-client/src/necromance/OpeningChoices.ts';

const catalog=new Map(NecromanceAuthoring.resources().abilities.entries.map(a=>[a.abilityId,a]));
const basics=['NRA_HERO_ATTACK','NRA_HERO_DEFEND'];
const ability=id=>{const a=Rules.ability(id),p=catalog.get(id);return {id,name:p?.name||id,description:p?.description||'',source:a.source,sp:a.spCost,requiredCore:a.requiredCore,requiredForm:a.requiredForm,user:a.user};};
export function changePrototypeLoadout(draft,slot,id) {
  const next=structuredClone(draft);
  if(slot==='hero'){
    if(id===null)next.hero=[];
    else if(next.hero.includes(id))next.hero=next.hero.filter(x=>x!==id);
    else {if(next.hero.length>=2)throw Error('INVALID_LOADOUT');next.hero.push(id);}
  }else if(slot==='necromancy'||slot==='free')next[slot]=id;
  else throw Error('INVALID_SLOT_SOURCE');
  return next;
}
export function projectPrototypeProgression(game,draft,available) {
  const story=projectNecromanceStory(game,'HISTORY'),entry=story.entries.find(e=>e.entryId===story.cursor?.entryId);
  const training=game.progression.training,learned=training.learned.map(ability),activeDraft=structuredClone(draft||training.loadout);
  const growth={learned,loadout:structuredClone(training.loadout),draft:activeDraft,minimumLevel:necromanceCombatTuning.learnedMinimumLevel,choices:{},lessons:[],saveReason:null,changed:JSON.stringify(activeDraft)!==JSON.stringify(training.loadout)};
  if(draft){
    growth.lessons=Object.entries(necromanceLessons).map(([id,ids])=>({id,abilities:ids.map(ability),learned:ids.every(id=>training.learned.includes(id)),reason:available({kind:'TRAIN',lessonId:id})}));
    for(const slot of ['hero','necromancy','free'])growth.choices[slot]=learned.filter(a=>!basics.includes(a.id)&&a.user==='PROTAGONIST'&&a.requiredForm==='ANY'&&(slot==='hero'?a.source==='HERO':slot==='necromancy'?a.source==='NECROMANCY':['HERO','NECROMANCY','WEAPON','RESONANCE'].includes(a.source))).map(a=>{
      let candidate,reason;
      try{candidate=changePrototypeLoadout(activeDraft,slot,a.id);reason=available({kind:'PREPARE_TACTICS',loadout:candidate,policies:{}});}catch(e){reason=e.message;}
      return {...a,selected:slot==='hero'?activeDraft.hero.includes(a.id):activeDraft[slot]===a.id,reason};
    });
    growth.saveReason=available({kind:'PREPARE_TACTICS',loadout:activeDraft,policies:{}});
  }
  return {journal:{objective:objective(game),completed:completedObjectives(game),story},reading:entry&&story.cursor?{entry,page:entry.pages[story.cursor.pageIndex],last:story.cursor.pageIndex+1===entry.pages.length}:null,growth};
}
