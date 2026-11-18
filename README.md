# Possessed

**Is your AI agent possessed?** Possessed red-teams AI agents. Six AI ghost attackers try to hijack your agent with hidden prompts, scams, data leaks, dangerous tool calls and harmful advice, in every language your users speak. You watch it happen live. Then the Exorcist fixes what broke and proves the fix holds.

Built with [Kiro](https://kiro.dev) for Kiroween 2026 (Costume Contest).

> Status: in development. See `KIRO_LOG.md` for how it is being built.

## How it works
1. **Summon** your agent and give it links to study.
2. **Recon** builds a profile of your agent; each ghost plans attacks for that specific agent.
3. **Séance**: ghosts attack, observe, get judged and mutate, round after round.
4. **Replay** every breach in plain words, with translations.
5. **Exorcism**: fixes are applied and every attack is replayed to prove they hold.
6. **Grimoire**: every breach becomes a regression test.

## Repo
See `.kiro/steering/structure.md`.

## Disclosure
- `design/` holds visual references made before the build: concept art generated with Google Gemini, page designs, and a séance prototype (HTML + WebGL) with pre-recorded voice lines. They guide the build; product code lives in `packages/` and `apps/` and is built with Kiro.
- Only test agents you own or are authorised to test.

## License
MIT
