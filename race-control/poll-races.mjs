/* Poll only explicitly linked rounds; never infer a race from approximate title. */
import {readFile,writeFile,rename} from 'node:fs/promises';
import {validate,torn,importRace,reviewRace,summary} from './core.mjs';
const file=new URL('../seasons/winter-2026/data.json',import.meta.url);
let d=validate(JSON.parse(await readFile(file,'utf8')));let changed=false;
const key=process.env.TORN_API_KEY;
for(const s of d.schedule.filter(s=>s.raceId&&Date.parse(s.start)<=Date.now()&&!d.races.some(r=>r.round===s.round))){
 // Explicit matching is required; no guessing which unrelated custom race was the championship.
 const raw=await torn('/racing/'+encodeURIComponent(s.raceId)+'/race',key),race=raw.race??raw;
 const status=String(race.status??race.state??'').toLowerCase();
 if(!['finished','complete','completed'].includes(status)){console.log('Round '+s.round+' not finished ('+status+'); no results written.');continue}
 const next=importRace(d,s.round,s.raceId,raw),review=reviewRace(next,s.round);
 const flags=review.result.filter(x=>x.carMismatch);
 if(flags.length)throw Error('Vehicle discrepancies need organizer review: '+flags.map(x=>x.name).join(', '));
 d=next;changed=true;console.log(summary(d,s.round));
}
if(changed){validate(d);const tmp=new URL(file.href+'.tmp');await writeFile(tmp,JSON.stringify(d,null,2)+'\n');await rename(tmp,file);console.log('Validated completed rounds saved.')}
else console.log('No linked completed round to import.');
