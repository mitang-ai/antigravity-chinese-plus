<div align="center">

<p>
  <img src="docs/assets/hero-banner.jpg" alt="Antigravity Chinese Plus 品牌主视觉：双引擎中文化、Plus 控制台与斜杠指令全译" width="920">
</p>

# Google Antigravity Chinese Plus

**面向重度中文用户的全链路本地化增强版 · 适配 Antigravity App `2.43.1` & VS Code 扩展 `1.14.0`**

<p>
  <a href="https://github.com/mitang-ai/antigravity-chinese-plus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mitang-ai/antigravity-chinese-plus/ci.yml?branch=main&amp;label=CI&amp;logo=github" alt="CI 构建状态"></a>
  <img src="https://img.shields.io/badge/Version-v3.15.0-2563eb" alt="当前版本 v3.15.0">
  <img src="https://img.shields.io/badge/Antigravity_App-2.43.1-10b981" alt="适配 Antigravity 2.43.1">
  <img src="https://img.shields.io/badge/Dict-6%2C294_Exact_%7C_604_Rules-7c3aed" alt="6294 精确词条与 604 组规则">
  <img src="https://img.shields.io/badge/Slash_Menu-50%C3%97_Fewer_Events-f59e0b" alt="斜杠菜单跨隔离事件降低 50 倍">
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569" alt="支持平台 Windows macOS Linux">
  <img src="https://img.shields.io/badge/Tests-17_Suites%20%7C%2046_Audits-0d9488" alt="17 套测试与 46 项一致性审计">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748b" alt="MIT 开源协议"></a>
</p>

<p>
  <a href="README.md"><strong>简体中文（默认）</strong></a> ·
  <a href="README.en.md">English</a> ·
  <a href="#核心增强特性">核心特性</a> ·
  <a href="#双引擎极速架构与实测性能">架构与性能</a> ·
  <a href="#跨版本自愈闭环与-plus-控制台">自愈控制台</a> ·
  <a href="#30-秒极速安装">极速安装</a> ·
  <a href="#常见问题-faq">FAQ</a>
</p>

</div>

> [!IMPORTANT]
> **纯源码分发 · 隐私零外发**：本仓库仅提供开源脚本与词库源码，**绝不打包任何官方专有二进制文件（`app.asar`）**；用户对话正文、Monaco 代码编辑器、终端输出与本地文件路径均处于严格白名单隔离边界内，绝不翻译、绝不篡改、绝不外发。
>
> **官方原生中文进展（2.43.0 / 2.43.1）**：Google 已开始通过服务端灰度分批推送内置界面语言切换（`Settings > Appearance > Language`）。若您的账号已收到推送且原生中文已满足需求，可直接使用官方语言或仅运行 `node cli.js install:vscode` 单独汉化 VS Code 扩展；若尚未收到灰度，或仍需桌面原生菜单、内置 `/` 斜杠指令说明、插件实时翻译、Plus 控制台与 VS Code 扩展 `1.14.0` 覆盖，可继续使用本工具。

---

<a id="核心增强特性"></a>

## 核心增强特性

本项目基于 [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese) 持续同步，在保持原版纯净备份与内容隔离边界的前提下，重点扩展以下 5 项能力：

| 功能模块 | 标准离线方案 | Antigravity Chinese Plus |
| --- | --- | --- |
| **1. 跨版本自愈守护** | 客户端升级覆盖后需手动重新安装 | **自动保活与升级**：外置持久化运行中心 + 桌面「中文自愈版」启动器 + `app.asar.staged` 0.5 秒原子切换 |
| **2. 侧边栏可视化控制台** | 命令行管理 | **内置 Plus 中文控制台（Sidecar）**：四维状态雷达、双引擎精细开关、在线一键升级、VS Code 联动与优雅回滚 |
| **3. 插件市场与详情页翻译** | 仅覆盖静态词库内固定界面文案 | **双引擎按需实时翻译**：内置免费 Google 翻译通道，自动以 `⟦0⟧` 保护 `<pre>`/`<code>`，译文持久化缓存至 `~/.gemini` |
| **4. `/` 内置斜杠指令说明** | 仅翻译菜单框架文本 | **完整汉化** `/goal`、`/compact`、`/swarm` 等系统内置指令说明（React Fiber 校验，不影响自定义 Skill） |
| **5. 运行时性能与词库规模** | 线性正则扫描 | **首字符静态分桶 + `guard` 引擎**（冷正则提速 **6.7×**、斜杠事件降 **50×**、零 `Fiber.return` 劫持）+ **6,294 词条 / 604 规则** |

---

<a id="双引擎极速架构与实测性能"></a>

## 双引擎极速架构与实测性能

<p align="center">
  <img src="docs/assets/architecture-overview.jpg" alt="Antigravity Chinese Plus 双引擎架构、React Fiber 真源校验与隐私红线全景图" width="900">
</p>

### 实测性能成绩单（82 项斜杠菜单 + 连续输入 `/goal` 基准）

针对旧版输入 `/` 或筛选命令时的卡顿与掉帧问题，Plus 自 `v3.8.1` 起完成了底层渲染引擎重构（详见 [test-runtime-performance.js](test/test-runtime-performance.js)）：

| 压测指标（12 内置指令 + 70 自定义技能） | 传统线性扫描架构 | Plus 极速分桶引擎 | 优化提升 |
| --- | --- | --- | --- |
| 首次打开 `/` 菜单 | `161.06 ms` | **`20.64 ms`** | **7.8× 提速** |
| 连续输入 `/goal`（4 字符高频高亮重绘） | `951.92 ms` | **`74.68 ms`** | **~16× 引擎耗时降幅** |
| 跨隔离区 `CustomEvent` 派发次数 | `3,776 次` | **`76 次`** | **50× 降幅（-98%）** |
| 全菜单同步重检风暴 | `44 次` | **`4 次`** | **1:1 对齐真实 React 提交** |
| 冷正则引擎扫描 80 条未收录长句 | `8.70 ms` | **`1.29 ms`** | **6.7× 提速** |

### 翻译覆盖范围与安全隔离红线

| 界面区域 / 场景 | 处理机制 | 覆盖说明与安全守卫 |
| --- | --- | --- |
| 设置、侧栏、权限、模型选择器、Swarm 蜂巢图、Google Cloud 应用页 | 离线精确词典 + 首字符分桶正则 + 作用域 Frame 注入 | **6,294 条**精确词条 + **604 组**规则；完整适配 2.43.1 / 2.43.0 工作区信任与受限模式、增强文件查看器、主题应用控件、外链图片点击加载、`Models` / `Usage` 拆分、远程控制实例与 VS Code 扩展 1.14.0 |
| `/` 斜杠指令菜单、模型额度、官方插件卡片 | React Fiber 零侵入真源校验 | 精确核验系统内置指令 / 内置周期 / 官方目录 ID；同文用户正文与第三方作者简介 100% 保留原文 |
| 原生菜单、托盘、断连页、设备与登录页 | Electron 主进程壳层补丁 | 覆盖应用菜单、右键上下文菜单、`disconnectedPage`、`deviceChooser`、`signInCallback` |
| 扩展市场详情页、示例提示词与技能 README | Google 免费实时翻译 + 本地持久化 | 保护 `<pre>` 与行内 `<code>`；支持控制台分项开关、缓存清空与右下角一键切回原文 |
| VS Code Antigravity 扩展（`1.14.0`） | 清单汉化 + 本地微代理 | 支持本地回环与 `asExternalUri` 远程转发来源校验；可在 Plus 控制台一键同步或还原 |
| **用户聊天正文、Monaco 代码、终端、文件树** | **硬隔离保护边界** | **绝不翻译、绝不改写、绝不读取或发送至任何外部服务** |

---

<a id="跨版本自愈闭环与-plus-控制台"></a>

## 跨版本自愈闭环与 Plus 控制台

<p align="center">
  <img src="docs/assets/install-workflow.jpg" alt="跨版本零感知自愈与侧边栏 Plus 中文控制台闭环图" width="900">
</p>

安装器在修改客户端前会先校验 `app.asar` 是否为未修改过的官方原版，仅将官方原生文件锁定为 `app.asar.bak` 与 SHA-1 指纹，**绝不用已打补丁的包污染纯净备份**。

### 侧边栏「Plus 中文控制台」内置能力

安装 `--with-plugin` 后，Antigravity 侧边栏自动启用 **「中文汉化守护」**（Plus 控制台），无需记忆命令即可可视化管理全链路：

| 控制模块 | 核心能力 |
| --- | --- |
| **智能状态主卡** | 自动识别「运行正常」「待重启生效」「运行中心有本地新版待应用」「GitHub 发现新版」「官方更新覆盖待恢复」，只展示唯一清晰的主动作 |
| **Plus 四维雷达** | 实时展示离线词库规模（精确词条 / 规则 / `/` 指令）、实时翻译缓存条数与体积、纯净备份与客户端真实已装 `plusVersion`、桌面自愈图标及 VS Code 状态 |
| **双引擎精细控制** | 独立切换：客户端升级自动恢复、自动检查更新、Google 实时翻译总开关、**插件 README 翻译**、**`/` 未收录自定义技能兜底**与桌面自愈快捷图标 |
| **多端联动与安全维护** | GitHub 直连 / 镜像源加速、**VS Code 扩展一键同步或还原**、清空实时翻译缓存、**复制脱敏诊断报告**（零路径与隐私泄露）、以及双重确认**优雅重启回滚官方英文原版** |

---

<a id="30-秒极速安装"></a>

## 30 秒极速安装

前置要求：**Node.js >= 18**（首次重打包 ASAR 时可能需要联网加载 `@electron/asar`）。

### 方式一：Windows / macOS / Linux 本地一键安装（推荐）

```bash
git clone https://github.com/mitang-ai/antigravity-chinese-plus.git
cd antigravity-chinese-plus
```

- **Windows 用户**：直接双击根目录的 **[`install.bat`](install.bat)**。
  - **全盘智能探测**：自动扫描默认 `AppData`、C–F 盘常见路径、Windows 注册表卸载项、运行中进程路径与桌面/开始菜单快捷方式；非常规目录支持直接拖入文件夹或快捷方式。
  - 安装完成后自动在桌面生成 **「Antigravity 中文自愈版」** 图标，日常直接双击它启动即可享受跨版本自动保活。
- **macOS / Linux 用户**：正常退出 Antigravity 客户端后执行：
  ```bash
  npm install
  bash install.sh
  ```

<a id="交给你的-ai-agent-自动安装"></a>

### 方式二：直接交给你的 AI Agent 自动安装

如果你已在 Antigravity、Claude Code 或 Cursor 中工作，直接把以下提示词发给智能体即可（在运行中的 Antigravity 对话内执行时，安装器会自动进入**无损预注入模式**生成 `app.asar.staged`，退出重启客户端即生效，绝不强杀宿主）：

```text
请帮我安装 Google Antigravity Chinese Plus：
1. 克隆仓库 https://github.com/mitang-ai/antigravity-chinese-plus.git 到本地合适目录（若已存在则拉取最新）。
2. 进入仓库目录运行 `npm install`、`node cli.js sync-guardian` 与 `node cli.js install --with-plugin`（若客户端不在默认目录且未自动命中，先定位安装路径再通过 `--path "<安装目录>"` 指定）。
3. 完成后运行 `node cli.js status` 核对纯净备份、补丁与插件状态，并提醒我正常重启生效。
```

### 方式三：VS Code 扩展独立安装与 CLI 速查

<details>
<summary><strong>点击展开完整 CLI 命令速查表（含 VS Code 扩展与自愈命令）</strong></summary>

| 命令 | 作用说明 |
| --- | --- |
| `node cli.js install --with-plugin` | 自动探测桌面客户端与 VS Code 扩展，安装汉化补丁与 Plus 控制台插件 |
| `node cli.js sync-guardian` | 同步外置持久化运行中心、`chinese-toolkit` 控制台插件与桌面自愈快捷方式 |
| `node cli.js launch` | 自愈启动：优先原子提交 `app.asar.staged`，检测官方升级或 Plus 新版后自动补齐再启动 |
| `node cli.js manual-install` | 交互式安装向导（多盘符/注册表/快捷方式定位、拖拽路径与托盘进程引导） |
| `node cli.js status` | 查看客户端路径、纯净备份、汉化补丁、实时翻译缓存条数及插件状态 |
| `node cli.js install --path "<目录>"` | 手动指定非标准安装目录或 `app.asar` 文件路径 |
| `node cli.js install:vscode` / `restore:vscode` | 单独安装或无损还原 VS Code Antigravity 扩展汉化 |
| `node cli.js restore` | 根据官方纯净备份 `app.asar.bak` 一键无损还原为英文原版 |

</details>

---

<a id="常见问题-faq"></a>

## 常见问题 (FAQ)

<details>
<summary><strong>1. 官方更新 Antigravity 到新版本后，汉化会失效吗？翻译过的插件缓存会丢吗？</strong></summary>

官方升级会覆盖 `app.asar`，但 Plus 的外置运行中心、控制台插件与实时翻译缓存（`~/.gemini/antigravity/i18n-live-cache.json`）均独立保存在 `~/.gemini/` 下**不会被擦除**。日常点击桌面「Antigravity 中文自愈版」启动，或在侧边栏 Plus 控制台一键恢复即可秒回中文，旧缓存零丢失、零重复请求。

</details>

<details>
<summary><strong>2. Antigravity 没装在 C 盘默认位置，安装脚本能自动找到吗？</strong></summary>

可以。Windows 安装向导自动检索 `AppData`、`Program Files`、C–F 盘常见目录、Windows 注册表、运行中进程路径与快捷方式目标；极端自定义位置也可通过 `--path "<目录>"` 或把安装目录直接拖进 `install.bat` 窗口完成定位。

</details>

<details>
<summary><strong>3. 内置 Google 实时翻译需要 API Key 吗？会不会泄露代码或聊天隐私？</strong></summary>

不需要 API Key。主进程模块 [live-translate-main.js](core/live-translate-main.js) 通过 Electron `net.fetch` 自动继承系统网络代理。前端 [live-translator.js](core/live-translator.js) 严格限定只处理扩展市场详情页、示例提示词和未收录斜杠技能说明，并可在 Plus 控制台随时分项开关或清空缓存；**对话正文、代码、终端与路径绝对不会被读取或发送**。

</details>

<details>
<summary><strong>4. 在 Antigravity 会话内部安装后，为什么重启才生效？</strong></summary>

Windows 文件锁禁止直接覆盖运行中的 `app.asar`。会话内运行会自动进入安全无损预注入模式，生成 `app.asar.staged` 并挂载退出守候；正常完全关闭客户端后通过桌面「Antigravity 中文自愈版」重新打开（或在控制台点击「立即重启软件」）即可在 0.5 秒内完成原子替换。

</details>

<details>
<summary><strong>5. 如何无损恢复回官方原版英文界面？</strong></summary>

在侧边栏 Plus 控制台展开「高级工具 → 还原为官方英文原版」确认，或退出客户端后运行 `uninstall.bat` / `node cli.js restore`，安装器会校验纯净备份 `app.asar.bak` 并完整还原。

</details>

---

## 质量保证、工程工具链与维护记录

- **全链路自动化验证（Windows x64 · Antigravity App `2.43.1` / `2.43.0` / `2.42.0` / `2.41.2`–`2.32.1`）**：
  - `npm run build:dict`：编译产出 **6,294** 条精确词条与 **604** 组级联正则（[dict/zh-CN.json](dict/zh-CN.json) & [dist/zh-CN.bundle.json](dist/zh-CN.bundle.json)），内置同文件重复键、重复正则与捕获组守恒门禁。
  - `npm test`（**聚合 17 套自动化测试**）：涵盖语法编译门禁（含控制台脚本）、UI 黄金语义、三方词库对照（`test-ui-catalogs.js`）、JSDOM 内容隔离与混合语言回归、Swarm 蜂巢图与 Google Cloud 应用页隔离（`test-apps.js`）、极速分桶与斜杠菜单性能基准、ASAR 升级与断电回滚生命周期、VS Code 微代理与远程转发来源校验、Google 实时翻译及 Plus 控制台守护测试（`test-guardian.js`），串联 `tools/ultimate-consistency-audit.js`（46 项静态一致性审计）。
  - 维护与清单核验记录：[维护索引](docs/maintenance/README.md) · [2.43.1 兼容记录](docs/maintenance/antigravity-2.43.1.md) · [2.43.0 维护记录](docs/maintenance/antigravity-2.43.0.md) · [2.42.0 维护记录](docs/maintenance/antigravity-2.42.0.md) · [VS Code 1.14.0 修复记录](docs/maintenance/vscode-1.14.0.md)。`macOS`、`Linux` 及远程 VS Code 转发覆盖范围为跨平台自动化回归与生成包验证。
  - **macOS 应用内更新说明**：Apple Silicon 上汉化重签若导致增量更新验签失败，退出后从 [官方下载](https://antigravity.google/download) 覆盖安装完整版再重新运行汉化即可。

<details>
<summary><strong>点击展开源码结构与开发者效率工具链</strong></summary>

```text
antigravity-chinese-plus/
├── cli.js                                    # 跨平台安装、多路径探测、自愈启动与原子备份还原
├── install.bat / install.sh                  # Windows / macOS / Linux 一键安装入口
├── core/
│   ├── i18n-runtime.js                       # 首字符分桶极速翻译引擎与严密内容保护边界
│   ├── builtin-slash-command-source.js       # 零 Fiber.return 劫持的内置斜杠指令来源校验
│   ├── model-quota-source.js                 # 模型额度窗口与单桶倒计时 React Fiber 真源校验
│   ├── official-plugin-description-source.js # 官方插件简介来源校验
│   ├── live-translate-main.js                # 主进程 Google 免费翻译代理与 ~/.gemini 永久缓存
│   ├── live-translator.js                    # 扩展详情页受控实时翻译、代码块保护与自适应悬浮条
│   ├── guardian-core.js                      # 外置运行中心、自愈重启、VS Code 联动与配置/缓存管理
│   ├── swarm-i18n.js                         # Swarm 面板与蜂巢图隔离翻译引擎
│   └── vscode-patch.js                       # VS Code 扩展与 Webview 微代理本地化
├── dict/
│   ├── src/                                  # 分层词库源码（core / ctx / rules）
│   └── scoped/                               # Swarm、官方插件简介与系统内置斜杠指令词库
├── plugins/chinese-toolkit/                  # 社区中文交互规范与「Plus 中文控制台」Sidecar 驾驶舱
├── test/                                     # 15 套自动化测试套件与 10 份历史版本 UI 哈希清单
└── tools/                                    # build-dict / sync-radar / release-diff / pr-preflight / audit
```

```bash
npm run build:dict   # 编译三层词库并执行重复键、重复正则与捕获组守恒门禁
npm test             # 运行全部 17 套自动化测试与 46 项静态一致性审计
npm run radar        # 一键巡检本机客户端、Plus 仓库、上游版本与 PR 状态
npm run diff:release # 精准差分本机新旧两代官方主 bundle 的 UI 文案与 data-testid 增量
npm run pr:check     # 上游 PR 零缺陷清关门禁
```

</details>

---

## 致谢与开源协议

- **上游致谢**：本项目基于开源项目 [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese)（MIT License）持续同步并扩展构建，感谢原项目维护者与社区贡献者（`a705876883-arch`、`fansID512`、`MizuIro-H`、`tangyixiao`、`Qiinn-71` 等）。在此基础上，本项目扩展了跨版本自愈守护、侧边栏 Plus 控制台、双引擎实时翻译、内置 `/` 指令汉化与静态分桶性能引擎。
- **合规声明**：本项目为社区独立维护的开源工具，与 Google LLC 无任何官方从属或背书关系；`Google`、`Google Antigravity`、`Gemini` 等商标归各自所有者所有。
- **开源协议**：以 [MIT License](LICENSE) 开源发布。

---

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=mitang-ai/antigravity-chinese-plus&type=Date)](https://star-history.com/#mitang-ai/antigravity-chinese-plus&Date)

</div>
