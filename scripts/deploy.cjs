// Testleri çalıştırır, build/ hazırlar, Apps Script'e gönderir ve isteğe göre canlı dağıtımı günceller.
//
//   npm run push      -> test + build + clasp push (yalnızca HEAD/@dev; çalışanların kullandığı /exec DEĞİŞMEZ)
//   npm run deploy    -> test + build + clasp push + yeni sürüm + canlı /exec dağıtımını o sürüme taşır
//
// Seçenekler: --no-secrets (CI), --skip-tests, --description "not"
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const valueOf = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const config = JSON.parse(fs.readFileSync(path.join(root, 'deploy.config.json'), 'utf8'));
const isWin = process.platform === 'win32';
// Windows'ta komutlar kabuk üzerinden çalışır; boşluklu argümanlar tırnaklanmalı.
const arg = value => isWin ? JSON.stringify(value) : value;
function lastCommitSubject() {
  const res = spawnSync('git', ['log', '-1', '--pretty=%s'], { cwd: root, encoding: 'utf8' });
  return res.status === 0 ? res.stdout.trim().slice(0, 80) : '';
}

// Hata mesajı GitHub Actions'ta ::error:: olarak da yazılır; böylece repo sayfasındaki uyarılarda görünür.
function fail(message, code = 1) {
  console.error('\nHATA: ' + message);
  if (process.env.GITHUB_ACTIONS) console.log('::error::' + message.replace(/\r?\n/g, ' ').slice(0, 900));
  process.exit(code);
}

function run(cmd, cmdArgs, options = {}) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}`);
  const capture = options.capture || cmd === 'clasp';
  const res = spawnSync(cmd, cmdArgs, { cwd: root, encoding: 'utf8', shell: isWin && cmd === 'clasp', stdio: capture ? 'pipe' : 'inherit' });
  const output = (res.stdout || '') + (res.stderr || '') + (res.error ? String(res.error) : '');
  if (capture) process.stdout.write(output);
  if (res.status !== 0) {
    fail(`"${cmd} ${cmdArgs[0] || ''}" başarısız oldu (çıkış kodu ${res.status}). ${output.trim().split('\n').slice(-6).join(' | ')}`, res.status || 1);
  }
  return (res.stdout || '') + (res.stderr || '');
}

const mode = has('--live') ? 'live' : 'push';
const execUrl = `https://script.google.com/macros/s/${config.deploymentId}/exec`;

async function postExec(body) {
  const res = await fetch(execUrl + '?_request=' + Date.now(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  const text = await res.text();
  try { return JSON.parse(text); } catch (_) { throw new Error(`Beklenmeyen yanıt (HTTP ${res.status}).`); }
}

(async () => {
// GÜVENLİK: CI (--no-secrets) gizli dosyayı göndermez. Canlıda henüz yeni sistem yoksa (şifreler, tablo
// kimlikleri Script Properties'e taşınmadıysa) canlıya çıkmak girişleri bozar; bu durumda yayın atlanır.
if (mode === 'live' && has('--no-secrets')) {
  run('clasp', ['list-deployments']); // CLASPRC_JSON geçerli mi?
  let live;
  try { live = await postExec({ action: 'getAppVersion', setup: true }); } catch (error) { live = { message: error.message }; }
  const setup = live && live.setup;
  const ready = setup && setup.BRANCH_PASSWORDS && setup.SHEET_IDS && setup.SECRET_SALT;
  if (!(live && typeof live.version === 'string' && !live.version.startsWith('__')) || !ready) {
    const detail = setup ? ` (Script Properties: ${JSON.stringify(setup)})` : '';
    const msg = 'Canlıda gizli ayarlar Script Properties içinde hazır değil; gizli dosya olmadan yayın girişleri bozar. '
      + 'Yerelden "npm run deploy" ile yayınlayın. Bu yayın atlandı.' + detail;
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : msg);
    process.exit(0);
  }
  console.log(`Canlı sürüm ${live.version}: yeni sistem çalışıyor, CI yayını güvenli.`);
}

if (!has('--skip-tests')) run(process.execPath, ['tests/run-all.cjs']);
run(process.execPath, ['scripts/build.cjs', ...(has('--no-secrets') ? ['--no-secrets'] : [])]);
const version = fs.readFileSync(path.join(root, '.build-version'), 'utf8').trim();

run('clasp', ['push', '--force']);
console.log(`\nKod Apps Script'e gönderildi (HEAD). Sürüm: ${version}`);

if (mode === 'live') {
  const subject = lastCommitSubject();
  const description = valueOf('--description') || `Panel ${version}${subject ? ' · ' + subject : ''}`;
  const out = run('clasp', ['create-version', arg(description)], { capture: true });
  const match = out.match(/version\s+(\d+)/i) || out.match(/(\d+)\s*$/m);
  if (!match) fail('Oluşturulan sürüm numarası okunamadı: ' + out.trim().slice(-200));
  const versionNumber = match[1];
  // Geri dönüş için canlı dağıtımın şu anki sürümü (ör. "@81") okunur.
  const listing = run('clasp', ['list-deployments'], { capture: true });
  const previousMatch = listing.match(new RegExp(config.deploymentId.replace(/[-]/g, '\\-') + '\\s+@(\\d+)'));
  const previousVersion = previousMatch ? previousMatch[1] : null;
  run('clasp', ['update-deployment', config.deploymentId, '-V', versionNumber, '-d', arg(description)]);
  console.log(`\nCanlı dağıtım güncellendi → Apps Script sürüm ${versionNumber} (${version}).`);
  console.log(`Panel adresi: https://script.google.com/macros/s/${config.deploymentId}/exec`);
  // Streamlit (GitHub kökündeki index.html) aynı sürümle güncellenir; sunucu ve arayüz birlikte yayına çıkar.
  fs.copyFileSync(path.join(root, 'build', 'index.html'), path.join(root, 'index.html'));
  console.log('Kökteki index.html (Streamlit) ' + version + ' sürümüyle güncellendi.');
  try { await smokeCheck(version); }
  catch (error) {
    console.error('\nCANLI KONTROL BAŞARISIZ: ' + error.message);
    if (process.env.GITHUB_ACTIONS) console.log('::error::Canlı kontrol başarısız: ' + error.message);
    if (previousVersion) {
      console.error(`Canlı dağıtım önceki sürüme (${previousVersion}) geri alınıyor...`);
      run('clasp', ['update-deployment', config.deploymentId, '-V', previousVersion, '-d', arg('Geri alındı: ' + description)]);
      fs.copyFileSync(path.join(root, 'index.html'), path.join(root, 'build', 'index.failed.html'));
      spawnSync('git', ['checkout', '--', 'index.html'], { cwd: root });
      console.error(`Geri alındı → sürüm ${previousVersion}. Kökteki index.html değiştirilmedi.`);
    }
    process.exit(1);
  }
}
})().catch(error => fail('Beklenmeyen hata: ' + (error && error.stack || error)));

// Canlı /exec adresine şifresiz, zararsız istekler: sürüm doğru mu, gizli ayarlar okunabiliyor mu?
async function smokeCheck(expectedVersion) {
  const post = postExec;
  let versionResult;
  for (let attempt = 0; attempt < 6; attempt++) {
    versionResult = await post({ action: 'getAppVersion' });
    if (versionResult.version === expectedVersion) break;
    await new Promise(r => setTimeout(r, 5000));
  }
  if (versionResult.version !== expectedVersion) throw new Error(`Canlı sürüm ${versionResult.version || '?'}; beklenen ${expectedVersion}.`);
  const login = await post({ action: 'login', data: { branch: 'Gebze Şubesi', password: '' } });
  if (/ayarları eksik/i.test(login.message || '')) throw new Error('Script Properties içinde BRANCH_PASSWORDS / SECRET_SALT yok. README > İlk kurulum adımına bakın.');
  if (login.message !== 'Hatalı şifre.') throw new Error('Giriş uç noktası beklenmeyen yanıt verdi: ' + (login.message || login.status));
  console.log(`Canlı kontrol tamam: sürüm ${versionResult.version}, giriş doğrulaması çalışıyor.`);
}
