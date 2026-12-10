import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9334;
const PAGE = 'file:///' + encodeURI(fileURLToPath(new URL('../index.html', import.meta.url)).replace(/\\/g,'/'));
const FIXTURE = fileURLToPath(new URL('./fixtures/grid.csv', import.meta.url));
const NULL_FIXTURE = fileURLToPath(new URL('./fixtures/grid-null.csv', import.meta.url));
const PROFILE = join(tmpdir(),'energy-v04-edge-profile-grid');
mkdirSync(PROFILE,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const child=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,`--user-data-dir=${PROFILE}`,'--allow-file-access-from-files','--window-size=1400,1000',PAGE],{stdio:'ignore'});
let ws,msgId=0,pending=new Map(),errors=[];
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++msgId;pending.set(id,m=>m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result));ws.send(JSON.stringify({id,method,params}));});
const evalJs=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result&&r.result.value;};
const waitFor=async(expression,timeout=30000)=>{const t0=Date.now();while(Date.now()-t0<timeout){try{if(await evalJs(expression))return;}catch(e){}await sleep(200);}throw new Error('timeout');};
const assert=(c,m)=>{if(!c)throw new Error('ASSERT FAILED: '+m);};
try{
  let targets=null;
  for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);if(r.ok){targets=await r.json();break;}}catch(e){}await sleep(250);}
  if(!targets)throw new Error('no devtools');
  const page=targets.find(t=>t.type==='page');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=()=>rej(new Error('ws'));});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const f=pending.get(m.id);pending.delete(m.id);f(m);return;}if(m.method==='Runtime.exceptionThrown')errors.push(JSON.stringify(m.params.exceptionDetails));};
  await send('Runtime.enable');await send('Page.enable');await send('DOM.enable');
  await waitFor(`document.readyState==='complete'&&!!document.querySelector('#importInput')`,30000);
  const doc=await send('DOM.getDocument',{depth:1});
  const q=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#importInput'});
  await send('DOM.setFileInputFiles',{files:[FIXTURE],nodeId:q.nodeId});
  await waitFor(`document.querySelector('#importStatus').textContent.includes('已导入')`,20000);
  const status=await evalJs(`document.querySelector('#importStatus').textContent`);
  const chartSub=await evalJs(`document.querySelector('#chartSub').textContent`);
  const gridDisplay=await evalJs(`getComputedStyle(document.querySelector('#d_n_grid')).display`);
  const acDisplay=await evalJs(`getComputedStyle(document.querySelector('#d_n_acpv')).display`);
  const hero=await evalJs(`document.querySelector('.oh-value').textContent`);
  const delta=await evalJs(`document.querySelector('.oh-delta').textContent`);
  const deltaVis=await evalJs(`getComputedStyle(document.querySelector('.oh-delta')).visibility`);
  const ledger=await evalJs(`document.querySelector('#ledgerGrid').textContent`);
  console.log({status,chartSub,gridDisplay,acDisplay,hero,delta,deltaVis,ledger:ledger.slice(0,200)});
  assert(status.includes('并网'),'grid status');
  assert(deltaVis==='hidden','replay delta hidden');
  assert(chartSub.includes('并网'),'chart sub grid');
  assert(gridDisplay!=='none','grid node visible');
  assert(acDisplay!=='none','AC-PV node visible');
  assert(!hero.includes('—'),'net cost computed');
  assert(ledger.includes('48.0 kWh'),'import energy 48 kWh');

  await evalJs(`document.querySelector('#btnClearImport').click()`);
  await sleep(300);
  const doc2=await send('DOM.getDocument',{depth:1});
  const q2=await send('DOM.querySelector',{nodeId:doc2.root.nodeId,selector:'#importInput'});
  await send('DOM.setFileInputFiles',{files:[NULL_FIXTURE],nodeId:q2.nodeId});
  await waitFor(`document.querySelector('#importStatus').textContent.includes('已导入')&&document.querySelector('#importStatus').textContent.includes('缺电网')`,20000);
  const nullStatus=await evalJs(`document.querySelector('#importStatus').textContent`);
  const nullHero=await evalJs(`document.querySelector('.oh-value').textContent`);
  const nullGrid=await evalJs(`getComputedStyle(document.querySelector('#d_n_grid')).display`);
  const nullLedger=await evalJs(`document.querySelector('#ledgerGrid').textContent`);
  console.log({nullStatus,nullHero,nullGrid,nullLedger:nullLedger.slice(0,120)});
  assert(nullStatus.includes('离网/缺电网'),'all-null grid treated off-grid');
  assert(nullHero.includes('—'),'all-null grid hero dash');
  assert(nullGrid==='none','all-null grid node hidden');
  assert(nullLedger.includes('—'),'all-null grid ledger dash');

  assert(errors.length===0,'no console errors');
  console.log('GRID UI TEST PASSED');
}catch(e){console.error('GRID UI TEST FAILED:',e.message,'errors:',errors);process.exitCode=1;}
finally{try{ws&&ws.close();}catch(e){}spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}
