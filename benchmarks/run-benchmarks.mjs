import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUITES_DIR = path.join(__dirname, 'suites');

const TRANSCRIPT_BYTES = {
  'Arm A (Baseline)': 24226,
  'Arm B (Current Stack)': 28932,
  'Arm C (Sonnet 5.5 Distilled)': 33983,
  'Arm D (Combined Stack)': 46942,
  'Arm E (AGYCraft v2)': 33302,
  'Hybrid H1 (UI Stack Only)': 56858,
  'Hybrid H2 (Unified Coding + UI)': 105946
};

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function parseResults(stdout, headerRegex) {
  const rows = [];
  let current = null;
  for (const line of stdout.split('\n')) {
    const match = line.match(headerRegex);
    if (match) {
      current = {
        id: match[1].trim(),
        loc: match[2] ? Number(match[2]) : null,
        passed: Number(match[3]),
        total: Number(match[4]),
        transcriptBytes: TRANSCRIPT_BYTES[match[1].trim()] ?? null,
        failures: []
      };
      rows.push(current);
    } else if (current && line.startsWith('  FAIL ')) {
      current.failures.push(line.slice(7).trim());
    }
  }
  return rows;
}

const args = new Set(process.argv.slice(2));
const wantJson = args.has('--json');
const wantMarkdown = args.has('--markdown');

const s1Path = path.join(SUITES_DIR, 'scenario-1-coding', 'grade-scenario-1.mjs');
const s3Path = path.join(SUITES_DIR, 'scenario-3-hybrid', 'grade-scenario-3.mjs');

const report = {
  generatedAt: new Date().toISOString(),
  nodeVersion: process.version,
  scenario1: [],
  scenario3: []
};

let rawOutput = '';

if (await exists(s1Path)) {
  const { stdout } = await execFileAsync(process.execPath, [s1Path], { cwd: path.dirname(s1Path) });
  rawOutput += '\n--- Scenario 1: Concurrent Engine & Fault Tolerance (22 Blind Adversarial Tests) ---\n' + stdout;
  report.scenario1 = parseResults(
    stdout,
    /^=== (.+?) \((\d+) LOC\): (\d+)\/(\d+) PASSED ===$/
  );
}

if (await exists(s3Path)) {
  const { stdout } = await execFileAsync(process.execPath, [s3Path], { cwd: path.dirname(s3Path) });
  rawOutput += '\n--- Scenario 3: Hybrid Full-Stack Engine (12 Blind Adversarial Tests) ---\n' + stdout;
  report.scenario3 = parseResults(
    stdout,
    /^=== (.+?)(?: \((\d+) LOC\))?: (\d+)\/(\d+) ENGINE TESTS PASSED ===$/
  );
}

if (wantJson) {
  console.log(JSON.stringify(report, null, 2));
} else if (wantMarkdown) {
  const lines = [
    '## AGYCraft Dynamic Benchmark Summary',
    '',
    `Run timestamp: \`${report.generatedAt}\` | Runtime: \`Node ${report.nodeVersion}\``,
    '',
    '### Scenario 1: Concurrent Engine & Fault Tolerance',
    '| Arm | Score | LOC | Transcript Bytes | Failures |',
    '| :--- | :---: | :---: | :---: | :--- |'
  ];
  for (const r of report.scenario1) {
    const failedIds = r.failures.map((f) => f.split('.')[0]).join(', ') || 'None';
    lines.push(`| ${r.id} | ${r.passed}/${r.total} | ${r.loc ?? '-'} | ${r.transcriptBytes ? `${r.transcriptBytes} B` : '-'} | ${failedIds} |`);
  }
  lines.push(
    '',
    '### Scenario 3: Hybrid Full-Stack Engine',
    '| Arm | Engine Score | Transcript Bytes | Failures |',
    '| :--- | :---: | :---: | :--- |'
  );
  for (const r of report.scenario3) {
    const failedIds = r.failures.map((f) => f.split('.')[0]).join(', ') || 'None';
    lines.push(`| ${r.id} | ${r.passed}/${r.total} | ${r.transcriptBytes ? `${r.transcriptBytes} B` : '-'} | ${failedIds} |`);
  }
  console.log(lines.join('\n'));
} else {
  console.log('AGYCraft Reproducible Benchmark Runner');
  console.log('Suites Directory:', SUITES_DIR);
  process.stdout.write(rawOutput);
}
