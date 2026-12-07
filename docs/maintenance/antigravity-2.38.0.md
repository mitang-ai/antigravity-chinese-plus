# Antigravity App 2.38.0 维护记录（Plus v3.7.0）

2026-12-04 核对本机 Windows x64 客户端已升级至 `Antigravity App 2.38.0`（官方前端包 `SHA-256: 5c455c02c5337713c3985d452f9b6bf7a476c07af6baf57f826097d41ea4dbd3`）。

## 本轮适配内容

- **同步上游 `v3.3.69` 与条件 UI 分支（`023a78d` / `ee0443e`）**
  - 吸收全局变量/网络密钥、云端权限、云端智能体数据删除、侧栏新标签页搜索、FastPick 全局搜索边界、MCP 分类行与最近终端命令保护、内置浏览器 Cookie 管理/导入、上下文用量弹窗、`Starter Quota`、节日特效、实时语音通话反馈 chips、云端触发器凭据过期倒计时、插件 OAuth 重连与电脑预览隐私遮挡徽标等。
  - 针对 Plus 版独有增强做好兼容：继续保留 `hover-card-description` 高亮拆分不破碎处理、模型不可用重试状态及 `/btw` 支持，同时保护 `hover-card-title` / `hover-card-subtitle` / `hover-card-link`。
- **整合最终版 `PR #37` 与 `PR #24` 修复**
  - 新增主世界来源校验 [model-quota-source.js](../../core/model-quota-source.js)，结合 React Fiber props（`bucket`、`title`、`detail`、`nested`）与 `onCommitFiberRoot` 重检机制校验 Model Quota 窗口限额，阻断面板内 `translateSingleUnit` 误伤同文内容。
  - 重写 `translateResolvingMentionText`，精准覆盖含 `.animate-spin` 的非交互式输入引用胶囊并在解析完成后原地还原英文。
  - 扩展 [official-plugin-description-source.js](../../core/official-plugin-description-source.js) 覆盖消息区 `[data-testid="plugin-suggestion-card"]` 的 Catalog / 已安装列表来源校验（排除 Skill 与 `forceDisabled`），并收敛状态徽标 `title` 至 `Sign in needed` / `Disabled` 且完全隔离后端 `Blocked` `disabledReason`。
  - 补全内置 `/feedback` 斜杠指令描述（[builtin-slash-descriptions.json](../../dict/scoped/builtin-slash-descriptions.json)）并在 `cli.js` 内外双层热加载通道中接入 `core/model-quota-source.js`。
- **补齐 Plus 排查出的 `2.38.0` 遗漏 UI**
  - 新增 `Approved Sites` 页面及入口词条（`Site Access`、`Browser File Downloads`、`Wildcard (*) sites are not supported...`、`Back to General` / `Back to Browser` 等），并通过 `translateApprovedSitesSharedNotice` 整体处理 `"Opened from <span>{x}</span> — edits here update the single shared list."` 的 4 节点拼接文本，同时彻底消除 `drift-detector.js` 对 `"Configure the websites..."` 的误报。
  - 补译 `/feedback` 两条 Toast 提示（`Use /feedback on its own to open the feedback form`、`Feedback is not available here`）与 `"Failed to delete credential."`。

## 实测验证范围

- `npm run build:dict`：产出 **5,331** 条精确词条与 **450** 组级联正则（已更新至 [dict/zh-CN.json](../../dict/zh-CN.json) 与 [dist/zh-CN.bundle.json](../../dist/zh-CN.bundle.json)）。
- `node tools/ui-inventory.js`：基于本机 `2.38.0` 官方前端主 bundle 验证通过（`105 ui, 19 preserved, sourceVerified: true, ok: true`）。
- `node tools/drift-detector.js`：`[False-Positive Guard]` 半英半中假阳性拦截数为 **0**。
- `npm test`：全部 **15 套自动化测试**（含 `test-user-content.js` **100/100 通过**）及 **45/45 静态一致性审计**全部通过。
- **官方原包副本隔离验证（Windows x64 `2.38.0`）**：
  - 原包备份 `app.asar.bak` SHA-256：`2c503f76478789fdb3eb6d50fbcaa679ce3ad953fe7ac2c08a93d368981ef192`
  - 补丁安装后 `app.asar` SHA-256：`03ac410f163ea78bdbc592585a1838eed93155ae9b86be39595ddb862b44a449`（重复安装字节完全一致，执行 `restore` 后字节级还原为官方原包）。
- **未覆盖 / 待确认事项**：真实登录态下涉及外部账号条件的页面（Voice Call 评价表单、Cloud Automation 续期、第三方 OAuth 登录、`Approved Sites` 页内交互）以及关闭并重启本机桌面端窗口后的全屏目测仍需后续实际操作时复核。

## Plus v3.7.1 修订记录（同步 `v3.3.70` 语音选择器与 `2.38.0` / VS Code `1.14.0` 三项修复）

2026-12-07 对照本机 `2.38.0` 官方前端缓存与上游 `v3.3.70` 最终提交，完成 Plus `v3.7.1` 校准发布：

- **合入上游 `v3.3.70` 语音选择器（`42fe0b9`）**：
  - 在 `core/i18n-runtime.js` 补入 `voicePickerLabels`、`voice-picker-name` 保护、`voice-picker-use` 后置音色名保护及分页/方向按钮 `aria-label` 规则，同步将原本存在于全局词库的 `"Previous voice"` / `"Next voice"` 收归至 `[data-testid="voice-picker"]` 作用域，并在 `app-2.38.0-ui.json` 补齐保留项说明。
- **同步落地 PR #37（`d6f032d`）全部 3 项 `2.38.0` & VS Code `1.14.0` 关键修复与 O(1) 热路径门禁**：
  - **配额重置时间来源校验与普通环境热更新闭环**：[model-quota-source.js](../../core/model-quota-source.js) 增加 `bucket.description` 与有效 `resetTime` 校验（`reset` / `reset-suffix`），并在 `FiberRootNode.current` 挂接无侵入式提交钩子与面板 Mutation 联动，不依赖 Chrome DevTools 扩展即可在 DOM 文本不变时自动恢复服务端同名限额。
  - **Markdown 容器外包的消息推荐卡穿透**：放行包裹在 `[data-testid="plugin-suggestion-card"]` 外层的 `[data-markdown-root]`（同时严守普通 Markdown 正文、用户输入区、卡片内嵌 Markdown 与 `Blocked` 动态原因隔离），补全 2.38.0 `Local only` / `Remote only` 徽标与 `restoreProtectedSubtree` 主动校验。
  - **VS Code Webview 完整来源检查注入**：[vscode-patch.js](../../core/vscode-patch.js) 的 `getI18nBundleScript()` 接入内置斜杠、官方插件描述与配额来源校验，三大 `*-source.js` 统一放行 `http://127.0.0.1` / `localhost` / `[::1]` 与 `vscode-webview:` 来源，并更新历史配额测试夹具字段以对齐 2.38.0 `swa` 真源数据结构。
- **验证基线（最终编辑前与文档一致后分别验证）**：
  - `npm run build:dict`：**5,329** 条精确词条与 **450** 组级联正则；
  - `npm test`：**15 套自动化测试**（含 `test-user-content.js` **103/103**、`test-regressions.js` **37/37**、`test-vscode-patch.js` 扩展包及 Webview `i18n-bundle.js` 全pass、`test-asar-lifecycle.js` **141/141**、`verify.js` **205/205**）及 **45/45 静态一致性审计**全部通过；`node tools/ui-inventory.js` 8 个版本清单全部 `ok: true`。
