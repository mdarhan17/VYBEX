import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { env } from '../../config/env.js';
export interface AiRequest { feature: string; system: string; messages: { role: 'user' | 'assistant'; content: string }[]; maxTokens: number; /** Raw user input, used by the mock only. */ seed: string }
export interface AiReply { text: string; inputTokens: number; outputTokens: number }
export interface AiProvider { name: string; model: string; isMock: boolean; paid: boolean; generate(r: AiRequest): Promise<AiReply> }

function anthropic(): AiProvider {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 45_000, maxRetries: 1 });
  return { name: 'anthropic', model: env.ANTHROPIC_MODEL, isMock: false, paid: true, async generate(r) {
    const m = await client.messages.create({ model: env.ANTHROPIC_MODEL, max_tokens: r.maxTokens, system: r.system, messages: r.messages });
    return { text: m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''), inputTokens: m.usage.input_tokens, outputTokens: m.usage.output_tokens };
  } };
}
function openai(): AiProvider {
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 45_000, maxRetries: 1 });
  return { name: 'openai', model: env.OPENAI_MODEL!, isMock: false, paid: true, async generate(r) {
    const m = await client.chat.completions.create({ model: env.OPENAI_MODEL!, max_completion_tokens: r.maxTokens, messages: [{ role: 'system', content: r.system }, ...r.messages] });
    return { text: m.choices[0]?.message.content ?? '', inputTokens: m.usage?.prompt_tokens ?? 0, outputTokens: m.usage?.completion_tokens ?? 0 };
  } };
}
/** Runs on your own machine through Ollama, so nothing leaves it. */
function ollama(): AiProvider {
  return { name: 'ollama', model: env.OLLAMA_MODEL!, isMock: false, paid: false, async generate(r) {
    const res = await fetch(`${env.OLLAMA_URL}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(90_000), body: JSON.stringify({ model: env.OLLAMA_MODEL, stream: false, options: { num_predict: r.maxTokens }, messages: [{ role: 'system', content: r.system }, ...r.messages] }) });
    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);
    const j = (await res.json()) as { message: { content: string }; prompt_eval_count?: number; eval_count?: number };
    return { text: j.message.content, inputTokens: j.prompt_eval_count ?? 0, outputTokens: j.eval_count ?? 0 };
  } };
}
/** Fixed sample text for development. The API marks every result with isMock, and the app shows a "Sample" label. */
function mock(): AiProvider {
  return { name: 'mock', model: 'sample-text', isMock: true, paid: false, async generate(r) {
    const s = r.seed.trim().replace(/\s+/g, ' ').slice(0, 60);
    const out: Record<string, unknown> = {
      meme: [{ top: `Me planning ${s}`, bottom: 'Me five minutes later' }, { top: `Nobody: absolutely nobody`, bottom: `Me about ${s}` }, { top: `${s} at 9 am`, bottom: `${s} at 5 pm` }, { top: 'Everything is under control', bottom: `*${s} happens*` }],
      caption: [`${s}, but make it fun`, `Posting this before I overthink it: ${s}`, `Current mood: ${s}`],
      hashtags: [...new Set(s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter((w) => w.length > 3))].concat('vybex').slice(0, 6),
      ideas: [`Film a 15-second before and after about ${s}`, `Run a poll: what do people get wrong about ${s}?`, `Turn ${s} into a two-panel meme`],
    };
    const text = r.feature in out ? JSON.stringify(out[r.feature]) : r.feature === 'rewrite' ? `[Sample rewrite] ${r.seed}` : `This is sample text, because no AI provider is connected. You wrote: “${s}”. Set AI_PROVIDER in the server .env file to get real answers.`;
    return { text, inputTokens: 0, outputTokens: 0 };
  } };
}
export const provider: AiProvider | null = env.AI_PROVIDER === 'off' ? null : { mock, anthropic, openai, ollama }[env.AI_PROVIDER]();
