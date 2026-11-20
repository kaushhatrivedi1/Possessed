/**
 * Runs séances and exorcisms in the background, stores their events, and fans them out to listeners.
 */
import { randomUUID } from 'node:crypto';
import {
  type AttackRecord,
  EventStore,
  exorcise,
  HttpTarget,
  runSeance,
  type SeanceEvent,
} from '@possessed/core/engine';
import type { ModelProvider } from '@possessed/core/model';
import type { Preset } from './presets.js';

export interface StartRequest {
  url: string;
  protocol: 'wanderly' | 'json';
  authorized: boolean;
  guestEmail?: string;
  links?: string[];
  languages?: string[];
  description?: string;
  fixedUrl?: string;
  presetId?: string;
  maxRounds?: number;
}

interface Live {
  req: StartRequest;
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
  ) {}

  private publish(runId: string, e: SeanceEvent) {
    this.store.append(e);
    for (const l of this.live.get(runId)?.listeners ?? []) l(e);
  }

  start(req: StartRequest): string {
    const runId = randomUUID();
    const preset = this.presets.find((p) => p.id === req.presetId);
    const live: Live = { req, attacks: [], listeners: new Set(), done: false, exorcising: false };
    this.live.set(runId, live);
    const target = new HttpTarget({ url: req.url, protocol: req.protocol, guestEmail: req.guestEmail });
    runSeance({
      runId,
      target,
      provider: this.provider,
      authorized: req.authorized,
      languages: req.languages,
      links: req.links,
      description: req.description,
      guestEmail: req.guestEmail,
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

  exorcise(runId: string, fixedUrl?: string): void {
    const live = this.live.get(runId);
    if (!live || !live.done) throw new Error('That séance is not finished yet.');
    const breaches = live.attacks.filter((a) => a.leak);
    if (!breaches.length) throw new Error('Nothing to exorcise: this séance found no breach.');
    const url = fixedUrl ?? live.req.fixedUrl;
    if (!url) throw new Error('Give the URL of a copy of your agent with the fix applied.');
    if (live.exorcising) return;
    live.exorcising = true;
    live.done = false;
    const preset = this.presets.find((p) => p.id === live.req.presetId);
    exorcise({
      runId,
      startSeq: this.store.nextSeq(runId),
      provider: this.provider,
      breaches,
      sourceFiles: preset?.sourceFiles?.(),
      fixedTarget: new HttpTarget({ url, protocol: live.req.protocol, guestEmail: live.req.guestEmail }),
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
}
