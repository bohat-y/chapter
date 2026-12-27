// Suggest Bible passages for a discussion question, via Workers AI (text) through the AI Gateway.
// Returns raw references; the client validates them against its Bible data (hallucinations get filtered out).
import { json } from './protocol.js';
import { spend } from './ai.js';
import { record } from './stats.js';

const GATEWAY = 'chapter-ai';
// `most` is what one run can cost, in neurons.
const MODELS = [
  { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', most: 60 },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', most: 30 },
];

const prompt = (q) =>
  `A small church discussion group is talking about this question:\n"${q}"\n\n` +
  'Suggest 3 or 4 Bible passages that speak directly to it (mix testaments where fitting). ' +
  'Reply with ONLY the references, comma-separated, in standard "Book Chapter:Verse" form ' +
  '(e.g. "Romans 12:18, Ephesians 4:2-3, Psalm 133:1"). No explanations, no extra words.';

export async function handleSuggest(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin)
    return json({ error: 'Open the room from its own address.' }, 403);
  if (!env.AI) return json({ error: 'Suggestions aren’t available in this environment.' }, 503);
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    const rl = await env.SCAN_LIMIT?.limit({ key });
    if (rl && !rl.success) return json({ error: 'Too many requests — wait a minute and try again.' }, 429);
  } catch {
    /* limiter unavailable (local dev) */
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }
  const q = typeof body?.question === 'string' ? body.question.trim().slice(0, 500) : '';
  if (q.length < 5) return json({ error: 'No question provided.' }, 400);

  for (const { id, most } of MODELS) {
    const started = Date.now(),
      told = { detail: id.split('/').at(-1), amount: most };
    if (!(await spend(env, ctx, most))) {
      record(env, 'ai-limit', { detail: 'verses' });
      return json({ error: 'That’s all the verse suggestions for today. Please try again tomorrow.' }, 429);
    }
    let out;
    try {
      out = await env.AI.run(
        id,
        { messages: [{ role: 'user', content: prompt(q) }], max_tokens: 200, temperature: 0.3 },
        { gateway: { id: GATEWAY } },
      );
    } catch (e) {
      console.error('suggest: model failed', id, String(e && (e.message || e)));
      record(env, 'verses', { ...told, status: 502, ms: Date.now() - started });
      continue;
    }
    const text =
      typeof out === 'string' ? out : (out?.response ?? out?.result ?? out?.choices?.[0]?.message?.content ?? '');
    record(env, 'verses', { ...told, ms: Date.now() - started, status: text?.trim() ? 200 : 204 });
    if (text && text.trim()) return json({ text: text.trim(), model: id });
  }
  return json({ error: 'Couldn’t suggest verses right now. Try again in a moment.' }, 502);
}
