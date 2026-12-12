'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const guardian = require('../core/guardian-core');

const REPO_ROOT = path.resolve(__dirname, '..');

async function safeRmDir(dirPath) {
  for (let i = 0; i < 15; i++) {
    try {
      if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
      }
      return;
    } catch (err) {
      if (i === 14) throw err;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}

test('compareSemver compares multi-part version strings accurately', () => {
  assert.equal(guardian.compareSemver('3.6.0', '3.5.0'), 1);
  assert.equal(guardian.compareSemver('v3.6.0', '3.6.0'), 0);
  assert.equal(guardian.compareSemver('3.5.9', '3.6.0'), -1);
  assert.equal(guardian.compareSemver('3.10.0', '3.9.9'), 1);
});

test('syncRuntimeFromDir creates self-contained runtime with @electron/asar and manifest', t => {
  const tmpPlus = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plus-home-'));
  t.after(async () => safeRmDir(tmpPlus));

  const res = guardian.syncRuntimeFromDir(REPO_ROOT, { plusHome: tmpPlus });
  assert.equal(res.version, require('../package.json').version);
  assert.ok(fs.existsSync(path.join(res.runtimeDir, 'cli.js')));
  assert.ok(fs.existsSync(path.join(res.runtimeDir, 'dist', 'zh-CN.bundle.json')));
  assert.ok(fs.existsSync(path.join(res.runtimeDir, 'core', 'guardian-core.js')));
  assert.ok(fs.existsSync(path.join(res.runtimeDir, 'node_modules', '@electron', 'asar', 'package.json')));
  assert.ok(fs.existsSync(path.join(res.runtimeDir, 'plugins', 'chinese-toolkit', 'sidecars', 'i18n_guardian', 'sidecar.json')));

  const manifest = guardian.loadManifest(tmpPlus);
  assert.equal(manifest.autoPreserveOnClientUpdate, true);
  assert.equal(manifest.version, res.version);
});

test('ensurePluginInstalledAndEnabled merges plugin enablement without clobbering existing config', t => {
  const tmpGemini = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gemini-home-'));
  t.after(async () => safeRmDir(tmpGemini));

  const cfgPath = path.join(tmpGemini, 'config', 'config.json');
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    plugins: {
      'cache-sentinel': { enabled: true },
      'notion': { enabled: false }
    },
    userSettings: { themeMode: 'THEME_MODE_DARK' }
  }, null, 2));

  const targetPlugin = path.join(tmpGemini, 'config', 'plugins', 'chinese-toolkit');
  const res = guardian.ensurePluginInstalledAndEnabled(
    path.join(REPO_ROOT, 'plugins', 'chinese-toolkit'),
    { pluginTargetDir: targetPlugin, geminiHome: tmpGemini }
  );

  assert.equal(res.enabled, true);
  assert.ok(fs.existsSync(path.join(targetPlugin, 'sidecars', 'i18n_guardian', 'main.mjs')));
  const updated = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  assert.equal(updated.plugins['chinese-toolkit'].enabled, true);
  assert.equal(updated.plugins['cache-sentinel'].enabled, true);
  assert.equal(updated.plugins['notion'].enabled, false);
  assert.equal(updated.userSettings.themeMode, 'THEME_MODE_DARK');
});

test('ensureLegacyTranslationPreserved builds staged package for simulated newly updated official asar', async t => {
  const asarLib = require('@electron/asar');
  const asarPkgPath = require.resolve('@electron/asar/package.json');
  const asarPkg = JSON.parse(fs.readFileSync(asarPkgPath, 'utf8'));
  const asarEntry = path.resolve(path.dirname(asarPkgPath), typeof asarPkg.bin === 'string' ? asarPkg.bin : asarPkg.bin.asar);
  const tmpPlus = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plus-preserve-'));
  const tmpApp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-mock-client-'));
  const mockAsar = path.join(tmpApp, 'resources', 'app.asar');
  t.after(async () => {
    try { if (typeof asarLib.uncacheAll === 'function') asarLib.uncacheAll(); } catch (_) {}
    await safeRmDir(tmpPlus);
    await safeRmDir(tmpApp);
  });

  guardian.syncRuntimeFromDir(REPO_ROOT, { plusHome: tmpPlus });

  // 构建模拟官方刚升级的原生 app.asar（不含中文注入标记），通过子进程打包以确保 WriteStream 句柄彻底释放
  const srcExtract = path.join(tmpApp, 'raw');
  fs.mkdirSync(path.join(srcExtract, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(srcExtract, 'package.json'), JSON.stringify({ name: 'antigravity', version: '2.99.0' }));
  fs.writeFileSync(path.join(srcExtract, 'dist', 'preload.js'), '"use strict";\n// clean upstream 2.99.0 preload\n');
  fs.mkdirSync(path.dirname(mockAsar), { recursive: true });
  execFileSync(process.execPath, [asarEntry, 'pack', srcExtract, mockAsar], { stdio: 'ignore' });

  const prevPlus = process.env.AGY_PLUS_HOME;
  process.env.AGY_PLUS_HOME = tmpPlus;
  try {
    const stateBefore = guardian.inspectSystemState({
      plusHome: tmpPlus,
      customPath: mockAsar,
      findAsarPath: () => mockAsar,
      isProcessRunning: () => true
    });
    assert.equal(stateBefore.client.version, '2.99.0');
    assert.equal(stateBefore.client.patched, false);
    assert.equal(stateBefore.client.stagedState, 'none');

    // 因为 mock 宿主 "isProcessRunning: () => true" + runRuntimeInstall 带 ANTIGRAVITY_AGENT=1，
    // 真实跑 install 时对 mockAsar 会因为磁盘上文件无锁而直接原位注入成功，或有锁时生成 staged；两者都证明旧版词库已立即被自动应用到 2.99.0！
    const res = guardian.ensureLegacyTranslationPreserved({
      plusHome: tmpPlus,
      customPath: mockAsar,
      findAsarPath: () => mockAsar,
      isProcessRunning: () => false
    });
    assert.ok(res.action === 'patched_inline' || res.action === 'legacy_staged_created');
    assert.equal(res.state.client.patched || res.state.client.stagedState === 'ready', true);

    // 校验 staged.meta.json 使用 getAsarFingerprint 后，inspectSystemState 必须精准识别为 ready 而非 stale
    const cli = require('../cli');
    const stagedPath = path.join(path.dirname(mockAsar), 'app.asar.staged');
    const stagedMetaPath = path.join(path.dirname(mockAsar), 'app.asar.staged.meta.json');
    fs.copyFileSync(mockAsar, stagedPath);
    fs.writeFileSync(stagedMetaPath, JSON.stringify({
      sourceFingerprint: cli.getAsarFingerprint(mockAsar),
      stagedFingerprint: cli.getAsarFingerprint(stagedPath),
      timestamp: Date.now()
    }));
    const stagedStateCheck = guardian.inspectSystemState({
      plusHome: tmpPlus,
      customPath: mockAsar,
      findAsarPath: () => mockAsar,
      isProcessRunning: () => true
    });
    assert.equal(stagedStateCheck.client.stagedState, 'ready');
    assert.equal(process.noAsar, true);
    const nodeResolved = guardian.resolveNodeExecutable();
    assert.ok(nodeResolved && typeof nodeResolved.command === 'string' && nodeResolved.command.length > 0);
  } finally {
    if (prevPlus === undefined) delete process.env.AGY_PLUS_HOME;
    else process.env.AGY_PLUS_HOME = prevPlus;
  }
});

test('ensureLatestPatchBeforeLaunch commits staged package first and auto-upgrades outdated plusVersion', () => {
  const cli = require('../cli');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-launch-upgrade-'));
  try {
    const asarPath = path.join(tmpDir, 'app.asar');
    const stagedPath = path.join(tmpDir, 'app.asar.staged');
    const metaPath = path.join(tmpDir, '.antigravity_chinese_meta.json');
    fs.writeFileSync(asarPath, 'dummy-asar');

    // 场景 1：磁盘存在 app.asar.staged，即使当前 app.asar 已打过旧补丁，也必须优先原子提交 staged
    fs.writeFileSync(stagedPath, 'dummy-staged');
    fs.writeFileSync(metaPath, JSON.stringify({ patched: true, plusVersion: '3.7.1' }));
    let stagedCalls = 0;
    let installCalls = 0;
    const r1 = cli.ensureLatestPatchBeforeLaunch(asarPath, null, {
      currentVersion: '3.8.0',
      isAsarPatched: () => true,
      isProcessRunning: () => false,
      applyStagedOnce: () => {
        stagedCalls++;
        fs.rmSync(stagedPath, { force: true });
        fs.writeFileSync(metaPath, JSON.stringify({ patched: true, plusVersion: '3.8.0' }));
        return { exitCode: 0, result: { status: 'applied' } };
      },
      install: () => { installCalls++; }
    });
    assert.equal(stagedCalls, 1);
    assert.equal(installCalls, 0);
    assert.equal(r1.action, 'staged_applied');

    // 场景 2：无 staged，但已打补丁的 plusVersion 落后于 runtime 新版，必须自动触发升级 install
    fs.writeFileSync(metaPath, JSON.stringify({ patched: true, plusVersion: '3.7.1' }));
    const r2 = cli.ensureLatestPatchBeforeLaunch(asarPath, null, {
      currentVersion: '3.8.0',
      isAsarPatched: () => true,
      isProcessRunning: () => false,
      install: () => {
        installCalls++;
        fs.writeFileSync(metaPath, JSON.stringify({ patched: true, plusVersion: '3.8.0' }));
      }
    });
    assert.equal(installCalls, 1);
    assert.equal(r2.action, 'upgraded');

    // 场景 3：版本已最新且无 staged，直接放行零开销启动
    const r3 = cli.ensureLatestPatchBeforeLaunch(asarPath, null, {
      currentVersion: '3.8.0',
      isAsarPatched: () => true,
      isProcessRunning: () => false,
      install: () => { installCalls++; }
    });
    assert.equal(installCalls, 1);
    assert.equal(r3.action, 'up_to_date');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Plus console helpers manage granular live-translator config, cache clearing and local upgrade detection', async t => {
  const tmpPlus = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plus-console-'));
  const tmpGemini = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gemini-console-'));
  const tmpApp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-app-console-'));
  t.after(async () => {
    await safeRmDir(tmpPlus);
    await safeRmDir(tmpGemini);
    await safeRmDir(tmpApp);
  });

  guardian.syncRuntimeFromDir(REPO_ROOT, { plusHome: tmpPlus });

  // 1. 实时翻译精细配置读写与缓存清空
  const cacheDir = path.join(tmpGemini, 'antigravity');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(
    path.join(cacheDir, 'i18n-live-cache.json'),
    JSON.stringify({ version: 1, entries: { 'Hello plugin': '你好插件', 'Second item': '第二项' } })
  );
  const cfg1 = guardian.updateLiveTranslatorConfig(
    { enabled: true, autoTranslatePluginDetails: false, autoTranslateSlashCommands: true },
    { geminiHome: tmpGemini }
  );
  assert.deepEqual(cfg1.config, {
    enabled: true,
    autoTranslatePluginDetails: false,
    autoTranslateSlashCommands: true
  });

  // 2. 客户端已装补丁 plusVersion 落后于运行中心版本时，inspectSystemState 应标出 needsLocalUpgrade = true
  const mockAsar = path.join(tmpApp, 'resources', 'app.asar');
  fs.mkdirSync(path.dirname(mockAsar), { recursive: true });
  fs.writeFileSync(mockAsar, 'mock-patched-asar');
  fs.writeFileSync(
    path.join(path.dirname(mockAsar), '.antigravity_chinese_meta.json'),
    JSON.stringify({ patched: true, plusVersion: '3.7.0' })
  );

  const state = guardian.inspectSystemState({
    plusHome: tmpPlus,
    geminiHome: tmpGemini,
    customPath: mockAsar,
    findAsarPath: () => mockAsar,
    isAsarPatched: () => true,
    isProcessRunning: () => true,
    findVsCodeExtensionDir: () => null
  });
  assert.equal(state.client.installedPlusVersion, '3.7.0');
  assert.equal(state.client.needsLocalUpgrade, true);
  assert.equal(state.dictionary.liveCacheCount, 2);
  assert.ok(state.dictionary.liveCacheBytes > 0);
  assert.ok(state.dictionary.slashCount >= 10);
  assert.equal(state.dictionary.liveConfig.autoTranslatePluginDetails, false);
  assert.equal(state.dictionary.liveConfig.autoTranslateSlashCommands, true);

  // 3. 清空缓存应原子归零并返回清除条数
  const cleared = guardian.clearLiveTranslatorCache({ geminiHome: tmpGemini });
  assert.equal(cleared.clearedCount, 2);
  const afterClear = guardian.inspectSystemState({
    plusHome: tmpPlus,
    geminiHome: tmpGemini,
    customPath: mockAsar,
    findAsarPath: () => mockAsar,
    isAsarPatched: () => true,
    isProcessRunning: () => true,
    findVsCodeExtensionDir: () => null
  });
  assert.equal(afterClear.dictionary.liveCacheCount, 0);

  // 4. 缺失纯净备份 app.asar.bak 时，安全回滚必须拒绝执行
  assert.throws(
    () => guardian.scheduleGracefulRestart({
      plusHome: tmpPlus,
      mode: 'restore',
      customPath: mockAsar,
      findAsarPath: () => mockAsar,
      isAsarPatched: () => true
    }),
    /app\.asar\.bak/
  );
});

test('manageVsCodePatch installs and restores a simulated VS Code extension cleanly', async t => {
  const tmpPlus = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plus-vsc-'));
  const tmpExt = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ext-vsc-'));
  t.after(async () => {
    await safeRmDir(tmpPlus);
    await safeRmDir(tmpExt);
  });

  const pkg = {
    name: 'google-antigravity',
    publisher: 'google',
    version: '1.14.0',
    description: "Bring Google's agent-first development platform to Visual Studio Code.",
    contributes: { commands: [{ command: 'antigravity.openSettings', title: 'Open Antigravity Settings' }] }
  };
  const extJs = 'class D{renderWebviewHtml(w,s,u,o){w.html="<iframe>"+u+"</iframe>";}}exports.activate=function(){};';
  fs.writeFileSync(path.join(tmpExt, 'package.json'), JSON.stringify(pkg, null, 2));
  fs.writeFileSync(path.join(tmpExt, 'extension.js'), extJs);

  const installed = guardian.manageVsCodePatch('install', { plusHome: tmpPlus, customExtDir: tmpExt });
  assert.equal(installed.ok, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmpExt, 'package.json'), 'utf8')).contributes.commands[0].title, '打开 Antigravity 设置');

  const restored = guardian.manageVsCodePatch('restore', { plusHome: tmpPlus, customExtDir: tmpExt });
  assert.equal(restored.ok, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmpExt, 'package.json'), 'utf8')).contributes.commands[0].title, 'Open Antigravity Settings');
});
