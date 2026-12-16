// Testler gerçek şifreleri kullanmaz: sunucu koduna sahte (test) gizli ayarlar eklenir.
// Biçim gerçek şifrelerle aynıdır: şubeadı.6rakam*
const fs = require('node:fs');
const path = require('node:path');
const BRANCHES = ['İnegöl', 'Paşabahçe', 'Çekmeköy', 'İzmit', 'Gölcük', 'Körfez', 'Derince', 'Sultanbeyli', 'Yenidoğan', 'Kavacık', 'Çayırova', 'Gebze', 'Düzce', 'Hendek'];
const passwords = Object.fromEntries(BRANCHES.map((name, i) => [name + ' Şubesi', name.toLocaleLowerCase('tr-TR') + '.' + String((i * 76543) % 900000 + 100000) + '*']));
const sheetIds = Object.fromEntries(BRANCHES.map((name, i) => [name + ' Şubesi', 'test-sheet-' + String(i + 1).padStart(2, '0')]));
const secrets = { BRANCH_PASSWORDS: passwords, SHEET_IDS: sheetIds, SECRET_SALT: 'test-only-salt-not-used-in-production' };
module.exports = function backendSource() {
  const code = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'Code.js'), 'utf8');
  return `var LOCAL_SECRETS = ${JSON.stringify(secrets)};\nvar BRANCH_PASSWORDS = LOCAL_SECRETS.BRANCH_PASSWORDS;\n` + code;
};
module.exports.secrets = secrets;
