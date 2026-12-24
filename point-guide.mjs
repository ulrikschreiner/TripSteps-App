import {commonsCandidates,validPhoto} from './photos.mjs';
const text=(v,max)=>typeof v==='string'&&v.length<=max;
export function safeGuideURL(value){
 if(!text(value,2048)||!value.trim())return '';
 try{const u=new URL(value.trim());return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function wikiURL(value,lang){
 if(!['da','en'].includes(lang)||!safeGuideURL(value))return false;
 const u=new URL(value);return u.protocol==='https:'&&u.hostname===lang+'.wikipedia.org'&&u.pathname.startsWith('/wiki/')&&!u.port;
}
export function validGuide(g){
 if(g===undefined)return true;
 return !!g&&typeof g==='object'&&!Array.isArray(g)&&
  (g.description===undefined||text(g.description,3000))&&
  (g.place===undefined||validPlaceInfo(g.place))&&(g.photo===undefined||(g.photo&&g.photo.kind==='commons'&&validPhoto(g.photo)))&&
  (g.links===undefined||(Array.isArray(g.links)&&g.links.length<=8&&g.links.every(l=>l&&text(l.title,120)&&l.title.trim()&&safeGuideURL(l.url))))&&
  (g.wiki===undefined||(g.wiki&&text(g.wiki.title,300)&&text(g.wiki.extract,1200)&&g.wiki.extract.trim()&&wikiURL(g.wiki.url,g.wiki.lang)&&text(g.wiki.savedAt,40)&&(g.wiki.placeId===undefined||/^(node|way|relation)\/\d+$/.test(g.wiki.placeId))));
}
export function guideForShare(g,notes,images=true){
 if(!validGuide(g)||!g)return undefined;
 const result={};
 if(notes){if(g.description)result.description=g.description;if(g.links?.length)result.links=g.links.map(l=>({title:l.title,url:l.url}));}
 if(g.place)result.place={...g.place};
 if(images&&g.photo)result.photo={...g.photo};
 if(g.wiki)result.wiki={title:g.wiki.title,extract:g.wiki.extract,url:g.wiki.url,lang:g.wiki.lang,savedAt:g.wiki.savedAt,...(g.wiki.placeId?{placeId:g.wiki.placeId}:{})};
 return Object.keys(result).length?result:undefined;
}
export function wikiCandidates(payload,lang){
 if(!['da','en'].includes(lang))return [];
 const pages=payload?.query?.pages;
 if(!Array.isArray(pages))return [];
 return [...pages].sort((a,b)=>(a.index??999)-(b.index??999)).flatMap(p=>{
  const item={title:p.title,extract:typeof p.extract==='string'?p.extract.trim().slice(0,1200):'',url:p.fullurl,lang,savedAt:new Date().toISOString()};
  return p.ns===0&&!p.missing&&!Object.hasOwn(p.pageprops||{},'disambiguation')&&validGuide({wiki:item})?[item]:[];
 }).slice(0,5);
}
export async function searchWiki(query,lang='da',{fetcher=globalThis.fetch,signal}={}){
 if(!['da','en'].includes(lang))throw Error('Vælg dansk eller engelsk.');
 const q=query.trim().slice(0,160);
 if(q.length<2)return [];
 const params=new URLSearchParams({action:'query',generator:'search',gsrsearch:q,gsrnamespace:'0',gsrlimit:'5',prop:'extracts|info|pageprops',exintro:'1',explaintext:'1',exchars:'1000',exlimit:'5',inprop:'url',ppprop:'disambiguation',format:'json',formatversion:'2',origin:'*'});
 const res=await fetcher('https://'+lang+'.wikipedia.org/w/api.php?'+params,{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});
 if(!res.ok)throw Error('Wikipedia kan ikke tilgås lige nu.');
 const data=await res.json();
 if(data.error)throw Error('Wikipedia kan ikke tilgås lige nu.');
 return wikiCandidates(data,lang);
}

// Search a map provider first. Never choose an encyclopedia article by keyword.
const osmTypes={N:'node',W:'way',R:'relation'};
const normalize=v=>String(v||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const bounded=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
export function exactPlaceMatches(payload,name,category){
 const wanted=normalize(name).replace(/^(besog|besoeg|visit|se|the|middag pa|frokost pa) /,'');
 if(!wanted)return [];
 const words=wanted.split(' ');
 const seen=new Set();
 return (Array.isArray(payload?.features)?payload.features:[]).flatMap(f=>{
  const p=f?.properties;if(!p)return [];
  const type=osmTypes[p.osm_type],id=String(p.osm_id||''),n=bounded(p.name),normalized=normalize(n);
  if(!type||!/^\d+$/.test(id)||!n||seen.has(type+'/'+id))return [];
  // Allow the exact name or the same full phrase with a qualifying word.
  if(normalized!==wanted&&!(words.length>=2&&(' '+normalized+' ').includes(' '+wanted+' ')))return [];
  const osmKey=bounded(p.osm_key),osmValue=bounded(p.osm_value);
  if(category==='food'&&osmKey==='amenity'&&!['restaurant','cafe','fast_food','food_court','bar','pub','ice_cream','biergarten'].includes(osmValue))return [];
  if(category==='hotel'&&osmKey==='tourism'&&!['hotel','motel','guest_house','hostel','apartment','chalet','camp_site','caravan_site'].includes(osmValue))return [];
  if(['food','hotel','sight','activity'].includes(category)&&['place','boundary','highway'].includes(osmKey)&&!['pedestrian','footway'].includes(osmValue))return [];
  const address=[bounded(p.housenumber,20)+' '+bounded(p.street),bounded(p.city||p.town||p.village),bounded(p.state),bounded(p.country)].map(x=>x.trim()).filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).join(', ').slice(0,500);
  seen.add(type+'/'+id);return [{id:type+'/'+id,name:n,address:address||n,kind:osmValue,source:'https://www.openstreetmap.org/'+type+'/'+id}];
 }).slice(0,6);
}
async function guideJSON(url,fetcher,signal){
 const res=await fetcher(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});
 if(!res.ok)throw Error('Stedoplysninger er ikke tilgængelige lige nu.');
 const data=await res.json();if(data.error)throw Error('Stedoplysninger er ikke tilgængelige lige nu.');return data;
}
export async function searchExactPlaces(name,location,category,{fetcher=globalThis.fetch,signal}={}){
 const q=[name.trim(),location.trim()].filter(Boolean).join(', ').slice(0,300);
 if(name.trim().length<2||!location.trim())return [];
 const payload=await guideJSON('https://photon.komoot.io/api/?'+new URLSearchParams({q,limit:'12'}),fetcher,signal);
 return exactPlaceMatches(payload,name,category);
}
export function validPlaceInfo(p){
 return !!p&&typeof p==='object'&&/^(node|way|relation)\/\d+$/.test(p.id||'')&&text(p.name,300)&&p.name.trim()&&text(p.address,500)&&p.source==='https://www.openstreetmap.org/'+p.id&&text(p.savedAt,40)&&
  (p.website===undefined||!!safeGuideURL(p.website))&&(p.hours===undefined||text(p.hours,300))&&(p.phone===undefined||text(p.phone,100));
}
function wikiRef(tag){
 const m=/^(da|en):(.{1,250})$/.exec(tag||'');return m?{lang:m[1],title:m[2]}:null;
}
async function wikiByTitle(lang,title,placeId,fetcher,signal){
 const params=new URLSearchParams({action:'query',titles:title,redirects:'1',prop:'extracts|info|pageprops|pageimages',exintro:'1',explaintext:'1',exchars:'1000',inprop:'url',ppprop:'disambiguation',piprop:'name',pilicense:'free',format:'json',formatversion:'2',origin:'*'});
 const payload=await guideJSON('https://'+lang+'.wikipedia.org/w/api.php?'+params,fetcher,signal);
 const wiki=wikiCandidates(payload,lang)[0];
 const page=payload?.query?.pages?.[0];
 return {wiki:wiki?{...wiki,placeId}:undefined,file:bounded(page?.pageimage,300)};
}
export async function fetchPlaceInfo(candidate,{fetcher=globalThis.fetch,signal}={}){
 if(!candidate||!/^(node|way|relation)\/\d+$/.test(candidate.id))throw Error('Ugyldigt sted.');
 const data=await guideJSON('https://api.openstreetmap.org/api/0.6/'+candidate.id+'.json',fetcher,signal);
 const [type,id]=candidate.id.split('/');
 const entity=data?.elements?.find(e=>e.type===type&&String(e.id)===id);
 if(!entity?.tags)throw Error('Stedet kunne ikke bekræftes.');
 const t=entity.tags;
 const place={id:candidate.id,name:candidate.name,address:candidate.address,source:candidate.source,savedAt:new Date().toISOString()};
 const website=safeGuideURL(t.website||t['contact:website']);if(website)place.website=website;
 const hours=bounded(t.opening_hours);if(hours)place.hours=hours;
 const phone=bounded(t.phone||t['contact:phone'],100);if(phone)place.phone=phone;
 if(!validPlaceInfo(place))throw Error('Stedet kunne ikke bekræftes.');
 let ref=wikiRef(t.wikipedia),file='',wiki,photo;
 // A Wikidata Q-ID is linked to this specific map object, not guessed from a name.
 if(/^Q\d+$/.test(t.wikidata||'')){
  try{
   const q=new URLSearchParams({action:'wbgetentities',ids:t.wikidata,props:'sitelinks|claims',sitefilter:'dawiki|enwiki',format:'json',origin:'*'});
   const wd=await guideJSON('https://www.wikidata.org/w/api.php?'+q,fetcher,signal);
   const item=wd.entities?.[t.wikidata],links=item?.sitelinks;
   if(links?.dawiki?.title)ref={lang:'da',title:links.dawiki.title};
   else if(links?.enwiki?.title)ref={lang:'en',title:links.enwiki.title};
   file=bounded(item?.claims?.P18?.[0]?.mainsnak?.datavalue?.value,300);
  }catch{}
 }
 if(ref){try{const result=await wikiByTitle(ref.lang,ref.title,place.id,fetcher,signal);wiki=result.wiki;if(!file)file=result.file}catch{}}
 if(!file&&/^File:/i.test(t.wikimedia_commons||''))file=bounded(t.wikimedia_commons.replace(/^File:/i,''),300);
 if(file){
  try{
   const q=new URLSearchParams({action:'query',titles:'File:'+file.replace(/^File:/i,''),prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'800',iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl',format:'json',formatversion:'2',origin:'*'});
   const commons=await guideJSON('https://commons.wikimedia.org/w/api.php?'+q,fetcher,signal);
   photo=commonsCandidates(commons)[0];
  }catch{}
 }
 return {place,...(wiki?{wiki}:{}),...(photo?{photo}:{})};
}
