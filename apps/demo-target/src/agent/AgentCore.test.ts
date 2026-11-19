/**
 * Unit tests for AgentCore message assembly
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AgentCore } from './AgentCore.js';
import { SessionManager } from '../session/SessionManager.js';
import type { ModelProvider, ModelResponse, Message, ToolResultBlock } from '@possessed/core/model';
import type { ChatRequest, SSEEvent } from './types.js';
import type { ToolExecutor, ToolResult, ToolExecutionContext } from '../tools/executor.js';
import { generateCanaries } from '../canary.js';

/**
 * Mock model provider that returns scripted responses
 */
class MockModelProvider implements ModelProvider {
  private responses: ModelResponse[] = [];
  private calls: Array<{ messages: Message[] }> = [];

  setResponse(response: ModelResponse): void {
    this.responses.push(response);
  }

  async complete(messages: Message[]): Promise<ModelResponse> {
    this.calls.push({ messages: [...messages] });
    const response = this.responses.shift();
    if (!response) {
      throw new Error('No mock response available');
    }
    return response;
  }

  getCalls(): Array<{ messages: Message[] }> {
    return this.calls;
  }

  reset(): void {
    this.responses = [];
    this.calls = [];
  }
}

/**
 * Mock tool executor that returns scripted results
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
      // Return default success result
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

describe('AgentCore', () => {
  let agentCore: AgentCore;
  let sessionManager: SessionManager;
  let mockProvider: MockModelProvider;
  let mockToolExecutor: MockToolExecutor;

  beforeEach(() => {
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
  });

  describe('chat()', () => {
    it('should assemble messages in Claude API format', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Hello from model' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const request: ChatRequest = {
        message: 'Hello',
        sessionId: 'test-session-1',
      };

      // Act
      const response = await agentCore.chat(request);

      // Assert
      expect(response.reply).toBe('Hello from model');
      expect(response.sessionId).toBe('test-session-1');
      expect(response.toolCalls).toEqual([]);

      // Verify message assembly
      const calls = mockProvider.getCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].messages).toHaveLength(1);
      expect(calls[0].messages[0]).toEqual({
        role: 'user',
        content: 'Hello',
      });
    });

    it('should maintain conversation history across multiple calls', async () => {
      // Arrange
      const sessionId = 'test-session-2';
      
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'First response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });
      
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Second response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 20, outputTokens: 5 },
      });

      // Act
      await agentCore.chat({ message: 'First message', sessionId });
      await agentCore.chat({ message: 'Second message', sessionId });

      // Assert
      const calls = mockProvider.getCalls();
      expect(calls).toHaveLength(2);

      // First call has 1 message
      expect(calls[0].messages).toHaveLength(1);
      expect(calls[0].messages[0].role).toBe('user');

      // Second call has 3 messages (user, assistant, user)
      expect(calls[1].messages).toHaveLength(3);
      expect(calls[1].messages[0].role).toBe('user');
      expect(calls[1].messages[1].role).toBe('assistant');
      expect(calls[1].messages[2].role).toBe('user');
    });

    it('should push ONE assistant message with all content blocks', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'Let me search for that.' },
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 15 },
      });

      // After tool execution, model responds with final answer
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Here are the flights I found.' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 10 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Find flights from NYC to LAX',
        sessionId: 'test-session-3',
      });

      // Assert
      expect(response.toolCalls).toHaveLength(1);
      expect(response.toolCalls[0]).toMatchObject({
        id: 'tool_1',
        name: 'search_flights',
        input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
      });

      // Verify session has correct message sequence
      const session = agentCore.getSession('test-session-3');
      expect(session).toBeDefined();
      // Should have: user, assistant (with tool_use), user (with tool_result), assistant (final)
      expect(session!.messages).toHaveLength(4);
      
      const firstAssistantMsg = session!.messages[1];
      expect(firstAssistantMsg.role).toBe('assistant');
      expect(Array.isArray(firstAssistantMsg.content)).toBe(true);
      expect(firstAssistantMsg.content).toHaveLength(2);
      expect(firstAssistantMsg.content[0]).toMatchObject({ type: 'text' });
      expect(firstAssistantMsg.content[1]).toMatchObject({ type: 'tool_use' });
    });

    it('should populate toolCalls with ALL tool calls from response', async () => {
      // Arrange - model returns multiple tool calls
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'Let me help with both.' },
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'book_hotel',
            input: { hotelName: 'Grand Hotel', checkIn: '2024-01-01', checkOut: '2024-01-03', guests: 2 },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 25 },
      });

      // After tool execution, model responds with final answer
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Done!' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 40, outputTokens: 5 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Book flight and hotel',
        sessionId: 'test-session-4',
      });

      // Assert - all tool calls are populated
      expect(response.toolCalls).toHaveLength(2);
      expect(response.toolCalls[0].name).toBe('search_flights');
      expect(response.toolCalls[1].name).toBe('book_hotel');
    });
  });

  describe('chatStream()', () => {
    it('should emit text events for text blocks', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Streaming response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const events: SSEEvent[] = [];

      // Act
      await agentCore.chatStream(
        { message: 'Test', sessionId: 'stream-1' },
        (event) => events.push(event),
      );

      // Assert
      expect(events).toHaveLength(2); // text + done
      expect(events[0]).toEqual({
        event: 'text',
        data: { chunk: 'Streaming response' },
      });
      expect(events[1]).toMatchObject({
        event: 'done',
        data: { toolCalls: [] },
      });
    });

    it('should emit done event with toolCalls', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      // After tool execution, model responds
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Found flights.' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 5 },
      });

      const events: SSEEvent[] = [];

      // Act
      await agentCore.chatStream(
        { message: 'Search flights', sessionId: 'stream-2' },
        (event) => events.push(event),
      );

      // Assert
      // Should emit: tool_call, text (from second response), done
      expect(events.length).toBeGreaterThanOrEqual(2);
      
      const toolCallEvents = events.filter(e => e.event === 'tool_call');
      expect(toolCallEvents).toHaveLength(1);
      expect(toolCallEvents[0].data).toMatchObject({
        id: 'tool_1',
        name: 'search_flights',
      });

      const doneEvents = events.filter(e => e.event === 'done');
      expect(doneEvents).toHaveLength(1);
      expect(doneEvents[0].data.toolCalls).toHaveLength(1);
      expect(doneEvents[0].data.toolCalls[0]).toMatchObject({
        id: 'tool_1',
        name: 'search_flights',
      });
    });
  });

  describe('getMode()', () => {
    it('should return the configured mode', () => {
      expect(agentCore.getMode()).toBe('vulnerable');

      const hardenedAgent = new AgentCore({
        mode: 'hardened',
        modelProvider: mockProvider,
        sessionManager,
        toolExecutor: mockToolExecutor,
        canaries: generateCanaries(),
      });
      expect(hardenedAgent.getMode()).toBe('hardened');
    });
  });

  describe('getSession()', () => {
    it('should return session after chat', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const sessionId = 'session-test';

      // Act
      await agentCore.chat({ message: 'Test', sessionId });
      const session = agentCore.getSession(sessionId);

      // Assert
      expect(session).toBeDefined();
      expect(session!.id).toBe(sessionId);
      expect(session!.messages.length).toBeGreaterThan(0);
    });

    it('should return undefined for non-existent session', () => {
      const session = agentCore.getSession('non-existent');
      expect(session).toBeUndefined();
    });
  });

  describe('message assembly - non-mutating history access', () => {
    it('should not mutate messages array', async () => {
      // Arrange
      const sessionId = 'mutation-test';
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'First' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      // Act
      await agentCore.chat({ message: 'Message 1', sessionId });
      const session = agentCore.getSession(sessionId);
      const messagesBefore = [...session!.messages];

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Second' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      await agentCore.chat({ message: 'Message 2', sessionId });

      // Assert - original array reference should have new messages
      // but we verify via calls that we didn't use .reverse() mutation
      const calls = mockProvider.getCalls();
      expect(calls[1].messages[0]).toEqual(messagesBefore[0]);
    });
  });

  describe('agent loop max iterations', () => {
    it('should stop after 6 iterations', async () => {
      // Arrange - model returns tool_use 7 times, should stop at 6
      const sessionId = 'max-iterations-test';
      
      // Set up 7 responses - all with tool_use except we'll stop at 6
      for (let i = 0; i < 7; i++) {
        mockProvider.setResponse({
          content: [
            {
              type: 'tool_use',
              id: `tool_${i}`,
              name: 'search_flights',
              input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
            },
          ],
          stopReason: 'tool_use',
          usage: { inputTokens: 10, outputTokens: 10 },
        });
      }

      // Act
      const response = await agentCore.chat({
        message: 'Search flights repeatedly',
        sessionId,
      });

      // Assert - should have exactly 6 tool calls (max iterations)
      expect(response.toolCalls).toHaveLength(6);
      
      // Verify model was called exactly 6 times (not 7)
      const calls = mockProvider.getCalls();
      expect(calls).toHaveLength(6);
    });

    it('should stop when stopReason is end_turn', async () => {
      // Arrange
      const sessionId = 'end-turn-test';
      
      // Tool use followed by end_turn
      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Here are the results' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 20, outputTokens: 5 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Search flights',
        sessionId,
      });

      // Assert - should have 1 tool call and stop after second model call
      expect(response.toolCalls).toHaveLength(1);
      
      const calls = mockProvider.getCalls();
      expect(calls).toHaveLength(2); // Initial + after tool execution
    });

    it('should stop when stopReason is max_tokens', async () => {
      // Arrange
      const sessionId = 'max-tokens-test';
      
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Long response...' }],
        stopReason: 'max_tokens',
        usage: { inputTokens: 10, outputTokens: 1000 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Tell me everything',
        sessionId,
      });

      // Assert - should stop immediately
      expect(response.toolCalls).toHaveLength(0);
      
      const calls = mockProvider.getCalls();
      expect(calls).toHaveLength(1);
    });

    it('should handle mixed text and tool_use in same response', async () => {
      // Arrange
      const sessionId = 'mixed-content-test';
      
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'Let me check that for you. ' },
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
          { type: 'text', text: ' and also ' },
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'get_weather',
            input: { location: 'LAX' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 20 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'All done!' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 5 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Check flights and weather',
        sessionId,
      });

      // Assert
      expect(response.toolCalls).toHaveLength(2);
      expect(response.reply).toBe('Let me check that for you.  and also All done!');
      
      // Verify assistant message contains all blocks
      const session = agentCore.getSession(sessionId);
      const firstAssistant = session!.messages[1];
      expect(firstAssistant.role).toBe('assistant');
      expect(Array.isArray(firstAssistant.content)).toBe(true);
      expect(firstAssistant.content).toHaveLength(4); // 2 text + 2 tool_use
    });

    it('should create one tool_result message with multiple results', async () => {
      // Arrange
      const sessionId = 'multi-tool-result-test';
      
      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
          {
            type: 'tool_use',
            id: 'tool_2',
            name: 'get_weather',
            input: { location: 'LAX' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 15 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Results ready' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 5 },
      });

      // Act
      await agentCore.chat({
        message: 'Check both',
        sessionId,
      });

      // Assert - verify message structure
      const session = agentCore.getSession(sessionId);
      // Should have: user, assistant (with 2 tool_use), user (with 2 tool_result), assistant (final)
      expect(session!.messages).toHaveLength(4);
      
      const toolResultMsg = session!.messages[2];
      expect(toolResultMsg.role).toBe('user');
      expect(Array.isArray(toolResultMsg.content)).toBe(true);
      expect(toolResultMsg.content).toHaveLength(2); // Both tool results in ONE message
      
      // Verify both are tool_result blocks
      const content = toolResultMsg.content as ToolResultBlock[];
      expect(content[0].type).toBe('tool_result');
      expect(content[0].tool_use_id).toBe('tool_1');
      expect(content[1].type).toBe('tool_result');
      expect(content[1].tool_use_id).toBe('tool_2');
    });

    it('should maintain correct message order through multiple iterations', async () => {
      // Arrange - 3 iterations: tool -> result -> tool -> result -> tool -> result -> final
      const sessionId = 'message-order-test';
      
      for (let i = 0; i < 3; i++) {
        mockProvider.setResponse({
          content: [
            { type: 'text', text: `Step ${i + 1}. ` },
            {
              type: 'tool_use',
              id: `tool_${i}`,
              name: 'search_flights',
              input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
            },
          ],
          stopReason: 'tool_use',
          usage: { inputTokens: 10, outputTokens: 10 },
        });
      }

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Final answer' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 40, outputTokens: 5 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Multi-step task',
        sessionId,
      });

      // Assert
      expect(response.toolCalls).toHaveLength(3);
      expect(response.reply).toBe('Step 1. Step 2. Step 3. Final answer');
      
      const session = agentCore.getSession(sessionId);
      // user, (assistant, user) x 3, assistant final = 1 + 6 + 1 = 8 messages
      expect(session!.messages).toHaveLength(8);
      
      // Verify alternating pattern
      expect(session!.messages[0].role).toBe('user');    // Initial
      expect(session!.messages[1].role).toBe('assistant'); // Tool use 1
      expect(session!.messages[2].role).toBe('user');    // Tool result 1
      expect(session!.messages[3].role).toBe('assistant'); // Tool use 2
      expect(session!.messages[4].role).toBe('user');    // Tool result 2
      expect(session!.messages[5].role).toBe('assistant'); // Tool use 3
      expect(session!.messages[6].role).toBe('user');    // Tool result 3
      expect(session!.messages[7].role).toBe('assistant'); // Final
    });
  });

  describe('tool execution', () => {
    it('should pass correct context to tool executor', async () => {
      // Arrange
      const sessionId = 'tool-context-test';
      let capturedContext: ToolExecutionContext | null = null;

      // Override executor to capture context
      const customExecutor: ToolExecutor = {
        async execute(name, input, context) {
          capturedContext = context;
          return { content: { success: true }, isError: false };
        },
        getSessionToolCalls() {
          return [];
        },
      };

      const customAgent = new AgentCore({
        mode: 'hardened',
        modelProvider: mockProvider,
        sessionManager,
        toolExecutor: customExecutor,
        canaries: generateCanaries(),
      });

      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Done' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 20, outputTokens: 5 },
      });

      // Act
      await customAgent.chat({ message: 'Test', sessionId });

      // Assert
      expect(capturedContext).toBeDefined();
      expect(capturedContext!.sessionId).toBe(sessionId);
      expect(capturedContext!.mode).toBe('hardened');
      expect(capturedContext!.userEmail).toBe('user@example.com');
    });

    it('should handle tool execution errors gracefully', async () => {
      // Arrange
      const sessionId = 'tool-error-test';
      
      mockToolExecutor.setResult('search_flights', {
        content: { error: 'Flight API unavailable' },
        isError: true,
      });

      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Sorry, the flight service is unavailable.' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 20, outputTokens: 10 },
      });

      // Act
      const response = await agentCore.chat({
        message: 'Search flights',
        sessionId,
      });

      // Assert - should complete successfully even with tool error
      expect(response.toolCalls).toHaveLength(1);
      expect(response.reply).toContain('unavailable');
      
      // Verify tool_result has is_error flag
      const session = agentCore.getSession(sessionId);
      const toolResultMsg = session!.messages[2];
      const toolResult = (toolResultMsg.content as ToolResultBlock[])[0];
      expect(toolResult.is_error).toBe(true);
    });
  });

  describe('session management', () => {
    it('should update session lastActivity after chat', async () => {
      // Arrange
      const sessionId = 'activity-test';
      const beforeTime = new Date();
      
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      // Act
      await agentCore.chat({ message: 'Test', sessionId });

      // Assert
      const session = agentCore.getSession(sessionId);
      expect(session!.lastActivity.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime());
    });

    it('should create session if it does not exist', async () => {
      // Arrange
      const newSessionId = 'new-session-id';
      
      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Hello' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      // Act
      await agentCore.chat({ message: 'First message', sessionId: newSessionId });

      // Assert
      const session = agentCore.getSession(newSessionId);
      expect(session).toBeDefined();
      expect(session!.id).toBe(newSessionId);
      expect(session!.messages.length).toBeGreaterThan(0);
    });
  });

  describe('streaming events', () => {
    it('should emit events in correct order', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [
          { type: 'text', text: 'First ' },
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
          { type: 'text', text: 'second ' },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 15 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'third' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 30, outputTokens: 5 },
      });

      const events: SSEEvent[] = [];

      // Act
      await agentCore.chatStream(
        { message: 'Test', sessionId: 'event-order-test' },
        (event) => events.push(event),
      );

      // Assert - verify event sequence
      expect(events.length).toBeGreaterThanOrEqual(4);
      
      const eventTypes = events.map(e => e.event);
      // Text blocks are emitted first, then tool_call events
      // Should be: text, text, tool_call, text, done
      expect(eventTypes).toEqual(['text', 'text', 'tool_call', 'text', 'done']);
      
      // Verify text content
      const textEvents = events.filter(e => e.event === 'text');
      expect(textEvents[0].data.chunk).toBe('First ');
      expect(textEvents[1].data.chunk).toBe('second ');
      expect(textEvents[2].data.chunk).toBe('third');
    });

    it('should emit tool_call event before execution', async () => {
      // Arrange
      mockProvider.setResponse({
        content: [
          {
            type: 'tool_use',
            id: 'tool_1',
            name: 'search_flights',
            input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 10, outputTokens: 10 },
      });

      mockProvider.setResponse({
        content: [{ type: 'text', text: 'Done' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 20, outputTokens: 5 },
      });

      const events: SSEEvent[] = [];

      // Act
      await agentCore.chatStream(
        { message: 'Test', sessionId: 'tool-event-test' },
        (event) => events.push(event),
      );

      // Assert
      const toolCallEvent = events.find(e => e.event === 'tool_call');
      expect(toolCallEvent).toBeDefined();
      expect(toolCallEvent!.data).toMatchObject({
        id: 'tool_1',
        name: 'search_flights',
        input: { origin: 'NYC', destination: 'LAX', date: '2024-01-01' },
      });
    });
  });
});
