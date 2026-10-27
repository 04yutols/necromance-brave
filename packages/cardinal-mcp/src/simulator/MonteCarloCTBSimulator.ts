import {CardinalCampaignBossRules as CampaignBoss,type CampaignBossDifficulty} from '@necromance/cardinal-engine';
import { CardinalEncounterRules, COMBAT_RULES, CombatRule, CardinalFloorScaler, CardinalMonsterAndSoulGenerator, SeededPRNG, MonsterDef, MASTER_PROVENANCE, CardinalSoulRules, CardinalProgressionRules, CardinalReachableCombatRules, CardinalSwordSkillRules, WEAPON_ROTATION_TABLE } from '@necromance/cardinal-engine';
import { CombatSession, createActor, CombatActor, SkillMasteryManager, TelemetryEffectResolver, AuthorityEffectResolver } from '@necromance/core-runtime';
export class MonteCarloCTBSimulator {
  public static expectedParty(floor: number): CombatActor[] {
    const scale = CardinalFloorScaler.computeFloorSnapshot(floor);
    const level = scale.levelCapMax;
    return (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => {
      const stats = CardinalProgressionRules.expectedStats(role, level);
      const actor = createActor(role, role, level, stats, CardinalFloorScaler.getWeaponAtk(floor, 'RARE', 10));
      actor.skillPolicy = 'LEGACY';
      actor.proficiency = scale.proficiencyCap;
      return actor;
    });
  }
  private static validateDefinition(floor:number,boss:MonsterDef){
    if (boss.floor !== floor) throw new Error('Boss floor mismatch');
    for (const key of ['hp', 'atk', 'maxBreak'] as const) if (!Number.isFinite(boss[key]) || boss[key] <= 0) throw new Error(`Invalid boss ${key}`);
    if (!Number.isFinite(boss.def) || boss.def < 0 || !Array.isArray(boss.behaviorNodes) || !boss.behaviorNodes.length) throw new Error('Invalid boss definition');
    const ailments = new Set(['AIL_01_POISON', 'AIL_02_BURN', 'AIL_03_BLEED', 'AIL_04_PARALYSIS', 'AIL_05_FREEZE', 'AIL_06_CURSE']);
    const validChance = (chance: number) => Number.isFinite(chance) && chance >= 0 && chance <= 1;
    for (const node of boss.behaviorNodes) {
      if (node.ailment !== undefined && !ailments.has(node.ailment) || node.ailmentChance !== undefined && !validChance(node.ailmentChance)
        || !Number.isFinite(node.weight) || node.weight < 0 || !Number.isFinite(node.damageMult) || node.damageMult <= 0
        || !Number.isFinite(node.baseDelay) || node.baseDelay < 1 || !Number.isFinite(node.postDelay) || node.postDelay < 0
        || node.isTelegraphedSkill && (!Number.isInteger(node.telegraphCounts) || node.telegraphCounts < 1)
        || node.additionalAilments !== undefined && (!Array.isArray(node.additionalAilments) || node.additionalAilments.some(effect => !effect || !ailments.has(effect.id) || !validChance(effect.chance)))) throw new Error('Invalid behavior node');
    }
  }
  public static auditEncounter(floor:number,rule:CombatRule,trials=1000,masterSeed=42,definition?:MonsterDef){
    CardinalFloorScaler.assertFloor(floor);if(!COMBAT_RULES.includes(rule)||!Number.isInteger(trials)||trials<1||trials>100000)throw new Error('Invalid special audit input');
    const ecosystem=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,masterSeed),enemy=definition??(rule==='RULE_D_TREASURE_HUNT'?CardinalEncounterRules.rareEnemy(floor,masterSeed,'GOLDEN_BUG'):ecosystem.monsters[rule==='RULE_B_PART_BREAK'?6:4]);this.validateDefinition(floor,enemy);
    let errors=0,wins=0,actions=0,counts=0,oneShotRiskDetected=false;const failures:string[]=[];
    for(let trial=0;trial<trials;trial++)try{
      const party=this.expectedParty(floor);for(const a of party)delete a.skillPolicy;
      const s=new CombatSession(party,enemy,0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed,floor,trial)),undefined,rule);
      if(rule==='RULE_E_MIRROR_DUEL')s.enableMirror({...structuredClone(party[0]),id:'MIRROR_AUDIT',name:'DPS'});
      const result=s.run();wins+=Number(result.won);actions+=result.actions;counts+=result.counts;oneShotRiskDetected ||=s.oneShotRiskDetected;
    }catch(error){errors++;if(failures.length<3)failures.push(String(error));}
    return{mode:'SPECIAL_ENCOUNTER',rulesetVersion:CardinalEncounterRules.version,rule,floor,trials,seed:masterSeed,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:'EXPECTED_PARTY_MODERN_SKILLS',wins,winRate:wins/trials,averageActions:actions/trials,averageCounts:counts/trials,errors,failures,oneShotRiskDetected,acceptance:'TERMINATION_DIAGNOSTICS_WITHOUT_BOSS_WIN_RATE_TARGETS',passed:errors===0};
  }
  public static auditParty(floor:number,input:CombatActor[],trials=1000,masterSeed=42,definition?:MonsterDef,counterPolicy:'AUTO'|'COUNTERS'='AUTO',unsealedInput?:CombatActor[],campaignDifficulty?:CampaignBossDifficulty){
    CardinalFloorScaler.assertFloor(floor);if(!Number.isInteger(trials)||trials<1||trials>100000||!Array.isArray(input)||input.length!==4||!['AUTO','COUNTERS'].includes(counterPolicy))throw new Error('Invalid modern party audit');
    const roles=['PLAYER','DPS','TANK','HEAL'];if(new Set(input.map(a=>a.id)).size!==4||new Set(input.map(a=>a.role)).size!==4||input.some(a=>!roles.includes(a.role)))throw new Error('Invalid modern party roles');
    const cap=CardinalFloorScaler.computeFloorSnapshot(floor);
    for(const actor of [...input,...(unsealedInput??[])]){
      SkillMasteryManager.validate(actor);TelemetryEffectResolver.validate(actor);AuthorityEffectResolver.validate(actor);
      if(actor.skillMasteryRulesetVersion!=='1.0.0'||actor.skillPolicy==='LEGACY'||!WEAPON_ROTATION_TABLE.some(w=>w.code===actor.weaponType)||!Number.isInteger(actor.level)||actor.level<1||actor.level>cap.levelCapMax||actor.proficiency<0||actor.proficiency>cap.proficiencyCap||Object.values(actor.skillMastery??{}).some(v=>v>cap.proficiencyCap))throw new Error('Party exceeds reachable floor caps');
      for(const value of [actor.hp,actor.maxHp,actor.sp,actor.maxSp,actor.atk,actor.def,actor.waitCount,actor.activePostDelay,actor.proficiency,...(['STR','VIT','AGI','DEX']as const).map(k=>actor.stats?.[k])])if(!Number.isFinite(value)||value<0)throw new Error('Invalid modern party stats');
      if(actor.hp<1||actor.hp>actor.maxHp||actor.sp>actor.maxSp)throw new Error('Invalid modern party resources');
    }
    if(unsealedInput&&(!Array.isArray(unsealedInput)||unsealedInput.length!==4||new Set(unsealedInput.map(a=>a.id)).size!==4||new Set(unsealedInput.map(a=>a.role)).size!==4||unsealedInput.some(a=>!roles.includes(a.role)||a.level>cap.levelCapInitial)))throw new Error('Invalid pre-seal party or XP cap');
    const boss=definition??CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,masterSeed).monsters[7];this.validateDefinition(floor,boss);if(boss.rank!=='FLOOR_BOSS')throw new Error('Modern balance audits require a floor boss');
    let errors=0,oneShotRiskDetected=false;
    const cases=[0,2].map(flags=>{
      let wins=0,actions=0,counts=0,parries=0,switches=0,potionsUsed=0,oneShots=0;const failures:string[]=[],oneShotExamples:{trial:number;log:string[];party:{role:string;maxHp:number;def:number}[]}[]=[];
      for(let trial=0;trial<trials;trial++)try{
        const compiled=campaignDifficulty?CampaignBoss.apply(boss,flags===2,campaignDifficulty):boss;
        const party=structuredClone(flags===0?(unsealedInput??input):input),initialPotions=party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0),session=new CombatSession(party,compiled,flags,new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed,floor,trial)));
        const damage=session.status.damage.bind(session.status);let statusOneShot=false;
        session.status.damage=(actor,amount)=>{if(actor.role!=='ENEMY'&&(Math.floor(amount*(actor.enhancedCurse&&actor.ailments.AIL_06_CURSE?1.15:1)))>=actor.maxHp)statusOneShot=true;damage(actor,amount);};
        if(counterPolicy==='COUNTERS'){
          let guard=0;while(!session.finished){if(++guard>12000)throw new Error('Modern audit exceeded action budget');if(session.canPlayerParry||session.pauseAtCounterWindow())session.execute(party.find(a=>a.role==='PLAYER')!,{kind:'PARRY'});else session.step();for(let chain=0;!session.finished&&chain<3;chain++){const outgoing=party.find(a=>a.hp>0&&session.formation.isFront(a)&&a.activePostDelay>0);if(!outgoing||!session.switch(outgoing))break;}}
        }else session.run();
        wins+=Number(session.won);actions+=session.actions;counts+=session.timeline.count;parries+=session.parries;switches+=session.switchCount;potionsUsed+=initialPotions-party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0);const oneShot=session.oneShotRiskDetected||statusOneShot;oneShotRiskDetected ||=oneShot;if(oneShot){oneShots++;if(oneShotExamples.length<3)oneShotExamples.push({trial,log:session.log.slice(-8),party:party.map(a=>({role:a.role,maxHp:a.maxHp,def:a.def}))});}
      }catch(error){errors++;if(failures.length<3)failures.push(String(error));}
      return{trials,wins,winRate:wins/trials,averageActions:actions/trials,averageCounts:counts/trials,averageParries:parries/trials,averageSwitches:switches/trials,averagePotionsUsed:potionsUsed/trials,oneShots,oneShotExamples,errors:failures};
    });
    const unsealed=cases[0],sealed=cases[1];return{mode:'MODERN_PARTY_SNAPSHOT',partySource:unsealedInput?'SEPARATE_PRE_AND_POST_SEAL_SNAPSHOTS':'CALLER_SUPPLIED_SNAPSHOT',reachableRulesetVersion:CardinalReachableCombatRules.version,skillRulesetVersion:CardinalSwordSkillRules.version,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,floor,trials,seed:masterSeed,counterPolicy,campaignDifficulty,campaignBossRulesetVersion:campaignDifficulty?CampaignBoss.version:undefined,oneShotPolicy:'DIAGNOSTIC_ONLY_FRONT_TANK_EXPECTED',winRateGimmickUnsealed:unsealed.winRate,winRateGimmickSealed:sealed.winRate,errors,oneShotRiskDetected,balancePassed:errors===0&&unsealed.winRate>=.15&&unsealed.winRate<=.3&&sealed.winRate>=.75&&sealed.winRate<=.9,unsealed,sealed};
  }
  public static audit(floor: number, trials = 1000, masterSeed = 42, definition?: MonsterDef) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(trials) || trials < 1 || trials > 100000) throw new RangeError('Trials must be between 1 and 100000');
    const boss = definition ?? CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, masterSeed).monsters[7];
    this.validateDefinition(floor,boss);
    let errors = 0, oneShotRiskDetected = false;
    const cases = [0, 2].map(flags => {
      let wins = 0, actions = 0, breaks = 0, countedBreaks = 0, counts = 0;
      const failures: string[] = [];
      for (let i = 0; i < trials; i++) {
        try {
          const party = this.expectedParty(floor);
          const session = new CombatSession(party, boss, flags, new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, i)));
          const result = session.run();
          wins += Number(result.won); actions += result.actions; counts += result.counts;
          if (result.firstBreakTurn) { breaks += result.firstBreakTurn; countedBreaks++; }
          if (session.oneShotRiskDetected) oneShotRiskDetected = true;
        } catch (error) { errors++; if (failures.length < 3) failures.push(String(error)); }
      }
      return { trials, wins, winRate: wins / trials, averageActions: actions / trials, averageCounts: counts / trials, averageTurnsToBreak: countedBreaks ? breaks / countedBreaks : 0, errors: failures };
    });
    const winRateGimmickUnsealed = cases[0].winRate, winRateGimmickSealed = cases[1].winRate;
    return { progressionRulesetVersion: CardinalProgressionRules.version, scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, equipmentProfile: 'BASELINE_LEGACY_SKILL_PACKETS_NO_SOULS', masterDataDigest: MASTER_PROVENANCE.masterDataDigest, floor, trials, seed: masterSeed, winRateGimmickUnsealed, winRateGimmickSealed, averageTurnsToBreak: cases[1].averageTurnsToBreak, oneShotRiskDetected, errors,
      balancePassed: errors === 0 && !oneShotRiskDetected && winRateGimmickUnsealed >= 0.15 && winRateGimmickUnsealed <= 0.3 && winRateGimmickSealed >= 0.75 && winRateGimmickSealed <= 0.9,
      unsealed: cases[0], sealed: cases[1] };
  }
}
