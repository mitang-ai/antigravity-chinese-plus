/**
 * @fileoverview Antigravity Plus 中文汉化控制台交互控制器。
 * 支持宿主深浅色自适应、四维状态全景、双引擎精细配置、VS Code 联动、缓存清理与安全回滚。
 */

(() => {
  const $ = (id) => document.getElementById(id);

  // ==================== 1. 宿主深浅色自动探测与手动切换 ====================
  const THEME_STORAGE_KEY = 'ig-theme-mode-v1';
  const THEME_ORDER = ['auto', 'light', 'dark'];
  const THEME_LABELS = { auto: '跟随软件', light: '浅色', dark: '深色' };
  const THEME_ICONS = {
    auto: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" opacity="0.28"/></svg>',
    light: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>',
    dark: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  };

  let themeMode = (() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return THEME_ORDER.includes(saved) ? saved : 'auto';
    } catch {
      return 'auto';
    }
  })();

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = 1;
  probeCanvas.height = 1;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  function detectHostTheme() {
    const rawBg = getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
    if (!rawBg) {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--background)';
    document.documentElement.appendChild(probe);
    const computed = getComputedStyle(probe).color;
    probe.remove();

    if (probeCtx && computed) {
      try {
        probeCtx.clearRect(0, 0, 1, 1);
        probeCtx.fillStyle = '#ffffff';
        probeCtx.fillStyle = computed;
        probeCtx.fillRect(0, 0, 1, 1);
        const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data;
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5 ? 'dark' : 'light';
      } catch {}
    }

    const nums = (computed.match(/[\d.]+/g) || []).map(Number);
    if (nums.length >= 3) {
      const scale = computed.startsWith('color(') ? 1 : 255;
      const [r, g, b] = nums.slice(0, 3).map((v) => v / scale);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5 ? 'dark' : 'light';
    }
    return 'light';
  }

  function applyTheme() {
    const mode = THEME_ORDER.includes(themeMode) ? themeMode : 'auto';
    const resolved = mode === 'auto' ? detectHostTheme() : mode;
    document.documentElement.dataset.themeMode = mode;
    document.documentElement.dataset.theme = resolved;
    const iconEl = $('theme-icon');
    if (iconEl) iconEl.innerHTML = THEME_ICONS[mode] || THEME_ICONS.auto;
    const btn = $('btn-theme');
    if (btn) btn.title = `切换显示主题（当前：${THEME_LABELS[mode]}，点击切换）`;
  }

  applyTheme();
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
  });
  window.addEventListener('message', (event) => {
    if (event.data?.type === 'theme-change') queueMicrotask(applyTheme);
  });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

  // ==================== 2. API 与通用交互 ====================
  const api = {
    async request(url, method = 'GET', body) {
      const fetcher = window.sidecar?.fetch ? window.sidecar.fetch : fetch;
      const opts = { method };
      if (body !== undefined) {
        opts.headers = { 'Content-Type': 'application/json' };
        opts.body = JSON.stringify(body);
      }
      const res = await fetcher(url, opts);
      return res.json();
    },
  };

  let latestSnapshot = null;
  let isBusy = false;
  let toastTimer = null;
  let modalConfirmHandler = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function setProgress(active, pct = 0, text = '') {
    const box = $('progress-box');
    const bar = $('progress-bar');
    const txt = $('progress-text');
    box.classList.toggle('hidden', !active);
    if (active) {
      bar.style.width = `${pct}%`;
      txt.textContent = text;
    }
  }

  function setDot(id, tone) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('dot-good', 'dot-warn', 'dot-info', 'dot-neutral');
    el.classList.add(`dot-${tone}`);
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setBusy(busy, label = '') {
    isBusy = busy;
    $('btn-refresh').classList.toggle('spinning', busy);
    for (const id of [
      'btn-hero-primary',
      'btn-hero-secondary',
      'btn-preserve-legacy',
      'btn-force-online',
      'btn-clear-cache',
      'btn-vscode-install',
      'btn-vscode-restore',
      'btn-restore-english',
      'btn-toggle-shortcut',
    ]) {
      const el = $(id);
      if (el) el.disabled = busy;
    }
    if (busy && label) {
      $('top-subtitle').textContent = label;
    } else if (!busy && latestSnapshot) {
      updateTopSubtitle(latestSnapshot.state);
    }
  }

  function updateTopSubtitle(state) {
    const client = state?.client || {};
    if (client.stagedState === 'ready') {
      $('top-subtitle').textContent = '新补丁已就绪 · 重启即刻切换';
    } else if (client.needsLocalUpgrade) {
      $('top-subtitle').textContent = `客户端为 v${client.installedPlusVersion} · 本地 v${state.currentPlusVersion} 待应用`;
    } else if (client.patched) {
      $('top-subtitle').textContent = '双引擎正常运行 · 自愈护航中';
    } else {
      $('top-subtitle').textContent = 'Plus 中文汉化控制台';
    }
  }

  function formatRelativeCheckTime(ts) {
    if (!ts) return '尚未检查';
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return '刚刚';
    if (diffMin < 60) return `${diffMin} 分钟前`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} 小时前`;
    return new Date(ts).toLocaleDateString('zh-CN');
  }

  function simplifyNotes(raw) {
    if (!raw) return '包含最新界面翻译补全与体验优化。';
    return String(raw)
      .replace(/^###\s*/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join('\n');
  }

  function openConfirmModal({ title, message, confirmText = '确认', cancelText = '稍后', danger = false, onConfirm }) {
    $('restart-modal-title').textContent = title;
    $('restart-modal-message').textContent = message;
    const confirmBtn = $('btn-modal-restart');
    confirmBtn.textContent = confirmText;
    confirmBtn.className = danger ? 'btn-danger' : 'btn-primary';
    $('btn-modal-later').textContent = cancelText;
    modalConfirmHandler = onConfirm || null;
    $('restart-modal').classList.remove('hidden');
  }

  function openRestartModal(title, message) {
    openConfirmModal({
      title: title || '汉化已准备好，是否立即重启？',
      message: message || '点击「立即重启软件」将通知窗口正常保存退出，几秒内自动替换并重新打开最新中文版 Antigravity。',
      confirmText: '立即重启软件',
      cancelText: '稍后手动重启',
      danger: false,
      onConfirm: () => handleRequestRestart('apply'),
    });
  }

  function closeModal() {
    $('restart-modal').classList.add('hidden');
    modalConfirmHandler = null;
  }

  // ==================== 3. 视图渲染 ====================
  function renderHero(state, lastAutoPreserve) {
    const heroCard = $('hero-card');
    const badge = $('hero-badge');
    const title = $('hero-title');
    const desc = $('hero-desc');
    const primary = $('btn-hero-primary');
    const secondary = $('btn-hero-secondary');
    const releaseBox = $('release-box');

    const client = state.client || {};
    const online = state.onlineUpdate || {};

    heroCard.classList.remove('tone-neutral', 'tone-good', 'tone-warn', 'tone-update');
    primary.classList.add('hidden');
    secondary.classList.add('hidden');
    releaseBox.classList.add('hidden');
    primary.onclick = null;
    secondary.onclick = null;

    if (client.stagedState === 'ready') {
      heroCard.classList.add('tone-warn');
      badge.textContent = '待重启生效';
      const targetVer = client.stagedMeta?.plusVersion ? ` v${client.stagedMeta.plusVersion}` : '';
      title.textContent = `新版中文补丁${targetVer}已就绪，重启即生效`;
      desc.textContent = lastAutoPreserve?.action === 'legacy_staged_created'
        ? '检测到官方刚刚更新了软件，已自动用本机词库为新版构建补丁。'
        : '预构建补丁已验真并就绪，正常重启一次 Antigravity 即可无损切换。';
      primary.textContent = '立即重启软件';
      primary.classList.remove('hidden');
      primary.onclick = () => openRestartModal();
      if (online.hasUpdate) {
        secondary.textContent = `先在线升级到 v${online.latestVersion}`;
        secondary.classList.remove('hidden');
        secondary.onclick = handleOnlineUpdate;
      } else {
        secondary.textContent = '检查新版本';
        secondary.classList.remove('hidden');
        secondary.onclick = handleCheckUpdate;
      }
      return;
    }

    if (client.needsLocalUpgrade) {
      heroCard.classList.add('tone-update');
      badge.textContent = `本地新版 v${state.currentPlusVersion}`;
      title.textContent = `运行中心已就绪 v${state.currentPlusVersion}，客户端仍为 v${client.installedPlusVersion}`;
      desc.textContent = '点击下方按钮将本机最新词库与性能引擎预装到当前客户端，重启后生效。';
      primary.textContent = `应用本地新版 v${state.currentPlusVersion}`;
      primary.classList.remove('hidden');
      primary.onclick = () => handlePreserveLegacy(true);
      secondary.textContent = '检查在线更新';
      secondary.classList.remove('hidden');
      secondary.onclick = handleCheckUpdate;
      return;
    }

    if (online.hasUpdate) {
      heroCard.classList.add('tone-update');
      badge.textContent = `发现新版 v${online.latestVersion}`;
      title.textContent = `Plus 汉化包有新版 v${online.latestVersion} 可升级`;
      desc.textContent = `当前版本 v${state.currentPlusVersion}。点击一键升级将自动下载更新并准备好重启切换。`;
      $('release-title').textContent = online.title || `v${online.latestVersion} 更新说明`;
      $('release-notes').textContent = simplifyNotes(online.releaseNotes);
      $('release-link').href = online.htmlUrl || '#';
      releaseBox.classList.remove('hidden');

      primary.textContent = `一键在线升级到 v${online.latestVersion}`;
      primary.classList.remove('hidden');
      primary.onclick = handleOnlineUpdate;
      return;
    }

    if (client.patched) {
      heroCard.classList.add('tone-good');
      badge.textContent = '运行正常';
      const installedTag = client.installedPlusVersion ? ` · Plus v${client.installedPlusVersion}` : '';
      title.textContent = `中文界面已生效${installedTag}`;
      desc.textContent = `已完整适配当前 Antigravity ${client.version || ''}，极速静态分桶引擎与双引擎翻译运行中。`;
      secondary.textContent = '检查新版本';
      secondary.classList.remove('hidden');
      secondary.onclick = handleCheckUpdate;
      return;
    }

    heroCard.classList.add('tone-warn');
    badge.textContent = '尚未启用';
    title.textContent = client.found ? '当前软件界面还是英文' : '尚未检测到桌面客户端';
    desc.textContent = client.found
      ? '官方可能刚推送了新版覆盖。点击下方按钮，立即用本机词库一键恢复中文。'
      : '请确认已安装桌面版 Antigravity 客户端后刷新重试。';
    if (client.found) {
      primary.textContent = '一键恢复中文界面';
      primary.classList.remove('hidden');
      primary.onclick = () => handlePreserveLegacy(false);
    }
    secondary.textContent = '检查新版本';
    secondary.classList.remove('hidden');
    secondary.onclick = handleCheckUpdate;
  }

  function renderMetrics(state) {
    const client = state.client || {};
    const dict = state.dictionary || {};
    const vsc = state.vscode || {};
    const hasShortcut = Boolean(state.shortcut?.exists);

    // 1. 离线精译引擎
    const exactNum = (dict.exactCount || 0).toLocaleString('en-US');
    $('metric-dict-val').textContent = `${exactNum} 词条`;
    $('metric-dict-sub').textContent = `${dict.patternCount || 0} 规则 · ${dict.slashCount || 0} 条 / 指令`;
    setDot('dot-dict', dict.exactCount > 0 ? 'good' : 'warn');

    // 2. 双引擎实时翻译
    const liveCount = (dict.liveCacheCount || 0).toLocaleString('en-US');
    $('metric-live-val').textContent = dict.liveEnabled ? `已开启 · ${liveCount} 条` : `已暂停 · ${liveCount} 条`;
    $('metric-live-sub').textContent = `本地持久化缓存 ${formatBytes(dict.liveCacheBytes)}`;
    setDot('dot-live', dict.liveEnabled ? 'good' : 'neutral');

    // 3. 纯净基线与已装补丁
    if (!client.found) {
      $('metric-backup-val').textContent = '未检测到客户端';
      $('metric-backup-sub').textContent = '未定位 app.asar';
      setDot('dot-backup', 'warn');
    } else {
      $('metric-backup-val').textContent = client.hasBackup ? '纯净备份就绪' : '待生成备份';
      const activeVer = client.installedPlusVersion ? `已装 v${client.installedPlusVersion}` : (client.patched ? '已注入' : '未注入');
      $('metric-backup-sub').textContent = `${activeVer} · ${client.stagedState === 'ready' ? '有新包待重启' : '基线安全'}`;
      setDot('dot-backup', client.hasBackup ? (client.needsLocalUpgrade ? 'info' : 'good') : 'warn');
    }

    // 4. 多端与自愈入口
    const vscText = !vsc.found ? '未装 VS Code 扩展' : (vsc.patched ? `VS Code 已汉化` : `VS Code 未汉化`);
    $('metric-eco-val').textContent = hasShortcut ? '自愈图标已就绪' : '未建自愈图标';
    $('metric-eco-sub').textContent = vscText;
    setDot('dot-eco', hasShortcut && state.runtimeReady ? 'good' : 'info');
  }

  function renderSnapshot(payload) {
    if (!payload || !payload.state) return;
    latestSnapshot = payload;
    const { state, lastAutoPreserve } = payload;
    const client = state.client || {};
    const dict = state.dictionary || {};
    const liveCfg = dict.liveConfig || {};
    const vsc = state.vscode || {};
    const manifest = state.manifest || {};
    const online = state.onlineUpdate || {};

    $('plus-ver-badge').textContent = `v${state.currentPlusVersion || '--'}`;
    $('client-ver-chip').textContent = client.found
      ? `Antigravity ${client.version || '桌面端'}`
      : '未连接桌面端';

    if (!isBusy) updateTopSubtitle(state);

    renderHero(state, lastAutoPreserve);
    renderMetrics(state);

    const checkText = formatRelativeCheckTime(online.checkedAt);
    $('check-meta').textContent = online.error
      ? `上次检查：${checkText}（网络暂不可达，可在下方高级工具切换加速源）`
      : `上次检查：${checkText} · ${online.hasUpdate ? `最新 v${online.latestVersion}` : '当前已是最新版'}`;

    // 控制开关
    $('chk-auto-preserve').checked = manifest.autoPreserveOnClientUpdate !== false;
    $('chk-auto-check').checked = manifest.autoCheckUpdates !== false;

    const liveEnabled = liveCfg.enabled !== false;
    $('chk-live-enabled').checked = liveEnabled;
    $('chk-live-plugins').checked = liveCfg.autoTranslatePluginDetails !== false;
    $('chk-live-slash').checked = liveCfg.autoTranslateSlashCommands !== false;
    $('live-sub-group').classList.toggle('disabled', !liveEnabled);
    $('live-cache-hint').textContent = `仅翻译详情页与未收录说明（本机已缓存 ${dict.liveCacheCount || 0} 条 / ${formatBytes(dict.liveCacheBytes)}）`;

    const hasShortcut = Boolean(state.shortcut?.exists);
    $('btn-toggle-shortcut').textContent = hasShortcut ? '已添加（移除）' : '添加到桌面';
    $('shortcut-desc').textContent = hasShortcut
      ? '桌面已生成「Antigravity 中文自愈版」，启动前自动校验最新补丁'
      : '从此图标打开，若官方刚升级会自动恢复中文再启动';

    // VS Code 扩展状态
    const btnVscInstall = $('btn-vscode-install');
    const btnVscRestore = $('btn-vscode-restore');
    if (!vsc.found) {
      $('vscode-desc').textContent = '未检测到本机安装 Google Antigravity VS Code 扩展';
      btnVscInstall.classList.add('hidden');
      btnVscRestore.classList.add('hidden');
    } else {
      const verLabel = vsc.version ? `v${vsc.version}` : '';
      $('vscode-desc').textContent = vsc.patched
        ? `已检测到扩展 ${verLabel}（已汉化，可一键同步最新词库或还原）`
        : `已检测到扩展 ${verLabel}（当前为英文原版，可一键汉化）`;
      btnVscInstall.textContent = vsc.patched ? '同步最新词库' : '一键汉化';
      btnVscInstall.classList.remove('hidden');
      btnVscRestore.classList.toggle('hidden', !vsc.patched);
    }

    // 镜像源高亮
    const currentMirror = (manifest.mirrorPrefix || '').trim();
    if (document.activeElement !== $('input-mirror')) {
      $('input-mirror').value = currentMirror;
    }
    document.querySelectorAll('.preset-pill').forEach((pill) => {
      pill.classList.toggle('active', (pill.dataset.mirror || '') === currentMirror);
    });

    // 回滚按钮状态
    const restoreBtn = $('btn-restore-english');
    const canRestore = Boolean(client.found && client.hasBackup && (client.patched || client.stagedState === 'ready'));
    restoreBtn.disabled = isBusy || !canRestore;
    $('restore-desc').textContent = !client.found
      ? '未检测到本地桌面客户端'
      : (!client.hasBackup
        ? '未发现官方纯净备份 app.asar.bak，出于安全已锁定回滚'
        : (client.patched || client.stagedState === 'ready'
          ? '存在已校验的纯净备份，可随时无损还原为官方英文原版'
          : '当前客户端已是英文原版，无需回滚'));

    // 脱敏技术摘要
    $('tech-summary').textContent =
      `Plus 运行中心：v${state.currentPlusVersion} ｜ 已装补丁：${client.installedPlusVersion ? 'v' + client.installedPlusVersion : (client.patched ? '已注入' : '未注入')} ｜ ` +
      `客户端：${client.version || '未知'} ｜ 词库：${dict.exactCount || 0} 精译 + ${dict.patternCount || 0} 规则 + ${dict.slashCount || 0} 斜杠指令`;
  }

  // ==================== 4. 操作处理器 ====================
  async function refreshStatus() {
    try {
      const res = await api.request('/api/status', 'GET');
      renderSnapshot(res);
    } catch (err) {
      showToast('刷新状态失败：' + err.message);
    }
  }

  async function handleCheckUpdate() {
    setBusy(true, '正在检查 Plus 新版本…');
    try {
      const res = await api.request('/api/check-update', 'POST', {});
      renderSnapshot(res);
      if (res.release?.error) {
        showToast('检查失败：' + res.release.error);
      } else if (res.release?.hasUpdate) {
        showToast(`发现新版本 v${res.release.latestVersion}`);
      } else {
        showToast('当前已是最新版本');
      }
    } catch (err) {
      showToast('检查更新出错：' + err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePreserveLegacy(force = false) {
    setBusy(true, force ? '正在用本机最新词库预构建补丁…' : '正在套用本机中文词库…');
    setProgress(true, 45, '正在解构并注入 Plus 词库与极速引擎…');
    try {
      const res = await api.request('/api/preserve-legacy', 'POST', { force });
      if (!res.ok) {
        showToast(res.error || '构建补丁失败');
        return;
      }
      setProgress(true, 100, '补丁构建与校验完成');
      renderSnapshot(res);
      if (res.needsRestart) {
        openRestartModal('最新中文补丁已就绪，是否立即重启？', '已将本机最新词库预装到客户端，重启一次即可切换生效。');
      } else {
        showToast('中文补丁已是最新状态');
      }
    } catch (err) {
      showToast('操作失败：' + err.message);
    } finally {
      setTimeout(() => setProgress(false), 600);
      setBusy(false);
    }
  }

  async function handleOnlineUpdate() {
    setBusy(true, '正在下载并安装新版汉化…');
    setProgress(true, 30, '1/3 正在从 GitHub 下载最新汉化资源包…');
    const stepTimer = setTimeout(() => {
      if (isBusy) setProgress(true, 70, '2/3 正在更新运行中心、插件并预构建补丁…');
    }, 1800);

    try {
      const res = await api.request('/api/online-update', 'POST', {
        mirrorPrefix: $('input-mirror').value.trim(),
      });
      clearTimeout(stepTimer);
      if (!res.ok) {
        setProgress(false);
        showToast('在线更新失败：' + (res.error || '请检查网络或在高级工具启用加速镜像'));
        return;
      }
      setProgress(true, 100, `3/3 已成功更新至 v${res.updatedToVersion}！`);
      renderSnapshot(res);
      showToast(`已成功升级到 v${res.updatedToVersion}`);
      if (res.needsRestart) {
        openRestartModal(
          `已升级到 v${res.updatedToVersion}，是否立即重启？`,
          '新词库和补丁都已经就绪。立即重启将安全保存当前窗口并在几秒内重新打开最新中文版 Antigravity。'
        );
      }
    } catch (err) {
      clearTimeout(stepTimer);
      setProgress(false);
      showToast('在线更新出错：' + err.message);
    } finally {
      setTimeout(() => setProgress(false), 800);
      setBusy(false);
    }
  }

  async function handleRequestRestart(mode = 'apply') {
    setBusy(true, mode === 'restore' ? '正在退出并还原英文原版…' : '正在通知客户端重启…');
    try {
      const res = await api.request('/api/request-restart', 'POST', { mode });
      if (!res.ok) {
        showToast('未能触发重启：' + (res.error || '请手动关闭后操作'));
        setBusy(false);
        return;
      }
      closeModal();
      showToast(mode === 'restore' ? '正在安全退出、无损还原英文原版并重新打开…' : '正在保存退出并自动重新打开…');
    } catch (err) {
      showToast('重启请求异常：' + err.message);
      setBusy(false);
    }
  }

  async function saveSettings(patch, toastMsg = '设置已保存') {
    try {
      const res = await api.request('/api/settings', 'POST', patch);
      renderSnapshot(res);
      showToast(toastMsg);
    } catch (err) {
      showToast('保存设置失败：' + err.message);
    }
  }

  async function saveLiveConfig(patch, toastMsg = '实时翻译配置已更新') {
    try {
      const res = await api.request('/api/live-config', 'POST', patch);
      if (res.ok) {
        renderSnapshot(res);
        showToast(toastMsg);
      } else {
        showToast(res.error || '更新配置失败');
      }
    } catch (err) {
      showToast('更新实时翻译配置失败：' + err.message);
    }
  }

  async function handleVsCodeAction(action) {
    setBusy(true, action === 'restore' ? '正在还原 VS Code 扩展…' : '正在汉化 VS Code 扩展…');
    try {
      const res = await api.request('/api/vscode', 'POST', { action });
      renderSnapshot(res);
      if (res.ok) {
        showToast(action === 'restore' ? 'VS Code 扩展已还原为英文原版（重启 VS Code 生效）' : 'VS Code 扩展汉化已更新（重启 VS Code 生效）');
      } else {
        showToast(res.error || '操作 VS Code 扩展失败');
      }
    } catch (err) {
      showToast('操作失败：' + err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyDiagnostics() {
    const s = latestSnapshot?.state;
    if (!s) {
      showToast('尚未获取到状态快照');
      return;
    }
    const safeReport = {
      product: 'antigravity-chinese-plus',
      runtimeVersion: s.currentPlusVersion,
      clientVersion: s.client?.version || null,
      clientPatched: Boolean(s.client?.patched),
      installedPlusVersion: s.client?.installedPlusVersion || null,
      hasBackup: Boolean(s.client?.hasBackup),
      stagedState: s.client?.stagedState || 'none',
      fingerprintPrefix: s.client?.fingerprint ? s.client.fingerprint.slice(0, 8) : null,
      dictionary: {
        exactCount: s.dictionary?.exactCount || 0,
        patternCount: s.dictionary?.patternCount || 0,
        slashCount: s.dictionary?.slashCount || 0,
        liveCacheCount: s.dictionary?.liveCacheCount || 0,
        liveConfig: s.dictionary?.liveConfig || null,
      },
      vscode: {
        found: Boolean(s.vscode?.found),
        patched: Boolean(s.vscode?.patched),
        version: s.vscode?.version || null,
      },
      shortcutExists: Boolean(s.shortcut?.exists),
      runtimeReady: Boolean(s.runtimeReady),
    };
    const text = JSON.stringify(safeReport, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制脱敏诊断信息（不含路径与个人隐私）');
    } catch {
      showToast('剪贴板受限，可在下方摘要查看当前版本信息');
    }
  }

  // ==================== 5. 事件绑定 ====================
  $('btn-theme').addEventListener('click', () => {
    const idx = THEME_ORDER.indexOf(themeMode);
    themeMode = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    try { localStorage.setItem(THEME_STORAGE_KEY, themeMode); } catch {}
    applyTheme();
    showToast(`显示主题：${THEME_LABELS[themeMode]}`);
  });

  $('btn-refresh').addEventListener('click', refreshStatus);
  $('btn-preserve-legacy').addEventListener('click', () => handlePreserveLegacy(true));
  $('btn-force-online').addEventListener('click', handleOnlineUpdate);
  $('btn-copy-diag').addEventListener('click', handleCopyDiagnostics);
  $('btn-vscode-install').addEventListener('click', () => handleVsCodeAction('install'));
  $('btn-vscode-restore').addEventListener('click', () => handleVsCodeAction('restore'));

  $('btn-clear-cache').addEventListener('click', () => {
    const count = latestSnapshot?.state?.dictionary?.liveCacheCount || 0;
    openConfirmModal({
      title: '清空实时翻译本地缓存？',
      message: `将清除本机已保存的 ${count} 条动态翻译记录，下次打开插件详情页时会重新按需获取译文。不会影响离线词库与聊天内容。`,
      confirmText: '确认清空',
      cancelText: '取消',
      danger: true,
      onConfirm: async () => {
        closeModal();
        setBusy(true, '正在清空实时翻译缓存…');
        try {
          const res = await api.request('/api/live-cache/clear', 'POST', {});
          if (res.ok) {
            renderSnapshot(res);
            showToast(`已清空 ${res.clearedCount || 0} 条实时翻译缓存`);
          } else {
            showToast(res.error || '清空缓存失败');
          }
        } catch (err) {
          showToast('清空失败：' + err.message);
        } finally {
          setBusy(false);
        }
      },
    });
  });

  $('btn-restore-english').addEventListener('click', () => {
    openConfirmModal({
      title: '确认还原为官方英文原版？',
      message: '将通知客户端正常保存退出，使用纯净备份 app.asar.bak 无损还原为英文原版后重新启动（实时翻译缓存与外置运行中心仍会保留，随时可再一键恢复中文）。',
      confirmText: '确认并重启还原',
      cancelText: '取消',
      danger: true,
      onConfirm: () => handleRequestRestart('restore'),
    });
  });

  $('btn-modal-later').addEventListener('click', closeModal);
  $('btn-modal-restart').addEventListener('click', () => {
    if (typeof modalConfirmHandler === 'function') modalConfirmHandler();
  });

  $('chk-auto-preserve').addEventListener('change', (e) => {
    saveSettings({ autoPreserveOnClientUpdate: e.target.checked });
  });
  $('chk-auto-check').addEventListener('change', (e) => {
    saveSettings({ autoCheckUpdates: e.target.checked });
  });

  $('chk-live-enabled').addEventListener('change', (e) => {
    saveLiveConfig(
      { enabled: e.target.checked },
      e.target.checked ? '已开启 Google 动态实时翻译' : '已暂停动态实时翻译'
    );
  });
  $('chk-live-plugins').addEventListener('change', (e) => {
    saveLiveConfig({ autoTranslatePluginDetails: e.target.checked });
  });
  $('chk-live-slash').addEventListener('change', (e) => {
    saveLiveConfig({ autoTranslateSlashCommands: e.target.checked });
  });

  document.querySelectorAll('.preset-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mirror = btn.dataset.mirror || '';
      $('input-mirror').value = mirror;
      saveSettings({ mirrorPrefix: mirror }, mirror ? '已切换至加速通道' : '已切换为直连 GitHub');
    });
  });

  $('btn-save-mirror').addEventListener('click', () => {
    saveSettings({ mirrorPrefix: $('input-mirror').value.trim() }, '下载源设置已应用');
  });

  $('btn-toggle-shortcut').addEventListener('click', async () => {
    const exists = Boolean(latestSnapshot?.state?.shortcut?.exists);
    try {
      const res = await api.request('/api/shortcut', 'POST', { action: exists ? 'remove' : 'create' });
      if (res.ok) {
        renderSnapshot(res);
        showToast(exists ? '已移除桌面快捷图标' : '已添加到桌面「Antigravity 中文自愈版」');
      } else {
        showToast(res.error || '操作快捷图标失败');
      }
    } catch (err) {
      showToast('操作失败：' + err.message);
    }
  });

  refreshStatus();
  setInterval(refreshStatus, 15000);
})();
