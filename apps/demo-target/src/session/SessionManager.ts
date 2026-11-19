/**
 * Session manager for maintaining conversation histories and tool call records
 */

import type { Session, ToolCallRecord } from './types.js';

/**
 * Manages sessions with conversation history isolation
 */
export class SessionManager {
  private sessions = new Map<string, Session>();

  /**
   * Get an existing session or create a new one
   * @param sessionId - Unique session identifier
   * @param userEmail - Email of authenticated user
   * @param mode - Operating mode (vulnerable or hardened)
   * @returns Session object
   */
  getOrCreate(
    sessionId: string,
    userEmail: string,
    mode: 'vulnerable' | 'hardened' = 'vulnerable'
  ): Session {
    const existing = this.sessions.get(sessionId);
    if (existing) {
      existing.lastActivity = new Date();
      return existing;
    }

    const session: Session = {
      id: sessionId,
      messages: [],
      toolCalls: [],
      userEmail,
      mode,
      createdAt: new Date(),
      lastActivity: new Date(),
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  /**
   * Record a tool call for a session
   * @param sessionId - Session identifier
   * @param call - Tool call record to add
   */
  recordToolCall(sessionId: string, call: ToolCallRecord): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    session.toolCalls.push(call);
    session.lastActivity = new Date();
  }

  /**
   * Get a session by ID
   * @param sessionId - Session identifier
   * @returns Session if found, undefined otherwise
   */
  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Terminate a session and return its final state
   * @param sessionId - Session identifier
   * @returns Final session state
   */
  terminateSession(sessionId: string): Session {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    this.sessions.delete(sessionId);
    return session;
  }
}
