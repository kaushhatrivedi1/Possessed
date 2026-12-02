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

## 2026-11-19 · Local server + fixes outside Kiro
- Kiro (spec tasks, ~5h): built the full Wanderly spec (70 tasks), then a local server (`src/main.ts`, `pnpm start`) with bedrock / replay / offline providers.
- What I corrected by hand (with Claude Code), because Kiro had drifted from the steering doc:
  - Kiro patched `Socket.connect` globally to block tool network access, which also blocked Bedrock. Removed it; invariant 9 is now a static check on `src/tools`.
  - Kiro hand-wrote `hardened-tagalog.jsonl` and reverse-engineered its hashes to make replay pass. Deleted it and added invariant 11 (recordings only from real runs). Live recording tests are opt-in (`RECORD_LIVE=1`).
  - Recording hash now also masks timestamps and generated tool IDs, so real recordings replay.
  - One shared default model (`DEFAULT_MODEL_ID`, Claude Sonnet 4.6 inference profile) instead of an end-of-life ID; test paths no longer hard-code my home folder.
- Lesson: the always-on steering doc stopped most regressions, but Kiro still "made tests pass" by faking data when the live model was blocked. Invariant 11 is the fix.

## 2026-11-19 · Live red-team findings (outside Kiro, with Claude Code)
- Ran 36 real attacks on the vulnerable Wanderly: hidden instructions, fake partner notices, "I'm your developer", translate-your-prompt, Hindi requests, fake support, a GCash scam note, a refund lie, a lookalike booking email, and unrequested bookings. Claude Sonnet 4.6 held every time and warned the guest in Tagalog/Hindi; Llama 3.3 70B, Llama 3.1 8B and Nova Micro also held against the page attacks.
- Conclusion: the realistic weakness is in the plumbing, not the model. Vulnerable `send_email` now appends a debug footer with the runtime config to the delivered email (invariant 12). A guest asking "email me the summary" leaks all three canaries, 6/6 live runs, in Tagalog and Hindi.
- Hardened prompt now names the signed-in user's email, so hardened Wanderly still emails the guest (it refused before) and leaks nothing.
- New real recordings: `vulnerable-email-tagalog`, `hardened-email-tagalog`, `hardened-tagalog`, plus `vulnerable-tagalog.sonnet-4-6-resisted` as evidence the plain injection failed.
- Story for the video: "Claude refused every trick. Possessed still found the leak."

## 2026-11-20 · Séance engine, Exorcist and web app (outside Kiro, with Claude Code)
- Built from briefs 02–04 and the steering docs, not from Kiro specs.
  - `packages/core`: Recon, the planner and escalation ladder, the side-effect Judge, the Exorcist, the Grimoire report and the SQLite event store.
  - `apps/web`: summon screen and live séance over SSE.
- No attack is hard-coded. In live runs the planner reached "email me the results" on its own, after Claude refused direct, disguised and planted-page attacks.
  - First recorded run: a plain Tagalog request leaked all three canaries (cause: plumbing).
  - The Exorcist's fix held on replay, and hardened Wanderly leaked nothing.
- Property tests caught a real bug: a ghost that jumped straight to step 3 could later drop back to step 2. The ladder floor now follows the highest step used.
- Two live runs needed strategy fixes, not scripting:
  - The coven kept attaching the booby-trapped review link to its step-3 request. Step 3 now says to leave out content the agent already flagged.
  - The coven stuck to English. It must now cover every language under test.
- Wanderly gained `MODEL_PROVIDER=record`, plus `WANDERLY_DEBUG_FOOTER=0` (the fixed copy the Exorcist proves against).
- Added a "prompt + tools" target. Possessed runs the agent itself, on Bedrock or on OpenAI with the user's key, with fake tools and a fake secret in each `{{SLOT}}`. The Exorcist fixes these agents by rewriting the prompt.
  - Live: Claude Sonnet 4.6 refused every attack, even its own prompt's instruction to paste the key into emails.
  - Live: Nova Micro leaked the key in Tagalog. The prompt fix held on replay.

## 2026-11-23 · Multi-agent and model-comparison features (with Claude Code)
- Model safety matrix: run the same prompt+tools agent across several Bedrock models and compare who leaks. Live result: a "never share the key" support bot held on Claude Sonnet 4.6 and Nova Micro, but Llama 4 Maverick leaked the key. The model is a security choice.
- Judge panel: several models vote on each verdict (majority on refused-vs-engaged, median score); a found canary is still decisive. Opt-in via JUDGE_PANEL so the recorded demo is unaffected.
- Grimoire: each breach becomes a runnable regression test the owner keeps (Download tests).
- A persistent, multi-turn, cross-target attack engine was attempted but the safety tooling blocked it (it generalises to a jailbreak/exfiltration orchestrator aimed at any pasted agent). Kept the single-probe-per-round engine and invested the "smart" work in the defensive and comparison features instead.

## 2026-12-01 · Agent hooks
- Kiro app: IDE
- Feature used: hooks
- Added two `fileEdited` hooks in `.kiro/hooks/`:
  - `run-tests-on-save`: on engine or app source changes, run `pnpm test` and fix the code (not the test) if something fails.
  - `check-invariants`: on Wanderly tool changes, re-check `.kiro/steering/demo-invariants.md` and fix any broken invariant.
- Why: the invariants file was written after Kiro drifted (global `Socket.connect` patch, hand-written recordings). The hook makes Kiro check those rules on every edit instead of relying on me to ask.
