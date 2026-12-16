<script>
  import { icon } from './icons.js';

  let { title = 'Scan a sheet', cta = 'Add points', destination = '', onCancel, onConfirm } = $props();

  // Client drives the chain so progress is real (we know which model/file we're on).
  const AUTO = [
    { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Gemma' },
    { id: '@cf/meta/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout' },
    { id: '@cf/meta/llama-3.2-11b-vision-instruct', label: 'Llama 3.2 Vision' },
  ];
  const PICKS = [{ id: '', label: 'Auto' }, ...AUTO.map((m) => ({ id: m.id, label: m.label }))];
  const labelFor = (id) => AUTO.find((m) => m.id === id)?.label || 'AI';

  let model = $state('');
  let phase = $state('pick'); // pick | reading | review
  let err = $state('');
  let note = $state('');
  let items = $state([]);
  let imageUrl = $state('');
  let stageText = $state('');
  let progress = $state(0);
  let controller = null;
  let creep = null;
  const rid = () => Math.random().toString(36).slice(2);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function resize(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP photo.');
    if (file.size > 15 * 1024 * 1024) throw new Error('One of those photos is too large.');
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

  // Gently ease the bar toward the next real milestone so it moves during a call, but never passes it.
  function creepTo(target) {
    clearInterval(creep);
    creep = setInterval(() => { progress = Math.min(target - 0.005, progress + (target - progress) * 0.1 + 0.003); }, 280);
  }
  const creepStop = () => clearInterval(creep);

  async function scanOne(image, modelId, signal) {
    const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image, model: modelId }), signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not read the sheet.');
    return data.questions || [];
  }

  async function process(list) {
    const files = [...list].filter(Boolean).slice(0, 8);
    if (!files.length) return;
    err = '';
    items = [];
    progress = 0;
    phase = 'reading';
    const chain = model ? [model] : AUTO.map((m) => m.id);
    controller = new AbortController();
    const all = [];
    try {
      for (let fi = 0; fi < files.length; fi++) {
        imageUrl = await resize(files[fi]);
        let got = [];
        for (let mi = 0; mi < chain.length; mi++) {
          const base = (fi + mi / chain.length) / files.length;
          const next = (fi + (mi + 1) / chain.length) / files.length;
          progress = Math.max(progress, base);
          stageText = `${files.length > 1 ? `Sheet ${fi + 1} of ${files.length} · ` : ''}reading with ${labelFor(chain[mi])}…`;
          creepTo(next);
          got = await scanOne(imageUrl, chain[mi], controller.signal);
          creepStop();
          progress = next;
          if (got.length) break;
        }
        all.push(...got);
      }
      progress = 1;
      const seen = new Set();
      const merged = [];
      for (const t of all) { const k = t.trim().toLowerCase(); if (k && !seen.has(k)) { seen.add(k); merged.push(t); } }
      note = merged.length ? '' : 'No points found — add them by hand below.';
      items = (merged.length ? merged : ['']).map((t) => ({ id: rid(), text: t }));
      await wait(220);
      phase = 'review';
    } catch (ex) {
      if (ex?.name !== 'AbortError') err = ex.message || 'Could not read the sheet.';
      phase = 'pick';
    } finally {
      creepStop();
    }
  }

  const onInput = (e) => { const f = [...e.target.files]; e.target.value = ''; process(f); };
  function cancelReading() { controller?.abort(); creepStop(); phase = 'pick'; }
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
      <p class="scan-reading-copy"><b>{stageText || 'Reading…'}</b><span>Nothing is saved until you confirm</span></p>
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
        <button class="text-btn" onclick={retake}>{@html icon('image')}Scan again</button>
      </div>
      {#if err}<p class="err">{err}</p>{/if}
      <div class="sheet-actions">
        <button type="button" class="btn ghost" onclick={onCancel}>Cancel</button>
        <button type="button" class="btn primary" onclick={confirm} disabled={!liveCount}>{cta}{#if liveCount} · {liveCount}{/if}</button>
      </div>
    {:else}
      {#if destination}<p class="scan-dest">{@html icon('check')}{destination}</p>{/if}
      <p class="scan-intro">Snap or upload your sheet — questions, statements or discussion points, printed or handwritten. Multiple pages are fine. You’ll review everything before anything is saved.</p>
      {#if err}<p class="err">{err}</p>{/if}
      <div class="scan-pick">
        <label class="scan-pick-btn primary">{@html icon('image')}<span>Take a photo</span><input type="file" accept="image/*" capture="environment" onchange={onInput} /></label>
        <label class="scan-pick-btn">{@html icon('plus')}<span>Choose photos</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple onchange={onInput} /></label>
      </div>
      <div class="scan-models" role="radiogroup" aria-label="AI model (debug)">
        <span class="scan-models-label">Model</span>
        {#each PICKS as m}
          <button type="button" class="scan-model-pill" role="radio" aria-checked={model === m.id} onclick={() => (model = m.id)}>{m.label}</button>
        {/each}
      </div>
      <div class="sheet-actions"><button type="button" class="btn ghost" onclick={onCancel}>Cancel</button></div>
    {/if}
  </div>
</div>
