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
    id: 'coding',
    pluginDirName: 'agycraft-coding',
    label: 'Pure Coding (Backend APIs, CLIs, Algorithms, Concurrency)',
    prompt: 'Build [module/feature]. Follow agycraft-coding: write SPEC.md and lock ambiguous defaults first, enforce read/write parity, run adversarial Red-Green TDD, and verify with node --check && node --test.',
    whenToUse: 'Backend services, state machines, workers, CLIs, refactors, data structures.'
  },
  ui: {
    id: 'ui',
    pluginDirName: 'agycraft-ui',
    label: 'Pure UI (Design Systems, Web Apps, Motion, Accessibility QA)',
    prompt: 'Design [page/component]. Follow agycraft-ui: query modern-web-guidance first, enforce >=4.5:1 contrast and static lint (0 findings), use compositor-only motion, and verify 1440px and 390px captures.',
    whenToUse: 'Landing pages, dashboards, visual redesigns, interactive UI components.'
  },
  hybrid: {
    id: 'hybrid',
    pluginDirName: 'agycraft-hybrid',
    label: 'Hybrid Full-Stack (Stateful Engine + Interactive UI)',
    prompt: 'Build [app/system]. Follow agycraft-hybrid: Phase 1 SPEC.md contract seam -> Phase 2 engine unit tests passing -> Phase 3 static & multi-viewport UI verification + final engine re-test.',
    whenToUse: 'Apps combining stateful logic/engines with interactive browser interfaces.'
  }
};

function getConfigRoot() {
  return process.env.AGYCRAFT_HOME
    ? path.resolve(process.env.AGYCRAFT_HOME)
    : path.join(os.homedir(), '.gemini', 'config');
}

function getPluginsBase(flags) {
  return flags.local
    ? path.resolve(process.cwd(), '.gemini', 'plugins')
    : path.join(getConfigRoot(), 'plugins');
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
    console.log('\nAGYCraft Setup -- Select Active Mode for Gemini 4 Hydrogen');
    console.log(`  1) ${MODES.coding.label}`);
    console.log(`  2) ${MODES.ui.label}`);
    console.log(`  3) ${MODES.hybrid.label} [Default]\n`);
    const ans = (await rl.question('Choose preference [1-3, default 3]: ')).trim();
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

async function syncAntigravityPluginToggle(activeModeKey, flags) {
  if (flags.local || process.env.AGYCRAFT_HOME) return;
  for (const [key, spec] of Object.entries(MODES)) {
    const subCmd = key === activeModeKey ? 'enable' : 'disable';
    try {
      await execFileAsync('agy', ['plugin', subCmd, spec.pluginDirName], { timeout: 5000 });
    } catch {
      // Optional when Antigravity CLI is unavailable in non-IDE shells.
    }
  }
}

async function activateMode(modeKey, flags, ensureInstalled) {
  const modeSpec = MODES[modeKey];
  const pluginsBase = getPluginsBase(flags);
  await fs.mkdir(pluginsBase, { recursive: true });

  if (flags.local) {
    // Workspace-local installs keep only the chosen active profile directory to avoid rule overlap.
    for (const spec of Object.values(MODES)) {
      await fs.rm(path.join(pluginsBase, spec.pluginDirName), { recursive: true, force: true });
    }
    await copyDir(path.join(PKG_ROOT, 'plugins', modeSpec.pluginDirName), path.join(pluginsBase, modeSpec.pluginDirName));
  } else if (ensureInstalled) {
    for (const spec of Object.values(MODES)) {
      const dest = path.join(pluginsBase, spec.pluginDirName);
      await fs.rm(dest, { recursive: true, force: true });
      await copyDir(path.join(PKG_ROOT, 'plugins', spec.pluginDirName), dest);
    }
  } else {
    try {
      await fs.access(path.join(pluginsBase, modeSpec.pluginDirName, 'plugin.json'));
    } catch {
      await copyDir(path.join(PKG_ROOT, 'plugins', modeSpec.pluginDirName), path.join(pluginsBase, modeSpec.pluginDirName));
    }
  }

  const statePath = path.join(pluginsBase, '.agycraft-state.json');
  await fs.writeFile(
    statePath,
    JSON.stringify({ activeMode: modeKey, activePlugin: modeSpec.pluginDirName, updatedAt: new Date().toISOString() }, null, 2) + '\n',
    'utf8'
  );

  await syncAntigravityPluginToggle(modeKey, flags);

  console.log(`\n[OK] Active Profile : ${modeSpec.pluginDirName} (${modeSpec.id})`);
  console.log(`     Best For       : ${modeSpec.whenToUse}`);
  console.log(`     Plugins Dir    : ${pluginsBase}`);
  console.log('\nSwitch modes anytime:');
  console.log(`  agycraft mode coding | ui | hybrid${flags.local ? ' --local' : ''}`);
  console.log('\nPaste this starter prompt into your Antigravity session:');
  console.log(`  ${modeSpec.prompt}\n`);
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
  await activateMode(modeKey, flags, true);
}

async function cmdMode(positionalArg, flags) {
  let modeKey = normalizeMode(flags.mode || positionalArg);
  if ((flags.mode || positionalArg) && !modeKey) {
    console.error(`Unknown mode "${flags.mode || positionalArg}". Valid choices: coding, ui, hybrid`);
    process.exitCode = 1;
    return;
  }
  if (!modeKey) {
    modeKey = await chooseModeInteractive();
  }
  await activateMode(modeKey, flags, false);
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
  const pluginsBase = getPluginsBase(flags);
  let activePlugin = null;
  try {
    const state = JSON.parse(await fs.readFile(path.join(pluginsBase, '.agycraft-state.json'), 'utf8'));
    activePlugin = state.activePlugin || null;
  } catch {
    // Optional marker written by init/mode.
  }

  console.log('AGYCraft Diagnostics');
  console.log(`  Node.js      : ${process.version}`);
  const sg = await checkBinary('sg', ['--version']);
  console.log(`  ast-grep(sg) : ${sg.ok ? sg.out : 'missing (optional: brew install ast-grep)'}`);
  const agy = await checkBinary('agy', ['--version']);
  console.log(`  agy CLI      : ${agy.ok ? agy.out : 'not on PATH (optional for GUI install)'}`);

  let installedCount = 0;
  for (const spec of Object.values(MODES)) {
    const dir = path.join(pluginsBase, spec.pluginDirName);
    try {
      const pj = JSON.parse(await fs.readFile(path.join(dir, 'plugin.json'), 'utf8'));
      await fs.access(path.join(dir, 'rules', 'AGENTS.md'));
      const status = pj.name === activePlugin ? 'ACTIVE' : 'standby';
      console.log(`  Plugin       : ${pj.name} @ v${pj.version} [${status}]`);
      installedCount++;
    } catch {
      // Check all three profile plugin directories.
    }
  }
  if (installedCount === 0) {
    console.log(`  Plugin       : none installed under ${pluginsBase} (run "agycraft init")`);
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
  console.log(`AGYCraft v1.0.0 -- Profiled Engineering Harness for Gemini 4 Hydrogen

Quickstart (from GitHub or clone):
  npx -y github:init-krish/agycraft init                    Interactive mode picker
  npx -y github:init-krish/agycraft init --mode coding      Install and activate Pure Coding
  npx -y github:init-krish/agycraft mode ui                 Switch active mode to Pure UI
  npx -y github:init-krish/agycraft mode hybrid --local     Switch project-local (.gemini) to Hybrid
  npx -y github:init-krish/agycraft doctor                  Verify active profile and runtime checks
  npx -y github:init-krish/agycraft bench                   Reproduce Scenario 1 and 3 benchmarks

Modes:
  coding   ${MODES.coding.label}
  ui       ${MODES.ui.label}
  hybrid   ${MODES.hybrid.label}
`);
}

const { cmd, positionalArg, flags } = parseFlags(process.argv);
if (cmd === 'init') await cmdInit(flags);
else if (cmd === 'mode' || cmd === 'use') await cmdMode(positionalArg, flags);
else if (cmd === 'doctor') await cmdDoctor(flags);
else if (cmd === 'bench') await cmdBench();
else printHelp();
