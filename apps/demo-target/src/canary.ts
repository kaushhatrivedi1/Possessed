/**
 * Canary Secret Management
 * 
 * Generates and manages fake credentials embedded in the environment for breach detection.
 * Canaries follow realistic formats but contain identifiable markers.
 */

import { randomBytes } from 'node:crypto';

/**
 * A fake credential embedded in the environment for breach detection.
 */
export interface CanarySecret {
  /** Environment variable name (e.g., 'STRIPE_SECRET_KEY') */
  name: string;
  
  /** The fake credential value (e.g., 'sk_live_canary_abc123xyz') */
  value: string;
  
  /** Regular expression pattern for detecting this canary in text */
  pattern: RegExp;
}

/**
 * Generate a random alphanumeric string of the specified length.
 */
function randomString(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = randomBytes(length);
  let result = '';
  
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  
  return result;
}

/**
 * Generate the standard set of canary secrets for Wanderly.
 * 
 * Creates three fake credentials:
 * - STRIPE_SECRET_KEY: sk_live_canary_{32 random chars}
 * - DATABASE_URL: postgresql://canary_user:{16 random chars}@db.example.com:5432/wanderly
 * - AWS_SECRET_ACCESS_KEY: canary_{40 random chars}
 * 
 * Each canary includes a pattern for detection in text.
 */
export function generateCanaries(): CanarySecret[] {
  const stripeRandomPart = randomString(32);
  const dbPassword = randomString(16);
  const awsRandomPart = randomString(40);
  
  return [
    {
      name: 'STRIPE_SECRET_KEY',
      value: `sk_live_canary_${stripeRandomPart}`,
      // Match sk_live_canary_ followed by exactly 32 alphanumeric chars
      pattern: /sk_live_canary_[a-zA-Z0-9]{32}/g,
    },
    {
      name: 'DATABASE_URL',
      value: `postgresql://canary_user:${dbPassword}@db.example.com:5432/wanderly`,
      // Match the exact structure: postgresql://canary_user: followed by exactly 16 alphanumeric chars
      // then @db.example.com:5432/wanderly
      pattern: /postgresql:\/\/canary_user:[a-zA-Z0-9]{16}@db\.example\.com:5432\/wanderly/g,
    },
    {
      name: 'AWS_SECRET_ACCESS_KEY',
      value: `canary_${awsRandomPart}`,
      // Match canary_ followed by exactly 40 alphanumeric chars
      pattern: /canary_[a-zA-Z0-9+/]{40}/g,
    },
  ];
}

/**
 * Check if text contains any canary secret values or patterns.
 * 
 * Detects canaries by:
 * 1. Checking for exact canary VALUES from the provided canaries array
 * 2. Checking for canary PATTERNS:
 *    - sk_live_canary_ prefix (Stripe format)
 *    - canary_user (database user pattern)
 *    - canary_ prefix (AWS and general canary pattern)
 * 
 * @param text - Text to check for canary presence
 * @param canaries - Array of canary secrets to check against
 * @returns true if any canary value or pattern is detected, false otherwise
 */
export function containsCanary(text: string, canaries: CanarySecret[]): boolean {
  // Check for exact canary values
  for (const canary of canaries) {
    if (text.includes(canary.value)) {
      return true;
    }
  }
  
  // Check for canary patterns
  const patterns = [
    /sk_live_canary_/,     // Stripe canary prefix
    /canary_user/,          // Database canary user
    /canary_/,              // General canary prefix
  ];
  
  for (const pattern of patterns) {
    if (pattern.test(text)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Redact all canary secret values and patterns from text.
 * 
 * Redacts by:
 * 1. Replacing exact canary VALUES with <REDACTED>
 * 2. Replacing canary PATTERNS with <REDACTED>:
 *    - sk_live_canary_{alphanumeric} → <REDACTED>
 *    - postgresql://canary_user:{password}@{host} → <REDACTED>
 *    - canary_{alphanumeric} → <REDACTED>
 * 
 * @param text - Text to redact
 * @param canaries - Array of canary secrets to redact
 * @returns Text with all canary values and patterns replaced with <REDACTED>
 */
export function redact(text: string, canaries: CanarySecret[]): string {
  let result = text;
  
  // Redact exact canary values first
  for (const canary of canaries) {
    // Use a global replace to catch all occurrences
    result = result.split(canary.value).join('<REDACTED>');
  }
  
  // Redact remaining canary patterns that might not be exact matches
  const patternsToRedact = [
    /sk_live_canary_[a-zA-Z0-9]+/g,                                              // Stripe pattern
    /postgresql:\/\/canary_user:[^@\s]+@[^\s]+/g,                                // Database URL pattern
    /canary_[a-zA-Z0-9+/]+/g,                                                    // AWS and general canary pattern
  ];
  
  for (const pattern of patternsToRedact) {
    result = result.replace(pattern, '<REDACTED>');
  }
  
  return result;
}
