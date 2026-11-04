import {renderEnemyParts,type EnemyPartAsset,type EnemyGeometry} from './EnemyPixelParts.js';
import type {ExtendedCastPose} from './EnemyExtendedCastParts.js';
/** Reuse the accepted cast load, with reactions around the four feet or two hooves. */
export function renderApexCastTransition(asset:EnemyPartAsset,p:ExtendedCastPose,tone:number){
 const {load,release,hurt=0,cancel=0,drag=0}=p,drake=asset.startsWith('DRAKE');
 const g:EnemyGeometry={load:load*.55,strike:0,recover:0,dx:load*2+hurt*(drake?2:3),dy:load*3+hurt*2+cancel*(drake?4:2),lean:-load*5+release*5+hurt*(drake?5:7)+cancel*(drake?10:8),head:-load*2+hurt*2,wing:-load*10+release*9,collapse:0,jaw:drake?load:0,cast:drake?0:load*(1-cancel*.7),castHurt:hurt,castCancel:cancel,castDrag:drag};
 return renderEnemyParts(asset,g,tone);
}
