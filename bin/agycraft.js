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
    label: 'UI Mode (Design Systems, Accessibility, Motion, Multi-Viewport QA)',
    prompt: 'UI mode: design [page/component] using ui-mode.'
  },
  hybrid: {
    id: 'hybrid',
    label: 'Hybrid Mode (Contract Seam -> Engine TDD -> UI Audit)',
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
    console.log('  3) UI Mode     (Design Systems, Static Audit, Multi-Viewport QA)');
    console.log('  4) Hybrid Mode (Engine Contract Seam + UI QA)\n');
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

async function installUnifiedBundle(flags) {
  if (flags.local) {
    const agentsDir = path.resolve(process.cwd(), '.agents');
    await copyDir(path.join(PKG_ROOT, '.agents'), agentsDir);
    return { scope: 'workspace', targetDir: agentsDir };
  }
  const pluginDir = path.join(getConfigRoot(), 'plugins', 'agycraft');
  await fs.rm(pluginDir, { recursive: true, force: true });
  await copyDir(path.join(PKG_ROOT, 'plugins', 'agycraft'), pluginDir);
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
    try {
      const state = JSON.parse(await fs.readFile(path.join(targetDir, '.agycraft-state.json'), 'utf8'));
      console.log(`  Mode Pref    : ${state.preferredMode}`);
    } catch {
      console.log('  Mode Pref    : auto');
    }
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
  console.log(`AGYCraft v1.1.0 -- Unified Progressive-Disclosure Harness for Gemini 4 Hydrogen

Usage:
  agycraft init [--mode auto|coding|ui|hybrid|normal] [--local] [--yes]
  agycraft mode <auto|coding|ui|hybrid|normal> [--local]
  agycraft doctor [--local]
  agycraft bench [--json|--markdown]

GUI Usage (Zero CLI required once installed):
  Start any Antigravity prompt with: "Coding mode:", "UI mode:", "Hybrid mode:", or "Normal mode:".
`);
}

const { cmd, positionalArg, flags } = parseFlags(process.argv);
if (cmd === 'init') await cmdInit(flags);
else if (cmd === 'mode' || cmd === 'use') await cmdMode(positionalArg, flags);
else if (cmd === 'doctor') await cmdDoctor(flags);
else if (cmd === 'bench') await cmdBench();
else printHelp();
