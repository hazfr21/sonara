import {player} from './playback.js';
import {Queue} from './queue.js';
import {openLibrary,library,fileInfo,duration,tags,restoreLibrary} from './library.js';
import {icon} from './icons.js';

const $=s=>document.querySelector(s), all=s=>document.querySelectorAll(s);
const audio=$('#audio'), panel=$('#panel'), full=$('#full'), view=$('#view');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const uid=()=>crypto.randomUUID();
const button=(a,label,shape,cls='',value='',size=20)=>`<button class="icon ${cls}" data-a="${a}" data-v="${escape(value)}" aria-label="${escape(label)}" title="${escape(label)}">${icon(shape,size)}</button>`;
const pill=(a,label,shape,v='',cls='')=>`<button class="pill ${cls}" data-a="${a}" data-v="${v}">${icon(shape,17)}${label}</button>`;
const tracks=new Map(), picUrls=new Map();
function cover(t){
  if(!t?.picture)return null;
  if(!picUrls.has(t.id))picUrls.set(t.id,URL.createObjectURL(t.picture));
  return picUrls.get(t.id);
}
const note=()=>`<span class="cover no-cover" aria-hidden="true">${icon('music',24)}</span>`;
function art(t){
  const src=cover(t);
  return src?`<img class="cover" alt="" src="${src}" data-cover="${t.id}">`:note();
}
document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches?.('img[data-cover]'))return;
  const id=img.dataset.cover;
  const song=tracks.get(id);
  if(song)song.picture=null;
  if(picUrls.has(id)){URL.revokeObjectURL(picUrls.get(id));picUrls.delete(id)}
  img.outerHTML=note();
},true);
const desc=t=>`<span class="desc"><strong>${escape(t.title)}</strong><small>${escape(t.artist)}</small></span>`;
let toastTimer,offline=false,db,engine,screen='home',sort='added',timer,endTime,busy=false;
function notice(message,ms=3300){
  const box=$('#notice');
  clearTimeout(toastTimer);box.textContent=message;box.classList.add('show');
  toastTimer=setTimeout(()=>box.classList.remove('show'),ms);
}
const key='sonara-state-v1';
let state={};
try{state=JSON.parse(localStorage.getItem(key))||{}}catch{}
let imported=[];
try{
  db=await openLibrary();
  const rows=await library(db,'getAll');
  imported=rows.sort((a,b)=>b.added-a.added).map(t=>{tracks.set(t.id,t);return t.id});
}catch{
  db=null;
  notice('Allow site storage and reload to use your library.',7000);
}
const ids=()=>imported;
const valid=arr=>arr.filter(id=>tracks.has(id));
let {likes,recent,lists}=restoreLibrary(state,tracks);
const queue=new Queue(ids(),state.queue);
const current=()=>tracks.get(queue.id);
const listById=id=>lists.find(l=>l.id===id);
const active=()=>listById(screen);
const names={home:'Home',library:'Your library',likes:'Liked songs',recent:'Recently played',search:'Search',playlists:'Playlists'};
const playbackContext=()=>({home:imported,library:ids(),likes,recent,search:results()}[screen]||active()?.songs||[]);
const query=()=>$('#search').value.toLocaleLowerCase().trim();
function results(){
  return ids().filter(id=>{
    const t=tracks.get(id);
    return [t.title,t.artist,t.album,t.genre].join(' ').toLocaleLowerCase().includes(query());
  });
}
function visibleSongs(){
  const songs=[...playbackContext()];
  if(screen==='library'&&sort!=='added')songs.sort((a,b)=>tracks.get(a)[sort].localeCompare(tracks.get(b)[sort]));
  return songs;
}
let lastSave=0,warned=false;
function save(){
  if(!engine||!db)return;
  lastSave=Date.now();
  try{localStorage.setItem(key,JSON.stringify({likes,recent,lists,queue,position:engine.position(),volume:audio.volume}))}
  catch{if(!warned){warned=true;notice('Browser storage full. Changes may not persist.')}}
}
function liked(id){
  return button('like',likes.includes(id)?'Unlike':'Like','heart','like'+(likes.includes(id)?' on':''),id);
}
const logo=`<button class="logo" data-a="nav" data-v="home"><svg viewBox="0 0 44 40" width="38" height="38" aria-hidden="true"><path d="M6 17v6M14 10v19M22 4v32M30 11v19M38 17v6" transform="translate(3.5) skewX(-10)" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/></svg>Sonara</button>`;
function navItem(id,shape,label=names[id]){
  return `<button class="navitem" data-v="${id}" data-a="nav">${icon(shape,21)}${label}</button>`;
}
function sidebar(){
  $('#rail').innerHTML=logo+`<nav>${navItem('home','home')+navItem('library','library')+navItem('likes','heart')+navItem('recent','history')}</nav>
  <div class="playlist-label"><button data-v="playlists" data-a="nav">Playlists</button>${button('create','New playlist','plus')}</div>
  <div class="rail-lists">${!lists.length?`<button class="navitem" data-a="create">${icon('plus')}New playlist</button>`:lists.map(l=>`<button class="navitem list-link" data-a="nav" data-v="${l.id}">${l.songs.length?art(tracks.get(l.songs[0])):icon('music')}<span>${escape(l.name)}</span></button>`).join('')}</div>
  <button class="offline" data-a="settings">${icon('cloud',19)}<span id="offline">${offline?'Offline ready':'Device storage'}</span></button>`;
  $('#tabs').innerHTML=navItem('home','home')+navItem('search','search')+navItem('library','library','Library')+navItem('playlists','queue');
  markNav();
}
function markNav(){
  all('.navitem').forEach(b=>b.classList.toggle('active',b.dataset.v===screen||
    (b.closest('#tabs')&&((active()&&b.dataset.v==='playlists')||(['likes','recent'].includes(screen)&&b.dataset.v==='library')))));
  document.body.classList.toggle('searching',screen==='search');
}
$('#top').innerHTML=logo+`<label class="search">${icon('search')}<input id="search" type="search" placeholder="Search songs, artists, playlists" aria-label="Search songs, artists, playlists" autocomplete="off"><kbd>/</kbd></label>
  <div class="actions">${pill('import','Import music','upload','','import')+button('import','Import music','plus','mobile-add')+button('settings','Settings','settings','gear', '',21)}</div>`;
const folderAction='webkitdirectory' in $('#folder')?pill('folder','Add folder','folder','','folder'):'';
// A single decorative waveform belongs to the interface, never to a track.
const waves=`<svg class="waves" aria-hidden="true" viewBox="0 0 800 254" preserveAspectRatio="none">
  ${Array.from({length:32},(_,i)=>{
    const f=i/31;
    return `<path opacity="${.23+.51*f}" d="M0 138 C160 ${110+105*f} 205 ${-4+116*f} 334 ${100+88*f} S545 ${315-390*f} 655 ${159-90*f} S774 ${86+123*f} 814 ${63+125*f}"/>`;
  }).join('')}</svg>`;
function hero(){
  const t=current();
  return `<div class="hero ${t?'has-song':''}" data-song="${t?.id||''}">${waves}
    <div class="lead">
      <div class="eyebrow">${icon('wave',17)} <span>${t?'Ready to play':'Personal library'}</span></div>
      <h1>${t?escape(t.title):'Your music, offline.'}</h1>
      <div class="details">${t?escape([t.artist,t.album].filter(Boolean).join(' · ')):'Add your own songs to start listening.'}</div>
      <div class="buttons">${t?
        pill('toggle','Play','play','','primary feature-play')+liked(t.id)+button('more','Track options','more','',t.id):
        pill('import','Import music','plus','','primary')+folderAction}</div>
    </div>
    ${t?art(t):''}
  </div>`;
}
function emptyLibrary(){
  return `<button class="dropzone" data-a="import">${icon('music',34)}
    <strong>Choose music from your device</strong>
    <span>Pick audio files or drop them here. Your imports stay in this browser.</span></button>`;
}
function heading(title,target){
  return `<div class="heading"><h2>${escape(title)}</h2><button class="link" data-a="nav" data-v="${target}">See all ${icon('right',16)}</button></div>`;
}
function row(id,i,queueMode=false){
  const t=tracks.get(id);
  return `<div class="row" data-track="${id}">
    <button class="row-track" data-a="${queueMode?'jump':'play'}" data-v="${queueMode?i:id}">
    <span class="num">${i+1}</span>${art(t)}${desc(t)}</button>
    ${queueMode?`<div class="buttons">${i>queue.at+1?button('raise','Move up','up','',i):''}${i<queue.list.length-1?button('lower','Move down','down','',i):''}${button('unqueue','Remove from queue','close','',i)}</div>`:
    `<span class="album">${escape(t.album||t.genre||'Imported music')}</span>${liked(id)}<small>${time(t.duration)}</small>${button('more','Options for '+t.title,'more','',id)}`}
  </div>`;
}
function rows(songs){return songs.map((id,i)=>row(id,i)).join('')}
function listCard(l){
  return `<button class="collection" data-a="nav" data-v="${l.id}">${l.songs.length?art(tracks.get(l.songs[0])):icon('music',30)}
  <span class="desc"><strong>${escape(l.name)}</strong><small>${count(l.songs)}</small></span>${icon('right',17)}</button>`;
}
function count(items){return items.length+(items.length===1?' song':' songs')}
function home(){
  if(!current())return hero()+'<div class="heading"><h2>Your library</h2></div>'+emptyLibrary();
  const songs=recent.length?recent:imported;
  return hero()+heading(recent.length?'Recently played':'Your library',recent.length?'recent':'library')+rows(songs.slice(0,8));
}
function page(){
  if(screen==='home')return home();
  const list=active(),songs=visibleSongs();
  const title=screen==='search'&&query()?'Search results':names[screen]||list?.name;
  const matches=screen==='playlists'?lists:screen==='search'?lists.filter(l=>l.name.toLocaleLowerCase().includes(query())):[];
  const tiles=matches.length?`<div class="collections">${matches.map(listCard).join('')}</div>`:'';
  if(screen==='playlists')return `<div class="heading"><h1>Playlists</h1>${pill('create','New playlist','plus','','primary')}</div>`+(tiles||'<div class="empty">Create your first playlist to collect songs here.</div>');
  const tabs=screen==='library'?`<div class="filters">${['likes','recent'].map(id=>`<button class="pill" data-a="nav" data-v="${id}">${names[id]}</button>`).join('')}${folderAction}</div>`:'';
  if(screen==='library'&&!songs.length)return `<div class="heading"><h1>Your library</h1></div>`+tabs+emptyLibrary();
  const empty={likes:'Tap a heart to save a song here.',recent:'Songs you play will appear here.',search:'No matching songs.'};
  return `<div class="heading title"><div><h1>${escape(title)}</h1><small>${count(songs)}</small></div>
    ${list?button('editList','Edit playlist','edit')+button('deleteList','Delete playlist','trash'):''}</div>`+tabs+tiles+
    (songs.length?`<div class="buttons controls">${pill('all','Play all','play','','primary')+pill('mix','Shuffle','shuffle')}
      ${screen==='library'?`<select id="sort" aria-label="Sort by"><option value="added">Recently added</option><option value="title">Title</option><option value="artist">Artist</option></select>`:''}
    </div>`+rows(songs):`<div class="empty">${icon('music',34)}<p>${empty[screen]||'Use the song menu to add music to this playlist.'}</p>
    ${screen==='search'?'':pill('nav','Browse library','library','library')}</div>`);
}
function render(){
  view.innerHTML=page();
  if($('#sort'))$('#sort').value=sort;
  markNav();sync();
}
function go(to){
  panel.close();full.hidden=true;screen=to;
  if(to!=='search')$('#search').value='';
  $('main').scrollTop=0;
  render();
  if(to==='search')$('#search').focus();
}

function transport(){
  return `<div class="transport"><div class="buttons">
    ${button('shuffle','Shuffle','shuffle','shuffle')+button('prev','Previous song','prev','', '',23)+button('toggle','Play','play','toggle','',21)+button('next','Next song','next','','',23)+button('repeat','Repeat off','repeat','repeat')}
  </div><div class="timeline"><small class="elapsed">0:00</small><input class="seek" type="range" min="0" step=".1" value="0" aria-label="Seek"><small class="length"></small></div></div>`;
}
function now(){
  const t=current();
  const info=t?art(t)+desc(t):note()+'<span class="desc"><strong>Nothing playing</strong><small>Choose a song</small></span>';
  $('#player').innerHTML=`<div class="now"><button class="identity" data-a="${t?'expand':'import'}">${info}</button>${t?liked(t.id):''}</div>
    ${transport()}<div class="tools">${button('queue','Play queue','queue')+button('mute','Mute','speaker','volume')}<input id="volume" type="range" aria-label="Volume" min="0" max="1" step=".01" value="${audio.volume}">${button('expand','Now playing','expand')}</div><div class="mini-progress"></div>`;
  $('#player').dataset.song=t?.id||'';
  all('#player .transport button,#player .seek,#player [data-a="expand"],#player [data-a="queue"]').forEach(b=>b.disabled=!t);
  volume();
  full.style.setProperty('--art',cover(t)?`url("${cover(t)}")`:'none');
  if(!t){
    full.hidden=true;full.replaceChildren();
    if(endTime)stopTimer(false);
    return;
  }
  full.innerHTML=`<div class="full-inner"><div class="heading">${button('collapse','Close player','down')}Now playing${button('more','Song options','more','',t.id)}</div>
    ${art(t)}<div class="identity">${desc(t)}${liked(t.id)}</div>${transport()}
    <div class="heading">${button('timer','Sleep timer','moon',endTime?'on':'')}${button('queue','Play queue','queue')}</div></div>`;
}
function volume(){
  const level=audio.muted?0:audio.volume;
  $('#volume').value=level;$('#volume').style.setProperty('--fill',level*100+'%');
  $('.volume').innerHTML=icon(level?'speaker':'mute');
  $('.volume').title=level?'Mute':'Unmute';
  $('.volume').setAttribute('aria-label',$('.volume').title);
}
function progress(){
  const pos=engine.position(),len=current()?.duration||0, percent=(len?Math.min(100,pos/len*100):0)+'%';
  all('.elapsed').forEach(e=>e.textContent=time(pos));
  all('.length').forEach(e=>e.textContent=time(len));
  all('.seek').forEach(e=>{
    e.max=len||1;e.value=pos;e.style.setProperty('--fill',percent);
    e.setAttribute('aria-valuetext',time(pos)+' of '+time(len));
  });
  $('.mini-progress').style.width=percent;
  if(endTime&&Date.now()>=endTime)stopTimer(true);
  if(Date.now()-lastSave>5000)save();
}
function sync(){
  if(!engine)return;
  const id=queue.id,playing=engine.playing;
  if($('#player').dataset.song!==(id||''))now();
  if(screen==='home'&&$('.hero')?.dataset.song!==(id||''))view.innerHTML=home();
  document.title=playing?current().title+' · Sonara':'Sonara';
  all('.toggle').forEach(b=>{
    b.innerHTML=icon(playing?'pause':'play',21);
    b.setAttribute('aria-label',b.title=playing?'Pause':'Play');
  });
  all('.shuffle').forEach(b=>{b.classList.toggle('on',queue.mixed);b.setAttribute('aria-pressed',queue.mixed)});
  all('.repeat').forEach(b=>{
    b.classList.toggle('on',queue.repeat!=='off');b.classList.toggle('one',queue.repeat==='one');
    b.setAttribute('aria-label',b.title='Repeat '+queue.repeat);
  });
  all('.like').forEach(b=>{
    const on=likes.includes(b.dataset.v);
    b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
    b.setAttribute('aria-label',b.title=on?'Unlike':'Like');
  });
  all('.row').forEach(e=>e.classList.toggle('selected',e.dataset.track===id));
  const f=$('.feature-play');
  if(f){
    f.innerHTML=playing?icon('pause',16)+'Pause':icon('play',16)+(engine.position()>0?'Resume':'Play');
    $('.eyebrow span').textContent=playing?'Now playing':'Ready to play';
  }
  if(panel.open&&panel.dataset.kind==='queue')showQueue();
  progress();save();
}
function played(){
  const fresh=recent[0]!==queue.id;
  recent=[queue.id,...recent.filter(id=>id!==queue.id)].slice(0,100);
  if(fresh&&['home','recent'].includes(screen))render();
}
function dialog(title,body,kind=''){
  panel.dataset.kind=kind;
  panel.innerHTML=`<div class="heading"><h2 id="panel-title">${escape(title)}</h2>${button('close','Close','close')}</div>`+body;
  if(!panel.open)panel.showModal();
}
const option=(a,label,shape,v='')=>`<button class="option" data-a="${a}" data-v="${v}">${icon(shape)}${escape(label)}</button>`;
function showQueue(){
  const t=current();
  if(!t){panel.close();return}
  dialog('Play queue',`<div class="identity">${art(t)+desc(t)}${button('toggle',engine.playing?'Pause':'Play',engine.playing?'pause':'play','toggle')}</div>
    <h3>Up next</h3>`+(queue.at===queue.list.length-1?'<p>End of queue</p>':
    queue.list.slice(queue.at+1).map((id,i)=>row(id,i+queue.at+1,true)).join('')),'queue');
}
function menu(id){
  const t=tracks.get(id);
  dialog(t.title,option('playNext','Play next','next',id)+option('enqueue','Add to queue','queue',id)+
    option('addTo','Add to playlist','plus',id)+option('like',likes.includes(id)?'Remove from liked songs':'Add to liked songs','heart',id)+
    (active()?.songs.includes(id)?option('removeSong','Remove from playlist','close',id):'')+
    (t.file?option('delete','Remove from device','trash',id):''));
}
function playlistForm(song,edit=false){
  dialog(edit?'Rename playlist':'New playlist',`<form><input name="name" maxlength="64" placeholder="Playlist name" aria-label="Playlist name" required value="${edit?escape(active().name):''}"><button class="pill primary">${edit?'Save':'Create'}</button></form>`);
  const form=$('#panel form');form.elements.name.focus();
  form.onsubmit=e=>{
    e.preventDefault();
    const name=form.elements.name.value.trim();
    if(!name)return;
    if(edit)active().name=name;
    else lists.unshift({name,id:uid(),songs:song?[song]:[]});
    panel.close();sidebar();render();
    if(!edit&&!song)go(lists[0].id);
    else notice(edit?'Playlist renamed':'Added to '+name);
  };
}
function settings(){
  const size=imported.reduce((n,id)=>n+tracks.get(id).file.size,0);
  dialog('Settings',`<h3>${offline?'Ready offline':'Offline access pending'}</h3>
  <p>${count(imported)} imported · ${(size/1048576).toFixed(1)} MB</p>
  <p>Imports stay in this browser. Keep your original files, as clearing site data removes your library.</p>
  ${option('timer',endTime?'Sleep timer · '+Math.ceil((endTime-Date.now())/60000)+' min left':'Sleep timer','moon')}
  ${option('install','Install Sonara','plus')}
  <h3>Keyboard shortcuts</h3><p>Space to play or pause · ← and → to seek · / to search · M to mute</p>`);
}
function stopTimer(pause){
  clearTimeout(timer);endTime=0;
  $('#full [data-a="timer"]')?.classList.remove('on');
  if(pause){engine.pause();notice('Sleep timer ended')}
}
function timerMenu(){
  dialog('Sleep timer',[15,30,45,60].map(n=>option('minutes',n+' minutes','moon',n)).join('')+
    (endTime?option('minutes','Cancel timer','close',0):''));
}
async function importFiles(files){
  if(busy)return notice('An import is already running.');
  if(!db)return notice('Allow site storage before importing music.');
  if(!files.length)return;
  busy=true;
  let added=0,skipped=0,failed=0,storageError=false;
  const known=new Set(imported.map(id=>tracks.get(id).signature));
  const incoming=[];
  for(const [i,file] of files.entries()){
    notice(`Importing ${i+1} of ${files.length}…`,20000);
    const info=fileInfo(file);
    if(known.has(info.signature)){skipped++;continue}
    try{
      const seconds=await duration(file);
      const fields=await tags(file).catch(()=>({}));
      const t={...info,...fields,file,id:uid(),duration:seconds,added:Date.now()};
      await library(db,'put',t);
      known.add(info.signature);tracks.set(t.id,t);incoming.push(t.id);added++;
    }catch(err){failed++;if(err.name==='QuotaExceededError')storageError=true}
  }
  busy=false;
  if(added){
    const first=!queue.id;
    queue.addImports(incoming,imported);
    imported=[...incoming,...imported];
    if(first)engine.load();
    go('library');
  }
  notice([added+' imported',skipped?skipped+' duplicates skipped':'',failed?failed+(storageError?' failed · storage full':' could not be read or saved'):''].filter(Boolean).join(' · '),5000);
}
async function erase(id){
  if(!tracks.get(id)?.file)return;
  try{await library(db,'delete',id)}catch{return notice('Could not remove this song.')}
  const wasCurrent=id===queue.id,playing=engine.playing;
  tracks.delete(id);imported=valid(imported);likes=valid(likes);recent=valid(recent);
  for(const l of lists)l.songs=valid(l.songs);
  queue.forget(id,ids());
  if(wasCurrent){if(playing&&queue.id)engine.select();else engine.load()}
  if(picUrls.has(id)){URL.revokeObjectURL(picUrls.get(id));picUrls.delete(id)}
  sidebar();render();notice('Removed from this browser');
}

function play(id){
  if(id===queue.id&&(engine.playing||engine.position()>0))return engine.toggle();
  let pool=visibleSongs();
  if(!pool.includes(id))pool=ids();
  queue.start(pool,id);
  engine.select();
}
function handle(a,v){
  if(!current()&&['toggle','expand','prev','next','queue','shuffle','repeat'].includes(a))return;
  const n=Number(v);
  switch(a){
    case 'nav':go(v);break;
    case 'play':play(v);break;
    case 'all':case 'mix':{
      const songs=visibleSongs();
      queue.start(songs,songs[a==='mix'?Math.floor(Math.random()*songs.length):0],a==='mix');
      engine.select();break;
    }
    case 'toggle':engine.toggle();break;
    case 'prev':engine.previous();break;
    case 'next':engine.next();break;
    case 'repeat':
      queue.repeat={off:'all',all:'one',one:'off'}[queue.repeat];
      notice('Repeat '+queue.repeat);sync();break;
    case 'shuffle':queue.shuffle();sync();notice(queue.mixed?'Shuffle on':'Shuffle off');break;
    case 'mute':
      if(!audio.volume){audio.volume=.7;audio.muted=false}else audio.muted=!audio.muted;
      volume();save();break;
    case 'expand':full.hidden=false;$('#full button').focus();break;
    case 'collapse':full.hidden=true;break;
    case 'settings':settings();break;
    case 'install':dialog('Install Sonara','<h3>iPhone and iPad</h3><p>Open this page in Safari. Tap Share, then Add to Home Screen. Open Sonara from the new icon before importing your songs.</p><h3>Desktop and Android</h3><p>Use Install app or Add to Home screen in your browser menu. Wait for Offline ready before disconnecting.</p>');break;
    case 'timer':timerMenu();break;
    case 'minutes':
      panel.close();stopTimer(false);
      if(n){
        endTime=Date.now()+n*60000;timer=setTimeout(()=>stopTimer(true),n*60000);
        $('#full [data-a="timer"]')?.classList.add('on');
      }
      notice(n?'Playback will pause in '+n+' minutes':'Timer cancelled');break;
    case 'import':$('#files').click();break;
    case 'folder':$('#folder').click();break;
    case 'close':panel.close();break;
    case 'queue':showQueue();break;
    case 'jump':queue.at=n;engine.select();break;
    case 'unqueue':queue.removeAt(n);sync();break;
    case 'raise':case 'lower':{
      const j=n+(a==='raise'?-1:1);
      [queue.list[n],queue.list[j]]=[queue.list[j],queue.list[n]];
      sync();break;
    }
    case 'playNext':case 'enqueue':
      queue.enqueue(v,a==='playNext');panel.close();sync();
      notice(a==='playNext'?'Playing next':'Added to queue');break;
    case 'more':menu(v);break;
    case 'like':
      panel.close();likes=likes.includes(v)?likes.filter(s=>s!==v):[v,...likes];
      if(screen==='likes')render();else sync();break;
    case 'create':playlistForm(v);break;
    case 'editList':playlistForm('',true);break;
    case 'addTo':
      dialog('Add to playlist',option('create','New playlist','plus',v)+lists.map(l=>option('addSong',l.name,l.songs.includes(v)?'check':'music',l.id+':'+v)).join(''));break;
    case 'addSong':{
      const [id,song]=v.split(':'),l=listById(id);
      panel.close();if(l.songs.includes(song))return notice('Already in this playlist');
      l.songs.push(song);sidebar();render();notice('Added to '+l.name);break;
    }
    case 'removeSong':active().songs=active().songs.filter(s=>s!==v);panel.close();sidebar();render();break;
    case 'deleteList':dialog('Delete playlist?','<p>Your songs will stay in the library.</p>'+option('confirmList','Delete '+active().name,'trash'));break;
    case 'confirmList':lists.splice(lists.indexOf(active()),1);sidebar();go('playlists');break;
    case 'delete':dialog('Remove this song?','<p>This removes the browser copy and its playlist entries. The original file stays on your device.</p>'+option('erase','Remove '+tracks.get(v).title,'trash',v));break;
    case 'erase':panel.close();erase(v);break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');
  if(b)handle(b.dataset.a,b.dataset.v||'');
  if(e.target===panel){
    const rect=panel.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)panel.close();
  }
});
document.addEventListener('input',e=>{
  const input=e.target;
  if(input.classList.contains('seek'))engine.seek(+input.value);
  if(input.id==='volume'){audio.muted=false;audio.volume=+input.value;volume();save()}
  if(input.id==='search'){
    if(input.value||screen==='search')go(input.value?'search':'home');
  }
});
document.addEventListener('change',e=>{
  if(e.target.id==='files'){importFiles([...e.target.files]);e.target.value=''}
  if(e.target.id==='folder'){
    const files=[...e.target.files].filter(f=>f.type.startsWith('audio/')||/\.(mp3|m4a|aac|flac|ogg|opus|wav|aiff|webm)$/i.test(f.name));
    e.target.value='';
    if(files.length)importFiles(files);else notice('No audio files found in this folder.');
  }
  if(e.target.id==='sort'){sort=e.target.value;render()}
});
document.addEventListener('keydown',e=>{
  if(panel.open||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='Escape'){
    if(!full.hidden)full.hidden=true;
    else if(screen==='search'){go('home');$('#search').blur()}
    return;
  }
  if(e.target.matches('input,select,textarea'))return;
  if(e.key===' '&&current()){e.preventDefault();engine.toggle()}
  if(e.key==='/'){e.preventDefault();go('search')}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')engine.seek(engine.position()+(e.key==='ArrowRight'?10:-10));
  if(e.key.toLowerCase()==='m')handle('mute');
});
document.addEventListener('dragover',e=>{
  if(e.dataTransfer.types.includes('Files')){e.preventDefault();$('#drop').hidden=false}
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#drop').hidden=true});
document.addEventListener('drop',e=>{
  e.preventDefault();$('#drop').hidden=true;importFiles([...e.dataTransfer.files]);
});
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',save);
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    offline=true;$('#offline').textContent='Offline ready';
  }).catch(()=>notice('Offline setup failed. Reconnect and reload to try again.'));
}
audio.volume=state.volume??.8;
engine=player({audio,queue,tracks,cover,changed:sync,played,notice,progress});
if(current())engine.load(state.queue?.list?.[state.queue.at]===queue.id?state.position||0:0);
sidebar();render();

// Older imports may have a numeric fallback-art field. Ignore it, and look
// for embedded pictures in formats the previous version did not scan.
async function refreshPictures(){
  for(const t of [...tracks.values()]){
    if(t.picture||t.art===undefined||!(/\.(m4a|flac)$/i.test(t.file.name)))continue;
    const info=await tags(t.file).catch(()=>({}));
    if(!info.picture||!tracks.has(t.id))continue;
    t.picture=info.picture;
    if(current()===t)now();
    sidebar();render();
  }
}
refreshPictures();
