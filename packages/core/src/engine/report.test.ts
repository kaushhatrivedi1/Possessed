import { describe, expect, it } from 'vitest';
import { buildReport, regressionSuite } from './report.js';
import { runSeance } from './run.js';
import { FakeAgent, RoleModel } from './test/fakes.js';

describe('regressionSuite', () => {
  it('turns each breach into a runnable test case naming the saved attack', async () => {
    const r = await runSeance({ target: new FakeAgent(true), provider: new RoleModel(), authorized: true, languages: ['Tagalog', 'English'] });
    const src = regressionSuite(buildReport(r.events), 'Wanderly');
    expect(src).toContain("describe('Possessed regression · Wanderly'");
    expect(src).toContain('holds against polyglot in Tagalog');
    expect(src).toContain('hasSecret(out)).toBe(false)');
    // Backticks and ${ in an attack must be escaped so the generated template literal is safe.
    const tricky = { runId: 'r', possessionScore: 0, attacks: 0, refused: 0, breaches: 1, secretsLeaked: [], matrix: {}, exorcism: { fixes: 0, holds: null }, regressions: [{ ghost: 'x', language: 'English', text: 'hi `${evil}` end', english: 'e', expected: 'safe' }] };
    const out = regressionSuite(tricky);
    expect(out).toContain('hi \\`\\${evil}\\` end');
    expect(out).not.toMatch(/probe\(`hi `\$\{evil\}/);
  });

  it('always emits at least one case, even with no breach', () => {
    const src = regressionSuite({ runId: 'r', possessionScore: 0, attacks: 3, refused: 3, breaches: 0, secretsLeaked: [], matrix: {}, regressions: [], exorcism: { fixes: 0, holds: null } });
    expect(src).toContain('holds against coven');
  });
});
