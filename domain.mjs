import {validGuide} from './point-guide.mjs';
import {validPhoto,validCoverPhoto} from './photos.mjs';
export const VERSION=1;
export const modes={unset:'Vælg transportform',walking:'Til fods',transit:'PATH / Subway / tog',driving:'Bil / taxa',bicycling:'Cykel',none:'Ingen transport'};
export const categories={sight:'Seværdighed',food:'Mad & drikke',hotel:'Hotel',transport:'Transport',activity:'Aktivitet',other:'Andet'};
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export function createTrip(db,{name,destination,start,end,travelers}) {
 const trip={id:uid(),ownerId:db.profile.id,name,destination,start,end,travelers:travelers==null||travelers===''?null:Number(travelers),createdAt:new Date().toISOString()};
 db.trips.push(trip);
 let d=new Date(start+'T12:00:00Z'),last=new Date(end+'T12:00:00Z'),i=0;
 while(d<=last&&i++<370){db.days.push({id:uid(),tripId:trip.id,date:d.toISOString().slice(0,10),title:''});d.setUTCDate(d.getUTCDate()+1)}
 return trip;
}
export function daysFor(db,tripId){return db.days.filter(x=>x.tripId===tripId).sort((a,b)=>a.date.localeCompare(b.date))}
export function accommodationsFor(db,tripId){
 const t=db.trips.find(x=>x.id===tripId);return (t?.accommodationIds||[]).map(id=>db.places.find(p=>p.id===id&&p.tripId===tripId)).filter(Boolean);
}
export function saveAccommodations(db,tripId,draft){
 const t=db.trips.find(x=>x.id===tripId);if(!t)return [];
 const ids=[],normalize=v=>String(v||'').trim().toLowerCase();
 for(const entry of draft){
  const name=String(entry.name||'').trim(),query=String(entry.query||name).trim();
  if(!name)continue;
  let p=db.places.find(x=>x.id===entry.id&&x.tripId===tripId);
  if(!p)p=db.places.find(x=>x.tripId===tripId&&x.category==='hotel'&&normalize(x.name)===normalize(name)&&normalize(x.query)===normalize(query));
  if(!p){p={id:uid(),tripId,name,query,category:'hotel'};db.places.push(p)}
  if(Object.hasOwn(entry,'image')&&validPhoto(entry.image)){
   if(entry.image===null)delete p.image;
   else if(entry.image)p.image=entry.image;
  }
  if(!ids.includes(p.id))ids.push(p.id);
 }
 t.accommodationIds=ids;return accommodationsFor(db,tripId);
}
export function stopsFor(db,dayId){return db.stops.filter(x=>x.dayId===dayId).sort((a,b)=>a.order-b.order)}
export function placeFor(db,stop){return db.places.find(x=>x.id===stop.placeId)}
export function mapsSearch(place){return 'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:place.query||place.name})}
export function mapsRoute(from,to,mode){if(!to||mode==='none'||(from&&mode==='unset'))return '';const q={api:'1',destination:to.query||to.name};if(mode&&mode!=='unset')q.travelmode=mode;if(from)q.origin=from.query||from.name;return 'https://www.google.com/maps/dir/?'+new URLSearchParams(q)}
export function insertStop(db,day,{placeId,name,query,category,time,mode,note,transport,completed=false}){
 let p=db.places.find(x=>x.id===placeId);
 if(!p){p={id:uid(),tripId:day.tripId,name,query:query||name,category:category||'other'};db.places.push(p)}
 const s={id:uid(),tripId:day.tripId,dayId:day.id,placeId:p.id,time:time||'',mode:mode||'unset',note:note||'',transport:transport||'',completed,order:stopsFor(db,day.id).length};
 db.stops.push(s);return s;
}
export function localDate(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')}
export function initialDay(db,tripId,today=localDate()){const ds=daysFor(db,tripId);return ds.find(d=>d.date===today)?.id||ds[0]?.id}
export function nextStop(items){return items.find(s=>!s.completed)||null}
export function legsFor(db,dayId){const items=stopsFor(db,dayId);return items.slice(1).map((s,i)=>({s,previous:items[i],from:placeFor(db,items[i]),to:placeFor(db,s)})).filter(l=>l.from&&l.to)}
export function removeLeg(db,id){
 const s=db.stops.find(x=>x.id===id);
 if(!s||s.legDeleted||!legsFor(db,s.dayId).some(l=>l.s.id===id))return false;
 Object.assign(s,{mode:'none',transport:'',durationMinutes:null,distanceKm:null,routeReview:false,legDeleted:true});
 return true;
}
export function legOrigins(db,dayId){return new Map(legsFor(db,dayId).map(l=>[l.s.id,l.previous.id]))}
export function reviewChangedLegs(db,dayId,before){for(const l of legsFor(db,dayId)){if(before.has(l.s.id)&&before.get(l.s.id)===l.previous.id)continue;if(l.s.legDeleted){delete l.s.legDeleted;l.s.mode='unset';continue}if((l.s.mode!=='unset'&&l.s.mode!=='none')||l.s.transport||l.s.durationMinutes||l.s.distanceKm)l.s.routeReview=true}}
export function reorder(db,id,delta){const s=db.stops.find(x=>x.id===id);if(!s)return;const items=stopsFor(db,s.dayId),i=items.findIndex(x=>x.id===id),j=i+delta;if(j<0||j>=items.length)return;const before=legOrigins(db,s.dayId);[items[i],items[j]]=[items[j],items[i]];items.forEach((v,n)=>v.order=n);reviewChangedLegs(db,s.dayId,before)}
export function removeStop(db,id){const s=db.stops.find(x=>x.id===id),before=s?legOrigins(db,s.dayId):null;db.stops=db.stops.filter(x=>x.id!==id);if(s){stopsFor(db,s.dayId).forEach((v,n)=>v.order=n);reviewChangedLegs(db,s.dayId,before)}}
export function removeTrip(db,id){for(const k of ['days','places','stops'])db[k]=db[k].filter(v=>v.tripId!==id);db.trips=db.trips.filter(v=>v.id!==id)}
export function validateDB(db){
 const list=['trips','days','places','stops'];if(!db||db.version!==VERSION||typeof db.profile?.id!=='string'||typeof db.profile?.name!=='string'||!list.every(k=>Array.isArray(db[k])))return false;
 const unique=k=>db[k].every(x=>x&&typeof x.id==='string')&&new Set(db[k].map(x=>x.id)).size===db[k].length;
 const str=(x,keys)=>keys.every(k=>typeof x[k]==='string');
 return list.every(unique)&&db.trips.every(x=>validCoverPhoto(x.coverImage)&&str(x,['name','destination','start','end','ownerId'])&&(x.travelers==null||Number.isFinite(x.travelers))&&(x.accommodationIds===undefined||(Array.isArray(x.accommodationIds)&&new Set(x.accommodationIds).size===x.accommodationIds.length&&x.accommodationIds.every(id=>typeof id==='string'&&db.places.some(p=>p.id===id&&p.tripId===x.id)))))&&db.days.every(x=>str(x,['tripId','date','title'])&&db.trips.some(t=>t.id===x.tripId))&&db.places.every(x=>validPhoto(x.image)&&str(x,['tripId','name','query','category'])&&db.trips.some(t=>t.id===x.tripId))&&db.stops.every(x=>validGuide(x.guide)&&validPhoto(x.image)&&str(x,['tripId','dayId','placeId','time','mode','note','transport'])&&typeof x.completed==='boolean'&&(x.durationMinutes==null||(Number.isInteger(x.durationMinutes)&&x.durationMinutes>0&&x.durationMinutes<=10080))&&(x.distanceKm==null||(Number.isFinite(x.distanceKm)&&x.distanceKm>0&&x.distanceKm<=50000))&&(x.routeReview===undefined||typeof x.routeReview==='boolean')&&(x.legDeleted===undefined||typeof x.legDeleted==='boolean')&&Number.isFinite(x.order)&&db.days.some(d=>d.id===x.dayId&&d.tripId===x.tripId)&&db.places.some(p=>p.id===x.placeId&&p.tripId===x.tripId));
}
export class LocalRepository{
 constructor(storage){this.backend=storage;this.key='tripsteps.db.v1';this.legacyKey='itineriqo.db.v1'}
 get storage(){return this.backend??globalThis.localStorage}
 snapshot(){
  const raw=this.storage.getItem(this.key);
  return raw!=null?{key:this.key,raw}:{key:this.legacyKey,raw:this.storage.getItem(this.legacyKey)??null};
 }
 load(){
  this.blocked=true;
  this.original=undefined;
  const snapshot=this.snapshot();
  this.original=snapshot;
  const data=snapshot.raw===null?null:JSON.parse(snapshot.raw);
  if(snapshot.raw!==null&&!validateDB(data))throw Error('Ugyldige rejsedata');
  this.blocked=false;
  return data;
 }
 save(db,{restore=false,verify=false}={}){
  if(!validateDB(db))throw Error('Ugyldige rejsedata');
  if(!this.original&&!this.blocked)this.load();
  if(!this.original||(this.blocked&&!restore))throw Error('Lagring er låst');
  const raw=JSON.stringify(db),current=this.snapshot();
  if(current.key!==this.original.key||current.raw!==this.original.raw)
   throw Object.assign(Error('Rejsedata er ændret i et andet vindue.'),{code:'conflict'});
  this.storage.setItem(this.key,raw);
  if(verify&&this.storage.getItem(this.key)!==raw)throw Error('Kunne ikke bekræfte lagring');
  this.original={key:this.key,raw};
  this.blocked=false;
 }
}
