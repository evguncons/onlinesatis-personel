const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('src/index.html', 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
scripts.forEach(s => new vm.Script(s));
const backend = require('./test-support/backend-source.cjs')();
new vm.Script(backend);
const source = scripts.find(s => s.includes('const API_URL'));
const elements = new Map();
function el(id) {
 if (!elements.has(id)) elements.set(id, {value:'', innerHTML:'', textContent:'', children:[], classList:{add(){},remove(){},contains(){return true;}},addEventListener(){},appendChild(x){this.children.push(x);}});
 return elements.get(id);
}
const ctx = vm.createContext({console, setTimeout, clearTimeout, AbortController, navigator:{onLine:true}, window:{addEventListener(){}}, document:{getElementById:el,addEventListener(){},createElement(){return {};}}, sessionStorage:{getItem(){return 'token';}}, location:{reload(){}},fetch(){throw Error('Unexpected real network');}});
vm.runInContext(source,ctx);
const run = code => vm.runInContext(code,ctx);
(async () => {
 run("var queue = []; safeFetch = () => new Promise((resolve,reject) => queue.push({resolve,reject})); updateDashboardMetrics=()=>{}; checkMissingInfo=()=>{}; checkUncalledCustomers=()=>{}; renderTable=()=>{}; showToast=()=>{}; currentBranch='İnegöl Şubesi';");
 el('monthFilter').value='2026-09';
 const first=run('refreshData()');
 const duplicate=run('refreshData()');
 assert.equal(run('queue.length'),1);
 el('monthFilter').value='2026-08';
 const second=run('refreshData()');
 run("queue[1].resolve({records:[{name:'August',rowIndex:2}],status:'success'})");
 await second;
 run("queue[0].resolve({records:[{name:'September',rowIndex:3}],status:'success'})");
 await first; await duplicate;
 assert.equal(run('allRecords[0].name'),'August');
 const failure=run('refreshData()');
 run("queue[2].reject(new Error('offline'))"); await failure;
 assert.equal(run('allRecords[0].name'),'August');
 assert.equal(el('lastTime').textContent,'Bağlantı bekleniyor');
 el('monthFilter').value='2026-07';
 const emptyFailure=run('refreshData()');
 run("queue[3].reject(new Error('timeout'))"); await emptyFailure;
 assert.match(el('crmTableBody').innerHTML,/arka planda/);
 assert.equal(run('allRecords.length'),0);
 await run('fetchBranches()');
 assert.equal(run('queue.length'),4);
 const branches=run('loadLeaderboard()');
 assert.equal(el('loginBranch').children.length,13);
 run("queue[4].reject(new Error('leaderboard unavailable'))"); await branches; run('clearTimeout(leaderboardRetryTimer)');
 assert.equal(el('loginBranch').children.length,13);
 // A second save is dispatched before the first response arrives.
 const writeA=run("saveCustomerInBackground({branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:2,name:'A',note:'first'})");
 const writeB=run("saveCustomerInBackground({branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:2,name:'A',note:'second'})");
 const writeC=run("saveCustomerInBackground({branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:3,name:'B'})");
 await Promise.resolve();
 assert.equal(run('queue.length'),8);
 assert.equal(run("mergePendingSaves([{branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:2}])[0].note"),'second');
 run("queue[5].resolve({status:'success'});queue[7].resolve({status:'success'})");
 await writeA;await writeC;await Promise.resolve();
 assert.equal(run('queue.length'),8);
 run("queue[6].reject(new Error('timeout'))");await writeB;
 assert.equal(run('customerSaves.size'),1);
 assert.equal(run("mergePendingSaves([{branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:2}])[0].note"),'second');
 assert.equal(run("mergePendingSaves([{branch:'Other',sheetName:'EYLÜL 2026',rowIndex:2}])[0].note"),undefined);
 const retryWrite=run("saveCustomerInBackground({branch:'İnegöl Şubesi',sheetName:'EYLÜL 2026',rowIndex:2,name:'A',note:'second'})");
 await Promise.resolve();
 const refreshDuringSave=run('refreshData()');
 assert.equal(run('queue.length'),10);
 run("queue[9].resolve({records:[],status:'success'})");await refreshDuringSave;
 run("queue[8].resolve({status:'success'})");await retryWrite;
 assert.equal(run('customerSaves.size'),0);
 run('clearTimeout(saveRefreshTimer); clearTimeout(recordsRetryTimer); retryPause=async()=>{}');
 // Network helper: a timed-out write must never be automatically repeated.
 vm.runInContext(source.slice(source.indexOf('        async function safeFetch'),source.indexOf('        // ===============================================\n        // CANLI')),ctx);
 let calls=0;
 ctx.fetch=async()=>{calls++; const err=new Error('timeout');err.name='AbortError';throw err;};
 await assert.rejects(run("safeFetch({action:'updateCustomer'})"),/kaydedilmiş olabilir/);
 assert.equal(calls,4);
 let transientCalls=0;
 ctx.fetch=async()=>{transientCalls++;return transientCalls<3 ? {ok:false,status:404} : {ok:true,text:async()=>'{"records":[]}'};};
 await assert.rejects(run("safeFetch({action:'getRecentRecords'})"),error=>error.httpStatus===404);
 assert.equal(transientCalls,1);
 await run("safeFetch({action:'getLeaderboard'})");assert.equal(transientCalls,3);
 let loginAttempts=0;
 ctx.fetch=async()=>{loginAttempts++;return loginAttempts<3 ? {ok:false,status:404} : {ok:true,text:async()=>'{"status":"success","token":"test-token"}'};};
 assert.equal((await run("safeFetch({action:'login',data:{}})")).token,'test-token');
 assert.equal(loginAttempts,3);
 loginAttempts=0;
 ctx.fetch=async()=>{loginAttempts++;return {ok:true,text:async()=>'{"status":"error","message":"Hatalı şifre."}'};};
 assert.equal((await run("safeFetch({action:'login',data:{}})")).status,'error');
 assert.equal(loginAttempts,1);
 loginAttempts=0;
 ctx.fetch=async()=>{loginAttempts++;return {ok:false,status:404};};
 await assert.rejects(run("safeFetch({action:'login',data:{}})"),error=>error.httpStatus===404);
 assert.equal(loginAttempts,4);
 const requests=[];
 ctx.fetch=async(url, options)=>{requests.push({url,options});return {ok:true,text:async()=>'{"records":[]}'};};
 await run("safeFetch({action:'getRecentRecords',token:'private-token'})");
 await run("safeFetch({action:'getRecentRecords',token:'private-token'})");
 assert.notEqual(requests[0].url,requests[1].url);
 assert.match(requests[0].url, /[?&]_request=/);
 assert.equal(requests[0].options.method,'POST');
 assert.equal(requests[0].options.cache,'no-store');
 assert.equal(requests[0].options.credentials,'omit');
 assert.ok(!requests[0].url.includes('private-token'));
 assert.equal(JSON.parse(requests[0].options.body).token,'private-token');
 ctx.fetch=async()=>({ok:true,text:async()=>'{"status":"error","message":"Sadece POST desteklenir"}'});
 await assert.rejects(run("safeFetch({action:'getRecentRecords'})"),/POST yerine GET/);
 ctx.fetch=async()=>({ok:true,text:async()=>'<html>login</html>'});
 await assert.rejects(run("safeFetch({action:'getRecentRecords'})"),/geçersiz yanıt/);
 // Server reads a sheet name once, preserves sales history, and surfaces read errors.
 let names=0, reads=0;
 const row=['22.09.2026 10:00','İnegöl','arandı','Customer','5551234567','1','','','Product','Satışa Döndü','','','Evet',100,''];
 const sheet={getMaxColumns:()=>15,getName(){names++;return 'EYLÜL 2026';},getLastRow(){return 3;},getRange(){reads++;return {getValues(){return [row,row];}};}};
 const cache=new Map();
 const server=vm.createContext({console,SpreadsheetApp:{openById(){return {getSheetByName(){return sheet;}};}},CacheService:{getScriptCache(){return {get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)};}},Utilities:{formatDate(){return '2026-09';}}});
 vm.runInContext(backend,server);
 const result=vm.runInContext("getRecentRecords_('İnegöl Şubesi','2026-09')",server);
 assert.equal(result.records.length,1);assert.equal(result.totalRevenue,200);assert.equal(result.records[0].existingSales.length,2);assert.equal(names,1);assert.equal(reads,1);
 assert.throws(()=>vm.runInContext("getRecentRecords_('İnegöl Şubesi','2026-13')",server),/Geçersiz ay/);
 server.SpreadsheetApp.openById=()=>{throw Error('Permission denied');};
 assert.match(vm.runInContext("getRecentRecords_('İnegöl Şubesi','2026-09')",server).error,/Permission denied/);
 vm.runInContext("var builds=0; buildLeaderboardData_=()=>{builds++;return {leaderboard:[{branch:'Test',revenue:1}]};};getLeaderboardData_();getLeaderboardData_();",server);
 assert.equal(vm.runInContext('builds',server),1);
 const properties=new Map();
 server.PropertiesService={getScriptProperties:()=>({getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)})};
 server.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
 server.Utilities.computeDigest=()=>[1];server.Utilities.base64EncodeWebSafe=()=> 'record';server.Utilities.DigestAlgorithm={SHA_256:'sha'};
 vm.runInContext("var writes=0;updateCustomer_=()=>{writes++;return {status:'success'};};var operation={operationId:'same-request',data:{branch:'Test',sheetName:'Month',rowIndex:2}};updateCustomerOnce_(operation);updateCustomerOnce_(operation);",server);
 assert.equal(vm.runInContext('writes',server),1);
 vm.runInContext("operation.clientId='client-test';operation.sequence=2;operation.operationId='second';updateCustomerOnce_(operation);operation.sequence=1;operation.operationId='first';updateCustomerOnce_(operation);operation.sequence=2;operation.operationId='second';updateCustomerOnce_(operation);",server);
 assert.equal(vm.runInContext('writes',server),2);
 vm.runInContext("operation.sequence=3;operation.operationId='third';updateCustomerOnce_(operation);",server);
 assert.equal(vm.runInContext('writes',server),3);
 assert.equal([...properties.keys()].filter(k=>k.startsWith('writes:')).length,0,'Tekrar-koruma kayıtları Script Properties içine yazılmamalı');
 // Eski sürümün bıraktığı writes: kayıtları temizlenir, diğer ayarlar korunur.
 const legacy=new Map([['writes:a','["x"]'],['writes:a:client:c','3'],['sale:s:op','{}'],['records-version:s','v1'],['SECRET_SALT','keep']]);
 const legacyProps={getProperties:()=>Object.fromEntries(legacy),setProperties(values,deleteOthers){if(deleteOthers)legacy.clear();Object.entries(values).forEach(([k,v])=>legacy.set(k,v));}};
 assert.equal(vm.runInContext('cleanupLegacyWriteMarkers_',server)(legacyProps),2);
 assert.deepEqual([...legacy.keys()].sort(),['SECRET_SALT','records-version:s','sale:s:op']);


 // Contact rules apply equally in the editor and before a sheet write.
 assert.equal(run("requiresStaffNote('Bilgi verildi, olumsuz')"),true);
 assert.equal(run("requiresStaffNote('Tekrar Aranacak')"),true);
 assert.equal(run("hasCallbackNote('CEVAP VERMEDİ')"),true);
 assert.equal(run("hasCallbackNote('Meşgule Attı, sonra arayın')"),true);
 assert.equal(run("hasCallbackNote('Fiyat yüksek buldu')"),false);
 const ruleContext=vm.createContext({});vm.runInContext(backend,ruleContext);
 assert.throws(()=>vm.runInContext("applyContactRules_({9:'Bilgi verildi, olumsuz',10:'   '})",ruleContext),/notu zorunludur/);
 assert.equal(vm.runInContext("applyContactRules_({9:'Bilgi verildi, olumsuz',10:'Fiyat yüksek bulundu'})[9]",ruleContext),'Bilgi verildi, olumsuz');
 for(const note of ['Meşgule Attı','CEVAP VERMEDİ','cevap vermiyor','Meşgule   attı - Cevap vermedi','açmıyor ','açmadı','ACMIYOR','ulaşılamadı']) {
   ruleContext.testNote=note;
   const corrected=vm.runInContext("applyContactRules_({2:'arandı',9:'Satışa Döndü',10:testNote,12:'Evet',13:100})",ruleContext);
   assert.equal(corrected[2],'arandı');assert.equal(corrected[9],'Tekrar Aranacak');assert.equal(corrected[10],note.trim());assert.equal(corrected[12],'Hayır');assert.equal(corrected[13],'');
 }
 for (const result of ['Müşteri Mağazaya Gelecek','Bilgi verildi, olumsuz','Satışa Döndü','Tekrar Aranacak']) {
   ruleContext.testResult=result;
   assert.throws(()=>vm.runInContext("applyContactRules_({9:testResult,10:' '})",ruleContext),/notu zorunludur/);
   assert.equal(vm.runInContext("applyContactRules_({5:'M100',9:testResult,10:'Müşteri ile görüşüldü',13:100})[9]",ruleContext),result);
 }
 assert.equal(run("hasCallbackNote('Fiyatı açmadık')"),false);
 // Server rejects sale results without a positive amount before setValues/flush.
 let validatedWrites=0;
 const validationSheet={getMaxRows:()=>100,getLastRow:()=>2,getMaxColumns:()=>17,getRange(row,col){return {
   getValues:()=>row===1 ? [['Son Güncelleme']] : [Array(15).fill('')],
   setValues(){if(col===1)validatedWrites++;},setNumberFormat(){}
 };}};
 ruleContext.SpreadsheetApp={openById:()=>({getSheetByName:()=>validationSheet}),flush(){}};
 ruleContext.saleEdit={branch:'Gebze Şubesi',sheetName:'EKİM 2026',rowIndex:2,date:'30.10.2026 12:00',
   status:'arandı',result:'Satışa Döndü',note:'Makyaj masası ve gardırop aldı',isOrder:'Hayır',customerNo:'M200'};
 for (const amount of ['',0,-1,'Infinity']) {
   ruleContext.saleEdit.amount=amount;
   assert.throws(()=>vm.runInContext('updateCustomer_(saleEdit)',ruleContext),/tutarı.*zorunludur/);
 }
 assert.equal(validatedWrites,0);
 ruleContext.saleEdit.amount='55990.50';ruleContext.saleEdit.customerNo='';
 assert.throws(()=>vm.runInContext('updateCustomer_(saleEdit)',ruleContext),/müşteri no zorunludur/);
 assert.equal(validatedWrites,0);
 ruleContext.saleEdit.customerNo='M200';
 const confirmedSale=vm.runInContext("applyContactRules_({2:'aranmadı',5:'M200',9:'Satışa Döndü',10:'Satış tamamlandı',12:'Hayır',13:'55990.50'})",ruleContext);
 assert.equal(confirmedSale[2],'arandı');assert.equal(confirmedSale[12],'Evet');assert.equal(confirmedSale[13],55990.5);
 assert.equal(vm.runInContext('updateCustomer_(saleEdit).status',ruleContext),'success');
 assert.equal(validatedWrites,1);
 // Native transport avoids HTTP fetch and retains the normal authentication dispatcher.
 let nativePayload;
 ctx.google={script:{run:{withSuccessHandler(fn){this.success=fn;return this;},withFailureHandler(fn){this.failure=fn;return this;},panelRequest(payload){nativePayload=payload;this.success({status:'success',records:[]});}}}};
 ctx.fetch=()=>{throw Error('Native path must not use HTTP');};
 const nativeResult=await run("safeFetch({action:'getRecentRecords',token:'test'})");
 assert.equal(nativeResult.status,'success');assert.equal(nativePayload.token,'test');
 delete ctx.google;
 server.ContentService={MimeType:{JSON:'json'},createTextOutput(text){return {setMimeType(){return this;},getContent(){return text;}};}};
 vm.runInContext("var bootstrapReads=0;generateToken_=()=> 'test-token';getRecentRecords_=()=>{bootstrapReads++;return {records:[{rowIndex:2}],totalRevenue:10};};",server);

 const fastLogin=vm.runInContext("panelRequest({action:'login',data:{branch:'Sultanbeyli Şubesi',password:BRANCH_PASSWORDS['Sultanbeyli Şubesi'],includeRecords:false}})",server);
 assert.equal(fastLogin.status,'success');assert.equal(vm.runInContext('bootstrapReads',server),0);
 assert.ok(source.includes('includeRecords: false'));
 assert.ok(html.includes('id="loginProgress"'));
 assert.ok(!html.includes('id="leaderboardLoadBtn"'));
 const beforeCache=run('queue.length');
 ctx.localStorage={getItem:()=>JSON.stringify({time:Date.now(),list:[{branch:'Sultanbeyli Şubesi',revenue:10}]})};
 await run('loadLeaderboard()');assert.equal(run('queue.length'),beforeCache);
 assert.equal(run('leaderboardData[0].branch'),'Sultanbeyli Şubesi');
 delete ctx.localStorage;
 const bootstrap=vm.runInContext("panelRequest({action:'login',data:{branch:'Gebze Şubesi',password:BRANCH_PASSWORDS['Gebze Şubesi'],includeRecords:true,month:'2026-09'}})",server);
 assert.equal(bootstrap.status,'success');assert.equal(bootstrap.initialData.records.length,1);assert.equal(bootstrap.month,'2026-09');
 const unauthorized=vm.runInContext("panelRequest({action:'getRecentRecords',data:{branch:'Gebze Şubesi',month:'2026-09'},token:'wrong'})",server);
 assert.equal(unauthorized.status,'error');assert.equal(vm.runInContext('bootstrapReads',server),1);
 const publicFunctions=[...backend.matchAll(/^function (\w+)\(/gm)].map(m=>m[1]).filter(n=>!n.endsWith('_'));
 assert.deepEqual(publicFunctions.sort(),['doGet','doPost','panelRequest','setupCallbackFollowUp']);
 let bootstrapRefreshes=0;
 ctx.setInterval=()=>0;ctx.refreshData=()=>{bootstrapRefreshes++;};
 run("loginSuccess('Gebze Şubesi',{records:[{name:'Loaded',rowIndex:2}]},document.getElementById('monthFilter').value)");
 assert.equal(bootstrapRefreshes,0);assert.equal(run('allRecords[0].name'),'Loaded');

 const saleRows=[Array(17).fill('')];let salesWritten=0, openedBranch;
 const saleSheet={getName:()=> 'EYLÜL 2026',getMaxColumns:()=>17,getMaxRows:()=>100,getLastRow:()=>saleRows.length,
 getRange(row,col,rows=1,cols=1){return {setNumberFormat(){},getValues:()=>Array.from({length:rows},(_,i)=>Array.from({length:cols},(_,j)=>saleRows[row-1+i]?.[col-1+j] ?? '')),setValues(values){if(col===1 && cols===14)salesWritten++;values.forEach((r,i)=>{saleRows[row-1+i] ||= Array(17).fill('');r.forEach((value,j)=>saleRows[row-1+i][col-1+j]=value);});}};}};
 const saleProperties=new Map();
 const saleServer=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>saleProperties.get(k),setProperty:(k,v)=>saleProperties.set(k,v)})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},SpreadsheetApp:{openById(id){openedBranch=id;return {getSheetByName:()=>saleSheet};},flush(){}},Utilities:{formatDate(date,zone,format){return format.includes('yyyy') ? '2026-09-30T12:00' : '30.09.2026 12:00';}}});
 require('./test-support/sale-metadata.cjs')(saleServer.SpreadsheetApp);
vm.runInContext(backend,saleServer);
 saleServer.getCurrentSalePeriod_=()=>({month:"2026-09",sheetName:"EYLÜL 2026"});
 vm.runInContext("var salePayload={operationId:'sale-test-123456',data:{branch:'Gebze Şubesi',date:'2026-09-30T12:00',name:'Test',contact:'05301234567',customerNo:'001',amount:'55990',category:'Beyaz Eşya',product:'Test ürün',media:'Instagram',note:'Satış tamamlandı'}}",saleServer);
 vm.runInContext('addSale_(salePayload);addSale_(salePayload)',saleServer);
 assert.equal(salesWritten,1);assert.equal(saleRows[1][5],'001');assert.equal(saleRows[1][13],55990);assert.equal(saleRows[1][9],'Satışa Döndü');assert.equal(saleRows[1].length,17);assert.equal(saleRows[1][15],'');assert.match(saleRows[1][16],/^\d{2}\.\d{2}\.\d{4} /);

 saleServer.SpreadsheetApp.flush=()=>{throw Error('Lost acknowledgement');};
 const repeatedSale=vm.runInContext("salePayload.operationId='sale-test-654321';salePayload.data.contact='05309876543';salePayload.data.customerNo='002';addSale_(salePayload)",saleServer);
 assert.equal(repeatedSale.retryable,true);
 assert.equal(salesWritten,2);
 saleServer.SpreadsheetApp.flush=()=>{};
 assert.equal(vm.runInContext('addSale_(salePayload).status',saleServer),'success');
 assert.equal(salesWritten,2);
 assert.equal(openedBranch,vm.runInContext("SHEET_CONFIGS.find(c=>c.displayName==='Gebze Şubesi').id",saleServer));
 for(const key of ['name','contact','category','product','media','note','date']) {
   saleServer.missingKey=key;
   assert.throws(()=>vm.runInContext("validateSale_({...salePayload.data,[missingKey]:' '})",saleServer));
 }
 assert.throws(()=>vm.runInContext("validateSale_({...salePayload.data,amount:0})",saleServer));
 assert.throws(()=>vm.runInContext("validateSale_({...salePayload.data,note:'açmadı'})",saleServer));
 const forbiddenSale=vm.runInContext("panelRequest({action:'addSale',token:'wrong',data:{branch:'Gebze Şubesi'}})",server);
 assert.equal(forbiddenSale.status,'error');
 assert.ok(!html.includes('Yeniden bağlan</button>'));
 assert.ok(html.includes('id="addSaleForm"'));
 assert.ok(!source.includes('recordsRetryCount >= 3'));
 console.log('PASS: native RPC; bootstrap list; no duplicate post-login read; authorization; private server helpers; automatic cached leaderboard; fast Sultanbeyli authentication; login loading indicator; JavaScript syntax; immediate branches; request deduplication; month race; failure recovery; retained data; parallel customer saves; immediate same-customer saves; failed edit preservation; background refresh during save; successful retry; bounded retries; transient 404 recovery; server duplicate suppression; invalid response; sheet read and sales history; invalid month; server errors; leaderboard cache.');
})().catch(error=>{console.error(error);process.exitCode=1;});
