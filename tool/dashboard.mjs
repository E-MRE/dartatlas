// Numeric references preserve declaration identity within a single snapshot.
export function dashboard(graph, traces, cards) {
  const ids = new Map(graph.nodes.map((n,i) => [n.id,i]));
  const nodes = graph.nodes.map(n => ({
    name:n.name, kind:n.kind, line:n.line, parent:ids.get(n.parent),
    file:ids.get(n.file), path:n.kind==='file' ? n.file : undefined
  }));
  const edges = graph.edges.map(e => [ids.get(e.from),ids.get(e.to),e.kind,e.line]);
  const hints = graph.flutterHints || [];
  const creations = Map.groupBy(hints.filter(h=>h.kind==='creation'), h=>nodes[ids.get(h.owner)]?.parent);
  const routes = hints.filter(h=>h.kind==='route');
  const paths = new Map(routes.map(h=>[ids.get(h.type),h.value]));
  const flows = traces.map((t,i)=>{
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
    return {...cards[i],entry:ids.get(t.entry),refs:[...refs],
      routes:t.ui.filter(h=>h.kind==='route').map(h=>ids.get(h.type))};
  });
  function screen(route,page,title) {
    const refs = new Set([route,page].filter(Number.isInteger));
    const links = new Set();
    // Follow the page's state, but avoid expanding arbitrary widget trees.
    for (const h of creations.get(page)||[]) {
      if (nodes[ids.get(h.owner)].name==='createState') if (ids.has(h.type)) refs.add(ids.get(h.type));
    }
    for (const id of [...refs]) {
      if (id===route) continue;
      refs.add(nodes[id].file);
      for (const h of creations.get(id)||[]) {
        const target = ids.get(h.type);
        if (paths.has(target)) links.add(paths.get(target));
        refs.add(ids.get(h.owner));
      }
    }
    const related = flows.filter(f=>route!=null ? f.routes.includes(route) : f.refs.includes(page));
    for (const f of related) {
      refs.add(f.entry);
      refs.add(nodes[f.entry].parent);
    }
    return {title,page:page??route,refs:[...refs],links:[...links],entries:related.map(f=>f.entry)};
  }
  const screens = routes.map(h=>{
    const route = ids.get(h.type);
    if (route==null) return null;
    const page = creations.get(route)?.find(c=>/(Page|Screen)$/.test(nodes[ids.get(c.type)]?.name));
    return screen(route,ids.get(page?.type),h.value);
  }).filter(Boolean);
  if (!screens.length) nodes.forEach((n,i)=>{
    if (n.kind==='class' && /(Page|Screen)$/.test(n.name)) screens.push(screen(null,i,n.name));
  });
  return {nodes,edges,flows,screens,estimated:!routes.length,fallback:!traces.length && cards[0]?.filename};
}
