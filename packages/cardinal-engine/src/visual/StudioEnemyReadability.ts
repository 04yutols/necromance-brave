import type {SwordPoint} from './SwordMath.js';

/** Reviewed landmarks in the original 256 x 224 studio canvas. Artwork is unchanged. */
export const STUDIO_ENEMY_FACE_VERSION='studio-enemy-face-1';
const FACES:Readonly<Record<string,readonly[number,number]>>={SLIME:[108,187],WOLF:[103,151],GOLEM:[132,104]};
export function studioEnemyFaceAnchor(asset:string):SwordPoint|undefined{
 const point=Object.hasOwn(FACES,asset)?FACES[asset]:undefined;
 return point?[...point]:undefined;
}
export function studioEnemyReadabilityBrief(){return{version:STUDIO_ENEMY_FACE_VERSION,canvas:[256,224],anchors:structuredClone(FACES),contract:'Protect damage text around the reviewed face center. Project through the same reaction, offset and scale as the artwork. Keep impact effects at the real contact.'};}
