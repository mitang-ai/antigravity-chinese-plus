#!/usr/bin/env node
'use strict';

/**
 * 上游 PR 零缺陷清关门禁 (Upstream PR Pre-flight Quality Gate)
 *
 * 目标：在向 yiheng8023/antigravity-chinese 提交任何 PR 前执行硬核机械化清关，
 * 杜绝低质量、半成品、缺证据、越界污染或与待审 PR 冲突的提交。
 *
 * 用法：
 *   node tools/pr-preflight.js [--repo <fork-dir>] [--base origin/main]
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const UPSTREAM_REPO = 'yiheng8023/antigravity-chinese';

// 禁止带入上游纯净仓库的 Plus 专属文件前缀/关键字
const FORBIDDEN_UPSTREAM_PATHS = [
  /^core\/guardian-core\.js$/,
  /^core\/live-translate/,
  /^core\/builtin-slash-command-source\.js$/,
  /^plugins\/chinese-toolkit\//,
  /^tools\/sync-radar\.js$/,
  /^tools\/release-diff\.js$/,
  /^tools\/pr-preflight\.js$/,
  /^test\/test-guardian\.js$/,
  /^test\/test-live-translator\.js$/,
];

// 全局词典高危短词/易误伤用户正文白名单预警（若新增到全局 exact 需强制核查作用域）
const HIGH_RISK_GLOBAL_WORDS = new Set([
  'Now', 'Wait', 'Drag', 'Scroll', 'Member', 'Shared', 'Private', 'Question',
  'Reviews', 'Approval', 'Merge', 'Delete project', 'Next voice', 'Previous voice',
  'Daily limit', 'Weekly limit', '5h limit', 'Resolving link…', 'Retry', 'Open', 'Edit',
]);

function run(cmd, args, cwd) {
  try {
    return {
      ok: true,
      out: execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim(),
    };
  } catch (err) {
    return { ok: false, out: (err.stderr || err.stdout || err.message || String(err)).trim() };
  }
}

function parseArgs(argv) {
  const opts = { repo: process.cwd(), base: 'origin/main' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--repo') opts.repo = path.resolve(argv[++i]);
    else if (argv[i] === '--base') opts.base = argv[++i];
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const failures = [];
  const warnings = [];
  const passes = [];

  console.log('🛡️  === 上游 PR 零缺陷清关门禁 (PR Pre-flight Gate) ===');
  console.log(`目标仓库: ${opts.repo} | 对比基线: ${opts.base}\n`);

  // 1. 检查上游是否已有作者自己未合并的开放 PR（单发精品、零冲突排队制）
  const openPrsRes = run('gh', ['pr', 'list', '-R', UPSTREAM_REPO, '--state', 'open', '--author', '@me', '--json', 'number,title,headRefName'], opts.repo);
  if (openPrsRes.ok) {
    try {
      const openPrs = JSON.parse(openPrsRes.out);
      const curBranch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], opts.repo).out;
      const otherOpen = openPrs.filter(p => p.headRefName !== curBranch);
      if (otherOpen.length > 0) {
        failures.push(`[排队门禁] 上游已有未合并的己方 PR (${otherOpen.map(p => '#' + p.number).join(', ')})，禁止叠开新 PR 制造冲突。`);
      } else {
        passes.push('[排队门禁] 上游无其他冲突未合并 PR。');
      }
    } catch {}
  } else {
    warnings.push('[排队门禁] 无法查询 GitHub 开放 PR，请手动确认无叠开 PR。');
  }

  // 2. 检查工作区是否干净
  const st = run('git', ['status', '--short'], opts.repo);
  if (st.ok && st.out.length > 0) {
    failures.push(`[工作区门禁] 存在未提交改动：\n${st.out}`);
  } else {
    passes.push('[工作区门禁] Git 工作区干净。');
  }

  // 3. 检查与基线的改动文件范围
  const diffFilesRes = run('git', ['diff', '--name-only', `${opts.base}...HEAD`], opts.repo);
  const changedFiles = diffFilesRes.ok && diffFilesRes.out ? diffFilesRes.out.split(/\r?\n/).filter(Boolean) : [];
  if (!changedFiles.length) {
    warnings.push(`[改动范围] 相对 ${opts.base} 无新增提交改动（如在 Plus 仓库自检可忽略）。`);
  } else {
    passes.push(`[改动范围] 共变更 ${changedFiles.length} 个文件。`);
  }

  // 4. 禁止携带 Plus 专属或无关文件进上游
  const forbiddenHits = changedFiles.filter(f => FORBIDDEN_UPSTREAM_PATHS.some(re => re.test(f)));
  if (forbiddenHits.length) {
    failures.push(`[纯净边界] 检测到 Plus 专属文件渗漏：${forbiddenHits.join(', ')}`);
  } else {
    passes.push('[纯净边界] 无 Plus 专属文件渗漏。');
  }

  // 5. 来源校验文件改动必须同步检查 VS Code Webview 打包入口 (core/vscode-patch.js)
  const touchedSourceCheck = changedFiles.some(f => /^core\/.*-source\.js$/.test(f));
  if (touchedSourceCheck) {
    const touchedVsCode = changedFiles.includes('core/vscode-patch.js');
    const touchedVsCodeTest = changedFiles.includes('test/test-vscode-patch.js');
    if (!touchedVsCode || !touchedVsCodeTest) {
      failures.push('[VS Code 同步] 修改了 core/*-source.js 但未同步核验/更新 core/vscode-patch.js 与 test/test-vscode-patch.js。');
    } else {
      passes.push('[VS Code 同步] core/*-source.js 与 core/vscode-patch.js 及测试同步更新。');
    }
  }

  // 6. 运行时或词典改动必须附带回归测试（且禁止使用不稳定的裸 settle() 新断言）
  const touchedRuntimeOrDict = changedFiles.some(f => f.startsWith('core/') || f.startsWith('dict/'));
  if (touchedRuntimeOrDict) {
    const touchedTests = changedFiles.some(f => f.startsWith('test/'));
    if (!touchedTests) {
      failures.push('[回归测试] 修改了 core/ 或 dict/ 但未补充对应同文正反例回归测试。');
    } else {
      passes.push('[回归测试] 已同步补充自动化回归测试。');
    }
    const addedTestLines = run('git', ['diff', '-U0', `${opts.base}...HEAD`, '--', 'test/test-user-content.js'], opts.repo).out;
    if (/^\+.*await settle\(/m.test(addedTestLines)) {
      failures.push('[防抖动门禁] 新增测试中禁止使用脆弱的 40ms `settle(window)`，请改用确定性 `translationFrames()`。');
    } else {
      passes.push('[防抖动门禁] 新增测试未引入 `settle(window)` 定时竞态。');
    }
  }

  // 7. 检查新增全局词条是否含高危短词污染或半英半中残片
  const dictDiff = run('git', ['diff', '-U0', `${opts.base}...HEAD`, '--', 'dict/src/'], opts.repo).out;
  if (dictDiff) {
    const addedEntries = [];
    for (const line of dictDiff.split(/\r?\n/)) {
      const m = line.match(/^\+\s*"([^"]+)"\s*:\s*"([^"]+)"/);
      if (m) addedEntries.push({ key: m[1], val: m[2] });
    }
    const risky = addedEntries.filter(e => HIGH_RISK_GLOBAL_WORDS.has(e.key));
    if (risky.length) {
      failures.push(`[全局词污染] 以下高危通用短词禁止直接写入全局 dict/src：${risky.map(r => r.key).join(', ')}`);
    } else {
      passes.push('[全局词污染] 新增词条未命中高危全局短词黑名单。');
    }
    const halfZh = addedEntries.filter(e => /In \d+ 小时|Waking in \d+|安装前审查 (skill|plugin)/i.test(e.val));
    if (halfZh.length) {
      failures.push(`[防半译门禁] 检测到疑似半英半中译文：${halfZh.map(h => `${h.key}=>${h.val}`).join('; ')}`);
    } else {
      passes.push('[防半译门禁] 新增译文无已知半英半中残片。');
    }
  }

  // 8. 检查是否使用脆弱的 DevTools Hook 单点依赖
  const coreDiff = run('git', ['diff', '-U0', `${opts.base}...HEAD`, '--', 'core/'], opts.repo).out;
  if (/^\+.*__REACT_DEVTOOLS_GLOBAL_HOOK__/m.test(coreDiff) && !/FiberRoot|root\.current|Object\.defineProperty/m.test(coreDiff)) {
    warnings.push('[生产环境核查] 改动引用了 __REACT_DEVTOOLS_GLOBAL_HOOK__，请确认在普通无 DevTools 的生产环境同样可触发。');
  }

  for (const p of passes) console.log('  ✅ ' + p);
  for (const w of warnings) console.log('  ⚠️  ' + w);
  for (const f of failures) console.log('  ❌ ' + f);

  console.log('\n--- 人工必核 3 项真源铁律（自动门禁之外仍须逐项勾核） ---');
  console.log('  1. 官方实包对照：已基于最新 Windows x64 原版前端主 bundle 源码确认真实 DOM / Fiber / props 结构（零猜测）。');
  console.log('  2. 同文正反例双断言：同一句英文在“合法 UI 位置”与“用户正文/第三方/后端透传位置”必须各有一条正反断言。');
  console.log('  3. 跨平台全绿门禁：本地 `npm test` + `node tools/ui-inventory.js` 100% 零失败，且不含未验证夸大措辞。');

  if (failures.length > 0) {
    console.error(`\n🚫 清关失败：共 ${failures.length} 项硬性门禁未通过，禁止向远端推送或提交上游 PR！`);
    process.exit(1);
  }
  console.log('\n🎉 PR 预检清关门禁全部通过！');
}

main();
