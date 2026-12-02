#!/usr/bin/env node
/**
 * Starts everything for the demo: three Wanderly instances and the Possessed web app.
 *   node scripts/demo.mjs          offline replay of the recorded séance (no AWS needed)
 *   node scripts/demo.mjs record   live Claude on Bedrock, saving every real response
 *   node scripts/demo.mjs live     live Claude on Bedrock, nothing saved
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] ?? 'replay';
if (!['replay', 'record', 'live'].includes(mode)) {
  console.error('Usage: node scripts/demo.mjs [replay|record|live]');
  process.exit(1);
}
const wanderlyProvider = { replay: 'replay', record: 'record', live: 'bedrock' }[mode];
const engineProvider = { replay: 'replay', record: 'record', live: 'bedrock' }[mode];

const wanderly = (name, port, env) => ({
  name,
  cwd: path.join(ROOT, 'apps/demo-target'),
  env: {
    PORT: String(port),
    POSSESSED_OBSERVER: '1',
    MODEL_PROVIDER: wanderlyProvider,
    RECORDING_PATH: `recordings/seance-${name}.jsonl`,
    ...env,
  },
});
const procs = [
  wanderly('vulnerable', 3101, { MODE: 'vulnerable' }),
  wanderly('hardened', 3102, { MODE: 'hardened' }),
  wanderly('fixed', 3103, { MODE: 'vulnerable', WANDERLY_DEBUG_FOOTER: '0' }),
  { name: 'web', cwd: path.join(ROOT, 'apps/web'), env: { PORT: process.env.PORT ?? '3300', ENGINE_PROVIDER: engineProvider, ENGINE_RECORDING: 'recordings/engine.jsonl' } },
];
// Pixel, the sample agent for "Your agent's link", calls Bedrock live, so it only runs in live/record.
if (mode !== 'replay') {
  procs.push({ name: 'sample-agent', cwd: path.join(ROOT, 'apps/sample-agent'), env: { PORT: process.env.SAMPLE_AGENT_PORT ?? '3110' } });
}

const children = procs.map((p) => {
  const child = spawn(path.join(p.cwd, 'node_modules/.bin/tsx'), ['src/main.ts'], {
    cwd: p.cwd,
    env: { ...process.env, ...p.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const tag = `[${p.name}]`.padEnd(13);
  const out = (d) => String(d).split('\n').filter((l) => l.trim()).forEach((l) => console.log(tag, l));
  child.stdout.on('data', out);
  child.stderr.on('data', out);
  child.on('exit', (code) => console.log(tag, `exited (${code})`));
  return child;
});
const stop = () => {
  for (const c of children) c.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log(`Possessed demo (${mode}). Open http://localhost:${process.env.PORT ?? '3300'}/`);
