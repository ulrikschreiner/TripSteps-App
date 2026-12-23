import {createTrip,insertStop,daysFor} from './domain.mjs';
// Private test itinerary, loaded only when the owner opens the New York link.
export function openNewYork(db,repo){
 const marker='nyc-2026-12-28';
 const match=db.trips.find(t=>t.testPlan===marker) || db.trips.find(t=>
  t.start==='2026-12-28' && (t.name==='New York · Nytår' ||
   (t.end==='2027-01-04' && /new york|nyc/i.test(t.destination+' '+t.name))));
 if(match)return {db,trip:match,added:false};
 const next=structuredClone(db);
 const trip=addItinerary(next);
 trip.testPlan=marker;
 repo.save(next);
 return {db:next,trip,added:true};
}

function addItinerary(db){
 const t=createTrip(db,{name:'New York · Nytår',destination:'New York, USA',start:'2026-12-28',end:'2027-01-04',travelers:5});
 const hotel='Holiday Inn Express & Suites Jersey City - Holland Tunnel, 180 14th Street, Jersey City, NJ';
 const data=[
 ['Ankomst & Hoboken',[
 ['04:00','Kørsel Børkop → Hamburg','Hamburg Airport, Germany','transport','none','Kørsel 04.00–08.00 inkl. opladning. Parkering P1 (141 EUR).'],
 ['09:50','Fly Hamburg → København','Hamburg Airport, Germany','transport','none','09.50–10.40.'],
 ['12:55','Fly København → Newark','Newark Liberty International Airport, NJ','transport','none','12.55–15.40, lokale tider.'],
 ['17:00','Check-in på hotellet',hotel,'hotel','driving','Holiday Inn Express & Suites Jersey City – Holland Tunnel.','Uber XL eller tog til Newark Penn, PATH til Grove Street og gang.'],
 ['17:30','Newport Waterfront','Newport Waterfront, Jersey City, NJ','sight','walking','Gå langs Hudson River. Tidspunkt er vejledende.'],
 ['','Pier A Park','Pier A Park, Hoboken, NJ','sight','walking','Udsigt til Manhattan.'],
 ['','Pier C Park','Pier C Park, Hoboken, NJ','sight','walking','Samlet gåtur ca. 1–1,5 time.'],
 ['','Aftensmad på Washington Street','Washington Street, Hoboken, NJ','food','walking','Forslag fra planen: Antique Bar & Bakery eller Taco Bell.']
 ]],
 ['Julestemning på Manhattan',[
 ['10:00','Afgang fra hotellet',hotel,'hotel','none','Gå til Newport PATH.'],
 ['11:15','Bryant Park Winter Village','Bryant Park Winter Village, New York, NY','sight','transit','Julemarked og skøjtebane.','PATH Newport → 33rd Street.'],
 ['12:30','Frokost på Joe’s Pizza','Joe’s Pizza Times Square, New York, NY','food','walking',''],
 ['13:30','Times Square','Times Square, Manhattan, NY','sight','walking',''],
 ['14:30','Fifth Avenue – juleudsmykning','Fifth Avenue and 49th Street, New York, NY','sight','walking','Første del af Fifth Avenue.'],
 ['16:00','Skøjteløb ved Rockefeller Center','The Rink at Rockefeller Center, New York, NY','activity','walking','60 minutters session. Tid og pris skal bekræftes.'],
 ['17:30','Aftensmad på Raising Cane’s','Raising Cane’s Times Square, New York, NY','food','walking',''],
 ['19:30','Christmas Spectacular – The Rockettes','Radio City Music Hall, New York, NY','activity','walking','Juleforestilling.'],
 ['22:00','Tilbage til hotellet',hotel,'hotel','transit','','Subway F til 23 St. PATH til Newport; gå til hotellet.']
 ]],
 ['9/11 & Brooklyn',[
 ['08:30','Afgang fra hotellet',hotel,'hotel','none',''],
 ['10:00','9/11 Memorial & Museum','National September 11 Memorial & Museum, New York, NY','sight','transit','','PATH Newport → World Trade Center.'],
 ['12:30','Wall Street','Wall Street, New York, NY','sight','walking',''],
 ['','Brooklyn Bridge','Brooklyn Bridge pedestrian entrance Manhattan, NY','sight','walking','Gå over Brooklyn Bridge; samlet gåtur i planen ca. 1,5 time.'],
 ['','DUMBO Manhattan Bridge View','Washington Street and Water Street, Brooklyn, NY','sight','walking',''],
 ['14:00','Time Out Market','Time Out Market New York, Brooklyn, NY','food','walking','Frokost.'],
 ['15:00','Brooklyn Bridge Park','Brooklyn Bridge Park, Brooklyn, NY','sight','walking',''],
 ['','Brooklyn Heights Promenade','Brooklyn Heights Promenade, Brooklyn, NY','sight','walking',''],
 ['17:00','Julelys i Dyker Heights','83rd Street and 12th Avenue, Brooklyn, NY','sight','transit','83rd og 84th Street mellem 10th og 13th Avenue.','Kl. 16:00 Subway R fra Court St til 86th Street.'],
 ['18:30','Outback Steakhouse','Outback Steakhouse Bay Ridge, Brooklyn, NY','food','walking','Ring og bestil bord.'],
 ['20:00','Tilbage til hotellet',hotel,'hotel','transit','','Subway D fra 18 Av til W 4 St; gå til 9 Street PATH og tag toget til Newport.']
 ]],
 ['Central Park & Nytårsaften',[
 ['10:00','Afgang fra hotellet',hotel,'hotel','none',''],
 ['11:00','The Plaza Hotel','The Plaza Hotel, New York, NY','sight','transit','Home Alone 2-seværdigheder.','PATH Newport → 23rd St, Subway F til 57 St.'],
 ['','The Pond & Gapstow Bridge','Gapstow Bridge, Central Park, New York, NY','sight','walking',''],
 ['','Wollman Rink','Wollman Rink, Central Park, New York, NY','sight','walking',''],
 ['','Bethesda Terrace & Fountain','Bethesda Terrace, Central Park, New York, NY','sight','walking','Gåtur i Central Park og langs Fifth Avenue.'],
 ['15:00','Retur til hotellet',hotel,'hotel','transit','Slap af før nytårsmiddagen.'],
 ['20:30','Nytårsmiddag – RoofTop at Exchange Place','RoofTop at Exchange Place, Jersey City, NJ','food','walking','Afgang 19.45. 4-retters menu og udsigt mod Manhattan.']
 ]],
 ['Roosevelt Island & SUMMIT',[
 ['11:00','Afgang fra hotellet',hotel,'hotel','none',''],
 ['12:30','Roosevelt Island Tramway','Roosevelt Island Tramway Manhattan Station, New York, NY','activity','transit','','PATH Newport → 33rd Street; F til Lexington Av/63 St.'],
 ['13:00','Roosevelt Island','Roosevelt Island Tram Station, New York, NY','sight','transit','Gåtur på øen.','Svævebanen over East River.'],
 ['16:30','SUMMIT One Vanderbilt','SUMMIT One Vanderbilt, New York, NY','activity','transit','Spejlsale og udsigt.','Kl. 15.30 Subway F til 42 St Bryant Park.'],
 ['18:00','Tudor City Bridge','Tudor City Overpass, New York, NY','sight','walking','Udsigt mod Chrysler Building.'],
 ['19:00','Pasta de Pasta','Pasta de Pasta, New York, NY','food','walking','Aftensmad.'],
 ['20:00','Tilbage til hotellet',hotel,'hotel','transit','','PATH fra 14 Street mod Newport.']
 ]],
 ['Frihedsgudinden & West Side',[
 ['08:00','Afgang fra hotellet',hotel,'hotel','none',''],
 ['09:30','Statue of Liberty Tour','Statue City Cruises Battery Park, New York, NY','activity','transit','Afgang fra Battery Park.','PATH til World Trade Center, Subway 1 til South Ferry.'],
 ['12:30','34 St Penn Station','34 St Penn Station, New York, NY','transport','transit','','Subway 1 fra South Ferry.'],
 ['13:00','High Line & Chelsea Market','Chelsea Market, New York, NY','food','walking','Gå via High Line; frokost på markedet.'],
 ['14:00','Little Island','Little Island, New York, NY','sight','walking',''],
 ['15:00','Washington Square Park','Washington Square Park, New York, NY','sight','walking','Greenwich Village.'],
 ['17:00','Gåtur og aftensmad','Greenwich Village, New York, NY','food','walking','Alternativ: Intrepid Museum.']
 ]],
 ['Liberty Science Center & hjemrejse',[
 ['09:00','Check-out',hotel,'hotel','none','Opbevar bagage på hotellet.'],
 ['09:30','Liberty Science Center','Liberty Science Center, Jersey City, NJ','sight','driving','Afgang 09.15. The Power of Poison kl. 10.30 og planetarium The Space Trip kl. 11.45 (fra planen; bekræft tider).','Uber XL eller NJ Transit.'],
 ['12:30','Retur til hotellet',hotel,'hotel','driving','Hent bagage.','Uber XL eller NJ Transit.'],
 ['13:30','Afgang mod Newark','Newark Liberty International Airport, NJ','transport','driving','Alternativ: PATH og tog.'],
 ['17:30','Fly Newark → København','Newark Liberty International Airport, NJ','transport','none','Ankomst 07.10 næste morgen.']
 ]],
 ['Hjemkomst',[
 ['07:10','Ankomst i København','Copenhagen Airport, Denmark','transport','none',''],
 ['08:15','Fly København → Hamburg','Hamburg Airport, Germany','transport','none','08.15–09.10.'],
 ['10:00','Kørsel Hamburg → Børkop','Børkop, Denmark','transport','driving','Forventet hjemme kl. 13.00.']
 ]]
 ];
 const days=daysFor(db,t.id);
 for(let i=0;i<data.length;i++){const [title,stops]=data[i];days[i].title=title;for(const [time,name,query,category,mode,note,transport] of stops){const existing=db.places.find(p=>p.tripId===t.id&&p.query===query&&p.name===name);insertStop(db,days[i],{time,name,query,category,mode,note,transport,placeId:existing?.id})}}
 return t;
}
