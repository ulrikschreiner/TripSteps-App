import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
for(const mode of ['planning','travel']){
 test('Only legs have Maps links in '+mode,async t=>{
  const db=seed();db.profile.planMode=mode;
  const app={},dialog=new EventTarget();
  const doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:dialog});
  const env={document:doc,window:new EventTarget(),navigator:{userAgent:'iPhone Safari',onLine:true},localStorage:{getItem:()=>JSON.stringify(db),setItem(){}},requestAnimationFrame:()=>{}};
  for(const [key,value] of Object.entries(env)){
   const prev=Object.getOwnPropertyDescriptor(globalThis,key);
   Object.defineProperty(globalThis,key,{value,configurable:true});
   t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
  }
  await import('../app.mjs?mode='+mode);
  const html=app.innerHTML;
  assert.doesNotMatch(html,/Navigér til stedet|Vis sted|Åbn i browser/);
  const cards=[...html.matchAll(/<article id="point-.*?<\/article>/gs)];
  assert.ok(cards.length>1);
  for(const [card] of cards){
   assert.doesNotMatch(card,/google\.com\/maps/);
   assert.match(card,/complete-btn/);
   assert.equal(card.includes('stop-menu'),mode==='planning');
  }
  assert.match(html,/class="leg-actions"><a [^>]+origin=[^>]+data-maps-ios>Vis etape i Maps/);
 });
}
