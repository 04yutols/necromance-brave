import { SeededPRNG } from '../prng/SeededPRNG.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';

export const PIXEL_POSES = ['IDLE', 'WINDUP', 'STRIKE', 'RECOVER', 'GUARD', 'HURT'] as const;
export const PIXEL_WEAPONS = ['SWORD_1H', 'AXE_2H', 'SCYTHE'] as const;
export type PixelPose = typeof PIXEL_POSES[number];
export type PixelWeapon = typeof PIXEL_WEAPONS[number];
export interface PixelLayer { width: number; height: number; pixels: number[] }
export interface PixelBody extends PixelLayer { x: number; y: number; grip: [number, number]; hand: [number, number, number, number]; rotation: [number, number] }
export interface PixelWeaponLayer extends PixelLayer { pivot: [number, number] }
export interface PixelCatalog {
  version: string; width: number; height: number; ground: number;
  palette: number[][];
  bodies: Record<PixelPose, PixelBody>;
  weapons: Record<PixelWeapon, PixelWeaponLayer>;
}
export interface PixelRecipe {
  version: 'pixel-pilot-1'; catalogDigest: string; seed: number; subjectId: string; itemId: string;
  pose: PixelPose; weapon: PixelWeapon; cloth: number; gem: number;
}
const stream = (seed: number, identity: string, domain: string): SeededPRNG => {
  let h = 2166136261;
  for (const c of `pixel-pilot-1/${domain}/${identity}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed, 1, h));
};

/** Fixed authored parts; independent streams select only curated material variants. */
export class CardinalPixelPilot {
  public readonly digest: string;
  private readonly catalog: PixelCatalog;

  public constructor(catalog: PixelCatalog) {
    this.catalog = structuredClone(catalog);
    if (catalog.version !== 'pixel-assets-1' || catalog.width !== 224 || catalog.height !== 192 || catalog.ground !== 176) throw new Error('Unsupported pixel catalog');
    if (!catalog.palette.length || catalog.palette.length > 256 || catalog.palette.some(c => c.length !== 4 || c.some(v => !Number.isInteger(v) || v < 0 || v > 255) || (c[3] !== 0 && c[3] !== 255))) throw new Error('Invalid indexed palette');
    for (const layer of [...PIXEL_POSES.map(p => catalog.bodies[p]), ...PIXEL_WEAPONS.map(w => catalog.weapons[w])]) {
      if (!layer || !Number.isInteger(layer.width) || !Number.isInteger(layer.height) || layer.width < 1 || layer.height < 1 || layer.width > 224 || layer.height > 192 || layer.pixels.length !== layer.width * layer.height || layer.pixels.some(i => !Number.isInteger(i) || i < 0 || i >= catalog.palette.length)) throw new Error('Invalid pixel layer');
    }
    const point = (p: number[], maxX: number, maxY: number) => p.length === 2 && p.every(Number.isInteger) && p[0] >= 0 && p[0] < maxX && p[1] >= 0 && p[1] < maxY;
    for (const pose of PIXEL_POSES) {
      const b = catalog.bodies[pose], [x,y,w,h] = b.hand;
      if (!point([b.x,b.y],224,192) || b.x+b.width > 224 || b.y+b.height !== catalog.ground || !point(b.grip,224,192) || !b.hand.every(Number.isInteger) || b.hand.length !== 4 || x < 0 || y < 0 || w < 1 || h < 1 || x+w > b.width || y+h > b.height || b.rotation.length !== 2 || !b.rotation.every(Number.isInteger) || Math.abs(b.rotation[0]**2+b.rotation[1]**2-1024**2) > 4096) throw new Error('Invalid body anchors');
    }
    for (const type of PIXEL_WEAPONS) {
      const w = catalog.weapons[type];
      if (!point(w.pivot,w.width,w.height)) throw new Error('Invalid weapon pivot');
    }
    this.digest = sha256(canonicalJson(this.catalog));
  }

  public recipe(input: { seed: number; subjectId: string; itemId: string; pose: PixelPose; weapon: PixelWeapon }): PixelRecipe {
    if (!Number.isInteger(input.seed) || input.seed < 0 || input.seed > 0xffffffff) throw new RangeError('Invalid pixel seed');
    for (const id of [input.subjectId, input.itemId]) if (typeof id !== 'string' || id.length < 1 || id.length > 512) throw new RangeError('Invalid pixel identity');
    if (!PIXEL_POSES.includes(input.pose) || !PIXEL_WEAPONS.includes(input.weapon)) throw new RangeError('Unsupported pixel pose or weapon');
    return { version: 'pixel-pilot-1', catalogDigest: this.digest,
      seed: input.seed, subjectId: input.subjectId, itemId: input.itemId, pose: input.pose, weapon: input.weapon,
      cloth: stream(input.seed, input.subjectId, 'cloth').nextInt(0, 2),
      gem: stream(input.seed, input.itemId, 'gem').nextInt(0, 2) };
  }

  public render(recipe: PixelRecipe): Uint8ClampedArray {
    const expected = this.recipe(recipe);
    if (canonicalJson(recipe) !== canonicalJson(expected)) throw new Error('Recipe version, asset digest or selections do not match');
    const c = this.catalog, body = c.bodies[recipe.pose], weapon = c.weapons[recipe.weapon];
    const out = new Uint8ClampedArray(c.width * c.height * 4);
    const put = (x: number, y: number, index: number, material: 'body' | 'weapon') => {
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
      let [r, g, b, a] = c.palette[index];
      if (!a) return;
      // Recolor only teal cloth or cyan gems. Skin, hair, steel and scarf remain authored.
      if (material === 'body' && g > r * 1.35 && b > r * 1.25 && Math.abs(g - b) < 65) {
        if (recipe.cloth === 1) [r, g, b] = [Math.round(g * .65), Math.round(g * .82), Math.round(g * .58)];
        if (recipe.cloth === 2) [r, g, b] = [Math.round(g * .65), Math.round(g * .70), Math.round(g * .88)];
      }
      if (material === 'weapon' && b > r * 1.4 && g > r * 1.4) {
        if (recipe.gem === 1) [r, g, b] = [g, Math.round(g * .57), Math.round(g * .35)];
        if (recipe.gem === 2) [r, g, b] = [Math.round(g * .72), Math.round(g * .58), g];
      }
      out.set([r, g, b, a], (y * c.width + x) * 4);
    };
    for (let y = 0; y < body.height; y++) for (let x = 0; x < body.width; x++) put(body.x + x, body.y + y, body.pixels[y * body.width + x], 'body');
    // Inverse integer transform has no browser interpolation or platform-dependent trig.
    const [cos, sin] = body.rotation, norm = cos * cos + sin * sin;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const dx = x - body.grip[0], dy = y - body.grip[1];
      const sx = Math.round((cos * dx + sin * dy) * 1024 / norm + weapon.pivot[0]);
      const sy = Math.round((-sin * dx + cos * dy) * 1024 / norm + weapon.pivot[1]);
      if (sx >= 0 && sy >= 0 && sx < weapon.width && sy < weapon.height) put(x, y, weapon.pixels[sy * weapon.width + sx], 'weapon');
    }
    // The authored grip is restored over the handle; no arm or face is synthesized.
    const [hx, hy, hw, hh] = body.hand;
    for (let y = hy; y < hy + hh; y++) for (let x = hx; x < hx + hw; x++) put(body.x + x, body.y + y, body.pixels[y * body.width + x], 'body');
    return out;
  }
}
