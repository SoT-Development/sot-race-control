import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd();
const types={'.html':'text/html; charset=utf-8','.json':'application/json','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  let path=resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!path.startsWith(root+'/')&&path!==root)throw Error('invalid path');
  if(url.pathname.endsWith('/'))path=resolve(path,'index.html');
  const bytes=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end('not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;try{browser=await chromium.launch({channel:'chrome',headless:true})}catch{browser=await chromium.launch({headless:true})}
const D=JSON.parse(await readFile('seasons/winter-2026/data.json','utf8'));
const cash=D.entries.filter(e=>e.paid).reduce((s,e)=>s+e.fee,0)+D.donations.reduce((s,d)=>s+d.cash,0);
const recorded=D.donations.flatMap(d=>d.items).reduce((s,x)=>s+(x.recordedValue??0),0);
const donated=D.donations.reduce((s,d)=>s+d.cash,0)+recorded;
for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Reproduce a browser with an old, unversioned driver module from an earlier release.
 await page.route(/\/race-control\/driver-profiles\.mjs(?:\?.*)?$/,route=>{
  const url=new URL(route.request().url());
  if(!url.searchParams.get('v'))return route.fulfill({contentType:'text/javascript',body:'export function buildDirectory(){}; export function summarize(){}; export function bestLaps(){};'});
  return route.continue();
 });
 await page.goto(base+'/?utm_source=chatgpt.com#prizes');await page.locator('#metrics').getByText('Registered drivers').waitFor();
 assert.equal(await page.locator('#prizes').isVisible(),true);
 assert.equal(await page.locator('#hubLoadStatus').isVisible(),false);
 await page.locator('button[data-tab="overview"]').click();
 assert.ok(await page.evaluate(()=>{const a=document.querySelector('#nextRace').getBoundingClientRect(),b=document.querySelector('#story').getBoundingClientRect(),latest=document.querySelector('#overview>.hero+h2').getBoundingClientRect();return (innerWidth<=950||Math.abs(a.bottom-b.bottom)<=2)&&latest.top-Math.max(a.bottom,b.bottom)<=30}),'overview panels or classification spacing');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overview overflow');
 assert.ok((await page.locator('#metrics').innerText()).includes(String(D.entries.length)));
 await page.locator('button[data-tab="drivers"]').click();
 assert.equal(await page.locator('#driverTable tbody tr').count(),D.entries.length);
 assert.ok((await page.locator('#driverTable thead').textContent()).includes('Registered car'));

 const fall=JSON.parse(await readFile('seasons/fall-2026/data.json','utf8'));
 const summer=JSON.parse(await readFile('seasons/summer-2026/data.json','utf8'));
 await page.locator('button[data-tab="directory"]').click();
 await page.locator('#directoryGrid .driver-card').first().waitFor();
 assert.equal(await page.locator('#directoryGrid .driver-card').count(),D.entries.length);
 assert.equal(await page.locator('#directoryGrid .driver-card img').count(),D.entries.length);
 // Directory cards expose actual season rankings without creating archive-only profiles.
 const badges=await page.locator('#directoryGrid .driver-card').evaluateAll(cards=>Object.fromEntries(cards.map(card=>[decodeURIComponent(card.getAttribute('href').split('/').pop()),[...card.querySelectorAll('.driver-card-status .tag')].map(tag=>({text:tag.textContent,classes:[...tag.classList]}))])));
 for(const entry of D.entries){
  const id=String(entry.id), tags=badges[id];
  assert.ok(tags[0].text.startsWith('WINTER ')&&tags[0].classes.includes('good'),'Winter rank missing for '+id);
  for(const [key,archive] of [['fall',fall],['summer',summer]]){
   const past=archive.drivers.find(d=>String(d.id)===id);
   const started=archive.races.some(r=>r.results.some(x=>String(x.id)===id&&!x.missed&&!x.guest&&!x.intruder));
   const seasonBadge=tags.find(tag=>tag.classes.includes('season-'+key));
   if(past&&past.series_position>0&&started)assert.equal(seasonBadge?.text,key.toUpperCase()+' #'+past.series_position,'Incorrect '+key+' rank for '+id);
   else assert.equal(seasonBadge,undefined,'Unexpected '+key+' rank for '+id);
  }
 }
 assert.ok(badges['1556020'].some(tag=>tag.text==='CHAMPION'&&tag.classes.includes('gold')));
 assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#directoryGrid .driver-card-status')].every(el=>el.scrollWidth<=el.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth+1),'directory badges overflow');

 await page.locator('#directorySearch').fill('1556020');
 assert.equal(await page.locator('#directoryGrid .driver-card').count(),1);
 await page.locator('#directoryGrid .driver-card').click();
 await page.locator('#profileView h2').getByText('fullonninja17',{exact:true}).waitFor();
 assert.match(await page.locator('#profileView').innerText(),/CHAMPION/);
 assert.equal(await page.locator('#profileView img').getAttribute('src'),'https://www.torn.com/images/items/496/large.png');
 assert.equal(await page.locator('#profileView img').getAttribute('alt'),'Vita Bravo');
 assert.equal(await page.locator('#profileLog tbody tr').count(),32+D.races.filter(r=>r.status==='complete').length);
 await page.locator('#profileSeason').selectOption('fall');
 assert.equal(await page.locator('#profileLog tbody tr').count(),16);
 assert.equal(await page.locator('#profileLaps tbody tr').count(),16);
 await page.reload();
 await page.locator('#profileView h2').getByText('fullonninja17',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'driver profile overflow');
 await page.locator('#profileView .back-link').click();
 await page.locator('#directoryView').waitFor();
 await page.locator('#directorySearch').fill('Thor333');
 assert.equal(await page.locator('#directoryGrid .driver-card').count(),0);
 await page.locator('#directorySearch').fill('');
 assert.equal(await page.locator('#directoryGrid .driver-card').count(),D.entries.length);
 await page.locator('button[data-tab="seasons"]').click();
 await page.locator('a[href="#summer"]').click();
 assert.equal(await page.locator('#summerStandings tbody tr').count(),30);
 assert.equal(await page.locator('#summerStandings tbody tr').first().locator('a').count(),0);
 assert.match(await page.locator('#summerStandings tbody tr').first().innerText(),/Thor333/);
 await page.locator('#summerRaceSelect').selectOption('13');
 assert.match(await page.locator('#summerRaceDetails').innerText(),/DNF/);
 assert.equal(await page.locator('#summerRaceDetails tbody tr').count(),30);
 await page.locator('button[data-tab="records"]').click();
 assert.equal(await page.locator('#recordCards .record-card').count(),9);
 assert.equal(await page.locator('#momentCards .record-card').count(),3);
 await page.locator('#recordScope').selectOption('fall');
 assert.equal(await page.locator('#trackCards .track-record').count(),16);
 await page.locator('#recordScope').selectOption('summer');
 assert.ok((await page.locator('#recordScopeNote').innerText()).includes('16 completed rounds'));
 assert.match(await page.locator('#trackCards').innerText(),/does not contain best-lap times/);
 await page.locator('#recordScope').selectOption('all');
 assert.ok((await page.locator('#recordScopeNote').innerText()).includes('Summer + Fall + Winter'));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'record book overflow');
 await page.locator('button[data-tab="prizes"]').click();
 assert.equal(await page.locator('#prizeTable .prize-card').count(),D.prizes.length);
 if(D.races.some(r=>r.status==='complete')&&D.prizes.length){
  assert.ok((await page.locator('#prizeProjectionNote').innerText()).includes('Projected recipients'));
  assert.ok((await page.locator('#prizeTable .prize-card').first().innerText()).includes('Projected recipient'));
  assert.ok(await page.locator('#prizeTable .prize-card').first().locator('.prize-recipient a').count());
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'prize cards overflow');
 assert.ok((await page.locator('#pool').innerText()).includes('$'+(cash+recorded).toLocaleString('en-US')));
 assert.ok(!(await page.locator('#pool').innerText()).includes('Current item value'));
 assert.ok(!(await page.locator('#pool').innerText()).includes('Current prize pool'));
 await page.locator('button[data-tab="donations"]').click();
 assert.ok((await page.locator('#donationTotals').innerText()).includes('$'+donated.toLocaleString('en-US')));
 assert.equal(await page.locator('#donorTable .donor-card').count(),D.donations.length);
 assert.ok(await page.evaluate(()=>{const rows=new Map();for(const card of document.querySelectorAll('#donorTable .donor-card')){const r=card.getBoundingClientRect(),y=Math.round(r.top);if(rows.has(y)&&Math.abs(rows.get(y)-r.bottom)>2)return false;rows.set(y,r.bottom)}return true}),'donor cards do not align within their rows');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'donations page overflow');
 const donor=D.donations[0];const donorTotal=donor.cash+donor.items.reduce((s,i)=>s+(i.recordedValue??0),0);
 const donorCard=page.locator('#donorTable .donor-card').filter({has:page.getByText(donor.name,{exact:true})});
 assert.ok((await donorCard.locator('.donor-amount').innerText()).includes('$'+donorTotal.toLocaleString('en-US')));
 if(donor.items.length){await donorCard.locator('summary').click();assert.equal(await donorCard.locator('li:visible').count(),donor.items.length);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'expanded donation detail overflow');}
 await page.locator('button[data-tab="schedule"]').click();
 assert.equal(await page.locator('.scheduleCard').count(),D.schedule.length);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'public page overflow');
 await page.goto(base+'/race-control/');await page.getByText('Published data loaded into local working copy.').waitFor();
 assert.equal(await page.locator('#rosterTable tbody tr').count(),D.entries.length);
 await page.locator('button[data-tab="donors"]').click();assert.equal(await page.locator('#donorTable').getByText('Lambrini Torobravo',{exact:true}).count(),1);
 await page.locator('button[data-tab="prizes"]').click();
 if(D.prizeCount==null){await page.locator('#prizeCount').fill('10');await page.locator('#saveCount').click()}
 const editCash=D.prizes.find(p=>p.place===1)?.cash;const testCash=editCash==null?Math.min(100000000,cash):Math.max(0,editCash-1);
 await page.locator('#place').fill('1');await page.locator('#pCash').fill(String(testCash));await page.locator('#savePrize').click();
 assert.ok((await page.locator('#prizeTable').innerText()).includes('$'+testCash.toLocaleString('en-US')));
 await page.locator('button[data-tab="races"]').click();
 const unused=D.schedule.find(s=>!D.races.some(r=>r.round===s.round)&&!s.raceId);
 if(unused&&D.entries.every(e=>e.idVerified)){
  await page.locator('#round').selectOption(String(unused.round));await page.locator('#raceId').fill('999999999');
  const payload={race:{id:999999999,status:'finished',laps:unused.laps,track:unused.track,results:[{driver_id:Number(D.entries[0].id),position:1,race_time:1800},{driver_id:Number(D.entries[1].id),has_crashed:true}]}};
  await page.locator('#raceJson').fill(JSON.stringify(payload));await page.locator('#preview').click();
  await page.getByText('Preview validated.',{exact:false}).waitFor();
  assert.ok((await page.locator('#racePreview').innerText()).includes('1830.00'));
  page.once('dialog',d=>d.accept());await page.locator('#accept').click();await page.getByText('Race accepted;', {exact:false}).waitFor();
 }
 const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'data.json');
 const overflow=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0&&getComputedStyle(e).display!=='none').slice(0,15).map(e=>[e.tagName,e.id,String(e.className),Math.round(e.getBoundingClientRect().right)])}));assert.ok(overflow.width<=overflow.viewport+1,'admin page overflow '+JSON.stringify(overflow));
 assert.deepEqual(errors,[]);console.log(width+'px: public hub, roster, recorded prize pool, donation totals, prize edit, preview and JSON export passed');
 await page.close();
}
// A failed module download must leave a visible retry message, not a blank shell.
const failedPage=await browser.newPage();
await failedPage.route(/\/race-control\/driver-profiles\.mjs(?:\?.*)?$/,route=>route.abort());
await failedPage.goto(base+'/#prizes');
await failedPage.getByText('Race Control could not load. Please reload the page.',{exact:true}).waitFor();
assert.ok(await failedPage.getByRole('button',{name:'Reload page'}).isVisible());
await failedPage.close();
await browser.close();server.close();

