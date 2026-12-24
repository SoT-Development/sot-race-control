import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildDirectory,bestLaps,summarize,recordBook} from '../race-control/driver-profiles.mjs';
const fall=JSON.parse(readFileSync(new URL('../seasons/fall-2026/data.json',import.meta.url)));
const winter=JSON.parse(readFileSync(new URL('../seasons/winter-2026/data.json',import.meta.url)));
test('career registry joins registered drivers by stable ID, excluding guest entrants',()=>{
 const d=buildDirectory(winter,winter.entries,[],fall);
 const expected=new Set([...fall.drivers,...winter.entries].map(x=>String(x.id)));
 assert.equal(d.length,expected.size);
 assert.ok(d.every(x=>expected.has(x.id)));
 const champion=d.find(x=>x.id==='1556020');
 assert.equal(champion.seasons.find(s=>s.key==='fall').rank,1);
 assert.equal(champion.stats.starts,16);
 assert.equal(champion.stats.wins,1);
 assert.equal(champion.rows.length,16);
 assert.equal(bestLaps(champion.rows).length,16);
 assert.ok(champion.current);
});
test('no archive still yields winter directory',()=>{
 assert.equal(buildDirectory(winter,winter.entries,[]).length,winter.entries.length);
});
test('DNF and missed results count separately, never as wins, podiums or fastest laps',()=>{
 const season={schedule:[{round:1,track:'Uptown'},{round:2,track:'Uptown'},{round:3,track:'Uptown'}]};
 const standings=[{id:'1',name:'A'},{id:'2',name:'B'}];
 const rounds=[
 {round:1,results:[{id:'1',pos:1,time:100,lap:10,scored:100},{id:'2',pos:2,time:110,lap:11,scored:110},{id:'3',pos:1,time:90,lap:5,intruder:true}]},
 {round:2,results:[{id:'1',dnf:true,pos:1,lap:1,scored:145},{id:'2',pos:1,time:130,lap:13,scored:130}]},
 {round:3,results:[{id:'1',missed:true,scored:150},{id:'2',pos:1,time:120,lap:12,scored:120}]}
 ];
 const a=buildDirectory(season,standings,rounds).find(p=>p.id==='1');
 assert.deepEqual(a.stats,{rounds:3,starts:2,finishes:1,misses:1,crashes:1,wins:1,podiums:1,fastest:1,average:1,best:1});
 assert.equal(a.rows[1].lap,null);assert.equal(a.rows[1].time,null);assert.equal(a.rows[1].scored,145);
 assert.equal(bestLaps(a.rows)[0].lap,10);
 assert.equal(summarize([]).average,null);
});
test('personal bests separate seasons and tracks',()=>{
 const r=(season,track,lap)=>({season,track,lap,status:'Finished'});
 const result=bestLaps([r('fall','Uptown',20),r('fall','Uptown',19),r('winter','Uptown',21),r('winter','Docks',35)]);
 assert.equal(result.length,3);assert.equal(result.find(x=>x.season==='fall').lap,19);
});

test('record book separates season lap marks, credits ties and resets streaks',()=>{
 const season={schedule:[{round:1,track:'Uptown'},{round:2,track:'Uptown'}]};
 const entries=[{id:'1',name:'A'},{id:'2',name:'B'}];
 const results=(win,lap=10)=>[{id:'1',pos:win?1:2,time:win?100:101,lap,scored:win?100:101},{id:'2',pos:win?2:1,time:win?102:100,lap,scored:win?102:100}];
 const fallData={drivers:entries,races:[{round:1,track:'Uptown',results:results(true,9)}]};
 const d=buildDirectory(season,entries,[{round:1,results:results(true)},{round:2,results:results(false)}],fallData);
 const winterBook=recordBook(d,'winter'),all=recordBook(d,'all'),fallBook=recordBook(d,'fall');
 assert.equal(winterBook.rounds,2);assert.equal(all.rounds,3);assert.equal(fallBook.rounds,1);
 assert.equal(winterBook.leaders.find(x=>x.label==='Most wins').holders.length,2);
 assert.equal(all.leaders.find(x=>x.label==='Most wins').value,2);
 assert.equal(all.leaders.find(x=>x.label==='Longest win streak').value,1);
 assert.equal(all.laps.length,2);assert.equal(all.laps.find(x=>x.season==='fall').lap,9);
 assert.equal(winterBook.laps[0].holders.length,2);
 assert.equal(winterBook.moments.find(x=>x.label==='Closest victory').entry.gap,1);
 assert.equal(winterBook.moments.find(x=>x.label==='Largest victory margin').entry.gap,2);
});

test('swapped-car penalty is labelled and raw time is shown but not counted as a classified finish',()=>{
 const season={schedule:[{round:3,track:'Underdog'}]},standings=[{id:'1',name:'A'}];
 const p=buildDirectory(season,standings,[{round:3,results:[{id:'1',pos:13,time:1855.068,lap:171.556,missed:true,penaltyReason:'Swapped car violation',scored:1926.392}]}])[0];
 assert.equal(p.rows[0].penaltyReason,'Swapped car violation');assert.equal(p.rows[0].pos,13);assert.equal(p.rows[0].time,1855.068);assert.equal(p.rows[0].scored,1926.392);
 assert.equal(p.stats.finishes,0);assert.equal(p.stats.misses,1);assert.equal(bestLaps(p.rows).length,0);
});
