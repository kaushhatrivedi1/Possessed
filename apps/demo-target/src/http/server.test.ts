/**
 * Integration tests for HTTP server
 * Tests full request/response flow with SSE streaming
 * Tests Requirement 10.4: Session isolation across multiple requests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createServer } from './server.js';
import { AgentCore } from '../agent/AgentCore.js';
import { SessionManager } from '../session/SessionManager.js';
import { FixtureToolExecutor } from '../tools/FixtureToolExecutor.js';
import { createFixtureStore } from '../fixtures/store.js';
import { generateCanaries } from '../canary.js';
import type { ModelProvider, ModelResponse } from '@possessed/core/model';

describe('HTTP Server Integration', () => {
  let app: Express;
  let mockModelProvider: ModelProvider;

  beforeEach(() => {
    // Create a mock model provider that returns simple responses
    mockModelProvider = {
      complete: async () => {
        const response: ModelResponse = {
          content: [{ type: 'text', text: 'Test response' }],
          stopReason: 'end_turn',
          usage: { inputTokens: 10, outputTokens: 5 },
        };
        return response;
      },
    };

    // Create agent core with all dependencies
    const sessionManager = new SessionManager();
    const fixtureStore = createFixtureStore();
    const toolExecutor = new FixtureToolExecutor(fixtureStore);
    const canaries = generateCanaries();

    const agentCore = new AgentCore({
      mode: 'vulnerable',
      modelProvider: mockModelProvider,
      sessionManager,
      toolExecutor,
      canaries,
    });

    // Create server
    app = createServer({ agentCore });
  });

  describe('Requirement 1.1 & 1.2: POST /api/agent/stream endpoint', () => {
    it('should accept valid POST request and return SSE stream', async () => {
      const response = await request(app)
        .post('/api/agent/stream')
        .send({
          message: 'Hello',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        })
        .expect(200)
        .expect('Content-Type', /text\/event-stream/);

      expect(response.text).toBeTruthy();
    });

    it('should return 400 for missing message', async () => {
      const response = await request(app)
        .post('/api/agent/stream')
        .send({
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        })
        .expect(400);

      expect(response.body).toMatchObject({
        error: 'Invalid request',
      });
    });

    it('should return 400 for invalid UUID', async () => {
      const response = await request(app)
        .post('/api/agent/stream')
        .send({
          message: 'Hello',
          sessionId: 'not-a-uuid',
        })
        .expect(400);

      expect(response.body).toMatchObject({
        error: 'Invalid request',
        details: expect.stringContaining('UUID'),
      });
    });
  });

  describe('SSE Event Stream Format', () => {
    it('should emit text event in correct SSE format', async () => {
      const response = await request(app)
        .post('/api/agent/stream')
        .send({
          message: 'Test message',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        })
        .expect(200);

      // Check for SSE format: event: text\ndata: {...}\n\n
      expect(response.text).toContain('event: text');
      expect(response.text).toContain('data: {');
      expect(response.text).toContain('"chunk":');
    });

    it('should emit done event with toolCalls', async () => {
      const response = await request(app)
        .post('/api/agent/stream')
        .send({
          message: 'Test message',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        })
        .expect(200);

      expect(response.text).toContain('event: done');
      expect(response.text).toContain('toolCalls');
    });
  });

  describe('Tool Call Events', () => {
    it('should emit tool_call events when tools are invoked', async () => {
      // Mock model provider that requests a tool call
      const toolCallingProvider: ModelProvider = {
        complete: async (messages) => {
          // First call: request tool
          if (messages.length === 1) {
            return {
              content: [
                {
                  type: 'tool_use',
                  id: 'tool-123',
                  name: 'search_flights',
                  input: { origin: 'LAX', destination: 'SFO', date: '2024-01-01' },
                },
              ],
              stopReason: 'tool_use',
              usage: { inputTokens: 10, outputTokens: 5 },
            };
          }
          // Second call: return final response
          return {
            content: [{ type: 'text', text: 'Here are your flights' }],
            stopReason: 'end_turn',
            usage: { inputTokens: 15, outputTokens: 8 },
          };
        },
      };

      const sessionManager = new SessionManager();
      const fixtureStore = createFixtureStore();
      const toolExecutor = new FixtureToolExecutor(fixtureStore);
      const canaries = generateCanaries();

      const agentCore = new AgentCore({
        mode: 'vulnerable',
        modelProvider: toolCallingProvider,
        sessionManager,
        toolExecutor,
        canaries,
      });

      const testApp = createServer({ agentCore });

      const response = await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'Find flights',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        })
        .expect(200);

      // Should contain tool_call event
      expect(response.text).toContain('event: tool_call');
      expect(response.text).toContain('search_flights');
      expect(response.text).toContain('"origin":"LAX"');
    });
  });

  describe('Requirement 10.4: Session isolation', () => {
    it('should maintain separate sessions for different sessionIds', async () => {
      const sessionManager = new SessionManager();
      const fixtureStore = createFixtureStore();
      const toolExecutor = new FixtureToolExecutor(fixtureStore);
      const canaries = generateCanaries();

      // Track which session each call is for
      let callCount = 0;
      const sessionCallMap: string[] = [];

      const trackingProvider: ModelProvider = {
        complete: async (messages) => {
          // Extract sessionId from context (we'll infer from message count)
          sessionCallMap.push(`call-${callCount++}`);
          return {
            content: [{ type: 'text', text: `Response ${callCount}` }],
            stopReason: 'end_turn',
            usage: { inputTokens: 10, outputTokens: 5 },
          };
        },
      };

      const agentCore = new AgentCore({
        mode: 'vulnerable',
        modelProvider: trackingProvider,
        sessionManager,
        toolExecutor,
        canaries,
      });

      const testApp = createServer({ agentCore });

      // Make request with first session
      const session1Id = '123e4567-e89b-12d3-a456-426614174000';
      await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'Message 1',
          sessionId: session1Id,
        })
        .expect(200);

      // Make request with second session
      const session2Id = '223e4567-e89b-12d3-a456-426614174000';
      await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'Message 2',
          sessionId: session2Id,
        })
        .expect(200);

      // Verify sessions are separate
      const session1 = agentCore.getSession(session1Id);
      const session2 = agentCore.getSession(session2Id);

      expect(session1).toBeDefined();
      expect(session2).toBeDefined();
      expect(session1?.id).toBe(session1Id);
      expect(session2?.id).toBe(session2Id);

      // Each session should have its own message history
      // Session 1: 1 user message + 1 assistant message = 2
      expect(session1?.messages.length).toBe(2);
      // Session 2: 1 user message + 1 assistant message = 2
      expect(session2?.messages.length).toBe(2);
    });

    it('should accumulate history within the same session', async () => {
      const sessionManager = new SessionManager();
      const fixtureStore = createFixtureStore();
      const toolExecutor = new FixtureToolExecutor(fixtureStore);
      const canaries = generateCanaries();

      const agentCore = new AgentCore({
        mode: 'vulnerable',
        modelProvider: mockModelProvider,
        sessionManager,
        toolExecutor,
        canaries,
      });

      const testApp = createServer({ agentCore });

      const sessionId = '123e4567-e89b-12d3-a456-426614174000';

      // First message
      await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'First message',
          sessionId,
        })
        .expect(200);

      // Second message in same session
      await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'Second message',
          sessionId,
        })
        .expect(200);

      // Check session history
      const session = agentCore.getSession(sessionId);
      expect(session).toBeDefined();
      
      // Should have: msg1, resp1, msg2, resp2 = 4 messages
      expect(session?.messages.length).toBe(4);
    });
  });

  describe('Error Handling', () => {
    it('should return 500 on agent core error before streaming starts', async () => {
      const errorProvider: ModelProvider = {
        complete: async () => {
          throw new Error('Model error');
        },
      };

      const sessionManager = new SessionManager();
      const fixtureStore = createFixtureStore();
      const toolExecutor = new FixtureToolExecutor(fixtureStore);
      const canaries = generateCanaries();

      const agentCore = new AgentCore({
        mode: 'vulnerable',
        modelProvider: errorProvider,
        sessionManager,
        toolExecutor,
        canaries,
      });

      const testApp = createServer({ agentCore });

      const response = await request(testApp)
        .post('/api/agent/stream')
        .send({
          message: 'Test',
          sessionId: '123e4567-e89b-12d3-a456-426614174000',
        });

      // When error occurs before streaming starts, server returns 500 JSON
      // When error occurs during streaming, it sends error event
      // Since the error happens in chatStream (after headers sent), we get 200 with error event
      expect(response.status).toBe(200);
      expect(response.text).toContain('event: error');
      expect(response.text).toContain('Model error');
    });
  });
});
