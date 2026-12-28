// CRM satır silerse/eklerse açık paneldeki satır numaraları kayar. Kayıt yalnızca kendi müşterisinin satırına yazılmalı.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const backend = require('./test-support/backend-source.cjs')();
const html = fs.readFileSync('src/index.html', 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const API_URL'));
const branch = 'Gebze Şubesi', sheetName = 'ARALIK 2026';
const plain = value => JSON.parse(JSON.stringify(value));

const row = (date, name, phone, extra = {}) =>
    Object.assign([date, 'Gebze', 'aranmadı', name, phone, '', 'Web', 'Mobilya', 'Masa', '', '', '', 'Hayır', '', '', '', ''], extra);
const ALI = () => row('20.12.2026 10:00', 'ALİ', '05550000001');
const BERK = () => row(new Date('2026-12-21T07:30:00Z'), 'BERK', 5550000002); // tarih hücresi + baştaki sıfırı düşmüş telefon
const CEM = () => row('22.12.2026 12:00', 'CEM', '0555 000 00 03');

let rows = [], cache = new Map();
const sheet = {
    getName: () => sheetName, getLastRow: () => rows.length + 1, getMaxRows: () => rows.length + 1, getMaxColumns: () => 17,
    deleteRow(r) { rows.splice(r - 2, 1); },
    getRange: (r, c, n = 1, w = 1) => ({
        getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: w }, (_, j) => r + i === 1 ? 'Başlık' : rows[r - 2 + i]?.[c - 1 + j] ?? '')),
        setValues(values) { values.forEach((v, i) => v.forEach((x, j) => { if (r + i > 1) rows[r - 2 + i][c - 1 + j] = x; })); },
        setNumberFormat() {}
    })
};
const server = vm.createContext({ Date, console: { warn() {} },
    SpreadsheetApp: { openById: () => ({ getSheetByName: name => name === sheetName ? sheet : null, getSheets: () => [sheet] }), flush() {} },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: () => '28.12.2026 12:00', DigestAlgorithm: { SHA_256: 'sha' },
        computeDigest: (_, text) => [...Buffer.from(text)], base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url') } });
vm.runInContext(backend, server);
const call = (fn, ...args) => { server.args = args; return plain(vm.runInContext(`${fn}(...args)`, server)); };
const list = () => plain(vm.runInContext(`readRecentRecords_('${branch}','2026-12')`, server)).records;
const reset = (...items) => { rows = items; cache = new Map(); };
const identity = ({ date, contact, name }) => ({ date, contact, name });
const edit = (record, changes = {}) => ({ branch, sheetName, rowIndex: String(record.rowIndex), date: record.date, name: record.name, contact: record.contact,
    status: 'arandı', result: 'Tekrar Aranacak', note: 'Akşam ara', isOrder: 'Hayır', amount: '', ...changes });
let operation = 0;
const payload = (record, changes, extra = {}) => ({ operationId: 'row-identity-' + (++operation), data: edit(record, changes), match: [identity(record)], ...extra });
const notes = () => rows.map(r => r[3] + ':' + r[10]);
const byName = name => list().find(item => item.name === name);

// 1) Satırlar yerindeyken doğrudan yazılır.
reset(ALI(), BERK(), CEM());
assert.equal(byName('BERK').date, '21.12.2026 10:30');
assert.equal(call('updateCustomerOnce_', payload(byName('BERK'))).status, 'success');
assert.deepEqual(notes(), ['ALİ:', 'BERK:Akşam ara', 'CEM:']);

// 2) Üstteki satır silinince BERK yeni satırında bulunur; CEM ezilmez.
reset(ALI(), BERK(), CEM());
let berk = byName('BERK'), cem = byName('CEM');
sheet.deleteRow(2);
assert.equal(call('updateCustomerOnce_', payload(berk)).status, 'success');
assert.deepEqual(notes(), ['BERK:Akşam ara', 'CEM:']);
assert.deepEqual(rows[1], CEM(), 'CEM satırının hiçbir hücresi değişmemeli');
// Son satır artık tablo sınırının dışında kalsa bile bulunur.
assert.equal(call('updateCustomerOnce_', payload(cem)).status, 'success');
assert.deepEqual(notes(), ['BERK:Akşam ara', 'CEM:Akşam ara']);

// 3) Araya satır eklenince de doğru müşteri yazılır.
reset(ALI(), BERK(), CEM());
berk = byName('BERK');
rows.splice(1, 0, row('19.12.2026 09:00', 'DENİZ', '05550000004'));
assert.equal(call('updateCustomerOnce_', payload(berk)).status, 'success');
assert.deepEqual(notes(), ['ALİ:', 'DENİZ:', 'BERK:Akşam ara', 'CEM:']);

// 4) Kaydın kendisi silinmişse hiçbir şey yazılmaz ve işlem tamamlandı sayılmaz.
reset(ALI(), BERK(), CEM());
berk = byName('BERK');
sheet.deleteRow(3);
let before = plain(rows), lost = payload(berk);
for (let i = 0; i < 2; i++) {
    const result = call('updateCustomerOnce_', lost);
    assert.equal(result.status, 'error'); assert.equal(result.code, 'ROW_CHANGED'); assert.match(result.message, /yenileyin/);
}
assert.deepEqual(plain(rows), before);

// 5) Aynı telefonun iki satırı: tarih ayırır, yalnızca seçilen başvuru yazılır.
const first = () => row('05.12.2026 09:00', 'BERK', '05550000002'), second = () => row('26.12.2026 15:00', 'BERK', '0555 000 00 02');
reset(ALI(), first(), second(), CEM());
berk = byName('BERK');
assert.equal(berk.rowIndex, 4);
sheet.deleteRow(2);
assert.equal(call('updateCustomerOnce_', payload(berk)).status, 'success');
assert.deepEqual(notes(), ['BERK:', 'BERK:Akşam ara', 'CEM:']);
// Seçilen başvuru silinmişse aynı telefonun diğer başvurusuna yazılmaz.
reset(ALI(), first(), second(), CEM());
sheet.deleteRow(4);
before = plain(rows);
assert.equal(call('updateCustomerOnce_', payload(berk)).code, 'ROW_CHANGED');
assert.deepEqual(plain(rows), before);
// Tarih, telefon ve adı tamamen aynı iki satırdan hangisi olduğu bilinemiyorsa yazılmaz.
reset(ALI(), second(), second(), CEM());
before = plain(rows);
assert.equal(call('updateCustomerOnce_', payload({ ...berk, rowIndex: 5 })).code, 'ROW_CHANGED');
assert.deepEqual(plain(rows), before);

// 6) Telefon ve ad değişikliği: yanıt kaybolup tekrar denense de başarılı döner ve başka satıra yazmaz.
reset(ALI(), BERK(), CEM());
berk = byName('BERK');
const renamed = payload(berk, { name: 'BERK CAN', contact: '05559999999' }, { clientId: 'client-a', sequence: 1 });
assert.equal(call('updateCustomerOnce_', renamed).status, 'success');
assert.equal(call('updateCustomerOnce_', renamed).status, 'success', 'İşlem işareti dururken tekrar deneme');
cache.clear();
assert.equal(call('updateCustomerOnce_', renamed).status, 'success', 'İşlem işareti silinmişken tekrar deneme');
cache.clear(); sheet.deleteRow(2);
assert.equal(call('updateCustomerOnce_', renamed).status, 'success', 'İşaret silinmiş ve satır kaymışken tekrar deneme');
assert.deepEqual(notes(), ['BERK CAN:Akşam ara', 'CEM:']);
// İlk kayıt sunucuya ulaşmadıysa da ulaştıysa da ikinci düzenleme iki kimlikten biriyle doğru satırı bulur.
for (const reached of [false, true]) {
    reset(ALI(), BERK(), CEM());
    berk = byName('BERK');
    const one = payload(berk, { contact: '05559999999' }, { clientId: 'client-b', sequence: 1 });
    const two = payload(berk, { contact: '05558888888', note: 'Son not' }, { clientId: 'client-b', sequence: 2 });
    two.match = [identity(berk), identity(one.data)];
    if (reached) call('updateCustomerOnce_', one);
    assert.equal(call('updateCustomerOnce_', two).status, 'success');
    if (!reached) assert.equal(call('updateCustomerOnce_', one).superseded, true, 'Geciken eski istek yeni kaydı ezmemeli');
    assert.deepEqual(notes(), ['ALİ:', 'BERK:Son not', 'CEM:']);
    assert.equal(rows[1][4], '05558888888');
}

// 7) Aynı satır numarasına kayan başka müşterinin kaydı, bekleyen eski kaydı "işlendi" saydırmaz.
reset(ALI(), BERK(), CEM());
const berkWaiting = payload(byName('BERK'), {}, { clientId: 'client-c', sequence: 1 });
sheet.deleteRow(2);
assert.equal(call('updateCustomerOnce_', payload(byName('CEM'), { note: 'Cem notu' }, { clientId: 'client-c', sequence: 2 })).status, 'success');
assert.equal(call('updateCustomerOnce_', berkWaiting).superseded, undefined);
assert.deepEqual(notes(), ['BERK:Akşam ara', 'CEM:Cem notu']);

// 8) Kimlik göndermeyen eski istemci önceki gibi çalışır.
reset(ALI(), BERK(), CEM());
const { match, ...legacy } = payload(byName('CEM'), { contact: '05557777777' }, { clientId: 'client-old', sequence: 1 });
assert.equal(call('updateCustomerOnce_', legacy).status, 'success');
assert.equal(call('updateCustomerOnce_', legacy).status, 'success');
assert.equal(call('updateCustomer_', edit(byName('ALİ'))).status, 'success');
assert.deepEqual(notes(), ['ALİ:Akşam ara', 'BERK:', 'CEM:Akşam ara']);
assert.throws(() => call('updateCustomer_', edit({ ...byName('ALİ'), rowIndex: 99 })), /Geçersiz satır/);

// 9) Silme de aynı doğrulamadan geçer.
reset(ALI(), BERK(), CEM());
berk = byName('BERK');
sheet.deleteRow(2);
assert.equal(call('deleteCustomer_', berk, [identity(berk)]).status, 'success');
assert.deepEqual(notes(), ['CEM:']);
assert.equal(call('deleteCustomer_', berk, [identity(berk)]).code, 'ROW_CHANGED');
assert.deepEqual(notes(), ['CEM:']);
reset(ALI(), BERK());
assert.equal(call('deleteCustomer_', { branch, sheetName, rowIndex: 2 }).status, 'success');
assert.deepEqual(notes(), ['BERK:']);

// ---- İstemci: gerçek düzenleme formu, gerçek kuyruk ve gerçek sunucu kodu birlikte ----
const elements = new Map(), timers = new Map(); let timerId = 0;
const el = id => {
    if (!elements.has(id)) elements.set(id, { value: '', innerHTML: '', textContent: '', options: [], style: {}, dataset: {}, disabled: false, listeners: {},
        firstElementChild: { classList: { add() {}, remove() {} } }, classList: { add() {}, remove() {}, toggle() {}, contains: () => true },
        addEventListener(type, fn) { this.listeners[type] = fn; }, querySelector: () => ({}), querySelectorAll: () => [], appendChild() {}, setAttribute() {}, removeAttribute() {}, focus() {} });
    return elements.get(id);
};
const client = vm.createContext({ console: { warn() {} }, navigator: { onLine: true }, window: { addEventListener() {} }, AbortController,
    document: { getElementById: el, addEventListener() {}, querySelectorAll: () => [], body: { style: {} } }, sessionStorage: { getItem: () => 'token' },
    setTimeout(fn, ms) { timers.set(++timerId, { fn, ms }); return timerId; }, clearTimeout: id => timers.delete(id) });
vm.runInContext(script, client);
const run = code => vm.runInContext(code, client);
const sent = [], toasts = []; let refreshes = 0, offline = false;
client.safeFetch = async request => {
    sent.push(plain(request));
    if (offline) throw Object.assign(new Error('Bağlantı yok'), { retryable: true });
    return call('updateCustomerOnce_', plain(request));
};
Object.assign(client, { refreshData: async () => { refreshes++; }, updateDashboardMetrics() {}, renderTable() {}, checkUncalledCustomers() {}, checkMissingInfo() {},
    renderCustomerHistory() {}, toggleAmount() {}, getWhatsAppUrl: () => '', showToast: (...args) => toasts.push(args) });
client.window.updateModalFlow = () => {};
el('m_status').options = [{ value: '' }, { value: 'arandı' }, { value: 'aranmadı' }];
const load = () => {
    client.fresh = list();
    run('var normalized=normalizeCustomerRecords(fresh);reconcileCustomerSaves(normalized);allRecords=deduplicateRecords(mergePendingSaves(normalized))');
};
const open = name => run(`openEditModal(allRecords.findIndex(item=>item.name===${JSON.stringify(name)}))`);
const submit = async (note, fields = {}) => {
    Object.entries({ m_status: 'arandı', m_result: 'Tekrar Aranacak', m_isOrder: 'Hayır', m_note: note, ...fields }).forEach(([id, value]) => { el(id).value = value; });
    await el('editForm').listeners.submit({ preventDefault() {} });
    await run('Promise.all(Array.from(customerSaves.values()).map(state=>state.promise))');
};
const clientReset = (...items) => { reset(...items); run('customerSaves.clear()'); sent.length = toasts.length = refreshes = 0; offline = false; load(); };
const view = name => plain(run(`allRecords.find(item=>item.name===${JSON.stringify(name)})||null`));

(async () => {
    // 10) Kayıt, düzenlemeden önceki kimliği gönderir; eski listeden kayıtta CEM ezilmez.
    clientReset(ALI(), BERK(), CEM());
    sheet.deleteRow(2);
    open('BERK');
    await submit('Eski listeden', { m_contact: '05559999999' });
    assert.deepEqual(sent[0].match, [{ date: '21.12.2026 10:30', contact: '5550000002', name: 'BERK' }]);
    assert.equal(sent[0].data.contact, '05559999999');
    assert.deepEqual(notes(), ['BERK:Eski listeden', 'CEM:']);
    assert.equal(run('customerSaves.size'), 0);

    // 11) Form açıkken liste yenilenip satırlar kayarsa ekranda da başka müşteri değişmez.
    clientReset(ALI(), BERK(), CEM());
    open('BERK');
    sheet.deleteRow(2); load();
    await submit('Form açıktı');
    assert.equal(String(sent[0].data.rowIndex), '2');
    assert.equal(view('CEM').note, ''); assert.equal(view('BERK').note, 'Form açıktı');
    assert.deepEqual(notes(), ['BERK:Form açıktı', 'CEM:']);

    // 12) Kayıt silinmişse personel uyarılır, ekran geri alınır, liste yenilenir ve sonsuza dek denenmez.
    clientReset(ALI(), BERK(), CEM());
    open('BERK');
    sheet.deleteRow(3);
    await submit('Yazılmamalı');
    assert.deepEqual(notes(), ['ALİ:', 'CEM:']);
    assert.equal(run('customerSaves.size'), 0); assert.equal(view('BERK').note, '');
    assert.match(toasts.at(-1)[0], /BERK kaydedilemedi/); assert.equal(toasts.at(-1)[1], 'error');
    assert.ok(refreshes > 0);

    // 13) Bağlantı yokken bekleyen kayıt satır kaysa da yalnızca kendi müşterisinde görünür; CEM'in kaydı onu silmez.
    clientReset(ALI(), BERK(), CEM());
    offline = true; open('BERK'); await submit('Bekleyen');
    sheet.deleteRow(2); load();
    assert.equal(view('BERK').note, 'Bekleyen'); assert.equal(String(view('BERK').rowIndex), '2');
    assert.equal(view('CEM').note, ''); assert.equal(String(view('CEM').rowIndex), '3');
    open('CEM'); await submit('Cem notu');
    assert.equal(run('customerSaves.size'), 2);
    // Kayan müşteri yeniden düzenlenirse eski bekleyen deneme iptal olur, kimlik geçmişi korunur.
    open('BERK'); await submit('Bekleyen 2', { m_contact: '05551111111' });
    assert.equal(run('customerSaves.size'), 2);
    open('BERK'); await submit('Son hali', { m_contact: '05552222222' });
    assert.deepEqual(sent.at(-1).match.map(known => known.contact), ['5550000002', '05551111111']);
    offline = false; run('resumeCustomerSync()');
    await run('Promise.all(Array.from(customerSaves.values()).map(state=>state.promise))');
    assert.deepEqual(notes(), ['BERK:Son hali', 'CEM:Cem notu']);
    assert.equal(rows[0][4], '05552222222'); assert.equal(run('customerSaves.size'), 0);

    // 14) Telefonu değiştiren kaydın yanıtı kaybolursa yenilenen liste kaydı doğrular, tekrar yazılmaz.
    clientReset(ALI(), BERK(), CEM());
    const realFetch = client.safeFetch;
    client.safeFetch = async request => { await realFetch(request); throw new Error('Yanıt kayboldu'); };
    open('BERK'); await submit('Yanıt kayboldu', { m_contact: '05559999999' });
    assert.equal(run('customerSaves.size'), 1);
    load();
    assert.equal(run('customerSaves.size'), 0); assert.equal(view('BERK').contact, '05559999999');
    client.safeFetch = realFetch;

    // 15) Daha yeni görüşmenin arkasında kalan hatalı satış satırı düzeltilir; yeni satır ve başka müşteri değişmez.
    const wrongSale = () => row('15.12.2026 10:00', 'CEM', '0555 000 00 03', { 2: 'arandı', 5: 'M3', 9: 'Bilgi verildi, olumsuz', 10: 'Almadı', 12: 'Evet', 13: 29889 });
    const laterCall = () => row('22.12.2026 12:00', 'CEM', '0555 000 00 03', { 2: 'arandı', 9: 'Tekrar Aranacak', 10: 'Akşam' });
    const openWrong = () => run('openEditModal(-1, getIssueRows(allRecords, isConflictSale)[0])');
    const revenue = () => run('allRecords.reduce((sum,item)=>sum+getCustomerHistorySummary(item).totalRevenue,0)');
    clientReset(ALI(), wrongSale(), laterCall());
    assert.equal(run('getIssueRows(allRecords, isConflictSale).length'), 1); assert.equal(revenue(), 29889);
    openWrong();
    assert.match(el('editConflict').innerHTML, /29\.889/);
    sheet.deleteRow(2); load(); // form açıkken üstteki satır silinir
    await submit('Satış olmadı', { m_result: 'Bilgi verildi, olumsuz', m_amount: '' });
    assert.deepEqual([rows[0][9], rows[0][12], rows[0][13], rows[0][10]], ['Bilgi verildi, olumsuz', 'Hayır', '', 'Satış olmadı']);
    assert.deepEqual(rows[1], laterCall());
    assert.equal(revenue(), 0, 'Ekran, yenilenmeden önce de düzelir');
    assert.equal(run('getIssueRows(allRecords, isConflictSale).length'), 0); assert.equal(view('CEM').result, 'Tekrar Aranacak');
    load(); assert.equal(revenue(), 0);
    // Satış gerçekten yapıldıysa tutar korunur, yalnızca sonuç düzelir.
    clientReset(wrongSale(), laterCall());
    openWrong();
    await submit('Satış yapıldı', { m_result: 'Satışa Döndü', m_isOrder: 'Evet', m_amount: '29889' });
    assert.deepEqual([rows[0][9], rows[0][12], rows[0][13]], ['Satışa Döndü', 'Evet', 29889]);
    assert.deepEqual(rows[1], laterCall()); load();
    assert.equal(revenue(), 29889); assert.equal(run('getIssueRows(allRecords, isConflictSale).length'), 0);
    console.log('PASS: silinen/eklenen satırlar, aynı telefonun iki satırı, telefon değişikliği sonrası tekrar deneme, eski istemci ve bekleyen kayıtlar doğru satıra yazılıyor.');
})().catch(error => { console.error(error); process.exitCode = 1; });
