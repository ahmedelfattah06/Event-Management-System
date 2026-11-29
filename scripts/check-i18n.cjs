const fs = require('fs');
const path = require('path');

const root = process.cwd();
const en = require(path.join(root, 'frontend/src/locales/en.json'));
const ar = require(path.join(root, 'frontend/src/locales/ar.json'));

const flatten = (obj, prefix = '') =>
  Object.entries(obj).reduce((acc, [key, value]) => {
    if (value && typeof value === 'object') return { ...acc, ...flatten(value, prefix + key + '.') };
    return { ...acc, [prefix + key]: value };
  }, {});

const enFlat = flatten(en);
const arFlat = flatten(ar);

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

const missingEn = [...used].filter((k) => !(k in enFlat)).sort();
const missingAr = [...used].filter((k) => !(k in arFlat)).sort();
const enOnly = Object.keys(enFlat).filter((k) => !(k in arFlat));
const arOnly = Object.keys(arFlat).filter((k) => !(k in enFlat));

console.log('USED', used.size);
console.log('MISSING_EN', JSON.stringify(missingEn, null, 1));
console.log('MISSING_AR', JSON.stringify(missingAr, null, 1));
console.log('EN_ONLY', JSON.stringify(enOnly));
console.log('AR_ONLY', JSON.stringify(arOnly));
console.log('DYNAMIC', JSON.stringify([...dynamic]));
