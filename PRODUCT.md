# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Hedef AVM şube personeli (13 şube). Online kanallardan (Meta reklamları, WhatsApp, web) gelen ve şubeye yönlendirilen müşterileri arar, görüşme sonucunu ve satışı panele işler. Telefon ve bilgisayar kullanımı eşit: mağazada ayakta telefondan, masada büyük ekrandan çalışılır. Yöneticiler şube sıralamasına ve cirosuna bakar.

## Product Purpose
Şubeye yönlendirilen her müşterinin aranmasını, sonucunun kaydedilmesini ve satışa dönüşümün izlenmesini sağlamak. Başarı: aranmamış müşteri kalmaması, durumların doğru ve hızlı işlenmesi, satış tutarlarının eksiksiz girilmesi.

## Positioning
Genel bir CRM değil; tek işe odaklı şube çağrı ve yönlendirme paneli. Her şube yalnızca kendi Google Sheets tablosunu görür; veri kaynağı şubelerin zaten kullandığı tablolardır.

## Operating Context
- Giriş: şube seçimi + şube şifresi (kişisel hesap yok).
- Günlük akış: aranmayanları listele → telefon/WhatsApp ile ara → durum (Aranmadı, Tekrar Aranacak, Mağazaya Gelecek, Satış, Olumsuz…) ve not/satış tutarı kaydet.
- Günlük arama hedefi (60), aylık ciro ve dönüşüm oranı, şubeler arası ciro sıralaması.
- Mükerrer satış kontrolü, eksik bilgili satış uyarısı, müşteri geçmişi, Excel'e aktarma.
- Sunucu Google Apps Script; arayüz tek HTML dosyası (Tailwind CDN), Streamlit iframe'i ve Apps Script /exec içinde çalışır. Çevrimdışı/yeniden deneme kuyruğu vardır.

## Capabilities and Constraints
- Tüm arayüz Türkçe.
- Tek dosya `src/index.html`; JS'in kullandığı element kimlikleri ve test kuralları korunmalı.
- Dış kaynaklar: Tailwind CDN, Font Awesome, canvas-confetti, xlsx. Yeni bir build adımı yok.

## Brand Commitments
- Ad: Hedef AVM, "Online Satış Personel" paneli.
- Pembe/magenta marka kimliği korunur (kullanıcı onayı, 2026-12-10); daha sade ve profesyonel kullanılır.

## Evidence on Hand
Gerçek müşteri verisi yalnızca canlı tablolarda; önizleme `dev/preview-server.cjs` sahte verisi kullanır ve öyle etiketlidir.

## Product Principles
1. Günlük iş önce: aranmayan müşteriye ulaşmak en az dokunuşla olmalı.
2. Kısa özet üstte, çalışma listesi hemen altında; ikisi dengeli.
3. Telefon ve masaüstü eşit birinci sınıf.
4. Eksik ya da hatalı veri görünür olmalı, gizlenmemeli.

## Accessibility & Inclusion
Mağaza ortamında tek elle kullanım: büyük dokunma alanları (≥44 px), yüksek kontrast, 16 px altı olmayan form yazıları.
