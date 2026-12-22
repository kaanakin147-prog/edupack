function readList(key) { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value.filter(item => typeof item === 'string' || Number.isSafeInteger(item)).slice(0, 500).map(String) : []; } catch { return []; } }
function readFavorites() { return readList('edupack-favorites'); }
const state = { offers: [], allOffers: [], category: '', discountType: '', query: '', sort: 'featured', loading: true, error: '', catalogUpdatedAt: null, favorites: readFavorites() };
let loadSequence = 0;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const isStaticMode = () => window.EDUPACK_CONFIG?.mode === 'static';
async function isAuthenticated() { if (isStaticMode()) return false; try { const response = await fetch('/api/auth/me'); const data = await response.json(); return Boolean(data.authenticated); } catch { return false; } }
function showLoginPrompt() { $('#modal').innerHTML = '<button class="close" id="close">×</button><div class="brand-icon" style="background:#6756e8">E</div><h2>Bu işlem için giriş yapmalısın.</h2><p>Fırsatları incelemeye devam edebilirsin. Alındı, favori ve oy işlemleri için ücretsiz hesabına giriş yapman yeterli.</p><a class="primary-btn" href="/profile.html">Giriş yap veya kayıt ol →</a>'; $('#modalOverlay').classList.remove('hidden'); $('#close').onclick = () => $('#modalOverlay').classList.add('hidden'); }
async function requireLogin() { if (isStaticMode()) return true; if (await isAuthenticated()) return true; showLoginPrompt(); return false; }

async function load() {
  const sequence = ++loadSequence;
  state.loading = true;
  render();
  try {
    const filteredParams = new URLSearchParams({ q: state.query, category: state.category, discountType: state.discountType, sort: state.sort });
    const allParams = new URLSearchParams({ q: state.query, sort: state.sort });
    const [filteredData, allData] = await Promise.all([window.EduPackData.list(Object.fromEntries(filteredParams)), window.EduPackData.list(Object.fromEntries(allParams))]);
    if (sequence !== loadSequence) return;
    if (!Array.isArray(filteredData) || !Array.isArray(allData)) throw new Error('API geçersiz veri döndürdü.');
    state.offers = filteredData; state.allOffers = allData; state.error = ''; state.catalogUpdatedAt = allData[0]?.catalogUpdatedAt || null;
  } catch (error) {
    if (sequence !== loadSequence) return;
    state.offers = []; state.allOffers = []; state.error = 'Fırsatlar yüklenemedi. Sunucunun çalıştığını kontrol edip sayfayı yenileyin.';
  }
  if (sequence !== loadSequence) return;
  state.loading = false;
  render();
}

function renderSkeletons() { return Array.from({ length: 6 }, () => '<article class="card skeleton-card animate-pulse"><div class="card-top"><div class="skeleton-block skeleton-icon"></div><div class="skeleton-block skeleton-heart"></div></div><div class="skeleton-block skeleton-badge"></div><div class="skeleton-block skeleton-title"></div><div class="skeleton-block skeleton-line"></div><div class="skeleton-block skeleton-line short"></div><div class="skeleton-block skeleton-footer"></div></article>').join(''); }

function getRedirectOffers() {
  if (!state.query.trim() || state.offers.length) return [];
  return state.allOffers.filter(o => o.discountType === 'İndirimli' || o.discountType === 'Ücretsiz Kredi/Deneme');
}

function renderRedirectBanner(offers) {
  if (!offers.length) return '';
  return `<div style="grid-column:1/-1;background:linear-gradient(135deg,#fff3f3,#fff9f0);border:1px solid #ffc9c9;border-radius:16px;padding:18px 20px;margin-bottom:2px;color:#5f2020">${offers.map(o => `<div style="display:flex;gap:15px;align-items:center;justify-content:space-between;flex-wrap:wrap;border-top:1px solid #f2d4d4;padding:12px 0 0;margin-top:10px"><div><strong>${esc(o.brand)} için tamamen ücretsiz bir öğrenci paketi bulunmuyor.</strong><p style="margin:7px 0 0;color:#875b5b">Ancak öğrenciler için indirimli ücretli bir plan mevcut (${esc(o.discountBadge)}).</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="primary-btn redirect-plan" data-id="${esc(o.id)}" style="margin-top:0">İndirimli Planı Göster</button><a class="chip" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">Resmi Sayfaya Git ↗</a></div></div>`).join('')}</div>`;
}

function render() {
  if (state.loading) {
    $('#offersGrid').innerHTML = renderSkeletons(); $('#totalStat').textContent = '—'; $('#freeStat').textContent = '—'; $('#categoryFilters').innerHTML = '<button class="chip active">Tümü</button>'; $('#favCount').textContent = state.favorites.length; return;
  }
  if (state.error) {
    $('#offersGrid').innerHTML = `<div class="empty"><div class="empty-icon">⚠</div><h3>Veriler yüklenemedi</h3><p>${esc(state.error)}</p><button class="primary-btn" id="retryBtn">Tekrar Dene</button></div>`;
    $('#totalStat').textContent = '—'; $('#freeStat').textContent = '—'; $('#categoryFilters').innerHTML = '<button class="chip active">Tümü</button>'; $('#favCount').textContent = state.favorites.length;
    $('#retryBtn').onclick = load; return;
  }
  const cats = [...new Set(state.offers.map(x => x.category))];
  $('#categoryFilters').innerHTML = `<button class="chip ${!state.category ? 'active' : ''}" data-cat="">Tümü</button>` + cats.map(x => `<button class="chip ${state.category === x ? 'active' : ''}" data-cat="${esc(x)}">${esc(x)}</button>`).join('');
  const redirects = getRedirectOffers();
  const empty = `<div class="empty"><div class="empty-icon">⌕</div><h3>Aradığını bulamadık</h3><p>Farklı bir arama deneyebilir veya filtreleri temizleyebilirsin.</p><button class="primary-btn" id="clearBtn">Filtreleri Temizle</button></div>`;
  $('#offersGrid').innerHTML = renderRedirectBanner(redirects) + (state.offers.length ? state.offers.map(o => card(o.id)).join('') : (redirects.length ? '' : empty));
  $('#totalStat').textContent = state.offers.length; $('#freeStat').textContent = state.offers.filter(x => x.discountType === 'Tamamen Ücretsiz').length; $('#favCount').textContent = state.favorites.length;
  const updateLabel = $('#catalogUpdated'); if (updateLabel && state.catalogUpdatedAt) { const date = new Date(state.catalogUpdatedAt); updateLabel.textContent = Number.isNaN(date.getTime()) ? 'Katalog güncelleme tarihi mevcut değil.' : `Katalog son güncelleme: ${date.toLocaleDateString('tr-TR')}`; }
  document.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { state.category = b.dataset.cat; load(); });
  document.querySelectorAll('.card').forEach(c => c.onclick = e => { if (!e.target.closest('.heart')) openModal(c.dataset.id); });
  document.querySelectorAll('.heart').forEach(b => b.onclick = e => { e.stopPropagation(); toggleFav(b.dataset.id); });
  document.querySelectorAll('.claim-action').forEach(b => b.onclick = e => { e.stopPropagation(); claimOffer(b.dataset.id); });
  document.querySelectorAll('.vote-action').forEach(b => b.onclick = e => { e.stopPropagation(); voteOffer(b.dataset.id, b.dataset.direction); });
  document.querySelectorAll('.redirect-plan').forEach(b => b.onclick = () => showPlan(b.dataset.id));
  $('#clearBtn')?.addEventListener('click', () => { state.query = ''; state.category = ''; state.discountType = ''; $('#search').value = ''; load(); });
}

function card(id) { const o = state.offers.find(x => x.id == id), saved = state.favorites.includes(String(id)), claimed = readList('edupack-claimed').includes(String(id)); const expired = o.expires_at && Date.parse(`${o.expires_at}T23:59:59`) < Date.now(); const warnings = `${expired ? '<span class="badge" style="color:#a22;background:#ffe4e4">Süresi Doldu</span>' : ''}${o.link_status === 'broken' ? '<span class="badge" style="color:#875400;background:#fff0c2">Link çalışmıyor olabilir</span>' : ''}`; return `<article class="card" data-id="${esc(id)}"><div class="card-top"><div class="brand-icon" style="background:${esc(o.accentColor)}">${esc(o.brand.charAt(0))}</div><button class="heart ${saved ? 'saved' : ''}" data-id="${esc(id)}">${saved ? '♥' : '♡'}</button></div><span class="badge">${esc(o.discountBadge)}</span>${warnings}<h3>${esc(o.brand)}</h3><p>${esc(o.shortDesc)}</p><div class="card-footer"><span>${esc(o.category)}</span>${isStaticMode() ? '' : `<span aria-label="Topluluk oyları">▲ ${o.upCount || 0} · ▼ ${o.downCount || 0}</span>`}<button class="chip claim-action" data-id="${esc(id)}" style="padding:5px 8px">${claimed ? 'Kullanımda ✓' : 'Alındı'}</button></div></article>`; }
async function toggleFav(id) { if (!await requireLogin()) return; const key = String(id); state.favorites = state.favorites.some(x => String(x) === key) ? state.favorites.filter(x => String(x) !== key) : [...state.favorites, key]; try { localStorage.setItem('edupack-favorites', JSON.stringify(state.favorites)); } catch {} render(); }
async function claimOffer(id) { if (!await requireLogin()) return; if (isStaticMode()) { const claimed = readList('edupack-claimed'); if (!claimed.includes(String(id))) claimed.push(String(id)); try { localStorage.setItem('edupack-claimed', JSON.stringify(claimed)); } catch {} render(); return; } try { const response = await fetch('/api/user/offers/' + encodeURIComponent(id) + '/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' } }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Fırsat alınamadı.'); alert('Fırsat hesabınıza eklendi. Profilinizden takip edebilirsiniz.'); } catch (error) { alert(error.message); } }
async function voteOffer(id, direction) { if (!await requireLogin()) return; try { const response = await fetch('/api/offers/' + encodeURIComponent(id) + '/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ direction }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Oy kaydedilemedi.'); await load(); openModal(id); } catch (error) { alert(error.message); } }
function staticButton(label, handler) { const button = document.createElement('button'); button.type = 'button'; button.className = 'chip'; button.textContent = label; button.style.minHeight = '40px'; button.addEventListener('click', handler); return button; }
function setupStaticTools() {
  if (!isStaticMode()) return;
  const footer = $('#staticActions');
  if (footer) {
    footer.appendChild(staticButton('Favorilerimi İndir (JSON)', exportFavorites));
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'application/json,.json'; input.hidden = true; input.id = 'favoritesImport'; footer.appendChild(input);
    footer.appendChild(staticButton('Favorileri Geri Yükle', () => input.click()));
    input.addEventListener('change', importFavorites);
  }
  const repo = String(window.EDUPACK_CONFIG?.repoUrl || '').replace(/\/$/, '');
  if (footer && repo) {
    for (const [label, path] of [['Fırsat Öner', '/issues/new?template=firsat-oner.yml'], ['Hatalı Link Bildir', '/issues/new?template=link-bozuk.yml']]) {
      const link = document.createElement('a'); link.className = 'chip'; link.textContent = label; link.href = repo + path; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.style.minHeight = '40px'; footer.appendChild(link);
    }
  }
}
function exportFavorites() {
  if (typeof Blob !== 'function' || !window.URL || typeof URL.createObjectURL !== 'function') return alert('Bu tarayıcıda JSON indirme desteklenmiyor.');
  const blob = new Blob([JSON.stringify({ version: 1, offerIds: state.favorites.map(String) }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'edupack-favorilerim.json'; link.click(); URL.revokeObjectURL(url);
}
async function importFavorites(event) {
  const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
  if (file.size > 64 * 1024) return alert('Dosya en fazla 64 KB olabilir.');
  try {
    let raw;
    if (typeof file.text === 'function') raw = await file.text();
    else if (typeof FileReader === 'function') raw = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('Dosya okunamadı.')); reader.readAsText(file); });
    else throw new Error('Bu tarayıcı dosya okumayı desteklemiyor.');
    const payload = JSON.parse(raw);
    if (payload?.version !== 1 || !Array.isArray(payload.offerIds) || payload.offerIds.length > 500 || payload.offerIds.some(id => typeof id !== 'string' || id.length > 120)) throw new Error('Favori dosyasının biçimi geçersiz.');
    const known = new Set((await window.EduPackData.list({})).map(offer => String(offer.id)));
    state.favorites = [...new Set(payload.offerIds.filter(id => known.has(id)))];
    try { localStorage.setItem('edupack-favorites', JSON.stringify(state.favorites)); } catch {}
    render(); alert(`${state.favorites.length} favori geri yüklendi.`);
  } catch (error) { alert(error.message || 'Favori dosyası okunamadı.'); }
}
function showPlan(id) { state.discountType = ''; state.category = ''; load().then(() => { const offer = state.allOffers.find(o => o.id == id) || state.offers.find(o => o.id == id); if (offer) openModal(offer.id); }); }

function openModal(id) {
  const o = state.allOffers.find(x => x.id == id) || state.offers.find(x => x.id == id); const isFree = o.discountType === 'Tamamen Ücretsiz', isDiscounted = o.discountType === 'İndirimli';
  const notice = isDiscounted ? '<span style="display:inline-block;background:#fff0f0;color:#c43c4b;border:1px solid #ffc5c9;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;margin:10px 0 0 6px">Tamamen ücretsiz sürümü yoktur, indirimli öğrenci planıdır.</span>' : '';
  const action = isFree ? 'Ücretsiz Başvur' : isDiscounted ? 'İndirimli Plana Git' : 'Resmi Sayfaya Git';
  const voteControls = isStaticMode() ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:18px 0"><button class="chip vote-action" data-id="${esc(o.id)}" data-direction="up">👍 Faydalı (${o.upCount || 0})</button><button class="chip vote-action" data-id="${esc(o.id)}" data-direction="down">👎 Faydasız (${o.downCount || 0})</button><small style="color:var(--muted);align-self:center">Topluluk oyları</small></div>`;
  $('#modal').innerHTML = `<button class="close" id="close">×</button><div class="brand-icon" style="background:${esc(o.accentColor)}">${esc(o.brand.charAt(0))}</div><span class="badge">${esc(o.discountBadge)}</span>${notice}<h2>${esc(o.brand)}</h2><p>${esc(o.fullDesc)}</p>${voteControls}<h4>Nasıl başvurulur?</h4><ol>${(o.steps || []).map(x => `<li>${esc(x)}</li>`).join('')}</ol><h4>Şartlar ve notlar</h4><p>${esc(o.verification)}${o.notes ? ' · ' + esc(o.notes) : ''}</p><a class="primary-btn" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${action} ↗</a>`;
  $('#modalOverlay').classList.remove('hidden'); $('#close').onclick = () => $('#modalOverlay').classList.add('hidden');
}

$('#search').oninput = e => { state.query = e.target.value; load(); }; $('#sort').onchange = e => { state.sort = e.target.value; load(); }; $('#modalOverlay').onclick = e => { if (e.target.id === 'modalOverlay') e.currentTarget.classList.add('hidden'); };
document.addEventListener('keydown', event => { if (event.key === 'Escape') $('#modalOverlay')?.classList.add('hidden'); });
$('#favoritesBtn').onclick = async () => { if (!await requireLogin()) return; const ids = state.favorites.map(String); state.query = ''; state.category = ''; load().then(() => { state.offers = state.offers.filter(x => ids.includes(String(x.id))); render(); }); };
$('#themeBtn').onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : ''; try { localStorage.setItem('edupack-theme', dark ? 'dark' : 'light'); } catch {} }; try { if (localStorage.getItem('edupack-theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch {} if (!isStaticMode()) { const nav = document.querySelector('.nav-actions'); for (const [label, href] of [['Profilim ↗', 'profile.html'], ['Admin ↗', 'admin.html']]) { const link = document.createElement('a'); link.className = 'admin-link'; link.href = href; link.textContent = label; nav?.appendChild(link); } } setupStaticTools(); load();
