// A guided reading of static evidence. Playback never changes the graph selection.
function createPlayer(){
  const overlay=$('#player'),track=$('#track'),origin=$('#origin');
  const launch=$('#launch'),panel=$('#panel'),play=$('#play'),prev=$('#prev'),next=$('#next');
  let options=[],steps=[],index=0,timer=null,returnFocus,previous,active=false;
  const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const questions={
    Ekran:ui('İşlem nereden başlıyor?','Where does it start?'),Çağıran:ui('Çağrı nereden geliyor?','Where is the call made?'),
    'Durum yönetimi':ui('İşlemi hangi metot üstleniyor?','Which method handles the action?'),
    Repository:ui('Hangi repository kullanılıyor?','Which repository is used?'),Servis:ui('İstek hangi servise gidiyor?','Which service receives the request?'),
    'Servis kaydı':ui('Servisin karşılığı nasıl bulunuyor?','How is the service resolved?'),
    'Ağ katmanı':ui('İstek nasıl gönderiliyor?','How is the request sent?'), 'API hedefi':ui('İsteğin hedefi ne?','Where is the request sent?')
  };
  function title(text){
    const b=el('b');
    text.split(/(?<=\.)/).forEach((piece,i)=>{if(i)b.append(el('wbr'));b.append(piece)});
    return b;
  }
  function focusStep(animate){
    const card=track.children[index];
    if(!card)return;
    track.scrollTo({left:card.offsetLeft+(card.offsetWidth-track.clientWidth)/2,
      behavior:animate&&!reduced()?'smooth':'instant'});
  }
  panel.onclick=()=>{
    side.hidden=!side.hidden;
    $('main').classList.toggle('wide',side.hidden);
    panel.setAttribute('aria-expanded',!side.hidden);
    panel.title=side.hidden?ui('Ayrıntı panelini aç','Open details panel'):ui('Ayrıntı panelini daralt','Collapse details panel');
    panel.setAttribute('aria-label',panel.title);
    if(active)focusStep(false);
  };
  function stop(){
    clearTimeout(timer);timer=null;
    play.textContent=index===steps.length-1?ui('↻ Tekrar oynat','↻ Replay'):ui('▶ Oynat','▶ Play');
  }
  function close(restore=true){
    if(!active)return;
    active=false;stop();
    overlay.hidden=true;
    $('#mode').hidden=viewport.hidden=$('footer').hidden=false;
    if(restore){
      side.replaceChildren(...previous.contents);
      side.scrollTop=previous.side;
      viewport.scrollTo(previous.left,previous.top);
      returnFocus?.focus({preventScroll:true});
    }
    previous=null;
  }
  function move(to,auto=false){
    index=Math.max(0,Math.min(steps.length-1,to));
    stop();
    const current=steps[index];
    prev.disabled=index===0;
    next.disabled=index===steps.length-1;
    $('#count').textContent=(index+1)+' / '+steps.length;
    [...track.children].forEach((b,i)=>{
      b.setAttribute('aria-current',i===index?'step':'false');
      b.classList.toggle('passed',i<index);
    });
    const info=$('#explanation');
    const source=btn(loc(current.owner,current.line)+' ↗',()=>select(current.owner),'code source');
    source.title=ui('Kaynak tanımını haritada aç','Show source declaration on map');
    info.replaceChildren(el('span',current.inferred?ui('Olası bağlantı','Inferred link'):ui('Kaynakta görüldü','Found in source'),'tag'),
      el('h2',current.heading||questions[current.role]),el('p',current.reason),source);
    for(const [i,b] of [...$('#playlist').children].entries()){
      b.setAttribute('aria-current',i===index?'step':'false');
      if(i===index&&!side.hidden){
        const y=b.getBoundingClientRect(),bounds=side.getBoundingClientRect();
        if(y.bottom>bounds.bottom||y.top<bounds.top)side.scrollTop+=y.top-bounds.top-24;
      }
    }
    focusStep(true);
    if(auto&&!next.disabled){
      play.textContent=ui('Ⅱ Duraklat','Ⅱ Pause');
      timer=setTimeout(()=>move(index+1,true),3400);
    }
  }
  function choose(auto){
    const option=options[Number(origin.value)];
    if(option.sequence){
      steps=option.sequence;
      showSteps(auto);
      return;
    }
    const {f,o}=option;
    const entry=f.entry;
    steps=[
      {role:o.page!=null?'Ekran':'Çağıran',title:name(o.page??o.caller),owner:o.caller,line:o.line,
        reason:(o.route?o.route+' · ':'')+name(o.caller)+ui(' üzerinden çağrı yapılıyor.',' makes this call.'),inferred:o.page!=null},
      {role:'Durum yönetimi',title:name(entry),owner:entry,line:nodes[entry].line,
        reason:f.constructed?ui('Ekran bu metodu çağırıyor. Sonraki adımda veri kaynağına geçiliyor.','The screen calls this method. The next step shows the data source.'):ui('Cubit çağrısı bulundu. Hangi kurucuyla oluşturulduğu doğrulanamadı.','Cubit call found. The constructor could not be verified.')},
      ...f.tour.steps.map(s=>({...s,title:s.role==='API hedefi'?f.tour.api:name(s.id)}))
    ];
    showSteps(auto);
  }
  function showSteps(auto){
    const playlist=el('div');playlist.id='playlist';
    side.replaceChildren(el('span',ui('Statik analiz','Static analysis'),'tag'),el('h1',ui('Akış adımları','Flow steps')),
      el('p',ui('Kesikli çizgiler olası bağlantıları gösterir. Çalışma sırası uygulamada değişebilir.','Dashed lines indicate possible links. Runtime order may differ.')),playlist);
    track.replaceChildren();
    steps.forEach((s,i)=>{
      const card=btn('',()=>move(i),'station'+(s.inferred?' guess':''));
      card.append(el('span',(i+1)+' · '+roleLabel(s.role)),title(s.title));
      track.append(card);
      const row=btn('',()=>move(i));
      row.append(el('span',(i+1)+' · '+roleLabel(s.role)),title(s.title));
      playlist.append(row);
    });
    side.scrollTop=0;
    move(0,auto);
  }
  function open(choices){
    if(!choices.length)return;
    returnFocus=document.activeElement;
    previous={contents:[...side.childNodes],side:side.scrollTop,left:viewport.scrollLeft,top:viewport.scrollTop};
    active=true;
    options=choices;
    origin.replaceChildren();
    origin.hidden=!!choices[0].sequence;
    choices.forEach(({f,o},i)=>{
      if(!f)return;
      const label=(o.route?o.route+' · ':'')+name(o.caller)+' · '+o.line+' → '+name(f.entry);
      const option=el('option',label);option.value=String(i);option.title=loc(o.caller,o.line);
      origin.append(option);
    });
    origin.value='0';
    $('#mode').hidden=viewport.hidden=$('footer').hidden=true;
    overlay.hidden=false;
    // A list covering several entries is a chooser, not an implicit choice of operation.
    choose(!reduced()&&(origin.hidden||new Set(choices.map(x=>x.f.entry)).size===1));
    play.focus({preventScroll:true});
  }
  function candidates(id,source=flows){
    return source.flatMap(f=>(f.tour?.origins||[])
      .filter(o=>id===null||id===f.entry||id===nodes[f.entry].parent||id===o.page||
        id===o.caller||id===nodes[o.caller].parent||f.tour.steps.some(s=>s.id===id))
      .map(o=>({f,o})));
  }
  function update(){
    close(false);
    const choices=view===2?candidates(selected):[];
    launch.hidden=!choices.length;
    launch.textContent=new Set(choices.map(x=>x.f.entry)).size>1?ui('Akış seç','Choose flow'):ui('▶ Akışı oynat','▶ Play flow');
    launch.onclick=()=>open(choices);
  }
  function link(f){
    const choices=candidates(null,[f]);
    if(!choices.length)return;
    const b=btn(ui('▶ Oynat','▶ Play'),()=>open(choices),'inlinePlay');
    b.setAttribute('aria-label',name(f.entry)+ui(' akışını oynat',' · play flow'));
    side.append(b);
  }
  origin.onchange=()=>choose(false);
  prev.onclick=()=>move(index-1);
  next.onclick=()=>move(index+1);
  play.onclick=()=>timer!=null?stop():move(index===steps.length-1?0:index,true);
  $('#exit').onclick=()=>close();
  document.addEventListener('visibilitychange',()=>{if(active&&document.hidden)stop()});
  document.addEventListener('keydown',e=>{
    if(!active||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.target===input||e.target===origin)return;
    const actions={ArrowLeft:prev,ArrowRight:next,Escape:$('#exit')};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key].click()}
  });
  window.addEventListener?.('resize',()=>{if(active)focusStep(false)});
  return {update,link,replay:sequence=>open([{sequence}])};
}
