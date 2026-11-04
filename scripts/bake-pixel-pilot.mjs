import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const require = createRequire(new URL('../packages/ui-client/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const root = 'docs/design/pixel-pilot';
const sources = await Promise.all(['hero', 'weapons'].map(async name => {
  const bytes = await readFile(`${root}/sources/${name}.png`);
  return { name, sha256: createHash('sha256').update(bytes).digest('hex'), url: `data:image/png;base64,${bytes.toString('base64')}` };
}));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const catalog = await page.evaluate(async sources => {
    const images = await Promise.all(sources.map(async source => { const im = new Image(); im.src = source.url; await im.decode(); return im; }));
    const rgba = [], poses = ['IDLE', 'WINDUP', 'STRIKE', 'RECOVER', 'GUARD', 'HURT'];
    // Source-space grip coordinates are manually reviewed, not guessed at runtime.
    const grips = [[374, 374], [623, 195], [1493, 277], [429, 833], [914, 815], [1474, 795]];
    const rotations = [[928,433], [587,-839], [178,1008], [512,887], [928,433], [724,724]];
    const bodies = {}, weapons = {};
    const extract = (im, box, scale) => {
      const c = new OffscreenCanvas(box[2], box[3]), ctx = c.getContext('2d');
      ctx.drawImage(im, -box[0], -box[1]);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let left = c.width, right = 0, top = c.height, bottom = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] >= 128) { left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y); }
      const width = Math.round((right-left+1)*scale), height = Math.round((bottom-top+1)*scale), colors = [];
      for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const sx=left+Math.min(right-left,Math.floor((x+.5)*(right-left+1)/width)), sy=top+Math.min(bottom-top,Math.floor((y+.5)*(bottom-top+1)/height));
        const i=(sy*c.width+sx)*4;colors.push(d[i+3]>=128?[d[i],d[i+1],d[i+2],255]:[0,0,0,0]);
      }
      return {width,height,colors,left:left+box[0],top:top+box[1]};
    };
    for(let i=0;i<6;i++) {
      const layer=extract(images[0],[i%3*512,Math.floor(i/3)*512,512,512],.225);
      const x=104-Math.round(layer.width/2), y=176-layer.height;
      const gx=Math.round((grips[i][0]-layer.left)*.225),gy=Math.round((grips[i][1]-layer.top)*.225);
      bodies[poses[i]]={width:layer.width,height:layer.height,x,y,grip:[x+gx,y+gy],hand:[Math.max(0,Math.min(layer.width-10,gx-5)),Math.max(0,Math.min(layer.height-10,gy-5)),10,10],rotation:rotations[i],pixels:[]};
      rgba.push([bodies[poses[i]],layer.colors]);
    }
    const boxes=[[160,0,310,845],[580,0,500,845],[1160,0,680,845]], pivots=[[312,620],[833,585],[1330,585]];
    for(const [i,type] of ['SWORD_1H','AXE_2H','SCYTHE'].entries()) {
      const scale=.13, layer=extract(images[1],boxes[i],scale);
      weapons[type]={width:layer.width,height:layer.height,pivot:[Math.round((pivots[i][0]-layer.left)*scale),Math.round((pivots[i][1]-layer.top)*scale)],pixels:[]};
      rgba.push([weapons[type],layer.colors]);
    }
    const freq=new Map();
    for(const [,colors] of rgba) for(const [r,g,b,a] of colors) if(a) {const key=[r>>3,g>>3,b>>3].join(',');freq.set(key,(freq.get(key)||0)+1);}
    const palette=[[0,0,0,0],...Array.from(freq).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en')).slice(0,191).map(([key])=>[...key.split(',').map(v=>Number(v)*8+4),255])];
    const cache=new Map();
    for(const [layer,colors] of rgba) layer.pixels=colors.map(([r,g,b,a])=>{
      if(!a)return 0;const key=[r,g,b].join(',');if(cache.has(key))return cache.get(key);
      let best=1,distance=Infinity;for(let i=1;i<palette.length;i++){const c=palette[i],d=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2;if(d<distance){distance=d;best=i;}}
      cache.set(key,best);return best;
    });
    return {version:'pixel-assets-1',width:224,height:192,ground:176,palette,bodies,weapons};
  }, sources);
  await mkdir('packages/ui-client/public/pixel-pilot',{recursive:true});
  const json=JSON.stringify(catalog)+'\n';
  const manifest=JSON.stringify({version:'pixel-assets-1',alphaThreshold:128,bodyScale:.225,weaponScale:.13,sourceHashes:Object.fromEntries(sources.map(s=>[s.name,s.sha256])),catalogFileSha256:createHash('sha256').update(json).digest('hex')},null,2)+'\n';
  if(process.argv.includes('--check')){
    if(await readFile('packages/ui-client/public/pixel-pilot/catalog.json','utf8')!==json || await readFile(`${root}/BAKE.json`,'utf8')!==manifest)throw new Error('Pixel bake differs from committed assets');
  }else{
    await writeFile('packages/ui-client/public/pixel-pilot/catalog.json',json);
    await writeFile(`${root}/BAKE.json`,manifest);
  }
  console.log(JSON.stringify({checked:process.argv.includes('--check'),palette:catalog.palette.length,bytes:json.length,poses:Object.keys(catalog.bodies),weapons:Object.keys(catalog.weapons)}));
} finally { await browser.close(); }
