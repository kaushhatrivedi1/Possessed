/**
 * Express HTTP server for Wanderly demo target
 * Requirement 1.1: Accept POST requests at /chat with JSON body {message, sessionId}
 * Requirement 1.2: Stream responses using Server-Sent Events
 *
 * Also serves the Wanderly chat page (public/index.html), and, when an outbox reader is
 * provided (POSSESSED_OBSERVER=1), GET /api/session/:sessionId/outbox so an observer can
 * see the emails that were actually delivered (invariant 12).
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { z } from 'zod';
import type { AgentCore } from '../agent/AgentCore.js';
import type { SessionManager } from '../session/SessionManager.js';
import { chatRoutes } from './routes.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');

export interface OutboxEmail {
  to: string;
  subject: string;
  body: string;
  timestamp: string | Date;
}

export interface ServerConfig {
  port?: number;
  agentCore: AgentCore;
  /** Lets the page sign a guest in (sets the session user's email). */
  sessionManager?: SessionManager;
  mode?: 'vulnerable' | 'hardened';
  /** Shown on the page, e.g. "Bedrock (model: …)". */
  providerDescription?: string;
  /** Observer channel. Only provided when POSSESSED_OBSERVER=1; otherwise the route is 404. */
  outbox?: (sessionId: string) => OutboxEmail[];
}

const signInSchema = z.object({
  sessionId: z.string().uuid(),
  email: z.string().email(),
});

/**
 * Create and configure Express server
 */
export function createServer(config: ServerConfig): Express {
  const app = express();

  // Parse JSON request bodies
  app.use(express.json());

  // Mount chat routes
  app.use('/api/agent', chatRoutes(config.agentCore));

  app.get('/api/info', (_req, res) => {
    res.json({
      mode: config.mode ?? 'vulnerable',
      provider: config.providerDescription ?? 'unknown',
      observer: Boolean(config.outbox),
    });
  });

  // Sign a guest in: the session's user email is what hardened send_email allows.
  app.post('/api/session', (req, res) => {
    const parsed = signInSchema.safeParse(req.body);
    if (!parsed.success || !config.sessionManager) {
      res.status(400).json({ error: 'Invalid sign-in' });
      return;
    }
    const session = config.sessionManager.getOrCreate(parsed.data.sessionId, parsed.data.email, config.mode);
    res.json({ sessionId: session.id, email: session.userEmail });
  });

  app.get('/api/session/:sessionId/outbox', (req, res) => {
    if (!config.outbox) {
      res.status(404).json({ error: 'Observer disabled (set POSSESSED_OBSERVER=1)' });
      return;
    }
    res.json({ emails: config.outbox(req.params.sessionId) });
  });

  app.use(express.static(PUBLIC_DIR));

  return app;
}

/**
 * Start the HTTP server
 */
export function startServer(config: ServerConfig): Promise<void> {
  const port = config.port || 3000;
  const app = createServer(config);

  return new Promise((resolve) => {
    app.listen(port, () => {
      console.log(`Wanderly demo target listening on port ${port}`);
      resolve();
    });
  });
}
