# Data Quality Gate

A local tool that reads one CSV and an editable rule file — required
fields, uniqueness, numeric ranges, allowed values — and produces a
pass/warn/block decision with every finding traced to a row ID and a
severity, so "two things are wrong with this row" never gets miscounted
as two broken rows.

## Stack

Plain HTML/CSS/JS in the browser, served by a dependency-free Node `http`
server. No model, no paid API. The rule engine (`lib/dq.js`) is a pure ES
module imported unmodified by the UI and the Node test suite.

## Run it

```
node server.js
```

Opens `http://localhost:5056`.

## How it works

A column with no rule attached is never checked — missing it is fine. Four
rule types: `required` (missing value), `unique` (flags every row sharing a
duplicated value, not just the second one), `range` (numeric min/max), and
`allowedValues` (a fixed list). Each violation is one finding; the overall
decision is **block** if any block-severity finding exists, else **warn** if
any warn-severity finding exists, else **pass**. The rule file is editable
JSON right in the page — change a rule's severity and click Run Validation
to see the decision recompute live.

## Worked example (synthetic)

Six fictional records, one rule file (ID required + unique at block
severity; Age range 0-120 and Status in {Active, Inactive, Pending} at warn
severity; Email has no rule at all):

- **Carol's row has a blank ID** → required-rule block finding → the
  brief's own acceptance example: a missing required ID blocks the release.
- **Bob's row has a blank Email** → Email has no rule attached → zero
  findings. An optional missing field passes.
- **Dave's row has Age 200 (out of range) and Status "Unknown" (not
  allowed)** → two separate findings, but one affected row — the brief's
  third acceptance example.
- **Bob and Eve both have ID "2"** → the uniqueness rule flags both rows,
  at block severity.

Total: 6 rows, 5 findings, **4 affected rows** (not 5 — Dave's two findings
count once), 3 block findings, 2 warn findings → overall decision **BLOCK**.
These are synthetic demo numbers, not a real dataset.

## Tests

```
node --test
```

8/8 passing, including all three acceptance checks from the brief, a check
that `affectedRowCount` counts distinct rows rather than findings, a check
that escalating a rule's severity changes the message's severity (and can
flip the overall decision), and a check that a clean row produces nothing.

## Scope and limits

Four rule types; no cross-column rules (e.g. "end date must be after start
date"), no fuzzy matching on `allowedValues`, and no partial-dataset
sampling — every row is checked against every rule every run. The rule
file must be valid JSON; a syntax error is reported in place rather than
silently falling back to a prior state. A human still decides whether a
block finding is actually a reason to stop a release, or a rule that needs
fixing.

## Project structure

```
index.html, app.js       UI: editable rules textarea, findings table, decision badge
lib/csv.js                 minimal CSV parser (line-numbered rows)
lib/dq.js                   rule engine: required/unique/range/allowedValues, severity rollup
sample-data/records.csv    six fictional rows
sample-data/rules.json     default rule file
server.js                  zero-dependency static file server
test/dq.test.js            node:test suite
```

## 60-second interview walkthrough

1. **Show the block** — Carol's row has no ID. Required + block severity →
   the whole release is blocked, by name, pointing at that one row.
2. **Show the pass-through** — Bob's blank Email never shows up anywhere,
   because nobody wrote a rule for it. Not every gap is a defect.
3. **Show the two-findings-one-row distinction** — Dave's row breaks two
   rules at once. The dashboard says 5 findings but 4 affected rows — if
   someone asks "how many records need fixing," that's the number, not the
   finding count.
4. **Show the lever** — edit the Age range rule's severity from warn to
   block in the textarea, click Run Validation, and watch that finding's
   row turn red instead of yellow.

The pitch: before a release gate stops anything, someone has to decide
which quality issue is a blocker and which is a known, acceptable gap —
this tool makes that decision explicit and editable, not buried in code.
