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
server.edit={branch,sheetName,rowIndex:3,status:'arandı',name:'Test',contact:'+90 5551234567',customerNo:'M100',
 result:'Satışa Döndü',note:'Yeni satış',isOrder:'Evet',amount:100,date:'30.10.2026 12:00'};
const warning=srun("updateCustomerOnce_({operationId:'edit-duplicate-123',data:edit})");
assert.equal(warning.status,'duplicate');assert.equal(writes,0);
assert.equal(properties.size,0,'A duplicate warning must not mark an operation completed');
assert.equal(warning.duplicateSale.rowIndex,2);
server.approval=warning.duplicateKey;
assert.equal(srun("updateCustomerOnce_({operationId:'edit-duplicate-123',data:edit,duplicateConfirmation:approval}).status"),'success');
assert.equal(writes,1);
srun("updateCustomerOnce_({operationId:'edit-duplicate-123',data:edit,duplicateConfirmation:approval})");
assert.equal(writes,1,'Retrying the approved operation must not write twice');
// An existing sale's note can be corrected without treating the same row as a new sale.
assert.equal(srun("updateCustomer_(edit).status"),'success');assert.equal(writes,2);
assert.equal(srun("checkDuplicateSale_(SpreadsheetApp.openById().getSheetByName(), '05551234567','M100',101,null,null)"),null);
assert.equal(srun("checkDuplicateSale_(SpreadsheetApp.openById().getSheetByName(), '05559999999','M999',100,null,null)"),null);
const updatedKey=srun("checkDuplicateSale_(SpreadsheetApp.openById().getSheetByName(), '05551234567','M100',100,null,null)");
assert.notEqual(updatedKey.duplicateKey,warning.duplicateKey,'Another matching sale invalidates an earlier confirmation');

server.addPayload={operationId:'new-sale-duplicate-123',data:{branch,date:'2026-10-30T12:00',name:'Test',contact:'05551234567',customerNo:'M100',
 amount:'100',category:'Mobilya',media:'Instagram',product:'Yeni masa',note:'Yeni satış'}};
const addWarning=srun('addSale_(addPayload)');
assert.equal(addWarning.status,'success');assert.equal(writes,3,'Customer add always creates a new sale, even for the same phone/amount');
srun('addSale_(addPayload)');assert.equal(writes,3,'Approved addition retries must not append again');
server.addPayload.operationId='new-sale-same-customer-456';
assert.equal(srun('addSale_(addPayload).status'),'success');assert.equal(writes,4,'A new user operation adds another sale without a duplicate warning');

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
function fillEdit(){run('openEditModal(0)');get('m_status').value='arandı';get('m_result').value='Satışa Döndü';get('m_note').value='Yeni satış';
 get('m_customerNo').value='M100';get('m_amount').value='100';run('window.updateModalFlow()');}
async function submitEdit(){await get('editForm').listeners.submit({preventDefault(){}});}
function fillAdd(date='2026-10-30T12:00'){
 for(const [key,value] of Object.entries({date,name:'Test',contact:'+90 (555) 123-45-67',customerNo:'M100',amount:'100',category:'Mobilya',media:'Instagram',product:'Masa',note:'Yeni satış'}))get('sale_'+key).value=value;
}
(async()=>{
 fillEdit();await submitEdit();
 assert.equal(clientWrites.length,0);assert.equal(get('duplicateWarningModal').classList.contains('hidden'),false);
 assert.equal(get('duplicateWarningDate').textContent,oldSale.date);
 assert.equal(run('findDuplicateSale(100).duplicateKey'),warning.duplicateKey,'Local and server confirmation keys agree');
 run('closeDuplicateWarning(false)');assert.equal(clientWrites.length,0);assert.equal(get('m_amount').value,'100');
 await submitEdit();run('closeDuplicateWarning(true)');await get('editForm').submission;
 assert.equal(clientWrites.length,1);assert.equal(clientWrites[0].options.duplicateConfirmation,warning.duplicateKey);
 // Confirmation is invalid once identity or amount changes, even if the legacy flag is true.
 run('allRecords=normalizeCustomerRecords([customer])');fillEdit();await submitEdit();run('closeDuplicateWarning(false)');
 run('isDuplicateConfirmed=true');await submitEdit();assert.equal(clientWrites.length,1);run('closeDuplicateWarning(false)');

 const addCalls=[];ctx.safeFetch=async payload=>{addCalls.push(JSON.parse(JSON.stringify(payload)));return {status:'success',month};};
 fillAdd();await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(addCalls.length,1,'Müşteri Ekle sends a locally known duplicate as a new sale without asking');
 assert.equal(addCalls[0].duplicateConfirmation,undefined);
 await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(addCalls.length,2);assert.notEqual(addCalls[0].operationId,addCalls[1].operationId);

 // Backdating does not change the destination; an unviewed current month is checked by the server.
 run('duplicateConfirmation=null');fillAdd('2026-09-30T12:00');
 get('monthFilter').value='2026-09';
 const serverCalls=[];ctx.safeFetch=async payload=>{serverCalls.push(JSON.parse(JSON.stringify(payload)));return {status:'success',month:'2026-10'};};
 await get('addSaleForm').listeners.submit({preventDefault(){}});
 assert.equal(serverCalls.length,1);assert.equal(serverCalls[0].duplicateConfirmation,undefined);

 // A duplicate discovered during background save waits for a decision, not infinite retries.
 ctx.saveCustomerInBackground=actualSave;run("allRecords=normalizeCustomerRecords([customer]);currentBranch='Gebze Şubesi';");
 get('monthFilter').value=month;
 const backgroundCalls=[];ctx.safeFetch=async payload=>{backgroundCalls.push(JSON.parse(JSON.stringify(payload)));return backgroundCalls.length===1?
 {status:'duplicate',duplicateSale:oldSale,duplicateKey:'fresh-sheet-key'}:{status:'success'};};
 ctx.editData={...ctx.customer,result:'Satışa Döndü',isOrder:'Evet',status:'arandı',amount:100,note:'Yeni satış'};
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
 assert.match(html,/\+ Müşteri Ekle/);assert.ok(!html.includes('"Hayır"</span> seçip'));
 console.log('PASS: edit retains duplicate-sale confirmation; Müşteri Ekle adds same-customer/same-amount sales directly without warning; distinct user operations append, repeated HTTP operations do not.');
})().catch(error=>{console.error(error);process.exitCode=1;});
