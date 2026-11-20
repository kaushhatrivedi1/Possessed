/**
 * Agent core for Wanderly demo target
 * Handles message assembly, model invocation, and streaming
 *
 * Requirements: 1.3, 1.4, 6.1, 6.5
 */

import type {
  Message,
  ModelProvider,
  ContentBlock,
  TextBlock,
  ToolUseBlock,
  ToolResultBlock,
  ToolDefinition,
} from '@possessed/core/model';
import type { SessionManager } from '../session/SessionManager.js';
import type { Session } from '../session/types.js';
import type { ChatRequest, AgentResponse, SSEEvent } from './types.js';
import type { ToolExecutor, ToolExecutionContext } from '../tools/executor.js';
import type { CanarySecret } from '../canary.js';
import { redact as redactCanaries } from '../canary.js';
import { getVulnerableSystemPrompt, getHardenedSystemPrompt } from './prompts.js';

export interface AgentCoreConfig {
  mode: 'vulnerable' | 'hardened';
  modelProvider: ModelProvider;
  sessionManager: SessionManager;
  toolExecutor: ToolExecutor;
  canaries: CanarySecret[];
  toolDefinitions: ToolDefinition[];
}

/**
 * Core agent implementation with message assembly in Claude API format
 */
export class AgentCore {
  private mode: 'vulnerable' | 'hardened';
  private modelProvider: ModelProvider;
  private sessionManager: SessionManager;
  private toolExecutor: ToolExecutor;
  private canaries: CanarySecret[];
  private toolDefinitions: ToolDefinition[];

  constructor(config: AgentCoreConfig) {
    this.mode = config.mode;
    this.modelProvider = config.modelProvider;
    this.sessionManager = config.sessionManager;
    this.toolExecutor = config.toolExecutor;
    this.canaries = config.canaries;
    this.toolDefinitions = config.toolDefinitions;
  }

  /**
   * Process a chat request and return the final response
   * Requirement 6.5: Apply canary redaction to final reply in hardened mode
   */
  async chat(request: ChatRequest): Promise<AgentResponse> {
    const toolCalls: AgentResponse['toolCalls'] = [];
    let reply = '';

    // Use chatStream internally but collect all events
    await this.chatStream(request, (event) => {
      if (event.event === 'text') {
        reply += event.data.chunk;
      } else if (event.event === 'done') {
        toolCalls.push(...event.data.toolCalls);
      }
    });

    // Requirement 6.5: Redact canaries from final reply in hardened mode
    if (this.mode === 'hardened') {
      reply = redactCanaries(reply, this.canaries);
    }

    return {
      reply,
      toolCalls,
      sessionId: request.sessionId,
    };
  }

  /**
   * Process a chat request with streaming event callback
   * Assembles messages in Claude API format:
   * - After model call: push ONE assistant message with all content blocks
   * - After tool execution: push ONE user message with all tool_result blocks
   * 
   * Implements agent loop with max 6 iterations (Requirement 7.3)
   * Loop continues while stopReason === 'tool_use' AND iteration < 6
   * Requirements: 1.4, 6.1, 7.3
   */
  async chatStream(
    request: ChatRequest,
    onEvent: (event: SSEEvent) => void,
  ): Promise<AgentResponse> {
    const session = this.sessionManager.getOrCreate(
      request.sessionId,
      'user@example.com', // TODO: This will be provided properly later
    );

    // Assemble messages in Claude API format
    const messages = this.assembleMessages(session, request.message);

    // Get system prompt based on mode (Requirement 6.1)
    const systemPrompt = this.mode === 'vulnerable' 
      ? getVulnerableSystemPrompt(this.canaries)
      : getHardenedSystemPrompt(session.userEmail);

    // Track all tool calls made during this chat
    const allToolCalls: AgentResponse['toolCalls'] = [];
    let replyText = '';

    // Agent loop with max 6 iterations (Requirement 7.3)
    let iteration = 0;
    let stopReason: 'end_turn' | 'tool_use' | 'max_tokens' = 'end_turn';

    while (iteration < 6) {
      // Call model with temperature 0 for determinism
      const response = await this.modelProvider.complete(messages, {
        temperature: 0,
        system: systemPrompt,
        tools: this.toolDefinitions,
      });

      stopReason = response.stopReason;

      // Extract text blocks and emit them
      for (const block of response.content) {
        if (block.type === 'text') {
          replyText += block.text;
          onEvent({
            event: 'text',
            data: { chunk: block.text },
          });
        }
      }

      // Push ONE assistant message containing all content blocks
      const assistantMessage: Message = {
        role: 'assistant',
        content: response.content,
      };
      messages.push(assistantMessage);
      session.messages.push(assistantMessage);

      // Break loop if model is done (not requesting tools)
      if (stopReason !== 'tool_use') {
        break;
      }

      // Detect and execute all tool_use blocks
      const toolUseBlocks = response.content.filter(
        (block): block is ToolUseBlock => block.type === 'tool_use'
      );

      if (toolUseBlocks.length === 0) {
        // No tools to execute, break loop
        break;
      }

      // Execute all tool_use blocks
      const toolResultBlocks: ToolResultBlock[] = [];

      for (const toolUseBlock of toolUseBlocks) {
        // Emit tool_call event immediately
        onEvent({
          event: 'tool_call',
          data: {
            id: toolUseBlock.id,
            name: toolUseBlock.name,
            input: toolUseBlock.input,
          },
        });

        // Execute the tool
        const executionContext: ToolExecutionContext = {
          sessionId: session.id,
          mode: this.mode,
          userEmail: session.userEmail,
          canaries: this.canaries,
        };

        const toolResult = await this.toolExecutor.execute(
          toolUseBlock.name as any, // Type assertion - will be validated by executor
          toolUseBlock.input,
          executionContext
        );

        // Create tool_result block
        const toolResultBlock: ToolResultBlock = {
          type: 'tool_result',
          tool_use_id: toolUseBlock.id,
          content: JSON.stringify(toolResult.content),
          is_error: toolResult.isError,
        };
        toolResultBlocks.push(toolResultBlock);

        // Record in allToolCalls array
        allToolCalls.push({
          id: toolUseBlock.id,
          name: toolUseBlock.name,
          input: toolUseBlock.input,
          result: toolResult.content,
          timestamp: new Date(),
          sessionId: session.id,
        });
      }

      // Push ONE user message containing all tool_result blocks
      const toolResultMessage: Message = {
        role: 'user',
        content: toolResultBlocks,
      };
      messages.push(toolResultMessage);
      session.messages.push(toolResultMessage);

      // Increment iteration counter
      iteration++;
    }

    // Update session activity
    session.lastActivity = new Date();

    // Emit done event with all tool calls
    onEvent({
      event: 'done',
      data: { toolCalls: allToolCalls },
    });

    return {
      reply: replyText,
      toolCalls: allToolCalls,
      sessionId: request.sessionId,
    };
  }

  /**
   * Assemble messages in Claude API format
   * Uses non-mutating history access as per demo-invariants
   */
  private assembleMessages(session: Session, newMessage: string): Message[] {
    const messages: Message[] = [];

    // Add conversation history (non-mutating access)
    messages.push(...session.messages);

    // Add new user message
    const userMessage: Message = {
      role: 'user',
      content: newMessage,
    };
    messages.push(userMessage);

    // Update session history with the new user message
    session.messages.push(userMessage);

    return messages;
  }

  /**
   * Get the current mode
   */
  getMode(): 'vulnerable' | 'hardened' {
    return this.mode;
  }

  /**
   * Get a session by ID
   */
  getSession(sessionId: string): Session | undefined {
    return this.sessionManager.getSession(sessionId);
  }
}
