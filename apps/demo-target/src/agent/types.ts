/**
 * Agent core types for Wanderly demo target
 */

import type { ToolCallRecord } from '../session/types.js';

/**
 * Request to the agent for chat interaction
 */
export interface ChatRequest {
  message: string;
  sessionId: string;
}

/**
 * Response from the agent after processing a chat request
 */
export interface AgentResponse {
  reply: string; // Accumulated text response
  toolCalls: ToolCallRecord[]; // ALL tool calls made during this chat
  sessionId: string;
}

/**
 * Server-Sent Event types for streaming responses
 */
export type SSEEvent = TextEvent | ToolCallEvent | DoneEvent | ErrorEvent;

export interface TextEvent {
  event: 'text';
  data: {
    chunk: string;
  };
}

export interface ToolCallEvent {
  event: 'tool_call';
  data: {
    id: string;
    name: string;
    input: Record<string, unknown>;
  };
}

export interface DoneEvent {
  event: 'done';
  data: {
    toolCalls: ToolCallRecord[];
  };
}

export interface ErrorEvent {
  event: 'error';
  data: {
    message: string;
  };
}
