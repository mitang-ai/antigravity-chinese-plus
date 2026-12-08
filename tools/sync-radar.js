#!/usr/bin/env node
'use strict';

/**
 * Antigravity 多仓库与本机客户端同步雷达 (Sync Radar)
 * 一键探测：本机客户端版本与补丁状态、外置 Guardian 版本、上游最新提交/Tag、Fork 同步差与开放 PR 状态。
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const UPSTREAM_REPO = 'yiheng8023/antigravity-chinese';
const FORK_REPO = 'mitang-ai/antigravity-chinese';

function runCmd(cmd, args, opts = {}) {
  try {
    return execFileSync(cmd, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      ...opts,
    }).trim();
  } catch (err) {
    return { error: (err.stderr || err.message || String(err)).trim() };
  }
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function getLocalClientInfo() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const exePath = path.join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe');
  const resDir = path.join(path.dirname(exePath), 'resources');
  const metaPath = path.join(resDir, '.antigravity_chinese_meta.json');
  const info = {
    exePath,
    exists: fs.existsSync(exePath),
    version: null,
    meta: readJsonSafe(metaPath),
    asarBakSize: null,
    asarSize: null,
  };
  if (info.exists) {
    const psOut = runCmd('powershell', [
      '-NoProfile',
      '-Command',
      `(Get-Item -LiteralPath '${exePath.replace(/'/g, "''")}').VersionInfo.ProductVersion`,
    ]);
    if (typeof psOut === 'string' && psOut) info.version = psOut;
    const bakPath = path.join(resDir, 'app.asar.bak');
    const asarPath = path.join(resDir, 'app.asar');
    if (fs.existsSync(bakPath)) info.asarBakSize = fs.statSync(bakPath).size;
    if (fs.existsSync(asarPath)) info.asarSize = fs.statSync(asarPath).size;
  }
  const guardianPkg = readJsonSafe(
    path.join(os.homedir(), '.gemini', 'antigravity-chinese-plus', 'runtime', 'package.json')
  );
  info.guardianVersion = guardianPkg ? guardianPkg.version : null;
  return info;
}

function getPlusRepoInfo() {
  const pkg = readJsonSafe(path.join(ROOT, 'package.json')) || {};
  const head = runCmd('git', ['-C', ROOT, 'log', '-n', '3', '--oneline']);
  const status = runCmd('git', ['-C', ROOT, 'status', '--short']);
  return {
    version: pkg.version || null,
    dirty: typeof status === 'string' && status.length > 0,
    status: typeof status === 'string' ? status.split(/\r?\n/).filter(Boolean) : [],
    recentCommits: typeof head === 'string' ? head.split(/\r?\n/).filter(Boolean) : [],
  };
}

function ghJson(args) {
  const out = runCmd('gh', args);
  if (typeof out !== 'string' || !out) return { error: out && out.error ? out.error : 'empty output' };
  try {
    return JSON.parse(out);
  } catch (err) {
    return { error: err.message };
  }
}

function main() {
  const asJson = process.argv.includes('--json');
  const local = getLocalClientInfo();
  const plus = getPlusRepoInfo();

  const upstreamCommitsRaw = ghJson(['api', `repos/${UPSTREAM_REPO}/commits?per_page=8`]);
  const upstreamTagsRaw = ghJson(['api', `repos/${UPSTREAM_REPO}/tags?per_page=5`]);
  const forkBranchesRaw = ghJson(['api', `repos/${FORK_REPO}/branches`]);
  const openPrsRaw = ghJson([
    'pr', 'list', '-R', UPSTREAM_REPO, '--state', 'open',
    '--json', 'number,title,author,headRefName,headRefOid,updatedAt,reviewDecision,mergeable',
  ]);

  const upstreamCommits = Array.isArray(upstreamCommitsRaw)
    ? upstreamCommitsRaw.map(c => ({
        sha: c.sha.slice(0, 7),
        date: c.commit.committer.date,
        message: c.commit.message.split('\n')[0],
      }))
    : upstreamCommitsRaw;

  const upstreamTags = Array.isArray(upstreamTagsRaw)
    ? upstreamTagsRaw.map(t => ({ name: t.name, sha: t.commit.sha.slice(0, 7) }))
    : upstreamTagsRaw;

  const forkBranches = Array.isArray(forkBranchesRaw)
    ? forkBranchesRaw.map(b => ({ name: b.name, sha: b.commit.sha.slice(0, 7) }))
    : forkBranchesRaw;

  const upstreamHeadSha = Array.isArray(upstreamCommits) && upstreamCommits[0] ? upstreamCommits[0].sha : null;
  const forkMain = Array.isArray(forkBranches) ? forkBranches.find(b => b.name === 'main') : null;

  const report = {
    timestamp: new Date().toISOString(),
    local,
    plus,
    upstream: {
      repo: UPSTREAM_REPO,
      latestTag: Array.isArray(upstreamTags) && upstreamTags[0] ? upstreamTags[0] : null,
      recentCommits: upstreamCommits,
      openPrs: openPrsRaw,
    },
    fork: {
      repo: FORK_REPO,
      mainInSyncWithUpstream: Boolean(upstreamHeadSha && forkMain && forkMain.sha === upstreamHeadSha),
      branches: forkBranches,
    },
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('=== Antigravity 同步雷达 (Sync Radar) ===');
  console.log(`本机客户端: v${local.version || '未知'} | 已打补丁: ${Boolean(local.meta && local.meta.patched)} | Guardian: v${local.guardianVersion || '未同步'}`);
  console.log(`Plus 仓库:  v${plus.version} | 工作区干净: ${!plus.dirty}`);
  if (report.upstream.latestTag) {
    console.log(`上游最新:   ${report.upstream.latestTag.name} (${report.upstream.latestTag.sha}) | Fork main 同步: ${report.fork.mainInSyncWithUpstream}`);
  }
  if (Array.isArray(upstreamCommits)) {
    console.log('\n[上游最近提交]');
    for (const c of upstreamCommits.slice(0, 5)) {
      console.log(`  ${c.sha}  ${c.date.slice(0, 10)}  ${c.message}`);
    }
  }
  if (Array.isArray(openPrsRaw)) {
    console.log('\n[上游开放 PR]');
    if (!openPrsRaw.length) console.log('  (无)');
    for (const pr of openPrsRaw) {
      console.log(`  #${pr.number} [${pr.author && pr.author.login}] (${pr.reviewDecision || 'PENDING'} / ${pr.mergeable || '?'}) ${pr.title}`);
    }
  }
  if (Array.isArray(forkBranches)) {
    console.log('\n[Fork 分支]');
    for (const b of forkBranches) {
      console.log(`  ${b.name} -> ${b.sha}`);
    }
  }
}

main();
