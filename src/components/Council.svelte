<script>
  import { figureSvg, PERSONA_NAMES } from '../figures.js';
  import { icon } from '../icons.js';
  let { notebook } = $props();
  let shown = $derived.by(() => {
    const people = notebook.members;
    const limit = notebook.small ? 5 : 7;
    const visible = people.slice(0, people.length > limit ? limit - 1 : limit);
    const selected = people.find((m) => m.id === notebook.selectedMember);
    if (selected && !visible.includes(selected)) visible[visible.length - 1] = selected;
    return visible;
  });
</script>

{#each shown as m, i (m.id)}
  <button
    class="companion"
    class:selected={notebook.selectedMember === m.id}
    style:--i={i}
    data-action="focus-member"
    data-member={m.id}
    aria-pressed={notebook.selectedMember === m.id}
    aria-label={notebook.nameOf(m.id) + ', ' + PERSONA_NAMES[m.persona] + '. Show their notes'}
  >
    {@html figureSvg(m.persona)}<span class="companion-name">{notebook.nameOf(m.id).split(' ')[0]}</span>
  </button>
{/each}
{#if notebook.members.length > shown.length}<button
    class="companion more"
    data-action="people"
    aria-label={notebook.members.length - shown.length + ' more people'}
    >+{notebook.members.length - shown.length}</button
  >{/if}
{#if shown.length < 2}<button class="companion empty" data-action="share" aria-label="Invite someone"
    >{@html icon('plus')}<span class="companion-name">Invite</span></button
  >{/if}
