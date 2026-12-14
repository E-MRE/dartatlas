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
    replay.disabled=turn===1;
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
    tree.replaceChildren(root);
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
      return {role:roles[type],title,owner,line,heading:roles[type],reason:reasons[type],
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
  function preview(paths,endpoint){
    results.replaceChildren();
    $('#resultcount').textContent=endpoint?ui('Hazır API yolu','Guided API path'):paths.length===1?ui('Önerilen yol','Suggested path'):ui('Farklı ilk dallardan ','Distinct starting branches · ')+paths.length+ui(' yol',' paths');
    results.append(btn(ui('← Hedeflere dön','← Back to targets'),matches,'returnResults'));
    for(const path of paths){
      const full=[...trail,...path];
      const block=el('article');
      const steps=stepsFor(full,endpoint);
      const summary=steps.some(x=>x.inferred)?ui('Olası bağlantı içerir','Includes an inferred link'):
        full.some(x=>x.type==='references')?ui('Metot referansı içerir','Includes a method reference'):ui('Doğrudan kod kanıtı','Direct code evidence');
      block.append(el('b',quantity(steps.length,'adım','steps')+' · '+summary));
      const ol=el('ol');
      for(const step of steps){
        const li=el('li',step.title);
        li.append(el('small',roleLabel(step.role)+' · '+loc(step.owner,step.line),'code'));
        ol.append(li);
      }
      block.append(ol);
      const actions=el('div',null,'routeActions');
      actions.append(btn(ui('▶ Yolu oynat','▶ Play path'),()=>{dialog.close();play(full,endpoint)},'primary'));
      if(!endpoint)actions.append(btn(ui('Yolu aç','Open path'),()=>{dialog.close();change(full,true)}));
      block.append(actions);
      results.append(block);
    }
    results.scrollTop=0;
    results.querySelector('.primary')?.focus({preventScroll:true});
  }
  let found,endpoints;
  function matches(){
    const q=search.value.toLowerCase().trim();
    results.replaceChildren();
    const visible=endpoints.filter(x=>[x.api,name(x.f.entry),x.o?name(x.o.caller):'',x.o?.route||''].join(' ').toLowerCase().includes(q));
    const rank=id=>{
      const v=name(id).toLowerCase();
      return v===q||v===q+'()'?0:v.startsWith(q)?1:v.includes(q)?2:3;
    };
    const ids=[...found.keys()].filter(id=>!q||name(id).toLowerCase().includes(q)||m.path(id).toLowerCase().includes(q));
    if(q)ids.sort((a,b)=>rank(a)-rank(b));
    $('#resultcount').textContent=quantity(ids.length,'kod hedefi','code targets')+' · '+quantity(visible.length,'API yolu','API paths');
    if(!ids.length&&!visible.length){
      results.append(el('p',q?ui('Bu arama için erişilebilir hedef bulunamadı.','No reachable targets match your search.'):ui('Bu düğümden yeni bir hedefe ulaşılamıyor.','No new targets from here.')));
    }
    if(visible.length){
      results.append(el('h2',ui('API yolları','API paths')));
      list(visible,x=>{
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
    search.value='';
    matches();
    dialog.showModal();
    search.focus();
  };
  $('#dismiss').onclick=()=>dialog.close();
  search.oninput=matches;
  search.onkeydown=e=>{
    if(e.key==='Enter')results.querySelector('.primary,button:not(.returnResults)')?.click();
    if(e.key==='ArrowDown')results.querySelector('button')?.focus();
  };
  start.onclick=()=>change(trail);
  local.oninput=()=>{offsets.clear();draw()};
  undo.onclick=()=>{if(trail.length>1)change(trail.slice(0,-1))};
  forward.onclick=()=>{if(all.length===1)advance(all[0])};
  replay.onclick=()=>{if(trail.length>1)play(trail)};
  $('#leave').onclick=()=>refresh();
  document.addEventListener('keydown',e=>{
    if(!active()||dialog.open||!$('#player').hidden||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||
      ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    const actions={ArrowLeft:undo,ArrowRight:forward,Escape:$('#leave')};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key].click()}
  });
  return {update,advance,draw,active};
}
