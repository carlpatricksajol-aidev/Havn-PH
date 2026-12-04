// ECStay emails: the pieces every email is made of. Each piece gives its HTML (tables and inline styles, so it holds in
// Gmail, Outlook and Apple Mail) and its plain-text version, so an email is written once (src/emails.mjs) and both come
// out of it. Words may hold {{placeholders}}; they pass through and are filled when the email is sent.

export const C = {
  page: '#F9F6F0', white: '#FFFFFF', ever: '#1D3F35', ever7: '#27503F', ever1: '#E2EEE7',
  brass: '#B98B4E', brass7: '#8A6431', brass8: '#6E4C22', brass1: '#F7EBD5', brass05: '#FBF5EA', linen: '#F1EADF',
  ink: '#14241E', ink2: '#46564F', ink3: '#6B7973', line: '#E7E0D3', line2: '#D8CFBF', ivoryText: '#F6EFE2',
};
// Bricolage Grotesque and Figtree are the site's fonts. Apple Mail and iOS Mail load them; Gmail and Outlook do not and
// use Helvetica or Arial, which the sizes and weights are chosen to look right in too.
export const DISP = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
export const TEXT = "'Figtree','Helvetica Neue',Helvetica,Arial,sans-serif";
export const SYS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const T = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
const plain = (html) => html.replace(/<br\s*\/?>/g, '\n').replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, '$2 ($1)').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&rarr;/g, '->').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/&mdash;/g, '—');
const table = (inner, extra = '') => `<table role="presentation" border="0" cellspacing="0" cellpadding="0" ${extra}>${inner}</table>`;

// ---- words ----
export const h1 = (s) => ({ h: `<h1 class="h1" style="${T({ margin: '0 0 14px', 'font-family': DISP, 'font-size': '32px', 'line-height': '36px', 'font-weight': 800, 'letter-spacing': '-0.9px', color: C.ink })}">${s}</h1>`, t: plain(s) });
export const h2 = (s) => ({ h: `<h2 class="h2" style="${T({ margin: '0 0 14px', 'font-family': DISP, 'font-size': '21px', 'line-height': '26px', 'font-weight': 800, 'letter-spacing': '-0.4px', color: C.ink })}">${s}</h2>`, t: plain(s) });
export const p = (s) => ({ h: `<p class="p" style="${T({ margin: '0 0 22px', 'font-family': TEXT, 'font-size': '16px', 'line-height': '26px', color: C.ink2 })}">${s}</p>`, t: plain(s) });
export const small = (s) => ({ h: `<p class="sm" style="${T({ margin: '0 0 10px', 'font-family': TEXT, 'font-size': '14px', 'line-height': '22px', color: C.ink3 })}">${s}</p>`, t: plain(s) });
export const link = (href, s) => `<a class="lk" href="${href}" target="_blank" style="${T({ color: C.ever7, 'font-weight': 700, 'text-decoration': 'underline' })}">${s}</a>`;
export const space = (px) => ({ h: `<div style="height:${px}px;line-height:${px}px;font-size:1px">&nbsp;</div>`, t: '' });
export const divider = () => ({ h: table(`<tr><td class="ln" style="height:1px;line-height:1px;font-size:1px;background-color:${C.line}">&nbsp;</td></tr>`, 'width="100%" style="margin:8px 0 26px"'), t: '' });

// ---- a button: the one thing to do. Pill, evergreen; "line" is the quieter second one. ----
function btnCell(href, label, kind) {
  const line = kind === 'line';
  return `<td class="${line ? 'bt2' : 'bt'}" align="center" bgcolor="${line ? C.white : C.ever}" style="${T({ 'border-radius': '999px', 'background-color': line ? C.white : C.ever, border: line ? `1.5px solid ${C.line2}` : `1.5px solid ${C.ever}`, 'mso-padding-alt': '15px 28px' })}">` +
    `<a class="${line ? 'bta2' : 'bta'}" href="${href}" target="_blank" style="${T({ display: 'inline-block', padding: '15px 28px', 'font-family': TEXT, 'font-size': '16px', 'line-height': '20px', 'font-weight': 700, color: line ? C.ever : C.white, 'text-decoration': 'none', 'border-radius': '999px', 'white-space': 'nowrap' })}">${label}</a></td>`;
}
// buttons([[href, label, kind?, textLabel?], ...]): side by side, stacked on a phone
export const buttons = (list) => ({
  h: table(`<tr>${list.map(([href, label, kind], i) => (i ? '<td class="bgap" width="10" style="width:10px;font-size:1px">&nbsp;</td>' : '') + `<td class="bwrap">${table(`<tr>${btnCell(href, label, kind)}</tr>`, 'class="btab"')}</td>`).join('')}</tr>`, 'class="brow" style="margin:4px 0 22px"'),
  t: list.map(([href, label, , tl]) => `${tl || plain(label)}: ${href}`).join('\n'),
});
export const button = (href, label, textLabel) => buttons([[href, label, '', textLabel]]);

// ---- numbered steps: a brass number in a circle, a short title, one line ----
export const steps = (list) => ({
  h: table(list.map(([title, text], i) => `<tr><td width="44" valign="top" style="width:44px;padding:0 0 16px">` +
    table(`<tr><td class="num" align="center" valign="middle" width="30" height="30" style="${T({ width: '30px', height: '30px', 'border-radius': '50%', 'background-color': C.brass1, 'font-family': TEXT, 'font-size': '14px', 'line-height': '30px', 'font-weight': 800, color: C.brass8, 'text-align': 'center' })}">${i + 1}</td></tr>`) +
    `</td><td valign="top" style="padding:3px 0 16px"><p class="st" style="${T({ margin: '0 0 2px', 'font-family': TEXT, 'font-size': '16px', 'line-height': '24px', 'font-weight': 700, color: C.ink })}">${title}</p>` +
    `<p class="p" style="${T({ margin: 0, 'font-family': TEXT, 'font-size': '15px', 'line-height': '23px', color: C.ink2 })}">${text}</p></td></tr>`).join(''), 'width="100%" style="margin:2px 0 14px"'),
  t: list.map(([title, text], i) => `${i + 1}. ${plain(title)}: ${plain(text)}`).join('\n'),
});

// ---- a message, the way the site shows it: the renter's on linen, your own on evergreen to the right ----
export const bubble = ({ who, meta, msg, mine }) => ({
  h: table(`<tr><td style="padding:0 0 8px"><p class="sm" style="${T({ margin: 0, 'font-family': TEXT, 'font-size': '13.5px', 'line-height': '20px', color: C.ink3, 'text-align': mine ? 'right' : 'left' })}"><b class="who" style="color:${C.ink};font-weight:700">${who}</b>${meta ? ` &middot; ${meta}` : ''}</p></td></tr>` +
    `<tr><td align="${mine ? 'right' : 'left'}">${table(`<tr><td class="${mine ? 'bm' : 'bb'}" bgcolor="${mine ? C.ever : C.linen}" style="${T({ padding: '15px 18px', 'border-radius': mine ? '20px 20px 6px 20px' : '20px 20px 20px 6px', 'background-color': mine ? C.ever : C.linen, 'font-family': TEXT, 'font-size': '16px', 'line-height': '25px', color: mine ? C.ivoryText : C.ink, 'white-space': 'pre-line' })}">${msg}</td></tr>`, 'style="max-width:88%"')}</td></tr>`, 'width="100%" style="margin:6px 0 24px"'),
  t: `${plain(who)}${meta ? ' · ' + plain(meta) : ''}:\n> ${plain(msg)}`,
});

// ---- facts in a row: label above, value below (a mobile number, a date) ----
export const facts = (list) => ({
  h: table(`<tr>${list.map(([label, value], i) => `<td valign="top" style="padding:${i ? '0 0 0 22px' : '0'}"><p class="sm" style="${T({ margin: '0 0 2px', 'font-family': TEXT, 'font-size': '13px', 'line-height': '18px', color: C.ink3 })}">${label}</p>` +
    `<p class="fv" style="${T({ margin: 0, 'font-family': TEXT, 'font-size': '16px', 'line-height': '22px', 'font-weight': 700, color: C.ink, 'white-space': 'nowrap' })}">${value}</p></td>`).join('')}</tr>`, 'style="margin:0 0 22px"'),
  t: list.map(([l, v]) => `${plain(l)}: ${plain(v)}`).join('\n'),
});

// ---- the Keeper's listing as a small card: its first photo, name, area, where it stands ----
export const listing = ({ photo, name, area, pill }) => ({
  h: table(`<tr><td class="lc" style="${T({ padding: '12px', border: `1px solid ${C.line}`, 'border-radius': '22px' })}">` + table(`<tr>` +
    `<td width="112" valign="top" style="width:112px"><img src="${photo}" width="112" height="84" alt="" style="${T({ display: 'block', width: '112px', height: '84px', 'border-radius': '16px 12px 17px 11px', 'object-fit': 'cover', 'background-color': C.linen, border: 0 })}"></td>` +
    `<td valign="middle" style="padding:0 4px 0 16px"><p class="st" style="${T({ margin: '0 0 3px', 'font-family': TEXT, 'font-size': '17px', 'line-height': '23px', 'font-weight': 700, color: C.ink })}">${name}</p>` +
    `<p class="sm" style="${T({ margin: '0 0 8px', 'font-family': TEXT, 'font-size': '14px', 'line-height': '20px', color: C.ink3 })}">${area}</p>` +
    table(`<tr><td class="pill" bgcolor="${C.brass1}" style="${T({ padding: '5px 11px', 'border-radius': '999px', 'background-color': C.brass1, 'font-family': TEXT, 'font-size': '12.5px', 'line-height': '16px', 'font-weight': 800, color: C.brass8 })}">${pill}</td></tr>`) +
    `</td></tr>`, 'width="100%"') + `</td></tr>`, 'width="100%" style="margin:6px 0 24px"'),
  t: `${plain(name)}\n${plain(area)}\n${plain(pill)}`,
});

// ---- a note from our team (a reviewer's note, a reason): straight, as everything about money, IDs and reports is ----
export const note = (label, text) => ({
  h: table(`<tr><td class="nt" bgcolor="${C.brass05}" style="${T({ padding: '16px 18px 17px', 'background-color': C.brass05, 'border-left': `3px solid ${C.brass}`, 'border-radius': '0 8px 8px 0' })}">` +
    `<p class="nl" style="${T({ margin: '0 0 6px', 'font-family': TEXT, 'font-size': '13px', 'line-height': '18px', 'font-weight': 800, color: C.brass7 })}">${label}</p>` +
    `<p class="nx" style="${T({ margin: 0, 'font-family': TEXT, 'font-size': '16px', 'line-height': '25px', color: C.ink, 'white-space': 'pre-line' })}">${text}</p></td></tr>`, 'width="100%" style="margin:4px 0 24px"'),
  t: `${plain(label)}:\n${plain(text)}`,
});

// ---- staying safe from scams: straight, ruled, no pictures ----
export const safe = (lines) => ({
  h: table(`<tr><td class="sf" style="${T({ padding: '16px 18px 6px', border: `1px solid ${C.line}`, 'border-radius': '8px' })}">` +
    `<p class="st" style="${T({ margin: '0 0 8px', 'font-family': TEXT, 'font-size': '15px', 'line-height': '22px', 'font-weight': 800, color: C.ink })}">Stay safe</p>` +
    lines.map((s) => table(`<tr><td width="18" valign="top" style="width:18px;font-family:${TEXT};font-size:15px;line-height:22px;color:${C.brass}">&bull;</td><td style="padding:0 0 10px;font-family:${TEXT};font-size:14.5px;line-height:22px;color:${C.ink2}" class="p">${s}</td></tr>`, 'width="100%"')).join('') +
    `</td></tr>`, 'width="100%" style="margin:6px 0 10px"'),
  t: 'Stay safe:\n' + lines.map((s) => `- ${plain(s)}`).join('\n'),
});

// ---- a small picture above the headline (the steps ring, the seal) ----
export const badge = (src, alt, w, h) => ({
  h: `<img class="bdg" src="${src}" width="${w}" height="${h}" alt="${alt}" style="${T({ display: 'block', width: w + 'px', height: h + 'px', border: 0, margin: '0 0 22px', 'font-family': TEXT, 'font-size': '14px', color: C.ink3 })}">`,
  t: '',
});

// ---- the sign-in code: big digits on a quiet box, live text so they copy in one tap ----
export const code = (s) => ({
  h: table(`<tr><td class="cd" align="center" bgcolor="#F3F1EC" style="${T({ padding: '22px 12px', 'background-color': '#F3F1EC', 'border-radius': '12px' })}">` +
    `<p class="cx" style="${T({ margin: 0, padding: '0 0 0 9px', 'font-family': SYS, 'font-size': '36px', 'line-height': '44px', 'font-weight': 700, 'letter-spacing': '9px', color: C.ink, 'font-variant-numeric': 'tabular-nums' })}">${s}</p></td></tr>`, 'width="100%" style="margin:0 0 22px"'),
  t: `    ${s}`,
});
export const sys = {
  h1: (s) => ({ h: `<h1 class="h1" style="${T({ margin: '26px 0 8px', 'font-family': SYS, 'font-size': '24px', 'line-height': '31px', 'font-weight': 700, 'letter-spacing': '-0.4px', color: C.ink })}">${s}</h1>`, t: plain(s) }),
  p: (s) => ({ h: `<p class="p" style="${T({ margin: '0 0 22px', 'font-family': SYS, 'font-size': '16px', 'line-height': '25px', color: C.ink2 })}">${s}</p>`, t: plain(s) }),
  small: (s) => ({ h: `<p class="sm" style="${T({ margin: '0 0 10px', 'font-family': SYS, 'font-size': '14px', 'line-height': '22px', color: C.ink3 })}">${s}</p>`, t: plain(s) }),
};
export { plain };
