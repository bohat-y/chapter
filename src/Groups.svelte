<script>
  // The groups you are in: go to another, give this one a new name, or start one.
  import { flushSync, tick } from 'svelte';
  import { circle, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  let { onleave } = $props(); // you went to another one
  const uid = $props.id();

  const groups = $derived((circle.data, circle.others()));
  let naming = $state(''); // 'this' or 'new', while you write its name
  let name = $state('');
  let problem = $state('');
  let busy = $state(false);
  let input = $state(),
    rename = $state(),
    start = $state();

  function write(which) {
    // Now, not on the next tick: iPhones only raise the keyboard during the tap itself.
    flushSync(() => {
      naming = which;
      name = which === 'this' ? circle.data.name : '';
      problem = '';
    });
    input.focus();
    input.select();
  }
  async function stop() {
    const which = naming;
    naming = '';
    await tick();
    (which === 'this' ? rename : start)?.focus();
  }
  function visit(id) {
    circle.visit(id);
    onleave?.();
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    const wanted = name.trim();
    if (!wanted) {
      problem = 'Every group needs a name.';
      return input.focus();
    }
    busy = true;
    problem = '';
    try {
      if (naming === 'new') {
        await circle.found(wanted);
        return onleave?.();
      }
      if (wanted !== circle.data.name) await circle.command({ type: 'rename-circle', name: wanted });
      stop();
    } catch (error) {
      problem = error.message.replace('Your text is still here — try', 'Try');
    } finally {
      busy = false;
    }
  }
</script>

{#snippet form(label, about, go)}
  <form
    class="naming"
    onsubmit={save}
    onkeydown={(e) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        e.stopPropagation();
        stop();
      }
    }}
  >
    <label class="label" for="{uid}-name">{label}</label>
    <input
      class="input"
      id="{uid}-name"
      bind:this={input}
      bind:value={name}
      maxlength="60"
      autocomplete="off"
      enterkeyhint="done"
      aria-invalid={!!problem}
      aria-describedby="{uid}-about"
    />
    <p id="{uid}-about" class={problem ? 'problem' : 'sees'} role={problem ? 'alert' : null}>{problem || about}</p>
    <div class="row end">
      <button type="button" class="btn small ghost" onclick={stop}>Cancel</button><button
        type="submit"
        class="btn small primary"
        disabled={busy}
      >
        {go}
      </button>
    </div>
  </form>
{/snippet}

{#snippet other(c)}
  {#snippet row()}<span class="way-sign">{@html icon('people')}</span><b>{c.name}</b><small>Switch</small>{@html icon(
      'right',
    )}{/snippet}
  <li>
    {#if c.href}<a class="way" href={c.href}>{@render row()}</a>{:else}<button
        type="button"
        class="way"
        onclick={() => visit(c.room)}
      >
        {@render row()}
      </button>{/if}
  </li>
{/snippet}

{#if groups.own.length}<h3 class="own">Examples</h3>{/if}
<ul class="ways groups">
  <li>
    {#if naming === 'this'}{@render form('Group name', 'Everyone in the group sees the new name.', 'Save')}
    {:else}<div class="way here">
        <span class="way-sign">{@html icon('people')}</span><b>{circle.data.name}<small>Open now</small></b><button
          type="button"
          class="btn small"
          bind:this={rename}
          onclick={() => write('this')}
        >
          {@html icon('edit')}Rename
        </button>
      </div>{/if}
  </li>
  {#each groups.here as c (c.room)}{@render other(c)}{/each}
  <li>
    {#if naming === 'new'}{@render form(
        'Name of the new group',
        example ? 'Only for trying out. It’s gone when you close this page.' : 'You can invite the others right after.',
        'Start',
      )}
    {:else}<button type="button" class="way new" bind:this={start} onclick={() => write('new')}>
        <span class="way-sign">{@html icon('plus')}</span><b>New group</b>
      </button>{/if}
  </li>
</ul>
{#if groups.own.length}
  <h3 class="own">Yours</h3>
  <ul class="ways groups">
    {#each groups.own as c (c.room)}{@render other(c)}{/each}
  </ul>
{/if}
