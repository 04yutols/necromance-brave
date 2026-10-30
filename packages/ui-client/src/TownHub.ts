import type {GameRuntime} from '@necromance/core-runtime';
import {CardinalProgressionRules as Progression,CardinalWorldRules} from '@necromance/cardinal-engine';
import {uiEscape as esc,uiButton as button,uiIcon,uiSectionHeading as section,type UIIconName} from './UIPrimitives.js';
import {preparationActorPortrait} from './PreparationScreen.js';

export interface TownNextAction {kind:string;label:string;detail:string;tag:string;destination?:string;focus?:string;questId?:string}
/** Inspect current progress without accepting, reporting or advancing anything. */
export function townNextAction(g:GameRuntime):TownNextAction{
 const quests=g.quests.enabled?g.quests.views():[],reports=quests.filter(q=>q.ready&&!q.claimed);
 if(reports.length)return{kind:'report',label:'依頼を報告する',tag:`報告待ち ${reports.length}件`,detail:'達成した依頼があります。依頼手帳で内容と報酬を確かめられます。',destination:'quests',questId:reports[0].id};
 const points=g.save.profile.unallocatedStatPoints;
 if(points>0)return{kind:'growth',label:'能力ポイントを振り分ける',tag:`未使用 ${points}pt`,detail:'四つの能力から、伸ばすものを選べます。',focus:'town-growth'};
 const recovery=(g.save.inventory.recoveryParcels??[]).reduce((n,p)=>n+p.items.length,0);
 if(recovery)return{kind:'recovery',label:'未回収の武具を確認する',tag:`回収待ち ${recovery}点`,detail:'情報屋で、回収品と必要な費用を確かめられます。',destination:'broker'};
 const reserve=g.save.inventory.milestonePotionReserve??0;
 if(reserve>0&&g.save.inventory.player.potions.cleanse<99)return{kind:'supplies',label:'受取待ちの補給を確認する',tag:`浄化薬 ${reserve}個`,detail:'情報屋の依頼欄で浄化薬を受け取れます。',destination:'broker'};
 if(g.state.bossRoomState===2&&g.floor<100&&g.save.profile.highestFloorReached>g.floor)return{kind:'next-floor',label:'次の階層へ向かう',tag:'階層主 討伐済み',detail:'地図から次の階層へ進めます。残った依頼も確認できます。',destination:'map'};
 if(g.state.bossRoomState===2&&g.floor===100)return{kind:'complete',label:'第100層の攻略記録を確認する',tag:'全階層 攻略済み',detail:'到達済みの階層へ戻り、育成や残った依頼を続けられます。',focus:'town-travel'};
 const activeCount=Object.values(g.save.profile.partyQuests?.instances??{}).filter(q=>q.status==='ACCEPTED').length,offers=quests.filter(q=>'accepted' in q&&!q.accepted&&q.unlocked&&!q.claimed);
 if(offers.length&&activeCount<CardinalWorldRules.rules.world.maxActiveQuests)return{kind:'accept',label:'受注できる依頼を確認する',tag:`未受注 ${offers.length}件`,detail:'依頼手帳で目的を選び、四人で受注できます。',destination:'quests',questId:offers[0].id};
 if((g.state.milestoneFlags&256)!==0&&g.state.bossRoomState!==2&&g.quests.missingForBoss().length===0)return{kind:'boss',label:'階層主への道を確認する',tag:'決戦準備 完了',detail:'地図から大扉へ進めます。挑む前に装備と作戦を確かめましょう。',destination:'map'};
 const objective=quests.find(q=>!q.claimed&&q.unlocked&&q.requiredForBoss)??quests.find(q=>!q.claimed&&q.unlocked);
 if(objective){const progress=objective.progress.find(p=>p.value<p.required);return{kind:'quest',label:objective.title,tag:objective.requiredForBoss?'決戦準備の依頼':'進行中の依頼',detail:progress?`${progress.label} ${progress.value} / ${progress.required}`:'依頼手帳で進捗を確認できます。',destination:'quests',questId:objective.id};}
 return{kind:'depart',label:'次の探索へ備える',tag:`開拓 ${g.state.exploreProgressPct}%`,detail:'編成と装備を整えたら、地図から探索先を選びましょう。'};
}

function townName(name:string){const parts=name.match(/^(.+?(?:都市|層))(.+)$/);return(parts?[parts[1],parts[2]]:[name]).map(part=>`<span class="town-name-part">${esc(part)}</span>`).join('');}
function townBackdrop(seed:number){
 const windows=Array.from({length:14},(_,i)=>{const x=12+i*26,y=49+(i%3)*18,on=((seed>>>0)+i*17)%4!==0;return`<rect x="${x}" y="${y}" width="5" height="9" fill="${on?'#e6b779':'#344b50'}" opacity="${on?'.45':'.6'}"/>`;}).join('');
 return `<svg class="town-backdrop" viewBox="0 0 390 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="town-sky" x2="0" y2="1"><stop stop-color="#132530"/><stop offset="1" stop-color="#53605b"/></linearGradient><linearGradient id="town-shade"><stop stop-color="#10191af2"/><stop offset="1" stop-color="#10191a12"/></linearGradient></defs><path fill="url(#town-sky)" d="M0 0H390V200H0Z"/><path d="M0 100V30L42 10L78 35V96H97V59L142 29L181 60V105H206V41L245 17L281 44V106H297V21L344 0L390 25V152H0Z" fill="#23373c" stroke="#65766a" stroke-opacity=".3"/>${windows}<path d="M274 151V79Q313 21 353 79V151H339V83Q313 47 288 83V151Z" fill="#182a30" stroke="#9c9c7d" stroke-opacity=".3"/><path d="M289 151V87Q314 53 338 87V151Z" fill="#0c1b24"/><path d="M0 147H390V200H0Z" fill="#263a3e"/><path d="M0 153H390M0 168H390M0 188H390M25 147L0 200M109 147L67 200M196 147L191 200M277 147L314 200M352 147L390 200" stroke="#8e9b8226"/><path d="M360 30V146M348 59H372L366 42H354ZM353 62H367V85H353Z" fill="#1b2d32" stroke="#a5a17b66"/><path d="M357 65H363V80H357Z" fill="#eac17a" opacity=".8"/><path d="M0 0H390V200H0Z" fill="url(#town-shade)"/></svg>`;
}
function actionTile(action:TownNextAction){
 if(action.kind==='depart')return '';
 const attrs=action.destination?`data-town-go="${esc(action.destination)}" ${action.questId?`data-town-quest="${esc(action.questId)}"`:''} data-town-task="${action.kind}"`:action.focus?`data-town-focus="${esc(action.focus)}"`:'',tag=attrs?'button':'div';
 return `<${tag} ${attrs?'type="button"':''} class="town-next" data-town-next="${action.kind}" ${attrs} ${attrs?`aria-label="${esc(action.label)}" aria-description="${esc(action.detail)}"`:''}><span class="town-next-head"><span>次の行動</span><b>${esc(action.tag)}</b></span><strong>${esc(action.label)}${attrs?uiIcon('chevron'):''}</strong><p>${esc(action.detail)}</p></${tag}>`;
}
export function townHub(g:GameRuntime,loreHtml=''){
 const save=g.save,p=save.inventory.player,w=save.inventory.playerEquippedWeapon,wallet=save.inventory.playerWallet,action=townNextAction(g),roles={DPS:'攻撃役',TANK:'守備役',HEAL:'回復役'},xp=Progression.requiredXp(save.profile.playerLevel),levelCap=Progression.levelCap(g.floor,!!(g.state.milestoneFlags&2));
 const facilities:[string,string,string,UIIconName][]=[['quests','依頼手帳','受注・進捗・報告','log'],['forge','鍛冶','武器の強化と刻印','strike'],['shop','武具店','武器と消耗品の売買','sword'],['broker','情報屋','噂・道標・救援回収','tactics'],['skills','剣技手帳','技の効果と習得条件','thrust'],['cloud','保存同期','端末保存とクラウド','shield']];
 return `<div class="jrpg-page town-hub" data-town-hub><header class="hero town-hero">${townBackdrop(save.profile.masterSeed+g.floor)}<div class="town-hero-copy"><span>第${g.floor}層 / 冒険の拠点</span><h1 aria-label="${esc(g.ecosystem.context.spots.town)}">${townName(g.ecosystem.context.spots.town)}</h1><p>${esc(p.name)} <b>Lv.${p.level}</b></p><small>開拓 ${g.state.exploreProgressPct}%</small></div><div class="town-hero-actor">${preparationActorPortrait(g,p,w)}</div></header>
 <div class="town-body">${actionTile(action)}<div class="town-preparation-links">${button('編成・作戦','town-tab','party',{icon:'tactics'})}${button('装備の比較','town-tab','equipment',{icon:'sword'})}</div>${button('地図から探索へ','navigate','map',{primary:true,icon:'chevron',id:'town-depart'})}
 <section class="town-facilities" aria-label="街の施設">${section('街の施設')}<div class="town-facility-grid">${facilities.map(([id,label,detail,icon])=>`<button type="button" class="ui-choice town-facility" data-action="town-tab" data-value="${id}" aria-label="${label}">${uiIcon(icon)}<span><strong>${label}</strong><small>${detail}</small></span>${uiIcon('chevron')}</button>`).join('')}</div></section>
 <section class="town-allies" aria-label="仲間の近況">${section('四人の戦支度','仲間は帰還時に装備を更新')}<div class="town-ally-grid">${save.inventory.allies.map(a=>`<article><div class="town-ally-art">${preparationActorPortrait(g,a.actor,a.equippedWeapon)}</div><span>${roles[a.actor.role as keyof typeof roles]}</span><h3 title="${esc(a.actor.name)}">${esc(a.actor.name)}</h3><p>HP <b>${a.actor.hp}</b><small> / ${a.actor.maxHp}</small></p></article>`).join('')}</div><p class="ui-note">自分と三人の仲間で探索します。役割や作戦は編成画面で確認できます。</p></section>
 <section id="town-growth" class="ui-surface town-growth" tabindex="-1" aria-label="能力の振り分け">${section('冒険者の成長',`未使用 ${save.profile.unallocatedStatPoints}pt`)}<div class="town-level"><strong>${esc(p.name)}</strong><span>Lv.${save.profile.playerLevel}</span></div><p class="experience">XP ${p.experience??0} / ${xp} ・ Lv上限 ${levelCap}</p><div class="stat-grid">${(['STR','VIT','AGI','DEX'] as const).map(s=>button(`${s} ${p.stats[s]} +`,'stat',s,{disabled:save.profile.unallocatedStatPoints<=0})).join('')}</div><p class="ui-note">筋力・耐久・敏捷・器用さを伸ばせます。ポイントの使用は各ボタンで確定します。</p></section>
 <section class="ui-surface town-supplies" aria-label="所持資源">${section('所持資源')}<dl>${([['所持金',`${wallet.col} Col`],['低級鉱石',wallet.lowOre],['中級鉱石',wallet.midOre],['上級鉱石',wallet.highOre],['魂の粉塵',wallet.soulDust],['回復薬',p.potions.hp],['万能薬',p.potions.cleanse]] as const).map(([name,value])=>`<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl></section>
 <section class="ui-surface town-conversations">${section('仲間と武具の記録')}${button('主武器の記録を読む','item-lore',w.id,{icon:'log'})}${save.inventory.allies.map(a=>`<div>${button(a.actor.name+'と話す','talk',a.actor.role,{icon:'tactics'})}${button(a.actor.name+'の武具を読む','item-lore',a.equippedWeapon.id,{icon:'log'})}</div>`).join('')}</section>${loreHtml}
 ${(save.profile.highestFloorReached>1||save.floors[99].bossRoomState===2)?`<section id="town-travel" class="ui-surface" tabindex="-1" aria-label="到達済みの階層">${section('到達済みの階層')}${save.profile.highestFloorReached>1?`<label class="ui-field">到達済み階層<select id="return-floor" aria-label="到達済み階層">${Array.from({length:save.profile.highestFloorReached},(_,i)=>`<option value="${i+1}" ${g.floor===i+1?'selected':''}>第${i+1}層${save.floors[i].bossRoomState===2?' / 守護者討伐済':''}</option>`).join('')}</select></label>${button('この階層の街へ','move-floor')}`:''}${save.floors[99].bossRoomState===2?'<h2>第100層攻略記録</h2><p class="ui-note">現バージョンの攻略はここで完結です。到達済み階層で探索・育成・残る依頼を続けられます。階層主の再討伐はできません。天空の巨塔は次版の範囲です。</p>':''}</section>`:''}
 </div></div>`;
}
