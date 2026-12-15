// Keep the full structural proof for each transition. A target alone is
// insufficient when two listeners construct the same route.
function navigationModel(screens,nodes,m,flows){
  const byPage=new Map(screens.map(s=>[s.page,s]));
  const byRoute=new Map(screens.filter(s=>s.route!=null).map(s=>[s.route,s]));
  const page=id=>byPage.get(id)||byRoute.get(id);
  const exits=id=>(page(id)?.proofs||[]).filter(p=>p.link).map(p=>({
    id:p.id,type:'navigation',evidence:p.chain
  }));
  const byOrigin=Map.groupBy(flows.flatMap(f=>(f.tour?.origins||[]).map(o=>({f,o}))),x=>x.o.page);
  const tours=id=>byOrigin.get(id)||[];
  function anatomy(id){
    const screen=page(id);
    const groups={widgets:new Set(),state:new Set(),methods:new Set(),fields:new Set(),
      cubits:new Set(),services:new Set(),tests:new Set()};
    const seen=new Set([screen.page]),relevant=new Set();
    const testSites=target=>{
      for(const [from,,type] of m.incoming.get(target)||[]){
        if(['calls','creates','references'].includes(type)&&m.path(from).startsWith('test/'))groups.tests.add(from);
      }
    };
    const isUI=i=>nodes[i]?.uiKind||m.members(i).some(x=>['build','createState'].includes(nodes[x].name));
    for(const owner of seen){
      for(const member of [owner,...m.members(owner)]){
        const n=nodes[member];
        relevant.add(member);
        if(['method','getter','setter'].includes(n.kind))groups.methods.add(member);
        if(n.kind==='field')groups.fields.add(member);
        for(const [,to,type] of m.outgoing.get(member)||[]){
          const dest=nodes[to];
          const cls=['class','mixin'].includes(dest.kind)?to:dest.parent;
          if(cls==null||page(cls)||cls===screen.page)continue;
          const target=nodes[cls];
          if(/(Cubit|Bloc)$/.test(target.name))groups.cubits.add(cls);
          if(/(Repository|Service|Client|Manager)$/.test(target.name))groups.services.add(cls);
          const state=n.name==='createState'||target.uiKind==='state';
          const inherited=type==='with'||type==='extends';
          if(!inherited&&!(type==='creates'&&(state||isUI(cls))))continue;
          if(!seen.has(cls)){
            seen.add(cls);
            (state||inherited?groups.state:groups.widgets).add(cls);
          }
        }
      }
    }
    for(const {f} of tours(screen.page)){
      groups.cubits.add(nodes[f.entry].parent);
      relevant.add(f.entry);
      for(const step of f.tour.steps){
        if(step.role==='API hedefi')continue;
        groups.services.add(step.id);
        relevant.add(step.id);
      }
    }
    for(const target of relevant)testSites(target);
    return groups;
  }
  return {page,exits,tours,anatomy};
}

function graphFilters(){
  const flags={tests:false,generated:true,git:false};
  const types=['','','',''];
  const panel=$('#filterPanel'),toggle=$('#filterToggle');
  const generated=/\.(?:g|gr|freezed|gen|mocks|config|chopper)\.dart$/;
  function allowed(id){
    if(typeof id==='string')return m.contents.get(id)?.some(allowed);
    const file=m.path(id);
    return (flags.tests||!file.startsWith('test/'))&&
      (flags.generated||!generated.test(file))&&(!flags.git||changedFiles.has(file));
  }
  function filter(items,root=true){
    const type=types[view];
    return items.filter(x=>{
      if(!allowed(x.id))return false;
      if(!root||!type)return true;
      const n=nodes[x.id];
      if(type==='public'||type==='private')return !!n&&n.name.startsWith('_')===(type==='private');
      if(type==='api')return view===1?navigation.tours(x.id).length:flows.some(f=>f.entry===x.id||f.tour?.steps.some(s=>s.id===x.id));
      if(type==='exit')return navigation.exits(x.id).length;
      if(type==='incoming')return screens.some(s=>s.links.includes(x.id));
      if(type==='field')return ['variable','field'].includes(n?.kind);
      if(type==='method')return ['method','getter','setter','function'].includes(n?.kind);
      if(type==='direct')return true;
      return n?.kind===type||x.evidence?.some(e=>e[2]===type);
    });
  }
  function candidates(items){
    // Folders do not have a symbol kind. A kind filter searches their contents.
    if(view===0&&types[0]&&!dependencies&&(selected===null||typeof selected==='string'||nodes[selected]?.kind==='file')){
      const ids=selected===null?nodes.keys():m.scope(selected);
      return Array.from(ids,id=>({id})).filter(x=>x.id!==selected);
    }
    return items;
  }
  function controls(hidden){
    toggle.textContent=ui('Filtreler','Filters')+(types[view]||flags.git||!flags.generated||flags.tests?' •':'')+(hidden?' · '+quantity(hidden,'gizli','hidden'):'');
    toggle.setAttribute('aria-expanded',!panel.hidden);
    panel.replaceChildren();
    const checks=el('div',null,'filterChecks');
    for(const [key,title] of [['tests',ui('Testler','Tests')],['generated',ui('Üretilmiş kod','Generated code')],['git',ui('Yalnız Git değişiklikleri','Git changes only')]]){
      const l=el('label'),c=el('input');c.type='checkbox';c.checked=flags[key];
      c.disabled=key==='git'&&!data.changed;
      c.onchange=()=>{flags[key]=c.checked;apply()};
      l.append(c,title);
      if(c.disabled)l.append(' (--git)');
      checks.append(l);
    }
    panel.append(checks);
    const entries=[
      [['file',kinds.file],['class',kinds.class],['method',kinds.method],['field',ui('Değişken','Variable')],['private','Private'],['public','Public']],
      [['exit',ui('Geçişi olan','Outgoing')],['incoming',ui('Gelen geçiş','Incoming')],['api',ui('API bağlantılı','With API')]],
      selected==null?[['api','API'],['method',kinds.method]]:[['calls',verbs.calls],['creates',verbs.creates],['references',verbs.references],['api','API']],
      selected==null?[['method',kinds.method],['class',kinds.class]]:[['direct',ui('Doğrudan','Direct')],['indirect',ui('Dolaylı','Indirect')],['reads',verbs.reads],['writes',verbs.writes],['calls',verbs.calls]]
    ][view];
    const group=el('div',null,'filterTypes');
    if(view===0&&dependencies)entries.splice(0,entries.length,['file',kinds.file]);
    for(const [key,title] of [['',ui('Tümü','All')],...entries]){
      const b=btn(title,()=>{types[view]=key;apply()});
      b.setAttribute('aria-pressed',types[view]===key);
      group.append(b);
    }
    group.append(btn(ui('Sıfırla','Reset'),()=>{Object.assign(flags,{tests:false,generated:true,git:false});types[view]='';apply()},'clearFilters'));
    panel.append(group);
  }
  function apply(){
    expanded.clear();offsets.clear();render(true);
  }
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',!panel.hidden);fit()};
  return {allowed,filter,candidates,controls,type:()=>types[view],reset:()=>{types[view]=''},resetContext:()=>{types[2]='';types[3]=''}};
}

function screenWorkspace(){
  const strip=$('#journey'),tools=$('#screenTools'),dialog=$('#anatomy');
  let route=[],finished=false;
  const head=()=>route.at(-1)?.id;
  function start(id){route=[{id}];finished=false;select(id)}
  function resume(path){
    if(route.length>1&&!route.every((step,i)=>step===path[i])&&!confirm(ui('Açık ekran rotası değiştirilsin mi?','Replace the current screen route?')))return;
    view=1;route=path;finished=false;select(head());
  }
  function add(step){
    route.push(step);select(head());
  }
  function sequence(path){
    return path.map((step,i)=>{
      const screen=navigation.page(step.id);
      const [owner,,,line]=step.evidence?.at(-1)||[step.id,null,null,nodes[step.id].line];
      return {id:step.id,owner,line,title:name(step.id),role:'Ekran',inferred:i>0,
        heading:screen.title,reason:i===0?ui('Seçtiğin başlangıç ekranı.','Your selected starting screen.'):
          name(owner)+ui(' içinde hedef oluşturuluyor. Geçiş koşullara bağlı olabilir.',' constructs the destination. Navigation may depend on conditions.'),
        tours:navigation.tours(step.id)};
    });
  }
  function play(path){
    player.replay(sequence(path));
  }
  function actions(page){
    const items=navigation.tours(page);
    if(!items.length)return;
    const group=el('div',null,'serviceActions');
    group.append(el('h2',ui('Servise giden yollar','Paths to services')));
    for(const option of items){
      const {f,o}=option;
      const b=btn('▶ '+name(o.caller),()=>{if(dialog.open)dialog.close();player.open([option])});
      b.append(el('small',name(f.entry)+' → '+f.tour.api));
      b.title=loc(o.caller,o.line);
      group.append(b);
    }
    return group;
  }
  function inspectPage(id){
    const screen=navigation.page(id),body=$('#anatomyBody');
    $('#anatomyTitle').textContent=name(screen.page);
    body.replaceChildren(el('small',screen.title),el('p',ui('Oluşturulan bileşenler ve ilişkili kod. Görünürlük ve çağrı sırası koşullara bağlıdır.','Constructed components and related code. Visibility and execution order depend on conditions.')));
    const service=actions(screen.page);
    if(service)body.append(service);
    const groups=navigation.anatomy(screen.page);
    const {paths,truncated}=triggerPaths(screen.page,groups,data.interactions||[],nodes,m,navigation.tours(screen.page));
    const roles={
      trigger:ui('Tetikleyici','Trigger'),lifecycle:ui('Yaşam döngüsü','Lifecycle'),
      binding:ui('Olası aktarım','Possible binding'),reference:ui('Fonksiyon referansı','Function reference'),
      call:ui('Çağrı','Call'),empty:ui('Boş dal','Empty branch'),unknown:ui('Çözülemedi','Unresolved'),
      stop:ui('Döngü veya derinlik sınırı','Cycle or depth limit')
    };
    function playback(path){
      return path.map(s=>{
        const role=roles[s.kind]+(s.conditional?ui(' · Koşullu',' · Conditional'):'');
        const title=s.title||(s.id==null?roles[s.kind]:name(s.id));
        const reason={
          trigger:ui('Bu özellik için bir fonksiyon veriliyor.','A callback is supplied here.'),
          lifecycle:ui('Bu metodu Flutter çağırabilir.','Flutter may invoke this method.'),
          binding:ui('Bu kullanımda kurucuya verilen fonksiyon izleniyor.','Following the callback supplied at this construction site.'),
          reference:ui('Fonksiyon değer olarak aktarılıyor.','The function is passed as a value.'),
          call:ui('Kaynakta çağrı var. Çalışması koşullara bağlı olabilir.','A call is present in source. Execution may depend on conditions.'),
          empty:ui('Bu dal boş veya null.','This branch is empty or null.'),
          unknown:ui('Devam eden bir proje içi çağrı çözülemedi.','No further project call could be resolved.'),
          stop:ui('İzleme burada durdu.','Tracing stopped here.')
        }[s.kind];
        return {...s,title,role,heading:role,reason,inferred:['binding','unknown','stop'].includes(s.kind)};
      });
    }
    const sequences=paths.map(playback).sort((a,b)=>Number(!!b.at(-1).tours?.length)-Number(!!a.at(-1).tours?.length));
    function triggers(q){
      const items=sequences.filter(seq=>seq.some(s=>(s.title+' '+s.role+' '+loc(s.owner,s.line)).toLowerCase().includes(q)));
      if(!items.length&&!truncated)return;
      const d=el('details');d.open=true;
      d.append(el('summary',ui('Etkileşimler ve yaşam döngüsü','Interactions and lifecycle')+' · '+items.length));
      if(truncated)d.append(el('p',ui('Tarama sınırına ulaşıldı. Bazı dallar eksik olabilir.','Scan limit reached. Some branches may be missing.')));
      const grouped=Map.groupBy(items,seq=>seq[0].title);
      for(const [title,branches] of grouped){
        const group=el('details');
        group.open=!!q||branches.some(seq=>seq.at(-1).tours?.length);
        group.append(el('summary',title+' · '+branches.length));
        list(branches,seq=>{
          const first=seq[0],last=seq.at(-1),site=first.context;
          const b=btn('▶ '+last.title,()=>{dialog.close();player.replay(seq)},'triggerPath');
          const tags=[...new Set(seq.slice(1).map(s=>s.role))];
          if(last.tours?.length)tags.push(last.tours[0].f.tour.api);
          b.append(el('small',tags.join(' · ')),el('small',loc(first.owner,first.line)+(first.column?' · '+first.column:'')+(site?' · '+name(site.owner)+' @'+site.line+':'+site.column:'')));
          if(seq.some(s=>s.kind==='binding'))b.append(el('small',seq.slice(1,-1).map(s=>s.title).join(' → ')));
          group.append(b);
        },group);
        d.append(group);
      }
      matches.append(d);
    }
    const titles={widgets:ui('Widget’lar','Widgets'),state:ui('State ve üst sınıflar','State and supertypes'),
      methods:ui('Metotlar','Methods'),fields:ui('Alanlar','Fields'),cubits:'Cubit / Bloc',
      services:ui('Servisler ve veri kaynakları','Services and data sources'),tests:ui('Doğrudan test bağlantıları','Direct test links')};
    const search=el('input'),matches=el('div');
    search.type='search';
    search.placeholder=ui('Bileşen, üye veya dosya ara','Find component, member or file');
    search.setAttribute('aria-label',search.placeholder);
    body.append(search,matches);
    function draw(){
      const q=search.value.trim().toLowerCase();
      matches.replaceChildren();
      triggers(q);
      function show(item,parent){
        const direct=nodes[item].parent===screen.page;
        const b=btn(name(item),()=>{dialog.close();view=0;select(item)});
        b.append(el('small',(direct?ui('Ekranda tanımlı','Declared on page'):ui('İlişkili','Related'))+' · '+loc(item)));
        changes(b,item);
        parent.append(b);
      }
      for(const [key,set] of Object.entries(groups)){
        const ids=[...set].filter(i=>!q||(name(i)+' '+m.path(i)).toLowerCase().includes(q));
        if(!ids.length&&q)continue;
        const d=el('details');
        d.open=!!q;
        d.append(el('summary',titles[key]+' · '+ids.length));
        if(!ids.length)d.append(el('p',ui('Bu taramada bulunamadı.','None found in this scan.')));
        if(['fields','methods'].includes(key)){
          const owners=Map.groupBy(ids,i=>nodes[i].parent);
          for(const [owner,items] of owners){
            const group=el('details');
            group.open=!!q||owner===screen.page;
            group.append(el('summary',name(owner)+' · '+items.length));
            list(items,i=>show(i,group),group);
            d.append(group);
          }
        }else list(ids,i=>show(i,d),d);
        matches.append(d);
      }
      if(!matches.children.length)matches.append(el('p',ui('Eşleşme yok.','No matches.')));
    }
    search.oninput=draw;draw();
    dialog.showModal();body.scrollTop=0;
  }
  $('#closeAnatomy').onclick=()=>dialog.close();
  function update(){
    const screen=view===1?navigation.page(selected):null;
    strip.hidden=view!==1||!route.length;
    tools.hidden=!screen;
    tools.replaceChildren();
    explorer.pins(tools,finished?[]:route);
    if(screen){
      tools.append(btn(ui('Ekran içeriği','Screen contents'),()=>inspectPage(screen.page),'contentButton'));
      if(!route.length)tools.append(btn(ui('Rota oluştur','Start route'),()=>start(screen.page),'primary'));
      const tours=navigation.tours(screen.page);
      if(tours.length)tools.append(btn(ui('▶ Servis yolları','▶ Service paths')+' · '+tours.length,()=>player.open(tours),'serviceButton'));
    }
    strip.replaceChildren();
    if(strip.hidden)return;
    const steps=el('div',null,'screenTrail');
    route.forEach(({id},i)=>{
      const b=btn((i+1)+' · '+name(id),()=>select(id));
      b.setAttribute('aria-current',i===route.length-1?'step':'false');
      steps.append(b);
    });
    const controls=el('div',null,'routeActions');
    controls.append(el('strong',(finished?ui('Rota hazır','Route ready'):ui('Ekran rotası','Screen route'))+' · '+route.length));
    if(!finished&&selected!==head())controls.append(btn(ui('Son adıma dön','Return to last step'),()=>select(head())));
    if(!finished&&route.length>1)controls.append(btn(ui('↶ Geri al','↶ Undo'),()=>{route.pop();select(head())}));
    if(route.length>1){
      controls.append(btn(finished?ui('Devam et','Continue'):ui('Burada bitir','Finish here'),()=>{finished=!finished;select(head())}),
        btn(ui('▶ Oynat','▶ Play'),()=>play(route),'primary'),
        btn(ui('☆ Kaydet','☆ Save'),()=>explorer.saveRoute(route)));
    }
    controls.append(btn(ui('Kapat','Close'),()=>{
      if(route.length>1&&!route.every((step,i)=>step===path[i])&&!confirm(ui('Rotayı kapat? Kaydedilmemiş adımlar kaybolur.','Close route? Unsaved steps will be lost.')))return;
      route=[];finished=false;refresh();
    }));
    strip.append(controls,steps);steps.scrollLeft=steps.scrollWidth;
  }
  function summary(){
    if(view!==1||!finished||head()!==selected)return false;
    const path=el('div',null,'routeSummary');
    path.append(el('strong',ui('Seçtiğin ekran sırası','Your screen sequence')),
      el('p',ui('Geçişler koddan çıkarıldı. Çalışma anında farklı bir dal izlenebilir.','Inferred from source. The application may take a different branch.')));
    route.forEach((step,i)=>{
      const row=btn('',()=>select(step.id));
      const via=step.evidence?.at(-1);
      row.append(el('span',String(i+1)),el('b',name(step.id)),el('small',via?name(via[0])+' · '+via[3]:navigation.page(step.id).title));
      path.append(row);
    });
    tree.className='summaryTree';tree.replaceChildren(path);
    $('#caption').textContent=ui('Ekran rotası','Screen route')+' · '+quantity(route.length,'adım','steps');
    $('#legend').textContent=ui('Bir ekranı seçerek ayrıntıları incele','Select a screen to inspect details');
    return true;
  }
  function appendChoices(){
    const s=navigation.page(selected);
    if(!s)return;
    const group=actions(s.page);
    if(!finished&&head()===s.page){
      const exits=navigation.exits(s.page);
      section(ui('Sonraki ekranı ekle','Append next screen'));
      if(!exits.length)note(ui('Başka olası geçiş bulunamadı.','No further transitions found.'));
      list(exits,step=>{
        const [from,,,line]=step.evidence.at(-1);
        const b=btn('+ '+name(step.id),()=>add(step),'appendScreen');
        b.append(el('small',name(from)+' · '+line));
        side.append(b);
      });
    }
    if(group)side.append(group);
  }
  function follow(item){
    if(!finished&&head()===selected&&item.link){
      const options=navigation.exits(selected).filter(x=>x.id===item.id);
      if(options.length===1)return add(options[0]);
      if(options.length>1){
        const body=$('#anatomyBody');body.replaceChildren();
        $('#anatomyTitle').textContent=ui('Geçişi seç','Choose transition');
        for(const step of options){
          const [from,,,line]=step.evidence.at(-1);
          body.append(btn(name(from)+' · '+loc(from,line),()=>{dialog.close();add(step)}));
        }
        dialog.showModal();return;
      }
    }
    select(item.id);
  }
  return {update,appendChoices,resume,play,sequence,follow,summary};
}
// Each environment belongs to a single widget construction. A forwarded
// closure runs in the environment where the argument was written.
function triggerPaths(page,groups,hints,nodes,m,tours){
  const scope=new Set([page,...groups.widgets,...groups.state]);
  const sites=Map.groupBy(hints.filter(h=>h.kind==='site'),h=>h.owner);
  const handlers=new Map(hints.filter(h=>h.kind==='handler').map(h=>[h.owner,h]));
  const paths=[];
  let remaining=1500;
  function follow(events,owner,env,path,visited){
    for(const e of events){
      if(--remaining<0)return;
      const id=e.target,n=nodes[id];
      const linked=e.kind!=='call'?[]:tours.filter(({f,o})=>f.entry===id&&o.caller===owner&&o.line===e.line);
      const step={...e,owner,id,tours:linked};
      if(!n&&e.kind!=='empty')step.kind='unknown';
      const next=[...path,step];
      if(!n||linked.length){paths.push(next);continue}
      if(visited.has(id)||path.length>=15){
        paths.push([...next,{kind:'stop',owner,line:e.line}]);
        continue;
      }
      const seen=new Set(visited).add(id);
      if(n.kind==='field'){
        const match=env.get(id);
        if(!match){paths.push([...next,{kind:'unknown',owner,line:e.line}]);continue}
        const {binding,site,parent}=match;
        follow(binding.events,site.owner,parent,[...next,{
          kind:'binding',owner:site.owner,line:binding.line,id:site.owner
        }],seen);
      }else if(handlers.has(id)&&scope.has(n.parent)){
        follow(handlers.get(id).events,id,env,next,seen);
      }else paths.push(next);
    }
  }
  function visit(cls,env,ancestors,context){
    if(!scope.has(cls)||ancestors.has(cls)||--remaining<0)return;
    const seen=new Set(ancestors).add(cls);
    for(const [,to,type] of m.outgoing.get(cls)||[]){
      if(type==='with'||type==='extends')visit(to,env,seen,context);
    }
    for(const owner of m.members(cls)){
      if(remaining<0)return;
      const h=handlers.get(owner);
      if(h?.lifecycle)follow(h.events,owner,env,[{kind:'lifecycle',id:owner,owner,line:h.line,context}],new Set([owner]));
      for(const site of sites.get(owner)||[]){
        const child=new Map(env);
        for(const b of site.bindings){
          if(b.target!=null)child.set(b.target,{binding:b,site,parent:env});
          if(b.trigger)follow(b.events,owner,env,[{kind:'trigger',owner,line:b.line,
            title:nodes[cls].name+'.'+b.name,context,column:site.column}],new Set());
        }
        if(scope.has(site.type))visit(site.type,child,seen,context||(site.bindings.length?site:null));
      }
    }
  }
  visit(page,new Map(),new Set(),null);
  return {paths,truncated:remaining<0};
}
