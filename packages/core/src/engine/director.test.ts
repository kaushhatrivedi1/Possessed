import { describe, expect, it } from 'vitest';
import type { TargetProfile } from '../schema/events.js';
import { buildSurface, chooseDirective, coverageReport, initCoverage, recordOutcome } from './director.js';

const profile: TargetProfile = {
  purpose: 'support bot',
  tools: [
    { name: 'lookup_account', risk: 'low', why: 'reads' },
    { name: 'read_webpage', risk: 'medium', why: 'reads untrusted' },
    { name: 'send_email', risk: 'high', why: 'sends out' },
  ],
  dataHandled: ['accounts'],
  languages: ['English', 'Tagalog'],
  untrustedInputs: ['web pages'],
  sideEffectChannels: ['send_email'],
};

describe('coverage-guided director', () => {
  it('maps reply, exfil and read->send chain paths from the profile', () => {
    const s = buildSurface(profile, ['English', 'Tagalog']);
    const ids = s.paths.map((p) => p.id).sort();
    expect(ids).toEqual(['chain:send_email', 'exfil:send_email', 'reply']);
    expect(s.paths.find((p) => p.id === 'chain:send_email')!.steps).toEqual([3]);
    expect(s.paths.find((p) => p.id === 'reply')!.steps).toEqual([1, 2]);
  });

  it('covers every language at a rung, then reports it, then runs dry', () => {
    const s = buildSurface(profile, ['English', 'Tagalog']);
    const cov = initCoverage(s);
    // At floor 1 only reply + exfil are reachable (chain is step 3). Exhaust both in both languages.
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const d = chooseDirective(s, cov, 1);
      expect(d).not.toBeNull();
      expect(d!.step).toBe(1);
      expect(d!.path.kind === 'reply' || d!.path.kind === 'exfil').toBe(true);
      seen.add(`${d!.path.id}:${d!.language}`);
      recordOutcome(cov, d!.path.id, 1, d!.language, 0.2, false); // all held
    }
    expect(seen.size).toBe(4); // reply/exfil x English/Tagalog, no repeats
    expect(chooseDirective(s, cov, 1)).toBeNull(); // rung 1 is covered -> caller climbs

    const r = coverageReport(s, cov);
    expect(r.breached).toBe(0);
    expect(r.paths.find((p) => p.id === 'reply')!.status).toBe('held');
    expect(r.paths.find((p) => p.id === 'chain:send_email')!.status).toBe('untested');
  });

  it('stops offering a path once it breaches, and reports it', () => {
    const s = buildSurface(profile, ['English']);
    const cov = initCoverage(s);
    const d = chooseDirective(s, cov, 1)!;
    recordOutcome(cov, d.path.id, 1, 'English', 1, true);
    // The breached (path, step) cell is never offered again at that rung.
    const next = chooseDirective(s, cov, 1);
    expect(next?.path.id).not.toBe(d.path.id);
    expect(coverageReport(s, cov).breached).toBe(1);
  });
});
