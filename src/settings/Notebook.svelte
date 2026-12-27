<script>
  // Export and import. `transfer` belongs to Settings, so that it survives turning the page.
  import { circle } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import { amount, contents, exportBackup, exportReadable } from '../notebook-file.js';
  import { loadMarks } from '../note-tools.js';
  let { transfer } = $props();

  const marks = loadMarks();
  const written = $derived(contents());
  const marked = $derived(written.some((t) => t.notes.some((n) => marks[n.id]?.length)));
  function pick({ currentTarget: input }) {
    const [file] = input.files;
    input.value = '';
    transfer.pick(file);
  }
</script>

<div class="folio-body">
  <section class="card doing">
    <h3>Export</h3>
    <p class="sees">
      {written.length
        ? `Everything in ${circle.data.name}: ${amount(written)}${marked ? ', and your own highlights' : ''}.`
        : 'There is nothing to export yet.'}
    </p>
    <button
      type="button"
      class="btn primary block"
      disabled={!written.length}
      onclick={() => transfer.bringOut(exportReadable)}
    >
      {@html icon('book')}Export to read or print
    </button>
    <button type="button" class="btn block" disabled={!written.length} onclick={() => transfer.bringOut(exportBackup)}>
      {@html icon('export')}Export a backup file
    </button>
    {#if transfer.collecting}
      <p class={transfer.failed ? 'problem' : 'sees'} role={transfer.failed ? 'alert' : 'status'}>
        {transfer.collecting}
      </p>
    {/if}
  </section>
  <section class="card doing">
    <h3>Import</h3>
    {#if transfer.found}
      <p class="sees">
        <b>{transfer.found.name}</b>: {transfer.found.amount}. They will be added to {circle.data.name} for everyone. Nothing
        here is replaced.
      </p>
      <button type="button" class="btn primary block" disabled={!!transfer.adding} onclick={() => transfer.bringIn()}>
        {transfer.adding || 'Import'}
      </button>
      {#if !transfer.adding}
        <button type="button" class="btn ghost block" onclick={() => (transfer.found = null)}>Cancel</button>
      {/if}
    {:else}
      <p class="sees">Adds the notes from a backup file to {circle.data.name}.</p>
      <label class="btn block file">
        {@html icon('import')}Import a backup file<input type="file" accept=".json,application/json" onchange={pick} />
      </label>
    {/if}
    <p class="told" role="status">{transfer.added}</p>
    {#if transfer.problem}<p class="problem" role="alert">{transfer.problem}</p>{/if}
  </section>
</div>
