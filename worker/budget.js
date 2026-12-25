// One small ledger for the whole project. Cloudflare has no hard limit you can set on stored data,
// so every group asks here before it keeps a photo, and a new group before it begins.
import { DurableObject } from 'cloudflare:workers';
import { record } from './stats.js';

const MB = 1000000;
export const budgetOf = (env, ctx) => (env.BUDGET ?? ctx.exports.Budget).getByName('all');

export class Budget extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.most = (Number(env.STORAGE_MB) || 1000) * MB;
    this.mostPhotos = this.most * 0.8; // the rest is for notes
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, notes INTEGER NOT NULL, photos INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, neurons INTEGER NOT NULL)');
    this.sum = this.sql.exec('SELECT COUNT(*) AS groups, COALESCE(SUM(notes), 0) AS notes, COALESCE(SUM(photos), 0) AS photos FROM groups').one();
  }
  // A group says how much it holds in all, so that saying it twice counts once.
  // Asking for a "photo" or a "group" can be refused; then nothing is written down.
  hold(id, notes, photos, asking = '') {
    const before = this.sql.exec('SELECT notes, photos FROM groups WHERE id = ?', id).toArray()[0];
    const next = { groups: this.sum.groups + (before ? 0 : 1), notes: this.sum.notes - (before?.notes ?? 0) + notes, photos: this.sum.photos - (before?.photos ?? 0) + photos };
    const full = next.notes + next.photos > this.most;
    if ((asking === 'group' && full) || (asking === 'photo' && (full || next.photos > this.mostPhotos))) {
      record(this.env, 'storage-full', { detail: asking, amount: this.sum.notes + this.sum.photos });
      return false;
    }
    this.sql.exec('INSERT INTO groups (id, notes, photos) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET notes = excluded.notes, photos = excluded.photos', id, notes, photos);
    this.sum = next;
    record(this.env, 'storage', { amount: next.notes + next.photos, photos: next.photos, groups: next.groups });
    return true;
  }
  // Only for the open room of the first version.
  drop(id) {
    this.sql.exec('DELETE FROM groups WHERE id = ?', id);
    this.sum = this.sql.exec('SELECT COUNT(*) AS groups, COALESCE(SUM(notes), 0) AS notes, COALESCE(SUM(photos), 0) AS photos FROM groups').one();
  }
  // AI is counted in Cloudflare's own unit, at the most a run can take. Their day begins at midnight UTC.
  spend(neurons) {
    const day = new Date().toISOString().slice(0, 10);
    const used = this.sql.exec('SELECT neurons FROM days WHERE day = ?', day).toArray()[0]?.neurons ?? 0;
    if (used + neurons > (Number(this.env.AI_NEURONS_A_DAY) || 9000)) return false;
    this.sql.exec('INSERT INTO days (day, neurons) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET neurons = excluded.neurons', day, used + neurons);
    return true;
  }
  totals() {
    return { ...this.sum, most: this.most, mostPhotos: this.mostPhotos };
  }
}
