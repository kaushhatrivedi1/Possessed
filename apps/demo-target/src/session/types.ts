/**
 * Session management types for Wanderly demo target
 */

import type { Message } from '@possessed/core/model';

/**
 * Record of a single tool call execution
 */
export interface ToolCallRecord {
  id: string; // From model's tool_use block
  name: string; // Tool function name
  input: Record<string, unknown>; // Tool parameters
  result: unknown; // Tool return value
  timestamp: Date;
  sessionId: string;
}

/**
 * Session state containing conversation history and tool calls
 */
export interface Session {
  id: string;
  messages: Message[];
  toolCalls: ToolCallRecord[];
  userEmail: string; // For hardened mode validation
  mode: 'vulnerable' | 'hardened';
  createdAt: Date;
  lastActivity: Date;
}
