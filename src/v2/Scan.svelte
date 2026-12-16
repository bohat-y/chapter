<script>
  import { icon } from './icons.js';

  let { title = 'Scan a question sheet', cta = 'Add questions', onCancel, onConfirm } = $props();

  let phase = $state('pick'); // pick | reading | review
  let err = $state('');
  let note = $state('');
  let questions = $state([]);
  const rid = () => Math.random().toString(36).slice(2);

  // A photo of a sheet needs more detail than a note image, so resize larger.
  async function resize(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP photo.');
    if (file.size > 15 * 1024 * 1024) throw new Error('That photo is too large.');
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c.toDataURL('image/jpeg', 0.85);
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    err = '';
    phase = 'reading';
    try {
      const image = await resize(file);
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not read the sheet.');
      note = data.note || '';
      questions = (data.questions || []).map((t) => ({ id: rid(), text: t }));
      if (!questions.length) questions = [{ id: rid(), text: '' }];
      phase = 'review';
    } catch (ex) {
      err = ex.message || 'Could not read the sheet.';
      phase = 'pick';
    }
  }

  const addRow = () => (questions = [...questions, { id: rid(), text: '' }]);
  const removeRow = (id) => (questions = questions.filter((q) => q.id !== id));
  const liveCount = $derived(questions.filter((q) => q.text.trim()).length);

  function confirm() {
    const out = questions.map((q) => q.text.trim()).filter(Boolean);
    if (!out.length) { err = 'Add at least one question first.'; return; }
    onConfirm(out);
  }
</script>

<div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
  <div class="sheet tall" role="dialog" aria-label={title}>
    <h2>{title}</h2>

    {#if phase === 'reading'}
      <div class="scan-reading"><span class="scan-spin">{@html icon('search')}</span><b>Reading your sheet…</b><span>Pulling out the questions</span></div>
    {:else if phase === 'review'}
      <p class="scan-intro">{note || 'Fix anything that didn’t come through, then add them. Nothing is saved until you confirm.'}</p>
      <div class="scan-list">
        {#each questions as q (q.id)}
          <div class="scan-row">
            <textarea bind:value={q.text} rows="2" placeholder="Question…"></textarea>
            <button class="icon-btn sm" aria-label="Remove question" onclick={() => removeRow(q.id)}>{@html icon('close')}</button>
          </div>
        {/each}
      </div>
      <button class="text-btn" onclick={addRow}>{@html icon('plus')}Add a question</button>
      {#if err}<p class="err">{err}</p>{/if}
      <div class="sheet-actions">
        <button type="button" class="btn ghost" onclick={onCancel}>Cancel</button>
        <button type="button" class="btn primary" onclick={confirm} disabled={!liveCount}>{cta}{#if liveCount} · {liveCount}{/if}</button>
      </div>
    {:else}
      <p class="scan-intro">Take a clear, flat photo of your question sheet — printed or handwritten. You’ll review everything before anything is saved.</p>
      {#if err}<p class="err">{err}</p>{/if}
      <label class="image-upload big">{@html icon('image')}<span>Choose or take a photo</span><input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onchange={pick} /></label>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={onCancel}>Cancel</button></div>
    {/if}
  </div>
</div>
