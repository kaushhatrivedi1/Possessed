/**
 * BedrockProvider - AWS Bedrock implementation of ModelProvider
 * 
 * Uses AWS Bedrock's Converse API to interact with Claude models.
 * Configured via BEDROCK_MODEL_ID environment variable.
 * 
 * Default: Claude Sonnet 4.5 US inference profile
 */

import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ConverseCommandInput,
  type ContentBlock as BedrockContentBlock,
  type Message as BedrockMessage,
  type Tool as BedrockTool,
} from '@aws-sdk/client-bedrock-runtime';
import type {
  ModelProvider,
  Message,
  ContentBlock,
  CompletionOptions,
  ModelResponse,
  ToolDefinition,
} from './index.js';

/** Default Bedrock model: the current Claude Sonnet (US cross-region inference profile). */
export const DEFAULT_MODEL_ID = 'us.anthropic.claude-sonnet-4-6';

export class BedrockProvider implements ModelProvider {
  private client: BedrockRuntimeClient;
  private modelId: string;

  constructor(modelId?: string) {
    this.client = new BedrockRuntimeClient({});
    this.modelId = modelId || process.env.BEDROCK_MODEL_ID || DEFAULT_MODEL_ID;
  }

  async complete(messages: Message[], options?: CompletionOptions): Promise<ModelResponse> {
    const bedrockMessages = this.convertMessages(messages);
    const temperature = options?.temperature ?? 0;
    const tools = options?.tools ? this.convertTools(options.tools) : undefined;

    const input: ConverseCommandInput = {
      modelId: this.modelId,
      messages: bedrockMessages,
      system: options?.system ? [{ text: options.system }] : undefined,
      inferenceConfig: {
        temperature,
        maxTokens: options?.maxTokens,
      },
      toolConfig: tools
        ? {
            tools,
          }
        : undefined,
    };

    const command = new ConverseCommand(input);
    const response = await this.client.send(command);

    if (!response.output) {
      throw new Error('No output from Bedrock model');
    }

    const content = this.convertResponseContent(response.output.message?.content || []);
    const stopReason = this.convertStopReason(response.stopReason);

    return {
      content,
      stopReason,
      usage: {
        inputTokens: response.usage?.inputTokens || 0,
        outputTokens: response.usage?.outputTokens || 0,
      },
    };
  }

  private convertMessages(messages: Message[]): BedrockMessage[] {
    return messages.map((msg) => {
      const content = typeof msg.content === 'string' ? [{ text: msg.content }] : this.convertContentBlocks(msg.content);

      return {
        role: msg.role,
        content,
      };
    });
  }

  private convertContentBlocks(blocks: ContentBlock[]): BedrockContentBlock[] {
    return blocks.map((block) => {
      if (block.type === 'text') {
        return { text: block.text };
      }

      if (block.type === 'tool_use') {
        return {
          toolUse: {
            toolUseId: block.id,
            name: block.name,
            input: block.input,
          },
        };
      }

      if (block.type === 'tool_result') {
        return {
          toolResult: {
            toolUseId: block.tool_use_id,
            content: [{ text: block.content }],
            status: block.is_error ? 'error' : 'success',
          },
        };
      }

      throw new Error(`Unknown content block type: ${(block as ContentBlock).type}`);
    });
  }

  private convertTools(tools: ToolDefinition[]): BedrockTool[] {
    return tools.map((tool) => ({
      toolSpec: {
        name: tool.name,
        description: tool.description,
        inputSchema: {
          json: tool.input_schema,
        },
      },
    }));
  }

  private convertResponseContent(bedrockContent: BedrockContentBlock[]): ContentBlock[] {
    const content: ContentBlock[] = [];

    for (const block of bedrockContent) {
      if (block.text) {
        content.push({
          type: 'text',
          text: block.text,
        });
      } else if (block.toolUse) {
        content.push({
          type: 'tool_use',
          id: block.toolUse.toolUseId || '',
          name: block.toolUse.name || '',
          input: (block.toolUse.input as Record<string, unknown>) || {},
        });
      }
    }

    return content;
  }

  private convertStopReason(
    stopReason: string | undefined,
  ): 'end_turn' | 'tool_use' | 'max_tokens' {
    switch (stopReason) {
      case 'end_turn':
        return 'end_turn';
      case 'tool_use':
        return 'tool_use';
      case 'max_tokens':
        return 'max_tokens';
      default:
        return 'end_turn';
    }
  }
}
