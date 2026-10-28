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
    const fallback = {
      ANC_01_ARRIVAL: '第{floor}層へ到着した。{tier_theme}に覆われた道で、四人は{gimmick_name}の脅威を確かめる。',
      ANC_02_OUTPOST_CRISIS: '前線拠点では{gimmick_name}の被害が広がっている。四人は{sub_dungeon_name}を調べ、封印の手がかりを探すことにした。',
      ANC_03_GIMMICK_SEAL: '{sub_dungeon_name}の核は沈黙し、{gimmick_name}が収まった。四人は役割を確かめ、{boss_name}との決戦へ備える。',
      ANC_04_BOSS_ENCOUNTER: '大扉の向こうに{boss_name}が立つ。{ally_tank}が前線を支え、四人は互いの間合いを確かめた。',
      ANC_05_AFTERMATH_LORE: '{boss_name}との戦いを終えた。{player_name}、{ally_dps}、{ally_tank}、{ally_heal}は互いの無事を確かめ、第{floor}層の記録を街へ持ち帰る。'
    };
    return bindText(pack?.anchors[id] ?? fallback[id], ctx);
  }
  public bossEncounter(ctx: TextContextVariables, sealed: boolean, phase2 = false): string {
    const pack = this.packs.get(Number(ctx.floor));
    return bindText(pack?.bossEncounter[phase2 ? 'phase2' : sealed ? 'sealed' : 'unsealed'] ?? (phase2 ? '{boss_name}が武装を変え、攻めの構えを取った。四人は新たな予兆を見極める。' : sealed ? '{gimmick_name}は沈黙した。{boss_name}との決戦だ。' : '{boss_name}の{gimmick_name}が迫る。予兆を見逃すな。'), ctx);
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
  public monolith(ctx:TextContextVariables,index:number,rng:SeededPRNG,conquered=false):string {
    const pack=this.packs.get(Number(ctx.floor)),text=pack?.monoliths[index%pack.monoliths.length];
    if(text)return bindText(text,ctx);
    const lore=rng.nextFloat()<loreProbability(Number(ctx.floor),conquered);
    return bindText(lore?(Number(ctx.floor)<50?'欠けた銘には、青き天蓋と白き螺旋を仰いだ人々の記録が残る。':Number(ctx.floor)<90?'碑文には、この地下迷宮が天空の巨塔を支える礎石だと記されている。':'天蓋の先には青空と天空の巨塔がある。調査隊は地上へ続く道を記録した。'):'第{floor}層の碑文を写した。{tier_theme}の古い道筋を、四人で今の地図と照合する。',ctx);
  }
  public allyDialogue(role:'DPS'|'TANK'|'HEAL',ctx:TextContextVariables,rng:SeededPRNG,conquered=false):string {
    const text=this.packs.get(Number(ctx.floor))?.allyDialogue[role];if(text)return bindText(text,ctx);
    const lines={DPS:'{ally_dps}「{ally_dps_weapon}の具合はいい。次の連携も自分で確かめておく」',TANK:'{ally_tank}「{ally_tank_weapon}で前線を支える。進む道は四人で相談しよう」',HEAL:'{ally_heal}「薬の補充は済ませました。出発前に全員で準備を確かめましょう」'};
    const lore=Number(ctx.floor)>=50&&rng.nextFloat()<loreProbability(Number(ctx.floor),conquered)?(Number(ctx.floor)>=90?' 天蓋の向こうの青空と天空の巨塔について、四人は調査の記録を読み返した。':' 地下迷宮が天空の巨塔の礎石だという報告を、四人で確かめた。'):'';
    return bindText(lines[role]+lore,ctx);
  }
  public bossOpening(ctx:TextContextVariables,sealed:boolean):string{return [...new Set([this.anchor(Number(ctx.floor),'ANC_04_BOSS_ENCOUNTER',ctx),this.bossEncounter(ctx,sealed)])].join(' ');}
  public generateWeaponLore(ctx: TextContextVariables, rng: SeededPRNG, conquered=false, affixes:readonly string[]=[]): string {
    const marks:Record<string,string>={ATK_UP:'重い一撃',CRIT_UP:'急所を捉える狙い',BREAK_UP:'体幹を崩す衝撃',POST_DELAY_REDUCTION:'振り終わりの軽さ',DECISIVE:'決着への覚悟',BETRAYER:'危地からの逆襲',COUNTER_BREAKER:'受け流しからの反撃',GALE_CHAIN:'風を追う連携',TECTONIC_CRUSH:'大地を砕く踏み込み'};
    const traits=[...new Set(affixes)].map(id=>marks[id]).filter(Boolean);
    return bindText(rng.nextFloat() < loreProbability(Number(ctx.floor),conquered) ? '第{floor}層の{player_weapon_type}、{player_weapon}。柄の銘には青き天蓋と白き螺旋の伝承が残る。' : '第{floor}層の{tier_low_ore}から鍛えられた{player_weapon_type}、{player_weapon}。{tier_theme}を進む者の得物。', ctx)+(traits.length?' 意匠には、'+traits.join('、')+'を願う職人の思いが刻まれている。':'');
  }
  public generateGazette(event: 'DOOR' | 'VICTORY' | 'UNIQUE' | 'SURFACE', ctx: TextContextVariables, owner:'PLAYER'|'DPS'|'TANK'|'HEAL'='PLAYER') {
    const pack = this.packs.get(Number(ctx.floor));
    const templates = { DOOR: ['第{floor}層 大扉発見', '{player_name}、{ally_dps}、{ally_tank}、{ally_heal}が決戦への道を開通させた。'], VICTORY: [pack?.gazette.headline ?? '第{floor}層 守護者討伐', pack?.gazette.body ?? '{player_name}たちが{boss_name}を倒し、次の転移門を開いた。'], UNIQUE: ['秘宝{unique_weapon}発見', '{player_name}たちの探索が実を結んだ。'], SURFACE: ['全100層制覇 特別号外', '{player_name}たちは地下から生還した。青空を貫く天空の巨塔への門が開く。'] };
    const token={PLAYER:'{player_name}',DPS:'{ally_dps}',TANK:'{ally_tank}',HEAL:'{ally_heal}'}[owner];
    return { headline: bindText(templates[event][0], ctx), body: bindText(event==='UNIQUE'?token+'が{unique_weapon}を発見した。四人はその記録を街へ届ける。':templates[event][1], ctx) };
  }
}

export class MockCardinalTextProvider extends HybridCardinalTextProvider {}
