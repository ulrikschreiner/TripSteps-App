export async function decodeFrame(source,canvas,still=false){
 const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
 if(!w||!h)return '';
 const {default:decode}=await import('./vendor/jsqr/decode.mjs');
 const factor=Math.min(1,(still?1800:800)/Math.max(w,h));
 canvas.width=Math.round(w*factor);canvas.height=Math.round(h*factor);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 return decode(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})?.data||'';
}
export function attachScanner({dialog,video,start,picture,message,accept,read=decodeFrame}){
 let stream,timer,run=0,active=false;
 const canvas=document.createElement('canvas');
 function stop(){
  ++run;clearTimeout(timer);active=false;
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  video.srcObject=null;video.hidden=true;
  start.textContent='Scan QR-kode';
  document.removeEventListener('visibilitychange',hide);
  window.removeEventListener('pagehide',stop);
  dialog.removeEventListener('close',stop);
 }
 function hide(){if(document.hidden){stop();message.textContent='Kameraet er stoppet. Tryk på Scan QR-kode for at fortsætte.'}}
 function current(id){return id===run&&dialog.open&&video.isConnected}
 async function tick(id){
  if(!current(id))return;
  try{
   const value=await read(video,canvas);
   if(!current(id))return;
   if(value&&accept(value)){stop();return}
   if(value)message.textContent='Brug en QR-kode fra TripSteps.';
   timer=setTimeout(()=>tick(id),170);
  }catch{if(current(id)){stop();message.textContent='Kameraet kunne ikke læse billedet. Vælg et foto eller indsæt linket.'}}
 }
 start.onclick=async()=>{
  if(active){stop();message.textContent='';return}
  stop();const id=run;
  if(!navigator.mediaDevices?.getUserMedia){message.textContent='Kameraet er ikke tilgængeligt her. Vælg et billede af QR-koden eller indsæt linket.';return}
  active=true;start.textContent='Stop kamera';message.textContent='Giv TripSteps adgang til kameraet.';
  dialog.addEventListener('close',stop);
  document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',stop);
  try{
   const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
   if(!current(id)){camera.getTracks().forEach(t=>t.stop());return}
   stream=camera;video.muted=true;video.playsInline=true;video.hidden=false;video.srcObject=camera;
   await video.play();
   if(!current(id))return;
   message.textContent='Hold hele QR-koden inden for billedet.';
   video.scrollIntoView({block:'nearest'});tick(id);
  }catch(e){
   if(!current(id))return;
   stop();message.textContent=e.name==='NotAllowedError'?'Kameraadgang er slået fra. Tillad kamera i indstillingerne, vælg et billede eller indsæt linket.':'Kan ikke åbne kameraet. Vælg et billede eller indsæt linket.';
  }
 };
 picture.onchange=async()=>{
  const file=picture.files[0];picture.value='';if(!file)return;
  stop();const id=run,img=new Image(),url=URL.createObjectURL(file);
  try{
   message.textContent='Læser QR-koden …';img.src=url;await img.decode();
   const value=await read(img,canvas,true);
   if(current(id)&&(!value||!accept(value)))message.textContent='Ingen gyldig TripSteps-kode fundet. Prøv et andet billede.';
  }catch{if(current(id))message.textContent='Kunne ikke læse billedet.'}
  finally{URL.revokeObjectURL(url)}
 };
 return stop;
}
