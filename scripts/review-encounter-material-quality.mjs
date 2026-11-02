import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
const root='docs/design/encounter-material-quality',rows=[];
const recipes=r=>Array.isArray(r.recipes)?{0:r.recipes}:r.recipes;
const overlaps=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
for(const kind of ['kobold','wraith','plant','drake','boss_shield','boss_blade'])for(const width of [390,320]){
 const name=`${kind}-${width}`,before=JSON.parse(await readFile(`${root}/before/${name}.json`)),after=JSON.parse(await readFile(`${root}/after/${name}.json`));
 const initialMatch=isDeepStrictEqual(before.initial,after.initial),outcomeMatch=isDeepStrictEqual(before.expected,after.expected),recipesMatch=isDeepStrictEqual(recipes(before),recipes(after)),stepsMatch=before.steps?isDeepStrictEqual(before.steps,after.steps):isDeepStrictEqual(before.batch,after.batch);
 assert.ok(initialMatch&&outcomeMatch&&recipesMatch&&stepsMatch,`${name}: replay identity or combat outcome differs`);
 for(const frame of after.frames)for(const label of frame.labels){assert.ok(!frame.protected.some(r=>overlaps(label,r)),`${name}: number overlaps a protected area`);if(frame.enemyFace)assert.ok(!overlaps(label,frame.enemyFace),`${name}: number overlaps the enemy face`);}
 const row={name,initialMatch,outcomeMatch,recipesMatch,stepsMatch,unprotectedBefore:before.checks.filter(c=>!c.covered).length,unprotectedAfter:after.checks.filter(c=>!c.covered).length,steps:after.steps.length,events:after.steps.reduce((n,s)=>n+(s.batch?.events.length??0),0)};assert.equal(row.unprotectedAfter,0,`${name}: moving face not protected`);rows.push(row);
}
const summary={version:'encounter-material-review-1',readability:'battle-face-protection-1',rows,unprotectedBefore:rows.reduce((n,r)=>n+r.unprotectedBefore,0),unprotectedAfter:rows.reduce((n,r)=>n+r.unprotectedAfter,0)};
await writeFile(`${root}/SUMMARY.json`,JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({cases:rows.length,steps:rows.reduce((n,r)=>n+r.steps,0),events:rows.reduce((n,r)=>n+r.events,0),unprotectedBefore:summary.unprotectedBefore,unprotectedAfter:summary.unprotectedAfter}));
