// ECStay emails: the pictures, drawn by the site's own code (assets/js/scene.js: the Davao scene) with Kapi as the site
// shows him (the 3D renders in assets/kapi), saved in assets/email/. Run it again whenever the scene or Kapi changes.
//
//   node emails/art.mjs [base]        base: the site served locally (default http://localhost:5174)
//
// Needs playwright-core and Chrome (PLAYWRIGHT=path/to/playwright-core if it is not installed next to this file).
// The scenes are painted 1200 wide (below 640 the scene leaves Kapi out) and shown 600 wide in the emails; the small
// pieces are drawn at 2x. Every picture has a plain colour behind it in the emails, so an email with images off reads.

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(dirname(ROOT), 'assets', 'email');
const BASE = process.argv[2] || 'http://localhost:5174';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');

// confetti for "your listing is live": fixed pieces, so the picture is the same every time ([x, y, colour, turn])
const CONFETTI = [[.08, .16, 0, 20], [.15, .34, 1, -30], [.24, .1, 2, 45], [.33, .28, 0, -15], [.41, .08, 3, 60], [.5, .22, 1, 10],
  [.58, .12, 2, -50], [.66, .3, 0, 25], [.74, .09, 3, -20], [.82, .24, 1, 70], [.9, .14, 2, -40], [.95, .32, 0, 15], [.36, .46, 3, 30], [.71, .46, 1, -60]];
const CC = ['#E1BD86', '#F6EFE2', '#9EBFAF', '#CEA265'];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });

// A page of the site with everything hidden but a stage on top, w x h CSS pixels.
async function page(scale) {
  const p = await browser.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: scale });
  await p.route(/supabase\.(co|in)\//, (r) => r.abort());
  await p.goto(BASE + '/privacy?demo=1', { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: 'html, body { background: transparent !important; } body > *:not(#em-art) { visibility: hidden !important; }' });
  return p;
}
const stage = (p, w, h, bg) => p.evaluate(([w, h, bg]) => {
  document.querySelectorAll('#em-art').forEach((x) => x.remove());
  const s = document.createElement('div'); s.id = 'em-art';
  s.style.cssText = `position:fixed;left:0;top:0;z-index:2147483647;width:${w}px;height:${h}px;overflow:hidden;background:${bg}`;
  document.body.appendChild(s);
}, [w, h, bg]);
const shot = async (p, name, transparent) => {
  await p.waitForTimeout(500);
  const jpg = /\.jpg$/.test(name);   // the painted scenes: JPEG keeps the emails light
  await p.locator('#em-art').screenshot({ path: join(OUT, name), omitBackground: !!transparent, ...(jpg ? { type: 'jpeg', quality: 84 } : {}) });
  console.log('wrote', name);
};

// Kapi as the site shows him since 16 Dec 2026: the 3D renders in assets/kapi (sizes as in assets/js/kapi3d.js), standing
// on the bank with a soft shadow under his feet. At night he is dimmed to the scene's light.
const KAPI = { keys: [239, 360], student: [313, 520], wave: [408, 720] };
const kapiOn = (p) => p.waitForFunction(() => [...document.querySelectorAll('#em-art img')].every((i) => i.complete && i.naturalWidth));
// runs in the page: Kapi (pose, w x h of the render) kh tall, his feet on the bank at x = left
const KAPI_JS = `(s, info, pose, size, kh, left, night) => {
  const kw = kh * size[0] / size[1], foot = info.riverY - 5 * info.unit;
  const sh = document.createElement('i'); sh.className = 'em-k';
  sh.style.cssText = 'position:absolute;left:' + (left + kw * .14) + 'px;top:' + (foot - 10) + 'px;width:' + (kw * .72) + 'px;height:20px;border-radius:50%;background:rgba(8,28,22,' + (night ? .6 : .3) + ');filter:blur(6px)';
  const k = document.createElement('img'); k.className = 'em-k'; k.alt = ''; k.src = '/assets/kapi/' + pose + '.webp';
  k.style.cssText = 'position:absolute;left:' + left + 'px;top:' + (foot - kh) + 'px;width:' + kw + 'px;height:' + kh + 'px;' + (night ? 'filter:brightness(.8) saturate(.9)' : '');
  s.append(sh, k);
}`;

// ---- the scenes (1x, 1200 wide) ----
const lo = await page(1);
// 1-2. The welcome pictures: the Davao scene with Kapi on the bank. Keepers get the evening (lit windows) and Kapi with a
// house key; renters get the day and Kapi with his backpack and phone, out looking for a room.
for (const [name, mode, pose] of [['scene-keeper.jpg', 'night', 'keys'], ['scene-renter.jpg', 'day', 'student']]) {
  await stage(lo, 1200, 460, mode === 'night' ? '#11302A' : '#E9F0E6');
  await lo.evaluate(([mode, pose, size, KAPI_JS]) => {
    const s = document.getElementById('em-art'), box = document.createElement('div'), put = eval(KAPI_JS);
    box.style.cssText = 'position:absolute;inset:0'; s.appendChild(box);
    Scene.mount(box, { mode, seed: 11, river: true, parallax: false, housesWide: [.56, .68, .82], palmsWide: [.5, .62, .76, .93, .3, .04], onBuild: (info) => {
      s.querySelectorAll('.em-k').forEach((x) => x.remove());
      put(s, info, pose, size, 290, info.w * .11, mode === 'night');
    } });
  }, [mode, pose, KAPI[pose], KAPI_JS]);
  await kapiOn(lo);
  await shot(lo, name);
}
// 3. "Your listing is live": Kapi's big moment, waving on the bank, with confetti
await stage(lo, 1200, 500, '#E9F0E6');
await lo.evaluate(([CONFETTI, CC, size, KAPI_JS]) => {
  const s = document.getElementById('em-art'), box = document.createElement('div'), put = eval(KAPI_JS);
  box.style.cssText = 'position:absolute;inset:0'; s.appendChild(box);
  Scene.mount(box, { mode: 'day', seed: 7, river: true, parallax: false, housesWide: [.62, .74, .88], palmsWide: [.58, .7, .84, .96], onBuild: (info) => {
    s.querySelectorAll('.em-k, .em-c').forEach((x) => x.remove());
    CONFETTI.forEach(([x, y, c, r], i) => {
      const e = document.createElement('i'); e.className = 'em-c';
      e.style.cssText = `position:absolute;left:${x * info.w}px;top:${y * info.h}px;width:${i % 3 ? 13 : 10}px;height:${i % 3 ? 22 : 16}px;border-radius:3px;background:${CC[c]};transform:rotate(${r}deg)`;
      s.appendChild(e);
    });
    put(s, info, 'wave', size, 350, info.w * .1, false);   // after the confetti: a piece never sits on his face
  } });
}, [CONFETTI, CC, KAPI.wave, KAPI_JS]);
await kapiOn(lo);
await shot(lo, 'live.jpg');
await lo.close();

// ---- the small pieces (2x) ----
const hi = await page(2);
// 4. "Your listing is almost ready": the editor's ring of steps, 0 to 6 of 6, on an evergreen tile
for (let n = 0; n <= 6; n++) {
  await stage(hi, 112, 112, 'transparent');
  await hi.evaluate((n) => {
    const off = (157.1 * (1 - n / 6)).toFixed(1);
    document.getElementById('em-art').innerHTML = '<div style="width:112px;height:112px;border-radius:30px;background:#1D3F35;display:grid;place-items:center">' +
      '<svg viewBox="0 0 64 64" width="88" height="88"><circle cx="32" cy="32" r="25" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="6"/>' +
      '<circle cx="32" cy="32" r="25" fill="none" stroke="#CEA265" stroke-width="6" stroke-linecap="round" stroke-dasharray="157.1" stroke-dashoffset="' + off + '" transform="rotate(-90 32 32)"' + (n ? '' : ' opacity="0"') + '/>' +
      '<text x="32" y="37.5" text-anchor="middle" font-size="15" font-weight="800" fill="#F6EFE2" font-family="Figtree, sans-serif">' + n + '/6</text></svg></div>';
  }, n);
  await shot(hi, `steps-${n}.png`, true);
}
// 5. "Your ID check passed": the brass seal renters see on a Verified Keeper's places
await stage(hi, 96, 96, 'transparent');
await hi.evaluate(() => {
  document.getElementById('em-art').innerHTML = '<div style="width:96px;height:96px;border-radius:50%;background:#F7EBD5;display:grid;place-items:center;color:#A2753D">' +
    H.duo('seal-check').replace('class="di', 'style="width:58px;height:58px;--duo:#CEA265;--duo-o:.55" class="di') + '</div>';
});
await shot(hi, 'seal.png', true);
// 6. The footer's hill (the site's footer edge)
await stage(hi, 600, 17, 'transparent');
await hi.evaluate(() => { document.getElementById('em-art').innerHTML = '<svg viewBox="0 0 1440 40" width="600" height="17" preserveAspectRatio="none" style="display:block"><path d="M0 40 C330 2 1110 2 1440 40Z" fill="#1D3F35"/></svg>'; });
await shot(hi, 'hill.png', true);
// 7. The logo: the mark and the wordmark (Plus Jakarta Sans 800, as on the site), evergreen and ivory
for (const [name, mark, color] of [['logo.png', 'ecstay-mark.svg', '#1D3F35'], ['logo-light.png', 'ecstay-mark-light.svg', '#F6EFE2']]) {
  await stage(hi, 140, 34, 'transparent');
  await hi.evaluate(([mark, color]) => {
    document.getElementById('em-art').innerHTML = '<div style="display:flex;align-items:center;gap:8px;height:34px"><img src="/assets/brand/' + mark + '" style="width:46px;height:31px;display:block" alt="">' +
      '<span style="font:800 25px/1 \'Plus Jakarta Sans\',sans-serif;letter-spacing:-.035em;color:' + color + '">ECStay</span></div>';
  }, [mark, color]);
  await hi.waitForFunction(() => [...document.querySelectorAll('#em-art img')].every((i) => i.complete));
  await shot(hi, name, true);
}
await browser.close();
