import test from 'node:test';
import assert from 'node:assert/strict';
import {steps,swipeStep,needsIntro} from '../intro.mjs';
test('intro has five steps, horizontal gestures advance or return',()=>{
 assert.equal(steps.length,5);
 assert.equal(swipeStep(-90,16),1);
 assert.equal(swipeStep(65,-20),-1);
 assert.equal(swipeStep(10,4),0);
 assert.equal(swipeStep(-80,110),0);
});
test('intro completion is stored independently of trip data',t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage});
 const state=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>state.get(k)}});
 assert.equal(needsIntro(),true);
 state.set('tripsteps.intro.v1','done');
 assert.equal(needsIntro(),false);
});

import {openIntro} from '../intro.mjs';
test('The third slide demonstrates both photo options and supports navigation and replay',t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'document');
 t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document});
 const parts={},dots=steps.map(()=>({setAttribute(k,v){this[k]=v}}));
 const dialog={dataset:{},querySelector:s=>parts[s]??={focus(){}},querySelectorAll:()=>dots,showModal(){this.open=true},close(){this.open=false}};
 Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelector:()=>dialog}});
 openIntro({hasTrips:true,replay:true,icon:()=>'',create:()=>assert.fail('replay must not create a trip')});
 parts['.tour-next'].onclick();
 parts['.tour-next'].onclick();
 assert.equal(dialog.dataset.step,2);
 assert.equal(dots[2]['aria-current'],'step');
 assert.match(parts['.tour-copy'].innerHTML,/Giv din rejse liv/);
 for(const caption of ['Moraine Lake','Johnston Canyon','Banff Gondola','Hent billeder til alle steder','Tilføj egne billeder'])assert.ok(parts['.tour-art'].innerHTML.includes(caption));
 dialog.ontouchstart({touches:[{clientX:240,clientY:100}]});
 dialog.ontouchend({changedTouches:[{clientX:40,clientY:95}]});
 assert.equal(dialog.dataset.step,3);
 parts['.tour-back'].onclick();
 assert.equal(dialog.dataset.step,2);
 dots[4].onclick();
 parts['.tour-next'].onclick();
 assert.equal(dialog.open,false);
});
