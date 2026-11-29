/**
 * i18n consistency check.
 *
 * Verifies that every statically used translation key exists in both English and Arabic,
 * treating plural families (`key_one`, `key_other`, `key_zero`, ...) as one key. Exits with
 * code 1 when a real key is missing or when the two locales drift apart.
 *
 * Usage: npm run check:i18n
 */
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const en = require(path.join(root, 'frontend/src/locales/en.json'));
const ar = require(path.join(root, 'frontend/src/locales/ar.json'));

const PLURAL = /_(zero|one|two|few|many|other)$/;
const baseKey = (key) => key.replace(PLURAL, '');

const flatten = (obj, prefix = '') =>
  Object.entries(obj).reduce((acc, [key, value]) => {
    if (value && typeof value === 'object') return { ...acc, ...flatten(value, prefix + key + '.') };
    return { ...acc, [prefix + key]: value };
  }, {});

const enFlat = flatten(en);
const arFlat = flatten(ar);
const enBases = new Set(Object.keys(enFlat).map(baseKey));
const arBases = new Set(Object.keys(arFlat).map(baseKey));

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (/\.(tsx|ts)$/.test(entry)) files.push(full);
  }
})('frontend/src');

const used = new Set();
const dynamic = new Set();
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const re = /\bt\(\s*['"]([^'"]+)['"]/g;
  let match;
  while ((match = re.exec(src))) used.add(match[1]);
  const dre = /\bt\(\s*`([^`]+)`/g;
  while ((match = dre.exec(src))) dynamic.add(match[1]);
}

const missingEn = [...used].filter((key) => !enBases.has(baseKey(key))).sort();
const missingAr = [...used].filter((key) => !arBases.has(baseKey(key))).sort();
const enOnly = [...enBases].filter((key) => !arBases.has(key)).sort();
const arOnly = [...arBases].filter((key) => !enBases.has(key)).sort();

console.log(`Used keys: ${used.size} (${dynamic.size} dynamic patterns skipped)`);
if (dynamic.size) console.log('Dynamic (not checked):', [...dynamic].sort().join(', '));

const failures = [];
if (missingEn.length) failures.push(['Missing in en.json', missingEn]);
if (missingAr.length) failures.push(['Missing in ar.json', missingAr]);
if (enOnly.length) failures.push(['English-only keys', enOnly]);
if (arOnly.length) failures.push(['Arabic-only keys', arOnly]);

for (const [label, keys] of failures) {
  console.error(`\n${label}:`);
  for (const key of keys) console.error(`  - ${key}`);
}

if (failures.length) {
  console.error(`\ni18n check failed with ${failures.length} problem group(s).`);
  process.exit(1);
}

console.log('i18n check passed.');
