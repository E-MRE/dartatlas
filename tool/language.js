// Only translate viewer labels. User identifiers and routes are always literal.
const english = typeof location !== 'undefined' && (
  location.hash === '#en' || (location.hash !== '#tr' && document.documentElement.lang === 'en')
);
const ui = (tr,en) => english ? en : tr;
function countLabel(n,label){
  if(!english || n!==1)return label;
  return label.replace(/branches$/,'branch').replace(/s$/,'');
}
function quantity(n,tr,en){
  return fmt(n)+' '+countLabel(n,ui(tr,en));
}
const roleNames = {
  "Durum yönetimi": "State management",
  "Servis kaydı": "Service registration",
  "Ağ katmanı": "Network layer",
  "API hedefi": "API target",
  "Ekran": "Screen",
  "Çağıran": "Caller",
  "Servis": "Service"
};
const roleLabel = role => english && Object.hasOwn(roleNames,role) ? roleNames[role] : role;

function localizeViewer(){
  const toggle = document.querySelector('#language');
  toggle.textContent = ui('EN','TR');
  toggle.title = ui('English','Türkçe');
  toggle.onclick = () => {
    history.replaceState({view,selected,query:input.value},'',ui('#en','#tr'));
    location.reload();
  };
  if(typeof location==='undefined')return;
  document.documentElement.lang=ui('tr','en');
  if(!english)return;

  const labels = {
  "Görünümler": "Views",
  "Projede ara": "Search project",
  "Dosya, sınıf, metot veya yol ara": "Search files, classes, methods or paths",
  "Önceki seçim": "Previous selection",
  "Önceki düğüme dön (←)": "Return to previous node (←)",
  "Tek çıkıştan ilerle (→)": "Follow the only branch (→)",
  "Bağlantı türü": "Link type",
  "Dallarda ara": "Search branches",
  "Kapat": "Close",
  "Metot, dosya veya API yolu ara": "Search methods, files or API paths",
  "Erişilebilir hedeflerde ara": "Search reachable targets",
  "İlişki haritası": "Relationship map",
  "Uzaklaştır": "Zoom out",
  "Yakınlaştır": "Zoom in",
  "Akış oynatıcı": "Flow player",
  "Başlangıç noktası": "Starting point",
  "Önceki adım": "Previous step",
  "Önceki adım (←)": "Previous step (←)",
  "Sonraki adım": "Next step",
  "Sonraki adım (→)": "Next step (→)",
  "Mimari": "Architecture",
  "Akışlar": "Flows",
  "Etki analizi": "Impact analysis",
  "Başa dön": "Reset",
  "Hedef seç": "Choose target",
  "← Haritaya dön": "← Back to map",
  "↶ Geri al": "↶ Undo",
  "İleri →": "Next →",
  "Sığdır": "Fit",
  "Bağımlılıkları göster": "Show dependencies",
  "Ayrıntı panelini daralt": "Collapse details panel",
  "Kesikli çizgiler olası bağlantıları gösterir. Çalışma sırası uygulamada değişebilir.": "Dashed lines indicate possible links. Runtime order may differ.",
  "▶ Akışı oynat": "▶ Play flow",
  "Ekranlar": "Screens",
  "Keşfet": "Explore",
  "▶ Yolu oynat": "▶ Play path"
};
  for(const el of document.querySelectorAll('header *, .bar *, main *')){
    for(const attr of ['aria-label','title','placeholder']){
      const key=el.getAttribute(attr);
      if(Object.hasOwn(labels,key))el.setAttribute(attr,labels[key]);
    }
    for(const child of el.childNodes){
      if(child.nodeType===3 && Object.hasOwn(labels,child.data))child.data=labels[child.data];
    }
  }
}
