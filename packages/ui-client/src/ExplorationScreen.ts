import type {CombatActor,GameRuntime} from '@necromance/core-runtime';
import {SPOTS,SPOT_DEPTHS,CardinalEconomyRules as Economy,CardinalTrapRules as Traps,type MealGrade} from '@necromance/cardinal-engine';
import {preparationActorPortrait} from './PreparationScreen.js';
import {uiEscape as esc,uiIcon,uiButton as button,uiSectionHeading as section,type UIIconName} from './UIPrimitives.js';

const roles={PLAYER:'自分',DPS:'攻撃役',TANK:'守備役',HEAL:'回復役',ENEMY:'敵'};
const hazards={POISON:'毒',PARALYSIS:'麻痺',FREEZE:'凍結',DARKNESS:'暗闇'};
const ailments:Record<string,string>={AIL_01_POISON:'毒',AIL_02_BURN:'火傷',AIL_03_BLEED:'出血',AIL_04_PARALYSIS:'麻痺',AIL_05_FREEZE:'凍結',AIL_06_CURSE:'呪い'};
const number=(n:number)=>n.toLocaleString('ja-JP',{maximumFractionDigits:1});
const pct=(n:number)=>`${number(n*100)}%`;
const nodeInfo:Record<string,{name:string;description:string;icon:UIIconName}>={
 NODE_01_NORMAL:{name:'通常巡回域',description:'魔獣との戦闘が待つ道。',icon:'sword'},
 NODE_02_ELITE:{name:'精鋭魔獣の縄張り',description:'強敵の気配。戦いに備えて進もう。',icon:'claw'},
 NODE_03_TRAP_CHEST:{name:'封印された宝箱',description:'罠の解除を試みるか、そのまま開けるかを選べます。',icon:'chest'},
 NODE_04_ANTI_CRYSTAL:{name:'結晶無効化密室',description:'帰還結晶が封鎖される連戦。',icon:'lock'},
 NODE_05_SAFE_CAMP:{name:'安全な野営地',description:'料理で回復し、探索を立て直せます。',icon:'fire'},
 NODE_06_VIP_RESCUE:{name:'調査隊の救難信号',description:'調査隊の救援へ向かう道。',icon:'shield'},
 NODE_07_RED_AMBUSH:{name:'背教者の伏兵',description:'背教者との戦闘が待ち受けています。',icon:'sword'},
 NODE_08_MONOLITH:{name:'刻印石碑',description:'石碑を調べ、刻まれた記録を読み解きます。',icon:'log'},
};
function meter(value:number,max:number,key='hp'){return `<i class="ui-meter" data-meter="${key}" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,value/Math.max(1,max)*100))}%"></i></i>`;}
function header(g:GameRuntime){
 const index=SPOTS.indexOf(g.save.run.activeSpotId),max=SPOT_DEPTHS[index],depth=Math.min(g.save.run.currentDepth,max),name=Object.values(g.ecosystem.context.spots)[index];
 return `<header class="expedition-heading"><div><span>第${g.floor}層 / 探索中</span><h1>${esc(name)}</h1><p>開拓 ${g.state.spotExplorePct[index]}%</p></div><div class="expedition-depth"><span>${g.save.run.currentDepth>max?'探索完了':'現在の深度'}</span><strong>${depth}<small> / ${max}</small></strong></div></header>`;
}
function conditions(a:CombatActor){return Object.entries(a.ailments).filter(([,value])=>(value?.remaining??0)>0).map(([key])=>ailments[key]??key).join('・');}
function party(g:GameRuntime){return `<section class="expedition-party" aria-label="パーティーの状態"><div class="expedition-party-heading"><h2>四人の状態</h2><span>HP / SP</span></div><div class="expedition-roster">${g.party.map(a=>{
 const w=a.role==='PLAYER'?g.save.inventory.playerEquippedWeapon:g.save.inventory.allies.find(ally=>ally.actor.id===a.id)!.equippedWeapon,state=conditions(a);
 return `<article class="expedition-member" data-actor="${esc(a.id)}" ${a.hp<=0?'data-downed="true"':''} aria-label="${esc(a.name)}・${roles[a.role]}、HP ${number(a.hp)} / ${number(a.maxHp)}、SP ${number(a.sp)} / ${number(a.maxSp)}${state?`、${state}`:''}"><div class="expedition-member-art">${preparationActorPortrait(g,a,w)}</div><span class="expedition-role">${roles[a.role]}</span><h3 title="${esc(a.name)}">${esc(a.name)}</h3><div class="expedition-vital"><small>HP</small><b>${number(a.hp)}</b></div>${meter(a.hp,a.maxHp)}<div class="expedition-vital"><small>SP</small><b>${number(a.sp)}</b></div>${meter(a.sp,a.maxSp,'sp')}${a.hp<=0?'<em>戦闘不能</em>':state?`<em>${esc(state)}</em>`:''}</article>`;
 }).join('')}</div></section>`;}
function supplies(g:GameRuntime){const run=g.save.run,food=g.save.inventory.playerIngredients??Economy.emptyIngredients();return `<details class="expedition-supplies"><summary><span>携帯品・手持ちを確認</span><b>${number(run.collectedCol)} Col <small>/ 未鑑定 ${run.unappraisedLoot.length}</small></b></summary><div class="ui-surface"><h2>自分の携帯品</h2><dl><div><dt>携帯Col</dt><dd>${number(run.collectedCol)}</dd></div><div><dt>未鑑定の武具</dt><dd>${run.unappraisedLoot.length}点</dd></div><div><dt>低級 / 中級 / 上級鉱石</dt><dd>${run.collectedOres.lowOre} / ${run.collectedOres.midOre} / ${run.collectedOres.highOre}</dd></div><div><dt>上肉 / ハーブ / 兎肉</dt><dd>${food.meat} / ${food.herb} / ${food.rabbit}</dd></div></dl><p class="ui-note">携帯Col・鉱石・未鑑定品は、帰還すると所持資産へ移ります。</p><h2>四人の手持ち</h2><p class="ui-note">回復薬 / 万能薬。仲間はそれぞれの手持ちを使います。</p><dl>${g.party.map(a=>`<div><dt>${esc(a.name)}</dt><dd>${a.potions.hp} / ${a.potions.cleanse}</dd></div>`).join('')}</dl><p class="ui-note">HP/SPの上限</p><dl>${g.party.map(a=>`<div><dt>${esc(a.name)}</dt><dd>${number(a.maxHp)} / ${number(a.maxSp)}</dd></div>`).join('')}</dl></div></details>`;}
function status(g:GameRuntime){
 const run=g.save.run,pending=run.pendingTrapEffects?.effects.map(e=>hazards[e]).join('・');
 return `<div class="expedition-status"><span>${uiIcon(run.isAntiCrystalLocked?'lock':'dark')}${run.isAntiCrystalLocked?'帰還結晶 封鎖中':'帰還結晶 使用可能'}</span><span class="expedition-carry">${number(run.collectedCol)} Col / 未鑑定 ${run.unappraisedLoot.length}</span>${run.environmentWard?'<span>石碑の加護</span>':''}${run.activeCampMealBuff?`<span>料理効果あり</span>`:''}</div>${pending?`<p class="ui-warning trap-warning">次の戦闘：${pending} / 開幕${Traps.rules.openingCounts}カウント</p>`:''}${run.isAntiCrystalLocked?'<p class="ui-warning">封鎖が解けるまで帰還できません。</p>':''}`;
}
function routes(g:GameRuntime){
 const cards=g.routeCards(),index=SPOTS.indexOf(g.save.run.activeSpotId);
 return `<section class="expedition-routes" aria-labelledby="expedition-route-heading"><div class="expedition-route-heading"><h2 id="expedition-route-heading">${cards.length?'進む道を選ぶ':'このルートの最奥へ到達'}</h2><span>${cards.length?`${cards.length}つの分岐`:''}</span></div>${cards.length?`<p class="expedition-route-note">索敵で分かった場所だけ、内容を表示しています。</p><div class="expedition-paths">${cards.map(({node,revealed,encounterKind},i)=>{
 // Unknown cards must not expose the planned encounter through text, icons or attributes.
 let info=revealed?nodeInfo[node.type]:undefined;
 if(revealed&&encounterKind)info={name:encounterKind==='GOLDEN_BUG'?'黄金結晶虫の気配':'ラグー・ラビットの気配',description:'希少な魔獣の気配を捉えています。',icon:'claw'};
 else if(revealed&&node.terminal&&index===3)info={name:'中ボスの封印室',description:'封印機構を守る強敵との戦い。',icon:'claw'};
 else if(revealed&&node.terminal&&index===2)info={name:'前線防衛戦',description:'前線を守り、奥への道を開く戦い。',icon:'shield'};
 const done=g.state.resolvedNodes.includes(node.id)||g.state.spotExplorePct[index]>=100,name=info?.name??['正面回廊','脇道の小部屋','奥へ続く通路'][i];
 return `<button type="button" id="route-lane-${node.lane}" class="route-card expedition-route" data-action="node" data-value="${node.lane}" data-route-knowledge="${revealed?'known':'unknown'}"><span class="expedition-route-icon">${uiIcon(info?.icon??'chevron')}<small>0${i+1}</small></span><span class="expedition-route-copy"><span class="expedition-route-meta">${revealed?'索敵済み':'未確認'}${node.terminal?' / 最奥':''}</span><strong>${esc(name)}</strong>${info?`<span class="expedition-route-description">${esc(info.description)}</span>`:''}<small>${done?'開拓済み':`開拓 +${Math.min(node.progress,100-g.state.spotExplorePct[index])}%`}</small></span>${uiIcon('chevron')}</button>`;
 }).join('')}</div>`:'<p class="ui-note">集めた資源を街へ持ち帰り、次の探索に備えましょう。</p>'}</section>`;
}
function mealDescription(grade:MealGrade){
 const m=Economy.meal(grade),effects:string[]=[];
 for(const [label,value] of [['最大HP',m.maxHpBps],['物理防御',m.defBps],['物理・属性攻撃',m.atkBps],['全基礎能力',m.allStatsBps],['会心率',m.critRateBps]] as const)if(value)effects.push(`${label} +${pct(value/10000)}`);
 if(m.turnSpRegen)effects.push(`毎ターンSP +${m.turnSpRegen}`);
 if(m.environmentSlipMultiplier!==1)effects.push(`環境ダメージを${pct(m.environmentSlipMultiplier)}に軽減`);
 if(m.lootMultiplier!==1)effects.push(`固有武具・上級鉱石の抽選率 ${m.lootMultiplier}倍`);
 return effects.join(' / ');
}
function camp(g:GameRuntime){const food=g.save.inventory.playerIngredients??Economy.emptyIngredients();return `<section class="expedition-event expedition-camp"><span class="ui-kicker">野営地 / 休息</span><h2>火を囲み、次の道へ</h2><p class="ui-note">料理は全員に有効です。効果は次の料理で上書きされ、帰還か階層主討伐まで続きます。</p><p class="expedition-ingredients">上肉 ${food.meat} / ハーブ ${food.herb} / 兎肉 ${food.rabbit}</p><div class="expedition-meals">${(Object.keys(Economy.rules.meals) as MealGrade[]).map(grade=>{const m=Economy.meal(grade),missing=(Object.keys(food) as (keyof typeof food)[]).filter(k=>food[k]<m.cost[k]);return `<article class="ui-surface"><div class="expedition-meal-heading">${uiIcon('fire')}<h3>${esc(m.name)}</h3></div><b class="expedition-meal-recovery">全員のHP/SP ${pct(m.healPct)}回復</b><p class="ui-note">${mealDescription(grade)}</p><p class="expedition-meal-cost">必要な食材：上肉 ${m.cost.meat} / ハーブ ${m.cost.herb} / 兎肉 ${m.cost.rabbit}</p>${button('この料理で休む','cook',grade,{disabled:missing.length>0,primary:missing.length===0,icon:'fire'})}${missing.length?'<p class="ui-note">食材が足りません。</p>':''}</article>`;}).join('')}</div></section>`;}
function chest(g:GameRuntime){const c=g.chestOffer!,r=Traps.rules;return `<section class="expedition-event chest-choice"><span class="ui-kicker">探索中の発見</span><h2>封印された宝箱</h2><p class="ui-note">罠を解除するか、そのまま開けるかを選ぼう。</p><div class="expedition-chest-mark" aria-hidden="true">${uiIcon('chest')}</div><div class="ui-surface"><div class="expedition-chest-rate"><span>解除成功率</span><b>${Math.round(c.disarmChance*100)}<small>%</small></b></div><p class="ui-note">解除は無料です。そのまま開けると必ず罠の判定があります。</p><p class="ui-warning">解除失敗・強行時：${pct(r.mimicChanceOnFailure)}でミミック戦。それ以外は、全員が最大HPの${pct(r.partyDamagePct)}のダメージを受け、次の戦闘でも開幕${r.openingCounts}カウントの間、罠の効果が続きます。</p><p class="ui-note">解除に成功すると、罠の被害を受けずに入手できます。ミミックに勝利すると、素材・Colは${r.mimic.treasureMultiplier}倍、武具は確定レア。</p><div class="expedition-chest-actions">${button('罠解除を試みる','chest','DISARM',{primary:true,icon:'shield'})}${button('そのまま開ける','chest','OPEN',{icon:'chest'})}</div></div></section>`;}
export function explorationScreen(g:GameRuntime){
 if(g.atTown)return `<div class="jrpg-page expedition" data-expedition="town"><header class="ui-page-heading"><span>探索の支度</span><h1>出発の準備</h1><p>地図で行き先を選び、探索へ出発しよう。</p></header>${party(g)}<p class="ui-note">編成や装備の変更、補給は主街で行えます。</p>${button('編成・作戦','town-tab','party',{icon:'tactics'})}</div>`;
 const event=g.save.run.pendingCamp?'camp':g.chestOffer?'chest':'routes',ready=g.save.run.activeSpotId===SPOTS[5]&&!!(g.state.milestoneFlags&256);
 return `<div class="jrpg-page expedition" data-expedition="${event}">${header(g)}${status(g)}${party(g)}${event==='camp'?camp(g):event==='chest'?chest(g):routes(g)}${event==='routes'&&ready?`<section class="ui-surface expedition-boss">${section('階層主への道',g.state.bossRoomState===2?'討伐済み':'大扉を発見')}${button('階層主へ挑む','boss','',{disabled:g.state.bossRoomState===2||g.quests.missingForBoss().length>0,icon:'claw',primary:true})}${g.quests.missingForBoss().length?'<p class="ui-note">未報告の決戦準備があります。街の依頼手帳を確認してください。</p>':''}</section>`:''}${supplies(g)}<div class="expedition-utilities">${button('ソウル','navigate','lab',{icon:'dark'})}</div></div>`;
}
export function explorationConsole(g:GameRuntime){
 if(g.atTown)return `${button('主街','navigate','town',{icon:'chevron'})}${button('ワールドマップを開く','navigate','map',{primary:true,icon:'map'})}`;
 const returnLabel=g.save.run.pendingCamp?'料理せず街へ帰還':g.save.run.pendingChest?'開けずに街へ帰還':'街へ帰還する';
 return `${button('地図','navigate','map',{icon:'map'})}${button('手帳','navigate','journal',{icon:'log'})}${button(g.save.run.isAntiCrystalLocked?'帰還結晶 封鎖中':returnLabel,'return','',{disabled:g.save.run.isAntiCrystalLocked,icon:g.save.run.isAntiCrystalLocked?'lock':'chevron',id:'expedition-return'})}`;
}
