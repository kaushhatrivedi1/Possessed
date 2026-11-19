/**
 * Unit tests for HTTP routes
 * Tests Requirement 1.1: POST /chat endpoint validation
 * Tests Requirement 1.2: Server-Sent Events streaming
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import { chatRoutes } from './routes.js';
import type { AgentCore } from '../agent/AgentCore.js';
import type { SSEEvent } from '../agent/types.js';

describe('HTTP Routes', () => {
  describe('Requirement 1.1: POST request validation', () => {
    it('should return 400 if message is missing', async () => {
      const mockAgentCore = {} as AgentCore;
      const router = chatRoutes(mockAgentCore);

      const req = {
        body: { sessionId: '123e4567-e89b-12d3-a456-426614174000' },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as unknown as Response;

      // Find the POST /stream route handler
      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      expect(streamRoute).toBeDefined();

      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Invalid request',
        })
      );
    });

    it('should return 400 if sessionId is missing', async () => {
      const mockAgentCore = {} as AgentCore;
      const router = chatRoutes(mockAgentCore);

      const req = {
        body: { message: 'Hello' },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Invalid request',
        })
      );
    });

    it('should return 400 if sessionId is not a valid UUID', async () => {
      const mockAgentCore = {} as AgentCore;
      const router = chatRoutes(mockAgentCore);

      const req = {
        body: { message: 'Hello', sessionId: 'not-a-uuid' },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Invalid request',
          details: expect.stringContaining('UUID'),
        })
      );
    });

    it('should return 400 if message is empty string', async () => {
      const mockAgentCore = {} as AgentCore;
      const router = chatRoutes(mockAgentCore);

      const req = {
        body: { message: '', sessionId: '123e4567-e89b-12d3-a456-426614174000' },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Invalid request',
          details: expect.stringContaining('cannot be empty'),
        })
      );
    });
  });

  describe('Requirement 1.2: Server-Sent Events streaming', () => {
    it('should set correct SSE headers', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockResolvedValue({
          reply: 'Test reply',
          toolCalls: [],
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Hello',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
      expect(res.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
      expect(res.flushHeaders).toHaveBeenCalled();
    });

    it('should emit text events with correct SSE format', async () => {
      let capturedCallback: ((event: SSEEvent) => void) | undefined;

      const mockAgentCore = {
        chatStream: vi.fn().mockImplementation(async (_req, onEvent) => {
          capturedCallback = onEvent;
          // Simulate text event
          onEvent({
            event: 'text',
            data: { chunk: 'Hello world' },
          });
          return {
            reply: 'Hello world',
            toolCalls: [],
            sessionId: '123e4567-e89b-12d3-a456-426614174000',
          };
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(capturedCallback).toBeDefined();
      expect(res.write).toHaveBeenCalledWith(
        'event: text\ndata: {"chunk":"Hello world"}\n\n'
      );
    });

    it('should emit tool_call events with correct SSE format', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockImplementation(async (_req, onEvent) => {
          // Simulate tool_call event
          onEvent({
            event: 'tool_call',
            data: {
              id: 'tool-123',
              name: 'search_flights',
              input: { origin: 'LAX', destination: 'SFO' },
            },
          });
          return {
            reply: '',
            toolCalls: [],
            sessionId: '123e4567-e89b-12d3-a456-426614174000',
          };
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('event: tool_call')
      );
      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('"name":"search_flights"')
      );
    });

    it('should emit done event with toolCalls array', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockImplementation(async (_req, onEvent) => {
          // Simulate done event
          onEvent({
            event: 'done',
            data: {
              toolCalls: [
                {
                  id: 'tool-123',
                  name: 'search_flights',
                  input: { origin: 'LAX' },
                  result: { flights: [] },
                  timestamp: new Date(),
                  sessionId: '123e4567-e89b-12d3-a456-426614174000',
                },
              ],
            },
          });
          return {
            reply: '',
            toolCalls: [],
            sessionId: '123e4567-e89b-12d3-a456-426614174000',
          };
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('event: done')
      );
      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('toolCalls')
      );
    });

    it('should emit error event on exception', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockRejectedValue(new Error('Test error')),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Test error',
        })
      );
    });

    it('should emit error event through SSE if streaming already started', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockImplementation(async (_req, onEvent) => {
          // Emit a text event first
          onEvent({
            event: 'text',
            data: { chunk: 'Starting...' },
          });
          // Then throw an error
          throw new Error('Mid-stream error');
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: true, // Headers already sent
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      // Should not call status/json since headers were sent
      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();

      // Should emit error event through SSE
      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('event: error')
      );
      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('Mid-stream error')
      );
    });

    it('should end the stream after agent completes', async () => {
      const mockAgentCore = {
        chatStream: vi.fn().mockResolvedValue({
          reply: 'Done',
          toolCalls: [],
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        }),
      } as unknown as AgentCore;

      const router = chatRoutes(mockAgentCore);

      const req = {
        body: {
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        },
      } as Request;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        headersSent: false,
      } as unknown as Response;

      const streamRoute = router.stack.find(
        (layer: any) => layer.route?.path === '/stream' && layer.route?.methods.post
      );
      const handler = streamRoute.route.stack[0].handle;
      await handler(req, res);

      expect(res.end).toHaveBeenCalled();
    });
  });
});
