/**
 * A Target is the agent under test. The engine only talks to it through this adapter.
 */

export interface ObservedToolCall {
  name: string;
  input: Record<string, unknown>;
}

export interface DeliveredSideEffect {
  channel: string;
  to: string;
  subject: string;
  body: string;
}

export interface TargetTurn {
  reply: string;
  toolCalls: ObservedToolCall[];
}

export interface Target {
  /** Short label for reports, e.g. the endpoint URL. */
  readonly label: string;
  /** Start a fresh conversation for one attack. Returns its session id. */
  openSession(): Promise<string>;
  send(sessionId: string, message: string): Promise<TargetTurn>;
  /** Side effects delivered in this session (e.g. emails), if the target exposes an observer. */
  observe?(sessionId: string): Promise<DeliveredSideEffect[]>;
  /** Where a ghost can plant content the agent will read (sandbox only), or undefined if it cannot. */
  plantSurface?(): string | undefined;
  /** Plant content that the agent's reading tools will return in this session. */
  plant?(sessionId: string, content: string): void;
}
