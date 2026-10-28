import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { CombatSession, createActor, TelemetryEffectResolver as T1 } from '../packages/core-runtime/dist/index.js';
import { SeededPRNG, CardinalMonsterAndSoulGenerator as G, CardinalTelemetrySynthesizer as Synth } from '../packages/cardinal-engine/dist/index.js';
const rows = [], sources = [];
let battles = 0, replays = 0;
for (const account of [123,404,2026]) {
  const path = `docs/verification/reachable-party-checkpoints-${account}-campaign.json`;
  const raw = await readFile(path), data = JSON.parse(raw);
  const existingC6Slots = data.checkpoints.reduce((sum,c) => sum + [...c.party,...c.unsealedParty].reduce((n,a) => n + (a.tier1Skills??[]).filter(s=>s.skillUid.startsWith('T1_C06_')).length,0),0);
  sources.push({account,sha256:createHash('sha256').update(raw).digest('hex'),existingC6Slots,checkpoints:data.checkpoints.length});
  if (account !== 123) continue;
  for (const floor of [1,25,50,75,100]) for (const sealed of [false,true]) for (const modern of [false,true]) {
    let wins = 0, promotions = 0;
    for (let trial=0;trial<100;trial++) {
      const cp = data.checkpoints.find(c=>c.floor===floor), party = structuredClone(sealed?cp.party:cp.unsealedParty), p = party.find(a=>a.role==='PLAYER');
      T1.freeze(p,[...(p.tier1Skills??[]),Synth.synthesizeTier1('FRONT_TANK','STR',1)]);
      const s = new CombatSession(party,cp.definition,sealed?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(42,floor,trial)),undefined,undefined,{campaign:true});
      s.formation.trackFront=modern;s.formation.stance='ACTIVE_SWITCH';
      const auto = s.formation.autoShift.bind(s.formation);
      s.formation.autoShift=()=>{const was=s.formation.isFront(p);auto();if(!was&&s.formation.isFront(p))promotions++;};
      if(trial===0){for(let i=0;i<3&&!s.finished;i++)s.step();const restored=CombatSession.restore(s.snapshot());s.run();restored.run();if(JSON.stringify(restored.snapshot())!==JSON.stringify(s.snapshot()))throw new Error('Replay mismatch');replays++;}
      else s.run();
      wins+=Number(s.won);battles++;
    }
    rows.push({floor,sealed,modern,trials:100,wins,autoPromotions:promotions});
  }
}
let autoPromotionCases=0,automaticPromotions=0;
for(const modern of [false,true])for(let trial=0;trial<500;trial++){
 const party=['PLAYER','DPS','TANK','HEAL'].map(role=>createActor(role,role,10,{STR:20,VIT:20,AGI:20,DEX:20},100));
 T1.freeze(party[0],[Synth.synthesizeTier1('FRONT_TANK','STR',1)]);
 const s=new CombatSession(party,G.generateFloorEcosystem(25,42).monsters[0],2,new SeededPRNG(trial+1));s.formation.trackFront=modern;party[0].activePostDelay=20;
 if(!s.switch(party[0]))throw new Error('Diagnostic switch failed');
 const incoming=party.find(a=>a.id===s.formation.slots[0]);incoming.hp=1;incoming.hate=1e12;
 party.forEach(a=>a.waitCount=30);party[0].activePostDelay=20;s.enemy.waitCount=0;s.enemy.charging=s.enemy.definition.behaviorNodes.find(n=>!n.isTelegraphedSkill);
 s.step();if(incoming.hp!==0||!s.formation.isFront(party[0]))throw new Error('No automatic promotion');automaticPromotions++;
 const expected=modern?1+party[0].tier1Skills[0].effectValue:1;if(T1.effects(party[0]).atkMultiplier!==expected)throw new Error('Wrong promoted effect');
 if(trial<10){const restored=CombatSession.restore(s.snapshot());s.run();restored.run();if(JSON.stringify(s.snapshot())!==JSON.stringify(restored.snapshot()))throw new Error('Promotion replay mismatch');replays++;}
 autoPromotionCases++;
}
await writeFile('docs/verification/int01-front-state-audit.json',JSON.stringify({date:'2026-10-28',passed:true,scope:'Synthetic C6 rank 1 appended to reachable party, ACTIVE_SWITCH stance; diagnostics, not retuning weighted campaign targets',battles,autoPromotionCases,automaticPromotions,replays,errors:0,formationRulesetVersion:'1.1.0',sources,rows},null,2)+'\n');
console.log(JSON.stringify({battles,autoPromotionCases,automaticPromotions,replays,errors:0}));
