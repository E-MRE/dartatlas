'use strict';
const $ = selector=>document.querySelector(selector);
const {nodes,edges,flows,screens,estimated,fallback} = JSON.parse($('#data').textContent);
const tabs = [...document.querySelectorAll('nav button')];
const kinds = {file:'Dosya',class:'Sınıf',method:'Metot',field:'Alan',getter:'Okuyucu',setter:'Yazıcı',
  constructor:'Kurucu',function:'Fonksiyon',enum:'Numaralandırma',variable:'Değişken',extension:'Uzantı',mixin:'Mixin'};
const relations = {calls:'Çağırıyor',creates:'Oluşturuyor',reads:'Okuyor',writes:'Yazıyor',
  imports:'İçe aktarıyor',extends:'Kalıtım alıyor',implements:'Uyguluyor',with:'Kullanıyor'};
const children = Map.groupBy(nodes.keys(),i=>nodes[i].parent);
const incoming = Map.groupBy(edges,e=>e[1]);
const outgoing = Map.groupBy(edges,e=>e[0]);
const files = nodes.map((n,i)=>i).filter(i=>nodes[i].kind==='file');
const modules = Map.groupBy(files,i=>nodes[i].path.split('/').slice(0,-1).slice(0,2).join('/'));
const locationOf = (i,line=nodes[i].line)=>nodes[nodes[i].file].path+' · '+line;
function label(i) {
  const n=nodes[i], p=nodes[n.parent];
  return (p && p.kind!=='file' ? p.name+'.' : '')+n.name+(['method','function'].includes(n.kind)?'()':'');
}
const searchText = nodes.map((n,i)=>(label(i)+' '+locationOf(i)).toLowerCase());
// Route and API searches also lead to selectable declarations.
for (const f of flows) searchText[f.entry]+=' '+f.summary.toLowerCase();
for (const s of screens) searchText[s.page]+=' '+s.title.toLowerCase();
let view=0, selected=null, query='', selectedQuery=null;
function el(tag,text) {
  const element=document.createElement(tag);
  if (text!=null) element.textContent=text;
  return element;
}
function button(text,action) {
  const b=el('button',text);
  b.onclick=action;
  return b;
}
function select(id) {
  selected=id;
  selectedQuery=id==null ? null : query;
  render();
  window.scrollTo(0,0);
}
function pick(i) {
  const b=button(label(i),()=>select(i));
  b.title=locationOf(i);
  return b;
}
function symbol(i,caption,line) {
  const b=button('',()=>select(i));
  b.append(el('em',caption||kinds[nodes[i].kind]),el('b',label(i)),el('small',locationOf(i,line)));
  return b;
}
function list(title,note,items,build,empty='Bu görünümde eşleşme bulunamadı.') {
  $('h1').textContent=title;
  $('#note').textContent=items.length ? items.length+' sonuç · '+note : empty;
  let offset=0;
  function more() {
    for (const item of items.slice(offset,offset+48)) $('main').append(build(item));
    offset+=48;
    $('#more').hidden=offset>=items.length;
  }
  $('#more').onclick=more;
  more();
}
function showMap(file,title) {
  const frame=el('iframe');
  frame.title=title;
  frame.src=file;
  $('section').replaceChildren(button('← Listeye dön',render),frame);
  $('main').replaceChildren();
  $('#more').hidden=true;
  $('h1').textContent=title;
  $('#note').textContent='';
  window.scrollTo(0,0);
}
function architecture(matches,filter) {
  if (selected!=null && !filter) {
    const members=children.get(selected)||[];
    if (members.length) return list(label(selected),'Tanımlar ve üyeler',members,i=>symbol(i));
    return list(label(selected),'Doğrudan bağlantılar',outgoing.get(selected)||[],
      ([,to,kind,line])=>symbol(to,relations[kind]+' · satır '+line), 'Doğrudan bağlantı bulunamadı.');
  }
  if (query) return list('Arama sonuçları','Dosyalar ve tanımlar',matches,i=>symbol(i));
  list('Proje yapısı',files.length+' dosya · '+(nodes.length-files.length)+' tanım',[...modules],([folder,ids])=>{
    const b=button('',()=>search(folder+'/'));
    b.append(el('em',ids.length+' dosya'),el('b',folder));
    return b;
  });
  if (fallback) $('section').append(button('Dosya haritasını aç',()=>showMap(fallback,'Dosya haritası')));
}
function impact(filter) {
  if (selected==null) {
    $('h1').textContent='Etki analizi';
    $('#note').textContent='Olası etkileri görmek için aramadan veya Mimari sekmesinden bir tanım seç.';
    return;
  }
  const queue=[selected];
  for (const id of queue) queue.push(...(children.get(id)||[]));
  const depth=new Map(queue.map(i=>[i,0])), hits=[];
  for (const id of queue) {
    for (const [from,,kind,line] of incoming.get(id)||[]) {
      if (depth.has(from)) continue;
      depth.set(from,depth.get(id)+1);
      queue.push(from);
      if (searchText[from].includes(filter)) hits.push({from,kind,line,id});
    }
  }
  list('Olası etkiler','Seçim ve üyelerine gelen bağlantılar · Her tanım için en kısa yol',hits,
    ({from,kind,line,id})=>symbol(from,depth.get(from)+'. adım · '+relations[kind]+' → '+label(id),line),
    'Bu kapsamda olası etki bulunamadı.');
}
function render() {
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===view));
  for (const target of ['#selection','#matches','main','section']) $(target).replaceChildren();
  $('#more').hidden=true;
  if (selected!=null) $('#selection').append(el('b',label(selected)),locationOf(selected),
    button('Seçimi kaldır',()=>select(null)));
  const matches=[];
  if (query) {
    const exact=[];
    searchText.forEach((text,i)=>{
      if (text.includes(query)) (nodes[i].name.toLowerCase()===query ? exact : matches).push(i);
    });
    matches.unshift(...exact);
    if (view!==0 && query!==selectedQuery) for (const i of matches.filter(i=>i!==selected).slice(0,8)) $('#matches').append(pick(i));
  }
  // A query which found the selection must not hide its related declarations.
  const filter=query===selectedQuery ? '' : query;
  const related=(item,text)=>(selected==null || item.refs.includes(selected)) &&
    (!filter || text.toLowerCase().includes(filter) || item.refs.some(i=>searchText[i]?.includes(filter)));
  if (view===0) return architecture(matches,filter);
  if (view===1) return list('Ekranlar',estimated?'Adı Page veya Screen ile biten sınıflar':'Rotalar ve kodda oluşturulan olası hedefler',
    screens.filter(s=>related(s,s.title)),s=>{
      const a=el('article');
      a.append(el('b',s.title),pick(s.page));
      for (const id of s.entries) a.append(pick(id));
      if (s.links.length) a.append(el('p','→ '+s.links.join(', ')));
      return a;
    },'Bu kapsamda bağlantılı ekran bulunamadı.');
  if (view===2) return list('Akışlar','Statik analiz · Çalışma anında farklı olabilir',
    flows.filter(f=>related(f,f.title+' '+f.search+' '+f.summary)),f=>{
      const a=el('article');
      a.append(el('b',f.title),el('p',f.summary.replace(' Statik analiz, çalışma anında farklı olabilir.','')),
        button('Haritayı aç',()=>showMap(f.filename,f.title)),button('Metodu seç',()=>select(f.entry)));
      return a;
    },'Bu kapsamda desteklenen bir ekran–API akışı bulunamadı.');
  impact(filter);
}
function search(value) {
  $('input').value=value;
  query=value.trim().toLowerCase();
  if (query!==selectedQuery) selectedQuery=null;
  render();
}
$('input').oninput=e=>search(e.target.value);
tabs.forEach((b,i)=>b.onclick=()=>{view=i;render()});
render();
