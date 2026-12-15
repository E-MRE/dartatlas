// The active walk is local to the selected root. Graph navigation outside it
// stays independent, including the global search and the prepared API tours.
function createExplorer(player){
  const finder=pathFinder(m,nodes,flows,screens);
  const start=$('#explore'),target=$('#target'),bar=$('#walk'),local=$('#local');
  const undo=$('#undo'),forward=$('#forward'),replay=$('#replay');
  const dialog=$('#destinations'),search=$('#findtarget'),results=$('#routes');
  const types={calls:ui('Çağrılar','Calls'),creates:ui('Oluşturmalar','Creations'),references:ui('Referanslar','References'),default:ui('Varsayılanlar','Defaults'),member:ui('Üyeler','Members'),screen:ui('Ekranlar','Screens')};
  const roles={calls:ui('Metot çağrısı','Method call'),creates:ui('Nesne oluşturma','Object creation'),references:ui('Metot referansı','Method reference'),
    default:ui('Varsayılan uygulama','Default implementation'),member:ui('Üye','Member'),screen:ui('Ekran bağlantısı','Screen link')};
  let trail=[],kindFilter='',all=[],pending=null,walking=false,cycle=false;
  const library=createLibrary(finder,path=>{select(path[0].id);change(path)},path=>play(path));
  $('#savePath').onclick=()=>library.save(trail);
  const here=()=>trail.at(-1);
  const active=()=>walking&&view===2&&trail[0]?.id===selected;
  const repeat=x=>trail.some(t=>t.id===x.id);
  const place=id=>typeof id==='string'?id:loc(id);
  function cancel(){
    if(pending!=null){
      clearTimeout(pending);
      tree.classList.remove('moving');
      tree.querySelector('.following')?.classList.remove('following');
    }
    pending=null;
  }
  const previousFilters=new WeakMap();
  function remember(){
    if(walking&&trail.length)previousFilters.set(here(),{type:kindFilter,q:local.value,at:offsets.get('r')||0});
  }
  function update(){
    cancel();
    remember();
    if(trail[0]?.id!==selected){walking=false;trail=[]}
    $('#saved').hidden=view!==2&&view!==1;
    const canStart=view===2&&selected!==null;
    start.hidden=target.hidden=!canStart;
    bar.hidden=true;
    if(!canStart){walking=false;return;}
    if(!trail.length)trail=[{id:selected}];
    // Switching views returns to the ordinary graph with a resumable walk.
    walking=false;
    start.textContent=trail.length>1?ui('Keşfe dön','Resume exploration'):ui('Keşfet','Explore');
    target.hidden=trail.length>1&&cycle;
  }
  function change(next,animate=false){
    cancel();
    remember();
    trail=next;
    cycle=trail.length>1&&trail.slice(0,-1).some(x=>x.id===here().id);
    walking=true;
    start.hidden=$('#launch').hidden=true;
    target.hidden=cycle;
    bar.hidden=false;
    const saved=previousFilters.get(here());
    kindFilter=saved?.type||'';local.value=saved?.q||'';
    all=cycle?[]:finder.branches(here(),trail.length===1);
    offsets.clear();offsets.set('r',saved?.at||0);
    draw();
    if(animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      tree.querySelector('.root')?.animate([{opacity:.5,transform:'translateX(18px)'},{opacity:1,transform:'none'}],{duration:260});
    }
  }
  function advance(item){
    if(pending!=null||!active()||!all.includes(item))return;
    const next=[...trail,item];
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return change(next);
    const chosen=tree.querySelector('[data-key="r-'+visible().indexOf(item)+'"]');
    if(!chosen)return change(next,true);
    chosen.parentElement.classList.add('following');
    tree.classList.add('moving');
    pending=setTimeout(()=>change(next,true),320);
  }
  const visible=()=>finder.filtered(all,kindFilter,local.value);
  function draw(){
    cancel();
    const shown=visible(),current=here();
    const turn=trail.length;
    const choices=$('#groups');
    choices.replaceChildren();
    for(const type of ['',...Object.keys(types)]){
      const count=type?all.filter(x=>x.type===type).length:all.length;
      if(!count&&type)continue;
      const b=btn((types[type]||ui('Tümü','All'))+' '+count,()=>{
        kindFilter=type;offsets.clear();draw();
      });
      b.setAttribute('aria-pressed',type===kindFilter);
      choices.append(b);
    }
    $('#walkfilter').hidden=all.length<2;
    undo.disabled=turn===1;
    forward.disabled=all.length!==1;
    $('#savePath').disabled=turn===1;
    replay.disabled=turn===1;
    pinWalk.hidden=cycle||turn===1||typeof trail[0].id!=='number';
    $('#caption').textContent=ui('Keşif · ','Explore · Step ')+turn+ui('. adım · ',' · ')+quantity(shown.length,'dal','branches');
    $('#legend').textContent=cycle?ui('Döngü saptandı','Cycle detected'):all.length>1?ui('İlerlemek için bir dal seç','Choose a branch to continue'):all.length?ui('Tek dal · İleri →','One branch · Next →'):ui('Bağlantı sonu','End of path');
    const children=shown.map(item=>{
      item.walk=true;
      item.inferred=['default','screen'].includes(item.type);
      item.caption=repeat(item)?ui('↶ Döngü','↶ Cycle'):roles[item.type];
      const e=item.evidence[0];
      item.detail=(item.evidence.length>1?item.evidence.length+' konum · ':'')+
        nodes[nodes[e[0]].file].name+' · '+e[3];
      return item;
    });
    tree.className='walking';
    const root=branch({id:current.id},'r',new Set(),children);
    if(!children.length){
      root.querySelector('.empty').textContent=cycle?ui('Bu düğümden daha önce geçtin. Başka bir dal için geri dön.','Already visited. Go back to choose another branch.'):
        all.length?ui('Filtreyle eşleşen dal yok.','No matching branches.'):ui('Bu noktadan ileriye çözümlenmiş başka bağlantı yok.','No further links resolved here.');
    }
    const past=el('div',null,'past');
    trail.slice(0,-1).forEach((step,i)=>past.append(btn(name(step.id)+' →',()=>change(trail.slice(0,i+1)))));
    tree.replaceChildren(...(turn>1?[past]:[]),root);
    past.scrollLeft=past.scrollWidth;
    fit();
    side.replaceChildren(el('span',ui('Keşif','Exploration'),'tag'),el('h1',ui('İzlenen yol','Current path')));
    note(ui('Bir adıma tıklayarak o noktaya dönüp başka bir dal seçebilirsin.','Click any step to return and choose a different branch.'));
    const trace=el('div',null,'trail');
    trail.forEach((step,i)=>{
      const b=btn('',()=>change(trail.slice(0,i+1)));
      b.setAttribute('aria-current',i===turn-1?'step':'false');
      b.append(el('small',(i+1)+' · '+(roles[step.type]||ui('Başlangıç','Start'))),el('b',name(step.id)));
      trace.append(b);
    });
    side.append(trace);
    editor(side,current.id);
    relatedTests(trail.map(s=>s.id),side);
    if(turn>1){
      section(ui('Bağlantı kaynağı','Link source'));
      for(const [from,,type,line] of current.evidence){
        side.append(el('p',name(from)+' · '+(verbs[type]||roles[type])),el('div',loc(from,line),'code'));
      }
    }else side.append(el('div',place(current.id),'code'));
    if(cycle)note(ui('Döngü burada durduruldu.','Stopped at a cycle.'));
    if(turn>1)side.scrollTop=trace.offsetTop+trace.offsetHeight-side.clientHeight*0.65;
  }
  function sequence(path){
    return path.map((item,i)=>{
      const title=name(item.id);
      if(!i){
        const owner=typeof item.id==='string'?m.contents.get(item.id)[0]:item.id;
        return {role:ui('Başlangıç','Start'),title,owner,line:nodes[owner].line,heading:ui('Yolun başlangıcı','Starting point'),
          reason:typeof item.id==='string'?ui('Klasörün ilk dosyası aşağıda gösteriliyor.','The first file in the folder is shown below.'):ui('Kaynak kodundaki ilişkiler izleniyor. Çalışma sırası belirlenemez.','Following static links. Execution order is unknown.')};
      }
      const [owner,,type,line]=item.evidence[0];
      const from=name(owner);
      const reasons={
        calls:from+ui(' bu tanımı çağırıyor.',' calls this declaration.'),
        creates:from+ui(' bu nesneyi oluşturuyor.',' creates this object.'),
        references:from+ui(' bu metodu değer olarak kullanıyor. Çağrılması garanti edilmez.',' uses this method as a value. It may never be called.'),
        default:from+ui(' içindeki varsayılan değer bu uygulamaya işaret ediyor.',' uses a default pointing to this implementation.'),
        member:ui('Seçilen kapsamda tanımlanmış bir üye.','A member declared in the selected scope.'),
        screen:from+ui(' bu metodu çağırıyor. Ekran ilişkisi statik çıkarımdır.',' calls this method. Its screen is inferred.')
      };
      return {id:item.id,role:roles[type],title,owner,line,heading:roles[type],reason:reasons[type],
        inferred:type==='default'||type==='screen'};
    });
  }
  function stepsFor(path,endpoint){
    const steps=sequence(path);
    if(endpoint)for(const step of endpoint.f.tour.steps.slice(endpoint.skip||0))steps.push({...step,
      title:step.role==='API hedefi'?endpoint.api:name(step.id)});
    return steps;
  }
  function play(path,endpoint){
    cancel();
    player.replay(stepsFor(path,endpoint));
  }
  // Keep the pinned prefix independent of selection and tab changes.
  let pinned;
  function pins(tools,route){
    if(view===3)return;
    const id=view===1?navigation.page(selected)?.page??selected:selected;
    const eligible=Number.isInteger(id)&&nodes[id].kind!=='file';
    if(!eligible&&!pinned)return;
    tools.hidden=false;
    if(pinned){
      const label=btn(ui('Başlangıç · ','Start · ')+name(pinned[0].id)+
        (pinned.length>1?' → '+name(pinned.at(-1).id):''),()=>select(pinned[0].id),'pinLabel');
      label.title=loc(pinned[0].id);
      tools.append(label);
      if(eligible&&id!==pinned.at(-1).id)
        tools.append(btn(ui('Bitiş seç','Set end'),()=>connect(id,route),'primary'));
    }
    if(eligible&&(!pinned||id!==pinned[0].id||pinned.length>1)){
      tools.append(btn(pinned?ui('Başlangıcı değiştir','Replace start'):ui('Başlangıç seç','Set start'),()=>{
        pinned=[{id}];refresh();
      }));
    }
    if(pinned)tools.append(btn(ui('Temizle','Clear'),()=>{pinned=null;refresh()}));
  }
  function connect(id,route){
    const screensOnly=pinned.length===1&&!!navigation.page(pinned[0].id)&&!!navigation.page(id);
    let prefix=pinned;
    if(screensOnly){
      const first=navigation.page(pinned[0].id).page;
      id=navigation.page(id).page;
      prefix=route[0]?.id===first?route.slice():[{id:first}];
    }
    const paths=screensOnly&&prefix.length>1&&prefix.at(-1).id===id?[[]]:
      screensOnly?screenPaths(prefix,id,navigation.exits):
      finder.routes(prefix,id,finder.reachable(prefix,new Set(),id));
    const labels=prefix.map(x=>name(x.id));
    if(prefix.at(-1).id!==id)labels.push(name(id));
    $('#start').textContent=labels.join(' → ');
    search.hidden=true;
    preview(paths,null,prefix,screensOnly,true);
    dialog.showModal();
  }
  function preview(paths,endpoint,prefix=trail,screensOnly=false,fixed=false){
    results.replaceChildren();
    $('#filters').hidden=true;
    $('#resultcount').textContent=endpoint?ui('Hazır API yolu','Guided API path'):paths.length===1?ui('Önerilen yol','Suggested path'):ui('Farklı ilk dallardan ','Distinct starting branches · ')+paths.length+ui(' yol',' paths');
    if(!paths.length){
      $('#resultcount').textContent=ui('Yol bulunamadı','No path found');
      results.append(el('p',ui('Bu yönde yeni bir bağlantı bulunamadı. Statik analiz bazı geçişleri çözemeyebilir.','No new path in this direction. Static analysis can miss transitions.')));
      return;
    }
    if(!fixed)results.append(btn(ui('← Hedeflere dön','← Back to targets'),matches,'returnResults'));
    if(paths.length>1){
      const compare=el('details');
      compare.append(el('summary',ui('Alternatifleri karşılaştır','Compare alternatives')));
      const record=(suffix,i)=>{
        const path=[...prefix,...suffix];
        return {title:ui('Yol ','Path ')+(i+1),steps:path.map(x=>[x.id,x.type]),labels:path.map(x=>name(x.id))};
      };
      for(let i=1;i<paths.length;i++)compare.append(comparison(record(paths[0],0),record(paths[i],i)));
      results.append(compare);
    }
    for(const path of paths){
      const full=[...prefix,...path];
      const block=el('article');
      const steps=screensOnly?journeys.sequence(full):stepsFor(full,endpoint);
      const summary=steps.some(x=>x.inferred)?ui('Olası bağlantı içerir','Includes an inferred link'):
        full.some(x=>x.type==='references')?ui('Metot referansı içerir','Includes a method reference'):ui('Doğrudan kod kanıtı','Direct code evidence');
      block.append(el('b',quantity(steps.length,'adım','steps')+' · '+summary));
      const ol=el('ol');
      for(const step of steps){
        const li=el('li',step.title);
        li.append(el('small',roleLabel(step.role)+' · '+loc(step.owner,step.line),'code'));
        ol.append(li);
      }
      const detail=el('details');detail.open=paths.length===1;
      const first=steps[prefix.length]?.title;
      const end=steps.at(-1).title;
      detail.append(el('summary',first&&first!==end?first+' → '+end:end),ol);
      block.append(detail);
      const actions=el('div',null,'routeActions');
      actions.append(btn(ui('▶ Yolu oynat','▶ Play path'),()=>{dialog.close();screensOnly?journeys.play(full):play(full,endpoint)},'primary'));
      if(!endpoint)actions.append(btn(ui('Yolu aç','Open path'),()=>{dialog.close();
        if(screensOnly)return journeys.resume(full);
        if(fixed){view=2;select(full[0].id)}
        change(full,true)}));
      if(!endpoint)actions.append(btn(ui('☆ Yolu kaydet','☆ Save path'),()=>{dialog.close();library.save(full,screensOnly)}));
      block.append(actions);
      results.append(block);
    }
    results.scrollTop=0;
    results.querySelector('.primary')?.focus({preventScroll:true});
  }
  $('#saved').textContent=ui('★ Kayıtlı yollar','★ Saved paths');
  $('#savePath').textContent=ui('☆ Yolu kaydet','☆ Save path');
  $('#libClose').setAttribute('aria-label',ui('Kapat','Close'));
  let found,endpoints,filter='',autoFilter=false;
  function matches(){
    const q=search.value.toLowerCase().trim();
    results.replaceChildren();
    let visible=endpoints.filter(x=>[x.api,name(x.f.entry),x.o?name(x.o.caller):'',x.o?.route||''].join(' ').toLowerCase().includes(q));
    const rank=id=>{
      const v=name(id).toLowerCase();
      return v===q||v===q+'()'?0:v.startsWith(q)?1:v.includes(q)?2:3;
    };
    let ids=[...found.keys()].filter(id=>!q||name(id).toLowerCase().includes(q)||m.path(id).toLowerCase().includes(q));
    const filters=$('#filters');
    filters.hidden=false;filters.replaceChildren();
    const near=ids.filter(i=>found.get(i).depth===1);
    const methods=ids.filter(i=>['method','function'].includes(nodes[i].kind));
    for(const [type,title,count] of [['',ui('Tümü','All'),ids.length+visible.length],['api','API',visible.length],['near',ui('Tek adım','One hop'),near.length],['methods',ui('Metotlar','Methods'),methods.length]]){
      const tab=btn(title+' '+count,()=>{autoFilter=false;filter=type;matches()});
      tab.setAttribute('aria-pressed',type===filter);
      filters.append(tab);
    }
    if(filter==='api')ids=[];
    if(filter==='methods')ids=methods;
    if(filter==='near')ids=near;
    if(filter&&filter!=='api')visible=[];
    ids.sort((a,b)=>(q?rank(a)-rank(b):0)||found.get(a).depth-found.get(b).depth||found.get(a).tier-found.get(b).tier);
    $('#resultcount').textContent=quantity(ids.length,'kod hedefi','code targets')+' · '+quantity(visible.length,'API yolu','API paths');
    if(!ids.length&&!visible.length){
      results.append(el('p',q?ui('Bu arama için erişilebilir hedef bulunamadı.','No reachable targets match your search.'):ui('Bu düğümden yeni bir hedefe ulaşılamıyor.','No new targets from here.')));
    }
    if(visible.length){
      results.append(el('h2',ui('API yolları','API paths')));
      const grouped=Map.groupBy(visible,x=>x.api);
      list([...grouped],([api,items])=>{
        if(items.length>1){
          const d=el('details');
          d.append(el('summary',api+' · '+quantity(items.length,'başlangıç','starts')));
          list(items,x=>d.append(btn(name(x.f.entry)+' · '+(x.o?loc(x.o.caller,x.o.line):loc(x.f.entry)),()=>preview([x.steps],x))),d);
          results.append(d);
          return;
        }
        const x=items[0];
        const b=btn(x.api,()=>preview([x.steps],x));
        b.append(el('small',name(x.f.entry)+(x.o?' · '+name(x.o.caller)+' · '+x.o.line:'')));
        results.append(b);
      },results);
    }
    if(ids.length){
      results.append(el('h2',ui('Kod hedefleri','Code targets')));
      list(ids,id=>{
        const state=found.get(id);
        const b=btn(name(id),()=>preview(finder.routes(trail,id,found)));
        b.append(el('small',quantity(state.depth,'bağlantı','links')+' · '+loc(id)));
        results.append(b);
      },results);
    }
    results.scrollTop=0;
  }
  target.onclick=()=>{
    cancel();
    if(!walking&&trail.length>1)change(trail);
    found=finder.reachable(trail);
    endpoints=finder.endpoints(trail,found);
    $('#start').textContent=(trail.length>1?ui('Devam noktası · ','Continue from · '):ui('Başlangıç · ','Start · '))+name(here().id);
    search.hidden=false;search.value='';autoFilter=true;filter=endpoints.length&&found.size>12?'api':'';
    matches();
    dialog.showModal();
    search.focus();
  };
  $('#dismiss').onclick=()=>dialog.close();
  search.oninput=()=>{if(autoFilter)filter='';matches()};
  search.onkeydown=e=>{
    if(e.key==='Enter'){
      const top=results.querySelector('.primary,button:not(.returnResults),summary');
      top?.click();
    }
    if(e.key==='ArrowDown')results.querySelector('button')?.focus();
  };
  start.onclick=()=>change(trail);
  local.oninput=()=>{offsets.clear();draw()};
  undo.onclick=()=>{if(trail.length>1)change(trail.slice(0,-1))};
  forward.onclick=()=>{if(all.length===1)advance(all[0])};
  replay.onclick=()=>{if(trail.length>1)play(trail)};
  const pinWalk=btn(ui('Adımları sabitle','Pin steps'),()=>{
    pinned=trail.slice();
    refresh();
  });
  $('#walkbar').append(pinWalk);
  $('#leave').onclick=()=>refresh();
  document.addEventListener('keydown',e=>{
    if(!active()||$('#values').open||$('#library').open||dialog.open||!$('#player').hidden||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||
      ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    const actions={ArrowLeft:undo,ArrowRight:forward,Escape:$('#leave')};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key].click()}
  });
  return {pins,update,advance,draw,active,saveRoute:path=>library.save(path,true)};
}
