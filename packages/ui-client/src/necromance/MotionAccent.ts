// Presentation only. No timers, command dispatch or additional contact events.
const strokes: Record<string, [number, string, number]> = {
  NRA_DEMON_JOB_RIFT_GREATSWORD: [55, '#ffc580', 9],
  NRA_DEMON_JOB_SOUL_BOLT: [-12, '#74dcff', 6],
  NRA_DEMON_JOB_NETHER_FLAME: [-80, '#fa8260', 8],
  NRA_DEMON_JOB_RIFT_CLEAVE: [20, '#fc8170', 9],
  NRA_DEMON_JOB_COMMAND_LANCE: [0, '#a2ffe5', 7],
  NRA_DEMON_JOB_OATH_TWIN_STRIKE: [40, '#ffda80', 8],
  NRA_DEMON_JOB_RIFT_SAINT_CLEAVE: [20, '#ff9a7a', 10],
  NRA_DEMON_JOB_SOUL_ARMY_LANCE: [0, '#b5ffec', 8],
  NRA_DEMON_JOB_OATH_CHAIN_STRIKE: [40, '#ffe399', 9],
};
export function accent(id: string) {
  const [angle, color, force] = strokes[id] ?? [-30, '#ffe4a3', 7];
  return { angle, color, force, twin: id === 'NRA_DEMON_JOB_OATH_TWIN_STRIKE' || id === 'NRA_DEMON_JOB_OATH_CHAIN_STRIKE' };
}

export function swordPhase(raw: number, impact: number) {
  // Preserve the authored impact and end times even on dropped frames.
  const hold = Math.min(38 / 300, (1 - impact) * .45);
  if (raw <= impact) return raw;
  return impact + Math.max(0, raw - impact - hold) * (1 - impact) / (1 - impact - hold);
}

export function stroke(ctx: CanvasRenderingContext2D, x: number, y: number, id: string, age: number) {
  if (age < -30 || age >= 100) return;
  const { angle, color, twin } = accent(id);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.globalAlpha = Math.min(1, (30 + age) / 30, 1 - age / 100);
  for (let i = 0; i < (twin ? 2 : 1); i++) {
    if (i) ctx.rotate(-1.45);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-56, 0);
    ctx.lineTo(0, -4);
    ctx.lineTo(39, 0);
    ctx.lineTo(-10, 3);
    ctx.fill();
    ctx.fillStyle = '#fff9df';
    ctx.fillRect(-32, -1, 58, 2);
  }
  ctx.restore();
}
