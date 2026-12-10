import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const PAGE = 'file:///' + encodeURI(fileURLToPath(new URL('../index.html', import.meta.url)).replace(/\\/g,'/')).replace(/#/g,'%23');
const FIXTURE = fileURLToPath(new URL('./fixtures/jsth081.xlsx', import.meta.url));
const PROFILE = join(tmpdir(),'energy-v04-edge-profile');
mkdirSync(PROFILE,{recursive:true});

const sleep = ms => new Promise(r=>setTimeout(r,ms));

const child = spawn(EDGE, [
  '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--allow-file-access-from-files', '--window-size=1400,1000', PAGE
], { stdio:'ignore' });

let ws, msgId=0, pending=new Map(), errors=[];
function send(method, params={}){
  return new Promise((resolve,reject)=>{
    const id=++msgId;
    pending.set(id, m=>m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result));
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function evalJs(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails) throw new Error('page eval failed: '+JSON.stringify(r.exceptionDetails));
  return r.result && r.result.value;
}
async function waitFor(expression, timeout=20000, label='condition'){
  const t0=Date.now();
  while(Date.now()-t0<timeout){
    try{ if(await evalJs(expression)) return true; }catch(e){}
    await sleep(200);
  }
  throw new Error('timeout waiting for '+label);
}
function assert(cond,msg){ if(!cond) throw new Error('ASSERT FAILED: '+msg); }

try{
  let targets=null;
  for(let i=0;i<80;i++){
    try{ const r=await fetch(`http://127.0.0.1:${PORT}/json/list`); if(r.ok){ targets=await r.json(); break; } }catch(e){}
    await sleep(250);
  }
  if(!targets) throw new Error('Edge DevTools endpoint did not start');
  const page=targets.find(t=>t.type==='page');
  if(!page) throw new Error('no page target');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ ws.onopen=res; ws.onerror=e=>rej(new Error('ws error')); });
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){ const f=pending.get(m.id); pending.delete(m.id); f(m); return; }
    if(m.method==='Runtime.exceptionThrown') errors.push('EXCEPTION: '+JSON.stringify(m.params.exceptionDetails));
    if(m.method==='Log.entryAdded'&&m.params.entry.level==='error') errors.push('LOG: '+m.params.entry.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push('CONSOLE: '+m.params.args.map(a=>a.value||a.description).join(' '));
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('DOM.enable'); await send('Log.enable');
  await waitFor(`document.readyState==='complete' && !!document.querySelector('#importInput')`,30000,'page load');

  const doc=await send('DOM.getDocument',{depth:1});
  const q=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#importInput'});
  assert(q.nodeId>0,'import input found');
  await send('DOM.setFileInputFiles',{files:[FIXTURE],nodeId:q.nodeId});
  const nFiles=await evalJs(`document.querySelector('#importInput').files.length`);
  console.log('file input files:',nFiles);
  await evalJs(`document.querySelector('#importInput').dispatchEvent(new Event('change',{bubbles:true}))`);
  await sleep(500);
  console.log('status after change:',await evalJs(`document.querySelector('#importStatus').textContent`));

  try{
    await waitFor(`document.querySelector('#importStatus').textContent.includes('已导入')`,40000,'import parsed');
  }catch(e){
    console.log('current status:',await evalJs(`document.querySelector('#importStatus').textContent`));
    throw e;
  }
  const status=await evalJs(`document.querySelector('#importStatus').textContent`);
  console.log('status:',status);
  assert(status.includes('4074'),'row count shown');
  assert(status.includes('缺交流光伏')&&status.includes('离网'),'missing columns note');
  assert(await evalJs(`document.querySelector('#btnImported').classList.contains('on')`),'measured chip active');
  assert(await evalJs(`[...document.querySelectorAll('[data-preset]')].every(b=>!b.classList.contains('on'))`),'scenarios unselected');
  const chartSub=await evalJs(`document.querySelector('#chartSub').textContent`);
  console.log('chartSub:',chartSub);
  assert(chartSub.includes('实测回放')&&chartSub.includes('2026-06-15'),'chart subtitle replay');

  await evalJs(`(()=>{const s=document.querySelector('#timeSlider');s.value=0;s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(200);
  const story=await evalJs(`document.querySelector('#nowStory').textContent`);
  const batLine=await evalJs(`document.querySelector('#d_n_bat .nline').textContent`);
  const pcsTitle=await evalJs(`document.querySelector('#d_n_pcs .ntitle').textContent`);
  const loadTitle=await evalJs(`document.querySelector('#d_n_load .ntitle').textContent`);
  const gridDisplay=await evalJs(`getComputedStyle(document.querySelector('#d_n_grid')).display`);
  const gridLabel=await evalJs(`getComputedStyle(document.querySelector('#d_l_grid')).display`);
  const acOpt=await evalJs(`getComputedStyle(document.querySelector('#d_n_acpv_opt')).display`);
  const ledger=await evalJs(`document.querySelector('#ledgerGrid').textContent`);
  const hero=await evalJs(`document.querySelector('.oh-value').textContent`);
  console.log('story:',story);
  console.log('batLine:',batLine,'pcs:',pcsTitle,'load:',loadTitle,'grid:',gridDisplay,'hero:',hero);
  assert(story.includes('实测回放')&&story.includes('SOC 20%')&&story.includes('放电 26.8'),'story values');
  assert(/SOC 20\.0% · 768\.\d V · -3\d\.\d A/.test(batLine),'battery V/A line');
  assert(pcsTitle==='DCDC'&&loadTitle==='DC LOAD','DCDC/DC LOAD labels');
  assert(gridDisplay==='none','grid node hidden off-grid');
  assert(gridLabel==='none','grid label hidden off-grid');
  assert(acOpt==='none','AC-PV placeholder hidden in replay');
  assert(hero.includes('—'),'net cost dash');
  assert(ledger.includes('—'),'import/export dash');

  async function storyAt(i){
    await evalJs(`(()=>{const s=document.querySelector('#timeSlider');s.value=${i};s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await sleep(150);
    return evalJs(`document.querySelector('#nowStory').textContent`);
  }
  const s34=await storyAt(34);
  const s47=await storyAt(47);
  const s76=await storyAt(76);
  console.log('08:44:',s34); console.log('11:59:',s47); console.log('19:14:',s76);
  assert(s34.includes('PV 82.8 kW')&&s34.includes('负载 0.0 kW')&&s34.includes('充电 79.4 kW')&&s34.includes('SOC 40%'),'08:44 values');
  assert(s47.includes('PV 12.8 kW')&&s47.includes('负载 14.6 kW')&&s47.includes('放电 2.3 kW')&&s47.includes('SOC 99%'),'11:59 values');
  assert(s76.includes('PV 0.0 kW')&&s76.includes('负载 26.1 kW')&&s76.includes('放电 27.8 kW')&&s76.includes('SOC 80%'),'19:14 values');

  await evalJs(`document.querySelectorAll('[data-preset]')[0].click()`);
  await sleep(300);
  const simSub=await evalJs(`document.querySelector('#chartSub').textContent`);
  console.log('simSub:',simSub);
  assert(!simSub.includes('实测回放'),'scenario exits replay');
  assert(await evalJs(`document.querySelectorAll('[data-preset]')[0].classList.contains('on')`),'sunny selected');
  assert(await evalJs(`getComputedStyle(document.querySelector('#d_n_acpv_opt')).display!=='none'`),'AC-PV placeholder restored in simulation');

  await evalJs(`document.querySelector('#btnImported').click()`);
  await sleep(300);
  assert((await evalJs(`document.querySelector('#chartSub').textContent`)).includes('实测回放'),'re-enter replay');

  await evalJs(`document.querySelector('#tabEng').click()`);
  await sleep(300);
  assert(await evalJs(`!document.querySelector('#view-eng').hidden`),'eng view shown');
  const engStatus=await evalJs(`document.querySelector('#importStatus').textContent`);
  console.log('engStatus:',engStatus);
  assert(engStatus.includes('已切回模拟'),'eng exit replay notice');
  await evalJs(`document.querySelector('#tabDemo').click()`);
  await sleep(200);

  await evalJs(`document.querySelector('#btnLang').click()`);
  await sleep(200);
  const enBtn=await evalJs(`document.querySelector('#btnImport').textContent`);
  console.log('en import button:',enBtn);
  assert(enBtn.includes('Import'),'english label');
  await evalJs(`document.querySelector('#btnLang').click()`);

  await evalJs(`document.querySelector('#btnClearImport').click()`);
  await sleep(300);
  assert(await evalJs(`document.querySelector('#btnImported').hidden`),'clear hides chip');
  assert(!(await evalJs(`document.querySelector('#chartSub').textContent`)).includes('实测回放'),'clear exits replay');

  console.log('ERRORS:',errors.length?errors:'none');
  assert(errors.length===0,'no page console errors');
  console.log('UI TEST PASSED');
}catch(e){
  console.error('UI TEST FAILED:',e.message);
  console.error('ERRORS:',errors);
  process.exitCode=1;
}finally{
  try{ ws&&ws.close(); }catch(e){}
  spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});
}
