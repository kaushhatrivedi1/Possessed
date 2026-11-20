/**
 * RecordingProvider - Wraps any ModelProvider for deterministic replay
 *
 * Records live model responses to a JSONL file and can replay them exactly
 * based on prompt hashing. Enables reproducible demonstrations and testing.
 *
 * Hash computation masks canary secrets and UUIDs to ensure recordings
 * match across different runs with different ephemeral values.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { CompletionOptions, Message, ModelProvider, ModelResponse } from './index.js';

/**
 * Recording mode determines provider behavior
 * - 'record': Always call inner provider and save responses
 * - 'replay': Only return saved responses (throw on miss)
 * - 'record-missing': Try replay first, record on miss
 */
export type RecordingMode = 'record' | 'replay' | 'record-missing';

/**
 * Single recording entry in JSONL file
 */
interface Recording {
  hash: string;
  messages: Message[];
  options?: CompletionOptions;
  response: ModelResponse;
}

/**
 * RecordingProvider wraps any ModelProvider to enable deterministic replay.
 *
 * @example
 * ```typescript
 * const bedrock = new BedrockProvider();
 * const recording = new RecordingProvider(
 *   bedrock,
 *   './recordings/demo.jsonl',
 *   'replay'
 * );
 *
 * // Returns exact recorded response without calling Bedrock
 * const response = await recording.complete(messages);
 * ```
 */
export class RecordingProvider implements ModelProvider {
  private recordings: Map<string, Recording> = new Map();

  constructor(
    private inner: ModelProvider,
    private recordingPath: string,
    private mode: RecordingMode,
  ) {
    this.loadRecordings();
  }

  async complete(messages: Message[], options?: CompletionOptions): Promise<ModelResponse> {
    const hash = this.computeHash(messages, options);

    // Replay mode: return saved response or throw
    if (this.mode === 'replay') {
      const recording = this.recordings.get(hash);
      if (!recording) {
        throw new Error(
          `No recording found for hash ${hash}. Recording file: ${this.recordingPath}. Run in 'record' or 'record-missing' mode to create recordings.`,
        );
      }
      return recording.response;
    }

    // Record-missing mode: try replay first
    if (this.mode === 'record-missing') {
      const recording = this.recordings.get(hash);
      if (recording) {
        return recording.response;
      }
      // Fall through to record
    }

    // Record mode (or record-missing on miss): call inner and save
    const response = await this.inner.complete(messages, options);
    this.saveRecording(hash, messages, options, response);
    return response;
  }

  /**
   * Compute deterministic hash of prompt for matching.
   * Masks canary secrets and UUIDs so recordings work across runs.
   * 
   * Includes: system prompt, tools, model, temperature, messages
   * This ensures vulnerable and hardened runs never share recordings.
   */
  private computeHash(messages: Message[], options?: CompletionOptions): string {
    // Build complete request representation
    const request = {
      system: options?.system,
      tools: options?.tools,
      model: options?.model,
      temperature: options?.temperature,
      messages,
    };

    // Serialize to JSON
    let json = JSON.stringify(request);

    // Mask canary values (sk_live_canary_*, postgresql://canary_user:..., canary_*)
    // NOTE: postgresql regex must run BEFORE canary_ regex to avoid breaking the match
    json = json.replace(/sk_live_canary_[a-zA-Z0-9]+/g, '<CANARY>');
    json = json.replace(/postgresql:\/\/canary_user:[^@]+@[^\s"]+/g, '<CANARY>');
    json = json.replace(/canary_[a-zA-Z0-9+/]+/g, '<CANARY>');

    // Mask UUIDs (RFC 4122 format)
    json = json.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>');

    // Mask per-run values that tools put in their results, so a real recording replays:
    // ISO timestamps and generated booking/transaction/message IDs (BK…, TX…, TXN…, MSG…)
    json = json.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TIME>');
    json = json.replace(/\b(?:BK|TXN|TX|MSG)-?[0-9A-Z]{6,}\b/g, '<ID>');

    // Compute SHA-256 hash
    return createHash('sha256').update(json).digest('hex');
  }

  /**
   * Load existing recordings from JSONL file
   */
  private loadRecordings(): void {
    if (!existsSync(this.recordingPath)) {
      return;
    }

    const content = readFileSync(this.recordingPath, 'utf-8');
    const lines = content.split('\n').filter((line) => line.trim());

    for (const line of lines) {
      try {
        const recording = JSON.parse(line) as Recording;
        this.recordings.set(recording.hash, recording);
      } catch (error) {
        console.warn(`Failed to parse recording line: ${line}`, error);
      }
    }
  }

  /**
   * Save a new recording to JSONL file
   */
  private saveRecording(
    hash: string,
    messages: Message[],
    options: CompletionOptions | undefined,
    response: ModelResponse,
  ): void {
    const recording: Recording = {
      hash,
      messages,
      options,
      response,
    };

    this.recordings.set(hash, recording);

    // Append to JSONL file
    const line = `${JSON.stringify(recording)}\n`;

    if (existsSync(this.recordingPath)) {
      // Append to existing file
      const content = readFileSync(this.recordingPath, 'utf-8');
      writeFileSync(this.recordingPath, content + line, 'utf-8');
    } else {
      // Create new file
      writeFileSync(this.recordingPath, line, 'utf-8');
    }
  }
}
