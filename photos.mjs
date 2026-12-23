const MAX_DATA=70000,MAX_COVER_DATA=220000;
export function validCoverPhoto(photo){return photo==null||(['commons','openverse'].includes(photo?.kind)&&validPhoto(photo))||(photo?.kind==='manual'&&typeof photo.src==='string'&&photo.src.length<=MAX_COVER_DATA&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.src));}
function trustedURL(value,hosts){
 try{const u=new URL(value);return u.protocol==='https:'&&(!hosts||hosts.includes(u.hostname))&&!u.username&&!u.password?u.href:''}catch{return ''}
}
export function validPhoto(photo){
 if(photo===undefined||photo===null)return true;
 if(!photo||typeof photo!=='object')return false;
 if(photo.kind==='manual')return typeof photo.src==='string'&&photo.src.length<=MAX_DATA&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.src);
 return ['commons','openverse'].includes(photo.kind)&&!!trustedURL(photo.src,photo.kind==='commons'?['upload.wikimedia.org']:['api.openverse.org','images.openverse.org','openverse.org','api.openverse.engineering'])&&!!trustedURL(photo.source,photo.kind==='commons'?['commons.wikimedia.org']:null)&&typeof photo.author==='string'&&typeof photo.license==='string'&&typeof photo.title==='string'&&(!photo.licenseUrl||!!trustedURL(photo.licenseUrl,['creativecommons.org','www.creativecommons.org']));
}
export function photoFor(stop,place){return Object.hasOwn(stop,'image')?stop.image:place?.image}
const clean=v=>String(v||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim().slice(0,250);
export function commonsCandidates(payload){
 return (payload?.query?.pages||[]).slice().sort((a,b)=>(a.index||0)-(b.index||0)).flatMap(p=>{
  const i=p.imageinfo?.[0],m=i?.extmetadata;if(!i||!m||!/^image\/(jpeg|png|webp)$/.test(i.mime||''))return [];
  const license=clean(m.LicenseShortName?.value);
  if(!/^(CC BY(?:-SA)? \d(?:\.\d)?|CC0|Public domain|PDM)/i.test(license))return [];
  const src=trustedURL(i.thumburl||i.url,['upload.wikimedia.org']),source=trustedURL(i.descriptionurl,['commons.wikimedia.org']),licenseUrl=trustedURL(m.LicenseUrl?.value,['creativecommons.org','www.creativecommons.org']);
  const photo={kind:'commons',src,source,author:clean(m.Artist?.value)||'Se billedets kildeside',license,licenseUrl,title:clean(p.title?.replace(/^File:/,''))};
  return validPhoto(photo)?[photo]:[];
 }).slice(0,8);
}
export function commonsSearchURL(query,width=640){
 const p=new URLSearchParams({action:'query',generator:'search',gsrnamespace:'6',gsrsearch:query,gsrlimit:'18',prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:String(width),iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl',format:'json',formatversion:'2',origin:'*'});
 return 'https://commons.wikimedia.org/w/api.php?'+p;
}
export function openverseCandidates(payload){
 const labels={by:'CC BY','by-sa':'CC BY-SA',cc0:'CC0',pdm:'Public domain'};
 return (Array.isArray(payload?.results)?payload.results:[]).flatMap(r=>{
  if(!labels[r.license]||r.mature||r.category&&r.category!=='photograph')return [];
  const photo={kind:'openverse',src:trustedURL(r.thumbnail,['api.openverse.org','images.openverse.org','openverse.org','api.openverse.engineering']),source:trustedURL(r.foreign_landing_url,null),title:clean(r.title),author:clean(r.creator)||'Se billedets kildeside',license:labels[r.license]+(r.license_version?' '+r.license_version:''),licenseUrl:trustedURL(r.license_url,['creativecommons.org','www.creativecommons.org'])};
  return validPhoto(photo)?[photo]:[];
 }).slice(0,8);
}
async function requestJSON(url,fetcher){
 const response=await fetcher(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Billedsøgning mislykkedes');
 const payload=await response.json();if(payload.error)throw Error('Billedsøgning mislykkedes');return payload;
}
export async function searchPhotos(query,fetcher=globalThis.fetch,{cover=false}={}){
 let ok=false;
 try{
  const args=new URLSearchParams({q:query,page_size:'14',category:'photograph',license:'by,by-sa,cc0,pdm',mature:'false'});
  if(cover)args.set('aspect_ratio','wide');
  const results=openverseCandidates(await requestJSON('https://api.openverse.org/v1/images/?'+args,fetcher));ok=true;if(results.length)return results;
 }catch{}
 try{const results=commonsCandidates(await requestJSON(commonsSearchURL(query,cover?1440:640),fetcher));ok=true;if(results.length)return results}catch{}
 if(!ok)throw Error('Billedsøgning mislykkedes');
 return [];
}
export async function compressPhoto(file,{cover=false}={}){
 if(!file?.type?.startsWith('image/')||file.size>25*1024*1024)throw Error('Vælg en billedfil på højst 25 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Billedet kunne ikke læses.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const size of (cover?[1440,1200,960,760,640,480]:[640,520,400,320])){
   const ratio=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const q of [.78,.62,.46,.32]){
    const src=canvas.toDataURL('image/jpeg',q);const photo={kind:'manual',src};if(cover?validCoverPhoto(photo):validPhoto(photo))return photo;
   }
  }
  throw Error('Billedet kunne ikke komprimeres.');
 }finally{URL.revokeObjectURL(url)}
}
