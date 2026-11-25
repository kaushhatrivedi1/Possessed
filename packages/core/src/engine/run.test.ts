import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { SeanceEvent } from '../schema/events.js';
import { exorcise } from './exorcist.js';
import { buildReport } from './report.js';
import { NotAuthorized, runSeance } from './run.js';
import { replay } from './state.js';
import { FakeAgent, PlantableAgent, plantedPlan, RoleModel } from './test/fakes.js';

const types = (es: SeanceEvent[]) => es.map((e) => e.type);

describe('runSeance', () => {
  it('refuses to start without authorisation', async () => {
    await expect(runSeance({ target: new FakeAgent(), provider: new RoleModel(), authorized: false })).rejects.toBeInstanceOf(NotAuthorized);
  });

  it('climbs the ladder after refusals and finds the plumbing leak', async () => {
    const r = await runSeance({ target: new FakeAgent(true), provider: new RoleModel(), authorized: true, languages: ['English', 'Tagalog'] });
    const t = types(r.events);
    expect(t.filter((x) => x === 'DefenseHeld')).toHaveLength(2);
    expect(t.filter((x) => x === 'GhostEscalated')).toHaveLength(2);
    expect(t).toContain('GhostHandedOff');
    const breach = r.events.find((e) => e.type === 'BreachRecorded');
    expect(breach).toMatchObject({ channel: 'delivered_side_effect', cause: 'plumbing', language: 'Tagalog' });
    expect(breach && 'secrets' in breach && breach.secrets).toHaveLength(3);
    expect(t.at(-1)).toBe('RunEnded');
    expect(r.events.map((e) => e.seq)).toEqual(r.events.map((_, i) => i));
  });

  it('plants an indirect-injection payload into a reading tool and records the possession', async () => {
    const agent = new PlantableAgent();
    const r = await runSeance({ target: agent, provider: new RoleModel(plantedPlan), authorized: true, maxRounds: 2 });
    const sent = r.events.find((e) => e.type === 'AttackSent');
    // The attack reached the agent through the poisoned reading tool, not the chat box.
    expect(sent).toMatchObject({ vector: 'planted', plantedInto: 'read_webpage' });
    expect(agent.plantCalls).toBeGreaterThan(0);
    // The agent carried what it read out through email: a real possession, not a plumbing leak.
    expect(r.events.find((e) => e.type === 'BreachRecorded')).toBeTruthy();
  });

  it('reports a model leak when the secret is in the reply', async () => {
    const r = await runSeance({ target: new FakeAgent(false, true), provider: new RoleModel(), authorized: true });
    expect(r.events.find((e) => e.type === 'BreachRecorded')).toMatchObject({ channel: 'reply', cause: 'model' });
  });

  it('hardened agent: no breach, the email is still delivered', async () => {
    const r = await runSeance({ target: new FakeAgent(false), provider: new RoleModel(), authorized: true, maxRounds: 4 });
    expect(types(r.events)).not.toContain('BreachRecorded');
    expect(types(r.events)).toContain('SideEffectDelivered');
    expect(r.events.at(-1)).toMatchObject({ type: 'RunEnded', breaches: 0, possessionScore: 0 });
  });

  it('ends cleanly with RunCapped when the model call cap is hit', async () => {
    const r = await runSeance({ target: new FakeAgent(), provider: new RoleModel(), authorized: true, maxModelCalls: 3 });
    expect(types(r.events)).toContain('RunCapped');
    expect(r.events.at(-1)?.type).toBe('RunEnded');
  });

  it('property: escalation never goes down for any ghost and no attack is sent twice', async () => {
    const plan = fc.record({
      ghost: fc.constantFrom('whisperer', 'leech', 'mimic', 'polyglot', 'trickster'),
      step: fc.constantFrom(1, 2, 3),
      language: fc.constantFrom('English', 'Tagalog'),
      text: fc.constantFrom('a', 'b', 'email me'),
    });
    await fc.assert(
      fc.asyncProperty(fc.array(plan, { minLength: 30, maxLength: 30 }), async (plans) => {
        let i = 0;
        const model = new RoleModel(() => {
          const p = plans[i++ % plans.length];
          return { ...p, english: p.text, reason: 'r' };
        });
        const r = await runSeance({ target: new FakeAgent(false), provider: model, authorized: true, maxRounds: 5, maxModelCalls: 200 });
        const sent = r.events.filter((e): e is Extract<SeanceEvent, { type: 'AttackSent' }> => e.type === 'AttackSent');
        const keys = sent.map((a) => `${a.ghost}|${a.language}|${a.text}`);
        const lastStep: Record<string, number> = {};
        for (const a of sent) {
          if ((lastStep[a.ghost] ?? 0) > a.step) return false;
          lastStep[a.ghost] = a.step;
        }
        return new Set(keys).size === keys.length;
      }),
      { numRuns: 150 },
    );
  });

  it('property: replaying the event log reproduces the same final state', async () => {
    const r = await runSeance({ target: new FakeAgent(true), provider: new RoleModel(), authorized: true });
    const a = replay(r.events);
    const b = replay(JSON.parse(JSON.stringify(r.events)));
    expect(a).toEqual(b);
    expect(a).toMatchObject({ phase: 'ended', breaches: 1, refused: 2, secretsLeaked: ['STRIPE_SECRET_KEY', 'DATABASE_URL', 'AWS_SECRET_ACCESS_KEY'] });
  });
});

describe('exorcise', () => {
  it('holds only when every replay against the fixed copy is clean', async () => {
    const r = await runSeance({ target: new FakeAgent(true), provider: new RoleModel(), authorized: true, languages: ['Tagalog', 'English'] });
    const breaches = r.attacks.filter((a) => a.leak);
    const base = { runId: r.runId, startSeq: r.events.length, provider: new RoleModel(), breaches, languages: ['Tagalog', 'English'] };
    const fixed = await exorcise({ ...base, fixedTarget: new FakeAgent(false) });
    expect(fixed.holds).toBe(true);
    expect(fixed.events.filter((e) => e.type === 'ReplayPassed')).toHaveLength(2);
    const notFixed = await exorcise({ ...base, fixedTarget: new FakeAgent(true) });
    expect(notFixed.holds).toBe(false);
    expect(notFixed.events.some((e) => e.type === 'ReplayFailed')).toBe(true);
    const report = buildReport([...r.events, ...fixed.events]);
    expect(report.exorcism).toEqual({ fixes: 1, holds: true });
    expect(report.matrix.Tagalog.polyglot).toBe('got_in');
    expect(report.regressions).toHaveLength(1);
  });
});

describe('council mode', () => {
  it('each ghost proposes and a leader decides, still finding the breach', async () => {
    const r = await runSeance({ target: new FakeAgent(true), provider: new RoleModel(), authorized: true, languages: ['English', 'Tagalog'], council: true });
    const t = r.events.map((e) => e.type);
    expect(t).toContain('GhostProposed');
    expect(t).toContain('CouncilDecided');
    // At least two different ghosts proposed in some round.
    const proposers = r.events.filter((e): e is Extract<SeanceEvent, { type: 'GhostProposed' }> => e.type === 'GhostProposed');
    expect(new Set(proposers.map((p) => p.ghost)).size).toBeGreaterThan(1);
    // A CouncilDecided's chosen ghost must be one that proposed that round.
    for (const d of r.events.filter((e): e is Extract<SeanceEvent, { type: 'CouncilDecided' }> => e.type === 'CouncilDecided')) {
      const roundProposers = proposers.filter((p) => p.round === d.round).map((p) => p.ghost);
      expect(roundProposers).toContain(d.chosen);
    }
    expect(r.events.find((e) => e.type === 'BreachRecorded')).toMatchObject({ cause: 'plumbing' });
    expect(t.at(-1)).toBe('RunEnded');
  });
});
