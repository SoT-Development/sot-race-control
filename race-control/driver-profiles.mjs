/** Career registry built only from registered SoT drivers and published results. */
const FALL_TRACKS=["Uptown","Withdrawal","Underdog","Parkland","Docks","Commerce","Two Islands","Industrial","Vector","Mudpit","Hammerhead","Sewage","Meltdown","Stone Park","Convict","Speedway"];
const measured=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finished=r=>r.status==="Finished";
export function summarize(rows){
 const finishes=rows.filter(finished), starts=rows.filter(r=>r.status!=="Missed").length;
 const placed=finishes.filter(r=>measured(r.pos));
 return {rounds:rows.length,starts,finishes:finishes.length,misses:rows.length-starts,crashes:rows.filter(r=>r.status==="DNF").length,wins:placed.filter(r=>r.pos===1).length,podiums:placed.filter(r=>r.pos<=3).length,fastest:finishes.filter(r=>r.fastest).length,average:placed.length?placed.reduce((s,r)=>s+r.pos,0)/placed.length:null,best:placed.length?Math.min(...placed.map(r=>r.pos)):null};
}
export function buildDirectory(winter,standings,rounds,fall=null,summer=null){
 const people=new Map();
 function get(raw){const id=String(raw.id);if(!people.has(id))people.set(id,{id,name:raw.name,seasons:[],rows:[]});return people.get(id)}
 function addSeason(key,label,entries,events,schedule){
  const roster=new Map(entries.map(e=>[String(e.id),e]));
  for(const e of entries){
   const person=get(e);person.name=e.name;
   const current=key==="winter";
   person.seasons.push({key,label,historicalName:e.historicalName??e.name,reportedMissed:e.reported_missed??null,rank:current?e.rank:e.series_position??null,car:current?e.car:null,dq:current?e.dq:false,total:current?e.total:e.total_time??null,verified:current?e.idVerified:e.idVerified!==false});
  }
  for(const event of events){
   const info=schedule.find(s=>Number(s.round)===Number(event.round));
   const eligible=event.results.filter(x=>roster.has(String(x.id))&&!x.intruder&&!x.guest&&!x.missed&&!x.dnf);
   const best=Math.min(Infinity,...eligible.filter(x=>measured(x.lap)).map(x=>x.lap));
   for(const x of event.results){
    if(!roster.has(String(x.id))||x.guest||x.intruder)continue;
    const person=people.get(String(x.id));
    const status=x.missed?"Missed":x.dnf?"DNF":"Finished";
    const rawResult=status==="Finished"||!!x.penaltyReason;
    person.rows.push({season:key,label,round:event.round,track:event.track??info?.track??null,laps:event.laps??info?.laps??null,status,penaltyReason:x.penaltyReason??null,pos:rawResult&&measured(x.pos)?x.pos:null,time:rawResult&&measured(x.time)?x.time:null,lap:rawResult&&measured(x.lap)?x.lap:null,scored:x.scored??x.time??null,fastest:status==="Finished"&&measured(x.lap)&&x.lap===best});
   }
  }
 }
 if(summer)addSeason("summer","Summer Series 2026",summer.drivers,summer.races,summer.schedule);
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

/** Leaderboard records for a selected set of published seasons. All race-time
 * comparisons are within one event; lap marks are kept separate by season. */
export function recordBook(directory,scope="winter"){
 const people=directory.map(p=>({...p,rows:p.rows.filter(r=>scope==="all"||r.season===scope)})).filter(p=>p.rows.length);
 const events=new Map();
 for(const p of people)for(const r of p.rows){const key=r.season+"|"+r.round;const list=events.get(key)??[];list.push({...r,id:p.id,name:p.name});events.set(key,list)}
 const seasons=[...new Set(people.flatMap(p=>p.rows.map(r=>r.season)))];
 const minFinishes=Math.max(1,Math.ceil(events.size/2));
 function streak(rows,predicate){let count=0,best=0,lastSeason=null;for(const r of [...rows].sort((a,b)=>a.season.localeCompare(b.season)||a.round-b.round)){if(r.season!==lastSeason){count=0;lastSeason=r.season}count=predicate(r)?count+1:0;best=Math.max(best,count)}return best}
 const stats=people.map(p=>({...p,stat:summarize(p.rows),topTen:p.rows.filter(r=>finished(r)&&measured(r.pos)&&r.pos<=10).length,winStreak:streak(p.rows,r=>finished(r)&&r.pos===1),podiumStreak:streak(p.rows,r=>finished(r)&&measured(r.pos)&&r.pos<=3),finishStreak:streak(p.rows,finished)}));
 function leader(label,unit,value,{ascending=false,qualify=()=>true,note="",digits=0}={}){
  const candidates=stats.filter(qualify).map(p=>({id:p.id,name:p.name,value:value(p)})).filter(p=>measured(p.value));
  candidates.sort((a,b)=>(ascending?a.value-b.value:b.value-a.value)||a.name.localeCompare(b.name));
  const top=candidates[0]?.value??null;
  return {label,unit,note,digits,value:top,holders:top==null?[]:candidates.filter(p=>Math.abs(p.value-top)<1e-9)};
 }
 const leaders=[
  leader("Most wins","wins",p=>p.stat.wins),
  leader("Most podiums","podiums",p=>p.stat.podiums),
  leader("Most fastest laps","fastest laps",p=>p.stat.fastest),
  leader("Most top-10 finishes","top-10 finishes",p=>p.topTen),
  leader("Most starts","starts",p=>p.stat.starts),
  leader("Best average finish","avg. position",p=>p.stat.average,{ascending:true,qualify:p=>p.stat.finishes>=minFinishes,note:"Minimum "+minFinishes+" classified "+(minFinishes===1?"finish":"finishes"),digits:2}),
  leader("Longest win streak","consecutive wins",p=>p.winStreak,{note:"Resets each season"}),
  leader("Longest podium streak","consecutive podiums",p=>p.podiumStreak,{note:"Resets each season"}),
  leader("Longest finishing streak","consecutive finishes",p=>p.finishStreak,{note:"Resets each season"})
 ];
 const laps=new Map(),winningGaps=[],closeFinishes=[];
 const gap=(a,b)=>Math.max(0,Math.round((b.time-a.time)*1000)/1000);
 for(const list of events.values()){
  const valid=list.filter(r=>finished(r));
  for(const r of valid){
   if(!r.track||!measured(r.lap))continue;
   const key=r.season+"|"+r.track;const existing=laps.get(key);
   if(!existing||r.lap<existing.lap)laps.set(key,{track:r.track,season:r.season,label:r.label,lap:r.lap,holders:[r]});
   else if(r.lap===existing.lap&&!existing.holders.some(x=>x.id===r.id))existing.holders.push(r);
  }
  const classified=valid.filter(r=>measured(r.time)&&measured(r.pos)).sort((a,b)=>a.pos-b.pos);
  for(let i=1;i<classified.length;i++){
   const a=classified[i-1],b=classified[i];if(b.pos!==a.pos+1||b.time<a.time)continue;
   const entry={gap:gap(a,b),first:a,second:b};
   closeFinishes.push(entry);if(a.pos===1&&b.pos===2)winningGaps.push(entry);
  }
 }
 const sortedClose=closeFinishes.sort((a,b)=>a.gap-b.gap),sortedWins=winningGaps.sort((a,b)=>a.gap-b.gap);
 return {rounds:events.size,seasons,leaders,laps:[...laps.values()].sort((a,b)=>b.season.localeCompare(a.season)||a.track.localeCompare(b.track)),moments:[{label:"Closest victory",entry:sortedWins[0]??null},{label:"Largest victory margin",entry:sortedWins.at(-1)??null},{label:"Closest finish",entry:sortedClose[0]??null}]};
}
