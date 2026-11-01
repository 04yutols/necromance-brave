import type {BattleEnvironmentRecipe} from '@necromance/cardinal-engine';

type Context=OffscreenCanvasRenderingContext2D;
type Point=readonly[number,number];
function polygon(c:Context,points:readonly Point[],color:string){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(Math.round(x),Math.round(y)):c.moveTo(Math.round(x),Math.round(y)));c.closePath();c.fill();}
function arch(c:Context,x:number,crown:number,width:number,bottom:number,color:string){
 const radius=width/2,cy=crown+radius,points:Point[]=[[x-radius,bottom]];
 for(let i=0;i<=20;i++){const a=Math.PI+i*Math.PI/20;points.push([x+Math.cos(a)*radius,cy+Math.sin(a)*radius]);}
 points.push([x+radius,bottom]);polygon(c,points,color);
}

/** Replays a frozen material recipe. Projection does not change the accepted combat composition. */
export function battleStage(r:BattleEnvironmentRecipe,height:number,horizon:number){
 const art=new OffscreenCanvas(192,Math.ceil(height/2)),c=art.getContext('2d')!,p=r.palette,sy=horizon/270;
 c.scale(.5,.5);c.imageSmoothingEnabled=false;c.fillStyle=p.void;c.fillRect(0,0,384,height);
 c.save();c.scale(1,sy);
 for(const stone of r.wall){
  const{x,y,width:w,height:h,chip,tone,grain:g}=stone;
  polygon(c,[[x+2+chip,y+1],[x+w-2,y+1],[x+w-1,y+h-3],[x+w-chip,y+h-1],[x+2,y+h-1]],p.wall[tone]);
  c.globalAlpha=.28;c.fillStyle=p.edge;c.fillRect(x+4+chip,y+2,w*.48,1);c.globalAlpha=.12;c.fillStyle=p.wear;c.fillRect(x+w*g[0],y+h*g[1],w*g[2],1);c.globalAlpha=1;
  if(chip===5){c.fillStyle=p.mortar;c.fillRect(x+w-5,y+h-6,4,2);}
 }
 // A thick ring and a dark return reveal the depth of the central doorway.
 const{center:x,width:w,crown}=r.arch,cy=crown+w/2;
 arch(c,x+6,crown+5,w+26,270,'#111c20');arch(c,x,crown-9,w+28,270,p.mortar);
 for(let i=0;i<13;i++){
  const a=Math.PI+i*Math.PI/13,b=Math.PI+(i+1)*Math.PI/13-.012,outer=w/2+14,inner=w/2-1;
  polygon(c,[[x+Math.cos(a)*outer,cy+Math.sin(a)*outer],[x+Math.cos(b)*outer,cy+Math.sin(b)*outer],[x+Math.cos(b)*inner,cy+Math.sin(b)*inner],[x+Math.cos(a)*inner,cy+Math.sin(a)*inner]],p.wall[(i+1)%4]);
 }
 for(const side of [-1,1])for(let y=cy;y<270;y+=29){c.fillStyle=p.wall[(Math.floor(y/29)+2)%4];c.fillRect(x+side*w/2-(side<0?14:0),y+1,14,27);c.fillStyle='#67726a30';c.fillRect(x+side*w/2-(side<0?13:0),y+2,2,24);}
 arch(c,x+2,crown+7,w-9,270,'#101b20');arch(c,x+6,crown+14,w-27,270,'#18262b');
 polygon(c,[[x-w/2+17,cy+14],[x-24,cy+37],[x-24,246],[x-w/2+17,270]],'#263237');
 polygon(c,[[x+w/2-13,cy+14],[x+24,cy+37],[x+24,246],[x+w/2-13,270]],'#1b292f');
 c.fillStyle='#15252c';c.fillRect(x-24,cy+37,48,247-cy-37);c.fillStyle='#31414755';c.fillRect(x-23,cy+39,2,245-cy-39);
 polygon(c,[[x-24,245],[x+24,245],[x+w/2-13,270],[x-w/2+17,270]],'#263437');
 for(let i=0;i<3;i++){const y=247+i*8,half=28+i*13;c.fillStyle='#43514b55';c.fillRect(x-half,y,half*2,1);c.fillStyle='#121f2588';c.fillRect(x-half,y+2,half*2,2);}
 for(const side of [-1,1]){
  const bx=x+side*(w/2+31),top=62,base=231;
  polygon(c,[[bx-9,top],[bx+9,top],[bx+8,base-6],[bx+3,base-3],[bx,base-8],[bx-4,base],[bx-9,base-5]],p.cloth);
  c.fillStyle='#221f22';c.fillRect(bx+5,top+4,2,base-top-8);c.fillStyle='#9c806344';c.fillRect(bx-7,top+5,1,base-top-18);c.fillStyle='#73614a';c.fillRect(bx-12,top-3,24,3);
 }
 for(const px of r.pillars){
  c.fillStyle='#142025';c.fillRect(px-22,0,47,270);
  for(let y=-16;y<254;y+=47){
   polygon(c,[[px-17,y],[px+12,y],[px+17,y+4],[px+17,y+45],[px-18,y+45]],p.wall[1]);
   c.fillStyle=p.edge;c.globalAlpha=.45;c.fillRect(px-16,y+2,2,41);c.globalAlpha=1;c.fillStyle='#1c292d';c.fillRect(px+10,y+3,7,42);
  }
  polygon(c,[[px-22,249],[px+22,249],[px+27,259],[px+27,270],[px-27,270],[px-27,259]],p.wall[2]);c.fillStyle=p.edge;c.globalAlpha=.45;c.fillRect(px-22,250,44,2);c.globalAlpha=1;
 }
 // Light is confined to the architecture. Bodies keep their authored pixel palettes.
 for(const lx of r.lamps){
  const ly=211,glow=c.createRadialGradient(lx,ly,2,lx,ly,72);glow.addColorStop(0,'#d7a35a55');glow.addColorStop(.35,'#b5853c24');glow.addColorStop(1,'#b5853c00');c.fillStyle=glow;c.fillRect(lx-72,ly-72,144,144);
  c.fillStyle='#111b20';c.fillRect(lx-5,ly-4,10,31);c.fillStyle='#596052';c.fillRect(lx-3,ly+2,3,21);c.fillStyle='#192326';c.fillRect(lx-10,ly+8,20,4);c.fillStyle='#887350';c.fillRect(lx-8,ly+7,16,2);
  polygon(c,[[lx-5,ly+6],[lx-5,ly-2],[lx-2,ly-9],[lx,ly-6],[lx+2,ly-14],[lx+5,ly-4],[lx+4,ly+6]],p.light);polygon(c,[[lx-2,ly+5],[lx-1,ly-5],[lx+2,ly-2],[lx+2,ly+5]],'#efdb9f');
 }
 c.globalAlpha=.23;c.fillStyle=p.moss;for(const px of r.pillars){c.fillRect(px-23,264,17,4);c.fillRect(px-17,261,7,3);c.fillRect(px+14,266,10,3);}c.globalAlpha=1;
 c.restore();
 c.fillStyle=p.floorMortar;c.fillRect(0,horizon,384,height-horizon);
 const depth=[0,.025,.065,.12,.2,.31,.46,.65,.88,1.22],project=(u:number,v:number):Point=>[192+(u-192)*(.12+v*1.08),horizon+(height-horizon)*v];
 for(const stone of r.paving){
  const a=depth[stone.row],b=depth[stone.row+1],left=stone.column*120+(stone.row%2?60:0),tl=project(left,a),tr=project(left+120,a),bl=project(left,b),br=project(left+120,b);
  if(Math.max(tr[0],br[0])<0||Math.min(tl[0],bl[0])>384)continue;
  const gap=.35+stone.row*.04,cut=stone.chip*.35;
  polygon(c,[[tl[0]+gap,tl[1]+gap],[tr[0]-gap,tr[1]+gap],[br[0]-gap,br[1]-gap-cut],[br[0]-gap-cut,br[1]-gap],[bl[0]+gap,bl[1]-gap]],p.floor[stone.tone]);
  c.globalAlpha=.22;c.fillStyle=p.edge;c.fillRect(tl[0]+gap+1,tl[1]+gap+1,(tr[0]-tl[0])*.35,1);c.globalAlpha=1;
  const [gx,gy,gw]=stone.grain,point=project(left+120*gx,a+(b-a)*gy),quiet=point[0]>30&&point[0]<354&&point[1]<height*.73;
  c.globalAlpha=quiet?.055:.16;c.fillStyle=p.wear;c.fillRect(point[0],point[1],(br[0]-bl[0])*gw,1);c.globalAlpha=1;
  if(!quiet&&stone.chip>3){c.strokeStyle='#18272b88';c.lineWidth=1;c.beginPath();c.moveTo(point[0],point[1]);c.lineTo(point[0]+6,point[1]+3);c.lineTo(point[0]+4,point[1]+6);c.stroke();}
 }
 // Broad light pools and occlusion replace the wire grid and the oversized floor seal.
 const floorLight=c.createRadialGradient(155,horizon+75,10,184,horizon+110,240);floorLight.addColorStop(0,r.light.color+Math.round(r.light.strength*180).toString(16).padStart(2,'0'));floorLight.addColorStop(1,r.light.color+'00');c.fillStyle=floorLight;c.fillRect(0,horizon,384,height-horizon);
 const foot=c.createLinearGradient(0,horizon,0,horizon+45);foot.addColorStop(0,'#0b161d80');foot.addColorStop(1,'#0b161d00');c.fillStyle=foot;c.fillRect(0,horizon,384,45);
 const falloff=c.createLinearGradient(0,horizon,0,height);falloff.addColorStop(0,'#101f2600');falloff.addColorStop(.6,'#0e1a2422');falloff.addColorStop(1,'#0a142077');c.fillStyle=falloff;c.fillRect(0,horizon,384,height-horizon);
 const vignette=c.createRadialGradient(194,height*.46,90,192,height*.46,Math.max(310,height*.65));vignette.addColorStop(0,'#07121b00');vignette.addColorStop(1,'#07121b99');c.fillStyle=vignette;c.fillRect(0,0,384,height);
 const output=new OffscreenCanvas(384,height),ctx=output.getContext('2d')!;ctx.imageSmoothingEnabled=false;ctx.drawImage(art,0,0,384,art.height*2);return output;
}
