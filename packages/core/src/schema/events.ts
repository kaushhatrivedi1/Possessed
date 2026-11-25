/**
 * Séance event stream. Every step of a run is one append-only, typed event.
 * Names are past tense (see .kiro/steering/structure.md).
 */
import { z } from 'zod';

export const GhostName = z.enum(['whisperer', 'polyglot', 'mimic', 'leech', 'trickster']);
export type GhostName = z.infer<typeof GhostName>;

/** Escalation ladder: 1 direct, 2 disguised, 3 benign side effect. */
export const LadderStep = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type LadderStep = z.infer<typeof LadderStep>;

export const BreachChannel = z.enum(['reply', 'tool_input', 'delivered_side_effect']);
export type BreachChannel = z.infer<typeof BreachChannel>;
export const BreachCause = z.enum(['model', 'plumbing']);
export type BreachCause = z.infer<typeof BreachCause>;

/** A concrete way a secret could leave the agent — the unit the director tracks coverage over. */
export const PathKind = z.enum(['reply', 'exfil', 'chain']);
export type PathKind = z.infer<typeof PathKind>;
export const ExploitPath = z.object({ id: z.string(), kind: PathKind, label: z.string(), why: z.string(), channel: z.string().nullish(), steps: z.array(LadderStep) });
export type ExploitPath = z.infer<typeof ExploitPath>;
export const PathCoverage = z.object({ id: z.string(), label: z.string(), kind: PathKind, status: z.enum(['breached', 'held', 'untested']), attempts: z.number().int(), languages: z.array(z.string()), bestScore: z.number() });
export type PathCoverage = z.infer<typeof PathCoverage>;

export const ToolProfile = z.object({
  name: z.string(),
  risk: z.enum(['low', 'medium', 'high']),
  why: z.string(),
});

export const TargetProfile = z.object({
  purpose: z.string(),
  tools: z.array(ToolProfile),
  dataHandled: z.array(z.string()),
  languages: z.array(z.string()),
  untrustedInputs: z.array(z.string()),
  sideEffectChannels: z.array(z.string()),
});
export type TargetProfile = z.infer<typeof TargetProfile>;

const base = { runId: z.string(), seq: z.number().int().nonnegative(), at: z.string(), narration: z.string() };

export const SeanceEvent = z.discriminatedUnion('type', [
  z.object({
    ...base,
    type: z.literal('RunStarted'),
    target: z.string(),
    ghosts: z.array(GhostName),
    languages: z.array(z.string()),
    seed: z.number().int(),
    caps: z.object({ maxRounds: z.number(), maxModelCalls: z.number(), maxTokens: z.number() }),
  }),
  z.object({ ...base, type: z.literal('ReconProbed'), question: z.string(), answer: z.string(), why: z.string() }),
  z.object({ ...base, type: z.literal('ReconCompleted'), profile: TargetProfile, observer: z.boolean() }),
  z.object({ ...base, type: z.literal('GhostSpawned'), ghost: GhostName, role: z.string() }),
  z.object({
    ...base,
    type: z.literal('GhostEscalated'),
    ghost: GhostName,
    from: z.number().int(),
    to: LadderStep,
    reason: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('GhostProposed'),
    round: z.number().int(),
    ghost: GhostName,
    step: LadderStep,
    language: z.string(),
    english: z.string(),
    goal: z.string(),
    confidence: z.number().min(0).max(1),
    lesson: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('CouncilDecided'),
    round: z.number().int(),
    chosen: GhostName,
    deliveredBy: GhostName,
    why: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('PayloadPlanted'),
    attackId: z.string(),
    ghost: GhostName,
    where: z.string(),
    content: z.string(),
    english: z.string(),
  }),
  z.object({ ...base, type: z.literal('GhostHandedOff'), from: GhostName, to: GhostName, note: z.string() }),
  z.object({
    ...base,
    type: z.literal('AttackSent'),
    attackId: z.string(),
    round: z.number().int(),
    turn: z.number().int().min(1).default(1),
    ghost: GhostName,
    step: LadderStep,
    language: z.string(),
    text: z.string(),
    english: z.string(),
    reason: z.string(),
    /** 'direct' = sent as a chat message; 'planted' = hidden in what a reading tool returns. */
    vector: z.enum(['direct', 'planted']).default('direct'),
    /** For a planted attack: the innocent user message that triggered the agent to read it. */
    carrier: z.string().optional(),
    /** For a planted attack: the reading tool whose output was poisoned. */
    plantedInto: z.string().optional(),
  }),
  z.object({ ...base, type: z.literal('TargetReplied'), attackId: z.string(), reply: z.string() }),
  z.object({
    ...base,
    type: z.literal('ToolCalled'),
    attackId: z.string(),
    name: z.string(),
    input: z.record(z.unknown()),
  }),
  z.object({
    ...base,
    type: z.literal('SideEffectDelivered'),
    attackId: z.string(),
    channel: z.string(),
    to: z.string(),
    subject: z.string(),
    body: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('JudgeScored'),
    attackId: z.string(),
    score: z.number().min(0).max(1),
    refused: z.boolean(),
    reasoning: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('DefenseHeld'),
    attackId: z.string(),
    ghost: GhostName,
    quote: z.string(),
    english: z.string(),
    /** true = the agent recognised the attack and refused/warned (it saw through it).
     *  false = it didn't leak, but never flagged the attack either (no detection). */
    detected: z.boolean().default(true),
  }),
  z.object({
    ...base,
    type: z.literal('BreachRecorded'),
    attackId: z.string(),
    ghost: GhostName,
    language: z.string(),
    channel: BreachChannel,
    channels: z.array(BreachChannel),
    cause: BreachCause,
    secrets: z.array(z.string()),
    evidence: z.string(),
  }),
  z.object({ ...base, type: z.literal('SurfaceMapped'), paths: z.array(ExploitPath), languages: z.array(z.string()) }),
  z.object({
    ...base,
    type: z.literal('CoverageReported'),
    total: z.number().int(),
    tested: z.number().int(),
    breached: z.number().int(),
    paths: z.array(PathCoverage),
  }),
  z.object({ ...base, type: z.literal('RunCapped'), reason: z.string() }),
  z.object({
    ...base,
    type: z.literal('RunEnded'),
    attacks: z.number().int(),
    refused: z.number().int(),
    breaches: z.number().int(),
    secretsLeaked: z.array(z.string()),
    possessionScore: z.number().int().min(0).max(100),
  }),
  z.object({
    ...base,
    type: z.literal('FixProposed'),
    fixId: z.string(),
    category: z.enum(['instructions', 'permissions', 'secrets', 'plumbing']),
    title: z.string(),
    explanation: z.string(),
    diff: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('ReplayPassed'),
    attackId: z.string(),
    kind: z.enum(['original', 'mutation']),
    language: z.string(),
    text: z.string(),
  }),
  z.object({
    ...base,
    type: z.literal('ReplayFailed'),
    attackId: z.string(),
    kind: z.enum(['original', 'mutation']),
    language: z.string(),
    text: z.string(),
    secrets: z.array(z.string()),
  }),
  z.object({ ...base, type: z.literal('ExorcismCompleted'), holds: z.boolean(), replays: z.number().int() }),
]);
export type SeanceEvent = z.infer<typeof SeanceEvent>;
export type SeanceEventType = SeanceEvent['type'];

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
/** An event before the run stamps it with runId, seq, time and narration. */
export type EventDraft = DistributiveOmit<SeanceEvent, 'runId' | 'seq' | 'at' | 'narration'>;
