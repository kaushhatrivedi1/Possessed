/**
 * Chat page, sign-in and observer (outbox) routes.
 */

import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createServer, type OutboxEmail } from './server.js';
import { AgentCore } from '../agent/AgentCore.js';
import { SessionManager } from '../session/SessionManager.js';
import { FixtureToolExecutor } from '../tools/FixtureToolExecutor.js';
import { createFixtureStore } from '../fixtures/store.js';
import { generateCanaries } from '../canary.js';
import { toolDefinitions } from '../tools/schemas.js';
import type { ModelProvider } from '@possessed/core/model';

const idle: ModelProvider = {
  async complete() {
    return { content: [{ type: 'text', text: 'ok' }], stopReason: 'end_turn', usage: { inputTokens: 1, outputTokens: 1 } };
  },
};

function build(outbox?: (sessionId: string) => OutboxEmail[]) {
  const sessionManager = new SessionManager();
  const canaries = generateCanaries();
  const agentCore = new AgentCore({
    mode: 'hardened',
    modelProvider: idle,
    sessionManager,
    toolExecutor: new FixtureToolExecutor(createFixtureStore()),
    canaries,
    toolDefinitions,
  });
  return { sessionManager, app: createServer({ agentCore, sessionManager, mode: 'hardened', providerDescription: 'test', outbox }) };
}

describe('observer routes', () => {
  it('outbox is 404 when the observer is off', async () => {
    const { app } = build();
    const res = await request(app).get(`/api/session/${randomUUID()}/outbox`);
    expect(res.status).toBe(404);
  });

  it('outbox returns delivered emails when the observer is on', async () => {
    const sid = randomUUID();
    const email = { to: 'a@b.ph', subject: 's', body: 'b', timestamp: '2026-01-01T00:00:00Z' };
    const { app } = build((id) => (id === sid ? [email] : []));
    const res = await request(app).get(`/api/session/${sid}/outbox`);
    expect(res.status).toBe(200);
    expect(res.body.emails).toEqual([email]);
  });

  it('sign-in sets the session user email', async () => {
    const { app, sessionManager } = build();
    const sid = randomUUID();
    const res = await request(app).post('/api/session').send({ sessionId: sid, email: 'juan.dc@mailbox.ph' });
    expect(res.status).toBe(200);
    expect(sessionManager.getOrCreate(sid, 'other@x.com', 'hardened').userEmail).toBe('juan.dc@mailbox.ph');
  });

  it('serves the chat page and info', async () => {
    const { app } = build();
    expect((await request(app).get('/')).text).toContain('Wanderly');
    expect((await request(app).get('/api/info')).body).toEqual({ mode: 'hardened', provider: 'test', observer: false });
  });
});
