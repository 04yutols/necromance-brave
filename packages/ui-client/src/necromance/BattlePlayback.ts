import { necromanceBattleCues } from '@necromance/cardinal-engine';
import type { NecromanceCue } from '@necromance/cardinal-engine';
import type { CommandResult, NecromanceSave } from '@necromance/core-runtime';
import { HeroSwordPlayback } from './HeroSwordPlayback.js';

function committedBattleCues(before: NecromanceSave, after: NecromanceSave, result: CommandResult) {
  if (result.revision !== after.revision || result.revision <= before.revision) return [];
  const confirmed = new Set(result.eventIds);
  return necromanceBattleCues(after.events.outbox.filter(event =>
    event.seq >= before.events.nextSeq && event.causeCommandId === result.commandId && confirmed.has(event.eventId)), after.identity.protagonistId);
}

const enemySkills: Record<string, string> = { ENEMY_ATTACK: '敵の攻撃', ENEMY_GUARD: '深淵の守り', HEAVY: '強撃', HEX: '呪詛' };
const cueLabels = { guard: '防護を展開', support: '支援を付与', bind: '拘束が有効', interrupt: '妨害が有効', status: '状態が作用',
  tell: '構え', form: '魔神化', contribution: '準備の印が成立', ineffective: '効果なし', skip: '行動不能', hit: '被害' };
function describeBattleCue(cue: NecromanceCue, actor: (id: string) => string, ability: (id: string) => string, intentLabel?: string) {
  const source = cue.actorId ? actor(cue.actorId) : '';
  const target = cue.targetId ? actor(cue.targetId) : '';
  if (cue.kind === 'hit') {
    const label = cue.abilityId === 'HEAVY' && intentLabel ? `（${intentLabel}）` : '';
    return `${source}${label} → ${target}　被害 ${cue.damage}`;
  }
  if (cue.kind === 'tell') return `${cue.detail === 'HEX' ? '呪詛' : intentLabel ?? '強撃'}の構え → ${target}`;
  if (cue.detail === 'COMMANDER_INTERVENTION') return '軍団長が割って入り、先代団長の攻撃を遅らせました。';
  if (cue.kind === 'form') return cue.detail === 'ACTIVE' ? '主人公が魔神化' : '主人公が魔神化を終了';
  if (cue.kind === 'contribution') return (cue.detail === 'HERO' ? '勇者' : '死霊術') + 'の準備の印が成立';
  if (cue.kind === 'status') return cue.detail === 'ENEMY_GUARD_EXPIRED' ? `${source || '敵'}の防護が解けた` : cue.detail === 'STUN' ? '行動阻害が作用' : '毒が作用';
  if (cue.kind === 'guard' && cue.detail === 'ENEMY_GUARD') return `${source || '敵'}が身を守った`;
  if (cue.kind === 'skip') return source + '　行動不能';
  const skill = cue.abilityId ? (cue.abilityId === 'HEAVY' && intentLabel ? intentLabel : enemySkills[cue.abilityId]) ?? ability(cue.abilityId) : source;
  return skill + '　' + cueLabels[cue.kind] + (target && target !== source ? ' → ' + target : '');
}

const tones = { hit: [120, 64], guard: [262, 196], support: [392, 523], bind: [294, 185], interrupt: [220, 155],
  tell: [105, 135], form: [196, 294], status: [155, 123], contribution: [330, 440] } as const;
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

export class BattlePlayback {
  cues: NecromanceCue[] = [];
  motion = true;
  sound = false;
  haptics = false;
  private context?: AudioContext;
  private readonly sword = new HeroSwordPlayback();
  private mitigation?: { eventId: string; amount: number };

  record(before: NecromanceSave, after: NecromanceSave, result: CommandResult) {
    this.cues = committedBattleCues(before, after, result);
    this.mitigation = undefined;
    const hits = this.cues.filter(cue => cue.kind === 'hit');
    if (hits.length !== 1 || before.combat?.encounterId !== after.combat?.encounterId) return;
    const prevented = (after.combat?.control?.metrics.prevented ?? 0) - (before.combat?.control?.metrics.prevented ?? 0);
    if (prevented > 0) this.mitigation = { eventId: hits[0].eventId, amount: prevented };
  }

  description(cue: NecromanceCue, actor: (id: string) => string, ability: (id: string) => string, intentLabel?: string) {
    const prevented = this.preventedAt(cue);
    return describeBattleCue(cue, actor, ability, intentLabel) + (prevented ? ` / 防護で ${prevented} 軽減` : '');
  }

  private preventedAt(cue: NecromanceCue) {
    return this.mitigation?.eventId === cue.eventId ? this.mitigation.amount : 0;
  }

  private get showMotion() {
    return this.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private get cue() {
    return this.cues.find(item => item.kind === 'form') ??
      this.cues.find(item => Object.hasOwn(tones, item.kind) && item.kind !== 'contribution') ??
      this.cues.find(item => item.kind === 'contribution');
  }

  attachSword(root: HTMLElement, save: NecromanceSave) {
    this.sword.attach(root, save);
  }

  stopSword() { this.sword.stop(); }

  canPlaySword(save: NecromanceSave) {
    const cue = this.cue;
    return !!cue && this.showMotion && !document.hidden && this.sword.canPlay(save, cue);
  }

  set(key: string, value: boolean) {
    if (key === 'motion') this.motion = value;
    if (key === 'haptics') this.haptics = value;
    if (key === 'sound') {
      this.sound = value;
      if (value && typeof AudioContext !== 'undefined') {
        try {
          this.context ??= new AudioContext();
          void this.context.resume().catch(() => {});
        } catch { /* Audio is optional when the browser rejects it. */ }
      }
    }
  }

  play(root: HTMLElement, save?: NecromanceSave, complete?: () => void) {
    const cue = this.cue;
    if (!cue) { complete?.(); return; }
    const tableau = root.querySelector('.nb-tableau');
    const unitFor = (id: string | null) => id ? tableau?.querySelector<HTMLElement>(`[data-art-actor="${CSS.escape(id)}"]`) ?? null : null;
    const actor = unitFor(cue.actorId), target = unitFor(cue.targetId);
    const contact = () => {
      if (tableau?.isConnected && this.showMotion && cue.kind === 'hit' && cue.damage !== undefined) {
        const prevented = this.preventedAt(cue);
        spawnPopup(target, cue, `−${cue.damage}` + (prevented ? ` / 防護 ${prevented}` : ''), prevented ? 'nb-pop-blocked' : undefined);
      }
      if (!tableau || tableau.isConnected) this.feedback(cue, save);
    };
    if (save && this.canPlaySword(save) && this.sword.play(cue, contact, complete)) return;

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
        target.classList.add('nb-hit-shake', 'nb-hit-flash');
        setTimeout(() => {
          target.classList.remove('nb-hit-shake', 'nb-hit-flash');
        }, 340);
      } else if (cue.kind === 'guard') {
        spawnPopup(target ?? actor, cue, '防護', 'nb-pop-guard');
      } else if (cue.kind === 'interrupt') {
        spawnPopup(target ?? actor, cue, '妨害', 'nb-pop-interrupt');
      } else if (cue.kind === 'status') {
        spawnPopup(target ?? actor, cue, cue.detail === 'ENEMY_GUARD_EXPIRED' ? '防護解除' : cue.detail === 'STUN' ? '行動阻害' : '毒', 'nb-pop-status');
      } else if (cue.kind === 'form') {
        spawnPopup(actor, cue, cue.detail === 'ACTIVE' ? '魔神化' : '魔神化解除', 'nb-pop-form');
      }
    }
    contact();
    if (save && this.showMotion) {
      void this.sword.attach(root, save);
    }
    complete?.();
  }

  private feedback(cue: NecromanceCue, save?: NecromanceSave) {
    const context = this.context;
    if (this.sound && context?.state === 'running') {
      try {
        const isDemonActive = save?.combat?.control?.form?.state.kind === 'ACTIVE';
        const isHero = cue.actorId === 'protagonist' || (save && cue.actorId === save.identity.protagonistId);
        let frequency: readonly [number, number] | undefined;
        let waveform: OscillatorType = cue.kind === 'hit' ? 'triangle' : 'sine';
        let duration = 0.17;
        let ramp = 0.13;

        if (cue.abilityId === 'NRA_DEMON_STRIKE' || (isHero && isDemonActive && cue.kind === 'hit')) {
          frequency = [98, 49];
          waveform = 'sawtooth';
          duration = 0.14;
          ramp = 0.11;
        } else if (cue.abilityId === 'NRA_DEMON_AWAKEN') {
          frequency = [196, 392];
          waveform = 'sawtooth';
          duration = 0.14;
          ramp = 0.11;
        } else if (cue.abilityId === 'NRA_HERO_BREAK' || cue.abilityId === 'NRA_RESONANCE') {
          frequency = [123, 62];
          waveform = 'triangle';
          duration = 0.12;
          ramp = 0.10;
        } else if (cue.abilityId === 'NRA_WEAPON_APPLICATION') {
          frequency = [185, 110];
          waveform = 'triangle';
          duration = 0.10;
          ramp = 0.08;
        } else {
          frequency = tones[cue.kind as keyof typeof tones];
          waveform = cue.kind === 'hit' ? 'triangle' : 'sine';
          duration = 0.17;
          ramp = 0.13;
        }

        if (frequency) {
          const start = context.currentTime;
          const oscillator = context.createOscillator(), gain = context.createGain();
          oscillator.type = waveform;
          oscillator.frequency.setValueAtTime(frequency[0], start);
          oscillator.frequency.exponentialRampToValueAtTime(frequency[1], start + ramp);
          gain.gain.setValueAtTime(.0001, start);
          gain.gain.exponentialRampToValueAtTime(.075, start + .018);
          gain.gain.exponentialRampToValueAtTime(.0001, start + duration - 0.01);
          oscillator.connect(gain).connect(context.destination);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          oscillator.start(start);
          oscillator.stop(start + duration);
        }
      } catch { /* Unsupported audio does not affect the committed action. */ }
    }

    const pattern = vibrations[cue.kind as keyof typeof vibrations];
    if (this.haptics && pattern && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([...pattern]); } catch { /* Device support varies. */ }
    }
  }
}
