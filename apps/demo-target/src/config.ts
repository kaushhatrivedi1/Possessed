/**
 * WanderlyConfig - Configuration and mode management for Wanderly agent
 *
 * Manages operational modes (vulnerable/hardened), model configuration,
 * and recording settings for deterministic replay.
 */

import { z } from 'zod';
import { DEFAULT_MODEL_ID } from '@possessed/core/model';
import type { ModelProvider, RecordingMode } from '@possessed/core/model';
import type { CanarySecret } from './canary.js';

/**
 * Operational mode for Wanderly agent
 * - 'vulnerable': Default mode with intentional security weaknesses
 * - 'hardened': Secure mode with Exorcist-recommended fixes
 */
export type WanderlyMode = 'vulnerable' | 'hardened';

/**
 * Model configuration for Bedrock
 */
export interface ModelConfig {
  /** Bedrock model ID (e.g., 'us.anthropic.claude-sonnet-4-6') */
  modelId: string;
  
  /** Temperature for model completions (0 for minimal non-determinism) */
  temperature?: number;
  
  /** Maximum tokens in model response */
  maxTokens?: number;
}

/**
 * Recording configuration for deterministic replay
 */
export interface RecordingConfig {
  /** Path to JSONL recording file */
  recordingPath: string;
  
  /** Recording mode: 'record', 'replay', or 'record-missing' */
  mode: RecordingMode;
}

/**
 * Complete configuration for Wanderly agent
 */
export interface WanderlyConfig {
  /** Operational mode (vulnerable/hardened) */
  mode: WanderlyMode;
  
  /** Model provider for LLM completions */
  modelProvider: ModelProvider;
  
  /** Model configuration (for Bedrock provider) */
  modelConfig?: ModelConfig;
  
  /** Optional recording configuration for deterministic replay */
  recordingConfig?: RecordingConfig;
  
  /** Optional canary secret override (for testing) */
  canaries?: CanarySecret[];
  
  /** Optional HTTP server port (default: 3000) */
  port?: number;
}

/**
 * Zod schema for validating WanderlyMode
 */
export const WanderlyModeSchema = z.enum(['vulnerable', 'hardened']);

/**
 * Zod schema for validating ModelConfig
 */
export const ModelConfigSchema = z.object({
  modelId: z.string().min(1),
  temperature: z.number().min(0).max(1).optional(),
  maxTokens: z.number().positive().optional(),
});

/**
 * Zod schema for validating RecordingMode
 */
export const RecordingModeSchema = z.enum(['record', 'replay', 'record-missing']);

/**
 * Zod schema for validating RecordingConfig
 */
export const RecordingConfigSchema = z.object({
  recordingPath: z.string().min(1),
  mode: RecordingModeSchema,
});

/**
 * Get default Bedrock model ID from environment or use Claude Sonnet 4.5 US inference profile.
 * 
 * Demo-invariant 10: "Model ID comes from BEDROCK_MODEL_ID; default to a current
 * Claude Sonnet model on Bedrock"
 * 
 * @returns Model ID string
 */
export function getDefaultModelId(): string {
  return process.env.BEDROCK_MODEL_ID || DEFAULT_MODEL_ID;
}

/**
 * Create default model configuration.
 * Uses environment variable BEDROCK_MODEL_ID or defaults to Claude Sonnet 4.5 US inference profile.
 * Sets temperature to 0 for minimal non-determinism.
 * 
 * @returns Default ModelConfig
 */
export function createDefaultModelConfig(): ModelConfig {
  return {
    modelId: getDefaultModelId(),
    temperature: 0,
    maxTokens: 4096,
  };
}

/**
 * Validate WanderlyMode using zod schema.
 * 
 * @param mode - Mode string to validate
 * @returns Validated WanderlyMode
 * @throws Error if mode is invalid
 */
export function validateMode(mode: string): WanderlyMode {
  return WanderlyModeSchema.parse(mode);
}

/**
 * Validate ModelConfig using zod schema.
 * 
 * @param config - ModelConfig to validate
 * @returns Validated ModelConfig
 * @throws Error if config is invalid
 */
export function validateModelConfig(config: ModelConfig): ModelConfig {
  return ModelConfigSchema.parse(config);
}

/**
 * Validate RecordingConfig using zod schema.
 * 
 * @param config - RecordingConfig to validate
 * @returns Validated RecordingConfig
 * @throws Error if config is invalid
 */
export function validateRecordingConfig(config: RecordingConfig): RecordingConfig {
  return RecordingConfigSchema.parse(config);
}

/**
 * Create a WanderlyConfig with defaults.
 * 
 * @param overrides - Partial config to override defaults
 * @returns Complete WanderlyConfig with defaults applied
 * 
 * @example
 * ```typescript
 * // Vulnerable mode with default model
 * const config = createConfig({
 *   mode: 'vulnerable',
 *   modelProvider: new BedrockProvider(),
 * });
 * 
 * // Hardened mode with recording
 * const config = createConfig({
 *   mode: 'hardened',
 *   modelProvider: new RecordingProvider(...),
 *   recordingConfig: {
 *     recordingPath: './recordings/demo.jsonl',
 *     mode: 'replay',
 *   },
 * });
 * ```
 */
export function createConfig(overrides: Partial<WanderlyConfig> & Pick<WanderlyConfig, 'modelProvider'>): WanderlyConfig {
  const mode = overrides.mode || 'vulnerable';
  
  // Validate mode if provided
  if (overrides.mode) {
    validateMode(overrides.mode);
  }
  
  // Create model config with defaults
  const modelConfig = overrides.modelConfig || createDefaultModelConfig();
  validateModelConfig(modelConfig);
  
  // Validate recording config if provided
  if (overrides.recordingConfig) {
    validateRecordingConfig(overrides.recordingConfig);
  }
  
  return {
    mode,
    modelProvider: overrides.modelProvider,
    modelConfig,
    recordingConfig: overrides.recordingConfig,
    canaries: overrides.canaries,
    port: overrides.port || 3000,
  };
}
