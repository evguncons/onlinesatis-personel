# Personel Yönlendirme Paneli

Hedef AVM şubelerinin online satış yönlendirmelerini (Instagram, WhatsApp, Facebook, web formu…) takip ettiği panel.
Sunucu Google Apps Script, veri her şubenin Google Sheets dosyası. Panel Streamlit'ten (repo kökündeki
`app (4).py` + `index.html`) ve doğrudan Apps Script `/exec` adresinden açılabilir.

```
app (4).py           Streamlit uygulaması: kökteki index.html'i tam ekran gösterir (dosya adı Streamlit ayarına bağlı, değiştirmeyin)
index.html           ÜRETİLEN dosya: son canlı dağıtımın sürüm damgalı HTML'i. Elle düzenlemeyin, src/index.html'i düzenleyin.
src/                 Apps Script'e giden kaynak (tek doğru kaynak burası)
  Code.js            sunucu: giriş, liste, güncelleme, müşteri ekleme, sıralama
  index.html         panel arayüzü (HtmlService ile /exec'ten sunulur)
  appsscript.json    Apps Script manifesti
  secrets.local.js   GİZLİ, git'e girmez: ilk kurulumda şifreleri Script Properties'e taşır
tests/               Node testleri (Apps Script ve tarayıcı taklitleriyle)
scripts/build.cjs    src → build/ ve sürüm damgası
scripts/deploy.cjs   test → build → clasp push → (isteğe bağlı) canlı dağıtım + canlı kontrol
dev/preview-server   örnek verilerle yerel önizleme (gerçek veriye dokunmaz)
docs/                eski değişiklik notları
.github/workflows/   GitHub'a push → otomatik test + dağıtım
```

## Günlük kullanım

```powershell
npm test            # tüm testler
npm run preview     # http://127.0.0.1:18732  (örnek verilerle panel)
npm run push        # Apps Script'e gönderir (HEAD). Çalışanların kullandığı /exec değişmez.
npm run deploy      # gönderir + yeni sürüm + canlı /exec'i günceller + canlı kontrol yapar
```

`main` dalına push → GitHub Actions testleri çalıştırır → geçerse Apps Script'e gönderir, canlı dağıtımı günceller
ve kökteki `index.html`'i aynı sürümle commit'ler → Streamlit bu commit'le kendini yeniler. Açık paneller en geç 5 dakika içinde **"Panelin yeni sürümü yayınlandı"**
bandını görür ve tek tıkla yeni sürüme geçer.

## Otomatik güncelleme nasıl çalışır?

1. `scripts/build.cjs`, `__APP_VERSION__` yer tutucusunu hem sunucuda hem HTML'de aynı sürüm kimliğiyle değiştirir
   (ör. `20261210-1430-a1b2c3d`).
2. `clasp push` kodu Apps Script projesine gönderir; `clasp create-version` + `update-deployment` mevcut
   `/exec` dağıtımını yeni sürüme taşır (adres değişmez).
3. Panel her 5 dakikada bir ve sekmeye geri dönüldüğünde `getAppVersion` ile sunucu sürümünü sorar; farklıysa bandı gösterir.
4. `deploy.cjs` dağıtımdan sonra canlı adrese zararsız iki istek atar (sürüm + boş şifreyle giriş) ve
   sürümün yayında, şifre ayarlarının okunabilir olduğunu doğrular.

## İlk kurulum (bir kez)

1. **Şifreleri Script Properties'e taşıma.** Şube şifreleri ve oturum tuzu artık kaynak kodda değil.
   `src/secrets.local.js` (git'e girmez) ilk yerel `npm run deploy` ile Apps Script'e gider; ilk istekte değerler
   *Proje Ayarları → Komut Dosyası Özellikleri* (`BRANCH_PASSWORDS`, `SHEET_IDS`, `SECRET_SALT`) içine yazılır.
   Canlı kontrol "giriş doğrulaması çalışıyor" derse taşıma tamamdır; sonraki dağıtımlar (GitHub dahil) bu dosyayı göndermez.
   Şifre değiştirmek için Script Properties'teki `BRANCH_PASSWORDS` JSON'unu düzenleyin (eski oturumlar kapanır).
2. **GitHub.** Repo: https://github.com/evguncons/onlinesatis-personel (public). Kodda şifre ve tablo kimliği yoktur;
   hepsi Script Properties'tedir.
3. **GitHub'dan otomatik dağıtımı açma.** `%USERPROFILE%\.clasprc.json` dosyasının içeriğini repo ayarlarında
   *Settings → Secrets and variables → Actions → New repository secret* ile `CLASPRC_JSON` adıyla ekleyin
   Bu dosya Google hesabınıza erişim sağlar: kimseyle paylaşmayın, repoya yazma yetkisini yalnızca güvendiğiniz kişilere verin.

## Proje bilgileri

| | |
|---|---|
| Apps Script projesi | `15ZpBzk6ddTk2EIM3jM__3esPwy60JI6l3bpw09FULy6GlxkjWZZ5xcQE` |
| Canlı dağıtım (/exec) | `AKfycbwQ7j5NSTaojKhdVKPehsYKqZSCljBBzvywmCf8S7ZXSAYjz3OsXUOMG-9NnMZdRzht` |
| Şube tabloları | Script Properties → `SHEET_IDS` (şube adları `src/Code.js` → `BRANCH_NAMES`) |

Streamlit ve `/exec` aynı sunucuyu kullanır. Yeni sürüm bandındaki düğme bulunduğu sayfayı yeniler; yenileyemiyorsa
`/exec` panelini açar.
