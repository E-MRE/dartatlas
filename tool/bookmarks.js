// Persist structural identities only. A new snapshot may reorder every node.
function pathRecords(nodes,model,finder,nav){
  const key=id=>{
    if(typeof id==='string')return JSON.stringify(['folder',id]);
    const parts=[model.path(id)];
    for(let i=id;i!=null&&nodes[i].kind!=='file';i=nodes[i].parent){
      const n=nodes[i];
      parts.push(n.kind,n.name,n.signature??null);
    }
    return JSON.stringify(parts);
  };
  let lookup;
  function index(){
    if(lookup)return;
    lookup=new Map();
    for(const id of [...nodes.keys(),...model.contents.keys()]){
      const k=key(id);
      lookup.set(k,lookup.has(k)?null:id);
    }
  }
  function describe(step){
    if(step.type==='navigation')return {key:key(step.id),type:step.type,
      sources:step.evidence.flatMap(([u,v])=>[key(u),key(v)]),
      kinds:step.evidence.map(e=>e[2])};
    return {key:key(step.id),type:step.type||'start',
      sources:(step.evidence||[]).map(e=>key(e[0])).sort()};
  }
  function capture(path){
    return path.map(describe);
  }
  function resolve(saved,screen=false){
    index();
    const path=[];
    for(const part of saved){
      if(!lookup.has(part.key))return {path,status:'missing'};
      const id=lookup.get(part.key);
      if(id===null||part.sources.some(k=>lookup.get(k)==null))return {path,status:'changed'};
      if(screen){
        if(!nav?.page(id))return {path,status:'changed'};
        if(!path.length){path.push({id});continue}
        const matches=nav.exits(path.at(-1).id).filter(s=>s.id===id&&JSON.stringify(describe(s))===JSON.stringify(part));
        if(matches.length!==1)return {path,status:'changed'};
        path.push(matches[0]);continue;
      }
      const options=path.length?finder.branches(path.at(-1),path.length===1):[{id}];
      const step=options.find(s=>s.id===id&&(s.type||'start')===part.type);
      if(!step||JSON.stringify(describe(step).sources)!==JSON.stringify(part.sources))return {path,status:'changed'};
      path.push(step);
    }
    return {path,status:'ok'};
  }
  return {capture,resolve};
}
function commonStart(a,b){
  let i=0;
  while(i<a.length&&i<b.length&&JSON.stringify(a[i])===JSON.stringify(b[i]))i++;
  return i;
}
function createLibrary(finder,openPath,playPath){
  const records=pathRecords(nodes,m,finder,navigation);
  const modal=$('#library'),body=$('#savedBody'),trigger=$('#saved');
  const key=()=>JSON.stringify(['dartatlas.paths.v1',project,location.pathname]);
  const label=step=>name(step.id);
  const status={ok:ui('Bağlantılar geçerli','Links verified'),missing:ui('Tanım eksik','Missing declaration'),changed:ui('Bağlantı değişmiş veya belirsiz','Changed or ambiguous link')};
  const error=ui('Kayıt alanı okunamadı veya dolu. Mevcut kayıtlar korunuyor.','Storage unavailable, invalid or full. Existing records are preserved.');
  function read(){
    const saved=JSON.parse(localStorage.getItem(key())??'[]');
    if(!Array.isArray(saved)||!saved.every(x=>typeof x?.title==='string'&&typeof x.note==='string'&&
      Array.isArray(x.labels)&&x.labels.every(s=>typeof s==='string')&&Array.isArray(x.steps)&&
      x.steps.length>=2&&x.steps.length===x.labels.length&&x.steps.every(s=>typeof s?.key==='string'&&Array.isArray(s.sources))))throw Error(error);
    return saved;
  }
  function show(title){
    $('#libTitle').textContent=title;
    body.replaceChildren();
    if(!modal.open)modal.showModal();
  }
  $('#libClose').onclick=()=>modal.close();
  function save(path,screen=false){
    show(screen?ui('Ekran rotasını kaydet','Save screen route'):ui('Yolu kaydet','Save path'));
    const labels=path.map(label);
    const checked=records.resolve(records.capture(path),screen);
    if(checked.status!=='ok'){
      body.append(el('p',ui('Belirsiz tanımlar nedeniyle bu yol güvenle kaydedilemiyor.','Ambiguous declarations prevent saving this path.')));
      return;
    }
    const form=el('form'),title=el('input'),memo=el('textarea');
    title.required=true;title.maxLength=120;memo.maxLength=600;
    title.value=(labels[0]+' → '+labels.at(-1)).slice(0,120);
    const field=(caption,input)=>{const l=el('label',caption);l.append(input);return l};
    const message=el('p');
    form.append(field(ui('Yol adı','Path name'),title),field(ui('Not (isteğe bağlı)','Note (optional)'),memo),
      el('p',labels.join(' → ')),el('p',ui('Bu tarayıcıda, bu haritaya özel. Tarayıcı verilerini silersen kayıtlar da silinir.','Local to this browser and map. Clearing browser data removes paths.')),
      message,el('button',ui('Kaydet','Save'),'primary'));
    form.onsubmit=e=>{
      e.preventDefault();
      if(!title.value.trim())return title.focus();
      try{
        const saved=read();
        saved.unshift({screen,title:title.value.trim(),note:memo.value,labels,steps:records.capture(path)});
        localStorage.setItem(key(),JSON.stringify(saved));
      }catch{message.textContent=error;return}
      browse();
    };
    body.append(form);title.select();
  }
  function compare(a,b){
    show(ui('Yolları karşılaştır','Compare paths'));
    body.append(btn(ui('← Kayıtlara dön','← Back to saved paths'),browse),comparison(a,b));
  }
  function browse(){
    show(ui('Kayıtlı yollar','Saved paths'));
    let saved;
    try{saved=read()}catch{body.append(el('p',error));return}
    if(!saved.length)body.append(el('p',ui('Keşfet ile bir dal izle ve ☆ Yolu kaydet düğmesini kullan.','Follow a branch in Explore and select ☆ Save path.')));
    let first=null;
    for(const [i,item] of saved.entries()){
      const screen=item.screen===true;
      const {path,status:state}=records.resolve(item.steps,screen);
      const resume=()=>{modal.close();if(screen)journeys.resume(path);else{view=2;openPath(path)}};
      const replay=()=>{modal.close();if(screen)journeys.play(path);else playPath(path)};
      const card=el('article'),actions=el('div',null,'routeActions');
      card.append(el('small',screen?ui('Ekran rotası','Screen route'):ui('Kod akışı','Code path'),'tag'),el('strong',item.title),el('p',item.note),el('small',item.labels.join(' → ')),
        el('p',status[state]+(state==='ok'?'':' · '+item.labels[path.length]),state));
      if(state==='ok'){
        actions.append(btn(ui('Yolu aç','Open path'),resume,'primary'),
          btn(ui('▶ Oynat','▶ Play'),replay));
      }else if(path.length){
        actions.append(btn(ui('Son geçerli adıma git','Open verified prefix'),resume));
      }
      if(saved.length>1){
        const pick=btn(ui('Karşılaştır','Compare'),()=>{
          if(first===null){first=item;pick.disabled=true;pick.textContent=ui('İkinci yolu seç','Select another path')}
          else compare(first,item);
        });
        actions.append(pick);
      }
      actions.append(btn(ui('Sil','Delete'),()=>{
        if(!confirm(ui('Bu kayıt silinsin mi?','Delete this saved path?')))return;
        try{
          if(JSON.stringify(read())!==JSON.stringify(saved))return browse();
          localStorage.setItem(key(),JSON.stringify(saved.filter((_,j)=>j!==i)));
          browse();
        }catch{card.append(el('p',error))}
      }));
      card.append(actions);body.append(card);
    }
  }
  trigger.onclick=browse;
  return {save};
}
function comparison(a,b){
  const count=commonStart(a.steps,b.steps);
  const wrap=el('div');
  wrap.append(el('p',ui('Ortak başlangıç · ','Shared start · ')+quantity(count,'adım','steps')));
  const columns=el('div',null,'compare');
  for(const item of [a,b]){
    const col=el('div');
    col.append(el('strong',item.title));
    item.labels.forEach((text,i)=>col.append(el('p',(i+1)+' · '+text,i<count?'same':i===count?'split':'')));
    columns.append(col);
  }
  wrap.append(columns);
  return wrap;
}
