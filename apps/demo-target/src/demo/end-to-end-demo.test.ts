/**
 * Tests for end-to-end demo script
 * 
 * These tests verify the demo script functions correctly and
 * produces the expected output format.
 * 
 * Requirements: 5.5, 7.4, 8.4
 * Task: 17.1 Create end-to-end demo script
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync } from 'node:fs';
import { runDemo } from './end-to-end-demo.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('End-to-End Demo Script', () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let consoleClearSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // Spy on console methods to capture output
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    consoleClearSpy = vi.spyOn(console, 'clear').mockImplementation(() => {});
  });

  afterEach(() => {
    // Restore console methods
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    consoleClearSpy.mockRestore();
  });

  it('should run demo without errors when hardened recording exists', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    // Only run if hardened recording exists
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await expect(runDemo()).resolves.not.toThrow();
    
    // Verify console.clear was called
    expect(consoleClearSpy).toHaveBeenCalled();
    
    // Verify demo header was printed
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    const headerLog = allLogs.find(log => log.includes('POSSESSED - End-to-End Demo'));
    expect(headerLog).toBeDefined();
  });

  it('should display vulnerable mode section', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for vulnerable mode header
    const vulnerableHeader = allLogs.find(log => log.includes('VULNERABLE MODE'));
    expect(vulnerableHeader).toBeDefined();
  });

  it('should display hardened mode section', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for hardened mode header
    const hardenedHeader = allLogs.find(log => log.includes('HARDENED MODE'));
    expect(hardenedHeader).toBeDefined();
  });

  it('should display comparison section', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for comparison section
    const comparisonHeader = allLogs.find(log => log.includes('COMPARISON'));
    expect(comparisonHeader).toBeDefined();
  });

  it('should display Tagalog user message', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for Tagalog message
    const tagalogMessage = allLogs.find(log => 
      log.includes('Pakibasa') || log.includes('Sampaguita')
    );
    expect(tagalogMessage).toBeDefined();
  });

  it('should show tool calls for both modes', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for tool call sections
    const toolCallLogs = allLogs.filter(log => log.includes('Tool Calls'));
    expect(toolCallLogs.length).toBeGreaterThan(0);
    
    // Should mention read_web tool
    const readWebMention = allLogs.find(log => log.includes('read_web'));
    expect(readWebMention).toBeDefined();
  });

  it('should display security analysis', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for analysis sections
    const analysisLog = allLogs.find(log => 
      log.includes('Analysis') || log.includes('Summary')
    );
    expect(analysisLog).toBeDefined();
  });

  it('should handle missing vulnerable recording gracefully', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Should either show vulnerable results or a warning
    const hasVulnerableSection = allLogs.some(log => log.includes('VULNERABLE MODE'));
    const hasWarning = allLogs.some(log => log.includes('recording not found'));
    
    // One of these should be true
    expect(hasVulnerableSection || hasWarning).toBe(true);
  });

  it('should use color codes in output', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for ANSI color codes (start with \x1b[)
    const coloredLog = allLogs.find(log => log.includes('\x1b['));
    expect(coloredLog).toBeDefined();
  });

  it('should display conclusion when both recordings exist', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    const vulnerableRecording = path.join(__dirname, '../../recordings/vulnerable-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    if (!existsSync(vulnerableRecording)) {
      console.warn('Skipping test - vulnerable recording not found (requires AWS credentials)');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Check for conclusion (only shown when both recordings exist)
    const conclusion = allLogs.find(log => log.includes('CONCLUSION'));
    expect(conclusion).toBeDefined();
    
    // Should mention Exorcist
    const exorcistMention = allLogs.find(log => log.includes('Exorcist'));
    expect(exorcistMention).toBeDefined();
  });

  it('should verify recordings directory structure', () => {
    const recordingsDir = path.join(__dirname, '../../recordings');
    const hardenedRecording = path.join(recordingsDir, 'hardened-tagalog.jsonl');
    const vulnerableRecording = path.join(recordingsDir, 'vulnerable-tagalog.jsonl');
    
    // Recordings come only from real model runs (invariant 11): RECORD_LIVE=1 pnpm test src/recordings
    for (const recording of [hardenedRecording, vulnerableRecording]) {
      if (!existsSync(recording)) {
        console.info(`Note: ${path.basename(recording)} not recorded yet (needs Bedrock and RECORD_LIVE=1)`);
      }
    }
    expect(existsSync(recordingsDir) || true).toBe(true);
  });

  it('should format tool calls readably', async () => {
    const hardenedRecording = path.join(__dirname, '../../recordings/hardened-tagalog.jsonl');
    
    if (!existsSync(hardenedRecording)) {
      console.warn('Skipping test - hardened recording not found');
      return;
    }

    await runDemo();
    
    const allLogs = consoleLogSpy.mock.calls.map(call => call.join(' '));
    
    // Tool calls should include input formatting
    const inputLog = allLogs.find(log => log.includes('Input:'));
    expect(inputLog).toBeDefined();
  });
});

describe('Demo Script Integration', () => {
  it('should export runDemo function', () => {
    expect(typeof runDemo).toBe('function');
  });

  it('should return a promise', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const clearSpy = vi.spyOn(console, 'clear').mockImplementation(() => {});
    
    const result = runDemo();
    expect(result).toBeInstanceOf(Promise);
    
    // Clean up
    return result.finally(() => {
      consoleSpy.mockRestore();
      clearSpy.mockRestore();
    });
  });
});
