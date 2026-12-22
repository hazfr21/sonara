// One transaction per import keeps metadata and audio together.
export function openLibrary() {
  return new Promise((resolve,reject)=>{
    const op=indexedDB.open('sonara-library',1);
    op.onupgradeneeded=()=>op.result.createObjectStore('songs',{keyPath:'id'});
    op.onerror=()=>reject(op.error);
    op.onsuccess=()=>resolve(op.result);
    op.onblocked=()=>reject(Error('Storage blocked'));
  });
}

export function library(db,method,arg) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('songs',method==='getAll'?'readonly':'readwrite');
    const op=tx.objectStore('songs')[method](arg);
    tx.oncomplete=()=>resolve(op.result);
    tx.onabort=()=>reject(tx.error);
  });
}

function number(data,i,bits=8) {
  let n=0;
  for(let j=0;j<4;j++)n=n*2**bits+data[i+j];
  return n;
}

// Read bounded ID3v2.3/4 title, artist, album and front-cover frames.
export async function tags(file) {
  const head=new Uint8Array(await file.slice(0,10).arrayBuffer());
  const version=head[3];
  if(String.fromCharCode(...head.slice(0,3))!=='ID3'||![3,4].includes(version))return {};
  const data=new Uint8Array(await file.slice(10,10+Math.min(6_000_000,number(head,6,7))).arrayBuffer());
  const info={}, fields={TIT2:'title',TPE1:'artist',TALB:'album'};
  let i=head[5]&64?number(data,0,version===4?7:8)+(version===4?0:4):0;
  while(i+10<=data.length&&data[i]){
    const key=String.fromCharCode(...data.subarray(i,i+4));
    const size=number(data,i+4,version===4?7:8);
    if(!size||i+10+size>data.length)break;
    const frame=data.subarray(i+10,i+10+size);
    i+=size+10;
    if(Object.hasOwn(fields,key)){
      const codec=['windows-1252','utf-16','utf-16be','utf-8'][frame[0]];
      if(!codec)continue;
      const value=new TextDecoder(frame[0]===1&&frame[1]===254?'utf-16be':codec)
        .decode(frame.subarray(1,1025)).replaceAll('\0','').trim();
      if(value)info[fields[key]]=value;
    }
    if(key==='APIC'&&!info.picture){
      for(let j=1;j<Math.min(frame.length-3,4096);j++) {
        const jpg=frame[j]===255&&frame[j+1]===216&&frame[j+2]===255;
        const png=frame[j]===137&&frame[j+1]===80&&frame[j+2]===78&&frame[j+3]===71;
        if(jpg||png){
          info.picture=new Blob([frame.subarray(j)],{type:jpg?'image/jpeg':'image/png'});
          break;
        }
      }
    }
  }
  return info;
}

export function duration(file) {
  return new Promise((resolve,reject)=>{
    const el=new Audio(), url=URL.createObjectURL(file);
    const timeout=setTimeout(()=>done(false),15000);
    function done(ok) {
      const seconds=el.duration;
      clearTimeout(timeout);
      el.onloadedmetadata=el.onerror=null;
      el.removeAttribute('src'); el.load();
      URL.revokeObjectURL(url);
      if(ok&&Number.isFinite(seconds)&&seconds>0)resolve(seconds);
      else reject(Error('Unsupported audio'));
    }
    el.onloadedmetadata=()=>done(true);
    el.onerror=()=>done(false);
    el.preload='metadata';el.src=url;
  });
}

export function fileInfo(file) {
  const stem=file.name.replace(/\.[^.]+$/,'');
  const parts=stem.split(/\s+[-–—]\s+/);
  return {title:parts.length>1?parts.slice(1).join(' - '):stem,
    artist:parts.length>1?parts[0]:'Local music', signature:[file.name,file.size,file.lastModified].join('/')};
}
