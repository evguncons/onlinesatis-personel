const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const backend = require('./test-support/backend-source.cjs')();
const html = fs.readFileSync('src/index.html', 'utf8');
const source = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(script => script.includes('const API_URL'));
const data = {branch:'Gebze Şubesi',date:'2026-11-02T12:00',name:'Test Müşteri',
    contact:'+90 (555) 123-45-67',customerNo:'00123',amount:'55990.50',
    category:'Mobilya',media:'Instagram',product:'Masa',note:'Satış tamamlandı'};

function serverFixture() {
    const rows = [Array(17).fill('')], properties = new Map(), warnings = [];
    let writes = 0, flushError = false, denied = false, protectedCell = false, quota = false, discardWrite = false;
    const sheet = {getName:()=>'KASIM 2026',getLastRow:()=>rows.length,
        getMaxColumns:()=>17,getMaxRows:()=>100,
        getRange(row,col,n=1,width=1) {return {
            getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:width},(_,j)=>rows[row-1+i]?.[col-1+j] ?? '')),
            setNumberFormat(){},
            setValues(values) {
                if (protectedCell && row > 1) throw Error('You are trying to edit a protected cell');
                if (col===1 && width===14) writes++;
                if (discardWrite && row>1 && col===1 && width===14) return;
                values.forEach((values,i)=>{rows[row-1+i] ||= Array(17).fill('');
                    values.forEach((value,j)=>rows[row-1+i][col-1+j]=value);});
            }
        };}};
    const ctx = vm.createContext({Date,console:{warn:message=>warnings.push(message)},
        PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties.get(key),setProperty(key,value){
            if (quota) throw Error('You have exceeded the property storage quota');
            properties.set(key,value);
        }})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
        SpreadsheetApp:{openById(){if(denied) throw Error('You do not have permission to access this document');
            return {getSheetByName:()=>sheet};},flush(){if(flushError) throw Error('Temporary service timeout');}},
        Utilities:{formatDate(date,zone,format){return format.includes("'T'") ? '2026-11-02T12:00' : '02.11.2026 12:00';}}
    });
    require('./test-support/sale-metadata.cjs')(ctx.SpreadsheetApp);
vm.runInContext(backend,ctx);
ctx.getCurrentSalePeriod_=()=>({"month":"2026-11","sheetName":"KASIM 2026"});
    ctx.payload = {operationId:'sale-response-lost-123',data:{...data}};
    return {rows,properties,warnings,ctx,run:()=>vm.runInContext('addSale_(payload)',ctx),writes:()=>writes,
        failFlush:value=>flushError=value,deny:value=>denied=value,protect:value=>protectedCell=value,setQuota:value=>quota=value,
        discard:value=>discardWrite=value};
}

// A saved date can be returned by Sheets as a Date object after a lost response.
const saved = serverFixture(); saved.failFlush(true);
assert.equal(saved.run().retryable,true); assert.equal(saved.writes(),1);
saved.rows[1][0] = new Date('2026-11-02T12:00:00+03:00');
saved.failFlush(false);
assert.equal(saved.run().status,'success','Date coercion must reconcile the already-written row');
assert.equal(saved.writes(),1); assert.equal(saved.rows[1][5],'00123');
assert.equal(saved.rows[1][15],'','P remains free of operation IDs');
const timestamp = saved.rows[1][16];
saved.run(); assert.equal(saved.writes(),1); assert.equal(saved.rows[1][16],timestamp);

const denied = serverFixture(); denied.deny(true);
assert.equal(denied.run().code,'SALE_ACCESS_DENIED'); assert.equal(denied.run().operationPending,false);
assert.equal(denied.writes(),0); assert.ok(denied.warnings.some(w => String(w).includes('permission')));
const protectedSale = serverFixture(); protectedSale.protect(true);
assert.equal(protectedSale.run().operationPending,true);
protectedSale.protect(false); assert.equal(protectedSale.run().status,'success');
assert.equal(protectedSale.writes(),1,'Removing protection retries the original reservation');
const quota = serverFixture(); quota.setQuota(true);
assert.equal(quota.run().status,'success'); assert.equal(quota.writes(),1,'Properties write quota must no longer block customer insertion');
const outage = serverFixture();
outage.ctx.PropertiesService={getScriptProperties(){throw Error('Service invoked too many times in a short time: properties.');}};
outage.ctx.generateToken_=()=> 'valid-token';
outage.ctx.ContentService={MimeType:{JSON:'json'},createTextOutput(text){return {getContent:()=>text,setMimeType(){return this;}};}};
outage.ctx.payload={...outage.ctx.payload,action:'addSale',token:'valid-token',operationId:'sale2-property-outage-123'};
assert.equal(vm.runInContext('panelRequest(payload).status',outage.ctx),'success','A complete Properties Service outage must not block the authenticated add endpoint');
assert.equal(outage.writes(),1);
assert.equal(outage.rows[1][13],55990.5);
assert.equal(vm.runInContext('panelRequest(payload).status',outage.ctx),'success');
assert.equal(outage.writes(),1,'The same HTTP operation is acknowledged without another row');
const conflict = serverFixture(); conflict.failFlush(true); conflict.run();
conflict.rows[1][10]='Not sonradan değiştirildi'; conflict.failFlush(false);
assert.equal(conflict.run().code,'SALE_ROW_CONFLICT'); assert.equal(conflict.writes(),1);
const missing = serverFixture();
assert.equal(missing.run().status,'success');
missing.rows[1].fill('');
assert.equal(missing.run().code,'SALE_RECEIPT_ROW_MISSING','A completed receipt with an empty customer row must never report success or resurrect deleted data');
assert.equal(missing.writes(),1);
const discarded = serverFixture();discarded.discard(true);
const unverified=discarded.run();
assert.equal(unverified.code,'SALE_VERIFY_PENDING','A setValues acknowledgment is not enough; read back the written row');
assert.equal(unverified.retryable,true);
discarded.discard(false);assert.equal(discarded.run().status,'success');
assert.equal(discarded.rows[1][13],55990.5,'Retry completes the original reserved row');

const elements = new Map(), timers = new Map(), events = new Map(); let timerId = 0;
function get(id) {
    if (!elements.has(id)) {
        const classes = new Set(['hidden']);
        elements.set(id,{value:'',textContent:'',innerHTML:'',disabled:false,listeners:{},
            addEventListener(name,fn){this.listeners[name]=fn;},focus(){this.focused=true;},
            requestSubmit(){this.submission=this.listeners.submit({preventDefault(){}});},
            classList:{add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n)}});
    }
    return elements.get(id);
}
const ctx = vm.createContext({console:{warn(){}},navigator:{onLine:true},AbortController,
    window:{addEventListener:(name,fn)=>events.set(name,fn)},document:{getElementById:get,addEventListener(){}},
    sessionStorage:{getItem:()=> 'token'},
    setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)});
vm.runInContext(source,ctx);
const run = code=>vm.runInContext(code,ctx);
const calls=[];
run("currentBranch='Gebze Şubesi';allRecords=[];showToast=()=>{};refreshData=()=>Promise.resolve();resumeCustomerSync=()=>{};");
function fill() {for (const [key,value] of Object.entries(data)) if(key!=='branch')get('sale_'+key).value=value;}
const submit = ()=>get('addSaleForm').listeners.submit({preventDefault(){}});
const retry = ()=>{const id=run('saleRetryTimer');const task=timers.get(id);assert.ok(task);timers.delete(id);return task.fn();};

(async()=>{
    fill();get('sale_customerNo').value='   ';get('sale_amount').value='';
    ctx.safeFetch=async payload=>{calls.push(structuredClone(payload));
        if(calls.length===1) throw Object.assign(Error('Lost response'),{retryable:true});
        return {status:'success',month:'2026-11'};};
    await submit();
    assert.equal(calls[0].data.customerNo,'');assert.equal(calls[0].data.amount,'');
    assert.ok(run('pendingSale')); assert.equal(get('saleFields').disabled,true);
    assert.match(get('saleMessage').textContent,/otomatik/);
    assert.ok(!get('saleMessage').textContent.includes('Yanıt doğrulanamadı'));
    run('closeAddSale()'); await retry();
    assert.equal(calls.length,2); assert.equal(calls[0].operationId,calls[1].operationId);
    assert.equal(run('pendingSale'),null); assert.equal(run('saleRetryTimer'),null);

    // Malformed responses are not mistaken for successful writes, nor discarded.
    fill();ctx.safeFetch=async()=>({});await submit();
    const operationId=run('pendingSale.operationId');assert.ok(run('saleRetryTimer'));
    let resolve;ctx.safeFetch=payload=>{assert.equal(payload.operationId,operationId);return new Promise(r=>resolve=r);};
    const resumed=retry();await Promise.resolve();
    assert.equal(run('saleSaving'),true);await run('sendPendingSale()');
    resolve({status:'success',month:'2026-11'});await resumed;

    // A structured retry response is also recovered without requiring a click.
    fill();ctx.safeFetch=async()=>({status:'error',retryable:true,message:'Busy'});await submit();
    assert.ok(run('saleRetryTimer'));ctx.safeFetch=async()=>({status:'success',month:'2026-11'});
    await retry();assert.equal(run('pendingSale'),null);

    // Permanent errors stop retries and preserve the operation if a write may have begun.
    fill();ctx.safeFetch=async()=>({status:'error',operationPending:true,message:'Tablo korumalı'});await submit();
    assert.equal(get('saleMessage').textContent,'Tablo korumalı');assert.equal(run('saleRetryTimer'),null);
    const blockedId=run('pendingSale.operationId');assert.equal(run('saleBlocked'),true);
    ctx.safeFetch=()=>{throw Error('Blocked operations must not auto-resume');};events.get('online')();
    ctx.safeFetch=async payload=>{assert.equal(payload.operationId,blockedId);return {status:'success',month:'2026-11'};};
    await submit();assert.equal(run('pendingSale'),null);
    fill();ctx.safeFetch=async()=>({status:'error',message:'Eksik bilgi'});await submit();
    assert.equal(run('pendingSale'),null);assert.equal(get('saleFields').disabled,false);
    console.log('PASS: Properties outage cannot block authenticated customer insertion; row metadata receipts prevent transport repeats; Date reconciliation; access/conflict errors; automatic retries after modal close; permanent failures stop.');
})().catch(error=>{console.error(error);process.exitCode=1;});
