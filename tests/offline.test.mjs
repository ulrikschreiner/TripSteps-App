import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('Offline reload serves the app without private fixtures from installed files',async()=>{
 const handlers={},files=new Map(),scope='https://example.test/';
 const self={registration:{scope},location:new URL(scope),addEventListener:(k,v)=>handlers[k]=v,skipWaiting(){}};
 const caches={open:async()=>({async addAll(paths){
  for(const path of paths)files.set(new URL(path,scope).href,readFileSync(new URL('../'+(path==='./'?'index.html':path),import.meta.url),'utf8'));
 }}),match:async q=>files.get(new URL(q.url||q,scope).href)};
 vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{URL,self,caches,fetch:async()=>{throw Error('offline')}});
 await new Promise((resolve,reject)=>handlers.install({waitUntil:p=>p.then(resolve,reject)}));
 const get=(path,mode)=>new Promise((resolve,reject)=>handlers.fetch({request:{method:'GET',url:scope+path,mode},respondWith:p=>p.then(resolve,reject)}));
 assert.match(await get('?rejse=new-york-2026','navigate'),/app.mjs/);
 assert.equal(files.has(scope+'new-york.mjs'),false);
 assert.match(await get('app.mjs'),/storageWarning/);
});
