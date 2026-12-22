import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import vm from 'node:vm';
import {Queue} from '../queue.js';
import {player} from '../playback.js';
import {fileInfo,tags,restoreLibrary} from '../library.js';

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
  const manifest=JSON.parse(await readFile(new URL('../app.webmanifest',import.meta.url)));
  for(const {src} of manifest.icons)assert.ok(files.includes(src.slice(2)));
  assert.ok(files.includes('index.html')&&files.includes('app.js')&&files.includes('playback.js'));
});

test('an empty library has no current song and can be repopulated',()=>{
  const q=new Queue([], {list:['s4'],at:0,normal:['s4']});
  q.previous();q.shuffle();
  assert.equal(q.advance(),false);
  assert.equal(q.id,undefined);
  assert.equal(q.at,0);
  assert.deepEqual(q.list,[]);
  q.addImports(['own','more'],[]);
  assert.equal(q.id,'own');
  q.advance();
  q.addImports(['third'],['own','more']);
  assert.equal(q.id,'more');
  assert.deepEqual(q.list,['own','more','third']);
  q.forget('own',[]);q.forget('third',[]);q.forget('more',[]);
  assert.equal(q.id,undefined);
  assert.equal(q.at,0);
  q.addImports(['again'],[]);
  assert.equal(q.id,'again');
});

test('only unchanged, empty preset playlists disappear on upgrade',()=>{
  const tracks=new Map([['file',{id:'file'}]]);
  const saved={
    likes:['s1','file'],recent:['file','s3'],
    lists:[
      {id:'night',name:'Night Drive',songs:['s0']},
      {id:'sun',name:'Slow Mornings',songs:['s7','file']},
      {id:'calm',name:'Exam prep',songs:['s2']},
      {id:'user',name:'Night Drive',songs:[]}
    ]
  };
  assert.deepEqual(restoreLibrary({},new Map()),{likes:[],recent:[],lists:[]});
  const result=restoreLibrary(saved,tracks);
  assert.deepEqual(result.likes,['file']);
  assert.deepEqual(result.recent,['file']);
  assert.deepEqual(result.lists.map(l=>[l.id,l.songs]),[['sun',['file']],['calm',[]],['user',[]]]);
  assert.deepEqual(restoreLibrary(result,tracks),result);
});

test('removing old queue entries before the cursor preserves the current import',()=>{
  const q=new Queue(['a','b','c'],{list:['s0','a','s4','b','c'],at:3,normal:['b','s5','a','c']});
  assert.equal(q.id,'b');
  assert.equal(q.at,1);
  assert.deepEqual(q.normal,['b','a','c']);
  q.shuffle();
  assert.equal(q.id,'b');
});

test('FLAC and M4A read embedded images with no generated fallback',async()=>{
  const pic=Buffer.from([137,80,78,71,13,10,26,10]);
  const flac=new Blob(['fLaC',Buffer.from([0x86,0,0,pic.length]),pic]);
  function box(type,...parts){
    const body=Buffer.concat(parts),head=Buffer.alloc(8);
    head.writeUInt32BE(body.length+8);head.write(type,4);return Buffer.concat([head,body]);
  }
  const m4a=new Blob([box('ftyp',Buffer.alloc(4)),box('mdat',Buffer.alloc(4096)),
    box('moov',box('udta',box('meta',Buffer.alloc(4),box('ilst',box('covr',box('data',Buffer.alloc(8),pic))))))]);
  for(const file of [flac,m4a]){
    const result=await tags(file);
    assert.equal(result.picture.type,'image/png');
    assert.deepEqual(Buffer.from(await result.picture.arrayBuffer()),pic);
  }
  for(const file of [new Blob(['RIFF']),new Blob([box('ftyp')]),new Blob(['fLaC',Buffer.from([6,255,255,255])])]){
    assert.equal((await tags(file)).picture,undefined);
  }
});

test('playback uses local blobs and safely unloads the last song',()=>{
  const audio={
    paused:true,readyState:1,currentTime:0,duration:20,
    play(){this.paused=false;this.onplaying();return Promise.resolve()},
    pause(){this.paused=true},load(){this.currentTime=0},
    removeAttribute(k){delete this[k]}
  };
  const tracks=new Map(),queue=new Queue([]);
  const calls=[];
  const noop=()=>{};
  const engine=player({audio,tracks,queue,cover:()=>null,changed:noop,notice:noop,
    played:()=>calls.push(queue.id),progress:noop});
  engine.toggle();engine.next();engine.previous();engine.seek(10);
  assert.equal(engine.position(),0);
  assert.equal(engine.playing,false);
  for(const id of ['x','y'])tracks.set(id,{id,duration:20,file:new Blob([id])});
  queue.addImports(['x','y'],[]);engine.load(4.5);audio.onloadedmetadata();
  assert.equal(engine.position(),4.5);
  engine.toggle();assert.ok(audio.src.startsWith('blob:'));
  audio.onended();assert.deepEqual(calls,['x','y']);
  queue.forget('x',[]);queue.forget('y',[]);tracks.clear();engine.load();
  assert.equal(engine.playing,false);
  assert.equal(audio.src,undefined);
  assert.equal(engine.position(),0);
});

test('offline update replaces old Sonara caches and serves only the player',async()=>{
  const scope='https://example.org/sonara/';
  const handlers={},cache=new Map(),removed=[];
  const shell={
    async addAll(requests){for(const req of requests){
      const path=req.url.slice(scope.length)||'index.html';
      cache.set(req.url,await readFile(new URL('../'+path,import.meta.url)));
    }},
    match(url){return cache.get(url)}
  };
  const context={
    URL,Request:class{constructor(path){this.url=new URL(path,scope).href}},
    self:{registration:{scope},addEventListener:(event,fn)=>handlers[event]=fn,skipWaiting(){},clients:{claim(){}}},
    caches:{open:()=>Promise.resolve(shell),keys:()=>['another-app','sonara-shell-v1','sonara-shell-v2'],delete:k=>removed.push(k)},
    fetch(){throw Error('unexpected network request')}
  };
  vm.runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),context);
  for(const name of ['install','activate']){
    let task;handlers[name]({waitUntil:p=>task=p});await task;
  }
  assert.deepEqual(removed,['sonara-shell-v1','sonara-shell-v2']);
  assert.ok(cache.has(scope));
  for(const url of cache.keys()){
    assert.doesNotMatch(url,/covers\/|\/(music|render|art)\.js$/);
    let response;handlers.fetch({request:{url,method:'GET'},respondWith:r=>response=r});
    assert.equal(await response,cache.get(url));
  }
});
