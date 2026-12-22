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

// Use pictures from the actual audio file only. Do not follow linked artwork.
const pictureLimit=12_000_000;
function picture(bytes){
  for(let j=0;j<Math.min(bytes.length-3,4096);j++){
    const jpg=bytes[j]===255&&bytes[j+1]===216&&bytes[j+2]===255;
    const png=bytes[j]===137&&bytes[j+1]===80&&bytes[j+2]===78&&bytes[j+3]===71;
    if(jpg||png)return new Blob([bytes.subarray(j)],{type:jpg?'image/jpeg':'image/png'});
  }
}
const bytes=async(file,offset,size)=>new Uint8Array(await file.slice(offset,offset+size).arrayBuffer());
const code=(data,i)=>String.fromCharCode(...data.subarray(i,i+4));

async function flacPicture(file){
  let pos=4;
  for(let n=0;n<256&&pos+4<=file.size;n++){
    const head=await bytes(file,pos,4);
    const length=head[1]*65536+head[2]*256+head[3];
    pos+=4;
    if(pos+length>file.size)break;
    if((head[0]&127)===6&&length<=pictureLimit){
      const img=picture(await bytes(file,pos,length));
      if(img)return img;
    }
    if(head[0]&128)break;
    pos+=length;
  }
}

// Walk MP4 metadata boxes by offset so a large audio stream is never buffered.
async function mp4Picture(file,start,end,depth=0,budget={boxes:512}){
  if(depth>6)return;
  let pos=start;
  while(pos+8<=end&&budget.boxes-->0){
    const h=await bytes(file,pos,16);
    const type=code(h,4);
    let length=number(h,0), header=8;
    if(length===1){length=number(h,8)*2**32+number(h,12);header=16}
    if(!Number.isSafeInteger(length)||length<header||pos+length>end)break;
    if(type==='covr'&&length<=pictureLimit)return picture(await bytes(file,pos+header,length-header));
    if(['moov','udta','meta','ilst'].includes(type)){
      const img=await mp4Picture(file,pos+header+(type==='meta'?4:0),pos+length,depth+1,budget);
      if(img)return img;
    }
    pos+=length;
  }
}

// Read bounded ID3v2.3/4 title, artist, album and front-cover frames.
export async function tags(file) {
  const head=new Uint8Array(await file.slice(0,10).arrayBuffer());
  if(code(head,0)==='fLaC')return {picture:await flacPicture(file)};
  if(code(head,4)==='ftyp')return {picture:await mp4Picture(file,0,file.size)};
  const version=head[3];
  if(String.fromCharCode(...head.slice(0,3))!=='ID3'||![3,4].includes(version))return {};
  const data=new Uint8Array(await file.slice(10,10+Math.min(pictureLimit,number(head,6,7))).arrayBuffer());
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
    if(key==='APIC'&&!info.picture)info.picture=picture(frame);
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

// Previous releases provided three example playlists. Keep renamed ones
// and any containing an import. Never filter a user-created list by name.
export function restoreLibrary(saved,tracks){
  const keep=items=>(items||[]).filter(id=>tracks.has(id));
  const presets=new Map([['night','Night Drive'],['calm','Deep Focus'],['sun','Slow Mornings']]);
  const lists=(saved.lists||[]).map(l=>({...l,songs:keep(l.songs)}))
    .filter(l=>l.songs.length||presets.get(l.id)!==l.name);
  return {likes:keep(saved.likes),recent:keep(saved.recent),lists};
}
