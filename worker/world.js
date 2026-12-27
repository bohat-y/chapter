// Which countries have groups that are active, for the world map. A group is one line here: its
// country and the day somebody in it was last here. Never its name, its people, a city or its link.
import { DurableObject } from 'cloudflare:workers';

export const worldOf = (env, ctx) => (env.WORLD ?? ctx.exports.World).getByName('all');
export const DAYS = 30; // this long after the last visit a group is still on the map
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
// Cloudflare works the country out from the connection. It says XX or T1 (Tor) when it cannot.
export const countryOf = (request) =>
  /^[A-Z]{2}$/.test(request.cf?.country ?? '') && request.cf.country !== 'XX' ? request.cf.country : '';

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, country TEXT NOT NULL, day TEXT NOT NULL)');
  }
  mark(id, country, now = Date.now()) {
    this.sql.exec(
      'INSERT INTO groups (id, country, day) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET country = excluded.country, day = excluded.day',
      id,
      country,
      dayOf(now),
    );
    this.shown = null;
  }
  leave(id) {
    this.sql.exec('DELETE FROM groups WHERE id = ?', id);
    this.shown = null;
  }
  // [{ country, groups, week, last }], the most groups first. `week`: how many of them were here in the last seven days.
  countries(now = Date.now()) {
    const today = dayOf(now);
    if (this.shown?.day !== today) {
      this.sql.exec('DELETE FROM groups WHERE day < ?', dayOf(now - DAYS * 86400000));
      const list = this.sql
        .exec(
          'SELECT country, COUNT(*) AS groups, SUM(day > ?) AS week, MAX(day) AS last FROM groups GROUP BY country ORDER BY groups DESC, country',
          dayOf(now - 7 * 86400000),
        )
        .toArray();
      this.shown = { day: today, list };
    }
    return this.shown.list;
  }
}
