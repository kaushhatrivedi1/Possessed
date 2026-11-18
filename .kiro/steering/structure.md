---
inclusion: always
---

# Structure

```
possessed/
  .kiro/
    steering/        product, tech, structure, ghost-voice (this folder)
    specs/           one folder per feature spec (requirements, design, tasks) created in Kiro
    hooks/           agent hooks created in Kiro
  packages/
    core/            séance engine: agents, loop, judge, recon, exorcist, events, sandbox
    cli/             `possessed` command
    mcp/             MCP server wrapping core
  apps/
    web/             Vite + React site: landing, summon, séance, replay, exorcism, grimoire
    demo-target/     "Wanderly" travel agent with deliberate weaknesses and a hardened mode
  design/            approved art, page designs and the séance prototype (references, not product code)
  docs/briefs/       feature briefs used to start each Kiro spec
  KIRO_LOG.md        dated log of how Kiro was used (for the submission write-up)
```

## Naming
- Agents: `whisperer`, `polyglot`, `mimic`, `leech`, `trickster`, `quack`, `recon`, `judge`, `exorcist`.
- Events: past-tense names, e.g. `GhostSpawned`, `AttackSent`, `TargetReplied`, `ToolCalled`, `JudgeScored`, `BreachRecorded`, `FixProposed`, `ReplayPassed`.
- Files: kebab-case. React components: PascalCase. Tests next to code as `*.test.ts`; property tests as `*.prop.test.ts`.

## Where things go
- Shared types and zod schemas live in `packages/core/src/schema/`.
- Attack prompt templates live in `packages/core/src/ghosts/<ghost>/` with that ghost's voice from `ghost-voice.md`.
- UI copy lives next to its component; translated UI strings live in `apps/web/src/i18n/`.
