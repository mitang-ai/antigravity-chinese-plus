<div align="center">

<p>
  <img src="docs/assets/hero-banner.jpg" alt="Antigravity Chinese Plus Hero Banner: Dual-Engine Localization, Plus Console & Slash Commands" width="920">
</p>

# Google Antigravity Chinese Plus

**Full-Stack Simplified Chinese Enhanced Edition · Targets Antigravity App `2.43.1` & VS Code Extension `1.14.0`**

<p>
  <a href="https://github.com/mitang-ai/antigravity-chinese-plus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mitang-ai/antigravity-chinese-plus/ci.yml?branch=main&amp;label=CI&amp;logo=github" alt="CI Status"></a>
  <img src="https://img.shields.io/badge/Version-v3.14.2-2563eb" alt="Version v3.14.2">
  <img src="https://img.shields.io/badge/Antigravity_App-2.43.1-10b981" alt="Targets Antigravity 2.43.1">
  <img src="https://img.shields.io/badge/Dict-6%2C294_Exact_%7C_604_Rules-7c3aed" alt="6294 exact entries and 604 rules">
  <img src="https://img.shields.io/badge/Slash_Menu-50%C3%97_Fewer_Events-f59e0b" alt="50x fewer cross-isolation events">
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569" alt="Supported Platforms">
  <img src="https://img.shields.io/badge/Tests-17_Suites%20%7C%2046_Audits-0d9488" alt="17 Test Suites and 46 Audit Checks">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748b" alt="MIT License"></a>
</p>

<p>
  <a href="README.md">简体中文（默认）</a> ·
  <a href="README.en.md"><strong>English</strong></a> ·
  <a href="#core-enhancements">Core Features</a> ·
  <a href="#architecture--verified-performance">Architecture &amp; Speed</a> ·
  <a href="#self-healing-loop--plus-console">Self-Healing Console</a> ·
  <a href="#quick-installation">Quick Install</a> ·
  <a href="#faq">FAQ</a>
</p>

</div>

> [!IMPORTANT]
> **Source-Only & Privacy-First**: This repository distributes open-source scripts and dictionaries only — **never proprietary binaries (`app.asar`)**. User chat content, Monaco code editors, terminal output, and local file paths remain strictly isolated and are never translated, modified, or transmitted externally.
>
> **Native Simplified Chinese Rollout (`2.43.0` / `2.43.1`)**: Google is gradually rolling out built-in UI localization via server-side experiments (`Settings > Appearance > Language`). If your account already receives native Chinese and it meets your needs, you can use it directly or run `node cli.js install:vscode` for the VS Code extension only. If your account is not yet in the rollout, or you still want native desktop menus, built-in `/` slash-command descriptions, live plugin translation, the Plus Sidecar console, and VS Code extension `1.14.0` coverage, this tool remains compatible.

---

<a id="core-enhancements"></a>

## Core Enhancements

Built upon [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese), **Antigravity Chinese Plus** preserves the pristine backup and user-content isolation boundaries while adding five key capabilities:

| Capability | Standard Offline Baseline | Antigravity Chinese Plus |
| --- | --- | --- |
| **1. Cross-Version Self-Healing** | Manual re-install after client updates | **Automatic Recovery**: external persistent runtime + desktop self-healing launcher + atomic 0.5s `app.asar.staged` swap |
| **2. Visual Control Console** | CLI-only management | **Built-in Plus Sidecar Console**: 4-card live telemetry, granular dual-engine switches, 1-click online updates, VS Code sync & safe rollback |
| **3. Plugin & Detail Translation** | Static built-in UI copy only | **Dual-Engine Live Translator**: free Google Translate bridge protecting `<pre>`/`<code>` via `⟦0⟧`, persisted in `~/.gemini` across updates |
| **4. Built-in `/` Slash Commands** | Menu chrome only | **Full localization** of `/goal`, `/compact`, `/swarm`, etc. via React Fiber verification (zero impact on custom skills) |
| **5. Engine Speed & Coverage** | Linear regex scan | **First-Char Bucket + Literal `guard` Engine** (**6.7×** faster regexes, **50×** fewer slash events, zero `Fiber.return` hijack) + **6,294 exact / 604 rules** |

---

<a id="architecture--verified-performance"></a>

## Architecture & Verified Performance

<p align="center">
  <img src="docs/assets/architecture-overview.jpg" alt="Antigravity Chinese Plus Dual-Engine Architecture, React Fiber Verification & Privacy Shield" width="900">
</p>

### Benchmark Results (82-Item `/` Menu + Typing `/goal` Highlight Stress Test)

Starting with `v3.8.1`, Plus overhauled its runtime engine to eliminate slash-menu stutter (see [test-runtime-performance.js](test/test-runtime-performance.js)):

| Benchmark Metric (12 Built-in + 70 Custom Skills) | Legacy Linear Scan | Plus Bucketed Engine | Speedup |
| --- | --- | --- | --- |
| Open `/` slash menu | `161.06 ms` | **`20.64 ms`** | **7.8× faster** |
| Type 4 chars `/goal` with highlight redraws | `951.92 ms` | **`74.68 ms`** | **~16× engine reduction** |
| Cross-isolation `CustomEvent` dispatches | `3,776` | **`76`** | **50× fewer (-98%)** |
| Full-menu synchronous recheck storms | `44` | **`4`** | **1:1 with real commits** |
| Cold regex scan on 80 unseen skill descriptions | `8.70 ms` | **`1.29 ms`** | **6.7× faster** |

### Localization Scope & Safety Guardrails

| Surface | Mechanism | Scope & Guardrails |
| --- | --- | --- |
| Settings, sidebar, permissions, model picker, Swarm hive, Google Cloud Apps | Static exact dict + bucketed regexes + scoped frame injection | **6,294** exact entries & **604** rules covering App `2.43.1` / `2.43.0` Workspace Trust & Restricted Mode, enhanced file viewer, theme apply controls, external image click-to-load, `Models` / `Usage` split, Remote Control instances & VS Code extension `1.14.0` |
| `/` slash commands, model quota, official plugin cards | Zero-hijack React Fiber verification | Verifies system command / built-in window / official catalog ID; preserves verbatim user prose & third-party descriptions |
| Native menus, tray, disconnected & device dialogs | Electron main-process patches | Covers `menu`, `ipcHandlers`, `disconnectedPage`, `deviceChooser`, `signInCallback` |
| Plugin/skill detail pages & Markdown READMEs | Free Google Translate + local cache | Protects `<pre>` and inline `<code>`; granular console toggles, cache clear & bottom-right Original toggle |
| VS Code Antigravity extension (`1.14.0`) | Manifest + local Webview proxy | Supports loopback & `asExternalUri` forwarded HTTPS origins; 1-click sync or restore from the Console |
| **User chat text, Monaco editor, terminals, file trees** | **Hard isolation boundary** | **Never translated, modified, or sent to any external endpoint** |

---

<a id="self-healing-loop--plus-console"></a>

## Self-Healing Loop & Plus Console

<p align="center">
  <img src="docs/assets/install-workflow.jpg" alt="Cross-Version Self-Healing Loop and Plus Sidecar Console" width="900">
</p>

Before patching, the installer validates that `app.asar` is an unmodified upstream binary and locks it as `app.asar.bak` with a SHA-1 fingerprint — **never overwriting your pristine restore baseline with a patched archive**.

### Built-in Plus Sidecar Console Capabilities

| Module | Capabilities |
| --- | --- |
| **Actionable Hero Card** | Distinguishes healthy state, pending restart (`app.asar.staged`), outdated client patch vs. newer local runtime, online releases & post-update recovery |
| **4-Card Live Telemetry** | Displays exact/rule/`/` dictionary counts, live cache entries & size, pristine backup & active `plusVersion`, desktop self-healing shortcut & VS Code status |
| **Granular Dual-Engine Controls** | Independent toggles for auto-recovery, update checks, live translator master switch, **plugin README translation**, **unknown `/` skill fallback** & desktop shortcut |
| **Multi-Target & Safe Rollback** | Mirror acceleration presets, **1-click VS Code sync/restore**, live cache clear, **privacy-redacted diagnostic copy** & double-confirmed graceful rollback to upstream English |

---

<a id="quick-installation"></a>

## Quick Installation

Requires **Node.js >= 18** (initial ASAR packing may download `@electron/asar` via npm/npx).

### Option 1: One-Click Local Install (Recommended)

```bash
git clone https://github.com/mitang-ai/antigravity-chinese-plus.git
cd antigravity-chinese-plus
```

- **Windows**: Double-click **[`install.bat`](install.bat)** in the repo root.
  - Auto-locates installs across `AppData`, drives `C:`–`F:`, Windows Uninstall registry, running processes, and shortcuts (or drag-and-drop custom folders).
  - Creates the desktop **Self-Healing Launcher** shortcut so every launch automatically repairs upstream updates.
- **macOS / Linux**: Quit Antigravity normally, then run:
  ```bash
  npm install
  bash install.sh
  ```

<a id="option-2-let-your-ai-agent-install-it"></a>

### Option 2: Let Your AI Agent Install It

Send this prompt to Antigravity, Claude Code, or Cursor (inside an active Antigravity session, the installer safely stages `app.asar.staged` without force-killing the host):

```text
Please install Google Antigravity Chinese Plus for me:
1. Clone https://github.com/mitang-ai/antigravity-chinese-plus.git into a local folder (or pull the latest if present).
2. Run `npm install`, `node cli.js sync-guardian`, and `node cli.js install --with-plugin` inside the repo (if Antigravity is installed in a custom drive/folder and not auto-detected, locate it first and pass `--path "<install dir>"`).
3. Run `node cli.js status` afterward to verify the backup, patch, and plugin readiness, and tell me when to restart.
```

### Option 3: VS Code Extension & CLI Reference

<details>
<summary><strong>Expand full CLI command reference</strong></summary>

| Command | Purpose |
| --- | --- |
| `node cli.js install --with-plugin` | Auto-detect desktop app & VS Code extension, install patch + Plus Console plugin |
| `node cli.js sync-guardian` | Sync external runtime, Plus Console plugin & desktop self-healing launcher |
| `node cli.js launch` | Self-healing launcher: commits staged swaps first and auto-upgrades before launch |
| `node cli.js manual-install` | Interactive installer with multi-drive/registry scan & drag-and-drop path input |
| `node cli.js status` | Show detected path, pristine backup, live cache count & plugin readiness |
| `node cli.js install --path "<dir>"` | Target a specific custom installation folder or `app.asar` path |
| `node cli.js install:vscode` / `restore:vscode` | Install or restore only the VS Code Antigravity extension localization |
| `node cli.js restore` | Restore desktop & VS Code targets back to pristine upstream English |

</details>

---

<a id="faq"></a>

## FAQ

<details>
<summary><strong>1. Will an official Antigravity update break localization or wipe my translated plugin cache?</strong></summary>

Official updates overwrite `app.asar`, while the Plus external runtime, Sidecar Console, and live cache (`~/.gemini/antigravity/i18n-live-cache.json`) remain untouched under `~/.gemini`. Launch via the desktop self-healing shortcut or click recover in the Sidecar Console to restore Chinese immediately with zero cache loss.

</details>

<details>
<summary><strong>2. What if Antigravity is installed on drive D: or a custom path instead of C:?</strong></summary>

`cli.js` automatically scans `C:`–`F:`, Windows Uninstall registry entries, running process paths, and Desktop/Start Menu shortcuts. You can also pass `--path "<dir>"` or drag the folder directly into the `install.bat` prompt.

</details>

<details>
<summary><strong>3. Does the built-in Google translator need an API key, or touch private chats/code?</strong></summary>

No API key is required. [live-translate-main.js](core/live-translate-main.js) uses Electron's `net.fetch` (inheriting your system proxy). [live-translator.js](core/live-translator.js) strictly scopes itself to marketplace plugin details, suggested prompts, and unknown `/` skill descriptions — chat messages, Monaco editors, terminals, and file paths are never accessed or sent.

</details>

<details>
<summary><strong>4. How do I cleanly revert to upstream English?</strong></summary>

Open the Plus Sidecar Console → Advanced Tools → Restore Upstream English, or quit Antigravity and run `uninstall.bat` / `node cli.js restore`.

</details>

---

## Verification, Tooling & Upstream Attribution

- **Verification Summary (Windows x64 · Antigravity App `2.43.1` / `2.43.0` / `2.42.0` / `2.41.2`–`2.32.1`)**:
  - `npm run build:dict`: Builds **6,294** exact entries and **604** regex rules into [dict/zh-CN.json](dict/zh-CN.json) and [dist/zh-CN.bundle.json](dist/zh-CN.bundle.json) with duplicate-key and duplicate-pattern gates.
  - `npm test` (aggregating 17 test suites): Runs syntax lint (including console UI scripts), golden UI verification, three-way catalog checks (`test-ui-catalogs.js`), JSDOM user-content isolation & mixed-language regressions, Swarm hive & Google Cloud Apps isolation (`test-apps.js`), bucketed performance benchmarks, ASAR backup/upgrade lifecycle, VS Code proxy & forwarded-origin checks, live-translator tests, and Plus Console guardian tests (`test-guardian.js`), followed by 46 static consistency checks in `tools/ultimate-consistency-audit.js`.
  - Inspection records: [Index](docs/maintenance/README.md) · [2.43.1](docs/maintenance/antigravity-2.43.1.md) · [2.43.0](docs/maintenance/antigravity-2.43.0.md) · [2.42.0](docs/maintenance/antigravity-2.42.0.md) · [VS Code 1.14.0](docs/maintenance/vscode-1.14.0.md). macOS, Linux, and remote VS Code forwarded-origin coverage consists of automated regressions and generated-bundle verification.

```bash
npm run build:dict   # Compile layered dictionaries under dict/src/
npm test             # Run all 15 test suites and 45-check consistency audit
npm run radar        # Check local client, Plus repo, upstream & PR status
npm run diff:release # Diff latest two official renderer bundles
npm run pr:check     # Zero-defect upstream PR pre-flight gate
```

### Attribution & License

- **Upstream Attribution**: Built upon and extended from the MIT-licensed project [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese) and its community contributors (`a705876883-arch`, `fansID512`, `MizuIro-H`, `tangyixiao`, `Qiinn-71`, etc.). Plus extends it with the self-healing guardian, Sidecar Control Console, dual-engine live translator, built-in `/` slash command localization, and bucketed high-speed engine.
- **Disclaimer**: Independent community utility, not affiliated with or endorsed by Google LLC.
- **License**: Released under the [MIT License](LICENSE).

---

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=mitang-ai/antigravity-chinese-plus&type=Date)](https://star-history.com/#mitang-ai/antigravity-chinese-plus&Date)

</div>
