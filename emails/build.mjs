import { accountLayout } from './src/account.mjs';
// ECStay emails: build. Plain Node, nothing to install.
//
//   node emails/build.mjs
//
// Reads src/emails.mjs (every email, in words and pieces) and writes, for each one, dist/<name>.html (what is sent),
// dist/<name>.txt (its plain-text twin) and dist/subjects.json. Also dist/supabase-otp.html: the sign-in code with
// Supabase's own variables, to paste into the Supabase dashboard. supabase/functions/notify reads dist/ from the site
// when it sends, so nothing changes for real people until the site is deployed.

import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { C, TEXT, SYS, plain } from './src/blocks.mjs';
import { EMAILS } from './src/emails.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, 'dist');
const A = '{{site_url}}/assets/email/';
const ICON = '{{site_url}}/assets/brand/apple-touch-icon.png';

// Gmail shows the first ~100 characters after the subject; padding keeps the email's own words out of that line.
const FILL = '&#847;&zwnj;&nbsp;'.repeat(90);
const pre = (s) => `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${s}</div>` +
  `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${FILL}</div>`;

const head = (subject, extraStyle) => `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${subject}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>body, table, td, p, a, h1, h2 { font-family: Arial, Helvetica, sans-serif !important; }</style><![endif]-->
<!--[if !mso]><!--><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gabarito:wght@800&family=Figtree:wght@400;700;800&display=swap"><!--<![endif]-->
<style>
  body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
  img { -ms-interpolation-mode: bicubic; }
${extraStyle}
</style>
</head>`;

// ---------------------------------------------------------------- the main layout
// ivory page, the logo, a white card with the painted picture on top, the words; then the footer: the site's hill and
// an evergreen band with the light logo and the links.
const MAIN_STYLE = `  @media only screen and (max-width: 480px) {
    .outer { padding: 16px 10px 0 !important; }
    .px { padding: 28px 22px 30px !important; }
    .h1 { font-size: 27px !important; line-height: 31px !important; }
    .brow, .btab { width: 100% !important; }
    .bwrap, .bgap { display: block !important; width: 100% !important; }
    .bgap { height: 10px !important; line-height: 10px !important; }
    .bt, .bt2 { width: 100% !important; }
    .bta, .bta2 { display: block !important; padding-left: 12px !important; padding-right: 12px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .bg { background-color: #0F1713 !important; }
    .card { background-color: #17211C !important; border-color: #2B3832 !important; }
    .h1, .h2, .st, .fv, .who, .nx { color: #F3EEE5 !important; }
    .p { color: #CDC8BE !important; }
    .sm { color: #A5ABA5 !important; }
    .lk { color: #A9CFBE !important; }
    .bb { background-color: #24302A !important; color: #F3EEE5 !important; }
    .nt { background-color: #262217 !important; }
    .nl { color: #E1BD86 !important; }
    .num, .pill { background-color: #3A3020 !important; color: #E1BD86 !important; }
    .lc, .sf { border-color: #2B3832 !important; }
    .ln { background-color: #2B3832 !important; }
    .bt2 { background-color: #17211C !important; border-color: #3A4A42 !important; }
    .bta2 { color: #E6EDE8 !important; }
    .logo-l { display: none !important; }
    .logo-d { display: block !important; max-height: none !important; overflow: visible !important; }
  }`;

function main(e, body) {
  const art = e.art ? `<tr><td bgcolor="${e.art.bg}" style="background-color:${e.art.bg};border-radius:27px 27px 0 0;font-size:0;line-height:0">` +
    `<img src="${e.art.src}" width="598" alt="${e.art.alt}" style="display:block;width:100%;max-width:598px;height:auto;border:0;border-radius:27px 27px 0 0;font-family:${TEXT};font-size:14px;line-height:20px;color:${C.ivoryText}"></td></tr>` : '';
  const foot = (s, st = '') => `<p style="margin:0 0 8px;font-family:${TEXT};font-size:13px;line-height:20px;color:#B9C9C0;${st}">${s}</p>`;
  const fl = (href, s) => `<a href="${href}" target="_blank" style="color:${C.ivoryText};text-decoration:underline">${s}</a>`;
  return head(e.subject, MAIN_STYLE) + `
<body class="bg" style="margin:0;padding:0;width:100%;background-color:${C.page};word-spacing:normal;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
${pre(e.preheader)}
<table role="presentation" class="bg" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${C.page}" style="background-color:${C.page}">
<tr><td class="outer" align="center" style="padding:28px 12px 0">
<!--[if mso]><table role="presentation" width="600" align="center" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px">
  <tr><td style="padding:0 6px 18px">
    <a href="{{site_url}}" target="_blank" style="text-decoration:none"><img class="logo-l" src="${A}logo.png" width="140" height="34" alt="ECStay" style="display:block;width:140px;height:34px;border:0;font-family:${TEXT};font-size:22px;line-height:34px;font-weight:800;color:${C.ever}">` +
    `<!--[if !mso]><!--><img class="logo-d" src="${A}logo-light.png" width="140" height="34" alt="ECStay" style="display:none;max-height:0;overflow:hidden;width:140px;height:34px;border:0"><!--<![endif]--></a>
  </td></tr>
  <tr><td class="card" bgcolor="${C.white}" style="background-color:${C.white};border:1px solid ${C.line};border-radius:28px">
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">${art}
      <tr><td class="px" align="left" style="padding:36px 40px 36px">
${body}
      </td></tr>
    </table>
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
<tr><td align="center" style="padding:40px 0 0;font-size:0;line-height:0"><img src="${A}hill.png" width="600" height="17" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
<tr><td align="center" bgcolor="${C.ever}" style="background-color:${C.ever};padding:24px 22px 40px">
<!--[if mso]><table role="presentation" width="600" align="center" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;max-width:556px">
  <tr><td align="left">
    <img src="${A}logo-light.png" width="120" height="29" alt="ECStay" style="display:block;width:120px;height:29px;border:0;margin:0 0 12px;font-family:${TEXT};font-size:18px;font-weight:800;color:${C.ivoryText}">
    ${foot('Rooms and bedspaces in Davao City', `color:${C.ivoryText};font-weight:700`)}
    ${foot(`${fl('{{site_url}}/help', 'Help')}&nbsp;&nbsp;&middot;&nbsp;&nbsp;${fl('{{site_url}}/privacy', 'Privacy')}&nbsp;&nbsp;&middot;&nbsp;&nbsp;${fl('{{site_url}}/terms', 'Terms')}`, 'margin-bottom:14px')}
    ${foot(e.reason)}
    ${e.marketing ? foot(`Don’t want tips and reminders? ${fl('{{unsubscribe_url}}', 'Turn them off')}.`) : ''}
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
}

// ---------------------------------------------------------------- the plain layout (the sign-in code)
// White, 480 wide, the reader's own system font, the app icon, the code, two lines. How codes are best sent: plain,
// short, nothing to load but a 40px icon, no links but the footer's.
const PLAIN_STYLE = `  @media (prefers-color-scheme: dark) {
    .bg { background-color: #0F1713 !important; }
    .h1, .cx { color: #F3EEE5 !important; }
    .p { color: #CDC8BE !important; }
    .sm { color: #A5ABA5 !important; }
    .cd { background-color: #212D27 !important; }
    .ln { background-color: #2B3832 !important; }
  }`;
function plainLayout(e, body) {
  return head(e.subject, PLAIN_STYLE) + `
<body class="bg" style="margin:0;padding:0;width:100%;background-color:${C.white};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
${pre(e.preheader)}
<table role="presentation" class="bg" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${C.white}" style="background-color:${C.white}">
<tr><td align="center" style="padding:36px 20px 40px">
<!--[if mso]><table role="presentation" width="480" align="center" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;max-width:480px">
  <tr><td align="left">
    <img src="${ICON}" width="40" height="40" alt="ECStay" style="display:block;width:40px;height:40px;border:0;border-radius:10px;font-family:${SYS};font-size:15px;font-weight:700;color:${C.ever}">
${body}
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:22px 0 18px"><tr><td class="ln" style="height:1px;line-height:1px;font-size:1px;background-color:#E8E5DE">&nbsp;</td></tr></table>
    <p class="sm" style="margin:0 0 4px;font-family:${SYS};font-size:12px;line-height:19px;color:#8A8F8A"><a href="{{site_url}}" target="_blank" style="color:#8A8F8A;text-decoration:underline">ECStay</a> &middot; Rooms and bedspaces in Davao City</p>
    <p class="sm" style="margin:0;font-family:${SYS};font-size:12px;line-height:19px;color:#8A8F8A">${e.reason}</p>
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
}

// ---------------------------------------------------------------- text twin
function text(e) {
  const parts = e.body.map((b) => b.t).filter((s) => s && s.trim());
  return [...parts, '--', 'ECStay · Rooms and bedspaces in Davao City', '{{site_url}}', e.reason,
    ...(e.marketing ? ['Don’t want tips and reminders? Turn them off: {{unsubscribe_url}}'] : [])].join('\n\n')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

// ---------------------------------------------------------------- build
export const placeholders = (s) => [...new Set([...s.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]))];

export function build() {
  mkdirSync(DIST, { recursive: true });
  for (const f of readdirSync(DIST)) unlinkSync(join(DIST, f));   // dist is all ours: no old email stays behind
  const subjects = {}, out = {};
  for (const [name, e] of Object.entries(EMAILS)) {
    const body = e.body.map((b) => b.h).join('\n');
    const html = ['arrival','access'].includes(e.layout) ? accountLayout(e,body,head,pre) : (e.layout === 'plain' ? plainLayout : main)(e, body);
    const txt = text(e);
    // every placeholder must be one notify sends for this email (or site_url, which it always adds)
    const ok = new Set(['site_url', ...e.data]);
    const used = placeholders(html + txt + e.subject + e.preheader);
    const bad = used.filter((k) => !ok.has(k));
    if (bad.length) throw new Error(`${name}: uses {{${bad.join('}}, {{')}}}, which notify does not send`);
    writeFileSync(join(DIST, name + '.html'), html);
    writeFileSync(join(DIST, name + '.txt'), txt);
    subjects[name] = { subject: e.subject, preheader: plain(e.preheader) };
    out[name] = { html, txt, used };
  }
  writeFileSync(join(DIST, 'subjects.json'), JSON.stringify(subjects, null, 2) + '\n');
  // the sign-in code for Supabase Auth: its own variables
  const otp = out['sign-in-code'].html.replace(/\{\{\s*code\s*\}\}/g, '{{ .Token }}').replace(/\{\{\s*site_url\s*\}\}/g, '{{ .SiteURL }}');
  writeFileSync(join(DIST, 'supabase-otp.html'), otp);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = build();
  for (const [name, o] of Object.entries(out)) console.log(name.padEnd(22), String(o.html.length).padStart(6), 'bytes', ' {{' + o.used.join('}} {{') + '}}');
  console.log('+ subjects.json, supabase-otp.html');
}
