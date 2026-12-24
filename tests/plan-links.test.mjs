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

test('Deleting a transport leg from its edit dialog removes it in both views and keeps the stops',async t=>{
 const db=seed(),trip=db.trips[0],day=db.days.find(x=>x.tripId===trip.id);
 const stops=db.stops.filter(s=>s.dayId===day.id).sort((a,b)=>a.order-b.order);
 const target=stops[1];
 target.mode='walking';target.transport='DELETE-ONLY-THIS-TRANSPORT';
 const store=new Map([['tripsteps.db.v1',JSON.stringify(db)]]);
 const app={},toast={},dialog=Object.assign(new EventTarget(),{classList:{remove(){}},showModal(){this.open=true},close(){this.open=false}});
 const doc=Object.assign(new EventTarget(),{querySelector:s=>s==='#app'?app:s==='#dialog'?dialog:toast,querySelectorAll:()=>[]});
 const env={document:doc,window:new EventTarget(),navigator:{userAgent:'iPhone Safari',onLine:true},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},requestAnimationFrame:()=>{},confirm:()=>true};
 for(const [key,value] of Object.entries(env)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]});
 }
 await import('../app.mjs?delete-leg');
 const click=(action,id,view)=>{const event=new Event('click');Object.defineProperty(event,'target',{value:{closest:selector=>selector==='[data-action]'?{dataset:{action,id,view},closest:()=>null}:null}});doc.dispatchEvent(event)};
 assert.match(app.innerHTML,/DELETE-ONLY-THIS-TRANSPORT/);
 click('edit-leg',target.id);
 assert.match(dialog.innerHTML,/Slet transportetape/);
 click('delete-leg',target.id);
 assert.doesNotMatch(app.innerHTML,/DELETE-ONLY-THIS-TRANSPORT/);
 assert.equal(app.innerHTML.includes('id="point-'+target.id+'"'),true);
 assert.equal(app.innerHTML.includes('id="point-'+stops[0].id+'"'),true);
 const saved=JSON.parse(store.get('tripsteps.db.v1'));
 assert.equal(saved.stops.find(s=>s.id===target.id).legDeleted,true);
 assert.equal(saved.stops.length,db.stops.length);
 click('view',undefined,'routes');
 assert.doesNotMatch(app.innerHTML,/DELETE-ONLY-THIS-TRANSPORT/);
 assert.equal(app.innerHTML.includes('data-action="edit-leg" data-id="'+target.id+'"'),false);
});
