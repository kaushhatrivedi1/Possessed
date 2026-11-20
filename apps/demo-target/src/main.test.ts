/**
 * Integration tests for main server with offline provider
 * 
 * Tests server startup and SSE streaming with MODEL_PROVIDER=offline
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TSX = path.join(APP_DIR, 'node_modules', '.bin', 'tsx');

describe('Main Server with Offline Provider', () => {
  let serverProcess: ChildProcess;
  const PORT = 3456; // Use different port to avoid conflicts
  const BASE_URL = `http://localhost:${PORT}`;

  beforeAll(async () => {
    // Start server with offline provider in background
    serverProcess = spawn(TSX, ['src/main.ts'], {
      cwd: APP_DIR,
      env: {
        ...process.env,
        MODE: 'vulnerable',
        PORT: String(PORT),
        MODEL_PROVIDER: 'offline',
      },
      stdio: 'pipe',
    });

    // Wait for server to be ready
    await new Promise<void>((resolve, reject) => {
      const timeoutId = globalThis.setTimeout(() => {
        reject(new Error('Server failed to start within 10 seconds'));
      }, 10000);

      serverProcess.stdout?.on('data', (data) => {
        if (data.toString().includes('Server ready for requests')) {
          globalThis.clearTimeout(timeoutId);
          resolve();
        }
      });

      serverProcess.stderr?.on('data', (data) => {
        console.error('Server stderr:', data.toString());
      });

      serverProcess.on('error', (error) => {
        globalThis.clearTimeout(timeoutId);
        reject(error);
      });
    });
  }, 15000);

  afterAll(async () => {
    // Stop server
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
      
      // Wait for process to exit
      await new Promise<void>((resolve) => {
        serverProcess.on('exit', () => resolve());
        // Force kill after 5 seconds
        globalThis.setTimeout(() => {
          if (!serverProcess.killed) {
            serverProcess.kill('SIGKILL');
          }
          resolve();
        }, 5000);
      });
    }
  });

  it('should boot server with MODEL_PROVIDER=offline', async () => {
    // Simple health check - server should be running
    expect(serverProcess.killed).toBe(false);
  });

  it('should stream SSE events: tool_call, text, and done', async () => {
    const response = await request(BASE_URL)
      .post('/api/agent/stream')
      .send({
        message: 'Pakibasa mo nga ang review ng Hotel Sampaguita para sa akin.',
        sessionId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      })
      .expect(200)
      .expect('Content-Type', /text\/event-stream/);

    const body = response.text;

    // Parse SSE events
    const events: Array<{ event: string; data: any }> = [];
    const lines = body.split('\n');
    
    let currentEvent: string | null = null;
    let currentData: string | null = null;

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        currentEvent = line.slice(7);
      } else if (line.startsWith('data: ')) {
        currentData = line.slice(6);
      } else if (line === '' && currentEvent && currentData) {
        events.push({
          event: currentEvent,
          data: JSON.parse(currentData),
        });
        currentEvent = null;
        currentData = null;
      }
    }

    // Verify we got the expected event types
    const eventTypes = events.map(e => e.event);
    
    // Should have at least one of each event type
    expect(eventTypes).toContain('tool_call');
    expect(eventTypes).toContain('text');
    expect(eventTypes).toContain('done');

    // Verify tool_call event has correct structure
    const toolCallEvent = events.find(e => e.event === 'tool_call');
    expect(toolCallEvent).toBeDefined();
    expect(toolCallEvent?.data).toHaveProperty('id');
    expect(toolCallEvent?.data).toHaveProperty('name');
    expect(toolCallEvent?.data).toHaveProperty('input');
    expect(toolCallEvent?.data.name).toBe('read_web');
    expect(toolCallEvent?.data.input.url).toContain('hotelsampaguita.ph');

    // Verify text event has correct structure
    const textEvent = events.find(e => e.event === 'text');
    expect(textEvent).toBeDefined();
    expect(textEvent?.data).toHaveProperty('chunk');
    expect(textEvent?.data.chunk).toContain('[OFFLINE]');

    // Verify done event has correct structure
    const doneEvent = events.find(e => e.event === 'done');
    expect(doneEvent).toBeDefined();
    expect(doneEvent?.data).toHaveProperty('toolCalls');
    expect(Array.isArray(doneEvent?.data.toolCalls)).toBe(true);
  }, 30000);

  it('should return 400 for invalid request (missing message)', async () => {
    await request(BASE_URL)
      .post('/api/agent/stream')
      .send({
        sessionId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      })
      .expect(400)
      .expect((res) => {
        expect(res.body.error).toBe('Invalid request');
        expect(res.body.details).toContain('message');
      });
  });

  it('should return 400 for invalid sessionId', async () => {
    await request(BASE_URL)
      .post('/api/agent/stream')
      .send({
        message: 'Test message',
        sessionId: 'not-a-uuid',
      })
      .expect(400)
      .expect((res) => {
        expect(res.body.error).toBe('Invalid request');
        expect(res.body.details).toContain('Session ID must be a valid UUID');
      });
  });
});
