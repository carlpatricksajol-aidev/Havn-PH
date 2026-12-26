/* ECStay — business pages in Tagalog (About, Help, Keeper standards, Contact), loaded right after pages.js.
 * app.js reads window.ECS_PAGES[name] each time it draws a page, so each translated page becomes a getter:
 * Tagalog when the site language is TL, the untouched English object otherwise.
 * Privacy Notice and Terms of Use stay in English (legal text); in TL they get one Tagalog line on top.
 * Keep the structure, classes, ids, data- attributes and links the same as in pages.js, and the facts identical. */
(function () {
  var P = window.ECS_PAGES;
  if (!P || !Object.defineProperty) return;
  function isTl() { return !!window.HAVN_I18N && HAVN_I18N.get() === 'tl'; }

  var TL = {

    about: {
      title: 'Tungkol sa ECStay',
      html: `
<div class="ab-top">
<div class="ab-lead">
<p class="ab-say">Ang ECStay ay website para maghanap ng mauupahan sa Davao City: boarding house, bedspace, shared room, sariling kwarto at studio.</p>
<p>Kadalasan, ang paghahanap ng kwarto ay pagtatanong-tanong at paglalakad mula gate hanggang gate. Sa ECStay, makikita mo na ang kwarto, ang presyo at ang eksaktong lugar bago ka pumunta.</p>
<p>Para ito sa mga estudyanteng kailangan ng matitirhan malapit sa school, sa mga batang manggagawa na nagsisimula pa lang sa lungsod, at sa mga may-aring nagpapatira sa kanila. Galing ang pangalan sa Explore, Come, Stay, at binibigkas ito na parang “easy stay”.</p>
<p class="ab-now"><strong>Nasaan na kami ngayon.</strong> Sample pa ang mga kwarto sa site ngayon. May stock photos ang mga ito, at bawat isa ay may tatak na "Sample". Ipinapakita nila ang magiging itsura ng listing habang idinadagdag namin ang mga totoong boarding house.</p>
</div>
<div class="ab-map" data-street-plan></div>
</div>

<section class="ab-vs" aria-labelledby="ab-vs-t">
<h2 id="ab-vs-t">Paghahanap ng kwarto: ang nakasanayan, at sa ECStay</h2>
<ul>
<li><span class="ab-old"><i data-duo="x-circle"></i><span><b>"PM is the key"</b>Lihim ang presyo hangga't hindi ka nagtatanong.</span></span><span class="ab-new"><i data-duo="check-circle"></i><span>May presyo ang bawat kwarto, pati ang kailangan para makalipat.</span></span></li>
<li><span class="ab-old"><i data-duo="x-circle"></i><span><b>Reservation fee sa hindi kakilala</b>Binabayaran sa mga Facebook group, para sa kwartong baka hindi totoo.</span></span><span class="ab-new"><i data-duo="check-circle"></i><span>Tinitingnan namin ang bawat listing bago ito lumabas, at hindi kailanman tumatanggap ng bayad ang ECStay.</span></span></li>
<li><span class="ab-old"><i data-duo="x-circle"></i><span><b>Isa-isang gate</b>Paglalakad para hanapin kung sino ang may bakante.</span></span><span class="ab-new"><i data-duo="check-circle"></i><span>Makikita mo ang lakad papunta sa school mo, sa totoong kalye, bago ka pumunta.</span></span></li>
<li><span class="ab-old"><i data-duo="x-circle"></i><span><b>Naghihintay sa post</b>Mga comment at mensaheng walang sagot.</span></span><span class="ab-new"><i data-duo="check-circle"></i><span>I-message mo mismo ang Keeper. Walang ahente, at walang bayad para magtanong.</span></span></li>
</ul>
</section>

<div class="ab-two">
<section>
<h2>Kung naghahanap ka ng kwarto</h2>
<ol class="ab-steps">
<li><span><b>Maghanap malapit sa lugar na kailangan mong puntahan.</b> Isang school (AdDU, UM, USeP, SPC, HCDC, DDC o UP Mindanao) o lugar tulad ng Gmall, SM Lanang, Abreeza o SPMC.</span></li>
<li><span><b>Paliitin ang pagpipilian.</b> Ayon sa budget, uri ng kwarto, sino ang puwedeng tumira, at kung ano ang mayroon sa kwarto: aircon, sariling CR, Wi-Fi.</span></li>
<li><span><b>Buksan ang isang kwarto.</b> Makikita ang mga litrato, buwanang presyo, magkano ang kailangan para makalipat, ang patakaran sa bahay at ang pin nito sa mapa. I-tap ang puso para ma-save ang mga gusto mo. Hindi kailangan ng account.</span></li>
<li><span><b>Tanungin ang Keeper.</b> Magpadala ng mensahe sa ECStay at pag-usapan kung kailan ka bibisita.</span></li>
<li><span><b>Tingnan muna ang kwarto, saka magbayad nang direkta sa Keeper.</b> Libre ang ECStay para sa mga renter.</span></li>
</ol>
<p><a href="/rooms">Tingnan lahat ng kwarto</a></p>
</section>
<section>
<h2>Kung may paupahan kang kwarto</h2>
<ol class="ab-steps">
<li><span><b>Mag-sign in.</b> Gamit ang Google, o gamit ang code na ipapadala namin sa email mo.</span></li>
<li><span><b>Idagdag ang lugar mo.</b> Ang pin nito sa mapa, mga uri ng kwarto at buwanang presyo, advance at deposit, sino ang puwedeng tumira, amenities, patakaran sa bahay at mga litrato.</span></li>
<li><span><b>Susuriin namin ito.</b> Sinusuri ang bawat listing bago ito lumabas.</span></li>
<li><span><b>Susulatan ka ng mga renter.</b> Matatanggap mo ang bawat mensahe sa email at sa Home ng Keeper mo.</span></li>
</ol>
<p><strong>Keeper</strong> ang tawag namin sa mga may-ari at tagapamahala na naglilista ng lugar nila sa ECStay: sila ang nag-aalaga ng bahay at may hawak ng susi. Simple lang ang linya namin para sa kanila: buksan ang pinto mo.</p>
<p><a href="/list">Maging Keeper</a></p>
</section>
</div>

<h2>Ang pangako namin</h2>
<dl class="ab-pledge">
<div><dt><i data-duo="map-pin"></i>Totoong litrato at eksaktong lokasyon</dt><dd>Kapag live na ang mga totoong listing, ipapakita ng bawat isa ang mismong mga kwarto at ang totoong lugar sa mapa.</dd></div>
<div><dt><i data-duo="seal-check"></i>Sinusuri namin ang bawat listing</dt><dd>Sinusuri ang bawat isa ayon sa aming <a href="/listing-standards">pamantayan sa listing</a> bago ito lumabas.</dd></div>
<div><dt><i data-duo="hand-coins"></i>Hindi kami tumatanggap ng bayad</dt><dd>Direkta kang magbabayad sa Keeper, at pagkatapos mo lang makita ang kwarto. Hindi kailanman hihingi ng bayad ang ECStay sa email o chat.</dd></div>
</dl>

<div class="ab-meet ab-meet-kw"><div><h2>Kilalanin si <span class="k3w" data-kw="sit" data-kw-h="4.2" data-kw-lines="I'm Kapi. I'll help you find a room.|Tip: visit the room before you pay.">Kapi</span></h2>
<p>Si Kapi ang kapibara, suot ang evergreen niyang bandana, ang concierge namin. Makikita mo siya sa buong site, tumutulong sa paghahanap mo ng kwarto.</p></div></div>
<p>May tanong? Tingnan ang <a href="/help">Tulong</a> o <a href="/contact">sumulat sa amin</a>.</p>
`,
    },

    help: {
      title: 'Tulong',
      html: `
<section>
<h2>Para sa mga renter</h2>
<details><summary>Paano ako maghahanap ng kwarto?</summary>
<p>I-type sa search box ang school, mall, ospital, opisina o lugar, tulad ng AdDU, UM, Gmall, SM Lanang o SPMC. Lalabas ang mga kwarto sa listahan at sa mapa. Mag-filter ayon sa budget, uri ng kwarto, sino ang puwedeng tumira at amenities tulad ng aircon, sariling CR at Wi-Fi. Makikita sa bawat kwarto kung gaano ito kalayo sa pinakamalapit na school o lugar.</p>
</details>
<details><summary>Paano gumagana ang mga naka-save na kwarto?</summary>
<p>I-tap ang puso sa kwarto para i-save ito. Hindi kailangan ng account. Makikita mo ulit ang mga ito sa Naka-save: sa bar sa ibaba kapag phone, sa itaas ng page kapag computer (nasa menu ng Account kapag naka-sign in ka). Sa browser mo sa device na ito naka-save ang mga kwarto: hindi sila lalabas sa iba mong device, at mawawala sila kapag binura mo ang data ng browser mo.</p>
</details>
<details><summary>Paano ko makokontak ang Keeper?</summary>
<p>Buksan ang kwarto at i-tap ang Kontakin ang Keeper. Ilagay ang pangalan mo, mobile number, email mo kung gusto mo, buwan ng paglipat at maikling mensahe. Matatanggap ito ng Keeper sa email at sa dashboard niya, at direkta ka niyang sasagutin.</p>
</details>
<details><summary>Ano ang ibig sabihin ng "Sample"?</summary>
<p>Ang mga kwartong may tatak na Sample ay halimbawa lang na may stock photos, ipinapakita habang idinadagdag namin ang mga totoong boarding house. Hindi sila paupahan. Kapag nagtanong ka tungkol sa isa, sa ECStay team mapupunta ang mensahe mo, at maituturo ka nila sa mga totoong kwartong katulad nito.</p>
</details>
<details><summary>Na-verify ba ang mga kwarto?</summary>
<p>Sinusuri namin ang bawat listing bago ito lumabas. Tinitingnan namin ang mga litrato, presyo, lokasyon at detalye ayon sa aming <a href="/listing-standards">pamantayan sa listing</a>. Ang sinusuri namin ay ang ipinapadala sa amin ng Keeper. Hindi nito napapalitan ang sarili mong pagbisita, kaya laging tingnan muna ang kwarto bago ka magbayad.</p>
<p>Mas higit pa ang mga kwartong may <strong>Verified Keeper</strong> mark: na-check namin ang government ID ng Keeper. Makikita sa page ng kwarto ang petsa ng check na iyon.</p>
</details>
<details><summary>Paano ako magbabayad?</summary>
<p>Direkta kang magbabayad sa Keeper, at pagkatapos mo lang makita ang kwarto. Hindi tumatanggap ng bayad ang ECStay, at hindi ito kailanman hihingi ng bayad sa email o chat. Pagkasunduan muna ninyo ang upa, advance, deposit at bills, at humingi ng resibo.</p>
</details>
</section>

<section>
<h2>Para sa mga Keeper</h2>
<details><summary>Paano ako gagawa ng account?</summary>
<p>I-tap ang Maging Keeper. Mag-sign in gamit ang Google, o i-type ang email mo at padadalhan ka namin ng 6-digit na code. Nagagawa ang account mo sa unang beses na mag-sign in ka.</p>
</details>
<details><summary>Paano ang pag-sign in gamit ang code?</summary>
<p>Mag-e-email kami sa iyo ng 6-digit na code. Ilagay ito sa site at pasok ka na, walang password na kailangang tandaan. Kung hindi ito dumating sa loob ng ilang minuto, tingnan ang spam folder mo, tapos humingi ng bago. Isang beses lang magagamit ang bawat code, at sa maikling panahon lang. Huwag itong ibigay kahit kanino, kahit sa nagsasabing taga-ECStay siya.</p>
</details>
<details><summary>Paano ko idadagdag ang boarding house ko?</summary>
<p>Sa dashboard mo, ilagay ang pangalan ng lugar mo, ang pin ng lokasyon nito, mga uri ng kwarto at buwanang presyo, ang deposit at advance, sino ang puwedeng tumira, amenities, patakaran sa bahay, mga litrato at mobile number na puwedeng kontakin. Ilagay ang pin sa mismong gusali. Nasa aming <a href="/listing-standards">pamantayan sa listing</a> kung ano ang sinusuri namin.</p>
</details>
<details><summary>Gaano katagal ang pagsusuri?</summary>
<p>Sinusuri namin ang bawat listing bago ito lumabas, at mag-e-email kami kapag live na ito o kung may kailangang baguhin. Gawin ang pagbabago sa dashboard mo at titingnan namin ulit.</p>
</details>
<details><summary>Paano ko makukuha ang Verified Keeper mark?</summary>
<p>Mula sa Keeper home mo, ipadala ang litrato ng isang government ID (harap at likod) at litrato mo na hawak ito. Iche-check namin ito sa loob ng 2 araw at ie-email ka namin. Ang team lang namin ang makakabukas ng mga litrato, at buburahin namin ito pagkasagot namin. Isang beses mo lang ipapadala ang ID mo: lalabas na ang mark sa bawat listing mo habang naka-Verified o Premium plan ito.</p>
</details>
<details><summary>Puwede ko bang i-edit o i-pause ang listing ko?</summary>
<p>Oo, sa dashboard mo. Panatilihing updated ang presyo at kung may bakante, at i-pause ang listing kapag puno ka na. Ang malalaking pagbabago, tulad ng bagong lokasyon o bagong litrato, ay puwedeng suriin ulit bago lumabas.</p>
</details>
<details><summary>Tips para sa magandang litrato</summary>
<ul>
<li>Kumuha ng litrato habang maliwanag, bukas ang kurtina, at pagkatapos magligpit.</li>
<li>Hawakan ang phone nang pahiga (landscape).</li>
<li>Ipakita ang bawat uri ng kwarto, ang CR, ang mga shared na lugar at ang labas ng bahay.</li>
<li>Iwasan ang makakapal na filter. Nagtitiwala ang mga renter sa litratong tugma sa makikita nila pagbisita.</li>
<li>Huwag isama ang mga tao, pangalan, ID at plate number.</li>
</ul>
</details>
</section>

<section>
<h2>Ang account at privacy mo</h2>
<details><summary>Paano ko buburahin ang account o data ko?</summary>
<p>Sumulat sa amin sa <a href="/contact">contact form</a> at sabihin kung ano ang gusto mong ipabura. Baka hilingin naming kumpirmahin mong ikaw nga iyon. Natatanggal ang mga listing ng Keeper kapag nabura ang account. Nasa aming <a href="/privacy">Abiso sa Privacy</a> kung ano ang itinatago namin at gaano katagal.</p>
</details>
</section>

<section id="stay-safe">
<h2>Mag-ingat</h2>
<p>Ang karaniwang scam ay reservation fee para sa kwartong hindi totoo. Tatlong hakbang, sa pagkakasunod na nangyayari ang mga ito, ang naglalayo sa iyo rito.</p>
<ol class="ab-steps ss-steps">
<li><span><b>Sinusuri namin ang listing.</b> Bago lumabas ang isang lugar, tinitingnan namin ang mga litrato nito, ang presyo kasama ang babayaran sa paglipat, at ang pin nito sa mapa, ayon sa aming <a href="/listing-standards">pamantayan sa listing</a>. Hindi pagbisita ang pagsusuri namin.</span></li>
<li><span><b>Bumisita ka muna.</b> Magtanong sa Keeper kung kailan ka puwedeng pumunta. I-check ang kwarto, ang CR, ang tubig at ang mga kandado, at kung tugma ang lugar sa pin at sa mga litrato. Magsama ng kaibigan, at sabihin sa iba kung saan ka pupunta.</span></li>
<li><span><b>Saka ka magbayad.</b> Direktang magbayad sa Keeper, pagkatapos lang ng pagbisita mo. Huwag kailanman magbayad ng reservation fee sa taong hindi mo pa nakakaharap nang personal, kahit gaano ka pa nila madaliin. Ipasulat ang upa, advance, deposit at bayarin, at humingi ng resibo sa bawat bayad.</span></li>
</ol>
<p class="ss-report"><strong>May kakaiba ba?</strong> I-report ang listing, o sinumang nagsasabing magbayad ka sa ECStay, sa <a href="/contact">contact form</a>. Hindi kailanman tumatanggap ng bayad ang ECStay.</p>
</section>
`,
    },

    'listing-standards': {
      title: 'Pamantayan para sa Keeper',
      html: `
<p>Sinusuri namin ang bawat listing sa ECStay bago ito lumabas. Ang mga pamantayang ito ang tinitingnan namin. Tinutulungan nito ang mga renter na magtiwala sa nakikita nila, at hindi natatabunan ng mga pekeng post ang mga tapat na Keeper.</p>

<h2>Dapat mayroon ang bawat listing</h2>
<ul>
<li><strong>Totoo at bagong litrato ng mismong mga kwarto</strong>, kuha sa mismong lugar at ipinapakita ang itsura ng mga kwarto ngayon. Isama ang kwarto o kamang inaalok mo, ang CR at ang labas ng bahay. Bawal ang stock photos, bawal ang litrato ng ibang lugar, at bawal ang edit na nagtatago ng sira o nagpapamukhang mas malaki ang kwarto.</li>
<li><strong>Tapat na buwanang presyo.</strong> Kung kada kama o kada tao ito, sabihin.</li>
<li><strong>Lahat ng babayaran sa simula:</strong> ang advance, ang deposit at anumang iba pang bayad ng renter para makalipat.</li>
<li><strong>Paano ang bills.</strong> Kung kasama na sa upa ang tubig at kuryente, naka-sub-meter o hati-hati, at kung sarili o shared ang CR. Kung may oras lang ang tubig o iniimbak ito, sabihin.</li>
<li><strong>Ang eksaktong lokasyon.</strong> Nasa mismong gusali ang pin, hindi sa kanto ng kalye o sa pinakamalapit na school.</li>
<li><strong>Sino ang puwedeng tumira:</strong> babae lang, lalaki lang o babae at lalaki.</li>
<li><strong>Ang patakaran sa bahay</strong>, tulad ng curfew, bisita at pagluluto.</li>
<li><strong>Mobile number na sinasagot mo.</strong></li>
</ul>

<h2>Pangunahing kaligtasan</h2>
<ul>
<li>May gumaganang kandado ang mga pinto ng kwarto at ang main door.</li>
<li>Walang nakaharang sa mga fire exit, pasilyo at hagdan.</li>
<li>Kung may fire extinguisher ka, ilagay ito sa madaling abutin, siguraduhing gumagana, at banggitin sa listing mo.</li>
<li>Maging tapat tungkol sa CR, sa supply ng tubig at kung paano sinisingil ang kuryente. Ito ang pinakamadalas itanong ng mga renter.</li>
</ul>

<h2>Ano ang bawal</h2>
<ul>
<li><strong>Pekeng listing</strong>, o mga kwartong wala naman talaga o hindi bakante.</li>
<li><strong>Paglista ng lugar na wala kang karapatang paupahan.</strong> Kung ikaw ang namamahala para sa may-ari, kailangan mo ang pahintulot ng may-ari.</li>
<li><strong>Dobleng listing.</strong> Isang listing lang kada boarding house, at nasa ilalim nito ang lahat ng uri ng kwarto.</li>
<li><strong>Presyong pang-akit lang o tagong bayarin</strong>, tulad ng mababang presyo na hindi tugma sa talagang sinisingil sa renter.</li>
<li><strong>Mga salitang may diskriminasyon.</strong> Puwede ang tirahang pambabae lang o panlalaki lang. Bawal ang pagtanggi sa tao, o ang pagsabi kung sino ang tanggap, batay sa relihiyon, lahi o etnisidad, probinsyang pinagmulan, kapansanan o katulad na dahilan.</li>
<li><strong>Paghingi ng bayad bago makita ng renter ang kwarto, nang personal o sa live na video call. Dapat may resibo ang anumang reservation fee.</strong> Ang pangako namin sa mga renter: direkta silang magbabayad sa Keeper, at pagkatapos lang nilang makita ito.</li>
</ul>

<h2>Kapag may listing na lumabag sa mga pamantayang ito</h2>
<p>Kung may makita kaming problema bago lumabas ang listing, sasabihin namin kung ano ang aayusin at susuriin namin ulit kapag nagawa mo na ang mga pagbabago.</p>
<p>Kapag lumabag sa mga pamantayang ito ang isang live na listing, hihingi kami ng pagbabago at puwede namin itong i-pause hanggang magawa ang mga iyon. Inaalis namin ang mga listing na peke, hindi ligtas o sadyang nakakalinlang, at puwede naming isara ang account na nasa likod nito. Kapag may nag-report ng listing, tinitingnan namin ito.</p>
<p>May napansin kang hindi tama? <a href="/contact">Sabihin sa amin</a>.</p>
`,
    },

    contact: {
      title: 'Kontakin kami',
      html: `
<p>Sumulat sa amin dito tungkol sa kahit anong may kinalaman sa ECStay. Binabasa namin ang bawat mensahe at sumasagot kami sa email. Gamitin ang form na ito para sa:</p>
<ul>
<li class="ct-t"><i data-duo="chat-circle-dots"></i><span>Mga tanong tungkol sa kwarto, listing o account mo</span></li>
<li class="ct-t"><i data-duo="flag"></i><span>Pag-report ng listing na mukhang mali o kahina-hinala</span></li>
<li class="ct-t"><i data-duo="lock-key"></i><span>Mga request tungkol sa privacy, tulad ng pagtingin, pagtatama o pagbura ng data mo</span></li>
<li class="ct-t"><i data-duo="storefront"></i><span>Partnership</span></li>
</ul>
<p class="ct-talk">Mas gusto mong makipag-usap? Tawagan o i-text kami sa <a href="tel:09955104274">0995 510 4274</a>, o i-message ang <a href="https://www.facebook.com/profile.php?id=61574262600669" rel="noopener">ECStay sa Facebook</a>. O mag-email sa <a href="mailto:admin@ecstay.ph">admin@ecstay.ph</a>.</p>
<p class="ct-safe">Pakiusap, huwag magpadala ng detalye ng bayad o litrato ng ID mo sa form na ito. Hindi kailanman hihingi ng bayad sa iyo ang ECStay.</p>
`,
    },

  };

  /* What the flows of 26 Dec 2026 change here, each once its part is switched on (the same list as at the end of pages.js). */
  (function () {
    var C = window.HAVN_CONFIG || {};
    function sw(on, page, from, to) { if (on && TL[page] && TL[page].html.indexOf(from) >= 0) TL[page].html = TL[page].html.replace(from, function () { return to; }); }
    sw(C.roomAlerts, 'help', 'Panatilihing updated ang presyo at kung may bakante, at i-pause ang listing kapag puno ka na.', 'Panatilihing updated ang presyo. Kapag may lumipat na, i-tap ang <strong>May kumuha ng kwarto</strong> sa Keeper home mo: kusang mawawala sa search ang punong lugar, at isang tap lang para ibalik ito kasama ang mga litrato at rating.');
    sw(C.roomAlerts, 'help', '<details><summary>Tips para sa magandang litrato</summary>', '<details><summary>Bakit ninyo tinanong kung bakante pa ang kwarto ko?</summary>\n<p>Para hindi na sumulat ang mga renter tungkol sa kwartong may nakatira na. Kapag 14 araw ka nang walang sinasabi, mag-e-email kami, at isa pa pagkalipas ng isang linggo. Kapag wala pa ring sagot sa sumunod na linggo, itatago muna namin ang lugar sa search. Walang mabubura: i-tap ang "May bakante na" sa Keeper home mo at babalik ito.</p>\n</details>\n<details><summary>Tips para sa magandang litrato</summary>');
    sw(C.roomAlerts, 'help', '<details><summary>Paano ako magbabayad?</summary>', '<details><summary>Paano kung puno na ang lugar?</summary>\n<p>Mawawala ito sa listahan at sa mapa hanggang may bakante. Kung na-save mo ito, buksan mula sa Naka-save at i-tap ang <strong>Sabihan ako kapag bakante</strong>. Isang beses ka naming ie-email.</p>\n</details>\n<details><summary>Paano ako magbabayad?</summary>');
    sw(C.safeMessages, 'help', 'Ilagay ang pangalan mo, mobile number, email mo kung gusto mo, buwan ng paglipat at maikling mensahe. Matatanggap ito ng Keeper sa email at sa dashboard niya, at direkta ka niyang sasagutin.', 'Mag-sign in muna gamit ang Google o code na ie-email namin: iniiwas nito ang mga Keeper sa mga birong mensahe. Saka isulat ang mensahe mo, kasama ang pangalan mo, mobile number at buwan ng paglipat. Matatanggap ito ng Keeper sa email at sa dashboard niya, at lalabas ang sagot niya sa Messages mo.');
    sw(C.safeMessages, 'help', '<details><summary>Tips para sa magandang litrato</summary>', '<details><summary>Paano kung bastos o hindi seryoso ang renter?</summary>\n<p>Hindi mo kailangang sumagot. Buksan ang mensahe at i-tap ang <strong>I-block</strong>: hindi ka na niya makokontak, hindi namin ito sasabihin sa kanya, at hindi ito mababawas sa libreng sagot mo. I-tap ang <strong>I-report</strong> para sabihin sa amin kung bakit. Kapag tatlong Keeper ang nag-block sa iisang tao, ipo-pause ang mga mensahe niya hanggang matingnan ng team namin.</p>\n</details>\n<details><summary>Tips para sa magandang litrato</summary>');
    sw(C.replyEmail, 'help', 'at lalabas ang sagot niya sa Messages mo.', 'at lalabas ang sagot niya sa Messages mo. Ie-email ka namin kapag dumating ito.');
    sw(C.twoPhotos, 'help', 'Ang malalaking pagbabago, tulad ng bagong lokasyon o bagong litrato, ay puwedeng suriin ulit bago lumabas.', 'Ang malalaking pagbabago, tulad ng bagong lokasyon, ay sinusuri ulit bago lumabas. Sinusuri ang mga bagong litrato habang nasa search pa rin ang lugar mo.');
    sw(C.twoPhotos, 'help', '<li>Ipakita ang bawat uri ng kwarto,', '<li>Magsimula sa dalawa, ang kwarto at ang CR. Mas mataas ang lugar na may limang litrato kaysa sa mas kaunti.</li>\n<li>Wala ka sa bahay? Sa hakbang na Litrato, magpadala ng link sa naroon. Kukuha siya ng litrato nang walang account, at ikaw muna ang makakakita.</li>\n<li>Ipakita ang bawat uri ng kwarto,');
    sw(C.twoPhotos, 'listing-standards', 'Isama ang kwarto o kamang inaalok mo, ang CR at ang labas ng bahay.', 'Isama ang kwarto o kamang inaalok mo at ang CR; idagdag ang kama, kusina at labas ng bahay kapag kaya na.');
  })();

  /* The translated pages: Tagalog in TL, the English object from pages.js (untouched) otherwise.
     The description (search engines, link previews) stays the English one. */
  Object.keys(TL).forEach(function (name) {
    var en = P[name], tl = TL[name];
    if (!en) return;
    tl.description = en.description;
    Object.defineProperty(P, name, { configurable: true, enumerable: true, get: function () { return isTl() ? tl : en; } });
  });

  /* The legal pages stay in English. In TL: the name the footer link uses, one Tagalog line on top, and the
     English text marked as English for screen readers. */
  var NOTE = '<p class="doc-lang-note">Nasa English ang page na ito. Kung may tanong ka, sumulat sa amin sa page na <a href="/contact">Kontakin kami</a>.</p>';
  ['privacy', 'terms'].forEach(function (name) {
    var en = P[name];
    if (!en) return;
    var tl = null;
    Object.defineProperty(P, name, { configurable: true, enumerable: true, get: function () {
      if (!isTl()) return en;
      if (!tl) tl = { title: window.t ? t(en.title) : en.title, description: en.description, html: '\n' + NOTE + '\n<div lang="en">' + en.html + '</div>\n' };
      return tl;
    } });
  });

  /* Text written straight into index.html (the skip link, the bottom bar's name for screen readers):
     data-i18n="English" sets the text, data-i18n-aria-label="English" sets the aria-label.
     Runs on load and every time the language is set. */
  function applyStatic() {
    if (!window.t) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria-label]'), function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label'))); });
  }
  if (window.HAVN_I18N && !HAVN_I18N._static) {
    var set = HAVN_I18N.set;
    HAVN_I18N.set = function (l) { var r = set.apply(HAVN_I18N, arguments); applyStatic(); return r; };
    HAVN_I18N._static = true;
  }
  applyStatic();
})();
