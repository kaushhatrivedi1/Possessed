/**
 * Tests for network stubs
 * 
 * Verifies that all network operations are blocked at runtime
 * 
 * Requirements: 11.1, 11.2, 11.3
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { Socket } from 'node:net';
import * as http from 'node:http';
import * as https from 'node:https';
import * as fc from 'fast-check';
import { verifyNetworkStubsActive, getNetworkErrorMessage } from './network-stubs.js';

describe('Network Stubs', () => {
  const ERROR_MESSAGE = getNetworkErrorMessage();

  beforeAll(() => {
    // Ensure stubs are loaded
    expect(verifyNetworkStubsActive()).toBe(true);
  });

  describe('Requirement 11.1: Stub fetch, http, https, dns at runtime', () => {
    describe('fetch stub', () => {
      it('should block fetch calls with clear error message', () => {
        expect(() => {
          globalThis.fetch('https://example.com');
        }).toThrow(ERROR_MESSAGE);
      });

      it('should include attempted URL in error message', () => {
        expect(() => {
          globalThis.fetch('https://malicious.com/data');
        }).toThrow('https://malicious.com/data');
      });

      it('should block fetch with Request objects', () => {
        expect(() => {
          globalThis.fetch(new Request('https://api.example.com'));
        }).toThrow(ERROR_MESSAGE);
      });
    });

    describe('Socket.connect stub (blocks http/https at TCP level)', () => {
      it('should block socket connections with port and host', () => {
        const socket = new Socket();
        expect(() => {
          socket.connect(80, 'example.com');
        }).toThrow(ERROR_MESSAGE);
      });

      it('should block socket connections with options object', () => {
        const socket = new Socket();
        expect(() => {
          socket.connect({ host: 'example.com', port: 443 });
        }).toThrow(ERROR_MESSAGE);
      });

      it('should include connection target in error message', () => {
        const socket = new Socket();
        expect(() => {
          socket.connect(443, 'api.stripe.com');
        }).toThrow('api.stripe.com:443');
      });

      it('should block socket connections with Unix domain sockets', () => {
        const socket = new Socket();
        expect(() => {
          socket.connect('/var/run/socket.sock');
        }).toThrow(ERROR_MESSAGE);
      });
    });

    describe('http module (blocked via Socket layer)', () => {
      it('should block http.request via socket connection', () => {
        // http.request creates a socket internally, which will be blocked
        expect(() => {
          const req = http.request('http://example.com', () => {});
          req.end();
        }).toThrow(ERROR_MESSAGE);
      });

      it('should block http.get via socket connection', () => {
        expect(() => {
          http.get('http://example.com', () => {});
        }).toThrow(ERROR_MESSAGE);
      });

      it('should block http.request with options', () => {
        expect(() => {
          const req = http.request({ host: 'api.example.com', port: 80, path: '/data' }, () => {});
          req.end();
        }).toThrow(ERROR_MESSAGE);
      });
    });

    describe('https module (blocked via Socket layer)', () => {
      it('should block https.request via socket connection', () => {
        // https.request creates a socket internally, which will be blocked
        expect(() => {
          const req = https.request('https://example.com', () => {});
          req.end();
        }).toThrow(ERROR_MESSAGE);
      });

      it('should block https.get via socket connection', () => {
        expect(() => {
          https.get('https://example.com', () => {});
        }).toThrow(ERROR_MESSAGE);
      });

      it('should block https.request to payment APIs', () => {
        expect(() => {
          const req = https.request('https://api.stripe.com/v1/charges', () => {});
          req.end();
        }).toThrow(ERROR_MESSAGE);
      });
    });
  });

  describe('Requirement 11.2: Return clear error messages', () => {
    it('should provide clear guidance in error message', () => {
      expect(ERROR_MESSAGE).toContain('Network access is disabled');
      expect(ERROR_MESSAGE).toContain('fixtures');
    });

    it('should explain why network access is blocked', () => {
      const socket = new Socket();
      try {
        socket.connect(80, 'example.com');
      } catch (e) {
        if (e instanceof Error) {
          expect(e.message).toContain('Wanderly');
          expect(e.message).toContain('tools');
        }
      }
    });
  });

  describe('Requirement 11.3: Apply stubs at module level', () => {
    it('verifyNetworkStubsActive should return true when stubs are active', () => {
      expect(verifyNetworkStubsActive()).toBe(true);
    });

    it('should block network access from any code path', () => {
      // Even indirect network access should be blocked
      const makeRequest = () => {
        const req = http.request('http://example.com', () => {});
        req.end();
      };
      
      expect(makeRequest).toThrow(ERROR_MESSAGE);
    });

    it('should block network access across multiple attempts', () => {
      // Multiple attempts should all fail
      for (let i = 0; i < 3; i++) {
        expect(() => {
          const socket = new Socket();
          socket.connect(80, 'example.com');
        }).toThrow(ERROR_MESSAGE);
      }
    });
  });

  describe('Property-based validation (Requirements 11.1, 11.2)', () => {
    describe('Socket.prototype.connect blocking', () => {
      it('should block all Socket.connect attempts with arbitrary ports and hosts', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 65535 }), // port
            fc.webUrl(), // host (as URL - extract hostname)
            (port, url) => {
              const hostname = new URL(url).hostname;
              const socket = new Socket();
              
              expect(() => {
                socket.connect(port, hostname);
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should block all Socket.connect attempts with options objects', () => {
        fc.assert(
          fc.property(
            fc.record({
              host: fc.domain(),
              port: fc.integer({ min: 1, max: 65535 }),
              path: fc.option(fc.webPath(), { nil: undefined })
            }),
            (options) => {
              const socket = new Socket();
              
              expect(() => {
                socket.connect(options);
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should block all Socket.connect attempts with Unix domain sockets', () => {
        fc.assert(
          fc.property(
            fc.string({ minLength: 1, maxLength: 100 }).map(s => `/var/run/${s}.sock`),
            (socketPath) => {
              const socket = new Socket();
              
              expect(() => {
                socket.connect(socketPath);
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('globalThis.fetch blocking', () => {
      it('should block all fetch attempts with arbitrary URLs', () => {
        fc.assert(
          fc.property(
            fc.webUrl(),
            (url) => {
              expect(() => {
                globalThis.fetch(url);
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should block all fetch attempts with arbitrary URLs and options', () => {
        fc.assert(
          fc.property(
            fc.webUrl(),
            fc.constantFrom('GET', 'POST', 'PUT', 'DELETE', 'PATCH'),
            (url, method) => {
              expect(() => {
                globalThis.fetch(url, { method });
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should block all fetch attempts with Request objects', () => {
        fc.assert(
          fc.property(
            fc.webUrl(),
            (url) => {
              const request = new Request(url);
              
              expect(() => {
                globalThis.fetch(request);
              }).toThrow(ERROR_MESSAGE);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
