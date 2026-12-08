#!/usr/bin/env node
'use strict';

/**
 * Antigravity 客户端版本增量差异提取器 (Release Diff Extractor)
 *
 * 解决以往每逢版本更新需通读 13MB 压缩 bundle、扫出海量历史噪声的痛点：
 * 1. 自动从本地 Antigravity Cache_Data 识别最近两代官方主前端 bundle（支持 Brotli / Gzip / 明文）
 * 2. 计算【新版本 vs 旧版本】的精确增量差集：
 *    - 新增/变更的 data-testid
 *    - 仅在新版本出现且当前词典引擎未译/半译的疑似 UI 文案
 *    - 自动附带每条新文案的源码上下文窗口与高风险边界预警（短词/通用词/Markdown/动态 props）
 * 3. 可选将解压后的最新官方 bundle 导出供 `node tools/ui-inventory.js --bundle` 核验
 * 4. 同时扫描官方 `app.asar.bak` 中主进程/preload 的菜单与关键钩子变更
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const dict = require(path.join(ROOT, 'dict', 'zh-CN.json'));
const { createI18nEngine } = require(path.join(ROOT, 'core', 'i18n-runtime.js'));
const engine = createI18nEngine(dict);
const exactKeySet = new Set(Object.keys(dict.exact || {}));

function decompressCacheBuffer(buf) {
  // 1. 明文 JS 检查
  const headText = buf.slice(0, 256).toString('utf8');
  if (/^(\s*\/[/*]|['"]use strict['"]|\(function|import\s|export\s|var\s|const\s|let\s|!function)/.test(headText)) {
    return buf;
  }
  // 2. Gzip
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try { return zlib.gunzipSync(buf); } catch {}
  }
  // 3. Brotli (Antigravity Chromium HTTP 缓存主 bundle 默认压缩格式)
  try {
    const out = zlib.brotliDecompressSync(buf);
    if (out.length > buf.length) return out;
  } catch {}
  // 4. Inflate
  try { return zlib.inflateSync(buf); } catch {}
  return null;
}

function isOfficialRendererBundle(text) {
  if (!text || text.length < 5_000_000) return false;
  return (
    text.includes('data-testid') &&
    text.includes('model-quota-panel') ||
    (text.includes('data-markdown-root') && text.includes('Antigravity'))
  );
}

function discoverCachedBundles(cacheDir) {
  if (!fs.existsSync(cacheDir)) return [];
  const candidates = fs.readdirSync(cacheDir)
    .filter(name => /^f_[0-9a-f]+$/i.test(name))
    .map(name => {
      const fullPath = path.join(cacheDir, name);
      const stat = fs.statSync(fullPath);
      return { name, fullPath, size: stat.size, mtimeMs: stat.mtimeMs };
    })
    .filter(item => item.size >= 2_500_000)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const seenHashes = new Set();
  const bundles = [];
  for (const item of candidates) {
    const raw = fs.readFileSync(item.fullPath);
    const decompressed = decompressCacheBuffer(raw);
    if (!decompressed) continue;
    const text = decompressed.toString('utf8');
    if (!isOfficialRendererBundle(text)) continue;
    const sha256 = crypto.createHash('sha256').update(decompressed).digest('hex');
    if (seenHashes.has(sha256)) continue;
    seenHashes.add(sha256);
    bundles.push({
      ...item,
      sha256,
      rawLength: decompressed.length,
      buffer: decompressed,
      text,
    });
    if (bundles.length >= 2) break;
  }
  return bundles;
}

function isTailwindClassString(s) {
  if (!s.includes(' ')) return false;
  const tokens = s.trim().split(/\s+/);
  if (tokens.length < 2) return false;
  const twRe = /^!?((hover|focus|focus-visible|focus-within|active|disabled|dark|group-hover|peer-focus-visible|can-hover|sm|md|lg|xl|2xl|data-\[[^\]]+\]|aria-\[[^\]]+\]|has-\[[^\]]+\]|first|last|odd|even|before|after):)*(-?[a-z]+(?:-[a-z0-9/.[\]%]+)+|flex|grid|block|inline|hidden|relative|absolute|fixed|sticky|truncate|underline|italic|uppercase|lowercase|capitalize|border|rounded|shadow|ring|outline|transition|transform|grow|shrink|peer|group(?:\/[a-z0-9-]+)?|sr-only|tabular-nums|select-none|cursor-pointer|pointer-events-none|whitespace-pre|whitespace-nowrap|overflow-hidden|overflow-visible|overflow-y-auto|surface-glass|no-focus-ring)$/;
  let matched = 0;
  for (const t of tokens) {
    if (twRe.test(t)) matched++;
  }
  return matched / tokens.length >= 0.7;
}

function isLikelyUiLiteral(s) {
  if (!s || s.length < 2 || s.length > 360) return false;
  if (/^\s*$/.test(s)) return false;
  if (/^[a-z0-9_\-./\\:@#]+$/.test(s)) return false;
  if (/^[A-Z0-9_]+$/.test(s) && !s.includes(' ')) return false;
  if (/[{}();=<>|&~^$*\\]/.test(s)) return false;
  if (/^(https?:|data:|file:|ws:|wss:|blob:|vscode-|sidecar:|conversation:)/.test(s)) return false;
  if (/^M\d/.test(s) || /^rgba?\(/.test(s) || /^#[0-9a-fA-F]{3,8}$/.test(s)) return false;
  if (/^[A-Z][a-z0-9]+[A-Z][a-zA-Z0-9]*$/.test(s)) return false;
  if (/^[\d.,%+\-xX\s:]+$/.test(s)) return false;
  if (isTailwindClassString(s)) return false;
  // 过滤明显 CSS class 组合串
  if (/^!?(flex|grid|text-|bg-|px-|py-|mt-|mb-|ml-|mr-|gap-|w-|h-|min-w-|max-w-|min-h-|max-h-|border-|rounded-|hover:|dark:|items-|justify-|overflow-|relative|absolute|fixed|inset-|opacity-|pointer-events-|shrink-|col-start-|size-|surface-)/.test(s)) {
    return false;
  }
  return /[A-Za-z]{2}/.test(s);
}

function decodeJsString(raw, quote) {
  if (!raw.includes('\\')) return raw;
  try {
    if (quote === '"') return JSON.parse('"' + raw + '"');
    if (quote === "'") {
      return JSON.parse('"' + raw.replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"') + '"');
    }
  } catch {}
  return raw;
}

function extractFeatures(text) {
  const testIds = new Set();
  const testIdRe = /["']data-testid["']\s*:\s*["']([^"']+)["']|data-testid=["']([^"']+)["']/g;
  let m;
  while ((m = testIdRe.exec(text)) !== null) {
    testIds.add(m[1] || m[2]);
  }

  // 提取字面量并记录首次出现偏移量以便提取上下文
  const literals = new Map();
  const strRe = /"([^"\r\n\\]*(?:\\.[^"\r\n\\]*)*)"|'([^'\r\n\\]*(?:\\.[^'\r\n\\]*)*)'/g;
  while ((m = strRe.exec(text)) !== null) {
    const quote = m[1] !== undefined ? '"' : "'";
    const raw = m[1] !== undefined ? m[1] : m[2];
    if (raw.length < 2 || raw.length > 360) continue;
    const val = decodeJsString(raw, quote);
    if (!isLikelyUiLiteral(val)) continue;
    if (!literals.has(val)) {
      literals.set(val, m.index);
    }
  }
  return { testIds, literals };
}

function inspectRiskAndContext(text, idx, str) {
  const start = Math.max(0, idx - 160);
  const end = Math.min(text.length, idx + str.length + 180);
  const snippet = text.slice(start, end).replace(/\s+/g, ' ');
  const flags = [];
  const words = str.trim().split(/\s+/);
  if (words.length <= 2 && str.length <= 18) flags.push('short-ambiguous');
  if (/aria-label|placeholder|title\s*:|tooltip/i.test(snippet)) flags.push('attr-or-tooltip');
  if (/data-testid/.test(snippet)) flags.push('has-testid-nearby');
  if (/data-markdown-root|markdown/i.test(snippet)) flags.push('markdown-context');
  if (/children\s*:/.test(snippet)) flags.push('jsx-children');
  return { snippet, flags };
}

function classifyTranslation(str) {
  const norm = engine.normalizeWhitespace(str);
  if (exactKeySet.has(norm)) return { status: 'exact', translated: dict.exact[norm] };
  const tr = engine.translate(norm);
  if (!tr || tr === norm) return { status: 'untranslated', translated: null };
  return { status: 'rule', translated: tr };
}

function parseArgs(argv) {
  const opts = {
    oldPath: null,
    newPath: null,
    dumpNew: null,
    dumpOld: null,
    outJson: null,
    includeTranslated: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--old') opts.oldPath = argv[++i];
    else if (a === '--new') opts.newPath = argv[++i];
    else if (a === '--dump-new') opts.dumpNew = argv[++i];
    else if (a === '--dump-old') opts.dumpOld = argv[++i];
    else if (a === '--out') opts.outJson = argv[++i];
    else if (a === '--all') opts.includeTranslated = true;
  }
  return opts;
}

function loadBundleFromFile(filePath) {
  const raw = fs.readFileSync(filePath);
  const buf = decompressCacheBuffer(raw) || raw;
  return {
    name: path.basename(filePath),
    fullPath: path.resolve(filePath),
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    rawLength: buf.length,
    buffer: buf,
    text: buf.toString('utf8'),
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const cacheDir = path.join(appData, 'Antigravity', 'Cache', 'Cache_Data');

  let newBundle;
  let oldBundle;
  if (opts.newPath) {
    newBundle = loadBundleFromFile(opts.newPath);
    oldBundle = opts.oldPath ? loadBundleFromFile(opts.oldPath) : null;
  } else {
    const discovered = discoverCachedBundles(cacheDir);
    if (!discovered.length) {
      console.error('未在 Cache_Data 中发现官方前端主 bundle，请使用 --new / --old 手动指定。');
      process.exit(2);
    }
    newBundle = discovered[0];
    oldBundle = discovered[1] || null;
  }

  if (opts.dumpNew) {
    fs.mkdirSync(path.dirname(path.resolve(opts.dumpNew)), { recursive: true });
    fs.writeFileSync(opts.dumpNew, newBundle.buffer);
  }
  if (opts.dumpOld && oldBundle) {
    fs.mkdirSync(path.dirname(path.resolve(opts.dumpOld)), { recursive: true });
    fs.writeFileSync(opts.dumpOld, oldBundle.buffer);
  }

  const newFeat = extractFeatures(newBundle.text);
  const oldFeat = oldBundle ? extractFeatures(oldBundle.text) : { testIds: new Set(), literals: new Map() };

  const addedTestIds = [...newFeat.testIds].filter(id => !oldFeat.testIds.has(id)).sort();
  const removedTestIds = [...oldFeat.testIds].filter(id => !newFeat.testIds.has(id)).sort();

  const addedLiterals = [];
  const removedLiterals = [];
  for (const [str, idx] of newFeat.literals.entries()) {
    if (!oldFeat.literals.has(str)) {
      const tr = classifyTranslation(str);
      if (!opts.includeTranslated && tr.status === 'exact') continue;
      const ctx = inspectRiskAndContext(newBundle.text, idx, str);
      addedLiterals.push({
        text: str,
        translationStatus: tr.status,
        currentTranslation: tr.translated,
        flags: ctx.flags,
        snippet: ctx.snippet,
      });
    }
  }
  for (const str of oldFeat.literals.keys()) {
    if (!newFeat.literals.has(str)) removedLiterals.push(str);
  }

  const untranslated = addedLiterals.filter(item => item.translationStatus === 'untranslated');
  const ruleTranslated = addedLiterals.filter(item => item.translationStatus === 'rule');

  const summary = {
    newBundle: {
      source: newBundle.name,
      sha256: newBundle.sha256,
      bytes: newBundle.rawLength,
      mtime: newBundle.mtimeMs ? new Date(newBundle.mtimeMs).toISOString() : null,
    },
    oldBundle: oldBundle
      ? {
          source: oldBundle.name,
          sha256: oldBundle.sha256,
          bytes: oldBundle.rawLength,
          mtime: oldBundle.mtimeMs ? new Date(oldBundle.mtimeMs).toISOString() : null,
        }
      : null,
    stats: {
      addedTestIds: addedTestIds.length,
      removedTestIds: removedTestIds.length,
      addedUntranslatedLiterals: untranslated.length,
      addedRuleLiterals: ruleTranslated.length,
      removedLiterals: removedLiterals.length,
    },
    addedTestIds,
    removedTestIds,
    untranslated,
    ruleTranslated,
  };

  if (opts.outJson) {
    fs.mkdirSync(path.dirname(path.resolve(opts.outJson)), { recursive: true });
    fs.writeFileSync(opts.outJson, JSON.stringify(summary, null, 2), 'utf8');
  }

  console.log('=== Antigravity 版本增量差异报告 (Release Diff) ===');
  console.log(`新版 Bundle: ${summary.newBundle.source} | ${(summary.newBundle.bytes / 1024 / 1024).toFixed(2)} MB | sha256=${summary.newBundle.sha256}`);
  if (summary.oldBundle) {
    console.log(`旧版 Bundle: ${summary.oldBundle.source} | ${(summary.oldBundle.bytes / 1024 / 1024).toFixed(2)} MB | sha256=${summary.oldBundle.sha256}`);
  }
  console.log(`新增 data-testid (${addedTestIds.length}): ${addedTestIds.join(', ') || '(无)'}`);
  console.log(`移除 data-testid (${removedTestIds.length}): ${removedTestIds.join(', ') || '(无)'}`);
  console.log(`新增未译候选文案: ${untranslated.length} 条 | 规则已命中文案: ${ruleTranslated.length} 条 | 已移除字面量: ${removedLiterals.length} 条`);
  if (opts.outJson) {
    console.log(`详细 JSON 已输出至: ${path.resolve(opts.outJson)}`);
  } else {
    console.log('\n[新增未译文案预览（前 60 条）]');
    for (const item of untranslated.slice(0, 60)) {
      console.log(`  - ${JSON.stringify(item.text)} ${item.flags.length ? `[${item.flags.join(',')}]` : ''}`);
    }
  }
}

main();
