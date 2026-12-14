'use strict';
// Each connection keeps its original, directed evidence, including repeated sites.
function atlasModel({nodes,edges,screens,flows}){
  const files=[], folders=new Map([['',new Set()]]), contents=new Map();
  const children=Map.groupBy(nodes.keys(),i=>nodes[i].parent);
  const incoming=Map.groupBy(edges,e=>e[1]), outgoing=Map.groupBy(edges,e=>e[0]);
  const path=i=>nodes[nodes[i].file].path;
  const label=i=>{
    if(typeof i==='string')return i.split('/').pop();
    const n=nodes[i],owner=nodes[n.parent];
    const prefix=owner && owner.kind!=='file' && n.kind!=='constructor'?owner.name+'.':'';
    return prefix+n.name+(['function','method','constructor'].includes(n.kind)?'()':'');
  };
  const text=nodes.map((n,i)=>(label(i)+' '+path(i)).toLowerCase());
  for(const f of flows)text[f.entry]+=' '+f.summary.toLowerCase();
  for(const s of screens)text[s.page]+=' '+s.title.toLowerCase();
  nodes.forEach((n,i)=>{
    if(n.kind!=='file')return;
    files.push(i);
    let folder='';
    for(const segment of n.path.split('/').slice(0,-1)){
      const next=folder?folder+'/'+segment:segment;
      folders.get(folder).add(next);
      if(!folders.has(next)){folders.set(next,new Set());contents.set(next,[])}
      contents.get(next).push(i);
      folder=next;
    }
    folders.get(folder).add(i);
  });
  function search(value){
    const q=value.trim().toLowerCase();
    if(!q)return [];
    const buckets=[[],[],[],[]];
    text.forEach((t,i)=>{
      if(!t.includes(q))return;
      const name=label(i).toLowerCase();
      buckets[name===q||name===q+'()'?0:nodes[i].name.toLowerCase()===q?1:name.startsWith(q)?2:3].push(i);
    });
    return buckets.flat();
  }
  function members(id){
    if(typeof id==='string')return [...folders.get(id)].sort((a,b)=>
      Number(typeof a!=='string')-Number(typeof b!=='string')||label(a).localeCompare(label(b)));
    return children.get(id)||[];
  }
  function scope(id){
    const set=new Set(typeof id==='string'?contents.get(id):[id]);
    for(const item of set)for(const child of children.get(item)||[])set.add(child);
    return set;
  }
  const defaults=new Map();
  for(const f of flows)for(const b of f.defaults||[]){
    const key=b.caller+'-'+b.abstract;
    if(!defaults.has(key))defaults.set(key,new Map());
    defaults.get(key).set(b.target,b);
  }
  function inferred(caller,target){
    const map=defaults.get(caller+'-'+target);
    return map?.size===1?[...map.values()][0]:null;
  }
  // A method does not execute all its nested function declarations.
  const forwardScope=id=>['method','function','getter','setter','constructor'].includes(nodes[id]?.kind)?
    new Set([id]):scope(id);
  const impactScope=id=>nodes[id]?.kind==='file'?new Set([id]):scope(id);
  function neighbors(id,reverse=false){
    const group=new Map(), seeds=reverse?impactScope(id):forwardScope(id);
    for(const seed of seeds){
      for(const e of (reverse?incoming:outgoing).get(seed)||[]){
        const other=e[reverse?0:1];
        if(seeds.has(other)&&other!==id)continue;
        if(!reverse && !['calls','creates','references'].includes(e[2]))continue;
        if(!group.has(other))group.set(other,[]);
        group.get(other).push(e);
      }
    }
    return [...group].map(([id,evidence])=>({id,evidence}));
  }
  // Breadth-first reverse walk. Only the root includes members. Expanding every
  // intermediate class into all its members would introduce unrelated callers.
  function impact(id){
    const seen=impactScope(id), tree=new Map(), queue=[id];
    for(const current of queue){
      const groups=new Map();
      const sites=current===id?neighbors(id,true).flatMap(x=>x.evidence):incoming.get(current)||[];
      for(const e of sites){
        if(seen.has(e[0]))continue;
        if(!groups.has(e[0]))groups.set(e[0],[]);
        groups.get(e[0]).push(e);
      }
      tree.set(current,[...groups].map(([id,evidence])=>{
        queue.push(id);seen.add(id);return {id,evidence};
      }));
    }
    return tree;
  }
  // Aggregate file imports by the first path segment outside the selection.
  function dependencies(id){
    const files=typeof id==='string'?contents.get(id):[id];
    const internal=new Set(files),groups=new Map();
    for(const file of files){
      for(const edge of outgoing.get(file)||[]){
        const to=edge[1];
        if(edge[2]!=='imports'||internal.has(to))continue;
        let target=to;
        if(typeof id==='string'){
          const parts=path(to).split('/'),base=id.split('/');
          let i=0;
          while(i<base.length&&parts[i]===base[i])i++;
          const folder=parts.slice(0,i+1).join('/');
          if(contents.has(folder))target=folder;
        }
        if(!groups.has(target))groups.set(target,[]);
        groups.get(target).push(edge);
      }
    }
    return [...groups].map(([id,evidence])=>({id,evidence,dependency:true}))
      .sort((a,b)=>b.evidence.length-a.evidence.length);
  }
  function pages(id){
    if(id===null)return screens.map(s=>({id:s.page,route:s.title}));
    const page=screens.find(s=>s.page===id||s.route===id);
    if(page)return page.links.map(i=>({id:i,route:screens.find(s=>s.page===i)?.title,
      evidence:page.proofs.find(p=>p.link&&p.id===i)?.chain,link:true}));
    const ids=typeof id==='string'?new Set(contents.get(id)):new Set([id]);
    return screens.filter(s=>s.refs.some(i=>ids.has(i))).map(s=>{
      const proof=s.proofs.find(p=>!p.link&&(p.id===id||nodes[p.id].parent===id));
      return {id:s.page,route:s.title,evidence:proof?.chain,association:true};
    });
  }
  return {dependencies,inferred,files,path,label,search,members,scope,neighbors,impact,pages,contents,incoming,outgoing};
}
