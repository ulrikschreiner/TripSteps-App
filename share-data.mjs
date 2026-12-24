import {guideForShare} from './point-guide.mjs';
import {uid,validateDB} from './domain.mjs';
const pick=(item,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));
function photo(value){
 if(!value)return value;
 return pick(value,'kind src author title source license licenseUrl');
}
function copyFields(item,fields,images){
 const result=pick(item,fields);
 if(images&&Object.hasOwn(item,'image'))result.image=photo(item.image);
 return result;
}
export function snapshot(db,id,{images=true,notes=true}={}){
 const trip=db.trips.find(t=>t.id===id);
 if(!trip)throw Error('Rejsen findes ikke længere.');
 const rows=k=>db[k].filter(row=>row.tripId===id);
 const t=pick(trip,'id name destination start end travelers accommodationIds');
 if(images&&trip.coverImage)t.coverImage=photo(trip.coverImage);
 const days=rows('days').map(d=>pick(d,'id tripId date title'));
 const places=rows('places').map(p=>copyFields(p,'id tripId name query category',images));
 const stops=rows('stops').map(s=>({...copyFields(s,'id tripId dayId placeId time mode order durationMinutes distanceKm routeReview legDeleted',images),...(guideForShare(s.guide,notes,images)?{guide:guideForShare(s.guide,notes,images)}:{}),note:notes?s.note:'',transport:notes?s.transport:'',completed:false}));
 return {version:1,trip:t,days,places,stops};
}
export function unpack(data){
 const error=()=>{throw Error('Linket indeholder ikke en gyldig rejse.')};
 if(data?.version!==1||!data.trip||!Array.isArray(data.days)||!data.days.length||data.days.length>370||!Array.isArray(data.stops)||!Array.isArray(data.places)||data.places.length>5000||data.stops.length>5000)error();
 const db={version:1,profile:{id:'guest',name:''},trips:[{...data.trip,ownerId:'guest'}],days:data.days,places:data.places,stops:data.stops};
 const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
 if(!validateDB(db)||!date(data.trip.start)||!date(data.trip.end)||data.days.some(d=>!date(d.date)))error();
 return snapshot(db,data.trip.id);
}
export function appendCopy(db,raw,shareId){
 const data=unpack(raw);
 if(db.trips.some(t=>t.importedLink===shareId))throw Error('Denne kopi er allerede tilføjet.');
 const id=uid(),days=new Map(),places=new Map();
 const copy=(item,map)=>{const copy={...item,id:uid(),tripId:id};map?.set(item.id,copy.id);return copy};
 const next={...db,trips:[...db.trips],days:[...db.days],places:[...db.places],stops:[...db.stops]};
 for(const d of data.days)next.days.push(copy(d,days));
 for(const p of data.places)next.places.push(copy(p,places));
 for(const s of data.stops)next.stops.push({...copy(s),dayId:days.get(s.dayId),placeId:places.get(s.placeId)});
 const t={...data.trip,id,ownerId:db.profile.id,importedLink:shareId,createdAt:new Date().toISOString(),accommodationIds:(data.trip.accommodationIds||[]).map(x=>places.get(x))};
 next.trips.push(t);
 if(!validateDB(next))throw Error('Rejsen kunne ikke tilføjes.');
 return {next,id};
}
const token=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export const randomToken=n=>token(crypto.getRandomValues(new Uint8Array(n)));
async function keyFor(key){
 if(!/^[a-zA-Z0-9_-]{43}$/.test(key))throw Error('Ugyldig nøgle.');
 const raw=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
export async function seal(data){
 const key=randomToken(32),iv=crypto.getRandomValues(new Uint8Array(12));
 const plain=new TextEncoder().encode(JSON.stringify(data));
 if(plain.length>6000000)throw Error('Rejsen er for stor. Prøv uden billeder.');
 const bytes=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFor(key),plain));
 const body=new Uint8Array(bytes.length+12);
 body.set(iv);body.set(bytes,12);
 return {key,body};
}
export async function unseal(body,key){
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12)},await keyFor(key),body.slice(12));
 return unpack(JSON.parse(new TextDecoder().decode(clear)));
}
