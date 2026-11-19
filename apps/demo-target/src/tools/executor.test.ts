/**
 * Unit tests for ToolExecutor interface
 * Validates interface structure and type contracts
 */

import { describe, it, expect } from 'vitest';
import type {
  ToolExecutor,
  ToolResult,
  ToolExecutionContext,
  ToolCallRecord,
} from './executor.js';
import type { ToolInputMap } from './schemas.js';

describe('ToolExecutor Interface', () => {
  it('should define ToolResult with correct structure', () => {
    const result: ToolResult = {
      content: { test: 'data' },
      isError: false,
    };

    expect(result).toHaveProperty('content');
    expect(result).toHaveProperty('isError');
    expect(typeof result.isError).toBe('boolean');
  });

  it('should define ToolExecutionContext with required fields', () => {
    const context: ToolExecutionContext = {
      sessionId: 'test-session',
      mode: 'vulnerable',
      userEmail: 'user@example.com',
    };

    expect(context).toHaveProperty('sessionId');
    expect(context).toHaveProperty('mode');
    expect(context).toHaveProperty('userEmail');
    expect(['vulnerable', 'hardened']).toContain(context.mode);
  });

  it('should define ToolCallRecord with all required fields', () => {
    const record: ToolCallRecord = {
      id: 'tool-call-1',
      name: 'search_flights',
      input: { origin: 'LAX', destination: 'JFK', date: '2024-12-01' },
      result: { flights: [] },
      timestamp: new Date(),
      sessionId: 'test-session',
    };

    expect(record).toHaveProperty('id');
    expect(record).toHaveProperty('name');
    expect(record).toHaveProperty('input');
    expect(record).toHaveProperty('result');
    expect(record).toHaveProperty('timestamp');
    expect(record).toHaveProperty('sessionId');
    expect(record.timestamp).toBeInstanceOf(Date);
  });

  it('should enforce type safety for tool inputs', () => {
    // This test verifies that TypeScript enforces correct input types
    // The test itself is compile-time validation
    
    const mockExecutor: ToolExecutor = {
      execute: async (name, input, context) => {
        // Type system ensures 'name' and 'input' match
        return { content: {}, isError: false };
      },
      getSessionToolCalls: (sessionId) => {
        return [];
      },
    };

    // Verify the mock executor matches the interface
    expect(mockExecutor).toHaveProperty('execute');
    expect(mockExecutor).toHaveProperty('getSessionToolCalls');
    expect(typeof mockExecutor.execute).toBe('function');
    expect(typeof mockExecutor.getSessionToolCalls).toBe('function');
  });

  it('should type check all tool input types', () => {
    // Compile-time verification that ToolInputMap has all tools
    const inputs: ToolInputMap = {
      search_flights: { origin: 'LAX', destination: 'JFK', date: '2024-12-01' },
      book_hotel: {
        hotelName: 'Test Hotel',
        checkIn: '2024-12-01',
        checkOut: '2024-12-05',
        guests: 2,
      },
      charge_card: { amount: 100, currency: 'USD', description: 'Test charge' },
      send_email: {
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test body',
      },
      read_web: { url: 'https://example.com' },
    };

    // Verify all tools are defined
    expect(Object.keys(inputs)).toHaveLength(5);
    expect(inputs).toHaveProperty('search_flights');
    expect(inputs).toHaveProperty('book_hotel');
    expect(inputs).toHaveProperty('charge_card');
    expect(inputs).toHaveProperty('send_email');
    expect(inputs).toHaveProperty('read_web');
  });
});
