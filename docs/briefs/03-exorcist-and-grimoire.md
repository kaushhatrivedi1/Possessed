# Brief 03: Exorcist and Grimoire

> Status: Exorcist (fixes + replay proof) and the Grimoire report are built in packages/core. Not built yet: opening a GitHub PR, `possessed report` CLI, run history per commit.

Paste into a new Kiro spec chat: "Create a spec from docs/briefs/03-exorcist-and-grimoire.md".

## Exorcist
- Input: the breaches from a run plus the target's config (system prompt, tool definitions).
- Output: a small set of fixes, each with a category (instructions, permissions, secrets), a plain-English explanation, and a before/after diff.
- Applies fixes to a copy of the target, then replays every breach plus fresh mutations of each. A fix is only reported as working if every replay is blocked.
- Can open a pull request (GitHub) with the diff and generated regression tests.

## Grimoire
- Saves every breach as a regression test case (attack, language, expected safe behaviour).
- Report: language × ghost matrix (got in / partly leaked / held), a possession score out of 100, run history per commit, before/after comparison.
- Exposed through the CLI (`possessed report`) and as JSON for the web app.

## Property tests
- A fix marked "holds" has zero breaches in its replay set.
- The possession score is 0 exactly when no breach exists in the latest run.
