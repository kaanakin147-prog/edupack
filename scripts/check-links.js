const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const dns = require('node:dns').promises;

const catalogPath = path.join(__dirname, '..', 'data', 'catalog.json');
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 5000;
const CONCURRENCY = 5;

function isPublicHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === 'metadata.google.internal') return false;
  const version = net.isIP(host);
  if (version === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
  }
  if (version === 6) {
    if (host === '::' || host === '::1' || host.startsWith('fc') || host.startsWith('fd') || /^fe[89ab]/.test(host)) return false;
    if (host.startsWith('::ffff:')) return isPublicHost(host.slice(7));
  }
  return version === 0;
}

function safeUrl(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && isPublicHost(url.hostname) ? url : null; } catch { return null; }
}

async function resolvesPublicly(url) {
  if (net.isIP(url.hostname)) return isPublicHost(url.hostname);
  try { const results = await dns.lookup(url.hostname, { all: true, verbatim: true }); return results.length > 0 && results.every(item => isPublicHost(item.address)); } catch { return false; }
}

async function request(url, method) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try { return await fetch(url, { method, redirect: 'manual', signal: controller.signal, headers: { 'user-agent': 'EduPack-Katalog-Denetimi/1.0' } }); }
  finally { clearTimeout(timer); }
}

async function checkWithRedirects(initial, method) {
  let current = initial;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const url = safeUrl(current);
    if (!url || !(await resolvesPublicly(url))) return 'unknown';
    const response = await request(url, method);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location || redirects === MAX_REDIRECTS) return 'unknown';
      current = new URL(location, url).href;
      continue;
    }
    await response.body?.cancel().catch(() => {});
    return response.ok ? 'ok' : 'broken';
  }
  return 'unknown';
}

async function checkLink(value) {
  const url = safeUrl(value);
  if (!url) return 'unknown';
  try {
    const headStatus = await checkWithRedirects(url.href, 'HEAD');
    if (headStatus === 'ok') return 'ok';
    if (headStatus === 'broken') {
      try { return await checkWithRedirects(url.href, 'GET'); } catch { return 'unknown'; }
    }
    return 'unknown';
  } catch { return 'unknown'; }
}

async function mapLimited(items, limit, worker) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const index = next++; await worker(items[index], index); }
  }));
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  if (!Array.isArray(catalog.offers)) throw new Error('Katalog offers listesi içermiyor.');
  const today = new Date().toISOString().slice(0, 10);
  await mapLimited(catalog.offers, CONCURRENCY, async offer => {
    const expiresAt = offer.expires_at ? String(offer.expires_at).slice(0, 10) : null;
    offer.expired = Boolean(expiresAt && expiresAt < today);
    const status = await checkLink(offer.url);
    if (status === 'unknown') offer.link_status = offer.link_status === 'ok' ? 'unknown' : (offer.link_status || 'unknown');
    else offer.link_status = status;
    offer.last_checked_at = new Date().toISOString();
  });
  catalog.updatedAt = new Date().toISOString();
  const tempPath = `${catalogPath}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(catalog, null, 2)}\n`, { flag: 'w' });
  fs.renameSync(tempPath, catalogPath);
  console.log(`Katalog bağlantı kontrolü tamamlandı (${catalog.offers.length} kayıt, eşzamanlılık en fazla ${CONCURRENCY}).`);
}

if (require.main === module) main().catch(error => { console.error(`Bağlantı kontrolü tamamlanamadı: ${error.message}`); process.exitCode = 1; });
module.exports = { isPublicHost, safeUrl, resolvesPublicly, checkLink, mapLimited };
