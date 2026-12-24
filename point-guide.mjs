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
  (g.links===undefined||(Array.isArray(g.links)&&g.links.length<=8&&g.links.every(l=>l&&text(l.title,120)&&l.title.trim()&&safeGuideURL(l.url))))&&
  (g.wiki===undefined||(g.wiki&&text(g.wiki.title,300)&&text(g.wiki.extract,1200)&&g.wiki.extract.trim()&&wikiURL(g.wiki.url,g.wiki.lang)&&text(g.wiki.savedAt,40)));
}
export function guideForShare(g,notes){
 if(!validGuide(g)||!g)return undefined;
 const result={};
 if(notes){if(g.description)result.description=g.description;if(g.links?.length)result.links=g.links.map(l=>({title:l.title,url:l.url}));}
 if(g.wiki)result.wiki={title:g.wiki.title,extract:g.wiki.extract,url:g.wiki.url,lang:g.wiki.lang,savedAt:g.wiki.savedAt};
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
