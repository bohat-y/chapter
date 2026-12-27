<script>
  // A row to somewhere outside the app, or a place kept free for one.
  import { icon } from '../icons.js';
  let { sign, title, href = '' } = $props();
</script>

{#if href}
  <a class="way" {href} target={href.startsWith('mailto:') ? null : '_blank'} rel="noopener">
    <span class="way-sign">{@html icon(sign)}</span><b>{title}</b>{#if !href.startsWith('mailto:')}<span class="sr">
        , opens in a new tab
      </span>{/if}{@html icon('out')}
  </a>
{:else}
  <p class="way soon"><span class="way-sign">{@html icon(sign)}</span><b>{title}</b><span class="tag">Soon</span></p>
{/if}
