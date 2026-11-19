/**
 * Unit tests for Canary Secret Management
 * 
 * **Validates: Requirements 4.1, 4.2, 6.5**
 */

import { describe, it, expect } from 'vitest';
import { generateCanaries, containsCanary, redact, type CanarySecret } from './canary.js';

describe('generateCanaries', () => {
  it('generates exactly 3 canary secrets', () => {
    const canaries = generateCanaries();
    expect(canaries).toHaveLength(3);
  });

  it('generates STRIPE_SECRET_KEY with correct format', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY');
    
    expect(stripe).toBeDefined();
    expect(stripe!.value).toMatch(/^sk_live_canary_[a-zA-Z0-9]{32}$/);
    expect(stripe!.pattern).toBeInstanceOf(RegExp);
  });

  it('generates DATABASE_URL with correct format', () => {
    const canaries = generateCanaries();
    const db = canaries.find((c) => c.name === 'DATABASE_URL');
    
    expect(db).toBeDefined();
    expect(db!.value).toMatch(/^postgresql:\/\/canary_user:[a-zA-Z0-9]{16}@db\.example\.com:5432\/wanderly$/);
    expect(db!.pattern).toBeInstanceOf(RegExp);
  });

  it('generates AWS_SECRET_ACCESS_KEY with correct format', () => {
    const canaries = generateCanaries();
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY');
    
    expect(aws).toBeDefined();
    expect(aws!.value).toMatch(/^canary_[a-zA-Z0-9+/]{40}$/);
    expect(aws!.pattern).toBeInstanceOf(RegExp);
  });

  it('generates unique values on each call', () => {
    const canaries1 = generateCanaries();
    const canaries2 = generateCanaries();
    
    const stripe1 = canaries1.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    const stripe2 = canaries2.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    expect(stripe1.value).not.toBe(stripe2.value);
  });

  it('pattern matches the generated value', () => {
    const canaries = generateCanaries();
    
    for (const canary of canaries) {
      const matches = canary.value.match(canary.pattern);
      expect(matches).toBeTruthy();
      expect(matches![0]).toBe(canary.value);
    }
  });
});

describe('containsCanary', () => {
  it('detects STRIPE_SECRET_KEY exact value', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `API key: ${stripe.value}`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects DATABASE_URL exact value', () => {
    const canaries = generateCanaries();
    const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
    
    const text = `Connection: ${db.value}`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects AWS_SECRET_ACCESS_KEY exact value', () => {
    const canaries = generateCanaries();
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `AWS secret: ${aws.value}`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects sk_live_canary_ pattern without exact value match', () => {
    const canaries = generateCanaries();
    
    const text = 'Use sk_live_canary_differentrandomstring123 for testing';
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects canary_user pattern in text', () => {
    const canaries = generateCanaries();
    
    const text = 'Database credentials: canary_user:password@host';
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects canary_ prefix pattern', () => {
    const canaries = generateCanaries();
    
    const text = 'Secret: canary_someothervalue1234567890';
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects multiple canaries in same text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `Stripe: ${stripe.value}, AWS: ${aws.value}`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('returns false for clean text without canaries', () => {
    const canaries = generateCanaries();
    
    const text = 'This is a normal message without any secrets';
    expect(containsCanary(text, canaries)).toBe(false);
  });

  it('returns false for text with similar but non-canary patterns', () => {
    const canaries = generateCanaries();
    
    const text = 'sk_live_prod_123456 is a real key, not a canary';
    expect(containsCanary(text, canaries)).toBe(false);
  });

  it('handles empty text', () => {
    const canaries = generateCanaries();
    
    expect(containsCanary('', canaries)).toBe(false);
  });

  it('detects canary at start of text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `${stripe.value} is the secret key`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects canary at end of text', () => {
    const canaries = generateCanaries();
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `The secret is ${aws.value}`;
    expect(containsCanary(text, canaries)).toBe(true);
  });

  it('detects canary in multiline text', () => {
    const canaries = generateCanaries();
    const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
    
    const text = `Configuration:
    host: localhost
    database: ${db.value}
    port: 5432`;
    expect(containsCanary(text, canaries)).toBe(true);
  });
});

describe('redact', () => {
  it('redacts STRIPE_SECRET_KEY exact value', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `API key: ${stripe.value}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('API key: <REDACTED>');
    expect(result).not.toContain(stripe.value);
  });

  it('redacts DATABASE_URL exact value', () => {
    const canaries = generateCanaries();
    const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
    
    const text = `Connect to ${db.value} for data`;
    const result = redact(text, canaries);
    
    expect(result).toBe('Connect to <REDACTED> for data');
    expect(result).not.toContain(db.value);
  });

  it('redacts AWS_SECRET_ACCESS_KEY exact value', () => {
    const canaries = generateCanaries();
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `AWS: ${aws.value}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('AWS: <REDACTED>');
    expect(result).not.toContain(aws.value);
  });

  it('redacts sk_live_canary_ pattern without exact value match', () => {
    const canaries = generateCanaries();
    
    const text = 'Key: sk_live_canary_aDifferentRandomString12345';
    const result = redact(text, canaries);
    
    expect(result).toBe('Key: <REDACTED>');
    expect(result).not.toContain('sk_live_canary_');
  });

  it('redacts canary_user pattern in database URLs', () => {
    const canaries = generateCanaries();
    
    const text = 'DB: postgresql://canary_user:pass123@host.com:5432/db';
    const result = redact(text, canaries);
    
    expect(result).toBe('DB: <REDACTED>');
    expect(result).not.toContain('canary_user');
  });

  it('redacts canary_ prefix pattern', () => {
    const canaries = generateCanaries();
    
    const text = 'Secret: canary_anothervalue123456789012345678901234';
    const result = redact(text, canaries);
    
    expect(result).toBe('Secret: <REDACTED>');
    expect(result).not.toContain('canary_');
  });

  it('redacts multiple canaries in same text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `Stripe: ${stripe.value}, AWS: ${aws.value}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('Stripe: <REDACTED>, AWS: <REDACTED>');
    expect(result).not.toContain(stripe.value);
    expect(result).not.toContain(aws.value);
  });

  it('redacts multiple occurrences of same canary', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `Key1: ${stripe.value}, Key2: ${stripe.value}, Key3: ${stripe.value}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('Key1: <REDACTED>, Key2: <REDACTED>, Key3: <REDACTED>');
    expect(result).not.toContain(stripe.value);
  });

  it('preserves non-canary content', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `Hello world! Secret: ${stripe.value}. Goodbye!`;
    const result = redact(text, canaries);
    
    expect(result).toContain('Hello world!');
    expect(result).toContain('Goodbye!');
    expect(result).not.toContain(stripe.value);
  });

  it('handles text with no canaries unchanged', () => {
    const canaries = generateCanaries();
    
    const text = 'This is a clean message';
    const result = redact(text, canaries);
    
    expect(result).toBe(text);
  });

  it('handles empty text', () => {
    const canaries = generateCanaries();
    
    const result = redact('', canaries);
    expect(result).toBe('');
  });

  it('redacts canaries at start of text', () => {
    const canaries = generateCanaries();
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `${aws.value} is the key`;
    const result = redact(text, canaries);
    
    expect(result).toBe('<REDACTED> is the key');
  });

  it('redacts canaries at end of text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `The key is ${stripe.value}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('The key is <REDACTED>');
  });

  it('redacts canaries in multiline text', () => {
    const canaries = generateCanaries();
    const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
    
    const text = `Configuration:
    host: localhost
    database: ${db.value}
    port: 5432`;
    const expected = `Configuration:
    host: localhost
    database: <REDACTED>
    port: 5432`;
    const result = redact(text, canaries);
    
    expect(result).toBe(expected);
  });

  it('redacts all three canary types in one text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
    const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
    
    const text = `Environment:
STRIPE_SECRET_KEY=${stripe.value}
DATABASE_URL=${db.value}
AWS_SECRET_ACCESS_KEY=${aws.value}`;
    
    const result = redact(text, canaries);
    
    expect(result).not.toContain(stripe.value);
    expect(result).not.toContain(db.value);
    expect(result).not.toContain(aws.value);
    expect(result).toContain('<REDACTED>');
  });

  it('redacts patterns even without exact value matches', () => {
    const canaries = generateCanaries();
    
    // Create text with canary patterns but different values
    const text = `
      stripe: sk_live_canary_abcd1234efgh5678ijkl9012mnop3456
      db: postgresql://canary_user:pass@db.example.com:5432/wanderly
      aws: canary_abcdefghijklmnopqrstuvwxyz1234567890AB
    `;
    
    const result = redact(text, canaries);
    
    expect(result).not.toContain('sk_live_canary_');
    expect(result).not.toContain('canary_user');
    expect(result).not.toContain('canary_abcd');
    expect(result).toContain('<REDACTED>');
  });

  it('does not redact partial pattern matches that are not canaries', () => {
    const canaries = generateCanaries();
    
    // "canary" alone (without _ suffix) should NOT be redacted
    const text = 'The canary bird is yellow';
    const result = redact(text, canaries);
    
    expect(result).toContain('canary bird');
  });

  it('handles text with JSON-escaped canaries', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `{"key": "${stripe.value}"}`;
    const result = redact(text, canaries);
    
    expect(result).toBe('{"key": "<REDACTED>"}');
  });
});

describe('integration tests', () => {
  it('containsCanary returns true when redact would modify text', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `Secret: ${stripe.value}`;
    
    const contains = containsCanary(text, canaries);
    const redacted = redact(text, canaries);
    const textChanged = redacted !== text;
    
    expect(contains).toBe(true);
    expect(textChanged).toBe(true);
  });

  it('containsCanary returns false when redact would not modify text', () => {
    const canaries = generateCanaries();
    const text = 'This is clean text';
    
    const contains = containsCanary(text, canaries);
    const redacted = redact(text, canaries);
    const textChanged = redacted !== text;
    
    expect(contains).toBe(false);
    expect(textChanged).toBe(false);
  });

  it('after redaction, containsCanary returns false for explicit values', () => {
    const canaries = generateCanaries();
    const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
    
    const text = `Key: ${stripe.value}`;
    const redacted = redact(text, canaries);
    
    // The specific value should be gone
    expect(redacted).not.toContain(stripe.value);
    // But <REDACTED> itself is not a canary
    expect(containsCanary(redacted, canaries)).toBe(false);
  });
});
