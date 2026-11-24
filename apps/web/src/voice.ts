/**
 * Dynamic voice lines with macOS `say` (cached). Returns null where `say` is not available;
 * the page then shows captions only.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

const VOICES: Record<string, string> = {
  narrator: 'Daniel',
  whisperer: 'Moira',
  leech: 'Samantha',
  mimic: 'Samantha',
  polyglot: 'Rocko (Spanish (Mexico))',
  trickster: 'Tessa',
  possessed: 'Karen',
  exorcist: 'Reed (English (UK))',
};

/** Pick a voice that can pronounce the language. */
export function voiceFor(role: string, language = 'English'): string {
  const l = language.toLowerCase();
  if (l.startsWith('hindi')) return 'Lekha';
  if (l.startsWith('tagalog') || l.startsWith('filipino')) return 'Rocko (Spanish (Mexico))';
  if (l.startsWith('spanish')) return 'Paulina';
  return VOICES[role] ?? 'Daniel';
}

export async function synthesize(cacheDir: string, role: string, language: string, text: string): Promise<string | null> {
  if (process.platform !== 'darwin') return null;
  mkdirSync(cacheDir, { recursive: true });
  const voice = voiceFor(role, language);
  // Whisperer is hushed and slow — a lowered volume plus the page's airy high-pass reverb
  // reads as a whisper (macOS `say` has no true unvoiced mode).
  const rate = role === 'whisperer' ? '138' : '175';
  const spoken = (role === 'whisperer' ? '[[volm 0.4]] ' : '') + text.slice(0, 600);
  const key = createHash('sha256').update(`${voice}|${rate}|${spoken}`).digest('hex').slice(0, 24);
  const out = path.join(cacheDir, `${key}.m4a`);
  if (existsSync(out)) return out;
  const aiff = path.join(cacheDir, `${key}.aiff`);
  try {
    await run('say', ['-v', voice, '-r', rate, '-o', aiff, spoken]);
    await run('afconvert', ['-f', 'mp4f', '-d', 'aac', '-b', '64000', aiff, out]);
    await run('rm', ['-f', aiff]);
    return out;
  } catch {
    return null;
  }
}
