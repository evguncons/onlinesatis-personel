// Müşteri başka şubeden aldıysa kayıt "Olumsuz" kalır, tutarı bu şubenin cirosuna yazılmaz.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const server=vm.createContext({console});vm.runInContext(require('./test-support/backend-source.cjs')(),server);
const uiSource=fs.readFileSync('tests/customer-history.test.cjs','utf8');
const prefix=uiSource.slice(0,uiSource.indexOf('(async () =>'));
eval(prefix+`(async()=>{
  const both=(note,branch)=>{
    ctx.n=server.n=note;ctx.b=server.b=branch;
    const ui=run('hasOtherBranchSaleNote(n,b)');
    assert.equal(vm.runInContext('hasOtherBranchSaleNote_(n,b)',server),ui,'Sunucu ve ekran aynı kararı vermeli: '+note);
    return ui;
  };
  assert.deepEqual(JSON.parse(run('JSON.stringify([...FALLBACK_BRANCHES].sort())')),JSON.parse(vm.runInContext('JSON.stringify([...BRANCH_NAMES].sort())',server)));
  for(const note of ['yenidogandan satış yapılmış','Yenidoğan’dan satış yapılmış',"YENİDOĞAN'DAN ALMIŞ",'Yenidoğan şubesinden satın aldı','Başka Şubeden Aldı','arandı cevap vermedi, yenidoğandan satış yapılmış','diğer mağazadan almış','İzmit şubesi satış yapmış','çayırovadan alışveriş yapmış'])
    assert.equal(both(note,'Kavacık Şubesi'),true,note);
  for(const note of ['','Fiyat yüksek buldu','Yenidoğan’dan almadı','yenidoğandan alacak','Yenidoğan’dan aldı mı sorulacak','kavacıktan aldı','Kavacık şubesinden satış yapıldı','satış yapıldı','başka şubeye yönlendirildi','cevap vermedi'])
    assert.equal(both(note,'Kavacık Şubesi'),false,note);
  assert.equal(both('yenidoğandan aldı','Yenidoğan'),false,'Şubenin kendi satışı');

  // Sunucu: seçilen "Olumsuz" artık "Tekrar Aranacak"a çevrilmez; sıradan ulaşılamama notunun kuralı aynıdır.
  const rules=note=>{server.n=note;return JSON.parse(vm.runInContext("JSON.stringify(applyContactRules_({1:'Kavacık',2:'arandı',9:'Bilgi verildi, olumsuz',10:n,12:'Hayır',13:''}))",server));};
  assert.equal(rules('cevap vermedi, yenidogandan satış yapılmış')[9],'Bilgi verildi, olumsuz');
  assert.equal(rules('cevap vermedi')[9],'Tekrar Aranacak');

  run("currentBranch='Kavacık Şubesi'");
  const writes=[],toasts=[];ctx.saveCustomerInBackground=data=>writes.push(data);ctx.showToast=message=>toasts.push(message);
  const submit=()=>get('editForm').listeners.submit({preventDefault(){}});
  // Tek dokunuş: olumsuz seçilir, not eklenir, tutar boş gider.
  run('openEditModal(0)');
  get('m_status').value='arandı';get('m_result').value='Tekrar Aranacak';get('m_note').value='cevap vermedi';get('m_amount').value='29626';
  run('markOtherBranchSale()');
  assert.equal(get('m_result').value,'Bilgi verildi, olumsuz');assert.equal(get('m_note').value,'cevap vermedi, Başka Şubeden Aldı');
  await submit();
  assert.equal(writes.length,1);assert.equal(writes[0].status,'arandı');assert.equal(writes[0].result,'Bilgi verildi, olumsuz');
  assert.equal(writes[0].isOrder,'Hayır');assert.equal(writes[0].amount,'');
  // Elle yazılan not da yeterlidir ve iki kez not eklenmez.
  run('openEditModal(0)');
  get('m_note').value='yenidogandan satış yapılmış';run('markOtherBranchSale()');
  assert.equal(get('m_note').value,'yenidogandan satış yapılmış');
  // Başka şubenin satışına tutar yazılırsa önce uyarılır; satış gerçekten bu şubeninse ikinci basış kaydeder.
  run('openEditModal(0)');writes.length=0;
  get('m_status').value='arandı';get('m_result').value='Satışa Döndü';get('m_note').value='yenidogandan satış yapılmış';get('m_amount').value='29626';get('m_customerNo').value='M1';
  await submit();assert.equal(writes.length,0);assert.match(toasts.at(-1),/başka şubede/);
  await submit();assert.equal(writes.length,1);assert.equal(writes[0].amount,29626);
  console.log('PASS: other-branch sales close as negative without revenue.');
})().catch(error=>{console.error(error);process.exitCode=1;})`);
