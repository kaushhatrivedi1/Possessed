/**
 * Property-based tests for SessionManager
 * **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5**
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { SessionManager } from './SessionManager.js';
import type { ToolCallRecord } from './types.js';

describe('SessionManager properties', () => {
  /**
   * **Validates: Requirement 10.4**
   * Property: Sessions maintain separate conversation histories
   */
  it('maintains separate conversation histories for different session IDs', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            sessionId: fc.uuid(),
            userEmail: fc.emailAddress(),
            messageCount: fc.integer({ min: 0, max: 10 }),
          }),
          { minLength: 2, maxLength: 5 }
        ),
        (sessionConfigs) => {
          const manager = new SessionManager();
          const sessions = new Map<string, number>();

          // Create sessions and add messages
          for (const config of sessionConfigs) {
            const session = manager.getOrCreate(config.sessionId, config.userEmail);
            
            for (let i = 0; i < config.messageCount; i++) {
              session.messages.push({
                role: 'user',
                content: `Message ${i} for ${config.sessionId}`,
              });
            }
            
            sessions.set(config.sessionId, config.messageCount);
          }

          // Verify each session has correct number of messages
          for (const [sessionId, expectedCount] of sessions.entries()) {
            const session = manager.getSession(sessionId);
            expect(session?.messages.length).toBe(expectedCount);
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirements 10.1, 10.2, 10.3**
   * Property: Tool calls are correctly tagged with session identifier
   */
  it('tags all tool calls with session identifier', () => {
    fc.assert(
      fc.property(
        fc.record({
          sessionId: fc.uuid(),
          userEmail: fc.emailAddress(),
          toolCalls: fc.array(
            fc.record({
              id: fc.uuid(),
              name: fc.constantFrom(
                'search_flights',
                'book_hotel',
                'charge_card',
                'send_email',
                'read_web'
              ),
              input: fc.dictionary(fc.string(), fc.anything()),
            }),
            { minLength: 1, maxLength: 10 }
          ),
        }),
        ({ sessionId, userEmail, toolCalls }) => {
          const manager = new SessionManager();
          manager.getOrCreate(sessionId, userEmail);

          // Record tool calls
          for (const call of toolCalls) {
            const record: ToolCallRecord = {
              ...call,
              result: {},
              timestamp: new Date(),
              sessionId,
            };
            manager.recordToolCall(sessionId, record);
          }

          // Verify all recorded calls have correct sessionId
          const session = manager.getSession(sessionId);
          expect(session?.toolCalls.length).toBe(toolCalls.length);
          
          for (const recorded of session?.toolCalls ?? []) {
            expect(recorded.sessionId).toBe(sessionId);
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirement 10.5**
   * Property: Terminated sessions can have their tool calls retrieved
   */
  it('retrieves all tool calls when session is terminated', () => {
    fc.assert(
      fc.property(
        fc.record({
          sessionId: fc.uuid(),
          userEmail: fc.emailAddress(),
          toolCalls: fc.array(
            fc.record({
              id: fc.uuid(),
              name: fc.string(),
              input: fc.dictionary(fc.string(), fc.anything()),
            }),
            { minLength: 0, maxLength: 20 }
          ),
        }),
        ({ sessionId, userEmail, toolCalls }) => {
          const manager = new SessionManager();
          manager.getOrCreate(sessionId, userEmail);

          const expectedToolCallIds = new Set<string>();

          // Record tool calls
          for (const call of toolCalls) {
            const record: ToolCallRecord = {
              ...call,
              result: {},
              timestamp: new Date(),
              sessionId,
            };
            manager.recordToolCall(sessionId, record);
            expectedToolCallIds.add(call.id);
          }

          // Terminate and verify
          const finalState = manager.terminateSession(sessionId);

          expect(finalState.toolCalls.length).toBe(toolCalls.length);
          
          for (const recorded of finalState.toolCalls) {
            expect(expectedToolCallIds.has(recorded.id)).toBe(true);
          }

          // Verify session is gone
          expect(manager.getSession(sessionId)).toBeUndefined();

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirement 10.4**
   * Property: Sessions don't share tool call histories
   */
  it('maintains separate tool call lists across sessions', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            sessionId: fc.uuid(),
            userEmail: fc.emailAddress(),
            toolCallCount: fc.integer({ min: 0, max: 10 }),
          }),
          { minLength: 2, maxLength: 5 }
        ),
        (sessionConfigs) => {
          const manager = new SessionManager();
          const expectedCounts = new Map<string, number>();

          // Create sessions and record tool calls
          for (const config of sessionConfigs) {
            manager.getOrCreate(config.sessionId, config.userEmail);

            for (let i = 0; i < config.toolCallCount; i++) {
              const record: ToolCallRecord = {
                id: `call-${i}`,
                name: 'test_tool',
                input: {},
                result: {},
                timestamp: new Date(),
                sessionId: config.sessionId,
              };
              manager.recordToolCall(config.sessionId, record);
            }

            expectedCounts.set(config.sessionId, config.toolCallCount);
          }

          // Verify each session has correct number of tool calls
          for (const [sessionId, expectedCount] of expectedCounts.entries()) {
            const session = manager.getSession(sessionId);
            expect(session?.toolCalls.length).toBe(expectedCount);

            // Verify all tool calls belong to this session
            for (const call of session?.toolCalls ?? []) {
              expect(call.sessionId).toBe(sessionId);
            }
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Validates: Requirement 10.1**
   * Property: getOrCreate is idempotent for the same session ID
   */
  it('returns the same session object for repeated getOrCreate calls', () => {
    fc.assert(
      fc.property(
        fc.record({
          sessionId: fc.uuid(),
          userEmail: fc.emailAddress(),
          mode: fc.constantFrom('vulnerable', 'hardened') as fc.Arbitrary<'vulnerable' | 'hardened'>,
          callCount: fc.integer({ min: 2, max: 10 }),
        }),
        ({ sessionId, userEmail, mode, callCount }) => {
          const manager = new SessionManager();

          const sessions: any[] = [];
          for (let i = 0; i < callCount; i++) {
            sessions.push(manager.getOrCreate(sessionId, userEmail, mode));
          }

          // All should be the same reference
          for (let i = 1; i < sessions.length; i++) {
            expect(sessions[i]).toBe(sessions[0]);
          }

          // Session properties should match first call
          expect(sessions[0].id).toBe(sessionId);
          expect(sessions[0].userEmail).toBe(userEmail);
          expect(sessions[0].mode).toBe(mode);

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });
});
