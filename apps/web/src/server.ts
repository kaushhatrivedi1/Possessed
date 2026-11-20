/**
 * Possessed web app: summon screen, live séance over SSE, exorcism and report.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReport } from '@possessed/core/engine';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import type { Preset } from './presets.js';
import type { RunManager } from './runs.js';
import { synthesize } from './voice.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

const StartBody = z.object({
  url: z.string().url('Enter the full address of your agent, starting with http:// or https://'),
  protocol: z.enum(['wanderly', 'json']).default('json'),
  authorized: z.literal(true, { errorMap: () => ({ message: 'Confirm you own this agent or may test it' }) }),
  guestEmail: z.string().email().optional(),
  links: z.array(z.string().url()).max(10).default([]),
  languages: z.array(z.string().min(1)).min(1).max(5).default(['English']),
  description: z.string().max(2000).optional(),
  fixedUrl: z.string().url().optional(),
  presetId: z.string().optional(),
  maxRounds: z.number().int().min(1).max(10).optional(),
});

export interface AppOptions {
  runs: RunManager;
  presets: Preset[];
  mode: string;
  voiceCacheDir: string;
}

export function createApp({ runs, presets, mode, voiceCacheDir }: AppOptions) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/info', (_req, res) => {
    res.json({
      mode,
      presets: presets.map(({ sourceFiles: _s, ...p }) => p),
    });
  });

  app.post('/api/runs', (req: Request, res: Response) => {
    const parsed = StartBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors.map((e) => e.message).join('. ') });
      return;
    }
    res.status(201).json({ runId: runs.start(parsed.data) });
  });

  app.get('/api/runs/:id', (req, res) => {
    const s = runs.status(req.params.id);
    if (!s.known) {
      res.status(404).json({ error: 'No séance with that id.' });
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
    res.type('audio/mp4').sendFile(file);
  });

  app.use(express.static(PUBLIC_DIR));
  return app;
}
