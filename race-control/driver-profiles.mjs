/** Career registry built only from registered SoT drivers and published results. */
const FALL_TRACKS=["Uptown","Withdrawal","Underdog","Parkland","Docks","Commerce","Two Islands","Industrial","Vector","Mudpit","Hammerhead","Sewage","Meltdown","Stone Park","Convict","Speedway"];
const measured=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finished=r=>r.status==="Finished";
export function summarize(rows){
 const finishes=rows.filter(finished), starts=rows.filter(r=>r.status!=="Missed").length;
 const placed=finishes.filter(r=>measured(r.pos));
 return {rounds:rows.length,starts,finishes:finishes.length,misses:rows.length-starts,crashes:rows.filter(r=>r.status==="DNF").length,wins:placed.filter(r=>r.pos===1).length,podiums:placed.filter(r=>r.pos<=3).length,fastest:finishes.filter(r=>r.fastest).length,average:placed.length?placed.reduce((s,r)=>s+r.pos,0)/placed.length:null,best:placed.length?Math.min(...placed.map(r=>r.pos)):null};
}
export function buildDirectory(winter,standings,rounds,fall=null){
 const people=new Map();
 function get(raw){const id=String(raw.id);if(!people.has(id))people.set(id,{id,name:raw.name,seasons:[],rows:[]});return people.get(id)}
 function addSeason(key,label,entries,events,schedule){
  const roster=new Map(entries.map(e=>[String(e.id),e]));
  for(const e of entries){
   const person=get(e);person.name=e.name;
   const current=key==="winter";
   person.seasons.push({key,label,rank:current?e.rank:e.series_position??null,car:current?e.car:null,dq:current?e.dq:false,total:current?e.total:e.total_time??null,verified:current?e.idVerified:true});
  }
  for(const event of events){
   const info=schedule.find(s=>Number(s.round)===Number(event.round));
   const eligible=event.results.filter(x=>roster.has(String(x.id))&&!x.intruder&&!x.guest&&!x.missed&&!x.dnf);
   const best=Math.min(Infinity,...eligible.filter(x=>measured(x.lap)).map(x=>x.lap));
   for(const x of event.results){
    if(!roster.has(String(x.id))||x.guest||x.intruder)continue;
    const person=people.get(String(x.id));
    const status=x.missed?"Missed":x.dnf?"DNF":"Finished";
    person.rows.push({season:key,label,round:event.round,track:event.track??info?.track??null,laps:event.laps??info?.laps??null,status,pos:status==="Finished"&&measured(x.pos)?x.pos:null,time:status==="Finished"&&measured(x.time)?x.time:null,lap:status==="Finished"&&measured(x.lap)?x.lap:null,scored:key==="winter"?x.scored??null:x.time??null,fastest:status==="Finished"&&measured(x.lap)&&x.lap===best});
   }
  }
 }
 if(fall)addSeason("fall","Fall Series 2026",fall.drivers,fall.races,FALL_TRACKS.map((track,i)=>({round:i+1,track})));
 addSeason("winter","Winter Sprint 2026–27",standings,rounds,winter.schedule);
 return [...people.values()].map(p=>({...p,stats:summarize(p.rows),current:p.seasons.find(s=>s.key==="winter"),seasons:p.seasons.map(s=>({...s,stats:summarize(p.rows.filter(r=>r.season===s.key))}))})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function bestLaps(rows){
 const byTrack=new Map();
 for(const r of rows){
  // Lap times are kept separate by season and exclude crashes, penalties and missing times.
  if(!r.track||!finished(r)||!measured(r.lap))continue;
  const key=r.season+"|"+r.track;
  if(!byTrack.has(key)||r.lap<byTrack.get(key).lap)byTrack.set(key,r);
 }
 return [...byTrack.values()].sort((a,b)=>a.track.localeCompare(b.track)||a.season.localeCompare(b.season));
}
