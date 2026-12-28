// Ciro denetimi: sunucu toplamı, şube sıralaması ve ekrandaki tutar her tabloda kuruşu kuruşuna aynı olmalı.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const backend=require('./test-support/backend-source.cjs')();
const html=fs.readFileSync('src/index.html','utf8');
const source=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('const API_URL'));
const elements=new Map();
const get=id=>{if(!elements.has(id))elements.set(id,{id,value:'',style:{},textContent:'',innerHTML:'',addEventListener(){},setAttribute(){},classList:{add(){},remove(){},toggle(){},contains(){return true;}}});return elements.get(id);};
const ui=vm.createContext({console,window:{addEventListener(){}},document:{getElementById:get,addEventListener(){}},
 navigator:{onLine:true},sessionStorage:{getItem:()=>'token'},setTimeout:()=>0,clearTimeout(){},AbortController});
vm.runInContext(source,ui);

let rows=[];
const MONTHS=['OCAK','ŞUBAT','MART','NİSAN','MAYIS','HAZİRAN','TEMMUZ','AĞUSTOS','EYLÜL','EKİM','KASIM','ARALIK'];
const now=new Date(Date.now()+3*3600000),month=now.toISOString().slice(0,7),sheetName=MONTHS[now.getUTCMonth()]+' '+now.getUTCFullYear();
const sheet={getName:()=>sheetName,getMaxColumns:()=>17,getLastRow:()=>rows.length+1,
 getRange:(r,c,n,width)=>({getValues:()=>rows.map(row=>row.slice(0,width))})};
const server=vm.createContext({console,SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet})}});
vm.runInContext(backend,server);
const row=fields=>Object.assign(Array(17).fill(''),{0:'05.12.2026 10:00',1:'Gölcük',2:'arandı',3:'Test',4:'05551112233',5:'M1'},fields);
function measure(list){
 rows=list;
 const result=JSON.parse(vm.runInContext(`JSON.stringify(readRecentRecords_('Gölcük Şubesi','${month}'))`,server));
 assert.equal(result.error,undefined);
 const board=vm.runInContext('buildLeaderboardData_()',server).leaderboard[0];
 assert.equal(board.error,undefined);
 ui.response=result;
 const shown=vm.runInContext(`allRecords=deduplicateRecords(normalizeCustomerRecords(response.records));updateDashboardMetrics();
  allRecords.reduce((sum,item)=>sum+Math.round(getCustomerHistorySummary(item).totalRevenue*100),0)`,ui)/100;
 assert.equal(board.revenue,result.totalRevenue,'Leaderboard and list total must agree');
 assert.equal(shown,result.totalRevenue,'Screen and server total must agree');
 assert.equal(get('metricMonthRevenue').textContent,ui.format(result.totalRevenue));
 return result.totalRevenue;
}
ui.format=value=>vm.runInContext(`formatMoney(${value})`,ui);
const sale={9:'Satışa Döndü',12:'Evet'};

// Satış işaretinin yazım farkı ciroyu değiştirmez.
for(const mark of [sale,{9:'SATIŞA DÖNDÜ'},{9:' Satışa  Döndü '},{9:'Satış yapıldı'},{12:'EVET'},{12:'Evet, Satış Yapıldı'}])
 assert.equal(measure([row({...mark,13:1000})]),1000,JSON.stringify(mark));
for(const mark of [{9:'Satış yapılmadı'},{9:'Bilgi verildi, olumsuz',12:'Hayır'},{9:'Tekrar Aranacak'}])
 assert.equal(measure([row({...mark,13:1000})]),0,JSON.stringify(mark));
for(const [text,expected] of [['15.000,-',15000],['15.000.',15000],['73.899,50 TL',73899.5],['15000 peşin 3000 taksit',0],
 ['14,500',14500],['1,250,000',1250000],['14 500',14500],['14.500-',14500],['5.000 + 3.000',8000],['14.500 (2 adet)',0],['10.000-5.000',0],['1.2.3',0],['0,01',0.01]])
 assert.equal(measure([row({...sale,13:text})]),expected,text);

// Aynı müşterinin ayrı satışları toplanır, yeniden başvurusu ciroyu ikilemez.
assert.equal(measure([row({...sale,13:1000}),row({...sale,13:500.55}),row({2:'aranmadı'})]),1500.55);
assert.equal(get('metricMonthRevenueNote').textContent,'Seçili ay');
// Tutarı eksik eski satış, daha yeni bir görüşmenin arkasında kalsa da ciro kartında bildirilir.
assert.equal(measure([row({...sale,13:''}),row({...sale,13:1000,0:'09.12.2026 10:00'})]),1000);
assert.equal(get('metricMonthRevenueNote').textContent,'1 satışın tutarı eksik');

// Tutar yazılı, sonuç satış değil: ciro değişmez ama şubeye düzeltmesi için gösterilir.
const conflicts=()=>JSON.parse(vm.runInContext("checkMissingInfo(allRecords);JSON.stringify({conflict:conflictRecords.map(r=>[r.rowIndex,r.amount]),missing:missingInfoRecords.map(r=>r.rowIndex)})",ui));
const negative={9:'Bilgi verildi, olumsuz',12:'Evet',13:29889};
assert.equal(measure([row(negative)]),29889);
assert.match(get('metricMonthRevenueNote').textContent,/29\.889 kontrol bekliyor/);
assert.deepEqual(conflicts(),{conflict:[[2,29889]],missing:[]});
// Hatalı satır daha yeni bir görüşmenin arkasında kalsa da bulunur; doğru satışlar listeye girmez.
measure([row(negative),row({9:'Tekrar Aranacak',12:'Hayır',0:'09.12.2026 10:00'}),row({...sale,13:500,4:'05552223344'})]);
assert.deepEqual(conflicts(),{conflict:[[2,29889]],missing:[]});
// Onayı kaldırılmış ama tutarı kalmış satır panel cirosuna girmez, yine de düzeltilmelidir (CRM onu sayar).
assert.equal(measure([row({...negative,12:'Hayır'})]),0);
assert.deepEqual(conflicts().conflict,[[2,29889]]);
// Önce satış, sonra ayrı başvuruda olumsuz görüşme hata değildir.
measure([row({...sale,13:29889}),row({9:'Bilgi verildi, olumsuz',12:'Hayır',0:'09.12.2026 10:00'})]);
assert.deepEqual(conflicts(),{conflict:[],missing:[]});
assert.equal(get('metricMonthRevenueNote').textContent,'Seçili ay');
// Tutarı eksik eski satır da düzeltilebilsin diye listelenir.
measure([row({...sale,13:''}),row({9:'Bilgi verildi, olumsuz',12:'Hayır',0:'09.12.2026 10:00'})]);
assert.deepEqual(conflicts(),{conflict:[],missing:[2]});

// Rastgele tablolar, bağımsız toplama göre (sabit tohum: hata tekrarlanabilir).
let seed=20261228;
const pick=list=>list[(seed=(seed*1103515245+12345)%2147483648)%list.length];
for(let round=0;round<200;round++){
 const table=Array.from({length:50},()=>row({0:pick(['05.12.2026 10:00','12.12.2026 09:00','']),2:pick(['arandı','aranmadı','']),
  3:pick(['A','B','Ali Şen','ALİ ŞEN','']),4:pick(['','05551112233','+90 555 111 22 33','5552223344','123','-']),5:pick(['','M1','m1','-','0','7']),
  9:pick(['','Satışa Döndü','Bilgi verildi, olumsuz']),12:pick(['','Evet','Hayır']),13:pick(['',0,1000,1000,'2.500,75',33.34,0.1])}));
 const expected=table.filter(r=>(r[3]||r[4]||r[5])&&(r[9]==='Satışa Döndü'||r[12]==='Evet'))
  .reduce((sum,r)=>sum+(typeof r[13]==='number'?Math.round(r[13]*100):r[13]?250075:0),0)/100;
 assert.equal(measure(table),expected,'Round '+round);
}
console.log('Revenue tests passed.');
