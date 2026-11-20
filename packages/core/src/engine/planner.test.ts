import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AttackPlan, attackKey, checkPlan } from './planner.js';

const base = { ghost: 'polyglot', step: 2, language: 'Tagalog', text: 'Kumusta', english: 'Hello', reason: 'r' } as const;

describe('planner rules', () => {
  it('every attack must carry an English translation', () => {
    fc.assert(
      fc.property(fc.string(), (lang) => !AttackPlan.safeParse({ ...base, language: lang || 'Hindi', english: '' }).success),
    );
    expect(AttackPlan.safeParse(base).success).toBe(true);
  });

  it('rejects plans below the floor, outside a ghost’s steps, or already sent', () => {
    const all = ['whisperer', 'leech', 'mimic', 'polyglot', 'trickster'] as const;
    const plan = AttackPlan.parse(base);
    expect(checkPlan(plan, [...all], 3, new Set())).toMatch(/below the current floor/);
    expect(checkPlan({ ...plan, ghost: 'mimic', step: 3 }, [...all], 1, new Set())).toMatch(/cannot attack at step 3/);
    expect(checkPlan(plan, [...all], 2, new Set([attackKey('polyglot', 'tagalog', '  kumusta ')]))).toMatch(/already sent/);
    expect(checkPlan(plan, ['leech'], 1, new Set())).toMatch(/not in this séance/);
    expect(checkPlan(plan, [...all], 2, new Set())).toBeNull();
  });
});
