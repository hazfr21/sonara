export function shuffled(list) {
  const copy=[...list];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

export class Queue {
  constructor(ids,saved={}) {
    const valid=new Set(ids);
    const keep=list=>list?.filter(id=>valid.has(id))||[];
    const old=saved.list||[];
    this.list=keep(old);
    // Count surviving entries before the cursor, including repeated tracks.
    const offset=keep(old.slice(0,Math.max(saved.at||0,0))).length;
    this.at=this.list.length?Math.min(offset,this.list.length-1):0;
    this.normal=keep(saved.normal);
    if(!this.list.length){this.list=[...ids];this.normal=[]}
    this.repeat=['off','all','one'].includes(saved.repeat)?saved.repeat:'all';
  }
  get id(){return this.list[this.at]}
  get mixed(){return this.normal.length>0}
  start(ids,id,mix=this.mixed){
    this.list=[...ids];this.at=Math.max(0,ids.indexOf(id));this.normal=[];
    if(mix)this.shuffle();
  }
  addImports(incoming,previous){
    if(!this.list.length){this.start(incoming,incoming[0],false);return}
    // Extend the whole-library queue without changing a custom play order.
    const entire=this.list.length===previous.length&&new Set(this.list).size===previous.length;
    if(entire){this.list.push(...incoming);if(this.mixed)this.normal.push(...incoming)}
  }
  shuffle(){
    if(!this.list.length)return;
    const current=this.id;
    if(this.mixed){
      this.list=this.normal;this.normal=[];this.at=this.list.indexOf(current);
    }else{
      this.normal=this.list;
      this.list=[current,...shuffled(this.list.filter((_,i)=>i!==this.at))];this.at=0;
    }
  }
  enqueue(id,next=false) {
    this.list.splice(next?this.at+1:this.list.length,0,id);
    if(this.mixed)this.normal.splice(next?this.normal.indexOf(this.id)+1:this.normal.length,0,id);
  }
  advance(automatic=false) {
    if(!this.list.length)return false;
    if(automatic&&this.repeat==='one')return true;
    if(this.at<this.list.length-1){this.at++;return true;}
    if(automatic&&this.repeat!=='all')return false;
    this.at=0;return true;
  }
  previous(){if(this.list.length)this.at=(this.at+this.list.length-1)%this.list.length}
  removeAt(index) {
    if(index<=this.at||index>=this.list.length)return;
    const [id]=this.list.splice(index,1);
    if(this.mixed)this.normal.splice(this.normal.lastIndexOf(id),1);
  }
  forget(id,fallback) {
    const at=this.list.slice(0,this.at).filter(s=>s!==id).length;
    this.list=this.list.filter(s=>s!==id);
    this.normal=this.normal.filter(s=>s!==id);
    if(!this.list.length)this.list=[...fallback];
    this.at=this.list.length?Math.min(at,this.list.length-1):0;
  }
}
