require('dotenv').config();
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { initDb, all, get, run, runCatalogSync, getCatalogStatus } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const publicRoot = path.join(__dirname, 'public');
const dataRoot = path.join(__dirname, 'data');
fs.mkdirSync(dataRoot, { recursive: true });
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecretPath = path.join(dataRoot, '.session_secret');
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) { if (fs.existsSync(sessionSecretPath)) sessionSecret = fs.readFileSync(sessionSecretPath, 'utf8').trim(); else { sessionSecret = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(sessionSecretPath, sessionSecret, { mode: 0o600 }); } }
if (isProduction) app.set('trust proxy', 1);

app.use(cors());
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Çok fazla istek yapıldı. Lütfen daha sonra tekrar deneyin.' } }));
app.use(express.json({ limit: '100kb' }));
app.use(session({ secret: sessionSecret, resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: 8 * 60 * 60 * 1000 } }));
const sharedFooter = `<footer data-edupack-footer style="max-width:1160px;margin:45px auto 0;padding:25px 22px;border-top:1px solid var(--line);color:var(--muted);font-size:13px;text-align:center"><div style="display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-bottom:12px"><a href="/legal.html#kvkk">Gizlilik / KVKK</a><a href="/legal.html#kullanim">Kullanım Koşulları</a><a href="/legal.html#sorumluluk">Sorumluluk Reddi</a></div><div>EduPack ilgili markaların resmi ortağı değildir; fiyat ve şartlar değişiklik gösterebilir.</div></footer>`;
const sharedHead = `<meta name="description" content="EduPack ile öğrenciler için ücretsiz, indirimli ve kredi destekli fırsatları keşfedin."><meta property="og:title" content="EduPack · Öğrenci Fırsatları"><meta property="og:description" content="Öğrenciler için ücretsiz ve indirimli fırsatları tek yerde keşfedin."><meta property="og:type" content="website"><meta name="theme-color" content="#6756e8"><link rel="icon" type="image/svg+xml" href="/favicon.svg">`;
app.use((req, res, next) => {
  if (req.method !== 'GET' || (!req.path.endsWith('.html') && req.path !== '/')) return next();
  const relative = req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, '');
  if (relative.includes('..')) return next();
  const filePath = path.join(publicRoot, relative);
  fs.readFile(filePath, 'utf8', (error, html) => {
    if (error) return next();
    const withHead = html.includes('name="description"') ? html : html.replace('</head>', `${sharedHead}</head>`);
    const withFooter = withHead.includes('data-edupack-footer') ? withHead : withHead.replace('</body>', `${sharedFooter}</body>`);
    res.type('html').send(withFooter);
  });
});
app.use(express.static(publicRoot));

const offerFields = ['title', 'brand', 'category', 'discountType', 'discountBadge', 'shortDesc', 'fullDesc', 'verification', 'steps', 'notes', 'url', 'accentColor', 'isFeatured', 'estimatedMonthlyValue', 'studentMonthlyPrice'];
const authAttempts = new Map();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeJson(value) { try { return JSON.parse(value || '[]'); } catch { return []; } }
function parseOffer(row) { return row ? { ...row, title: row.title || row.brand, steps: safeJson(row.steps), isFeatured: Boolean(row.isFeatured), estimatedMonthlyValue: Number(row.estimatedMonthlyValue || 0), studentMonthlyPrice: Number(row.studentMonthlyPrice || 0), upCount: Number(row.upCount || 0), downCount: Number(row.downCount || 0) } : row; }
function requireAdmin(req, res, next) { if (req.session.isAdmin) return next(); res.status(401).json({ error: 'Bu işlem için admin girişi gereklidir.' }); }
function requireUser(req, res, next) { if (req.session.userId) return next(); res.status(401).json({ error: 'Bu işlem için giriş yapmalısınız.' }); }
function validCredentials(email, password) { if (!emailPattern.test(email || '')) return 'Geçerli bir e-posta adresi girin.'; if (String(password || '').length < 8) return 'Şifre en az 8 karakter olmalıdır.'; return null; }
function rateLimitAuth(req, res, next) { const key = `${req.ip}:${req.path}`; const now = Date.now(); const recent = (authAttempts.get(key) || []).filter(time => now - time < 15 * 60 * 1000); if (recent.length >= 10) return res.status(429).json({ error: 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.' }); recent.push(now); authAttempts.set(key, recent); next(); }
function token() { return crypto.randomBytes(32).toString('hex'); }
function daysLeft(date) { if (!date) return null; const target = new Date(`${date}T00:00:00`); if (Number.isNaN(target.getTime())) return null; return Math.ceil((target.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000); }
function validIsoDate(value) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00`); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value; }

app.get('/api/offers', async (req, res) => {
  try { const { q = '', category = '', discountType = '', sort = 'featured' } = req.query; let sql = 'SELECT * FROM offers WHERE (active IS NULL OR active=1)', params = [];
    if (q) { sql += ' AND (brand LIKE ? OR shortDesc LIKE ? OR fullDesc LIKE ? OR category LIKE ?)'; params.push(...Array(4).fill(`%${q}%`)); }
    if (category) { sql += ' AND category = ?'; params.push(category); }
    if (discountType) { sql += ' AND discountType = ?'; params.push(discountType); }
    sql += sort === 'newest' ? ' ORDER BY datetime(createdAt) DESC' : sort === 'az' ? ' ORDER BY brand COLLATE NOCASE ASC' : ' ORDER BY isFeatured DESC, brand COLLATE NOCASE ASC';
    res.json((await all(sql, params)).map(parseOffer));
  } catch (error) { res.status(500).json({ error: error.message }); }
});
app.get('/api/offers/:id', async (req, res) => { try { const row = await get('SELECT * FROM offers WHERE id=?', [req.params.id]); row ? res.json(parseOffer(row)) : res.status(404).json({ error: 'Fırsat bulunamadı.' }); } catch (error) { res.status(500).json({ error: 'Fırsat okunurken bir sunucu hatası oluştu.' }); } });
app.post('/api/offers/:id/vote', requireUser, async (req, res) => { try { const direction = String(req.body.direction || ''); if (!['up', 'down'].includes(direction)) return res.status(400).json({ error: 'Oy yönü geçersiz.' }); if (!await get('SELECT id FROM offers WHERE id=?', [req.params.id])) return res.status(404).json({ error: 'Oy verilecek fırsat bulunamadı.' }); await run('INSERT INTO offer_votes (userId,offerId,direction) VALUES (?,?,?) ON CONFLICT(userId,offerId) DO UPDATE SET direction=excluded.direction', [req.session.userId, req.params.id, direction]); await run("UPDATE offers SET upCount=(SELECT COUNT(*) FROM offer_votes WHERE offerId=? AND direction='up'), downCount=(SELECT COUNT(*) FROM offer_votes WHERE offerId=? AND direction='down') WHERE id=?", [req.params.id, req.params.id, req.params.id]); const offer = await get('SELECT upCount,downCount FROM offers WHERE id=?', [req.params.id]); res.json({ ok: true, ...parseOffer(offer) }); } catch (error) { res.status(500).json({ error: 'Oy kaydedilirken bir sunucu hatası oluştu.' }); } });

app.post('/api/auth/register', rateLimitAuth, async (req, res) => {
  try { const email = String(req.body.email || '').trim().toLowerCase(), password = String(req.body.password || ''), validation = validCredentials(email, password); if (validation) return res.status(400).json({ error: validation });
    if (await get('SELECT id FROM users WHERE email=?', [email])) return res.status(409).json({ error: 'Bu e-posta zaten kayıtlı.' });
    const passwordHash = await bcrypt.hash(password, 12); const result = await run('INSERT INTO users (email,passwordHash,isVerified,verifyToken) VALUES (?,?,1,NULL)', [email, passwordHash]);
    req.session.userId = result.lastID;
    res.status(201).json({ ok: true, userId: result.lastID, message: 'Kayıt tamamlandı. Hesabınız hemen kullanıma açıldı.' });
  } catch (error) { res.status(500).json({ error: error.message }); }
});
app.post('/api/auth/login', rateLimitAuth, async (req, res) => {
  try { const email = String(req.body.email || '').trim().toLowerCase(), password = String(req.body.password || ''), user = await get('SELECT * FROM users WHERE email=?', [email]); if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'E-posta veya şifre hatalı.' }); req.session.userId = user.id; res.json({ ok: true, user: { id: user.id, email: user.email, isVerified: true } }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});
app.post('/api/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/auth/me', async (req, res) => { if (!req.session.userId) return res.json({ authenticated: false }); const user = await get('SELECT id,email,isVerified FROM users WHERE id=?', [req.session.userId]); res.json({ authenticated: Boolean(user), user: user && { ...user, isVerified: Boolean(user.isVerified) } }); });
app.post('/api/auth/forgot-password', rateLimitAuth, async (req, res) => { const email = String(req.body.email || '').trim().toLowerCase(), user = await get('SELECT id FROM users WHERE email=?', [email]); if (user) { const resetToken = token(), expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString(); await run('UPDATE users SET resetToken=?,resetTokenExpiry=? WHERE id=?', [resetToken, expiry, user.id]); const resetUrl = `http://localhost:${PORT}/profile.html?resetToken=${resetToken}`; console.log(`[EduPack] Şifre sıfırlama bağlantısı (${email}, 1 saat geçerli): ${resetUrl}`); /* Nodemailer/Resend burada resetUrl gönderebilir. */ } res.json({ ok: true, message: 'E-posta kayıtlıysa şifre sıfırlama bağlantısı sunucu konsoluna yazdırıldı.' }); });
app.post('/api/auth/reset-password', async (req, res) => { const password = String(req.body.password || ''), validation = password.length >= 8 ? null : 'Şifre en az 8 karakter olmalıdır.'; if (validation) return res.status(400).json({ error: validation }); const user = await get("SELECT id FROM users WHERE resetToken=? AND resetTokenExpiry > datetime('now')", [req.body.token]); if (!user) return res.status(400).json({ error: 'Sıfırlama bağlantısı geçersiz veya süresi dolmuş.' }); await run('UPDATE users SET passwordHash=?,resetToken=NULL,resetTokenExpiry=NULL WHERE id=?', [await bcrypt.hash(password, 12), user.id]); res.json({ ok: true, message: 'Şifreniz güncellendi.' }); });

app.get('/api/user/dashboard', requireUser, async (req, res) => { const user = await get('SELECT id,email,isVerified FROM users WHERE id=?', [req.session.userId]); const rows = await all(`SELECT uo.offerId,uo.status,uo.claimedAt,uo.renewalDate,uo.note,o.brand,o.category,o.discountType,o.discountBadge,o.url,o.estimatedMonthlyValue,o.studentMonthlyPrice FROM user_offers uo JOIN offers o ON o.id=uo.offerId WHERE uo.userId=? AND uo.status='claimed' ORDER BY uo.claimedAt DESC`, [req.session.userId]); const claimedOffers = rows.map(row => ({ ...row, estimatedMonthlyValue: Number(row.estimatedMonthlyValue || 0), studentMonthlyPrice: Number(row.studentMonthlyPrice || 0), daysLeft: daysLeft(row.renewalDate) })); const monthlySavings = claimedOffers.reduce((sum, row) => sum + row.estimatedMonthlyValue - row.studentMonthlyPrice, 0); const upcomingRenewals = claimedOffers.filter(row => row.daysLeft !== null && row.daysLeft >= 0 && row.daysLeft <= 30); res.json({ user: { ...user, isVerified: Boolean(user.isVerified) }, claimedOffers, upcomingRenewals, monthlySavings, yearlySavings: monthlySavings * 12 }); });
app.post('/api/user/offers/:offerId/claim', requireUser, async (req, res) => { await run('INSERT INTO user_offers (userId,offerId,status) VALUES (?,?,?) ON CONFLICT(userId,offerId) DO UPDATE SET status=\'claimed\'', [req.session.userId, req.params.offerId]); res.json({ ok: true }); });
app.delete('/api/user/offers/:offerId/claim', requireUser, async (req, res) => { await run('DELETE FROM user_offers WHERE userId=? AND offerId=?', [req.session.userId, req.params.offerId]); res.json({ ok: true }); });
app.put('/api/user/offers/:offerId/meta', requireUser, async (req, res) => { const renewalDate = req.body.renewalDate || null, note = String(req.body.note || '').slice(0, 500); if (renewalDate && !validIsoDate(renewalDate)) return res.status(400).json({ error: 'Geçerli bir tarih girin (YYYY-AA-GG).' }); const result = await run('UPDATE user_offers SET renewalDate=?,note=? WHERE userId=? AND offerId=? AND status=\'claimed\'', [renewalDate, note, req.session.userId, req.params.offerId]); if (!result.changes) return res.status(404).json({ error: 'Bu fırsat önce Alındı olarak işaretlenmelidir.' }); res.json({ ok: true }); });

app.post('/api/admin/login', async (req, res) => { try { const adminEmail = (process.env.ADMIN_EMAIL || 'admin@edupack.local').trim().toLowerCase(); const email = String(req.body.email || '').trim().toLowerCase() || adminEmail; const admin = await get('SELECT * FROM admin_users WHERE email=?', [email]); const valid = admin && await bcrypt.compare(String(req.body.password || ''), admin.passwordHash); if (!valid) return res.status(401).json({ error: 'Admin e-postası veya şifresi hatalı.' }); req.session.isAdmin = true; return res.json({ ok: true }); } catch (error) { res.status(500).json({ error: 'Admin girişi sırasında sunucu hatası oluştu.' }); } });
app.post('/api/admin/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/admin/status', (req, res) => res.json({ authenticated: Boolean(req.session.isAdmin) }));
app.get('/api/admin/catalog-status', requireAdmin, async (req, res) => { try { res.json(await getCatalogStatus()); } catch { res.status(500).json({ error: 'Katalog durumu okunamadı.' }); } });
app.post('/api/admin/catalog-sync', requireAdmin, async (req, res) => { try { res.json({ ok: true, ...(await runCatalogSync()) }); } catch (error) { res.status(500).json({ error: 'Katalog senkronizasyonu tamamlanamadı.' }); } });
function normalizeOffer(body) { const required = ['title', 'brand', 'category', 'estimatedMonthlyValue', 'studentMonthlyPrice']; for (const key of required) if (body[key] === undefined || body[key] === null || String(body[key]).trim() === '') throw new Error(`${key} alanı zorunludur.`); const estimated = Number(body.estimatedMonthlyValue), student = Number(body.studentMonthlyPrice); if (!Number.isFinite(estimated) || !Number.isFinite(student) || estimated < 0 || student < 0) throw new Error('Aylık değerler sıfır veya daha büyük geçerli sayılar olmalıdır.'); if (!body.discountType || !body.discountBadge || !body.shortDesc || !body.fullDesc || !body.url) throw new Error('İndirim, açıklama ve başvuru URL alanları zorunludur.'); return [String(body.title).trim(), String(body.brand).trim(), String(body.category).trim(), body.discountType, body.discountBadge, body.shortDesc, body.fullDesc, body.verification || '', JSON.stringify(Array.isArray(body.steps) ? body.steps.filter(Boolean) : String(body.steps || '').split('\n').map(s => s.trim()).filter(Boolean)), body.notes || '', body.url, body.accentColor || '#6d5dfc', body.isFeatured ? 1 : 0, estimated, student]; }
app.post('/api/offers', requireAdmin, async (req, res) => { try { const data = normalizeOffer(req.body), result = await run('INSERT INTO offers (title,brand,category,discountType,discountBadge,shortDesc,fullDesc,verification,steps,notes,url,accentColor,isFeatured,estimatedMonthlyValue,studentMonthlyPrice) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', data); res.status(201).json(parseOffer(await get('SELECT * FROM offers WHERE id=?', [result.lastID]))); } catch (error) { res.status(400).json({ error: error.message || 'Fırsat eklenemedi.' }); } });
app.put('/api/offers/:id', requireAdmin, async (req, res) => { try { const existing = await get('SELECT id FROM offers WHERE id=?', [req.params.id]); if (!existing) return res.status(404).json({ error: 'Güncellenecek fırsat bulunamadı.' }); const data = normalizeOffer(req.body); await run(`UPDATE offers SET ${offerFields.map(f => `${f}=?`).join(',')} WHERE id=?`, [...data, req.params.id]); res.json(parseOffer(await get('SELECT * FROM offers WHERE id=?', [req.params.id]))); } catch (error) { res.status(400).json({ error: error.message || 'Fırsat güncellenemedi.' }); } });
app.delete('/api/offers/:id', requireAdmin, async (req, res) => { try { const existing = await get('SELECT id FROM offers WHERE id=?', [req.params.id]); if (!existing) return res.status(404).json({ error: 'Silinecek fırsat bulunamadı.' }); await run('DELETE FROM offers WHERE id=?', [req.params.id]); res.json({ ok: true, message: 'Fırsat silindi.' }); } catch (error) { res.status(500).json({ error: 'Fırsat silinirken bir sunucu hatası oluştu.' }); } });

app.get('/api/health', async (req, res) => { try { const check = await get('SELECT 1 AS ok'); if (!check || check.ok !== 1) throw new Error('Veritabanı sorgusu başarısız.'); const catalogStatus = await getCatalogStatus(); res.json({ status: 'ok', timestamp: new Date().toISOString(), ...catalogStatus }); } catch (error) { res.status(503).json({ status: 'error', error: 'Veritabanı bağlantısı sağlanamadı.', timestamp: new Date().toISOString() }); } });
app.use((error, req, res, next) => { if (res.headersSent) return next(error); res.status(error.status && error.status >= 400 ? error.status : 500).json({ error: 'Beklenmeyen bir sunucu hatası oluştu.' }); });
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpointi bulunamadı.' }));
app.use((req, res) => res.status(404).sendFile(path.join(publicRoot, '404.html')));

initDb().then(() => { const server = app.listen(PORT, () => console.log(`EduPack çalışıyor: http://localhost:${PORT}`)); const runAutomation = () => runCatalogSync().then(result => console.log(`[EduPack] Katalog senkronizasyonu: ${result.added} yeni, ${result.checked} bağlantı kontrol edildi.`)).catch(error => console.error('[EduPack] Otomatik katalog kontrolü başarısız:', error.message)); runAutomation(); setInterval(runAutomation, 24 * 60 * 60 * 1000); return server; }).catch(error => { console.error(error); process.exit(1); });
