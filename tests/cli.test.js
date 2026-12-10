import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/agycraft.js');
const BENCH_PATH = path.resolve(__dirname, '../benchmarks/run-benchmarks.mjs');

test('agycraft init installs unified progressive-disclosure bundle without mutating config.json', async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-cli-'));
  try {
    const initRes = await execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'coding'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(initRes.stdout, /AGYCraft unified plugin installed/);

    const pluginDir = path.join(tmpHome, 'plugins', 'agycraft');
    const pj = JSON.parse(await fs.readFile(path.join(pluginDir, 'plugin.json'), 'utf8'));
    assert.equal(pj.name, 'agycraft');
    await fs.access(path.join(pluginDir, 'rules', 'AGENTS.md'));
    await fs.access(path.join(pluginDir, 'skills', 'coding-mode', 'SKILL.md'));
    await fs.access(path.join(pluginDir, 'skills', 'ui-mode', 'SKILL.md'));
    await fs.access(path.join(pluginDir, 'skills', 'hybrid-mode', 'SKILL.md'));

    const agents = await fs.readFile(path.join(pluginDir, 'rules', 'AGENTS.md'), 'utf8');
    assert.match(agents, /\*\*Configured Default Mode:\*\* `coding`/);

    await assert.rejects(() => fs.access(path.join(tmpHome, 'config.json')));

    const modeRes = await execFileAsync(process.execPath, [CLI_PATH, 'mode', 'ui'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(modeRes.stdout, /Active preference set to: ui/);
    const updatedAgents = await fs.readFile(path.join(pluginDir, 'rules', 'AGENTS.md'), 'utf8');
    assert.match(updatedAgents, /\*\*Configured Default Mode:\*\* `ui`/);

    const updRes = await execFileAsync(process.execPath, [CLI_PATH, 'update'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome, AGYCRAFT_SOURCE_DIR: path.resolve(__dirname, '..') }
    });
    assert.match(updRes.stdout, /Preserved Mode\s*:\s*ui/);
    const afterUpd = await fs.readFile(path.join(pluginDir, 'rules', 'AGENTS.md'), 'utf8');
    assert.match(afterUpd, /\*\*Configured Default Mode:\*\* `ui`/);
    await fs.access(path.join(pluginDir, 'skills', 'ui-mode', 'references', 'unslop-critique.md'));
    await fs.access(path.join(pluginDir, 'skills', 'ui-mode', 'references', 'motion-physics.md'));
    await fs.access(path.join(pluginDir, 'skills', 'coding-mode', 'references', 'sonnet-thinking-checklist.md'));
    await fs.access(path.join(pluginDir, 'skills', 'coding-mode', 'references', 'decision-tree-brainstorm.md'));

    const doc = await execFileAsync(process.execPath, [CLI_PATH, 'doctor'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(doc.stdout, /agycraft @ v1\.\d+\.\d+/);
    assert.match(doc.stdout, /Mode Pref\s*:\s*ui/);
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});

test('agycraft --local installs workspace .agents bundle cleanly', async () => {
  const tmpProj = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-local-'));
  try {
    await execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'hybrid', '--local'], { cwd: tmpProj });
    await fs.access(path.join(tmpProj, '.agents', 'rules', 'AGYCRAFT.md'));
    await fs.access(path.join(tmpProj, '.agents', 'skills', 'hybrid-mode', 'SKILL.md'));
    const localRule = await fs.readFile(path.join(tmpProj, '.agents', 'rules', 'AGYCRAFT.md'), 'utf8');
    assert.match(localRule, /\*\*Configured Default Mode:\*\* `hybrid`/);

    const doc = await execFileAsync(process.execPath, [CLI_PATH, 'doctor', '--local'], { cwd: tmpProj });
    assert.match(doc.stdout, /Workspace\s*:\s*\.agents installed/);
  } finally {
    await fs.rm(tmpProj, { recursive: true, force: true });
  }
});

test('agycraft CLI rejects invalid mode cleanly with non-zero exit', async () => {
  await assert.rejects(() => execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'bogus']));
  await assert.rejects(() => execFileAsync(process.execPath, [CLI_PATH, 'mode', 'bogus']));
});

test('benchmark runner produces valid dynamic JSON telemetry for scenario1 and scenario3', async () => {
  const { stdout } = await execFileAsync(process.execPath, [BENCH_PATH, '--json']);
  const data = JSON.parse(stdout);
  assert.equal(data.scenario1.length, 5);
  assert.equal(data.scenario3.length, 2);
  const armE = data.scenario1.find((r) => r.id === 'Arm E (AGYCraft v2)');
  assert.equal(armE.passed, 20);
  assert.equal(armE.total, 22);
  assert.equal(armE.loc, 403);
});
