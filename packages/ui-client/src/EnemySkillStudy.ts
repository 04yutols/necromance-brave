import {canonicalJson,CardinalEnemySkillPresentation,CardinalCharacterPresentation,enemySkillStudyRecipes,enemySkillChainStudyRecipe,renderEnemySkillStudy,type EnemySkillRecipe,type EnemyCastElement,type StudioCatalog,type SwordRig} from '@necromance/cardinal-engine';

export function mountEnemySkillStudy(root:HTMLElement,catalog:StudioCatalog,rig:SwordRig){
 const section=document.createElement('section');section.id='enemy-skill-variants';section.className='enemy-studies';
 const names=['単体：狙いを絞る','全体：大きく放つ','連撃：一撃ずつ刻む'];
 section.innerHTML='<h2>通常技と大技の見せ場</h2><p>敵ごとの予兆・飛び方・命中を、単体・全体・連撃で比較します。属性と三連撃は表示の検証用です。</p><div class="enemy-study-controls"><label>敵<select id="skill-variant-family"><option value="SKEL_DRAKE">結晶竜</option><option value="SKEL_DEMON">深淵の執行者</option><option value="SKEL_WRAITH">レイス</option><option value="SKEL_PLANT">植物</option><option value="SKEL_WYVERN">ワイバーン</option></select></label><label>属性<select id="skill-variant-element"><option value="FIRE">炎</option><option value="ICE">氷</option><option value="BOLT">雷</option><option value="DARK">闇</option></select></label><label>形態<select id="skill-variant-rank"><option value="NORMAL">通常</option><option value="ELITE">強敵</option></select></label><label>生成シード<input id="skill-variant-seed" type="number" min="0" max="4294967295" value="76544"></label></div><div class="enemy-study-cards" data-count="3">'+names.map((name,n)=>`<article data-skill-variant-card="${n}"><header><h3>${name}</h3></header><canvas data-skill-variant="${n}" width="384" height="320" aria-label="${name}"></canvas><div class="enemy-study-caption"><span data-skill-variant-phase="${n}"></span><button data-skill-variant-windup="${n}">予兆へ</button><button data-skill-variant-hit="${n}">命中へ</button></div><code data-skill-variant-hash="${n}"></code></article>`).join('')+'</div><label>動作の時間 <span id="skill-variant-clock"></span><input id="skill-variant-time" type="range" min="0" max="2000" value="0" step="1"></label><div class="buttons"><button id="skill-variant-play">1回再生</button><button id="skill-variant-stop">停止</button><button id="skill-variant-export">レシピを保存</button><button id="skill-variant-import">読込</button><input id="skill-variant-file" type="file" accept="application/json" hidden></div><output id="skill-variant-status" aria-live="polite"></output><details><summary>レシピと生成指示</summary><pre id="skill-variant-recipe"></pre><pre id="skill-variant-brief"></pre></details>';
 root.insertBefore(section,root.querySelector('.workbench'));
 const el=<T extends HTMLElement>(id:string)=>section.querySelector<T>(`#skill-variant-${id}`)!,director=new CardinalEnemySkillPresentation(),characters=new CardinalCharacterPresentation(catalog,rig);
 const actors=(['PLAYER','DPS','TANK','HEAL'] as const).map(actor=>characters.renderFrame(characters.recipe({seed:76544,actor,weapon:'SWORD_1H',subjectId:actor,itemId:'skill-variant/reference',enemyId:'study/target',enemy:'WOLF'},'FIRE_SWEEP'),0,{effects:false}).actor);
 const family=el<HTMLSelectElement>('family'),element=el<HTMLSelectElement>('element'),rank=el<HTMLSelectElement>('rank'),seed=el<HTMLInputElement>('seed'),slider=el<HTMLInputElement>('time');
 let recipes:EnemySkillRecipe[]=[],pinned:EnemySkillRecipe[]|undefined,head=0,raf:number|undefined,last=0,serial=0;
 const stop=()=>{if(raf!==undefined)cancelAnimationFrame(raf);raf=undefined;el('play').textContent='1回再生';};
 const make=()=>{const pair=enemySkillStudyRecipes(Number(seed.value),family.value,element.value as EnemyCastElement,rank.value as 'NORMAL'|'ELITE');return[...pair,enemySkillChainStudyRecipe(pair[1])];};
 function draw(){
  const request=++serial;
  try{
   recipes=pinned??make();const end=Math.max(...recipes.map(r=>r.duration));head=Math.min(end,Math.max(0,Math.floor(head)));slider.max=String(end);slider.value=String(head);el('clock').textContent=`${head} ms`;
   section.querySelector<HTMLElement>('.enemy-study-cards')!.dataset.count=String(recipes.length);
   for(let n=0;n<3;n++)section.querySelector<HTMLElement>(`[data-skill-variant-card="${n}"]`)!.hidden=n>=recipes.length;
   for(const[n,r]of recipes.entries()){
    const f=renderEnemySkillStudy(r,head,actors),beat=director.beat(r,head),canvas=section.querySelector<HTMLCanvasElement>(`[data-skill-variant="${n}"]`)!;
    canvas.dataset.grammar=r.version==='enemy-skill-2'?r.grammar.signature:'LEGACY';canvas.dataset.beat=String(beat);
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(f.pixels),384,320),0,0);
    section.querySelector(`[data-skill-variant-phase="${n}"]`)!.textContent=head>=r.duration?'待機':head<r.impacts[0]?'構え':head<=r.impacts.at(-1)!+r.stops.at(-1)!?(r.impacts.length>1?`${beat+1} / ${r.impacts.length}撃`:'命中'):'余韻';
    void crypto.subtle.digest('SHA-256',new Uint8Array(f.pixels)).then(hash=>{if(request===serial)section.querySelector(`[data-skill-variant-hash="${n}"]`)!.textContent=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');});
   }
   el('recipe').textContent=JSON.stringify({version:recipes[0].version==='enemy-skill-1'?'enemy-skill-study-1':'enemy-skill-study-2',recipes,time:head},null,2);el('brief').textContent=JSON.stringify(director.generationBrief(recipes[0].version),null,2);
   el('status').textContent=pinned?.[0].version==='enemy-skill-1'?'旧版のレシピを、そのまま再生しています':'単体・全体・連撃の違いを比較できます。冒険の進行は変更しません';el<HTMLButtonElement>('play').disabled=false;
  }catch(e){stop();el('status').textContent=e instanceof Error?e.message:String(e);el<HTMLButtonElement>('play').disabled=true;}
 }
 for(const c of [family,element,rank,seed])c.addEventListener('change',()=>{stop();pinned=undefined;head=0;draw();});
 slider.addEventListener('input',()=>{stop();head=Number(slider.value);draw();});
 section.querySelectorAll<HTMLButtonElement>('[data-skill-variant-hit]').forEach(b=>b.addEventListener('click',()=>{stop();head=recipes[Number(b.dataset.skillVariantHit)].impacts[0];draw();}));
 section.querySelectorAll<HTMLButtonElement>('[data-skill-variant-windup]').forEach(b=>b.addEventListener('click',()=>{stop();head=recipes[Number(b.dataset.skillVariantWindup)].impacts[0]-300;draw();}));
 el('stop').addEventListener('click',stop);
 el('play').addEventListener('click',()=>{stop();head=0;last=0;const tick=(now:number)=>{head+=last?Math.min(50,now-last):0;last=now;draw();if(head>=Math.max(...recipes.map(r=>r.duration))){stop();return;}raf=requestAnimationFrame(tick);};el('play').textContent='再生中';raf=requestAnimationFrame(tick);});
 el('export').addEventListener('click',()=>{stop();const url=URL.createObjectURL(new Blob([el('recipe').textContent!],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='enemy-skill-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const file=el<HTMLInputElement>('file');el('import').addEventListener('click',()=>file.click());
 file.addEventListener('change',async()=>{
  stop();try{
   if(!file.files?.[0])return;const v=JSON.parse(await file.files[0].text()),legacy=v.version==='enemy-skill-study-1';
   if(!legacy&&v.version!=='enemy-skill-study-2'||!Array.isArray(v.recipes)||v.recipes.length!==(legacy?2:3)||!Number.isSafeInteger(v.time)||v.time<0||v.time>Math.max(...v.recipes.map((r:EnemySkillRecipe)=>r.duration)))throw new Error('未対応の技レシピです');
   for(const r of v.recipes)director.renderFrame(r,v.time);
   const r=v.recipes[0] as EnemySkillRecipe;if(r.cast.body.rank!=='NORMAL'&&r.cast.body.rank!=='ELITE')throw new Error('比較用の形態を選んでください');const pair=enemySkillStudyRecipes(r.cast.body.seed,r.cast.body.skeleton,r.cast.element,r.cast.body.rank,legacy?'enemy-skill-1':'enemy-skill-2'),canonical=legacy?pair:[...pair,enemySkillChainStudyRecipe(pair[1])];
   if(canonicalJson(canonical)!==canonicalJson(v.recipes))throw new Error('比較用の技レシピを選んでください');
   family.value=r.cast.body.skeleton;element.value=r.cast.element;rank.value=r.cast.body.rank;seed.value=String(r.cast.body.seed);pinned=v.recipes;head=v.time;draw();
  }catch(e){el('status').textContent=e instanceof Error?e.message:String(e);}finally{file.value='';}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);draw();
}
