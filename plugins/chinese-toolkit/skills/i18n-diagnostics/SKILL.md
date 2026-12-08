---
name: i18n-diagnostics
description: 检查 Antigravity 汉化状态、打开中文汉化守护驾驶舱、适配上游更新、诊断漏翻或在线更新版本时使用。
---

# 本地化维护与中文守护

## 1. 优先打开「中文汉化守护」侧边栏驾驶舱

若用户询问当前汉化状态、客户端官方更新后恢复旧版翻译、检查汉化新版或在插件内一键在线更新并重启，直接在回复中提供侧边栏驾驶舱打开入口（需确认插件已启用）：

```markdown
[打开中文汉化守护](sidecar://chinese-toolkit/i18n_guardian/)
```

驾驶舱核心能力：
- **跨官方更新保留旧版翻译**：外置运行中心位于 `~/.gemini/antigravity-chinese-plus/runtime/`，官方更新覆盖 `app.asar` 时自动识别并用已有词库预构建兼容 `app.asar.staged`。
- **在线检测与一键更新**：联网检测 `mitang-ai/antigravity-chinese-plus` 最新 Release，支持可选加速镜像，一键下载更新并自动弹出重启请求框。
- **优雅重启切换**：用户确认重启后安全请求主窗口退出并在 0.5 秒内完成原子替换后重开中文客户端。

## 2. 高效版本适配流水线（2 条命令定位全量增量）

定位 `antigravity-chinese-plus` 仓库后，面对客户端新版更新或上游同步，按以下极简高质流水线执行（禁止通读 13MB 压缩 bundle 或手工拼复杂 `gh` 命令）：

1. **一键状态雷达**：
   - `npm run radar`（`tools/sync-radar.js`）：一次获取本机 `Antigravity.exe` 版本与补丁指纹、Guardian 版本、上游最新提交/Tag、Fork `main` 同步差与开放 PR 审阅/CI 状态。
2. **一键版本增量差集**：
   - `npm run diff:release -- --dump-new <scratch>/bundle-new.js --out <scratch>/diff.json`（`tools/release-diff.js`）：自动从 `Cache_Data` 解压最近两代主 bundle，只输出新增 `data-testid`、未译/半译 UI 文案与高风险边界预警（自动滤除 Tailwind CSS 类名与已覆盖旧词）。
3. **边界与反半译规则**：
   - 短词/通用词优先走作用域限制或动态来源校验，严禁污染用户正文、代码块与后端透传文案；
   - 整句模板正则（如 `In 1 hour`、`Waking in 1 hour.`）必须置于通用局部词尾规则之前，避免半英半中残片；
   - 为新版补齐哈希绑定实包清单 `test/fixtures/app-<ver>-ui.json` 并用 `npm run audit:ui -- --bundle <scratch>/bundle-new.js` 双验。
4. **上游 PR 零缺陷清关纪律（绝对禁止提垃圾/半成品 PR）**：
   - 仅保持 Fork `main` 与上游同步；在上游已有未合并 PR 待审期间，绝不连续叠开交叉 PR，优先在 Plus 仓库落地并发布。
   - 提任何上游 PR 前必须执行 `npm run pr:check -- --repo <fork-dir>`（`tools/pr-preflight.js`）全部通过，并逐项核验：官方原版实包 DOM/Fiber 源码实证、无 DevTools 生产环境实效、VS Code Webview 同步检查、同文正反例双断言、确定性 `translationFrames()` 防竞态、跨平台全量 `npm test` 绿灯。
   - **收尾核查信箱与 CI**：每次推送发布或 PR 修订后，核查 GitHub Notifications 与 GitHub Actions 全矩阵 CI 状态，避免跨平台定时竞态或漏看审阅反馈。

## 3. 本地运维与验收命令

- `node cli.js status`：检查桌面客户端、`app.asar.staged` 指纹与实时缓存状态。
- `node cli.js sync-guardian`：同步本地词库与引擎至外置运行中心、刷新全局插件并同步更新桌面「Antigravity 中文自愈版」快捷方式。
- **本机无损预构建新版补丁（客户端运行中必跑）**：设置 `ANTIGRAVITY_AGENT=1` 与 `AGY_NO_KILL=1` 后执行 `node cli.js install`，生成带最新 `plusVersion` 的 `app.asar.staged`，并拆包检查 `dist/preload.js` 是否已含新版关键译文；用户退出并双击桌面「Antigravity 中文自愈版」即可自动原子替换生效。
- `node cli.js create-shortcut`：在桌面创建「Antigravity 中文自愈版」启动入口。
- `npm run build:dict`：编译分层词库并执行质量门禁。
- `npm test` 与 `npm run audit`：全部修改完成后再统一执行全量回归与一致性门禁验证。
