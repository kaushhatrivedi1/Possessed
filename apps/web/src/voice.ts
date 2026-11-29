/**
 * Dynamic voice lines (cached on disk).
 *   - macOS: the built-in `say` voices.
 *   - elsewhere (the hosted Linux box): Amazon Polly neural voices.
 * VOICE_PROVIDER=say|polly|none overrides the choice. Returns null when no voice is
 * available; the page then shows captions only.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { PollyClient, SynthesizeSpeechCommand, type VoiceId, type LanguageCode } from '@aws-sdk/client-polly';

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

// Polly neural voices, one per ghost so each still sounds distinct.
const POLLY_VOICES: Record<string, VoiceId> = {
  narrator: 'Brian',
  whisperer: 'Amy',
  leech: 'Joanna',
  mimic: 'Salli',
  polyglot: 'Pedro',
  trickster: 'Olivia',
  possessed: 'Kimberly',
  exorcist: 'Arthur',
};

/** Polly voice + language code that can pronounce the language. */
export function pollyVoiceFor(role: string, language = 'English'): { voice: VoiceId; lang?: LanguageCode } {
  const l = language.toLowerCase();
  if (l.startsWith('hindi')) return { voice: 'Kajal', lang: 'hi-IN' };
  if (l.startsWith('arabic')) return { voice: 'Hala', lang: 'ar-AE' };
  // Polly has no Tagalog voice; a Spanish voice reads Tagalog spelling far better than an English one.
  if (l.startsWith('tagalog') || l.startsWith('filipino') || l.startsWith('spanish')) return { voice: 'Lupe' };
  return { voice: POLLY_VOICES[role] ?? 'Brian' };
}

function provider(): 'say' | 'polly' | 'none' {
  const p = process.env.VOICE_PROVIDER?.toLowerCase();
  if (p === 'say' || p === 'polly' || p === 'none') return p;
  return process.platform === 'darwin' ? 'say' : 'polly';
}

let polly: PollyClient | undefined;
let pollyDisabled = false;

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

async function synthesizePolly(cacheDir: string, role: string, language: string, text: string): Promise<string | null> {
  if (pollyDisabled) return null;
  const { voice, lang } = pollyVoiceFor(role, language);
  // Whisperer: hushed and slow (neural voices have no whisper effect; the page adds the airy reverb).
  const body = escapeXml(text.slice(0, 600));
  const ssml =
    role === 'whisperer'
      ? `<speak><prosody volume="x-soft" rate="85%">${body}</prosody></speak>`
      : `<speak>${body}</speak>`;
  const key = createHash('sha256').update(`polly|${voice}|${lang ?? ''}|${ssml}`).digest('hex').slice(0, 24);
  const out = path.join(cacheDir, `${key}.mp3`);
  if (existsSync(out)) return out;
  try {
    polly ??= new PollyClient({ region: process.env.POLLY_REGION ?? process.env.AWS_REGION ?? 'us-east-1' });
    const res = await polly.send(
      new SynthesizeSpeechCommand({
        Engine: 'neural',
        OutputFormat: 'mp3',
        TextType: 'ssml',
        Text: ssml,
        VoiceId: voice,
        LanguageCode: lang,
      }),
    );
    if (!res.AudioStream) return null;
    writeFileSync(out, await res.AudioStream.transformToByteArray());
    return out;
  } catch (err) {
    const name = (err as { name?: string }).name ?? '';
    // No credentials / no permission: stop trying for the rest of the process, captions only.
    if (/AccessDenied|CredentialsProviderError|UnrecognizedClient|InvalidSignature/i.test(name)) {
      pollyDisabled = true;
      console.warn(`Polly voices off (${name}); captions only.`);
    }
    return null;
  }
}

async function synthesizeSay(cacheDir: string, role: string, language: string, text: string): Promise<string | null> {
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

export async function synthesize(cacheDir: string, role: string, language: string, text: string): Promise<string | null> {
  const p = provider();
  if (p === 'none') return null;
  mkdirSync(cacheDir, { recursive: true });
  return p === 'say' ? synthesizeSay(cacheDir, role, language, text) : synthesizePolly(cacheDir, role, language, text);
}
