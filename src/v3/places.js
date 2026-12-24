// Example circles, clearly labelled as such on the map.
const p = (...list) => list.map((persona) => ({ persona, image: '' }));
export const PLACES = [
  { city: 'Kyiv', lat: 50.45, lon: 30.52, zone: 'Europe/Kiev', when: 'Wednesdays', topic: 'Faith and belonging', people: p('mary', 'peter', 'dorothy') },
  { city: 'Berlin', lat: 52.52, lon: 13.4, zone: 'Europe/Berlin', when: 'Wednesdays', topic: 'Forgiveness', people: p('corrie', 'lewis') },
  { city: 'London', lat: 51.51, lon: -0.13, zone: 'Europe/London', when: 'Tuesdays', topic: 'The prodigal son', people: p('chesterton', 'dorothy', 'augustine') },
  { city: 'Lagos', lat: 6.52, lon: 3.38, zone: 'Africa/Lagos', when: 'Saturdays', topic: 'Forgiveness', people: p('perpetua', 'augustine', 'monica') },
  { city: 'Nairobi', lat: -1.29, lon: 36.82, zone: 'Africa/Nairobi', when: 'Tuesdays', topic: 'Work and calling', people: p('monica', 'augustine') },
  { city: 'Cape Town', lat: -33.92, lon: 18.42, zone: 'Africa/Johannesburg', when: 'Tuesdays', topic: 'Courage', people: p('perpetua', 'corrie') },
  { city: 'Mumbai', lat: 19.08, lon: 72.88, zone: 'Asia/Calcutta', when: 'Thursdays', topic: 'Doubt', people: p('monica', 'augustine') },
  { city: 'Jakarta', lat: -6.2, lon: 106.85, zone: 'Asia/Jakarta', when: 'Saturdays', topic: 'Forgiveness', people: p('mary', 'francis') },
  { city: 'Manila', lat: 14.6, lon: 120.98, zone: 'Asia/Manila', when: 'Saturdays', topic: 'Hope in hard seasons', people: p('mary', 'francis', 'monica') },
  { city: 'Seoul', lat: 37.57, lon: 126.98, zone: 'Asia/Seoul', when: 'Fridays', topic: 'Rest in a busy city', people: p('dorothy', 'lewis') },
  { city: 'Sydney', lat: -33.87, lon: 151.21, zone: 'Australia/Sydney', when: 'Sundays', topic: 'Psalm 23', people: p('francis', 'corrie') },
  { city: 'Chicago', lat: 41.88, lon: -87.63, zone: 'America/Chicago', when: 'Wednesdays', topic: 'Who is my neighbour?', people: p('augustine', 'dorothy', 'peter') },
  { city: 'Toronto', lat: 43.65, lon: -79.38, zone: 'America/Toronto', when: 'Mondays', topic: 'Doubt', people: p('chesterton', 'perpetua') },
  { city: 'Mexico City', lat: 19.43, lon: -99.13, zone: 'America/Mexico_City', when: 'Thursdays', topic: 'Who is my neighbour?', people: p('mary', 'peter') },
  { city: 'São Paulo', lat: -23.55, lon: -46.63, zone: 'America/Sao_Paulo', when: 'Mondays', topic: 'Psalm 23', people: p('monica', 'francis', 'mary') },
];

// Rough coordinates for common time zones, to stand you somewhere sensible on the globe.
// Worked out on the device; nothing is looked up or sent.
const ZONES = `America/New_York 40 -75|America/Detroit 42 -83|America/Toronto 44 -79|America/Chicago 40 -90|America/Denver 40 -105|America/Phoenix 33 -112|America/Los_Angeles 36 -119|America/Vancouver 49 -123|America/Edmonton 53 -114|America/Winnipeg 50 -97|America/Halifax 45 -64|America/Anchorage 61 -150|Pacific/Honolulu 21 -157|America/Mexico_City 19 -99|America/Guatemala 15 -91|America/Costa_Rica 10 -84|America/Panama 9 -80|America/Bogota 5 -74|America/Lima -12 -77|America/Caracas 10 -67|America/Santiago -33 -71|America/Buenos_Aires -34 -59|America/Argentina/Buenos_Aires -34 -59|America/Sao_Paulo -23 -47|America/Puerto_Rico 18 -66|Europe/London 52 -1|Europe/Dublin 53 -7|Europe/Lisbon 39 -9|Europe/Madrid 40 -4|Europe/Paris 47 2|Europe/Brussels 51 4|Europe/Amsterdam 52 5|Europe/Berlin 51 11|Europe/Zurich 47 8|Europe/Vienna 48 15|Europe/Rome 42 12|Europe/Prague 50 15|Europe/Warsaw 52 20|Europe/Budapest 47 19|Europe/Copenhagen 56 11|Europe/Oslo 60 10|Europe/Stockholm 59 16|Europe/Helsinki 61 25|Europe/Riga 57 25|Europe/Vilnius 55 24|Europe/Bucharest 45 25|Europe/Sofia 43 24|Europe/Belgrade 44 21|Europe/Athens 38 23|Europe/Istanbul 40 30|Europe/Kiev 49 31|Europe/Kyiv 49 31|Europe/Chisinau 47 29|Europe/Moscow 56 38|Asia/Tbilisi 42 44|Asia/Jerusalem 32 35|Asia/Beirut 34 36|Asia/Dubai 24 54|Asia/Karachi 28 68|Asia/Calcutta 21 78|Asia/Kolkata 21 78|Asia/Dhaka 24 90|Asia/Bangkok 14 101|Asia/Saigon 13 108|Asia/Ho_Chi_Minh 13 108|Asia/Jakarta -7 109|Asia/Singapore 1 104|Asia/Kuala_Lumpur 3 102|Asia/Manila 14 121|Asia/Hong_Kong 22 114|Asia/Taipei 24 121|Asia/Shanghai 31 118|Asia/Seoul 37 127|Asia/Tokyo 36 139|Australia/Perth -32 116|Australia/Brisbane -27 152|Australia/Sydney -33 150|Australia/Melbourne -37 145|Australia/Adelaide -35 139|Pacific/Auckland -38 176|Africa/Lagos 8 7|Africa/Accra 7 -1|Africa/Nairobi 0 37|Africa/Kampala 1 32|Africa/Addis_Ababa 9 39|Africa/Cairo 29 31|Africa/Johannesburg -28 26|Africa/Harare -18 30|Africa/Casablanca 33 -7`;
export function here() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const found = ZONES.split('|').map((z) => z.split(' ')).find(([name]) => name === zone);
  return found ? { lat: Number(found[1]), lon: Number(found[2]) } : null;
}
