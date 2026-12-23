import test from 'node:test';
import assert from 'node:assert/strict';
import {mapsRoute} from '../domain.mjs';
import {mapsLaunchTarget,installMapsFallback} from '../maps-launch.mjs';
const url=mapsRoute({name:'København H & Metro #1'},{name:'Nørreport Station'},'transit');
const direct='comgooglemaps://?saddr=K%C3%B8benhavn+H+%26+Metro+%231&daddr=N%C3%B8rreport+Station&directionsmode=transit';
test('iOS preserves all addresses, accents and travel modes',()=>{
 const point=mapsRoute(null,{name:'København H & Metro #1'});
 assert.equal(new URL(mapsLaunchTarget(point,'iPhone').appHref).searchParams.has('saddr'),false);
 for(const mode of ['walking','transit','bicycling','driving']){
  const route=mapsRoute({name:'A & B'},{name:'Ø'},mode);
  for(const agent of ['iPhone Safari','iPhone CriOS/125']){
   const target=mapsLaunchTarget(route,agent);
   assert.equal(target.href,route);
   const p=new URL(target.appHref).searchParams;
   assert.equal(p.get('directionsmode'),mode);assert.equal(p.get('saddr'),'A & B');assert.equal(p.get('daddr'),'Ø');
  }
 }
});
function setup(){
 const win=new EventTarget(),doc=new EventTarget(),opened=[],timers=new Set();
 win.location={assign:value=>opened.push(value)};
 win.setTimeout=fn=>{timers.add(fn);return fn};
 win.clearTimeout=fn=>timers.delete(fn);
 doc.closest=()=>({href:url});
 installMapsFallback(doc,win);
 const tap=(opts={})=>doc.dispatchEvent(Object.assign(new Event('click',{cancelable:true}),{button:0,...opts}));
 return {win,doc,opened,tap,run:()=>[...timers].forEach(fn=>fn())};
}
test('tap starts Maps synchronously, without a dialog and falls back once if still visible',()=>{
 const {tap,run,opened}=setup();assert.equal(tap(),false);assert.deepEqual(opened,[direct]);run();run();assert.deepEqual(opened,[direct,url]);
});
test('failed app launch leaves HTTPS click intact',()=>{
 const {tap,run,win}=setup();win.location.assign=()=>{throw Error('blocked')};assert.equal(tap(),true);run();
});
test('switching apps or leaving cancels fallback even after returning',()=>{
 for(const type of ['visibilitychange','pagehide']){
  const {win,doc,tap,run,opened}=setup();tap();
  doc.hidden=true;(type==='pagehide'?win:doc).dispatchEvent(new Event(type));
  doc.hidden=false;run();assert.deepEqual(opened,[direct]);
 }
});
test('modified clicks, unrelated URLs and subsequent clicks do not trigger duplicate redirects',()=>{
 const {doc,tap,run,opened}=setup();assert.ok(tap({metaKey:true}));doc.closest=()=>({href:'https://example.com/'});assert.ok(tap());run();assert.deepEqual(opened,[]);
 const second=setup();second.tap();second.doc.closest=()=>null;second.tap();second.run();assert.deepEqual(second.opened,[direct]);
});
