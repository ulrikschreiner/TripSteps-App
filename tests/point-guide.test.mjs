import test from 'node:test';
import assert from 'node:assert/strict';
import {safeGuideURL,validGuide,wikiCandidates,searchWiki} from '../point-guide.mjs';
import {snapshot,appendCopy} from '../share-data.mjs';
import {validateDB} from '../domain.mjs';
import {seed} from './seed.mjs';
const wiki={title:'Test article',extract:'A short public extract.',url:'https://en.wikipedia.org/wiki/Test_article',lang:'en',savedAt:'2026-12-24T11:00:00.000Z'};
test('Guide links accept web URLs only, and Wikipedia articles must be on the language host',()=>{
 for(const bad of ['javascript:alert(1)','data:text/html,test','file:///tmp/x','https://user:pass@example.com/','https://'])assert.equal(safeGuideURL(bad),'');
 assert.equal(safeGuideURL('https://example.com/menu'),'https://example.com/menu');
 assert.ok(validGuide({description:'A',links:[{title:'Menu',url:'https://example.com/menu'}],wiki}));
 assert.equal(validGuide({wiki:{...wiki,url:'https://evil.example/wiki/Test'}}),false);
 assert.equal(validGuide({links:[{title:'Unsafe',url:'javascript:alert(1)'}]}),false);
});
test('Wikipedia query returns ordered plain-text matches and ignores disambiguation',async()=>{
 const payload={query:{pages:[{ns:0,index:2,title:'Test article',extract:'A short public extract.',fullurl:wiki.url},{ns:0,index:1,title:'Disambiguation',extract:'Ignored',fullurl:wiki.url,pageprops:{disambiguation:''}}]}};
 const matches=await searchWiki('Test article','en',{fetcher:async(url,options)=>{
  const u=new URL(url);assert.equal(u.hostname,'en.wikipedia.org');assert.equal(u.searchParams.get('origin'),'*');assert.equal(u.searchParams.get('explaintext'),'1');assert.equal(options.credentials,'omit');
  return new Response(JSON.stringify(payload));
 }});
 assert.equal(matches.length,1);assert.equal(matches[0].title,wiki.title);assert.equal(matches[0].extract,wiki.extract);
 assert.deepEqual(wikiCandidates({query:{pages:[{ns:0,title:'Bad',extract:'Test',fullurl:'https://evil.example/wiki/Bad'}]}},'en'),[]);
});
test('Guide round-trips via backup and shares only public wiki unless notes included',()=>{
 const db=seed(),trip=db.trips[0],s=db.stops[0];
 s.guide={description:'Private details',links:[{title:'Booking',url:'https://example.com/private-booking'}],wiki};
 assert.ok(validateDB(JSON.parse(JSON.stringify(db))));
 const hidden=snapshot(db,trip.id,{notes:false});assert.deepEqual(hidden.stops[0].guide,{wiki});
 assert.doesNotMatch(JSON.stringify(hidden),/private-booking|Private details/);
 const visible=snapshot(db,trip.id,{notes:true});assert.deepEqual(visible.stops[0].guide,s.guide);
 const copy=appendCopy(db,visible,'guide-test');assert.deepEqual(copy.next.stops.find(x=>x.tripId===copy.id).guide,s.guide);
});
test('Travel point opens saved guide with safe links, notes, and source',async t=>{
 const db=seed(),s=db.stops[0];db.profile.planMode='travel';s.note='Bring the voucher';s.guide={description:'Personal description',links:[{title:'Booking',url:'https://example.com/booking'}],wiki};
 const app={},controls={},dialog=Object.assign(new EventTarget(),{classList:{add(){},remove(){}},querySelector:k=>controls[k]??={},showModal(){this.open=true},close(){this.open=false}});
 const doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:dialog,querySelectorAll:()=>[]});
 const env={document:doc,window:new EventTarget(),navigator:{userAgent:'iPhone Safari',onLine:true},localStorage:{getItem:()=>JSON.stringify(db),setItem(){}},requestAnimationFrame:()=>{}};
 for(const [key,value] of Object.entries(env)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
 }
 await import('../app.mjs?point-guide');
 assert.match(app.innerHTML,/data-action="point-guide"/);
 assert.match(app.innerHTML,/Se info/);
 const event=new Event('click');Object.defineProperty(event,'target',{value:{closest:selector=>selector==='[data-action]'?{dataset:{action:'point-guide',id:s.id},closest:()=>null}:null}});doc.dispatchEvent(event);
 assert.match(dialog.innerHTML,/Personal description/);assert.match(dialog.innerHTML,/Bring the voucher/);assert.match(dialog.innerHTML,/https:\/\/example\.com\/booking/);assert.match(dialog.innerHTML,/CC BY-SA 4\.0/);
});

test('Precise search uses name and geographic context and rejects unrelated suggestions',async()=>{
 const {searchExactPlaces}=await import('../point-guide.mjs');
 const feature=(name,id,osm_key='leisure',osm_value='park',city='New York')=>({properties:{name,osm_type:'W',osm_id:id,osm_key,osm_value,city,country:'USA'}});
 const matches=await searchExactPlaces('Central Park','New York','sight',{fetcher:async url=>{
  const u=new URL(url);assert.equal(u.hostname,'photon.komoot.io');assert.equal(u.searchParams.get('q'),'Central Park, New York');
  return new Response(JSON.stringify({features:[feature('New York',1,'place','city'),feature('Park Avenue',2,'highway','residential'),feature('Central Park',3),feature('Central Park',4,'place','neighbourhood')]}));
 }});
 assert.deepEqual(matches.map(x=>x.id),['way/3']);
 assert.match(matches[0].address,/New York/);
});
test('Selected map object provides the exact linked article, website and licensed image',async()=>{
 const {fetchPlaceInfo}=await import('../point-guide.mjs');
 const candidate={id:'way/3',name:'Central Park',address:'New York, USA',source:'https://www.openstreetmap.org/way/3'};
 const calls=[];
 const result=await fetchPlaceInfo(candidate,{fetcher:async url=>{
  const u=new URL(url);calls.push(u);
  if(u.hostname==='api.openstreetmap.org')return new Response(JSON.stringify({elements:[{type:'way',id:3,tags:{website:'https://example.com/park',wikipedia:'en:Central Park',wikidata:'Q123'}}]}));
  if(u.hostname==='www.wikidata.org')return new Response(JSON.stringify({entities:{Q123:{sitelinks:{enwiki:{title:'Central Park'}},claims:{P18:[{mainsnak:{datavalue:{value:'Central Park.jpg'}}}]}}}}));
  if(u.hostname==='en.wikipedia.org')return new Response(JSON.stringify({query:{pages:[{ns:0,title:'Central Park',extract:'Description of the park.',fullurl:'https://en.wikipedia.org/wiki/Central_Park'}]}}));
  if(u.hostname==='commons.wikimedia.org')return new Response(JSON.stringify({query:{pages:[{title:'File:Central Park.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/example.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Central_Park.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},Artist:{value:'Photographer'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}}}]}]}}));
  throw Error('Unexpected request');
 }});
 assert.equal(result.place.website,'https://example.com/park');
 assert.equal(result.wiki.placeId,candidate.id);assert.equal(result.wiki.title,'Central Park');
 assert.equal(result.photo.kind,'commons');assert.match(result.photo.src,/upload.wikimedia.org/);
 assert.equal(calls.find(x=>x.hostname==='en.wikipedia.org').searchParams.get('titles'),'Central Park');
 assert.equal(calls.find(x=>x.hostname==='commons.wikimedia.org').searchParams.get('titles'),'File:Central Park.jpg');
 assert.ok(validGuide(result));
 const db=seed(),s=db.stops[0];s.guide=result;
 assert.ok(validateDB(db));assert.equal(snapshot(db,db.trips[0].id,{images:false}).stops[0].guide.photo,undefined);
});
test('No fallback to broad Wikipedia or random images if a place has no linked content',async()=>{
 const {fetchPlaceInfo}=await import('../point-guide.mjs');
 const calls=[];
 const result=await fetchPlaceInfo({id:'node/3',name:'Example restaurant',address:'New York',source:'https://www.openstreetmap.org/node/3'},{fetcher:async url=>{calls.push(url);return new Response(JSON.stringify({elements:[{type:'node',id:3,tags:{amenity:'restaurant',website:'https://example.com/menu'}}]}))}});
 assert.equal(calls.length,1);assert.equal(result.wiki,undefined);assert.equal(result.photo,undefined);assert.equal(result.place.website,'https://example.com/menu');
});
