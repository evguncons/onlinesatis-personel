// --- KONFİGÜRASYON ---
// Şube adları koddadır; her şubenin Google Sheets kimliği ise gizli ayarlardan (SHEET_IDS) okunur.
// Böylece kaynak kod public bir GitHub reposunda bile tablo kimliklerini açığa çıkarmaz.
const BRANCH_NAMES = [
  'İnegöl Şubesi', 'Paşabahçe Şubesi', 'Çekmeköy Şubesi', 'İzmit Şubesi', 'Gölcük Şubesi',
  'Körfez Şubesi', 'Derince Şubesi', 'Sultanbeyli Şubesi', 'Yenidoğan Şubesi', 'Kavacık Şubesi',
  'Çayırova Şubesi', 'Gebze Şubesi', 'Düzce Şubesi', 'Hendek Şubesi'
];
const SHEET_CONFIGS = BRANCH_NAMES.map(displayName => ({
  displayName: displayName,
  get id() {
    const id = getSecrets_().sheetIds[displayName];
    if (!id) throw new Error('Sunucu ayarları eksik: ' + displayName + ' için SHEET_IDS tanımlı değil.');
    return id;
  }
}));

const TR_MONTHS = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
// Dağıtım betiği bu değeri sürüm kimliğiyle değiştirir (bkz. scripts/build.cjs).
const APP_VERSION = '__APP_VERSION__';

// --- GİZLİ AYARLAR ---
// Kaynak kodda (GitHub'da) tutulmaz. Apps Script > Proje Ayarları > Komut Dosyası Özellikleri:
//   BRANCH_PASSWORDS = {"İnegöl Şubesi":"...", ...}   (JSON)
//   SHEET_IDS        = {"İnegöl Şubesi":"<tablo kimliği>", ...}   (JSON)
//   SECRET_SALT      = rastgele uzun metin
// İlk kurulumda git'e eklenmeyen src/secrets.local.js dosyası (LOCAL_SECRETS) eksik olan
// değerleri bir kez Script Properties'e taşır; sonraki dağıtımlarda o dosya gerekmez.
// Yeni şube: adı BRANCH_NAMES'e, şifresi ve tablo kimliği secrets.local.js'e eklenip yerelden yayınlanır;
// kayıtlı şubelerin değerleri değişmez, yalnızca eksik şube eklenir.
const SECRET_KEYS_ = ['BRANCH_PASSWORDS', 'SHEET_IDS', 'SECRET_SALT'];
let secretsCache_ = null;
let secretsMigrationError_ = null;
let legacyMarkersRemoved_ = 0;
// Değer göstermeden kurulum durumunu özetler (dağıtım kontrolü için): hangi gizli anahtar kayıtlı,
// toplam kaç özellik var ve yaklaşık boyutu ne (Apps Script sınırı ~500 KB).
function secretsStatus_() {
  try { getSecrets_(); } catch (_) { /* durum aşağıda raporlanır */ }
  const status = { migrationError: secretsMigrationError_, legacyMarkersRemoved: legacyMarkersRemoved_ };
  try {
    const all = PropertiesService.getScriptProperties().getProperties();
    const keys = Object.keys(all);
    SECRET_KEYS_.forEach(key => { status[key] = Boolean(all[key]); });
    const saved = key => { try { return JSON.parse(all[key] || '{}') || {}; } catch (_) { return {}; } };
    const passwords = saved('BRANCH_PASSWORDS'), sheetIds = saved('SHEET_IDS');
    status.missingBranches = BRANCH_NAMES.filter(name => !passwords[name] || !sheetIds[name]);
    status.propertyCount = keys.length;
    status.approxBytes = keys.reduce((sum, key) => sum + key.length + String(all[key]).length, 0);
  } catch (error) { status.readError = String(error && error.message || error).slice(0, 300); }
  return status;
}
function getSecrets_() {
  if (secretsCache_) return secretsCache_;
  let props = null;
  try { props = PropertiesService.getScriptProperties(); } catch (_) { props = null; }
  const values = {};
  SECRET_KEYS_.forEach(key => { values[key] = props ? props.getProperty(key) : null; });
  const local = typeof LOCAL_SECRETS !== 'undefined' && LOCAL_SECRETS ? LOCAL_SECRETS : null;
  const update = {};
  SECRET_KEYS_.forEach(key => {
    if (!local || !local[key]) return;
    if (!values[key]) {
      update[key] = typeof local[key] === 'string' ? local[key] : JSON.stringify(local[key]);
    } else if (typeof local[key] === 'object') {
      // Kayıtlı değerlere dokunmadan yalnızca yeni açılan şubeleri ekle.
      let saved = null;
      try { saved = JSON.parse(values[key]); } catch (_) { saved = null; }
      if (!saved || typeof saved !== 'object') return;
      const added = BRANCH_NAMES.filter(name => !saved[name] && local[key][name]);
      if (!added.length) return;
      added.forEach(name => { saved[name] = local[key][name]; });
      update[key] = JSON.stringify(saved);
    }
  });
  if (Object.keys(update).length) {
    Object.assign(values, update);
    const save = () => { if (props) props.setProperties(update); };
    try { save(); }
    catch (error) {
      let finalError = error;
      // Alan doluysa önce eski tekrar-koruma kayıtlarını temizle, sonra bir kez daha dene.
      if (props && /kota|quota/i.test(String(error && error.message || error))) {
        try {
          legacyMarkersRemoved_ = cleanupLegacyWriteMarkers_(props);
          save(); finalError = null;
        } catch (retryError) { finalError = retryError; }
      }
      if (finalError) {
        secretsMigrationError_ = String(finalError && finalError.message || finalError).slice(0, 300);
        console.warn('Gizli ayarlar Script Properties içine yazılamadı: ' + secretsMigrationError_);
      }
    }
  }
  const parse = text => { try { return JSON.parse(text || '{}') || {}; } catch (_) { return {}; } };
  const passwords = parse(values.BRANCH_PASSWORDS);
  const sheetIds = parse(values.SHEET_IDS);
  const salt = values.SECRET_SALT;
  if (!salt || !Object.keys(passwords).length || !Object.keys(sheetIds).length) {
    throw new Error('Sunucu ayarları eksik: BRANCH_PASSWORDS / SHEET_IDS / SECRET_SALT Script Properties içinde tanımlı değil.');
  }
  secretsCache_ = { passwords: passwords, sheetIds: sheetIds, salt: salt };
  return secretsCache_;
}

function getBranchPassword_(branch) {
  const passwords = getSecrets_().passwords;
  return Object.prototype.hasOwnProperty.call(passwords, branch) ? String(passwords[branch]) : null;
}

function generateToken_(branch) {
  try {
    // Şifre değiştiğinde bu şubenin eski oturumları da geçersiz olur.
    const secrets = getSecrets_();
    const raw = JSON.stringify([branch, secrets.passwords[branch], secrets.salt]);
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw);
    return Utilities.base64EncodeWebSafe(bytes);
  } catch(e) { throw new Error("Oturum oluşturulamadı."); }
}

function verifyToken_(token, expectedBranch) {
  if (!token || !expectedBranch) return false;
  return token === generateToken_(expectedBranch);
}

function normalizeLoginPassword_(value) {
  return String(value == null ? '' : value).normalize('NFC').replace(/^[\s\u200B-\u200F\u2060\uFEFF]+|[\s\u200B-\u200F\u2060\uFEFF]+$/g,'');
}

function doPost(e) {
  let changedBranch = null;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Geçersiz istek.' })).setMimeType(ContentService.MimeType.JSON);
    }

    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;
    
    // 1. GİRİŞ
    if (action === 'login') {
      const { branch, password:rawPassword } = payload.data || {};
      const password = normalizeLoginPassword_(rawPassword);
      const expectedPassword = getBranchPassword_(branch);
      if (expectedPassword && expectedPassword === password) {
        const token = generateToken_(branch);
        const response = { status: 'success', token: token };
        if (payload.data.includeRecords === true) {
          try { response.initialData = getRecentRecords_(branch, payload.data.month); }
          catch (error) { response.initialData = { error: error.message }; }
          response.month = payload.data.month;
        }
        if (!payload.data.includeRecords && payload.data.month) {
          try {
            const cached = readRecordsCache_(recordsCacheContext_(branch,payload.data.month));
            if (cached) { response.initialData = cached; response.month = payload.data.month; }
          } catch (_) {}
        }
        return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Hatalı şifre.' })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    // Sürüm kontrolü: açık paneller yeni dağıtımı fark edip kullanıcıya bildirir.
    if (action === 'getAppVersion') {
      return ContentService.createTextOutput(JSON.stringify({ status: 'success', version: APP_VERSION, setup: payload.setup ? secretsStatus_() : undefined })).setMimeType(ContentService.MimeType.JSON);
    }

    // 2. LİDERLİK TABLOSU
    if (action === 'getLeaderboard') {
       return ContentService.createTextOutput(JSON.stringify(getLeaderboardData_())).setMimeType(ContentService.MimeType.JSON);
    }

    let expectedBranch;
    if (action === 'addCustomersBulk' && Array.isArray(payload.data) && payload.data.length > 0) {
       expectedBranch = payload.data[0].branch;
    } else if (payload.data) {
       expectedBranch = payload.data.branch;
    }

    if (!verifyToken_(payload.token, expectedBranch)) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Yetkisiz erişim.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'addCustomersBulk' && payload.data.some(item => !item || item.branch !== expectedBranch)) {
      throw new Error('Toplu kayıttaki şubeler oturumla eşleşmiyor.');
    }

    if (['updateCustomer','deleteCustomer','addCustomersBulk','addSale'].includes(action)) {
      changedBranch = expectedBranch;
      try { invalidateRecordsCache_(changedBranch); }
      catch (error) { console.warn('Önbellek yenilenemedi: ' + error.message); }
    }

    // 3. KAYITLARI GETİR
    if (action === 'getRecentRecords') {
      const result = getRecentRecords_(payload.data.branch, payload.data.month, payload.data.fresh === true);
      result.status = result.error ? 'error' : 'success';
      return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'addSale') {
      return ContentService.createTextOutput(JSON.stringify(addSale_(payload))).setMimeType(ContentService.MimeType.JSON);
    }

    // 4. MÜŞTERİ GÜNCELLEME (Doğrudan ilgili şubenin tablosuna anında yazar - Kilit beklemez)
    if (action === 'updateCustomer') {
      const result = updateCustomerOnce_(payload);
      return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
    }

    // 5. MÜŞTERİ SİLME
    if (action === 'deleteCustomer') {
      const result = deleteCustomer_(payload.data, payload.match);
      return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
    }

    // 6. TOPLU MÜŞTERİ EKLEME (Kısa kilit)
    if (action === 'addCustomersBulk') {
      const lock = LockService.getScriptLock();
      if (lock.tryLock(5000)) {
        try {
          const result = addCustomersBulk_(payload.data);
          return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
        } finally {
          lock.releaseLock();
        }
      } else {
        return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: "Sunucu meşgul, lütfen tekrar deneyiniz." })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: "Geçersiz işlem: " + action })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.toString() })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    if (changedBranch) {
      try { invalidateRecordsCache_(changedBranch); } catch (error) { console.warn('Önbellek yenilenemedi: ' + error.message); }
    }
  }
}
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Personel Yönlendirme Paneli')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Tek yetkili RPC giriş noktası; POST ile aynı kimlik/şube denetimleri.
function panelRequest(payload) {
  return JSON.parse(doPost({ postData: { contents: JSON.stringify(payload) } }).getContent());
}

// ----------------------------------------------------
// UTILS
// ----------------------------------------------------
function parseTrDate_(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr.includes('.')) {
    const parts = dateStr.split(' ');
    const dParts = parts[0].split('.');
    const time = parts[1] || '00:00';
    return new Date(`${dParts[2]}-${dParts[1]}-${dParts[0]}T${time}:00`);
  }
  const fallback = new Date(dateStr.replace(' ', 'T'));
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

function getFirstEmptyRow_(sheet) {
  const maxRows = sheet.getMaxRows();
  const values = sheet.getRange(1, 1, maxRows, 1).getValues();
  for (let i = 1; i < values.length; i++) { 
    if (values[i][0] === "" || String(values[i][0]).trim() === "") return i + 1; 
  }
  sheet.insertRowAfter(maxRows);
  return maxRows + 1;
}

function findSheetFuzzy_(ss, targetName) {
  const exact = ss.getSheetByName(targetName);
  if (exact) return exact;
  const sheets = ss.getSheets();
  const normalize = name => String(name).toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f.\s_-]/g, '');
  const normalizedTarget = normalize(targetName);
  for (let i = 0; i < sheets.length; i++) {
    let sheetName = sheets[i].getName();
    let normalizedSheet = normalize(sheetName);
    if (normalizedSheet === normalizedTarget || normalizedSheet.includes(normalizedTarget)) return sheets[i];
  }
  return null;
}

function getCompareNum_(str) {
  var s = String(str || '').replace(/\D/g, ''); 
  return s.length >= 10 ? s.slice(-10) : s;
}

function getCustomerKey_(contact, customerNo, name) {
  var compContact = getCompareNum_(contact);
  if (compContact && compContact.length >= 7) {
    return "tel:" + compContact;
  }
  var cNo = String(customerNo || "").trim();
  if (cNo !== "" && cNo !== "-" && cNo !== "0") {
    return "cno:" + cNo.toLowerCase();
  }
  var n = String(name || "").trim().toLowerCase().replace(/\s+/g, ' ');
  if (n !== "") {
    return "name:" + n;
  }
  return null;
}

function parseCiro_(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  // CRM ile aynı okuma: "5.000 + 3.000" toplanır; birden çok ayrı sayı içeren metinden tutar uydurulmaz, 0 döner ve satış "tutarı eksik" görünür.
  let total = 0;
  for (const part of String(val == null ? '' : val).trim().split('+')) {
    const numbers = part.replace(/(\d)\s+(?=\d{3}(?!\d))/g,'$1').match(/-?\s*\d[\d.,]*/g) || [];
    if (numbers.length > 1) return 0;
    if (!numbers.length) continue;
    let text = numbers[0].replace(/\s/g,'').replace(/[.,]+$/,'');
    const dot = text.lastIndexOf('.'), comma = text.lastIndexOf(',');
    if (dot >= 0 && comma >= 0) text = comma > dot ? text.replace(/\./g,'').replace(',','.') : text.replace(/,/g,'');
    else if (/^-?\d+(\.\d{3})+$/.test(text) || /^-?\d{1,3}(,\d{3})+$/.test(text)) text = text.replace(/[.,]/g,'');
    else if ((text.match(/[.,]/g) || []).length > 1) return 0;
    else text = text.replace(',','.');
    const amount = Number(text);
    if (!Number.isFinite(amount)) return 0;
    total += amount;
  }
  return total;
}

// Satırın satış olup olmadığına tek yerden karar verilir: liste, ciro, sıralama ve mükerrer denetimi aynı kuralı kullanır.
// index.html içindeki isSaleRecord ile aynı kalmalıdır.
function isSaleRow_(row) {
  const text = value => String(value == null ? '' : value).normalize('NFC').replace(/\s+/g,' ').trim().replace(/^'/,'').toLocaleLowerCase('tr-TR');
  return /^evet(?!\p{L})/u.test(text(row[12])) || /^(satışa döndü|satış yapıldı|olumlu satış)(?!\p{L})/u.test(text(row[9]));
}

function getSaleAmount_(row) {
  // N'deki gerçek sıfır, O'daki eski/formül tutarına dönüşmemeli.
  const value = row[13];
  return parseCiro_(value != null && String(value).trim() !== '' ? value : row[14]);
}

function getLastInputRow_(sheet, snapshot) {
  // O/P/Q'daki formül veya yardımcı değerler son müşteri satırı değildir.
  const last = snapshot ? snapshot.length+1 : sheet.getLastRow();
  if (last < 2) return 1;
  const rows = snapshot || sheet.getRange(2,1,last-1,14).getValues();
  for (let i=rows.length-1;i>=0;i--) {
    if (rows[i].slice(0,14).some(value=>value != null && String(value).trim() !== '')) return i+2;
  }
  return 1;
}

// ----------------------------------------------------
// CORE DB FUNCTIONS
// ----------------------------------------------------

function addCustomersBulk_(dataList) {
  let errors = [];
  let successCount = 0;
  let batchSeen = new Set();

  dataList.forEach(data => {
    const config = SHEET_CONFIGS.find(c => c.displayName === data.branch);
    if (config) {
      try {
        const ss = SpreadsheetApp.openById(config.id);
        let dateObj = parseTrDate_(data.date);
        const targetSheetName = `${TR_MONTHS[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
        let sheet = findSheetFuzzy_(ss, targetSheetName);
        
        let compContact = getCompareNum_(data.contact);
        let custKey = getCustomerKey_(data.contact, data.customerNo, data.name);
        
        if (custKey && batchSeen.has(custKey)) {
          errors.push(`UYARI: ${data.name} müşterisi listede mükerrer.`);
          return;
        }
        if (custKey) {
          batchSeen.add(custKey);
        }

        if (sheet && compContact.length >= 7) {
          let lastR = sheet.getLastRow();
          if (lastR > 1) {
            let contactVals = sheet.getRange(2, 5, lastR - 1, 1).getValues();
            let isDup = contactVals.some(r => getCompareNum_(r[0]) === compContact);
            if (isDup) {
              errors.push(`UYARI: ${data.name} müşterisi zaten kayıtlı.`);
              return; 
            }
          }
        }
        
        if (!sheet) {
          let templateSheet = ss.getSheets()[0];
          sheet = templateSheet.copyTo(ss);
          sheet.setName(targetSheetName);
          ss.setActiveSheet(sheet);
          ss.moveActiveSheet(1);
          let maxRows = sheet.getMaxRows();
          if (maxRows > 1) sheet.getRange(2, 1, maxRows - 1, sheet.getMaxColumns()).clearContent();
        }
        
        let targetRow = getFirstEmptyRow_(sheet);
        if (targetRow > 2) sheet.insertRowAfter(targetRow - 1);
        
        const branchVal = data.branch ? data.branch.replace(/ Şubesi/gi, "").trim() : "";
        const statusVal = data.status ? String(data.status).toLowerCase().trim() : "aranmadı";
        
        const rowData = [
          data.date || Utilities.formatDate(new Date(), "GMT+3", "dd.MM.yyyy HH:mm"), 
          branchVal, 
          statusVal, 
          data.name || "", 
          data.contact || "", 
          "", 
          data.media || "", 
          data.category || "", 
          data.product || "", 
          "", "", "", "Hayır", ""
        ];
        
        const targetRange = sheet.getRange(targetRow, 1, 1, 14);
        targetRange.setValues([rowData]);
        writeLastUpdatedAt_(sheet,targetRow,formatUpdatedAt_(new Date()));
        targetRange.setFontWeight("normal").setBackground(null);
        sheet.getRange(targetRow, 1).setNumberFormat("@"); 
        
        successCount++;
      } catch(e) {
        errors.push(`${data.name} eklenemedi: ` + e.message);
      }
    } else {
      errors.push(`Şube eşleşmedi: ${data.branch}`);
    }
  });
  
  if (successCount === 0 && errors.length > 0) return { status: 'error', message: errors.join('\n') };
  if (successCount > 0 && errors.length > 0) return { status: 'success', message: `${successCount} kayıt eklendi. Uyarılar:\n${errors.join('\n')}` };
  return { status: 'success', message: `${successCount} kayıt başarıyla eklendi.` };
}

// Aynı mantıksal isteğin yanıtı kaybolursa yeniden yazmadan sonucu döndür.
// Tekrar-koruma kayıtları geçici önbellekte tutulur (6 saat); Script Properties'i doldurmaz.
const WRITE_MARKER_TTL_ = 21600;
function updateCustomerOnce_(payload) {
  if (!payload.operationId) return updateCustomer_(payload.data, payload.duplicateConfirmation, payload.match);
  const data = payload.data;
  const markerKey = parts => 'writes:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, JSON.stringify(parts)));
  const rowParts = [data.branch, data.sheetName, String(data.rowIndex)];
  const key = markerKey(rowParts);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { status: 'error', message: 'Sunucu meşgul.', retryable: true };
  try {
    let cache = null;
    try { cache = CacheService.getScriptCache(); } catch (_) { cache = null; }
    const read = k => { try { return cache ? cache.get(k) : null; } catch (_) { return null; } };
    const write = (k, v) => { try { if (cache) cache.put(k, v, WRITE_MARKER_TTL_); } catch (_) {} };
    const hasSequence = typeof payload.clientId === 'string' && /^[a-z0-9-]{1,80}$/.test(payload.clientId)
      && Number.isSafeInteger(payload.sequence) && payload.sequence > 0;
    // Satırlar kaydığında aynı numaraya başka müşteri gelebilir; onun sırası bu müşterinin kaydını "eski" saydırmamalı.
    const origin = knownIdentities_(payload.match)[0];
    const sequenceKey = hasSequence ? (origin ? markerKey(rowParts.concat(origin)) : key) + ':client:' + payload.clientId : null;
    if (hasSequence && Number(read(sequenceKey) || 0) >= payload.sequence) {
      return { status: 'success', superseded: true, message: 'Güncel değişiklik zaten işlendi.' };
    }
    let completed = [];
    try { completed = JSON.parse(read(key) || '[]'); } catch (_) { completed = []; }
    if (!Array.isArray(completed)) completed = [];
    if (completed.includes(payload.operationId)) return { status: 'success', message: 'Kayıt Güncellendi' };
    const result = updateCustomer_(data, payload.duplicateConfirmation, payload.match);
    if (result.status !== 'success') return result;
    if (hasSequence) write(sequenceKey, String(payload.sequence));
    completed.push(payload.operationId);
    write(key, JSON.stringify(completed.slice(-20)));
    return result;
  } finally { lock.releaseLock(); }
}

// Eski sürümlerin Script Properties'e bıraktığı tekrar-koruma kayıtlarını ("writes:" ile başlayanlar) siler.
// Diğer tüm ayarlar (gizli anahtarlar, eski satış alındıları, kayıt sürümleri) aynen korunur.
function cleanupLegacyWriteMarkers_(props) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 0;
  try {
    const all = props.getProperties();
    const keep = {};
    let removed = 0;
    Object.keys(all).forEach(k => { if (k.indexOf('writes:') === 0) removed++; else keep[k] = all[k]; });
    if (removed) props.setProperties(keep, true);
    return removed;
  } finally { lock.releaseLock(); }
}

function applyContactRules_(rowData) {
  const note = String(rowData[10] || '').trim();
  if (String(rowData[2] || '').trim().toLocaleLowerCase('tr-TR') === 'arandı' && hasCallbackNote_(note) && !hasOtherBranchSaleNote_(note, rowData[1])) {
    rowData[9] = 'Tekrar Aranacak';
    rowData[12] = 'Hayır';
    rowData[13] = '';
  }
  const result = String(rowData[9] || '').trim().toLocaleLowerCase('tr-TR');
  if (result && !note) {
    throw new Error('Her görüşme sonucu için görüşme notu zorunludur.');
  }
  if (result === 'satışa döndü') {
    const amount = parseCiro_(rowData[13]);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Satış tutarı zorunludur ve sıfırdan büyük olmalıdır.');
    }
    if (!String(rowData[5] || '').trim()) {
      throw new Error('Satış yapıldığında müşteri no zorunludur.');
    }
    rowData[2] = 'arandı';
    rowData[9] = 'Satışa Döndü';
    rowData[12] = 'Evet';
    rowData[13] = amount;
  }
  rowData[10] = note;
  return rowData;
}

// ----------------------------------------------------
// SATIR KİMLİĞİ: panel açıkken CRM satır silerse numaralar kayar. İstemci, kaydın
// düzenlemeden önceki tarih/telefon/ad bilgisini payload.match ile gönderir.
// ----------------------------------------------------
function recordIdentity_(item) {
  const text = value => String(value == null ? '' : value).trim().replace(/^'/, '').replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
  const date = parseRecordDate_(item.date);
  // Sheets telefonun başındaki sıfırı düşürebilir; son 10 hane karşılaştırılır.
  const phone = getCompareNum_(item.contact).replace(/^0+/, '');
  return JSON.stringify([date ? formatRecordDate_(date) : text(item.date), phone || text(item.contact), text(item.name)]);
}

function knownIdentities_(match) {
  if (match == null) return [];
  return (Array.isArray(match) ? match : [match]).filter(item => item && typeof item === 'object').map(recordIdentity_);
}

// Yazılacak satırın numarasını döndürür; kayıt kesin olarak bulunamazsa null.
// written: isteğin yazacağı yeni kimlik. Telefonu/adı değiştiren bir istek yazılıp yanıtı kaybolduysa
// tekrar denemede satır artık bu kimliği taşır.
function resolveCustomerRow_(sheet, rowIndex, match, written) {
  const known = knownIdentities_(match);
  if (!known.length) return null;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const toIdentity = row => recordIdentity_({date: row[0], name: row[3], contact: row[4]});
  if (rowIndex >= 2 && rowIndex <= lastRow &&
    known.includes(toIdentity(sheet.getRange(rowIndex, 1, 1, 5).getValues()[0]))) return rowIndex;

  const identities = sheet.getRange(2, 1, lastRow - 1, 5).getValues().map(toIdentity);
  // Adı ve telefonu olmayan kayıt yalnızca kendi satırında doğrulanabilir, başka satırda aranmaz.
  const searchable = identity => { const parts = JSON.parse(identity); return !!(parts[1] || parts[2]); };
  const find = wanted => identities.reduce((rows, identity, i) => {
    if (searchable(identity) && wanted.includes(identity)) rows.push(i + 2);
    return rows;
  }, []);
  const original = find(known);
  if (original.length) return original.length === 1 ? original[0] : null;
  if (!written) return null;
  const saved = find([recordIdentity_(written)]);
  if (saved.includes(rowIndex)) return rowIndex;
  return saved.length === 1 ? saved[0] : null;
}

function rowChangedResult_() {
  return { status: 'error', code: 'ROW_CHANGED',
    message: 'Müşteri kaydı tabloda bulunamadı veya değişmiş; hiçbir şey yazılmadı. Listeyi yenileyin ve tekrar deneyin.' };
}

function updateCustomer_(data, duplicateConfirmation, match) {
  if (!data || !data.branch) throw new Error("Şube bilgisi eksik.");
  const config = SHEET_CONFIGS.find(c => c.displayName === data.branch);
  if (!config) throw new Error("Şube bulunamadı: " + data.branch);
  
  const ss = SpreadsheetApp.openById(config.id);
  let sheet = ss.getSheetByName(data.sheetName) || findSheetFuzzy_(ss, data.sheetName);
  if (!sheet) throw new Error("Sayfa bulunamadı: " + data.sheetName);

  let r = parseInt(data.rowIndex);
  // Kimlik göndermeyen eski istemciler önceki gibi yalnızca satır numarasıyla yazar.
  if (match != null) {
    r = resolveCustomerRow_(sheet, r, match, data);
    if (r === null) return rowChangedResult_();
  }
  if (isNaN(r) || r < 2 || r > sheet.getMaxRows()) throw new Error("Geçersiz satır numarası: " + data.rowIndex);

  let cleanBranchName = data.branch.replace(/ Şubesi/gi, "").trim();

  let rowRange = sheet.getRange(r, 1, 1, 15);
  let rowData = rowRange.getValues()[0];
  const originalSale = {
    sold: isSaleRow_(rowData),
    phone:getCompareNum_(rowData[4]),customerNo:String(rowData[5] || '').trim().toLocaleLowerCase('tr-TR'),
    cents:Math.round(getSaleAmount_(rowData) * 100)
  };

  rowData[0] = data.date || rowData[0] || Utilities.formatDate(new Date(), "GMT+3", "dd.MM.yyyy HH:mm");
  rowData[1] = cleanBranchName;
  rowData[2] = data.status !== undefined ? data.status : rowData[2];
  rowData[3] = data.name !== undefined ? data.name : rowData[3];
  rowData[4] = data.contact !== undefined ? data.contact : rowData[4];
  if (data.customerNo !== undefined) rowData[5] = data.customerNo;
  
  if (data.category !== undefined) rowData[7] = data.category;
  if (data.product !== undefined) rowData[8] = data.product;
  
  if (data.result !== undefined) rowData[9] = data.result;
  if (data.note !== undefined) rowData[10] = data.note;
  if (data.isOrder !== undefined) rowData[12] = data.isOrder;
  if (data.amount !== undefined) rowData[13] = data.amount;

  applyContactRules_(rowData);
  const unchangedSale = originalSale.sold && originalSale.cents === Math.round(parseCiro_(rowData[13])*100) &&
    originalSale.phone === getCompareNum_(rowData[4]) && originalSale.customerNo === String(rowData[5] || '').trim().toLocaleLowerCase('tr-TR');
  if (rowData[9] === 'Satışa Döndü' && !unchangedSale) {
    const duplicate = checkDuplicateSale_(sheet, rowData[4], rowData[5], rowData[13], r, duplicateConfirmation, null,
      parseRecordDate_(rowData[0]) || new Date());
    if (duplicate) return duplicate;
  }
  sheet.getRange(r,1,1,14).setValues([rowData.slice(0,14)]);
  const lastUpdatedAt = formatUpdatedAt_(new Date());
  writeLastUpdatedAt_(sheet,r,lastUpdatedAt);
  sheet.getRange(r, 1).setNumberFormat("@");
  SpreadsheetApp.flush();

  return { status: 'success', message: 'Kayıt Güncellendi',lastUpdatedAt };
}

function deleteCustomer_(data, match) {
  const config = SHEET_CONFIGS.find(c => c.displayName === data.branch);
  const ss = SpreadsheetApp.openById(config.id);
  const sheet = ss.getSheetByName(data.sheetName);
  let r = parseInt(data.rowIndex);
  if (match != null) {
    r = resolveCustomerRow_(sheet, r, match);
    if (r === null) return rowChangedResult_();
  }
  sheet.deleteRow(r);
  SpreadsheetApp.flush();
  return { status: 'success', message: 'Kayıt silindi.' };
}

// Tarihi daha yeni olan kayıt; tarihler aynıysa veya biri okunamıyorsa alttaki satır yenidir.
function isNewerRecord_(record, other) {
  const a = parseRecordDate_(record.date), b = parseRecordDate_(other.date);
  if (a && b && a.getTime() !== b.getTime()) return a.getTime() > b.getTime();
  return record.rowIndex >= other.rowIndex;
}

// Müşteriyi listede hangi satırın temsil edeceği: daha önce arandıysa son görüşmesi, hiç aranmadıysa son başvurusu.
// Böylece aranmış müşteri yeniden başvurunca "aranmadı" olarak geri düşmez, son sonucuyla (ör. olumsuz) kalır.
function representsCustomer_(record, other) {
  const called = item => !/^(aranmadı)?$/.test(String(item.status == null ? '' : item.status).trim().toLocaleLowerCase('tr-TR'));
  if (called(record) !== called(other)) return called(record);
  return isNewerRecord_(record, other);
}

function readRecentRecords_(branchName, monthStr) {
  if (monthStr && !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr)) throw new Error('Geçersiz ay.');
  let targetSheetName;
  if (monthStr) {
      const parts = monthStr.split('-');
      targetSheetName = `${TR_MONTHS[parseInt(parts[1]) - 1]} ${parseInt(parts[0])}`;
  } else {
      const now = new Date();
      targetSheetName = `${TR_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  }

  if (!branchName) return { records: [], totalRevenue: 0 };
  const config = SHEET_CONFIGS.find(c => c.displayName === branchName);
  if (!config) return { records: [], totalRevenue: 0 };

  try {
    const ss = SpreadsheetApp.openById(config.id);
    const sheet = findSheetFuzzy_(ss, targetSheetName);
    if (!sheet) return { records: [], totalRevenue: 0 };

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { records: [], totalRevenue: 0 };

    const columnCount = Math.min(17, sheet.getMaxColumns());
    if (columnCount < 6) throw new Error('Müşteri tablosunun temel sütunları eksik.');
    const data = sheet.getRange(2, 1, lastRow - 1, columnCount).getValues();
    const resolvedSheetName = sheet.getName();
    const recordsMap = new Map();
    const nonKeyedRecords = [];
    const customerSalesMap = {}; // custKey -> array of { rowIndex, amount, date, product }
    const customerHistoryMap = new Map();
    let totalRevenue = 0;

    for (let i = 0; i < data.length; i++) {
      try {
        const row = data[i];
        const rowIndex = i + 2;
        
        const nameVal = String(row[3] || "").trim();
        const contactVal = String(row[4] || "").trim();
        const customerNoVal = String(row[5] || "").trim();
        
        if (nameVal === "" && contactVal === "" && customerNoVal === "") continue;

        let amount = getSaleAmount_(row);
        const isSold = isSaleRow_(row);
        
        if (isSold && amount > 0) totalRevenue += Math.round(amount * 100);

        let rowDate = row[0];
        if (rowDate instanceof Date) {
            rowDate = formatRecordDate_(rowDate);
        } else {
            rowDate = String(rowDate || "");
        }

        const custKey = getCustomerKey_(contactVal, customerNoVal, nameVal);

        // Müşterinin o aydaki tüm satışlarını mükerrer kontrolü için topla
        if (custKey && isSold && amount > 0) {
          if (!customerSalesMap[custKey]) customerSalesMap[custKey] = [];
          customerSalesMap[custKey].push({
            rowIndex: rowIndex,
            sheetName: resolvedSheetName,
            amount: amount,
            date: rowDate,
            lastUpdatedAt: row[16] instanceof Date ? formatUpdatedAt_(row[16]) : String(row[16] || ''),
            product: String(row[8] || "")
          });
        }

        const currentRec = {
            rowIndex: rowIndex, sheetName: resolvedSheetName, branch: config.displayName,
            date: rowDate,
            lastUpdatedAt: row[16] instanceof Date ? formatUpdatedAt_(row[16]) : String(row[16] || ''),
            name: String(row[3] == null ? '' : row[3]), status: String(row[2] == null ? '' : row[2]),
            contact: String(row[4] == null ? '' : row[4]), customerNo: String(row[5] == null ? '' : row[5]),
            media: String(row[6] == null ? '' : row[6]), category: String(row[7] == null ? '' : row[7]),
            product: String(row[8] == null ? '' : row[8]), result: String(row[9] == null ? '' : row[9]), note: String(row[10] == null ? '' : row[10]),
            isOrder: String(row[12] == null ? '' : row[12]), amount: row[13] == null ? '' : row[13], revenue: row[14] == null ? '' : row[14]
        };

        // Aktif yönlendirme seçilirken eski görüşmeler/satışlar kaybolmamalı.
        // Kopya, daha sonra eklenecek geçmiş dizisinin kendisini içermemesi için
        // kaydın seçilmesinden önce oluşturulur.
        const historyEntry = { ...currentRec, amount: amount };
        if (custKey) {
          if (!customerHistoryMap.has(custKey)) customerHistoryMap.set(custKey, []);
          customerHistoryMap.get(custKey).push(historyEntry);
        } else {
          currentRec.referralHistory = [historyEntry];
          currentRec.referralCount = 1;
        }

        if (!custKey) {
          nonKeyedRecords.push(currentRec);
          continue;
        }

        if (!recordsMap.has(custKey)) {
          recordsMap.set(custKey, currentRec);
        } else {
          if (representsCustomer_(currentRec, recordsMap.get(custKey))) recordsMap.set(custKey, currentRec);
        }
      } catch (rowErr) { throw new Error("Satır " + (i + 2) + " okunamadı: " + rowErr.message); }
    }

    // Her kayda müşterinin o aydaki satış geçmişini ekle (Mükerrer satış uyarısı için)
    recordsMap.forEach((rec, key) => {
      rec.existingSales = customerSalesMap[key] || [];
      rec.referralHistory = customerHistoryMap.get(key).sort((a, b) => b.rowIndex - a.rowIndex);
      rec.referralCount = rec.referralHistory.length;
    });
    nonKeyedRecords.forEach(rec => {
      rec.existingSales = [];
    });

    const records = Array.from(recordsMap.values()).concat(nonKeyedRecords);
    records.sort((a, b) => b.rowIndex - a.rowIndex);

    return { records: records, totalRevenue: totalRevenue / 100, customerSales: customerSalesMap };
  } catch (e) {
    return { records: [], totalRevenue: 0, error: e.toString() };
  }
}

function getLeaderboardData_() {
  let cache;
  const key = 'leaderboard-v3-all-sales-' + Utilities.formatDate(new Date(), 'GMT+3', 'yyyy-MM');
  try { cache = CacheService.getScriptCache(); const cached = cache.get(key); if (cached) return JSON.parse(cached); } catch (_) {}
  const result = buildLeaderboardData_();
  if (!result.leaderboard.some(item => item.error)) {
    try { cache.put(key, JSON.stringify(result), 120); } catch (_) {}
  }
  return result;
}

function buildLeaderboardData_() {
  const leaderboard = [];
  const now = new Date();
  const localNow = new Date(now.getTime()+3*3600000);
  const currentSheetName = `${TR_MONTHS[localNow.getUTCMonth()]} ${localNow.getUTCFullYear()}`;

  SHEET_CONFIGS.forEach(config => {
    try {
      const ss = SpreadsheetApp.openById(config.id);
      const sheet = findSheetFuzzy_(ss, currentSheetName);
      let totalRevenue = 0;

      if (sheet && sheet.getLastRow() > 1) {
        const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
        for (let i = data.length - 1; i >= 0; i--) {
          let nameVal = String(data[i][3] || "").trim();
          let contactVal = String(data[i][4] || "").trim();
          let customerNoVal = String(data[i][5] || "").trim();
          if (nameVal === "" && contactVal === "" && customerNoVal === "") continue;

          let isSold = isSaleRow_(data[i]);
          let amount = getSaleAmount_(data[i]);
          
          if (isSold && amount > 0) {
            totalRevenue += Math.round(amount * 100);
          }
        }
      }
      leaderboard.push({ branch: config.displayName, revenue: totalRevenue / 100 });
    } catch (e) {
      leaderboard.push({ branch: config.displayName, revenue: 0, error: e.toString() });
    }
  });

  leaderboard.sort((a, b) => b.revenue - a.revenue);
  return { leaderboard: leaderboard };
}

// Satış işlem kaydı Script Properties içinde tutulur; müşteri sütunlarına yazılmaz.
function getCurrentSalePeriod_(at) {
  const local = new Date((at == null ? Date.now() : at) + 3*3600000);
  const year = local.getUTCFullYear(), month = local.getUTCMonth();
  return {month:year+'-'+String(month+1).padStart(2,'0'),sheetName:TR_MONTHS[month]+' '+year};
}

function validateSale_(data) {
  if (!data) throw new Error('Satış bilgileri eksik.');
  const sale = {};
  ['branch','date','name','contact','category','product','media','note'].forEach(key => {
    sale[key] = String(data[key] || '').trim();
    if (!sale[key]) throw new Error('Tüm satış bilgileri zorunludur: ' + key);
  });
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(sale.date)) throw new Error('Geçersiz tarih.');
  const date = new Date(sale.date + ':00+03:00');
  if (isNaN(date.getTime()) || Utilities.formatDate(date, 'GMT+3', "yyyy-MM-dd'T'HH:mm") !== sale.date) throw new Error('Geçersiz tarih.');
  if (!/^\+?[\d\s()-]{10,20}$/.test(sale.contact) || sale.contact.replace(/\D/g,'').length < 10) throw new Error('Geçerli telefon girin.');
  sale.customerNo = String(data.customerNo ?? '').trim();
  const amount = String(data.amount ?? '').trim();
  sale.amount = amount ? parseCiro_(amount) : '';
  if (amount && (!Number.isFinite(sale.amount) || sale.amount <= 0)) throw new Error('Satış tutarı sıfırdan büyük olmalıdır.');
  if (hasCallbackNote_(sale.note)) throw new Error('Ulaşılamama notuyla satış eklenemez. Gerçek satış görüşme notunu girin.');
  // Hedef ay, doğrulanmış satış tarihinden belirlenir.
  const period = getCurrentSalePeriod_(date.getTime());
  sale.month = period.month;
  sale.sheetName = period.sheetName;
  sale.displayDate = Utilities.formatDate(date,'GMT+3','dd.MM.yyyy HH:mm');
  return sale;
}

const DUPLICATE_SALE_WINDOW_MS_ = 30 * 24 * 3600000;

// "dd.MM.yyyy HH:mm" metnini veya tarih hücresini Türkiye saatine göre okur.
function parseRecordDate_(value) {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const m = String(value || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const date = new Date(Date.UTC(+m[3], +m[2]-1, +m[1], +(m[4] || 0) - 3, +(m[5] || 0)));
  return isNaN(date.getTime()) ? null : date;
}

// "KASIM 2026" sayfası için aynı tablodaki "EKİM 2026" sayfasını bulur.
function findPreviousMonthSheet_(sheet) {
  if (!sheet || typeof sheet.getParent !== 'function') return null;
  const normalize = name => String(name).toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const name = normalize(sheet.getName());
  const year = (name.match(/(\d{4})/) || [])[1];
  const month = TR_MONTHS.findIndex(m => name.includes(normalize(m)));
  if (!year || month < 0) return null;
  const prevName = month === 0 ? `${TR_MONTHS[11]} ${Number(year)-1}` : `${TR_MONTHS[month-1]} ${year}`;
  try {
    const prev = findSheetFuzzy_(sheet.getParent(), prevName);
    return prev && prev.getName() !== sheet.getName() ? prev : null;
  } catch (_) { return null; }
}

// Aynı şubede aynı müşteriye (telefon veya müşteri no) son 30 gün içinde girilen satışları denetler.
// Aynı tutar: kesin engel (onayla geçilemez). Farklı tutar: personel onayıyla devam edilebilir uyarı.
function checkDuplicateSale_(sheet, contact, customerNo, amount, excludeRow, confirmation, snapshot, referenceDate) {
  const phone = getCompareNum_(contact);
  const number = String(customerNo || '').trim().toLocaleLowerCase('tr-TR').replace(/^'/, '');
  if (phone.length < 7 && !number) return null;
  const cents = Math.round(parseCiro_(amount) * 100);
  const reference = referenceDate instanceof Date && !isNaN(referenceDate.getTime()) ? referenceDate : new Date();
  const readRows = target => {
    const last = target.getLastRow();
    if (last < 2) return [];
    return target.getRange(2,1,last-1,Math.min(15, target.getMaxColumns())).getValues();
  };
  const matches = [];
  const scan = (target, rows, sameSheet) => rows.forEach((row,index) => {
    const rowIndex = index + 2;
    if (sameSheet && rowIndex === Number(excludeRow)) return;
    const samePhone = phone.length >= 7 && getCompareNum_(row[4]) === phone;
    const sameNumber = number && String(row[5] || '').trim().toLocaleLowerCase('tr-TR').replace(/^'/, '') === number;
    if (!samePhone && !sameNumber) return;
    if (!isSaleRow_(row)) return;
    if (!sameSheet) {
      // Önceki ayın sayfasında yalnızca son 30 gün içindeki satışlar sayılır.
      const rowDate = parseRecordDate_(row[0]);
      if (!rowDate || Math.abs(reference.getTime() - rowDate.getTime()) > DUPLICATE_SALE_WINDOW_MS_) return;
    }
    const value = getSaleAmount_(row);
    matches.push({rowIndex,sheetName:target.getName(),sameSheet,amount:value,
      sameAmount: cents > 0 && Math.round(value * 100) === cents,
      date:row[0] instanceof Date ? formatRecordDate_(row[0]) : String(row[0] || ''),product:String(row[8] || '')});
  });
  const previous = findPreviousMonthSheet_(sheet);
  if (previous) scan(previous, readRows(previous), false);
  scan(sheet, snapshot || readRows(sheet), true);
  if (!matches.length) return null;
  const publicSale = sale => ({rowIndex:sale.rowIndex,sheetName:sale.sheetName,amount:sale.amount,date:sale.date,product:sale.product});
  const sameAmount = matches.filter(sale => sale.sameAmount);
  if (sameAmount.length) {
    return {status:'duplicate_blocked',duplicateSale:publicSale(sameAmount[sameAmount.length-1]),
      message:'Bu müşteriye aynı tutarda satış zaten girilmiş. Mükerrer satış kaydedilemez.'};
  }
  // Onay, hedef müşteri/tutar ve bulunan satış satırlarına bağlıdır.
  const duplicateKey = JSON.stringify([sheet.getName(),phone,number,cents,
    matches.map(sale => sale.sameSheet ? sale.rowIndex : sale.sheetName + '!' + sale.rowIndex)]);
  if (confirmation === duplicateKey) return null;
  return {status:'duplicate',message:'Bu müşterinin son 30 günde farklı tutarda satışı var.',
    duplicateSale:publicSale(matches[matches.length-1]),duplicateKey};
}

function addSale_(payload) {
  const sale = validateSale_(payload.data);
  if (!/^[a-zA-Z0-9-]{10,100}$/.test(payload.operationId || '')) throw new Error('Geçersiz işlem kimliği.');
  const config = SHEET_CONFIGS.find(c => c.displayName === sale.branch);
  if (!config) throw new Error('Şube bulunamadı.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {status:'error',retryable:true,message:'Sunucu meşgul.'};
  let operationPending = false;
  let stage = 'operation';
  try {
    // Yeni kayıtlar Script Properties'e yazmaz. İstek alındısı satır metadata'sıdır.
    const ss = SpreadsheetApp.openById(config.id);
    const markerKey = 'panel_sale_' + payload.operationId;
    let marker = ss.createDeveloperMetadataFinder().withKey(markerKey).find()[0] || null;
    let saved = null;
    // Önceki sürümde başlamış isteklerin yalnızca eski alındısını oku; yeni alındı yazma.
    if (!marker && !payload.operationId.startsWith('sale2-')) {
      try {
        saved = JSON.parse(PropertiesService.getScriptProperties().getProperty('sale:'+config.id+':'+payload.operationId) || 'null');
      } catch (error) {
        return {status:'error',code:'SALE_LEGACY_RECEIPT_UNAVAILABLE',retryable:true,
          message:'Önceki işlemin sonucu kontrol ediliyor.'};
      }
    }
    let state = marker ? JSON.parse(marker.getValue()) : null;
    const markerRow = marker && marker.getLocation().getRow();
    if (marker && !markerRow) throw new Error('Kayıt alındısının satırı bulunamadı.');
    if (state) { sale.month=state.month; }
    if (saved) { sale.month=saved.result.month; sale.sheetName=saved.result.sheetName; }
    stage = 'openSheet';
    let sheet = markerRow ? markerRow.getSheet() : findSheetFuzzy_(ss,sale.sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sale.sheetName);
      sheet.getRange(1,1,1,15).setValues([['Tarih','Şube','Durum','Ad Soyad','Telefon','Müşteri No','Kaynak','Kategori','Ürün','Görüşme Sonucu','Personel Notu','','Satış Onayı','Tutar','Ciro']]);
    }
    let row = markerRow ? markerRow.getRow() : saved ? saved.result.rowIndex : null;
    operationPending = !!(marker || saved);
    ensureTrackingColumn_(sheet);
    const last = sheet.getLastRow();
    const snapshot = last>1 ? sheet.getRange(2,1,last-1,17).getValues() : [];
    // Alındıdaki "completed" tek başına başarı değildir. Satır silinmiş/boşalmış olabilir.
    if ((state && state.completed) || (saved && saved.completed)) {
      const existing = snapshot[row-2] || [];
      const hasCustomer = [existing[3],existing[4],existing[5]].some(value=>String(value==null?'':value).trim());
      if (!hasCustomer) return {status:'error',code:'SALE_RECEIPT_ROW_MISSING',stage:'verifyReceipt',operationPending:false,
        message:'Önceki işlemin satırı boş. Bilgileriniz formda korundu; Kaydet ile yeni satış satırı oluşturabilirsiniz.'};
      const samePhone = getCompareNum_(existing[4])===getCompareNum_(sale.contact);
      const sameNumber = String(existing[5] || '').replace(/^'/,'').trim()===sale.customerNo;
      if (!samePhone || !sameNumber) return {status:'error',code:'SALE_ROW_CONFLICT',stage:'verifyReceipt',operationPending:true,
        message:'Önceki işlemin satır bilgileri değişmiş. Başka müşterinin satırı değiştirilmedi.'};
      return {status:'success',verified:true,rowIndex:row,sheetName:sheet.getName(),month:sale.month};
    }
    if (!marker && !saved) {
      // Yeni satış: aynı müşteriye son 30 günde aynı tutarda satış varsa kaydedilmez,
      // farklı tutarda satış varsa personelin onayı istenir.
      stage = 'duplicateCheck';
      const duplicate = checkDuplicateSale_(sheet, sale.contact, sale.customerNo, sale.amount, null,
        payload.duplicateConfirmation, snapshot, new Date(sale.date + ':00+03:00'));
      if (duplicate) return duplicate;
    }
    stage = 'prepareRow';
    if (!row) {
      row = Math.max(2,getLastInputRow_(sheet,snapshot)+1);
      // Başka bir isteğin boş fakat ayrılmış satırına yazma.
      while (row<=sheet.getMaxRows() && sheet.getRange(row+':'+row).getDeveloperMetadata().some(item=>item.getKey().startsWith('panel_sale_'))) row++;
    }
    if (row>sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),row-sheet.getMaxRows());
    const literal = value => /^[=+@-]/.test(String(value)) ? "'"+value : value;
    const values = [sale.displayDate,sale.branch.replace(/ Şubesi/gi,''),'arandı',sale.name,sale.contact,sale.customerNo,sale.media,sale.category,sale.product,'Satışa Döndü',sale.note,'','Evet',sale.amount];
    const result = {status:'success',rowIndex:row,sheetName:sheet.getName(),month:sale.month};
    const lastUpdatedAt = state && state.lastUpdatedAt || saved && saved.lastUpdatedAt || formatUpdatedAt_(new Date());
    state = {month:sale.month,lastUpdatedAt,completed:false};
    if (!marker) {
      stage = 'reserve';
      operationPending = true;
      // Metadata bir hücre aralığına değil, gerçek satır boyutuna bağlanır.
      const range = sheet.getRange(row+':'+row);
      range.addDeveloperMetadata(markerKey,JSON.stringify(state),SpreadsheetApp.DeveloperMetadataVisibility.PROJECT);
      marker = range.getDeveloperMetadata().find(item=>item.getKey()===markerKey);
      if (!marker) throw new Error('Kayıt alındısı doğrulanamadı.');
    }
    const current = (snapshot[row-2] || Array(17).fill('')).slice(0,14);
    const normalize = (value,index) => index===0 && value instanceof Date ? formatRecordDate_(value) : String(value==null?'':value).replace(/^'/,'');
    if (current.some(value=>value!=='' && value!=null)) {
      stage = 'reconcile';
      if (!current.every((value,index)=>normalize(value,index)===normalize(values[index],index))) {
        return {status:'error',code:'SALE_ROW_CONFLICT',operationPending:true,
          message:'Bekleyen kayıt satırı değişmiş. Bilgileriniz korunuyor; mevcut satır kontrol edilmeli.'};
      }
      if (!(snapshot[row-2] || [])[16]) writeLastUpdatedAt_(sheet,row,lastUpdatedAt,false,true);
    } else {
      stage = 'writeRow';
      sheet.getRange(row,1,1,1).setNumberFormat('@');
      sheet.getRange(row,5,1,2).setNumberFormat('@');
      // Mükerrer kontrolünden geçen her yeni Kaydet yeni satış satırıdır.
      sheet.getRange(row,1,1,14).setValues([values.map(value=>typeof value==='string'?literal(value):value)]);
      stage = 'writeTimestamp';
      writeLastUpdatedAt_(sheet,row,lastUpdatedAt,false,true);
    }
    stage = 'flush';
    SpreadsheetApp.flush();
    stage = 'verifyWrite';
    const actual = sheet.getRange(row,1,1,17).getValues()[0];
    if (!values.every((value,index)=>normalize(actual[index],index)===normalize(value,index)) || !actual[16]) {
      return {status:'error',code:'SALE_VERIFY_PENDING',stage,retryable:true,operationPending:true,
        message:'Sheets kaydı doğrulanıyor; aynı satır arka planda kontrol edilecek.'};
    }
    stage = 'complete';
    // Müşteri satırı doğrulandıysa teknik alındı işaretinin hatası kaydı başarısız yapmaz.
    try { marker.setValue(JSON.stringify({...state,completed:true})); }
    catch (error) { console.warn('Satış satırı doğrulandı; alındı sonraki denemede tamamlanacak: '+error.message); }
    return {...result,verified:true};
  } catch (error) {
    // Gerçek neden Apps Script yürütme günlüğünde kalır; müşteri verisi loglanmaz.
    const detail = String(error && error.message || error);
    const diagnostic = {stage,message:detail.slice(0,1000)};
    console.warn('addSale [' + payload.operationId + '] ' + stage + ': ' + detail);
    if (/permission|access denied|not have access|not have permission|protected|izniniz|izin veril|yetkiniz|korunmuş|korumalı/i.test(detail)) {
      return {status:'error',code:'SALE_ACCESS_DENIED',stage,diagnostic,operationPending,
        message:'Şube tablosuna yazma izni yok veya hedef hücreler korumalı. Şube sorumlusunun tablo izinlerini kontrol etmesi gerekiyor.'};
    }
    if (/propert(?:y|ies).*(?:storage|quota)|(?:storage|quota).*propert(?:y|ies)|value.*too large/i.test(detail)) {
      return {status:'error',code:'SALE_STORAGE_LIMIT',stage,diagnostic,operationPending,
        message:'Sunucunun kayıt takip alanı dolu. Sistem sorumlusunun Apps Script depolamasını kontrol etmesi gerekiyor.'};
    }
    if (/part of an array|array result|data validation|violates|doğrulama|dizi.*değiştir|birleştirilmiş|merged cell/i.test(detail)) {
      return {status:'error',code:'SALE_SHEET_RULE',stage,diagnostic,operationPending,
        message:'Tablodaki hücre kuralı kaydı kabul etmiyor. Bilgileriniz korunuyor; şube sorumlusunun tablo kurallarını kontrol etmesi gerekiyor.'};
    }
    const retryable = /timeout|timed? out|temporar|try again|unavailable|internal error|too many.*(?:second|short)|acknowledg|zaman aşımı|geçici|tekrar deney/i.test(detail);
    // Yalnızca geçici hatalar tekrar edilir; kalıcı yazma hatasını sonsuza dek gizleme.
    return {status:'error',code:retryable?'SALE_RETRY':'SALE_WRITE_FAILED',stage,diagnostic,retryable,operationPending,
      message:retryable?'Kayıt arka planda kontrol ediliyor.':'Kayıt tamamlanamadı. Bilgileriniz korunuyor; sistem sorumlusuna bildirin.'};
  } finally { lock.releaseLock(); }
}

function formatRecordDate_(date) {
  // Türkiye'nin sabit UTC+3 saatinde, satır başına servis çağrısı olmadan biçimle.
  const local = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const pad = value => String(value).padStart(2,'0');
  return pad(local.getUTCDate())+'.'+pad(local.getUTCMonth()+1)+'.'+local.getUTCFullYear()+' '+pad(local.getUTCHours())+':'+pad(local.getUTCMinutes());
}

function hasCallbackNote_(note) {
  const normalized = String(note || '').toLocaleLowerCase('tr-TR').replace(/ı/g,'i').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
  return /(^|[^a-z])(acmiyor|acmiyo|acmadi|mesgule atti|mesgule atiyor|mesgul|cevap vermedi|cevap vermiyor|cevap vermiyo|yanit vermedi|yanit vermiyor|ulasilamadi)(?=$|[^a-z])/.test(normalized);
}

// Not, satışın başka bir şubede yapıldığını söylüyor mu? (ör. "Yenidoğan'dan satış yapılmış")
function hasOtherBranchSaleNote_(note, ownBranch) {
  const plain = value => String(value || '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const shortName = value => plain(value).replace(/ subesi$/, '');
  const others = BRANCH_NAMES.map(shortName).filter(branch => branch !== shortName(ownBranch));
  const text = plain(note);
  const place = new RegExp("(^|[^a-z])((baska|diger|farkli|oteki) (bir )?(sube|magaza)[a-z]*|(" + others.join('|') + ")['’]?(dan|den|tan|ten|da|de|ta|te|nin|nun)?)(?=$|[^a-z])");
  const bought = /(^|[^a-z])(satis (yapilmis|yapildi|yapmis|olmus|oldu|var)|satin (almis|aldi|alinmis)|almis|aldi|alinmis|alisveris (yapmis|yapti))(?! mi(?=$|[^a-z]))(?=$|[^a-z])/;
  return place.test(text) && bought.test(text);
}

function formatUpdatedAt_(date) {
  return formatRecordDate_(date) + ':' + String(date.getUTCSeconds()).padStart(2,'0');
}

function ensureTrackingColumn_(sheet) {
  const width = sheet.getMaxColumns();
  if (width < 17) sheet.insertColumnsAfter(width,17-width);
  const header = sheet.getRange(1,17,1,1);
  if (!String(header.getValues()[0][0] || '').trim()) header.setValues([['Son Güncelleme']]);
}

function writeLastUpdatedAt_(sheet,row,timestamp,onlyIfBlank,prepared) {
  if (!prepared) ensureTrackingColumn_(sheet);
  const cell = sheet.getRange(row,17,1,1);
  if (onlyIfBlank && String(cell.getValues()[0][0] || '').trim()) return;
  cell.setNumberFormat('@');
  cell.setValues([[timestamp]]);
}

// Eski kurulum adı uyumluluk için korunur; artık yalnızca tetikleyiciyi kaldırır.
// Anonim/şube kullanıcısı tetikleyici yönetemez.
function setupCallbackFollowUp() {
  const active = Session.getActiveUser().getEmail();
  const effective = Session.getEffectiveUser().getEmail();
  if (!active || !effective || active.toLowerCase() !== effective.toLowerCase()) {
    throw new Error('Bu işlemi Apps Script düzenleyicisinden proje sahibi hesabıyla çalıştırın.');
  }
  const result = setupCallbackFollowUp_();
  console.log(result.message);
  return result;
}

function setupCallbackFollowUp_() {
  let removed = 0;
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction() === 'runCallbackFollowUp_') {
      ScriptApp.deleteTrigger(trigger);
      removed++;
    }
  });
  return {status:'disabled',removed,message:'Otomatik Aranmadı dönüşü kapalı. Eski takip tetikleyicileri kaldırıldı.'};
}

// Eski tetikleyici hiçbir müşteriyi değiştirmez; yalnızca kendi tetikleyicisini temizler.
function runCallbackFollowUp_() {
  try { return setupCallbackFollowUp_(); }
  catch (error) {
    console.warn('Eski takip tetikleyicisi kaldırılamadı: ' + error.message);
    return {status:'disabled',removed:0};
  }
}
function recordsCacheContext_(branch, month) {
  const config = SHEET_CONFIGS.find(item => item.displayName === branch);
  if (!config) throw new Error('Şube bulunamadı.');
  month = month || Utilities.formatDate(new Date(),'GMT+3','yyyy-MM');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Geçersiz ay.');
  const versionKey = 'records-version:' + config.id;
  const version = PropertiesService.getScriptProperties().getProperty(versionKey) || 'initial';
  return {key:'records-v4-amounts:'+config.id+':'+month+':'+version,versionKey,version};
}
function invalidateRecordsCache_(branch) {
  const config = SHEET_CONFIGS.find(item => item.displayName === branch);
  if (config) PropertiesService.getScriptProperties().setProperty('records-version:'+config.id,Utilities.getUuid());
}
function readRecordsCache_(context) {
  const cache = CacheService.getScriptCache();
  const raw = cache.get(context.key);
  if (!raw) return null;
  const metadata = JSON.parse(raw);
  if (!Number.isInteger(metadata.count) || metadata.count<1 || metadata.count>100 || !metadata.snapshot) return null;
  const keys = Array.from({length:metadata.count},(_,i)=>context.key+':'+metadata.snapshot+':'+i);
  const parts = cache.getAll(keys);
  if (keys.some(key=>typeof parts[key] !== 'string')) return null;
  return JSON.parse(keys.map(key=>parts[key]).join(''));
}
function getRecentRecords_(branch, month, fresh) {
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Geçersiz ay.');
  let context;
  try {
    context = recordsCacheContext_(branch,month);
    if (!fresh) { const cached = readRecordsCache_(context); if (cached) return cached; }
  } catch (_) { /* Önbellek yoksa gerçek tablo okunur. */ }
  const result = readRecentRecords_(branch,month);
  if (context && !result.error) {
    try {
      const version = PropertiesService.getScriptProperties().getProperty(context.versionKey) || 'initial';
      if (version === context.version) {
        const serialized = JSON.stringify(result);
        const parts = {};let count=0;
        const snapshot = Utilities.getUuid();
        for (let offset=0;offset<serialized.length;) {
          let end = Math.min(offset+20000,serialized.length);
          const lastCode = serialized.charCodeAt(end-1);
          if (lastCode>=0xD800 && lastCode<=0xDBFF) end--;
          parts[context.key+':'+snapshot+':'+count++] = serialized.slice(offset,end);
          offset = end;
        }
        if (count<=100) {
          const cache = CacheService.getScriptCache();
          cache.putAll(parts,60);
          cache.put(context.key,JSON.stringify({count,snapshot}),60);
        }
      }
    } catch (_) { /* Başarılı okumayı önbellek hatası engellemez. */ }
  }
  return result;
}
