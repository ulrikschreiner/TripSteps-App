import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
import {validCoverPhoto,searchPhotos} from '../photos.mjs';
import {validateDB,LocalRepository} from '../domain.mjs';
import {fillPlacePhotos} from '../place-batch.mjs';
import {openNewYork} from '../new-york.mjs';

const photo={kind:'commons',src:'https://upload.wikimedia.org/a.jpg',source:'https://commons.wikimedia.org/wiki/File:A.jpg',license:'CC BY 4.0',author:'A',title:'New York'};
test('Cover selection retains credits through backup and rejects unknown hosts',()=>{
 const db=seed(),trip=db.trips[0];
 trip.coverImage=photo;
 assert.ok(validateDB(db));
 const memory=new Map(),repo=new LocalRepository({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)});
 repo.save(db);
 assert.deepEqual(repo.load().trips[0].coverImage,photo);
 assert.equal(validCoverPhoto({...photo,src:'https://example.com/image.jpg'}),false);
 assert.equal(validCoverPhoto({...photo,source:'javascript:invalid'}),false);
 assert.equal(validCoverPhoto({...photo,license:undefined}),false);
});
test('Cover search uses wide images and higher resolution Commons fallback',async()=>{
 const urls=[];
 await searchPhotos('Brooklyn Bridge',async url=>{urls.push(new URL(url));return {ok:true,json:async()=>({results:[]})}},{cover:true});
 assert.equal(urls[0].searchParams.get('q'),'Brooklyn Bridge');
 assert.equal(urls[0].searchParams.get('aspect_ratio'),'wide');
 assert.equal(urls[1].searchParams.get('iiurlwidth'),'1440');
});
function setup(){
 const db=seed(),tripId=db.trips[0].id,controller=new AbortController();
 return {db,tripId,signal:controller.signal,controller,search:async()=>[photo],save:()=>{},delay:0};
}
test('Only missing places on selected trip change, including after a repeat',async()=>{
 const options=setup(),{db}=options;
 const manual={kind:'manual',src:'data:image/jpeg;base64,AAAA'};
 db.places[0].image=manual;
 db.stops[0].image=manual;
 db.places.push({tripId:'another',name:'Other trip',query:'Other'});
 const result=await fillPlacePhotos(options);
 assert.equal(result.saved,db.places.length-2);
 assert.equal(db.places.at(-1).image,undefined);
 assert.equal(db.places[0].image,manual);
 assert.equal(db.stops[0].image,manual);
 assert.equal((await fillPlacePhotos(options)).total,0);
});
test('Stop during search keeps completed photos and allows resume',async()=>{
 const o=setup();
 let i=0;
 const r=await fillPlacePhotos({...o,search:async()=>{if(++i===3)o.controller.abort();return [photo]}});
 assert.equal(r.reason,'cancel');assert.equal(r.saved,2);assert.equal(o.db.places[2].image,undefined);
 assert.equal((await fillPlacePhotos({...o,signal:new AbortController().signal})).saved,r.total-2);
});
test('A failed save rolls back only the last photo',async()=>{
 const o=setup();let count=0;
 const r=await fillPlacePhotos({...o,save(){if(++count===3)throw Error('quota')}});
 assert.equal(r.saved,2);assert.equal(r.reason,'storage');
 assert.equal(o.db.places[2].image,undefined);
 assert.equal(o.db.places[1].image,photo);
});
test('Missing results are skipped and repeated service failures stop the batch',async()=>{
 const o=setup();let count=0;
 const r=await fillPlacePhotos({...o,search:async()=>{if(++count===1)return [];if(count===2)return [photo];throw Error('offline')}});
 assert.equal(r.saved,1);assert.equal(r.errors,3);assert.equal(r.reason,'network');
});
test('Original New York plan supports 50 automatic place photos without changing stops',async()=>{
 const db={version:1,profile:{id:'guest',name:''},trips:[],places:[],stops:[],days:[]};
 const ny=openNewYork(db,{save(){}});
 const stops=structuredClone(ny.db.stops);
 const r=await fillPlacePhotos({...setup(),db:ny.db,tripId:ny.trip.id,save(data){assert.ok(validateDB(data))}});
 assert.equal(r.saved,50);assert.equal(stops.length,57);assert.deepEqual(ny.db.stops,stops);
});
