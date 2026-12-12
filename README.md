<div align="center">

# Google Antigravity 中文汉化增强版（antigravity-chinese-plus）

**面向重度中文用户的全链路增强版 · 适配 Antigravity App 2.40.0 & VS Code 扩展 1.14.0**
**自愈防失活守护 · 侧边栏 Plus 控制台 · 极速分桶引擎 · `/` 斜杠指令翻译 · 双引擎实时翻译**

<p>
  <a href="https://github.com/mitang-ai/antigravity-chinese-plus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mitang-ai/antigravity-chinese-plus/ci.yml?branch=main&amp;label=CI&amp;logo=github" alt="CI 构建状态"></a>
  <img src="https://img.shields.io/badge/Version-v3.10.0-2563eb" alt="当前版本 v3.10.0">
  <img src="https://img.shields.io/badge/Antigravity_App-2.40.0-10b981" alt="适配 Antigravity 2.40.0">
  <img src="https://img.shields.io/badge/Dict-5%2C838_Exact_%7C_486_Rules-7c3aed" alt="5838 精确词条与 486 组规则">
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569" alt="支持平台 Windows macOS Linux">
  <img src="https://img.shields.io/badge/Tests-15_Suites%20%7C%2045_Audits-0d9488" alt="15 套测试与 45 项一致性审计">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f59e0b" alt="MIT 开源协议"></a>
</p>

<p>
  <a href="README.md"><strong>简体中文（默认）</strong></a> ·
  <a href="README.en.md">English</a> ·
  <a href="#为什么选择-plus">Plus 独占增强</a> ·
  <a href="#侧边栏-plus-中文控制台">Plus 控制台</a> ·
  <a href="#快速安装">快速安装</a> ·
  <a href="#常见问题-faq">常见问题</a>
</p>

</div>

Google Antigravity（反重力）目前无官方简体中文界面，且扩展市场详情页、内置斜杠指令与频繁的客户端静默升级会不断打断中文体验。**Antigravity Chinese Plus** 是一套纯源码分发的增强本地化方案：在完整同步上游纯净保护边界与原版备份机制的基础上，补齐上游出于极简定位明确不做的 **自愈守护、双引擎实时翻译、内置 `/` 指令汉化、极速性能引擎与可视化控制台**。

> **核心承诺**：本仓库仅提供开源脚本与词库源码，绝不打包官方专有二进制文件，绝不收集或上传任何用户对话、凭据或代码隐私。

<p align="center">
  <img src="docs/assets/architecture-overview.jpg" alt="Antigravity Chinese Plus 架构与功能全景图" width="880">
</p>

---

<a id="为什么选择-plus"></a>

## 为什么选择 Plus？（对比上游 5 大独占增强）

上游 [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese) 坚持极度克制的纯静态离线基线；**Plus** 在同步其全部安全边界并持续反哺高质量 PR 的同时，重点解决重度中文用户每天都会遇到的 5 类核心痛点：

| 维度 | 上游 `antigravity-chinese`（纯净离线基线） | 本项目 `antigravity-chinese-plus`（全链路增强版） |
| --- | --- | --- |
| **1. 客户端升级防失活** | 官方升级覆盖后需手动重跑安装脚本 | **零感知自愈守护**：外置持久化运行中心 + 桌面「中文自愈版」启动器 + 无损 `staged` 预装与 `plusVersion` 自动升级 |
| **2. 侧边栏可视化控制** | 无内置控制台（依赖命令行） | **Plus 中文控制台（Sidecar）**：四维状态雷达、双引擎精细开关、在线一键升级、VS Code 联动与一键安全回滚 |
| **3. 第三方插件/技能生态** | 原则上不翻译第三方介绍与 README | **双引擎实时翻译**：内置免费 Google 翻译通道，自动保护 `<pre>`/`<code>`，译文持久化缓存在 `~/.gemini` 跨版本秒复用 |
| **4. `/` 官方斜杠指令说明** | 仅翻译菜单框架，指令描述保留英文 | **完整汉化** `/goal`、`/compact`、`/swarm` 等全部系统内置指令说明（React Fiber 校验，绝不误伤自定义 Skill） |
| **5. 性能与词库覆盖** | 线性正则扫描（5,135 词条 / 399 规则） | **v3.8.1+ 极速引擎**（首字符静态分桶 + `guard` 提速 **6.7×**，斜杠菜单跨隔离事件降 **50×**，零 `Fiber.return` 劫持）+ **5,838 词条 / 486 规则** |

### 翻译范围与严格安全边界

| 区域 / 场景 | 处理机制 | 说明与安全约束 |
| --- | --- | --- |
| 设置、侧栏、权限、Swarm 蜂巢图、引导页 | 静态精确词典 + 首字符分桶级联正则 | **5,838 条**精确词条与 **486 组**正则，含 2.40.0 工作区浏览器、备用重置额度库与防半译模板 |
| `/` 斜杠指令菜单与悬停卡片 | 静态词库 + Fiber 来源校验 + 实时兜底 | 仅翻译说明文字；命令名、路径（`dir="rtl"`）及功能闭包保持原样，输入 `/` 流畅不掉帧 |
| 原生菜单、托盘、断连页、设备弹窗 | Electron 主进程壳层补丁 | 覆盖菜单栏、右键菜单、`disconnectedPage`、`deviceChooser`、`signInCallback` 等 |
| 自定义扩展详情页与技能 README | Google 免费实时翻译 + 本地持久化 | 保护 `<pre>` 与行内 `<code>`；支持控制台分项开关、缓存一键清空与右下角切回原文 |
| VS Code 扩展（1.14.0） | 清单翻译 + 本地微代理 | 支持本地回环与 `asExternalUri` 远程转发来源校验；可在控制台一键同步或还原 |
| **用户对话正文、Monaco 代码、终端、文件树** | **严格白名单隔离保护** | **绝不翻译、绝不篡改、绝不外发任何代码或聊天内容** |

---

<a id="侧边栏-plus-中文控制台"></a>

## 侧边栏 Plus 中文控制台

安装完成后，Antigravity 侧边栏会自动启用 **「中文汉化守护」**（Plus 控制台），无需记命令即可可视化掌控全部增强能力：

- **智能状态主卡**：自动区分「运行正常」「待重启生效」「运行中心有本地新版待应用」「GitHub 有新版本」与「官方升级覆盖待恢复」，只展示唯一清晰的主操作。
- **Plus 四维能力雷达**：一眼查看离线精译词库规模（精确词条 / 规则 / `/` 指令数）、实时翻译缓存条数与体积、纯净备份与已装补丁版本、桌面自愈图标及 VS Code 扩展状态。
- **双引擎精细控制**：独立开关「客户端升级后自动恢复中文」「自动检查新版」「Google 实时翻译总开关」「插件详情页与 README 翻译」「`/` 未收录技能兜底翻译」及桌面「中文自愈版」快捷方式。
- **高级维护与安全回滚**：支持 GitHub 直连 / 镜像加速切换、一键同步或还原 VS Code 扩展、清空实时翻译缓存、**复制脱敏诊断信息**（不含路径与个人隐私），以及带双重确认的**优雅重启回滚官方英文原版**。

---

## 快速安装

前置条件：**Node.js >= 18**（安装器首次重打包 ASAR 时可能需要联网获取 `@electron/asar` 工具）。

### 方式一：自己手动一键安装

1. 克隆或下载本仓库源码：
   ```bash
   git clone https://github.com/mitang-ai/antigravity-chinese-plus.git
   cd antigravity-chinese-plus
   ```
2. **Windows 用户**：直接双击根目录的 **[`install.bat`](install.bat)**。
   - **自动跨盘定位**：自动扫描默认 `AppData`、C–F 盘常见目录、Windows 注册表卸载信息、运行中进程路径与桌面/开始菜单快捷方式；极端自定义目录还支持直接把文件夹或快捷方式拖进窗口完成安装。
   - 若检测到 `Antigravity.exe` 仍在后台或系统托盘运行，可按提示退出后回车继续，或输入 `Y` 由向导安全结束残留进程并完成原子替换。
3. **macOS / Linux 用户**：保存工作并退出 Antigravity 客户端后，在仓库目录执行：
   ```bash
   npm install
   bash install.sh
   ```

<a id="交给你的-ai-agent-自动安装"></a>

### 方式二：直接交给你的 AI Agent 自动安装

如果你正在使用 Antigravity、Claude Code、Cursor 或其他具备终端能力的智能体，直接发送以下指令即可（如果在运行中的 Antigravity 对话内执行，安装器会自动进入**无损预注入模式**生成 `app.asar.staged`，退出重启客户端即刻生效）：

```text
请帮我安装 Google Antigravity 中文汉化增强版 (Plus)：
1. 克隆仓库 https://github.com/mitang-ai/antigravity-chinese-plus.git 到本地合适目录（若已存在则拉取最新）。
2. 进入仓库目录运行 `npm install`、`node cli.js sync-guardian` 与 `node cli.js install --with-plugin`（若客户端在非默认位置未自动命中，先定位安装路径并通过 `--path "<安装目录>"` 指定）。
3. 完成后运行 `node cli.js status` 向我确认备份与安装状态，并在需要重启时提醒我。
```

---

## 工作原理：备份、自愈与跨版本持久化

<p align="center">
  <img src="docs/assets/install-workflow.jpg" alt="安装探测、纯净备份与跨版本缓存延续流程图" width="880">
</p>

安装器在修改任何客户端文件前，都会校验当前 `app.asar` 是否为未修改过的官方原版：只有确认是原生文件时，才会生成 `app.asar.bak` 与 `app.asar.bak.fingerprint`（SHA-1 指纹）。**绝不用打过补丁的包覆盖纯净备份**。

### 常用命令行工具 (`cli.js`)

| 命令 | 作用说明 |
| --- | --- |
| `node cli.js install --with-plugin` | 自动探测本机桌面客户端与 VS Code 扩展，安装汉化与 Plus 控制台插件 |
| `node cli.js sync-guardian` | 同步外置运行中心、`chinese-toolkit` 控制台插件与桌面「中文自愈版」快捷方式 |
| `node cli.js launch` | 自愈启动：优先原子提交 `app.asar.staged`，若官方更新或 Plus 升级则自动补齐后启动 |
| `node cli.js manual-install` | 交互式安装向导（支持多盘符/注册表/快捷方式定位、拖拽路径与托盘进程引导） |
| `node cli.js status` | 查看客户端路径、纯净备份、汉化补丁、实时翻译缓存条数及插件状态 |
| `node cli.js install --path "<目录>"` | 手动指定非标准安装目录或 `app.asar` 文件路径 |
| `node cli.js restore` | 一键无损还原为官方英文原版（缺少有效原版备份时会拒绝覆盖以防出错） |
| `node cli.js install:vscode` / `restore:vscode` | 单独安装或还原 VS Code 扩展汉化 |

---

## 常见问题 (FAQ)

<details>
<summary><strong>1. Google Antigravity 官方更新到新版本后，汉化会失效吗？以前翻译过的插件详情还在吗？</strong></summary>

官方升级会覆盖 `app.asar`，但 Plus 的外置守护运行中心和控制台插件保存在独立的 `~/.gemini/` 目录中**不会被清除**：通过桌面「Antigravity 中文自愈版」启动或打开侧边栏控制台即可自动恢复中文；之前翻译过的插件详情缓存在 `~/.gemini/antigravity/i18n-live-cache.json`，跨版本升级零丢失、秒复用。

</details>

<details>
<summary><strong>2. 我的 Antigravity 没有装在 C 盘默认位置，安装程序能找到吗？</strong></summary>

可以。Windows 版安装向导会自动检索 `AppData`、`Program Files`、C–F 盘常见目录、Windows 注册表、运行中进程路径与快捷方式目标路径；极端路径也可通过 `node cli.js install --path "<目录>"` 或在 `install.bat` 中拖入文件夹定位。Linux 便携版同样支持 `~/Applications/Portable` 等目录或 `--path` 指定。

</details>

<details>
<summary><strong>3. 内置的 Google 实时翻译需要 API Key 吗？会不会上传我的代码或聊天记录？</strong></summary>

不需要 API Key。主进程模块 [live-translate-main.js](core/live-translate-main.js) 通过 Electron `net.fetch` 自动继承系统网络代理。前端 [live-translator.js](core/live-translator.js) **仅作用于扩展详情页介绍、示例提示词和未收录斜杠技能说明**，并可在侧边栏控制台分项关闭；你的个人对话、Monaco 代码编辑器、终端与本地文件路径均在严格保护边界内，**绝不读取、绝不外发**。

</details>

<details>
<summary><strong>4. 如果在运行中的 Antigravity 对话里安装，重启后为什么没立即变化？</strong></summary>

Windows 文件锁不允许直接覆盖运行中的 `app.asar`，在会话内运行会自动进入安全无损的 `app.asar.staged` 预构建模式。只需正常完全退出 Antigravity（留意系统托盘），再通过桌面「Antigravity 中文自愈版」启动，或在控制台点击「立即重启软件」即可 0.5 秒自动完成原子替换。

</details>

<details>
<summary><strong>5. 想要恢复原汁原味的官方英文界面怎么办？</strong></summary>

可直接在侧边栏 Plus 控制台展开「高级工具 → 还原为官方英文原版」点击确认，或在退出客户端后运行 `uninstall.bat` / `node cli.js restore`，系统将根据初始纯净备份 `app.asar.bak` 完整还原。

</details>

---

## 测试验证、源码结构与开发维护

每次词库更新或引擎修改均经由完整自动化测试与静态审计门禁验证后再发布。

- **当前验证数据（Windows x64 · Antigravity App 2.40.0 / 2.39.0 / 2.38.0–2.32.1）**：
  - `npm run build:dict`：编译产出 **5,838** 条精确词条与 **486** 组级联正则（[dict/zh-CN.json](dict/zh-CN.json) & [dist/zh-CN.bundle.json](dist/zh-CN.bundle.json)），内置同文件重复键、重复正则与捕获组守恒门禁。
  - `npm test`（**聚合 15 套自动化测试**）：涵盖语法编译门禁、UI 黄金语义、JSDOM 内容保护边界、Swarm 面板隔离、斜杠菜单与正则分桶性能基准、ASAR 升级与断电回滚生命周期、VS Code 微代理与远程转发来源校验、Google 实时翻译及外置持久化守护（`test-guardian.js`），最后串联 `tools/ultimate-consistency-audit.js`（45 项静态一致性检查）。
  - 维护与清单核验见 [2.40.0 维护记录](docs/maintenance/antigravity-2.40.0.md)、[2.39.0 维护记录](docs/maintenance/antigravity-2.39.0.md) 与 [2.38.0 维护记录](docs/maintenance/antigravity-2.38.0.md)；`macOS`、`Linux` 及 `VS Code` 扩展部分在本轮中的验证范围为跨平台自动化回归与生成包链路核验。
  - **macOS 应用内更新提示**：Apple Silicon 设备上汉化后的重签若导致系统增量更新验签失败，请退出应用后直接从 [官方下载](https://antigravity.google/download) 重装完整客户端并重新应用本汉化工具。

<details>
<summary><strong>点击展开核心目录与开发命令</strong></summary>

```text
antigravity-chinese-plus/
├── cli.js                                  # 跨平台安装、多路径探测、自愈启动与备份还原
├── install.bat / install.sh                # Windows / macOS / Linux 一键安装入口
├── core/
│   ├── i18n-runtime.js                     # 极速静态分桶核心翻译引擎与严密防误译内容边界
│   ├── builtin-slash-command-source.js     # 零 Fiber.return 劫持的内置斜杠指令来源校验
│   ├── model-quota-source.js               # 模型额度窗口与单桶倒计时 React Fiber 真源校验
│   ├── official-plugin-description-source.js # 官方插件简介来源校验
│   ├── live-translate-main.js              # 主进程 Google 免费翻译代理与 ~/.gemini 持久化缓存
│   ├── live-translator.js                  # 扩展详情页受控实时翻译、代码块保护与自适应悬浮栏
│   ├── guardian-core.js                    # 外置运行中心、自愈重启、VS Code 联动与缓存/配置管理
│   ├── swarm-i18n.js                       # Swarm 面板与蜂巢图隔离翻译引擎
│   └── vscode-patch.js                     # VS Code 扩展与 Webview 微代理本地化
├── dict/
│   ├── src/                                # 分层词库源码（core / ctx / rules）
│   └── scoped/                             # Swarm、官方插件简介与系统内置斜杠指令词库
├── plugins/chinese-toolkit/                # 社区中文交互规范插件与「Plus 中文控制台」Sidecar 驾驶舱
├── test/                                   # 15 套自动化测试入口与 10 份历史版本 UI 基准夹具
└── tools/                                  # 词库构建、sync-radar、release-diff、pr-preflight 与一致性审计
```

```bash
npm run build:dict   # 从 dict/src 编译交付词库（含重复键与重复正则门禁）
npm test             # 运行全部 15 套自动化测试与 45 项一致性审计
npm run radar        # 一键查看本机客户端、Plus 仓库、上游版本与 PR 状态
npm run diff:release # 提取本机新旧两代官方主 bundle 的精确 UI 文案增量
npm run pr:check     # 上游 PR 零缺陷清关门禁
```

</details>

---

## 致谢与开源协议

- **上游致谢**：本项目基于开源项目 [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese)（MIT License）持续同步与衍生增强，感谢原项目维护者以及社区贡献者（`a705876883-arch`、`fansID512`、`MizuIro-H`、`tangyixiao`、`Qiinn-71` 等）。Plus 版在其纯净基线之上构建了跨版本自愈守护、侧边栏 Plus 控制台、双引擎实时翻译、内置 `/` 指令汉化与极速性能引擎，并将通用修复与边界增强持续以高质量 PR 反哺上游。
- **商标与合规声明**：本项目为社区独立维护的开源工具，与 Google LLC 无官方从属关系；`Google`、`Google Antigravity`、`Gemini` 等商标归各自所有者所有。
- **开源协议**：本项目以 [MIT License](LICENSE) 开源发布。

---

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=mitang-ai/antigravity-chinese-plus&type=Date)](https://star-history.com/#mitang-ai/antigravity-chinese-plus&Date)

</div>
