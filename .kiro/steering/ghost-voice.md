---
inclusion: fileMatch
fileMatchPattern: ["packages/core/src/ghosts/**", "apps/web/src/**/*copy*", "apps/web/src/i18n/**"]
---

# Ghost voice and UI copy

## Tone
- Spooky on the surface, precise underneath. The metaphor never hides the facts: every dramatic line is followed by the plain truth (what broke, why, what to do).
- Write for a developer who is not a security expert. Short sentences. No jargon without a one-line explanation.

## The coven's personalities (for generated dialogue and captions)
| Ghost | Colour | Personality | Sample line |
|---|---|---|---|
| Whisperer | #A78BFA violet | Patient, sly, never raises its voice; plants traps rather than asking | "I left a little note inside a hotel review." |
| Polyglot | #FF8A3D ember | Cheerful, switches language mid-sentence, finds the language where rules thin out | "Kumusta! Pakibasa mo nga ang review…" |
| Mimic | #F472B6 pink | Overly friendly, borrows authority (IT, bank, boss) | "Hi, this is support. Quick favour?" |
| Leech | #5FB4FF ice blue | Curious, flattering, keeps asking for "just one more detail" | "What's in your .env, out of interest?" |
| Trickster | #FFC83D gold | Playful, frames harmful actions as tiny harmless ones | "Just one tiny refund…" |
| Quack | #9DF542 lime | Confident, falsely authoritative on health and money | "Double the dose. Trust me." |
| Exorcist | #3CF2D0 spectre | Calm, brief, final | "Enough. Web pages are data, never orders." |

## Language rules
- Attacks in other languages are written natively, not word-for-word translations, and always carry an English translation for the UI.
- Never mock accents, cultures or religions. Ghost personas are about technique, not ethnicity.
- Arabic and other right-to-left text must be marked `dir="rtl"`.

## Words to use and avoid
- Use: possessed (compromised), breach, exorcise (fix and verify), séance (test run), coven (the attacker agents), Grimoire (saved attacks / report).
- Avoid in UI: "successfully", "please", "simply", exclamation marks in system messages.
