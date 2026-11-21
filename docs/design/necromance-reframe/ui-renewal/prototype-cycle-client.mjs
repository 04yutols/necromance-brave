import {createPrototypeCombatSummary} from './prototype-combat-summary.mjs';
import {createPrototypeWalkScene,initialWalkPosition} from './prototype-walk-scene.mjs';
import {createPrototypeFieldPanels} from './prototype-field-panels.mjs';
import {createPrototypeWorldPanels} from './prototype-world-panels.mjs';
import {createPrototypeProgressionPanels} from './prototype-progression-panels.mjs';
import {createCyclePrototype} from './prototype-cycle-session.mjs';
import {CardinalVisualGenerator} from '../../../../packages/cardinal-engine/dist/index.js';
import {ironDefs,ironWeapon} from '../../../../packages/ui-client/src/renderer/BlackIronArt.ts';

const assets=JSON.parse(document.getElementById('prototype-assets').textContent),build=JSON.parse(document.getElementById('prototype-build').textContent),body=document.getElementById('prototype-frame');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const [key,data]of Object.entries(assets.images)){const match=/^data:([^;]+);base64,(.*)$/.exec(data);if(!match)throw Error('Invalid prototype art');const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));assets.images[key]=URL.createObjectURL(new Blob([bytes],{type:match[1]}));}
const slots={WEAPON:'武器',HEAD:'頭防具',BODY:'胴防具',ARM:'腕防具',ACCESSORY:'装飾品'},rarities={COMMON:'標準',RARE:'希少',EPIC:'極上',FLOOR_UNIQUE:'秘宝'};
const names={TITLE:'タイトル',OPENING_SCENE:'序章',OPENING_OBJECTIVE:'旅の目的',SUSPENDED:'中断中',WORLD:'補給隊・携行薬',WORLD_BUY_CONFIRM:'購入の確認',WORLD_TREAT_CONFIRM:'手当ての確認',WORLD_SALVAGE_CONFIRM:'回収の確認',JOURNAL:'目的と記録',STORY:'物語',GROWTH:'主人公の成長',LOADOUT_CONFIRM:'技セットの確認',HUB:'拠点',MAP:'マップ',PREPARATION:'出発前の準備',ITEM_COMPARE:'武具の比較',INVENTORY:'所持している品',FIELD:'探索',SAFE:'安全点',FIELD_MAP:'マップ',MOVE_CONFIRM:'移動先の確認',ENCOUNTER_CONFIRM:'遭遇',BATTLE:'戦闘',SKILLS:'技を選ぶ',SKILL_DETAIL:'技の詳細',TARGET:'行動を決める',DIRECTIVE:'指示を添える',BATTLE_STATUS:'戦況',RETREAT_CONFIRM:'撤退の確認',RESULT:'戦闘の結果',RETURN_CONFIRM:'帰還の確認',JOURNEY_RESULT:'帰還の成果',ROSTER:'死霊の編成',UPGRADE_CONFIRM:'強化の確認'};
const errors={GROWTH_REQUIRED:'習得には勇者と死霊術の両方の成長が必要です。',LESSON_ALREADY_LEARNED:'この技は習得済みです。',DUPLICATE_LOADOUT:'別の枠へセットしています。先にそちらを外してください。',INELIGIBLE_LOADOUT:'現在の中核ではセットできません。',INVALID_LOADOUT:'勇者の技は二つまでです。',SAFE_POINT_REQUIRED:'安全点で変更できます。',NOT_LEARNED:'まだ習得していません。',OWNERSHIP_FULL:'所持している死霊が12体です。素材か見送りを選んでください。',INVALID_FORMATION:'配備できる死霊は3体までです。',INSUFFICIENT_REMNANTS:'研究残滓が足りません。',INSUFFICIENT_COL:'所持金が足りません。',RECONSTRUCTION_REQUIRED:'離散した死霊を再構成するか、編成から外してください。',RECOVERY_REQUIRED:'主人公を回復してから出発してください。',INSUFFICIENT_OWN_SP:'SPが足りません。',NOT_EQUIPPED:'使う技にセットされていません。',TARGET_SELECTION_REQUIRED:'この技の対象を選んでください。',NOT_ON_EXPEDITION:'今は帰還できません。',ACQUISITION_CHOICE_REQUIRED:'先に身体の扱いを選んでください。',AUTOMATIC_IN_PROGRESS:'行動を処理しています。',TARGET_UNAVAILABLE:'選んだ対象がいません。選び直してください。'};
let session, timer = null, automaticCount = 0, scale = 1, interruptedFocus = null, combatOpener = null;
let openingBackgroundOpen = false;
let walkPosition, queuedWalk=null, lastTouchInput=null;
const walkDuration=280;
const scrollByView = new Map();
const showSessionControls = build.entryMode !== 'cycle';
const viewsWithoutBack = ['TITLE','SUSPENDED','HUB','FIELD','SAFE','BATTLE','RESULT','JOURNEY_RESULT'];
const btn=(label,input,primary=false,disabled=false,pressed,accessibleName)=>`<button type="button" ${primary?'class="primary"':''} data-input="${esc(JSON.stringify(input))}" ${disabled?'disabled':''}${pressed===undefined?'':' aria-pressed="'+pressed+'"'}${accessibleName?' aria-label="'+esc(accessibleName)+'"':''}>${esc(label)}</button>`;
const row=(label,value)=>`<div class="cycle-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const note=text=>`<p class="cycle-note">${esc(text)}</p>`;
const message=text=>`<p class="cycle-message" role="status">${esc(text)}</p>`;
const progressionPanels=createPrototypeProgressionPanels({esc,btn,row,note,message});
const image=(key,cls='',alt='')=>`<img class="${cls}" src="${assets.images[key]}" alt="${esc(alt)}" onerror="this.hidden=true">`;
const worldPanels=createPrototypeWorldPanels({esc,btn,row,note,message,image});
function weapon(item,id='cycle-weapon') {const r=CardinalVisualGenerator.weapon('SWORD_1H',item.depth,7,item.id,item.rarity);return {defs:ironDefs(id,r.aura,r.cloth),body:ironWeapon(r,id)};}
function hero(s){const base=assets.hero,hand=base.weaponSocket,w=weapon(s.equippedWeapon);return `<svg class="cycle-hero" viewBox="0 0 ${base.width} ${base.height}" role="img" aria-label="主人公と現在の武器" data-item-id="${esc(s.equippedWeapon.id)}">${w.defs}<image href="${assets.images['hero-normal-base']}" width="${base.width}" height="${base.height}"/><g transform="translate(${hand.x} ${hand.y}) rotate(${hand.rotation}) scale(${hand.scale}) translate(-60 -230)">${w.body}</g></svg>`;}
const mark=id=>{let n=0;for(const c of id)n=(n*31+c.charCodeAt(0))>>>0;return `<svg class="cycle-core" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4L34 20L20 36L6 20Z M20 12L27 20L20 28L13 20Z"/>${[0,1,2].map(i=>n&(1<<i)?`<path d="M${9+i*10} 32v6"/>`:'').join('')}</svg>`;};
function undead(u){const key={NRS_WOLF:'wolf',NRS_SHELL:'shell-bound',NRS_WISP:'wisp-bound'}[u.origin.speciesId];return `<span class="cycle-undead" data-individual-id="${esc(u.individualId)}" data-core-id="${esc(u.coreId)}">${u.dispersedExpeditionId===null&&key?image(key,'',u.name):'<span>離散</span>'}${mark(u.coreId)}</span>`;}
function party(s){return hero(s)+s.owned.filter(u=>u.deployed).map((u,i)=>`<span class="cycle-ally ally-${i}">${undead(u)}</span>`).join('');}
function scene(s,key='outpost'){return `<div class="cycle-scene">${image(key,'cycle-backdrop')}${party(s)}</div>`;}
const vitals=s=>`<div class="cycle-vitals">${row('HP',s.hero.resource.hp+' / '+s.hero.stats.maxHp)}${row('SP',s.hero.resource.sp+' / '+s.hero.stats.maxSp)}</div>`;
function recoveryHint(s){const dispersed=s.owned.filter(u=>u.deployed&&u.dispersedExpeditionId!==null);return (s.safe&&s.hero.resource.hp<=0?message('主人公が戦えない状態です。回復してから出発してください。'):'')+(s.safe&&dispersed.length?message('編成に離散した死霊がいます。同じ核から再構成するか、編成から外して出発できます。'):'');}
const recoveryCopy=()=>note('回復は無料です。主人公と身体のある死霊のHP・SPを全回復します。離散した死霊は戻りません。回復する間は世界時間が進みます。');
const baseRecoveryButton=s=>s.autoRecoverAtBase?'':btn('回復する',{kind:'RECOVER'},false,Boolean(s.recoverReason));
function baseRecoverySummary(s){
 if(!s.baseRecovery?.length)return '';
 return '<section class="cycle-list"><h2>拠点で回復</h2>'+s.baseRecovery.map(({name,before,after})=>
   row(name,'HP '+before.hp+' → '+after.hp+' / SP '+before.sp+' → '+after.sp)).join('')+'</section>';
}
const isBattle=s=>Boolean(s.battle)&&['BATTLE','SKILLS','SKILL_DETAIL','TARGET','DIRECTIVE','BATTLE_STATUS','RETREAT_CONFIRM'].includes(s.view);
const enemyArt={NRS_WOLF:'wolf',NRS_SHELL:'shell-live',NRS_WISP:'wisp-live'};
function sheet(id,title,content) {
 return `<dialog id="${id}" class="cycle-field-sheet" aria-labelledby="${id}-title">
  <header><h2 id="${id}-title">${esc(title)}</h2><button type="button" data-field-sheet-close>閉じる</button></header>
  <div class="cycle-field-sheet-content">${content}</div>
 </dialog>`;
}
const combatSummary=createPrototypeCombatSummary({esc,btn,row,note,sheet,baseRecoverySummary});
const walkScene=createPrototypeWalkScene({esc,image,party,enemyArt,errors});
const fieldPanels=createPrototypeFieldPanels({esc,btn,note,scene,image,enemyArt,mapDiagram,errors,walkScene,sheet});
const coords={B0:[48,300],D1_ENTRY:[105,245],D1_SAFE:[160,190],D1_STREET:[215,135],D1_SIDE_SHELL:[70,65],D1_SIDE_WISP:[305,70],D1_GATE:[210,30]};
function mapDiagram(s){
 const visited=new Set(s.expedition.visitedSiteIds);
 const selected=['FIELD','SAFE'].includes(s.view)?null:s.selectedSiteId;
 return `<svg class="cycle-map" role="img" viewBox="0 0 360 335" aria-label="観測した経路。現在地 ${esc(s.site.label)}">${s.map.edges.map(e=>`<path d="M${coords[e.a]} L${coords[e.b]}"/>`).join('')}${s.map.nodes.map(n=>{const [x,y]=coords[n.id];return `<g><circle cx="${x}" cy="${y}" r="${n.id===s.map.current?9:5}" class="${n.id===s.map.current?'current':n.id===selected?'chosen':visited.has(n.id)?'visited':'suspected'}"/><text x="${Math.min(225,Math.max(15,x-36))}" y="${y+24}">${esc(n.label)}</text></g>`;}).join('')}</svg>`;}
function map(s){return `<div class="cycle-pad"><span class="eyebrow">現在地</span><h1>${esc(s.site.label)}</h1>${note('地点を選び、行き先と通れる道を確認できます。')}${mapDiagram(s)}<div class="cycle-list">${s.map.nodes.map(n=>btn(n.label+(n.id===s.site.id?'（現在地）':''),{kind:'SELECT_SITE',siteId:n.id},n.id===s.selectedSiteId)).join('')}</div>${s.selectedSiteId&&s.moveReasons[s.selectedSiteId]?message(errors[s.moveReasons[s.selectedSiteId]]||'今はこの地点へ移動できません。'):''}${note(s.selectedSiteId?'選択：'+s.map.nodes.find(n=>n.id===s.selectedSiteId).label:'地図の地点を選んでください。')}${s.selectedSiteId&&!s.moves.some(n=>n.id===s.selectedSiteId)?message(s.selectedSiteId===s.site.id?'ここは現在地です。別の地点を選んでください。':'この地点へは直接移動できません。通れる道を順に進みます。'):''}</div>`;}
function departureMap(s){
 const connected=s.moves;
 const destination=connected.find(site=>site.id===s.selectedSiteId);
 const reason=destination&&s.moveReasons[destination.id];
 const deployed=s.owned.filter(unit=>unit.deployed);
 const completed=id=>s.journal.completed.some(step=>step.id===id);
 const purpose=destination?.id!=='D1_ENTRY' ? s.journal.objective :
   !completed('NBO_EDGE') ? '王都へ続く道を確かめる' :
   completed('NBO_RETURN') ? '王都に続く街道の探索' : s.journal.objective;
 return `<div class="cycle-pad cycle-departure-map"><h1>行き先</h1>
  <div class="cycle-departure-route">
   ${image('road','cycle-route-art')}
   <div class="cycle-route-current"><span>現在地</span><b>${esc(s.site.label)}</b></div>
   <span class="cycle-route-link" aria-hidden="true"></span>
   <div class="cycle-route-destinations">${connected.map(site=>
    btn(site.label,{kind:'SELECT_SITE',siteId:site.id},false,false,site.id===destination?.id)).join('')||note('出発できる道がありません。')}</div>
  </div>
  ${destination?`<section class="cycle-departure-detail" aria-label="出発先の情報">
   <h2>${esc(destination.label)}</h2>
   ${s.explorationStyle==='menus'?row('目的',purpose)+row('危険の情報',s.knownThreats.length?'遭遇済み：'+s.knownThreats.join('、'):'未確認'):
      s.knownThreats.length?row('現地で遭遇した敵',s.knownThreats.join('、')):''}
   ${reason?message(errors[reason]||'今はこの地点へ出発できません。'):''}
   ${reason==='RECONSTRUCTION_REQUIRED'?btn('死霊の編成を確認',{kind:'OPEN_ROSTER'}):''}
   ${row('配備中の死霊',deployed.map(unit=>unit.name).join('、')||'なし')}
   ${row('携行薬',s.worldPanel.contact.medicine+' 個')}
   ${btn('準備を整える',{kind:'OPEN_PREPARATION'})}
  </section>`:note('出発先を選んでください。')}
  ${s.map.nodes.length>connected.length+1?`<details><summary>ここまでに確かめた経路</summary>${mapDiagram(s)}</details>`:''}
 </div>`;
}
function optionalPreparation(s){
 const destination=s.map.nodes.find(site=>site.id===s.selectedSiteId);
 return `<div class="cycle-pad">
   <span class="eyebrow">出発先</span><h1>${esc(destination?.label)}</h1>
   ${recoveryHint(s)}
   <div class="cycle-preparation-menu">
    ${row('装備中の武器',s.equippedWeapon.name)}
    ${btn('装備を見直す',{kind:'OPEN_INVENTORY'})}
    ${row('配備中の死霊',s.deployedIds.length+' / 3体')}
    ${btn('死霊の編成',{kind:'OPEN_ROSTER'})}
    ${btn('使う技を整える',{kind:'OPEN_GROWTH'})}
    ${row('携行薬',s.worldPanel.contact.medicine+' 個')}
    ${btn('携行薬・補給',{kind:'OPEN_WORLD'})}
   </div>
  </div>`;
}
function inventory(s){return `<div class="cycle-pad"><h1>次に使う品を選ぶ</h1>${note('所持品を比較できます。比較だけでは装備や所持金は変わりません。')}<div class="cycle-list">${s.items.map(i=>`<section data-item-id="${esc(i.id)}"><span class="eyebrow">${esc(slots[i.slot]||'装備品')}${i.equipped?' / 装備中':''}</span><h2>${esc(i.name)} +${i.plusLevel}</h2>${btn('この品を比べる',{kind:'OPEN_COMPARE',itemId:i.id})}</section>`).join('')}</div></div>`;}
function item(s,confirm=false){const i=s.selectedItem;if(!i)return '<div class="cycle-pad"><h1>選んだ品がありません</h1></div>';const c=confirm?i.upgradeComparison:i.comparison;return `<div class="cycle-pad"><span class="eyebrow">${esc(slots[i.slot]||'装備品')} / ${esc(rarities[i.rarity]||'品')}</span><h1>${esc(i.name)} +${i.plusLevel}</h1>${i.slot==='WEAPON'?`<svg class="cycle-weapon" viewBox="0 0 120 280">${weapon(i,'comparison').defs}${weapon(i,'comparison').body}</svg>`:''}${row('強化の費用',i.upgrade.col+' Col / 残滓 '+i.upgrade.remnants)}${row('現在の所持',s.wallet.col+' Col / 残滓 '+s.wallet.researchRemnants)}${confirm?message('この品を +'+i.upgrade.nextPlusLevel+' に強化します。費用を支払い、同じ品を残します。'):''}<h2>${confirm?'この品を装備したとき：強化前 → 強化後':'装備したときの能力'}</h2>${[['patk','物理攻撃'],['matk','術式攻撃'],['pdef','物理防御'],['maxSp','SP上限']].map(([k,label])=>row(label,c.before[k]+' → '+c.after[k])).join('')}${note('装備や強化だけでは、現在のHP・SPは回復しません。')}${i.upgradeReason?message(errors[i.upgradeReason]||'この品は今、強化できません。'):''}</div>`;}
function roster(s){return `<div class="cycle-pad"><h1>同じ個体を、次の旅へ</h1>${s.formationReason?message(errors[s.formationReason]||'この編成は今、確定できません。'):''}${row('所持',s.owned.length+' / 12体')}${row('配備の下書き',s.formation.length+' / 3体')}${note('0体でも出発できます。確定するまで現在の編成は変わりません。')}<div class="cycle-list">${s.owned.map(u=>`<section data-individual-id="${esc(u.individualId)}">${undead(u)}<h2>${esc(u.name)}</h2>${row('成長','Lv.'+u.growth.level+' / 経験値 '+u.growth.xp)}${row('状態',u.dispersedExpeditionId!==null?'離散中':'身体あり')}${row('HP',u.resource.hp+' / '+u.stats.maxHp)}${row('SP',u.resource.sp+' / '+u.stats.maxSp)}${row('現在の方針',({ASSAULT:'攻勢',GUARD:'防護',DISRUPT:'妨害'})[u.policy])}<div class="cycle-policies">${[['ASSAULT','攻勢'],['GUARD','防護'],['DISRUPT','妨害']].map(([policy,name])=>btn(name+'にする',{kind:'SET_POLICY',id:u.individualId,policy},false,!s.safe||u.policy===policy)).join('')}</div>${btn(s.formation.includes(u.individualId)?'編成から外す':'編成に加える',{kind:'TOGGLE_MEMBER',id:u.individualId},s.formation.includes(u.individualId),u.dispersedExpeditionId!==null&&!s.formation.includes(u.individualId))}${u.dispersedExpeditionId!==null?note('無料で同じ核から身体を再構成します。個体と成長を保ち、HP・SPを全回復します。作業の間は世界時間が進みます。')+btn('同じ核から再構成',{kind:'RECONSTRUCT',id:u.individualId},false,Boolean(u.reconstructReason)):''}</section>`).join('')||'<p>まだ死霊を所持していません。</p>'}</div></div>`;}
function battleScene(s){
 const b=s.battle;
 const enemy=b.participants.find(p=>p.role==='ENEMY');
 return `<div class="cycle-battle-scene">${image('road','cycle-backdrop')}
  <span class="cycle-player" data-battle-unit="${esc(b.heroId)}">${hero(s)}</span>
  ${s.owned.filter(u=>u.deployed).map((u,i)=>`<span class="cycle-battle-ally ally-${i}" data-battle-unit="${esc(u.individualId)}">${undead(u)}</span>`).join('')}
  <span class="cycle-enemy" data-battle-unit="${esc(b.enemyId)}">${b.enemySpeciesId?image(enemyArt[b.enemySpeciesId],'',b.enemyLabel):'<span class="unknown-enemy">番獣</span>'}</span>
  <div class="cycle-enemy-health">${esc(b.enemyLabel)} / HP ${enemy.resource.hp} / ${enemy.stats.maxHp}</div>
 </div>`;
}
function battle(s){const b=s.battle;if(!b)return '';const selected=b.abilities.find(a=>a.id===b.selection.abilityId);let detail='';
 if(build.compactCombat&&s.view==='SKILLS')return combatSummary.skillList(s);
 if(build.compactCombat&&s.view==='TARGET')return combatSummary.targetChoice(s,message,errors);
 if(build.compactCombat&&s.view==='SKILL_DETAIL')return combatSummary.skillDetail(s,message,errors);
 if(s.view==='SKILLS')detail=`<div class="cycle-pad"><h2>技を選ぶ</h2><div class="cycle-list">${b.abilities.map(a=>`<section><h3>${esc(a.name)}</h3>${note(a.description)}${row('主人公の消費',a.sp+' SP')+row('次の行動まで',a.wait+' CTB')}${btn('対象を選ぶ',{kind:'SELECT_ABILITY',id:a.id},false,!a.targets.length)}</section>`).join('')}</div></div>`;
 else if(s.view==='TARGET')detail=`<div class="cycle-pad"><h2>${esc(selected?.name)}</h2>${note(selected?.description||'')}${row('主人公の消費',(selected?.sp||0)+' SP')}${selected?row('次の行動まで',selected.wait+' CTB'):''}${b.selectedActionReason?message(errors[b.selectedActionReason]||'今はこの技を使えません。'):''}<div class="cycle-list">${selected?.targets.map(t=>btn(t.label,{kind:'SELECT_TARGET',id:t.id},t.id===b.selection.targetId)).join('')||message('使える対象がいません。技を選び直してください。')}</div>${b.selection.directive?message('添える指示：'+s.owned.find(u=>u.individualId===b.selection.directive.actorId)?.name+(b.pendingDirective?'。実行待ちの指示を置き換えます。':'')):note(b.pendingDirective?'実行待ちの指示は維持します。':'添える指示はありません。')}${btn('指示を選ぶ',{kind:'BATTLE_PANEL',panel:'DIRECTIVE'},false,!b.directives.length)}${btn('状況を確認',{kind:'BATTLE_PANEL',panel:'BATTLE_STATUS'})}${btn('記録を読む',{kind:'OPEN_JOURNAL'})}${b.selection.directive?btn('添える指示を外す',{kind:'CLEAR_DIRECTIVE'}):''}</div>`;
 else if(s.view==='DIRECTIVE')detail=`<div class="cycle-pad"><h2>死霊の次の手番へ、一件</h2>${note('即時実行や追加の手番にはなりません。消費するSPは指示を受ける死霊のものです。')}<div class="cycle-list">${b.directives.flatMap(u=>u.abilities.flatMap(a=>a.targets.map(t=>`<section><h3>${esc(u.name)} / ${esc(a.name)}</h3>${row('対象',t.label)}${row('死霊の消費',a.sp+' SP')}${btn('この指示を添える',{kind:'ATTACH_DIRECTIVE',actorId:u.id,abilityId:a.id,targetId:t.id},false,a.sp>(s.owned.find(p=>p.individualId===u.id)?.resource.sp||0))}</section>`))).join('')||message('今、指示できる死霊はいません。')}</div></div>`;
 else if(s.view==='BATTLE_STATUS')detail=`<div class="cycle-pad"><h2>全員の状態と行動順</h2>${b.participants.filter(p=>p.alive).sort((a,z)=>a.nextAt-z.nextAt||a.tieKey-z.tieKey).map(p=>row(p.label,'HP '+p.resource.hp+' / SP '+p.resource.sp)).join('')}${build.compactCombat&&b.recentActions.length?'<h3>直前の行動</h3>'+combatSummary.battleHistory(s):''}${note(b.pendingDirective?'実行待ちの指示が1件あります。':'実行待ちの指示はありません。')}${btn('目的と記録',{kind:'OPEN_JOURNAL'})}${btn('撤退を確認',{kind:'RETREAT_CONFIRM'})}</div>`;
 else if(s.view==='RETREAT_CONFIRM')detail=`<div class="cycle-pad"><h2>戦闘から退きますか</h2>${note('この戦闘の勝利報酬や身体は得られません。回復はせず、戦闘の規則に従った退避先へ戻ります。')}${row('この戦闘の撤退先',s.site.label)}</div>`;
 if(s.view!=='BATTLE')return detail;
 if(build.compactCombat)return battleScene(s)+combatSummary.actionLog(s);
 return battleScene(s)+`<div class="cycle-pad">${row('敵の構え',b.telegraph?(b.telegraph.kind==='HEAVY'?'強撃':'呪詛')+' → '+b.telegraph.targetLabel+' / あと '+Math.max(0,b.telegraph.resolveAt-b.count)+' CTB':'公開された予兆なし')}${s.owned.filter(u=>u.deployed).map(u=>row(u.name,u.dispersedExpeditionId===null?'HP '+u.resource.hp+' / SP '+u.resource.sp:'離散')).join('')}${note(b.pendingDirective?'実行待ちの指示：1件':'実行待ちの指示：なし')}${b.recentActions.length?'<h3>直前の行動</h3>'+b.recentActions.map(a=>row(a.actor,a.ability+(a.damage?' / '+a.damage+' ダメージ':''))).join(''):''}</div>`;
}
function result(s){const r=s.lastBattle;return `<div class="cycle-pad"><span class="eyebrow">${esc(s.site.label)}</span><h1>${r?.outcome==='VICTORY'?'勝利':r?.outcome==='RETREAT'?'戦闘から撤退':'敗北・安全点へ退避'}</h1>${r?.outcome==='VICTORY'?`${row('獲得したCol','+'+r.col)}${row('獲得した経験値',r.xp)}${r.drops.map(({item:i})=>`<section class="cycle-prize"><h2>${esc(i.name)}</h2>${note('所持品へ追加済み')}</section>`).join('')}`:message('今回の勝利報酬はありません。それまでの確定した成果は残ります。')}${r?.outcome==='DEFEAT'?row('戦っていた場所',s.battleSite.label)+row('退避先',s.site.label)+(s.baseRecovery?baseRecoverySummary(s):note('退避だけではHP・SPは回復しません。安全点で立て直せます。'))+s.owned.filter(u=>u.deployed).map(u=>row(u.name,u.dispersedExpeditionId!==null?'離散中 / 個体と成長は保持':'HP '+u.resource.hp+' / SP '+u.resource.sp)).join(''):''}${s.pendingBody?`<h2>残された身体</h2><p>${esc(s.pendingBody.label)}</p>${row('所持',s.owned.length+' / 12体')}${s.pendingBody.full?message('所持枠がいっぱいです。素材か見送りを選べます。'):''}<div class="cycle-list">${btn('死霊にする',{kind:'CHOOSE_BODY',choice:'ACQUIRE'},true,s.pendingBody.full)}${btn('素材を採る',{kind:'CHOOSE_BODY',choice:'MATERIAL'})}${btn('見送る',{kind:'CHOOSE_BODY',choice:'PASS'})}</div>${note('一つだけ選びます。選んだ後は同じ現在地へ戻ります。')}`:''}${vitals(s)}${s.autoRecoverAtBase?'':note('回復・再構成は自動で行いません。')}</div>`;}
function journey(s){const j=s.lastJourney;return scene(s)+`<div class="cycle-pad"><span class="eyebrow">今回の遠征</span><h1>持ち帰った成果</h1>${baseRecoverySummary(s)}${row('獲得Col','+'+(j?.colGained||0))}${row('獲得した研究残滓',j?.remnantsGained||0)}${row('勇者 / 死霊術','Lv.'+s.hero.growth.hero.level+' / Lv.'+s.hero.growth.necromancy.level)}${s.lastBattle?.drops.map(({item:i})=>`<section class="cycle-prize"><h2>${esc(i.name)}</h2>${btn('この獲得品を比べる',{kind:'OPEN_COMPARE',itemId:i.id})}</section>`).join('')||''}${btn('死霊の編成を整える',{kind:'OPEN_ROSTER'})}${s.baseRecovery?'':vitals(s)}${s.autoRecoverAtBase?'':note('帰還だけでは回復しません。成果を見直しても報酬を再受領しません。')}</div>`;}
function openingScene(s) {
 const prologue = s.journal.story.entries.find(entry=>entry.sceneId==='NBO_TEXT_BEGIN');
 const dialogue = prologue.pages.filter(page=>page.speaker);
 const narration = prologue.pages.filter(page=>!page.speaker);
 return `<section class="cycle-opening-scene" aria-label="序章">
   ${scene(s)}
   <div class="cycle-opening-dialogue">
    <p class="cycle-opening-context">魔王に命を奪われた親友の魂は、いま主人公の内にいる。</p>
    ${dialogue.map(page=>`<div class="cycle-opening-line" data-opening-speaker="${esc(page.role)}">
     <b>${esc(page.speaker)}</b><p>${esc(page.text)}</p>
    </div>`).join('')}
    <details data-opening-background ${openingBackgroundOpen?'open':''}>
     <summary>ここまでの経緯</summary>
     ${narration.map(page=>`<p data-opening-narration>${esc(page.text)}</p>`).join('')}
    </details>
   </div>
  </section>`;
}
function sessionContent(s) {
 if (s.view === 'TITLE') {
  return '<div class="cycle-title-art">'+image('road','cycle-backdrop')+
    '<div class="cycle-title-name"><h1>ネクロマンスブレイブ</h1></div></div>';
 }
 if (s.view === 'OPENING_OBJECTIVE') {
  return '<div class="cycle-pad"><h1>'+
    esc(s.journal.story.entries.find(entry=>entry.sceneId==='NBO_TEXT_BEGIN').objective)+'</h1>'+
    note('拠点へ進むと、マップから王都への道を選べます。')+'</div>';
 }
 return '<div class="cycle-pad"><h1>再開する場面</h1><p>'+esc(names[s.suspendedFrom])+'</p>'+
   '<label class="cycle-scale-setting">文字の大きさ<select id="cycle-text-scale">'+
   '<option value="1"'+(scale===1?' selected':'')+'>100%</option>'+
   '<option value="2"'+(scale===2?' selected':'')+'>200%</option></select></label>'+
   note('このページを開いている間は、同じ場面から再開できます。ページを閉じるか再読み込みすると、タイトルへ戻ります。')+'</div>';
}
function content(s){
 if (s.view === 'OPENING_SCENE') return openingScene(s);
 if (['TITLE','OPENING_OBJECTIVE','SUSPENDED'].includes(s.view)) return sessionContent(s);
 if(['WORLD','WORLD_BUY_CONFIRM','WORLD_TREAT_CONFIRM','WORLD_SALVAGE_CONFIRM'].includes(s.view))return worldPanels.render(s);
 if(['JOURNAL','STORY','GROWTH','LOADOUT_CONFIRM'].includes(s.view))return progressionPanels.render(s);
 if(isBattle(s))return battle(s);
 if(s.view==='MAP'&&s.departureStyle==='map')return departureMap(s);
 if(['MAP','FIELD_MAP'].includes(s.view))return map(s);
 if(s.view==='INVENTORY')return inventory(s);
 if(['ITEM_COMPARE','UPGRADE_CONFIRM'].includes(s.view))return item(s,s.view==='UPGRADE_CONFIRM');
 if(s.view==='ROSTER')return roster(s);
 if(s.view==='RESULT')return build.compactCombat?combatSummary.battleResult(s):result(s);
 if(s.view==='JOURNEY_RESULT')return build.compactCombat?combatSummary.journeyResult(s):journey(s);
 if(s.view==='HUB')return scene(s)+`<div class="cycle-pad"><span class="eyebrow">次の目的</span><h1>王都へ続く道を確かめる</h1>${note('マップで行き先を選び、旅の支度を整えよう。')}${row('現在の目的',s.journal.objective)}${recoveryHint(s)}${vitals(s)}<div class="cycle-hub-menu">${btn('武具・鍛冶',{kind:'OPEN_INVENTORY'})}${btn('死霊の編成',{kind:'OPEN_ROSTER'})}${btn('主人公の成長・技',{kind:'OPEN_GROWTH'})}${btn('目的と記録',{kind:'OPEN_JOURNAL'})}${btn(s.worldPanel.reportAvailable?'補給隊の報告あり':'補給隊・携行薬',{kind:'OPEN_WORLD'})}${baseRecoveryButton(s)}</div>${s.autoRecoverAtBase?'':recoveryCopy()}</div>`;
 if(s.view==='PREPARATION'&&s.departureStyle==='map')return optionalPreparation(s);
 if(s.view==='PREPARATION')return scene(s)+`<div class="cycle-pad"><span class="eyebrow">マップで選んだ目的地</span><h1>${esc(s.map.nodes.find(n=>n.id===s.selectedSiteId)?.label)}</h1>${recoveryHint(s)}${vitals(s)}${row('配備',s.deployedIds.length+' / 3体')}${btn('主人公の成長・技',{kind:'OPEN_GROWTH'})}${btn('目的と記録',{kind:'OPEN_JOURNAL'})}<div class="cycle-list">${btn('武具を比べる',{kind:'OPEN_INVENTORY'})}${btn('死霊を整える',{kind:'OPEN_ROSTER'})}${btn(s.worldPanel.reportAvailable?'補給隊の報告あり':'補給隊・携行薬',{kind:'OPEN_WORLD'})}${baseRecoveryButton(s)}</div>${s.autoRecoverAtBase?'':recoveryCopy()}${note('確認したら、選んだ行き先へ出発できます。')}</div>`;
 if(['FIELD','SAFE'].includes(s.view)&&s.explorationStyle!=='menus')return fieldPanels.render(s);
 if(['FIELD','SAFE'].includes(s.view))return scene(s,s.view==='SAFE'?'outpost':'road')+`<div class="cycle-pad"><span class="eyebrow">現在地</span><h1>${esc(s.site.label)}</h1>${recoveryHint(s)}${vitals(s)}${s.investigations.map(i=>btn(i.label,{kind:'INVESTIGATE',id:i.id},true)).join('')}${s.encounters.map(e=>btn(e.label+'との遭遇を確認',{kind:'ENCOUNTER',id:e.id})).join('')}${s.safe?`<div class="cycle-list">${btn('回復する',{kind:'RECOVER'})}${btn('死霊を整える',{kind:'OPEN_ROSTER'})}</div>${recoveryCopy()}`:''}${btn(s.worldPanel.contact.canTalk?'補給隊に話を聞く':'補給隊・携行薬',{kind:'OPEN_WORLD'})}${btn('目的と記録',{kind:'OPEN_JOURNAL'})}${note(s.investigations.length?'周囲を調べると、通れる道や分かったことが記録されます。':'マップで進む道と戻れる安全点を確認できます。')}</div>`;
 if(s.view==='MOVE_CONFIRM')return `<div class="cycle-pad"><h1>${esc(s.map.nodes.find(n=>n.id===s.selectedSiteId)?.label)}へ</h1>${vitals(s)}${s.moveReasons[s.selectedSiteId]?message(errors[s.moveReasons[s.selectedSiteId]]||'今は移動できません。'):''}${note(s.autoRecoverAtBase&&s.selectedSiteId==='B0'?'拠点に着くとHP・SPが回復します。':'現在の傷と消耗を保ったまま移動します。')}</div>`;
 if(s.view==='ENCOUNTER_CONFIRM')return scene(s,'road')+`<div class="cycle-pad"><h1>${esc(s.encounters.find(e=>e.id===s.encounterId)?.label||'魔物')}と対峙する</h1>${vitals(s)}${note('現在の編成と資源で戦闘を始めます。戦う前なら引き返せます。')}</div>`;
 if(s.view==='RETURN_CONFIRM')return `<div class="cycle-pad"><h1>拠点へ帰還しますか</h1>${row('帰還先','魔界縁辺の拠点')}${vitals(s)}${note(s.autoRecoverAtBase?'拠点に着くとHP・SPが回復します。':'確かめた帰路で戻ります。帰還だけではHP・SPは回復しません。')}</div>`;
 return '<div class="cycle-pad"><h1>現在の状態を確認してください</h1></div>';
}
function footer(s){const v=s.view,b=s.battle;
 if (v === 'TITLE') {
  const prologue = s.journal.story.entries.find(entry=>entry.sceneId==='NBO_TEXT_BEGIN');
  return btn(!prologue.read && prologue.resumePage > 0 ? '序章の続きを読む' : '冒険を始める',{kind:'OPEN_PROLOGUE'},true);
 }
 if (v === 'OPENING_OBJECTIVE') return btn('目的を確かめて拠点へ',{kind:'CONFIRM_PURPOSE'},true);
 if (v === 'OPENING_SCENE') {
  const prologue = s.journal.story.entries.find(entry=>entry.sceneId==='NBO_TEXT_BEGIN');
  return '<p class="cycle-opening-objective">'+esc(prologue.objective)+'</p>'+
   btn('マップで行き先を選ぶ',{kind:'CONFIRM_PURPOSE'},true);
 }
 if (v === 'SUSPENDED') return btn('冒険を再開',{kind:'RESUME_SESSION'},true);
 if(['WORLD','WORLD_BUY_CONFIRM','WORLD_TREAT_CONFIRM','WORLD_SALVAGE_CONFIRM'].includes(v))return worldPanels.footer(s);if(['JOURNAL','STORY','GROWTH','LOADOUT_CONFIRM'].includes(v))return progressionPanels.footer(s);if(b?.phase==='AUTO_PENDING'&&!(build.compactCombat&&v==='BATTLE'))return btn('行動を処理しています',{kind:'NONE'},true,true);
 if(v==='HUB')return btn('マップ',{kind:'OPEN_MAP'},true);
 if(v==='MAP'&&s.departureStyle==='map')return btn('出発する',{kind:'DEPART'},true,!s.moves.some(site=>site.id===s.selectedSiteId)||Boolean(s.moveReasons[s.selectedSiteId]));
 if(v==='MAP')return btn('出発準備へ',{kind:'OPEN_PREPARATION'},true,!s.moves.some(n=>n.id===s.selectedSiteId));
 if(v==='FIELD_MAP')return btn('移動先を確認',{kind:'CONFIRM_MOVE'},true,!s.moves.some(n=>n.id===s.selectedSiteId)||Boolean(s.moveReasons[s.selectedSiteId]));
 if(v==='PREPARATION'&&s.departureStyle==='map')return btn('マップに戻る',{kind:'BACK'},true);
 if(v==='PREPARATION')return btn('出発する',{kind:'DEPART'},true,Boolean(s.moveReasons[s.selectedSiteId]));
 if(v==='ITEM_COMPARE')return btn('装備する',{kind:'EQUIP_ITEM'},true,Boolean(s.selectedItem?.equipReason))+btn('強化を確認',{kind:'UPGRADE_CONFIRM'});
 if(v==='UPGRADE_CONFIRM')return btn('費用を支払い、強化する',{kind:'UPGRADE_ITEM'},true,Boolean(s.selectedItem?.upgradeReason));
 if(v==='ROSTER')return btn('編成を確定',{kind:'PREPARE'},true,Boolean(s.formationReason));
 if(['FIELD','SAFE'].includes(v)&&s.explorationStyle==='walk'&&s.directFieldBattle)return fieldPanels.footer(s);
 if(['FIELD','SAFE'].includes(v)&&s.explorationStyle!=='menus')return btn('拠点へ帰還',{kind:'RETURN_CONFIRM'},false,Boolean(s.returnReason));
 if(v==='FIELD'||v==='SAFE')return btn('マップ',{kind:'OPEN_MAP'},true)+btn('帰還を確認',{kind:'RETURN_CONFIRM'},false,Boolean(s.returnReason));
 if(v==='MOVE_CONFIRM')return btn('ここへ移動',{kind:'MOVE'},true,Boolean(s.moveReasons[s.selectedSiteId]));
 if(v==='ENCOUNTER_CONFIRM')return btn('戦闘を始める',{kind:'START_BATTLE'},true);
 if(v==='BATTLE'){
  const busy=b.phase==='AUTO_PENDING';
  return btn('攻撃',{kind:'ACT',abilityId:'NRA_HERO_ATTACK'},true,busy)+btn('防御',{kind:'ACT',abilityId:'NRA_HERO_DEFEND'},false,busy)+
    btn('技',{kind:'BATTLE_PANEL',panel:'SKILLS'},false,busy)+btn(build.compactCombat?'戦況':'状況・指示',{kind:'BATTLE_PANEL',panel:'BATTLE_STATUS'},false,busy);
 }
 if(v==='SKILLS'||v==='BATTLE_STATUS')return btn('行動へ戻る',{kind:'BACK'},true);
 if(v==='TARGET')return btn((b.abilities.find(a=>a.id===b.selection.abilityId)?.name||'選んだ技')+'を使う',{kind:'ACT'},true,!b.selection.targetId||Boolean(b.selectedActionReason));
 if(v==='DIRECTIVE')return btn(build.compactCombat?'技の確認に戻る':'行動へ戻る',{kind:'BACK'},true);
 if(v==='RETREAT_CONFIRM')return btn('戦闘から退く',{kind:'RETREAT'},true,Boolean(b.retreatReason));
 if(v==='RESULT'&&build.compactCombat)return combatSummary.battleFooter(s);
 if(v==='RESULT')return s.pendingBody?note('身体の扱いを選ぶと、冒険を続けられます。'):btn('現在地で立て直す',{kind:'CLOSE_RESULT'},true);
 if(v==='RETURN_CONFIRM')return btn('拠点へ帰還する',{kind:'RETURN'},true,Boolean(s.returnReason));
 if(v==='JOURNEY_RESULT')return build.compactCombat
  ?btn('マップ',{kind:'OPEN_MAP'},true)+btn('拠点へ',{kind:'CLOSE_JOURNEY'})
  :btn('拠点で次の準備へ',{kind:'CLOSE_JOURNEY'},true);
 return btn('戻る',{kind:'BACK'},true);
}
const combatPanelNames={SKILLS:'技を選ぶ',SKILL_DETAIL:'技の詳細',TARGET:'技の確認',DIRECTIVE:'死霊への指示',BATTLE_STATUS:'戦況',RETREAT_CONFIRM:'撤退'};
function combatPanel(s){
 const first=s.view==='SKILLS';
 const skillId=s.view==='SKILL_DETAIL'?s.battle.inspectedSkillId:s.view==='TARGET'?s.battle.selection.abilityId:null;
 const title=s.battle.abilities.find(a=>a.id===skillId)?.name||combatPanelNames[s.view];
 const close=first?btn('閉じる',{kind:'BACK'}):btn('閉じる',{kind:'CLOSE_COMBAT_PANEL'});
 const confirm=['TARGET','RETREAT_CONFIRM'].includes(s.view)?`<div class="cycle-combat-confirm">${footer(s)}</div>`:'';
 return `<footer id="cycle-combat-panel" class="cycle-combat-panel" aria-labelledby="cycle-combat-panel-title">
  <section>
   <div class="cycle-combat-panel-bar">
    <h2 id="cycle-combat-panel-title">${esc(title||combatPanelNames[s.view])}</h2>
    ${first?'':btn('戻る',{kind:'BACK'})}${close}
   </div>
   <div class="cycle-combat-panel-body" tabindex="-1">${battle(s)}</div>
   ${confirm}
  </section>
 </footer>`;
}
function stopTimer() {
 if (timer !== null) clearTimeout(timer);
 timer = null;
}
function updateAutomaticProgress(busy, suspended) {
 if (!busy) {
  stopTimer();
  if (!suspended) automaticCount = 0;
  return;
 }
 if (document.hidden || timer !== null) return;
 timer = setTimeout(() => {
  timer = null;
  if (document.hidden) return;
  if (automaticCount++ >= 512) {
   document.getElementById('prototype-status').textContent = '自動進行を停止しました。入力記録を確認してください。';
   return;
  }
  session.advanceOne();
  render();
 }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 16 : 120);
}
function setWalkPosition(actor,position) {
 actor.style.setProperty('--walk-x',position[0]+'%');
 actor.style.setProperty('--walk-y',position[1]+'%');
}
function cancelWalk() {
 if(!queuedWalk)return;
 clearTimeout(queuedWalk.timer);
 walkPosition=queuedWalk.start;
 queuedWalk=null;
}
function approach(event,button) {
 if(queuedWalk)return;
 const terrain=body.querySelector('[data-walk-terrain]');
 const actor=terrain.querySelector('[data-walk-party]');
 if(button.hasAttribute('data-walk-ground')){
  const rect=terrain.getBoundingClientRect();
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  walkPosition=event.detail===0?[walkPosition[0]<50?65:35,87]:[
   clamp(100*(event.clientX-rect.left)/rect.width,15,85),
   clamp(100*(event.clientY-rect.top)/rect.height,73,94),
  ];
  setWalkPosition(actor,walkPosition);
  return;
 }
 const input=JSON.parse(button.dataset.input);
 const start=walkPosition;
 const minFootY=100*actor.offsetHeight/terrain.clientHeight+3;
 walkPosition=[Number(button.dataset.x),Math.max(minFootY,Math.min(88,Number(button.dataset.y)+11))];
 setWalkPosition(actor,walkPosition);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  dispatch(input);
  return;
 }
 queuedWalk={start,timer:setTimeout(()=>{
  if(document.hidden||!actor.isConnected){cancelWalk();return;}
  queuedWalk=null;
  dispatch(input);
 },walkDuration)};
}
function render() {
 cancelWalk();
 const oldView = body.dataset.view;
 if (oldView === 'OPENING_SCENE') openingBackgroundOpen = body.querySelector('[data-opening-background]').open;
 const oldArea = body.querySelector('main');
 const oldPanel = body.querySelector('.cycle-combat-panel-body');
 const active = document.activeElement;
 const oldFocus = active?.closest?.('[data-input]')?.dataset.input;
 const inside = body.contains(active);
 if (oldArea && oldView) scrollByView.set(oldView, (oldPanel||oldArea).scrollTop);

 const s = session.snapshot();
 const suspended = s.view === 'SUSPENDED';
 const battleView = isBattle(s);
 const compactBattle = build.compactCombat && battleView;
 const panelOpen = compactBattle && s.view !== 'BATTLE';
 const keepBattle = compactBattle && oldArea?.dataset.battleRevision===String(s.revision);
 const busy = !suspended && s.battle?.phase === 'AUTO_PENDING';
 const departureMapView = s.view==='MAP'&&s.departureStyle==='map';
 const fieldSceneView = ['FIELD','SAFE'].includes(s.view)&&s.explorationStyle!=='menus';
 if(fieldSceneView&&body.dataset.lastFieldSite!==s.site.id){
  scrollByView.delete(s.view);
  body.dataset.lastFieldSite=s.site.id;
  walkPosition=initialWalkPosition(s.site.id);
 }
 const back = !compactBattle && !viewsWithoutBack.includes(s.view) && !(s.view==='PREPARATION'&&s.departureStyle==='map');
 const currency = !isBattle(s) && !['TITLE','SUSPENDED','OPENING_OBJECTIVE','OPENING_SCENE'].includes(s.view)
  ? '<span class="cycle-currency">'+s.wallet.col+' Col</span>' : '';
 const pause = showSessionControls && !suspended ? btn('中断・設定',{kind:'SUSPEND_SESSION'}) : '';
 body.dataset.view = s.view;
 body.dataset.departureMap = String(departureMapView);
 body.dataset.fieldScene = String(fieldSceneView);
 body.dataset.fieldToolbar = String(fieldSceneView&&s.explorationStyle==='walk'&&s.directFieldBattle);
 body.dataset.busy = String(busy);
 body.dataset.compactBattle = String(compactBattle);
 body.dataset.combatPanelOpen = String(panelOpen);
 body.dataset.bodyChoice = String(build.compactCombat&&s.view==='RESULT'&&Boolean(s.pendingBody));
 body.style.setProperty('--cycle-scale', scale);
 const alerts=(s.error?message(errors[s.error]||'この操作は今できません。対象と状態を確認してください。'):'')+(s.notice?message(s.notice):'');
 const toolbar=s.view==='BATTLE'?'battle-commands':build.compactCombat&&s.view==='JOURNEY_RESULT'?'journey-commands':'';
 const commands=panelOpen?combatPanel(s):`<footer class="cycle-footer ${toolbar}">${footer(s)}</footer>`;
 if(keepBattle){
  body.querySelector('footer').outerHTML=commands;
  oldArea.querySelector('.cycle-combat-alerts').innerHTML=alerts;
 } else body.innerHTML = `<header class="cycle-header">${back?btn('戻る',{kind:'BACK'},false,busy):''}
  <div><b>${compactBattle?'戦闘':names[s.view]||s.view}</b>${s.view==='TITLE'||departureMapView||fieldSceneView?'':'<small>'+esc(s.site.label)+'</small>'}</div>${currency}${pause}</header>
  ${battleView?build.compactCombat?combatSummary.battleStatus(s):
    '<div class="cycle-battle-pinned">'+vitals(s)+message(busy?'行動を処理中':s.view==='BATTLE'?'主人公の手番':'行動を選択中')+'</div>':''}
  <main class="cycle-content" tabindex="0"${compactBattle?' data-battle-revision="'+s.revision+'"':''}>${compactBattle?
    '<div class="cycle-combat-alerts">'+alerts+'</div>'+battleScene(s)+combatSummary.actionLog(s):alerts+content(s)}</main>
  ${commands}`;
 const actor = body.querySelector('[data-walk-party]');
 if(actor)setWalkPosition(actor,walkPosition);
 const area = body.querySelector('main');
 const panel = body.querySelector('.cycle-combat-panel-body');
 if (compactBattle) {
  const highlighted = s.view==='TARGET'?s.battle.selection.targetId:null;
  for(const unit of area.querySelectorAll('[data-battle-unit]'))unit.classList.toggle('is-targeted',unit.dataset.battleUnit===highlighted);
 }
 if (scale === 2 && !compactBattle) {
  const secondary = [...body.querySelectorAll('.cycle-footer button')].slice(1);
  if (secondary.length) {
   const group = document.createElement('div');
   group.className = 'cycle-inline-actions';
   secondary.forEach(button=>group.append(button));
   area.append(group);
  }
 }
 area.setAttribute('aria-label', compactBattle?'戦場':names[s.view]||s.view);
 (panel||area).scrollTop = scrollByView.get(s.view)||0;
 const fromMap=oldView==='MAP'&&s.view==='JOURNEY_RESULT';
 if (inside || (panelOpen && !oldPanel) || (oldPanel && compactBattle) || fromMap) {
  const restoring = oldView==='SUSPENDED' && !suspended;
  const desired = oldPanel&&s.view==='BATTLE'&&!busy?combatOpener:
    restoring&&!panelOpen?interruptedFocus:fromMap?JSON.stringify({kind:'OPEN_MAP'}):oldView===s.view?oldFocus:null;
  const button = [...body.querySelectorAll('[data-input]')].find(e=>e.dataset.input===desired&&!e.disabled);
  const scaleControl = active?.id==='cycle-text-scale' && suspended ? body.querySelector('#cycle-text-scale') : null;
  (scaleControl||button||panel||area).focus({preventScroll:true});
  if (restoring) interruptedFocus = null;
 }
 document.getElementById('prototype-status').textContent = s.runtimeVersion+' / 一時メモリのみ / 入力記録 '+session.trace().filter(t=>t.source==='UI').length+'件';
 updateAutomaticProgress(busy, suspended);
}
function dispatch(input){
 if(input.kind==='SUSPEND_SESSION')interruptedFocus=JSON.stringify(input);
 if(input.kind==='BATTLE_PANEL'&&body.dataset.view==='BATTLE')combatOpener=JSON.stringify(input);
 if(['SELECT_ABILITY','ATTACH_DIRECTIVE'].includes(input.kind))scrollByView.delete('TARGET');
 if(input.kind==='INSPECT_SKILL')scrollByView.delete('SKILL_DETAIL');
 const resetView=({OPEN_PROLOGUE:'OPENING_SCENE',WORLD_OBSERVE_SUPPLY:'WORLD',WORLD_CONTACT_SUPPLY:'WORLD',WORLD_BUY_MEDICINE:'WORLD',WORLD_USE_MEDICINE:'WORLD',WORLD_CLAIM_SALVAGE:'WORLD',OPEN_WORLD:'WORLD',CONFIRM_MEDICINE_BUY:'WORLD_BUY_CONFIRM',CONFIRM_MEDICINE_TREAT:'WORLD_TREAT_CONFIRM',CONFIRM_SALVAGE:'WORLD_SALVAGE_CONFIRM',OPEN_STORY:'STORY',NEXT_STORY:'STORY',OPEN_GROWTH:'GROWTH',GROWTH_TAB:'GROWTH',CONFIRM_LOADOUT:'LOADOUT_CONFIRM',APPLY_LOADOUT:'GROWTH'})[input.kind];
 if(resetView){scrollByView.delete(resetView);if(body.dataset.view===resetView)body.querySelector('main').scrollTop=0;}
 if(input.kind==='START_BATTLE'||input.kind==='ENCOUNTER'){for(const key of ['BATTLE',...Object.keys(combatPanelNames)])scrollByView.delete(key);combatOpener=null;}
 session.dispatch(input);
 render();
}
function reset(){const seedField=document.getElementById('prototype-seed');if(!seedField.value||!seedField.checkValidity()){seedField.reportValidity();return;}body.dataset.view='';body.dataset.lastFieldSite='';lastTouchInput=null;stopTimer();automaticCount=0;interruptedFocus=null;openingBackgroundOpen=false;scrollByView.clear();session=createCyclePrototype({startAtTitle:showSessionControls,explorationStyle:document.getElementById('prototype-exploration-style').value,directFieldBattle:build.directFieldBattle,autoRecoverAtBase:build.autoRecoverAtBase,departureStyle:document.getElementById('prototype-departure-style').value,openingStyle:document.getElementById('prototype-opening-style').value,seed:Number(document.getElementById('prototype-seed').value),rosterSize:Number(document.getElementById('prototype-roster').value)});render();}
body.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled)return;
 // A touch double-click can span two different controls when the first tap changes views.
 const touch=event.pointerType==='touch'||event.sourceCapabilities?.firesTouchEvents;
 const inputKey=body.dataset.view+' '+(button.dataset.input||'');
 if(event.detail>1&&(!touch||inputKey===lastTouchInput))return;
 if(touch)lastTouchInput=inputKey;
 if(button.hasAttribute('data-field-sheet')){
  if(!queuedWalk){
   button.focus({preventScroll:true});
   document.getElementById(button.dataset.fieldSheet).showModal();
  }
  return;
 }
 if(button.hasAttribute('data-field-sheet-close')){button.closest('dialog').close();return;}
 if(button.matches('[data-walk-target],[data-walk-ground]'))approach(event,button);
 else if(button.dataset.input)dispatch(JSON.parse(button.dataset.input));
});
body.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&body.dataset.combatPanelOpen==='true'){
  event.preventDefault();
  dispatch({kind:'CLOSE_COMBAT_PANEL'});
 }
});
document.getElementById('prototype-reset').addEventListener('click',reset);
const scaleField = document.getElementById('prototype-scale');
function changeScale(value) {
 scale = Number(value);
 scaleField.value = value;
 render();
}
scaleField.addEventListener('change',e=>changeScale(e.target.value));
body.addEventListener('change',e=>{if(e.target.id==='cycle-text-scale')changeScale(e.target.value);});
document.getElementById('prototype-export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({...session.reproduction(),build},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='necromance-ui-prototype-inputs.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopTimer();cancelWalk();}else render();});
window.cyclePrototype={snapshot:()=>session.snapshot(),trace:()=>session.trace(),reproduction:()=>({...session.reproduction(),build})};
reset();
