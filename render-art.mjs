// Deterministic cover prints. The wide composition leaves room for the player.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const {createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas');
const palettes = [
  ['#251f49','#a94a66','#ff985c','#ffe29c','#ffae63','#803b55','#221934','#100f21'],
  ['#090829','#202271','#676cee','#faa6b8','#ffc0de','#343665','#14173f','#080a26'],
  ['#193c48','#417d86','#c1e2cd','#f6f0ca','#d3ecd6','#589495','#134149','#08232a'],
  ['#852b41','#cf6452','#fead84','#fff0cf','#ffb885','#da5e45','#652638','#311934'],
  ['#090821','#4c3077','#b677c1','#ffc3be','#ffbcce','#764482','#321944','#120b28'],
  ['#071d3d','#14538a','#4caae5','#d9fafb','#bdfafb','#3478a5','#103458','#07152a'],
  ['#592044','#ca4142','#fd8252','#ffe69a','#ffbb69','#af4430','#67233a','#32152d'],
  ['#3e8391','#92c2b2','#fedda0','#fff1c6','#ffe19b','#b0a05d','#486050','#192e35'],
  ['#0a0c1d','#19244b','#47447b','#ff9898','#ffafad','#4c4577','#232040','#0d0e19']
];

function draw(index, wide=false) {
  const w=wide?1800:560, h=560, c=createCanvas(w,h);
  const g=c.getContext('2d',{willReadFrequently:true});
  let seed=1073+1927*index;
  const rand=()=> (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const p=palettes[index%palettes.length];
  const sx=wide?w*.72:w*(index%2?.45:.57), sy=wide?220:207, horizon=wide?363:366;
  function grad(top,bottom,...colors) {
    const fill=g.createLinearGradient(0,top,0,bottom);
    colors.forEach((v,i)=>fill.addColorStop(i/(colors.length-1),v));
    return fill;
  }
  function disk(x,y,r,color) {
    g.fillStyle=color; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  }
  function glow(x,y,r,color) {
    const a=g.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,color); a.addColorStop(1,color.slice(0,7)+'00'); disk(x,y,r,a);
  }
  function line(x,y,x1,y1,color,width=1) {
    g.strokeStyle=color; g.lineWidth=width; g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke();
  }
  // Fractal height field for each distant ridge.
  function ridge(amp,roughness=.53) {
    const v=new Float32Array(w);
    for (let step=256;step>=1;step/=2) {
      let a=rand()-.5, b=rand()-.5;
      for (let x=0;x<w;x++) {
        if(x%step===0){ a=b; b=rand()-.5; }
        v[x]+=amp*(a+(b-a)*(x%step)/step);
      }
      amp*=roughness;
    }
    return v;
  }
  function pine(x,y,size,color) {
    line(x,y,x,y-size,color,Math.max(1,size*.025));
    for(let k=1;k<16;k++){
      const up=y-size+size*k*.057;
      const d=(.4+rand()*.6)*k*size*.012;
      g.fillStyle=color;g.beginPath();g.moveTo(x,up-size*.18);
      g.lineTo(x-d,up);g.lineTo(x+d*.82,up+size*.04);g.fill();
    }
  }
  g.fillStyle=grad(0,horizon,p[0],p[1],p[2],p[3]);g.fillRect(0,0,w,h);
  glow(sx,sy,wide?670:320,p[4]+'ab');
  for(let k=0;k<w/2;k++){
    const y=rand()*horizon*.75;
    disk(rand()*w,y,rand()**5*1.45+.19,'rgba(255,250,230,'+(rand()*(1-y/horizon))+')');
  }
  const planet=index===4||index===8;
  if (planet) {
    const r=index===4?134:104;
    glow(sx,sy,235,p[4]+'ce');
    disk(sx,sy,r,grad(sy-r,sy+r,p[3],p[1],p[0],p[0]));
    g.save();g.translate(sx,sy);g.rotate(-.44);
    for(let k=0;k<110;k++){
      const d=rand()*75;
      g.beginPath();g.ellipse(0,0,r+35+d,23+d*.25,0,-.59,3.71);
      g.strokeStyle=p[3]+(k%9?'28':'a8');g.lineWidth=.8;g.stroke();
    }
    g.restore();
  } else {
    const radius=wide?100:[76,92,63,93,85,44,110,66][index];
    glow(sx,sy,radius*2.6,p[3]+'9a');
    disk(sx,sy,radius,grad(sy-radius,sy+radius,'#ffffe7',p[3],p[4]));
  }
  for(let n=0;n<(wide?45:19);n++){
    const cx=rand()*w,cy=rand()*290+38,span=rand()*240+40;
    for(let k=0;k<21;k++){
      const d=rand()-.5;
      line(cx+d*span,cy+rand()*9,cx+d*span+rand()*span*.52,cy+rand()*8,p[3]+'12',rand()*2);
    }
  }
  const city=index===1, dunes=index===6;
  for(let layer=0;layer<5;layer++){
    const f=ridge(dunes?112:81+layer*11,dunes?.23:.55);
    const fill=grad(118,horizon,p[5],p[5],p[4]);
    g.fillStyle=[fill,p[5]+'aa',p[5],p[6]+'c9',p[6]][layer];
    const heights=[];
    for(let x=0;x<w;x++){
      const side= Math.min(1.56,Math.abs(x-sx)/425);
      const y=heights[x]=Math.min(horizon,282+layer*26+f[x]-(side*(80+layer*21))+
        22*Math.sin(x/95+layer*1.4+index)+16*Math.cos(x/46+layer*3));
      g.fillRect(x,y,1,h-y);
    }
    if(layer>=3&&!city&&!dunes) {
      for(let x=0;x<w;x+=1+rand()*4){
        if(heights[x|0]<horizon-3)pine(x,heights[x|0]+2,3+rand()**2*(layer===4?22:9),p[6]);
      }
    }
    if(layer===2)glow(sx,sy+92,wide?390:145,p[4]+'72');
  }
  if(city) for(let layer=0;layer<3;layer++){
    for(let x=0;x<w;){
      const bw=(9+rand()*23)*(1+layer*.45);
      const y=95+layer*75+rand()*133+88*Math.cos((x-sx)*.012);
      g.fillStyle=[p[5],p[6],p[7]][layer];g.fillRect(x,y,bw,h-y);
      g.fillStyle='#becfff36';g.fillRect(x,y,2,h-y);
      line(x+bw/3,y,x+bw/3,y-17,p[7]);disk(x+bw/3,y-17,1.6,'#ff507f');
      for(let a=x+4;a<x+bw-2;a+=5) for(let b=y+5;b<horizon;b+=7) {
        if(rand()<.34){g.fillStyle=rand()<.25?'#ffb891':'#89aaff';g.fillRect(a,b,2,rand()*4);}
      }
      x+=bw;
    }
  }
  // Reflect the sky and the skyline in broken strips on the water.
  if(!dunes) {
    const reflection=createCanvas(w,horizon);
    reflection.getContext('2d').drawImage(c,0,0);
    for(let y=horizon;y<h;y++){
      const t=(y-horizon)/(h-horizon);
      const shift=(rand()-.5)*(8+t*110);
      g.drawImage(reflection,0,horizon-1-Math.floor((y-horizon)*.92+rand()*5),w,1,shift,y,w,1);
      g.fillStyle=p[6]+(rand()>.45?'57':'7b');g.fillRect(0,y,w,1);
      const x=sx+(rand()-.5)*(46+t*120);
      line(x-5-rand()*31,y,x+rand()*51,y,p[3]+(rand()>.55?'bf':'60'),1+rand());
    }
    g.fillStyle=grad(horizon,h,p[7]+'00',p[7]+'99');g.fillRect(0,horizon,w,h-horizon);
    for(let i=0;i<w*2;i++){
      const x=rand()*w,y=horizon+rand()*(h-horizon);
      line(x,y,x+rand()*29,y,rand()<.5?p[7]+'34':p[3]+'25');
    }
  }
  for(let layer=0;layer<2;layer++){
    const f=ridge(68,dunes?.25:.55);
    for(let x=0;x<w;x++){
      const side=Math.abs(x-sx)/(wide?525:338);
      const y=h+70+layer*95-side*(dunes?95:360)+f[x]+42*Math.sin(x/99+layer);
      if(y>h+35||y<horizon&&city)continue;
      const color=layer?p[7]:p[6];
      g.fillStyle=color;g.fillRect(x,y,1,h-y);
      if(!city&&!dunes&&x%4===0)pine(x,y+8,(.23+rand()**2)*Math.min(1,side)*(layer?176:62),color);
    }
  }
  if(!planet&&!city) for(let i=0;i<8;i++){
    const x=sx-105-rand()*(wide?260:126),y=sy-15-rand()*85, s=rand()*7+3;
    g.strokeStyle=p[7]+'be';g.lineWidth=1.6;g.beginPath();g.moveTo(x-s,y-s*.49);
    g.quadraticCurveTo(x-s*.36,y-s*.46,x,y);g.quadraticCurveTo(x+s*.16,y-s*.59,x+s,y-s*.76);g.stroke();
  }
  const frame=g.getImageData(0,0,w,h);
  for(let i=0;i<frame.data.length;i+=4){
    const grain=(rand()+rand()-1)*18;
    for(let j=0;j<3;j++)frame.data[i+j]+=grain;
  }
  g.putImageData(frame,0,0);
  return c.toBuffer('image/webp',wide ? 73 : 77);
}

const folder=new URL('./covers/',import.meta.url);
mkdirSync(folder,{recursive:true});
for(let i=0;i<palettes.length;i++){
  writeFileSync(new URL(i+'.webp',folder),draw(i));
  if([0,2,4].includes(i))writeFileSync(new URL(i+'-wide.webp',folder),draw(i,true));
}
