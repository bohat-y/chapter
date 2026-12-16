// Photo of a question sheet -> questions, via Workers AI (vision) through the AI Gateway.
// Tries models in order (primary + fallbacks) until one returns questions.
// The host always reviews/edits the result before anything is saved.
import { json } from './protocol.js';

const GATEWAY = 'chapter-ai';

// Ordered: primary first, then fallbacks. `shape` picks the input format for the model.
//  - 'image':    { prompt, image: number[] }            (llama-3.2-vision)
//  - 'messages': chat messages with an image_url part   (llama-4 scout, gemma, most multimodal)
const MODELS = [
  { id: '@cf/meta/llama-3.2-11b-vision-instruct', shape: 'image' },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', shape: 'messages' },
  { id: '@cf/google/gemma-4-26b-a4b-it', shape: 'messages' },
];

const PROMPT =
  "This image is a small discussion group's question sheet for a Bible or topic study. It may be handwritten. " +
  'Read it and extract each distinct discussion QUESTION or prompt, exactly as written (fix only obvious spelling). ' +
  'Ignore titles, dates, page numbers, names, and any scripture reference that is not itself a question. ' +
  'Return ONLY a JSON array of strings — one question per element, in the order they appear, no commentary. ' +
  'If there are no questions, return [].';

export async function handleScan(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const origin = request.headers.get('Origin'); // defence-in-depth only; real guard is the rate limit below
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Open the room from its own address.' }, 403);
  if (!env.AI) return json({ error: 'Scanning isn’t available in this environment.' }, 503);

  // Reject oversized bodies before buffering (a scan is one small photo).
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len && len > 9_000_000) return json({ error: 'That photo is too large — try a smaller or clearer shot.' }, 413);

  // Per-IP rate limit: scanning runs expensive vision models, so cap it tightly.
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    const rl = await env.SCAN_LIMIT?.limit({ key });
    if (rl && !rl.success) return json({ error: 'Too many scans just now — wait a minute and try again.' }, 429);
  } catch { /* limiter unavailable (e.g. local dev) — continue */ }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  const sent = typeof body?.image === 'string' ? body.image : '';
  const b64 = sent.replace(/^data:image\/[a-z+]+;base64,/i, '');
  if (!b64) return json({ error: 'No photo received.' }, 400);
  if (b64.length > 7_000_000) return json({ error: 'That photo is too large — try a smaller or clearer shot.' }, 400);
  const dataUrl = sent.startsWith('data:') ? sent : `data:image/jpeg;base64,${b64}`;

  let bytes;
  try {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch { return json({ error: 'Could not read that image.' }, 400); }
  let imageArr = null; // only the 'image'-shape model needs the byte array; build it lazily

  let anySucceeded = false;
  for (const model of MODELS) {
    const input =
      model.shape === 'image'
        ? { prompt: PROMPT, image: (imageArr ??= [...bytes]), max_tokens: 1024, temperature: 0.2 }
        : { messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }], max_tokens: 1024, temperature: 0.2 };
    let out;
    try {
      out = await env.AI.run(model.id, input, { gateway: { id: GATEWAY } });
    } catch (e) {
      console.error('scan: model failed', model.id, String(e && (e.message || e)));
      continue; // try the next model
    }
    anySucceeded = true;
    const text = extractText(out);
    const questions = parseQuestions(text);
    if (questions.length) return json({ questions, model: model.id });
  }

  if (anySucceeded) return json({ questions: [], note: 'No questions found — add them by hand below.' });
  return json({ error: 'The scanner couldn’t read that. Try a flatter, well-lit photo.' }, 502);
}

function extractText(out) {
  if (!out) return '';
  if (typeof out === 'string') return out;
  return out.response ?? out.result ?? out.choices?.[0]?.message?.content ?? out.output_text ?? '';
}

const QUESTIONY = /^(what|why|how|when|where|who|whom|whose|which|do|does|did|is|are|was|were|can|could|should|would|will|have|has|had|if|in what|describe|share|name|list)\b/i;

function parseQuestions(text) {
  if (!text || typeof text !== 'string') return [];
  const m = text.match(/\[[\s\S]*\]/);
  if (m) {
    try {
      const arr = JSON.parse(m[0]);
      if (Array.isArray(arr)) return clean(arr, false);
    } catch { /* fall through to line parsing */ }
  }
  // No clean JSON array: the model returned prose, so keep only question-like lines.
  return clean(text.split(/\r?\n/), true);
}

function clean(arr, strict) {
  const seen = new Set();
  const out = [];
  for (let raw of arr) {
    if (typeof raw !== 'string') continue;
    let s = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (!s || s.length < 4 || s.length > 300) continue;
    if (!/[a-z]/i.test(s)) continue; // skip stray punctuation/line noise
    if (strict && !/\?\s*$/.test(s) && !QUESTIONY.test(s)) continue; // drop chatty prose in the fallback path
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= 20) break;
  }
  return out;
}
