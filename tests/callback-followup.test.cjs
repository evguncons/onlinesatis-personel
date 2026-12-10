const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=require('./test-support/backend-source.cjs')();
let now=Date.parse('2026-10-30T12:00:00Z');
class ClockDate extends Date {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
const props=new Map(),changes=[];let uuid=0,allowLock=true,onLock=null;
function makeSheet(name,rows,width=17){
 const sheet={name,rows,width,getName(){return name;},getLastRow(){return rows.length;},getMaxRows:()=>1000,getMaxColumns(){return this.width;},
 insertColumnsAfter(after,count){assert.equal(after,this.width);this.width+=count;},
 getRange(row,col,n=1,w=1){return {
  getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[row-1+i]?.[col-1+j] ?? '')),
  setValues(values){values.forEach((values,i)=>{rows[row-1+i] ||= Array(sheet.width).fill('');values.forEach((value,j)=>rows[row-1+i][col-1+j]=value);});changes.push({row,col,n,w});},
  setNumberFormat(){return this;}
 };},
 getRangeList(addresses){return {setValue(value){addresses.forEach(address=>{const m=address.match(/^([CQ])(\d+)$/);assert.ok(m,'Sweep may only write C or Q');const col=m[1]==='C'?3:17;rows[Number(m[2])-1][col-1]=value;changes.push({row:Number(m[2]),col,value});});}};}
 };return sheet;
}
const heading=()=>Array.from({length:17},(_,i)=>i===15?'P korunacak':i===16?'Son Güncelleme':'Başlık');
const row=(hours,patch={})=>{
 const r=Array(17).fill('');r[0]='01.10.2026 10:00';r[1]='Gebze';r[2]='arandı';r[3]='Müşteri';r[4]='05551234567';r[5]='M100';
 r[8]='Masa';r[9]='Tekrar Aranacak';r[10]='Müşteri cevap vermiyor';r[12]='Hayır';r[15]='P korunacak';
 if(hours!==null)r[16]=stamp(now-hours*3600000);
 Object.entries(patch).forEach(([key,value])=>r[key]=value);return r;
};
const sheets=new Map();
const ctx=vm.createContext({console,Date:ClockDate,SpreadsheetApp:{openById:()=>({getSheetByName:name=>sheets.get(name),getSheets:()=>[...sheets.values()]}),flush(){}},
 CacheService:{getScriptCache:()=>{const m=globalThis.__cbCache||(globalThis.__cbCache=new Map());return {get:k=>m.has(k)?m.get(k):null,put:(k,v)=>m.set(k,v)};}},
 PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key),setProperty:(key,value)=>props.set(key,value)})},
 LockService:{getScriptLock:()=>({tryLock(){if(onLock){const fn=onLock;onLock=null;fn();}return allowLock;},releaseLock(){}})},
 Utilities:{getUuid:()=>String(++uuid),DigestAlgorithm:{SHA_256:'sha'},computeDigest:(_,text)=>[...Buffer.from(text)],base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url')}});
vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
function stamp(time){ctx.stampTime=time;return run('formatUpdatedAt_(new Date(stampTime))');}
const notes=['açmadı','müşteri açmıyor','meşgule attı','meşgule atıyor','cevap vermiyor','Cevap Vermedi','YANIT VERMİYOR','ulaşılamadı'];
for(const note of notes){ctx.testNote=note;
 const fixed=run("applyContactRules_({2:'arandı',9:'Satışa Döndü',10:testNote,12:'Evet',13:100})");
 assert.equal(fixed[2],'arandı');assert.equal(fixed[9],'Tekrar Aranacak');assert.equal(fixed[12],'Hayır');assert.equal(fixed[13],'');assert.equal(fixed[10],note);
}
assert.equal(run("hasCallbackNote_('Fiyatı açmadık')"),false);
assert.equal(run("applyContactRules_({2:'aranmadı',9:'',10:'açmadı'})[2]"),'aranmadı','Explicit manual uncalled status is respected');
const active=makeSheet('EKİM 2026',[heading(),row(null,{2:'aranmadı',9:'',10:''})],16);sheets.set(active.name,active);
ctx.edit={branch:'Gebze Şubesi',sheetName:active.name,rowIndex:2,date:active.rows[1][0],status:'arandı',result:'Bilgi verildi, olumsuz',note:'cevap vermiyor',isOrder:'Hayır',amount:''};
assert.equal(run("updateCustomerOnce_({operationId:'callback-operation-123',data:edit}).status"),'success');
assert.equal(active.width,17);assert.equal(active.rows[1][2],'arandı');assert.equal(active.rows[1][9],'Tekrar Aranacak');
assert.equal(active.rows[1][16],'30.10.2026 15:00:00');assert.equal(active.rows[1][15],'P korunacak');
assert.equal(active.rows[1][0],'01.10.2026 10:00','Referral date must not be replaced by update time');
assert.ok(![...props.keys()].some(key=>key.startsWith('callback-sheets:')),'Saving no longer registers a timer');
now+=3600000;
run("updateCustomerOnce_({operationId:'callback-operation-123',data:edit})");
assert.equal(active.rows[1][16],'30.10.2026 15:00:00','Retrying the same operation preserves Q');
run("updateCustomerOnce_({operationId:'callback-operation-456',data:edit})");
assert.equal(active.rows[1][16],'30.10.2026 16:00:00','A new staff save updates Q');
const records=run("readRecentRecords_('Gebze Şubesi','2026-10')");
assert.equal(records.records[0].lastUpdatedAt,'30.10.2026 16:00:00');
assert.equal(records.records[0].referralHistory[0].lastUpdatedAt,'30.10.2026 16:00:00');

// Old timer invocations must never read or mutate customer data, regardless of age/result.
const originalRows=JSON.stringify(active.rows), originalProperties=JSON.stringify([...props]);
let opened=0,installed=0;
ctx.SpreadsheetApp.openById=()=>{opened++;throw Error('Disabled follow-up must not access Sheets');};
const triggers=[{getHandlerFunction:()=> 'unrelatedHandler'},
 {getHandlerFunction:()=> 'runCallbackFollowUp_'},{getHandlerFunction:()=> 'runCallbackFollowUp_'}];
ctx.ScriptApp={getProjectTriggers:()=>[...triggers],deleteTrigger(trigger){triggers.splice(triggers.indexOf(trigger),1);},
 newTrigger(){installed++;throw Error('Follow-up must never be reinstalled');}};
now+=365*24*3600000;
assert.equal(run('runCallbackFollowUp_().status'),'disabled');
assert.equal(triggers.length,1);assert.equal(triggers[0].getHandlerFunction(),'unrelatedHandler');
assert.equal(run('runCallbackFollowUp_().status'),'disabled');
assert.equal(opened,0);assert.equal(JSON.stringify(active.rows),originalRows);
assert.equal(JSON.stringify([...props]),originalProperties);
ctx.Session={getActiveUser:()=>({getEmail:()=>''}),getEffectiveUser:()=>({getEmail:()=> 'owner@example.test'})};
assert.throws(()=>run('setupCallbackFollowUp()'),/proje sahibi/);
ctx.Session.getActiveUser=()=>({getEmail:()=> 'staff@example.test'});
assert.throws(()=>run('setupCallbackFollowUp()'),/proje sahibi/);
ctx.Session.getActiveUser=()=>({getEmail:()=> 'owner@example.test'});
assert.equal(run('setupCallbackFollowUp().status'),'disabled');assert.equal(installed,0);
ctx.ScriptApp.getProjectTriggers=()=>{throw Error('Temporary trigger service failure');};
assert.equal(run('runCallbackFollowUp_().status'),'disabled','Cleanup failure cannot reactivate status changes');
assert.equal(opened,0);
for(const helper of ['processCallbackSheet_','registerCallbackSheet_','isPendingCallbackRow_','CALLBACK_REOPEN_HOURS']) {
 assert.ok(!source.includes(helper),'Automatic status-change code must be removed: '+helper);
}

(async()=>{
 // Reuse the existing DOM harness to exercise the actual note input and submit events.
 const uiSource=fs.readFileSync('tests/customer-history.test.cjs','utf8');
 const prefix=uiSource.slice(0,uiSource.indexOf('(async () =>'));
 await eval(prefix+`(async()=>{
   run('openEditModal(0)');
   get('m_status').value='arandı';get('m_result').value='Satışa Döndü';get('m_amount').value='100';
   get('m_note').value='Müşteri cevap vermiyor';
   get('m_note').listeners.input();
   assert.equal(get('m_status').value,'arandı');assert.equal(get('m_result').value,'Tekrar Aranacak');
   assert.equal(get('m_amount').required,false);
   const writes=[];ctx.saveCustomerInBackground=data=>writes.push(data);ctx.showToast=()=>{};
   await get('editForm').listeners.submit({preventDefault(){}});
   assert.equal(writes.length,1);assert.equal(writes[0].status,'arandı');assert.equal(writes[0].result,'Tekrar Aranacak');
   assert.equal(writes[0].isOrder,'Hayır');assert.equal(writes[0].amount,'');
   assert.equal(writes[0].lastUpdatedAt,undefined,'Server owns Q timestamps');
 })()`);
 console.log('PASS: callback notes stay called with repeat result; Q tracks staff saves; old timers never access Sheets and remove only their own triggers; setup cannot reinstall; real form flow is preserved.');
})().catch(error=>{console.error(error);process.exitCode=1;});
