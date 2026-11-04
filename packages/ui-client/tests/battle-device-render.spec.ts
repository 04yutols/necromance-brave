import {test,expect} from '@playwright/test';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const stage=process.env.RENDER_STAGE??'after';
if(!['before','after'].includes(stage))throw new Error('Invalid RENDER_STAGE');
const root=process.env.RENDER_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/render-cost/',import.meta.url));
const baselineRoot=process.env.RENDER_BASELINE_DIR??root+'before/';
const enemies=['SKEL_WRAITH','SKEL_PLANT','SKEL_WYVERN','SKEL_DRAKE','SKEL_DEMON'];

for(const enemy of ['SKEL_WRAITH','SKEL_WYVERN','SKEL_DEMON'])test(`render CPU diagnostic ${enemy}`,async({page,browserName})=>{
 test.setTimeout(90000);await mkdir(`${root}${stage}`,{recursive:true});
 await page.goto('/battle-device-lab.html');await page.locator('#enemy').selectOption(enemy);await page.locator('#profile').check();await page.locator('#start').click();
 await expect(page.locator('#status')).toContainText('計測が完了',{timeout:60000});
 const report=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));
 expect(report.config.profile).toBe(true);const trial=report.trials[0];expect(trial.outcomeMatches&&trial.cleanup).toBe(true);
 expect(trial.renderProfile.truncated).toBe(false);expect(trial.renderProfile.samples.length).toBeGreaterThan(3);
 expect(new Set(trial.renderProfile.samples.map((s:any)=>s.index))).toEqual(new Set([0,1,2]));
 for(const sample of trial.renderProfile.samples){expect(sample.totalMs).toBeGreaterThanOrEqual(0);for(const value of Object.values(sample.work))expect(value).toBeGreaterThanOrEqual(0);}
 expect(trial.samples.every((s:any)=>Number.isInteger(s.index)&&s.actorId&&Number.isFinite(s.time))).toBe(true);
 await writeFile(`${root}${stage}/${browserName}-${enemy}-cpu.json`,JSON.stringify(report,null,2)+'\n');
});

for(const [width,height] of [[390,844],[320,568]])for(const enemy of enemies)test(`fixed render ${enemy} ${width}`,async({page,browserName})=>{
 test.setTimeout(120000);await mkdir(`${root}${stage}`,{recursive:true});
 await page.clock.install({time:new Date('2026-11-02T00:00:00Z')});await page.clock.pauseAt(new Date('2026-11-02T00:00:01Z'));
 await page.setViewportSize({width,height});await page.goto(`/battle-flow-lab.html?probe=1&enemy=${enemy}`);
 const host=page.locator('[data-battle-scene]');await expect(host).toHaveAttribute('data-ready','true');await page.locator('#flow-play').evaluate(el=>(el as HTMLButtonElement).click());await expect(host).toHaveAttribute('data-playing','true');
 const baseline=stage==='after'&&browserName==='chromium'?JSON.parse(await readFile(`${baselineRoot}${browserName}-${enemy}-${width}-fixed.json`,'utf8')):undefined;
 const plans=JSON.parse((await host.getAttribute('data-playback-plan'))!),frames=[];
 for(let index=0;index<3;index++){
  for(let n=0;n<240&&Number(await host.getAttribute('data-playback-index'))!==index;n++)await page.clock.runFor(16);
  const target=baseline?Number(baseline.frames[index].time):Math.ceil((plans[index].impacts[0]+16)/16)*16;
  for(let n=0;n<240&&Number(await host.getAttribute('data-playback-time'))<target;n++)await page.clock.runFor(16);
  expect(Number(await host.getAttribute('data-playback-time'))).toBe(target);
  expect(await host.getAttribute('data-playback-index')).toBe(String(index));
  const capture=await host.evaluate(h=>{const d=(h as HTMLElement).dataset,c=h.querySelector('canvas')!;return{png:c.toDataURL(),pose:d.actorPose??null,anchors:d.castAnchors??null,contact:d.castIncomingContact??null,time:d.playbackTime,index:d.playbackIndex,hp:[...document.querySelectorAll('[data-party-hp],[data-party-sp],[data-enemy-hp]')].map(e=>e.textContent),rects:d.protectedRects,labels:d.damageLabels,light:d.environmentLight};});
  const {png,...data}=capture,bytes=Buffer.from(png.split(',')[1],'base64'),name=`${browserName}-${enemy}-${width}-${index}`;
  const frame={...data,sha256:createHash('sha256').update(bytes).digest('hex')};frames.push(frame);
  await writeFile(`${root}${stage}/${name}-canvas.png`,bytes);await page.locator('#app-viewport').screenshot({path:`${root}${stage}/${name}.png`});
  await page.clock.runFor(Math.max(0,plans[index].duration-Number(await host.getAttribute('data-playback-time'))+32));
 }
 await page.clock.runFor(10000);await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');
 expect(await page.evaluate(()=>window.necromanceBattleStudy!.renderProfile())).toBeNull();
 expect(await host.getAttribute('data-presentation-error')).toBeNull();
 const study=await page.evaluate(()=>window.necromanceBattleStudy!.read()),data={width,height,enemy,frames,study};
 const name=`${browserName}-${enemy}-${width}-fixed.json`;
 if(stage==='after'&&browserName==='chromium')expect(JSON.parse(JSON.stringify(data))).toEqual(baseline);
 await writeFile(`${root}${stage}/${name}`,JSON.stringify(data,null,2)+'\n');
});
