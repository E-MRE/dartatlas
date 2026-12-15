'use strict';
// Route search is separate from impact. Only a selected container expands its
// members. A constructor call cannot imply that every instance method runs.
function pathFinder(model,nodes,flows,screens=[]){
  const priority={calls:0,creates:1,references:2,default:3,screen:3,member:1};
  function branches(here,root=false){
    const groups=new Map();
    const add=e=>{
      const [from,id,type]=e;
      if(!Object.hasOwn(priority,type))return;
      const key=type+'/'+id;
      if(!groups.has(key))groups.set(key,{id,type,evidence:[],binding:null});
      const item=groups.get(key);
      item.evidence.push(e);
      if(type==='calls'){
        const binding=model.inferred(from,id);
        if(item.evidence.length===1)item.binding=binding;
        else if(item.binding?.target!==binding?.target)item.binding=null;
      }
    };
    if(root){
      for(const x of model.neighbors(here.id))x.evidence.forEach(add);
      if(['class','mixin','extension','enum','file'].includes(nodes[here.id]?.kind)){
        for(const child of model.members(here.id)){
          if(['method','function','getter','setter','constructor'].includes(nodes[child].kind)){
            add([child,child,'member',nodes[child].line]);
          }
        }
        // Associate a page only with actual call sites in its derived UI scope.
        for(const s of screens){
          if(s.page!==here.id&&s.route!==here.id)continue;
          for(const proof of s.proofs){
            const [from,to,kind,line]=proof.chain.at(-1);
            if(!proof.link&&kind==='calls'&&!groups.has('calls/'+to)){
              add([from,to,'screen',line]);
            }
          }
        }
      }
    }else if(!(here.type==='creates'&&nodes[here.id].kind==='class')){
      for(const edge of model.outgoing.get(here.id)||[])add(edge);
    }
    const b=here.binding;
    if(b)add([b.owner,b.target,'default',b.line]);
    return [...groups.values()].sort((a,b)=>priority[a.type]-priority[b.type]);
  }
  function filtered(items,type,query){
    const q=query.toLowerCase().trim();
    return items.filter(x=>(!type||x.type===type)&&(!q||
      model.label(x.id).toLowerCase().includes(q)||model.path(x.id).toLowerCase().includes(q)));
  }
  // Run breadth-first passes by evidence quality. Prefer an all-static route,
  // then allow callback references, then caller-specific default bindings.
  function reachable(trail,skip=new Set(),only=null){
    const start=trail.at(-1), blocked=new Set(trail.map(x=>x.id)), best=new Map();
    const cache=new Map();
    for(const tier of [1,2,3]){
      const queue=[{item:start,prev:null,depth:0}], seen=new Set();
      let needsHigher=false;
      for(const state of queue){
        const item=state.item;
        const key=item.id+'|'+(item.binding?.target??'')+'|'+(state.prev?'step':'root');
        if(!cache.has(key))cache.set(key,branches(item,!state.prev&&trail.length===1));
        for(const x of cache.get(key)){
          if(blocked.has(x.id)||(!state.prev&&skip.has(x.id)))continue;
          if(priority[x.type]>tier){needsHigher=true;continue}
          const nextKey=x.id+'|'+(x.binding?.target??'');
          if(seen.has(nextKey))continue;
          const next={item:x,prev:state,depth:state.depth+1,tier};
          // Distinct bindings can revisit the same abstract declaration.
          // Never accept a path that folds back onto itself.
          let parent=state;
          while(parent&&parent.item.id!==x.id)parent=parent.prev;
          if(parent)continue;
          seen.add(nextKey);
          if(!best.has(x.id))best.set(x.id,next);
          if(only===x.id)return best;
          queue.push(next);
        }
      }
      if(!needsHigher)break;
    }
    return best;
  }
  function unwind(state){
    const path=[];
    for(let x=state;x?.prev;x=x.prev)path.push(x.item);
    return path.reverse();
  }
  function routes(trail,target,found){
    const paths=[],excluded=new Set();
    let hit=found.get(target);
    while(hit&&paths.length<3){
      const path=unwind(hit);
      paths.push(path);
      excluded.add(path[0].id);
      if(paths.length===3)break;
      hit=reachable(trail,excluded,target).get(target);
    }
    return paths;
  }
  // API candidates remain contextual, never create globally traversable edges.
  function endpoints(trail,found){
    const id=trail.at(-1).id,used=new Set(trail.slice(0,-1).map(x=>x.id)),result=[];
    for(const f of flows){
      if(!f.tour)continue;
      // Resume an API candidate only if the entire suffix after its entry
      // matches this specific trace, including any abstract declaration.
      if(used.has(f.entry)){
        const after=trail.slice(trail.findIndex(x=>x.id===f.entry)+1);
        const expected=f.defaults.flatMap(b=>[b.abstract,b.target]);
        if(after.length<=expected.length&&after.every((x,i)=>x.id===expected[i])){
          result.push({f,steps:[],skip:Math.floor(after.length/2),api:f.tour.api});
        }
        continue;
      }
      const origins=f.tour.origins.filter(o=>o.page===id||o.caller===id);
      const entry=id===f.entry, container=trail.length===1&&nodes[f.entry].parent===id;
      if(!entry&&!container&&!origins.length&&!found.has(f.entry))continue;
      const prefix=entry?[]:origins.length||container?null:unwind(found.get(f.entry));
      const sources=prefix===null&&origins.length?origins:[null];
      for(const o of sources){
        const steps=prefix??[{id:f.entry,type:container?'member':o.caller===id?'calls':'screen',
          evidence:[[o?.caller??f.entry,f.entry,'calls',o?.line??nodes[f.entry].line]]}];
        result.push({f,o,steps,api:f.tour.api});
      }
    }
    return result;
  }
  return {branches,filtered,reachable,routes,unwind,endpoints};
}

// Screen transitions carry the whole proof, including the final construction.
// Re-run BFS without previous first exits to expose distinct alternatives.
function screenPaths(prefix,target,exits){
  const blocked=new Set(prefix.map(s=>s.id)),paths=[],excluded=new Set();
  if(blocked.has(target))return paths;
  while(paths.length<3){
    const queue=[[]],seen=new Set(blocked);
    let hit;
    search:for(const path of queue){
      for(const step of exits((path.at(-1)||prefix.at(-1)).id)){
        if(seen.has(step.id)||(!path.length&&excluded.has(step.id)))continue;
        const next=[...path,step];
        if(step.id===target){hit=next;break search}
        seen.add(step.id);
        queue.push(next);
      }
    }
    if(!hit)break;
    paths.push(hit);
    excluded.add(hit[0].id);
  }
  return paths;
}
