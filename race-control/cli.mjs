#!/usr/bin/env node
import {readFile,writeFile,rename} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validate,clone,torn,lookupMissing,revalue,finance,importRace,reviewRace,summary} from './core.mjs';
const args=process.argv.slice(2), get=k=>{const i=args.indexOf(k);return i<0?null:args[i+1]}, has=k=>args.includes(k);
const file=resolve(get('--file')??resolve(dirname(fileURLToPath(import.meta.url)),'../seasons/winter-2026/data.json'));
let d=validate(JSON.parse(await readFile(file,'utf8')));const original=JSON.stringify(d);
const key=process.env.TORN_API_KEY;
if(has('--help')){console.log('node race-control/cli.mjs [--resolve-ids] [--refresh-values] [--round NUMBER --race-id ID] [--apply] [--file PATH]\nWithout --apply, only preview. Use TORN_API_KEY in the environment, never on the command line.');process.exit(0)}
try{
 if(has('--resolve-ids'))console.log('Exact ID matches:',await lookupMissing(d,key));
 if(has('--refresh-values'))console.log('Updated item lots:',revalue(d,await torn('/torn/items',key)));
 if(get('--race-id')||get('--round')){
  if(!get('--race-id')||!get('--round')||!/^\d+$/.test(get('--race-id')))throw Error('Provide numeric --race-id and --round together');
  d=importRace(d,Number(get('--round')),get('--race-id'),await torn('/racing/'+get('--race-id')+'/race',key));
  const check=reviewRace(d,get('--round'));console.log(summary(d,get('--round')));console.log('Vehicle mismatches:',check.result.filter(x=>x.carMismatch).map(x=>x.name));
  if(check.result.some(x=>x.carMismatch)&&!has('--approve-car-review'))throw Error('Review flagged cars; rerun with --approve-car-review only after verification.');
 }
 validate(d);console.log('Cash and valuation:',finance(d));console.log('Unresolved player IDs:',d.entries.filter(x=>!x.idVerified).map(x=>x.name));
 if(has('--apply')&&JSON.stringify(d)!==original){const tmp=file+'.tmp';await writeFile(tmp,JSON.stringify(d,null,2)+'\n');await rename(tmp,file);console.log('Updated '+file)}else console.log('No changes written (preview or unchanged).');
}catch(e){console.error(e.message);process.exitCode=1}
