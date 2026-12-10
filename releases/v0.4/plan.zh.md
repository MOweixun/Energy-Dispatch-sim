# V0.4 文件导入与实测回放 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `能量调度策略-交互式仿真-V0.4.html` 中增加"导入实测文件 + 96 点回放"，让演示页可与模拟场景并列播放 JSTH-081 / BF200-DC 的真实数据，且不改动 V0.3。

**Architecture:** 在 V0.3 副本上新增一个独立的 `<script id="import">` 模块，暴露纯函数 `globalThis.IMPORT`，负责 ZIP/xlsx/CSV 解析、表头映射、符号判定、15 分钟聚合、回放 step 与 KPI；UI 脚本只负责状态、导入控件和渲染分支。解析逻辑不依赖 DOM，可用 Node `node:test` + `vm` 直接测试。

**Tech Stack:** 原生 HTML/CSS/JS（无框架、无外部依赖）；浏览器 `DecompressionStream('deflate-raw')` + 正则 XML 提取；Node v26 `node:test`、`node:vm`。

**Spec:** `C:\Users\ven_l\Downloads\能量调度策略-仿真-V0.4-设计.md`

## Global Constraints

- 单文件、零外部依赖、离线可用；不得引入 SheetJS 等第三方库，不得新增网络请求。
- 保留 `能量调度策略-交互式仿真-V0.3.html` 与 `能量调度策略-仿真-V0.3-说明.md` 原样不动；所有修改只落在 V0.4 新文件。
- 版本号 V0.3 → V0.4；页面 `<title>`、页头版本、`app.ver`、页脚、说明文档标题同步。
- 功率单位 kW、电压 V、电流 A、SOC %；电池统一"充电为正"。
- 中英文文案必须同时补齐；新增 i18n key 写进 `I18N.zh` 和 `I18N.en`。
- 文件缺失电网时按离网（grid=0、隐藏电网节点、相关指标显示"—"）；缺失交流光伏时 acpv=0、隐藏 AC-PV 节点；不得把"没有数据"伪装成 0 元/0%。
- 不支持旧版 `.xls`；不支持宏；只读第一个工作表。
- 测试与 fixture 放在 `C:\Users\ven_l\tmp_analysis\energy-v04-tests\`，不放进 Downloads 交付目录；样本文件为不可信数据，只解析、不执行。
- 当前目录不是 git 仓库：不要 `git init`；每个任务以"测试通过 + 文件可打开"作为交付检查点。
- 目标浏览器：Chrome/Edge（支持 `DecompressionStream`）；不支持时给 CSV 提示，不崩溃。

## Review Focus

- **电池符号相反的另一种文件**：某些导出是"充电为正"，自动判定不得把符号翻错；用合成数据覆盖。
- **缺电网 / 缺交流光伏列**：必须隐藏节点、指标显示"—"，不能显示 0 元或 0% 自用率。
- **多天 / 非 00:00 起点 / 有缺箱**：日期分组、默认日期选择、插值不得把不同天数据混在一起。
- **CSV 变体**：GBK、BOM、分号/制表符、带引号逗号、前置标题行；不能解析成空表。
- **8 MB 级 xlsx 与浏览器兼容**：解析耗时、`DecompressionStream` 不可用、共享字符串/内联字符串两种单元格；要有明确提示且不白屏。

---

### Task 1: V0.4 脚手架 + 测试 harness + 基础工具

**Files:**
- Create: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`（复制 V0.3）
- Create: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\harness.mjs`
- Create: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`（新增 `<script id="import">`，放在 `<script id="ui">` 之前）

**Interfaces:**
- Produces: `IMPORT.normHeader(raw: string) -> string`（小写、去空白/下划线/连字符/括号内容，保留中文与字母数字）
- Produces: `IMPORT.toNumber(raw: any) -> number | null`（`'--'`、空串、非数字 → null；去千分位逗号；去首尾空格）
- Produces: test harness `loadImportModule(htmlPath) -> {IMPORT}`

- [ ] **Step 1: 复制 V0.3 为 V0.4、记录 V0.3 基线哈希，并只改文件头与标题**

```bash
mkdir -p "/c/Users/ven_l/tmp_analysis/energy-v04-tests"
sha256sum "/c/Users/ven_l/Downloads/能量调度策略-交互式仿真-V0.3.html" \
  > "/c/Users/ven_l/tmp_analysis/energy-v04-tests/v03.sha256"
cp "/c/Users/ven_l/Downloads/能量调度策略-交互式仿真-V0.3.html" \
   "/c/Users/ven_l/Downloads/能量调度策略-交互式仿真-V0.4.html"
```

把文件头注释、`<title>`、`app.ver` 文本中的 V0.3 改为 V0.4（其余版本标记在 Task 9 统一核对）。

- [ ] **Step 2: 写测试 harness（提取 import 脚本并在 vm 中执行）**

```js
// harness.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadImportModule(htmlPath) {
  const html = readFileSync(htmlPath, 'utf8');
  const m = html.match(/<script id="import">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('import script not found');
  const ctx = {
    console, TextDecoder, TextEncoder, DecompressionStream, Blob, Response,
    Uint8Array, Uint16Array, Uint32Array, DataView, ArrayBuffer, setTimeout,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(m[1], ctx);
  return { IMPORT: ctx.IMPORT };
}
```

- [ ] **Step 3: 写失败的测试**

```js
// import.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadImportModule } from './harness.mjs';

const HTML = 'C:/Users/ven_l/Downloads/能量调度策略-交互式仿真-V0.4.html';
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
```

- [ ] **Step 4: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，报 `import script not found` 或 `IMPORT.normHeader is not a function`。

- [ ] **Step 5: 在 V0.4 中加入 `<script id="import">` 与两个函数**

实现 `normHeader`：`String(raw).trim().toLowerCase().replace(/[（(][^）)]*[）)]/g,'')`，再删 `[\s_\-/]`。实现 `toNumber`：先 `String(raw).replace(/,/g,'').trim()`，空/`--`/`—`/`n/a` → null，`Number()` 后 `Number.isFinite` 才返回。

- [ ] **Step 6: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（2 tests）。

---

### Task 2: 表头映射、单位与必填列校验

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`（`<script id="import">`）
- Modify: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`

**Interfaces:**
- Produces: `IMPORT.mapColumns(headers: string[]) -> {time, pv, load, acpv, grid, battP, battV, battI, soc, units}`
  - 下标为 `number`；未找到为 `-1`；`units` 形如 `{pv:'W'|'kW', load:'W'|'kW', battP:'W'|'kW', battV:'V', battI:'A', soc:'%'}`
- Produces: `IMPORT.requireColumns(map) -> string[]`（缺失的规范列名：`time/pv/load/soc`）
- Consumes: `IMPORT.normHeader`, `IMPORT.toNumber`

- [ ] **Step 1: 写失败的测试（中文 33 列表头与英文 55 列表头）**

```js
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
  assert.deepEqual(IMPORT.requireColumns(m), []);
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
  assert.deepEqual(IMPORT.requireColumns(m), ['load']);
});

test('AC-PV is matched before PV; kW units preserved', () => {
  const m = IMPORT.mapColumns(['Time','AC PV Power(kW)','PV Power(kW)','Load Power(kW)','SOC(%)']);
  assert.equal(m.acpv, 1); assert.equal(m.pv, 2); assert.equal(m.units.pv, 'kW'); assert.equal(m.units.acpv, 'kW');
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，`mapColumns is not a function`。

- [ ] **Step 3: 实现 `mapColumns` 与 `requireColumns`**

按固定优先级逐列匹配（先 `acpv` 再 `pv`；先 `battV`/`battI`/`battP` 再普通功率）：
- time: `创建时间, createtime, 时间, datetime, date, time`
- acpv: `交流光伏功率, ac光伏功率, acpvpower, acpv`
- pv: `pv输入功率, 直流光伏功率, pv功率, 光伏功率, pvinputpower, pvpower, dcpvpower`
- load: `dcdc功率, 负载功率, 输出功率, loadpower, outputpower, dcload, dcdcoutput`
- grid: `电网功率, 并网功率, pcc功率, 购售电功率, gridpower, pccpower, meterpower`
- battP: `电池功率, batterypower, batpower`
- battV: `电池电压, batteryvoltage, totalbatterypackvoltage`
- battI: `电池电流, batterycurrent, totalbatterypackcurrent`
- soc: `soc, 电池soc, 荷电状态, batteriesoc, batterypacksoc`

单位从原始表头正则 `/[（(]\s*(kW|W|V|A|%)\s*[）)]/i` 提取；功率默认 `kW`，电压 `V`，电流 `A`，SOC `%`。匹配用 `normHeader` 后的相等或包含；命中第一列后不再重复分配同一列。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（5 tests）。

---

### Task 3: CSV 解析、表格校验与 `parseFile` 入口

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`
- Modify: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`

**Interfaces:**
- Produces: `IMPORT.parseCSV(text: string) -> {headers: string[], rows: any[][]}`（自动识别 `,` / `;` / `\t`；支持双引号转义与 BOM）
- Produces: `IMPORT.findHeaderRow(rows: any[][]) -> number`（前 12 行内按别名命中数打分；无命中取第一行 ≥3 个非空单元格）
- Produces: `IMPORT.parseTable(headers: string[], rows: any[][]) -> {records: Record[], meta}`
  - `Record = {date:string, minute:number, pv:number, load:number, acpv:number, grid:number|null, battP:number|null, battV:number|null, battI:number|null, soc:number}`
  - `meta = {rows:number, sourceType:'xlsx'|'csv', sheetName?:string, units, missing:string[], offGrid:boolean, hasAcpv:boolean, hasBattVI:boolean, rawSign:'unknown'}`
- Produces: `IMPORT.ImportError`（`Error` 子类，带 `code` 与 `missing`）
- Produces: `IMPORT.parseFile(buffer: ArrayBuffer, fileName: string) -> Promise<{fileName, records, meta}>`

- [ ] **Step 1: 写失败的测试**

```js
test('CSV parser handles BOM, quoted commas and semicolons', () => {
  const a = IMPORT.parseCSV('\uFEFF"创建时间","PV输入功率(W)"\n"2026-06-15 00:00:20",0\n');
  assert.deepEqual(a.headers, ['创建时间','PV输入功率(W)']);
  assert.equal(a.rows[0][0], '2026-06-15 00:00:20');
  const b = IMPORT.parseCSV('a;b;c\n1;2;3\n');
  assert.deepEqual(b.rows[0], ['1','2','3']);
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
  assert.equal(records[0].minute, 0);
  assert.equal(records[0].pv, 0);
  assert.equal(records[0].load, 24.63998);
  assert.equal(records[0].battP, 26.23591);
  assert.equal(records[1].minute, 510);
  assert.equal(meta.offGrid, true);
  assert.equal(meta.hasAcpv, false);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，`parseCSV is not a function`。

- [ ] **Step 3: 实现 CSV 与表格校验**

- `parseCSV`：状态机逐字符，`inQuotes` 时 `""` → `"`，分隔符按首行统计 `,`/`;`/`\t` 出现次数最多者；去掉 BOM；返回全部行，`headers` 暂取第一行。
- `findHeaderRow`：对前 12 行分别调 `mapColumns`，取命中列数最多且 ≥2 的行号；都没有则返回第一个非空单元格 ≥3 的行号；仍没有返回 0。
- `parseTable`：先 `mapColumns`；`requireColumns` 非空 → `throw new ImportError('MISSING_COLUMNS', missing)`。逐行：时间解析失败跳过；`toNumber` 为空跳过该字段；功率乘单位因子（W→0.001，kW→1）；`pv/load/soc` 缺失 → 跳过该行；`acpv` 缺失 → 0；`grid` 缺失 → null；`battP/battV/battI` 缺失 → null。`minute = h*60+m+s/60`；`date = 'YYYY-MM-DD'`。
- 时间解析支持 `YYYY-MM-DD HH:mm:ss`、`YYYY/MM/DD HH:mm:ss`、`YYYY-MM-DDTHH:mm:ss`、Excel 序列号（`n>20000 && n<80000` 时按 `1899-12-30` 起算）。
- `parseFile`：`PK\x03\x04` → 调 Task 4 的 `readXlsx`；否则 `TextDecoder('utf-8',{fatal:true})`，失败回退 `TextDecoder('gbk')`；再 `parseCSV` → `findHeaderRow`（取表头与其后所有行）→ `parseTable`。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（10 tests）。

---

### Task 4: xlsx 读取（ZIP + inflate + XML 提取）

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`
- Modify: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
- Create: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\fixtures\jsth081.xlsx`（复制样本，隔离目录）

**Interfaces:**
- Produces: `IMPORT.unzipEntry(buffer: ArrayBuffer, name: string) -> Promise<Uint8Array | null>`
- Produces: `IMPORT.parseXlsxXml(xml: string, shared: string[]) -> any[][]`（返回按列下标补齐的行数组）
- Produces: `IMPORT.readXlsx(buffer: ArrayBuffer) -> Promise<{headers:string[], rows:any[][], sheetName:string}>`

- [ ] **Step 1: 复制 fixture 并写失败测试**

```bash
mkdir -p "/c/Users/ven_l/tmp_analysis/energy-v04-tests/fixtures"
cp "/c/Users/ven_l/Downloads/JSTH-081 横浜町雲雀平第3太陽光発電所_20260623062212.csv" \
   "/c/Users/ven_l/tmp_analysis/energy-v04-tests/fixtures/jsth081.xlsx"
```

```js
import { readFileSync } from 'node:fs';
const BUF = readFileSync('C:/Users/ven_l/tmp_analysis/energy-v04-tests/fixtures/jsth081.xlsx');

test('readXlsx reads the JSTH sheet', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { headers, rows } = await IMPORT.readXlsx(ab);
  assert.equal(headers.length, 33);
  assert.equal(headers[0], '创建时间');
  assert.equal(headers[16], 'PV输入功率(W)');
  assert.equal(rows.length, 4074);
  assert.equal(rows[0][0], '2026-06-15 00:00:20 UTC+09:00');
  assert.equal(rows[1999][16], '12870');
});

test('parseXlsxXml handles inline and shared strings', () => {
  const xml = '<worksheet><sheetData><row r="1">' +
    '<c r="A1" t="inlineStr"><is><t>创建时间</t></is></c>' +
    '<c r="B1" t="s"><v>0</v></c><c r="C1"><v>42</v></c></row></sheetData></worksheet>';
  const rows = IMPORT.parseXlsxXml(xml, ['PV输入功率(W)']);
  assert.deepEqual(rows[0], ['创建时间', 'PV输入功率(W)', 42]);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，`readXlsx is not a function`。

- [ ] **Step 3: 实现 ZIP 与 XML 读取**

- ZIP：从尾部 65557 字节找 `0x06054b50`（EOCD），读中央目录偏移/条目数；逐条读 `0x02014b50`：压缩方法 +10、压缩大小 +20、文件名长度 +28、extra +30、comment +32、本地头偏移 +42；在本地头 `0x04034b50` 处按 `30+fnLen+extraLen` 取数据。方法 0 直接切片；方法 8 用 `new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()`。
- 先取 `xl/sharedStrings.xml`（没有则 `[]`）；工作表取 `xl/worksheets/sheet1.xml`，没有则第一个 `/^xl\/worksheets\/sheet\d+\.xml$/`。
- `parseXlsxXml`：`/<row\b[^>]*>([\s\S]*?)<\/row>/g`；单元格 `/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g`；`r="([A-Z]+)(\d+)"` 转列号；`t="inlineStr"` 取 `<is>...<t>`；`t="s"` 取 `<v>` 索引 shared；其余取 `<v>`，数字转 `Number`；XML 实体反转义（`&amp; &lt; &gt; &quot; &apos; &#x...; &#...;`）。缺列的行用 `undefined` 补齐到最大列数。
- 若 `DecompressionStream` 不存在 → `throw new ImportError('NO_DEFLATE')`。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（12 tests）；8 MB 文件解析应 < 3 秒。

---

### Task 5: 电池符号判定与 15 分钟聚合

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`
- Modify: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`

**Interfaces:**
- Produces: `IMPORT.detectBatterySign(records) -> {sign: 1|-1, method: 'power'|'vi'|'default'}`
- Produces: `IMPORT.buildDays(records, meta) -> {dates: string[], days: Days}`
  - `Days[date] = {pv[96], load[96], acpv[96], grid[96]|null, socBefore[96], socAfter[96], battP[96], battV[96]|null, battI[96]|null, hasGrid, hasAcpv, hasBattVI}`

- [ ] **Step 1: 写失败的测试**

```js
test('detects discharge-positive battery data and resamples to 96 bins', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { sign, method } = IMPORT.detectBatterySign(records);
  assert.equal(sign, -1); assert.equal(method, 'power');
  const { dates, days } = IMPORT.buildDays(records, meta);
  assert.deepEqual(dates, ['2026-06-15']);
  const d = days['2026-06-15'];
  assert.equal(d.pv.length, 96);
  assert.ok(Math.abs(d.pv[0] - 0) < 0.01);
  assert.ok(Math.abs(d.load[0] - 24.64) < 0.05);
  assert.ok(Math.abs(d.battP[0] - (-26.24)) < 0.05);
  assert.equal(d.socBefore[0], 20); assert.equal(d.socAfter[0], 18);
  assert.ok(Math.abs(d.pv[34] - 82.83) < 0.1);
  assert.ok(Math.abs(d.battP[34] - 79.43) < 0.1);
  assert.equal(d.socBefore[34], 40); assert.equal(d.socAfter[34], 50);
  assert.equal(d.hasGrid, false); assert.equal(d.hasAcpv, false);
});

test('detects charge-positive synthetic data', () => {
  const recs = [
    {date:'2026-01-01', minute:0, soc:50, battP:-10, battV:800, battI:-12.5},
    {date:'2026-01-01', minute:15, soc:55, battP:-10, battV:800, battI:-12.5},
    {date:'2026-01-01', minute:30, soc:60, battP:-10, battV:800, battI:-12.5},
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
  assert.deepEqual(dates, ['2026-01-01','2026-01-02']);
  assert.equal(days['2026-01-01'].load.length, 96);
  assert.ok(Math.abs(days['2026-01-01'].load[1] - 10) < 1e-9);
  assert.equal(days['2026-01-02'].load[0], 20);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，`detectBatterySign is not a function`。

- [ ] **Step 3: 实现符号判定与聚合**

- 符号：优先 `battP`；没有则 `battV*battI/1000` 且 `method='vi'`；都没有 → `sign=1, method='default'`。取相邻记录（间隔 ≤ 30 分钟、`|ΔSOC| ≥ 0.5`）计算 `Σ sign(power)*sign(ΔSOC)`；若得分 < 0 → `sign=-1`（放电为正，取反）。样本量 < 3 → 默认 +1。把 `battP`、`battI` 乘以 `sign`；`meta.rawSign = sign===-1?'discharge-positive':'charge-positive'`。
- 聚合：按 `date` 分组；每箱（`floor(minute/15)`，0–95）对 `pv/load/acpv/grid/battP/battV/battI` 取算术平均；SOC 取箱内最后一条为 `socAfter`、第一条为 `socBefore`。空箱对左右最近非空箱线性插值；首尾保持最近值；整天空箱的日期丢弃。`acpv` 全为 0 时 `hasAcpv=false`；`grid` 为 null 时 `hasGrid=false`，数组填 0 但保留 `hasGrid` 标志；`battV/battI` 全为 null 时 `hasBattVI=false`。
- 日期排序用字符串 `YYYY-MM-DD` 升序。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（15 tests）。

---

### Task 6: 回放 step、KPI 与回放文案

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`
- Modify: `C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`

**Interfaces:**
- Produces: `IMPORT.buildReplaySteps(day, cfg) -> Step[]`（96 个，字段与 `E.runDay` 的 step 兼容）
- Produces: `IMPORT.replayKpis(steps, cfg, meta) -> Kpi`（`netCost/selfCons/selfSuff` 在无电网时为 `null`）
- Produces: `IMPORT.replayStory(step, lang) -> string`
- Produces: `IMPORT.priceAt(hour, tariff) -> number`（复制 `E.priceAt` 的分段：23–7 谷、8–11/17–21 峰、其余平）

- [ ] **Step 1: 写失败的测试**

```js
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
  assert.ok(Math.abs(steps[34].bat - 79.43) < 0.1);
  assert.equal(steps[34].tm.load, 0);
  assert.ok(Math.abs(steps[47].bat - (-2.30)) < 0.1);
  assert.ok(Math.abs(steps[47].tm.load - 14.57) < 0.1);
});

test('replayKpis uses nulls when no grid data', async () => {
  const ab = BUF.buffer.slice(BUF.byteOffset, BUF.byteOffset + BUF.byteLength);
  const { records, meta } = await IMPORT.parseFile(ab, 'jsth081.xlsx');
  const { days } = IMPORT.buildDays(records, meta);
  const cfg = {bat:{capacity:261}, tariff:{peak:1.2,flat:0.7,valley:0.3,feedin:0.4}};
  const steps = IMPORT.buildReplaySteps(days['2026-06-15'], cfg);
  const k = IMPORT.replayKpis(steps, cfg, meta);
  assert.ok(Math.abs(k.pv - 397.7) < 1.0);
  assert.ok(Math.abs(k.load - 376.8) < 1.0);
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: FAIL，`buildReplaySteps is not a function`。

- [ ] **Step 3: 实现 step 与 KPI**

`buildReplaySteps` 每个 bin 生成：
```js
{i, hour:i*0.25,
 tm:{hour:i*0.25, pvdc:day.pv[i], acpv:day.acpv[i], load:day.load[i], soc:day.socBefore[i]},
 bat:day.battP[i], grid:day.hasGrid?day.grid[i]:0,
 gridImp:Math.max(0,day.hasGrid?day.grid[i]:0), gridExp:Math.max(0,-(day.hasGrid?day.grid[i]:0)),
 pvUsed:day.pv[i], acUsed:day.acpv[i], pcs:day.load[i], derated:0, curtailed:0,
 genUsed:0, genChg:0, genOn:false, socBefore:day.socBefore[i], socAfter:day.socAfter[i],
 batTarget:day.battP[i], battV:day.hasBattVI?day.battV[i]:null,
 battI:day.hasBattVI?day.battI[i]:null, warnings:[], smode:'replay', slot:null}
```
KPI：`pv/load/imp/exp/chg/dis/curt=0/gen=0/fuel=0` 按 0.25 h 积分；`netCost = hasGrid ? cost-rev : null`；`selfCons = hasGrid && avail>0 ? clamp((pv-exp)/avail,0,1) : null`；`selfSuff = hasGrid && load>0 ? clamp((load-imp)/load,0,1) : null`；`cycles = dis/capacity`；`maxImp/maxExp` 取实际；`warn={}`。电价用 `IMPORT.priceAt`（复制 `E.priceAt` 的分段规则：23–7 谷、8–11/17–21 峰、其余平）。

`replayStory`：`zh` 返回 `实测回放：PV x kW · 负载 y kW · 电池充/放 z kW · SOC s%`（有电网再追加 ` · 电网 ±w kW`）；`en` 返回 `Replay: PV x kW · load y kW · battery charge/discharge z kW · SOC s%`。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: PASS（18 tests）。

---

### Task 7: 导入 UI、状态与切换

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`（HTML 场景行之后、CSS、UI 脚本）

**Interfaces:**
- Consumes: `IMPORT.parseFile`
- Produces: `S.dataSource: 'sim'|'file'`、`S.imported: Parsed|null`
- Produces: `isReplay() -> boolean`、`applyParsed(parsed)`、`exitReplay()`、`setImportStatus(kind, key, ...args)`

- [ ] **Step 1: 在场景行后加入数据源行**

```html
<div class="scenario-row" id="dataSourceRow">
  <span class="lab" data-i18n="data.title">数据来源</span>
  <button class="chipbtn" id="btnImport" data-i18n="data.import">导入实测文件…</button>
  <button class="chipbtn" id="btnImported" hidden></button>
  <select id="importDate" class="selsm" hidden></select>
  <button class="chipbtn" id="btnClearImport" hidden data-i18n="data.clear">清除</button>
  <input type="file" id="importInput" accept=".csv,.xlsx,.xlsm,.tsv" hidden>
  <span class="sub" id="importStatus"></span>
</div>
```

- [ ] **Step 2: 加状态与函数**

`S` 增加 `dataSource:'sim', imported:null`。`isReplay()` 返回 `S.dataSource==='file' && !!S.imported`。`applyParsed(parsed)`：`S.imported=parsed; S.dataSource='file'; S.imported.date = parsed.dates[0]（或样本最多的日期）; recompute(); syncConfigInputs();`。`exitReplay()`：`S.dataSource='sim'; recompute(); syncConfigInputs();`。`setImportStatus(kind, key, ...args)` 写 `#importStatus` 的 `textContent`，`kind='err'` 加红色 class。

- [ ] **Step 3: 绑定事件**

- `#btnImport` → `#importInput.click()`。
- `#importInput.change`：读 `file.arrayBuffer()`；状态"解析中…"；`await IMPORT.parseFile(buf, file.name)`；`applyParsed`；成功状态"实测：N 条 · 96 点 · 离网/并网 · 缺交流光伏"；失败按 `e.code` 显示 `data.err.*` 与 `e.missing.join(', ')`；清空 input.value 以允许重复选同一文件。
- `#btnImported` → `S.dataSource='file'; recompute(); syncConfigInputs();`。
- `#importDate.change` → `S.imported.date=value; recompute();`。
- `#btnClearImport` → `S.imported=null; exitReplay();`。
- 场景按钮点击（`[data-preset]`）与案例按钮：先 `S.dataSource='sim'`，再走原逻辑。
- 策略卡点击（`#strategyCards`）：`if(isReplay()) { setImportStatus('err','data.strategyDisabled'); return; }`。

- [ ] **Step 4: `recompute()` 分支与渲染入口**

```js
function recompute(){
  stopPlay();
  if(isReplay()){
    const day=S.imported.days[S.imported.date];
    S.profile=null;
    S.steps=IMPORT.buildReplaySteps(day, S.cfg);
    S.kpis=IMPORT.replayKpis(S.steps, S.cfg, S.imported.meta);
    S.baseKpis=S.kpis;
  }else{
    S.profile=E.makeProfile(S.cfg.profilePreset,S.cfg);
    S.steps=E.runDay(S.cfg,S.profile);
    S.kpis=E.computeKpis(S.steps,S.cfg);
    S.baseKpis=E.computeKpis(S.steps,Object.assign({},S.cfg,{strategy:'sc'}));
  }
  ...现有渲染调用...
}
```

`renderScenarioButtons`：回放时所有 `[data-preset]` 取消 `on`；`#btnImported` 显示文件名并加 `on`；`#importDate` 多天时显示并填充日期；`#btnClearImport` 显示；`#scenarioHint` 显示"实测回放 · 日期"。

- [ ] **Step 5: 浏览器手动验证**

打开 V0.4 → 点"导入实测文件…"选 `fixtures/jsth081.xlsx` → 状态显示 `4074 条 · 96 点 · 离网 · 缺交流光伏/缺电网`；场景按钮全部取消选中；"实测：jsth081.xlsx"高亮；控制台无报错；点"工商业晴天"恢复模拟；点"实测"chip 回到回放。

---

### Task 8: 曲线、当前时刻、拓扑、账本与 i18n

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`

**Interfaces:**
- Consumes: `isReplay()`, `S.imported.meta`, `IMPORT.replayStory`
- Produces: 无新接口；渲染分支

- [ ] **Step 1: `renderKpis` 回放分支**

回放时：
- Hero 净电费：有电网 → 正常 `fmt(k.netCost)`；无电网 → `—`，`oh-delta` 隐藏（`style.display='none'`）。
- 中间统计：无电网显示"离网" + `—`；有电网显示最大购电。
- 自用率：`k.selfCons==null` → `—`。
- 账本项：`k.imp/k.exp` 无电网显示 `—`（不要 0 kWh）；其余用实测。
- `chartSub`：`实测回放 · <日期> · 离网/并网`。

- [ ] **Step 2: 曲线与 SOC**

- `buildChart`：回放时跳过 `tm.pvdc+tm.acpv` 虚线（`可发`），只画 `pvUsed+acUsed` 实线；电网线保留 0；图例"可发"span 加 `legend-avail` 类，`document.body.classList.toggle('replay', isReplay())`，CSS `.replay .legend-avail{display:none}`。
- `buildSocChart`：回放时跳过 `socMax/socMin` 策略线。
- `updateCursor`：不变（`s.grid=0`、`s.bat` 实测）。

- [ ] **Step 3: `renderNow` 与能量流拓扑**

- `renderNow`：回放时 `nowStory = IMPORT.replayStory(s, LANG)`；`fPcs` 值 `fmt(s.pcs)`，副文字 `data.dcdcOut`；`fLoad` 副文字 `data.dcLoad`；`fBat` 正常（充/放）；`fGrid` 无电网 → `0.0 kW / 离网`，有电网 → 实测购/售；`fAcpv` 无交流光伏 → 禁用。
- `renderTopology`：回放时
  - `#d_n_pcs .ntitle` = `DCDC`；`#d_n_pcs .nval` = `DCDC 输出 x kW`；
  - `#d_n_load .ntitle` = `DC LOAD`；
  - 无电网：隐藏 `#d_n_grid`、`#d_e_grid_a`、`#d_e_grid_b`、`#d_meterRing`、`#d_meter_v`、`#d_meter_s`；
  - 有电网：显示并填实测值；
  - 无交流光伏：隐藏 `#d_n_acpv`、`#d_n_acpv_opt`、`#d_e_acpv`、`#d_l_acpv`；
  - 电池卡 `.nline` = `SOC x% · <V> V · <A> A`（`hasBattVI` 为真时；电流已是充电为正）。
  - 退出回放时恢复原标签/显示（`renderTopology` 的模拟分支已有逻辑，重置 `textContent` 与 `style.display=''`）。

- [ ] **Step 4: i18n 键（zh/en 各一份）**

至少包含：`data.title`、`data.import`、`data.clear`、`data.parsing`、`data.active`、`data.rows`、`data.offgrid`、`data.ongrid`、`data.noAcpv`、`data.noGrid`、`data.date`、`data.strategyDisabled`、`data.err.empty`、`data.err.header`、`data.err.time`、`data.err.missing`、`data.err.deflate`、`data.dcdcOut`、`data.dcLoad`、`data.replay`、`data.engExit`、`replay.story`（若不用函数）、`chart.replaySub`。

- [ ] **Step 5: 浏览器手动核对四个时刻**

00:00 → PV 0、负载 25.2、电池 −26.8 kW（放电）、SOC 20%→17%、电网隐藏；08:44 → PV 82.8、负载 0、电池 +79.4 kW（充电）、SOC 40%→50%；11:59 → PV 12.8、负载 14.6、电池 −2.3 kW、SOC 99%→98%；19:14 → PV 0、负载 26.1、电池 −27.8 kW、SOC 80%→77%。中英文切换后文案与数字格式正常。

---

### Task 9: 工程视图退出、版本号与说明文档

**Files:**
- Modify: `C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html`
- Create: `C:\Users\ven_l\Downloads\能量调度策略-仿真-V0.4-说明.md`（复制 V0.3 说明后增补）

- [ ] **Step 1: 工程视图自动退出回放**

`showView('eng')` 或 `#tabEng.onclick`：若 `isReplay()` → `S.dataSource='sim'; recompute(); syncConfigInputs(); setImportStatus('ok','data.engExit');` 再切视图。实测数据保留，演示页可再点"实测"chip 进入。

- [ ] **Step 2: 版本标记统一**

全文搜索 `V0.3`，把仅属于本文件的版本标记改为 `V0.4`：文件头注释、`<title>`、`app.ver`、`footer.sub`、`note.assume` 标题与"V0.3 参数"改为"V0.4 参数"，并在 `note.assume` 末尾加一句"导入实测文件按回放处理，不参与策略推演；15 分钟聚合；缺列跳过"。不要改 V0.3 文件。

- [ ] **Step 3: 写 V0.4 说明文档**

复制 V0.3 说明为 V0.4 说明；标题改 V0.4；头部加 `**V0.4 变更**：新增实测文件导入与回放...`；新增章节：
- 支持的格式与列名（33 列 JSTH / 55 列英文别名）；
- 20 秒 → 15 分钟聚合规则；
- 电池符号自动判定；
- 缺电网/交流光伏/电池电压电流的处理；
- 回放与策略、工程视图的关系；
- 已知限制（不支持 .xls、单工作表、无物理约束校验、离网指标显示"—"）；
- 验收四个时刻与全天能量值。

- [ ] **Step 4: 最终验收**

Run: `node --test C:\Users\ven_l\tmp_analysis\energy-v04-tests\import.test.mjs`
Expected: 全部 PASS（25 tests：18 计划内 + xlsx/CSV 等价、缺时间列、有电网 KPI、全空电网、Time/Output Power 别名、标题行分隔符、SOC 时序排序）。

手动：
- 导入样本 → 四个时刻数值与设计文档一致；全天 PV ≈ 397.7 kWh、负载 ≈ 376.8 kWh；净电费"—"；
- 切模拟场景 → 策略卡片恢复、曲线恢复；切工程视图 → 自动回模拟并提示；
- 导入 CSV 版本（同表头）→ 结果与 xlsx 一致；
- 导入缺时间列文件 → 明确报错且不改变当前数据源；
- 中英文切换、刷新页面（导入状态不持久，属预期）均正常；
- V0.3 文件哈希未变：实现前后各跑一次 `sha256sum` 对比。

- [ ] **Step 5: 交付清单**

```
C:\Users\ven_l\Downloads\能量调度策略-交互式仿真-V0.4.html
C:\Users\ven_l\Downloads\能量调度策略-仿真-V0.4-说明.md
C:\Users\ven_l\Downloads\能量调度策略-仿真-V0.4-设计.md
C:\Users\ven_l\Downloads\能量调度策略-仿真-V0.4-实现计划.md
```

测试与 fixture 留在 `C:\Users\ven_l\tmp_analysis\energy-v04-tests\`，不随交付。
