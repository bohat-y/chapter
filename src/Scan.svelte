<script>
  // Read questions off a photographed sheet, then let a person check them before they are added.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { autogrow } from './note-tools.js';
  import Sheet from './Sheet.svelte';
  let { onadd, onclose } = $props();
  const MODELS = [
    '@cf/google/gemma-4-26b-a4b-it',
    '@cf/meta/llama-4-scout-17b-16e-instruct',
    '@cf/meta/llama-3.2-11b-vision-instruct',
  ];
  let phase = $state('pick'); // pick | reading | check
  let problem = $state('');
  let picture = $state('');
  let page = $state('');
  let points = $state([]);
  let controller;
  let sheet;

  async function shrink(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      throw new Error('Choose a PNG, JPEG or WebP photo.');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(bitmap.width * scale),
      height: Math.round(bitmap.height * scale),
    });
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  }
  async function read(image, model) {
    const response = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image, model }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Couldn’t read that photo.');
    return data.questions ?? [];
  }
  async function chosen(e) {
    const files = [...e.target.files].slice(0, 8);
    e.target.value = '';
    if (!files.length) return;
    problem = '';
    phase = 'reading';
    controller = new AbortController();
    const found = [];
    try {
      for (const [i, file] of files.entries()) {
        page = files.length > 1 ? `Page ${i + 1} of ${files.length}` : '';
        picture = await shrink(file);
        // Try the next reader only if one finds nothing.
        for (const model of MODELS) {
          const got = await read(picture, model);
          if (got.length) {
            found.push(...got);
            break;
          }
        }
      }
      const unique = [...new Map(found.map((t) => [t.trim().toLowerCase(), t.trim()])).values()].filter(Boolean);
      points = (unique.length ? unique : ['']).map((text, i) => ({ id: i, text }));
      if (!unique.length) problem = 'Nothing readable in that photo. You can type the questions in.';
      phase = 'check';
    } catch (error) {
      if (error.name !== 'AbortError') problem = error.message;
      phase = 'pick';
    }
  }
  const ready = $derived(points.map((p) => p.text.trim()).filter(Boolean));
</script>

<Sheet
  bind:this={sheet}
  title="Questions from a photo"
  onclose={() => {
    controller?.abort();
    onclose();
  }}
>
  {#if phase === 'pick'}
    <p class="lead">Photograph a printed or handwritten sheet. You check everything before it’s added.</p>
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    <div class="stack">
      <label class="btn primary block file">
        {@html icon('photo')}Take a photo<input type="file" accept="image/*" capture="environment" onchange={chosen} />
      </label>
      <label class="btn block file">
        Choose photos<input type="file" accept="image/png,image/jpeg,image/webp" multiple onchange={chosen} />
      </label>
    </div>
  {:else if phase === 'reading'}
    <div class="scanning"><img src={picture} alt="Your sheet" /><i></i></div>
    <p class="lead" role="status">Reading your sheet… {page}</p>
    <button type="button" class="btn block" onclick={() => controller.abort()}>Cancel</button>
  {:else}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    <ul class="points">
      {#each points as point (point.id)}
        <li>
          <textarea class="input" rows="1" use:autogrow bind:value={point.text} aria-label="Question"></textarea>
          <button
            type="button"
            class="round"
            aria-label="Leave this one out"
            onclick={() => (points = points.filter((p) => p !== point))}
          >
            {@html icon('close')}
          </button>
        </li>
      {/each}
    </ul>
    <button type="button" class="btn ghost" onclick={() => points.push({ id: Date.now(), text: '' })}>
      {@html icon('plus')}Add another
    </button>
  {/if}
  {#snippet footer()}{#if phase === 'check'}<button
        type="button"
        class="btn primary block"
        disabled={!ready.length}
        onclick={() => onadd(ready)}
      >
        {ready.length === 1 ? 'Add this question' : `Add ${ready.length} questions`}
      </button>{/if}{/snippet}
</Sheet>
