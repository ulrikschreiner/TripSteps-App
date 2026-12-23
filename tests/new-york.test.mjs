import test from 'node:test';
import assert from 'node:assert/strict';
import {openNewYork} from '../new-york.mjs';
import {validateDB,createTrip,VERSION} from '../domain.mjs';
import {seed} from './seed.mjs';
const blank=()=>({version:VERSION,profile:{name:'',id:'local'},trips:[],places:[],days:[],stops:[]});
test('private link adds complete original once and keeps profile and other trips',()=>{
 const db=blank();
 const oslo=createTrip(db,{name:'Oslo',destination:'Oslo',start:'2027-07-01',end:'2027-07-02'});
 let writes=0;
 const repo={save(data){assert.ok(validateDB(data));writes++}};
 const first=openNewYork(db,repo);
 assert.equal(first.trip.ownerId,'local');
 assert.deepEqual(first.db.trips[0],oslo);
 assert.deepEqual(first.db.profile,db.profile);
 const original=seed();
 for(const key of ['days','places','stops']){
  const content=d=>d[key].filter(x=>x.tripId!==oslo.id).map(({id,tripId,placeId,dayId,...rest})=>rest);
  assert.deepEqual(content(first.db),content(original));
 }
 first.db.stops[0].note='Test';
 first.trip.name='Omdøbt';
 const again=openNewYork(first.db,repo);
 assert.equal(again.trip.id,first.trip.id);
 assert.equal(again.db.stops[0].note,'Test');
 assert.equal(writes,1);
});
test('earlier version keeps local edits and never saves over the original',()=>{
 const db=seed();db.stops[0].completed=true;
 const result=openNewYork(db,{save(){assert.fail()}});
 assert.equal(result.db,db);assert.equal(result.added,false);
});
test('storage failure leaves original data untouched',()=>{
 const db=blank();
 assert.throws(()=>openNewYork(db,{save(){throw Error('quota')}}));
 assert.deepEqual(db,blank());
});
test('direct URL renders the New York plan from empty storage and selects it on repeat',async t=>{
 const store=new Map(),app={},doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:new EventTarget()});
 const env={document:doc,window:Object.assign(new EventTarget(),{location:{search:'?rejse=new-york-2026'}}),navigator:{userAgent:'iPhone Safari',onLine:true},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},requestAnimationFrame:()=>{}};
 for(const [key,value] of Object.entries(env)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
 }
 for(const i of [1,2]){
  app.innerHTML='';
  await import('../app.mjs?restore='+i);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(app.innerHTML,/Ankomst &amp; Hoboken/);
  const saved=JSON.parse(store.get('tripsteps.db.v1'));
  assert.equal(saved.stops.length,57);assert.equal(saved.trips.length,1);assert.equal(saved.days.length,8);
 }
});
