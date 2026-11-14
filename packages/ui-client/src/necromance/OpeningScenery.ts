import {hasOpeningRuntime,getNecromanceOpeningProgress,projectNecromanceCampaign} from '@necromance/core-runtime';
import type {NecromanceSave} from '@necromance/core-runtime';
import {uiEscape as esc} from '../UIPrimitives.js';
import {ProceduralWeaponAndPaperDollRenderer as Art} from '../renderer/ProceduralWeaponAndPaperDollRenderer.js';
import {heroAppearance} from './HeroSwordPlayback.js';

export type SceneTheme='outpost'|'camp'|'ruins'|'vault'|'city'|'ridge'|'fort'|'temple'|'basin'|'forest'|'castle'|'throne';
/** Only current, already displayed location selects scenery. It reveals no future event. */
export function openingScene(save:NecromanceSave):SceneTheme {
  if(save.campaign?.active){
    const c=projectNecromanceCampaign(save);
    if(save.expedition.location==='SAFE')return 'camp';
    return ({CH01:'ruins',CH02:'city',CH03:'ridge',CH04:'fort',CH05:'temple',CH06:'basin',CH07:'fort',CH08:'forest',CH09:'castle',CH10:'castle',CH11:'castle',CH12:'throne',EX:'throne'} as Record<string,SceneTheme>)[c.chapterId]??'ruins';
  }
  if(!hasOpeningRuntime(save))return 'vault';
  const p=getNecromanceOpeningProgress(save);
  return p.location.id==='B0'?'outpost':p.location.safe?'camp':p.location.id.startsWith('D1_SIDE')?'vault':'ruins';
}
const tones:Record<SceneTheme,readonly[string,string,string]>={
  outpost:['#172d31','#3d5555','#e7ba73'],camp:['#162c2c','#405f54','#d6ac6d'],ruins:['#22252c','#5b5961','#c4a683'],vault:['#182430','#475c73','#8bbbc7'],
  city:['#1d2837','#556578','#a2c6d5'],ridge:['#26303c','#647284','#d1c9ae'],fort:['#292733','#66606d','#b38b6a'],temple:['#242e39','#71848b','#b2c9c6'],
  basin:['#302a29','#796552','#d2b580'],forest:['#172c2b','#3e6857','#a0c6a1'],castle:['#30232b','#6a475b','#ce986e'],throne:['#332029','#795061','#e1a36f'],
};
export function scenerySvg(theme:SceneTheme) {
  const [sky,stone,light]=tones[theme];
  const camp=theme==='outpost'||theme==='camp';
  const roots=theme==='forest';
  const distant=theme==='ridge'||theme==='basin';
  const towers=[['castle','fort','throne'].includes(theme)?32:72,196,288];
  const architecture=camp?`<path d="M15 104V61l58-27 56 27v43M9 62h126M30 104V70h36v34M87 104V72h25v32"/><path d="M212 104V69l48-30 48 30v35M209 69h102M235 104V75h49v29"/>`:
    roots?`<path d="M30 0q35 58 6 109M66 0Q41 57 82 112M249 0q-8 71 34 112M302 0q-41 63-15 116M0 53q65 9 100 52M340 38q-59 33-83 73"/>`:
    distant?`<path d="M0 84l47-52 29 25 34-40 43 56 38-31 36 29 51-56 62 69V112H0Z"/>`:
    towers.map((x,i)=>`<path d="M${x} 111V${29+i*9}h33v${82-i*9}M${x-3} ${29+i*9}h39M${x+9} 65V48h15v17"/>`).join('')+`<path d="M124 109V65q0-31 35-31t35 31v44M135 109V65q0-20 24-20t24 20v44"/>`;
  return `<svg class="nc-scenery-svg" viewBox="0 0 340 144" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="340" height="144" fill="${sky}"/><path d="M0 33l44-19 25 23 42-13 47 17 54-27 55 22 40-18 33 23v70H0Z" fill="${stone}" opacity=".2"/>
    <g fill="${sky}" stroke="${stone}" stroke-width="3" stroke-linejoin="round">${architecture}</g>
    <path d="M0 110h340v34H0Z" fill="#152023"/><g fill="none" stroke="${stone}" opacity=".6"><path d="M0 116h340M0 133h340M155 109l-45 35M183 109l50 35M56 117l-29 16M278 117l29 16"/></g>
    <g fill="${light}"><path d="M20 78h8v12h-8zM311 78h8v12h-8z"/><path d="M20 90h8l-4 5zM311 90h8l-4 5z"/></g>
    <g stroke="${light}" opacity=".13" stroke-width="17"><path d="M24 78v30M315 78v30"/></g>
    ${camp?`<path d="M148 113l19-16 20 16z" fill="${stone}"/><path d="M164 112l4-16 7 16z" fill="${light}"/>`:''}
  </svg>`;
}
export function sceneryBanner(save:NecromanceSave,compact=false) {
  if(compact)return '';
  const theme=openingScene(save);
  return `<div class="nc-scenery-banner" data-scene-theme="${theme}" aria-hidden="true">${scenerySvg(theme)}</div>`;
}
export function openingHeroPortrait(save:NecromanceSave) {
  const look=heroAppearance(save),{weapon,subEquipment,floor:depth}=look;
  const identity={seed:look.seed,subjectId:look.subjectId,mainItemId:look.itemId,mainRarity:look.rarity,subItemId:look.subItemId,subRarity:look.subRarity};
  const input={...look,actor:'PLAYER'};
  return `<figure class="preparation-portrait nc-hero-portrait" data-portrait-kind="loading" aria-label="主人公の姿">${Art.paperDoll(weapon,depth,'PLAYER',subEquipment,look.subFloor,identity)}<canvas data-cardinal-character data-portrait-input="${esc(JSON.stringify(input))}" width="128" height="144" aria-hidden="true"></canvas></figure>`;
}
