import { gameAudio, tones } from './GameAudio.js';
import { hasNecromanceBattleRedesignStage1, hasNecromanceBossBreak, necromanceBattleRedesignStage1Rules, necromanceBossBreakRules, necromanceBattleCues } from '@necromance/cardinal-engine';
import type { NecromanceCue } from '@necromance/cardinal-engine';
import { openingEncounterCombatRules } from '@necromance/core-runtime';
import type { CommandResult, NecromanceSave } from '@necromance/core-runtime';
import { HeroSwordPlayback, mapProtagonistSkill } from './HeroSwordPlayback.js';
import { battleHitEffectUrls } from './art/battleHitEffectData.js';
import { adoptedBattleEffectByKey } from './BattleEnvCatalog.js';
import { FinalVfx, finalBattleEffects, finalBattleTimings } from './FinalVfx.js';

function committedBattleCues(before: NecromanceSave, after: NecromanceSave, result: CommandResult) {
  if (result.revision !== after.revision || result.revision <= before.revision) return [];
  const confirmed = new Set(result.eventIds);
  return necromanceBattleCues(after.events.outbox.filter(event =>
    event.seq >= before.events.nextSeq && event.causeCommandId === result.commandId && confirmed.has(event.eventId)), after.identity.protagonistId);
}

const enemySkills: Record<string, string> = { ENEMY_ATTACK: '敵の攻撃', ENEMY_GUARD: '深淵の守り', HEAVY: '強撃', HEX: '呪詛' };
const cueLabels = { guard: '防護を展開', support: '支援を付与', bind: '拘束が有効', interrupt: '妨害が有効', status: '状態が作用',
  tell: '構え', form: '魔神化', contribution: '準備の印が成立', ineffective: '効果なし', skip: '行動不能', hit: '被害' };
export function describeBattleCue(
  cue: NecromanceCue,
  actor: (id: string) => string,
  ability: (id: string) => string,
  intentLabel?: string,
  directAttackLabel?: string,
) {
  const source = cue.actorId ? actor(cue.actorId) : '';
  const target = cue.targetId ? actor(cue.targetId) : '';
  const skillName = cue.abilityId
    ? (cue.abilityId === 'HEAVY' && intentLabel
        ? intentLabel
        : cue.abilityId === 'ENEMY_ATTACK' && directAttackLabel
          ? directAttackLabel
          : enemySkills[cue.abilityId]) ?? ability(cue.abilityId)
    : '';
  if (cue.kind === 'hit') {
    const label = skillName ? `（${skillName}）` : '';
    return `${source}${label} → ${target}　被害 ${cue.damage}`;
  }
  if (cue.kind === 'tell') return `${cue.detail === 'HEX' ? '呪詛' : intentLabel ?? '強撃'}の構え → ${target}`;
  if (cue.detail === 'COMMANDER_INTERVENTION') return '軍団長が割って入り、先代団長の攻撃を遅らせました。';
  if (cue.detail === 'BOSS_INTENT_BROKEN') return `${target || '敵'}の大技をブレイクした`;
  if (cue.kind === 'form') return cue.detail === 'ACTIVE' ? '主人公が魔神化' : '主人公が魔神化を終了';
  if (cue.kind === 'contribution') return (cue.detail === 'HERO' ? '勇者' : '死霊術') + 'の準備の印が成立';
  if (cue.kind === 'status') {
    if (cue.detail?.startsWith('BOSS_FRENZY_TICK:')) {
      const dmg = typeof cue.damage === 'number' && cue.damage > 0 ? `（味方全体 計${cue.damage}被害）` : '';
      return `${source || '敵'}の狂暴化の圧が味方を蝕む${dmg}`;
    }
    if (cue.detail?.startsWith('BOSS_FRENZY:')) {
      const stage = cue.detail.slice('BOSS_FRENZY:'.length);
      return `${source || '敵'}が狂暴化した（段階${stage}）`;
    }
    return cue.detail === 'ENEMY_GUARD_EXPIRED' ? `${source || '敵'}の防護が解けた` : cue.detail === 'STUN' ? '行動阻害が作用' : '毒が作用';
  }
  if (cue.kind === 'guard' && cue.detail === 'ENEMY_GUARD') return `${source || '敵'}が身を守った`;
  if (cue.kind === 'skip') return cue.detail === 'BOSS_BROKEN' ? `${source}は大技を止められ、体勢を立て直している` : source + '　行動不能';
  if (cue.kind === 'guard' && typeof cue.healed === 'number' && cue.healed > 0) {
    return `${skillName || source}　HP +${cue.healed} 回復・護りを展開${target && target !== source ? ' → ' + target : ''}`;
  }
  const skill = skillName || source;
  return skill + '　' + cueLabels[cue.kind] + (target && target !== source ? ' → ' + target : '');
}

const vibrations = { hit: [24], tell: [16, 30, 16], form: [32, 24, 20] } as const;
const motions = {
  brace: [{ transform: 'scale(1)' }, { transform: 'scale(.92)' }, { transform: 'scale(1)' }],
  rise: [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }],
};

function spawnPopup(parent: HTMLElement | null, cue: NecromanceCue, text: string, extraClass?: string) {
  if (!parent) return;
  const pop = document.createElement('div');
  pop.className = 'nb-damage-pop' + (extraClass ? ' ' + extraClass : '');
  pop.dataset.reactionEvent = cue.eventId;
  pop.textContent = text;
  pop.setAttribute('aria-hidden', 'true');
  parent.appendChild(pop);
  setTimeout(() => { pop.remove(); }, 750);
}

type HitEffect = keyof typeof battleHitEffectUrls;
const swordHitEffects = { FIRE_SWEEP: 'fire', THUNDER_THRUST: 'thunder', HEAVY_CLEAVE: 'cleave' } as const;
const hitSizes = { slash: 1, claw: .78, blunt: .78, heavy: 1.35, fire: 1, thunder: 1, cleave: 1 };

function hitEffect(cue: NecromanceCue, actor: HTMLElement | null, directAttackEffect?: HitEffect): HitEffect | undefined {
  switch (cue.abilityId) {
    case 'HEX': return undefined;
    case 'HEAVY': return 'heavy';
    case 'NRA_HERO_ATTACK':
    case 'NRA_WEAPON_APPLICATION':
    case 'NRA_BONE_STRIKE': return 'slash';
    case 'NRA_PURSUIT': return 'claw';
    case 'NRA_UNDEAD_ATTACK': return 'blunt';
    case 'ENEMY_ATTACK': return directAttackEffect ?? (actor?.dataset.shape === 'wolf' ? 'claw' : 'blunt');
    default:
      return actor?.dataset.artRole === 'PROTAGONIST' && cue.abilityId
        ? swordHitEffects[mapProtagonistSkill(cue.abilityId)] : undefined;
  }
}

function spawnHitEffect(target: HTMLElement, effect: HitEffect, duration: number) {
  const art = target.querySelector('svg');
  if (!art) return;
  const image = document.createElement('img');
  image.className = 'nb-hit-effect';
  image.dataset.hitEffect = effect;
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.src = battleHitEffectUrls[effect];
  const body = art.getBoundingClientRect();
  const unit = target.getBoundingClientRect();
  image.style.left = `${body.left - unit.left + body.width / 2}px`;
  image.style.top = `${body.top - unit.top + body.height / 2}px`;
  image.style.width = `${Math.min(art.clientWidth, art.clientHeight) * hitSizes[effect]}px`;
  target.append(image);
  const animation = image.animate([
    { opacity: 1, scale: '1.14', offset: 0 },
    { opacity: 1, scale: '1', offset: 24 / duration },
    { opacity: .92, scale: '.98', offset: (effect === 'heavy' ? 96 : 90) / duration, easing: 'ease-out' },
    { opacity: 0, scale: '.58' },
  ], duration);
  animation.onfinish = animation.oncancel = () => image.remove();
}

function spawnBleedEffect(target: HTMLElement, duration: number) {
  const art = target.querySelector('svg');
  if (!art) return;
  const bleed = adoptedBattleEffectByKey('bleed');
  const image = document.createElement('img');
  image.className = 'nb-hit-effect nb-bleed-effect';
  image.dataset.battleEffect = 'bleed';
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.src = bleed.url;
  const body = art.getBoundingClientRect();
  const unit = target.getBoundingClientRect();
  image.style.left = `${body.left - unit.left + body.width / 2}px`;
  image.style.top = `${body.top - unit.top + body.height / 2}px`;
  image.style.width = `${Math.max(44, Math.min(art.clientWidth, art.clientHeight) * 0.88)}px`;
  target.append(image);
  const animation = image.animate([
    { opacity: 0, scale: '0.78', offset: 0 },
    { opacity: 1, scale: '1.08', offset: 0.2 },
    { opacity: 0.92, scale: '1', offset: 0.55, easing: 'ease-out' },
    { opacity: 0, scale: '0.94' },
  ], duration);
  animation.onfinish = animation.oncancel = () => image.remove();
}

function shouldShowBleedSlash(cue: NecromanceCue): boolean {
  if (cue.kind === 'status') {
    return cue.detail !== 'ENEMY_GUARD_EXPIRED' && cue.detail !== 'STUN' && !cue.detail?.startsWith('BOSS_FRENZY');
  }
  if (cue.kind !== 'hit' || !cue.damage || cue.damage <= 0) return false;
  switch (cue.abilityId) {
    case 'HEAVY':
    case 'ENEMY_ATTACK':
    case 'NRA_HERO_ATTACK':
    case 'NRA_WEAPON_APPLICATION':
    case 'NRA_BONE_STRIKE':
    case 'NRA_PURSUIT':
    case 'NRA_HERO_BREAK':
    case 'NRA_DEMON_STRIKE':
    case 'NRA_DEMON_JOB_RIFT_GREATSWORD':
    case 'NRA_DEMON_JOB_DEMON_BLADE':
    case 'NRA_DEMON_JOB_RIFT_CLEAVE':
    case 'NRA_DEMON_JOB_OATH_TWIN_STRIKE':
    case 'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE':
    case 'NRA_DEMON_JOB_OATH_CHAIN_STRIKE':
      return true;
    default:
      return false;
  }
}

export class BattlePlayback {
  cues: NecromanceCue[] = [];
  motion = true;
  get sound() { return gameAudio.settings.se > 0; }
  haptics = false;
  private readonly sword = new HeroSwordPlayback();
  private readonly finalVfx = new FinalVfx();
  get cinematicLocked() { return this.finalVfx.locked; }
  get willPlayMajor() { return this.showMotion && !document.hidden && finalBattleEffects(this.cues).length > 0; }
  private mitigation?: { eventId: string; amount: number; capped: boolean };
  private preloadedHitEffects?: HTMLImageElement[];
  private hitEffectUntil = 0;

  get hitEffectRemaining() {
    return Math.max(0, this.hitEffectUntil - performance.now());
  }

  record(before: NecromanceSave, after: NecromanceSave, result: CommandResult) {
    this.hitEffectUntil = 0;
    this.cues = committedBattleCues(before, after, result);
    this.mitigation = undefined;
    const hits = this.cues.filter(cue => cue.kind === 'hit');
    if (hits.length !== 1 || before.combat?.encounterId !== after.combat?.encounterId) return;
    const prevented = (after.combat?.control?.metrics.prevented ?? 0) - (before.combat?.control?.metrics.prevented ?? 0);
    if (prevented <= 0) return;
    const [hit] = hits;
    const target = after.combat?.participants.find(actor => actor.id === hit.targetId);
    const targetHp = target ? after.inventory.resourcesByOwner[target.id]?.hp ?? 0 : 0;
    const capBps = hasNecromanceBossBreak(after.rules.rulesetVersion)
      ? (hit.abilityId === 'HEAVY' ? necromanceBossBreakRules.guardAbsorbCapHeavyBps : necromanceBossBreakRules.guardAbsorbCapBps)
      : (hit.abilityId === 'HEAVY' ? necromanceBattleRedesignStage1Rules.guardAbsorbCapHeavyBps : necromanceBattleRedesignStage1Rules.guardAbsorbCapBps);
    // A lethal hit reports HP lost, so only surviving targets reveal the full incoming damage.
    const capped = hasNecromanceBattleRedesignStage1(after.rules.rulesetVersion) &&
      target?.role !== 'ENEMY' && targetHp > 0 && hit.damage !== undefined &&
      prevented === Math.floor((hit.damage + prevented) * capBps / 10000);
    this.mitigation = { eventId: hit.eventId, amount: prevented, capped };
  }

  description(
    cue: NecromanceCue,
    actor: (id: string) => string,
    ability: (id: string) => string,
    intentLabel?: string,
    directAttackLabel?: string,
  ) {
    const prevented = this.preventedAt(cue);
    return describeBattleCue(cue, actor, ability, intentLabel, directAttackLabel) + (prevented ? ` / 防護で ${prevented} 軽減${this.mitigation?.capped ? '（上限）' : ''}` : '');
  }

  private preventedAt(cue: NecromanceCue) {
    return this.mitigation?.eventId === cue.eventId ? this.mitigation.amount : 0;
  }

  private get showMotion() {
    return this.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private get cue() {
    return this.cues.find(item => item.kind === 'form' && item.detail === 'ACTIVE') ??
      this.cues.find(item => item.kind === 'interrupt' && item.detail === 'BOSS_INTENT_BROKEN') ??
      this.cues.find(item => item.kind === 'form') ??
      this.cues.find(item => Object.hasOwn(tones, item.kind) && item.kind !== 'contribution') ??
      this.cues.find(item => item.kind === 'contribution');
  }

  attachSword(root: HTMLElement, save: NecromanceSave) {
    if (hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion) && this.showMotion) {
      this.preloadedHitEffects ??= [...Object.values(battleHitEffectUrls), adoptedBattleEffectByKey('bleed').url].map(src => {
        const image = new Image();
        image.src = src;
        void image.decode().catch(() => {});
        return image;
      });
    }
    this.sword.attach(root, save);
  }

  stopSword() { this.sword.stop(); this.finalVfx.clear(); }

  canPlaySword(save: NecromanceSave) {
    const cue = this.cue;
    return !!cue && this.showMotion && !document.hidden && this.sword.canPlay(save, cue);
  }

  canPresentHit(save: NecromanceSave) {
    return this.willPlayMajor || this.canPlaySword(save) || (this.showMotion && !document.hidden &&
      this.cue?.kind === 'hit' && this.cue.abilityId !== 'HEX' &&
      hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion));
  }

  set(key: string, value: boolean) {
    if (key === 'motion') { this.motion = value; if (!value) this.finalVfx.clear(); }
    if (key === 'haptics') this.haptics = value;
    if (key === 'sound') gameAudio.update({ se: value ? gameAudio.settings.se || 100 : 0 });
  }

  play(root: HTMLElement, save?: NecromanceSave, complete?: () => void) {
    const cue = this.cue;
    if (!cue) { complete?.(); return; }
    const effects = finalBattleEffects(this.cues);
    if (this.willPlayMajor) {
      // Committed major cues take precedence over the ordinary one-hit presentation.
      // Both can be emitted by one command; neither is lost to the first-hit selection.
      this.hitEffectUntil = performance.now() + effects.reduce((ms, kind) => ms + finalBattleTimings[kind].unlock, 0);
      const run = (index: number) => {
        if (index >= effects.length || document.hidden || !this.showMotion) {
          this.hitEffectUntil = 0;
          complete?.();
          return;
        }
        const kind = effects[index];
        const event = this.cues.find(c => kind === 'break'
          ? c.kind === 'interrupt' && c.detail === 'BOSS_INTENT_BROKEN'
          : c.kind === 'form' && c.detail === 'ACTIVE');
        const began = this.finalVfx.battle(root, kind, () => {
          if (event) this.vibrate(event);
        }, () => run(index + 1));
        if (!began) {
          if (event) this.feedback(event, save);
          run(index + 1);
        }
      };
      run(0);
      return;
    }
    const tableau = root.querySelector('.nb-tableau');
    const unitFor = (id: string | null) => id ? tableau?.querySelector<HTMLElement>(`[data-art-actor="${CSS.escape(id)}"]`) ?? null : null;
    const actor = unitFor(cue.actorId), target = unitFor(cue.targetId);
    const stage1Hit = cue.abilityId !== 'HEX' && save && hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion);
    const finish = complete && (() => {
      const remaining = this.hitEffectRemaining;
      if (remaining > 0) setTimeout(complete, remaining);
      else complete();
    });
    const encounterDefId = save?.combat ? save.story?.encounters[save.combat.encounterId]?.definitionId : undefined;
    const directAttackEffect = save && cue.abilityId === 'ENEMY_ATTACK'
      ? openingEncounterCombatRules(save, encounterDefId)?.directAttackEffect
      : undefined;
    const contact = () => {
      if (tableau?.isConnected && this.showMotion && cue.kind === 'hit' && cue.damage !== undefined) {
        if (stage1Hit && target) {
          const effect = hitEffect(cue, actor, directAttackEffect);
          if (effect) {
            const duration = effect === 'heavy' ? 450 : 290;
            this.hitEffectUntil = performance.now() + duration;
            tableau.setAttribute('data-stage1-impact', '');
            spawnHitEffect(target, effect, duration);
          }
          if (shouldShowBleedSlash(cue)) {
            spawnBleedEffect(target, cue.abilityId === 'HEAVY' ? 440 : 320);
          }
          this.sword.flash(target);
        }
        const prevented = this.preventedAt(cue);
        const popClass = [prevented ? 'nb-pop-blocked' : '', cue.detail === 'DIRECT_ATTACK' ? 'nb-pop-direct' : ''].filter(Boolean).join(' ') || undefined;
        spawnPopup(target, cue, `−${cue.damage}` + (prevented ? ` / 防護 ${prevented}` : ''), popClass);
      }
      if (!tableau || tableau.isConnected) this.feedback(cue, save);
    };
    if (save && this.canPlaySword(save) && this.sword.play(cue, contact, finish)) return;

    if (this.showMotion) {
      const direction = actor && target && target.offsetLeft < actor.offsetLeft ? -1 : 1;
      const shift = (distance: number): Keyframe[] =>
        [{ transform: 'translateX(0)' }, { transform: `translateX(${direction * distance}px)` }, { transform: 'translateX(0)' }];
      const animate = (unit: HTMLElement | null, frames: Keyframe[], signal: string) => {
        const svg = unit?.querySelector('svg');
        if (unit && svg && typeof svg.animate === 'function') {
          unit.dataset.motionCue = signal;
          const animation = svg.animate(frames, { duration: 240, easing: 'ease-out' });
          const clear = () => { delete unit.dataset.motionCue; };
          animation.onfinish = clear;
          animation.oncancel = clear;
        }
      };
      animate(actor, cue.kind === 'hit' ? shift(5) : cue.kind === 'guard' ? motions.brace : motions.rise, cue.kind);
      if (cue.targetId !== cue.actorId && cue.kind !== 'tell') {
        animate(target, cue.kind === 'hit' ? shift(4) : motions.brace, cue.kind);
      }

      if (cue.kind === 'hit' && target) {
        if (actor && actor !== target && stage1Hit && cue.damage !== undefined) this.sword.react(actor, target, direction);
        target.classList.add('nb-hit-shake');
        if (!stage1Hit) target.classList.add('nb-hit-flash');
        setTimeout(() => {
          target.classList.remove('nb-hit-shake', 'nb-hit-flash');
        }, 340);
      } else if (cue.kind === 'guard') {
        const label = typeof cue.healed === 'number' && cue.healed > 0 ? `+${cue.healed} 護り` : '防護';
        spawnPopup(target ?? actor, cue, label, 'nb-pop-guard');
      } else if (cue.kind === 'support' && (cue.abilityId === 'NRA_DEMON_JOB_NETHER_DECREE' || cue.abilityId === 'NRA_DEMON_JOB_UNDEAD_COMMAND' || cue.abilityId === 'NRA_DEMON_JOB_SOUL_ARMY_DECREE')) {
        spawnPopup(target ?? actor, cue, cue.abilityId === 'NRA_DEMON_JOB_SOUL_ARMY_DECREE' ? '魂軍大令' : cue.abilityId === 'NRA_DEMON_JOB_UNDEAD_COMMAND' ? '死霊軍令' : '冥軍の号令', 'nb-pop-form');
      } else if (cue.kind === 'bind' && (cue.abilityId === 'NRA_DEMON_JOB_ECLIPSE_WEDGE' || cue.abilityId === 'NRA_DEMON_JOB_CHRONO_CHAINS' || cue.abilityId === 'NRA_DEMON_JOB_CHRONO_SEVER')) {
        spawnPopup(target ?? actor, cue, cue.abilityId === 'NRA_DEMON_JOB_CHRONO_SEVER' ? '時断遅延' : cue.abilityId === 'NRA_DEMON_JOB_CHRONO_CHAINS' ? '時縛遅延' : '時蝕遅延', 'nb-pop-interrupt');
      } else if (cue.kind === 'interrupt') {
        spawnPopup(target ?? actor, cue, cue.detail === 'BOSS_INTENT_BROKEN' ? 'ブレイク' : '妨害', 'nb-pop-interrupt');
      } else if (cue.kind === 'status') {
        if (cue.detail?.startsWith('BOSS_FRENZY_TICK:')) {
          const label = typeof cue.damage === 'number' && cue.damage > 0 ? `狂暴圧 -${cue.damage}` : '狂暴圧';
          spawnPopup(actor ?? target, cue, label, 'nb-pop-frenzy');
        } else if (cue.detail?.startsWith('BOSS_FRENZY:')) {
          const stage = cue.detail.slice('BOSS_FRENZY:'.length);
          spawnPopup(actor ?? target, cue, `狂暴化 ${stage}`, 'nb-pop-frenzy');
        } else {
          const label = cue.detail === 'ENEMY_GUARD_EXPIRED' ? '防護解除' : cue.detail === 'STUN' ? '行動阻害' : '毒';
          if (target && shouldShowBleedSlash(cue)) {
            spawnBleedEffect(target, 380);
          }
          spawnPopup(target ?? actor, cue, label, 'nb-pop-status');
        }
      } else if (cue.kind === 'form') {
        spawnPopup(actor, cue, cue.detail === 'ACTIVE' ? '魔神化' : '魔神化解除', 'nb-pop-form');
      }
    }
    contact();
    if (save && this.showMotion) {
      void this.sword.attach(root, save);
    }
    finish?.();
  }

  private feedback(cue: NecromanceCue, save?: NecromanceSave) {
    gameAudio.playCue(cue, save);
    this.vibrate(cue);
  }

  private vibrate(cue: NecromanceCue) {
    const pattern = vibrations[cue.kind as keyof typeof vibrations];
    if (this.haptics && pattern && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([...pattern]); } catch { /* Device support varies. */ }
    }
  }
}
