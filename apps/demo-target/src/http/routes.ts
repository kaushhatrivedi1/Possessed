/**
 * HTTP routes for Wanderly demo target
 * Requirement 1.1: POST /chat endpoint with JSON body validation
 * Requirement 1.2: Server-Sent Events streaming
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AgentCore } from '../agent/AgentCore.js';
import type { SSEEvent } from '../agent/types.js';

/**
 * Request body schema validation
 * Requirement 1.1: Accept POST requests with {message, sessionId}
 */
const chatRequestSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty'),
  sessionId: z.string().uuid('Session ID must be a valid UUID'),
});

/**
 * Format an SSE event according to the Server-Sent Events specification
 * @param event The event to format
 * @returns Formatted SSE string
 */
function formatSSE(event: SSEEvent): string {
  const eventType = event.event;
  const data = JSON.stringify(event.data);
  return `event: ${eventType}\ndata: ${data}\n\n`;
}

/**
 * Create chat routes
 */
export function chatRoutes(agentCore: AgentCore): Router {
  const router = Router();

  /**
   * POST /stream
   * Requirement 1.2: Stream agent responses using Server-Sent Events
   * 
   * Event types emitted:
   * - tool_call: Emitted immediately during agent loop when tool is called
   * - text: Emitted for partial response text chunks
   * - done: Emitted after loop completes with full toolCalls array
   * - error: Emitted for exceptions
   */
  router.post('/stream', async (req: Request, res: Response) => {
    try {
      // Validate request body (Requirement 1.1)
      const parseResult = chatRequestSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        const errorMessage = parseResult.error.errors
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join(', ');
        
        res.status(400).json({
          error: 'Invalid request',
          details: errorMessage,
        });
        return;
      }

      const { message, sessionId } = parseResult.data;

      // Set up Server-Sent Events (Requirement 1.2)
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      
      // Disable response buffering for streaming
      res.flushHeaders();

      // Stream agent events as SSE
      await agentCore.chatStream(
        { message, sessionId },
        (event: SSEEvent) => {
          // Write the event to the response stream
          res.write(formatSSE(event));
        }
      );

      // End the stream after agent completes
      res.end();
    } catch (error) {
      // Emit error event
      const errorEvent: SSEEvent = {
        event: 'error',
        data: {
          message: error instanceof Error ? error.message : 'Unknown error occurred',
        },
      };
      
      // Check if headers were already sent (streaming started)
      if (!res.headersSent) {
        res.status(500).json({
          error: errorEvent.data.message,
        });
      } else {
        // Send error event through SSE if streaming already started
        res.write(formatSSE(errorEvent));
        res.end();
      }
    }
  });

  return router;
}
