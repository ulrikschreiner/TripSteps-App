import {searchPhotos,compressPhoto} from './photos.mjs';

export function hotelQuery(hotel,destination){
 const name=hotel.name.trim(),city=destination.split(',')[0].trim();
 return [name,city&&!name.toLowerCase().includes(city.toLowerCase())?city:''].join(' ').trim().slice(0,160);
}

export function hotelPhotos({dialog,photoHTML,search=searchPhotos,compress=compressPhoto}){
 const pending=new WeakMap();
 function mount(root,hotel){
  root.innerHTML=`<div class="hotel-preview"></div>
   <div class="hotel-actions">
    <button type="button" class="btn secondary hotel-find" aria-expanded="false">Find billeder automatisk</button>
    <button type="button" class="btn secondary hotel-choose">Vælg billedfil</button>
    <input type="file" accept="image/*" hidden>
   </div>
   <button type="button" class="text-btn hotel-clear" hidden>Fjern billede</button>
   <div class="hotel-search" hidden>
    <label>Søg efter hotel eller sted<input type="search" maxlength="160"></label>
    <button type="button" class="btn secondary hotel-again">Søg igen</button>
    <div class="hotel-results" aria-live="polite"></div>
   </div>
   <p role="status" class="hint hotel-status"></p>`;
  const get=selector=>root.querySelector(selector);
  const preview=get('.hotel-preview'),find=get('.hotel-find'),panel=get('.hotel-search'),clear=get('.hotel-clear');
  const query=get('[type=search]'),file=get('[type=file]'),results=get('.hotel-results'),status=get('.hotel-status');
  let revision=0;
  function refresh(){
   preview.innerHTML=photoHTML(hotel.image,hotel.name);
   clear.hidden=!hotel.image;
   status.textContent=pending.has(hotel)?'Klargør billedet …':'';
  }
  function toggle(open){
   revision++;
   panel.hidden=!open;
   find.setAttribute('aria-expanded',String(open));
   find.textContent=open?'Luk billedsøgning':'Find billeder automatisk';
   results.replaceChildren();
  }
  function choose(photo){
   pending.delete(hotel);
   hotel.image=photo;
   toggle(false);
   refresh();
   status.textContent=photo?'Tryk Gem for at bruge billedet på hotellet og under Steder.':'Billedet fjernes også under Steder, når du trykker Gem.';
  }
  async function run(){
   const term=query.value.trim(),id=++revision;
   if(!term){results.textContent='Skriv hotellets navn eller en by.';query.focus();return}
   results.textContent='Søger efter billeder …';
   try{
    const photos=await search(term);
    if(id!==revision||!root.isConnected||!dialog.open)return;
    if(!photos.length){results.textContent='Ingen billeder fundet. Prøv et kortere hotelnavn eller vælg en billedfil.';return}
    results.innerHTML='<div class="photo-results-grid">'+photos.map(p=>'<div class="photo-result">'+photoHTML(p,p.title,true)+'<button type="button" class="btn primary wide">Brug billede</button></div>').join('')+'</div>';
    results.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
     choose(photos[i]);preview.scrollIntoView({block:'nearest'});
    });
   }catch{if(id===revision)results.textContent='Kunne ikke hente billeder. Tjek forbindelsen eller vælg en billedfil.'}
  }
  find.onclick=()=>{
   toggle(panel.hidden);
   if(panel.hidden)return;
   if(!query.value)query.value=hotelQuery(hotel,dialog.querySelector('[name="destination"]').value);
   run();
  };
  query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();run()}};
  get('.hotel-again').onclick=run;
  clear.onclick=()=>choose(null);
  get('.hotel-choose').onclick=()=>file.click();
  file.onchange=async()=>{
   const selected=file.files[0];if(!selected)return;
   file.value='';toggle(false);
   const request={};bind(request);pending.set(hotel,request);refresh();
   try{
    const photo=await compress(selected);
    if(pending.get(hotel)!==request)return;

    request.commit(photo);
   }catch(error){
    if(pending.get(hotel)!==request)return;
    pending.delete(hotel);request.fail(error.message||'Kunne ikke læse billedet.');
   }
  };
  function bind(request){
   request.commit=choose;
   request.fail=message=>{status.textContent=message};
  }
  if(pending.has(hotel))bind(pending.get(hotel));
  refresh();
 }
 return {mount,busy:draft=>draft.some(h=>pending.has(h))};
}
