const lifetime=7*24*60*60*1000;
const maxBytes=6000028;
const headers={'Cache-Control':'private, no-store','X-TripSteps':'1','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function reply(status,body=null,type='application/json'){
 return new Response(body,{status,headers:{...headers,'Content-Type':type}});
}
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const digest=async s=>b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
// A public guest may create a new encrypted snapshot, never choose or replace its key.
// Limit bursts per isolate without writing client addresses to storage.
const bursts=new Map();
function allowed(request){
 const now=Date.now(),address=request.headers.get('CF-Connecting-IP');
 if(!address)return true;
 if(bursts.size>2048)bursts.clear();
 const state=bursts.get(address);
 if(!state||state.until<=now){bursts.set(address,{until:now+60000,count:1});return true}
 return ++state.count<=12;
}
async function capacity(bucket){
 let active=0,cursor;
 do{
  const list=await bucket.list({prefix:'trip/',limit:512,include:['customMetadata'],cursor});
  const old=list.objects.filter(o=>Number(o.customMetadata?.expires)<=Date.now()).map(o=>o.key);
  if(old.length)await bucket.delete(old);
  active+=list.objects.length-old.length;
  if(active>=512)return false;
  cursor=list.truncated?list.cursor:undefined;
 }while(cursor);
 return true;
}
async function limitedBody(request){
 if(!request.body)return null;
 const reader=request.body.getReader(),chunks=[];
 let length=0;
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  length+=value.byteLength;
  if(length>maxBytes){await reader.cancel();return null}
  chunks.push(value);
 }
 return new Blob(chunks).arrayBuffer();
}
async function trips(request,env,ctx,url){
 const bucket=env.BUCKET;
 const m=/^\/api\/trips(?:\/([\w-]{32}))?$/.exec(url.pathname);
 if(!m)return reply(404);
 const id=m[1],key='trip/'+id;
 const manage=request.headers.get('X-Manage')||'';
 if(request.method!=='GET'){
  if(request.headers.get('Origin')!==url.origin||!/^[-\w]{43}$/.test(manage))return reply(403);
 }
 if(!id&&request.method==='POST'){
  if(request.headers.get('Content-Type')!=='application/octet-stream')return reply(415);
  if(Number(request.headers.get('Content-Length'))>maxBytes)return reply(413);
  if(!allowed(request))return reply(429);
  const bytes=await limitedBody(request);
  if(!bytes)return reply(413);
  if(bytes.byteLength<29||bytes.byteLength>maxBytes)return reply(413);
  if(!await capacity(bucket))return reply(429);
  const token=b64(crypto.getRandomValues(new Uint8Array(24)));
  const expires=Date.now()+lifetime;
  await bucket.put('trip/'+token,bytes,{customMetadata:{expires:String(expires),admin:await digest(manage)}});
  return reply(201,JSON.stringify({id:token,expires}));
 }
 if(!id)return reply(405);
 if(request.method==='DELETE'){
  const object=await bucket.head(key);
  if(!object)return reply(204);
  if(object.customMetadata.admin!==await digest(manage))return reply(403);
  await bucket.delete(key);
  return reply(204);
 }
 if(request.method!=='GET')return reply(405);
 const object=await bucket.get(key);
 if(!object)return reply(404);
 if(!(Number(object.customMetadata.expires)>Date.now())){
  await bucket.delete(key);return reply(410);
 }
 return reply(200,object.body,'application/octet-stream');
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/')){
   try{return await trips(request,env,ctx,url)}catch{return reply(503)}
  }
  if(!['GET','HEAD'].includes(request.method))return reply(405);
  if(url.pathname==='/new-york.mjs')return reply(404);
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!Object.hasOwn(assets,name))return reply(404);
  const [type,encoded]=assets[name];
  const body=request.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  return new Response(body,{headers:{'Content-Type':type,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-cache'}});
 }
};
