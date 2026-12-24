import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
import {snapshot,appendCopy} from '../share-data.mjs';
import {insertStop,createTrip,daysFor,localDate,initialDay,nextStop,legsFor,reorder,validateDB,mapsRoute,removeStop,removeLeg} from '../domain.mjs';
function plan(){
 const db=seed(),trip=createTrip(db,{name:'Test',destination:'Oslo',start:'2027-01-01',end:'2027-01-02'});
 const day=daysFor(db,trip.id)[0];
 const stops=['A','B','C','D'].map(name=>insertStop(db,day,{name}));
 return {db,trip,day,stops};
}
test('local dates and fallback to first day',()=>{
 const {db,trip,day}=plan();
 assert.equal(localDate(new Date(2027,0,2,0,1)),'2027-01-02');
 assert.equal(initialDay(db,trip.id,'2027-01-02'),daysFor(db,trip.id)[1].id);
 assert.equal(initialDay(db,trip.id,'2026-12-30'),day.id);
});
test('new stops have no assumed mode and next skips completed',()=>{
 const {stops}=plan();assert.equal(stops[1].mode,'unset');
 stops[0].completed=true;assert.equal(nextStop(stops),stops[1]);
 stops.forEach(s=>s.completed=true);assert.equal(nextStop(stops),null);
});
test('only changed connections need review and notes survive',()=>{
 const {db,day,stops}=plan();
 stops.forEach(s=>Object.assign(s,{mode:'transit',transport:'Line 2'}));
 reorder(db,stops[1].id,-1);
 assert.deepEqual(legsFor(db,day.id).map(l=>l.from.name+l.to.name),['BA','AC','CD']);
 assert.ok(stops[2].routeReview);assert.equal(stops[2].transport,'Line 2');assert.ok(!stops[3].routeReview);
 removeStop(db,stops[2].id);assert.ok(stops[3].routeReview);
});
test('backup preserves estimates and travel mode, rejects invalid minutes',()=>{
 const {db,stops}=plan();db.profile.planMode='travel';
 Object.assign(stops[1],{distanceKm:1.75,durationMinutes:19,routeReview:true});
 const copy=JSON.parse(JSON.stringify(db));assert.ok(validateDB(copy));assert.equal(copy.profile.planMode,'travel');
 stops[1].durationMinutes=-1;assert.ok(!validateDB(db));
});
test('Maps uses current location for a point and explicit endpoints for a leg',()=>{
 const a={name:'A',query:'A Oslo'},b={name:'B & C'};
 const point=new URL(mapsRoute(null,b)).searchParams;
 assert.equal(point.get('destination'),b.name);assert.ok(!point.has('origin')&&!point.has('travelmode'));
 const leg=new URL(mapsRoute(a,b,'transit')).searchParams;
 assert.equal(leg.get('origin'),a.query);assert.equal(leg.get('travelmode'),'transit');
 for(const mode of ['unset','none'])assert.equal(mapsRoute(a,b,mode),'');
});

test('Deleting a leg clears just transport and preserves both endpoints and notes through backup and sharing',()=>{
 const {db,trip,day,stops}=plan();
 const s=stops[1];
 Object.assign(s,{mode:'transit',transport:'Line 2',durationMinutes:20,distanceKm:3,routeReview:true,note:'Tickets'});
 const before=structuredClone(db);
 assert.equal(removeLeg(db,stops[0].id),false);
 assert.equal(removeLeg(db,s.id),true);
 assert.equal(removeLeg(db,s.id),false);
 assert.deepEqual(db.places,before.places);
 assert.deepEqual(db.stops.filter(x=>x.id!==s.id),before.stops.filter(x=>x.id!==s.id));
 assert.deepEqual(s,{...before.stops.find(x=>x.id===s.id),mode:'none',transport:'',durationMinutes:null,distanceKm:null,routeReview:false,legDeleted:true});
 assert.ok(validateDB(JSON.parse(JSON.stringify(db))));
 const copy=appendCopy(db,snapshot(db,trip.id),'deleted-leg-test');
 assert.equal(copy.next.stops.filter(x=>x.tripId===copy.id&&x.legDeleted).length,1);
 reorder(db,stops[3].id,-1);
 assert.equal(s.legDeleted,true);
 reorder(db,s.id,1);
 assert.equal(s.legDeleted,undefined);
 assert.equal(s.mode,'unset');
});
