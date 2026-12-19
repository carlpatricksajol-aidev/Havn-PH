import { DISP, TEXT } from './blocks.mjs';

const ink='#113d34', muted='#415b50', site='{{site_url}}';
const table='role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%"';
const image=(file,width,alt='')=>`<img src="${site}/assets/email/${file}.png" alt="${alt}" width="${width}" style="display:block;width:${width}px;max-width:100%;height:auto;border:0;color:${ink};font:700 22px Arial,sans-serif">`;
const style=`
@media only screen and (max-width:520px){
 .wrap{padding:0!important}.panel{border-radius:0!important}
 .gutter{padding-left:22px!important;padding-right:22px!important}
 .hero{font-size:39px!important;line-height:42px!important;letter-spacing:-1.6px!important}
 .digits{font-size:35px!important;letter-spacing:5px!important;padding-left:5px!important}
 .peek img{width:112px!important}.key img{width:74px!important}
 .title{font-size:28px!important;line-height:32px!important}
}
@media(prefers-color-scheme:dark){
 .canvas{background:#102b25!important}
 .foot,.foot a{color:#cddee0!important}
 .paper{background:#172f2a!important}
 .paper p,.paper h1,.paper strong,.paper a{color:#f8f7ec!important}
 .paper .action{background:#ffda72!important;color:#113d34!important}
}`;
export function accountLayout(e,body,head,pre){
  const welcome=e.layout==='arrival', tint=welcome?'#ffda72':'#d7ede0';
  return head(e.subject,style)+`
<body class="canvas" style="margin:0;padding:0;background:#f4f3ed">
${pre(e.preheader)}
<table ${table} class="canvas" bgcolor="#f4f3ed"><tr><td class="wrap" align="center" style="padding:28px 12px">
<!--[if mso]><table width="560" role="presentation"><tr><td><![endif]-->
<table ${table} style="max-width:560px;font-family:${TEXT};color:${ink}">
<tr><td class="panel" bgcolor="${tint}" style="background-color:${tint};border-radius:28px">
<table ${table}>
${welcome?`<tr><td align="center" style="padding:26px 0 15px">${image('logo',124,'ECStay')}</td></tr>
<tr><td class="peek" align="center" style="font-size:0;line-height:0">${image('kapi-peek',142,'Kapi')}</td></tr>`:
`<tr><td class="gutter" style="padding:18px 38px 0"><table ${table}><tr>
<td valign="middle" style="padding-bottom:16px">${image('logo',124,'ECStay')}</td>
<td class="key" align="right" width="98">${image('kapi-keys',94)}</td></tr></table></td></tr>`}
<tr><td class="paper gutter" align="${welcome?'center':'left'}" bgcolor="#ffffff" style="background:#ffffff;border-radius:28px;padding:32px 40px 34px;font-family:${TEXT};color:${ink}">
${body}
</td></tr></table></td></tr>
<tr><td align="center" class="foot" style="padding:22px 20px 10px;font:13px/20px ${TEXT};color:#57695f">
<a href="${site}" style="color:#37554a;font-weight:bold">ECStay</a> &middot; Davao City, Philippines<br>${e.reason}${e.marketing?`<br>Don’t want tips and reminders? <a href="{{unsubscribe_url}}" style="color:#37554a">Turn them off</a>.`:''}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

const welcomeCard=({lead,href,cta,note,steps})=>`<h1 class="hero" style="margin:0;font:800 51px/54px ${DISP};letter-spacing:-2px;color:${ink}">Welcome to ECStay!</h1>
<p style="margin:18px 0 24px;font:17px/26px ${TEXT};color:${muted};overflow-wrap:anywhere">${lead}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td class="action" bgcolor="${ink}" style="border-radius:30px;mso-padding-alt:16px 30px">
<a class="action" href="${href}" style="display:inline-block;background:${ink};color:white;text-decoration:none;border-radius:30px;padding:16px 30px;font:700 17px/22px ${TEXT}">${cta} &nbsp;&rarr;</a>
</td></tr></table>${note?`
<p style="margin:14px 0 0;font:14px/21px ${TEXT};color:${muted}">${note}</p>`:''}
<table ${table} style="margin-top:28px"><tr><td align="left" style="border-top:1px solid #d4dfd7;padding-top:22px">
${steps.map(([title,copy],i)=>`<table ${table}><tr><td width="46" valign="top"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" width="32" height="32" bgcolor="#ffda72" style="border-radius:16px;font:700 16px ${DISP};color:${ink}">${i+1}</td></tr></table></td>
<td valign="top" style="padding-bottom:${i===2?0:17}px"><strong style="font:700 18px/23px ${DISP};color:${ink}">${title}</strong><p style="margin:3px 0 0;font:15px/21px ${TEXT};color:${muted}">${copy}</p></td></tr></table>`).join('')}
</td></tr></table>`;

// welcome-renter: a renter who just finished their details
export const arrival={
  h:welcomeCard({lead:'Hi {{name}}, I’m Kapi. Let’s find you a room in Davao close to your school or work.',href:`${site}/rooms`,cta:'Explore rooms',
    steps:[['Start with a landmark','Search for a campus, mall or workplace to see walking times.'],['Make a shortlist','Tap the heart to save rooms and compare move-in costs.'],['Arrange a visit','Message the Keeper directly. See the room before you pay.']]}),
  t:`Welcome to ECStay!

Hi {{name}}, I’m Kapi. Let’s find you a room in Davao close to your school or work.

Explore rooms: ${site}/rooms

1. Search for a campus, mall or workplace to see walking times.
2. Tap the heart to save rooms and compare move-in costs.
3. Message the Keeper directly. See the room before you pay.`
};

// welcome: a Keeper who just started their first listing
export const keeperArrival={
  h:welcomeCard({lead:'Hi {{name}}, I’m Kapi. Let’s get your place in front of students and young workers looking for a room in Davao.',href:`${site}/host`,cta:'Finish your listing',
    note:'Listing is free. Renters pay you directly, after they’ve seen the&nbsp;room.',
    steps:[['Finish your listing','Photos, room prices and the pin on your building. What you’ve typed is already&nbsp;saved.'],['We check it','Within 1 day, and we email you when it’s live.'],['Renters write to you','We email you each time. You answer from your ECStay&nbsp;inbox.']]}),
  t:`Welcome to ECStay!

Hi {{name}}, I’m Kapi. Let’s get your place in front of students and young workers looking for a room in Davao.

Finish your listing: ${site}/host

Listing is free. Renters pay you directly, after they’ve seen the room.

1. Finish your listing: Photos, room prices and the pin on your building. What you’ve typed is already saved.
2. We check it: Within 1 day, and we email you when it’s live.
3. Renters write to you: We email you each time. You answer from your ECStay inbox.`
};

export const access={
  h:`<h1 class="title" style="margin:0;color:${ink};font:800 36px/41px ${DISP};letter-spacing:-1px">Your sign-in code</h1>
<p style="margin:10px 0 22px;font:16px/24px ${TEXT};color:${muted}">Enter this code on ECStay to finish signing in.</p>
<table ${table}><tr><td align="center" bgcolor="#ffda72" style="border-radius:18px;background:#ffda72;padding:20px 0;color:${ink}">
<div class="digits" dir="ltr" style="font:700 45px/54px Arial,sans-serif;letter-spacing:9px;padding-left:9px;color:${ink};white-space:nowrap;user-select:all">{{code}}</div>
<div style="font:600 14px/22px ${TEXT};color:${ink};margin-top:4px">One use &middot; Expires in 10 minutes</div>
</td></tr></table>
<p style="margin:24px 0 0;color:${muted};font:15px/23px ${TEXT}"><strong style="color:${ink}">Keep this code private.</strong> ECStay will never ask you to share it by phone, text or chat.</p>
<p style="margin:12px 0 0;font:15px/23px ${TEXT};color:${muted}">Didn’t request a code? You can ignore this email.</p>`,
  t:`Your sign-in code

Enter this code on ECStay to finish signing in:

{{code}}

One use. Expires in 10 minutes.

Keep this code private. ECStay will never ask you to share it by phone, text or chat.

Didn’t request a code? You can ignore this email.`
};

