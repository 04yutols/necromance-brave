import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalMcpToolkit } from '../packages/cardinal-mcp/dist/index.js';
import { tier1 } from '../packages/cardinal-engine/dist/index.js';
// Floor-specific authoring seeds: arrival, outpost crisis, seal resolution, phase transition, aftermath and inscription.
const scenes = [
  ['黒鉄の粉が靴音に合わせて舞い、転移門の向こうから酸っぱい霧が流れ込む。', '井戸を失った野営地では、斥候たちが最後の水袋を分け合っていた。', '膨れた母胎核が裂けると、洞窟を満たした酸の滴が透明に変わった。', '盾が床へ落ちる。王は野太刀を抜き、退路を断つように横へ構えた。', '避難していた採集人が井戸の蓋を開けた。今日から水を運ぶ者にも護衛が付く。', '欠けた碑文には、青き天蓋を仰いだ人々の足跡だけが残る。'],
  ['赤土の橋に砂が積もり、鉱石を積んだ荷車が石柱の陰に列を作る。', '風穴からの突風で吊橋が切れた。採掘隊は荷を捨てずに救援を待っている。', '双頭の翼が止まり、風穴の共鳴が低い呼吸へ変わる。砦の伝令旗が初めて真下へ垂れた。', '二本の鎚が触れ合った瞬間、角の間に雷光が走る。', '採掘隊は新しい橋の最初の一本を、自分たちの手で架け直した。', '壁画の上端に白い螺旋がある。意味を読める者はまだいない。'],
  ['巨木の空洞に家々が寄り添い、枝の下では胞子を避ける布が干されている。', '柵の外で見張り役が指を動かせずにいた。根の奥から来る胞子が交代を止めている。', '絡み合った根の祭壇が崩れ、夜光菌の光が風に沿って一筋に流れ始めた。', '女皇は背の卵嚢を破り、無数の細い脚で迷宮の壁へ広がる。', '見張り役が自分の手で柵の門を開けた。仲間たちは交代の鐘を打ち直す。', '古木の内側には、空を知らぬ子らに青を教えたという刻文があった。'],
  ['溶鉱炉の赤い光が水路に揺れ、金床の音が遠い崩落の音に混じる。', '冷却水を失った前線では、鍛冶師たちが火傷した手で防壁を支えている。', '弁を回すと地下水が噴き上がり、熱で膨らんだ鉱脈が静かに収縮した。', '巨兵の炉心が開き、両腕の鉄が一つの灼熱の刃へ溶け合う。', '工房は防壁の修理から仕事を再開した。最初の完成品は武器ではなく、水を汲む新しい桶だった。', '冷えた炉壁の銘に、地の底から光を支えた工人の誓いが刻まれている。'],
  ['氷の窓を透かして、街の灯が幾重にも白くにじむ。市場では湯気だけが人の集まりを示していた。', '凍った薪では火が育たず、野営地の薬瓶にも細い亀裂が走り始めた。', '祭壇の火が氷壁を内側から溶かし、迷宮の奥で続いていた風音が途切れた。', '白い外套が裂け、霜をまとった刃が床一面に影を伸ばす。', '帰った斥候が凍りついていた薬を湯へ浸す。誰も急がせず、その手が震えなくなるまで待った。', '霜の下の壁画に、雲のない青い広がりを指さす人影がある。'],
  ['石橋の先に青い放電が走り、街の屋根から垂らされた鎖が乾いた音を立てる。', '避雷塔が沈黙してから、伝令は橋を渡れずにいる。薬も包帯も対岸に残った。', '絶縁核が定位置へ収まり、空間を切り裂いていた雷が塔の先端へ吸い込まれる。', '石像の輪郭が砕け、鎚の周囲を稲妻の輪が回り始める。', '伝令は最初に薬箱を運んだ。橋の両端で待つ者たちが、足音の数を確かめ合う。', '石碑の星図には、地下で観測できないはずの方角が記されている。'],
  ['港のない街へ、古い船の鐘が届く。塩を含んだ霧の中で、灯台だけが位置を変えない。', '鎮魂の鐘が途絶え、野営地では眠る者の名前を互いに呼び続けていた。', '聖堂の鐘を鳴らすと、味方の声を真似ていた囁きが一斉に引いていく。', '守護者は錆びた鎖を引きちぎり、亡霊の帆を背に広げた。', '港へ戻った者たちは生存者名簿を読み上げた。一人ずつ返事があり、最後まで誰も席を立たなかった。', '船底から見つかった銘板には、空を渡る船の設計番号が打たれていた。'],
  ['磨かれた結晶壁に、四人の姿が何十人もの隊列のように映る。', '前線の合図が鏡面に反射し、別の通路へ届いていた。斥候たちは互いを見失いかけている。', '鏡面核の最後の一片が砕け、反射していた矢印が一つの方向へ揃った。', '守護者の輪郭が多面体へほどけ、それぞれの面で異なる武器が閃く。', '調査隊は鏡を覆う布を外した。今度は帰路を誤らせる壁ではなく、灯を遠くへ届ける道具として使う。', '結晶の断面に、雲を貫く白い螺旋を思わせる傷が一本残る。'],
  ['街を巡る水が上へ流れ、広場の石粉が空中で輪を描いている。', '浮いた足場が戻らず、野営地の担架は崖の途中で立ち往生していた。', '重力核が停止すると、宙の石粉が静かに降りた。担架を支える綱にも重さが戻る。', '守護者は足場を蹴り、落下する瓦礫を刃の軌道へ引き寄せた。', '運び終えた担架の横で、仲間たちは久しぶりに両足を地面へ預ける。', '浮遊石の裏面には、遠い地表を支える基礎の寸法らしい数字が並んでいた。'],
  ['黒鉄宮へ続く街路は無人でも明るい。赤い灯が十重の門を照らし、その先から重い鼓動が響く。', '前線の最後の防壁に亀裂が入った。守備隊は奥の守護石柱を止める道を待っている。', '守護石柱が順に沈黙し、宮殿を包んでいた圧力がほどけた。遠い門の軋みが、ここまで届く。', '玉座が砕け、支配者は折れた王冠を刃に組み込んで立ち上がる。', '十層を結んだ補給路に灯が戻った。誰か一人の勝利ではなく、道を残した全員の仕事として記録が始まる。', '玉座の下に残った古い印は、雲を貫く白き塔をただ一つ描いている。']
];
const check = process.argv.includes('--check');
requireMasterIntegrity();
if (!check) await mkdir('packages/cardinal-engine/src/data/stories', { recursive: true });
if (!check) await mkdir('dist/floors', { recursive: true });
if (!check) await mkdir('packages/ui-client/public/floors', { recursive: true });
for (const f of tier1.floors) {
  const [arrival, crisis, seal, phase2, aftermath, monolith] = scenes[f.floor - 1];
  const narrative = { floor: f.floor, anchors: {
    ANC_01_ARRIVAL: `${arrival} {player_name}は{player_weapon}を確かめる。{ally_dps}、{ally_tank}、{ally_heal}もそれぞれの荷を背負い直した。ここが第{floor}層、{tier_theme}だ。`,
    ANC_02_OUTPOST_CRISIS: `${crisis} {ally_tank}「ここは俺が支える。{player_name}、{sub_dungeon_name}へ進む道を一緒に探そう」`,
    ANC_03_GIMMICK_SEAL: `${seal} {ally_heal}「{gimmick_name}の気配が消えました。準備を整えてから、{boss_name}へ向かいましょう」`,
    ANC_04_BOSS_ENCOUNTER: '{boss_name}が大扉の奥で待ち受ける。{ally_dps}「予兆は私も見る。大技のあとはスイッチで繋ごう」',
    ANC_05_AFTERMATH_LORE: `${aftermath} {player_name}は{ally_tank}と拳を合わせ、{ally_dps}の呼吸が戻るのを待った。{ally_heal}も座り込み、次に進む時刻をみんなで決める。`
  }, bossEncounter: {
    sealed: '{gimmick_name}はもう流れ込まない。{boss_name}が失われた力の源へ目を向けた隙に、{player_name}たちは陣形を取る。',
    unsealed: '{gimmick_name}が視界を奪う。{ally_tank}「まだ源が動いている。退く判断も任せるが、戦うなら一人で受けるな」',
    phase2: `${phase2} {ally_dps}「来るよ、{player_name}！ 受け流すなら今、繋ぐなら私たちが合わせる！」`
  }, rumors: [
    `第{floor}層の街から届いた報告だ。${crisis} {sub_dungeon_name}を調べれば、{gimmick_name}を止める手掛かりがある。`,
    '{tier_low_ore}は普段の探索で集めよう。{tier_high_ore}が必要になったら、中ボスか封印密室を狙うといい。',
    '{player_weapon_type}を鍛えるのもいいが、{ally_dps_weapon}や{ally_tank_weapon}を使う仲間の判断も聞いてみよう。{unique_weapon}を探すなら、前線の確保と依頼を忘れずに。'
  ], gazette: { headline: `黒鉄新聞 第${f.floor}層攻略号外：${f.floorBoss.name}討伐`, body: `${aftermath} {player_name}、{ally_dps}、{ally_tank}、{ally_heal}の共同報告として、迷宮の変化と補給路の安全が記録された。` },
    monoliths: [monolith], allyDialogue: { DPS: '{ally_dps}「{ally_dps_weapon}は自分で仕上げてきた。次の連携も相談しよう」', TANK: '{ally_tank}「{ally_tank_weapon}の具合はいい。{gimmick_name}を封じる順番を考えよう」', HEAL: '{ally_heal}「薬は各自で補充しておきました。出発前に一度、全員の顔を見ておきたいです」' } };
  const validation = CardinalMcpToolkit.validateNarrativeAndScript(f.floor, narrative);
  if (!validation.valid) throw new Error(JSON.stringify({ floor: f.floor, validation }));
  const manifest = CardinalMcpToolkit.bakeFloorPackage(f.floor, narrative, 42);
  const filename = `floor_${String(f.floor).padStart(3, '0')}_manifest.json`;
  const targets = [
    [`packages/ui-client/public/floors/${filename}`, manifest],
    [`packages/cardinal-engine/src/data/stories/floor_${String(f.floor).padStart(3, '0')}.json`, narrative]
  ];
  if (!check) targets.push([`dist/floors/${filename}`, manifest]);
  for (const [path, data] of targets) {
    const expected = JSON.stringify(data, null, 2) + '\n';
    if (check) {
      if (await readFile(path, 'utf8') !== expected) throw new Error(`Stale baked artifact: ${path}; run npm run bake:tier1`);
    } else await writeFile(path, expected);
  }
  console.log(`Floor ${f.floor}: validated and ${check ? 'checked' : 'baked'}`);
}
