<script>
  // How large the text is, and what the notes do by themselves.
  import { SIZES, canStayAwake, taste } from '../taste.svelte.js';
  import Switch from './Switch.svelte';
</script>

<div class="folio-body">
  <fieldset class="label">
    <legend>Text size</legend>
    <div class="seg sizes">
      {#each SIZES as [id, text, by]}
        <label>
          <input
            type="radio"
            name="size"
            value={id}
            checked={taste.size === id}
            onchange={() => taste.read(id)}
            aria-label={text}
          /><span style="font-size: {16 * by}px">Aa</span><small>{text}</small>
        </label>
      {/each}
    </div>
  </fieldset>
  <p class="note-text sizes-show" aria-hidden="true">Bearing with one another in love.</p>
  <div class="card">
    <Switch
      title="Show verses under notes"
      about="The passage itself, when a note mentions one"
      on={taste.verses}
      onturn={(on) => taste.turn('verses', on)}
    />
    <Switch
      title="Suggest verses"
      about="Sends your words to be read by an AI, only when you tap the button"
      on={taste.suggest}
      onturn={(on) => taste.turn('suggest', on)}
    />
    <Switch
      title="Say when others write"
      about="A short line at the bottom, like “Anna added a note”"
      on={taste.tell}
      onturn={(on) => taste.turn('tell', on)}
    />
    <Switch
      title="Keep the screen on"
      about={canStayAwake ? 'While a gathering is open' : 'Not possible at this address. It needs https.'}
      on={taste.awake && canStayAwake}
      off={!canStayAwake}
      onturn={(on) => taste.turn('awake', on)}
    />
  </div>
</div>
