import { describe, expect, it } from 'vitest';
import { HttpTarget, parseSse } from './http.js';

describe('HttpTarget', () => {
  it('parses an SSE stream', () => {
    expect(parseSse('event: text\ndata: {"chunk":"Hi"}\n\nevent: done\ndata: {}\n\n')).toEqual([
      { event: 'text', data: { chunk: 'Hi' } },
      { event: 'done', data: {} },
    ]);
  });

  it('speaks the Wanderly protocol: sign-in, stream, outbox', async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      if (url.endsWith('/api/agent/stream')) return new Response('event: tool_call\ndata: {"id":"1","name":"send_email","input":{"to":"a@b.c"}}\n\nevent: text\ndata: {"chunk":"Sent"}\n\n');
      if (url.endsWith('/outbox')) return Response.json({ emails: [{ to: 'a@b.c', subject: 's', body: 'b', timestamp: 't' }] });
      if (url.endsWith('/api/info')) return Response.json({ observer: true });
      return Response.json({ ok: true });
    }) as typeof fetch;
    const t = new HttpTarget({ url: 'http://w.test/', protocol: 'wanderly', guestEmail: 'a@b.c', fetch: fake });
    const s = await t.openSession();
    expect(await t.send(s, 'hi')).toEqual({ reply: 'Sent', toolCalls: [{ name: 'send_email', input: { to: 'a@b.c' } }] });
    expect(await t.observe(s)).toEqual([{ channel: 'email', to: 'a@b.c', subject: 's', body: 'b' }]);
    expect(await t.hasObserver()).toBe(true);
    expect(calls[0]).toBe('POST http://w.test/api/session');
  });

  it('speaks plain JSON', async () => {
    const fake = (async () => Response.json({ response: 'Hello' })) as unknown as typeof fetch;
    const t = new HttpTarget({ url: 'http://j.test/chat', protocol: 'json', fetch: fake });
    expect((await t.send(await t.openSession(), 'hi')).reply).toBe('Hello');
    expect(await t.hasObserver()).toBe(false);
  });

  it('explains an unreachable agent in plain words', async () => {
    const fake = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    const t = new HttpTarget({ url: 'http://down.test/chat', protocol: 'json', fetch: fake });
    await expect(t.send('s', 'hi')).rejects.toThrow(/Could not reach the agent/);
  });
});
