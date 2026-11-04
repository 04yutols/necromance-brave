import { CardinalPixelStudio, CardinalSwordStudy, CardinalSkillVfx, SWORD_MOTIONS, POLISHED_SWORD_MOTIONS, ALL_SWORD_MOTIONS, type SwordMotion, canonicalJson, VFX_FAMILIES, type VfxFamily, type SkillVfxRecipe, SWORD_DURATION, SWORD_IMPACT, STUDIO_POSES, STUDIO_ENEMY_POSES, type StudioCatalog, type StudioRecipe, type StudioPose, type PixelWeapon, type SwordRig } from '@necromance/cardinal-engine';
import './pixel-lab.css';
import './skill-lab.css';

const root = document.querySelector<HTMLElement>('#pixel-lab')!;
const motionLabels:Record<SwordMotion,string>={REFERENCE:'基準の斬り',THRUST:'突き',CROSSCUT:'斜め薙ぎ（前版）',OVERHEAD:'振り下ろし',TRIPLE:'三連撃',SWEEP:'横薙ぎ（新）'};
const poseLabels = ['待機','溜め始め','振りかぶり','踏み込み','命中','振り抜き','戻り','姿勢を整える','防御','被弾'];
const weaponLabels:Record<PixelWeapon,string> = {SWORD_1H:'片手剣',AXE_2H:'両手斧',SCYTHE:'鎌'};
const actorLabels:Record<string,string> = {PLAYER:'PLAYER / 冒険者',DPS:'DPS / 軽装の剣士',TANK:'TANK / 重装の守り手'};
const enemyLabels:Record<string,string> = {SLIME:'スライム',WOLF:'灰色の狼',GOLEM:'石鉄のゴーレム'};
root.innerHTML = `<header><span>NECROMANCE BRAVE / ART STUDY 07</span><h1>黒鉄の冒険者</h1><p>胴体の前を横に払う。剣の奥行きまでつなぐ一振り。</p>${location.protocol.startsWith('http')?'<a class="lab-link" href="skill-lab.html">代表スキルの確認へ</a>':''}</header>
<section class="workbench"><div class="stage"><canvas id="actor" width="384" height="256" aria-label="キャラクターと敵の動作プレビュー"></canvas><div class="stage-meta"><span id="phase">待機</span><span id="timing"></span></div></div>
<div class="controls"><div class="control-pair"><label>キャラクター<select id="character"></select></label><label>相手<select id="enemy"></select></label></div>
<div class="control-pair"><label>武器<select id="weapon"></select></label><label>ポーズ<select id="pose">${STUDIO_POSES.map((p,i)=>`<option value="${p}">${poseLabels[i]}</option>`).join('')}</select></label></div>
<div class="control-pair"><label>生成シード<input id="seed" type="number" min="0" max="4294967295" step="1" value="7"></label><label>再生速度<select id="speed"><option value="0.5">0.5倍</option><option value="1" selected>1倍</option><option value="2">2倍</option></select></label></div>
<label>動きの型<select id="motion">${ALL_SWORD_MOTIONS.map(m=>`<option value="${m}">${motionLabels[m]}</option>`).join('')}</select></label>
<div class="control-pair"><label>エフェクト系統<select id="skill"><option value="NORMAL">通常攻撃</option><option value="FIRE">炎を纏う</option><option value="LIGHTNING">雷撃</option><option value="POWER">強斬撃</option></select></label><label>演出の強さ<select id="intensity"><option value="1">控えめ</option><option value="2" selected>標準</option><option value="3">強め</option></select></label></div>
<label class="time-label" for="time">攻撃の時間 <span id="time-label">0 ms</span></label><input id="time" aria-label="攻撃の時間" type="range" min="0" max="960" step="1" value="0">
<div id="hit-points" class="hit-points"></div><label class="check"><input id="motion-polish" type="checkbox" checked>動きの磨き込み（肩・髪・手応え）</label>
<label class="check"><input id="sword-study" type="checkbox" checked>片手剣の改良版（PLAYER）</label><label class="check"><input id="effects" type="checkbox" checked>攻撃エフェクト</label>
<div class="buttons"><button id="play">連続再生</button><button id="attack">1回攻撃</button><button id="reset" class="secondary">待機に戻す</button></div>
<div class="buttons file-buttons"><button id="export" class="secondary">レシピを保存</button><button id="import" class="secondary">レシピを読込</button><input type="file" id="recipe-file" accept="application/json" hidden></div>
<p class="note">改良版は、腕と手首をつなぎ、刃先の動きから軌跡を描画。技ごとに腰・踏み込み・剣の軌道を変え、顔とマフラーの追従を加えています。</p><output id="status" aria-live="polite"></output></div></section>
<section id="skill-parts"><h2>スキルの部品レシピ</h2><p>刀身への付着・実際の刃先の軌跡・敵への着弾・残留粒子。系統ごとに4部品、合計12部品を手続き描画します。</p><output id="parts-summary"></output><details><summary>部品を追加する生成指示</summary><pre id="part-brief"></pre></details></section>
<section id="comparison"><h2>片手剣の動きを比較</h2><p>磨き込み時は同じ型の前版と比較。腰・肩・腕の順番と、振り抜き後の追従を確認できます。</p><div class="comparison-grid"><figure><canvas id="before" width="384" height="256" aria-label="従来の攻撃"></canvas><figcaption>従来</figcaption></figure><figure><canvas id="after" width="384" height="256" aria-label="改良した攻撃"></canvas><figcaption>改良版</figcaption></figure></div></section>
<section id="compact-review"><h2>小さく表示したときの見え方</h2><p>同じシーンを幅192pxで表示。構え・刃の方向・着弾が読めるか確認します。</p><canvas id="compact" width="384" height="256" aria-label="小さい表示での戦闘プレビュー"></canvas></section>
<section><h2>仲間と敵の生成テスト</h2><p>体格と装備の異なる3人。形の異なる3種の敵。</p><div id="cast" class="cast-grid"></div><details><summary>敵の待機・溜め・攻撃・戻り・被弾</summary><div id="enemy-matrix"></div></details></section>
<section><h2>武器ごとの攻撃エフェクト</h2><p>片手剣の鋼の軌跡、斧の火花、鎌の魂の弧。発生から消えるまでを短くまとめています。</p><div id="effects-matrix" class="effects-grid"></div></section>
<section class="proof"><details><summary>原寸と再現性の確認</summary><p>キャラクターの1倍表示と、現在のシーン出力のSHA-256。</p><div class="proof-row"><canvas id="native" width="256" height="224" aria-label="原寸表示"></canvas><code id="digest"></code></div><pre id="recipe"></pre></details></section>
<section><details id="pose-sheet"><summary id="matrix-title">全ポーズの合成結果</summary><p>選んだキャラクターで使用できる武器と、10ポーズの一覧。</p><div id="matrix"></div></details></section>`;

interface ViewSnapshot {version:'pixel-studio-view-2'|'pixel-studio-view-3'|'pixel-studio-view-4'|'pixel-studio-view-5'|'pixel-studio-view-6';motion?:SwordMotion;vfx?:SkillVfxRecipe;recipe:StudioRecipe;pose:StudioPose;mode:'POSE'|'ATTACK';time:number;effects:boolean;study:{version:string;rigDigest:string}|null}
try {
  const embedded = document.querySelector<HTMLScriptElement>('#pixel-catalog');
  const catalog:StudioCatalog = embedded ? JSON.parse(embedded.textContent!) : await (async()=>{
    const response=await fetch(`${import.meta.env.BASE_URL}pixel-studio/catalog.json`);if(!response.ok)throw new Error('素材を読み込めません');return response.json();
  })();
  const engine=new CardinalPixelStudio(catalog);
  const embeddedRig=document.querySelector<HTMLScriptElement>('#sword-catalog');
  const rig:SwordRig=embeddedRig?JSON.parse(embeddedRig.textContent!):await(async()=>{const response=await fetch(`${import.meta.env.BASE_URL}pixel-studio/sword/rig.json`);if(!response.ok)throw new Error('動作素材を読み込めません');return response.json();})();
  const legacyStudy=new CardinalSwordStudy(catalog,rig);
  const embeddedCombat=document.querySelector<HTMLScriptElement>('#combat-catalog');
  const combatRig:SwordRig=embeddedCombat?JSON.parse(embeddedCombat.textContent!):await(async()=>{const r=await fetch(`${import.meta.env.BASE_URL}pixel-studio/sword/combat-rig.json`);if(!r.ok)throw new Error('横顔の素材を読み込めません');return r.json();})();
  const embeddedPolish=document.querySelector<HTMLScriptElement>('#polish-catalog');
  const polishRig:SwordRig=embeddedPolish?JSON.parse(embeddedPolish.textContent!):await(async()=>{const r=await fetch(`${import.meta.env.BASE_URL}pixel-studio/sword/polish-rig.json`);if(!r.ok)throw new Error('髪の動作素材を読み込めません');return r.json();})();
  const polishedStudies=new Map(POLISHED_SWORD_MOTIONS.map(m=>[m,new CardinalSwordStudy(catalog,m==='REFERENCE'?combatRig:polishRig,m,'POLISHED')]));
  const sweepStudy=new CardinalSwordStudy(catalog,polishRig,'SWEEP','HORIZONTAL');
  const studies=new Map(SWORD_MOTIONS.map(m=>[m,new CardinalSwordStudy(catalog,combatRig,m)]));
  const combatStudy=studies.get('REFERENCE')!;let study=combatStudy;
  let vfx=new CardinalSkillVfx(study);
  const el=<T extends HTMLElement>(id:string)=>root.querySelector<T>(`#${id}`)!;
  const actor=el<HTMLSelectElement>('character'),enemy=el<HTMLSelectElement>('enemy'),weapon=el<HTMLSelectElement>('weapon'),pose=el<HTMLSelectElement>('pose'),seed=el<HTMLInputElement>('seed');
  const time=el<HTMLInputElement>('time'),speed=el<HTMLSelectElement>('speed'),effects=el<HTMLInputElement>('effects'),play=el<HTMLButtonElement>('play'),status=el<HTMLOutputElement>('status');
  const studyToggle=el<HTMLInputElement>('sword-study'),skill=el<HTMLSelectElement>('skill'),intensity=el<HTMLSelectElement>('intensity'),motion=el<HTMLSelectElement>('motion'),polish=el<HTMLInputElement>('motion-polish');
  const skillRecipe=()=>vfx.recipe(study.recipe(active),skill.value as VfxFamily,Number(intensity.value) as 1|2|3);
  for(const id of engine.actorIds)actor.add(new Option(actorLabels[id]??id,id));
  for(const id of engine.enemyIds)enemy.add(new Option(enemyLabels[id]??id,id));
  enemy.value='WOLF';
  let active:StudioRecipe,mode:'POSE'|'ATTACK'='POSE',playhead=0,raf:number|undefined,serial=0,runLoop=false,lastNow=0,fraction=0;
  const syncWeapons=()=>{const current=weapon.value;weapon.replaceChildren();for(const w of engine.supportedWeapons(actor.value))weapon.add(new Option(weaponLabels[w],w));if(engine.supportedWeapons(actor.value).includes(current as PixelWeapon))weapon.value=current;};
  syncWeapons();
  const isStudy=()=>studyToggle.checked&&actor.value==='PLAYER'&&weapon.value==='SWORD_1H';
  const make=(a=actor.value,w=weapon.value as PixelWeapon,e=enemy.value)=>engine.recipe({seed:Number(seed.value),actor:a,enemy:e,weapon:w,subjectId:`${a}/pixel-studio`,itemId:`studio/${w}`,enemyId:`studio/${e}`});
  const draw=(canvas:HTMLCanvasElement,pixels:Uint8ClampedArray,width:number,height:number)=>canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);
  const snapshot=():ViewSnapshot=>({version:study===legacyStudy?'pixel-studio-view-2':isStudy()&&study.motion==='SWEEP'?'pixel-studio-view-6':isStudy()&&study.polished?'pixel-studio-view-5':isStudy()&&study.motion!=='REFERENCE'?'pixel-studio-view-4':'pixel-studio-view-3',...(isStudy()&&study!==legacyStudy?{vfx:skillRecipe(),...(study.motion==='REFERENCE'?{}:{motion:study.motion})}:{}),recipe:active,pose:pose.value as StudioPose,mode,time:playhead,effects:effects.checked,study:isStudy()?{version:CardinalSwordStudy.version,rigDigest:study.digest}:null});
  const period=()=>isStudy()?vfx.recipe(study.recipe(make()),skill.value as VfxFamily,Number(intensity.value) as 1|2|3).duration+320:CardinalPixelStudio.sampleAttack(weapon.value as PixelWeapon,0).duration+320;
  const update=()=>{
    const request=++serial;
    try{
      active=make();time.max=String(period());time.value=String(playhead);el('time-label').textContent=`${playhead} ms`;
      for(const id of ['play','attack','export'])(el<HTMLButtonElement>(id)).disabled=false;
      studyToggle.disabled=actor.value!=='PLAYER'||weapon.value!=='SWORD_1H';el('comparison').hidden=studyToggle.disabled||study.motion==='TRIPLE';skill.disabled=studyToggle.disabled||!studyToggle.checked;motion.disabled=skill.disabled;polish.disabled=skill.disabled||motion.value==='REFERENCE'||motion.value==='TRIPLE'||motion.value==='SWEEP';for(const id of ['TRIPLE','SWEEP'])(motion.querySelector(`option[value=${id}]`) as HTMLOptionElement).disabled=!polish.checked;intensity.disabled=skill.disabled||skill.value==='NORMAL';el('skill-parts').hidden=skill.disabled;el('hit-points').hidden=skill.disabled;
      const override=mode==='POSE'?pose.value as StudioPose:undefined;
      const polished=isStudy()?vfx.renderFrame(skillRecipe(),playhead,effects.checked,override):null;
      const legacy=polished?null:engine.renderScene(active,playhead,effects.checked,override);
      const pixels=polished?.pixels??legacy!.pixels;
      if(mode==='ATTACK')pose.value=polished?polished.geometry.phase:legacy!.motion.pose;
      draw(el<HTMLCanvasElement>('actor'),pixels,384,256);draw(el<HTMLCanvasElement>('compact'),pixels,384,256);draw(el<HTMLCanvasElement>('native'),polished?.actor??engine.renderActor(active,pose.value as StudioPose),256,224);
      el('phase').textContent=poseLabels[STUDIO_POSES.indexOf(pose.value as StudioPose)];el('timing').textContent=`${weaponLabels[active.weapon]} / ${polished?polished.duration:legacy!.motion.duration} ms`;
      if(!studyToggle.disabled){
        const beforeMotion=CardinalPixelStudio.sampleAttack('SWORD_1H',0),newTime=isStudy()?polished!.baseTime:Math.round(playhead<=beforeMotion.impactAt?playhead*SWORD_IMPACT/beforeMotion.impactAt:SWORD_IMPACT+(playhead-beforeMotion.impactAt)*(SWORD_DURATION-SWORD_IMPACT)/(beforeMotion.duration-beforeMotion.impactAt));
        const oldTime=Math.max(0,Math.round(newTime<=SWORD_IMPACT?newTime*beforeMotion.impactAt/SWORD_IMPACT:beforeMotion.impactAt+(newTime-SWORD_IMPACT)*(beforeMotion.duration-beforeMotion.impactAt)/(SWORD_DURATION-SWORD_IMPACT)));
        const prior=study.motion==='SWEEP'?polishedStudies.get('CROSSCUT')!:study.polished&&study.motion!=='TRIPLE'?studies.get(study.motion as typeof SWORD_MOTIONS[number])!:null;
        el('comparison').querySelectorAll('figcaption').forEach((caption,i)=>caption.textContent=study.motion==='SWEEP'?(i?'横薙ぎ（新）':'斜め薙ぎ（前版）'):(i?'改良版':'従来'));
        draw(el<HTMLCanvasElement>('before'),prior?prior.renderFrame(prior.recipe(active),newTime,effects.checked,override).pixels:legacy?.pixels??engine.renderScene(active,oldTime,effects.checked,override).pixels,384,256);
        draw(el<HTMLCanvasElement>('after'),polished?.pixels??study.renderFrame(study.recipe(active),newTime,effects.checked,override).pixels,384,256);
      }
      el('recipe').textContent=JSON.stringify(snapshot(),null,2);
      if(isStudy()){
        const r=skillRecipe();el('hit-points').textContent=r.hits?r.hits.map((h,i)=>`${i+1}. ${motionLabels[h.style]} ${h.at} ms / 停止 ${h.stop} ms`).join('　'):'';el('parts-summary').textContent=r.family==='NORMAL'?`${motionLabels[study.motion]} / 命中 ${r.impactAt} ms / 全長 ${r.duration} ms` :`${r.parts.map(p=>p.id.split('/')[1]).join(' / ')} / 命中 ${r.impactAt} ms / 全長 ${r.duration} ms`;
        el('part-brief').textContent=r.family==='NORMAL'?'炎・雷・強斬撃を選ぶと、系統ごとの生成指示を表示します。':JSON.stringify(['AURA','SWEEP','IMPACT','RESIDUE'].map(role=>vfx.generationBrief(r.family as Exclude<VfxFamily,'NORMAL'>,role as 'AURA'|'SWEEP'|'IMPACT'|'RESIDUE')),null,2);
      }
      void crypto.subtle.digest('SHA-256',new Uint8Array(pixels)).then(digest=>{if(request===serial)el('digest').textContent=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');});
      status.textContent='同じ素材・レシピ・時間で再現できます';
    }catch(error){status.textContent=error instanceof Error?error.message:String(error);stop();for(const id of ['play','attack','export'])el<HTMLButtonElement>(id).disabled=true;}
  };
  const figure=(pixels:Uint8ClampedArray,label:string)=>{
    const figure=document.createElement('figure'),canvas=document.createElement('canvas'),caption=document.createElement('figcaption');canvas.width=256;canvas.height=224;draw(canvas,pixels,256,224);caption.textContent=label;figure.append(canvas,caption);return figure;
  };
  const matrix=()=>{
    const grid=el('matrix');grid.replaceChildren();for(const w of engine.supportedWeapons(actor.value))for(const p of STUDIO_POSES){const r=make(actor.value,w);grid.append(figure(studyToggle.checked&&actor.value==='PLAYER'&&w==='SWORD_1H'?study.renderPose(study.recipe(r),p):engine.renderActor(r,p),`${weaponLabels[w]} / ${poseLabels[STUDIO_POSES.indexOf(p)]}`));}
    el('matrix-title').textContent=`全${grid.children.length}通りの合成結果`;
  };
  const galleries=()=>{
    const cast=el('cast');cast.replaceChildren();for(const id of engine.actorIds){const w=engine.supportedWeapons(id)[0],r=make(id,w);cast.append(figure(studyToggle.checked&&id==='PLAYER'?study.renderPose(study.recipe(r),'IDLE'):engine.renderActor(r,'IDLE'),actorLabels[id]??id));}
    for(const id of engine.enemyIds)cast.append(figure(engine.renderEnemy(make(actor.value,weapon.value as PixelWeapon,id),'IDLE'),enemyLabels[id]??id));
    const enemies=el('enemy-matrix');enemies.replaceChildren();for(const id of engine.enemyIds)for(const p of STUDIO_ENEMY_POSES)enemies.append(figure(engine.renderEnemy(make(actor.value,weapon.value as PixelWeapon,id),p),`${enemyLabels[id]} / ${p}`));
    const fx=el('effects-matrix');fx.replaceChildren();for(const w of ['SWORD_1H','AXE_2H','SCYTHE'] as const)for(const age of w==='SWORD_1H'&&studyToggle.checked?[0,16,48,120]:[0,64,128,224]){const r=make('PLAYER',w);fx.append(figure(w==='SWORD_1H'&&studyToggle.checked?study.renderEffects(study.recipe(r),SWORD_IMPACT+age):engine.renderEffect(r,age),`${weaponLabels[w]} / ${age} ms`));}
  };
  function stop(){if(raf!==undefined)cancelAnimationFrame(raf);raf=undefined;play.textContent='連続再生';}
  const animate=(now:number)=>{
    const delta=lastNow?Math.max(0,Math.min(50,now-lastNow)):0;lastNow=now;fraction+=delta*Number(speed.value);const advance=Math.floor(fraction);fraction-=advance;playhead+=advance;
    if(playhead>=period()){if(runLoop)playhead%=period();else{playhead=period();stop();}}
    update();
    if(raf!==undefined)raf=requestAnimationFrame(animate);
  };
  const start=(loop:boolean)=>{stop();mode='ATTACK';runLoop=loop;if(playhead>=period()||!loop)playhead=0;lastNow=0;fraction=0;play.textContent='停止';raf=requestAnimationFrame(animate);};
  for(const control of [actor,enemy,weapon,seed,skill,intensity,motion,polish])control.addEventListener('change',()=>{stop();if(!polish.checked&&['TRIPLE','SWEEP'].includes(motion.value))motion.value='OVERHEAD';study=motion.value==='SWEEP'?sweepStudy:polish.checked?polishedStudies.get(motion.value as typeof POLISHED_SWORD_MOTIONS[number])!:studies.get(motion.value as typeof SWORD_MOTIONS[number])!;vfx=new CardinalSkillVfx(study);if(control===actor)syncWeapons();playhead=0;mode='POSE';pose.value='IDLE';update();try{matrix();galleries();}catch{/* update reports invalid input. */}});
  pose.addEventListener('change',()=>{stop();mode='POSE';playhead=0;update();});
  effects.addEventListener('change',update);
  studyToggle.addEventListener('change',()=>{stop();mode='POSE';playhead=0;pose.value='IDLE';update();matrix();galleries();});
  time.addEventListener('input',()=>{stop();mode='ATTACK';playhead=Number(time.value);update();});
  play.addEventListener('click',()=>{if(raf!==undefined)stop();else start(true);});
  el('attack').addEventListener('click',()=>start(false));
  el('reset').addEventListener('click',()=>{stop();mode='POSE';playhead=0;pose.value='IDLE';update();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
  el('export').addEventListener('click',()=>{
    stop();playhead=Math.floor(playhead);update();const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='pixel-studio-recipe.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const file=el<HTMLInputElement>('recipe-file');el('import').addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    stop();try{
      const selected=file.files?.[0];if(!selected)return;const view=JSON.parse(await selected.text()) as Omit<ViewSnapshot,'version'>&{version:string};
      if(!['pixel-studio-view-1','pixel-studio-view-2','pixel-studio-view-3','pixel-studio-view-4','pixel-studio-view-5','pixel-studio-view-6'].includes(view.version)||!STUDIO_POSES.includes(view.pose)||!['POSE','ATTACK'].includes(view.mode)||!Number.isSafeInteger(view.time)||view.time<0||typeof view.effects!=='boolean')throw new Error('未対応の表示レシピです');
      engine.renderActor(view.recipe,view.pose);
      const polished=view.version!=='pixel-studio-view-1'&&view.study!==null;
      if((view.version==='pixel-studio-view-4'||view.version==='pixel-studio-view-5')&&(!view.motion||view.motion==='REFERENCE'||!(view.version==='pixel-studio-view-5'?POLISHED_SWORD_MOTIONS:SWORD_MOTIONS as readonly SwordMotion[]).includes(view.motion)))throw new Error('未対応の動きの型です');
      if(view.version==='pixel-studio-view-6'&&view.motion!=='SWEEP')throw new Error('未対応の動きの型です');
      const modern=['pixel-studio-view-3','pixel-studio-view-4','pixel-studio-view-5','pixel-studio-view-6'].includes(view.version);
      const importedStudy=view.version==='pixel-studio-view-6'?sweepStudy:view.version==='pixel-studio-view-5'?polishedStudies.get(view.motion! as typeof POLISHED_SWORD_MOTIONS[number])!:view.version==='pixel-studio-view-4'?studies.get(view.motion! as typeof SWORD_MOTIONS[number])!:modern?combatStudy:legacyStudy,importedVfx=new CardinalSkillVfx(importedStudy);
      if(polished){if(!view.study||view.study.version!==CardinalSwordStudy.version||view.study.rigDigest!==importedStudy.digest)throw new Error('Sword recipe version or asset digest do not match');importedStudy.recipe(view.recipe);}
      if(modern&&polished){
        if(!view.vfx||canonicalJson(view.vfx.sword.scene)!==canonicalJson(view.recipe))throw new Error('スキルとキャラクターのレシピが一致しません');
        importedVfx.renderFrame(view.vfx,view.time,view.effects);
      }
      const importedDuration=polished?(view.vfx&&modern?view.vfx.duration:SWORD_DURATION):CardinalPixelStudio.sampleAttack(view.recipe.weapon,0).duration;
      const expectedPose=polished?importedStudy.sample(importedStudy.recipe(view.recipe),view.vfx&&modern?importedVfx.baseTime(view.vfx,view.time):view.time).phase:CardinalPixelStudio.sampleAttack(view.recipe.weapon,view.time).pose;
      if(view.mode==='ATTACK'&&view.pose!==expectedPose||view.mode==='POSE'&&view.time!==0)throw new Error('ポーズと時間が一致しません');
      if(view.time>importedDuration+320||view.recipe.subjectId!==`${view.recipe.actor}/pixel-studio`||view.recipe.itemId!==`studio/${view.recipe.weapon}`||view.recipe.enemyId!==`studio/${view.recipe.enemy}`)throw new Error('この確認画面用のレシピを選んでください');
      studyToggle.checked=polished;study=importedStudy;vfx=importedVfx;motion.value=importedStudy.motion;polish.checked=importedStudy.polished;skill.value=modern&&view.vfx?view.vfx.family:'NORMAL';intensity.value=String(modern&&view.vfx?view.vfx.intensity:2);
      seed.value=String(view.recipe.seed);actor.value=view.recipe.actor;enemy.value=view.recipe.enemy;syncWeapons();weapon.value=view.recipe.weapon;pose.value=view.pose;mode=view.mode;playhead=view.time;effects.checked=view.effects;update();matrix();galleries();
    }catch(error){status.textContent=error instanceof Error?error.message:String(error);}finally{file.value='';}
  });
  matrix();galleries();update();
}catch(error){root.append(Object.assign(document.createElement('p'),{textContent:String(error)}));}
