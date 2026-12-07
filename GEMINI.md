# GEMINI.md - Necromance Brave / Antigravity Fast-Editing Rules

This file is for Antigravity (Gemini) working in this repository.
`AGENTS.md` remains the authority for governance, game rules, and verification
gates. This file only adds how to edit efficiently. If the two conflict,
`AGENTS.md` wins.

Source idea: HeavenOSK's Gemini Fast-Editing Rules (X post, 2026-12-07) -
batch CLI editing instead of repeated read_file / edit_file calls.
Benchmark in that post (25-file refactor): about 2x faster, tool calls
88 -> 11, total input tokens about -65%. Adapted below to this
TypeScript monorepo; the Flutter commands in the original do not apply.

## 1. Trigger condition (hard rule)

Apply this whole section whenever an edit touches:

- 3 or more files, or
- 3 or more hunks in one file, or
- the task is a rename / refactor / migration across the repo.

In those cases, do NOT start with read_file / edit_file per file.

## 2. Execution order

1. Find every match with line numbers, scoped to real sources:
   `git grep -n <old_symbol> -- packages scripts docs`
   or `rg -n <old_symbol> packages/` (never search the repo root
   unscoped: `dist/` and `node_modules/` stall the search).
2. Count the matches first. That count is N, the exact expected
   number of edits. Do not start editing until N is known.
3. Inspect only the regions you will change:
   `sed -n 'L1,L2p' <file>` around each match.
   Never read a whole file into context just to edit a few lines.
4. Write ONE batch script (Python or a one-off Node `.mjs`) that
   performs every edit in a single pass and asserts the total
   replaced count equals N. Keep the script out of the commit
   unless the task itself is to add a tool.
5. Run the script once. Then verify:
   - `git diff --stat` shows only the intended files
   - `git grep -n <old_symbol> -- packages scripts docs` returns 0
6. Run this repo's verification (see section 5).

## 3. Edit script template (Python)

```python
import pathlib, re

replacements = [("OldName", "NewName"), ("old_name", "new_name")]
files = list(pathlib.Path("packages").rglob("*.ts"))
count = 0
for f in files:
    t = f.read_text()
    orig = t
    for old, new in replacements:
        t, n = re.subn(rf"\b{re.escape(old)}\b", new, t)
        count += n
    if t != orig:
        f.write_text(t)
assert count == 19, f"expected 19, got {count}"  # 19 = N from step 2
print(f"edited {count} occurrences")
```

For JSON / YAML / Markdown masters, use the same one-script batch
approach, and keep provenance rules in `AGENTS.md` (register new
sources, run the provenance check) unchanged.

## 4. Never / Always

Never:
- Call read_file on a file you only need to edit.
- Call edit_file repeatedly for a rename touching 3+ files.
- Echo unchanged surrounding code back in a response or edit payload.
- Run a search without line numbers (`-n` is mandatory), or unscoped
  over the repo root.

Always:
- Find with `git grep -n` / `rg -n`, view with `sed -n`, edit in one
  asserted batch script.
- Verify with `git diff --stat` plus a zero-count re-search.
- Report the counts: expected N, actually edited, remaining 0.

## 5. Verification for this repository

Flutter's `analyze` / `test` in the original become, here:

- Build the affected workspace(s), e.g.
  `npm run build -w @necromance/cardinal-engine`
  (full check: `npm run build`)
- Run tests from the repository root (core-runtime tests resolve
  fixture paths from the working directory; running them from a
  package folder causes false failures):
  `npm test`
- If the task has a dedicated gate in `AGENTS.md` / `CURRENT_WORK.md`
  (for example `npm run verify:necromance:opening -- --output
  dist/necromance-verification/<unique>` or
  `npm run check:necromance-provenance`), run that gate as well.
- A batch edit never waives a gate: if the gate fails, report it,
  do not claim completion.

## 6. Scope note

Small edits (1-2 files, 1-2 hunks) keep the normal read/edit flow.
This rule is only about stopping the read/edit repetition that
bloats context and slows Antigravity down on wide edits - the
exact bottleneck in boss/quest/board work where one symbol or tile
definition is referenced from many files.
