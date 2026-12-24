/* Race Control 2.0 — shared, pure validation and import logic. */
import {sameRegisteredCar} from "./car-catalog.mjs";
export const norm = s => String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/\s+/g,' ');
const integer = x => Number.isSafeInteger(x), positive = x => typeof x==='number' && Number.isFinite(x) && x>0;
const digits = x => /^\d+$/.test(String(x??'')) && Number(x)>0;
const assert = (ok,msg) => { if(!ok) throw Error(msg); };
export const clone = x => JSON.parse(JSON.stringify(x));
export function finance(d){
 const entries=d.entries.filter(e=>e.paid).reduce((s,e)=>s+e.fee,0);
 const donated=d.donations.reduce((s,x)=>s+x.cash,0);
 const lots=d.donations.flatMap(d=>d.items);
 const historical=lots.reduce((s,x)=>s+(x.recordedValue??0),0);
 const current=lots.reduce((s,x)=>s+(x.marketValue??0),0);
 const pending=lots.filter(x=>x.marketValue==null).length;
 return {entries,donated,cash:entries+donated,historical,current,pending,knownTotal:entries+donated+current,recordedTotal:entries+donated+historical};
}
export function validate(d){
 assert(d&&Array.isArray(d.entries)&&Array.isArray(d.schedule)&&Array.isArray(d.races)&&Array.isArray(d.donations)&&Array.isArray(d.prizes),'Invalid season data');
 const ids=new Set(), names=new Set(), rounds=new Set(), races=new Set(), completed=new Set(), prizePlaces=new Set();
 for(const e of d.entries){
  assert(e.name?.trim()&&e.car?.trim()&&e.id,'Incomplete registration');
  assert(!ids.has(String(e.id))&&!names.has(norm(e.name)),'Duplicate registration: '+e.name);
  assert(digits(e.id) || String(e.id).startsWith('pending:'),'Invalid player ID: '+e.name);
  assert(!e.idVerified || digits(e.id),'Verified ID must be numeric');
  assert(integer(e.fee)&&e.fee>=0&&typeof e.paid==='boolean','Invalid fee: '+e.name);
  ids.add(String(e.id));names.add(norm(e.name));
 }
 for(const s of d.schedule){assert(integer(s.round)&&s.round>0&&!rounds.has(s.round)&&s.track&&integer(s.laps)&&s.laps>0&&Number.isFinite(Date.parse(s.start)),'Invalid schedule');rounds.add(s.round)}
 for(const x of d.donations){assert(x.name&&integer(x.cash)&&x.cash>=0&&Array.isArray(x.items),'Invalid donation');for(const i of x.items){assert(i.name&&integer(i.qty)&&i.qty>0,'Invalid donation lot');for(const k of ['recordedValue','marketValue'])assert(i[k]==null||(integer(i[k])&&i[k]>=0),'Invalid item valuation')}}
 for(const p of d.prizes){assert(integer(p.place)&&p.place>0&&!prizePlaces.has(p.place)&&integer(p.cash)&&p.cash>=0&&Array.isArray(p.items),'Invalid prize allocation');prizePlaces.add(p.place)}
 if(d.prizeCount!=null)assert(integer(d.prizeCount)&&d.prizeCount>=0&&d.prizeCount<=d.entries.length,'Invalid prize count');
 assert(!d.prizesConfirmed||d.prizeCount!=null,'Specify prize count before confirming');
 assert(d.prizeCount==null||d.prizes.every(p=>p.place<=d.prizeCount),'Prize place exceeds confirmed eligible count');
 assert(d.prizes.reduce((s,p)=>s+p.cash,0)<=finance(d).cash,'Prize cash exceeds available pool');
 for(const r of d.races){
  assert(rounds.has(r.round)&&!completed.has(r.round),'Duplicate or unknown round');completed.add(r.round);
  assert(['complete','cancelled'].includes(r.status),'Bad race status');
  if(r.status==='cancelled')continue;
  assert(digits(r.id)&&!races.has(String(r.id)),'Duplicate or invalid race ID');races.add(String(r.id));
  assert(Array.isArray(r.results)&&r.results.length,'Completed race has no results');
  const seen=new Set(); for(const x of r.results){assert(digits(x.id)&&!seen.has(String(x.id))&&x.name,'Invalid or repeated result');seen.add(String(x.id));assert(x.dnf===true||positive(x.time),'Finisher missing valid time');assert(x.dnf===true||(integer(x.pos)&&x.pos>0),'Finisher missing position');if(x.penaltyReason==='Swapped car violation'){const e=d.entries.find(e=>String(e.id)===String(x.id));assert(x.missed===true&&x.dnf===false&&e&&!sameRegisteredCar(e.car,x.car,x.carItemId),'Invalid swapped-car penalty')}}
  assert(r.results.some(x=>!x.missed&&!x.dnf&&ids.has(String(x.id))&&positive(x.time)),'No registered finishers to score penalties');
 }
 if(d.races.some(r=>r.status==='complete'))assert(d.entries.every(e=>e.idVerified&&digits(e.id)&&e.paid),'Resolve and verify all paid registrations before publishing results');
 for(const k of ['missPenalty','dnfPenalty','missLimit'])assert(integer(d[k])&&d[k]>0,'Invalid '+k);
 return d;
}
export function setId(d,name,id){
 const e=d.entries.find(x=>norm(x.name)===norm(name));
 assert(e&&digits(id),'Choose an existing driver and numeric Torn ID');
 assert(!d.entries.some(x=>x!==e&&String(x.id)===String(id)),'ID already belongs to another driver');
 assert(!e.idVerified||String(e.id)===String(id)||!d.races.some(r=>r.status==='complete'),'Cannot change a scored driver ID');
 e.id=String(id);e.idVerified=true;return e;
}
export function resolveIds(d, responses){
 let resolved=0;
 for(const e of d.entries.filter(x=>!x.idVerified)){
  const records=responses[norm(e.name)]??[];
  const matches=records.filter(x=>norm(x.name??x.username)===norm(e.name)&&digits(x.id??x.user_id));
  if(matches.length===1){setId(d,e.name,matches[0].id??matches[0].user_id);resolved++}
 }
 return resolved;
}
const asList=x=>Array.isArray(x)?x:x&&typeof x==='object'?Object.entries(x).map(([id,v])=>({...v,id:v.id??id})):[];
export function revalue(d, payload, timestamp=new Date().toISOString()){
 const catalog=asList(payload.items??payload);
 assert(catalog.length,'Item catalog is empty');
 const map=new Map();
 for(const i of catalog){
  const price=i.market_price??i.market_value??i.value?.market_price??i.average_price;
  if(i.name&&integer(price)&&price>0){
   const k=norm(i.name);
   if(map.has(k))map.set(k,null);else map.set(k,{id:i.id,price});
  }
 }
 let updated=0;
 for(const lot of d.donations.flatMap(x=>x.items)){
  const matched=map.get(norm(lot.name));
  if(matched){lot.marketValue=matched.price*lot.qty;lot.itemId=matched.id??null;lot.valuedAt=timestamp;updated++}
  else {lot.marketValue=null;delete lot.valuedAt}
 }
 d.valuationDate=timestamp;return updated;
}
const getNumber=(obj,keys)=>{for(const k of keys){const v=obj[k];if(v!==null&&v!==undefined&&v!==''&&typeof v!=='boolean'&&Number.isFinite(Number(v)))return Number(v)}return null};
export function importRace(d,round,raceId,payload){
 validate(d);
 assert(d.entries.every(e=>e.paid&&e.idVerified&&digits(e.id)),'Resolve all missing IDs first');
 const s=d.schedule.find(x=>x.round===Number(round));assert(s,'Unknown round');
 assert(digits(raceId),'Invalid Torn race ID');
 if(s.raceId)assert(String(s.raceId)===String(raceId),'Race ID does not match linked round');
 assert(!d.races.some(r=>r.round===s.round||String(r.id)===String(raceId)),'Round or race ID already recorded; no overwrite');
 const raw=payload.race??payload;
 const status=String(raw.status??raw.state??'').toLowerCase();
 assert(['finished','complete','completed'].includes(status),'Torn race is not verified finished');
 assert(!raw.id||String(raw.id)===String(raceId),'Race ID mismatch');
 if(s.raceTitle)assert(norm(raw.title??raw.name)===norm(s.raceTitle),'Race title does not match linked round');
 assert(Number(raw.laps)===s.laps,'Race lap count does not match selected round');
 const track=raw.track?.name??raw.track_name??(typeof raw.track==='string'?raw.track:null);
 if(track)assert(norm(track)===norm(s.track),'Track does not match selected round');
 const start=raw.started_at??raw.start_time??raw.timestamp;
 if(start){const t=Number(start);const observed=Number.isFinite(t)?t*(t>1e12?1:1000):Date.parse(start);assert(Number.isFinite(observed)&&Math.abs(observed-Date.parse(s.start))<=24*60*60*1000,'Start time does not match scheduled round')}
 const source=raw.results??raw.racers??raw.participants;
 assert(Array.isArray(source)&&source.length,'Torn returned no race results');
 const seen=new Set();
 const results=source.map(x=>{
  const id=String(x.driver_id??x.user_id??x.driver?.id??x.id??'');assert(digits(id)&&!seen.has(id),'Duplicate or invalid driver ID');seen.add(id);
  const e=d.entries.find(e=>String(e.id)===id);
  const dnf=x.has_crashed===true||x.crashed===true||x.dnf===true||x.has_crashed===1;
  const time=getNumber(x,['race_time','time','total_time']),lap=getNumber(x,['best_lap_time','best_lap','fastest_lap','lap']),pos=getNumber(x,['position','place','rank']);
  assert(dnf||(positive(time)&&integer(pos)&&pos>0),'Incomplete finisher result: '+id);
  const car=x.car_item_name??x.car?.name??x.car_name??(typeof x.car==='string'?x.car:null);
  const itemId=Number(x.car_item_id??x.car?.item_id);const carItemId=Number.isSafeInteger(itemId)&&itemId>0?itemId:null;
  return {id,name:e?.name??x.driver_name??x.name??x.username??x.driver?.name??id,pos,time,lap,dnf,car:car??null,carItemId};
 });
 const record={id:String(raceId),round:s.round,status:'complete',title:raw.title??raw.name??s.track,laps:s.laps,results};
 const copy=clone(d);copy.races.push(record);copy.races.sort((a,b)=>a.round-b.round);validate(copy);return copy;
}
export function reviewRace(d,round){
 const r=d.races.find(x=>x.round===Number(round));if(!r||r.status!=='complete')return null;
 const byId=new Map(r.results.map(x=>[String(x.id),x])), registered=new Set(d.entries.map(x=>String(x.id)));
 const finish=r.results.filter(x=>registered.has(String(x.id))&&!x.missed&&!x.dnf&&positive(x.time));const last=Math.max(...finish.map(x=>x.time));
 const result=d.entries.map(e=>{let x=byId.get(String(e.id));let status=!x||x.missed?'DNS':x.dnf?'DNF':'FIN';return {name:e.name,id:e.id,status,time:status==='FIN'?x.time:last+(status==='DNS'?d.missPenalty:d.dnfPenalty),penaltyReason:x?.penaltyReason??null,carMismatch:!!(x&&(x.car||x.carItemId)&&!sameRegisteredCar(e.car,x.car,x.carItemId))}});
 return {last,result,guests:r.results.filter(x=>!registered.has(String(x.id))).map(x=>x.name)};
}
export function summary(d,round){
 const v=reviewRace(d,round);assert(v,'Round not completed');
 const top=v.result.filter(x=>x.status==='FIN').sort((a,b)=>a.time-b.time).slice(0,3);
 return ['SoT Winter Sprint Series — Round '+round,...top.map((x,i)=>'#'+(i+1)+' '+x.name+' — '+x.time.toFixed(2)+'s'),'Missed: '+v.result.filter(x=>x.status==='DNS').length+' | Crashed: '+v.result.filter(x=>x.status==='DNF').length,'Unregistered guests: '+v.guests.length].join('\n');
}
export async function torn(path,key,query={}){
 assert(key?.trim(),'Enter a Torn API key');
 const u=new URL('https://api.torn.com/v2'+path);
 for(const [k,v] of Object.entries(query))u.searchParams.set(k,String(v));
 const res=await fetch(u,{headers:{Authorization:'ApiKey '+key},cache:'no-store'});
 assert(res.ok,'Torn API HTTP '+res.status);
 const result=await res.json();assert(!result.error,'Torn API error '+(result.error?.code??'unknown'));return result;
}
export async function lookupMissing(d,key){
 const responses={};
 for(const e of d.entries.filter(x=>!x.idVerified)){
  const raw=await torn('/user/search',key,{name:e.name});
  responses[norm(e.name)]=asList(raw.users??raw.results??raw.search??[]);
  await new Promise(r=>setTimeout(r,3200));
 }
 return resolveIds(d,responses);
}
