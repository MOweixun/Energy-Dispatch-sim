# 测试

## 目录

- `import.test.mjs`：解析、表头映射、GBK/BOM/分隔符、电池符号、15 分钟聚合、回放 KPI、xlsx↔CSV 等价。
- `harness.mjs`：从 `releases/v0.4/app.html` 抽出 `<script id="import">`，在 Node `vm` 里执行。
- `ui-test.mjs`：无头 Edge 导入真实样本，核对 4 个时刻、拓扑标签、场景切换、工程视图退出、中英文切换。
- `ui-grid-test.mjs`：合成并网文件 + 全空电网列，核对电网节点、购电、离网处理。
- `fixtures/`：测试数据。

## Fixtures

- `jsth081.xlsx`：真实站点样本，**不入库**。运行 `ui-test.mjs` 前放到 `tests/fixtures/jsth081.xlsx`。
- `grid.csv` / `grid-null.csv`：合成数据，已入库。

## 运行

```bash
# 单元测试（Node 18+）
node --test tests/import.test.mjs

# UI 测试（Windows + Edge）
node tests/ui-test.mjs
node tests/ui-grid-test.mjs
```

- Edge 默认路径：`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`；不同路径用 `EDGE_PATH` 覆盖。
- UI 测试会启动无头 Edge，使用系统临时目录作为 profile，端口 9333/9334；跑完会自动结束进程。
- 预期：单元测试 25/25 通过；两个 UI 测试输出 `UI TEST PASSED` / `GRID UI TEST PASSED`，控制台无报错。

## 注意

- `tests/fixtures/*.xlsx` 被 `.gitignore` 忽略，避免把站点实测数据提交到公开仓库。
- 测试引用的是 `../releases/v0.4/app.html`，不要改成 Downloads 的绝对路径。
