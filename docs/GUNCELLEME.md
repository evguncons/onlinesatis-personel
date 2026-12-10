# Güncelleme ve doğrulama

Bu klasördeki `code.gs` ve `index (40).html` birlikte güncellendi.

## Yapılan düzeltmeler

- Şube seçenekleri ağ yanıtı beklenmeden hazırlanır; liderlik tablosu bağımsız yüklenir.
- Girişten sonra kutlama animasyonu nedeniyle oluşan bekleme kaldırıldı.
- Liderlik tablosu sunucuda 120 saniye önbelleğe alınır. İlk istek yine 13 tabloyu okur; sıralama iki dakika gecikmeli olabilir.
- Müşteri okumasında sayfa adı her satırda yeniden alınmaz; tam ad eşleşmesi önce denenir.
- Aynı şube ve ay için üst üste yüklemeler birleştirilir; eski ayın yanıtı yeni ayı değiştiremez.
- Zaman aşımı yanıt gövdesinin okunmasını da kapsar; zamanlayıcı her durumda temizlenir.
- Otomatik istek tekrarları kaldırıldı. Özellikle yazma işlemi sunucuda tamamlanmışken tekrar gönderilmesi önlenir.
- İlk yükleme hatası yeniden deneme düğmesi gösterir. Yenileme hatasında mevcut liste korunur; son güncelleme bilgisi başarısızlığı gösterir.
- Kayıt ekranda hemen uygulanır. Müşteri bazında arka plan kayıt kuyruğu kullanılır; başka müşteriler, ay değişimi ve liste yenileme engellenmez. Aynı müşterinin yazmaları sırayla gider. Bekleyen veya başarısız yerel değişiklikler yenilemede korunur; satırda durum görünür. Son işlemlerden sonra yenileme 1,2 saniye birleştirilerek yapılır.
- Olmayan ekleme penceresi nedeniyle otomatik yenilemenin devre dışı kalması düzeltildi.
- Sunucu okuma hataları başarı gibi dönmez; geçersiz ay ve farklı şubeler içeren toplu yazma reddedilir.
- Token üretimi hata verdiğinde tahmin edilebilir yedek token üretimi kaldırıldı.

## Yayına alma

1. Mevcut Google Apps Script projesindeki sunucu kodunu `code.gs` içeriğiyle güncelleyin.
2. Dağıt > Dağıtımları yönet bölümünden mevcut web uygulaması dağıtımını yeni sürümle güncelleyin. Mevcut dağıtımı güncellemek `/exec` adresini korur.
3. Web sitesindeki mevcut HTML dosyasını `index (40).html` içeriğiyle güncelleyin. Yeni bir Apps Script dağıtımı oluşturulduysa HTML içindeki `API_URL` değerini yeni `/exec` adresiyle değiştirin.
4. Tarayıcıda sayfayı yenileyin; şube seçimi, giriş, ay değiştirme ve bir müşteri güncellemesini kontrol edin. Kayıt sonucunu e-tabloda doğrulayın.

Bu çalışma yerel dosyalarda yapıldı; canlı dağıtım değiştirilmedi. Gerçek Google hesap izinleri, e-tablo boyutları ve canlı sunucu gecikmeleri yerel testte doğrulanamaz.

## Test

`node regression.test.cjs`

Testler ağ ve Apps Script servislerini taklit ederek sözdizimini, şubelerin hemen açılmasını, istek birleştirmeyi, yanıt sırası yarışını, hata sonrası veri korumayı, yeniden denemeyi, kayıt sırasında yükleme engelini, yazmaların tekrar edilmemesini, geçersiz sunucu yanıtını, satış geçmişini, tek sayfa-adı okumasını, ay doğrulamasını, sunucu hatasını ve sıralama önbelleğini kontrol eder. Gerçek tarayıcı görsel testi veya canlı entegrasyon testi değildir.

## Mevcut mimarinin sınırları

Müşteri listesi seçilen ayın tamamını okur. Büyük tablolar için sonraki adım sunucu tarafında sayfalama olmalıdır. Şube parolaları ve sabit oturum token yapısı mevcut sistemden gelir; süreli oturum ve sunucu tarafında parola yönetimi ayrıca ele alınmalıdır. Güncelleme/silme satır numarasına bağlıdır; başka kullanıcıların satır eklemesi/silmesi durumunda tam eşzamanlılık güvencesi için kalıcı kayıt kimliği gerekir. Bu değişiklikler sistemin kapsamlı güvenlik veya eşzamanlılık denetiminden geçtiği anlamına gelmez.

Google Apps Script performans kaynağı: https://developers.google.com/apps-script/guides/support/best-practices

## POST/GET hata düzeltmesi

Ekrandaki “Sadece POST desteklenir” yanıtı sunucunun doGet işlevinden gelir. Yerel istemci POST gönderiyor; canlı isteğin hangi noktada GET'e dönüştüğü ağ kaydı olmadan kesinleşmez. Önceki değişiklikte kaldırılan benzersiz istek URL parametresi geri eklendi; fetch için cache: no-store ve credentials: omit kullanıldı. Böylece yönlendirme önbelleği olasılığına karşı koruma sağlandı. Parola ve token yalnızca POST gövdesinde kalır. Yazma işlemleri GET'e çevrilmez veya otomatik tekrarlanmaz.

Öncelikle güncel HTML dosyasını yayınlayıp Ctrl+F5 ile yenileyin. Sunucu kodu da değiştiyse mevcut Apps Script dağıtımını yeni sürümle güncelleyin. Sorun sürerse tarayıcı Network panelinde isteğin POST yöntemiyle başladığı ve doğru /exec dağıtımına gittiği incelenmelidir; paylaşılacak kayıtlardan parola ve token çıkarılmalıdır. Canlı ağ yönlendirmesi bu yerel testte doğrulanmadı.

## Arka plan kayıt düzeltmesi

Bu değişiklik için güncel HTML dosyasını yayınlamak yeterlidir; sunucu API yapısı değişmedi. Başarı ancak sunucu yanıtıyla gösterilir. Yanıt alınamazsa değişiklik mevcut sayfada korunur ve satırda uyarı kalır; bu değişiklikler kalıcı çevrimdışı depolama değildir. Aynı müşterinin sonraki yazması önceki yanıtı bekler, ancak düzenleme penceresi açılabilir ve yeni değişiklik kuyruğa alınabilir. Canlı Sheets yanıt süresi yerel testlerle ölçülmedi.

## 404 ve arka plan yeniden deneme

HTML ve code.gs birlikte yayınlanmalıdır. Okuma ve müşteri güncelleme isteklerinde ağ/zaman aşımı, HTTP 404/408/429 ve belirli 5xx yanıtları üç kez artan gecikmeyle yeniden denenir. Liste hâlâ alınamıyorsa 5–60 saniye aralıklarla arka planda tekrar yüklenir; mevcut veri korunur. Teknik hata ekranı yerine bağlantı/eşitleme durumu gösterilir. Kayıt için sınırlı denemeler tükenirse değişiklik sayfada korunur; başarı iddiasında bulunulmaz. Kalıcı URL/dağıtım hatasını tekrar deneme onaramaz; doğru Apps Script /exec adresi ve yayınlanmış sürüm ayrıca doğrulanmalıdır.

Güncelleme yeniden denemeleri aynı operationId ile gönderilir. Sunucu kilit altında her satırın son 20 tamamlanan kimliğini Script Properties içinde saklar. Bu, yanıtı kaybolmuş tamamlanan isteğin tekrar yazılmasını önler; Sheets yazması ile Properties kaydı atomik bir işlem değildir. Script Properties kapasitesi ve satır numarasına bağlı mevcut veri modeli uzun vadede kalıcı kayıt kimlikli bir veri katmanına taşınmalıdır. Silme ve toplu ekleme otomatik tekrarlanmaz. Önceki notlardaki otomatik tekrarın kaldırıldığı bilgisi bu bölümle güncellenmiştir.

## Son seçimin beklemeden gönderilmesi

Önceki istemci kuyruğu kaldırıldı. Aynı müşterinin ikinci kaydı, ilk isteğin 30 saniyelik yanıt zaman aşımını ve tekrar denemelerini beklemeden gönderilir. Her sayfa oturumunun clientId değeri ve artan sequence numarası vardır. Sunucu satır/istemci bazında son tamamlanan sıra numarasını Script Properties içinde tutar; geç ulaşan eski istek yeni seçimi geri yazamaz. Aynı işlem kimliği yeniden denemeler boyunca korunur. Bu sıra kontrolü aynı sayfa oturumunun yazmaları içindir; farklı personellerin eşzamanlı değişiklikleri için ayrı çatışma çözümü yoktur.

Bu sürümde HTML ve code.gs birlikte güncellenmeli, Apps Script mevcut dağıtımı yeni sürümle yayınlanmalıdır. Önce sunucu, ardından HTML yayınlanmalıdır; eski HTML açık olan tarayıcılar yenilenmelidir. Gerçek Sheets gecikmesi ve canlı dağıtım bu yerel testte doğrulanmadı. Script Properties içindeki işlem/sıra kayıtlarının kapasitesi üretimde izlenmelidir. Önceki bölümlerdeki aynı müşterinin yazmalarının istemcide sıralandığı bilgisi bu değişiklikle geçersizdir.

## Girişte geçici 404

Canlı /exec adresine parola içermeyen boş giriş POST isteğiyle erişim kontrol edildi: HTTP 200 ve beklenen Hatalı şifre yanıtı alındı. Aynı kontrolde GET yönlendirmesi 404 döndü; tek başına GET testi dağıtımın kapalı olduğunu göstermez. Kullanıcının tarayıcısındaki 404 nedeninin kesin tespiti için o isteğin ağ kaydı gerekir.

Giriş işlemi yeniden deneme listesinin dışında kalmıştı; login artık geçici 404/ağ hatalarında en fazla üç kez yeniden denenir. Yanlış şifre gibi geçerli uygulama yanıtları tekrar edilmez. Denemeler tükenirse kullanıcıya bağlantının henüz kurulamadığı kısa ve doğru biçimde bildirilir; internetin kesildiği varsayılmaz ve sahte giriş başarısı gösterilmez. Bu düzeltme için HTML güncellemesi yeterlidir. Testler: iki 404 sonrası başarılı giriş; yanlış şifrede tek istek; kalıcı 404'te toplam dört denemeden sonra sonlandırma.

## Liste yüklemesinin sınırsız beklemesi

Liste okumasında iç safeFetch tekrarı kaldırıldı; tekrar yalnızca refreshData tarafından yönetilir. Başarısız üç okuma sonrası otomatik yükleme durur, mevcut veriler korunur ve ilk yüklemede Yeniden bağlan seçeneği gösterilir. Ay değişimi, kullanıcı yenilemesi veya bağlantının yeniden gelmesi denemeleri sıfırlar. Bu, canlı sunucunun verileri neden vermediğinin çözümü olarak değerlendirilmemelidir. Canlı şube verisiyle ölçüm açık kullanıcı onayı bekliyor; otomatik güvenlik incelemesi kayıtlı parolanın gönderilmesini engelledi.

## Onaylı canlı okuma ölçümü — 22.09.2026

Kullanıcının açık onayıyla Gebze / 2026-09 için yalnızca giriş ve liste okuması yapıldı. Müşteri içerikleri ve token/parola çıktıya veya dosyaya yazılmadı; kayıt değişikliği yapılmadı.

Aynı test akışında:
- İlk giriş: HTTP 404, 28,216 saniye.
- İkinci giriş: HTTP 200, uygulama success, 1,264 saniye.
- Ardından müşteri okuma: HTTP 200, uygulama success, 20,584 saniye; 273 kayıt; 103.331 karakter yanıt.

Sonuç: Veriler mevcut ve kullanılan dağıtım başarılı yanıt verebiliyor. Liste sorgusu/yanıtının toplam süresi yüksek; erişim zaman zaman 404 dönüyor. Ölçüm istemciden uçtan uca yapılmıştır; 20,584 saniyenin Sheets hesaplaması, Apps Script yürütmesi ve Google yanıt yönlendirmesi arasındaki dağılımı bu ölçümle kesinleştirilemez. Tek başarılı test kalıcı çözüm veya her tarayıcıda sorunsuz çalışma kanıtı değildir. Önceki istemci tekrar/arayüz değişiklikleri bu canlı erişim sorununu ortadan kaldırmış sayılmamalıdır.

## Güncel dağıtım talimatı

Son sürüm için YAYINA_ALMA.md dosyasını esas alın. Panel artık Apps Script HtmlService üzerinden index.html ile sunulabilir; doğrudan RPC ve girişle liste alma eklenmiştir. Açılışta sıralama isteği yapılmaz. Eski bölümlerdeki yalnızca harici HTML güncelleme talimatları bu bağlantı değişikliği için yeterli değildir.

## Personel notu ve ulaşılamayan müşteri sonuçları

Bilgi verildi, olumsuz (ayrıca Bilgi verildi veya Olumsuz) sonucunda boş/yalnızca boşluk içeren not kabul edilmez. Formda zorunlu işareti ve doğrulama bulunur; sunucu da Sheets yazmasından önce aynı kuralı uygular. Not içinde Meşgule Attı veya Cevap Vermedi varsa görüşme sonucu Tekrar Aranacak olur; hızlı not seçimi sonucu ekranda da günceller. Harf büyüklüğü ve art arda boşluklar eşleşmeyi bozmaz. Bu sonuç satış sayılmadığından satış onayı Hayır, satış tutarı boş olarak yazılır. Eski kayıtlar topluca değiştirilmez; kural kaydetme anında uygulanır. HTML ve code.gs birlikte yayınlanmalıdır.

## Tüm sonuçlarda zorunlu not ve aranmadı dönüşümü

Son istek önceki Tekrar Aranacak otomasyonunu değiştirir: her seçili görüşme sonucu için boş/boşluk not reddedilir. Açmıyor, açmadı, meşgule attı, cevap vermedi, yanıt vermedi veya ulaşılamadı ifadesi içeren notlarda aranma durumu aranmadı olur; görüşme sonucu boşaltılır, not korunur, satış onayı Hayır ve tutar boş olur. Hızlı not ve elle girilen not aynı kurala tabidir. Türkçe/büyük harf ve ASCII yazımları desteklenir. Aranmadı kayıt tekrar açıldığında not görünür ve düzenlenebilir. Form ve Sheets yazma doğrulamaları birlikte güncellenmiştir; HTML ve code.gs birlikte yeni sürümle yayınlanmalıdır. Mevcut kayıtlar topluca değiştirilmez.

## 25.09.2026 — Hızlı giriş ve otomatik ilk 3

Giriş isteği artık includeRecords:false gönderir. Sultanbeyli dahil tüm şubelerde doğrulama müşteri tablosunu okumadan tamamlanır; panel açıldıktan sonra liste yüklenir. Bu, müşterilerin toplam okunma süresini kısalttığı iddiası değildir; panelin açılmasını liste okumasından ayırır. Giriş düğmesi yanında şube adını içeren yükleme alanı görünür; 8 saniyeyi aşınca bağlantının hâlâ sürdüğü belirtilir. Başarı veya hata sonunda yükleme alanı kapanır.

İlk 3 bölümü sürekli açıktır ve sıralama sayfa açıldığında otomatik istenir. Tarayıcıda ay bazlı 120 saniyelik önbellek kullanılır; başarısız/kısmi sonuç önbelleğe alınmaz. Sunucunun mevcut 120 saniyelik önbelleği de korunur. İlk önbelleksiz sıralama hâlâ 13 tabloyu okuyabilir; giriş sıralamayı beklemez. Sıralama alınamazsa giriş ekranındayken 30 saniye sonra yeniden denenir. Bu değişiklik mevcut sunucu koduyla uyumludur, HTML'nin yayınlanması yeterlidir. Canlı hız ölçümü bu turda yapılmadı.

## 30.09.2026 — Satış Ekle ve otomatik yeniden bağlantı

Panelde Satış Ekle formu bulunur. Oturum şubesi sabittir; tarih, ad soyad, telefon, müşteri no, kategori, kaynak, ürün, not ve sıfırdan büyük tutar zorunludur. Şube/tarih ayına ait sayfanın sonuna yeni satır eklenir; sayfa yoksa başlıklarıyla oluşturulur. Durum Arandı, sonuç Satışa Döndü ve onay Evet olarak belirlenir. Ulaşılamama notuyla satış reddedilir. Telefon/müşteri no metin biçiminde saklanır.

Satış işlem kimliği P sütununda (16. sütun) tutulur. Aynı isteğin tekrarında bu kimlik kontrol edilir ve ikinci satır oluşturulmaz. Zaman aşımı halinde formdaki işlem kimliği korunur; alanlar sonuç kesinleşene kadar kilitlidir, pencere kapatılabilir. Kesin kayıt hatalarında alanlar yeniden düzenlenebilir. Yeniden yükleme/sekme kapatma bekleyen formu kalıcı saklamaz.

Liste bağlantısı artık üç hatadan sonra durmaz; 3, 6, 12... en fazla 60 saniye aralıklarla otomatik tekrar denenir. Var olan liste korunur; kullanıcıdan Yeniden bağlan düğmesine basması istenmez. Bu mekanizma kalıcı dağıtım/izin sorununu tek başına onarmaz.

HTML ve code.gs birlikte yeni sürümle yayınlanmalıdır. Yerel testler yeni satır, aynı işlemde tek yazma, şube/token denetimi, müşteri no/tutar ve diğer zorunlu alanlar için başarılıdır. Canlı Sheets'e test satırı eklenmedi.

## Satış işlem kimliği müşteri sütunundan kaldırıldı

Yeni satışlar yalnızca A:O aralığına yazılır; P sütununa kimlik veya başlık eklenmez. İşlem kaydı Script Properties içinde tutulur. Yazmadan önce hedef satır ve beklenen değerler kaydedilir; yanıt kesilirse aynı satır kontrol edilir. Tamamlanan ve yanıtı kaybolan yazmalarda çift kayıt önleme testleri geçti. Önceden P sütununa yazılmış değerler bu yerel değişiklikle silinmedi. Sunucu code.gs yeni sürümle yayınlanmalıdır. Script Properties kapasitesi izlenmelidir; yeni çözüm işlem başına kalıcı kayıt tutar.

## Müşteri listesi okuma optimizasyonu

Şube/ay bazında 60 saniyelik sunucu önbelleği eklendi. Büyük JSON yanıtı UTF-8 boyut sınırının altında kalan parçalara bölünür; her yazım ayrı anlık görüntü kimliği taşır, eşzamanlı okumalar farklı parçaları karıştırmaz. Parça kaybı, önbellek hatası ve süre dolumunda gerçek tablo okunur. Hatalar önbelleğe alınmaz.

Güncelleme, yeni satış, toplu ekleme ve silmede şubenin önbellek sürümü işlem öncesinde ve sonrasında değiştirilir. Eski sürümle başlayan okuma yeni sürümün önbelleğine yazamaz. Kayıt sonrası yenileme ve kullanıcı Yenile düğmesi önbelleği atlar. Doğrudan Sheets'te yapılan değişiklikler kısa önbellek süresi dolunca sonraki okumaya yansır; Yenile ile beklemeden okunabilir.

Başarılı girişte hazır önbellek varsa liste giriş yanıtına eklenir; ikinci çağrı yapılmaz. Önbellek yoksa giriş tablonun yüklenmesini beklemez, önceki arka plan okuma akışı korunur. Tarih hücreleri döngüde Utilities.formatDate çağrısı yerine yerel JavaScript ile Türkiye UTC+3 saatine biçimlenir.

Testler: node regression.test.cjs ve node records-cache.test.cjs. Büyük Unicode veri, şube/ay ayrımı, önbellek kaybı, kayıt/okuma çakışması, yetkisiz erişim, zorunlu güncel okuma ve önbellekli giriş doğrulandı. Canlı dağıtım yapılmadı ve yeni süre ölçülmedi. İlk önbelleksiz açılışın Sheets okuma süresi tamamen ortadan kalkmaz.

Bu sürümde code.gs ve HTML birlikte yayınlanmalıdır. Panel Apps Script /exec adresinden açılmalıdır.

## 02.10.2026 — Sessiz arka plan eşitleme

Müşteri satırlarındaki eşitlenmedi/kaydediliyor etiketleri kaldırıldı. Başarısız ağ ve geçici sunucu yanıtlarından sonra aynı operationId/clientId/sequence ile 10–60 saniye aralıklı arka plan yeniden denemeleri sürer. Yeni düzenleme eski bekleyen denemeyi iptal eder; sunucu sıra denetimi geç ulaşan eski yazmanın son seçimi ezmesini engeller. İnternet gelince bekleyenler devam eder; aynı işlem paralel gönderilmez.

Gerçek liste yenilemesinde bekleyen değişikliğin tüm alanları sunucudaki kayıtla eşleşirse işlem tamamlanmış kabul edilir ve tekrar zamanlayıcısı kapanır. Bu, yazma gerçekleşip HTTP/RPC yanıtının kaybolduğu durumda gereksiz yazmayı önler. Onay alınmadan kaydedildi mesajı gösterilmez. Geçersiz/eksik veri veya yetki reddi gibi kalıcı yanıtlar sonsuz tekrar edilmez; yeni düzenlemeyle yeni işlem başlar. Normal form doğrulamaları korunur.

Kuyruk açık sayfanın belleğindedir; sekme kapatıldığında devam eden bir servis değildir. Bu değişiklik için HTML güncellemesi yeterlidir; önceki işlem kimliği ve sıra korumalarını içeren code.gs sürümü yayında olmalıdır. Canlı müşteri verilerine bu turda yazılmadı.

Testler: node regression.test.cjs; node records-cache.test.cjs; node sync-queue.test.cjs. Aynı kimlikle yeniden deneme, sunucudan doğrulama, çevrimdışından dönüş, yeni düzenlemeyle eski denemenin iptali ve teknik satır uyarısının kaldırılması doğrulandı.

## 05.10.2026 — Şubeye bağlı yükleme döngüsü

Somut hata yerel testte yeniden üretildi: görüşme sonucu hücresi sayısal olduğunda checkOverdueFollowUps içinde toLowerCase çağrısı hata veriyor; durum, ürün veya isim sayısal/checkbox olduğunda trim kullanan diğer ekran fonksiyonları da hata verebiliyordu. refreshData bu görüntüleme hatalarını ağ hatasıyla aynı şekilde tekrar deniyor, liste açılmıyordu. Eski regresyon testlerinde tablo çizimi taklit edildiği için bu sorun görünmüyordu.

Yeni loading-shape.test.cjs gerçek metrik, takip, WhatsApp bağlantısı ve tablo çizim fonksiyonlarıyla hatayı gösterdi; düzeltmeden sonra geçti. Sunucu ve istemci metin alanlarını normalleştiriyor. Başarılı ağ yanıtından sonraki görüntüleme hataları ayrı ele alınıyor; aynı hatada arka plan ağ döngüsü başlamıyor. Gerçek ağ hatalarında sessiz tekrar devam ediyor. loadedRecordsKey yalnızca görünüm başarıyla hazırlandıktan sonra değiştiriliyor.

Ek olarak 15 sütundan az (ör. A:N, 14 sütun) olan müşteri sayfalarında aralık taşması önlendi. Ekim/EKİM/EKIM gibi Türkçe harf farklılıkları ve ay adındaki ayraçlar sayfa eşleşmesinde normalize ediliyor. Temel müşteri sütunları olmayan sayfalar başarılı boş liste gibi gösterilmiyor.

Testler: node loading-shape.test.cjs; node regression.test.cjs; node records-cache.test.cjs; node sync-queue.test.cjs. Sayısal hücreler, checkbox, 14 sütun, Türkçe ay adı, önbellekten giriş ve görüntüleme hatasının sonsuz ağ döngüsüne dönüşmemesi doğrulandı. Gölcük canlı tablosu bu turda okunmadı/değiştirilmedi; o şubedeki gerçek hatanın aynı olduğuna dair canlı ölçüm yoktur. HTML ve code.gs birlikte yayınlanmalı, açık panel sekmeleri yenilenmelidir.

## 22.10.2026 — Tek müşteri altında yönlendirme ve satış geçmişi

Aynı telefon numarasının seçili şube ve ay içindeki yönlendirmeleri listede bir müşteri olarak gösterilir. 0/+90, boşluk ve ayraç farkları mevcut telefon eşleştirmesiyle birleştirilir. Sunucu, seçtiği aktif kaydın yanında tüm yönlendirmelerin tarih, ürün, müşteri no, görüşme sonucu, not ve satış tutarını gönderir. Eski aranmamış kaydı seçme önceliği korunur; yeni yönlendirmeye geçmiş satış sonucu veya notu otomatik kopyalanmaz.

Listede yönlendirme sayısı, geçmişi açma bağlantısı ve önceki satış uyarısı bulunur. Düzenleme penceresinin başındaki Müşteri Geçmişi alanı ayın tüm kayıtlarını gösterir ve düzenlenen yönlendirmeyi işaretler. Kaydet, formda işaretlenen satırı günceller; diğer satışlar/geçmiş kayıtlar değişmez. Geçmiş başka aylara veya şubelere otomatik uzanmaz.

Satış sütunu ve aylık ciro aynı müşterinin ayrı satış satırlarını birer kez toplar. Eşit tutarlı iki ayrı satış ayrı sayılır. Dönüşüm oranı geçmişte aranmış/satış yapılmış tekil müşterilerden hesaplanır; yeni yönlendirme bu müşteriyi geçmiş satış filtresinden düşürmez. Arama kutusu geçmiş ürün, müşteri no ve notları da tarar. Bekleyen kayıtlar geçmiş satırlarına da uygulanır; eşitleme doğrulaması aktif satır değişse bile geçmişteki kaydı denetler.

Önbellek anahtarı yeni geçmiş alanlarını içerecek biçimde yenilendi. Aynı Sheets okuması kullanılır; geçmiş için ek ağ/Sheets çağrısı yapılmaz. Yeni P sütunu veya satış kimliği yazılmaz.

Yerel testler: node customer-history.test.cjs, node loading-shape.test.cjs, node regression.test.cjs, node records-cache.test.cjs, node sync-queue.test.cjs. Beş yönlendirme/tek müşteri, farklı telefon yazımları, eski satış/notların görünmesi, iki satışta mükerrer toplam oluşmaması, yalnızca aktif satırın düzenlenmesi ve geçmiş satırdaki arka plan eşitlemesi doğrulandı. Canlı veri değişikliği veya dağıtım yapılmadı. HTML ve code.gs birlikte yeni Apps Script sürümüyle yayınlanmalıdır.

## 30.10.2026 — Satış sonucunda otomatik onay ve zorunlu tutar

Görüşme sonucu Satışa Döndü seçildiğinde satış onayı otomatik Evet olur ve değiştirilemez. Tutar alanı hemen açılır, zorunlu işaretlenir ve sıfırdan büyük değer ister. Müşteri no zorunluluğu korunur. Başka görüşme sonucuna geçildiğinde tutar temizlenir ve satışa ait zorunluluklar kaldırılır. Eski Hayır onaylı satış kaydı düzenlemeye açıldığında da aynı kural uygulanır.

Kaydet kontrolü yalnızca onay alanına güvenmez; satış sonucunda onayı Evet olarak belirler. Sunucu da Sheets'e yazmadan önce pozitif tutar ve müşteri no kontrolü yapar; geçerli satışta arandı/Satışa Döndü/Evet değerlerini birlikte yazar. Böylece eski arayüzden gönderilen boş tutarlı satışlar da reddedilir. Meşgule attı/açmadı gibi notların aranmadı kuralı korunur.

Beş yerel test dosyası başarılı. Yeni senaryolar gerçek form gönderiminde boş, sıfır, negatif ve sonsuz tutarın yazma kuyruğuna alınmamasını; geçerli ondalık tutar ile Evet gönderilmesini; sunucu doğrulaması geçmeden setValues yapılmamasını kapsar. Canlı veri değiştirilmedi ve dağıtım yapılmadı. HTML ile code.gs birlikte yeni sürümle yayınlanmalıdır.

## 30.10.2026 — Mükerrer satış kararı ve Müşteri Ekle adı

Kayıt Düzenle penceresinin kaydırma konumu her açılışta en üste alınır. Önce Müşteri Geçmişi görünür; önceki açılışta aşağıda kalınmış olsa bile düzenleme alanları için kullanıcı aşağı kaydırır. Bu görünüm değişikliği HTML dosyasındadır.

Paneldeki + Satış Ekle düğmesi ve ekleme penceresinin başlığı Müşteri Ekle olarak değiştirildi. Formun zorunlu satış alanları ve yeni satır ekleme davranışı korunur.

Hem kayıt düzenleme hem Müşteri Ekle formunda seçili şubenin aynı ayında aynı telefon veya müşteri no ve aynı tutarlı başka satış bulunursa müşteri, önceki satış tarihi ve tutarıyla uyarı gösterilir. Kullanıcı “Aynı satış, vazgeç” veya “Yeni satış, devam et” seçer. Vazgeçmek yeni yazma yapmaz ve form değerlerini silmez. Önceden kaydedilmiş bir satışın tutar/müşteri kimliği değişmeden notunu düzeltmek yeni satış gibi değerlendirilmez. Tutar kuruş cinsinden karşılaştırılır; farklı numara yazımları normalize edilir.

Sunucu kayıt öncesinde aynı ay sayfasını kontrol eder. Ekleme ve işlem kimlikli güncellemede bu kontrol mevcut ScriptLock altında yapılır. Onay, müşteri/tutar ve eşleşen satırlara bağlıdır; müşteri, tutar veya eşleşmeler değişirse tekrar onay gerekir. Düzenlenen satır kendisiyle karşılaştırılmaz. Ekleme formunda başka bir ay seçildiğinde de o ay sunucuda kontrol edilir. Mükerrer uyarısı işlem tamamlandı olarak saklanmaz; kullanıcı onayından sonra aynı işlem kimliğiyle devam edilir. Arka plan güncellemesi sırasında bulunan mükerrer kayıt otomatik tekrar döngüsüne girmez; karar bekler, vazgeçilirse bekleyen değişiklik kaldırılır ve gerçek liste yenilenir. Onaylı satışta yanıt kaybolursa mevcut işlem kimliği korumaları aynı satışı ikinci kez eklemeyi önler.

Altı yerel test dosyası başarılı: node duplicate-sale.test.cjs ve önceki beş regresyon dosyası. Testler her iki formdaki uyarı/iptal/onay, farklı ay için sunucu kontrolü, güncel tabloda bulunan mükerrer, değişen onay kapsamı, arka plan kararı ve aynı işlem kimliğiyle yeniden denemeyi kapsar. Canlı müşteri verisi değiştirilmedi, dağıtım yapılmadı. HTML ve code.gs birlikte yeni sürümle yayınlanmalıdır.

## 30.10.2026 — Müşteri geçmişi görünümü

Geçmiş alanında aktif yönlendirme pembe, satış kayıtları yeşil kenarlık ve metin etiketleriyle ayrılır. Arandı/aranmadı, olumsuz sonuç ve takip sonuçları farklı renk/ikonlarla gösterilir; anlam yalnızca renge bağlı değildir. Tarih-saat, ürün, müşteri no ve görüşme notu görsel olarak ayrıştırıldı. Satış özeti ayrı alanda gösterilir. Geçmiş satışlarda tutar eksikse sıfır lira yazmak yerine amber renkli Tutar girilmemiş etiketi gösterilir; veri ve hesaplama değiştirilmez.

Geçmiş içindeki ikinci kaydırma alanı kaldırıldı; zaman çizelgesi pencerenin ana kaydırmasıyla okunur. Dar ekranlar için taşmayı önleyen metin kırılması ve özet yerleşimi eklendi. Düzenlenecek kayıt metin/ikon ile ayrıca işaretlenir. Güncelleme yalnızca index (40).html dosyasındadır.

Kayıt geçmişi, karma hücre tipleri, mükerrer satış ve genel regresyon testleri başarılı. Yerel tarayıcı önizlemesi localhost bağlantı zaman aşımı ve dosya protokolü erişim kısıtı nedeniyle görüntülenemedi; masaüstü/mobil ekran görüntüsüyle görsel doğrulama tamamlanmadı. Canlı dağıtım yapılmadı.

## 30.10.2026 — Mobil ve masaüstü kayıt düzenleme düzeni

Kayıt Düzenle penceresi masaüstünde 900 px genişliğe kadar, ekran yüksekliğine bağlı sınırlı boyutta açılır. Başlık ve alt işlemler küçülmez ve içeriğin üzerine binmez; yalnızca orta alan kaydırılır. Orta alana min-height:0 ve overflow-anchor:none uygulanır. Açılışta başlık preventScroll ile odaklanır, iç alanın dikey/yatay kaydırması sıfırlanır.

640 px ve altında pencere tam ekran ve dinamik viewport yüksekliğindedir; başlık ve alt işlem alanı cihaz güvenli alanlarını dikkate alır. Kaydet/Vazgeç yan yana, en az 48 px dokunma yüksekliğindedir. Tablet ve kısa yatay ekranlar için ayrı boyutlandırma bulunur. Şube/tarih bilgisi dar ekranda tek sütuna geçer. Kullanıcının sayfayı yakınlaştırmasına izin verilir.

Geçmiş ürünleri 16–17 px, notlar 15 px, yardımcı metinler 12–13 px, form girdileri 16 px olarak düzenlendi. Dar ekranda tarih ve aktif kayıt etiketi alt alta gelir. Uzun metin, tutar ve müşteri numaraları satır kırabilir. Formdaki küçük alan başlıkları, zorunluluk etiketleri ve hızlı notlar büyütüldü. Azaltılmış hareket tercihi desteklenir.

Yerel customer-history, duplicate-sale, loading-shape ve regression testleri başarılı. Bunlar kayıt akışını ve JavaScript davranışını doğrular; gerçek mobil/masaüstü tarayıcı ölçümü veya ekran görüntüsüyle bu düzen bu turda doğrulanmadı. Değişiklik yalnızca HTML dosyasındadır; code.gs bu turda değiştirilmedi. Canlı dağıtım yapılmadı.

## 30.10.2026 — Mobil alt logo boşluğu ve panel kartları

1024 px ve altındaki ekranlarda --mobile-overlay-clearance:76px ayrılır. Kayıt Düzenle alt buton alanı bu boşluğu cihazın safe-area-inset-bottom değerine ekler; Kaydet/Vazgeç alt sağda görünen logoların üstünde konumlanır. Aynı boşluk Müşteri Ekle, mükerrer uyarısı ve ana panelin sonuna da uygulanır. Dış barındırma katmanındaki logolar gizlenmez veya değiştirilmez; gözlenen logo boyutuna göre içeride boşluk ayrılır. Farklı boyutta dış kaplama varsa bu tek değişken ayarlanabilir.

Mobil müşteri kartında ad/avatar satırı tam genişlik ve sola hizalıdır; gereksiz Müşteri ve İşlem başlıkları kaldırılır. Düzenle tam genişlik ve en az 48 px yüksekliğindedir. Telefon/WhatsApp eylemleri 44 px, metin ve durum alanları esnek satır kırmalı hale getirildi. Sayfalama dar ekranda üç sütunda taşmadan yerleşir. Boş/yükleniyor satırlarının hizası korunur.

Filtreler mobilde iki sütun, çok dar ekranlarda tarih/durum tek sütun olacak şekilde düzenlendi. Arama ve Müşteri Ekle tam genişliktedir. Tablet/masaüstü filtreleri ayrı ızgaralar kullanır. Liste başlığı mobilde görünürdür. Günlük hedef tek geniş kart, ciro/dönüşüm dar ekranda yan yana gösterilir. Takip/eksik bilgi uyarıları daha kompakt bir ızgaraya alındı, sürekli titreşim/nabız animasyonları kaldırıldı.

Yerel regression, customer-history, duplicate-sale ve loading-shape testleri başarılı. Kontroller iş akışını doğrular; canlı barındırma logosuyla tıklama ve gerçek cihaz görünümü bu turda ölçülmedi. Yalnızca index (40).html güncellenmelidir; code.gs değişmedi. Yeni HTML sürümünü yayınlayıp eski sekmeleri yenileyin.

## Yeni tekrar arama kuralı — Q sütunuyla 48 saat takip

Bu kural önceki “ulaşılamama notunda hemen Aranmadı” davranışının yerini alır. Arandı seçiliyken açmadı/açmıyor/meşgule attı/cevap vermiyor/cevap vermedi gibi notlarda durum Arandı kalır; görüşme sonucu Tekrar Aranacak olur. Satış onayı Hayır ve tutar boş belirlenir. Formda not yazarken ve kaydederken, sunucuda da yazmadan önce aynı kural çalışır. Kullanıcının açıkça Aranmadı seçtiği durum zorla Arandı yapılmaz. Gerçek satış ekleme formunda ulaşılamama notuyla satış girişi reddedilir.

Q sütunu Son Güncelleme içindir. Panelden yeni kayıt, satış ekleme ve müşteri düzenleme işlemlerinde Türkiye saatiyle gg.aa.yyyy ss:dd:sn metni yazılır. A'daki yönlendirme tarihi ve P sütunu değiştirilmez. Aynı işlem kimliğiyle tekrar gelen tamamlanmış istek Q saatini yenilemez. Satış eklemede yanıt kaybı sonrası uzlaşma, mevcut Q varsa onu korur. Liste ve müşteri geçmişi Q bilgisini gösterir; günlük arama ölçümü son işlem tarihinden yararlanır. Önbellek ad alanı yeni alan için yenilendi.

setupCallbackFollowUp_ bir kez çalıştırıldığında runCallbackFollowUp_ için 10 dakikalık Apps Script zaman tetikleyicisi kurar. Her turda iki şube, güncel/önceki aylar ve panelden tekrar arama için güncellenmiş eski aylar kontrol edilir. 13 şubenin normal turu yaklaşık 70 dakikadır. 48 saat güncellenmemiş Arandı/Tekrar Aranacak/ulaşılamama notu olan ve satış onayı Evet olmayan satırın sadece C hücresi Aranmadı olur. J'deki sonuç, K'daki not ve Q'daki son personel işlem saati korunur. Q boş eski adayda önce başlangıç saati yazılır; hatalı/gelecek Q otomatik dönüşe yol açmaz.

İlk okuma kilitsizdir; değişiklik gerekince kısa ScriptLock altında satırlar yeniden okunur. Bu sırada yeni personel güncellemesi yapılmışsa satır otomatik değiştirilmez. İlgili önbellek işlem öncesi/sonrası geçersizleştirilir. Liste açılışında ek şube taraması yapılmaz. Doğrudan Sheets'te elle yapılan hücre değişikliği Q'yu otomatik yenilemez; bu sürüm panel işlemlerini takip eder.

Yedi yerel test dosyası başarılı. callback-followup.test.cjs gerçek form olayları, dil varyantları, Q yazımı/P koruması, işlem kimliğinde tarih sabitliği, 48 saat sınırı, boş Q, satış koruması, eşzamanlılık, tekil tetikleyici kurulumu ve şube/ay rotasyonunu doğrular. HTML ve code.gs birlikte yayınlanmalı ve kurulum fonksiyonu proje sahibi tarafından bir kez çalıştırılmalıdır. Canlı veriye yazılmadı, canlı tetikleyici kurulmadı ve dağıtım yapılmadı.

## Kurulum menüsü ve takip durumlarının sınırı

Apps Script fonksiyon menüsünde özel setupCallbackFollowUp_ görünmediği için, menüden seçilebilen setupCallbackFollowUp giriş fonksiyonu eklendi. Bu giriş aktif/effective Google hesaplarının boş olmamasını ve eşleşmesini kontrol ederek özel kurulumu çağırır; anonim veya farklı hesaplı web uygulaması çağrısını reddeder. Kurulum menüsünde seçilecek isim sonunda alt çizgi olmayan setupCallbackFollowUp'tır. Aynı hesaptaki tetikleyici çoğaltılmaz.

Son kullanıcı düzeltmesiyle 48 saatlik otomatik takip sadece Arandı durumundaki Tekrar Aranacak ve Müşteri Mağazaya Gelecek sonuçlarına uygulanır. Tekrar Aranacak elle de seçilmiş olabilir; notta ulaşılamama anahtar sözcüğü aranmaz. Bu iki sonuçta yeni kaydetme süreyi yeniler. Satışa Döndü/Bilgi verildi, olumsuz ve diğer sonuçlar zaman aşımıyla Aranmadı yapılmaz. Q tüm kayıtlar için son güncelleme bilgisini tutar; takip sayacı olarak sadece bu iki sonuçta değerlendirilir. Ulaşılamama notunun Tekrar Aranacak yapması korunur.

callback-followup, regression, loading-shape ve customer-history yerel testleri geçti. Mağazaya gelecek, elle tekrar aranacak, yeni güncelleme, olumsuz/satış koruması ve yetkisiz kurulum senaryoları doğrulandı. HTML ve code.gs güncellenmeli; canlı tetikleyici bu çalışma içinde kurulmadı.

## Aranmadı müşteri bildirimi

Paneldeki takip süresi doldu bildirimi, seçili şube ve ayın Aranmadı müşteri sayısını gösteren bildirimle değiştirildi. Aynı numaranın tekrarlanan yönlendirmeleri tekil müşteri olarak sayılır. Durumu boş kayıtlar, tablodaki mevcut Aranmadı gösterimiyle tutarlı olarak aynı sayıya/filtreye dahildir. Arandı durumundaki Tekrar Aranacak veya satış kayıtları bu sayıya dahil değildir. Otomatik 48 saat kontrolünün sunucu davranışı değiştirilmedi.

Bildirim belirgin sayaç, pembe vurgu çizgisi, okunaklı başlık ve Listele düğmesinden oluşur. Mobilde düğme tam genişliğe geçer; sürekli animasyon yoktur. Listele, eski arama/özel filtreleri temizler, sayfayı bire alır, standart Aranmadı filtresini seçer ve müşteri listesine kaydırır. Kullanıcı sonrasında başka durum seçerse normal filtreleme devam eder. Aramalar kaydedildikçe sayaç güncellenir; hiç Aranmadı müşteri yoksa bildirim gizlenir.

customer-history testine gerçek filtreleme/tekil sayım/boş durum/başka filtreye geçiş/sıfırda gizleme senaryoları eklendi. customer-history, callback-followup, loading-shape, duplicate-sale ve regression yerel testleri başarılı. Bu sürümde yalnızca HTML güncellenip yayınlanmalıdır; canlı dağıtım ve gerçek cihazda görsel doğrulama yapılmadı.

## 02.11.2026 — Müşteri Ekle kayıt yanıtı ve otomatik yeniden deneme

Müşteri Ekle formundaki genel “Yanıt doğrulanamadı” mesajı kaldırıldı. Geçici bağlantı/yanıt sorunlarında aynı işlem kimliğiyle 5–60 saniyelik aralıklarla otomatik tekrar denenir. Form penceresi kapatılabilir; panel açık kaldığı sürece işlem sürer. Mükerrer satış onayı ve kalıcı izin/depolama/satır çakışması hatalarında otomatik tekrar durur. Yazma başlamış olabilecek kalıcı hatalarda kimlik korunur; sorun giderildikten sonra Kaydet aynı işlemi kontrol eder.

Sheets'in A sütunundaki tarihi Date nesnesi olarak döndürmesi, yanıt kaybından sonra kayıt karşılaştırmasını bozabiliyordu. Tarih karşılaştırması normalize edildi; yeni eklenen satırlarda tarih metin biçiminde yazılır. Yanıtı kaybolmuş kayıt yeni satır eklenmeden tamamlanır. P sütununa işlem kimliği yazılmaz; Q saati korunur. Sunucudaki gerçek hata nedeni Apps Script yürütme günlüğüne yazılır; kalıcı izin/depolama sorunları artık geçici bağlantı sorunu gibi sonsuza dek denenmez.

add-customer.test.cjs; Date dönüşümü, yanıt kaybı sonrası tek satır, P/Q koruması, izin/depolama/çakışma ayrımı, otomatik yeniden deneme, pencere kapalıyken devam, işlem kimliğinin korunması ve kalıcı hatada durma senaryolarını kapsar. Canlı hatanın yürütme günlüğüne erişilmedi; bu çalışma yerel kod ve testler üzerindedir. code.gs ile index (40).html birlikte yeni Apps Script sürümü olarak yayınlanmalıdır. Canlı dağıtım yapılmadı.

## 02.11.2026 — Süre dolunca otomatik Aranmadı yapma iptal edildi

Kullanıcının son kararıyla önceki 48 saatlik otomatik dönüş kuralı kaldırıldı. Tekrar Aranacak ve Müşteri Mağazaya Gelecek dahil hiçbir sonuç zaman geçtiği için Aranmadı yapılmaz. Tarama, süre sabiti ve eski ayları takip için kaydetme kaldırıldı. Q sütunu son personel güncellemesini tutmaya devam eder; açmadı/meşgule attı notlarında Arandı korunup görüşme sonucu Tekrar Aranacak yapılması değişmedi.

Eski runCallbackFollowUp_ girişinin uyumlu bir kaldırma işlevi olarak kalması, daha önce kurulmuş tetikleyicinin yeni kodla müşteri durumunu değiştirmesini önler. Bu işlev tablo okumaz/yazmaz; yalnızca kendisine ait eski takip tetikleyicilerini siler. setupCallbackFollowUp eski adı da korunur ama artık yeni tetikleyici kurmaz, mevcut takip tetikleyicilerini kaldırır. Diğer tetikleyiciler korunur. Önceden otomatik değiştirilmiş kayıtlar geri çevrilmez.

callback-followup, regression, add-customer ve customer-history yerel testleri başarılı. Bu iptal için yalnızca code.gs güncellenip kaydedilmeli ve web uygulamasının yeni sürümü dağıtılmalıdır. Önceki Müşteri Ekle düzeltmesi henüz yayınlanmadıysa HTML de birlikte güncellenmelidir. Canlı dağıtım veya canlı tetikleyici silme işlemi yapılmadı.

## 02.11.2026 — Formülleri koruyan kayıt yazımı ve tutar tutarlılığı

Müşteri ekleme ve düzenleme artık yalnızca A:N giriş alanlarını ve Q son güncelleme hücresini yazar. O Ciro sütunu ve P kullanıcı alanı korunur. Önceki A:O yazımı, O'da ARRAYFORMULA varsa kaydı engelleyebiliyordu; bu durum yerel formül koruma testiyle doğrulandı. Yeni müşteri satırı O/P/Q'daki yardımcı değerler yerine son dolu A:N satırından sonra seçilir. Eski 15 alanlı bekleyen işlem kayıtları da ilk 14 alan üzerinden doğrulanır; O'daki hesaplanan değer yeniden denemeyi kilitlemez.

Müşteri Ekle yeniden denemeleri tek katmanda yönetilir; her denemeden önce dört ayrı POST beklenmez. Beklerken Kaydet düğmesi Kaydediliyor olarak görünür. Sunucu izin/depolama/hücre kuralı ve bilinmeyen kalıcı yazma hatalarını geçici bağlantı hatasından ayırır. Geçici hatalar aynı kimlikle arka planda tekrar edilir; kalıcı hatalar sonsuz beklemeye dönüştürülmez. Yürütme günlüğüne başarısız aşama da eklenir. Önbellek yenileme hatası, asıl müşteri yazımını başlatmadan durdurmaz.

Sunucu ve ön yüzde para çözümleme eşitlendi: 73.899 artık 73 bin 899; 73.899,50 ve 73,899.50 aynı tutardır. Hatalı sayılar ve sonsuz değerler toplamı bozmaz. N'de açıkça sıfır varsa O'daki eski değere dönülmez; N boşsa eski O kayıtları okunabilir. Kuruşlar gösterimde yuvarlanıp kaybolmaz; toplamlar kuruş üzerinden hesaplanır. Şube sıralamasında aynı müşterinin yalnızca son yönlendirmesini alma hatası kaldırıldı; ayrı satış satırlarının tamamı birer kez sayılır. Liste, müşteri geçmişi ve sıralama aynı tutar kurallarını kullanır. Eski tutar/sıralama önbelleklerini kullanmamak için önbellek sürümleri yenilendi.

sheet-write-metrics.test.cjs önce eski koddaki 73.899 okuma hatasını üretti; düzeltmeden sonra formüllü O koruması, doğru ekleme satırı, eski işlem uzlaşması, para biçimleri, kuruş/sıfır ve sıralama/liste/panel tutarlılığı geçti. Toplam 10 yerel test dosyası başarılı.

Canlı API'de yalnızca giriş ve İzmit/Ağustos liste okuması yapıldı; gerçek müşteri eklenmedi veya değiştirilmedi. Bu kontrolde yeni şifre reddedilirken eski şifre kabul edildi; en son yerel sunucu sürümü bu API'de henüz yayında değil. Canlı Apps Script yürütme günlüğüne erişilmediğinden ekrandaki işlemin kesin sunucu hata nedeni doğrulanamadı. code.gs ve index (40).html birlikte güncellenip mevcut /exec dağıtımı yeni sürüm olarak yayınlanmalıdır. Streamlit HTML'yi ayrıca barındırıyorsa oradaki HTML de güncellenmelidir. Canlı dağıtım yapılmadı.

## 02.11.2026 — Güncel aya doğrudan müşteri ekleme ve sade şifreler

Müşteri Ekle hedef ayını artık formdaki satış tarihi belirlemez. Sunucunun Türkiye (UTC+3) takvim ayı kullanılır: Ekim'de EKİM 2026, Kasım'da KASIM 2026. Oturumdaki şubenin yapılandırılmış dosyasına yeni satır eklenir; ay sayfası yoksa oluşturulur. Satış tarihi A sütunundaki bilgi olarak korunur. Form hedef şube/ay bilgisini gösterir; yerel mükerrer kontrolü de güncel ayı kullanır. Yanıtı kaybolmuş bir işlem ay değişince tekrar edilirse ilk ayrılan satır ve sayfada tamamlanır; başka aya ikinci kez eklenmez.

Aylık tablo bir kez A:Q olarak okunup aynı anlık görüntü mükerrer kontrolü, eski P kimliği, son giriş satırı ve Q uzlaşması için kullanılır. Q başlığı/sütun hazırlığı müşteri yazımından önce yapılır; yazımdan sonra tekrar başlık okuması yapılmaz. O ve P korunur. Bekleyen işlemler için sonraki satır ayrılır; geçici yazma hatasında başka yeni istek aynı ayrılmış satırı alamaz. Eşzamanlı veri bütünlüğü için mevcut yazma kilidi korunur. Google hizmet gecikmeleri ölçülmedi; gerçek süre garantisi verilmez.

Şifreler son kullanıcı tercihiyle şubeadı.6rakam* biçimine sadeleştirildi. Şube adı dışında yalnızca altı rastgele rakam, nokta ve yıldız kullanılır. Şifre değişikliği eski oturumları geçersiz kılar. Önceki karmaşık şifreler için hazırlanmış mesajlar artık bu yerel sürümle uyuşmaz; yeni şifreler dağıtımdan sonra gönderilmelidir.

monthly-add.test.cjs gerçek takvim yardımcısını sabit saatle sınar: Türkiye'de ay sınırı, eski tarihli satışın güncel aya eklenmesi, doğru şube, eksik ay oluşturma, tek toplu okuma, ayrı satır ayırma ve tekrarın tek satırda tamamlanması. Toplam 11 yerel test dosyası geçti.

Bu turdaki salt okunur canlı giriş kontrolünde önceki karmaşık şifre kabul edildi, eski kolay şifre reddedildi; bir önceki şifre güncellemesinin yayına alındığı görüldü. Bu turda oluşturulan sade şifreler ve güncel ay/yazım değişiklikleri canlıya dağıtılmadı. Canlı hata günlüğüne Computer Use ile bakma girişimi, aracın Windows'ta tarayıcı URL'sini güvenilir doğrulayamaması nedeniyle durdu; hiçbir UI değişikliği veya gerçek müşteri yazımı yapılmadı. Kesin canlı yazma hatası doğrulanmış değildir. code.gs ile index (40).html birlikte güncellenmeli, Apps Script mevcut dağıtımında Yeni sürüm seçilmeli ve Streamlit'in HTML kopyası da yenilenmelidir.

## 02.11.2026 — Canlı reserve hatası ve Müşteri Ekle mükerrer kontrolünün kaldırılması

Canlı API'de sade şifre ile İzmit girişi başarılıydı; Kasım listesinde ekrandaki test kaydı yoktu. Kullanıcının ekrandaki aynı test bilgileri, sale-support-20261102-1053 işlem kimliğiyle API'ye gönderildi. Yaklaşık 2,7 saniyede HTTP 200 içinde status:error, code:SALE_RETRY, stage:reserve, operationPending:false alındı. Bu aşama yeni satırı yazmadan önceki Script Properties setProperty çağrısıdır. Kesin Google istisna metni yanıtta verilmedi; yalnızca başarısız aşama doğrudan doğrulandı. Bu denemede müşteri satırı eklenmedi.

Son kullanıcı isteğiyle Müşteri Ekle'nin hem ön yüz hem sunucu tarafındaki müşteri/telefon/tutar mükerrer kontrolü kaldırıldı. Her yeni Kaydet işlemi, oturumdaki şubenin Türkiye takvimindeki güncel ay sayfasına yeni satış satırı ekler. Kayıt Düzenle'nin mevcut mükerrer satış kararı bu kapsamda değiştirilmedi.

Yeni ekleme isteği sale2- kimliği kullanır; Script Properties işlem durumu veya sonraki satır sayacı yazılmaz. Bu deponun tüm metotları hata verse bile yeni kayıt yazılabilir. Aynı HTTP isteğinin otomatik tekrarını tanımak için, satıra PROJECT görünürlüklü DeveloperMetadata alındısı bağlanır. Alındı müşteri hücrelerinde görünmez; O/P değiştirilmez, yeni bir işlem sayfası oluşturulmaz. Önceki sürümden kalmış sale- istekleri için yalnızca eski alındı okunur; eski depoya yazılmaz. Eski tamamlanmış alındı ve yarım kalan satırların uzlaşması korunur. Boş ama başka isteğe ayrılmış satıra yazılmaz. Ay değişiminde tekrar, ilk işlemin sayfasında kalır.

test-support/sale-metadata.cjs belgelenmiş Spreadsheet/Range/DeveloperMetadata arayüzlerini taklit eder. add-customer testinde tüm Properties Service erişimleri istisna verecek şekilde kapatılır; panelRequest ile yetkili yeni ekleme yine başarıyla gerçek test satırını yazar ve aynı HTTP tekrarında ikinci satır oluşturmaz. duplicate-sale testi, Müşteri Ekle'de aynı müşteri/tutarın uyarısız yeni satış olduğunu; edit akışında uyarının devam ettiğini doğrular. Toplam 11 test dosyası yeni akışla başarılı.

Bu düzeltme henüz canlıya dağıtılmadı. Güncel code.gs ve index (40).html birlikte yayınlanmalıdır. Canlıdaki başarısız reserve yanıtı yeni kodun başarılı canlı yazımı olarak raporlanmamalıdır.

## Son kontrol — Sheets'ten doğrudan doğrulama ve başarı alındısı

Sonraki kullanıcı isteği doğrultusunda canlı projeyi düzenleme/dağıtma yapılmadı. Sabit destek işlem kimlikleriyle, kullanıcının önceki ekranındaki test verileriyle API kontrolü sürdürüldü. Eski sale-support-20261102-1053 için success/rowIndex:23 döndü; Google Drive bağlantısından okunan A23:Q23'te yalnızca Q doluydu. Bu, completed alındısına bakarak satırı okumadan başarı dönmenin hatalı olduğunu gösterdi; satırın kim tarafından/neden boşaltıldığı belirlenmedi.

sale2-support-20261102-1053 isteği yaklaşık 5 saniyede success/rowIndex:24 döndü. Doğrudan Sheets A24:Q24 okumasında ekranın test kaydı, arandı/Satışa Döndü/Evet ve 123213 tutarı doğrulandı; P boştu. İlk fresh liste okuması 19 müşteri/0 tutar döndürdü. Sonraki okumada 24. satır listeye geldi, müşteri sayısı 20 ve toplam 123213 oldu. İlk okumanın gecikmesinin kesin nedeni belirlenmedi. Test tutarı gerçek satış değildir; veri kullanıcının önceki test ekranıyla aynıdır. Başka gerçek müşteri düzenlenmedi veya silinmedi.

Yerel code.gs'de completed alındısı için gerçek müşteri satırı/kimlik kontrolü eklendi. Satır boşsa success dönmez; operationPending:false ile form bilgileri korunarak yeni işlem yapılmasına izin verir. Başka müşteri kimliğine dönüşmüş satır değiştirilmez. Yeni ve yarım kalan yazımlar flush sonrası A:N ve Q geri okunarak doğrulanır; doğrulanamıyorsa tamamlandı işareti konulmaz ve aynı işlem tekrar kontrol edilir. Müşteri satırı doğrulandıktan sonra yalnızca teknik tamamlandı işaretinin yazılamaması başarısız kayıt olarak gösterilmez.

add-customer testine boşaltılmış tamamlandı satırı ve sessizce uygulanmamış setValues senaryoları eklendi; önce eski kodda başarısız oldukları görüldü, düzeltmeden sonra geçti. Önceki 10 test dosyası da çalıştırıldı; monthly-add'de tek satırlık doğrulama okumasını toplu ay okumasından ayıran ölçüm düzeltildikten sonra geçti. Toplam 11 test başarılı. Bu son sunucu değişiklikleri canlıya dağıtılmadı; kullanıcıya code.gs verilir.
