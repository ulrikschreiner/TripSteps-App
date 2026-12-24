import {safeGuideURL,validGuide,searchExactPlaces,fetchPlaceInfo} from './point-guide.mjs';
import {sharing} from './share-ui.mjs';
import {canSend} from './share-config.mjs';
import {hotelPhotos} from './hotel-photos.mjs';
import {fillPlacePhotos} from './place-batch.mjs';
import {LocalRepository,uid,createTrip,accommodationsFor,saveAccommodations,daysFor,stopsFor,placeFor,insertStop,reorder,removeStop,removeLeg,removeTrip,mapsSearch,mapsRoute,validateDB,categories,modes,localDate,initialDay,nextStop,legsFor,legOrigins,reviewChangedLegs} from './domain.mjs';
import {makeImportUI} from './import-ui.mjs';
import {appendImportedTrip} from './trip-import.mjs';
import {mapsLaunchTarget,installMapsFallback} from './maps-launch.mjs';
import {openIntro,needsIntro} from './intro.mjs';
import {VERSION} from './domain.mjs';
import {attachLocationAutocomplete} from './location-search.mjs';
import {validPhoto,validCoverPhoto,photoFor,searchPhotos,compressPhoto} from './photos.mjs';
installMapsFallback(document,window);
const repo=new LocalRepository();
let loaded,loadFailed=false,conflict=false;
try{loaded=repo.load()}catch{loadFailed=true}
let db=loaded||{version:VERSION,profile:{id:uid(),name:'',type:'local'},trips:[],days:[],places:[],stops:[]},saveFailed=false,offlineReady=false;
const legacyTrip=new URLSearchParams(window.location?.search).get('rejse');

const app=document.querySelector('#app'),dialog=document.querySelector('#dialog'),toast=document.querySelector('#toast');
let planMode=db.profile.planMode==='travel'?'travel':'planning';
const onTrip=()=>planMode==='travel';
function lastTrip(){
 try{
  const selected=localStorage.getItem('tripsteps.active.v1');
  if(db.trips.some(t=>t.id===selected))return selected;
 }catch{}
 return db.trips[0]?.id;
}
let tripId=lastTrip(),dayId=initialDay(db,tripId),view='plan',placeFilter='',installEvent=null,toastTimer;
const sym={other:'•',none:'—'};
const categoryIcons={
 hotel:'<path d="M3 10.5 12 3l9 7.5V21H3Z"/>',
 activity:'<path d="m13 2-9 12h7l-1 8 10-12h-8l1-8Z"/>',
 food:'<path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18M19 3c-3 2-4 5-4 8v2h4M19 3v18"/>',
 sight:'<path d="M3 9 12 3l9 6H3Z"/><path d="M4 20h16M3 22h18M6 10v10M10 10v10M14 10v10M18 10v10"/>',
 transport:'<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18h6a4 4 0 0 0 0-8H10a3 3 0 0 1 0-6h5.5"/>',
 unset:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.5 1.5c-1 1-2 1.2-2 3M12 17h.01"/>',
 walking:'<ellipse cx="8" cy="8" rx="3.1" ry="5" transform="rotate(-20 8 8)"/><ellipse cx="16" cy="16" rx="3.1" ry="5" transform="rotate(-20 16 16)"/><path d="m8 13 1 2M14 10l1 2"/>',
 transit:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M12 3v7M8 18l-2 3M16 18l2 3"/><circle cx="8.5" cy="14" r=".8"/><circle cx="15.5" cy="14" r=".8"/>',
 driving:'<path d="m5 10 2-5h10l2 5M3 16v3h3v-3m12 0v3h3v-3M5 10h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2Z"/><path d="M6 13h2m8 0h2"/>',
 bicycling:'<circle cx="5" cy="17" r="3.5"/><circle cx="19" cy="17" r="3.5"/><path d="M5 17 10 8l4 9H5m9 0 5-9h-3M9 8h-2M19 8l-1-3h-3"/>'
};
function categoryIcon(key){
 const paths=Object.hasOwn(categoryIcons,key)?categoryIcons[key]:null;
 return paths?'<svg class="travel-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+paths+'</svg>':E(Object.hasOwn(sym,key)?sym[key]:'•');
}
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateObj=d=>new Date(d+'T12:00:00Z');
const fmt=(d,opts)=>new Intl.DateTimeFormat('da-DK',{timeZone:'UTC',...opts}).format(dateObj(d));
const short=d=>fmt(d,{day:'numeric',month:'short'});
const long=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'});
const firstUpper=s=>s.charAt(0).toUpperCase()+s.slice(1);
const trip=()=>db.trips.find(t=>t.id===tripId);
const day=()=>db.days.find(t=>t.id===dayId);
const link=(url,txt,cls='linkbtn')=>{
 if(!url)return '';
 const target=mapsLaunchTarget(url,navigator.userAgent,navigator.maxTouchPoints);
 const mobile=target.platform==='ios'||target.platform==='android';
 return '<a class="'+cls+'" href="'+E(target.href)+'"'+(target.appHref?' data-maps-ios':'')+(mobile?'':' target="_blank" rel="noopener noreferrer"')+'>'+txt+'</a>';
};
const btn=(action,txt,cls='btn secondary',extra='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+extra+'>'+txt+'</button>';
const idAttr=(v)=>'data-id="'+E(v)+'"';
function notify(msg){toast.textContent=msg;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,3200)}
function persist(msg){try{repo.save(db);saveFailed=false;if(msg)notify(msg)}catch(error){saveFailed=true;conflict=error.code==='conflict';notify('Ændringerne er ikke gemt. Eksportér en backup, før du lukker appen.')}render()}
let lastShown=tripId;
function setTrip(id){tripId=id;dayId=initialDay(db,id);view='plan';render()}
const navItems=[['plan','▤','Dagsplan'],['places','⌖','Steder'],['routes','↝','Ruter'],['settings','⚙','Indstillinger']];
function shell(content){
 const t=trip(),ds=daysFor(db,tripId),count=db.stops.filter(s=>s.tripId===tripId).length,done=db.stops.filter(s=>s.tripId===tripId&&s.completed).length;
 return '<div class="shell"><aside class="sidebar"><div class="brand"><img src="./icon-v10-192.png" alt="" width="42" height="42"><div class="wordmark">TripSteps<span>Din rejseplan</span></div></div><div class="side-label">MINE REJSER</div><div class="trip-list">'+db.trips.map(x=>'<button class="trip-nav '+(x.id===tripId?'selected':'')+'" data-action="trip" '+idAttr(x.id)+'><span class="trip-monogram">'+E(x.name.slice(0,2).toUpperCase())+'</span><span><strong>'+E(x.name)+'</strong><small>'+E(short(x.start))+' – '+E(short(x.end))+'</small></span></button>').join('')+btn('add-trip','＋ Ny rejse','side-add')+'</div><div class="side-label nav-label">PLANLÆGNING</div><nav>'+navItems.map(([k,icon,label])=>btn('view','<span class="nav-icon">'+icon+'</span>'+label,'nav-item '+(view===k?'active':''),'data-view="'+k+'"')).join('')+'</nav><div class="sidebar-bottom"><div class="profile-avatar">'+E(db.profile.name.slice(0,1).toUpperCase()||'G')+'</div><div><strong>'+E(db.profile.name||'Lokal profil')+'</strong><small>Lokal profil</small></div>'+btn('view','⚙','iconbutton','data-view="settings" aria-label="Indstillinger"')+'</div></aside><main><header class="topbar"><div class="mobile-brand"><img src="./icon-v10-192.png" alt="" width="34"><b>TripSteps</b></div><div class="breadcrumb">Mine rejser <span> / </span> <b>'+E(t?.name||'Oversigt')+'</b></div><div class="top-actions"><span class="offline-label '+(saveFailed?'bad':'')+'"><i></i>'+ (saveFailed?'Ikke gemt':navigator.onLine?'Gemt lokalt':'Offline')+'</span>'+btn('view','<span class="top-setting">⚙ </span>Indstillinger','btn compact outline settings-top','data-view="settings"')+'</div></header><div class="main-content">'+content+'</div></main><nav class="mobile-nav">'+navItems.map(([k,icon,label])=>btn('view','<span>'+icon+'</span>'+label,'mobile-nav-item '+(view===k?'active':''),'data-view="'+k+'"')).join('')+'</nav></div>';
}
function hero(t){
 const ds=daysFor(db,t.id),count=db.stops.filter(s=>s.tripId===t.id).length,cover=t.coverImage&&validCoverPhoto(t.coverImage)?t.coverImage:null;
 return '<section class="trip-hero'+(cover?' has-cover':'')+(onTrip()?' compact-hero':'')+'">'+(cover?'<img referrerpolicy="no-referrer" class="hero-cover" src="'+E(cover.src)+'" alt="" aria-hidden="true"><div class="hero-cover-shade" aria-hidden="true"></div>':'')+'<div class="hero-main"><div class="hero-meta">✧ '+E(t.destination)+'</div><h1>'+E(t.name)+'</h1><p>'+E(short(t.start))+(t.start.slice(0,4)!==t.end.slice(0,4)?' '+E(t.start.slice(0,4)):'')+' – '+E(short(t.end))+' '+E(t.end.slice(0,4))+'</p>'+(onTrip()?'':'<div class="hero-actions">'+btn('edit-trip','Redigér rejse','btn hero-btn')+(canSend?btn('share-trip','Del rejse','btn hero-btn'):'')+'</div>') +coverCredit(cover)+'</div><div class="hero-stats"><div><strong>'+ds.length+'</strong><small>Dage</small></div><div><strong>'+count+'</strong><small>Rejsepunkter</small></div>'+(t.travelers==null?'':'<div><strong>'+E(t.travelers)+'</strong><small>Rejsende</small></div>')+'</div></section>';
}
function modeSwitch(t){
 const today=daysFor(db,t.id).find(d=>d.date===localDate());
 return '<div class="plan-toolbar"><div class="mode-switch" role="group" aria-label="Visning af dagsplan"><button type="button" class="mode-btn '+(!onTrip()?'selected':'')+'" data-action="plan-mode" data-mode="planning" aria-pressed="'+!onTrip()+'">Planlægning</button><button type="button" class="mode-btn '+(onTrip()?'selected':'')+'" data-action="plan-mode" data-mode="travel" aria-pressed="'+onTrip()+'">På rejsen</button></div>'+(today?'<div class="today-actions">'+(!onTrip()?'<span class="travel-suggestion">Rejsen er i gang · Prøv På rejsen</span>':'')+btn('today','Gå til i dag','btn secondary compact',idAttr(today.id))+'</div>':'')+'</div>';
}
function dates(t){
 const ds=daysFor(db,t.id),today=localDate();
 return '<div class="dates" aria-label="Vælg dag">'+ds.map(d=>'<button data-action="day" '+idAttr(d.id)+' class="date-chip '+(dayId===d.id?'active':'')+(d.date===today?' is-today':'')+'" aria-pressed="'+(dayId===d.id)+'"'+(d.date===today?' aria-current="date"':'')+'><span>'+E(fmt(d.date,{weekday:'short'}))+'</span><strong>'+E(fmt(d.date,{day:'numeric'}))+'</strong><small>'+E(fmt(d.date,{month:'short'}))+'</small>'+(d.date===today?'<span class="today-label">I dag</span>':'')+'</button>').join('')+'</div>';
}
function tripPicker(){return '<div class="mobile-trip"><label for="trip-select">Vælg rejse</label><select id="trip-select">'+db.trips.map(t=>'<option value="'+E(t.id)+'" '+(tripId===t.id?' selected':'')+'>'+E(t.name)+'</option>').join('')+'<option value="__new_trip__">＋ Ny rejse</option></select>'+'</div>'}
function legMeta(s){
 if(s.routeReview||s.mode==='unset'||s.mode==='none')return '';
 const parts=[s.durationMinutes?new Intl.NumberFormat('da-DK').format(s.durationMinutes)+' min.':'',s.distanceKm?new Intl.NumberFormat('da-DK',{maximumFractionDigits:2}).format(s.distanceKm)+' km':''].filter(Boolean);
 return parts.length?'<span class="leg-estimate">Ca. '+E(parts.join(' · '))+'</span>':'';
}
function legCard(prev,p,s){
 if(!prev||!p||s.legDeleted)return '';
 const known=s.mode!=='none'&&s.mode!=='unset',modeLabel=s.mode==='unset'?'Transport ikke valgt':modes[s.mode]||modes.unset;
 const route=known?link(mapsRoute(prev,p,s.mode),'Vis etape i Maps<svg aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10 21 3l-7 18-3-8z"/></svg>','btn leg-nav'): '';
 return '<div class="leg '+(s.mode==='none'?'no-transport':'')+(s.mode==='unset'?'unplanned':'')+'"><div class="leg-line"><span class="leg-node">'+categoryIcon(s.mode)+'</span></div><div class="leg-details"><div class="leg-info"><div class="leg-mode"><b>'+E(modeLabel)+'</b>'+legMeta(s)+(s.routeReview?'<span class="leg-review">Kontrollér etapen</span>':'')+'</div><div class="leg-endpoints"><span>'+E(prev.name)+'</span><span class="endpoint-arrow" aria-hidden="true">→</span><span>'+E(p.name)+'</span></div>'+(s.transport?'<small>'+E(s.transport)+'</small>':'')+'</div><div class="leg-actions">'+route+(!onTrip()||s.mode==='unset'||s.routeReview?btn('edit-leg',s.mode==='unset'?'Vælg transportform':'Redigér etape','btn leg-edit',idAttr(s.id)):'')+'</div></div></div>';
}
function travelPointCard(s,i,items,next){
 const p=placeFor(db,s);if(!p)return '';const image=photoFor(s,p),prev=i?placeFor(db,items[i-1]):null;
 const route=i?legCard(prev,p,s):'',isNext=onTrip()&&next?.id===s.id,showMove=db.profile.showReorder!==false;
 const check=btn('complete','<span class="check-circle" aria-hidden="true">'+(s.completed?'✓':'')+'</span><span>'+(s.completed?'Oplevet':'Markér som oplevet')+'</span>','complete-btn',idAttr(s.id)+' aria-label="'+(s.completed?'Markér som ikke oplevet':'Markér som oplevet')+'" aria-pressed="'+s.completed+'"');
 const editActions=!onTrip()?'<details class="stop-menu"><summary aria-label="Flere handlinger for '+E(p.name)+'">⋯</summary><div class="stop-menu-panel">'+btn('edit-stop','Redigér rejsepunkt','menu-action',idAttr(s.id))+btn('edit-guide','Redigér information','menu-action',idAttr(s.id))+btn('stop-photo',image?'Skift billede':'Tilføj billede','menu-action',idAttr(s.id))+(showMove?'<div class="menu-separator"></div>'+btn('up','↑ Flyt op','menu-action',idAttr(s.id)+(i===0?' disabled':''))+btn('down','↓ Flyt ned','menu-action',idAttr(s.id)+(i===items.length-1?' disabled':'')):'')+'</div></details>':'';
 return route+'<article id="point-'+E(s.id)+'" class="stop '+(s.completed?'completed':'')+(isNext?' next-stop':'')+'"><div class="time">'+E(s.time||'—')+'</div><div class="timeline-dot cat-'+E(p.category)+'">'+categoryIcon(p.category)+'</div><div class="stop-main"><div class="stop-top"><span class="category cat-text-'+E(p.category)+'">'+E(categories[p.category]||'Andet')+'</span>'+(isNext?'<span class="next-label">Næste rejsepunkt</span>':'')+'</div><div class="stop-content'+(image?' with-photo':'')+'"><div class="stop-copy"><h3>'+btn('point-guide',E(p.name),'point-guide-title',idAttr(s.id)+' aria-label="Læs om '+E(p.name)+'"')+'</h3>'+(s.note?'<p>'+E(s.note)+'</p>':'')+'</div>'+photoHTML(image,p.name,false,s.id,onTrip()?'point-guide':'view-photo')+'</div><div class="stop-actions"><div class="point-secondary">'+check+btn('point-guide','<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01" stroke-linecap="round"/></svg> Se info','point-guide-link',idAttr(s.id))+editActions+'</div></div></div></article>';
}
function dayOverview(items){
 const done=items.filter(s=>s.completed).length,total=items.length,percent=total?Math.round(done/total*100):0;
 return '<div class="day-overview"><div class="day-progress"><div class="day-progress-label"><span>'+total+(total===1?' rejsepunkt':' rejsepunkter')+'</span><strong>'+done+' af '+total+' oplevet</strong></div><div class="progress day-progress-bar" role="progressbar" aria-label="Dagens oplevede rejsepunkter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'" aria-valuetext="'+done+' af '+total+' oplevet"><div style="width:'+percent+'%"></div></div></div>'+btn('view',categoryIcon('transport')+' Dagens ruter','btn secondary day-routes','data-view="routes"')+'</div>';
}
function routeSummary(legs){
 return '<div class="route-summary" aria-label="Dagens transport"><h3>Dagens transport</h3><div class="route-summary-grid">'+Object.keys(modes).filter(m=>m!=='none'&&(m!=='unset'||legs.some(l=>l.s.mode==='unset'))).map(m=>{const n=legs.filter(l=>l.s.mode===m).length;return '<div class="route-summary-mode"><span>'+categoryIcon(m)+' '+E(modes[m])+'</span><strong>'+n+'</strong></div>'}).join('')+'</div></div>';
}
function plan(){
 const t=trip(),d=day();if(!t)return empty();
 if(!d)return hero(t)+'<div class="card empty">Ingen dage. Opret en ny rejse med datoer.</div>';
 const items=stopsFor(db,d.id),next=nextStop(items);
 return tripPicker()+hero(t)+modeSwitch(t)+dates(t)+'<section class="day-main '+(onTrip()?'travel-mode':'planning-mode')+'"><header class="day-header"><div class="section-head"><div class="date-heading"><div class="eyebrow">'+E(firstUpper(long(d.date)))+(d.date===localDate()?' · I dag':'')+'</div><h2>'+E(d.title||'Dagsprogram')+'</h2></div>'+(!onTrip()?'<div class="head-buttons">'+btn('edit-day','⋯','btn secondary icon-action','aria-label="Redigér dagens titel"')+btn('add-stop','＋ Tilføj rejsepunkt','btn primary')+'</div>':'')+'</div>'+dayOverview(items)+(onTrip()&&next?btn('go-next','Gå til næste rejsepunkt','btn secondary next-jump',idAttr(next.id)):onTrip()&&items.length?'<p class="day-finished">✓ Alle dagens rejsepunkter er oplevet</p>':'')+'</header><div class="timeline">'+(items.length?items.map((s,i)=>travelPointCard(s,i,items,next)).join(''):'<div class="card empty"><h3>Ingen rejsepunkter endnu</h3>'+(onTrip()?btn('plan-mode','Skift til planlægning','btn secondary','data-mode="planning"'):'<p>Tilføj dit første rejsepunkt.</p>')+'</div>')+'</div>'+(!onTrip()?btn('add-stop','＋ Tilføj rejsepunkt/aktivitet','btn add-bottom'):'')+'</section>';
}
function routes(){
 const t=trip(),d=day();if(!t)return empty();if(!d)return '<div class="card empty">Ingen dage endnu.</div>';
 const legs=legsFor(db,d.id).filter(l=>!l.s.legDeleted),actual=legs.filter(l=>l.s.mode!=='none');
 return tripPicker()+'<div class="page-title"><h1>Ruter</h1><p>Transport fra sted til sted · '+E(t.name)+'</p></div>'+dates(t)+'<div class="card route-intro"><h2>'+E(d.title||firstUpper(long(d.date)))+'</h2><p>Vælg en transportetape for at redigere transportform og noter. Google Maps viser den aktuelle rute og rejsetid.</p>'+routeSummary(actual)+'</div>'+(!legs.length?'<div class="card empty">Ingen ruter mellem dagens steder endnu.</div>':legs.map((l,i)=>'<article class="card route-card"><div class="route-number">'+categoryIcon(l.s.mode)+'</div><div class="route-main"><div class="leg-mode"><span class="category">'+E(l.s.mode==='unset'?'Transport ikke valgt':modes[l.s.mode]||modes.unset)+'</span>'+legMeta(l.s)+(l.s.routeReview?'<span class="leg-review">Kontrollér etapen</span>':'')+'</div><div class="route-endpoints"><div><i></i>'+E(l.from.name)+'</div><div><i class="end"></i>'+E(l.to.name)+'</div></div>'+(l.s.transport?'<p>'+E(l.s.transport)+'</p>':'')+'<div class="route-actions">'+(l.s.mode!=='none'&&l.s.mode!=='unset'?link(mapsRoute(l.from,l.to,l.s.mode),'Vis etape i Maps','btn primary'):'')+btn('edit-leg',l.s.mode==='unset'?'Vælg transportform':'Redigér etape','btn secondary',idAttr(l.s.id))+'</div></div></article>').join(''))+'<div class="hint">Google Maps kræver internet til beregning af nye ruter. Planlagte stop, transportnoter og dine egne estimater gemmes i TripSteps.</div>';
}
function batchPhotos(){
 const t=trip(),count=db.places.filter(p=>p.tripId===tripId&&!p.image).length;
 if(!t||!count)return;
 if(saveFailed){notify('Gem dine ændringer, før du henter billeder.');return}
 dialog.classList.remove('import-wide','photo-lightbox','point-guide-dialog');
 dialog.innerHTML='<div class="modal-head"><h2>Hent billeder til alle steder</h2></div><div class="modal-body"><strong>'+E(t.name)+'</strong><p id="batch-info">Vi søger efter '+count+' steder uden billeder på hele rejsen via Openverse og Wikimedia Commons. Det første billede gemmes automatisk for hvert sted. Dine nuværende billeder bevares.</p><div id="batch-state" role="status">Du kan skifte billederne enkeltvis bagefter.</div></div><div class="modal-actions">'+btn('close','Annullér','btn secondary')+'<button type="button" class="btn primary" id="batch-start">Hent billeder</button></div>';
 dialog.showModal();
 const info=dialog.querySelector('#batch-info'),status=dialog.querySelector('#batch-state'),actions=dialog.querySelector('.modal-actions');
 dialog.querySelector('#batch-start').onclick=async()=>{
  const controller=new AbortController();
  const cancel=e=>{e.preventDefault();controller.abort()};
  dialog.addEventListener('cancel',cancel);
  actions.innerHTML='<button type="button" class="btn secondary">Stop</button>';
  actions.querySelector('button').onclick=()=>controller.abort();
  info.innerHTML='<progress class="batch-progress" aria-label="Gennemgåede steder" max="'+count+'" value="0"></progress>';
  const bar=info.querySelector('progress');
  try{
   const result=await fillPlacePhotos({db,tripId:t.id,signal:controller.signal,save:data=>repo.save(data),progress:(state,name)=>{
    bar.value=state.done;
    status.textContent='Søger efter '+name+' · '+(state.done+1)+' af '+count+' · '+state.saved+' gemt';
   }});
   const messages={cancel:'Søgningen er stoppet.',network:'Billedtjenesterne svarer ikke. Prøv igen senere.',storage:'Kunne ikke gemme flere billeder. Kontrollér lagerpladsen.',conflict:'Rejsen er ændret i en anden fane. Genindlæs appen.'};
   info.textContent=messages[result.reason]||'Søgningen er færdig.';
   const left=count-result.saved;
   status.textContent='Nye billeder gemt: '+result.saved+' af '+count+'. '+(left?'Steder uden billede: '+left+'. Du kan prøve igen eller vælge billeder enkeltvis.':'Alle steder har nu et billede.');
  }catch{info.textContent='Søgningen blev afbrudt.';status.textContent='Allerede gemte billeder er bevaret.'}
  finally{
   dialog.removeEventListener('cancel',cancel);
   actions.innerHTML=btn('close','Tilbage til steder','btn primary');
   render();
  }
 };
}
function places(){
 const t=trip();if(!t)return empty();const all=db.places.filter(p=>p.tripId===tripId),list=all.filter(p=>(p.name+' '+p.query+' '+categories[p.category]).toLowerCase().includes(placeFilter.toLowerCase()));
 const missing=all.filter(p=>!p.image).length;
 const bulk=missing?'<div class="bulk-photos">'+btn('batch-photos','Hent billeder til alle steder','btn secondary')+'<span>'+missing+' af '+all.length+' steder mangler et billede</span></div>':'';
 return tripPicker()+'<div class="page-title"><div><h1>Mine steder</h1><p>'+all.length+' gemte steder · '+E(t.name)+'</p></div>'+btn('add-place','＋ Nyt sted','btn primary')+'</div>'+bulk+'<div class="search-wrap"><label class="sr-only" for="place-search">Søg steder</label><input id="place-search" placeholder="Søg navn, adresse eller kategori" value="'+E(placeFilter)+'"></div><div class="places-grid">'+(list.length?list.map(p=>'<article class="card place-card"><div class="place-icon cat-'+E(p.category)+'">'+categoryIcon(p.category)+'</div><span class="category cat-text-'+E(p.category)+'">'+E(categories[p.category]||'Andet')+'</span><h3>'+E(p.name)+'</h3><p>'+E(p.query)+'</p>'+photoHTML(p.image,p.name)+'<div class="place-actions">'+link(mapsSearch(p),'Google Maps','btn secondary')+btn('place-to-day','＋ Dagsplan','btn primary',idAttr(p.id))+'</div>'+btn('find-place-photo','Find billeder af stedet','btn secondary wide',idAttr(p.id))+btn('place-photo',p.image?'Skift billede':'Upload billede','text-btn',idAttr(p.id))+btn('edit-place','Redigér sted','text-btn',idAttr(p.id))+'</article>').join(''):'<div class="card empty">Ingen steder fundet.</div>')+'</div>';
}
function welcome(replay=false){openIntro({hasTrips:db.trips.length>0,icon:categoryIcon,create:()=>importer.chooser(),replay})}
function settings(){
 return '<div class="page-title"><h1>Indstillinger</h1><p>Profil, offlineadgang og dine rejsedata</p></div><section class="card settings-card"><h2>Introduktion til TripSteps</h2>'+btn('intro','Se introduktionen igen','btn secondary')+'</section><section class="card settings-card"><h2>Din lokale profil</h2><p>Du bruger TripSteps uden login. Dine rejser er gemt i denne browser på denne enhed. Andre, der bruger samme browserprofil, kan se dem.</p><form id="profile-form"><label>Dit navn<input name="name" value="'+E(db.profile.name)+'" maxlength="60" required></label><button class="btn primary" type="submit">Gem profil</button></form></section><section class="card settings-card"><h2>Dagsplan</h2><label class="reorder-setting"><input type="checkbox" id="show-reorder" '+(db.profile.showReorder!==false?'checked':'')+'><span><strong>Vis Flyt op / Flyt ned</strong><small>Flyt rejsepunkterne direkte i dagsplanen.</small></span></label></section><section class="card settings-card"><h2>Installér på telefonen</h2><p>Åbn appens adresse i Safari på iPhone, tryk Del og vælg Føj til hjemmeskærm. På Android bruges browserens Installér app eller Føj til startskærm.</p><p>Når offline-filerne er hentet, kan dagsplanen tilgås uden internet. Ændringer gemmes lokalt på din enhed. Kort og nye billedsøgninger kræver internet.</p><div class="info-row"><span class="status-dot '+(offlineReady?'green':'')+'"></span>'+ (offlineReady?'Appens offline-filer er cachet.':'Offline-cache er ikke bekræftet i denne browser.')+'</div>'+(installEvent?btn('install','Installér app','btn primary'):'')+btn('cache','Klargør offline','btn secondary')+'</section><section class="card settings-card"><h2>Deling af rejser</h2><p>Modtag en delt rejse via + Ny rejse i rejseoversigten.</p>'+(canSend?btn('manage-links','Aktive links','btn secondary'):'')+'</section><section class="card settings-card"><h2>Backup af rejser</h2><p>Download alle rejser som en JSON-fil. Importér filen på en anden enhed, eller gem den som backup. Import af en backup erstatter alle lokale rejsedata. Vil du oprette en rejse fra en PDF, vælg + Ny rejse. Der er endnu ikke automatisk synkronisering.</p><div class="action-row">'+btn('export','Eksportér backup','btn primary')+btn('import','Importér backup','btn secondary')+'</div><input hidden type="file" id="import-file" accept=".json,application/json"></section><section class="card settings-card"><h2>Om TripSteps</h2><p>Version 35 · Data gemmes lokalt i browseren. Ruter åbnes i Google Maps.</p>'+(trip()?btn('delete-trip','Slet aktiv rejse','btn danger'):'')+'</section>';
}
function empty(){return '<div class="card empty"><h1>Din næste rejse starter her</h1><p>Opret, modtag eller importér en rejse.</p>'+btn('add-trip','＋ Ny rejse','btn primary')+'</div>'}
function storageWarning(){
 if(!saveFailed)return '';
 const help=conflict?'En anden fane har ændret rejsedata. Eksportér dine ændringer her, før du genindlæser den nyeste version.':'Eksportér en backup, før du lukker appen. Frigør plads uden at slette browserdata, og prøv igen.';
 return '<section class="card storage-note" role="alert"><h2>Ændringerne er ikke gemt</h2><p>'+help+'</p><div class="action-row">'+btn('export','Eksportér backup','btn primary')+(conflict?btn('reload','Genindlæs','btn secondary'):btn('retry','Prøv igen','btn secondary'))+'</div></section>';
}
function recovery(){
 const readable=repo.original?.raw!=null;
 const help=readable?'De lokale data har et ukendt eller beskadiget format. Download en kopi af originalen, før du gendanner fra en backup.':'Kontrollér, at browseren tillader lokal lagring, og prøv igen. Undlad at rydde browserdata.';
 app.innerHTML='<section class="card storage-note recovery" role="alert"><h1>TripSteps kunne ikke læse dine rejser</h1><p>Appen har ikke overskrevet dine data.</p><p>'+help+'</p><div class="action-row">'+btn('reload','Prøv igen','btn primary')+(readable?btn('raw','Hent originaldata','btn secondary')+btn('import','Gendan fra backup','btn secondary')+'<input hidden type="file" id="import-file" accept=".json,application/json">':'')+'</div></section>';
}
function render(){
 if(loadFailed)return recovery();
 if(tripId&&!trip())tripId=db.trips[0]?.id;
 if(tripId&&tripId!==lastShown){
  try{localStorage.setItem('tripsteps.active.v1',tripId);lastShown=tripId}catch{}
 }
 if(!day()||day()?.tripId!==tripId)dayId=daysFor(db,tripId)[0]?.id;
 app.innerHTML=shell(storageWarning()+({plan,routes,places,settings}[view]||plan)());
 if(view==='plan'||view==='routes') requestAnimationFrame(()=>{const active=document.querySelector('.date-chip.active');if(active){const p=active.parentElement;if(active.offsetLeft<p.scrollLeft||active.offsetLeft+active.offsetWidth>p.scrollLeft+p.clientWidth)p.scrollLeft=active.offsetLeft-p.offsetLeft-16}});
}
const options=(obj,selected)=>Object.entries(obj).map(([v,l])=>'<option value="'+E(v)+'" '+(v===selected?' selected':'')+'>'+E(l)+'</option>').join('');
const field=(label,name,value,placeholder='',type='text',required=false)=>'<label>'+label+'<input '+(required?'required ':'')+'type="'+type+'" name="'+name+'" value="'+E(value)+'" placeholder="'+E(placeholder)+'"></label>';
const area=(label,name,value,placeholder='')=>'<label>'+label+'<textarea name="'+name+'" placeholder="'+E(placeholder)+'" rows="3">'+E(value)+'</textarea></label>';
let onSave=null;
function modal(title,body,save,footer=''){
 dialog.classList.remove('import-wide','photo-lightbox','point-guide-dialog');
 onSave=save;
 dialog.innerHTML='<div class="modal-head"><h2>'+E(title)+'</h2><button class="iconbutton close-dialog" type="button" data-action="close" aria-label="Luk">×</button></div><form id="modal-form"><div class="modal-body">'+body+'</div><div class="modal-actions">'+footer+btn('close','Annullér','btn secondary')+'<button type="submit" class="btn primary">Gem</button></div></form>';
 if(!dialog.open)dialog.showModal();
}
const importer=makeImportUI({dialog,modal,E,btn,field,options,manual:()=>tripModal(),receive:()=>shares.receive(),notify,saveTrip:draft=>{
 const next=structuredClone(db),t=appendImportedTrip(next,draft);
 try{repo.save(next)}catch{throw Error('Rejsen kunne ikke gemmes lokalt. Frigør lagerplads og prøv igen.')}
 db=next;saveFailed=false;tripId=t.id;dayId=daysFor(db,t.id)[0]?.id;view='plan';render();notify('Rejsen er oprettet fra dokumentet.');return true;
}});
function wirePlaceSearch(nameSelector,querySelector,{searchName=true}={}){
 const name=dialog.querySelector(nameSelector),query=dialog.querySelector(querySelector);
 if(!name||!query)return;
 const closeOther=input=>input.dispatchEvent(new Event('location-search-close'));
 if(searchName)attachLocationAutocomplete(name,{onPick:item=>{name.value=item.name;query.value=item.query;closeOther(query)}});
 attachLocationAutocomplete(query,{onPick:item=>{query.value=item.query;if(!name.value.trim())name.value=item.name;closeOther(name)}});
}
function coverCredit(photo){
 if(!photo||photo.kind==='manual')return '';
 return '<small class="cover-credit">Foto af '+E(photo.author)+' · '+(photo.licenseUrl?link(photo.licenseUrl,E(photo.license),'photo-source'):E(photo.license))+' · '+link(photo.source,'Kilde','photo-source')+'</small>';
}
function tripModal(edit=false){
 const t=edit?trip():null;
 let draft=t?accommodationsFor(db,t.id).map(p=>({...p})):[];
 let cover=t?.coverImage||null,coverLoading=false,coverRequest=0;
 const coverSection='<section class="cover-section"><h3>Forsidebillede</h3><div id="cover-preview" class="cover-preview"></div><div id="cover-credit"></div><button type="button" class="btn secondary" id="cover-find" aria-expanded="false" aria-controls="cover-search">Hent automatisk billeder af destinationen</button><div id="cover-search" hidden><label>Søg efter et sted eller motiv<input id="cover-query" maxlength="160" placeholder="Fx Brooklyn Bridge"></label><button type="button" id="cover-again" class="btn secondary">Søg igen</button><div id="cover-results" aria-live="polite"></div></div><label>Vælg et billede fra din enhed<input type="file" id="cover-upload" accept="image/*"></label><button type="button" class="btn secondary" id="cover-remove" hidden>Fjern forsidebillede</button><p class="hint" id="cover-status" role="status">Billedet vises på rejseforsiden og gemmes sammen med dine rejsedata.</p></section>';
 function drawCover(){
  const preview=dialog.querySelector('#cover-preview'),remove=dialog.querySelector('#cover-remove');if(!preview||!remove)return;
  preview.innerHTML=cover&&validCoverPhoto(cover)?'<img referrerpolicy="no-referrer" src="'+E(cover.src)+'" alt="Forhåndsvisning af forsidebilledet">':'<div class="cover-placeholder">Intet forsidebillede</div>';
  dialog.querySelector('#cover-credit').innerHTML=coverCredit(cover);
  remove.hidden=!cover&&!coverLoading;
 }

 const savedHotels=t?db.places.filter(p=>p.tripId===t.id&&p.category==='hotel'):[];
 const hotelSection='<section class="accommodation-section"><h3>Rejsens overnatninger</h3><p class="hint">Gem hoteller, ferielejligheder eller andre overnatningssteder, så du nemt kan vælge dem i dagsplanen.</p><div id="accommodation-list"></div>'+(savedHotels.length?'<label>Vælg et gemt hotel<select id="accommodation-picker"></select></label><button type="button" class="btn secondary" id="accommodation-existing">Tilføj gemt hotel</button>':'')+'<div class="accommodation-new"><label>Navn på overnatning<input id="accommodation-name" placeholder="Fx Hotel New York" maxlength="160"></label><label>Adresse eller sted i Maps (valgfrit)<input id="accommodation-query" placeholder="Fx 123 Broadway, New York" maxlength="240"></label><button type="button" class="btn secondary" id="accommodation-add">＋ Tilføj overnatning</button></div><p id="accommodation-status" class="hint" role="status"></p></section>';
 const hotelImages=hotelPhotos({dialog,photoHTML});
 function drawHotels(){
  const list=dialog.querySelector('#accommodation-list'),picker=dialog.querySelector('#accommodation-picker');
  if(!list)return;
  list.innerHTML=draft.length?draft.map((p,i)=>'<div class="hotel-card"><div class="accommodation-row"><div class="accommodation-icon">'+categoryIcon('hotel')+'</div><div class="accommodation-info"><strong>'+E(p.name)+'</strong><small>'+E(p.query||p.name)+'</small></div><button type="button" class="text-btn" data-remove-hotel="'+i+'" aria-label="Fjern '+E(p.name)+'">Fjern</button></div><div class="hotel-photos"></div></div>').join(''):'<p class="accommodation-empty">Ingen overnatninger tilføjet endnu.</p>';
  list.querySelectorAll('.hotel-photos').forEach((root,i)=>hotelImages.mount(root,draft[i]));
  if(picker){const available=savedHotels.filter(p=>!draft.some(x=>x.id===p.id));picker.innerHTML='<option value="">Vælg hotel</option>'+available.map(p=>'<option value="'+E(p.id)+'">'+E(p.name)+'</option>').join('');dialog.querySelector('#accommodation-existing').disabled=!available.length;}
 }
 function addTypedHotel(){
  const name=dialog.querySelector('#accommodation-name'),query=dialog.querySelector('#accommodation-query'),status=dialog.querySelector('#accommodation-status');
  const n=name.value.trim(),q=query.value.trim()||[n,dialog.querySelector('[name="destination"]').value.trim()].filter(Boolean).join(', ');
  if(!n){status.textContent='Skriv navnet på overnatningsstedet.';name.focus();return false}
  if(draft.some(p=>p.name.toLowerCase()===n.toLowerCase()&&p.query.toLowerCase()===q.toLowerCase())){status.textContent='Overnatningen er allerede tilføjet.';return false}
  const match=savedHotels.find(p=>p.name.trim().toLowerCase()===n.toLowerCase()&&p.query.trim().toLowerCase()===q.toLowerCase());
  draft.push(match?{...match}:{name:n,query:q});name.value='';query.value='';status.textContent='Overnatningen er tilføjet. Tryk Gem for at gemme ændringen.';drawHotels();return true;
 }
 modal(edit?'Redigér rejse':'Opret rejse',field('Rejsens navn','name',t?.name,'Fx Canada & Hawaii','text',true)+field('Destination','destination',t?.destination,'Fx New York, USA','text',true)+(edit?'<p class="hint">Datoer kan ikke ændres i første version.</p>':'<div class="form-grid">'+field('Fra','start','','','date',true)+field('Til','end','','','date',true)+'</div>')+field('Antal rejsende (valgfrit)','travelers',t?.travelers??'','','number')+coverSection+hotelSection,v=>{
 if(hotelImages.busy(draft)){notify('Vent, mens hotelbilledet klargøres.');return false}
 if(coverLoading){notify('Vent, mens forsidebilledet komprimeres.');return false}
 const travelers=v.travelers.trim()===''?null:Number(v.travelers);if(travelers!==null&&(!Number.isInteger(travelers)||travelers<1||travelers>100)){notify('Angiv 1–100 rejsende, eller lad feltet stå tomt.');return false}
 if(!v.name.trim()||!v.destination.trim())return false;
 if(dialog.querySelector('#accommodation-name').value.trim()||dialog.querySelector('#accommodation-query').value.trim()){if(!addTypedHotel())return false}
 const pendingHotel=dialog.querySelector('#accommodation-picker')?.value;
 if(pendingHotel){const p=savedHotels.find(x=>x.id===pendingHotel);if(p&&!draft.some(x=>x.id===p.id))draft.push({...p})}
 const backup=structuredClone(db),previous={tripId,dayId,view};
 let target=t?db.trips.find(x=>x.id===t.id):null;
 if(target){Object.assign(target,{name:v.name.trim(),destination:v.destination.trim(),travelers});}else{if(v.end<v.start||(dateObj(v.end)-dateObj(v.start))/86400000>369){notify('Vælg en gyldig periode på højst 370 dage');return false}target=createTrip(db,{...v,travelers});tripId=target.id;dayId=daysFor(db,tripId)[0].id;view='plan';}
 if(cover)target.coverImage=cover;else delete target.coverImage;
 saveAccommodations(db,target.id,draft);
 try{repo.save(db);saveFailed=false;notify('Rejsen er gemt');render();return true}
 catch{db=backup;({tripId,dayId,view}=previous);notify('Rejsen kunne ikke gemmes. Prøv et mindre forsidebillede eller frigør lagerplads.');return false}
 });
 drawHotels();drawCover();
 const coverFile=dialog.querySelector('#cover-upload'),coverStatus=dialog.querySelector('#cover-status'),coverSave=dialog.querySelector('button[type="submit"]');
 const find=dialog.querySelector('#cover-find'),panel=dialog.querySelector('#cover-search'),query=dialog.querySelector('#cover-query'),results=dialog.querySelector('#cover-results');
 let searchId=0;
 function toggleSearch(open){
  panel.hidden=!open;find.setAttribute('aria-expanded',String(open));
  find.textContent=open?'Luk billedsøgning':'Hent automatisk billeder af destinationen';
  if(!open){searchId++;results.replaceChildren()}
 }
 async function findCover(){
  const term=query.value.trim(),id=++searchId;
  if(!term){results.textContent='Skriv en destination eller et motiv.';query.focus();return}
  results.textContent='Søger efter billeder …';
  try{
   const photos=await searchPhotos(term,globalThis.fetch,{cover:true});
   if(id!==searchId||!results.isConnected||!dialog.open)return;
   if(!photos.length){results.textContent='Ingen billeder fundet. Prøv et andet søgeord.';return}
   results.innerHTML='<div class="photo-results-grid">'+photos.map(photo=>'<div class="photo-result">'+photoHTML(photo,photo.title,true)+'<button type="button" class="btn primary wide">Brug som forside</button></div>').join('')+'</div>';
   results.querySelectorAll('button').forEach((button,index)=>button.onclick=()=>{
    coverRequest++;coverLoading=false;coverSave.disabled=false;coverFile.value='';
    cover=photos[index];toggleSearch(false);drawCover();
    coverStatus.textContent='Tryk Gem for at bruge billedet. Det hentes fra nettet, når du åbner rejsen.';
    dialog.querySelector('#cover-preview').scrollIntoView({block:'nearest'});
   });
  }catch{if(id===searchId)results.textContent='Kunne ikke hente billeder. Tjek forbindelsen, eller vælg et billede fra enheden.'}
 }
 find.onclick=()=>{
  toggleSearch(panel.hidden);
  if(!panel.hidden){query.value=dialog.querySelector('[name="destination"]').value.trim().slice(0,160);findCover()}
 };
 dialog.querySelector('#cover-again').onclick=findCover;
 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findCover()}};
 coverFile.addEventListener('change',async()=>{
  if(!coverFile.files[0])return;
  toggleSearch(false);
  const request=++coverRequest;coverLoading=true;coverSave.disabled=true;coverStatus.textContent='Komprimerer billedet …';drawCover();
  try{const photo=await compressPhoto(coverFile.files[0],{cover:true});if(request!==coverRequest||!coverFile.isConnected)return;cover=photo;coverStatus.textContent='Forsidebilledet er klar. Tryk Gem for at anvende det.';drawCover()}
  catch(e){if(request===coverRequest&&coverFile.isConnected)coverStatus.textContent=e.message||'Billedet kunne ikke læses.'}
  finally{if(request===coverRequest&&coverFile.isConnected){coverLoading=false;coverSave.disabled=false;drawCover()}}
 });
 dialog.querySelector('#cover-remove').addEventListener('click',()=>{coverRequest++;coverLoading=false;cover=null;coverFile.value='';coverSave.disabled=false;coverStatus.textContent='Forsidebilledet fjernes, når du trykker Gem.';drawCover()});
 wirePlaceSearch('#accommodation-name','#accommodation-query');
 dialog.querySelector('#accommodation-add').addEventListener('click',addTypedHotel);
 dialog.querySelector('#accommodation-existing')?.addEventListener('click',()=>{
  const picker=dialog.querySelector('#accommodation-picker'),p=savedHotels.find(x=>x.id===picker.value);
  if(p&&!draft.some(x=>x.id===p.id)){draft.push({...p});drawHotels()}else dialog.querySelector('#accommodation-status').textContent='Vælg et hotel på listen.';
 });
 dialog.querySelector('#accommodation-list').addEventListener('click',e=>{const el=e.target.closest('[data-remove-hotel]');if(el){draft.splice(Number(el.dataset.removeHotel),1);drawHotels()}});
}
function legModal(s){
 if(!s||s.legDeleted)return;const leg=legsFor(db,s.dayId).find(l=>l.s.id===s.id);if(!leg){notify('Etapen har ikke et foregående rejsepunkt.');return}
 const {from,to}=leg;
 modal('Redigér transportetape','<div class="leg-modal-route"><strong>'+E(from.name)+'</strong><span>↓</span><strong>'+E(to.name)+'</strong></div>'+(s.routeReview?'<p class="leg-review">Rækkefølgen er ændret. Kontrollér transportform og noter for den nye etape.</p>':'')+'<label>Transportform<select name="mode">'+options(modes,s.mode||'unset')+'</select></label>'+area('Transportnoter','transport',s.transport,'Fx PATH Newport → 33rd Street')+'<div class="form-grid"><label>Estimeret tid (min.)<input type="number" name="durationMinutes" min="1" max="10080" step="1" value="'+E(s.durationMinutes??'')+'" placeholder="Valgfrit"></label><label>Estimeret afstand (km)<input type="number" name="distanceKm" min="0.01" max="50000" step="0.01" value="'+E(s.distanceKm??'')+'" placeholder="Valgfrit"></label></div><p class="hint">Estimeret tid og afstand kan indtastes manuelt. Google Maps viser aktuelle ruter og tider.</p>',v=>{
  s.mode=v.mode;s.transport=v.transport.trim();s.durationMinutes=v.durationMinutes?Number(v.durationMinutes):null;s.distanceKm=v.distanceKm?Number(v.distanceKm):null;s.routeReview=false;
  persist('Transportetapen er gemt');return true;
 },btn('delete-leg','Slet transportetape','btn danger',idAttr(s.id)));
}
function viewStopPhoto(s){
 if(!s)return;const p=placeFor(db,s),image=photoFor(s,p);if(!image)return;
 dialog.classList.remove('import-wide');dialog.classList.add('photo-lightbox');
 dialog.innerHTML='<div class="modal-head"><h2>'+E(p.name)+'</h2>'+btn('close','×','iconbutton','aria-label="Luk"')+'</div><div class="modal-body">'+photoHTML(image,p.name)+'</div><div class="modal-actions">'+btn('close','Luk','btn primary')+'</div>';
 if(!dialog.open)dialog.showModal();
}
function stopModal(s=null,preset=null){
 const p=s?placeFor(db,s):preset,d=s?db.days.find(x=>x.id===s.dayId):day();if(!d){notify('Vælg først en dag');return}
 const currentPlaces=db.places.filter(x=>x.tripId===tripId);
 const dateFields='<label>Dag<select name="dayId">'+daysFor(db,tripId).map(x=>'<option value="'+E(x.id)+'" '+(d.id===x.id?' selected':'')+'>'+E(short(x.date)+' · '+(x.title||'Dagsprogram'))+'</option>').join('')+'</select></label>';
 const lodgings=accommodationsFor(db,tripId),hotelIds=new Set(lodgings.map(x=>x.id));
 const placeOption=x=>'<option value="'+E(x.id)+'" '+(p?.id===x.id?' selected':'')+'>'+E(x.name)+'</option>';
 const picker='<label>Brug gemt sted eller overnatning<select id="saved-place"><option value="">Opret nyt sted</option>'+(lodgings.length?'<optgroup label="Rejsens overnatninger">'+lodgings.map(placeOption).join('')+'</optgroup>':'')+'<optgroup label="Andre gemte steder">'+currentPlaces.filter(x=>!hotelIds.has(x.id)).map(placeOption).join('')+'</optgroup></select></label>';
 modal(s?'Redigér rejsepunkt':'Tilføj rejsepunkt',dateFields+picker+field('Rejsepunktets navn','name',p?.name,'Fx Central Park','text',true)+field('Adresse eller søgning i Maps','query',p?.query,'Søg efter sted, adresse eller by')+'<label>Kategori<select name="category">'+options(categories,p?.category||'sight')+'</select></label><div class="form-grid">'+field('Tidspunkt','time',s?.time,'','time')+'<label>Transport hertil<select name="mode">'+options(modes,s?.mode||'unset')+'</select></label></div>'+(s?.legDeleted?'<p class="hint">Transportetapen er slettet. Vælg en transportform for at tilføje den igen.</p>':'')+area('Transportnoter','transport',s?.transport,'Fx PATH Newport → 33rd Street')+area('Noter','note',s?.note,'Billetter, åbningstid, pris m.m.'),v=>{
 if(!v.name.trim())return false;
 const target=db.days.find(x=>x.id===v.dayId&&x.tripId===tripId);if(!target)return false;
 const oldPlace=s?placeFor(db,s):null,savedId=dialog.querySelector('#saved-place')?.value;
 const saved=db.places.find(x=>x.id===savedId);
 const same=saved&&saved.name===v.name.trim()&&saved.query===(v.query.trim()||v.name.trim())&&saved.category===v.category;
 const values={...v,name:v.name.trim(),query:v.query.trim()||v.name.trim(),placeId:same?saved.id:null};
 if(s){
 if(same){s.placeId=saved.id}else if(oldPlace.name!==values.name||oldPlace.query!==values.query||oldPlace.category!==values.category){const np={id:uid(),tripId,name:values.name,query:values.query,category:values.category};db.places.push(np);s.placeId=np.id}
 Object.assign(s,{time:v.time,mode:v.mode,note:v.note,transport:v.transport});
 if(s.legDeleted&&(v.mode!=='none'||v.transport.trim()))delete s.legDeleted;
 if(s.dayId!==target.id){const old=s.dayId,beforeOld=legOrigins(db,old),beforeTarget=legOrigins(db,target.id);s.dayId=target.id;s.order=stopsFor(db,target.id).filter(x=>x.id!==s.id).length;stopsFor(db,old).forEach((x,i)=>x.order=i);reviewChangedLegs(db,old,beforeOld);reviewChangedLegs(db,target.id,beforeTarget)}
 }else insertStop(db,target,values);
 dayId=target.id;persist('Rejsepunktet er gemt');return true;
 },s?btn('delete-stop','Slet rejsepunkt','btn danger',idAttr(s.id)):'');
 const sel=dialog.querySelector('#saved-place');if(sel)sel.addEventListener('change',()=>{const p=db.places.find(x=>x.id===sel.value);if(!p)return;for(const k of ['name','query','category'])dialog.querySelector('[name="'+k+'"]').value=p[k]});
 wirePlaceSearch('[name="name"]','[name="query"]',{searchName:false});
}
function placeModal(p){
 modal(p?'Redigér sted':'Opret sted',field('Navn','name',p?.name,'Fx Brooklyn Bridge','text',true)+field('Adresse eller søgning i Maps','query',p?.query,'Søg efter sted, adresse eller by')+'<label>Kategori<select name="category">'+options(categories,p?.category||'sight')+'</select></label>',v=>{
 if(!v.name.trim())return false;const val={name:v.name.trim(),query:v.query.trim()||v.name.trim(),category:v.category};
 if(p)Object.assign(p,val);else db.places.push({id:uid(),tripId,...val});persist('Stedet er gemt');return true;
 },p?btn('delete-place','Slet sted','btn danger',idAttr(p.id)):'');
 wirePlaceSearch('[name="name"]','[name="query"]');
}
function guideAnchor(url,label,cls='btn secondary'){
 const safe=safeGuideURL(url);return safe?'<a class="'+cls+'" href="'+E(safe)+'" target="_blank" rel="noopener noreferrer">'+E(label)+'</a>':'';
}
function savePointGuide(s,guide){
 if(!validGuide(guide))return false;
 const old=s.guide;
 if(Object.keys(guide).length)s.guide=guide;else delete s.guide;
 try{repo.save(db,{verify:true});saveFailed=false;render();notify('Informationen er gemt');return true}
 catch{if(old===undefined)delete s.guide;else s.guide=old;notify('Informationen kunne ikke gemmes. Kontrollér lagerpladsen eller genindlæs appen.');return false}
}
function showGuide(s){
 if(!s)return;const p=placeFor(db,s);if(!p)return;
 const guide=s.guide||{},place=guide.place,wiki=guide.wiki,image=photoFor(s,p)||guide.photo,tripDestination=trip()?.destination||'';
 const verified=!!(place&&wiki?.placeId===place.id);
 const section=(title,body)=>'<section class="guide-section"><h3>'+title+'</h3>'+body+'</section>';
 const textBlock=v=>'<p class="guide-text">'+E(v)+'</p>';
 const wikiBody=wiki?'<strong>'+E(wiki.title)+'</strong>'+textBlock(wiki.extract)+'<div class="guide-credit">'+guideAnchor(wiki.url,'Wikipedia · '+(wiki.lang==='da'?'Dansk':'Engelsk'),'text-link')+' · '+guideAnchor('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0','text-link')+'</div>':'';
 const wikipedia=verified?section('Om stedet',wikiBody):wiki?'<details class="guide-section"><summary>Tidligere gemt artikel (ikke stedbekræftet)</summary><div class="guide-credit">Denne artikel er fra den tidligere søgning. Kontrollér den, eller find det konkrete sted igen.</div>'+wikiBody+'</details>':'';
 const facts=place?section('Stedoplysninger','<strong>'+E(place.name)+'</strong><p class="guide-address">'+E(place.address)+'</p>'+(place.hours?'<p class="guide-text"><b>Registrerede åbningstider</b> · '+E(place.hours)+'</p>':'')+(place.phone?'<p class="guide-text"><b>Telefon:</b> '+E(place.phone)+'</p>':'')+'<div class="guide-links">'+(place.website?guideAnchor(place.website,'Stedets hjemmeside'):'')+guideAnchor(place.source,'Se stedets kilde')+'</div><p class="guide-credit">Steddata: © OpenStreetMap-bidragydere. '+guideAnchor('https://www.openstreetmap.org/copyright','Licens','text-link')+' · Kontrollér åbningstider hos stedet.</p>'):'';
 const ownLinks=guide.links?.length?section('Links','<div class="guide-links">'+guide.links.map(l=>guideAnchor(l.url,l.title)).join('')+'</div>'):'';
 const region=(p.query&&p.query!==p.name?p.query.replace(p.name,'').replace(/^[\s,;-]+/,''):tripDestination)||tripDestination;
 const webSearch='https://www.google.com/search?'+new URLSearchParams({q:[p.name,region,'official website'].filter(Boolean).join(' ')});
 const body='<div class="guide-heading"><span class="category cat-text-'+E(p.category)+'">'+E(categories[p.category]||'Andet')+'</span>'+(s.time?'<span class="guide-time">Kl. '+E(s.time)+'</span>':'')+'</div>'+
 (image?photoHTML(image,p.name):'<div class="guide-no-photo"><span>Intet bekræftet billede endnu</span>'+btn('find-stop-photo','Find billede','btn secondary',idAttr(s.id))+btn('stop-photo','Upload eget billede','btn secondary',idAttr(s.id))+'</div>')+
 (p.query&&p.query!==p.name?'<p class="guide-address">'+E(p.query)+'</p>':'')+'<div class="guide-links">'+link(mapsSearch(place?{name:place.name,query:place.name+', '+place.address}:p),'Google Maps','btn secondary')+guideAnchor(webSearch,'Find officiel hjemmeside')+'</div>'+
 facts+(guide.description?section('Min beskrivelse',textBlock(guide.description)):'')+wikipedia+(s.note?section('Mine noter',textBlock(s.note)):'')+ownLinks+
 '<section class="guide-section"><h3>'+(place?'Opdatér stedoplysninger':'Find det konkrete sted')+'</h3><p class="hint">Søg med stedets navn og by eller adresse. Bekræft det rigtige sted; kun direkte tilknyttede oplysninger og frit licenserede billeder hentes.</p><div class="guide-search precise-search"><label>Stedets navn<input id="guide-query" maxlength="160" value="'+E(p.name.slice(0,160))+'"></label><label>By eller adresse<input id="guide-region" maxlength="160" value="'+E(region.slice(0,160))+'"></label></div><button type="button" class="btn primary wide" id="guide-find">Find sted og information</button><p id="guide-status" class="hint" role="status"></p><div id="guide-results" class="guide-results"></div></section>';
 modal(p.name,body,()=>false,btn('edit-guide','Redigér information','btn secondary',idAttr(s.id)));
 dialog.classList.add('point-guide-dialog');
 dialog.querySelector('button[type="submit"]').hidden=true;
 const close=dialog.querySelector('.modal-actions [data-action="close"]');if(close)close.textContent='Luk';
 const search=dialog.querySelector('#guide-find'),query=dialog.querySelector('#guide-query'),location=dialog.querySelector('#guide-region'),status=dialog.querySelector('#guide-status'),results=dialog.querySelector('#guide-results');
 let request=0;
 search.onclick=async()=>{
  const number=++request,q=query.value.trim(),r=location.value.trim();
  if(q.length<2||!r){status.textContent='Indtast både et stednavn og en by eller adresse.';return}
  results.innerHTML='';status.textContent='Finder stedet ud fra navn og adresse …';search.disabled=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
   const candidates=await searchExactPlaces(q,r,p.category,{signal:controller.signal});
   if(number!==request||!status.isConnected||!dialog.open)return;
   status.textContent=candidates.length?'Vælg det sted, hvis adresse passer til din rejse.':'Ingen præcise stedmatch. Ret stednavn eller by/adresse, eller brug stedets hjemmeside. Der gemmes ikke et tilfældigt resultat.';
   results.innerHTML=candidates.map((c,i)=>'<article class="guide-result"><strong>'+E(c.name)+'</strong><p>'+E(c.address)+'</p><div class="guide-links">'+guideAnchor(c.source,'Kontrollér sted')+'<button type="button" class="btn primary" data-guide-result="'+i+'">Brug dette sted</button></div></article>').join('');
   results.querySelectorAll('[data-guide-result]').forEach(b=>b.onclick=async()=>{
    const candidate=candidates[Number(b.dataset.guideResult)];if(!candidate)return;
    const run=++request;search.disabled=true;results.querySelectorAll('button').forEach(x=>x.disabled=true);status.textContent='Henter stedets registrerede oplysninger og billedkilde …';
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),22000);
    try{
     const found=await fetchPlaceInfo(candidate,{signal:ctrl.signal});
     if(run!==request||!status.isConnected||!dialog.open)return;
     const next={...(s.guide||{}),place:found.place};
     if(found.wiki)next.wiki=found.wiki;
     if(found.photo)next.photo=found.photo;else if(s.guide?.place?.id!==found.place.id)delete next.photo;
     if(savePointGuide(s,next))showGuide(s);
     else status.textContent='Kunne ikke gemme stedoplysningerne.';
    }catch{if(status.isConnected&&dialog.open)status.textContent='Stedets oplysninger kunne ikke hentes. Prøv igen, eller åbn stedets hjemmeside.'}
    finally{clearTimeout(timer);if(search.isConnected){search.disabled=false;results.querySelectorAll('button').forEach(x=>x.disabled=false)}}
   });
  }catch{if(status.isConnected&&dialog.open)status.textContent='Stedsøgning er ikke tilgængelig lige nu. Kontrollér internetforbindelsen og prøv igen.'}
  finally{clearTimeout(timeout);if(search.isConnected)search.disabled=false}
 };
 for(const field of [query,location])field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search.click()}};
}
function editGuide(s){
 if(!s)return;const p=placeFor(db,s);if(!p)return;
 const guide=s.guide||{};
 const linkExamples={sight:'Hjemmeside, entré eller åbningstider',food:'Menukort, bordreservation eller hjemmeside',hotel:'Hotellets hjemmeside, reservation eller check-in',activity:'Billetter, booking eller praktiske oplysninger',transport:'Billet, trafikinfo eller operatørens hjemmeside'};
 const examples=linkExamples[p.category]||'Hjemmeside, billetter eller reservation';
 const row=l=>'<div class="guide-link-row"><label>Titel<input maxlength="120" data-guide-title placeholder="Fx Billetter eller menukort" value="'+E(l.title||'')+'"></label><label>Link<input type="url" maxlength="2048" data-guide-url placeholder="https://…" value="'+E(l.url||'')+'"></label><button type="button" class="btn danger guide-remove" aria-label="Fjern link">Fjern</button></div>';
 modal('Information om '+p.name,'<label>Min beskrivelse<textarea name="description" rows="5" maxlength="3000" placeholder="Hvad er værd at opleve? Praktiske oplysninger og anbefalinger.">'+E(guide.description||'')+'</textarea></label><section class="guide-section"><div class="guide-section-head"><h3>Egne links</h3><button type="button" class="btn secondary" id="guide-add-link">＋ Tilføj link</button></div><p class="hint">Fx '+E(examples)+'. Egne links deles kun, hvis noter er valgt.</p><div id="guide-edit-links">'+(guide.links||[]).map(row).join('')+'</div></section>'+(guide.wiki?'<label class="share-check"><input type="checkbox" name="removeWiki">Fjern gemt Wikipedia-artikel</label>':'')+'<p class="hint" id="guide-edit-status" role="status"></p>',v=>{
  const rows=[...dialog.querySelectorAll('.guide-link-row')],links=[];
  for(const r of rows){
   const title=r.querySelector('[data-guide-title]').value.trim(),raw=r.querySelector('[data-guide-url]').value.trim(),url=safeGuideURL(raw);
   if(!title&&!raw)continue;
   if(!title||!url){dialog.querySelector('#guide-edit-status').textContent='Giv hvert link en titel og en gyldig http- eller https-adresse.';return false}
   links.push({title,url});
  }
  const next={...guide};delete next.description;delete next.links;if(v.description.trim())next.description=v.description.trim();if(links.length)next.links=links;if(v.removeWiki)delete next.wiki;
  if(savePointGuide(s,next))showGuide(s);return false;
 },btn('point-guide','Tilbage','btn secondary',idAttr(s.id)));
 dialog.classList.add('point-guide-dialog');
 const holder=dialog.querySelector('#guide-edit-links'),add=dialog.querySelector('#guide-add-link'),sync=()=>{add.disabled=holder.children.length>=8};
 add.onclick=()=>{if(holder.children.length>=8)return;holder.insertAdjacentHTML('beforeend',row({}));sync();holder.lastElementChild.querySelector('[data-guide-title]').focus()};
 holder.onclick=e=>{const b=e.target.closest('.guide-remove');if(b){b.closest('.guide-link-row').remove();sync()}};
 sync();
}

function photoHTML(photo,name='',showTitle=false,zoomId=null,photoAction='view-photo'){
 if(!photo||!validPhoto(photo))return '';
 const credits=photo.kind!=='manual'?'<figcaption>'+E(photo.author)+' · '+(photo.licenseUrl?link(photo.licenseUrl,E(photo.license),'photo-source'):E(photo.license))+' · '+link(photo.source,'Kilde','photo-source')+'</figcaption>':'';
 const img='<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+E(photo.src)+'" alt="'+E(name)+'"><div class="photo-missing" hidden>Billedet kan ikke vises lige nu.</div>';
 return '<figure class="travel-photo'+(zoomId?' stop-thumb':'')+'">'+(zoomId?btn(photoAction,img,'photo-zoom',idAttr(zoomId)+' aria-label="'+(photoAction==='point-guide'?'Læs om ':'Se større billede af ')+E(name)+'"'):img)+(showTitle?'<div class="photo-title">'+E(photo.title)+'</div>':'')+credits+'</figure>';
}
function savePhoto(record,photo){
 const had=Object.hasOwn(record,'image'),old=record.image;
 if(photo===undefined)delete record.image;else record.image=photo;
 try{repo.save(db);saveFailed=false;notify('Billedet er gemt');render();return true}
 catch{if(had)record.image=old;else delete record.image;notify('Billedet kunne ikke gemmes. Lagerpladsen kan være fyldt.');return false}
}
let photoRequest=0,photoCandidates=[],photoTarget=null;
function photoModal(record,kind){
 if(!record)return;
 const p=kind==='stop'?placeFor(db,record):record,current=kind==='stop'?photoFor(record,p):record.image;
 let pending=null,loading=false;
 const body='<div id="image-preview">'+photoHTML(current,p?.name)+'</div><section class="photo-method"><h3>Find automatisk et billede</h3><p class="hint">Søg efter billeder af '+E(p?.name||'stedet')+'. Du vælger, hvilket billede der skal bruges.</p>'+btn(kind==='stop'?'find-stop-photo':'find-place-photo','Hent automatisk billeder','btn secondary wide',idAttr(record.id))+'</section><section class="photo-method"><h3>Tilføj eget billede</h3><div id="cover-credit"></div><button type="button" class="btn secondary" id="cover-find" aria-expanded="false" aria-controls="cover-search">Hent automatisk billeder af destinationen</button><div id="cover-search" hidden><label>Søg efter et sted eller motiv<input id="cover-query" maxlength="160" placeholder="Fx Brooklyn Bridge"></label><button type="button" id="cover-again" class="btn secondary">Søg igen</button><div id="cover-results" aria-live="polite"></div></div><label>Vælg et billede fra din enhed<input id="photo-upload" type="file" accept="image/*"></label><p class="hint" id="photo-upload-status" role="status">Billedet komprimeres og gemmes sammen med dine rejsedata på denne enhed.</p></section>'+(kind==='stop'?'<p class="hint">Billedet gemmes kun på dette rejsepunkt.</p>':'');
 const remove=(current?btn('photo-remove','Fjern billede','btn danger'):'')+(kind==='stop'&&Object.hasOwn(record,'image')&&p?.image?btn('photo-restore','Brug stedets billede','btn secondary'):'');
 modal('Billede · '+p?.name,body,()=>{if(loading||!pending)return false;return savePhoto(record,pending)},remove);
 photoTarget={record,kind,removePhoto:kind==='stop'&&p?.image?null:undefined};
 const file=dialog.querySelector('#photo-upload'),save=dialog.querySelector('button[type="submit"]'),status=dialog.querySelector('#photo-upload-status'),preview=dialog.querySelector('#image-preview');
 save.disabled=true;
 let request=0;
 file.addEventListener('change',async()=>{
  const currentRequest=++request;if(!file.files[0])return;
  loading=true;pending=null;save.disabled=true;status.textContent='Komprimerer billedet …';
  try{const photo=await compressPhoto(file.files[0]);if(currentRequest!==request||!file.isConnected)return;pending=photo;preview.innerHTML=photoHTML(photo,p?.name);status.textContent='Billedet er klar til at blive gemt.';save.disabled=false}
  catch(e){if(currentRequest!==request||!file.isConnected)return;status.textContent=e.message||'Billedet kunne ikke læses.'}
  finally{if(currentRequest===request)loading=false}
 });
}
function findPhotos(record,kind){
 if(!record)return;
 const p=kind==='stop'?placeFor(db,record):record;
 if(!p)return;
 const destination=db.trips.find(t=>t.id===p.tripId)?.destination||'';
 const confirmed=kind==='stop'?record.guide?.place:null;
 const query=(confirmed?[confirmed.name,confirmed.address].join(' '):[p.name,p.query&&p.query!==p.name?p.query:destination].filter(Boolean).join(' ')).trim().slice(0,160);
 photoTarget={record,kind};
 dialog.classList.remove('import-wide','photo-lightbox','point-guide-dialog');
 dialog.innerHTML='<div class="modal-head"><h2>Find billeder · '+E(p.name)+'</h2>'+btn('close','×','iconbutton','aria-label="Luk"')+'</div><div class="modal-body photo-search-body"><label>Søg efter stedet<input id="photo-query" maxlength="160" value="'+E(query)+'"></label>'+btn('search-photos','Søg igen','btn secondary')+'<p class="hint">Søger efter frit licenserede billeder via Openverse og Wikimedia Commons. Vælg det billede, der passer til stedet.'+(kind==='stop'?' Det valgte billede knyttes kun til dette rejsepunkt.':'')+'</p><div id="photo-results" aria-live="polite"></div></div><div class="modal-actions">'+btn(kind==='stop'?'stop-photo':'place-photo','Upload eget billede','btn secondary',idAttr(record.id))+btn('close','Luk','btn primary')+'</div>';
 if(!dialog.open)dialog.showModal();
 runPhotoSearch();
}
async function runPhotoSearch(){
 const input=dialog.querySelector('#photo-query'),results=dialog.querySelector('#photo-results');if(!input||!results)return;
 const query=input.value.trim(),request=++photoRequest;
 photoCandidates=[];
 if(!query){results.textContent='Skriv et sted at søge efter.';return}
 results.innerHTML='<p class="photo-status">Søger efter billeder …</p>';
 try{
  const candidates=await searchPhotos(query);
  if(request!==photoRequest||!results.isConnected||!dialog.open)return;
  photoCandidates=candidates;
  if(!candidates.length){results.innerHTML='<p class="photo-status">Ingen passende frit licenserede billeder fundet. Prøv et andet søgeord, eller upload dit eget billede.</p>';return}
  results.innerHTML='<div class="photo-results-grid">'+candidates.map((photo,i)=>'<div class="photo-result">'+photoHTML(photo,photo.title,true)+btn('select-photo','Brug billede','btn primary wide','data-index="'+i+'"')+'</div>').join('')+'</div>';
 }catch{if(request===photoRequest&&results.isConnected&&dialog.open)results.innerHTML='<p class="photo-status">Billedsøgningen er ikke tilgængelig lige nu. Tjek internetforbindelsen, prøv igen, eller upload dit eget billede.</p>'}
}
document.addEventListener('error',e=>{if(e.target.matches?.('.travel-photo img')){e.target.hidden=true;const fallback=e.target.nextElementSibling;if(fallback)fallback.hidden=false}},true);

function exportData(raw){
 const blob=new Blob([raw??JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=raw!=null?'tripsteps-original.json':'tripsteps-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify(raw!=null?'Originaldata klar til download':'Backup klar til download');
}
async function cacheApp(){
 if(!('serviceWorker' in navigator)){notify('Browseren understøtter ikke offline-app.');return}
 try{await navigator.serviceWorker.register('./sw.js');const reg=await navigator.serviceWorker.ready;const cache=await caches.open('tripsteps-v35');offlineReady=!!await cache.match('./index.html');render();notify(offlineReady?'Appens offline-filer er hentet.':'Offline-cache kunne ikke bekræftes.')}catch{notify('Offline-cache kunne ikke etableres i denne browser.')}
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id;
 if(a==='reload'){if(!saveFailed||confirm('Genindlæs og kassér ændringer, der ikke er gemt?'))window.location.reload();return}
 if(a==='raw')return exportData(repo.original.raw);
 if(a==='retry')return persist('Ændringerne er gemt');
 const menu=el.closest('.stop-menu');
 if(menu){menu.open=false;menu.querySelector('summary').focus({preventScroll:true})}
 if(a==='plan-mode'){planMode=el.dataset.mode==='travel'?'travel':'planning';db.profile.planMode=planMode;view='plan';persist();return}
 if(a==='today'){dayId=id;render();return}
 if(a==='go-next'){document.getElementById('point-'+id)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});return}
 if(a==='edit-leg')return legModal(db.stops.find(x=>x.id===id));
 if(a==='delete-leg'){if(confirm('Slet transportetapen? Begge rejsepunkter bevares.')){if(removeLeg(db,id)){dialog.close();persist('Transportetapen er slettet')}}return}
 if(a==='view-photo')return viewStopPhoto(db.stops.find(x=>x.id===id));
 if(a==='point-guide')return showGuide(db.stops.find(x=>x.id===id));
 if(a==='edit-guide')return editGuide(db.stops.find(x=>x.id===id));
 if(a==='view'){view=el.dataset.view;render();return}
 if(a==='trip'){setTrip(id);return}
 if(a==='day'){dayId=id;render();return}
 if(a==='intro')return welcome(true);
 if(a==='add-trip')return importer.chooser();
 if(a==='share-trip')return shares.send(tripId);
 if(a==='manage-links')return shares.manage();
 if(a==='edit-trip')return tripModal(true);
 if(a==='edit-day')return modal('Redigér dagsprogram',field('Dagens titel','title',day().title,'Fx Central Park'),v=>{day().title=v.title.trim();persist('Dagen er gemt');return true});
 if(a==='add-stop')return stopModal();
 if(a==='edit-stop')return stopModal(db.stops.find(x=>x.id===id));
 if(a==='place-to-day')return stopModal(null,db.places.find(x=>x.id===id));
 if(a==='stop-photo')return photoModal(db.stops.find(x=>x.id===id),'stop');
 if(a==='place-photo')return photoModal(db.places.find(x=>x.id===id),'place');
 if(a==='batch-photos')return batchPhotos();
 if(a==='find-place-photo')return findPhotos(db.places.find(x=>x.id===id),'place');
 if(a==='find-stop-photo')return findPhotos(db.stops.find(x=>x.id===id),'stop');
 if(a==='search-photos')return runPhotoSearch();
 if(a==='select-photo'){const photo=photoCandidates[Number(el.dataset.index)];if(photo&&photoTarget&&['stop','place'].includes(photoTarget.kind)&&savePhoto(photoTarget.record,photo))dialog.close();return}
 if(a==='photo-remove'||a==='photo-restore'){if(photoTarget&&savePhoto(photoTarget.record,a==='photo-restore'?undefined:photoTarget.removePhoto))dialog.close();return}
 if(a==='add-place')return placeModal(null);
 if(a==='edit-place')return placeModal(db.places.find(x=>x.id===id));
 if(a==='complete'){let s=db.stops.find(x=>x.id===id);if(s){s.completed=!s.completed;persist()}return}
 if(a==='up'||a==='down'){if(db.profile.showReorder!==false){reorder(db,id,a==='up'?-1:1);persist('Rækkefølgen er ændret. Kontrollér berørte transportetaper.')}return}
 if(a==='delete-stop'){if(confirm('Slet dette rejsepunkt fra dagsplanen?')){removeStop(db,id);dialog.close();persist('Rejsepunktet er slettet')}return}
 if(a==='delete-place'){if(db.trips.some(t=>t.accommodationIds?.includes(id))){notify('Stedet er gemt som en af rejsens overnatninger. Fjern det først under Redigér rejse.');return}if(db.stops.some(s=>s.placeId===id)){notify('Stedet bruges i en dagsplan. Fjern først rejsepunkterne.');return}if(confirm('Slet dette gemte sted?')){db.places=db.places.filter(x=>x.id!==id);dialog.close();persist('Stedet er slettet')}return}
 if(a==='delete-trip'){if(confirm('Vil du slette hele rejsen og dens dagsplaner?')){removeTrip(db,tripId);tripId=db.trips[0]?.id;dayId=daysFor(db,tripId)[0]?.id;persist('Rejsen er slettet')}return}
 if(a==='close'){dialog.close();return}
 if(a==='export'){exportData();return}
 if(a==='import'){document.querySelector('#import-file')?.click();return}
 if(a==='cache'){cacheApp();return}
 if(a==='install'&&installEvent){installEvent.prompt();installEvent=null;render()}
});
document.addEventListener('submit',e=>{
 if(e.target.id==='modal-form'){e.preventDefault();const values=Object.fromEntries(new FormData(e.target));if(onSave?.(values)!==false)dialog.close()}
 if(e.target.id==='profile-form'){e.preventDefault();const name=new FormData(e.target).get('name').trim();if(name){db.profile.name=name;persist('Profil gemt')}}
});
document.addEventListener('change',async e=>{
 if(e.target.id==='trip-select'){if(e.target.value==='__new_trip__'){e.target.value=tripId||'';importer.chooser()}else setTrip(e.target.value);return}
 if(e.target.id==='show-reorder'){db.profile.showReorder=e.target.checked;persist('Indstillingen er gemt');return}
 if(e.target.id==='import-file'){
 const file=e.target.files[0];if(!file)return;
 e.target.value='';
 let imported;
 try{imported=JSON.parse(await file.text());if(!validateDB(imported))throw Error()}
 catch{notify('Filen er ikke en gyldig TripSteps-backup.');return}
 if(!confirm('Erstat alle lokale rejser og eventuelle ugemte ændringer med denne backup? Antal rejser i filen: '+imported.trips.length))return;
 try{repo.save(imported,{restore:true})}
 catch(error){notify(error.code==='conflict'?error.message:'Backup kunne ikke gemmes. Kontrollér lagerpladsen. Dine rejser er uændrede.');return}
 loadFailed=saveFailed=false;
 db=imported;planMode=db.profile.planMode==='travel'?'travel':'planning';tripId=db.trips[0]?.id;dayId=initialDay(db,tripId);
 render();notify('Backup gendannet');
 }
});
document.addEventListener('click',e=>{document.querySelectorAll('.stop-menu[open]').forEach(menu=>{if(!menu.contains(e.target))menu.open=false})});
dialog.addEventListener('close',()=>dialog.classList.remove('photo-lightbox','point-guide-dialog'));
document.addEventListener('toggle',e=>{
 const m=e.target;
 if(!m.matches('.stop-menu[open]'))return;
 m.classList.toggle('above',m.getBoundingClientRect().bottom+280>innerHeight&&m.getBoundingClientRect().top>200);
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.stop-menu[open]').forEach(m=>{m.open=false;m.querySelector('summary').focus()});if(e.target.id==='photo-query'&&e.key==='Enter'){e.preventDefault();runPhotoSearch()}});
document.addEventListener('input',e=>{if(e.target.id==='place-search'){const at=e.target.selectionStart;placeFilter=e.target.value;render();const n=document.querySelector('#place-search');n.focus();n.setSelectionRange(at,at)}});
window.addEventListener('online',render);window.addEventListener('offline',render);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if(view==='settings')render()});
const shares=sharing({dialog,E,btn,db:()=>db,open:setTrip,notify,save:next=>{repo.save(next,{verify:true});db=next;saveFailed=false}});
function incoming(){
 if(loadFailed||!window.location?.hash?.startsWith('#trip='))return false;
 const href=window.location.href;
 if(dialog.open){notify('Luk redigering og indsæt linket under ＋ Ny rejse → Modtag rejse.');return true}
 const intro=document.querySelector('#intro');
 if(intro?.open)intro.close();
 window.history.replaceState(null,'',window.location.pathname);
 render();shares.receive(href);return true;
}
window.addEventListener('hashchange',incoming);
async function start(){
 if(loadFailed)return recovery();
 if(incoming())return;
 if(legacyTrip==='new-york-2026'){
  const existing=db.trips.find(t=>t.testPlan?.startsWith?.('nyc-'));
  if(existing){setTrip(existing.id);return}
 }
 render();
 if(!db.trips.length&&needsIntro())welcome();
}
start();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async()=>{offlineReady=!!await (await caches.open('tripsteps-v35')).match('./index.html');if(view==='settings')render()}).catch(()=>{});
