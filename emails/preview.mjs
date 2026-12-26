// ECStay emails: previews. Builds, fills every email with sample data and photographs it at 600 and 375 wide, and in
// dark mode at 375 (what Apple Mail does with it).
//
//   node emails/preview.mjs [names...] [--base http://localhost:5174] [--out folder]
//
// The pictures load from --base: the site served locally (so new pictures can be seen before they are deployed).
// Needs playwright-core and Chrome (PLAYWRIGHT=path/to/playwright-core if it is not installed next to this file).

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from './build.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const BASE = opt('--base', 'http://localhost:5174');
const OUT = opt('--out', join(tmpdir(), 'ecstay-email-preview'));
const only = args.filter((a) => !a.startsWith('--'));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sample = {
  site_url: BASE, name: 'Maria', code: '482913',
  listing_name: "Bajada Ladies' Boarding House", area: 'Bajada, near AdDU', price: '₱4,500',
  photo_url: BASE + '/assets/photos/r-4a602277-640.webp',
  renter_name: 'Joshua', renter_mobile: '0917 555 0142', move_in: 'December 2026',
  message: "Hi po! Is there still a bedspace for December? I'm a 2nd year student at AdDU.\nCan I visit this Saturday afternoon to see the room?",
  review_note: 'Please add a photo of the shared CR.\nThe map pin is one street off. Please drag it onto your building.',
  reason: 'The photo of the front of your ID is blurry, so we could not read the name. Please send a sharper one.',
  steps_done: '4', shows: 'The mark now shows on Bajada Ladies’ Boarding House.', extra: '',
  listing_url: BASE + '/room/sample', edit_url: BASE + '/host/edit/sample', inbox_url: BASE + '/messages', keeper_url: BASE + '/host?tab=account',
  keeper: 'Maria', free_line: '1 bed and 1 private room', yes_url: BASE + '/still-free/sample?a=yes', full_url: BASE + '/still-free/sample?a=full',
  verify_url: BASE + '/host/verify', sms_url: 'sms:+639175550142', tel_url: 'tel:+639175550142', near: 'Bajada', search_url: BASE + '/rooms',
  unsubscribe_url: BASE + '/host/profile',
};

const out = build();
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const [name, o] of Object.entries(out)) {
  if (only.length && !only.includes(name)) continue;
  const html = o.html.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => esc(sample[k] ?? ''));
  for (const [w, dark] of [[600, false], [375, false], [375, true]]) {
    const p = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light' });
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    const file = join(OUT, `${name}-${w}${dark ? '-dark' : ''}.png`);
    await p.screenshot({ path: file, fullPage: true });
    await p.close();
  }
  console.log('shot', name);
}
await browser.close();
console.log('->', OUT);
