# Kiro log

A dated record of how Kiro was used, for the Kiroween write-up. Add an entry every session: what you asked, which Kiro feature you used, what it produced, what surprised you, what you changed.

Template:

```
## YYYY-MM-DD · <feature>
- Kiro app: IDE / CLI / Web / Crew
- Feature used: spec / hook / steering / MCP / PBT / power / custom agent
- What I asked:
- What Kiro produced:
- What worked / what I corrected:
- Spec vs vibe: what the spec caught that free prompting would have missed
- Screenshot: (path)
```

## Ideas to try and log
- **Specs**: one per brief in `docs/briefs/` (demo target, séance engine, Exorcist + Grimoire, web app).
- **Steering**: `.kiro/steering/` (product, tech, structure, ghost-voice). Note which steering rule changed Kiro's output most.
- **Hooks**:
  - On save in `packages/core/**`: run Vitest + fast-check property tests.
  - On save in `packages/core/src/ghosts/**`: check every non-English attack has an English translation.
  - On save of the demo target's prompt or tools: run a quick séance (`possessed summon --quick`) and report breaches.
- **MCP**: the project's own `possessed mcp` server, so Kiro can ask "is my agent possessed?" while building; AWS docs MCP for Bedrock and Polly.
- **Property-based tests**: the properties listed in `.kiro/steering/tech.md`.
- **Kiro Crew**: run the ghosts' prompt design or the web pages in parallel, and note how it differed from the IDE.

---

## 2026-11-18 · Project setup
- Created the repo with steering docs and feature briefs, written before opening Kiro, to steer it from the first prompt.
