// Reuse the same audio element across screens and media controls.
export function player({audio,queue,tracks,cover,changed,played,notice,progress}) {
  let source,url,pendingSeek=0,wantsPlay=false;
  const current=()=>tracks.get(queue.id);

  function load(position=0){
    const t=current();
    pendingSeek=t?Math.min(t.duration,Math.max(0,position)):0;
    if(t&&source===t.id){
      if(audio.readyState)audio.currentTime=pendingSeek;
      return;
    }
    wantsPlay=false;
    const previous=url;
    source=t?.id;
    url=t?URL.createObjectURL(t.file):null;
    if(t)audio.src=url;
    else{
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if(previous)URL.revokeObjectURL(previous);
    const session=navigator.mediaSession;
    if(session)try{
      if(!t){
        session.metadata=null;
        session.playbackState='none';
        session.setPositionState?.();
      }else{
        const image=cover(t);
        session.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album||'',
          artwork:image?[{src:image,type:t.picture.type}]:[]});
      }
    }catch{}
  }
  function play() {
    if(!current())return;
    if(source!==queue.id)load();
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
  function select(){load();play()}
  function next(auto=false){
    if(!current())return;
    if(queue.advance(auto))select();
    else {wantsPlay=false;audio.currentTime=0;changed()}
  }
  function previous(){
    if(!current())return;
    if(audio.currentTime>3)seek(0);
    else {queue.previous();select()}
  }
  function seek(time){
    if(!current())return;
    pendingSeek=Math.min(Math.max(0,time),audio.duration||current().duration);
    if(source===queue.id&&audio.readyState)audio.currentTime=pendingSeek;
    progress();
  }
  function position(){
    if(!current())return 0;
    return source===queue.id&&audio.readyState?audio.currentTime:pendingSeek;
  }
  audio.onloadedmetadata=()=>{if(pendingSeek)seek(pendingSeek);progress()};
  audio.onplaying=()=>{if(!current()||audio.paused)return;wantsPlay=false;played();changed()};
  audio.onplay=()=>{if(navigator.mediaSession)navigator.mediaSession.playbackState='playing';changed()};
  audio.onpause=()=>{
    if(!audio.paused||!current())return;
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
  return {load,toggle,next,previous,select,seek,pause,position,
    get playing(){return wantsPlay||!audio.paused}};
}
