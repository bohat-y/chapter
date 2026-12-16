<script>
  import { icon } from './icons.js';

  let { title = 'Scan a sheet', cta = 'Add points', destination = '', onCancel, onConfirm } = $props();

  // Debug: force a specific vision model. '' = auto (server's best-first fallback chain).
  const MODELS = [
    { id: '', label: 'Auto — best available' },
    { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Gemma 4 26B (best)' },
    { id: '@cf/meta/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout' },
    { id: '@cf/meta/llama-3.2-11b-vision-instruct', label: 'Llama 3.2 Vision' },
  ];
  let model = $state('');

  let phase = $state('pick'); // pick | reading | review
  let err = $state('');
  let note = $state('');
  let items = $state([]);
  let imageUrl = $state('');
  let reassure = $state('');
  let progress = $state(0);
  let controller = null;
  let rTick = null;
  let pTick = null;
  const rid = () => Math.random().toString(36).slice(2);
  const MESSAGES = ['Reading your sheet…', 'Still reading — handwriting takes a moment…', 'Almost there…'];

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

  function startTimers() {
    let i = 0;
    reassure = MESSAGES[0];
    rTick = setInterval(() => { i = Math.min(i + 1, MESSAGES.length - 1); reassure = MESSAGES[i]; }, 4500);
    progress = 0.06;
    pTick = setInterval(() => { progress = Math.min(0.93, progress + (0.93 - progress) * 0.09 + 0.008); }, 350);
  }
  function stopTimers() { clearInterval(rTick); clearInterval(pTick); rTick = pTick = null; }

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    err = '';
    try { imageUrl = await resize(file); } catch (ex) { err = ex.message; return; }
    phase = 'reading';
    startTimers();
    controller = new AbortController();
    try {
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: imageUrl, model: model || undefined }), signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not read the sheet.');
      progress = 1;
      note = data.note || '';
      items = (data.questions || []).map((t) => ({ id: rid(), text: t }));
      if (!items.length) items = [{ id: rid(), text: '' }];
      await new Promise((r) => setTimeout(r, 250)); // let the bar finish
      phase = 'review';
    } catch (ex) {
      if (ex?.name !== 'AbortError') err = ex.message || 'Could not read the sheet.';
      phase = 'pick';
    } finally {
      stopTimers();
    }
  }

  function cancelReading() { controller?.abort(); stopTimers(); phase = 'pick'; }
  function retake() { items = []; note = ''; err = ''; imageUrl = ''; phase = 'pick'; }

  const addRow = () => (items = [...items, { id: rid(), text: '' }]);
  const removeRow = (id) => (items = items.filter((q) => q.id !== id));
  const liveCount = $derived(items.filter((q) => q.text.trim()).length);

  function confirm() {
    const out = items.map((q) => q.text.trim()).filter(Boolean);
    if (!out.length) { err = 'Add at least one point first.'; return; }
    onConfirm(out);
  }

  function autogrow(node) {
    const fit = () => { node.style.height = 'auto'; node.style.height = node.scrollHeight + 3 + 'px'; };
    fit();
    requestAnimationFrame(fit);
    const t = setTimeout(fit, 90);
    node.addEventListener('input', fit);
    return { destroy() { clearTimeout(t); node.removeEventListener('input', fit); } };
  }
</script>

<div class="scrim" onclick={(e) => { if (e.target === e.currentTarget && phase !== 'reading') onCancel(); }}>
  <div class="sheet tall" role="dialog" aria-label={title}>
    <h2>{title}</h2>

    {#if phase === 'reading'}
      <div class="scan-stage">
        <img src={imageUrl} alt="Your sheet" />
        <div class="scan-scrim"></div>
        <div class="scan-line" style="top: {6 + progress * 86}%"></div>
        <div class="scan-corners"><i></i><i></i><i></i><i></i></div>
        <div class="scan-badge">{@html icon('search')}{Math.round(progress * 100)}%</div>
      </div>
      <div class="scan-prog"><div class="scan-prog-fill" style="width: {Math.round(progress * 100)}%"></div></div>
      <p class="scan-reading-copy"><b>{reassure}</b><span>Usually a few seconds</span></p>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={cancelReading}>Cancel</button></div>
    {:else if phase === 'review'}
      {#if destination}<p class="scan-dest">{@html icon('check')}{destination}</p>{/if}
      <p class="scan-intro">{note || 'Fix anything that didn’t come through, then add them. Nothing is saved until you confirm.'}</p>
      <div class="scan-list">
        {#each items as q (q.id)}
          <div class="scan-row">
            <textarea bind:value={q.text} rows="1" use:autogrow placeholder="Discussion point…"></textarea>
            <button class="icon-btn sm" aria-label="Remove" onclick={() => removeRow(q.id)}>{@html icon('close')}</button>
          </div>
        {/each}
      </div>
      <div class="scan-sub">
        <button class="text-btn" onclick={addRow}>{@html icon('plus')}Add a point</button>
        <button class="text-btn" onclick={retake}>{@html icon('image')}Different photo</button>
      </div>
      {#if err}<p class="err">{err}</p>{/if}
      <div class="sheet-actions">
        <button type="button" class="btn ghost" onclick={onCancel}>Cancel</button>
        <button type="button" class="btn primary" onclick={confirm} disabled={!liveCount}>{cta}{#if liveCount} · {liveCount}{/if}</button>
      </div>
    {:else}
      {#if destination}<p class="scan-dest">{@html icon('check')}{destination}</p>{/if}
      <p class="scan-intro">Take a clear, flat photo of your sheet — questions, statements or discussion points, printed or handwritten. You’ll review everything before anything is saved.</p>
      {#if err}<p class="err">{err}</p>{/if}
      <label class="image-upload big">{@html icon('image')}<span>Choose or take a photo</span><input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onchange={pick} /></label>
      <label class="scan-model"><span>AI model</span><select bind:value={model}>{#each MODELS as m}<option value={m.id}>{m.label}</option>{/each}</select></label>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={onCancel}>Cancel</button></div>
    {/if}
  </div>
</div>
