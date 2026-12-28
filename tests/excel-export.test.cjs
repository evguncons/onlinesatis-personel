// Excel çıktısı ekrandaki süzülmüş listeyi, aynı sırayla ve biçimli olarak verir.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const html = fs.readFileSync('src/index.html', 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const API_URL'));
const elements = new Map(), clicks = [], blobs = [], toasts = [];
function element() {
  return { value: '', innerHTML: '', textContent: '', style: {}, children: [], options: [], selectedIndex: 0, appendChild(c) { this.children.push(c); }, remove() {},
    click() { clicks.push(this.download); }, addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => true } };
}
const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
const ctx = vm.createContext({ console, TextEncoder, Blob: class { constructor(parts) { blobs.push(Buffer.concat(parts.map(p => Buffer.from(p)))); } },
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, window: { addEventListener() {}, innerWidth: 1280 },
  document: { getElementById: get, addEventListener() {}, createElement: element, createDocumentFragment: element, body: element() },
  sessionStorage: { getItem: () => 'test' }, navigator: { onLine: true }, setTimeout: () => 0, clearTimeout() {}, setInterval() {}, AbortController });
vm.runInContext(script, ctx);
const run = source => vm.runInContext(source, ctx);
ctx.showToast = message => toasts.push(message);
const now = new Date(), past = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('.') + '.' + d.getFullYear() + ' 09:30:00'; };
const base = { branch: 'Kavacık Şubesi', sheetName: 'ARALIK 2026', isOrder: 'Hayır', amount: '' };
ctx.fixtures = [
  { ...base, rowIndex: 2, name: 'Ayşe <Şahin> & Oğlu', contact: '05550000001', customerNo: '00123', status: 'aranmadı', category: 'Mobilya', product: '=HYPERLINK("x")', date: past(5), media: 'Instagram' },
  { ...base, rowIndex: 3, name: 'Bugün Gelen', contact: '05550000002', status: '', product: 'Baza', date: past(0) },
  { ...base, rowIndex: 4, name: 'Satış Yapılan', contact: '05550000003', customerNo: 'M9', status: 'arandı', result: 'Satışa Döndü', isOrder: 'Evet', amount: 12500.5, note: 'Takım aldı\nCuma teslim', date: past(1), lastUpdatedAt: past(0) },
  { ...base, rowIndex: 5, name: 'Tutarsız Satış', contact: '05550000004', status: 'arandı', result: 'Satışa Döndü', isOrder: 'Evet', amount: '', date: past(2) },
  { ...base, rowIndex: 6, name: 'Tekrar Aranan', contact: '05550000005', status: 'arandı', result: 'Tekrar Aranacak', note: 'akşam', date: past(9) }
];
run("currentBranch='Kavacık Şubesi'; allRecords=deduplicateRecords(normalizeCustomerRecords(fixtures))");
get('filterStatus').options = [{ value: '', text: 'Tüm durumlar' }, { value: 'geciken', text: 'Geciken' }];
const sheetOf = file => { const text = file.toString('utf8'), start = text.indexOf('<worksheet'); return text.slice(start, text.indexOf('</worksheet>') + 12); };
const names = sheet => ['Ayşe', 'Bugün Gelen', 'Satış Yapılan', 'Tutarsız Satış', 'Tekrar Aranan'].filter(name => sheet.includes(name));

run('exportToExcel()');
let sheet = sheetOf(blobs.at(-1));
assert.equal(clicks.at(-1), 'Kavacık Şubesi - Aralık 2026 - Tüm müşteriler.xlsx');
assert.equal(names(sheet).length, 5);
assert.ok(sheet.includes('Ayşe &lt;Şahin&gt; &amp; Oğlu'), 'Text must be escaped');
assert.ok(!sheet.includes('<f>') && sheet.includes('=HYPERLINK(&quot;x&quot;)'), 'Cell text must never become a formula');
assert.ok(sheet.includes('>00123<'), 'Leading zeros must survive');
assert.ok(sheet.includes('<v>12500.5</v>') && sheet.includes('Tutar eksik'));
assert.ok(sheet.includes('state="frozen"') && sheet.includes('<autoFilter ref="A5:M10"/>'));
if (process.argv[2]) fs.writeFileSync(process.argv[2], blobs.at(-1));

// Durum filtresi, arama ve sıralama dosyaya aynen yansır.
get('filterStatus').value = 'geciken'; get('filterStatus').selectedIndex = 1;
run('exportToExcel()');
sheet = sheetOf(blobs.at(-1));
assert.deepEqual(names(sheet), ['Ayşe']);
assert.ok(sheet.includes('Liste: Geciken') && sheet.includes('1 müşteri'));
assert.equal(clicks.at(-1), 'Kavacık Şubesi - Aralık 2026 - Geciken.xlsx');
get('filterStatus').value = ''; get('searchInput').value = 'tekrar: aranan';
run('exportToExcel()');
get('searchInput').value = 'Tekrar Aranan';
run('exportToExcel()');
assert.deepEqual(names(sheetOf(blobs.at(-1))), ['Tekrar Aranan'], 'Freshly typed search must apply');
get('searchInput').value = '';
get('sortOrder').value = 'oldest';
run('exportToExcel()');
sheet = sheetOf(blobs.at(-1));
const order = JSON.parse(run('JSON.stringify(currentFilteredData.map(r => r.name))'));
assert.equal(order[0], 'Tekrar Aranan');
const positions = order.map(name => sheet.indexOf('>' + name.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;') + '<'));
assert.ok(positions.every((at, i) => at > 0 && (!i || at > positions[i - 1])), 'Rows follow the on-screen order');

// Boş listede dosya inmez.
const before = clicks.length;
get('searchInput').value = 'böyle biri yok';
run('exportToExcel()');
assert.equal(clicks.length, before);
assert.match(toasts.at(-1), /müşteri yok/);
console.log('PASS: Excel export follows filter, search and sort; formatted, escaped, no formulas.');

// Kontrol listesi: her satır yalnızca kendi tutarıyla yazılır, aynı müşterinin satışı iki kez toplanmaz.
get('sortOrder').value = 'default'; get('searchInput').value = '';
ctx.wrong = { ...base, rowIndex: 9, name: 'Çelişkili', contact: '05550000009', customerNo: 'M7', status: 'arandı', result: 'Bilgi verildi, olumsuz', isOrder: 'Evet', amount: 29889, date: past(3),
  referralHistory: [{ ...base, rowIndex: 8, name: 'Çelişkili', contact: '05550000009', customerNo: 'M7', status: 'arandı', result: 'Tekrar Aranacak', isOrder: 'Evet', amount: 1000, date: past(6) }] };
run("allRecords=deduplicateRecords(normalizeCustomerRecords([wrong])); checkMissingInfo(allRecords); activeFilterMode='conflict'; exportToExcel()");
sheet = sheetOf(blobs.at(-1));
assert.ok(sheet.includes('Liste: Sonucu hatalı satışlar') && sheet.includes('2 kayıt') && /Ciro [^<]*30\.889/.test(sheet), 'Check list totals');
run("activeFilterMode='default'");
console.log('Excel check list passed.');
