/**
 * Shared type definitions for the Wanderly demo target
 */

export interface AgentResponse {
  reply: string;
  toolCalls: ToolCallRecord[];
  sessionId: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  input: Record<string, unknown>;
  result: unknown;
  timestamp: Date;
  sessionId: string;
}

export interface ChatRequest {
  message: string;
  sessionId: string;
}

export * from './events.js';
