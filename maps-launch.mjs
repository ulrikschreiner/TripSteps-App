// Use native destinations only for the two Maps URL shapes built by TripSteps.
export function mapsLaunchTarget(url,agent='',touchPoints=0){
 const other={href:url,platform:'other'};
 let u;try{u=new URL(url)}catch{return other}
 if(u.origin!=='https://www.google.com'||u.username||u.password||u.hash)return other;
 const search=u.pathname==='/maps/search/',q=u.searchParams;
 if((!search&&u.pathname!=='/maps/dir/')||!q.get(search?'query':'destination'))return other;
 if(/iPhone|iPad|iPod/i.test(agent)||(/Macintosh/i.test(agent)&&touchPoints>1)){
  // Send directions directly to Maps, with the original HTTPS route as backup.
  if(!search){
   const params=new URLSearchParams();
   if(q.get('origin'))params.set('saddr',q.get('origin'));
   params.set('daddr',q.get('destination'));
   if(q.get('travelmode'))params.set('directionsmode',q.get('travelmode'));
   return {href:url,platform:'ios',appHref:'comgooglemaps://?'+params};
  }
  return {href:url,platform:'ios',appHref:'comgooglemapsurl:'+url.slice(6)};
 }
 if(/Android/i.test(agent)){
  if(/Chrome\//i.test(agent)&&!/(; wv\)|Version\/4\.0)/i.test(agent)){
   const href='intent://www.google.com'+u.pathname+u.search+'#Intent;scheme=https;package=com.google.android.apps.maps;S.browser_fallback_url='+encodeURIComponent(url)+';end';
   return {href,platform:'android'};
  }
  return {href:url,platform:'android'};
 }
 return {href:url,platform:'desktop'};
}

// Attempt the app during the original tap. Never send the user to the
// browser on return from Maps. Leave modified clicks and long presses alone.
export function installMapsFallback(doc,win){
 let cancel=()=>{};
 doc.addEventListener('click',event=>{
  cancel();
  const anchor=event.target.closest?.('a[data-maps-ios]');
  if(!anchor||event.defaultPrevented||event.button>0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const url=anchor.href;
  const {appHref}=mapsLaunchTarget(url,'iPhone');
  if(!appHref||doc.hidden)return;
  const timer=win.setTimeout(()=>{
   stop();
   if(!doc.hidden)win.location.assign(url);
  },2000);
  function hide(){if(doc.hidden)stop()}
  function stop(){
   win.clearTimeout(timer);
   doc.removeEventListener('visibilitychange',hide);
   win.removeEventListener('pagehide',stop);
   cancel=()=>{};
  }
  cancel=stop;
  doc.addEventListener('visibilitychange',hide);
  win.addEventListener('pagehide',stop);
  try{
   win.location.assign(appHref);
   event.preventDefault();
  }catch{
   // If iOS rejects the scheme synchronously, follow the HTTPS anchor.
   stop();
  }
 },true);
}
