const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { trackFrames, settle } = require('./helpers/translation-frames');

const runtime = fs.readFileSync(process.env.AGY_TEST_RUNTIME || path.join(__dirname, '../core/i18n-runtime.js'), 'utf8');
const dictionary = require('../dict/zh-CN.json');
const officialPluginDescriptions = require('../dict/scoped/official-plugin-descriptions.json');
const { installOfficialPluginDescriptionSourceCheck } = require('../core/official-plugin-description-source');
const builtinSlashDescriptions = require('../dict/scoped/builtin-slash-descriptions.json');
const { installBuiltinSlashDescriptionSourceCheck } = require('../core/builtin-slash-command-source');
const { installModelQuotaSourceCheck } = require('../core/model-quota-source');
const { installUiSourceChecks } = require('../core/ui-source-checks');
const googleCloudAppsTitle = require('../dict/scoped/google-cloud-apps.json').title;

test('2.41 plan refresh and picker quota keep plan, mode and model names', async t => {
  const frames = translationFrames();
  const { document, window } = await fixture(t, `
    <button data-testid="settings-account-refresh-button" aria-label="Refresh plan and quota"></button>
    <div data-testid="nux-card"><div>You are now on Settings</div><div>Your models and quota now reflect your new plan.</div></div>
    <div data-testid="model-selector-panel">
      <button data-testid="model-selector-header-refresh" aria-label="Refresh models"></button>
      <button data-testid="model-selector-mode-back" aria-label="Back to modes, choose model for Settings"><span>Choose model for Settings</span></button>
      <button data-testid="model-selector-mode-pill"><span class="truncate">Refresh models</span></button>
      <div data-testid="model-selector-picker-row" data-model-label="Refresh plan and quota">
        <span data-testid="model-selector-row-label">Refresh plan and quota</span>
        <span class="text-sm text-error">Out of quota · resets in 2d 3h</span>
        <span data-testid="model-selector-picker-quota"><span class="tabular-nums">0% left</span></span>
      </div>
    </div>
    <div data-testid="user-input-step">Refresh plan and quota</div>`, frames);
  const find = id => document.querySelector('[data-testid="' + id + '"]');
  assert.equal(find('settings-account-refresh-button').getAttribute('aria-label'), '刷新方案和额度');
  assert.equal(find('model-selector-header-refresh').getAttribute('aria-label'), '刷新模型列表');
  assert.equal(find('nux-card').firstChild.textContent, '您已切换到 Settings');
  assert.equal(find('model-selector-mode-back').getAttribute('aria-label'), '返回模式列表，为以下模式选择模型：Settings');
  assert.equal(find('model-selector-mode-back').textContent, '为以下模式选择模型：Settings');
  assert.equal(find('model-selector-mode-pill').textContent, 'Refresh models');
  assert.equal(find('model-selector-row-label').textContent, 'Refresh plan and quota');
  assert.equal(find('user-input-step').textContent, 'Refresh plan and quota');
  assert.equal(find('model-selector-picker-quota').textContent, '剩余 0%');
  const status = document.querySelector('.text-error');
  assert.equal(status.textContent, '额度已用完 · 2 天 3 小时后重置');
  status.firstChild.data = 'Resets in <1m';
  await frames.waitForTranslation(window);
  assert.equal(status.textContent, '不到 1 分钟后重置');
});

test('2.41 upload dialog translates rendered limits only and preserves the Drive action', async t => {
  const samples = [
    ['You can attach up to 1 file per message.', '每条消息最多可附加 1 个文件。'],
    ['This file exceeds the 3.5 MB upload limit.', '此文件超过了 3.5 MB 的上传限制。'],
    ["Combined attachments can't exceed 20 MB per message.", '每条消息的附件总大小不能超过 20 MB。'],
    ['The folder "Settings" exceeds the 1,000 file upload limit.', '文件夹“Settings”中的文件数超过了 1,000 个的上限。'],
    ['The folder "Open" exceeds the 20 MB upload limit.', '文件夹“Open”的大小超过了 20 MB 的上传限制。'],
    ['The folder "A · Settings" is nested deeper than 2 levels.', '文件夹“A · Settings”的嵌套深度超过了 2 层。'],
    ['Direct upload limits: up to 5 files and 20 MB per message, or 1,000 files per folder.',
      '直接上传限制：每条消息最多 5 个文件，总大小不超过 20 MB。每个文件夹最多 1,000 个文件。']
  ];
  const { document } = await fixture(t, `
    <div data-testid="upload-limit-modal"><h2>Too many files to upload</h2>
      ${samples.map(([text]) => '<p>' + text + '</p>').join('')}
      <button data-testid="upload-limit-modal-dismiss">Not now</button>
      <button data-testid="upload-limit-modal-drive-cta" data-action="@drive">Use @drive</button>
    </div><p>${samples[3][0]}</p><div class="prose">Use @drive</div>`);
  assert.deepEqual([...document.querySelectorAll('p')].map(p => p.textContent), [...samples.map(row => row[1]), samples[3][0]]);
  assert.equal(document.querySelector('button').textContent, '暂不');
  const drive = document.querySelector('[data-action]');
  assert.equal(drive.textContent, '使用 @drive');
  assert.equal(drive.dataset.action, '@drive');
  assert.equal(document.querySelector('.prose').textContent, 'Use @drive');
});

test('2.41 MCP Store separates publisher and policy from server metadata', async t => {
  const { document } = await fixture(t, `
    <div data-testid="mcp-store-row"><a class="font-medium truncate" href="#server">Approved<span>by Organization</span></a>
      <span id="badge">Approved</span><div class="mt-1 line-clamp-2">Refresh models</div>
      <span role="group" aria-label="Approved blocked by organization policy" data-tooltip-id="policy"><button disabled>Blocked</button></span></div>
    <div data-testid="mcp-store-row"><span class="font-medium truncate">Blocked</span></div>`);
  assert.equal(document.querySelector('a').textContent, 'Approved由组织提供');
  assert.equal(document.querySelector('a').hash, '#server');
  assert.equal(document.querySelector('.line-clamp-2').textContent, 'Refresh models');
  assert.equal(document.querySelector('#badge').textContent, '已批准');
  assert.equal(document.querySelector('[role=group]').getAttribute('aria-label'), '组织策略已阻止使用 Approved');
  assert.equal(document.querySelector('button').textContent, '已阻止');
  assert.equal(document.querySelector('span.truncate').textContent, 'Blocked');
});

test('2.41 import and environment settings preserve roots, service warnings and device names', async t => {
  const { document } = await fixture(t, `
    <section data-testid="settings-import-section"><h3>Import</h3><div class="justify-between">
      <span id="app" class="min-w-0">Settings</span><div id="root">Open · 2 items ready to import</div>
      <button data-testid="settings-import-source-toggle-sample"></button></div><li>Refresh models</li>
      <div id="recent">1 recent local session from the last 30 days</div></section>
    <button data-testid="customizations-environment-switcher" aria-label="Plugins environment: Settings (Offline)"><span class="truncate">Settings</span><span>Offline</span></button>
    <div data-testid="customizations-offline-state"><h2>Settings is offline.</h2><button data-testid="customizations-offline-switch-button">Switch to Open</button></div>`);
  assert.equal(document.querySelector('h3').textContent, '导入');
  assert.equal(document.querySelector('#app').textContent, 'Settings');
  assert.equal(document.querySelector('#root').textContent, 'Open · 有 2 项可导入');
  assert.equal(document.querySelector('li').textContent, 'Refresh models');
  assert.equal(document.querySelector('#recent').textContent, '最近 30 天内的 1 个本地会话');
  assert.equal(document.querySelector('[aria-label]').getAttribute('aria-label'), '插件环境：Settings（离线）');
  assert.equal(document.querySelector('[aria-label]').textContent, 'Settings离线');
  assert.equal(document.querySelector('h2').textContent, 'Settings 已离线。');
  assert.equal(document.querySelector('h2 + button').textContent, '切换到 Open');
});

test('2.40 customization token counters survive project switches with the same text nodes', async t => {
  const frames = translationFrames();
  const { window } = await fixture(t, '<section></section>', frames);
  const section = window.document.querySelector('section');
  // The host keeps the literal children and writes only changed values on a switch.
  const counter = (...parts) => {
    const span = window.document.createElement('span');
    span.className = 'tabular-nums text-muted-foreground';
    span.append(...parts);
    section.append(span);
    return { span, nodes: Array.from(span.childNodes) };
  };
  const rules = counter('7,156', ' / ', '20,000', ' tokens (', '35.8', '%)');
  const other = counter('11,526', ' / ', '20,000', ' ', 'tokens (', '57.6', '%)');
  const detail = counter('(', '7,156', ' tokens)', ' 35.8%');
  const total = counter('(', '18,682', ' tokens)');
  total.span.className = 'text-sm font-normal text-muted-foreground';
  const message = counter('(', '7,156', ' tokens)', ' 35.8%');
  message.span.setAttribute('data-testid', 'user-input-step');
  await frames.waitForTranslation(window);
  assert.equal(rules.span.textContent, '7,156 / 20,000 个 Token (35.8%)');
  assert.equal(detail.span.textContent, '(7,156 个 Token) 35.8%');
  assert.equal(message.span.textContent, '(7,156 tokens) 35.8%');
  assert.equal(total.span.textContent, '(18,682 个 Token)');
  total.nodes[1].data = '14,103';
  other.nodes[0].data = '10,000';
  other.nodes[2].data = '25,000';
  other.nodes[5].data = '40.0';
  for (const [used, pct] of [['2,577', '12.9'], ['7,156', '35.8']]) {
    rules.nodes[0].data = detail.nodes[1].data = used;
    rules.nodes[4].data = pct;
    detail.nodes[3].data = ' ' + pct + '%';
    await frames.waitForTranslation(window);
    assert.deepEqual([rules, detail, other].map(c => c.span.textContent), [
      used + ' / 20,000 个 Token (' + pct + '%)', '(' + used + ' 个 Token) ' + pct + '%',
      '10,000 / 25,000 个 Token (40.0%)'
    ]);
    assert.equal(total.span.textContent, '(14,103 个 Token)');
    assert.deepEqual(Array.from(rules.span.childNodes, n => n.data),
      [used, ' / ', '20,000', ' 个 Token (', pct, '%)']);
  }
});

test('2.40 tab audio, plugin sidebar and scroll controls retain dynamic titles during updates', async t => {
  const { document, window } = await fixture(t,`
    <div class="agy-aux-tab">
      <button data-tab-id="browser__42" title="Mute Tab"><div class="agy-aux-tab-title" title="Mute Tab">Mute Tab</div></button>
      <div><button id="audio" data-testid="side-panel-tab-audio-toggle" title="Mute tab" aria-label="Mute Mute Tab" aria-pressed="false"></button></div>
    </div>
    <div role="menuitem" data-testid="toggle-mute-tab">Mute Tab</div>
    <button class="agy-scroll-bottom" aria-label="Scroll to Top"></button>
    <button id="plugins" data-testid="plugins-nav-collapse-button" aria-label="Collapse Plugins" aria-expanded="true"></button>
    <div data-testid="plugin-sidebar-sortable-item"><a data-sidecar-id="x" data-entry-key="y" title="Collapse Plugins">Collapse Plugins</a></div>
    <div data-testid="plugin-sidebar-drag-overlay"><span>Scroll to Top</span></div>
    <div data-testid="user-input-step">Mute Tab</div>
    <span id="outside" aria-label="Mute Settings"></span>`);
  const get = selector => document.querySelector(selector);
  const audio = get('#audio');
  assert.equal(audio.title, '将标签页静音');
  assert.equal(audio.getAttribute('aria-label'), '将标签页“Mute Tab”静音');
  assert.equal(get('[data-tab-id]').title, 'Mute Tab');
  assert.equal(get('.agy-aux-tab-title').textContent, 'Mute Tab');
  assert.equal(get('[role=menuitem]').textContent, '将标签页静音');
  assert.equal(get('.agy-scroll-bottom').getAttribute('aria-label'), '滚动到顶部');
  assert.equal(get('#plugins').getAttribute('aria-label'), '折叠插件列表');
  assert.equal(get('a').title, 'Collapse Plugins');
  assert.equal(get('a').textContent, 'Collapse Plugins');
  assert.equal(get('[data-testid=plugin-sidebar-drag-overlay]').textContent, 'Scroll to Top');
  assert.equal(get('[data-testid=user-input-step]').textContent, 'Mute Tab');
  assert.equal(get('#outside').getAttribute('aria-label'), 'Mute Settings');
  audio.setAttribute('aria-label', 'Unmute Settings');
  audio.setAttribute('aria-pressed', 'true');
  audio.title = 'Unmute tab';
  get('#plugins').setAttribute('aria-label', 'Expand Plugins');
  await settle(window);
  assert.equal(audio.title, '取消标签页静音');
  assert.equal(audio.getAttribute('aria-label'), '取消标签页“Settings”的静音');
  assert.equal(audio.getAttribute('aria-pressed'), 'true');
  assert.equal(get('#plugins').getAttribute('aria-label'), '展开插件列表');
});

test('2.40 pending notifications are scoped and retain user text and accessible message excerpts', async t => {
  const { document, window } = await fixture(t, `
    <div id="a11y-live-announcer"><div id="a11y-live-announcer-polite" aria-live="polite">Message pending. Sends after the current step&nbsp;</div></div>
    <div data-testid="user-input-step"><span>Message pending. Sends after the current step</span>
      <div data-testid="queued-decorators"><button id="cancel" aria-label="Cancel sending message: Settings"></button></div>
    </div>
    <div class="prose"><button aria-label="Cancel sending message: Settings"></button></div>
    <div data-testid="side-question-tab-composer">
      <div role="textbox" contenteditable="true" data-lexical-editor="true" aria-label="Side question message" aria-describedby="topic">Settings</div>
      <span id="topic" data-find-ignore="true">Topic: Settings</span>
    </div>
    <div data-testid="subagent-tab-composer">
      <div role="combobox" contenteditable="true" data-lexical-editor="true" aria-label="Message Settings">Expand Plugins</div>
    </div>
    <div id="outside" role="textbox" contenteditable="true" data-lexical-editor="true" aria-label="Message Settings">Expand Plugins</div>`);
  const get = selector => document.querySelector(selector);
  const live = get('[aria-live]');
  assert.equal(live.textContent, '有 1 条消息待发送。当前步骤结束后发送。\u00a0');
  assert.equal(get('[data-testid=user-input-step] span').textContent, 'Message pending. Sends after the current step');
  assert.equal(get('#cancel').getAttribute('aria-label'), '取消发送消息：Settings');
  assert.equal(get('.prose button').getAttribute('aria-label'), 'Cancel sending message: Settings');
  assert.equal(get('[role=textbox]').getAttribute('aria-label'), '旁路提问消息');
  assert.equal(get('[role=textbox]').textContent, 'Settings');
  assert.equal(get('#topic').textContent, '主题：Settings');
  assert.equal(get('[role=combobox]').getAttribute('aria-label'), '向 Settings 发送消息');
  assert.equal(get('[role=combobox]').textContent, 'Expand Plugins');
  assert.equal(get('#outside').getAttribute('aria-label'), 'Message Settings');
  for (const [source, expected] of [
    ['Message pending. 3 messages pending. Agent is idle. Use Send all or cancel.', '有 3 条消息待发送。智能体当前空闲。请选择全部发送或取消。'],
    ['Message pending. Waiting for agent to stop', '有 1 条消息待发送。正在等待智能体停止。'],
    ['2 pending messages not sent', '有 2 条待发送的消息未发出。'],
    ['Message pending. User text', 'Message pending. User text']
  ]) {
    live.textContent = source;
    await settle(window);
    assert.equal(live.textContent, expected);
  }
  document.body.append(get('[role=combobox]'));
  await settle(window);
  assert.equal(get('[role=combobox]').getAttribute('aria-label'), 'Message Settings');
});

test('2.39 command palette repairs the reopen icon and localizes only conversation filter UI and timestamps', async t => {
  const { document } = await fixture(t, `
    <div data-testid="fast-pick-viewport">
      <div data-testid="fastpick-item-reopenClosedAuxTab" data-item-id="reopenClosedAuxTab">
        <div><span id="restore-icon" class="google-symbols" aria-hidden="true">restore_page</span>
          <span class="font-normal truncate"><span class="min-w-0 truncate">Reopen Closed Tab</span></span>
        </div>
        <span id="shortcut">Ctrl+Shift+T</span>
      </div>
      <div data-testid="fastpick-item-12345678-abcd-1234-abcd-0123456789ab" data-item-id="12345678-abcd-1234-abcd-0123456789ab">
        <svg data-testid="palette-conversation-icon" aria-hidden="true"></svg>
        <span class="font-normal truncate"><span id="title" class="min-w-0 truncate">Only Archived</span></span>
        <span id="time" data-screenshot-volatile="true" class="text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums">9d</span>
      </div>
      <div data-testid="fastpick-item-file:///9d" data-item-id="file:///9d">
        <span class="font-normal truncate"><span id="file-name" class="min-w-0 truncate">9d</span></span>
      </div>
    </div>
    <div role="menu" class="agy-overlay">
      <div role="menuitemcheckbox" aria-checked="false"><span data-testid="palette-filter-archived">Only Archived</span></div>
      <div role="menuitemcheckbox" aria-checked="true"><span data-testid="palette-filter-scheduled">Only Automations</span></div>
    </div>
    <span id="outside-icon" class="google-symbols" aria-hidden="true">restore_page</span>
    <span id="outside-time" data-screenshot-volatile="true" class="text-right tabular-nums">9d</span>`);
  const get = id => document.getElementById(id);
  assert.equal(get('restore-icon').textContent, '\u21b6');
  assert.equal(get('restore-icon').getAttribute('aria-hidden'), 'true');
  assert.equal(get('shortcut').textContent, 'Ctrl+Shift+T');
  assert.equal(document.querySelector('[data-item-id="reopenClosedAuxTab"] .min-w-0.truncate').textContent, '重新打开关闭的标签页');
  assert.equal(get('time').textContent, '9天');
  assert.equal(get('title').textContent, 'Only Archived');
  assert.equal(get('file-name').textContent, '9d');
  assert.equal(get('outside-time').textContent, '9d');
  assert.equal(get('outside-icon').textContent, 'restore_page');
  assert.deepEqual([...document.querySelectorAll('[role="menuitemcheckbox"]')]
    .map(el => [el.textContent, el.getAttribute('aria-checked')]), [['仅归档', 'false'], ['仅自动化', 'true']]);
});

test('2.39 weekly quota exhaustion localizes descriptions in model settings only', async t => {
  const weekly = 'You have hit your weekly limit, it refreshes in 4 天 23 小时. If on a supported paid plan, you can use AI credits in the interim or upgrade to a higher tier.';
  const fiveHour = 'You have hit your weekly limit, the 5-hour limit does not currently apply. Your weekly limit will fully refresh in 4 天 23 小时.';
  const descriptionClass = 'text-sm text-muted-foreground whitespace-pre-wrap';
  const { document, window } = await fixture(t, `
    <div data-testid="models-quota-section">
      <div class="w-full flex justify-between"><div class="min-w-0 flex-1 flex flex-col gap-0.5">
        <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0"><span>Weekly limit remaining</span></span></div>
        <span id="weekly" class="${descriptionClass}">${weekly}</span>
      </div><div class="shrink-0"><span id="percent">0%</span></div></div>
      <div class="w-full flex justify-between"><div class="min-w-0 flex-1 flex flex-col gap-0.5">
        <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0"><span>5 hour limit remaining</span></span></div>
        <span id="five-hour" class="${descriptionClass}">${fiveHour}</span>
      </div></div>
      <span id="other-field">${fiveHour}</span>
    </div>
    <div class="settings-modal-container"><span id="other-setting" class="${descriptionClass}">${weekly}</span></div>
    <div data-markdown-root><span id="message" class="${descriptionClass}">${fiveHour}</span></div>`);
  const get = id => document.getElementById(id);
  assert.equal(get('weekly').textContent, '您已用完每周额度，将在 4 天 23 小时后刷新。若您使用支持此功能的付费套餐，可在此期间使用 AI 积分，或升级到更高档位的套餐。');
  assert.equal(get('five-hour').textContent, '您已用完每周额度，5 小时额度暂不适用。每周额度将在 4 天 23 小时后完全刷新。');
  assert.equal(get('percent').textContent, '0%');
  assert.equal(get('other-field').textContent, fiveHour);
  assert.equal(get('other-setting').textContent, weekly);
  assert.equal(get('message').textContent, fiveHour);
  get('weekly').firstChild.data = weekly.replace('4 天 23 小时', '1 day, 2 hours');
  await settle(window);
  assert.match(get('weekly').textContent, /将在 1 天 2 小时后刷新/);
});

test('2.39 conversation navigator localizes counts and preserves chapter titles and previews', async t => {
  const { document, window } = await fixture(t, `
    <nav data-testid="conversation-navigator" aria-label="Conversation turns">
      <button id="group" data-testid="conversation-navigator-group" data-group-key="chapter" aria-label="Keep 2 turns, 2 turns"></button>
      <button id="turn" data-testid="conversation-navigator-turn" data-turn-index="131" aria-label="Turn 132 of 132"></button>
    </nav>
    <div data-hover-card-popup>
      <div data-testid="conversation-navigator-group-card">
        <button data-testid="conversation-navigator-group-card-header">
          <span id="chapter-title" data-titled="true" class="font-medium leading-snug text-foreground">2 turns</span>
          <span id="count" class="text-[11px] leading-none tabular-nums text-muted-foreground">12月2日周三, 14:58 – 15:26 · 2 turns</span>
        </button>
        <ul><li><button><span class="shrink-0 text-[11px] tabular-nums text-muted-foreground">14:58</span>
          <span id="preview" class="min-w-0 truncate text-secondary-foreground">Turn 1</span>
        </button></li><li><button><span class="shrink-0 text-[11px] tabular-nums text-muted-foreground">15:26</span>
          <span id="fallback" class="min-w-0 truncate text-muted-foreground">Turn 2</span>
        </button></li></ul>
      </div>
    </div>
    <div data-hover-card-popup><button id="card" data-testid="conversation-navigator-card" aria-label="Go to turn 132 of 132">
      <span class="flex items-center justify-between gap-2 pt-0.5 text-[11px] leading-none tabular-nums text-muted-foreground">
        <span id="position">132 of 132</span><span id="time">06:35</span>
      </span>
    </button></div>
    <span id="outside">12月2日周三, 14:58 – 15:26 · 2 turns</span>`);
  const get = id => document.getElementById(id);
  assert.equal(get('count').textContent, '12月2日周三, 14:58 – 15:26 · 2 轮');
  assert.equal(get('group').getAttribute('aria-label'), 'Keep 2 turns, 2 轮');
  assert.equal(get('turn').getAttribute('aria-label'), '第 132 轮（共 132 轮）');
  assert.equal(get('card').getAttribute('aria-label'), '跳转到第 132 轮（共 132 轮）');
  assert.equal(get('position').textContent, '第 132 轮（共 132 轮）');
  assert.equal(get('time').textContent, '06:35');
  assert.equal(get('chapter-title').textContent, '2 turns');
  assert.equal(get('preview').textContent, 'Turn 1');
  assert.equal(get('fallback').textContent, '第 2 轮');
  assert.equal(get('outside').textContent, '12月2日周三, 14:58 – 15:26 · 2 turns');

  get('count').firstChild.data = '1 turn';
  get('group').setAttribute('aria-label', 'Keep 2 turns, 1 turn');
  await settle(window);
  assert.equal(get('count').textContent, '1 轮');
  assert.equal(get('group').getAttribute('aria-label'), 'Keep 2 turns, 1 轮');
});

test('2.39 model menu preserves model badges with leading icons', async t => {
  const { document } = await fixture(t, `
    <div data-testid="model-selector-panel">
      <div role="menuitem" class="agy-overlay-item" data-testid="model-selector-effort-group-row" data-model-base="Gemini 4 Neon">
        <span class="flex min-w-0 flex-1 items-center gap-1.5 truncate">
          <img class="shrink-0 object-contain select-none" alt="">
          <span data-testid="model-selector-effort-group" data-model-base="Gemini 4 Neon">Gemini 4 Neon</span>
          <span class="shrink-0 opacity-70 text-sm">Medium</span>
          <div data-tooltip-id="model-badge" class="bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-sm">
            <span id="model-badge">New</span><span class="google-symbols" aria-hidden="true">info</span>
          </div>
        </span>
      </div>
      <div role="menuitem" class="agy-overlay-item" data-testid="model-selector-orchestrator" data-model-label="Orchestrator">
        <span class="flex min-w-0 flex-1 items-center gap-1.5 truncate">
          <img alt=""><span>Orchestrator</span>
          <span data-testid="model-selector-orchestrator-model">Gemini 4 Neon Extra High</span>
          <div data-tooltip-id="orchestrator-badge"><span id="orchestrator-badge">New</span><span aria-hidden="true">info</span></div>
        </span>
      </div>
      <button data-testid="model-selector-custom-item" data-model-label="Open"><img alt="">
        <span data-testid="model-selector-row-label"><span id="custom-model">Open</span><div id="custom-badge">New</div></span>
      </button>
      <div role="menuitem" data-testid="model-selector-view-usage"><span id="usage">View Usage</span></div>
    </div>
    <button id="new-action">New</button>`);
  const get = id => document.getElementById(id).textContent;
  assert.deepEqual(['model-badge', 'orchestrator-badge', 'custom-badge'].map(get), ['New', 'New', 'New']);
  assert.equal(get('custom-model'), 'Open');
  assert.equal(get('usage'), '查看用量明细');
  assert.equal(get('new-action'), '新建');
});

test('2.39 settings, fork and project controls keep search text, provider errors and user names verbatim', async t => {
  const { document, window } = await fixture(t, `
    <section data-testid="api-keys-section">
      <h2>API Keys</h2>
      <p id="api-key-description">Add <span class="inline"><a href="https://aistudio.google.com/apikey" target="_blank">your Google AI Studio key</a></span> to use Gemini models at API pricing for chats on this computer.</p>
      <div data-testid="gemini-api-key-error" role="alert">API key deleted.</div>
      <form data-testid="api-keys-form">
        <span id="saved">Saved Gemini API key ending in Settings</span>
        <input data-testid="gemini-api-key-input" type="password" aria-label="Gemini API key" placeholder="Enter API key" value="Settings">
        <button aria-label="Delete key" title="Delete key"></button>
      </form>
      <span data-testid="api-keys-status-badge">Changes take effect after relaunching Antigravity.</span>
      <span role="status" data-testid="api-keys-status-badge"><span>API key reset.</span></span>
    </section>
    <input id="search" data-testid="settings-search-input" aria-label="Search settings" placeholder="Search settings" value="API Keys">
    <p data-testid="settings-search-empty">No settings match “API Keys”</p>
    <div title="Open side-by-side view">
      <span>Forked from</span><button id="parent" title="Open Settings"><span class="truncate">Settings</span></button>
    </div>
    <button id="fork-menu">Fork</button>
    <button id="fork-message" aria-label="Fork Conversation">Fork Conversation</button>
    <button id="fork">Fork in New Git Worktree</button>
    <button id="fork-workspace">Fork in Shared Workspace</button>
    <div data-hover-card-popup>
      <div class="flex items-center gap-1 text-sm text-muted-foreground">
        <span class="shrink-0 flex items-center"><span class="google-symbols" aria-hidden="true">fork_left</span></span>
        <span class="truncate" id="fork-origin">Forked from Settings</span>
      </div>
      <div><span class="truncate" id="hover-title">Forked from Settings</span></div>
    </div>
    <span id="git-branch">Branch</span>
    <button data-testid="conversation-projects-submenu">Move to Project</button>
    <button data-testid="conversation-project-123" title="Move to Project">Move to Project</button>
    <div role="status" data-testid="computer-live-state-redacted" data-agy-redact-reason="denied_app">
      <span>Window hidden for privacy</span><span>This app is excluded from computer view</span>
    </div>
    <div role="status" data-testid="computer-live-state-minimized"><span>Settings is minimized</span></div>
    <div role="group" data-testid="computer-live-viewport-frame" aria-label="Settings"></div>
    <div id="other">No settings match “API Keys”</div>
    <div data-markdown-root><p id="author-copy">Add <span><a href="https://aistudio.google.com/apikey">your Google AI Studio key</a></span> to use Gemini models at API pricing for chats on this computer.</p></div>`);
  const byTestId = id => document.querySelector(`[data-testid="${id}"]`);
  const credential = byTestId('gemini-api-key-input');
  assert.equal(document.querySelector('h2').textContent, 'API 密钥');
  const description = document.getElementById('api-key-description');
  assert.equal(description.querySelector('a').getAttribute('href'), 'https://aistudio.google.com/apikey');
  assert.equal(description.querySelector('a').target, '_blank');
  assert.match(description.textContent, /^添加\s*你的 Google AI Studio 密钥\s*，在此电脑上使用 Gemini 模型对话并按 API 价格计费。$/);
  assert.equal(document.getElementById('author-copy').textContent, 'Add your Google AI Studio key to use Gemini models at API pricing for chats on this computer.');
  assert.equal(byTestId('gemini-api-key-error').textContent, 'API key deleted.');
  assert.equal(document.getElementById('saved').textContent, '已保存的 Gemini API 密钥，末尾为 Settings');
  assert.equal(byTestId('api-keys-status-badge').textContent, '重新启动 Antigravity 后生效。');
  assert.equal(document.querySelector('[data-testid="api-keys-status-badge"][role="status"]').textContent, 'API key reset.');
  assert.equal(credential.value, 'Settings');
  assert.equal(credential.placeholder, '输入 API 密钥');
  assert.equal(credential.getAttribute('aria-label'), 'Gemini API 密钥');
  assert.equal(document.querySelector('form button').title, '删除密钥');
  assert.equal(document.getElementById('search').value, 'API Keys');
  assert.equal(document.getElementById('search').placeholder, '搜索设置');
  assert.equal(byTestId('settings-search-empty').textContent, '未找到与“API Keys”匹配的设置');
  assert.equal(document.getElementById('other').textContent, 'No settings match “API Keys”');
  assert.equal(document.getElementById('fork-menu').textContent, '分叉');
  assert.equal(document.getElementById('fork-message').textContent, '分叉会话');
  assert.equal(document.getElementById('fork-message').getAttribute('aria-label'), '分叉会话');
  assert.equal(document.getElementById('fork').textContent, '在新 Git 工作树中分叉会话');
  assert.equal(document.getElementById('fork-workspace').textContent, '在共享工作区分叉会话');
  assert.equal(document.getElementById('fork-origin').textContent, '分叉自 Settings');
  assert.equal(document.getElementById('hover-title').textContent, 'Forked from Settings');
  assert.equal(document.getElementById('git-branch').textContent, '分支');
  const parent = document.getElementById('parent');
  assert.equal(parent.previousElementSibling.textContent, '分叉自');
  assert.equal(parent.textContent, 'Settings');
  assert.equal(parent.title, 'Open Settings');
  assert.equal(byTestId('conversation-projects-submenu').textContent, '移至项目');
  assert.equal(byTestId('conversation-project-123').textContent, 'Move to Project');
  assert.equal(byTestId('conversation-project-123').title, 'Move to Project');
  const redacted = byTestId('computer-live-state-redacted');
  assert.equal(redacted.firstElementChild.textContent, '窗口因隐私保护已隐藏');
  assert.equal(redacted.lastElementChild.textContent, '计算机画面不显示此应用');
  assert.equal(redacted.dataset.agyRedactReason, 'denied_app');
  assert.equal(byTestId('computer-live-state-minimized').textContent, 'Settings 已最小化');
  assert.equal(byTestId('computer-live-viewport-frame').getAttribute('aria-label'), 'Settings');
  credential.placeholder = 'Settings';
  byTestId('settings-search-empty').textContent = 'No settings match “Open Settings”';
  await settle(window);
  assert.equal(credential.placeholder, 'Settings');
  assert.equal(byTestId('settings-search-empty').textContent, '未找到与“Open Settings”匹配的设置');
});

test('2.35 automation form translates display text and preserves the draft and option names', async t => {
  const placeholder = 'What should the agent do on each run? For example: summarize new bugs assigned to me and anything that changed overnight.';
  const { document } = await fixture(t, `
    <main data-testid="new-sidecar-modal" data-kind="local">
      <input data-testid="new-sidecar-name" placeholder="Untitled" value="Instructions">
      <span data-testid="new-sidecar-title-required"><span aria-hidden="true"></span>Required</span>
      <span id="summary">Uses your local files and tools. Schedules only.</span>
      <h2 id="trigger">Trigger</h2>
      <div data-testid="automation-schedule-editor">
        <span class="text-muted-foreground select-none" id="at">at</span>
        <button data-testid="schedule-time" value="9:0">9:00 AM</button>
      </div>
      <h2 id="instructions">Instructions</h2>
      <textarea data-testid="new-sidecar-prompt" placeholder="${placeholder}">Required</textarea>
    </main>
    <span class="text-muted-foreground select-none" id="outside">at</span>
    <div data-select-popup role="listbox">
      <div role="option" data-value="system">System UI</div>
      <div role="option" data-value="inter">Inter</div>
      <div role="option" data-value="google-sans">Google Sans</div>
      <div role="option" data-value="Legacy Dark">Legacy Dark</div>
      <div role="option" data-value="Legacy Light">Legacy Light</div>
      <div role="option" data-value="Solarized Dark">Solarized Dark</div>
    </div>`);
  const text = selector => document.querySelector(selector).textContent;
  assert.equal(text('[data-testid="new-sidecar-title-required"]'), '必填');
  assert.equal(text('#summary'), '使用本机文件和工具，仅支持定时运行。');
  assert.equal(text('#trigger'), '触发条件');
  assert.equal(text('#at'), '于');
  assert.equal(text('#outside'), 'at');
  assert.equal(text('#instructions'), '执行指令');
  assert.equal(document.querySelector('input').value, 'Instructions');
  assert.equal(document.querySelector('textarea').value, 'Required');
  assert.match(document.querySelector('textarea').placeholder, /^智能体每次运行时应做什么？/);
  assert.equal(document.querySelector('[data-testid="schedule-time"]').value, '9:0');
  assert.deepEqual([...document.querySelectorAll('[role="option"]')].map(el => [el.dataset.value, el.textContent]), [
    ['system', '系统界面字体'], ['inter', 'Inter'], ['google-sans', 'Google Sans'],
    ['Legacy Dark', '旧版深色'], ['Legacy Light', '旧版浅色'], ['Solarized Dark', 'Solarized Dark']
  ]);
});

test('2.35 sentence case setting titles and split plan labels localize without changing user text', async t => {
  const cases = [
    ['Prevent sleep', '阻止系统休眠'],
    ['Keep in menu bar', '保持在菜单栏/托盘'],
    ['Device name', '设备名称'],
    ['Notification settings', '通知设置'],
    ['Conversation steps', '对话步骤'],
    ['Font size', '字体大小'],
    ['Conversation width', '对话面板宽度'],
    ['Screen reader mode', '屏幕阅读器模式'],
    ['Enable notifications for agent', '启用智能体系统通知'],
    ['Enable sounds for agent', '启用智能体提示音'],
    ['Enable AI credit overages', '启用超额 AI 积分计费'],
    ['Open links in', '链接打开方式'],
    ['Download location', '下载位置'],
    ['Browsing history', '浏览历史'],
    ['Browser actuation rules', '浏览器操作执行规则'],
    ['Enable telemetry', '启用遥测诊断'],
    ['Marketing emails', '营销与产品动态邮件']
  ];
  const { document } = await fixture(t, `
    <div class="settings-modal-container">
      ${cases.map(([source]) => `<div class="font-medium setting-label">${source}</div>`).join('')}
      <div id="plan-account" class="font-medium">Your plan: Google AI Pro</div>
      <div id="plan-models" class="font-medium">Your plan: <!-- -->Enterprise Custom</div>
      <div id="plan-unknown" class="font-medium">Your plan</div>
      <div class="prose" id="quoted">Font size</div>
    </div>
    <div role="menuitem"><div id="environment">Runs on this machine</div></div>
    <div id="outside" class="font-medium">Your plan: Google AI Pro</div>
    <div data-testid="user-input-step">Prevent sleep</div>`);
  assert.deepEqual([...document.querySelectorAll('.setting-label')].map(el => el.textContent), cases.map(([, expected]) => expected));
  assert.equal(document.querySelector('#plan-account').textContent, '当前方案：Google AI Pro');
  assert.match(document.querySelector('#plan-models').textContent, /^当前方案： *Enterprise Custom$/);
  assert.equal(document.querySelector('#plan-unknown').textContent, '当前方案');
  assert.equal(document.querySelector('#environment').textContent, '在此电脑上运行');
  assert.equal(document.querySelector('#quoted').textContent, 'Font size');
  assert.equal(document.querySelector('#outside').textContent, 'Your plan: Google AI Pro');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Prevent sleep');
});

test('2.35.2 localizes the shared free-tier quota notice only in its UI', async t => {
  const source = 'Free users and Google AI Plus users receive the minimum base limits on Antigravity. You can upgrade to Google AI Pro or above to receive higher rate limits.';
  const translated = '免费用户和 Google AI Plus 用户适用 Antigravity 的最低基础额度。升级至 Google AI Pro 或更高档位可提高请求速率上限。';
  const changed = source.replace('Google AI Plus', 'another plan');
  const { document } = await fixture(t, `
    <div class="settings-modal-container">
      <div id="plan" class="font-medium">Your plan: Antigravity Starter Quota</div>
      <span id="account-notice" class="text-sm text-muted-foreground whitespace-pre-wrap">${source}</span>
    </div>
    <div data-testid="model-selector-panel">
      <div class="sticky bottom-0"><div class="text-secondary-foreground">
        <span id="menu-notice">${source}</span>
        <span id="changed">${changed}</span>
        <a href="https://example.com/plans">View plans</a>
      </div></div>
    </div>
    <div id="ordinary"><span>${source}</span></div>
    <div data-testid="user-input-step">${source}</div>`);
  const text = selector => document.querySelector(selector).textContent;
  assert.equal(text('#account-notice'), translated);
  assert.equal(text('#menu-notice'), translated);
  assert.equal(text('#plan'), '当前方案：Antigravity Starter Quota');
  assert.equal(text('#changed'), changed);
  assert.equal(text('#ordinary'), source);
  assert.equal(text('[data-testid="user-input-step"]'), source);
  assert.equal(document.querySelector('[data-testid="model-selector-panel"] a').getAttribute('href'), 'https://example.com/plans');
});

test('2.35.2 localizes Ultra settings without changing the plan, credits balance or account controls', async t => {
  const notice = 'You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.';
  const description = 'Permanently delete your remote conversations, projects, scheduled tasks, connected plugins and settings. Data in the desktop app and your Google account are not affected.';
  const { document, window } = await fixture(t, `
    <div class="settings-modal-container">
      <span class="font-medium">Your plan: Google AI Ultra</span>
      <span id="account-notice" class="text-sm text-muted-foreground whitespace-pre-wrap">${notice}</span>
      <div><div><div><span id="balance">Available AI credits: 1,250.50</span></div></div>
        <div class="shrink-0"><a href="https://antigravity.google/g1-credits?example">Get More AI Credits</a></div>
      </div>
      <div data-testid="orchestrator-mode">
        <span>Model selection</span>
        <span>Default uses server-managed routing and Orchestrator quota. Custom pins specific models for orchestration and execution.</span>
        <div role="radiogroup" aria-label="Orchestrator model selection">
          <button role="radio" aria-checked="true" data-value="default">Default</button>
          <button role="radio" aria-checked="false" data-value="custom">Custom</button>
        </div>
      </div>
      <div id="remote-data">
        <span>Delete all Remote Agents data</span><span>${description}</span>
        <button data-testid="delete-all-user-data-button" disabled>Delete All Data</button>
      </div>
    </div>
    <div id="outside">${notice}</div>`);
  const get = id => document.getElementById(id);
  assert.equal(document.querySelector('.font-medium').textContent, '当前方案：Google AI Ultra');
  assert.equal(get('account-notice').textContent, '你可以升级至更高档位的 Google AI Ultra 方案，获得最高的请求速率上限。');
  assert.equal(get('outside').textContent, notice);
  assert.equal(get('balance').textContent, '可用 AI 积分：1,250.50');
  assert.equal(document.querySelector('a').getAttribute('href'), 'https://antigravity.google/g1-credits?example');
  assert.equal(document.querySelector('[role="radiogroup"]').getAttribute('aria-label'), '编排器模型选择');
  assert.equal(document.querySelector('[data-value="default"]').getAttribute('aria-checked'), 'true');
  assert.equal(document.querySelector('[data-value="custom"]').getAttribute('aria-checked'), 'false');
  assert.equal(document.querySelector('[data-testid="orchestrator-mode"] > span').textContent, '模型选择');
  assert.match(document.querySelector('[data-testid="orchestrator-mode"] > span:nth-child(2)').textContent, /^默认模式由服务器分配模型/);
  assert.equal(get('remote-data').firstElementChild.textContent, '删除所有远程智能体数据');
  assert.match(get('remote-data').children[1].textContent, /^永久删除你的远程会话/);
  assert.equal(get('remote-data').lastElementChild.disabled, true);
  get('balance').firstChild.data = 'Available AI credits: 950';
  await settle(window);
  assert.equal(get('balance').textContent, '可用 AI 积分：950');
});

test('2.35 queued status and locked permission labels translate without changing task names', async t => {
  const { document, window } = await fixture(t, `
    <button data-testid="permissions-selector-trigger" aria-disabled="true"
      aria-label="Agent permissions preset: Default, Permissions cannot be changed while the agent is running"><span>Default</span></button>
    <div role="region" aria-label="Queued messages"><span data-testid="queued-messages-status" title="Waiting on Settings">Waiting on Settings</span></div>
    <div class="prose"><span title="Waiting on Settings">Waiting on Settings</span></div>
    <div role="status">Message queued. Sends after background work finishes. Actions available: Send Now, Edit, Delete.</div>`);
  const trigger = document.querySelector('button');
  assert.equal(trigger.getAttribute('aria-label'), '智能体权限预设：默认，智能体运行期间无法更改权限');
  const status = document.querySelector('[data-testid="queued-messages-status"]');
  assert.equal(status.textContent, '正在等待 Settings');
  assert.equal(status.title, '正在等待 Settings');
  assert.equal(document.querySelector('.prose span').textContent, 'Waiting on Settings');
  assert.equal(document.querySelector('.prose span').title, 'Waiting on Settings');
  assert.equal(document.querySelector('[role="status"]').textContent, '消息已排队，后台工作完成后发送。可立即发送、编辑或删除。');

  status.textContent = 'Waiting on Default and Local';
  status.title = status.textContent;
  await settle(window);
  assert.equal(status.textContent, '正在等待 Default and Local');
  assert.equal(status.title, '正在等待 Default and Local');
});

test('2.35.2 model selector notes translate while preserving model labels and authored content', async t => {
  const { document, window } = await fixture(t, `
    <button id="main-model" data-testid="model-selector-trigger" data-model-label="Gemini 4 Hydrogen High"
      aria-label="Select model, current: Gemini 4 Hydrogen High. Applies to /btw and messages sent after this turn">
      <span>Gemini 4 Hydrogen High</span>
    </button>
    <button id="side-model" data-testid="model-selector-trigger" data-model-label="Settings. Preview"
      aria-label="Select model, current: Settings. Preview. Applies to messages sent after this turn">
      <span>Settings. Preview</span>
    </button>
    <div role="tooltip"><div class="opacity-70">Applies to /btw and messages sent after this turn</div></div>
    <div class="prose">
      <span>Applies to messages sent after this turn</span>
      <button id="outside" aria-label="Select model, current: Settings"></button>
    </div>`);
  const main = document.querySelector('#main-model');
  const side = document.querySelector('#side-model');
  assert.equal(main.getAttribute('aria-label'), '选择模型，当前：Gemini 4 Hydrogen High。适用于 /btw 旁路提问和本轮结束后发送的消息');
  assert.equal(side.getAttribute('aria-label'), '选择模型，当前：Settings. Preview。适用于本轮结束后发送的消息');
  assert.equal(side.firstElementChild.textContent, 'Settings. Preview');
  assert.equal(document.querySelector('[role="tooltip"]').textContent, '适用于 /btw 旁路提问和本轮结束后发送的消息');
  assert.equal(document.querySelector('#outside').getAttribute('aria-label'), 'Select model, current: Settings');

  main.setAttribute('aria-label', 'Select model, current: Gemini 4 Hydrogen High');
  await settle(window);
  assert.equal(main.getAttribute('aria-label'), '选择模型，当前：Gemini 4 Hydrogen High');

  main.dataset.modelLabel = 'New';
  await settle(window);
  assert.equal(main.getAttribute('aria-label'), 'Select model, current: Gemini 4 Hydrogen High');

  const prose = document.querySelector('.prose');
  prose.append(side);
  await settle(window);
  assert.equal(side.getAttribute('aria-label'), 'Select model, current: Settings. Preview. Applies to messages sent after this turn');
  assert.equal(prose.querySelector('span').textContent, 'Applies to messages sent after this turn');
});

test('2.34 conversation permission presets translate labels and accessible names without changing values or authored text', async t => {
  const { document, window } = await fixture(t, `
    <button data-testid="permissions-selector-trigger" aria-label="Agent permissions preset selector, current: Auto"><span>Auto</span></button>
    <div data-testid="permissions-menu">
      <div data-testid="permissions-project-options"><div class="flex items-center gap-1">
        <span id="permission-scope">This Conversation</span>
        <span data-testid="permissions-override-info-icon" role="img" aria-label="Only this conversation uses this preset."></span>
      </div></div>
      <div role="menuitem" data-testid="permissions-preset-option-auto"><span class="truncate">Auto</span></div>
      <div role="menuitem" data-testid="permissions-preset-option-turbo"><span class="truncate"><span><span class="truncate">Turbo</span>
        <span data-testid="permissions-default-tag">Default</span></span></span></div>
      <div role="menuitem" data-testid="permissions-use-global-settings"><span class="truncate">Use Global Settings</span>
        <span class="truncate text-muted-foreground">Turbo</span></div>
    </div>
    <div id="other"><span>Auto</span><span>Turbo</span></div>
    <div id="conversation-name">This Conversation</div>
    <section data-testid="user-message-content"><span>Auto</span><span>Turbo</span></section>`);
  const trigger = document.querySelector('button');
  const menus = document.querySelector('[data-testid="permissions-menu"]');
  assert.equal(trigger.textContent, '自动审查');
  assert.equal(trigger.getAttribute('aria-label'), '智能体权限预设选择器，当前：自动审查');
  assert.equal(document.getElementById('permission-scope').textContent, '此会话');
  assert.equal(document.getElementById('conversation-name').textContent, 'This Conversation');
  assert.equal(menus.querySelector('[data-testid="permissions-override-info-icon"]').getAttribute('aria-label'), '此权限预设仅用于当前会话。');
  assert.equal(menus.querySelector('[data-testid="permissions-preset-option-auto"] .truncate').textContent, '自动审查');
  assert.equal(menus.querySelector('[data-testid="permissions-preset-option-turbo"] .truncate .truncate').textContent, '完全权限');
  assert.equal(menus.querySelector('[data-testid="permissions-use-global-settings"] .text-muted-foreground').textContent, '完全权限');
  assert.deepEqual([...document.querySelectorAll('#other span')].map(el => el.textContent), ['Auto', '极速']);
  assert.deepEqual([...document.querySelectorAll('section span')].map(el => el.textContent), ['Auto', 'Turbo']);

  trigger.firstChild.textContent = 'Turbo';
  trigger.setAttribute('aria-label', 'Agent permissions preset selector, current: Turbo');
  await settle(window);
  assert.equal(trigger.textContent, '完全权限');
  assert.equal(trigger.getAttribute('aria-label'), '智能体权限预设选择器，当前：完全权限');
  trigger.setAttribute('aria-disabled', 'true');
  trigger.setAttribute('aria-label', 'Agent permissions preset: Turbo, Example policy');
  await settle(window);
  assert.equal(trigger.getAttribute('aria-label'), '智能体权限预设：完全权限，Example policy');
  document.querySelector('section').append(trigger);
  await settle(window);
  assert.equal(trigger.textContent, 'Turbo');
  assert.equal(trigger.getAttribute('aria-label'), 'Agent permissions preset: Turbo, Example policy');
});

test('2.34 settings permission rows and portaled options distinguish presets from other selects', async t => {
  const frames = translationFrames();

  const row = (id, name, description, value) => `
    <span id="dropdown-label-${id}">${name}</span><span id="dropdown-description-${id}">${description}</span>
    <button class="agy-select-trigger" aria-labelledby="dropdown-label-${id} dropdown-value-${id}" aria-describedby="dropdown-description-${id}">
      <span id="dropdown-value-${id}" class="truncate">${value}</span></button>`;
  const option = (label, description) => `<div role="option" class="agy-overlay-item"><div>
    <div class="truncate">${label}</div><span class="text-muted-foreground">${description}</span></div></div>`;
  const { document, window } = await fixture(t,
    row('project', 'Permission preset', 'Controls the actions the agent can take.', 'Auto') +
    row('local', 'This computer', 'Controls the actions the agent can take.', 'Turbo') +
    row('remote', 'Remote', 'Controls permissions for remote conversations.', 'Turbo') +
    row('model', 'Remote', 'Select a model.', 'Auto') + `
    <select aria-labelledby="dropdown-label-local" aria-describedby="dropdown-description-local">
      <option value="Auto">Auto</option><option value="Turbo">Turbo</option></select>
    <div data-select-popup></div>`, frames);
  const value = id => document.getElementById('dropdown-value-' + id);
  assert.deepEqual(['project', 'local', 'remote', 'model'].map(id => value(id).textContent),
    ['自动审查', '完全权限', '完全权限', 'Auto']);
  assert.deepEqual([...document.querySelector('select').options].map(el => [el.value, el.textContent]),
    [['Auto', '自动审查'], ['Turbo', '完全权限']]);

  const popup = document.querySelector('[data-select-popup]');
  popup.innerHTML = option('Auto', 'Automatically decide if commands run.') +
    option('Turbo (disabled by admin)', 'Run all commands without restrictions.') +
    option('Turbo', 'Run all commands without restrictions.') + option('Turbo', 'Video playback speed.');
  await frames.waitForTranslation(window);
  const labels = [...popup.querySelectorAll('.truncate')];
  assert.deepEqual(labels.map(el => el.textContent), ['自动审查', '完全权限（管理员已禁用）', '完全权限', '极速']);
  // Reuse text nodes between the two selects after both descriptions have been localized.
  labels[2].appendChild(labels[3].firstChild);
  labels[3].appendChild(labels[2].firstChild);
  await frames.waitForTranslation(window);
  assert.deepEqual(labels.slice(2).map(el => el.textContent), ['完全权限', '极速']);
});

test('permission labels track late or removed descriptions and preserve generic text spacing', async t => {
  const { document, window } = await fixture(t, `
    <div data-select-popup><div role="option" class="agy-overlay-item"><div>
      <div class="truncate" id="popup-value">Turbo</div>
    </div></div></div>
    <div><div class="flex-1" id="setting-labels"><div>
      <span id="dropdown-label-1">Permission preset</span>
    </div></div><div class="shrink-0">
      <button class="agy-select-trigger" aria-labelledby="dropdown-label-1 dropdown-value-1" aria-describedby="dropdown-description-1">
        <span class="truncate" id="dropdown-value-1">Auto</span>
      </button>
    </div></div>
    <span id="ordinary"><b>Playback X</b>Turbo</span>
    <p id="hint">Auto needs the terminal sandbox, which isn't available on this host.</p>`);
  const popup = document.getElementById('popup-value');
  const value = document.getElementById('dropdown-value-1');
  assert.equal(popup.textContent, '极速');
  assert.equal(value.textContent, 'Auto');
  assert.equal(document.getElementById('ordinary').textContent, 'Playback X 极速');
  assert.equal(document.getElementById('hint').textContent, '「自动审查」需要终端沙箱，但此主机不支持终端沙箱。');

  const subtitle = document.createElement('span');
  subtitle.className = 'text-muted-foreground';
  subtitle.textContent = 'Run all commands without restrictions.';
  popup.after(subtitle);
  const description = document.createElement('span');
  description.id = 'dropdown-description-1';
  description.textContent = 'Controls the actions the agent can take.';
  document.getElementById('setting-labels').appendChild(description);
  await settle(window);
  assert.equal(popup.textContent, '完全权限');
  assert.equal(value.textContent, '自动审查');

  subtitle.firstChild.nodeValue = 'Video playback speed.';
  description.remove();
  await settle(window);
  assert.equal(popup.textContent, '极速');
  assert.equal(value.textContent, 'Auto');
});

test('2.34 inline requests translate renderer controls while retaining request and answer payloads', async t => {
  const { document, translate } = await fixture(t, `
    <section data-testid="agent-response">
      <div data-testid="inline-card" data-inline-card-key="q1" data-inline-card-kind="question" data-inline-card-state="pending">
        <div class="text-compact font-semibold">Settings</div>
        <div role="radiogroup" aria-label="Settings">
          <button role="radio" data-testid="inline-card-option-1"><span>Open</span>
            <span class="rounded-full text-primary">Recommended</span>
            <span class="text-muted-foreground">Download</span>
          </button>
        </div>
        <div class="text-xs text-muted-foreground px-0.5">Select one or more options</div>
        <div class="shrink-0 gap-0.5"><button aria-label="Next question"></button></div>
        <textarea data-testid="inline-card-write-in" aria-label="Settings" placeholder="Search or enter a URL">Settings</textarea>
        <button data-testid="inline-card-in-chat">In chat</button>
        <button data-testid="inline-card-submit">Submit</button>
        <span data-testid="inline-card-expiry"><span>5m left</span></span>
      </div>
      <div data-testid="inline-card" data-inline-card-key="a1" data-inline-card-state="pending">
        <dl data-testid="inline-card-details"><dt>File</dt><dd>Download</dd></dl>
        <span data-testid="inline-card-risk">Settings</span>
        <button data-testid="inline-card-add-note">Add note</button>
      </div>
      <div data-testid="inline-card" data-inline-card-key="q2" data-inline-card-state="answered">
        <span class="text-muted-foreground">Answered: </span><span class="font-medium break-words">Settings</span>
      </div>
      <div data-testid="inline-card" data-inline-card-key="q3" data-inline-card-state="expired">
        <span>Expired · Action not taken</span><button data-testid="inline-card-retry">Ask to retry</button>
        <div data-testid="inline-card-error">Download</div>
      </div>
      <div data-testid="inline-permission-card" data-permission-action="run_command">
        <span data-testid="inline-permission-badge"><span>Runtime permission</span></span>
        <p>Settings</p>
        <pre>Download</pre>
        <div role="radiogroup" aria-label="Permission approval scope"></div>
        <input data-testid="inline-permission-deny-note" placeholder="Tell the agent what to do instead..." value="Open">
        <button data-testid="inline-permission-add-note">Deny with note</button>
        <button data-testid="inline-permission-allow">Allow</button>
      </div>
      <div class="prose"><div data-testid="inline-card" data-inline-card-key="example" data-inline-card-state="expired">
        <button data-testid="inline-card-retry">Ask to retry</button>
      </div></div>
    </section>`);
  const card = key => document.querySelector('[data-inline-card-key="' + key + '"]');
  const find = (root, testId) => root.querySelector('[data-testid="' + testId + '"]');
  assert.equal(card('q1').firstElementChild.textContent, 'Settings');
  const choices = card('q1').querySelector('[role="radiogroup"]');
  assert.equal(choices.getAttribute('aria-label'), 'Settings');
  assert.deepEqual([...choices.querySelectorAll('span')].map(el => el.textContent), ['Open', '推荐', 'Download']);
  assert.equal(card('q1').querySelector('.text-xs').textContent, '请选择一项或多项');
  assert.equal(find(card('q1'), 'inline-card-write-in').placeholder, 'Search or enter a URL');
  assert.equal(find(card('q1'), 'inline-card-write-in').value, 'Settings');
  assert.equal(find(card('q1'), 'inline-card-in-chat').textContent, '在会话中查看');
  assert.equal(find(card('q1'), 'inline-card-expiry').textContent, '剩余 5 分钟');
  assert.equal(card('a1').querySelector('dt').textContent, 'File');
  assert.equal(card('a1').querySelector('dd').textContent, 'Download');
  assert.equal(find(card('a1'), 'inline-card-add-note').textContent, '添加备注');
  assert.deepEqual([...card('q2').children].map(el => el.textContent), ['已回答： ', 'Settings']);
  assert.equal(card('q3').firstElementChild.textContent, '已过期 · 未执行操作');
  assert.equal(find(card('q3'), 'inline-card-retry').textContent, '请求重试');
  assert.equal(find(card('q3'), 'inline-card-error').textContent, 'Download');
  const permission = find(document, 'inline-permission-card');
  assert.equal(find(permission, 'inline-permission-badge').textContent, '运行时权限');
  assert.equal(permission.querySelector('p').textContent, 'Settings');
  assert.equal(permission.querySelector('pre').textContent, 'Download');
  assert.equal(permission.querySelector('[role="radiogroup"]').getAttribute('aria-label'), '权限批准范围');
  assert.equal(find(permission, 'inline-permission-deny-note').placeholder, '告诉智能体改做什么…');
  assert.equal(find(permission, 'inline-permission-deny-note').value, 'Open');
  assert.equal(find(permission, 'inline-permission-add-note').textContent, '拒绝并附上备注');
  assert.equal(find(permission, 'inline-permission-allow').textContent, '允许');
  assert.equal(find(card('example'), 'inline-card-retry').textContent, 'Ask to retry');
  translate(document.body);
  assert.equal(card('q1').querySelector('button[aria-label]').getAttribute('aria-label'), '下一个问题');
});

test('2.34 MCP App status localizes the prefix while retaining app names and diagnostics', async t => {
  const { document, translate } = await fixture(t, `
    <section data-testid="agent-response">
      <div data-testid="mcp-app-pane-loading" role="status">
        <span><span class="shimmer-text-mask"><span class="shimmer-text-content"></span></span></span>
      </div>
      <div data-testid="mcp-app-pane-error"></div>
      <div data-testid="mcp-app-view-error"></div>
    </section>
    <div class="shimmer-text-content" id="unrelated">Loading</div>`);
  const loading = document.querySelector('[data-testid="mcp-app-pane-loading"] .shimmer-text-content');
  const paneError = document.querySelector('[data-testid="mcp-app-pane-error"]');
  const viewError = document.querySelector('[data-testid="mcp-app-view-error"]');
  loading.append('Loading ', 'Settings');
  paneError.append('Could not load ', 'Open', ': ', 'Download');
  viewError.append('Could not load the app view: ', 'Settings');
  translate(document.body);
  assert.deepEqual([...loading.childNodes].map(node => node.nodeValue), ['正在加载 ', 'Settings']);
  assert.deepEqual([...paneError.childNodes].map(node => node.nodeValue), ['无法加载 ', 'Open', ': ', 'Download']);
  assert.deepEqual([...viewError.childNodes].map(node => node.nodeValue), ['无法加载应用视图： ', 'Settings']);
  assert.equal(document.querySelector('#unrelated').textContent, '加载中');
  translate(document.body);
  assert.equal(paneError.lastChild.nodeValue, 'Download');
});

test('VS Code shortcut descriptions preserve scheme values and the command prefix', async t => {
  const { document } = await fixture(t, `
    <div role="radiogroup" aria-label="Keybinding Scheme">
      <button data-testid="scheme-option-vscode" value="vscode" aria-label="VS Code Default">VS Code Default</button>
      <button data-testid="scheme-option-agy" value="agy">Antigravity (AGY) Style</button>
    </div>
    <span id="shortcut-help">Inspect live bindings or record custom key chords filtered to <code>antigravity.</code> commands.</span>
    <span id="other">List of <code>antigravity.</code> commands.</span>
    <div data-testid="user-input-step">Keybinding Scheme</div>`);
  const group = document.querySelector('[role="radiogroup"]');
  assert.equal(group.getAttribute('aria-label'), '快捷键方案');
  assert.equal(group.firstElementChild.getAttribute('aria-label'), 'VS Code 默认方案');
  assert.deepEqual([...group.children].map(button => [button.value, button.textContent]),
    [['vscode', 'VS Code 默认方案'], ['agy', 'Antigravity（AGY）方案']]);
  assert.equal(document.querySelector('#shortcut-help').textContent,
    '查看现有快捷键或录制自定义组合键，列表仅显示前缀为 antigravity. 的命令。');
  assert.equal(document.querySelector('#shortcut-help code').textContent, 'antigravity.');
  assert.equal(document.querySelector('#other').textContent, 'List of antigravity. commands.');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Keybinding Scheme');
});

test('Dictation controls translate without changing language codes and user text', async t => {
  const hint = 'Search languages to add (e.g. English, Spanish, 中文, yue)...';
  const { document } = await fixture(t, `
    <input data-testid="dictation-languages-search-input" placeholder="${hint}" value="yue">
    <input id="other-input" placeholder="${hint}">
    <div role="status"><span>Retrying transcription (attempt 2)…</span><button aria-label="Stop transcription"></button></div>
    <div data-testid="user-input-step">Retrying transcription (attempt 2)…</div>`);
  const search = document.querySelector('[data-testid="dictation-languages-search-input"]');
  assert.equal(search.placeholder, '搜索要添加的语言（例如 English、Spanish、中文、yue）…');
  assert.equal(search.value, 'yue');
  assert.equal(document.querySelector('#other-input').placeholder, hint);
  assert.equal(document.querySelector('[role="status"]').textContent, '正在重试转写（第 2 次）…');
  assert.equal(document.querySelector('button').getAttribute('aria-label'), '停止转写');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Retrying transcription (attempt 2)…');
});

test('2.33 sign-in title translates only on the welcome screen', async t => {
  const { document } = await fixture(t, `<section>
    <div class="entrance-title text-3xl font-normal">Welcome to Antigravity!</div>
    <button>Continue with Google</button>
    <button>Copy sign-in link</button>
  </section>
  <div class="entrance-title text-3xl font-normal">Welcome to Example!</div>
  <div id="project-name">Welcome to Antigravity!</div>
  <div data-testid="user-input-step">Welcome to Antigravity!</div>`);
  assert.equal(document.querySelector('section .entrance-title').textContent, '欢迎使用 Antigravity！');
  assert.deepEqual([...document.querySelectorAll('section button')].map(button => button.textContent),
    ['通过 Google 继续', '复制登录链接']);
  assert.equal(document.querySelector('body > .entrance-title').textContent, 'Welcome to Example!');
  assert.equal(document.querySelector('#project-name').textContent, 'Welcome to Antigravity!');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Welcome to Antigravity!');
});

test('2.33 SSH and pull request controls preserve remote metadata with matching UI strings', async t => {
  const { document, translate } = await fixture(t, `
    <div data-testid="ssh-connect-dialog">
      <button data-ssh-host="Open"><span class="truncate" title="Open">Open</span><span>Connected</span></button>
      <span data-testid="ssh-config-file-name" tabindex="0">Settings</span>
      <button data-testid="ssh-connect-hidden-hosts-toggle">3 hidden hosts</button>
      <div data-testid="ssh-connect-host-group-label">SSH Config (Settings)</div>
      <div data-testid="ssh-connect-error"><span class="whitespace-pre-line">Settings</span><span class="text-foreground" id="ssh-failure"></span></div>
    </div>
    <div id="pr">
      <div class="text-compact gap-1.5"><a href="https://github.com/example/repo/pull/7"><span>Settings</span></a>
        <span class="text-compact"><span class="z-10">Open</span></span></div>
      <div class="text-compact font-medium text-foreground">Connect GitHub</div>
      <div class="line-clamp-4 whitespace-pre-wrap">Settings</div>
      <div class="grid-cols-[auto_1fr]"><span>Branch</span><span class="break-words min-w-0">Open</span></div>
      <button data-testid="github-hover-connect-plugin">Connect GitHub</button>
    </div>
    <span id="open">Open</span>
    <span data-testid="find-bar-match-count">2 of 4</span>
    <span id="turn-count">2 of 4</span>`);
  const read = selector => document.querySelector(selector).textContent;
  assert.equal(read('[data-ssh-host] .truncate'), 'Open');
  assert.equal(document.querySelector('[data-ssh-host] .truncate').title, 'Open');
  assert.equal(read('[data-ssh-host] span:last-child'), '已连接');
  assert.equal(read('[data-testid="ssh-config-file-name"]'), 'Settings');
  assert.equal(read('[data-testid="ssh-connect-hidden-hosts-toggle"]'), '3 台隐藏主机');
  assert.equal(read('[data-testid="ssh-connect-host-group-label"]'), 'SSH 配置（Settings）');
  assert.equal(read('.whitespace-pre-line'), 'Settings');
  const failure = document.querySelector('#ssh-failure');
  failure.append(document.createTextNode("Couldn't connect to "), document.createTextNode('Open'));
  translate(failure);
  assert.equal(failure.textContent, '无法连接到 Open');
  assert.equal(read('#pr a'), 'Settings');
  assert.equal(read('#pr .z-10'), '开放');
  assert.equal(read('#pr .font-medium'), 'Connect GitHub');
  assert.equal(read('#pr .line-clamp-4'), 'Settings');
  assert.equal(read('#pr .break-words'), 'Open');
  assert.equal(read('#pr button'), '连接 GitHub');
  assert.equal(read('#open'), '打开');
  assert.equal(read('[data-testid="find-bar-match-count"]'), '第 2 项，共 4 项');
  assert.equal(read('#turn-count'), '第 2 轮（共 4 轮）');
});

test('2.33 SSH project picker localizes only the submenu trigger and search placeholder', async t => {
  const { document } = await fixture(t, `<div role="menu">
    <div role="menuitem" data-testid="project-selector-ssh-host-trigger">
      <span class="flex"><span class="truncate">SSH Host</span></span>
    </div>
    <div role="menuitem"><span id="project-name">SSH Host</span></div>
  </div>
  <div role="menu">
    <div data-testid="project-selector-ssh-host-search">
      <input placeholder="Search Hosts…" value="SSH Host">
    </div>
    <div data-testid="ssh-host-project-item" data-ssh-host="SSH Host" data-ssh-config-file="Search Hosts…">
      <span class="truncate" title="SSH Host">SSH Host</span>
      <span class="truncate" title="Search Hosts…">Search Hosts…</span>
    </div>
    <input id="other-search" placeholder="Search Hosts…">
  </div>`);
  const trigger = document.querySelector('[data-testid="project-selector-ssh-host-trigger"] .truncate');
  const search = document.querySelector('[data-testid="project-selector-ssh-host-search"] input');
  assert.equal(trigger.textContent, 'SSH 主机');
  assert.equal(search.placeholder, '搜索主机…');
  assert.equal(search.value, 'SSH Host');
  assert.equal(document.querySelector('#project-name').textContent, 'SSH Host');
  assert.equal(document.querySelector('#other-search').placeholder, 'Search Hosts…');
  const host = document.querySelector('[data-testid="ssh-host-project-item"]');
  assert.equal(host.getAttribute('data-ssh-host'), 'SSH Host');
  assert.equal(host.getAttribute('data-ssh-config-file'), 'Search Hosts…');
  assert.deepEqual(Array.from(host.children, el => [el.textContent, el.title]), [
    ['SSH Host', 'SSH Host'], ['Search Hosts…', 'Search Hosts…']
  ]);
});

test('2.33 side question insert action translates without changing a matching answer', async t => {
  const { document } = await fixture(t, `<div data-testid="side-question-answer">
    <div class="prose">Insert into main conversation</div>
    <button data-testid="side-question-insert-to-main" aria-label="Insert into main conversation">Insert into main conversation</button>
  </div>`);
  assert.equal(document.querySelector('.prose').textContent, 'Insert into main conversation');
  const action = document.querySelector('button');
  assert.equal(action.textContent, '插入主会话');
  assert.equal(action.getAttribute('aria-label'), '插入主会话');
});

function translationFrames() {
  const pending = [];
  const turn = () => new Promise(resolve => setImmediate(resolve));
  return {
    beforeStart(doc) {
      doc.defaultView.requestAnimationFrame = callback => pending.push(callback);
      doc.defaultView.setInterval = () => 0;
    },
    async waitForTranslation(window) {
      // 等待 MutationObserver 将变更入队后，逐帧排干调度器队列
      await turn();
      for (let i = 0; pending.length && i < 100; i++) {
        for (const callback of pending.splice(0)) callback(window.performance.now());
        await turn();
      }
      assert.equal(pending.length, 0, 'translation should finish within 100 frames');
    }
  };
}

test('2.35 browser toolbar and tab menu localize fixed text and preserve security summaries', async t => {
  const { document } = await fixture(t, `
    <button data-testid="webview-url-bar-inspect-button" title="Inspect element to comment" aria-label="Inspect element to comment"></button>
    <button data-testid="webview-url-bar-screenshot" title="Add screenshot to conversation" aria-label="Add screenshot to conversation"></button>
    <button data-testid="url-security-indicator" title="View site information" aria-label="example.test. View site information"></button>
    <div role="menu">
      <button data-testid="close-other-tabs"><span class="truncate">Close Other Tabs</span></button>
      <button data-testid="close-tabs-to-the-left"><span class="truncate">Close Tabs to the Left</span></button>
      <button data-testid="close-tabs-to-the-right"><span class="truncate">Close Tabs to the Right</span></button>
    </div>
    <p data-testid="user-input-step">Add screenshot to conversation</p>`);
  const get = id => document.querySelector('[data-testid="' + id + '"]');
  assert.equal(get('webview-url-bar-inspect-button').title, '检查元素并添加评论');
  assert.equal(get('webview-url-bar-screenshot').getAttribute('aria-label'), '将截图添加到会话');
  assert.equal(get('url-security-indicator').title, '查看网站信息');
  assert.equal(get('url-security-indicator').getAttribute('aria-label'), 'example.test。查看网站信息');
  assert.deepEqual([...document.querySelectorAll('[role="menu"] .truncate')].map(el => el.textContent),
    ['关闭其他标签页', '关闭左侧标签页', '关闭右侧标签页']);
  assert.equal(get('user-input-step').textContent, 'Add screenshot to conversation');
});

test('2.35 side question drafts translate without rewriting submitted titles or model badges', async t => {
  const { document, window } = await fixture(t, `
    <button id="draft-tab" data-tab-id="side_question__draft" title="New Side Question">
      <div class="whitespace-nowrap" title="New Side Question">New Side Question</div>
    </button>
    <button id="named-tab" data-tab-id="side_question__conversation" title="New Side Question">
      <div class="whitespace-nowrap" title="New Side Question">New Side Question</div>
    </button>
    <span id="draft-header" data-testid="side-question-tab-header-title" title="New Side Question">New Side Question</span>
    <span data-testid="side-question-tab-header-title">
      <span data-testid="side-question-tab-header-prefix">Side Question: </span>
      <span id="name" data-testid="side-question-tab-header-name">Settings</span>
    </span>
    <div data-testid="side-question-tab-empty"><span>Ask a side question without interrupting the main conversation</span></div>
    <div data-testid="model-selector-panel">
      <button class="agy-overlay-item"><span class="flex min-w-0 flex-1 items-center gap-1.5 truncate">
        <span data-testid="model-selector-effort-group">Gemini 4 Hydrogen</span>
        <span>High</span>
        <div class="bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-sm"><span id="model-tag">New</span></div>
      </span></button>
      <button data-testid="model-selector-orchestrator" data-model-label="Orchestrator">
        <span>Orchestrator</span>
        <span data-testid="model-selector-orchestrator-model">Gemini 4 Neon Extra High</span>
        <div class="bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-sm"><span id="orchestrator-badge">New</span></div>
      </button>
      <button data-testid="orchestrator-picker-default">Default (Gemini Pro)</button>
      <button data-testid="orchestrator-picker-row" data-model-label="Settings">Settings</button>
    </div>
    <button id="action">New</button>`);
  const get = id => document.getElementById(id);
  assert.equal(get('draft-tab').textContent.trim(), '新建旁路提问');
  assert.equal(get('draft-tab').title, '新建旁路提问');
  assert.equal(get('draft-header').textContent, '新建旁路提问');
  assert.equal(get('named-tab').textContent.trim(), 'New Side Question');
  assert.equal(get('named-tab').title, 'New Side Question');
  assert.equal(get('name').textContent, 'Settings');
  assert.equal(document.querySelector('[data-testid="side-question-tab-empty"] span').textContent, '发起旁路提问，不打断主会话');
  assert.equal(get('model-tag').textContent, 'New');
  assert.equal(get('orchestrator-badge').textContent, 'New');
  assert.equal(document.querySelector('[data-testid="model-selector-orchestrator-model"]').textContent, 'Gemini 4 Neon Extra High');
  assert.equal(document.querySelector('[data-testid="orchestrator-picker-default"]').textContent, '默认（Gemini Pro）');
  assert.equal(document.querySelector('[data-testid="orchestrator-picker-row"]').textContent, 'Settings');
  assert.equal(get('action').textContent, '新建');
  get('model-tag').textContent = 'New';
  await settle(window);
  assert.equal(get('model-tag').textContent, 'New');
});

test('2.35.2 active side question chrome translates with original quotes and controls', async t => {
  const pending = 'Cannot continue as a new conversation while side question is running';
  const { document, window } = await fixture(t, `
    <div role="tooltip" id="promote-tip">${pending}</div>
    <div role="tooltip" id="stop-tip">Stop Side Question</div>
    <button data-testid="side-question-tab-promote" disabled aria-label="Continue as a new conversation"></button>
    <button data-testid="side-question-tab-stop" aria-label="Stop side question"></button>
    <div data-testid="side-question-tab-conversation">
      <div data-testid="user-input-step">
        <button class="agy-user-bubble-header" data-testid="side-question-origin" title="Started during “Settings”"
          aria-label="Started during “Settings”. Show in main conversation">
          <span class="shrink-0">Started during</span>
          <span class="min-w-0 flex-1 truncate text-secondary-foreground">“Settings”</span>
          <span class="shrink-0 font-medium text-secondary-foreground">Show</span>
        </button>
        <span id="user-message">Show</span>
      </div>
      <button data-testid="tool-group-collapsible">
        <span>Running review</span><span data-testid="tool-group-elapsed" data-screenshot-volatile>4m 47s</span>
      </button>
      <li data-testid="step-plan-item" data-status="in_progress">
        <span class="min-w-0 truncate text-base" title="Settings">Settings</span><span>In progress</span>
      </li>
    </div>`);
  const button = document.querySelector('[data-testid="side-question-origin"]');
  assert.equal(document.getElementById('promote-tip').textContent, '旁路提问运行期间无法在新会话中继续');
  assert.equal(document.getElementById('stop-tip').textContent, '停止旁路提问');
  assert.equal(document.querySelector('[data-testid="side-question-tab-promote"]').disabled, true);
  assert.equal(document.querySelector('[data-testid="side-question-tab-promote"]').getAttribute('aria-label'), '在新会话中继续');
  assert.equal(document.querySelector('[data-testid="side-question-tab-stop"]').getAttribute('aria-label'), '停止旁路提问');
  assert.deepEqual([...button.children].map(el => el.textContent), ['发起于', '“Settings”', '查看']);
  assert.equal(button.title, '发起于“Settings”');
  assert.equal(button.getAttribute('aria-label'), '发起于“Settings”。在主会话中查看');
  assert.equal(document.getElementById('user-message').textContent, 'Show');
  assert.equal(document.querySelector('[data-testid="tool-group-collapsible"] > span').textContent, 'Running review');
  assert.equal(document.querySelector('[data-testid="tool-group-elapsed"]').textContent, '4 分钟 47 秒');
  const step = document.querySelector('[data-testid="step-plan-item"]');
  assert.equal(step.dataset.status, 'in_progress');
  assert.equal(step.firstElementChild.textContent, 'Settings');
  assert.equal(step.firstElementChild.title, 'Settings');
  assert.equal(step.lastElementChild.textContent, '进行中');
  button.title = 'Started from the subagent conversation';
  button.setAttribute('aria-label', 'Started from the subagent conversation. Show in subagent conversation');
  button.children[0].firstChild.data = 'Started from';
  button.children[1].firstChild.data = 'the subagent conversation';
  await settle(window);
  assert.deepEqual([...button.children].map(el => el.textContent), ['来源于', '子智能体会话', '查看']);
  assert.equal(button.title, '来源于子智能体会话');
  assert.equal(button.getAttribute('aria-label'), '来源于子智能体会话。在子智能体会话中查看');
});

async function fixture(t, html, options = {}) {
  const dom = new JSDOM('<!doctype html><head>' + (options.head || '') + '</head><body>' + html + '</body>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    url: options.url || ((options.pluginDescriptions || options.builtinSlash || options.modelQuota || options.appsTitle || options.uiSourceChecks) ? 'http://127.0.0.1:1500/' : undefined)
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  if (!options.waitForTranslation && !options.waitForInitialTranslation) trackFrames(window);
  const data = { ...dictionary };
  if (options.pluginDescriptions) data.officialPluginDescriptions = officialPluginDescriptions;
  if (options.builtinSlash) data.builtinSlashDescriptions = builtinSlashDescriptions;
  if (options.appsTitle) data.appsTitle = googleCloudAppsTitle;
  window.__AGY_I18N_DATA__ = data;
  options.beforeStart?.(window.document, window);
  if (options.pluginDescriptions) window.eval(`(${installOfficialPluginDescriptionSourceCheck})(${JSON.stringify(officialPluginDescriptions)})`);
  if (options.builtinSlash) window.eval(`(${installBuiltinSlashDescriptionSourceCheck})(${JSON.stringify(builtinSlashDescriptions)})`);
  if (options.modelQuota) window.eval(`(${installModelQuotaSourceCheck})();`);
  if (options.uiSourceChecks) window.eval(`(${installUiSourceChecks})(${Boolean(options.webview)});`);
  window.eval(runtime);
  await (options.waitForTranslation || options.waitForInitialTranslation || settle)(window);
  return { window, document: window.document, translate: window.__AGY_TRANSLATE_EL__ };
}

test('2.41.2 Google Cloud Apps navigation, route title, iframe title and tooltip localize and restore cleanly', async t => {
  const appsPath = '/view/sidecar%2Fgoogle-cloud%2Fdashboard%3A%2F';
  const { document, window } = await fixture(t, `
    <div data-testid="plugin-sidebar-sortable-item">
      <a data-testid="plugin-sidebar-item" data-sidecar-id="google-cloud/dashboard" data-entry-key="google-cloud/dashboard:/"
         title="Apps" href="${appsPath}" aria-describedby="tip"><span>Apps</span></a>
      <button data-testid="plugin-sidebar-more-button" aria-label="More options for Apps"></button>
    </div>
    <div id="other" data-testid="plugin-sidebar-sortable-item">
      <a data-testid="plugin-sidebar-item" data-sidecar-id="third-party/apps" data-entry-key="third-party/apps:/"
         title="Apps" href="/view/other" aria-describedby="otherTip"><span>Apps</span></a>
      <button data-testid="plugin-sidebar-more-button" aria-label="More options for Apps"></button>
    </div>
    <div id="tip" role="tooltip">Apps</div>
    <div id="otherTip" role="tooltip">Apps</div>
    <div data-testid="plugin-view-title-bar"><span data-testid="plugin-view-title-bar-title">Apps</span></div>
    <div data-testid="sidecar-iframe-slot" data-sidecar-id="google-cloud/dashboard">
      <iframe data-testid="sidecar-iframe" data-sidecar-loopback="true" title="Apps"></iframe>
    </div>
    <div id="chat" data-markdown-root="true"><a href="${appsPath}">Apps</a></div>
    <div id="user" data-testid="user-input-step">Apps</div>`, {
    appsTitle: true,
    head: '<title>Apps - Antigravity</title>',
    url: 'http://127.0.0.1:1500' + appsPath
  });
  const find = s => document.querySelector(s);
  const header = find('[data-testid="plugin-view-title-bar-title"]');
  assert.equal(find('a span').textContent, '应用');
  assert.equal(find('a').title, '应用');
  assert.equal(find('a').getAttribute('href'), appsPath);
  assert.equal(find('button').getAttribute('aria-label'), '应用的更多选项');
  assert.equal(find('#tip').textContent, '应用');
  assert.equal(header.textContent, '应用');
  assert.equal(document.title, '应用 - Antigravity');
  assert.equal(find('iframe').title, '应用');
  for (const selector of ['#other a', '#chat a', '#otherTip', '#user']) assert.equal(find(selector).textContent, 'Apps');
  assert.equal(find('#other button').getAttribute('aria-label'), 'More options for Apps');

  find('a').href = 'https://example.org' + appsPath;
  find('iframe').dataset.sidecarLoopback = 'false';
  await settle(window);
  assert.equal(find('a').textContent, 'Apps');
  assert.equal(find('#tip').textContent, 'Apps');
  assert.equal(find('iframe').title, 'Apps');

  find('a').href = appsPath;
  find('iframe').dataset.sidecarLoopback = 'true';
  await settle(window);
  assert.equal(find('a').textContent, '应用');
  assert.equal(find('#tip').textContent, '应用');
  assert.equal(find('iframe').title, '应用');

  window.history.pushState({}, '', '/view/other');
  find('a').setAttribute('data-sidecar-id', 'third-party/dashboard');
  await settle(window);
  assert.equal(header.textContent, 'Apps');
  assert.equal(document.title, 'Apps - Antigravity');
  assert.equal(find('a').textContent, 'Apps');
  assert.equal(find('a').title, 'Apps');
  assert.equal(find('button').getAttribute('aria-label'), 'More options for Apps');
  assert.equal(find('#tip').textContent, 'Apps');
});

test('2.41.2 Apps labels stay English on non-Hub forwarded origins', async t => {
  const appsPath = '/view/sidecar%2Fgoogle-cloud%2Fdashboard%3A%2F';
  const { document } = await fixture(t, `
    <div data-testid="plugin-sidebar-sortable-item">
      <a data-testid="plugin-sidebar-item" data-sidecar-id="google-cloud/dashboard" data-entry-key="google-cloud/dashboard:/"
         title="Apps" href="${appsPath}"><span>Apps</span></a>
    </div>
    <div data-testid="plugin-view-title-bar"><span data-testid="plugin-view-title-bar-title">Apps</span></div>`, {
    appsTitle: true,
    url: 'https://forwarded.example.org' + appsPath
  });
  assert.equal(document.querySelector('a').title, 'Apps');
  assert.ok(Array.from(document.querySelectorAll('span')).every(el => el.textContent === 'Apps'));
});

test('2.41.2 sidebar translates only local machine subtitles, even with identical project and device names', async t => {
  const row = (id, project = '') => `<div data-testid="conversation-row-sidebar" data-cascade-id="${id}" data-subtext="This computer">
    <span class="truncate text-left">This computer</span>
    <span class="flex text-muted-foreground select-none text-left text-sm">${project}<span class="flex-1 min-w-0 truncate">${project ? '· ' : ''}This computer</span></span>
    </div>`;
  const { document, window } = await fixture(t, row('local1') + row('local2', '<span class="min-w-0 truncate">This computer</span>') +
    row('remote') + row('unverified') + row('unrelated') + '<div data-markdown-root>' + row('markdown') + '</div>', {
    appsTitle: true,
    uiSourceChecks: true,
    url: 'http://127.0.0.1:1500/',
    beforeStart(doc) {
      for (const el of doc.querySelectorAll('[data-cascade-id]')) {
        const id = el.dataset.cascadeId;
        if (id === 'unverified') continue;
        const root = { tag: 3, stateNode: {} };
        root.stateNode.current = root;
        const location = id === 'remote' ? 'office' : 'local';
        const state = { _argsCache: [{}, () => {}, id === 'unrelated' ? 'other' : id, location],
          _resultCache: { isSet: true, value: { id: location, kind: 'machine' } } };
        el.__reactFiber$fixture = { stateNode: el, return: { memoizedProps: { cascadeId: id },
          memoizedState: { memoizedState: [state] }, return: root } };
      }
    }
  });
  const rows = Array.from(document.querySelectorAll('[data-cascade-id]'));
  const labels = () => rows.map(el => el.querySelector('.flex-1').textContent);
  assert.deepEqual(labels(), ['此电脑', '· 此电脑', 'This computer', 'This computer', 'This computer', 'This computer']);
  assert.ok(rows.every(el => el.firstElementChild.textContent === 'This computer'));
  assert.equal(rows[1].querySelector('span.min-w-0:not(.flex-1)').textContent, 'This computer');
  rows[0].setAttribute('data-cascade-id', 'remote');
  await settle(window);
  assert.equal(labels()[0], 'This computer');
});

test('builtin slash command descriptions follow verified SYSTEM provenance, protect dir=rtl paths and custom skills, and retranslate across search highlight splits', async t => {
  function attachOptionFiber(descEl, itemObj, rootState) {
    const state = rootState || { current: null };
    const root = { tag: 3, stateNode: state };
    if (!state.current) state.current = root;
    const rowFiber = { memoizedProps: { item: itemObj }, return: root };
    const fiber = { stateNode: descEl, return: rowFiber };
    descEl.__reactFiber$fixture = fiber;
    return { rowFiber, root, rootState: state, fiber };
  }
  const makeSystemSlash = (name, text) => ({
    item: { scopeItem: { case: 'slashCommand', value: { info: { name, type: 1 } } } },
    getRenderInfo: () => ({ description: { text } })
  });
  const makeRecipeSkill = (name, text) => ({
    item: { scopeItem: { case: 'recipe', value: { title: name, description: text } } },
    getRenderInfo: () => ({ description: { text } })
  });
  const makePluginSkill = (name, text) => ({
    item: { scopeItem: { case: 'slashCommand', value: { info: { name, type: 2, plugin: { name: 'third-party' } } } } },
    getRenderInfo: () => ({ description: { text } })
  });

  const planSrc = 'Plan carefully before executing a task.';
  const boostSrc = 'Invoke the Boost multi-agent orchestrator for complex tasks.';
  let planAttached;
  let boostAttached;
  let planRowFiber;
  let boostRowFiber;
  const { document, window, translate } = await fixture(t, `
    <div role="listbox" data-mention-menu="">
      <div role="option" id="opt-plan" aria-label="${planSrc}">
        <span data-testid="menu-option-label" aria-label="plan" title="plan">plan</span>
        <span data-testid="menu-option-description" dir="auto" aria-label="${planSrc}">${planSrc}</span>
      </div>
      <div role="option" id="opt-boost">
        <span data-testid="menu-option-label">boost</span>
        <span data-testid="menu-option-description" dir="auto">${boostSrc}</span>
      </div>
      <div role="option" id="opt-boost-code">
        <span data-testid="menu-option-label">boost</span>
        <span data-testid="menu-option-description" dir="auto"><code>Invoke the </code><span class="hl">Boost</span><span> multi-agent orchestrator for complex tasks.</span></span>
      </div>
      <div role="option" id="opt-custom">
        <span data-testid="menu-option-label">my-skill</span>
        <span data-testid="menu-option-description" dir="auto">${planSrc}</span>
      </div>
      <div role="option" id="opt-custom-dict-word" aria-label="Settings" title="Settings">
        <span data-testid="menu-option-label" aria-label="Settings" title="Settings">Settings</span>
        <span data-testid="menu-option-description" dir="auto" aria-label="Settings" title="Settings"><span aria-label="Settings">Settings</span></span>
      </div>
      <div role="option" id="opt-plugin">
        <span data-testid="menu-option-label">plan</span>
        <span data-testid="menu-option-description" dir="auto">${planSrc}</span>
      </div>
      <div role="option" id="opt-rtl-path">
        <span data-testid="menu-option-label">Before</span>
        <span data-testid="menu-option-description" dir="rtl" aria-label="Before">Before</span>
      </div>
    </div>`, {
    builtinSlash: true,
    beforeStart(doc) {
      planAttached = attachOptionFiber(doc.querySelector('#opt-plan [data-testid="menu-option-description"]'), makeSystemSlash('plan', planSrc));
      planRowFiber = planAttached.rowFiber;
      boostAttached = attachOptionFiber(doc.querySelector('#opt-boost [data-testid="menu-option-description"]'), makeSystemSlash('boost', boostSrc));
      boostRowFiber = boostAttached.rowFiber;
      attachOptionFiber(doc.querySelector('#opt-boost-code [data-testid="menu-option-description"]'), makeSystemSlash('boost', boostSrc));
      attachOptionFiber(doc.querySelector('#opt-custom [data-testid="menu-option-description"]'), makeRecipeSkill('my-skill', planSrc));
      attachOptionFiber(doc.querySelector('#opt-custom-dict-word [data-testid="menu-option-description"]'), makeRecipeSkill('Settings', 'Settings'));
      attachOptionFiber(doc.querySelector('#opt-plugin [data-testid="menu-option-description"]'), makePluginSkill('plan', planSrc));
      attachOptionFiber(doc.querySelector('#opt-rtl-path [data-testid="menu-option-description"]'), makeRecipeSkill('Before', 'Before'));
    }
  });

  const planOpt = document.getElementById('opt-plan');
  const planDesc = document.querySelector('#opt-plan [data-testid="menu-option-description"]');
  const boostDesc = document.querySelector('#opt-boost [data-testid="menu-option-description"]');
  const boostCodeDesc = document.querySelector('#opt-boost-code [data-testid="menu-option-description"]');
  const customDesc = document.querySelector('#opt-custom [data-testid="menu-option-description"]');
  const customDictOpt = document.getElementById('opt-custom-dict-word');
  const customDictLabel = customDictOpt.querySelector('[data-testid="menu-option-label"]');
  const customDictDesc = customDictOpt.querySelector('[data-testid="menu-option-description"]');
  const pluginDesc = document.querySelector('#opt-plugin [data-testid="menu-option-description"]');
  const rtlDesc = document.querySelector('#opt-rtl-path [data-testid="menu-option-description"]');

  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  assert.equal(planDesc.getAttribute('aria-label'), '在执行任务前仔细制定计划。');
  assert.equal(planOpt.getAttribute('aria-label'), '在执行任务前仔细制定计划。');
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(boostCodeDesc.querySelector('code').textContent, 'Invoke the ');
  assert.equal(boostCodeDesc.textContent, boostSrc);
  assert.equal(customDesc.textContent, planSrc);
  // 用户技能名称、说明与所属选项行上的通用词典词 "Settings"（文本及 aria-label/title）全部按来源受保护
  assert.equal(customDictLabel.textContent, 'Settings');
  assert.equal(customDictLabel.getAttribute('aria-label'), 'Settings');
  assert.equal(customDictLabel.getAttribute('title'), 'Settings');
  assert.equal(customDictDesc.textContent, 'Settings');
  assert.equal(customDictDesc.getAttribute('aria-label'), 'Settings');
  assert.equal(customDictDesc.getAttribute('title'), 'Settings');
  assert.equal(customDictDesc.querySelector('span').getAttribute('aria-label'), 'Settings');
  assert.equal(customDictOpt.getAttribute('aria-label'), 'Settings');
  assert.equal(customDictOpt.getAttribute('title'), 'Settings');
  assert.equal(pluginDesc.textContent, planSrc);
  assert.equal(rtlDesc.textContent, 'Before');
  assert.equal(rtlDesc.getAttribute('aria-label'), 'Before');

  // 1. 输入搜索词：英文关键词无法在译文中直接对应（如 task）时，在首节点渲染完整中文并置空后续碎片，不退回英文；可精确保留英文关键词（如 Boost）时重排译文
  planDesc.innerHTML = '<span>Plan carefully before executing a </span><span class="hl">task</span><span>.</span>';
  boostDesc.innerHTML = '<span>Invoke the </span><span class="hl">Boost</span><span> multi-agent orchestrator for complex tasks.</span>';
  await settle(window);
  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  assert.equal(planDesc.firstElementChild.textContent, '在执行任务前仔细制定计划。');
  assert.equal(planDesc.querySelector('span.hl').textContent, '');
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(boostDesc.querySelector('span.hl').textContent, 'Boost');

  // 2. 三个高亮片段已译为中文后，仅更新前缀节点 title 属性，整行仍保持一致中文（不出现前缀回退英文的半句译文）
  boostDesc.firstElementChild.title = 'prefix-updated';
  await settle(window);
  assert.equal(boostDesc.firstElementChild.textContent, '调用 ');
  assert.equal(boostDesc.querySelector('span.hl').textContent, 'Boost');
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');

  // 3. DOM 与标签均不变，仅将来源从内置切换为用户条目时，局部文本重扫或属性变更均按整行还原为英文，切回内置后重新应用中文
  boostRowFiber.memoizedProps.item = makeRecipeSkill('boost', boostSrc);
  translate(boostDesc.querySelector('span.hl').firstChild);
  assert.equal(boostDesc.firstElementChild.textContent, 'Invoke the ');
  assert.equal(boostDesc.textContent, boostSrc);
  boostRowFiber.memoizedProps.item = makeSystemSlash('boost', boostSrc);
  boostDesc.firstElementChild.title = 'prefix-restored';
  await settle(window);
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');

  // 4. 已翻译的三段说明若动态插入 <code> 保护边界，整行还原且绝不改动 <code> 内文本
  const codePrefix = document.createElement('code');
  codePrefix.textContent = 'Invoke the ';
  boostDesc.replaceChild(codePrefix, boostDesc.firstElementChild);
  await settle(window);
  assert.equal(boostDesc.querySelector('code').textContent, 'Invoke the ');
  assert.equal(boostDesc.textContent, boostSrc);

  // 5. 清空搜索词恢复单文本节点，译文继续保持正常
  planDesc.textContent = planSrc;
  boostDesc.textContent = boostSrc;
  await settle(window);
  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');

  // 6. 单独切换 dir="rtl"（保留原说明节点及内容不变）时，立即恢复原文；切回 dir="auto" 后重新翻译
  planDesc.setAttribute('dir', 'rtl');
  await settle(window);
  assert.equal(planDesc.textContent, planSrc);
  assert.equal(planDesc.getAttribute('aria-label'), planSrc);
  assert.equal(planOpt.getAttribute('aria-label'), planSrc);
  planDesc.setAttribute('dir', 'auto');
  await settle(window);
  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  assert.equal(planDesc.getAttribute('aria-label'), '在执行任务前仔细制定计划。');
  assert.equal(planOpt.getAttribute('aria-label'), '在执行任务前仔细制定计划。');

  // 7. DOM 与标题均不变，仅在 React 提交中（0 DOM 变更、无任何手动扫描）切换 FiberRoot.current 到用户技能树，译文与 aria-label 立即完整还原；
  // 切回内置 FiberRoot.current 后同样在 0 DOM 变更下恢复译文与 aria-label。
  const planDescTextNode = planDesc.firstChild;
  const userPlanRoot = { tag: 3, stateNode: planAttached.rootState };
  const userPlanRowFiber = { memoizedProps: { item: makeRecipeSkill('plan', planSrc) }, return: userPlanRoot };
  const userPlanFiber = { stateNode: planDesc, return: userPlanRowFiber, alternate: planAttached.fiber };
  planAttached.fiber.alternate = userPlanFiber;
  planAttached.rootState.current = userPlanRoot;
  assert.equal(planDesc.firstChild, planDescTextNode);
  assert.equal(planDesc.textContent, planSrc);
  assert.equal(planDesc.getAttribute('aria-label'), planSrc);
  assert.equal(planOpt.getAttribute('aria-label'), planSrc);

  // 切回内置 FiberRoot，然后不触发任何 DOM 变化、也不调 translate()，仅更新 memoizedProps.item 并等待 settle：仍立刻还原为原文
  planAttached.rootState.current = planAttached.root;
  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  assert.equal(planDesc.getAttribute('aria-label'), '在执行任务前仔细制定计划。');
  planRowFiber.memoizedProps.item = makeRecipeSkill('plan', planSrc);
  await settle(window);
  assert.equal(planDesc.firstChild, planDescTextNode);
  assert.equal(planDesc.textContent, planSrc);
  assert.equal(planDesc.getAttribute('aria-label'), planSrc);
  assert.equal(planOpt.getAttribute('aria-label'), planSrc);

  // 8. 原地改深层 scopeItem.case（无 DOM 变化、无 item 引用更换、无手动扫描）并等待 settle：仍立刻还原原文；
  // 动态修改自定义技能名称与说明上的 aria-label 为词典词 "Settings" 时也保持受保护原文
  planRowFiber.memoizedProps.item = makeSystemSlash('plan', planSrc);
  await settle(window);
  assert.equal(planDesc.textContent, '在执行任务前仔细制定计划。');
  planRowFiber.memoizedProps.item.item.scopeItem = { case: 'recipe', value: { title: 'plan', description: planSrc } };
  await settle(window);
  assert.equal(planDesc.textContent, planSrc);
  assert.equal(planDesc.getAttribute('aria-label'), planSrc);
  customDictLabel.setAttribute('aria-label', 'Settings');
  customDictDesc.setAttribute('aria-label', 'Settings');
  customDictOpt.setAttribute('aria-label', 'Settings');
  await settle(window);
  assert.equal(customDictLabel.getAttribute('aria-label'), 'Settings');
  assert.equal(customDictDesc.getAttribute('aria-label'), 'Settings');
  assert.equal(customDictOpt.getAttribute('aria-label'), 'Settings');
  assert.equal(rtlDesc.textContent, 'Before');
});

test('protected builtin slash description roots preserve direct text and aria-label while sibling builtin rows still translate', async t => {
  function attachOptionFiber(descEl, itemObj) {
    const rootState = { current: null };
    const root = { tag: 3, stateNode: rootState };
    rootState.current = root;
    const rowFiber = { memoizedProps: { item: itemObj }, return: root };
    descEl.__reactFiber$fixture = { stateNode: descEl, return: rowFiber };
  }
  const makeSystemSlash = (name, text) => ({
    item: { scopeItem: { case: 'slashCommand', value: { info: { name, type: 1 } } } },
    getRenderInfo: () => ({ description: { text } })
  });

  const planSrc = 'Plan carefully before executing a task.';
  const boostSrc = 'Invoke the Boost multi-agent orchestrator for complex tasks.';
  const { document, window } = await fixture(t, `
    <div role="listbox" data-mention-menu="">
      <div role="option" id="opt-plan-code-root" aria-label="${planSrc}">
        <span data-testid="menu-option-label">plan</span>
        <code data-testid="menu-option-description" dir="auto" aria-label="${planSrc}">${planSrc}</code>
      </div>
      <div role="option" id="opt-plan-code-nested" aria-label="${planSrc}">
        <span data-testid="menu-option-label">plan</span>
        <code data-testid="menu-option-description" dir="auto" aria-label="${planSrc}"><span>${planSrc}</span></code>
      </div>
      <div role="option" id="opt-plan-editable-root" aria-label="${planSrc}">
        <span data-testid="menu-option-label">plan</span>
        <div data-testid="menu-option-description" contenteditable="true" dir="auto" aria-label="${planSrc}">${planSrc}</div>
      </div>
      <div role="option" id="opt-plan-skip-root" aria-label="${planSrc}">
        <span data-testid="menu-option-label">plan</span>
        <span data-testid="menu-option-description" data-ag-localization-skip="" dir="auto" aria-label="${planSrc}">${planSrc}</span>
      </div>
      <div role="option" id="opt-boost-normal" aria-label="${boostSrc}">
        <span data-testid="menu-option-label">boost</span>
        <span data-testid="menu-option-description" dir="auto" aria-label="${boostSrc}">${boostSrc}</span>
      </div>
    </div>`, {
    builtinSlash: true,
    beforeStart(doc) {
      for (const id of ['opt-plan-code-root', 'opt-plan-code-nested', 'opt-plan-editable-root', 'opt-plan-skip-root']) {
        attachOptionFiber(doc.querySelector(`#${id} [data-testid="menu-option-description"]`), makeSystemSlash('plan', planSrc));
      }
      attachOptionFiber(doc.querySelector('#opt-boost-normal [data-testid="menu-option-description"]'), makeSystemSlash('boost', boostSrc));
    }
  });

  for (const id of ['opt-plan-code-root', 'opt-plan-code-nested', 'opt-plan-editable-root', 'opt-plan-skip-root']) {
    const opt = document.getElementById(id);
    const desc = opt.querySelector('[data-testid="menu-option-description"]');
    assert.equal(desc.textContent, planSrc, `${id} should keep English description text`);
    assert.equal(desc.getAttribute('aria-label'), planSrc, `${id} should keep English description aria-label`);
    assert.equal(opt.getAttribute('aria-label'), planSrc, `${id} should keep English option aria-label`);
  }

  const boostOpt = document.getElementById('opt-boost-normal');
  const boostDesc = boostOpt.querySelector('[data-testid="menu-option-description"]');
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(boostDesc.getAttribute('aria-label'), '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(boostOpt.getAttribute('aria-label'), '调用 Boost 多智能体编排器处理复杂任务。');

  // 动态给普通内置说明根节点加上/移除显式跳过标记与 contenteditable，仍能即时还原原文并可恢复翻译
  boostDesc.setAttribute('data-ag-localization-skip', '');
  await settle(window);
  assert.equal(boostDesc.textContent, boostSrc);
  assert.equal(boostDesc.getAttribute('aria-label'), boostSrc);
  assert.equal(boostOpt.getAttribute('aria-label'), boostSrc);

  boostDesc.removeAttribute('data-ag-localization-skip');
  await settle(window);
  assert.equal(boostDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(boostDesc.getAttribute('aria-label'), '调用 Boost 多智能体编排器处理复杂任务。');

  boostDesc.setAttribute('contenteditable', 'true');
  await settle(window);
  assert.equal(boostDesc.textContent, boostSrc);
  assert.equal(boostDesc.getAttribute('aria-label'), boostSrc);
});

test('complete shortcut rows translate descriptions and toggle labels while authored copies stay intact', async t => {
  const { document } = await fixture(t, `
    <section><h3>Submit Prompt (Alternate to Enter)</h3>
      <p>Enter always submits. This adds a second shortcut.</p>
      <button title="Pin / Unpin Conversation">Pin / Unpin Conversation</button></section>
    <div data-testid="user-input-step">Enter always submits. This adds a second shortcut.</div>
    <div data-testid="workspace-customizations-view"><span class="font-medium truncate" data-tooltip-id="skill">Pin / Unpin Conversation</span></div>`);
  assert.equal(document.querySelector('section p').textContent, 'Enter 始终用于提交。此处可添加第二个提交快捷键。');
  assert.equal(document.querySelector('section button').textContent, '置顶 / 取消置顶会话');
  assert.equal(document.querySelector('section button').title, '置顶 / 取消置顶会话');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Enter always submits. This adds a second shortcut.');
  assert.equal(document.querySelector('[data-tooltip-id="skill"]').textContent, 'Pin / Unpin Conversation');
});

test('terminal select-all shortcut translates its label and accessibility text while preserving the chord', async t => {
  const { document } = await fixture(t, `
    <div data-testid="shortcut-row-terminalSelectAll">
      <span>Terminal: Select All</span>
      <button aria-label="Shortcut Ctrl+Shift+A for Terminal: Select All">Ctrl+Shift+A</button>
      <button aria-label="Remove shortcut Ctrl+Shift+A for Terminal: Select All"></button>
      <button aria-label="Add shortcut for Terminal: Select All"></button>
      <button aria-label="Reset Terminal: Select All to default"></button>
    </div>
    <div title="Managed by application menu"></div>
    <button id="unrelated-reset" aria-label="Reset Terminal: Select All to default"></button>
    <div data-testid="user-input-step">Terminal: Select All</div>`);
  const row = document.querySelector('[data-testid="shortcut-row-terminalSelectAll"]');
  assert.equal(row.querySelector('span').textContent, '终端：全选');
  const buttons = [...row.querySelectorAll('button')];
  assert.equal(buttons[0].textContent, 'Ctrl+Shift+A');
  assert.deepEqual(buttons.map(button => button.getAttribute('aria-label')), [
    '终端：全选的快捷键：Ctrl+Shift+A', '移除终端：全选的快捷键：Ctrl+Shift+A',
    '为终端：全选添加快捷键', '将终端：全选恢复为默认设置'
  ]);
  assert.equal(document.querySelector('[title]').title, '由应用菜单管理');
  assert.equal(document.querySelector('#unrelated-reset').getAttribute('aria-label'), 'Reset Terminal: Select All to default');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Terminal: Select All');
});

test('project deletion row localizes the dynamic label and counts and retains authored project and automation names', async t => {
  const { document } = await fixture(t, `
    <h3>Danger Zone</h3>
    <div>
      <div class="flex-1 flex flex-col gap-0.5">
        <div class="flex items-center gap-1.5"><span id="project-label">Delete project</span></div>
        <span class="text-sm text-muted-foreground whitespace-pre-wrap"><span>Permanently delete <strong>Settings</strong> including <strong>2 active conversations and 1 archived conversation</strong>.</span></span>
      </div>
      <div class="shrink-0"><button data-testid="delete-project-button">Delete Project</button></div>
    </div>
    <div>
      <div class="flex-1 flex flex-col gap-0.5">
        <div class="flex items-center gap-1.5"><span id="workspace-label">Delete workspace</span></div>
        <span class="text-sm text-muted-foreground whitespace-pre-wrap"><span>This workspace is managed by the <strong>Terminal: Select All</strong> automation and can only be deleted by deleting that automation.</span></span>
      </div>
      <div class="shrink-0"><button data-testid="delete-project-button" disabled>Delete Workspace</button></div>
    </div>
    <span id="outside-row">Delete project</span>`);
  assert.equal(document.querySelector('h3').textContent, '危险区域');
  assert.equal(document.querySelector('#project-label').textContent, '删除项目');
  assert.equal(document.querySelector('#workspace-label').textContent, '删除工作区');
  assert.equal(document.querySelector('#outside-row').textContent, 'Delete project');
  assert.deepEqual([...document.querySelectorAll('strong')].map(strong => strong.textContent), [
    'Settings', '2 个活跃会话和 1 个已归档会话', 'Terminal: Select All'
  ]);
});

test('side-question chrome translates without rewriting the question, answer or quoted command', async t => {
  const { document } = await fixture(t, `
    <div data-testid="side-question-panel">
      <span data-testid="side-question-question"><span class="shrink-0">Side Question:</span><span class="truncate">Settings</span></span>
      <div data-testid="side-question-answer"><span class="opacity-70 animate-pulse">Thinking...</span><div>Settings<button>Log in</button></div></div>
      <button>Side Questions</button>
    </div>
    <div class="selection-quote-popup"><button>Ask /btw</button></div>
    <div data-testid="user-input-step">Ask /btw</div>`);
  assert.equal(document.querySelector('.shrink-0').textContent, '旁路提问：');
  assert.equal(document.querySelector('.truncate').textContent, 'Settings');
  assert.equal(document.querySelector('[data-testid="side-question-answer"] > div').textContent, 'SettingsLog in');
  assert.equal(document.querySelector('.animate-pulse').textContent, '深度思考中...');
  assert.equal(document.querySelector('[data-testid="side-question-panel"] > button').textContent, '旁路提问');
  assert.equal(document.querySelector('.selection-quote-popup button').textContent, '提问 /btw');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Ask /btw');
});

test('2.35.2 work and tool summaries preserve the collapse state and quoted text', async t => {
  const { window, document } = await fixture(t, `
    <div data-testid="agent-response"><div data-step-list>
      <button data-testid="worked-for-collapsible" aria-expanded="false"><span>Worked for 1m</span></button>
      <button data-testid="tool-group-collapsible" aria-expanded="false"
        aria-label="Explored file, ran commands, edited files">
        <span title="Explored file, ran commands, edited files">Explored file, ran commands, edited files</span>
      </button>
      <div class="prose"><button><span>Worked for 1m</span></button><span>Explored file, ran commands, edited files</span></div>
    </div></div>`);
  const work = document.querySelector('[data-testid="worked-for-collapsible"]');
  const tools = document.querySelector('[data-testid="tool-group-collapsible"]');
  const summary = tools.firstElementChild;
  assert.equal(work.textContent, '已运行 1 分钟');
  assert.equal(summary.textContent, '已浏览文件、已运行命令、已编辑文件');
  assert.equal(summary.title, summary.textContent);
  assert.equal(tools.getAttribute('aria-label'), summary.textContent);
  assert.equal(work.getAttribute('aria-expanded'), 'false');
  assert.equal(tools.getAttribute('aria-expanded'), 'false');
  assert.equal(document.querySelector('.prose button').textContent, 'Worked for 1m');
  assert.equal(document.querySelector('.prose > span').textContent, 'Explored file, ran commands, edited files');
  tools.setAttribute('aria-expanded', 'true');
  tools.setAttribute('aria-label', 'Explored example.md');
  summary.textContent = summary.title = 'Explored example.md';
  await settle(window);
  assert.equal(tools.getAttribute('aria-expanded'), 'true');
  assert.equal(summary.textContent, 'Explored example.md');
  assert.equal(summary.title, summary.textContent);
  assert.equal(tools.getAttribute('aria-label'), summary.textContent);
});

test('2.35.2 browser popovers translate status, preserving host, certificate and file data', async t => {
  const { window, document, translate } = await fixture(t, `
    <button data-testid="url-security-indicator" data-security-level="secure"
      aria-label="Connection is secure. View site information"> </button>
    <div data-testid="url-security-popover">
      <span data-testid="url-security-host">Settings</span>
      <span data-testid="url-security-summary">Connection is secure</span>
      <span>Your information (for example, passwords or credit card numbers) is private when it is sent to this site.</span>
      <span id="certificate-label">Certificate is valid</span>
      <dl data-testid="url-security-certificate"><dt>Issued to</dt><dd>Settings</dd><dt>Issued by</dt><dd>Open</dd>
      <dt>Valid until</dt><dd>Unknown</dd><dt>Protocol</dt><dd>TLS 1.3</dd></dl>
      <span id="warning" class="text-secondary-foreground leading-relaxed"></span>
      <span id="failed" class="text-error">Could not clear site data for example.test.</span>
      <span id="cert-error" class="text-error">The certificate was rejected (NET::ERR_CERT_INVALID).</span>
    </div>
    <div data-testid="webview-downloads-empty">No recent downloads</div>
    <div data-testid="webview-download-item" data-download-state="interrupted">
      <button title="Settings" aria-label="Open Settings" data-testid="webview-download-open">
        <span data-testid="webview-download-filename">Settings</span></button>
      <button title="Show in folder" aria-label="Show Settings in folder" data-testid="webview-download-show-in-folder"></button>
      <span data-testid="webview-download-status">Interrupted</span>
    </div>
    <div class="prose"><span>Connection is secure</span></div>`);
  const warning = document.querySelector('#warning');
  warning.append('Clearing cookies and site data for ', 'Settings', ' may sign you out of this site.');
  translate(warning);
  const indicator = document.querySelector('[data-testid="url-security-indicator"]');
  assert.equal(indicator.getAttribute('aria-label'), '连接安全。查看网站信息');
  assert.equal(indicator.dataset.securityLevel, 'secure');
  assert.equal(document.querySelector('[data-testid="url-security-summary"]').textContent, '连接安全');
  assert.equal(document.querySelector('#certificate-label').textContent, '证书有效');
  assert.equal(document.querySelector('#cert-error').textContent, '证书已被拒绝（NET::ERR_CERT_INVALID）。');
  assert.equal(document.querySelector('[data-testid="url-security-host"]').textContent, 'Settings');
  assert.deepEqual([...document.querySelectorAll('dd')].map(el => el.textContent), ['Settings', 'Open', '未知', 'TLS 1.3']);
  assert.deepEqual([...document.querySelectorAll('dt')].map(el => el.textContent), ['颁发给', '颁发者', '有效期至', '协议']);
  assert.equal(warning.textContent, '清除 Settings 的 Cookie 和网站数据后，你可能需要重新登录该网站。');
  assert.equal(warning.childNodes[1].nodeValue, 'Settings');
  warning.childNodes[1].nodeValue = 'Local';
  await settle(window);
  assert.equal(warning.textContent, '清除 Local 的 Cookie 和网站数据后，你可能需要重新登录该网站。');
  assert.equal(document.querySelector('#failed').textContent, '无法清除 example.test 的网站数据。');
  assert.equal(document.querySelector('[data-testid="webview-downloads-empty"]').textContent, '暂无最近的下载');
  assert.equal(document.querySelector('[data-testid="webview-download-status"]').textContent, '已中断');
  assert.equal(document.querySelector('[data-testid="webview-download-item"]').dataset.downloadState, 'interrupted');
  const file = document.querySelector('[data-testid="webview-download-open"]');
  assert.equal(file.title, 'Settings');
  assert.equal(file.textContent.trim(), 'Settings');
  assert.equal(file.getAttribute('aria-label'), '打开 Settings');
  assert.equal(document.querySelector('[data-testid="webview-download-show-in-folder"]').getAttribute('aria-label'), '在文件夹中显示 Settings');
  assert.equal(document.querySelector('.prose span').textContent, 'Connection is secure');
});

test('2.35.2 user-message clock localizes without changing the same text in the message', async t => {
  const { window, document } = await fixture(t, `
    <div data-testid="user-input-step">
      <div data-testid="user-message-content"><span>31m ago</span></div>
      <div data-testid="user-message-actions" data-no-scroll-jump>
        <span id="clock" data-screenshot-volatile="true" data-tooltip-id="timestamp-1" class="whitespace-nowrap">31m ago</span>
      </div>
    </div>`);
  const clock = document.querySelector('#clock');
  const message = document.querySelector('[data-testid="user-message-content"]');
  assert.equal(clock.textContent, '31分钟前');
  assert.equal(message.textContent, '31m ago');
  clock.firstChild.nodeValue = 'about 1h ago';
  await settle(window);
  assert.equal(clock.textContent, '约 1小时前');
  message.append(clock);
  await settle(window);
  assert.equal(clock.textContent, 'about 1h ago');
});

test('relative clocks translate only UI timestamps, including updates and reparenting', async t => {
  const { window, document } = await fixture(t, `
    <div data-testid="agent-message"><div data-testid="cascade-system-message-toolbar"><span id="clock" data-screenshot-volatile="true" data-tooltip-id="time" class="text-sm whitespace-nowrap">1mo ago</span></div>
      <div class="prose"><span data-screenshot-volatile="true" data-tooltip-id="fake" class="whitespace-nowrap">1mo ago</span></div></div>
    <div data-testid="conversation-row-sidebar"><span class="tabular-nums" data-screenshot-volatile="true">2w</span></div><p>1mo ago</p>`);
  const clock = document.querySelector('#clock');
  assert.equal(clock.textContent, '1个月前');
  assert.equal(document.querySelector('.tabular-nums').textContent, '2周');
  assert.equal(document.querySelector('.prose span').textContent, '1mo ago');
  assert.equal(document.querySelector('p').textContent, '1mo ago');
  clock.textContent = 'about 2h ago';
  await settle(window);
  assert.equal(clock.textContent, '约 2小时前');
  document.querySelector('.prose').appendChild(clock);
  await settle(window);
  assert.equal(clock.textContent, 'about 2h ago');
});

test('customization route translates only its fixed home breadcrumb, never resource or project names', async t => {
  const html = `<div id="crumbs"><div><span data-testid="breadcrumb-segment">Customizations</span></div><div><span data-testid="breadcrumb-segment">Customizations</span></div></div>`;
  const ui = await fixture(t, html, { url: 'https://127.0.0.1/customizations/gdocs' });
  const crumbs = ui.document.querySelectorAll('[data-testid="breadcrumb-segment"]');
  assert.equal(crumbs[0].textContent, '自定义扩展');
  assert.equal(crumbs[1].textContent, 'Customizations');
  ui.window.history.pushState({}, '', '/conversations/example');
  ui.document.body.appendChild(ui.document.createElement('hr'));
  await settle(ui.window);
  assert.equal(crumbs[0].textContent, 'Customizations');
  const project = await fixture(t, html, { url: 'https://127.0.0.1/conversations/example' });
  for (const crumb of project.document.querySelectorAll('[data-testid="breadcrumb-segment"]')) assert.equal(crumb.textContent, 'Customizations');
});

for (const ownership of ['project', 'unassigned']) {
  test(`all reviewed UI phrases retain source as customization content in ${ownership} settings`, async t => {
    const { document, translate } = await fixture(t, '<div data-testid="workspace-customizations-view"></div><button id="action">Commands</button>');
    const sources = require('./fixtures/app-2.32.1-ui.json').ui;
    const root = document.querySelector('[data-testid="workspace-customizations-view"]');
    root.setAttribute('data-owner-fixture', ownership);
    const fragment = document.createDocumentFragment();
    const fields = [];
    for (const text of sources) {
      const field = document.createElement('span');
      field.className = 'font-medium truncate';
      field.setAttribute('data-tooltip-id', 'resource-' + fields.length);
      field.title = text;
      field.textContent = text;
      fragment.append(field);
      fields.push(field);
    }
    root.append(fragment);
    translate(root);
    fields.forEach((field, i) => {
      assert.equal(field.textContent, sources[i]);
      assert.equal(field.title, sources[i]);
    });
    assert.equal(document.querySelector('#action').textContent, '命令');
  });
}

test('App 2.32 MCP status UI translates while server names, tools and diagnostics retain source', async t => {
  const { document } = await fixture(t, `
    <span data-testid="plugin-status-indicator" aria-label="2 MCP servers failed to start"></span>
    <div data-testid="mcp-server-row">
      <span class="font-medium shrink-0 text-foreground" title="Settings">Settings</span>
      <div class="text-sm text-red-500 break-words min-w-0 flex-1">Error: <span>Settings</span></div>
      <div class="text-sm text-red-500 break-words mt-1">Settings</div>
      <button aria-pressed="true" aria-label="Settings">Settings</button>
      <span class="px-2 py-0.5 rounded-full text-[11px] leading-4 border shrink-0">Settings</span>
      <button id="fix">Fix with Agent</button><button id="restart">Restart</button>
    </div>
    <button id="outside">Settings</button>`);
  assert.equal(document.querySelector('[data-testid="plugin-status-indicator"]').getAttribute('aria-label'), '2 个 MCP 服务器启动失败');
  const row = document.querySelector('[data-testid="mcp-server-row"]');
  assert.equal(row.querySelector('span[title]').textContent, 'Settings');
  assert.equal(row.querySelector('span[title]').title, 'Settings');
  assert.equal(row.querySelector('div').textContent, 'Error: Settings');
  assert.equal(row.querySelector('div.mt-1').textContent, 'Settings');
  assert.equal(row.querySelector('[aria-pressed]').textContent, 'Settings');
  assert.equal(row.querySelector('[aria-pressed]').getAttribute('aria-label'), 'Settings');
  assert.equal(row.querySelector('span.rounded-full').textContent, 'Settings');
  assert.equal(document.querySelector('#fix').textContent, '使用智能体修复');
  assert.equal(document.querySelector('#restart').textContent, '重启');
  assert.equal(document.querySelector('#outside').textContent, '设置');
});

test('App 2.32 sign-in controls translate without rewriting authorization input or model names', async t => {
  const { document } = await fixture(t, `
    <div data-testid="onboarding-auth-code-panel">
      <label>Authorization code</label><input type="password" placeholder="Paste authorization code" value="Settings">
      <button>Submit code</button>
    </div>
    <button title="Jump to Previous Prompt">Submit Prompt (Alternate to Enter)</button>
    <div data-testid="model-selector-item">Gemini 4 Hydrogen</div>
    <div data-testid="user-input-step">Copy sign-in link</div>`);
  assert.equal(document.querySelector('label').textContent, '授权码');
  assert.equal(document.querySelector('input').placeholder, '粘贴授权码');
  assert.equal(document.querySelector('input').value, 'Settings');
  assert.equal(document.querySelector('button').textContent, '提交授权码');
  assert.equal(document.querySelector('button[title]').title, '跳转到上一条提示词');
  assert.equal(document.querySelector('button[title]').textContent, '提交提示词（替代 Enter）');
  assert.equal(document.querySelector('[data-testid="model-selector-item"]').textContent, 'Gemini 4 Hydrogen');
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Copy sign-in link');
});

test('sent user messages preserve dictionary matches, nested labels and attributes', async t => {
  const { document } = await fixture(t, `
    <button id="settings">Settings</button>
    <div data-testid="user-input-step" title="Settings" aria-label="New conversation">
      Settings<span title="Settings" aria-label="New conversation">New conversation</span>
    </div>`);
  const message = document.querySelector('[data-testid="user-input-step"]');
  assert.equal(document.querySelector('#settings').textContent, '设置');
  assert.equal(message.firstChild.nodeValue.trim(), 'Settings');
  assert.equal(message.querySelector('span').textContent, 'New conversation');
  for (const element of [message, message.querySelector('span')]) {
    assert.equal(element.title, 'Settings');
    assert.equal(element.getAttribute('aria-label'), 'New conversation');
  }
});

test('protected messages keep split React text fragments and their original nodes', async t => {
  const { document, translate } = await fixture(t, '<div data-testid="user-input-step"></div>');
  const message = document.querySelector('[data-testid="user-input-step"]');
  const first = document.createTextNode('New ');
  const second = document.createTextNode('conversation');
  message.append(first, second);
  translate(message);
  assert.equal(first.nodeValue, 'New ');
  assert.equal(second.nodeValue, 'conversation');
  assert.equal(message.childNodes.length, 2);
  assert.equal(message.childNodes[0], first);
  assert.equal(message.childNodes[1], second);
});

for (const messageType of ['agent-message', 'agent-response']) {
  test(`${messageType} protects plain and nested assistant text without hiding real controls`, async t => {
    const { document } = await fixture(t, `
      <div data-testid="${messageType}" title="Settings">
        New conversation
        <div id="answer"><span>Settings</span><p>New conversation</p></div>
        <button id="action" title="Settings">Settings</button>
        <div id="status" role="status"><span>Working</span></div>
        <span id="role-button" role="button">Settings</span>
      </div>`);
    const message = document.querySelector('[data-testid="' + messageType + '"]');
    assert.equal(message.firstChild.nodeValue.trim(), 'New conversation');
    assert.equal(message.title, 'Settings');
    assert.equal(document.querySelector('#answer span').textContent, 'Settings');
    assert.equal(document.querySelector('#answer p').textContent, 'New conversation');
    assert.equal(document.querySelector('#action').textContent, '设置');
    assert.equal(document.querySelector('#action').title, '设置');
    assert.equal(document.querySelector('#status').textContent, '正在运行');
    assert.equal(document.querySelector('#role-button').textContent, '设置');
  });
}

test('assistant containers never combine split authored fragments into a translated label', async t => {
  const { document, translate } = await fixture(t, '<div id="messages"></div>');
  for (const messageType of ['agent-message', 'agent-response']) {
    const message = document.createElement('div');
    message.setAttribute('data-testid', messageType);
    const first = document.createTextNode('New ');
    const second = document.createTextNode('conversation');
    message.append(first, second);
    document.querySelector('#messages').appendChild(message);
    translate(message);
    assert.equal(first.nodeValue, 'New ', messageType);
    assert.equal(second.nodeValue, 'conversation', messageType);
  }
});

for (const bodyClass of ['prose', 'markdown']) {
  test(`${bodyClass} text and embedded buttons remain authored content`, async t => {
    const { document } = await fixture(t, `
      <div data-testid="agent-message">
        <section class="${bodyClass}" title="Settings">
          <p>Settings</p><span>New conversation</span>
          <button title="Settings" aria-label="New conversation">Settings</button>
        </section>
        <button id="outside">Settings</button>
      </div>`);
    const body = document.querySelector('section');
    assert.equal(body.querySelector('p').textContent, 'Settings');
    assert.equal(body.querySelector('span').textContent, 'New conversation');
    assert.equal(body.title, 'Settings');
    assert.equal(body.querySelector('button').textContent, 'Settings');
    assert.equal(body.querySelector('button').title, 'Settings');
    assert.equal(body.querySelector('button').getAttribute('aria-label'), 'New conversation');
    assert.equal(document.querySelector('#outside').textContent, '设置');
  });
}

test('file trees and deeply nested file labels preserve text and accessibility attributes', async t => {
  const { document } = await fixture(t, `
    <div role="tree" title="Settings">
      <div role="treeitem"><div><div><span title="Settings" aria-label="New conversation">Settings</span></div></div></div>
    </div>
    <div role="treeitem" id="detached-item"><span>New conversation</span></div>
    <button id="settings">Settings</button>`);
  const tree = document.querySelector('[role="tree"]');
  assert.equal(tree.title, 'Settings');
  assert.equal(tree.querySelector('span').textContent, 'Settings');
  assert.equal(tree.querySelector('span').title, 'Settings');
  assert.equal(tree.querySelector('span').getAttribute('aria-label'), 'New conversation');
  assert.equal(document.querySelector('#detached-item').textContent, 'New conversation');
  assert.equal(document.querySelector('#settings').textContent, '设置');
});

test('file path breadcrumbs retain their file labels and attributes', async t => {
  const { document } = await fixture(t, `
    <nav aria-label="File path breadcrumbs"><span title="Settings">New conversation</span></nav>
    <button id="ui">New conversation</button>`);
  const breadcrumb = document.querySelector('nav span');
  assert.equal(breadcrumb.textContent, 'New conversation');
  assert.equal(breadcrumb.title, 'Settings');
  assert.equal(document.querySelector('#ui').textContent, '新建会话');
});

// These shapes were inspected in the Windows Antigravity App 2.29.0 DOM.
// They use dictionary matches as authored text to expose accidental rewrites.
test('App 2.29 user-message-content preserves quoted text without an outer message wrapper', async t => {
  const { document } = await fixture(t, `
    <div data-testid="user-message-content"><div data-quotable class="whitespace-pre-wrap text-sm">
      <span title="Settings">New conversation</span>
    </div></div>
    <button id="ui">Settings</button>`);
  assert.equal(document.querySelector('[data-quotable] span').textContent, 'New conversation');
  assert.equal(document.querySelector('[data-quotable] span').title, 'Settings');
  assert.equal(document.querySelector('#ui').textContent, '设置');
});

test('App 2.29 planner response text and markdown-root preserve assistant content', async t => {
  const { document } = await fixture(t, `
    <div data-testid="planner-response-text"><div data-markdown-root>
      <p><span>Settings</span></p><p><strong>New conversation</strong></p>
      <button title="Settings">Settings</button>
    </div></div>
    <div data-markdown-root><p>New conversation</p></div>
    <button id="ui">Settings</button>`);
  const response = document.querySelector('[data-testid="planner-response-text"]');
  assert.equal(response.querySelector('p span').textContent, 'Settings');
  assert.equal(response.querySelector('strong').textContent, 'New conversation');
  assert.equal(response.querySelector('button').textContent, 'Settings');
  assert.equal(response.querySelector('button').title, 'Settings');
  assert.equal(document.querySelector('body > [data-markdown-root] p').textContent, 'New conversation');
  assert.equal(document.querySelector('#ui').textContent, '设置');
});

test('App 2.29 sidebar conversation names remain unchanged while row actions translate', async t => {
  const { document } = await fixture(t, `
    <div data-testid="conversation-row-sidebar" class="agy-sidebar-row">
      <div><a class="agy-button agy-button-custom" role="button" href="#conversation" aria-label="Settings"></a></div>
      <div class="pointer-events-none"><div><span class="truncate text-sm" title="Settings">New conversation</span></div></div>
      <div><div class="agy-row-actions">
        <button data-testid="conversation-archive-button" aria-label="Settings">Settings</button>
        <button data-testid="conversation-pin-button" title="Settings">Settings</button>
      </div></div>
    </div>
    <div class="truncate" id="ordinary-label">Settings</div>`);
  const row = document.querySelector('[data-testid="conversation-row-sidebar"]');
  assert.equal(row.querySelector('a').getAttribute('aria-label'), 'Settings');
  assert.equal(row.querySelector('span.truncate').textContent, 'New conversation');
  assert.equal(row.querySelector('span.truncate').title, 'Settings');
  for (const button of row.querySelectorAll('button')) assert.equal(button.textContent, '设置');
  assert.equal(row.querySelector('[data-testid="conversation-archive-button"]').getAttribute('aria-label'), '设置');
  assert.equal(row.querySelector('[data-testid="conversation-pin-button"]').title, '设置');
  assert.equal(document.querySelector('#ordinary-label').textContent, '设置');
});

test('App 2.29 project header and breadcrumb names preserve their text', async t => {
  const { document } = await fixture(t, `
    <button data-testid="project-header" data-project-label="Settings" title="Settings">
      <div><div><div><span class="truncate text-sm">Settings</span></div></div></div>
    </button>
    <span data-testid="breadcrumb-segment"><span class="truncate inline-block" title="Settings">New conversation</span></span>
    <button id="ordinary-project-control"><span class="truncate">Settings</span></button>`);
  const header = document.querySelector('[data-testid="project-header"]');
  assert.equal(header.textContent.trim(), 'Settings');
  assert.equal(header.title, 'Settings');
  assert.equal(header.getAttribute('data-project-label'), 'Settings');
  const breadcrumb = document.querySelector('[data-testid="breadcrumb-segment"] span');
  assert.equal(breadcrumb.textContent, 'New conversation');
  assert.equal(breadcrumb.title, 'Settings');
  assert.equal(document.querySelector('#ordinary-project-control').textContent, '设置');
});

test('App 2.29 quoted file pills retain file names without blocking unrelated buttons', async t => {
  const { document } = await fixture(t, `
    <button class="inline-pill" data-uri="file:///workspace/Settings" data-quotable-inline
      title="Settings" aria-label="New conversation"><span>Settings</span></button>
    <button id="uri-only" data-uri="file:///workspace/other">Settings</button>
    <button id="quotable-only" data-quotable-inline>Settings</button>
    <button id="ordinary">Settings</button>`);
  const pill = document.querySelector('button.inline-pill');
  assert.equal(pill.textContent, 'Settings');
  assert.equal(pill.title, 'Settings');
  assert.equal(pill.getAttribute('aria-label'), 'New conversation');
  assert.equal(pill.getAttribute('data-uri'), 'file:///workspace/Settings');
  for (const id of ['uri-only', 'quotable-only', 'ordinary']) {
    assert.equal(document.querySelector('#' + id).textContent, '设置', id);
  }
});

test('the explicit localization skip marker protects its entire subtree', async t => {
  const { document } = await fixture(t, `
    <section data-ag-localization-skip title="Settings">
      <div><button title="Settings">New conversation</button></div>
    </section>
    <button id="ui">Settings</button>`);
  assert.equal(document.querySelector('section').title, 'Settings');
  assert.equal(document.querySelector('section button').textContent, 'New conversation');
  assert.equal(document.querySelector('section button').title, 'Settings');
  assert.equal(document.querySelector('#ui').textContent, '设置');
});

test('ordinary settings paragraphs and controls still translate next to protected content', async t => {
  const { document } = await fixture(t, `
    <section><h2>Settings</h2><p>Folder where files downloaded in the built-in browser are saved.</p>
      <button title="Start Voice mode" aria-label="Start Voice mode">New conversation</button></section>
    <div data-testid="user-input-step"><p>Folder where files downloaded in the built-in browser are saved.</p></div>`);
  assert.equal(document.querySelector('h2').textContent, '设置');
  assert.equal(document.querySelector('section p').textContent, '内置浏览器下载文件的保存文件夹。');
  assert.equal(document.querySelector('section button').textContent, '新建会话');
  assert.equal(document.querySelector('section button').title, '启动语音模式');
  assert.equal(document.querySelector('section button').getAttribute('aria-label'), '启动语音模式');
  assert.equal(document.querySelector('[data-testid="user-input-step"] p').textContent,
    'Folder where files downloaded in the built-in browser are saved.');
});

test('MutationObserver protects deeply added content while continuing to translate new UI', async t => {
  const { window, document } = await fixture(t, '<div id="ui"></div>');
  for (const attributes of ['data-testid="user-input-step"', 'class="prose"', 'role="treeitem"',
    'data-testid="planner-response-text"', 'data-markdown-root']) {
    const boundary = document.createElement('div');
    boundary.innerHTML = '<section ' + attributes + '><div><div><div><div><span></span></div></div></div></div></section>';
    document.body.appendChild(boundary);
    await settle(window);
    const label = document.createElement('span');
    label.title = 'Settings';
    label.textContent = 'New conversation';
    boundary.querySelector('span').appendChild(label);
    await settle(window);
    assert.equal(label.textContent, 'New conversation', attributes);
    assert.equal(label.title, 'Settings', attributes);
  }
  const button = document.createElement('button');
  button.textContent = 'Settings';
  document.querySelector('#ui').appendChild(button);
  await settle(window);
  assert.equal(button.textContent, '设置');
});

test('MutationObserver characterData updates cannot bypass a content ancestor', async t => {
  const frames = translationFrames();
  const { window, document } = await fixture(t, `
    <div data-testid="user-input-step"><div><div><div><div><span>seed</span></div></div></div></div></div>
    <button id="ui">seed</button>`, { beforeStart: frames.beforeStart });
  await frames.waitForTranslation(window);
  const messageText = document.querySelector('[data-testid="user-input-step"] span').firstChild;
  const uiText = document.querySelector('#ui').firstChild;
  messageText.nodeValue = 'New conversation';
  uiText.nodeValue = 'Settings';
  await frames.waitForTranslation(window);
  assert.equal(messageText.nodeValue, 'New conversation');
  assert.equal(uiText.nodeValue, '设置');
});

test('a previously scanned node respects its current content boundary after reparenting', async t => {
  const { window, document } = await fixture(t, `
    <div id="ui"><span id="moving">seed</span></div>
    <div data-testid="user-input-step"></div>`);
  const moving = document.querySelector('#moving');
  const text = moving.firstChild;
  document.querySelector('[data-testid="user-input-step"]').appendChild(moving);
  text.nodeValue = 'Settings';
  await settle(window);
  assert.equal(text.nodeValue, 'Settings');

  document.querySelector('#ui').appendChild(moving);
  text.nodeValue = 'New conversation';
  await settle(window);
  assert.equal(text.nodeValue, '新建会话');
});

test('plan command alerts respect protected spans while translating normal UI', async t => {
  const { document } = await fixture(t, `
    <div data-testid="plan-command-fyi-alert"><span data-ag-localization-skip>Type</span></div>
    <div data-testid="plan-command-fyi-alert"><span data-markdown-root>Type</span></div>
    <div data-testid="plan-command-fyi-alert"><span data-testid="user-message-content">Type</span></div>
    <div data-testid="plan-command-fyi-alert"><span id="normal-alert">Type</span></div>`);
  for (const selector of ['[data-ag-localization-skip]', '[data-markdown-root]', '[data-testid="user-message-content"]']) {
    const span = document.querySelector(selector);
    assert.equal(span.textContent, 'Type', selector);
  }
  assert.equal(document.querySelector('#normal-alert').textContent, '输入');
});

test('a file tree preserves item names and translates controls inside the same item', async t => {
  const { document } = await fixture(t, `
    <div role="tree"><button role="treeitem" title="Settings">
      <span>Settings</span>
    </button><div role="treeitem" aria-label="Settings">
      <span title="Settings">Settings</span>
      <button id="file-link" data-uri="file:///workspace/Settings" title="Settings">Settings</button>
      <div><button id="more" aria-label="More actions">More actions</button></div>
    </div></div>`);
  assert.equal(document.querySelector('[role="treeitem"] span').textContent, 'Settings');
  assert.equal(document.querySelector('[role="treeitem"][aria-label]').getAttribute('aria-label'), 'Settings');
  assert.equal(document.querySelector('span[title]').title, 'Settings');
  assert.equal(document.querySelector('#file-link').textContent, 'Settings');
  assert.equal(document.querySelector('#file-link').title, 'Settings');
  assert.equal(document.querySelector('#more').textContent, '更多操作');
  assert.equal(document.querySelector('#more').getAttribute('aria-label'), '更多操作');
});

test('reparenting an already translated node restores its text and attributes', async t => {
  const { window, document } = await fixture(t, `
    <div id="ui"><span id="moving" title="Settings">Settings</span></div>
    <div data-testid="user-input-step"></div>`);
  const moving = document.querySelector('#moving');
  const message = document.querySelector('[data-testid="user-input-step"]');
  assert.equal(moving.textContent, '设置');
  assert.equal(moving.title, '设置');
  message.appendChild(moving);
  await settle(window);
  assert.equal(moving.textContent, 'Settings');
  assert.equal(moving.title, 'Settings');
  document.querySelector('#ui').appendChild(moving);
  await settle(window);
  assert.equal(moving.textContent, '设置');
  assert.equal(moving.title, '设置');
});

test('a reparented fragmented label and plan hint recover their original nodes', async t => {
  const { window, document, translate } = await fixture(t, `
    <div id="split"></div>
    <div data-testid="plan-command-fyi-alert"><span id="hint">Type</span></div>
    <div data-markdown-root></div>`);
  const split = document.querySelector('#split');
  const first = document.createTextNode('New ');
  const second = document.createTextNode('conversation');
  split.append(first, second);
  translate(split);
  const hint = document.querySelector('#hint');
  const alert = hint.parentElement;
  assert.equal(split.textContent, '新建会话');
  assert.equal(hint.textContent, '输入');
  document.querySelector('[data-markdown-root]').append(split, hint);
  await settle(window);
  assert.deepEqual([...split.childNodes], [first, second]);
  assert.equal(first.nodeValue, 'New ');
  assert.equal(second.nodeValue, 'conversation');
  assert.equal(hint.textContent, 'Type');
  alert.appendChild(hint);
  window.__AGY_RUN_FULL_SCAN__();
  assert.equal(hint.textContent, '输入');
});

test('renderer writes equal to a previous translation remain authored values', async t => {
  const { window, document } = await fixture(t, `
    <span id="moving" title="Settings">Settings</span>
    <div data-testid="user-input-step"></div>`);
  const moving = document.querySelector('#moving');
  assert.equal(moving.textContent, '设置');
  assert.equal(moving.title, '设置');
  moving.firstChild.nodeValue = '设置';
  moving.title = '设置';
  document.querySelector('[data-testid="user-input-step"]').appendChild(moving);
  // A scan can run before the queued observer callback handles renderer writes.
  window.__AGY_RUN_FULL_SCAN__();
  await settle(window);
  assert.equal(moving.textContent, '设置');
  assert.equal(moving.title, '设置');
});

test('legacy message controls translate while unmarked nested authored buttons stay intact', async t => {
  const { document } = await fixture(t, `
    <div data-testid="agent-response">
      <div><button id="authored" title="Settings">Settings</button></div>
      <button id="direct">Settings</button>
      <div role="toolbar"><div><button id="toolbar">More actions</button></div></div>
    </div>`);
  assert.equal(document.querySelector('#authored').textContent, 'Settings');
  assert.equal(document.querySelector('#authored').title, 'Settings');
  assert.equal(document.querySelector('#direct').textContent, '设置');
  assert.equal(document.querySelector('#toolbar').textContent, '更多操作');
});

test('voice transcripts preserve authored text and fragments while nearby controls translate', async t => {
  const { window, document } = await fixture(t, `
    <section data-testid="live-docked" aria-label="Voice mode">
      <button data-testid="voice-call-end" aria-label="End Voice mode"></button>
      <div data-testid="live-docked-scroll">
        <div data-testid="live-user-turn"><p id="spoken">Settings</p></div>
        <div data-testid="live-agent-turn"><p id="reply" data-testid="live-lead"><span>New</span><span> </span><span>conversation</span></p></div>
      </div>
    </section>
    <ol data-testid="live-transcript">
      <li><p id="transcript" data-testid="transcript-line-text" title="Settings">Settings</p></li>
    </ol>
    <p id="status">Couldn't connect</p>`);
  assert.equal(document.querySelector('#spoken').textContent, 'Settings');
  assert.deepEqual([...document.querySelector('#reply').children].map(node => node.textContent),
    ['New', ' ', 'conversation']);
  const transcript = document.querySelector('#transcript');
  assert.equal(transcript.textContent, 'Settings');
  assert.equal(transcript.title, 'Settings');
  transcript.firstChild.nodeValue = 'New conversation';
  await settle(window);
  assert.equal(transcript.textContent, 'New conversation');
  assert.equal(document.querySelector('[data-testid="live-docked"]').getAttribute('aria-label'), '语音模式');
  assert.equal(document.querySelector('[data-testid="voice-call-end"]').getAttribute('aria-label'), '结束语音模式');
  assert.equal(document.querySelector('#status').textContent, '无法连接');
});

test('updated browser and voice notices retain hosts and actions while conversation text stays original', async t => {
  const { document } = await fixture(t, `
    <div data-testid="browser-cert-interstitial">
      <h1>Your connection is not private</h1>
      <p id="warning">Attackers might be trying to steal your information from <strong>example.com:8443</strong> (for example, passwords, messages, or credit cards).</p>
      <button id="proceed">Proceed to example.com:8443 (unsafe)</button>
    </div>
    <p id="voice">Your sign-in needs an update. <button data-testid="voice-sign-in">Sign in again</button> to use Voice.</p>
    <div data-testid="webview-device-chooser-bubble">
      <button data-testid="webview-device-chooser-option" data-device-id="unit-1"><span>Settings</span></button>
      <button data-testid="webview-device-chooser-connect">Connect</button>
    </div>
    <div data-testid="user-input-step"><div data-testid="user-message-content">Knowledge Work</div></div>
    <div data-testid="transcript-line-text">No microphone found. Connect one.</div>`);
  assert.equal(document.querySelector('#warning strong').textContent, 'example.com:8443');
  assert.match(document.querySelector('#warning').textContent, /攻击者可能试图窃取您在 .*上的信息/);
  assert.equal(document.querySelector('#proceed').textContent, '继续前往 example.com:8443（不安全）');
  assert.equal(document.querySelector('#voice button').textContent, '重新登录');
  assert.match(document.querySelector('#voice').textContent, /您的登录状态需要更新。请.*以使用语音模式。/);
  assert.equal(document.querySelector('[data-testid="webview-device-chooser-option"]').textContent, 'Settings');
  assert.equal(document.querySelector('[data-testid="webview-device-chooser-connect"]').textContent, '连接');
  assert.equal(document.querySelector('[data-testid="user-message-content"]').textContent, 'Knowledge Work');
  assert.equal(document.querySelector('[data-testid="transcript-line-text"]').textContent, 'No microphone found. Connect one.');
});

test('marketplace and browser notices translate around links without changing their targets', async t => {
  const { document } = await fixture(t, `
    <p id="browser-rule">Configure allowed and denied URLs for the browser subagent (invoked with /browser). Requires <a href="https://www.google.com/chrome/">Google Chrome</a>.</p>
    <section data-testid="customizations-marketplace">
      <h2>Business</h2>
      <button aria-label="See more in Business"><svg></svg>See 19 more</button>
      <h3>Gmail</h3><p>Search, read, draft, and send emails in Gmail.</p>
      <footer aria-label="Marketplace notice"><p>Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here: <a href="https://policies.google.com/privacy">https://policies.google.com/privacy</a></p></footer>
    </section>`);
  const rule = document.querySelector('#browser-rule');
  assert.match(rule.textContent, /通过 \/browser 调用.*需要安装 Google Chrome/);
  assert.equal(rule.querySelector('a').getAttribute('href'), 'https://www.google.com/chrome/');
  const market = document.querySelector('[data-testid="customizations-marketplace"]');
  assert.equal(market.querySelector('h2').textContent, '商务');
  assert.equal(market.querySelector('button').textContent, '再查看 19 项');
  assert.equal(market.querySelector('button').getAttribute('aria-label'), '在商务中查看更多');
  assert.equal(market.querySelector('h3').textContent, 'Gmail');
  assert.equal(market.querySelector(':scope > p').textContent, '搜索、阅读、起草和发送 Gmail 邮件。');
  const notice = market.querySelector('footer');
  assert.match(notice.textContent, /可能会与 Google 共享/);
  assert.equal(notice.querySelector('a').getAttribute('href'), 'https://policies.google.com/privacy');
});

for (const scope of ['project', 'unassigned']) {
  test(`customization metadata retains author text in ${scope} settings`, async t => {
    const { document } = await fixture(t, `
      <section id="${scope}"><div data-testid="workspace-customizations-view">
        <h3>Skills</h3><h3>Rules</h3><h3>Plugins</h3><h3>Custom Agents</h3>
        ${['skill', 'rule', 'plugin', 'agent'].map(kind => `
          <div class="group flex items-start justify-between gap-3 px-3 py-2 border-border" data-kind="${kind}">
            <div class="flex flex-col gap-0.5 min-w-0 flex-1 space-y-0">
              <div class="flex items-center gap-2">
                <span class="font-medium truncate" data-tooltip-id="${kind}-name">automation</span>
                <span class="text-blue-400">Global</span>
                <span class="text-green-400">Settings</span>
                <span class="text-purple-400">Plugin: <span>Settings</span></span>
              </div>
              <div class="text-sm text-muted-foreground line-clamp-2 mt-1" title="Code Preview">Settings<span>New conversation</span></div>
            </div>
            <button aria-label="Copy path">Copy Path</button>
          </div>`).join('')}
      </div></section>`);
    for (const row of document.querySelectorAll('[data-kind]')) {
      assert.equal(row.querySelector('[data-tooltip-id]').textContent, 'automation');
      assert.equal(row.querySelector('.line-clamp-2').textContent, 'SettingsNew conversation');
      assert.equal(row.querySelector('.line-clamp-2').title, 'Code Preview');
      assert.equal(row.querySelector('.text-green-400').textContent, 'Settings');
      assert.equal(row.querySelector('.text-purple-400').textContent, 'Plugin: Settings');
      assert.equal(row.querySelector('.text-blue-400').textContent, '全局');
      assert.equal(row.querySelector('button').textContent, '复制路径');
      assert.equal(row.querySelector('button').getAttribute('aria-label'), '复制路径');
    }
    assert.deepEqual([...document.querySelectorAll('h3')].map(el => el.textContent), ['技能库', '规则库', '插件', '自定义智能体']);
  });
}

function pluginDescriptionFiber(el, name, provenance, rootState = {}) {
  const source = el.textContent;
  const plugin = {
    $typeName: 'exa.language_server_pb.Plugin',
    name,
    description: source,
    path: '/fixture/plugins/' + name,
    isGlobal: true,
    isBuiltin: false,
    ...provenance
  };
  const root = { tag: 3, stateNode: rootState };
  if (!rootState.current) rootState.current = root;
  let parent = root;
  for (let i = 0; i < 150; i++) parent = { return: parent };
  const owner = { key: name, memoizedProps: { plugin }, return: parent };
  const row = {
    memoizedProps: { description: source, path: plugin.path, deleteTitle: 'Delete plugin' },
    return: owner
  };
  const fiber = { stateNode: el, memoizedProps: { children: source }, return: { return: { return: row } } };
  return { fiber, owner, root, rootState };
}

const docsPluginOrigin = {
  installedFrom: {
    marketplace: 'antigravity-plugins-official',
    id: 'antigravity-plugins-official/plugin/gdocs'
  }
};

test('project and unassigned settings localize verified official descriptions and preserve identical custom copy', async t => {
  const text = 'Read, draft, and edit docs.';
  const swarmText = 'Unlock the power of agent swarms.';
  const geminiText = "Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Genie 4 interactive worlds, and Gemini API CLI, including text, image, video, speech, and music generation, managed agents, and real-time multimodal streaming.";
  const row = (id, name, description) => `
    <article>
      <span class="font-medium truncate" data-tooltip-id="${id}">${name}</span>
      <div class="text-sm text-muted-foreground line-clamp-2 mt-1" data-case="${id}" title="Settings">${description}</div>
      <button>Copy Path</button>
    </article>`;
  const view = tag => `
    <section id="${tag}" data-testid="project-customizations-content">
      <div data-testid="workspace-customizations-view">
        ${row('docs', 'Google Docs', text)}
        ${row('local-docs', 'Google Docs', text)}
        ${row('other-origin', 'Google Docs', text)}
        ${row('gemini', 'Gemini API', geminiText)}
        ${row('local-gemini', 'Gemini API', geminiText)}
        ${row('swarm', 'Swarm', swarmText)}
        ${row('local-swarm', 'Swarm', swarmText)}
        ${row('edited', 'Google Docs', 'Settings')}
        ${row('guidance', 'Modern Web Guidance', 'Keep your coding agent up to date with the latest web best practices.')}
      </div>
    </section>`;
  const { document } = await fixture(t, view('project') + view('unassigned') + `
    <div data-testid="user-input-step">${view('quoted')}</div>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      for (const el of doc.querySelectorAll('[data-case]')) {
        const kind = el.getAttribute('data-case');
        const swarm = kind.endsWith('swarm');
        const gemini = kind.endsWith('gemini');
        const name = swarm ? 'swarm' : gemini ? 'gemini-api' : kind === 'guidance' ? 'modern-web-guidance-plugin' : 'gdocs';
        let provenance = {};
        if (kind === 'swarm') provenance = { isBuiltin: true };
        if (kind === 'docs' || kind === 'edited') provenance = docsPluginOrigin;
        if (kind === 'other-origin') provenance = { installedFrom: { ...docsPluginOrigin.installedFrom, id: 'antigravity-plugins-official/plugin/other' } };
        if (kind === 'gemini') provenance = { installedFrom: { ...docsPluginOrigin.installedFrom, id: 'antigravity-plugins-official/plugin/gemini-api' } };
        if (kind === 'guidance') provenance = { installedFrom: { ...docsPluginOrigin.installedFrom, id: 'antigravity-plugins-official/plugin/modern-web-guidance-plugin' } };
        el.__reactFiber$fixture = pluginDescriptionFiber(el, name, provenance).fiber;
      }
    }
  });
  for (const id of ['project', 'unassigned']) {
    const view = document.querySelector('#' + id);
    const get = kind => view.querySelector('[data-case="' + kind + '"]');
    assert.equal(get('docs').textContent, '读取、起草和编辑文档。');
    assert.equal(get('docs').title, 'Settings');
    assert.equal(get('local-docs').textContent, text);
    assert.equal(get('other-origin').textContent, text);
    assert.equal(get('gemini').textContent, officialPluginDescriptions[geminiText].translation);
    assert.equal(get('local-gemini').textContent, geminiText);
    assert.equal(get('swarm').textContent, '发挥多智能体协作的优势。');
    assert.equal(get('local-swarm').textContent, swarmText);
    assert.equal(get('edited').textContent, 'Settings');
    assert.equal(get('guidance').textContent, '让您的编码智能体紧跟最新的 Web 最佳实践。');
    assert.equal(view.querySelector('[data-tooltip-id="guidance"]').textContent, 'Modern Web Guidance');
    assert.equal(view.querySelector('[data-tooltip-id="docs"]').textContent, 'Google Docs');
    assert.equal(view.querySelector('[data-tooltip-id="gemini"]').textContent, 'Gemini API');
    assert.equal(view.querySelector('button').textContent, '复制路径');
  }
  assert.equal(document.querySelector('#quoted [data-case="docs"]').textContent, text);
});

test('reviewed partner summaries cover both catalog revisions without translating local copies', async t => {
  const plugins = ['coderabbit', 'levels-fyi', 'zapier'];
  const rows = [];
  for (const plugin of plugins) {
    const variants = Object.entries(officialPluginDescriptions).filter(([, entry]) => entry.plugin === plugin);
    assert.ok(variants.length >= 2, plugin);
    for (const [source, entry] of variants) {
      const marketplace = 'antigravity-plugins-partners';
      const installedFrom = { marketplace, id: marketplace + '/plugin/' + plugin };
      rows.push({ plugin, source, expected: entry.translation, provenance: { installedFrom } });
      rows.push({ plugin, source, expected: source, provenance: {} });
    }
  }
  const markup = rows.map((_, i) => `<article>
    <span class="font-medium truncate"></span>
    <div class="text-sm text-muted-foreground line-clamp-2 mt-1" data-row="${i}"></div>
    <button>Copy Path</button></article>`).join('');
  const { document } = await fixture(t, `<section data-testid="project-customizations-content">
    <div data-testid="workspace-customizations-view">${markup}</div></section>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      for (const el of doc.querySelectorAll('[data-row]')) {
        const { plugin, source, provenance } = rows[Number(el.dataset.row)];
        el.textContent = source;
        el.previousElementSibling.textContent = plugin;
        el.__reactFiber$fixture = pluginDescriptionFiber(el, plugin, provenance).fiber;
      }
    }
  });
  for (const el of document.querySelectorAll('[data-row]')) {
    assert.equal(el.textContent, rows[Number(el.dataset.row)].expected);
  }
});

test('2.42 shared partner copy requires one consistent regional ID, origin and full description', async t => {
  const text = 'Search patent publications and non-patent literature, check patent status, and look up patent law and standards with Solve Intelligence.';
  const translated = '使用 Solve Intelligence 检索专利公开文献和非专利文献，查询专利状态、专利法规和标准。';
  const partners = 'antigravity-plugins-partners';
  const samples = [
    ['solve-us', 'solve-us', partners, text, translated],
    ['solve-eu', 'solve-eu', partners, text, translated],
    ['solve-us', 'solve-eu', partners, text, text],
    ['solve-us', 'solve-us', 'antigravity-plugins-official', text, text],
    ['solve-eu', null, null, text, text],
    ['other', 'other', partners, text, text],
    ['solve-us', 'solve-us', partners, text + ' Extra', text + ' Extra']
  ];
  const { document } = await fixture(t, `<div data-testid="project-customizations-content">
    <div data-testid="workspace-customizations-view">${samples.map(() =>
      '<div class="text-sm text-muted-foreground line-clamp-2 mt-1"></div>').join('')}</div></div>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      doc.querySelectorAll('.line-clamp-2').forEach((el, index) => {
        const [name, id, marketplace, source] = samples[index];
        el.textContent = source;
        const installedFrom = id ? { marketplace, id: marketplace + '/plugin/' + id } : undefined;
        el.__reactFiber$fixture = pluginDescriptionFiber(el, name, { installedFrom }).fiber;
      });
    }
  });
  document.querySelectorAll('.line-clamp-2').forEach((el, i) => assert.equal(el.textContent, samples[i][4]));
});

test('official description translation follows the committed renderer and restores when moved into user content', async t => {
  const source = 'Read, draft, and edit docs.';
  let official, local;
  const { document, translate } = await fixture(t, `
    <section data-testid="project-customizations-content"><div data-testid="workspace-customizations-view">
      <div id="description" class="text-sm text-muted-foreground line-clamp-2 mt-1">${source}</div>
    </div></section>
    <div data-testid="user-input-step"></div>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      const el = doc.querySelector('#description');
      official = pluginDescriptionFiber(el, 'gdocs', docsPluginOrigin);
      local = pluginDescriptionFiber(el, 'gdocs', {}, official.rootState);
      official.fiber.alternate = local.fiber;
      local.fiber.alternate = official.fiber;
      el.__reactFiber$fixture = official.fiber;
    }
  });
  const el = document.querySelector('#description');
  assert.equal(el.textContent, '读取、起草和编辑文档。');
  official.rootState.current = local.root;
  translate(el.firstChild);
  assert.equal(el.textContent, source);
  official.rootState.current = official.root;
  translate(el);
  assert.equal(el.textContent, '读取、起草和编辑文档。');
  local.owner.return = official.root;
  translate(el);
  assert.equal(el.textContent, source);
  local.owner.return = local.root;
  translate(el);
  assert.equal(el.textContent, '读取、起草和编辑文档。');
  document.querySelector('[data-testid="user-input-step"]').append(el);
  translate(el);
  assert.equal(el.textContent, source);
});

test('2.41 desktop Hub localizes verified Drive and featured Stripe only on desktop origins', async t => {
  const drive = 'Search, upload, download, and share files.';
  const stripe = "Accept payments and grow your business. Stripe's official MCP server enables AI agents to manage customers, products, prices, payment links, invoices, subscriptions, and refunds, as well as search Stripe documentation.";
  const markup = `<div data-testid="customizations-marketplace">
    <div data-testid="customization-card" data-card-name="Google Drive">
      <div class="text-sm text-muted-foreground truncate">${drive}</div></div>
    <section data-testid="featured-carousel"><div role="tabpanel"><div>
      <p class="text-muted-foreground leading-relaxed line-clamp-3" title="${stripe}">${stripe}</p>
    </div></div></section></div>`;
  for (const [url, allowed] of [
    ['http://127.0.0.1:1500/', true], ['https://127.0.0.1:1500/', true],
    ['http://127.0.0.1.example.org:1500/', false], ['http://localhost:1500/', false],
    ['http://127.0.0.1/', false], ['ftp://127.0.0.1:1500/', false]
  ]) {
    const { document, translate } = await fixture(t, markup, {
      pluginDescriptions: true, url,
      beforeStart(doc) {
        const root = { tag: 3 };
        root.stateNode = { current: root };
        const row = doc.querySelector('.truncate');
        const marketplace = 'antigravity-plugins-official';
        const owner = { return: root, memoizedProps: {
          name: 'Google Drive', description: drive, to: '/customizations/marketplaces/$marketplace/plugins/$pluginId',
          search: { marketplace, id: marketplace + '/plugin/gdrive' }
        } };
        row.__reactFiber$fixture = { stateNode: row, memoizedProps: { children: { props: { text: drive } } },
          return: { stateNode: row.parentElement, return: owner } };
        const featured = doc.querySelector('p');
        featured.__reactFiber$fixture = { stateNode: featured, memoizedProps: { children: stripe, title: stripe },
          return: { return: { return: root, memoizedProps: { member: { description: stripe, item: {
            kind: { case: 'plugin' }, marketplace: 'antigravity-plugins-partners',
            id: 'antigravity-plugins-partners/plugin/stripe', description: stripe
          } } } } } };
      }
    });
    const row = document.querySelector('.truncate');
    const featured = document.querySelector('p');
    assert.equal(row.textContent, allowed ? '搜索、上传、下载和共享文件。' : drive, url);
    assert.equal(featured.textContent, allowed ? officialPluginDescriptions[stripe].translation : stripe, url);
    assert.equal(featured.title, featured.textContent);
    row.__reactFiber$fixture.return.return.memoizedProps.search.marketplace = 'local';
    featured.__reactFiber$fixture.return.return.memoizedProps.member.item.id = 'antigravity-plugins-partners/plugin/other';
    translate(row);
    translate(featured);
    assert.equal(row.textContent, drive);
    assert.equal(featured.textContent, stripe);
    assert.equal(featured.title, stripe);
  }
});

test('2.41 hardened boundaries: single-node quota updates, third-party suggestion conflict, editor/terminal guard, and incomplete quota fiber', async t => {
  const frames = translationFrames();
  const docsDesc = 'Read, draft, and edit docs.';
  const { document, window, translate } = await fixture(t, `
    <div data-testid="model-quota-panel">
      <div role="presentation" id="group-pct-title">80% left</div>
      <div class="grid" id="row-single-pct">
        <span id="single-pct-title" class="truncate">80% left</span>
        <span class="flex justify-end"><span id="single-pct-val" class="text-muted-foreground">80% left</span></span>
      </div>
      <div class="grid" id="row-detached-root">
        <span id="detached-title" class="truncate">Daily limit</span>
      </div>
      <div class="grid" id="row-missing-statenode">
        <span id="missing-sn-title" class="truncate">Daily limit</span>
      </div>
    </div>
    <div data-markdown-root="true">
      <div data-testid="plugin-suggestion-card" id="third-party-conflict-card">
        <div data-testid="customization-card" data-card-name="Google Docs">
          <div id="third-party-desc" class="text-sm text-muted-foreground truncate">${docsDesc}</div>
        </div>
      </div>
    </div>
    <div class="monaco-editor">
      <div data-testid="plugin-suggestion-card"><button id="monaco-add">Add</button></div>
      <span id="monaco-link" data-quotable-inline><span class="animate-spin"></span>Resolving link…</span>
    </div>
    <div class="xterm">
      <div data-testid="plugin-suggestion-card"><button id="xterm-add">Add</button></div>
      <span id="xterm-link" data-quotable-inline><span class="animate-spin"></span>Resolving link…</span>
    </div>
    <div id="move-source">
      <div data-testid="plugin-suggestion-card" id="movable-card"><button id="movable-add">Add</button></div>
      <span id="movable-link" data-quotable-inline><span class="animate-spin"></span>Resolving link…</span>
    </div>`, {
    ...frames,
    pluginDescriptions: true,
    modelQuota: true,
    beforeStart(doc) {
      const root = { tag: 3 };
      root.stateNode = { current: root };
      // 1) Detached root (top.tag !== 3)
      const detachedRow = doc.getElementById('row-detached-root');
      const detachedOwner = { memoizedProps: { bucket: { window: 'daily' }, title: 'Daily limit', detail: undefined }, return: { tag: 0 } };
      detachedRow.__reactFiber$fixture = { stateNode: detachedRow, memoizedProps: {}, return: detachedOwner };
      // 2) Missing row stateNode
      const missingSnRow = doc.getElementById('row-missing-statenode');
      const missingSnOwner = { memoizedProps: { bucket: { window: 'daily' }, title: 'Daily limit', detail: undefined }, return: root };
      missingSnRow.__reactFiber$fixture = { stateNode: null, memoizedProps: {}, return: missingSnOwner };
      // 3) Third-party suggestion card with official gdocs in ancestor installedPlugins
      const tpDesc = doc.getElementById('third-party-desc');
      const tpCard = doc.querySelector('#third-party-conflict-card [data-testid="customization-card"]');
      const ancestorWithOfficial = {
        return: root,
        memoizedProps: {
          installedPlugins: [{
            $typeName: 'exa.language_server_pb.Plugin',
            name: 'gdocs',
            displayName: 'Google Docs',
            isGlobal: true,
            isBuiltin: false,
            description: docsDesc,
            installedFrom: { marketplace: 'antigravity-plugins-official', id: 'antigravity-plugins-official/plugin/gdocs' }
          }]
        }
      };
      const tpOwner = {
        return: ancestorWithOfficial,
        memoizedProps: {
          name: 'Google Docs',
          description: docsDesc,
          to: '/customizations/marketplaces/$marketplace/plugins/$pluginId',
          search: { marketplace: 'third-party', id: 'third-party/plugin/gdocs' }
        }
      };
      tpDesc.__reactFiber$fixture = {
        stateNode: tpDesc,
        memoizedProps: { children: { props: { text: docsDesc } } },
        return: { stateNode: tpCard, return: tpOwner }
      };
    }
  });

  // Single-node quota value translates & dynamically updates, while group/row titles stay English
  assert.equal(document.getElementById('single-pct-val').textContent, '剩余 80%');
  assert.equal(document.getElementById('group-pct-title').textContent, '80% left');
  assert.equal(document.getElementById('single-pct-title').textContent, '80% left');
  document.getElementById('single-pct-val').firstChild.data = '19% left';
  await frames.waitForTranslation(window);
  assert.equal(document.getElementById('single-pct-val').textContent, '剩余 19%');

  // Incomplete quota fiber sources must stay English
  assert.equal(document.getElementById('detached-title').textContent, 'Daily limit');
  assert.equal(document.getElementById('missing-sn-title').textContent, 'Daily limit');

  // Explicit third-party suggestion card must not be overridden by ancestor official installedPlugins
  assert.equal(document.getElementById('third-party-desc').textContent, docsDesc);

  // Editor & terminal guards beat local suggestion-card / resolving-link exceptions on initial scan and reparenting
  assert.equal(document.getElementById('monaco-add').textContent, 'Add');
  assert.equal(document.getElementById('monaco-link').textContent, 'Resolving link…');
  assert.equal(document.getElementById('xterm-add').textContent, 'Add');
  assert.equal(document.getElementById('xterm-link').textContent, 'Resolving link…');
  assert.equal(document.getElementById('movable-add').textContent, '添加');
  assert.equal(document.getElementById('movable-link').textContent, '正在解析链接…');
  document.querySelector('.monaco-editor').append(document.getElementById('movable-card'));
  document.querySelector('.xterm').append(document.getElementById('movable-link'));
  translate(document.querySelector('.monaco-editor'));
  translate(document.querySelector('.xterm'));
  assert.equal(document.getElementById('movable-add').textContent, 'Add');
  assert.equal(document.getElementById('movable-link').textContent, 'Resolving link…');
});

test('marketplace, installed cards, and detail headers share the official copy and preserve local lookalikes', async t => {
  const english = 'Read, draft, and edit docs.';
  const chinese = '读取、起草和编辑文档。';
  const summary = 'Unlock the power of agent swarms.';
  const card = (id, name, text) => `
    <article data-testid="customization-card" data-card-name="${name}">
      <div class="font-medium text-foreground truncate"><a>${name}</a></div>
      <div class="text-sm text-muted-foreground truncate" id="${id}">${text}</div>
    </article>`;
  const detail = (id, name) => `
    <section data-testid="plugin-detail">
      <div>
        <h1 class="text-xl font-medium truncate">${name}</h1>
        <p id="${id}" class="text-muted-foreground leading-relaxed">${english}</p>
      </div>
      <section class="prose"><p>${english}</p></section>
    </section>`;
  const { document, translate } = await fixture(t, `
    <div data-testid="customizations-marketplace">
      ${card('market', 'Google Docs', english)}
      ${card('other-market', 'Google Docs', english)}
      ${card('skill', 'Google Docs', english)}
    </div>
    <div data-testid="customizations-installed"><div data-testid="customizations-installed-plugins">
      ${card('installed', 'Google Docs', english)}
      ${card('copy', 'Google Docs', english)}
      ${card('built-in', 'Swarm', 'Unlock the power of agent <span class="font-semibold text-foreground">swarm</span>s.')}
    </div></div>
    ${detail('detail', 'Google Docs')}
    ${detail('preview', 'Google Docs')}
    ${detail('local-detail', 'Google Docs')}
    ${detail('edited-detail', 'Google Docs')}`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      const makeRoot = () => {
        const root = { tag: 3 };
        root.stateNode = { current: root };
        return root;
      };
      const canonical = docsPluginOrigin.installedFrom;
      const official = {
        $typeName: 'exa.language_server_pb.Plugin', name: 'gdocs', displayName: 'Google Docs',
        path: '/official/gdocs', description: english, isGlobal: true, isBuiltin: false,
        ...docsPluginOrigin
      };
      const local = { ...official, path: '/local/gdocs', installedFrom: undefined };
      const swarm = {
        $typeName: 'exa.language_server_pb.Plugin', name: 'swarm', displayName: 'Swarm',
        path: '/builtin/plugins/swarm', description: summary, isGlobal: true, isBuiltin: true
      };
      const catalogEntry = { ...canonical, description: english, kind: {case: 'plugin'} };
      const marketRoute = '/customizations/marketplaces/$marketplace/plugins/$pluginId';
      for (const [id, plugin, to, search] of [
        ['market', official, marketRoute, canonical],
        ['other-market', official, marketRoute, {...canonical, marketplace: 'local'}],
        ['skill', official, '/customizations/marketplaces/$marketplace/skills/$skillId', canonical],
        ['installed', official], ['copy', local], ['built-in', swarm]
      ]) {
        const el = doc.getElementById(id);
        const root = makeRoot();
        const owner = {
          key: plugin.path,
          memoizedProps: { name: plugin.displayName, description: plugin.description, to, search },
          return: { memoizedProps: {plugins: [official, local, swarm]}, return: root }
        };
        el.__reactFiber$fixture = {
          stateNode: el, memoizedProps: {children: {props: {text: plugin.description}}},
          return: {stateNode: el.parentElement, return: owner}
        };
      }
      for (const [id, installedPlugin] of [
        ['detail', official], ['preview', undefined], ['local-detail', local],
        ['edited-detail', {...official, description: 'Settings'}]
      ]) {
        const el = doc.getElementById(id);
        const header = {
          memoizedProps: {description: english}, return: makeRoot(),
          sibling: {memoizedProps: { installedPlugin, catalogEntry, pluginPreview: undefined }}
        };
        el.__reactFiber$fixture = {stateNode: el, memoizedProps: {children: english}, return: {return: header}};
      }
    }
  });
  const text = id => document.getElementById(id).textContent;
  for (const id of ['market', 'installed', 'detail', 'preview']) assert.equal(text(id), chinese);
  for (const id of ['other-market', 'skill', 'copy', 'local-detail', 'edited-detail']) assert.equal(text(id), english);
  const builtIn = document.getElementById('built-in');
  assert.equal(builtIn.textContent, '发挥多智能体协作的优势。');
  const highlight = builtIn.querySelector('span.font-semibold');
  assert.ok(highlight);
  const list = builtIn.__reactFiber$fixture.return.return.return;
  list.memoizedProps.plugins[2].isBuiltin = false;
  translate(highlight.firstChild);
  assert.equal(builtIn.textContent, summary);
  assert.equal(highlight.textContent, 'swarm');
  for (const el of document.querySelectorAll('h1, .font-medium.text-foreground.truncate')) {
    assert.ok(['Google Docs', 'Swarm'].includes(el.textContent));
  }
  for (const el of document.querySelectorAll('.prose p')) assert.equal(el.textContent, english);
});

test('featured descriptions and their tooltips use the same verified partner text', async t => {
  const source = "Up-to-date documentation lookup. Pull version-specific documentation and code examples directly from source repositories into your coding agent's context.";
  const expected = officialPluginDescriptions[source].translation;
  const { document, translate } = await fixture(t, `
    <section data-testid="featured-carousel">
      <button data-testid="featured-carousel-member-tile" data-member-name="Settings" aria-label="Settings, Installed" title="Settings"></button>
      <div role="tabpanel"><div>
        <h3 class="font-semibold truncate">Settings</h3>
        <p id="verified" class="text-muted-foreground line-clamp-3" title="${source}">${source}</p>
        <a aria-label="Details for Settings">Details</a></div>
        <div><p id="unverified" class="text-muted-foreground line-clamp-3" title="${source}">${source}</p></div>
      </div>
    </section>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      for (const [id, marketplace] of [['verified', 'antigravity-plugins-partners'], ['unverified', 'antigravity-plugins-official']]) {
        const el = doc.getElementById(id);
        const root = { tag: 3 };
        root.stateNode = { current: root };
        el.__reactFiber$fixture = {
          stateNode: el, memoizedProps: { children: source, title: source },
          return: { return: {
            return: root, memoizedProps: { member: { description: source, item: {
              kind: { case: 'plugin' }, marketplace, id: marketplace + '/plugin/context7', description: source
            } } }
          } }
        };
      }
    }
  });
  const verified = document.getElementById('verified');
  const unverified = document.getElementById('unverified');
  assert.equal(verified.textContent, expected);
  assert.equal(verified.title, expected);
  assert.equal(unverified.textContent, source);
  assert.equal(unverified.title, source);
  assert.equal(document.querySelector('h3').textContent, 'Settings');
  assert.equal(document.querySelector('button').title, 'Settings');
  assert.equal(document.querySelector('button').getAttribute('aria-label'), 'Settings，已安装');
  assert.equal(document.querySelector('a').getAttribute('aria-label'), '查看详情：Settings');

  const fiber = verified.__reactFiber$fixture;
  fiber.return.return.memoizedProps.member.item.id = 'antigravity-plugins-partners/plugin/another-plugin';
  translate(verified);
  assert.equal(verified.textContent, source);
  assert.equal(verified.title, source);
});

test('host settings, marketplace sections, disclosure and review controls translate in their own surfaces', async t => {
  const notice = 'Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here:';
  const policy = 'https://policies.google.com/privacy';
  const { document } = await fixture(t, `
    <div id="setting">Queued messages</div>
    <div data-testid="customizations-marketplace"><section aria-label="Science"><div><h2>Science</h2>
      <p>Agent skills, databases, and interactive viewers for scientific research.</p></div>
      <div><button aria-label="See more in Science">See more</button></div></section></div>
    <button data-testid="marketplace-category-option-science"><span>Science</span></button>
    <span data-testid="marketplace-category-chip">Science<button aria-label="Clear category"></button></span>
    <div data-testid="customizations-installed-plugins"><button aria-label="See 3 more plugins">See 3 more</button></div>
    <div id="elsewhere">Science</div>
    <main data-testid="plugin-detail">
      <p class="text-muted-foreground leading-relaxed">${notice}</p>
      <p data-testid="third-party-tools-disclaimer" class="text-muted-foreground leading-relaxed">${notice} <span><a href="${policy}">${policy}</a></span></p>
    </main>
    <div data-testid="agent-message">
      <div data-testid="changed-files-card"><div data-testid="changed-files-card-header">
        <div><span class="truncate">2 files changed</span></div>
        <button data-testid="changed-files-card-review"><span>Review</span></button>
      </div></div>
      <div class="prose"><button>Review</button><span>Queued messages</span></div>
    </div>`);
  const section = document.querySelector('section');
  assert.equal(document.getElementById('setting').textContent, '排队消息');
  assert.equal(section.getAttribute('aria-label'), '科研');
  assert.equal(section.querySelector('h2').textContent, '科研');
  assert.equal(section.querySelector('p').textContent, '面向科研的智能体技能、数据库和交互式查看器。');
  assert.equal(section.querySelector('button').getAttribute('aria-label'), '在科研中查看更多');
  assert.equal(document.querySelector('[data-testid="marketplace-category-option-science"]').textContent, '科研');
  assert.equal(document.querySelector('[data-testid="marketplace-category-chip"]').textContent, '科研');
  assert.equal(document.querySelector('[data-testid="customizations-installed-plugins"] button').getAttribute('aria-label'), '再查看 3 个插件');
  assert.equal(document.getElementById('elsewhere').textContent, 'Science');
  const disclosure = document.querySelector('[data-testid="third-party-tools-disclaimer"]');
  assert.equal(disclosure.firstChild.textContent.trim(), dictionary.exact[notice]);
  assert.equal(disclosure.querySelector('a').getAttribute('href'), policy);
  assert.equal(document.querySelector('main p:not([data-testid])').textContent, notice);
  assert.equal(document.querySelector('[data-testid="changed-files-card-review"]').textContent, '审查');
  assert.equal(document.querySelector('[data-testid="changed-files-card-header"] .truncate').textContent, '2 个文件已修改');
  assert.equal(document.querySelector('.prose button').textContent, 'Review');
  assert.equal(document.querySelector('.prose span').textContent, 'Queued messages');
});

test('customization cards and details preserve metadata while actions translate', async t => {
  const { document } = await fixture(t, `
    <article data-testid="customization-card" data-card-name="Settings">
      <img alt="Settings">
      <div class="font-medium text-foreground truncate"><a aria-label="Open Settings">Settings</a></div>
      <div class="text-sm text-muted-foreground truncate"><mark>Code Preview</mark></div>
      <button>Install</button>
    </article>
    <main data-testid="plugin-detail">
      <h1 class="text-xl font-medium truncate">Settings</h1>
      <p class="text-muted-foreground leading-relaxed">Chat Layout</p>
      <span class="font-medium flex-shrink-0">automation</span>
      <span class="text-muted-foreground truncate" title="Settings">Code Preview</span>
      <div data-testid="plugin-hook-list"><button>Stop<span>Settings</span></button></div>
      <button data-testid="plugin-suggested-prompt-row">New conversation</button>
      <footer><dt>Developer</dt><dd data-testid="plugin-detail-footer-author">Settings</dd>
        <dt>Version</dt><dd data-testid="plugin-detail-footer-version">Download</dd></footer>
      <button aria-label="Delete plugin">Delete plugin</button>
    </main>
    <div role="dialog"><h2>Settings</h2><div data-testid="doc-row-modal">
      <div class="font-mono break-all"><span>Settings</span><button>Copy Path</button></div>
      <p class="text-muted-foreground leading-relaxed">Code Preview</p>
    </div><button>Close</button></div>
    <div role="dialog" id="plugin-modal"><h1 class="text-xl font-medium truncate">Settings</h1>
      <p class="text-muted-foreground leading-relaxed">Code Preview</p><button>Install</button></div>
    <span id="ordinary" class="font-medium flex-shrink-0">Settings</span>`);
  const card = document.querySelector('article');
  assert.equal(card.querySelector('a').textContent, 'Settings');
  assert.equal(card.querySelector('a').getAttribute('aria-label'), 'Open Settings');
  assert.equal(card.querySelector('img').alt, 'Settings');
  assert.equal(card.querySelector('mark').textContent, 'Code Preview');
  assert.equal(card.querySelector('button').textContent, '安装');
  const detail = document.querySelector('main');
  assert.equal(detail.querySelector('h1').textContent, 'Settings');
  assert.equal(detail.querySelector('p').textContent, 'Chat Layout');
  assert.equal(detail.querySelector('.font-medium.flex-shrink-0').textContent, 'automation');
  assert.equal(detail.querySelector('[title]').title, 'Settings');
  assert.equal(detail.querySelector('[title]').textContent, 'Code Preview');
  assert.equal(detail.querySelector('[data-testid="plugin-hook-list"]').textContent, 'StopSettings');
  assert.equal(detail.querySelector('[data-testid="plugin-suggested-prompt-row"]').textContent, 'New conversation');
  assert.equal(detail.querySelector('[data-testid="plugin-detail-footer-author"]').textContent, 'Settings');
  assert.equal(detail.querySelector('[data-testid="plugin-detail-footer-version"]').textContent, 'Download');
  assert.deepEqual([...detail.querySelectorAll('dt')].map(el => el.textContent), ['开发者', '版本信息']);
  assert.equal(detail.lastElementChild.getAttribute('aria-label'), '删除插件');
  const dialog = document.querySelector('[role="dialog"]');
  assert.equal(dialog.querySelector('h2').textContent, 'Settings');
  assert.equal(dialog.querySelector('p').textContent, 'Code Preview');
  assert.equal(dialog.querySelector('span').textContent, 'Settings');
  assert.equal(dialog.querySelector('button').textContent, '复制路径');
  assert.equal(dialog.lastElementChild.textContent, '关闭');
  const pluginModal = document.querySelector('#plugin-modal');
  assert.equal(pluginModal.querySelector('h1').textContent, 'Settings');
  assert.equal(pluginModal.querySelector('p').textContent, 'Code Preview');
  assert.equal(pluginModal.querySelector('button').textContent, '安装');
  assert.equal(document.querySelector('#ordinary').textContent, '设置');
});

test('customization fields restore source text after reparenting and preserve later author edits', async t => {
  const { document, translate, window } = await fixture(t, `
    <div id="outside"><span class="font-medium truncate" data-tooltip-id="name">automation</span></div>
    <div data-testid="workspace-customizations-view" id="inside"></div>`);
  const name = document.querySelector('[data-tooltip-id]');
  assert.equal(name.textContent, '自动化任务');
  document.querySelector('#inside').append(name);
  translate(name);
  assert.equal(name.textContent, 'automation');
  name.textContent = 'Settings';
  await settle(window);
  assert.equal(name.textContent, 'Settings');
  document.querySelector('#outside').append(name);
  translate(name);
  assert.equal(name.textContent, '设置');
});

test('appearance and URL hints translate while the Swarm description retains its source', async t => {
  const { document, translate } = await fixture(t, `
    <button id="preview">Code Preview</button>
    <h3 id="layout">Chat Layout</h3>
    <article data-testid="customization-card" data-card-name="Swarm">
      <div class="font-medium text-foreground truncate">Swarm</div>
      <div class="text-sm text-muted-foreground truncate" id="description">Unlock the power of agent swarms.</div>
    </article>
    <input id="address" type="url" placeholder="Search or enter a URL" value="https://example.com/Code%20Preview?q=Chat+Layout">
    <pre><code>Code Preview\nChat Layout\n/swarm</code></pre>
    <div data-testid="user-input-step">Code Preview<span>Search or enter a URL</span></div>`);
  assert.equal(document.querySelector('#preview').textContent, '代码预览');
  assert.equal(document.querySelector('#layout').textContent, '对话布局');
  assert.equal(document.querySelector('#description').textContent, 'Unlock the power of agent swarms.');
  assert.equal(document.querySelector('[data-card-name="Swarm"] .font-medium').textContent, 'Swarm');
  const address = document.querySelector('#address');
  assert.equal(address.placeholder, '搜索或输入网址');
  assert.equal(address.value, 'https://example.com/Code%20Preview?q=Chat+Layout');
  address.value = 'Search or enter a URL';
  translate(document.body);
  assert.equal(address.value, 'Search or enter a URL');
  assert.equal(document.querySelector('code').textContent, 'Code Preview\nChat Layout\n/swarm');
  const message = document.querySelector('[data-testid="user-input-step"]');
  assert.equal(message.firstChild.nodeValue, 'Code Preview');
  assert.equal(message.querySelector('span').textContent, 'Search or enter a URL');
});

test('2.31 download approvals and voice cards distinguish controls from generated content', async t => {
  const { document } = await fixture(t, `
    <div>
      <h3>Allow the browser agent to download a file?</h3>
      <dl data-testid="permission-download-details"><dt>File</dt><dd>Settings</dd><dt>Save to</dt><dd>Download</dd></dl>
      <button id="approve">Yes, allow this download</button>
    </div>
    <button data-testid="voice-transcript-card" aria-label="Open Voice transcript, 2m 05s. Settings">
      <span>Voice transcript</span><span>Open</span>
      <span data-testid="voice-transcript-summary">
        <span data-testid="voice-transcript-summary-lead">Settings</span>
        <span data-testid="voice-transcript-summary-point"><span>New conversation</span></span>
      </span>
    </button>
    <span data-testid="voice-transcript-summary-pending">Summarizing call…</span>
    <div data-testid="gcp-project-combobox-option-demo" data-project-id="demo"><span>Settings</span></div>
    <button data-testid="gcp-project-combobox-trigger" aria-label="Toggle Google Cloud projects"></button>`);
  assert.deepEqual([...document.querySelectorAll('dd')].map(el => el.textContent), ['Settings', 'Download']);
  assert.deepEqual([...document.querySelectorAll('dt')].map(el => el.textContent), ['文件', '保存到']);
  assert.equal(document.querySelector('h3').textContent, '允许浏览器智能体下载文件吗？');
  assert.equal(document.querySelector('#approve').textContent, '是，允许本次下载');
  const card = document.querySelector('[data-testid="voice-transcript-card"]');
  assert.equal(card.firstElementChild.textContent, '语音转写');
  assert.equal(card.getAttribute('aria-label'), '打开语音转写，2m 05s. Settings');
  assert.equal(card.querySelector('[data-testid="voice-transcript-summary-lead"]').textContent, 'Settings');
  assert.equal(card.querySelector('[data-testid="voice-transcript-summary-point"]').textContent, 'New conversation');
  assert.equal(document.querySelector('[data-testid="voice-transcript-summary-pending"]').textContent, '正在总结通话…');
  assert.equal(document.querySelector('[data-project-id]').textContent, 'Settings');
  assert.equal(document.querySelector('[data-testid="gcp-project-combobox-trigger"]').getAttribute('aria-label'), '展开或收起 Google Cloud 项目列表');
});

test('2.35.2 Google Drive link title warnings and /btw empty input prompt translate without touching user content', async t => {
  const { document } = await fixture(t, `
    <div role="alert" id="btw-hint">Enter a side question after /btw</div>
    <div role="dialog" aria-labelledby="drive-title">
      <h2 id="drive-title">Couldn't load Google Drive link title</h2>
      <p id="drive-denied">You don't have access to this Google Drive file, so its title couldn't be added. The link was kept as-is.</p>
      <p id="drive-timeout">Timed out fetching the Google Drive file's title. The link was kept as-is.</p>
      <p id="drive-failed">Couldn't fetch the Google Drive file's title. The link was kept as-is.</p>
    </div>
    <div data-testid="user-input-step"><span>Enter a side question after /btw</span></div>
    <pre><code>Couldn't load Google Drive link title</code></pre>`);
  assert.equal(document.querySelector('#btw-hint').textContent, '请在 /btw 后输入旁路提问内容');
  assert.equal(document.querySelector('#drive-title').textContent, '无法加载 Google Drive 链接标题');
  assert.equal(document.querySelector('#drive-denied').textContent, '您没有权限访问此 Google Drive 文件，因此未能添加标题，链接已按原样保留。');
  assert.equal(document.querySelector('#drive-timeout').textContent, '获取 Google Drive 文件标题超时，链接已按原样保留。');
  assert.equal(document.querySelector('#drive-failed').textContent, '无法获取此 Google Drive 文件的标题，链接已按原样保留。');
  assert.equal(document.querySelector('[data-testid="user-input-step"] span').textContent, 'Enter a side question after /btw');
  assert.equal(document.querySelector('pre code').textContent, "Couldn't load Google Drive link title");
});

test('2.36.0 floating composer localizes status, badges and placeholder while protecting drafts and dynamic tool labels', async t => {
  const { document, translate } = await fixture(t, `
    <div data-testid="aux-pane-floating-composer" data-mode="collapsed">
      <button id="status-known" type="button" data-testid="aux-pane-floating-composer-status"
        aria-label="Subagent needs approval — restore split view" title="Subagent needs approval">
        <span>Subagent needs approval</span>
      </button>
      <button id="status-retry" type="button" data-testid="aux-pane-floating-composer-status"
        aria-label="Model unavailable, retrying in 8s (attempt 2/5) — restore split view"
        title="Model unavailable, retrying in 8s (attempt 2/5)">
        <span>Model unavailable, retrying in 8s (attempt 2/5)</span>
      </button>
      <button id="status-tool" type="button" data-testid="aux-pane-floating-composer-status"
        aria-label="Running npm test — restore split view" title="Running npm test">
        <span>Running npm test</span>
      </button>
      <button id="trigger-empty" type="button" data-testid="aux-pane-floating-composer-trigger">
        <span id="placeholder" class="min-w-0 truncate opacity-60">Ask anything</span>
        <span data-testid="aux-pane-floating-composer-comment-badge" data-count="1">
          <span id="comment-single"></span>
        </span>
      </button>
      <button id="trigger-draft" type="button" data-testid="aux-pane-floating-composer-trigger">
        <span id="draft-settings" class="min-w-0 truncate opacity-90">Settings</span>
      </button>
      <button id="trigger-draft-same" type="button" data-testid="aux-pane-floating-composer-trigger">
        <span id="draft-ask" class="min-w-0 truncate opacity-90">Ask anything</span>
      </button>
      <button id="trigger-both" type="button" data-testid="aux-pane-floating-composer-trigger">
        <span data-testid="aux-pane-floating-composer-comment-badge" data-count="2">
          <span id="comment-both">2<span class="sr-only"> Comments</span></span>
        </span>
        <span data-testid="aux-pane-floating-composer-attachment-badge" data-count="3">
          <span id="attach-both">3<span class="sr-only"> Attached</span></span>
        </span>
      </button>
      <button id="trigger-attach-only" type="button" data-testid="aux-pane-floating-composer-trigger">
        <span data-testid="aux-pane-floating-composer-attachment-badge" data-count="1">
          <span id="attach-single"></span>
        </span>
      </button>
    </div>
    <div data-testid="aux-pane-floating-composer" data-mode="expanded" role="region" aria-label="Conversation input"></div>
    <p id="outside-ask">Ask anything</p>
    <span id="outside-attached">Attached</span>
    <button id="outside-status" aria-label="Working — restore split view">Working</button>`);

  // Simulate React split text nodes for comment & attachment badges
  const commentSingle = document.querySelector('#comment-single');
  const countNode = document.createTextNode('1');
  const suffixNode = document.createTextNode(' Comment');
  commentSingle.append(countNode, suffixNode);

  const attachSingle = document.querySelector('#attach-single');
  const attachCount = document.createTextNode('1');
  const attachSuffix = document.createTextNode(' Attached');
  attachSingle.append(attachCount, attachSuffix);
  translate(document.body);

  assert.equal(document.querySelector('#status-known span').textContent, '子智能体需要审批');
  assert.equal(document.querySelector('#status-known').getAttribute('title'), '子智能体需要审批');
  assert.equal(document.querySelector('#status-known').getAttribute('aria-label'), '子智能体需要审批 — 恢复分栏视图');

  assert.equal(document.querySelector('#status-retry span').textContent, '模型暂不可用，8 秒后重试（第 2/5 次）');
  assert.equal(document.querySelector('#status-retry').getAttribute('aria-label'), '模型暂不可用，8 秒后重试（第 2/5 次） — 恢复分栏视图');

  assert.equal(document.querySelector('#status-tool span').textContent, 'Running npm test');
  assert.equal(document.querySelector('#status-tool').getAttribute('title'), 'Running npm test');
  assert.equal(document.querySelector('#status-tool').getAttribute('aria-label'), 'Running npm test — 恢复分栏视图');

  assert.equal(document.querySelector('#placeholder').textContent, '输入任何问题');
  assert.equal(document.querySelector('#draft-settings').textContent, 'Settings');
  assert.equal(document.querySelector('#draft-ask').textContent, 'Ask anything');
  assert.equal(commentSingle.textContent, '1 条评论');
  assert.equal(attachSingle.textContent, '1 个附件');
  assert.equal(document.querySelector('#comment-both').textContent, '2 条评论');
  assert.equal(document.querySelector('#attach-both').textContent, '3 个附件');

  // React updates count & plural suffix in place without losing the localized suffix
  countNode.nodeValue = '2';
  suffixNode.nodeValue = ' Comments';
  translate(commentSingle);
  assert.equal(commentSingle.textContent, '2 条评论');

  // Switching the reused span from placeholder (opacity-60) to saved draft (opacity-90) restores source text
  const placeholderEl = document.querySelector('#placeholder');
  placeholderEl.classList.remove('opacity-60');
  placeholderEl.classList.add('opacity-90');
  translate(placeholderEl);
  assert.equal(placeholderEl.textContent, 'Ask anything');

  assert.equal(document.querySelector('[data-mode="expanded"]').getAttribute('aria-label'), '对话输入');
  // Negative boundary checks outside floating composer
  assert.equal(document.querySelector('#outside-ask').textContent, 'Ask anything');
  assert.equal(document.querySelector('#outside-attached').textContent, 'Attached');
  assert.equal(document.querySelector('#outside-status').getAttribute('aria-label'), 'Working — restore split view');
});

test('2.36.0 wallet, remote capacity, app menu, admin plugin policies and cloud OAuth localize with strict boundaries', async t => {
  const { document } = await fixture(t, `
    <button id="app-menu" aria-label="Application Menu" data-testid="app-logo-menu-trigger"></button>
    <div id="wallet-card">
      <h3>Organization prepaid wallet is empty</h3>
      <p>Your organization has run out of Antigravity funds. Prompt generation is paused until your administrator adds funds.</p>
    </div>
    <div id="capacity-cards">
      <h4>Remote agents are busy</h4>
      <h4>Daily environment time used</h4>
      <h4>Too many environments running</h4>
      <h4>Plan upgrade required</h4>
      <h4>Daily conversation limit reached</h4>
      <h4>Conversation limit reached</h4>
    </div>
    <button id="create-disabled" data-testid="plugins-create-with-prompt"
      aria-label="Create plugin, Plugins are disabled by your organization.">Create</button>
    <button id="market-disabled" data-testid="marketplace-invitation"
      aria-label='Search for "foo, bar" in the Marketplace, The plugin marketplace is disabled by your organization.'>Browse the Marketplace</button>
    <button id="see-bundles" aria-label="See 2 more bundles">See 2 more</button>
    <div data-testid="remote-plugin-configure">
      <span id="cfg-err-raw">Couldn't load plugin configuration: ETIMEDOUT 10.0.0.1</span>
      <span id="cfg-saved">Configuration saved.</span>
      <button id="cfg-retry" aria-label="Retry loading GitHub MCP configuration">Try again</button>
      <button id="cfg-open" aria-label="Configure GitHub MCP">Configure</button>
    </div>
    <div data-testid="remote-automation-oauth-consent-callout">
      <span id="oauth-specific">Connect an account for Gmail, Calendar so the agent can run automations.</span>
      <span id="oauth-generic">Connect an account so the agent can run automations.</span>
      <button id="oauth-btn">Refreshing credentials...</button>
    </div>
    <div id="cloud-expired">Cloud automation credentials expired — re-authorize to resume scheduled runs.</div>
    <span id="shortcut-menu">managed by application menu</span>
    <span id="shortcut-sidebar">reserved for sidebar switching</span>
    <div data-testid="user-input-step">
      <span id="user-wallet">Organization prepaid wallet is empty</span>
      <span id="user-cfg-err">Couldn't load plugin configuration: Settings</span>
      <span id="user-cfg-btn">Configure GitHub MCP</span>
    </div>
    <button id="outside-cfg" aria-label="Retry loading GitHub MCP configuration">Settings</button>`);

  assert.equal(document.querySelector('#app-menu').getAttribute('aria-label'), '应用菜单');
  assert.equal(document.querySelector('#wallet-card h3').textContent, '组织预付余额已用尽');
  assert.equal(document.querySelector('#wallet-card p').textContent, '您的组织已用完 Antigravity 预付余额。在管理员充值前，提示词生成已暂停。');
  assert.deepEqual([...document.querySelectorAll('#capacity-cards h4')].map(el => el.textContent), [
    '远程智能体正忙',
    '今日环境使用时长已用尽',
    '运行中的环境数量过多',
    '需要升级方案',
    '已达到每日会话上限',
    '已达到会话数量上限'
  ]);
  assert.equal(document.querySelector('#create-disabled').getAttribute('aria-label'), '创建插件，您的组织已禁用插件。');
  assert.equal(document.querySelector('#market-disabled').getAttribute('aria-label'), '在扩展市场中搜索“foo, bar”，您的组织已禁用插件市场。');
  assert.equal(document.querySelector('#see-bundles').getAttribute('aria-label'), '再查看 2 个组合包');
  assert.equal(document.querySelector('#cfg-err-raw').textContent, '无法加载插件配置：ETIMEDOUT 10.0.0.1');
  assert.equal(document.querySelector('#cfg-saved').textContent, '配置已保存。');
  assert.equal(document.querySelector('#cfg-retry').getAttribute('aria-label'), '重试加载 GitHub MCP 配置');
  assert.equal(document.querySelector('#cfg-open').getAttribute('aria-label'), '配置 GitHub MCP');
  assert.equal(document.querySelector('#oauth-specific').textContent, '请为 Gmail, Calendar 连接账号，以便智能体运行自动化任务。');
  assert.equal(document.querySelector('#oauth-generic').textContent, '连接账号，以便智能体运行自动化任务。');
  assert.equal(document.querySelector('#oauth-btn').textContent, '正在刷新凭据...');
  assert.equal(document.querySelector('#cloud-expired').textContent, '云端自动化凭据已过期 — 请重新授权以恢复定时运行。');
  assert.equal(document.querySelector('#shortcut-menu').textContent, '由应用菜单管理');
  assert.equal(document.querySelector('#shortcut-sidebar').textContent, '保留用于侧边栏切换');
  // Negative boundary checks
  assert.equal(document.querySelector('#user-wallet').textContent, 'Organization prepaid wallet is empty');
  assert.equal(document.querySelector('#user-cfg-err').textContent, "Couldn't load plugin configuration: Settings");
  assert.equal(document.querySelector('#user-cfg-btn').textContent, 'Configure GitHub MCP');
  assert.equal(document.querySelector('#outside-cfg').getAttribute('aria-label'), 'Retry loading GitHub MCP configuration');
});

test('Plus hover-card-description preserves highlight spans across dynamic search splits', async t => {
  const { document, window } = await fixture(t, `
    <div role="listbox" data-mention-menu="">
      <div data-testid="hover-card-description"><span>Invoke the </span><span class="hl">Boost</span><span> multi-agent orchestrator for complex tasks.</span></div>
    </div>`);
  const hoverDesc = document.querySelector('[data-testid="hover-card-description"]');
  assert.equal(hoverDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(hoverDesc.querySelector('span.hl').textContent, 'Boost');
  hoverDesc.innerHTML = '<span>Invoke the Boost multi-agent orchestrator for complex </span><span class="hl">task</span><span>s.</span>';
  await settle(window);
  assert.equal(hoverDesc.textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  hoverDesc.innerHTML = '<span>Custom author </span><span class="hl">note</span><span> stays original.</span>';
  await settle(window);
  assert.equal(hoverDesc.textContent, 'Custom author note stays original.');
});

test('2.37 model selector upgrade prompts and View Usage quota preserve model, tier and group names', async t => {
  const { document, window } = await fixture(t, `
    <div data-testid="model-selector-panel">
      <div data-testid="model-selector-plan-locked-group">
        <div data-testid="model-selector-plan-locked-header">Not available on your plan</div>
        <button data-testid="model-selector-plan-locked-item" data-model-label="Settings">
          <span class="flex-1 min-w-0 truncate text-sm text-left">Settings</span>
          <span class="ml-auto flex shrink-0 items-center gap-1 text-xs"><div>New</div></span>
          <span class="sr-only">, not available, opens in your browser</span>
        </button>
        <button data-testid="model-selector-upgrade-for-access">
          <span id="upgrade-access">Upgrade for access</span>
          <span class="sr-only"> (opens in your browser)</span>
        </button>
      </div>
      <div data-testid="model-quota-panel">
        <div class="!pt-1 !pb-0 !text-foreground" id="q-group-header">Settings</div>
        <div class="grid" id="q-row-known">
          <span id="q-known-title" class="truncate">Daily limit</span>
          <span id="q-pct" class="font-medium text-warning">25<span></span></span>
        </div>
        <div class="grid" id="q-row-known-detail">
          <span id="q-known-detail" class="col-span-2 truncate text-muted-foreground">Daily limit, resets in 2h 35m</span>
        </div>
        <div class="grid" id="q-row-window">
          <span id="q-window-title" class="truncate">5h limit</span>
        </div>
        <div class="grid" id="q-row-window-detail">
          <span id="q-window-detail" class="col-span-2 truncate text-muted-foreground">5h limit, resets in 4h</span>
        </div>
        <div class="grid" id="q-row-unknown">
          <span id="q-unknown-title" class="truncate" title="Settings">Settings</span>
          <span id="q-unknown-detail" class="col-span-2 truncate text-muted-foreground">Settings, resets in &lt;1m</span>
        </div>
        <button data-testid="model-quota-plan-footer">
          <span>
            <span data-testid="model-selector-plan-name">Starter Quota</span>
            <span data-testid="model-selector-plan-subtitle">Higher limits on AI Pro</span>
          </span>
          <span id="quota-upgrade-btn">Upgrade to AI Ultra</span>
          <span class="sr-only"> (opens in your browser)</span>
        </button>
      </div>
      <button data-testid="model-selector-plan-footer">
        <span>
          <span data-testid="model-selector-plan-name">Settings</span>
          <span data-testid="model-selector-plan-subtitle">Start paid Pro for Argon &amp; Neon</span>
        </span>
        <span id="footer-btn">Upgrade</span>
        <span class="sr-only"> (opens in your browser)</span>
      </button>
    </div>`, {
    modelQuota: true,
    beforeStart(doc) {
      const root = { tag: 3 };
      root.stateNode = { current: root };
      const attach = (rowId, props) => {
        const row = doc.getElementById(rowId);
        row.__reactFiber$fixture = { stateNode: row, memoizedProps: {}, return: { memoizedProps: props, return: root } };
      };
      const resetMeta = { description: 'Resets', resetTime: { seconds: 1796000000, nanos: 0 } };
      attach('q-row-known', { bucket: { window: 'daily' }, title: 'Daily limit', detail: undefined });
      attach('q-row-known-detail', { bucket: { window: 'daily', ...resetMeta }, title: 'Group', detail: 'Daily limit' });
      attach('q-row-window', { bucket: { window: '5h' }, title: '5h limit', detail: undefined });
      attach('q-row-window-detail', { bucket: { window: '5h', ...resetMeta }, title: 'Group', detail: '5h limit' });
      attach('q-row-unknown', { bucket: { window: 'custom', displayName: 'Settings', ...resetMeta }, title: 'Settings', detail: 'Settings' });
    }
  });

  // React 将 `a, "% left"` 拆为相邻文本节点时的初始与动态数字更新均须完整保留 "% left" 上下文重译
  const pctSpan = document.createElement('span');
  pctSpan.className = 'font-medium text-warning';
  pctSpan.append('25', '% left');
  document.getElementById('q-pct').replaceWith(pctSpan);
  await settle(window);

  assert.equal(document.querySelector('[data-testid="model-selector-plan-locked-header"]').textContent, '当前套餐暂不支持');
  const lockedItem = document.querySelector('[data-testid="model-selector-plan-locked-item"]');
  assert.equal(lockedItem.firstElementChild.textContent, 'Settings');
  assert.equal(lockedItem.querySelector('div').textContent, 'New');
  assert.equal(lockedItem.lastElementChild.textContent, '，当前方案不可用，将在浏览器中打开');
  assert.equal(document.getElementById('upgrade-access').textContent, '升级以获取使用权限');
  assert.equal(document.querySelector('[data-testid="model-selector-upgrade-for-access"] .sr-only').textContent, ' （将在浏览器中打开）');
  assert.equal(document.querySelector('[data-testid="model-quota-plan-footer"] .sr-only').textContent, ' （将在浏览器中打开）');
  assert.equal(document.querySelector('[data-testid="model-selector-plan-footer"] .sr-only').textContent, ' （将在浏览器中打开）');

  assert.equal(document.getElementById('q-group-header').textContent, 'Settings');
  assert.equal(document.getElementById('q-known-title').textContent, '每日限额');
  assert.equal(pctSpan.textContent, '剩余 25%');
  assert.equal(document.getElementById('q-known-detail').textContent, '每日限额，2 小时 35 分钟后重置');
  assert.equal(document.getElementById('q-window-title').textContent, '5 小时限额');
  assert.equal(document.getElementById('q-window-detail').textContent, '5 小时限额，4 小时后重置');
  assert.equal(document.getElementById('q-unknown-title').textContent, 'Settings');
  assert.equal(document.getElementById('q-unknown-title').getAttribute('title'), 'Settings');
  assert.equal(document.getElementById('q-unknown-detail').textContent, 'Settings，不到 1 分钟后重置');

  pctSpan.firstChild.nodeValue = '18';
  await settle(window);
  assert.equal(pctSpan.textContent, '剩余 18%');

  const planNames = [...document.querySelectorAll('[data-testid="model-selector-plan-name"]')];
  assert.deepEqual(planNames.map(el => el.textContent), ['入门额度', 'Settings']);
  assert.deepEqual([...document.querySelectorAll('[data-testid="model-selector-plan-subtitle"]')].map(el => el.textContent), [
    '升级 AI Pro 以获取更高配额',
    '开通付费 Pro 以使用 Argon 与 Neon'
  ]);
  assert.equal(document.getElementById('quota-upgrade-btn').textContent, '升级至 AI Ultra');
  assert.equal(document.getElementById('footer-btn').textContent, '立即升级');
});

test('2.37 chat plugin suggestion cards, sign-in fallback and dragged mention pills preserve target titles and authors', async t => {
  const { document, window } = await fixture(t, `
    <div data-testid="agent-message"><div class="prose">
      <div data-testid="plugin-suggestion-card-unavailable">The plugin marketplace is disabled by your organization.</div>
      <div data-testid="plugin-suggestion-card">
        <div data-testid="customization-card" data-card-name="Settings">
          <div class="font-medium text-foreground truncate">
            <button type="button" aria-label="Open Settings"><span>Settings</span></button>
          </div>
          <div id="status-disabled" class="text-sm text-muted-foreground truncate">Disabled. Open the plugin page to finish setup.</div>
          <span class="pointer-events-none">Disabled</span>
        </div>
      </div>
      <div data-testid="plugin-suggestion-card" id="card-custom">
        <div data-testid="customization-card" data-card-name="Settings">
          <div class="font-medium text-foreground truncate"><a aria-label="Open Settings">Settings</a></div>
          <div id="custom-desc" class="text-sm text-muted-foreground truncate">Settings</div>
          <span id="badge-disabled" class="pointer-events-none" title="Disabled. Open the plugin page to finish setup.">Disabled</span>
        </div>
      </div>
      <span data-testid="plugin-card-fallback">Suggested plugin: <code>vendor/plugin</code></span>
      <button id="prose-btn" title="Settings">Settings</button>
    </div></div>
    <div data-testid="plugin-detail">
      <div><span>Sign-in is currently unavailable.</span><button id="retry-signin" aria-label="Retry loading sign-in for Settings">Try again</button></div>
    </div>
    <div data-testid="composer" contenteditable="true">
      <bdi><span id="mention-link" data-quotable-inline="true"><span class="inline-flex"><svg class="animate-spin"></svg></span><span id="resolving">Resolving link…</span></span></bdi>
    </div>
    <div data-testid="user-input-step">
      <bdi id="mention-conv" class="context-scope-mention" data-quotable-inline="true"><span>Settings</span></bdi>
      <button id="entity-pill" data-testid="entity-pill" data-quotable-inline="true" aria-label="Settings"><span>Settings</span></button>
    </div>`);

  assert.equal(document.querySelector('[data-testid="plugin-suggestion-card-unavailable"]').textContent, '您的组织已禁用插件市场。');
  assert.equal(document.querySelector('#status-disabled').textContent, 'Disabled. Open the plugin page to finish setup.');
  assert.equal(document.querySelector('#card-custom #custom-desc').textContent, 'Settings');
  assert.equal(document.querySelector('#badge-disabled').textContent, '已禁用');
  assert.equal(document.querySelector('#badge-disabled').getAttribute('title'), '已禁用。请打开插件页面以完成配置。');
  assert.equal(document.querySelector('[data-testid="plugin-suggestion-card"] a').textContent, 'Settings');
  assert.equal(document.querySelector('#prose-btn').textContent, 'Settings');
  assert.equal(document.querySelector('#prose-btn').getAttribute('title'), 'Settings');
  assert.equal(document.querySelector('[data-testid="plugin-card-fallback"] > code').textContent, 'vendor/plugin');
  assert.equal(document.querySelector('[data-testid="plugin-card-fallback"]').firstChild.nodeValue.trim(), '推荐插件：');

  const retryBtn = document.getElementById('retry-signin');
  assert.equal(retryBtn.previousElementSibling.textContent, '当前暂无法登录。');
  assert.equal(retryBtn.textContent, '重试');
  assert.equal(retryBtn.getAttribute('aria-label'), '重试加载 Settings 的登录状态');

  assert.equal(document.getElementById('mention-conv').textContent, 'Settings');
  assert.equal(document.getElementById('resolving').textContent, '正在解析链接…');
  assert.equal(document.getElementById('entity-pill').textContent, 'Settings');
  assert.equal(document.getElementById('entity-pill').getAttribute('aria-label'), 'Settings');

  // 拖入链接解析完成后变为网页或会话标题 "Settings"，必须立刻还原并保护原文
  document.getElementById('resolving').textContent = 'Settings';
  await settle(window);
  assert.equal(document.getElementById('resolving').textContent, 'Settings');
});

test('builtin slash menu translates across contextIsolation string serialization, multi-highlights, anchorEnd dir=rtl wrappers and /btw recipes', async t => {
  const goalSrc = 'Run until the specified goal is completely finished.';
  const boostSrc = 'Invoke the Boost multi-agent orchestrator for complex tasks.';
  const btwSrc = 'Ask a quick question without interrupting the main conversation.';
  const feedbackSrc = 'Send feedback or report a problem.';

  const attachOptionFiber = (descEl, itemObj) => {
    const rootState = { current: null };
    const root = { tag: 3, stateNode: rootState };
    rootState.current = root;
    const rowFiber = { memoizedProps: { item: itemObj }, return: root };
    descEl.__reactFiber$fixture = { stateNode: descEl, return: rowFiber };
  };
  const makeSystemSlash = (name, text) => ({
    item: { scopeItem: { case: 'slashCommand', value: { info: { name, type: 1 } } } },
    getRenderInfo: () => ({ description: { text } })
  });
  const makeBuiltinBtwRecipe = (text) => ({
    item: { scopeItem: { case: 'recipe', value: { recipeId: 'btw', title: 'btw' } } },
    getRenderInfo: () => ({ description: { text } })
  });
  const makeUserRecipe = (id, text) => ({
    item: { scopeItem: { case: 'recipe', value: { recipeId: id, title: id } } },
    getRenderInfo: () => ({ description: { text } })
  });

  const { document } = await fixture(t, `
    <div role="listbox" data-mention-menu="">
      <div role="option" id="opt-goal">
        <span data-testid="menu-option-label">goal</span>
        <span data-testid="menu-option-description" dir="rtl"><span dir="ltr"><span>Run until the specified goal is </span><span data-testid="fuzzy-match-highlight">com</span><span>pletely finished.</span></span></span>
      </div>
      <div role="option" id="opt-boost-multi">
        <span data-testid="menu-option-label">boost</span>
        <span data-testid="menu-option-description" dir="auto"><span><span>Invoke the Boost multi-agent or</span><span data-testid="fuzzy-match-highlight">ch</span><span>estrator for </span><span data-testid="fuzzy-match-highlight">com</span><span>plex tasks.</span></span></span>
      </div>
      <div role="option" id="opt-btw">
        <span data-testid="menu-option-label">btw</span>
        <span data-testid="menu-option-description" dir="auto">${btwSrc}</span>
      </div>
      <div role="option" id="opt-custom-recipe">
        <span data-testid="menu-option-label">btw</span>
        <span data-testid="menu-option-description" dir="auto">${btwSrc}</span>
      </div>
      <div role="option" id="opt-feedback">
        <span data-testid="menu-option-label">feedback</span>
        <span data-testid="menu-option-description" dir="auto">${feedbackSrc}</span>
      </div>
    </div>`, {
    builtinSlash: true,
    beforeStart(doc) {
      // 模拟 Electron contextIsolation: true：任何跨越隔离世界的非字符串/非基础类型 detail 对象都会退化为 null
      const NativeCustomEvent = doc.defaultView.CustomEvent;
      doc.defaultView.CustomEvent = function IsolatedCustomEvent(type, init) {
        if (init && typeof init.detail === 'object' && init.detail !== null) {
          init = { ...init, detail: null };
        }
        return new NativeCustomEvent(type, init);
      };
      attachOptionFiber(doc.querySelector('#opt-goal [data-testid="menu-option-description"]'), makeSystemSlash('goal', goalSrc));
      attachOptionFiber(doc.querySelector('#opt-boost-multi [data-testid="menu-option-description"]'), makeSystemSlash('boost', boostSrc));
      attachOptionFiber(doc.querySelector('#opt-btw [data-testid="menu-option-description"]'), makeBuiltinBtwRecipe(btwSrc));
      attachOptionFiber(doc.querySelector('#opt-custom-recipe [data-testid="menu-option-description"]'), makeUserRecipe('custom-btw', btwSrc));
      attachOptionFiber(doc.querySelector('#opt-feedback [data-testid="menu-option-description"]'), makeSystemSlash('feedback', feedbackSrc));
    }
  });

  assert.equal(document.querySelector('#opt-goal [data-testid="menu-option-description"]').textContent, '持续运行直到指定目标完全达成。');
  assert.equal(document.querySelector('#opt-boost-multi [data-testid="menu-option-description"]').textContent, '调用 Boost 多智能体编排器处理复杂任务。');
  assert.equal(document.querySelector('#opt-btw [data-testid="menu-option-description"]').textContent, '提问支线问题，不中断当前主会话。');
  assert.equal(document.querySelector('#opt-custom-recipe [data-testid="menu-option-description"]').textContent, btwSrc);
  assert.equal(document.querySelector('#opt-feedback [data-testid="menu-option-description"]').textContent, '发送反馈或报告问题。');
});

test('2.37 approval choices, waiting status, step counts, repo grouping, quota fragments and suggestion card aria-labels localize cleanly', async t => {
  const { window, document } = await fixture(t, `
    <div data-testid="agent-response"><div>
      <button id="plan" data-testid="step-plan-chip" aria-expanded="false" aria-label="8/10 steps · 1 failed · 1 skipped. Show plan"><span>8/10 steps · 1 failed · 1 skipped</span></button>
      <div id="waiting" class="mt-0.5 px-2 h-8 text-muted-foreground select-none flex items-center">Waiting for user input<span data-screenshot-volatile>..</span></div>
      <div class="prose"><button data-testid="step-plan-chip">10/10 steps</button><code>Waiting for user input</code></div>
    </div></div>
    <div class="no-focus-agent-input">
      <span data-testid="permission-title">Allow Publish release?</span>
      <p id="reason" class="px-1 pb-0.5 text-sm text-secondary-foreground leading-relaxed">Open</p>
      <pre>git commit --message 'Open'</pre>
      <div data-testid="permission-trigger-command" title="Open">Command: <span class="font-mono">Open</span></div>
      <div id="conversation" data-testid="ask-question-option-text">Yes, and always allow '<strong>Open</strong>' in this conversation</div>
      <div id="global" data-testid="ask-question-option-text">Yes, and always allow '<strong>git commit --message 'Open'</strong>'</div>
      <div><span id="deny">No</span><textarea data-testid="ask-question-writein" placeholder="(tell the agent what to do instead)">Open</textarea></div>
    </div>
    <div class="settings-modal-container">
      <section data-testid="plugin-permissions-allowed">
        <div>Allowed by you</div><div>Nothing is always allowed. You'll be asked before this plugin makes changes.</div>
      </section>
      <section data-testid="plugin-permissions-included">
        <div>Included with plugin</div><div>These come with the plugin and can't be revoked.</div>
      </section>
    </div>
    <div role="menu"><div role="menuitem"><span data-testid="group-by-submenu-trigger">Group By</span><span class="ml-auto pl-2 truncate text-muted-foreground">Repo</span></div>
      <div role="menuitemradio" data-value="repo" aria-checked="true"><span data-testid="group-by-option-repo">Repo</span></div>
      <div data-testid="customize-group-by"><span>Group By</span><span>Repo</span></div>
      <div data-testid="customize-group-by-option-repo" data-value="repo">Repo</div>
    </div>
    <div data-testid="project-header" data-project-label>Repo</div>
    <div data-testid="model-quota-panel"><span id="quota-split"></span></div>
    <div data-testid="agent-message"><div class="prose"><div data-testid="plugin-suggestion-card">
      <div data-testid="customization-card" data-card-name="Settings">
        <div class="font-medium text-foreground truncate"><button id="card-open" aria-label="Open Settings">Settings</button></div>
        <button id="card-add" aria-label="Add Settings">Add</button>
      </div>
    </div></div></div>`);
  const quotaSplit = document.getElementById('quota-split');
  quotaSplit.append(document.createTextNode('20'), document.createTextNode('% left'));
  await settle(window);

  const plan = document.getElementById('plan');
  assert.equal(plan.textContent, '8/10 步 · 1 步失败 · 1 步已跳过');
  assert.equal(plan.getAttribute('aria-label'), '8/10 步 · 1 步失败 · 1 步已跳过。展开计划');
  assert.equal(document.getElementById('waiting').textContent, '正在等待用户输入..');
  assert.equal(document.querySelector('.prose button').textContent, '10/10 steps');
  assert.equal(document.getElementById('conversation').textContent, '是，始终允许「Open」（仅此会话）');
  assert.equal(document.getElementById('global').textContent, "是，始终允许「git commit --message 'Open'」（全局）");
  assert.equal(document.getElementById('reason').textContent, 'Open');
  assert.equal(document.querySelector('[data-testid="permission-trigger-command"]').title, 'Open');
  assert.equal(document.querySelector('[data-testid="permission-trigger-command"] > span').textContent, 'Open');
  assert.equal(document.getElementById('deny').textContent, '否');
  assert.equal(document.querySelector('textarea').placeholder, '（告诉智能体改做什么）');
  assert.equal(document.querySelector('[data-testid="plugin-permissions-allowed"]').firstElementChild.textContent, '你已允许');
  assert.equal(document.querySelector('[data-testid="plugin-permissions-included"]').firstElementChild.textContent, '插件自带');
  assert.equal(document.querySelector('[data-testid="group-by-option-repo"]').textContent, '仓库');
  assert.equal(document.querySelector('[data-testid="customize-group-by-option-repo"]').textContent, '仓库');
  assert.equal(document.querySelector('[data-testid="project-header"]').textContent, 'Repo');
  assert.equal(quotaSplit.textContent, '剩余 20%');
  assert.equal(document.getElementById('card-open').textContent, 'Settings');
  assert.equal(document.getElementById('card-open').getAttribute('aria-label'), '打开 Settings');
  assert.equal(document.getElementById('card-add').textContent, '添加');
  assert.equal(document.getElementById('card-add').getAttribute('aria-label'), '添加 Settings');
});

test('2.38 new-tab search and export label translate while result titles and choices stay intact', async t => {
  const { document, window } = await fixture(t, `
    <section data-testid="side-panel-new-tab-view">
      <input data-testid="new-tab-search-input" placeholder="Search tabs, files and more" value="Export Artifact">
      <div data-testid="new-tab-group-Artifacts">Artifacts</div>
      <button id="result" role="option" data-testid="new-tab-result-artifact__file:///Export%20Artifact"
        title="Export Artifact"><span></span><span class="truncate">Export Artifact</span></button>
      <button data-testid="new-tab-result-action__open-file" id="action"><span>Open File</span></button>
      <button data-testid="artifact-row" title="Export Artifact" id="artifact">
        <span class="agy-hover-label min-w-0 truncate">Export Artifact</span>
      </button>
    </section>
    <button id="export" title="Export Artifact" aria-label="Export Artifact">Export Artifact</button>`);
  const get = id => document.getElementById(id);
  const search = document.querySelector('input');
  assert.equal(search.placeholder, '搜索标签页、文件等内容');
  assert.equal(search.value, 'Export Artifact');
  assert.equal(document.querySelector('[data-testid="new-tab-group-Artifacts"]').textContent, '产物文档');
  assert.notEqual(get('action').textContent, 'Open File');
  assert.equal(get('export').textContent, '导出产物');
  assert.equal(get('export').title, '导出产物');
  assert.equal(get('export').getAttribute('aria-label'), '导出产物');
  for (const id of ['result', 'artifact']) {
    assert.equal(get(id).textContent.trim(), 'Export Artifact');
    assert.equal(get(id).title, 'Export Artifact');
  }
  let opened;
  get('result').onclick = () => { opened = 'file:///Export%20Artifact'; };
  get('result').click();
  assert.equal(opened, 'file:///Export%20Artifact');
  search.placeholder = 'Search or enter a URL';
  await settle(window);
  assert.equal(search.placeholder, '搜索或输入网址');
  assert.equal(search.value, 'Export Artifact');
});

test('2.38 global and project environment settings translate controls and keep credential and script data', async t => {
  const script = 'npm ci &amp;&amp; npm run build';
  const { document } = await fixture(t, `
    <div class="settings-modal-container">
      <h2>环境</h2>
      <p id="global">Configure global network secrets and environment variables for your cloud environments.</p>
      <h2><div class="flex items-center gap-2 h-7"><span id="project" class="truncate inline-block text-xl font-medium">Network secrets</span>
        <button aria-label="Edit project name"></button></div></h2>
      <p id="intro">Manage project resources and settings.</p>
      <span id="permissions">Configure what the agent can do in local and cloud conversations. <a href="https://example.com">Learn more</a>.</span>
      <span id="dropdown-label-cloud">Cloud</span>
      <span id="dropdown-description-cloud">Controls permissions for cloud conversations.</span>
      <button class="agy-select-trigger" aria-labelledby="dropdown-label-cloud dropdown-value-cloud" aria-describedby="dropdown-description-cloud">
        <span id="dropdown-value-cloud" class="truncate">Auto</span>
      </button>
      <span id="outside">Cloud</span>
      <div data-testid="command-setup-script-input">
        <label>Setup script</label><p id="setup">A bash script run in your cloud environment after cloning repositories (or configure interactively in chat with /env-setup).</p>
        <textarea placeholder="example:\n${script}" id="script">${script}</textarea>
      </div>
      <section data-testid="environment-network-secrets-section">
        <h3 id="secrets">Network secrets</h3><button id="add">+ Add secret</button>
        <p id="empty">No global network secrets saved yet.</p>
        <div data-testid="credential-row-example">
          <span class="font-medium text-foreground" id="credential">Network secrets</span>
          <span class="text-sm whitespace-pre-wrap" id="metadata">Settings</span>
          <button title="Replace Secret" id="replace">Replace</button>
        </div>
      </section>
      <section data-testid="environment-env-vars-section">
        <h3 id="env">Environment variables</h3><button id="add-env">+ Add variable</button>
        <p id="no-env">No environment variables saved for this project yet.</p>
      </section>
      <div data-testid="credential-modal">
        <label for="cred-raw-env" id="key">Key</label><input id="cred-raw-env" value="APP_ENV">
        <label for="cred-raw-val" id="value">Value</label>
        <textarea id="cred-raw-val" placeholder="Enter value (hidden after saving; multiline supported)">Network secrets</textarea>
        <div data-testid="credential-host-chips"><span id="host">login.example.com</span></div>
      </div>
    </div>`);
  const get = id => document.getElementById(id);
  const text = id => get(id).textContent;
  assert.equal(text('global'), '为云端环境配置全局网络密钥和环境变量。');
  assert.equal(text('intro'), '管理项目资源和设置。');
  assert.match(text('permissions'), /^配置智能体在本地和云端会话中可以执行的操作。/);
  assert.equal(text('dropdown-label-cloud'), '云端');
  assert.equal(text('dropdown-description-cloud'), '管理云端会话的权限。');
  assert.equal(text('dropdown-value-cloud'), '自动审查');
  assert.equal(text('outside'), 'Cloud');
  assert.match(text('setup'), /通过 \/env-setup/);
  assert.equal(get('script').placeholder, '示例：\nnpm ci && npm run build');
  assert.equal(get('script').value, 'npm ci && npm run build');
  assert.equal(text('secrets'), '网络密钥');
  assert.equal(text('add'), '+ 添加密钥');
  assert.equal(text('empty'), '尚未保存全局网络密钥。');
  assert.equal(text('env'), '环境变量');
  assert.equal(text('add-env'), '+ 添加变量');
  assert.equal(text('no-env'), '此项目尚未保存环境变量。');
  assert.equal(get('replace').title, '替换密钥');
  assert.equal(text('key'), '变量名');
  assert.equal(text('value'), '变量值');
  assert.equal(get('cred-raw-env').value, 'APP_ENV');
  assert.equal(get('cred-raw-val').value, 'Network secrets');
  assert.match(get('cred-raw-val').placeholder, /^输入值/);
  assert.equal(text('host'), 'login.example.com');
  assert.equal(text('project'), 'Network secrets');
  assert.equal(text('credential'), 'Network secrets');
  assert.equal(text('metadata'), 'Settings');
});

test('2.38 account deletion and offline automation translate complete prompts and retain provider names', async t => {
  const warning = [
    'This permanently deletes all of your ', 'Cloud Agents',
    ' conversations, projects, scheduled tasks, connected plugins and settings, and stops any running ', 'cloud agents',
    ". It can't be undone. Data in the desktop app and your Google account are not affected, and you can keep using ",
    'Cloud Agents', ' afterwards.'
  ];
  const { document } = await fixture(t, `
    <section><h3 id="cloud">Cloud Agents Data</h3><span id="row">Delete all Cloud Agents data</span>
      <p id="description">Permanently delete your cloud conversations, projects, scheduled tasks, connected plugins and settings. Data in the desktop app and your Google account are not affected.</p></section>
    <div role="dialog"><h2 id="heading">Delete All Cloud Agents Data?</h2>
      <p id="warning"></p><button data-testid="confirm-delete-all-user-data">Delete All Data</button></div>
    <div data-testid="user-input-step"><p id="authored"></p></div>
    <div data-testid="remote-automation-oauth-consent-callout">
      <span id="connection">Connect an account so the agent can run automations while you're offline.</span>
    </div>
    <div data-testid="new-sidecar-oauth-consent-prompt">
      <span id="provider">Connect an account for Export Artifact so the agent can run automations while you're offline.</span>
    </div>
    <section id="card" data-testid="remote-automation-chat-card" aria-label="Set up remote automation in chat">
      <p id="card-title">Set up or change a remote automation in chat</p>
      <p id="card-description">Describe what should run and when — the agent will ask any follow-up questions and configure the schedule for you.</p>
      <button id="card-action" data-testid="remote-automation-chat-setup"><span aria-hidden="true"></span>Set up in chat</button>
    </section>`, {
    beforeStart(doc) {
      for (const id of ['warning', 'authored']) {
        doc.getElementById(id).append(...warning.map(part => doc.createTextNode(part)));
      }
    }
  });
  const get = id => document.getElementById(id);
  const text = id => get(id).textContent;
  assert.equal(text('cloud'), '云端智能体数据');
  assert.equal(text('row'), '删除所有云端智能体数据');
  assert.match(text('description'), /^永久删除你的云端会话.*桌面应用和 Google 账号中的数据不受影响。$/);
  assert.equal(text('heading'), '删除所有云端智能体数据？');
  assert.equal(text('warning'),
    '这会永久删除你的所有云端智能体会话、项目、定时任务、已连接插件和设置，并停止正在运行的云端智能体。此操作无法撤销。桌面应用和 Google 账号中的数据不受影响，之后仍可继续使用云端智能体。');
  assert.equal(text('authored'), warning.join(''));
  assert.equal(text('connection'), '连接账号后，智能体可在你离线时运行自动化任务。');
  assert.equal(text('provider'), '请为 Export Artifact 连接账号，以便智能体在你离线时运行自动化任务。');
  assert.equal(get('card').getAttribute('aria-label'), '在对话中设置远程自动化任务');
  assert.equal(text('card-title'), '在对话中设置或更改远程自动化任务');
  assert.equal(text('card-description'), '描述要运行的任务和时间。智能体会在需要时追问，并为你设置运行计划。');
  assert.equal(text('card-action'), '在对话中设置');
});

test('2.38 settings badge and sidebar and appearance controls translate without changing toggles', async t => {
  const { document } = await fixture(t, `
    <div data-testid="permissions-preset-option-auto">
      <span class="truncate">Auto</span>
      <span data-testid="permissions-default-tag"><div data-tooltip-id="hint"><span>From settings</span></div></span>
    </div>
    <div role="tooltip">Your This Computer setting</div>
    <div role="menu">
      <div role="menuitem" data-testid="customize-advanced-subtitle"><span>Subtitle</span></div>
      <div role="menuitemcheckbox" aria-checked="true" aria-label="Show Automations" data-testid="customize-filter-scheduled">Show Automations</div>
      <div role="menuitemcheckbox" aria-checked="false" aria-label="Show Plugins" data-testid="customize-filter-plugins">Show Plugins</div>
      <div role="menuitemcheckbox" aria-label="Show Workspace + Worktree" data-testid="customize-subtitles">Workspace + Worktree</div>
    </div>
    <section data-testid="seasonal-touches-setting-row">
      <span>Seasonal touches</span><p>Small holiday details through Jan 1</p>
      <button role="switch" aria-checked="true" aria-label="Seasonal touches"></button>
    </section>
    <div data-testid="user-input-step" id="authored">Subtitle<span>From settings</span><span>Seasonal touches</span></div>`);
  const get = id => document.querySelector('[data-testid="' + id + '"]');
  assert.equal(get('permissions-preset-option-auto').querySelector('.truncate').textContent, '自动审查');
  assert.equal(get('permissions-default-tag').textContent, '沿用设置');
  assert.equal(document.querySelector('[role="tooltip"]').textContent, '您在此电脑上的设置');
  assert.equal(get('customize-advanced-subtitle').textContent, '副标题');
  for (const [id, label, checked] of [['scheduled', '显示自动化', 'true'], ['plugins', '显示插件', 'false']]) {
    const filter = get('customize-filter-' + id);
    assert.equal(filter.textContent, label);
    assert.equal(filter.getAttribute('aria-label'), label);
    assert.equal(filter.getAttribute('aria-checked'), checked);
  }
  const subtitles = get('customize-subtitles');
  assert.equal(subtitles.textContent, '工作区 + 工作树');
  assert.equal(subtitles.getAttribute('aria-label'), '显示工作区和工作树');
  const seasonal = get('seasonal-touches-setting-row');
  assert.equal(seasonal.querySelector('span').textContent, '节日特效');
  assert.equal(seasonal.querySelector('p').textContent, '节日装饰持续到 1 月 1 日，当天仍会显示。');
  assert.equal(seasonal.querySelector('[role="switch"]').getAttribute('aria-label'), '节日特效');
  assert.equal(seasonal.querySelector('[role="switch"]').getAttribute('aria-checked'), 'true');
  assert.equal(document.getElementById('authored').textContent, 'SubtitleFrom settingsSeasonal touches');
});

test('2.38 voice picker follows every profile and retains the voice selected by the user', async t => {
  const voices = [
    ['Fola', 'Clear and friendly', '清晰友好'],
    ['Arlo', 'Confident and clear', '自信清晰'],
    ['Cleo', 'Warm and engaging', '温暖有感染力'],
    ['Finn', 'Warm and approachable', '温暖亲切'],
    ['Gero', 'Clear and friendly', '清晰友好'],
    ['Lora', 'Clear and friendly', '清晰友好'],
    ['Neno', 'Deep and velvety', '低沉柔滑'],
    ['Olin', 'Light and precise', '轻盈精准'],
    ['Tari', 'Confident and clear', '自信清晰']
  ];
  const frames = translationFrames();
  const { window, document } = await fixture(t, '<p>Clear and friendly</p><button aria-label="Next voice"></button>', frames);
  const dialog = document.createElement('section');
  dialog.dataset.testid = 'voice-picker';
  dialog.innerHTML = `
    <h2>Choose Antigravity's Voice</h2>
    <div id="subtitle">Powered by Gemini Live · You can change this in <button data-testid="voice-picker-settings-link">Settings</button> later.</div>
    <button data-testid="voice-picker-close" aria-label="Close"></button>
    <button data-testid="voice-picker-prev" aria-label="Previous voice" aria-disabled="true"></button>
    <button data-testid="voice-picker-next" aria-label="Next voice"></button>
    <div aria-live="polite"><div data-testid="voice-picker-name"></div><div id="tone"></div></div>
    <div role="group" aria-label="Voices"></div>
    <button data-testid="voice-picker-use"></button>`;
  const subtitle = dialog.querySelector('#subtitle');
  subtitle.firstChild.replaceWith(
    document.createTextNode('Powered by Gemini Live · '),
    document.createTextNode('You can change this in'), document.createTextNode(' '));
  const tone = dialog.querySelector('#tone');
  const byTestId = id => dialog.querySelector('[data-testid="voice-picker-' + id + '"]');
  const group = dialog.querySelector('[role="group"]');
  const controls = voices.map(([name], index) => {
    const button = document.createElement('button');
    button.dataset.testid = 'voice-picker-dot-' + index;
    button.setAttribute('aria-label', `${name}, voice ${index + 1} of ${voices.length}`);
    group.append(button);
    return button;
  });
  const use = byTestId('use');
  let selected;
  let active;
  use.addEventListener('click', () => { selected = voices[active][0]; });
  document.body.append(dialog);

  for (const [index, [name, source, expected]] of voices.entries()) {
    active = index;
    byTestId('name').textContent = name;
    tone.textContent = source;
    use.replaceChildren(document.createTextNode('Use '), document.createTextNode(name));
    controls[index].setAttribute('aria-current', 'true');
    if (index) controls[index - 1].setAttribute('aria-current', 'false');
    await frames.waitForTranslation(window);
    assert.equal(dialog.querySelector('h2').textContent, '选择 Antigravity 的语音');
    assert.equal(byTestId('name').textContent, name);
    assert.equal(tone.textContent, expected);
    assert.equal(use.textContent, '使用 ' + name);
    assert.equal(controls[index].getAttribute('aria-label'), `${name}，第 ${index + 1} 个语音，共 9 个`);
    assert.equal(controls[index].getAttribute('aria-current'), 'true');
    use.click();
    assert.equal(selected, name);
  }
  assert.equal(subtitle.textContent, '由 Gemini Live 提供支持 · 稍后可在 设置 中更改。');
  assert.equal(byTestId('close').getAttribute('aria-label'), '关闭');
  assert.equal(byTestId('prev').getAttribute('aria-label'), '上一个语音');
  assert.equal(byTestId('prev').getAttribute('aria-disabled'), 'true');
  assert.equal(byTestId('next').getAttribute('aria-label'), '下一个语音');
  assert.equal(group.getAttribute('aria-label'), '语音列表');
  assert.equal(document.querySelector('p').textContent, 'Clear and friendly');
  assert.equal(document.querySelector('body > button').getAttribute('aria-label'), 'Next voice');

  subtitle.remove();
  dialog.querySelector('h2').textContent = "Choose Jetski's Voice";
  byTestId('name').textContent = 'Settings';
  use.replaceChildren(document.createTextNode('Use '), document.createTextNode('Settings'));
  await frames.waitForTranslation(window);
  assert.equal(dialog.querySelector('h2').textContent, '选择 Jetski 的语音');
  assert.equal(byTestId('name').textContent, 'Settings');
  assert.equal(use.textContent, '使用 Settings');
});

test('2.38 voice markers and feedback localize when mounted after a call', async t => {
  const frames = translationFrames();
  const { window, document } = await fixture(t, '<span id="outside">Rate call</span>', frames);
  const panel = document.createElement('section');
  panel.innerHTML = `
    <span data-testid="voice-chat-marker"><svg></svg>Started voice chat · 12:34 PM</span>
    <span data-testid="voice-chat-marker">Stopped voice chat · 2m 04s</span>
    <div data-testid="voice-call-feedback">
      <span>Rate call</span>
      <button aria-label="Good voice call" aria-pressed="true"></button>
      <button aria-label="Bad voice call" aria-pressed="false"></button>
      <div data-testid="voice-call-feedback-details">
        <div>What did you like? Select any that apply (optional).</div>
        <button data-testid="voice-call-feedback-chip-accurate" aria-pressed="true">Accurate</button>
        <textarea aria-label="Additional voice call feedback" placeholder="What did you like about this call? (optional)">Accurate</textarea>
      </div>
    </div>
    <button data-testid="voice-call-feedback-chip-unrelated">Accurate</button>
    <div data-testid="user-input-step">Stopped voice chat · 2m 04s</div>`;
  document.body.append(panel);
  await frames.waitForTranslation(window);
  const text = selector => document.querySelector(selector).textContent;
  const feedback = panel.querySelector('[data-testid="voice-call-feedback"]');
  const details = feedback.lastElementChild;
  const [up, down, chip] = feedback.querySelectorAll('button');
  const input = feedback.querySelector('textarea');
  assert.deepEqual([...panel.querySelectorAll('[data-testid="voice-chat-marker"]')].map(node => node.textContent),
    ['已开始语音通话 · 12:34 PM', '已结束语音通话 · 2 分钟 04 秒']);
  assert.equal(feedback.firstElementChild.textContent, '评价通话');
  assert.deepEqual([up, down].map(button => button.getAttribute('aria-label')), ['通话体验好', '通话体验差']);
  assert.deepEqual([up, down, chip].map(button => button.getAttribute('aria-pressed')), ['true', 'false', 'true']);
  assert.equal(details.firstElementChild.textContent, '你喜欢哪些方面？可多选，也可以跳过。');
  assert.equal(chip.textContent, '回答准确');
  assert.equal(input.placeholder, '你喜欢这次通话的哪些方面？（选填）');

  details.firstElementChild.textContent = 'What was off? Select any that apply (optional).';
  chip.textContent = 'Made things up';
  chip.setAttribute('data-testid', 'voice-call-feedback-chip-made_things_up');
  input.placeholder = 'Tell us anything else here (optional)';
  await frames.waitForTranslation(window);
  assert.equal(details.firstElementChild.textContent, '哪些方面有问题？可多选，也可以跳过。');
  assert.equal(chip.textContent, '编造内容');
  assert.equal(input.placeholder, '还有什么想补充的？（选填）');
  assert.equal(input.getAttribute('aria-label'), '其他语音通话反馈');
  assert.equal(input.value, 'Accurate');
  const thanks = document.createElement('span');
  thanks.textContent = 'Thanks for the feedback';
  feedback.replaceWith(thanks);
  await frames.waitForTranslation(window);
  assert.equal(thanks.textContent, '感谢你的反馈');
  assert.equal(text('#outside'), 'Rate call');
  assert.equal(text('[data-testid="voice-call-feedback-chip-unrelated"]'), 'Accurate');
  assert.equal(text('[data-testid="user-input-step"]'), 'Stopped voice chat · 2m 04s');
});

test('2.38 cloud automation expiry localizes duration and expired states while preserving trigger data', async t => {
  const upcoming = 'Credentials expire in 2d 0h 7m. Refresh credentials to keep this automation running';
  const expired = 'Credentials expired. This automation will not run until credentials are refreshed';
  const frames = translationFrames();
  const { window, document } = await fixture(t, `
    <div data-testid="cloud-trigger-row" data-trigger-id="local-id">
      <span class="text-foreground truncate">Refresh all credentials</span>
      <p class="truncate text-muted-foreground">${expired}</p>
      <span role="img" aria-label="${upcoming}" data-testid="cloud-trigger-credential-warning" data-credential-status="expiring_soon"></span>
    </div>
    <div role="tooltip">${upcoming}</div>
    <button>Refresh all credentials</button>
    <div data-testid="user-input-step">${upcoming}</div>`, frames);
  const warning = document.querySelector('[role="img"]');
  const tooltip = document.querySelector('[role="tooltip"]');
  assert.equal(warning.getAttribute('aria-label'), '凭据将在 2 天 0 小时 7 分钟 后过期。请刷新凭据以继续运行此自动化任务。');
  assert.equal(tooltip.textContent, warning.getAttribute('aria-label'));
  assert.equal(document.querySelector('button').textContent, '刷新所有凭据');
  assert.equal(document.querySelector('[data-trigger-id] span').textContent, 'Refresh all credentials');
  assert.equal(document.querySelector('[data-trigger-id] p').textContent, expired);
  assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, upcoming);

  const states = [
    ['expiring_soon', upcoming.replace('2d 0h 7m', '42s'), '凭据将在 42 秒 后过期。请刷新凭据以继续运行此自动化任务。'],
    ['expiring_soon', 'Credentials expiring soon. Refresh credentials to keep this automation running', '凭据即将过期。请刷新凭据以继续运行此自动化任务。'],
    ['expired', expired, '凭据已过期。刷新凭据后，此自动化任务才能继续运行。']
  ];
  for (const [status, source, expected] of states) {
    warning.dataset.credentialStatus = status;
    warning.setAttribute('aria-label', source);
    tooltip.textContent = source;
    await frames.waitForTranslation(window);
    assert.equal(warning.getAttribute('aria-label'), expected);
    assert.equal(tooltip.textContent, expected);
    assert.equal(warning.dataset.credentialStatus, status);
  }
});

test('2.38 plugin connection recovery translates actions without translating plugin names or OAuth URIs', async t => {
  const callback = 'https://example.invalid/callback?source=Settings';
  const { document, translate } = await fixture(t, `
    <section id="expired-host">
      <div><svg></svg><span>Your connection expired. Enter your server hostname to reconnect.</span></div>
      <button aria-label="Reconnect Settings">Reconnect</button>
    </section>
    <section id="new-url">
      <div><span>Enter your server URL to connect an account.</span></div>
      <button aria-label="Connect Profile">Connect</button>
    </section>
    <div data-testid="dynamic-oauth-callback-uri-hint">
      <div><span>If your server requires an OAuth redirect URI, register:</span>
      <button data-testid="dynamic-oauth-copy-callback-uri" aria-label="Copy OAuth redirect URI">Copy</button></div>
      <code data-testid="dynamic-oauth-callback-uri">${callback}</code>
    </div>
    <div class="justify-between min-w-0" id="account">
      <div class="min-w-0"><span class="truncate">Settings</span></div>
      <div class="flex-shrink-0">
        <button aria-label="Reconnect Settings">Reconnect</button>
        <button aria-label="Disconnect Settings">Disconnect</button>
      </div>
    </div>
    <button id="outside" aria-label="Reconnect Settings">Reconnect</button>`);
  const label = selector => document.querySelector(selector).getAttribute('aria-label');
  assert.equal(document.querySelector('#expired-host span').textContent, '连接已过期。请输入服务器主机名以重新连接。');
  assert.equal(document.querySelector('#new-url span').textContent, '请输入服务器网址以连接账号。');
  assert.equal(label('#expired-host button'), '重新连接 Settings');
  assert.equal(label('#new-url button'), '连接 Profile');
  assert.equal(label('#account button:first-child'), '重新连接 Settings');
  assert.equal(label('#account button:last-child'), '断开连接 Settings');
  translate(document.querySelector('#account'));
  assert.equal(document.querySelector('#account span').textContent, 'Settings');
  assert.equal(label('#outside'), 'Reconnect Settings');
  assert.equal(label('[data-testid="dynamic-oauth-copy-callback-uri"]'), '复制 OAuth 重定向 URI');
  assert.equal(document.querySelector('[data-testid="dynamic-oauth-callback-uri-hint"] span').textContent,
    '如果服务器要求 OAuth 重定向 URI，请注册以下地址：');
  assert.equal(document.querySelector('code').textContent, callback);
});

test('2.38 computer preview badges translate visible status and hints without changing status data', async t => {
  const { document } = await fixture(t, `
    <div data-agy-badge="minimized">Minimized</div>
    <div data-agy-badge="starting">Starting preview…</div>
    <div data-agy-badge="ended">Stream ended</div>
    <div data-agy-badge="waiting">Waiting for video…</div>
    <div data-agy-badge="redacted" data-agy-redact-reason="secure_field" title="A password or secure field is on screen."><svg></svg>Hidden by policy</div>
    <div data-agy-badge="redacted" data-agy-redact-reason="future_rule" title="Hidden by policy (future_rule).">Hidden by policy</div>
    <div id="outside" title="Hidden by policy (future_rule).">Hidden by policy</div>`);
  const badges = Array.from(document.querySelectorAll('[data-agy-badge]'));
  assert.deepEqual(badges.map(badge => [badge.dataset.agyBadge, badge.textContent]), [
    ['minimized', '已最小化'], ['starting', '正在启动预览…'], ['ended', '预览已结束'],
    ['waiting', '正在等待画面…'], ['redacted', '已按策略隐藏'], ['redacted', '已按策略隐藏']
  ]);
  assert.equal(badges[4].title, '屏幕上显示着密码或其他受保护的字段。');
  assert.equal(badges[4].dataset.agyRedactReason, 'secure_field');
  assert.equal(badges[5].title, '已按策略隐藏（future_rule）。');
  assert.equal(badges[5].dataset.agyRedactReason, 'future_rule');
  assert.equal(document.querySelector('#outside').title, 'Hidden by policy (future_rule).');
  assert.equal(document.querySelector('#outside').textContent, 'Hidden by policy');
});

test('2.37 mentions preserve search-highlighted file names and folder paths', async t => {
  const { window, document } = await fixture(t, `
    <div data-mention-menu role="listbox" aria-label="Mentions">
      <div data-testid="menu-section-header">Files</div>
      <div role="option" aria-selected="false"><div>
        <span id="file-name" data-testid="menu-option-label"><span><span id="highlight" data-testid="fuzzy-match-highlight">Type</span>ListPanel.vue</span></span>
        <span id="folder" data-testid="menu-option-description" dir="rtl"><span dir="ltr"><span>Open</span>/src</span></span>
      </div></div>
      <div role="option"><div data-testid="menu-category-row"><span id="category" data-testid="menu-option-label">File</span></div></div>
      <div>No matching results</div>
    </div>
    <span id="outside" data-testid="menu-option-label">Type</span>`);
  const el = id => document.getElementById(id);
  assert.equal(el('file-name').textContent, 'TypeListPanel.vue');
  assert.equal(el('folder').textContent, 'Open/src');
  assert.equal(el('category').textContent, '文件');
  assert.equal(el('outside').textContent, '类型');
  assert.equal(document.querySelector('[data-mention-menu]').getAttribute('aria-label'), '提及');
  assert.equal(document.querySelector('[data-mention-menu]').lastElementChild.textContent, '无匹配结果');
  assert.equal(el('file-name').closest('[role="option"]').getAttribute('aria-selected'), 'false');
  el('highlight').firstChild.data = 'Settings';
  await settle(window);
  assert.equal(el('file-name').textContent, 'SettingsListPanel.vue');
});

test('2.38 search results preserve file, code and conversation text and keep picker actions usable', async t => {
  const highlight = text => `<span data-testid="fuzzy-match-highlight">${text}</span>`;
  const result = (id, name, label, description = '') => `<div role="option" data-item-id="${id}" data-testid="fastpick-item-${id}">
    <div><div><div><span class="font-normal truncate"><span class="min-w-0 truncate" id="${name}"><span>${label}</span></span></span></div>
    ${description ? `<span class="min-w-0 truncate text-sm opacity-50"><bdi dir="ltr" id="${name}-description"><span>${description}</span></bdi></span>` : ''}
    </div></div><button title="Open" aria-label="Open">Open</button></div>`;
  const fileId = 'file:///C:/workspace/TypeListPanel.vue';
  const { document } = await fixture(t, `<div data-testid="fast-pick-viewport">
    <div role="listbox"><div id="files-heading">Files</div>
    ${result(fileId, 'file', highlight('Type') + 'ListPanel.vue', highlight('Open') + '/src')}
    ${result('file:///C:/workspace/main.ts#L2', 'code', 'main.ts', 'const label = "' + highlight('Open') + '";')}
    ${result('12345678-1234-1234-8234-123456789abc', 'conversation', highlight('Settings') + ' audit', 'Click ' + highlight('Download') + ' twice.')}
    ${result('C:\\workspace\\Settings', 'directory', 'Settings')}
    ${result('workbench.openSettings', 'command', 'Settings')}
    </div></div>`);
  const get = id => document.getElementById(id).textContent;
  assert.equal(get('file'), 'TypeListPanel.vue');
  assert.equal(get('file-description'), 'Open/src');
  assert.equal(get('code-description'), 'const label = "Open";');
  assert.equal(get('conversation'), 'Settings audit');
  assert.equal(get('conversation-description'), 'Click Download twice.');
  assert.equal(get('directory'), 'Settings');
  assert.equal(get('command'), '设置');
  assert.equal(get('files-heading'), '文件列表');
  const row = document.querySelector(`[data-item-id="${fileId}"]`);
  let selected;
  row.addEventListener('click', () => { selected = row.getAttribute('data-item-id'); });
  row.click();
  assert.equal(selected, fileId);
  assert.equal(row.querySelector('button').title, '打开');
  assert.equal(row.querySelector('button').getAttribute('aria-label'), '打开');
});

test('2.38 mention metadata preserves MCP server names, recent commands and hover labels', async t => {
  const { document } = await fixture(t, `<div data-mention-menu role="listbox">
    <div role="option"><div data-testid="menu-category-row">
      <span><span class="google-symbols">gavel</span></span><span id="mcp" data-testid="menu-option-label">Settings</span>
    </div></div>
    <div role="option"><div data-testid="menu-category-row">
      <span><span class="google-symbols">gavel</span></span><span id="group" data-testid="menu-option-label">MCP Servers</span>
      <span data-testid="menu-option-description" dir="auto">Browse MCP resources</span>
    </div></div>
    <div role="option"><div>
      <span><span class="google-symbols">terminal</span></span><span data-testid="menu-option-label">Shell</span>
      <span id="recent" data-testid="menu-option-description" dir="auto"><span data-testid="fuzzy-match-highlight">Open</span></span>
    </div></div></div>
    <div data-mention-menu><div id="hover" data-testid="hover-card-title" title="Settings">Settings</div>
      <div id="subtitle" data-testid="hover-card-subtitle">Open</div></div>
    <button id="control">Open</button>`);
  const get = id => document.getElementById(id).textContent;
  assert.equal(get('mcp'), 'Settings');
  assert.equal(get('group'), 'MCP 服务');
  assert.equal(get('recent'), 'Open');
  assert.equal(get('hover'), 'Settings');
  assert.equal(document.getElementById('hover').title, 'Settings');
  assert.equal(get('subtitle'), 'Open');
  assert.equal(get('control'), '打开');
});

test('2.38 browser data and context labels translate without changing displayed site or search data', async t => {
  const { document, window } = await fixture(t, `
    <section data-testid="browser-site-data-dialog">
      <h2>Cookies by Site</h2>
      <ul aria-label="Sites with cookies">
        <li data-testid="browser-site-data-site" data-site="Settings">
          <span id="site" class="truncate">Settings</span><span id="count">5 cookies</span>
          <button id="delete" data-testid="browser-site-data-delete" aria-label="Delete cookies for Settings"></button>
        </li>
      </ul>
      <p id="error" data-testid="browser-site-data-delete-error">Couldn't delete cookies for <!-- -->Settings<!-- -->. Try again.</p>
      <p id="query" data-testid="browser-site-data-no-match">No sites match “<!-- -->Open Settings<!-- -->”.</p>
    </section>
    <button id="context" data-testid="context-usage-indicator" aria-label="Context window about 87% full, compacted since the last response"></button>
    <div data-testid="context-usage-panel">
      <div id="context-title">Context Window</div>
      <span id="used">87<!-- -->% used</span>
      <span id="tokens" class="text-muted-foreground"></span>
      <span id="plain-tokens" class="text-muted-foreground">490K of 1.5M tokens</span>
      <div id="chart" role="img" aria-label="87% of the context window used"></div>
      <dt id="available">Free</dt>
    </div>
    <div id="ordinary">Settings</div>
    <span id="quoted-tokens" class="text-muted-foreground">486K of 512K tokens</span>
  `, {
    beforeStart(doc) {
      doc.getElementById('tokens').append(...['486K', ' of', ' ', '512K', ' tokens'].map(text => doc.createTextNode(text)));
      for (const id of ['error', 'query']) {
        const el = doc.getElementById(id);
        for (const child of [...el.childNodes]) {
          if (child.nodeType === 8) child.remove();
        }
      }
    }
  });
  const get = id => document.getElementById(id);
  assert.equal(document.querySelector('h2').textContent, '按网站管理 Cookie');
  assert.equal(get('site').textContent, 'Settings');
  assert.equal(get('count').textContent, '5 个 Cookie');
  assert.equal(get('delete').getAttribute('aria-label'), '删除 Settings 的 Cookie');
  assert.equal(get('error').textContent, '无法删除 Settings 的 Cookie，请重试。');
  assert.equal(get('query').textContent, '没有网站与“Open Settings”匹配。');
  assert.equal(get('context').getAttribute('aria-label'), '上下文窗口已使用约 87%，上次回复后已压缩');
  assert.equal(get('context-title').textContent, '上下文窗口');
  assert.equal(get('chart').getAttribute('aria-label'), '上下文窗口已使用 87%');
  assert.equal(get('used').textContent, '87% 已使用');
  assert.equal(get('tokens').textContent, '486K / 512K Token');
  assert.equal(get('plain-tokens').textContent, '490K / 1.5M Token');
  assert.equal(get('quoted-tokens').textContent, '486K of 512K tokens');
  assert.equal(get('available').textContent, '可用');
  assert.equal(get('ordinary').textContent, '设置');
  get('tokens').firstChild.data = '496K';
  await settle(window);
  assert.equal(get('tokens').textContent, '496K / 512K Token');
  document.body.append(get('tokens'));
  await settle(window);
  assert.equal(get('tokens').textContent, '496K of 512K tokens');
});

test('App 2.37.0 distinguishes built-in quota windows from identically named server displayName fields', async t => {
  const makeRoot = () => {
    const root = { tag: 3 };
    root.stateNode = { current: root };
    return root;
  };
  let firstBucketRowFiber;
  const { document, window } = await fixture(t, `
    <div data-testid="model-quota-panel">
      <div class="flex items-center justify-between gap-2 px-2 pb-1">
        <span id="quota-header">Usage</span>
        <span data-testid="model-quota-refreshing"><span class="sr-only">Refreshing...</span></span>
      </div>
      <div class="flex flex-col gap-1">
        <div class="grid" id="row-builtin-daily">
          <span id="builtin-daily-title" class="truncate">Daily limit</span>
          <span><span>25</span>% left</span>
          <span id="builtin-daily-reset" class="col-span-2 truncate text-muted-foreground">Resets in 5h 12m</span>
        </div>
        <div class="grid" id="row-group-collision">
          <span id="server-group-as-title" class="truncate">Daily limit</span>
          <span><span>40</span>% left</span>
          <span id="collision-detail-window" class="col-span-2 truncate text-muted-foreground">Daily limit, resets in 5h 12m</span>
        </div>
        <div class="grid" id="row-bucket-fallback">
          <span id="bucket-displayname-fallback" class="truncate">Daily limit</span>
          <span><span>80% left</span></span>
          <span id="bucket-fallback-reset" class="col-span-2 truncate text-muted-foreground">Resets in 2d 3h</span>
        </div>
        <div role="group">
          <div id="group-header-collision" role="presentation" class="text-sm !pt-1 !pb-0 !text-foreground">Daily limit</div>
          <div class="grid" id="row-nested-weekly">
            <span id="nested-weekly-title" class="truncate text-muted-foreground">Weekly limit</span>
            <span><span>60</span>% left</span>
            <span id="nested-reset" class="col-span-2 truncate text-muted-foreground">Resets in &lt;1m</span>
          </div>
          <div class="grid" id="row-nested-custom-weekly">
            <span id="nested-custom-weekly-title" class="truncate text-muted-foreground">Weekly limit</span>
            <span><span>50</span>% left</span>
            <span id="nested-timed-reset" class="col-span-2 truncate text-muted-foreground">5h limit, resets in 1h</span>
          </div>
        </div>
      </div>
    </div>`, {
    modelQuota: true,
    beforeStart(doc) {
      const attachQuotaFiber = (rowId, props) => {
        const row = doc.getElementById(rowId);
        const root = makeRoot();
        const owner = { memoizedProps: props, return: root };
        row.__reactFiber$fixture = { stateNode: row, memoizedProps: {}, return: owner };
        return owner;
      };
      firstBucketRowFiber = attachQuotaFiber('row-builtin-daily', {
        bucket: { window: 'daily', displayName: 'Ignored bucket name', description: 'Daily', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Daily limit',
        detail: undefined,
        nested: false
      });
      attachQuotaFiber('row-group-collision', {
        bucket: { window: 'daily', displayName: 'Ignored bucket name', description: 'Daily', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Daily limit',
        detail: 'Daily limit',
        nested: false
      });
      attachQuotaFiber('row-bucket-fallback', {
        bucket: { window: 'enterprise-tier', displayName: 'Daily limit', description: 'Enterprise', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Daily limit',
        detail: undefined,
        nested: false
      });
      attachQuotaFiber('row-nested-weekly', {
        bucket: { window: 'weekly', displayName: 'Weekly', description: 'Weekly', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Weekly limit',
        detail: undefined,
        nested: true
      });
      attachQuotaFiber('row-nested-custom-weekly', {
        bucket: { window: 'custom-pool', displayName: 'Weekly limit', description: 'Pool', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Weekly limit',
        detail: '5h limit',
        nested: true
      });
    }
  });

  const text = id => document.getElementById(id).textContent;
  assert.equal(text('quota-header'), '用量');
  assert.equal(document.querySelector('[data-testid="model-quota-refreshing"] .sr-only').textContent, '正在刷新...');
  assert.equal(text('builtin-daily-title'), '每日限额');
  assert.equal(text('builtin-daily-reset'), '5 小时 12 分钟后重置');
  assert.equal(text('server-group-as-title'), 'Daily limit');
  assert.equal(text('collision-detail-window'), '每日限额，5 小时 12 分钟后重置');
  assert.equal(text('bucket-displayname-fallback'), 'Daily limit');
  assert.equal(text('bucket-fallback-reset'), '2 天 3 小时后重置');
  assert.equal(text('group-header-collision'), 'Daily limit');
  assert.equal(text('nested-weekly-title'), '周限额');
  assert.equal(text('nested-reset'), '不到 1 分钟后重置');
  assert.equal(text('nested-custom-weekly-title'), 'Weekly limit');
  assert.equal(text('nested-timed-reset'), '5h limit，1 小时后重置');

  firstBucketRowFiber.memoizedProps = {
    bucket: { window: 'custom', displayName: 'Daily limit' },
    title: 'Daily limit',
    detail: undefined,
    nested: false
  };
  document.querySelector('[data-testid="model-quota-panel"]').dispatchEvent(
    new window.CustomEvent('agy-localization-recheck-model-quota', { bubbles: true })
  );
  assert.equal(text('builtin-daily-title'), 'Daily limit');
});

test('App 2.38.0 verifies reset countdown provenance in single-bucket rows and rechecks on commit without DevTools hook', async t => {
  const frames = translationFrames();
  const stateNode = { current: null };
  let initialFiber;
  const { document, window } = await fixture(t, `
    <div data-testid="model-quota-panel">
      <div class="flex flex-col gap-1">
        <div class="grid" id="single-reset-valid">
          <span class="truncate text-foreground">Standard</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>70</span>% left</span></span>
          <div id="reset-valid-detail" class="col-span-2 text-xs text-muted-foreground truncate">Resets in 1h</div>
        </div>
        <div class="grid" id="single-reset-empty-detail-valid">
          <span class="truncate text-foreground">Team Pool</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>65</span>% left</span></span>
          <div id="reset-empty-detail-valid" class="col-span-2 text-xs text-muted-foreground truncate">Resets in 1h</div>
        </div>
        <div class="grid" id="single-reset-empty-detail-no-time">
          <span class="truncate text-foreground">Team Pool</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>65</span>% left</span></span>
          <div id="reset-empty-detail-no-time" class="col-span-2 text-xs text-muted-foreground truncate">Resets in 1h</div>
        </div>
        <div class="grid" id="single-reset-displayname-collision">
          <span class="truncate text-foreground">Team Pool</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>90</span>% left</span></span>
          <div id="reset-collision-detail" class="col-span-2 text-xs text-muted-foreground truncate">Resets in 1h</div>
        </div>
        <div class="grid" id="single-compound-displayname-collision">
          <span class="truncate text-foreground">Team Pool</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>55</span>% left</span></span>
          <div id="compound-collision-detail" class="col-span-2 text-xs text-muted-foreground truncate">Custom, resets in 5h</div>
        </div>
        <div class="grid" id="single-compound-with-reset">
          <span class="truncate text-foreground">Team Pool</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>45</span>% left</span></span>
          <div id="compound-valid-detail" class="col-span-2 text-xs text-muted-foreground truncate">Custom, resets in 5h</div>
        </div>
        <div class="grid" id="row-commit-recheck">
          <span id="commit-recheck-title" class="truncate text-foreground">Daily limit</span>
          <span class="flex items-center justify-end gap-1.5"><span class="text-muted-foreground"><span>80</span>% left</span></span>
        </div>
      </div>
    </div>`, {
    modelQuota: true,
    beforeStart(doc) {
      frames.beforeStart(doc);
      const rootA = { tag: 3, stateNode };
      stateNode.current = rootA;
      const attach = (rowId, props) => {
        const row = doc.getElementById(rowId);
        const owner = { memoizedProps: props, return: rootA };
        const hostFiber = { stateNode: row, memoizedProps: {}, return: owner, alternate: null };
        row.__reactFiber$fixture = hostFiber;
        return hostFiber;
      };
      // 正例 1：单桶行无 detail（group.displayName 不存在）且具有合法 resetTime 与 description，Resets in 1h 译为「1 小时后重置」
      attach('single-reset-valid', {
        bucket: { window: 'daily', displayName: 'Standard', description: 'Daily', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Standard',
        detail: undefined
      });
      // 正例 2：单桶行分组有 displayName、未知周期桶 displayName 为空字符串（props.detail === ''）且确有有效 description 与 resetTime，Resets in 1h 译为「1 小时后重置」
      attach('single-reset-empty-detail-valid', {
        bucket: { window: 'unknown-tier', displayName: '', description: 'Custom rolling', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Team Pool',
        detail: ''
      });
      // 反例 1a：props.detail === '' 但没有有效 resetTime，保留原文 Resets in 1h
      attach('single-reset-empty-detail-no-time', {
        bucket: { window: 'unknown-tier', displayName: '', description: 'Custom rolling', resetTime: null },
        title: 'Team Pool',
        detail: ''
      });
      // 反例 1b：未知周期且无 resetTime，detail 为 bucket.displayName="Resets in 1h"，必须保留原文
      attach('single-reset-displayname-collision', {
        bucket: { window: 'custom', displayName: 'Resets in 1h' },
        title: 'Team Pool',
        detail: 'Resets in 1h'
      });
      // 反例 2：未知周期且无 resetTime，detail 为完整名称 "Custom, resets in 5h"，严禁拆段改写
      attach('single-compound-displayname-collision', {
        bucket: { window: 'custom', displayName: 'Custom, resets in 5h' },
        title: 'Team Pool',
        detail: 'Custom, resets in 5h'
      });
      // 正例 3：未知周期 bucket.displayName="Custom" 但确有 resetTime 与 description 时，仅末尾倒计时译为中文
      attach('single-compound-with-reset', {
        bucket: { window: 'custom', displayName: 'Custom', description: 'Custom window', resetTime: { seconds: 1796000000, nanos: 0 } },
        title: 'Team Pool',
        detail: 'Custom'
      });
      initialFiber = attach('row-commit-recheck', {
        bucket: { window: 'daily', displayName: 'Daily' },
        title: 'Daily limit',
        detail: undefined
      });
    }
  });

  const text = id => document.getElementById(id).textContent;
  assert.equal(window.__REACT_DEVTOOLS_GLOBAL_HOOK__, undefined);
  assert.equal(text('reset-valid-detail'), '1 小时后重置');
  assert.equal(text('reset-empty-detail-valid'), '1 小时后重置');
  assert.equal(text('reset-empty-detail-no-time'), 'Resets in 1h');
  assert.equal(text('reset-collision-detail'), 'Resets in 1h');
  assert.equal(text('compound-collision-detail'), 'Custom, resets in 5h');
  assert.equal(text('compound-valid-detail'), 'Custom，5 小时后重置');
  assert.equal(text('commit-recheck-title'), '每日限额');

  // 普通无 DevTools 环境：模拟 React commit 切换 root.current 与 alternate props（DOM 文本不变，且不手动派发重检事件）
  const rootB = { tag: 3, stateNode };
  const ownerB = {
    memoizedProps: {
      bucket: { window: 'custom', displayName: 'Daily limit' },
      title: 'Daily limit',
      detail: undefined
    },
    return: rootB
  };
  initialFiber.alternate = {
    stateNode: initialFiber.stateNode,
    memoizedProps: {},
    return: ownerB,
    alternate: initialFiber
  };
  stateNode.current = rootB;
  await frames.waitForTranslation(window);
  assert.equal(text('commit-recheck-title'), 'Daily limit');

  // 验证反向更新：同一行若在面板内再次由 React commit 切回内置 daily 周期，同样自动重新翻译为「每日限额」
  const rootC = { tag: 3, stateNode };
  initialFiber.return = {
    memoizedProps: {
      bucket: { window: 'daily', displayName: 'Daily' },
      title: 'Daily limit',
      detail: undefined
    },
    return: rootC
  };
  stateNode.current = rootC;
  await frames.waitForTranslation(window);
  assert.equal(text('commit-recheck-title'), '每日限额');
});

test('App 2.37.0 translates genuine loading Resolving link… mentions without .context-scope-mention and reverts on resolve', async t => {
  const { document, window } = await fixture(t, `
    <div data-testid="composer" contenteditable="true">
      <bdi id="input-mention"><span id="input-pill" data-quotable-inline="true" data-uri="ai-context-provider://drive/doc1"><span class="inline-flex"><svg class="animate-spin h-3.5 w-3.5"></svg></span><span id="input-label">Resolving link…</span></span></bdi>
    </div>
    <div data-testid="agent-message">
      <div class="prose">
        <bdi id="resolved-mention" class="context-scope-mention" data-quotable-inline="true"><button type="button" data-uri="ai-context-provider://drive/doc2" data-quotable-inline="true"><span><img src="doc.png" /></span><span id="resolved-label">Resolving link…</span></button></bdi>
        <bdi id="mention-settings" class="context-scope-mention" data-quotable-inline="true"><span>Settings</span></bdi>
        <a id="entity-pill" data-testid="entity-pill" data-quotable-inline="true" aria-label="Settings"><span>Open</span></a>
        <div id="plugin-fallback" data-testid="plugin-card-fallback">Suggested plugin: <a href="customization://test/foo"><code>test/foo</code></a></div>
        <div id="plugin-unavail" data-testid="plugin-suggestion-card-unavailable">Couldn't load the suggested plugin.</div>
        <div id="plugin-custom-lock" data-testid="plugin-suggestion-card-unavailable"><span>Settings</span></div>
      </div>
    </div>`);
  const get = id => document.getElementById(id);
  assert.equal(get('input-label').textContent, '正在解析链接…');
  assert.equal(get('resolved-label').textContent, 'Resolving link…');
  assert.equal(get('mention-settings').textContent, 'Settings');
  assert.equal(get('entity-pill').textContent, 'Open');
  assert.equal(get('entity-pill').getAttribute('aria-label'), 'Settings');
  assert.equal(get('plugin-fallback').firstChild.nodeValue.trim(), '推荐插件：');
  assert.equal(get('plugin-fallback').querySelector('code').textContent, 'test/foo');
  assert.equal(get('plugin-unavail').textContent, '无法加载推荐插件。');
  assert.equal(get('plugin-custom-lock').querySelector('span').textContent, 'Settings');

  get('input-pill').querySelector('.animate-spin').classList.remove('animate-spin');
  await settle(window);
  assert.equal(get('input-label').textContent, 'Resolving link…');
});

test('App 2.37.0 verifies official plugin origin inside chat suggestion cards and rejects lookalike sources', async t => {
  const source = 'Read, draft, and edit docs.';
  const expected = officialPluginDescriptions[source].translation;
  const canonical = { id: 'antigravity-plugins-official/plugin/gdocs', marketplace: 'antigravity-plugins-official' };
  const installedOfficial = {
    $typeName: 'exa.language_server_pb.Plugin',
    name: 'gdocs',
    displayName: 'Google Docs',
    path: '/official/gdocs',
    description: source,
    isGlobal: true,
    isBuiltin: false,
    installedFrom: canonical
  };
  const makeCard = (id, name, desc) => `
    <div id="wrap-${id}" data-testid="plugin-suggestion-card">
      <div data-testid="customization-card" data-card-name="${name}">
        <div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-4">
          <div class="font-medium text-foreground truncate">
            <button id="open-${id}" type="button" aria-label="Open ${name}">${name}</button>
          </div>
          <div id="${id}" class="text-sm text-muted-foreground truncate">${desc}</div>
        </div>
      </div>
    </div>`;

  const { document } = await fixture(t, `
    <div data-testid="agent-message">
      ${makeCard('catalog-gdocs', 'Google Docs', source)}
      ${makeCard('installed-gdocs', 'Google Docs', source)}
      ${makeCard('third-party-docs', 'Google Docs', source)}
      ${makeCard('other-plugin-id', 'Google Docs', source)}
      ${makeCard('missing-origin', 'Google Docs', source)}
      ${makeCard('skill-gdocs', 'Google Docs', source)}
    </div>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      const makeRoot = () => {
        const root = { tag: 3 };
        root.stateNode = { current: root };
        return root;
      };
      const attachSuggestionFiber = (descId, o3Props, hookState) => {
        const el = doc.getElementById(descId);
        const card = el.closest('[data-testid="customization-card"]');
        const wrap = el.closest('[data-testid="plugin-suggestion-card"]');
        const root = makeRoot();
        const ldFiber = { memoizedState: hookState || null, return: root };
        const wrapFiber = { stateNode: wrap, return: ldFiber };
        const owner = {
          memoizedProps: { name: 'Google Docs', description: source, ...o3Props },
          return: wrapFiber
        };
        el.__reactFiber$fixture = {
          stateNode: el,
          memoizedProps: { children: { props: { text: source } } },
          return: { stateNode: el.parentElement, return: { stateNode: card, return: owner } }
        };
      };

      const pluginRoute = '/customizations/plugins/$pluginId';
      attachSuggestionFiber('catalog-gdocs', { to: pluginRoute, search: canonical });
      attachSuggestionFiber('installed-gdocs', { to: pluginRoute, search: {} }, { memoizedState: installedOfficial, next: null });
      attachSuggestionFiber('third-party-docs', { to: pluginRoute, search: { ...canonical, marketplace: 'third-party' } });
      attachSuggestionFiber('other-plugin-id', { to: pluginRoute, search: { ...canonical, id: 'antigravity-plugins-official/plugin/other' } });
      attachSuggestionFiber('missing-origin', { to: pluginRoute, search: undefined });
      attachSuggestionFiber('skill-gdocs', {
        to: '/customizations/marketplaces/$marketplace/skills/$skillId',
        search: canonical,
        badge: { props: { children: 'Skill' } }
      });
    }
  });

  assert.equal(document.getElementById('catalog-gdocs').textContent, expected);
  assert.equal(document.getElementById('installed-gdocs').textContent, expected);
  assert.equal(document.getElementById('third-party-docs').textContent, source);
  assert.equal(document.getElementById('other-plugin-id').textContent, source);
  assert.equal(document.getElementById('missing-origin').textContent, source);
  assert.equal(document.getElementById('skill-gdocs').textContent, source);
  assert.equal(document.getElementById('open-catalog-gdocs').textContent, 'Google Docs');
  assert.equal(document.getElementById('open-catalog-gdocs').getAttribute('aria-label'), '打开 Google Docs');
});

test('App 2.37.0 translates fixed badge titles while preserving verbatim third-party descriptions and Blocked disabledReason', async t => {
  const frames = translationFrames();
  const signInTitle = 'Sign in to finish setting up this plugin.';
  const disabledTitle = 'Disabled. Open the plugin page to finish setup.';
  const { document, window } = await fixture(t, `
    <div data-testid="agent-message">
      <div id="signin-card" data-testid="plugin-suggestion-card">
        <div data-testid="customization-card" data-card-name="Settings">
          <div class="font-medium text-foreground truncate">
            <button id="open-signin" type="button" aria-label="Open Settings">Settings</button>
          </div>
          <div id="signin-card-desc" class="text-sm text-muted-foreground truncate">${signInTitle}</div>
          <span id="signin-badge" class="pointer-events-none" title="${signInTitle}">Sign in needed</span>
        </div>
      </div>
      <div id="disabled-card" data-testid="plugin-suggestion-card">
        <div data-testid="customization-card" data-card-name="Settings">
          <div id="disabled-card-desc" class="text-sm text-muted-foreground truncate">${disabledTitle}</div>
          <span id="disabled-badge" class="pointer-events-none" title="${disabledTitle}">Disabled</span>
        </div>
      </div>
      <div id="blocked-card" data-testid="plugin-suggestion-card">
        <div data-testid="customization-card" data-card-name="Settings">
          <div class="font-medium text-foreground truncate">
            <button id="open-blocked" type="button" aria-label="Open Settings">Settings</button>
          </div>
          <div id="blocked-card-desc" class="text-sm text-muted-foreground truncate">${signInTitle}</div>
          <span id="blocked-badge" class="pointer-events-none" title="${signInTitle}">Blocked</span>
        </div>
      </div>
    </div>`, frames);

  const get = id => document.getElementById(id);
  // 正例与反例同文对照：Sign in needed / Disabled 徽章自身与固定 title 翻译，但卡片 description 即使逐字相同也不可凭徽章状态改写
  assert.equal(get('signin-badge').textContent, '需要登录');
  assert.equal(get('signin-badge').getAttribute('title'), '登录以完成此插件的设置。');
  assert.equal(get('signin-card-desc').textContent, signInTitle);
  assert.equal(get('disabled-badge').textContent, '已禁用');
  assert.equal(get('disabled-badge').getAttribute('title'), '已禁用。请打开插件页面以完成配置。');
  assert.equal(get('disabled-card-desc').textContent, disabledTitle);

  // 反例：Blocked 徽章固定文字翻译，但其来自后端的 disabledReason (即使与上面完全同文) 的 title 与卡片主描述均保留原文
  assert.equal(get('blocked-badge').textContent, '已受阻');
  assert.equal(get('blocked-badge').getAttribute('title'), signInTitle);
  assert.equal(get('blocked-card-desc').textContent, signInTitle);
  assert.equal(get('open-blocked').textContent, 'Settings');
  assert.equal(get('open-blocked').getAttribute('aria-label'), '打开 Settings');

  // 动态切变为 Blocked 后，先前翻译过的徽章 title 立即还原为原文，卡片 description 始终保留原文
  get('signin-badge').firstChild.data = 'Blocked';
  await frames.waitForTranslation(window);
  assert.equal(get('signin-badge').textContent, '已受阻');
  assert.equal(get('signin-badge').getAttribute('title'), signInTitle);
  assert.equal(get('signin-card-desc').textContent, signInTitle);
});

test('2.38.0 Plus Approved Sites page, shared notice, /feedback toasts and credential delete error localize cleanly', async t => {
  const { document, window } = await fixture(t, `
    <div class="settings-modal-container">
      <div id="entry-title">Approved Sites</div>
      <div id="entry-desc">Configure the websites the agent can visit or read.</div>
      <button id="back-gen">Back to General</button>
      <p id="page-desc">One list for all websites the agent can visit or read. Accessible from both General → Permissions and Browser.</p>
      <div id="site-access">Site Access</div>
      <p id="site-desc">Websites allowed, asked, or blocked for the agent. Clicking "Always allow" on a prompt adds the site here.</p>
      <input id="site-input" placeholder="e.g., example.com">
      <button id="add-site">Add site</button>
      <p id="wildcard-err">Wildcard (*) sites are not supported. Enter a specific site like example.com.</p>
      <div id="downloads-title">Browser File Downloads</div>
      <p id="downloads-desc">Allow or block sites from saving files to your computer through the built-in browser.</p>
      <p id="shared-notice" class="m-0 text-sm text-muted-foreground"></p>
      <span id="del-err">Failed to delete credential.</span>
    </div>
    <div id="toast-alone">Use /feedback on its own to open the feedback form</div>
    <div id="toast-unavail">Feedback is not available here</div>
    <div data-testid="user-input-step"><p id="authored-shared" class="m-0 text-sm text-muted-foreground"></p></div>`, {
    beforeStart(doc) {
      for (const [id, pathLabel] of [['shared-notice', 'Settings → General → Permissions'], ['authored-shared', 'Settings → General → Permissions']]) {
        const p = doc.getElementById(id);
        const span = doc.createElement('span');
        span.className = 'font-medium text-foreground';
        span.textContent = pathLabel;
        p.append(
          doc.createTextNode('Opened from '),
          span,
          doc.createTextNode(' '),
          doc.createTextNode('— edits here update the single shared list.')
        );
      }
    }
  });

  const get = id => document.getElementById(id);
  assert.equal(get('entry-title').textContent, '已批准的网站');
  assert.equal(get('entry-desc').textContent, '配置智能体可访问或读取的网站。');
  assert.equal(get('back-gen').textContent, '返回通用');
  assert.equal(get('page-desc').textContent, '用于统一管理智能体可访问或读取的所有网站列表。可从“通用 → 权限”和“浏览器”两处进入。');
  assert.equal(get('site-access').textContent, '网站访问权限');
  assert.equal(get('site-desc').textContent, '设置允许、询问或阻止智能体访问的网站。在提示框中点击“始终允许”后，会将对应网站添加到此处。');
  assert.equal(get('site-input').placeholder, '例如：example.com');
  assert.equal(get('add-site').textContent, '添加网站');
  assert.equal(get('wildcard-err').textContent, '不支持通配符 (*) 网站。请输入类似 example.com 的具体网站域名。');
  assert.equal(get('downloads-title').textContent, '浏览器文件下载');
  assert.equal(get('downloads-desc').textContent, '允许或阻止网站通过内置浏览器将文件保存到您的计算机。');
  assert.equal(get('shared-notice').textContent, '从 设置 → 通用 → 权限 打开 — 此处的编辑会更新同一份共享列表。');
  assert.equal(get('del-err').textContent, '删除凭据失败。');
  assert.equal(get('toast-alone').textContent, '请单独使用 /feedback 以打开反馈表单');
  assert.equal(get('toast-unavail').textContent, '此处暂不可用反馈功能');
  assert.equal(get('authored-shared').textContent, 'Opened from Settings → General → Permissions — edits here update the single shared list.');

  document.querySelector('[data-testid="user-input-step"]').append(get('shared-notice'));
  await settle(window);
  assert.equal(get('shared-notice').textContent, 'Opened from Settings → General → Permissions — edits here update the single shared list.');
});

test('App 2.38.0 penetrates outer [data-markdown-root] for verified suggestion cards while protecting markdown prose, third-party descriptions and user steps', async t => {
  const frames = translationFrames();
  const descSource = 'Read, draft, and edit docs.';
  const descExpected = officialPluginDescriptions[descSource].translation;
  const signInPrompt = 'Sign in to finish setting up this plugin.';
  const disabledPrompt = 'Disabled. Open the plugin page to finish setup.';
  const canonical = { id: 'antigravity-plugins-official/plugin/gdocs', marketplace: 'antigravity-plugins-official' };

  const makeMarkdownCard = (id, name, desc, actionHtml = '', badgeHtml = '') => `
    <div id="wrap-${id}" data-testid="plugin-suggestion-card" class="my-2 max-w-md rounded-xl border border-border">
      <div data-testid="customization-card" data-card-name="${name}">
        <div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-4">
          <div class="flex items-center gap-1.5 min-w-0">
            <div class="font-medium text-foreground truncate">
              <a id="open-${id}" href="#plugin" aria-label="Open ${name}">${name}</a>
            </div>
            ${badgeHtml}
          </div>
          <div id="${id}" class="text-sm text-muted-foreground truncate">${desc}</div>
        </div>
        <div class="relative z-10 flex-shrink-0 flex items-center">${actionHtml}</div>
      </div>
    </div>`;

  const { document, window } = await fixture(t, `
    <div data-testid="agent-message">
      <div id="md-root" data-markdown-root="" class="text-base leading-relaxed flex flex-col">
        <p id="md-prose-desc">${descSource}</p>
        <p id="md-prose-fake" class="text-sm text-muted-foreground truncate">${descSource}</p>
        <p id="md-prose-signin">${signInPrompt}</p>
        <span id="md-prose-badge" class="pointer-events-none">${signInPrompt}</span>
        ${makeMarkdownCard('md-official-gdocs', 'Google Docs', descSource,
          `<button id="md-add-btn" type="button" aria-label="Add Google Docs">Add</button>`,
          `<span id="md-local-badge" class="rounded-full">Local only</span>`)}
        ${makeMarkdownCard('md-third-party-gdocs', 'Google Docs', descSource)}
        ${makeMarkdownCard('md-other-id-gdocs', 'Google Docs', descSource)}
        ${makeMarkdownCard('md-missing-origin-gdocs', 'Google Docs', descSource)}
        ${makeMarkdownCard('md-signin-card', 'Settings', signInPrompt,
          `<span id="md-signin-badge" class="pointer-events-none" title="${signInPrompt}">Sign in needed</span>`)}
        ${makeMarkdownCard('md-disabled-card', 'Settings', disabledPrompt,
          `<span id="md-disabled-badge" class="pointer-events-none" title="${disabledPrompt}">Disabled</span>`)}
        ${makeMarkdownCard('md-blocked-card', 'Settings', signInPrompt,
          `<span id="md-blocked-badge" class="pointer-events-none" title="${signInPrompt}">Blocked</span>`)}
        <div data-testid="plugin-card-fallback" id="md-fallback">Suggested plugin: <a href="customization://test/foo"><code>test/foo</code></a></div>
      </div>
    </div>
    <div data-testid="user-input-step">
      <div data-markdown-root="">
        ${makeMarkdownCard('user-step-gdocs', 'Google Docs', descSource,
          `<span id="user-step-badge" class="pointer-events-none" title="${signInPrompt}">Sign in needed</span>`)}
      </div>
    </div>`, {
    pluginDescriptions: true,
    beforeStart(doc) {
      frames.beforeStart(doc);
      const makeRoot = () => {
        const root = { tag: 3 };
        root.stateNode = { current: root };
        return root;
      };
      const attachSuggestionFiber = (descId, o3Props) => {
        const el = doc.getElementById(descId);
        const card = el.closest('[data-testid="customization-card"]');
        const wrap = el.closest('[data-testid="plugin-suggestion-card"]');
        const root = makeRoot();
        const wrapFiber = { stateNode: wrap, return: root };
        const owner = {
          memoizedProps: { name: card.getAttribute('data-card-name'), description: el.textContent, ...o3Props },
          return: wrapFiber
        };
        el.__reactFiber$fixture = {
          stateNode: el,
          memoizedProps: { children: { props: { text: el.textContent } } },
          return: { stateNode: el.parentElement, return: { stateNode: card, return: owner } }
        };
      };
      const pluginRoute = '/customizations/plugins/$pluginId';
      attachSuggestionFiber('md-official-gdocs', { to: pluginRoute, search: canonical });
      attachSuggestionFiber('md-third-party-gdocs', { to: pluginRoute, search: { ...canonical, marketplace: 'third-party' } });
      attachSuggestionFiber('md-other-id-gdocs', { to: pluginRoute, search: { ...canonical, id: 'antigravity-plugins-official/plugin/other' } });
      attachSuggestionFiber('md-missing-origin-gdocs', { to: pluginRoute, search: undefined });
      attachSuggestionFiber('md-signin-card', { to: pluginRoute, search: { marketplace: 'third-party', id: 'third-party/plugin/settings' } });
      attachSuggestionFiber('md-disabled-card', { to: pluginRoute, search: { marketplace: 'third-party', id: 'third-party/plugin/settings' } });
      attachSuggestionFiber('user-step-gdocs', { to: pluginRoute, search: canonical });
    }
  });

  const get = id => document.getElementById(id);
  // 正例：真实 Markdown 包裹下，经官方目录、ID 与完整原文核验的 gdocs 卡片短介绍、Open 标签、Local only 和 Add 按钮全部汉化
  assert.equal(get('md-official-gdocs').textContent, descExpected);
  assert.equal(get('open-md-official-gdocs').textContent, 'Google Docs');
  assert.equal(get('open-md-official-gdocs').getAttribute('aria-label'), '打开 Google Docs');
  assert.equal(get('md-local-badge').textContent, '仅限本地');
  assert.equal(get('md-add-btn').textContent, '添加');
  assert.equal(get('md-add-btn').getAttribute('aria-label'), '添加 Google Docs');
  assert.equal(get('md-fallback').firstChild.nodeValue.trim(), '推荐插件：');
  assert.equal(get('md-fallback').querySelector('code').textContent, 'test/foo');

  // 反例：第三方目录、不同插件 ID、缺来源、普通 Markdown 正文及用户输入区包裹的同文全部保留英文
  assert.equal(get('md-third-party-gdocs').textContent, descSource);
  assert.equal(get('md-other-id-gdocs').textContent, descSource);
  assert.equal(get('md-missing-origin-gdocs').textContent, descSource);
  assert.equal(get('md-prose-desc').textContent, descSource);
  assert.equal(get('md-prose-fake').textContent, descSource);
  assert.equal(get('md-prose-signin').textContent, signInPrompt);
  assert.equal(get('md-prose-badge').textContent, signInPrompt);
  assert.equal(get('user-step-gdocs').textContent, descSource);
  assert.equal(get('user-step-badge').textContent, 'Sign in needed');
  assert.equal(get('open-user-step-gdocs').getAttribute('aria-label'), 'Open Google Docs');

  // 同文正反例：第三方卡片上的 Sign in needed / Disabled 内置徽章固定 title 翻译，但卡片 description 作者简介即使逐字相同也保留原文
  assert.equal(get('md-signin-badge').textContent, '需要登录');
  assert.equal(get('md-signin-badge').getAttribute('title'), '登录以完成此插件的设置。');
  assert.equal(get('md-signin-card').textContent, signInPrompt);
  assert.equal(get('md-disabled-badge').textContent, '已禁用');
  assert.equal(get('md-disabled-badge').getAttribute('title'), '已禁用。请打开插件页面以完成配置。');
  assert.equal(get('md-disabled-card').textContent, disabledPrompt);
  assert.equal(get('md-blocked-badge').textContent, '已受阻');
  assert.equal(get('md-blocked-badge').getAttribute('title'), signInPrompt);
  assert.equal(get('md-blocked-card').textContent, signInPrompt);

  // Markdown 容器内动态切换为 Blocked 后立即还原徽章 title 为原文，作者简介始终保持原文
  get('md-signin-badge').firstChild.data = 'Blocked';
  await frames.waitForTranslation(window);
  assert.equal(get('md-signin-badge').textContent, '已受阻');
  assert.equal(get('md-signin-badge').getAttribute('title'), signInPrompt);
  assert.equal(get('md-signin-card').textContent, signInPrompt);
});


test('App 2.39.0 localizes plan selection, Computer Live, snooze presets without half-translation, and preserves user prose', async t => {
  const { document } = await fixture(t, `
    <div data-testid="select-plan-screen">
      <h1 id="p-title">Select plan</h1>
      <div id="p-sso">Use enterprise SSO</div>
      <div id="p-brand">Gemini Enterprise</div>
    </div>
    <div data-testid="computer-live-pane">
      <div id="c-starting">Starting computer view…</div>
      <div id="c-locked">Screen is locked</div>
      <div id="c-steps">3 computer steps</div>
    </div>
    <div data-testid="conversation-snooze-menu">
      <span id="s-1h">In 1 hour</span>
      <span id="s-3h">In 3 hours</span>
      <span id="s-mon">Mon 9:00 AM</span>
      <span id="s-wake">Waking in 1 hour.</span>
      <span id="s-until">Until Tomorrow, 9:00 AM.</span>
    </div>
    <div data-testid="quota-banner">
      <div id="q-reset">Your quota for Gemini 2.5 Pro will reset on 2026-12-08 10:00. Switch to another available model to continue.</div>
      <div id="q-credits">You need at least 50 AI Credits to send messages. To continue using Gemini 2.5 Pro now, purchase more AI Credits.</div>
    </div>
    <div data-testid="review-banner">
      <span id="r-skill">Review skill before installing</span>
      <span id="r-plugin">Review plugin before installing</span>
    </div>
    <div data-testid="agent-message">
      <div data-markdown-root="">
        <p id="u-snooze">In 1 hour</p>
        <p id="u-plan">Select plan</p>
      </div>
    </div>`);

  const text = id => document.getElementById(id).textContent;
  assert.equal(text('p-title'), '选择方案');
  assert.equal(text('p-sso'), '使用企业 SSO 登录');
  assert.equal(text('p-brand'), 'Gemini Enterprise');
  assert.equal(text('c-starting'), '正在启动电脑视图…');
  assert.equal(text('c-locked'), '屏幕已锁定');
  assert.equal(text('c-steps'), '3 个电脑操作步骤');
  assert.equal(text('s-1h'), '1 小时后');
  assert.equal(text('s-3h'), '3 小时后');
  assert.equal(text('s-mon'), '周一 上午 9:00');
  assert.equal(text('s-wake'), '将在 1 小时后唤醒。');
  assert.equal(text('s-until'), '休眠至明天 上午 9:00。');
  assert.equal(text('q-reset'), '您的 Gemini 2.5 Pro 额度将于 2026-12-08 10:00 重置。请切换至其他可用模型以继续。');
  assert.equal(text('q-credits'), '至少需要 50 AI 积分才能发送消息。若要立即继续使用 Gemini 2.5 Pro，请购买更多 AI 积分。');
  assert.equal(text('r-skill'), '安装前审查技能');
  assert.equal(text('r-plugin'), '安装前审查插件');
  assert.equal(text('u-snooze'), 'In 1 hour');
  assert.equal(text('u-plan'), 'Select plan');
});

const { mixedSamples } = require('./fixtures/app-2.41.1-ui.json');

// Replay text after host formatting, without running upstream JS or changing
// feature flags. audit:ui checks the source messages against both catalogs.
function paintLocale(doc, locale) {
  doc.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  for (const [id, sample] of Object.entries(mixedSamples)) {
    const control = doc.getElementById(id);
    const label = sample.rendered?.[locale] ?? sample[locale];
    if (id === 'refresh' || id === 'forkMessage') control.setAttribute('aria-label', label);
    if (id === 'refresh') control.title = label;
    else if (control.firstChild) control.firstChild.data = label;
    else control.textContent = label;
  }
}

for (const [host, options] of [
  ['desktop', { desktopBundle: true, url: 'http://127.0.0.1:1500/' }],
  ['VS Code Webview', { webview: true, url: 'http://127.0.0.1:5168/' }]
]) {
  test('2.42 file and action confirmation labels leave filenames and receipt values untouched on ' + host, async t => {
    const { document } = await fixture(t, `
      <div data-testid="agent-response">
        <div data-testid="inline-permission-card" data-permission-action="browser_upload">
          <dl data-testid="permission-upload-details">
            <dt>Files</dt><dd>
              <span data-testid="permission-upload-file-label" title="Settings"><span data-testid="permission-upload-file-stem">Settings</span></span>
              <span data-testid="permission-upload-file-path" title="Import"><span>New</span></span>
              <span data-testid="permission-upload-scroll-hint">Scroll to view more files</span>
            </dd>
            <dt>To</dt><dd>Settings</dd>
          </dl>
        </div>
      </div>
      <div data-testid="computer-confirmation-card" data-permission-surface="outlined">
        <span class="font-semibold text-foreground leading-snug break-words">Send in Settings</span>
        <dl><dt>Control</dt><dd>Settings</dd><dt>In</dt><dd>Native audio dictation</dd>
          <dt>Message</dt><dd>Update all</dd></dl>
        <div data-testid="computer-confirmation-agent">Agent note: Settings</div>
      </div>
      <span data-testid="computer-app-policy"><span class="truncate text-compact text-foreground">Settings</span>
        <span data-testid="computer-app-policy-path" dir="ltr"><bdi>Settings</bdi></span>
        <span data-testid="computer-app-policy-signer">Signed by Settings</span></span>
      <div data-testid="user-input-step"><span data-testid="computer-app-policy-signer">Signed by Settings</span></div>`, options);
    const get = id => document.querySelector('[data-testid="' + id + '"]');
    assert.deepEqual([...document.querySelectorAll('dt')].map(el => el.textContent), ['文件', '目标', '控件', '位于', '消息']);
    assert.equal(get('permission-upload-file-label').title, 'Settings');
    assert.equal(get('permission-upload-file-stem').textContent, 'Settings');
    assert.equal(get('permission-upload-file-path').textContent, 'New');
    assert.equal(get('permission-upload-scroll-hint').textContent, '滚动查看更多文件');
    assert.deepEqual([...document.querySelectorAll('dd')].slice(1).map(el => el.textContent),
      ['Settings', 'Settings', 'Native audio dictation', 'Update all']);
    assert.equal(get('computer-confirmation-card').firstElementChild.textContent, '在 Settings 中发送');
    assert.equal(get('computer-confirmation-agent').textContent, '智能体备注：Settings');
    assert.equal(get('computer-app-policy').firstElementChild.textContent, 'Settings');
    assert.equal(get('computer-app-policy-path').textContent, 'Settings');
    assert.equal(get('computer-app-policy-signer').textContent, '签名者：Settings');
    assert.equal(get('user-input-step').textContent, 'Signed by Settings');
  });

  test('2.42 cost controls and activity summaries preserve prices, window names and intents on ' + host, async t => {
    const { window, document } = await fixture(t, `
      <button data-tooltip-id="cost" aria-label="Cost summary: Turn: 1.2K/93 $0.033 · Tot: 1.0M/124 $2.00"></button>
      <div class="flex flex-col gap-1.5 font-mono text-[11px]">
        <span class="font-semibold flex items-center">Grand Total ($2.0000)</span>
        <div class="grid gap-x-3 pl-2 text-secondary-foreground"><span>Input:</span><span>Thinking:</span><span>Generations:</span></div>
        <div class="relative group/cost-tooltip"><span class="font-medium block mb-0.5" id="model">Settings <span class="font-normal opacity-70">· estimated</span></span>
          <div id="rate">Input: <span class="tabular-nums">~$0.12</span> / 1M tokens</div>
        </div>
      </div>
      <span data-testid="computer-subagent-label">Using computer · 2 apps · Settings (12s)</span>
      <button data-testid="computer-live-window-tab" data-tab-kind="live" role="tab" title="Settings" aria-label="Settings, live"><span class="truncate">Settings</span></button>
      <span>Input</span><pre>Turn: 1.2K/93 $0.033</pre>`, options);
    const get = s => document.querySelector(s);
    assert.equal(get('button').getAttribute('aria-label'), '费用摘要：本轮：1.2K/93 $0.033 · 总计：1.0M/124 $2.00');
    assert.equal(get('.font-semibold').textContent, '总计 ($2.0000)');
    assert.deepEqual([...document.querySelectorAll('.grid span')].map(e => e.textContent), ['输入：', '思考：', '生成次数：']);
    assert.equal(get('#rate').textContent, '输入： ~$0.12 / 百万 Token');
    assert.equal(get('#model').textContent, 'Settings · 估算');
    const price = get('#rate span');
    price.firstChild.nodeValue = '$1.00';
    const summary = get('[data-testid="computer-subagent-label"]');
    assert.equal(summary.textContent, '正在使用计算机 · 2 个应用 · Settings（12 秒）');
    summary.firstChild.nodeValue = 'Using computer · Thinking (14s)…';
    await settle(window);
    assert.equal(summary.textContent, '正在使用计算机 · 思考中（14 秒）…');
    assert.equal(get('#rate').textContent, '输入： $1.00 / 百万 Token');
    assert.equal(get('#rate span'), price);
    assert.equal(get('[role="tab"]').getAttribute('aria-label'), 'Settings，实时');
    assert.equal(get('[role="tab"]').title, 'Settings');
    assert.equal(get('[role="tab"]').textContent, 'Settings');
    assert.equal(get('button + span').textContent, 'Input');
    assert.equal(get('pre').textContent, 'Turn: 1.2K/93 $0.033');
  });

  test('2.42 media, permission, MCP and project labels preserve authored values on ' + host, async t => {
    const { document } = await fixture(t, `
      <div data-testid="zoomable-media-viewport">
        <div data-testid="media-viewport-toolbar">
          <button data-testid="media-mode-annotate">Annotate</button><button data-testid="media-mode-pan">Pan</button>
          <button data-testid="media-toggle-checkerboard" aria-label="Toggle checkerboard background">Grid</button>
          <button data-testid="media-zoom-fit">Fit</button>
        </div>
        <button data-testid="media-zoom-reset" aria-label="Zoom 125%, reset to fit"></button>
      </div>
      <div class="md-image-strip" data-testid="image-strip" data-layout="row">
        <button data-media-kind="image" data-testid="image-strip-tile" aria-label="Open image 1 of 3, Settings, 2 more" title="Settings">
          <span class="absolute inset-0 font-semibold">+2</span>
        </button>
      </div>
      <span data-testid="compact-media-caption">Retry</span>
      <div data-testid="agent-message"><button data-testid="mcp-elicitation-arguments-toggle" aria-label="Show tool arguments"><span>Show tool arguments</span></button>
        <p>Show tool arguments</p><pre>Show tool arguments</pre></div>
      <span class="inline-block">Also saved in <button data-testid="credentials-project-links-raw_secret">Settings</button></span>
      <span data-testid="credentials-project-links-raw_secret-option-sample" class="truncate">Import (archived)</span>
      <span class="inline-block">Also saved in <button data-testid="credentials-project-links-network_secret"><span class="underline">2 projects</span></button></span>
      <button data-testid="computer-app-policy-never">Never allow Settings</button>
      <div class="markdown-body"><button data-testid="media-mode-annotate">Annotate</button></div>
      <div data-testid="user-input-step">Grid</div>`, options);
    const get = id => document.querySelector('[data-testid="' + id + '"]');
    assert.deepEqual([...get('media-viewport-toolbar').children].map(el => el.textContent), ['标注', '平移', '网格', '适应窗口']);
    assert.equal(get('media-toggle-checkerboard').getAttribute('aria-label'), '切换棋盘格背景');
    assert.equal(get('media-zoom-reset').getAttribute('aria-label'), '缩放 125%，点击重置为适应屏幕');
    assert.equal(get('image-strip-tile').getAttribute('aria-label'), '打开第 1 张图片（共 3 张），Settings，另有 2 项');
    assert.equal(get('image-strip-tile').title, 'Settings');
    assert.equal(get('compact-media-caption').textContent, 'Retry');
    assert.equal(get('mcp-elicitation-arguments-toggle').getAttribute('aria-label'), '显示工具参数');
    assert.equal(get('mcp-elicitation-arguments-toggle').textContent, '显示工具参数');
    assert.equal(get('agent-message').querySelector('p').textContent, 'Show tool arguments');
    assert.equal(get('agent-message').querySelector('pre').textContent, 'Show tool arguments');
    assert.equal(get('credentials-project-links-raw_secret').parentElement.textContent, '还保存在 Settings');
    assert.equal(get('credentials-project-links-raw_secret-option-sample').textContent, 'Import (archived)');
    assert.equal(get('credentials-project-links-network_secret').parentElement.textContent, '还保存在 2 个项目');
    assert.equal(get('computer-app-policy-never').textContent, '始终禁止 Settings');
    assert.equal(document.querySelector('.markdown-body').textContent, 'Annotate');
    assert.equal(get('user-input-step').textContent, 'Grid');
  });

  test('2.42 mixed language controls survive repeated locale changes on ' + host, async t => {
    const samples = require('./fixtures/app-2.42.0-ui.json').mixedSamples;
    function render(doc, locale) {
      doc.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
      for (const [id, sample] of Object.entries(samples)) {
        const el = doc.getElementById(id);
        const value = (sample.rendered || sample)[locale];
        if (id === 'reset') el.setAttribute('aria-label', value);
        else if (el.firstChild) el.firstChild.data = value;
        else el.textContent = value;
      }
    }
    const { document, window } = await fixture(t, `
      <section class="settings-modal-container">
        <h2 class="uppercase tracking-wider text-muted-foreground" id="setting"></h2>
        <button data-testid="settings-nav-item-Import"><span id="section"></span></button>
        <div id="language"></div><div id="dictation"></div><div id="voice"></div><button id="pair"></button>
      </section>
      <div data-testid="plugin-updates-row" data-plugin-name="Updated">
        <span class="text-compact font-normal text-foreground truncate">Updated</span>
        <span class="text-success select-none" id="plugin"></span><button id="review"></button>
      </div>
      <div data-testid="computer-confirmation-card" data-permission-surface="outlined">
        <dl><dt id="control"></dt><dd>Import</dd></dl>
      </div>
      <button data-testid="media-zoom-reset" id="reset"></button><span id="attachment"></span>
      <div data-testid="user-input-step">Pair a new device</div>`,
    { ...options, beforeStart: doc => render(doc, 'en') });
    for (const locale of ['en', 'zh', 'en']) {
      render(document, locale);
      await settle(window);
      const get = id => document.getElementById(id);
      const labels = {
        setting: '系统', section: '导入', language: '应用界面的显示语言',
        dictation: locale === 'zh' ? '语音输入' : '听写', voice: '原生音频听写', pair: '配对新设备',
        plugin: '已更新', review: '待审查', control: '控件',
        attachment: locale === 'zh' ? '已达到 3 个附件的上限' : '附件数量已达上限（3 个）'
      };
      for (const [id, label] of Object.entries(labels)) {
        assert.equal(get(id).textContent, label, locale + ' ' + id);
      }
      assert.equal(get('reset').getAttribute('aria-label'), '缩放 150%，点击重置为适应屏幕');
      assert.equal(get('plugin').previousElementSibling.textContent, 'Updated');
      assert.equal(document.querySelector('dd').textContent, 'Import');
      assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Pair a new device');
    }
  });

  test('2.42 snooze presets, notifications and badges preserve titles on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="conversation-row-sidebar">
        <a href="#title" role="button"><span>Tomorrow</span></a>
        <span data-testid="conversation-snooze-badge" class="tabular-nums"><i></i>3h</span>
        <button data-testid="conversation-unsnooze-button" aria-label="Wake now"></button>
      </div>
      <div data-testid="conversation-snooze-preset-next_week"><span>Next week</span><span>Mon 9:00 AM</span></div>
      <div data-testid="conversation-snooze-menu-one_hour"><span>In 1 hour</span></div>
      <div data-testid="toast-notification" data-notification-tag="snooze-conversation-42">
        <span>Snoozed "Settings"</span><span class="whitespace-pre-line">Waking in 3 hours.</span>
      </div>
      <aside>Snoozed "Settings"</aside><code>Mon 9:00 AM</code>
      <p class="text-foreground break-words">Move this conversation to "Inbox"?</p>
      <div><button data-testid="confirm-move-conversation-project">Move</button></div>
      <div data-testid="toast-notification" data-notification-tag="resolve-conversation-1"><span>Resolved "Snooze"</span></div>
      <div data-testid="user-input-step"><span data-testid="conversation-snooze-badge" class="tabular-nums">3h</span>Set up my environment</div>
      <button>Set up Google Drive</button><p>Set up my environment</p>`, options);
    const byId = id => document.querySelector('[data-testid="' + id + '"]');
    const badge = byId('conversation-snooze-badge');
    const toast = byId('toast-notification');
    assert.equal(badge.lastChild.data, '3 小时');
    assert.equal(document.querySelector('a').textContent, 'Tomorrow');
    assert.equal(byId('conversation-unsnooze-button').getAttribute('aria-label'), '立即唤醒');
    assert.deepEqual([...byId('conversation-snooze-preset-next_week').children].map(el => el.textContent), ['下周', '周一 9:00']);
    assert.equal(byId('conversation-snooze-menu-one_hour').textContent, '1 小时后');
    assert.equal(toast.firstElementChild.textContent, '已延后“Settings”');
    assert.equal(toast.lastElementChild.textContent, '将在 3 小时后唤醒。');
    assert.equal(document.querySelector('aside').textContent, 'Snoozed "Settings"');
    assert.equal(document.querySelector('aside + code').textContent, 'Mon 9:00 AM');
    assert.equal(document.querySelector('p.break-words').textContent, '要将此会话移至“Inbox”吗？');
    assert.equal(byId('confirm-move-conversation-project').textContent, '移动');
    assert.equal(document.querySelector('[data-notification-tag^="resolve-conversation-"]').textContent, '已将“Snooze”标为已解决');
    assert.equal(byId('user-input-step').textContent, '3hSet up my environment');
    assert.equal(document.querySelector('body > button').textContent, '设置 Google Drive');
    assert.equal(document.querySelector('button + p').textContent, '设置我的环境');
    badge.lastChild.data = '45m';
    toast.lastElementChild.textContent = 'Until Mon 9:00 AM.';
    await settle(window);
    assert.equal(badge.lastChild.data, '45 分钟');
    assert.equal(toast.lastElementChild.textContent, '延后至周一 9:00。');
    for (const [raw, expected] of [['Mon', '周一'], ['Jan 1', '1 月 1 日'], ['Tomorrow', '明天'], ['Now', '现在']]) {
      badge.lastChild.data = raw;
      await settle(window);
      assert.equal(badge.lastChild.data, expected);
    }
    document.querySelector('aside').append(badge);
    await settle(window);
    assert.equal(badge.lastChild.data, 'Now');
  });

  test('2.42 media preview labels use the visible overflow count, never the caption, on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="agent-response"><div data-markdown-root class="markdown-body">
        <div class="md-image-strip" data-testid="image-strip" data-layout="row">
          <button id="count" data-testid="image-strip-tile" data-media-kind="image" aria-label="Open image 3 of 5, 2 more">
            <span class="absolute inset-0 font-semibold">+2</span>
          </button>
          <button id="literal" data-testid="image-strip-tile" data-media-kind="image" aria-label="Open image 1 of 2, Notes, 2 more"></button>
          <button data-testid="compact-media-show-more">Show 2 more</button>
        </div>
        <div class="md-image-strip" data-testid="media-link-preview-strip" data-layout="row">
          <a id="preview" data-testid="media-link-preview-tile" data-media-kind="video" aria-label="Open video preview 1 of 2, Settings" title="Settings" href="#Settings"></a>
          <button data-testid="media-link-preview-tile" data-media-kind="video" aria-label="Open image preview 2 of 2"></button>
        </div>
        <button data-testid="media-link-preview-tile" data-media-kind="image" aria-label="Open image preview 1 of 2"></button>
        <p>Open image 3 of 5, 2 more</p>
      </div></div>
      <div data-testid="user-input-step"></div>`, options);
    const get = id => document.getElementById(id);
    const label = id => get(id).getAttribute('aria-label');
    assert.equal(label('count'), '打开第 3 张图片（共 5 张），另有 2 项');
    assert.equal(label('literal'), '打开第 1 张图片（共 2 张），Notes, 2 more');
    assert.equal(document.querySelector('[data-testid="compact-media-show-more"]').textContent, '再显示 2 项');
    assert.equal(label('preview'), '打开第 1 个视频预览（共 2 个），Settings');
    assert.equal(get('preview').title, 'Settings');
    assert.equal(get('preview').getAttribute('href'), '#Settings');
    assert.equal(get('preview').nextElementSibling.getAttribute('aria-label'), 'Open image preview 2 of 2');
    assert.equal(document.querySelector('[data-markdown-root] > button').getAttribute('aria-label'), 'Open image preview 1 of 2');
    assert.equal(document.querySelector('p').textContent, 'Open image 3 of 5, 2 more');
    document.querySelector('[data-testid="user-input-step"]').append(get('count').parentNode, get('preview').parentNode);
    await settle(window);
    assert.equal(label('count'), 'Open image 3 of 5, 2 more');
    assert.equal(label('preview'), 'Open video preview 1 of 2, Settings');
    assert.equal(document.querySelector('[data-testid="compact-media-show-more"]').textContent, 'Show 2 more');
  });

  test('2.42 accessibility labels localize actions without renaming resources on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="pinned-section-header"><button id="pinned" aria-label="Pinned Actions"></button></div>
      <nav aria-label="Breadcrumb"><ol>
        <li><a href="/settings" data-testid="breadcrumb-segment" aria-label="Project: Settings" aria-describedby="hint">Settings</a>
          <span hidden id="hint">Opens the New Conversation screen for this project</span></li>
        <li><a href="/workspace" data-testid="breadcrumb-segment" aria-label="Workspace: New">New</a></li>
        <li><span role="button" data-testid="breadcrumb-segment" aria-label="Conversation: New: Settings" aria-describedby="rename"><span title="Settings">New: Settings</span></span>
          <span hidden id="rename">Edits the conversation title</span></li>
        <li><a href="/x" data-testid="breadcrumb-segment" aria-label="Project: Settings">Project: Settings</a></li>
      </ol></nav>
      <div data-testid="customization-card" data-card-name="Settings">
        <div class="font-medium text-foreground truncate">Settings</div>
        <button id="install" aria-label="Install Settings"></button>
        <button id="other" aria-label="Install Google Drive"></button>
      </div>
      <button id="plain" aria-label="Pinned Actions">Install Settings</button>
      <button id="updater" aria-label="Install Update"></button>
      <div data-testid="customization-card" data-card-name="Update">
        <button id="name" aria-label="Install Update"></button>
      </div>
      <section id="reused"></section>
      <div data-testid="user-input-step"><div data-markdown-root></div></div>`, options);
    const get = id => document.getElementById(id);
    const label = el => el.getAttribute('aria-label');
    const nav = document.querySelector('nav');
    const crumbs = [...nav.querySelectorAll('[data-testid="breadcrumb-segment"]')];
    assert.equal(label(get('pinned')), '置顶会话操作');
    assert.equal(label(nav), '导航路径');
    assert.deepEqual(crumbs.map(label), ['项目：Settings', '工作区：New', '会话：New: Settings', 'Project: Settings']);
    assert.deepEqual(crumbs.map(el => el.textContent), ['Settings', 'New', 'New: Settings', 'Project: Settings']);
    assert.equal(crumbs[2].firstChild.title, 'Settings');
    assert.equal(get('hint').textContent, '打开此项目的新建会话界面');
    assert.equal(get('rename').textContent, '编辑会话标题');
    assert.equal(label(get('install')), '安装 Settings');
    assert.equal(label(get('other')), 'Install Google Drive');
    assert.equal(label(get('plain')), 'Pinned Actions');
    assert.equal(get('plain').textContent, 'Install Settings');
    assert.equal(label(get('name')), '安装 Update');
    assert.equal(label(get('updater')), '安装更新');
    get('reused').append(get('updater'), get('name'), get('pinned'));
    const card = get('install').parentElement;
    card.dataset.cardName = 'Google Drive';
    crumbs[0].textContent = '中文项目';
    crumbs[0].setAttribute('aria-label', 'Project: 中文项目');
    await settle(window);
    assert.equal(label(crumbs[0]), '项目：中文项目');
    assert.equal(label(get('install')), 'Install Settings');
    assert.equal(label(get('other')), '安装 Google Drive');
    assert.equal(label(get('updater')), '安装更新');
    assert.equal(label(get('name')), '安装更新');
    assert.equal(label(get('pinned')), 'Pinned Actions');
    document.querySelector('[data-markdown-root]').append(nav, card, get('reused'));
    await settle(window);
    assert.equal(label(nav), 'Breadcrumb');
    assert.equal(label(crumbs[0]), 'Project: 中文项目');
    assert.equal(get('rename').textContent, 'Edits the conversation title');
    assert.equal(label(get('pinned')), 'Pinned Actions');
    assert.equal(label(get('other')), 'Install Google Drive');
  });

  test('2.42 composer labels and hidden context leave the editable value alone on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div id="composer">
        <div class="cursor-text overflow-x-hidden overflow-y-auto leading-6" role="combobox" aria-autocomplete="list" contenteditable="true" data-lexical-editor="true"
          aria-label="Message input" aria-describedby="context">Conversation: Settings</div>
        <span id="context" data-find-ignore="true">Conversation: Settings: New</span>
        <p data-lexical-placeholder="true" class="leading-6 text-foreground">Message input</p>
      </div>
      <div id="menu" role="listbox" aria-label="Typeahead menu" style="position:absolute;display:block"></div>
      <div id="otherMenu" role="listbox" aria-label="Typeahead menu"></div>
      <div id="otherEditor" role="combobox" contenteditable="true" data-lexical-editor="true"
        aria-label="Message input" aria-describedby="other">Conversation: Settings</div>
      <span id="other" data-find-ignore="true">Conversation: Settings</span>
      <div data-testid="user-input-step"></div>`, options);
    const get = id => document.getElementById(id);
    const label = el => el.getAttribute('aria-label');
    const editor = get('composer').firstElementChild;
    assert.equal(label(editor), '消息输入框');
    assert.equal(editor.textContent, 'Conversation: Settings');
    assert.equal(get('context').textContent, '会话：Settings: New');
    assert.equal(label(get('menu')), '自动补全菜单');
    assert.equal(label(get('otherMenu')), 'Typeahead menu');
    assert.equal(label(get('otherEditor')), 'Message input');
    assert.equal(get('other').textContent, 'Conversation: Settings');
    get('context').textContent = 'Conversation: 中文会话';
    await settle(window);
    assert.equal(get('context').textContent, '会话：中文会话');
    document.querySelector('[data-testid="user-input-step"]').append(get('composer'), get('menu'));
    await settle(window);
    assert.equal(label(editor), 'Message input');
    assert.equal(editor.textContent, 'Conversation: Settings');
    assert.equal(get('context').textContent, 'Conversation: 中文会话');
    assert.equal(label(get('menu')), 'Typeahead menu');
  });

  test('2.42 settings and pairing distinguish controls from names and input values on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <section class="settings-modal-container">
        <h2 class="uppercase tracking-wider text-muted-foreground">System</h2>
        <button data-testid="settings-nav-item-Import"><span>Import</span></button>
        <h2 class="font-medium truncate text-foreground flex-1">Import</h2>
        <div>Display language for the application interface</div>
        <button>System</button>
        <div data-testid="custom-mcp-server-form">
          <input value="Settings" aria-label="Header 1 name" placeholder="Header name">
          <input value="System" aria-label="Header 1 value" placeholder="Value">
          <button aria-label="Remove header 1"></button>
        </div>
      </section>
      <div data-testid="rc-pairing-modal"><span data-testid="rc-pairing-code-expiry">Expires in 2:34</span></div>
      <li data-testid="rc-device-row-test">
        <span class="truncate text-compact font-medium text-foreground">Settings</span>
        <span class="truncate text-sm text-muted-foreground">abc · Connected 3 mins ago</span>
        <button data-testid="rc-unpair-test" aria-label="Unpair Settings (abc)">Unpair</button>
      </li>
      <aside>Import</aside><input placeholder="Value" aria-label="Header 1 name">
      <pre>Display language for the application interface</pre>
      <div data-testid="user-input-step">Native audio dictation</div>`, options);
    const get = selector => document.querySelector(selector);
    assert.deepEqual([...document.querySelectorAll('section > h2, section > div, section > button')]
      .slice(0, 5).map(el => el.textContent), ['系统', '导入', '导入', '应用界面的显示语言', '跟随系统']);
    const fields = [...document.querySelectorAll('section input')];
    assert.deepEqual(fields.map(el => [el.getAttribute('aria-label'), el.placeholder, el.value]),
      [['第 1 个请求头的名称', '请求头名称', 'Settings'], ['第 1 个请求头的值', '值', 'System']]);
    assert.equal(get('section div button').getAttribute('aria-label'), '移除第 1 个请求头');
    const expiry = get('[data-testid="rc-pairing-code-expiry"]');
    assert.equal(expiry.textContent, '2:34 后过期');
    expiry.firstChild.nodeValue = 'Expires in 2:33';
    get('li span + span').firstChild.nodeValue = 'abc · Connected 1 hr ago';
    await settle(window);
    assert.equal(expiry.textContent, '2:33 后过期');
    assert.equal(get('li span').textContent, 'Settings');
    assert.equal(get('li span + span').textContent, 'abc · 1 小时前连接');
    assert.equal(get('li button').getAttribute('aria-label'), '取消与 Settings (abc) 的配对');
    assert.equal(get('aside').textContent, 'Import');
    assert.equal(get('aside + input').placeholder, 'Value');
    assert.equal(get('aside + input').getAttribute('aria-label'), 'Header 1 name');
    assert.equal(get('pre').textContent, 'Display language for the application interface');
    assert.equal(get('[data-testid="user-input-step"]').textContent, 'Native audio dictation');
  });

  test('2.42 plugin updates distinguish bundle changes, plugin names and timestamps on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <button data-testid="plugin-updates-trigger" aria-label="2 plugin updates available"></button>
      <div data-testid="plugin-updates-popover">
        <div data-testid="plugin-updates-row" data-plugin-name="Settings">
          <span class="text-compact font-normal text-foreground truncate">Settings</span>
          <span class="text-sm text-muted-foreground tabular-nums truncate">+1 added · 2 removed</span>
          <span class="text-sm leading-tight truncate">Updated in Settings</span>
          <button aria-label="Review setup for Settings">Review</button>
          <span class="text-success select-none">Updated</span>
        </div>
        <div data-testid="plugin-auto-updates-row" data-plugin-name="Updated in Settings">
          <span class="text-compact font-normal text-foreground truncate">Updated in Settings</span>
          <span class="text-sm text-muted-foreground truncate">Removed with update in Settings</span>
        </div>
      </div>
      <div id="a11y-live-announcer"><div id="a11y-live-announcer-polite">Updated Settings to 2.0</div></div>
      <p>Updated 12:41 PM</p><p>Updated Dec 18, 14:00</p><p>Updated summary</p>
      <div class="markdown-body">2 plugin updates available</div>`, options);
    const row = document.querySelector('[data-testid="plugin-updates-row"]');
    assert.equal(document.querySelector('button').getAttribute('aria-label'), '有 2 个插件可更新');
    assert.deepEqual([...row.querySelectorAll('span')].map(el => el.textContent),
      ['Settings', '新增 1 个 · 移除 2 个', '已在组合包 Settings 中更新', '已更新']);
    assert.equal(row.querySelector('button').getAttribute('aria-label'), '审查 Settings 的设置');
    assert.equal(row.nextElementSibling.firstElementChild.textContent, 'Updated in Settings');
    assert.equal(row.nextElementSibling.lastElementChild.textContent, '随组合包 Settings 更新而移除');
    const announce = document.getElementById('a11y-live-announcer-polite');
    assert.equal(announce.textContent, '已将 Settings 更新至 2.0');
    announce.textContent = 'Updated 2 plugins; 1 paused to review changes';
    row.querySelector('button').setAttribute('aria-label', 'Update Other');
    await settle(window);
    assert.equal(announce.textContent, '已更新 2 个插件，其中 1 个已暂停，等待审查更改');
    assert.equal(row.querySelector('button').getAttribute('aria-label'), 'Update Other');
    assert.deepEqual([...document.querySelectorAll('p')].map(el => el.textContent),
      ['更新于 12:41 下午', '更新于 Dec 18, 14:00', 'Updated summary']);
    assert.equal(document.querySelector('.markdown-body').textContent, '2 plugin updates available');
  });

  test('2.42 automation cards localize only verified actions inside the response on ' + host, async t => {
    const card = `<div class="md-block-card" data-testid="chat-automation-card" data-sidecar-id="sample">
      <span><button data-testid="chat-automation-card-open" aria-label="Open Settings automation details">Settings</button>
      <span>Always on · Settings</span></span>
      <span><button data-testid="chat-automation-card-enable" aria-label="Enable Settings"><span>Enable</span></button></span>
    </div>`;
    const { window, document } = await fixture(t, `
      <div data-testid="planner-response-text"><div data-markdown-root class="prose">${card}<p>Enable</p></div></div>
      <div data-testid="user-input-step">${card}</div><pre><code>${card}</code></pre>
      <div contenteditable="true">${card}</div>${card.replace('data-sidecar-id','data-other-id')}`, options);
    const [open, enable, ...protectedControls] = document.querySelectorAll('button');
    assert.equal(open.textContent, 'Settings');
    assert.equal(open.getAttribute('aria-label'), '打开自动化“Settings”的详情');
    assert.equal(open.nextElementSibling.textContent, 'Always on · Settings');
    assert.equal(enable.textContent, '启用');
    assert.equal(enable.getAttribute('aria-label'), '启用 Settings');
    assert.equal(document.querySelector('p').textContent, 'Enable');
    for (const [i, el] of protectedControls.entries()) {
      assert.equal(el.textContent, i % 2 ? 'Enable' : 'Settings');
      assert.equal(el.getAttribute('aria-label'), i % 2 ? 'Enable Settings' : 'Open Settings automation details');
    }
    enable.setAttribute('aria-label', 'Enable Something else');
    await settle(window);
    assert.equal(enable.textContent, 'Enable');
    assert.equal(enable.getAttribute('aria-label'), 'Enable Something else');
  });

  for (const [initial, next, scenario] of [['en', 'zh', 'late native Chinese'], ['zh', 'en', 'English fallback']]) {
    test('2.41 mixed language ' + host + ' handles ' + scenario + ' on reused controls', async t => {
      const { window, document } = await fixture(t, `
        <h2 id="general"></h2><button data-testid="settings-account-refresh-button" id="refresh"></button>
        <button id="newAction"></button><button id="forkMenu"></button>
        <button id="forkMessage"></button><button id="forkWorktree"></button>
        <div data-testid="upload-limit-modal"><p id="folderLimit"></p></div>
        <span class="tabular-nums text-muted-foreground" id="tokenDetail"></span>
        <div data-testid="model-selector-panel"><div data-testid="model-selector-picker-row" data-model-label="Refresh plan and quota">
          <span data-testid="model-selector-row-label">Refresh plan and quota</span>
          <span data-testid="model-selector-picker-quota"><span id="quota">0% left</span></span>
        </div><button data-testid="model-selector-custom-item" data-model-label="New">
          <span data-testid="model-selector-row-label" id="modelName">New</span></button></div>
        <div data-testid="user-input-step"><span>Fork Conversation</span><span>Fork 对话</span></div>
        <div class="markdown-body"><p>Refresh plan and quota</p><p id="proseTokens">(7,156 tokens) 35.8%</p></div>
        <pre><code>New</code></pre>`,
      { ...options, beforeStart: doc => paintLocale(doc, initial) });
      const get = id => document.getElementById(id);
      const verify = locale => {
        // The partial upstream Fork translations currently survive unchanged.
        // Keep this difference visible until a scoped correction is reviewed.
        const expected = locale === 'zh'
          ? ['常规', '新建', '分叉', 'Fork 对话', '在新 Git 工作树中 Fork']
          : ['通用', '新建', '分叉', '分叉会话', '在新 Git 工作树中分叉会话'];
        assert.deepEqual(['general', 'newAction', 'forkMenu', 'forkMessage', 'forkWorktree']
          .map(id => get(id).textContent), expected);
        assert.equal(get('forkMessage').getAttribute('aria-label'), expected[3]);
        assert.equal(get('refresh').getAttribute('aria-label'), '刷新方案和额度');
        assert.equal(get('refresh').title, '刷新方案和额度');
        assert.equal(get('folderLimit').textContent, locale === 'zh'
          ? '文件夹“Settings”中的文件数超过了 1,000 个的上限。' : '文件夹“Settings”中的文件数超过了 1 个的上限。');
        assert.equal(get('tokenDetail').textContent, locale === 'zh'
          ? '(2,577 个 Token) 12.9%' : '(7,156 个 Token) 35.8%');
        assert.equal(get('quota').textContent, locale === initial ? '剩余 0%' : '剩余 58%');
        assert.equal(get('proseTokens').textContent, '(7,156 tokens) 35.8%');
        assert.equal(get('modelName').textContent, 'New');
        assert.equal(document.querySelector('[data-testid="model-selector-row-label"]').textContent, 'Refresh plan and quota');
        assert.equal(document.querySelector('[data-testid="user-input-step"]').textContent, 'Fork ConversationFork 对话');
        assert.equal(document.querySelector('.markdown-body p').textContent, 'Refresh plan and quota');
        assert.equal(document.querySelector('code').textContent, 'New');
      };
      verify(initial);
      paintLocale(document, next);
      get('quota').firstChild.data = '58% left';
      await settle(window);
      verify(next);
      // A later render may overwrite just the remaining English attributes.
      get('refresh').setAttribute('aria-label', mixedSamples.refresh[next]);
      get('refresh').title = mixedSamples.refresh[next];
      await settle(window);
      verify(next);
    });
  }

  test('2.43 workspace trust scopes controls, tooltip and modal while protecting paths on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="folder-trust-control">
        <span data-testid="folder-trust-badge" data-tooltip-id=":r1:">Trusted (inherited)</span>
        <button data-testid="folder-untrust-btn" aria-label="Untrust C:\\Projects\\Settings">Untrust</button>
      </div>
      <div role="tooltip" id=":r1:"><div class="whitespace-pre-line">Trusted through C:\\Projects\\Settings</div></div>
      <div data-testid="workspace-trust-restricted-banner">
        <span data-testid="workspace-trust-banner-text">This project is in Restricted Mode</span>
        <button data-testid="workspace-trust-banner-trust-btn">Trust</button>
      </div>
      <div class="agy-dialog" role="dialog">
        <h2 id="dlg-title">Trust folders in Settings?</h2>
        <div data-testid="workspace-trust-modal">
          <ul data-testid="workspace-trust-folder-list" aria-label="Untrusted folders">
            <li data-testid="workspace-trust-folder" title="C:\\Projects\\Settings">C:\\Projects\\Settings</li>
          </ul>
          <button data-testid="workspace-trust-stay-restricted-btn">Stay restricted</button>
          <button data-testid="workspace-trust-confirm-btn">Trust</button>
        </div>
      </div>
      <aside id="outside">Trust</aside>
      <div data-testid="user-input-step"><button data-testid="folder-trust-btn" aria-label="Trust Settings">Trust</button></div>`, options);
    const get = selector => document.querySelector(selector);
    assert.equal(get('[data-testid="folder-trust-badge"]').textContent, '受信任（继承）');
    assert.equal(get('[data-testid="folder-untrust-btn"]').textContent, '取消信任');
    assert.equal(get('[data-testid="folder-untrust-btn"]').getAttribute('aria-label'), '取消信任 C:\\Projects\\Settings');
    assert.equal(get('[role="tooltip"] div').textContent, '通过 C:\\Projects\\Settings 获得信任');
    assert.equal(get('[data-testid="workspace-trust-banner-text"]').textContent, '此项目正处于受限模式');
    assert.equal(get('[data-testid="workspace-trust-banner-trust-btn"]').textContent, '信任');
    assert.equal(get('#dlg-title').textContent, '要信任“Settings”中的文件夹吗？');
    assert.equal(get('[data-testid="workspace-trust-folder-list"]').getAttribute('aria-label'), '不受信任的文件夹');
    assert.equal(get('[data-testid="workspace-trust-folder"]').textContent, 'C:\\Projects\\Settings');
    assert.equal(get('[data-testid="workspace-trust-folder"]').title, 'C:\\Projects\\Settings');
    assert.equal(get('[data-testid="workspace-trust-stay-restricted-btn"]').textContent, '保持受限状态');
    assert.equal(get('[data-testid="workspace-trust-confirm-btn"]').textContent, '信任');
    assert.equal(get('#outside').textContent, 'Trust');
    assert.equal(get('[data-testid="user-input-step"] button').textContent, 'Trust');
    assert.equal(get('[data-testid="user-input-step"] button').getAttribute('aria-label'), 'Trust Settings');
    // Toggle reused badge and button between trusted and untrusted states.
    get('[data-testid="folder-trust-badge"]').firstChild.data = 'Not trusted';
    get('[data-testid="folder-untrust-btn"]').setAttribute('data-testid', 'folder-trust-btn');
    get('[data-testid="folder-trust-btn"]').setAttribute('aria-label', 'Trust C:\\Projects\\Open');
    get('[data-testid="folder-trust-btn"]').firstChild.data = 'Trust';
    await settle(window);
    assert.equal(get('[data-testid="folder-trust-badge"]').textContent, '不受信任');
    assert.equal(get('[data-testid="folder-trust-btn"]').textContent, '信任');
    assert.equal(get('[data-testid="folder-trust-btn"]').getAttribute('aria-label'), '信任 C:\\Projects\\Open');
  });

  test('2.43 csv viewer translates controls and row counts while protecting table cells on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="csv-file-viewer">
        <input data-testid="csv-filter-input" placeholder="Filter rows..." aria-label="Filter rows">
        <span data-testid="csv-row-count">12 / 1,000 rows</span>
        <div data-testid="csv-scroll-viewport"><table><thead><tr><th>Settings</th><th>Open</th></tr></thead><tbody><tr><td>1 rows</td><td>Disable Word Wrap</td></tr></tbody></table></div>
      </div>
      <span id="outside-rows">12 / 1,000 rows</span>`, options);
    const get = selector => document.querySelector(selector);
    assert.equal(get('[data-testid="csv-filter-input"]').placeholder, '筛选行...');
    assert.equal(get('[data-testid="csv-filter-input"]').getAttribute('aria-label'), '筛选行');
    assert.equal(get('[data-testid="csv-row-count"]').textContent, '12 / 1,000 行');
    assert.deepEqual([...get('[data-testid="csv-scroll-viewport"]').querySelectorAll('th, td')].map(el => el.textContent),
      ['Settings', 'Open', '1 rows', 'Disable Word Wrap']);
    assert.equal(get('#outside-rows').textContent, '12 / 1,000 rows');
    get('[data-testid="csv-row-count"]').firstChild.data = '1,000 rows';
    await settle(window);
    assert.equal(get('[data-testid="csv-row-count"]').textContent, '1,000 行');
  });

  test('2.43 theme apply and Devices navigation preserve theme names and avoid global drift on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <section class="settings-modal-container">
        <button data-testid="settings-nav-item-Devices"><span>Devices</span></button>
        <h2 class="font-medium truncate text-foreground flex-1">Devices</h2>
      </section>
      <button data-testid="plugin-theme-apply" aria-label="Applied Settings">Applied</button>
      <aside id="outside-dev">Devices</aside>
      <span id="outside-applied">Applied</span>
      <div data-testid="user-input-step"><button data-testid="plugin-theme-apply" aria-label="Apply Update">Apply</button></div>`, options);
    const get = selector => document.querySelector(selector);
    assert.equal(get('button[data-testid="settings-nav-item-Devices"]').textContent, '设备');
    assert.equal(get('section h2').textContent, '设备');
    const applyBtn = get('body > button[data-testid="plugin-theme-apply"]');
    assert.equal(applyBtn.textContent, '已应用');
    assert.equal(applyBtn.getAttribute('aria-label'), '已应用 Settings');
    assert.equal(get('#outside-dev').textContent, 'Devices');
    assert.equal(get('#outside-applied').textContent, 'Applied');
    assert.equal(get('[data-testid="user-input-step"] button').textContent, 'Apply');
    assert.equal(get('[data-testid="user-input-step"] button').getAttribute('aria-label'), 'Apply Update');
    applyBtn.setAttribute('aria-label', 'Add & apply Update');
    applyBtn.firstChild.data = 'Add & apply';
    await settle(window);
    assert.equal(applyBtn.textContent, '添加并应用');
    assert.equal(applyBtn.getAttribute('aria-label'), '添加并应用 Update');
  });

  test('2.43 external media, markdown table modal and code preview toggle respect planner boundaries on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="planner-response-text">
        <div data-markdown-root class="prose">
          <div data-testid="code-block-preview-toggle" aria-label="Markdown view mode">
            <button data-testid="code-block-preview-button">Preview</button>
            <button data-testid="code-block-raw-button">Raw</button>
          </div>
          <button type="button" id="ext-inline" data-testid="external-image-placeholder" data-inline="true"
            title="https://example.com/pic.png" aria-label="Click to load from example.com — &quot;Settings&quot;">
            <bdi dir="ltr">example.com</bdi><span>·</span><span dir="auto">"Settings"</span>
          </button>
          <button type="button" id="ext-block" data-testid="external-image-placeholder"
            title="https://cdn.example.org/video.mp4" aria-label="Click to load video from cdn.example.org">
            <bdi dir="ltr">cdn.example.org</bdi><bdi dir="ltr">/video.mp4</bdi><span>Click to load video</span><span dir="auto">Video: "Open"</span>
          </button>
        </div>
      </div>
      <div data-testid="markdown-table-modal" data-markdown-root="">
        <div class="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2">
          <span class="select-none text-sm font-medium text-muted-foreground">Table</span>
          <div>
            <button data-testid="markdown-table-modal-copy" aria-label="Copy as Markdown"></button>
            <button data-testid="markdown-table-modal-close" aria-label="Close (Esc)"></button>
          </div>
        </div>
        <div data-testid="markdown-table-modal-scroll"><table><tbody><tr><td>Table</td><td>Preview</td></tr></tbody></table></div>
      </div>
      <div data-testid="user-input-step">
        <div data-markdown-root class="prose">
          <button type="button" id="ext-user" data-testid="external-image-placeholder"
            title="https://example.com/user.png" aria-label="Click to load from example.com">
            <span>Click to load image</span>
          </button>
        </div>
      </div>`, options);
    const get = selector => document.querySelector(selector);
    assert.equal(get('[data-testid="code-block-preview-toggle"]').getAttribute('aria-label'), 'Markdown 视图模式');
    assert.equal(get('[data-testid="code-block-preview-button"]').textContent, '预览');
    assert.equal(get('[data-testid="code-block-raw-button"]').textContent, '原始内容');
    assert.equal(get('#ext-inline').getAttribute('aria-label'), '点击从 example.com 加载 — "Settings"');
    assert.equal(get('#ext-inline').title, 'https://example.com/pic.png');
    assert.equal(get('#ext-inline bdi').textContent, 'example.com');
    assert.equal(get('#ext-inline span[dir="auto"]').textContent, '"Settings"');
    assert.equal(get('#ext-block').getAttribute('aria-label'), '点击从 cdn.example.org 加载视频');
    assert.equal(get('#ext-block span:not([dir])').textContent, '点击加载视频');
    assert.equal(get('#ext-block span[dir="auto"]').textContent, 'Video: "Open"');
    assert.equal(get('[data-testid="markdown-table-modal"] > div.border-b > span').textContent, '表格');
    assert.equal(get('[data-testid="markdown-table-modal-copy"]').getAttribute('aria-label'), '复制为 Markdown');
    assert.equal(get('[data-testid="markdown-table-modal-close"]').getAttribute('aria-label'), '关闭 (Esc)');
    assert.deepEqual([...get('[data-testid="markdown-table-modal-scroll"]').querySelectorAll('td')].map(el => el.textContent),
      ['Table', 'Preview']);
    assert.equal(get('#ext-user').getAttribute('aria-label'), 'Click to load from example.com');
    assert.equal(get('#ext-user span').textContent, 'Click to load image');
    // Verify copy button updates aria-label dynamically and reparenting restores protection.
    get('[data-testid="markdown-table-modal-copy"]').setAttribute('aria-label', 'Copied to clipboard');
    get('[data-testid="user-input-step"]').append(get('#ext-block'));
    await settle(window);
    assert.equal(get('[data-testid="markdown-table-modal-copy"]').getAttribute('aria-label'), '已复制到剪贴板');
    assert.equal(get('#ext-block').getAttribute('aria-label'), 'Click to load video from cdn.example.org');
    assert.equal(get('#ext-block span:not([dir])').textContent, 'Click to load video');
  });

  test('2.43 official plugin descriptions include new cad, deep-review, github and stitch entries on ' + host, async t => {
    const entries = [
      ['cad', 'antigravity-plugins-official', "Build 3D CAD models, PCBs & physics sims with a live 3D viewer — parametric parts, 2D DXF/DWG, schematics, FEA/CFD/SPICE, 3D printing & renders. Runs free local open-source tools or connects to licensed workstation & cloud CAD/ECAD/CAE/BIM."],
      ['deep-review', 'antigravity-plugins-official', "Interactive Deep Review manuscript and margin-comments viewer inside Antigravity with PDF bounding-box highlights, citation repair, live chat follow-up, and safe manuscript revisions."],
      ['github', 'antigravity-plugins-official', "Review pull requests, triage issues, debug GitHub Actions runs, and call the GitHub API from your AI tools. Sets up the official gh CLI for you."],
      ['stitch', 'antigravity-plugins-official', "Explore designs on a live canvas from a prompt or running app, iterate visually, and build into code."],
      ['gemini-api', 'antigravity-plugins-official', "Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Embeddings and File Search RAG, Genie 4 interactive worlds, and Gemini API CLI, including text, image, video, speech, and music generation, managed agents, and real-time multimodal streaming."]
    ];
    for (const [plugin, marketplace, source] of entries) {
      assert.equal(officialPluginDescriptions[source]?.plugin, plugin);
      assert.ok(officialPluginDescriptions[source]?.translation);
      assert.equal(officialPluginDescriptions[source].marketplace ?? 'antigravity-plugins-official', marketplace);
    }
    const [, , githubSource] = entries[2];
    const { document } = await fixture(t, `
      <div data-testid="customizations-marketplace">
        <div id="ok-card" data-testid="customization-card" data-card-name="GitHub">
          <div id="ok-desc" class="text-sm text-muted-foreground truncate"><span class="font-semibold text-foreground">${githubSource}</span></div>
        </div>
        <div id="bad-card" data-testid="customization-card" data-card-name="GitHub">
          <div id="bad-desc" class="text-sm text-muted-foreground truncate"><span class="font-semibold text-foreground">${githubSource}</span></div>
        </div>
      </div>`, {
      ...options,
      pluginDescriptions: true,
      beforeStart(doc) {
        const makeFiber = (el, card, mp, id) => {
          const root = { tag: 3 };
          root.stateNode = { current: root };
          const owner = { memoizedProps: { description: githubSource, name: 'GitHub', to: '/customizations/plugins/$pluginId', search: { marketplace: mp, id: mp + '/plugin/' + id } }, return: root };
          const cardFiber = { stateNode: card, return: owner };
          el.__reactFiber$fixture = { stateNode: el, memoizedProps: { children: { props: { text: githubSource } } }, return: cardFiber };
        };
        makeFiber(doc.getElementById('ok-desc'), doc.getElementById('ok-card'), 'antigravity-plugins-official', 'github');
        makeFiber(doc.getElementById('bad-desc'), doc.getElementById('bad-card'), 'antigravity-plugins-partners', 'github');
      }
    });
    assert.equal(
      document.getElementById('ok-desc').textContent,
      officialPluginDescriptions[githubSource].translation
    );
    assert.equal(document.getElementById('bad-desc').textContent, githubSource);
  });

  test('2.43 mixed language controls survive repeated locale changes on ' + host, async t => {
    const samples = require('./fixtures/app-2.43.0-ui.json').mixedSamples;
    const render = (doc, locale) => {
      doc.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
      for (const [id, sample] of Object.entries(samples)) {
        const el = doc.getElementById(id);
        if (!el) continue;
        const val = sample[locale];
        if (el.firstChild) el.firstChild.data = val;
        else el.textContent = val;
      }
    };
    const { document, window } = await fixture(t, `
      <section class="settings-modal-container">
        <button data-testid="settings-nav-item-Devices"><span id="devices"></span></button>
        <span id="models"></span><span id="usage"></span>
      </section>
      <div data-testid="workspace-trust-restricted-banner">
        <span data-testid="workspace-trust-banner-text" id="restricted"></span>
        <button data-testid="workspace-trust-banner-trust-btn" id="trustBtn"></button>
      </div>
      <span id="wordWrap"></span>
      <button data-testid="plugin-theme-apply" id="applied"></button>
      <div data-testid="markdown-table-modal" data-markdown-root="">
        <div class="border-b"><span id="table"></span></div>
      </div>
      <div data-testid="planner-response-text"><div data-markdown-root class="prose">
        <button data-testid="external-image-placeholder"><span id="extImg"></span></button>
      </div></div>
      <span id="rcInstances"></span>`,
    { ...options, beforeStart: doc => render(doc, 'en') });
    for (const locale of ['en', 'zh', 'en']) {
      render(document, locale);
      await settle(window);
      assert.equal(document.getElementById('devices').textContent, '设备');
      assert.equal(document.getElementById('models').textContent, locale === 'zh' ? '模型' : '模型配置');
      assert.equal(document.getElementById('usage').textContent, '用量');
      assert.equal(document.getElementById('restricted').textContent, '此项目正处于受限模式');
      assert.equal(document.getElementById('trustBtn').textContent, '信任');
      assert.equal(document.getElementById('wordWrap').textContent, '启用自动换行');
      assert.equal(document.getElementById('applied').textContent, '已应用');
      assert.equal(document.getElementById('table').textContent, '表格');
      assert.equal(document.getElementById('extImg').textContent, '点击加载图片');
      assert.equal(document.getElementById('rcInstances').textContent, '远程控制实例');
    }
  });

  test('2.43 screenshot fixes localize context panel, model info tooltips, local env switcher and sidebar offline badge on ' + host, async t => {
    const { document, window } = await fixture(t, `
      <div data-testid="context-usage-panel">
        <span id="used-single">96% used</span>
        <span id="used-split">87<!-- -->% used</span>
        <span id="used-comment">87<!-- -->% used</span>
      </div>
      <span id="outside-used">96% used</span>
      <div data-testid="model-selector-item">
        <span>Gemini Neon</span>
        <div data-tooltip-id="tip-neon"><span id="new-tag">New</span></div>
      </div>
      <div id="tip-deep" role="tooltip" class="compact-tooltip"><div class="max-w-[200px]">For most deep reasoning and complex problems</div></div>
      <div id="tip-carbon" role="tooltip" class="compact-tooltip"><div class="max-w-[200px]">For your hardest, long-horizon tasks</div></div>
      <div id="tip-helium" role="tooltip" class="compact-tooltip"><div class="max-w-[200px]">For speed and efficiency in execution tasks</div></div>
      <div id="tip-hydrogen" role="tooltip" class="compact-tooltip"><div class="max-w-[200px]">The precursor to Helium for speed and efficiency</div></div>
      <div id="tip-orch" role="tooltip" class="compact-tooltip"><div class="max-w-[200px]">Offloads routine steps to a faster executor. Same quality, fewer tokens used.</div></div>
      <button id="env-local-btn" data-testid="customizations-environment-switcher" aria-label="Plugins environment: This computer"><span class="truncate">This computer</span></button>
      <button id="env-offline-btn" data-testid="customizations-environment-switcher" aria-label="Plugins environment: This computer (Offline)"><span class="truncate">This computer</span><span>Offline</span></button>
      <div id="env-local-opt" data-testid="customizations-environment-option-local"><span class="truncate">This computer</span></div>
      <div id="env-remote-opt" data-testid="customizations-environment-option-remote-1"><span class="truncate">This computer</span></div>
      <div id="env-remote-settings" data-testid="customizations-environment-option-remote-2"><span class="truncate">Settings</span></div>
      <div data-testid="conversation-row-sidebar">
        <span id="row-title" class="truncate">Offline</span>
        <span id="row-offline" class="text-sm text-foreground opacity-60 shrink-0">Offline</span>
        <a href="#conv"><span id="row-link-offline" class="text-sm text-foreground opacity-60 shrink-0">Offline</span></a>
      </div>
      <div data-markdown-root><div data-testid="conversation-row-sidebar"><span id="md-offline" class="text-sm text-foreground opacity-60 shrink-0">Offline</span></div></div>
      <section data-testid="voice-picker">
        <div id="vp-sub">Powered by Gemini Live · You can change this in <button data-testid="voice-picker-settings-link">Settings</button> later.</div>
        <button id="vp-use" data-testid="voice-picker-use">Use Fola</button>
      </section>
      <button id="vp-use-outside">Use Fola</button>
      <div id="dup-single" class="text-foreground">Project <span class="font-semibold">claude-chinese</span> already exists for this folder. Would you like to continue using it or make a new one?</div>
      <div id="dup-multi" class="text-foreground">Project <span class="font-semibold">claude-chinese</span> already exists for this combination of folders. Would you like to continue using it or make a new one?</div>
      <button id="fb-good" aria-label="Good response"></button>
      <button id="fb-bad" aria-label="Bad response"></button>
    `, {
      ...options,
      beforeStart(doc) {
        const split = doc.getElementById('used-split');
        for (const child of [...split.childNodes]) {
          if (child.nodeType === 8) child.remove();
        }
      }
    });
    const get = id => document.getElementById(id);
    assert.equal(get('used-single').textContent, '已用 96%');
    assert.equal(get('used-split').textContent, '已用 87%');
    assert.equal(get('used-comment').textContent, '87% 已使用');
    assert.equal(get('outside-used').textContent, '96% used');
    assert.equal(get('new-tag').textContent, 'New');
    assert.equal(get('tip-deep').textContent, '适用于绝大多数深度推理与复杂问题');
    assert.equal(get('tip-carbon').textContent, '适用于最具挑战性的长周期任务');
    assert.equal(get('tip-helium').textContent, '适用于注重速度与效率的执行任务');
    assert.equal(get('tip-hydrogen').textContent, 'Helium 的前代版本，兼顾速度与效率');
    assert.equal(get('tip-orch').textContent, '将常规步骤交给更快的执行模型，在保持质量的同时减少 Token 消耗。');
    assert.equal(get('env-local-btn').textContent, '此电脑');
    assert.equal(get('env-local-btn').getAttribute('aria-label'), '插件环境：此电脑');
    assert.equal(get('env-offline-btn').querySelector('.truncate').textContent, 'This computer');
    assert.equal(get('env-offline-btn').getAttribute('aria-label'), '插件环境：This computer（离线）');
    assert.equal(get('env-local-opt').textContent, '此电脑');
    assert.equal(get('env-remote-opt').textContent, 'This computer');
    assert.equal(get('env-remote-settings').textContent, 'Settings');
    assert.equal(get('row-offline').textContent, '离线');
    assert.equal(get('row-title').textContent, 'Offline');
    assert.equal(get('row-link-offline').textContent, 'Offline');
    assert.equal(get('md-offline').textContent, 'Offline');
    assert.equal(get('vp-sub').textContent, '由 Gemini Live 提供支持 · 稍后可在 设置 中更改。');
    assert.equal(get('vp-use').textContent, '使用 Fola');
    assert.equal(get('vp-use-outside').textContent, 'Use Fola');
    get('vp-use').textContent = 'Use Settings';
    await settle(window);
    assert.equal(get('vp-use').textContent, '使用 Settings');
    get('vp-use').textContent = 'Use Arlo';
    await settle(window);
    assert.equal(get('vp-use').textContent, '使用 Arlo');
    assert.equal(get('dup-single').textContent, '项目 claude-chinese 已关联此文件夹。您希望继续使用该项目，还是新建一个？');
    assert.equal(get('dup-multi').textContent, '项目 claude-chinese 已关联这组文件夹。您希望继续使用该项目，还是新建一个？');
    assert.equal(get('fb-good').getAttribute('aria-label'), '点赞');
    assert.equal(get('fb-bad').getAttribute('aria-label'), '点踩');
    // Verify reparenting local option into a remote option restores original device label.
    const dynamicTip = document.createElement('div');
    dynamicTip.setAttribute('role', 'tooltip');
    dynamicTip.className = 'compact-tooltip';
    dynamicTip.innerHTML = '<div class="max-w-[200px]">For most deep reasoning and complex problems</div>';
    document.body.append(dynamicTip);
    get('env-remote-opt').replaceChildren(get('env-local-opt').firstElementChild);
    await settle(window);
    assert.equal(dynamicTip.textContent, '适用于绝大多数深度推理与复杂问题');
    assert.equal(get('env-remote-opt').textContent, 'This computer');
  });
}
