import {deflateSync} from 'node:zlib';
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const name=Buffer.from(type),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([size,name,data,crc]);};
/** Lossless export of the actual RGBA frames, with no canvas scaling or palette conversion. */
export function encodePixelApng(width,height,frames,delayMs=32){
  if(!frames.length||frames.some(f=>f.length!==width*height*4))throw new Error('Invalid APNG frames');
  const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  const control=Buffer.alloc(8);control.writeUInt32BE(frames.length);
  const parts=[Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('acTL',control)];let sequence=0;
  for(let n=0;n<frames.length;n++){
    const frameControl=Buffer.alloc(26);frameControl.writeUInt32BE(sequence++,0);frameControl.writeUInt32BE(width,4);frameControl.writeUInt32BE(height,8);frameControl.writeUInt16BE(delayMs,20);frameControl.writeUInt16BE(1000,22);
    parts.push(chunk('fcTL',frameControl));const stride=width*4,raw=Buffer.alloc((stride+1)*height);
    for(let y=0;y<height;y++)Buffer.from(frames[n].buffer,frames[n].byteOffset+y*stride,stride).copy(raw,y*(stride+1)+1);
    const compressed=deflateSync(raw);
    if(n===0)parts.push(chunk('IDAT',compressed));else{const id=Buffer.alloc(4);id.writeUInt32BE(sequence++);parts.push(chunk('fdAT',Buffer.concat([id,compressed])));}
  }
  parts.push(chunk('IEND',Buffer.alloc(0)));return Buffer.concat(parts);
}
