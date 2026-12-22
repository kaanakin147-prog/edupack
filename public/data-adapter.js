(function () {
  const config = window.EDUPACK_CONFIG || { mode: 'server', repoUrl: '' };
  const paidBrands = ['Spotify', 'YouTube', 'Apple Music', 'Adobe', 'Grammarly', 'Dropbox', 'Cursor', 'Todoist'];
  const creditBrands = ['Azure', 'Amazon Prime', 'DigitalOcean', 'Perplexity', 'Oracle Cloud'];
  async function catalog() {
    const response = await fetch('catalog.json', { cache: 'no-store' });
    if (!response.ok) throw Error('Katalog yüklenemedi.');
    const data = await response.json();
    return data;
  }
  async function list(params = {}) {
    if (config.mode !== 'static') {
      const query = new URLSearchParams(params);
      const response = await fetch('/api/offers?' + query);
      if (!response.ok) throw Error('Fırsat API yanıt vermedi.');
      return response.json();
    }
    const data = await catalog();
    let rows = (data.offers || []).filter(offer => offer.active !== false).map(offer => {
      const brand = offer.brand || offer.title;
      const discountType = offer.discountType || (creditBrands.some(name => brand.includes(name)) ? 'Ücretsiz Kredi/Deneme' : paidBrands.some(name => brand.includes(name)) || offer.studentMonthlyPrice > 0 ? 'İndirimli' : 'Tamamen Ücretsiz');
      const safeUrl = /^https?:\/\//i.test(String(offer.url || '')) ? String(offer.url) : '#';
      return { id: offer.id, brand, title: offer.title || brand, category: offer.category || 'Diğer', discountType, discountBadge: offer.discountBadge || (discountType === 'Tamamen Ücretsiz' ? 'Öğrencilere ücretsiz' : 'Öğrenci fırsatı'), shortDesc: offer.shortDesc || offer.description || '', fullDesc: offer.description || offer.shortDesc || '', verification: 'Katalog bilgisi', steps: [], notes: '', url: safeUrl, accentColor: offer.accentColor || '#6756e8', isFeatured: Boolean(offer.isFeatured), estimatedMonthlyValue: Number(offer.estimatedMonthlyValue || 0), studentMonthlyPrice: Number(offer.studentMonthlyPrice || 0), upCount: 0, downCount: 0, expires_at: offer.expires_at || null, link_status: offer.link_status || 'unknown', catalogUpdatedAt: data.updatedAt || null };
    });
    const q = String(params.q || '').toLocaleLowerCase('tr-TR');
    if (q) rows = rows.filter(offer => `${offer.brand} ${offer.title} ${offer.shortDesc} ${offer.category}`.toLocaleLowerCase('tr-TR').includes(q));
    if (params.category) rows = rows.filter(offer => offer.category === params.category);
    if (params.discountType) rows = rows.filter(offer => offer.discountType === params.discountType);
    if (params.sort === 'az') rows.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
    return rows;
  }
  window.EduPackData = { config, list, catalog };
})();
