import test from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { loadImportModule } from './harness.mjs';

const HTML = fileURLToPath(new URL('../releases/v0.4/app.html', import.meta.url));
const { IMPORT } = loadImportModule(HTML);

test('normHeader strips unit/case/punctuation', () => {
  assert.equal(IMPORT.normHeader('PV输入功率(W)'), 'pv输入功率');
  assert.equal(IMPORT.normHeader('Total Battery Pack SOC(%)'), 'totalbatterypacksoc');
});

test('toNumber handles blanks, dashes and thousands separators', () => {
  assert.equal(IMPORT.toNumber('--'), null);
  assert.equal(IMPORT.toNumber(''), null);
  assert.equal(IMPORT.toNumber(' 1,234.5 '), 1234.5);
  assert.equal(IMPORT.toNumber('0'), 0);
});

const ZH33 = ['创建时间','系统状态','运行模式','EMS运行状态','系统故障word0','系统故障word1',
'系统故障word2','系统故障word3','系统故障word4','系统告警word0','系统告警word1','系统告警word2',
'系统告警word3','系统告警word4','EMS固件版本','BMS/DCDC固件版本','PV输入功率(W)','MPPT路数',
'PV1电压(V)','PV1电流(A)','PV2电压(V)','PV2电流(A)','PV3电压(V)','PV3电流(A)','电池功率(W)',
'电池电压(V)','SOC(%)','电池电流(A)','电池状态','DCDC功率(W)','DCDC状态','DCDC电压(V)','DCDC电流(A)'];

test('maps the 33-column JSTH export', () => {
  const m = IMPORT.mapColumns(ZH33);
  assert.equal(m.time, 0); assert.equal(m.pv, 16); assert.equal(m.load, 29);
  assert.equal(m.battP, 24); assert.equal(m.battV, 25); assert.equal(m.battI, 27); assert.equal(m.soc, 26);
  assert.equal(m.acpv, -1); assert.equal(m.grid, -1);
  assert.equal(m.units.pv, 'W'); assert.equal(m.units.load, 'W');
  assert.deepEqual([...IMPORT.requireColumns(m)], []);
});

test('maps the 55-column English export and reports missing load', () => {
  const EN55 = ['Create Time','System State','Operation Mode','On/Off-grid','EMS operating status',
  'System Fault Word0','System Fault Word1','System Fault Word2','System Fault Word3','System Fault Word4',
  'System Alarm Word0','System Alarm Word1','System Alarm Word2','System Alarm Word3','System Alarm Word4',
  'PV Input Power(W)','PVMPPT Numble','PV1 Voltage(V)','PV1 Current(A)','PV2 Voltage(V)','PV2 Current(A)',
  'PV3 Voltage(V)','PV3 Current(A)','DCDC Module Read Address','Get Module Voltage(V)','Get Module Current(A)',
  'Get Module Current Limit(A)','Get Module DC Board Temp(C)','Get Module Input Phase Voltage (DC Input Voltage)(A)',
  'Get Module PFC0 Voltage (Positive Half Bus)(V)','Get Module PFC1 Voltage (Positive Half Bus) (High Byte)(V)',
  'Get Module PFC1 Voltage (Negative Half Bus)(V)','Get Module PFC2 Voltage (Negative Half Bus) (High Byte)(V)',
  'Get Module Panel (Ambient) Temp(C)','Get Module AC Phase A Voltage(V)','Get Module AC Phase B Voltage(V)',
  'Get Module AC Phase C Voltage(V)','Get Module PFC Board Temp(C)','Get Module Rated Output Power(W)',
  'Get Module Rated Output Current(A)','Read Current Alarm/Status','Read DIP Switch Address','Read Input Power(W)',
  'Read Current Set Altitude(M)','Read Current Module Input Mode','Read Node SerialNo Low Byte (ID)',
  'Read Node SerialNo High Byte (High)','Read DCDC Version','Read PFC Version','Total Battery Pack Voltage(V)',
  'Total Battery Pack Current(A)','Battery Pack SOC(%)','Battery Pack Maximum Allowed Charging Power(kW)',
  'Battery Pack Maximum Allowed Discharging Power(kW)','Battery State'];
  const m = IMPORT.mapColumns(EN55);
  assert.equal(m.pv, 15); assert.equal(m.soc, 51); assert.equal(m.battV, 49); assert.equal(m.battI, 50);
  assert.equal(m.load, -1); assert.equal(m.grid, -1); assert.equal(m.battP, -1);
  assert.deepEqual([...IMPORT.requireColumns(m)], ['load']);
});

test('AC-PV is matched before PV; kW units preserved', () => {
  const m = IMPORT.mapColumns(['Time','AC PV Power(kW)','PV Power(kW)','Load Power(kW)','SOC(%)']);
  assert.equal(m.acpv, 1); assert.equal(m.pv, 2); assert.equal(m.units.pv, 'kW'); assert.equal(m.units.acpv, 'kW');
});

test('CSV parser handles BOM, quoted commas and semicolons', () => {
  const a = IMPORT.parseCSV('﻿"创建时间","PV输入功率(W)"\n"2026-06-15 00:00:20",0\n');
  assert.deepEqual([...a.headers], ['创建时间','PV输入功率(W)']);
  assert.equal(a.rows[0][0], '2026-06-15 00:00:20');
  const b = IMPORT.parseCSV('a;b;c\n1;2;3\n');
  assert.deepEqual([...b.rows[0]], ['1','2','3']);
});

test('parseTable rejects missing required columns', () => {
  assert.throws(
    () => IMPORT.parseTable(['创建时间','PV输入功率(W)'], [['2026-06-15 00:00:20','0']]),
    (e) => e instanceof IMPORT.ImportError && e.code === 'MISSING_COLUMNS' &&
      e.missing.includes('load') && e.missing.includes('soc')
  );
});

test('findHeaderRow skips leading title lines', () => {
  const rows = [
    ['电站导出','','',''],
    ['创建时间','PV输入功率(W)','DCDC功率(W)','SOC(%)'],
    ['2026-06-15 00:00:20','0','24639.98','20'],
  ];
  assert.equal(IMPORT.findHeaderRow(rows), 1);
});

test('parseFile decodes GBK CSV', async () => {
  const b64 = 'tLS9qMqxvOQsUFbK5MjruabCyihXKSxEQ0RDuabCyihXKSxTT0MoJSkKMjAyNi0wNi0xNSAwMDowMDoyMCwwLDI0NjM5Ljk4LDIwCg==';
  const buf = Buffer.from(b64, 'base64');
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'x.csv');
  assert.equal(meta.sourceType, 'csv');
  assert.equal(records.length, 1);
  assert.equal(records[0].load, 24.63998);
});

test('parseTable parses times and numeric values', () => {
  const { records, meta } = IMPORT.parseTable(ZH33, [
    ['2026-06-15 00:00:20','Running','Off-grid','Running','--','--','--','--','--','--','--','--','--','--','v','v',
     '0','2','538.0','12.30','534.3','12.30','0.0','0.00','26235.91','768.2','20','33.48','s','24639.98','s','700','36'],
    ['2026/06/15 08:30:00','Running','Off-grid','Running','--','--','--','--','--','--','--','--','--','--','v','v',
     '82830','2','538.0','12.30','534.3','12.30','0.0','0.00','-79429.38','807.6','40','-100.35','s','0','s','700','0'],
  ]);
  assert.equal(records.length, 2);
  assert.ok(Math.abs(records[0].minute - 1/3) < 1e-9);
  assert.equal(records[0].pv, 0);
  assert.equal(records[0].load, 24.63998);
  assert.equal(records[0].battP, 26.23591);
  assert.equal(records[1].minute, 510);
  assert.equal(meta.offGrid, true);
  assert.equal(meta.hasAcpv, false);
});

import { readFileSync } from 'node:fs';
const BUF = readFileSync(new URL('./fixtures/jsth081.xlsx', import.meta.url));

test('readXlsx reads the JSTH sheet', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { headers, rows } = await IMPORT.readXlsx(ab);
  assert.equal(headers.length, 33);
  assert.equal(headers[0], '创建时间');
  assert.equal(headers[16], 'PV输入功率(W)');
  assert.equal(rows.length, 4074);
  assert.equal(rows[0][0], '2026-06-15 00:00:20 UTC+09:00');
  assert.equal(rows[1000][16], '12870');
});

test('parseXlsxXml handles inline and shared strings', () => {
  const xml = '<worksheet><sheetData><row r="1">' +
    '<c r="A1" t="inlineStr"><is><t>创建时间</t></is></c>' +
    '<c r="B1" t="s"><v>0</v></c><c r="C1"><v>42</v></c></row></sheetData></worksheet>';
  const rows = IMPORT.parseXlsxXml(xml, ['PV输入功率(W)']);
  assert.deepEqual([...rows[0]], ['创建时间', 'PV输入功率(W)', 42]);
});

test('detects discharge-positive battery data and resamples to 96 bins', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { sign, method } = IMPORT.detectBatterySign(records);
  assert.equal(sign, -1); assert.equal(method, 'power');
  const { dates, days } = IMPORT.buildDays(records, meta);
  assert.deepEqual([...dates], ['2026-06-15']);
  const d = days['2026-06-15'];
  assert.equal(d.pv.length, 96);
  assert.ok(Math.abs(d.pv[0] - 0) < 0.01);
  assert.ok(Math.abs(d.load[0] - 25.213) < 0.05);
  assert.ok(Math.abs(d.battP[0] - (-26.844)) < 0.05);
  assert.equal(d.socBefore[0], 20); assert.equal(d.socAfter[0], 17);
  assert.ok(Math.abs(d.pv[34] - 82.83) < 0.1);
  assert.ok(Math.abs(d.battP[34] - 79.43) < 0.1);
  assert.equal(d.socBefore[34], 40); assert.equal(d.socAfter[34], 50);
  assert.equal(d.hasGrid, false); assert.equal(d.hasAcpv, false);
});

test('detects charge-positive synthetic data', () => {
  const recs = [
    {date:'2026-01-01', minute:0, soc:50, battP:10, battV:800, battI:12.5},
    {date:'2026-01-01', minute:15, soc:55, battP:10, battV:800, battI:12.5},
    {date:'2026-01-01', minute:30, soc:60, battP:10, battV:800, battI:12.5},
  ];
  assert.equal(IMPORT.detectBatterySign(recs).sign, 1);
});

test('groups multiple days and interpolates a missing bin', () => {
  const base = {pv:0, acpv:0, grid:null, battP:null, battV:null, battI:null};
  const recs = [
    {...base, date:'2026-01-01', minute:0,  soc:50, load:10},
    {...base, date:'2026-01-01', minute:30, soc:48, load:10},
    {...base, date:'2026-01-02', minute:0,  soc:40, load:20},
  ];
  const { dates, days } = IMPORT.buildDays(recs, {offGrid:true, hasAcpv:false, hasBattVI:false});
  assert.deepEqual([...dates], ['2026-01-01','2026-01-02']);
  assert.equal(days['2026-01-01'].load.length, 96);
  assert.ok(Math.abs(days['2026-01-01'].load[1] - 10) < 1e-9);
  assert.equal(days['2026-01-02'].load[0], 20);
});

test('buildReplaySteps maps values and charge sign', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { days } = IMPORT.buildDays(records, meta);
  const cfg = {bat:{capacity:261}, pcsMax:125};
  const steps = IMPORT.buildReplaySteps(days['2026-06-15'], cfg);
  assert.equal(steps.length, 96);
  assert.ok(Math.abs(steps[0].bat - (-26.844)) < 0.05);
  assert.ok(Math.abs(steps[0].tm.load - 25.213) < 0.05);
  assert.equal(steps[0].grid, 0);
  assert.ok(Math.abs(steps[0].pcs - 25.213) < 0.05);
  assert.equal(steps[0].socBefore, 20); assert.equal(steps[0].socAfter, 17);
  assert.ok(Math.abs(steps[34].bat - 79.429) < 0.1);
  assert.equal(steps[34].tm.load, 0);
  assert.ok(Math.abs(steps[47].bat - (-2.303)) < 0.1);
  assert.ok(Math.abs(steps[47].tm.load - 14.567) < 0.1);
});

test('replayKpis uses nulls when no grid data', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { days } = IMPORT.buildDays(records, meta);
  const cfg = {bat:{capacity:261}, tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}};
  const steps = IMPORT.buildReplaySteps(days['2026-06-15'], cfg);
  const k = IMPORT.replayKpis(steps, cfg, meta);
  assert.ok(Math.abs(k.pv - 397.7) < 1.0);
  assert.ok(Math.abs(k.load - 377.0) < 1.0);
  assert.equal(k.netCost, null);
  assert.equal(k.selfCons, null);
  assert.equal(k.selfSuff, null);
  assert.ok(k.cycles > 0);
});

test('replayStory speaks zh and en', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { days } = IMPORT.buildDays(records, meta);
  const s = IMPORT.buildReplaySteps(days['2026-06-15'], {bat:{capacity:261}})[0];
  assert.match(IMPORT.replayStory(s, 'zh'), /实测回放/);
  assert.match(IMPORT.replayStory(s, 'en'), /Replay/);
});

test('xlsx and CSV exports produce the same replay', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const x = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { headers, rows } = await IMPORT.readXlsx(ab);
  const esc = v => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
  };
  const csv = [headers, ...rows].map(r => r.map(esc).join(',')).join('\n');
  const cbuf = Buffer.from(csv, 'utf8');
  const c = await IMPORT.parseFile(cbuf.buffer.slice(cbuf.byteOffset, cbuf.byteOffset + cbuf.byteLength), 'jsth081.csv');
  const dx = IMPORT.buildDays(x.records, x.meta);
  const dc = IMPORT.buildDays(c.records, c.meta);
  const a = dx.days['2026-06-15'], b = dc.days['2026-06-15'];
  assert.ok(Math.abs(a.battP[0] - b.battP[0]) < 1e-9);
  assert.ok(Math.abs(a.load[0] - b.load[0]) < 1e-9);
  assert.equal(a.socAfter[0], b.socAfter[0]);
  const sx = IMPORT.buildReplaySteps(a, {bat:{capacity:261}});
  const sc = IMPORT.buildReplaySteps(b, {bat:{capacity:261}});
  const kx = IMPORT.replayKpis(sx, {bat:{capacity:261},tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}}, x.meta);
  const kc = IMPORT.replayKpis(sc, {bat:{capacity:261},tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}}, c.meta);
  assert.ok(Math.abs(kx.pv - kc.pv) < 1e-9);
  assert.ok(Math.abs(kx.load - kc.load) < 1e-9);
});

test('parseTable reports a missing time column', () => {
  assert.throws(
    () => IMPORT.parseTable(['PV输入功率(W)','DCDC功率(W)','SOC(%)'], [['0','0','50']]),
    (e) => e instanceof IMPORT.ImportError && e.code === 'MISSING_COLUMNS' && e.missing.includes('time')
  );
});

test('replayKpis computes cost and ratios when grid data exists', () => {
  const steps = Array.from({length:96}, (_,i)=>({
    hour:i*0.25, tm:{pvdc:10,acpv:0,load:8}, bat:0, grid:2, gridImp:2, gridExp:0
  }));
  const k = IMPORT.replayKpis(steps, {bat:{capacity:261},tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}}, {hasGrid:true});
  assert.notEqual(k.netCost, null);
  assert.ok(k.netCost > 0);
  assert.equal(k.selfCons, 1);
  assert.ok(Math.abs(k.selfSuff - 0.75) < 1e-9);
});

test('all-null grid column is treated as off-grid', () => {
  const headers=['创建时间','PV输入功率(W)','DCDC功率(W)','SOC(%)','电网功率(W)'];
  const rows=[
    ['2026-01-01 00:00:00','10000','8000','50','--'],
    ['2026-01-01 00:15:00','10000','8000','50','--'],
    ['2026-01-01 00:30:00','10000','8000','50','--'],
    ['2026-01-01 00:45:00','10000','8000','50','--'],
  ];
  const p=IMPORT.parseTable(headers,rows);
  assert.equal(p.meta.offGrid,true);
  const {days}=IMPORT.buildDays(p.records,p.meta);
  const d=days['2026-01-01'];
  assert.equal(d.hasGrid,false);
  const steps=IMPORT.buildReplaySteps(d,{bat:{capacity:261}});
  const k=IMPORT.replayKpis(steps,{bat:{capacity:261},tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}},{hasGrid:d.hasGrid,offGrid:!d.hasGrid});
  assert.equal(k.netCost,null);
  assert.equal(k.selfCons,null);
});

test('maps documented English aliases Time and Output Power', () => {
  const m=IMPORT.mapColumns(['Time','PV Input Power(W)','Output Power(W)','SOC(%)']);
  assert.equal(m.time,0); assert.equal(m.load,2);
  assert.deepEqual([...IMPORT.requireColumns(m)],[]);
});

test('detects delimiter after a title row', async () => {
  const semi='电站导出\n创建时间;PV输入功率(W);DCDC功率(W);SOC(%)\n2026-01-01 00:00:00;0;8000;50\n';
  const tab='电站导出\n创建时间\tPV输入功率(W)\tDCDC功率(W)\tSOC(%)\n2026-01-01 00:00:00\t0\t8000\t50\n';
  for(const txt of [semi,tab]){
    const b=Buffer.from(txt,'utf8');
    const p=await IMPORT.parseFile(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'x.csv');
    assert.equal(p.records.length,1);
    assert.equal(p.records[0].load,8);
  }
});

test('sorts SOC samples chronologically within a bin', () => {
  const base={date:'2026-01-01',pv:0,load:0,acpv:0,grid:null,battP:null,battV:null,battI:null};
  const recs=[{...base,minute:10,soc:55},{...base,minute:0,soc:50}];
  const {days}=IMPORT.buildDays(recs,{offGrid:true,hasAcpv:false,hasBattVI:false});
  const d=days['2026-01-01'];
  assert.equal(d.socBefore[0],50); assert.equal(d.socAfter[0],55);
});
