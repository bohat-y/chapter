<script>
  import { onDestroy, tick, untrack } from 'svelte';
  import { verseAssist } from '../verse-assist.js';
  import { icon } from '../icons.js';
  import { createDrawing } from '../drawing.js';
  import { resizeImage } from '../image.js';
  import { trunc } from '../content.js';

  let { initialKind, draft, questions, post, touch, onKind, report } = $props();
  let kind = $state(untrack(() => initialKind)),
    body = $state(untrack(() => draft.body || '')),
    question = $state(untrack(() => draft.questionId || ''));
  let image = $state(untrack(() => draft.image || '')),
    color = $state('#293d35'),
    thick = $state(false);
  let strokes = untrack(() => draft.drawing || []),
    drawing,
    text = $state(),
    preview = $state(),
    suggestions = $state();
  let saving = false,
    selecting = $state(false),
    alive = true,
    selection = 0;
  const kinds = {
    thought: ['note', 'Note'],
    question: ['question', 'Question'],
    sketch: ['sketch', 'Sketch'],
    image: ['image', 'Photo'],
  };
  const colors = { '#293d35': 'Green', '#8e4145': 'Red', '#8b9365': 'Olive', '#a58255': 'Brown' };
  onDestroy(() => {
    alive = false;
  });
  $effect(() => {
    if (text && preview && suggestions) return verseAssist(text, preview, suggestions);
  });
  function canvas(node) {
    const tool = (drawing = createDrawing(node, strokes));
    tool.setColor(color);
    tool.setWidth(thick ? 5 : 2.5);
    return {
      destroy() {
        strokes = tool.strokes;
        tool.destroy();
        drawing = undefined;
      },
    };
  }
  async function changeKind(value) {
    kind = value;
    onKind(kind);
    await tick();
    if (!touch && kind !== 'sketch') text.focus();
  }
  async function pick(event) {
    const current = ++selection;
    selecting = true;
    try {
      const result = await resizeImage(event.target.files[0]);
      if (alive && current === selection) {
        image = result;
        report('');
      }
    } catch (e) {
      if (alive && current === selection) {
        image = '';
        report(e.message);
      }
    } finally {
      if (current === selection) selecting = false;
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (saving || selecting) return;
    const button = document.querySelector('button[form="compose-form"]');
    saving = true;
    button.disabled = true;
    try {
      if (kind === 'image' && !image) throw new Error('Choose a photo first.');
      await post({
        kind,
        body,
        ...(question && kind !== 'question' && { questionId: question }),
        ...(kind === 'sketch' && { drawing: drawing.strokes }),
        ...(kind === 'image' && { image }),
      });
    } catch (e) {
      if (alive) report(e.message);
    } finally {
      saving = false;
      button.disabled = false;
    }
  }
</script>

<div class="kind-tabs" role="tablist" aria-label="Type">
  {#each Object.entries(kinds) as [id, [glyph, label]]}
    <button
      class="kind-tab"
      class:active={kind === id}
      role="tab"
      aria-selected={kind === id}
      data-kind={id}
      onclick={() => changeKind(id)}>{@html icon(glyph)}{label}</button
    >
  {/each}
</div>
<form id="compose-form" onsubmit={submit}>
  {#if kind === 'sketch'}
    <div class="canvas-wrap">
      <canvas class="draw-canvas" aria-label="Drawing area" use:canvas></canvas><span class="draw-hint"
        >Draw here</span
      >
    </div>
    <div class="draw-tools">
      {#each Object.entries(colors) as [c, label]}<button
          type="button"
          class="color-choice"
          class:active={color === c}
          style:--color={c}
          aria-label={label}
          aria-pressed={color === c}
          onclick={() => {
            color = c;
            drawing.setColor(c);
          }}
        ></button>{/each}
      <button
        type="button"
        class="chip"
        aria-pressed={thick}
        onclick={() => {
          thick = !thick;
          drawing.setWidth(thick ? 5 : 2.5);
        }}>Thick</button
      ><span class="spacer"></span><button
        type="button"
        class="icon-button"
        aria-label="Undo"
        onclick={() => drawing.undo()}>{@html icon('undo')}</button
      ><button type="button" class="icon-button" aria-label="Clear" onclick={() => drawing.clear()}
        >{@html icon('trash')}</button
      >
    </div>
  {/if}
  {#if kind === 'image'}<label class="image-upload"
      >{@html icon('image')}<span>Choose a photo</span><input
        type="file"
        name="imagefile"
        accept="image/png,image/jpeg,image/webp"
        onchange={pick}
      /></label
    >{#if image}<img class="upload-preview" alt="" src={image} />{/if}{/if}
  <textarea
    bind:this={text}
    bind:value={body}
    name="body"
    class="compose-text"
    maxlength="4000"
    required={kind === 'thought' || kind === 'question'}
    aria-label={kind === 'question' ? 'Question' : 'Text'}
    placeholder={kind === 'question'
      ? 'What would you like to ask?'
      : kind === 'thought'
        ? 'Write a note. Mention a verse like John 3:16 to quote it.'
        : 'Add a caption (optional)'}
  ></textarea>
  <div class="book-suggest" id="book-suggest" bind:this={suggestions}></div>
  <div class="verse-preview" id="verse-preview" bind:this={preview}></div>
  {#if kind !== 'question' && questions.length}<div class="answer-pick">
      <div class="field-label">Answering a question? <span class="optional">Optional</span></div>
      <div class="chip-row" id="answer-pick">
        {#each questions as q (q.id)}<button
            type="button"
            class="chip"
            data-question={q.id}
            aria-pressed={question === q.id}
            onclick={() => (question = question === q.id ? '' : q.id)}>{trunc(q.body, 48)}</button
          >{/each}
      </div>
    </div>{/if}
</form>
