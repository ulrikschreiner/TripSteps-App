import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalRepository} from '../domain.mjs';
import {seed} from './seed.mjs';
function setup(){
 const data=new Map();
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 return {data,storage,repo:new LocalRepository(storage)};
}
test('Only absent keys represent an empty profile',()=>{
 const {repo,data}=setup();
 assert.equal(repo.load(),null);
 assert.equal(data.size,0);
 for(const raw of ['','{','null','{}','{"version":999}']){
  data.set(repo.key,raw);
  data.set(repo.legacyKey,JSON.stringify(seed()));
  assert.throws(()=>repo.load());
  assert.throws(()=>repo.save(seed()));
  assert.equal(data.get(repo.key),raw);
 }
});
test('Unreadable legacy data stays intact on explicit recovery',()=>{
 const {repo,data}=setup();
 data.set(repo.legacyKey,'bad');
 assert.throws(()=>repo.load());
 assert.throws(()=>repo.save(seed()));
 assert.equal(data.has(repo.key),false);
 const restored=seed();
 repo.save(restored,{restore:true});
 assert.deepEqual(repo.load(),restored);
 assert.equal(data.get(repo.legacyKey),'bad');
});
test('Denied reads prevent writes even if access returns later',()=>{
 const {repo,storage,data}=setup();
 const read=storage.getItem;
 storage.getItem=()=>{throw Error('denied')};
 assert.throws(()=>repo.load());
 storage.getItem=read;
 assert.throws(()=>repo.save(seed(),{restore:true}));
 assert.equal(data.size,0);
});
test('Failed write retains previous snapshot for retry',()=>{
 const {repo,storage,data}=setup();
 const db=seed();
 repo.save(db);
 const before=data.get(repo.key),write=storage.setItem;
 storage.setItem=()=>{throw Error('quota')};
 db.profile.name='Rettet';
 assert.throws(()=>repo.save(db));
 assert.equal(data.get(repo.key),before);
 storage.setItem=write;
 repo.save(db);
 assert.deepEqual(repo.load(),db);
});
test('A stale tab cannot replace newer data during normal save or recovery',()=>{
 const {repo,storage,data}=setup();
 const other=new LocalRepository(storage);
 repo.load();
 other.save(seed());
 const before=data.get(repo.key);
 for(const restore of [false,true])assert.throws(()=>repo.save(seed(),{restore}),{code:'conflict'});
 assert.equal(data.get(repo.key),before);
});

test('Normal and New York startup show recovery without writing or overwriting data',async t=>{
 const app={},doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:new EventTarget()});
 let writes=0,denied=false;
 const env={document:doc,window:Object.assign(new EventTarget(),{location:{search:''}}),navigator:{onLine:true},localStorage:{getItem(){if(denied)throw Error('denied');return '{broken'},setItem(){writes++}},requestAnimationFrame:()=>{}};
 for(const [key,value] of Object.entries(env)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
 }
 for(const i of [0,1,2]){
  env.window.location.search=i===1?'?rejse=new-york-2026':'';
  denied=i===2;
  app.innerHTML='';
  await import('../app.mjs?blocked='+i);
  assert.match(app.innerHTML,/kunne ikke læse dine rejser/);
  assert.equal(app.innerHTML.includes('Hent originaldata'),!denied);
  assert.equal(writes,0);
 }
});
