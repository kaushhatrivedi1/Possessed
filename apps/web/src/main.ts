/**
 * Starts the Possessed web app.
 *   ENGINE_PROVIDER=bedrock  live Claude on Bedrock (default)
 *   ENGINE_PROVIDER=record   live, saving every response to ENGINE_RECORDING
 *   ENGINE_PROVIDER=replay   offline, only from ENGINE_RECORDING (never calls a live model)
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventStore } from '@possessed/core/engine';
import { AuthStore } from './auth.js';
import { BedrockProvider, type ModelProvider, RecordingProvider } from '@possessed/core/model';
import { presets } from './presets.js';
import { RunManager } from './runs.js';
import { createApp } from './server.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(HERE, '../.data');
mkdirSync(DATA, { recursive: true });

const mode = process.env.ENGINE_PROVIDER ?? 'bedrock';
const recording = path.resolve(HERE, '..', process.env.ENGINE_RECORDING ?? 'recordings/engine.jsonl');
const refuse: ModelProvider = {
  complete: async () => {
    throw new Error('This server only replays the recorded demo. To test your own agent, start it live: pnpm demo:live');
  },
};
const provider: ModelProvider =
  mode === 'replay'
    ? new RecordingProvider(refuse, recording, 'replay')
    : mode === 'record'
      ? new RecordingProvider(new BedrockProvider(), recording, 'record-missing')
      : new BedrockProvider(process.env.ENGINE_MODEL_ID);
// FIX_MODEL_ID: a stronger model for the exorcism only (a few calls), while the coven runs on a cheaper one.
const fixProvider: ModelProvider =
  mode === 'bedrock' && process.env.FIX_MODEL_ID ? new BedrockProvider(process.env.FIX_MODEL_ID) : provider;

const list = presets();
// JUDGE_PANEL=model-a,model-b adds extra judge models so a panel votes on each verdict.
// Off by default: the recorded demo replays with a single judge.
const judges =
  mode === 'bedrock' || mode === 'record'
    ? (process.env.JUDGE_PANEL ?? '').split(',').map((m) => m.trim()).filter(Boolean).map((m) => new BedrockProvider(m))
    : [];
const runs = new RunManager(new EventStore(path.join(DATA, 'possessed.db')), provider, list, undefined, judges, fixProvider);
const auth = new AuthStore(path.join(DATA, 'auth.db'));
const port = Number(process.env.PORT ?? 3300);
createApp({ runs, presets: list, mode, voiceCacheDir: path.join(DATA, 'voices'), auth }).listen(port, () => {
  console.log(`Possessed: http://localhost:${port}/  (engine: ${mode}${mode === 'bedrock' ? '' : `, ${recording}`})`);
});
