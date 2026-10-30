import type {BattleViewActor,BattleViewState} from '@necromance/core-runtime';

/** Coordinates belong to the presentation, not to combat range or CTB. */
export function battleLayout(height:number){const ground=height-345;return{ground,horizon:Math.round(height*.265),enemyX:297,enemyY:Math.max(338,165+(ground-165)*.46)};}
export function battlePosition(state:BattleViewState,actor:BattleViewActor,height=760):[number,number]{
 const group=state.party.filter(a=>a.front===actor.front),index=group.findIndex(a=>a.id===actor.id),{ground}=battleLayout(height);
 if(height<740){const lanes:readonly [number,number][]=actor.front?[[108,330],[192,330],[140,300],[222,330]]:[[54,330],[44,272],[55,300],[45,235]];return lanes[index%lanes.length];}
 const lanes:readonly [number,number][]=actor.front?[[112,ground-70],[185,ground-25],[137,ground-120],[225,ground]]:[[48,ground],[45,ground-155],[58,ground-80],[60,ground-210]];
 const [x,y]=lanes[index%lanes.length];return [x,y];
}

/** A portrait stage, regenerated from seed and viewport without consuming combat RNG. */
export function battleStage(seed:number,floor:number,height=760){
 const canvas=new OffscreenCanvas(384,height),c=canvas.getContext('2d')!,{horizon}=battleLayout(height);c.imageSmoothingEnabled=false;
 const atmosphere=c.createLinearGradient(0,0,0,height);atmosphere.addColorStop(0,'#0e1927');atmosphere.addColorStop(.3,'#32454c');atmosphere.addColorStop(1,'#102331');c.fillStyle=atmosphere;c.fillRect(0,0,384,height);
 // The far wall has one large vault instead of repeating a dashboard-sized backdrop.
 const blocks=24;for(let row=0;row<Math.ceil(horizon/blocks);row++)for(let col=-1;col<8;col++){const x=col*62+(row%2?31:0),y=row*blocks,hash=(seed+row*137+(col+7)*719+floor*17)>>>0;c.fillStyle=['#253844','#263b44','#283e46','#2c4148'][hash%4];c.fillRect(x+1,y+1,60,22);c.fillStyle='#90a99d0e';c.fillRect(x+2,y+2,57,1);}
 for(const [x,w,top]of [[-24,86,78],[108,168,43],[322,86,78]]){c.fillStyle='#081825';c.beginPath();c.moveTo(x,horizon);c.lineTo(x,top+55);c.quadraticCurveTo(x+w/2,top-27,x+w,top+55);c.lineTo(x+w,horizon);c.closePath();c.fill();c.strokeStyle='#475a58';c.lineWidth=8;c.stroke();c.strokeStyle='#9ea98a30';c.lineWidth=1;c.stroke();const mist=c.createLinearGradient(0,top,0,horizon);mist.addColorStop(0,'#26424b30');mist.addColorStop(1,'#759c9f66');c.fillStyle=mist;c.fill();for(let post=1;post<4;post++){c.fillStyle='#102936';c.fillRect(x+w*post/4-2,top+55,4,horizon-top-55);c.fillStyle='#78928b30';c.fillRect(x+w*post/4-2,top+56,1,horizon-top-57);}}
 for(const x of [78,297]){c.fillStyle='#1b303d';c.fillRect(x-9,0,17,horizon);c.fillStyle='#5b6d612a';c.fillRect(x-8,0,3,horizon-3);c.fillStyle='#0b1d2c77';c.fillRect(x+4,0,6,horizon);c.fillStyle='#3c514f';c.fillRect(x-14,horizon-12,27,8);}
 // Engraved crest and hanging cloth give the hall a deliberate visual identity.
 c.strokeStyle='#bdb48a45';c.lineWidth=1;c.beginPath();c.arc(192,93,19,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(192,78);c.lineTo(201,93);c.lineTo(192,108);c.lineTo(183,93);c.closePath();c.stroke();c.fillStyle='#c9bf8b66';c.fillRect(191,89,2,8);
 for(const x of [93,282]){c.fillStyle='#443635';c.beginPath();c.moveTo(x-8,57);c.lineTo(x+8,57);c.lineTo(x+8,horizon-30);c.lineTo(x,horizon-21);c.lineTo(x-8,horizon-30);c.closePath();c.fill();c.fillStyle='#b7a47a33';c.fillRect(x-5,61,1,horizon-92);c.fillRect(x+4,61,1,horizon-92);c.fillStyle='#ae946077';c.fillRect(x-10,54,20,3);}
 const farMist=c.createLinearGradient(0,horizon-90,0,horizon+15);farMist.addColorStop(0,'#9ac4c000');farMist.addColorStop(1,'#9ac4c032');c.fillStyle=farMist;c.fillRect(0,horizon-90,384,110);
 const ground=c.createLinearGradient(0,horizon,0,height);ground.addColorStop(0,'#3b5153');ground.addColorStop(.34,'#30454a');ground.addColorStop(1,'#122b3b');c.fillStyle=ground;c.fillRect(0,horizon,384,height-horizon);c.fillStyle='#071b27';c.fillRect(0,horizon,384,4);c.fillStyle='#bdc9a532';c.fillRect(0,horizon+5,384,1);
 c.strokeStyle='#a8b7a216';c.lineWidth=1;for(const end of [-680,-360,-70,150,390,670,1000]){c.beginPath();c.moveTo(231+(end-231)*.02,horizon+5);c.lineTo(end,height);c.stroke();}for(const part of [.03,.08,.16,.28,.44,.65,.9]){const y=Math.round(horizon+(height-horizon)*part);c.fillStyle='#9baa9920';c.fillRect(0,y,384,1);c.fillStyle='#0a1e2b33';c.fillRect(0,y+1,384,2);}
 const sealY=horizon+(height-horizon)*.42;c.strokeStyle='#c8bd8d25';c.beginPath();c.ellipse(205,sealY,143,78,0,0,Math.PI*2);c.stroke();c.beginPath();c.ellipse(205,sealY,132,71,0,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(205,sealY-66);c.lineTo(278,sealY);c.lineTo(205,sealY+66);c.lineTo(132,sealY);c.closePath();c.stroke();
 for(const x of [33,350]){const y=horizon-72,glow=c.createRadialGradient(x,y,3,x,y,93);glow.addColorStop(0,'#e3bf7855');glow.addColorStop(.25,'#bb934629');glow.addColorStop(1,'#bb934600');c.fillStyle=glow;c.fillRect(x-93,y-93,186,186);c.fillStyle='#12242c';c.fillRect(x-5,y+11,10,17);c.fillStyle='#a39363';c.fillRect(x-8,y+9,16,3);c.fillStyle='#b59b61';c.fillRect(x-4,y-3,8,12);c.fillStyle='#e9ce83';c.fillRect(x-2,y-9,4,15);c.fillStyle='#fff0b0';c.fillRect(x-1,y-5,2,9);}
 const floorLight=c.createRadialGradient(172,sealY-22,23,190,sealY,240);floorLight.addColorStop(0,'#d6ca9033');floorLight.addColorStop(1,'#d6ca9000');c.fillStyle=floorLight;c.fillRect(0,horizon,384,height-horizon);
 // Quiet etched hatch marks give the stone texture without hiding character outlines.
 for(let n=0;n<48;n++){const x=(seed+n*131+floor*19)%384,y=horizon+((seed>>>8)+n*79)%Math.max(1,height-horizon);c.fillStyle='#bdd1bb0b';c.fillRect(x,y,5+(n%4)*3,1);}
 const vignette=c.createRadialGradient(205,height*.45,65,192,height*.45,height*.7);vignette.addColorStop(0,'#05152100');vignette.addColorStop(1,'#051521bb');c.fillStyle=vignette;c.fillRect(0,0,384,height);
 return canvas;
}
