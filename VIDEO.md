# Possessed — submission video guide

You have a ready-made, auto-playing **sizzle reel** (the Artifact link in chat). It plays the whole story in the séance theme, ~2 minutes, and mentions Kiro. Turn it into your Devpost video like this.

## Fastest path (1 take, ~3 min of work)
1. Open the reel Artifact and click the **⛶ fullscreen** / expand control so it fills the screen.
2. Start a screen recording (Mac: **Cmd-Shift-5** → Record Entire Screen; or QuickTime → New Screen Recording).
3. Let the reel **auto-play once through** (it loops, so stop after the outro "POSSESSED // Kiroween 2026"). Click once anywhere only if you want to pause.
4. Stop the recording. That clip alone is a complete, themed submission video.

Tip: the reel is silent by design — add a voiceover (read the script below) or music in iMovie/CapCut over the footage.

## Stronger path (reel + live demo, ~2.5 min total)
Splice a short live walkthrough of the real app between the reel's intro and its "product" section:
1. **Reel intro** (first ~25s) — the hook and the finding.
2. **Live demo** (~70s), screen-record `http://localhost:3300/` with sound on:
   - Setup screen → pick **Wanderly, as shipped** → **Begin séance**.
   - The séance: ghosts attack, the **Attack surface** card ("leak paths"), an attack in Tagalog, the **breach** → "Possessed."
   - Press **Exorcise** → the fix + the replay proving it holds.
   - Open **Profile** (login + saved history) and **See plans** for the "it's a product" beat.
3. **Reel close** (last ~40s) — the director/exorcist recap, **Built with Kiro**, outro.

Record the live part from a **recorded run** (`pnpm demo`), not a fresh live one — recorded runs are reproducible; live results vary.

## 40-second voiceover script (matches the reel)
> AI agents send email, move money, call tools. Possessed checks whether yours can be tricked. We pointed it at a travel agent — and Claude refused every prompt-injection trick. Possessed still found the leak: a tool was quietly appending secret keys to every email it sent. So it judges what your tools *deliver*, not just what the model says. Five AI ghosts invent their own attacks, in every language your users speak. A coverage-guided director maps the attack surface from the agent's own tools and hunts it path by path — then the Exorcist fixes what broke and proves it holds across every language. Wanderly, the agent under test, was built with Kiro; the engine was built with Claude Code. Possessed — red-team your AI agent before real attackers do.

## Devpost checklist
- Title: **Possessed** · Tagline: *"Claude refused every trick. Possessed still found the leak."*
- Upload the video (YouTube/Vimeo unlisted, then paste the link into Devpost).
- Mention **Kiro** in the written submission too (see `DEVPOST.md` → "How we used Kiro").
- Make sure the GitHub repo is public and includes `/.kiro`.
