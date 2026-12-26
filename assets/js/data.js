/* Havn PH — site settings and listings.
 *
 * To add a real room: copy one listing below, give it a new id, set its exact
 * pin (lat/lng: right-click the spot in Google Maps and copy the two numbers),
 * put its photos in /assets/photos/ and list their names (without -640/-1200.webp).
 * Remove `sample: true` from real rooms. When no sample rooms are left, the
 * "sample listings" notice disappears by itself.
 */

window.HAVN_CONFIG = {
  siteUrl: 'https://www.ecstay.ph',
  // The ECStay Facebook page. messenger = its username or page ID, for m.me/<messenger> links.
  // (Never 'havnph': that name belongs to someone else's profile.)
  facebook: 'https://www.facebook.com/profile.php?id=61574262600669',
  messenger: '61574262600669',
  // Online payment for plans (PayMongo). false = an order goes to the team, who send the payment link by hand.
  payments: false,
  // Renter ratings (tenants the Keeper confirmed). The database part is in (migrations/20261205120100_ratings.sql,
  // 5 Dec). false = the site asks for no ratings and every room page says "No ratings yet". The demo always has them.
  ratings: true,
  // Keepers change how many beds or rooms are free without a new check (Keeper home, "Rooms free"). Turn on only
  // after supabase/pending/20261210120000_free_counts.sql is applied: until then the database still sends a live place
  // back to review on any change, and the Rooms free screen says so. The demo always has it.
  freeCounts: false,
  // The three flows of 26 Dec 2026 (Carl: "build it. finish everything"). Each one needs its database part first (in
  // supabase/pending, order in supabase/pending/README.md); until then the site works as before. The demo has them all.
  roomAlerts: false,    // "Tell me when it's free" on a full place, and the "Still free?" emails (20261226100000_room_taken.sql)
  safeMessages: false,  // sign in before messaging a Keeper, Block and Report (20261226110000_safe_messages.sql)
  twoPhotos: false,     // live with 2 photos, new photos without leaving search, photo requests and the photo link (20261226120000_two_photos.sql)
  // Number landlords can call or text, as you want it shown (e.g. '0917 123 4567').
  // Empty = the Call / Text buttons are hidden.
  phone: '0995 510 4274',
  // Email Keepers and renters can write to (e.g. 'hello@yourdomain.com'). Empty = no email link is shown.
  // Carl, 16 Dec 2026. The Contact page (pages.js, pages.tl.js) shows the same address.
  email: 'admin@ecstay.ph',
  // (The Keeper pop-up's form now saves to the database like the contact form, 16 Dec 2026; no Web3Forms key.)
  // Landlord accounts, listings, renter messages and emails (see supabase/README.md). Both empty = accounts are
  // off and the Keeper pop-up hands its details to Messenger. Add ?demo=1 to any address to try the whole flow.
  supabaseUrl: 'https://bbrigtzwdtpjfjylwqpm.supabase.co',      // e.g. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: 'sb_publishable_XtkfFJAYAuCmmmGR35v3dw_RyhfgDO5',
  // Set to true once Google sign-in is switched on in Supabase (Authentication > Providers > Google).
  // Set to true once sign-in by text is switched on (see supabase/README.md, "Sign-in by text").
  smsSignIn: false,
  googleSignIn: true,  // the project's public "anon" key (safe to publish; row-level security protects the data)
};

window.HAVN_SCHOOLS = [
  { id: 'addu', short: 'AdDU', name: 'Ateneo de Davao University', lat: 7.07181, lng: 125.61342 },
  { id: 'um', short: 'UM', name: 'University of Mindanao (Main)', lat: 7.06702, lng: 125.60950 },
  { id: 'um-matina', short: 'UM Matina', name: 'University of Mindanao (Matina)', lat: 7.06715, lng: 125.59493 },
  { id: 'usep', short: 'USeP', name: 'University of Southeastern Philippines', lat: 7.08577, lng: 125.61608 },
  { id: 'spc', short: 'SPC', name: 'San Pedro College', lat: 7.07799, lng: 125.61562, labelSide: 'left' },
  { id: 'hcdc', short: 'HCDC', name: 'Holy Cross of Davao College', lat: 7.07752, lng: 125.61643 },
  { id: 'ddc', short: 'DDC', name: 'Davao Doctors College', lat: 7.07190, lng: 125.60340 },
  { id: 'upmin', short: 'UP Min', name: 'UP Mindanao', lat: 7.08491, lng: 125.48581 },
];

/* Places people go every day (malls, hospitals, offices): rooms can be searched "near" these
 * just like schools. Pins from OpenStreetMap. kind: mall | hospital | work. */
window.HAVN_LANDMARKS = [
  { id: 'gmall', short: 'Gmall', name: 'Gaisano Mall of Davao', kind: 'mall', lat: 7.07763, lng: 125.61415 },
  { id: 'sm-lanang', short: 'SM Lanang', name: 'SM Lanang Premier', kind: 'mall', lat: 7.09897, lng: 125.63077 },
  { id: 'abreeza', short: 'Abreeza', name: 'Abreeza Mall and Business Park', kind: 'mall', lat: 7.09150, lng: 125.61200 },
  { id: 'nccc-vp', short: 'NCCC Mall VP', name: 'NCCC Mall VP (Victoria Plaza)', kind: 'mall', lat: 7.08662, lng: 125.61176 },
  { id: 'felcris', short: 'Felcris Centrale', name: 'Felcris Centrale, Quimpo Blvd', kind: 'mall', lat: 7.05949, lng: 125.60890 },
  { id: 'sm-ecoland', short: 'SM Ecoland', name: 'SM City Davao (Ecoland)', kind: 'mall', lat: 7.04875, lng: 125.58881 },
  { id: 'citygate', short: 'Gaisano Citygate', name: 'Gaisano Grand Citygate, Buhangin', kind: 'mall', lat: 7.11091, lng: 125.61265 },
  { id: 'spmc', short: 'SPMC', name: 'Southern Philippines Medical Center', kind: 'hospital', lat: 7.09978, lng: 125.61948 },
  { id: 'ddh', short: 'Davao Doctors', name: 'Davao Doctors Hospital', kind: 'hospital', lat: 7.07044, lng: 125.60441 },
  { id: 'cybergate', short: 'Robinsons Cybergate', name: 'Robinsons Cybergate Davao (offices)', kind: 'work', lat: 7.09957, lng: 125.62394 },
  { id: 'damosa', short: 'Damosa IT Park', name: 'Damosa IT Park, Lanang', kind: 'work', lat: 7.10411, lng: 125.63461 },
  { id: 'city-hall', short: 'City Hall', name: 'Davao City Hall', kind: 'work', lat: 7.06445, lng: 125.60772 },
];

window.HAVN_AREAS = ['Poblacion', 'Bajada', 'Obrero', 'Matina', 'Ma-a', 'Mintal', 'Buhangin'];

window.HAVN_ROOM_TYPES = ['Bedspace', 'Shared room', 'Private room', 'Studio'];

/* Amenity keys → label + icon (labels are translated in i18n.js). */
window.HAVN_AMENITIES = {
  wifi: { label: 'Wi-Fi', icon: 'wifi' },
  aircon: { label: 'Aircon', icon: 'snowflake' },
  fan: { label: 'Electric fan', icon: 'wind' },
  'own-cr': { label: 'Own CR', icon: 'bath' },
  'shared-cr': { label: 'Shared CR', icon: 'bath' },
  shower: { label: 'Hot shower', icon: 'shower' },
  kitchen: { label: 'Kitchen access', icon: 'utensils' },
  laundry: { label: 'Laundry area', icon: 'shirt' },
  desk: { label: 'Study desk', icon: 'book' },
  lockers: { label: 'Personal locker', icon: 'lock' },
  fridge: { label: 'Refrigerator', icon: 'fridge' },
  water: { label: 'Water dispenser', icon: 'droplet' },
  cctv: { label: 'CCTV', icon: 'cctv' },
  guard: { label: '24/7 security', icon: 'shield' },
  parking: { label: 'Parking', icon: 'car' },
  meals: { label: 'Meal plan available', icon: 'soup' },
};

/* Built-in rooms (none now). Since 17 Nov 2026 the sample rooms are database listings with sample = true,
 * owned by a real Keeper account, so messages, emails and plans work end to end; the Sample badge and the
 * sample notice still show. The old built-in sample rooms are in git history. */
window.HAVN_LISTINGS = [];
