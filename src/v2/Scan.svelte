<script>
  import { icon } from './icons.js';

  let { title = 'Scan a question sheet', cta = 'Add questions', destination = '', onCancel, onConfirm } = $props();

  let phase = $state('pick'); // pick | reading | review
  let err = $state('');
  let note = $state('');
  let questions = $state([]);
  let reassure = $state('');
  let controller = null;
  let tick = null;
  const rid = () => Math.random().toString(36).slice(2);
  const MESSAGES = ['Reading your sheet…', 'Still reading — handwriting takes a moment…', 'Almost there…'];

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
    e.target.value = '';
    if (!file) return;
    err = '';
    phase = 'reading';
    let i = 0;
    reassure = MESSAGES[0];
    tick = setInterval(() => { i = Math.min(i + 1, MESSAGES.length - 1); reassure = MESSAGES[i]; }, 4500);
    controller = new AbortController();
    try {
      const image = await resize(file);
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image }), signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not read the sheet.');
      note = data.note || '';
      questions = (data.questions || []).map((t) => ({ id: rid(), text: t }));
      if (!questions.length) questions = [{ id: rid(), text: '' }];
      phase = 'review';
    } catch (ex) {
      if (ex?.name !== 'AbortError') err = ex.message || 'Could not read the sheet.';
      phase = 'pick';
    } finally {
      clearInterval(tick);
      tick = null;
    }
  }

  function cancelReading() {
    controller?.abort();
    clearInterval(tick);
    phase = 'pick';
  }
  function retake() {
    questions = [];
    note = '';
    err = '';
    phase = 'pick';
  }

  const addRow = () => (questions = [...questions, { id: rid(), text: '' }]);
  const removeRow = (id) => (questions = questions.filter((q) => q.id !== id));
  const liveCount = $derived(questions.filter((q) => q.text.trim()).length);

  function confirm() {
    const out = questions.map((q) => q.text.trim()).filter(Boolean);
    if (!out.length) { err = 'Add at least one question first.'; return; }
    onConfirm(out);
  }

  // Grow a textarea to fit its content.
  function autogrow(node) {
    // +3 covers the 1.5px top+bottom border (border-box) so the last line never clips.
    const fit = () => { node.style.height = 'auto'; node.style.height = node.scrollHeight + 3 + 'px'; };
    fit();
    requestAnimationFrame(fit);
    const t = setTimeout(fit, 90); // re-fit after the sheet animation + web fonts settle
    node.addEventListener('input', fit);
    return { destroy() { clearTimeout(t); node.removeEventListener('input', fit); } };
  }
</script>

<div class="scrim" onclick={(e) => { if (e.target === e.currentTarget && phase !== 'reading') onCancel(); }}>
  <div class="sheet tall" role="dialog" aria-label={title}>
    <h2>{title}</h2>

    {#if phase === 'reading'}
      <div class="scan-reading">
        <span class="scan-spin">{@html icon('search')}</span>
        <b>{reassure}</b>
        <span>Usually a few seconds</span>
      </div>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={cancelReading}>Cancel</button></div>
    {:else if phase === 'review'}
      {#if destination}<p class="scan-dest">{@html icon('check')}{destination}</p>{/if}
      <p class="scan-intro">{note || 'Fix anything that didn’t come through, then add them. Nothing is saved until you confirm.'}</p>
      <div class="scan-list">
        {#each questions as q (q.id)}
          <div class="scan-row">
            <textarea bind:value={q.text} rows="1" use:autogrow placeholder="Question…"></textarea>
            <button class="icon-btn sm" aria-label="Remove question" onclick={() => removeRow(q.id)}>{@html icon('close')}</button>
          </div>
        {/each}
      </div>
      <div class="scan-sub">
        <button class="text-btn" onclick={addRow}>{@html icon('plus')}Add a question</button>
        <button class="text-btn" onclick={retake}>{@html icon('image')}Different photo</button>
      </div>
      {#if err}<p class="err">{err}</p>{/if}
      <div class="sheet-actions">
        <button type="button" class="btn ghost" onclick={onCancel}>Cancel</button>
        <button type="button" class="btn primary" onclick={confirm} disabled={!liveCount}>{cta}{#if liveCount} · {liveCount}{/if}</button>
      </div>
    {:else}
      {#if destination}<p class="scan-dest">{@html icon('check')}{destination}</p>{/if}
      <p class="scan-intro">Take a clear, flat photo of your question sheet — printed or handwritten. You’ll review everything before anything is saved.</p>
      {#if err}<p class="err">{err}</p>{/if}
      <label class="image-upload big">{@html icon('image')}<span>Choose or take a photo</span><input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onchange={pick} /></label>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={onCancel}>Cancel</button></div>
    {/if}
  </div>
</div>
