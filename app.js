import { parseCSV } from './lib/csv.js';
import { validate } from './lib/dq.js';

const el = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

let state = { rows: [], csvText: '' };

async function load() {
  const [csvText, rulesText] = await Promise.all([
    fetch('sample-data/records.csv').then((r) => r.text()),
    fetch('sample-data/rules.json').then((r) => r.text()),
  ]);
  state.csvText = csvText;
  state.rows = parseCSV(csvText).rows;
  el('csvPreview').textContent = csvText;
  el('rulesText').value = rulesText;
  run();
}

function run() {
  el('rulesError').textContent = '';
  let config;
  try {
    config = JSON.parse(el('rulesText').value);
  } catch (err) {
    el('rulesError').textContent = 'Invalid JSON: ' + err.message;
    return;
  }

  const result = validate(state.rows, config);
  const badgeClass = { pass: 'decision-pass', warn: 'decision-warn', block: 'decision-block' }[result.decision];

  const rowsHtml = (list) =>
    list
      .map(
        (f) => `<tr class="sev-${f.severity}"><td>${f.severity}</td><td>${escapeHtml(f.rowId)}</td><td>${escapeHtml(f.column)}</td><td>${escapeHtml(f.ruleType)}</td><td>${escapeHtml(f.message)}</td></tr>`
      )
      .join('');

  el('results').innerHTML = `
    <h2>Results</h2>
    <div class="decision-badge ${badgeClass}">${result.decision.toUpperCase()}</div>
    <div style="margin-top:12px">
      <span class="pill"><b>${result.totalRows}</b> rows</span>
      <span class="pill"><b>${result.findings.length}</b> findings</span>
      <span class="pill"><b>${result.affectedRowCount}</b> affected rows</span>
      <span class="pill"><b>${result.blockFindings.length}</b> block</span>
      <span class="pill"><b>${result.warnFindings.length}</b> warn</span>
    </div>
    <table>
      <thead><tr><th>Severity</th><th>Row ID</th><th>Column</th><th>Rule</th><th>Message</th></tr></thead>
      <tbody>${rowsHtml(result.blockFindings)}${rowsHtml(result.warnFindings)}</tbody>
    </table>
  `;
}

el('runBtn').addEventListener('click', run);
load().catch((err) => {
  el('rulesError').textContent = 'Failed to load: ' + err.message;
});
