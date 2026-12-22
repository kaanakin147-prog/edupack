# EduPack

EduPack, öğrenciler için ücretsiz ve indirimli fırsatları Türkçe olarak sunar.

## Çalışma modları

- **Seviye 0 / GitHub Pages:** `npm run build:static` ile üretilen `dist/` klasörü sunucusuz çalışır. Fırsatlar `data/catalog.json` ve tarayıcı `localStorage` üzerinden okunur.
- **Express + SQLite:** `npm start` ile arama, hesap, oy, admin ve SQLite tabanlı takip özellikleri çalışır.

## GitHub Pages

1. Repoyu GitHub'a gönderin.
2. `Settings → Pages → GitHub Actions` bölümünden yayın kaynağını GitHub Actions seçin.
3. Actions yazma izni için `Settings → Actions → General → Workflow permissions` bölümünde `Read and write permissions` seçin.

Yeni fırsat eklemek için `data/catalog.json` dosyasını düzenleyip commit/push edin. Günlük link workflow'u dosyayı kontrol eder.

Ücretsiz planlarda public repo gerekliliği, zamanlanmış workflow'ların hareketsiz repolarda durabilmesi ve commit sonrası kısa önbellek gecikmesi olabilir. Statik modda favoriler ve alınan fırsatlar yalnızca kullanılan tarayıcıda tutulur.
