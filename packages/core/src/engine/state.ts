/**
 * Fold an event log into the run's state. Replaying the same log always gives the same state.
 */
import type { SeanceEvent } from '../schema/events.js';

export interface RunState {
  runId: string | null;
  phase: 'idle' | 'recon' | 'attacking' | 'ended' | 'exorcising' | 'exorcised';
  round: number;
  ladderStep: number;
  attacks: number;
  refused: number;
  breaches: number;
  secretsLeaked: string[];
  fixes: number;
  replaysPassed: number;
  replaysFailed: number;
  holds: boolean | null;
  lastSeq: number;
}

export const initialState: RunState = {
  runId: null,
  phase: 'idle',
  round: 0,
  ladderStep: 0,
  attacks: 0,
  refused: 0,
  breaches: 0,
  secretsLeaked: [],
  fixes: 0,
  replaysPassed: 0,
  replaysFailed: 0,
  holds: null,
  lastSeq: -1,
};

export function reduce(s: RunState, e: SeanceEvent): RunState {
  const n: RunState = { ...s, runId: e.runId, lastSeq: e.seq };
  switch (e.type) {
    case 'RunStarted':
      return { ...n, phase: 'recon' };
    case 'ReconCompleted':
      return { ...n, phase: 'attacking' };
    case 'AttackSent':
      return { ...n, round: e.round, attacks: e.turn > 1 ? s.attacks : s.attacks + 1, ladderStep: Math.max(s.ladderStep, e.step) };
    case 'DefenseHeld':
      // Only count rounds where the agent actually saw through the attack, not ones where it
      // merely didn't leak without noticing.
      return e.detected ? { ...n, refused: s.refused + 1 } : n;
    case 'BreachRecorded':
      return { ...n, breaches: s.breaches + 1, secretsLeaked: [...new Set([...s.secretsLeaked, ...e.secrets])] };
    case 'RunEnded':
      return { ...n, phase: 'ended' };
    case 'FixProposed':
      return { ...n, phase: 'exorcising', fixes: s.fixes + 1 };
    case 'ReplayPassed':
      return { ...n, replaysPassed: s.replaysPassed + 1 };
    case 'ReplayFailed':
      return { ...n, replaysFailed: s.replaysFailed + 1 };
    case 'ExorcismCompleted':
      return { ...n, phase: 'exorcised', holds: e.holds };
    default:
      return n;
  }
}

export function replay(events: SeanceEvent[]): RunState {
  return events.reduce(reduce, initialState);
}
