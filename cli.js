#!/usr/bin/env node

/**
 * Antigravity Chinese Localization CLI
 * Cross-platform patcher and lifecycle manager (Windows / macOS / Linux)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// 当在 Electron (如 Antigravity.exe + ELECTRON_RUN_AS_NODE=1 Sidecar) 中运行时，
// 关闭内置 .asar 虚拟文件系统拦截，确保 fs.statSync(app.asar).isFile() 与文件读写作用于物理包。
process.noAsar = true;
const { execSync, execFileSync } = require('child_process');
const { getUnpackArgs, verifyUnpackedOutput, extractFileFromAsar } = require('./core/asar-unpack');
const { patchSwarmFrames } = require('./core/swarm-frame-patch');
const { installOfficialPluginDescriptionSourceCheck } = require('./core/official-plugin-description-source');
const { installUiSourceChecks } = require('./core/ui-source-checks');
const { installBuiltinSlashDescriptionSourceCheck } = require('./core/builtin-slash-command-source');
const { installModelQuotaSourceCheck } = require('./core/model-quota-source');
const guardianCore = require('./core/guardian-core');

const PROJECT_ROOT = __dirname;
const CURRENT_PLUS_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')).version || '0.0.0';
  } catch (_) {
    return '0.0.0';
  }
})();
const DICT_PATH = path.join(PROJECT_ROOT, 'dict', 'zh-CN.json');
const RUNTIME_PATH = path.join(PROJECT_ROOT, 'core', 'i18n-runtime.js');
const LIVE_TRANSLATOR_PATH = path.join(PROJECT_ROOT, 'core', 'live-translator.js');
const LIVE_TRANSLATE_MAIN_PATH = path.join(PROJECT_ROOT, 'core', 'live-translate-main.js');
const {
  findVsCodeExtensionDir,
  isVsCodeExtensionPatched,
  installVsCodePatch,
  restoreVsCodePatch
} = require('./core/vscode-patch');

function detectWindowsExtraAsarPaths() {
  if (os.platform() !== 'win32') return [];
  const discovered = [];
  const addCandidateDir = (dirOrExe) => {
    if (!dirOrExe || typeof dirOrExe !== 'string') return;
    let clean = dirOrExe.trim().replace(/^["']|["']$/g, '').split(',')[0].trim();
    if (!clean) return;
    if (/\.exe$/i.test(clean)) clean = path.dirname(clean);
    discovered.push(path.join(clean, 'resources', 'app.asar'));
    discovered.push(path.join(clean, 'app.asar'));
  };

  // 1. 探测常见多盘符安装位置 (C/D/E/F)
  for (const drive of ['C:', 'D:', 'E:', 'F:']) {
    for (const sub of [
      'Antigravity',
      'antigravity',
      path.join('Programs', 'antigravity'),
      path.join('Program Files', 'antigravity'),
      path.join('Program Files', 'Google Antigravity'),
      path.join('Software', 'Antigravity')
    ]) {
      discovered.push(path.join(drive + path.sep, sub, 'resources', 'app.asar'));
    }
  }

  // 2. 通过正在运行的进程路径 / Windows 注册表 / 开始菜单及桌面快捷方式精确定位
  try {
    const psCmd = [
      "$paths = New-Object System.Collections.Generic.List[string];",
      "Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | ForEach-Object { if ($_.Path) { $paths.Add($_.Path) } };",
      "foreach ($reg in @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*')) {",
      "  Get-ItemProperty $reg -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*Antigravity*' } | ForEach-Object {",
      "    if ($_.InstallLocation) { $paths.Add($_.InstallLocation) }",
      "    if ($_.DisplayIcon) { $paths.Add($_.DisplayIcon) }",
      "  }",
      "};",
      "$lnkDirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms'));",
      "$ws = New-Object -ComObject WScript.Shell -ErrorAction SilentlyContinue;",
      "if ($ws) {",
      "  foreach ($d in $lnkDirs) {",
      "    if ($d -and (Test-Path $d)) {",
      "      Get-ChildItem -Path $d -Filter '*Antigravity*.lnk' -Recurse -ErrorAction SilentlyContinue | ForEach-Object {",
      "        try { $t = $ws.CreateShortcut($_.FullName).TargetPath; if ($t) { $paths.Add($t) } } catch {}",
      "      }",
      "    }",
      "  }",
      "};",
      "$paths | Select-Object -Unique"
    ].join(' ');
    const out = execSync(`powershell -NoProfile -NonInteractive -Command "${psCmd.replace(/"/g, '\\"')}"`, {
      encoding: 'utf8',
      timeout: 3500,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    for (const line of out.split(/\r?\n/)) {
      addCandidateDir(line);
    }
  } catch (_) {}

  return Array.from(new Set(discovered));
}

// Platform paths
function getCandidateAsarPaths(platform = os.platform(), homedir = os.homedir()) {

  if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(homedir, 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    return [
      path.join(localAppData, 'Programs', 'antigravity', 'resources', 'app.asar'),
      path.join(programFiles, 'antigravity', 'resources', 'app.asar'),
      path.join(programFiles, 'Google Antigravity', 'resources', 'app.asar'),
      path.join(homedir, 'AppData', 'Roaming', 'antigravity', 'resources', 'app.asar'),
    ];
  } else if (platform === 'darwin') {
    return [
      '/Applications/Antigravity.app/Contents/Resources/app.asar',
      path.join(homedir, 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app.asar'),
    ];
  } else {
    // Linux
    const applicationsDir = path.join(homedir, 'Applications');
    const portableParents = new Set([
      path.join(applicationsDir, 'Portable'),
      applicationsDir,
      path.dirname(PROJECT_ROOT),
    ]);
    const portableNames = ['Antigravity', 'antigravity', `Antigravity-${process.arch}`];
    return [
      '/opt/antigravity/resources/app.asar',
      '/usr/lib/antigravity/resources/app.asar',
      '/usr/share/antigravity/resources/app.asar',
      path.join(homedir, '.local', 'share', 'antigravity', 'resources', 'app.asar'),
      ...Array.from(portableParents).flatMap(parent =>
        portableNames.map(name => path.join(parent, name, 'resources', 'app.asar'))
      ),
    ];
  }
}

function cleanupOrphanPublishTemps(resourcesDir) {
  try {
    for (const entry of fs.readdirSync(resourcesDir)) {
      if (entry.startsWith('.__asar_publish_tmp_')) {
        try { fs.rmSync(path.join(resourcesDir, entry), { force: true }); } catch (_) {}
      }
    }
  } catch (_) {}
}

// 冷启动断电与异常中断自愈守卫 (Cold-Boot Crash-Resilient Auto-Healing)
function tryRecoverSwappedAsar(targetAsarPath) {
  if (!targetAsarPath) return false;
  const resourcesDir = path.dirname(targetAsarPath);
  const swapOldPath = path.join(resourcesDir, 'app.asar.swap-old');
  if (!fs.existsSync(targetAsarPath) && fs.existsSync(swapOldPath)) {
    try {
      fs.renameSync(swapOldPath, targetAsarPath);
      cleanupOrphanPublishTemps(resourcesDir);
      console.log(`🛡️ [冷启动崩溃自愈] 检测到断电/异常中断遗留的暂存文件 ${swapOldPath}，已自动安全复原为 ${targetAsarPath}！`);
      return true;
    } catch (e) {
      try {
        fs.copyFileSync(swapOldPath, targetAsarPath);
        fs.rmSync(swapOldPath, { force: true });
        cleanupOrphanPublishTemps(resourcesDir);
        console.log(`🛡️ [冷启动崩溃自愈] 通过降级复制成功复原 ${targetAsarPath}！`);
        return true;
      } catch (copyErr) {}
    }
  }
  return false;
}

function findAsarPath(customPath) {
  if (customPath) {
    let cleanCustom = customPath.trim().replace(/^["']|["']$/g, '');
    if (/\.exe$/i.test(cleanCustom)) cleanCustom = path.dirname(cleanCustom);
    const resolved = path.resolve(cleanCustom);
    const isDirectory = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory();
    const candidates = isDirectory ? [
      path.join(resolved, 'resources', 'app.asar'),
      path.join(resolved, 'app.asar'),
      path.join(resolved, 'Contents', 'Resources', 'app.asar')
    ] : [resolved];
    for (const candidate of candidates) {
      tryRecoverSwappedAsar(candidate);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }

    console.error(`❌ 指定路径未找到 app.asar: ${customPath}`);
    process.exit(1);
  }

  const candidates = getCandidateAsarPaths();
  for (const p of candidates) {
    tryRecoverSwappedAsar(p);
    if (fs.existsSync(p) && fs.statSync(p, { throwIfNoEntry: false })?.isFile()) {
      return p;
    }
  }
  if (os.platform() === 'win32') {
    for (const p of detectWindowsExtraAsarPaths()) {
      tryRecoverSwappedAsar(p);
      if (fs.existsSync(p) && fs.statSync(p, { throwIfNoEntry: false })?.isFile()) {
        return p;
      }
    }
  }
  return null;
}

function isProcessRunning() {
  const platform = os.platform();
  try {
    if (platform === 'win32') {
      const stdout = execSync('tasklist /FI "IMAGENAME eq Antigravity.exe" /NH', { encoding: 'utf-8' });
      return stdout.toLowerCase().includes('antigravity.exe');
    } else {
      const stdout = execSync('pgrep -i antigravity || true', { encoding: 'utf-8' });
      return stdout.trim().length > 0;
    }
  } catch (e) {
    return false;
  }
}

function isProtectedEnvironment() {
  return Boolean(
    process.env.ANTIGRAVITY_AGENT ||
    process.env.ANTIGRAVITY_CONVERSATION_ID ||
    process.env.ANTIGRAVITY_AGENTAPI_EXE ||
    process.env.AGY_NO_KILL === '1' ||
    process.env.NODE_ENV === 'test'
  );
}

function confirmCloseClient(appName = 'Antigravity') {
  if (isProtectedEnvironment()) {
    console.warn(`\n🛡️ [安全保护拦截] 当前正运行于 ${appName} 智能体会话/受保护环境中，绝对禁止强杀或关闭宿主客户端！`);
    return false;
  }

  const args = process.argv.slice(2);
  if (args.includes('--force') || args.includes('-f') || args.includes('-y') || args.includes('--yes')) {
    return true;
  }

  if (!process.stdin.isTTY) {
    console.error(`\n⚠️ 检测到 ${appName} 客户端当前正在运行！`);
    console.error(`为保护未保存的工作，安装器已安全暂停。请先手动退出客户端，或附加 --force 参数执行。`);
    return false;
  }

  console.log(`\n⚠️ 检测到 ${appName} 客户端当前正在运行！`);
  console.log(`为避免文件写入冲突并保护您正在进行的对话与未保存工作，请确认是否允许关闭客户端继续？`);
  process.stdout.write(`👉 输入 [y/N] 确认关闭并继续 (默认 N 取消): `);

  try {
    const buffer = Buffer.alloc(1024);
    const bytesRead = fs.readSync(0, buffer, 0, 1024, null);
    const answer = buffer.toString('utf8', 0, bytesRead).trim().toLowerCase();
    if (answer === 'y' || answer === 'yes') {
      return true;
    }
  } catch (e) {}

  return false;
}

function closeAntigravitySafely() {
  // 安全铁律：严禁在 Antigravity 智能体会话内部或显式保护模式下强杀自身宿主进程！
  if (isProtectedEnvironment()) {
    console.warn('🛡️ [安全保护拦截] 检测到当前运行于 Antigravity 智能体会话或受保护环境中，已严正拦截强杀宿主进程，防止会话与客户端崩溃！');
    return false;
  }

  try {
    if (os.platform() === 'win32') {
      execSync('taskkill /F /IM Antigravity.exe', { stdio: 'ignore' });
    } else {
      execSync('pkill -i antigravity || true', { stdio: 'ignore' });
    }
    return true;
  } catch (e) {
    return false;
  }
}

function findAsarExecutableOnPath() {
  const pathEnv = process.env.PATH || process.env.Path || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32' ? ['asar.cmd', 'asar.exe', 'asar'] : ['asar'];
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
      } catch (_) {}
    }
  }
  return null;
}

// 计算 ASAR 内容身份与指纹，用于版本化纯净备份及事务全链路校验
function getFileIdentity(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    return {
      size: buf.length,
      fp: crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16),
      sha256: crypto.createHash('sha256').update(buf).digest('hex')
    };
  } catch (e) {
    return null;
  }
}

function getAsarFingerprint(asarPath) {
  return getFileIdentity(asarPath)?.fp || null;
}

function findAsarEntry() {
  const pkgCandidates = [
    path.join(__dirname, 'node_modules', '@electron', 'asar', 'package.json')
  ];
  try {
    pkgCandidates.push(require.resolve('@electron/asar/package.json'));
  } catch (_) {}
  for (const pkgPath of pkgCandidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const asarPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const rawBin = typeof asarPkg.bin === 'string'
        ? asarPkg.bin
        : (asarPkg.bin && asarPkg.bin.asar) || 'bin/asar.js';
      const entry = path.resolve(path.dirname(pkgPath), rawBin);
      if (fs.existsSync(entry)) return entry;
    } catch (_) {}
  }
  return null;
}

function runAsarCli(asarArgs, options = {}) {
  const stdio = options.stdio !== undefined ? options.stdio : 'inherit';
  const asarEntry = findAsarEntry();
  if (asarEntry) {
    const nodeInfo = guardianCore.resolveNodeExecutable();
    const env = { ...process.env };
    if (nodeInfo.isElectronNode) env.ELECTRON_RUN_AS_NODE = '1';
    execFileSync(nodeInfo.command, [asarEntry, ...asarArgs], { stdio, env });
    return;
  }
  const pathAsar = findAsarExecutableOnPath();
  if (pathAsar) {
    execFileSync(pathAsar, asarArgs, { stdio, shell: os.platform() === 'win32' });
    return;
  }
  const npxCmd = os.platform() === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(npxCmd, ['-y', '@electron/asar@3.2.14', ...asarArgs], {
    stdio,
    shell: os.platform() === 'win32'
  });
}

function ensureAsarTool() {
  if (findAsarEntry() || findAsarExecutableOnPath()) return true;
  try {
    execSync('npx --version', { stdio: 'ignore' });
    return true;
  } catch (e) {
    console.error('❌ 需要系统中安装 Node.js 和 npx 工具。');
    process.exit(1);
  }
}

function getBundleScript() {
  const dictContent = fs.readFileSync(DICT_PATH, 'utf-8');
  const runtimeContent = fs.readFileSync(RUNTIME_PATH, 'utf-8');
  const liveTranslatorContent = fs.existsSync(LIVE_TRANSLATOR_PATH)
    ? fs.readFileSync(LIVE_TRANSLATOR_PATH, 'utf-8')
    : '';
  const pluginDescriptions = fs.readFileSync(path.join(PROJECT_ROOT, 'dict/scoped/official-plugin-descriptions.json'), 'utf-8');
  const slashDescriptionsPath = path.join(PROJECT_ROOT, 'dict/scoped/builtin-slash-descriptions.json');
  const slashDescriptions = fs.existsSync(slashDescriptionsPath)
    ? fs.readFileSync(slashDescriptionsPath, 'utf-8')
    : '{}';
  const appsDictPath = path.join(PROJECT_ROOT, 'dict/scoped/google-cloud-apps.json');
  const appsTitle = fs.existsSync(appsDictPath)
    ? JSON.parse(fs.readFileSync(appsDictPath, 'utf-8')).title
    : null;
  const checkPluginSource = `(${installOfficialPluginDescriptionSourceCheck})(${pluginDescriptions.trim()});`;
  const checkSlashSource = `(${installBuiltinSlashDescriptionSourceCheck})(${slashDescriptions.trim()});`;
  const checkQuotaSource = `(${installModelQuotaSourceCheck})();`;
  const checkUiSource = `(${installUiSourceChecks})();`;

  return `
// --- Antigravity Chinese Localization Injection Start ---
(function() {
  try {
    var __agyData = ${dictContent.trim()};
    var __agyPluginDescs = ${pluginDescriptions.trim()};
    var __agySlashDescs = ${slashDescriptions.trim()};
    var __agyAppsTitle = ${JSON.stringify(appsTitle)};
    var __agyRuntimeCode = null;
    var __agyLiveCode = null;
    var __agyExtCheckPlugin = null;
    var __agyExtCheckSlash = null;
    var __agyExtCheckQuota = null;
    var __agyExtCheckUi = null;

    // 持久化外置热加载层：优先读取用户目录 ~/.gemini/antigravity-chinese-plus/runtime/ 下的新版词库与运行时，
    // 即使客户端升级或仅需词库热修补也能优先命中外置新版，失败时无缝回退至内嵌离线版本。
    try {
      if (typeof require === 'function') {
        var __fs = require('fs');
        var __path = require('path');
        var __os = require('os');
        var __plusHome = process.env.AGY_PLUS_HOME || __path.join(__os.homedir(), '.gemini', 'antigravity-chinese-plus');
        var __rtDir = __path.join(__plusHome, 'runtime');
        var __extDictFile = __path.join(__rtDir, 'dict', 'zh-CN.json');
        if (__fs.existsSync(__extDictFile)) {
          var __parsedDict = JSON.parse(__fs.readFileSync(__extDictFile, 'utf8'));
          if (__parsedDict && __parsedDict.exact) __agyData = __parsedDict;
        }
        var __extPluginFile = __path.join(__rtDir, 'dict', 'scoped', 'official-plugin-descriptions.json');
        if (__fs.existsSync(__extPluginFile)) {
          var __parsedPlugin = JSON.parse(__fs.readFileSync(__extPluginFile, 'utf8'));
          if (__parsedPlugin && typeof __parsedPlugin === 'object') {
            __agyPluginDescs = __parsedPlugin;
            var __extPluginSrcMod = require(__path.join(__rtDir, 'core', 'official-plugin-description-source.js'));
            if (__extPluginSrcMod && typeof __extPluginSrcMod.installOfficialPluginDescriptionSourceCheck === 'function') {
              __agyExtCheckPlugin = '(' + __extPluginSrcMod.installOfficialPluginDescriptionSourceCheck + ')(' + JSON.stringify(__agyPluginDescs) + ');';
            }
          }
        }
        var __extSlashFile = __path.join(__rtDir, 'dict', 'scoped', 'builtin-slash-descriptions.json');
        if (__fs.existsSync(__extSlashFile)) {
          var __parsedSlash = JSON.parse(__fs.readFileSync(__extSlashFile, 'utf8'));
          if (__parsedSlash && typeof __parsedSlash === 'object') {
            __agySlashDescs = __parsedSlash;
            var __extSlashSrcMod = require(__path.join(__rtDir, 'core', 'builtin-slash-command-source.js'));
            if (__extSlashSrcMod && typeof __extSlashSrcMod.installBuiltinSlashDescriptionSourceCheck === 'function') {
              __agyExtCheckSlash = '(' + __extSlashSrcMod.installBuiltinSlashDescriptionSourceCheck + ')(' + JSON.stringify(__agySlashDescs) + ');';
            }
          }
        }
        var __extQuotaSrcFile = __path.join(__rtDir, 'core', 'model-quota-source.js');
        if (__fs.existsSync(__extQuotaSrcFile)) {
          var __extQuotaSrcMod = require(__extQuotaSrcFile);
          if (__extQuotaSrcMod && typeof __extQuotaSrcMod.installModelQuotaSourceCheck === 'function') {
            __agyExtCheckQuota = '(' + __extQuotaSrcMod.installModelQuotaSourceCheck + ')();';
          }
        }
        var __extAppsFile = __path.join(__rtDir, 'dict', 'scoped', 'google-cloud-apps.json');
        if (__fs.existsSync(__extAppsFile)) {
          var __parsedApps = JSON.parse(__fs.readFileSync(__extAppsFile, 'utf8'));
          if (__parsedApps && Array.isArray(__parsedApps.title)) __agyAppsTitle = __parsedApps.title;
        }
        var __extUiSrcFile = __path.join(__rtDir, 'core', 'ui-source-checks.js');
        if (__fs.existsSync(__extUiSrcFile)) {
          var __extUiSrcMod = require(__extUiSrcFile);
          if (__extUiSrcMod && typeof __extUiSrcMod.installUiSourceChecks === 'function') {
            __agyExtCheckUi = '(' + __extUiSrcMod.installUiSourceChecks + ')();';
          }
        }
        var __extRuntimeFile = __path.join(__rtDir, 'core', 'i18n-runtime.js');
        if (__fs.existsSync(__extRuntimeFile)) {
          __agyRuntimeCode = __fs.readFileSync(__extRuntimeFile, 'utf8');
        }
        var __extLiveFile = __path.join(__rtDir, 'core', 'live-translator.js');
        if (__fs.existsSync(__extLiveFile)) {
          __agyLiveCode = __fs.readFileSync(__extLiveFile, 'utf8');
        }
      }
    } catch (_extErr) {}

    window.__AGY_I18N_DATA__ = __agyData;
    window.__AGY_I18N_DATA__.officialPluginDescriptions = __agyPluginDescs;
    window.__AGY_I18N_DATA__.builtinSlashDescriptions = __agySlashDescs;
    window.__AGY_I18N_DATA__.appsTitle = __agyAppsTitle;

    if (__agyRuntimeCode) {
      new Function(__agyRuntimeCode)();
    } else {
      ${runtimeContent}
    }
    if (__agyLiveCode) {
      new Function(__agyLiveCode)();
    } else {
      ${liveTranslatorContent}
    }
    if (window.top === window) {
      var __finalCheckPlugin = __agyExtCheckPlugin || ${JSON.stringify(checkPluginSource)};
      var __finalCheckSlash = __agyExtCheckSlash || ${JSON.stringify(checkSlashSource)};
      var __finalCheckQuota = __agyExtCheckQuota || ${JSON.stringify(checkQuotaSource)};
      var __finalCheckUi = __agyExtCheckUi || ${JSON.stringify(checkUiSource)};
      require('electron').webFrame.executeJavaScript(__finalCheckPlugin + '\\n' + __finalCheckSlash + '\\n' + __finalCheckQuota + '\\n' + __finalCheckUi).then(function() {
        document.querySelectorAll('[data-testid="model-quota-panel"], [data-testid="plugin-suggestion-card"], [data-testid="plugin-suggestion-card-unavailable"], [data-testid="conversation-row-sidebar"][data-subtext] span.flex-1.truncate')
          .forEach(function(el) { if (window.__AGY_TRANSLATE_EL__) window.__AGY_TRANSLATE_EL__(el); });
      }).catch(() => {});
    }
  } catch(e) {
    console.error('[AGY-i18n] Runtime Injection Error:', e);
  }
})();
// --- Antigravity Chinese Localization Injection End ---
`;
}

function patchMenuFile(menuFilePath) {
  if (!fs.existsSync(menuFilePath)) return;
  let content = fs.readFileSync(menuFilePath, 'utf-8');
  
  const replacements = [
    { from: "'New Window'", to: "'新建窗口'" },
    { from: '"New Window"', to: '"新建窗口"' },
    { from: "'Docs'", to: "'官方文档'" },
    { from: '"Docs"', to: '"官方文档"' },
    { from: "'Command Palette'", to: "'命令面板'" },
    { from: '"Command Palette"', to: '"命令面板"' },
    { from: "'Maximize'", to: "'最大化'" },
    { from: '"Maximize"', to: '"最大化"' },
    { from: "'Minimize'", to: "'最小化'" },
    { from: '"Minimize"', to: '"最小化"' },
    { from: "'Close Window'", to: "'关闭窗口'" },
    { from: '"Close Window"', to: '"关闭窗口"' },
    { from: "'Toggle Full Screen'", to: "'切换全屏'" },
    { from: '"Toggle Full Screen"', to: '"切换全屏"' },
    { from: "'Zoom In'", to: "'放大'" },
    { from: '"Zoom In"', to: '"放大"' },
    { from: "'Zoom Out'", to: "'缩小'" },
    { from: '"Zoom Out"', to: '"缩小"' },
    { from: "'Reset Zoom'", to: "'重置缩放'" },
    { from: '"Reset Zoom"', to: '"重置缩放"' },
    { from: "'Toggle Developer Tools'", to: "'切换开发者工具'" },
    { from: '"Toggle Developer Tools"', to: '"切换开发者工具"' },
    { from: 'updater_1.MenuUpdateStep.CheckForUpdates', to: '"检查更新"' },
    { from: "'Connect to WSL'", to: "'连接到 WSL'" },
    { from: '"Connect to WSL"', to: '"连接到 WSL"' },
    { from: "'Reopen Locally'", to: "'在本地重新打开'" },
    { from: '"Reopen Locally"', to: '"在本地重新打开"' },
  ];

  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }

  fs.writeFileSync(menuFilePath, content, 'utf-8');
}

function patchIpcHandlersFile(ipcFilePath) {
  if (!fs.existsSync(ipcFilePath)) return;
  let content = fs.readFileSync(ipcFilePath, 'utf-8');
  const replacements = [
    { from: "'Open workspace'", to: "'打开工作区'" },
    { from: '"Open workspace"', to: '"打开工作区"' },
    { from: "'Open workspaces'", to: "'打开多个工作区'" },
    { from: '"Open workspaces"', to: '"打开多个工作区"' },
    { from: "'Folder is on the Windows filesystem'", to: "'文件夹位于 Windows 文件系统上'" },
    { from: '"Folder is on the Windows filesystem"', to: '"文件夹位于 Windows 文件系统上"' },
    { from: "'Select Download Folder'", to: "'选择下载文件夹'" },
    { from: '"Select Download Folder"', to: '"选择下载文件夹"' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }

  // 深度注入：原生右键上下文菜单（Native Context Menu）多语言拦截守卫
  const contextMenuHeader = 'function buildContextMenuTemplate(items, onSelect) {';
  if (content.includes(contextMenuHeader)) {
    // 动态聚合词典中所有的短 UI 标签，实现原生右键菜单全量覆盖
    const baseMenuMap = {
      // 基础编辑与文本操作
      'Cut': '剪切',
      'Copy': '复制',
      'Paste': '粘贴',
      'Select All': '全选',
      'Undo': '撤销',
      'Redo': '重做',

      // 会话与项目上下文
      'Rename': '重命名',
      'Mark Unread': '标记为未读',
      'Mark Read': '标记为已读',
      'Split': '拆分',
      'Archive': '归档',
      'Delete': '删除',
      'View Debug': '查看调试信息',
      'Share': '分享',
      'Pin': '置顶',
      'Unpin': '取消置顶',
      'Duplicate': '创建副本',

      // 复制二级子菜单 (Copy Submenu)
      'Conversation Name': '会话名称',
      'Conversation ID': '会话 ID',
      'Project Name': '项目名称',
      'Project ID': '项目 ID',
      'File Path': '文件路径',
      'Relative Path': '相对路径',
      'Branch Name': '分支名称',
      'Commit Hash': '提交哈希',
      'Copy Path': '复制路径',
      'Copy Relative Path': '复制相对路径',
      'Copy Link': '复制链接',
      'Copy Markdown': '复制 Markdown',
      'Copy Content': '复制内容',

      // 拆分二级子菜单 (Split Submenu)
      'Split Right': '向右拆分',
      'Split Down': '向下拆分',
      'Split Up': '向上拆分',
      'Split Left': '向左拆分',
      'Replace With New': '替换为新会话',
      'Replace with New': '替换为新会话',
      'Replace with new': '替换为新会话',
      'Move to Group': '移动到分组',
      'Move to group': '移动到分组',

      // 标签页与窗口管理
      'Close': '关闭',
      'Close Others': '关闭其他',
      'Close to the Right': '关闭右侧',
      'Close Saved': '关闭已保存',
      'Close All': '全部关闭',
      'Open in New Window': '在新窗口中打开',
      'Open in Browser': '在浏览器中打开',
      'Show in File Explorer': '在文件资源管理器中显示',
      'Show in Explorer': '在文件资源管理器中显示',
      'Reveal in File Explorer': '在文件资源管理器中显示',
      'Open in File Explorer': '在文件资源管理器中打开',
      'Show in Finder': '在访达中显示',
      'Reveal in Finder': '在访达中显示',
      'Show in File Manager': '在文件管理器中显示'
    };

    // 尝试融合编译好的 zh-CN 字典短词条
    const mergedMap = {};
    if (fs.existsSync(DICT_PATH)) {
      try {
        const d = JSON.parse(fs.readFileSync(DICT_PATH, 'utf-8'));
        if (d && d.exact) {
          for (const [k, v] of Object.entries(d.exact)) {
            if (k.length > 0 && k.length <= 40 && typeof v === 'string') {
              mergedMap[k] = v;
            }
          }
        }
      } catch (_) {}
    }
    Object.assign(mergedMap, baseMenuMap);

    const injection = `
const __AGY_CONTEXT_MENU_MAP__ = ${JSON.stringify(mergedMap)};
function __agyTranslateContextLabel__(lbl) {
  if (!lbl || typeof lbl !== 'string') return lbl;
  return __AGY_CONTEXT_MENU_MAP__[lbl] || lbl;
}
`;
    // 若已注入过旧版本，先剥离
    const existingInjectionRegex = /\n?const __AGY_CONTEXT_MENU_MAP__ = [\s\S]*?function __agyTranslateContextLabel__[\s\S]*?\n}\n/g;
    if (existingInjectionRegex.test(content)) {
      content = content.replace(existingInjectionRegex, '');
    }
    content = injection + content;
    content = content.split("label: item.label ?? ''").join("label: __agyTranslateContextLabel__(item.label ?? '')");
  }

  // 注入 Google 免费实时翻译主进程 IPC（幂等清理旧段落后挂载）
  const liveMarkerRegex = /\n?\/\/ --- Antigravity Live Translate IPC Start ---[\s\S]*?\/\/ --- Antigravity Live Translate IPC End ---(?:\r?\n)?/g;
  if (liveMarkerRegex.test(content)) {
    content = content.replace(liveMarkerRegex, '');
  }
  const liveHook = `\n// --- Antigravity Live Translate IPC Start ---\ntry { if (typeof electron_1 !== 'undefined' && electron_1.ipcMain) require('./agyLiveTranslateMain').registerLiveTranslateIpc(electron_1); } catch (_) {}\n// --- Antigravity Live Translate IPC End ---\n`;
  if (content.includes('function registerIpcHandlers(')) {
    const wcvHook = '(0, wcvIpcHandlers_1.registerWcvIpcHandlers)(undefined, undefined, storageManager);';
    if (content.includes(wcvHook)) {
      content = content.replace(wcvHook, wcvHook + liveHook);
    } else {
      content += liveHook;
    }
  }

  fs.writeFileSync(ipcFilePath, content, 'utf-8');
}

function patchIdeWizardFile(wizardFilePath) {
  if (!fs.existsSync(wizardFilePath)) return;
  let content = fs.readFileSync(wizardFilePath, 'utf-8');
  const replacements = [
    { from: 'Welcome to Antigravity', to: '欢迎使用 Antigravity' },
    { from: 'Setting up…', to: '正在准备…' },
    { from: 'Welcome to the new Antigravity!', to: '欢迎体验全新的 Antigravity！' },
    { from: "Antigravity has been redesigned to put agents first with new capabilities. If you'd still like a code editor, you can download it as a separate app named <b>Antigravity IDE</b>.", to: 'Antigravity 经过全面重构，以强大的智能体为核心。如果您仍需要代码编辑器，可下载独立的 <b>Antigravity IDE</b> 应用。' },
    { from: 'Download the Antigravity IDE', to: '下载 Antigravity IDE' },
    { from: 'Explore the new Antigravity', to: '开始探索全新 Antigravity' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }
  fs.writeFileSync(wizardFilePath, content, 'utf-8');
}

function patchUpdaterFile(updaterFilePath) {
  if (!fs.existsSync(updaterFilePath)) return;
  let content = fs.readFileSync(updaterFilePath, 'utf-8');
  const replacements = [
    { from: "title: 'Check for Updates'", to: "title: '检查更新'" },
    { from: 'title: "Check for Updates"', to: 'title: "检查更新"' },
    { from: "message: 'No updates available'", to: "message: '暂无可用更新'" },
    { from: 'message: "No updates available"', to: 'message: "暂无可用更新"' },
    { from: "buttons: ['OK']", to: "buttons: ['确定']" },
    { from: 'buttons: ["OK"]', to: 'buttons: ["确定"]' },
    { from: 'MenuUpdateStep["CheckForUpdates"] = "Check for Updates"', to: 'MenuUpdateStep["CheckForUpdates"] = "检查更新"' },
    { from: 'MenuUpdateStep["CheckingForUpdates"] = "Checking for Updates..."', to: 'MenuUpdateStep["CheckingForUpdates"] = "正在检查更新..."' },
    { from: 'MenuUpdateStep["DownloadingUpdate"] = "Downloading Update..."', to: 'MenuUpdateStep["DownloadingUpdate"] = "正在下载更新..."' },
    { from: 'MenuUpdateStep["RestartToUpdate"] = "Restart to Update"', to: 'MenuUpdateStep["RestartToUpdate"] = "重启以应用更新"' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }
  fs.writeFileSync(updaterFilePath, content, 'utf-8');
}

function patchMainFile(mainFilePath) {
  if (!fs.existsSync(mainFilePath)) return;
  let content = fs.readFileSync(mainFilePath, 'utf-8');

  // 1. 系统托盘静态初始文本与右键菜单项
  content = content.replace(/label:\s*['"]No agents running['"]/g, "label: '无正在运行的智能体'");
  content = content.replace(/label:\s*`Open \$\{([^\}]+)\}`/g, "label: `打开 ${$1}`");
  content = content.replace(/label:\s*['"]Open ['"]\s*\+\s*([a-zA-Z0-9_\.]+\.getName\(\))/g, "label: '打开 ' + $1");
  content = content.replace(/label:\s*['"]Quit['"]/g, "label: '退出'");

  // 2. 原生退出二次确认对话框、错误与启动弹窗
  content = content.replace(/title:\s*['"]Confirm Quit['"]/g, "title: '确认退出'");
  content = content.replace(/message:\s*['"]Are you sure you want to quit\?['"]/g, "message: '您确定要退出吗？'");
  content = content.replace(/detail:\s*['"]There may be agents or background tasks running\.['"]/g, "detail: '可能仍有正在运行的智能体或后台任务。'");
  content = content.replace(/buttons:\s*\[\s*['"]Cancel['"]\s*,\s*['"]Quit['"]\s*\]/g, "buttons: ['取消', '退出']");
  content = content.replace(/['"]Binary not found['"]/g, "'未找到二进制文件'");
  content = content.replace(/['"]Startup failed['"]/g, "'启动失败'");
  content = content.replace(/['"]WSL setup failed['"]/g, "'WSL 配置失败'");

  // 3. macOS dock 菜单支持
  content = content.replace(/label:\s*['"]New Window['"]/g, "label: '新建窗口'");

  // 4. WSL 弹窗与系统提示
  content = content.replace(/title:\s*['"]WSL distro not found['"]/g, "title: '未找到 WSL 发行版'");
  content = content.replace(/['"]WSL distro not found['"]/g, "'未找到 WSL 发行版'");
  content = content.replace(/The WSL distro \\?"\$\{WSL_DISTRO\}\\?" is no longer installed\./g, 'WSL 发行版“${WSL_DISTRO}”已不再安装。');
  content = content.replace(/['"]Antigravity opened on Windows instead\.['"]/g, "'Antigravity 已改为在 Windows 本地打开。'");

  content = patchSwarmFrames(content);
  fs.writeFileSync(mainFilePath, content, 'utf-8');
}

function patchWslFile(wslFilePath) {
  if (!fs.existsSync(wslFilePath)) return;
  let content = fs.readFileSync(wslFilePath, 'utf-8');
  content = content.replace(/This folder is on the Windows filesystem\. Accessing it from WSL \(via \/mnt\) can be slow — for best performance keep projects inside the WSL filesystem\./g, '此文件夹位于 Windows 文件系统上。从 WSL 访问该目录（通过 /mnt）可能会较慢 —— 为获得最佳性能，建议将项目保留在 WSL 文件系统内。');
  content = content.replace(/This location cannot be opened in WSL:/g, '此位置无法在 WSL 中打开：');
  content = content.replace(/Downloading the Antigravity binary(?:\u2026|\\u2026|\.{3})/g, '正在下载 Antigravity 二进制组件…');
  content = content.replace(/Installing into \$\{distro\}(?:\u2026|\\u2026|\.{3})/g, '正在安装至 ${distro}…');
  fs.writeFileSync(wslFilePath, content, 'utf-8');
}

function patchProvisionSplashFile(splashFilePath) {
  if (!fs.existsSync(splashFilePath)) return;
  let content = fs.readFileSync(splashFilePath, 'utf-8');
  content = content.replace(/Setting up WSL:\s*\$\{escapeHtml\(distro\)\}/g, '正在准备 WSL 环境：${escapeHtml(distro)}');
  fs.writeFileSync(splashFilePath, content, 'utf-8');
}

function patchTrayFile(trayFilePath) {
  if (!fs.existsSync(trayFilePath)) return;
  let content = fs.readFileSync(trayFilePath, 'utf-8');

  // 动态更新运行中智能体计数文本 (例如 "No agents running", "1 agent running", "2 agents running")
  const dynamicRegex = /\(count\s*>\s*0\s*\?\s*`\$\{count\}`\s*:\s*['"]No['"]\)\s*\+\s*['"] agent['"]\s*\+\s*\(count\s*===\s*1\s*\?\s*['"]['"]\s*:\s*['"]s['"]\)\s*\+\s*['"] running['"]/g;
  if (dynamicRegex.test(content)) {
    content = content.replace(dynamicRegex, "(count > 0 ? `${count} 个正在运行的智能体` : '无正在运行的智能体')");
  } else {
    // 兼容其他格式变体
    content = content.split("' agent' + (count === 1 ? '' : 's') + ' running'").join("' 个正在运行的智能体'");
    content = content.split('" agent" + (count === 1 ? "" : "s") + " running"').join('" 个正在运行的智能体"');
    content = content.split("'No agents running'").join("'无正在运行的智能体'");
    content = content.split('"No agents running"').join('"无正在运行的智能体"');
  }

  fs.writeFileSync(trayFilePath, content, 'utf-8');
}

function patchDisconnectedPageFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf-8');
  const replacements = [
    { from: "reconnect: 'Reconnect'", to: "reconnect: '重新连接'" },
    { from: "stop: 'Stop Server'", to: "stop: '停止服务器'" },
    { from: "close: 'Close'", to: "close: '关闭'" },
    { from: "'Restarting…'", to: "'正在重启…'" },
    { from: "'Reconnecting…'", to: "'正在重连…'" },
    { from: "'Disconnected'", to: "'连接已断开'" },
    { from: '`Restarting the Antigravity server on ${host}…`', to: '`正在 ${host} 上重启 Antigravity 服务器…`' },
    { from: '`Reconnecting to ${host}…`', to: '`正在重新连接到 ${host}…`' },
    { from: '`Disconnected from ${host}`', to: '`已断开与 ${host} 的连接`' },
    { from: "'This window opens it again once it has started.'", to: "'服务器启动完成后，此窗口将自动重新打开。'" },
    { from: '`Its server on ${host} stopped, and its agents with it.`', to: '`${host} 上的服务器已停止，相关智能体也已随之停止。`' },
    { from: '`Agents keep running on ${host}.`', to: '`智能体仍在 ${host} 上继续运行。`' },
    { from: '`Its agents on ${host} stopped with it.`', to: '`其位于 ${host} 上的智能体也已随之停止。`' },
    { from: '`Agents keep running on ${host} unless its server stopped.`', to: '`除非服务器停止，否则智能体仍会在 ${host} 上继续运行。`' }
  ];
  for (const r of replacements) content = content.split(r.from).join(r.to);
  fs.writeFileSync(filePath, content, 'utf-8');
}

function patchWebviewPopupSecurityFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf-8');
  const replacements = [
    { from: "insecure: 'Not secure'", to: "insecure: '不安全'" },
    { from: "dangerous: '⚠ Not secure'", to: "dangerous: '⚠ 不安全'" },
    { from: "'Your connection to this site is not secure'", to: "'您与此网站之间的连接不安全'" },
    { from: "'You should not enter any sensitive information on this site (for ' +\n        'example, passwords or credit cards), because it could be stolen by ' +\n        'attackers.'", to: "'请勿在此网站上输入任何敏感信息（例如密码或信用卡号），因为攻击者可能会窃取这些信息。'" },
    { from: "'Connection is secure'", to: "'连接是安全的'" },
    { from: "'Your information (for example, passwords or credit card numbers) is ' +\n            'private when it is sent to this site.'", to: "'您发送给此网站的信息（例如密码或信用卡号）处于私密保护状态。'" },
    { from: "'Connection security information is not available for this page'", to: "'此页面暂无连接安全信息'" },
    { from: ": 'unknown'", to: ": '未知'" },
    { from: "'Certificate is valid'", to: "'证书有效'" },
    { from: "'Certificate details'", to: "'证书详情'" },
    { from: "`Error: ${state.certificateError}`", to: "`错误：${state.certificateError}`" },
    { from: "`Issued to: ${certificate.subjectName}`", to: "`颁发给：${certificate.subjectName}`" },
    { from: "`Issued by: ${certificate.issuer}`", to: "`颁发者：${certificate.issuer}`" },
    { from: "`Valid from: ${formatDate(certificate.validFromMs)}`", to: "`有效期自：${formatDate(certificate.validFromMs)}`" },
    { from: "`Valid until: ${formatDate(certificate.validToMs)}`", to: "`有效期至：${formatDate(certificate.validToMs)}`" },
    { from: "`Protocol: ${certificate.protocol}`", to: "`协议：${certificate.protocol}`" },
    { from: "(state.url || 'This page')", to: "(state.url || '此页面')" },
    { from: "label: 'Connection info…'", to: "label: '连接信息…'" },
    { from: "title: 'Connection info'", to: "title: '连接信息'" },
    { from: "buttons: ['OK']", to: "buttons: ['确定']" }
  ];
  for (const r of replacements) content = content.split(r.from).join(r.to);
  fs.writeFileSync(filePath, content, 'utf-8');
}

function patchDeviceChooserFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf-8');
  const replacements = [
    { from: "hid: 'HID device'", to: "hid: 'HID 设备'" },
    { from: "usb: 'USB device'", to: "usb: 'USB 设备'" },
    { from: "serial: 'serial port'", to: "serial: '串口'" },
    { from: "'Unknown device'", to: "'未知设备'" }
  ];
  for (const r of replacements) content = content.split(r.from).join(r.to);
  fs.writeFileSync(filePath, content, 'utf-8');
}

function patchSignInCallbackFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf-8');
  const replacements = [
    { from: "page('You have successfully authenticated.', 'You can close this tab and return to Antigravity.')", to: "page('您已成功完成身份验证。', '现在可以关闭此标签页并返回 Antigravity。')" },
    { from: "page(\"Sign-in didn't finish\", `Antigravity couldn't reach ${host} to finish signing in. ` +\n        'Sign in again from Antigravity.')", to: "page('登录未完成', `Antigravity 无法连接至 ${host} 以完成登录。` +\n        '请从 Antigravity 中重新发起登录。')" },
    { from: "page(\"Sign-in didn't finish\", 'This sign-in came back from another server than the sign-in page you ' +\n        `agreed to, so Antigravity didn't pass it on to ${host}.`)", to: "page('登录未完成', '此登录响应来自与您最初确认的登录页不同的服务器，出于安全考虑，Antigravity 未将其传递给 ' +\n        `${host}。`)" },
    { from: "page(\"Sign-in didn't finish\", `Antigravity on ${host} couldn't finish signing in (HTTP ${status}). ` +\n        'Sign in again from Antigravity.')", to: "page('登录未完成', `${host} 上的 Antigravity 无法完成登录（HTTP ${status}）。` +\n        '请从 Antigravity 中重新发起登录。')" }
  ];
  for (const r of replacements) content = content.split(r.from).join(r.to);
  fs.writeFileSync(filePath, content, 'utf-8');
}

const MIN_NODE_VERSION = 18;

function runPreflightCheck(customPath) {
  const checks = [];
  let allPassed = true;

  // 1. Node.js 运行时最低版本检测 (支持所有更高版本，绝不限制上限)
  const nodeVerStr = process.version.replace(/^v/, '');
  const majorVer = parseInt(nodeVerStr.split('.')[0], 10);
  const nodePassed = !isNaN(majorVer) && majorVer >= MIN_NODE_VERSION;
  checks.push({
    name: 'Node.js 运行时版本',
    detail: `当前: v${nodeVerStr} (要求: >= v${MIN_NODE_VERSION}.0.0)`,
    passed: nodePassed,
    critical: true
  });
  if (!nodePassed) allPassed = false;

  // 2. ASAR 打包工具可用性检查（优先使用内置 @electron/asar 或 PATH 入口，再回退 npx）
  const hasLocalAsar = !!findAsarEntry() || !!findAsarExecutableOnPath();
  let npxPassed = hasLocalAsar;
  if (!npxPassed) {
    try {
      execSync('npx --version', { stdio: 'ignore' });
      npxPassed = true;
    } catch (e) {}
  }
  checks.push({
    name: 'ASAR 资源解构工具',
    detail: hasLocalAsar ? '已就绪 (内置/PATH @electron/asar)' : (npxPassed ? '已就绪 (npx 回退)' : '未检测到内置 @electron/asar 或 npx 工具'),
    passed: npxPassed,
    critical: true
  });
  if (!npxPassed) allPassed = false;

  // 3. 客户端安装与 asar 路径探测
  const asarPath = findAsarPath(customPath);
  const installPassed = !!asarPath;
  checks.push({
    name: 'Antigravity 客户端安装状态',
    detail: installPassed ? `已找到 (${asarPath})` : '未自动探测到客户端安装路径',
    passed: installPassed,
    critical: true
  });
  if (!installPassed) allPassed = false;

  // 4. 进程占用与文件锁状态
  const running = isProcessRunning();
  checks.push({
    name: '进程占用与文件锁状态',
    detail: running ? '运行中 (安装器将自动安全释放文件锁)' : '已就绪 (未运行，无文件锁占用)',
    passed: true,
    critical: false
  });

  return {
    allPassed,
    asarPath,
    checks
  };
}

function writeJsonFileAtomic(targetPath, data, fsOps = fs) {
  const writeFn = typeof fsOps.writeFileSync === 'function' ? fsOps.writeFileSync : fs.writeFileSync;
  const renameFn = typeof fsOps.renameSync === 'function' ? fsOps.renameSync : fs.renameSync;
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  try {
    writeFn(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    renameFn(tmpPath, targetPath);
  } catch (err) {
    try { if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true }); } catch (_) {}
    throw err;
  }
}

function placeFileNoOverwrite(srcPath, destPath, expectedId, fsOps = fs) {
  const srcId = getFileIdentity(srcPath);
  if (!srcId) {
    const missingErr = new Error(`Candidate file missing: ${srcPath}`);
    missingErr.code = 'ENOENT';
    throw missingErr;
  }
  if (expectedId && srcId.sha256 !== expectedId.sha256) {
    const mismatchErr = new Error(`Candidate identity mismatch before placement: ${srcPath}`);
    mismatchErr.code = 'ERR_CANDIDATE_MISMATCH';
    throw mismatchErr;
  }

  const linkFn = typeof fsOps.linkSync === 'function' ? fsOps.linkSync : fs.linkSync;
  const hardLinkAllowed = fsOps.linkSync !== false && typeof linkFn === 'function';
  if (hardLinkAllowed) {
    try {
      linkFn(srcPath, destPath);
      try { fs.rmSync(srcPath, { force: true }); } catch (_) {}
      return srcId.sha256;
    } catch (linkErr) {
      if (linkErr && linkErr.code === 'EEXIST') throw linkErr;
      if (!linkErr || !['EXDEV', 'ENOTSUP', 'ENOSYS', 'EPERM', 'EACCES'].includes(linkErr.code)) {
        throw linkErr;
      }
    }
  }

  const payload = fs.readFileSync(srcPath);
  const payloadSha = crypto.createHash('sha256').update(payload).digest('hex');
  if (payloadSha !== srcId.sha256 || (expectedId && payloadSha !== expectedId.sha256)) {
    const mismatchErr = new Error(`Candidate changed before staged temp publish: ${srcPath}`);
    mismatchErr.code = 'ERR_CANDIDATE_MISMATCH';
    throw mismatchErr;
  }

  const openFn = typeof fsOps.openSync === 'function' ? fsOps.openSync : fs.openSync;
  const writeFn = typeof fsOps.writeSync === 'function' ? fsOps.writeSync : fs.writeSync;
  const closeFn = typeof fsOps.closeSync === 'function' ? fsOps.closeSync : fs.closeSync;
  const publishFn = typeof fsOps.publishNoOverwrite === 'function' ? fsOps.publishNoOverwrite : null;

  const sameDirTmp = path.join(
    path.dirname(destPath),
    `.__asar_publish_tmp_${process.pid}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  );
  const exclFlags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL;
  const fd = openFn(sameDirTmp, exclFlags, 0o644);
  try {
    let written = 0;
    while (written < payload.length) {
      const n = writeFn(fd, payload, written, payload.length - written, null);
      if (typeof n !== 'number' || n <= 0) break;
      written += n;
    }
    if (written !== payload.length) {
      const ioErr = new Error(`Short write to temp publish file ${sameDirTmp}: ${written}/${payload.length}`);
      ioErr.code = 'EIO';
      throw ioErr;
    }
    try { fs.fsyncSync(fd); } catch (_) {}
  } catch (writeErr) {
    try { closeFn(fd); } catch (_) {}
    try { if (fs.existsSync(sameDirTmp)) fs.rmSync(sameDirTmp, { force: true }); } catch (_) {}
    throw writeErr;
  }
  closeFn(fd);

  const verifiedTmpId = getFileIdentity(sameDirTmp);
  if (!verifiedTmpId || verifiedTmpId.sha256 !== payloadSha) {
    try { fs.rmSync(sameDirTmp, { force: true }); } catch (_) {}
    const verifyErr = new Error(`Staged temp publish verification failed: ${sameDirTmp}`);
    verifyErr.code = 'ERR_TEMP_PUBLISH_VERIFY';
    throw verifyErr;
  }

  try {
    if (publishFn) {
      publishFn(sameDirTmp, destPath, verifiedTmpId);
    } else if (hardLinkAllowed) {
      linkFn(sameDirTmp, destPath);
    } else {
      const noAtomicErr = new Error(`No atomic non-overwrite publish primitive available for ${destPath}`);
      noAtomicErr.code = 'ERR_ATOMIC_PUBLISH_UNSUPPORTED';
      throw noAtomicErr;
    }
  } catch (pubErr) {
    try { if (fs.existsSync(sameDirTmp)) fs.rmSync(sameDirTmp, { force: true }); } catch (_) {}
    if (pubErr && ['EXDEV', 'ENOTSUP', 'ENOSYS', 'EPERM', 'EACCES'].includes(pubErr.code)) {
      const unsupportedErr = new Error(
        `Atomic non-overwrite publish unavailable on ${path.dirname(destPath)} (${pubErr.code})`
      );
      unsupportedErr.code = 'ERR_ATOMIC_PUBLISH_UNSUPPORTED';
      unsupportedErr.cause = pubErr;
      throw unsupportedErr;
    }
    throw pubErr;
  }

  try { if (fs.existsSync(sameDirTmp)) fs.rmSync(sameDirTmp, { force: true }); } catch (_) {}
  try { fs.rmSync(srcPath, { force: true }); } catch (_) {}
  return payloadSha;
}

function commitCandidateSwap({
  asarPath,
  swapOldAsar,
  metaPath,
  candidateWorkPath,
  sourceId,
  candidateId,
  restoreTargetPath,
  stagedAsar = null,
  stagedMetaPath = null,
  upstreamConflictStatus = 'aborted_upstream_update',
  maxAttempts = 5,
  retryDelayMs = 400,
  fsOps = fs,
  beforeSwapAttempt = null,
  onBeforeSwapAttempt = null,
  onBeforePlacePatched = null,
  onBeforeWriteMeta = null
}) {
  const renameFn = typeof fsOps.renameSync === 'function' ? fsOps.renameSync : fs.renameSync;
  let swappedOld = false;
  let placedPatched = false;
  let placedSha256 = null;
  let lastError = null;
  let upstreamAbort = null;

  const isForeignFile = (id) => !!id &&
    id.sha256 !== sourceId.sha256 &&
    id.sha256 !== candidateId.sha256 &&
    (!placedSha256 || id.sha256 !== placedSha256);

  const cleanupStagedOwnedByCandidate = (onlyIfMatched) => {
    const liveAsarFp = getFileIdentity(asarPath)?.fp || null;
    if (stagedMetaPath && fs.existsSync(stagedMetaPath)) {
      let removeMeta = !onlyIfMatched;
      try {
        const sm = JSON.parse(fs.readFileSync(stagedMetaPath, 'utf8'));
        const matchesThisRun = sm && sm.sourceFingerprint === sourceId.fp && sm.stagedFingerprint === candidateId.fp;
        const freshForLive = liveAsarFp && sm && sm.sourceFingerprint === liveAsarFp;
        if (onlyIfMatched ? matchesThisRun : !freshForLive) removeMeta = true;
        if (onlyIfMatched && !matchesThisRun) removeMeta = false;
      } catch (_) {}
      if (removeMeta) {
        try { fs.rmSync(stagedMetaPath, { force: true }); } catch (_) {}
      }
    }
    if (stagedAsar && fs.existsSync(stagedAsar)) {
      const sId = getFileIdentity(stagedAsar);
      if (sId && sId.sha256 === candidateId.sha256) {
        try { fs.rmSync(stagedAsar, { force: true }); } catch (_) {}
      } else if (!onlyIfMatched) {
        const hasFreshMeta = stagedMetaPath && fs.existsSync(stagedMetaPath);
        if (!hasFreshMeta && sId && sId.fp === candidateId.fp) {
          try { fs.rmSync(stagedAsar, { force: true }); } catch (_) {}
        }
      }
    }
  };

  const finalizeUpstreamPreserved = (reasonCode) => {
    if (fs.existsSync(candidateWorkPath)) {
      try { fs.rmSync(candidateWorkPath, { force: true }); } catch (_) {}
    }
    if (restoreTargetPath && restoreTargetPath !== stagedAsar && fs.existsSync(restoreTargetPath)) {
      try { fs.rmSync(restoreTargetPath, { force: true }); } catch (_) {}
    }
    if (swappedOld && fs.existsSync(asarPath) && fs.existsSync(swapOldAsar)) {
      const swapId = getFileIdentity(swapOldAsar);
      if (!swapId || swapId.sha256 === sourceId.sha256 || isForeignFile(getFileIdentity(asarPath))) {
        try { fs.rmSync(swapOldAsar, { force: true }); } catch (_) {}
      }
    }
    cleanupStagedOwnedByCandidate(false);
    return { status: upstreamConflictStatus, reasonCode, sourceFingerprint: sourceId.fp, rollbackErrors: [] };
  };

  const handleUnexpectedMovedTarget = ({ phase, movedPath, movedId, fallbackError = null }) => {
    const cleanStaleStagedMetaForWrongStaged = () => {
      if (movedPath === stagedAsar && stagedMetaPath && fs.existsSync(stagedMetaPath)) {
        try {
          const sm = JSON.parse(fs.readFileSync(stagedMetaPath, 'utf8'));
          if (sm && sm.sourceFingerprint === sourceId.fp && sm.stagedFingerprint === candidateId.fp) {
            fs.rmSync(stagedMetaPath, { force: true });
          }
        } catch (_) {}
      }
    };

    const isolatePreservedUpstream = () => {
      if (movedPath === swapOldAsar) {
        return movedPath;
      }
      cleanStaleStagedMetaForWrongStaged();
      const preservedPath = path.join(
        path.dirname(asarPath),
        `app.asar.upstream-preserved-${process.pid}-${Date.now()}`
      );
      try {
        if (!fs.existsSync(preservedPath)) {
          renameFn(movedPath, preservedPath);
          return preservedPath;
        }
      } catch (_) {}
      return movedPath;
    };

    if (!movedId) {
      return finalizeUpstreamPreserved('MOVED_SOURCE_MISSING');
    }

    if (fs.existsSync(asarPath)) {
      if (phase === 'forward_swap') {
        return finalizeUpstreamPreserved('UPSTREAM_UPDATED_RIGHT_AFTER_MOVE');
      }
      const existingTargetId = getFileIdentity(asarPath);
      if (existingTargetId && existingTargetId.sha256 === movedId.sha256) {
        if (movedPath !== swapOldAsar && fs.existsSync(movedPath)) {
          try { fs.rmSync(movedPath, { force: true }); } catch (_) {}
        }
        return finalizeUpstreamPreserved('UPSTREAM_UPDATED_DURING_ROLLBACK');
      }
      const preservedPath = isolatePreservedUpstream();
      const occErr = fallbackError || new Error(`Target occupied while protecting moved upstream package at ${preservedPath}`);
      return {
        status: 'error',
        error: occErr,
        rollbackErrors: [{ step: 'restore_moved_upstream', from: preservedPath, to: asarPath, preservedPath, error: occErr }],
        recovery: {
          asarExists: fs.existsSync(asarPath),
          swapOldExists: fs.existsSync(swapOldAsar),
          stagedExists: stagedAsar ? fs.existsSync(stagedAsar) : false,
          stagedMetaExists: stagedMetaPath ? fs.existsSync(stagedMetaPath) : false,
          tempNewExists: !stagedAsar && restoreTargetPath ? fs.existsSync(restoreTargetPath) : false,
          originalFileLocation: fs.existsSync(swapOldAsar) ? swapOldAsar : null,
          preservedUpstreamLocation: preservedPath
        }
      };
    }

    try {
      placeFileNoOverwrite(movedPath, asarPath, movedId, fsOps);
      cleanStaleStagedMetaForWrongStaged();
      if (phase === 'forward_swap') swappedOld = false;
      else placedPatched = false;
      return finalizeUpstreamPreserved(
        phase === 'forward_swap' ? 'RESTORED_MOVED_UPSTREAM_PACKAGE' : 'RESTORED_MOVED_UPSTREAM_DURING_ROLLBACK'
      );
    } catch (restoreMovedErr) {
      if (restoreMovedErr && restoreMovedErr.code === 'EEXIST') {
        if (movedPath !== swapOldAsar && fs.existsSync(movedPath)) {
          const curTargetId = getFileIdentity(asarPath);
          if (curTargetId && curTargetId.sha256 === movedId.sha256) {
            try { fs.rmSync(movedPath, { force: true }); } catch (_) {}
          } else {
            const preservedPath = isolatePreservedUpstream();
            return {
              status: 'error',
              error: restoreMovedErr,
              rollbackErrors: [{ step: 'restore_moved_upstream', from: preservedPath, to: asarPath, preservedPath, error: restoreMovedErr }],
              recovery: {
                asarExists: fs.existsSync(asarPath),
                swapOldExists: fs.existsSync(swapOldAsar),
                stagedExists: stagedAsar ? fs.existsSync(stagedAsar) : false,
                stagedMetaExists: stagedMetaPath ? fs.existsSync(stagedMetaPath) : false,
                tempNewExists: !stagedAsar && restoreTargetPath ? fs.existsSync(restoreTargetPath) : false,
                originalFileLocation: fs.existsSync(swapOldAsar) ? swapOldAsar : null,
                preservedUpstreamLocation: preservedPath
              }
            };
          }
        }
        cleanStaleStagedMetaForWrongStaged();
        return finalizeUpstreamPreserved('SUPERSEDED_MOVED_UPSTREAM_PACKAGE');
      }
      const preservedPath = isolatePreservedUpstream();
      lastError = restoreMovedErr;
      return {
        status: 'error',
        error: restoreMovedErr,
        rollbackErrors: [{ step: 'restore_moved_upstream', from: preservedPath, to: asarPath, preservedPath, error: restoreMovedErr }],
        recovery: {
          asarExists: fs.existsSync(asarPath),
          swapOldExists: fs.existsSync(swapOldAsar),
          stagedExists: stagedAsar ? fs.existsSync(stagedAsar) : false,
          stagedMetaExists: stagedMetaPath ? fs.existsSync(stagedMetaPath) : false,
          tempNewExists: !stagedAsar && restoreTargetPath ? fs.existsSync(restoreTargetPath) : false,
          originalFileLocation: fs.existsSync(swapOldAsar) ? swapOldAsar : null,
          preservedUpstreamLocation: preservedPath
        }
      };
    }
  };

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (typeof onBeforeSwapAttempt === 'function') {
      onBeforeSwapAttempt({ attempt, asarPath, sourceFingerprint: sourceId.fp });
    }
    if (!swappedOld && typeof beforeSwapAttempt === 'function') {
      const preResult = beforeSwapAttempt();
      if (preResult === 'stale') {
        return { status: 'stale', rollbackErrors: [] };
      }
    }
    if (!swappedOld) {
      const livePre = getFileIdentity(asarPath);
      if (!livePre || livePre.sha256 !== sourceId.sha256) {
        return finalizeUpstreamPreserved('UPSTREAM_UPDATED_BEFORE_SWAP');
      }
    }
    if (swappedOld && !placedPatched && fs.existsSync(asarPath)) {
      return finalizeUpstreamPreserved('UPSTREAM_UPDATED_BETWEEN_RENAMES');
    }

    try {
      if (!swappedOld) {
        if (fs.existsSync(swapOldAsar)) fs.rmSync(swapOldAsar, { force: true });
        renameFn(asarPath, swapOldAsar);
        swappedOld = true;

        const movedId = getFileIdentity(swapOldAsar);
        if (!movedId || movedId.sha256 !== sourceId.sha256) {
          return handleUnexpectedMovedTarget({
            phase: 'forward_swap',
            movedPath: swapOldAsar,
            movedId
          });
        }
      }

      if (!placedPatched) {
        if (typeof onBeforePlacePatched === 'function') {
          onBeforePlacePatched({ attempt, asarPath, swapOldAsar, candidateWorkPath, stagedAsar });
        }
        if (fs.existsSync(asarPath)) {
          return finalizeUpstreamPreserved('UPSTREAM_ARRIVED_BEFORE_PLACE');
        }
        placedSha256 = placeFileNoOverwrite(candidateWorkPath, asarPath, candidateId, fsOps);
        placedPatched = true;
        if (stagedAsar && fs.existsSync(stagedAsar) && getFileIdentity(stagedAsar)?.sha256 === candidateId.sha256) {
          try { fs.rmSync(stagedAsar, { force: true }); } catch (_) {}
        }
      }

      if (typeof onBeforeWriteMeta === 'function') {
        onBeforeWriteMeta(asarPath);
      }
      const livePlacedId = getFileIdentity(asarPath);
      if (!livePlacedId || livePlacedId.sha256 !== candidateId.sha256) {
        upstreamAbort = 'UPSTREAM_REPLACED_PLACED_ASAR';
        break;
      }

      writeJsonFileAtomic(metaPath, {
        patched: true,
        plusVersion: CURRENT_PLUS_VERSION,
        patchedFingerprint: candidateId.fp,
        patchedSha256: candidateId.sha256,
        sourceFingerprint: sourceId.fp,
        timestamp: Date.now()
      }, fsOps);

      if (fs.existsSync(swapOldAsar) && getFileIdentity(swapOldAsar)?.sha256 === sourceId.sha256) {
        try { fs.rmSync(swapOldAsar, { force: true, maxRetries: 6, retryDelay: 50 }); } catch (_) {}
      }
      if (fs.existsSync(candidateWorkPath)) {
        try { fs.rmSync(candidateWorkPath, { force: true }); } catch (_) {}
      }
      cleanupStagedOwnedByCandidate(true);
      return { status: 'applied', fingerprint: candidateId.fp, rollbackErrors: [] };
    } catch (err) {
      if (err && err.code === 'EEXIST') {
        upstreamAbort = 'UPSTREAM_EEXIST_ON_PLACE';
        break;
      }
      if (swappedOld && !placedPatched && fs.existsSync(asarPath)) {
        upstreamAbort = 'UPSTREAM_ON_RETRY_GAP';
        break;
      }
      if (placedPatched && fs.existsSync(asarPath) && isForeignFile(getFileIdentity(asarPath))) {
        upstreamAbort = 'UPSTREAM_REPLACED_ON_META_FAIL';
        break;
      }
      lastError = err;
      const isLockErr = err && (err.code === 'EPERM' || err.code === 'EBUSY');
      if (isLockErr && attempt < maxAttempts - 1) {
        if (retryDelayMs > 0) {
          try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, retryDelayMs); } catch (_) {}
        }
        continue;
      }
      break;
    }
  }

  if (upstreamAbort) {
    return finalizeUpstreamPreserved(upstreamAbort);
  }

  const rollbackErrors = [];
  if (placedPatched) {
    const liveId = getFileIdentity(asarPath);
    if (liveId && isForeignFile(liveId)) {
      return finalizeUpstreamPreserved('UPSTREAM_UPDATED_DURING_ROLLBACK');
    }
    if (liveId && liveId.sha256 === candidateId.sha256) {
      let rollbackDest = null;
      let rollbackStep = 'restore_patched';
      try {
        if (restoreTargetPath === stagedAsar && stagedAsar) {
          if (!fs.existsSync(stagedAsar)) {
            rollbackDest = stagedAsar;
            rollbackStep = 'restore_staged';
            renameFn(asarPath, stagedAsar);
          } else {
            rollbackDest = candidateWorkPath;
            rollbackStep = 'restore_staged';
            if (fs.existsSync(candidateWorkPath)) fs.rmSync(candidateWorkPath, { force: true });
            renameFn(asarPath, candidateWorkPath);
          }
        } else if (restoreTargetPath) {
          rollbackDest = restoreTargetPath;
          rollbackStep = 'restore_patched';
          if (fs.existsSync(restoreTargetPath)) fs.rmSync(restoreTargetPath, { force: true });
          renameFn(asarPath, restoreTargetPath);
        } else {
          rollbackDest = candidateWorkPath;
          rollbackStep = 'restore_patched';
          if (fs.existsSync(candidateWorkPath)) fs.rmSync(candidateWorkPath, { force: true });
          renameFn(asarPath, candidateWorkPath);
        }

        const movedRollbackId = getFileIdentity(rollbackDest);
        if (!movedRollbackId || movedRollbackId.sha256 !== candidateId.sha256) {
          return handleUnexpectedMovedTarget({
            phase: 'rollback_placed',
            movedPath: rollbackDest,
            movedId: movedRollbackId,
            fallbackError: lastError
          });
        }
        if (!restoreTargetPath && rollbackDest === candidateWorkPath && fs.existsSync(candidateWorkPath)) {
          fs.rmSync(candidateWorkPath, { force: true });
        }
        placedPatched = false;
      } catch (rbErr1) {
        rollbackErrors.push({
          step: rollbackStep,
          from: asarPath,
          to: rollbackDest || restoreTargetPath || candidateWorkPath,
          error: rbErr1
        });
      }
    } else if (!fs.existsSync(asarPath)) {
      placedPatched = false;
    }
  }

  if (swappedOld && !placedPatched) {
    if (fs.existsSync(asarPath)) {
      const liveId = getFileIdentity(asarPath);
      if (liveId && liveId.sha256 !== sourceId.sha256) {
        return finalizeUpstreamPreserved('UPSTREAM_UPDATED_BEFORE_RESTORE');
      }
      swappedOld = false;
    } else if (fs.existsSync(swapOldAsar)) {
      const swapId = getFileIdentity(swapOldAsar);
      if (swapId && swapId.sha256 !== sourceId.sha256) {
        try {
          placeFileNoOverwrite(swapOldAsar, asarPath, swapId, fsOps);
          return finalizeUpstreamPreserved('RESTORED_UNEXPECTED_SWAP_FILE');
        } catch (rbUnexpectedErr) {
          if (rbUnexpectedErr && rbUnexpectedErr.code === 'EEXIST') {
            return finalizeUpstreamPreserved('UPSTREAM_EEXIST_ON_UNEXPECTED_RESTORE');
          }
          rollbackErrors.push({ step: 'restore_original', from: swapOldAsar, to: asarPath, error: rbUnexpectedErr });
        }
      } else if (swapId) {
        try {
          placeFileNoOverwrite(swapOldAsar, asarPath, sourceId, fsOps);
          swappedOld = false;
        } catch (rbErr2) {
          if (rbErr2 && rbErr2.code === 'EEXIST') {
            return finalizeUpstreamPreserved('UPSTREAM_UPDATED_ON_RESTORE');
          }
          rollbackErrors.push({ step: 'restore_original', from: swapOldAsar, to: asarPath, error: rbErr2 });
        }
      }
    }
  }

  const recovery = {
    asarExists: fs.existsSync(asarPath),
    swapOldExists: fs.existsSync(swapOldAsar),
    stagedExists: stagedAsar ? fs.existsSync(stagedAsar) : false,
    stagedMetaExists: stagedMetaPath ? fs.existsSync(stagedMetaPath) : false,
    tempNewExists: !stagedAsar && restoreTargetPath ? fs.existsSync(restoreTargetPath) : false,
    originalFileLocation: (!swappedOld && fs.existsSync(asarPath) && getFileIdentity(asarPath)?.sha256 === sourceId.sha256)
      ? asarPath
      : (fs.existsSync(swapOldAsar) ? swapOldAsar : null)
  };
  return { status: 'error', error: lastError, rollbackErrors, recovery };
}

function install(customPath, options = {}) {
  console.log('🔍 [1/5] 正在执行前置环境全维健康预检 (Pre-flight Checks)...');
  const preflight = runPreflightCheck(customPath);
  for (const c of preflight.checks) {
    const icon = c.passed ? '✅' : (c.critical ? '❌' : '⚠️');
    console.log(`   ${icon} ${c.name}: ${c.detail}`);
  }

  if (!preflight.allPassed) {
    console.error('\n❌ 前置条件检查未通过，安装中止。请根据上方提示排查环境。');
    process.exit(1);
  }

  const asarPath = preflight.asarPath;

  if (os.platform() === 'darwin') {
    console.log('\n⚠️ [macOS 更新提示] 桌面汉化使用本地临时签名，应用内更新下载后可能验签失败。');
    console.log('   如遇此问题，请保存工作并退出应用，从 https://antigravity.google/download 下载官方 DMG，重新安装完整应用。');
    console.log('   启动并确认新版本后再安装对应汉化。仅用 restore 还原 app.asar 无法恢复整个应用的 Google 签名。');
  }

  // 只有在未指定 customPath（即针对当前本机默认宿主安装）时，才检测并征求用户同意后安全退出客户端
  if (!customPath && isProcessRunning()) {
    if (isProtectedEnvironment()) {
      console.log('\n🛡️ [智能体会话无损预注入模式] 检测到当前运行于 Antigravity 会话内部，绝不强关宿主，将预构建汉化包并挂载退出自动生效守护...');
    } else {
      const shouldClose = confirmCloseClient('Antigravity');
      if (!shouldClose) {
        console.log('\nℹ️ 已安全取消安装。请在保存工作并退出 Antigravity 客户端后重新执行。');
        process.exit(0);
      }
      console.log('\n🔄 正在安全退出客户端以释放资源写入锁...');
      closeAntigravitySafely();
    }
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const backupFpPath = path.join(resourcesDir, 'app.asar.bak.fingerprint');
  const tempExtractDir = path.join(resourcesDir, '__asar_temp_unpack__');
  const tempSnapshotDir = path.join(resourcesDir, '__asar_source_snapshot__');
  const tempSourceSnapshot = path.join(tempSnapshotDir, 'app.asar');
  const tempSnapshotUnpacked = tempSourceSnapshot + '.unpacked';

  const cleanupTempArtifacts = () => {
    for (const dir of [tempExtractDir]) {
      if (fs.existsSync(dir)) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
      }
    }
    if (fs.existsSync(tempSnapshotUnpacked)) {
      try {
        const st = fs.lstatSync(tempSnapshotUnpacked);
        if (st.isSymbolicLink()) fs.unlinkSync(tempSnapshotUnpacked);
        else fs.rmSync(tempSnapshotUnpacked, { recursive: true, force: true });
      } catch (_) {}
    }
    if (fs.existsSync(tempSnapshotDir)) {
      try { fs.rmSync(tempSnapshotDir, { recursive: true, force: true }); } catch (_) {}
    }
  };

  cleanupTempArtifacts();
  fs.mkdirSync(tempSnapshotDir, { recursive: true });
  fs.copyFileSync(asarPath, tempSourceSnapshot);
  const origUnpacked = asarPath + '.unpacked';
  if (fs.existsSync(origUnpacked)) {
    try {
      fs.symlinkSync(origUnpacked, tempSnapshotUnpacked, os.platform() === 'win32' ? 'junction' : 'dir');
    } catch (_) {
      copyDirRecursiveSync(origUnpacked, tempSnapshotUnpacked);
    }
  }

  // 1. Backup (严格判据：基于本次实际解包的原包快照校验与备份，防止解包过程中官方版本变更造成撕裂)
  console.log('📦 [2/5] 检查安全备份...');
  const isPatched = isAsarPatched(tempSourceSnapshot, { metaDir: resourcesDir });
  const sourceId = getFileIdentity(tempSourceSnapshot);
  const currentFp = sourceId ? sourceId.fp : null;
  let prevFp = null;
  if (fs.existsSync(backupFpPath)) {
    try { prevFp = fs.readFileSync(backupFpPath, 'utf8').trim(); } catch (e) {}
  }

  if (!isPatched) {
    // 当前确认为官方原生未打补丁版本：指纹变动即代表官方发版更新，立即刷新纯净基准备份
    if (!fs.existsSync(backupPath) || currentFp !== prevFp) {
      if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
      fs.copyFileSync(tempSourceSnapshot, backupPath);
      fs.writeFileSync(backupFpPath, String(currentFp), 'utf8');
      console.log(`✅ 已创建当前官方纯净版本基准备份: ${backupPath} (fingerprint ${currentFp})`);
    } else {
      console.log(`ℹ️ 官方基准备份已是最新 (fingerprint ${currentFp})，跳过重复备份`);
    }
  } else {
    // 当前已打补丁：绝对禁止用已打补丁的文件覆盖/破坏纯净基准备份
    if (fs.existsSync(backupPath)) {
      console.log(`ℹ️ 检测到当前已处于汉化状态，安全保留既有官方纯净基准备份 (${backupPath})`);
    } else {
      console.log(`⚠️ 警告: 当前 ASAR 已包含补丁且无历史纯净备份，跳过基线覆盖以防二次污染`);
    }
  }

  // 2. Extract (严格解包同一份快照字节)
  console.log('⚙️ [3/5] 正在解构资源包 (ASAR)...');
  if (fs.existsSync(tempExtractDir)) {
    fs.rmSync(tempExtractDir, { recursive: true, force: true });
  }

  try {
    runAsarCli(['extract', tempSourceSnapshot, tempExtractDir]);
    if (typeof options.onAfterExtract === 'function') {
      options.onAfterExtract({ asarPath, tempExtractDir, sourceFingerprint: currentFp });
    }
  } catch (err) {
    cleanupTempArtifacts();
    console.error('❌ 解包 app.asar 失败:', err.message);
    if (options.throwOnConflict) throw err;
    process.exit(1);
  }

  // 3. Patch Preload & Menu
  console.log('💉 [4/5] 正在注入汉化引擎与词库...');
  const preloadPath = path.join(tempExtractDir, 'dist', 'preload.js');
  const menuPath = path.join(tempExtractDir, 'dist', 'menu.js');

  if (!fs.existsSync(preloadPath)) {
    console.error(`❌ 未找到 preload 脚本: ${preloadPath}`);
    process.exit(1);
  }

  const bundleScript = getBundleScript();
  let preloadContent = fs.readFileSync(preloadPath, 'utf-8');

  // Check if already patched
  if (preloadContent.includes('Antigravity Chinese Localization Injection')) {
    // Remove the two separators and final newline owned by getBundleScript(),
    // preserving any original trailing newline instead of accumulating blanks.
    const regex = /(?:\r?\n){0,2}\/\/ --- Antigravity Chinese Localization Injection Start ---[\s\S]*?\/\/ --- Antigravity Chinese Localization Injection End ---(?:\r?\n)?/g;
    preloadContent = preloadContent.replace(regex, '');
  }

  preloadContent += '\n' + bundleScript;
  fs.writeFileSync(preloadPath, preloadContent, 'utf-8');

  if (fs.existsSync(menuPath)) {
    patchMenuFile(menuPath);
  }

  const ipcPath = path.join(tempExtractDir, 'dist', 'ipcHandlers.js');
  if (fs.existsSync(LIVE_TRANSLATE_MAIN_PATH)) {
    fs.copyFileSync(LIVE_TRANSLATE_MAIN_PATH, path.join(tempExtractDir, 'dist', 'agyLiveTranslateMain.js'));
  }
  if (fs.existsSync(ipcPath)) {
    patchIpcHandlersFile(ipcPath);
  }

  const wizardHtmlPath = path.join(tempExtractDir, 'dist', 'ideInstall', 'wizardHtml.js');
  if (fs.existsSync(wizardHtmlPath)) {
    patchIdeWizardFile(wizardHtmlPath);
  }

  const updaterPath = path.join(tempExtractDir, 'dist', 'updater.js');
  if (fs.existsSync(updaterPath)) {
    patchUpdaterFile(updaterPath);
  }

  const mainPath = path.join(tempExtractDir, 'dist', 'main.js');
  if (fs.existsSync(mainPath)) {
    patchMainFile(mainPath);
  }

  const trayPath = path.join(tempExtractDir, 'dist', 'tray.js');
  if (fs.existsSync(trayPath)) {
    patchTrayFile(trayPath);
  }

  const wslPath = path.join(tempExtractDir, 'dist', 'wsl.js');
  if (fs.existsSync(wslPath)) {
    patchWslFile(wslPath);
  }

  const splashPath = path.join(tempExtractDir, 'dist', 'provisionSplash.js');
  if (fs.existsSync(splashPath)) {
    patchProvisionSplashFile(splashPath);
  }

  const disconnectedPagePath = path.join(tempExtractDir, 'dist', 'remote', 'disconnectedPage.js');
  if (fs.existsSync(disconnectedPagePath)) {
    patchDisconnectedPageFile(disconnectedPagePath);
  }

  const popupSecurityPath = path.join(tempExtractDir, 'dist', 'webviewPopupSecurity.js');
  if (fs.existsSync(popupSecurityPath)) {
    patchWebviewPopupSecurityFile(popupSecurityPath);
  }

  const deviceChooserPath = path.join(tempExtractDir, 'dist', 'deviceChooser.js');
  if (fs.existsSync(deviceChooserPath)) {
    patchDeviceChooserFile(deviceChooserPath);
  }

  const signInCallbackPath = path.join(tempExtractDir, 'dist', 'remote', 'signInCallback.js');
  if (fs.existsSync(signInCallbackPath)) {
    patchSignInCallbackFile(signInCallbackPath);
  }

  // 4. Pack back
  console.log('🔄 [5/5] 正在重构并应用补丁...');
  const tempNewAsar = path.join(resourcesDir, 'app.asar.new');
  if (fs.existsSync(tempNewAsar)) fs.rmSync(tempNewAsar, { force: true });
  const tempUnpackedDir = tempNewAsar + '.unpacked';
  if (fs.existsSync(tempUnpackedDir)) {
    console.error('❌ 检测到上次重打包遗留的外置目录，请先检查并移走: ' + tempUnpackedDir);
    process.exit(1);
  }

  try {
    const unpackArgs = getUnpackArgs(tempSourceSnapshot);
    runAsarCli(['pack', tempExtractDir, tempNewAsar, ...unpackArgs]);
    const externalCount = verifyUnpackedOutput(tempSourceSnapshot, tempNewAsar);
    if (externalCount) console.log(`✅ 已验证 ${externalCount} 个外置文件的布局与原始内容保持一致`);
    if (fs.existsSync(tempUnpackedDir)) fs.rmSync(tempUnpackedDir, { recursive: true, force: true });

    const candidateWorkPath = path.join(tempSnapshotDir, 'app.asar.new');
    if (fs.existsSync(candidateWorkPath)) fs.rmSync(candidateWorkPath, { force: true });
    fs.renameSync(tempNewAsar, candidateWorkPath);
    const candidateId = getFileIdentity(candidateWorkPath);
    if (!sourceId || !candidateId) {
      throw new Error('CANDIDATE_IDENTITY_UNAVAILABLE');
    }

    const fsOps = options.fsOps || fs;
    const swapOldAsar = path.join(resourcesDir, 'app.asar.swap-old');
    const metaPath = path.join(resourcesDir, '.antigravity_chinese_meta.json');
    const stagedAsar = path.join(resourcesDir, 'app.asar.staged');
    const stagedMetaPath = path.join(resourcesDir, 'app.asar.staged.meta.json');
    if (fs.existsSync(swapOldAsar)) fs.rmSync(swapOldAsar, { force: true });

    const swapOutcome = commitCandidateSwap({
      asarPath,
      swapOldAsar,
      metaPath,
      candidateWorkPath,
      sourceId,
      candidateId,
      restoreTargetPath: tempNewAsar,
      stagedAsar,
      stagedMetaPath,
      upstreamConflictStatus: 'aborted_upstream_update',
      maxAttempts: typeof options.maxAttempts === 'number' ? options.maxAttempts : 5,
      retryDelayMs: typeof options.retryDelayMs === 'number' ? options.retryDelayMs : 400,
      fsOps,
      onBeforeSwapAttempt: options.onBeforeSwapAttempt,
      onBeforePlacePatched: options.onBeforePlacePatched,
      onBeforeWriteMeta: options.onBeforeWriteMeta
    });

    if (swapOutcome.status === 'aborted_upstream_update') {
      cleanupTempArtifacts();
      if (fs.existsSync(tempNewAsar)) try { fs.rmSync(tempNewAsar, { force: true }); } catch (_) {}
      console.warn('⚠️ 检测到解包/安装期间上游官方刚更新了 app.asar，已安全中止安装并完整保留新版客户端（未产生基于旧包的降级补丁）。');
      if (options.returnStatus) return { status: 'aborted_upstream_update', sourceFingerprint: sourceId.fp };
      if (options.throwOnConflict) throw new Error(swapOutcome.reasonCode || 'UPSTREAM_UPDATED_DURING_INSTALL');
      process.exit(1);
    }

    if (swapOutcome.status !== 'applied') {
      const lastError = swapOutcome.error;
      const rollbackErrors = swapOutcome.rollbackErrors || [];
      const currentDiskId = getFileIdentity(asarPath);
      const isLockedErr = lastError && (lastError.code === 'EBUSY' || lastError.code === 'EPERM');
      const allowStagedFallback = options.forceStagedFallback || (!customPath && isProtectedEnvironment());
      const usableCandidate = fs.existsSync(tempNewAsar)
        ? tempNewAsar
        : (fs.existsSync(candidateWorkPath) ? candidateWorkPath : null);

      if (rollbackErrors.length === 0 && allowStagedFallback && isLockedErr && usableCandidate &&
          currentDiskId && currentDiskId.sha256 === sourceId.sha256 &&
          getFileIdentity(usableCandidate)?.sha256 === candidateId.sha256) {
        if (fs.existsSync(stagedAsar)) fs.rmSync(stagedAsar, { force: true });
        if (fs.existsSync(stagedMetaPath)) fs.rmSync(stagedMetaPath, { force: true });
        fs.renameSync(usableCandidate, stagedAsar);
        writeJsonFileAtomic(stagedMetaPath, {
          plusVersion: CURRENT_PLUS_VERSION,
          sourceFingerprint: sourceId.fp,
          sourceSha256: sourceId.sha256,
          stagedFingerprint: candidateId.fp,
          stagedSha256: candidateId.sha256,
          timestamp: Date.now()
        });
        cleanupTempArtifacts();

        if (!options.skipSpawnApplyStaged) {
          try {
            const { spawn } = require('child_process');
            const spawnEnv = { ...process.env };
            if (process.versions && process.versions.electron) spawnEnv.ELECTRON_RUN_AS_NODE = '1';
            const child = spawn(process.execPath, [__filename, 'apply-staged', '--path', asarPath], {
              detached: true,
              stdio: 'ignore',
              windowsHide: true,
              env: spawnEnv
            });
            child.unref();
          } catch (_) {}
        }

        console.log('\n✨ ==============================================');
        console.log('✨ [无损预注入就绪] 最新汉化包已预构建为: app.asar.staged');
        console.log('✨ 已挂载后台静默守候进程：当您稍后正常关闭 Antigravity 客户端时，');
        console.log('✨ 将在 0.5 秒内自动完成原子替换，下次打开即刻呈现中文界面！');
        console.log('✨ ==============================================\n');
        if (process.env.NODE_ENV !== 'test' && (!customPath || process.env.AGY_PLUS_HOME)) {
          try {
            guardianCore.syncRuntimeFromDir(PROJECT_ROOT);
          } catch (_) {}
        }
        if (options.returnStatus) return { status: 'staged', sourceFingerprint: sourceId.fp, stagedFingerprint: candidateId.fp };
        return;
      }

      console.error('\n⚠️ [安全回滚触发] ASAR 替换失败，正在执行出厂原件自动回滚...');
      if (swapOutcome.recovery?.preservedUpstreamLocation) {
        console.error(`ℹ️ 并发到达的官方新版包已保全于: ${swapOutcome.recovery.preservedUpstreamLocation}`);
      }
      if (rollbackErrors.length === 0 && fs.existsSync(tempNewAsar)) {
        try { fs.rmSync(tempNewAsar, { force: true }); } catch (_) {}
      }
      cleanupTempArtifacts();
      console.error('\n❌ 文件被占用或替换失败:', lastError ? lastError.message : '未知错误');
      if (rollbackErrors.length > 0) {
        for (const rb of rollbackErrors) {
          console.error(`❌ 回滚步骤 [${rb.step}] (${rb.from} -> ${rb.to}) 失败: ${rb.error.message}`);
        }
      } else {
        console.error('   Antigravity 客户端可能正在运行并锁定了文件。已保持原版完整，安装中止。');
      }
      if (options.returnStatus) return { status: 'error', error: lastError, rollbackErrors, recovery: swapOutcome.recovery };
      if (options.throwOnConflict) throw lastError || new Error('ASAR_REPLACE_FAILED');
      process.exit(1);
    }

    if (process.env.NODE_ENV !== 'test' && (!customPath || process.env.AGY_PLUS_HOME)) {
      try {
        guardianCore.syncRuntimeFromDir(PROJECT_ROOT);
      } catch (_) {}
    }

    // Clean temp
    cleanupTempArtifacts();

    // macOS codesign
    if (os.platform() === 'darwin') {
      console.log('🔏 [macOS] 正在重签应用签名 (Ad-hoc codesign)...');
      const appPath = asarPath.substring(0, asarPath.indexOf('.app') + 4);
      try {
        execSync(`codesign --force --deep --sign - "${appPath}"`, { stdio: 'ignore' });
        console.log('✅ macOS 签名完成');
      } catch (e) {
        console.warn('⚠️ codesign 自动重签遇到警告，若打开报错可在终端执行: codesign --force --deep --sign - ' + appPath);
      }
    }

    console.log('\n🎉 ==============================================');
    console.log('🎉 汉化补丁安装成功！');
    console.log('🎉 请完全退出并重新启动 Antigravity 客户端即可享受中文界面！');
    console.log('🎉 如需恢复官方英文状态，随时运行: node cli.js restore');
    console.log('🎉 ==============================================\n');
    if (options.returnStatus) return { status: 'applied', sourceFingerprint: sourceId.fp };
  } catch (err) {
    console.error('❌ 重构 app.asar 失败:', err.message);
    if (fs.existsSync(tempUnpackedDir)) fs.rmSync(tempUnpackedDir, { recursive: true, force: true });
    if (fs.existsSync(tempNewAsar)) {
      fs.rmSync(tempNewAsar, { force: true });
    }
    cleanupTempArtifacts();
    if (options.throwOnConflict) throw err;
    process.exit(1);
  }
}

function restore(customPath) {
  console.log('🔍 正在定位 Antigravity 客户端路径...');
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ 未能找到 Antigravity 安装路径。');
    process.exit(1);
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const metaPath = path.join(resourcesDir, '.antigravity_chinese_meta.json');
  const stagedPath = path.join(resourcesDir, 'app.asar.staged');
  const stagedMetaPath = path.join(resourcesDir, 'app.asar.staged.meta.json');

  if (!fs.existsSync(backupPath)) {
    console.error(`❌ 未找到安全备份文件: ${backupPath}，无法自动还原。`);
    process.exit(1);
  }

  const backupFpPath = path.join(resourcesDir, 'app.asar.bak.fingerprint');
  const isPatched = isAsarPatched(asarPath);
  const currentFp = getAsarFingerprint(asarPath);
  let prevFp = null;

  // 1. 优先从 fingerprint 文件读取
  if (fs.existsSync(backupFpPath)) {
    try { prevFp = fs.readFileSync(backupFpPath, 'utf8').trim(); } catch (e) {}
  }

  // 2. 历史无 fingerprint 文件自适应迁移策略 (Provenance & Migration Guard)
  if (!prevFp && fs.existsSync(backupPath)) {
    prevFp = getAsarFingerprint(backupPath);
    // 若备份经检验为官方未修改版本，安全补齐指纹凭据
    if (!isAsarPatched(backupPath) && prevFp) {
      try { fs.writeFileSync(backupFpPath, String(prevFp), 'utf8'); } catch (e) {}
    }
  }

  const isBakPatched = isAsarPatched(backupPath);

  // 核心安全原则 1：如果当前宿主已经是官方原生未打补丁版本，且与备份指纹不一致，严禁跨版本覆盖，自动保护新版！
  if (!isPatched && prevFp && currentFp !== prevFp) {
    console.log('ℹ️ 检测到当前客户端已由官方升级至全新纯净原生版本，无需还原。');
    console.log('🧹 正在安全清理陈旧出厂基准备份与元数据...');
    if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
    if (fs.existsSync(backupFpPath)) fs.rmSync(backupFpPath, { force: true });
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    if (fs.existsSync(stagedMetaPath)) fs.rmSync(stagedMetaPath, { force: true });
    console.log('\n✅ 客户端版本安全保护完成，当前官方全新原生版本已完整保留！\n');
    return;
  }

  // 核心安全原则 2：若旧备份本身存在汉化污染标记（历史遗留损坏备份）且当前是原生版，禁止还原以防二次污染！
  if (!isPatched && isBakPatched) {
    console.warn('⚠️ [安全熔断] 检测到历史备份文件已包含汉化标记且当前客户端为官方原生版，禁止回退覆盖！');
    if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
    if (fs.existsSync(backupFpPath)) fs.rmSync(backupFpPath, { force: true });
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    if (fs.existsSync(stagedMetaPath)) fs.rmSync(stagedMetaPath, { force: true });
    console.log('✅ 已清理污染的历史备份，完整保留当前官方原生客户端。\n');
    return;
  }

  // 1. 进程占用检测与文件锁释放 (仅在针对原生默认宿主路径时生效)
  if (!customPath && isProcessRunning()) {
    const shouldClose = confirmCloseClient('Antigravity');
    if (!shouldClose) {
      console.log('\nℹ️ 已安全取消还原。请在保存工作并退出 Antigravity 客户端后重新执行。');
      process.exit(0);
    }
    console.log('\n🔄 正在安全退出客户端以释放资源写入锁...');
    closeAntigravitySafely();
  }

  console.log(`📦 正在从备份还原原始文件: ${backupPath}`);
  // taskkill 后 Windows 文件锁可能延迟释放，对 EPERM/EBUSY 做跨平台重试
  try {
    let copyErr = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.copyFileSync(backupPath, asarPath);
        copyErr = null;
        break;
      } catch (e) {
        copyErr = e;
        if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
        if (attempt < 4) {
          try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); } catch (_) {}
        }
      }
    }
    if (copyErr) throw copyErr;

    // 清除元数据与可能残留的预注入包
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    if (fs.existsSync(stagedMetaPath)) fs.rmSync(stagedMetaPath, { force: true });

    console.log('\n✅ ==============================================');
    console.log('✅ 已成功还原为官方原生英文版本！');
    console.log('✅ 重启 Antigravity 客户端即可生效。');
    console.log('✅ ==============================================\n');
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EBUSY') {
      console.error('\n❌ 文件被占用 (EPERM): 请确保 Antigravity 客户端已完全退出后再执行还原。\n');
    } else {
      console.error('❌ 还原失败:', err.message);
    }
    process.exit(1);
  }
}

function status(customPath) {
  console.log('📊 正在检查 Antigravity 客户端及汉化状态...\n');
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.log('❌ 状态: 未找到本地 Antigravity 客户端安装。');
    return;
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const hasBackup = fs.existsSync(backupPath);
  const running = isProcessRunning();

  console.log(`• 平台系统:     ${os.platform()} (${os.arch()})`);
  console.log(`• 客户端运行:   ${running ? '🟢 正在运行中' : '⚪ 未运行'}`);
  console.log(`• 资源路径:     ${asarPath}`);
  console.log(`• 安全备份:     ${hasBackup ? '✅ 存在 (' + backupPath + ')' : '⚠️ 无备份'}`);
  
  const patched = isAsarPatched(asarPath);
  const stagedPath = path.join(resourcesDir, 'app.asar.staged');
  const stagedMetaPath = path.join(resourcesDir, 'app.asar.staged.meta.json');
  const hasStaged = !patched && fs.existsSync(stagedPath);
  let stagedStale = false;
  if (hasStaged) {
    try {
      const stagedMeta = JSON.parse(fs.readFileSync(stagedMetaPath, 'utf-8'));
      const currentFp = getAsarFingerprint(asarPath);
      if (!stagedMeta || !stagedMeta.sourceFingerprint || stagedMeta.sourceFingerprint !== currentFp) {
        stagedStale = true;
      }
    } catch (_) {
      stagedStale = true;
    }
  }
  const statusLabel = patched
    ? '🟢 已安装宿主汉化补丁'
    : (hasStaged
      ? (stagedStale
        ? '⚠️ 预注入已失效 (检测到官方客户端已升级，将在重装时自动清理重建)'
        : '🟡 预注入已就绪 (app.asar.staged 已挂载且指纹校验一致，关闭客户端后自动秒级生效)')
      : '⚪ 原生未修改状态');
  console.log(`• 汉化状态:     ${statusLabel}`);

  const pluginDir = getGlobalPluginTargetDir();
  const hasPlugin = fs.existsSync(path.join(pluginDir, 'plugin.json'));
  console.log(`• 社区插件:     ${hasPlugin ? '🟢 已就绪 (Rules & Skills 激活)' : '⚪ 未安装'}`);

  const liveCachePath = path.join(os.homedir(), '.gemini', 'antigravity', 'i18n-live-cache.json');
  const liveCfgPath = path.join(os.homedir(), '.gemini', 'antigravity', 'i18n-live-config.json');
  let liveCacheCount = 0;
  let liveEnabled = true;
  try {
    if (fs.existsSync(liveCachePath)) {
      const c = JSON.parse(fs.readFileSync(liveCachePath, 'utf8'));
      if (c && c.entries) liveCacheCount = Object.keys(c.entries).length;
    }
    if (fs.existsSync(liveCfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(liveCfgPath, 'utf8'));
      if (cfg && typeof cfg.enabled === 'boolean') liveEnabled = cfg.enabled;
    }
  } catch (_) {}
  console.log(`• 实时翻译插件: ${patched ? (liveEnabled ? '🟢 Google 免费翻译引擎已激活' : '🟡 已就绪 (用户已暂停)') : '⚪ 未注入'} (长期缓存 ${liveCacheCount} 条)`);

  const vsExtDir = findVsCodeExtensionDir(customPath);
  if (vsExtDir) {
    const vsPatched = isVsCodeExtensionPatched(vsExtDir);
    console.log(`• VS Code 扩展: ${vsPatched ? '🟢 已安装全景汉化 (含 Webview 代理)' : '⚪ 原生未修改状态'} (${vsExtDir})`);
  } else {
    console.log('• VS Code 扩展: ⚪ 未检测到本机扩展');
  }
  console.log('');
}

function isAsarPatched(asarPath, options = {}) {
  try {
    if (!asarPath || !fs.existsSync(asarPath)) return false;
    const metaDir = options.metaDir || path.dirname(asarPath);
    const metaPath = options.metaPath || path.join(metaDir, '.antigravity_chinese_meta.json');
    const currentFp = getAsarFingerprint(asarPath);

    // 1. 【权威判据】优先匹配正式目录的持久化 Hash/Manifest 清单（支持隔离快照绑定正式元数据）
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta && meta.patchedFingerprint && meta.patchedFingerprint === currentFp) {
          return true;
        }
      } catch (e) {}
    }

    const targetSig = Buffer.from('Antigravity Chinese Localization Injection');

    // 2. 【零依赖大包精准判据】直接按 ASAR 头部索引提取 dist/preload.js 核验，既不受 30MiB 物理偏移限制，也不依赖 @electron/asar
    const preloadBuf = extractFileFromAsar(asarPath, 'dist/preload.js');
    if (preloadBuf) {
      return preloadBuf.includes(targetSig);
    }

    // 3. 【兜底判据】流式滑动窗口签名检索（兼容无 ASAR 索引的合成文件，最大 512KB 缓冲区）
    const fd = fs.openSync(asarPath, 'r');
    const stat = fs.fstatSync(fd);
    const CHUNK_SIZE = 512 * 1024;
    const OVERLAP = targetSig.length;
    const maxScanSize = Math.min(stat.size, 30 * 1024 * 1024);
    let offset = 0;
    let found = false;
    const buf = Buffer.alloc(CHUNK_SIZE + OVERLAP);

    try {
      while (offset < maxScanSize) {
        const bytesToRead = Math.min(CHUNK_SIZE, maxScanSize - offset);
        const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, offset);
        if (bytesRead <= 0) break;
        if (buf.subarray(0, bytesRead).includes(targetSig)) {
          found = true;
          break;
        }
        if (bytesRead < bytesToRead) break;
        offset += bytesToRead;
        // 如果不是最后一块，将末尾 OVERLAP 字节回退，防止签名被块边界切断
        if (offset < maxScanSize && offset >= OVERLAP) {
          offset -= OVERLAP;
        }
      }
    } finally {
      fs.closeSync(fd);
    }
    return found;
  } catch (e) {
    return false;
  }
}

/**
 * 在自愈启动器拉起客户端前，确保：
 * 1) 优先原子提交已预构建好的 app.asar.staged（避免点桌面快捷方式仍进入旧版）；
 * 2) 若客户端未打补丁，或已注入的汉化版本 (plusVersion) 落后于当前 runtime 版本，自动静默升级。
 */
function ensureLatestPatchBeforeLaunch(asarPath, customPath, deps = {}) {
  const resourcesDir = path.dirname(asarPath);
  const stagedAsar = path.join(resourcesDir, 'app.asar.staged');
  const metaPath = path.join(resourcesDir, '.antigravity_chinese_meta.json');
  const applyStagedFn = deps.applyStagedOnce || applyStagedOnce;
  const isPatchedFn = deps.isAsarPatched || isAsarPatched;
  const isRunningFn = deps.isProcessRunning || isProcessRunning;
  const installFn = deps.install || install;
  const targetVersion = deps.currentVersion || CURRENT_PLUS_VERSION;

  let stagedApplied = false;
  if (fs.existsSync(stagedAsar)) {
    console.log('📦 [自愈启动器] 发现待生效的最新版预构建补丁 (app.asar.staged)，正在原子替换...');
    const outcome = applyStagedFn(asarPath, { maxAttempts: 12, retryDelayMs: 120 });
    if (outcome && outcome.result && outcome.result.status === 'applied') {
      stagedApplied = true;
      console.log(`✅ [自愈启动器] 已原子应用预构建补丁 (v${targetVersion})！`);
    }
  }

  let installedPlusVersion = null;
  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta && meta.plusVersion) installedPlusVersion = String(meta.plusVersion);
    } catch (_) {}
  }

  const patched = isPatchedFn(asarPath);
  const versionOutdated = patched && installedPlusVersion !== targetVersion;

  if (!patched || versionOutdated) {
    if (isRunningFn()) {
      console.log('ℹ️ [自愈启动器] 检测到 Antigravity 已在运行，跳过覆盖以免中断现有会话。');
      return { action: 'skipped_running', stagedApplied, installedPlusVersion, targetVersion };
    }
    if (!patched) {
      console.log('⚡ 检测到官方版本更新（补丁已被覆盖），正在自动静默重新注入汉化...');
    } else {
      console.log(`⚡ 检测到汉化运行时已更新 (${installedPlusVersion || '旧版'} -> v${targetVersion})，正在自动升级客户端补丁...`);
    }
    installFn(customPath);
    console.log(`✅ 自动${patched ? '升级' : '修复'}注入完成 (v${targetVersion})！`);
    return { action: patched ? 'upgraded' : 'repatched', stagedApplied, installedPlusVersion, targetVersion };
  }

  if (stagedApplied) {
    return { action: 'staged_applied', stagedApplied: true, installedPlusVersion, targetVersion };
  }
  console.log(`🟢 汉化补丁完好有效 (v${targetVersion})。`);
  return { action: 'up_to_date', stagedApplied: false, installedPlusVersion, targetVersion };
}

function launch(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ 未能找到 Antigravity 安装路径。');
    process.exit(1);
  }

  console.log('🚀 [自愈启动器] 正在检查客户端汉化状态与版本...');
  ensureLatestPatchBeforeLaunch(asarPath, customPath);

  console.log('🚀 正在启动 Antigravity 客户端...');
  const { spawn } = require('child_process');

  if (process.platform === 'win32') {
    const appDir = path.dirname(path.dirname(asarPath));
    const exePath = path.join(appDir, 'Antigravity.exe');
    if (fs.existsSync(exePath)) {
      const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
      child.unref();
      console.log('✨ 客户端已启动。');
    }
  } else if (process.platform === 'darwin') {
    const appIndex = asarPath.indexOf('.app');
    const appPath = appIndex !== -1 ? asarPath.substring(0, appIndex + 4) : '/Applications/Antigravity.app';
    try {
      const child = spawn('open', ['-a', appPath], { detached: true, stdio: 'ignore' });
      child.on('error', () => {
        spawn('open', ['-a', 'Antigravity'], { detached: true, stdio: 'ignore' }).unref();
      });
      child.unref();
      console.log('✨ 客户端已启动。');
    } catch (e) {
      try { execSync(`open -a "${appPath}" || open -a "Antigravity" || true`, { stdio: 'ignore' }); } catch (_) {}
      console.log('✨ 客户端已启动。');
    }
  } else {
    try {
      const child = spawn('antigravity', [], { detached: true, stdio: 'ignore' });
      child.on('error', () => {
        spawn('google-antigravity', [], { detached: true, stdio: 'ignore' }).unref();
      });
      child.unref();
      console.log('✨ 客户端已启动。');
    } catch (e) {}
  }
}

function watch(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ 未能找到 Antigravity 安装路径。');
    process.exit(1);
  }

  console.log('👀 [自动守护进程] 已启动！正在持续监听 Antigravity 更新...');
  console.log(`📁 监控路径: ${asarPath}`);
  console.log('💡 当官方触发自动升级覆盖文件时，守护进程将自动秒级完成汉化重新注入。\n');

  const resourcesDir = path.dirname(asarPath);
  let debounceTimer = null;

  fs.watch(resourcesDir, (eventType, filename) => {
    if (filename && filename.toLowerCase().includes('app.asar')) {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!isProcessRunning() && !isAsarPatched(asarPath)) {
          console.log('\n🔔 检测到 app.asar 变更且为未汉化状态（官方可能刚完成升级）！');
          console.log('⚡ 正在自动重新注入汉化...');
          try {
            install(customPath);
            console.log('🎉 自动更新注入成功！\n');
          } catch (e) {
            console.error('⚠️ 自动重新注入遇到冲突:', e.message);
          }
        }
      }, 2000);
    }
  });
}

function getGlobalPluginTargetDir() {
  if (process.env.AGY_PLUGIN_DIR) {
    return process.env.AGY_PLUGIN_DIR;
  }
  const homedir = os.homedir();
  return path.join(homedir, '.gemini', 'config', 'plugins', 'chinese-toolkit');
}

function copyDirRecursiveSync(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcEntry = path.join(srcDir, entry.name);
    const destEntry = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveSync(srcEntry, destEntry);
    } else {
      fs.copyFileSync(srcEntry, destEntry);
    }
  }
}

function installPlugin() {
  console.log('🔌 正在安装 Antigravity 社区中文智能体插件与守护驾驶舱...');
  const srcPluginDir = path.join(PROJECT_ROOT, 'plugins', 'chinese-toolkit');
  const targetDir = getGlobalPluginTargetDir();

  if (!fs.existsSync(srcPluginDir)) {
    console.error('❌ 未找到插件源目录:', srcPluginDir);
    return;
  }

  guardianCore.ensurePluginInstalledAndEnabled(srcPluginDir, { pluginTargetDir: targetDir });
  if (process.env.NODE_ENV !== 'test') {
    try {
      guardianCore.syncRuntimeFromDir(PROJECT_ROOT);
    } catch (_) {}
  }
  console.log(`✅ 插件已安装并自动启用: ${targetDir}`);
  console.log('🎉 中文交互规则 (Rules)、诊断技能 (Skills) 与侧边栏「中文汉化守护」驾驶舱已就绪！\n');
}

function uninstallPlugin() {
  console.log('🔌 正在卸载 Antigravity 社区中文智能体插件...');
  const targetDir = getGlobalPluginTargetDir();
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    console.log(`✅ 已从全局目录移除插件: ${targetDir}\n`);
  } else {
    console.log('ℹ️ 全局插件目录中未发现该插件。\n');
  }
}

/**
 * 安全应用预构建的 app.asar.staged：
 * 1. 先核验来源指纹与当前磁盘 app.asar 指纹一致，且 staged 自身指纹未被篡改；
 *    若官方已升级（stale）则清理过期预注入包并保留新版 app.asar。
 * 2. 交换或写入元数据失败时自动回滚至原 app.asar，并在遇锁时返回完整回滚诊断。
 */
function commitStagedSwap(asarPath, options = {}) {
  const fsOps = options.fsOps || fs;
  const resourcesDir = path.dirname(asarPath);
  const stagedAsar = path.join(resourcesDir, 'app.asar.staged');
  const stagedMetaPath = path.join(resourcesDir, 'app.asar.staged.meta.json');
  const swapOldAsar = path.join(resourcesDir, 'app.asar.swap-old');
  const metaPath = path.join(resourcesDir, '.antigravity_chinese_meta.json');

  if (!fs.existsSync(stagedAsar)) {
    return { status: 'missing' };
  }

  let stagedMeta = null;
  if (fs.existsSync(stagedMetaPath)) {
    try { stagedMeta = JSON.parse(fs.readFileSync(stagedMetaPath, 'utf8')); } catch (_) {}
  }

  const sourceId = getFileIdentity(asarPath);
  const candidateWorkPath = path.join(resourcesDir, `.__asar_staged_candidate_${process.pid}_${Date.now()}`);
  try {
    fs.copyFileSync(stagedAsar, candidateWorkPath);
  } catch (copyErr) {
    return { status: 'error', error: copyErr, rollbackErrors: [], recovery: { asarExists: fs.existsSync(asarPath) } };
  }

  const candidateId = getFileIdentity(candidateWorkPath);
  const sourceMatched = !!(
    stagedMeta &&
    stagedMeta.sourceFingerprint &&
    stagedMeta.stagedFingerprint &&
    sourceId &&
    candidateId &&
    stagedMeta.sourceFingerprint === sourceId.fp &&
    stagedMeta.stagedFingerprint === candidateId.fp &&
    (!stagedMeta.sourceSha256 || sourceId.sha256 === stagedMeta.sourceSha256) &&
    (!stagedMeta.stagedSha256 || candidateId.sha256 === stagedMeta.stagedSha256)
  );

  const cleanupWorkAndInvalidStaged = () => {
    if (fs.existsSync(candidateWorkPath)) try { fs.rmSync(candidateWorkPath, { force: true }); } catch (_) {}
    let keepFreshStaged = false;
    try {
      if (fs.existsSync(stagedMetaPath) && fs.existsSync(stagedAsar) && sourceId) {
        const latestMeta = JSON.parse(fs.readFileSync(stagedMetaPath, 'utf8'));
        const latestStagedId = getFileIdentity(stagedAsar);
        keepFreshStaged = !!(
          latestMeta && latestStagedId &&
          latestMeta.sourceFingerprint === sourceId.fp &&
          latestMeta.stagedFingerprint === latestStagedId.fp
        );
      }
    } catch (_) {}
    if (!keepFreshStaged) {
      try { if (fs.existsSync(stagedAsar)) fs.rmSync(stagedAsar, { force: true }); } catch (_) {}
      try { if (fs.existsSync(stagedMetaPath)) fs.rmSync(stagedMetaPath, { force: true }); } catch (_) {}
    }
  };

  if (!sourceMatched) {
    cleanupWorkAndInvalidStaged();
    return { status: 'stale' };
  }

  try {
    const outcome = commitCandidateSwap({
      asarPath,
      swapOldAsar,
      metaPath,
      candidateWorkPath,
      sourceId,
      candidateId,
      restoreTargetPath: stagedAsar,
      stagedAsar,
      stagedMetaPath,
      upstreamConflictStatus: 'stale',
      maxAttempts: typeof options.maxAttempts === 'number' ? options.maxAttempts : 10,
      retryDelayMs: typeof options.retryDelayMs === 'number' ? options.retryDelayMs : 150,
      fsOps,
      beforeSwapAttempt() {
        if (!fs.existsSync(stagedAsar) || getFileIdentity(stagedAsar)?.sha256 !== candidateId.sha256) {
          cleanupWorkAndInvalidStaged();
          return 'stale';
        }
        return null;
      },
      onBeforeSwapAttempt: options.onBeforeSwapAttempt,
      onBeforePlacePatched: options.onBeforePlacePatched,
      onBeforeWriteMeta: options.onBeforeWriteMeta
    });

    if (outcome.status === 'stale') return { status: 'stale' };
    if (outcome.status === 'applied') return { status: 'applied', fingerprint: candidateId.fp };
    return outcome;
  } finally {
    if (fs.existsSync(candidateWorkPath) && getFileIdentity(candidateWorkPath)?.sha256 === candidateId.sha256) {
      try { fs.rmSync(candidateWorkPath, { force: true }); } catch (_) {}
    }
  }
}

function applyStagedOnce(asarPath, options = {}) {
  const res = commitStagedSwap(asarPath, options);
  if (res.status === 'error') {
    const errMsg = res.error ? res.error.message : '未知错误';
    console.error(`❌ 应用 app.asar.staged 失败: ${errMsg}`);
    if (res.rollbackErrors && res.rollbackErrors.length > 0) {
      for (const rb of res.rollbackErrors) {
        console.error(`❌ 回滚步骤 [${rb.step}] (${rb.from} -> ${rb.to}) 失败: ${rb.error.message}`);
      }
      if (res.recovery?.originalFileLocation) {
        console.error(`ℹ️ 原始未修改包仍完整保留在: ${res.recovery.originalFileLocation}`);
      }
      if (res.recovery?.preservedUpstreamLocation) {
        console.error(`ℹ️ 并发到达的官方新版包已保全于: ${res.recovery.preservedUpstreamLocation}`);
      }
    }
    return { exitCode: 1, result: res };
  }
  if (res.status === 'stale') {
    console.warn('ℹ️ 检测到官方客户端已更新，已作废过期 app.asar.staged 并保留当前官方包。');
  }
  return { exitCode: 0, result: res };
}

function manualInstall(customPath, io = {}) {
  console.log('================================================================');
  console.log('  Antigravity 汉化补丁 + Google 实时翻译插件 手动安装向导');
  console.log('================================================================\n');

  const readLineSync = io.readLine || (() => {
    const buf = Buffer.alloc(512);
    try {
      const bytes = fs.readSync(0, buf, 0, buf.length, null);
      return buf.toString('utf8', 0, bytes).trim();
    } catch (e) {
      return 'q';
    }
  });
  const checkRunning = io.isProcessRunning || isProcessRunning;
  const findVsExt = io.findVsCodeExtensionDir || findVsCodeExtensionDir;
  const findAsar = io.findAsarPath || findAsarPath;
  const installVsExt = io.installVsCodePatch || installVsCodePatch;

  console.log('🔍 正在自动探测本机 Antigravity 安装目录（支持 C/D/E/F 盘、注册表与快捷方式）...');
  let asarPath = findAsar(customPath);
  let vsExtDir = findVsExt(customPath);
  let skipDesktop = false;

  if (!asarPath && vsExtDir) {
    console.log(`\nℹ️ 未自动检测到 Antigravity 桌面客户端，但检测到已安装的 VS Code 扩展：\n   ${vsExtDir}`);
    console.log('   - 直接按 [Enter]：立即为 VS Code 扩展安装汉化并配置插件；');
    console.log('   - 输入 D：手动指定/拖入桌面客户端目录；输入 Q 退出。');
    process.stdout.write('👉 请选择 [Enter 安装扩展 / D 指定桌面路径 / Q 退出]: ');
    const choice = readLineSync().toLowerCase();
    if (choice === 'q' || choice === 'quit' || choice === 'exit') {
      console.log('\nℹ️ 已取消安装。');
      return;
    }
    if (choice === 'd') {
      // 进入下方路径输入循环
    } else {
      skipDesktop = true;
    }
  }

  while (!asarPath && !skipDesktop) {
    console.log('\n⚠️ 未在默认路径、多盘符或注册表中自动找到 Antigravity 安装目录。');
    console.log('   请把 Antigravity 安装文件夹（或 Antigravity.exe / app.asar）拖入此窗口后按 [Enter]（输入 S 跳过桌面端，输入 Q 退出）：');
    process.stdout.write('👉 请输入或拖入路径: ');
    const input = readLineSync().replace(/^["']|["']$/g, '');
    if (!input || input.toLowerCase() === 'q') {
      console.log('\nℹ️ 已取消安装。');
      return;
    }
    if (input.toLowerCase() === 's') {
      skipDesktop = true;
      break;
    }
    let cleanDir = input;
    if (/\.exe$/i.test(cleanDir)) cleanDir = path.dirname(cleanDir);
    const resolved = path.resolve(cleanDir);
    const tries = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
      ? [path.join(resolved, 'resources', 'app.asar'), path.join(resolved, 'app.asar'), path.join(resolved, 'Contents', 'Resources', 'app.asar')]
      : [resolved];
    asarPath = tries.find(p => fs.existsSync(p) && fs.statSync(p, { throwIfNoEntry: false })?.isFile()) || null;
    if (asarPath) {
      customPath = resolved;
    } else {
      console.log('❌ 该路径下未找到 app.asar，请确认目录是否正确。');
    }
  }

  let stagedPath = null;
  if (asarPath && !skipDesktop) {
    console.log(`✅ 已定位 Antigravity 客户端: ${asarPath}\n`);
    const resourcesDir = path.dirname(asarPath);
    stagedPath = path.join(resourcesDir, 'app.asar.staged');

    // 1. 等待宿主客户端退出；受保护会话与 AGY_NO_KILL=1 下严禁提供或执行强杀，保护未保存窗口
    const protectedEnv = isProtectedEnvironment();
    while (checkRunning()) {
      console.log('⚠️ 检测到 Antigravity 客户端仍在运行（可能最小化在系统托盘）。');
      if (protectedEnv) {
        console.log('🛡️ 当前处于受保护会话 / AGY_NO_KILL 模式，禁止自动结束进程以防丢失其他窗口工作。');
        console.log('   请先正常关闭全部桌面窗口与系统托盘后按 [Enter] 重检（输入 Q 取消）:');
        process.stdout.write('👉 请选择 [Enter 重检 / Q 退出]: ');
      } else {
        console.log('   - 请先彻底退出 Antigravity，然后直接按 [Enter] 重新检测；');
        console.log('   - 或者输入 Y 后按 [Enter] 由安装程序安全关闭进程并继续（输入 Q 取消）:');
        process.stdout.write('👉 请选择 [Enter 重检 / Y 自动关闭 / Q 退出]: ');
      }
      const ans = readLineSync().toLowerCase();
      if (ans === 'q' || ans === 'quit' || ans === 'exit') {
        console.log('\nℹ️ 已取消安装。');
        return;
      }
      if (!protectedEnv && (ans === 'y' || ans === 'yes')) {
        console.log('🔄 正在关闭残留的 Antigravity 进程...');
        closeAntigravitySafely();
        try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500); } catch (_) {}
      } else if (protectedEnv && (ans === 'y' || ans === 'yes')) {
        console.warn('🛡️ [安全拦截] 受保护环境下不允许强制结束进程，请手动正常退出客户端后按回车继续。');
      }
      console.log('');
    }

    console.log('✅ 已确认 Antigravity 客户端完全退出，开始应用更新...\n');

    // 2. 优先安全核验并应用 app.asar.staged；若指纹已过期或异常则自动基于当前官方包重构建
    let appliedStaged = false;
    if (fs.existsSync(stagedPath)) {
      console.log('📦 检测到预构建汉化包 (app.asar.staged)，正在核验来源指纹并应用...');
      const swapRes = commitStagedSwap(asarPath, { maxAttempts: 8, retryDelayMs: 300 });
      if (swapRes.status === 'applied') {
        console.log('🎉 已成功将预构建汉化包原子应用至客户端！');
        appliedStaged = true;
      } else if (swapRes.status === 'stale') {
        console.warn('ℹ️ 检测到官方版本已更新（旧预构建包来源指纹不匹配），已自动作废旧包并将基于当前新版重新构建...');
      } else {
        console.warn('⚠️ 应用预构建包失败，已回滚原版并转为完整重新构建安装...');
      }
    }
    if (!appliedStaged) {
      install(customPath);
    }
  }

  // 3. 同步部署社区插件
  installPlugin();

  // 4. 联动安装 VS Code 扩展（按已检测到的组件分别处理）
  vsExtDir = vsExtDir || findVsExt(customPath);
  if (vsExtDir) {
    try {
      const vsRes = installVsExt(vsExtDir);
      console.log(vsRes.success ? `✅ [VS Code 联动] ${vsRes.message}` : `⚠️ [VS Code 联动] ${vsRes.message}`);
    } catch (vsErr) {
      console.warn('⚠️ [VS Code 联动] 注入跳过:', vsErr.message);
    }
  }

  // 5. 校验最终状态
  console.log('');
  if (asarPath && !skipDesktop) {
    status(customPath);
    if (stagedPath && fs.existsSync(stagedPath)) {
      console.warn('⚠️ 警告: 仍然存在未清除的 app.asar.staged，请检查文件是否被其他安全软件占用！');
      process.exitCode = 1;
      return;
    }
  } else if (vsExtDir) {
    const patchedVs = isVsCodeExtensionPatched(vsExtDir);
    console.log(`• VS Code 扩展: ${patchedVs ? '🟢 已安装全景汉化' : '⚪ 未汉化'} (${vsExtDir})`);
  }
  console.log('🎉 全部检验通过！最新汉化与本地化插件已成功就绪！\n');
}

function applyStagedNow(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ 未能找到 Antigravity 客户端路径。');
    process.exit(1);
  }
  const resourcesDir = path.dirname(asarPath);
  const stagedAsar = path.join(resourcesDir, 'app.asar.staged');

  if (!fs.existsSync(stagedAsar)) {
    console.log('ℹ️ 未发现待应用的 app.asar.staged，转为执行完整安装...');
    install(customPath);
    return;
  }

  if (!customPath && isProcessRunning()) {
    console.error('❌ 检测到 Antigravity.exe 仍在运行（可能驻留在系统托盘），请先完全退出后再试。');
    process.exit(2);
  }

  const swapRes = commitStagedSwap(asarPath, { maxAttempts: 8, retryDelayMs: 300 });
  if (swapRes.status === 'applied') {
    console.log('🎉 已成功将预构建汉化包 (app.asar.staged) 原子应用至客户端！');
    return;
  }
  if (swapRes.status === 'stale') {
    console.warn('ℹ️ 检测到官方版本已更新（预构建包来源指纹与当前原包不匹配），已安全作废过期预构建包并保留当前原包。');
    if (customPath) {
      // 自定义目标直接基于当前新版重构建；保持桌面文件安全不降级
      return;
    }
    install(customPath);
    return;
  }
  console.error('❌ 应用 app.asar.staged 失败并已自动回滚:', swapRes.error ? swapRes.error.message : '文件被占用');
  process.exit(1);
}

function applyStagedWhenUnlocked(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) process.exit(0);
  const resourcesDir = path.dirname(asarPath);
  const stagedAsar = path.join(resourcesDir, 'app.asar.staged');

  let ticks = 0;
  const maxTicks = 144000; // 最多静默守候 12 小时 (300ms * 144000)
  const timer = setInterval(() => {
    ticks++;
    if (ticks > maxTicks || !fs.existsSync(stagedAsar)) {
      clearInterval(timer);
      process.exit(0);
    }
    if (!isProcessRunning()) {
      clearInterval(timer);
      const outcome = applyStagedOnce(asarPath, { maxAttempts: 10, retryDelayMs: 150 });
      process.exit(outcome.exitCode);
    }
  }, 300);
}

// CLI Routing
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';

  let customPath = null;
  const pathArgIdx = args.indexOf('--path');
  if (pathArgIdx !== -1) {
    if (!args[pathArgIdx + 1] || args[pathArgIdx + 1].startsWith('-')) {
      console.error('❌ --path 后必须提供客户端或扩展路径。');
      process.exit(1);
    }
    customPath = args[pathArgIdx + 1];
  }

  switch (command) {
    case 'install':
    case 'patch': {
      const vsExtDir = findVsCodeExtensionDir(customPath);
      const asarPath = customPath && vsExtDir ? null : findAsarPath(customPath);
      if (asarPath) install(customPath);
      else console.log('ℹ️ 未检测到桌面客户端，跳过桌面补丁。');
      if (args.includes('--with-plugin')) {
        installPlugin();
      }
      // 弹性自适应联动：自动检测并为本机 VS Code 扩展注入全景汉化
      try {
        if (vsExtDir) {
          console.log('\n📦 [全家桶联动] 检测到本机 VS Code 扩展，正在同步注入全景中文本地化...');
          const vsRes = installVsCodePatch(vsExtDir);
          if (vsRes.success) {
            console.log(`✅ [全家桶联动] ${vsRes.message}`);
          } else {
            console.error(`❌ [全家桶联动] ${vsRes.message}`);
            process.exitCode = 1;
          }
        }
      } catch (vsErr) {
        console.error('❌ [全家桶联动] VS Code 扩展注入失败:', vsErr.message);
        process.exitCode = 1;
      }
      if (!asarPath && !vsExtDir && !args.includes('--with-plugin')) {
        console.error('❌ 未检测到可安装汉化补丁的客户端或 VS Code 扩展。');
        process.exitCode = 1;
      }
      break;
    }
    case 'manual-install':
      manualInstall(customPath);
      break;
    case 'apply-staged':
      if (args.includes('--now')) {
        applyStagedNow(customPath);
      } else {
        applyStagedWhenUnlocked(customPath);
      }
      break;
    case 'install-plugin':
    case 'plugin:install':
      installPlugin();
      break;
    case 'uninstall-plugin':
    case 'plugin:uninstall':
      uninstallPlugin();
      break;
    case 'restore':
    case 'uninstall': {
      const vsExtDir = findVsCodeExtensionDir(customPath);
      const asarPath = customPath && vsExtDir ? null : findAsarPath(customPath);
      if (asarPath) restore(customPath);
      if (!customPath) uninstallPlugin();
      // 弹性自适应联动：自动检测并恢复本机 VS Code 扩展至官方原生
      try {
        if (vsExtDir && isVsCodeExtensionPatched(vsExtDir)) {
          console.log('\n🔄 [全家桶联动] 检测到本机 VS Code 扩展处于汉化状态，正在同步还原官方英文原版...');
          const vsRes = restoreVsCodePatch(vsExtDir);
          if (vsRes.success) {
            console.log(`✅ [全家桶联动] ${vsRes.message}`);
          } else {
            console.error(`❌ [全家桶联动] ${vsRes.message}`);
            process.exitCode = 1;
          }
        }
      } catch (err) {
        console.error('❌ [全家桶联动] VS Code 扩展还原失败:', err.message);
        process.exitCode = 1;
      }
      break;
    }
    case 'install:vscode':
    case 'install-vscode':
    case 'vscode:install': {
      console.log('📦 正在为 VS Code 扩展 (Google Antigravity) 注入中文本地化...');
      const res = installVsCodePatch(customPath);
      if (res.success) {
        console.log(`✅ ${res.message}`);
      } else {
        console.error(`❌ ${res.message}`);
        process.exit(1);
      }
      break;
    }
    case 'restore:vscode':
    case 'restore-vscode':
    case 'vscode:restore': {
      console.log('🔄 正在还原 VS Code 扩展 (Google Antigravity) 至官方英文原版...');
      const res = restoreVsCodePatch(customPath);
      if (res.success) {
        console.log(`✅ ${res.message}`);
      } else {
        console.error(`❌ ${res.message}`);
        process.exit(1);
      }
      break;
    }
    case 'status:vscode':
    case 'vscode:status': {
      const extDir = findVsCodeExtensionDir(customPath);
      if (!extDir) {
        console.log('ℹ️ 未检测到 VS Code 的 Google Antigravity 扩展目录。');
      } else {
        const patched = isVsCodeExtensionPatched(extDir);
        console.log(`📁 扩展路径: ${extDir}`);
        console.log(`🌐 汉化状态: ${patched ? '✅ 已汉化 (Patched)' : '⚪ 原生未汉化 (Unpatched)'}`);
      }
      break;
    }
    case 'check':
    case 'preflight':
      console.log('=== 执行前置环境全维健康预检 (Pre-flight Health Check) ===\n');
      const preflightRes = runPreflightCheck(customPath);
      for (const c of preflightRes.checks) {
        const icon = c.passed ? '✅' : (c.critical ? '❌' : '⚠️');
        console.log(`  ${icon} [${c.name}]: ${c.detail}`);
      }
      if (preflightRes.allPassed) {
        console.log('\n🎉 所有核心前置条件 100% 就绪，可直接执行安装！');
      } else {
        console.log('\n❌ 部分核心前置条件未满足，请根据上方提示调整环境后再试。');
      }
      break;
    case 'status':
      status(customPath);
      break;
    case 'launch':
      launch(customPath);
      break;
    case 'watch':
    case 'daemon':
      watch(customPath);
      break;
    case 'sync-guardian': {
      const synced = guardianCore.syncRuntimeFromDir(PROJECT_ROOT);
      console.log(`✅ 外置持久化运行中心已同步 (v${synced.version}): ${synced.runtimeDir}`);
      installPlugin();
      const shortcutPath = guardianCore.getSelfHealingShortcutPath();
      if (shortcutPath && fs.existsSync(shortcutPath)) {
        const sc = guardianCore.createSelfHealingShortcut();
        console.log(`✅ 已同步刷新桌面自愈快捷方式: ${sc.shortcutPath}`);
      }
      break;
    }
    case 'create-shortcut': {
      guardianCore.syncRuntimeFromDir(PROJECT_ROOT);
      const sc = guardianCore.createSelfHealingShortcut();
      console.log(`✅ 已生成桌面中文自愈快捷方式: ${sc.shortcutPath}`);
      break;
    }
    case 'help':
    default:
      console.log(`
Antigravity 社区中文本地化工具 (Antigravity Chinese Localization)

用法:
  node cli.js install              # 安装已检测到的桌面客户端及 VS Code 扩展汉化
  node cli.js restore              # 一键还原客户端（恢复官方英文原版）
  node cli.js status               # 检测当前客户端与汉化状态
  node cli.js install:vscode       # 一键安装 VS Code 扩展 (Google Antigravity) 中文汉化
  node cli.js restore:vscode       # 一键还原 VS Code 扩展（恢复官方英文原版）
  node cli.js status:vscode        # 检测当前 VS Code 扩展汉化状态
  node cli.js install-plugin       # 安装 Antigravity 社区中文智能体插件
  node cli.js uninstall-plugin     # 卸载社区中文智能体插件
  node cli.js check                # 前置环境全维健康预检 (Node 弹性版本、NPX、客户端路径与进程)
  node cli.js launch               # 自愈启动（自动检测版本覆盖并重打补丁后启动）
  node cli.js watch                # 守护模式（后台监听官方更新，发现覆盖自动重新汉化）
  node cli.js install --path <dir> # 指定自定义客户端或扩展目标

选项:
  --path <path>    指定 Antigravity 的安装目录、app.asar 或 VS Code 扩展路径
  --with-plugin    在执行 install 时同步安装社区插件
`);
      break;
  }
}

module.exports = {
  getBundleScript,
  getCandidateAsarPaths,
  findAsarPath,
  tryRecoverSwappedAsar,
  isAsarPatched,
  getAsarFingerprint,
  runPreflightCheck,
  patchMenuFile,
  patchMainFile,
  patchTrayFile,
  patchWslFile,
  patchProvisionSplashFile,
  patchDisconnectedPageFile,
  patchWebviewPopupSecurityFile,
  patchDeviceChooserFile,
  patchSignInCallbackFile,
  patchIpcHandlersFile,
  confirmCloseClient,
  closeAntigravitySafely,
  isProtectedEnvironment,
  install,
  commitStagedSwap,
  applyStagedOnce,
  ensureLatestPatchBeforeLaunch,
  CURRENT_PLUS_VERSION,
  manualInstall,
  findVsCodeExtensionDir,
  isVsCodeExtensionPatched,
  installVsCodePatch,
  restoreVsCodePatch
};
