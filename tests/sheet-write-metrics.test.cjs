const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const backend=require('./test-support/backend-source.cjs')();
const html=fs.readFileSync('src/index.html','utf8');
const source=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('const API_URL'));
const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{value:'',style:{},textContent:'',innerHTML:'',addEventListener(){},classList:{add(){},remove(){},contains(){return true;}}});return elements.get(id);};
const ui=vm.createContext({console,window:{addEventListener(){}},document:{getElementById:get,addEventListener(){}},
 navigator:{onLine:true},sessionStorage:{getItem:()=> 'token'},setTimeout:()=>0,clearTimeout(){},AbortController});
vm.runInContext(source,ui);
const context=vm.createContext({});vm.runInContext(backend,context);
const amounts=[[73899,73899],['73.899',73899],['2.241.285',2241285],['73.899,50 TL',73899.5],
 ['73,899.50',73899.5],['55 990,50',55990.5],['55990.50',55990.5],['0,50',0.5],
 ['1,234,567.89',1234567.89],['12.34.56',0],['1,2,3',0],['#VALUE!',0],[Infinity,0],[null,0],['',0]];
for(const [value,expected] of amounts){context.value=value;ui.value=value;
 assert.equal(vm.runInContext('parseCiro_(value)',context),expected,'Server money parsing: '+value);
 assert.equal(vm.runInContext('parseCurrency(value)',ui),expected,'UI money parsing: '+value);
}
assert.equal(vm.runInContext('getRevenue({amount:0,revenue:9999})',ui),0,'A genuine zero must not fall back to computed revenue');
assert.equal(vm.runInContext('getRevenue({amount:100,revenue:9999})',ui),100,'The entered amount has priority');
assert.equal(vm.runInContext('getRevenue({amount:null,revenue:100})',ui),100);
assert.match(vm.runInContext('formatMoney(55990.50)',ui),/55\.990,50/,'Do not round away kuruş');

const branch='İzmit Şubesi',sheetName='AĞUSTOS 2026';
const rows=[Array(17).fill(''),['10.08.2026 00:38','İzmit','arandı','Existing','05551111111','M1','Instagram','Mobilya','Masa','Satışa Döndü','Önceki satış','','Evet',100,'','P mevcut','']];
for(let i=2;i<20;i++)rows[i]=Array(17).fill('');
const props=new Map();let writes=0,flushFailure=false;
const sheet={getName:()=>sheetName,getLastRow:()=>rows.length,getMaxColumns:()=>17,getMaxRows:()=>100,
 getRange(row,col,n=1,width=1){return {
  getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:width},(_,j)=>{
   const column=col+j;
   if(column===15 && row+i>1)return Number(rows[row-1+i]?.[13]||0); // Full-column computed Ciro.
   return rows[row-1+i]?.[column-1]??'';
  })),setNumberFormat(){},setValues(values){
   if(col<=15 && col+width>15 && row>1)throw Error('You cannot change part of an array');
   if(col===1 && width===14)writes++;
   values.forEach((values,i)=>{rows[row-1+i] ||= Array(17).fill('');values.forEach((value,j)=>rows[row-1+i][col-1+j]=value);});
  }
 };}};
const server=vm.createContext({console,SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){if(flushFailure)throw Error('Temporary timeout');}},
 PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key),setProperty:(key,value)=>props.set(key,value)})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 Utilities:{formatDate(date,zone,format){return format.includes("'T'")?'2026-08-10T11:19':format==='yyyy-MM'?'2026-08':'10.08.2026 11:19';}}});
require('./test-support/sale-metadata.cjs')(server.SpreadsheetApp);
vm.runInContext(backend,server);
server.getCurrentSalePeriod_=()=>({"month":"2026-08","sheetName":"AĞUSTOS 2026"});const run=code=>vm.runInContext(code,server);
server.payload={operationId:'sale-formula-column-123',data:{branch,date:'2026-08-10T11:19',name:'Test Müşteri',
 contact:'05552222222',customerNo:'M2',amount:'506533',category:'Mobilya',media:'Web Sitesi Form',product:'Düğün paketi',note:'Satış tamamlandı'}};
const added=run('addSale_(payload)');assert.equal(added.status,'success','Adding a customer must not write into array-formula column O');
assert.equal(added.rowIndex,3,'Formula results in O must not push customers to the bottom of the sheet');
assert.equal(writes,1);assert.equal(rows[2][13],506533);assert.equal(rows[1][15],'P mevcut');assert.equal(rows[2][15],'');
assert.ok(rows[2][16]);assert.equal(run('addSale_(payload).status'),'success');assert.equal(writes,1);
server.edit={...server.payload.data,sheetName,rowIndex:3,date:'10.08.2026 11:19',status:'arandı',result:'Satışa Döndü',isOrder:'Evet',amount:506534};
assert.equal(run('updateCustomer_(edit).status'),'success','Editing must also preserve computed O');
assert.equal(rows[2][13],506534);assert.equal(writes,2);

// Old reservations saved 15 values, including O: reconcile only the 14 input columns.
server.payload.operationId='sale-old-reservation-123';server.payload.data.contact='05553333333';server.payload.data.customerNo='M3';
const values=['10.08.2026 11:19','İzmit','arandı','Test Müşteri','05553333333','M3','Web Sitesi Form','Mobilya','Düğün paketi','Satışa Döndü','Satış tamamlandı','','Evet',506533,''];
rows[3]=[...values,'',''];
const key='sale:'+run("SHEET_CONFIGS.find(c=>c.displayName==='İzmit Şubesi').id")+':'+server.payload.operationId;
props.set(key,JSON.stringify({completed:false,result:{status:'success',rowIndex:4,sheetName,month:'2026-08'},values,lastUpdatedAt:'02.11.2026 12:00:00'}));
assert.equal(run('addSale_(payload).status'),'success','Legacy pending writes recover despite computed O');assert.equal(writes,2);

// Several sales for one phone must all count, even when its newest referral is uncalled.
const sale=(amount)=>['01.08.2026 12:00','İzmit','arandı','Customer','05554444444','M4','','','Ürün','Satışa Döndü','Satıldı','','Evet',amount,''];
const referral=['10.08.2026 12:00','İzmit','aranmadı','Customer','05554444444','','','','Ürün','','','','Hayır','',''];
const rankRows=[sale('73.899'),sale(100),referral];
const rankSheet={getName:()=>sheetName,getMaxColumns:()=>15,getLastRow:()=>4,getRange:()=>({getValues:()=>rankRows})};
server.SpreadsheetApp.openById=()=>({getSheetByName:()=>rankSheet});
const ranking=run('buildLeaderboardData_()');
assert.ok(ranking.leaderboard.every(item=>item.revenue===73999 && !item.error),'Ranking counts every distinct sale row instead of only the newest referral');
const list=run("readRecentRecords_('İzmit Şubesi','2026-08')");assert.equal(list.totalRevenue,73999);
ui.customer=list.records[0];assert.equal(vm.runInContext('getCustomerHistorySummary(customer).totalRevenue',ui),73999,'UI, list and ranking must agree');
console.log('PASS: Turkish/international money parsing agrees; kuruş and zero preserved; formula O and P untouched on add/edit; append ignores computed rows; legacy reservations recover; ranking/list/UI count all sales consistently.');
