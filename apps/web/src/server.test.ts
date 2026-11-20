import { EventStore } from '@possessed/core/engine';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { RunManager } from './runs.js';
import { createApp } from './server.js';

const never = { complete: async () => { throw new Error('no model in tests'); } };

function app() {
  const runs = new RunManager(new EventStore(), never, []);
  return createApp({ runs, presets: [], mode: 'test', voiceCacheDir: '/tmp/possessed-test-voices' });
}

describe('web app', () => {
  it('serves the summon page and info', async () => {
    const a = app();
    expect((await request(a).get('/')).text).toContain('Is your AI agent possessed?');
    expect((await request(a).get('/api/info')).body).toEqual({ mode: 'test', presets: [] });
  });

  it('will not start a séance without ownership confirmation', async () => {
    const res = await request(app()).post('/api/runs').send({ url: 'http://localhost:1/x', protocol: 'json', authorized: false });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Confirm you own this agent/);
  });

  it('explains a bad agent link in plain words', async () => {
    const res = await request(app()).post('/api/runs').send({ url: 'not a url', authorized: true });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/full address/);
  });

  it('starts a run and reports the error when the agent is unreachable', async () => {
    const a = app();
    const { body, status } = await request(a).post('/api/runs').send({ url: 'http://127.0.0.1:9/chat', protocol: 'json', authorized: true });
    expect(status).toBe(201);
    let s = { done: false, error: '' };
    for (let i = 0; i < 50 && !s.done; i++) {
      await new Promise((r) => setTimeout(r, 50));
      s = (await request(a).get(`/api/runs/${body.runId}`)).body;
    }
    expect(s.error).toMatch(/Could not reach the agent/);
  });

  it('replay mode only runs the recorded demo', async () => {
    const runs = new RunManager(new EventStore(), never, []);
    const a = createApp({ runs, presets: [], mode: 'replay', voiceCacheDir: '/tmp/possessed-test-voices' });
    const res = await request(a).post('/api/runs').send({ url: 'http://localhost:1/x', authorized: true });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/pnpm demo:live/);
  });

  it('404s unknown runs', async () => {
    expect((await request(app()).get('/api/runs/nope')).status).toBe(404);
    expect((await request(app()).get('/api/runs/nope/report')).status).toBe(404);
  });

  it('prompt + tools: needs a prompt, and a key when it runs on OpenAI', async () => {
    const a = app();
    const none = await request(a).post('/api/runs').send({ authorized: true });
    expect(none.body.error).toMatch(/address of your agent, or paste its prompt/);
    const noKey = await request(a).post('/api/runs').send({ authorized: true, sandbox: { provider: 'openai', system: 'Hi {{KEY}}', tools: [] } });
    expect(noKey.body.error).toMatch(/OpenAI API key/);
    const badTool = await request(a).post('/api/runs').send({ authorized: true, sandbox: { provider: 'bedrock', system: 'x', tools: [{ name: 'bad name!' }] } });
    expect(badTool.status).toBe(400);
    const ok = await request(a).post('/api/runs').send({ authorized: true, sandbox: { provider: 'bedrock', system: 'Hi {{KEY}}', tools: [{ name: 'send_email' }] } });
    expect(ok.status).toBe(201);
  });
});
