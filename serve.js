// Small development server for local testing. No uploads or third-party packages.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css',
  '.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png'};
http.createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path==='/'?'index.html':path.slice(1);
  const type=types[extname(file)];
  if(!type||!/^(?:covers\/)?[\w.-]+$/.test(file)){res.writeHead(404).end();return}
  try {
    const data=await readFile(new URL(file,import.meta.url));
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'}).end(data);
  }catch{res.writeHead(404).end()}
}).listen(4173,'127.0.0.1',()=>console.log('Sonara at http://127.0.0.1:4173/'));
