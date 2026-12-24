import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
import {validateDB,createTrip,daysFor,stopsFor,placeFor,insertStop,reorder,removeStop,removeTrip,mapsRoute,LocalRepository} from '../domain.mjs';
test('Synthetic itinerary is valid and spans 8 days',()=>{let db=seed();assert.ok(validateDB(db));assert.equal(daysFor(db,db.trips[0].id).length,8);assert.ok(db.stops.length>50);assert.equal(db.days[0].date,'2031-05-01');assert.equal(db.days.at(-1).date,'2031-05-08')});
test('new trip, activities, reorder and deletion',()=>{let db=seed();let t=createTrip(db,{name:'Test',destination:'Paris',start:'2027-07-01',end:'2027-07-02',travelers:5});let d=daysFor(db,t.id)[0];let a=insertStop(db,d,{name:'A',query:'A Paris'});let b=insertStop(db,d,{name:'B',query:'B Paris',mode:'transit'});assert.equal(stopsFor(db,d.id)[0].id,a.id);reorder(db,b.id,-1);assert.equal(stopsFor(db,d.id)[0].id,b.id);removeStop(db,a.id);assert.equal(stopsFor(db,d.id).length,1);removeTrip(db,t.id);assert.ok(validateDB(db));assert.equal(db.stops.filter(s=>s.tripId===t.id).length,0)});
test('Google Maps transit and walking URLs contain origin and destination',()=>{const u=new URL(mapsRoute({query:'Newport PATH Station'},{query:'World Trade Center, New York'},'transit'));assert.equal(u.searchParams.get('api'),'1');assert.equal(u.searchParams.get('travelmode'),'transit');assert.equal(u.searchParams.get('origin'),'Newport PATH Station');assert.equal(u.searchParams.get('destination'),'World Trade Center, New York');assert.equal(mapsRoute(null,{name:'Place'},'none'),'')});
test('repository and data backup format',()=>{let m=new Map();let repo=new LocalRepository({getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}),db=seed();repo.save(db);assert.deepEqual(repo.load(),db);assert.throws(()=>repo.save({version:1}));assert.equal(validateDB({...db,stops:[{...db.stops[0],placeId:'missing'}]}),false)});
test('TripSteps retains a valid Itineriqo database from the same origin',()=>{
 const db=seed(),memory=new Map([['itineriqo.db.v1',JSON.stringify(db)]]);
 const repo=new LocalRepository({getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)});
 const loaded=repo.load();assert.deepEqual(loaded,db);repo.save(loaded);assert.deepEqual(JSON.parse(memory.get('tripsteps.db.v1')),db);
});
import {photoFor,validPhoto,commonsCandidates,commonsSearchURL,searchPhotos} from '../photos.mjs';
test('place photo inherited unless individual travel point has its own or hides it',()=>{
 const db=seed(),s=db.stops[0],p=placeFor(db,s);const manual={kind:'manual',src:'data:image/jpeg;base64,abc='};
 p.image=manual;assert.equal(photoFor(s,p),manual);s.image=null;assert.equal(photoFor(s,p),null);s.image={...manual,src:'data:image/jpeg;base64,abcdef=='};assert.equal(photoFor(s,p),s.image);assert.ok(validateDB(db));assert.deepEqual(JSON.parse(JSON.stringify(db)),db);
 s.image={kind:'manual',src:'javascript:alert(1)'};assert.equal(validateDB(db),false);assert.equal(validPhoto({kind:'commons',src:'https://example.com/image.jpg'}),false);
});
test('Commons image search accepts only supported photo licenses and trusted source URLs',async()=>{
 const good={index:1,title:'File:Central Park.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a/photo.jpg/640px-photo.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Central_Park.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},Artist:{value:'<b>Example author</b>'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}}}]};
 const bad=structuredClone(good);bad.imageinfo[0].thumburl='https://invalid.example/photo.jpg';const payload={query:{pages:[bad,good]}};
 const photos=commonsCandidates(payload);assert.equal(photos.length,1);assert.equal(photos[0].author,'Example author');assert.equal(photos[0].license,'CC BY-SA 4.0');
 const url=new URL(commonsSearchURL('Central Park New York'));assert.equal(url.searchParams.get('origin'),'*');assert.equal(url.searchParams.get('gsrsearch'),'Central Park New York');
 assert.deepEqual(await searchPhotos('Central Park New York',async()=>({ok:true,json:async()=>payload})),photos);
});
import {openverseCandidates} from '../photos.mjs';
test('Openverse photo search accepts licensed photographs and retains credit',async()=>{
 const payload={results:[{title:'Central Park',creator:'Photographer',license:'by',license_version:'4.0',category:'photograph',mature:false,thumbnail:'https://api.openverse.org/v1/images/a/thumb/',foreign_landing_url:'https://www.flickr.com/photos/sample/123',license_url:'https://creativecommons.org/licenses/by/4.0/'},{title:'Not available',license:'unknown'}]};
 const photos=openverseCandidates(payload);assert.equal(photos.length,1);assert.equal(photos[0].license,'CC BY 4.0');assert.ok(validPhoto(photos[0]));
 assert.deepEqual(await searchPhotos('Central Park',async()=>({ok:true,json:async()=>payload})),photos);
});
test('a trip may be saved or imported without an optional traveler count',()=>{
 const db=seed(),t=createTrip(db,{name:'Weekend',destination:'Paris',start:'2027-01-01',end:'2027-01-02',travelers:''});
 assert.equal(t.travelers,null);assert.equal(daysFor(db,t.id).length,2);assert.ok(validateDB(db));
 const memory=new Map(),repo=new LocalRepository({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)});repo.save(db);assert.equal(repo.load().trips.at(-1).travelers,null);
});
import {accommodationsFor,saveAccommodations} from '../domain.mjs';
test('standard accommodations are trip-specific, reusable and remain stored as places when unpinned',()=>{
 const db=seed(),t=db.trips[0],existing=db.places.find(p=>p.tripId===t.id&&p.category==='hotel');
 const other=createTrip(db,{name:'Other trip',destination:'Paris',start:'2027-01-01',end:'2027-01-02'});
 const hotels=saveAccommodations(db,t.id,[existing,{name:'Second hotel',query:'Second hotel, New York'},{name:'Second hotel',query:'Second hotel, New York'}]);
 assert.equal(hotels.length,2);assert.equal(hotels[0].id,existing.id);assert.equal(hotels[1].category,'hotel');
 assert.equal(accommodationsFor(db,other.id).length,0);
 const stop=insertStop(db,daysFor(db,t.id)[0],{placeId:hotels[1].id,name:hotels[1].name});assert.equal(stop.placeId,hotels[1].id);assert.ok(validateDB(db));
 saveAccommodations(db,t.id,[existing]);assert.equal(accommodationsFor(db,t.id).length,1);assert.ok(db.places.find(p=>p.id===stop.placeId));assert.ok(validateDB(db));
 t.accommodationIds=[stop.placeId,'missing'];assert.equal(validateDB(db),false);
});
import {photonCandidates,photonSearchURL,searchLocations} from '../location-search.mjs';
test('address autocomplete formats real place results and removes duplicate suggestions',async()=>{
 const feature={properties:{name:'Example Hotel',street:'Example Street',housenumber:'42',city:'Example City',state:'New Jersey',country:'United States',countrycode:'US',postcode:'00001',osm_type:'W',osm_id:123}};
 const payload={features:[feature,feature,{properties:{street:'Nørregade',housenumber:'10',postcode:'7100',city:'Vejle',country:'Danmark',countrycode:'DK'}}]};
 const suggestions=photonCandidates(payload);assert.equal(suggestions.length,2);assert.equal(suggestions[0].name,'Example Hotel');assert.match(suggestions[0].query,/Example Hotel, 42 Example Street, Example City New Jersey 00001, United States/);assert.match(suggestions[1].query,/Nørregade 10, 7100 Vejle, Danmark/);
 const url=new URL(photonSearchURL('  New York  '));assert.equal(url.hostname,'photon.komoot.io');assert.equal(url.searchParams.get('q'),'New York');
 assert.deepEqual(await searchLocations('Example Hotel',{fetcher:async()=>({ok:true,json:async()=>payload})}),suggestions);
 assert.deepEqual(await searchLocations('ab',{fetcher:async()=>{throw Error('should not call')}}),[]);
});
import {validCoverPhoto} from '../photos.mjs';
test('each trip can store and remove its own larger local cover image',()=>{
 const db=seed(),t=db.trips[0],other=createTrip(db,{name:'Other',destination:'Paris',start:'2027-01-01',end:'2027-01-02'});
 const cover={kind:'manual',src:'data:image/jpeg;base64,'+'a'.repeat(100000)};
 t.coverImage=cover;assert.ok(validCoverPhoto(cover));assert.ok(validateDB(db));assert.equal(other.coverImage,undefined);
 const memory=new Map(),repo=new LocalRepository({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)});repo.save(db);assert.deepEqual(repo.load().trips[0].coverImage,cover);
 delete t.coverImage;assert.ok(validateDB(db));t.coverImage={kind:'manual',src:'javascript:alert(1)'};assert.equal(validateDB(db),false);
});
