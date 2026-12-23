import {searchPhotos,validPhoto} from './photos.mjs';

export async function fillPlacePhotos({db,tripId,save,signal,progress=()=>{},search=searchPhotos,delay=650}){
 const trip=db.trips.find(t=>t.id===tripId);
 const places=db.places.filter(p=>p.tripId===tripId&&!p.image);
 const state={total:places.length,done:0,saved:0,errors:0,reason:''};
 let failures=0,stop;
 const cancelled=new Promise(resolve=>{stop=()=>resolve([])});
 signal.addEventListener('abort',stop,{once:true});
 try{
  for(const p of places){
   if(signal.aborted)break;
   if(p.image||!db.places.includes(p))continue;
   progress({...state},p.name);
   const name=(p.query||p.name).split(',')[0].trim();
   const city=trip.destination.split(',')[0].trim();
   const query=[name||p.name,name.toLowerCase().includes(city.toLowerCase())?'':city].join(' ').trim().slice(0,160);
   let photo;
   try{
    const candidates=await Promise.race([search(query),cancelled]);
    photo=candidates.find(x=>x&&validPhoto(x));
    failures=0;
   }catch{state.errors++;failures++}
   if(signal.aborted)break;
   if(photo&&!p.image&&db.places.includes(p)){
    const old=p.image;
    p.image=photo;
    try{save(db);state.saved++}
    catch(error){
     if(old===undefined)delete p.image;else p.image=old;
     state.reason=error.code==='conflict'?'conflict':'storage';break;
    }
   }
   state.done++;
   if(failures>=3){state.reason='network';break}
   if(delay&&state.done<state.total)await Promise.race([new Promise(r=>setTimeout(r,delay)),cancelled]);
  }
 }finally{signal.removeEventListener('abort',stop)}
 if(signal.aborted)state.reason='cancel';
 return state;
}
