import { CardinalVisualGenerator as Visuals, getFloorContext, type MonsterDef, type WeaponCategory, type VisualIdentity, type VisualRole, type VisualEquipment } from '@necromance/cardinal-engine';
import { ironCharacter, ironDefs, ironWeapon, ironMonster } from './BlackIronArt.js';

export const PAPER_DOLL_SIZE = { width: 240, height: 320 } as const;
type SubEquipment = VisualEquipment;
const mainTypes: readonly WeaponCategory[] = ['SWORD_1H', 'RAPIER', 'DAGGER', 'KATANA', 'AXE_2H', 'SCYTHE', 'MACE_2H'];
const roles: readonly VisualRole[] = ['PLAYER', 'DPS', 'TANK', 'HEAL', 'ENEMY'];
const safeRole = (role: string): VisualRole => roles.includes(role as VisualRole) ? role as VisualRole : 'PLAYER';
const escapeAttribute = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
let nextId = 0;

export class ProceduralWeaponAndPaperDollRenderer {
  public static weapon(type: WeaponCategory | 'SHIELD', floor: number, size = 100, identity: VisualIdentity = {}): string {
    if (type !== 'SHIELD' && !mainTypes.includes(type)) throw new RangeError('Invalid weapon type');
    Visuals.assertEquipment(type, floor);
    if (!Number.isFinite(size) || size <= 0 || size > 1024) throw new RangeError('Invalid weapon size');
    const r = Visuals.weapon(type, floor, identity.seed, identity.mainItemId, identity.mainRarity), id = `iron${++nextId}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="${size}" height="${size * (type === 'SHIELD' ? 1.4 : 7 / 3)}" viewBox="0 0 120 ${type === 'SHIELD' ? 168 : 280}" class="weapon-art">${ironDefs(id, r.aura, r.cloth)}${ironWeapon(r, id)}</svg>`;
  }

  public static paperDollSvg(type: WeaponCategory, floor: number, role = 'PLAYER', sub: SubEquipment = 'EMPTY', subFloor = floor, identity: VisualIdentity = {}): string {
    validate(type, floor, sub, subFloor);
    const r = Visuals.character(safeRole(role), identity);
    const main = Visuals.weapon(type, floor, identity.seed, identity.mainItemId, identity.mainRarity);
    const off = sub === 'EMPTY' ? undefined : Visuals.weapon(sub, subFloor, identity.seed, identity.subItemId, identity.subRarity);
    // Rasters are isolated SVG documents; stable IDs keep identical inputs byte-identical.
    const id = 'doll';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320" viewBox="0 0 240 320">${ironDefs(id, main.aura, r.cloth)}${ironCharacter(r, id, main, off)}</svg>`;
  }

  public static paperDoll(type: WeaponCategory, floor: number, role = 'PLAYER', sub: SubEquipment = 'EMPTY', subFloor = floor, identity: VisualIdentity = {}): string {
    validate(type, floor, sub, subFloor);
    Visuals.character(safeRole(role), identity);
    const encoded = escapeAttribute(JSON.stringify(identity));
    return `<canvas aria-hidden="true" width="240" height="320" class="paper-doll" data-main="${type}" data-floor="${floor}" data-role="${safeRole(role)}" data-sub="${sub}" data-sub-floor="${subFloor}" data-identity="${encoded}"></canvas>`;
  }

  public static async mountPaperDolls(root: ParentNode): Promise<void> {
    await Promise.all(Array.from(root.querySelectorAll<HTMLCanvasElement>('canvas.paper-doll')).map(async canvas => {
      const d = canvas.dataset;
      const pixels = await cachedRaster(d.main as WeaponCategory, Number(d.floor), d.role!, d.sub as SubEquipment, Number(d.subFloor), JSON.parse(d.identity ?? '{}') as VisualIdentity);
      if (!canvas.isConnected) return;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Paper Doll canvas unavailable');
      context.putImageData(pixels, 0, 0);
      canvas.dataset.rendered = 'true';
    }));
  }

  public static backdrop(floor: number): string {
    const aura = getFloorContext(floor).palette[1];
    const arches = Array.from({ length: 4 }, (_, i) => {
      const x = 16 + i * 98;
      return `<path d="M${x} 245V95Q${x + 32} 19 ${x + 64} 95V245H${x + 56}V96Q${x + 32} 40 ${x + 8} 96V245Z" fill="#243236" stroke="#536567" stroke-width=".7"/>`;
    }).join('');
    const tiles = Array.from({ length: 7 }, (_, i) => `<path d="M${i * 65} 320L195 231"/>`).join('');
    return `<svg class="iron-backdrop" viewBox="0 0 390 320" preserveAspectRatio="none" aria-hidden="true">${arches}<circle cx="279" cy="138" r="51" fill="none" stroke="${aura}" stroke-opacity=".2"/><path d="M0 244H390V320H0Z" fill="#182326"/><g stroke="#536567" stroke-width=".6" opacity=".5">${tiles}<path d="M0 262H390M0 287H390M0 318H390"/></g></svg>`;
  }

  public static enemy(enemy: Pick<MonsterDef, 'id' | 'floor' | 'skeleton' | 'encounterKind'>, seed: number): string {
    const r = Visuals.character('ENEMY', { seed, subjectId: enemy.id }), aura = getFloorContext(enemy.floor).palette[1], id = `enemy${++nextId}`;
    const weapon = Visuals.weapon('SWORD_1H', enemy.floor, seed, `${enemy.id}/weapon`, 'RARE');
    const skeleton = enemy.encounterKind === 'RARE_RABBIT' ? 'SKEL_RABBIT' : enemy.id.endsWith('_TRAP_MIMIC') ? 'SKEL_MIMIC' : enemy.skeleton;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="enemy-art" viewBox="0 0 240 320" aria-hidden="true">${ironDefs(id, aura, r.cloth)}${ironMonster(skeleton, r, id, aura, weapon)}</svg>`;
  }
}

function validate(type: WeaponCategory, floor: number, sub: SubEquipment, subFloor: number): void {
  if (!mainTypes.includes(type)) throw new RangeError('Invalid Paper Doll main weapon');
  Visuals.assertEquipment(type, floor);
  Visuals.assertEquipment(sub, subFloor);
}
const cache = new Map<string, Promise<ImageData>>();
function cachedRaster(type: WeaponCategory, floor: number, role: string, sub: SubEquipment, subFloor: number, identity: VisualIdentity): Promise<ImageData> {
  const key = JSON.stringify([Visuals.version, type, floor, role, sub, subFloor, identity]);
  const existing = cache.get(key);
  if (existing) { cache.delete(key); cache.set(key, existing); return existing; }
  const task = rasterizePaperDoll(type, floor, role, sub, subFloor, identity).then(c => c.getContext('2d')!.getImageData(0, 0, c.width, c.height));
  cache.set(key, task);
  if (cache.size > 128) cache.delete(cache.keys().next().value!);
  void task.catch(() => { if (cache.get(key) === task) cache.delete(key); });
  return task;
}

async function raster(source: string, width: number, height: number): Promise<OffscreenCanvas> {
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  const bitmap = new Image();
  try {
    bitmap.src = url;
    await bitmap.decode();
    const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Paper Doll rasterizer unavailable');
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}
export async function rasterizePaperDoll(type: WeaponCategory, floor: number, role = 'PLAYER', sub: SubEquipment = 'EMPTY', subFloor = floor, identity: VisualIdentity = {}): Promise<OffscreenCanvas> {
  return raster(ProceduralWeaponAndPaperDollRenderer.paperDollSvg(type, floor, role, sub, subFloor, identity), PAPER_DOLL_SIZE.width, PAPER_DOLL_SIZE.height);
}
export async function rasterizeWeaponLayer(type: WeaponCategory, floor: number, identity: VisualIdentity = {}): Promise<OffscreenCanvas> {
  return raster(ProceduralWeaponAndPaperDollRenderer.weapon(type, floor, 120, identity), 120, 280);
}
