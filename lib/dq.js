// Applies an editable rule file to CSV rows: required, unique, range, and
// allowedValues checks, grouped by severity into a pass/warn/block decision.
// A column with no rule attached is never checked - missing it is fine.

function rowLabel(row, idColumn) {
  const id = row.values[idColumn];
  return id && id.trim() !== '' ? id : `(line ${row.line}, no ${idColumn})`;
}

function finding(row, idColumn, rule, message) {
  return {
    line: row.line,
    rowId: rowLabel(row, idColumn),
    column: rule.column,
    ruleType: rule.type,
    severity: rule.severity,
    message,
  };
}

export function validate(rows, config) {
  const { idColumn, rules } = config;
  const findings = [];

  for (const rule of rules) {
    if (rule.type === 'required') {
      for (const row of rows) {
        const v = row.values[rule.column];
        if (v === undefined || v.trim() === '') {
          findings.push(finding(row, idColumn, rule, `${rule.column} is required but missing.`));
        }
      }
    } else if (rule.type === 'unique') {
      const seen = new Map();
      for (const row of rows) {
        const v = row.values[rule.column];
        if (v === undefined || v.trim() === '') continue; // a missing value is a 'required' rule's concern, not uniqueness
        if (!seen.has(v)) seen.set(v, []);
        seen.get(v).push(row);
      }
      for (const [v, dupRows] of seen) {
        if (dupRows.length > 1) {
          for (const row of dupRows) {
            findings.push(finding(row, idColumn, rule, `${rule.column} value "${v}" is duplicated across ${dupRows.length} rows.`));
          }
        }
      }
    } else if (rule.type === 'range') {
      for (const row of rows) {
        const raw = row.values[rule.column];
        if (raw === undefined || raw.trim() === '') continue;
        const num = Number(raw);
        if (Number.isNaN(num) || num < rule.min || num > rule.max) {
          findings.push(finding(row, idColumn, rule, `${rule.column} value "${raw}" is outside the allowed range [${rule.min}, ${rule.max}].`));
        }
      }
    } else if (rule.type === 'allowedValues') {
      for (const row of rows) {
        const raw = row.values[rule.column];
        if (raw === undefined || raw.trim() === '') continue;
        if (!rule.values.includes(raw)) {
          findings.push(finding(row, idColumn, rule, `${rule.column} value "${raw}" is not one of: ${rule.values.join(', ')}.`));
        }
      }
    }
  }

  const affectedLines = new Set(findings.map((f) => f.line));
  const hasBlock = findings.some((f) => f.severity === 'block');
  const hasWarn = findings.some((f) => f.severity === 'warn');
  const decision = hasBlock ? 'block' : hasWarn ? 'warn' : 'pass';

  return {
    decision,
    totalRows: rows.length,
    findings,
    affectedRowCount: affectedLines.size,
    blockFindings: findings.filter((f) => f.severity === 'block'),
    warnFindings: findings.filter((f) => f.severity === 'warn'),
  };
}
