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

// 固定レンダーのbaseline比較。CI(フォント環境差)では全フレームのy座標が一律約-3.13pxずれ、
// 文字高さ由来の矩形高さが320幅で約8.45px変わるため(Verify #77/#78実測)、座標は±4px、寸法(rects/labelsの
// 幅・高さとlightのradius)は±9pxまで許容する。時刻・倍率・不透明度などのロジック値は厳密に比べ、
// PNGのsha256はピクセル単位で環境差を受けるため比較対象から外し、形式だけ確認する。
const exactKeys=new Set(['time','duration','impactAt','stop','scale','opacity','strength']);
function expectFrameClose(actual:any,expected:any,path:string):void{
 if(typeof actual==='string'&&typeof expected==='string'&&/^[{\[]/.test(expected)){expectFrameClose(JSON.parse(actual),JSON.parse(expected),path);return;}
 if(typeof actual==='number'&&typeof expected==='number'){
  const key=path.split('.').pop()!.replace(/\[\d+\]$/,'');
  const size=/(^|\.)(rects|labels)\[\d+\]\[[23]\]$/.test(path)||/(^|\.)radius\[\d+\]$/.test(path);
  const tolerance=exactKeys.has(key)?0:size?9:4;
  expect(Math.abs(actual-expected),`${path}: ${actual} vs baseline ${expected}`).toBeLessThanOrEqual(tolerance);return;
 }
 if(Array.isArray(actual)&&Array.isArray(expected)){expect(actual.length,path).toBe(expected.length);actual.forEach((value,index)=>expectFrameClose(value,expected[index],`${path}[${index}]`));return;}
 if(actual&&expected&&typeof actual==='object'&&typeof expected==='object'){
  expect(Object.keys(actual).sort(),path).toEqual(Object.keys(expected).sort());
  for(const key of Object.keys(expected))expectFrameClose(actual[key],expected[key],`${path}.${key}`);return;
 }
 expect(actual,path).toBe(expected);
}
function expectBaselineClose(data:any,baseline:any):void{
 expect({width:data.width,height:data.height,enemy:data.enemy}).toEqual({width:baseline.width,height:baseline.height,enemy:baseline.enemy});
 expect(data.study).toEqual(baseline.study);
 expect(data.frames.length).toBe(baseline.frames.length);
 data.frames.forEach((frame:any,index:number)=>{
  expect(frame.sha256).toMatch(/^[0-9a-f]{64}$/);
  const {sha256:_actualSha,...actual}=frame,{sha256:_baselineSha,...expected}=baseline.frames[index];
  expect({time:actual.time,index:actual.index,hp:actual.hp}).toEqual({time:expected.time,index:expected.index,hp:expected.hp});
  expectFrameClose(actual,expected,`frames[${index}]`);
 });
}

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
 if(stage==='after'&&browserName==='chromium')expectBaselineClose(JSON.parse(JSON.stringify(data)),baseline);
 await writeFile(`${root}${stage}/${name}`,JSON.stringify(data,null,2)+'\n');
});
