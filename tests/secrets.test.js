/* Aucune clé privée dans les fichiers suivis par git. En cas d'échec, seul le nom du fichier est écrit, jamais la clé. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.join(__dirname, '..');
const SECRETS = [/["']?\bd\b["']?\s*:\s*["'][\w-]{42,44}["']/, /BEGIN [A-Z ]*PRIVATE KEY/, /VAPID_PRIV\w*\s*[:=]\s*["'][^"']{20,}/, /\bgh[pousr]_\w{30,}/, /\bgithub_pat_\w{30,}/, /\bsk-[\w-]{30,}/, /\bAKIA[0-9A-Z]{16}\b/, /["'][\w-]{43}["']/];
test('les règles reconnaissent une clé privée', () => { assert.ok(SECRETS[0].test('{"d":"' + 'a'.repeat(43) + '"}')); });
test('aucun secret dans les fichiers suivis', () => {
  const l = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: R }).toString().split('\0').filter((f) => /\.(m?js|json|html|css|md|txt|webmanifest|ya?ml|toml|env)$|^\.env/.test(f));
  const trouves = l.filter((f) => { const t = fs.readFileSync(path.join(R, f), 'utf8'); return SECRETS.some((x, i) => !(i === 7 && /^vendor\//.test(f)) && x.test(t)); });
  assert.ok(l.length > 20); assert.deepEqual(trouves, []);
});
