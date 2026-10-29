import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CardinalPixelStudio,STUDIO_POSES,STUDIO_ENEMY_POSES,SeededPRNG,type StudioCatalog,type StudioRecipe } from '../index.js';
const catalog:StudioCatalog=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/catalog.json',import.meta.url),'utf8'));
const studio=new CardinalPixelStudio(catalog);
const input={seed:7,actor:'PLAYER',enemy:'SLIME',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/SLIME'} as const;
const hash=(pixels:Uint8ClampedArray)=>createHash('sha256').update(pixels).digest('hex');

test('studio supports only authored rigs and every actor pose has transparent borders and solid grips',()=>{
  let cases=0;
  for(const actor of studio.actorIds)for(const weapon of studio.supportedWeapons(actor)){
    const recipe=studio.recipe({...input,actor,weapon,subjectId:`${actor}/pixel-studio`,itemId:`studio/${weapon}`}),hashes=new Set();
    for(const pose of STUDIO_POSES){
      const pixels=studio.renderActor(recipe,pose),b=catalog.actors[actor].rigs[weapon==='SWORD_1H'?'ONE_HAND':'TWO_HAND']![pose];
      let count=0;for(let y=0;y<224;y++)for(let x=0;x<256;x++){const a=pixels[(y*256+x)*4+3];assert.ok(a===0||a===255);if(x===0||x===255||y===0||y===223)assert.equal(a,0,`${actor}/${weapon}/${pose} edge`);if(a)count++;}
      assert.ok(count>2000);assert.equal(b.y+b.height,208);for(const[x,y]of b.grips)assert.equal(pixels[(y*256+x)*4+3],255,`${actor}/${pose} grip`);
      if(b.grips.length===2){const[cos,sin]=b.rotation,dx=b.grips[1][0]-b.grips[0][0],dy=b.grips[1][1]-b.grips[0][1],w=catalog.weapons.layers[weapon];
        assert.ok(Math.abs((cos*dx+sin*dy)/1024)<1,'support hand must be on shaft axis');
        const sy=Math.round((-sin*dx+cos*dy)/1024+w.pivot[1]);assert.ok(sy>=0&&sy<w.height,'shaft must reach supporting hand');
        assert.notEqual(w.pixels[sy*w.width+w.pivot[0]],0,'support hand must grip an opaque shaft');
      }
      hashes.add(hash(pixels));cases++;
    }
    assert.equal(hashes.size,10);
  }
  assert.equal(cases,60);assert.throws(()=>studio.recipe({...input,actor:'DPS',weapon:'AXE_2H'}));assert.throws(()=>studio.recipe({...input,actor:'TANK'}));
});

test('every enemy has five distinct grounded poses without stray border pixels',()=>{
  assert.deepEqual(studio.enemyIds,['SLIME','WOLF','GOLEM']);
  for(const enemy of studio.enemyIds){
    const recipe=studio.recipe({...input,enemy,enemyId:`studio/${enemy}`}),hashes=new Set();
    for(const pose of STUDIO_ENEMY_POSES){const pixels=studio.renderEnemy(recipe,pose),b=catalog.enemies[enemy].poses[pose];assert.equal(b.y+b.height,208);hashes.add(hash(pixels));let count=0;
      for(let i=3;i<pixels.length;i+=4){if(!pixels[i])continue;count++;const n=(i-3)/4,x=n%256,y=Math.floor(n/256);assert.ok(x>0&&x<255&&y>0&&y<223);assert.equal(pixels[i],255);}
      assert.ok(count>1000);
    }
    assert.equal(hashes.size,5,enemy);
  }
});

test('motion is time-based, with ordered anticipation, impact holds and weapon-specific recovery',()=>{
  for(const[weapon,impact,duration]of [['SWORD_1H',305,640],['AXE_2H',495,1000],['SCYTHE',410,850]] as const){
    assert.equal(CardinalPixelStudio.sampleAttack(weapon,impact-1).pose,'RELEASE');assert.equal(CardinalPixelStudio.sampleAttack(weapon,impact).pose,'STRIKE');
    assert.equal(CardinalPixelStudio.sampleAttack(weapon,impact+35).pose,'STRIKE');assert.equal(CardinalPixelStudio.sampleAttack(weapon,duration-1).pose,'SETTLE');
    assert.equal(CardinalPixelStudio.sampleAttack(weapon,duration).ended,true);assert.equal(CardinalPixelStudio.sampleAttack(weapon,duration+10000).pose,'IDLE');
  }
  for(const time of [-1,.5,NaN,Infinity])assert.throws(()=>CardinalPixelStudio.sampleAttack('SWORD_1H',time));
});

test('effects have a short lifecycle, stable seeded particles and binary alpha',()=>{
  for(const weapon of studio.supportedWeapons('PLAYER')){
    const r=studio.recipe({...input,weapon,itemId:`studio/${weapon}`}),hashes=new Set();
    for(let frame=0;frame<8;frame++){const pixels=studio.renderEffect(r,frame*32);assert.ok(pixels.some((v,i)=>i%4===3&&v===255));for(let i=3;i<pixels.length;i+=4)assert.ok(pixels[i]===0||pixels[i]===255);hashes.add(hash(pixels));}
    assert.equal(hashes.size,8);assert.ok(studio.renderEffect(r,-1).every(v=>v===0));assert.ok(studio.renderEffect(r,256).every(v=>v===0));
  }
});

test('recipe replay and scrubbing are independent of render order, cache mutation and gameplay PRNG',()=>{
  const r=studio.recipe(input),saved=JSON.parse(JSON.stringify(r)) as StudioRecipe,rng=new SeededPRNG(123),before=rng.getState(),first=studio.renderScene(r,340).pixels;
  studio.renderScene(r,900);studio.renderScene(r,0);assert.equal(hash(studio.renderScene(saved,340).pixels),hash(first));assert.equal(rng.getState(),before);
  const actor=studio.renderActor(r,'IDLE'),actorHash=hash(actor);actor.fill(0);assert.equal(hash(studio.renderActor(r,'IDLE')),actorHash);
  const fx=studio.renderEffect(r,64),fxHash=hash(fx);fx.fill(0);assert.equal(hash(studio.renderEffect(r,64)),fxHash);
  const enemy=studio.renderEnemy(r,'IDLE'),enemyHash=hash(enemy);enemy.fill(0);assert.equal(hash(studio.renderEnemy(r,'IDLE')),enemyHash);
  const other=studio.recipe({...input,enemy:'GOLEM',enemyId:'other'});assert.equal(hash(studio.renderActor(r,'GUARD')),hash(studio.renderActor(other,'GUARD')));
  assert.notEqual(hash(studio.renderScene(r,340,true).pixels),hash(studio.renderScene(r,340,false).pixels));
  assert.equal(studio.renderScene(r,305).enemyPose,'HURT');assert.equal(studio.renderScene(r,500).enemyPose,'RECOVER');
});

test('curated cloth changes leave the head and gripping gloves unchanged',()=>{
  for(const actor of studio.actorIds){const weapon=studio.supportedWeapons(actor)[0],variants=new Map<number,StudioRecipe>();
    for(let seed=0;seed<100&&variants.size<3;seed++){const r=studio.recipe({...input,actor,weapon,seed,itemId:`studio/${weapon}`});if(r.gem===0)variants.set(r.cloth,r);}
    assert.equal(variants.size,3);const b=catalog.actors[actor].rigs[weapon==='SWORD_1H'?'ONE_HAND':'TWO_HAND']!.IDLE,pixels=Array.from(variants.values()).map(r=>studio.renderActor(r,'IDLE'));
    assert.ok(b.clothPixels.length>0);
    for(let y=b.y;y<b.y+Math.floor(b.height*.4);y++)for(let x=b.x;x<b.x+b.width;x++){const i=(y*256+x)*4;assert.deepEqual(pixels[0].slice(i,i+4),pixels[1].slice(i,i+4));assert.deepEqual(pixels[1].slice(i,i+4),pixels[2].slice(i,i+4));}
    for(const[hx,hy,hw,hh]of b.overlays)for(let y=hy;y<hy+hh;y++)for(let x=hx;x<hx+hw;x++)assert.ok(!b.clothPixels.includes(y*b.width+x));
    assert.equal(new Set(pixels.map(hash)).size,3);
  }
});

test('stale recipes and malformed or externally mutated catalogs cannot silently alter output',()=>{
  const source=structuredClone(catalog),engine=new CardinalPixelStudio(source),r=engine.recipe(input),before=hash(engine.renderActor(r,'IDLE'));
  source.actors.PLAYER.rigs.ONE_HAND!.IDLE.pixels.fill(0);assert.equal(hash(engine.renderActor(r,'IDLE')),before);
  assert.throws(()=>engine.renderActor({...r,catalogDigest:'stale'},'IDLE'),/match/);assert.throws(()=>engine.renderActor({...r,version:'old'} as never,'IDLE'),/match/);
  const changed=structuredClone(catalog);changed.weapons.palette[1][0]^=1;assert.throws(()=>new CardinalPixelStudio(changed).renderActor(r,'IDLE'),/match/);
  const broken=structuredClone(catalog);broken.actors.TANK.rigs.TWO_HAND!.GUARD.grips.pop();assert.throws(()=>new CardinalPixelStudio(broken),/anchor/);
  assert.throws(()=>engine.recipe({...input,seed:-1}));assert.throws(()=>engine.recipe({...input,enemy:'__proto__'}));assert.throws(()=>engine.renderEnemy(r,'FLY' as never));
});
