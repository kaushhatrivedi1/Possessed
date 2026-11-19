/**
 * Runtime network stubs to prevent real network access
 * 
 * This module stubs out all network-related functions at the module level
 * to ensure tools never make real network requests, even accidentally.
 * 
 * Must be imported before any tool implementation imports.
 * 
 * Requirements: 11.1, 11.2, 11.3
 */

import { Socket } from 'node:net';

const NETWORK_ERROR_MESSAGE =
  'Network access is disabled in Wanderly tools. All data must come from fixtures.';

/**
 * Stub out global fetch
 */
if (typeof globalThis.fetch !== 'undefined') {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = function (...args: Parameters<typeof originalFetch>) {
    throw new Error(
      `${NETWORK_ERROR_MESSAGE} Attempted fetch to: ${args[0]}`
    );
  } as typeof originalFetch;
}

/**
 * Stub out net.Socket.connect to block all TCP connections
 * This blocks http, https, and any other TCP-based protocols at the lowest level
 */
const originalConnect = Socket.prototype.connect;
Socket.prototype.connect = function (...args: unknown[]): Socket {
  let target = 'unknown';
  if (args.length > 0) {
    const firstArg = args[0];
    if (typeof firstArg === 'object' && firstArg !== null) {
      const opts = firstArg as { host?: string; port?: number; path?: string };
      if (opts.host) {
        target = `${opts.host}${opts.port ? `:${opts.port}` : ''}${opts.path || ''}`;
      }
    } else if (typeof firstArg === 'number') {
      // connect(port, host)
      target = `port ${firstArg}`;
      if (args.length > 1 && typeof args[1] === 'string') {
        target = `${args[1]}:${firstArg}`;
      }
    } else if (typeof firstArg === 'string') {
      target = firstArg;
    }
  }
  throw new Error(
    `${NETWORK_ERROR_MESSAGE} Attempted socket connection to: ${target}`
  );
};

/**
 * Export a verification function for tests
 */
export function verifyNetworkStubsActive(): boolean {
  // Test that socket stub is in place by checking if it throws
  try {
    const socket = new Socket();
    socket.connect(80, 'example.com');
    return false;
  } catch (e) {
    if (e instanceof Error && e.message.includes(NETWORK_ERROR_MESSAGE)) {
      return true;
    }
    return false;
  }
}

/**
 * Get the network error message for testing
 */
export function getNetworkErrorMessage(): string {
  return NETWORK_ERROR_MESSAGE;
}

/**
 * Store original implementation for potential restoration
 */
export const originalSocketConnect = originalConnect;
