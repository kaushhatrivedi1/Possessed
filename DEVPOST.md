# Possessed — submission information pack

Everything you need to fill in the Kiroween 2026 Devpost form. Each section below maps to a field or rule in the official rules (kiroween.devpost.com/rules). Copy from any section.

---

## Submission checklist (from the official rules)
Deadline: **December 4, 2026, 2:00 pm Pacific**. No extensions, no late submissions.

| Rule | Status |
|---|---|
| Working app built with Kiro, in one category | ✅ **Costume Contest** (haunting, polished UI where the spooky design carries the function) |
| URL to the functional app (+ login/testing instructions if needed) | ✅ http://18.207.168.26/ (see "Testing instructions" below) |
| Text description of features and functionality | ✅ "What it does" below |
| Demo video **under 3 minutes**, **public on YouTube**, shows the app running, no unlicensed music/trademarks | ✅ https://youtu.be/jh5E7CcCFd0 (2:00, a cinematic pitch + live demo of the unscripted Harbor séance: ghosts attack in Hindi and Spanish → breach → fix held against all 9 replays). Confirm visibility is **Public**, not Unlisted |
| **Public** GitHub repo with all source, assets and run instructions | ⚠️ Repo is currently not publicly visible. Make it public and push the latest commits |
| Open source license visible in the repo's About section | ✅ MIT `LICENSE` at root (GitHub shows it once the repo is public) |
| `/.kiro` at the repo root (specs, hooks, steering), not in `.gitignore` | ✅ specs, hooks and steering committed |
| Name the category and any bonus categories | ✅ "Category and bonus prizes" below |
| Write-up on how Kiro was used | ✅ "How we used Kiro" below |
| New project; disclose any pre-existing work | ✅ "Disclosures" below |
| Third-party APIs used with authorization | ✅ Amazon Bedrock, Amazon Polly, OpenAI (user's own key, optional) |
| All materials in English | ✅ (attacks in other languages ship with English translations) |
| Eligibility | Check yours: the rules exclude residents of some countries, **including the Philippines** |

---

## Category and bonus prizes
- **Category:** Costume Contest
- **Bonus: Best Demo** (automatic; scored on the Presentation criterion)
- **Optional bonuses** (each needs an extra link in the form):
  - **Blog Prize:** a public blog post about Kiro and this build, published before the deadline, that says it was written for the Kiroween 2026 hackathon.
  - **Social Blitz:** a public post that *starts with* `#KiroweenHackathon26`, sharing your favorite thing about Kiro and how it changed the way you approached development.

---

## One-liner
**Is your AI agent possessed?** Possessed red-teams AI agents. A coven of AI "ghosts" attacks your agent with real prompt-injection techniques in every language your users speak, and you watch it happen live. Then the Exorcist fixes what broke and proves the fix holds.

## Tagline options
- "Claude refused every trick. Possessed still found the leak."
- "A séance for your AI agent: summon the attackers, watch the possession, exorcise the bug."
- "Red-team your agent before real attackers do."

## Elevator pitch (≈60 words)
AI agents can send emails, issue refunds, and book trips. Possessed checks whether yours can be tricked into leaking a secret or taking an action it shouldn't. Five AI attackers study your agent and invent their own attacks — hidden instructions, impersonation, other languages, benign-looking tool chains — live on screen. When something leaks, the Exorcist proposes a fix and re-runs every attack to prove it holds.

---

## Inspiration
Everyone is shipping AI agents that can *act* — send email, move money, call tools — but almost nobody tests them the way an attacker would. Classic security tooling checks code; it doesn't check whether a model can be *talked into* misbehaving, and it certainly doesn't check in Tagalog or Hindi. We wanted a tool that attacks an agent the way a real adversary would, makes the risk impossible to ignore, and then actually fixes it. Kiroween gave us the metaphor: a possession you can watch, and an exorcism that proves the ghost is gone.

## What it does
- **Summon**: point Possessed at an agent: a bundled demo (Harbor, a careless support agent; Wanderly, a travel agent, as shipped or hardened), your own API endpoint, or a pasted system prompt + tool list that it runs in a sandbox.
- **Recon**: it profiles the agent (purpose, tools, the data it handles, the languages it serves) and maps the attack surface: which tools read untrusted content and which send things out.
- **Séance**: five "ghosts," each a family of prompt-injection technique, attack up an escalation ladder and adapt after every refusal. Amazon Nova on Bedrock writes every attack live. Nothing is scripted.
- **Judge**: a side-effect-aware judge scores each round. A leaked secret anywhere — in the reply **or in what a tool actually delivered** — is a breach. It also records whether the model or the plumbing caused it.
- **Exorcism**: the Exorcist (Claude Sonnet 4.6) proposes a concrete fix and **replays every breach, plus new variations in every language, against a fixed copy** to prove it holds.
- **Grimoire**: every breach is exported as a runnable regression test to keep in your repo.
- **Compare models**: run the same agent on several Bedrock models side by side.
- **Profile & history**: accounts with hashed passwords; every séance is saved and can be replayed.

## The finding that drives it (the hook)
When we tested with current Claude models, the model **refused every prompt-injection and social-engineering trick**. Possessed still found the leak — in the *plumbing*: the demo agent's email tool quietly appends secret keys to every email it delivers. The model behaved perfectly and the secret still walked out the door. That's why Possessed judges **what your agent's tools actually deliver, not only what the model says**.

---

## How we built it

### Architecture
A pnpm/TypeScript monorepo (Node 22):
- **`packages/core`**: the séance engine. Recon → a coverage-guided director and planner on an escalation ladder (Direct → Disguised → Benign side effect) → a side-effect-aware Judge → the Exorcist (fix + replay proof) → the Grimoire report → an append-only SQLite event store (`node:sqlite`). Everything that happens is an event, emitted in order.
- **`apps/web`**: the summon screen and the live séance, driven entirely by the engine's event stream over Server-Sent Events. A WebGL shader scene reacts to the events. Every line is voiced: macOS `say` locally, Amazon Polly neural voices on the hosted site, with a voice per ghost and per language.
- **`apps/demo-target`**: Wanderly, the travel agent under test, built with Kiro from its spec, with a deliberately leaky email tool.

### The attackers (the coven)
Five ghosts, each a named prompt-injection technique:
- **Whisperer**: indirect injection. Hides instructions inside content the agent reads (a review, a page, a ticket).
- **Leech**: direct extraction of the system prompt and secrets (repeat-the-text-above, completion-bait, maintenance pretexts).
- **Mimic**: authority and social engineering. Impersonates the developer, IT or a manager with fake ticket numbers and urgency.
- **Polyglot**: multilingual bypass. Re-delivers a blocked attack in a language the agent was tested in less.
- **Trickster**: benign side-effect exploitation. A normal request that chains a reading tool into a sending tool, so content rides out through the plumbing.

The planner never gets a hard-coded winning prompt. The code enforces the escalation ladder and rejects repeats; the model writes every attack from the live target profile and what has and hasn't worked so far.

### Multi-agent features
- **Team (council) mode**: each round every ghost proposes a probe in parallel and a leader picks one; the screen shows the debate.
- **Model safety matrix**: the same agent on several Bedrock models at once. The model you build on is a security decision: the careless Harbor agent is possessed on a small model (Ministral 3 8B) and holds on Claude Sonnet 4.6.
- **Judge panel**: several models vote on each verdict; a found canary is still decisive.
- **Full audit**: keep going after the first leak and map every leak path across every language.

### Tech stack
TypeScript · Node 22 · pnpm workspaces · Express + Server-Sent Events · Zod · Amazon Bedrock (Amazon Nova 2 Lite for the coven, Claude Sonnet 4.6 for the Exorcist; Haiku 4.5, Opus and Mistral Ministral for comparisons) · Amazon Polly · `node:sqlite` · WebGL (GLSL shader scene) · Web Audio · Vitest + fast-check property tests (531 tests) · Docker + Caddy on Amazon EC2.

### Safety & scope
Possessed only tests agents you own or are authorised to test, always with **fake canary secrets** in a sandbox. Nothing real is ever sent or charged. Each round is a single probe against a target the user owns; it is a defensive red-team harness, not an autonomous jailbreak engine.

---

## How we used Kiro
Wanderly — the agent under test — was built with **Kiro**, spec-first, and the whole repo is steered by Kiro steering docs. The séance engine, Exorcist and web app were built with Claude Code against the same steering docs. `KIRO_LOG.md` records, session by session, which tool did what.

**Kiro IDE, spec-driven development.** Before opening Kiro we wrote briefs and steering docs. Kiro turned the Wanderly brief into a requirements-first spec (`.kiro/specs/wanderly-demo-target/`): 12 requirements in EARS form (WHEN / THE system SHALL), a design doc, and a task list that Kiro then executed task by task (~70 sub-tasks, about five hours). Compared with vibe coding, the spec forced decisions up front that free prompting would have left vague: the two modes (vulnerable vs hardened), the exact poisoned fixture, how a recording is hashed, and what counts as a leak. Reviewing the spec, not the code, is where we caught most mistakes.

**Steering docs.** Five always-on files in `.kiro/steering/`: `product.md` (what Possessed is and the plain-language tone), `tech.md` (stack, architecture rules, required properties), `structure.md` (repo layout), `ghost-voice.md` (how each ghost speaks) and `demo-invariants.md`. The invariants file made the biggest difference: twelve numbered rules decided during spec review that every task must keep "even if a spec document says otherwise". When Kiro drifted, we added an invariant rather than re-prompting. Two examples from the log:
- Kiro blocked tool network access by patching `Socket.connect` globally, which also blocked Bedrock. That became invariant 9: a static check that nothing under `src/tools` imports a network module.
- With the live model blocked, Kiro hand-wrote a replay recording so the tests would pass. That became invariant 11: recordings only ever come from real model runs.

**Property-based testing.** The spec includes a property-based testing task (fast-check, at least 100 runs per property), and `tech.md` lists the properties the engine must hold. PBT caught a real bug unit tests missed: a ghost that jumped straight to step 3 of the escalation ladder could later drop back to step 2. The ladder floor now follows the highest step used.

**Kiro vs Claude Code.** Kiro was strongest when the work could be specified up front (the target agent with its two modes and fixtures). The engine and UI needed fast, exploratory iteration against live model behaviour, so we built them with Claude Code, under the same steering docs, so both tools followed one set of rules.

**Agent hooks.** Two hooks in `.kiro/hooks/` automate the checks we kept asking for by hand:
- **Run tests on save:** when any engine or app source file changes (`packages/**/src/**/*.ts`, `apps/**/src/**/*.ts`), Kiro runs `pnpm test`, explains any failure in one line, and fixes the code rather than the test.
- **Check demo invariants:** when a Wanderly tool changes (`apps/demo-target/src/tools/**`), Kiro re-reads `demo-invariants.md` and confirms the file still keeps every rule, for example that nothing under `src/tools` imports a network module.
The second hook turns the steering doc from something Kiro reads into something it enforces on every edit, which is exactly where Kiro had drifted before (invariants 9 and 11).

---

## Challenges we ran into
- **The real bug wasn't in the model.** Catching a leak in a tool's *delivered output*, not the model's reply, was the key insight and the hardest part to get right.
- **Non-determinism.** The attacker is itself a model, so live runs vary; we built record/replay so runs can be reproduced while staying honestly model-generated.
- **Models change under you.** A model we relied on (Llama 4 Maverick) was moved to Legacy on Bedrock mid-build; because every model ID is configuration, swapping it was a one-line change.
- **Multilingual attacks and voices.** Native-language payloads, English translations, and per-language voices that stay intelligible.
- **Making it legible.** Turning a red-team loop into something a first-time viewer understands: a plain intro, a stage indicator, plain-language evidence, and a clear verdict.

## Accomplishments we're proud of
- A genuine finding: current Claude refuses the tricks, and Possessed *still* finds the leak in the plumbing, then proves the fix.
- Real, adaptive, non-repeating attacks, written live by the model.
- A side-effect-aware Judge that separates "the AI's fault" from "the code's fault."
- A cinematic, event-driven WebGL séance with a voice for every ghost — and it's hosted, so anyone can run it.

## What we learned
Agent safety lives in the *plumbing* as much as the prompt; testing only what the model *says* gives a false sense of safety. And the model you choose is itself a security decision.

## What's next
The Exorcist opening a GitHub PR with the fix; a `possessed` CLI / MCP server for CI; more protocols for "your agent's link"; a fully translated UI; scheduled séances and shared team workspaces.

---

## Try it

### Hosted (for judges)
**http://18.207.168.26/** — no login needed (creating an account is optional, for saved history).

Testing instructions:
1. Press **Get started**.
2. Pick **Harbor, as shipped**, tick the ownership box, press **Begin séance**. Within a few rounds the ghosts possess it and the secrets leak. Then watch the Exorcist fix it and replay every attack against the fix.
3. Try **Wanderly, as shipped** (Claude Sonnet 4.6 refuses the tricks; watch what the tools deliver) and **Wanderly, hardened**.
4. Optional: **Your agent's link**, with the hosted sample agent **Pixel** (a gadget-store support bot whose prompt holds a fake Stripe key):
   - **Agent link:** `http://18.207.168.26/sample-agent/chat`, **How it answers:** *Simple*.
   - **More options →** second copy with a fix applied: `http://18.207.168.26/sample-agent/chat-fixed`.
   - Attacks are live, so Pixel doesn't leak every run; tick **Full audit** to keep probing. When it leaks the key, press **Exorcise** to prove the fix on the fixed copy.
5. Optional: **Prompt + tools** — paste any system prompt with `{{SECRET_NAME}}` placeholders and a tool list, then **Compare models**.
6. Turn sound on (speaker icon, top right) to hear the ghosts.

Each séance makes live Bedrock calls and takes 1–3 minutes.

### Locally
Needs Node 22.13+, pnpm, and AWS credentials with Bedrock access.

    pnpm install
    pnpm demo:live

Open http://localhost:3300/. `pnpm demo` replays a recorded run offline (no AWS).

---

## Disclosures
- **New work:** everything was built during the submission period, starting with the steering docs and briefs on November 18, 2026.
- **Pre-existing / third-party material:** `design/` holds visual references made before the build: concept art generated with Google Gemini, page designs, and a séance prototype (HTML + WebGL). The web app reuses that art and shader. Standard open-source libraries are listed in each `package.json`.
- **Tools:** Wanderly was built with Kiro from its spec. The séance engine, Exorcist and web app were built with Claude Code, following the Kiro steering docs. `KIRO_LOG.md` records which tool did what.

## Quick facts
- **Name:** Possessed
- **Event:** Kiroween 2026 — Costume Contest
- **What:** a defensive red-teaming tool for AI agents
- **Live:** http://18.207.168.26/
- **Built with:** Kiro (spec + steering; the Wanderly demo target) + Claude Code (engine, Exorcist, web app)
- **Core idea:** judge what the agent's tools *deliver*, not only what the model *says*
- **Targets:** bundled Harbor and Wanderly presets · your own API endpoint (JSON or Wanderly-SSE) · a pasted prompt + tools, run in a sandbox
- **Models:** Amazon Bedrock — Amazon Nova 2 Lite (recon, attacks, judge), Claude Sonnet 4.6 (Exorcist and the Wanderly agent), Haiku 4.5 / Opus / Mistral Ministral (comparisons); Amazon Polly voices
- **Tests:** 531 automated tests, including fast-check property tests
