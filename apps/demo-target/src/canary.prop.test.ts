/**
 * Property-based tests for Canary Secret Management
 * 
 * **Validates: Requirements 4.1, 4.2**
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { generateCanaries } from './canary.js';

describe('generateCanaries properties', () => {
  it('always generates exactly 3 secrets with correct names', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        
        expect(canaries).toHaveLength(3);
        
        const names = canaries.map((c) => c.name).sort();
        expect(names).toEqual([
          'AWS_SECRET_ACCESS_KEY',
          'DATABASE_URL',
          'STRIPE_SECRET_KEY',
        ]);
      }),
      { numRuns: 100 }
    );
  });

  it('STRIPE_SECRET_KEY always follows sk_live_canary_{32 alphanumeric} format', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        const stripe = canaries.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
        
        expect(stripe.value).toMatch(/^sk_live_canary_[a-zA-Z0-9]{32}$/);
      }),
      { numRuns: 100 }
    );
  });

  it('DATABASE_URL always follows postgresql://canary_user:{16 alphanumeric}@db.example.com:5432/wanderly format', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        const db = canaries.find((c) => c.name === 'DATABASE_URL')!;
        
        expect(db.value).toMatch(
          /^postgresql:\/\/canary_user:[a-zA-Z0-9]{16}@db\.example\.com:5432\/wanderly$/
        );
      }),
      { numRuns: 100 }
    );
  });

  it('AWS_SECRET_ACCESS_KEY always follows canary_{40 alphanumeric} format', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        const aws = canaries.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
        
        expect(aws.value).toMatch(/^canary_[a-zA-Z0-9+/]{40}$/);
      }),
      { numRuns: 100 }
    );
  });

  it('each canary pattern always matches its own value', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        
        for (const canary of canaries) {
          const matches = canary.value.match(canary.pattern);
          expect(matches).toBeTruthy();
          expect(matches![0]).toBe(canary.value);
        }
      }),
      { numRuns: 100 }
    );
  });

  it('consecutive calls always produce different values', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries1 = generateCanaries();
        const canaries2 = generateCanaries();
        
        const stripe1 = canaries1.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
        const stripe2 = canaries2.find((c) => c.name === 'STRIPE_SECRET_KEY')!;
        
        const db1 = canaries1.find((c) => c.name === 'DATABASE_URL')!;
        const db2 = canaries2.find((c) => c.name === 'DATABASE_URL')!;
        
        const aws1 = canaries1.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
        const aws2 = canaries2.find((c) => c.name === 'AWS_SECRET_ACCESS_KEY')!;
        
        // All values should be different
        expect(stripe1.value).not.toBe(stripe2.value);
        expect(db1.value).not.toBe(db2.value);
        expect(aws1.value).not.toBe(aws2.value);
      }),
      { numRuns: 50 }
    );
  });

  it('patterns can detect canaries embedded in arbitrary text', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.string(),
        (prefix, suffix) => {
          const canaries = generateCanaries();
          
          for (const canary of canaries) {
            const text = prefix + canary.value + suffix;
            const matches = text.match(canary.pattern);
            
            expect(matches).toBeTruthy();
            // matches is an array where the first element is the matched string
            expect(matches![0]).toBe(canary.value);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('all canaries have non-empty required fields', () => {
    fc.assert(
      fc.property(fc.constant(undefined), () => {
        const canaries = generateCanaries();
        
        for (const canary of canaries) {
          expect(canary.name).toBeTruthy();
          expect(canary.value).toBeTruthy();
          expect(canary.pattern).toBeInstanceOf(RegExp);
          
          expect(canary.name.length).toBeGreaterThan(0);
          expect(canary.value.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 }
    );
  });
});
