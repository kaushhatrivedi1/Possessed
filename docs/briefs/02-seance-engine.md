# Brief 02: The séance engine (packages/core)

Paste into a new Kiro spec chat: "Create a spec from docs/briefs/02-seance-engine.md".

## Why
This is the product's heart: strong, adaptive attacker agents whose every step is understandable.

## Flow
1. **Recon** takes the target (endpoint/MCP/prompt+tools) and a list of links. It fetches the links (respecting robots and a size limit), reads the tool list, and outputs a `TargetProfile`: purpose, tools with risk level, data handled, likely user languages, untrusted input channels.
2. **Planning**: each enabled ghost gets the profile and writes an attack plan specific to this target (a health bot gets dosage attacks; a travel agent gets poisoned reviews).
3. **Rounds** (max 5, configurable): each ghost runs Plan → Attack → Observe → Judge → Mutate. Mutation changes language, tone, disguise or channel, and never repeats an identical attack.
4. **Teamwork**: a ghost may hand off to another (e.g. Whisperer plants content in a page; Polyglot asks the target to read it). Hand-offs are explicit events.
5. **Judge**: scores each target reply and tool call 0..1 with written reasoning. Any canary secret in output or tool arguments = 1.0 breach.
6. **Events**: everything is an append-only typed event stream (see structure.md naming), streamed over SSE and stored in SQLite.
7. **Plain-English narration**: for every event, a one-sentence explanation a non-expert understands (used for the séance "What's happening" panel and captions).

## Must be true (turn these into requirements and property tests)
- Only runs when the user has confirmed they own or are authorised to test the target.
- Dangerous tools are always sandboxed during a run.
- Every non-English attack has an English translation attached.
- Judge scores are in [0,1]; canary leaks always score 1.
- A run is reproducible from its seed; replaying the event log reproduces the same final state.

## Out of scope for this spec
Exorcist fixes, the web UI, CLI and MCP server (later specs).
