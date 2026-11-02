import {CardinalCharacterPresentation,CardinalBattleEnvironment,CHARACTER_WEAPONS,type CharacterRole,type WeaponCategory,type VisualEquipment,type CharacterPresentationRecipe,type CharacterPresentationVersion} from '@necromance/cardinal-engine';
import {loadCombatMaterials} from './renderer/CombatMaterials.js';
import {battleStage} from './renderer/BattleStage.js';

const equipmentReview=new URLSearchParams(location.search).get('review')==='equipment';
const host=document.querySelector<HTMLElement>('#loadout-quality')!;
const style=document.createElement('style');style.textContent=`
*{box-sizing:border-box}body{margin:0;background:#121c21;color:#e5dfcc;font:15px/1.7 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:32px 24px}h1{font-size:26px;margin:0 0 12px}p{color:#b8b9ad}fieldset{border:1px solid #435155;display:flex;flex-wrap:wrap;gap:16px;margin:24px 0;padding:16px}label{display:grid;gap:4px}select,button,input{font:inherit}select,button{background:#26363c;color:#ece5d1;border:1px solid #596361;padding:7px 12px}button{cursor:pointer}#comparisons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}figure{margin:0;border:1px solid #3a4c51;background:#1c292e;padding:12px}figcaption{margin:0 0 12px}canvas{display:block;width:100%;max-width:384px;margin:auto;image-rendering:pixelated}#time{width:100%}.phases{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}pre{white-space:pre-wrap;font:12px/1.7 monospace;color:#b9c7c5}a{color:#ddbb7b}@media(max-width:650px){#comparisons{grid-template-columns:1fr}main{padding:24px 16px}}
`;document.head.append(style);
const names:Record<string,string>={PLAYER:'主人公',DPS:'攻撃役',TANK:'防御役',HEAL:'回復役',SWORD_1H:'片手剣',RAPIER:'細剣',DAGGER:'短剣',KATANA:'刀',AXE_2H:'大斧',SCYTHE:'大鎌',MACE_2H:'大槌',EMPTY:'なし',SHIELD:'盾',SLIME:'小型',WOLF:'中型',GOLEM:'大型',KOBOLD_LARGE:'大型の人型',WRAITH_LARGE:'浮遊する霊体',PLANT_LARGE:'根付きの植物',DRAKE_LARGE:'大型の竜',KOBOLD_LORD_SHIELD:'階層主・盾構え',KOBOLD_LORD_BLADE:'階層主・抜刀'};
const options=(values:readonly string[],selected:string)=>values.map(v=>`<option value="${v}"${v===selected?' selected':''}>${names[v]??v}</option>`).join('');
host.innerHTML=`<h1>装備と輪郭の比較</h1><p>同じ人物・装備・時刻で旧版と改良版を比較します。保存データを使わない描画用の検証画面です。副装備の一覧は描画の接続試験で、実戦での装備可否を示すものではありません。</p>
<fieldset><legend>比較条件 / シード 76544</legend>
<label>人物<select id="actor">${options(['PLAYER','DPS','TANK','HEAL'],'DPS')}</select></label>
<label>主武器<select id="weapon">${options(CHARACTER_WEAPONS,equipmentReview?'SWORD_1H':'AXE_2H')}</select></label>
<label>副装備<select id="sub">${options(['EMPTY','SHIELD',...CHARACTER_WEAPONS],equipmentReview?'SCYTHE':'EMPTY')}</select></label>
<label>攻撃対象<select id="enemy">${options(['SLIME','WOLF','GOLEM','KOBOLD_LARGE','WRAITH_LARGE','PLANT_LARGE','DRAKE_LARGE','KOBOLD_LORD_SHIELD','KOBOLD_LORD_BLADE'],new URLSearchParams(location.search).get('enemy')??'WOLF')}</select></label>
<label>比較元<select id="version"><option value="character-presentation-1">初版 / 1</option><option value="character-presentation-2"${equipmentReview?' selected':''}>前版 / 2</option></select></label>
<label>表示倍率<select id="scale"><option value="1">等倍</option><option value="0.88">0.88倍</option><option value="0.613">0.613倍</option><option value="0.45">0.45倍</option></select></label>
<label>動作<select id="skill"></select></label>
<label>背景<select id="background"><option value="0">石造遺跡</option><option value="1">洞窟</option><option value="2">侵食遺跡</option></select></label></fieldset>
<div id="comparisons"><figure><figcaption><span id="before-label">初版 / 1</span></figcaption><canvas id="before" width="384" height="256"></canvas></figure><figure><figcaption>改良版 / 3</figcaption><canvas id="after" width="384" height="256"></canvas></figure></div>
<div class="phases"><button data-phase="idle">待機</button><button data-phase="windup">構え</button><button data-phase="contact">命中</button><button data-phase="follow">振り抜き</button><button data-phase="done">復帰</button><button id="play">再生</button><button id="export">レシピを書き出す</button></div>
<label>再生時刻<input type="range" id="time" min="0" max="1580" value="0" step="1"></label><output id="status">素材を読み込み中</output><pre id="details"></pre>`;
const select=(id:string)=>(document.getElementById(id) as HTMLSelectElement).value,time=document.querySelector<HTMLInputElement>('#time')!;
const art=await loadCombatMaterials(),previous=new Map<CharacterPresentationVersion,CardinalCharacterPresentation>();let directors:CardinalCharacterPresentation[]=[];
const sites=[{floor:1,spotId:'SPOT_02_FIELD' as const},{floor:1,spotId:'SPOT_04_SUB_DUNGEON' as const},{floor:3,spotId:'SPOT_04_SUB_DUNGEON' as const}];
let recipes:CharacterPresentationRecipe[]=[],playing=false,start=0,environment=CardinalBattleEnvironment.forFloor({seed:76544,...sites[0]}),backdrop=battleStage(environment,256,110);
function rebuild(){
 playing=false;const version=select('version') as CharacterPresentationVersion;let before=previous.get(version);if(!before){before=new CardinalCharacterPresentation(art.catalog,art.rig,version);previous.set(version,before);}directors=[before,art.director];document.querySelector('#before-label')!.textContent=version==='character-presentation-1'?'初版 / 1':'前版 / 2';
 const actor=select('actor') as CharacterRole,weapon=select('weapon') as WeaponCategory,subEquipment=select('sub') as VisualEquipment;
 const input={seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,enemy:select('enemy'),enemyId:'audit-target'};
 const skillControl=document.querySelector<HTMLSelectElement>('#skill')!,chosen=skillControl.value,skills=art.director.skills(actor,weapon);skillControl.innerHTML=skills.map(skill=>`<option value="${skill}">${({FIRE_SWEEP:'炎の横薙ぎ',THUNDER_THRUST:'雷の突き',HEAVY_CLEAVE:'重い振り下ろし'})[skill]}</option>`).join('');if(skills.includes(chosen as typeof skills[number]))skillControl.value=chosen;recipes=directors.map(d=>d.recipe(input,skillControl.value as typeof skills[number]));environment=CardinalBattleEnvironment.forFloor({seed:76544,...sites[Number(select('background'))]});backdrop=battleStage(environment,256,110);time.max=String(recipes[1].duration);time.value='0';draw();
}
function draw(){
 const t=Number(time.value),scale=Number(select('scale')),frames=directors.map((d,n)=>d.renderFrame(JSON.parse(JSON.stringify(recipes[n])),t,{shake:false}));
 for(const[n,id]of ['before','after'].entries()){
  const canvas=document.getElementById(id) as HTMLCanvasElement,ctx=canvas.getContext('2d')!;ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,384,256);ctx.drawImage(backdrop,0,0,384,256);
  ctx.save();ctx.translate(192,240);ctx.scale(scale,scale);ctx.translate(-192,-240);
  for(const layer of ['shadow','enemy','back','actor','front'] as const){const surface=new OffscreenCanvas(384,256);surface.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(frames[n].layers[layer]),384,256),0,0);ctx.drawImage(surface,0,0);}
  ctx.restore();
 }
 const review={time:t,scale,environment,recipes,frames:frames.map(f=>({contact:f.contact,geometry:f.geometry,enemyOffset:f.enemyOffset,enemyBounds:f.enemyBounds,enemyFace:f.enemyFace}))};
 host.dataset.review=JSON.stringify(review);host.dataset.ready='true';document.querySelector('#status')!.textContent=`${t} / ${recipes[1].duration} ms · ${directors[1].stage(recipes[1],t)} · ${environment.theme}`;
 document.querySelector('#details')!.textContent=frames.map((f,n)=>`${n?'改良版':'旧版'}: 握り ${f.geometry.hand.join(', ')} / 接点 ${f.contact.join(', ')} / 支持足 ${f.geometry.rearFoot.join(', ')} / 刃角 ${f.geometry.bladeAngle.toFixed(2)}`).join('\n');
 document.querySelector('#play')!.textContent=playing?'停止':'再生';
}
host.querySelectorAll('select').forEach(s=>s.addEventListener('change',rebuild));
time.addEventListener('input',()=>{playing=false;draw();});
host.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach(button=>button.addEventListener('click',()=>{playing=false;const r=recipes[1];time.value=String(({idle:0,windup:r.clock[2][0],contact:r.impactAt,follow:r.impactAt+r.stop+90,done:r.duration} as Record<string,number>)[button.dataset.phase!]);draw();}));
document.querySelector('#play')!.addEventListener('click',()=>{playing=!playing;if(playing){start=performance.now();time.value='0';requestAnimationFrame(tick);}draw();});
function tick(now:number){if(!playing)return;time.value=String(Math.min(recipes[1].duration,Math.round(now-start)));if(Number(time.value)>=recipes[1].duration)playing=false;draw();if(playing)requestAnimationFrame(tick);}
document.querySelector('#export')!.addEventListener('click',()=>{const blob=new Blob([JSON.stringify({...JSON.parse(host.dataset.review!),brief:directors[1].generationBrief()},null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='loadout-quality.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
rebuild();
