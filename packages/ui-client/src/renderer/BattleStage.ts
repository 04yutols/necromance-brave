import type {BattleViewActor,BattleViewState} from '@necromance/core-runtime';

/** Cosmetic coordinates only: formation, stats and turn order remain owned by CTB. */
export function battlePosition(state:BattleViewState,actor:BattleViewActor):[number,number]{
 const group=state.party.filter(a=>a.front===actor.front),index=group.findIndex(a=>a.id===actor.id);
 const lanes:readonly [number,number][]=actor.front?[[146,185],[112,103],[167,147],[125,182]]:[[53,182],[40,100],[35,148],[53,180]];
 return [...lanes[index%lanes.length]];
}

/** A deterministic stone hall, kept separate from the character/effect layers. */
export function battleStage(seed:number,floor:number){
 const canvas=new OffscreenCanvas(384,192),c=canvas.getContext('2d')!;c.imageSmoothingEnabled=false;c.scale(1,.75);
 const wall=c.createLinearGradient(0,0,0,256);wall.addColorStop(0,'#101a20');wall.addColorStop(.48,'#263534');wall.addColorStop(1,'#142326');c.fillStyle=wall;c.fillRect(0,0,384,256);
 // Masonry stays subdued so silhouettes and blade effects carry the strongest contrast.
 for(let row=0;row<5;row++)for(let col=-1;col<8;col++){const x=col*58+(row%2?29:0),y=row*22,hash=((row+1)*271+(col+5)*137+seed+floor*19)>>>0;c.fillStyle=['#263331','#263335','#202d30','#223235'][hash%4];c.fillRect(x+1,y+1,56,20);c.fillStyle='#122025';c.fillRect(x,y+21,58,1);c.fillStyle='#3d484025';c.fillRect(x+2,y+2,54,1);}
 for(const x of [29,161,293]){
  c.fillStyle='#0b151c';c.beginPath();c.moveTo(x,122);c.lineTo(x,52);c.quadraticCurveTo(x+29,6,x+58,52);c.lineTo(x+58,122);c.closePath();c.fill();
  c.strokeStyle='#43514a';c.lineWidth=7;c.stroke();c.strokeStyle='#293b39';c.lineWidth=3;c.stroke();c.strokeStyle='#71806b30';c.lineWidth=1;c.beginPath();c.moveTo(x-4,122);c.lineTo(x-4,51);c.quadraticCurveTo(x+29,-2,x+62,51);c.lineTo(x+62,122);c.stroke();
  c.fillStyle='#203231';c.fillRect(x+20,46,4,76);c.fillRect(x+39,46,4,76);c.fillStyle='#384a4066';c.fillRect(x+21,47,1,75);c.fillRect(x+40,47,1,75);
 }
 for(const x of [4,129,261,374]){c.fillStyle='#35423a';c.fillRect(x-5,0,12,123);c.fillStyle='#1b2a2b';c.fillRect(x+2,0,5,123);c.fillStyle='#69735a33';c.fillRect(x-4,0,1,119);c.fillStyle='#465341';c.fillRect(x-8,112,18,7);c.fillStyle='#102024';c.fillRect(x-10,119,22,6);}
 const floorGradient=c.createLinearGradient(0,113,0,256);floorGradient.addColorStop(0,'#293a37');floorGradient.addColorStop(1,'#17272b');c.fillStyle=floorGradient;c.fillRect(0,125,384,131);
 const horizon=118,vanish=199;c.lineWidth=1;c.strokeStyle='#52605035';for(const base of [-500,-300,-100,100,300,500,700]){c.beginPath();c.moveTo(vanish+(base-vanish)*.05,horizon);c.lineTo(base,256);c.stroke();}
 for(const y of [130,139,151,168,191,222,255]){c.fillStyle='#52605236';c.fillRect(0,y,384,1);c.fillStyle='#0c1b2040';c.fillRect(0,y+1,384,1);}
 // An engraved floor medallion and two fixed braziers suggest a place, not a debug grid.
 c.strokeStyle='#87906a20';c.beginPath();c.ellipse(213,195,116,31,0,0,Math.PI*2);c.stroke();c.beginPath();c.ellipse(213,195,104,26,0,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(213,171);c.lineTo(240,195);c.lineTo(213,219);c.lineTo(186,195);c.closePath();c.stroke();
 for(const x of [16,366]){const glow=c.createRadialGradient(x,72,1,x,72,66);glow.addColorStop(0,'#d9ac6745');glow.addColorStop(.25,'#b1813920');glow.addColorStop(1,'#b1813900');c.fillStyle=glow;c.fillRect(x-66,6,132,132);c.fillStyle='#0d181c';c.fillRect(x-5,81,10,18);c.fillStyle='#8d805c';c.fillRect(x-7,80,14,3);c.fillStyle='#ab8b4e';c.fillRect(x-3,71,6,8);c.fillStyle='#e0bb70';c.fillRect(x-2,66,4,10);c.fillStyle='#f3dfaa';c.fillRect(x-1,69,2,7);}
 const vignette=c.createRadialGradient(200,168,60,192,120,240);vignette.addColorStop(0,'#06121a00');vignette.addColorStop(1,'#06121a99');c.fillStyle=vignette;c.fillRect(0,0,384,256);
 return canvas;
}
