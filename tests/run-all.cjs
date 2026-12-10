// Tüm testleri proje kökünden sırayla çalıştırır.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.cjs')).sort();
let failed = 0;
for (const file of files) {
  const res = spawnSync(process.execPath, [path.join('tests', file)], { cwd: root, encoding: 'utf8' });
  const ok = res.status === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${file}`);
  if (!ok) console.log((res.stdout + res.stderr).split('\n').slice(-25).join('\n'));
}
console.log(`\n${files.length - failed}/${files.length} test geçti.`);
process.exit(failed ? 1 : 0);
