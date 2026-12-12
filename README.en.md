<div align="center">

# Google Antigravity Chinese Plus

**Full-Stack Simplified Chinese Enhanced Edition · Targets Antigravity App 2.40.0 & VS Code Extension 1.14.0**
**Self-Healing Guardian · Sidecar Control Console · High-Speed Bucket Engine · `/` Slash Command Translations · Dual-Engine Live Translator**

<p>
  <a href="https://github.com/mitang-ai/antigravity-chinese-plus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mitang-ai/antigravity-chinese-plus/ci.yml?branch=main&amp;label=CI&amp;logo=github" alt="CI Status"></a>
  <img src="https://img.shields.io/badge/Version-v3.10.0-2563eb" alt="Version v3.10.0">
  <img src="https://img.shields.io/badge/Antigravity_App-2.40.0-10b981" alt="Targets Antigravity 2.40.0">
  <img src="https://img.shields.io/badge/Dict-5%2C838_Exact_%7C_486_Rules-7c3aed" alt="5838 exact entries and 486 rules">
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569" alt="Supported Platforms">
  <img src="https://img.shields.io/badge/Tests-15_Suites%20%7C%2045_Audits-0d9488" alt="15 Test Suites and 45 Audit Checks">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f59e0b" alt="MIT License"></a>
</p>

<p>
  <a href="README.md">简体中文（默认）</a> ·
  <a href="README.en.md"><strong>English</strong></a> ·
  <a href="#why-choose-plus">Why Plus</a> ·
  <a href="#plus-sidecar-control-console">Control Console</a> ·
  <a href="#quick-installation">Quick Install</a> ·
  <a href="#faq">FAQ</a>
</p>

</div>

Google Antigravity currently ships without an official Simplified Chinese UI, and marketplace detail pages, built-in slash commands, and frequent silent client updates repeatedly disrupt localization. **Antigravity Chinese Plus** is a source-only enhanced localization toolkit that stays synced with upstream safety boundaries while adding the **self-healing guardian, interactive Sidecar control console, dual-engine live translator, built-in `/` slash command localization, and high-speed regex bucket engine** that power users need every day.

> **Source-Only & Privacy-First**: This repository distributes scripts and dictionaries only — never proprietary binaries (`app.asar`), and never collects or transmits user chat messages, credentials, or source code.

<p align="center">
  <img src="docs/assets/architecture-overview.jpg" alt="Antigravity Chinese Plus Architecture Overview" width="880">
</p>

---

<a id="why-choose-plus"></a>

## Why Choose Plus? (5 Exclusive Enhancements vs. Upstream)

Upstream [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese) focuses on a strictly minimal, offline static baseline. **Plus** continuously syncs those safety guardrails (and contributes general fixes back via PRs) while solving five major day-to-day pain points:

| Dimension | Upstream `antigravity-chinese` (Minimal Offline Baseline) | This Repo `antigravity-chinese-plus` (Enhanced Edition) |
| --- | --- | --- |
| **1. Survives Client Updates** | Manual re-install required after each client update | **Zero-Friction Self-Healing**: external persistent runtime + desktop self-healing launcher + atomic `staged` auto-upgrade |
| **2. Visual Control Console** | CLI-only management | **Built-in Plus Sidecar Console**: 4-card live telemetry, granular dual-engine toggles, online 1-click updates, VS Code sync & safe rollback |
| **3. Marketplace & 3P Plugins** | Never translates third-party descriptions/READMEs | **Dual-Engine Live Translator**: free Google Translate bridge protecting `<pre>`/`<code>`, persisted in `~/.gemini` across updates |
| **4. Built-in `/` Slash Commands** | Menu chrome only; command descriptions stay English | **Full localization** of `/goal`, `/compact`, `/swarm`, etc. via React Fiber `SlashCommandType.SYSTEM` verification (never touches custom skills) |
| **5. Speed & Coverage** | Linear regex scan (5,135 exact / 399 rules) | **v3.8.1+ High-Speed Engine** (first-char static bucketing + literal `guard` **6.7× faster**, **50× fewer** cross-isolation events, zero `Fiber.return` hijack) + **5,838 exact / 486 rules** |

### Localization Scope & Safety Boundaries

| Surface | Mechanism | Scope & Guardrails |
| --- | --- | --- |
| Settings, sidebar, permissions, Swarm hive, onboarding | Static exact dictionary + bucketed regex rules | **5,838** exact entries & **486** regex rules including App 2.40.0 Workspace Browser & Banked resets vault |
| `/` slash command popup & hover cards | Static dict + Fiber provenance + live fallback | Translates descriptions only; command names, `dir="rtl"` paths & React payloads stay intact with zero stutter |
| Native menus, tray, disconnected & device dialogs | Electron main-process patches | Covers `menu`, `ipcHandlers`, `disconnectedPage`, `deviceChooser`, `signInCallback` |
| Plugin/skill detail pages & Markdown READMEs | Free Google Translate + local cache | Protects `<pre>` and inline `<code>`; granular toggles, cache clear & bottom-right Original switch |
| VS Code extension (1.14.0) | Manifest + local Webview proxy | Supports loopback & `asExternalUri` forwarded HTTPS origins; 1-click sync or restore from the Console |
| **User chat text, Monaco editor, terminals, file trees** | **Strict isolation boundary** | **Never translated, modified, or sent to any external endpoint** |

---

<a id="plus-sidecar-control-console"></a>

## Plus Sidecar Control Console

Once installed, the built-in **Antigravity Plus Console** appears in the sidebar so you can manage everything visually:

- **Actionable Hero Card**: Distinguishes healthy state, pending restart (`app.asar.staged`), outdated client patch vs. newer local runtime, online releases, and post-update recovery.
- **4-Card Live Telemetry**: Shows offline dictionary scale (exact / rules / `/` commands), live cache count & size, pristine backup & active `plusVersion`, plus desktop self-healing shortcut and VS Code extension status.
- **Granular Dual-Engine Controls**: Independent switches for auto-recovery on client updates, update checks, Google live translation master switch, plugin README translation, unknown `/` skill fallback, and desktop self-healing shortcut.
- **Maintenance & Safe Rollback**: Mirror acceleration presets, 1-click VS Code extension sync/restore, live cache clearing, **privacy-redacted diagnostic copy** (no paths or user data), and double-confirmed graceful restart rollback to pristine English.

---

## Quick Installation

Requires **Node.js >= 18** (initial ASAR packing may download `@electron/asar` via npm/npx).

### Option 1: Interactive Local Install

1. Clone or download this source repository:
   ```bash
   git clone https://github.com/mitang-ai/antigravity-chinese-plus.git
   cd antigravity-chinese-plus
   ```
2. **Windows**: Double-click **[`install.bat`](install.bat)** in the repository root.
   - **Auto-locates custom installs**: Automatically checks standard `AppData`/`Program Files` paths, drives `C:` through `F:`, Windows Uninstall registry entries, running process paths, and Desktop/Start Menu shortcuts. You can also drag and drop a custom Antigravity folder directly into the prompt.
3. **macOS / Linux**: Quit Antigravity normally, then run:
   ```bash
   npm install
   bash install.sh
   ```

<a id="option-2-let-your-ai-agent-install-it"></a>

### Option 2: Let Your AI Agent Install It

Copy and paste this prompt to your coding agent (running inside an active Antigravity session safely pre-builds `app.asar.staged` without force-killing the host):

```text
Please install Google Antigravity Chinese Plus for me:
1. Clone https://github.com/mitang-ai/antigravity-chinese-plus.git into a local folder (or pull the latest if present).
2. Run `npm install`, `node cli.js sync-guardian`, and `node cli.js install --with-plugin` inside the repo (if Antigravity is installed in a non-standard drive/folder and not auto-detected, locate it first and pass `--path "<install dir>"`).
3. Run `node cli.js status` afterward to verify the backup and patch status, and tell me if I need to restart Antigravity.
```

---

## How Backup, Self-Healing & Persistence Work

<p align="center">
  <img src="docs/assets/install-workflow.jpg" alt="Installation, Pristine Backup and Cross-Version Workflow" width="880">
</p>

Before patching, the installer checks whether `app.asar` is an unpatched upstream binary. Only pristine originals are saved as `app.asar.bak` with a SHA-1 fingerprint (`app.asar.bak.fingerprint`), ensuring an already-patched copy never overwrites your clean restore baseline.

### CLI Reference (`cli.js`)

| Command | Purpose |
| --- | --- |
| `node cli.js install --with-plugin` | Auto-detect desktop app and VS Code extension, install patch + Plus Console plugin |
| `node cli.js sync-guardian` | Sync external runtime, Plus Console plugin & desktop self-healing launcher |
| `node cli.js launch` | Self-healing launcher: commits staged swaps first and upgrades patches before launching |
| `node cli.js manual-install` | Interactive installer (multi-drive/registry/shortcut scan, drag-and-drop path & tray exit helper) |
| `node cli.js status` | Show detected path, backup status, live translator cache count & plugin readiness |
| `node cli.js install --path "<dir>"` | Target a specific custom installation folder or `app.asar` file |
| `node cli.js restore` | Restore desktop & VS Code targets back to pristine upstream English |
| `node cli.js install:vscode` / `restore:vscode` | Install or restore only the VS Code extension localization |

---

## FAQ

<details>
<summary><strong>1. Will an official Antigravity update break the localization, and will my translated plugin details be lost?</strong></summary>

Official updates overwrite `app.asar`, while the Plus external runtime, Sidecar console, and live cache (`~/.gemini/antigravity/i18n-live-cache.json`) remain untouched under `~/.gemini`. Launch via the desktop self-healing shortcut or click recover in the Sidecar Console to restore Chinese immediately with zero cache loss.

</details>

<details>
<summary><strong>2. What if Antigravity is installed on drive D: or a custom path instead of C:?</strong></summary>

`cli.js` automatically scans `C:`–`F:` common folders, Windows registry entries, active process paths, and Desktop/Start Menu `.lnk` shortcuts. You can also pass `--path "<dir>"` or drag the folder into the `install.bat` prompt.

</details>

<details>
<summary><strong>3. Does the built-in Google translator need an API key, or send my private chats/code?</strong></summary>

No API key is needed. The main-process bridge ([live-translate-main.js](core/live-translate-main.js)) uses Electron's `net.fetch` (respecting your system proxy). The renderer module ([live-translator.js](core/live-translator.js)) strictly limits scope to marketplace plugin details, suggested prompts, and unknown slash command descriptions — your chat messages, Monaco code editor, terminals, and file paths are never accessed or sent.

</details>

---

## Verification, Architecture & Upstream Attribution

- **Verification Summary (Windows x64 · Antigravity App 2.40.0 / 2.39.0 / 2.38.0–2.32.1)**:
  - `npm run build:dict`: Builds **5,838** exact entries and **486** regex rules into [dict/zh-CN.json](dict/zh-CN.json) and [dist/zh-CN.bundle.json](dist/zh-CN.bundle.json), gated by duplicate-key and duplicate-pattern checks.
  - `npm test` (aggregating 15 test suites): Runs syntax lint, golden UI verification, JSDOM user-content isolation, Swarm panel isolation, bucketed scan performance benchmarks, ASAR backup/upgrade lifecycle, VS Code proxy & forwarded-origin checks, live-translator unit tests, and persistent guardian/console checks (`test-guardian.js`), followed by 45 static consistency checks in `tools/ultimate-consistency-audit.js`.
  - See [docs/maintenance/antigravity-2.40.0.md](docs/maintenance/antigravity-2.40.0.md), [docs/maintenance/antigravity-2.39.0.md](docs/maintenance/antigravity-2.39.0.md), and [docs/maintenance/antigravity-2.38.0.md](docs/maintenance/antigravity-2.38.0.md). macOS, Linux, and remote VS Code forwarded-origin coverage consists of automated regressions and generated-bundle verification.

```bash
npm run build:dict   # Compile layered dictionaries under dict/src/
npm test             # Run all 15 test suites and 45-check consistency audit
npm run radar        # Check local client, Plus repo, upstream & PR status
npm run diff:release # Diff latest two official renderer bundles
npm run pr:check     # Zero-defect upstream PR pre-flight gate
```

### Attribution & License

- **Upstream Attribution**: Built upon and extended from the MIT-licensed open-source project [yiheng8023/antigravity-chinese](https://github.com/yiheng8023/antigravity-chinese) and its community contributors (`a705876883-arch`, `fansID512`, `MizuIro-H`, `tangyixiao`, `Qiinn-71`, etc.). This Plus edition adds the self-healing guardian, Sidecar Control Console, dual-engine live translator, built-in `/` slash command localization, and high-speed bucketed regex engine while contributing general fixes back upstream.
- **Disclaimer**: Independent community utility, not affiliated with or endorsed by Google LLC.
- **License**: Released under the [MIT License](LICENSE).

---

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=mitang-ai/antigravity-chinese-plus&type=Date)](https://star-history.com/#mitang-ai/antigravity-chinese-plus&Date)

</div>
