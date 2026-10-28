import {savedFloorEcosystem} from './ResolvedFloor.js';
import { getFloorContext, CardinalMonsterAndSoulGenerator, CardinalUniqueGenerator, WEAPON_ROTATION_TABLE, TextContextVariables } from '@necromance/cardinal-engine';
import { GameSave } from './GameSaveStore.js';
const ores = [
  ['黒鉄の欠片', '神代黒曜の純結晶'], ['水銀の砂鉄', '龍涙の純結晶'], ['琥珀の樹液石', '世界樹の純結晶'], ['赤熱の熔鉱石', '獄炎核の純結晶'], ['白銀の氷鉄鉱', '絶対零度の純結晶'], ['帯電の雷鉄石', '天雷核の純結晶'], ['冥府の骸骨石', '鎮魂の純結晶'], ['虹彩の硝子鉱', '鏡面核の純結晶'], ['重力の黒星石', '星蝕の純結晶'], ['紅玉の聖鉄鉱', '終焉神話の純結晶']
];
export class CardinalTextContextBuilder {
  public static buildSnapshot(save: GameSave): TextContextVariables {
    const floor = save.profile.currentActiveFloor, biome = savedFloorEcosystem(save).context, inv = save.inventory;
    const boss = savedFloorEcosystem(save).monsters[7];
    return { player_name: save.profile.playerName, player_weapon: `${inv.playerEquippedWeapon.name}+${inv.playerEquippedWeapon.plusLevel}`, player_weapon_type: WEAPON_ROTATION_TABLE.find(w => w.code === inv.playerEquippedWeapon.weaponType)!.nameJp,
      ally_dps: inv.allies[0].actor.name, ally_dps_weapon: `${inv.allies[0].equippedWeapon.name}+${inv.allies[0].equippedWeapon.plusLevel}`, ally_tank: inv.allies[1].actor.name, ally_tank_weapon: `${inv.allies[1].equippedWeapon.name}+${inv.allies[1].equippedWeapon.plusLevel}`, ally_heal: inv.allies[2].actor.name,
      floor, tier_theme: biome.theme, boss_name: boss.name, gimmick_name: biome.gimmick.name, sub_dungeon_name: biome.spots.subDungeon, unique_weapon: CardinalUniqueGenerator.getFloorUniqueManifest(floor).displayName, tier_low_ore: ores[biome.tier - 1][0], tier_high_ore: ores[biome.tier - 1][1] };
  }
}
