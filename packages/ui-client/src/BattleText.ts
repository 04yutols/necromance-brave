import {CardinalSwordSkillRules as SwordRules} from '@necromance/cardinal-engine';
import type {CombatSession,TacticsStance} from '@necromance/core-runtime';

export const BATTLE_TABS={skills:'スキル',items:'道具',tactics:'作戦',log:'記録'} as const;
export const BATTLE_TITLES={skills:'スキルを選ぶ',items:'道具を使う',tactics:'仲間への指示',log:'戦闘の記録'} as const;
export const BATTLE_STANCES:Record<TacticsStance,string>={FOCUS_ASSAULT:'攻撃重視',HATE_DIVERT:'敵の狙いを分散',DEFENSE_HEAL:'守備・回復重視',ACTIVE_SWITCH:'連携重視'};
export const LEGACY_SKILLS={NORMAL:'攻撃',LIGHT:'初級スキル',MID:'中級スキル',HEAVY:'上級スキル'} as const;
type Skill=ReturnType<typeof SwordRules.all>[number];
const stats:Record<string,string>={ATK:'攻撃力',DEF:'防御力',AGI:'敏捷',EVA:'回避率',RES:'耐性'};
const elements:Record<string,string>={FIRE:'炎',ICE:'氷',BOLT:'雷',DARK:'闇'};
const ailments:Record<string,string>={AIL_01_POISON:'敵に毒を与える',AIL_02_BURN:'敵に火傷を負わせる',AIL_03_BLEED:'敵を出血させる',AIL_04_PARALYSIS:'敵を麻痺させる',AIL_05_FREEZE:'敵を凍結させる',AIL_06_CURSE:'敵に呪いをかける'};
const targets:Record<string,string>={SINGLE_FRONT:'前衛の敵1体',SINGLE_ANY:'敵1体',SINGLE_BACK:'後衛の敵1体',ROW_FRONT:'前衛の敵全体',ROW_ANY:'選んだ列の敵全体',ALL_ENEMIES:'敵全体',ALL_FRONT:'前衛の敵全体'};
const percent=(value:number)=>Number((value*100).toFixed(2)).toString();
export function skillTarget(skill:Skill){return targets[skill.target]??'選んだ対象';}
export function skillAffinity(skill:Skill,inherited='NONE'){
 const element=skill.tags.find(tag=>elements[tag])??inherited;
 return{key:elements[element]?element.toLowerCase():skill.tags.includes('THRUST')?'thrust':skill.tags.includes('STRIKE')?'strike':'slash',label:[...skill.tags.filter(t=>['SLASH','THRUST','STRIKE'].includes(t)).map(t=>({SLASH:'斬撃',THRUST:'刺突',STRIKE:'打撃'} as Record<string,string>)[t]),elements[element]].filter(Boolean).join('・')||'物理'};
}

/** Descriptions come from typed effects, not the internal English summary. */
export function skillEffects(skill:Skill):string[]{
 const x=skill.execution,lines:string[]=[];
 if(skill.hits>1)lines.push('連続攻撃を繰り出す。');
 if(x.critBps)lines.push(`会心率を${x.critBps/100}%高めて攻撃する。`);
 if(x.finalCrit)lines.push('最後の一撃が必ず会心になる。');
 if(x.conditionalCrit)lines.push('後衛・体勢崩れ・麻痺・凍結の敵には、必ず会心になる。');
 if(x.defIgnoreBps)lines.push(`敵の防御力を${x.defIgnoreBps/100}%無視する。`);
 if(x.ignoreGuard)lines.push('防御によるダメージ軽減を無視する。');
 if(x.guardBreakMult)lines.push(`防御などの構えには、体幹ダメージが${x.guardBreakMult}倍になる。`);
 if(x.castingBreakFlat)lines.push('技を準備している敵の体幹を、さらに削る。');
 if(x.shatter||x.shatterMult||x.shatterBonusBps||x.shatterBreak)lines.push('凍結した敵を砕き、大きなダメージを与える。');
 if(x.burnDamageMult)lines.push('火傷状態の敵には威力が上がる。');
 if(x.executeMult)lines.push('弱った敵や、体勢が崩れた敵には威力が上がる。');
 if(x.switchCritDamageBps)lines.push('連携中は会心ダメージが上がる。');
 if(x.parryDamageMult)lines.push('受け流しの強化効果がある間は、威力が上がる。');
 if(x.ailmentDamageBps)lines.push('敵にかかっている状態異常が多いほど威力が上がる。');
 if(x.drainBps)lines.push('与えたダメージに応じて、自分のHPを回復する。');
 for(const b of x.buffs??[])lines.push(`自分の${stats[b.stat]??b.stat}を${percent(Math.abs(b.potency))}%${b.potency>=0?'上げる':'下げる'}。`);
 if(x.onCritBuff){const b=x.onCritBuff;lines.push(`会心が出ると、自分の${stats[b.stat]??b.stat}が${percent(Math.abs(b.potency))}%${b.potency>=0?'上がる':'下がる'}。`);}
 for(const d of x.debuffs??[])lines.push(`${d.chance<1?'確率で':''}敵の${stats[d.stat]??d.stat}を${percent(Math.abs(d.potency))}%${d.potency<0?'下げる':'上げる'}。`);
 for(const a of x.ailments??[])lines.push(`${a.chance<1?'確率で':''}${a.id==='AIL_06_CURSE'&&x.enhancedCurse?'敵に強い呪いをかける':ailments[a.id]??'敵に状態異常を与える'}。`);
 if(x.enemyWait)lines.push('敵の次の行動を遅らせる。');
 if(x.nextBaseMultiplier)lines.push(x.nextBaseMultiplier<1?'自分の次の行動を早める。':'自分の次の行動が遅くなる。');
 if(x.allySp)lines.push(`仲間1人のSPを${x.allySp}回復する。`);
 if(x.onBreakAllySp)lines.push(`敵の体勢を崩すと、他の仲間のSPを${x.onBreakAllySp}回復する。`);
 if(x.critSp)lines.push(`会心1回につき、自分のSPを${x.critSp}回復する。`);
 if(x.allyPostMultiplier)lines.push('仲間1人の、次の攻撃後の隙を短くする。');
 if(x.frontShieldBps)lines.push('前衛の仲間に一時的な障壁を張る。');
 if(x.superArmor)lines.push('一時的に、攻撃を受けてもひるまなくなる。');
 if(x.hateMult||x.hateFlat)lines.push((x.hateMult??1)<1||(x.hateFlat??0)<0?'敵から狙われにくくなる。':'敵から狙われやすくなる。');
 return [...new Set(lines.length?lines:[`${skillTarget(skill)}に攻撃する。`])];
}

export function battleOpeningInitiative(c:CombatSession){
 return c.enemy.turns===0&&(c.enemy.definition.reachableCombat?.openingPartyWaitCounts??0)>0&&c.nextActor()?.role==='ENEMY';
}

export function battleSituation(c:CombatSession){
 const e=c.enemy,p=c.party.find(a=>a.role==='PLAYER')!,ready=c.nextActor()?.role==='PLAYER',counter=c.canPlayerParry;
 if(battleOpeningInitiative(c))return{heading:'敵が先に動きます',detail:'「次の行動へ」で先制行動を進めてください。'};
 const heading=counter?'受け流しが狙える':e.breakRemaining>0?'敵の体勢を崩した！':e.activePostDelay>0?'攻撃のチャンス':ready?'あなたの番です':'次の行動を待っている';
 const detail=c.rules?.state.rule==='RULE_D_TREASURE_HUNT'?`逃走まであと${c.rules.state.escapeRemaining}カウント${e.breakRemaining>0?'（体勢崩し中は停止）':''}`:e.charging?`あと${e.waitCount}カウントで「${e.charging.name}」`:e.parryRemaining>0?`敵が受け流しの構え（あと${e.parryRemaining}カウント）`:e.breakRemaining>0?'今なら与えるダメージが2倍になる':e.activePostDelay>0?`敵の硬直は、あと${e.activePostDelay}カウント`:ready?'攻撃かスキルを選んでください':'次の行動へ進んでください';
 return{heading,detail};
}

/** Translate known log templates only; leave names and unfamiliar messages intact. */
export function battleLog(text:string){
 const exact:Record<string,string>={'敵が体幹BREAK':'敵の体勢を崩した！','敵がBREAKから復帰。一時的にBREAK耐性を獲得':'敵が体勢を立て直した。しばらくは体勢を崩せない。','敵のBREAK耐性が解除された':'敵の体勢を再び崩せるようになった。'};
 if(exact[text])return exact[text];
 const parry=text.match(/^(.+)のジャストパリィ$/);if(parry)return`${parry[1]}が受け流しに成功！`;
 const entry=text.match(/^(.+)がスイッチ突進$/);if(entry)return`${entry[1]}が交代して攻撃！`;
 const preparation=text.match(/^(.+) 予兆(\d+)c$/);if(preparation)return`敵が「${preparation[1]}」を準備。発動まで${preparation[2]}カウント。`;
 const hit=text.match(/^(.+)：(.+)に(\d+)$/);if(hit)return`${hit[1]}。${hit[2]}に${hit[3]}ダメージ。`;
 return text;
}
