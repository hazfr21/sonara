const VERSION='sonara-shell-v1';
const FILES=['./','./index.html','./style.css','./app.js','./music.js','./render.js',
  './art.js','./library.js','./queue.js','./playback.js','./icons.js','./app.webmanifest',
  './icon.svg','./apple-touch-icon.png','./app-192.png','./app-512.png'];
const allowed=new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(
  caches.open(VERSION).then(cache=>cache.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))
));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith('sonara-shell-')&&name!==VERSION)await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  url.search='';
  if(!allowed.has(url.href))return;
  e.respondWith(caches.open(VERSION).then(async cache=>
    (await cache.match(url.href))||fetch(e.request)));
});
