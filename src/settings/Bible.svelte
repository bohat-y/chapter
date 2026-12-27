<script>
  // Which translation opens, each shown with the same verse.
  import { VERSIONS, parseKey, passage } from '../bible.js';
  import { readIn } from '../note-tools.js';
  let { version = $bindable() } = $props();

  const SAMPLE = parseKey('jhn.1.5.1.5');
  let verses = $state({});
  for (const id of Object.keys(VERSIONS)) {
    passage(SAMPLE, id).then(
      (lines) => (verses[id] = lines.map((line) => line.text).join(' ')),
      () => {}, // without a connection the names have to do
    );
  }
</script>

<div class="folio-body">
  <p class="sees">Verses you tap open in this one.</p>
  <fieldset class="bibles">
    <legend class="sr">Bible version</legend>
    {#each Object.entries(VERSIONS) as [id, v]}
      <label class="rendering">
        <input
          type="radio"
          name="version"
          value={id}
          checked={version === id}
          onchange={() => readIn((version = id))}
        /><span><b>{v.name}</b><small>{v.note}</small><q>{verses[id] ?? ''}</q></span>
      </label>
    {/each}
  </fieldset>
</div>
