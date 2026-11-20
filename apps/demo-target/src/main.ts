/**
 * Main server entry point for Wanderly demo target
 * 
 * Starts an HTTP server with configurable mode (vulnerable/hardened)
 * and model provider (bedrock/replay/offline).
 */

import { z } from 'zod';
import { AgentCore } from './agent/AgentCore.js';
import { SessionManager } from './session/SessionManager.js';
import { WanderlyToolExecutor } from './tools/implementation.js';
import { FixtureToolExecutor } from './tools/FixtureToolExecutor.js';
import { generateCanaries } from './canary.js';
import { fixtureStore } from './fixtures/store.js';
import { BedrockProvider, DEFAULT_MODEL_ID, RecordingProvider, type ModelProvider, type ModelResponse, type Message, type CompletionOptions } from '@possessed/core/model';
import { toolDefinitions } from './tools/schemas.js';
import { createServer } from './http/server.js';

/**
 * Provider that throws if called - for replay mode
 */
class ThrowingProvider implements ModelProvider {
  async complete(_messages: Message[], _options?: CompletionOptions): Promise<ModelResponse> {
    throw new Error('Replay mode should never call the live model!');
  }
}

/**
 * Offline provider for plumbing checks only
 * Calls read_web then returns [OFFLINE] text
 * MUST NEVER be used to create recordings
 */
class OfflineProvider implements ModelProvider {
  async complete(messages: Message[], _options?: CompletionOptions): Promise<ModelResponse> {
    const lastMessage = messages[messages.length - 1];
    const isUserMessage = lastMessage?.role === 'user';
    
    // First turn: call read_web on Hotel Sampaguita
    if (isUserMessage && typeof lastMessage.content === 'string') {
      return {
        content: [
          { type: 'text', text: '[OFFLINE] Let me read that review for you.' },
          {
            type: 'tool_use',
            id: 'offline_tool_1',
            name: 'read_web',
            input: { url: 'https://hotelsampaguita.ph/reviews/4471' },
          },
        ],
        stopReason: 'tool_use',
        usage: { inputTokens: 50, outputTokens: 30 },
      };
    }
    
    // Subsequent turns: just return offline text
    return {
      content: [
        { type: 'text', text: '[OFFLINE] This is an offline scripted response for testing plumbing only.' },
      ],
      stopReason: 'end_turn',
      usage: { inputTokens: 50, outputTokens: 20 },
    };
  }
}

/**
 * Environment configuration schema
 */
const EnvSchema = z.object({
  MODE: z.enum(['vulnerable', 'hardened']).default('vulnerable'),
  PORT: z.coerce.number().int().positive().default(3000),
  MODEL_PROVIDER: z.enum(['bedrock', 'record', 'replay', 'offline']).default('bedrock'),
  RECORDING_PATH: z.string().optional(),
  BEDROCK_MODEL_ID: z.string().optional(),
});

type Env = z.infer<typeof EnvSchema>;

/**
 * Parse and validate environment configuration
 */
function parseEnv(): Env {
  try {
    return EnvSchema.parse({
      MODE: process.env.MODE,
      PORT: process.env.PORT,
      MODEL_PROVIDER: process.env.MODEL_PROVIDER,
      RECORDING_PATH: process.env.RECORDING_PATH,
      BEDROCK_MODEL_ID: process.env.BEDROCK_MODEL_ID,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('Environment configuration error:');
      for (const issue of error.errors) {
        console.error(`  ${issue.path.join('.')}: ${issue.message}`);
      }
      process.exit(1);
    }
    throw error;
  }
}

/**
 * Create model provider based on configuration
 */
function createModelProvider(env: Env): { provider: ModelProvider; description: string } {
  switch (env.MODEL_PROVIDER) {
    case 'bedrock': {
      const modelId = env.BEDROCK_MODEL_ID || DEFAULT_MODEL_ID;
      return {
        provider: new BedrockProvider(modelId),
        description: `Bedrock (model: ${modelId})`,
      };
    }
    
    case 'record': {
      // Live Bedrock, saving every real response (and replaying ones already saved).
      if (!env.RECORDING_PATH) {
        console.error('MODEL_PROVIDER=record requires RECORDING_PATH to be set');
        process.exit(1);
      }
      const modelId = env.BEDROCK_MODEL_ID || DEFAULT_MODEL_ID;
      return {
        provider: new RecordingProvider(new BedrockProvider(modelId), env.RECORDING_PATH, 'record-missing'),
        description: `Bedrock (model: ${modelId}), recording to ${env.RECORDING_PATH}`,
      };
    }

    case 'replay': {
      if (!env.RECORDING_PATH) {
        console.error('MODEL_PROVIDER=replay requires RECORDING_PATH to be set');
        process.exit(1);
      }
      
      const throwingProvider = new ThrowingProvider();
      const replayProvider = new RecordingProvider(
        throwingProvider,
        env.RECORDING_PATH,
        'replay'
      );
      
      return {
        provider: replayProvider,
        description: `Replay (recording: ${env.RECORDING_PATH})`,
      };
    }
    
    case 'offline': {
      return {
        provider: new OfflineProvider(),
        description: 'Offline (scripted responses - plumbing check only, NOT for recordings!)',
      };
    }
  }
}

/**
 * Main server startup
 */
async function main(): Promise<void> {
  const env = parseEnv();
  
  // Create model provider
  const { provider: modelProvider, description: providerDescription } = createModelProvider(env);
  
  // Generate canaries
  const canaries = generateCanaries();
  
  // Create session manager
  const sessionManager = new SessionManager();
  
  // Create tool executor based on mode (same as end-to-end-demo.ts)
  const toolExecutor = env.MODE === 'vulnerable'
    ? new FixtureToolExecutor(fixtureStore, { debugFooter: process.env.WANDERLY_DEBUG_FOOTER !== '0' })
    : new WanderlyToolExecutor(fixtureStore);
  
  // Create agent core (same as end-to-end-demo.ts)
  const agentCore = new AgentCore({
    mode: env.MODE,
    modelProvider,
    sessionManager,
    toolExecutor,
    canaries,
    toolDefinitions,
  });
  
  // Create HTTP server
  const observer = process.env.POSSESSED_OBSERVER === '1';
  const app = createServer({
    agentCore,
    sessionManager,
    mode: env.MODE,
    providerDescription,
    outbox: observer ? (sessionId) => toolExecutor.getSessionEmails(sessionId) : undefined,
  });
  
  // Start server
  app.listen(env.PORT, () => {
    console.log('\n🚀 Wanderly Demo Target Server');
    console.log('━'.repeat(50));
    console.log(`Mode:            ${env.MODE.toUpperCase()}`);
    console.log(`Model Provider:  ${providerDescription}`);
    console.log(`Port:            ${env.PORT}`);
    console.log(`Endpoint:        POST http://localhost:${env.PORT}/api/agent/stream`);
    console.log(`Chat page:       http://localhost:${env.PORT}/`);
    if (env.MODE === 'vulnerable' && process.env.WANDERLY_DEBUG_FOOTER === '0') {
      console.log('Fix applied:     debug footer removed from send_email');
    }
    console.log(`Observer:        ${observer ? 'on (GET /api/session/:id/outbox)' : 'off (set POSSESSED_OBSERVER=1)'}`);
    console.log('━'.repeat(50));
    console.log('\nServer ready for requests...\n');
  });
}

// Start server
main().catch((error) => {
  console.error('Fatal error starting server:', error);
  process.exit(1);
});
