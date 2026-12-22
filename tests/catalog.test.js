const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'catalog.json'), 'utf8'));
test('katalog geçerli ve benzersiz kimliklere sahip', () => { assert.equal(catalog.schemaVersion, 1); assert.ok(catalog.offers.length >= 25); const ids = catalog.offers.map(item => item.id); assert.equal(new Set(ids).size, ids.length); assert.ok(catalog.offers.every(item => /^https?:\/\//.test(item.url))); });
test('katalog fiyat alanları güvenli', () => { assert.ok(catalog.offers.every(item => Number.isFinite(item.estimatedMonthlyValue) && item.estimatedMonthlyValue >= 0 && Number.isFinite(item.studentMonthlyPrice) && item.studentMonthlyPrice >= 0)); });
