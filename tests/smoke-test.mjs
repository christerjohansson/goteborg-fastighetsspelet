// Röktest: startar spelet i headless Chrome med fyra datorspelare och kontrollerar
// att partiet rullar på utan JavaScript-fel.
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const executablePath = candidates.find(p => existsSync(p));
if (!executablePath) { console.error('Hittar ingen Chrome. Ange sökvägen i CHROME_PATH.'); process.exit(1); }

const SECONDS = Number(process.env.SMOKE_SECONDS || 30);
const url = pathToFileURL(join(root, 'index.html')).href + '?autotest=4&norender';

const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });

await page.goto(url, { waitUntil: 'load' });
await new Promise(r => setTimeout(r, SECONDS * 1000));
const state = await page.evaluate(() => {
  const S = (typeof Game !== 'undefined') && Game.state;
  return S ? { turn: S.turn, owned: Object.values(S.props).filter(p => p.owner != null).length, players: S.players.length } : null;
});
await browser.close();

console.log('Läge efter', SECONDS, 's:', JSON.stringify(state));
if (errors.length) { console.error('JavaScript-fel:\n' + errors.join('\n')); process.exit(1); }
if (!state || state.turn < 4) { console.error('Spelet kom inte igång (för få drag).'); process.exit(1); }
console.log('Röktestet gick igenom.');
