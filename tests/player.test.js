import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {print} from '../art.js';
import {Queue} from '../queue.js';
import {originals,renderSong} from '../music.js';
import {fileInfo,tags} from '../library.js';

test('queue handles play next, reorder, repeat, end and previous',()=>{
  const q=new Queue(['a','b','c']);
  q.enqueue('c',true);
  q.enqueue('b');
  assert.deepEqual(q.list,['a','c','b','c','b']);
  q.removeAt(2);
  assert.equal(q.advance(true),true);
  assert.equal(q.id,'c');
  q.repeat='one';q.advance(true);assert.equal(q.at,1);
  q.advance();q.advance();assert.equal(q.at,3);
  q.repeat='off';assert.equal(q.advance(true),false);
  q.repeat='all';assert.equal(q.advance(true),true);assert.equal(q.at,0);
  q.previous();assert.equal(q.id,'b');
});
test('shuffle preserves active song and restores the source order',()=>{
  const ids=['a','b','c','d'];
  const q=new Queue(ids);q.advance();q.shuffle();
  assert.equal(q.id,'b');assert.deepEqual([...q.list].sort(),ids);
  q.enqueue('e',true);q.advance();
  const copy=new Queue([...ids,'e'],JSON.parse(JSON.stringify(q)));
  copy.shuffle();
  assert.equal(copy.id,'e');assert.deepEqual(copy.list,['a','b','e','c','d']);
});
test('missing and deleted imports cannot leave an invalid queue',()=>{
  const q=new Queue(['x','y','z'],{list:['gone','y','z'],at:12});
  assert.equal(q.id,'z');q.forget('y',['x']);assert.equal(q.id,'z');
  q.forget('z',['x']);assert.equal(q.id,'x');
});
test('filename fallback and bounded ID3 text & artwork parsing',async()=>{
  const file=new File(['data'],'Artist - Sound - Mix.flac');
  assert.equal(fileInfo(file).title,'Sound - Mix');
  assert.equal(fileInfo(file).artist,'Artist');
  const frame=(name,data)=>Buffer.concat([Buffer.from(name),Buffer.from([0,0,0,data.length,0,0]),data]);
  const frames=Buffer.concat([frame('TIT2',Buffer.from([3,65,66])),frame('TPE1',Buffer.from([3,67])),
    frame('APIC',Buffer.from([0,0,0,0,255,216,255,1]))]);
  const info=await tags(new Blob(['ID3',Buffer.from([3,0,0,0,0,0,frames.length]),frames]));
  assert.equal(info.title,'AB');assert.equal(info.artist,'C');assert.equal(info.picture.type,'image/jpeg');
  assert.deepEqual(await tags(new Blob(['ID3'])),{});
});
test('the offline shell includes every module and install asset',async()=>{
  const sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
  const files=Array.from(sw.matchAll(/'\.\/([\w.\/-]+)'/g),m=>m[1]);
  for(const file of files){
    await access(new URL('../'+file,import.meta.url));
    if(!file.endsWith('.js'))continue;
    const code=await readFile(new URL('../'+file,import.meta.url),'utf8');
    // The browser owns the service worker's installation and update cache.
    for(const [,mod] of code.matchAll(/'\.\/([\w.-]+\.js)'/g)){
      if(mod!=='sw.js')assert.ok(files.includes(mod),mod);
    }
  }
  for(const {art} of originals){
    for(const wide of [0,2,4].includes(art)?[false,true]:[false]){
      const url=new URL(print(art,wide));
      const name=url.pathname.split('/').slice(-2).join('/');
      assert.ok(files.includes(name),name);
      const bytes=await readFile(url);
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
    }
  }
  const manifest=JSON.parse(await readFile(new URL('../app.webmanifest',import.meta.url)));
  for(const {src} of manifest.icons)assert.ok(files.includes(src.slice(2)));
  assert.ok(files.includes('index.html')&&files.includes('app.js')&&files.includes('render.js'));
});
for(const [i,t] of originals.entries())test('render playable PCM · '+t.title,async()=>{
  const blob=renderSong(i);
  const data=Buffer.from(await blob.arrayBuffer());
  assert.equal(data.toString('ascii',0,4),'RIFF');
  assert.equal(data.toString('ascii',8,12),'WAVE');
  assert.equal(data.readUInt32LE(4),data.length-8);
  assert.equal(data.readUInt32LE(40),data.length-44);
  const rate=data.readUInt32LE(24);
  assert.equal(rate,22050);
  assert.ok(Math.abs((data.length-44)/2/rate-t.duration)<.001);
  const samples=new Int16Array(data.buffer,data.byteOffset+44,(data.length-44)/2);
  let power=0,peak=0;
  for(let s of samples){power+=s*s;peak=Math.max(peak,Math.abs(s))}
  assert.ok(Math.sqrt(power/samples.length)>1200);
  assert.ok(peak<32767);
  assert.equal(samples[0],0);assert.equal(samples.at(-1),0);
});
