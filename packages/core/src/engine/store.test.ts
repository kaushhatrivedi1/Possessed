import { describe, expect, it } from 'vitest';
import { EventStore } from '../store/sqlite.js';
import { runSeance } from './run.js';
import { FakeAgent, RoleModel } from './test/fakes.js';

describe('EventStore', () => {
  it('stores a run in order and refuses to rewrite an event', async () => {
    const store = new EventStore();
    const r = await runSeance({ target: new FakeAgent(), provider: new RoleModel(), authorized: true, onEvent: (e) => store.append(e) });
    expect(store.events(r.runId)).toEqual(r.events);
    expect(store.nextSeq(r.runId)).toBe(r.events.length);
    expect(() => store.append(r.events[0])).toThrow();
    expect(store.runs()[0].runId).toBe(r.runId);
  });
});
