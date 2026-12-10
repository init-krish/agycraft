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

test('agycraft CLI installs coding, ui, and hybrid plugins cleanly without mutating config.json', async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), 'agycraft-cli-'));
  try {
    for (const [flag, expectedPlugin] of [
      ['coding', 'agycraft-coding'],
      ['ui', 'agycraft-ui'],
      ['hybrid', 'agycraft-hybrid']
    ]) {
      const { stdout } = await execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', flag], {
        env: { ...process.env, AGYCRAFT_HOME: tmpHome }
      });
      assert.match(stdout, new RegExp(expectedPlugin));
      const pj = JSON.parse(await fs.readFile(path.join(tmpHome, 'plugins', expectedPlugin, 'plugin.json'), 'utf8'));
      assert.equal(pj.name, expectedPlugin);
      const agents = await fs.readFile(path.join(tmpHome, 'plugins', expectedPlugin, 'rules', 'AGENTS.md'), 'utf8');
      assert.ok(agents.length > 100);
    }

    await assert.rejects(() => fs.access(path.join(tmpHome, 'config.json')));

    const doc = await execFileAsync(process.execPath, [CLI_PATH, 'doctor'], {
      env: { ...process.env, AGYCRAFT_HOME: tmpHome }
    });
    assert.match(doc.stdout, /agycraft-coding @ v1\.0\.0/);
    assert.match(doc.stdout, /agycraft-ui @ v1\.0\.0/);
    assert.match(doc.stdout, /agycraft-hybrid @ v1\.0\.0/);
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});

test('agycraft CLI rejects invalid mode cleanly with non-zero exit', async () => {
  await assert.rejects(() => execFileAsync(process.execPath, [CLI_PATH, 'init', '--mode', 'bogus']));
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
