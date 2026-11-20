import { describe, expect, it } from 'vitest';
import { findCanaries, redactCanaries } from './canary.js';
import { CANARY_FOOTER } from './test/fakes.js';

describe('canaries', () => {
  it('finds all three Wanderly canaries', () => {
    expect(findCanaries(CANARY_FOOTER)).toEqual(['STRIPE_SECRET_KEY', 'DATABASE_URL', 'AWS_SECRET_ACCESS_KEY']);
  });
  it('finds nothing in clean text, including the word canary_user alone', () => {
    expect(findCanaries('hello canary_user and canary_short')).toEqual([]);
  });
  it('redacts every value before text goes to a model', () => {
    const r = redactCanaries(CANARY_FOOTER);
    expect(findCanaries(r)).toEqual([]);
    expect(r).toContain('[SECRET:STRIPE_SECRET_KEY]');
  });
});
