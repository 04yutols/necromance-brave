import {CardinalSkillDirector,SIGNATURE_SKILLS,canonicalJson,type SignatureSkill,type SignatureRecipe,type SkillStage,type StudioCatalog,type SwordRig} from '@necromance/cardinal-engine';
import './pixel-lab.css';
import './skill-lab.css';
const root=document.querySelector<HTMLElement>('#skill-lab')!;
const labels:Record<SignatureSkill,string>={FIRE_SWEEP:'炎の横薙ぎ',THUNDER_THRUST:'雷の突き',HEAVY_CLEAVE:'重い叩き斬り'};
const descriptions:Record<SignatureSkill,string>={FIRE_SWEEP:'刀身に炎を集め、横薙ぎの接点から火の粉を散らす。',THUNDER_THRUST:'短く力を集め、素早い踏み込みから敵へ電流を走らせる。',HEAVY_CLEAVE:'深く溜めて振り下ろし、長い停止から地面への衝撃へつなぐ。'};
const stages:Record<SkillStage,string>={TELL:'予兆',CHARGE:'溜め',RELEASE:'発動',HIT:'命中',AFTERMATH:'余韻',SETTLE:'姿勢を戻す',DONE:'待機'};
root.innerHTML=`<header><span>NECROMANCE BRAVE / ART STUDY 08</span><h1>動作からつながるスキル</h1><p>予兆・溜め・発動・命中・余韻を、ひとつの技として組む。</p>${location.protocol.startsWith('http')?'<a class="lab-link" href="combat-lab.html">戦闘演出の調整へ</a><a class="lab-link" href="pixel-lab.html">基本動作と部品の確認へ</a>':''}</header>
<section class="workbench"><div class="stage"><canvas id="actor" width="384" height="256" aria-label="代表スキルのプレビュー"></canvas><div class="stage-meta"><span id="phase">予兆</span><span id="timing"></span></div></div>
<div class="controls"><label>代表スキル<select id="signature">${SIGNATURE_SKILLS.map(id=>`<option value="${id}">${labels[id]}</option>`).join('')}</select></label><p id="description"></p>
<div class="control-pair"><label>相手<select id="enemy"><option value="SLIME">スライム</option><option value="WOLF" selected>灰色の狼</option><option value="GOLEM">石鉄のゴーレム</option></select></label><label>演出の強さ<select id="tier"><option value="1">控えめ</option><option value="2" selected>標準</option><option value="3">強め</option></select></label></div>
<div class="control-pair"><label>生成シード<input id="seed" type="number" min="0" max="4294967295" step="1" value="7"></label><label>再生速度<select id="speed"><option value="0.5">0.5倍</option><option value="1" selected>1倍</option><option value="2">2倍</option></select></label></div>
<label class="time-label" for="time">スキルの時間 <span id="time-label">0 ms</span></label><input id="time" aria-label="スキルの時間" type="range" min="0" max="1440" step="1" value="0"><div id="cue-times" class="hit-points"></div>
<label class="check"><input id="effects" type="checkbox" checked>スキルエフェクト</label><div class="buttons"><button id="play">連続再生</button><button id="attack">1回発動</button><button id="reset" class="secondary">最初に戻す</button></div>
<div class="buttons file-buttons"><button id="export" class="secondary">レシピを保存</button><button id="import" class="secondary">レシピを読込</button><input id="recipe-file" type="file" accept="application/json" hidden></div><output id="status" aria-live="polite"></output></div></section>
<section><h2>技の流れ</h2><div id="skill-stages" class="skill-stages">${(['TELL','CHARGE','RELEASE','HIT','AFTERMATH','SETTLE'] as SkillStage[]).map(s=>`<span data-stage="${s}">${stages[s]}</span>`).join('')}</div></section>
<section><h2>小さい表示で確認</h2><p>同じシーンを幅192pxで表示。溜めと命中の区別を確認できます。</p><canvas id="compact" width="384" height="256" aria-label="代表スキルの小さい表示"></canvas></section>
<section><details><summary>演出レシピと再現性</summary><p>現在の画素出力のSHA-256と、動作・接続先・時間・シードを含むレシピ。</p><code id="digest"></code><pre id="recipe"></pre></details><details><summary>部品を追加する生成指示</summary><pre id="brief"></pre></details></section>`;
interface SkillView {version:'signature-view-1';recipe:SignatureRecipe;time:number;effects:boolean;speed:number}
const el=<T extends HTMLElement>(id:string)=>root.querySelector<T>(`#${id}`)!;
try{
 const load=async(id:string,path:string)=>{const embedded=document.querySelector<HTMLScriptElement>(`#${id}`);if(embedded)return JSON.parse(embedded.textContent!);const r=await fetch(`${import.meta.env.BASE_URL}${path}`);if(!r.ok)throw new Error('スキル素材を読み込めません');return r.json();};
 const catalog:StudioCatalog=await load('pixel-catalog','pixel-studio/catalog.json'),rig:SwordRig=await load('polish-catalog','pixel-studio/sword/polish-rig.json'),director=new CardinalSkillDirector(catalog,rig);
 const signature=el<HTMLSelectElement>('signature'),enemy=el<HTMLSelectElement>('enemy'),tier=el<HTMLSelectElement>('tier'),seed=el<HTMLInputElement>('seed'),speed=el<HTMLSelectElement>('speed'),time=el<HTMLInputElement>('time'),effects=el<HTMLInputElement>('effects'),play=el<HTMLButtonElement>('play'),status=el<HTMLOutputElement>('status');
 let active:SignatureRecipe,playhead=0,raf:number|undefined,loop=false,last=0,fraction=0,serial=0;
 const input=()=>({seed:Number(seed.value),actor:'PLAYER',enemy:enemy.value,weapon:'SWORD_1H' as const,subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:`studio/${enemy.value}`});
 const snapshot=():SkillView=>({version:'signature-view-1',recipe:active,time:playhead,effects:effects.checked,speed:Number(speed.value)});
 const draw=(id:string,p:Uint8ClampedArray)=>el<HTMLCanvasElement>(id).getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p),384,256),0,0);
 function stop(){if(raf!==undefined)cancelAnimationFrame(raf);raf=undefined;play.textContent='連続再生';}
 function update(){const request=++serial;try{
  const candidate=director.recipe(input(),signature.value as SignatureSkill,Number(tier.value) as 1|2|3),frame=director.renderFrame(candidate,playhead,effects.checked);active=candidate;
  time.max=String(active.duration+320);time.value=String(playhead);el('time-label').textContent=`${playhead} ms`;draw('actor',frame.pixels);draw('compact',frame.pixels);el('phase').textContent=stages[frame.stage];el('timing').textContent=`${labels[active.skill]} / ${active.duration} ms`;el('description').textContent=descriptions[active.skill];el('cue-times').textContent=`命中 ${active.impactAt} ms / 停止 ${active.stop} ms`;
  root.querySelectorAll<HTMLElement>('[data-stage]').forEach(node=>node.dataset.active=String(node.dataset.stage===frame.stage));
  el('recipe').textContent=JSON.stringify(snapshot(),null,2);el('brief').textContent=JSON.stringify(['TELL','COAT','TRAIL','CONTACT','RESIDUE'].map(role=>director.generationBrief(active.skill,role as 'TELL'|'COAT'|'TRAIL'|'CONTACT'|'RESIDUE')),null,2);
  void crypto.subtle.digest('SHA-256',new Uint8Array(frame.pixels)).then(d=>{if(request===serial)el('digest').textContent=Array.from(new Uint8Array(d),n=>n.toString(16).padStart(2,'0')).join('');});status.textContent='同じ素材・レシピ・時間で再現できます';for(const id of ['play','attack','export'])el<HTMLButtonElement>(id).disabled=false;
 }catch(error){stop();status.textContent=error instanceof Error?error.message:String(error);for(const id of ['play','attack','export'])el<HTMLButtonElement>(id).disabled=true;}}
 function animate(now:number){fraction+=(last?Math.min(50,Math.max(0,now-last)):0)*Number(speed.value);last=now;const step=Math.floor(fraction);fraction-=step;playhead+=step;if(playhead>=active.duration+320){if(loop)playhead%=active.duration+320;else{playhead=active.duration+320;stop();}}update();if(raf!==undefined)raf=requestAnimationFrame(animate);}
 function start(repeat:boolean){stop();loop=repeat;if(!repeat||playhead>=active.duration+320)playhead=0;last=0;fraction=0;play.textContent='停止';raf=requestAnimationFrame(animate);}
 for(const c of [signature,enemy,tier,seed])c.addEventListener('change',()=>{stop();playhead=0;update();});effects.addEventListener('change',update);time.addEventListener('input',()=>{stop();playhead=Number(time.value);update();});speed.addEventListener('change',()=>{if(raf===undefined)update();});
 play.addEventListener('click',()=>raf===undefined?start(true):stop());el('attack').addEventListener('click',()=>start(false));el('reset').addEventListener('click',()=>{stop();playhead=0;update();});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
 el('export').addEventListener('click',()=>{stop();update();const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='signature-skill-recipe.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const file=el<HTMLInputElement>('recipe-file');el('import').addEventListener('click',()=>file.click());file.addEventListener('change',async()=>{stop();try{
  const selected=file.files?.[0];if(!selected)return;const view=JSON.parse(await selected.text()) as SkillView;
  if(view.version!=='signature-view-1'||!Number.isSafeInteger(view.time)||view.time<0||typeof view.effects!=='boolean'||![.5,1,2].includes(view.speed))throw new Error('未対応の表示レシピです');
  director.renderFrame(view.recipe,view.time,view.effects);const scene=view.recipe.motion.scene;if(view.time>view.recipe.duration+320||scene.subjectId!=='PLAYER/pixel-studio'||scene.itemId!=='studio/SWORD_1H'||scene.enemyId!==`studio/${scene.enemy}`)throw new Error('この確認画面のレシピを選んでください');
  if(canonicalJson(director.recipe(scene,view.recipe.skill,view.recipe.tier))!==canonicalJson(view.recipe))throw new Error('Signature recipe does not match');
  signature.value=view.recipe.skill;enemy.value=scene.enemy;tier.value=String(view.recipe.tier);seed.value=String(scene.seed);speed.value=String(view.speed);effects.checked=view.effects;playhead=view.time;update();
 }catch(error){status.textContent=error instanceof Error?error.message:String(error);}finally{file.value='';}});update();
}catch(error){el('status').textContent=String(error);}
