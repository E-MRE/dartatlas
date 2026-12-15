# DartAtlas

[**Kitapçı’yı tarayıcıda dene**](https://dartatlas.web.app/#tr) · [Resimli tur](https://github.com/E-MRE/dartatlas/blob/main/docs/first-tour.tr.md) · [Kurulum](#bir-kez-kur) · [English](README.md)

Bir Dart veya Flutter projesinde bir düğmenin neyi çağırdığını, bir değerin nereye gittiğini ve bir değişiklikten hangi ekranların etkilenebileceğini tek bir çevrimdışı haritada gör.

![BookPage ve LibraryPage, BookCubit.remember üzerinden ReadingList.save metoduna ulaşıyor.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/impact-tr.svg)

Kitap ekranından ilerlersen kaydetme işlemini bulursun. Kaydetme işleminden geriye baktığında kütüphanenin de aynı metodu kullandığını görürsün. Test listene ikinci bir ekran eklendi.

## Hangi soruyla geldin?

<details>
<summary>Bu ekran hangi dosyada?</summary>

Mimari · BookPage sınıfını seçince lib/shop.dart dosyasını ve içindeki alanları görürsün.

![Mimari · BookPage sınıfını seçince lib/shop.dart dosyasını ve içindeki alanları görürsün.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map1-tr.png)

</details>

<details>
<summary>Bu ekrana nereden geçilebilir?</summary>

Ekranlar · LibraryPage içinden BookPage oluşturuluyor. Kesikli çizgi olası geçişi gösterir.

![Ekranlar · LibraryPage içinden BookPage oluşturuluyor. Kesikli çizgi olası geçişi gösterir.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map2-tr.png)

</details>

<details>
<summary>Kitap yüklenince başka ne oluyor?</summary>

Akışlar · BookCubit.load iki dala ayrılır. Biri kataloğu sorgular, diğeri kitabı listeye ekler.

![Akışlar · BookCubit.load iki dala ayrılır. Biri kataloğu sorgular, diğeri kitabı listeye ekler.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map3-tr.png)

</details>

<details>
<summary>Kitap numarasındaki boşluklar nerede siliniyor?</summary>

Veri yolculuğu · rawIsbn, trim işleminden geçerek istek adresindeki isbn değerine ulaşır.

![Veri yolculuğu · rawIsbn, trim işleminden geçerek istek adresindeki isbn değerine ulaşır.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map4-tr.png)

</details>

<details>
<summary>Bu metodu değiştirince nereleri test etmeliyim?</summary>

Etki analizi · ReadingList.save için doğrudan çağrıyı ve ona ulaşan diğer metotları görürsün.

![Etki analizi · ReadingList.save için doğrudan çağrıyı ve ona ulaşan diğer metotları görürsün.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map5-tr.png)

</details>

DartAtlas kodu çalıştırmadan olası yolları çıkarır. Dinamik bağlantılar eksik kalabilir. Harita dosya yolları ve servis adresleri içerebilir.

> Bugün anlamak için saatlerini harcadığın bir kod akışını, altı ay sonra birkaç saniyede hatırlayabilmek.

DartAtlas, Dart ve Flutter projelerini tek bir çevrimdışı HTML haritasına dönüştürür. Harita oluşturmak için Dart 3.11 veya üzeri bir Dart 3 sürümü ve güncel bir tarayıcı yeterli.

## DartAtlas’ı kurmadan dene

**Kitap kaydetme işlemini değiştirirsen hangi ekranları test edersin?** Kitapçı turunda Mimari, Ekranlar, Akışlar, Veri yolculuğu ve Etki analizi ile bu soruyu adım adım çöz. Her durakta haritanın ilgili kısmı açılır.

[Resimli proje turu](https://github.com/E-MRE/dartatlas/blob/main/docs/first-tour.tr.md) · [Etkileşimli demoyu indir](https://github.com/E-MRE/dartatlas/raw/refs/heads/main/docs/bookshop.html)

İndirdiğin HTML dosyasını tarayıcıda aç. **TR** düğmesine basıp **İlk tur**’u seç. DartAtlas kuruluysa `dartatlas --demo` komutuyla da aynı turu açabilirsin.

Yer imi simgesi **Kayıtlı yollar** listesini açar. Bir simgenin adını görmek için imleci üzerinde beklet veya Tab tuşuyla simgeye gel.

## Bir kez kur

Dart 3.11 veya daha yeni bir Dart 3 sürümüyle paketi pub.dev üzerinden kur. Paket adı `dart_atlas`, terminal komutu `dartatlas`.

```sh
dart pub global activate dart_atlas
dartatlas --version
dartatlas --demo
```

Terminal komutu bulamazsa `dart pub global run dart_atlas:dartatlas --demo` çalıştır. macOS ve Linux’ta `$HOME/.pub-cache/bin` dizinini PATH’e ekleyebilirsin. Güncellemek için kurulum komutunu tekrarla. Kaldırmak için `dart pub global deactivate dart_atlas` çalıştır.

<details>
<summary>Kaynak koddan kurulum</summary>

DartAtlas klasöründe `dart pub get` ve ardından `dart pub global activate --source path .` çalıştır. Klasörü taşırsan yeni konumda tekrar etkinleştir.

</details>

## Projeni aç

Projende bağımlılıkları her zamanki gibi çöz. Proje kökünde veya alt klasörlerinden birinde `dartatlas` çalıştır. DartAtlas en yakın pubspec.yaml dosyasını bulur, proje türünü belirler ve haritayı tarayıcıda açar. Çok paketli depolarda incelemek istediğin pakete gir.

| Komut | Sonuç |
|---|---|
| `dartatlas` | Haritayı oluşturur veya yeniler |
| `dartatlas ../projem` | Verilen dizinden başlar |
| `dartatlas --no-tests` | Test klasörünü atlar |
| `dartatlas --lang en` | İngilizce açar |
| `dartatlas --no-open -o harita.html` | Tarayıcı açmadan dosya üretir |
| `dartatlas --demo` | Kurgusal kitapçı örneğini açar |
| `dartatlas --help` | Komutları gösterir |

Flutter algılamasını gerektiğinde `--flutter` veya `--no-flutter` ile değiştirebilirsin. Varsayılan çıktı `.dart_tool/dartatlas/index.html`. Kod değiştiğinde komutu yeniden çalıştır. Analiz hatası olan dosyalarda tanımlar atlanır ve komut 2 koduyla çıkar. Bu durumda varsayılan çıktı `partial.html` olur. Elle çıktı yolu verdiysen eksik sonuç da o dosyaya yazılır.

## İlk tur

Sınıfın etki analizinde `read<Cart>()` ve `Builder<Cart>` gibi açık tür argümanları da görünür. Bu bağlar bir metodun çağrıldığını göstermez.

Demoda `BookCubit.load` ara. **Akışlar → Keşfet** ile dalları incele. **Hedef seç** ile `ReadingList.save` metoduna giden yolu bul. **Akışı oynat** servis isteğinin olası adımlarını gösterir. **Etki analizi** seçimi kullanan tanımları bulur. **Mimari** dosyaları ve bağımlılıkları, **Ekranlar** olası ekran bağlantılarını gösterir.

**EN / TR** geçişi sekmeyi, aramayı ve seçimi korur. Sayfa yenilendiği için devam eden keşif ve oynatma kapanır.

Statik analiz çalışma sırasını veya olası bir değişikliğin sonucu bozacağını kesinleştiremez. Harita dosya yollarını, sınıfları ve API adreslerini içerebilir. Özel projelerin çıktısını yalnızca yetkili kişilerle paylaş.

## Bir yolu saklamak

**Akışlar → Keşfet** ile en az bir dal seç. **☆ Yolu kaydet** ile ad ve isteğe bağlı bir not ekle. **Kayıtlı yollar** üzerinden kaldığın yerden devam edebilir veya iki kaydı karşılaştırabilirsin. Kayıtlar tarayıcının yerel depolamasında proje adı ve HTML adresine göre ayrılır. Kaynak dosyalarına yazılmaz. Tarayıcı verileri silinirse kayıtlar da silinir. Yerel dosyalarda depolama desteği tarayıcıya bağlıdır. Demo için sabit bir yol kullan, örneğin `dartatlas --demo -o kitap.html`.

Haritayı aynı konumda yeniden üretip sayfayı yenilediğinde her kayıt güncel tanımlar ve bağlantılarla karşılaştırılır. Eşleşme eksik veya belirsizse yalnızca doğrulanan bölümü açabilirsin. Doğrulama davranış değişikliklerini saptamaz. Hazır API turlarını ayrıca kaydetmeye gerek yok. Bunlar her taramada yeniden oluşur.

**Hedef seç** içinde API, tek adım ve metot filtrelerini kullan. Alternatifleri karşılaştırarak ayrıldıkları adımı bul. Oynatıcıdaki **Tüm yol** tüm adımları sıralar. Doğrudan test bağlantıları test kapsamını ölçmez.

- `dartatlas --git` tarama anında Git'te değişmiş, yeni veya hazırlık alanındaki dosyaları işaretler. İşaret dosya düzeyindedir.
- `dartatlas --vscode` kaynak satırlarını VS Code ile açar. Yerel projenin tam yolu HTML içine yazılır. Bu dosyayı özel tut.

## Veri yolculuğu

1. Kitapçı demosunda **Veri yolculuğu → Rehber → BookPage → rawIsbn** yolunu izle. Arama isteğe bağlı. Ekran ve alan adlarını birlikte arayabilirsin. Simgeler proje kodundaki adlarıyla görünür. Arama bazı Türkçe karşılıkları da tanır.
2. **Nereye gidiyor?** bölümünde sunucu isteğini, `book_isbn` alanını ve okuma listesine yazmayı ayrı ayrı incele. Dar ekranda **Tüm sonuçlar** ile hedef değiştir. Aynı hedefe giden yollar birlikte gösterilir.
3. **Yolu oynat** ile haritada ilerle. **Kod adımları** aynı yolun bütün satırlarını açar. **Teknik görünüm** içinde API, JSON ve Yazma filtrelerini kullanabilir, **Sonraki adımı seç** ile dalları tek tek izleyebilirsin.
4. **Teknik görünüm** içinde **Değer seç** ile geri dön. Gerekirse **Tüm projede ara** ile kapsamı genişlet. `BookCubit.load isbn` ara, parametreyi seç ve **Nereden geliyor?** ile ilk alana kadar geri git. **Testler** taranmış test dosyalarını dahil eder.

Rehber, değer yalnızca geriye izlenebiliyorsa **Kaynağı izle** seçeneğini gösterir ve kaynağı açar. Bağlantı bulunamayan yön devre dışı kalır. Listeden bir öğeye geçiş olası bir eşleşmedir. Hangi kaydın seçildiği çalışma anında belirlenir.

DartAtlas atama, argüman, dönüş, nesne alanı ve dönüşüm bağlantılarını çözümler. Flutter taramasında callback ve türü belirlenebilen Bloc bağlantılarını da arar. Kesikli bağlantılar olasılık belirtir. Aynı türün farklı örnekleri, dinamik çağrılar, koşullar ve tekrarlanan yazmalar eksik veya fazladan yollar üretebilir. Otomatik arama en fazla 24 adım ilerler. Sınıra ulaşırsan bir ara adımı seçerek devam et. Sonuç bulunmaması veri akışının imkânsız olduğunu kanıtlamaz.

Uygulama çalıştırılmaz. Harita kaynak tanımlayıcılarını, dosya yollarını ve `toJson` ile `fromJson` içindeki bazı sabit JSON anahtarlarını içerir. Özel haritaları paylaşma. Önceki taramaları bu özellikle kullanmak için haritayı yeniden üret.

## Başlangıç ve bitiş seçmek

Mimari’de `BookCubit.load` tanımını bul ve **Başlangıç seç**’e bas. Akışlar’a geçip `ReadingList.save` ara ve **Bitiş seç**’e bas. Aradaki `BookCubit.remember` çağrısını ve kaynak satırlarını görebilirsin. **Başlangıcı değiştir** seçili tanımı başlangıç yapar. **Temizle** işareti kaldırır.

İki ekran seçersen DartAtlas olası ekran geçişlerini arar. Kodda yönlü ilişkileri izler. Klasör hiyerarşisi çağrı sayılmaz. **Keşfet** içinde elle ilerlediysen **Adımları sabitle** ile bu adımları koru. Aynı başlangıçtan oluşturduğun açık ekran rotası da aramaya dahil edilir. Farklı ilk dallardan en fazla üç yolu karşılaştırabilir, oynatabilir ve kaydedebilirsin. Yol bulunamaması statik analizden kaynaklanabilir.

## Flutter tetikleyicileri

**Ekranlar → BookPage → Ekran içeriği** içinde `onPressed` ara. `BookCubit.load` dalını oynat. Son adımda **Servis yolları** ile isteği incele. **Rotaya dön** aynı adıma getirir.

DartAtlas `onPressed`, `onTap`, `onSubmitted`, `onChanged`, BlocListener ve BlocConsumer dinleyicileri ile `initState`, `didChangeDependencies` ve `dispose` metotlarını inceler. Her dal ayrı bir olasılıktır. Çağrı, fonksiyon referansı ve kurucuda bir alana aktarılan callback ayrı gösterilir. Koşullar çalıştırılmaz. Boş dallar ve çözülemeyen bağlantılar işaretlenir. Dinamik atamalar ve özel kurucular eksik kalabilir. Uzun yollar ve büyük widget ağaçlarında tarama sınırlıdır.

## Ekran rotası oluşturmak

1. Kitapçı demosunda **Ekranlar** sekmesini aç ve `LibraryPage` seç.
2. **Rota oluştur** ile başlayıp `BookPage` kartına tıkla. Aynı hedefe birden fazla geçiş varsa kaynak metodu seç. **Geri al** son geçişi kaldırır. Önceki bir ekrana tekrar uğrayabilirsin.
3. **Burada bitir** ile sırayı gözden geçir. **Oynat** ile ilerle. İlgili adımlarda **Servis yolları** ile kodu inceleyip **Rotaya dön** ile aynı adıma dön.
4. **Kaydet** ile ad ve not ekle. Ekranlar veya Akışlar içindeki **Kayıtlı yollar** listesinden tekrar aç. Kaydedilmemiş rotalar sayfa yenilendiğinde ve dil değişiminde kapanır.

Bir hedefin kodda oluşturulması geçişin gerçekleştiğini kanıtlamaz. Farklı koşullardaki adımları tek rotaya eklemek mümkün. Kayıt açılırken ekranlar ve geçişlere dayanak olan kaynak tanımları yeniden eşleştirilir. Bir bağlantı eksik veya belirsizse tam oynatma engellenir.

**Ekran içeriği** seçilen sayfanın ve ilişkilendirilen bileşenlerin üyelerini sınıfa göre gruplar. Ad veya dosya ile ara. Bir üyeye tıklarsan Mimari açılır. Ekranlar’a dönüp **Son adıma dön** ile rotayı sürdürebilirsin. Ortak bileşenlerdeki üyeler ve testler başka ekranlarla da ilişkili olabilir. Statik tarama koşullu veya dinamik widget ağacının görünürlüğünü belirlemez.

**Filtreler** haritanın gösterdiği dalları değiştirir. Testler başlangıçta gizlidir. Test sayıları, arama, kanıtlar ve kayıt doğrulaması tüm taramayı kullanır. Üretilmiş dosyalar ad son eklerinden anlaşılır. Git seçeneği için haritayı `--git` ile oluştur. Mimari sekmesindeki **Private** filtresi adı alt çizgiyle başlayan tanımları, **Public** diğerlerini gösterir.

## Haritada oynatma

Akış oynatıcısı **Harita** ile açılır. Etkin adım ve sıradaki hedef birlikte vurgulanır. Bağlantıdaki nokta yönü gösterir. Kesikli çizgi olası bir ilişkiyi belirtir. Boş alandan sürükle, + ve − ile yakınlığı değiştir, yüzde düğmesiyle tüm yolu sığdır. **Adım adım** veya **Tüm yol** ile aynı adımda görünümü değiştirebilirsin. İşletim sisteminin azaltılmış hareket tercihinde oynatma elle başlar ve hareketli nokta gizlenir.
