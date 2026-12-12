# Antigravity App 2.40.0 维护记录（Plus v3.9.0）

2026-12-12 在 Windows x64 核对桌面端 **Antigravity App 2.40.0**（官方语言服务器主 bundle SHA-256 为 `a6b3efbc4b393dcf85219a31d66e27cedc233cfc83312e1e9765db76b4fb37e8`），并完整同步上游 `yiheng8023/antigravity-chinese` `v3.3.71` 与 `v3.3.72` 变更及 PR #37 三轮复审修复。

## 核心更新内容

| 范围 | 变更与验证边界 |
| --- | --- |
| 上游 v3.3.71 / v3.3.72 全量同步 | 同步 2.39.0 / 2.40.0 全部精确作用域与边界保护（`isSplitTokenCounter` 修复切换项目 Token 计数合并 Bug、会话导航轮次、每周额度耗尽提示、API 密钥与设置搜索、插件侧栏与标签页静音读屏、`foregroundSelector` 弹层首帧加速）、Swarm 蜂巢图与回放完整汉化、`tools/dict-source.js` 重复键与重复正则构建门禁。 |
| 2.40.0 增量汉化与术语统一 | 统一「分叉 / 分叉会话」术语，补齐 68 条上游新增词条与 58 条 2.40.0 安全 UI 词条（Workspace Browser、Local Chrome、备用重置额度库、项目邀请与归档提示等），清理全局高危短词 `Daily limit` 与重复正则。 |
| PR #37 三项精修同步 | 1) `core/model-quota-source.js` 支持单桶空详情 `props.detail === ''` 时翻译真实重置倒计时；2) `core/i18n-runtime.js` 按字段隔离 Markdown 推荐卡徽章固定 `title` 与卡片 `description`（防误译第三方作者简介）；3) `core/vscode-patch.js` 与各 `*-source.js` 支持经 `asExternalUri` 确认的远程转发 HTTPS 来源校验并隔离无关 HTTPS，同时修复 HTML `<head>` 注入时 `$'` 转义缺陷。 |
| Plus 极速性能与独有特性保留 | 完整保留 v3.8.1 首字符静态分桶 + `extractRequiredLiteral` guard、无 `Fiber.return` 劫持的内置斜杠命令来源校验、`slashHandled` 去重与守护自愈能力。 |

## 实证验证摘要

- 词库管线：`npm run build:dict` 通过同文件重复键、重复正则与捕获组守恒门禁。
- 清单核验：`node tools/ui-inventory.js --bundle <官方 2.40.0 main.js>` 返回 `ok: true, sourceVerified: true`，全部 10 份历史归档清单通过离线核验。
- 自动化回归：全量 `npm test`（16 套测试套件 + 45/45 一致性体检）通过。
- 本机生效：通过 `node cli.js sync-guardian` 同步守护层与插件，并以 `ANTIGRAVITY_AGENT=1 AGY_NO_KILL=1 node cli.js install` 预构建 `app.asar.staged` 后实拆 `dist/preload.js` 验明真身；客户端实机重启后的界面渲染留待用户验收。
