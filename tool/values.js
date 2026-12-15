// A call site pushes a frame on entry and consumes it on return. Walking
// upstream reverses those operations. A query can start inside any function.
function valueGraph({points,links},allowed=()=>true){
  const incoming=Map.groupBy(links,e=>e[1]),outgoing=Map.groupBy(links,e=>e[0]);
  const possible=new Set(['element','state','callback','implementation','external','condition','property','mutation','read','store','request','merge']);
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
  // Apply the same source filters and field boundaries as the traversal.
  function direction(id,preferred=false){
    if(!allowed(points[id][0]))return null;
    const start={id,stack:[]};
    if(choices(start,preferred).length)return preferred;
    return choices(start,!preferred).length?!preferred:null;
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
    // A very wide graph can hit the queue limit before reaching any leaf.
    if(truncated&&!ends.length){
      for(const path of queue.slice(1,161))ends.push({path,stop:'limit'});
    }
    const rank=x=>['api','json','sink'].includes(points[x.path.at(-1).id][2])?0:
      x.path.some(s=>['api','json'].includes(points[s.id][2]))?1:x.stop?3:2;
    ends.sort((a,b)=>rank(a)-rank(b)||a.path.length-b.path.length);
    return {ends,truncated};
  }
  return {choices,paths,direction};
}

// Human labels are search aliases only. Identity always comes from the snapshot.
function journeyWords(raw,tr){
  const words=raw.replace(/^_+|(?:Controller)?\.text$|(?:Page|Screen)$/g,'')
    .replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[_.]+/g,' ').trim();
  const phrases={'my sales':'Satışlarım','initial order amount':'Başlangıçtaki sipariş tutarı',
    'initial order date':'Başlangıçtaki sipariş tarihi','initial name surname':'Başlangıçtaki ad soyad',
    'order amount':'Sipariş tutarı','order date':'Sipariş tarihi','filtered orders':'Filtrelenmiş siparişler',
    'find order':'Bulunan sipariş','name surname':'Ad soyad'};
  if(tr&&Object.hasOwn(phrases,words.toLowerCase()))return phrases[words.toLowerCase()];
  const terms={orders:'Siparişler',login:'Giriş',phone:'Telefon',password:'Şifre',email:'E-posta',customer:'Müşteri',
    product:'Ürün',stock:'Stok',basket:'Sepet',cart:'Sepet',sale:'Satış',sales:'Satışlar',
    amount:'Tutar',total:'Toplam',price:'Fiyat',payment:'Ödeme',payments:'Ödemeler',discount:'İndirim',
    barcode:'Barkod',camera:'Kamera',reader:'Okuyucu',name:'Ad',username:'Kullanıcı adı',
    address:'Adres',code:'Kod',search:'Arama',store:'Mağaza',mobile:'Mobil',tablet:'Tablet',
    book:'Kitap',raw:'Ham',isbn:'ISBN',quantity:'Miktar',tax:'Vergi',order:'Sipariş',detail:'Detay',
    details:'Detaylar',list:'Liste',catalog:'Katalog',start:'Başlangıç',success:'Başarılı',result:'Sonuç'};
  const parts=words.split(/ +/);
  const translated=tr&&parts.every(x=>Object.hasOwn(terms,x.toLowerCase()));
  const text=translated?parts.map(x=>terms[x.toLowerCase()]).join(' '):words;
  return text?text[0].toUpperCase()+text.slice(1):raw;
}
function journeyGroups(paths,points,back){
  const groups=new Map();
  for(const x of paths){
    if(x.path.length<2)continue;
    const last=x.path.at(-1).id;
    const [,,kind]=points[last];
    const type=x.stop?'partial':back?'source':({api:'api',json:'json',sink:'sink'})[kind]||'other';
    const key=type+'/'+last;
    if(!groups.has(key))groups.set(key,{type,last,paths:[]});
    groups.get(key).paths.push(x);
  }
  const order=['api','json','sink','source','other','partial'];
  // Prefer a resolved consumer over an unresolved callback slot.
  const unresolved=g=>g.type==='other'&&points[g.last][2]==='callback'?1:0;
  return [...groups.values()].sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type)||
    unresolved(a)-unresolved(b)||
    a.paths[0].path.length-b.paths[0].path.length);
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
  launch.hidden=false;launch.textContent=title;
  $('#valueTitle').textContent=title;
  $('#valueClose').setAttribute('aria-label',ui('Kapat','Close'));
  $('#valueClose').onclick=()=>dialog.close();
  const kinds={state:'State',field:ui('Alan','Field'),local:ui('Yerel','Local'),variable:ui('Değişken','Variable'),
    parameter:ui('Parametre','Parameter'),return:ui('Dönüş','Return'),callback:'Callback',
    property:ui('Özellik','Property'),object:ui('Nesne','Object'),call:ui('Çağrı sonucu','Call result'),
    condition:ui('Koşul','Condition'),operation:ui('Dönüşüm','Transform'),collection:ui('Koleksiyon','Collection'),
    api:ui('İstek adayı','Request candidate'),json:ui('JSON alanı','JSON key'),sink:ui('Yazma','Write')};
  const roles={element:ui('Listeden öğe','Collection element'),state:ui('Olası State aktarımı','Possible state binding'),display:ui('Widget metni','Widget text'),assign:ui('Atama','Assignment'),store:ui('Alana aktarım','Field binding'),read:ui('Alan okuma','Field read'),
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
  function pick(id){chosen=scope;prefix=[root(id)];back=graph.direction(id,back)??back;reset()}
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
    if(preferred){
      const index=items.findIndex(x=>x.path.map(s=>s.id).join()===preferred.map(s=>s.id).join());
      if(index>0)items.unshift(...items.splice(index,1));
      preferred=null;
    }
    list(items,({path,stop})=>{
      const seq=steps(path),d=el('details');
      d.dataset.route=path.map(x=>x.id).join('-');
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
  const baseNote=ui('Yollar koddan çıkarılan olasılıklardır. Gerçek veriler okunmaz.','Paths are inferred from code. No runtime data is read.');
  // The guide and the code view share the selected value, graph and player.
  const aliases=raw=>journeyWords(raw,true)+' '+journeyWords(raw,false);
  const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
  const textInput=i=>points[i][2]==='property'&&/\.text$/.test(points[i][1]);
  const pageName=id=>nodes[id].name;
  const file=id=>m.path(points[id][0]);
  let byOwner;
  const guided=btn(ui('Rehber','Guide'),()=>mode(true));
  const advanced=btn(ui('Teknik görünüm','Code view'),()=>mode(false));
  const modes=el('div',null,'jTabs');
  modes.append(guided,advanced);
  $('#valueClose').before(modes);
  let guide=true,selectedPage=null,chosen=null,query='',showAll=false,active=0,variant=0;
  let journey,preferred,allValues=false,unfiltered;
  const cache=new Map(),searchIndex=[];
  function mode(flag){
    guide=flag;
    search.hidden=guide&&!!prefix.length;
    search.value=guide?query:'';
    filter='';draw();body.scrollTop=0;
  }
  function pageIds(id){
    if(cache.has(id))return cache.get(id);
    const g=navigation.anatomy(id);
    const ids=[...new Set([id,...g.fields,...g.methods,...m.members(id)])]
      .flatMap(o=>byOwner.get(o)||[]);
    cache.set(id,ids);
    return ids;
  }
  const titleFor=i=>points[i][1];
  const rankValue=i=>textInput(i)?0:({field:1,variable:1,parameter:2,local:3,json:4,api:5})[points[i][2]]??6;
  const compare=new Intl.Collator('en',{numeric:true}).compare;
  const byValue=(a,b)=>rankValue(a)-rankValue(b)||compare(titleFor(a),titleFor(b))||
    compare(file(a),file(b))||points[a][3]-points[b][3];
  function sourceInfo(label,detail){
    const d=el('details',null,'jSource');
    d.append(el('summary',label),el('small',detail));return d;
  }
  function icon(type){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',({
      api:'M3 4h18v6H3z M3 14h18v6H3z M6 7h1 M6 17h1',
      json:'M9 3Q6 3 6 6V9Q6 12 3 12Q6 12 6 15V18Q6 21 9 21 M15 3Q18 3 18 6V9Q18 12 21 12Q18 12 18 15V18Q18 21 15 21',
      page:'M4 3h16v18H4z M4 8h16 M8 12h8 M8 16h5',
      field:'M3 5h18v14H3z M9 9h6 M12 9v6 M10 15h4',
      flow:'M4 6h10a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h12 M17 17l3 3-3 3'
    })[type]||'M4 12h16 M14 6l6 6-6 6');
    svg.append(path);return svg;
  }
  function browse(){
    const terms=fold(query).trim().split(/\s+/).filter(Boolean);
    const match=s=>terms.every(t=>s.includes(t));
    const pages=screens.filter(s=>allowed(s.page)&&pageIds(s.page).some(i=>allowed(points[i][0])))
      .sort((a,b)=>Number(!!navigation.tours(b.page).length)-Number(!!navigation.tours(a.page).length)||
        compare(pageName(a.page),pageName(b.page)));
    const local=scope!=null&&!navigation.page(scope)&&!allValues;
    const pageTerms=s=>fold(pageName(s.page)+' '+aliases(pageName(s.page))+' '+s.title+' '+m.path(s.page));
    const pageMatches=s=>match(pageTerms(s));
    const valueMatches=(i,context='')=>!terms.length||match(context+' '+(searchIndex[i]??=fold(labels[i]+' '+aliases(titleFor(i)))));
    const visible=pages.filter(s=>{
      const context=pageTerms(s);
      return match(context)||pageIds(s.page).some(i=>allowed(points[i][0])&&valueMatches(i,context));
    });
    if(!local&&!allValues&&!visible.some(s=>s.page===selectedPage))selectedPage=visible[0]?.page??null;
    const layout=el('div',null,'jLayout'),left=el('div',null,'jList'),right=el('div',null,'jDetail');
    const openPage=id=>{
      scope=id;selectedPage=id;allValues=id==null;showAll=false;
      if(id!=null&&pages.some(s=>s.page===id&&pageMatches(s)))query=search.value='';
      draw();focusPanel();
    };
    const intro=el('div',null,'jIntro');
    intro.append(el('h3',ui('Hangi veriyi izlemek istiyorsun?','What do you want to trace?')),
      el('p',pages.length?ui('Bir ekran seç, ardından o ekrandaki bir değeri izle.','Pick a screen, then follow one of its values.'):
        ui('Bir dosyadan değer seç veya adıyla ara.','Choose a value from a file or search by name.')));
    body.append(intro);
    left.append(el('h4',ui('Ekranlar','Screens')+' · '+visible.length));
    const full=btn(ui('Tüm dosyalar','All files'),()=>openPage(null),'jPick');
    full.setAttribute('aria-pressed',!local&&(allValues||!visible.length));left.append(full);
    let featured;
    for(const s of visible){
      const linked=!!navigation.tours(s.page).length;
      if(featured!==linked)left.append(el('h5',linked?ui('Servis bağlantısı bulunanlar','Linked to services'):ui('Diğer ekranlar','Other screens')));
      featured=linked;
      const b=btn('',()=>openPage(s.page),'jPick');
      b.append(icon('page'),el('b',pageName(s.page)));
      if(s.title?.startsWith('/'))b.append(el('small',s.title));
      if(visible.some(t=>t.page!==s.page&&name(t.page)===name(s.page)))b.append(el('small',m.path(s.page)));
      b.setAttribute('aria-pressed',s.page===selectedPage&&!allValues);left.append(b);
    }
    const current=local?scope:allValues?null:selectedPage;
    const global=current==null;
    const up=btn(ui('← Ekranları göster','← Browse screens'),()=>{
      if(local||!visible.length){query=search.value='';scope=selectedPage=null;allValues=false;draw();return}
      body.classList.remove('jChosen');body.scrollTop=0;left.querySelector('[aria-pressed=true]')?.focus();
    },'jUp');
    right.append(up,el('h3',global?ui('Tüm dosyalar','All files'):local?name(scope):pageName(current)));
    if(!global)right.append(sourceInfo(ui('Kaynak dosya','Source file'),m.path(current)));
    const source=global?points.keys():local?[...byOwner.keys()].filter(o=>o===scope||nodes[o].parent===scope||nodes[o].file===scope)
      .flatMap(o=>byOwner.get(o)):pageIds(current);
    const context=!global&&!local?pageTerms(navigation.page(current)):'';
    let ids=Array.from(source).filter(i=>allowed(points[i][0])&&valueMatches(i,context));
    const named=ids.filter(i=>textInput(i)&&!/^_?controller[.]text$/i.test(points[i][1]));
    const inputs=global?[]:named.length?named:ids.filter(textInput);
    function valueButton(i,detail,action){
      let direction=graph.direction(i);
      const needsTests=direction===null&&!tests;
      if(needsTests){
        unfiltered??=valueGraph(snapshot);
        direction=unfiltered.direction(i);
      }
      const b=btn('',()=>{
        if(needsTests)tests=true;
        chosen=current;prefix=[root(i)];back=direction;mode(true);focusPanel();
      },'jValue');
      if(direction===null){
        b.disabled=true;
        action=ui('Bağlantı yok','No links');
      }else if(needsTests)action=ui('Testleri dahil et','Include tests');
      else if(direction)action=ui('Kaynağı izle','Trace source');
      const desc=el('span');
      desc.append(el('b',titleFor(i)));
      if(detail)desc.append(el('small',detail.slice(3)));
      if(textInput(i))b.append(icon('field'));
      b.append(desc,el('span',action+(b.disabled?'':' →')));
      return b;
    }
    const group=(heading,items)=>{
      right.append(el('h4',heading+' · '+items.length));
      list(items,i=>{
        const detail=items.some(j=>j!==i&&titleFor(i)===titleFor(j))?' · '+name(points[i][0])+' · '+points[i][3]:'';
        right.append(valueButton(i,detail,ui('İzle','Trace')));
      },right);
    };
    if(!ids.length){
      right.append(el('p',ui('Eşleşen değer yok. Daha kısa bir ad dene veya aramayı temizle.','No matching values. Try a shorter name or clear your search.')),
        btn(ui('Aramayı temizle','Clear search'),()=>{query=search.value='';draw();search.focus()}));
    }
    if(!global&&inputs.length){
      const inputGroups=Map.groupBy(inputs.sort((a,b)=>compare(file(a),file(b))||points[a][3]-points[b][3]),file);
      for(const [path,items] of inputGroups)group(ui('Metin alanları','Text fields')+(inputGroups.size>1?' · '+path.split('/').pop():''),items);
      ids=ids.filter(i=>!inputs.includes(i));
    }
    if(ids.length){
      const groups=[...Map.groupBy(ids,file)];
      groups.sort(([a,aa],[b,bb])=>aa.reduce((v,i)=>Math.min(v,rankValue(i)),6)-bb.reduce((v,i)=>Math.min(v,rankValue(i)),6)||compare(a,b));
      const files=el('div');
      right.append(files);
      const render=()=>list(groups,([path,items])=>{
        const d=el('details','', 'jFile');
        d.open=groups.length===1||(!inputs.length&&path===groups[0][0]);
        const h=el('summary',path.split('/').pop()+' · '+items.length);
        h.append(el('small',path));d.append(h);
        const fill=()=>{
          if(!d.open||d.children.length>1)return;
          list(items.sort(byValue),i=>{
            d.append(valueButton(i,' · '+name(points[i][0])+' · '+points[i][3],kinds[points[i][2]]));
          },d);
        };
        d.ontoggle=fill;fill();files.append(d);
      },files);
      if(!global&&inputs.length&&!showAll){
        const more=btn(ui('Diğer değerleri göster','Show other values')+' ('+ids.length+')',()=>{showAll=true;more.remove();render()},'jMore');
        files.append(more);
      }else render();
    }
    layout.append(left,right);body.append(layout);
    if(!visible.length||local||allValues||selectedPage!=null&&scope===selectedPage)body.classList.add('jChosen');
  }
  function focusPanel(){
    body.classList.add('jChosen');
    body.scrollTop=0;
    const target=body.querySelector('.jDetail h3')||body.querySelector('h3');
    target.tabIndex=-1;target.focus({preventScroll:true});
  }
  function destination(group){
    const {last,type}=group,[o,label,kind]=points[last];
    const endpoint=targets.get(o+'/'+points[last][4]);
    if(type==='partial')return ui('İz burada kesiliyor','Trace interrupted');
    if(type==='source')return titleFor(last);
    if(kind==='api')return endpoint||ui('Diğer istek','Other request');
    if(kind==='json')return label;
    if(kind==='sink')return label==='Text'?ui('Ekranda metin','On-screen text'):label;
    return titleFor(last);
  }
  const transforms=new Map([
        ['trim',ui('Kenarlardaki boşluklar temizlenir','Leading and trailing spaces are trimmed')],
        ['replaceAll',ui('Eşleşen karakterler değiştirilir','Matching text is replaced')],
        ['toLowerCase',ui('Küçük harfe çevrilir','Converted to lowercase')],
        ['toUpperCase',ui('Büyük harfe çevrilir','Converted to uppercase')],
        ['round',ui('Sayı yuvarlanır','Number is rounded')]
      ]);
  function story(group,item){
    const path=item.path,first=path[0].id,last=group.last;
    const [o,label,kind]=points[last],endpoint=targets.get(o+'/'+points[last][4]);
    const end=destination(group);
    const part=({body:ui('isteğin gövdesi','request body'),data:ui('istek verisi','request data'),
      endpoint:ui('istek adresi','request URL'),queryParameters:ui('sorgu parametreleri','query parameters')})[label]||label;
    let result=ui('Kodda ulaşılabilen son nokta','Last point found in code');
    if(item.stop)result=item.stop==='cycle'?ui('Yol önceki bir adıma dönüyor','The path returns to an earlier step'):ui('Adım sınırına ulaşıldı','Step limit reached');
    else if(back)result=ui('Buraya kadar geri izlenebiliyor','Furthest source found');
    else if(kind==='api')result=ui('Sunucuya giden istekte kullanılabilir','May be used in a server request');
    else if(kind==='json')result=ui('Veri paketindeki alan adı','Field name in the data');
    else if(kind==='sink')result=label==='Text'?ui('Metin olarak gösterilebilir','May appear as text'):ui('Bir yazma işleminde kullanılabilir','May be used in a write');
    const stages=[[ui('Seçtiğin değer','Selected value'),titleFor(first),name(points[first][0])]];
    const seen=new Set();
    for(const step of path.slice(1,-1)){
      const [owner,x,k]=points[step.id];
      const action=transforms.get(x);
      let key,caption,detail=x;
      if(step.edge?.[2]==='element'){
        key='element';caption=back?ui('Öğenin geldiği koleksiyon','Collection containing the item'):ui('Listeden bir öğe alınabilir','An item may be read from the list');
      }else if(k==='call'&&action){key=x;caption=action}
      else if(k==='parameter'&&!/^(this|context|value|input|data|request|state|json|key)$/.test(x)&&x!==titleFor(first)){
        key='param'+x;caption=ui('Bu adla aktarılır','Passed under this name');detail=name(owner);
      }else if(k==='operation'&&x!=='String'){key='op'+x;caption=ui('İşleme girer','Used in an operation');detail=name(owner)}
      else if(k==='object'){key='object';caption=ui('Bir nesnede taşınır','Carried in an object');detail=name(owner)}
      else if(k==='json'){key='json';caption=ui('Veri alanı','Data field');detail=name(owner)}
      else if(k==='state'){key='state';caption=ui('Ekran durumuyla eşleşebilir','May be linked to screen state');detail=name(owner)}
      if(!key||seen.has(key))continue;
      seen.add(key);
      stages.push([caption,x,detail===x?name(owner):detail]);
    }
    const out=back||item.stop?display(last):kind==='api'?(endpoint||name(o)):end;
    stages.push([result,out,kind==='api'?part+' · '+name(o):name(o)]);
    return stages;
  }
  function report(){
    const id=prefix[0].id;
    back=graph.direction(id,back)??back;
    if(journey?.id!==id||journey.back!==back||journey.tests!==tests){
      const {ends,truncated}=graph.paths([root(id)],back);
      journey={id,back,tests,truncated,groups:journeyGroups(ends,points,back)};
      active=variant=0;
    }
    const {groups,truncated}=journey;
    const intro=el('div',null,'jIntro');
    intro.append(btn(ui('← Değerler','← Values'),()=>{
      prefix=[];scope=chosen;selectedPage=navigation.page(chosen)?.page??null;mode(true);focusPanel();
    },'jBack'));
    const dirs=el('div',null,'jTabs');
    const oneWay=graph.direction(id,!back)===back;
    for(const flag of [false,true]){
      const b=btn(flag?ui('Nereden geliyor?','Where from?'):ui('Nereye gidiyor?','Where to?'),()=>{
        back=flag;draw();body.scrollTop=0;
      });
      b.setAttribute('aria-pressed',back===flag);
      b.disabled=oneWay&&flag!==back;
      dirs.append(b);
    }
    intro.append(dirs,el('h3',(chosen!=null&&navigation.page(chosen)?pageName(navigation.page(chosen).page)+'  /  ':'')+titleFor(id)));
    intro.append(sourceInfo(ui('Kaynak konumu','Source location'),display(id)+' · '+place(id)));
    if(oneWay)intro.append(el('small',back?
      ui('Sonraki kullanım bulunamadı. Değerin geldiği yerleri görüyorsun.','No later use found. Showing where the value came from.'):
      ui('Önceki kaynak bulunamadı. Değerin kullanıldığı yerleri görüyorsun.','No earlier source found. Showing where the value is used.')));
    body.append(intro);
    if(!groups.length){
      body.append(el('p',ui('Bu yönde bir bağlantı bulunamadı. Diğer yönü veya başka bir değeri dene.','No link found in this direction. Try the other direction or another value.')));
      return;
    }
    const layout=el('div',null,'jLayout'),left=el('div',null,'jList'),right=el('div',null,'jDetail');
    const titles={api:ui('Sunucu istekleri','Server requests'),json:ui('Veri alanları · JSON','Data fields · JSON'),sink:ui('Yazma ve gösterim','Writes and display'),other:ui('Diğer kullanımlar','Other uses'),source:ui('Olası kaynaklar','Possible sources'),partial:ui('Yarım kalan yollar','Incomplete paths')};
    left.append(el('h4',back?ui('Kaynak seç','Choose a source'):ui('Hedef seç','Choose a destination')));
    let prev;
    for(const [i,g] of groups.entries()){
      if(prev!==g.type)left.append(el('h5',titles[g.type]));prev=g.type;
      const b=btn('',()=>{active=i;variant=0;const pos=left.scrollTop;draw();body.querySelector('.jList').scrollTop=pos;focusPanel()},'jPick');
      const [owner,,k,line]=points[g.last];
      const count=quantity(g.paths.length,'yol',g.paths.length===1?'path':'paths');
      const model=nodes[owner].name.replace(/^[_$]+|(?:To|From)Json$/gi,'');
      const modelName=/^(to|from)json$/i.test(nodes[owner].name)?nodes[nodes[owner].parent]?.name:model;
      const label=destination(g);
      const duplicate=groups.some(other=>other!==g&&destination(other)===label);
      b.append(icon(k),el('b',label),el('small',duplicate||!['json','api'].includes(k)||!targets.get(owner+'/'+points[g.last][4])&&k==='api'?
        name(owner)+' · '+line+' · '+count:k==='json'&&modelName?modelName+' · '+count:count));
      if(groups.some(other=>other!==g&&destination(other)===destination(g)&&file(other.last)!==file(g.last)))b.append(el('small',file(g.last)));
      b.setAttribute('aria-pressed',active===i);left.append(b);
    }
    const group=groups[active],item=group.paths[variant];
    const seq=steps(item.path);
    const up=btn(ui('← Tüm sonuçlar','← All results'),()=>{body.classList.remove('jChosen');body.scrollTop=0},'jUp');
    const [owner,field,kind,,at]=points[group.last];
    const endpoint=targets.get(owner+'/'+at);
    const source=titleFor(id);
    let sentence=ui('İzlenen son değer','Last traced value');
    if(item.stop)sentence=ui('Bu yolda daha fazla adım bulunamadı.','This path could not be traced further.');
    else if(back)sentence=ui('“'+source+'” için olası bir kaynak bulundu.','A possible source for “'+source+'” was found.');
    else if(kind==='api'){
      const part=({body:ui('isteğin gövdesinde','in the request body'),endpoint:ui('istek adresinde','in the request URL'),
        queryParameters:ui('sorgu parametrelerinde','in the query parameters')})[field]||ui('istekte','in the request');
      sentence=field==='body'?ui(source+' bilgisi sunucuya gönderilebilir.',source+' may be sent to the server.'):
        ui(source+' bilgisi '+part+' yer alabilir.',source+' may appear '+part+'.');
    }else if(kind==='json')sentence=ui(source+' bilgisi “'+field+'” adıyla eşleşiyor.',source+' maps to the field “'+field+'”.');
    else if(kind==='sink')sentence=field==='Text'?ui('Bu değer ekranda gösterilebilir.','This value may appear on screen.'):ui('Bu değer bir yazma işlemine ulaşabilir.','This value may reach a write operation.');
    else if(kind==='object'&&item.path.some(s=>s.edge?.[2]==='element'))
      sentence=ui('Listeden seçilen bir öğe burada kullanılabilir.','An item from the list may be used here.');
    else if(kind==='callback')sentence=ui('Değer bir işleve aktarılıyor. Sonraki adım çözülemedi.','The value is passed to a function. The next step is unresolved.');
    const summary=el('div',null,'jAnswer');
    summary.append(icon(group.type),el('h3',sentence),el('small',kind==='api'&&endpoint?endpoint:display(group.last)+' · '+name(owner)));
    if(item.path.some(s=>inTest(points[s.id][0])||(s.edge&&inTest(s.edge[3]))))
      summary.prepend(el('b',ui('Test kodu','Test code')));
    right.append(up,summary);
    if(group.paths.length>1){
      const options=el('div',null,'jVariants');
      const labels=group.paths.map(({path},i)=>{
        const site=path.find(s=>s.edge?.[2]==='callback')?.edge[3];
        const view=site==null?'':name(site);
        return /mobile/i.test(view)?ui('Mobil','Mobile'):/tablet/i.test(view)?'Tablet':ui('Yol ','Path ')+(i+1);
      });
      for(const [i,text] of labels.entries()){
        const b=btn(labels.indexOf(text)===labels.lastIndexOf(text)?text:text+' '+(i+1),()=>{variant=i;draw();focusPanel()});
        b.setAttribute('aria-pressed',variant===i);options.append(b);
      }
      right.append(options);
    }
    const rail=el('ol',null,'jRail');
    for(const [label,value,detail] of story(group,item)){
      const li=el('li');li.append(el('span',label),el('b',value),el('small',detail));rail.append(li);
    }
    right.append(rail);
    const actions=el('div',null,'jActions');
    actions.append(btn(ui('▶ Yolu oynat','▶ Play path'),()=>{
      const pos=body.scrollTop,offset=right.scrollTop;dialog.close();
      player.replay(seq,()=>{dialog.showModal();actions.firstChild.focus({preventScroll:true});body.scrollTop=pos;right.scrollTop=offset});
    },'jPlay'),btn(ui('Kod adımları','Code steps')+' ('+seq.length+')',()=>{
      prefix=[root(id)];preferred=item.path;guide=false;search.value='';filter='';draw();
      const hit=body.querySelector('[data-route="'+item.path.map(x=>x.id).join('-')+'"]');
      if(hit){hit.open=true;hit.querySelector('summary').focus();hit.scrollIntoView({block:'start'})}
    }));
    right.append(actions);
    layout.append(left,right);body.append(layout);
    if(truncated)$('#valueNote').textContent=ui('Tarama sınırına ulaşıldı. Bazı yollar eksik olabilir. ','Search limit reached. Some paths may be missing. ')+baseNote;
  }

  function draw(){
    $('#valueNote').textContent=baseNote;
    search.hidden=guide&&!!prefix.length;
    guided.setAttribute('aria-pressed',guide);advanced.setAttribute('aria-pressed',!guide);
    body.classList.toggle('jGuide',guide);
    body.classList.toggle('jChosen',!!prefix.length);
    if(guide){
      body.replaceChildren();
      if(tests){
        const bar=el('div',null,'vBar');
        bar.append(btn(ui('Testler dahil · Hariç tut','Tests included · Exclude'),()=>{
          tests=false;
          if(prefix.length&&graph.direction(prefix[0].id)===null)prefix=[];
          if(scope!=null&&inTest(scope))scope=selectedPage=null;
          mode(true);
        }));
        body.append(bar);
      }
      search.placeholder=ui('Ekran veya değer ara','Search screens or values');
      search.setAttribute('aria-label',search.placeholder);
      byOwner??=Map.groupBy(points.keys(),i=>points[i][0]);
      if(prefix.length)report();else browse();
      return;
    }
    search.placeholder=hint();search.setAttribute('aria-label',hint());
    body.replaceChildren();
    const q=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if(prefix.length)explore(q);else choose(q);
  }
  search.oninput=()=>{if(guide)query=search.value;filter='';draw();body.scrollTop=0};
  launch.onclick=()=>{
    graph??=valueGraph(snapshot,allowed);
    labels??=points.map(([o,label,k],i)=>(display(i)+' '+place(i)+' '+kinds[k]+' '+k).toLowerCase());
    if(selection!==selected){prefix=[];selection=selected;back=false}
    if(!prefix.length){
      scope=Number.isInteger(selected)?selected:null;
      if(scope!=null&&inTest(scope))tests=true;
      selectedPage=navigation.page(scope)?.page??null;
      allValues=false;query='';chosen=scope;
    }
    mode(guide);dialog.showModal();if(!search.hidden&&!matchMedia('(pointer: coarse)').matches)search.focus();
  };
}
