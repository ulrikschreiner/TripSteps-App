import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,appendCopy,seal,unseal,randomToken} from '../share-data.mjs';
import {parseLink} from '../share-ui.mjs';
import {shareOrigin} from '../share-config.mjs';
import {qrPath} from '../vendor/qr/qr.mjs';
import {seed} from './seed.mjs';
import {createTrip,validateDB} from '../domain.mjs';
import worker from '../worker/index.js';
const origin='https://tripsteps.jammycube64.chatgpt.site';
function fixture(){
 const db=seed(),t=db.trips[0],p=db.places.find(p=>p.category==='hotel');
 t.accommodationIds=[p.id];t.testPlan='secret-marker';
 t.coverImage=p.image={kind:'manual',src:'data:image/jpeg;base64,AAAA'};
 db.stops[0].note='Test note';db.stops[0].completed=true;
 createTrip(db,{name:'Other confidential trip',destination:'Paris',start:'2027-06-01',end:'2027-06-02'});
 return {db,t,p};
}
test('Only selected trip, no profile, notes or photos when excluded',()=>{
 const {db,t}=fixture();
 const s=snapshot(db,t.id,{images:false,notes:false});
 assert.doesNotMatch(JSON.stringify(s),/Testprofil|secret-marker|Test note|Other confidential trip|base64|ownerId/);
 assert.equal(s.days.length,8);assert.equal(s.stops.length,57);assert.equal(s.places.length,50);
 assert.ok(s.stops.every(x=>!x.completed&&!x.note&&!x.transport));
});
test('Import is additive, rewires hotels and stops, avoids cross-trip id collisions and duplicate imports',()=>{
 const {db,t,p}=fixture(),data=snapshot(db,t.id),before=structuredClone(db);
 const {next,id}=appendCopy(db,data,'link');
 assert.deepEqual(db,before);assert.ok(validateDB(next));assert.equal(next.trips.length,3);
 assert.notEqual(id,t.id);
 const hotel=next.trips.at(-1).accommodationIds[0];
 assert.notEqual(hotel,p.id);assert.deepEqual(next.places.find(x=>x.id===hotel).image,p.image);
 assert.equal(next.stops.filter(s=>s.tripId===id).length,57);
 assert.ok(next.stops.some(s=>s.tripId===id&&s.placeId===hotel));
 assert.throws(()=>appendCopy(next,data,'link'));
 data.stops[0].dayId='missing';assert.throws(()=>appendCopy(db,data,'bad'));
});
test('QR payload and pasted links use only the correct host',()=>{
 const id=randomToken(24),key=randomToken(32),url=shareOrigin+'/#trip='+id+'.'+key;
 assert.deepEqual(parseLink(url),{id,key});
 assert.throws(()=>parseLink(url.replace(shareOrigin,'https://other.invalid')));
 assert.throws(()=>parseLink(url.slice(0,-1)));
 const qr=qrPath(url);assert.ok(qr.size>30&&qr.d.length>100);
});
function mock(){
 const rows=new Map(),jobs=[];
 const BUCKET={async put(k,body,opt){rows.set(k,{body,...opt})},async list(){return {objects:[...rows].map(([key,row])=>({key,...row}))}},async delete(k){for(const i of [k].flat())rows.delete(i)},async get(k){return rows.get(k)},async head(k){return rows.get(k)}};
 const call=async(method,path,manage,body)=>worker.fetch(new Request(origin+'/api/trips'+path,{method,headers:{Origin:origin,'Content-Type':'application/octet-stream','X-Manage':manage||''},body}),{BUCKET},{waitUntil:p=>jobs.push(p)});
 return {rows,call};
}
test('Encrypted share round trip, wrong key, revocation and no caching',async()=>{
 const {db,t}=fixture(),data=snapshot(db,t.id),{key,body}=await seal(data);
 const {call,rows}=mock(),manage=randomToken(32);
 assert.equal((await call('POST','','',body)).status,403);
 const {id,expires}=await (await call('POST','',manage,body)).json();
 assert.ok(Math.abs(expires-Date.now()-604800000)<3000);
 const res=await call('GET','/'+id);
 assert.match(res.headers.get('Cache-Control'),/no-store/);
 const bytes=new Uint8Array(await res.arrayBuffer());
 assert.doesNotMatch(new TextDecoder().decode(bytes),/Eksempelrejse|Test note/);
 assert.deepEqual(await unseal(bytes,key),data);
 await assert.rejects(unseal(bytes,randomToken(32)));
 assert.equal((await call('DELETE','/'+id,randomToken(32))).status,403);
 assert.equal((await call('DELETE','/'+id,manage)).status,204);
 assert.equal(rows.size,0);assert.equal((await call('GET','/'+id)).status,404);
});
test('Expired links deny reads and remove the encrypted object',async()=>{
 const {call,rows}=mock();
 const {id}=await (await call('POST','',randomToken(32),new Uint8Array(100))).json();
 rows.get('trip/'+id).customMetadata.expires='0';
 assert.equal((await call('GET','/'+id)).status,410);
 assert.equal(rows.size,0);
});
test('Guest sharing rejects cross-origin writes, oversized requests and enumeration',async()=>{
 const {call}=mock();
 const cross=await worker.fetch(new Request(origin+'/api/trips',{method:'POST',headers:{Origin:'https://example.net','X-Manage':randomToken(32)}}),{});
 assert.equal(cross.status,403);
 assert.equal((await call('POST','',randomToken(32),new Uint8Array(6000029))).status,413);
 assert.equal((await call('GET','')).status,405);
});
test('The public endpoint never serves the old private itinerary',async()=>{
 const res=await worker.fetch(new Request(origin+'/new-york.mjs'),{});
 assert.equal(res.status,404);
});
test('A guest can create and import a snapshot in an unrelated browser without a login',async()=>{
 const {db,t}=fixture();
 const {key,body}=await seal(snapshot(db,t.id,{notes:false}));
 const {call}=mock();
 const {id}=await (await call('POST','',randomToken(32),body)).json();
 const link=parseLink(shareOrigin+'/#trip='+id+'.'+key);
 const res=await call('GET','/'+link.id);
 const data=await unseal(new Uint8Array(await res.arrayBuffer()),link.key);
 const guest={version:1,profile:{id:'another-device',name:''},trips:[],places:[],days:[],stops:[]};
 const {next}=appendCopy(guest,data,id);
 assert.equal(next.trips[0].ownerId,'another-device');
 assert.equal(next.trips.length,1);assert.equal(next.stops.length,57);
 assert.ok(next.stops.every(s=>!s.note&&!s.transport));
 assert.equal(guest.trips.length,0);
});
