import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './seed.mjs';
import {insertStop,createTrip,daysFor,localDate,initialDay,nextStop,legsFor,reorder,validateDB,mapsRoute,removeStop} from '../domain.mjs';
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
