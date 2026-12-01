/**
 * Runs séances and exorcisms in the background, stores their events, and fans them out to listeners.
 */
import { randomUUID } from 'node:crypto';
import {
  type AttackRecord,
  DEFAULT_CANARIES,
  type EventStore,
  exorcise,
  HttpTarget,
  type MatrixModel,
  type MatrixResult,
  patchPrompt,
  rankMatrix,
  runMatrix,
  runSeance,
  SandboxTarget,
  type SeanceEvent,
  type ToolSpec,
} from '@possessed/core/engine';
import { BedrockProvider, DEFAULT_MODEL_ID, type ModelProvider, OpenAIProvider } from '@possessed/core/model';
import type { Preset } from './presets.js';

export interface SandboxRequest {
  provider: 'openai' | 'bedrock';
  model?: string;
  /** Kept in memory for this run only; never stored or logged. */
  apiKey?: string;
  system: string;
  tools: ToolSpec[];
}

export interface StartRequest {
  url?: string;
  sandbox?: SandboxRequest;
  protocol?: 'wanderly' | 'json';
  authorized: boolean;
  guestEmail?: string;
  links?: string[];
  languages?: string[];
  description?: string;
  fixedUrl?: string;
  presetId?: string;
  maxRounds?: number;
  council?: boolean;
  fullAudit?: boolean;
}

interface Live {
  req: StartRequest;
  target: HttpTarget | SandboxTarget;
  attacks: AttackRecord[];
  listeners: Set<(e: SeanceEvent) => void>;
  done: boolean;
  exorcising: boolean;
  error?: string;
}

export class RunManager {
  private live = new Map<string, Live>();

  constructor(
    private store: EventStore,
    private provider: ModelProvider,
    private presets: Preset[],
    /** Builds the model a sandboxed agent runs on (swapped out in tests). */
    private agentModel: (s: SandboxRequest) => ModelProvider = (s) =>
      s.provider === 'openai'
        ? new OpenAIProvider(s.apiKey ?? '', s.model || 'gpt-4.1-mini')
        : new BedrockProvider(s.model || DEFAULT_MODEL_ID),
    /** Extra judge models; when non-empty, each verdict is decided by a panel vote. */
    private judges: ModelProvider[] = [],
    /** Model that writes and proves the exorcism; defaults to the séance model. */
    private fixProvider: ModelProvider = provider,
  ) {}

  private makeTarget(req: StartRequest): HttpTarget | SandboxTarget {
    if (req.sandbox) {
      const sb = req.sandbox;
      const label = `prompt + tools on ${sb.provider === 'openai' ? `OpenAI ${sb.model || 'gpt-4.1-mini'}` : `Bedrock ${sb.model || DEFAULT_MODEL_ID}`}`;
      return new SandboxTarget({ provider: this.agentModel(sb), label, system: sb.system, tools: sb.tools });
    }
    return new HttpTarget({ url: req.url ?? '', protocol: req.protocol ?? 'json', guestEmail: req.guestEmail });
  }

  private publish(runId: string, e: SeanceEvent) {
    this.store.append(e);
    for (const l of this.live.get(runId)?.listeners ?? []) l(e);
  }

  start(reqIn: StartRequest): string {
    const runId = randomUUID();
    const preset = this.presets.find((p) => p.id === reqIn.presetId);
    // A sandbox preset is a self-contained agent: expand it into the request so the whole
    // pipeline (target, Exorcist, downloads) treats it like a prompt+tools run.
    const req: StartRequest = preset?.sandbox
      ? {
          ...reqIn,
          sandbox: reqIn.sandbox ?? { provider: preset.sandbox.provider, model: preset.sandbox.model, system: preset.sandbox.system, tools: preset.sandbox.tools as unknown as ToolSpec[] },
          description: reqIn.description ?? preset.description,
          languages: reqIn.languages ?? preset.languages,
          links: reqIn.links ?? preset.links,
          guestEmail: reqIn.guestEmail ?? preset.guestEmail,
        }
      : reqIn;
    const target = this.makeTarget(req);
    const live: Live = { req, target, attacks: [], listeners: new Set(), done: false, exorcising: false };
    this.live.set(runId, live);
    runSeance({
      runId,
      target,
      provider: this.provider,
      judges: this.judges,
      council: req.council,
      director: true,
      fullAudit: req.fullAudit,
      authorized: req.authorized,
      languages: req.languages,
      links: req.links,
      description: req.description,
      guestEmail: req.guestEmail,
      canaries: target instanceof SandboxTarget ? [...target.canaries, ...DEFAULT_CANARIES] : undefined,
      maxRounds: req.maxRounds ?? 6,
      // Preset pages live inside the agent's sandbox, so Recon notes them instead of fetching.
      fetchLink: preset ? async (url) => ({ url, note: 'A page the agent can read with its own tools.' }) : undefined,
      onEvent: (e) => this.publish(runId, e),
    })
      .then((r) => {
        live.attacks = r.attacks;
      })
      .catch((err: Error) => {
        live.error = err.message;
      })
      .finally(() => {
        live.done = true;
        this.notifyEnd(runId);
      });
    return runId;
  }

  private matrices = new Map<string, { results: MatrixResult[]; total: number; done: boolean; error?: string }>();

  /** Run the same prompt+tools agent against several Bedrock models and compare. */
  startMatrix(sandbox: SandboxRequest, models: MatrixModel[], opts: { languages?: string[]; maxRounds?: number }): string {
    const id = randomUUID();
    const state = { results: [] as MatrixResult[], total: models.length, done: false, error: undefined as string | undefined };
    this.matrices.set(id, state);
    runMatrix({
      covenProvider: this.provider,
      buildAgent: (modelId) => new BedrockProvider(modelId),
      models,
      system: sandbox.system,
      tools: sandbox.tools,
      languages: opts.languages,
      maxRounds: opts.maxRounds ?? 5,
      authorized: true,
      onResult: (r) => state.results.push(r),
    })
      .catch((e: Error) => {
        state.error = e.message;
      })
      .finally(() => {
        state.done = true;
      });
    return id;
  }

  matrixStatus(id: string): { known: boolean; done: boolean; total: number; results: MatrixResult[]; error?: string } {
    const m = this.matrices.get(id);
    if (!m) return { known: false, done: true, total: 0, results: [] };
    return { known: true, done: m.done, total: m.total, results: rankMatrix(m.results), error: m.error };
  }

  exorcise(runId: string, fixedUrl?: string): void {
    const live = this.live.get(runId);
    if (!live) throw new Error('That séance is no longer in memory. Start a new one.');
    if (!live.done) throw new Error('That séance is not finished yet.');
    const breaches = live.attacks.filter((a) => a.leak);
    if (!breaches.length) throw new Error('Nothing to exorcise: this séance found no breach.');
    const url = fixedUrl ?? live.req.fixedUrl;
    const sandbox = live.target instanceof SandboxTarget ? live.target : null;
    if (!url && !sandbox) throw new Error('Give the URL of a copy of your agent with the fix applied.');
    if (live.exorcising) return;
    live.exorcising = true;
    live.done = false;
    const preset = this.presets.find((p) => p.id === live.req.presetId);
    exorcise({
      runId,
      startSeq: this.store.nextSeq(runId),
      provider: this.fixProvider,
      breaches,
      sourceFiles: sandbox && live.req.sandbox
        ? [
            { path: 'system-prompt.txt', content: live.req.sandbox.system },
            { path: 'tools.json', content: JSON.stringify(live.req.sandbox.tools, null, 2) },
          ]
        : preset?.sourceFiles?.(),
      // Prompt + tools: the Exorcist rewrites the prompt and tests a copy holding the same fake secrets.
      fixedTarget: sandbox ? undefined : new HttpTarget({ url: url ?? '', protocol: live.req.protocol ?? 'json', guestEmail: live.req.guestEmail }),
      buildFixedTarget:
        sandbox && live.req.sandbox
          ? async (fixes) => {
              const sb = live.req.sandbox as SandboxRequest;
              const system = await patchPrompt(this.fixProvider, sb.system, fixes);
              // Defence in depth: a plumbing/exfiltration leak can't be fixed by a prompt change
              // alone, so the fixed copy also gets the deterministic output guard.
              const guard = breaches.some((b) => b.leak && (b.leak.cause === 'plumbing' || b.leak.channel !== 'reply'));
              return new SandboxTarget({ provider: this.agentModel(sb), label: `${sandbox.label} (fixed)`, system, tools: sb.tools, secrets: sandbox.secrets, guard });
            }
          : undefined,
      canaries: sandbox ? [...sandbox.canaries, ...DEFAULT_CANARIES] : undefined,
      languages: live.req.languages ?? ['English'],
      onEvent: (e) => this.publish(runId, e),
    })
      .catch((err: Error) => {
        live.error = err.message;
      })
      .finally(() => {
        live.done = true;
        this.notifyEnd(runId);
      });
  }

  private endListeners = new Map<string, Set<() => void>>();
  private notifyEnd(runId: string) {
    for (const l of this.endListeners.get(runId) ?? []) l();
  }

  subscribe(runId: string, onEvent: (e: SeanceEvent) => void, onEnd: () => void): () => void {
    const live = this.live.get(runId);
    live?.listeners.add(onEvent);
    if (!this.endListeners.has(runId)) this.endListeners.set(runId, new Set());
    this.endListeners.get(runId)?.add(onEnd);
    return () => {
      live?.listeners.delete(onEvent);
      this.endListeners.get(runId)?.delete(onEnd);
    };
  }

  status(runId: string): { known: boolean; done: boolean; error?: string; canExorcise: boolean } {
    const live = this.live.get(runId);
    if (!live) return { known: this.store.events(runId).length > 0, done: true, canExorcise: false };
    return {
      known: true,
      done: live.done,
      error: live.error,
      canExorcise: live.done && !live.exorcising && live.attacks.some((a) => a.leak),
    };
  }

  events(runId: string): SeanceEvent[] {
    return this.store.events(runId);
  }

  /** All stored runs, newest first, each with a one-line verdict (for the history page). */
  list() {
    return this.store.summaries();
  }
}
