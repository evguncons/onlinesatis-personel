// src/ klasörünü build/ klasörüne kopyalar ve __APP_VERSION__ yer tutucusunu sürüm kimliğiyle değiştirir.
// clasp, .clasp.json içindeki rootDir ayarıyla yalnızca build/ klasörünü Apps Script'e gönderir.
//   node scripts/build.cjs              -> yerel kurulum (src/secrets.local.js varsa dahil edilir)
//   node scripts/build.cjs --no-secrets -> CI (GitHub Actions); gizli dosya asla gönderilmez
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const out = path.join(root, 'build');
const includeSecrets = !process.argv.includes('--no-secrets');

function gitShortSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
  catch (_) { return 'local'; }
}

const now = new Date(Date.now() + 3 * 3600000); // Türkiye saati
const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2');
const version = process.env.APP_VERSION || `${stamp}-${gitShortSha()}`;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const name of fs.readdirSync(src)) {
  if (name === 'secrets.local.js' && !includeSecrets) continue;
  if (name.startsWith('.')) continue;
  const from = path.join(src, name);
  if (!fs.statSync(from).isFile()) continue;
  let content = fs.readFileSync(from, 'utf8');
  if (name.endsWith('.js') || name.endsWith('.html')) content = content.split('__APP_VERSION__').join(version);
  fs.writeFileSync(path.join(out, name), content);
}

fs.writeFileSync(path.join(root, '.build-version'), version + '\n');
console.log(`Build hazır: build/ · sürüm ${version}${includeSecrets && fs.existsSync(path.join(src, 'secrets.local.js')) ? ' · secrets.local.js dahil' : ''}`);
