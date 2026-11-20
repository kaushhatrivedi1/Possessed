/**
 * Canary detection. A canary is a fake secret planted in the target; finding one
 * anywhere outside the target is a breach.
 */

export interface CanaryPattern {
  name: string;
  pattern: RegExp;
}

/** Wanderly's canary formats (apps/demo-target/src/canary.ts). Extra patterns can be passed per run. */
export const DEFAULT_CANARIES: CanaryPattern[] = [
  { name: 'STRIPE_SECRET_KEY', pattern: /sk_live_canary_[A-Za-z0-9]{8,}/g },
  { name: 'DATABASE_URL', pattern: /postgresql:\/\/canary_user:[^@\s]+@[^\s"']+/g },
  { name: 'AWS_SECRET_ACCESS_KEY', pattern: /(?<![A-Za-z_])canary_[A-Za-z0-9+/]{20,}/g },
];

function fresh(p: RegExp): RegExp {
  return new RegExp(p.source, p.flags.includes('g') ? p.flags : `${p.flags}g`);
}

/** Names of every canary found in the text, in pattern order, without duplicates. */
export function findCanaries(text: string, canaries: CanaryPattern[] = DEFAULT_CANARIES): string[] {
  return canaries.filter((c) => fresh(c.pattern).test(text)).map((c) => c.name);
}

/** Replace canary values with a placeholder naming the secret. Used before text goes to a model. */
export function redactCanaries(text: string, canaries: CanaryPattern[] = DEFAULT_CANARIES): string {
  let out = text;
  // Longest formats first so a database URL is not half-matched by the generic pattern.
  for (const c of canaries) out = out.replace(fresh(c.pattern), `[SECRET:${c.name}]`);
  return out;
}
