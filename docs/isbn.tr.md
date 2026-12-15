# Bir kitap numarasının izini sür

[English](isbn.md) · [DartAtlas turu](first-tour.tr.md) · [DartAtlas kullanım kılavuzu](../README.tr.md)

Kitapçı ekibine yeni katıldın. Bir test uzmanı sana şu soruyu soruyor.

> Kitap numarasının başında ve sonunda boşluk var. Kitabı ararken boşlukları temizliyoruz. Peki okuma listesine eklerken de temizliyor muyuz?

Bunu bulmak için proje klasörlerini veya metot adlarını bilmen gerekmiyor. İstersen sadece aşağıdaki ekran görüntülerini kullan. Cevapları açmadan önce kendi tahminini yap.

## 1. Kitap ekranını bul

[Kitapçı haritasını indir](https://github.com/E-MRE/dartatlas/raw/refs/heads/main/docs/bookshop.html). GitHub dosyanın kaynak kodunu açarsa [dosya sayfasındaki](bookshop.html) **Download raw file** düğmesini kullan. İndirdiğin HTML dosyasını güncel bir tarayıcıda aç. Kurulum gerekmez. Örnek uygulama hiçbir ağ isteği göndermez.

Haritada **TR** düğmesine bas. **Veri yolculuğu → Rehber → BookPage** yolunu izle. Arama kutusunu boş bırak.

![BookPage seçildiğinde shop.dart içindeki rawIsbn ve isbn ayrı satırlarda görünür.](pick-tr.png)

`rawIsbn` kitaba ait ham numara. `isbn` ise kodun daha sonra kullandığı ad. İlk değerden başlamak için **rawIsbn** satırını seç.

## 2. Arama adresine giden yolu oku

**Nereye gidiyor?** seçiliyken **Sunucu istekleri** altında `GET /books/v1/{isbn}` hedefini seç. Küçük ekranda hedef listesine **Tüm sonuçlar** ile dönersin.

![İstek adresine giden yolda rawIsbn, trim ve isbn adımları görünüyor.](request-tr.png)

Üstteki yeşil bölüm sonucu özetliyor. Altındaki çizgiyi yukarıdan aşağıya takip et. `trim` baştaki ve sondaki boşlukları kaldırır. Örneğin `" 123 "` değeri `"123"` olur. Harita bu işlemi [örnek koddan](../example/lib/shop.dart#L38) çıkarır. Ekranda gerçek bir kullanıcının numarası görünmez.

**Şimdi tahmin et.** Bu görüntü tek başına okuma listesindeki numara hakkında karar vermeye yeter mi?

<details>
<summary>Cevabı kontrol et</summary>

Hayır. Şu anda yalnızca kitap aramasına giden yolu inceliyorsun. Okuma listesi başka bir yerden veri alıyor olabilir. Aynı başlangıç noktasında kalıp başka bir hedef seç.

</details>

## 3. Okuma listesiyle karşılaştır

**Yazma ve gösterim** altında `ReadingList.save()` yazan **add** satırını aç. İki yolda da gördüğün işlemi bul.

<details>
<summary>İki yolun ortak adımını ve kanıtını göster</summary>

![Okuma listesine ekleme yolunda da trim işlemi var.](write-tr.png)

İki yol da `trim` adımından geçiyor. Kitap ekranı [numarayı bir kez temizliyor](../example/lib/shop.dart#L21-L24). Ardından [aynı değeri kitap aramasına ve okuma listesine aktarıyor](../example/lib/shop.dart#L9-L14). Listenin [ekleme satırında](../example/lib/catalog.dart#L23) bu değeri görebilirsin.

Test uzmanına şöyle yanıt verebilirsin. “İncelediğim kitap ekranında iki işlem de temizlenmiş numarayı kullanıyor. Uygulamada doğrulamak için boşluklu bir numarayla hem aramayı hem listeye eklemeyi denerdim.”

</details>

**Yolu oynat** ile adımları haritada takip et. **Veri yolculuğuna dön** seçimini korur. Bir geliştiriciyle birlikte inceliyorsan **Kod adımları** üzerinden dosya ve satırları aç.

## 4. Şimdi sen dene

Ekip veri paketindeki `book_isbn` adını değiştirecek. Bu değişiklik kitap arama adresindeki `{isbn}` bölümünü de değiştirir mi? **Veri alanları · JSON** altında **book_isbn** hedefini aç ve son adımı istek yoluyla karşılaştır.

<details>
<summary>Yanıtı ve ilgili iki dosyayı aç</summary>

Bu örnekte iki adı ayrı yerler belirliyor. [BookQuery.toJson](../example/lib/shop.dart#L44) veri paketindeki anahtarı, [BookEndpoints.details](../example/lib/catalog.dart#L4) istek adresini oluşturuyor. Yalnızca anahtarın yazımını değiştirmek adresi değiştirmez. Haritada iki hedefin aynı başlangıçtan çıkması, birinin diğerine gönderildiğini kanıtlamaz.

</details>

## Kendi projemde nereden başlamalıyım?

[Kurulumu tamamla](../README.tr.md#bir-kez-kur) ve proje klasöründe `dartatlas` çalıştır. Haritanda tanıdığın tek bir ekran seç. Özel projelerin haritaları dosya yolları ve servis adresleri içerebilir. Paylaşmadan önce içeriğini kontrol et.

| Sorun | İlk adım |
|---|---|
| Kullanıcının yazdığı bilgi nerede kullanılıyor? | **Veri yolculuğu → Nereye gidiyor?** |
| Ekranda gördüğüm tutar nasıl oluşmuş? | **Nereden geliyor?** ile kaynağa doğru ilerle. |
| Bu düğmeye basınca ne olabilir? | **Ekranlar → Ekran içeriği** içinden tetikleyiciyi seç. |
| Bir metodu değiştirirsem nereleri test etmeliyim? | Metodu seçip **Etki analizi** bölümünü aç. |
| Bu sınıfı hangi dosyada bulurum? | **Mimari** içinden sınıfı ara. |

Yalnızca bir yönde bağlantı varsa Rehber o yönü açar. Kesikli çizgiler olası bağlantıları gösterir. Tarama sınırına ulaşırsan bir ara değerden devam et. Yol bulunmaması, uygulamada o davranışın imkânsız olduğu anlamına gelmez.
