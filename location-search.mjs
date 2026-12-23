const API='https://photon.komoot.io/api/';
const tidy=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
function parts(values){
 const seen=new Set();return values.map(tidy).filter(v=>{const key=v.toLocaleLowerCase();if(!v||seen.has(key))return false;seen.add(key);return true});
}
function joinWords(...values){return parts(values).join(' ')}
export function photonCandidates(payload){
 if(!Array.isArray(payload?.features))return [];
 const seen=new Set();
 return payload.features.flatMap(f=>{
  const p=f?.properties;if(!p)return [];
  const code=tidy(p.countrycode).toUpperCase(),numFirst=['US','CA','GB','AU','NZ','IE'].includes(code);
  const number=tidy(p.housenumber),street=tidy(p.street),streetAddress=street?numFirst?joinWords(number,street):joinWords(street,number):'';
  const locality=tidy(p.city)||tidy(p.town)||tidy(p.village)||tidy(p.district)||tidy(p.county);
  const state=tidy(p.state),zip=tidy(p.postcode);
  const cityLine=['US','CA'].includes(code)?joinWords(locality,state,zip):joinWords(zip,locality);
  const name=tidy(p.name)||streetAddress||locality||state||tidy(p.country);
  const address=parts([streetAddress,cityLine,!['US','CA'].includes(code)&&state&&state.toLocaleLowerCase()!==locality.toLocaleLowerCase()?state:'',p.country]).join(', ');
  const namePart=name&&name.toLocaleLowerCase()!==street.toLocaleLowerCase()&&name.toLocaleLowerCase()!==locality.toLocaleLowerCase()&&name.toLocaleLowerCase()!==state.toLocaleLowerCase()&&name.toLocaleLowerCase()!==tidy(p.country).toLocaleLowerCase()?name:'';
  const query=parts([streetAddress?namePart:name,address]).join(', ')||name;
  if(!name||!query||seen.has(query.toLocaleLowerCase()))return [];seen.add(query.toLocaleLowerCase());
  return [{name,address:address||name,query,id:tidy(p.osm_type)+tidy(p.osm_id)}];
 }).slice(0,7);
}
export function photonSearchURL(query){return API+'?'+new URLSearchParams({q:query.trim(),limit:'10'})}
export async function searchLocations(query,{fetcher=globalThis.fetch,signal}={}){
 const q=query.trim();if(q.length<3)return [];
 const response=await fetcher(photonSearchURL(q),{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('Stedssøgningen er midlertidigt utilgængelig.');
 return photonCandidates(await response.json());
}
const cache=new Map();let sequence=0;
export function attachLocationAutocomplete(input,{onPick}={}){
 if(!input||input.dataset.locationAutocomplete)return;
 input.dataset.locationAutocomplete='true';input.autocomplete='off';input.spellcheck=false;
 const panel=document.createElement('div'),id='location-suggestions-'+(++sequence);
 panel.id=id;panel.className='location-suggestions';panel.hidden=true;
 input.closest('label').after(panel);
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',id);
 let timer=null,controller=null,results=[],active=-1,version=0,blurTimer=null;
 const cancel=()=>{clearTimeout(timer);controller?.abort();controller=null;version++};
 function close(){cancel();panel.hidden=true;panel.replaceChildren();results=[];active=-1;input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',id);input.removeAttribute('aria-activedescendant')}
 function showStatus(message){
  results=[];active=-1;panel.replaceChildren();
  const status=document.createElement('p');status.className='location-status';status.setAttribute('role','status');status.textContent=message;panel.append(status);panel.hidden=false;input.setAttribute('aria-controls',id);input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
 }
 function select(index){
  const item=results[index];if(!item)return;
  close();onPick?.(item);input.focus({preventScroll:true});
 }
 function highlight(index){
  active=index;panel.querySelectorAll('[role=option]').forEach((el,i)=>{el.setAttribute('aria-selected',String(index===i));el.classList.toggle('selected',index===i)});
  if(index>=0){input.setAttribute('aria-activedescendant',id+'-option-'+index);panel.querySelector('#'+id+'-option-'+index)?.scrollIntoView({block:'nearest'})}else input.removeAttribute('aria-activedescendant');
 }
 function show(items){
  if(!items.length){showStatus('Ingen steder fundet. Prøv at tilføje en by eller et land, eller skriv adressen selv.');return}
  results=items;active=-1;panel.replaceChildren();
  const list=document.createElement('div');list.id=id+'-list';list.setAttribute('role','listbox');list.setAttribute('aria-label','Forslag til steder');
  items.forEach((item,index)=>{
   const button=document.createElement('button');button.type='button';button.className='location-option';button.id=id+'-option-'+index;button.setAttribute('role','option');button.setAttribute('aria-selected','false');
   const icon=document.createElement('span');icon.className='location-pin';icon.textContent='⌖';icon.setAttribute('aria-hidden','true');
   const info=document.createElement('span'),name=document.createElement('strong'),address=document.createElement('small');name.textContent=item.name;address.textContent=item.address;info.append(name,address);button.append(icon,info);
   button.addEventListener('mousedown',e=>e.preventDefault());button.addEventListener('click',()=>select(index));list.append(button);
  });
  const credit=document.createElement('div');credit.className='location-credit';credit.append('Steddata: ');const a=document.createElement('a');a.textContent='© OpenStreetMap';a.href='https://www.openstreetmap.org/copyright';a.target='_blank';a.rel='noopener noreferrer';credit.append(a,' · Photon');credit.addEventListener('mousedown',()=>clearTimeout(blurTimer));panel.append(list,credit);
  panel.hidden=false;input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','true');
 }
 input.addEventListener('input',()=>{
  cancel();clearTimeout(blurTimer);const q=input.value.trim(),v=version;
  input.setAttribute('aria-controls',id);
  if(q.length<3){close();return}
  if(!navigator.onLine){showStatus('Ingen internetforbindelse. Du kan stadig indtaste adressen manuelt.');return}
  const key=q.toLocaleLowerCase();if(cache.has(key)){show(cache.get(key));return}
  showStatus('Søger efter steder …');
  timer=setTimeout(async()=>{
   if(!input.isConnected||document.activeElement!==input||v!==version)return;
   controller=new AbortController();const requestController=controller,timeout=setTimeout(()=>requestController.abort(),10000);
   try{
    const items=await searchLocations(q,{signal:requestController.signal});
    if(v!==version||input.value.trim()!==q||!input.isConnected||document.activeElement!==input)return;
    if(items.length){if(cache.size>=80)cache.delete(cache.keys().next().value);cache.set(key,items)}
    show(items);
   }catch{
    if(v===version&&input.isConnected&&document.activeElement===input)showStatus('Stedssøgningen er ikke tilgængelig lige nu. Du kan stadig indtaste adressen selv.');
   }finally{clearTimeout(timeout)}
  },950);
 });
 input.addEventListener('blur',()=>{blurTimer=setTimeout(()=>{if(!panel.contains(document.activeElement))close()},200)});
 panel.addEventListener('focusout',()=>{blurTimer=setTimeout(()=>{if(document.activeElement!==input&&!panel.contains(document.activeElement))close()},200)});
 input.addEventListener('keydown',e=>{
  if(panel.hidden)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  else if(results.length&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();highlight(e.key==='ArrowDown'?(active+1)%results.length:active<=0?results.length-1:active-1)}
  else if(e.key==='Enter'&&active>=0){e.preventDefault();select(active)}
 });
 input.addEventListener('location-search-close',close);
}
