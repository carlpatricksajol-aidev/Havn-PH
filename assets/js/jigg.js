/* ECStay: icons that move and make a sound (Carl, 2 Dec 2026: "icons that has motion and has sounds ... I like this
 * kind of icons in my website"). They are Jiggicons (jiggicons.com, by Adrian Abelarde): the runtime is MIT, and the
 * free icons may be used in sites without credit. They load from the npm package on jsDelivr, pinned, and only the
 * ones used here; nothing of theirs is copied into this repository (it is public, and their terms keep icons out of
 * public repositories).
 *
 * Where they are used: on things a person presses (the save heart, Contact, Call and Text, the bottom bar). A label
 * stays still. Motion rests for people who ask for reduced motion (the runtime checks). Sound is quiet, starts only
 * after the first tap or key press (a browser rule), and the footer has one switch that turns it off for this browser.
 * If this file cannot load, every place keeps its plain icon (ui.js H.jg draws one beside each moving one). */
import { define, register } from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/src/element.js';
import { setVolume } from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/src/index.js';
import heart from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/heart.js';
import message from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/message.js';
import phone from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/phone.js';
import home from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/home.js';
import map from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/map.js';
import star from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/star.js';
import send from 'https://cdn.jsdelivr.net/npm/jiggicons@0.1.3/icons/send.js';

var VOLUME = 0.55;   // quiet foley, under a phone's media volume
function soundOn() { try { return localStorage.getItem('ecs-sound') !== '0'; } catch (e) { return true; } }
function apply() { setVolume(soundOn() ? VOLUME : 0); }

register(heart, message, phone, home, map, star, send);
define();
apply();
document.documentElement.classList.add('jg-on');

window.ECSJigg = {
  soundOn: soundOn,
  setSound: function (on) {
    try { localStorage.setItem('ecs-sound', on ? '1' : '0'); } catch (e) {}
    apply();
    document.dispatchEvent(new CustomEvent('ecs:sound'));
  },
};
document.dispatchEvent(new CustomEvent('ecs:jigg'));
