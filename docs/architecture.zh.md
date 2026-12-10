# 架构说明（V0.4）

## 形态

单文件 HTML，零外部依赖、离线可用。文件内按职责分成三个 `<script>`：

| 脚本 | 职责 | 是否依赖 DOM |
|---|---|---|
| `engine` | 策略求解、24h 逐时 SOC 积分、KPI | 否 |
| `import` | 文件解析、表头映射、符号判定、15 分钟聚合、回放 step/KPI | 否（仅用 Blob/Response 解压） |
| `ui` | 状态、事件绑定、曲线/拓扑/账本渲染、中英文 | 是 |

`import` 暴露 `globalThis.IMPORT`，所以可以在 Node 的 `vm` 里单独测试；`tests/harness.mjs` 就是从 HTML 里抽出这段脚本执行的。

## 两条数据路径

```text
模拟场景：
  S.cfg ──makeProfile()──> profile{pv,acpv,load}
        ──runDay()──────> steps[96] ──computeKpis()──> kpis
        ──> buildChart / buildSocChart / renderNow / renderTopology

实测回放：
  File ──parseFile()──> {records, meta}
       ──buildDays()─> {dates, days{..., hasGrid, hasAcpv}}
       ──buildReplaySteps(day,cfg)──> steps[96] ──replayKpis()──> kpis
       ──> 同一套渲染函数
```

回放 step 尽量复用模拟 step 的字段：`tm.pvdc / tm.acpv / tm.load / tm.soc / bat / grid / gridImp / gridExp / pvUsed / acUsed / pcs / socBefore / socAfter`。因此曲线、SOC、故事文案、拓扑都能直接吃同一份数据。

## 关键状态

- `S.cfg`：设备、电池、电价、策略参数。回放**不修改**它。
- `S.dataSource`：`'sim' | 'file'`。
- `S.imported`：`{fileName, records, meta, dates, days}`；`days[date]` 是 96 点数组。
- `S.steps`：当前要渲染的 96 个 step，来源由 `recompute()` 决定。

## 回放与策略/工程视图

- 回放期间策略卡片置灰，点击只提示；点任意模拟场景或切到工程视图会退出回放。
- 工程视图始终是策略仿真；切过去时自动把 `dataSource` 切回 `sim`，实测文件保留，可回演示页重新选。
- 回放不做物理约束校验，不声称是策略推演结果。

## 版本与目录

- 根 `index.html` = 当前版本；`releases/vX.Y/` = 历史版本，自包含、只读。
- 跨版本规范放 `docs/`；测试放 `tests/`，实测 fixture 不入库。
- 版本号每次变更 +0.1，0.9 之后是 1.0。

## 浏览器要求

- Chrome / Edge 103+（`DecompressionStream('deflate-raw')`）可直接读 xlsx。
- 不支持时请把文件另存为 CSV 再导入；CSV 路径不依赖 `DecompressionStream`。
