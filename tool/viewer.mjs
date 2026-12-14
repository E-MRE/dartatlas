import fs from 'node:fs';
const labels = JSON.parse(fs.readFileSync(new URL('tr.json',import.meta.url)));
const panel = fs.readFileSync(new URL('details.js',import.meta.url),'utf8');

export function customize(html, db, safety) {
  // Keep project content byte-for-byte separate from the template translations.
  const data = html.match(/<script>window\.FLOORPLAN = .*?<\/script>/s)?.[0];
  if(!data)throw Error('Unsupported Floorplan template. Expected 0.11.0.');
  html=html.replace(data,'<!--ATLAS_DATA-->');
  for (const [en,tr] of Object.entries(labels)) {
    for(const [l,r] of [["'","'"],['title="','"'],['aria-label="','"'],['>','<'],['}','<'],['>',' <']])
      html=html.replaceAll(l+en+r,()=>l+tr+r);
  }
  html=html.replace('lang="en"','lang="tr"')
    .replaceAll('Search files, routes, modules','Dosya veya modül ara')
    .replace('SC.on(\'ready\', maybeAuto);','').replace('if (SC.state.layout) maybeAuto();','')
    .replace("nodeNodeBetweenLayers': '130","nodeNodeBetweenLayers': '65")
    .replace(/const plural = \(n, w\) => .*?;/, "const plural = (n,w) => n+' '+({file:'dosya',module:'modül',connection:'bağlantı',call:'çağrı',step:'adım',endpoint:'uç nokta',line:'satır'}[w]||w);")
    .replaceAll(": 'files'}</span>",": 'dosya'}</span>")
    .replaceAll('>lines<','>satır<').replaceAll('} steps','} adım')
    .replaceAll('${fmt(routes.length)}</b><span>endpoints','${fmt(G.links.length)}</b><span>bağlantı')
    .replaceAll('>endpoints<','>sunucu rotası<')
    .replace('step ${i + 1} of ${f.steps.length}','Adım ${i + 1}/${f.steps.length}')
    .replace('${at + 1} of ','${at + 1}/')
    .replace('Press Play to follow it through the code, one step at a time.','Akışı izlemek için başlatın.')
    .replace('}Play it<','}Başlat<')
    .replace('Click a card to inspect it · double-click to open it','İncelemek için tıkla · açmak için çift tıkla')
    .replace('> search ·','> ara ·').replace('> up ·','> üst düzey ·').replace('> fit ·','> sığdır ·').replace('> inspector<','> ayrıntılar<')
    .replaceAll('>2×click<','>çift tık<').replaceAll('>right-click<','>sağ tık<').replaceAll('> open<','> aç<').replaceAll('> more<','> seçenekler<')
    .replace('>Laying out…<','>Yerleştiriliyor…<')
    .replaceAll('${h(kind)}',"${h(({ui:'Arayüz',feature:'Özellik',data:'Veri',config:'Yapılandırma',service:'Servis',test:'Test',external:'Harici servis',file:'Dosya',dir:'Klasör'})[kind]||kind)}")
    .replace('>Flows<','>Akışlar<')
    .replace('</head>','<style>#ask,#btn-health,#btn-export,[data-new],.sec:has([data-hc-open]){display:none!important}#flows-btn{background:#16604c;color:white;border-radius:10px}</style></head>');
  const script=panel.replace('__DART_DATA__',()=>safety.scriptJson(db));
  html=html.replace('</body>',()=>'<script>'+safety.scriptCode(script)+'</script></body>');
  return safety.withPolicy(html.replace('<!--ATLAS_DATA-->',()=>data),'local');
}
