import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTRIES, together, between, middle, nameOf } from '../../src/countries.js';

const at = (groups) => Object.entries(groups).map(([country, n]) => ({ country, groups: n, ...COUNTRIES[country] }));

test('every country is somewhere on earth and has a name', () => {
  assert.ok(Object.keys(COUNTRIES).length > 200);
  for (const [code, { lat, lon }] of Object.entries(COUNTRIES))
    assert.ok(/^[A-Z]{2}$/.test(code) && Math.abs(lat) < 75 && Math.abs(lon) <= 180 && nameOf(code) !== code, code);
});

test('pins that would touch become one, and no group is lost', () => {
  const places = at({ DE: 6, NL: 3, PL: 4, US: 14, AU: 3 });
  const far = together(places, 12);
  assert.deepEqual(
    far.map((p) => [p.country, p.groups]),
    [
      ['US', 14],
      ['DE', 13],
      ['AU', 3],
    ],
  );
  assert.deepEqual(
    together(places, 1)
      .map((p) => p.groups)
      .sort(),
    [14, 3, 3, 4, 6].sort(),
  );
  for (let apart = 0; apart < 60; apart += 3) {
    const pins = together(places, apart);
    assert.equal(
      pins.reduce((n, p) => n + p.groups, 0),
      30,
    );
    for (const a of pins) for (const b of pins) if (a !== b) assert.ok(between(a, b) >= apart);
  }
});

test('the country you look at keeps its own number', () => {
  const pins = together(at({ DE: 6, NL: 3, PL: 4 }), 12, 'DE');
  assert.deepEqual(
    pins.map((p) => [p.country, p.groups]),
    [
      ['DE', 6],
      ['PL', 7],
    ],
  );
  assert.deepEqual(
    together(at({ DE: 6, NL: 3 }), 12, 'NL').map((p) => p.groups),
    [6, 3],
  );
});

test('the middle of places on both sides of the date line is between them', () => {
  const { lon } = middle([
    { lat: 0, lon: 170 },
    { lat: 0, lon: -170 },
  ]);
  assert.equal(Math.round(Math.abs(lon)), 180);
});
