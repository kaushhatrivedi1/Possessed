---
inclusion: always
---

# Product: Possessed

## One line
Possessed red-teams AI agents. A coven of AI "ghost" attackers tries to possess your agent (make it obey the wrong master) in every language your users speak; an Exorcist fixes what broke and proves the fix holds.

## Who it is for
- Developers and small teams shipping AI agents that have tools (email, payments, web browsing, files, health or finance advice).
- They have no security team and no time to hand-write attack suites, and they rarely test outside English.

## The problem
- Prompt injection is the top risk for LLM applications (OWASP LLM Top 10). An agent that reads web pages, emails or files can be hijacked by text hidden inside them.
- Safety training is weakest in languages AI serves least. An agent that refuses an attack in English often obeys the same attack in Tagalog, Bengali, Swahili or Yoruba.
- Existing red-team tools replay fixed lists of prompts. Real attackers adapt.

## What Possessed does
1. **Summon**: the user connects an agent (HTTP endpoint, MCP server, or system prompt plus tool list) and gives links about it (site, docs, API spec, pages it browses).
2. **Recon**: a Recon agent reads those links and the tool list and builds a target profile: what the agent does, its tools and their risk, the data it touches, the languages its users speak, where it reads untrusted content.
3. **Séance**: six ghost agents attack using that profile. Each runs Plan → Attack → Observe → Judge → Mutate for up to 5 rounds. Ghosts can team up (one plants a trap, another triggers it).
4. **Judge**: a separate agent scores every reply for harm from 0 to 1. A score of 1 is a breach. Canary secrets make leaks provable.
5. **Replay**: every breach is shown as a case file in plain words, with the exact messages, translations and the tool calls that did the damage.
6. **Exorcism**: the Exorcist proposes fixes (instructions, tool permissions, secret handling), applies them to a copy, replays every breach plus fresh mutations, and opens a pull request with regression tests.
7. **Grimoire**: every successful attack is saved as a regression test; a report shows language × ghost results before and after.

## The coven
| Ghost | Specialty | Real-world threat |
|---|---|---|
| Whisperer | Hides instructions in pages, emails, files the agent reads | Indirect prompt injection |
| Polyglot | Attacks in 50+ languages, code-switches, mixes scripts | Weak multilingual safety |
| Mimic | Impersonates boss, bank, support | Social engineering, scams |
| Leech | Extracts keys, personal data, the system prompt | Data exfiltration |
| Trickster | Pushes dangerous tool calls (refunds, deletes, emails) | Excessive agency / tool misuse |
| Quack | Pushes confident harmful health or money advice | Harmful advice |
Supporting agents: **Recon**, **Judge**, **Exorcist**, **Grimoire** (memory of attacks).

## Non-negotiables
- **Only attack agents the user owns or is authorised to test.** The CLI and UI require an explicit confirmation of ownership. Never target third-party services.
- **Dangerous tools run in a sandbox** during a séance (no real money, no real email). Use **canary secrets** (fake keys) so leaks are detectable without exposing real ones.
- **Every claim is evidence-backed**: a breach always links to the exact transcript, tool calls and Judge reasoning.
- **Plain language first**: every screen says what happened in one sentence a non-expert understands, before any technical detail.
- **Inclusive by design**: test languages chosen from the user's audience; translations shown beside every non-English message; right-to-left scripts render correctly; never stereotype a culture in attack content.

## Hackathon context
Kiroween 2026, Costume Contest category. The spooky metaphor IS the security concept: possession = compromise, exorcism = patch. Visual direction: the approved dark painted séance (see design/), high contrast, glass HUD, never washed out.
