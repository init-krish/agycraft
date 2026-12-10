import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(import.meta.dirname, '../bin/agycraft.js');
const BENCH_PATH = path.resolve(import.meta.dirname, '../benchmarks/run-benchmarks.mjs');

test('agycraft init installs all 3 profiles, activates chosen mode, and switches via mode command without mutating config.json', async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-cli-'));
  try {
    const initRes = await execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'coding'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(initRes.stdout, /Active Profile\s*:\s*agycraft-coding/);

    for (const pluginName of ['agycraft-coding', 'agycraft-ui', 'agycraft-hybrid']) {
      const pj = JSON.parse(await fs.readFile(path.join(tmpHome, 'plugins', pluginName, 'plugin.json'), 'utf8'));
      assert.equal(pj.name, pluginName);
      const agents = await fs.readFile(path.join(tmpHome, 'plugins', pluginName, 'rules', 'AGENTS.md'), 'utf8');
      assert.ok(agents.length > 100);
    }

    await assert.rejects(() => fs.access(path.join(tmpHome, 'config.json')));

    const modeRes = await execFileAsync(process.execPath, [CLI_PATH, 'mode', 'ui'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(modeRes.stdout, /Active Profile\s*:\s*agycraft-ui/);

    const doc = await execFileAsync(process.execPath, [CLI_PATH, 'doctor'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(doc.stdout, /agycraft-coding @ v1\.0\.0 \[standby\]/);
    assert.match(doc.stdout, /agycraft-ui @ v1\.0\.0 \[ACTIVE\]/);
    assert.match(doc.stdout, /agycraft-hybrid @ v1\.0\.0 \[standby\]/);
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});

test('agycraft --local keeps only the chosen profile in project .gemini/plugins', async () => {
  const tmpProj = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-local-'));
  try {
    await execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'hybrid', '--local'], { cwd: tmpProj });
    await fs.access(path.join(tmpProj, '.gemini', 'plugins', 'agycraft-hybrid', 'plugin.json'));

    await execFileAsync(process.execPath, [CLI_PATH, 'mode', 'coding', '--local'], { cwd: tmpProj });
    await fs.access(path.join(tmpProj, '.gemini', 'plugins', 'agycraft-coding', 'plugin.json'));
    await assert.rejects(() => fs.access(path.join(tmpProj, '.gemini', 'plugins', 'agycraft-hybrid')));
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
