// Yerel önizleme sunucusu: src/index.html dosyasını örnek (sahte) verilerle açar.
// Gerçek Apps Script'e veya Sheets'e hiçbir istek gitmez.
// Kullanım: npm run preview  ->  http://127.0.0.1:18732/  (giriş ekranı: /?screen=login)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const PORT = Number(process.env.PORT || 18732);
const htmlPath = path.resolve(__dirname, '..', 'src', 'index.html');

const previewScript = String.raw`
<script>
(function(){
const now=new Date();
const month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
const pad=n=>String(n).padStart(2,'0');
const at=(days=0,h=14,m=25)=>{const d=new Date(now.getTime()-days*86400000);return pad(d.getDate())+'.'+pad(d.getMonth()+1)+'.'+d.getFullYear()+' '+pad(h)+':'+pad(m)+':00';};
const base={branch:'Çekmeköy Şubesi',sheetName:'ARALIK '+now.getFullYear(),media:'Instagram',category:'Mobilya',status:'aranmadı',result:'',note:'',isOrder:'Hayır',amount:'',date:at(0),lastUpdatedAt:''};
const names=['Deniz Yılmaz','Ece Demir','Mert Kaya','Selin Arslan','Can Öztürk','Aylin Şahin','Burak Çelik','Zeynep Aydın','Emre Koç','Elif Kurt','Oğuz Polat','Seda Güneş','Hakan Er','Gizem Tekin','Kerem Avcı','Nazlı Uçar','Tolga Sarı','İrem Kılıç','Umut Ateş','Derya Bulut','Barış Ekinci','Melis Duman','Serkan Yıldız','Ayşe Kara'];
const cats=['Mobilya','Beyaz Eşya','Baza+Yatak+Başlık','Elektronik','Halı','Bebek ve Çocuk','Tekstil'];
const prods=['Köşe koltuk takımı','Buzdolabı','Baza yatak seti','55" televizyon','Salon halısı','Çocuk odası','Nevresim takımı','Bulaşık makinesi'];
const plan=[
 ['arandı','Satışa Döndü','Takım satın alındı, teslimat cuma.','Evet',32990],
 ['arandı','Müşteri Mağazaya Gelecek','Hafta sonu mağazaya uğrayacak.'],
 ['arandı','Tekrar Aranacak','Akşam aranmak istedi.'],
 ['aranmadı'],
 ['arandı','Bilgi verildi, olumsuz','Fiyat Yüksek Buldu'],
 ['arandı','Satışa Döndü','Satış yapıldı.','Evet',''],
 ['aranmadı'],['arandı','Tekrar Aranacak','Maaş Günü Arayın'],['aranmadı'],
 ['arandı','Satışa Döndü','Kampanyalı ürün alındı.','Evet',18450.5]
];
let rows=names.map((name,i)=>{
 const p=plan[i%plan.length];
 return {...base,rowIndex:40-i,name,contact:'0555'+String(1000000+i*7919).slice(-7),customerNo:i%5===4?'':'M'+(10400+i),
  category:cats[i%cats.length],product:prods[i%prods.length],media:['Instagram','Whatsapp','Facebook','Web Sitesi Form'][i%4],
  status:p[0],result:p[1]||'',note:p[2]||'',isOrder:p[3]||'Hayır',amount:p[4]===undefined?'':p[4],
  date:at(Math.floor(i/3),9+(i%8),(i*7)%60),lastUpdatedAt:p[0]==='arandı'?at(i%3===0?0:1,10+(i%6),(i*11)%60):''};
});
rows[0].referralHistory=[{...base,rowIndex:8,name:rows[0].name,contact:rows[0].contact,customerNo:rows[0].customerNo,product:'Yemek odası takımı',status:'arandı',result:'Satışa Döndü',isOrder:'Evet',amount:73899,date:at(12),lastUpdatedAt:at(12),note:'Yemek odası takımı satın aldı.'}];
rows[0].referralCount=2;
// CRM'in elden taksit satırları: önceki kayıt aynı şubede, başka şubede ve eski usul (tek satır).
const day=n=>at(n).slice(0,10);
Object.assign(rows[3],{product:'TAKSİT BAŞVURUSU #355 ('+day(1)+'): TELEFON ; ÖNCEKİ KAYIT: '+day(5)+' LİMİT ÖĞREN (Bilgi verildi, olumsuz)',category:'Elektronik'});
rows[3].referralHistory=[{...base,rowIndex:7,name:rows[3].name,contact:rows[3].contact,category:'LİMİT ÖĞREN',product:'',status:'arandı',result:'Bilgi verildi, olumsuz',note:'Limit Yetersiz',date:at(5)}];
rows[3].referralCount=2;
Object.assign(rows[6],{product:'TAKSİT BAŞVURUSU #361 ('+day(2)+'): BUZDOLABI ; ÖNCEKİ KAYIT: '+day(9)+' LİMİT ÖĞREN (Tekrar Aranacak)',category:'Beyaz Eşya'});
Object.assign(rows[7],{status:'aranmadı',result:'',note:'',product:'KLİMA ; ÖNCEKİ KAYIT: '+day(6)+' LİMİT ÖĞREN (Bilgi verildi, olumsuz)',category:'Beyaz Eşya'});
// Üç kez başvurmuş, hiç aranmamış müşteri.
rows[10].status='aranmadı';rows[10].result='';rows[10].isOrder='Hayır';rows[10].amount='';rows[10].note='';
rows[10].referralHistory=[6,9].map((d,i)=>({...base,rowIndex:6-i,name:rows[10].name,contact:rows[10].contact,product:i?'Halı':'Baza yatak seti',date:at(d)}));rows[10].referralCount=3;
// Aranmış (olumsuz) müşteri yeniden başvurdu: listede son görüşmesiyle kalır, yeni başvurusu geçmişte görünür.
rows[4].referralHistory=[{...base,rowIndex:41,name:rows[4].name,contact:rows[4].contact,category:'Elektronik',product:'Telefon ; ÖNCEKİ KAYIT: '+day(1)+' Halı (Bilgi verildi, olumsuz)',date:at(0)}];rows[4].referralCount=2;
// Sunucu gibi: önceki görüşmesi olan taksit başvurusunu eski satırı temsil eder.
{const next={...rows[3],referralHistory:undefined},old=rows[3].referralHistory[0];rows[3]={...old,referralHistory:[next],referralCount:2};}
// Tutarı yazılı ama sonucu satış olmayan kayıtlar: biri listede görünen satır, biri daha yeni görüşmenin arkasında kalan satır.
Object.assign(rows[14],{isOrder:'Evet',amount:29889});
rows[11].referralHistory=[{...base,rowIndex:5,name:rows[11].name,contact:rows[11].contact,customerNo:rows[11].customerNo,product:'Çamaşır makinesi',status:'arandı',result:'Tekrar Aranacak',note:'Karar verecek.',isOrder:'Evet',amount:12500,date:at(10)}];rows[11].referralCount=2;
Object.assign(rows[8],{product:'Köşe koltuk takımı ; TAKSİT BAŞVURUSU #298: 55 inç televizyon',category:'Mobilya'});
const leaderboard=[{branch:'Çekmeköy Şubesi',revenue:2241285},{branch:'Gebze Şubesi',revenue:1984250},{branch:'Sultanbeyli Şubesi',revenue:1856320}];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
window.__previewFetch=async payload=>{
 await wait(250);
 if(payload.action==='getLeaderboard')return {status:'success',leaderboard};
 if(payload.action==='getAppVersion')return {status:'success',version:window.APP_VERSION||'dev'};
 if(payload.action==='login')return {status:'success',token:'local-preview-only'};
 if(payload.action==='getRecentRecords')return {status:'success',records:rows,customerSales:{}};
 if(payload.action==='updateCustomer'){rows=rows.map(r=>String(r.rowIndex)===String(payload.data.rowIndex)?{...r,...payload.data,lastUpdatedAt:at(0,now.getHours(),now.getMinutes())}:r);return {status:'success'};}
 if(payload.action==='addSale'){const r={...base,...payload.data,rowIndex:100+rows.length,status:'arandı',result:'Satışa Döndü',isOrder:'Evet',date:at(0)};rows.unshift(r);return {status:'success',month,rowIndex:r.rowIndex};}
 return {status:'success'};
};
safeFetch=window.__previewFetch;
document.addEventListener('DOMContentLoaded',()=>{
 const tag=document.createElement('div');
 tag.textContent='Önizleme · örnek veriler';
 tag.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:12px;white-space:nowrap;z-index:400;background:#1f2937;color:#fff;padding:6px 10px;border-radius:8px;font:12px system-ui;pointer-events:none;opacity:.85';
 document.body.appendChild(tag);
 if(!location.search.includes('screen=login'))setTimeout(()=>loginSuccess('Çekmeköy Şubesi',null,document.getElementById('monthFilter').value),50);
});
})();
</script>`;

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname !== '/' && url.pathname !== '/index.html') { res.writeHead(404); res.end(); return; }
  let html = fs.readFileSync(htmlPath, 'utf8');
  // Apps Script şablon etiketleri yerelde düz metin olarak kalır; önizleme için temizlenir.
  html = html.replace(/<\?!?=[\s\S]*?\?>/g, '');
  html = html.replace('</body>', previewScript + '</body>');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}).listen(PORT, '127.0.0.1', () => console.log(`Önizleme: http://127.0.0.1:${PORT}/  ·  Giriş ekranı: http://127.0.0.1:${PORT}/?screen=login`));
