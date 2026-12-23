const key='tripsteps.intro.v1';
export const steps=[
 ['Velkommen til TripSteps','Store oplevelser starter med små skridt.','Planlæg din rejse, saml dine oplevelser og hav hele rejsen lige ved hånden.'],
 ['Planlægning','Fra idé til færdig rejseplan','Tilføj oplevelser dag for dag, eller importér en rejseplan fra en PDF. Du kan rette planen, før du gemmer.'],
 ['Steder','Giv din rejse liv','Hent automatisk billeder til alle dine steder på én gang, eller tilføj dine egne. Billeder, du allerede har valgt, bliver bevaret.'],
 ['Transport','Fra oplevelse til oplevelse','Vælg transport mellem to rejsepunkter. Tryk på “Vis etape i Maps” for at åbne ruten i Google Maps.'],
 ['På rejsen','Mindre planlægning. Flere oplevelser.','Skift til “På rejsen” for at se næste stop. Markér det, du har oplevet, og følg dagens program.']
];
export function needsIntro(){
 try{return localStorage.getItem(key)!=='done'}catch{return true}
}
export function swipeStep(dx,dy){
 return Math.abs(dx)>=42&&Math.abs(dx)>Math.abs(dy)*1.5?-Math.sign(dx):0;
}
const arrow='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
function photoExample(){
 const cards=[['Seværdighed','Moraine Lake'],['Aktivitet','Banff Gondola'],['Vandretur','Johnston Canyon']];
 const sparkle='<path d="M10 3 12.5 10 19 12.5 12.5 15 10 22 7.5 15 1 12.5 7.5 10Z M19 2v6m-3-3h6"/>';
 const camera='<path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>';
 const option=(svg,label)=>`<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>${label}</span>`;
 return cards.map(([category,name],i)=>`<div class="tour-place"><div class="tour-pic pic-${i}"></div><div><small>${category}</small><b>${name}</b></div></div>`).join('')+
  '<div class="tour-photo-options">'+option(sparkle,'Hent billeder til alle steder')+option(camera,'Tilføj egne billeder')+'</div>';
}
function sample(i,icon){
 if(!i)return '<span class="tour-location"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>Moraine Lake, Canada</span>';
 const row=(cat,time,title,extra='',next=false)=>`<div class="tour-row ${next?'tour-highlight':''}"><i class="cat-${cat}">${icon(cat)}</i><div><small>${time}</small><b>${title}</b>${extra}</div></div>`;
 const hotel=row('hotel','08.00 · Hotel','Lake Louise');
 const lake=row('sight','09.00 · Seværdighed','Moraine Lake');
 const coffee=row('food','12.30 · Mad & drikke','Frokost i landsbyen');
 const days='<div class="tour-days">'+['Tir. 13.','Ons. 14.','Tor. 15.','Fre. 16.'].map(x=>'<span>'+x.replace(' ','<br>')+'</span>').join('')+'</div>';
 const title=['','Dagsplan','Mine steder','Dagens ruter','På rejsen'][i];
 const body=[
  '',
  days+hotel+lake+coffee,
  i===2?photoExample():'',
  hotel+'<div class="tour-link">'+icon('transit')+'<div>Bus til Moraine Lake<small>Lake Louise → Moraine Lake</small><strong>Vis etape i Maps</strong></div></div>'+lake,
  '<div class="tour-progress">1 af 3 oplevet</div>'+row('hotel','08.00 · Hotel','Lake Louise','<em>✓ &nbsp; Oplevet</em>')+row('sight','09.00 · Næste rejsepunkt','Moraine Lake','<em>◯ &nbsp; Markér som oplevet</em>',true)+coffee
 ][i];
 return `<div class="tour-phone"><div class="tour-notch"></div><div class="tour-phone-head"><img src="./icon-v10-192.png" width="25" alt="">TripSteps</div><div class="tour-banner">Canada · Banff</div><div class="tour-phone-content"><div class="tour-view">${title}</div>${body}</div></div>`;
}
export function openIntro({hasTrips,icon,create,replay=false}){
 const dialog=document.querySelector('#intro');
 if(!dialog?.showModal||dialog.open)return;
 let index=0,start=null;
 const last=steps.length-1;
 const done=()=>{
  try{localStorage.setItem(key,'done')}catch{}
  dialog.close();
 };
 dialog.innerHTML=`<div class="tour-wrap">
  <div class="tour-head"><div><img src="./icon-v10-192.png" width="38" alt="">TripSteps</div><button class="tour-skip" type="button">Spring over</button></div>
  <div class="tour-art" aria-hidden="true"></div>
  <div class="tour-copy" aria-live="polite" aria-atomic="true"></div>
  <div class="tour-foot"><div class="tour-dots" role="group" aria-label="Vælg trin">${steps.map((s,i)=>`<button type="button" aria-label="Trin ${i+1} af 5, ${s[0]}"></button>`).join('')}</div>
  <div class="tour-controls"><button class="tour-back" type="button" aria-label="Forrige trin">${arrow}</button><button type="button" class="tour-next"></button></div></div></div>`;
 const get=sel=>dialog.querySelector(sel);
 const next=get('.tour-next'),back=get('.tour-back'),skip=get('.tour-skip'),dots=[...dialog.querySelectorAll('.tour-dots button')];
 function go(n){
  if(n<0||n>last)return;
  dialog.dataset.direction=n<index?'back':'forward';
  index=n;
  const [label,title,text]=steps[n];
  dialog.dataset.step=n;
  get('.tour-art').innerHTML=sample(n,icon);
  get('.tour-copy').innerHTML=`<div><small>${label}</small><h2 id="tour-title">${title}</h2><p>${text}</p></div>`;
  dots.forEach((dot,j)=>dot.setAttribute('aria-current',j===n?'step':'false'));
  if(!n&&document.activeElement===back)next.focus({preventScroll:true});
  back.hidden=!n;
  next.innerHTML=(n===last?(replay?'Luk introduktion':hasTrips?'Gå til mine rejser':'Opret min første rejse'):n?'Næste':'Kom i gang')+arrow;
  skip.textContent=n===last?'Luk':'Spring over';
  dialog.scrollTop=0;
 }
 skip.onclick=done;
 dialog.oncancel=e=>{e.preventDefault();done()};
 back.onclick=()=>go(index-1);
 next.onclick=()=>{
  if(index<last)return go(index+1);
  done();
  if(!hasTrips&&!replay)create();
 };
 dots.forEach((dot,i)=>dot.onclick=()=>go(i));
 dialog.onkeydown=e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1))}
 };
 dialog.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
 dialog.ontouchcancel=()=>{start=null};
 dialog.ontouchend=e=>{
  if(!start)return;
  const end=e.changedTouches[0],change=swipeStep(end.clientX-start.clientX,end.clientY-start.clientY);
  start=null;
  if(change){if(e.cancelable)e.preventDefault();go(index+change)}
 };
 go(0);
 dialog.showModal();
 next.focus({preventScroll:true});
}
