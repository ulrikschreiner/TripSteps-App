import test from 'node:test';
import assert from 'node:assert/strict';
import {qrPath} from '../vendor/qr/qr.mjs';
import {attachScanner,decodeFrame} from '../scan.mjs';
import {parseLink} from '../share-ui.mjs';
import {shareOrigin} from '../share-config.mjs';
import {randomToken,appendCopy,snapshot,seal} from '../share-data.mjs';
import {LocalRepository} from '../domain.mjs';
import {seed} from './seed.mjs';
const shareId=randomToken(24);
const link=shareOrigin+'/#trip='+shareId+'.'+randomToken(32);
function globals(t,items){
 for(const [name,value] of Object.entries(items)){
  const old=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]});
 }
}
test('Real TripSteps QR from the sharing dialog decodes to the original URL',async()=>{
 const {size,d}=qrPath(link),scale=7,width=size*scale;
 const data=new Uint8ClampedArray(width*width*4).fill(255);
 for(const [,x,y] of d.matchAll(/M(\d+) (\d+)h/g)){
  for(let i=0;i<scale;i++)for(let j=0;j<scale;j++){
   const k=((Number(y)*scale+i)*width+Number(x)*scale+j)*4;
   data[k]=data[k+1]=data[k+2]=0;
  }
 }
 const canvas={getContext:()=>({drawImage(){},getImageData(){return {data,width,height:width}}})};
 const value=await decodeFrame({videoWidth:width,videoHeight:width},canvas);
 assert.equal(value,link);assert.equal(parseLink(value).id,shareId);
 assert.throws(()=>parseLink('https://example.com/#trip=x.y'));
});
function camera(t,open,read){
 const dialog=Object.assign(new EventTarget(),{open:true});
 const video={isConnected:true,play:async()=>{},scrollIntoView(){}},start={},message={},picture={};
 globals(t,{document:Object.assign(new EventTarget(),{createElement:()=>({})}),window:new EventTarget(),navigator:{mediaDevices:{getUserMedia:open}}});
 let selected;
 attachScanner({dialog,video,start,picture,message,accept:value=>{selected=value;return true},read});
 return {dialog,video,start,message,selected:()=>selected};
}
test('Camera requests video only and stops immediately on a match',async t=>{
 let stopped=0;
 const ui=camera(t,async options=>{assert.equal(options.audio,false);return {getTracks:()=>[{stop(){stopped++}}]}},async()=>link);
 await ui.start.onclick();await new Promise(r=>setImmediate(r));
 assert.equal(ui.selected(),link);assert.equal(stopped,1);assert.equal(ui.video.srcObject,null);
});
test('Closing before permission is granted still releases the camera',async t=>{
 let allow,stopped=false;
 const ui=camera(t,()=>new Promise(r=>allow=r),async()=>link);
 const pending=ui.start.onclick();
 ui.dialog.open=false;ui.dialog.dispatchEvent(new Event('close'));
 allow({getTracks:()=>[{stop(){stopped=true}}]});await pending;
 assert.equal(stopped,true);assert.equal(ui.selected(),undefined);
});
test('Denied camera permission leaves link entry available',async t=>{
 const ui=camera(t,async()=>{throw new DOMException('Denied','NotAllowedError')});
 await ui.start.onclick();assert.match(ui.message.textContent,/indsæt linket/);assert.equal(ui.video.hidden,true);
});
test('Unconfirmed writes cannot report a successful import',()=>{
 const repo=new LocalRepository({getItem:()=>null,setItem(){}});
 repo.load();assert.throws(()=>repo.save(seed(),{verify:true}),/bekræfte/);
});
test('Installed app imports a real encrypted snapshot and opens it after restart, retaining existing trip',async t=>{
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const original=seed(),source=seed();source.trips[0].name='Rejse fra familien';
 const {body,key}=await seal(snapshot(source,source.trips[0].id));
 const href=shareOrigin+'/#trip='+shareId+'.'+key;
 store.set('tripsteps.db.v1',JSON.stringify(original));
 const controls={},app={},dialog=Object.assign(new EventTarget(),{
  classList:{remove(){}},querySelector:k=>controls[k]??={isConnected:true,value:k==='#incoming'?href:'',click(){this.onclick()}},
  showModal(){this.open=true},close(){this.open=false}
 });
 const doc=Object.assign(new EventTarget(),{createElement:()=>({}),querySelector:s=>s==='#app'?app:s==='#dialog'?dialog:new EventTarget()});
 const location={hash:new URL(href).hash,href,pathname:'/'};
 const win=Object.assign(new EventTarget(),{location,history:{replaceState(){location.hash=''}}});
 globals(t,{window:win,document:doc,navigator:{standalone:true,userAgent:'iPhone Safari',onLine:true},localStorage:storage,requestAnimationFrame:()=>{},fetch:async()=>new Response(body,{headers:{'x-tripsteps':'1'}})});
 await import('../app.mjs?installed-import');
 for(let i=0;!controls['#add-copy']&&i<50;i++)await new Promise(r=>setTimeout(r,5));
 assert.match(dialog.innerHTML,/i TripSteps på hjemmeskærmen/);
 controls['#add-copy'].click();
 const saved=new LocalRepository(storage).load();
 assert.equal(saved.trips.length,2);assert.deepEqual(saved.trips[0],original.trips[0]);
 assert.equal(store.get('tripsteps.active.v1'),saved.trips[1].id);
 app.innerHTML='';
 await import('../app.mjs?installed-restart');
 assert.match(app.innerHTML,/<h1>Rejse fra familien<\/h1>/);
 assert.doesNotMatch(app.innerHTML,/data-action="receive-trip"/);
 assert.match(app.innerHTML,/＋ Ny rejse/);
});
test('iPhone browser offers a copy link for the installed app even on a repeat visit',async t=>{
 const {sharing}=await import('../share-ui.mjs');
 let copied;
 globals(t,{window:new EventTarget(),document:Object.assign(new EventTarget(),{createElement:()=>({})}),navigator:{userAgent:'iPhone Safari',clipboard:{writeText:async text=>{copied=text}}}});
 const controls={},dialog={removeEventListener(){},classList:{remove(){}},showModal(){this.open=true},querySelector:k=>controls[k]??={value:k==='#incoming'?link:'',click(){this.onclick()}}};
 const share=sharing({dialog,db:()=>({trips:[{id:'one',importedLink:shareId}]}),E:x=>x,btn:()=>'',open:()=>{}});
 await share.receive(link);
 assert.match(dialog.innerHTML,/Allerede gemt i browseren/);
 await controls['#transfer-link'].onclick();
 assert.equal(copied,link);
});

test('New trip chooser offers manual, receive and PDF in that order; receive opens its own flow',async()=>{
 const {makeImportUI}=await import('../import-ui.mjs');
 const controls={},calls=[];
 const dialog={querySelector:k=>controls[k]??={}};
 let title,body;
 const ui=makeImportUI({dialog,modal:(t,b)=>{title=t;body=b},manual:()=>calls.push('manual'),receive:()=>calls.push('receive')});
 ui.chooser();
 assert.equal(title,'Ny rejse');
 assert.deepEqual([...body.matchAll(/id="(new-[^"]+)"/g)].map(m=>m[1]),['new-manual','new-receive','new-pdf']);
 assert.equal(controls['button[type="submit"]'].hidden,true);
 controls['#new-manual'].onclick();
 controls['#new-receive'].onclick();
 assert.deepEqual(calls,['manual','receive']);
 assert.equal(typeof controls['#new-pdf'].onclick,'function');
});
