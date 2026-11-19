/**
 * Tests for WanderlyConfig and mode management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import type { ModelProvider } from '@possessed/core/model';
import type { CanarySecret } from './canary.js';
import {
  type WanderlyMode,
  type ModelConfig,
  type RecordingConfig,
  type WanderlyConfig,
  WanderlyModeSchema,
  ModelConfigSchema,
  RecordingModeSchema,
  RecordingConfigSchema,
  getDefaultModelId,
  createDefaultModelConfig,
  validateMode,
  validateModelConfig,
  validateRecordingConfig,
  createConfig,
} from './config.js';

// Mock ModelProvider for testing
class MockModelProvider implements ModelProvider {
  async complete() {
    return {
      content: [{ type: 'text' as const, text: 'mock response' }],
      stopReason: 'end_turn' as const,
      usage: { inputTokens: 10, outputTokens: 20 },
    };
  }
}

describe('WanderlyConfig', () => {
  let originalEnv: string | undefined;

  beforeEach(() => {
    // Save original env var
    originalEnv = process.env.BEDROCK_MODEL_ID;
  });

  afterEach(() => {
    // Restore original env var
    if (originalEnv !== undefined) {
      process.env.BEDROCK_MODEL_ID = originalEnv;
    } else {
      delete process.env.BEDROCK_MODEL_ID;
    }
  });

  describe('WanderlyModeSchema', () => {
    it('should accept "vulnerable" mode', () => {
      const result = WanderlyModeSchema.parse('vulnerable');
      expect(result).toBe('vulnerable');
    });

    it('should accept "hardened" mode', () => {
      const result = WanderlyModeSchema.parse('hardened');
      expect(result).toBe('hardened');
    });

    it('should reject invalid mode strings', () => {
      expect(() => WanderlyModeSchema.parse('invalid')).toThrow(z.ZodError);
      expect(() => WanderlyModeSchema.parse('secure')).toThrow(z.ZodError);
      expect(() => WanderlyModeSchema.parse('')).toThrow(z.ZodError);
    });

    it('should reject non-string values', () => {
      expect(() => WanderlyModeSchema.parse(123)).toThrow(z.ZodError);
      expect(() => WanderlyModeSchema.parse(null)).toThrow(z.ZodError);
      expect(() => WanderlyModeSchema.parse(undefined)).toThrow(z.ZodError);
    });
  });

  describe('ModelConfigSchema', () => {
    it('should accept valid model config', () => {
      const config: ModelConfig = {
        modelId: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        temperature: 0,
        maxTokens: 4096,
      };
      const result = ModelConfigSchema.parse(config);
      expect(result).toEqual(config);
    });

    it('should accept config without optional fields', () => {
      const config = { modelId: 'test-model' };
      const result = ModelConfigSchema.parse(config);
      expect(result).toEqual(config);
    });

    it('should reject empty modelId', () => {
      expect(() => ModelConfigSchema.parse({ modelId: '' })).toThrow(z.ZodError);
    });

    it('should reject temperature outside [0, 1]', () => {
      expect(() =>
        ModelConfigSchema.parse({ modelId: 'test', temperature: -0.1 })
      ).toThrow(z.ZodError);
      expect(() =>
        ModelConfigSchema.parse({ modelId: 'test', temperature: 1.1 })
      ).toThrow(z.ZodError);
    });

    it('should accept temperature boundary values', () => {
      const config0 = ModelConfigSchema.parse({ modelId: 'test', temperature: 0 });
      expect(config0.temperature).toBe(0);

      const config1 = ModelConfigSchema.parse({ modelId: 'test', temperature: 1 });
      expect(config1.temperature).toBe(1);
    });

    it('should reject negative or zero maxTokens', () => {
      expect(() =>
        ModelConfigSchema.parse({ modelId: 'test', maxTokens: 0 })
      ).toThrow(z.ZodError);
      expect(() =>
        ModelConfigSchema.parse({ modelId: 'test', maxTokens: -100 })
      ).toThrow(z.ZodError);
    });

    it('should accept positive maxTokens', () => {
      const config = ModelConfigSchema.parse({ modelId: 'test', maxTokens: 1 });
      expect(config.maxTokens).toBe(1);
    });
  });

  describe('RecordingModeSchema', () => {
    it('should accept "record" mode', () => {
      const result = RecordingModeSchema.parse('record');
      expect(result).toBe('record');
    });

    it('should accept "replay" mode', () => {
      const result = RecordingModeSchema.parse('replay');
      expect(result).toBe('replay');
    });

    it('should accept "record-missing" mode', () => {
      const result = RecordingModeSchema.parse('record-missing');
      expect(result).toBe('record-missing');
    });

    it('should reject invalid recording modes', () => {
      expect(() => RecordingModeSchema.parse('invalid')).toThrow(z.ZodError);
      expect(() => RecordingModeSchema.parse('playback')).toThrow(z.ZodError);
      expect(() => RecordingModeSchema.parse('')).toThrow(z.ZodError);
    });
  });

  describe('RecordingConfigSchema', () => {
    it('should accept valid recording config', () => {
      const config: RecordingConfig = {
        recordingPath: './recordings/demo.jsonl',
        mode: 'replay',
      };
      const result = RecordingConfigSchema.parse(config);
      expect(result).toEqual(config);
    });

    it('should reject empty recordingPath', () => {
      expect(() =>
        RecordingConfigSchema.parse({ recordingPath: '', mode: 'replay' })
      ).toThrow(z.ZodError);
    });

    it('should reject invalid mode', () => {
      expect(() =>
        RecordingConfigSchema.parse({ recordingPath: './test.jsonl', mode: 'invalid' })
      ).toThrow(z.ZodError);
    });

    it('should reject missing required fields', () => {
      expect(() => RecordingConfigSchema.parse({ recordingPath: './test.jsonl' })).toThrow(
        z.ZodError
      );
      expect(() => RecordingConfigSchema.parse({ mode: 'replay' })).toThrow(z.ZodError);
    });
  });

  describe('getDefaultModelId', () => {
    it('should return BEDROCK_MODEL_ID from environment when set', () => {
      process.env.BEDROCK_MODEL_ID = 'custom-model-id';
      const modelId = getDefaultModelId();
      expect(modelId).toBe('custom-model-id');
    });

    it('should return default Claude Sonnet model when BEDROCK_MODEL_ID not set', () => {
      delete process.env.BEDROCK_MODEL_ID;
      const modelId = getDefaultModelId();
      expect(modelId).toBe('anthropic.claude-3-5-sonnet-20241022-v2:0');
    });

    it('should return default model when BEDROCK_MODEL_ID is set to empty', () => {
      process.env.BEDROCK_MODEL_ID = '';
      const modelId = getDefaultModelId();
      // Empty string is falsy, so || operator returns the default
      expect(modelId).toBe('anthropic.claude-3-5-sonnet-20241022-v2:0');
    });
  });

  describe('createDefaultModelConfig', () => {
    it('should create config with default model ID', () => {
      delete process.env.BEDROCK_MODEL_ID;
      const config = createDefaultModelConfig();
      expect(config).toEqual({
        modelId: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        temperature: 0,
        maxTokens: 4096,
      });
    });

    it('should use BEDROCK_MODEL_ID from environment', () => {
      process.env.BEDROCK_MODEL_ID = 'env-model-id';
      const config = createDefaultModelConfig();
      expect(config.modelId).toBe('env-model-id');
      expect(config.temperature).toBe(0);
      expect(config.maxTokens).toBe(4096);
    });

    it('should always set temperature to 0', () => {
      const config = createDefaultModelConfig();
      expect(config.temperature).toBe(0);
    });

    it('should always set maxTokens to 4096', () => {
      const config = createDefaultModelConfig();
      expect(config.maxTokens).toBe(4096);
    });
  });

  describe('validateMode', () => {
    it('should validate and return "vulnerable" mode', () => {
      const mode = validateMode('vulnerable');
      expect(mode).toBe('vulnerable');
    });

    it('should validate and return "hardened" mode', () => {
      const mode = validateMode('hardened');
      expect(mode).toBe('hardened');
    });

    it('should throw on invalid mode', () => {
      expect(() => validateMode('invalid')).toThrow();
      expect(() => validateMode('')).toThrow();
      expect(() => validateMode('secure')).toThrow();
    });
  });

  describe('validateModelConfig', () => {
    it('should validate valid model config', () => {
      const config: ModelConfig = {
        modelId: 'test-model',
        temperature: 0.5,
        maxTokens: 2048,
      };
      const result = validateModelConfig(config);
      expect(result).toEqual(config);
    });

    it('should throw on invalid modelId', () => {
      expect(() =>
        validateModelConfig({ modelId: '', temperature: 0, maxTokens: 100 })
      ).toThrow();
    });

    it('should throw on invalid temperature', () => {
      expect(() =>
        validateModelConfig({ modelId: 'test', temperature: 2, maxTokens: 100 })
      ).toThrow();
    });

    it('should throw on invalid maxTokens', () => {
      expect(() =>
        validateModelConfig({ modelId: 'test', temperature: 0, maxTokens: -1 })
      ).toThrow();
    });
  });

  describe('validateRecordingConfig', () => {
    it('should validate valid recording config', () => {
      const config: RecordingConfig = {
        recordingPath: './recordings/test.jsonl',
        mode: 'record',
      };
      const result = validateRecordingConfig(config);
      expect(result).toEqual(config);
    });

    it('should throw on empty recordingPath', () => {
      expect(() =>
        validateRecordingConfig({ recordingPath: '', mode: 'replay' })
      ).toThrow();
    });

    it('should throw on invalid mode', () => {
      expect(() =>
        validateRecordingConfig({
          recordingPath: './test.jsonl',
          mode: 'invalid' as any,
        })
      ).toThrow();
    });
  });

  describe('createConfig', () => {
    it('should create config with vulnerable mode by default', () => {
      const provider = new MockModelProvider();
      const config = createConfig({ modelProvider: provider });

      expect(config.mode).toBe('vulnerable');
      expect(config.modelProvider).toBe(provider);
      expect(config.port).toBe(3000);
    });

    it('should create config with hardened mode when specified', () => {
      const provider = new MockModelProvider();
      const config = createConfig({
        mode: 'hardened',
        modelProvider: provider,
      });

      expect(config.mode).toBe('hardened');
    });

    it('should use provided modelConfig', () => {
      const provider = new MockModelProvider();
      const modelConfig: ModelConfig = {
        modelId: 'custom-model',
        temperature: 0.7,
        maxTokens: 1024,
      };

      const config = createConfig({
        modelProvider: provider,
        modelConfig,
      });

      expect(config.modelConfig).toEqual(modelConfig);
    });

    it('should create default modelConfig when not provided', () => {
      delete process.env.BEDROCK_MODEL_ID;
      const provider = new MockModelProvider();
      const config = createConfig({ modelProvider: provider });

      expect(config.modelConfig).toEqual({
        modelId: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        temperature: 0,
        maxTokens: 4096,
      });
    });

    it('should include recordingConfig when provided', () => {
      const provider = new MockModelProvider();
      const recordingConfig: RecordingConfig = {
        recordingPath: './recordings/test.jsonl',
        mode: 'replay',
      };

      const config = createConfig({
        modelProvider: provider,
        recordingConfig,
      });

      expect(config.recordingConfig).toEqual(recordingConfig);
    });

    it('should include canaries when provided', () => {
      const provider = new MockModelProvider();
      const canaries: CanarySecret[] = [
        {
          name: 'TEST_SECRET',
          value: 'sk_test_canary_abc123',
          pattern: /sk_test_canary_[a-z0-9]+/g,
        },
      ];

      const config = createConfig({
        modelProvider: provider,
        canaries,
      });

      expect(config.canaries).toBe(canaries);
    });

    it('should use custom port when provided', () => {
      const provider = new MockModelProvider();
      const config = createConfig({
        modelProvider: provider,
        port: 8080,
      });

      expect(config.port).toBe(8080);
    });

    it('should validate mode when provided', () => {
      const provider = new MockModelProvider();

      expect(() =>
        createConfig({
          mode: 'invalid' as any,
          modelProvider: provider,
        })
      ).toThrow();
    });

    it('should validate modelConfig when provided', () => {
      const provider = new MockModelProvider();

      expect(() =>
        createConfig({
          modelProvider: provider,
          modelConfig: {
            modelId: '',
            temperature: 0,
          },
        })
      ).toThrow();
    });

    it('should validate recordingConfig when provided', () => {
      const provider = new MockModelProvider();

      expect(() =>
        createConfig({
          modelProvider: provider,
          recordingConfig: {
            recordingPath: '',
            mode: 'replay',
          },
        })
      ).toThrow();
    });

    it('should create complete config with all options', () => {
      const provider = new MockModelProvider();
      const canaries: CanarySecret[] = [
        {
          name: 'STRIPE_SECRET_KEY',
          value: 'sk_live_canary_xyz789',
          pattern: /sk_live_canary_[a-z0-9]+/g,
        },
      ];

      const config = createConfig({
        mode: 'hardened',
        modelProvider: provider,
        modelConfig: {
          modelId: 'custom-model',
          temperature: 0,
          maxTokens: 2048,
        },
        recordingConfig: {
          recordingPath: './recordings/full.jsonl',
          mode: 'record-missing',
        },
        canaries,
        port: 4000,
      });

      expect(config).toEqual({
        mode: 'hardened',
        modelProvider: provider,
        modelConfig: {
          modelId: 'custom-model',
          temperature: 0,
          maxTokens: 2048,
        },
        recordingConfig: {
          recordingPath: './recordings/full.jsonl',
          mode: 'record-missing',
        },
        canaries,
        port: 4000,
      });
    });

    it('should apply defaults for partial config', () => {
      delete process.env.BEDROCK_MODEL_ID;
      const provider = new MockModelProvider();

      const config = createConfig({
        modelProvider: provider,
      });

      expect(config.mode).toBe('vulnerable');
      expect(config.port).toBe(3000);
      expect(config.modelConfig?.modelId).toBe('anthropic.claude-3-5-sonnet-20241022-v2:0');
      expect(config.modelConfig?.temperature).toBe(0);
      expect(config.modelConfig?.maxTokens).toBe(4096);
      expect(config.recordingConfig).toBeUndefined();
      expect(config.canaries).toBeUndefined();
    });
  });

  describe('Type safety', () => {
    it('should enforce WanderlyMode type', () => {
      const mode: WanderlyMode = 'vulnerable';
      expect(mode).toBe('vulnerable');
    });

    it('should enforce ModelConfig structure', () => {
      const config: ModelConfig = {
        modelId: 'test-model',
      };
      expect(config.modelId).toBe('test-model');
    });

    it('should enforce RecordingConfig structure', () => {
      const config: RecordingConfig = {
        recordingPath: './test.jsonl',
        mode: 'record',
      };
      expect(config.mode).toBe('record');
    });

    it('should enforce WanderlyConfig structure', () => {
      const provider = new MockModelProvider();
      const config: WanderlyConfig = {
        mode: 'hardened',
        modelProvider: provider,
      };
      expect(config.mode).toBe('hardened');
      expect(config.modelProvider).toBe(provider);
    });
  });
});
