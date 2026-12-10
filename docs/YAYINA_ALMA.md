# Güncel sürümü yayınlama

Son doğrulama düzeltmesi: addSale_ artık müşteri satırını ve Q bilgisini Sheets'ten geri okuyup doğrulamadan success dönmez. Önceki completed alındısının işaret ettiği satır boşsa sahte başarı dönmez; kullanıcı formdaki bilgileri kaybetmeden yeni Kaydet işlemi yapabilir. Satır başka müşteriye aitse değiştirilmez. Gerçek satır doğrulanmışsa yalnızca teknik alındı işaretinin güncellenememesi kayıt hatasına dönüşmez. Bu değişiklik için code.gs yeterlidir; canlı proje bu turda değiştirilmedi.

02.11.2026 son canlı kontrol: Ekrandaki test verilerinin sabit sale2-support-20261102-1053 kimliğiyle gönderimi başarıyla KASIM 2026 satır 24'e yazıldı. Google Drive bağlantısından doğrudan A24:Q24 okundu; Arandı / Satışa Döndü / Evet ve 123213 tutarı doğrulandı. İlk liste okuması kaydı göstermedi; sonraki fresh API okuması 20 müşteri ve 123213 toplamıyla aynı satırı getirdi. Bu test gerçek satış değildir. Eski sale-support-20261102-1053 alındısı ise satır 23 için success döndürdüğü halde o satırda yalnızca Q doluydu; yeni kod bu tür eksik müşteri satırına başarı dönmez. İstemcide kalan son genel hata mesajının gerçek diagnostic ayrıntısı bu turda alınamadı.

En son karar ve düzeltme: Müşteri Ekle'de müşteri/telefon/tutar mükerrer kontrolü kaldırıldı; her yeni Kaydet işlemi mevcut şubenin güncel ay sayfasına yeni bir satış satırı ekler. Canlı istekte `SALE_RETRY`, `stage: reserve` alındı: işlem, müşteri satırını yazmadan önce Script Properties işlem alındısını yazarken duruyordu. Yeni kayıtlar bu depoya yazmaz; ağ tekrarının aynı işlemi ikinci kez eklememesi satıra ait görünmeyen DeveloperMetadata alındısıyla sağlanır. P sütununa kimlik yazılmaz, ek bir görünür işlem sayfası oluşturulmaz. `code.gs` ve `index (40).html` birlikte yayınlanmalıdır; yeni HTML `sale2-` işlem kimliği kullanır. Kayıt Düzenle'nin mevcut mükerrer satış uyarısı korunur.

Son istek: Müşteri Ekle yeni kaydı, oturum açılan şubenin işlemin yapıldığı Türkiye takvim ayına ekler. Örneğin Kasım 2026'da İzmit girişi `KASIM 2026` sayfasına yeni satır yazar; formdaki eski satış tarihi hedef ayı değiştirmez. Ay yoksa oluşturulur. `code.gs` ve HTML birlikte yenilenmelidir. Kayıt eklemede aylık tablo tek kez okunur; arada kalan denemeler ayrı satır ayırır ve aynı işlem ikinci satır oluşturmaz.

Son kayıt/tutar düzeltmesi: `code.gs` ile `index (40).html` birlikte güncellenmelidir. A:N ve Q yazılır; hesaplanan O Ciro ve P alanı korunur. Şube sıralaması tüm ayrı satış satırlarını sayar, Türkçe/uluslararası tutarlar aynı çözülür ve kuruşlar korunur. Streamlit kendi HTML kopyasını gösteriyorsa bu kopyayı da yeni HTML ile değiştirin; yalnızca Apps Script HTML'sini değiştirmek ayrı Streamlit kopyasını güncellemez. 02.11.2026 salt okunur API kontrolünde yeni şifre henüz geçerli değildi; eski dağıtım cevap veriyordu. Yeni sürüm dağıtılmadan düzeltmeler canlıya yansımaz.

02.11.2026 son şifre kararı: 13 şubenin şifresi `şubeadı.6rakam*` biçimine sadeleştirildi; şube adı dışında yalnızca rakam, nokta ve yıldız kullanılır. Şifreler yalnızca sunucu dosyasındadır. `code.gs` kaydedilip mevcut web uygulamasına yeni sürüm olarak dağıtıldıktan sonra yeni şifreler geçerli olur. Şifre değişiklikleri eski açık oturumları geçersiz kılar. Şubelere hazırlanacak mesajlar dağıtım tamamlandıktan sonra gönderilmelidir.

02.11.2026 Müşteri Ekle düzeltmesi: `code.gs` ve `index (40).html` birlikte güncellenip mevcut web uygulamasının yeni sürümü dağıtılmalıdır. Geçici kayıt/yanıt sorunları aynı işlem kimliğiyle otomatik tekrar edilir; Date biçimine dönmüş Sheets tarihi yüzünden kayıt kontrolü kilitlenmez. Panel açıkken Müşteri Ekle penceresini kapatmak arka plan denemesini durdurmaz. Sayfayı tamamen kapatma/yenileme sonrası bekleyen işlemi sürdürme bu sürüme dahil değildir. Kalıcı tablo izni/koruma ve depolama hatalarının ayrıntısı Apps Script yürütme günlüğünden kontrol edilebilir. Canlı dağıtım bu çalışma içinde yapılmadı.

02.11.2026 son karar: 1–2 gün işlem yapılmayınca Aranmadı durumuna otomatik dönüş kaldırıldı. Tekrar Aranacak ve Müşteri Mağazaya Gelecek dahil hiçbir sonuç süre nedeniyle değiştirilmez. Q sütunu son personel güncelleme bilgisini tutmaya devam eder. Açmadı/meşgule attı/cevap vermiyor notlarının görüşme sonucunu Tekrar Aranacak yapması korunur.

1. Mevcut Google Apps Script projesinde sunucu dosyasını bu klasördeki `code.gs` içeriğiyle değiştirin.
2. Apps Script'te + > HTML ile `index` adlı HTML dosyası oluşturun (varsa güncelleyin). Bu klasördeki `index (40).html` dosyasının tamamını içine yapıştırın. Apps Script dosya adı tam olarak `index.html` görünmeli.
3. Kaydedin. Yeni takip tetikleyicisi kurmayın. Önceden kurulmuş `runCallbackFollowUp_`, yeni kod kaydedildiğinde artık hiçbir tabloyu okumaz/değiştirmez ve sonraki çalışmasında kendi hesabına ait eski takip tetikleyicilerini kaldırır. Hemen temizlemek için proje sahibi hesabıyla `setupCallbackFollowUp` çalıştırılabilir; bu eski isim artık sadece kaldırma işlemi yapar. Diğer tetikleyicilere dokunmaz.
4. Dağıt > Dağıtımları yönet > mevcut web uygulamasını düzenle > Yeni sürüm > Dağıt adımlarını uygulayın. Mevcut çalışma kimliği ve erişim ayarlarını koruyun.
5. Dağıtımın `/exec` adresini açın; eski açık sekmeleri yenileyin. Tekrar aranacak bir kayıtta Q sütununun Son Güncelleme bilgisini aldığını doğrulayın. Eski Aranmadı kayıtları kendiliğinden Arandı yapılmaz.
6. Girişten sonra aynı ayda birden fazla yönlendirmesi olan müşterinin tek satırda göründüğünü ve geçmiş satış/notlarının korunduğunu kontrol edin.
7. Satışa Döndü seçildiğinde onay otomatik Evet olmalı; boş/sıfır tutar kaydedilememelidir. Aynı müşteri/ay/tutarda başka satış varsa her iki formda mükerrer uyarısı görünmelidir.

## Kaldırılan otomatik tekrar arama kontrolü

Süre dolduğu için durum değiştiren tarama ve eski ayları takip kaydı oluşturma kaldırıldı. Önceden otomatik Aranmadı yapılmış satırlar topluca geri çevrilmez; yeni kod gelecekteki otomatik değişimleri durdurur. Elle Aranmadı seçme ve Aranmadı müşteri bildirimi devam eder.

Bu iptal için yalnızca `code.gs` değişti. Bir önceki Müşteri Ekle düzeltmesi henüz yayınlanmadıysa HTML de birlikte güncellenmelidir. Q tüm panel kaydetme/yeni kayıt işlemlerinde son güncelleme bilgisidir; artık otomatik dönüş sayacı olarak kullanılmaz. Doğrudan Sheets hücrelerini elle düzenlemek Q'yu kendiliğinden güncellemez.

## Neler değişti?

- Apps Script içinden açılan panel HTTP fetch yerine google.script.run kullanır. Veri çağrıları ContentService'nin ayrı yanıt yönlendirmesine ihtiyaç duymaz.
- Girişte seçili ayın listesi hazır önbellekte varsa yanıtla gelir; ikinci liste isteği yapılmaz. Önbellek yoksa panel açılırken liste arka planda yüklenir ve geçici bağlantı hatalarında tekrar denenir.
- Girişte ilk üç şube sıralaması otomatik açılır; sunucu ve tarayıcı önbelleği kullanılır.
- Üst bildirim seçili şube/ayda Aranmadı olan tekil müşterileri sayar. Listele düğmesi aramayı temizler, Aranmadı filtresini açar ve ilk sayfaya döner. Sayı sıfırsa bildirim gizlenir.
- Aynı numaranın ay içindeki önceki yönlendirmeleri ve satışları müşteri geçmişinde görünür; aylık ciro tüm ayrı satışları bir kez sayar.
- Arka plan kayıtları, sıra numarası denetimi ve yeniden deneme korumaları korunur.
- Sunucunun yardımcı fonksiyonları alt çizgiyle bitirilerek doğrudan RPC çağrısına kapatıldı. Tüm müşteri işlemleri aynı token/şube doğrulamasından geçer.

## Doğrulama durumu

`node callback-followup.test.cjs` iptal edilen kurala göre güncellendi: Q yazımı, aynı isteğin tekrarında Q'nun korunması, eski tetikleyicinin tabloya hiç erişmemesi, yalnızca kendi tetikleyicilerini kaldırması, yeniden kurulum yapmaması ve not kuralının korunması kontrol edilir. Canlı tetikleyicilere bu çalışma içinde erişilmedi.

Yeni sürüm canlıya bu çalışma içinde dağıtılmadı. Canlı hız ve Google hizmet erişilebilirliği için garanti verilmez. Önceki canlı testte Gebze/Eylül için 273 kayıt 20,6 saniyede alınmıştı; bu süre yeni sürümün performans ölçümü değildir. Sheets'in kendi okuma süresi veya Google hizmet kesintileri bu değişiklikle bütünüyle ortadan kalkmaz.

Resmi kaynak: https://developers.google.com/apps-script/guides/html/communication

Zaman tetikleyicileri: https://developers.google.com/apps-script/guides/triggers/installable#time-driven_triggers
