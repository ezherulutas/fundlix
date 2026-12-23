import { checkResearch } from './check-research.mjs';
import { checkFirstPdf } from './check-first-pdf.mjs';
import { checkErrors } from './check-errors.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  existsSync
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const run = (bin, ...args) => execFileSync(bin, args, { encoding: 'utf8' }).trim();
const revision = run('git', 'rev-parse', 'HEAD');
const out = run(process.execPath, 'packages/cli/build.mjs');
const preview = join(process.cwd(), 'dist', 'cli-preview');
const pdfFixture = join(process.cwd(), 'fixtures', 'financial-report', 'orion-fy2025.pdf');
assert.match(readFileSync('docs/research-cli-start.md', 'utf8'), /<a id="first-pdf"><\/a>/);
const dir = mkdtempSync(join(tmpdir(), 'fundlix-cli-'));
console.log('Smoke artifacts', dir);
process.chdir(dir);
const [pack] = JSON.parse(run('npm', 'pack', out, '--json'));
assert(
  pack.files.every(
    ({ path }) => !/(^|\/)(\.env|runs|test|deploy|node_modules)(\/|\.|$)|\.mts$/.test(path)
  )
);
assert.equal(
  JSON.parse(run('npx', '--yes', '--package=./' + pack.filename, 'fundlix', 'doctor')).node,
  process.version
);
assert.equal(pack.name, '@fundlix/cli');
const install = ['install', '--ignore-scripts', '--no-audit', '--no-fund'];
run(
  'npm',
  ...install,
  '--global',
  '--prefix',
  join(dir, 'isolated'),
  '--omit=optional',
  './' + pack.filename
);
const standalone = join(dir, 'isolated/bin/fundlix');
assert.equal(run(standalone, '--version'), pack.version);
const optional = 'isolated/lib/node_modules/@fundlix/cli/node_modules/@fundlix/data';
if (existsSync(optional)) renameSync(optional, optional + '.held');
assert.equal(JSON.parse(run(standalone, 'doctor')).data, false);
assert.equal(spawnSync(standalone, ['data']).status, 1);
const dataHelp = run(standalone, 'data', '--help');
assert.equal(run(standalone, 'data', '-h'), dataHelp);
assert.match(dataHelp, /bundled synthetic observation/);
assert.match(dataHelp, /fundlix read RUN_ID/);
assert.match(dataHelp, /--include=optional/);
assert.equal(existsSync('runs'), false);
const demoHelp = run(standalone, 'demo', '--help');
assert.equal(run(standalone, 'demo', '-h'), demoHelp);
assert.match(demoHelp, /fundlix demo --case career-break/);
assert.match(demoHelp, /fundlix demo --case retirement-pause/);
assert.match(demoHelp, /fundlix demo --case document-compare/);
assert.match(demoHelp, /firstFailure\.failed/);
assert.match(demoHelp, /--observe/);
assert.equal(existsSync('runs'), false);
const career = JSON.parse(run(standalone, 'demo', '--case', 'career-break'));
assert.equal(career.mode, 'synthetic-calculation');
assert.equal(career.maxMonths, 4);
assert.equal(career.firstFailure.months, 5);
assert.equal(career.firstFailure.remainingCashCny, '30000.00');
assert.equal(career.firstFailure.gapIncreaseCents, '1500000');
assert.deepEqual(career.firstFailure.failed, ['retirement-gap']);
const pause = JSON.parse(run(standalone, 'demo', '--case', 'retirement-pause'));
assert.equal(pause.mode, 'synthetic-calculation');
assert.deepEqual(
  [pause.currency, pause.unit, pause.monthlySavingCents],
  ['CNY', 'cents', '300000']
);
assert.equal(pause.source.caseId, 'pension-bridge');
assert.deepEqual([pause.steady.gapCents, pause.paused.gapCents], ['24000000', '27600000']);
assert.deepEqual([pause.steady.paidSavingMonths, pause.paused.paidSavingMonths], [120, 108]);
assert.deepEqual(
  pause.missedMonths,
  Array.from({ length: 12 }, (_, i) => i + 1)
);
assert.equal(BigInt(pause.extraGapCents), BigInt(pause.monthlySavingCents) * 12n);
assert.equal(pause.assumptions.savingPause.livingCostsFundedSeparately, true);
assert.equal(existsSync('runs'), false);
assert.equal(JSON.parse(run(standalone, 'demo', '--case', 'T1')).cases[0].status, 'completed');
const cli = 'node_modules/.bin/fundlix';
run('npm', ...install, './' + pack.filename);
const json = (...args) => JSON.parse(run(cli, ...args));
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2));
const help = run(cli, '--help');
assert.equal(run(cli, '-h'), help);
const readme = readFileSync('node_modules/@fundlix/cli/README.md', 'utf8');
assert.equal(run(cli, 'data', '--help'), dataHelp);
assert.match(help, /data --help/);
assert.match(readme, /fundlix data --help/);
assert.match(readme, /fundlix read RUN_ID/);
assert(readme.split('\n').includes(`cli_version="${pack.version}"`));
assert(!readme.includes('@pack-version'));
const firstPdfGuide =
  'https://github.com/hpoenixf/fundlix/blob/main/docs/research-cli-start.md#first-pdf';
assert(help.includes(firstPdfGuide));
assert.match(help, /no key or model request/);
assert.match(help, /prepares a Run, not an answer/);
assert(readme.includes(firstPdfGuide));
assert.match(readme, /It sends no model request and does not produce an answer/);
assert(readme.includes('--package="@fundlix/cli@${cli_version}"'));
assert(readme.includes('--package="$FUNDLIX_CLI_TARBALL"'));
for (const guide of [help, readme]) {
  assert.match(guide, /fundlix demo --list/);
  assert.match(guide, /fundlix demo --case document-compare/);
  assert.match(guide, /fundlix demo --case career-break/);
  assert.match(guide, /fundlix demo --case retirement-pause/);
}
const { cases } = json('demo', '--list');
assert(Array.isArray(cases));
assert(cases.includes('career-break'));
assert(cases.includes('retirement-pause'));
const example = cases.find((id) => id === 'document-compare');
assert(example, 'The documented demo must be listed');
const selected = json('demo', '--case', example);
assert.equal(selected.mode, 'fixture');
assert(selected.cases.length > 0);
const demo = json('demo');
assert.equal(demo.cases.length, 4);
for (const item of [...selected.cases, ...demo.cases]) {
  assert.equal(item.status, 'completed');
  assert(existsSync(join(item.directory, 'report.md')));
  assert.match(
    run(cli, 'demo', '--observe', item.directory, '--summary'),
    /Recorded root outcome: completed/
  );
}
assert.match(run(cli, 'research', '--help'), /project init/);
assert.equal(spawnSync(cli, ['demo', '--live']).status, 2);
assert.equal(spawnSync(cli, ['data', 'missing.json']).status, 1);
checkFirstPdf(cli, pdfFixture);
checkResearch(cli);
const row = json('data', '--json');
assert(row.synthetic);
checkErrors(cli, row);
assert.equal(row.result.observation.source.reference, 'synthetic:unit-nav');
assert.deepEqual(json('read', row.runId), row);
const report = 'runs/' + row.runId + '/report.json';
const args = ['export', row.runId, 'nav', '1', '1'];
const answers = json(...args);
assert.equal(answers.answers[0].answer, row.answer);
save('answers.json', answers);

run('npm', ...install, '@fundlix/eval@0.4.0', '@fundlix/suite@0.1.0');
save(
  'install.json',
  JSON.parse(
    run(
      'npm',
      'ls',
      '--depth=1',
      '--json',
      '@fundlix/data',
      '@fundlix/cli',
      '@fundlix/eval',
      '@fundlix/suite'
    )
  )
);
save('cases.json', {
  schema: 'fundlix-eval-cases@1',
  cases: [
    {
      id: 'nav',
      version: '1',
      prompt: 'Return the synthetic NAV observation with its date, units and basis.',
      rubric: {
        version: '1',
        passPoints: 1,
        criteria: [
          {
            id: 'nav-line',
            label: 'Exact observation',
            points: 1,
            acceptedLines: [
              '510300 2028-02-29 unit-nav 1.2345 CNY currency-per-share per-share-unadjusted'
            ]
          }
        ],
        redLines: []
      }
    }
  ]
});
const evaluate = (path) => {
  run('node_modules/.bin/fundlix-eval', 'evaluate', 'cases.json', 'answers.json', path);
  return JSON.parse(readFileSync(path + '/result.json', 'utf8')).summary;
};
assert.equal(evaluate('scores').pass, 1);
save('research-cases.json', {
  schema: 'fundlix-eval-cases@1',
  cases: [
    {
      id: 'nav-definition',
      version: '1',
      prompt: 'What is a unit NAV? 单位净值是什么？',
      rubric: {
        version: '1',
        passPoints: 1,
        criteria: [
          {
            id: 'original',
            label: 'Exact synthetic response',
            points: 1,
            acceptedLines: ['A synthetic test answer.']
          }
        ],
        redLines: []
      }
    }
  ]
});
run(
  'node_modules/.bin/fundlix-eval',
  'evaluate',
  'research-cases.json',
  'research-answers.json',
  'research-scores'
);
assert.equal(JSON.parse(readFileSync('research-scores/result.json', 'utf8')).summary.pass, 1);
save('missing.json', { schema: answers.schema, answers: [] });
run('node_modules/.bin/fundlix-eval', 'evaluate', 'cases.json', 'missing.json', 'unscored');
assert.equal(JSON.parse(readFileSync('unscored/result.json', 'utf8')).summary.unscored, 1);
const change = 'openspec/changes/cli';
mkdirSync(change, { recursive: true });
const now = new Date().toISOString();
const artifacts = [
  'install.json',
  report,
  'answers.json',
  'scores/result.json',
  'research-answers.json',
  'research-scores/result.json'
];
writeFileSync(
  change + '/tasks.md',
  artifacts.map((file, i) => '- [x] 1.' + (i + 1) + ' [check-only] Check ' + file).join('\n')
);
writeFileSync(
  change + '/evidence.md',
  [
    '## Observation Log',
    '',
    '| Date / phase | Evidence ID | Task | Command | Actual result | Artifact | Revision | Origin |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...artifacts.map(
      (file, i) =>
        '| ' +
        now.slice(0, 10) +
        ' CHECK | EV-0' +
        (i + 1) +
        ' | 1.' +
        (i + 1) +
        ' | node packages/cli/check.mjs | passed | ' +
        file +
        ' | ' +
        revision +
        ' | observed-run |'
    )
  ].join('\n')
);
const check = ['evidence', 'lint', '--change', 'cli', '--stage', 'apply'];
const suite = 'node_modules/.bin/agent-engineering-suite';
const result = JSON.parse(run(suite, ...check));
assert.deepEqual(result.issues, []);
renameSync(report, report + '.held');
assert.notEqual(spawnSync(cli, args).status, 0);
const missing = spawnSync(suite, check, { encoding: 'utf8' });
assert.equal(missing.status, 1);
assert.deepEqual(JSON.parse(missing.stdout).issues, [
  'task 1.2: missing ordered CHECK observation with a local artifact'
]);
renameSync(report + '.held', report);
mkdirSync(preview, { recursive: true });
copyFileSync(pack.filename, join(preview, pack.filename));
console.log('Tested tarball', join(preview, pack.filename));
console.log('Passed offline CLI, Data, Eval and Suite checks', row.runId);
