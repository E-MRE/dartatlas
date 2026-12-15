// A call site pushes a frame on entry and consumes it on return. Walking
// upstream reverses those operations. A query can start inside any function.
function valueGraph({points,links},allowed=()=>true){
  const incoming=Map.groupBy(links,e=>e[1]),outgoing=Map.groupBy(links,e=>e[0]);
  const possible=new Set(['state','callback','implementation','external','condition','property','mutation','read','store','request','merge']);
  // Keep constructor field identity through whole-object forwarding.
  // Reading a sibling property cannot consume this particular member.
  const stored=id=>outgoing.get(id)?.find(e=>e[2]==='store')?.[1];
  const read=id=>incoming.get(id)?.find(e=>e[2]==='read')?.[0];
  // When the receiver is a known constructed local, its own initializer
  // supplies the field values. Do not pool writes from unrelated objects.
  function boundRead(id){
    const receiver=incoming.get(id)?.find(e=>e[2]==='property')?.[0];
    const defs=incoming.get(receiver);
    const object=defs?.length===1&&defs[0][2]==='assign'?defs[0][0]:receiver;
    return points[object]?.[2]==='object'&&incoming.get(object)?.some(
      e=>e[2]==='pack'&&stored(e[0])!=null&&stored(e[0])===read(id));
  }
  function choices(state,back){
    const options=[];
    for(const edge of (back?incoming:outgoing).get(state.id)||[]){
      const id=edge[back?0:1],token=(edge[5]||0)*(back?-1:1);
      if(!allowed(points[id][0])||!allowed(edge[3]))continue;
      if(edge[2]==='read'&&boundRead(edge[1]))continue;
      let fields=state.fields||[];
      const jsonPack=edge[2]==='pack'&&points[edge[0]][2]==='json';
      const pack=jsonPack||edge[2]==='pack'&&points[edge[1]][2]==='object';
      const access=edge[2]==='property';
      if(pack||access){
        const jsonAccess=access&&points[edge[1]][2]==='json';
        const field=jsonPack||jsonAccess?'json:'+points[edge[jsonPack?0:1]][1]:
          pack?stored(edge[0]):read(edge[1]);
        if(pack!==back){
          if(field!=null)fields=[...fields,field];
        }else if(fields.length){
          if(field!==fields.at(-1))continue;
          fields=fields.slice(0,-1);
        }
      }
      if(token<0&&state.stack.length&&state.stack.at(-1)!==-token)continue;
      const stack=token>0?[...state.stack,token]:token<0?state.stack.slice(0,-1):state.stack;
      options.push({id,stack,fields,edge,inferred:possible.has(edge[2])});
    }
    return options;
  }
  function paths(prefix,back){
    const queue=[prefix],ends=[],seen=new Set();
    let truncated=false;
    for(const path of queue){
      if(ends.length>=160||queue.length>3000){truncated=true;break}
      const head=path.at(-1),next=choices(head,back);
      const depth=path.length-prefix.length,kind=points[head.id][2];
      // JSON keys are searchable waypoints on both request and response paths.
      if(kind==='json'&&depth>0&&depth<24&&next.length)ends.push({path,stop:''});
      if(!back&&depth>0&&(kind==='api'||kind==='sink'&&points[head.id][1]!=='emit')){
        ends.push({path,stop:''});continue;
      }
      if(!next.length||depth>=24){
        ends.push({path,stop:next.length?'limit':''});
        if(next.length)truncated=true;
        continue;
      }
      for(const step of next){
        const key=[path[prefix.length]?.id??step.id,step.id,...step.stack,":",...step.fields].join('/');
        if(path.some(x=>x.id===step.id)){
          ends.push({path:[...path,step],stop:'cycle'});
        }else if(!seen.has(key)){
          seen.add(key);
          queue.push([...path,step]);
        }
      }
    }
    const rank=x=>['api','json','sink'].includes(points[x.path.at(-1).id][2])?0:
      x.path.some(s=>['api','json'].includes(points[s.id][2]))?1:x.stop?3:2;
    ends.sort((a,b)=>rank(a)-rank(b)||a.path.length-b.path.length);
    return {ends,truncated};
  }
  return {choices,paths};
}

function valueWorkspace(snapshot){
  const launch=$('#valuesButton');
  if(!snapshot?.links.length)return;
  const {points}=snapshot,dialog=$('#values'),body=$('#valueBody'),search=$('#valueSearch');
  let graph,back=false,prefix=[],scope=null,labels,tests=false,filter='',selection;
  const inTest=id=>m.path(id).startsWith('test/');
  const allowed=id=>tests||!inTest(id);
  const targets=new Map();
  for(const f of flows){
    if(!f.tour)continue;
    for(const step of f.tour.steps.filter(s=>s.role==='Servis')){
      const key=step.owner+'/'+step.line;
      targets.set(key,targets.has(key)&&targets.get(key)!==f.tour.api?null:f.tour.api);
    }
  }
  const title=ui('Veri yolculuğu','Data journey');
  $('#valueNote').textContent=ui('Statik analiz · Kesikli çizgi olası bağlantıyı gösterir. Çalışma anındaki değerler okunmaz.','Static analysis · Dashed lines mark possible links. Runtime values are never read.');
  launch.hidden=false;launch.textContent=title;
  $('#valueTitle').textContent=title;
  $('#valueClose').setAttribute('aria-label',ui('Kapat','Close'));
  $('#valueClose').onclick=()=>dialog.close();
  const kinds={state:'State',field:ui('Alan','Field'),local:ui('Yerel','Local'),variable:ui('Değişken','Variable'),
    parameter:ui('Parametre','Parameter'),return:ui('Dönüş','Return'),callback:'Callback',
    property:ui('Özellik','Property'),object:ui('Nesne','Object'),call:ui('Çağrı sonucu','Call result'),
    condition:ui('Koşul','Condition'),operation:ui('Dönüşüm','Transform'),collection:ui('Koleksiyon','Collection'),
    api:ui('İstek adayı','Request candidate'),json:ui('JSON alanı','JSON key'),sink:ui('Yazma','Write')};
  const roles={state:ui('Olası State aktarımı','Possible state binding'),display:ui('Widget metni','Widget text'),assign:ui('Atama','Assignment'),store:ui('Alana aktarım','Field binding'),read:ui('Alan okuma','Field read'),
    argument:ui('Argüman','Argument'),callback:ui('Olası callback','Possible callback'),implementation:ui('Olası uygulama','Possible implementation'),
    return:ui('Dönüş','Return'),result:ui('Çağrıya dönüş','Call result'),transform:ui('İşlem','Operation'),
    interpolate:ui('Metin birleştirme','Interpolation'),condition:ui('Koşullu dal','Conditional branch'),
    external:ui('Harici dönüşüm','External operation'),property:ui('Özellik erişimi','Property access'),
    serialize:ui('JSON eşlemesi','JSON mapping'),pack:ui('Nesneye ekleme','Packing'),write:ui('Yazma','Write'),
    request:ui('İstek adayı','Request candidate'),mutation:ui('Olası değişiklik','Possible mutation'),merge:ui('Olası atama','Possible assignment')};
  const display=id=>{
    const [owner,label,kind]=points[id];
    const target=targets.get(owner+'/'+points[id][4]);
    if(kind==='api'&&target)return label+' · '+target;
    return kind==='return'?name(owner)+' ↩':kind==='json'?'JSON · '+label:label;
  };
  const root=id=>({id,stack:[]});
  const place=id=>name(points[id][0])+' · '+loc(points[id][0],points[id][3]);
  function matches(id,q){return q.every(term=>labels[id].includes(term))}
  const hint=()=>prefix.length?ui('Yollarda ara','Filter paths'):ui('Değer, metot veya dosya ara','Find a value, method or file');
  function reset(){
    filter='';
    search.value='';search.placeholder=hint();search.setAttribute('aria-label',hint());draw();
    body.scrollTop=0;
  }
  function pick(id){prefix=[root(id)];reset()}
  function choose(q){
    const line=el('div',null,'vBar');
    line.append(el('b',scope==null?ui('Tüm proje','Whole project'):name(scope)));
    if(scope!=null)line.append(btn(ui('Tüm projede ara','Search whole project'),()=>{scope=null;draw()}));
    const toggle=btn(ui('Testler','Tests'),()=>{tests=!tests;draw()});
    toggle.setAttribute('aria-pressed',tests);line.append(toggle);
    body.append(line);
    const ids=[];
    const screen=scope!=null&&navigation.page(scope);
    const related=screen?navigation.anatomy(screen.page):null;
    for(let id=0;id<points.length;id++){
      const owner=points[id][0];
      if(!allowed(owner))continue;
      if(scope!=null&&owner!==scope&&nodes[owner].parent!==scope&&nodes[owner].file!==scope&&
        !related?.methods.has(owner)&&!related?.fields.has(owner))continue;
      if(matches(id,q))ids.push(id);
    }
    const rank=id=>{
      const [,label,k]=points[id];
      return q.includes(label.toLowerCase())?0:['local','field','parameter','variable','callback'].includes(k)?1:2;
    };
    ids.sort((a,b)=>rank(a)-rank(b));
    body.append(el('p',ids.length?quantity(ids.length,'değer','values'):ui('Bu kapsamda eşleşme yok.','No matching values in this scope.')));
    list(ids,id=>{
      const b=btn('',()=>pick(id),'vItem');
      b.append(el('span',kinds[points[id][2]],'vKind'),el('b',display(id)),el('small',place(id)));
      body.append(b);
    },body);
  }
  function steps(path){
    return path.map(s=>{
      const [o,,kind,at]=points[s.id];
      const [,,type,owner,line]=s.edge||[null,null,null,o,at];
      const role=roles[type]||kinds[kind];
      const proof=s.edge?display(s.edge[0])+' → '+display(s.edge[1]):display(s.id);
      return {title:display(s.id),role,owner,line,inferred:s.inferred,heading:name(o),
        reason:proof+' · '+(back?ui('Kaynağa doğru','Upstream'):ui('Kullanıma doğru','Downstream'))+' · '+place(s.id)};
    });
  }
  function explore(q){
    const controls=el('div',null,'vBar');
    controls.append(btn(ui('← Değer seç','← Choose value'),()=>{prefix=[];reset()}));
    for(const [flag,label] of [[false,ui('Nereye gidiyor?','Where to?')],[true,ui('Nereden geliyor?','Where from?')]]){
      const b=btn(label,()=>{back=flag;prefix=prefix.slice(0,1);reset()});
      b.setAttribute('aria-pressed',back===flag);controls.append(b);
    }
    body.append(controls);
    const path=el('div',null,'vTrail');
    prefix.forEach((s,i)=>{
      const b=btn(display(s.id),()=>{prefix=prefix.slice(0,i+1);reset()});
      b.title=place(s.id);path.append(b);
    });
    body.append(path,el('small',place(prefix.at(-1).id)));
    const next=graph.choices(prefix.at(-1),back);
    if(next.length){
      const branches=el('details');
      branches.append(el('summary',ui('Sonraki adımı seç','Choose next step')+' · '+next.length));
      list(next,s=>{
        const b=btn(display(s.id),()=>{prefix.push(s);reset()},'vItem');
        b.disabled=prefix.some(x=>x.id===s.id);
        b.append(el('small',roles[s.edge[2]]+' · '+place(s.id)));
        branches.append(b);
      },branches);
      body.append(branches);
    }
    const {ends,truncated}=graph.paths(prefix,back);
    const found=ends.filter(x=>x.path.length>1&&q.every(term=>x.path.some(s=>labels[s.id].includes(term))));
    const tabs=el('div',null,'vBar vFilters');
    const category=x=>points[x.path.at(-1).id][2];
    const items=found.filter(x=>!filter||category(x)===filter);
    for(const [id,label] of [['',ui('Tümü','All')],['api','API'],['json','JSON'],['sink',ui('Yazma','Writes')]]){
      const count=id?found.filter(x=>category(x)===id).length:found.length;
      if(!count&&id&&id!==filter)continue;
      const b=btn(label+' '+count,()=>{filter=id;draw()});
      b.setAttribute('aria-pressed',id===filter);tabs.append(b);
    }
    if(tabs.children.length>1)body.append(tabs);
    body.append(el('p',!items.length?q.length?ui('Eşleşen yol yok.','No matching path.'):ui('Bu yönde başka bağlantı çözülemedi.','No further link resolved in this direction.'):
      quantity(items.length,'aday yol','candidate paths')+(truncated?ui(' · Tarama sınırına ulaşıldı',' · Search limit reached'):'')));
    list(items,({path,stop})=>{
      const seq=steps(path),d=el('details');
      d.open=items.length===1;
      const last=path.at(-1).id,summary=el('summary');
      const via=path.find(s=>s.edge?.[2]==='callback');
      const route=via?' · '+name(via.edge[3]):'';
      summary.append(el('b',display(last)),el('span',quantity(seq.length,'adım','steps'),'vKind'),
        el('small',name(points[last][0])+route+' · '+(stop==='cycle'?ui('Döngü','Cycle'):stop?ui('Sınır','Limit'):
          seq.some(x=>x.inferred)?ui('Olası bağlantı içerir','Includes inferred links'):ui('Kod bağlantıları','Source links'))));
      d.append(summary);
      const actions=el('div',null,'vBar');
      actions.append(btn(ui('▶ Yolu oynat','▶ Play path'),()=>{
          const pos=body.scrollTop;
          dialog.close();
          player.replay(seq,()=>{
            dialog.showModal();
            actions.querySelector('button').focus({preventScroll:true});
            body.scrollTop=pos;
          });
        },'vPlay'),
        btn(ui('Ucu başlangıç yap','Start from endpoint'),()=>pick(last)));
      d.append(actions);
      seq.forEach(s=>{
        const row=el('div',null,'vRow'+(s.inferred?' vGuess':''));
        const b=btn('',()=>{dialog.close();select(s.owner)});
        b.append(el('small',s.role+' · '+loc(s.owner,s.line)),el('b',s.title),el('small',s.heading));
        row.append(b);editor(row,s.owner,s.line);d.append(row);
      });
      body.append(d);
    },body);
  }
  function draw(){
    body.replaceChildren();
    const q=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if(prefix.length)explore(q);else choose(q);
  }
  search.oninput=()=>{filter='';draw();body.scrollTop=0};
  launch.onclick=()=>{
    graph??=valueGraph(snapshot,allowed);
    labels??=points.map(([o,label,k],i)=>(display(i)+' '+place(i)+' '+kinds[k]+' '+k).toLowerCase());
    if(selection!==selected){prefix=[];selection=selected;back=false}
    if(!prefix.length){
      scope=Number.isInteger(selected)?selected:null;
      if(scope!=null&&inTest(scope))tests=true;
    }
    reset();dialog.showModal();search.focus();
  };
}
