<script>
  // What stands on the table: something warm to drink, a candle, an open book. And a heart.
  let { kind } = $props();
</script>

{#if kind === 'cup'}
  <svg class="thing cup" viewBox="0 0 18 22" width="18" height="22" aria-hidden="true">
    <path d="M2 6h11v11a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" fill="#8a4145" stroke="#2f2a26" stroke-width="1.2" /><path
      d="M13 9h1.5a2.5 2.5 0 0 1 0 5H13"
      fill="none"
      stroke="#2f2a26"
      stroke-width="1.2"
    /><ellipse cx="7.5" cy="6" rx="5.5" ry="1.6" fill="#5a3a26" stroke="#2f2a26" /><g
      fill="none"
      stroke="#a8967a"
      stroke-width="1.3"
      stroke-linecap="round"
    >
      <path class="steam" d="M5.6 2.6q-2-2.2 0-4.4t0-4.4" /><path class="steam late" d="M9.4 2.6q2-2.2 0-4.4t0-4.4" />
    </g>
  </svg>
{:else if kind === 'candle'}
  <svg class="thing candle-lit" viewBox="0 0 16 30" width="16" height="30" aria-hidden="true">
    <circle class="flicker" cx="8" cy="7" r="10" fill="#ffc65c" opacity=".3" /><ellipse
      cx="8"
      cy="28"
      rx="7"
      ry="2.2"
      fill="#c9a24a"
      stroke="#2f2a26"
    /><path d="M5 12h6v16H5z" fill="#f8f0dd" stroke="#2f2a26" /><path
      class="flame"
      d="M8 4q4 4 0 8q-4-4 0-8z"
      fill="#ffc94a"
      stroke="#d2862a"
      stroke-width=".8"
    />
  </svg>
{:else if kind === 'book'}
  <svg class="thing book" viewBox="0 0 30 12" width="30" height="12" aria-hidden="true">
    <path
      d="M15 3Q8 0 1 2v9q7-2 14 1zM15 3q7-3 14-1v9q-7-2-14 1z"
      fill="#fffdf7"
      stroke="#2f2a26"
      stroke-width="1.1"
    /><path
      d="M15 3v9M4 5q4-1 8 .3M4 7.6q4-1 8 .3M18 5.3q4-1.3 8-.3M18 7.9q4-1.3 8-.3"
      fill="none"
      stroke="#2f2a26"
      stroke-width=".7"
    />
  </svg>
{:else}
  <svg class="floating-heart" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path
      d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
      fill="#c27a7e"
      stroke="#2f2a26"
      stroke-width="1.6"
    />
  </svg>
{/if}
