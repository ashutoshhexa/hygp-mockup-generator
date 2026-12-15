'use strict';

// Run from the mockup root after importing new front bundles.
const fs = require('fs');
const sharp = require('sharp');
const { readTemplate, renderFrame } = require('../mockup/node-io');

const donor = readTemplate('dog-collar-metal-front-c').layered;
const relief = donor.overlay.filter(o => o.name?.startsWith('Metal PSD stitch relief'));
const source = fs.readFileSync(donor.bin);
// Seam centres at mid-height, then visible top and bottom on the 3000px front camera.
const metal = [[1960,1510,1764], [2122,1499,1750], [2160,1495,1744]];
const plastic = [[1962,1517,1770], [2127,1505,1759], [2166,1501,1754]];
const views = {
  'cat-collar-metal-front': metal,
  'cat-collar-metal-front-a': metal,
  'cat-collar-breakaway-front': [[1965,1525,1780], [2129,1511,1765], [2167,1508,1759]],
  'cat-collar-plastic-front': plastic,
  'dog-collar-plastic-front': plastic,
  'dog-collar-metal-front-a': null,
  'dog-collar-metal-front-c': null,
};

const index = (r,x,y) => (y-r.y)*r.w+x-r.x;
const inside = (r,x,y) => x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h;

// Old solid thread geometry cut holes through the webbing. Extend the print
// coordinates and lighting across those gaps before laying down the new relief.
function repairWeb(l, bin, seams) {
  const threads = l.stack.filter(o => o.role === 'thread');
  if (!threads.length) return;
  const fabric = l.stack.filter(o => o.role === 'fabric' || o.type === 'pattern');
  const fields = [...fabric, ...l.overlay].flatMap(o => [o.alpha, o.gray, o.mask]).filter(Boolean);
  const uv = fabric.find(o => o.uv).uv;
  for (const [cx,top,bottom] of seams) {
    for (let y=top-10; y<=bottom+10; y++) {
      const xs = [];
      for (let x=cx-15; x<=cx+15; x++) {
        if (threads.some(({alpha:r}) => inside(r,x,y) && bin[r.offset+index(r,x,y)])) xs.push(x);
      }
      if (!xs.length) continue;
      const left = xs[0]-4, right = xs.at(-1)+4;
      for (let x=left+1; x<right; x++) {
        const mix = (a,b) => Math.round(a+(b-a)*(x-left)/(right-left));
        for (const r of fields) {
          if (!inside(r,left,y) || !inside(r,right,y)) continue;
          const at = n => r.offset+index(r,n,y);
          bin[at(x)] = mix(bin[at(left)],bin[at(right)]);
        }
        for (const plane of [0, uv.w*uv.h]) {
          const at = n => uv.offset+2*(plane+index(uv,n,y));
          bin.writeUInt16LE(mix(bin.readUInt16LE(at(left)),bin.readUInt16LE(at(right))),at(x));
        }
      }
    }
  }
  l.stack = l.stack.filter(o => o.role !== 'thread');
}

function addRelief(l, seams) {
  const bin = fs.readFileSync(l.bin);
  repairWeb(l, bin, seams);
  const web = l.stack.find(o => o.type === 'pattern').alpha;
  const chunks = [bin];
  let offset = bin.length;
  const box = { x: seams[0][0]-27, y: seams[2][1], w: seams[2][0]-seams[0][0]+54, h: seams[0][2]-seams[2][1]+1 };
  function pack(data) {
    const ref = { ...box, type:'u8', offset };
    chunks.push(data);
    offset += data.length;
    return ref;
  }
  for (const layer of relief) {
    const r = layer.alpha;
    const alpha = Buffer.alloc(box.w*box.h);
    seams.forEach(([cx,top,bottom],i) => {
      const center = [1912,2065,2115][i];
      for (let y=top; y<=bottom; y++) {
        const sy = 1505+Math.round(240*(y-top)/(bottom-top));
        for (let dx=-24; dx<=24; dx++) {
          const x = cx+dx, sx = center+dx;
          if (!inside(r,sx,sy) || !bin[web.offset+index(web,x,y)]) continue;
          const k = index(box,x,y);
          alpha[k] = Math.max(alpha[k],source[r.offset+index(r,sx,sy)]);
        }
      }
    });
    l.overlay.push({ ...layer, alpha:pack(alpha), gray:pack(Buffer.alloc(alpha.length,layer.mode==='screen'?255:0)) });
  }
  l.binBytes = offset;
  fs.writeFileSync(l.bin, Buffer.concat(chunks));
}

async function main() {
  const white = 'out/review-white.png';
  fs.mkdirSync('out', {recursive:true});
  await sharp({create:{width:128,height:128,channels:3,background:'white'}}).png().toFile(white);
  const shared = new Map();
  for (const [id,seams] of Object.entries(views)) {
    const t = readTemplate(id);
    if (shared.has(t.layered.bin)) Object.assign(t.layered,shared.get(t.layered.bin));
    const l = t.layered;
    if (seams && !l.overlay.some(o => o.name === relief[0].name)) {
      addRelief(l,seams);
      shared.set(l.bin,{stack:l.stack,overlay:l.overlay,binBytes:l.binBytes});
    }
    if (id === 'cat-collar-metal-front-a') t.base = 'poc/templates/'+id+'/photo-front-a.png';
    const original = await renderFrame({template:t,patternFile:white,finishBySlot:{collar:'silver'}});
    fs.writeFileSync(t.base,original);
    fs.writeFileSync('templates/'+id+'.json',JSON.stringify(t,null,2)+'\n');
    console.log(id,t.base);
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
