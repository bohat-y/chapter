import test from 'node:test';
import assert from 'node:assert/strict';
import { latestSnapshot } from '../src/room-client.js';
import { parseCommand, readCommand, failure } from '../worker/protocol.js';

test('release a gesture onto the newest snapshot across HTTP and WebSocket', () => {
  const seen = [];
  const room = latestSnapshot((s) => seen.push(s.revision));
  room.receive({ revision: 8 });
  room.hold(true);
  room.receive({ revision: 10 });
  room.receive({ revision: 9 });
  room.receive({ revision: 11 });
  assert.deepEqual(seen, [8]);
  room.hold(false);
  room.receive({ revision: 11 });
  room.hold(false);
  assert.deepEqual(seen, [8, 11]);
});

test('invalid command frames, oversized streamed requests, and storage failures have distinct outcomes', async (t) => {
  assert.throws(() => parseCommand('{'), { status: 400 });
  assert.throws(() => parseCommand('é'.repeat(150001)), { status: 413 });
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(200000));
      controller.enqueue(new Uint8Array(100001));
      controller.close();
    },
  });
  const request = new Request('https://chapter.test', { method: 'POST', duplex: 'half', body });
  await assert.rejects(readCommand(request), { status: 413 });
  const logger = t.mock.method(console, 'error', () => {});
  const result = failure(new Error('private diagnostic value'));
  assert.equal(result.status, 500);
  assert.doesNotMatch(result.error, /private diagnostic/);
  assert.equal(logger.mock.calls.length, 1);
  assert.doesNotMatch(logger.mock.calls[0].arguments[0].stack, /private diagnostic/);
});
