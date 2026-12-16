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
  /* Kapi asleep on the hill, the flat kawaii Kapi of the organic redo (16 Dec 2026) */
  .edge .k2nap { position: absolute; left: 50%; bottom: 2px; width: clamp(130px, 24%, 260px); transform: translateX(-50%); }
  .edge .k2nap svg { position: static; display: block; width: 100%; height: auto; overflow: visible; }
  .kapi2 .kp-body { transform-box: fill-box; transform-origin: 50% 100%; animation: k2b 3.8s ease-in-out infinite; }
  @keyframes k2b { 50% { transform: scale(1.012, 1.022); } }
  @media (prefers-reduced-motion: reduce) { .kapi2 .kp-body { animation: none; } }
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
  <div class="edge" aria-hidden="true"><span class="k2nap"><svg class="kapi2 kp-sleep" viewBox="20 12 224 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><clipPath id="knapc"><path d="M42 66 C48 56 60 51 74 50 C88 49 100 47 110 44 C134 34 168 31 192 40 C214 48 226 72 225 100 C224 130 208 149 184 150 L86 150 C68 150 58 142 56 130 C48 126 42 119 39 110 C36 101 35 86 36 76 C37 70 39 68 42 66 Z"/></clipPath></defs><ellipse cx="134" cy="153" rx="92" ry="6" fill="#000" opacity=".08"/><ellipse cx="80" cy="149" rx="14" ry="6.6" fill="#C4834A" stroke="#5B3A21" stroke-width="2.6"/><path d="M69.5 147.5 q-1.6 3 0 6" fill="none" stroke="#5B3A21" stroke-width="1.5" stroke-linecap="round"/><path d="M73.1 147.5 q-1.6 3 0 6" fill="none" stroke="#5B3A21" stroke-width="1.5" stroke-linecap="round"/><path d="M76.7 147.5 q-1.6 3 0 6" fill="none" stroke="#5B3A21" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="186" cy="148" rx="13" ry="6.6" fill="#C4834A" stroke="#5B3A21" stroke-width="2.6"/><g class="kp-ear" style="transform-origin:111px 46px"><ellipse cx="111" cy="40" rx="9.5" ry="8" transform="rotate(-20 111 40)" fill="#BC7C45" stroke="#5B3A21" stroke-width="2.6"/><ellipse cx="111.5" cy="41" rx="4.8" ry="3.8" transform="rotate(-20 111 40)" fill="#EBA88E"/></g><g class="kp-body"><path d="M42 66 C48 56 60 51 74 50 C88 49 100 47 110 44 C134 34 168 31 192 40 C214 48 226 72 225 100 C224 130 208 149 184 150 L86 150 C68 150 58 142 56 130 C48 126 42 119 39 110 C36 101 35 86 36 76 C37 70 39 68 42 66 Z" fill="#D99D60"/><g clip-path="url(#knapc)"><ellipse cx="140" cy="162" rx="104" ry="26" fill="#C4834A" opacity=".5"/><path d="M124 48 C148 39 174 39 194 48" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".22"/><path d="M30 62 C44 54 58 54 63 62 C69 72 67 104 60 117 C52 127 37 123 30 112 Z" fill="#BC7C45"/></g><path d="M42 66 C48 56 60 51 74 50 C88 49 100 47 110 44 C134 34 168 31 192 40 C214 48 226 72 225 100 C224 130 208 149 184 150 L86 150 C68 150 58 142 56 130 C48 126 42 119 39 110 C36 101 35 86 36 76 C37 70 39 68 42 66 Z" fill="none" stroke="#5B3A21" stroke-width="3.2" stroke-linejoin="round"/></g><ellipse cx="44.5" cy="73" rx="3.4" ry="2.3" transform="rotate(-25 44.5 73)" fill="#4A2D19"/><path d="M41 101 q4 4.5 9 1.5" fill="none" stroke="#5B3A21" stroke-width="2.2" stroke-linecap="round"/><path d="M74.5 68 q5.5 5 11 0" fill="none" stroke="#2A1A0F" stroke-width="3" stroke-linecap="round"/><ellipse cx="91" cy="84" rx="9" ry="5.5" fill="#F2A08C" opacity=".6"/><g class="kp-fruit" style="transform-origin:82px 50px"><circle cx="82" cy="40" r="10.5" fill="#E2B04B" stroke="#5B3A21" stroke-width="2.4"/><circle cx="78.6" cy="36.6" r="3" fill="#F3D27E"/><path d="M83 30 C86 22 94 20 99 23 C95 29 89 31 83 30 Z" fill="#33624F" stroke="#5B3A21" stroke-width="2" stroke-linejoin="round"/></g><g class="kp-z" fill="#5B3A21" font-family="Figtree, system-ui, sans-serif" font-weight="800"><text x="110" y="34" font-size="16">z</text><text x="124" y="22" font-size="11">z</text></g></svg></span></div>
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
