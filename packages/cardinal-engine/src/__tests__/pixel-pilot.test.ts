import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CardinalPixelPilot, PIXEL_POSES, PIXEL_WEAPONS, SeededPRNG, type PixelCatalog, type PixelRecipe } from '../index.js';
const catalog: PixelCatalog = JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-pilot/catalog.json',import.meta.url),'utf8'));
const engine = new CardinalPixelPilot(catalog);
const input = {seed:7,subjectId:'PLAYER/pixel-pilot',itemId:'pilot/SWORD_1H',pose:'IDLE',weapon:'SWORD_1H'} as const;
const hash = (r: PixelRecipe) => createHash('sha256').update(engine.render(r)).digest('hex');

test('pixel recipes survive JSON and do not advance gameplay PRNG',()=>{
  const rng = new SeededPRNG(7), before = rng.getState(), recipe=engine.recipe(input);
  assert.equal(hash(recipe),hash(JSON.parse(JSON.stringify(recipe))));
  assert.equal(rng.getState(),before);
  const cloth=recipe.cloth;
  for(const weapon of PIXEL_WEAPONS)for(const pose of PIXEL_POSES)assert.equal(engine.recipe({...input,weapon,pose,itemId:`pilot/${weapon}`}).cloth,cloth);
});

test('all eighteen combinations have planted feet, binary transparency, and no clipped canvas edges',()=>{
  const hashes=new Set<string>();
  for(const weapon of PIXEL_WEAPONS)for(const pose of PIXEL_POSES){
    const recipe=engine.recipe({...input,weapon,pose,itemId:`pilot/${weapon}`}),pixels=engine.render(recipe),body=catalog.bodies[pose];
    assert.equal(body.y+body.height,catalog.ground);
    let count=0;
    for(let y=0;y<192;y++)for(let x=0;x<224;x++){
      const alpha=pixels[(y*224+x)*4+3];assert.ok(alpha===0||alpha===255);
      if(x===0||y===0||x===223||y===191)assert.equal(alpha,0,`${weapon}/${pose} edge`);
      if(alpha)count++;
    }
    assert.ok(count>2000);hashes.add(hash(recipe));
    const [gx,gy]=body.grip;
    assert.ok(pixels[(gy*224+gx)*4+3]>0,`${weapon}/${pose} empty grip`);
  }
  assert.equal(hashes.size,18);
});

test('asset changes invalidate saved recipes and caller mutations cannot alter the catalog',()=>{
  const original=structuredClone(catalog), pilot=new CardinalPixelPilot(original), recipe=pilot.recipe(input),before=pilot.render(recipe);
  original.bodies.IDLE.pixels.fill(0);assert.deepEqual(pilot.render(recipe),before);
  const changed=structuredClone(catalog);changed.palette[1][0]^=1;
  assert.throws(()=>new CardinalPixelPilot(changed).render(recipe),/match/);
  assert.throws(()=>engine.render({...recipe,cloth:(recipe.cloth+1)%3}),/match/);
  assert.throws(()=>engine.render({...recipe,version:'future'} as never),/match/);
});

test('unsupported inputs and malformed parts fail instead of silently substituting sprites',()=>{
  for(const seed of [-1,NaN,1.5,0x100000000])assert.throws(()=>engine.recipe({...input,seed}));
  assert.throws(()=>engine.recipe({...input,weapon:'RAPIER'} as never));
  assert.throws(()=>engine.recipe({...input,pose:'RUN'} as never));
  assert.throws(()=>engine.recipe({...input,subjectId:''}));
  const broken=structuredClone(catalog);broken.bodies.GUARD.grip=[999,0];assert.throws(()=>new CardinalPixelPilot(broken),/anchor/);
  const missing=structuredClone(catalog);missing.weapons.SCYTHE.pixels.pop();assert.throws(()=>new CardinalPixelPilot(missing),/layer/);
});
