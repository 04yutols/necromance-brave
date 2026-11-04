import {test,expect} from '@playwright/test';
import {CardinalSwordSkillRules as Skills} from '@necromance/cardinal-engine';
import {skillEffects,skillTarget,skillAffinity,battleLog} from '../src/BattleText.js';

test('all supported skill catalogs have Japanese targets, attributes and effect explanations',()=>{
 for(const version of ['1.0.0',Skills.version])for(const skill of Skills.all(version)){
  const copy=[skillTarget(skill),skillAffinity(skill).label,...skillEffects(skill)].join(' ');
  expect(copy,skill.skillId).toMatch(/[ぁ-んァ-ヶ一-龯]/);
  expect(copy,skill.skillId).not.toMatch(/undefined|NaN|SINGLE_|ALL_|ATK|DEF|AGI|EVA|RES|Bps|Combo|Multiplier|AIL_/);
  expect(skillEffects(skill).length,skill.skillId).toBeGreaterThan(0);
 }
});

test('effect explanations distinguish actual recipient, trigger and defense mechanics',()=>{
 const text=(id:string)=>skillEffects(Skills.find(id)!).join('');
 expect(text('SK_DAG_04')).toContain('仲間1人のSPを10回復');expect(text('SK_DAG_04')).not.toContain('全員');
 expect(text('SK_SW1_05')).toContain('敵の防御力を25%無視');expect(text('SK_SW1_05')).not.toContain('軽減を無視');
 expect(text('SK_AXE_09')).toContain('防御によるダメージ軽減を無視');expect(text('SK_AXE_09')).not.toContain('防御力');
 expect(text('SK_KAT_07')).toContain('受け流しの強化効果がある間');expect(text('SK_KAT_07')).not.toContain('敵が受け流し');
 expect(text('SK_RAP_12')).toContain('後衛・体勢崩れ・麻痺・凍結の敵');
 expect(text('SK_SW1_04')).toContain('準備している敵の体幹');expect(text('SK_SW1_04')).not.toContain('必ず');
});

test('known log templates read naturally while names and unfamiliar messages remain intact',()=>{
 expect(battleLog('敵が体幹BREAK')).toBe('敵の体勢を崩した！');
 expect(battleLog('DPSのジャストパリィ')).toBe('DPSが受け流しに成功！');
 expect(battleLog('HEALがスイッチ突進')).toBe('HEALが交代して攻撃！');
 expect(battleLog('強打 予兆5c')).toBe('敵が「強打」を準備。発動まで5カウント。');
 expect(battleLog('攻撃：TANKに123')).toBe('攻撃。TANKに123ダメージ。');
 expect(battleLog('DPSがBREAKを習得')).toBe('DPSがBREAKを習得');
});
