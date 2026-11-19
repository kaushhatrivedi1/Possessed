import type { Message, ModelProvider, ModelResponse, CompletionOptions } from './types.js';

/**
 * MockProvider returns scripted responses for unit tests.
 * 
 * Accepts a queue of pre-defined ModelResponse objects in the constructor
 * and returns them in order on each complete() call. Throws an error if
 * the queue is exhausted.
 * 
 * Requirements:
 * - 1.4: Agent_Core uses ModelProvider interface for LLM completions
 * - 7.5: Agent_Core accepts mock ModelProvider that returns scripted responses
 */
export class MockProvider implements ModelProvider {
  private queue: ModelResponse[];
  private callCount: number = 0;

  /**
   * Create a MockProvider with a queue of scripted responses
   * 
   * @param responses - Array of ModelResponse objects to return in order
   */
  constructor(responses: ModelResponse[]) {
    this.queue = [...responses]; // Copy array to avoid external mutation
  }

  /**
   * Return the next scripted response from the queue
   * 
   * @param messages - Messages from the conversation (unused in mock)
   * @param options - Completion options (unused in mock)
   * @returns Next scripted ModelResponse
   * @throws Error if queue is exhausted
   */
  async complete(
    messages: Message[],
    options?: CompletionOptions
  ): Promise<ModelResponse> {
    const currentCall = this.callCount + 1;
    this.callCount++;

    if (currentCall > this.queue.length) {
      throw new Error(
        `MockProvider queue exhausted: expected at most ${this.queue.length} calls, ` +
        `but complete() was called ${currentCall} times`
      );
    }

    return this.queue[currentCall - 1];
  }

  /**
   * Get the number of times complete() has been called
   */
  getCallCount(): number {
    return this.callCount;
  }

  /**
   * Reset the call count (useful for reusing in tests)
   */
  reset(): void {
    this.callCount = 0;
  }
}
