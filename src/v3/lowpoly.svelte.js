// Fetches the low-poly people when somebody wants them; until then, and where the browser
// cannot draw them, people stay in ink.
import { taste } from './taste.svelte.js';

class LowPoly {
  Carved = $state.raw(null);
  failed = $state(false);
  #loading;
  load() {
    return (this.#loading ??= Promise.all([import('./lowpoly/Carved.svelte'), import('./lowpoly/portrait.js')]).then(
      ([{ default: Carved }, { works }]) => (works ? (this.Carved = Carved) : (this.failed = true)),
      () => {
        this.#loading = null; // no connection: try again next time
        this.failed = true;
      },
    ));
  }
}
export const lowpoly = new LowPoly();
export const wantsLow = () => taste.people === 'low';
