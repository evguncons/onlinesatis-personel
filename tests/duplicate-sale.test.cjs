const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const backend = require('./test-support/backend-source.cjs')();
const html = fs.readFileSync('src/index.html','utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('const API_URL'));
const branch='Gebze Şubesi', month='2026-10', sheetName='EKİM 2026';
const saleRow=['01.10.2026 12:00','Gebze','arandı','Test','0555 123 45 67','M100','Instagram','Mobilya','Masa','Satışa Döndü','Satış tamamlandı','','Evet',100,''];
const referralRow=['30.10.2026 12:00','Gebze','aranmadı','Test','+90 (555) 123-45-67','','Instagram','Mobilya','Dolap','','','','Hayır','',''];
const rows=[Array(15).fill(''),saleRow.slice(),referralRow.slice()];
let writes=0,columns=15;
const sheet={getName:()=>sheetName,getLastRow:()=>rows.length,getMaxColumns:()=>columns,getMaxRows:()=>100,
 insertColumnsAfter(after,count){columns+=count;},
 getRange(row,col,n=1,w=1){return {getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[row-1+i]?.[col-1+j] ?? '')),
 setValues(values){if(col===1 && w===14)writes++;values.forEach((r,i)=>{rows[row-1+i] ||= Array(columns).fill('');r.forEach((value,j)=>rows[row-1+i][col-1+j]=value);});},setNumberFormat(){}};}};
const properties=new Map();
const server=vm.createContext({console,SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
 CacheService:{getScriptCache:()=>{const m=globalThis.__dupCache||(globalThis.__dupCache=new Map());return {get:k=>m.has(k)?m.get(k):null,put:(k,v)=>m.set(k,v)};}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 Utilities:{formatDate(date,zone,format){return format.includes('yyyy')?'2026-10-30T12:00':'30.10.2026 12:00';},
 DigestAlgorithm:{SHA_256:'sha'},computeDigest:(_,value)=>[...Buffer.from(value)],base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url')}});
require('./test-support/sale-metadata.cjs')(server.SpreadsheetApp);
vm.runInContext(backend,server);
server.getCurrentSalePeriod_=()=>({"month":"2026-10","sheetName":"EKİM 2026"});
const srun=code=>vm.runInContext(code,server);

// 1) Satışa döndürme: aynı müşteriye aynı tutar kesin engellenir, onay anahtarıyla bile geçilemez.
server.edit={branch,sheetName,rowIndex:3,status:'arandı',name:'Test',contact:'+90 5551234567',customerNo:'M100',
 result:'Satışa Döndü',note:'Yeni satış',isOrder:'Evet',amount:100,date:'30.10.2026 12:00'};
const blocked=srun("updateCustomerOnce_({operationId:'edit-duplicate-123',data:edit})");
assert.equal(blocked.status,'duplicate_blocked');assert.equal(writes,0);
assert.equal(blocked.duplicateKey,undefined,'A blocked duplicate offers no confirmation key');
assert.equal(blocked.duplicateSale.rowIndex,2);
assert.equal(srun("updateCustomerOnce_({operationId:'edit-duplicate-123',data:edit,duplicateConfirmation:'anything'}).status"),'duplicate_blocked');
assert.equal(writes,0);assert.equal(properties.size,0,'A duplicate response must not mark an operation completed');

// 2) Farklı tutar: onaylanabilir uyarı; onayla bir kez yazılır.
server.edit.amount=150;
const warning=srun("updateCustomerOnce_({operationId:'edit-duplicate-456',data:edit})");
assert.equal(warning.status,'duplicate');assert.equal(writes,0);assert.equal(warning.duplicateSale.rowIndex,2);
server.approval=warning.duplicateKey;
assert.equal(srun("updateCustomerOnce_({operationId:'edit-duplicate-456',data:edit,duplicateConfirmation:approval}).status"),'success');
assert.equal(writes,1);
srun("updateCustomerOnce_({operationId:'edit-duplicate-456',data:edit,duplicateConfirmation:approval})");
assert.equal(writes,1,'Retrying the approved operation must not write twice');
// An existing sale's note can be corrected without treating the same row as a new sale.
assert.equal(srun("updateCustomer_(edit).status"),'success');assert.equal(writes,2);

const check=(phone,no,amount)=>srun(`checkDuplicateSale_(SpreadsheetApp.openById().getSheetByName(), '${phone}','${no}',${amount},null,null)`);
assert.equal(check('05559999999','M999',100),null,'Another customer is never a duplicate');
assert.equal(check('05551234567','M100',150).status,'duplicate_blocked');
assert.equal(check('05551234567','',100).status,'duplicate_blocked','Phone alone identifies the customer');
assert.equal(check('','M100',100).status,'duplicate_blocked','Customer number alone identifies the customer');
const updatedKey=check('05551234567','M100',150.5).duplicateKey;
assert.ok(updatedKey);assert.notEqual(updatedKey,warning.duplicateKey,'Another matching sale invalidates an earlier confirmation');

// 3) Müşteri Ekle: aynı tutar engellenir, farklı tutar onayla eklenir, başka müşteri doğrudan eklenir.
server.addPayload={operationId:'new-sale-duplicate-123',data:{branch,date:'2026-10-30T12:00',name:'Test',contact:'05551234567',customerNo:'M100',
 amount:'100',category:'Mobilya',media:'Instagram',product:'Yeni masa',note:'Yeni satış'}};
const addBlocked=srun('addSale_(addPayload)');
assert.equal(addBlocked.status,'duplicate_blocked');assert.equal(writes,2,'Customer add must not write a same-amount repeat sale');
server.addPayload.duplicateConfirmation='anything';
assert.equal(srun('addSale_(addPayload).status'),'duplicate_blocked');assert.equal(writes,2);
server.addPayload={...server.addPayload,operationId:'new-sale-duplicate-456',duplicateConfirmation:undefined,data:{...server.addPayload.data,amount:'300'}};
const addWarning=srun('addSale_(addPayload)');
assert.equal(addWarning.status,'duplicate');assert.equal(writes,2);
server.addPayload.duplicateConfirmation=addWarning.duplicateKey;
assert.equal(srun('addSale_(addPayload).status'),'success');assert.equal(writes,3);
srun('addSale_(addPayload)');assert.equal(writes,3,'Approved addition retries must not append again');
server.addPayload={operationId:'new-sale-other-789',data:{...server.addPayload.data,contact:'05327654321',customerNo:'M555'}};
assert.equal(srun('addSale_(addPayload).status'),'success');assert.equal(writes,4,'A different customer is added without a warning');

// 4) Önceki ay: yalnızca son 30 gündeki satış sayılır.
{
 const mk=(name,data)=>({getName:()=>name,getLastRow:()=>data.length+1,getMaxColumns:()=>15,
  getRange:(r,c,n,w)=>({getValues:()=>data.slice(r-2,r-2+n).map(row=>row.slice(c-1,c-1+w))})});
 const oct=mk('EKİM 2026',[
  ['25.10.2026 12:00','Gebze','arandı','Eski','0555 000 11 22','','','','','Satışa Döndü','','','Evet',500,''],
  ['01.10.2026 12:00','Gebze','arandı','Eski','0555 000 11 22','','','','','Satışa Döndü','','','Evet',700,'']]);
 const nov=mk('KASIM 2026',[]);
 const book={getSheetByName:n=>({'EKİM 2026':oct,'KASIM 2026':nov})[n]||null,getSheets:()=>[oct,nov]};
 nov.getParent=()=>book;
 server.nov=nov;
 const at=d=>`new Date('${d}T12:00:00+03:00')`;
 assert.equal(srun(`checkDuplicateSale_(nov,'05550001122','',500,null,null,null,${at('2026-11-20')})`).status,'duplicate_blocked','Previous month within 30 days blocks the same amount');
 assert.equal(srun(`checkDuplicateSale_(nov,'05550001122','',900,null,null,null,${at('2026-11-20')})`).status,'duplicate');
 assert.equal(srun(`checkDuplicateSale_(nov,'05550001122','',700,null,null,null,${at('2026-11-20')})`).status,'duplicate','A sale older than 30 days does not block');
 assert.equal(srun(`checkDuplicateSale_(nov,'05550001122','',500,null,null,null,${at('2026-11-30')})`),null,'Nothing within 30 days');
 assert.equal(srun("findPreviousMonthSheet_({getName:()=> 'OCAK 2027',getParent:()=>({getSheetByName:n=>n==='ARALIK 2026'?{getName:()=>n}:null})}).getName()"),'ARALIK 2026');
}

// --- Panel (istemci) ---
const elements=new Map();
function element(){const classes=new Set(['hidden']);return {value:'',innerHTML:'',textContent:'',style:{},children:[],listeners:{},options:[],
 addEventListener(name,fn){this.listeners[name]=fn;},appendChild(child){this.children.push(child);},focus(){},
 requestSubmit(){this.submission=Promise.resolve(this.listeners.submit({preventDefault(){}}));},
 classList:{add(...v){v.forEach(x=>classes.add(x));},remove(...v){v.forEach(x=>classes.delete(x));},contains:v=>classes.has(v),
 toggle(v,enabled){if(enabled)classes.add(v);else classes.delete(v);}}};}
const get=id=>{if(!elements.has(id)){const node=element();node.firstElementChild=element();elements.set(id,node);}return elements.get(id);};
const ctx=vm.createContext({console,window:{addEventListener(){},innerWidth:1280},document:{getElementById:get,addEventListener(){},
 querySelectorAll:()=>[],createElement:element,createDocumentFragment:element,body:{style:{}}},navigator:{onLine:true},
 sessionStorage:{getItem:()=> 'token'},setTimeout:()=>0,clearTimeout(){},AbortController});
vm.runInContext(script,ctx);
ctx.getCurrentSalePeriod=()=>({month:'2026-10',sheetName:'EKİM 2026',dateTime:'2026-10-30T12:00'});
const run=code=>vm.runInContext(code,ctx);
const oldSale={branch,sheetName,rowIndex:2,name:'Test',contact:'05551234567',customerNo:'M100',date:'01.10.2026 12:00',
 status:'arandı',result:'Satışa Döndü',note:'Satış tamamlandı',isOrder:'Evet',amount:100};
ctx.customer={...oldSale,rowIndex:3,status:'aranmadı',result:'',note:'',isOrder:'Hayır',amount:'',
 referralHistory:[oldSale],existingSales:[{rowIndex:2,sheetName,amount:100,date:oldSale.date}]};
get('monthFilter').value=month;
get('m_status').options=[{value:'arandı'},{value:'aranmadı'}];
run("currentBranch='Gebze Şubesi';allRecords=normalizeCustomerRecords([customer]);setupSequentialFlow();showToast=()=>{};refreshData=()=>Promise.resolve();");
const actualSave=ctx.saveCustomerInBackground;
const clientWrites=[];
ctx.saveCustomerInBackground=(data,options)=>{clientWrites.push({data,options});return Promise.resolve();};
const modalOpen=()=>!get('duplicateWarningModal').classList.contains('hidden');
const canProceed=()=>!get('duplicateProceedBtn').classList.contains('hidden');
function fillEdit(amount='150'){run('openEditModal(0)');get('m_status').value='arandı';get('m_result').value='Satışa Döndü';get('m_note').value='Yeni satış';
 get('m_customerNo').value='M100';get('m_amount').value=amount;run('window.updateModalFlow()');}
async function submitEdit(){await get('editForm').listeners.submit({preventDefault(){}});}
function fillAdd(amount='100',date='2026-10-30T12:00',contact='+90 (555) 123-45-67'){
 for(const [key,value] of Object.entries({date,name:'Test',contact,customerNo:'M100',amount,category:'Mobilya',media:'Instagram',product:'Masa',note:'Yeni satış'}))get('sale_'+key).value=value;
}
(async()=>{
 // Edit, same amount: blocked, cannot be confirmed.
 fillEdit('100');await submitEdit();
 assert.equal(clientWrites.length,0);assert.ok(modalOpen());assert.equal(canProceed(),false);
 assert.equal(get('duplicateWarningDate').textContent,oldSale.date);
 run('closeDuplicateWarning(true)');assert.equal(clientWrites.length,0,'A blocked dialog never proceeds');assert.equal(modalOpen(),false);

 // Edit, different amount: warning, confirmable; local and server keys agree.
 fillEdit('150');await submitEdit();
 assert.equal(clientWrites.length,0);assert.ok(modalOpen());assert.ok(canProceed());
 assert.equal(run('findDuplicateSale(150).duplicateKey'),warning.duplicateKey,'Local and server confirmation keys agree');
 run('closeDuplicateWarning(false)');assert.equal(clientWrites.length,0);assert.equal(get('m_amount').value,'150');
 await submitEdit();run('closeDuplicateWarning(true)');await get('editForm').submission;
 assert.equal(clientWrites.length,1);assert.equal(clientWrites[0].options.duplicateConfirmation,warning.duplicateKey);
 // Confirmation is invalid once identity or amount changes, even if the legacy flag is true.
 run('allRecords=normalizeCustomerRecords([customer])');fillEdit('175');await submitEdit();run('closeDuplicateWarning(false)');
 run('isDuplicateConfirmed=true');await submitEdit();assert.equal(clientWrites.length,1);run('closeDuplicateWarning(false)');

 // Müşteri Ekle, same customer + same amount in the viewed month: blocked locally, nothing sent.
 const addCalls=[];ctx.safeFetch=async payload=>{addCalls.push(JSON.parse(JSON.stringify(payload)));return {status:'success',month};};
 run('duplicateConfirmation=null');fillAdd('100');await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(addCalls.length,0,'Müşteri Ekle must not send a same-amount repeat sale');
 assert.ok(modalOpen());assert.equal(canProceed(),false);
 run('closeDuplicateWarning(true)');assert.equal(addCalls.length,0);
 // Different amount: warning, then sent with the confirmation key.
 fillAdd('300');await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(addCalls.length,0);assert.ok(modalOpen());assert.ok(canProceed());
 run('closeDuplicateWarning(true)');await get('addSaleForm').submission;
 assert.equal(addCalls.length,1);assert.ok(addCalls[0].duplicateConfirmation,'Confirmed add carries the key');
 // Another customer: sent directly.
 run('duplicateConfirmation=null');fillAdd('100','2026-10-30T12:00','0532 765 43 21');get('sale_customerNo').value='M555';
 await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(addCalls.length,2);assert.equal(addCalls[1].duplicateConfirmation,undefined);assert.equal(modalOpen(),false);

 // An unviewed month is checked by the server: blocked answer clears the pending sale.
 run('duplicateConfirmation=null');fillAdd('100','2026-09-30T12:00');
 get('monthFilter').value='2026-09';
 const serverCalls=[];ctx.safeFetch=async payload=>{serverCalls.push(JSON.parse(JSON.stringify(payload)));
  return {status:'duplicate_blocked',message:'Bu müşteriye aynı tutarda satış zaten girilmiş. Mükerrer satış kaydedilemez.',duplicateSale:oldSale};};
 await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(serverCalls.length,1);assert.ok(modalOpen());assert.equal(canProceed(),false);
 run('closeDuplicateWarning(true)');
 assert.equal(run('pendingSale'),null);assert.equal(get('saleFields').disabled,false);assert.equal(serverCalls.length,1);
 // Server warning for a different amount: confirm resends the same operation with the key.
 ctx.safeFetch=async payload=>{serverCalls.push(JSON.parse(JSON.stringify(payload)));
  return serverCalls.length===2?{status:'duplicate',duplicateSale:oldSale,duplicateKey:'server-add-key'}:{status:'success',month:'2026-09'};};
 fillAdd('300','2026-09-30T12:00');await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(serverCalls.length,2);assert.ok(modalOpen());assert.ok(canProceed());
 run('closeDuplicateWarning(true)');await new Promise(r=>setImmediate(r));
 assert.equal(serverCalls.length,3);assert.equal(serverCalls[2].duplicateConfirmation,'server-add-key');
 assert.equal(serverCalls[1].operationId,serverCalls[2].operationId);assert.equal(run('pendingSale'),null);

 // A duplicate discovered during background save waits for a decision, not infinite retries.
 ctx.saveCustomerInBackground=actualSave;run("allRecords=normalizeCustomerRecords([customer]);currentBranch='Gebze Şubesi';");
 get('monthFilter').value=month;
 const backgroundCalls=[];ctx.safeFetch=async payload=>{backgroundCalls.push(JSON.parse(JSON.stringify(payload)));return backgroundCalls.length===1?
 {status:'duplicate',duplicateSale:oldSale,duplicateKey:'fresh-sheet-key'}:{status:'success'};};
 ctx.editData={...ctx.customer,result:'Satışa Döndü',isOrder:'Evet',status:'arandı',amount:150,note:'Yeni satış'};
 await run('saveCustomerInBackground(editData,{previousRecord:customer})');
 assert.equal(run('customerSaves.size'),1);assert.equal(run('Array.from(customerSaves.values())[0].blocked'),true);
 run('closeDuplicateWarning(true)');await run('Array.from(customerSaves.values())[0].promise');
 assert.equal(backgroundCalls.length,2);assert.equal(backgroundCalls[1].duplicateConfirmation,'fresh-sheet-key');
 assert.equal(backgroundCalls[0].operationId,backgroundCalls[1].operationId);assert.equal(run('customerSaves.size'),0);
 // Canceling a server-side warning also removes its optimistic sale and queued write.
 ctx.safeFetch=async()=>({status:'duplicate',duplicateSale:oldSale,duplicateKey:'cancel-fresh-key'});
 run('allRecords=[{...editData}]');
 await run('saveCustomerInBackground(editData,{previousRecord:customer})');
 run('closeDuplicateWarning(false)');
 assert.equal(run('customerSaves.size'),0);assert.equal(run('allRecords[0].isOrder'),'Hayır');
 assert.equal(run('allRecords[0].amount'),'');
 // A server-side block reverts the optimistic sale even if "proceed" is forced.
 const blockedCalls=[];ctx.safeFetch=async payload=>{blockedCalls.push(payload);return {status:'duplicate_blocked',duplicateSale:oldSale,message:'engel'};};
 run('allRecords=[{...editData}]');
 await run('saveCustomerInBackground(editData,{previousRecord:customer})');
 assert.ok(modalOpen());assert.equal(canProceed(),false);
 run('closeDuplicateWarning(true)');
 assert.equal(blockedCalls.length,1,'A blocked save is never resent');
 assert.equal(run('customerSaves.size'),0);assert.equal(run('allRecords[0].isOrder'),'Hayır');
 assert.match(html,/\+ Müşteri Ekle/);assert.ok(!html.includes('"Hayır"</span> seçip'));
 console.log('PASS: same customer + same amount is blocked on edit and Müşteri Ekle (client and server, 30-day window incl. previous month); different amount needs confirmation; other customers save directly; repeated HTTP operations do not append.');
})().catch(error=>{console.error(error);process.exitCode=1;});
