# Antigravity App 2.39.0 适配与维护记录

- **官方目标版本**：Antigravity App `2.39.0`（Windows x64，`app.asar` 原始备份 7,337,891 bytes）
- **官方前端主 Bundle SHA-256**：`e7d4992fa2388334a410049d29fc81c5bde46bfb22c9da3bbec53568c87b51a0`（13.64 MB）
- **对比基线**：Antigravity App `2.38.0`（SHA-256 `5c455c02c5337713c3985d452f9b6bf7a476c07af6baf57f826097d41ea4dbd3`，13.16 MB）
- **Plus 发布版本**：`v3.8.0`

## 一、核心变动与新增界面覆盖（161 个新增 `data-testid`）

通过全新增量差异提取工具 `npm run diff:release` 直接对比 2.38.0 与 2.39.0 官方主前端 bundle，共新增 **386 条精确词条** 与 **37 组高优先级整句正则规则**（词库规模提升至 **5,715 exact / 487 patterns**），全面覆盖以下 2.39.0 新模块：

1. **订阅方案选择与企业 SSO 登录**（`select-plan-*`、`onboarding-enterprise-sso-toggle`、`onboarding-sso-*`）
2. **模型额度、AI 积分与储备重置提示**（含动态模板 `Your quota for <model> will reset on <time>...`、`You have a banked reset — use it now to restore 100%.`、组织预付积分耗尽与按量付费未开启提示）
3. **Computer Use 电脑操控权限与 Computer Live / Remote Stream 实时流面板**（`computer-live-*`、`computer-subagent-*`、`remote-stream-*`、屏幕录制权限引导、隐私规则遮罩、主机动作校验确认弹窗）
4. **会话稍后提醒（Snooze）与唤醒预设**（`conversation-snooze-*`、修复 `In 1 hour` / `Waking in 1 hour.` / `Mon 9:00 AM` 被局部正则半译的隐患）
5. **自定义远程 MCP 服务器与 OAuth 表单**（`add-user-mcp-server-*`、`user-mcp-server-*`）
6. **会话消息操作、附件限制、乐观发送与状态折叠**（`session-message-*`、`session-optimistic-*`、`session-status-*`）
7. **Topic Feed 话题动态流与智能路由条**（`topic-feed-*`、`topic-route-*`、`topic-live-match-hints`）
8. **Team Agents 侧栏气泡、派生会话父对话已删除横幅与工作区/项目操作**（`new-team-agents-*`、`fork-banner-deleted-parent`）
9. **Notebook 执行状态、引导模型选择、智能体表情动效与浏览器网络报错页**

## 二、半译假阳性根治

在 2.39.0 增量扫描中发现并根治了以下由局部子串规则触发的半英半中问题：
- `In 1 hour` / `In 3 hours` / `Waking in 1 hour.` / `Waking in 3 hours.` / `Mon 9:00 AM`（曾被 `(\d+) hours?` 或 `AM\b` 局部改写为 `In 1 小时`、`Mon 9:00 上午`）
- `Review skill before installing` / `Review plugin before installing`（曾落入通配规则生成 `安装前审查 skill` / `安装前审查 plugin`）

## 三、已有核心边界兼容性验证

经 2.38.0 vs 2.39.0 源码锚点对照确认，原有核心边界与动态来源校验在 2.39.0 **全部零漂移兼容**：
- `model-quota-panel`（1 → 1）、`plugin-suggestion-card`（4 → 4）、`Resolving link`（2 → 2）、`voice-picker`（13 → 13）、`Local only` / `Remote only` / `Sign in needed`（1 → 1）
- Electron 主进程 `dist/menu.js` 全部原生菜单项（`Zoom In`、`New Window`、`Docs`、`Connect to WSL`、`Reopen Locally`）100% 保持覆盖。

## 四、提效工具链沉淀

本次新增两款零依赖自动化维护工具，降低后续版本更新 95%+ 上下文与人工排查成本：
- `npm run radar`（`tools/sync-radar.js`）：一键拉取本机客户端版本/补丁指纹、Guardian 版本、上游最新提交/Tag、Fork 同步状态与开放 PR 审阅状态。
- `npm run diff:release`（`tools/release-diff.js`）：自动从 Chromium `Cache_Data` 识别最近两代主 bundle（支持 Brotli/Gzip），计算纯增量 `data-testid`、未译/半译 UI 文案、上下文窗口与高风险边界标记，并可导出实包供 `npm run audit:ui -- --bundle` 哈希绑定校验。
