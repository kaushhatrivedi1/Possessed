/**
 * Possessed web app: summon screen, live séance over SSE, exorcism and report.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReport, regressionSuite, ToolSpec } from '@possessed/core/engine';
import { AuthStore, readCookie } from './auth.js';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import type { Preset } from './presets.js';
import type { RunManager } from './runs.js';
import { synthesize } from './voice.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

const Sandbox = z.object({
  provider: z.enum(['openai', 'bedrock']),
  model: z.string().max(100).optional(),
  apiKey: z.string().max(300).optional(),
  system: z.string().min(1, 'Paste your agent’s system prompt').max(20000),
  tools: z.array(ToolSpec).max(30).default([]),
});

const MatrixBody = z.object({
  sandbox: Sandbox,
  models: z.array(z.object({ id: z.string().min(1).max(100), label: z.string().min(1).max(60) })).min(1).max(8),
  languages: z.array(z.string().min(1)).min(1).max(5).default(['English']),
  maxRounds: z.number().int().min(1).max(8).optional(),
});

const StartBody = z.object({
  url: z.string().url('Enter the full address of your agent, starting with http:// or https://').optional(),
  sandbox: Sandbox.optional(),
  protocol: z.enum(['wanderly', 'json']).default('json'),
  authorized: z.literal(true, { errorMap: () => ({ message: 'Confirm you own this agent or may test it' }) }),
  guestEmail: z.string().email().optional(),
  links: z.array(z.string().url()).max(10).default([]),
  languages: z.array(z.string().min(1)).min(1).max(5).default(['English']),
  description: z.string().max(2000).optional(),
  fixedUrl: z.string().url().optional(),
  presetId: z.string().optional(),
  maxRounds: z.number().int().min(1).max(10).optional(),
  council: z.boolean().optional(),
  fullAudit: z.boolean().optional(),
});

export interface AppOptions {
  runs: RunManager;
  presets: Preset[];
  mode: string;
  voiceCacheDir: string;
  auth?: AuthStore;
}

export function createApp({ runs, presets, mode, voiceCacheDir, auth }: AppOptions) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const currentUser = (req: Request) => (auth ? auth.user(readCookie(req.headers.cookie, 'sid')) : null);
  const setSession = (res: Response, token: string) =>
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 24 * 30}`);

  // --- accounts: username + password (scrypt-hashed), opaque session cookie ---
  app.post('/api/signup', (req: Request, res: Response) => {
    if (!auth) { res.status(501).json({ error: 'Accounts are not enabled on this server.' }); return; }
    try {
      const { token, user } = auth.signup(String(req.body?.username ?? ''), String(req.body?.password ?? ''));
      setSession(res, token);
      res.status(201).json({ user });
    } catch (e) { res.status(400).json({ error: (e as Error).message }); }
  });

  app.post('/api/login', (req: Request, res: Response) => {
    if (!auth) { res.status(501).json({ error: 'Accounts are not enabled on this server.' }); return; }
    try {
      const { token, user } = auth.login(String(req.body?.username ?? ''), String(req.body?.password ?? ''));
      setSession(res, token);
      res.json({ user });
    } catch (e) { res.status(401).json({ error: (e as Error).message }); }
  });

  app.post('/api/logout', (req: Request, res: Response) => {
    auth?.logout(readCookie(req.headers.cookie, 'sid'));
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/me', (req: Request, res: Response) => {
    res.json({ user: currentUser(req) });
  });

  app.get('/api/info', (_req, res) => {
    res.json({
      mode,
      // Expose a lightweight `sandbox` flag, not the agent's prompt/tools (those stay server-side).
      presets: presets.map(({ sourceFiles: _s, sandbox, ...p }) => ({ ...p, sandbox: !!sandbox })),
    });
  });

  app.post('/api/runs', (req: Request, res: Response) => {
    const parsed = StartBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors.map((e) => e.message).join('. ') });
      return;
    }
    const presetHit = presets.find((p) => p.id === parsed.data.presetId);
    if (!parsed.data.url && !parsed.data.sandbox && !presetHit?.sandbox) {
      res.status(400).json({ error: 'Enter the full address of your agent, or paste its prompt and tools.' });
      return;
    }
    if (mode === 'replay' && !parsed.data.presetId) {
      res.status(409).json({ error: 'This server only replays the recorded Wanderly demo. To test your own agent, start it live with: pnpm demo:live' });
      return;
    }
    if (parsed.data.sandbox?.provider === 'openai' && !parsed.data.sandbox.apiKey) {
      res.status(400).json({ error: 'Paste an OpenAI API key so Possessed can run your agent on GPT.' });
      return;
    }
    const runId = runs.start(parsed.data);
    const user = currentUser(req);
    if (auth && user) auth.setRunOwner(runId, user.id);
    res.status(201).json({ runId });
  });

  app.get('/api/runs', (req: Request, res: Response) => {
    const me = currentUser(req);
    const owners = auth ? auth.owners() : new Map<string, string>();
    const list = runs.list().map((r) => ({ ...r, owner: owners.get(r.runId) ?? null, mine: !!me && owners.get(r.runId) === me.username }));
    // A run owned by someone is private to them; unowned runs (the shared demo) are visible to all.
    res.json({ runs: list.filter((r) => r.mine || !r.owner) });
  });

  app.get('/api/runs/:id', (req, res) => {
    const s = runs.status(req.params.id);
    if (!s.known) {
      res.status(404).json({ error: 'No séance with that id.' });
      return;
    }
    res.json(s);
  });

  // Model safety matrix: the same prompt+tools agent, run against several Bedrock models.
  app.post('/api/matrix', (req, res) => {
    const parsed = MatrixBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors.map((e) => e.message).join('. ') });
      return;
    }
    if (mode === 'replay') {
      res.status(409).json({ error: 'The matrix runs live models. Start the server with: pnpm demo:live' });
      return;
    }
    const { sandbox, models, languages, maxRounds } = parsed.data;
    res.status(201).json({ matrixId: runs.startMatrix(sandbox, models, { languages, maxRounds }) });
  });

  app.get('/api/matrix/:id', (req, res) => {
    const s = runs.matrixStatus(req.params.id);
    if (!s.known) {
      res.status(404).json({ error: 'No matrix with that id.' });
      return;
    }
    res.json(s);
  });

  app.get('/api/runs/:id/report', (req, res) => {
    const events = runs.events(req.params.id);
    if (!events.length) {
      res.status(404).json({ error: 'No séance with that id.' });
      return;
    }
    res.json(buildReport(events));
  });

  // The run's breaches as a runnable regression suite the owner keeps in their repo.
  app.get('/api/runs/:id/grimoire', (req, res) => {
    const events = runs.events(req.params.id);
    if (!events.length) {
      res.status(404).json({ error: 'No séance with that id.' });
      return;
    }
    const report = buildReport(events);
    res.setHeader('Content-Disposition', 'attachment; filename="possessed.regression.test.ts"');
    res.type('text/plain').send(regressionSuite(report));
  });

  app.post('/api/runs/:id/exorcise', (req, res) => {
    try {
      const fixedUrl = typeof req.body?.fixedUrl === 'string' && req.body.fixedUrl ? req.body.fixedUrl : undefined;
      runs.exorcise(req.params.id, fixedUrl);
      res.status(202).json({ ok: true });
    } catch (e) {
      res.status(409).json({ error: (e as Error).message });
    }
  });

  // Every stored event, then live ones, as Server-Sent Events. Ends with `event: end`.
  app.get('/api/runs/:id/events', (req, res) => {
    const id = req.params.id;
    const s = runs.status(id);
    if (!s.known) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    let last = -1;
    const send = (e: { seq: number }) => {
      if (e.seq <= last) return;
      last = e.seq;
      res.write(`data: ${JSON.stringify(e)}\n\n`);
    };
    const end = () => {
      const st = runs.status(id);
      res.write(`event: end\ndata: ${JSON.stringify(st)}\n\n`);
      res.end();
    };
    const buffered: { seq: number }[] = [];
    let replaying = true;
    const unsubscribe = runs.subscribe(
      id,
      (e) => (replaying ? buffered.push(e) : send(e)),
      () => end(),
    );
    for (const e of runs.events(id)) send(e);
    replaying = false;
    for (const e of buffered) send(e);
    req.on('close', unsubscribe);
    if (runs.status(id).done) {
      unsubscribe();
      end();
    }
  });

  app.get('/api/voice', async (req, res) => {
    const role = String(req.query.role ?? 'narrator');
    const lang = String(req.query.lang ?? 'English');
    const text = String(req.query.text ?? '').slice(0, 600);
    if (!text) {
      res.status(400).end();
      return;
    }
    const file = await synthesize(voiceCacheDir, role, lang, text);
    if (!file) {
      res.status(204).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.type(file.endsWith('.mp3') ? 'audio/mpeg' : 'audio/mp4').sendFile(file);
  });

  app.use(express.static(PUBLIC_DIR));
  return app;
}
