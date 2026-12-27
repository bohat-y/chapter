<script>
  // The full passage behind a reference, in whichever version you like to read.
  import { VERSIONS, parseKey, label, preferredVersion, setPreferredVersion } from './bible.js';
  import { storage } from './session.js';
  import { passage } from './bible.js';
  import Sheet from './Sheet.svelte';
  let { verse, onclose } = $props();
  const ref = $derived(parseKey(verse));
  let version = $state(preferredVersion());
  $effect.pre(() => {
    if (ref.version) version = ref.version;
  });
  let lines = $state.raw(null);
  let missing = $state(false);
  $effect(() => {
    let gone = false;
    missing = false;
    passage(ref, version).then(
      (v) => !gone && (lines = v),
      () => !gone && (missing = true),
    );
    return () => (gone = true);
  });
  function read(v) {
    version = v;
    setPreferredVersion(v);
    storage.set('chapter.bible', v);
  }
</script>

<Sheet title={label(ref)} {onclose}>
  <div class="versions-pick" role="radiogroup" aria-label="Bible version">
    {#each Object.entries(VERSIONS) as [id, v]}<button
        type="button"
        class="chip"
        role="radio"
        aria-checked={version === id}
        title={v.name}
        onclick={() => read(id)}
      >
        {v.short}
      </button>{/each}
  </div>
  <div class="scripture">
    {#if missing}<p>This passage couldn’t be loaded. Check your connection.</p>
    {:else if lines}<p>
        {#each lines as v}{#if lines.length > 1}<sup>{v.verse}</sup>{/if}{v.text}{' '}{/each}
      </p>
    {:else}<p>Opening…</p>{/if}
  </div>
  <p class="quiet">{VERSIONS[version].name}, public domain</p>
</Sheet>
