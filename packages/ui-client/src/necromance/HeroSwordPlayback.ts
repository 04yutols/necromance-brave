import type { CardinalCharacterPresentation, NecromanceCue } from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';
import { loadCombatMaterials } from '../renderer/CombatMaterials.js';

type Geometry = ReturnType<CardinalCharacterPresentation['renderActorPose']>['geometry'];
type Pose = { time: number; image: HTMLCanvasElement; geometry: Geometry };
type Motion = { key: string; poses: Pose[]; impact: Pose; nativeDuration: number };
const frameWidth = 256, frameHeight = 224;
export const HERO_SWORD_DURATION_MS = 300;
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Adapts the existing pixel actor and sword rig to the committed CTB tableau. */
export class HeroSwordPlayback {
  private motion?: Motion;
  private requested?: string;
  private canvas?: HTMLCanvasElement;
  private hero?: HTMLElement;
  private tableau?: HTMLElement;
  private raf?: number;
  private finish?: () => void;

  supported(save: NecromanceSave, cue?: NecromanceCue) {
    return save.combat?.control?.form?.state.kind !== 'ACTIVE' &&
      (!cue || cue.kind === 'hit' && cue.abilityId === 'NRA_HERO_ATTACK' && cue.actorId === save.identity.protagonistId && !!cue.targetId);
  }

  ready(save: NecromanceSave, cue: NecromanceCue) {
    return this.supported(save, cue) && this.motion?.key === save.inventory.weapon.id;
  }

  attach(root: HTMLElement, save: NecromanceSave) {
    const tableau = root.querySelector<HTMLElement>('.nb-tableau');
    const hero = tableau?.querySelector<HTMLElement>('[data-shape="hero"]');
    if (!tableau || !hero || !this.supported(save)) return;
    const key = save.inventory.weapon.id;
    const mount = () => {
      if (!tableau.isConnected || this.motion?.key !== key || tableau.querySelector('.nb-hero-sword')) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'nb-hero-sword';
      canvas.setAttribute('aria-hidden', 'true');
      this.canvas = canvas;
      this.hero = hero;
      this.tableau = tableau;
      tableau.append(canvas);
      this.draw(this.motion.poses[0], null, 0);
      tableau.dataset.heroSwordReady = 'true';
    };
    if (this.motion?.key === key) { mount(); return; }
    this.requested = key;
    void this.prepare(save).then(mount).catch(() => {});
  }

  private pending?: { key: string; work: Promise<void> };
  private prepare(save: NecromanceSave) {
    const { id: key, depth } = save.inventory.weapon;
    if (this.pending?.key === key) return this.pending.work;
    const work = loadCombatMaterials().then(({ director }) => {
      if (this.requested !== key) return;
      // The accepted sweep supplies the pose and impact clock. Only its actor layer is used.
      const recipe = director.recipe({ seed: save.identity.seed, actor: 'PLAYER', weapon: 'SWORD_1H', subjectId: save.identity.protagonistId,
        itemId: key, floor: depth, enemy: 'WOLF', enemyId: 'sword-motion-reference' }, 'FIRE_SWEEP');
      const times = [...new Set([...Array.from({ length: 12 }, (_, index) => Math.round(index * recipe.duration / 11)),
        recipe.impactAt, recipe.impactAt + recipe.stop])].sort((a, b) => a - b);
      const poses = times.map(time => {
        const { actor, geometry } = director.renderActorPose(recipe, time);
        const image = document.createElement('canvas');
        image.width = frameWidth;
        image.height = frameHeight;
        const ctx = image.getContext('2d')!;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(actor), frameWidth, frameHeight), 0, 0);
        // The soul-binding mark travels with the original actor's torso.
        ctx.fillStyle = '#a4dfd1';
        const x = Math.round((geometry.head[0] + geometry.hips[0]) / 2), y = Math.round(geometry.head[1] * .4 + geometry.hips[1] * .6);
        ctx.fillRect(x, y, 3, 3);
        return { time, image, geometry };
      });
      this.motion = { key, poses, impact: poses.find(pose => pose.time === recipe.impactAt)!, nativeDuration: recipe.duration };
    }).finally(() => { if (this.pending?.key === key) this.pending = undefined; });
    this.pending = { key, work };
    return work;
  }

  private draw(pose: Pose, target: HTMLElement | null, progress: number) {
    const canvas = this.canvas!, hero = this.hero!, tableau = this.tableau!, motion = this.motion!;
    const area = tableau.getBoundingClientRect(), resting = hero.querySelector('svg')!.getBoundingClientRect();
    const idle = motion.poses[0].geometry;
    const targetArt = target?.querySelector('svg')?.getBoundingClientRect();
    const width = tableau.clientWidth, height = tableau.clientHeight;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const scale = resting.height / 110;
    const origin = resting.left + resting.width / 2 - area.left - idle.hips[0] * scale;
    const contact = targetArt ? targetArt.left + targetArt.width * .38 - area.left - motion.impact.geometry.tip[0] * scale : origin;
    const ground = resting.bottom - area.top - 4;
    const impact = motion.impact.time / motion.nativeDuration;
    const approach = progress <= impact ? smooth(progress / impact) : smooth(1 - (progress - impact) / (1 - impact));
    const x = origin + (contact - origin) * approach;
    const y = ground - Math.max(idle.rearFoot[1], idle.frontFoot[1]) * scale;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pose.image, Math.round(x), Math.round(y), frameWidth * scale, frameHeight * scale);
    if (target && pose.time === motion.impact.time) {
      const tipX = Math.round(x + pose.geometry.tip[0] * scale), tipY = Math.round(y + pose.geometry.tip[1] * scale);
      ctx.fillStyle = '#e4b48a';
      ctx.fillRect(tipX - 3, tipY, 7, 1);
      ctx.fillRect(tipX, tipY - 3, 1, 7);
    }
  }

  play(cue: NecromanceCue, contact: () => void, complete?: () => void) {
    const tableau = this.tableau, motion = this.motion;
    if (!tableau?.isConnected || !motion || !this.canvas?.isConnected || !cue.targetId) return false;
    const target = tableau.querySelector<HTMLElement>(`[data-art-actor="${CSS.escape(cue.targetId)}"]`);
    if (!target) return false;
    this.stop();
    this.finish = complete;
    const start = performance.now();
    let hit = false;
    tableau.dataset.swordEvent = cue.eventId;
    tableau.dataset.swordFrame = 'windup';
    const frame = (now: number) => {
      if (!tableau.isConnected || document.hidden) { this.stop(); return; }
      const progress = Math.max(0, Math.min(1, (now - start) / HERO_SWORD_DURATION_MS));
      const time = progress * motion.nativeDuration;
      const impactNow = !hit && time >= motion.impact.time;
      if (impactNow) {
        hit = true;
        tableau.dataset.swordFrame = 'impact';
        target.querySelector('svg')?.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(5px)' },
          { transform: 'translateX(0)' }], { duration: 145, easing: 'ease-out' });
        contact();
      }
      const nextPose = motion.poses.findIndex(candidate => candidate.time > time);
      const pose = impactNow ? motion.impact : motion.poses[nextPose < 0 ? motion.poses.length - 1 : nextPose - 1];
      this.draw(pose, target, impactNow ? motion.impact.time / motion.nativeDuration : progress);
      if (progress < 1) this.raf = requestAnimationFrame(frame);
      else this.stop();
    };
    this.raf = requestAnimationFrame(frame);
    return true;
  }

  stop() {
    const playing = this.raf !== undefined;
    if (playing) cancelAnimationFrame(this.raf!);
    this.raf = undefined;
    if (playing && this.tableau?.isConnected && this.motion && this.canvas) {
      delete this.tableau.dataset.swordEvent;
      delete this.tableau.dataset.swordFrame;
      this.draw(this.motion.poses[0], null, 0);
    }
    const complete = this.finish;
    this.finish = undefined;
    complete?.();
  }
}
