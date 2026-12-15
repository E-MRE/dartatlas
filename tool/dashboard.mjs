// Numeric references preserve declaration identity within a single snapshot.
export function dashboard(graph, traces, cards, ui = tr => tr) {
  const ids = new Map(graph.nodes.map((n,i) => [graph.indexed?i:n.id,i]));
  const nodes = graph.indexed ? graph.nodes.map(([name,kind,line,parent,file,path,errors,uiKind])=>({
    name,kind,line,...(uiKind?{uiKind}:{}),parent:parent??undefined,file,path:kind==='file'?path:undefined,...(kind!=='file'&&path?{signature:path}:{}),errors:errors||undefined
  })) : graph.nodes.map(n => ({
    name:n.name, kind:n.kind,...(n.uiKind?{uiKind:n.uiKind}:{}), errors:n.errors||undefined, line:n.line, parent:ids.get(n.parent),
    file:ids.get(n.file), path:n.kind==='file' ? n.file : undefined
  }));
  const edges = graph.indexed ? graph.edges : graph.edges.map(e => [ids.get(e.from),ids.get(e.to),e.kind,e.line]);
  if(ids.size!==nodes.length || nodes.some(n=>n.file==null) || edges.some(([a,b])=>a==null||b==null))
    throw Error('Missing or ambiguous graph identity');
  const hints = graph.flutterHints || [];
  const creations = Map.groupBy(hints.filter(h=>h.kind==='creation'), h=>nodes[ids.get(h.owner)]?.parent);
  const routes = hints.filter(h=>h.kind==='route');
  const paths = Map.groupBy(routes,h=>ids.get(h.type));
  function walkthrough(t){
    const origins=t.origins??t.ui.filter(h=>h.kind==='calls').map(call=>({call,path:[]}));
    const originsWithSource=origins.map(({call,path})=>{
      const page=path.find(h=>/(Page|Screen)$/.test(nodes[ids.get(h.type??h.id)]?.name));
      const route=path.find(h=>h.kind==='route');
      const caller=ids.get(call.from);
      return {caller,line:call.line,page:ids.get(page?.type??page?.id),route:route?.value};
    }).filter(o=>o.caller!=null);
    if(!originsWithSource.length||!t.endpoint||!t.network||!t.service[2])return null;
    const steps=[];
    function add(role,target,source,reason,inferred=false){
      const id=ids.get(target),owner=ids.get(source.owner);
      if(id==null||owner==null)throw Error('Trace source missing from graph');
      steps.push({role,id,owner,line:source.line,reason,inferred});
    }
    for(const b of t.bindings){
      add('Repository',b.target,b.default,
        ui('Kurucuda ','If the constructor omits ')+b.default.param+ui(' parametresi verilmezse ',', it uses ')+nodes[ids.get(b.default.implementation)].name+ui(' seçilir.','.'),true);
    }
    add('Servis',t.endpoint.target,t.endpoint,ui('Repository isteği bu servis metoduna iletiyor.','The repository forwards the request to this service method.'));
    add('Servis kaydı',t.service[2].implementation,t.service[2],ui('Varsayılan servis kaydı bu sınıfa işaret ediyor.','The default service registration points to this class.'),true);
    add('Ağ katmanı',t.network.owner,t.network,ui('Bu metot istek türünü ','This method sets the request type to ')+t.verb+ui(' olarak belirliyor.','.'));
    add('API hedefi',t.literal?.owner??t.endpoint.owner,t.literal??t.endpoint,
      ui('Koddan çıkarılan olası hedef. Ağ isteği gönderilmedi.','Possible target inferred from code. No request was sent.'));
    return {origins:originsWithSource,steps,api:t.verb+' '+t.path};
  }
  const flows = traces.map((t,i)=>{
    if(!ids.has(t.entry)) throw Error('Trace entry missing from graph');
    const refs = new Set();
    function add(x) {
      if (!ids.has(x)) return;
      const id = ids.get(x);
      refs.add(id);
      if (nodes[id].parent!=null) refs.add(nodes[id].parent);
      refs.add(nodes[id].file);
    }
    add(t.entry);
    for (const h of [...t.ui,...t.constructors,...t.service,t.endpoint,t.literal,t.network,...t.tests,
      ...t.bindings.flatMap(b=>[b,b.call,b.default])]) {
      if (!h) continue;
      for (const key of ['owner','type','implementation','target','from','to','file']) add(h[key]);
    }
    const defaults=t.bindings.map(b=>({
      caller:ids.get(b.call.owner),abstract:ids.get(b.call.target),target:ids.get(b.target),
      owner:ids.get(b.default.owner),line:b.default.line
    })).filter(b=>[b.caller,b.abstract,b.target,b.owner].every(Number.isInteger));
    return {tour:walkthrough(t),defaults,constructed:t.constructors.length>0,summary:[t.verb,t.path].filter(Boolean).join(' '),...cards[i],entry:ids.get(t.entry),refs:[...refs],
      routes:t.ui.filter(h=>h.kind==='route').map(h=>ids.get(h.type))};
  });
  const isPage=i=>nodes[i]?.kind==='class' && /(Page|Screen)$/.test(nodes[i].name);
  const screens=[];
  function screen(route,page,title) {
    screens.push({route,page:page??route,title,refs:[],links:[],entries:[],proofs:[]});
  }
  for(const [route,records] of paths){
    const title=[...new Set(records.map(h=>h.value))].join(' · ');
    if(route==null)continue;
    const candidates=(creations.get(route)||[]).map(c=>ids.get(c.type)).filter(isPage);
    // Ambiguous builders stay on the route declaration.
    screen(route,new Set(candidates).size===1?candidates[0]:undefined,title);
  }
  const estimated=!screens.length;
  if(estimated)nodes.forEach((n,i)=>{if(isPage(i))screen(null,i,n.name)});
  const pages=new Map(screens.flatMap(s=>[s.page,s.route].filter(Number.isInteger).map(id=>[id,s])));
  const children=Map.groupBy(nodes.keys(),id=>nodes[id].parent);
  const out=Map.groupBy(edges,e=>e[0]);
  for (const s of screens) {
    const refs=new Set([s.route,s.page].filter(Number.isInteger));
    const entries=new Set(), links=new Set();
    const todo=new Map([[s.page,[]]]);
    const folder=nodes[nodes[s.page].file].path.replace(/[^/]+$/,'');
    // Only follow structural UI evidence. Never infer a screen solely from a shared folder.
    for(const [id,chain] of todo){
      refs.add(id);
      refs.add(nodes[id].file);
      for(const member of [id,...children.get(id)||[]]){
        refs.add(member);
        for(const edge of out.get(member)||[]){
          const [,to,kind]=edge;
          const target=nodes[to].kind==='constructor'?nodes[to].parent:to;
          const next=[...chain,edge];
          if(kind==='creates' && pages.has(target) && pages.get(target)!==s){
            links.add(pages.get(target).page);
            s.proofs.push({id:pages.get(target).page,chain:next,link:true});
          }else if(kind==='with'||kind==='extends'||(kind==='creates' &&
            (nodes[member].name==='createState' ||
            (/View$/.test(nodes[target].name)&&nodes[nodes[target].file].path.startsWith(folder))))){
            if(!todo.has(target)&&!pages.has(target))todo.set(target,next);
          }else if(['calls','references'].includes(kind)){
            refs.add(to);
            const parent=nodes[to].parent;
            if(parent!=null)refs.add(parent);
            s.proofs.push({id:to,chain:next});
          }
        }
      }
    }
    for(const f of flows){
      if(s.route!=null ? f.routes.includes(s.route) : f.refs.includes(s.page)){
        entries.add(f.entry);
        refs.add(f.entry);
        refs.add(nodes[f.entry].parent);
      }
    }
    s.refs=[...refs];
    s.entries=[...entries];
    s.links=[...links];
  }
  const event=e=>({...e,target:ids.get(e.target)});
  const interactions=[];
  for(const h of hints){
    const owner=ids.get(h.owner);
    if(owner==null)continue;
    if(h.kind==='handler')interactions.push({...h,owner,events:h.events.map(event)});
    if(h.kind==='site')interactions.push({...h,owner,type:ids.get(h.type),
      bindings:h.bindings.map(b=>({...event(b),events:b.events.map(event)}))});
  }
  const values=!graph.values||graph.indexed?graph.values:{
    points:graph.values.points.map(([owner,...rest])=>[ids.get(owner),...rest]),
    links:graph.values.links.map(([a,b,k,owner,...rest])=>[a,b,k,ids.get(owner),...rest])
  };
  return {nodes,edges,flows,screens,interactions,values,estimated,routeCount:routes.length,fallback:!traces.length && cards[0]?.filename};
}
