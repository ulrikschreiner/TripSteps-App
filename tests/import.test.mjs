import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTripText,textItemsToLines,parseAIResult,appendImportedTrip,validateDraft,chatGPTPrompt} from '../trip-import.mjs';
import {mapsLaunchTarget} from '../maps-launch.mjs';
import {seed} from './seed.mjs';
import {daysFor,stopsFor,placeFor,validateDB,accommodationsFor,mapsSearch,mapsRoute} from '../domain.mjs';

test('PDF itinerary summary table groups days, handles year rollover and avoids duplicate detail pages',()=>{
 const text='STORBYFERIE\n28 december 2026 – 3 januar 2027\fSamlet plan\nDag Dato Ugedag Program\n1 28/12 Mandag Tog fra lufthavn\nHotel Bellevue\n2 29/12 Tirsdag Museum\nRestaurant Alfa\n3 03/01 Søndag Hjemrejse\fDag 1 - Mandag d. 28. december\nTog fra lufthavn\nHotel Bellevue';
 const d=parseTripText(text);assert.equal(d.start,'2026-12-28');assert.equal(d.end,'2027-01-03');assert.equal(d.rows.length,5);assert.equal(d.rows[1].category,'hotel');assert.equal(d.rows[3].category,'food');assert.equal(d.rows[4].date,'2027-01-03');
});
test('date headings distinguish times from dates; missing year asks for start year',()=>{
 const d=parseTripText('Rejseplan\nDag 1 - Tirsdag d. 12. maj\n09:30 Museum\n12.10 Frokost\nDag 2 - Onsdag d. 13. maj\nHotel Nord',{year:2027});
 assert.equal(d.rows.length,3);assert.equal(d.rows[1].time,'12:10');assert.equal(d.rows[1].date,'2027-05-12');assert.equal(d.end,'2027-05-13');
 assert.equal(parseTripText('Dag 1 - 12. maj\nMuseum').rows.length,0);
});
test('text extraction groups PDF cells by baseline and sorts within rows',()=>{
 const item=(str,x,y)=>({str,transform:[1,0,0,12,x,y],height:12});
 const text=textItemsToLines([item('Museum',150,700),item('2',10,680),item('1',10,700),item('12/5',35,700),item('Hotel',150,680),item('13/5',35,680)]);
 assert.equal(text,'1 12/5 Museum\n2 13/5 Hotel');
});
test('reviewed import safely adds a distinct trip, retains old trips, and stores hotel standards',()=>{
 const db=seed(),old=structuredClone(db),draft=parseAIResult(JSON.stringify({name:'Sommer',destination:'Oslo, Norge',start:'2027-07-01',end:'2027-07-03',travelers:3,rows:[{date:'2027-07-01',name:'Hotel Nord',category:'hotel'},{date:'2027-07-02',name:'Museum',category:'sight',time:'10:00'},{date:'2027-07-03',name:'Hotel Nord',category:'hotel'}]}));
 const t=appendImportedTrip(db,draft);assert.ok(validateDB(db));assert.equal(db.trips.length,old.trips.length+1);assert.deepEqual(db.trips.slice(0,old.trips.length),old.trips);assert.deepEqual(db.stops.slice(0,old.stops.length),old.stops);
 assert.equal(accommodationsFor(db,t.id).length,1);const days=daysFor(db,t.id);assert.equal(days.length,3);assert.equal(placeFor(db,stopsFor(db,days[1].id)[0]).name,'Museum');assert.equal(stopsFor(db,days[1].id)[0].time,'10:00');
});
test('invalid drafts and invalid AI JSON are rejected before creating a trip',()=>{
 const db=seed(),before=structuredClone(db);assert.throws(()=>appendImportedTrip(db,{name:'Rejse',destination:'Oslo',start:'2027-02-28',end:'2027-03-01',travelers:null,rows:[{date:'2027-02-30',name:'Museum',category:'sight',mode:'none'}]}));assert.deepEqual(db,before);
 assert.throws(()=>parseAIResult('not json'));assert.throws(()=>parseAIResult('{"rows":[]}'));assert.match(chatGPTPrompt('Tirsdag museum'),/Tirsdag museum/);
});
test('Maps opens the app first on iOS and Android Chrome, retaining the original web route',()=>{
 const place={name:'Hotel Nord',query:'Storgata 1, Oslo & omegn'};
 for(const url of [mapsSearch(place),mapsRoute(place,{name:'Museum'},'walking')]){
  for(const agent of ['Mozilla iPhone','Macintosh Safari','iPad']){
   const target=mapsLaunchTarget(url,agent,5);
   assert.equal(target.href,url);
   if(url.includes('/search/'))assert.equal(target.appHref,url.replace('https:', 'comgooglemapsurl:'));
   else assert.equal(new URL(target.appHref).searchParams.get('saddr'),place.query);
  }
  const android=mapsLaunchTarget(url,'Android Chrome/125.0',5);
  assert.equal(android.href,'intent:'+url.slice(6)+'#Intent;scheme=https;package=com.google.android.apps.maps;S.browser_fallback_url='+encodeURIComponent(url)+';end');
  assert.deepEqual(mapsLaunchTarget(url,'Android Firefox/125',5),{href:url,platform:'android'});
  assert.deepEqual(mapsLaunchTarget(url,'Windows Chrome/125',0),{href:url,platform:'desktop'});
 }
 assert.equal(mapsLaunchTarget('https://example.com','iPhone',5).platform,'other');
});
test('cover date range is not mistaken for a dated activity',()=>{
 const d=parseTripText('OSLO\n1-3 juli 2027\nDag 1 - Torsdag d. 1. juli\n10:00 Hotel Nord\nDag 2 - Fredag d. 2. juli\n11:00 Museum\n12:30 Frokost\nDag 3 - Lørdag d. 3. juli\nTog hjem');
 assert.equal(d.start,'2027-07-01');assert.equal(d.end,'2027-07-03');assert.equal(d.rows.length,4);
 const span=parseTripText('Rejse\n28 december 2026 – 2 januar 2027\nDag 1 - 28. december\nMuseum\nDag 2 - 2. januar\nHotel Nord');
 assert.equal(span.start,'2026-12-28');assert.equal(span.end,'2027-01-02');assert.equal(span.rows.length,2);
});
