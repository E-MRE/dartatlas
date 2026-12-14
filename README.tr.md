# DartAtlas kullanımı

DartAtlas, Dart ve Flutter projelerini tek bir çevrimdışı HTML haritasına dönüştürür. Geliştirme sürümünü kullanmak için Dart 3.11 veya üzeri bir Dart 3 sürümü ve güncel bir tarayıcı yeterli.

## Bir kez kur

DartAtlas kaynak klasöründe çalıştır.

```sh
dart pub get
dart pub global activate --source path .
dartatlas --version
dartatlas --demo
```

Kurulum bu klasöre bağlıdır. Klasörü taşırsan komutu yeniden etkinleştir. Terminal komutu bulamazsa macOS ve Linux için `$HOME/.pub-cache/bin` dizinini PATH'e ekle veya `dart pub global run dart_atlas:dartatlas --demo` çalıştır. Kaldırmak için `dart pub global deactivate dart_atlas` kullan.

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

Demoda `BookCubit.load` ara. **Akışlar → Keşfet** ile dalları incele. **Hedef seç** ile `ReadingList.save` metoduna giden yolu bul. **Akışı oynat** servis isteğinin olası adımlarını gösterir. **Etki analizi** seçimi kullanan tanımları bulur. **Mimari** dosyaları ve bağımlılıkları, **Ekranlar** olası ekran bağlantılarını gösterir.

**EN / TR** geçişi sekmeyi, aramayı ve seçimi korur. Sayfa yenilendiği için devam eden keşif ve oynatma kapanır.

Statik analiz çalışma sırasını veya olası bir değişikliğin sonucu bozacağını kesinleştiremez. Harita dosya yollarını, sınıfları ve API adreslerini içerebilir. Özel projelerin çıktısını yalnızca yetkili kişilerle paylaş.
