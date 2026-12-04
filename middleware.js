/* Site switch (Carl, 24 Nov 2026: "turn off the website, don't make it live for now"; people were asking about
 * the sample rooms). While CLOSED is true, every page shows a short "not open yet" note instead of the site,
 * with status 503 so search engines treat it as a temporary break, not as the site's real content.
 * Email templates (/emails/) and images (/assets/) keep working, so the account emails still send.
 * The owner still sees the real site with a private link (?open=<key>), which sets a cookie on that browser;
 * ?open=0 removes it. Only the key's SHA-256 fingerprint is in this file, never the key.
 * To reopen the site for everyone: set CLOSED to false and push. */
const CLOSED = true;
// SHA-256 fingerprints of the private links: [0] the owner's, [1] the testers' (added 25 Nov; to cut testers off,
// delete that line and push, the owner's link keeps working).
const KEYS = [
  '265f8e19b470e42df124a8f7ee7b65c64136f3ed3a54f77bbfe25f8226396897',
  '0f99980f99e5353b50cc596ad6b35ca7d5b7806c3671e605af904baf813cbf64',
];
const COOKIE = 'ecs-open';

export const config = { matcher: ['/((?!assets/|emails/|robots.txt).*)'] };

const pass = () => new Response(null, { headers: { 'x-middleware-next': '1' } });

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#F9F6F0">
<title>ECStay · Not open yet</title>
<link rel="icon" href="/assets/brand/ecstay-icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&family=Figtree:wght@400..600&family=Plus+Jakarta+Sans:wght@800&display=swap">
<style>
  :root { --e800: #1D3F35; --e600: #33624F; --page: #F9F6F0; --ink: #14241E; --ink2: #46564F; --line: #E7E0D3;
    --f-disp: 'Bricolage Grotesque', 'Figtree', system-ui, sans-serif; --f-text: 'Figtree', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    --dots: radial-gradient(rgba(246,239,226,.08) 1px, transparent 1.4px); }
  * { box-sizing: border-box; margin: 0; }
  body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; background: var(--page); color: var(--ink);
    font: 400 17px/1.55 var(--f-text); -webkit-font-smoothing: antialiased; }
  header { display: flex; align-items: center; gap: 9px; padding: 18px 20px 0; }
  header img { width: 46px; height: auto; }
  header span { font: 800 23px/1 'Plus Jakarta Sans', var(--f-text); letter-spacing: -.035em; color: var(--e800); }
  main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px; padding: 36px 20px 24px; text-align: center; }
  h1, h2 { font-family: var(--f-disp); letter-spacing: -.028em; color: var(--ink); text-wrap: balance; font-variation-settings: "opsz" 96; }
  h1 { font-weight: 800; font-size: clamp(36px, 5.4vw, 64px); line-height: .98; }
  h2 { font-weight: 750; font-size: clamp(23px, 2.4vw, 28px); line-height: 1.08; }
  p { max-width: 31em; margin: 12px auto 0; color: var(--ink2); text-wrap: pretty; }
  .tl { padding-top: 24px; border-top: 1.5px solid var(--line); }
  .tl p { font-size: 16px; }
  /* Kapi asleep on the hill: the site isn't awake yet. The hill and Kapi are the footer's one drawing (1440 x 398),
     its width capped by the screen's height so the page fits in one screen. */
  footer { position: relative; margin-top: calc(var(--w) * 358 / 1440); padding: 16px 20px 22px; background: var(--e800) var(--dots) 0 0 / 6px 6px;
    --w: min(100vw, 1440px, max(300px, (100dvh - 470px) * 3.2)); }
  .edge { position: absolute; left: 50%; bottom: calc(100% - 1px); width: var(--w); aspect-ratio: 1440 / 40; transform: translateX(-50%); pointer-events: none; }
  .edge::before { content: ""; position: absolute; inset: 0; background: var(--e800) var(--dots) 0 0 / 6px 6px; -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 40' preserveAspectRatio='none'%3E%3Cpath d='M0 40 C330 2 1110 2 1440 40Z'/%3E%3C/svg%3E") 0 0 / 100% 100% no-repeat; mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 40' preserveAspectRatio='none'%3E%3Cpath d='M0 40 C330 2 1110 2 1440 40Z'/%3E%3C/svg%3E") 0 0 / 100% 100% no-repeat; }
  .edge svg { position: absolute; left: 0; bottom: 0; width: 100%; height: auto; overflow: visible; }
  .kp-z text { animation: kp-z 3s ease-in-out infinite; }
  .kp-z .kp-z2 { animation-delay: 1s; }
  @keyframes kp-z { 0% { transform: translate(0, 6px); opacity: 0; } 30% { opacity: 1; } 100% { transform: translate(6px, -10px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .kp-z text { animation: none; } }
  .copy { display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 14px; color: rgba(249,246,240,.78); }
  .copy img { width: 36px; height: auto; }
  @media (min-width: 760px) {
    header { padding: 26px 40px 0; }
    main { gap: 30px; padding-top: 28px; }
    p { font-size: 18.5px; }
    .tl p { font-size: 16.5px; }
  }
</style>
</head>
<body>
<header><img src="/assets/brand/ecstay-mark.svg" width="66" height="44" alt=""><span>ECStay</span></header>
<main>
  <div>
    <h1>ECStay is not open yet</h1>
    <p>We are getting ECStay ready for boarding houses and bedspaces in Davao City. The rooms shown here before were samples, not real listings, so they cannot be rented.</p>
  </div>
  <div class="tl" lang="tl">
    <h2>Hindi pa bukas ang ECStay</h2>
    <p>Inihahanda pa namin ang ECStay para sa mga boarding house at bedspace sa Davao City. Mga sample lang ang mga kwartong nakita rito dati, hindi totoong listing, kaya hindi ito mauupahan.</p>
  </div>
</main>
<footer>
  <div class="edge" aria-hidden="true"><svg class="kapi-flat kp-sleep" viewBox="0 -358 1440 398" aria-hidden="true" focusable="false"><ellipse cx="494" cy="-245.3" rx="34" ry="30" fill="#B0763F" transform="rotate(-14 494 -245.3)"/><ellipse cx="490" cy="-241.3" rx="16" ry="13" fill="#7A4A26" transform="rotate(-14 494 -245.3)"/><path d="M170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C221.7 -204 258.3 -205.6 290 -210.3C321.7 -214.9 358.3 -220.5 390 -225.8C421.7 -231.1 446.7 -233.1 480 -242.1C513.3 -251.1 550 -267.1 590 -279.8C630 -292.5 671.7 -307.6 720 -318.5C768.3 -329.4 828.3 -340.1 880 -345.4C931.7 -350.8 986.7 -354.2 1030 -350.4C1073.3 -346.6 1108 -337.3 1140 -322.7C1172 -308.1 1199.7 -286.7 1222 -262.9C1244.3 -239.1 1262 -211.3 1274 -179.9C1286 -148.6 1291.7 -103.5 1294 -74.7C1296.3 -45.8 1293.3 -24.4 1288 -7.1C1282.7 10.3 1300 24.4 1262 29.3C1224 34.3 1143.7 24.4 1060 22.5C976.3 20.5 856.7 18 760 17.6C663.3 17.1 563.3 18.3 480 19.9C396.7 21.5 307 25.7 260 27C213 28.4 213 30.1 198 28.2C183 26.3 178 26.7 170 15.8Z" fill="#C98B4D"/><path d="M1030 15.6C997 -5.1 1028.3 -71.9 1046 -107.9C1063.7 -144 1104.3 -191.1 1136 -200.8C1167.7 -210.5 1213.7 -189.6 1236 -166.1C1258.3 -142.7 1268.7 -90.6 1270 -60.2C1271.3 -29.8 1284 3.7 1244 16.3C1204 28.9 1063 36.3 1030 15.6Z" fill="#B47A41"/><path d="M948 15.7C944.7 11.9 941.7 4.6 944 -0.4C946.3 -5.3 949.3 -11 962 -14C974.7 -17.1 1000.3 -16.9 1020 -18.7C1039.7 -20.5 1062 -20.5 1080 -24.9C1098 -29.3 1113.3 -43.7 1128 -45.2C1142.7 -46.6 1160 -41.5 1168 -33.5C1176 -25.5 1179.7 -6.8 1176 2.9C1172.3 12.5 1173.7 21.2 1146 24.6C1118.3 27.9 1040.3 23.5 1010 23.1C979.7 22.7 974.3 23.2 964 22C953.7 20.8 951.3 19.4 948 15.7Z" fill="#B0763F"/><ellipse cx="956" cy="14.8" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M966.5 12.3 L969.5 -5.7" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="977" cy="15.3" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M987.5 12.8 L990.5 -5.2" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="998" cy="15.8" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M358 19.2C355 15.8 352 8.9 354 4.3C356 -0.2 359.3 -4.9 370 -8.2C380.7 -11.5 402 -12.3 418 -15.6C434 -18.9 448.7 -21.2 466 -27.8C483.3 -34.3 506.3 -52.3 522 -54.9C537.7 -57.5 553.3 -51.7 560 -43.4C566.7 -35.2 566.7 -15.7 562 -5.5C557.3 4.8 555.7 13.2 532 18C508.3 22.8 446.7 22.2 420 23.3C393.3 24.5 382.3 25.4 372 24.7C361.7 24 361 22.6 358 19.2Z" fill="#B0763F"/><ellipse cx="364" cy="18" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M372.5 14.5 L375.5 -3.5" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="381" cy="17.5" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M389.5 13.9 L392.5 -4.1" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="398" cy="16.9" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M406.5 13.5 L409.5 -4.5" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="415" cy="16.5" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M198 28.2C183 26.3 178 26.7 170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C230 -157.9 242 -31.8 198 28.2Z" fill="#B67C43"/><path d="M326 -159.8 Q356 -143.8 386 -159.8" stroke="#1B120B" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="174" cy="-154.4" rx="11" ry="7" fill="#3B2414" transform="rotate(-24 174 -154.4)"/><path d="M160 -19.6 Q176 -8.5 194 -19.6" stroke="#3B2414" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="318" cy="-75.4" rx="30" ry="17" fill="#E89A7C" opacity=".45"/><path d="M560 -283.8 C550 -151.8 560 -51.8 584 20.2 L624 20.2 C600 -51.8 592 -151.8 602 -291.8 Z" fill="#1D3F35"/><path d="M558 -157.8 L588 -45.8 Q554 -33.8 506 -51.8 Z" fill="#1D3F35"/><path d="M584 -291.8 L672 -325.8 L664 -273.8 Z" fill="#1D3F35"/><path d="M582 -289.8 L660 -261.8 L632 -245.8 Z" fill="#27503F"/><circle cx="584" cy="-289.8" r="16" fill="#27503F"/><g transform="translate(300 -238.1)"><circle r="34" fill="#CEA265"/><circle cx="-11.9" cy="-11.9" r="10.9" fill="#fff" opacity=".35"/><path d="M0 -34 C20.4 -68 57.8 -64.6 64.6 -47.6 C40.8 -30.6 17 -30.6 0 -34Z" fill="#33624F"/></g><g class="kp-z" fill="#73A08B" font-family="Bricolage Grotesque, Figtree, sans-serif" font-weight="800"><text x="150" y="-244.2" font-size="56">z</text><text x="196" y="-290.2" font-size="42" class="kp-z2">z</text></g></svg></div>
  <p class="copy"><img src="/assets/brand/ecstay-mark-light.svg" width="42" height="28" alt="">&copy; 2026 ECStay &middot; Davao City, Philippines</p>
</footer>
</body>
</html>`;

export default async function middleware(req) {
  if (!CLOSED) return pass();
  const url = new URL(req.url);
  if (/^\/(assets|emails)\//.test(url.pathname) || url.pathname === '/robots.txt') return pass();

  // The owner's private link: set (or with ?open=0, remove) the cookie, then go to the same page without the key.
  const key = url.searchParams.get('open');
  if (key !== null) {
    url.searchParams.delete('open');
    const ok = key !== '0' && KEYS.includes(await sha256(key));
    const cookie = COOKIE + '=' + (ok ? encodeURIComponent(key) + '; Max-Age=31536000' : '; Max-Age=0') + '; Path=/; Secure; HttpOnly; SameSite=Lax';
    return new Response(null, { status: 302, headers: { Location: url.pathname + url.search, 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } });
  }
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)ecs-open=([^;]+)/);
  if (m) {
    let v = ''; try { v = decodeURIComponent(m[1]); } catch (e) {}
    if (v && KEYS.includes(await sha256(v))) return pass();
  }

  return new Response(PAGE, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '86400', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
