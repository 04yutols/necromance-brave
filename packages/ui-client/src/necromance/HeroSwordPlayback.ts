import { accent, stroke, swordPhase } from './MotionAccent.js';
import type {
  CardinalCharacterPresentation,
  NecromanceCue,
  BossAsset,
  EnemyPartAsset,
  SignatureSkill,
  WeaponCategory,
  VisualEquipment,
} from '@necromance/cardinal-engine';
import {
  renderEnemyFrame,
  renderBossFrame,
  isEnemyPartAsset,
  isBossAsset,
} from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';
import { loadHeroSwordMaterials } from '../renderer/CombatMaterials.js';
import {
  resolveAdoptedArtForBattleActor,
  resolveAdoptedArtForProtagonist,
  type AdoptedEnemyArtAsset,
} from './EnemyArtCatalog.js';

type Geometry = ReturnType<CardinalCharacterPresentation['renderActorPose']>['geometry'];
type Pose = { time: number; image: HTMLCanvasElement; geometry: Geometry };
type Motion = {
  key: string;
  poses: Pose[];
  impact: Pose;
  idleBounds: { left: number; right: number; top: number; bottom: number };
  nativeDuration: number;
  skill: SignatureSkill;
  isDemon: boolean;
};

const frameWidth = 256, frameHeight = 224;
export const HERO_SWORD_DURATION_MS = 300;
function visibleBounds(image: HTMLCanvasElement) {
  const { width, height } = image;
  const pixels = image.getContext('2d')!.getImageData(0, 0, width, height).data;
  const bounds = { left: width, right: 0, top: height, bottom: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] === 0) continue;
      bounds.left = Math.min(bounds.left, x);
      bounds.right = Math.max(bounds.right, x + 1);
      bounds.top = Math.min(bounds.top, y);
      bounds.bottom = Math.max(bounds.bottom, y + 1);
    }
  }
  return bounds;
}

const smooth = (value: number) => value * value * (3 - 2 * value);

const TONE_MAP: Record<string, number> = {
  BONE: 1,
  RUST: 2,
  ASH: 0,
  EMBER: 1,
  STEEL: 0,
  IRON: 1,
  MOSS: 2,
};
const resolveTone = (t?: string | number): number =>
  typeof t === 'number' ? t : (t ? TONE_MAP[t] ?? 0 : 0);

export function mapProtagonistSkill(abilityId?: string): 'FIRE_SWEEP' | 'THUNDER_THRUST' | 'HEAVY_CLEAVE' {
  if (abilityId === 'FIRE_SWEEP' || abilityId === 'THUNDER_THRUST' || abilityId === 'HEAVY_CLEAVE') {
    return abilityId;
  }
  if (
    abilityId === 'NRA_HERO_BREAK' ||
    abilityId === 'NRA_RESONANCE' ||
    abilityId === 'NRA_DEMON_STRIKE' ||
    abilityId === 'NRA_DEMON_JOB_RIFT_GREATSWORD' ||
    abilityId === 'NRA_DEMON_JOB_SOUL_BOLT' ||
    abilityId === 'NRA_DEMON_JOB_NETHER_FLAME' ||
    abilityId === 'NRA_DEMON_JOB_RIFT_CLEAVE' ||
    abilityId === 'NRA_DEMON_JOB_PHANTOM_FORMATION' ||
    abilityId === 'NRA_DEMON_JOB_COMMAND_LANCE' ||
    abilityId === 'NRA_DEMON_JOB_OATH_TWIN_STRIKE' ||
    abilityId === 'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE' ||
    abilityId === 'NRA_DEMON_JOB_NETHER_GRAND_FORMATION' ||
    abilityId === 'NRA_DEMON_JOB_SOUL_ARMY_LANCE' ||
    abilityId === 'NRA_DEMON_JOB_OATH_CHAIN_STRIKE'
  ) {
    return 'HEAVY_CLEAVE';
  }
  if (abilityId === 'NRA_WEAPON_APPLICATION' || abilityId === 'NRA_DEMON_JOB_DEMON_BLADE') {
    return 'THUNDER_THRUST';
  }
  return 'FIRE_SWEEP';
}

export function resolveEquipment(save: NecromanceSave): { weapon: WeaponCategory; subEquipment: VisualEquipment } {
  const eq = save.inventory.equipment;
  if (!eq) {
    return { weapon: 'SWORD_1H', subEquipment: 'EMPTY' };
  }
  let weapon: WeaponCategory = 'SWORD_1H';
  const weaponId = eq.equipped?.WEAPON;
  if (weaponId) {
    const item = eq.items.find(i => i.id === weaponId);
    const arch = item?.archetype as string | undefined;
    if (arch === 'ASSASSIN') weapon = 'DAGGER';
    else if (arch === 'GALE') weapon = 'RAPIER';
    else if (arch === 'EXECUTIONER') weapon = 'KATANA';
    else if (arch === 'WARDEN' || arch === 'WARLORD') weapon = 'SWORD_1H';
  }
  const armId = eq.equipped?.ARM;
  const subEquipment: VisualEquipment = armId && eq.items.some(i => i.id === armId) ? 'SHIELD' : 'EMPTY';
  return { weapon, subEquipment };
}

/** Shared visual identity for the actual equipped main/offhand items; no gameplay calculation. */
export function heroAppearance(save: NecromanceSave) {
  const {weapon,subEquipment}=resolveEquipment(save),eq=save.inventory.equipment;
  const main=eq?.items.find(i=>i.id===eq.equipped.WEAPON),sub=eq?.items.find(i=>i.id===eq.equipped.ARM);
  return {seed:save.identity.seed,subjectId:save.identity.protagonistId,weapon,subEquipment,
    itemId:save.inventory.weapon.id,floor:save.inventory.weapon.depth,rarity:main?.rarity??'COMMON',
    subItemId:sub?.id,subFloor:sub?.depth??save.inventory.weapon.depth,subRarity:sub?.rarity};
}
const motionKey=(save:NecromanceSave,skill:SignatureSkill,isDemon:boolean)=>JSON.stringify([heroAppearance(save),skill,isDemon]);

function tintDemonActor(actorPixels: Uint8ClampedArray) {
  for (let i = 0; i < actorPixels.length; i += 4) {
    const a = actorPixels[i + 3];
    if (!a) continue;
    const r = actorPixels[i], g = actorPixels[i + 1], b = actorPixels[i + 2];
    const lum = (r * 299 + g * 587 + b * 114) / 1000;
    if (lum > 140) {
      actorPixels[i] = Math.round(r * 0.3 + 217 * 0.7);
      actorPixels[i + 1] = Math.round(g * 0.2 + 72 * 0.8);
      actorPixels[i + 2] = Math.round(b * 0.2 + 59 * 0.8);
    } else if (lum > 70) {
      actorPixels[i] = Math.round(r * 0.3 + 111 * 0.7);
      actorPixels[i + 1] = Math.round(g * 0.2 + 29 * 0.8);
      actorPixels[i + 2] = Math.round(b * 0.2 + 40 * 0.8);
    } else {
      actorPixels[i] = Math.round(r * 0.4 + 35 * 0.6);
      actorPixels[i + 1] = Math.round(g * 0.4 + 17 * 0.6);
      actorPixels[i + 2] = Math.round(b * 0.4 + 28 * 0.6);
    }
  }
}

/** Adapts the existing pixel actor and sword rig to the committed CTB tableau. */
export class HeroSwordPlayback {
  private motion?: Motion;
  private requested?: string;
  private canvas?: HTMLCanvasElement;
  private hero?: HTMLElement;
  private tableau?: HTMLElement;
  private currentSave?: NecromanceSave;
  private raf?: number;
  private finish?: () => void;
  private resize?: ResizeObserver;
  private materials?: Awaited<ReturnType<typeof loadHeroSwordMaterials>>;
  private readonly unitFrameCache = new Map<string, { canvas: HTMLCanvasElement; bounds: { left: number; top: number; right: number; bottom: number } }>();
  private readonly adoptedArtCache = new Map<string, HTMLCanvasElement>();
  private readonly adoptedArtPending = new Map<string, Promise<HTMLCanvasElement | undefined>>();
  private readonly demonAdoptedArtCache = new Map<string, HTMLCanvasElement>();
  private readonly motionCache = new Map<string, Motion>();
  private flashTarget?: HTMLElement;
  private flashTimer?: ReturnType<typeof setTimeout>;
  private flashMask?: HTMLCanvasElement;

  private tremor?: Animation;
  private reaction?: number;
  private offsets = new Map<HTMLElement, number>();
  private age = Infinity;

  private shake(force: number) {
    this.tremor?.cancel();
    this.tremor = this.canvas?.animate?.(
      [1, -.66, .36, -.16, 0].map(k => ({
        transform: `translate(${Math.round(k * force)}px,${Math.round(-k * force * .45)}px)`,
      })), { duration: 124, easing: 'ease-out' });
  }

  // Non-sword cues already commit sound and numbers immediately. Keep that
  // boundary and show the follow-through in the existing presentation window.
  react(actor: HTMLElement, target: HTMLElement, direction: number) {
    const table = this.tableau;
    if (!table?.contains(actor) || !table.contains(target) || document.hidden || this.raf !== undefined) return;
    if (this.reaction !== undefined) cancelAnimationFrame(this.reaction);
    this.offsets.clear();
    this.shake(direction * 5);
    const start = performance.now();
    const frame = (now: number) => {
      this.reaction = undefined;
      this.offsets.clear();
      if (!table.isConnected || table !== this.tableau || this.raf !== undefined) return;
      const p = document.hidden ? 1 : Math.min(1, Math.max(0, now - start) / 198);
      if (p < 1) {
        this.offsets.set(actor, direction * (actor.dataset.artRole === 'UNDEAD' ? 12 : 8) * (1 - p) ** 2);
        this.offsets.set(target, direction * 5 * Math.sin(Math.PI * Math.sqrt(p)));
        this.reaction = requestAnimationFrame(frame);
      }
      if (this.motion && this.canvas) this.draw(this.motion.poses[0], null, 0, false);
    };
    frame(start);
  }

  flash(target: HTMLElement) {
    const duration = 72;
    target.querySelector('svg')?.animate?.([
      { filter: 'brightness(0) invert(1)' },
      { filter: 'none' },
    ], { duration, easing: 'steps(1, end)' });
    if (!this.tableau?.contains(target)) return;
    clearTimeout(this.flashTimer);
    this.flashTarget = target;
    const refreshIdle = () => {
      if (this.tableau?.isConnected && this.motion && this.canvas && this.raf === undefined) {
        this.draw(this.motion.poses[0], null, 0, false);
      }
    };
    refreshIdle();
    this.flashTimer = setTimeout(() => {
      this.flashTarget = undefined;
      refreshIdle();
    }, duration);
  }

  private whiteFlashImage(image: HTMLCanvasElement) {
    const mask = this.flashMask ??= document.createElement('canvas');
    mask.width = image.width;
    mask.height = image.height;
    const ctx = mask.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, mask.width, mask.height);
    return mask;
  }

  private demonTintImage(key: string, image: HTMLCanvasElement): HTMLCanvasElement {
    const cached = this.demonAdoptedArtCache.get(key);
    if (cached && cached.width === image.width && cached.height === image.height) return cached;
    const tinted = document.createElement('canvas');
    tinted.width = image.width;
    tinted.height = image.height;
    const ctx = tinted.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(186, 36, 48, 0.36)';
    ctx.fillRect(0, 0, tinted.width, tinted.height);
    ctx.globalCompositeOperation = 'source-over';
    this.demonAdoptedArtCache.set(key, tinted);
    return tinted;
  }

  canPlay(save: NecromanceSave, cue?: NecromanceCue): boolean {
    if (!cue) return false;
    const isProtagonist = cue.actorId === 'protagonist' || cue.actorId === save.identity.protagonistId;
    return cue.kind === 'hit' && isProtagonist && Boolean(cue.targetId);
  }

  supported(save: NecromanceSave, cue?: NecromanceCue): boolean {
    return this.canPlay(save, cue);
  }

  ready(save: NecromanceSave, cue: NecromanceCue): boolean {
    return this.canPlay(save, cue);
  }

  attach(root: HTMLElement, save: NecromanceSave) {
    this.currentSave = save;
    const tableau = root.querySelector<HTMLElement>('.nb-tableau');
    const hero = tableau?.querySelector<HTMLElement>('[data-art-role="PROTAGONIST"]') ??
      tableau?.querySelector<HTMLElement>('[data-shape="hero"], [data-shape="demon"]');
    if (!tableau || !hero) return;

    this.preloadBattleAdoptedArt(save);

    const isDemon = save.combat?.control?.form?.state.kind === 'ACTIVE' ||
      hero.dataset.shape === 'demon';
    if (isDemon) {
      tableau.dataset.demonForm = 'active';
    } else {
      delete tableau.dataset.demonForm;
    }

    const key = motionKey(save,'FIRE_SWEEP',isDemon);

    let canvas = tableau.querySelector<HTMLCanvasElement>('.nb-hero-sword');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'nb-hero-sword';
      canvas.setAttribute('aria-hidden', 'true');
      tableau.append(canvas);
    }
    this.canvas = canvas;
    this.hero = hero;
    this.tableau = tableau;

    const mount = () => {
      if (!tableau.isConnected) return;
      this.canvas = canvas;
      this.hero = hero;
      this.tableau = tableau;
      tableau.dataset.heroSwordReady = 'true';
      tableau.dataset.heroSkill = 'IDLE';
      this.resize?.disconnect();
      this.resize = new ResizeObserver(() => {
        if (this.tableau === tableau && tableau.isConnected && this.motion && this.raf === undefined) {
          this.draw(this.motion.poses[0], null, 0, false);
        }
      });
      this.resize.observe(tableau);
      const m = this.motionCache.get(key) ?? this.motion;
      if (m) {
        this.motion = m;
        this.draw(m.poses[0], null, 0, false);
      }
    };

    // The dedicated form sprite replaces the pose bitmap. Reuse the exact
    // equipment/skill geometry, otherwise building a second director and
    // rasterizing every attack pose can block the entire awakening on mobile.
    if (isDemon && !this.motionCache.has(key)) {
      const normal = this.motionCache.get(motionKey(save, 'FIRE_SWEEP', false));
      const actor = save.combat?.participants.find(unit => unit.role === 'PROTAGONIST');
      const art = actor && resolveAdoptedArtForBattleActor(save, actor);
      if (normal && art?.key.startsWith('job-') && art.key.endsWith('-form')) {
        this.requested = key;
        this.motion = undefined;
        void this.loadAdoptedArtCanvas(art).then(image => {
          if (!image || this.tableau !== tableau || !tableau.isConnected || this.requested !== key) return;
          this.motionCache.set(key, { ...normal, key, isDemon: true });
          if (this.raf === undefined) mount();
        });
        return;
      }
    }

    if (this.motionCache.has(key)) {
      this.motion = this.motionCache.get(key);
      mount();
      return;
    }
    this.requested = key;
    void this.prepare(save, 'NRA_HERO_ATTACK', isDemon).then(m => {
      if (m && this.requested === key) {
        this.motion = m;
        mount();
      }
    }).catch(() => {});
  }

  private preloadBattleAdoptedArt(save: NecromanceSave) {
    const participants = save.combat?.participants ?? [];
    for (const actor of participants) {
      const adopted = resolveAdoptedArtForBattleActor(save, actor);
      if (adopted) void this.loadAdoptedArtCanvas(adopted);
    }
  }

  private loadAdoptedArtCanvas(asset: AdoptedEnemyArtAsset): Promise<HTMLCanvasElement | undefined> {
    const cached = this.adoptedArtCache.get(asset.key);
    if (cached) return Promise.resolve(cached);
    const pending = this.adoptedArtPending.get(asset.key);
    if (pending) return pending;
    const work = new Promise<HTMLCanvasElement | undefined>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const w = img.naturalWidth || asset.width;
        const h = img.naturalHeight || asset.height;
        if (w <= 0 || h <= 0) {
          resolve(undefined);
          return;
        }
        const offscreen = document.createElement('canvas');
        offscreen.width = w;
        offscreen.height = h;
        const octx = offscreen.getContext('2d');
        if (!octx) {
          resolve(undefined);
          return;
        }
        octx.drawImage(img, 0, 0, w, h);
        if (asset.key.startsWith('job-')) {
          const imgData = octx.getImageData(0, 0, w, h);
          const data = imgData.data;
          const visited = new Uint8Array(w * h);
          const queue = new Int32Array(w * h);
          let head = 0, tail = 0;
          const isBlack = (idx: number) => data[idx] <= 18 && data[idx + 1] <= 18 && data[idx + 2] <= 18;
          const enqueue = (x: number, y: number) => {
            const p = y * w + x;
            if (visited[p]) return;
            if (!isBlack(p * 4)) return;
            visited[p] = 1;
            queue[tail++] = p;
          };
          for (let x = 0; x < w; x++) { enqueue(x, 0); enqueue(x, h - 1); }
          for (let y = 0; y < h; y++) { enqueue(0, y); enqueue(w - 1, y); }
          while (head < tail) {
            const p = queue[head++];
            data[p * 4 + 3] = 0;
            const x = p % w, y = (p - x) / w;
            if (x > 0) enqueue(x - 1, y);
            if (x + 1 < w) enqueue(x + 1, y);
            if (y > 0) enqueue(x, y - 1);
            if (y + 1 < h) enqueue(x, y + 1);
          }
          octx.putImageData(imgData, 0, 0);
        }
        this.adoptedArtCache.set(asset.key, offscreen);
        resolve(offscreen);
        if (this.tableau?.isConnected && this.motion && this.canvas && this.raf === undefined) {
          this.draw(this.motion.poses[0], null, 0, false);
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = asset.url;
    }).finally(() => {
      this.adoptedArtPending.delete(asset.key);
    });
    this.adoptedArtPending.set(asset.key, work);
    return work;
  }

  private pendingPrepares = new Map<string, Promise<Motion | undefined>>();

  private async prepare(save: NecromanceSave, abilityId: string, isDemon: boolean): Promise<Motion | undefined> {
    const skill = mapProtagonistSkill(abilityId);
    const key = motionKey(save,skill,isDemon);

    if (this.motionCache.has(key)) {
      return this.motionCache.get(key);
    }
    if (this.pendingPrepares.has(key)) {
      return this.pendingPrepares.get(key);
    }

    const work = (async () => {
      const [materials] = await Promise.all([
        loadHeroSwordMaterials(),
        this.loadAdoptedArtCanvas(resolveAdoptedArtForProtagonist()),
      ]);
      this.materials = materials;
      const director = materials.createDirector();
      const recipe = director.recipe({
        ...heroAppearance(save),
        actor: 'PLAYER',
        enemy: 'WOLF',
        enemyId: 'sword-motion-reference',
      }, skill);

      const times = [...new Set([
        ...Array.from({ length: 12 }, (_, index) => Math.round(index * recipe.duration / 11)),
        recipe.impactAt,
        recipe.impactAt + recipe.stop,
      ])].sort((a, b) => a - b);

      const poses = times.map(time => {
        const { actor, geometry } = director.renderActorPose(recipe, time);
        const image = document.createElement('canvas');
        image.width = frameWidth;
        image.height = frameHeight;
        const ctx = image.getContext('2d')!;

        const actorCopy = new Uint8ClampedArray(actor);
        if (isDemon) {
          tintDemonActor(actorCopy);
        }
        ctx.putImageData(new ImageData(actorCopy, frameWidth, frameHeight), 0, 0);

        if (isDemon) {
          const hx = Math.round(geometry.head[0]), hy = Math.round(geometry.head[1]);
          ctx.fillStyle = '#6f1d28';
          ctx.fillRect(hx - 4, hy - 6, 2, 4);
          ctx.fillRect(hx + 3, hy - 6, 2, 4);
          ctx.fillStyle = '#d9483b';
          ctx.fillRect(hx - 5, hy - 9, 2, 4);
          ctx.fillRect(hx + 4, hy - 9, 2, 4);

          const cx = Math.round((geometry.head[0] + geometry.hips[0]) / 2);
          const cy = Math.round(geometry.head[1] * 0.4 + geometry.hips[1] * 0.6);
          ctx.fillStyle = '#6f1d28';
          ctx.fillRect(cx - 2, cy - 2, 6, 6);
          ctx.fillStyle = '#d9483b';
          ctx.fillRect(cx - 1, cy - 1, 4, 4);
          ctx.fillStyle = '#ff7b6b';
          ctx.fillRect(cx, cy, 2, 2);
        } else {
          ctx.fillStyle = '#a4dfd1';
          const cx = Math.round((geometry.head[0] + geometry.hips[0]) / 2);
          const cy = Math.round(geometry.head[1] * 0.4 + geometry.hips[1] * 0.6);
          ctx.fillRect(cx, cy, 3, 3);
        }
        return { time, image, geometry };
      });

      const impactPose = poses.find(pose => pose.time === recipe.impactAt) ?? poses[Math.floor(poses.length / 2)];
      const motion: Motion = {
        key,
        poses,
        impact: impactPose,
        idleBounds: visibleBounds(poses[0].image),
        nativeDuration: recipe.duration,
        skill,
        isDemon,
      };
      this.motionCache.set(key, motion);
      return motion;
    })().finally(() => {
      this.pendingPrepares.delete(key);
    });

    this.pendingPrepares.set(key, work);
    return work;
  }

  private renderOtherUnits(
    ctx: CanvasRenderingContext2D,
    tableau: HTMLElement,
    save: NecromanceSave,
    area: DOMRect,
    targetUnit: HTMLElement | null,
    contacted: boolean,
  ) {
    const units = tableau.querySelectorAll<HTMLElement>('.nb-unit[data-art-actor]');
    const materialsSync = this.materials;

    for (const unit of Array.from(units)) {
      const actorId = unit.dataset.artActor;
      const role = unit.dataset.artRole;
      const shape = unit.dataset.shape;
      if (!actorId || role === 'PROTAGONIST' || shape === 'hero' || shape === 'demon' || role === 'RESCUE' || shape === 'living') {
        continue;
      }

      const actor = save.combat?.participants.find(candidate => candidate.id === actorId);
      const adopted = actor ? resolveAdoptedArtForBattleActor(save, actor) : undefined;
      if (adopted) {
        const adoptedCanvas = this.adoptedArtCache.get(adopted.key);
        if (!adoptedCanvas) {
          void this.loadAdoptedArtCanvas(adopted);
          continue;
        }
        const sil = unit.querySelector('.nb-silhouette') as HTMLElement | null;
        if (!sil) continue;
        const uRect = sil.getBoundingClientRect();
        const destX = uRect.left - area.left + (this.offsets.get(unit) ?? 0);
        const destY = uRect.top - area.top;
        const destW = uRect.width;
        const destH = uRect.height;
        const sw = adoptedCanvas.width;
        const sh = adoptedCanvas.height;
        if (sw <= 0 || sh <= 0 || destW <= 0 || destH <= 0) continue;

        const fitScale = Math.min(destW / sw, destH / sh);
        const renderW = sw * fitScale;
        const renderH = sh * fitScale;
        const isTargetHit = unit === targetUnit && contacted;
        const knockX = isTargetHit ? (role === 'UNDEAD' ? -3 : 3) * Math.max(0, 1 - this.age / 125) : 0;
        const renderX = destX + (destW - renderW) / 2 + knockX;
        const renderY = destY + (destH - renderH);
        const sprite = unit === this.flashTarget ? this.whiteFlashImage(adoptedCanvas) : adoptedCanvas;

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (role === 'UNDEAD') {
          ctx.translate(Math.round(destX + destW / 2), 0);
          ctx.scale(-1, 1);
          ctx.translate(-Math.round(destX + destW / 2), 0);
        }
        ctx.drawImage(sprite, 0, 0, sw, sh, Math.round(renderX), Math.round(renderY), Math.round(renderW), Math.round(renderH));
        ctx.restore();
        unit.dataset.adoptedArt = adopted.key;
        unit.dataset.pixelRendered = 'true';
        continue;
      }

      let assetName = 'WOLF';
      let tone: string | number = 0;
      let isBoss = false;
      let bossAction: 'IDLE' | 'CHARGE' | 'ATTACK' | 'HURT' = 'IDLE';
      let bossMotion: 'CLEAVE' | 'STAMP' = 'CLEAVE';

      if (role === 'UNDEAD') {
        if (shape === 'wolf' || shape === 'quad') {
          assetName = 'WOLF';
          tone = 'BONE';
        } else if (shape === 'shell' || shape === 'carapace') {
          assetName = 'INSECT';
          tone = 'RUST';
        } else if (shape === 'wisp') {
          assetName = 'WRAITH';
          tone = 'ASH';
        } else if (shape === 'slime') {
          assetName = 'SLIME';
          tone = 'MOSS';
        } else if (shape === 'skeleton') {
          assetName = 'SKELETON';
          tone = 'BONE';
        } else if (shape === 'armor') {
          assetName = 'ARMOR';
          tone = 'STEEL';
        } else {
          assetName = 'WOLF';
          tone = 'BONE';
        }
      } else if (role === 'ENEMY') {
        const storyActor = save.combat?.storyActor;
        const enemyList = (save.combat as unknown as { enemies?: { instanceId: string; templateId?: string }[] })?.enemies;
        const templateId = enemyList?.find(e => e.instanceId === actorId)?.templateId;

        if (templateId === 'NRE_ABYSS_MONARCH' || storyActor?.origin.kind === 'PERSON' || shape === 'monarch') {
          assetName = 'DEMON_LARGE';
          tone = 'EMBER';
        } else if (templateId === 'NRE_FIRST_COMMANDER' || shape === 'commander') {
          assetName = 'KOBOLD_LORD_BLADE';
          isBoss = true;
          bossMotion = 'CLEAVE';
          tone = 'STEEL';
        } else if (templateId === 'NRE_TEMPLE_KNIGHT' || shape === 'cursed-knight') {
          assetName = 'KOBOLD_LORD_SHIELD';
          isBoss = true;
          bossMotion = 'STAMP';
          tone = 'IRON';
        } else if (templateId === 'NRE_BOUND_PREDECESSOR' || shape === 'bound-predecessor') {
          assetName = 'WRAITH_LARGE';
          tone = 'ASH';
        } else if (shape === 'sentinel' || shape === 'guardian') {
          assetName = 'WOLF';
          tone = 'ASH';
        } else if (shape === 'quad' || shape === 'wolf') {
          assetName = 'WOLF';
          tone = 'IRON';
        } else if (shape === 'carapace' || shape === 'shell') {
          assetName = 'INSECT';
          tone = 'MOSS';
        } else if (shape === 'wisp') {
          assetName = 'WRAITH';
          tone = 'ASH';
        } else if (shape === 'slime') {
          assetName = 'SLIME';
          tone = 'MOSS';
        } else if (shape === 'skeleton') {
          assetName = 'SKELETON';
          tone = 'BONE';
        } else if (shape === 'armor') {
          assetName = 'ARMOR';
          tone = 'IRON';
        } else {
          assetName = 'WOLF';
          tone = 'IRON';
        }
      }

      const isTargetHit = unit === targetUnit && contacted;
      let action: 'IDLE' | 'ATTACK' | 'HURT' = 'IDLE';
      let time = 200;

      if (isTargetHit) {
        action = 'HURT';
        time = 70;
        bossAction = 'HURT';
      } else if (unit.dataset.tell === 'true') {
        action = 'ATTACK';
        time = 160;
        bossAction = 'CHARGE';
      } else {
        action = 'IDLE';
        time = 200;
        bossAction = 'IDLE';
      }

      const frameKey = `${assetName}_${isBoss ? bossAction + '_' + bossMotion : action}_${tone}_${time}`;
      let cached = this.unitFrameCache.get(frameKey);

      if (!cached) {
        try {
          let pixels: Uint8ClampedArray;
          let boundsObj: { left: number; top: number; right: number; bottom: number };

          if (isBoss) {
            const bFrame = renderBossFrame(assetName as BossAsset, bossAction, time, resolveTone(tone), bossMotion, 0);
            pixels = bFrame.pixels;
            boundsObj = bFrame.bounds;
          } else if (isEnemyPartAsset(assetName)) {
            const eFrame = renderEnemyFrame(assetName as EnemyPartAsset, action, time, resolveTone(tone));
            pixels = eFrame.pixels;
            boundsObj = eFrame.bounds;
          } else if (materialsSync?.catalog.enemies[assetName]) {
            const e = materialsSync.catalog.enemies[assetName];
            const pName = action === 'HURT' ? 'HURT' : action === 'ATTACK' ? 'STRIKE' : 'IDLE';
            const pose = e.poses[pName] ?? e.poses.IDLE;
            const surf = new Uint8ClampedArray(256 * 224 * 4);
            for (let py = 0; py < pose.height; py++) {
              for (let px = 0; px < pose.width; px++) {
                const cIdx = pose.pixels[py * pose.width + px];
                const color = e.palette[cIdx];
                if (color && color[3]) {
                  const idx = ((pose.y + py) * 256 + (pose.x + px)) * 4;
                  surf[idx] = color[0];
                  surf[idx + 1] = color[1];
                  surf[idx + 2] = color[2];
                  surf[idx + 3] = color[3];
                }
              }
            }
            pixels = surf;
            boundsObj = { left: pose.x, top: pose.y, right: pose.x + pose.width - 1, bottom: pose.y + pose.height - 1 };
          } else {
            continue;
          }

          const offscreen = document.createElement('canvas');
          offscreen.width = 256;
          offscreen.height = 224;
          const octx = offscreen.getContext('2d')!;
          octx.putImageData(new ImageData(new Uint8ClampedArray(pixels), 256, 224), 0, 0);
          cached = { canvas: offscreen, bounds: boundsObj };
          this.unitFrameCache.set(frameKey, cached);
        } catch {
          continue;
        }
      }

      const sil = unit.querySelector('.nb-silhouette') as HTMLElement | null;
      if (!sil) continue;
      const uRect = sil.getBoundingClientRect();
      const destX = uRect.left - area.left + (this.offsets.get(unit) ?? 0);
      const destY = uRect.top - area.top;
      const destW = uRect.width;
      const destH = uRect.height;
      const sw = cached.bounds.right - cached.bounds.left + 1;
      const sh = cached.bounds.bottom - cached.bounds.top + 1;
      if (sw <= 0 || sh <= 0) continue;

      const fitScale = Math.min(destW / sw, destH / sh);
      const renderW = sw * fitScale;
      const renderH = sh * fitScale;
      const renderX = destX + (destW - renderW) / 2;
      const renderY = destY + (destH - renderH);
      const sprite = unit === this.flashTarget ? this.whiteFlashImage(cached.canvas) : cached.canvas;

      if (role === 'UNDEAD') {
        ctx.save();
        ctx.translate(Math.round(destX + destW / 2), 0);
        ctx.scale(-1, 1);
        ctx.translate(-Math.round(destX + destW / 2), 0);
        ctx.drawImage(
          sprite,
          cached.bounds.left,
          cached.bounds.top,
          sw,
          sh,
          Math.round(renderX),
          Math.round(renderY),
          Math.round(renderW),
          Math.round(renderH),
        );
        ctx.restore();
      } else {
        ctx.drawImage(
          sprite,
          cached.bounds.left,
          cached.bounds.top,
          sw,
          sh,
          Math.round(renderX),
          Math.round(renderY),
          Math.round(renderW),
          Math.round(renderH),
        );
      }
      unit.dataset.pixelRendered = 'true';
    }
  }

  private draw(pose: Pose, target: HTMLElement | null, progress: number, contacted: boolean) {
    const canvas = this.canvas!, hero = this.hero!, tableau = this.tableau!, motion = this.motion!;
    const area = tableau.getBoundingClientRect();
    const restingSvg = hero.querySelector('svg');
    if (!restingSvg) return;
    const resting = restingSvg.getBoundingClientRect();
    const idle = motion.poses[0].geometry;
    const targetArt = target?.querySelector('svg')?.getBoundingClientRect();
    const width = tableau.clientWidth, height = tableau.clientHeight;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    const live = tableau.closest('[data-live-battle]');
    const bounds = motion.idleBounds;
    const useBounds = live && bounds.right > bounds.left && bounds.bottom > bounds.top;
    const scale = useBounds
      ? Math.min(resting.width / (bounds.right - bounds.left), resting.height / (bounds.bottom - bounds.top))
      : resting.height / 110;
    const anchorX = useBounds ? (bounds.left + bounds.right) / 2 : idle.hips[0];
    const origin = resting.left + resting.width / 2 - area.left - anchorX * scale;
    const contact = targetArt ? targetArt.left + targetArt.width * 0.38 - area.left - motion.impact.geometry.tip[0] * scale : origin;
    const ground = resting.bottom - area.top - (useBounds ? 0 : 4);
    const anchorY = useBounds ? bounds.bottom : Math.max(idle.rearFoot[1], idle.frontFoot[1]);
    const impact = motion.impact.time / motion.nativeDuration;
    const advance = progress / impact;
    const approach = progress <= impact
      ? advance ** 2 - .075 * Math.sin(Math.PI * advance)
      : smooth(1 - (progress - impact) / (1 - impact));
    const x = (this.offsets.get(hero) ?? 0) + origin + (contact - origin) * approach;
    const y = ground - anchorY * scale;

    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;

    if (this.currentSave) {
      this.renderOtherUnits(ctx, tableau, this.currentSave, area, target, contacted);
    }

    const heroActor = this.currentSave?.combat?.participants.find(candidate => candidate.role === 'PROTAGONIST');
    const heroAdopted = this.currentSave && heroActor
      ? resolveAdoptedArtForBattleActor(this.currentSave, heroActor)
      : resolveAdoptedArtForProtagonist();
    const heroAdoptedCanvas = heroAdopted ? this.adoptedArtCache.get(heroAdopted.key) : undefined;
    if (heroAdopted && !heroAdoptedCanvas) {
      void this.loadAdoptedArtCanvas(heroAdopted);
    }

    let tipX = Math.round(x + pose.geometry.tip[0] * scale);
    let tipY = Math.round(y + pose.geometry.tip[1] * scale);

    if (heroAdopted && heroAdoptedCanvas) {
      const destX = resting.left - area.left;
      const destY = resting.top - area.top;
      const destW = resting.width;
      const destH = resting.height;
      const sw = heroAdoptedCanvas.width;
      const sh = heroAdoptedCanvas.height;
      if (sw > 0 && sh > 0 && destW > 0 && destH > 0) {
        const fitScale = Math.min(destW / sw, destH / sh);
        const renderW = sw * fitScale;
        const renderH = sh * fitScale;
        const originX = (this.offsets.get(hero) ?? 0) + destX + (destW - renderW) / 2;
        const originY = destY + (destH - renderH);
        let contactX = originX;
        let contactY = originY;
        if (targetArt) {
          const verticalArena = targetArt.bottom < resting.top + 8;
          if (verticalArena) {
            const targetCenterX = targetArt.left + targetArt.width * 0.42 - area.left;
            contactX = originX + (targetCenterX - (originX + renderW * 0.5)) * 0.45;
            contactY = Math.max(targetArt.bottom - area.top - renderH * 0.65, originY - renderH * 0.45);
          } else {
            contactX = targetArt.left + targetArt.width * 0.38 - area.left - renderW * 0.92;
            contactY = originY;
          }
        }
        const renderX = originX + (contactX - originX) * approach;
        const renderY = originY + (contactY - originY) * approach;
        const isDedicatedDemonPortrait = heroAdopted.key.startsWith('job-') && heroAdopted.key.endsWith('-form');
        const baseSprite = motion.isDemon && !isDedicatedDemonPortrait
          ? this.demonTintImage(heroAdopted.key, heroAdoptedCanvas)
          : heroAdoptedCanvas;
        const sprite = hero === this.flashTarget ? this.whiteFlashImage(heroAdoptedCanvas) : baseSprite;

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (motion.isDemon && hero !== this.flashTarget) {
          ctx.shadowColor = isDedicatedDemonPortrait ? 'rgba(176, 108, 245, 0.85)' : 'rgba(217, 72, 59, 0.72)';
          ctx.shadowBlur = isDedicatedDemonPortrait ? 12 : 8;
        }
        ctx.drawImage(sprite, 0, 0, sw, sh, Math.round(renderX), Math.round(renderY), Math.round(renderW), Math.round(renderH));
        ctx.restore();
        hero.dataset.adoptedArt = heroAdopted.key;
        hero.dataset.pixelRendered = 'true';
        tipX = Math.round(renderX + renderW * 0.94);
        tipY = Math.round(renderY + renderH * 0.5);
      }
    } else {
      const sprite = hero === this.flashTarget ? this.whiteFlashImage(pose.image) : pose.image;
      ctx.drawImage(sprite, Math.round(x), Math.round(y), frameWidth * scale, frameHeight * scale);
    }

    if (targetArt) {
      stroke(ctx, targetArt.left - area.left + targetArt.width * .40,
        targetArt.top - area.top + targetArt.height * .5, tableau.dataset.heroSkill ?? '', this.age);
    }
    if (target && pose.time === motion.impact.time) {
      if (motion.isDemon) {
        ctx.fillStyle = '#6f1d28';
        ctx.fillRect(tipX - 8, tipY - 2, 17, 5);
        ctx.fillRect(tipX - 2, tipY - 8, 5, 17);
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(tipX - 6, tipY - 1, 13, 3);
        ctx.fillRect(tipX - 1, tipY - 6, 3, 13);
        ctx.fillStyle = '#ff9b8b';
        ctx.fillRect(tipX - 3, tipY, 7, 1);
        ctx.fillRect(tipX, tipY - 3, 1, 7);
      } else if (motion.skill === 'HEAVY_CLEAVE' || motion.skill === 'THUNDER_THRUST') {
        ctx.fillStyle = '#cd5c3b';
        ctx.fillRect(tipX - 6, tipY - 1, 13, 3);
        ctx.fillRect(tipX - 1, tipY - 6, 3, 13);
        ctx.fillStyle = '#f0c49a';
        ctx.fillRect(tipX - 3, tipY, 7, 1);
        ctx.fillRect(tipX, tipY - 3, 1, 7);
      } else {
        ctx.fillStyle = '#e4b48a';
        ctx.fillRect(tipX - 3, tipY, 7, 1);
        ctx.fillRect(tipX, tipY - 3, 1, 7);
      }
    }
  }

  play(cue: NecromanceCue, contact: () => void, complete?: () => void): boolean {
    const tableau = this.tableau;
    if (!tableau?.isConnected || !this.canvas?.isConnected || !cue.targetId) return false;
    const target = tableau.querySelector<HTMLElement>(`[data-art-actor="${CSS.escape(cue.targetId)}"]`);
    if (!target) return false;

    const save = this.currentSave;
    if (!save) return false;

    const isDemon = save.combat?.control?.form?.state.kind === 'ACTIVE' ||
      this.hero?.dataset.shape === 'demon';
    const skillAbility = cue.abilityId ?? 'NRA_HERO_ATTACK';

    const launchAnimation = (motion: Motion) => {
      this.motion = motion;
      this.stop();
      this.finish = complete;
      const start = performance.now();
      let hit = false;
      tableau.dataset.swordEvent = cue.eventId;
      tableau.dataset.swordFrame = 'windup';
      tableau.dataset.heroSkill = skillAbility;
      tableau.dataset.lastHeroSkill = skillAbility;

      const frame = (now: number) => {
        if (!tableau.isConnected || document.hidden) {
          this.stop();
          return;
        }
        const raw = Math.max(0, Math.min(1, (now - start) / HERO_SWORD_DURATION_MS));
        const impact = motion.impact.time / motion.nativeDuration;
        this.age = (raw - impact) * HERO_SWORD_DURATION_MS;
        const progress = swordPhase(raw, impact);
        const time = progress * motion.nativeDuration;
        const impactNow = !hit && time >= motion.impact.time;
        if (impactNow) {
          hit = true;
          tableau.dataset.swordFrame = 'impact';
          this.shake(accent(skillAbility).force);
          target.querySelector('svg')?.animate?.(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
            { duration: 145, easing: 'ease-out' },
          );
          contact();
        }
        const nextPose = motion.poses.findIndex(candidate => candidate.time > time);
        const pose = impactNow || (hit && progress === impact)
          ? motion.impact
          : motion.poses[nextPose < 0 ? motion.poses.length - 1 : nextPose - 1];
        this.draw(pose, target, impactNow ? motion.impact.time / motion.nativeDuration : progress, hit);
        if (raw < 1) {
          this.raf = requestAnimationFrame(frame);
        } else {
          this.stop();
        }
      };
      this.raf = requestAnimationFrame(frame);
    };

    const motionSkill = mapProtagonistSkill(skillAbility);
    const key = motionKey(save,motionSkill,isDemon);
    const cached = this.motionCache.get(key);
    if (cached) {
      launchAnimation(cached);
      return true;
    }

    void this.prepare(save, skillAbility, isDemon).then(motion => {
      if (motion && tableau.isConnected) {
        launchAnimation(motion);
      } else {
        contact();
        complete?.();
      }
    }).catch(() => {
      contact();
      complete?.();
    });

    return true;
  }

  stop() {
    this.tremor?.cancel();
    if (this.reaction !== undefined) cancelAnimationFrame(this.reaction);
    this.reaction = undefined;
    this.offsets.clear();
    this.age = Infinity;
    const playing = this.raf !== undefined;
    if (playing) cancelAnimationFrame(this.raf!);
    this.raf = undefined;
    if (this.tableau?.isConnected && this.motion && this.canvas) {
      delete this.tableau.dataset.swordEvent;
      delete this.tableau.dataset.swordFrame;
      this.tableau.dataset.heroSkill = 'IDLE';
      this.draw(this.motion.poses[0], null, 0, false);
    }
    const complete = this.finish;
    this.finish = undefined;
    complete?.();
  }
}
