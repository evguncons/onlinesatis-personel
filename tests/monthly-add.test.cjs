const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let now=Date.parse('2026-12-02T09:00:00Z'); // Türkiye: 31 Ekim 23:59.
class ClockDate extends Date {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
const properties=new Map(),books=new Map();let fullReads=0,writes=0,failWrite=false;
function makeSheet(name){
 const rows=[Array(17).fill('')];rows[0][16]='Son Güncelleme';let maxRows=100;
 return {rows,getName:()=>name,getMaxRows:()=>maxRows,getMaxColumns:()=>17,getLastRow:()=>rows.length,
  insertRowsAfter(after,count){maxRows+=count;},
  getRange(row,col,n=1,w=1){return {
   getValues(){if(row===2 && w===17 && n>1)fullReads++;return Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[row-1+i]?.[col-1+j]??''));},
   setNumberFormat(){},
   setValues(values){
    if(row>1 && col===1 && w===14){if(failWrite){failWrite=false;throw Error('Temporary service timeout');}writes++;}
    if(row>1 && col<=16 && col+w>15)throw Error('O/P must not be written');
    values.forEach((values,i)=>{rows[row-1+i] ||= Array(17).fill('');values.forEach((value,j)=>rows[row-1+i][col-1+j]=value);});
   }
  };}
 };
}
function book(id){if(!books.has(id)){const sheets=new Map();books.set(id,{sheets,getSheetByName:name=>sheets.get(name),getSheets:()=>[...sheets.values()],
 insertSheet(name){const sheet=makeSheet(name);sheets.set(name,sheet);return sheet;}});}return books.get(id);}
function trFormat(date,zone,format){
 const local=new Date(date.getTime()+3*3600000),pad=n=>String(n).padStart(2,'0');
 const y=local.getUTCFullYear(),m=pad(local.getUTCMonth()+1),d=pad(local.getUTCDate()),h=pad(local.getUTCHours()),min=pad(local.getUTCMinutes());
 return format.includes("'T'")?`${y}-${m}-${d}T${h}:${min}`:format==='yyyy-MM'?`${y}-${m}`:`${d}.${m}.${y} ${h}:${min}`;
}
const ctx=vm.createContext({Date:ClockDate,console,SpreadsheetApp:{openById:book,flush(){}},
 PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties.get(key),setProperty:(key,value)=>properties.set(key,value)})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{formatDate:trFormat}});
require('./test-support/sale-metadata.cjs')(ctx.SpreadsheetApp);
vm.runInContext(require('./test-support/backend-source.cjs')(),ctx);const run=code=>vm.runInContext(code,ctx);
const izmit=run("SHEET_CONFIGS.find(c=>c.displayName==='İzmit Şubesi').id");
const gebze=run("SHEET_CONFIGS.find(c=>c.displayName==='Gebze Şubesi').id");
const october=book(izmit).insertSheet('EKİM 2026');book(gebze).insertSheet('EKİM 2026');
for(let i=1;i<30;i++){october.rows[i]=Array(17).fill('');october.rows[i][14]=0;october.rows[i][15]='P korunacak';}
ctx.payload={operationId:'sale-current-month-123',data:{branch:'İzmit Şubesi',date:'2026-10-10T11:19',name:'Test',contact:'05551234567',
 customerNo:'M1',amount:'123123',category:'Mobilya',media:'Whatsapp',product:'Masa',note:'Satış tamamlandı'}};
const saved=run('addSale_(payload)');assert.equal(saved.status,'success');
assert.equal(saved.sheetName,'EKİM 2026');assert.equal(saved.month,'2026-10');assert.equal(saved.rowIndex,2);
assert.equal(october.rows[1][0],'10.10.2026 11:19','Selected sale date determines A and destination month even when the current month is December');
assert.equal(october.rows[1][13],123123);assert.equal(october.rows[1][15],'P korunacak');assert.equal(october.rows[1][14],0);
assert.equal(book(gebze).getSheetByName('EKİM 2026').rows.length,1,'Only the signed-in branch book is touched');
assert.equal(fullReads,1,'Existing month is read once for duplicate/append/receipt checks');

// Failed writes reserve their own row, so a different request cannot take it.
ctx.payload.operationId='sale-pending-october-123';ctx.payload.data.contact='05552222222';ctx.payload.data.customerNo='M2';
failWrite=true;assert.equal(run('addSale_(payload).retryable'),true);
const pending=structuredClone(ctx.payload);
ctx.payload={...structuredClone(pending),operationId:'sale-another-october-123',data:{...pending.data,contact:'05553333333',customerNo:'M3'}};
const next=run('addSale_(payload)');assert.equal(next.status,'success');assert.equal(next.rowIndex,4);

// Month rolls over in Turkey even if UTC is still October; retries retain their original month.
now=Date.parse('2026-10-31T21:01:00Z');ctx.payload=pending;
const recovered=run('addSale_(payload)');assert.equal(recovered.status,'success');assert.equal(recovered.sheetName,'EKİM 2026');assert.equal(recovered.rowIndex,3);
assert.equal(book(izmit).getSheetByName('KASIM 2026'),undefined,'A retry does not move the original reservation to November');
ctx.payload={...structuredClone(pending),operationId:'sale-new-november-123',data:{...pending.data,contact:'05554444444',customerNo:'M4',date:'2026-11-01T10:00'}};
const november=run('addSale_(payload)');assert.equal(november.status,'success');assert.equal(november.sheetName,'KASIM 2026');
assert.equal(november.rowIndex,2);assert.ok(book(izmit).getSheetByName('KASIM 2026'));
const before=writes;assert.equal(run('addSale_(payload).status'),'success');assert.equal(writes,before,'Response retries do not append again');
const html=fs.readFileSync('src/index.html','utf8');
const uiSource=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('const API_URL'));
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',addEventListener(){}});return nodes.get(id);};
const ui=vm.createContext({Date:ClockDate,window:{addEventListener(){}},document:{getElementById:node,addEventListener(){}},setTimeout:()=>0,clearTimeout(){}});
vm.runInContext(uiSource,ui);node('sale_date').value='2026-08-10T11:19';
vm.runInContext("currentBranch='İzmit Şubesi'",ui);
now=Date.parse('2026-12-31T09:00:00Z');
node('monthFilter').value='2026-11';
node('addSaleForm').reset=()=>{};
node('addModal').classList={remove(){}};
vm.runInContext('openAddSale()',ui);
assert.equal(node('sale_date').value,'2026-11-30T12:00');
assert.match(node('addSaleDestination').textContent,/KASIM 2026/);
node('sale_date').value='2026-08-10T11:19';
now=Date.parse('2026-10-31T21:01:00Z');
assert.equal(vm.runInContext("getSaleCandidate('add').month",ui),'2026-08','UI uses the selected sale date month');
assert.equal(vm.runInContext('getCurrentSalePeriod().sheetName',ui),'KASIM 2026');
console.log('PASS: append to the authenticated branch/selected sale month; backdated A preserved; one monthly read; distinct reserved rows; rollover retries stay in the original month; missing month created; repeat operation writes once.');
