// The notebook on its way into a file, or out of one. This goes on while you look at another page.
import { circle } from '../circle.svelte.js';
import { importBackup, openBackup } from '../notebook-file.js';

export class Transfer {
  collecting = $state(''); // how far the export is, or why it failed
  failed = $state(false);
  found = $state.raw(null); // what is in the file you picked
  adding = $state('');
  added = $state('');
  problem = $state('');

  async bringOut(save) {
    if (this.collecting && !this.failed) return;
    this.failed = false;
    try {
      await save((i, of) => (this.collecting = `Collecting photos, ${i} of ${of}…`));
      this.collecting = '';
    } catch (error) {
      this.failed = true;
      this.collecting = error.message;
    }
  }

  async pick(file) {
    this.problem = this.added = '';
    this.found = null;
    if (!file) return;
    try {
      this.found = await openBackup(file);
    } catch (error) {
      this.problem = error.message;
    }
  }

  async bringIn() {
    this.problem = '';
    this.adding = 'Importing…';
    try {
      const n = await importBackup(this.found, (i, of) => of > 1 && (this.adding = `Importing ${i} of ${of}…`));
      this.added = n
        ? `${n === 1 ? '1 note' : `${n} notes`} added to ${circle.data.name}.`
        : 'Everything in this file is already here.';
      this.found = null;
    } catch (error) {
      const why = error.message.replace('Your text is still here — try again.', '');
      this.problem = `${why} What came in so far is kept. Import again to add the rest.`;
    }
    this.adding = '';
  }
}
