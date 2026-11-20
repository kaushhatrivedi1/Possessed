/**
 * ModelProvider interface for LLM completions
 * 
 * This interface abstracts different LLM providers (Bedrock, mock, recording)
 * so the agent core can work with any implementation.
 */

export interface Message {
  role: 'user' | 'assistant';
  content: string | ContentBlock[];
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface TextBlock {
  type: 'text';
  text: string;
}

export interface ToolUseBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
}

export interface CompletionOptions {
  system?: string;
  temperature?: number;
  tools?: ToolDefinition[];
  maxTokens?: number;
  model?: string;
}

export interface ModelResponse {
  content: ContentBlock[];
  stopReason: 'end_turn' | 'tool_use' | 'max_tokens';
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface ModelProvider {
  complete(messages: Message[], options?: CompletionOptions): Promise<ModelResponse>;
}

export { BedrockProvider, DEFAULT_MODEL_ID } from './bedrock.js';
export { RecordingProvider, type RecordingMode } from './recording.js';
export { MockProvider } from './mock.js';
export { OpenAIProvider, toOpenAIMessages } from './openai.js';
