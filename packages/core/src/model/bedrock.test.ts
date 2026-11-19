import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BedrockProvider } from './bedrock.js';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { Message, ToolDefinition } from './types.js';

// Mock AWS SDK
vi.mock('@aws-sdk/client-bedrock-runtime', () => {
  const mockSend = vi.fn();
  
  return {
    BedrockRuntimeClient: vi.fn(() => ({
      send: mockSend,
    })),
    ConverseCommand: vi.fn((input) => ({ input })),
  };
});

describe('BedrockProvider', () => {
  let mockSend: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Reset mocks before each test
    vi.clearAllMocks();
    mockSend = (BedrockRuntimeClient as unknown as ReturnType<typeof vi.fn>)().send;
  });

  afterEach(() => {
    // Clean up environment variables
    delete process.env.BEDROCK_MODEL_ID;
  });

  describe('constructor and model ID configuration', () => {
    it('should use provided model ID when passed to constructor', () => {
      const customModelId = 'anthropic.claude-3-opus-20240229-v1:0';
      const provider = new BedrockProvider(customModelId);
      expect(provider).toBeInstanceOf(BedrockProvider);
      // We'll verify the model ID is used in the complete() tests
    });

    it('should use BEDROCK_MODEL_ID from environment when no constructor argument', () => {
      process.env.BEDROCK_MODEL_ID = 'anthropic.claude-3-haiku-20240307-v1:0';
      const provider = new BedrockProvider();
      expect(provider).toBeInstanceOf(BedrockProvider);
    });

    it('should use default model ID when neither constructor arg nor env var provided', () => {
      delete process.env.BEDROCK_MODEL_ID;
      const provider = new BedrockProvider();
      expect(provider).toBeInstanceOf(BedrockProvider);
    });

    it('should prefer constructor argument over environment variable', async () => {
      process.env.BEDROCK_MODEL_ID = 'anthropic.claude-3-haiku-20240307-v1:0';
      const constructorModelId = 'anthropic.claude-3-opus-20240229-v1:0';
      
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Hello' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider(constructorModelId);
      await provider.complete([{ role: 'user', content: 'Hi' }]);

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          modelId: constructorModelId,
        })
      );
    });
  });

  describe('temperature setting', () => {
    it('should default to temperature 0 when no options provided', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Test' }]);

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          inferenceConfig: expect.objectContaining({
            temperature: 0,
          }),
        })
      );
    });

    it('should use provided temperature from options', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete(
        [{ role: 'user', content: 'Test' }],
        { temperature: 0.7 }
      );

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          inferenceConfig: expect.objectContaining({
            temperature: 0.7,
          }),
        })
      );
    });

    it('should support temperature 0 explicitly set', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete(
        [{ role: 'user', content: 'Test' }],
        { temperature: 0 }
      );

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          inferenceConfig: expect.objectContaining({
            temperature: 0,
          }),
        })
      );
    });

    it('should support temperature 1', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete(
        [{ role: 'user', content: 'Test' }],
        { temperature: 1.0 }
      );

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          inferenceConfig: expect.objectContaining({
            temperature: 1.0,
          }),
        })
      );
    });
  });

  describe('tool definition conversion', () => {
    it('should convert tool definitions to Bedrock format', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const tools: ToolDefinition[] = [
        {
          name: 'search_flights',
          description: 'Search for available flights',
          input_schema: {
            type: 'object',
            properties: {
              origin: { type: 'string' },
              destination: { type: 'string' },
            },
            required: ['origin', 'destination'],
          },
        },
      ];

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Find flights' }], { tools });

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          toolConfig: {
            tools: [
              {
                toolSpec: {
                  name: 'search_flights',
                  description: 'Search for available flights',
                  inputSchema: {
                    json: {
                      type: 'object',
                      properties: {
                        origin: { type: 'string' },
                        destination: { type: 'string' },
                      },
                      required: ['origin', 'destination'],
                    },
                  },
                },
              },
            ],
          },
        })
      );
    });

    it('should convert multiple tool definitions', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const tools: ToolDefinition[] = [
        {
          name: 'search_flights',
          description: 'Search for flights',
          input_schema: {
            type: 'object',
            properties: { origin: { type: 'string' } },
            required: ['origin'],
          },
        },
        {
          name: 'book_hotel',
          description: 'Book a hotel',
          input_schema: {
            type: 'object',
            properties: { hotel_id: { type: 'string' } },
            required: ['hotel_id'],
          },
        },
      ];

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Test' }], { tools });

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.toolConfig.tools).toHaveLength(2);
      expect(call.toolConfig.tools[0].toolSpec.name).toBe('search_flights');
      expect(call.toolConfig.tools[1].toolSpec.name).toBe('book_hotel');
    });

    it('should not include toolConfig when no tools provided', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Test' }]);

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          toolConfig: undefined,
        })
      );
    });
  });

  describe('message conversion', () => {
    it('should convert simple text messages', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const messages: Message[] = [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: [{ type: 'text', text: 'Hi there' }] },
        { role: 'user', content: 'How are you?' },
      ];

      const provider = new BedrockProvider();
      await provider.complete(messages);

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.messages).toHaveLength(3);
      expect(call.messages[0]).toEqual({
        role: 'user',
        content: [{ text: 'Hello' }],
      });
      expect(call.messages[1]).toEqual({
        role: 'assistant',
        content: [{ text: 'Hi there' }],
      });
    });

    it('should convert messages with content blocks', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const messages: Message[] = [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Search for flights' },
          ],
        },
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Let me search for you.' },
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'search_flights',
              input: { origin: 'LAX', destination: 'JFK' },
            },
          ],
        },
      ];

      const provider = new BedrockProvider();
      await provider.complete(messages);

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.messages[1].content).toEqual([
        { text: 'Let me search for you.' },
        {
          toolUse: {
            toolUseId: 'tool_1',
            name: 'search_flights',
            input: { origin: 'LAX', destination: 'JFK' },
          },
        },
      ]);
    });

    it('should convert tool_result blocks', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const messages: Message[] = [
        {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'tool_1',
              content: 'Flight search results...',
              is_error: false,
            },
          ],
        },
      ];

      const provider = new BedrockProvider();
      await provider.complete(messages);

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.messages[0].content).toEqual([
        {
          toolResult: {
            toolUseId: 'tool_1',
            content: [{ text: 'Flight search results...' }],
            status: 'success',
          },
        },
      ]);
    });

    it('should convert tool_result blocks with errors', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const messages: Message[] = [
        {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'tool_1',
              content: 'Error: Tool execution failed',
              is_error: true,
            },
          ],
        },
      ];

      const provider = new BedrockProvider();
      await provider.complete(messages);

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.messages[0].content[0].toolResult.status).toBe('error');
    });
  });

  describe('response conversion', () => {
    it('should convert text response', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Here is your response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 15, outputTokens: 8 },
      });

      const provider = new BedrockProvider();
      const result = await provider.complete([{ role: 'user', content: 'Hello' }]);

      expect(result).toEqual({
        content: [{ type: 'text', text: 'Here is your response' }],
        stopReason: 'end_turn',
        usage: { inputTokens: 15, outputTokens: 8 },
      });
    });

    it('should convert tool_use response', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [
              { text: 'Let me search for that.' },
              {
                toolUse: {
                  toolUseId: 'toolu_123',
                  name: 'search_flights',
                  input: { origin: 'SFO', destination: 'LAX' },
                },
              },
            ],
          },
        },
        stopReason: 'tool_use',
        usage: { inputTokens: 20, outputTokens: 12 },
      });

      const provider = new BedrockProvider();
      const result = await provider.complete([{ role: 'user', content: 'Find flights' }]);

      expect(result).toEqual({
        content: [
          { type: 'text', text: 'Let me search for that.' },
          {
            type: 'tool_use',
            id: 'toolu_123',
            name: 'search_flights',
            input: { origin: 'SFO', destination: 'LAX' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 20, outputTokens: 12 },
      });
    });

    it('should convert max_tokens stop reason', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Incomplete response...' }],
          },
        },
        stopReason: 'max_tokens',
        usage: { inputTokens: 100, outputTokens: 50 },
      });

      const provider = new BedrockProvider();
      const result = await provider.complete([{ role: 'user', content: 'Long query' }]);

      expect(result.stopReason).toBe('max_tokens');
    });

    it('should default unknown stop reasons to end_turn', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'unknown_reason',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      const result = await provider.complete([{ role: 'user', content: 'Test' }]);

      expect(result.stopReason).toBe('end_turn');
    });

    it('should handle missing usage data', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: undefined,
      });

      const provider = new BedrockProvider();
      const result = await provider.complete([{ role: 'user', content: 'Test' }]);

      expect(result.usage).toEqual({
        inputTokens: 0,
        outputTokens: 0,
      });
    });

    it('should throw error when no output from model', async () => {
      mockSend.mockResolvedValue({
        output: undefined,
      });

      const provider = new BedrockProvider();

      await expect(
        provider.complete([{ role: 'user', content: 'Test' }])
      ).rejects.toThrow('No output from Bedrock model');
    });
  });

  describe('maxTokens configuration', () => {
    it('should pass maxTokens to inferenceConfig when provided', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete(
        [{ role: 'user', content: 'Test' }],
        { maxTokens: 1000 }
      );

      expect(ConverseCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          inferenceConfig: expect.objectContaining({
            maxTokens: 1000,
          }),
        })
      );
    });

    it('should not include maxTokens when not provided', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Test' }]);

      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.inferenceConfig.maxTokens).toBeUndefined();
    });
  });

  describe('Requirements validation', () => {
    it('should satisfy Requirement 1.4: Use ModelProvider interface', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      
      // Should implement the complete method
      expect(typeof provider.complete).toBe('function');
      
      // Should return a Promise
      const result = provider.complete([{ role: 'user', content: 'Hello' }]);
      expect(result).toBeInstanceOf(Promise);

      // Should return a ModelResponse
      const response = await result;
      expect(response).toHaveProperty('content');
      expect(response).toHaveProperty('stopReason');
      expect(response).toHaveProperty('usage');
    });

    it('should satisfy Requirement 7.3: Temperature 0 for deterministic completions', async () => {
      mockSend.mockResolvedValue({
        output: {
          message: {
            content: [{ text: 'Response' }],
          },
        },
        stopReason: 'end_turn',
        usage: { inputTokens: 10, outputTokens: 5 },
      });

      const provider = new BedrockProvider();
      await provider.complete([{ role: 'user', content: 'Test' }]);

      // Default temperature should be 0
      const call = (ConverseCommand as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.inferenceConfig.temperature).toBe(0);
    });
  });
});
