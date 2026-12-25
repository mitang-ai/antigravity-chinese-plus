const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const {
  createLiveTranslatorService,
  discoverLocalExtensionDescriptions,
  extractFrontmatterDescription,
  normalizeSourceText,
  postProcessTranslatedText
} = require('../core/live-translate-main');
const { createLiveTranslatorController } = require('../core/live-translator');
const runtimeCode = fs.readFileSync(path.join(__dirname, '../core/i18n-runtime.js'), 'utf8');
const dictionary = require('../dict/zh-CN.json');

function waitTick(ms = 140) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitUntil(predicate, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await waitTick(20);
  }
}

test('Google live translator main service handles batching, fallback, and persistent cache', async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy_live_cache_'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  let fetchCalls = 0;
  const mockFetch = async url => {
    fetchCalls++;
    if (url.includes('clients5.google.com')) {
      const u = new URL(url);
      const qs = u.searchParams.getAll('q');
      if (qs.some(q => q.includes('TRIGGER_GTX_FALLBACK'))) {
        return { ok: false, status: 429, json: async () => ({}) };
      }
      const mapped = qs.map(q => {
        if (q.includes('Android CLI')) return 'Android CLI 是官方命令行工具，使用 ⟦ 0 ⟧ 创建项目。';
        if (q.includes('Key Capabilities')) return '核心能力';
        return '已翻译：' + q;
      });
      return { ok: true, status: 200, json: async () => mapped };
    }
    if (url.includes('translate.googleapis.com')) {
      const u = new URL(url);
      const q = u.searchParams.get('q') || '';
      return {
        ok: true,
        status: 200,
        json: async () => [[['兜底译文：' + q, q]]]
      };
    }
    throw new Error('Unexpected URL: ' + url);
  };

  const svc = createLiveTranslatorService({ storageDir: tempDir, fetchFn: mockFetch });
  const r1 = await svc.translateBatch([
    'Android CLI is the official CLI using ⟦0⟧.',
    'Key Capabilities'
  ]);
  assert.equal(r1.translations['Android CLI is the official CLI using ⟦0⟧.'], 'Android CLI 是官方命令行工具，使用 ⟦0⟧ 创建项目。');
  assert.equal(r1.translations['Key Capabilities'], '核心能力');
  assert.equal(fetchCalls, 1);

  // 命中最先缓存后零网络请求
  const r2 = await svc.translateBatch(['Key Capabilities']);
  assert.equal(r2.translations['Key Capabilities'], '核心能力');
  assert.equal(fetchCalls, 1);

  // 触发 clients5 -> gtx 兜底
  const r3 = await svc.translateBatch(['TRIGGER_GTX_FALLBACK description text']);
  assert.equal(r3.translations['TRIGGER_GTX_FALLBACK description text'], '兜底译文：TRIGGER_GTX_FALLBACK description text');

  // 同步落盘并在新实例中恢复长期缓存
  svc.flushCacheSync();
  const svcReloaded = createLiveTranslatorService({ storageDir: tempDir, fetchFn: async () => { throw new Error('Should hit disk cache'); } });
  const r4 = await svcReloaded.translateBatch(['Key Capabilities']);
  assert.equal(r4.translations['Key Capabilities'], '核心能力');
  assert.equal(svcReloaded.getState().stats.cacheCount, 3);
});

test('Live translator translates plugin-detail markdown & prompts with inline code protection and leaves chat content untouched', async t => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <section data-testid="user-message-content"><div data-markdown-root><p>Untranslated user message paragraph</p></div></section>
    <div data-testid="plugin-detail">
      <p class="text-muted-foreground leading-relaxed">Official Android plugin description not in static dict.</p>
      <div data-testid="plugin-suggested-prompt-list">
        <button data-testid="plugin-suggested-prompt-row"><span class="truncate">Create a new Android project called MyFirstApp</span></button>
      </div>
      <div data-markdown-root>
        <h2>Key Capabilities</h2>
        <p>Initialize modern Android projects using <code>android create</code> quickly.</p>
        <pre><code>android create --name MyFirstApp</code></pre>
      </div>
      <footer>
        <dd data-testid="plugin-detail-footer-author">Google LLC</dd>
        <dd data-testid="plugin-detail-footer-version">1.0.0</dd>
      </footer>
    </div>
    <div role="listbox" data-mention-menu="">
      <div role="option">
        <span data-testid="menu-option-label">custom-skill</span>
        <span data-testid="menu-option-description" dir="auto"><span>Remote third-party </span><span class="font-semibold">skill</span><span> documentation.</span></span>
      </div>
      <div role="option">
        <span data-testid="menu-option-label">src/app.js</span>
        <span data-testid="menu-option-description" dir="rtl">src/components/Header.tsx</span>
      </div>
    </div>
  </body></html>`, { url: 'https://127.0.0.1/customizations/plugins/android-cli' });

  const { window } = dom;
  const mockTranslations = {
    'Official Android plugin description not in static dict.': '官方 Android 插件扩展说明。',
    'Create a new Android project called MyFirstApp': '创建一个名为 MyFirstApp 的新 Android 项目',
    'Key Capabilities': '核心功能',
    'Initialize modern Android projects using ⟦0⟧ quickly.': '使用 ⟦0⟧ 快速初始化现代 Android 项目。',
    'Remote third-party skill documentation.': '第三方远程技能说明文档。'
  };

  let sentTexts = [];
  const bridge = {
    getState: async () => ({ config: { enabled: true, autoTranslatePluginDetails: true, autoTranslateSlashCommands: true }, stats: { cacheCount: 0 } }),
    setConfig: async cfg => ({ config: cfg }),
    translateBatch: async texts => {
      sentTexts.push(...texts);
      const translations = {};
      for (const k of texts) {
        if (mockTranslations[k]) translations[k] = mockTranslations[k];
      }
      return { translations, cacheCount: Object.keys(translations).length };
    }
  };

  const prevDoc = global.document;
  const prevWin = global.window;
  const prevNF = global.NodeFilter;
  const prevMO = global.MutationObserver;
  global.document = window.document;
  global.window = window;
  global.NodeFilter = window.NodeFilter;
  global.MutationObserver = window.MutationObserver;
  t.after(() => {
    global.document = prevDoc;
    global.window = prevWin;
    global.NodeFilter = prevNF;
    global.MutationObserver = prevMO;
    dom.window.close();
  });

  // 在隔离上下文注入静态 i18n-runtime
  window.__AGY_I18N_DATA__ = dictionary;
  const ctx = vm.createContext(window);
  vm.runInContext(runtimeCode, ctx);

  // 初始化实时翻译器
  const doc = window.document;
  const ctrl = createLiveTranslatorController({ bridge, document: doc, window });
  ctrl.start();
  await waitUntil(() =>
    doc.querySelector('p.text-muted-foreground.leading-relaxed')?.textContent === '官方 Android 插件扩展说明。' &&
    doc.querySelector('[data-testid="menu-option-description"]')?.textContent === '第三方远程技能说明文档。'
  );
  // 1. 详情页内容与内嵌 <code> 保护验证
  assert.equal(doc.querySelector('p.text-muted-foreground.leading-relaxed').textContent, '官方 Android 插件扩展说明。');
  const promptRow = doc.querySelector('[data-testid="plugin-suggested-prompt-row"]');
  assert.equal(promptRow.textContent, '创建一个名为 MyFirstApp 的新 Android 项目');
  assert.equal(promptRow.getAttribute('title'), '原文：Create a new Android project called MyFirstApp');
  assert.equal(doc.querySelector('[data-testid="plugin-detail"] [data-markdown-root] h2').textContent, '核心功能');
  const mdPara = doc.querySelector('[data-testid="plugin-detail"] [data-markdown-root] p');
  assert.equal(mdPara.textContent, '使用 android create 快速初始化现代 Android 项目。');
  assert.equal(mdPara.querySelector('code').textContent, 'android create');
  assert.equal(doc.querySelector('[data-testid="plugin-detail"] pre code').textContent, 'android create --name MyFirstApp');
  assert.equal(doc.querySelector('[data-testid="plugin-detail-footer-author"]').textContent, 'Google LLC');

  // 2. 斜杠菜单第三方技能高亮拆分翻译，同时保护命令名和 dir="rtl" 文件路径
  const labels = [...doc.querySelectorAll('[data-testid="menu-option-label"]')].map(el => el.textContent);
  assert.deepEqual(labels, ['custom-skill', 'src/app.js']);
  const descs = [...doc.querySelectorAll('[data-testid="menu-option-description"]')].map(el => el.textContent);
  assert.deepEqual(descs, ['第三方远程技能说明文档。', 'src/components/Header.tsx']);

  // 3. 聊天消息区 Markdown 绝对不受任何影响（也未送给翻译接口）
  assert.equal(doc.querySelector('[data-testid="user-message-content"] p').textContent, 'Untranslated user message paragraph');
  assert.ok(!sentTexts.some(t => t.includes('Untranslated user message')));
  assert.ok(!sentTexts.some(t => t.includes('Header.tsx')));

  // 4. 一键切回原文并切回译文无损验证
  ctrl.toggleOriginal(true);
  assert.equal(promptRow.textContent, 'Create a new Android project called MyFirstApp');
  assert.equal(doc.querySelector('[data-testid="plugin-detail"] [data-markdown-root] p').textContent,
    'Initialize modern Android projects using android create quickly.');
  ctrl.toggleOriginal(false);
  assert.equal(promptRow.textContent, '创建一个名为 MyFirstApp 的新 Android 项目');
  assert.equal(doc.querySelector('[data-testid="plugin-detail"] [data-markdown-root] p').textContent,
    '使用 android create 快速初始化现代 Android 项目。');

  // 5. 悬浮控制栏安全底部居中位置（绝不压住右侧聊天发送区）与浅色/深色主题自适应验证
  const bar = doc.getElementById('agy-live-translate-bar');
  assert.ok(bar, '详情页悬浮控制条应挂载在 body 上');
  assert.equal(bar.style.bottom, '18px');
  assert.equal(bar.style.left, '50%');
  assert.equal(bar.style.top, '');
  // 默认浅色模式验证（白底深字）
  assert.ok(bar.style.background.includes('255, 255, 255'));
  // 切换为深色主题并验证自适应变色
  doc.documentElement.classList.add('dark');
  doc.body.style.backgroundColor = 'rgb(24, 24, 27)';
  ctrl.scanNow();
  assert.ok(bar.style.background.includes('30, 32, 38'));
  // 一键折叠与展开验证
  bar.querySelector('.agy-lt-collapse-btn').click();
  assert.equal(bar.querySelector('.agy-lt-status').style.display, 'none');
  bar.querySelector('.agy-lt-icon').click();
  assert.equal(bar.querySelector('.agy-lt-status').style.display, 'inline');

  // 6. 卸载插件详情页切回聊天界面后，悬浮控制条必须立即隐藏
  const detailNode = doc.querySelector('[data-testid="plugin-detail"]');
  detailNode.remove();
  await waitUntil(() => bar.style.display === 'none');
  assert.equal(bar.style.display, 'none');
});

test('Live translator translates multi-segment plugin-detail (prompts, overview, commands, markdown) completely and recovers on React reuse', async t => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="app">
      <div data-testid="plugin-detail">
        <p class="text-muted-foreground leading-relaxed">Search, upload, download, and share files.</p>
        <div data-testid="plugin-suggested-prompt-list">
          <button data-testid="plugin-suggested-prompt-row"><span class="truncate">Find last quarter's budget and share it with Alex</span></button>
          <button data-testid="plugin-suggested-prompt-row"><span class="truncate">Move this week's design exports into the Launch folder</span></button>
          <button data-testid="plugin-suggested-prompt-row"><span class="truncate">Download the Q3 report as a PDF</span></button>
        </div>
        <div>
          <p id="overview-p">Find and organize your Google Drive. Search across your files, tidy up folders, share them with the right people, and download or export them as PDF, CSV, or Markdown.</p>
        </div>
        <div>
          <span data-testid="doc-row-title">/gdrive</span>
          <span id="cmd-desc" class="text-muted-foreground">Browse, search, and manage Google Drive files and folders.</span>
        </div>
        <div id="ui-plugins-tab">
          <button type="button" class="flex items-center gap-2">
            <span id="ui-plugin-title-1" class="font-medium truncate">Android Compose Preview</span>
            <span id="ui-plugin-desc-1" class="text-muted-foreground truncate">Renders Jetpack Compose previews with \`android preview\` and shows them in a pane.</span>
          </button>
          <button type="button" class="flex items-center gap-2">
            <span id="ui-plugin-title-2" class="font-medium truncate">Android Device Hub</span>
            <span id="ui-plugin-desc-2" class="text-muted-foreground truncate">Sidecar for managing Android Virtual Devices (list, start, stop, create, remove) via the android CLI.</span>
          </button>
        </div>
        <div data-markdown-root>
          <p id="md-p">Run <code>/gdrive search</code> to locate files quickly.</p>
        </div>
        <footer>
          <dd data-testid="plugin-detail-footer-author">Android Developer Tools Team</dd>
        </footer>
      </div>
      <div role="dialog" id="sidecar-modal">
        <p id="sidecar-modal-desc" class="text-muted-foreground">Inspect live Android Compose preview frames without leaving the workspace.</p>
      </div>
    </div>
  </body></html>`, { url: 'https://127.0.0.1/customizations/plugins/google-drive' });
  t.after(() => dom.window.close());

  const dict = {
    'Search, upload, download, and share files.': '搜索、上传、下载和共享文件。',
    "Find last quarter's budget and share it with Alex": '查找上季度的预算并与 Alex 分享',
    "Move this week's design exports into the Launch folder": '将本周的设计导出移至 Launch 文件夹中',
    'Download the Q3 report as a PDF': '下载 PDF 格式的第三季度报告',
    'Find and organize your Google Drive. Search across your files, tidy up folders, share them with the right people, and download or export them as PDF, CSV, or Markdown.': '查找并整理您的 Google 云端硬盘。搜索文件、整理文件夹、与合适的人共享，以及下载或导出为 PDF、CSV 或 Markdown。',
    'Browse, search, and manage Google Drive files and folders.': '浏览、搜索和管理 Google 云端硬盘文件和文件夹。',
    'Renders Jetpack Compose previews with `android preview` and shows them in a pane.': '使用 `android preview` 渲染 Jetpack Compose 预览并在侧边面板中展示。',
    'Sidecar for managing Android Virtual Devices (list, start, stop, create, remove) via the android CLI.': '用于通过 android CLI 管理 Android 虚拟设备（列表、启动、停止、创建、删除）的辅助侧边服务。',
    'Inspect live Android Compose preview frames without leaving the workspace.': '无需离开工作区即可实时查看 Android Compose 预览画面。',
    'Run ⟦0⟧ to locate files quickly.': '运行 ⟦0⟧ 快速定位文件。',
    'Review open pull requests across connected repositories.': '评审已关联仓库中的未合并拉取请求。'
  };

  const bridge = {
    getState: async () => ({ config: { enabled: true, autoTranslatePluginDetails: true, autoTranslateSlashCommands: true }, stats: { cacheCount: 11 } }),
    setConfig: async cfg => ({ config: cfg }),
    translateBatch: async texts => ({
      translations: Object.fromEntries(texts.filter(k => dict[k]).map(k => [k, dict[k]])),
      cacheCount: 11
    })
  };

  const doc = dom.window.document;
  const ctrl = createLiveTranslatorController({ bridge, document: doc, window: dom.window });
  ctrl.start();
  await waitUntil(() => doc.getElementById('sidecar-modal-desc').textContent === '无需离开工作区即可实时查看 Android Compose 预览画面。');

  assert.deepEqual(
    [...doc.querySelectorAll('[data-testid="plugin-suggested-prompt-row"]')].map(el => el.textContent),
    [
      '查找上季度的预算并与 Alex 分享',
      '将本周的设计导出移至 Launch 文件夹中',
      '下载 PDF 格式的第三季度报告'
    ]
  );
  assert.equal(doc.getElementById('overview-p').textContent, dict['Find and organize your Google Drive. Search across your files, tidy up folders, share them with the right people, and download or export them as PDF, CSV, or Markdown.']);
  assert.equal(doc.querySelector('[data-testid="doc-row-title"]').textContent, '/gdrive');
  assert.equal(doc.getElementById('ui-plugin-title-1').textContent, 'Android Compose Preview');
  assert.equal(doc.getElementById('ui-plugin-desc-1').textContent, '使用 `android preview` 渲染 Jetpack Compose 预览并在侧边面板中展示。');
  assert.equal(doc.getElementById('ui-plugin-title-2').textContent, 'Android Device Hub');
  assert.equal(doc.getElementById('ui-plugin-desc-2').textContent, '用于通过 android CLI 管理 Android 虚拟设备（列表、启动、停止、创建、删除）的辅助侧边服务。');
  assert.equal(doc.getElementById('sidecar-modal-desc').textContent, '无需离开工作区即可实时查看 Android Compose 预览画面。');
  assert.equal(doc.querySelector('[data-testid="plugin-detail-footer-author"]').textContent, 'Android Developer Tools Team');
  assert.equal(doc.getElementById('md-p').textContent, '运行 /gdrive search 快速定位文件。');

  // React reuses #overview-p for another plugin
  doc.getElementById('overview-p').textContent = 'Review open pull requests across connected repositories.';
  ctrl.scanNow();
  await waitUntil(() => doc.getElementById('overview-p').textContent === '评审已关联仓库中的未合并拉取请求。');
  assert.equal(doc.getElementById('overview-p').textContent, '评审已关联仓库中的未合并拉取请求。');
});

test('Static dictionary translates built-in slash command descriptions including search-highlighted spans', async t => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div role="listbox" data-mention-menu="">
      <div role="option">
        <span data-testid="menu-option-label">goal</span>
        <span data-testid="menu-option-description" dir="auto">Run until the specified goal is completely finished.</span>
      </div>
      <div role="option">
        <span data-testid="menu-option-label">plan</span>
        <span data-testid="menu-option-description" dir="auto"><span>Plan carefully before executing a </span><span class="text-primary">task</span><span>.</span></span>
      </div>
    </div>
  </body></html>`, { url: 'https://127.0.0.1/' });
  t.after(() => dom.window.close());

  dom.window.__AGY_I18N_DATA__ = dictionary;
  vm.runInContext(runtimeCode, vm.createContext(dom.window));
  await waitUntil(() => {
    const firstDesc = dom.window.document.querySelector('[data-testid="menu-option-description"]');
    return firstDesc && firstDesc.textContent === '持续运行直到指定目标完全达成。';
  });

  const opts = [...dom.window.document.querySelectorAll('[role="option"]')];
  assert.equal(opts[0].querySelector('[data-testid="menu-option-label"]').textContent, 'goal');
  assert.equal(opts[0].querySelector('[data-testid="menu-option-description"]').textContent, '持续运行直到指定目标完全达成。');
  assert.equal(opts[1].querySelector('[data-testid="menu-option-label"]').textContent, 'plan');
  assert.equal(opts[1].querySelector('[data-testid="menu-option-description"]').textContent, '在执行任务前仔细制定计划。');
  // 原有 span 节点仍在树内，防止 React removeChild 报错
  assert.equal(opts[1].querySelectorAll('[data-testid="menu-option-description"] span').length, 3);
});

test('Adaptive slash engine auto-discovers user skills/commands, prewarms cache, and hydrates renderer for 0ms hits', async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy_plus_adaptive_'));
  const skillsDir = path.join(tempDir, 'skills');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  fs.mkdirSync(path.join(skillsDir, 'custom-deploy'), { recursive: true });
  fs.writeFileSync(path.join(skillsDir, 'custom-deploy', 'SKILL.md'), [
    '---',
    'name: custom-deploy',
    'description: >',
    '  Deploy staging containers with `docker compose` and verify health checks.',
    '---',
    '# body'
  ].join('\n'), 'utf8');

  assert.equal(extractFrontmatterDescription('---\ndescription: "Hello world skill."\n---'), 'Hello world skill.');
  const discovered = discoverLocalExtensionDescriptions({ scanRoots: [skillsDir] });
  assert.deepEqual(discovered, ['Deploy staging containers with `docker compose` and verify health checks.']);

  const svc = createLiveTranslatorService({
    storageDir: tempDir,
    fetchFn: async url => {
      const qs = new URL(url).searchParams.getAll('q');
      return { ok: true, status: 200, json: async () => qs.map(q => '预热译文：' + q) };
    }
  });
  const prewarmRes = await svc.prewarmLocalExtensions({ scanRoots: [skillsDir], chunkDelayMs: 0 });
  assert.equal(prewarmRes.translated, 1);

  const state = svc.getState();
  assert.ok(state.preloadedEntries['Deploy staging containers with docker compose and verify health checks.']);

  const dom = new JSDOM(`<!doctype html><html><body>
    <div role="listbox" data-mention-menu="">
      <div role="option">
        <span data-testid="menu-option-label">custom-deploy</span>
        <span id="hydrated-desc" data-testid="menu-option-description" dir="auto">Deploy staging containers with docker compose and verify health checks.</span>
      </div>
    </div>
  </body></html>`, { url: 'https://127.0.0.1/' });
  t.after(() => dom.window.close());

  let batchCalled = 0;
  const ctrl = createLiveTranslatorController({
    document: dom.window.document,
    window: dom.window,
    bridge: {
      getState: async () => state,
      setConfig: async cfg => ({ config: cfg }),
      translateBatch: async () => { batchCalled++; return { translations: {} }; }
    }
  });
  ctrl.start();
  await waitUntil(() => dom.window.document.getElementById('hydrated-desc').textContent.startsWith('预热译文：'));
  assert.equal(batchCalled, 0, 'Hydrated prewarmed skill must translate synchronously with zero translateBatch calls');
});
