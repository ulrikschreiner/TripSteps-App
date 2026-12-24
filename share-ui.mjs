import {snapshot,appendCopy,seal,unseal,randomToken} from './share-data.mjs';
import {qrPath} from './vendor/qr/qr.mjs';
import {shareOrigin,canSend} from './share-config.mjs';
const storeKey='tripsteps.shares.v1';
function readLinks(){
 const all=JSON.parse(localStorage.getItem(storeKey)||'[]');
 const current=all.filter(x=>x.expires>Date.now());
 if(current.length!==all.length)writeLinks(current);
 return current;
}
const writeLinks=list=>localStorage.setItem(storeKey,JSON.stringify(list));
const urlFor=x=>shareOrigin+'/#trip='+x.id+'.'+x.key;
const fmt=d=>new Date(d).toLocaleString('da-DK',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('da-DK',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function parseLink(value){
 const url=new URL(value.trim());
 const match=/^#trip=([a-zA-Z0-9_-]{32})\.([a-zA-Z0-9_-]{43})$/.exec(url.hash);
 if(url.origin!==shareOrigin||!match)throw Error('Indsæt hele delingslinket fra TripSteps.');
 return {id:match[1],key:match[2]};
}
async function request(path,options={}){
 const res=await fetch(path,{cache:'no-store',redirect:'error',referrerPolicy:'strict-origin',signal:AbortSignal.timeout(30000),...options});
 if(res.status===404||res.status===410)throw Error('Linket er udløbet, lukket eller ugyldigt.');
 if(res.status===429)throw Error('For mange delinger. Prøv igen senere.');
 if(!res.ok||res.headers.get('x-tripsteps')!=='1')throw Error('Deling er ikke tilgængelig lige nu.');
 return res;
}
export function sharing({dialog,E,btn,db,save,open,notify}){
 const get=s=>dialog.querySelector(s);
 const B=(id,text,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'secondary')+'" id="'+id+'">'+text+'</button>';
 function page(title,body,actions=''){
  dialog.classList.remove('import-wide','photo-lightbox');
  dialog.innerHTML='<div class="modal-head"><h2>'+title+'</h2>'+btn('close','×','iconbutton','aria-label="Luk"')+'</div><div class="modal-body share-body">'+body+'<p class="share-message" role="status"></p></div><div class="modal-actions">'+actions+'</div>';
  if(!dialog.open)dialog.showModal();
  return get('.share-message');
 }
 function summary(data){
  const t=data.trip;
  return '<div class="share-summary"><strong>'+E(t.name)+'</strong><span>'+date(t.start)+' – '+date(t.end)+'</span><span>'+data.days.length+' dage · '+data.stops.length+' rejsepunkter · '+data.places.length+' steder</span></div>';
 }
 function showLink(x){
  const link=urlFor(x),qr=qrPath(link);
  const msg=page('Del rejse','<strong>'+E(x.name)+'</strong><p>Alle med linket kan hente en kopi uden login indtil '+fmt(x.expires)+'. En importeret kopi kan ikke trækkes tilbage.</p><div class="share-qr"><svg viewBox="0 0 '+qr.size+' '+qr.size+'" role="img" aria-label="Scan for at åbne rejsen"><path d="'+qr.d+'"/></svg></div><label>Delingslink<input readonly id="share-url" value="'+E(link)+'"></label><button class="text-btn" type="button" id="revoke-link">Deaktivér link</button>',B('copy-link','Kopiér link')+(navigator.share?B('share-native','Del link',true):''));
  const input=get('#share-url');
  input.onclick=()=>input.select();
  get('#copy-link').onclick=async()=>{try{await navigator.clipboard.writeText(link);msg.textContent='Linket er kopieret.'}catch{input.select();msg.textContent='Markér og kopiér linket i feltet.'}};
  if(navigator.share)get('#share-native').onclick=async()=>{try{await navigator.share({title:'TripSteps',url:link})}catch(e){if(e.name!=='AbortError')msg.textContent='Kopiér linket i stedet.'}};
  get('#revoke-link').onclick=async e=>{
   if(!confirm('Deaktivér delingslinket? Kopier, der allerede er hentet, bevares.'))return;
   const b=e.currentTarget;b.disabled=true;
   try{await request('/api/trips/'+x.id,{method:'DELETE',headers:{'X-Manage':x.manage}});
    writeLinks(readLinks().filter(v=>v.id!==x.id));if(msg.isConnected&&dialog.open){dialog.close();notify('Linket er deaktiveret.')}
   }catch{b.disabled=false;msg.textContent='Kunne ikke bekræfte lukning. Prøv igen.'}
  };
 }
 function list(container,links){
  for(const item of links){
   const b=document.createElement('button');b.type='button';b.className='btn secondary share-item';b.textContent=item.name+' · udløber '+fmt(item.expires);b.onclick=()=>showLink(item);container.append(b);
  }
 }
 function send(id){
  if(!canSend)return;
  const data=snapshot(db(),id);
  const links=readLinks().filter(x=>x.tripId===id);
  const msg=page('Del rejse',summary(data)+'<p>Del en kopi af dagsplaner, steder og transport. Senere rettelser følger ikke med.</p><label class="share-check"><input id="include-images" type="checkbox" checked>Billeder og forside</label><label class="share-check"><input id="include-notes" type="checkbox">Noter og transportnoter</label><p>Alle med linket eller QR-koden kan hente kopien uden login i 7 dage. Del kun med personer, du har tillid til. Du kan lukke linket under Indstillinger på denne enhed.</p>'+(links.length?'<strong>Aktive links</strong><div id="active-links"></div>':''),B('make-link','Opret link og QR-kode',true));
  if(links.length)list(get('#active-links'),links);
  get('#make-link').onclick=async e=>{
   const b=e.currentTarget;b.disabled=true;msg.textContent='Opretter link …';
   try{
    const options={images:get('#include-images').checked,notes:get('#include-notes').checked};
    const {key,body}=await seal(snapshot(db(),id,options));
    const manage=randomToken(32);
    const res=await request('/api/trips',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Manage':manage},body});
    const result=await res.json();
    const item={...result,manage,key,tripId:id,name:data.trip.name};
    try{writeLinks([item,...readLinks()])}catch{
     await request('/api/trips/'+item.id,{method:'DELETE',headers:{'X-Manage':manage}});
     throw Error('Frigør plads på enheden og prøv igen.');
    }
    if(msg.isConnected&&dialog.open)showLink(item);
   }catch(err){b.disabled=false;msg.textContent=err instanceof TypeError?'Kontrollér internetforbindelsen og prøv igen.':err.message}
  };
 }
 function manage(){
  const links=readLinks();
  page('Aktive links','<p>Links oprettet på denne enhed. Vælg et link for at dele det igen eller deaktivere det.</p><div id="active-links">'+(links.length?'':'Ingen aktive links.')+'</div>',btn('close','Luk','btn secondary'));
  list(get('#active-links'),links);
 }
 async function receive(value){
  const msg=page('Modtag rejse','<label>Indsæt et delingslink fra TripSteps<input type="url" autocomplete="off" id="incoming" placeholder="https://…" value="'+E(value||'')+'"></label>',B('get-share','Vis rejse',true));
  const b=get('#get-share'),field=get('#incoming');
  b.onclick=async()=>{
   b.disabled=true;msg.textContent='Henter rejsen …';
   try{
    let x;
    try{x=parseLink(field.value)}catch{throw Error('Indsæt hele delingslinket fra TripSteps.')}
    const previous=db().trips.find(t=>t.importedLink===x.id);
    if(previous){dialog.close();open(previous.id);notify('Rejsen er allerede tilføjet.');return}
    const res=await request('/api/trips/'+x.id);
    const data=await unseal(new Uint8Array(await res.arrayBuffer()),x.key);
    if(!msg.isConnected||!dialog.open)return;
    const names=new Map(data.places.map(p=>[p.id,p.name]));
    const days=data.days.map(d=>'<li>'+E(date(d.date))+' · '+E(d.title||'Dagsplan')+'<ul>'+data.stops.filter(s=>s.dayId===d.id).sort((a,b)=>a.order-b.order).map(s=>'<li>'+E(s.time)+' '+E(names.get(s.placeId))+'</li>').join('')+'</ul></li>').join('');
    const status=page('Delt med dig',summary(data)+'<details><summary>Se dagsprogrammer</summary><ol>'+days+'</ol></details><p>Du får en selvstændig kopi på denne enhed. Dine øvrige rejser bevares.</p><p>Bruger du TripSteps fra hjemmeskærmen? Du kan også indsætte linket dér under Indstillinger → Modtag rejse.</p>',B('add-copy','Tilføj til mine rejser',true));
    get('#add-copy').onclick=()=>{
     try{const copy=appendCopy(db(),data,x.id);save(copy.next);dialog.close();open(copy.id);notify('Rejsen er tilføjet.')}
     catch{status.textContent='Kunne ikke gemme kopien. Kontrollér lagerpladsen, og genåbn linket. Dine andre rejser er uændrede.'}
    };
   }catch(err){b.disabled=false;msg.textContent=err instanceof TypeError||err.name==='OperationError'?'Kontrollér forbindelsen og delingslinket.':err.message}
  };
  if(value)b.click();
 }
 return {send,receive,manage};
}
