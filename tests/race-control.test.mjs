import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validate,finance,clone,setId,resolveIds,revalue,importRace,reviewRace,summary} from '../race-control/core.mjs';
import {carFor,sameRegisteredCar} from '../race-control/car-catalog.mjs';
const imported=JSON.parse(await readFile(new URL('./migration-fixture.json',import.meta.url)));
test('workbook migration totals and rules',()=>{
 validate(imported);
 assert.equal(imported.entries.length,31);
 assert.equal(imported.entries.filter(e=>e.idVerified).length,21);
 assert.equal(finance(imported).cash,292500000);
 assert.equal(finance(imported).historical,451801460);
 assert.equal(finance(imported).pending,19);
 assert.equal(imported.schedule.length,16);
 assert.equal(imported.schedule[1].laps,10);
 assert.equal(imported.schedule[1].start,'2026-12-22T06:00:00Z');
 assert.equal(imported.schedule[15].laps,30);
 assert.equal(imported.missPenalty,30);assert.equal(imported.dnfPenalty,15);
});
function fixture(){const d=clone(imported);d.entries=[{id:'1',name:'A',car:'Vita Bravo',fee:2500000,paid:true,idVerified:true},{id:'2',name:'B',car:'Vita Bravo',fee:2500000,paid:true,idVerified:true},{id:'3',name:'C',car:'Vita Bravo',fee:2500000,paid:true,idVerified:true},{id:'4',name:'D',car:'Vita Bravo',fee:2500000,paid:true,idVerified:true}];return d}
const raw={race:{id:100,status:'finished',laps:13,track:'Uptown',results:[{driver_id:1,driver_name:'A',position:1,race_time:1800,best_lap_time:135},{driver_id:2,driver_name:'B',position:2,race_time:1810,car_name:'Trident'},{driver_id:3,driver_name:'C',has_crashed:true},{driver_id:999,driver_name:'Guest',position:4,race_time:1999}]}};
test('import preserves raw times, excludes guests, scores crash/miss',()=>{
 const d=fixture(), next=importRace(d,1,'100',raw), v=reviewRace(next,1);
 assert.equal(d.races.length,0);assert.equal(next.races.length,1);
 assert.equal(v.last,1810);assert.deepEqual(v.result.map(x=>x.time),[1800,1810,1825,1840]);
 assert.equal(v.result[1].carMismatch,true);assert.deepEqual(v.guests,['Guest']);
 assert.match(summary(next,1),/Missed: 1 \| Crashed: 1/);
 assert.throws(()=>importRace(next,1,'101',raw),/already recorded/);
});
test('reject bad race, mismatched round, incomplete results and pending IDs',()=>{
 assert.throws(()=>importRace(imported,1,'100',raw),/Resolve all missing IDs/);
 assert.throws(()=>importRace(fixture(),2,'100',raw),/lap count/);
 let incomplete=clone(raw);incomplete.race.status='in_progress';assert.throws(()=>importRace(fixture(),1,'100',incomplete),/not verified finished/);
 incomplete=clone(raw);incomplete.race.results[0].race_time=null;assert.throws(()=>importRace(fixture(),1,'100',incomplete),/Incomplete finisher/);
});
test('resolve only one exact name, prevent duplicate IDs',()=>{
 const d=clone(imported);
 assert.equal(resolveIds(d,{mazarinen:[{id:123,name:'Mazarinen'},{id:124,name:'Mazarinen2'}]}),1);
 assert.equal(d.entries.find(x=>x.name==='Mazarinen').id,'123');
 assert.throws(()=>setId(d,'mapangale','123'),/already belongs/);
});
test('market valuation retains historical and flags missing listings',()=>{
 const d=clone(imported);
 assert.equal(revalue(d,{items:[{id:1,name:'Vita Bravo',market_price:10000},{id:2,name:'Xanax',value:{market_price:800000}}]},'2026-12-22T00:00:00Z'),3);
 assert.equal(finance(d).current,64010000);assert.equal(finance(d).historical,451801460);assert.equal(finance(d).pending,16);
});
test('cash allocations do not exceed the pool',()=>{let d=clone(imported);d.prizes=[{place:1,cash:999999999,items:[]}];assert.throws(()=>validate(d),/exceeds available/);});
test('live season conforms to contract', async()=>{validate(JSON.parse(await readFile(new URL('../seasons/winter-2026/data.json',import.meta.url))))});
test('explicitly linked race rejects mismatched ID/title',()=>{
 const d=fixture();d.schedule[0].raceId='100';d.schedule[0].raceTitle='SoT-Winter Series Race 1';
 assert.throws(()=>importRace(d,1,'999',raw),/linked round/);
 assert.throws(()=>importRace(d,1,'100',raw),/title/);
 const match=clone(raw);match.race.title='SoT-Winter Series Race 1 ';
 assert.equal(importRace(d,1,'100',match).races.length,1)
});

test('registered Class E model art and API car item IDs are recognized',()=>{
 assert.equal(carFor('Vita Bravo').image,'https://www.torn.com/images/items/496/large.png');
 assert.equal(carFor('Cagoutte').id,498);assert.equal(carFor('Çagoutte 10-6').id,498);
 assert.ok(sameRegisteredCar('Cagoutte','Çagoutte 10-6',498));
 assert.ok(!sameRegisteredCar('Vita Bravo','Vita Bravo',500));
 assert.ok(!sameRegisteredCar('Bedford Racer','Vita Bravo',496));
 const d=fixture(), payload=clone(raw); d.entries[0].car='Cagoutte'; payload.race.results[0].car_item_id=498;payload.race.results[0].car_item_name='Çagoutte 10-6';
 const imported=importRace(d,1,'100',payload);assert.equal(imported.races[0].results[0].carItemId,498);assert.equal(reviewRace(imported,1).result[0].carMismatch,false);
});

test('reviewed swapped-car violation preserves the raw finish and scores last eligible finisher plus 30',()=>{
 const d=importRace(fixture(),1,'100',raw),x=d.races[0].results.find(x=>x.id==='2');
 x.missed=true;x.penaltyReason='Swapped car violation';validate(d);
 const review=reviewRace(d,1),penalized=review.result.find(x=>x.id==='2');
 assert.equal(x.pos,2);assert.equal(x.time,1810);assert.equal(review.last,1800);
 assert.equal(penalized.status,'DNS');assert.equal(penalized.time,1830);assert.equal(penalized.penaltyReason,'Swapped car violation');
 assert.equal(penalized.carMismatch,true);
});
