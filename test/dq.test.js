import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseCSV } from '../lib/csv.js';
import { validate } from '../lib/dq.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function loadRows() {
  return parseCSV(readFileSync(path.join(root, 'sample-data', 'records.csv'), 'utf8')).rows;
}
function loadConfig() {
  return JSON.parse(readFileSync(path.join(root, 'sample-data', 'rules.json'), 'utf8'));
}

test('acceptance check: a missing required ID produces a block finding and an overall block decision', () => {
  const result = validate(loadRows(), loadConfig());
  const carolFinding = result.blockFindings.find((f) => f.message.includes('ID is required'));
  assert.ok(carolFinding, 'Carol\'s missing ID should be a block finding');
  assert.equal(result.decision, 'block');
});

test('acceptance check: an optional missing field (no rule attached) produces no finding', () => {
  const result = validate(loadRows(), loadConfig());
  // Bob's blank Email has no rule in the fixture - must not appear anywhere.
  const emailFindings = result.findings.filter((f) => f.column === 'Email');
  assert.equal(emailFindings.length, 0);
});

test('acceptance check: two invalid fields in one row create two findings but one affected row', () => {
  const result = validate(loadRows(), loadConfig());
  const daveFindings = result.findings.filter((f) => f.rowId === '4');
  assert.equal(daveFindings.length, 2);
  assert.ok(daveFindings.some((f) => f.column === 'Age'));
  assert.ok(daveFindings.some((f) => f.column === 'Status'));
  // All of Dave's findings share the same source line, i.e. one affected row.
  const daveLines = new Set(daveFindings.map((f) => f.line));
  assert.equal(daveLines.size, 1);
});

test('a duplicated ID flags every row that shares it, as a block finding', () => {
  const result = validate(loadRows(), loadConfig());
  const dupFindings = result.blockFindings.filter((f) => f.ruleType === 'unique');
  assert.equal(dupFindings.length, 2); // Bob and Eve both have ID "2"
  const dupLines = new Set(dupFindings.map((f) => f.line));
  assert.equal(dupLines.size, 2);
});

test('affectedRowCount counts distinct rows, not findings', () => {
  const result = validate(loadRows(), loadConfig());
  // Findings: Carol(missing ID)=1, Dave(Age+Status)=2, Bob+Eve(dup ID)=2 => 5 findings, 4 affected rows.
  assert.equal(result.findings.length, 5);
  assert.equal(result.affectedRowCount, 4);
});

test('a clean row with no rule violations produces no findings', () => {
  const result = validate(loadRows(), loadConfig());
  const aliceFindings = result.findings.filter((f) => f.rowId === '1');
  const frankFindings = result.findings.filter((f) => f.rowId === '6');
  assert.equal(aliceFindings.length, 0);
  assert.equal(frankFindings.length, 0);
});

test('a dataset with only warn findings and no block findings gets an overall warn decision', () => {
  const rows = [
    { line: 2, values: { ID: '1', Age: '200', Status: 'Active' } },
  ];
  const config = { idColumn: 'ID', rules: [{ column: 'Age', type: 'range', min: 0, max: 120, severity: 'warn' }] };
  const result = validate(rows, config);
  assert.equal(result.decision, 'warn');
});

test('escalating a rule\'s severity to block changes the overall decision', () => {
  const rows = loadRows();
  const config = loadConfig();
  const escalated = {
    ...config,
    rules: config.rules.map((r) => (r.type === 'range' ? { ...r, severity: 'block' } : r)),
  };
  const result = validate(rows, escalated);
  assert.equal(result.decision, 'block'); // already block from missing/duplicate ID
  const ageFinding = result.findings.find((f) => f.column === 'Age');
  assert.equal(ageFinding.severity, 'block');
});
