# Energy-Dispatch-sim

Dyness 光伏储能 · 能量调度策略交互式仿真。单文件 HTML、零外部依赖、离线可用，支持中英文切换和实测文件回放。

**当前版本：V0.4 — 实测文件导入与回放**

## 在线演示

- 本地：直接双击根目录 `index.html`，或用浏览器打开。
- GitHub Pages（可选）：仓库 Settings → Pages → Source 选 `main` / `(root)`，之后访问  
  `https://moweixun.github.io/Energy-Dispatch-sim/`

## 快速开始

1. 打开 `index.html`（V0.4）。
2. 在"数据来源"一行点 **导入实测文件…**，选择 `.xlsx` / `.xlsm` / `.csv` / `.tsv`。
3. 导入后演示播放文件里的实测曲线、SOC、能量流和账本；点任意模拟场景或切到"工程"视图即退出回放。
4. 没有数据文件时，直接用晴天/阴天/周末/削峰案例等模拟场景体验策略演示。

支持的列名、单位、15 分钟聚合和缺列处理见 [docs/data-formats.zh.md](docs/data-formats.zh.md)。

## 版本

| 版本 | 日期 | 说明 |
|---|---|---|
| [v0.4](releases/v0.4/) | 2026-12-09 | 实测文件导入与 96 点回放；设备/策略演示保持可用 |
| [v0.3](releases/v0.3/) | 2026-12-08 | 设备类型选择：单机 DH261F / DH261Y、并机占位 |
| [v0.2](releases/v0.2/) | 2026-12-07 | 削峰填谷案例 60/14 与分配优先级说明 |
| [v0.1](releases/v0.1/) | 2026-12-04 | 24h 时间序列、四种主模式、防逆流/变压器约束 |

每个版本自包含：`app.html`、`notes.zh.md`，V0.4 起附 `design.zh.md` 和 `plan.zh.md`。历史版本只读归档，不再修改。

## 目录

```text
index.html              当前版本入口（V0.4）
releases/vX.Y/          历史版本（自包含，只读）
docs/                   跨版本规范：文件管理、架构、数据格式
tests/                  解析/聚合/KPI 单元测试 + 无头 Edge UI 测试
assets/screenshots/     截图（可选）
```

详细规范见 [docs/file-management.md](docs/file-management.md)。

## 测试

```bash
# 单元测试（需要 Node 18+）
node --test tests/import.test.mjs

# 无头 Edge UI 测试（需要 Edge；可用 EDGE_PATH 指定路径）
node tests/ui-test.mjs
node tests/ui-grid-test.mjs
```

实测样本 `tests/fixtures/jsth081.xlsx` 不入库，运行 UI 测试前请放到该路径；`grid.csv` / `grid-null.csv` 是合成测试数据，已入库。详见 [tests/README.md](tests/README.md)。

## 数据与隐私

实测导出文件（xlsx/csv）只放在本地 `tests/fixtures/` 或 `data/`，不提交到 Git；仓库只保存代码、文档和合成测试数据。

## 许可

许可证待定。当前仓库未附 LICENSE，默认保留所有权利；如需开源请先确认公司/项目要求。
