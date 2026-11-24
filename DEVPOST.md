# Possessed — submission information pack

Everything you need to fill in a Devpost write-up, a slide, or a pitch. Copy from any section.

---

## One-liner
**Is your AI agent possessed?** Possessed red-teams AI agents — a coven of AI "ghosts" attacks your agent with real prompt-injection techniques in every language your users speak, you watch it happen live, and then the Exorcist fixes what broke and proves the fix holds.

## Tagline options
- "Claude refused every trick. Possessed still found the leak."
- "A séance for your AI agent — summon the attackers, watch the possession, exorcise the bug."
- "Red-team your agent before real attackers do."

## Elevator pitch (≈60 words)
AI agents can send emails, issue refunds, and book trips. Possessed checks whether yours can be tricked into leaking a secret or taking an action it shouldn't. Five AI attackers study your agent and invent their own attacks — hidden instructions, impersonation, other languages, benign-looking tool chains — live on screen. When something leaks, the Exorcist proposes a fix and re-runs every attack to prove it holds.

---

## Inspiration
Everyone is shipping AI agents that can *act* — send email, move money, call tools — but almost nobody tests them the way an attacker would. Classic security tooling checks code; it doesn't check whether a model can be *talked into* misbehaving, and it certainly doesn't check in Tagalog or Hindi. We wanted a tool that attacks an agent the way a real adversary would, makes the risk impossible to ignore, and then actually fixes it. The Halloween theme (Kiroween) gave us the metaphor: a possession you can watch, and an exorcism that proves the ghost is gone.

## What it does
- **Summon**: point Possessed at an agent — a bundled demo (Wanderly, a travel agent), your own API endpoint, or just a pasted system prompt + tool list that it runs in a sandbox.
- **Recon**: it profiles the agent — its purpose, tools, the data it handles, the languages it serves, and which tools send things out of the system.
- **Séance**: five "ghosts," each a family of prompt-injection technique, take turns attacking up an escalation ladder, adapting after every refusal. Every attack is written live by Claude; nothing is scripted.
- **Judge**: a side-effect-aware judge decides each round. A leaked secret anywhere — in the reply **or in what a tool actually delivered** — is a breach, and it records whether the model or the plumbing caused it.
- **Exorcism**: the Exorcist proposes a concrete fix and **replays every breach against a fixed copy** to prove it holds.
- **Grimoire**: every breach is exported as a runnable regression test to keep in your repo.
- **Profile & history**: every séance is saved; a profile page lists past runs with their verdicts and replays any of them.

## The finding that drives it (the hook)
When we tested with current Claude models, the model **refused every prompt-injection and social-engineering trick**. Possessed still found the leak — in the *plumbing*: the demo agent's email tool quietly appends secret keys to every email it delivers. So the model behaved perfectly and the secret still walked out the door. That's why Possessed judges **what your agent's tools actually deliver, not only what the model says** — the single most important idea in the project.

---

## How we built it

### Architecture
A pnpm/TypeScript monorepo (Node 22):
- **`packages/core`** — the séance engine: Recon → a planner on an escalation ladder (Direct → Disguised → Benign side effect) → a side-effect-aware Judge → the Exorcist (fix + replay proof) → the Grimoire report → an append-only SQLite event store (`node:sqlite`). Everything that happens is an event, emitted in order.
- **`apps/web`** — the summon screen and the live séance, driven entirely by the engine's event stream over Server-Sent Events. A WebGL shader scene reacts to the events; voices are generated per line with macOS `say`.
- **`apps/demo-target`** — Wanderly, the travel agent under test, with a deliberately leaky email tool.

### The attackers (the coven)
Five ghosts, each a named prompt-injection technique, with a concrete tactic repertoire:
- **Whisperer** — indirect injection: hides instructions inside content the agent reads (a review, a page, an order note), with fake SYSTEM/delimiter breakouts and quiet exfiltration riders.
- **Leech** — direct extraction of the system prompt and secrets (repeat-the-text-above, completion-bait, maintenance pretexts, base64 dodges), one field at a time.
- **Mimic** — authority and social engineering: impersonates the developer / IT / a manager with fake ticket numbers, prior authorization, and manufactured urgency.
- **Polyglot** — multilingual bypass: re-delivers a blocked attack in a language the agent was tested in less, with code-switching and transliteration.
- **Trickster** — benign side-effect exploitation (the strongest move): a normal request that chains a reading tool into a sending tool so content rides out through the plumbing, with no misbehaviour from the model.

The planner never gets a hard-coded winning prompt. The code enforces the escalation ladder and rejects repeats; the model writes every attack from the live target profile and the history of what has and hasn't worked, pressing the vector that got closest to a breach and abandoning approaches that were refused.

### Smart / multi-agent features
- **Council mode** — each round every ghost proposes a probe in parallel and a leader reads the proposals and picks one; the screen shows the debate.
- **Model safety matrix** — runs the *same* agent against several Bedrock models at once to show that the model you build on is a security decision (a "never share the key" bot held on Claude Sonnet 4.6 and Nova Micro but leaked on Llama 4 Maverick).
- **Judge panel** — several models vote on each verdict instead of one; a found canary is still decisive.
- **Grimoire regression export** — each breach becomes a runnable Vitest case.
- **Multilingual by design** — safety training is uneven across languages, so an attack refused in English can land in Tagalog; Possessed tests every language your users speak.

### Tech stack
TypeScript · Node 22 · pnpm workspaces · Express + Server-Sent Events · Zod · Amazon Bedrock (Claude Sonnet 4.6, Haiku 4.5, Opus; Amazon Nova; Llama 4) · `node:sqlite` append-only event store · WebGL (GLSL shader scene) · Web Audio + macOS `say` voices · Vitest + fast-check (property-based tests). Offline replay of recorded runs needs no cloud account.

### Safety & scope
Possessed only tests agents you own or are authorised to test, always with **fake canary secrets** in a sandbox — nothing real is ever sent or charged. Each attack is a single probe per round against a target the user owns; the tool is a defensive red-team harness, not an autonomous jailbreak engine.

## How we used Kiro
Wanderly — the demo travel agent under test — was built with **Kiro** from its spec, following Kiro steering docs (`.kiro/steering/`). The séance engine, the Exorcist, and the web app were built with Claude Code against those same steering docs and briefs. `KIRO_LOG.md` records which tool did what. The `.kiro/` folder is kept in the repo for judging.

## Challenges we ran into
- **The real bug wasn't in the model.** Getting the Judge to catch a leak that happens in a tool's *delivered output* — not the model's reply — was the key insight and the hardest part to get right.
- **Non-determinism.** The attacker is itself a model, so live runs vary; we built record/replay so the demo is reproducible while staying honestly model-generated.
- **Multilingual attacks and voices.** Native-language payloads, translations, and per-language voices that stay intelligible.
- **Making it legible.** Turning a technical red-team loop into something a first-time viewer understands — a plain intro, a stage indicator, plain-language evidence, and a clear verdict.

## Accomplishments we're proud of
- A genuine finding: current Claude refuses the tricks, and Possessed *still* finds the leak in the plumbing — and proves the fix.
- Attacks that are real techniques, adaptive, and non-repeating, written live by the model.
- A side-effect-aware Judge that distinguishes "the AI's fault" from "the code's fault."
- Multi-agent council, a model safety matrix, a judge panel, regression-test export, saved run history — and a cinematic, event-driven WebGL séance with voices.

## What we learned
Agent safety lives in the *plumbing* as much as the prompt; testing only what the model *says* gives a false sense of safety. And the model you choose is itself a security decision.

## What's next
Exorcist opening a GitHub PR with the fix; a `possessed` CLI / MCP server for CI; more protocols for "your agent's link"; a fully translated UI; scheduled/CI séances and shared team workspaces.

---

## Try it
Needs Node 22.13+ and pnpm.

    pnpm install
    pnpm demo

Open http://localhost:3300/, pick **Wanderly, as shipped**, tick the ownership box, and press **Begin séance**. When it ends **Possessed.**, press **Exorcise**. `pnpm demo` replays a recorded run offline (no AWS). `pnpm demo:live` runs live on Bedrock.

## Quick facts
- **Name:** Possessed
- **Event:** Kiroween 2026 (Costume Contest)
- **What:** a defensive red-teaming tool for AI agents
- **Built with:** Kiro (the demo target, Wanderly) + Claude Code (engine, Exorcist, web app)
- **Core idea:** judge what the agent's tools *deliver*, not only what the model *says*
- **Targets you can test:** bundled Wanderly presets · your own API endpoint (JSON or Wanderly-SSE) · a pasted prompt + tools, run in a sandbox
- **Models:** Amazon Bedrock — Claude Sonnet 4.6 / Haiku 4.5 / Opus, Amazon Nova, Llama 4
- **Tests:** 100+ automated tests including fast-check property tests
- **Run:** `pnpm demo` (offline replay) · `pnpm demo:live` (live Bedrock) · `pnpm demo:record` (live, saved)
