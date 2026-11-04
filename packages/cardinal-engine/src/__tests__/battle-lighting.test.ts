import {test} from 'node:test';import assert from 'node:assert/strict';
import {CardinalBattleLighting as Lighting,type BattleLightElement} from '../index.js';
const recipe=(element:BattleLightElement)=>Lighting.recipe({sourceId:'observed/cast',element,style:'GRAND',duration:1200,impacts:[400,680],stops:[40,60]});
const layout={source:[280,270] as const,ground:[300,380] as const,scale:1,horizon:210,targets:[{ground:[120,390] as const,hits:[15,0]},{ground:[70,330] as const,hits:[0,20]}]};

test('native hit times, stops and actual per-target hits control the reflection',()=>{
 for(const element of ['FIRE','BOLT','DARK'] as const){const r=recipe(element),at=(t:number)=>Lighting.frame(r,t,layout),contacts=(t:number)=>at(t).pools.filter(p=>p.role==='CONTACT');
  assert.equal(at(0).pools.length,0);assert.equal(contacts(399).length,0);assert.equal(contacts(400).length,1);assert.deepEqual(contacts(400)[0].point,layout.targets[0].ground);assert.deepEqual(at(400).pools,at(440).pools);assert.ok(contacts(441)[0].strength<1);assert.equal(contacts(679).length,0);assert.deepEqual(contacts(680)[0].point,layout.targets[1].ground);assert.equal(at(1200).pools.length,0);
  for(const time of [399,400,441,680,740,950]){const a=at(time);assert.deepEqual(a,Lighting.frame(JSON.parse(JSON.stringify(r)),time,structuredClone(layout)));assert.ok(a.opacity<=.18);assert.ok(a.pools.length<=6);assert.ok(a.pools.every(p=>p.strength>0&&p.strength<=1));}
 }
});

test('parry, evade and missing hits never produce contact pools or extend an action',()=>{
 const r=recipe('FIRE');for(const change of [{parried:true},{evaded:true},{hits:[]}]){const frame=Lighting.frame(r,400,{...layout,targets:layout.targets.map(t=>({...t,...change}))});assert.ok(frame.pools.some(p=>p.role==='SOURCE'));assert.equal(frame.pools.filter(p=>p.role==='CONTACT').length,0);}
 for(const element of ['FIRE','BOLT','DARK'] as const){const r=recipe(element);assert.equal(Lighting.frame(r,10000,layout).pools.length,0);assert.equal(r.blend,element==='DARK'?'multiply':'screen');}
});

test('lighting recipes reject unsupported elements, invalid timing and changed profiles',()=>{
 assert.equal(Lighting.supports('NONE'),false);assert.equal(Lighting.supports('ICE'),false);const r=recipe('BOLT');const normalized=Lighting.recipe({...r,version:'other',opacity:1} as any);assert.equal(normalized.version,Lighting.version);assert.equal(normalized.opacity,r.opacity);assert.throws(()=>Lighting.recipe({...r,sourceId:42} as any));assert.throws(()=>Lighting.recipe({...r,impacts:[600,400]}));assert.throws(()=>Lighting.recipe({...r,stops:[400,40]}));assert.throws(()=>Lighting.frame({...r,opacity:1},400,layout));assert.throws(()=>Lighting.frame(r,-1,layout));assert.throws(()=>Lighting.frame(r,.5,layout));assert.throws(()=>Lighting.frame(r,400,{...layout,targets:[{ground:[0,0],hits:[-1]}]}));
 const frames=[0,400,440,680,740,1200].map(time=>Lighting.frame(r,time,layout));for(let n=frames.length-1;n>=0;n--)assert.deepEqual(Lighting.frame(r,frames[n].time,layout),frames[n]);
});
