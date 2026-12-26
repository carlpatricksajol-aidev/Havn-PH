import { arrival, keeperArrival, access } from './account.mjs';
// ECStay emails: every email, in words and pieces (src/blocks.mjs). Short: one thing happened, one thing to do.
// `data` lists the placeholders supabase/functions/notify sends for it (besides site_url); build.mjs refuses an email
// that uses one notify does not send. `art` is the painted picture at the top of the card (assets/email, drawn by
// emails/art.mjs from the site's own scene); Kapi is in it only for good news (welcome, live), never next to money,
// an ID, a review note or a scam warning.

import { h1, h2, p, small, link, buttons, button, steps, bubble, facts, listing, note, safe, badge, divider, code, sys } from './blocks.mjs';

const A = '{{site_url}}/assets/email/';

export const EMAILS = {
  'sign-in-code': {
    data: ['code'],
    subject: '{{code}} is your ECStay sign-in code',
    preheader: 'It works once, for 10 minutes.',
    reason: 'You got this email because this address was typed on the ECStay sign-in page.',
    layout: 'access',
    body: [access],
  },

  welcome: {
    data: ['name', 'unsubscribe_url'],
    marketing: true,
    subject: 'Welcome to ECStay, {{name}}',
    preheader: 'Your place, in front of students and young workers in Davao. Here’s how it works.',
    reason: 'You got this email because you made an ECStay account to list a place.',
    layout: 'arrival',
    body: [keeperArrival],
  },

  'welcome-renter': {
    data: ['name', 'unsubscribe_url'],
    subject: 'Welcome to ECStay, {{name}}',
    preheader: 'Compare rent, check walking times and plan your first visit.',
    reason: 'You got this email because you made an ECStay account.',
    layout: 'arrival',
    body: [arrival],
  },

  'listing-submitted': {
    data: ['name', 'listing_name', 'area', 'price', 'photo_url'],
    subject: 'We got your listing: {{listing_name}}',
    preheader: 'We check it within 1 day and email you.',
    reason: 'You got this email because you sent a listing to ECStay.',
    body: [
      h1('We’re checking your listing'),
      p('Thanks, {{name}}. Here’s what you sent:'),
      listing({ photo: '{{photo_url}}', name: '{{listing_name}}', area: '{{area}}', pill: 'In review' }),
      p('We check every listing within 1 day. We’ll email you when it’s live, or if something needs&nbsp;changing.'),
      button('{{site_url}}/host?tab=listings', 'See your listings'),
    ],
  },

  'listing-live': {
    data: ['name', 'listing_name', 'listing_url'],
    subject: '{{listing_name}} is live on ECStay',
    preheader: 'Renters can find it now. When one writes, we email you.',
    reason: 'You got this email because you list a place on ECStay.',
    art: { src: A + 'live.jpg', alt: 'Kapi the capybara waving, with confetti', bg: '#E9F0E6' },
    body: [
      h1('{{listing_name}} is&nbsp;live'),
      p('Good news, {{name}}. Renters can find it in search now. When one writes, we email&nbsp;you.'),
      button('{{listing_url}}', 'See it as renters do &rarr;', 'See it as renters do'),
      divider(),
      h2('Hear from more renters'),
      steps([
        ['Show it in good light', 'Bright photos of the room, the bed, the CR and the entrance.'],
        ['Keep it up to date', 'Change your listing when a room or bed fills up.'],
        ['Answer soon', 'Renters write to a few places at once. A quick answer wins.'],
      ]),
    ],
  },

  'listing-needs-changes': {
    data: ['name', 'listing_name', 'review_note', 'edit_url'],
    subject: 'A few changes before {{listing_name}} goes live',
    preheader: 'Our reviewer left a note. Fix it and we’ll look again.',
    reason: 'You got this email because you sent a listing to ECStay.',
    body: [
      h1('A few changes first'),
      p('Hi {{name}}, {{listing_name}} is almost ready. Our reviewer left a&nbsp;note:'),
      note('From our reviewer', '{{review_note}}'),
      button('{{edit_url}}', 'Update your listing'),
      small('Send it again and we’ll check it within 1&nbsp;day.'),
    ],
  },

  'finish-your-listing': {
    data: ['name', 'steps_done', 'edit_url', 'unsubscribe_url'],
    marketing: true,
    subject: 'Your listing is almost ready',
    preheader: '{{steps_done}} of 6 steps done. It’s saved where you left it.',
    reason: 'You got this email because you started a listing on ECStay.',
    body: [
      badge(A + 'steps-{{steps_done}}.png', '{{steps_done}} of 6 steps done', 88, 88),
      h1('{{steps_done}} of 6 steps done'),
      p('Hi {{name}}, your place is saved where you left it. Renters can’t see it until you finish and send it&nbsp;to&nbsp;us.'),
      button('{{edit_url}}', 'Continue your listing &rarr;', 'Continue your listing'),
      small('We check every listing within 1 day of getting&nbsp;it.'),
    ],
  },

  'new-inquiry': {
    data: ['listing_name', 'renter_name', 'renter_mobile', 'move_in', 'message', 'sms_url', 'tel_url', 'inbox_url'],
    subject: '{{renter_name}} asked about {{listing_name}}',
    preheader: 'Moving in: {{move_in}}. Text or call them back.',
    reason: 'You got this email because you list a place on ECStay.',
    body: [
      h1('{{renter_name}} wrote to&nbsp;you'),
      p('About {{listing_name}}.'),
      bubble({ who: '{{renter_name}}', meta: 'moving in: {{move_in}}', msg: '{{message}}' }),
      facts([['Mobile', '{{renter_mobile}}']]),
      buttons([['{{sms_url}}', 'Text back', '', 'Text back'], ['{{tel_url}}', 'Call', 'line', 'Call']]),
      small('Or ' + link('{{inbox_url}}', 'answer in your ECStay inbox') + '.'),
      divider(),
      small('Please don’t ask for any payment before they’ve seen the room, in person or on a video&nbsp;call.'),
    ],
  },

  'new-inquiry-free': {
    data: ['listing_name', 'renter_name', 'move_in', 'message', 'inbox_url'],
    subject: '{{renter_name}} asked about {{listing_name}}',
    preheader: 'Moving in: {{move_in}}. Answer them in your ECStay inbox.',
    reason: 'You got this email because you list a place on ECStay.',
    body: [
      h1('{{renter_name}} wrote to&nbsp;you'),
      p('About {{listing_name}}.'),
      bubble({ who: '{{renter_name}}', meta: 'moving in: {{move_in}}', msg: '{{message}}' }),
      button('{{inbox_url}}', 'Answer in your inbox &rarr;', 'Answer in your inbox'),
      small('Their mobile number shows in your inbox once you&nbsp;answer.'),
      divider(),
      small('Please don’t ask for any payment before they’ve seen the room, in person or on a video&nbsp;call.'),
    ],
  },

  // To the renter, when a Keeper (or the team) answers (26 Dec 2026)
  'new-reply': {
    data: ['name', 'keeper', 'listing_name', 'message', 'inbox_url'],
    subject: '{{keeper}} answered you about {{listing_name}}',
    preheader: 'Read it and answer in your ECStay messages.',
    reason: 'You got this email because you wrote to a Keeper on ECStay.',
    body: [
      h1('{{keeper}} answered&nbsp;you'),
      p('Hi {{name}}, about {{listing_name}}:'),
      bubble({ who: '{{keeper}}', msg: '{{message}}' }),
      button('{{inbox_url}}', 'Answer in ECStay'),
      small('Please answer there. A reply to this email doesn’t reach the&nbsp;Keeper.'),
      safe(['See the room before you pay anything.', 'Never pay a reservation fee to someone you haven’t met, by GCash or bank transfer.', 'ECStay never asks you for&nbsp;payment.']),
    ],
  },

  'inquiry-sent': {
    data: ['listing_name', 'renter_name', 'renter_mobile', 'move_in', 'message', 'sms_url', 'tel_url', 'inbox_url', 'near', 'search_url'],
    subject: 'Your message to {{listing_name}} was sent',
    preheader: 'The Keeper’s answer comes to your ECStay messages.',
    reason: 'You got this email because you wrote to a Keeper on ECStay.',
    body: [
      h1('Sent to {{listing_name}}'),
      bubble({ who: 'You', meta: 'moving in: {{move_in}}', msg: '{{message}}', mine: true }),
      p('The Keeper can answer in your ECStay messages, or text or call you on {{renter_mobile}}. We email you when they answer. Writing to a few places at once is&nbsp;fine.'),
      buttons([['{{inbox_url}}', 'Your messages', '', 'Your messages'], ['{{search_url}}', 'More rooms near {{near}}', 'line', 'More rooms near {{near}}']]),
      safe(['See the room before you pay anything.', 'Never pay a reservation fee to someone you haven’t met, by GCash or bank transfer.', 'ECStay never asks you for&nbsp;payment.']),
    ],
  },

  // "Still free?" (26 Dec 2026): 14 days after a Keeper last told us, and once more a week later. The page behind the
  // buttons asks for one tap more, so a mail program that opens links by itself never answers for them.
  'still-free': {
    data: ['name', 'listing_name', 'free_line', 'yes_url', 'full_url'],
    subject: 'Is {{listing_name}} still free?',
    preheader: 'Renters still see {{free_line}} free.',
    reason: 'You got this email because your place is on ECStay search.',
    body: [
      h1('Is your room still&nbsp;free?'),
      p('Hi {{name}}, renters still see {{free_line}} free at {{listing_name}}.'),
      buttons([['{{full_url}}', 'It’s full now', '', 'It’s full now'], ['{{yes_url}}', 'Yes, still free', 'line', 'Yes, still free']]),
      small('You don’t need to sign in. If we don’t hear from you after two emails, we hide the place from search until you tell us it’s&nbsp;free.'),
    ],
  },

  'place-hidden': {
    data: ['name', 'listing_name', 'yes_url'],
    subject: 'We hid {{listing_name}} for now',
    preheader: 'Bring it back any time, with the same photos and ratings.',
    reason: 'You got this email because your place was on ECStay search.',
    body: [
      h1('We hid your place for&nbsp;now'),
      p('Hi {{name}}, we asked twice if {{listing_name}} still has a free room and didn’t hear back, so renters can’t find it right&nbsp;now.'),
      p('Is a room free? Bring it back with the same photos and&nbsp;ratings.'),
      button('{{yes_url}}', 'Show my place again'),
    ],
  },

  'room-free': {
    data: ['listing_name', 'area', 'price', 'photo_url', 'listing_url'],
    subject: '{{listing_name}} has a room free again',
    preheader: 'You asked us to tell you. This is the only email we send about it.',
    reason: 'You got this email because you tapped “Tell me when it’s free” on ECStay.',
    body: [
      h1('A room is free&nbsp;again'),
      listing({ photo: '{{photo_url}}', name: '{{listing_name}}', area: '{{area}}', pill: 'From {{price}} a month' }),
      p('You asked us to tell you. Others may have asked too, so message the Keeper soon if you still want&nbsp;it.'),
      button('{{listing_url}}', 'See the room'),
      small('See the room before you pay anything. ECStay never asks you for&nbsp;payment.'),
    ],
  },

  'check-passed': {
    data: ['name', 'shows', 'extra', 'keeper_url'],
    subject: 'Your ID check passed',
    preheader: 'The Verified Keeper mark can show on your places now.',
    reason: 'You got this email because you sent your ID to ECStay.',
    body: [
      badge(A + 'seal.png', 'The Verified Keeper seal', 72, 72),
      h1('Your ID check&nbsp;passed'),
      p('Good news, {{name}}. {{shows}} {{extra}}'),
      button('{{keeper_url}}', 'Go to your Keeper home'),
      small('You don’t need to send it again. We deleted the photos you sent and keep only the type of ID and its last 4&nbsp;characters.'),
    ],
  },

  'check-failed': {
    data: ['name', 'reason', 'verify_url'],
    subject: 'We couldn’t finish your ID check',
    preheader: 'Here’s what to send again.',
    reason: 'You got this email because you sent your ID to ECStay.',
    body: [
      h1('We couldn’t finish your ID&nbsp;check'),
      p('Hi {{name}}, thanks for sending your ID. We couldn’t confirm it&nbsp;yet:'),
      note('From our team', '{{reason}}'),
      button('{{verify_url}}', 'Send it again'),
      small('We answer within 2 days. We deleted the photos you sent, and your listings stay as they&nbsp;are.'),
    ],
  },
};
