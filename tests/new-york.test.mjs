import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
test('Legacy bookmarks use only local data and never inject private data',async t=>{
 const store=new Map(),app={},doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:new EventTarget()});
 const env={document:doc,window:Object.assign(new EventTarget(),{location:{search:'?rejse=new-york-2026'}}),navigator:{userAgent:'iPhone Safari',onLine:true},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},requestAnimationFrame:()=>{}};
 for(const [key,value] of Object.entries(env)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
 }
 store.set('tripsteps.intro.v1','done');
 await import('../app.mjs?empty');
 assert.match(app.innerHTML,/Din næste rejse/);
 assert.equal(store.has('tripsteps.db.v1'),false);
 const local=seed();
 local.trips[0].testPlan='nyc-2026-12-28';
 local.trips[0].name='Lokal rettelse';
 store.set('tripsteps.db.v1',JSON.stringify(local));
 await import('../app.mjs?existing');
 assert.match(app.innerHTML,/Lokal rettelse/);
 assert.deepEqual(JSON.parse(store.get('tripsteps.db.v1')),local);
});
