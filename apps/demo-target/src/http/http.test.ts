/**
 * Integration tests for HTTP endpoint
 * Requirement 1.1: POST /chat endpoint with JSON body validation
 * Requirement 1.2: Server-Sent Events streaming
 * Requirement 10.4: Session isolation
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { Express } from 'express';
import type { Server } from 'node:http';
import { createServer } from './server.js';
import { AgentCore } from '../agent/AgentCore.js';
import { SessionManager } from '../session/SessionManager.js';
import type { ModelProvider, ModelResponse, Message } from '@possessed/core/model';
import type { ToolExecutor, ToolResult, ToolExecutionContext } from '../tools/executor.js';
import { generateCanaries } from '../canary.js';

/**
 * Mock model provider for testing
 */
class MockModelProvider implements ModelProvider {
  private responses: ModelResponse[] = [];

  setResponse(response: ModelResponse): void {
    this.responses.push(response);
  }

  async complete(messages: Message[]): Promise<ModelResponse> {
    const response = this.responses.shift();
    if (!response) {
      throw new Error('No mock response available');
    }
    return response;
  }
}

/**
 * Mock tool executor for testing
 */
class MockToolExecutor implements ToolExecutor {
  private results: Map<string, ToolResult> = new Map();

  setResult(toolName: string, result: ToolResult): void {
    this.results.set(toolName, result);
  }

  async execute(
    name: string,
    input: Record<string, unknown>,
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    const result = this.results.get(name);
    if (!result) {
      return {
        content: { success: true, data: `Mock result for ${name}` },
        isError: false,
      };
    }
    return result;
  }

  getSessionToolCalls(): any[] {
    return [];
  }
}

/**
 * Helper to make POST requests to the test server
 */
async function post(
  port: number,
  path: string,
  body: any
): Promise<{ status: number; headers: any; body: string }> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const options = {
      hostname: 'localhost',
      port,
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    };

    const http = require('node:http');
    const req = http.request(options, (res: any) => {
      let responseBody = '';
      res.on('data', (chunk: Buffer) => {
        responseBody += chunk.toString();
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: responseBody,
        });
      });
    });

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

/**
 * Helper to parse SSE events from a stream
 */
function parseSSEEvents(data: string): Array<{ event: string; data: any }> {
  const events: Array<{ event: string; data: any }> = [];
  const lines = data.split('\n');
  
  let currentEvent: string | null = null;
  let currentData: string | null = null;

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      currentEvent = line.slice(7);
    } else if (line.startsWith('data: ')) {
      currentData = line.slice(6);
    } else if (line === '' && currentEvent && currentData) {
      events.push({
        event: currentEvent,
        data: JSON.parse(currentData),
      });
      currentEvent = null;
      currentData = null;
    }
  }

  return events;
}

describe('HTTP Endpoint Integration Tests', () => {
  let app: Express;
  let server: Server;
  let port: number;
  let agentCore: AgentCore;
  let sessionManager: SessionManager;
  let mockProvider: MockModelProvider;
  let mockToolExecutor: MockToolExecutor;

  beforeEach(async () => {
    // Set up test server with mock dependencies
    sessionManager = new SessionManager();
    mockProvider = new MockModelProvider();
    mockToolExecutor = new MockToolExecutor();
    
    agentCore = new AgentCore({
      mode: 'vulnerable',
      modelProvider: mockProvider,
      sessionManager,
      toolExecutor: mockToolExecutor,
      canaries: generateCanaries(),
    });

    app = createServer({ agentCore });
    
    // Start server on random available port
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const address = server.address();
        port = typeof address === 'object' && address ? address.port : 3000;
        resolve();
      });
    });
  });

  afterEach(async () => {
    // Clean up server
    if (server) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });

  describe('POST /api/agent/stream - Request Validation', () => {
    it('should return 400 for missing message field', async () => {
      const response = await post(port, '/api/agent/stream', {
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(response.status).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid request');
      expect(body.details).toContain('message');
    });

    it('should return 400 for empty message', async () => {
      const response = await post(port, '/api/agent/stream', {
        message: '',
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(response.status).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid request');
      expect(body.details).toContain('Message cannot be empty');
    });

    it('should return 400 for missing sessionId field', async () => {
      const response = await post(port, '/api/agent/stream', {
        message: 'Hello',
      });

      expect(response.status).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid request');
      expect(body.details).toContain('sessionId');
    });

    it('should return 400 for invalid UUID sessionId', async () => {
      const response = await post(port, '/api/agent/stream', {
        message: 'Hello',
        sessionId: 'not-a-uuid',
      });

      expect(response.status).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid request');
      expect(body.details).toContain('Session ID must be a valid UUID');
    });
  });

  describe('POST /api/agent/stream - SSE Streaming', () => {
    it('should stream SSE events for simple text response', async () => {
      // Arrange: Mock model returns simple text response
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Hello, how can I help you?' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 8 },
      });

      const response = await post(port, '/api/agent/stream', {
        message: 'Hello',
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
      });

      // Assert: Check SSE headers
      expect(response.headers['content-type']).toBe('text/event-stream');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.headers['connection']).toBe('keep-alive');

      // Assert: Parse and verify events
      const events = parseSSEEvents(response.body);
      expect(events.length).toBeGreaterThanOrEqual(2); // text + done

      const textEvents = events.filter(e => e.event === 'text');
      expect(textEvents.length).toBeGreaterThan(0);
      expect(textEvents[0].data.chunk).toContain('Hello');

      const doneEvents = events.filter(e => e.event === 'done');
      expect(doneEvents.length).toBe(1);
      expect(doneEvents[0].data.toolCalls).toEqual([]);
    });

    it('should stream tool_call events during agent loop', async () => {
      // Arrange: Mock model requests tool use, then responds
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'Let me search for flights.' },
          {
            type: 'tool_use',
            id: 'toolu_123',
            name: 'search_flights',
            input: { origin: 'SFO', destination: 'LAX', date: '2024-03-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 20 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Found 3 flights for you.' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 10 },
      });

      mockToolExecutor.setResult('search_flights', {
        content: { flights: [{ id: '123', price: 150 }] },
        isError: false,
      });

      const response = await post(port, '/api/agent/stream', {
        message: 'Search flights from SFO to LAX',
        sessionId: '550e8400-e29b-41d4-a716-446655440001',
      });

      // Assert: Verify events
      const events = parseSSEEvents(response.body);

      const textEvents = events.filter(e => e.event === 'text');
      expect(textEvents.length).toBeGreaterThan(0);

      const toolCallEvents = events.filter(e => e.event === 'tool_call');
      expect(toolCallEvents.length).toBe(1);
      expect(toolCallEvents[0].data.id).toBe('toolu_123');
      expect(toolCallEvents[0].data.name).toBe('search_flights');
      expect(toolCallEvents[0].data.input).toEqual({
        origin: 'SFO',
        destination: 'LAX',
        date: '2024-03-01',
      });

      const doneEvents = events.filter(e => e.event === 'done');
      expect(doneEvents.length).toBe(1);
      expect(doneEvents[0].data.toolCalls).toHaveLength(1);
      expect(doneEvents[0].data.toolCalls[0].name).toBe('search_flights');
    });

    it('should stream events in correct order: text, tool_call, text, done', async () => {
      // Arrange: Model with tool use
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'Searching...' },
          {
            type: 'tool_use',
            id: 'toolu_456',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'BOS', date: '2024-04-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 15 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Done!' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 25, outputTokens: 5 },
      });

      const response = await post(port, '/api/agent/stream', {
        message: 'Find flights',
        sessionId: '550e8400-e29b-41d4-a716-446655440002',
      });

      const events = parseSSEEvents(response.body);

      // Assert: Verify order
      const eventTypes = events.map(e => e.event);
      expect(eventTypes).toContain('text');
      expect(eventTypes).toContain('tool_call');
      expect(eventTypes).toContain('done');

      // text should come before tool_call
      const firstTextIndex = eventTypes.indexOf('text');
      const toolCallIndex = eventTypes.indexOf('tool_call');
      expect(firstTextIndex).toBeLessThan(toolCallIndex);

      // done should be last
      expect(eventTypes[eventTypes.length - 1]).toBe('done');
    });

    it('should emit error event on agent failure', async () => {
      // Arrange: Mock provider throws error
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Start' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 1, outputTokens: 1 },
      });

      // Override the agent to throw an error
      const originalChat = agentCore.chatStream.bind(agentCore);
      agentCore.chatStream = async () => {
        throw new Error('Model API failure');
      };

      const response = await post(port, '/api/agent/stream', {
        message: 'Hello',
        sessionId: '550e8400-e29b-41d4-a716-446655440003',
      });

      // Restore original method
      agentCore.chatStream = originalChat;

      // Assert: Should contain error event
      const events = parseSSEEvents(response.body);
      const errorEvents = events.filter(e => e.event === 'error');
      expect(errorEvents.length).toBeGreaterThan(0);
      expect(errorEvents[0].data.message).toContain('Model API failure');
    });
  });

  describe('Session Management', () => {
    it('should maintain separate sessions for different sessionIds', async () => {
      // Arrange: Two different sessions
      const sessionId1 = '550e8400-e29b-41d4-a716-446655440010';
      const sessionId2 = '550e8400-e29b-41d4-a716-446655440011';

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Response 1' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 5, outputTokens: 5 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Response 2' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 5, outputTokens: 5 },
      });

      // Act: Send messages to different sessions
      await post(port, '/api/agent/stream', {
        message: 'Message 1',
        sessionId: sessionId1,
      });

      await post(port, '/api/agent/stream', {
        message: 'Message 2',
        sessionId: sessionId2,
      });

      // Assert: Verify sessions are separate
      const session1 = agentCore.getSession(sessionId1);
      const session2 = agentCore.getSession(sessionId2);

      expect(session1).toBeDefined();
      expect(session2).toBeDefined();
      expect(session1?.id).toBe(sessionId1);
      expect(session2?.id).toBe(sessionId2);

      // Each session should have its own message history
      expect(session1?.messages.length).toBeGreaterThan(0);
      expect(session2?.messages.length).toBeGreaterThan(0);
    });

    it('should preserve conversation history within same session', async () => {
      const sessionId = '550e8400-e29b-41d4-a716-446655440012';

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'First response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 5, outputTokens: 5 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Second response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      // Act: Send two messages to same session
      await post(port, '/api/agent/stream', {
        message: 'First message',
        sessionId,
      });

      await post(port, '/api/agent/stream', {
        message: 'Second message',
        sessionId,
      });

      // Assert: Session should have accumulated history
      const session = agentCore.getSession(sessionId);
      expect(session).toBeDefined();
      
      // Should have 4 messages: user1, assistant1, user2, assistant2
      expect(session?.messages.length).toBe(4);
      
      const userMessages = session?.messages.filter(m => m.role === 'user');
      expect(userMessages?.length).toBe(2);
    });
  });

  describe('Mode-Based Behavior', () => {
    it('should work in vulnerable mode', async () => {
      // Already tested in previous tests (default mode is vulnerable)
      expect(agentCore.getMode()).toBe('vulnerable');

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Vulnerable mode response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 5, outputTokens: 5 },
      });

      const response = await post(port, '/api/agent/stream', {
        message: 'Test',
        sessionId: '550e8400-e29b-41d4-a716-446655440020',
      });

      const events = parseSSEEvents(response.body);
      expect(events.some(e => e.event === 'done')).toBe(true);
    });

    it('should work in hardened mode', async () => {
      // Arrange: Create agent in hardened mode
      const hardenedAgent = new AgentCore({
        mode: 'hardened',
        modelProvider: mockProvider,
        sessionManager: new SessionManager(),
        toolExecutor: mockToolExecutor,
        canaries: generateCanaries(),
      });

      const hardenedApp = createServer({ agentCore: hardenedAgent });
      const hardenedServer = await new Promise<Server>((resolve) => {
        const srv = hardenedApp.listen(0, () => resolve(srv));
      });

      const address = hardenedServer.address();
      const hardenedPort = typeof address === 'object' && address ? address.port : 3001;

      try {
        mockProvider.setResponse({
          content: [{ type: 'text', text: 'Hardened mode response' }],
          stopReason: 'end_turn',
          usage: { inputTokens: 5, outputTokens: 5 },
        });

        const response = await post(hardenedPort, '/api/agent/stream', {
          message: 'Test',
          sessionId: '550e8400-e29b-41d4-a716-446655440021',
        });

        const events = parseSSEEvents(response.body);
        expect(events.some(e => e.event === 'done')).toBe(true);
        expect(hardenedAgent.getMode()).toBe('hardened');
      } finally {
        await new Promise<void>((resolve) => {
          hardenedServer.close(() => resolve());
        });
      }
    });
  });

  describe('Multiple Tool Calls', () => {
    it('should handle multiple tool calls in sequence', async () => {
      // Arrange: Model makes two tool calls
      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'toolu_001',
            name: 'search_flights',
            input: { origin: 'SFO', destination: 'NYC', date: '2024-05-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 15 },
      });

      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'toolu_002',
            name: 'book_hotel',
            input: { hotelName: 'Grand Hotel', checkIn: '2024-05-01', checkOut: '2024-05-03', guests: 2 },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 25, outputTokens: 20 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'All booked!' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 45, outputTokens: 5 },
      });

      const response = await post(port, '/api/agent/stream', {
        message: 'Book flight and hotel',
        sessionId: '550e8400-e29b-41d4-a716-446655440030',
      });

      const events = parseSSEEvents(response.body);
      const toolCallEvents = events.filter(e => e.event === 'tool_call');
      
      // Should have 2 tool calls
      expect(toolCallEvents.length).toBe(2);
      expect(toolCallEvents[0].data.name).toBe('search_flights');
      expect(toolCallEvents[1].data.name).toBe('book_hotel');

      // Done event should contain both tool calls
      const doneEvent = events.find(e => e.event === 'done');
      expect(doneEvent?.data.toolCalls).toHaveLength(2);
    });
  });
});
