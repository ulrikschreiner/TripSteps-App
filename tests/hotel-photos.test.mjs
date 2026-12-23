import test from 'node:test';
import assert from 'node:assert/strict';
import {hotelPhotos,hotelQuery} from '../hotel-photos.mjs';
import {saveAccommodations,validateDB,LocalRepository} from '../domain.mjs';
import {photoFor} from '../photos.mjs';
import {seed} from './seed.mjs';
const manual={kind:'manual',src:'data:image/jpeg;base64,AAAA'};
const photo={kind:'commons',src:'https://upload.wikimedia.org/h.jpg',source:'https://commons.wikimedia.org/wiki/File:H.jpg',license:'CC BY 4.0',author:'A',title:'Hotel'};
function fixture(){
 const controls={},button={};
 const root={isConnected:true,querySelector:k=>controls[k]??={hidden:k==='.hotel-search',value:'',setAttribute(){},replaceChildren(){},scrollIntoView(){},querySelectorAll:()=>[button]}};
 return {root,controls,button};
}
const dialog={open:true,querySelector:()=>({value:'Paris, France'})};
const photoHTML=p=>p?.src||'';
test('Hotel search uses the name and destination without duplicating the city',()=>{
 assert.equal(hotelQuery({name:'Hotel Seine'},'Paris, France'),'Hotel Seine Paris');
 assert.equal(hotelQuery({name:'Hotel Paris'},'Paris, France'),'Hotel Paris');
});
test('Automatic selection stays in the draft until save, retains attribution and individual stop photos',async()=>{
 const db=seed(),id=db.trips[0].id;
 const [hotel]=saveAccommodations(db,id,[{name:'Hotel Seine',query:'Paris',image:manual}]);
 const draft={...hotel};
 const {root,controls,button}=fixture();
 const ui=hotelPhotos({dialog,photoHTML,search:async q=>{assert.equal(q,'Hotel Seine Paris');return [photo]}});
 ui.mount(root,draft);
 controls['.hotel-find'].onclick();
 await new Promise(resolve=>setImmediate(resolve));
 button.onclick();
 assert.equal(hotel.image,manual);assert.equal(draft.image,photo);
 saveAccommodations(db,id,[draft]);
 assert.equal(hotel.image,photo);
 assert.equal(photoFor({},hotel),photo);assert.equal(photoFor({image:manual},hotel),manual);
 const mem=new Map(),repo=new LocalRepository({getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)});
 repo.save(db);assert.deepEqual(repo.load().places.find(p=>p.id===hotel.id).image,photo);
 controls['.hotel-clear'].onclick();
 assert.equal(hotel.image,photo);saveAccommodations(db,id,[draft]);assert.equal(hotel.image,undefined);
});
test('New accommodation upload survives list redraw and saves on the correct hotel',async()=>{
 const db=seed(),id=db.trips[0].id;
 const draft=[{name:'A'},{name:'B'}];
 const {root,controls}=fixture();
 let finish;
 const ui=hotelPhotos({dialog,photoHTML,compress:()=>new Promise(r=>finish=r)});
 ui.mount(root,draft[1]);
 controls['[type=file]'].files=[{}];
 const upload=controls['[type=file]'].onchange();
 assert.ok(ui.busy(draft));
 const next=fixture();ui.mount(next.root,draft[1]);
 finish(manual);await upload;
 assert.equal(ui.busy(draft),false);
 assert.equal(next.controls['.hotel-preview'].innerHTML,manual.src);
 const [a,b]=saveAccommodations(db,id,draft);
 assert.equal(a.image,undefined);assert.equal(b.image,manual);assert.ok(validateDB(db));
});
test('Invalid files and search failures preserve the previous image',async()=>{
 const hotel={name:'Hotel',image:photo},f=fixture();
 const fail=async()=>{throw Error('Fejl')};
 const ui=hotelPhotos({dialog,photoHTML,compress:fail,search:fail});
 ui.mount(f.root,hotel);
 f.controls['[type=file]'].files=[{}];await f.controls['[type=file]'].onchange();
 assert.equal(ui.busy([hotel]),false);assert.equal(hotel.image,photo);
 f.controls['.hotel-find'].onclick();await new Promise(r=>setImmediate(r));
 assert.match(f.controls['.hotel-results'].textContent,/Kunne ikke/);
 assert.equal(hotel.image,photo);
});
