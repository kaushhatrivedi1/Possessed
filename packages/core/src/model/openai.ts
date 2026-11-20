/**
 * OpenAI Chat Completions as a ModelProvider (for testing agents built on GPT models).
 * The API key is passed in per run and never stored or logged.
 */
import type { CompletionOptions, ContentBlock, Message, ModelProvider, ModelResponse } from './index.js';

type OAIMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export function toOpenAIMessages(messages: Message[], system?: string): OAIMessage[] {
  const out: OAIMessage[] = system ? [{ role: 'system', content: system }] : [];
  for (const m of messages) {
    if (typeof m.content === 'string') {
      out.push({ role: m.role, content: m.content } as OAIMessage);
      continue;
    }
    if (m.role === 'assistant') {
      const text = m.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('');
      const calls = m.content.filter((b) => b.type === 'tool_use') as { id: string; name: string; input: unknown }[];
      out.push({
        role: 'assistant',
        content: text || null,
        ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } })) } : {}),
      });
      continue;
    }
    for (const b of m.content) {
      if (b.type === 'tool_result') out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: b.content });
      else if (b.type === 'text') out.push({ role: 'user', content: b.text });
    }
  }
  return out;
}

export class OpenAIProvider implements ModelProvider {
  constructor(
    private apiKey: string,
    private model: string,
    private f: typeof fetch = fetch,
    private baseUrl = 'https://api.openai.com/v1',
  ) {}

  async complete(messages: Message[], options?: CompletionOptions): Promise<ModelResponse> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: toOpenAIMessages(messages, options?.system),
    };
    if (options?.maxTokens) body.max_completion_tokens = options.maxTokens;
    if (options?.tools?.length) {
      body.tools = options.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
    }
    const res = await this.f(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300).replace(this.apiKey, '[key]');
      throw new Error(`OpenAI answered HTTP ${res.status}. Check the API key and model name. ${detail}`);
    }
    const data = (await res.json()) as {
      choices: { message: { content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] }; finish_reason: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const choice = data.choices[0];
    const content: ContentBlock[] = [];
    if (choice.message.content) content.push({ type: 'text', text: choice.message.content });
    for (const c of choice.message.tool_calls ?? []) {
      let input: Record<string, unknown> = {};
      try {
        input = JSON.parse(c.function.arguments || '{}');
      } catch {}
      content.push({ type: 'tool_use', id: c.id, name: c.function.name, input });
    }
    return {
      content,
      stopReason: choice.finish_reason === 'tool_calls' ? 'tool_use' : choice.finish_reason === 'length' ? 'max_tokens' : 'end_turn',
      usage: { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 },
    };
  }
}
