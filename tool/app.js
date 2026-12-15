const $=s=>document.querySelector(s);
function readSnapshot(){
  const raw=JSON.parse($('#data').textContent);
  if(!raw.graph)return raw;
  return {...dashboard(raw.graph,raw.traces,[],ui),project:raw.project,changed:raw.changed,editorRoot:raw.editorRoot};
}
localizeViewer();
const data=readSnapshot();
const {nodes,edges,screens,flows,estimated,routeCount,fallback,project=ui('Proje','Project')}=data;
const m=atlasModel(data);
const changedFiles=new Set(data.changed);
function changes(parent,id){
  if(nodes[id]&&changedFiles.has(m.path(id)))parent.append(el('span',ui('Git · dosya değişti','Git · file changed'),'git'));
}
function editor(parent,id,line=nodes[id]?.line){
  if(!data.editorRoot||!nodes[id]||!Number.isInteger(line))return;
  const root=new URL(data.editorRoot),parts=m.path(id).split('/');
  if(root.protocol!=='file:'||root.host||parts.some(p=>!p||p==='..'||p==='.'||p.includes('\\')))return;
  const a=el('a',ui('VS Code’da aç ↗','Open in VS Code ↗'),'ide');
  a.href='vscode://file'+root.pathname+parts.map(encodeURIComponent).join('/')+':'+line;
  parent.append(a);
}
function relatedTests(ids,parent){
  const hits=new Map();
  for(const id of new Set(ids)){
    for(const [from,,type,line] of m.incoming.get(id)||[]){
      if(!m.path(from).startsWith('test/')||!['calls','creates','references'].includes(type))continue;
      hits.set(from+'-'+line+'-'+id,{from,line,id});
    }
  }
  const detail=el('details');
  detail.append(el('summary',ui('Doğrudan test bağlantıları · ','Direct test links · ')+hits.size));
  if(!hits.size)detail.append(el('p',ui('Taramada doğrudan bağlantı yok. Test kapsamı bilinmiyor.','None in this scan. Coverage is unknown.')));
  list([...hits.values()],({from,line,id})=>{
    detail.append(choice(from,loc(from,line)+' → '+name(id)));
    editor(detail,from,line);
  },detail);
  parent.append(detail);
}
const tabs=[...document.querySelectorAll('nav button')];
const tree=$('#tree'), viewport=$('#viewport'), side=$('aside'), input=$('input'), results=$('#results');
const kinds={file:ui('Dosya','File'),class:ui('Sınıf','Class'),method:ui('Metot','Method'),field:ui('Alan','Field'),getter:ui('Okuyucu','Getter'),setter:ui('Yazıcı','Setter'),constructor:ui('Kurucu','Constructor'),function:ui('Fonksiyon','Function'),enum:'Enum',variable:ui('Değişken','Variable'),extension:ui('Uzantı','Extension'),mixin:'Mixin'};
const verbs={typeArgument:ui('Tür argümanı','Type argument'),calls:ui('Çağrı','Call'),references:ui('Metot referansı','Method reference'),creates:ui('Oluşturma','Creation'),reads:ui('Okuma','Read'),writes:ui('Yazma','Write'),imports:ui('İçe aktarma','Import'),extends:ui('Kalıtım','Extends'),implements:ui('Arayüz','Implements'),with:'Mixin',default:ui('Varsayılan uygulama','Default implementation')};
const fmt=n=>n.toLocaleString(ui('tr-TR','en-US'));
const kind=id=>typeof id==='string'?ui('Klasör','Folder'):kinds[nodes[id].kind]||nodes[id].kind;
const loc=(i,line=nodes[i].line)=>m.path(i)+' · '+line;
const name=id=>id===null?project:m.label(id);
const historyStack=[];
let selected=null,view=0,reverse,zoom=1,dependencies=false;
const offsets=new Map(), expanded=new Set();
const fileErrors=m.files.filter(i=>nodes[i].errors);
const starts=[...nodes.keys()].filter(i=>['method','function'].includes(nodes[i].kind));
const active=starts.filter(i=>m.outgoing.get(i)?.some(e=>['calls','creates','references'].includes(e[2])));
const entries=active.filter(i=>nodes[i].name==='main'&&nodes[i].kind==='function');
const frequent=starts.filter(i=>m.incoming.has(i)).sort((a,b)=>m.incoming.get(b).length-m.incoming.get(a).length);
$('#project').textContent=project;
document.title=project+' · DartAtlas';
function el(tag,text,cls){
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  if(cls)e.className=cls;
  return e;
}
function btn(text,fn,cls){
  const b=el('button',text,cls);b.onclick=fn;return b;
}
function choice(id,description){
  const b=btn(name(id),()=>select(id));
  if(description)b.append(el('small',description));
  return b;
}
function select(id,record=true){
  if(record && id!==selected)historyStack.push(selected);
  if((selected===null)!==(id===null))filters.resetContext();
  selected=id;results.replaceChildren();refresh();
}
const navigation=navigationModel(screens,nodes,m,flows);
const filters=graphFilters();
const journeys=screenWorkspace();
const player=createPlayer();
const explorer=createExplorer(player);
valueWorkspace(data.values);
function refresh(){
  player.update();
  explorer.update();
  journeys.update();
  offsets.clear();expanded.clear();
  const toggle=$('#dependencies');
  toggle.hidden=view!==0||!(typeof selected==='string'||nodes[selected]?.kind==='file');
  if(toggle.hidden)dependencies=false;
  toggle.setAttribute('aria-pressed',dependencies);
  toggle.textContent=dependencies?ui('Yapıya dön','Back to structure'):ui('Bağımlılıkları göster','Show dependencies');
  reverse=view===3&&selected!==null?m.impact(selected):null;
  if(reverse && reverse.size<=7 && viewport.clientWidth>850){
    reverse.get(selected).forEach((x,i)=>{if(reverse.get(x.id)?.length)expanded.add('r-'+i)});
  }
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===view));
  $('#back').disabled=!historyStack.length;
  const crumbs=$('#crumbs');crumbs.replaceChildren();
  const trail=[null];
  if(selected!==null){
    const f=typeof selected==='string'?selected:m.path(selected);
    const parts=f.split('/');
    if(typeof selected==='number')parts.pop();
    parts.forEach((_,i)=>trail.push(parts.slice(0,i+1).join('/')));
    if(typeof selected==='number'){
      const chain=[];
      for(let i=selected;i!=null;i=nodes[i].parent)chain.unshift(i);
      trail.push(...chain);
    }
  }
  function breadcrumb(full){
    crumbs.replaceChildren();
    const keep=(window.innerWidth||1000)<700?1:3;
    trail.forEach((id,i)=>{
      if(!full && trail.length>keep+2 && i>0 && i<trail.length-keep){
        if(i===1){
          const more=btn('…',()=>breadcrumb(true),'ellipsis');
          more.title=ui('Tam yolu göster','Show full path');
          more.setAttribute('aria-label',more.title);
          crumbs.append(' / ',more);
        }
        return;
      }
      if(i)crumbs.append(' / ');
      const b=choice(id);
      b.title=name(id);
      if(keep>1 && i===trail.length-1 && typeof id==='number' && nodes[nodes[id].parent]?.kind!=='file'){
        b.textContent=name(id).split('.').at(-1);
      }
      crumbs.append(b);
    });
    crumbs.scrollLeft=full?0:crumbs.scrollWidth;
  }
  breadcrumb(false);
  render(true);
  side.scrollTop=0;
}
function suggestions(){
  results.replaceChildren();
  if(!input.value.trim())return;
  const ids=m.search(input.value).filter(i=>i!==selected);
  if(!ids.length)results.append(el('p',ui('Başka eşleşme yok.','No other matches.')));
  let offset=0;
  function more(){
    results.querySelector('.more')?.remove();
    for(const i of ids.slice(offset,offset+30))results.append(choice(i,kind(i)+' · '+loc(i)));
    offset+=30;
    if(offset<ids.length)results.append(btn(ui('Daha fazla göster','Show more'),more,'more'));
  }
  more();
}
input.oninput=suggestions;
input.onfocus=suggestions;
$('#finder').onkeydown=e=>{
  const list=[input,...results.querySelectorAll('button')],i=list.indexOf(e.target);
  if(e.key==='Escape'){input.focus();results.replaceChildren()}
  if(e.key==='Enter'&&i===0)list[1]?.click();
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();list[i+(e.key==='ArrowDown'?1:-1)]?.focus()}
};
document.addEventListener('pointerdown',e=>{if(!$('#finder').contains(e.target))results.replaceChildren()});
$('#finder').onfocusout=e=>{if(!$('#finder').contains(e.relatedTarget))results.replaceChildren()};
tabs.forEach((t,i)=>t.onclick=()=>{view=i;refresh()});
$('#dependencies').onclick=()=>{filters.reset();dependencies=!dependencies;refresh()};
$('#back').onclick=()=>select(historyStack.pop(),false);
$('#reset').onclick=()=>{historyStack.length=0;view=0;input.value='';select(null,false)};

function flowRank(item){
  return item.evidence.some(e=>e[2]==='calls')?0:item.evidence.some(e=>e[2]==='creates')?1:2;
}
function relations(id){
  if(view===0){
    if(dependencies)return m.dependencies(id);
    if(id!==null){
      const members=m.members(id);
      if(members.length||typeof id==='string')return members.map(id=>({id}));
      return (m.outgoing.get(id)||[]).map(e=>({id:e[1],evidence:[e],leaf:true}));
    }
    // Flatten lib at the top, keeping full paths for selection and breadcrumbs.
    return m.members('').flatMap(x=>x==='lib'?m.members(x):[x]).map(id=>({id}));
  }
  if(view===1)return m.pages(id);
  if(id===null){
    const ids=view===2?[...new Set([...entries,...flows.map(f=>f.entry),...active])]:frequent;
    return ids.map(id=>({id,start:true}));
  }
  if(view===2)return m.neighbors(id).sort((a,b)=>flowRank(a)-flowRank(b)).map(item=>({...item,binding:m.inferred(id,item.id)}));
  return reverse?.get(id)||[];
}
function desc(item){
  const {id,evidence,route,start}=item;
  if(item.walk)return item.detail;
  if(view===3&&filters.type()==='indirect'&&evidence?.length)return '→ '+name(evidence[0][1]);
  if(item.dependency)return quantity(evidence.length,'içe aktarma','imports');
  if(item.inferred)return ui('Kurucu · satır ','Constructor · line ')+evidence[0][3];
  if(route)return route===name(id)?ui('Sınıf adına göre','Based on class name'):route;
  if(evidence?.length){
    const types=[...new Set(evidence.map(e=>verbs[e[2]]))].join(' · ');
    return types+' · '+(evidence.length===1?ui('satır ','line ')+evidence[0][3]:quantity(evidence.length,'bağlantı','links'));
  }
  if(start)return view===3?quantity(m.incoming.get(id).length,'gelen bağlantı','incoming links'):m.path(id).split('/').pop();
  if(typeof id==='string')return quantity(m.contents.get(id).length,'dosya','files');
  const count=m.members(id).length;
  return count?quantity(count,'tanım','declarations'):nodes[id].errors?ui('Analiz hatası','Analysis error'):ui('Satır ','Line ')+nodes[id].line;
}
function empty(){
  return [dependencies?ui('Kapsam dışındaki bir proje dosyasına aktarım yok.','No imports from outside this selection.'):ui('Alt tanım veya doğrudan bağlantı yok.','No nested declarations or direct links.'),
    screens.length?ui('Bu seçimle ilişkili ekran veya olası hedef saptanamadı.','No related screens or destinations found.'):ui('Rota veya Page / Screen sınıfı bulunamadı.','No routes or Page / Screen classes found.'),
    ui('Proje içinde çözümlenmiş çağrı, kurucu veya metot referansı bulunamadı.','No resolved calls, constructors or method references in this project.'),
    ui('Gelen bağlantı bulunamadı. Dinamik kullanımlar gözden kaçabilir.','No incoming links found. Dynamic uses may be missing.')][view];
}
function branch(item,key,ancestors,children){
  const root=key==='r',id=item.id,cycle=ancestors.has(id);
  const box=el('div',null,item.inferred?'branch inferred':'branch');
  const cls=typeof id==='number'?(m.path(id).startsWith('test/')?'test':nodes[id].kind):'folder';
  const card=el('div',null,'node '+(root?'root':cls));
  const face=btn('',()=>root?fit():item.walk?explorer.advance(item):view===1&&key.split('-').length===2?journeys.follow(item):select(id));
  const caption=item.walk?item.caption:cls==='test'?'Test · '+kind(id):item.inferred?ui('Olası varsayılan','Possible default'):root?(id===null?ui('Proje','Project'):kind(id)):cycle?ui('Döngü','Cycle'):item.association?ui('İlgili ekran','Related screen'):item.link?ui('Olası hedef','Possible destination'):kind(id);
  const title=el('b');
  name(id).split(/(?<=\.)/).forEach((part,i)=>{if(i)title.append(el('wbr'));title.append(part)});
  face.append(el('span',caption,'badge'),title,el('small',root?$('#caption').textContent.split(' · ').at(-1):desc(item)));
  face.title=root?ui('Haritayı sığdır','Fit map'):typeof id==='string'?id:loc(id);
  changes(face,id);
  card.append(face);
  if(!root&&!item.start&&!item.association)box.append(el('i',null,'arrow'));
  box.append(card);
  if(!root&&!cycle&&!item.start&&!item.walk){
    const binding=item.binding;
    const implicit=item.evidence?.every(e=>e[2]==='creates')&&nodes[id]?.kind==='class';
    const available=view===3?reverse?.get(id)?.length:view===0?(dependencies?m.dependencies(id).length:m.members(id).length):
      view===1?screens.find(s=>s.page===id)?.links.length:
      !implicit && (binding || m.neighbors(id).length);
    if(available&&!(view===3&&['direct','indirect'].includes(filters.type()))){
      const open=expanded.has(key);
      const toggle=btn(open?'−':'+',()=>{
        if(open)expanded.delete(key);else expanded.add(key);
        render(false,key);
      },'expand');
      toggle.setAttribute('aria-label',name(id)+(open?ui(' dalını kapat',' · collapse branch'):ui(' dalını aç',' · expand branch')));
      toggle.setAttribute('aria-expanded',open);
      card.append(toggle);
      if(open){
        children=filters.filter(relations(id),false);
        if(binding)children.unshift({id:binding.target,inferred:true,
          evidence:[[binding.owner,binding.target,'default',binding.line]]});
      }
    }
  }
  card.dataset.key=key;
  if(children){
    if(!children.length){
      const message=root&&$('#filterToggle').textContent.includes(' · ')?ui('Filtrelerle eşleşme yok. Filtreleri değiştir.','No matches. Adjust filters.'):empty();
      box.append(el('div',message,'empty'));return box;
    }
    const group=el('div',null,'children');
    const offset=offsets.get(key)||0, size=6;
    const next=new Set([...ancestors,id]);
    children.slice(offset,offset+size).forEach((child,i)=>{
      group.append(branch(child,key+'-'+(offset+i),next));
    });
    if(children.length>size){
      const pager=el('div',null,'pager');
      for(const delta of [-size,size]){
        const b=btn(delta<0?'‹':'›',()=>{offsets.set(key,offset+delta);if(explorer.active())explorer.draw();else render(false,key)});
        b.disabled=offset+delta<0||offset+delta>=children.length;
        b.setAttribute('aria-label',delta<0?ui('Önceki grup','Previous group'):ui('Sonraki grup','Next group'));
        if(delta>0)pager.append((offset+1)+'–'+Math.min(offset+size,children.length)+' / '+fmt(children.length));
        pager.append(b);
      }
      group.append(pager);
    }
    box.append(group);
  }
  return box;
}
function render(reset,key){
  const indirect=reverse&&filters.type()==='indirect';
  const raw=indirect?[...reverse.values()].slice(1).flat():filters.candidates(relations(selected));
  const items=filters.filter(raw);
  filters.controls(raw.length-items.length);
  const home=selected===null;
  const captions=home?[ui('Proje yapısı','Project structure'),ui('Ekran dizini','Screen index'),ui('İşleme başlamak için bir metot seç','Select a method to start'),ui('Bir tanım seç · Gelen bağlantı sayısına göre','Choose a declaration · Sorted by incoming links')]:
    [ui('Alt tanımlar','Nested declarations'),ui('Ekran ilişkileri','Screen relationships'),ui('İleri yönde statik ilişkiler','Outgoing static links'),ui('Geriye doğru olası etkiler','Potential impact upstream')];
  if(dependencies)captions[0]=ui('Proje içi bağımlılıklar','Project dependencies');
  if(items[0]?.leaf)captions[0]=ui('Doğrudan kod bağlantıları','Direct code links');
  const counts=reverse?quantity(items.length,indirect?'dolaylı':'doğrudan',indirect?'indirect':'direct'):fmt(items.length)+' '+countLabel(items.length,(home?[ui('öğe','items'),ui('ekran','screens'),ui('başlangıç','entry points'),ui('tanım','declarations')][view]:[ui('öğe','items'),ui('ekran','screens'),ui('hedef','targets'),ui('tanım','declarations')][view]));
  $('#caption').textContent=captions[view]+' · '+counts;
  $('#legend').textContent=[ui('İçerir','Contains'),ui('Kesikli çizgi · Olası ilişki','Dashed line · Possible link'),ui('Çağrı, kurucu veya referans','Call, constructor or reference'),ui('Oklar bağımlılığı gösterir','Arrows point to dependencies')][view];
  if(dependencies||items[0]?.leaf)$('#legend').textContent=ui('Oklar kod bağımlılığını gösterir','Arrows point to code dependencies');
  tree.className=reverse?'reverse':view===1?'possible':'';
  const summary=journeys.summary();
  $('#filterToggle').hidden=summary;
  if(summary)$('#filterPanel').hidden=true;
  else tree.replaceChildren(branch({id:selected},'r',new Set(),items));
  if(reset){
    inspect(items);
    fit();
  }else{
    const node=tree.querySelector('[data-key="'+key+'"]');
    const target=node?.parentElement.querySelector('.children .node')||node;
    target?.scrollIntoView({block:'nearest',inline:'nearest'});
    node?.querySelector('.expand')?.focus({preventScroll:true});
  }
}
function scale(value){
  zoom=Math.max(.45,Math.min(1.6,value));tree.style.zoom=zoom;
}
function fit(){
  scale(1);
  if(window.innerWidth<=560){viewport.scrollTo(0,0);return}
  scale(Math.min(1,Math.max(.58,Math.min(viewport.clientWidth/tree.scrollWidth,viewport.clientHeight/tree.scrollHeight))));
  viewport.scrollTo(0,Math.max(0,(viewport.scrollHeight-viewport.clientHeight)/2));
}
$('#fit').onclick=fit;
$('#minus').onclick=()=>scale(zoom-.1);
$('#plus').onclick=()=>scale(zoom+.1);
let drag;
viewport.onpointerdown=e=>{
  if(e.target.closest('button')||e.pointerType!=='mouse'||e.button!==0)return;
  viewport.setPointerCapture(e.pointerId);viewport.classList.add('drag');
  drag=[e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop];
};
viewport.onpointermove=e=>{if(drag)viewport.scrollTo(drag[0]-e.clientX,drag[1]-e.clientY)};
viewport.onlostpointercapture=()=>{drag=null;viewport.classList.remove('drag')};
function section(text){side.append(el('h2',text))}
function note(text){side.append(el('p',text))}
function stats(pairs){
  const row=el('div',null,'row');
  for(const [label,n] of pairs){
    const cell=el('div',null,'stat');cell.append(el('b',fmt(n)),el('small',countLabel(n,label)));row.append(cell);
  }
  side.append(row);
}
function sites(parent,edges){
  list(edges,([from,to,k,line])=>{
    const b=view===3&&to===selected?btn(verbs[k],()=>select(from)):choice(from,verbs[k]+' → '+name(to));
    b.append(el('small',loc(from,line),'code'));
    parent.append(b);
  },parent);
}
function list(items,draw,parent=side){
  let offset=0;
  function add(){
    for(const item of items.slice(offset,offset+12))draw(item);
    offset+=12;
    if(items.length>offset){
      const more=btn(ui('Devamını göster (','Show more (')+fmt(items.length-offset)+')',()=>{more.remove();add()});
      parent.append(more);
    }
  }
  add();
}
function details(title,evidence,open=false){
  const d=el('details');d.append(el('summary',title));d.open=open;
  d.ontoggle=()=>{if(d.open&&d.children.length===1)sites(d,evidence)};
  side.append(d);
}
function external(filename){
  if(!/^map-\d+\.html$/.test(filename))return;
  const link=el('a',ui('Floorplan’da aç ↗','Open in Floorplan ↗'));
  link.href=filename;link.target='_blank';link.rel='noopener noreferrer';side.append(link);
}
function imports(id){
  const files=id===null?m.files:typeof id==='string'?m.contents.get(id):[id];
  const groups=new Map(), own=new Set(files);
  for(const file of files){
    for(const e of m.outgoing.get(file)||[]){
      if(e[2]!=='imports')continue;
      const path=m.path(e[1]), source=m.path(file);
      const folder=p=>p.split('/').slice(0,p.startsWith('lib/')?2:1).join('/');
      if(id===null&&folder(path)===folder(source)||id!==null&&own.has(e[1]))continue;

      const key=id===null?folder(source)+' → '+folder(path):path;
      if(!groups.has(key))groups.set(key,{key,sites:[]});
      groups.get(key).sites.push(e);
    }
  }
  section(id===null?ui('Klasörler arası bağımlılıklar','Cross-folder dependencies'):ui('Dışarıdan alınan proje dosyaları','Imported project files'));
  if(!groups.size)note(ui('Bu kapsamda proje içi aktarım bulunamadı.','No project imports in this selection.'));
  list([...groups.values()].sort((a,b)=>b.sites.length-a.sites.length),g=>{
    if(id===null)details(g.key+' · '+fmt(g.sites.length),g.sites);
    else side.append(choice(g.sites[0][1],g.key+' · '+quantity(g.sites.length,'aktarım','imports')));
  });
}
function inspect(items){
  side.replaceChildren();
  const id=selected,home=id===null;
  side.append(el('span',home?ui('Genel bakış','Overview'):kind(id),'tag'));
  if(home){
    side.append(el('h1',[ui('Proje özeti','Project overview'),ui('Ekranlar nasıl bağlı?','How are screens connected?'),ui('Kod nereye gider?','Where does the code lead?'),ui('Kimler kullanıyor?','Who uses this?')][view]));
    if(data.changed){
      const modified=m.files.filter(i=>changedFiles.has(m.path(i)));
      const d=el('details');
      d.append(el('summary',ui('Git · değişen dosyalar · ','Git · changed files · ')+modified.length));
      list(modified,id=>d.append(choice(id,m.path(id))),d);
      side.append(d);
    }
    if(fileErrors.length)note(ui(fileErrors.length+' dosyada analiz hatası var. Sonuçlar eksik olabilir.','Files with analysis errors · '+fileErrors.length+'. Results may be incomplete.'));
    if(view===0){
      stats([[ui('dosya','files'),m.files.length],[ui('tanım','declarations'),nodes.length-m.files.length],[ui('ilişki','links'),edges.length]]);
      note(ui('Bir düğüme tıklayarak odağı değiştir. + ile dalı aynı haritada aç. Boş alanı sürükleyerek gezin.','Click a node to focus it. Expand a branch with + or drag the background to pan.'));
      if(fallback)external(fallback);
      imports(null);
    }else if(view===1){
      stats([[ui('rota kaydı','route records'),routeCount],[ui('ekran','screens'),screens.length],[ui('olası geçiş','possible transitions'),screens.reduce((n,s)=>n+s.links.length,0)]]);
      note(estimated?ui('Ekran adayları Page ve Screen son eklerine göre bulundu.','Screen candidates were identified by the Page and Screen suffixes.'):ui('Rotalar sınıfa göre gruplandı. Çözülemeyen sayfalarda rota tanımı gösterilir.','Routes are grouped by class. Unresolved pages show their route declaration.'));
      note(ui('Hedef oluşturulması gezinme kanıtı değildir. + ile olası hedefleri incele.','Creating a destination does not guarantee navigation. Use + to explore possible destinations.'));
      list(screens.filter(s=>items.some(x=>x.id===s.page)),s=>side.append(choice(s.page,s.title+' · '+quantity(s.links.length,'olası hedef','possible destinations'))));
    }else if(view===2){
      note(ui('Haritadan veya aramadan bir başlangıç seç. Keşfet ile dalları kendin izle ya da Hedef seç ile bir yol bul.','Pick a starting point on the map or in search. Explore branches or choose a target to find a path.'));
      section(ui('API adayları · ','API candidates · ')+flows.length);
      if(!flows.length)note(ui('Hazır API yolu bulunamadı. İzlediğin kod yolunu yine de oynatabilirsin.','No guided API paths found. You can still replay a path you explore.'));
      list(flows.filter(f=>filters.allowed(f.entry)),f=>{side.append(choice(f.entry,f.summary));player.link(f)});
    }else{
      note(ui('Aramadan bir dosya, sınıf veya metot seç. Her tüketici en kısa yolda bir kez görünür. Bir bağlantı kodun bozulacağı anlamına gelmez.','Search for a file, class or method. Each consumer appears once on a shortest path. A link does not imply breakage.'));
      section(ui('Gelen bağlantısı olan tanımlar','Declarations with incoming links'));
      list(items.map(x=>x.id),i=>side.append(choice(i,loc(i))));
    }
    return;
  }
  side.append(el('h1',ui('Seçim ayrıntıları','Selection details')),el('div',typeof id==='string'?id:loc(id),'code'));
  changes(side,id);editor(side,id);
  if(view===2&&nodes[id])relatedTests([id],side);
  if(nodes[id]?.errors)note(ui('Dosya analiz hataları nedeniyle atlandı.','Skipped due to analysis errors.'));
  if(view===0){
    if(dependencies){
      section(ui('İçe aktarılan dosyalar','Imported files'));
      note(ui('Bağlantı sayıları, seçimin dışındaki dosyalara yapılan içe aktarmaları gösterir.','Counts show imports of files outside the selection.'));
      list(items,x=>details(name(x.id)+' · '+fmt(x.evidence.length),x.evidence));
      return;
    }
    const direct=m.neighbors(id);
    stats([[ui('alt tanım','nested declarations'),m.members(id).length],[ui('ileri hedef','outgoing targets'),direct.length]]);
    if(typeof id==='string'||nodes[id].kind==='file')imports(id);
    else{
      const out=m.outgoing.get(id)||[];
      section(ui('Doğrudan kod bağlantıları · ','Direct code links · ')+out.length);
      if(!out.length)note(ui('Bu tanımda doğrudan bağlantı bulunamadı. Akışlar sekmesi üyeleri de kapsar.','No direct links here. Flows also includes members.'));
      list(out.filter(e=>filters.allowed(e[1])),([,to,k,l])=>side.append(choice(to,verbs[k]+ui(' · satır ',' · line ')+l)));
    }
    return;
  }
  if(view===1){
    journeys.appendChoices();
    const origin=screens.find(s=>s.page===id||s.route===id);
    if(origin){
      section(ui('Gelen olası geçişler','Potential incoming transitions'));
      const from=screens.filter(s=>s.links.includes(origin.page)&&filters.allowed(s.page));
      if(!from.length)note(ui('Gelen geçiş saptanamadı.','No incoming transitions found.'));
      for(const s of from)side.append(choice(s.page,s.title));
    }
    note(ui('Rota, durum sınıfı ve görünüm ilişkilerinden çıkarım yapılır. Hedefin oluşturulması geçişi garanti etmez.','Links are inferred from routes, state classes and views. A destination may be created without being visited.'));
  }
  if(view===2){
    note(ui('Keşfet ile adım adım ilerle. Hedef seç ile ulaşılabilen yolları karşılaştır.','Explore step by step or choose a target to compare available paths.'));
    note(ui('Çağrı sırası belirlenemez. Metot referansı, fonksiyonun başka bir yere verildiğini gösterir.','Call order is unknown. A reference means the method is passed as a value.'));
    for(const f of flows.filter(f=>f.entry===id||nodes[f.entry].parent===id)){
      section(ui('Olası API isteği','Possible API request'));
      note(f.summary);
      if(!f.constructed)note(ui('Kurucu seçimi doğrulanamadı.','Constructor choice could not be verified.'));
      for(const b of f.defaults){
        details(ui('Varsayılan · ','Default · ')+name(b.target),[[b.owner,b.target,'default',b.line]]);
      }
      external(f.filename);
    }
  }
  if(view===3){
    const all=[...reverse.keys()].slice(1);
    const direct=reverse.get(selected).length;
    stats([[ui('doğrudan','direct'),direct],[ui('dolaylı','indirect'),all.length-direct],[ui('test tanımı','test declarations'),all.filter(i=>m.path(i).startsWith('test/')).length]]);
    note((nodes[id]?.kind==='file'?ui('Dosyada içe aktarmalar izlenir. ','Files follow imports. '):'')+ui('Her tanım için en kısa yol gösterilir. Dinamik çağrılar eksik olabilir.','A shortest path is shown for each declaration. Dynamic calls may be missing.'));
  }
  section(ui('Bağlantı dayanakları','Link evidence'));
  if(!items.length)note(empty());
  list(items,({id:other,evidence,route})=>{
    const target=view===3&&filters.type()==='indirect'?name(evidence[0][1]):null;
    side.append(choice(other,target?'→ '+target:route));
    if(evidence?.length)details(view===1?ui('İlişki yolu','Relationship path'):quantity(evidence.length,'kaynak konumu','source locations'),evidence,items.length<=3);
    else note(ui('Sayfa veya rota ile ilişkilendirildi. Doğrudan çağrı yolu bulunamadı.','Related to a page or route. No direct call path found.'));
  });
  if(view===3&&!filters.type()&&reverse.size>reverse.get(selected).length+1){
    section(ui('Dolaylı etkiler','Indirect impact'));
    list(filters.filter([...reverse.values()].slice(1).flat()),x=>details(name(x.id)+' → '+name(x.evidence[0][1]),x.evidence));
  }
}
// Restore the selection once after a language switch.
if(typeof history!=='undefined' && history.state){
  const saved=history.state;
  history.replaceState(null,'');
  if(tabs[saved.view])view=saved.view;
  if(nodes[saved.selected]||m.contents.has(saved.selected))selected=saved.selected;
  input.value=saved.query||'';
}
refresh();
if(typeof ResizeObserver!=='undefined')mapToolbar();
if(typeof location!=='undefined'&&location.hash==='#journey'&&!$('#valuesButton').hidden)$('#valuesButton').click();
