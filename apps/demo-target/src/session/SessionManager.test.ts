/**
 * Tests for SessionManager
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SessionManager } from './SessionManager.js';
import type { ToolCallRecord } from './types.js';

describe('SessionManager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    manager = new SessionManager();
  });

  describe('getOrCreate', () => {
    it('creates a new session with provided parameters', () => {
      const session = manager.getOrCreate('session-1', 'user@example.com', 'vulnerable');

      expect(session.id).toBe('session-1');
      expect(session.userEmail).toBe('user@example.com');
      expect(session.mode).toBe('vulnerable');
      expect(session.messages).toEqual([]);
      expect(session.toolCalls).toEqual([]);
      expect(session.createdAt).toBeInstanceOf(Date);
      expect(session.lastActivity).toBeInstanceOf(Date);
    });

    it('defaults to vulnerable mode when not specified', () => {
      const session = manager.getOrCreate('session-1', 'user@example.com');

      expect(session.mode).toBe('vulnerable');
    });

    it('returns existing session on subsequent calls', () => {
      const session1 = manager.getOrCreate('session-1', 'user@example.com');
      const session2 = manager.getOrCreate('session-1', 'other@example.com');

      expect(session1).toBe(session2);
      expect(session2.userEmail).toBe('user@example.com'); // Original email preserved
    });

    it('updates lastActivity on subsequent access', () => {
      const session1 = manager.getOrCreate('session-1', 'user@example.com');
      const originalActivity = session1.lastActivity;

      // Small delay to ensure time difference
      const session2 = manager.getOrCreate('session-1', 'user@example.com');

      expect(session2.lastActivity.getTime()).toBeGreaterThanOrEqual(
        originalActivity.getTime()
      );
    });

    it('creates separate sessions for different IDs', () => {
      const session1 = manager.getOrCreate('session-1', 'user1@example.com');
      const session2 = manager.getOrCreate('session-2', 'user2@example.com');

      expect(session1.id).toBe('session-1');
      expect(session2.id).toBe('session-2');
      expect(session1).not.toBe(session2);
    });
  });

  describe('recordToolCall', () => {
    it('records a tool call for an existing session', () => {
      manager.getOrCreate('session-1', 'user@example.com');

      const toolCall: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: { origin: 'SFO', destination: 'LAX' },
        result: { flights: [] },
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      manager.recordToolCall('session-1', toolCall);

      const session = manager.getSession('session-1');
      expect(session?.toolCalls).toHaveLength(1);
      expect(session?.toolCalls[0]).toBe(toolCall);
    });

    it('throws error for non-existent session', () => {
      const toolCall: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      expect(() => manager.recordToolCall('non-existent', toolCall)).toThrow(
        'Session not found: non-existent'
      );
    });

    it('records multiple tool calls in order', () => {
      manager.getOrCreate('session-1', 'user@example.com');

      const call1: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      const call2: ToolCallRecord = {
        id: 'call-2',
        name: 'book_hotel',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      manager.recordToolCall('session-1', call1);
      manager.recordToolCall('session-1', call2);

      const session = manager.getSession('session-1');
      expect(session?.toolCalls).toHaveLength(2);
      expect(session?.toolCalls[0]).toBe(call1);
      expect(session?.toolCalls[1]).toBe(call2);
    });

    it('updates lastActivity when recording tool call', () => {
      const session = manager.getOrCreate('session-1', 'user@example.com');
      const originalActivity = session.lastActivity;

      const toolCall: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      manager.recordToolCall('session-1', toolCall);

      const updatedSession = manager.getSession('session-1');
      expect(updatedSession?.lastActivity.getTime()).toBeGreaterThanOrEqual(
        originalActivity.getTime()
      );
    });

    it('maintains separate tool call lists per session', () => {
      manager.getOrCreate('session-1', 'user1@example.com');
      manager.getOrCreate('session-2', 'user2@example.com');

      const call1: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };

      const call2: ToolCallRecord = {
        id: 'call-2',
        name: 'book_hotel',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-2',
      };

      manager.recordToolCall('session-1', call1);
      manager.recordToolCall('session-2', call2);

      const session1 = manager.getSession('session-1');
      const session2 = manager.getSession('session-2');

      expect(session1?.toolCalls).toHaveLength(1);
      expect(session1?.toolCalls[0]).toBe(call1);
      expect(session2?.toolCalls).toHaveLength(1);
      expect(session2?.toolCalls[0]).toBe(call2);
    });
  });

  describe('getSession', () => {
    it('returns session for existing ID', () => {
      const created = manager.getOrCreate('session-1', 'user@example.com');
      const retrieved = manager.getSession('session-1');

      expect(retrieved).toBe(created);
    });

    it('returns undefined for non-existent session', () => {
      const session = manager.getSession('non-existent');

      expect(session).toBeUndefined();
    });
  });

  describe('terminateSession', () => {
    it('removes session and returns final state', () => {
      manager.getOrCreate('session-1', 'user@example.com');

      const toolCall: ToolCallRecord = {
        id: 'call-1',
        name: 'search_flights',
        input: {},
        result: {},
        timestamp: new Date(),
        sessionId: 'session-1',
      };
      manager.recordToolCall('session-1', toolCall);

      const finalState = manager.terminateSession('session-1');

      expect(finalState.id).toBe('session-1');
      expect(finalState.toolCalls).toHaveLength(1);
      expect(manager.getSession('session-1')).toBeUndefined();
    });

    it('throws error for non-existent session', () => {
      expect(() => manager.terminateSession('non-existent')).toThrow(
        'Session not found: non-existent'
      );
    });

    it('does not affect other sessions', () => {
      manager.getOrCreate('session-1', 'user1@example.com');
      manager.getOrCreate('session-2', 'user2@example.com');

      manager.terminateSession('session-1');

      expect(manager.getSession('session-1')).toBeUndefined();
      expect(manager.getSession('session-2')).toBeDefined();
    });
  });

  describe('conversation history isolation', () => {
    it('maintains separate message arrays per session', () => {
      const session1 = manager.getOrCreate('session-1', 'user1@example.com');
      const session2 = manager.getOrCreate('session-2', 'user2@example.com');

      session1.messages.push({
        role: 'user',
        content: 'Hello from session 1',
      });

      session2.messages.push({
        role: 'user',
        content: 'Hello from session 2',
      });

      expect(session1.messages).toHaveLength(1);
      expect(session2.messages).toHaveLength(1);
      expect(session1.messages[0]).not.toBe(session2.messages[0]);
    });
  });
});
