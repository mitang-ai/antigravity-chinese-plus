'use strict';

/**
 * 在主渲染器隔离沙箱中校验菜单项的 React Fiber 来源，仅对官方系统内置斜杠命令 (SlashCommandType.SYSTEM = 1) 放行翻译。
 * 性能设计：
 * 1. 先做 O(1) 词典与源码文本预检，非官方内置命令零 Fiber 遍历、零 Object.keys、零属性劫持；
 * 2. 仅监听 FiberRootNode.current 与命中内置命令的最小 props 路径（绝不劫持 Fiber.return 链，保护 V8 隐藏类 IC）；
 * 3. 深层 props/scopeItem 变更经 queueMicrotask 合并防抖，避免单次渲染触发事件风暴。
 * @param {Record<string, {source: string, translation: string}>} descriptions 内置斜杠命令描述词典
 */
function installBuiltinSlashDescriptionSourceCheck(descriptions, allowedOrigins) {
  const protocol = window.location && window.location.protocol;
  const hostname = window.location && window.location.hostname;
  const origin = window.location && window.location.origin;
  const isLocalHost = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
  const isAllowedForwarded = Array.isArray(allowedOrigins) && typeof origin === 'string' &&
    (protocol === 'https:' || protocol === 'http:') && allowedOrigins.indexOf(origin) !== -1;
  if (protocol !== 'vscode-webview:' && !((protocol === 'https:' || protocol === 'http:') && isLocalHost) && !isAllowedForwarded) return;

  const observedProps = typeof WeakMap === 'function' ? new WeakMap() : null;
  const observedDevtoolsHooks = typeof WeakSet === 'function' ? new WeakSet() : null;
  let dispatchingRecheck = false;
  let microtaskScheduled = false;
  let cachedFiberKey = null;

  function dispatchRecheckNow() {
    if (dispatchingRecheck) return;
    if (!document.querySelector || !document.querySelector('[data-mention-menu]')) return;
    dispatchingRecheck = true;
    try {
      document.dispatchEvent(new window.CustomEvent('agy-localization-slash-menu-recheck'));
    } catch (_) {
    } finally {
      dispatchingRecheck = false;
    }
  }

  function scheduleCoalescedRecheck() {
    if (microtaskScheduled || dispatchingRecheck) return;
    microtaskScheduled = true;
    const flush = () => {
      microtaskScheduled = false;
      dispatchRecheckNow();
    };
    if (typeof queueMicrotask === 'function') queueMicrotask(flush);
    else Promise.resolve().then(flush);
  }

  function observeObjectProperty(target, prop, immediate) {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) return;
    let seen = observedProps?.get(target);
    if (seen?.has(prop)) return;
    try {
      const desc = Object.getOwnPropertyDescriptor(target, prop);
      if (!desc || !desc.configurable || !('value' in desc)) return;
      let currentValue = desc.value;
      Object.defineProperty(target, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get() { return currentValue; },
        set(nextValue) {
          const prev = currentValue;
          currentValue = nextValue;
          if (nextValue !== prev) {
            if (immediate) dispatchRecheckNow();
            else scheduleCoalescedRecheck();
          }
        }
      });
      if (observedProps) {
        if (!seen) {
          seen = new Set();
          observedProps.set(target, seen);
        }
        seen.add(prop);
      }
    } catch (_) {}
  }

  function observeDevtoolsHook() {
    try {
      const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
      if (!hook || typeof hook.onCommitFiberRoot !== 'function') return;
      if (observedDevtoolsHooks && observedDevtoolsHooks.has(hook)) return;
      const origOnCommit = hook.onCommitFiberRoot;
      hook.onCommitFiberRoot = function (...args) {
        try { return origOnCommit.apply(this, args); }
        finally { scheduleCoalescedRecheck(); }
      };
      if (observedDevtoolsHooks) observedDevtoolsHooks.add(hook);
    } catch (_) {}
  }

  function findReactFiberKey(el) {
    if (cachedFiberKey && Object.prototype.hasOwnProperty.call(el, cachedFiberKey)) {
      return cachedFiberKey;
    }
    const keys = Object.keys(el);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].startsWith('__reactFiber$')) {
        cachedFiberKey = keys[i];
        return keys[i];
      }
    }
    return null;
  }

  function observeMinimalBuiltinCommitChain(rootFiber, matchedRowFiber) {
    observeDevtoolsHook();
    // 1. 仅监听全局 FiberRootNode.current（单应用仅 1 个对象，绝不污染 FiberNode.return 隐藏类）
    let top = rootFiber;
    while (top.return) top = top.return;
    if (top.tag === 3 && top.stateNode && typeof top.stateNode === 'object') {
      observeObjectProperty(top.stateNode, 'current', true);
    }
    // 2. 仅对已命中官方内置命令的最小 item/scopeItem 路径做合并防抖监听
    if (matchedRowFiber && matchedRowFiber.memoizedProps && Object.hasOwn(matchedRowFiber.memoizedProps, 'item')) {
      observeObjectProperty(matchedRowFiber.memoizedProps, 'item', false);
      const wrapper = matchedRowFiber.memoizedProps.item;
      if (wrapper && typeof wrapper === 'object' && wrapper.item && typeof wrapper.item === 'object') {
        observeObjectProperty(wrapper.item, 'scopeItem', false);
        const scopeItem = wrapper.item.scopeItem;
        if (scopeItem && typeof scopeItem === 'object') {
          observeObjectProperty(scopeItem, 'case', false);
          if (scopeItem.value && typeof scopeItem.value === 'object' && scopeItem.value.info && typeof scopeItem.value.info === 'object') {
            observeObjectProperty(scopeItem.value.info, 'type', false);
            observeObjectProperty(scopeItem.value.info, 'plugin', false);
          }
        }
      }
    }
  }

  function isPureRtlDescription(el) {
    return !!el && el.getAttribute?.('dir') === 'rtl' && el.firstElementChild?.getAttribute?.('dir') !== 'ltr';
  }

  function findMatchedBuiltinRowFiber(fiber, name, source) {
    let row = fiber.return;
    for (let depth = 0; row && depth < 12; row = row.return, depth++) {
      const item = row.memoizedProps?.item;
      if (!item) continue;
      const scopeItem = item?.item?.scopeItem;
      const renderInfo = typeof item.getRenderInfo === 'function' ? item.getRenderInfo() : null;
      const renderedText = renderInfo?.description?.text ?? item.customDescription;
      if (scopeItem?.case === 'slashCommand') {
        const info = scopeItem.value?.info;
        // 仅本地化官方 SYSTEM 内置命令 (type === 1)，排除第三方插件及自定义技能
        return (!!info && info.type === 1 && !info.plugin && info.name === name && renderedText === source) ? row : null;
      }
      if (scopeItem?.case === 'recipe') {
        // 官方硬编码 /btw 旁路问答工作流使用 recipe 类型，且 recipeId/title 均为 'btw'
        return (name === 'btw' && scopeItem.value?.recipeId === 'btw' &&
          scopeItem.value?.title === 'btw' && renderedText === source) ? row : null;
      }
      return null;
    }
    return null;
  }

  function hasVerifiedBuiltinSlashDescription(el, name, source, entry) {
    // O(1) 词典与源码预检：非官方内置命令立即退出，绝不触碰 DOM/Fiber
    if (!entry || entry.source !== source || isPureRtlDescription(el)) return false;
    if (!el.matches('[data-testid="menu-option-description"]') || !el.closest('[data-mention-menu]')) return false;
    const key = findReactFiberKey(el);
    let fiber = key && el[key];
    if (!fiber) return false;
    let verified = false;
    let matchedRow = null;
    let activeRootFiber = null;
    for (let i = 0; fiber && i < 2; i++, fiber = fiber.alternate) {
      let top = fiber;
      while (top.return) top = top.return;
      if (top.tag !== 3 || top.stateNode?.current !== top) continue;
      if (fiber.stateNode !== el) return false;
      matchedRow = findMatchedBuiltinRowFiber(fiber, name, source);
      if (!matchedRow) return false;
      activeRootFiber = fiber;
      verified = true;
    }
    if (verified && activeRootFiber) {
      observeMinimalBuiltinCommitChain(activeRootFiber, matchedRow);
    }
    return verified;
  }

  document.addEventListener('agy-localization-check-builtin-slash-description', event => {
    const el = event.target;
    let detail = event.detail;
    if (typeof detail === 'string') {
      try { detail = JSON.parse(detail); } catch (_) { detail = null; }
    }
    if (!detail || typeof detail.name !== 'string' || typeof detail.source !== 'string' || !el.matches) return;
    if (hasVerifiedBuiltinSlashDescription(el, detail.name, detail.source,
        Object.hasOwn(descriptions, detail.name) ? descriptions[detail.name] : null)) {
      event.preventDefault();
    }
  }, true);
}

module.exports = { installBuiltinSlashDescriptionSourceCheck };
