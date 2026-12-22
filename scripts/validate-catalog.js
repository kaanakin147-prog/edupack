const fs = require('fs');
const path = require('path');
const net = require('node:net');

const file = path.join(__dirname, '..', 'data', 'catalog.json');
function isPublicHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  const version = net.isIP(host);
  if (version === 4) { const [a,b] = host.split('.').map(Number); return !(a===0||a===10||a===127||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)); }
  if (version === 6) { if (host==='::'||host==='::1'||host.startsWith('fc')||host.startsWith('fd')||/^fe[89ab]/.test(host)) return false; if(host.startsWith('::ffff:'))return isPublicHost(host.slice(7)); }
  return version === 0;
}
function validateCatalog(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['Kök JSON nesne olmalıdır.'];
  if (data.schemaVersion !== 1) errors.push('schemaVersion 1 olmalıdır.');
  if (!Array.isArray(data.offers) || data.offers.length < 1 || data.offers.length > 500) errors.push('offers 1 ile 500 arasında kayıt içeren bir dizi olmalıdır.');
  const ids = new Set();
  for (const [index, offer] of (Array.isArray(data.offers) ? data.offers : []).entries()) {
    const label = `offers[${index}]`;
    if (!offer || typeof offer !== 'object' || Array.isArray(offer)) { errors.push(`${label} nesne olmalıdır.`); continue; }
    for (const field of ['id','title','description','category','url','estimatedMonthlyValue','studentMonthlyPrice','active']) if (offer[field] === undefined || offer[field] === null || offer[field] === '') errors.push(`${label}.${field} zorunludur.`);
    if (typeof offer.id === 'string') { if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(offer.id) || ids.has(offer.id)) errors.push(`${label}.id benzersiz kebab-case olmalıdır.`); ids.add(offer.id); }
    if (typeof offer.title !== 'string' || offer.title.length > 120) errors.push(`${label}.title metin ve en fazla 120 karakter olmalıdır.`);
    if (typeof offer.description !== 'string' || offer.description.length > 600) errors.push(`${label}.description metin ve en fazla 600 karakter olmalıdır.`);
    if (typeof offer.category !== 'string' || offer.category.length > 80) errors.push(`${label}.category geçersiz.`);
    for (const field of ['estimatedMonthlyValue','studentMonthlyPrice']) if (typeof offer[field] !== 'number' || !Number.isFinite(offer[field]) || offer[field] < 0) errors.push(`${label}.${field} sıfır veya daha büyük bir sayı olmalıdır.`);
    if (typeof offer.active !== 'boolean') errors.push(`${label}.active boolean olmalıdır.`);
    try { const url = new URL(offer.url); if (!['http:','https:'].includes(url.protocol) || !isPublicHost(url.hostname)) errors.push(`${label}.url güvenli bir http/https adresi olmalıdır.`); } catch { errors.push(`${label}.url geçerli değil.`); }
    if (offer.link_status !== undefined && !['ok','broken','unknown'].includes(offer.link_status)) errors.push(`${label}.link_status geçersiz.`);
    for (const field of ['added_at','expires_at','last_checked_at']) if (offer[field] !== undefined && offer[field] !== null && Number.isNaN(Date.parse(offer[field]))) errors.push(`${label}.${field} geçerli tarih olmalıdır.`);
  }
  return errors;
}
function main() {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { console.error(`Katalog doğrulama hatası: Geçerli JSON okunamadı (${error.message}).`); process.exitCode=1; return; }
  const errors = validateCatalog(data);
  if (errors.length) { errors.forEach(message => console.error(`Katalog doğrulama hatası: ${message}`)); process.exitCode=1; }
  else console.log(`Katalog geçerli: ${data.offers.length} fırsat.`);
}
if (require.main === module) main();
module.exports = { validateCatalog, isPublicHost };
