# DartAtlas ile bir projeyi tanı

[English](first-tour.md) · [Kurulum ve komutlar](../README.tr.md) · [Veri yolculuğu alıştırması](isbn.tr.md)

Kitapçı uygulamasında okuma listesine aynı kitabın iki kez eklenmesini önleyeceksin. Kodu değiştirmeden önce ekip senden bir test listesi istiyor. **Hangi ekranlardan kitap eklenebiliyor?**

Bu turda dört sekmeyi ve sekmelerden açılan Veri yolculuğu aracını kullanacaksın. Önce projede yerini bulacak, sonra kaydetme işlemine gidip onu kullanan ekranlara geri döneceksin.

## Başla

- [Kitapçı’yı tarayıcıda aç](https://dartatlas.web.app/#tr) ve **İlk tur**’u seç.
- **Çevrimdışı denemek için** [Kitapçı dosyasını indir](https://github.com/E-MRE/dartatlas/raw/refs/heads/main/docs/bookshop.html). GitHub kodu gösterirse [dosya sayfasındaki](bookshop.html) **Download raw file** düğmesini kullan. İndirdiğin dosyayı tarayıcıda aç. Üstte **TR** düğmesine bas ve **İlk tur**’u seç.
- **DartAtlas kuruluysa** terminalde `dartatlas --demo` çalıştır ve **İlk tur**’u seç.
- **Sadece okumak için** aşağıdaki görseller yeterli. Turdaki soruları yanıtlamayı dene, sonra yanıtları aç.

DartAtlas kaynak kodunu inceler. Haritadaki bir kutu bir dosyayı, ekranı veya metodu temsil edebilir. Kutular arasındaki çizginin anlamı seçtiğin sekmeye göre değişir. Bu kurgu örnekte dışarıya istek gönderilmez.

## 1. Mimari · Nereden başlayayım?

Tur `BookPage` sınıfını seçer. Kendin bulmak için üstteki arama kutusuna `BookPage` yazıp sınıfı seçebilirsin. Dosya yolu üstte, seçimin ayrıntıları sağda veya dar ekranda haritanın altında görünür.

![BookPage sınıfı, rawIsbn alanı ve build metodu](step1-tr.png)

<details>
<summary>Kitap ekranı hangi dosyada? İki çizgi ne anlatıyor?</summary>

[lib/shop.dart](../example/lib/shop.dart#L17) içinde. `rawIsbn` kitap numarasını tutan alan, `build()` ekranı oluşturan metot. İkisi de sınıfın üyesi. Bu görünümdeki çizgiler çalıştırma sırasını göstermez.

</details>

## 2. Ekranlar · Kullanıcı buraya nasıl ulaşabilir?

**Sonraki** ile `LibraryPage` ekranına geç. Kesikli çizgiyi takip et. Hedefe tıklayıp **Ekran içeriği** içinden düğmeleri ve olası tetikleyicileri inceleyebilirsin.

![LibraryPage ile BookPage arasındaki olası geçiş](step2-tr.png)

<details>
<summary>Bu bağlantı gerçekten sayfa değiştiğini kanıtlar mı?</summary>

[LibraryPage.preview()](../example/lib/shop.dart#L34) bir `BookPage` oluşturuyor. Bu nedenle kitap ekranı olası hedef. Kullanıcının hangi koşullarda oraya ulaştığını çalışan uygulamada doğrulamak gerekir.

</details>

## 3. Akışlar · Kitap yükleme hangi işlemleri başlatabilir?

`BookCubit.load()` seçiliyken iki dalı incele. `remember` yanındaki **+** ile bir adım daha aç. **Akışı oynat** ile servis yolunu izle, ardından haritaya dön.

![BookCubit.load üzerinden katalog sorgusuna ve okuma listesine giden iki dal](step3-tr.png)

<details>
<summary>Kaydetme koduna hangi dal götürüyor?</summary>

[BookCubit.load()](../example/lib/shop.dart#L9-L14) içindeki `fetch` katalog sorgusunu başlatıyor. `remember` dalında ise `ReadingList.save()` bulunuyor. Son durakta bu metodu arayacağız.

</details>

## 4. Veri yolculuğu · Hangi değer kaydediliyor?

**Veri yolculuğu → Rehber** içinde `BookPage` altındaki `rawIsbn` satırını seç. **Yazma ve gösterim** bölümünde `ReadingList.save()` yazan **add** yolunu aç. Dar ekranda **Tüm sonuçlar** ile hedefleri görebilirsin.

![Okuma listesine ulaşan kitap numarasının geçtiği işlemler](write-tr.png)

<details>
<summary>Numaranın başında ve sonunda boşluk varsa ne oluyor?</summary>

[normalizeIsbn](../example/lib/shop.dart#L38) içindeki `trim` bu boşlukları temizliyor. İncelediğin yol `BookPage` üzerinden başlıyor. Başka bir ekrandan gelen numara aynı işlemden geçmeyebilir.

</details>

Pencereyi kapatıp **Sonraki** ile ilerle. [Ayrı alıştırmada](isbn.tr.md) numaranın istek adresinde ve veri paketinde nasıl kullanıldığını da karşılaştırabilirsin.

## 5. Etki analizi · Hangi ekranları test edeyim?

Bu kez kaydetme işleminden başla. `ReadingList.save()` kutusuna gelen oku takip et. `BookCubit.remember()` dalı kapalıysa **+** ile aç. Kendi test listeni yazdıktan sonra yanıtı kontrol et.

![ReadingList.save çağrısına doğrudan ve dolaylı olarak ulaşan metotlar](step5-tr.png)

<details>
<summary>Test listeni karşılaştır</summary>

| Ekran | Neden? | Ne denersin? |
|---|---|---|
| Kitap · `BookPage` | `build → load → remember → save` | Aynı kitap numarasını bir kez boşluklu, bir kez boşluksuz kullan. |
| Kütüphane · `LibraryPage` | [save doğrudan remember çağırıyor](../example/lib/shop.dart#L35). | Aynı kitabı iki kez kaydet. Ardından kitap ekranından da eklemeyi dene. |

İkinci yol `load` metoduna uğramıyor. Yalnızca ilk ekrandan ilerleseydin bu çağrıyı gözden kaçırabilirdin. Örnekteki [liste](../example/lib/catalog.dart#L21-L24) bir `Set` kullanıyor. Bu alıştırma bir hata bulunduğunu iddia etmiyor. Amaç değişiklikten etkilenebilecek yerleri belirlemek.

</details>

## Şimdi kendi projen

1. [DartAtlas’ı kur](../README.tr.md#bir-kez-kur). Projenin bağımlılıklarını her zamanki gibi hazırla. `pubspec.yaml` bulunan klasörde `dartatlas` çalıştır. Yalnızca haritayı inceleyeceksen bir ekip arkadaşının ürettiği HTML dosyası da yeterli.
2. Bildiğin bir ekranı **Ekranlar** içinde bul. Bir düğmeden çağrılan metodu **Akışlar** içinde izle. Değiştireceğin metoda ulaştığında **Etki analizi** sekmesine geç. Aynı seçimin diğer kullanıcılarını incele.
3. Tekrar bakacağın bir yolu [kaydet](../README.tr.md#bir-yolu-saklamak). Kod değişince haritayı aynı konumda yeniden üret. Kaydı açıp hangi adımların hâlâ doğrulandığını kontrol et.

**Yol bulamazsan** filtreleri kontrol et. Dinamik çağrılar ve çalışma anında seçilen bağlantılar görünmeyebilir. Kısmi taramada hatalı dosyaların içeriği eksik kalabilir. Özel haritalar dosya yolları ve servis adresleri içerir. Yalnızca yetkili kişilerle paylaş.
