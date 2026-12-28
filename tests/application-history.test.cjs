// CRM, aynı ay yeniden başvuran müşteriye (taksit, elle, Excel, WhatsApp) yeni "aranmadı" satırı açar.
// Panel daha önce aranmış müşteriyi son görüşmesiyle, hiç aranmamış müşteriyi son başvurusuyla göstermeli; geçmişi göstermeli,
// yalnızca açık satıra yazmalı ve etiketi müşteriye göndermemelidir.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const backend = require('./test-support/backend-source.cjs')();
const sheetName = 'ARALIK 2026';
const TAG = 'TAKSİT BAŞVURUSU #355 (25.12.2026): TELEFON ; ÖNCEKİ KAYIT: 21.12.2026 LİMİT ÖĞREN (Olumsuz)';
const row = (date, status, phone, category, product, result = '', note = '') =>
    [date, 'Gölcük', status, 'Test Müşteri', phone, '', 'Web', category, product, result, note, '', 'Hayır', '', ''];
let rows = [
    row('21.12.2026 10:00', 'arandı', '0555 123 45 67', 'LİMİT ÖĞREN', '', 'Olumsuz', 'Limit Yetersiz'),
    row('22.12.2026 10:00', 'arandı', '0555 999 00 11', 'Mobilya', 'Koltuk', 'Tekrar Aranacak'),
    row('26.12.2026 11:30', 'aranmadı', '5551234567', 'Elektronik', TAG)
];
const writes = [];
const sheet = {
    getName: () => sheetName, getMaxColumns: () => 15, getMaxRows: () => 100, getLastRow: () => rows.length + 1,
    getRange: (r, c, n, w) => ({
        getValues: () => rows.slice(r - 2, r - 2 + n).map(x => x.slice(0, w)),
        setValues: values => { writes.push(r); values.forEach((v, i) => rows[r - 2 + i].splice(0, v.length, ...v)); },
        setNumberFormat() {}
    })
};
const server = vm.createContext({ SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush() {} },
    Utilities: { formatDate: () => '26.12.2026 12:00' } });
vm.runInContext(backend, server);
vm.runInContext('writeLastUpdatedAt_ = function () {};', server);
const read = () => JSON.parse(JSON.stringify(vm.runInContext(`readRecentRecords_('Gölcük Şubesi', '2026-12')`, server)));

const loaded = read();
assert.equal(loaded.error, undefined);
assert.equal(loaded.records.length, 2);
const shownCustomer = loaded.records.find(item => item.referralCount === 2);
assert.deepEqual([shownCustomer.rowIndex, shownCustomer.status, shownCustomer.result], [2, 'arandı', 'Olumsuz'], 'A called customer keeps the last outcome');
// Geçmiş görünümü, yeni başvuru satırı açıkken de doğru olmalı.
const opened = (item, rowIndex) => ({ ...item.referralHistory.find(entry => entry.rowIndex === rowIndex),
    referralHistory: item.referralHistory, referralCount: item.referralCount, existingSales: item.existingSales });
const customer = opened(shownCustomer, 4);
assert.equal(customer.status, 'aranmadı');

// Sonuç yalnızca açık satıra yazılır; eski başvurunun sonucu değişmez, ürün etiketi korunur.
const oldRow = [...rows[0]];
server.update = { branch: 'Gölcük Şubesi', sheetName, rowIndex: 4, status: 'arandı', result: 'Tekrar Aranacak', note: 'Akşam ara' };
assert.equal(vm.runInContext('updateCustomer_(update).status', server), 'success');
assert.deepEqual([...new Set(writes)], [4]);
assert.deepEqual(rows[0], oldRow);
assert.equal(rows[2][9], 'Tekrar Aranacak');
assert.equal(rows[2][8], TAG);

// Taksit etiketi olmayan tekrar başvuru: aynı telefonun üçüncü satırı da kendi satırı olarak açılır ve yazılır.
const REPEAT = 'KLİMA ; ÖNCEKİ KAYIT: 26.12.2026 Elektronik (Tekrar Aranacak)';
rows.push(row('27.12.2026 09:00', 'aranmadı', '+90 555 123 45 67', 'Beyaz Eşya', REPEAT));
const shownThird = read().records.find(item => item.referralCount === 3);
assert.deepEqual([shownThird.rowIndex, shownThird.result], [4, 'Tekrar Aranacak'], 'The latest call represents the customer');
const third = opened(shownThird, 5);
const before = rows.slice(0, 3).map(r => [...r]);
writes.length = 0;
server.update = { branch: 'Gölcük Şubesi', sheetName, rowIndex: third.rowIndex, status: 'arandı', result: 'Bilgi verildi, olumsuz', note: 'Fiyat' };
assert.equal(vm.runInContext('updateCustomer_(update).status', server), 'success');
assert.deepEqual([...new Set(writes)], [5]);
assert.deepEqual(rows.slice(0, 3), before, 'Earlier applications of the same phone stay untouched');
assert.equal(rows[3][9], 'Bilgi verildi, olumsuz');

const html = fs.readFileSync('src/index.html', 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const API_URL'));
const elements = new Map();
const element = () => {
    const classes = new Set();
    return { value: '', innerHTML: '', textContent: '', style: {}, children: [], options: [], addEventListener() {}, appendChild(c) { this.children.push(c); }, focus() {},
        classList: { add: (...n) => n.forEach(x => classes.add(x)), remove: (...n) => n.forEach(x => classes.delete(x)),
            contains: x => classes.has(x), toggle: (x, on) => (on ? classes.add(x) : classes.delete(x)) } };
};
const get = id => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
const ctx = vm.createContext({ console, window: { addEventListener() {}, innerWidth: 1280 },
    document: { getElementById: get, addEventListener() {}, querySelectorAll: () => [], createElement: element, createDocumentFragment: element, body: { style: {} } },
    navigator: { onLine: true }, sessionStorage: { getItem: () => null }, setTimeout: () => 0, clearTimeout() {}, setInterval() {}, AbortController,
    fetch() { throw new Error('Unexpected real network'); } });
vm.runInContext(script, ctx);
const run = source => JSON.parse(JSON.stringify(vm.runInContext(source, ctx) ?? null));
const apps = item => { ctx.fixture = item; return run('getApplicationHistory(fixture)').map(a => [a.date, a.label, a.product, a.result, a.elsewhere]); };

// Aynı şubedeki önceki kayıt bir kez, kendi satırından gelir; hücredeki notla ikilenmez.
assert.deepEqual(apps(customer), [
    ['25.12.2026', 'Elden taksit başvurusu', 'TELEFON', '', false],
    ['21.12.2026', 'Limit öğren', '', 'Olumsuz', false]
]);
// Önceki kayıt başka şubedeyse yalnızca hücrede yazan tarih, tür ve sonuç görünür.
const alone = { ...customer, referralHistory: [], existingSales: [] };
assert.deepEqual(apps(alone)[1], ['21.12.2026', 'Limit öğren', '', 'Olumsuz', true]);
run('renderCustomerHistory(fixture)');
let shown = get('customerHistory').innerHTML;
assert.equal(get('customerHistory').classList.contains('hidden'), false);
assert.match(shown, /Başvurular \(2\)/);
assert.match(shown, /Bu şubenin listesinde değil/);
assert.match(shown, /Şu an açık olan kayıt/);
assert.match(shown, /Aranmadı/);
assert.ok(!shown.includes('0 satış'), 'No empty sales counter when only applications are listed');

// Etiketsiz tekrar başvurular: tür kendi kategorisi, tarih satırın tarihidir; bütün satırlar listelenir.
assert.deepEqual(apps(third), [
    ['27.12.2026', 'Beyaz Eşya', 'KLİMA', '', false],
    ['25.12.2026', 'Elden taksit başvurusu', 'TELEFON', 'Tekrar Aranacak', false],
    ['21.12.2026', 'Limit öğren', '', 'Olumsuz', false]
]);
assert.deepEqual(apps({ ...third, referralHistory: [], existingSales: [] }), [
    ['27.12.2026', 'Beyaz Eşya', 'KLİMA', '', false],
    ['26.12.2026', 'Elektronik', '', 'Tekrar Aranacak', true]
]);
// Aynı gün başka şubeden gelen önceki kayıt, açık satırın kendi tarihiyle karışıp gizlenmez.
assert.equal(apps({ ...alone, product: 'TAKSİT BAŞVURUSU #7 (26.12.2026): TV ; ÖNCEKİ KAYIT: 26.12.2026 LİMİT ÖĞREN' }).length, 2);

// Tarih ve sonuç yazılmamış olabilir.
assert.deepEqual(apps({ ...alone, product: 'TAKSİT BAŞVURUSU #9: Tablet ; ÖNCEKİ KAYIT: 20.12.2026 Mobilya' }), [
    ['26.12.2026', 'Elden taksit başvurusu', 'Tablet', '', false],
    ['20.12.2026', 'Mobilya', '', '', true]
]);
// Eski usul: etiket mevcut ürünün sonunda ve tarihsiz.
const legacy = { ...alone, category: "'LİMİT ÖĞREN", product: 'Koltuk ; TAKSİT BAŞVURUSU #12: Buzdolabı', status: 'arandı', result: 'Olumsuz' };
assert.deepEqual(apps(legacy), [
    ['', 'Elden taksit başvurusu', 'Buzdolabı', 'Olumsuz', false],
    ['26.12.2026', 'Limit öğren', 'Koltuk', 'Olumsuz', false]
]);
run('renderCustomerHistory(fixture)');
assert.match(get('customerHistory').innerHTML, /Tarih yok/);
// Etiketsiz ürün olduğu gibi kalır ve tek başvuruda bölüm açılmaz.
assert.equal(apps({ ...alone, product: 'Koltuk ; sehpa' }).length, 1);
assert.equal(run(`formatProductCell('Koltuk ; sehpa')`), 'Koltuk ; sehpa');
assert.equal(run(`formatProductCell(${JSON.stringify(TAG)})`), 'Elden taksit başvurusu: TELEFON');

// Müşteriye giden WhatsApp metninde etiket, tarih veya önceki sonuç bulunmaz.
const message = product => decodeURIComponent(run(`getWhatsAppUrl('05551234567','Ada',${JSON.stringify(product)},'Elektronik')`));
assert.match(message(TAG), /İlgilendiğiniz TELEFON hakkında/);
assert.ok(!/BAŞVURUSU|ÖNCEKİ|Olumsuz|355/.test(message(TAG)));
assert.match(message('Koltuk ; TAKSİT BAŞVURUSU #12: Buzdolabı'), /İlgilendiğiniz Buzdolabı hakkında/);
for (const product of [REPEAT, 'KLİMA ; ÖNCEKİ KAYIT:  LİMİT ÖĞREN (Olumsuz)']) {
    assert.match(message(product), /İlgilendiğiniz KLİMA hakkında/);
    assert.equal(run(`formatProductCell(${JSON.stringify(product)})`), 'KLİMA');
}
assert.match(message(' ; ÖNCEKİ KAYIT: 21.12.2026 LİMİT ÖĞREN (Olumsuz)'), /İlgilendiğiniz Elektronik hakkında/);
assert.match(message('Koltuk'), /İlgilendiğiniz Koltuk hakkında/);
assert.match(message(''), /İlgilendiğiniz Elektronik hakkında/);

// Üç kez başvuran müşteri: durumunu yalnızca son başvurusu belirler, en fazla bir "aranmadı" sayılır.
const three = (...statuses) => statuses.map((status, i) => row(`0${i * 4 + 1}.12.2026 10:00`, status, '05550001122', 'Mobilya', `Ürün ${i + 1}`, status === 'arandı' ? 'Olumsuz' : ''));
const pick = list => {
    rows = list;
    const server = read().records;
    ctx.rawRows = server.flatMap(r => r.referralHistory);
    const client = run('deduplicateRecords(normalizeCustomerRecords(rawRows))');
    assert.deepEqual(client.map(r => r.rowIndex), server.map(r => r.rowIndex), 'Server and client pick the same row');
    ctx.fixtureList = server;
    run('allRecords=deduplicateRecords(normalizeCustomerRecords(fixtureList));checkUncalledCustomers(allRecords)');
    return { records: server, uncalled: run('allRecords.filter(isUncalledRecord).length') };
};
let result = pick(three('aranmadı', 'aranmadı', 'aranmadı'));
assert.equal(result.records.length, 1);
assert.equal(result.records[0].rowIndex, 4);
assert.equal(result.uncalled, 1, 'Three uncalled applications count once');
assert.match(get('uncalledMessage').textContent, /^1 müşteri/);
ctx.fixture = result.records[0];
run('renderCustomerHistory(fixture)');
shown = get('customerHistory').innerHTML;
assert.equal(shown.split('Aranmadı<').length - 1, 1, 'Only the last application reads Aranmadı');
assert.equal(shown.split('Yeniden başvurdu<').length - 1, 2);
result = pick(three('aranmadı', 'aranmadı', 'arandı'));
assert.equal(result.records[0].rowIndex, 4, 'Older uncalled rows do not bring a called customer back');
assert.equal(result.uncalled, 0);
// Daha önce aranmış müşteri yeniden başvurunca "aranmadı" olarak geri düşmez; son görüşmesinin sonucuyla kalır.
result = pick(three('arandı', 'arandı', 'aranmadı'));
assert.equal(result.uncalled, 0, 'A customer who was already called does not return as uncalled');
assert.equal(result.records[0].rowIndex, 3, 'The latest call represents the customer');
ctx.fixture = result.records[0];
assert.deepEqual([run('getRowStatus(fixture).label'), run('isOverdueRecord(fixture)'), run('getReapplication(fixture).date')], ['Olumsuz', false, '09.12.2026 10:00']);
run('renderCustomerHistory(fixture)');
shown = get('customerHistory').innerHTML;
assert.ok(!shown.includes('Aranmadı<'));
assert.equal(shown.split('Yeniden başvurdu<').length - 1, 1, 'The new application stays visible in the history');
result = pick(three('arandı', 'aranmadı', 'aranmadı'));
assert.deepEqual([result.records.length, result.records[0].rowIndex, result.uncalled], [1, 2, 0]);
// Diğer sonuçlar da korunur; satış yeni başvuruya kopyalanmaz, ciro iki kez sayılmaz.
for (const [outcome, label] of [['Tekrar Aranacak', 'Tekrar aranacak'], ['Müşteri Mağazaya Gelecek', 'Mağazaya gelecek'], ['Satışa Döndü', 'Satışa döndü']]) {
    const list = three('arandı', 'aranmadı');
    list[0][9] = outcome;
    if (label === 'Satışa döndü') { list[0][12] = 'Evet'; list[0][13] = 15000; }
    result = pick(list);
    ctx.fixture = result.records[0];
    assert.equal(run('getRowStatus(fixture).label'), label);
    assert.equal(result.uncalled, 0);
    const summary = run('getCustomerHistorySummary(fixture)');
    assert.deepEqual([summary.saleCount, summary.totalRevenue], label === 'Satışa döndü' ? [1, 15000] : [0, 0]);
}
// Son görüşmeden sonra yeni başvuru yoksa etiket çıkmaz.
ctx.fixture = pick(three('aranmadı', 'arandı')).records[0];
assert.equal(run('getReapplication(fixture)'), null);
// Geriye dönük tarihli kayıt alta eklense de son başvuru ve son görüşme tarihe göre bulunur.
for (const status of ['aranmadı', 'arandı']) {
    const backdated = three(status, status);
    result = pick([backdated[1], backdated[0]]);
    assert.equal(result.records[0].rowIndex, 2);
    assert.equal(result.uncalled, status === 'aranmadı' ? 1 : 0);
}

// Hücre metni HTML olarak çalışmaz.
ctx.fixture = { ...alone, product: 'TAKSİT BAŞVURUSU #1: <img src=x> ; ÖNCEKİ KAYIT: 01.12.2026 <b>x</b> (<i>y</i>)' };
run('renderCustomerHistory(fixture)');
assert.ok(!/<img|<b>|<i>y/.test(get('customerHistory').innerHTML));
console.log('PASS: repeat applications open as the editable row, all applications are listed with date, type and result, only the open row is written, and WhatsApp text carries no CRM tag.');

// Düzenleme penceresi: geçmiş tek listede toplanır, hiçbir kayıt iki kez yazılmaz.
{
  const page = require('node:fs').readFileSync('src/index.html', 'utf8');
  assert.ok(!page.includes('class="history-list"'), 'History must stay a single list');
  const dialog = page.slice(page.indexOf('<form id="editForm"'), page.indexOf('</form>', page.indexOf('<form id="editForm"')));
  for (const id of ['m_rowIndex','m_sheetName','m_branch','m_date','m_name','m_contact','m_category','m_product','m_status','m_result','m_note','m_amount','m_isOrder','m_customerNo','customerHistory'])
    assert.equal(dialog.split(`id="${id}"`).length - 1, 1, id);
  assert.ok(dialog.indexOf('id="m_result"') < dialog.indexOf('id="m_amount"') && dialog.indexOf('id="m_amount"') < dialog.indexOf('id="m_note"'));
}
