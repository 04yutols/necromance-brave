import {CardinalBossPresentation} from '@necromance/cardinal-engine';
import type {CombatSession} from '@necromance/core-runtime';
const escape=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function bossTelegraph(c:CombatSession){
 const intent=c.enemy.charging;if(!CardinalBossPresentation.profile(c.enemy.definition)||c.mirrorMode||!intent||!new CardinalBossPresentation().motion(intent))return '';
 const player=c.party.find(a=>a.role==='PLAYER')!,scope=intent.targetRule==='ALL'?'全体攻撃':intent.targetRule==='FRONT'?'前衛への攻撃':'単体攻撃',hint=c.canPlayerParry?'受け流しが狙える':!c.formation.isFront(player)?'受け流しは前衛のみ':player.sp<10?'受け流しにはSPが10必要':player.parryRemaining>0?'受け流しの構え':'発動直前に受け流す';
 return `<div class="boss-telegraph" data-boss-telegraph data-counter="${c.canPlayerParry}"><div class="boss-tell-title"><span>${scope}</span><strong>${escape(intent.name)}</strong></div><div class="boss-tell-timing"><span>発動まで <b data-boss-counts>${c.enemy.waitCount}</b> カウント</span><span data-boss-counter>${hint}</span></div>${!['ALL','FRONT'].includes(intent.targetRule)?'<small>狙う相手は発動時に決まる</small>':''}</div>`;
}
