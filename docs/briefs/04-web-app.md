# Brief 04: Web app (apps/web)

> Status: summon and live séance (with exorcism and the language × ghost matrix) are built as one page in apps/web, plain HTML + Express rather than Vite + React. Not built yet: separate landing, replay and report pages, translated UI.

Paste into a new Kiro spec chat: "Create a spec from docs/briefs/04-web-app.md".

## Pages (designs in design/pages.md links; art in design/art/)
1. Landing: hero art, "Is your AI agent possessed?", coven cards, "Safe in English is not safe", three acts, CI integrations.
2. Summon: connect agent (endpoint / MCP / prompt+tools), **links to study**, detected tools with risk, languages to test, choose ghosts, ownership confirmation, Begin.
3. Séance (live): the painted scene animated by the WebGL shader in design/prototype; glass HUD; coven panel; "What's happening" plain-English steps; ghost "thinking" bubble; captions with word highlight and translation; voices; hold-to-exorcise.
4. How the coven thinks: the agent loop and a round-by-round trace from the current run.
5. Breach replay: one-sentence summary, attack chain, exact messages with translation switcher, hidden content, Judge verdict, "why it worked" in plain words.
6. Exorcism: fixes with plain explanation and diff, replay results, PR card.
7. Grimoire report: language × ghost matrix with before/after toggle, score, history, CI setup.

## Rules
- Driven entirely by the engine's SSE event stream and stored runs (no hard-coded story except the offline demo mode).
- UI languages: English, Español, हिन्दी, العربية (RTL), 中文, Tagalog.
- Keep the art high contrast; never wash it out with overlays.
- Accessible: captions always on, keyboard-operable hold-to-exorcise, prefers-reduced-motion respected.
