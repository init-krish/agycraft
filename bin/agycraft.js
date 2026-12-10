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
  coding: {
    id: 'pure-coding',
    pluginDirName: 'agycraft-coding',
    label: 'Coding (Backend, CLIs, State Machines, Zero UI Overhead)',
    prompt: 'Follow AGYCraft Coding: SPEC.md gate -> read/write parity -> Red-Green TDD -> fresh verification.'
  },
  ui: {
    id: 'pure-ui',
    pluginDirName: 'agycraft-ui',
    label: 'UI Engineering (Design Tokens, Static Audit, Motion Physics, Pixel QA)',
    prompt: 'Follow AGYCraft UI: modern-web-guidance first -> >=4.5:1 contrast & zero static findings -> GPU motion -> 1440px/390px visual QA.'
  },
  hybrid: {
    id: 'hybrid',
    pluginDirName: 'agycraft-hybrid',
    label: 'Hybrid Full-Stack (Verified Engine Seam + Zero-Defect UI)',
    prompt: 'Follow AGYCraft Hybrid: Phase 1 SPEC seam -> Phase 2 Engine TDD -> Phase 3 Static/Pixel UI QA + final test re-run.'
  }
};

function getConfigRoot() {
  return process.env.AGYCRAFT_HOME
    ? path.resolve(process.env.AGYCRAFT_HOME)
    : path.join(os.homedir(), '.gemini', 'config');
}

function parseFlags(argv) {
  const args = argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args[0] : 'help';
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--mode' && args[i + 1]) {
      flags.mode = args[++i];
    } else if (a.startsWith('--mode=')) {
      flags.mode = a.split('=')[1];
    } else if (a === '--local') {
      flags.local = true;
    } else if (a === '--yes' || a === '-y') {
      flags.yes = true;
    }
  }
  return { cmd, flags };
}

function normalizeMode(raw) {
  if (!raw) return null;
  const k = raw.toLowerCase().trim();
  if (k === 'coding' || k === 'pure-coding') return 'coding';
  if (k === 'ui' || k === 'pure-ui') return 'ui';
  if (k === 'hybrid') return 'hybrid';
  return null;
}

async function chooseModeInteractive() {
  if (!process.stdin.isTTY) {
    return 'hybrid';
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('\nAGYCraft Installer -- Profile Selection for Gemini 4 Hydrogen');
    console.log('  1) Coding   (Spec Gate, Invariant Parity, Red-Green TDD, Lean Context)');
    console.log('  2) UI       (Web Standards, Contrast Audit, Compositor Motion, Multi-Viewport QA)');
    console.log('  3) Hybrid   (Engine Contract Seam + UI QA [Recommended])\n');
    const ans = (await rl.question('Select profile [1-3, default 3]: ')).trim();
    if (ans === '1') return 'coding';
    if (ans === '2') return 'ui';
    return 'hybrid';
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

async function cmdInit(flags) {
  let modeKey = normalizeMode(flags.mode);
  if (flags.mode && !modeKey) {
    console.error(`Unknown --mode "${flags.mode}". Valid choices: coding, ui, hybrid`);
    process.exitCode = 1;
    return;
  }
  if (!modeKey) {
    modeKey = flags.yes ? 'hybrid' : await chooseModeInteractive();
  }

  const modeSpec = MODES[modeKey];
  const srcPluginDir = path.join(PKG_ROOT, 'plugins', modeSpec.pluginDirName);
  const configRoot = getConfigRoot();
  const destPluginDir = flags.local
    ? path.resolve(process.cwd(), '.gemini', 'plugins', modeSpec.pluginDirName)
    : path.join(configRoot, 'plugins', modeSpec.pluginDirName);

  await fs.rm(destPluginDir, { recursive: true, force: true });
  await copyDir(srcPluginDir, destPluginDir);

  if (!flags.local && !process.env.AGYCRAFT_HOME) {
    try {
      await execFileAsync('agy', ['plugin', 'enable', modeSpec.pluginDirName], { timeout: 5000 });
    } catch {
      // Optional when Antigravity CLI is not on PATH; plugin files are ready for GUI reload.
    }
  }

  console.log(`\n[OK] AGYCraft plugin installed (${modeSpec.id} -> ${modeSpec.pluginDirName})`);
  console.log(`     Plugin Path : ${destPluginDir}`);
  console.log(`     Active Rule : ${path.join(destPluginDir, 'rules', 'AGENTS.md')}`);
  console.log(`\nStarter prompt for your Antigravity session:\n  > ${modeSpec.prompt}\n`);
}

async function checkBinary(bin, args) {
  try {
    const { stdout } = await execFileAsync(bin, args, { timeout: 4000 });
    return { ok: true, out: stdout.trim().split('\n')[0] };
  } catch {
    return { ok: false, out: 'not found' };
  }
}

async function cmdDoctor() {
  const configRoot = getConfigRoot();
  const pluginsRoot = path.join(configRoot, 'plugins');
  console.log('AGYCraft Diagnostics');
  console.log(`  Node.js      : ${process.version}`);
  const sg = await checkBinary('sg', ['--version']);
  console.log(`  ast-grep(sg) : ${sg.ok ? sg.out : 'missing (optional: brew install ast-grep)'}`);
  const agy = await checkBinary('agy', ['--version']);
  console.log(`  agy CLI      : ${agy.ok ? agy.out : 'not on PATH (optional for GUI install)'}`);

  let installedCount = 0;
  for (const spec of Object.values(MODES)) {
    const dir = path.join(pluginsRoot, spec.pluginDirName);
    try {
      const pj = JSON.parse(await fs.readFile(path.join(dir, 'plugin.json'), 'utf8'));
      await fs.access(path.join(dir, 'rules', 'AGENTS.md'));
      console.log(`  Plugin       : ${pj.name} @ v${pj.version} (${spec.id})`);
      installedCount++;
    } catch {
      // Check all three profile plugin directories.
    }
  }
  if (installedCount === 0) {
    console.log(`  Plugin       : none installed under ${pluginsRoot} (run "agycraft init")`);
    process.exitCode = 1;
  }
}

async function cmdBench() {
  const benchScript = path.join(PKG_ROOT, 'benchmarks', 'run-benchmarks.mjs');
  const { stdout, stderr } = await execFileAsync(process.execPath, [benchScript], {
    cwd: PKG_ROOT,
    timeout: 30000
  });
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}

function printHelp() {
  console.log(`AGYCraft v1.0.0 -- Profiled Engineering Harness for Gemini 4 Hydrogen

Usage:
  agycraft init [--mode coding|ui|hybrid] [--local] [--yes]
  agycraft doctor
  agycraft bench

Examples:
  npx agycraft init
  npx agycraft init --mode coding --yes
  npx agycraft bench
`);
}

const { cmd, flags } = parseFlags(process.argv);
if (cmd === 'init') await cmdInit(flags);
else if (cmd === 'doctor') await cmdDoctor();
else if (cmd === 'bench') await cmdBench();
else printHelp();
