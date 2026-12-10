#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');
const REPO_URL = 'https://github.com/init-krish/agycraft.git';

const MODES = {
  auto: {
    id: 'auto',
    label: 'Auto Router (Lets Gemini 4 Hydrogen route Coding / UI / Hybrid per prompt)',
    prompt: 'Follow AGYCraft: route this task automatically to coding-mode, ui-mode, or hybrid-mode before editing.'
  },
  coding: {
    id: 'coding',
    label: 'Coding Mode (Backend, CLIs, State Machines, Red-Green TDD)',
    prompt: 'Coding mode: build [module/feature] using coding-mode.'
  },
  ui: {
    id: 'ui',
    label: 'UI Mode (DESIGN Discovery, Impeccable, Motion Physics, Unslop Remake Loop)',
    prompt: 'UI mode: design [page/component] using ui-mode.'
  },
  hybrid: {
    id: 'hybrid',
    label: 'Hybrid Mode (Full Coding Phase 2 -> Engine Freeze -> Full UI Phase 3 + Remake)',
    prompt: 'Hybrid mode: build [app/system] using hybrid-mode.'
  },
  normal: {
    id: 'normal',
    label: 'Normal Mode (Standard Gemini 4 Hydrogen, skip AGYCraft skills)',
    prompt: 'Normal mode: answer directly without loading AGYCraft mode workflows.'
  }
};

function getConfigRoot() {
  return process.env.AGYCRAFT_HOME
    ? path.resolve(process.env.AGYCRAFT_HOME)
    : path.join(os.homedir(), '.gemini', 'config');
}

function parseFlags(argv) {
  const args = argv.slice(2);
  let cmd = 'help';
  let positionalArg = null;
  const flags = {};

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('-')) {
      if (cmd === 'help') cmd = a;
      else if (!positionalArg) positionalArg = a;
    } else if (a === '--mode' && args[i + 1]) {
      flags.mode = args[++i];
    } else if (a.startsWith('--mode=')) {
      flags.mode = a.split('=')[1];
    } else if (a === '--local') {
      flags.local = true;
    } else if (a === '--yes' || a === '-y') {
      flags.yes = true;
    }
  }
  return { cmd, positionalArg, flags };
}

function normalizeMode(raw) {
  if (!raw) return null;
  const k = raw.toLowerCase().trim();
  if (k === 'auto') return 'auto';
  if (k === 'coding' || k === 'pure-coding') return 'coding';
  if (k === 'ui' || k === 'pure-ui' || k === 'gui' || k === 'pure-gui') return 'ui';
  if (k === 'hybrid') return 'hybrid';
  if (k === 'normal' || k === 'plain' || k === 'off') return 'normal';
  return null;
}

async function chooseModeInteractive() {
  if (!process.stdin.isTTY) {
    return 'auto';
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('\nAGYCraft Setup -- Default Mode Preference for Gemini 4 Hydrogen');
    console.log('  1) Auto Router (Recommended -- switches Coding / UI / Hybrid automatically per prompt)');
    console.log('  2) Coding Mode (Backend, CLIs, Concurrency, Red-Green TDD)');
    console.log('  3) UI Mode     (DESIGN Discovery, Static Checks, Unslop Remake Loop)');
    console.log('  4) Hybrid Mode (Full Coding + Engine Freeze + Full UI)\n');
    const ans = (await rl.question('Choose preference [1-4, default 1]: ')).trim();
    if (ans === '2') return 'coding';
    if (ans === '3') return 'ui';
    if (ans === '4') return 'hybrid';
    return 'auto';
  } finally {
    rl.close();
  }
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

async function readExistingPreference(targetDir, isLocal) {
  const rulePath = isLocal
    ? path.join(targetDir, 'rules', 'AGYCRAFT.md')
    : path.join(targetDir, 'rules', 'AGENTS.md');
  try {
    const content = await fs.readFile(rulePath, 'utf8');
    const m = content.match(/\*\*Configured Default Mode:\*\*\s*`([a-z]+)`/);
    if (m && MODES[m[1]]) return m[1];
  } catch {
    // Fall back to JSON marker.
  }
  try {
    const state = JSON.parse(await fs.readFile(path.join(targetDir, '.agycraft-state.json'), 'utf8'));
    if (state.preferredMode && MODES[state.preferredMode]) return state.preferredMode;
  } catch {
    // Default cleanly.
  }
  return 'auto';
}

async function installUnifiedBundle(flags, sourceRoot = PKG_ROOT) {
  if (flags.local) {
    const agentsDir = path.resolve(process.cwd(), '.agents');
    await fs.rm(path.join(agentsDir, 'skills', 'coding-mode'), { recursive: true, force: true });
    await fs.rm(path.join(agentsDir, 'skills', 'ui-mode'), { recursive: true, force: true });
    await fs.rm(path.join(agentsDir, 'skills', 'hybrid-mode'), { recursive: true, force: true });
    await copyDir(path.join(sourceRoot, '.agents'), agentsDir);
    return { scope: 'workspace', targetDir: agentsDir };
  }
  const pluginDir = path.join(getConfigRoot(), 'plugins', 'agycraft');
  await fs.rm(pluginDir, { recursive: true, force: true });
  await copyDir(path.join(sourceRoot, 'plugins', 'agycraft'), pluginDir);
  if (!process.env.AGYCRAFT_HOME) {
    try {
      await execFileAsync('agy', ['plugin', 'enable', 'agycraft'], { timeout: 5000 });
    } catch {
      // Optional when Antigravity CLI is not on PATH.
    }
  }
  return { scope: 'global', targetDir: pluginDir };
}

async function writePreference(modeKey, targetDir, isLocal) {
  const statePath = path.join(targetDir, '.agycraft-state.json');
  await fs.writeFile(
    statePath,
    JSON.stringify({ preferredMode: modeKey, updatedAt: new Date().toISOString() }, null, 2) + '\n',
    'utf8'
  );

  const rulePath = isLocal
    ? path.join(targetDir, 'rules', 'AGYCRAFT.md')
    : path.join(targetDir, 'rules', 'AGENTS.md');
  try {
    const content = await fs.readFile(rulePath, 'utf8');
    const updated = content.replace(
      /\*\*Configured Default Mode:\*\* `[a-z]+`/,
      `**Configured Default Mode:** \`${modeKey}\``
    );
    await fs.writeFile(rulePath, updated, 'utf8');
  } catch {
    // Preserve compatibility if custom rules layout omits default marker.
  }
}

async function cmdInit(flags) {
  let modeKey = normalizeMode(flags.mode);
  if (flags.mode && !modeKey) {
    console.error(`Unknown --mode "${flags.mode}". Valid choices: auto, coding, ui, hybrid, normal`);
    process.exitCode = 1;
    return;
  }
  if (!modeKey) {
    modeKey = flags.yes ? 'auto' : await chooseModeInteractive();
  }

  const installed = await installUnifiedBundle(flags);
  await writePreference(modeKey, installed.targetDir, Boolean(flags.local));

  const spec = MODES[modeKey];
  console.log(`\n[OK] AGYCraft unified plugin installed (${installed.scope})`);
  console.log(`     Install Path  : ${installed.targetDir}`);
  console.log(`     Preference    : ${spec.id}`);
  console.log('\nSwitch modes anytime directly inside Antigravity GUI chat:');
  console.log('  - "Coding mode: ..."  |  "UI mode: ..."  |  "Hybrid mode: ..."  |  "Normal mode: ..."');
  console.log(`\nStarter prompt:\n  ${spec.prompt}\n`);
}

async function cmdUpdate(flags) {
  const targetDir = flags.local
    ? path.resolve(process.cwd(), '.agents')
    : path.join(getConfigRoot(), 'plugins', 'agycraft');

  const preservedMode = await readExistingPreference(targetDir, Boolean(flags.local));
  let tmpClone = null;
  let sourceRoot = process.env.AGYCRAFT_SOURCE_DIR ? path.resolve(process.env.AGYCRAFT_SOURCE_DIR) : null;

  try {
    if (!sourceRoot) {
      tmpClone = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-update-'));
      try {
        await execFileAsync('git', ['clone', '--depth', '1', REPO_URL, tmpClone], { timeout: 20000 });
        sourceRoot = tmpClone;
      } catch {
        sourceRoot = PKG_ROOT;
      }
    }

    const installed = await installUnifiedBundle(flags, sourceRoot);
    await writePreference(preservedMode, installed.targetDir, Boolean(flags.local));

    let version = 'latest';
    try {
      const pj = JSON.parse(await fs.readFile(path.join(sourceRoot, 'plugins', 'agycraft', 'plugin.json'), 'utf8'));
      version = pj.version || version;
    } catch {
      // Ignore if manifest missing.
    }

    console.log(`\n[OK] AGYCraft updated cleanly to v${version} (${installed.scope})`);
    console.log(`     Install Path    : ${installed.targetDir}`);
    console.log(`     Preserved Mode  : ${preservedMode}\n`);
  } finally {
    if (tmpClone) {
      await fs.rm(tmpClone, { recursive: true, force: true });
    }
  }
}

async function cmdMode(positionalArg, flags) {
  let modeKey = normalizeMode(flags.mode || positionalArg);
  if ((flags.mode || positionalArg) && !modeKey) {
    console.error(`Unknown mode "${flags.mode || positionalArg}". Valid choices: auto, coding, ui, hybrid, normal`);
    process.exitCode = 1;
    return;
  }
  if (!modeKey) {
    modeKey = await chooseModeInteractive();
  }

  const targetDir = flags.local
    ? path.resolve(process.cwd(), '.agents')
    : path.join(getConfigRoot(), 'plugins', 'agycraft');

  try {
    await fs.access(targetDir);
  } catch {
    await installUnifiedBundle(flags);
  }
  await writePreference(modeKey, targetDir, Boolean(flags.local));

  const spec = MODES[modeKey];
  console.log(`\n[OK] Active preference set to: ${spec.id} (${spec.label})`);
  console.log(`Starter prompt for Antigravity GUI:\n  ${spec.prompt}\n`);
}

async function checkBinary(bin, args) {
  try {
    const { stdout } = await execFileAsync(bin, args, { timeout: 4000 });
    return { ok: true, out: stdout.trim().split('\n')[0] };
  } catch {
    return { ok: false, out: 'not found' };
  }
}

async function cmdDoctor(flags) {
  const targetDir = flags.local
    ? path.resolve(process.cwd(), '.agents')
    : path.join(getConfigRoot(), 'plugins', 'agycraft');

  console.log('AGYCraft Diagnostics');
  console.log(`  Node.js      : ${process.version}`);
  const sg = await checkBinary('sg', ['--version']);
  console.log(`  ast-grep(sg) : ${sg.ok ? sg.out : 'missing (optional: brew install ast-grep)'}`);
  const agy = await checkBinary('agy', ['--version']);
  console.log(`  agy CLI      : ${agy.ok ? agy.out : 'not on PATH (optional for GUI install)'}`);

  try {
    if (flags.local) {
      await fs.access(path.join(targetDir, 'rules', 'AGYCRAFT.md'));
      console.log(`  Workspace    : .agents installed at ${targetDir}`);
    } else {
      const pj = JSON.parse(await fs.readFile(path.join(targetDir, 'plugin.json'), 'utf8'));
      await fs.access(path.join(targetDir, 'rules', 'AGENTS.md'));
      console.log(`  Plugin       : ${pj.name} @ v${pj.version} (unified progressive disclosure)`);
    }
    const modePref = await readExistingPreference(targetDir, Boolean(flags.local));
    console.log(`  Mode Pref    : ${modePref}`);
  } catch {
    console.log(`  Install      : not found at ${targetDir} (run "agycraft init" or copy plugins/agycraft)`);
    process.exitCode = 1;
  }
}

async function cmdBench() {
  const benchScript = path.join(PKG_ROOT, 'benchmarks', 'run-benchmarks.mjs');
  const passthrough = process.argv.slice(3);
  const { stdout, stderr } = await execFileAsync(process.execPath, [benchScript, ...passthrough], {
    cwd: PKG_ROOT,
    timeout: 30000
  });
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}

function printHelp() {
  console.log(`AGYCraft v1.6.0 -- Thinking-Propagation & Causal UI Harness for Gemini 4 Hydrogen

Usage:
  agycraft init [--mode auto|coding|ui|hybrid|normal] [--local] [--yes]
  agycraft update [--local]
  agycraft mode <auto|coding|ui|hybrid|normal> [--local]
  agycraft doctor [--local]
  agycraft bench [--json|--markdown]

GUI Usage (Zero CLI required once installed):
  Start any Antigravity prompt with: "Coding mode:", "UI mode:", "Hybrid mode:", or "Normal mode:".
`);
}

const { cmd, positionalArg, flags } = parseFlags(process.argv);
if (cmd === 'init') await cmdInit(flags);
else if (cmd === 'update' || cmd === 'upgrade') await cmdUpdate(flags);
else if (cmd === 'mode' || cmd === 'use') await cmdMode(positionalArg, flags);
else if (cmd === 'doctor') await cmdDoctor(flags);
else if (cmd === 'bench') await cmdBench();
else printHelp();
