import { necromanceBattleCues } from '@necromance/cardinal-engine';
import type { NecromanceCue } from '@necromance/cardinal-engine';
import type { CommandResult, NecromanceSave } from '@necromance/core-runtime';
import { HeroSwordPlayback } from './HeroSwordPlayback.js';

export function committedBattleCues(before: NecromanceSave, after: NecromanceSave, result: CommandResult) {
  if (result.revision !== after.revision || result.revision <= before.revision) return [];
  const confirmed = new Set(result.eventIds);
  return necromanceBattleCues(after.events.outbox.filter(event =>
    event.seq >= before.events.nextSeq && event.causeCommandId === result.commandId && confirmed.has(event.eventId)), after.identity.protagonistId);
}

const enemySkills: Record<string, string> = { ENEMY_ATTACK: '敵の攻撃', HEAVY: '強撃', HEX: '呪詛' };
const cueLabels = { guard: '防護を展開', support: '支援を付与', bind: '拘束が有効', interrupt: '妨害が有効', status: '状態が作用',
  tell: '構え', form: '魔神化', contribution: '準備の印が成立', ineffective: '効果なし', skip: '行動不能', hit: '被害' };
export function describeBattleCue(cue: NecromanceCue, actor: (id: string) => string, ability: (id: string) => string) {
  const source = cue.actorId ? actor(cue.actorId) : '';
  const target = cue.targetId ? actor(cue.targetId) : '';
  if (cue.kind === 'hit') return `${source} → ${target}　被害 ${cue.damage}`;
  if (cue.kind === 'tell') return `${cue.detail === 'HEX' ? '呪詛' : '強撃'}の構え → ${target}`;
  if (cue.detail === 'COMMANDER_INTERVENTION') return '軍団長が割って入り、先代団長の攻撃を遅らせました。';
  if (cue.kind === 'form') return cue.detail === 'ACTIVE' ? '主人公が魔神化' : '主人公が魔神化を終了';
  if (cue.kind === 'contribution') return (cue.detail === 'HERO' ? '勇者' : '死霊術') + 'の準備の印が成立';
  if (cue.kind === 'status') return cue.detail === 'STUN' ? '行動阻害が作用' : '毒が作用';
  if (cue.kind === 'skip') return source + '　行動不能';
  const skill = cue.abilityId ? enemySkills[cue.abilityId] ?? ability(cue.abilityId) : source;
  return skill + '　' + cueLabels[cue.kind] + (target && target !== source ? ' → ' + target : '');
}

const tones = { hit: [120, 64], guard: [262, 196], support: [392, 523], bind: [294, 185], interrupt: [220, 155],
  tell: [105, 135], form: [196, 294], status: [155, 123], contribution: [330, 440] } as const;
const vibrations = { hit: [24], tell: [16, 30, 16], form: [32, 24, 20] } as const;
const motions = {
  brace: [{ transform: 'scale(1)' }, { transform: 'scale(.92)' }, { transform: 'scale(1)' }],
  rise: [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }],
};

export class BattlePlayback {
  cues: NecromanceCue[] = [];
  motion = true;
  sound = false;
  haptics = false;
  private context?: AudioContext;
  private readonly sword = new HeroSwordPlayback();

  private get showMotion() {
    return this.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private get cue() {
    return this.cues.find(item => item.kind === 'form') ??
      this.cues.find(item => Object.hasOwn(tones, item.kind) && item.kind !== 'contribution') ??
      this.cues.find(item => item.kind === 'contribution');
  }

  attachSword(root: HTMLElement, save: NecromanceSave) {
    if (this.showMotion) this.sword.attach(root, save);
  }

  stopSword() { this.sword.stop(); }

  canPlaySword(save: NecromanceSave) {
    const cue = this.cue;
    return !!cue && this.showMotion && !document.hidden && this.sword.ready(save, cue);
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
    if (save && this.canPlaySword(save) && this.sword.play(cue, () => this.feedback(cue), complete)) return;

    if (this.showMotion) {
      const unitFor = (id: string | null) => id ? root.querySelector<HTMLElement>(`[data-art-actor="${CSS.escape(id)}"]`) : null;
      const actor = unitFor(cue.actorId), target = unitFor(cue.targetId);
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
    }
    this.feedback(cue);
    complete?.();
  }

  private feedback(cue: NecromanceCue) {
    const frequency = tones[cue.kind as keyof typeof tones], context = this.context;
    if (this.sound && context?.state === 'running' && frequency) {
      try {
        const start = context.currentTime;
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = cue.kind === 'hit' ? 'triangle' : 'sine';
        oscillator.frequency.setValueAtTime(frequency[0], start);
        oscillator.frequency.exponentialRampToValueAtTime(frequency[1], start + .13);
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(.075, start + .018);
        gain.gain.exponentialRampToValueAtTime(.0001, start + .16);
        oscillator.connect(gain).connect(context.destination);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(start);
        oscillator.stop(start + .17);
      } catch { /* Unsupported audio does not affect the committed action. */ }
    }

    const pattern = vibrations[cue.kind as keyof typeof vibrations];
    if (this.haptics && pattern && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([...pattern]); } catch { /* Device support varies. */ }
    }
  }
}
