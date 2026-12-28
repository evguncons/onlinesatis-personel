const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const backend = require('./test-support/backend-source.cjs')();
const sheetName = 'EKİM 2026';
const branch = 'Gölcük Şubesi';
const phones = ['0555 123 45 67', '+90 (555) 123-45-67', '5551234567', '905551234567', '0 555 1234567'];
const rows = phones.map((phone, index) => [
    `${String(index * 4 + 1).padStart(2, '0')}.10.2026 10:00`, branch,
    index === 4 ? 'aranmadı' : 'arandı', 'Test Müşteri', phone,
    index === 0 ? 'M100' : '', 'Instagram', 'Beyaz Eşya', `Ürün ${index + 1}`,
    index === 0 ? 'Satışa Döndü' : index === 4 ? '' : 'Bilgi verildi, olumsuz',
    index === 0 ? 'Önceki satış notu' : index === 4 ? '' : `Görüşme ${index + 1}`,
    '', index === 0 ? 'Evet' : 'Hayır', index === 0 ? 100 : '', ''
]);
const sheet = {
    getName: () => sheetName,
    getMaxColumns: () => 15,
    getLastRow: () => rows.length + 1,
    getRange: () => ({ getValues: () => rows })
};
const server = vm.createContext({ SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }) } });
vm.runInContext(backend, server);
const read = () => JSON.parse(JSON.stringify(vm.runInContext("readRecentRecords_('Gölcük Şubesi', '2026-10')", server)));
const response = read();
assert.equal(response.error, undefined);
assert.equal(response.records.length, 1, 'Five phone formats must remain one customer');
const shownRecord = response.records[0];
assert.deepEqual([shownRecord.rowIndex, shownRecord.status, shownRecord.result], [5, 'arandı', 'Bilgi verildi, olumsuz'],
    'A customer who was already called keeps the latest call outcome after applying again');
// Yeni başvuru satırı açıkken geçmiş ve ciro hesabı da doğru olmalı.
const openNewReferral = record => ({ ...record.referralHistory.find(item => item.rowIndex === 6),
    referralHistory: record.referralHistory, referralCount: record.referralCount, existingSales: record.existingSales });
const customer = openNewReferral(shownRecord);
assert.equal(customer.status, 'aranmadı');
assert.equal(customer.result, '', 'Do not copy the old sale result into the new referral');
assert.equal(customer.referralCount, 5);
assert.deepEqual(customer.referralHistory.map(item => item.rowIndex), [6, 5, 4, 3, 2]);
assert.equal(customer.referralHistory.find(item => item.rowIndex === 2).note, 'Önceki satış notu');
assert.equal(customer.referralHistory.find(item => item.rowIndex === 2).customerNo, 'M100');
assert.equal(customer.existingSales.length, 1);
assert.equal(response.totalRevenue, 100);
assert.ok(customer.referralHistory.every(item => item.sheetName === sheetName && !item.referralHistory));

// Equal sale amounts belong to distinct spreadsheet rows, not duplicate money entries.
rows[2][9] = 'Satışa Döndü'; rows[2][12] = 'Evet'; rows[2][13] = 100;
const twoSales = openNewReferral(read().records[0]);
assert.equal(twoSales.existingSales.length, 2);
assert.equal(read().totalRevenue, 200);

const html = fs.readFileSync('src/index.html', 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(source => source.includes('const API_URL'));
const elements = new Map();
function element() {
    const classes = new Set(['hidden']);
    const node = {
        value: '', innerHTML: '', textContent: '', style: {}, children: [], listeners: {}, options: [],
        disabled: false, scrollHeight: 20,
        addEventListener(name, handler) { this.listeners[name] = handler; },
        appendChild(child) { this.children.push(child); },
        focus() {},
        requestSubmit() { this.submission = Promise.resolve(this.listeners.submit({ preventDefault() {} })); },
        classList: {
            add(...names) { names.forEach(name => classes.add(name)); },
            remove(...names) { names.forEach(name => classes.delete(name)); },
            contains: name => classes.has(name),
            toggle(name, force) {
                const enabled = force === undefined ? !classes.has(name) : force;
                if (enabled) classes.add(name); else classes.delete(name);
                return enabled;
            }
        }
    };
    node.firstElementChild = { classList: node.classList };
    return node;
}
const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
};
const ctx = vm.createContext({
    console, window: { addEventListener() {}, innerWidth: 1280 },
    document: { getElementById: get, addEventListener() {}, querySelectorAll: () => [],
        createElement: element, createDocumentFragment: element, body: { style: {} } },
    navigator: { onLine: true }, sessionStorage: { getItem: () => 'test-token' },
    setTimeout: () => 0, clearTimeout() {}, setInterval() {}, AbortController,
    fetch() { throw new Error('Unexpected real network'); }
});
vm.runInContext(script, ctx);
const run = source => vm.runInContext(source, ctx);
ctx.customerFixture = customer;
ctx.twoSalesFixture = twoSales;
let summary = run('getCustomerHistorySummary(customerFixture)');
assert.equal(summary.referralCount, 5);
assert.equal(summary.history.length, 5);
assert.equal(summary.saleCount, 1);
assert.equal(summary.previousSaleCount, 1);
assert.equal(summary.totalRevenue, 100, 'History and existingSales must not count the same sale twice');
summary = run('getCustomerHistorySummary(twoSalesFixture)');
assert.equal(summary.saleCount, 2);
assert.equal(summary.totalRevenue, 200, 'Two different rows with the same sale amount must both count');

// Legacy responses still expose previous sales when the new backend is not published yet.
summary = run('getCustomerHistorySummary({...customerFixture, referralHistory:undefined, referralCount:undefined})');
assert.equal(summary.saleCount, 1);
assert.equal(summary.totalRevenue, 100);

// Optimistic edits to the active referral supersede its old history snapshot immediately.
summary = run("getCustomerHistorySummary({...customerFixture,status:'arandı',result:'Satışa Döndü',isOrder:'Evet',amount:250,note:'Yeni satış'})");
assert.equal(summary.saleCount, 2);
assert.equal(summary.previousSaleCount, 1);
assert.equal(summary.totalRevenue, 350);
assert.equal(summary.history.find(item => item.rowIndex === 6).note, 'Yeni satış');
ctx.changedHistory = JSON.parse(JSON.stringify(summary.history));
summary = run("getCustomerHistorySummary({...customerFixture,referralHistory:changedHistory,existingSales:[...customerFixture.existingSales,{sheetName:customerFixture.sheetName,rowIndex:6,amount:250}],isOrder:'Hayır',result:'Bilgi verildi, olumsuz',amount:'',note:'Satış iptal'})");
assert.equal(summary.saleCount, 1, 'An old snapshot must not resurrect the canceled active sale');
assert.equal(summary.totalRevenue, 100);
assert.equal(summary.history.length, 5);

// Dedupe must preserve all raw referrals as well as accept an already grouped server response.
assert.equal(run('deduplicateRecords(normalizeCustomerRecords(customerFixture.referralHistory)).length'), 1);
assert.equal(run('getCustomerHistorySummary(deduplicateRecords(normalizeCustomerRecords(customerFixture.referralHistory))[0]).history.length'), 5);
assert.equal(run('getCustomerHistorySummary(deduplicateRecords(normalizeCustomerRecords(customerFixture.referralHistory))[0]).totalRevenue'), 100);
assert.equal(run('deduplicateRecords(normalizeCustomerRecords([customerFixture]))[0].rowIndex'), 6);

// Notification and its button must count/filter uncalled customers, not overdue called rows.
ctx.uncalledFixtures=[
 {rowIndex:10,name:'Aranmadı A',contact:'05550000001',status:'aranmadı'},
 {rowIndex:11,name:'Aranmadı A',contact:'+90 5550000001',status:'aranmadı'},
 {rowIndex:12,name:'Durum boş B',contact:'05550000002',status:''},
 {rowIndex:13,name:'Arandı C',contact:'05550000003',status:'arandı',result:'Tekrar Aranacak',date:'01.01.2020 10:00'},
 {rowIndex:14,name:'Satış D',contact:'05550000004',status:'arandı',result:'Satışa Döndü',isOrder:'Evet',amount:100}
];
run('allRecords=deduplicateRecords(normalizeCustomerRecords(uncalledFixtures));checkUncalledCustomers(allRecords)');
assert.equal(get('uncalledCount').textContent,'2','Repeated referral must count once; blank status matches the uncalled badge');
assert.equal(get('uncalledMessage').textContent,'2 müşteri henüz aranmadı');
assert.equal(get('uncalledNotification').classList.contains('hidden'),false);
get('searchInput').value='Satış D';get('filterStatus').value='satışa döndü';
ctx.showToast=()=>{};
run("activeFilterMode='missingInfo';currentPage=4;filterUncalled()");
assert.equal(get('searchInput').value,'');assert.equal(get('filterStatus').value,'aranmadı');
assert.equal(run('currentPage'),1);assert.equal(run('activeFilterMode'),'default');
assert.equal(run('currentFilteredData.length'),2);
assert.equal(run('currentFilteredData.every(isUncalledRecord)'),true);
get('filterStatus').value='arandı';run('renderTable()');
assert.equal(run('currentFilteredData.length'),2,'Choosing another status must leave the notification filter normally');
run("allRecords=allRecords.map(item=>({...item,status:'arandı'}));checkUncalledCustomers(allRecords)");
assert.equal(get('uncalledNotification').classList.contains('hidden'),true);
get('filterStatus').value='';

// A fresh read may select another referral while an earlier row is still syncing.
run(`var pendingHistoryData = {
    branch: customerFixture.branch, sheetName: customerFixture.sheetName, rowIndex: 2,
    note: 'Önceki satışın güncel notu', amount: 150
};
var pendingHistoryKey = recordSaveKey(pendingHistoryData);
customerSaves.set(pendingHistoryKey, {data:pendingHistoryData, retryTimer:null});
var mergedHistoryCustomer = mergePendingSaves(normalizeCustomerRecords([customerFixture]))[0];`);
assert.equal(run('mergedHistoryCustomer.rowIndex'), 6, 'Syncing another row must not change the editable referral');
assert.equal(run('getReferralHistory(mergedHistoryCustomer).find(row=>row.rowIndex===2).note'), 'Önceki satışın güncel notu');
assert.equal(run('getCustomerHistorySummary(mergedHistoryCustomer).totalRevenue'), 150);
run('reconcileCustomerSaves([customerFixture])');
assert.equal(run('customerSaves.has(pendingHistoryKey)'), true, 'An older server snapshot must not acknowledge pending changes');
run('reconcileCustomerSaves([mergedHistoryCustomer])');
assert.equal(run('customerSaves.has(pendingHistoryKey)'), false, 'Matching server history must acknowledge the hidden row');

get('monthFilter').value = '2026-10';
get('m_status').options = [{ value: '' }, { value: 'arandı' }, { value: 'aranmadı' }];
run("currentBranch='Gölcük Şubesi'; allRecords=deduplicateRecords(normalizeCustomerRecords([customerFixture])); setupSequentialFlow(); updateDashboardMetrics(); renderTable();");
assert.equal(get('metricMonthRevenue').textContent, run('formatMoney(100)'));
assert.equal(get('recordCountInfo').textContent, '1 kayıt bulundu');
get('filterStatus').value = 'Satışa Döndü';
run('renderTable()');
assert.equal(get('recordCountInfo').textContent, '1 kayıt bulundu', 'New referral must not hide customer from the sale filter');
get('filterStatus').value = '';
run('openEditModal(0)');
assert.equal(String(get('m_rowIndex').value), '6');
assert.equal(get('m_status').value, 'aranmadı');
assert.equal(get('m_result').value, '');
assert.equal(get('m_note').value, '', 'Past notes should be shown as history, not prefilled into new contact');
assert.equal(get('m_amount').value, '');
assert.match(get('customerHistory').innerHTML, /Önceki satış notu/);
assert.match(get('customerHistory').innerHTML, /M100/);
assert.match(get('customerHistory').innerHTML, /Satış ve Görüşme Geçmişi/);
assert.ok(get('customerHistory').innerHTML.includes('Görüşme 2'), 'Negative outcome notes must be displayed');
assert.match(get('customerHistory').innerHTML, /3 olumsuz yanıt/);
assert.ok(!get('customerHistory').innerHTML.includes('yönlendirme</span>'), 'Referral counts must not be displayed');
ctx.otherMonthSale = {...customer.referralHistory[4], sheetName:'EYLÜL 2026', rowIndex:99, note:'Başka ayın satışı'};
run('renderCustomerHistory({...customerFixture,referralHistory:[...customerFixture.referralHistory,otherMonthSale]})');
assert.ok(!get('customerHistory').innerHTML.includes('Başka ayın satışı'), 'Other months must not appear in sale history');
run("renderCustomerHistory({...customerFixture,existingSales:[],referralHistory:customerFixture.referralHistory.filter(entry=>!isSaleRecord(entry))})");
assert.equal(get('customerHistory').classList.contains('hidden'), false, 'Negative outcomes must remain visible without sales');
assert.ok(!get('customerHistory').innerHTML.includes('history-sales-summary'), 'Negative outcomes must not contribute to sale totals');
run("renderCustomerHistory({...customerFixture,existingSales:[],referralHistory:[{...customerFixture,rowIndex:99,result:'Tekrar Aranacak',note:'Gizli takip notu'}]})");
assert.equal(get('customerHistory').classList.contains('hidden'), false, 'Two applications are listed even without sales or negative outcomes');
assert.match(get('customerHistory').innerHTML, /Başvurular \(2\)/);
assert.match(get('customerHistory').innerHTML, /Tekrar Aranacak/);
assert.ok(!get('customerHistory').innerHTML.includes('Gizli takip notu'), 'Follow-up notes stay out of the list');
run("renderCustomerHistory({...customerFixture,existingSales:[],referralHistory:[]})");
assert.equal(get('customerHistory').classList.contains('hidden'), true, 'A single open application has no history to show');
assert.equal(get('customerHistory').innerHTML, '', 'Clear old history content when opening a customer without sales');

const dangerous = '<img src=x onerror=alert(1)>';
ctx.unsafeHistory = { ...customer, referralHistory: customer.referralHistory.map(item => ({ ...item,
    note: item.rowIndex === 2 ? dangerous : item.note, product: item.rowIndex === 2 ? dangerous : item.product })) };
run('renderCustomerHistory(unsafeHistory)');
assert.ok(!get('customerHistory').innerHTML.includes(dangerous), 'History notes and product must be escaped');
assert.match(get('customerHistory').innerHTML, /&lt;img/);

(async () => {
    // A sale result always confirms the sale and cannot submit without positive money.
    run('openEditModal(0)');
    get('m_status').value = 'arandı';
    get('m_result').value = 'Satışa Döndü';
    get('m_isOrder').value = 'Hayır';
    get('m_result').listeners.change();
    assert.equal(get('m_isOrder').value, 'Evet');
    assert.equal(get('m_isOrder').disabled, true, 'Sale confirmation must not be selectable as Hayır');
    assert.equal(get('m_amount').disabled, false);
    assert.equal(get('m_amount').required, true);
    assert.equal(get('m_customerNo').required, true);
    get('m_note').value = 'Makyaj masası ve gardırop aldı';
    get('m_customerNo').value = 'M200';
    const saleWrites = [];
    ctx.saveCustomerInBackground = data => { saleWrites.push(data); return Promise.resolve(); };
    ctx.showToast = () => {};
    for (const amount of ['', '0', '-1', 'Infinity']) {
        get('m_amount').value = amount;
        // Even a stale or manipulated Hayır value cannot bypass sale validation.
        get('m_isOrder').value = 'Hayır';
        await get('editForm').listeners.submit({ preventDefault() {} });
        assert.equal(saleWrites.length, 0, `Invalid amount ${amount} must not queue a write`);
    }
    get('m_amount').value = '55990.50';
    get('m_customerNo').value = '';
    await get('editForm').listeners.submit({ preventDefault() {} });
    assert.equal(saleWrites.length, 0, 'Sale still requires a customer number');
    get('m_customerNo').value = 'M200';
    await get('editForm').listeners.submit({ preventDefault() {} });
    // The customer already has a 100 TL sale this month: a different amount needs explicit confirmation.
    assert.equal(saleWrites.length, 0, 'A different-amount repeat sale waits for confirmation');
    assert.equal(get('duplicateWarningModal').classList.contains('hidden'), false);
    assert.equal(get('duplicateProceedBtn').classList.contains('hidden'), false);
    run('closeDuplicateWarning(true)');
    await get('editForm').submission;
    assert.equal(saleWrites.length, 1);
    assert.equal(saleWrites[0].isOrder, 'Evet');
    assert.equal(saleWrites[0].amount, 55990.5);
    assert.equal(saleWrites[0].result, 'Satışa Döndü');
    run('allRecords=deduplicateRecords(normalizeCustomerRecords([customerFixture])); openEditModal(0)');
    get('m_status').value = 'arandı';
    get('m_result').value = 'Satışa Döndü';
    get('m_result').listeners.change();
    get('m_amount').value = '100';
    // Same customer, same amount as the existing sale: blocked, no confirm button.
    get('m_note').value = 'Aynı satış tekrar';
    get('m_customerNo').value = 'M100';
    await get('editForm').listeners.submit({ preventDefault() {} });
    assert.equal(saleWrites.length, 1, 'A same-amount repeat sale is never queued');
    assert.equal(get('duplicateProceedBtn').classList.contains('hidden'), true, 'Blocked duplicates cannot be confirmed');
    run('closeDuplicateWarning(true)');
    assert.equal(saleWrites.length, 1, 'Even a forced proceed on a blocked dialog writes nothing');
    assert.equal(get('duplicateWarningModal').classList.contains('hidden'), true);
    get('m_result').value = 'Bilgi verildi, olumsuz';
    get('m_result').listeners.change();
    assert.equal(get('m_amount').required, false);
    assert.equal(get('m_amount').disabled, true);
    assert.equal(get('m_amount').value, '');
    assert.equal(get('m_customerNo').required, false);

    // Exercise the actual form handler: the follow-up writes only the active row.
    run('openEditModal(0)');
    get('m_status').value = 'arandı';
    get('m_result').value = 'Bilgi verildi, olumsuz';
    get('m_note').value = 'Yeni yönlendirme için müşteri ile görüşüldü';
    run('window.updateModalFlow(); toggleAmount()');
    const writes = [];
    ctx.saveCustomerInBackground = data => { writes.push(data); return Promise.resolve(); };
    ctx.showToast = () => {};
    await get('editForm').listeners.submit({ preventDefault() {} });
    assert.equal(writes.length, 1);
    assert.equal(String(writes[0].rowIndex), '6');
    assert.equal(writes[0].sheetName, sheetName);
    assert.equal(writes[0].note, 'Yeni yönlendirme için müşteri ile görüşüldü');
    assert.equal(run('getCustomerHistorySummary(allRecords[0]).totalRevenue'), 100);
    assert.equal(run('getReferralHistory(allRecords[0]).find(item=>item.rowIndex===2).note'), 'Önceki satış notu');
    assert.equal(run('getReferralHistory(allRecords[0]).find(item=>String(item.rowIndex)==="6").note'), writes[0].note);
    console.log('PASS: same-phone referrals stay grouped with full history; previous and new sales count once, edit targets active row, history is escaped, metrics and sale filter retain prior sales.');
})().catch(error => { console.error(error); process.exitCode = 1; });
