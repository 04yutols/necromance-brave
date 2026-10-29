import {CardinalSwordSkillRules as SwordRules} from '@necromance/cardinal-engine';
import {EnvironmentalAuraResolver,STANCES,type GameRuntime} from '@necromance/core-runtime';

export type BattleTab='skills'|'items'|'tactics'|'log';
interface BattleOptions {open:boolean;targetRow:'FRONT'|'BACK';tier:number;tab:BattleTab;playerArt:string;enemyArt:string}
const esc=(v:unknown)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const bar=(current:number,max:number,kind:string)=>`<div class="progress-track ${kind}"><span style="width:${Math.max(0,Math.min(100,current/Math.max(1,max)*100))}%"></span></div>`;
const glyphs={sword:'M6 18L17 3L21 3L21 7L9 19M4 14L12 22M7 18L3 22',shield:'M12 3L21 6V12Q20 19 12 23Q4 19 3 12V6ZM8 12L11 15L17 9',flask:'M9 3H15M10 3V10L4 20Q3 22 6 22H18Q21 22 20 20L14 10V3M7 16H17',tactics:'M4 5H20M4 12H20M4 19H20M8 3V7M16 10V14M10 17V21',log:'M5 3H20V22H5Q2 22 2 19V6Q2 3 5 3M7 8H16M7 13H16M7 18H12',switch:'M3 8H19L15 4M21 17H5L9 21',chevron:'M9 5L16 12L9 19'};
export const battleIcon=(key:keyof typeof glyphs)=>`<svg viewBox="0 0 24 25" aria-hidden="true"><path d="${glyphs[key]}"/></svg>`;
function action(label:string,kind:string,value:string,disabled:boolean,cls='',hint='',icon:keyof typeof glyphs='sword'){
 return `<button class="${cls}" aria-label="${esc(label)}" data-action="${kind}" data-value="${esc(value)}" ${disabled?'disabled':''}>${battleIcon(icon)}<span class="command-copy"><strong>${esc(label)}</strong>${hint?`<small>${esc(hint)}</small>`:''}</span></button>`;
}

function skillDescription(skill:ReturnType<typeof SwordRules.all>[number]){
 const x=skill.execution,parts:string[]=[];
 if(skill.hits>1)parts.push(`${skill.hits}連撃`);
 if(x.critBps)parts.push(`会心率+${x.critBps/100}%`);
 if(skill.tags.includes('STARTER'))parts.push('連撃の起点');
 if(x.defIgnoreBps)parts.push(`防御を${x.defIgnoreBps/100}%無視`);
 if(x.drainBps)parts.push('与ダメージに応じて回復');
 if(!parts.length)parts.push(({SINGLE_FRONT:'前衛の敵1体を攻撃',SINGLE_ANY:'選んだ敵1体を攻撃',SINGLE_BACK:'後衛の敵1体を攻撃',ROW_FRONT:'前衛をまとめて攻撃',ROW_ANY:'選んだ列をまとめて攻撃',ALL_ENEMIES:'すべての敵を攻撃',ALL_FRONT:'前衛をまとめて攻撃'} as const)[skill.target]??'選んだ対象に発動');
 return parts.join(' / ');
}

export function battleScreen(g:GameRuntime,options:BattleOptions){
 const c=g.combat!,e=c.enemy,p=c.party.find(a=>a.role==='PLAYER')!,ready=c.nextActor()?.role==='PLAYER',canParry=c.canPlayerParry;
 const turn=canParry?'counter':ready?'ready':'waiting',intent=e.charging?'charge':e.breakRemaining>0?'break':e.activePostDelay>0?'opening':'normal';
 const decision=canParry?'受け流しの好機':e.breakRemaining>0||e.activePostDelay>0?'追撃の好機':ready?'あなたの行動':'次の行動を確認';
 const available=SwordRules.all(c.skillRulesetVersion).filter(s=>s.weaponType===p.weaponType&&s.unlockProf<=p.proficiency&&(!options.tier||s.tier===options.tier));
 const breakStatus=e.breakRemaining>0?`BREAK ${e.breakRemaining}c`:e.breakRecoveryRemaining>0?`BREAK耐性 ${e.breakRecoveryRemaining}c`:`${Math.floor(e.breakGauge)} / ${e.maxBreak}`;
 const threat=c.rules?.state.rule==='RULE_D_TREASURE_HUNT'?`逃走まで ${c.rules.state.escapeRemaining}c${e.breakRemaining>0?' / BREAKで時計停止':''}`:e.charging?`${e.charging.name} / あと ${e.waitCount} COUNT`:e.parryRemaining>0?`受け流し構え ${e.parryRemaining}c`:e.activePostDelay>0?`敵の硬直 ${e.activePostDelay}c / 攻撃の好機`:e.breakRemaining>0?'体幹崩壊 / 与ダメージ2倍':ready?'剣技を選択、または通常攻撃':'次の行動を見極めよう';
 const hazardLabels={POISON:'毒',PARALYSIS:'麻痺',FREEZE:'凍結',DARKNESS:'暗闇'};
 const roleLabels={PLAYER:'あなた',DPS:'攻撃',TANK:'防衛',HEAL:'支援',ENEMY:'敵'};
 const order=[...c.party,e].filter(a=>a.hp>0).sort((a,b)=>a.waitCount-b.waitCount);
 const skillButtons=c.legacySkills?(['LIGHT','MID','HEAVY'] as const).map((kind,i)=>action(['軽剣技','中剣技','重剣技'][i],'act',kind,!ready||p.sp<[20,35,55][i],'skill-command',`${[20,35,55][i]} SP`)).join(''):available.map(s=>`<button class="skill-command tier-${s.tier}" data-action="skill" data-value="${esc(s.skillId)}" ${!ready||!c.canUseSkill(p,s.skillId,options.targetRow)?'disabled':''} title="${esc(`${skillDescription(s)} / 技熟練 ${(p.skillMastery?.[s.skillId]??0).toFixed(1)}`)}"><span class="skill-mark" aria-hidden="true">${battleIcon(s.tags.includes('THRUST')?'chevron':'sword')}</span><span class="command-copy"><strong>${esc(s.nameJa)}</strong><small>${!ready?'行動待ち':p.sp<c.skillCost(p,s.skillId)?'SP不足':!c.canUseSkill(p,s.skillId,options.targetRow)?'対象なし':s.tags.includes('FIRE')?'炎 / ':s.tags.includes('BOLT')?'雷 / ':''}${ready&&c.canUseSkill(p,s.skillId,options.targetRow)?({SINGLE_FRONT:'前衛単体',SINGLE_ANY:'単体',SINGLE_BACK:'後衛単体',ROW_FRONT:'前衛一列',ROW_ANY:'一列',ALL_ENEMIES:'敵全体',ALL_FRONT:'前衛全体'} as const)[s.target]??'':''}</small>${available.length===1?`<span class="skill-summary">${esc(skillDescription(s))}</span>`:''}</span><span class="skill-cost">${c.skillCost(p,s.skillId)}<small>SP</small></span></button>`).join('');
 const targetPanel=c.rules?`<div class="battle-targets" aria-label="攻撃対象"><button data-action="target" data-value="BODY" aria-pressed="${c.targetId==='BODY'}">本体</button>${c.rules.state.targets.filter(t=>t.hp>0).map(t=>`<button data-action="target" data-value="${esc(t.id)}" aria-pressed="${c.targetId===t.id}">${esc(t.name)} ${t.row==='BACK'?'後衛':'前衛'} ${t.hp}</button>`).join('')}${c.rules.state.vip?`<span>護衛 HP ${c.rules.state.vip.hp}/${c.rules.state.vip.maxHp}</span>`:''}</div>`:'';
 return `<section class="battle-screen" data-turn="${turn}" data-intent="${intent}" aria-label="戦闘フィールドとコマンド">
  <div class="battle-arena"><div class="combat-scene" data-battle-scene><div class="battle-player">${options.playerArt}</div><div class="enemy-stage">${options.enemyArt}</div></div><button class="battle-skip" type="button" hidden>演出を省略</button></div>
  <div class="battle-turns" aria-label="行動順"><span class="turns-label">行動順</span><ol>${order.map((a,i)=>`<li class="${a.role==='ENEMY'?'enemy-turn':''} ${i===0?'current':''}" title="${esc(a.name)} / ${a.waitCount}c"><span>${i===0?'NEXT':String(i+1).padStart(2,'0')}</span><b>${roleLabels[a.role]}</b><small>${a.waitCount}c</small></li>`).join('')}</ol></div>
  <header class="battle-enemy">
   <div class="battle-eyeline"><span>${battleIcon('sword')} ${e.turns===0&&(e.definition.reachableCombat?.openingPartyWaitCounts??0)>0?'敵の先制態勢':g.isAuthorityTrial?'権能試練':e.definition.rank==='FLOOR_BOSS'?'階層主との戦闘':'遭遇戦'}</span><span>PHASE ${e.phase2?2:1}<i></i>CTB <b>${c.timeline.count}</b></span></div>
   <div class="battle-enemy-name"><h1 title="${esc(e.name)}">${esc(e.name)}</h1><span class="battle-rank">${({NORMAL:'通常',ELITE:'精鋭',SUB_BOSS:'中ボス',FLOOR_BOSS:'階層主'} as const)[e.definition.rank]}</span></div>
   <div class="enemy-vitals"><span class="gauge-label">HP</span><div data-enemy-hpbar>${bar(e.hp,e.maxHp,'hp')}</div><span data-enemy-hp>${e.hp} / ${e.maxHp}</span></div>
   <div class="enemy-vitals break-vitals"><span class="gauge-label">体幹</span><div data-enemy-breakbar>${bar(e.breakGauge,e.maxBreak,'break')}</div><span data-enemy-break>${esc(breakStatus)}</span></div>
   ${(e.openingBreakResistanceRemaining??0)>0?`<div class="battle-mechanic"><span>開幕体幹耐性 ${e.openingBreakResistanceRemaining}c / 3段スイッチで突破</span></div>`:''}
  </header>  <div class="battle-party" aria-label="仲間の状態">${c.formation.slots.map(id=>c.party.find(a=>a.id===id)!).map(a=>`<article class="actor-card ${c.formation.isFront(a)?'front':''} ${a.hp<=0?'downed':''}" data-battle-actor="${esc(a.id)}" data-health="${a.hp<=0?'down':a.hp/a.maxHp<=.25?'low':'normal'}"><div class="party-heading"><span class="role">${a.role}</span><span class="party-row">${c.formation.isFront(a)?'前':'後'}</span></div><div class="ally-name" title="${esc(a.name)}">${esc(a.name)}</div><div class="party-hp"><span data-party-hp>${a.hp}</span><small>HP</small></div>${bar(a.hp,a.maxHp,'hp')}<div class="party-sp"><span>SP</span><b data-party-sp>${a.sp}</b></div>${bar(a.sp,a.maxSp,'sp')}<span class="sr-only" data-resources>HP ${a.hp} / ${a.maxHp} ・ SP ${a.sp}</span>${a.trapConditions?`<span class="combat-conditions">${a.trapConditions.effects.map(v=>hazardLabels[v]).join('・')} ${a.trapConditions.remaining}c</span>`:''}${a.activePostDelay>0?`<span class="sr-only">硬直${a.activePostDelay}c</span>`:''}</article>`).join('')}</div>

  <div class="battle-situation"><span class="situation-emblem" aria-hidden="true">${battleIcon(canParry?'shield':e.charging?'chevron':'sword')}</span><div class="situation-copy"><strong data-battle-decision>${decision}</strong><span class="threat">${esc(threat)}</span></div>${!ready?action(canParry?'構えず進む':'戦況を進める','wait','',false,'battle-advance','','chevron'):''}</div>
  <button type="button" class="battle-menu" data-battle-open="tactics" aria-label="戦術を開く">${battleIcon('tactics')}</button>
  <button type="button" class="battle-sheet-scrim" data-battle-close aria-label="パネルを閉じて戦場へ" ${options.open?'':'hidden'}></button>
  <section class="battle-deck" role="dialog" aria-modal="false" ${options.open?'':'hidden'} aria-label="戦闘の選択" data-battle-tab="${options.tab}">
   <div class="battle-sheet-title"><div><span>COMMAND</span><h2>剣技と戦術</h2></div><button type="button" data-battle-close aria-label="パネルを閉じる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg></button></div>
   <div class="battle-deck-head"><div role="tablist" aria-label="戦闘の選択肢">${([['skills','剣技','sword'],['items','道具','flask'],['tactics','戦術','tactics'],['log','戦況','log']] as const).map(([tab,label,icon])=>`<button id="battle-tab-${tab}" type="button" role="tab" data-battle-tab="${tab}" aria-selected="${options.tab===tab}" aria-controls="battle-panel-${tab}" tabindex="${options.tab===tab?0:-1}">${battleIcon(icon)}${label}</button>`).join('')}</div><span class="deck-sp" aria-label="あなたのSP"><b data-player-sp>${p.sp}</b><small>SP</small></span>${action('防御','act','GUARD',!ready,'battle-guard','','shield')}</div>
   <div class="battle-panel" id="battle-panel-skills" role="tabpanel" aria-labelledby="battle-tab-skills" ${options.tab!=='skills'?'hidden':''}>
    <div class="skill-filters"><label>対象列<select id="target-row"><option value="FRONT" ${options.targetRow==='FRONT'?'selected':''}>前衛</option><option value="BACK" ${options.targetRow==='BACK'?'selected':''}>後衛</option></select></label><label>段階<select id="skill-tier"><option value="0">全段階</option>${[1,2,3].map(t=>`<option value="${t}" ${options.tier===t?'selected':''}>第${t}段階</option>`).join('')}</select></label></div>
    ${targetPanel}<div class="battle-actions">${skillButtons}${p.soulBurst?action('ソウル解放','act','SOUL',!ready||p.sp<40,'skill-command soul-command','40 SP'):''}${p.authority?action(p.authority.ultimate.ultimateName,'act','ULTIMATE',!ready||p.sp<75,'skill-command soul-command','75 SP'):''}</div>
   </div>
   <div class="battle-panel" id="battle-panel-items" role="tabpanel" aria-labelledby="battle-tab-items" ${options.tab!=='items'?'hidden':''}><div class="battle-actions">${action('回復薬','potion','',!ready||p.potions.hp<=0,'item-command',`残り ${p.potions.hp}`,'flask')}${action('解毒薬','cleanse','',!ready||p.potions.cleanse<=0,'item-command',`残り ${p.potions.cleanse}`,'flask')}</div><p class="battle-help">回復・浄化の対象はあなたです。</p></div>
   <div class="battle-panel" id="battle-panel-tactics" role="tabpanel" aria-labelledby="battle-tab-tactics" ${options.tab!=='tactics'?'hidden':''}><label class="tactics-label">全体作戦<select id="stance-select" aria-label="全体作戦">${STANCES.map((s,i)=>`<option value="${s}" ${c.formation.stance===s?'selected':''}>${['突撃集中','ヘイト分散','防御・回復','スイッチ積極'][i]}</option>`).join('')}</select></label>${!g.isAuthorityTrial?action(c.formation.counterSupport?'反撃支援を解除':'反撃支援を依頼','counter-support',c.formation.counterSupport?'0':'1',false,'tactics-command',c.formation.counterSupport?'仲間は回復・浄化・防御を優先':'仲間の行動方針を切り替え','shield'):action('試練を中断して帰還','abandon-trial','',false,'tactics-command','','chevron')}<p class="battle-help">受け流し：起動10 SP / 成功時総回復${EnvironmentalAuraResolver.effects(e).blizzard?17:35} SP</p><div data-battle-playback></div></div>
   <div class="battle-panel" id="battle-panel-log" role="tabpanel" aria-labelledby="battle-tab-log" ${options.tab!=='log'?'hidden':''}>${c.rules?.state.rule==='RULE_A_SEAL_CORE'?'<p class="battle-help">増援は継続する。後衛の封印核を破壊しよう。</p>':''}<div class="combat-log" role="log">${c.log.length?c.log.slice(-8).map(line=>`<div>${esc(line)}</div>`).join(''):'<div>敵と対峙した。行動順を確認しよう。</div>'}</div></div>
  </section>
 </section>`;
}

export function battleDock(g:GameRuntime){
 const c=g.combat!,p=c.party.find(a=>a.role==='PLAYER')!,ready=c.nextActor()?.role==='PLAYER';
 const outgoing=c.party.find(a=>c.formation.isFront(a)&&a.activePostDelay>0),canSwitch=!!outgoing&&c.formation.switchCooldown===0&&!!c.formation.responder(outgoing,c.enemy);
 return `<div class="dock-utilities"><button type="button" data-battle-open="items">${battleIcon('flask')}道具</button><button type="button" data-battle-open="log">${battleIcon('log')}戦況</button>${action(c.formation.chain?'チェイン継続':'スイッチ','switch','',!canSwitch,'dock-switch',c.formation.chain?`${c.formation.chain}段`:'','switch')}</div><div class="dock-actions"><button type="button" class="dock-skills" data-battle-open="skills">${battleIcon('sword')}<span><small>SWORD SKILLS</small><strong>剣技を選ぶ</strong><span class="dock-sp"><b data-dock-sp>${p.sp}</b> SP</span></span><i aria-hidden="true">${battleIcon('chevron')}</i></button>${action('通常連斬','act','NORMAL',!ready,'dock-attack','SP +'+(p.authority?.topology==='TOPOLOGY_DUAL'?22:15),'sword')}${action('受け流し','act','PARRY',!c.canPlayerParry,'dock-parry',c.canPlayerParry?'今、受け流せる':'','shield')}</div>`;
}
