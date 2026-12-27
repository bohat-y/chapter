// Settings → Use on another device. One device leaves who you are here under a code; the other comes with
// that code and takes it, once. Every code has an object of its own, empty again after ten minutes.
import { DurableObject } from 'cloudflare:workers';
import { CommandError } from '../shared/state.js';
import { sound, tidy, LETTERS, CODE, MINUTES } from '../shared/handover.js';
import { json, readCommand, failure } from './protocol.js';
import { record } from './stats.js';

const boxes = (env, ctx) => env.HANDOVER ?? ctx.exports.Handover;
const no = (message, status) => {
  throw new CommandError(message, status);
};
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// It never knows the code, and what it holds is sealed with it.
export class Handover extends DurableObject {
  // `box`: { sealed, receipt, until }, and then who took it: `by`.
  leave(box) {
    if (this.ctx.storage.kv.get('box')) return false;
    this.ctx.storage.kv.put('box', box);
    return this.ctx.storage.setAlarm(box.until).then(() => true);
  }
  look(by, now = Date.now()) {
    const box = this.ctx.storage.kv.get('box');
    if (!box || box.until <= now) return { gone: true };
    // Asking again because the answer got lost is not a second time.
    if (box.by && box.by !== by) return { used: true };
    if (by && !box.by) this.ctx.storage.kv.put('box', { ...box, by });
    return { sealed: box.sealed };
  }
  // It arrived, so there is nothing left to keep but that it did.
  done(by) {
    const { sealed, ...box } = this.ctx.storage.kv.get('box') ?? {};
    if (sealed && by && box.by === by) this.ctx.storage.kv.put('box', { ...box, sealed: '' });
  }
  used(receipt) {
    const box = this.ctx.storage.kv.get('box');
    return !!box?.by && box.receipt === receipt;
  }
  // A newer code took its place. Not once somebody has it: they may still need to ask again.
  async cancel(receipt) {
    const box = this.ctx.storage.kv.get('box');
    if (box && !box.by && box.receipt === receipt) await this.ctx.storage.deleteAll();
  }
  alarm() {
    return this.ctx.storage.deleteAll();
  }
}

function newCode() {
  let code = '';
  // Bytes past the last whole round of letters would make some of them more likely.
  while (code.length < CODE)
    for (const b of crypto.getRandomValues(new Uint8Array(32)))
      if (b < 232 && code.length < CODE) code += LETTERS[b % LETTERS.length];
  return code;
}
// Out of the code come the name of its object and the key to what is in it. Neither leads back to the code.
async function keyOf(code) {
  const text = new TextEncoder(),
    from = await crypto.subtle.importKey('raw', text.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('chapter handover'), iterations: 10000 },
      from,
      512,
    ),
  );
  return {
    name: hex(bits.slice(0, 32)),
    key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
const seal = async (key, value) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    iv,
    data: new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))),
    ),
  };
};
const unseal = async (key, { iv, data }) =>
  JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)));

const NONCE = /^[0-9a-f-]{36}$/;
async function answer(data, env, ctx) {
  if (data?.do === 'leave') {
    const who = sound(data.who),
      code = newCode(),
      { name, key } = await keyOf(code),
      receipt = crypto.randomUUID();
    if (
      !(await boxes(env, ctx)
        .getByName(name)
        .leave({ sealed: await seal(key, who), receipt, until: Date.now() + MINUTES * 60000 }))
    )
      no('That didn’t work. Please try again.', 503);
    record(env, 'handover', { detail: 'code made' });
    return { code, receipt, minutes: MINUTES };
  }
  const code = tidy(data?.code);
  if (code.length !== CODE) no(`A code has ${CODE} letters and digits.`);
  const { name, key } = await keyOf(code),
    box = boxes(env, ctx).getByName(name);
  if (data.do === 'check') return { used: await box.used(String(data.receipt)) };
  if (data.do === 'cancel') return (await box.cancel(String(data.receipt)), { ok: true });
  const by = NONCE.test(data.by) ? data.by : '';
  if (data.do === 'done') return (await box.done(by), { ok: true });
  if (data.do !== 'look' && !(data.do === 'take' && by)) no('Unknown action.');
  const found = await box.look(data.do === 'take' ? by : '');
  if (found.used) no('This code was used already. Make a new one on your other device.', 410);
  if (!found.sealed) no('This code doesn’t work. Check it, or make a new one on your other device.', 404);
  const who = await unseal(key, found.sealed);
  if (data.do === 'take') return (record(env, 'handover', { detail: 'device added' }), who);
  return {
    id: who.id,
    name: who.name,
    persona: who.persona,
    image: who.image,
    groups: who.groups.map((g) => g.name),
    marks: Object.keys(who.marks).length > 0,
  };
}

export async function handleHandover(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const from = request.headers.get('Origin');
  if (from && from !== new URL(request.url).origin)
    return json({ error: 'Please open Chapter at its own address.' }, 403);
  try {
    const data = await readCommand(request);
    // Waiting for the other device asks often, and only somebody who made a code has a receipt. Guessing codes is what must be slow.
    if (!(['check', 'cancel'].includes(data?.do) && NONCE.test(data.receipt))) {
      const limit = await env.HANDOVER_LIMIT?.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
      if (limit && !limit.success) no('Too many tries. Please wait a minute.', 429);
    }
    return json(await answer(data, env, ctx));
  } catch (error) {
    if (!(error instanceof CommandError)) console.error('handover failed', String(error?.message ?? error));
    const failed =
      error instanceof CommandError
        ? failure(error)
        : { error: 'That didn’t work. Please try again in a moment.', status: 503 };
    record(env, 'refused', { detail: failed.error, status: failed.status });
    return json({ error: failed.error }, failed.status);
  }
}
