import assert from 'node:assert/strict';
import test from 'node:test';
import { failure, parseCommand, readCommand } from '../../worker/protocol.js';

test('a request has to be JSON, and not too big', async () => {
  assert.deepEqual(parseCommand('{"type":"join"}'), { type: 'join' });
  assert.throws(() => parseCommand('{'), { status: 400 });
  assert.throws(() => parseCommand(undefined), { status: 413 });
  assert.throws(() => parseCommand('é'.repeat(150_001)), { status: 413 }, 'counted in bytes, not in letters');
  const post = (body, more) => new Request('https://chapter.test', { method: 'POST', body, ...more });
  assert.deepEqual(await readCommand(post('{"name":"Živa"}')), { name: 'Živa' });
  await assert.rejects(readCommand(post()), { status: 400 });
  const pieces = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(200_000));
      controller.enqueue(new Uint8Array(100_001));
      controller.close();
    },
  });
  await assert.rejects(readCommand(post(pieces, { duplex: 'half' })), { status: 413 });
});

test('when something breaks, neither the answer nor the log says more than it should', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const answer = failure(new Error('something private'));
  assert.equal(answer.status, 500);
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(answer.error, /something private/);
  const { stack } = log.mock.calls[0].arguments[0];
  assert.doesNotMatch(stack, /something private/);
  assert.match(stack, /protocol\.test\.js/, 'where it happened is there');
});
