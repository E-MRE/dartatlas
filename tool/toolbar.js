// Keep the action itself visible when a menu would contain just one choice.
function splitActions(items,limit){
  return items.length<=limit+1?[items,[]]:[items.slice(0,limit),items.slice(limit)];
}

function mapToolbar(){
  const bar=$('#mode'),more=$('#moreActions'),menu=$('#actionMenu');
  const help={
    target:ui('Ulaşabileceğin yolları karşılaştır.','Compare reachable paths.'),
    saved:ui('Kaydettiğin yolları yeniden aç.','Reopen a saved path.'),
    valuesButton:ui('Bir değerin kaynağını veya kullanımını izle.','Trace the source or uses of a value.'),
    explore:ui('Dalları adım adım kendin seç.','Choose each branch yourself.'),
    launch:ui('Servis yolunu haritada izle.','Replay a service path on the map.'),
  };
  const label=b=>b.textContent.replace(/^[★▶]\s*/,'').trim();
  const icons={
    saved:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
    filterToggle:'M3 7h4m5 0h9M3 17h9m5 0h4 M7 7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M12 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
    moreActions:'M4 12h1m6.5 0h1m6.5 0h1',
    reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  };
  function icon(b,text){
    if(!b.querySelector('svg')){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',icons[b.id]);svg.append(path);
      b.replaceChildren(svg);
    }
    b.classList.add('toolIcon');b.setAttribute('aria-label',text);b.dataset.tip=text;
  }
  icon($('#reset'),$('#reset').textContent);
  icon(more,ui('Diğer işlemler','More actions'));
  icon($('#saved'),label($('#saved')));
  const tip=el('div');tip.id='toolHint';tip.hidden=true;document.body.append(tip);
  function show(e){
    const b=e.target.closest('button[data-tip]');
    if(!b||e.pointerType==='touch')return;
    tip.textContent=b.dataset.tip;tip.hidden=false;
    const r=b.getBoundingClientRect();
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left+(r.width-tip.offsetWidth)/2))+'px';
    tip.style.top=(r.bottom+8+tip.offsetHeight<innerHeight?r.bottom+6:r.top-tip.offsetHeight-6)+'px';
  }
  function hide(){tip.hidden=true}
  for(const event of ['pointerover','focusin'])document.addEventListener(event,show);
  for(const event of ['pointerout','focusout','pointerdown','click','scroll','keydown'])document.addEventListener(event,hide,true);
  let overflow=[],menuItems=[];
  function layout(){
    hide();
    const filter=$('#filterToggle');
    const title=filter.textContent.trim()||filter.getAttribute('aria-label')||ui('Filtreler','Filters');
    icon(filter,title);
    filter.classList.toggle('filtered',title.includes('•')||title.includes(' · '));
    const available=[...bar.querySelectorAll('button')].filter(b=>b!==more&&!b.hidden&&!b.closest('[hidden]')&&
      !(b===filter&&!$('#walk').hidden));
    const width=bar.clientWidth;
    if(!width)return;
    const priority=b=>{
      if(b.id==='explore'||b.classList.contains('contentButton'))return 0;
      if(b.id==='launch'||b.classList.contains('primary')||b.id==='dependencies')return 1;
      if(b.id==='target'&&!$('#walk').hidden)return 1;
      if(b.id==='valuesButton'&&width>=560)return 2;
      if(b.id==='filterToggle')return 3;
      if(b.id==='saved')return 4;
      if(b.classList.contains('pinLabel'))return 5;
      if(b.id==='valuesButton')return 6;
      return 7;
    };
    const sorted=available.sort((a,b)=>priority(a)-priority(b));
    const limit=width<360?2:width<560?3:width<740?4:5;
    const [direct,rest]=splitActions(sorted,limit);
    overflow=rest;
    for(const b of available){
      b.toggleAttribute('data-stowed',rest.includes(b));
      b.classList.toggle('mainAction',direct[0]===b&&!b.classList.contains('toolIcon'));
      b.style.order=priority(b);
      if(!b.classList.contains('toolIcon'))b.dataset.tip=help[b.id]||b.title||label(b);
    }
    more.hidden=!rest.length;
    if(menu.open&&menuItems.some((b,i)=>b!==rest[i]))menu.close();
  }
  more.onclick=()=>{
    const heading=el('h3',more.dataset.tip);
    const close=btn('✕',()=>menu.close());close.setAttribute('aria-label',ui('Kapat','Close'));heading.append(close);
    menu.replaceChildren(heading);
    for(const action of overflow){
      const item=btn(action.getAttribute('aria-label')||label(action),()=>{menu.close();action.click()},'menuItem');
      item.disabled=action.disabled;
      if(help[action.id])item.append(el('small',help[action.id]));
      menu.append(item);
    }
    menuItems=overflow;menu.showModal();
  };
  menu.addEventListener('click',e=>{if(e.target===menu)menu.close()});
  new ResizeObserver(layout).observe(bar);
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.target!==more&&(r.target!==$('#filterToggle')||!r.target.querySelector('svg'))))layout();
  });
  observer.observe(bar,{attributes:true,attributeFilter:['hidden'],subtree:true,childList:true});
  observer.observe($('#walk'),{attributes:true,attributeFilter:['hidden']});
  layout();
  return layout;
}
