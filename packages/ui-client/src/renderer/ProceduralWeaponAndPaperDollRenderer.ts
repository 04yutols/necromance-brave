import { getFloorContext, WeaponCategory } from '@necromance/cardinal-engine';
export class ProceduralWeaponAndPaperDollRenderer {
  public static weapon(type: WeaponCategory, floor: number, size = 100): string {
    const [blade, aura] = getFloorContext(floor).palette;
    const shapes: Record<WeaponCategory, string> = {
      SWORD_1H: 'M29 45L27 12L32 3L37 12L35 45Z', RAPIER: 'M31 47L32 2L34 47Z',
      AXE_2H: 'M29 14Q8 4 8 27Q18 39 29 24L35 24Q48 36 55 25Q57 4 35 14Z',
      SCYTHE: 'M30 17Q51 2 59 30Q50 14 33 24Z', KATANA: 'M29 46Q38 18 45 4Q45 26 33 48Z',
      DAGGER: 'M28 43L27 25L32 13L37 25L36 43Z', MACE_2H: 'M17 8H47V28H17Z'
    };
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 64 64" class="weapon-art"><path d="${shapes[type]}" fill="${blade}" stroke="${aura}" stroke-width="1.5"/><path d="M32 28V59M23 46H41" fill="none" stroke="#C9A66B" stroke-width="3"/><path d="M32 12V40" stroke="${aura}" opacity=".6"/></svg>`;
  }
  public static paperDollSvg(type: WeaponCategory, floor: number, role = 'PLAYER',sub:WeaponCategory|'SHIELD'|'EMPTY'='EMPTY',subFloor=floor): string {
    const aura = getFloorContext(floor).palette[1];
    const robe = role === 'TANK' ? '#64748B' : role === 'HEAL' ? '#397F70' : '#334155';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true" viewBox="0 0 64 64" class="paper-doll" shape-rendering="crispEdges">
      <g data-layer="body"><path d="M25 38H31V57H22V53H25ZM34 38H40V53H43V57H34Z" fill="#111827"/><path d="M25 12H40V26H25Z" fill="#C9A66B"/><path d="M24 10H41V17H24Z" fill="#1C222D"/></g>
      <g data-layer="armor"><path d="M23 27H42V44H21V30H17V40H12V28H21Z" fill="${robe}"/><path d="M23 28H40V31H23ZM27 35H37V38H27Z" fill="${aura}" opacity=".6"/></g>
      <g data-layer="main-weapon" transform="translate(19 5) scale(.62)">${this.weapon(type, floor, 64).replace(/<svg[^>]*>|<\/svg>/g, '')}</g>
      <g data-layer="sub-hand">${sub==='SHIELD'?`<path d="M5 26H18V43L12 48L5 43Z" fill="#94A3B8"/><path d="M8 29H15V40H8Z" fill="${aura}"/>`:sub==='EMPTY'?'':`<g transform="translate(0 8) scale(.5)">${this.weapon(sub,subFloor,64).replace(/<svg[^>]*>|<\/svg>/g,'')}</g>`}</g></svg>`;
  }
  public static paperDoll(type: WeaponCategory, floor: number, role = 'PLAYER', sub: WeaponCategory|'SHIELD'|'EMPTY' = 'EMPTY', subFloor = floor): string {
    validate(type, floor, sub, subFloor);
    const safeRole = role === 'TANK' || role === 'HEAL' ? role : 'PLAYER';
    return `<canvas aria-hidden="true" width="64" height="64" class="paper-doll" data-main="${type}" data-floor="${floor}" data-role="${safeRole}" data-sub="${sub}" data-sub-floor="${subFloor}"></canvas>`;
  }
  public static async mountPaperDolls(root: ParentNode): Promise<void> {
    await Promise.all(Array.from(root.querySelectorAll<HTMLCanvasElement>('canvas.paper-doll')).map(async canvas => {
      const d = canvas.dataset;
      const pixels = await cachedRaster(d.main as WeaponCategory, Number(d.floor), d.role!, d.sub as SubEquipment, Number(d.subFloor));
      if (!canvas.isConnected) return;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Paper Doll canvas unavailable');
      context.imageSmoothingEnabled = false;
      context.putImageData(pixels, 0, 0);
      canvas.dataset.rendered = 'true';
    }));
  }
}

type SubEquipment = WeaponCategory|'SHIELD'|'EMPTY';
const weaponTypes: WeaponCategory[] = ['SWORD_1H','RAPIER','AXE_2H','SCYTHE','KATANA','DAGGER','MACE_2H'];
function validate(type: WeaponCategory, floor: number, sub: SubEquipment, subFloor: number) {
  if (!weaponTypes.includes(type) || ![...weaponTypes,'SHIELD','EMPTY'].includes(sub) || ![floor,subFloor].every(f => Number.isInteger(f) && f >= 1 && f <= 100)) throw new RangeError('Invalid Paper Doll equipment');
}
const cache = new Map<string, Promise<ImageData>>();
function cachedRaster(type: WeaponCategory, floor: number, role: string, sub: SubEquipment, subFloor: number): Promise<ImageData> {
  const key = JSON.stringify([type,floor,role,sub,subFloor]);
  const existing = cache.get(key);
  if (existing) { cache.delete(key); cache.set(key, existing); return existing; }
  const task = rasterizePaperDoll(type,floor,role,sub,subFloor).then(c => c.getContext('2d')!.getImageData(0,0,64,64));
  cache.set(key,task);
  if (cache.size > 256) cache.delete(cache.keys().next().value!);
  void task.catch(() => { if (cache.get(key) === task) cache.delete(key); });
  return task;
}

async function raster(source: string, colors: string[]): Promise<OffscreenCanvas> {
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  const bitmap = new Image(); bitmap.src = url;
  try {
    await bitmap.decode();
    const canvas = new OffscreenCanvas(64,64), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Paper Doll rasterizer unavailable');
    ctx.imageSmoothingEnabled = false; ctx.drawImage(bitmap,0,0,64,64);
    const palette = [...new Set(colors)].map(hex => [1,3,5].map(offset => parseInt(hex.slice(offset,offset+2),16)));
    if (palette.length > 16) throw new Error('Paper Doll palette exceeds 16 colors');
    const pixels = ctx.getImageData(0,0,64,64);
    for (let i=0; i<pixels.data.length; i+=4) {
      if (pixels.data[i+3] < 128) { pixels.data.fill(0,i,i+4); continue; }
      let nearest=palette[0], distance=Infinity;
      for (const color of palette) {
        const d=color.reduce((sum,channel,c) => sum+(pixels.data[i+c]-channel)**2,0);
        if (d<distance) { distance=d; nearest=color; }
      }
      pixels.data.set(nearest,i); pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0); return canvas;
  } finally { URL.revokeObjectURL(url); }
}
export async function rasterizePaperDoll(type: WeaponCategory, floor: number, role='PLAYER', sub: SubEquipment='EMPTY', subFloor=floor): Promise<OffscreenCanvas> {
  validate(type,floor,sub,subFloor);
  return raster(ProceduralWeaponAndPaperDollRenderer.paperDollSvg(type,floor,role,sub,subFloor), [
    '#111827','#C9A66B','#1C222D','#64748B','#397F70','#334155','#94A3B8',
    ...getFloorContext(floor).palette.slice(0,2),...getFloorContext(subFloor).palette.slice(0,2)
  ]);
}
export async function rasterizeWeaponLayer(type: WeaponCategory, floor: number): Promise<OffscreenCanvas> {
  validate(type,floor,'EMPTY',floor);
  return raster(ProceduralWeaponAndPaperDollRenderer.weapon(type,floor,64).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), [...getFloorContext(floor).palette.slice(0,2),'#C9A66B']);
}
