// One device leaves who you are, another takes it, and nobody else can.
export async function handover(env, expect) {
  const base = 'https://chapter.test/api/';
  const ask = async (body, headers, app = env.APP) => {
    const r = await app.fetch(base + 'handover', { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const send = async (room, auth, command) => {
    const r = await env.APP.fetch(`${base}rooms/${room}/command`, {
      method: 'POST',
      body: JSON.stringify({ auth, command }),
    });
    return { status: r.status, ...(await r.json()) };
  };
  const phone = { id: 'hand-over-phone', token: 'p'.repeat(40) },
    computer = { id: 'hand-over-computer', token: 'c'.repeat(40) };
  const who = {
    ...phone,
    name: 'Bo',
    persona: 'peter',
    groups: [{ room: 'handover-one', name: 'Friday' }],
    marks: {},
    hidden: {},
    feeds: {},
  };
  const [one, two] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];

  const left = await ask({ do: 'leave', who });
  expect(
    left.status === 200 && /^[2-9B-DF-HJ-NP-TV-Z]{8}$/.test(left.code) && left.minutes === 10,
    'a code: ' + JSON.stringify(left),
  );
  const { code, receipt } = left;
  const seen = await ask({ do: 'look', code: code.toLowerCase().replace(/^(.{4})/, '$1-') });
  expect(
    seen.name === 'Bo' &&
      seen.groups[0] === 'Friday' &&
      !JSON.stringify(seen).includes(phone.token) &&
      !JSON.stringify(seen).includes('handover-one'),
    'looking tells who, and gives nothing away',
  );
  expect(!(await ask({ do: 'check', code, receipt })).used, 'looking does not use it up');
  expect((await ask({ do: 'take', code })).status === 400, 'taking needs to say by whom');
  const taken = await ask({ do: 'take', code, by: one });
  expect(taken.token === phone.token && taken.groups[0].room === 'handover-one', 'taken');
  expect(
    (await ask({ do: 'take', code, by: one })).token === phone.token,
    'the same device may ask again when the answer got lost',
  );
  expect(
    (await ask({ do: 'take', code, by: two })).status === 410 && (await ask({ do: 'look', code })).status === 410,
    'nobody else can',
  );
  await ask({ do: 'done', code, by: two });
  expect((await ask({ do: 'take', code, by: one })).status === 200, 'only who took it can say that it arrived');
  await ask({ do: 'done', code, by: one });
  expect((await ask({ do: 'take', code, by: one })).status === 404, 'then nothing is left of it');
  expect(
    (await ask({ do: 'check', code, receipt })).used && !(await ask({ do: 'check', code, receipt: two })).used,
    'only the first device hears that it worked',
  );
  expect(
    (await ask({ do: 'look', code: 'BCDFGHJK' })).status === 404 &&
      (await ask({ do: 'look', code: 'BCD' })).status === 400,
    'a wrong code',
  );
  expect((await ask({ do: 'leave', who: { ...who, token: '' } })).status === 400, 'nothing to leave');
  expect(
    (await ask({ do: 'look', code }, { 'CF-Connecting-IP': 'limited-test-client' })).status === 429,
    'guessing is slow',
  );
  expect(
    (await ask({ do: 'look', code }, { Origin: 'https://elsewhere.example' })).status === 403,
    'only from Chapter itself',
  );
  const race = await ask({ do: 'leave', who }),
    both = await Promise.all([one, two].map((by) => ask({ do: 'take', code: race.code, by })));
  expect(
    both
      .map((r) => r.status)
      .sort()
      .join() === '200,410',
    'two at the same moment: one gets it',
  );
  const older = await ask({ do: 'leave', who });
  await ask({ do: 'cancel', code: older.code, receipt: two });
  expect((await ask({ do: 'look', code: older.code })).status === 200, 'only who made a code can take it back');
  await ask({ do: 'cancel', code: older.code, receipt: older.receipt });
  expect((await ask({ do: 'look', code: older.code })).status === 404, 'a code taken back is gone');
  const apart = await ask({ do: 'leave', who });
  expect(
    (await ask({ do: 'look', code: apart.code }, {}, env.PREVIEW)).status === 404,
    'a preview has codes of its own',
  );

  // The computer was somebody of its own in this group, with a feed.
  await env.APP.fetch(base + 'rooms/handover-one', { method: 'PUT' });
  await send('handover-one', phone, { type: 'join', name: 'Bo' });
  const topicId = (await send('handover-one', computer, { type: 'join', name: 'Bo K' })).state.topics[0].id;
  await send('handover-one', computer, { type: 'add-note', topicId, body: 'From the computer' });
  const feed = (
    await (
      await env.APP.fetch(base + 'rooms/handover-one/subscription', {
        method: 'POST',
        body: JSON.stringify({ auth: computer, action: 'issue' }),
      })
    ).json()
  ).url;
  expect(
    (await send('handover-one', computer, { type: 'hand-over', to: { ...phone, token: 'x'.repeat(40) } })).status ===
      403,
    'not without the other key',
  );
  expect(
    (await send('handover-one', computer, { type: 'hand-over', to: { id: phone.id, secretHash: 'x' } })).status === 403,
    'a key cannot be made up',
  );
  const moved = await send('handover-one', computer, { type: 'hand-over', to: phone });
  expect(
    moved.status === 200 && moved.state.members.length === 1 && moved.state.topics[0].notes[0].authorId === phone.id,
    'one seat, and the note went along',
  );
  expect(!JSON.stringify(moved).includes('secretHash'), 'no keys in the answer');
  expect(
    (await send('handover-one', computer, { type: 'join', name: 'Bo K' })).status === 200,
    'who it was before is free again',
  );
  expect((await env.APP.fetch(feed)).ok, 'the feed goes on');
}
