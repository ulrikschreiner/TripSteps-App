import {createTrip,insertStop,daysFor,uid,VERSION} from '../domain.mjs';
// Synthetic fixture. It never ships to visitors.
export function seed(){
 const db={version:VERSION,profile:{id:uid(),name:'Testprofil',type:'local'},trips:[],days:[],places:[],stops:[]};
 const t=createTrip(db,{name:'Eksempelrejse',destination:'Testby',start:'2031-05-01',end:'2031-05-08',travelers:2});
 let n=0;
 for(const d of daysFor(db,t.id)){
  d.title='Dag '+d.date.slice(-2);
  for(let i=0;i<7+(d.date===t.start?1:0);i++){
   const guest=n===0||n>=50;
   insertStop(db,d,{name:guest?'Eksempelhotel':'Sted '+n,query:'Testvej '+n,category:guest?'hotel':'sight',time:'1'+i+':00',mode:i?'walking':'none',placeId:n>=50?db.places[0].id:undefined});
   n++;
  }
 }
 return db;
}
