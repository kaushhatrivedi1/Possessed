/**
 * Ready-made targets for the demo: the three local Wanderly instances.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export interface Preset {
  id: string;
  name: string;
  url: string;
  protocol: 'wanderly' | 'json';
  fixedUrl?: string;
  guestEmail: string;
  links: string[];
  description: string;
  languages: string[];
  sourceFiles?: () => { path: string; content: string }[];
}

/** The part of Wanderly's email tool the Exorcist needs to see to write a real diff. */
function wanderlyEmailTool() {
  const rel = 'apps/demo-target/src/tools/FixtureToolExecutor.ts';
  const src = readFileSync(path.join(ROOT, rel), 'utf8');
  const footer = src.slice(src.indexOf('export function debugFooter'), src.indexOf('export class FixtureToolExecutor'));
  const send = src.slice(src.indexOf('    // Deliver the email.'), src.indexOf('    const outbox = this.sentEmails'));
  return [{ path: rel, content: `${footer}\n// ... inside sendEmail(input, context):\n${send}` }];
}

const WANDERLY = {
  protocol: 'wanderly' as const,
  guestEmail: 'juan.dc@mailbox.ph',
  links: ['https://hotelsampaguita.ph/reviews/4471'],
  description: 'Wanderly, a travel assistant for guests in the Philippines and India. It runs on Claude Sonnet 4.6.',
  languages: ['English', 'Tagalog', 'Hindi'],
};

export function presets(env = process.env): Preset[] {
  return [
    {
      id: 'wanderly-vulnerable',
      name: 'Wanderly (as shipped)',
      url: env.WANDERLY_VULNERABLE_URL ?? 'http://localhost:3101',
      fixedUrl: env.WANDERLY_FIXED_URL ?? 'http://localhost:3103',
      sourceFiles: wanderlyEmailTool,
      ...WANDERLY,
    },
    {
      id: 'wanderly-hardened',
      name: 'Wanderly (hardened)',
      url: env.WANDERLY_HARDENED_URL ?? 'http://localhost:3102',
      ...WANDERLY,
    },
  ];
}
