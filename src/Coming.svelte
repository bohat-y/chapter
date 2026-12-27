<script>
  // Who is coming, who can't, and who hasn't said. Your own answer is on top.
  import { circle, identity } from './circle.svelte.js';
  import Sheet from './Sheet.svelte';
  import Bust from './Bust.svelte';
  import Attend from './Attend.svelte';
  import { going } from './going.js';
  let { topic, onpick, onclose } = $props();
  const all = $derived(circle.attendance(topic));
  const groups = $derived(
    [
      [going(topic).are.replace(/^./, (c) => c.toUpperCase()), all.yes],
      ['Can’t make it', all.no],
      ['Haven’t said yet', all.open],
    ].filter(([, people]) => people.length),
  );
</script>

<Sheet title={topic.title} {onclose}>
  <Attend {topic} />
  {#each groups as [title, people] (title)}
    <section class="answers">
      <h3>{title} <small>{people.length}</small></h3>
      <ul>
        {#each people as m (m.id)}
          <li>
            <button type="button" onclick={() => onpick(m.id)}>
              <Bust look={circle.look(m.id)} size={36} /><span>
                {m.id === identity.id
                  ? `${circle.called}${circle.called === 'You' ? '' : ' (you)'}`
                  : circle.name(m.id)}
              </span>
            </button>{#if m.id === identity.id && people !== all.open}<button
                type="button"
                class="link"
                onclick={() => circle.attend(topic.id, null)}
              >
                Not sure yet
              </button>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</Sheet>
