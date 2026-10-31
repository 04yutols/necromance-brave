import { SkillMasteryManager as Mastery } from './SkillMasteryManager.js';
import { CardinalSkillMasteryRules as MasteryRules } from '@necromance/cardinal-engine';
import { CardinalEncounterRules as Encounters, CardinalAuthorityRules as AuthorityRules } from '@necromance/cardinal-engine';
import { AuthorityEffectResolver as Authority } from './AuthorityEffectResolver.js';
import { TelemetryEffectResolver as T1 } from './TelemetryEffectResolver.js';
import { planSwordSkill } from './SwordSkillPlanner.js';
import { EquipmentEffectResolver as Equipment } from './EquipmentEffectResolver.js';
import { BreakRecoveryManager, BREAK_RECOVERY_COUNTS } from './BreakRecoveryManager.js';
import { EnvironmentalAuraResolver } from './EnvironmentalAuraResolver.js';
import { MonsterDef, SeededPRNG, BehaviorNode, CombatRule, CardinalSkillMutationEngine, skills, SoulBurst, config, CardinalEconomyRules as Economy, CardinalBossRules, CardinalTelemetryRules as TelemetryRules, CardinalSwordSkillRules as SwordRules, SkillExecution, SkillBuff } from '@necromance/cardinal-engine';
import { SpecialCombatRuleManager, SpecialRuleState } from './SpecialCombatRuleManager.js';
import { GlobalEventBus,type EnemyAttackResult } from '../events/GlobalEventBus.js';
import { CombatActor, RuntimeEnemy, createEnemy, deriveStats, AilmentType } from './types.js';
import { CTBTimelineEngine } from './CTBTimelineEngine.js';
import { PartyFormationManager } from './PartyFormationManager.js';
import { StatusAilmentManager } from './StatusAilmentManager.js';
import { BuffStackingResolver } from './BuffStackingResolver.js';
import { AllyCombatAIEngine, AllyAction } from '../ai/AllyCombatAIEngine.js';
import { CardinalEnemyAIEngine } from '../ai/CardinalEnemyAIEngine.js';
import { WeaponProficiencyManager } from './WeaponProficiencyManager.js';
import { BossBattleCompiler } from './BossBattleCompiler.js';
import { TrapConditionManager as Traps } from './TrapConditionManager.js';
export class CombatSession {
  public readonly enemy: RuntimeEnemy;
  public readonly timeline: CTBTimelineEngine;
  public readonly formation: PartyFormationManager;
  public readonly status: StatusAilmentManager;
  private outcomeNotified = false;
  private operationDepth = 0;
  private operation<T>(run: () => T): T {
    this.operationDepth++;
    try { return run(); }
    finally { if (--this.operationDepth === 0) this.publishOutcome(); }
  }
  private publishOutcome(): void {
    if (this.mirrorHost || !this.finished || this.outcomeNotified) return;
    this.outcomeNotified = true;
    const payload = { floor: this.enemy.definition.floor, enemyId: this.enemy.id, won: this.won, rank: this.enemy.definition.rank };
    if (this.won) this.events.emit('ON_ENEMY_DEFEATED', payload);
    this.events.emit('ON_COMBAT_END', payload);
  }
  public actions = 0;
  public breaks = 0;
  public playerWeakBreaks=0;
  public firstBreakTurn = 0;
  public parries = 0;
  public oneShotRiskDetected = false;
  public switchCount = 0;
  public log: string[] = [];
  public telemetry = { rulesetVersion: TelemetryRules.version, counts: {} as Record<string,number>, parries: 0, tripleChains: 0, chainParticipants: [] as string[] };
  private credit(trigger: string, actor?: CombatActor) { if (this.telemetryContext.trial || actor && actor.role !== 'PLAYER') return; this.telemetry.counts[trigger] = (this.telemetry.counts[trigger] ?? 0) + 1; }
  public validateTelemetry() {
    if(this.telemetry.rulesetVersion!==TelemetryRules.version)throw new Error('Unsupported combat telemetry rules');
    for(const [key,value] of Object.entries(this.telemetry.counts)){TelemetryRules.assertTrigger(key);if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid combat telemetry count');}
    for(const value of [this.playerWeakBreaks,this.telemetry.parries,this.telemetry.tripleChains,this.telemetryContext.rank5SoulCount??0])if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid combat telemetry context');
  }
  public telemetryTotals() {
    this.validateTelemetry();
    const result = { ...this.telemetry.counts };
    const player = this.party.find(a=>a.role==='PLAYER');
    if (!this.telemetryContext.trial && this.finished && this.won && player) {
      if (player.damageTaken === 0) result.FLAWLESS_WIN = 1;
      if (player.hp / player.maxHp <= .1) result.CLUTCH_HP10 = 1;
    }
    return result;
  }
  public skillRulesetVersion:string=SwordRules.version;
  public legacySkills = false;
  public mirrorMode=false;
  public mirrorIntent?:AllyAction;
  public mirrorTargetId?:string;
  private mirrorHost?:CombatSession;
  private rearTicks = 0;
  private auraTicks = 0;
  public rules?: SpecialCombatRuleManager;
  public targetId = "BODY";
  private previousTiers: Record<string, number> = {};
  public snapshot() {
    this.validateTelemetry();
    return { ...(this.formation.trackFront?{formationRulesetVersion:'1.1.0' as string}:{}), ...(this.outcomeNotified?{outcomeNotified:true}:{}), ...(this.formation.counterSupport?{counterSupport:true}:{}),playerWeakBreaks:this.playerWeakBreaks,mirrorMode:this.mirrorMode,mirrorIntent:this.mirrorIntent,mirrorTargetId:this.mirrorTargetId,skillRulesetVersion: this.skillRulesetVersion as string|undefined, legacySkills: this.legacySkills, telemetry: this.telemetry, telemetryContext: this.telemetryContext, bossRulesetVersion: CardinalBossRules.version as string | undefined, party: this.party, enemy: this.enemy, count: this.timeline.count, actions: this.actions, breaks: this.breaks, firstBreakTurn: this.firstBreakTurn, parries: this.parries, switchCount: this.switchCount, log: this.log, slots: this.formation.slots, stance: this.formation.stance, chain: this.formation.chain, chainRemaining: this.formation.chainRemaining, switchCooldown: this.formation.switchCooldown, rearTicks: this.rearTicks, auraTicks: this.auraTicks, randomState: this.rng.getState(), previousTiers: this.previousTiers, oneShotRiskDetected: this.oneShotRiskDetected, ruleState: this.rules?.state, targetId: this.targetId };
  }
  public static restore(snapshot: ReturnType<CombatSession['snapshot']>, events = new GlobalEventBus()): CombatSession {
    snapshot = structuredClone(snapshot);
    if(snapshot.formationRulesetVersion!==undefined&&snapshot.formationRulesetVersion!=='1.1.0')throw new Error('Unsupported formation rules');
    if(snapshot.outcomeNotified!==undefined&&snapshot.outcomeNotified!==true)throw new Error('Invalid outcome notification checkpoint');
    if(snapshot.counterSupport!==undefined&&typeof snapshot.counterSupport!=='boolean')throw new Error('Invalid counter support checkpoint');
    const opening=snapshot.enemy.openingBreakResistanceRemaining;if(opening!==undefined&&(!Number.isInteger(opening)||opening<0||opening>(snapshot.enemy.definition.reachableCombat?.openingBreakResistanceCounts??-1)))throw new Error('Invalid opening resistance checkpoint');
    for(const a of [...snapshot.party,snapshot.enemy]){T1.validate(a);Authority.validate(a);Mastery.validate(a);}
    if (snapshot.skillRulesetVersion !== undefined && !['1.0.0',SwordRules.version].includes(snapshot.skillRulesetVersion)) throw new Error('Unsupported sword skill rules');
    if (snapshot.bossRulesetVersion !== undefined && snapshot.bossRulesetVersion !== CardinalBossRules.version) throw new Error('Unsupported boss combat rules');
    if (snapshot.telemetry && snapshot.telemetry.rulesetVersion !== TelemetryRules.version) throw new Error('Unsupported combat telemetry rules');
    const session = new CombatSession(snapshot.party, snapshot.enemy.definition, 0, new SeededPRNG(snapshot.randomState), events, undefined, snapshot.telemetryContext, true);
    if (snapshot.telemetry) session.telemetry = structuredClone(snapshot.telemetry);
    session.validateTelemetry();
    session.playerWeakBreaks=snapshot.playerWeakBreaks??0;if(!Number.isSafeInteger(session.playerWeakBreaks)||session.playerWeakBreaks<0)throw new Error('Invalid player weak BREAK counter');
    session.mirrorMode=snapshot.mirrorMode??false;session.mirrorIntent=snapshot.mirrorIntent;session.mirrorTargetId=snapshot.mirrorTargetId;
    session.skillRulesetVersion=snapshot.skillRulesetVersion??'1.0.0';
    session.legacySkills = snapshot.legacySkills ?? snapshot.skillRulesetVersion === undefined;
    Object.assign(session.enemy, snapshot.enemy);
    session.enemy.breakRecoveryRemaining ??= 0;
    session.timeline.count = snapshot.count;
    if (snapshot.ruleState) session.rules = new SpecialCombatRuleManager(snapshot.ruleState.rule, session.enemy.definition.floor, snapshot.ruleState);
    session.rules?.install(session.enemy);
    session.formation.trackFront=snapshot.formationRulesetVersion==='1.1.0';
    session.formation.setCounterSupport(snapshot.counterSupport??false);
    session.targetId = snapshot.targetId;
    for (const key of ['actions', 'breaks', 'firstBreakTurn', 'parries', 'switchCount', 'log', 'rearTicks', 'auraTicks', 'previousTiers', 'oneShotRiskDetected'] as const) Object.assign(session, { [key]: snapshot[key] });
    Object.assign(session.formation, { slots: snapshot.slots, stance: snapshot.stance, chain: snapshot.chain, chainRemaining: snapshot.chainRemaining, switchCooldown: snapshot.switchCooldown });
    session.outcomeNotified = snapshot.outcomeNotified === true || session.finished;
    return session;
  }
  public nextActor(): CombatActor | undefined { return [...this.party, this.enemy].filter(a => a.hp > 0).sort((a, b) => a.waitCount - b.waitCount)[0]; }
  constructor(public readonly party: CombatActor[], definition: MonsterDef, milestoneFlags: number, public readonly rng: SeededPRNG, public readonly events = new GlobalEventBus(), rule?: CombatRule, public readonly telemetryContext: { rank5SoulCount?: number; trial?: boolean; campaign?:boolean } = {}, restoring = false, enemyOverride?:RuntimeEnemy) {
    if (rule) { this.rules = new SpecialCombatRuleManager(rule, definition.floor); if (rule === 'RULE_A_SEAL_CORE') this.targetId = 'SEAL_CORE'; }
    this.enemy = enemyOverride??createEnemy(BossBattleCompiler.compile(definition, milestoneFlags,!restoring&&party.some(a=>a.role==='PLAYER'&&a.skillMasteryRulesetVersion==='1.0.0'),!restoring&&telemetryContext.campaign===true));
    if(!restoring&&this.enemy.definition.reachableCombat){this.enemy.openingBreakResistanceRemaining=this.enemy.definition.reachableCombat.openingBreakResistanceCounts;for(const actor of party)actor.waitCount=Math.max(actor.waitCount,this.enemy.definition.reachableCombat.openingPartyWaitCounts??0);}
    this.rules?.install(this.enemy);if(rule==='RULE_D_TREASURE_HUNT')this.enemy.waitCount=Encounters.rules.escapeCounts;
    this.formation = new PartyFormationManager(party, events, !restoring);
    this.timeline = new CTBTimelineEngine([...party, this.enemy], events);
    this.status = new StatusAilmentManager(rng);
    if (this.enemy.definition.environmentalAura && definition.floor >= 91) { this.enemy.atk = Math.floor(this.enemy.atk * 1.25); this.enemy.def = Math.floor(this.enemy.def * 1.25); }
    if(!restoring)for(const a of party)a.tier1Front=this.formation.isFront(a);
    if(!restoring)for(const a of party){a.authorityOpening=true;a.authorityParryRemaining=0;T1.trigger(a,'ON_COMBAT_START');}
    if (!restoring) this.events.emit('ON_COMBAT_START', { floor: definition.floor, enemyId: definition.id });
  }
  public get finished(): boolean { return this.party.some(a => a.role === 'PLAYER' && a.hp <= 0) || !!this.rules?.outcome(this.enemy) || (!this.rules && this.enemy.hp <= 0) || !this.party.some(a => a.hp > 0); }
  public get won(): boolean { return (this.rules ? this.rules.outcome(this.enemy) === 'WON' : this.enemy.hp <= 0) && this.party.some(a => a.role === 'PLAYER' && a.hp > 0); }
  public get canPlayerParry(): boolean {
    const player = this.party.find(a => a.role === 'PLAYER');
    return !!player && player.hp > 0 && player.sp >= 10 && Traps.canReact(player) && this.formation.isFront(player) && !!this.enemy.charging && this.enemy.waitCount <= Authority.parryWindow(player) && player.parryRemaining === 0;
  }
  public pauseAtCounterWindow(): boolean {
    const player = this.party.find(a => a.role === 'PLAYER');
    if (!player || player.hp <= 0 || player.sp < 10 || !Traps.canReact(player) || player.parryRemaining > 0 || !this.formation.isFront(player) || !this.enemy.charging) return false;
    const delta = this.enemy.waitCount - Authority.parryWindow(player);
    if (delta > 0 && this.nextActor()!.waitCount >= delta) this.timeline.elapse(delta, elapsed => this.elapse(elapsed));
    return this.canPlayerParry;
  }
  private autonomousAction(actor:CombatActor):AllyAction{
    const action=AllyCombatAIEngine.decideTurnAction(actor,this.party,this.enemy,this.formation.stance,this.legacySkills,this.skillRulesetVersion,this.formation.counterSupport);if(action.kind!=='SKILL')return action;
    const row=this.rules?.state.targets.find(t=>t.id===this.targetId)?.row??this.enemy.definition.row??'FRONT';
    try{this.skillTargets(SwordRules.get(actor.weaponType,action.skillId!,actor.proficiency,this.skillRulesetVersion),row);return{...action,targetRow:row};}catch{
      const candidates=SwordRules.forWeapon(actor.weaponType,this.skillRulesetVersion).filter(s=>s.unlockProf<=actor.proficiency&&this.skillCost(actor,s.skillId)<=actor.sp).filter(s=>{try{return this.skillTargets(s,row).length>0;}catch{return false;}}).sort((a,b)=>b.totalMultiplier/b.spCost-a.totalMultiplier/a.spCost);return candidates[0]?{kind:'SKILL',skillId:candidates[0].skillId,targetRow:row}:{kind:'NORMAL'};
    }
  }
  private record(text: string): void { this.log.push(text); if (this.log.length > 80) this.log.shift(); }
  public step(playerAction?: AllyAction): CombatActor | undefined { return this.operation(() => this.stepAction(playerAction)); }
  private stepAction(playerAction?: AllyAction): CombatActor | undefined {
    if (this.finished) return undefined;
    if (this.actions++ > 10000) throw new Error('Combat exceeded action budget');
    const actor = this.timeline.advance(delta => this.elapse(delta));
    if (!actor || this.finished) return actor;
    const continuingMirrorCast=this.mirrorMode&&actor.role==='ENEMY'&&!!(actor as RuntimeEnemy).charging&&!!this.mirrorIntent;
    if(!continuingMirrorCast)this.status.onTurnStart(actor);
    this.interruptForPhase2();
    if (this.finished) return actor;
    if (actor.hp > 0&&!continuingMirrorCast) {
      T1.trigger(actor,'ON_ACTOR_TURN_START');
      this.events.emit('ON_ACTOR_TURN_START', { actorId: actor.id, count: this.timeline.count });
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * (Equipment.effects(actor).turnHpRegenBps ?? 0) / 10000 * StatusAilmentManager.healingMultiplier(actor)));
      actor.sp = Math.min(actor.maxSp, actor.sp + (Equipment.effects(actor).turnSpRegen ?? 0) + (actor.mealGrade ? Economy.meal(actor.mealGrade).turnSpRegen : 0));
    }
    if (actor.hp <= 0) { this.formation.autoShift(); return actor; }
    if(this.mirrorMode&&(actor as RuntimeEnemy).breakRemaining>0)actor.waitCount=(actor as RuntimeEnemy).breakRemaining;
    else if (actor.role === 'ENEMY') this.enemyTurn();
    else this.execute(actor, actor.role === 'PLAYER' && playerAction ? playerAction : this.autonomousAction(actor));
    for(const buff of actor.buffs)if(!continuingMirrorCast&&buff.turns!==undefined && buff.appliedAction!==this.actions)buff.turns--;actor.buffs=actor.buffs.filter(b=>b.turns===undefined||b.turns>0);
    this.formation.autoShift();
    return actor;
  }
  private elapse(delta: number): void {
    this.formation.elapse(delta);
    this.rules?.elapse(delta, this.enemy);
    for (const actor of [...this.party, this.enemy]) {this.status.elapse(actor, delta);T1.elapse(actor,delta);}
    for (const id of Object.keys(this.enemy.cooldowns)) this.enemy.cooldowns[id] = Math.max(0, this.enemy.cooldowns[id] - delta);
    const recovery = BreakRecoveryManager.advance(this.enemy, delta);
    if(this.enemy.openingBreakResistanceRemaining!==undefined)this.enemy.openingBreakResistanceRemaining=Math.max(0,this.enemy.openingBreakResistanceRemaining-delta);
    if(this.mirrorMode)for(const a of this.party)BreakRecoveryManager.advance(a as RuntimeEnemy,delta);
    if (recovery === 'RECOVERED') this.record('敵がBREAKから復帰。一時的にBREAK耐性を獲得');
    if (recovery === 'READY') this.record('敵のBREAK耐性が解除された');
    this.interruptForPhase2();
    if (this.finished) return;
    this.rearTicks += delta;
    while (this.rearTicks >= 10) {
      this.rearTicks -= 10;
      for (const actor of this.party) if (actor.hp > 0 && !this.formation.isFront(actor)) {
        actor.sp = Math.min(actor.maxSp, actor.sp + (actor.role === 'HEAL' ? 8 : 5));
        if (actor.role !== 'HEAL') this.status.elapse(actor, 5, false);
      }
    }
    const aura = EnvironmentalAuraResolver.effects(this.enemy);
    this.auraTicks += delta;
    const period = aura.thunder ? 15 : 10;
    while (this.auraTicks >= period) {
      this.auraTicks -= period;
      for (const actor of this.party) {
        if (actor.hp <= 0) continue;
        if (aura.slipPct&&!actor.environmentWard) this.status.damage(actor, actor.maxHp * aura.slipPct * (actor.mealGrade ? Economy.meal(actor.mealGrade).environmentSlipMultiplier : 1));
        if (aura.burnSlip&&!actor.environmentWard) this.status.damage(actor, this.enemy.atk * 0.35 * (actor.mealGrade ? Economy.meal(actor.mealGrade).environmentSlipMultiplier : 1));
        if (aura.thunder && !actor.environmentWard && this.formation.isFront(actor)) { this.status.damage(actor, this.enemy.atk * 0.35); actor.waitCount += 3; }
      }
      if (this.finished) return;
    }
  }
  private schedule(actor: CombatActor, base: number, post: number, combo = false) {
    base *= actor.nextBaseDelayMultiplier ?? 1; post *= actor.nextPostDelayMultiplier ?? 1; delete actor.nextBaseDelayMultiplier;delete actor.nextPostDelayMultiplier;
    const aura = EnvironmentalAuraResolver.effects(this.enemy);
    if (actor.role !== 'ENEMY' && (aura.gravity || aura.statMultiplier !== 1)) {
      const stats = { ...actor.stats }; for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) stats[key] *= aura.statMultiplier;
      if (aura.gravity) stats.AGI *= 0.7;
      const delay = CTBTimelineEngine.actionWait({ ...actor, stats }, base, post, { combo }); actor.waitCount = delay.waitCount; actor.activePostDelay = delay.postDelay;
    } else this.timeline.schedule(actor, base, post, combo);
    const effect=T1.effects(actor);const reduction=Math.min(actor.activePostDelay,Math.floor(effect.postReduction));actor.activePostDelay-=reduction;actor.waitCount=Math.max(1,Math.floor((actor.waitCount-reduction)*effect.waitMultiplier));
  }

  public canUseSkill(actor:CombatActor,id:string,row:'FRONT'|'BACK'='FRONT'):boolean{try{return this.skillTargets(SwordRules.get(actor.weaponType,id,actor.proficiency,this.skillRulesetVersion),row).length>0&&actor.sp>=this.skillCost(actor,id);}catch{return false;}}
  public skillCost(actor:CombatActor,id:string):number {
    return planSwordSkill(actor,this.enemy,id,this.skillRulesetVersion).cost;
  }
  private skillElement(s:ReturnType<typeof SwordRules.get>,actor:CombatActor):'NONE'|'FIRE'|'ICE'|'BOLT'|'DARK' {return (s.tags.find(t=>['FIRE','ICE','BOLT','DARK'].includes(t))??actor.element) as 'NONE'|'FIRE'|'ICE'|'BOLT'|'DARK';}
  private skillTargets(s:ReturnType<typeof SwordRules.get>,row:'FRONT'|'BACK'='FRONT'):string[] {
    const body={id:'BODY',row:this.enemy.definition.row??'FRONT'},parts=(this.rules?.state.targets??[]).filter(p=>p.hp>0).map(p=>({id:p.id,row:p.row??'FRONT'})),all=[...parts,body];
    let targets = s.target==='ALL_ENEMIES'?all : (s.target==='ROW_FRONT'||s.target==='ALL_FRONT')?all.filter(p=>p.row==='FRONT') : s.target==='ROW_ANY'?all.filter(p=>p.row===row) : [all.find(p=>p.id===this.targetId)??body].filter(p=>s.target==='SINGLE_ANY'||p.row===(s.target==='SINGLE_BACK'?'BACK':'FRONT'));
    if(!targets.length)throw new Error('No valid target in the selected row');return targets.map(t=>t.id);
  }
  private skillBuff(actor:CombatActor,b:SkillBuff,id:string) {BuffStackingResolver.apply(actor,{...b,bucket:'B',remaining:1,groupId:`SKILL_${b.stat}_${b.potency<0?'DOWN':'UP'}`,skillUid:id,stackable:false,appliedAction:this.actions});}
  private skillAilments(actor:CombatActor,x:SkillExecution,perHit:boolean,hit:number,applied:Record<string,boolean>={}) {
    for(const [i,a]of(x.ailments??[]).entries())if(a.perHit===perHit&&!applied[`${i}_${perHit?hit:'packet'}`]){
      applied[`${i}_${perHit?hit:'packet'}`]=true;
      if(this.status.tryInflictAilment(actor,this.enemy,a.id as AilmentType,a.chance,a.chance===1,a.duration)){
        if(x.enhancedCurse&&a.id==='AIL_06_CURSE')this.enemy.enhancedCurse=true;
        for(let n=1;n<a.stacks;n++)this.status.tryInflictAilment(actor,this.enemy,a.id as AilmentType,a.chance,true,a.duration);
      }
    }
  }
  private performSwordSkill(actor:CombatActor,s:ReturnType<typeof SwordRules.get>,mutation:ReturnType<typeof CardinalSkillMutationEngine.mutateSkill>,x:SkillExecution,mult:number,baseBreak:number,row?:'FRONT'|'BACK',skillPacket=true) {
    x={...x,ailments:x.ailments?.map(a=>({...a,chance:Math.min(1,a.chance*mutation.ailmentChanceMultiplier)}))};
    const target=this.targetId,physical=actor.physicalAttr,element=actor.element,targets=this.skillTargets(s,row),before=this.breaks;
    const packet={weak:false,effectiveWeak:false,crisis:false,damage:0,crit:false,critHits:0,mutationHeal:false,countered:false,applied:{} as Record<string,boolean>};
    const hits=mutation.hitCount,casting=!!this.enemy.charging,guarded=this.enemy.guardRemaining>0||(this.enemy.superArmorRemaining??0)>0;
    const breakTotal=baseBreak*(guarded?x.guardBreakMult??1:1)+(casting?x.castingBreakFlat??0:0);
    const attributes=s.tags.filter(t=>['SLASH','THRUST','STRIKE'].includes(t)).map(t=>t==='THRUST'?'PIERCE':t);
    actor.physicalAttr=attributes.find(a=>this.enemy.definition.weakPhysical.includes(a))??attributes[0]??physical;actor.element=this.skillElement(s,actor);
    try {
      for(const id of targets){this.targetId=id;for(let hit=0;hit<hits&&!this.finished&&actor.hp>0;hit++)this.hitEnemy(actor,mult/hits,breakTotal/hits,1,mutation,{skill:skillPacket,execution:x,hit,hits,packet});}
      if(packet.damage>0&&this.enemy.hp>0){this.enemy.waitCount+=x.enemyWait??0;this.skillAilments(actor,x,false,0,packet.applied);for(const d of x.debuffs??[]){const chance=Math.min(.95,d.chance*(1+actor.stats.DEX*.002)+(Equipment.effects(actor).ailmentChanceBps??0)/10000);if(d.chance===1||this.rng.nextFloat()<chance)this.skillBuff(this.enemy,d,s.skillId);}}
      if(actor.hp>0){for(const b of x.buffs??[])this.skillBuff(actor,b,s.skillId);if(packet.crit&&x.onCritBuff)this.skillBuff(actor,x.onCritBuff,s.skillId);if(x.critSp)actor.sp=Math.min(actor.maxSp,actor.sp+x.critSp*packet.critHits);
        actor.hate=actor.hate*(x.hateMult??1)+(x.hateFlat??0);
        if(x.allyPostMultiplier||x.allySp){const ally=this.party.filter(a=>a!==actor&&a.hp>0).sort((a,b)=>a.waitCount-b.waitCount)[0];if(ally){if(x.allyPostMultiplier)ally.nextPostDelayMultiplier=Math.min(ally.nextPostDelayMultiplier??1,x.allyPostMultiplier);ally.sp=Math.min(ally.maxSp,ally.sp+(x.allySp??0));}}
        if(this.breaks>before&&x.onBreakAllySp)for(const ally of this.party.filter(a=>a!==actor&&a.hp>0))ally.sp=Math.min(ally.maxSp,ally.sp+x.onBreakAllySp);
        if(x.frontShieldBps)for(const ally of this.party.filter(a=>a.hp>0&&this.formation.isFront(a))){ally.shieldHp=Math.max(ally.shieldHp??0,Math.floor(ally.maxHp*x.frontShieldBps/10000));ally.shieldRemaining=30;}
      }
      if(actor.role==='ENEMY'&&this.mirrorMode&&packet.damage>=this.enemy.maxHp)(this.mirrorHost??this).oneShotRiskDetected=true;this.interruptForPhase2();if(packet.damage>0)T1.trigger(actor,'ON_DAMAGE_CALC',{weak:packet.effectiveWeak,skill:skillPacket});this.events.emit('ON_DAMAGE_CALC',{actorId:actor.id,targetId:this.enemy.id,damage:packet.damage,skillId:s.skillId,hits});
    } finally {actor.physicalAttr=physical;actor.element=element;this.targetId=this.rules?.state.targets.some(t=>t.id===target&&t.hp<=0)?'BODY':target;}
  }

  public execute(actor: CombatActor, action: AllyAction): void { this.operation(() => this.executeAction(actor, action)); }
  private executeAction(actor: CombatActor, action: AllyAction): void {
    if (actor.hp <= 0 || this.finished) return;
    const target = this.party.find(a => a.id === action.targetId) ?? actor;
    const stance = this.formation.stance;
    const aura = EnvironmentalAuraResolver.effects(this.enemy);
    const heal = (amount: number) => { const actual = Math.min(target.maxHp - target.hp, Math.floor(amount * aura.healingMultiplier * StatusAilmentManager.healingMultiplier(target) * (stance === 'DEFENSE_HEAL' ? 1.2 : 1))); target.hp += actual; actor.hate += actual * 0.08; };
    if(action.kind==='ULTIMATE'){this.ultimate(actor);return;}
    if (action.kind === 'POTION' && actor.potions.hp > 0 && target.hp > 0) { actor.potions.hp--; heal(target.maxHp * 0.5 * (actor.role === 'HEAL' ? 1.35 : 1)); this.schedule(actor, actor.role === 'HEAL' ? 8 : 10, 5); this.record(`${actor.name}が回復薬を使用`); return; }
    if (action.kind === 'CLEANSE' && actor.potions.cleanse > 0) { actor.potions.cleanse--; target.ailments = {}; Traps.clear(target); this.schedule(actor, 8, 0); return; }
    if (action.kind === 'HEAL' && actor.sp >= 25) { actor.sp -= 25; heal(target.maxHp * 0.35); this.schedule(actor, 12, 0); return; }
    if (action.kind === 'GUARD') { actor.guardRemaining = 15; this.schedule(actor, 8, 0); return; }
    if (action.kind === 'PROVOKE' && actor.sp >= 15) { actor.sp -= 15; actor.provokeRemaining = 15; actor.hate += 250 * (actor.ailments.AIL_06_CURSE ? 0.5 : 1) * (stance === 'HATE_DIVERT' ? 1.5 : 1); this.schedule(actor, 8, 0); return; }
    if (action.kind === 'BUFF' && actor.sp >= 20) {
      actor.sp -= 20;
      for (const a of this.party) BuffStackingResolver.apply(a, { groupId: 'GRP_ATK_UP', skillUid: 'SUPPORT', potency: 0.15, remaining: 30, stat: 'ATK', bucket: 'B', stackable: false });
      this.schedule(actor, 10, 0); return;
    }
    if (action.kind === 'PARRY' && this.formation.isFront(actor) && this.enemy.charging && this.timeline.beginParry(actor, this.enemy.waitCount)) { this.record(`${actor.name}が受け流しの構え`); return; }
    if (action.kind === 'SOUL' && actor.soulBurst && actor.sp >= 40) {
      actor.sp -= 40;
      if ((this.telemetryContext.rank5SoulCount ?? 0) > 0) this.credit('SOUL_RESONANCE', actor);
      this.status.onAttack(actor);
      if (actor.hp > 0) this.hitEnemy(actor, actor.soulBurst.damageMult, actor.soulBurst.breakDamage ?? 40, 1, undefined, { burst: actor.soulBurst });
      T1.trigger(actor,'ON_SOUL_BURST',{soul:true});this.schedule(actor, 15, 20);
      this.events.emit('ON_SOUL_BURST', { actorId: actor.id }); return;
    }
    const explicit = action.kind==='SKILL'||action.skillId!==undefined;
    const chosen = explicit ? SwordRules.get(actor.weaponType,action.skillId??'',actor.proficiency,this.skillRulesetVersion) : undefined;
    const defaults = { NORMAL: [0, 12, 0, 1, 10], LIGHT: [20, 10, 15, 1.8, 20], MID: [35, 14, 28, 2.7, 35], HEAVY: [55, 18, 45, 4.2, 55] };
    let kind: keyof typeof defaults = chosen ? chosen.tier===3?'HEAVY':chosen.tier===2?'MID':'LIGHT' : action.kind in defaults ? action.kind as keyof typeof defaults : 'NORMAL';
    let [cost, base, post, mult, breakDamage] = defaults[kind];
    let mutation: ReturnType<typeof CardinalSkillMutationEngine.mutateSkill> | undefined;
    let skill = chosen ?? (kind==='NORMAL'?undefined:SwordRules.forWeapon(actor.weaponType,this.skillRulesetVersion).find(s=>s.tier===(kind==='HEAVY'?3:kind==='MID'?2:1)&&s.unlockProf<=actor.proficiency));
    let execution:SkillExecution|undefined;
    if (skill) {
      const baseMutation = CardinalSkillMutationEngine.mutateSkill({ skillId: skill.skillId, name: skill.nameJa, tier: skill.tier as 1 | 2 | 3, spCost: skill.spCost, baseDelay: skill.baseDelay, postDelay: skill.postDelay, damageMult: skill.totalMultiplier, hitCount: skill.hits, baseBreak: skill.breakDamage }, actor.stats, actor.proficiency, this.skillElement(skill,actor));
      const mutated=mutation=explicit&&this.skillRulesetVersion!=='1.0.0'?MasteryRules.apply(baseMutation,Mastery.value(actor,skill.skillId)):baseMutation;
      [cost, base, post, mult, breakDamage] = [mutated.spCost, mutated.baseDelay, mutated.postDelay, mutated.damageMult, mutated.baseBreak];
      if(!this.legacySkills && explicit)execution=skill.execution;
      if(execution)this.skillTargets(skill,action.targetRow);
    } else if(kind!=='NORMAL'){kind='NORMAL';[cost,base,post,mult,breakDamage]=defaults.NORMAL;}
    const tier = Math.floor((this.enemy.definition.floor - 1) / 10) + 1;
    cost = Math.ceil(cost * (1 - (Equipment.effects(actor).skillSpReductionBps ?? 0) / 10000));
    if (aura.blizzard) cost = Math.ceil(cost * 1.5);
    if(kind!=='NORMAL')cost=Math.max(0,Math.ceil(cost-T1.effects(actor,{skill:true}).spSaving-(explicit&&this.skillRulesetVersion!=='1.0.0'&&skill?MasteryRules.bonuses(Mastery.value(actor,skill.skillId)).spSaving:0)));
    if (actor.sp < cost) { if(explicit)throw new Error('Insufficient SP for selected skill'); kind = 'NORMAL'; [cost, base, post, mult, breakDamage] = defaults.NORMAL;mutation=undefined;execution=undefined;skill=undefined; }
    actor.sp -= cost;
    if (kind === 'NORMAL') actor.sp = Math.min(actor.maxSp, actor.sp + (actor.ailments.AIL_06_CURSE ? 7 : Authority.is(actor,'TOPOLOGY_DUAL')?AuthorityRules.rules.equipment.dualNormalSp:15));
    else { this.credit('SKILL_SEEKER', actor); T1.trigger(actor,'ON_SKILL_CAST',{skill:true});this.events.emit('ON_SKILL_CAST', { actorId: actor.id, kind, ...(skill?{skillId:skill.skillId}:{}) }); }
    this.status.onAttack(actor);
    const skillTier = kind === 'HEAVY' ? 3 : kind === 'MID' ? 2 : kind === 'LIGHT' ? 1 : 0;
    const combo = !!skillTier && this.previousTiers[actor.id] === skillTier - 1 && skillTier > 1;
    const masteryTargetHp=this.enemy.hp+(this.rules?.state.targets.reduce((n,t)=>n+t.hp,0)??0);
    if (actor.hp > 0) { if(skill&&execution)this.performSwordSkill(actor,skill,mutation!,execution,mult,breakDamage*(combo?1.15:1),action.targetRow);else if(kind==='NORMAL'&&Authority.is(actor,'TOPOLOGY_DUAL')){const row={...SwordRules.all(this.skillRulesetVersion)[0],skillId:'DUAL_NORMAL',tags:[],target:'SINGLE_ANY'};const normal=CardinalSkillMutationEngine.mutateSkill({skillId:row.skillId,name:'通常連斬',tier:1,spCost:0,baseDelay:12,postDelay:0,damageMult:1,baseBreak:10,hitCount:AuthorityRules.rules.execution.dualNormalHits},actor.stats,0);this.performSwordSkill(actor,row,normal,{},1,10,undefined,false);}else this.hitEnemy(actor, mult, breakDamage * (combo ? 1.15 : 1), 1, mutation, { skill: kind !== 'NORMAL' }); }
    if(explicit&&skill&&this.skillRulesetVersion!=='1.0.0'&&this.enemy.hp+(this.rules?.state.targets.reduce((n,t)=>n+t.hp,0)??0)<masteryTargetHp)Mastery.gain(actor,this.enemy.definition.floor,skill.skillId);
    actor.authorityOpening=false;
    this.previousTiers[actor.id] = skillTier;
    actor.proficiency = WeaponProficiencyManager.gain(this.enemy.definition.floor, actor.weaponType, actor.proficiency, kind === 'NORMAL' ? 'NORMAL_ATTACK' : kind === 'LIGHT' ? 'SWORD_SKILL_TIER1' : kind === 'MID' ? 'SWORD_SKILL_TIER2' : 'SWORD_SKILL_TIER3', this.events).proficiency;
    post *= aura.postMultiplier;
    if (kind !== "NORMAL" && aura.skillRecoilPct) this.status.damage(actor, actor.maxHp * aura.skillRecoilPct);
    actor.castDamageTakenMultiplier = mutation?.castDamageTakenMultiplier ?? 1;
    if (Equipment.hasSignature(actor,'GALE_CHAIN') && kind !== 'NORMAL') post *= 0.75;
    if(kind!=='NORMAL'&&Authority.is(actor,'TOPOLOGY_IAI'))base*=AuthorityRules.rules.equipment.iaiBaseDelayBps/10000;
    this.schedule(actor, base, post, combo);
    if(execution?.superArmor||mutation?.superArmorActive)actor.superArmorRemaining=actor.waitCount;
    if(execution?.nextBaseMultiplier)actor.nextBaseDelayMultiplier=execution.nextBaseMultiplier;
    this.record(`${actor.name}の${kind === 'NORMAL' ? '通常攻撃' : skill?.nameJa ?? '剣技'}`);
    if (stance === 'ACTIVE_SWITCH' && this.formation.isFront(actor) && actor.activePostDelay >= 15 && !this.finished) this.switch(actor);
  }
  private evasion(target:CombatActor,penalty=0){
    if(target.ailments.AIL_04_PARALYSIS||Traps.has(target,'PARALYSIS'))return 0;
    const rate=Math.max(0,Math.min(config.soulRules.caps.evadeBps/10000,deriveStats(target.level,{...target.stats,AGI:target.stats.AGI*(1+BuffStackingResolver.bonus(target,'AGI'))}).evadeRate+BuffStackingResolver.bonus(target,'EVA')+(Equipment.effects(target).evadeBps??0)/10000)-penalty);
    return target.activePostDelay>0?Authority.is(target,'TOPOLOGY_IAI')?rate*AuthorityRules.rules.equipment.iaiCastEvadeBps/10000:0:rate;
  }
  private authorityParry(actor:CombatActor,counterTarget:RuntimeEnemy=this.enemy){actor.authorityParryRemaining=AuthorityRules.rules.execution.parryWindowCounts;if(Authority.is(actor,'TOPOLOGY_AEGIS')){const hp=counterTarget.hp;this.status.damage(counterTarget,Math.floor(actor.maxHp*AuthorityRules.rules.equipment.aegisCounterHpBps/10000));this.events.emit('ON_DAMAGE_CALC',{actorId:actor.id,targetId:counterTarget.id,damage:hp-counterTarget.hp,source:'AEGIS_COUNTER'});}}
  private ultimate(actor:CombatActor){
    Authority.validate(actor);const a=actor.authority;if(!a||a.rulesetVersion!==AuthorityRules.version)throw new Error('Authority ultimate unavailable');if(actor.sp<a.ultimate.spCost)throw new Error('Insufficient SP for ultimate');
    actor.sp-=a.ultimate.spCost;this.status.onAttack(actor);if(actor.hp<=0)return;
    const original=actor.element;actor.element=a.element;const packet={weak:false,effectiveWeak:false,crisis:false,damage:0,crit:false,critHits:0,mutationHeal:false,countered:false,applied:{} as Record<string,boolean>};
    try{for(const [hit,f]of a.ultimate.hitFractions.entries())if(!this.finished&&actor.hp>0)this.hitEnemy(actor,f.numerator/f.denominator,0,1,undefined,{ultimate:true,hit,hits:a.ultimate.hitCount,packet});}finally{actor.element=original;}
    if(actor.role==='ENEMY'&&this.mirrorMode&&packet.damage>=this.enemy.maxHp)(this.mirrorHost??this).oneShotRiskDetected=true;actor.authorityOpening=false;T1.trigger(actor,'ON_DAMAGE_CALC',{weak:packet.effectiveWeak});this.schedule(actor,AuthorityRules.rules.execution.ultimateBaseDelay,AuthorityRules.rules.execution.ultimatePostDelay);this.events.emit('ON_DAMAGE_CALC',{actorId:actor.id,targetId:this.enemy.id,damage:packet.damage,skillId:a.skillUid,hits:a.ultimate.hitCount});this.record(`${actor.name}の${a.ultimate.ultimateName}`);
  }
  private hitEnemy(actor: CombatActor, mult: number, breakDamage: number, switchMult: number, mutation?: ReturnType<typeof CardinalSkillMutationEngine.mutateSkill>, options: { skill?: boolean; burst?: SoulBurst; ultimate?:boolean; triple?: boolean; execution?:SkillExecution; hit?:number; hits?:number; packet?:{weak:boolean;effectiveWeak:boolean;crisis:boolean;damage:number;crit:boolean;critHits:number;mutationHeal:boolean;countered:boolean;applied:Record<string,boolean>} } = {}): void {
    const e = this.enemy, stance = this.formation.stance;
    if (e.charging && e.waitCount <= 5 && !options.packet?.crisis) { this.credit('CRISIS_EDGE', actor);if(options.packet)options.packet.crisis=true; }
    if(this.rules?.state.rule==='RULE_A_SEAL_CORE'&&this.targetId==='BODY'&&this.rules.state.targets.some(t=>t.hp>0))return;
    const x=options.execution;
    const effects = Equipment.effects(actor);
    const bonus = ((options.skill ? effects.skillDamageBps ?? 0 : 0) + (switchMult > 1 ? effects.switchDamageBps ?? 0 : 0) + (options.triple ? effects.tripleSwitchDamageBps ?? 0 : 0) + (actor.element !== 'NONE' ? effects.elementDamageBps ?? 0 : 0) + (actor.element === 'FIRE' || actor.physicalAttr === 'STRIKE' ? effects.fireOrStrikeDamageBps ?? 0 : 0) + (e.ailments.AIL_01_POISON || e.ailments.AIL_03_BLEED ? effects.afflictedDamageBps ?? 0 : 0)) / 10000;
    const ignore = Math.min(config.soulRules.caps.defIgnoreBps / 10000, (Equipment.hasSignature(actor,'TECTONIC_CRUSH') ? 0.3 : 0) + ((effects.defIgnoreBps ?? 0) + (options.burst?.defIgnoreBps ?? 0) + (x?.defIgnoreBps ?? 0)) / 10000);
    const t1=T1.effects(actor,{skill:options.skill,soul:!!options.burst,weak:e.definition.weakPhysical.includes(actor.physicalAttr)||actor.element!=='NONE'&&actor.element===e.definition.weakElement});
    const d = deriveStats(actor.level, actor.stats);
    const aura = EnvironmentalAuraResolver.effects(e);
    const accuracyPenalty = aura.accuracyPenalty + (actor.physicalAttr === 'PIERCE' ? aura.pierceAccuracyPenalty : 0);
    if(options.packet?.countered)return;
    if (this.rules?.state.rule === 'RULE_E_MIRROR_DUEL' && e.parryRemaining > 0 && (options.skill||options.ultimate||mult>1||this.mirrorMode&&switchMult>1)) { if(options.packet)options.packet.countered=true;this.timeline.resolveParry(e,actor.id);if(this.mirrorMode){BreakRecoveryManager.accumulate(actor as RuntimeEnemy,(Equipment.hasSignature(e,'COUNTER_BREAKER')?80:45)+(Equipment.effects(e).parryBreakFlat??0));if(Equipment.hasSignature(e,'COUNTER_BREAKER')){e.sp=Math.min(e.maxSp,e.sp+25);e.signatureCharge=true;}}else this.status.damage(actor,e.atk);this.authorityParry(e,actor as RuntimeEnemy);T1.trigger(e,'ON_PARRY_SUCCESS');if(e.role==='PLAYER'){(this.mirrorHost??this).parries++;this.telemetry.parries++;this.credit('PARRY_MASTER',e);} return; }
    if(this.mirrorMode&&this.rng.nextFloat()<this.evasion(e))return;
    const hitChance = Math.max(0.05, Math.min(1, d.hitRate - accuracyPenalty) - (Traps.has(actor, 'DARKNESS') ? config.trapRules.darknessAccuracyPenalty : 0));
    const rareBroken=this.rules?.state.rule==='RULE_D_TREASURE_HUNT'&&e.breakRemaining>0;
    if(!rareBroken&&this.rng.nextFloat()>hitChance)return;
    if(!rareBroken&&(e.definition.evasionBps??0)>0&&this.rng.nextFloat()<e.definition.evasionBps!/10000)return;
    const weak = e.definition.weakPhysical.includes(actor.physicalAttr) ? 1.3 : e.definition.resistPhysical.includes(actor.physicalAttr) ? 0.7 : 1;
    const element = actor.element === e.definition.weakElement ? 1.3 : 1;
    const attr = weak === 1.3 && element === 1.3 ? 1.6 : weak === 1.3 || element === 1.3 ? 1.3 : weak;
    const crit = options.burst?.guaranteedCrit || x?.finalCrit && options.hit===options.hits!-1 || x?.conditionalCrit && (e.definition.row==='BACK'||e.breakRemaining>0||e.ailments.AIL_04_PARALYSIS||e.ailments.AIL_05_FREEZE) || Equipment.hasSignature(actor,'GALE_CHAIN') && switchMult > 1 || this.rng.nextFloat() < Math.min(config.soulRules.caps.critRateBps / 10000, Math.max(0, d.critRate + t1.critBonus + ((effects.critRateBps ?? 0) + (actor.mealGrade ? Economy.meal(actor.mealGrade).critRateBps : 0) + (x?.critBps??0)) / 10000 - aura.critPenalty)) + (mutation?.critBonusPct ?? 0) / 100 ? (Authority.is(actor,'TOPOLOGY_IAI')&&(actor.authorityOpening||switchMult>1)?AuthorityRules.rules.equipment.iaiCritDamageBps/10000:1.5) + ((effects.critDamageBps ?? 0) + (this.formation.chain>0 ? x?.switchCritDamageBps??0 : 0)) / 10000 : 1;
    if(options.packet && crit>1){options.packet.crit=true;options.packet.critHits++;}
    const shatter = this.status.shatter(e, x?.shatter||x?.shatterMult ? 'STRIKE' : actor.physicalAttr, actor.element);
    if(shatter.damageMultiplier>1){shatter.damageMultiplier=x?.shatterMult??shatter.damageMultiplier+(x?.shatterBonusBps??0)/10000;shatter.extraBreak=x?.shatterBreak??shatter.extraBreak;}
    const damage = Math.max(1, Math.floor(BuffStackingResolver.effective(actor, 'ATK') * t1.atkMultiplier * Authority.damage(actor,{skill:options.skill,soul:!!options.burst,switch:switchMult>1,weak:weak===1.3&&actor.element!=='NONE'&&element===1.3,break:e.breakRemaining>0,telegraph:!!e.charging&&e.waitCount<=5}) * aura.statMultiplier * aura.incomingDamageMultiplier * (1 + bonus) * (1 + (effects.damageBps ?? 0)/10000) * (actor.hp/actor.maxHp<=.3 ? 1+(effects.lowHpDamageBps??0)/10000 : 1) * (e.ailments.AIL_02_BURN ? x?.burnDamageMult??1 : 1) * (e.breakRemaining>0||e.hp/e.maxHp<=.3 ? x?.executeMult??1 : 1) * (1+Math.min(x?.ailmentDamageCapBps??0,Object.keys(e.ailments).length*(x?.ailmentDamageBps??0))/10000) * (((actor.tier1Windows?.[1]??0)>0&&actor.tier1Skills?.some(s=>s.skillUid.startsWith('T1_C01_')&&['OP_BUFF_ATK_PCT','OP_PASSIVE_ATK'].includes(s.opcodeType))||actor.buffs.some(b=>/^(T1_C01|T1_ACTIVE_01)/.test(b.skillUid))) ? x?.parryDamageMult??1 : 1) * (e.guardRemaining>0&&!x?.ignoreGuard ? .55 : 1) * mult * 100 / (100 + BuffStackingResolver.effective(e, 'DEF') * (1 - ignore)) * attr * (1 + actor.proficiency / 1000 * 0.25) * crit * switchMult * (e.breakRemaining > 0 ? 2 : 1) * (1 + (shatter.damageMultiplier - 1) * (1 + (effects.shatterDamageBps ?? 0) / 10000)) * (actor.signatureCharge ? 1.3 : 1) * (Equipment.hasSignature(actor,'TECTONIC_CRUSH') && (e.hp / e.maxHp <= 0.3 || e.breakRemaining > 0) ? 1.35 : 1) * (stance === 'FOCUS_ASSAULT' ? 1.1 : stance === 'DEFENSE_HEAL' ? 0.85 : 1) * (!this.formation.isFront(actor) && switchMult === 1 ? 0.85 : 1)));
    if (mutation?.hpLeechPct && !options.packet?.mutationHeal) { actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * mutation.hpLeechPct / 100 * StatusAilmentManager.healingMultiplier(actor)));if(options.packet)options.packet.mutationHeal=true; }
    if (mutation?.bonusAilment) this.status.tryInflictAilment(actor, e, mutation.bonusAilment as AilmentType, mutation.bonusAilmentChance * mutation.ailmentChanceMultiplier);
    if (actor.signatureCharge) {
      const ailment = ({ FIRE: 'AIL_02_BURN', ICE: 'AIL_05_FREEZE', BOLT: 'AIL_04_PARALYSIS', DARK: 'AIL_01_POISON' } as const)[actor.element as 'FIRE' | 'ICE' | 'BOLT' | 'DARK'];
      if (ailment) this.status.tryInflictAilment(actor, e, ailment, 1, true);
      actor.signatureCharge = false;
    }
    if(actor.role==='ENEMY'&&this.mirrorMode&&damage>=e.maxHp)(this.mirrorHost??this).oneShotRiskDetected=true;
    const part = this.rules?.state.targets.find(t => t.id === this.targetId && t.hp > 0);
    const availableHp = part?.hp ?? e.hp;
    if (!this.rules?.damageTarget(this.targetId, damage, e)) this.status.damage(e, damage);
    const dealt = Math.max(0,availableHp-(part?.hp??e.hp));
    if(options.packet){options.packet.damage+=dealt;if(dealt>0&&(weak===1.3||actor.element!=='NONE'&&element===1.3))options.packet.effectiveWeak=true;}
    if (dealt > 0 && !options.packet?.weak && e.definition.weakPhysical.includes(actor.physicalAttr) && actor.element !== 'NONE' && actor.element === e.definition.weakElement) { this.credit('WEAK_HUNTER', actor);if(options.packet)options.packet.weak=true; }
    const drain = Math.min(config.soulRules.caps.lifeStealBps, (effects.lifeStealBps ?? 0) + (options.burst?.lifeStealBps ?? 0) + (x?.drainBps ?? 0));
    if (actor.hp > 0 && drain) actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(dealt * drain / 10000 * StatusAilmentManager.healingMultiplier(actor) * aura.healingMultiplier));
    if (effects.bleedChanceBps) this.status.tryInflictAilment(actor, e, 'AIL_03_BLEED', effects.bleedChanceBps / 10000);
    if(x&&dealt>0)this.skillAilments(actor,x,true,options.hit??0,options.packet?.applied);
    if (options.burst) {
      const type = options.burst.ailment ?? ({ FIRE: 'AIL_02_BURN', ICE: 'AIL_05_FREEZE', BOLT: 'AIL_04_PARALYSIS', DARK: 'AIL_01_POISON' } as const)[options.burst.element as 'FIRE' | 'ICE' | 'BOLT' | 'DARK'];
      if (type && e.hp > 0) this.status.tryInflictAilment(actor, e, type as AilmentType, 0.25, options.burst.guaranteedAilment);
      if (e.hp > 0) e.waitCount += options.burst.enemyWait ?? 0;
    }
    if (this.rules?.state.rule === "RULE_A_SEAL_CORE" && e.hp <= 0) e.hp = e.maxHp;
    actor.hate += damage * 0.1 * (stance === 'HATE_DIVERT' && (actor.role === 'PLAYER' || actor.role === 'DPS') ? 0.75 : 1);
    const weakCount = Number(e.definition.weakPhysical.includes(actor.physicalAttr)) + Number(actor.element === e.definition.weakElement);
    const breakAttr = weakCount === 2 ? 2 : weakCount === 1 ? 1.4 : e.definition.resistPhysical.includes(actor.physicalAttr) ? 0.5 : 1;
    this.addBreak(breakDamage * (Authority.is(actor,'TOPOLOGY_TITAN')?1+actor.totalWT*AuthorityRules.rules.equipment.titanWeightBreakBpsPerWt/10000:1) * t1.breakMultiplier * (weak === 1.3 || element === 1.3 ? mutation?.weakBreakMultiplier ?? 1 : 1) * (Equipment.hasSignature(actor,'TECTONIC_CRUSH') ? 1.25 : 1) * (this.targetId !== "BODY" && this.rules?.state.rule === "RULE_B_PART_BREAK" ? 1.5 : 1) * breakAttr * d.breakBonus * (1 + (effects.breakDamageBps ?? 0) / 10000) * (stance === 'FOCUS_ASSAULT' ? 1.15 : 1) + shatter.extraBreak, false, actor,weak===1.3||actor.element!=='NONE'&&element===1.3);
    if (aura.reflect && e.breakRemaining <= 0) this.status.damage(actor, damage * aura.reflect);
    if (aura.burningRetaliation&&!actor.environmentWard) this.status.tryInflictAilment(e, actor, 'AIL_02_BURN', 1, true);
    this.interruptForPhase2();
    if(!options.packet&&dealt>0)T1.trigger(actor,'ON_DAMAGE_CALC',{weak:weak===1.3||actor.element!=='NONE'&&element===1.3,skill:options.skill,soul:!!options.burst});
    if(!options.packet)this.events.emit('ON_DAMAGE_CALC', { actorId: actor.id, targetId: e.id, damage:dealt });
  }
  private interruptForPhase2(): void {
    const e = this.enemy;
    if (e.phase2 || e.hp <= 0 || e.hp / e.maxHp > 0.5 || e.definition.ai !== 'AI_04_GUARDIAN') return;
    e.phase2 = true; e.atk = Math.floor(e.atk * 1.2); e.ailments = {}; e.waitCount = 0; e.charging = undefined;
    if (e.breakRemaining > 0) { e.breakRemaining = 0; e.breakGauge = 0; e.breakRecoveryRemaining = BREAK_RECOVERY_COUNTS; }
    this.record(e.definition.phase2Concept); this.events.emit('ON_BOSS_PHASE_2', { floor: e.definition.floor });
  }
  public addBreak(amount: number, force = false, actor?: CombatActor,weak=false): void {
    const e = this.enemy;if(this.finished)return;
    if((e.openingBreakResistanceRemaining??0)>0&&!force)return;
    if (BreakRecoveryManager.accumulate(e, amount * (e.ailments.AIL_03_BLEED ? 1.15 : 1), force)) {
      if (actor) this.credit('BREAK_CRUSHER', actor);if(actor?.role==='PLAYER'&&weak)this.playerWeakBreaks++;
      this.breaks++; if (!this.firstBreakTurn) this.firstBreakTurn = this.actions; this.record('敵が体幹BREAK');
    }
  }

  public switch(outgoing: CombatActor): boolean { return this.operation(() => this.switchAction(outgoing)); }
  private switchAction(outgoing: CombatActor): boolean {
    if (this.finished) return false;
    const incoming = this.formation.responder(outgoing, this.enemy);
    if (!incoming) return false;
    if (this.rng.nextFloat() < EnvironmentalAuraResolver.effects(this.enemy).switchFailure) return false;
    const priorStage = this.formation.chain;
    const result = this.formation.switch(outgoing, incoming, this.enemy, this.rng);
    if (!result) return false;
    if (!priorStage) this.telemetry.chainParticipants = [];
    this.telemetry.chainParticipants = [...new Set([...this.telemetry.chainParticipants, outgoing.id, incoming.id])];
    const player = this.party.find(a=>a.role==='PLAYER');
    if (player && (player.id === outgoing.id || player.id === incoming.id)) this.credit('SWITCH_CHAIN', player);
    if (result.forceBreak && player && this.telemetry.chainParticipants.includes(player.id)) this.telemetry.tripleChains++;
    for(const a of this.party)a.tier1Front=this.formation.isFront(a);T1.trigger(incoming,'ON_SWITCH_ENTRY');T1.trigger(outgoing,'ON_SWITCH_ENTRY');
    const hpBeforeSwitch=this.enemy.hp;
    this.hitEnemy(incoming, 1, 20 * result.breakMult, result.damageMult, undefined, { triple: result.forceBreak });
    incoming.waitCount=Math.max(1,Math.floor(incoming.waitCount*T1.effects(incoming).waitMultiplier));
    if (result.forceBreak) this.addBreak(0,true,incoming,this.enemy.hp<hpBeforeSwitch&&(this.enemy.definition.weakPhysical.includes(incoming.physicalAttr)||incoming.element!=='NONE'&&incoming.element===this.enemy.definition.weakElement));
    if (this.formation.chain === 2) this.rules?.delayEscape(4);
    if (Equipment.hasSignature(incoming,'GALE_CHAIN')) { this.enemy.waitCount += 3; incoming.activePostDelay = Math.floor(incoming.activePostDelay * 0.75); }
    this.switchCount++; this.record(`${incoming.name}がスイッチ突進`); return true;
  }
  public enableMirror(copy:CombatActor){
    const definition=structuredClone(this.enemy.definition),maxBreak=this.enemy.maxBreak;Object.assign(this.enemy,structuredClone(copy),{role:'ENEMY',hp:copy.maxHp,sp:copy.maxSp,waitCount:0,activePostDelay:0,parryRemaining:0,guardRemaining:0,provokeRemaining:0,damageTaken:0,ailments:{},resistance:{},buffs:[],authorityOpening:true,authorityParryRemaining:0,breakGauge:0,breakRemaining:0,breakRecoveryRemaining:0,phase2:false,turns:0,cooldowns:{}});
    Object.assign(definition,{id:copy.id,name:copy.name,hp:copy.maxHp,atk:copy.atk,def:copy.def,agi:copy.stats.AGI,playerLike:true,ai:'AI_01_ASSASSIN',weakPhysical:'NONE',weakElement:'NONE',resistPhysical:'NONE',soulDropRate:0});delete definition.environmentalAura;delete definition.reachableCombat;delete definition.campaignCombat;delete this.enemy.openingBreakResistanceRemaining;this.enemy.definition=definition;this.enemy.maxBreak=maxBreak;
    for(const actor of this.party)Object.assign(actor,{definition:{...structuredClone(definition),id:actor.id,name:actor.name,hp:actor.maxHp,atk:actor.atk,def:actor.def,agi:actor.stats.AGI},breakGauge:0,maxBreak,breakRemaining:0,breakRecoveryRemaining:0,phase2:false,cooldowns:{},turns:0});
    this.mirrorMode=true;T1.trigger(this.enemy,'ON_COMBAT_START');
  }
  private mirrorTurn(){
    const e=this.enemy;e.turns++;
    const alive=this.party.filter(a=>a.hp>0),savedTarget=this.mirrorTargetId?alive.find(a=>a.id===this.mirrorTargetId):undefined;
    const p=(e.charging&&savedTarget?savedTarget:alive.length===1?alive[0]:CardinalEnemyAIEngine.selectTarget(e,{...e.definition.behaviorNodes[0],targetRule:'SNIPE_DELAY'},this.formation,this.rng)) as RuntimeEnemy;
    const peer=new CombatSession([e],p.definition,0,this.rng,this.events,'RULE_E_MIRROR_DUEL',this.telemetryContext,true,p);peer.skillRulesetVersion=this.skillRulesetVersion;peer.mirrorMode=true;peer.mirrorHost=this;peer.telemetry=this.telemetry;peer.actions=this.actions;
    if(e.charging&&this.mirrorIntent){const action=this.mirrorIntent;e.charging=undefined;this.mirrorIntent=undefined;this.mirrorTargetId=undefined;peer.execute(e,action);return;}
    this.mirrorIntent=undefined;this.mirrorTargetId=undefined;
    if(e.turns%4===0&&e.sp>=10){e.sp-=10;e.parryRemaining=Authority.parryWindow(e)+1;this.schedule(e,8,0);this.record('影が受け流しを構えた');return;}
    let action:AllyAction=e.authority&&e.sp>=75&&(p.breakRemaining>0||e.turns%3===0)?{kind:'ULTIMATE'}:AllyCombatAIEngine.decideTurnAction(e,[e],p,'FOCUS_ASSAULT',false,this.skillRulesetVersion);
    if(alive.length>1&&action.kind==='SKILL'&&!SwordRules.get(e.weaponType,action.skillId!,e.proficiency,this.skillRulesetVersion).target.startsWith('SINGLE')){
      const single=SwordRules.forWeapon(e.weaponType,this.skillRulesetVersion).filter(s=>s.unlockProf<=e.proficiency&&s.target.startsWith('SINGLE')&&peer.skillCost(e,s.skillId)<=e.sp).sort((a,b)=>b.totalMultiplier/b.spCost-a.totalMultiplier/a.spCost)[0];action=single?{kind:'SKILL',skillId:single.skillId}:{kind:'NORMAL'};
    }
    if(action.kind==='SKILL'||action.kind==='ULTIMATE'){
      this.mirrorIntent=action;this.mirrorTargetId=p.id;const name=action.kind==='ULTIMATE'?e.authority!.ultimate.ultimateName:SwordRules.get(e.weaponType,action.skillId!,e.proficiency,this.skillRulesetVersion).nameJa;
      e.charging={id:'MIRROR_CAST',name,damageMult:1,weight:1,baseDelay:0,postDelay:0,targetRule:'HATE',isTelegraphedSkill:true,telegraphCounts:AuthorityRules.rules.execution.mirrorTelegraphCounts,cooldown:0,phase:1};e.waitCount=AuthorityRules.rules.execution.mirrorTelegraphCounts;this.record(`影が${name}を構えた`);
    }else peer.execute(e,action);
  }
  private enemyTurn(): void {
    if(this.mirrorMode){this.mirrorTurn();return;}
    const e = this.enemy;
    this.interruptForPhase2();
    if (e.breakRemaining > 0) { e.waitCount = e.breakRemaining; return; }
    if(this.rules?.state.rule==='RULE_D_TREASURE_HUNT'){e.waitCount=Math.max(1,this.rules.state.escapeRemaining);return;}
    if (!e.phase2 && e.hp / e.maxHp <= 0.5) { e.phase2 = true; e.atk = Math.floor(e.atk * 1.2); e.ailments = {}; this.record(e.definition.phase2Concept); }
    if (e.definition.environmentalAura && e.definition.floor >= 91) e.breakGauge = Math.max(0, e.breakGauge - e.maxBreak * 0.1);
    const aura = EnvironmentalAuraResolver.effects(e);
    const charging = e.charging;
    const node = charging ?? CardinalEnemyAIEngine.chooseBehavior(e, this.formation, this.rng);
    e.turns++;
    if (this.rules?.state.rule === 'RULE_E_MIRROR_DUEL' && !charging && e.turns % 3 === 0) { e.parryRemaining = 6; this.schedule(e, 8, 0); return; }
    if (!charging && node.isTelegraphedSkill) { e.charging = node; e.waitCount = e.definition.reachableCombat?Math.max(6,node.telegraphCounts):node.telegraphCounts - (e.definition.environmentalAura && e.definition.floor >= 81 && e.definition.floor <= 90 ? 2 : 0); this.record(`${node.name} 予兆${e.waitCount}c`); return; }
    e.charging = undefined;
    const targets = node.targetRule === 'ALL' ? this.party.filter(a => a.hp > 0) : node.targetRule === 'FRONT' ? this.party.filter(a => a.hp > 0 && this.formation.isFront(a)) : [CardinalEnemyAIEngine.selectTarget(e, node, this.formation, this.rng, aura.provokeMultiplier)];
    this.status.onAttack(e);
    if (e.hp <= 0 || this.finished) return;
    if (this.rules?.protectVip(this.party, e, this.rng.nextFloat())) {
      this.rules.state.vip!.hp = Math.max(0, this.rules.state.vip!.hp - Math.floor(e.atk * node.damageMult));
      this.schedule(e, node.baseDelay, node.postDelay); return;
    }
    const ailmentSource=e.definition.reachableCombat?{...e,atk:Math.floor(e.atk*e.definition.reachableCombat.damageBps/10000)}:e;
    const observedHits:EnemyAttackResult[]=[];
    for (const target of targets) {
      if (this.finished) break;
      if (charging && this.formation.isFront(target) && this.timeline.resolveParry(target, e.id, aura.blizzard ? .5 : 1)) { observedHits.push({actorId:target.id,hpBefore:target.hp,hpAfter:target.hp,hits:[],parried:true,evaded:false});this.parries++; if (target.role === 'PLAYER') { this.telemetry.parries++; this.credit('PARRY_MASTER', target); this.credit('CRISIS_EDGE', target); } target.proficiency = WeaponProficiencyManager.gain(e.definition.floor, target.weaponType, target.proficiency, 'PARRY_OR_SWITCH', this.events).proficiency; this.addBreak((Equipment.hasSignature(target,'COUNTER_BREAKER') ? 80 : 45) + (Equipment.effects(target).parryBreakFlat ?? 0), false, target); this.authorityParry(target);T1.trigger(target,'ON_PARRY_SUCCESS');if (Equipment.hasSignature(target,'COUNTER_BREAKER')) { target.sp = Math.min(target.maxSp, target.sp + 25); target.signatureCharge = true; } this.record(`${target.name}のジャストパリィ`); continue; }
      const evasion=this.evasion(target,aura.evasionPenalty);
      if (this.rng.nextFloat() < evasion) {observedHits.push({actorId:target.id,hpBefore:target.hp,hpAfter:target.hp,hits:[],parried:false,evaded:true});continue;}
      const stance = this.formation.stance;
      if (this.finished || target.hp <= 0) break;
      const defense = BuffStackingResolver.effective(target, 'DEF') * (1 - (node.execution?.defIgnoreBps ?? 0) / 10000) * aura.defenseMultiplier * aura.statMultiplier * (stance === 'HATE_DIVERT' && target.role === 'TANK' ? 1.2 : 1);
      const damage = Math.max(1, Math.floor(Authority.mitigation(target) * T1.effects(target,{front:this.formation.isFront(target)}).mitigationMultiplier * e.atk * node.damageMult * 100 / (100 + defense) * (target.activePostDelay > 0 ? 1.25 * (target.castDamageTakenMultiplier ?? 1) * (1 - (Equipment.effects(target).castReductionBps ?? 0) / 10000) : 1) * (this.formation.isFront(target) ? 1 : 0.75) * (target.guardRemaining > 0 ? 1 - Math.min(config.soulRules.caps.guardReductionBps / 10000, 0.45 + (Equipment.effects(target).guardReductionBps ?? 0) / 10000) : 1) * (stance === 'DEFENSE_HEAL' ? 0.8 : stance === 'FOCUS_ASSAULT' ? 1.1 : 1)));
      if (damage >= target.maxHp) this.oneShotRiskDetected = true;
      const priorHp = target.hp;
      const hits = node.execution?.hitCount ?? 1;
      const landedHits:number[]=[];for (let hit = 0; hit < hits && target.hp > 0; hit++){const beforeHit=target.hp;this.status.damage(target, Math.floor(damage / hits) + (hit === hits - 1 ? damage % hits : 0));landedHits.push(beforeHit-target.hp);}
      observedHits.push({actorId:target.id,hpBefore:priorHp,hpAfter:target.hp,hits:landedHits,parried:false,evaded:false});
      const actualDamage = priorHp - target.hp;
      if (actualDamage > 0 && this.formation.isFront(target) && node.targetRule !== 'ALL' && node.targetRule !== 'FRONT') this.credit('FRONT_TANK', target);
      if(actualDamage>0)T1.trigger(target,'ON_DAMAGE_TAKEN',{front:this.formation.isFront(target)});
      if (actualDamage > 0) this.events.emit('ON_DAMAGE_TAKEN', { actorId: target.id, sourceId: e.id, damage: actualDamage, singleTarget: node.targetRule !== 'ALL' && node.targetRule !== 'FRONT', front: this.formation.isFront(target) });
      target.hate *= 0.85;
      if (node.execution && target.hp > 0) {
        for (const effect of node.execution.ailments) for (let i = 0; i < effect.stacks && target.hp > 0; i++) this.status.tryInflictAilment(ailmentSource, target, effect.id as AilmentType, effect.chance, effect.chance === 1);
        if (node.execution.defDownBps) BuffStackingResolver.apply(target, { groupId: 'BOSS_DEF_DOWN', skillUid: node.id, potency: -node.execution.defDownBps / 10000, remaining: node.execution.defDownCounts, stat: 'DEF', bucket: 'B', stackable: false });
      }
      if (node.ailment) this.status.tryInflictAilment(ailmentSource, target, node.ailment as AilmentType, (node.ailmentChance ?? 0.25) + (node.ailment === 'AIL_03_BLEED' ? aura.bleedChanceBonus : 0));
      for (const effect of node.additionalAilments ?? []) this.status.tryInflictAilment(ailmentSource, target, effect.id as AilmentType, effect.chance + (effect.id === 'AIL_03_BLEED' ? aura.bleedChanceBonus : 0));
      this.record(`${e.name}の${node.name}：${target.name}に${damage}`);
    }
    this.events.emit('ON_ENEMY_ATTACK_RESOLVED',{enemyId:e.id,castId:`${e.id}/${e.turns}/${this.timeline.count}`,node,results:observedHits});
    e.cooldowns[node.id] = node.cooldown;
    if (e.breakRemaining <= 0) this.schedule(e, node.baseDelay, node.postDelay);
  }
  public run(): { won: boolean; actions: number; counts: number; breaks: number; firstBreakTurn: number; parries: number; switches: number } {
    while (!this.finished) this.step();
    return { won: this.won, actions: this.actions, counts: this.timeline.count, breaks: this.breaks, firstBreakTurn: this.firstBreakTurn, parries: this.parries, switches: this.switchCount };
  }
}
