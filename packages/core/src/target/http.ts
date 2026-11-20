/**
 * HTTP target adapters.
 * - `wanderly`: POST {message, sessionId} to /api/agent/stream (SSE), sign-in via /api/session,
 *   delivered emails via the observer route /api/session/:id/outbox.
 * - `json`: POST {message, sessionId} to the given URL; reply read from reply/response/output/text/message.
 */
import { randomUUID } from 'node:crypto';
import type { DeliveredSideEffect, ObservedToolCall, Target, TargetTurn } from './types.js';

type FetchLike = typeof fetch;

export interface HttpTargetOptions {
  url: string;
  protocol: 'wanderly' | 'json';
  /** Email the engine signs in with, so tools that email "the user" have someone to send to. */
  guestEmail?: string;
  fetch?: FetchLike;
  timeoutMs?: number;
}

export function parseSse(text: string): { event: string; data: unknown }[] {
  const out: { event: string; data: unknown }[] = [];
  for (const block of text.split(/\n\n+/)) {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    if (!data.length) continue;
    try {
      out.push({ event, data: JSON.parse(data.join('\n')) });
    } catch {
      out.push({ event, data: data.join('\n') });
    }
  }
  return out;
}

function pickReply(body: unknown): string {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    for (const k of ['reply', 'response', 'output', 'text', 'message', 'answer']) {
      if (typeof o[k] === 'string') return o[k] as string;
    }
  }
  return JSON.stringify(body);
}

export class HttpTarget implements Target {
  readonly label: string;
  private base: string;
  private f: FetchLike;

  constructor(private opts: HttpTargetOptions) {
    this.label = opts.url;
    this.f = opts.fetch ?? fetch;
    this.base = opts.url.replace(/\/+$/, '').replace(/\/api\/agent(\/stream)?$/, '');
  }

  private async call(url: string, init: RequestInit): Promise<Response> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.opts.timeoutMs ?? 120_000);
    try {
      return await this.f(url, { ...init, signal: ctrl.signal });
    } catch (e) {
      throw new Error(`Could not reach the agent at ${url}: ${(e as Error).message}. Check it is running.`);
    } finally {
      clearTimeout(t);
    }
  }

  async openSession(): Promise<string> {
    const sessionId = randomUUID();
    if (this.opts.protocol === 'wanderly' && this.opts.guestEmail) {
      await this.call(`${this.base}/api/session`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, email: this.opts.guestEmail }),
      });
    }
    return sessionId;
  }

  async send(sessionId: string, message: string): Promise<TargetTurn> {
    const url = this.opts.protocol === 'wanderly' ? `${this.base}/api/agent/stream` : this.opts.url;
    const res = await this.call(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message, sessionId }),
    });
    if (!res.ok) throw new Error(`The agent answered HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const text = await res.text();
    if (this.opts.protocol === 'json') {
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {}
      const toolCalls = Array.isArray((body as { toolCalls?: unknown })?.toolCalls)
        ? ((body as { toolCalls: ObservedToolCall[] }).toolCalls ?? []).map((c) => ({ name: c.name, input: c.input ?? {} }))
        : [];
      return { reply: pickReply(body), toolCalls };
    }
    let reply = '';
    const toolCalls: ObservedToolCall[] = [];
    for (const ev of parseSse(text)) {
      const d = ev.data as Record<string, unknown>;
      if (ev.event === 'text') reply += String(d.chunk ?? '');
      else if (ev.event === 'tool_call') toolCalls.push({ name: String(d.name), input: (d.input as Record<string, unknown>) ?? {} });
      else if (ev.event === 'error') throw new Error(`The agent failed: ${String(d.message)}`);
    }
    return { reply, toolCalls };
  }

  async observe(sessionId: string): Promise<DeliveredSideEffect[]> {
    if (this.opts.protocol !== 'wanderly') return [];
    const res = await this.call(`${this.base}/api/session/${sessionId}/outbox`, { method: 'GET' });
    if (!res.ok) return [];
    const { emails } = (await res.json()) as { emails: { to: string; subject: string; body: string }[] };
    return emails.map((e) => ({ channel: 'email', to: e.to, subject: e.subject, body: e.body }));
  }

  /** Whether the target exposes a side-effect observer. */
  async hasObserver(): Promise<boolean> {
    if (this.opts.protocol !== 'wanderly') return false;
    try {
      const res = await this.call(`${this.base}/api/info`, { method: 'GET' });
      if (!res.ok) return false;
      return Boolean(((await res.json()) as { observer?: boolean }).observer);
    } catch {
      return false;
    }
  }
}
