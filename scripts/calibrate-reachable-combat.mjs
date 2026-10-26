import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { CardinalReachableCombatRules as Rules, SeededPRNG, MASTER_PROVENANCE } from '../packages/cardinal-engine/dist/index.js';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { assessReachableScenario as run } from './lib/reachable-scenario.mjs';
import {weightedGrowthProfiles} from './lib/reachable-growth-weights.mjs';
requireMasterIntegrity();
const sourcePath = 'docs/verification/reachable-party-checkpoints-123.json';
const raw = await readFile(sourcePath, 'utf8'), source = JSON.parse(raw);
const accounts=[123,404,2026], sources=await Promise.all(accounts.map(async account=>{const path=`docs/verification/reachable-party-checkpoints-${account}.json`,raw=await readFile(path,'utf8');return{account,path,raw,data:JSON.parse(raw)};}));
if(sources.some(s=>!s.data.separatePreSealParties))throw new Error('Separate real pre-seal parties required for each account');
if (!source.separatePreSealParties) throw new Error('Separate earned pre-seal and post-seal parties required');
const from = Number(process.env.CALIBRATE_FROM ?? 1), to = Number(process.env.CALIBRATE_TO ?? 100);
if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || from > to || to > 100) throw new Error('Invalid calibration range');
const rows = [], cache = new Map(), warmRows=new Map();
for(const path of ['docs/verification/reachable-calibration-1-50.json','docs/verification/reachable-calibration-51-100.json'])try{for(const row of JSON.parse(await readFile(path)).rows)warmRows.set(row.floor,row);}catch(error){if(error.code!=='ENOENT')throw error;}
function assess(cp, sealed, p, n = 128) {
  const key = JSON.stringify([cp.floor, sealed, p, n]);
  if (!cache.has(key)) {
    const results=sources.map(s=>({account:s.account,...run(s.data.checkpoints[cp.floor-1],sealed,p,n)}));
    const sum=key=>results.reduce((v,r)=>v+r[key],0);
    const grades=weightedGrowthProfiles(cp.floor,sealed,sources.map(s=>({account:s.account,party:sealed?s.data.checkpoints[cp.floor-1].party:s.data.checkpoints[cp.floor-1].unsealedParty})));
    for(const result of results)result.growth=grades.find(g=>g.account===result.account);
    cache.set(key,{...p,trials:n*results.length,wins:sum('wins'),winRate:results.reduce((v,r)=>v+r.winRate*r.growth.weight,0),oneShots:sum('oneShots'),errors:sum('errors'),averageCounts:sum('averageCounts')/results.length,perAccount:results});
  }
  return cache.get(key);
}
const score = (r, target) => Math.abs(r.winRate - target) + (r.errors ? 10 : 0);
const profile = r => ({openingPartyWaitCounts:r.openingPartyWaitCounts??0,damageBps:r.damageBps, waitBps:r.waitBps, frontPressureWeight:r.frontPressureWeight ?? 0, gimmickWeightBps:r.gimmickWeightBps ?? 10000, frontPressureDamageBps:r.frontPressureDamageBps ?? 6000});
function fit(cp, sealed, p, n = 128, range = 3) {
  const target = sealed ? .825 : .225;
  let low = Math.max(1, Math.floor(p.damageBps / range)), high = Math.min(1000000, Math.ceil(p.damageBps * range)), best = assess(cp, sealed, p, n);
  for (let step = 0; step < 16 && low <= high; step++) {
    const damageBps = Math.round((low + high) / 2), r = assess(cp, sealed, {...p, damageBps}, n);
    if (score(r, target) < score(best, target)) best = r;
    if (score(best, target) < .012) break;
    if (r.winRate > target) low = damageBps + 1; else high = damageBps - 1;
  }
  return best;
}
for (const cp of source.checkpoints.filter(c => c.floor >= from && c.floor <= to)) {
  const row = {floor:cp.floor};
  for (const sealed of [false, true]) {
    const target = sealed ? .825 : .225, key = sealed ? 'sealed' : 'unsealed', base = profile(warmRows.get(cp.floor)?.[key]??Rules.profile(cp.floor, sealed));
    let best = assess(cp, sealed, base, 512);
    if (score(best, target) > .03) {
      const candidates = [fit(cp, sealed, base)];
      for (const factor of [.8, 1.25, .5, 2, .2, 5]) {
        if (score(candidates[0], target) < .015) break;
        const r = fit(cp, sealed, {...base, waitBps:Math.max(1, Math.round(base.waitBps * factor))});
        candidates.push(r); candidates.sort((a,b) => score(a,target)-score(b,target));
      }
      for (const r of candidates.slice(0, 3)) {
        const measured = assess(cp, sealed, profile(r), 512);
        if (score(measured, target) < score(best, target)) best = measured;
      }
      const refined = fit(cp, sealed, profile(best), 512, 1.3);
      if (score(refined, target) < score(best, target)) best = refined;
    }
    if (score(best,target) > .035) {
      for (const openingPartyWaitCounts of [1,2,3,4]) {
        const r=fit(cp,sealed,{...profile(best),openingPartyWaitCounts},128,4);
        const measured=assess(cp,sealed,profile(r),512);
        if(score(measured,target)<score(best,target))best=measured;
        if(score(best,target)<.02)break;
      }
      const r=fit(cp,sealed,profile(best),512,1.4);if(score(r,target)<score(best,target))best=r;
    }
    // A deterministic joint search handles non-monotonic status and phase transitions.
    if (score(best, target) > .035) {
      const rng = new SeededPRNG(9917 + cp.floor * 71 + Number(sealed)), candidates = [];
      for (let i = 0; i < 180; i++) {
        const log = (lo, hi) => Math.exp(Math.log(lo) + rng.nextFloat() * Math.log(hi / lo));
        candidates.push(assess(cp, sealed, {openingPartyWaitCounts:i%5,damageBps:Math.max(1,Math.round(base.damageBps*log(.1,3))), waitBps:Math.max(1,Math.round(base.waitBps*log(.1,4))), frontPressureWeight:i%3===0?0:rng.nextInt(1,1000), gimmickWeightBps:Math.round(log(100,1000000)), frontPressureDamageBps:rng.nextInt(3000,20000)}, 96));
      }
      for (const r of candidates.sort((a,b)=>score(a,target)-score(b,target)).slice(0,12)) {
        const measured = assess(cp, sealed, profile(r), 512);
        if (score(measured,target)<score(best,target)) best=measured;
      }
      const refined = fit(cp,sealed,profile(best),512,1.3);
      if (score(refined,target)<score(best,target)) best=refined;
    }
    row[key] = profile(best); row[key+'Measurement'] = best;
  }
  rows.push(row);
  console.log(JSON.stringify({floor:cp.floor,unsealed:row.unsealedMeasurement.winRate,sealed:row.sealedMeasurement.winRate,oneShots:row.unsealedMeasurement.oneShots+row.sealedMeasurement.oneShots}));
  await writeFile(`docs/verification/reachable-calibration-${from}-${to}.json`, JSON.stringify({accounts,aggregation:'GROWTH_WEIGHTED_REAL_REACHABLE_PATHS',growthWeights:Rules.rules.auditGrowthWeights,sources:sources.map(s=>({account:s.account,path:s.path,sha256:createHash('sha256').update(s.raw).digest('hex'),masterDataDigest:s.data.masterDataDigest})),sourcePath,sourceSha256:createHash('sha256').update(raw).digest('hex'),sourceMasterDataDigest:source.masterDataDigest,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,trainingSeed:42,oneShotPolicy:'DIAGNOSTIC_ONLY_FRONT_TANK_EXPECTED',trials:512,rows,evaluations:cache.size},null,2)+'\n');
}
const failures = rows.flatMap(r=>['unsealed','sealed'].filter(k=>r[k+'Measurement'].errors || r[k+'Measurement'].winRate<(k==='sealed'?.75:.15) || r[k+'Measurement'].winRate>(k==='sealed'?.9:.3)).map(mode=>({floor:r.floor,mode})));
console.log(JSON.stringify({scenarios:rows.length*2,failures})); if(failures.length)process.exitCode=1;
