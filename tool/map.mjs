// Node adapter for the optional, user-supplied Floorplan 0.11 builder.
import {dashboard} from './dashboard.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {customize} from './viewer.mjs';

const [snapshot, traceFile, skill, dest] = process.argv.slice(2);
if(!dest)throw Error('Usage: node tool/map.mjs graph.json traces.json FLOORPLAN_SKILL NEW_DIRECTORY');
const graph=JSON.parse(fs.readFileSync(snapshot));
const traces=JSON.parse(fs.readFileSync(traceFile));
if(graph.schema!=='dart_atlas/1'||!Array.isArray(traces))throw Error('Invalid snapshot or traces');
const source=path.resolve(skill);
const safety=await import(pathToFileURL(path.join(source,'assets/page-safety.mjs')));
const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
const name=id=>nodes.get(id)?.name;
const parent=id=>nodes.get(id)?.parent;
const label=id=>[name(parent(id)),name(id)].join('.');
const db=Object.create(null);
const units=graph.nodes.filter(n=>n.kind==='file');
for(const n of units){
  if(!/^(lib|bin|test)\//.test(n.file)||n.file.split('/').includes('..')||n.file.includes('\\'))throw Error('Invalid source path');
  db[n.file]=[];
}
for(const n of graph.nodes){
  const rows=db[n.file], c=name(n.parent);
  if(['class','enum','extension','mixin'].includes(n.kind))rows.push([n.line,n.name,'','class']);
  if(n.kind==='field')rows.push([n.line,c,'','field',n.name,n.type]);
  if(n.parameters){
    const k=({constructor:'kurucu',method:'metot',getter:'getter',setter:'setter'})[n.kind]||n.kind;
    rows.push([n.line,c,n.name,'def',n.returns,n.parameters.map(p=>[p.name,p.type]),k,Number.MAX_SAFE_INTEGER]);
    for(const v of n.locals||[])rows.push([v.line,c,n.name,'local',v.name,v.type]);
  }
}
for(const e of graph.edges){
  const a=nodes.get(e.from),b=nodes.get(e.to);
  const row=[e.line,name(a.parent),a.name];
  if(e.kind==='calls')db[a.file].push([...row,'call',name(b.parent),b.name]);
  if(['reads','writes'].includes(e.kind)&&a.parent===b.parent)db[a.file].push([...row,'access',b.name]);
}
const output=path.resolve(dest);
fs.mkdirSync(output,{mode:0o700});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-'));
const cards=[];
function render(title,summary,parts,links,flow) {
  const files=new Map();
  const groups=parts.map(({title,kind,note,refs},i)=>{
    const lines=new Map(),paths=[];
    for(const ref of refs.filter(Boolean)){
      const f=ref.file;
      if(!db[f])throw Error('Trace points outside the supplied snapshot');
      if(!lines.has(f))lines.set(f,new Set());
      lines.get(f).add(ref.line);
      if(files.has(f))continue;
      paths.push(f);
      files.set(f,{path:f,name:path.basename(f),lang:'Dart',loc:nodes.get(f).lines,category:'code',repo:'.',desc:f});
    }
    const details=Array.from(lines,([f,ns])=>path.basename(f)+' · '+[...ns].sort((a,b)=>a-b).join(', ')).join('\n\n');
    return {id:'n'+i,label:title,summary:note,kind,paths,details};
  });
  const arch={audience:'developers',project:{name:title,summary,entrypoints:[]},nodes:groups,edges:links,flows:flow?[{id:'trace',title:title+' · İzle',steps:groups.slice(0,flow).map(g=>({node:g.id,note:g.summary}))}]:[]};
  const scan={rootName:'DartAtlas',repos:[{name:'DartAtlas',path:'.'}],files:[...files.values()],edges:flow?[]:graph.edges.filter(e=>e.kind==='imports'),routes:[],http:[],hosts:[],externals:[],extEdges:[]};
  fs.writeFileSync(path.join(tmp,'architecture.json'),JSON.stringify(arch));
  fs.writeFileSync(path.join(tmp,'scan.json'),JSON.stringify(scan));
  execFileSync(process.execPath,[path.join(source,'scripts/build.mjs'),'.','--arch','architecture.json','--scan','scan.json','--out','board','--unattended'],{cwd:tmp,stdio:['ignore','pipe','pipe']});
  const html=fs.readFileSync(path.join(tmp,'board/index.html'),'utf8');
  const filename='map-'+cards.length+'.html';
  fs.writeFileSync(path.join(output,filename),customize(html,Object.fromEntries([...files.keys()].map(f=>[f,db[f]])),safety));
  cards.push({filename,title,summary,search:[...files.keys(),...groups.map(x=>x.summary)].join(' ')});
}
function trace(z){
  const parts=[],links=[];
  function step(title,kind,note,refs,link='call'){
    const i=parts.length;
    if(i)links.push({from:'n'+(i-1),to:'n'+i,kind:link,label:link==='config'?'Varsayılan':title});
    parts.push({title,kind,note,refs});
  }
  const key=label(z.entry);
  const routes=[...new Set(z.ui.filter(x=>x.kind==='route').map(x=>x.value))];
  const views=[...new Set(z.ui.filter(x=>x.kind==='calls').map(x=>name(parent(x.from))))];
  const origin=routes.join(', ')||views.join(', ');
  const status=z.constructors.length?'Varsayılan kurucu yolu':'Cubit oluşturma noktası doğrulanamadı';
  const api=z.verb+' '+z.path;
  step('Ekran','ui',origin+' → '+key+'()',[...z.ui,...z.constructors]);
  for(const [i,b] of z.bindings.entries()){
    step(i?name(parent(b.call.owner)):'Durum yönetimi',i?'data':'feature',
      label(b.call.owner)+' → '+label(b.call.target)+'. '+b.default.param+' verilmezse '+name(parent(b.target))+' seçilir.',
      [b.call,b.default],i?'config':'call');
  }
  const ep=z.endpoint, [base,get,reg]=z.service;
  step('Veri isteği','data',label(ep.owner)+' → '+name(ep.target)+' · '+z.path,[ep,z.literal],'config');
  step('Servis seçimi','config',name(get.owner)+' → '+name(reg.type)+'. Varsayılan kayıt '+name(reg.implementation)+'.',z.service,'config');
  step('Ağ katmanı','service',label(z.network.owner)+' → '+z.verb,[z.network],'config');
  step(api,'external','İstemci hedefi. Canlı istek gönderilmedi.',[],'http');
  const count=parts.length;
  if(z.tests.length){
    parts.push({title:'İlgili testler',kind:'test',note:z.tests.length+' doğrudan çağrı bulundu. Testler çalıştırılmadı.',refs:z.tests});
    [z.entry,...z.bindings.map(b=>b.target)].forEach((id,j)=>{
      if(z.tests.some(t=>t.to===id))links.push({from:'n'+count,to:'n'+(j+1),kind:'call',label:'Test'});
    });
  }
  render(key+'()',origin+' · '+api+' · '+status+'. Statik analiz, çalışma anında farklı olabilir.',parts,links,count);
}
try{
 for(const z of traces)trace(z);
 if(!traces.length){
   const folders=Map.groupBy(units,u=>u.file.split('/').slice(0,-1).slice(0,2).join('/'));
   render('DartAtlas','Dosya bağlantıları · Desteklenen ekran akışı bulunamadı.',
     [...folders].map(([title,refs])=>({title,refs,note:refs.length+' dosya',kind:title.startsWith('test')?'test':'library'})),[],0);
 }
 const index=fs.readFileSync(new URL('index.html',import.meta.url),'utf8');
 fs.writeFileSync(path.join(output,'index.html'),index.replace('__APP__',()=>fs.readFileSync(new URL('app.js',import.meta.url),'utf8')).replace('__DATA__',()=>safety.scriptJson(dashboard(graph,traces,cards))));
 console.log(cards.length+' maps: '+path.join(output,'index.html'));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
