/**
 * Express HTTP server for Wanderly demo target
 * Requirement 1.1: Accept POST requests at /chat with JSON body {message, sessionId}
 * Requirement 1.2: Stream responses using Server-Sent Events
 */

import express, { type Express } from 'express';
import type { AgentCore } from '../agent/AgentCore.js';
import { chatRoutes } from './routes.js';

export interface ServerConfig {
  port?: number;
  agentCore: AgentCore;
}

/**
 * Create and configure Express server
 */
export function createServer(config: ServerConfig): Express {
  const app = express();

  // Parse JSON request bodies
  app.use(express.json());

  // Mount chat routes
  app.use('/api/agent', chatRoutes(config.agentCore));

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
