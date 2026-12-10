const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('src/index.html','utf8');const script=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('const API_URL'));
const elements=new Map(),timers=new Map();let nextTimer=0;
function element(){return {value:'',innerHTML:'',textContent:'',style:{},children:[],appendChild(child){this.children.push(child);},addEventListener(){},classList:{add(){},remove(){},contains(){return true;}}};}
const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
const ctx=vm.createContext({console,window:{addEventListener(){},innerWidth:1280},document:{getElementById:get,addEventListener(){},createElement:element,createDocumentFragment:element},sessionStorage:{getItem:()=> 'test'},navigator:{onLine:true},setTimeout(fn){timers.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>timers.delete(id),setInterval(){},AbortController});
vm.runInContext(script,ctx);const run=s=>vm.runInContext(s,ctx);
get('monthFilter').value='2026-10';run("currentBranch='Gölcük Şubesi'");
const malformed={branch:'Gölcük Şubesi',sheetName:'EKİM 2026',rowIndex:2,date:'01.09.2026 12:00',name:123,contact:5301234567,customerNo:321,status:true,result:123,product:456,category:789,note:42,isOrder:false,amount:0};
let requestCount=0;ctx.safeFetch=async()=>{requestCount++;return {status:'success',records:[malformed],customerSales:{}};};
(async()=>{
 await run('refreshData()');
 assert.equal(get('recordCountInfo').textContent,'1 kayıt bulundu','Mixed cell types must display without retry loop');
 assert.equal(run('recordsRetryCount'),0);
 assert.equal(run('activeRecordsRequest'),null);
 assert.doesNotThrow(()=>run('renderTable()'));

 run("loginSuccess('Gölcük Şubesi',{records:[{...allRecords[0],name:42,product:99,status:true,result:123}]},'2026-10')");
 assert.equal(get('recordCountInfo').textContent,'1 kayıt bulundu');
 const render=ctx.renderTable;ctx.renderTable=()=>{throw Error('Unexpected view failure');};
 await run('refreshData(false)');const before=requestCount;
 assert.equal(run('recordsRetryCount'),0);assert.equal(run('recordsRenderFailureKey'), 'Gölcük Şubesi:2026-10');
 await run('refreshData(true)');assert.equal(requestCount,before);
 ctx.renderTable=render;await run('refreshData(false)');assert.equal(run('recordsRenderFailureKey'),null);
 const backend=require('./test-support/backend-source.cjs')();let width;
 const narrow={getName:()=> 'Ekim 2026',getLastRow:()=>2,getMaxColumns:()=>14,getRange(r,c,n,w){width=w;if(w>14)throw Error('Range exceeds grid');return {getValues:()=>[['02.10.2026 12:00','Gölcük',true,123,5301234567,321,'Instagram',789,456,123,42,'',false,0]]};}};
 const server=vm.createContext({SpreadsheetApp:{openById:()=>({getSheetByName:()=>null,getSheets:()=>[narrow]})}});vm.runInContext(backend,server);
 const result=vm.runInContext("readRecentRecords_('Gölcük Şubesi','2026-10')",server);
 assert.equal(result.error,undefined);assert.equal(result.records.length,1);assert.equal(width,14);
 assert.equal(result.records[0].name,'123');assert.equal(result.records[0].product,'456');assert.equal(result.records[0].revenue,'');
 console.log('PASS: numeric/checkbox Sheets values display through real metrics, follow-up checks, WhatsApp links and table rendering without retry.');
})().catch(error=>{console.error(error);process.exitCode=1;});
