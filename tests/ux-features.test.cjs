// Yeni özellikler: gizli ayarlar, sürüm uç noktası, hızlı durum çipleri, sıralama ve sürüm bandı.
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const backendSource = require('./test-support/backend-source.cjs');

// --- Sunucu: kaynak kodda şifre kalmamalı ---
const rawBackend = fs.readFileSync('src/Code.js', 'utf8');
assert.ok(!/"[\p{L}]+\.\d{6}\*"/u.test(rawBackend), 'Şube şifreleri kaynak kodda olmamalı');
assert.ok(!/SECRET_SALT\s*=\s*"/.test(rawBackend), 'Oturum tuzu kaynak kodda olmamalı');
assert.ok(!/['"]1[A-Za-z0-9_-]{40,}['"]/.test(rawBackend), 'Google Sheets kimlikleri kaynak kodda olmamalı');

function serverContext(properties) {
  const store = new Map(Object.entries(properties || {}));
  const ctx = vm.createContext({
    console: { log() {}, warn() {} },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => store.has(key) ? store.get(key) : null,
      setProperty: (key, value) => store.set(key, value),
      setProperties: values => Object.entries(values).forEach(([k, v]) => store.set(k, v))
    }) },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (_, raw) => [...crypto.createHash('sha256').update(raw).digest()],
      base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url') },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput(text) { return { getContent: () => text, setMimeType() { return this; } }; } }
  });
  return { ctx, store };
}

// 1) LOCAL_SECRETS ilk istekte Script Properties'e taşınır.
{
  const { ctx, store } = serverContext();
  vm.runInContext(backendSource(), ctx);
  const pass = backendSource.secrets.BRANCH_PASSWORDS['Gebze Şubesi'];
  ctx.payload = { action: 'login', data: { branch: 'Gebze Şubesi', password: pass, includeRecords: false } };
  assert.equal(vm.runInContext('panelRequest(payload).status', ctx), 'success');
  assert.ok(store.get('BRANCH_PASSWORDS').includes('Gebze Şubesi'));
  assert.equal(store.get('SECRET_SALT'), backendSource.secrets.SECRET_SALT);
  assert.equal(JSON.parse(store.get('SHEET_IDS'))['Gebze Şubesi'], backendSource.secrets.SHEET_IDS['Gebze Şubesi']);
  assert.equal(vm.runInContext("SHEET_CONFIGS.find(c => c.displayName === 'Gebze Şubesi').id", ctx), backendSource.secrets.SHEET_IDS['Gebze Şubesi']);
}

// 1a) Yeni şube kayıtlı ayarlara eklenir; mevcut şubelerin şifre ve tablo kimlikleri değişmez.
{
  const { ctx, store } = serverContext({
    BRANCH_PASSWORDS: JSON.stringify({ 'Gebze Şubesi': 'degistirilmis.111111*' }),
    SHEET_IDS: JSON.stringify({ 'Gebze Şubesi': 'kayitli-tablo' }), SECRET_SALT: 'kayitli-salt' });
  vm.runInContext(backendSource(), ctx);
  ctx.payload = { action: 'login', data: { branch: 'Hendek Şubesi', password: backendSource.secrets.BRANCH_PASSWORDS['Hendek Şubesi'], includeRecords: false } };
  assert.equal(vm.runInContext('panelRequest(payload).status', ctx), 'success');
  const passwords = JSON.parse(store.get('BRANCH_PASSWORDS')), sheetIds = JSON.parse(store.get('SHEET_IDS'));
  assert.equal(passwords['Hendek Şubesi'], backendSource.secrets.BRANCH_PASSWORDS['Hendek Şubesi']);
  assert.equal(sheetIds['Hendek Şubesi'], backendSource.secrets.SHEET_IDS['Hendek Şubesi']);
  assert.equal(passwords['Gebze Şubesi'], 'degistirilmis.111111*');
  assert.equal(sheetIds['Gebze Şubesi'], 'kayitli-tablo');
  assert.equal(store.get('SECRET_SALT'), 'kayitli-salt');
}

// 1b) Alan doluysa eski writes: kayıtları silinir, gizli ayarlar ikinci denemede yazılır.
{
  const store = new Map([['writes:old', '["op"]'], ['writes:old:client:c', '2'], ['sale:x:op', '{}']]);
  let full = true;
  const ctx = vm.createContext({
    console: { log() {}, warn() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => store.has(key) ? store.get(key) : null,
      getProperties: () => Object.fromEntries(store),
      setProperties(values, deleteOthers) {
        if (full && !deleteOthers) throw new Error('Mülk depolama alanı kotasını aştınız.');
        if (deleteOthers) { store.clear(); full = false; }
        Object.entries(values).forEach(([k, v]) => store.set(k, v));
      }
    }) },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (_, raw) => [...crypto.createHash('sha256').update(raw).digest()],
      base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url') },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput(text) { return { getContent: () => text, setMimeType() { return this; } }; } }
  });
  vm.runInContext(backendSource(), ctx);
  const status = vm.runInContext('secretsStatus_()', ctx);
  assert.equal(status.migrationError, null);
  assert.equal(status.legacyMarkersRemoved, 2);
  assert.equal(status.BRANCH_PASSWORDS && status.SHEET_IDS && status.SECRET_SALT, true);
  assert.ok(store.has('sale:x:op'), 'Eski satış alındıları korunmalı');
  assert.ok(![...store.keys()].some(k => k.startsWith('writes:')));
}

// 2) Yerel dosya yokken Script Properties tek kaynak olur; aynı şifre aynı token'ı üretir.
{
  const { ctx } = serverContext({ BRANCH_PASSWORDS: JSON.stringify({ 'Gebze Şubesi': 'gebze.123456*' }), SHEET_IDS: JSON.stringify({ 'Gebze Şubesi': 'sheet-gebze' }), SECRET_SALT: 'salt-1' });
  vm.runInContext(rawBackend, ctx);
  ctx.payload = { action: 'login', data: { branch: 'Gebze Şubesi', password: 'gebze.123456*' } };
  const ok = vm.runInContext('panelRequest(payload)', ctx);
  assert.equal(ok.status, 'success');
  ctx.payload.data.password = 'yanlis';
  assert.equal(vm.runInContext('panelRequest(payload).status', ctx), 'error');
  ctx.payload = { action: 'login', data: { branch: 'İzmit Şubesi', password: 'gebze.123456*' } };
  assert.equal(vm.runInContext('panelRequest(payload).status', ctx), 'error', 'Tanımsız şubeye giriş yapılamaz');
}

// 3) Gizli ayar yoksa sistem açıkça hata verir, giriş açılmaz.
{
  const { ctx } = serverContext();
  vm.runInContext(rawBackend, ctx);
  ctx.payload = { action: 'login', data: { branch: 'Gebze Şubesi', password: 'x' } };
  const result = vm.runInContext('panelRequest(payload)', ctx);
  assert.equal(result.status, 'error');
  assert.match(result.message, /Sunucu ayarları eksik/);
}

// 4) Sürüm uç noktası kimlik istemez ve sürümü döndürür.
{
  const { ctx } = serverContext();
  vm.runInContext(rawBackend.replace("'__APP_VERSION__'", "'2026.12.10-abc123'"), ctx);
  const result = vm.runInContext("panelRequest({action:'getAppVersion'})", ctx);
  assert.deepEqual({ ...result }, { status: 'success', version: '2026.12.10-abc123' });
}

// --- İstemci ---
const html = fs.readFileSync('src/index.html', 'utf8');
const source = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const API_URL'));
assert.ok(source.includes("const APP_VERSION = '__APP_VERSION__'"), 'HTML sürüm yer tutucusu dağıtımda damgalanır');
assert.ok(html.includes('id="statusChips"') && html.includes('id="sortOrder"') && html.includes('id="updateBanner"'));
assert.ok(!source.includes("styleEl.innerHTML = `.custom-table tr:nth-child"), 'Satır başına <style> eklenmemeli');

const elements = new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id, { id, value: '', innerHTML: '', textContent: '', hidden: true, dataset: {}, children: [], options: [], style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return true; } }, addEventListener() {}, appendChild(x) { this.children.push(x); }, setAttribute() {} });
  return elements.get(id);
}
const store = new Map();
const ctx = vm.createContext({ console, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {}, AbortController, navigator: { onLine: true },
  window: { addEventListener() {}, innerWidth: 1400 }, document: { getElementById: el, addEventListener() {}, createElement() { return { style: { setProperty() {} } }; }, createDocumentFragment() { return { appendChild() {} }; }, querySelectorAll() { return []; } },
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
  sessionStorage: { getItem() { return 'token'; } }, location: { reload() {} }, fetch() { throw Error('Unexpected real network'); } });
vm.runInContext(source, ctx);
const run = code => vm.runInContext(code, ctx);

run(`allRecords = [
  {name:'A', contact:'05550000001', status:'aranmadı', date:'01.12.2026 10:00:00', lastUpdatedAt:''},
  {name:'B', contact:'05550000002', status:'arandı', result:'Tekrar Aranacak', note:'akşam', date:'03.12.2026 10:00:00', lastUpdatedAt:'09.12.2026 12:00:00'},
  {name:'C', contact:'05550000003', status:'arandı', result:'Satışa Döndü', isOrder:'Evet', amount:1500, customerNo:'9', date:'02.12.2026 10:00:00', lastUpdatedAt:'10.12.2026 09:00:00'},
  {name:'Ç', contact:'05550000004', status:'arandı', result:'Bilgi verildi, olumsuz', note:'pahalı', date:'05.12.2026 10:00:00'},
  {name:'D', contact:'05550000005', status:'arandı', result:'Müşteri Mağazaya Gelecek', note:'cuma', date:'04.12.2026 10:00:00'},
  {name:'', contact:'', customerNo:''}
]; missingInfoRecords = [];`);

assert.equal(run("allRecords.filter(r => matchesStatusFilter(r, 'olumsuz')).length"), 1);
assert.equal(run("allRecords.filter(hasCustomerData).filter(r => matchesStatusFilter(r, 'tekrar')).length"), 1);
assert.equal(run("allRecords.filter(hasCustomerData).filter(r => matchesStatusFilter(r, 'aranmadı')).length"), 1);

const order = sort => run(`sortRecords(allRecords.filter(hasCustomerData), '${sort}').map(r => r.name).join('')`);
assert.equal(order('default'), 'ABCÇD');
assert.equal(order('newest'), 'ÇDBCA');
assert.equal(order('oldest'), 'ACBDÇ');
assert.equal(order('uncalledFirst')[0], 'A');
assert.equal(order('callbackFirst').slice(0, 2), 'BA');
assert.equal(order('lastUpdated').slice(0, 2), 'CB');
assert.equal(order('name'), 'ABCÇD');

// Çipler sayıları gösterir; eksik bilgi çipi yalnızca kayıt varsa görünür.
el('filterStatus').value = '';
run('renderStatusChips()');
const chips = el('statusChips').innerHTML;
assert.match(chips, /Tümü<span class="chip-count">5<\/span>/);
assert.match(chips, /Olumsuz<span class="chip-count">1<\/span>/);
assert.ok(!chips.includes('Eksik Bilgi'));
assert.match(chips, /aria-pressed="true"[^>]*>.*Tümü/);

// Tercihler tarayıcıda saklanır, bozuk değerde varsayılana döner.
run("savePreference('pageSize', 25)");
assert.equal(store.get('panel-pref-pageSize'), '25');
assert.equal(run("loadPreference('missing', 'x')"), 'x');

// Sürüm bandı yalnızca damgalı ve farklı sürümde açılır.
assert.equal(run("isStampedVersion('__APP_VERSION__')"), false);
assert.equal(run("isStampedVersion('2026.12.10-abc')"), true);

console.log('PASS: secrets moved to Script Properties; version endpoint; status chips with counts; sort orders; preferences; version banner guards.');

// Geciken: aranmamış ve başvurduğu günün üzerinden en az 3 takvim günü geçmiş müşteri (CRM ile aynı kural).
{
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('.') + '.' + d.getFullYear() + ' 23:50:00'; };
  ctx.waiting = [
    { name: 'Bugün', contact: '1', status: 'aranmadı', date: day(0) },
    { name: 'İki gün', contact: '2', status: '', date: day(2) },
    { name: 'Üç gün', contact: '3', status: 'aranmadı', date: day(3) },
    { name: 'On gün', contact: '4', status: '', date: day(10) },
    { name: 'Arandı', contact: '5', status: 'arandı', result: 'Tekrar Aranacak', date: day(10) },
    { name: 'Tarihsiz', contact: '6', status: 'aranmadı', date: '' }
  ];
  assert.equal(run("waiting.filter(r => matchesStatusFilter(r, 'geciken')).map(r => r.name).join()"), 'Üç gün,On gün');
  run('checkUncalledCustomers(waiting)');
  assert.equal(el('uncalledCount').textContent, '5');
  assert.equal(el('overdueCount').textContent, '2');
  assert.equal(el('callbackCount').textContent, '1');
}
// Filtreler görünür durur.
const filterBar = html.slice(html.indexOf('class="filters"'), html.indexOf('class="list-bar"'));
for (const id of ['monthFilter', 'filterStatus', 'sortOrder']) assert.ok(filterBar.includes(`id="${id}"`), id);
assert.ok(filterBar.includes('resetFilters()') && html.includes("showQueue('geciken')"));

// Kullanım rehberi paneldeki adları ve kuralları aynen anlatır; biri değişirse rehber de güncellenmelidir.
{
  const page = fs.readFileSync('src/index.html', 'utf8');
  const guide = page.slice(page.indexOf('<dialog id="guideModal"'), page.indexOf('</dialog>'));
  assert.ok(page.includes('onclick="openGuide()"') && guide.length > 500);
  const tasks = page.slice(page.indexOf('<section class="tasks"'), page.indexOf('<section id="customerList"'));
  const cards = [...tasks.matchAll(/<\/strong><span>([^<]+)<\/span>/g)].map(m => m[1]);
  assert.equal(cards.length, 5);
  assert.deepEqual([...guide.matchAll(/<dt class="t-[a-z]+">([^<]+)<\/dt>/g)].map(m => m[1]), cards);
  assert.ok(guide.includes(page.match(/OVERDUE_DAYS = (\d+)/)[1] + ' gün veya daha uzun'));
  assert.ok(guide.includes('Günde ' + page.match(/dailyTarget = (\d+)/)[1] + ' arama'));
}
console.log('PASS: usage guide matches the panel.');
