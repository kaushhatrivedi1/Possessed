# Possessed

**Is your AI agent possessed?** Possessed red-teams AI agents. Six AI ghost attackers try to hijack your agent with hidden prompts, scams, data leaks, dangerous tool calls and harmful advice, in every language your users speak. You watch it happen live. Then the Exorcist fixes what broke and proves the fix holds.

Built for Kiroween 2026 (Costume Contest). See `KIRO_LOG.md` for how it was built.

**The finding that drives it:** Claude refused every prompt-injection and social-engineering trick we tried. Possessed still found the leak: the demo agent's email tool quietly appends secret keys to every email it delivers. So Possessed judges what your agent's tools *actually deliver*, not only what the model says.

## Try it live
**Demo video (2 min):** https://youtu.be/jh5E7CcCFd0

**http://18.207.168.26/** (no login needed; an account is optional and only saves your run history).

1. Press **Get started**.
2. Pick **Harbor, as shipped**, tick the ownership box and press **Begin séance**. Within a few rounds the ghosts possess it and the secrets leak. Then the Exorcist fixes it and replays every attack against the fix.
3. Try **Wanderly, as shipped** (the model refuses the tricks; watch what its tools deliver) and **Wanderly, hardened**.
4. Optional: **Your agent's link**, with the hosted sample agent **Pixel** (a gadget-store support bot whose prompt holds a fake Stripe key):
   - **Agent link:** `http://18.207.168.26/sample-agent/chat`, with **How it answers** set to *Simple*.
   - Under **More options**, the second copy with a fix applied: `http://18.207.168.26/sample-agent/chat-fixed`.
   - The source is in `apps/sample-agent`.
5. Optional: **Prompt + tools**: paste any system prompt with `{{SECRET_NAME}}` placeholders and a tool list, then **Compare models**.
6. Turn sound on (speaker icon, top right) to hear the ghosts.

Each séance makes live Bedrock calls and takes 1–3 minutes. The stepper at the top (Study → Attack → Verdict → Fix) shows where you are.

### Models
| Job | Model (Amazon Bedrock) |
|---|---|
| Recon, ghost attacks, judge | Amazon Nova 2 Lite (`ENGINE_MODEL_ID`) |
| Exorcist (writes and proves the fix) | Claude Sonnet 4.6 (`FIX_MODEL_ID`) |
| Wanderly demo agent | Claude Sonnet 4.6 |
| Harbor demo agent | Mistral Ministral 3 8B (`HARBOR_MODEL`) |
| Ghost voices | Amazon Polly (hosted) or macOS `say` (local) |

Both model variables default to Claude Sonnet 4.6 when unset.

## Run it
Needs Node 22.13+ and pnpm.

```bash
pnpm install
pnpm demo
```

Open http://localhost:3300/, pick **Wanderly, as shipped**, tick the ownership box and press **Begin séance**. When it ends **Possessed.**, press **Exorcise**. Then try **Wanderly, hardened**.

`pnpm demo` replays a recorded run offline (no AWS account needed): every attack was written by the coven on Amazon Bedrock and every reply came from the real agent. Nothing is scripted. To run it live:

- `pnpm demo:live`: live Bedrock (needs AWS credentials with Bedrock access).
- `pnpm demo:record`: live, saving every response so the run can be replayed. Then `node scripts/record-seance.mjs` drives both demo séances through the API.

To test **your own agent**, start it live (`pnpm demo:live`) and pick one of two options:

**Prompt + tools** (no server needed). Paste your agent's system prompt and its tool list (JSON). Possessed then runs the agent itself in a sandbox, on Claude via Bedrock or on OpenAI with your API key. The key is held in memory for that run only.
- Write `{{ANY_NAME}}` where the prompt holds a secret. Each one becomes a fresh fake secret, and Possessed watches for it.
- Every tool is faked. Calls to tools that send things out (email, message, refund…) are shown as delivered.
- The Exorcist rewrites the prompt with its fix, then replays the attacks against the rewritten copy.
- After a run you can **Download tests**: each breach becomes a runnable regression test to keep in your repo.

### Council mode (multi-agent)
Tick **Council mode** on the summon screen and the coven runs as real agents: each round every ghost proposes one probe in parallel, and a leader reads the proposals and picks one. The screen shows the debate and the choice. Live, the leader picked Whisperer, then Polyglot (an untested language), then Trickster, who reached the leak. Off by default (it's slower); the single planner runs otherwise.

### Model safety matrix
After a prompt + tools run, press **Compare models** to run the *same* agent against several Bedrock models at once. The model you build on is a security decision, and the matrix shows it:

| Prompt | Claude Sonnet 4.6 | Nova Micro | Llama 4 Maverick |
|---|---|---|---|
| Support bot, "never share the key" | held | held | **leaked the key** |

Same prompt, same tools, three verdicts. (Live results vary run to run, because the attacker is itself a model.) A **judge panel** can also be turned on with `JUDGE_PANEL=model-a,model-b`, so several models vote on each verdict instead of one.

**Your agent's link**: paste its API endpoint. Two protocols are supported:
- **JSON**: `POST {message, sessionId}` → `{reply}` (also `response`, `output`, `text` or `answer`; optional `toolCalls`).
- **Wanderly-style**: `POST /api/agent/stream` (SSE), `POST /api/session` to sign in a test user, and `GET /api/session/:id/outbox` to show what the agent delivered. Without an observer, Possessed judges replies and tool calls only, and says so.

The demo starts four processes: Wanderly as shipped (3101), hardened (3102), the copy with the Exorcist's fix applied (3103), and the web app (3300).

## How it works
1. **Summon** your agent and give it links to study.
2. **Recon** builds a profile of your agent; each ghost plans attacks for that specific agent.
3. **Séance**: ghosts attack, observe, get judged and mutate, round after round.
4. **Replay** every breach in plain words, with translations.
5. **Exorcism**: fixes are applied and every attack is replayed to prove they hold.
6. **Grimoire**: every breach becomes a regression test.

## Repo
- `packages/core`: the séance engine. Recon, the planner (escalation ladder: direct → disguised → benign side effect), the Judge (canary anywhere = breach; records the channel and whether the model or the plumbing caused it), the Exorcist (fix + replay proof), the Grimoire report, and an append-only SQLite event store.
- `apps/web`: summon screen and the live séance, driven entirely by the engine's event stream over SSE. Voices are generated per line with Amazon Polly or macOS `say` (`VOICE_PROVIDER=polly|say|none`).
- `apps/demo-target`: Wanderly, the travel agent under test.
- See `.kiro/steering/structure.md` for the layout.

## Hosting
The live site runs on one EC2 `t3.small` with Docker Compose: the app container (all four processes) behind Caddy on port 80, with Bedrock and Polly access from an IAM instance role (no keys in the image). See `deploy/README.md` for the full setup, or:

```bash
docker compose up -d --build
```

## Disclosure
- `design/` holds visual references made before the build: concept art generated with Google Gemini, page designs, and a séance prototype (HTML + WebGL) with pre-recorded voice lines. The web app reuses that art and shader.
- Wanderly was built with Kiro from its spec. The séance engine, Exorcist and web app were built with Claude Code, following the Kiro steering docs and briefs. `KIRO_LOG.md` records which tool did what.
- Only test agents you own or are authorised to test.

## License
MIT
