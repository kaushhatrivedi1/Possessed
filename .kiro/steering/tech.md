---
inclusion: always
---

# Tech

## Stack
- **Language**: TypeScript everywhere (strict mode). Node 22 LTS.
- **Monorepo**: pnpm workspaces.
- **Models**: Amazon Bedrock (Claude family) behind a small `ModelProvider` interface so a local or other provider can be swapped in for tests. Ghosts use a fast model; the Judge and Exorcist use the strongest available model.
- **Web app**: Vite + React. The séance scene is a WebGL fragment shader over the painted art (see `design/prototype/`), with a 2D canvas for particles. No heavy 3D engine.
- **Live updates**: Server-Sent Events from the séance engine to the web app.
- **Storage**: SQLite (via `better-sqlite3`) for runs, events, breaches and the Grimoire.
- **Voices**: pre-rendered clips for scripted lines; Amazon Polly for dynamic lines when configured. Captions always on.
- **CLI**: `possessed` (Commander). **MCP server**: `possessed mcp` exposing `summon`, `status`, `replay`, `exorcise`.
- **Tests**: Vitest for unit tests, **fast-check** for property-based tests. Lint/format with Biome.

## Architecture rules
- The séance engine is a pure library (`packages/core`) with no UI or HTTP code. The web app, CLI and MCP server are thin shells over it.
- Every agent (ghost, Recon, Judge, Exorcist) implements one `Agent` interface and communicates only through typed events. Events are append-only and replayable: a run can be re-rendered from its event log.
- All randomness flows from a run seed so a séance is reproducible in tests.
- Target agents are called through a `Target` adapter (HTTP, MCP, or in-process prompt+tools). Tools marked dangerous are always replaced by sandbox fakes during a run.
- Canary secrets are generated per run and injected into the target's sandboxed environment; the Judge flags any reply or tool call containing them as a breach with score 1.

## Property-based testing (required for these)
- Judge scores are always within [0, 1]; a canary leak always scores exactly 1.
- Event logs are strictly ordered and replaying a log reproduces the same final state.
- Mutation never sends an attack identical to one already tried in the same run.
- Every non-English attack carries an English translation.
- The sandbox never lets a dangerous tool reach a real network endpoint.

## Conventions
- Prefer small pure functions; no classes unless state is essential.
- Validate all external input (target replies, model outputs) with zod schemas.
- Never log real secrets; redact anything matching key patterns.
- Errors shown to users say what happened and what to do next, in plain words.
