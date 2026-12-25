// Snabb kontroll: syntax i alla skript och att alla filer som index.html pekar på finns.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = msg => console.log(`  ✓ ${msg}`);
const fail = msg => { console.error(`  ✗ ${msg}`); failed++; };

console.log('Syntax i js/:');
for (const f of readdirSync(join(root, 'js')).filter(f => f.endsWith('.js') && f !== 'three.min.js')) {
  try { execFileSync(process.execPath, ['--check', join(root, 'js', f)], { stdio: 'pipe' }); ok(f); }
  catch (e) { fail(`${f}\n${e.stderr}`); }
}

console.log('Filer som index.html laddar:');
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const [, src] of html.matchAll(/<script src="(?!https?:)([^"]+)"/g)) {
  existsSync(join(root, src)) ? ok(src) : fail(`saknas: ${src}`);
}

console.log('Resurser:');
for (const f of ['assets/sounds/sparvagn-pling.mp3', 'docs/banner.png']) existsSync(join(root, f)) ? ok(f) : fail(`saknas: ${f}`);

if (failed) { console.error(`\n${failed} fel`); process.exit(1); }
console.log('\nAllt ser bra ut.');
