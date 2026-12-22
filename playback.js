import {renderSong} from './music.js';

// Retain one audio element across navigations, plays and OS media actions.
// Render the current and following original in a worker, without timers.
export function player({audio,queue,tracks,cover,changed,played,notice,progress}) {
  let worker, busy, source, url, pendingSeek=0, wantsPlay=false;
  const prepared=new Map();
  const current=()=>tracks.get(queue.id);
  function prefetch() {
    const candidates=[current(),tracks.get(queue.list[queue.at+1]||queue.list[0])];
    const wanted=candidates.filter(t=>!t.file).map(t=>t.art);
    for(const k of prepared.keys())if(!wanted.includes(k))prepared.delete(k);
    if(!worker||busy!==undefined)return;
    const index=wanted.find(k=>!prepared.has(k));
    if(index!==undefined){busy=index;worker.postMessage(index)}
  }
  function metadata() {
    const session=navigator.mediaSession, t=current();
    if(!session)return;
    try {
      session.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album||'Sonara',
        artwork:[{src:cover(t)}]});
    } catch {}
  }
  function attach(blob) {
    const previous=url;
    source=queue.id;
    url=URL.createObjectURL(blob);
    audio.src=url;
    if(previous)URL.revokeObjectURL(previous);
    metadata();
  }
  try {
    worker=new Worker(new URL('./render.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      prepared.set(data.index,data.blob);busy=undefined;
      if(!source&&!current().file&&current().art===data.index)attach(data.blob);
      prefetch();
    };
    worker.onerror=()=>{worker.terminate();worker=null};
  }catch{}
  function load(position=0,immediate=false){
    const t=current();
    pendingSeek=position;
    if(source===t.id) {
      if(audio.readyState)audio.currentTime=position;
    } else {
      const blob=t.file||prepared.get(t.art);
      if(blob)attach(blob);
      else if(immediate||!worker) {
        // Keep play() inside the activating tap on touch browsers.
        const song=renderSong(t.art);
        prepared.set(t.art,song);attach(song);
      }
      else {
        audio.pause();audio.removeAttribute('src');audio.load();
        if(url)URL.revokeObjectURL(url);
        source=url=null;
      }
    }
    prefetch();
  }
  function play() {
    if(source!==queue.id)load(pendingSeek,true);
    if(audio.ended)audio.currentTime=0;
    wantsPlay=true;
    const active=url;
    audio.play().catch(err=>{
      if(active!==url||err.name==='AbortError')return;
      wantsPlay=false;
      notice(err.name==='NotAllowedError'?'Tap play to resume.':'Unable to play this track in this browser.');
      changed();
    });
    changed();
  }
  function pause(){wantsPlay=false;audio.pause();changed()}
  function toggle(){if(!audio.paused||wantsPlay)pause();else play()}
  function select(){load(0,true);play()}
  function next(auto=false){
    if(queue.advance(auto))select();
    else {wantsPlay=false;audio.currentTime=0;changed()}
  }
  function previous(){
    if(audio.currentTime>3)seek(0);
    else {queue.previous();select()}
  }
  function seek(time){
    pendingSeek=Math.min(Math.max(0,time),audio.duration||current().duration);
    if(source===queue.id&&audio.readyState)audio.currentTime=pendingSeek;
    progress();
  }
  function position(){
    return source===queue.id&&audio.readyState?audio.currentTime:pendingSeek;
  }
  audio.onloadedmetadata=()=>{if(pendingSeek)seek(pendingSeek);progress()};
  audio.onplaying=()=>{wantsPlay=false;played();changed()};
  audio.onplay=()=>{if(navigator.mediaSession)navigator.mediaSession.playbackState='playing';changed()};
  audio.onpause=()=>{
    if(!audio.paused)return;
    wantsPlay=false;
    if(navigator.mediaSession)navigator.mediaSession.playbackState='paused';
    changed();
  };
  audio.onended=()=>next(true);
  audio.ontimeupdate=()=>{
    progress();
    if(navigator.mediaSession?.setPositionState&&audio.duration>0&&Number.isFinite(audio.duration)){
      try{navigator.mediaSession.setPositionState({duration:audio.duration,position:Math.min(audio.currentTime,audio.duration),playbackRate:audio.playbackRate})}catch{}
    }
  };
  if(navigator.mediaSession){
    const actions={play,pause,nexttrack:()=>next(),previoustrack:previous,
      seekto:e=>seek(e.seekTime),seekbackward:e=>seek(position()-(e.seekOffset||10)),
      seekforward:e=>seek(position()+(e.seekOffset||10)),stop:()=>{pause();seek(0)}};
    for(const [action,fn] of Object.entries(actions)){
      try{navigator.mediaSession.setActionHandler(action,fn)}catch{}
    }
  }
  return {load,toggle,next,previous,select,seek,pause,position,prefetch,
    get playing(){return wantsPlay||!audio.paused}};
}
