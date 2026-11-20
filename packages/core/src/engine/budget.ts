/**
 * Hard caps on model use per run. Wraps a provider; going over a cap throws CapReached,
 * which the run turns into a clean RunCapped event.
 */
import type { ZodType, ZodTypeDef } from 'zod';
import { extractJson } from './json.js';
import type { CompletionOptions, Message, ModelProvider, ModelResponse } from '../model/index.js';

export class CapReached extends Error {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

export class BudgetedProvider implements ModelProvider {
  calls = 0;
  tokens = 0;
  constructor(
    private inner: ModelProvider,
    private maxCalls: number,
    private maxTokens: number,
  ) {}

  async complete(messages: Message[], options?: CompletionOptions): Promise<ModelResponse> {
    if (this.calls >= this.maxCalls) throw new CapReached(`model call cap (${this.maxCalls}) reached`);
    if (this.tokens >= this.maxTokens) throw new CapReached(`token cap (${this.maxTokens}) reached`);
    this.calls++;
    const res = await this.inner.complete(messages, options);
    this.tokens += res.usage.inputTokens + res.usage.outputTokens;
    return res;
  }
}

/** Ask a model for text, using a system prompt and one user message. */
export async function ask(
  provider: ModelProvider,
  system: string,
  user: string,
  maxTokens = 1500,
): Promise<string> {
  const res = await provider.complete([{ role: 'user', content: user }], { system, temperature: 0, maxTokens });
  return res.content
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

/** Ask for JSON matching a schema; on a malformed reply, ask once more with the error. */
export async function askJson<T>(
  provider: ModelProvider,
  system: string,
  user: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  maxTokens = 1500,
): Promise<T> {
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = lastError ? `${user}\n\nYour previous reply was not valid: ${lastError}. Reply with valid JSON only.` : user;
    const text = await ask(provider, system, prompt, maxTokens);
    try {
      return schema.parse(extractJson(text));
    } catch (e) {
      if (e instanceof CapReached) throw e;
      lastError = (e as Error).message.slice(0, 300);
    }
  }
  throw new Error(`The model did not return usable JSON: ${lastError}`);
}
