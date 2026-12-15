// Loaded only by --demo. Each stop focuses an existing map, never a simulated graph.
(function bookshopTour(){
  const lessons=[
    [0,'BookPage',
      ui('Kitap ekranı hangi dosyada?','Where is the book screen defined?'),
      ui('Seçim ayrıntılarında dosyayı bul. Haritada BookPage kutusuna bağlı iki tanımı incele.','Find the file in the details panel. Read the two declarations attached to BookPage.'),
      ui('lib/shop.dart içinde rawIsbn kitap numarasını tutuyor. build() ekranı oluşturuyor. Mimari görünümündeki çizgi, bu iki tanımın sınıfa ait olduğunu gösteriyor.','In lib/shop.dart, rawIsbn holds the book number and build() builds the screen. In Architecture, the lines indicate membership.')],
    [1,'LibraryPage',
      ui('Kütüphaneden hangi ekrana geçilebilir?','Which screen can the library open?'),
      ui('LibraryPage kutusundan çıkan kesikli çizgiyi izle. Hedefi seçip Ekran içeriği bölümünü açabilirsin.','Follow the dashed line from LibraryPage. Select the destination to explore Screen contents.'),
      ui('LibraryPage.preview() bir BookPage oluşturuyor. Bu, olası bir geçiş. Kullanıcının gerçekten o sayfaya gittiğini koddan bilemeyiz.','LibraryPage.preview() creates a BookPage. The link suggests a possible transition. Only a running app can show whether a user takes it.')],
    [2,'BookCubit.load()',
      ui('Kitap yüklenince hangi iki iş yapılabilir?','What two jobs can loading a book trigger?'),
      ui('İki dalı karşılaştır. remember yanındaki + ile bir adım daha aç. Servis yolunu görmek için Akışı oynat seçeneğini dene.','Compare the two branches. Expand + beside remember. Try Play flow to see the service path.'),
      ui('fetch katalog sorgusuna, remember ise ReadingList.save işlemine gidiyor. Bir metot iki farklı işi başlatabilir. Haritadaki sıralama çalışma sırasını göstermez.','fetch leads to the catalog request. remember leads to ReadingList.save. A method can start two different jobs. The layout does not establish execution order.')],
    [0,'BookPage',
      ui('Kitap numarasındaki boşluklar nerede siliniyor?','Where are spaces removed from the book number?'),
      ui('Veri yolculuğu → Rehber içinde rawIsbn seç. İstek adresiyle add yolunu karşılaştır. Sonra pencereyi kapat.','Open Data journey → Guide and select rawIsbn. Compare the request URL and add paths, then close the dialog.'),
      ui('İki yolda da normalizeIsbn içindeki trim görünüyor. Bu bulgu BookPage için geçerli. Aynı listeye yazan başka bir yer olabilir.','Both paths pass through trim in normalizeIsbn. This finding applies to BookPage. Another caller might write to the same list.')],
    [3,'ReadingList.save()',
      ui('Kaydetme değişirse hangi ekranları test edersin?','Which screens would you test after changing save?'),
      ui('remember üzerinden geriye git. Gerekirse + ile dalı genişlet. Kaç farklı giriş noktası görüyorsun?','Trace callers back through remember. Expand + if needed. How many entry points can you find?'),
      ui('BookPage.build() yükleme üzerinden geliyor. LibraryPage.save() ise doğrudan remember çağırıyor. İki ekranı da test listene al. Etki analizi hangi testlerin başarısız olacağını söylemez.','BookPage.build() goes through load. LibraryPage.save() calls remember directly. Test both screens. Impact analysis cannot predict which tests will fail.')]
  ];
  const ids=lessons.map(([,target])=>nodes.findIndex((_,i)=>name(i)===target));
  if(ids.some(id=>id<0))return;
  const css=el('style',`
    #lessonStart{background:#075e50;color:white;font-weight:650;white-space:nowrap}
    #lessonStart:hover{background:#044b40}
    #lesson{display:flex;align-items:center;gap:18px;background:#ecf7f3;border-block:1px solid #bbdace;padding:14px 20px}
    #lessonCopy{flex:1;min-width:0;overflow-wrap:anywhere}
    #lessonCopy strong{display:block;font-size:17px;line-height:1.3;margin:3px 0}
    #lessonCopy small{font-weight:700;color:#075e50}
    #lessonCopy p{margin:0;font-size:14px;color:#344f54}
    #lessonCopy details{margin:6px 0 0;max-width:76ch}
    #lessonCopy summary{cursor:pointer;color:#075e50;font-weight:650}
    #lessonButtons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    #lessonButtons button{color:#084b41;background:white;border:1px solid #accbc2;font-weight:600}
    #lessonButtons .next{background:#075e50;color:white;border-color:#075e50}
    #lessonButtons button:hover{box-shadow:inset 0 0 0 2px #70b4a3}
    @media(min-width:901px){body:has(#lesson:not([hidden])) main{height:calc(100dvh - 94px - var(--lessonHeight,150px))}}
    @media(max-width:900px){#lesson{display:block;padding:10px 12px}#lessonButtons{margin-top:8px}#lessonButtons button{padding:7px 10px}}
  `);
  document.head.append(css);
  const box=el('section'),copy=el('div'),controls=el('div');
  box.id='lesson';copy.id='lessonCopy';controls.id='lessonButtons';
  box.hidden=true;box.setAttribute('aria-label',ui('Kitapçı turu','Bookshop tour'));
  copy.setAttribute('aria-live','polite');
  box.append(copy,controls);
  $('main').before(box);
  const start=btn(ui('İlk tur','First tour'),()=>open(0));
  start.id='lessonStart';
  $('#reset').before(start);
  new ResizeObserver(()=>document.body.style.setProperty('--lessonHeight',box.offsetHeight+'px')).observe(box);
  function close(){
    box.hidden=true;start.hidden=false;start.focus();
  }
  function open(i){
    const [tab,target,question,hint,answer]=lessons[i];
    start.hidden=true;box.hidden=false;
    const heading=el('strong',question);
    heading.tabIndex=-1;
    const reveal=el('details');
    reveal.append(el('summary',ui('Yanıtı kontrol et','Check your answer')),el('p',answer));
    copy.replaceChildren(el('small',(i+1)+' / '+lessons.length+'  ·  '+tabs[tab].textContent.trim()+'  /  '+target),heading,el('p',hint),reveal);
    const prev=btn(ui('Geri','Back'),()=>open(i-1));
    prev.disabled=i===0;
    const last=i===lessons.length-1;
    controls.replaceChildren(prev,btn(last?ui('Bitir','Finish'):ui('Sonraki →','Next →'),last?close:()=>open(i+1),'next'));
    if(!last)controls.append(btn(ui('Turu kapat','Exit tour'),close));
    view=tab;filters.reset();input.value='';
    select(ids[i]);heading.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
})();
