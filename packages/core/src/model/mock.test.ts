import { describe, it, expect, beforeEach } from 'vitest';
import { MockProvider } from './mock.js';
import type { ModelResponse } from './types.js';

describe('MockProvider', () => {
  const mockResponse1: ModelResponse = {
    content: [{ type: 'text', text: 'First response' }],
    stopReason: 'end_turn',
    usage: { inputTokens: 10, outputTokens: 5 }
  };

  const mockResponse2: ModelResponse = {
    content: [{ type: 'text', text: 'Second response' }],
    stopReason: 'end_turn',
    usage: { inputTokens: 15, outputTokens: 8 }
  };

  const mockResponse3: ModelResponse = {
    content: [
      { type: 'text', text: 'Third response with tool' },
      {
        type: 'tool_use',
        id: 'tool_1',
        name: 'search_flights',
        input: { origin: 'LAX', destination: 'JFK' }
      }
    ],
    stopReason: 'tool_use',
    usage: { inputTokens: 20, outputTokens: 12 }
  };

  describe('constructor', () => {
    it('should accept an array of responses', () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);
      expect(provider).toBeInstanceOf(MockProvider);
    });

    it('should accept an empty array', () => {
      const provider = new MockProvider([]);
      expect(provider).toBeInstanceOf(MockProvider);
    });
  });

  describe('complete()', () => {
    it('should return responses in order', async () => {
      const provider = new MockProvider([mockResponse1, mockResponse2, mockResponse3]);

      const result1 = await provider.complete([{ role: 'user', content: 'Hello' }]);
      expect(result1).toEqual(mockResponse1);
      expect(result1.content[0]).toEqual({ type: 'text', text: 'First response' });

      const result2 = await provider.complete([{ role: 'user', content: 'Second message' }]);
      expect(result2).toEqual(mockResponse2);
      expect(result2.content[0]).toEqual({ type: 'text', text: 'Second response' });

      const result3 = await provider.complete([{ role: 'user', content: 'Third message' }]);
      expect(result3).toEqual(mockResponse3);
      expect(result3.stopReason).toBe('tool_use');
    });

    it('should throw error when queue is exhausted', async () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);

      // Consume all responses
      await provider.complete([{ role: 'user', content: 'First' }]);
      await provider.complete([{ role: 'user', content: 'Second' }]);

      // Third call should throw
      await expect(
        provider.complete([{ role: 'user', content: 'Third' }])
      ).rejects.toThrow(/MockProvider queue exhausted/);
      await expect(
        provider.complete([{ role: 'user', content: 'Fourth' }])
      ).rejects.toThrow(/expected at most 2 calls/);
      await expect(
        provider.complete([{ role: 'user', content: 'Fifth' }])
      ).rejects.toThrow(/complete\(\) was called \d+ times/);
    });

    it('should throw error immediately if queue is empty', async () => {
      const provider = new MockProvider([]);

      await expect(
        provider.complete([{ role: 'user', content: 'Hello' }])
      ).rejects.toThrow(/MockProvider queue exhausted/);
      await expect(
        provider.complete([{ role: 'user', content: 'Hello' }])
      ).rejects.toThrow(/expected at most 0 calls/);
    });

    it('should not mutate the original response array', async () => {
      const responses = [mockResponse1, mockResponse2];
      const provider = new MockProvider(responses);

      await provider.complete([{ role: 'user', content: 'Hello' }]);
      
      // Original array should remain unchanged
      expect(responses.length).toBe(2);
      expect(responses[0]).toEqual(mockResponse1);
    });

    it('should work with different message inputs', async () => {
      const provider = new MockProvider([mockResponse1]);

      // Should return same response regardless of input
      const result = await provider.complete([
        { role: 'user', content: 'Any message' },
        { role: 'assistant', content: [{ type: 'text', text: 'Previous reply' }] },
        { role: 'user', content: 'Follow-up' }
      ]);

      expect(result).toEqual(mockResponse1);
    });

    it('should work with completion options', async () => {
      const provider = new MockProvider([mockResponse1]);

      // Should return response regardless of options
      const result = await provider.complete(
        [{ role: 'user', content: 'Hello' }],
        { temperature: 0.5, maxTokens: 1000 }
      );

      expect(result).toEqual(mockResponse1);
    });
  });

  describe('getCallCount()', () => {
    it('should start at 0', () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);
      expect(provider.getCallCount()).toBe(0);
    });

    it('should increment after each complete() call', async () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);

      expect(provider.getCallCount()).toBe(0);
      
      await provider.complete([{ role: 'user', content: 'First' }]);
      expect(provider.getCallCount()).toBe(1);
      
      await provider.complete([{ role: 'user', content: 'Second' }]);
      expect(provider.getCallCount()).toBe(2);
    });

    it('should increment even on exhausted queue', async () => {
      const provider = new MockProvider([mockResponse1]);

      await provider.complete([{ role: 'user', content: 'First' }]);
      expect(provider.getCallCount()).toBe(1);

      try {
        await provider.complete([{ role: 'user', content: 'Second' }]);
      } catch (error) {
        // Error expected
      }
      
      expect(provider.getCallCount()).toBe(2);
    });
  });

  describe('reset()', () => {
    it('should reset call count to 0', async () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);

      await provider.complete([{ role: 'user', content: 'First' }]);
      expect(provider.getCallCount()).toBe(1);

      provider.reset();
      expect(provider.getCallCount()).toBe(0);
    });

    it('should allow reusing the same responses', async () => {
      const provider = new MockProvider([mockResponse1, mockResponse2]);

      // First round
      const result1 = await provider.complete([{ role: 'user', content: 'First' }]);
      expect(result1).toEqual(mockResponse1);
      
      provider.reset();

      // Second round - should return same responses again
      const result2 = await provider.complete([{ role: 'user', content: 'First again' }]);
      expect(result2).toEqual(mockResponse1);
      
      const result3 = await provider.complete([{ role: 'user', content: 'Second again' }]);
      expect(result3).toEqual(mockResponse2);
    });
  });

  describe('Requirements validation', () => {
    it('should satisfy Requirement 1.4: Use ModelProvider interface', () => {
      const provider = new MockProvider([mockResponse1]);
      
      // Should implement the complete method
      expect(typeof provider.complete).toBe('function');
      
      // Should return a Promise
      const result = provider.complete([{ role: 'user', content: 'Hello' }]);
      expect(result).toBeInstanceOf(Promise);
    });

    it('should satisfy Requirement 7.5: Accept scripted responses for tests', async () => {
      // Should accept pre-defined responses
      const scriptedResponses = [mockResponse1, mockResponse2, mockResponse3];
      const provider = new MockProvider(scriptedResponses);

      // Should return them in order without calling real model
      const result1 = await provider.complete([{ role: 'user', content: 'Test' }]);
      const result2 = await provider.complete([{ role: 'user', content: 'Test' }]);
      const result3 = await provider.complete([{ role: 'user', content: 'Test' }]);

      expect(result1).toEqual(mockResponse1);
      expect(result2).toEqual(mockResponse2);
      expect(result3).toEqual(mockResponse3);
      
      // Should throw when exhausted
      await expect(
        provider.complete([{ role: 'user', content: 'Test' }])
      ).rejects.toThrow();
    });
  });
});
