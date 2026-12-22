const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const catalogFallback = require('./data/catalog');
const { validateCatalog } = require('./scripts/validate-catalog');
const { checkLink } = require('./scripts/check-links');

const dataDir = process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : path.join(__dirname, 'data');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'edupack.db');
fs.mkdirSync(dataDir, { recursive: true });
const backupDir = path.join(dataDir, 'backups');
fs.mkdirSync(backupDir, { recursive: true });
if (fs.existsSync(dbPath)) {
  const stamp = new Date().toISOString().replace(/[.:]/g, '-');
  fs.copyFileSync(dbPath, path.join(backupDir, `edupack-${stamp}.db`));
  fs.readdirSync(backupDir).filter(file => file.endsWith('.db')).map(file => ({ file, time: fs.statSync(path.join(backupDir, file)).mtimeMs })).sort((a, b) => b.time - a.time).slice(5).forEach(item => fs.unlinkSync(path.join(backupDir, item.file)));
}
const db = new sqlite3.Database(dbPath);
db.serialize(() => { db.run('PRAGMA journal_mode=WAL'); db.run('PRAGMA busy_timeout=5000'); db.run('PRAGMA foreign_keys=ON'); });

const seed = [
  ['GitHub', 'Yazılım', 'Tamamen Ücretsiz', 'Ömür boyu ücretsiz', 'Açık kaynak geliştiricilerine profesyonel araçlar.', 'GitHub Student Developer Pack; GitHub Pro, alan adı, bulut ve geliştirme araçları paketidir.', 'Öğrenci e-postası veya okul belgesi', ['GitHub hesabı oluşturun veya giriş yapın.', 'Öğrenci olduğunuzu doğrulayın.', 'Paketteki araçları etkinleştirin.'], 'Bazı partner teklifleri süreli olabilir.', 'https://education.github.com/pack', '#24292f', 1],
  ['JetBrains', 'Yazılım', 'Tamamen Ücretsiz', 'Ücretsiz lisans', 'Profesyonel IDE ailesi öğrenciler için ücretsiz.', 'IntelliJ IDEA, PyCharm, WebStorm ve diğer JetBrains IDE’lerini eğitim süresince kullanın.', 'Okul e-postası veya öğrenci belgesi', ['JetBrains hesabınıza gidin.', 'Eğitim lisansını seçin.', 'Okul bilgilerinizi doğrulayın ve IDE’yi indirin.'], 'Lisans her yıl yenilenir.', 'https://www.jetbrains.com/community/education/', '#ff7a00', 1],
  ['Microsoft 365', 'Verimlilik', 'Tamamen Ücretsiz', 'Ücretsiz web uygulamaları', 'Word, Excel, PowerPoint ve Teams’e okul hesabınızla erişin.', 'Uygun okullarda Office 365 A1 planı öğrencilere ücretsiz sunulur.', 'Kurumsal okul e-postası', ['Office eğitim sayfasını açın.', 'Okul e-postanızı girin.', 'Hesabınızı doğrulayın ve uygulamaları kullanın.'], 'Kurumunuzun lisans politikasına bağlıdır.', 'https://www.microsoft.com/education/products/office-365-education', '#0f6cbd', 1],
  ['Microsoft Azure', 'Bulut', 'Ücretsiz Kredi/Deneme', '100$ Azure kredisi', 'Bulut servislerini denemek için öğrenci kredisi.', 'Azure for Students, kredi kartı istemeden başlangıç kredisi ve ücretsiz servisler sağlar.', 'Üniversite e-postası; kredi kartı gerekmez', ['Azure for Students sayfasına girin.', 'Üniversite hesabınızla doğrulama yapın.', 'Kredinizi ve ücretsiz servisleri kullanmaya başlayın.'], 'Kredi 12 ay geçerlidir.', 'https://azure.microsoft.com/free/students/', '#0078d4', 1],
  ['Notion', 'Verimlilik', 'Tamamen Ücretsiz', 'Eğitim planı', 'Ders notları ve projeler için sınırsız çalışma alanı.', 'Notion Education planı, uygun üniversite öğrencilerine gelişmiş özellikleri ücretsiz sunar.', 'Okul e-postası', ['Notion’a okul e-postanızla kaydolun.', 'Settings içinden Education planını seçin.', 'Eğitim durumunuzu doğrulayın.'], 'Kişisel okul e-postası ile başvurun.', 'https://www.notion.so/product/notion-for-education', '#111111', 1],
  ['Figma', 'Tasarım', 'Tamamen Ücretsiz', 'Education plan', 'UI/UX tasarım ekipleri için profesyonel araçlar.', 'Figma Education ile öğrenciler ve eğitimciler sınıf ve tasarım dosyalarını ücretsiz kullanabilir.', 'Okul e-postası veya belge', ['Figma hesabınıza giriş yapın.', 'Education başvuru formunu doldurun.', 'Onay sonrası eğitim ekibinizi oluşturun.'], 'Onay süresi başvurulara göre değişir.', 'https://www.figma.com/education/', '#f24e1e', 1],
  ['Canva', 'Tasarım', 'Tamamen Ücretsiz', 'Canva for Education', 'Sunum, poster ve sosyal medya tasarımları.', 'Canva for Education, uygun eğitim kullanıcılarına premium şablon ve araçlar sağlar.', 'Eğitim kurumu doğrulaması', ['Canva Education sayfasını açın.', 'Eğitimci veya öğrenci olarak başvurun.', 'Kurum bilgilerinizi doğrulayın.'], 'Bölge ve kurum uygunluğu değişebilir.', 'https://www.canva.com/education/', '#00c4cc', 0],
  ['Autodesk', 'Tasarım', 'Tamamen Ücretsiz', '1 yıllık eğitim erişimi', 'Mühendislik ve 3D tasarım yazılımları.', 'AutoCAD, Fusion ve Maya gibi Autodesk ürünlerine eğitim amaçlı erişim.', 'Okul e-postası ve öğrenci durumu', ['Autodesk Education sayfasına gidin.', 'Hesap açıp okulunuzu seçin.', 'Ürünü indirin ve lisansı etkinleştirin.'], 'Eğitim lisansı ticari kullanım için değildir.', 'https://www.autodesk.com/education/edu-software/overview', '#0696d7', 0],
  ['Spotify', 'Eğlence', 'İndirimli', 'Öğrenci indirimi', 'Premium müzik deneyimini öğrenci fiyatıyla kullanın.', 'Spotify Premium Öğrenci, uygun öğrenciler için düşük aylık ücret ve reklamsız dinleme sunar.', 'Öğrenci doğrulaması', ['Premium Öğrenci planını seçin.', 'SheerID üzerinden öğrenci doğrulaması yapın.', 'Ödeme yöntemini ekleyin.'], 'İndirim belirli sürelerle yeniden doğrulanır.', 'https://www.spotify.com/tr/student/', '#1db954', 1],
  ['YouTube Premium Öğrenci', 'Eğlence & Müzik', 'İndirimli', 'İndirimli (79,99 TL/ay)', 'Tamamen ücretsiz planı yok; ancak SheerID ile doğrulanan üniversite öğrencilerine aylık 79,99 TL (ilk ay deneme uygun hesaplarda ücretsiz).', 'YouTube Premium Öğrenci ile videoları reklamsız izleyin, çevrimdışı kaydedin ve YouTube Music’e erişin. Tamamen ücretsiz bir öğrenci planı bulunmaz.', 'SheerID ile öğrenci doğrulaması', ['YouTube Premium öğrenci sayfasını Safari veya Chrome’da açın.', 'Öğrenci planını seçin ve SheerID üzerinden üniversite durumunuzu doğrulayın.', 'Uygun hesabınızla denemeyi veya indirimli planı etkinleştirin.'], 'Bireysel plan 119,99 TL/ay. Her yıl yeniden doğrulama gerekir ve en fazla 4 yıl kullanılabilir. iPhone uygulamasından değil tarayıcıdan (Safari/Chrome) başvurulmalıdır.', 'https://www.youtube.com/premium/student', '#ff0000', 0],
  ['Apple Music', 'Eğlence', 'İndirimli', 'Öğrenci indirimi', 'Apple Music kataloğuna öğrenci fiyatıyla erişim.', 'Apple Music öğrenci planı, geniş müzik kataloğu ve kayıpsız ses seçenekleri sunar.', 'Üniversite doğrulaması', ['Apple Music öğrenci planını seçin.', 'Apple hesabınızla giriş yapın.', 'UNiDAYS doğrulamasını tamamlayın.'], 'Kampanya koşulları ülkeye göre farklılaşır.', 'https://www.apple.com/tr/apple-music/', '#fa243c', 0],
  ['Adobe', 'Tasarım', 'İndirimli', 'İlk yıl %65’e varan indirim', 'Creative Cloud ile yaratıcı üretim araçları.', 'Photoshop, Illustrator, Premiere Pro ve daha fazlasını öğrenci indirimiyle kullanın.', 'Okul e-postası veya belge', ['Adobe öğrenci planını seçin.', 'Eğitim bilgilerinizi girin.', 'Planı ve ödeme adımını tamamlayın.'], 'Yenileme fiyatı değişebilir; koşulları kontrol edin.', 'https://www.adobe.com/tr/creativecloud/buy/students.html', '#ff0000', 1],
  ['Amazon Prime', 'Alışveriş', 'Ücretsiz Kredi/Deneme', 'Ücretsiz deneme', 'Hızlı teslimat ve Prime Video avantajları.', 'Amazon Prime Student ile uygun öğrenciler deneme süresi ve öğrenci avantajlarından yararlanabilir.', 'Öğrenci doğrulaması', ['Prime Student sayfasını ziyaret edin.', 'Öğrenci hesabınızla kayıt olun.', 'Deneme ve üyelik koşullarını kontrol edin.'], 'Kampanya ülkeye göre değişebilir.', 'https://www.amazon.com/amazonprime', '#ff9900', 0],
  ['DigitalOcean', 'Bulut', 'Ücretsiz Kredi/Deneme', '200$ bulut kredisi', 'Projelerinizi bulutta yayınlamak için başlangıç kredisi.', 'GitHub Student Developer Pack üzerinden DigitalOcean promosyon kredisine erişin.', 'GitHub Student Pack üyeliği', ['GitHub Student Pack’i etkinleştirin.', 'DigitalOcean teklifini açın.', 'Hesabınızı bağlayıp krediyi talep edin.'], 'Kredi ve geçerlilik süresi kampanyaya bağlıdır.', 'https://www.digitalocean.com/github-students', '#0080ff', 0],
  ['Perplexity', 'Yapay Zeka', 'Ücretsiz Kredi/Deneme', 'Öğrenci denemesi', 'Araştırma ve kaynaklı cevaplar için AI arama.', 'Perplexity Pro öğrenci kampanyaları dönemsel olarak gelişmiş modellere erişim sunar.', 'Kampanya dönemine göre doğrulama', ['Perplexity öğrenci teklifini açın.', 'Hesabınızla giriş yapın.', 'Uygunluk ve kampanya koşullarını onaylayın.'], 'Teklifin aktifliğini başvuru sayfasından kontrol edin.', 'https://www.perplexity.ai/', '#20b486', 1]
];

function run(sql, params = []) { return new Promise((resolve, reject) => db.run(sql, params, function (err) { err ? reject(err) : resolve(this); })); }
function all(sql, params = []) { return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows))); }
function get(sql, params = []) { return new Promise((resolve, reject) => db.get(sql, params, (err, row) => err ? reject(err) : resolve(row))); }

async function initDb() {
  await run(`CREATE TABLE IF NOT EXISTS offers (id INTEGER PRIMARY KEY AUTOINCREMENT, brand TEXT NOT NULL, category TEXT NOT NULL, discountType TEXT NOT NULL, discountBadge TEXT NOT NULL, shortDesc TEXT NOT NULL, fullDesc TEXT NOT NULL, verification TEXT, steps TEXT NOT NULL, notes TEXT, url TEXT NOT NULL, accentColor TEXT DEFAULT '#6d5dfc', isFeatured INTEGER DEFAULT 0, createdAt DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  await ensureColumn('offers', 'title', 'TEXT');
  await ensureColumn('offers', 'estimatedMonthlyValue', 'REAL DEFAULT 0');
  await ensureColumn('offers', 'studentMonthlyPrice', 'REAL DEFAULT 0');
  await ensureColumn('offers', 'upCount', 'INTEGER DEFAULT 0');
  await ensureColumn('offers', 'downCount', 'INTEGER DEFAULT 0');
  await ensureColumn('offers', 'last_checked_at', 'TEXT');
  await ensureColumn('offers', 'link_status', "TEXT DEFAULT 'unknown'");
  await ensureColumn('offers', 'catalogId', 'TEXT');
  await ensureColumn('offers', 'expires_at', 'TEXT');
  await ensureColumn('offers', 'active', 'INTEGER DEFAULT 1');
  await run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, passwordHash TEXT NOT NULL, isVerified INTEGER DEFAULT 0, verifyToken TEXT, resetToken TEXT, resetTokenExpiry DATETIME, createdAt DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  await ensureColumn('users', 'isVerified', 'INTEGER DEFAULT 0');
  await ensureColumn('users', 'verifyToken', 'TEXT');
  await ensureColumn('users', 'resetToken', 'TEXT');
  await ensureColumn('users', 'resetTokenExpiry', 'DATETIME');
  await run(`CREATE TABLE IF NOT EXISTS user_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, userId INTEGER NOT NULL, offerId INTEGER NOT NULL, status TEXT DEFAULT 'claimed', claimedAt DATETIME DEFAULT CURRENT_TIMESTAMP, renewalDate TEXT, note TEXT, UNIQUE(userId, offerId), FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(offerId) REFERENCES offers(id) ON DELETE CASCADE)`);
  await ensureColumn('user_offers', 'renewalDate', 'TEXT');
  await ensureColumn('user_offers', 'note', 'TEXT');
  await run(`CREATE TABLE IF NOT EXISTS offer_votes (id INTEGER PRIMARY KEY AUTOINCREMENT, userId INTEGER NOT NULL, offerId INTEGER NOT NULL, direction TEXT NOT NULL CHECK(direction IN ('up','down')), createdAt DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(userId, offerId), FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(offerId) REFERENCES offers(id) ON DELETE CASCADE)`);
  await run('CREATE INDEX IF NOT EXISTS idx_user_offers_user ON user_offers(userId)');
  await run('CREATE INDEX IF NOT EXISTS idx_user_offers_offer ON user_offers(offerId)');
  await run('CREATE INDEX IF NOT EXISTS idx_offer_votes_offer ON offer_votes(offerId)');
  await run('CREATE INDEX IF NOT EXISTS idx_offers_category ON offers(category)');
  await run('CREATE TABLE IF NOT EXISTS catalog_meta (id INTEGER PRIMARY KEY CHECK(id=1), schemaVersion INTEGER, source TEXT, lastSync TEXT, ready INTEGER DEFAULT 0)');
  await normalizeCatalogIds();
  await run('CREATE UNIQUE INDEX IF NOT EXISTS idx_offers_catalog_id ON offers(catalogId) WHERE catalogId IS NOT NULL');
  await upsertYoutubeOffer();
  await seedMissingOffers();
  await updateOfferValues();
  await run("UPDATE offers SET title=brand WHERE title IS NULL OR trim(title)='' ");
  await run('UPDATE users SET isVerified=1, verifyToken=NULL WHERE isVerified IS NULL OR isVerified=0');
  await ensureAdminAccount();
}

async function ensureAdminAccount() {
  await run(`CREATE TABLE IF NOT EXISTS admin_users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, passwordHash TEXT NOT NULL, createdAt DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const email = (process.env.ADMIN_EMAIL || 'admin@edupack.local').trim().toLowerCase();
  if (!await get('SELECT id FROM admin_users WHERE email=?', [email])) await run('INSERT INTO admin_users (email,passwordHash) VALUES (?,?)', [email, bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'admin123', 12)]);
}

async function normalizeCatalogIds() {
  const groups = await all('SELECT catalogId FROM offers WHERE catalogId IS NOT NULL GROUP BY catalogId HAVING COUNT(*)>1');
  for (const group of groups) {
    const rows = await all('SELECT o.id, EXISTS(SELECT 1 FROM user_offers uo WHERE uo.offerId=o.id) AS hasClaims FROM offers o WHERE o.catalogId=? ORDER BY o.id', [group.catalogId]);
    const keep = rows.find(row => row.hasClaims) || rows[0];
    for (const row of rows) if (row.id !== keep.id) await run('UPDATE offers SET catalogId=NULL,active=0 WHERE id=?', [row.id]);
  }
}

async function ensureColumn(table, column, definition) {
  const columns = await all(`PRAGMA table_info(${table})`);
  if (!columns.some(item => item.name === column)) await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

async function updateOfferValues() {
  const values = {
    'GitHub': [10, 0], 'JetBrains': [100, 0], 'Microsoft 365': [300, 0], 'Microsoft Azure': [50, 0],
    'Notion': [10, 0], 'Figma': [15, 0], 'Canva': [300, 0], 'Autodesk': [150, 0],
    'Spotify': [119.99, 79.99], 'YouTube Premium Öğrenci': [119.99, 79.99], 'Apple Music': [99.99, 69.99],
    'Adobe': [1100, 385], 'Amazon Prime': [69.99, 0], 'DigitalOcean': [100, 0], 'Perplexity': [700, 0]
  };
  for (const [brand, [estimated, student]] of Object.entries(values)) await run('UPDATE offers SET estimatedMonthlyValue=?, studentMonthlyPrice=? WHERE brand=?', [estimated, student, brand]);
}

async function upsertYoutubeOffer() {
  const youtube = seed.find(item => item[0] === 'YouTube Premium Öğrenci');
  const existing = await get("SELECT id FROM offers WHERE brand IN ('YouTube', 'YouTube Premium Öğrenci') ORDER BY CASE WHEN brand = 'YouTube Premium Öğrenci' THEN 0 ELSE 1 END LIMIT 1");
  const values = [...youtube.slice(0, 7), JSON.stringify(youtube[7]), ...youtube.slice(8)];
  if (existing) {
    await run('UPDATE offers SET brand=?,category=?,discountType=?,discountBadge=?,shortDesc=?,fullDesc=?,verification=?,steps=?,notes=?,url=?,accentColor=?,isFeatured=? WHERE id=?', [...values, existing.id]);
  } else {
    await run('INSERT INTO offers (brand,category,discountType,discountBadge,shortDesc,fullDesc,verification,steps,notes,url,accentColor,isFeatured) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', values);
  }
}

async function seedMissingOffers() {
  for (const item of seed) {
    const existing = await get('SELECT id FROM offers WHERE brand = ? LIMIT 1', [item[0]]);
    if (!existing) {
      await run('INSERT INTO offers (brand,category,discountType,discountBadge,shortDesc,fullDesc,verification,steps,notes,url,accentColor,isFeatured) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [...item.slice(0, 7), JSON.stringify(item[7]), ...item.slice(8)]);
    }
  }
}

async function syncCatalog() {
  return syncCatalogRecords(catalogFallback);
}

function normalizeCatalog(raw) {
  const rows = Array.isArray(raw) ? raw : raw?.offers;
  if (!Array.isArray(rows)) throw new Error('Katalog offers dizisi içermiyor.');
  return rows.filter(item => item && item.active !== false).map(item => ({ id: item.id || String(item.title || item.brand || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: item.title || item.brand || 'İsimsiz fırsat', brand: item.brand || item.title || 'EduPack', description: item.description || item.shortDesc || '', category: item.category || 'Diğer', url: item.url || '', estimatedMonthlyValue: Number(item.estimatedMonthlyValue || 0), studentMonthlyPrice: Number(item.studentMonthlyPrice || 0), expires_at: item.expires_at || null, active: item.active !== false, link_status: ['ok','broken','unknown'].includes(item.link_status) ? item.link_status : 'unknown', last_checked_at: item.last_checked_at || null }));
}

async function syncCatalogRecords(raw) {
  const records = normalizeCatalog(raw); const ids = records.map(item => item.id); let added = 0;
  for (const item of records) {
    const existing = await get('SELECT id,catalogId FROM offers WHERE catalogId=? OR (catalogId IS NULL AND (brand=? OR url=?)) LIMIT 1', [item.id, item.brand, item.url]);
    const wasPresent = Boolean(existing);
    if (existing && !existing.catalogId) await run('UPDATE offers SET catalogId=? WHERE id=?', [item.id, existing.id]);
    const discountType = item.studentMonthlyPrice > 0 ? 'İndirimli' : 'Tamamen Ücretsiz';
    const discountBadge = item.studentMonthlyPrice > 0 ? 'Öğrenci planı' : 'Öğrencilere ücretsiz';
    await run(`INSERT INTO offers (catalogId,title,brand,category,discountType,discountBadge,shortDesc,fullDesc,verification,steps,notes,url,accentColor,isFeatured,estimatedMonthlyValue,studentMonthlyPrice,expires_at,active,link_status,last_checked_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(catalogId) WHERE catalogId IS NOT NULL DO UPDATE SET title=excluded.title,brand=excluded.brand,category=excluded.category,discountType=excluded.discountType,discountBadge=excluded.discountBadge,shortDesc=excluded.shortDesc,fullDesc=excluded.fullDesc,url=excluded.url,estimatedMonthlyValue=excluded.estimatedMonthlyValue,studentMonthlyPrice=excluded.studentMonthlyPrice,expires_at=excluded.expires_at,active=excluded.active,link_status=excluded.link_status,last_checked_at=excluded.last_checked_at`, [item.id, item.title, item.brand, item.category, discountType, discountBadge, item.description, item.description, 'Katalog bilgisi', '[]', '', item.url, '#6756e8', 0, item.estimatedMonthlyValue, item.studentMonthlyPrice, item.expires_at, item.active ? 1 : 0, item.link_status, item.last_checked_at]);
    if (!wasPresent) added += 1;
  }
  if (ids.length) await run(`UPDATE offers SET active=0 WHERE catalogId IS NOT NULL AND catalogId NOT IN (${ids.map(() => '?').join(',')})`, ids);
  return { added, version: 1, count: records.length };
}

async function loadCatalogSource() {
  const remote = process.env.CATALOG_URL || process.env.REMOTE_CATALOG_URL;
  const ensureValid = parsed => { const errors = validateCatalog(parsed); if (errors.length) throw new Error('Katalog doğrulaması başarısız.'); return parsed; };
  if (remote) { const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10000); try { const response = await fetch(remote, { signal: controller.signal, redirect: 'error' }); if (!response.ok || !response.body) throw new Error('Uzak katalog yanıtı geçersiz.'); const reader = response.body.getReader(); const chunks = []; let size = 0; while (true) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 1024 * 1024) { controller.abort(); throw new Error('Uzak katalog 1 MB sınırını aşıyor.'); } chunks.push(Buffer.from(part.value)); } const parsed = ensureValid(JSON.parse(Buffer.concat(chunks).toString('utf8'))); const cachePath = path.join(dataDir, 'catalog.cache.json'); fs.writeFileSync(`${cachePath}.tmp`, JSON.stringify(parsed, null, 2)); fs.renameSync(`${cachePath}.tmp`, cachePath); return { data: parsed, source: 'remote' }; } catch (error) { console.warn(`[EduPack] Uzak katalog kullanılamadı: ${error.message}`); } finally { clearTimeout(timer); } }
  const cachePath = path.join(dataDir, 'catalog.cache.json'); if (fs.existsSync(cachePath)) { try { return { data: ensureValid(JSON.parse(fs.readFileSync(cachePath, 'utf8'))), source: 'cache' }; } catch { console.warn('[EduPack] Katalog önbelleği okunamadı veya geçersiz; bundled katalog kullanılacak.'); } }
  const bundledPath = path.join(dataDir, 'catalog.json'); if (fs.existsSync(bundledPath)) { try { return { data: ensureValid(JSON.parse(fs.readFileSync(bundledPath, 'utf8'))), source: 'bundled' }; } catch { console.warn('[EduPack] Repodaki JSON katalog geçersiz; yerel JS yedeğine dönülüyor.'); } }
  return { data: { schemaVersion: 1, updatedAt: new Date().toISOString(), offers: catalogFallback.map((item, index) => ({ ...item, id: `yedek-${index + 1}`, description: item.shortDesc, active: true, link_status: 'unknown' })) }, source: 'bundled' };
}

async function checkCatalogLinks() {
  const offers = await all('SELECT id,url FROM offers WHERE url IS NOT NULL AND url<>\'\''); const checkedAt = new Date().toISOString();
  for (let start = 0; start < offers.length; start += 5) await Promise.all(offers.slice(start, start + 5).map(async offer => { const status = await checkLink(offer.url); await run('UPDATE offers SET link_status=?,last_checked_at=? WHERE id=?', [status, checkedAt, offer.id]); }));
  return { checked: offers.length, checkedAt };
}

let catalogSyncInFlight = null;
async function runCatalogSync() { if (catalogSyncInFlight) return catalogSyncInFlight; catalogSyncInFlight = (async () => { const loaded = await loadCatalogSource(); const synced = await syncCatalogRecords(loaded.data); const linkCheck = await checkCatalogLinks(); const lastSync = linkCheck.checkedAt; const version = Number(loaded.data.schemaVersion) || 1; await run('INSERT INTO catalog_meta (id,schemaVersion,source,lastSync,ready) VALUES (1,?,?,?,1) ON CONFLICT(id) DO UPDATE SET schemaVersion=excluded.schemaVersion,source=excluded.source,lastSync=excluded.lastSync,ready=excluded.ready', [version, loaded.source, lastSync]); return { ...synced, ...linkCheck, version, source: loaded.source, lastCatalogSync: lastSync }; })(); try { return await catalogSyncInFlight; } finally { catalogSyncInFlight = null; } }
async function getCatalogStatus() { const status = await get('SELECT * FROM catalog_meta WHERE id=1'); const links = await get("SELECT COUNT(*) AS total, SUM(CASE WHEN link_status='ok' THEN 1 ELSE 0 END) AS ok, SUM(CASE WHEN link_status='broken' THEN 1 ELSE 0 END) AS broken FROM offers"); return { catalogReady: Boolean(status?.ready), catalogSource: status?.source || 'bundled', catalogVersion: status?.schemaVersion || 1, lastCatalogSync: status?.lastSync || null, ...links }; }
module.exports = { db, initDb, run, all, get, syncCatalog, checkCatalogLinks, runCatalogSync, getCatalogStatus };
