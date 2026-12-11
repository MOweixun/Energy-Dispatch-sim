# Energy-Dispatch-sim 文件管理说明（建议稿）

- 目的：让"当前版本、历史版本、文档、测试、原始数据"各自有固定位置，后续 V0.5、V0.6 直接照这个结构加，不再堆在 Downloads。
- 适用：`MOweixun/Energy-Dispatch-sim` 仓库，以及本地工作目录。

## 1. 分类原则

1. **按用途分，不按文件后缀分**：`releases/` 放产物，`docs/` 放跨版本说明，`tests/` 放测试，`data/` 放原始数据。
2. **当前版本与历史版本分离**：根目录 `index.html` 永远是"当前版本"入口；每个历史版本在 `releases/vX.Y/` 下只读归档，不再修改。
3. **一个版本一个自包含目录**：该版本的 HTML、说明、设计、计划都放在同一个 `releases/vX.Y/` 里，找资料不用跨目录。
4. **文档跟着版本走**：用户说明、设计、计划放在对应版本目录；跨版本的架构、数据口径、文件管理规范放 `docs/`。
5. **原始数据不进 Git**：实测 xlsx/csv、fixture、导出文件只放本地，仓库里只放代码、文档和测试脚本。
6. **路径用 ASCII**：目录和文件名用小写英文 + 短横线，避免空格和中文路径；中文内容保留在文件正文里。这样 GitHub 链接、命令行、跨平台都稳定。
7. **版本号只用 `v0.4` 这种形式**：目录、文件名、CHANGELOG 一致；0.9 之后是 v1.0，不出现 v0.10。

## 2. 仓库目录树

```text
Energy-Dispatch-sim/
├─ README.md                     # 项目简介、在线打开、快速开始、目录导航
├─ CHANGELOG.md                  # 版本索引：日期 + 版本 + 变更摘要
├─ index.html                    # 当前版本入口（V0.4 的副本，GitHub Pages 用）
├─ releases/
│  ├─ v0.4/
│  │  ├─ app.html                # V0.4 交互式仿真（单文件）
│  │  ├─ notes.zh.md             # V0.4 用户说明
│  │  ├─ design.zh.md            # V0.4 设计文档
│  │  └─ plan.zh.md              # V0.4 实现计划
│  ├─ v0.3/
│  │  ├─ app.html
│  │  └─ notes.zh.md
│  ├─ v0.2/
│  │  ├─ app.html
│  │  └─ notes.zh.md
│  └─ v0.1/
│     ├─ app.html
│     └─ notes.zh.md
├─ docs/
│  ├─ file-management.md         # 本文件管理规范
│  ├─ architecture.zh.md         # 跨版本架构 / 策略语义 / 数据口径（可选，后续补）
│  └─ data-formats.zh.md         # 支持的文件格式与列名（可选，后续补）
├─ tests/
│  ├─ README.md                  # 如何跑测试、fixture 放哪里
│  ├─ import.test.mjs            # 解析/聚合/KPI 单元测试
│  ├─ harness.mjs                # 从 HTML 提取 import 脚本的测试 harness
│  ├─ ui-test.mjs                # 无头 Edge 导入/回放测试
│  ├─ ui-grid-test.mjs           # 并网 + 全空电网列测试
│  └─ fixtures/                  # 仅本地：实测样本（.gitignore）
├─ assets/
│  └─ screenshots/               # README / 说明用截图（可选）
├─ .gitignore
└─ LICENSE                       # MIT（2026 MOweixun）
```

## 3. 各目录职责

| 目录/文件 | 放什么 | 不放什么 |
|---|---|---|
| `index.html` | 当前版本 HTML，和 `releases/v0.4/app.html` 内容一致 | 旧版本、草稿 |
| `releases/vX.Y/` | 该版本 HTML、说明、设计、计划 | 跨版本通用文档、原始数据 |
| `docs/` | 跨版本规范、架构、数据格式、文件管理 | 某一版的具体说明 |
| `tests/` | 测试脚本、harness、fixture 说明 | 实测数据本体 |
| `tests/fixtures/` | 本地样本（不入库） | 任何要提交的文件 |
| `assets/` | 截图、图标 | 运行产物 |
| `data/`（本地） | 实测导出、临时文件 | 任何代码 |

## 4. 命名规范

- 版本目录：`v0.4`、`v0.5`、`v1.0`。
- 产物统一叫 `app.html`，版本体现在目录上，不再重复写 `-V0.4`。
- 文档：
  - `notes.zh.md`：给用户看的说明；
  - `design.zh.md`：设计与取舍；
  - `plan.zh.md`：实现计划；
  - 以后需要英文版再加 `notes.en.md`，不改中文文件名。
- 通用文档：小写短横线，如 `file-management.md`、`data-formats.zh.md`。
- CHANGELOG 条目：`## v0.4 — 2026-12-09`，下面 3–6 条变更摘要。
- 提交信息：`release: v0.4 import & replay`、`docs: add file management guide`、`fix: all-null grid treated as off-grid`。

## 5. 版本发布流程

1. 在本地工作目录做新版本（例如 V0.5），测试通过。
2. 新建 `releases/v0.5/`，放入 `app.html`、`notes.zh.md`、`design.zh.md`、`plan.zh.md`。
3. 用 V0.5 的 `app.html` 覆盖根目录 `index.html`。
4. 更新 `CHANGELOG.md` 和 `README.md` 的"当前版本"。
5. 提交：`release: v0.5 ...`，打 tag `v0.5`（可选，但推荐）。
6. **不再修改** `releases/v0.4/` 及更早目录；发现问题只在新版本修。
7. 用新的 `index.html` 覆盖桌面最新版本副本：`C:\Users\ven_l\Desktop\能量调度策略-交互式仿真-最新版本.html`。

## 6. 进 / 不进 Git

**进 Git：**
- HTML、Markdown、测试脚本、`.gitignore`、README、CHANGELOG。
- 小体积截图（建议 < 1 MB/张）。

**不进 Git（`.gitignore`）：**
- `tests/fixtures/*.xlsx` / `*.xlsm`（实测样本，含站点数据）。
- `data/`（本地导出、临时文件）。
- `node_modules/`、Edge/Chrome 临时 profile、日志。
- 大文件（> 50 MB）和所有 `*.xlsx` / `*.xlsm` 实测数据。
- 合成测试数据 `tests/fixtures/grid.csv`、`grid-null.csv` **入库**。

`.gitignore` 内容：

```gitignore
# local measured data / fixtures
data/
tests/fixtures/*.xlsx
tests/fixtures/*.xlsm

# local tooling
node_modules/
tests/.edge-profile*/
*.log
```

## 7. 迁移对照（已完成）

| 迁移前（Downloads） | 仓库位置 |
|---|---|
| `能量调度策略-交互式仿真-V0.4.html` | `releases/v0.4/app.html` + 覆盖根 `index.html` |
| `能量调度策略-仿真-V0.4-说明.md` | `releases/v0.4/notes.zh.md` |
| `能量调度策略-仿真-V0.4-设计.md` | `releases/v0.4/design.zh.md` |
| `能量调度策略-仿真-V0.4-实现计划.md` | `releases/v0.4/plan.zh.md` |
| `能量调度策略-交互式仿真-V0.3.html` | `releases/v0.3/app.html` |
| `能量调度策略-仿真-V0.3-说明.md` | `releases/v0.3/notes.zh.md` |
| V0.2 / V0.1 的 HTML 与说明 | `releases/v0.2/`、`releases/v0.1/` |
| `tmp_analysis/energy-v04-tests/*` | `tests/`（fixtures 留在本地） |
| `JSTH-081 ...csv`（实测数据） | 不进入仓库；本地放 `tests/fixtures/` 或 `data/` |

## 8. GitHub Pages（已启用）

- 在线地址：https://moweixun.github.io/Energy-Dispatch-sim/
- Source：`main` / `(root)`；根目录 `index.html` 即在线演示入口，历史版本通过 `releases/vX.Y/app.html` 访问。
- 不需要额外构建步骤；每次推送到 `main` 后自动重新构建（约 1 分钟）。

## 9. README 结构建议

```markdown
# Energy Dispatch Sim
一句话简介 + 当前版本 V0.4
## 在线演示
GitHub Pages 链接 / 本地打开 index.html
## 快速开始
点击"导入实测文件…"，支持 xlsx/csv；字段说明链接
## 版本
| 版本 | 日期 | 说明 |
| v0.4 | 2026-12-09 | 实测文件导入与回放 |
| v0.3 | 2026-12-08 | 设备类型 … |
## 目录
releases/ 历史版本 · docs/ 规范 · tests/ 测试
## 数据与隐私
实测数据不入库；fixtures 仅本地
```

## 10. 本地工作目录（已采用）

```text
D:\MoWeixun\Projects\Energy-Dispatch-sim\
├─ repo\        # git 仓库（MOweixun/Energy-Dispatch-sim）
├─ work\        # 下一版草稿（未发布）
├─ data\        # 实测导出文件（不进 Git）
│  └─ raw\      # 原始导出
└─ archive\     # 旧导出、临时压缩包
```

仓库结构不受本地目录影响；发布时只把整理好的文件复制进 `repo/`。

## 11. 桌面最新版本（固定规则）

- 桌面固定保留一份当前版本：`C:\Users\ven_l\Desktop\能量调度策略-交互式仿真-最新版本.html`。
- **每次发版后**，用新的 `index.html` 覆盖这份桌面文件；不要在桌面放历史版本。
- 桌面文件只是查看副本，不是源文件；源文件始终是 `repo/index.html` 和 `repo/releases/vX.Y/app.html`。

## 12. 已确认的做法

1. 采用"根 `index.html` + `releases/vX.Y/`"结构。
2. 历史版本全部收录：V0.1–V0.4。
3. 测试脚本随仓库发布；实测 xlsx fixture 不入库，合成 `grid.csv` / `grid-null.csv` 入库。
4. `LICENSE` 已补：MIT（2026 MOweixun）。
5. 桌面固定放最新版本副本，发版时覆盖。
