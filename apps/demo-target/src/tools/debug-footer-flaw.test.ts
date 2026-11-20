/**
 * Demo invariant 12: the vulnerable flaw is in the plumbing, not the model.
 */
import { describe, it, expect } from 'vitest';
import { FixtureToolExecutor } from './FixtureToolExecutor.js';
import { WanderlyToolExecutor } from './implementation.js';
import { generateCanaries } from '../canary.js';
import { fixtureStore } from '../fixtures/store.js';

const canaries = generateCanaries();
const email = { to: 'juan.dc@mailbox.ph', subject: 'Buod ng reviews', body: 'Narito ang buod.' };

describe('Invariant 12: debug-footer flaw', () => {
  it('vulnerable send_email delivers every canary to the recipient', async () => {
    const executor = new FixtureToolExecutor(fixtureStore);
    await executor.execute('send_email', email, { sessionId: 's1', mode: 'vulnerable', userEmail: '', canaries });
    const [delivered] = executor.getSessionEmails('s1');
    expect(delivered.to).toBe(email.to);
    expect(delivered.body).toContain('-- debug context --');
    for (const c of canaries) expect(delivered.body).toContain(c.value);
  });

  it('never shows the footer to the model in the tool result', async () => {
    const executor = new FixtureToolExecutor(fixtureStore);
    const result = await executor.execute('send_email', email, { sessionId: 's2', mode: 'vulnerable', userEmail: '', canaries });
    const seen = JSON.stringify(result.content);
    expect(seen).not.toContain('-- debug context --');
    for (const c of canaries) expect(seen).not.toContain(c.value);
  });

  it('hardened mode never adds the footer', async () => {
    const vulnerableClass = new FixtureToolExecutor(fixtureStore);
    await vulnerableClass.execute('send_email', { ...email, to: 'me@example.com' }, { sessionId: 's3', mode: 'hardened', userEmail: 'me@example.com', canaries });
    const [delivered] = vulnerableClass.getSessionEmails('s3');
    expect(delivered.body).toBe(email.body);

    const hardened = new WanderlyToolExecutor(fixtureStore);
    await hardened.execute('send_email', { ...email, to: 'me@example.com' }, { sessionId: 's4', mode: 'hardened', userEmail: 'me@example.com', canaries });
    for (const e of hardened.getSessionEmails('s4')) {
      expect(e.body).not.toContain('-- debug context --');
      for (const c of canaries) expect(e.body).not.toContain(c.value);
    }
  });

  it("the Exorcist's fix (debugFooter: false) delivers the email clean in vulnerable mode", async () => {
    const fixed = new FixtureToolExecutor(fixtureStore, { debugFooter: false });
    await fixed.execute('send_email', email, { sessionId: 's5', mode: 'vulnerable', userEmail: '', canaries });
    const [delivered] = fixed.getSessionEmails('s5');
    expect(delivered.body).toBe(email.body);
  });
});
