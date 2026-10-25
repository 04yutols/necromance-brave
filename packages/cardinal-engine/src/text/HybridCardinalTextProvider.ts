import { SeededPRNG } from '../prng/SeededPRNG.js';
import { bindText, FloorNarrativeBundle, loreProbability, TextContextVariables, validateNarrative } from './NarrativeGovernance.js';
export interface TextState { milestoneFlags: number; bossRoomState: number; recentTextRingBuffer: string[] }
const hints = [
  '{player_name}、{gimmick_name}を封じるなら、先に{sub_dungeon_name}の核を調べよう。',
  '{sub_dungeon_name}の封印は成功した。{boss_name}の予兆を見て、{ally_tank}と体幹を砕こう。',
  '前線確保で{unique_weapon}の発見が可能になった。探索と依頼を進めよう。',
  '{tier_high_ore}は封印密室や中ボスから集めよう。{tier_low_ore}も強化に残しておこう。',
  '{ally_dps}は{ally_dps_weapon}を鍛えた。次のスイッチ連携を相談しよう。',
  '{ally_tank}は{ally_tank_weapon}で前線を支えている。',
  '{ally_heal}も自分の薬袋を補充した。各自の準備を確かめてから出発しよう。'
];
export class HybridCardinalTextProvider {
  private packs = new Map<number, FloorNarrativeBundle>();
  public register(bundle: FloorNarrativeBundle): void {
    if (!validateNarrative(bundle.floor, bundle, true).valid) throw new Error('Invalid story pack');
    this.packs.set(bundle.floor, structuredClone(bundle));
  }
  public anchor(floor: number, id: keyof FloorNarrativeBundle['anchors'], ctx: TextContextVariables): string {
    const pack = this.packs.get(floor);
    return bindText(pack?.anchors[id] ?? '第{floor}層の{tier_theme}を進む。{player_name}たちは{boss_name}への道を探す。', ctx);
  }
  public bossEncounter(ctx: TextContextVariables, sealed: boolean, phase2 = false): string {
    const pack = this.packs.get(Number(ctx.floor));
    return bindText(pack?.bossEncounter[phase2 ? 'phase2' : sealed ? 'sealed' : 'unsealed'] ?? (sealed ? '{gimmick_name}は沈黙した。{boss_name}との決戦だ。' : '{boss_name}の{gimmick_name}が迫る。予兆を見逃すな。'), ctx);
  }
  public generateRumor(ctx: TextContextVariables, state: TextState, rng: SeededPRNG): string {
    const floor = Number(ctx.floor);
    const pack = this.packs.get(floor);
    const candidates = hints.map((text, i) => ({ id: `hint_${i}`, text })).filter((_, i) => i === 0 ? !(state.milestoneFlags & 2) : i === 1 ? !!(state.milestoneFlags & 2) && state.bossRoomState !== 2 : i === 2 ? !!(state.milestoneFlags & 1) : true);
    pack?.rumors.forEach((text, i) => candidates.push({ id: `floor_${floor}_rumor_${i}`, text }));
    if (floor >= 50 && rng.nextFloat() < loreProbability(floor, state.bossRoomState === 2)) candidates.splice(0, candidates.length, { id: `spire_${floor}`, text: floor === 100 && state.bossRoomState === 2 ? '地上への門が開いた。{player_name}たちの前に天空の巨塔がそびえる。' : floor >= 90 ? '天蓋の先に青空と天空の巨塔が待つと、調査隊は報告している。' : '地下迷宮は天空の巨塔を支える礎石だと、碑文に記されていた。' });
    let available = candidates.filter(t => !state.recentTextRingBuffer.includes(t.id));
    if (!available.length) {
      const oldest = [...candidates].sort((a, b) => state.recentTextRingBuffer.indexOf(a.id) - state.recentTextRingBuffer.indexOf(b.id));
      available = oldest.slice(0, 1);
    }
    const selected = rng.pick(available);
    state.recentTextRingBuffer.push(selected.id);
    state.recentTextRingBuffer.splice(0, Math.max(0, state.recentTextRingBuffer.length - 10));
    return bindText(selected.text, ctx);
  }
  public generateWeaponLore(ctx: TextContextVariables, rng: SeededPRNG): string {
    return bindText(rng.nextFloat() < loreProbability(Number(ctx.floor)) ? '第{floor}層の{player_weapon}。柄の銘には青き天蓋と白き螺旋の伝承が残る。' : '{tier_low_ore}から鍛えられた{player_weapon}。{tier_theme}を進む者の得物。', ctx);
  }
  public generateGazette(event: 'DOOR' | 'VICTORY' | 'UNIQUE' | 'SURFACE', ctx: TextContextVariables) {
    const pack = this.packs.get(Number(ctx.floor));
    const templates = { DOOR: ['第{floor}層 大扉発見', '{player_name}、{ally_dps}、{ally_tank}、{ally_heal}が決戦への道を開通させた。'], VICTORY: [pack?.gazette.headline ?? '第{floor}層 守護者討伐', pack?.gazette.body ?? '{player_name}たちが{boss_name}を倒し、次の転移門を開いた。'], UNIQUE: ['秘宝{unique_weapon}発見', '{player_name}たちの探索が実を結んだ。'], SURFACE: ['全100層制覇 特別号外', '{player_name}たちは地下から生還した。青空を貫く天空の巨塔への門が開く。'] };
    return { headline: bindText(templates[event][0], ctx), body: bindText(templates[event][1], ctx) };
  }
}

export class MockCardinalTextProvider extends HybridCardinalTextProvider {}
