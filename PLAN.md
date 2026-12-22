# EduPack Geliştirme Planı

## Tamamlananlar

- [x] Express + SQLite tabanlı EduPack vitrini ve admin paneli
- [x] 15 öğrenci fırsatı için güvenli, eksik kayıtları tamamlayan seed/migration yapısı
- [x] Arama, filtreleme, favoriler, tema ve genel akıllı yönlendirme banner’ları
- [x] Kullanıcı kayıt/giriş, bcrypt şifreleme, e-posta doğrulama ve şifre sıfırlama akışları
- [x] Session güvenliği ve login/register rate-limit
- [x] Alındı takibi, tasarruf hesaplama, yenileme tarihi ve profil ekranı
- [x] Admin fırsat formunda tahmini piyasa değeri ve öğrenci fiyatı alanları
- [x] API hata durumlarında Türkçe frontend hata mesajları
- [x] Tasarruf hesaplayıcı API özeti, güvenli yenileme tarihi doğrulaması ve yaklaşan yenileme listesi
- [x] Profil sayfasında açık/koyu tema geçişi ve mobil uyumlu yenileme kartları
- [x] Misafir gezinmesi: girişsiz fırsat listesi, arama, filtre, detay ve topluluk oy sayılarını görüntüleme
- [x] Kişisel işlemlerde giriş modalı ve tek adımda doğrulamasız kullanıcı kaydı
- [x] Topluluk oyları için güvenli `offer_votes` tablosu ve oturum korumalı oy endpoint’i
- [x] E-posta doğrulama zorunluluğu kaldırıldı; eski kullanıcılar korunarak aktif kabul ediliyor
- [x] 28 fırsatlık modüler `data/catalog.js` kataloğu ve silmeden çalışan otomatik senkronizasyon
- [x] 24 saatlik link kontrolü, `link_status`/`last_checked_at`, başlangıç yedeği ve otomatik admin hesabı
- [x] Deploy hazırlığı: `.gitignore`, `DB_PATH` desteği, `/api/health` ve admin manuel katalog kontrolü
- [x] Harici CDN/font bağımlılıkları kaldırıldı; arayüz yerel CSS ile çalışıyor
- [x] `data/catalog.json`, katalog doğrulama betiği ve çift modlu statik veri adapter’ı eklendi
- [x] GitHub Pages statik build’i, Service Worker ve üç GitHub Actions workflow’u eklendi
- [x] Katalog kaynak önceliği, health metadata ve aktif kayıtlarla geriye uyumlu senkronizasyon doğrulandı
- [x] GitHub Pages statik modda API'siz arama/filtre/sıralama, modal, favori ve claimed akışı tarayıcıda doğrulandı
- [x] Hızlı aramalarda eski yanıtın yeni filtre görünümünü ezmesi engellendi; mobilde taşma ve konsol hatası kontrol edildi
- [x] Güvenli fırsat CRUD işlemleri: title doğrulaması, parametreli sorgular, 400/404 yanıtları ve XSS kaçışlama
- [x] Admin girişinde isteğe bağlı e-posta ile parola uyumluluğu (`admin@edupack.local` / `admin123` varsayılanları)
- [x] SEO meta etiketleri, SVG favicon, özel 404 sayfası ve Türkçe KVKK/kullanım footer’ı
- [x] Skeleton yükleme kartları, boş durum ekranı, `robots.txt` ve veritabanı kontrollü `/api/health` endpoint’i

## Sıradaki işler

- [ ] Gerçek SMTP veya Resend entegrasyonu ile doğrulama ve sıfırlama e-postalarını göndermek
- [ ] Production ortamında güçlü `SESSION_SECRET`, HTTPS ve güvenli cookie ayarlarını doğrulamak
- [ ] Kullanıcı ve admin API’leri için otomatik entegrasyon testleri eklemek
- [ ] Yenileme hatırlatmaları için isteğe bağlı tarayıcı bildirimi veya e-posta desteği eklemek
- [ ] Profil sayfası için otomatik API ve tarayıcı entegrasyon testlerini çalıştırmak
- [ ] Admin CRUD için kalıcı otomatik test senaryoları eklemek
- [ ] Canlı alan adıyla sitemap ve sosyal medya görseli meta etiketlerini tamamlamak

## Bilinen eksikler

- [ ] Skill doğrulama script’i için Python ortamı gerekli; mevcut terminalde Python komutu bulunmuyor.
