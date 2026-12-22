import { getRegisteredDefinitionEncounter, getRegisteredRegionArea } from '@necromance/cardinal-engine';
import { getNecromanceOpeningBoard, type NecromanceSave } from '@necromance/core-runtime';
import { gameAudio, type MusicScene } from './GameAudio.js';

export function openingMusic(save: NecromanceSave, battle: boolean): MusicScene {
  if (!battle) {
    const board = getNecromanceOpeningBoard(save);
    const entry = board && getRegisteredRegionArea(board.areaId);
    const door = entry?.area.depthBoss;
    if (door && (board?.current === door.tileId || board?.next.includes(door.tileId))) return 'exploreDepth';
    return entry?.skeleton.kind === 'REGION_BOSS' || board?.areaId === 'EXECUTION_HALL' ? 'exploreRegion' : 'explore';
  }
  const id = save.combat && save.story?.encounters[save.combat.encounterId]?.definitionId;
  return id ? battleMusic(id) : 'battle';
}

export function battleMusic(id: string): MusicScene {
  const area = getRegisteredDefinitionEncounter(id)?.area;
  if (area?.depthBoss?.encounterId === id) return 'battleDepth';
  if (id === 'ENC_EXECUTION_HALL_BOSS') return 'battleRegion';
  if (area?.boss.encounterId === id) {
    return getRegisteredRegionArea(area.areaId)?.skeleton.kind === 'REGION_BOSS' ? 'battleRegion' : 'battleArea';
  }
  return legacyBosses.has(id) ? 'battleArea' : 'battle';
}

const legacyBosses = new Set([
  'NBO_ENCOUNTER_GUARDIAN', 'NBO_ENCOUNTER_SLUICE_BOSS', 'NBO_ENCOUNTER_GUARDHOUSE_BOSS',
  'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS', 'ENC_BARRACKS_BOSS', 'ENC_OSSUARY_BOSS',
]);

const labels = { master: '全体', bgm: 'BGM', se: 'SE' } as const;
export function audioControls() {
  const settings = gameAudio.settings;
  return (Object.keys(labels) as Array<keyof typeof labels>).map(channel =>
    `<label class="nc-session-motion">${labels[channel]}音量
      <input type="range" min="0" max="100" data-volume="${channel}" value="${settings[channel]}">
    </label>`).join('') +
    `<label style="display:flex;align-items:center;gap:8px;margin:8px 0"><input type="checkbox" data-mute ${settings.muted ? 'checked' : ''}> ミュート</label>`;
}

export function bindAudioControls(sheet: HTMLElement) {
  sheet.addEventListener('input', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if ('mute' in input.dataset) gameAudio.update({ muted: input.checked });
    const channel = input.dataset.volume;
    if (channel && Object.hasOwn(labels, channel)) gameAudio.update({ [channel]: input.valueAsNumber });
  });
}
