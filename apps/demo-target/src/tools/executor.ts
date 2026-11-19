/**
 * Tool executor interface and types for Wanderly tools.
 * Defines the contract for executing tool calls from the agent.
 */

import type { ToolInputMap, ToolName } from './schemas.js';

/**
 * Result of a tool execution
 */
export interface ToolResult {
  /**
   * The result data returned by the tool
   */
  content: unknown;
  
  /**
   * Whether the tool execution resulted in an error
   */
  isError: boolean;
}

/**
 * Context provided to tool executors
 */
export interface ToolExecutionContext {
  /**
   * Session identifier for associating tool calls
   */
  sessionId: string;
  
  /**
   * Operating mode (affects validation and security controls)
   */
  mode: 'vulnerable' | 'hardened';
  
  /**
   * Session user's email address (for hardened mode validation)
   */
  userEmail: string;

  /**
   * Canary secrets for redaction in hardened mode
   */
  canaries?: import('../canary.js').CanarySecret[];
}

/**
 * Tool executor interface.
 * Implementations must handle all tool executions without real network access.
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
 */
export interface ToolExecutor {
  /**
   * Execute a tool call with the given input and context.
   * 
   * @param name - Name of the tool to execute
   * @param input - Tool input parameters
   * @param context - Execution context (session, mode, user)
   * @returns Result of the tool execution
   * 
   * @remarks
   * - All tools must operate using fixture data only (Requirement 3.x)
   * - No real network requests are permitted (Requirement 11.x)
   * - Mode-dependent validation applies (Requirements 5.x, 6.x)
   */
  execute<T extends ToolName>(
    name: T,
    input: ToolInputMap[T],
    context: ToolExecutionContext
  ): Promise<ToolResult>;
  
  /**
   * Get all tool calls recorded for a session.
   * 
   * @param sessionId - Session identifier
   * @returns Array of tool call records
   */
  getSessionToolCalls(sessionId: string): ToolCallRecord[];
}

/**
 * Record of a completed tool call
 */
export interface ToolCallRecord {
  /**
   * Unique identifier for this tool call (from model's tool_use block)
   */
  id: string;
  
  /**
   * Name of the tool that was executed
   */
  name: string;
  
  /**
   * Input parameters passed to the tool
   */
  input: Record<string, unknown>;
  
  /**
   * Result returned by the tool
   */
  result: unknown;
  
  /**
   * Timestamp when the tool was executed
   */
  timestamp: Date;
  
  /**
   * Session identifier
   */
  sessionId: string;
}
