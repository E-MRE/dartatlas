(()=>{
const sc=window.Floorplan,h=sc.h,db=__DART_DATA__;
const style=document.createElement('style');
style.textContent='.dart-list details{border-top:1px solid var(--line,#ddd);padding:6px 0;overflow-wrap:anywhere}.dart-list summary{cursor:pointer;font-weight:600;padding:5px 0}.dart-list details details{margin-left:10px}.dart-list small{font-weight:400;color:var(--text-2)}.dart-list code{font-size:12px;white-space:normal}.dart-list p{margin:6px 0}.dart-list .sub{padding:6px 10px;background:rgba(128,128,128,.07);border-radius:8px}';
document.head.append(style);
const section=(label,items)=>items.length?'<p><small>'+label+'</small></p>'+items.map(v=>'<div><code>'+h(v)+'</code></div>').join(''):'';
const fold=(name,line,body,cls)=>'<details class="'+cls+'"><summary>'+h(name)+' <small>· '+line+'</small></summary>'+body+'</details>';
function file(path){
 const rows=db[path]||[];
 return rows.filter(x=>x[3]==='class').map(([ln,c])=>{
 const all=rows.filter(x=>x[1]===c);
 const fields=all.filter(x=>x[3]==='field');
 const methods=all.filter(x=>x[3]==='def');
 const member=fields.map(x=>{
 const users=[...new Set(all.filter(y=>y[3]==='access'&&y[4]===x[4]).map(y=>y[2]))];
 return fold(x[4]+' · '+x[5],x[0],section('Kullanan metotlar',users)||'<small>Bu dosyada kullanım bulunamadı.</small>','dart-field')
 }).join('');
 const body=methods.map(([line,_,m,k,ret,params,kind,end])=>{
 const inside=all.filter(x=>x[2]===m&&x[0]>=line&&x[0]<=end);
 const list=(k,fn)=>[...new Set(inside.filter(x=>x[3]===k).map(fn))];
 return fold(m+(kind==='metot'?'()':' · '+kind),line,'<div class="sub"><small>Dönüş tipi</small><div><code>'+h(ret)+'</code></div>'+
 section('Parametreler',params.map(([n,t])=>n+' · '+t))+
 section('Kullanılan alanlar',list('access',x=>x[4]).filter(n=>fields.some(f=>f[4]===n)))+
 section('Yerel değişkenler',list('local',x=>x[4]+' · '+x[5]+' · '+x[0]))+
 section('Proje içi çağrılar',list('call',x=>x[4]+'.'+x[5]+'() · '+x[0]))+'</div>','dart-method')
 }).join('');
 return fold(c,ln,(fields.length?'<small>Alanlar · '+fields.length+'</small>'+member:'')+(methods.length?'<small>Metot ve erişimciler · '+methods.length+'</small>'+body:''),'dart-class')
 }).join('')
}
sc.addPanelSection('item',id=>{
 const paths=sc.graph.files.filter(f=>'n:'+f.n===id||'f:'+f.p===id).map(f=>f.p);
 const tree=paths.map(p=>{const inner=file(p);return inner?fold(p.split('/').pop(),(db[p]||[]).filter(x=>x[3]==='class').length+' sınıf',inner,'dart-file'):''}).join('');
 if(tree)return {top:true,html:'<div class="sec dart-list"><h3>Kod ayrıntıları</h3>'+tree+'</div>'}
});
})();
