const VERSION='sonara-shell-v2';
const FILES=['./','./index.html','./style.css','./app.js','./music.js','./render.js',
  './art.js','./library.js','./queue.js','./playback.js','./icons.js','./app.webmanifest',
  './icon.svg','./apple-touch-icon.png','./app-192.png','./app-512.png',
  './covers/0.webp',
  './covers/0-wide.webp',
  './covers/1.webp',
  './covers/2.webp',
  './covers/2-wide.webp',
  './covers/3.webp',
  './covers/4.webp',
  './covers/4-wide.webp',
  './covers/5.webp',
  './covers/6.webp',
  './covers/7.webp',
  './covers/8.webp'];
const allowed=new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(
  caches.open(VERSION).then(cache=>cache.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())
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
